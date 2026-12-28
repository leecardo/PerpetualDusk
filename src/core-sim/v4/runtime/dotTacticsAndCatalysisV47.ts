/**
 * PerpetualDusk V4.7 · M03 Shared Runtime DoT Catalysis, 4B Pre-Commit Life-Pay & Unified Tactics
 * (`src/core-sim/v4/runtime/dotTacticsAndCatalysisV47.ts`)
 * Pure zero-DOM module shared by kernel handlers (`2B`, `4B`, `4B->2B`), action readiness router,
 * online tactical snapshot/selector, and UI auto-tactics rejection diagnostics.
 */

import type { CombatEventV4, MasteryDefinitionV4, PrimarySlotIdV4 } from '../contracts/index.js';
import { getV48BalanceSwitches } from '../foundation/v48BalanceSwitches.js';
import { consumeAilmentRemainingBaseV4, type AilmentInstanceV4 } from '../math/ailments.js';
import {
  classifyAilmentOriginV47,
  computeAilmentEffectiveStandardDpsV47,
  computeNonConsumingCatalysisPreMitV47,
  evaluate4BLifePaymentSafetyV47,
  predictAilmentRemainingAtHitFrameV47,
  V47_TRIAL_CANDIDATES,
  type AilmentOriginCategoryV47,
  type StandardDoTDpsContextV47,
  type TacticalPostureKeyV47,
} from '../math/dotAndPersistentContractsV47.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { resolveActiveInheritedTSlotMetaV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import {
  resolveAbyssalDominionFasterTickRatioV46,
  resolveEnemyHexSummaryV46,
} from '../masteries/triMasteryStatusHelpersV46.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import { resolveActionFramesByDomainV43, resolveHeroEffectiveSpeedsV44 } from './actionTimingRouterV43.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import { applySecondaryDamageV4 } from './frameAilmentAndDefenseV43.js';
import { pickPreferredTargetEnemyIdV44 } from './frameStepperHelpers.js';

export const V47_4B_RENDABLE_BLEED_PREFIXES: readonly string[] = Object.freeze([
  'bleed_',
  'sec_4b_spell_bleed_',
  'bloodclaw_bleed_',
  '6c_bleed_',
  'inh_6c_artery_phys_',
]);

export const V47_2BL_CATALYSIS_TAU_SEC = 2.40;
export const V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC = 0.75;
export const V47_4B_MIN_REND_REMAINING_FRAMES = 15;

export function is4BRendableBleedAilmentV47(ail: Pick<AilmentInstanceV4, 'instanceId' | 'element' | 'remainingFrames'>): boolean {
  if (ail.element !== 'phys' || ail.remainingFrames <= 0) return false;
  return V47_4B_RENDABLE_BLEED_PREFIXES.some((prefix) => ail.instanceId.startsWith(prefix));
}

export function resolveLockedLivingTargetV47(w: SimBattleWorldV4): SimEnemyEntityV4 | undefined {
  const prefId = pickPreferredTargetEnemyIdV44(w);
  if (prefId) {
    const found = w.enemies.find((e) => e.id === prefId && e.life > 0);
    if (found) return found;
  }
  return w.enemies.find((e) => e.life > 0);
}

export function resolveHeroSlotHitDelayFramesV47(
  w: SimBattleWorldV4,
  pm: MasteryDefinitionV4,
  slot: PrimarySlotIdV4,
  target?: SimEnemyEntityV4,
): number {
  const sk = pm.slots[slot];
  const comp = sk.components[0];
  const speeds = resolveHeroEffectiveSpeedsV44(w);
  const scaled = resolveActionFramesByDomainV43(sk, speeds, comp?.baseKind ?? 'W', w.hero.activeHandToggle);
  const windup = Math.max(2, Math.floor(scaled / 2));
  if (!comp?.tags.includes('projectile') || !target) return windup;
  const dist = Math.hypot(target.x - w.hero.pos.x, target.y - w.hero.pos.y);
  const projSpeed = 2.5 * (1 + Math.max(0, w.hero.combatEffects?.projectileSpeedPct ?? 0) / 100);
  return windup + Math.max(1, Math.ceil(dist / Math.max(0.25, projSpeed)));
}

