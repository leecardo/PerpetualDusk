/**
 * PerpetualDusk V4.1 · UI-Layer Mercenary Equipment Comparison Bridge
 * Routes V4.1 formal equipment through `compareMercSlotCandidateV41` (`mercProjectionV41.ts`)
 * and provides a read-only UI card adapter for `<MercEquipDiffCard />` after retiring `mercDiffSimulator.ts`.
 */

import type { ItemEntity, MercEquipComparisonResult, MercNetChip, MercSideItemSummary } from '../../core-sim/types';
import { BASES, formatStatLine } from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import {
  checkCanEquipToTarget,
  compareMercSlotCandidateV41,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  getAffixFamilyByIdV41,
  getEndgameCatalogEntryByIdV41,
  getActiveMercSpec,
  getMercAggregatedStats,
  type EquipmentInstanceV41,
  type MercEquipSlotV41,
  type V41LiveSession,
} from '../../core-sim';
import { formatAffixTierLabelZhV43, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';

function summarizeLegacyItem(it: ItemEntity | null, roleBadge: string, isCandidate: boolean): MercSideItemSummary {
  if (!it) {
    return {
      exists: false, roleBadge, isCandidate, displayName: '未穿戴（空置）',
      qualityClassTag: 'empty', ilvl: 0, primaryMetric: '空槽位',
      etherealState: 'none', socketText: '', topModLines: [], extraModCount: 0,
    };
  }
  const bObj = BASES[it.baseId] || { name: '' };
  const primaryMetric = Array.isArray(it.weaponDamage)
    ? `武器伤 ${it.weaponDamage[0]}-${it.weaponDamage[1]}`
    : (it.defense ? `防御 ${it.defense}` : bObj.name);
  const mods = Array.isArray(it.modifiers) ? it.modifiers : [];
  const usedSoc = Array.isArray(it.socketedItems) ? it.socketedItems.filter(Boolean).length : 0;
  return {
    exists: true, roleBadge, isCandidate, displayName: it.displayName,
    qualityClassTag: it.activeRunewordId ? 'runeword' : (it.quality || 'normal'),
    ilvl: it.ilvl || 1, primaryMetric,
    etherealState: !it.ethereal ? 'none' : (it.ethBroken ? 'broken' : 'intact'),
    socketText: it.sockets > 0 ? `[${usedSoc}/${it.sockets}孔]` : '',
    topModLines: mods.slice(0, 5).map((m) => formatStatLine(m.stat, m.value, it)),
    extraModCount: Math.max(0, mods.length - 5),
  };
}

function summarizeV41Item(
  it: EquipmentInstanceV41 | undefined,
  roleBadge: string,
  isCandidate: boolean,
): MercSideItemSummary {
  if (!it) return summarizeLegacyItem(null, roleBadge, isCandidate);
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const usedSoc = it.sockets.filter((s) => s.kind !== 'empty').length;
  const entry = !it.affixes.length && !it.runewordPayload && it.catalogRefId ? getEndgameCatalogEntryByIdV41(it.catalogRefId) : null;
  const catalogPayload = entry && 'implicitPayload' in entry ? entry.implicitPayload as typeof entry.mechanismPayload : entry?.mechanismPayload;
  return {
    exists: true,
    roleBadge,
    isCandidate,
    displayName: formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41),
    qualityClassTag: it.rarity === 'monster_infrequent' ? 'rare' : it.rarity,
    ilvl: it.itemLevel,
    primaryMetric: base?.basePhys ? `基础物伤 ${base.basePhys}` : `基础护甲 ${base?.baseArmor ?? 0}`,
    etherealState: 'none',
    socketText: it.sockets.length > 0 ? `[${usedSoc}/${it.sockets.length}孔]` : '',
    topModLines: it.affixes.length > 0
      ? it.affixes.map((a) => {
          const label = getAffixFamilyByIdV41(a.affixId)?.label.split('（')[0] ?? formatPayloadLinesZhV41(a.payload)[0] ?? '词缀增益';
          return `${label} (${formatAffixTierLabelZhV43(a.tier, a.affixId === it.naturalT0AffixId)})`;
        })
      : formatPayloadLinesZhV41(it.runewordPayload ?? catalogPayload).slice(0, 4),
    extraModCount: Math.max(0, it.affixes.length - 5),
  };
}

function mapMercSlotV41(rawSlot: string): MercEquipSlotV41 {
  if (rawSlot === 'mercWeapon' || rawSlot === 'merc_weapon') return 'mercWeapon';
  if (rawSlot === 'mercOffHand' || rawSlot === 'merc_shield') return 'mercOffHand';
  if (rawSlot === 'mercHelm' || rawSlot === 'merc_helm') return 'mercHelm';
  return 'mercArmor';
}

