/**
 * PerpetualDusk V4 / V4.1 · Live Combat Defense, Potion Automation & DPS Window Helpers (Pure Zero-DOM)
 */

import type { Vec6 } from '../contracts/index.js';
import { createRngStreamsV4, drawCombatUint32V4 } from '../foundation/rng.js';
import { triggerDirectedKeystoneOnDefenseEventV4 } from '../masteries/secondaryAndKeystone/directedKeystoneRuntime.js';
import { overlayLiveHostTacticalDefenseV44, resolveEffectiveHeroDodgeChanceV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { pushLog } from '../../ports.js';
import { POTION_FAILURE_TEXT_V4, useBeltPotionV4 } from './shellBeltPotionsV4.js';
import { Game } from '../../state.js';
import { applyV41HeroIncomingHitDefenseV4 } from './v41SingleSourceBridgeV4.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';
import {
  applyEnemyHitEffectsV42,
  calcEffectiveMonsterRegenPctV42,
  computeHeroStatusModifiersV42,
  createEnemyStatusRuntimeStateV42,
  getActiveEnemyAurasV42,
  getActiveEnemyConvictionStripV42,
  resolveBloodManaOnSpendV42,
  resolveElectricThornsOnHeroMeleeHitV42,
  stepEnemyStatusFrameV42,
  type ActiveEnemyAurasV42,
  type AntiAffixGambitConfigV42,
  type EnemyStatusRuntimeStateV42,
  type HeroStatusDefenseInputV42,
  type HeroStatusModifiersV42,
  type LiveEnemyStatusUnitV42,
} from './enemyAffixAndCurseRuntimeV42.js';

import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { resolveDefenseReactionV4 } from '../runtime/frameCombatResolution.js';
import { applyDamageToCompanionV4 } from '../runtime/unitsAndCorpses.js';
import { stepMercLeashV4 } from './shellMercRescueV4.js';
import { captureOnlineDefeatPostMortemHostV44, recordOnlineHeroIncomingHitHostV44 } from './liveSessionTelemetryHostV44.js';

export function updateLiveDpsWindowV4(c: any, heroDmgSum: number, mercDmgSum: number): void {
  const tickDmgSum = heroDmgSum + mercDmgSum;
  if (tickDmgSum > 0) {
    c.recentDmgWindow.push({ tick: c.tick, dmg: tickDmgSum, heroDmg: heroDmgSum, mercDmg: mercDmgSum });
  }
  c.recentDmgWindow = c.recentDmgWindow.filter((x: any) => c.tick - x.tick <= 125);
  const winTotal = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.dmg || 0), 0);
  const winHero = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.heroDmg ?? x.dmg ?? 0), 0);
  const winMerc = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.mercDmg || 0), 0);
  const elapsedSec = Math.max(0.5, Math.min(5, ((c.tick - (c.recentDmgWindow[0]?.tick ?? c.tick)) + 1) / 25));
  if (winTotal > 0) {
    c.liveTotalDps = Math.round(winTotal / elapsedSec);
    c.liveHeroDps = Math.round(winHero / elapsedSec);
    c.liveMercDps = Math.round(winMerc / elapsedSec);
  } else {
    c.liveTotalDps = 0;
    c.liveHeroDps = 0;
    c.liveMercDps = 0;
  }
}

function tryAutomaticPotionV4(c: any, who: string, kind: string): void {
  const result = useBeltPotionV4(c, who, kind, true);
  if (result.ok === false && result.reason === 'cooldown') return;
  c.autoRescueStatus ??= {};
  const status = result.ok === true ? `used_${result.kind}` : result.reason;
  if (result.ok === true || c.autoRescueStatus[`${who}:${kind}`] !== status) {
    const name = who === 'merc' ? '佣兵' : '先驱';
    pushLog(result.ok === true ? `🧪 战术救护：${name}使用腰带药水。`
      : `🧪 战术救护：${name}${POTION_FAILURE_TEXT_V4[result.reason]}（共享库存：先驱优先）`, 'text-emerald-300');
  }
  c.autoRescueStatus[`${who}:${kind}`] = status;
}