export function buildWorldSharedDoTDpsContextV47(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  target: SimEnemyEntityV4,
  includeTargetPlagueVuln: boolean,
): StandardDoTDpsContextV47 {
  const hex = resolveEnemyHexSummaryV46(w.frame, target);
  const plagueVuln = includeTargetPlagueVuln && (target.plagueVulnEndFrame ?? 0) > w.frame
    ? (target.plagueVulnPct ?? 0)
    : 0;
  return {
    globalIncByElement: w.hero.globalIncByElement,
    ailmentMagnitudePct: w.hero.combatEffects?.ailmentMagnitudePct ?? 0,
    hexBrandCount: hex.count,
    hexPerCurseAilmentIncPct: w.hero.v46Stats?.hexPerCurseAilmentIncPct ?? 0,
    hexDotVulnRatio: hex.dotVuln,
    is2CAwakened: w.build.primaryMasteryId === '2C' && pools.awakeningUnlocked,
    septicDualActive: (target.septicDualAilmentEndFrame ?? 0) > w.frame,
    gearDualDotAmpActive: (target.gearDualDotAmpEndFrame ?? 0) > w.frame,
    targetConditionalVulnRatio: plagueVuln,
  };
}

/**
 * Upserts a capped same-origin DoT layer, keeping the top `maxCap` instances by remaining effective value
 * (`D * remainingFrames / 25` desc, tie-break `instanceId` asc) without resetting `tickProgress` on unreplaced layers.
 */
export function upsertCappedSameOriginAilmentV47(params: {
  readonly target: SimEnemyEntityV4;
  readonly incoming: AilmentInstanceV4;
  readonly originCategory: AilmentOriginCategoryV47;
  readonly maxCap: number;
  readonly dpsContext: StandardDoTDpsContextV47;
}): void {
  const { target, incoming, originCategory, maxCap, dpsContext } = params;
  const same: AilmentInstanceV4[] = [];
  const others: AilmentInstanceV4[] = [];
  for (const ail of target.ailments) {
    const matches = originCategory === 'bloodsworn_bleed'
      ? ail.instanceId.startsWith('bleed_')
      : classifyAilmentOriginV47(ail) === originCategory;
    if (matches) same.push(ail);
    else others.push(ail);
  }
  if (same.length < maxCap) {
    target.ailments = [...others, ...same, incoming];
    return;
  }
  const valueOf = (a: AilmentInstanceV4): number =>
    computeAilmentEffectiveStandardDpsV47(a, dpsContext) * (Math.max(0, a.remainingFrames) / 25);
  const kept = [...same, incoming]
    .sort((a, b) => {
      const diff = valueOf(b) - valueOf(a);
      if (Math.abs(diff) > 1e-9) return diff;
      return a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0;
    })
    .slice(0, Math.max(1, maxCap));
  target.ailments = [...others, ...kept];
}

export interface Eval2BLTacticalStateV47 {
  readonly hasTarget: boolean;
  readonly liveOwnPlagueCount: number;
  readonly predictedReadyCount: number;
  readonly requiredReadyCount: number;
  readonly readyForCatalysis: boolean;
  readonly shouldRefreshPrimary: boolean;
  readonly catalystBuffActive: boolean;
  readonly reasonZh: string;
}

