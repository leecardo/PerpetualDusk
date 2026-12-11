/**
 * Zero-Side-Effect Sandboxed Mercenary New-vs-Old Gear Comparison Solver (`mercDiffSimulator.ts`)
 * Pure TypeScript — produces structured `MercEquipComparisonResult` for `<MercEquipDiffCard />` TSX component
 * and headless Node unit/E2E verification.
 */
import type { ItemEntity, MercEquipComparisonResult, MercNetChip, MercSideItemSummary } from '../types';
import { BASES, formatStatLine } from '../data';
import { Game } from '../state';
import { calcSorcCastFrames, calcMercJabFrames } from '../formulas/animBreakpoints';
import {
  getActiveMercSpec,
  checkCanEquipToTarget,
  getMercAggregatedStats,
  getHeroAggregatedStats,
} from '../formulas/statsAndPierce';
import { getUsedSocketCount } from './itemFactory';

function buildSideSummary(it: ItemEntity | null, roleBadge: string, isCandidate: boolean): MercSideItemSummary {
  if (!it) {
    return {
      exists: false,
      roleBadge,
      isCandidate,
      displayName: '未穿戴（空置）',
      qualityClassTag: 'empty',
      ilvl: 0,
      primaryMetric: '空槽位',
      etherealState: 'none',
      socketText: '',
      topModLines: [],
      extraModCount: 0,
    };
  }
  const bObj = BASES[it.baseId] || { name: '' };
  const primaryMetric = Array.isArray(it.weaponDamage)
    ? `武器伤 ${it.weaponDamage[0]}-${it.weaponDamage[1]} (均${Math.round((it.weaponDamage[0] + it.weaponDamage[1]) / 2)})`
    : (it.defense ? `防御 ${it.defense}` : bObj.name);
  const mods = Array.isArray(it.modifiers) ? it.modifiers : [];
  return {
    exists: true,
    roleBadge,
    isCandidate,
    displayName: it.displayName,
    qualityClassTag: it.activeRunewordId ? 'runeword' : (it.quality || 'normal'),
    ilvl: it.ilvl || 1,
    primaryMetric,
    etherealState: !it.ethereal ? 'none' : (it.ethBroken ? 'broken' : 'intact'),
    socketText: it.sockets > 0 ? `[${getUsedSocketCount(it)}/${it.sockets}孔]` : '',
    topModLines: mods.slice(0, 5).map(m => formatStatLine(m.stat, m.value, it)),
    extraModCount: Math.max(0, mods.length - 5),
  };
}