function stepTacticalPotionsV4(c: any, postureNow: string): void {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  const potRule = gambits.find((g: any) => g && (g.kind === 'self_heal' || g.kind === 'potion_hp'));
  const defaultPotPct = postureNow === 'survival' ? 65 : postureNow === 'speed' ? 35 : 48;
  const potRatio = potRule && potRule.enabled === false
    ? 0 : Math.max(15, Math.min(85, Number(potRule?.threshold ?? defaultPotPct))) / 100;
  if (potRatio > 0 && c.hero.hp > 0 && c.hero.hp <= c.hero.maxHp * potRatio) {
    tryAutomaticPotionV4(c, 'hero', 'heal');
  }
  const manaRule = gambits.find((g: any) => g && (g.kind === 'self_mana' || g.kind === 'potion_mana'));
  if (manaRule && manaRule.enabled !== false && c.hero.hp > 0) {
    const manaRatio = Math.max(10, Math.min(75, Number(manaRule.threshold ?? 25))) / 100;
    if (c.hero.mana <= c.hero.maxMana * manaRatio) tryAutomaticPotionV4(c, 'hero', 'mana');
  }
  const mercHealRule = gambits.find((g: any) => g && g.kind === 'merc_heal');
  if (mercHealRule && mercHealRule.enabled !== false && c.merc?.hp > 0) {
    const mRatio = Math.max(15, Math.min(75, Number(mercHealRule.threshold ?? 38))) / 100;
    if (c.merc.hp <= c.merc.maxHp * mRatio) tryAutomaticPotionV4(c, 'merc', 'heal');
  }
}

function stepTacticalEscapeV4(c: any, chronicle: any, sl: any): boolean {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  if (c.activeWaveV42?.lootContextV42?.sourceKind === 'realm') return false;
  const evacRule = gambits.find((g: any) => g && g.kind === 'evacuate');
  if (evacRule && evacRule.enabled !== false && c.hero.hp > 0 && c.belt.heal <= 0 && c.belt.rejuv <= 0) {
    const eRatio = Math.max(10, Math.min(55, Number(evacRule.threshold || 25))) / 100;
    if (c.hero.hp <= c.hero.maxHp * eRatio) {
      chronicle.invalidateOfflineQualification?.('retreat');
      sl.currentNodeId = 'd0_camp';
      sl.battleTrackMode = 'expedition';
      sl._manualCampHold = true;
      c.enemies = [];
      c.hero.hp = c.hero.maxHp;
      chronicle.syncDagToLegacyMapNodes?.();
      pushLog('🚪 触发濒危自动回城：生命跌破安全线且腰带告罄，已安全撤回营地！', 'text-amber-300 font-bold');
      return true;
    }
  }
  return false;
}

function syncEnemiesAfterKernelReaction(c: any, w: SimBattleWorldV4, beforeLifeSum: number): void {
  for (const target of c.enemies) {
    const sim = w.enemies.find((e) => e.id === target.id);
    if (sim) target.hp = sim.life;
  }
  const damage = beforeLifeSum - w.enemies.reduce((sum, e) => sum + e.life, 0);
  if (damage > 0) updateLiveDpsWindowV4(c, damage, 0);
}

function applyLiveReaction(
  c: any,
  w: SimBattleWorldV4,
  attacker: any,
  event: Parameters<typeof resolveDefenseReactionV4>[2],
): void {
  const enemy = w.enemies.find((e) => e.id === attacker.id);
  if (!enemy) return;
  const prevShield = c.hero.absorbShield ?? 0;
  w.hero.life = c.hero.hp;
  w.hero.mana = c.hero.mana;
  w.hero.shield = prevShield;
  const before = w.enemies.reduce((sum, e) => sum + e.life, 0);
  resolveDefenseReactionV4(w, enemy, event, c.defenseEvents);
  c.hero.hp = w.hero.life;
  c.hero.mp = c.hero.mana = w.hero.mana;
  c.hero.absorbShield = w.hero.shield;
  if (w.hero.shield > prevShield + 0.5) {
    c.absorbShieldTicks = Math.max(c.absorbShieldTicks || 0, 150);
  }
  syncEnemiesAfterKernelReaction(c, w, before);
}

