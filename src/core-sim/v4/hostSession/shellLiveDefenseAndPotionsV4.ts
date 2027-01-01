/** V4.6 · Live Combat Defense, Splash, Graze, Stacked DoTs & Potion Helpers (Zero-DOM) */

import type { Vec6 } from '../contracts/index.js';
import { createRngStreamsV4, drawCombatUint32V4, rollChanceV4 } from '../foundation/rng.js';
import { triggerDirectedKeystoneOnDefenseEventV4 } from '../masteries/secondaryAndKeystone/directedKeystoneRuntime.js';
import { overlayLiveHostTacticalDefenseV44, resolveEffectiveHeroDodgeChanceV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { consumeHeroTimedShieldTrackersV48 } from '../runtime/frameAilmentAndDefenseV43.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { pushLog } from '../../ports.js';
import { stepTacticalEscapeV46, stepTacticalPotionsV46 } from './liveDefenseTacticalHelpersV46.js';
import { Game } from '../../state.js';
import { applyV41HeroIncomingHitDefenseV4 } from './v41SingleSourceBridgeV4.js';
import { getActiveSlotBranchProfileV4 } from './v4BranchIdentityV4.js';
import {
  applyDotToMercV46,
  applyEnemyHitEffectsV42,
  calcEffectiveMonsterRegenPctV42,
  computeElementalEnchantedBonusDirectV46,
  computeHeroStatusModifiersV42,
  consumeTeleportAmbushMarkV46,
  createEnemyStatusRuntimeStateV42,
  getActiveEnemyAurasV42,
  getActiveEnemyConvictionStripV42,
  resolveBloodManaOnSpendV42,
  resolveElectricThornsOnHeroMeleeHitV42,
  stepEnemyStatusFrameV42,
  THREAT_CONSTANTS_V46,
  type ActiveEnemyAurasV42,
  type AntiAffixGambitConfigV42,
  type EnemyStatusRuntimeStateV42,
  type HeroStatusModifiersV42,
} from './enemyAffixAndCurseRuntimeV42.js';
import {
  buildHeroDefenseInputV46,
  type CounterStatusCtxV42,
  syncStatusMirrorFieldsV42,
  ensureCombatStatusRuntimeModeV46,
  getActiveThreatPressureV46,
  hasPendingWaveDeathEventsV46,
  recordHeroDotStepHitsV46,
  resolvePlagueWardOnHitCleanseV46,
  shouldGenerateFrontlineSplashV46,
  stepFramePendingDeathBurstsLiveV46,
  toLiveEnemyStatusUnitV46,
} from './enemyThreatLiveRuntimeV46.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { resolveDefenseReactionV4 } from '../runtime/frameCombatResolution.js';
import { applyDamageToCompanionV4 } from '../runtime/unitsAndCorpses.js';
import { stepMercLeashV4 } from './shellMercRescueV4.js';
import { captureOnlineDefeatPostMortemHostV44, recordCombatHeroHitAndLethalHostV44 } from './liveSessionTelemetryHostV44.js';

export function updateLiveDpsWindowV4(c: any, heroDmgSum: number, mercDmgSum: number): void {
  const tickDmgSum = heroDmgSum + mercDmgSum;
  if (tickDmgSum > 0) c.recentDmgWindow.push({ tick: c.tick, dmg: tickDmgSum, heroDmg: heroDmgSum, mercDmg: mercDmgSum });
  c.recentDmgWindow = c.recentDmgWindow.filter((x: any) => c.tick - x.tick <= 125);
  const winTotal = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.dmg || 0), 0);
  const winHero = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.heroDmg ?? x.dmg ?? 0), 0);
  const winMerc = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.mercDmg || 0), 0);
  const elapsedSec = Math.max(0.5, Math.min(5, ((c.tick - (c.recentDmgWindow[0]?.tick ?? c.tick)) + 1) / 25));
  c.liveTotalDps = winTotal > 0 ? Math.round(winTotal / elapsedSec) : 0;
  c.liveHeroDps = winTotal > 0 ? Math.round(winHero / elapsedSec) : 0;
  c.liveMercDps = winTotal > 0 ? Math.round(winMerc / elapsedSec) : 0;
}