export function buildMercEquipComparisonUi(
  item: any,
  mercSlot: string,
  headerTitle = '契约随从换装对比',
): MercEquipComparisonResult | null {
  if (!item || !mercSlot) return null;
  const g = globalThis as Record<string, any>;
  const v41Session = g.PerpetualDuskV41?.session as V41LiveSession | undefined;

  if (item.itemUid && v41Session && FORMAL_CATALOG_V41.getBaseById(item.baseId)) {
    const sess = v41Session.getSession();
    const targetSlot = mapMercSlotV41(mercSlot);
    const diff = compareMercSlotCandidateV41({
      mercLevel: sess.build.level,
      mercEquippedBySlot: sess.mercEquippedBySlot,
      targetSlot,
      candidate: item as EquipmentInstanceV41,
      catalog: FORMAL_CATALOG_V41,
    });
    const base = FORMAL_CATALOG_V41.getBaseById(item.baseId)!;
    const netChips: MercNetChip[] = [];
    if (diff.deltaDps !== 0) {
      netChips.push({
        text: `实战秒伤 ${diff.before.estimatedDps}→${diff.after.estimatedDps}/s (${diff.deltaDps > 0 ? '+' : ''}${diff.deltaDps})`,
        tone: diff.deltaDps > 0 ? 'up' : 'down',
        bold: true,
      });
    }
    if (diff.deltaArmor !== 0) {
      netChips.push({
        text: `护甲 ${diff.deltaArmor > 0 ? '+' : ''}${diff.deltaArmor}`,
        tone: diff.deltaArmor > 0 ? 'up' : 'down',
      });
    }
    if (diff.deltaAllyAuraCount !== 0) {
      netChips.push({
        text: diff.deltaAllyAuraCount > 0 ? '+激活随从共享光环 ★▲' : '失去随从共享光环 ▼',
        tone: diff.deltaAllyAuraCount > 0 ? 'gold' : 'down',
        bold: true,
      });
    }
    const slotCn = targetSlot === 'mercWeapon' ? '主手武器' : targetSlot === 'mercOffHand' ? '副手盾匣' : targetSlot === 'mercHelm' ? '头盔' : '胸甲';
    return {
      headerTitle,
      mercShortTab: '契约随从',
      slotCn,
      curFrames: diff.before.attackFrames,
      nextFrames: diff.after.attackFrames,
      curAvgDmg: diff.before.weaponEffectivePhys,
      nextAvgDmg: diff.after.weaponEffectivePhys,
      curDps: diff.before.estimatedDps,
      nextDps: diff.after.estimatedDps,
      canEquip: diff.candidateEquipAllowed,
      okClass: diff.candidateEquipAllowed,
      reqLvl: base.reqLevel,
      reqStr: base.reqStats.str ?? 0,
      candidateCard: summarizeV41Item(item as EquipmentInstanceV41, '【候选新装】', true),
      oldEquippedCard: summarizeV41Item(sess.mercEquippedBySlot[targetSlot], '【随从在穿】', false),
      netChips,
    };
  }

  const mercSpec = getActiveMercSpec();
  const curOld: ItemEntity | null = Game.equipped[mercSlot] || null;
  const slotCn = mercSlot === 'merc_weapon' ? '主手武器' : mercSlot === 'merc_helm' ? '头盔' : '胸甲';
  const mChk = checkCanEquipToTarget(item, mercSlot);
  const curMercSt = getMercAggregatedStats();
  const curAvgDmg = Math.round(((curMercSt.dmg?.[0] || 0) + (curMercSt.dmg?.[1] || 0)) / 2);
  const candAvgDmg = Array.isArray(item.weaponDamage)
    ? Math.round((item.weaponDamage[0] + item.weaponDamage[1]) / 2)
    : curAvgDmg;
  const curFrames = 12;
  const curDps = Math.round((curAvgDmg * 25) / curFrames);
  const nextDps = Math.round((candAvgDmg * 25) / curFrames);
  const netChips: MercNetChip[] = [];
  if (nextDps !== curDps) {
    const d = nextDps - curDps;
    netChips.push({ text: `预估秒伤 ${curDps}→${nextDps}/s (${d > 0 ? '+' : ''}${d})`, tone: d > 0 ? 'up' : 'down', bold: true });
  }
  return {
    headerTitle,
    mercShortTab: mercSpec.shortTab,
    slotCn,
    curFrames,
    nextFrames: curFrames,
    curAvgDmg,
    nextAvgDmg: candAvgDmg,
    curDps,
    nextDps,
    canEquip: mChk.ok,
    okClass: mChk.okClass,
    reqLvl: mChk.req.reqLvl,
    reqStr: mChk.req.reqStr || 0,
    candidateCard: summarizeLegacyItem(item, '【当前装备 · 候选新装】', true),
    oldEquippedCard: summarizeLegacyItem(curOld, `【旧装备 · ${mercSpec.shortTab}在穿】`, false),
    netChips,
  };
}