function tryInterceptHitWithFrontlineCompanionV43(
  c: any,
  w: SimBattleWorldV4 | undefined,
  e: any,
  rngState: { rng: any },
  statusCtx: CounterStatusCtxV42,
): boolean {
  const comps = Array.isArray(w?.companions) ? w!.companions : [];
  if (comps.length === 0) return false;
  const heavyGuard = comps.find((u) => u.state === 'ACTIVE' && (u.role === 'skeleton_guard' || u.role === 'golem' || u.role === 'bear'));
  const vanguard = heavyGuard ?? comps.find((u) => u.state === 'ACTIVE' && (u.role === 'skeleton_warrior' || u.role === 'wolf'));
  if (!vanguard) return false;
  const baseChance = heavyGuard ? 78 : 42;
  const interceptPct = e.snipeProb > 0 ? Math.max(12, Math.round(baseChance * (1 - e.snipeProb))) : baseChance;
  if ((drawCombatUint32V4(rngState) % 100) >= interceptPct) return false;

  const fanatMult = (e.attackElement ?? 'phys') === 'phys' && (statusCtx.auras?.fanaticismPhysMult ?? 1) > 1
    ? statusCtx.auras!.fanaticismPhysMult
    : 1;
  const rawHit = Math.max(1, Math.round((e.atkDmg || 4) * fanatMult * (heavyGuard ? 0.72 : 0.88)));
  const outcome = applyDamageToCompanionV4(vanguard, rawHit, w!.frame);
  if (outcome === 'undead_passive_death') {
    w!.companions = w!.companions.filter((u) => u.uid !== vanguard.uid);
  }
  const simAttacker = w!.enemies.find((t) => t.id === e.id);
  if (simAttacker && w!.keystoneConfig?.template === 'DefenseReaction' && w!.frame >= w!.keystoneState.icdEndFrame && w!.build) {
    if ((drawCombatUint32V4(rngState) % 100) < 35) {
      const prevShield = c.hero.absorbShield ?? 0;
      w!.hero.shield = prevShield;
      const before = w!.enemies.reduce((sum, x) => sum + x.life, 0);
      triggerDirectedKeystoneOnDefenseEventV4(w!, evaluateSkillPoolsV4(w!.build, w!.hero.softSkills), 'on_block', simAttacker, c.defenseEvents);
      c.hero.absorbShield = w!.hero.shield;
      if (w!.hero.shield > prevShield + 0.5) c.absorbShieldTicks = Math.max(c.absorbShieldTicks || 0, 150);
      syncEnemiesAfterKernelReaction(c, w!, before);
    }
  }
  return true;
}

function buildHeroDefenseInputV42(st: any, branchDr = 0): HeroStatusDefenseInputV42 {
  const res = st?.v41Res ?? [0, 0, 0, 0, 0, 0];
  const uncapped: Vec6 = typeof st?.uncapped_fire_resist === 'number'
    ? [
        res[0] ?? 0,
        st.uncapped_fire_resist,
        st.uncapped_cold_resist ?? res[2] ?? 0,
        st.uncapped_lightning_resist ?? res[3] ?? 0,
        st.uncapped_poison_resist ?? res[4] ?? 0,
        st.uncapped_magic_resist ?? st.magic_resist ?? res[5] ?? 0,
      ]
    : [res[0] ?? 0, res[1] ?? 0, res[2] ?? 0, res[3] ?? 0, res[4] ?? 0, res[5] ?? 0];
  const maxResCaps: Vec6 = [
    75,
    Number(st?.max_fire_resist_cap ?? 95),
    Number(st?.max_cold_resist_cap ?? 95),
    Number(st?.max_lightning_resist_cap ?? 95),
    Number(st?.max_poison_resist_cap ?? 95),
    Number(st?.max_magic_resist_cap ?? 95),
  ];
  return {
    uncappedResistances: uncapped,
    maxResCaps,
    armor: st?.totalDefense ?? st?.defense ?? 0,
    physDr: st?.v41PhysDr ?? (st?.damage_reduced_pct || 0) / 100,
    genericDr: branchDr / 100,
    basePhysVuln: st?.v41PhysVuln ?? 0,
  };
}

function toLiveStatusUnitV42(e: any): LiveEnemyStatusUnitV42 {
  const affixIds = Array.isArray(e?.affixIds) ? e.affixIds : Array.isArray(e?.affixes) ? e.affixes : undefined;
  return {
    id: String(e?.id ?? e?.uid ?? ''),
    hp: Number(e?.hp ?? 0),
    lvl: e?.lvl,
    atkDmg: Number(e?.atkDmg ?? 0),
    isUber: Boolean(e?.isUber),
    isUberMephisto: Boolean(e?.isUberMephisto),
    convictionStrip: e?.convictionStrip,
    affixIds,
    cursePool: e?.cursePool,
    curseChance: e?.curseChance,
    dotKind: e?.dotKind,
    altDotKind: e?.altDotKind,
    dotChance: e?.dotChance,
    electricThorns: e?.electricThorns,
    manaBurnPct: e?.manaBurnPct,
  };
}

