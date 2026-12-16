/**
 * PerpetualDusk V4 / V4.1 · Pure Zero-DOM Zone-Scaled Live Combat, Wave & Loot Driver
 * Synchronizes V4 / V4.1 kernel frames 1-to-1 with `Game.combat`, `StageBridge` animations/VFX/damage popups,
 * combat logs, XP/level-ups, single-source V4.1 drops (with legacy V4 fallback when unregistered), camp resting, and DAG auto-cruise.
 */

import {
  calcMasteryActionFrames,
  getActiveMasteryKit,
  getHeroAggregatedStats,
  getMercAggregatedStats,
} from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import { getUiHooks, pushLog, renderAll, SoundFx, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import { calcXpRequiredForLevelV4, nextDetUint32V4 } from './shellDagAndSlotsV4.js';
import {
  applySkillHitResourceTransitionV4,
  decayClassBuffTimersV4,
  decideNextHeroSkillV4,
  type HotbarSkillSlotKey,
} from './shellClassCombatLoopsV4.js';
import { AutoCruiseCore, ItemProcRuntime } from './shellStage7And8FacadeV4.js';
import {
  applyV41HeroIncomingHitDefenseV4,
  BAG_CAPACITY_V41,
  computeV41AwareHeroSkillHitV4,
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
  resolveEffectiveZoneAndDropLevelsV4,
  settleWaveLootIntoV41SessionV4,
  syncV41HeroProgressionFromHostSlotV4,
} from './v41SingleSourceBridgeV4.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';

const ACT_MONSTER_ROSTER: Readonly<Record<number, readonly string[]>> = {
  1: ['沉沦魔斥候', '腐化荒野行尸', '鲜血荒地硬毛鼠', '黑暗修道院猎手'],
  2: ['沙丘剧毒秃鹫', '干涸高地骸骨弓手', '碎骨木乃伊卫士', '古墓圣甲虫'],
  3: ['剥皮丛林吹箭手', '库拉斯特狂信徒', '崔凡克堕落长老', '冥河焦骨怨灵'],
  4: ['绝望平原深渊骑士', '火焰之河厄运魔', '混沌遗忘法师', '炼狱剧毒领主'],
  5: ['血腥丘陵狂暴督军', '冰河冥河女妖', '世界之石灵魂行者', '毁灭王座恐魔'],
};

const ACT_BOSS_META: Readonly<Record<number, { readonly name: string; readonly bossId: string }>> = {
  1: { name: '痛楚女王·安达利尔', bossId: 'act_1_andariel' },
  2: { name: '痛苦之王·督瑞尔', bossId: 'act_2_duriel' },
  3: { name: '憎恨之王·墨菲斯托', bossId: 'act_3_mephisto' },
  4: { name: '恐惧之王·迪亚波罗', bossId: 'act_4_diablo' },
  5: { name: '毁灭之王·巴尔', bossId: 'act_5_baal' },
};

const ROLES = ['melee_bruiser', 'ranged_archer', 'ranged_caster', 'hexer_curser'] as const;

let _campMusterTicks = 0;
let _waveSeq = 0;

function isSafeCampNode(sl: any, curr: any): boolean {
  if (!curr) return true;
  if (sl?.battleTrackMode === 'waypoint') return false;
  return (curr.depth || 0) === 0 || curr.type === 'camp';
}

function syncVitalsCapsFromGear(c: any, heroSt: any, mercSt: any, fullHeal: boolean): void {
  const nextHeroMax = Math.max(60, Math.round(heroSt.maxHp || 140));
  const nextManaMax = Math.max(30, Math.round(heroSt.maxMana || 80));
  const nextMercMax = Math.max(120, Math.round(mercSt.maxHp || 420));
  c.hero.maxHp = nextHeroMax;
  c.hero.maxMana = nextManaMax;
  c.merc.maxHp = nextMercMax;
  if (fullHeal) {
    c.hero.hp = nextHeroMax;
    c.hero.mana = nextManaMax;
    c.merc.hp = nextMercMax;
    c.merc.reviveTicks = 0;
  } else {
    c.hero.hp = Math.min(nextHeroMax, Math.max(1, Math.round(c.hero.hp || nextHeroMax)));
    c.hero.mana = Math.min(nextManaMax, Math.max(0, Math.round(c.hero.mana ?? nextManaMax)));
    if (c.merc.hp > 0) c.merc.hp = Math.min(nextMercMax, Math.round(c.merc.hp));
  }
  c.hero.mp = c.hero.mana;
  c.hero.maxMp = c.hero.maxMana;
}

export function spawnZoneWaveV4(chronicle: any, sess: V4LiveRuntimeSession): void {
  const c = Game.combat;
  if (!c || !chronicle?.hasActiveCharacter?.()) return;
  projectV41LoadoutToHostGameV4();
  const sl = chronicle.getActiveSlot();
  const curr = chronicle.getCurrentDagNode();
  const heroSt = getHeroAggregatedStats();
  const mercSt = getMercAggregatedStats();

  if (isSafeCampNode(sl, curr)) {
    syncVitalsCapsFromGear(c, heroSt, mercSt, true);
    c.belt = { rejuv: 4, heal: 4, mana: 4 };
    c.enemies = [];
    c.hero.state = 'idle';
    c.hero.skillName = '营地整备';
    c.hero.elapsed = 0;
    _campMusterTicks = 0;
    return;
  }

  syncVitalsCapsFromGear(c, heroSt, mercSt, false);
  _waveSeq += 1;
  const act = Math.max(1, Math.min(5, Number(curr?.act || Math.ceil((curr?.depth || 1) / 3) || 1)));
  const mlvl = Math.max(1, Number(curr?.lvl || sl?.level || 1));
  const ppHpMult = 1 + ((Game.playersCount || 1) - 1) * 0.45;
  const baseHp = Math.round((38 + mlvl * 22 + Math.pow(mlvl, 1.52) * 3.6) * ppHpMult);
  const baseAtk = Math.max(2, Math.round(2 + mlvl * 1.25 + Math.pow(mlvl, 1.18) * 0.35));
  const isBossNode = curr?.type === 'boss';
  const roster = ACT_MONSTER_ROSTER[act] || ACT_MONSTER_ROSTER[1];
  const count = isBossNode ? 3 : 4;

  const uiEnemies: any[] = [];
  const v4Enemies: any[] = [];
  for (let i = 0; i < count; i++) {
    const isBoss = isBossNode && i === 0;
    const isElite = !isBoss && i === count - 1;
    const hp = Math.round(baseHp * (isBoss ? 3.2 : isElite ? 1.75 : 1.0));
    const atk = Math.round(baseAtk * (isBoss ? 1.65 : isElite ? 1.25 : 1.0));
    const bossMeta = ACT_BOSS_META[act] || ACT_BOSS_META[1];
    const baseName = roster[(nextDetUint32V4() + i) % roster.length];
    const name = isBoss ? bossMeta.name : isElite ? `★ 精英·${baseName}` : baseName;
    const uid = `mob_w${_waveSeq}_${i}`;
    const resBase = sl?.difficulty === 'hell' ? 45 : sl?.difficulty === 'nightmare' ? 22 : 8;
    const totalF = isBoss ? 24 : isElite ? 26 : 29 + (i % 3) * 2;
    uiEnemies.push({
      uid, id: uid, name, lvl: isBoss ? mlvl + 2 : isElite ? mlvl + 1 : mlvl,
      hp, maxHp: hp, isBoss, isElite, isUber: false,
      actBossId: isBoss ? bossMeta.bossId : null,
      bossId: isBoss ? bossMeta.bossId : null,
      combatRole: ROLES[i % ROLES.length],
      rawLightRes: resBase + (isElite ? 15 : 0),
      lowerResistTicks: 0, poisonDotTicks: 0, bleedDotTicks: 0,
      elapsed: i * 4, totalF, atkDmg: atk, _hitFlashFrames: 0,
    });
    v4Enemies.push({
      id: uid, x: 3.3 + i * 0.45, y: i % 3, life: hp, maxLife: hp,
      isEliteOrBoss: isBoss || isElite,
      resistances: [resBase, resBase, resBase, resBase, resBase, resBase],
      ailments: [], attackDamage: atk, attackIntervalFrames: totalF, deathSettled: false,
    });
  }
  c.enemies = uiEnemies;
  sess.getLiveWorld().enemies = v4Enemies;
}

export function computeHeroSkillHitDamageV4(
  sl: any,
  heroSt: any,
  kit: any,
  isAoe: boolean,
  skKey: HotbarSkillSlotKey = 'chain_light',
  targetEnemy: any = null,
): number {
  const activeV41 = getRegisteredV41SessionForHostV4();
  if (activeV41) {
    return computeV41AwareHeroSkillHitV4({
      sess: activeV41.getSession(),
      snap: activeV41.getCompiledLoadout(),
      sl,
      heroSt,
      kit,
      skKey,
      targetEnemy,
      isAoe,
    });
  }
  const lvl = Math.max(1, Number(sl?.level || 1));
  const v41Phys = Number(heroSt.v41WeaponPhys || 0);
  const wep = Game.equipped?.weapon;
  const wMin = v41Phys > 0 ? Math.max(4, v41Phys * 0.8) : Number(wep?.dmgMin ?? wep?.minDmg ?? (4 + lvl * 1.8));
  const wMax = v41Phys > 0 ? Math.max(wMin + 4, v41Phys * 1.25) : Number(wep?.dmgMax ?? wep?.maxDmg ?? (9 + lvl * 3.1));
  const roll = wMin + ((nextDetUint32V4() % 1000) / 1000) * Math.max(1, wMax - wMin);
  const edMult = 1 + Math.max(0, Number(heroSt.enhanced_damage_pct || 0) + Number(heroSt.inc_dmg_all_v2 || 0)) / 100;
  const pierceMult = 1 + Math.max(0, Number(heroSt.enemy_light_res_pierce || 0)) / 160;
  const skillPower = (16 + lvl * 9.5 + roll * 1.45) * edMult * pierceMult * (isAoe ? 0.88 : 1.38);
  const isCrit = (nextDetUint32V4() % 100) < Math.min(75, Math.max(8, Number(heroSt.crit_deadly_pct || 10)));
  const subMult = Math.max(1, Number(heroSt.sub_mastery_more_mult || 1));
  return Math.max(12, Math.round(skillPower * subMult * (kit?.isCaster ? 1.08 : 1.0) * (isCrit ? 1.55 : 1.0)));
}

function grantLootOnWaveClear(sl: any, curr: any, mlvl: number): void {
  const isBoss = curr?.type === 'boss';
  const roll = nextDetUint32V4() % 100;
  settleWaveLootIntoV41SessionV4({
    areaLevel: mlvl,
    isBoss,
    playersCount: Game.playersCount || 1,
    rollByte: roll,
  });
  if (isBoss && curr?.act && Array.isArray(sl?.unlockedWaypointActs) && !sl.unlockedWaypointActs.includes(curr.act)) {
    sl.unlockedWaypointActs.push(curr.act);
  }
}

function handleWaveClearedAndCruise(chronicle: any, sess: V4LiveRuntimeSession, sl: any, curr: any): void {
  const { zoneLvl: mlvl, dropLvl } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, curr);
  const xpGain = Math.round((48 + mlvl * 26) * (curr?.type === 'boss' ? 2.4 : 1.0));
  sl.xp = Math.max(0, Number(sl.xp || 0)) + xpGain;

  let leveled = false;
  while (sl.level < 99) {
    const req = calcXpRequiredForLevelV4(sl.level);
    if (req <= 0 || sl.xp < req) break;
    sl.xp -= req;
    sl.level += 1;
    leveled = true;
  }
  if (leveled) {
    void syncV41HeroProgressionFromHostSlotV4(sl);
    syncVitalsCapsFromGear(Game.combat, getHeroAggregatedStats(), getMercAggregatedStats(), true);
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    SoundFx.levelUpFanfare();
    pushLog(`★ 等级提升！${sl.heroName} 晋升至 Lv.${sl.level}（+5 属性点 / +1 技能点，生命法力全满）！`, 'q-unique font-bold');
  }

  grantLootOnWaveClear(sl, curr, dropLvl);
  AutoCruiseCore.wavesClearedInCurrentNode = (AutoCruiseCore.wavesClearedInCurrentNode || 0) + 1;
  const minWaves = AutoCruiseCore.getCurrentNodeMinWaves(curr);
  pushLog(`⚔ 清剿【${curr?.name || '荒野'}】第 ${AutoCruiseCore.wavesClearedInCurrentNode}/${minWaves} 波敌群，经验 +${xpGain}。`, 'text-emerald-300');

  if (sl.battleTrackMode !== 'waypoint' && AutoCruiseCore.wavesClearedInCurrentNode >= minWaves) {
    curr.cleared = true;
    sl.expeditionStreak = (sl.expeditionStreak || 0) + 1;
    if (curr.depth === 15) {
      const curDiff = sl.difficulty || 'normal';
      if (!Array.isArray(sl.clearedDifficulties)) sl.clearedDifficulties = [];
      if (!sl.clearedDifficulties.includes(curDiff)) sl.clearedDifficulties.push(curDiff);
      const nextDiff = curDiff === 'normal' ? 'nightmare' : curDiff === 'nightmare' ? 'hell' : null;
      if (nextDiff && Array.isArray(sl.unlockedDifficulties) && !sl.unlockedDifficulties.includes(nextDiff)) {
        sl.unlockedDifficulties.push(nextDiff);
      }
      void syncV41HeroProgressionFromHostSlotV4(sl);
      pushLog(`🏆 击败终章守关魔神【${curr.name}】！已解锁下一难度与圣物匣扩容！`, 'q-unique font-bold');
    }
    const nextIds: string[] = Array.isArray(curr.nextNodeIds) ? curr.nextNodeIds : [];
    const activeV41 = getRegisteredV41SessionForHostV4();
    const curBagLen = activeV41 ? activeV41.getSession().inventory.length : Game.bag.length;
    const bagCap = activeV41 ? BAG_CAPACITY_V41 : (typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48);
    const canAutoStep =
      AutoCruiseCore.cruiseMode !== 'manual' &&
      curBagLen < bagCap &&
      nextIds.length > 0 &&
      (nextIds.length === 1 || AutoCruiseCore.cruiseMode === 'full_auto' || AutoCruiseCore.cruiseMode === 'elite_snipe');

    if (canAutoStep) {
      sl.currentNodeId = nextIds[0];
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      chronicle.syncDagToLegacyMapNodes();
      const nextNode = chronicle.getCurrentDagNode();
      pushLog(`🧭 自动推进至 D${nextNode?.depth}【${nextNode?.name}】(Lv.${nextNode?.lvl})`, 'text-amber-200 font-semibold');
    }
  }
  chronicle.syncLedgerScopesAndSave?.();
  spawnZoneWaveV4(chronicle, sess);
  renderAll();
}