function predict2BLPlagueV47(w: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4) {
  const target = resolveLockedLivingTargetV47(w);
  if (!target) return null;
  const cfg = V47_TRIAL_CANDIDATES.plague2BL;
  const pm2B = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '2B')!;
  const hitFrame = w.frame + resolveHeroSlotHitDelayFramesV47(w, pm2B, 'Q', target);
  const faster = (w.hero.combatEffects?.poisonFasterTickPct ?? 0) / 100 + resolveAbyssalDominionFasterTickRatioV46(w, pools, target);
  let liveOwnPlagueCount = 0;
  let predictedReadyCount = 0;
  let primaryCount = 0;
  let minPrimaryRem = Infinity;
  for (const a of target.ailments) {
    const cat = classifyAilmentOriginV47(a);
    if ((cat !== 'plague_primary' && cat !== 'plague_neighbor') || a.remainingFrames <= 0) continue;
    liveOwnPlagueCount++;
    const pred = predictAilmentRemainingAtHitFrameV47(a, w.frame, hitFrame, faster);
    if (!pred) continue;
    if (pred.predictedRemainingFrames >= cfg.minPredictedRemainingFrames) predictedReadyCount++;
    if (cat === 'plague_primary') {
      primaryCount++;
      minPrimaryRem = Math.min(minPrimaryRem, pred.predictedRemainingFrames);
    }
  }
  const shouldRefreshPrimary = primaryCount < cfg.maxPrimaryStacksPerEnemy || minPrimaryRem < 42;
  return { liveOwnPlagueCount, predictedReadyCount, shouldRefreshPrimary };
}

export function evaluate2BLTacticalStateV47(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  posture: TacticalPostureKeyV47 = resolveActiveWorldPostureV47(w),
  prediction = predict2BLPlagueV47(w, pools),
): Eval2BLTacticalStateV47 {
  const requiredReadyCount = V47_TRIAL_CANDIDATES.plague2BL.minReadyStacksByPosture[posture];
  const catalystBuffActive = (w.hero.blightCatalystMult ?? 0) > 0 && w.frame < (w.hero.blightCatalystEndFrame ?? 0);
  if (!prediction) {
    return {
      hasTarget: false, liveOwnPlagueCount: 0, predictedReadyCount: 0, requiredReadyCount,
      readyForCatalysis: false, shouldRefreshPrimary: false, catalystBuffActive, reasonZh: '暂无可攻击目标',
    };
  }
  const readyForCatalysis = prediction.predictedReadyCount >= requiredReadyCount;
  const reasonZh = !readyForCatalysis
    ? (prediction.liveOwnPlagueCount >= requiredReadyCount ? '毒层即将结束，正在补毒' : '正在补毒')
    : (!catalystBuffActive && !resolveActiveInheritedTSlotMetaV44(w.build) ? '毒层就绪，可先补充媒介催化' : '毒层就绪，正在催化瘟毒');
  return { hasTarget: true, ...prediction, requiredReadyCount, readyForCatalysis, catalystBuffActive, reasonZh };
}

export interface Eval4BTacticalStateV47 {
  readonly hasTarget: boolean;
  readonly liveBleedCount: number;
  readonly predictedSelectionBleedCount: number;
  readonly predictedCommitBleedCount: number;
  readonly requiredSelectionCount: number;
  readonly lifePayAllowed: boolean;
  readonly safeFloor: number;
  readonly readyToSelectQ: boolean;
  readonly readyToCommitQ: boolean;
  readonly reasonZh: string;
}

function predict4BBleedsV47(w: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4) {
  const target = resolveLockedLivingTargetV47(w);
  if (!target) return null;
  const cfg = V47_TRIAL_CANDIDATES.boilingBlood4B;
  const pm4B = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '4B')!;
  const hitFrame = w.frame + resolveHeroSlotHitDelayFramesV47(w, pm4B, 'Q', target);
  const faster = resolveAbyssalDominionFasterTickRatioV46(w, pools, target);
  let liveBleedCount = 0;
  let predictedSelectionBleedCount = 0;
  let predictedCommitBleedCount = 0;
  for (const a of target.ailments) {
    if (!is4BRendableBleedAilmentV47(a)) continue;
    liveBleedCount++;
    const pred = predictAilmentRemainingAtHitFrameV47(a, w.frame, hitFrame, faster);
    if (!pred) continue;
    if (pred.predictedRemainingFrames >= cfg.minPredictedBleedRemainingFrames) predictedSelectionBleedCount++;
    if (pred.predictedRemainingFrames >= V47_4B_MIN_REND_REMAINING_FRAMES) predictedCommitBleedCount++;
  }
  return { liveBleedCount, predictedSelectionBleedCount, predictedCommitBleedCount };
}