function hasV42StatusContext(c: any, alive: any[]): boolean {
  if (c?.enemyStatusV42) return true;
  for (const e of alive) {
    if (!e) continue;
    if (
      (e.affixIds?.length ?? 0) > 0 || (e.affixes?.length ?? 0) > 0 || (e.cursePool?.length ?? 0) > 0 ||
      Boolean(e.dotKind) || (e.manaBurnPct ?? 0) > 0 || Boolean(e.electricThorns) ||
      (e.regenPctPerSec ?? 0) > 0 || Boolean(e.isUber) || (e.convictionStrip ?? 0) > 0 ||
      Boolean(e.pierceAllies) || (e.snipeProb ?? 0) > 0
    ) {
      return true;
    }
  }
  return false;
}

function readAntiAffixGambitV42(): AntiAffixGambitConfigV42 | undefined {
  const gambits = Array.isArray(Game.gambits) ? Game.gambits : [];
  const rule = gambits.find((g: any) => g && g.kind === 'anti_affix_ward');
  if (!rule) return undefined;
  return { enabled: rule.enabled !== false, thresholdPct: Number(rule.threshold ?? 72) };
}

function syncStatusMirrorFieldsV42(c: any, state: EnemyStatusRuntimeStateV42, mods: HeroStatusModifiersV42): void {
  c.enemyStatusV42 = state;
  c.heroStatusModifiersV42 = mods;
  c.arcaneWardTicks = state.arcaneWardTicks;
  c.heroAmplifyTicks = state.curses.amplify;
}

function stepEnemyRegenV42(c: any, w?: SimBattleWorldV4): void {
  for (const e of c.enemies) {
    if (!e || e.hp <= 0 || e.hp >= e.maxHp || !(e.regenPctPerSec > 0)) continue;
    const simE = w?.enemies.find((t) => t.id === e.id);
    const hasPoison = (e.poisonDotTicks ?? 0) > 0 || Boolean(simE?.ailments?.some((a: any) => a?.element === 'poison'));
    const hasBleed = (e.bleedDotTicks ?? 0) > 0 || Boolean(simE?.ailments?.some((a: any) => a?.element === 'phys' || a?.kind === 'bleed'));
    const effPct = calcEffectiveMonsterRegenPctV42(e.regenPctPerSec, hasPoison, hasBleed);
    if (effPct <= 0) continue;
    const heal = (e.maxHp * (effPct / 100)) / 25;
    e.hp = Math.min(e.maxHp, e.hp + heal);
    if (simE) simE.life = e.hp;
  }
}

export function applyHeroMeleeElectricThornsV42(
  c: any,
  heroSt: any,
  enemy: any,
  alive: any[],
  branchDr = 0,
): { readonly triggered: boolean; readonly damage: number; readonly reason: string } {
  const state: EnemyStatusRuntimeStateV42 = c.enemyStatusV42 ?? createEnemyStatusRuntimeStateV42(c.tick ?? 0);
  const res = resolveElectricThornsOnHeroMeleeHitV42({
    state,
    isMeleeHit: true,
    heroHp: c.hero.hp,
    heroDefense: buildHeroDefenseInputV42(heroSt, branchDr),
    enemy: toLiveStatusUnitV42(enemy),
    aliveEnemies: alive.map(toLiveStatusUnitV42),
  });
  c.enemyStatusV42 = res.state;
  if (res.triggered) {
    const lost = Math.max(0, c.hero.hp - res.nextHeroHp);
    c.hero.hp = res.nextHeroHp;
    if (lost > 0) recordOnlineHeroIncomingHitHostV44({ frame: c.tick ?? 0, element: 'light', mitigatedDamage: lost, sourceName: String(enemy?.name || '闪电荆棘'), affixIds: ['electric_thorns'] });
  }
  return { triggered: res.triggered, damage: res.damage, reason: res.reason };
}