export function applyHeroHitSustainV4(c: any, heroSt: any, brFeel: any, hitCount: number, heroDmgSum: number): void {
  if (heroDmgSum <= 0) return;
  const lifeLeech = Math.max(0, Number(heroSt.life_leech_pct || 0) + Number(heroSt.spell_vamp_pct || 0) + (brFeel?.leechBonusPct ?? 0));
  const loh = Math.max(0, Number(heroSt.v41_life_on_hit || 0)) * Math.max(1, hitCount);
  if (lifeLeech > 0 || loh > 0) {
    c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + heroDmgSum * (lifeLeech / 100) * 0.35 + loh));
  }
  const manaLeech = Math.max(0, Number(heroSt.mana_leech_pct || 0));
  if (manaLeech > 0) {
    c.hero.mana = Math.min(c.hero.maxMana, Math.round((c.hero.mana + heroDmgSum * (manaLeech / 100) * 0.22) * 10) / 10);
    c.hero.mp = c.hero.mana;
  }
}

function stepHeroAndMercOffense(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, kit: any, alive: any[]): void {
  decayClassBuffTimersV4(c);
  const doctrine = String(kit?.doctrine || sl?.charBuild?.doctrine || 'A');
  const decision = decideNextHeroSkillV4(c, chronicle, sl, doctrine, alive, heroSt);
  const skKey = decision.skKey;
  const brFeel = getActiveSlotBranchProfileV4(sl)?.combatFeel;
  const baseF = calcMasteryActionFrames(skKey, heroSt, Boolean(kit?.isCaster));
  const totalF = Math.max(5, Math.min(22, baseF + (brFeel?.frameDelta ?? 0)));
  const actionF = Math.max(3, Math.floor(totalF * 0.55));
  const skSpec = kit?.skills?.[skKey] || kit?.skills?.chain_light || { name: '专精主攻', mana: 4 };
  c.hero.state = 'casting';
  c.hero.skillKind = skKey;
  c.hero.skillName = skSpec.name || '专精主攻';
  c.hero.totalF = totalF;
  c.hero.actionF = actionF;
  c.hero.elapsed = ((c.hero.elapsed || 0) + 1) % totalF;

  const manaPerTick = Math.max(0.35, Number(heroSt.v41_mana_regen_per_sec || c.hero.maxMana * 0.3) / 25);
  const lifePerTick = Math.max(0, Number(heroSt.v41_life_regen_per_sec || 0) / 25);
  c.hero.mana = Math.min(c.hero.maxMana, c.hero.mana + manaPerTick);
  if (lifePerTick > 0 && c.hero.hp > 0) c.hero.hp = Math.min(c.hero.maxHp, c.hero.hp + lifePerTick);

  for (const e of c.enemies) {
    if ((e._hitFlashFrames || 0) > 0) e._hitFlashFrames -= 1;
    if ((e.lowerResistTicks || 0) > 0) e.lowerResistTicks -= 1;
  }

  let heroDmgSum = 0;
  let mercDmgSum = 0;
  if (c.hero.elapsed === actionF && alive.length > 0) {
    c.queuedManualSkill = null;
    const manaCost = Math.min(14, Math.max(0, Number(skSpec.mana) ?? 4));
    if (c.hero.mana >= manaCost) c.hero.mana -= manaCost;
    const effTargetCap = Math.max(1, decision.targetCount + (skKey === 'chain_light' ? (brFeel?.extraTargets ?? 0) : 0));
    const hitTargets = alive.slice(0, Math.max(1, Math.min(alive.length, effTargetCap)));
    for (const tgt of hitTargets) {
      if (skKey === 'curse_lr') tgt.lowerResistTicks = 150;
      const rawHit = computeHeroSkillHitDamageV4(sl, heroSt, kit, hitTargets.length > 1, skKey, tgt);
      const dmg = Math.max(8, Math.round(rawHit * decision.damageMult * (brFeel?.damageMult ?? 1)));
      tgt.hp = Math.max(0, tgt.hp - dmg);
      tgt._hitFlashFrames = 4;
      heroDmgSum += dmg;
    }
    const loggedByClassLoop = applySkillHitResourceTransitionV4(c, chronicle, sl, heroSt, doctrine, skKey, hitTargets, heroDmgSum);
    applyHeroHitSustainV4(c, heroSt, brFeel, hitTargets.length, heroDmgSum);
    if (!loggedByClassLoop && c.tick % (totalF * 3) < totalF) {
      pushLog(`⚡ 【${c.hero.skillName}】命中 ${hitTargets[0].name}，造成 ${heroDmgSum} 点伤害！`, 'text-stone-300');
    }
  }

  if (c.merc.hp > 0 && alive.length > 0) {
    c.merc.totalF = Math.max(7, Number(mercSt.v41AttackFrames || c.merc.totalF || 12));
    c.merc.actionF = Math.max(3, Math.floor(c.merc.totalF * 0.5));
    c.merc.elapsed = ((c.merc.elapsed || 0) + 1) % c.merc.totalF;
    if (c.merc.elapsed === c.merc.actionF) {
      const mDmg = mercSt.v41EstimatedDps
        ? Math.max(8, Math.round((mercSt.v41EstimatedDps * c.merc.totalF) / 25))
        : Math.max(8, Math.round((10 + (sl.level || 1) * 6.5) * (1 + Number(mercSt.enhanced_damage_pct || 0) / 100)));
      alive[0].hp = Math.max(0, alive[0].hp - mDmg);
      alive[0]._hitFlashFrames = 3;
      mercDmgSum += mDmg;
    }
  } else if (c.merc.hp <= 0) {
    c.merc.reviveTicks = Math.max(0, (c.merc.reviveTicks || 100) - 1);
    if (c.merc.reviveTicks === 0) c.merc.hp = c.merc.maxHp;
  }

  const tickDmgSum = heroDmgSum + mercDmgSum;
  if (tickDmgSum > 0) c.recentDmgWindow.push({ tick: c.tick, dmg: tickDmgSum, heroDmg: heroDmgSum, mercDmg: mercDmgSum });
  c.recentDmgWindow = c.recentDmgWindow.filter((x: any) => c.tick - x.tick <= 125);
  const winTotal = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.dmg || 0), 0);
  const winHero = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.heroDmg ?? x.dmg ?? 0), 0);
  const winMerc = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.mercDmg || 0), 0);
  const elapsedSec = Math.max(1, Math.min(5, ((c.tick - (c.recentDmgWindow[0]?.tick ?? c.tick)) + 12) / 25));
  if (winTotal > 0) {
    c.liveTotalDps = Math.round(winTotal / elapsedSec);
    c.liveHeroDps = Math.round(winHero / elapsedSec);
    c.liveMercDps = Math.round(winMerc / elapsedSec);
  }
}