export function evaluate4BTacticalStateV47(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  posture: TacticalPostureKeyV47 = resolveActiveWorldPostureV47(w),
  prediction = predict4BBleedsV47(w, pools),
): Eval4BTacticalStateV47 {
  const requiredSelectionCount = V47_TRIAL_CANDIDATES.boilingBlood4B.minReadyBleedStacksByPosture[posture];
  const pay = evaluate4BLifePaymentSafetyV47({
    currentLife: w.hero.life,
    maxLife: w.hero.maxLife,
    branch: pools.activeBranch,
    posture,
  });
  if (!prediction) {
    return {
      hasTarget: false, liveBleedCount: 0, predictedSelectionBleedCount: 0, predictedCommitBleedCount: 0,
      requiredSelectionCount, lifePayAllowed: pay.allowed, safeFloor: pay.safeFloor,
      readyToSelectQ: false, readyToCommitQ: false, reasonZh: '暂无可攻击目标',
    };
  }
  const { liveBleedCount, predictedSelectionBleedCount, predictedCommitBleedCount } = prediction;
  const readyToCommitQ = pay.allowed && predictedCommitBleedCount >= 1;
  const readyToSelectQ = pay.allowed && predictedSelectionBleedCount >= requiredSelectionCount;

  let reasonZh = '流血充足且生命安全，舍身裂斩';
  if (!pay.allowed) reasonZh = '付血后生命过低';
  else if (liveBleedCount === 0) reasonZh = '正在挂流血';
  else if (predictedSelectionBleedCount === 0) reasonZh = '流血即将结束';
  else if (predictedSelectionBleedCount < requiredSelectionCount) reasonZh = '流血层数不足，继续渴血猛攻';

  return {
    hasTarget: true,
    ...prediction,
    requiredSelectionCount,
    lifePayAllowed: pay.allowed,
    safeFloor: pay.safeFloor,
    readyToSelectQ,
    readyToCommitQ,
    reasonZh,
  };
}

export function resolveActiveWorldPostureV47(w: SimBattleWorldV4): TacticalPostureKeyV47 {
  if (w.gambitPreset) return w.gambitPreset;
  const floor = w.tacticsPolicy?.lifeSafetyRatio ?? 0;
  if (floor >= 0.48) return 'survival';
  if (floor > 0 && floor <= 0.25) return 'speed';
  return 'balanced';
}