export function applyBloodManaOnHeroSpendV42(
  c: any,
  actualManaSpent: number,
): { readonly hpLost: number; readonly nextHp: number } {
  const state: EnemyStatusRuntimeStateV42 | undefined = c?.enemyStatusV42;
  if (!state) return { hpLost: 0, nextHp: c?.hero?.hp ?? 0 };
  const res = resolveBloodManaOnSpendV42(state, c.hero.hp, actualManaSpent);
  if (res.hpLost > 0) recordOnlineHeroIncomingHitHostV44({ frame: c.tick ?? 0, element: 'magic', mitigatedDamage: res.hpLost, sourceName: '血魔法诅咒' });
  c.hero.hp = res.nextHp;
  return res;
}

export function getLiveEnemyConvictionStripV42(c: any): number {
  const enemies = Array.isArray(c?.enemies) ? c.enemies : [];
  return getActiveEnemyConvictionStripV42(enemies.map(toLiveStatusUnitV42));
}

export function incomingDamage(
  e: any,
  st: any,
  posture = 1,
  branchDr = 0,
  statusMods?: HeroStatusModifiersV42,
  auras?: ActiveEnemyAurasV42,
): number {
  const type = e.attackElement ?? 'phys';
  const fanatMult = type === 'phys' && (auras?.fanaticismPhysMult ?? 1) > 1 ? auras!.fanaticismPhysMult : 1;
  const d = (e.atkDmg || 4) * (1 - (e._v44RoarDebuff ?? 0)) * posture * fanatMult;
  const dr = statusMods ? statusMods.physDr : (st.v41PhysDr ?? (st.damage_reduced_pct || 0) / 100);
  const res = statusMods ? statusMods.effectiveResistances : (st.v41Res ?? [0, 0, 0, 0, 0, 0]);
  const physVuln = statusMods ? statusMods.physVulnerability : (st.v41PhysVuln ?? 0);
  const result = resolveResistancesAndArmorV4({
    attackerLevel: e.lvl ?? 1,
    preMitByElement: [type === 'phys' ? d : 0, type === 'fire' ? d : 0, type === 'cold' ? d : 0,
      type === 'light' ? d : 0, type === 'poison' ? d : 0, type === 'magic' ? d : 0],
    target: {
      isMonster: false, resistances: res,
      playerMaxResCaps: [75, 95, 95, 95, 95, 95], armor: e.bypassDef ? 0 : (st.totalDefense ?? st.defense ?? 0),
      physDr: dr, genericDr: branchDr / 100, vulnerabilityByElement: [physVuln, 0, 0, 0, 0, 0],
      currentLife: 0, currentShield: 0, currentMana: 0,
    },
  });
  return Math.max(1, Math.round(result.totalMitigatedDamage));
}

interface CounterStatusCtxV42 {
  readonly enabled: boolean;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly liveUnits: readonly LiveEnemyStatusUnitV42[];
  readonly auras?: ActiveEnemyAurasV42;
  heroMods?: HeroStatusModifiersV42;
}

function initCounterStatusCtxV42(c: any, heroSt: any, alive: any[], brDr: number): CounterStatusCtxV42 {
  const heroDefense = buildHeroDefenseInputV42(heroSt, brDr);
  if (!hasV42StatusContext(c, alive)) {
    return { enabled: false, heroDefense, liveUnits: [] };
  }
  const liveUnits = alive.map(toLiveStatusUnitV42);
  const curState: EnemyStatusRuntimeStateV42 = c.enemyStatusV42 ?? createEnemyStatusRuntimeStateV42(c.tick ?? 0);
  const stepRes = stepEnemyStatusFrameV42({
    state: curState,
    heroHp: c.hero.hp,
    heroMaxHp: c.hero.maxHp,
    heroDefense,
    aliveEnemies: liveUnits,
    antiAffixGambit: readAntiAffixGambitV42(),
  });
  if (c.hero.hp > stepRes.heroHp) {
    const dotEl = curState.dots.poison ? 'poison' : curState.dots.burn ? 'fire' : 'phys';
    recordOnlineHeroIncomingHitHostV44({ frame: c.tick ?? 0, element: dotEl, mitigatedDamage: c.hero.hp - stepRes.heroHp, sourceName: '持续异常伤害' });
  }
  c.hero.hp = stepRes.heroHp;
  const heroMods = computeHeroStatusModifiersV42(stepRes.state, heroDefense, liveUnits);
  syncStatusMirrorFieldsV42(c, stepRes.state, heroMods);
  return { enabled: true, heroDefense, liveUnits, auras: getActiveEnemyAurasV42(liveUnits), heroMods };
}