function stepEnemyCounterAndPotions(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[]): boolean {
  const brDr = getActiveSlotBranchProfileV4(sl)?.combatFeel.drBonusPct ?? 0;
  const netDrPct = Math.max(-50, Math.min(55, Number(heroSt.damage_reduced_pct || 0) + brDr));
  const drMult = 1 - netDrPct / 100;
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    e.elapsed = (e.elapsed || 0) + 1;
    if (e.elapsed >= e.totalF) {
      e.elapsed = 0;
      const hitMerc = c.merc.hp > 0 && (nextDetUint32V4() % 100) < 72;
      const rawHit = Math.max(1, Math.round((e.atkDmg || 4) * drMult));
      if (hitMerc) {
        const mBlk = Math.min(75, Math.max(0, Number(mercSt?.v41BlockPct || 0)));
        if (mBlk > 0 && (nextDetUint32V4() % 100) < mBlk) continue;
        const mDr = Math.max(0, Math.min(50, Number(mercSt?.damage_reduced_pct || 0)));
        const mHit = Math.max(1, Math.round((e.atkDmg || 4) * (1 - mDr / 100)));
        c.merc.hp = Math.max(0, c.merc.hp - mHit);
        if (c.merc.hp <= 0) c.merc.reviveTicks = 125;
      } else {
        applyV41HeroIncomingHitDefenseV4(c, heroSt, rawHit);
      }
    }
  }

  const potRule = Array.isArray(Game.gambits) ? Game.gambits.find((g: any) => g && g.kind === 'potion_hp') : null;
  const postureNow = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  const defaultPotPct = postureNow === 'survival' ? 65 : postureNow === 'speed' ? 35 : 48;
  const potRatio = potRule && potRule.enabled === false
    ? 0
    : Math.max(15, Math.min(85, Number(potRule?.threshold || defaultPotPct))) / 100;
  if (potRatio > 0 && c.hero.hp > 0 && c.hero.hp <= c.hero.maxHp * potRatio) {
    if (c.belt.heal > 0) {
      c.belt.heal -= 1;
      c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.48));
      SoundFx.potionGulp();
      pushLog('🧪 触发战术饮药：先驱饮用超强治疗药水恢复生命。', 'text-rose-300');
    } else if (c.belt.rejuv > 0) {
      c.belt.rejuv -= 1;
      c.hero.hp = Math.min(c.hero.maxHp, Math.round(c.hero.hp + c.hero.maxHp * 0.65));
      c.hero.mana = Math.min(c.hero.maxMana, Math.round(c.hero.mana + c.hero.maxMana * 0.65));
      SoundFx.potionGulp();
      pushLog('🧪 触发战术饮药：先驱饮用全面回复活力药水！', 'text-purple-300');
    }
  }
  if (c.hero.hp <= 0) {
    if (sl.realm === 'hardcore') {
      chronicle.settleDefeat(alive[0]?.name || '深渊敌群');
      return true;
    }
    c.hero.hp = c.hero.maxHp;
    c.hero.mana = c.hero.maxMana;
    c.belt = { rejuv: 4, heal: 4, mana: 4 };
    pushLog('⚜ 先驱触发营地圣光庇护，重整旗鼓恢复全部生命与药水！', 'text-amber-300');
  }
  return false;
}