export function execute2BLCatalysisOnPrimaryHitV47(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  action: ActiveActionInstanceV4,
  target: SimEnemyEntityV4,
  events: CombatEventV4[],
): void {
  if (action.targetId && target.id !== action.targetId) return;
  if (world.hero.last2BCatalysisRootIdV47 === action.rootId) return;
  world.hero.last2BCatalysisRootIdV47 = action.rootId;

  const cfg = V47_TRIAL_CANDIDATES.plague2BL;
  const eligible = target.ailments.filter((a) => {
    const cat = classifyAilmentOriginV47(a);
    return (cat === 'plague_primary' || cat === 'plague_neighbor') && a.remainingFrames >= cfg.minPredictedRemainingFrames;
  });
  if (eligible.length === 0) return;

  const passives = evaluateSecondaryResonanceAndTransmuteV4(world.build, world.hero.commandPerm, world.hero.liveArmor);
  const catMult = 1 + (action.blightCatalystBonus ?? 0);
  const qScale = 1.38 + pools.effectiveSlotLevels.Q * 0.034;
  const multiPackBoost = getV48BalanceSwitches().r3Plague2BLNeighborSeed92Pct && world.enemies.filter((e) => e.life > 0).length >= 3 ? 1.62 : 1;
  const skillK = qScale * pools.pqCrossSynergyMult.Q * passives.resonanceDetonateMult * catMult * multiPackBoost;

  // applySecondaryDamageV4 resolves each recipient's own vulnerability after the split.
  const catShared = computeNonConsumingCatalysisPreMitV47({
    candidates: eligible,
    dpsContext: buildWorldSharedDoTDpsContextV47(world, pools, target, false),
    maxLayers: cfg.maxCatalysisReadStacks,
    tauEquivalentSec: V47_2BL_CATALYSIS_TAU_SEC,
    skillCatalysisMultK: skillK,
  });
  if (catShared.preMitCatalysisDamage <= 0) return;

  const effPrimary = applySecondaryDamageV4(world, target, catShared.preMitCatalysisDamage, 'poison');
  const nbs = world.enemies
    .filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= cfg.splashRadius)
    .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
    .slice(0, cfg.splashMaxNeighbors);

  const splashTargets: { readonly targetId: string; readonly amount: number }[] = [];
  if (nbs.length > 0) {
    const sw2B = getV48BalanceSwitches();
    const shareRatio = nbs.length >= 2 && sw2B.r3Plague2BLNeighborSeed92Pct
      ? Math.min(1.15, cfg.splashTotalShareRatio * (1 + 0.42 * (nbs.length - 1)))
      : (nbs.length >= 2 && sw2B.withdrawn2BLSplashShare65Pct ? 0.65 : cfg.splashTotalShareRatio);
    const perNbShared = (catShared.preMitCatalysisDamage * shareRatio) / nbs.length;
    for (const nb of nbs) {
      const nbDmg = applySecondaryDamageV4(world, nb, perNbShared, 'poison');
      if (nbDmg > 0) splashTargets.push({ targetId: nb.id, amount: nbDmg });
    }
  }

  events.push({
    frame: world.frame,
    eventSeq: world.nextEventSeq++,
    rootId: action.rootId,
    parentEventId: null,
    kind: 'trigger_evaluated',
    actorId: 'hero',
    targetId: target.id,
    detail: '2b_plague_catalysis',
    amount: effPrimary,
    ...(splashTargets.length > 0 ? { splashTargets } : {}),
  });
}

export function execute4BBleedRendOnPrimaryHitV47(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  action: ActiveActionInstanceV4,
  target: SimEnemyEntityV4,
  events: CombatEventV4[],
): number {
  if (!action.tags.includes('life_paid_ok')) return 0;
  if (action.targetId && target.id !== action.targetId) return 0;
  if (world.hero.last4BRendSuccessRootIdV47 === action.rootId) return 0;

  const eff = pools.awakeningUnlocked ? 0.95 : 0.75;
  const passives = evaluateSecondaryResonanceAndTransmuteV4(world.build, world.hero.commandPerm, world.hero.liveArmor);
  const detMult = pools.pqCrossSynergyMult.Q * passives.resonanceDetonateMult;
  const nextAils: AilmentInstanceV4[] = [];
  let rendedCount = 0;
  let rendDealtSum = 0;

  for (const ail of target.ailments) {
    if (is4BRendableBleedAilmentV47(ail) && ail.remainingFrames >= V47_4B_MIN_REND_REMAINING_FRAMES) {
      const rend = consumeAilmentRemainingBaseV4(ail, {
        consumeFractionEta: 0.6,
        extractionEfficiency: eff,
        consumerIncSum: 0.35 + pools.effectiveSlotLevels.U * 0.03,
      });
      if (rend.directConsumptionDamage > 0) {
        rendDealtSum += applySecondaryDamageV4(world, target, rend.directConsumptionDamage * detMult, 'phys', world.hero.sourcePenetration);
        rendedCount += 1;
      }
      if (rend.nextInstance) nextAils.push(rend.nextInstance);
    } else {
      nextAils.push(ail);
    }
  }
  target.ailments = nextAils;
  if (rendedCount > 0) {
    world.hero.last4BRendSuccessRootIdV47 = action.rootId;
    events.push({
      frame: world.frame,
      eventSeq: world.nextEventSeq++,
      rootId: action.rootId,
      parentEventId: null,
      kind: 'ailment_consumed',
      actorId: 'hero',
      targetId: target.id,
      detail: '4b_bleed_rend',
      amount: rendDealtSum,
    });
  }
  return rendedCount;
}