function syncEnemiesAfterKernelReaction(c: any, w: SimBattleWorldV4, beforeLifeSum: number): void {
  for (const target of c.enemies) {
    const sim = w.enemies.find((e) => e.id === target.id);
    if (sim) target.hp = sim.life;
  }
  const damage = beforeLifeSum - w.enemies.reduce((sum, e) => sum + e.life, 0);
  if (damage > 0) updateLiveDpsWindowV4(c, damage, 0);
}

function applyLiveReaction(c: any, w: SimBattleWorldV4, attacker: any, event: Parameters<typeof resolveDefenseReactionV4>[2], ctx: CounterStatusCtxV42): void {
  const enemy = w.enemies.find((e) => e.id === attacker.id);
  if (!enemy) return;
  const prevShield = c.hero.absorbShield ?? 0;
  w.hero.life = c.hero.hp; w.hero.mana = c.hero.mana; w.hero.shield = prevShield;
  w.hero.tacticalManeuverCdFramesV48 = Math.max(0, Number(c.tacticalManeuverCd || 0));
  const before = w.enemies.reduce((sum, e) => sum + e.life, 0);
  w.hero.enemyStatusV46 = c.enemyStatusV42;
  w.hero.enemyStatusDefenseV48 = ctx.heroMods && {
    defense: ctx.heroDefense, mods: ctx.heroMods, isHeroAttacking: c.hero.state === 'casting' || Boolean(w.activeAction),
  };
  resolveDefenseReactionV4(w, enemy, event, c.defenseEvents);
  w.hero.enemyStatusDefenseV48 = undefined;
  const state = w.hero.enemyStatusV46;
  if (state && state !== c.enemyStatusV42) {
    ctx.heroMods = computeHeroStatusModifiersV42(state, ctx.heroDefense, ctx.liveUnits);
    syncStatusMirrorFieldsV42(c, state, ctx.heroMods, ctx.heroDefense);
  }
  c.hero.hp = w.hero.life; c.hero.mp = c.hero.mana = w.hero.mana; c.hero.absorbShield = w.hero.shield;
  c.tacticalManeuverCd = Math.max(0, Math.round(w.hero.tacticalManeuverCdFramesV48 ?? 0));
  if (w.hero.shield > prevShield + 0.5) c.absorbShieldTicks = Math.max(c.absorbShieldTicks || 0, 150);
  syncEnemiesAfterKernelReaction(c, w, before);
}

function tryInterceptHitWithFrontlineCompanionV43(c: any, w: SimBattleWorldV4 | undefined, e: any, rngState: { rng: any }, statusCtx: CounterStatusCtxV42): boolean {
  const comps = Array.isArray(w?.companions) ? w!.companions : [];
  if (!comps.length) return false;
  const heavyGuard = comps.find((u) => u.state === 'ACTIVE' && (u.role === 'skeleton_guard' || u.role === 'golem' || u.role === 'bear'));
  const vanguard = heavyGuard ?? comps.find((u) => u.state === 'ACTIVE' && (u.role === 'skeleton_warrior' || u.role === 'wolf'));
  if (!vanguard) return false;
  const baseChance = heavyGuard ? 78 : 42;
  const interceptPct = e.snipeProb > 0 ? Math.max(12, Math.round(baseChance * (1 - e.snipeProb))) : baseChance;
  if ((drawCombatUint32V4(rngState) % 100) >= interceptPct) return false;

  const fanatMult = (e.attackElement ?? 'phys') === 'phys' && (statusCtx.auras?.fanaticismPhysMult ?? 1) > 1 ? statusCtx.auras!.fanaticismPhysMult : 1;
  const rawHit = Math.max(1, Math.round((e.atkDmg || 4) * fanatMult * (heavyGuard ? 0.72 : 0.88)));
  if (applyDamageToCompanionV4(vanguard, rawHit, w!.frame) === 'undead_passive_death') {
    w!.companions = w!.companions.filter((u) => u.uid !== vanguard.uid);
  }
  const simAttacker = w!.enemies.find((t) => t.id === e.id);
  if (simAttacker && w!.keystoneConfig?.template === 'DefenseReaction' && w!.frame >= w!.keystoneState.icdEndFrame && w!.build && (drawCombatUint32V4(rngState) % 100) < 35) {
    const prevShield = c.hero.absorbShield ?? 0;
    w!.hero.shield = prevShield;
    const before = w!.enemies.reduce((sum, x) => sum + x.life, 0);
    triggerDirectedKeystoneOnDefenseEventV4(w!, evaluateSkillPoolsV4(w!.build, w!.hero.softSkills), 'on_block', simAttacker, c.defenseEvents);
    c.hero.absorbShield = w!.hero.shield;
    if (w!.hero.shield > prevShield + 0.5) c.absorbShieldTicks = Math.max(c.absorbShieldTicks || 0, 150);
    syncEnemiesAfterKernelReaction(c, w!, before);
  }
  return true;
}