function applyEnemyHitToHeroV42(
  c: any,
  e: any,
  defense: any,
  heroSt: any,
  postureTakenMult: number,
  brDr: number,
  w: SimBattleWorldV4 | undefined,
  statusCtx: CounterStatusCtxV42,
): void {
  const dmg = e.percentStrikeV42 ? Math.max(1, c.hero.maxHp * e.percentStrikeV42)
    : incomingDamage(e, heroSt, postureTakenMult, brDr, statusCtx.heroMods, statusCtx.auras);
  const hpBeforeHit = c.hero.hp;
  const hit = applyV41HeroIncomingHitDefenseV4(
    c, defense, dmg, w?.hero.manaTacticalFloor, !w || w.frame >= (w.hero.dodgeReadyFrame ?? 0),
    w ?? c,
  );
  if (!hit.avoided && hpBeforeHit > c.hero.hp) {
    const elRaw = String(e?.attackElement || 'phys');
    const el = (['phys', 'fire', 'cold', 'light', 'poison', 'magic'].includes(elRaw) ? elRaw : 'phys') as any;
    const affs = Array.isArray(e?.affixIds) ? e.affixIds : Array.isArray(e?.affixes) ? e.affixes : undefined;
    recordOnlineHeroIncomingHitHostV44({ frame: c.tick ?? 0, element: el, mitigatedDamage: hpBeforeHit - c.hero.hp, sourceName: String(e?.name || '深渊敌群'), affixIds: affs });
  }
  if (w && hit.event) applyLiveReaction(c, w, e, hit.event);
  if (!statusCtx.enabled || hit.avoided) return;
  const streams = (w ?? c).rng;
  const effectOut = applyEnemyHitEffectsV42({
    state: c.enemyStatusV42 ?? createEnemyStatusRuntimeStateV42(c.tick ?? 0),
    streams,
    enemy: toLiveStatusUnitV42(e),
    currentMana: c.hero.mana ?? 0,
    manaTacticalFloor: w?.hero.manaTacticalFloor ?? 0,
  });
  if (w?.rng) w.rng = effectOut.streams;
  else c.rng = effectOut.streams;
  c.hero.mana = c.hero.mp = effectOut.nextMana;
  statusCtx.heroMods = computeHeroStatusModifiersV42(effectOut.state, statusCtx.heroDefense, statusCtx.liveUnits);
  syncStatusMirrorFieldsV42(c, effectOut.state, statusCtx.heroMods);
}

function overlayKernelAvoidanceOnDefenseV43(c: any, heroSt: any, w: SimBattleWorldV4 | undefined, maneuverDodgeBonus: number): any {
  const defense = { ...heroSt };
  const baseDodge = Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12);
  const kernelDodge = (w ? resolveEffectiveHeroDodgeChanceV44(w) : 0) * 100;
  if (maneuverDodgeBonus > 0 || kernelDodge > baseDodge) {
    defense.v41_dodge_pct = Math.min(75, Math.max(baseDodge, kernelDodge) + maneuverDodgeBonus);
  }
  if (!w) return defense;
  if ((w.hero.manaShieldRatio ?? 0) > 0 || c.stormShieldTicks > 0) {
    defense.v41_mana_shield_ratio = Math.max(
      w.hero.manaShieldRatio ?? 0,
      c.stormShieldTicks > 0 ? (c.stormShieldRatio || 0) : 0,
      Number(heroSt.v41_mana_shield_ratio || 0),
    );
  }
  if ((w.hero.shieldBlockChance ?? 0) > 0 || c.holyShieldBuffTicks > 0) {
    defense.shield_block_pct = Math.max(Number(heroSt.shield_block_pct || 0), (w.hero.shieldBlockChance ?? 0) * 100);
    if ((w.hero.shieldBlockChance ?? 0) > 0) defense.v41_has_block_shield = true;
  }
  if ((w.hero.weaponParryChance ?? 0) > 0) {
    defense.v41_weapon_parry_pct = Math.max(Number(heroSt.v41_weapon_parry_pct || 0), w.hero.weaponParryChance * 100);
  }
  return defense;
}