export function execute4B2BSepticCatalysisHitV47(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  act: Pick<ActiveActionInstanceV4, 'slot' | 'tags' | 'rootId' | 'targetId'>,
  target: SimEnemyEntityV4,
  _kScale: number, // Already applied to the septic layer's base when P landed.
  events: CombatEventV4[],
): void {
  if (act.slot !== 'Q' || !act.tags.includes('life_paid_ok')) return;
  if (act.targetId && target.id !== act.targetId) return;
  if (w.hero.last4BRendSuccessRootIdV47 !== act.rootId) return;
  if (w.hero.last4B2BSepticCatRootIdV47 === act.rootId) return;

  const cfg = V47_TRIAL_CANDIDATES.boilingBlood4B;
  const septicLayers = target.ailments.filter(
    (a) => classifyAilmentOriginV47(a) === 'septic_pact_poison' && a.remainingFrames >= cfg.minPredictedBleedRemainingFrames,
  );
  if (septicLayers.length === 0) return;

  w.hero.last4B2BSepticCatRootIdV47 = act.rootId;
  const cat = computeNonConsumingCatalysisPreMitV47({
    candidates: septicLayers,
    dpsContext: buildWorldSharedDoTDpsContextV47(w, pools, target, false),
    maxLayers: cfg.maxSepticPoisonStacks,
    tauEquivalentSec: V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC,
    skillCatalysisMultK: pools.pqCrossSynergyMult.Q,
  });
  if (cat.preMitCatalysisDamage > 0) {
    const sepDealt = applySecondaryDamageV4(w, target, cat.preMitCatalysisDamage, 'poison', w.hero.sourcePenetration);
    events.push({
      frame: w.frame,
      eventSeq: w.nextEventSeq++,
      rootId: act.rootId,
      parentEventId: null,
      kind: 'trigger_evaluated',
      actorId: 'hero',
      targetId: target.id,
      detail: 'keystone_4b_2b_septic_catalysis_hit',
      amount: sepDealt,
    });
  }
}

export interface LiveDoTMasterySnapV47 {
  readonly plagueReady: Readonly<Record<TacticalPostureKeyV47, boolean>> | null;
  readonly plagueRefreshPrimary: boolean;
  readonly bleedSelect: Readonly<Record<TacticalPostureKeyV47, boolean>> | null;
  readonly reasonByPosture: Readonly<Record<TacticalPostureKeyV47, string>>;
}

export function captureLiveDoTMasterySnapV47(
  w: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
): LiveDoTMasterySnapV47 | null {
  const mId = w.build.primaryMasteryId;
  if (mId === '2B' && pools.activeBranch === 'L') {
    const prediction = predict2BLPlagueV47(w, pools);
    const sp = evaluate2BLTacticalStateV47(w, pools, 'speed', prediction);
    const ba = evaluate2BLTacticalStateV47(w, pools, 'balanced', prediction);
    const su = evaluate2BLTacticalStateV47(w, pools, 'survival', prediction);
    return {
      plagueReady: { speed: sp.readyForCatalysis, balanced: ba.readyForCatalysis, survival: su.readyForCatalysis },
      plagueRefreshPrimary: ba.shouldRefreshPrimary,
      bleedSelect: null,
      reasonByPosture: { speed: sp.reasonZh, balanced: ba.reasonZh, survival: su.reasonZh },
    };
  }
  if (mId === '4B') {
    const prediction = predict4BBleedsV47(w, pools);
    const sp = evaluate4BTacticalStateV47(w, pools, 'speed', prediction);
    const ba = evaluate4BTacticalStateV47(w, pools, 'balanced', prediction);
    const su = evaluate4BTacticalStateV47(w, pools, 'survival', prediction);
    return {
      plagueReady: null,
      plagueRefreshPrimary: false,
      bleedSelect: { speed: sp.readyToSelectQ, balanced: ba.readyToSelectQ, survival: su.readyToSelectQ },
      reasonByPosture: { speed: sp.reasonZh, balanced: ba.reasonZh, survival: su.reasonZh },
    };
  }
  return null;
}