function hasV42StatusContext(c: any, alive: any[]): boolean {
  if (c?.enemyStatusV42) return true;
  return alive.some((e) => e && (
    (e.affixIds?.length ?? 0) > 0 || (e.affixes?.length ?? 0) > 0 || (e.cursePool?.length ?? 0) > 0 ||
    Boolean(e.dotKind) || (e.manaBurnPct ?? 0) > 0 || Boolean(e.electricThorns) ||
    (e.regenPctPerSec ?? 0) > 0 || Boolean(e.isUber) || (e.convictionStrip ?? 0) > 0 ||
    Boolean(e.pierceAllies) || (e.snipeProb ?? 0) > 0
  ));
}

function readAntiAffixGambitV42(): AntiAffixGambitConfigV42 | undefined {
  const rule = (Array.isArray(Game.gambits) ? Game.gambits : []).find((g: any) => g && g.kind === 'anti_affix_ward');
  return rule ? { enabled: rule.enabled !== false, thresholdPct: Number(rule.threshold ?? 72) } : undefined;
}

function stepEnemyRegenV42(c: any, w?: SimBattleWorldV4): void {
  for (const e of c.enemies) {
    if (!e || e.hp <= 0 || e.hp >= e.maxHp || !(e.regenPctPerSec > 0)) continue;
    const simE = w?.enemies.find((t) => t.id === e.id);
    const hasPoison = (e.poisonDotTicks ?? 0) > 0 || Boolean(simE?.ailments?.some((a: any) => a?.element === 'poison'));
    const hasBleed = (e.bleedDotTicks ?? 0) > 0 || Boolean(simE?.ailments?.some((a: any) => a?.element === 'phys' || a?.kind === 'bleed'));
    const effPct = calcEffectiveMonsterRegenPctV42(e.regenPctPerSec, hasPoison, hasBleed);
    if (effPct <= 0) continue;
    e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * (effPct / 100)) / 25);
    if (simE) simE.life = e.hp;
  }
}

export function applyHeroMeleeElectricThornsV42(c: any, heroSt: any, enemy: any, alive: any[], branchDr = 0, w?: SimBattleWorldV4) {
  const state = c.enemyStatusV42 ?? createEnemyStatusRuntimeStateV42(c.tick ?? 0);
  const res = resolveElectricThornsOnHeroMeleeHitV42({
    state, isMeleeHit: true, heroHp: c.hero.hp, heroDefense: buildHeroDefenseInputV46(heroSt, branchDr, w),
    enemy: toLiveEnemyStatusUnitV46(enemy), aliveEnemies: alive.map(toLiveEnemyStatusUnitV46),
  });
  c.enemyStatusV42 = res.state;
  if (res.triggered) {
    const hpBefore = c.hero.hp;
    c.hero.hp = res.nextHeroHp;
    recordCombatHeroHitAndLethalHostV44(c, hpBefore, c.hero.hp, 'light', String(enemy?.name || '闪电荆棘'), undefined, ['electric_thorns']);
  }
  return { triggered: res.triggered, damage: res.damage, reason: res.reason };
}