export function computeMercEquipComparison(
  item: ItemEntity,
  mercSlot: string,
  headerTitle = '契约随从换装对比',
  sourceEquippedHeroSlot: string | null = null
): MercEquipComparisonResult | null {
  if (!item || !mercSlot) return null;
  const mercSpec = getActiveMercSpec();
  const curOld: ItemEntity | null = Game.equipped[mercSlot] || null;
  const slotCn = mercSlot === 'merc_weapon' ? '主手武器' : (mercSlot === 'merc_helm' ? '头盔' : '胸甲');
  const mChk = checkCanEquipToTarget(item, mercSlot);

  const calcSimMercFrames = (mSt: any, hSt: any): number => {
    const rawF = mercSpec.isCaster
      ? calcSorcCastFrames(mSt.faster_cast_rate || 25, false)
      : calcMercJabFrames(mSt.increased_attack_speed || 0, mSt.wsm ?? -10);
    return (hSt.teleport_oskill || 0) > 0 ? Math.max(6, rawF - 1) : rawF;
  };

  const curMercSt = getMercAggregatedStats();
  const curHeroSt = getHeroAggregatedStats();
  const curFrames = calcSimMercFrames(curMercSt, curHeroSt);

  let nextMercSt = curMercSt;
  let nextFrames = curFrames;
  const savedMercIt = Game.equipped[mercSlot];
  const hasHeroSrc = Boolean(
    sourceEquippedHeroSlot && Object.prototype.hasOwnProperty.call(Game.equipped, sourceEquippedHeroSlot)
  );
  const savedHeroIt = hasHeroSrc ? Game.equipped[sourceEquippedHeroSlot!] : null;

  try {
    Game.equipped[mercSlot] = item;
    if (hasHeroSrc && sourceEquippedHeroSlot) {
      const canSwapOldToHero = Boolean(
        curOld &&
        (BASES[curOld.baseId]?.slot || '') === sourceEquippedHeroSlot &&
        checkCanEquipToTarget(curOld, sourceEquippedHeroSlot).ok
      );
      Game.equipped[sourceEquippedHeroSlot] = canSwapOldToHero ? curOld : null;
    }
    nextMercSt = getMercAggregatedStats();
    const nextHeroSt = getHeroAggregatedStats();
    nextFrames = calcSimMercFrames(nextMercSt, nextHeroSt);
  } finally {
    Game.equipped[mercSlot] = savedMercIt;
    if (hasHeroSrc && sourceEquippedHeroSlot) {
      Game.equipped[sourceEquippedHeroSlot] = savedHeroIt;
    }
  }

  const curAvgDmg = Math.round(((curMercSt.dmg?.[0] || 0) + (curMercSt.dmg?.[1] || 0)) / 2);
  const nextAvgDmg = Math.round(((nextMercSt.dmg?.[0] || 0) + (nextMercSt.dmg?.[1] || 0)) / 2);
  const curDps = Math.round(curAvgDmg * (25 / Math.max(1, curFrames)));
  const nextDps = Math.round(nextAvgDmg * (25 / Math.max(1, nextFrames)));

  const sumItemStat = (it: ItemEntity | null, keys: string[]) =>
    !it || it.ethBroken || !Array.isArray(it.modifiers)
      ? 0
      : it.modifiers.filter(m => keys.includes(m.stat)).reduce((s, m) => s + m.value, 0);

  const avgItemWep = (it: ItemEntity | null) =>
    it && !it.ethBroken && Array.isArray(it.weaponDamage)
      ? Math.round((it.weaponDamage[0] + it.weaponDamage[1]) / 2)
      : 0;

  const netChips: MercNetChip[] = [];
  const actVerb = mercSpec.isCaster ? '施法' : '攻击';

  if (nextFrames !== curFrames) {
    const faster = nextFrames < curFrames;
    netChips.push({
      text: `随从${actVerb}档位 ${curFrames}帧→${nextFrames}帧 ${faster ? '★升档▲' : '▼'}`,
      tone: faster ? 'gold' : 'down',
      bold: true,
    });
  }

  const dDps = nextDps - curDps;
  const dPanelAvg = nextAvgDmg - curAvgDmg;
  if (dDps !== 0) {
    netChips.push({
      text: `实战秒伤 ${curDps}→${nextDps}/s (${dDps > 0 ? '+' : ''}${dDps} ${dDps > 0 ? '▲' : '▼'})`,
      tone: dDps > 0 ? 'up' : 'down',
      bold: true,
    });
  } else if (dPanelAvg !== 0) {
    netChips.push({
      text: `面板均伤 ${curAvgDmg}→${nextAvgDmg} (${dPanelAvg > 0 ? '+' : ''}${dPanelAvg})`,
      tone: dPanelAvg > 0 ? 'up' : 'down',
    });
  }

  const pushDelta = (lbl: string, dVal: number, suffix = '') => {
    if (!dVal) return;
    netChips.push({
      text: `${lbl} ${dVal > 0 ? '+' : ''}${dVal}${suffix} ${dVal > 0 ? '▲' : '▼'}`,
      tone: dVal > 0 ? 'up' : 'down',
    });
  };

  pushDelta('武器基底均伤', avgItemWep(item) - avgItemWep(curOld));
  pushDelta('总生命', (nextMercSt.maxHp || 0) - (curMercSt.maxHp || 0));
  pushDelta('总防御', (nextMercSt.defense || 0) - (curMercSt.defense || 0));
  pushDelta('有效全抗', (nextMercSt.all_resistances || 0) - (curMercSt.all_resistances || 0), '%');
  pushDelta('物理减伤DR', (nextMercSt.damage_reduced_pct || 0) - (curMercSt.damage_reduced_pct || 0), '%');
  pushDelta('全技能', sumItemStat(item, ['all_skills']) - sumItemStat(curOld, ['all_skills']));
  pushDelta('攻速IAS', sumItemStat(item, ['increased_attack_speed']) - sumItemStat(curOld, ['increased_attack_speed']), '%');
  pushDelta('施法FCR', sumItemStat(item, ['faster_cast_rate']) - sumItemStat(curOld, ['faster_cast_rate']), '%');
  pushDelta('增伤ED', sumItemStat(item, ['enhanced_damage_pct']) - sumItemStat(curOld, ['enhanced_damage_pct']), '%');
  pushDelta('吸血LL', sumItemStat(item, ['life_leech_pct']) - sumItemStat(curOld, ['life_leech_pct']), '%');
  pushDelta('压碎CB', sumItemStat(item, ['crushing_blow_pct']) - sumItemStat(curOld, ['crushing_blow_pct']), '%');
  pushDelta('撕裂OW', sumItemStat(item, ['open_wounds_chance_pct']) - sumItemStat(curOld, ['open_wounds_chance_pct']), '%');
  pushDelta('抗性穿透', sumItemStat(item, ['enemy_light_res_pierce']) - sumItemStat(curOld, ['enemy_light_res_pierce']), '%');
  pushDelta('力量/敏捷', sumItemStat(item, ['strength', 'dexterity']) - sumItemStat(curOld, ['strength', 'dexterity']));

  const dCbf = (sumItemStat(item, ['cannot_be_frozen']) > 0 ? 1 : 0) - (sumItemStat(curOld, ['cannot_be_frozen']) > 0 ? 1 : 0);
  if (dCbf > 0) netChips.push({ text: '+无法冰冻 ▲', tone: 'cyan', bold: true });
  else if (dCbf < 0) netChips.push({ text: '失去无法冰冻 ▼', tone: 'down' });

  const newEthOk = Boolean(item.ethereal && !item.ethBroken);
  const oldEthOk = Boolean(curOld && curOld.ethereal && !curOld.ethBroken);
  if (newEthOk && !oldEthOk) netChips.push({ text: '+无形1.5×基底(随从永不磨损) ▲', tone: 'eth', bold: true });
  else if (!newEthOk && oldEthOk) netChips.push({ text: '失去无形1.5×基底 ▼', tone: 'down' });

  const auraSpecs: Array<[string, string]> = [
    ['conviction_aura_lvl', '信念破抗光环'],
    ['meditation_aura_lvl', '冥思回蓝光环'],
    ['fanaticism_aura_lvl', '狂热攻速光环'],
    ['redemption_aura_lvl', '救赎圣火光环'],
    ['holy_shock_aura_lvl', '神圣冲击光环'],
    ['sanctuary_aura_lvl', '庇护所光环'],
    ['prayer_cleanse_aura', '祈祷净化光环'],
  ];
  for (const [aKey, aName] of auraSpecs) {
    const newLv = sumItemStat(item, [aKey]);
    const oldLv = sumItemStat(curOld, [aKey]);
    if (newLv > 0 && oldLv === 0) {
      netChips.push({ text: `+激活${aName}${newLv > 1 ? ` Lv.${newLv}` : ''} ★▲`, tone: 'gold', bold: true });
    } else if (newLv === 0 && oldLv > 0) {
      netChips.push({ text: `失去${aName}${oldLv > 1 ? ` Lv.${oldLv}` : ''} ▼`, tone: 'down', bold: true });
    } else if (newLv !== oldLv) {
      const dLv = newLv - oldLv;
      netChips.push({ text: `${aName} ${dLv > 0 ? '+' : ''}${dLv}级 ${dLv > 0 ? '▲' : '▼'}`, tone: dLv > 0 ? 'gold' : 'down' });
    }
  }

  return {
    headerTitle,
    mercShortTab: mercSpec.shortTab,
    slotCn,
    curFrames,
    nextFrames,
    curAvgDmg,
    nextAvgDmg,
    curDps,
    nextDps,
    canEquip: mChk.ok,
    okClass: mChk.okClass,
    reqLvl: mChk.req.reqLvl,
    reqStr: mChk.req.reqStr || 0,
    candidateCard: buildSideSummary(item, '【当前装备 · 候选新装】', true),
    oldEquippedCard: buildSideSummary(curOld, `【旧装备 · ${mercSpec.shortTab}在穿】`, false),
    netChips,
  };
}