export function stepEnemyCounterAndPotionsV4(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[], w?: SimBattleWorldV4): boolean {
  const rngState = w ?? c;
  rngState.rng ??= createRngStreamsV4(4206);
  const postureNow = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  const postureTakenMult = postureNow === 'speed' ? 1.10 : postureNow === 'survival' ? 0.88 : 1.0;
  const { heroStEff, brDrEffPct: brDr } = overlayLiveHostTacticalDefenseV44(
    heroSt, getActiveSlotBranchProfileV4(sl)?.combatFeel.drBonusPct ?? 0, w,
  );
  heroSt = heroStEff;
  const maneuverDodgeBonus = (c.tacticalManeuverBuffTicks || 0) > 0 ? 35 : 0;
  c.defenseEvents = [];
  const defense = overlayKernelAvoidanceOnDefenseV43(c, heroSt, w, maneuverDodgeBonus);
  const statusCtx = initCounterStatusCtxV42(c, heroSt, alive, brDr);
  if (statusCtx.enabled) stepEnemyRegenV42(c, w);
  if ((c.mercLeashCd || 0) > 0) c.mercLeashCd -= 1;
  stepMercLeashV4(c);
  stepTacticalPotionsV4(c, postureNow);
  const speedAuraMult = statusCtx.auras?.fanaticismSpeedMult ?? 1;
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    const enemy = w?.enemies.find((t) => t.id === e.id);
    const chillMult = w && (enemy?.chilledUntil ?? 0) > w.frame ? 0.8 : 1;
    const leapMult = w && (enemy?.leapSlowEndFrame ?? 0) > w.frame ? Math.max(0.75, 1 - (enemy?.leapSlowPct ?? 0)) : 1;
    e.elapsed = (e.elapsed || 0) + chillMult * leapMult * speedAuraMult;
    if (e.elapsed >= e.totalF) {
      e.elapsed = 0;
      e._v44RoarDebuff = w && (enemy?.roarAttackDebuffEndFrame ?? 0) > w.frame ? (enemy?.roarAttackDebuffRatio ?? 0) : 0;
      const mercTargetPct = e.snipeProb > 0 ? Math.max(10, Math.round(72 * (1 - e.snipeProb))) : 72;
      const hitMerc = c.merc.hp > 0 && (c.mercLeashEndTick ?? 0) <= (c.tick ?? 0) && (drawCombatUint32V4(rngState) % 100) < mercTargetPct;
      if (hitMerc) {
        const mBlk = Math.min(75, Math.max(0, Number(mercSt?.v41BlockPct || 0)));
        if (mBlk > 0 && (drawCombatUint32V4(rngState) % 100) < mBlk) {
          c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + (mercSt.v41BlockHeal ?? 0));
          continue;
        }
        const mHit = incomingDamage(e, mercSt, 1, 0, undefined, statusCtx.auras);
        c.merc.hp = Math.max(0, c.merc.hp - mHit);
        if (c.merc.hp <= 0) c.merc.reviveTicks = 125;
        if (e.pierceAllies) applyEnemyHitToHeroV42(c, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx);
      } else if (tryInterceptHitWithFrontlineCompanionV43(c, w, e, rngState, statusCtx)) {
        if (e.pierceAllies) applyEnemyHitToHeroV42(c, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx);
      } else {
        applyEnemyHitToHeroV42(c, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx);
      }
      stepMercLeashV4(c);
      stepTacticalPotionsV4(c, postureNow);
    }
  }
  if (stepTacticalEscapeV4(c, chronicle, sl)) return true;
  if (c.hero.hp <= 0) {
    if (c.activeWaveV42?.lootContextV42?.sourceKind === 'realm') return true;
    chronicle.invalidateOfflineQualification?.('defeat');
    if (sl.realm === 'hardcore') {
      chronicle.settleDefeat(alive[0]?.name || '深渊敌群');
      return true;
    }
    captureOnlineDefeatPostMortemHostV44(chronicle, alive[0]?.name || '深渊敌群', alive[0]);
    const cleanState = createEnemyStatusRuntimeStateV42(c.tick ?? 0);
    syncStatusMirrorFieldsV42(c, cleanState, computeHeroStatusModifiersV42(cleanState, statusCtx.heroDefense, statusCtx.liveUnits));
    c.hero.hp = c.hero.maxHp;
    c.hero.mp = c.hero.mana = c.hero.maxMana;
    c.belt = { rejuv: 4, heal: 4, mana: 4 };
    pushLog('⚜ 先驱触发营地圣光庇护，重整旗鼓恢复全部生命与药水！', 'text-amber-300');
  }
  return false;
}