export function applyBloodManaOnHeroSpendV42(c: any, actualManaSpent: number) {
  const state: EnemyStatusRuntimeStateV42 | undefined = c?.enemyStatusV42;
  if (!state) return { hpLost: 0, nextHp: c?.hero?.hp ?? 0 };
  const hpBefore = c.hero.hp;
  const res = resolveBloodManaOnSpendV42(state, hpBefore, actualManaSpent);
  c.hero.hp = res.nextHp;
  recordCombatHeroHitAndLethalHostV44(c, hpBefore, c.hero.hp, 'magic', '血魔法诅咒');
  return res;
}

export function getLiveEnemyConvictionStripV42(c: any): number {
  return getActiveEnemyConvictionStripV42((Array.isArray(c?.enemies) ? c.enemies : []).map(toLiveEnemyStatusUnitV46));
}

export function incomingDamage(e: any, st: any, posture = 1, branchDr = 0, statusMods?: HeroStatusModifiersV42, auras?: ActiveEnemyAurasV42): number {
  const type = e.attackElement ?? 'phys';
  const fanatMult = type === 'phys' && (auras?.fanaticismPhysMult ?? 1) > 1 ? auras!.fanaticismPhysMult : 1;
  const d = (e.atkDmg || 4) * (1 - (e._v44RoarDebuff ?? 0)) * (1 - Math.max(0, Math.min(0.32, Number(e._v46HexAtkRed ?? 0)))) * posture * fanatMult;
  const dr = statusMods ? statusMods.physDr : (st.v41PhysDr ?? (st.damage_reduced_pct || 0) / 100);
  const res = statusMods ? statusMods.effectiveResistances : (st.v41Res ?? [0, 0, 0, 0, 0, 0]);
  const physVuln = statusMods ? statusMods.physVulnerability : (st.v41PhysVuln ?? 0);
  const caps: Vec6 = [50, Math.min(95, Number(st?.max_fire_resist_cap ?? 75)), Math.min(95, Number(st?.max_cold_resist_cap ?? 75)),
    Math.min(95, Number(st?.max_lightning_resist_cap ?? 75)), Math.min(95, Number(st?.max_poison_resist_cap ?? 75)), Math.min(95, Number(st?.max_magic_resist_cap ?? 75))];
  const effArmor = e.bypassDef ? 0 : (statusMods?.effectiveArmor ?? st?.totalDefense ?? st?.defense ?? 0);
  const result = resolveResistancesAndArmorV4({
    attackerLevel: e.lvl ?? 1,
    preMitByElement: [type === 'phys' ? d : 0, type === 'fire' ? d : 0, type === 'cold' ? d : 0, type === 'light' ? d : 0, type === 'poison' ? d : 0, type === 'magic' ? d : 0],
    target: {
      isMonster: false, resistances: res, playerMaxResCaps: caps, armor: effArmor,
      physDr: dr, genericDr: branchDr / 100, vulnerabilityByElement: [physVuln, 0, 0, 0, 0, 0],
      currentLife: 0, currentShield: 0, currentMana: 0,
    },
  });
  return Math.max(1, Math.round(result.totalMitigatedDamage));
}