export function stepLiveCombatTickV4(chronicle: any, sess: V4LiveRuntimeSession): void {
  const c = Game.combat;
  if (!c) return;
  if (!chronicle || !chronicle.initialized || !chronicle.hasActiveCharacter()) {
    const stepped = sess.stepLiveFrame(true);
    c.tick = sess.getLiveWorld().frame;
    ItemProcRuntime.totalProcTriggers = stepped.telemetry.triggerCounters.reduce((s, x) => s + x.actualExecuted, 0);
    return;
  }

  const sl = chronicle.getActiveSlot();
  if (!sl || sl.isStandbyPreview || sl.isFallenHardcore) return;
  const activeV41 = getRegisteredV41SessionForHostV4();
  if (activeV41 && isEquipmentStorageFullV41(activeV41.getSession())) {
    if (sl.currentNodeId !== 'd0_camp' || sl.battleTrackMode === 'waypoint' || !sl._manualCampHold) {
      sl.currentNodeId = 'd0_camp';
      sl.battleTrackMode = 'expedition';
      sl._manualCampHold = true;
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      chronicle.syncDagToLegacyMapNodes();
      chronicle.syncLedgerScopesAndSave?.();
      pushLog('共享仓库已满（500件），已安全返营暂停挂机。装备已保留；清理仓库后可手动继续征战。', 'text-amber-200');
      renderAll();
    }
    c.enemies = [];
    return;
  }
  const curr = chronicle.getCurrentDagNode();

  if (isSafeCampNode(sl, curr)) {
    c.tick = (c.tick || 0) + 1;
    const heroStCamp = getHeroAggregatedStats();
    syncVitalsCapsFromGear(c, heroStCamp, getMercAggregatedStats(), true);
    c.enemies = [];
    if (!sl._manualCampHold && AutoCruiseCore.cruiseMode !== 'manual') {
      _campMusterTicks += 1;
      const musterReq = Math.max(4, 8 - Math.floor(Number(heroStCamp.faster_run_walk || 0) / 20));
      const nextIds: string[] = Array.isArray(curr?.nextNodeIds) ? curr.nextNodeIds : [];
      if (_campMusterTicks >= musterReq && nextIds.length > 0) {
        _campMusterTicks = 0;
        sl.currentNodeId = nextIds[0];
        AutoCruiseCore.wavesClearedInCurrentNode = 0;
        chronicle.syncDagToLegacyMapNodes();
        const dest = chronicle.getCurrentDagNode();
        pushLog(`⚔ 先驱「${sl.heroName}」拔营出征，踏入 D${dest?.depth}【${dest?.name}】(Lv.${dest?.lvl})！`, 'text-amber-200 font-semibold');
        spawnZoneWaveV4(chronicle, sess);
        renderAll();
      }
    }
    return;
  }

  if (!Array.isArray(c.enemies) || !c.enemies.some((e: any) => e && e.hp > 0)) {
    spawnZoneWaveV4(chronicle, sess);
  }
  const alive = c.enemies.filter((e: any) => e && e.hp > 0);
  const stepped = sess.stepLiveFrame(true);
  const w = sess.getLiveWorld();
  c.tick = Math.max((c.tick || 0) + 1, w.frame);
  ItemProcRuntime.totalProcTriggers = stepped.telemetry.triggerCounters.reduce((s, x) => s + x.actualExecuted, 0);

  const heroSt = getHeroAggregatedStats();
  const mercSt = getMercAggregatedStats();
  syncVitalsCapsFromGear(c, heroSt, mercSt, false);
  stepHeroAndMercOffense(c, chronicle, sl, heroSt, mercSt, getActiveMasteryKit(), alive);
  if (stepEnemyCounterAndPotions(c, chronicle, sl, heroSt, mercSt, alive)) return;

  w.hero.life = Math.round(c.hero.hp);
  w.hero.maxLife = c.hero.maxHp;
  w.hero.mana = Math.round(c.hero.mana);
  w.hero.maxMana = c.hero.maxMana;
  for (let i = 0; i < w.enemies.length && i < c.enemies.length; i++) w.enemies[i].life = c.enemies[i].hp;

  StageBridge.notifyTick();
  if (!c.enemies.some((e: any) => e.hp > 0)) {
    handleWaveClearedAndCruise(chronicle, sess, sl, curr);
    getUiHooks().renderBattleDynamic();
    return;
  }
  if (c.tick % 2 === 0) getUiHooks().renderBattleDynamic();
  if (c.tick % 10 === 0) getUiHooks().renderHud();
}