/**
 * M05 D06 single-source default switch (`Spec §4.5 & §4.6`).
 * When `false` (and `world.enable2BLDeathContagionTrialV47` is unset/false), produces zero state, damage, or event traces.
 */
export const V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED = false;
export const V47_2BL_CONTAGION_DURATION_FRAMES = 75;

/**
 * Bounded single-settlement death contagion (`Spec §4.5 & §7.1 T09`):
 * - Extracts `<= 25%` of dying enemy's hero-applied `plague_primary` remaining unamplified raw poison only.
 * - Distributes across `<= 2` alive neighbors within radius `5.5` sorted by distance asc -> stable ID asc.
 * - Marks transferred layers as `plague_transfer_*` (max 1 per neighbor, non-recursive, non-catalyzable, never copies dead enemy vuln).
 * - Guaranteed at-most-once per dying enemy across both `stepFrameV4` and `shellEffects` paths, spawning zero extra corpses/XP/loot.
 */
export function tryExecute2BLDeathContagionOnceV47(
  world: SimBattleWorldV4,
  deadEnemy: SimEnemyEntityV4,
): number {
  if (!(deadEnemy.life <= 0) || deadEnemy.contagionSettledV47) return 0;
  const enabled = world.enable2BLDeathContagionTrialV47 ?? V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED;
  if (!enabled) return 0;
  deadEnemy.contagionSettledV47 = true;

  if (world.build.primaryMasteryId !== '2B') return 0;
  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  if (pools.activeBranch !== 'L') return 0;

  let rawPrimaryRemaining = 0;
  for (const ail of deadEnemy.ailments) {
    if (classifyAilmentOriginV47(ail) === 'plague_primary' && ail.remainingFrames > 0 && ail.unamplifiedBasePerSec > 0) {
      rawPrimaryRemaining += ail.unamplifiedBasePerSec * (ail.remainingFrames / 25);
    }
  }
  const cfg = V47_TRIAL_CANDIDATES.deathContagionD06;
  const totalBudget = rawPrimaryRemaining * cfg.trialMaxBudgetRatio;
  if (!(totalBudget > 0)) return 0;

  const neighbors = world.enemies
    .filter((e) => e.id !== deadEnemy.id && e.life > 0 && Math.hypot(e.x - deadEnemy.x, e.y - deadEnemy.y) <= cfg.trialRadius)
    .sort((a, b) => (Math.hypot(a.x - deadEnemy.x, a.y - deadEnemy.y) - Math.hypot(b.x - deadEnemy.x, b.y - deadEnemy.y)) || (a.id < b.id ? -1 : 1))
    .slice(0, cfg.trialMaxNeighbors);
  if (neighbors.length === 0) return 0;

  const perNeighborBudget = totalBudget / neighbors.length;
  const durSec = V47_2BL_CONTAGION_DURATION_FRAMES / 25;
  const basePerSec = perNeighborBudget / durSec;
  for (const nb of neighbors) {
    upsertCappedSameOriginAilmentV47({
      target: nb,
      incoming: {
        instanceId: `plague_transfer_${world.frame}_${deadEnemy.id}_${nb.id}`,
        element: 'poison',
        unamplifiedBasePerSec: basePerSec,
        remainingFrames: V47_2BL_CONTAGION_DURATION_FRAMES,
        dotMultiplier: 1.0,
      },
      originCategory: 'plague_transfer',
      maxCap: cfg.maxTransferStacksPerNeighbor,
      dpsContext: buildWorldSharedDoTDpsContextV47(world, pools, nb, false),
    });
  }
  return totalBudget;
}