function initCounterStatusCtxV42(c: any, sl: any, heroSt: any, mercSt: any, alive: any[], brDr: number, w?: SimBattleWorldV4): CounterStatusCtxV42 {
  const heroDefense = buildHeroDefenseInputV46(heroSt, brDr, w);
  if (!hasV42StatusContext(c, alive)) return { enabled: false, heroDefense, liveUnits: [] };
  const liveUnits = alive.map(toLiveEnemyStatusUnitV46);
  const curState = ensureCombatStatusRuntimeModeV46(c, sl, c.tick ?? 0);
  const stepRes = stepEnemyStatusFrameV42({
    state: curState, heroHp: c.hero.hp, heroMaxHp: c.hero.maxHp, heroShield: c.hero.absorbShield ?? 0,
    heroMana: c.hero.mana ?? 0, mercHp: c.merc?.hp ?? 0, mercPhysDr: mercSt?.v41PhysDr ?? 0, mercResistances: mercSt?.v41Res,
    isHeroAttacking: c.hero?.state === 'casting' || Boolean(w?.activeAction),
    heroDefense, aliveEnemies: liveUnits, antiAffixGambit: readAntiAffixGambitV42(),
  });
  const shieldBeforeStatus = c.hero.absorbShield ?? 0;
  if (stepRes.heroShield !== undefined) {
    c.hero.absorbShield = stepRes.heroShield;
    consumeHeroTimedShieldTrackersV48(w, Math.max(0, shieldBeforeStatus - stepRes.heroShield));
  }
  if (stepRes.heroMana !== undefined) c.hero.mana = c.hero.mp = stepRes.heroMana;
  if (stepRes.mercHp !== undefined && c.merc && c.merc.hp > 0) {
    c.merc.hp = stepRes.mercHp;
    if (c.merc.hp <= 0) c.merc.reviveTicks = 125;
  }
  recordHeroDotStepHitsV46(c, c.hero.hp, stepRes, curState);
  c.hero.hp = stepRes.heroHp;
  const heroMods = computeHeroStatusModifiersV42(stepRes.state, heroDefense, liveUnits);
  syncStatusMirrorFieldsV42(c, stepRes.state, heroMods, heroDefense);
  stepFramePendingDeathBurstsLiveV46(c, sl, heroSt, brDr, w);
  return { enabled: true, heroDefense, liveUnits, auras: getActiveEnemyAurasV42(liveUnits), heroMods: c.heroStatusModifiersV42 ?? heroMods };
}

function applyEnemyHitToHeroV42(
  c: any, sl: any, e: any, defense: any, heroSt: any, postureTakenMult: number, brDr: number,
  w: SimBattleWorldV4 | undefined, statusCtx: CounterStatusCtxV42,
  options?: { readonly isSplash?: boolean; readonly directScale?: number; readonly pathCoeff?: number },
): void {
  const pressure = getActiveThreatPressureV46(c, sl);
  const directScale = options?.directScale ?? 1.0;
  const baseDmg = (e.percentStrikeV42 ? Math.max(1, c.hero.maxHp * e.percentStrikeV42)
    : incomingDamage(e, heroSt, postureTakenMult, brDr, statusCtx.heroMods, statusCtx.auras)) * directScale;
  const bonusElem = pressure.enableReworkedAffixes && statusCtx.heroMods
    ? computeElementalEnchantedBonusDirectV46(e, statusCtx.heroDefense, statusCtx.heroMods, directScale * Number(e._v46HexElemEnchantMult ?? 1)).bonusMitigated : 0;
  const dmg = Math.max(1, Math.round(baseDmg + bonusElem));
  const hpBeforeHit = c.hero.hp;
  const hit = applyV41HeroIncomingHitDefenseV4(c, defense, dmg, w?.hero.manaTacticalFloor, !w || w.frame >= (w.hero.dodgeReadyFrame ?? 0), w ?? c);
  if (!hit.avoided && hpBeforeHit > c.hero.hp) {
    const elRaw = String(e?.attackElement || 'phys');
    const el = (['phys', 'fire', 'cold', 'light', 'poison', 'magic'].includes(elRaw) ? elRaw : 'phys') as any;
    const affs = Array.isArray(e?.affixIds) ? e.affixIds : Array.isArray(e?.affixes) ? e.affixes : undefined;
    recordCombatHeroHitAndLethalHostV44(c, hpBeforeHit, c.hero.hp, el, options?.isSplash ? `${String(e?.name || '深渊敌群')}·穿排余波` : String(e?.name || '深渊敌群'), e, affs);
  }
  if (w && c.hero.hp > 0 && hit.event) applyLiveReaction(c, w, e, hit.event, statusCtx);
  else if (w && c.hero.hp > 0 && !hit.avoided && w.keystoneConfig?.template === 'DefenseReaction' && w.frame >= w.keystoneState.icdEndFrame && (drawCombatUint32V4(w) % 100) < 40) {
    applyLiveReaction(c, w, e, 'on_block', statusCtx);
  }
  if (!statusCtx.enabled || hit.event === 'on_dodge') return;
  const isGraze = hit.avoided && (hit.event === 'on_block' || hit.event === 'on_parry');
  if (isGraze && !pressure.enableAvoidanceGraze) return;
  const is5B6C = isGraze && hit.event === 'on_block' && w?.build.primaryMasteryId === '5B' &&
    w?.build.secondary.kind === 'dual_class' && w?.build.secondary.secondaryMasteryId === '6C' && Boolean(w?.keystoneConfig);
  const extraGrazeMult = isGraze ? Number(heroSt?.v46_block_graze_status_mult ?? 1) * (is5B6C ? 1 / 3 : 1) : options?.isSplash ? Number(heroSt?.v46_splash_graze_status_mult ?? 1) : 1;
  const effectOut = applyEnemyHitEffectsV42({
    state: ensureCombatStatusRuntimeModeV46(c, sl, c.tick ?? 0), streams: (w ?? c).rng, enemy: toLiveEnemyStatusUnitV46(e),
    currentMana: c.hero.mana ?? 0, manaTacticalFloor: w?.hero.manaTacticalFloor ?? 0, pathCoeff: options?.pathCoeff ?? 1,
    defenseCoeff: isGraze ? pressure.grazeStatusCoeff : 1, extraGrazeMult, durationScale: isGraze ? pressure.grazeDurationScale : 1,
    heroDefense: statusCtx.heroDefense, isGrazeOrSplash: Boolean(isGraze || options?.isSplash),
  });
  const clCh = Number(heroSt?.v46_on_hit_cleanse_chance ?? w?.hero.v46Stats?.onHitAutoCleanseDotChance ?? 0);
  const clOut = !hit.avoided && clCh > 0 ? resolvePlagueWardOnHitCleanseV46({ state: effectOut.state, streams: effectOut.streams, currentFrame: c.tick ?? w?.frame ?? 0, chance: clCh, icdHolder: c }) : effectOut;
  if (w?.rng) w.rng = clOut.streams; else c.rng = clOut.streams;
  c.hero.mana = c.hero.mp = effectOut.nextMana;
  statusCtx.heroMods = computeHeroStatusModifiersV42(clOut.state, statusCtx.heroDefense, statusCtx.liveUnits);
  syncStatusMirrorFieldsV42(c, clOut.state, statusCtx.heroMods, statusCtx.heroDefense);
}

function overlayKernelAvoidanceOnDefenseV43(c: any, heroSt: any, w: SimBattleWorldV4 | undefined, maneuverDodgeBonus: number): any {
  const defense = { ...heroSt };
  const baseDodge = Number(heroSt.v41_dodge_pct ?? heroSt.est_evade_pct ?? 12);
  const kernelDodge = (w ? resolveEffectiveHeroDodgeChanceV44(w) : 0) * 100;
  if (maneuverDodgeBonus > 0 || kernelDodge > baseDodge) defense.v41_dodge_pct = Math.min(75, Math.max(baseDodge, kernelDodge) + maneuverDodgeBonus);
  if (!w) return defense;
  if ((w.hero.manaShieldRatio ?? 0) > 0 || c.stormShieldTicks > 0) {
    defense.v41_mana_shield_ratio = Math.max(w.hero.manaShieldRatio ?? 0, c.stormShieldTicks > 0 ? (c.stormShieldRatio || 0) : 0, Number(heroSt.v41_mana_shield_ratio || 0));
  }
  if ((w.hero.shieldBlockChance ?? 0) > 0 || c.holyShieldBuffTicks > 0) {
    defense.shield_block_pct = Math.max(Number(heroSt.shield_block_pct || 0), (w.hero.shieldBlockChance ?? 0) * 100);
    if ((w.hero.shieldBlockChance ?? 0) > 0) defense.v41_has_block_shield = true;
  }
  if ((w.hero.weaponParryChance ?? 0) > 0) defense.v41_weapon_parry_pct = Math.max(Number(heroSt.v41_weapon_parry_pct || 0), w.hero.weaponParryChance * 100);
  return defense;
}

function resolveEnemyAttackRoutingV46(params: {
  readonly c: any; readonly sl: any; readonly e: any; readonly defense: any; readonly heroSt: any;
  readonly mercSt: any; readonly postureTakenMult: number; readonly brDr: number;
  readonly w: SimBattleWorldV4 | undefined; readonly statusCtx: CounterStatusCtxV42; readonly rngState: { rng: any };
}): void {
  const { c, sl, e, defense, heroSt, mercSt, postureTakenMult, brDr, w, statusCtx, rngState } = params;
  const ambush = c.enemyStatusV42 ? consumeTeleportAmbushMarkV46(c.enemyStatusV42, String(e.id)) : { state: c.enemyStatusV42, ambushActive: false };
  if (ambush.state) c.enemyStatusV42 = ambush.state;
  if (ambush.ambushActive) {
    applyEnemyHitToHeroV42(c, sl, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx, { directScale: THREAT_CONSTANTS_V46.teleportAmbushDmgMult, pathCoeff: 1 });
    return;
  }
  const pressure = getActiveThreatPressureV46(c, sl);
  const cloneSplashMult = Number((w?.hero as any)?.shadowCloneSplashTakenMultV46 ?? 1);
  const deliverSplash = () => {
    if (e.pierceAllies) applyEnemyHitToHeroV42(c, sl, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx);
    else if (shouldGenerateFrontlineSplashV46(c, sl, e)) {
      applyEnemyHitToHeroV42(c, sl, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx, {
        isSplash: true, directScale: pressure.splashDirectRatio * cloneSplashMult, pathCoeff: pressure.splashStatusCoeff,
      });
    }
  };
  const mercTargetPct = e.snipeProb > 0 ? Math.max(10, Math.round(72 * (1 - e.snipeProb))) : 72;
  const hitMerc = c.merc.hp > 0 && (c.mercLeashEndTick ?? 0) <= (c.tick ?? 0) && (drawCombatUint32V4(rngState) % 100) < mercTargetPct;
  if (hitMerc) {
    const mBlk = Math.min(75, Math.max(0, Number(mercSt?.v41BlockPct || 0)));
    if (mBlk > 0 && (drawCombatUint32V4(rngState) % 100) < mBlk) {
      c.merc.hp = Math.min(c.merc.maxHp, c.merc.hp + (mercSt.v41BlockHeal ?? 0));
      deliverSplash();
      return;
    }
    c.merc.hp = Math.max(0, c.merc.hp - incomingDamage(e, mercSt, 1, 0, undefined, statusCtx.auras));
    if (c.merc.hp <= 0) c.merc.reviveTicks = 125;
    if (c.merc.hp > 0 && c.enemyStatusV42?.stackedModeV46 && e.dotKind && (e.dotChance ?? 0) > 0) {
      const rMerc = rollChanceV4(rngState.rng, 'combatHitAndCrit', e.dotChance);
      rngState.rng = rMerc.streams;
      if (rMerc.hit) c.enemyStatusV42 = applyDotToMercV46(c.enemyStatusV42, { kind: e.dotKind, enemyAtkDmg: e.atkDmg, attackerLevel: e.lvl, sourceEnemyId: String(e.id), sourceName: e.name });
    }
    deliverSplash();
    return;
  }
  if (tryInterceptHitWithFrontlineCompanionV43(c, w, e, rngState, statusCtx)) deliverSplash();
  else applyEnemyHitToHeroV42(c, sl, e, defense, heroSt, postureTakenMult, brDr, w, statusCtx);
}

export function stepEnemyCounterAndPotionsV4(c: any, chronicle: any, sl: any, heroSt: any, mercSt: any, alive: any[], w?: SimBattleWorldV4): boolean {
  if (c.hero.hp > 0) c._v44Killer = null;
  const rngState = w ?? c;
  rngState.rng ??= createRngStreamsV4(4206);
  const postureNow = String(sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced');
  const postureTakenMult = postureNow === 'speed' ? 1.10 : postureNow === 'survival' ? 0.88 : 1.0;
  const { heroStEff, brDrEffPct: brDr } = overlayLiveHostTacticalDefenseV44(heroSt, getActiveSlotBranchProfileV4(sl)?.combatFeel.drBonusPct ?? 0, w);
  heroSt = heroStEff;
  c.defenseEvents = [];
  const defense = overlayKernelAvoidanceOnDefenseV43(c, heroSt, w, (c.tacticalManeuverBuffTicks || 0) > 0 ? 35 : 0);
  const statusCtx = initCounterStatusCtxV42(c, sl, heroSt, mercSt, alive, brDr, w);
  if (statusCtx.enabled) stepEnemyRegenV42(c, w);
  if ((c.mercLeashCd || 0) > 0) c.mercLeashCd -= 1;
  stepMercLeashV4(c);
  stepTacticalPotionsV46(c, postureNow);

  const speedAuraMult = statusCtx.auras?.fanaticismSpeedMult ?? 1;
  for (const e of c.enemies) {
    if (e.hp <= 0 || c.hero.hp <= 0) continue;
    const enemy = w?.enemies.find((t) => t.id === e.id) as Record<string, any> | undefined;
    const chillMult = w && (enemy?.chilledUntil ?? 0) > w.frame ? 0.8 : 1;
    const leapMult = w && (enemy?.leapSlowEndFrame ?? 0) > w.frame ? Math.max(0.75, 1 - (enemy?.leapSlowPct ?? 0)) : 1;
    const confuseMult = w && (enemy?.mindVeilConfuseEndFrame ?? 0) > w.frame ? 1 / 1.2 : 1;
    e.elapsed = (e.elapsed || 0) + chillMult * leapMult * confuseMult * speedAuraMult;
    if (e.elapsed < e.totalF) continue;
    e.elapsed = 0;
    e._v44RoarDebuff = w && (enemy?.roarAttackDebuffEndFrame ?? 0) > w.frame ? (enemy?.roarAttackDebuffRatio ?? 0) : 0;
    resolveEnemyAttackRoutingV46({ c, sl, e, defense, heroSt, mercSt, postureTakenMult, brDr, w, statusCtx, rngState });
    stepMercLeashV4(c);
    stepTacticalPotionsV46(c, postureNow);
  }
  if (stepTacticalEscapeV46(c, chronicle, sl)) return true;
  if (c.hero.hp <= 0) {
    if (c.activeWaveV42?.lootContextV42?.sourceKind === 'realm') return true;
    chronicle.invalidateOfflineQualification?.('defeat');
    const killer = c._v44Killer ?? alive[0] ?? { name: hasPendingWaveDeathEventsV46(c) ? '熔火余烬爆炸' : '深渊敌群' };
    if (sl.realm === 'hardcore') { chronicle.settleDefeat(killer?.name || '深渊敌群', killer); return true; }
    captureOnlineDefeatPostMortemHostV44(chronicle, killer?.name || '深渊敌群', killer);
    const cleanState = createEnemyStatusRuntimeStateV42(c.tick ?? 0, { stackedModeV46: getActiveThreatPressureV46(c, sl).enableStackedDots });
    if (sl) sl.waveStatusV46 = null;
    syncStatusMirrorFieldsV42(c, cleanState, computeHeroStatusModifiersV42(cleanState, statusCtx.heroDefense, statusCtx.liveUnits), statusCtx.heroDefense);
    c.hero.hp = c.hero.maxHp; c.hero.mp = c.hero.mana = c.hero.maxMana; c.belt = { rejuv: 4, heal: 4, mana: 4 };
    pushLog('⚜ 先驱触发营地圣光庇护，重整旗鼓恢复全部生命与药水！', 'text-amber-300');
    return true;
  }
  return false;
}
