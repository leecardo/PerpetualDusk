/**
 * V3 Six Ailments, Boss CC Conversions & Three Authorized Advanced Reactions
 * (`src/core-sim/v3/ailmentsAndReactions.ts`)
 *
 * Implements Q7, Q8, Q38, Q42, Q43, Q44 across BUILD_V3_COMBAT.md and COMBAT.md §异常与反应:
 *  - Eligibility: Non-immune AND positive effective damage on that element (`对应非免且正伤才参与`)
 *  - Base chances: phys/fire/poison 20%, cold/light/magic 100%, + dedicated bonus clamped to 100%, * procCoeff
 *  - Base `B` is Step 3/4 converted base (`converted[elem]`), never double-dipping hit inc/more/crit/res
 *  - DoT snapshot DPS: `tableCoeff * B * max(0, 1 + sum(matching elem / dot / specific ailment inc))`,
 *    settles every 5F against real-time Step 6 target resistance; half-open `[start, end)`, partial final tick
 *    on expiry/cleanse/death (`D06`, `D12`); full stacks replace weakest -> equal replaces oldest -> weaker never refreshes
 *  - Six ailments & Boss conversions:
 *      1. phys -> Bleed (`0.22/s * 75F`, 3 stacks, anti-heal 30% normal / 15% Boss)
 *      2. fire -> Ignite (`0.45/s * 100F`, 1 strongest stack)
 *      3. cold -> Chill (`+25` base, decays `-25` per `25F` after `50F` idle, `0.3%` slow/pt capped 15% Boss;
 *         `100` clears into Freeze `25F` + `50F` protection, or Boss Stagger `25F` (+4F next action) + `100F` protection)
 *      4. light -> Shock (`75F`, +3% vuln/stack, max 4 stacks, Boss total vuln <= 8%; at 4 stacks next hit consumes 4
 *         to Discharge `0.6B` reaction with `25F` ICD, holding at 4 stacks while on ICD)
 *      5. poison -> Poison (`0.16/s * 125F`, 6 stacks; Corrosion -2 poison res/stack, Boss cap 6 pts)
 *      6. magic -> Arcane Mark (`100F`, 4 stacks clears & detonates `0.8B` reaction with `20F` ICD, holding at 4 while on ICD)
 *  - Knockback: normal pushes +1 grid; Boss converts to `+2F` next action with `50F` non-stacking ICD
 *  - Three Authorized Advanced Reactions (`热冲击 -> 碎裂 -> 毒爆`), at most 1 per hit, requiring PRIOR target state,
 *    sharing `25F` `(target, owner)` fixed cooldown, scaling ONLY with matching element + reaction modifiers (no crit,
 *    no ailments, no trigger roots).
 */

import {
  cloneVec6,
  createCombatEventV3,
  EventSequenceCounterV3,
  resolveTargetResistanceStep6V3,
  sumVec6,
  TargetDefenseProfileV3,
  zeroVec6,
} from './combatMath';
import { compareCodePointsV3 } from './cryptoSha256';
import { ConditionEvalContextV3, evaluateConditionTreeV3 } from './definitions';
import { Xorshift32StreamV3 } from './rng';
import {
  CombatEventV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  ElementV3,
  NormalizedEffectV3,
  V3_FRAMES_PER_SECOND,
  Vec6,
} from './types';

export const DOT_TICK_INTERVAL_FRAMES_V3 = 5 as const;

export const BLEED_BASE_COEFF_PER_SEC_V3 = 0.22 as const;
export const BLEED_BASE_DURATION_FRAMES_V3 = 75 as const;
export const BLEED_MAX_STACKS_V3 = 3 as const;

export const IGNITE_BASE_COEFF_PER_SEC_V3 = 0.45 as const;
export const IGNITE_BASE_DURATION_FRAMES_V3 = 100 as const;
export const IGNITE_MAX_STACKS_V3 = 1 as const;

export const POISON_BASE_COEFF_PER_SEC_V3 = 0.16 as const;
export const POISON_BASE_DURATION_FRAMES_V3 = 125 as const;
export const POISON_MAX_STACKS_V3 = 6 as const;

export const CHILL_BASE_GAIN_V3 = 25 as const;
export const CHILL_IDLE_DECAY_DELAY_FRAMES_V3 = 50 as const;
export const CHILL_DECAY_STEP_FRAMES_V3 = 25 as const;
export const CHILL_DECAY_AMOUNT_V3 = 25 as const;
export const FREEZE_THRESHOLD_CHILL_V3 = 100 as const;
export const FREEZE_DURATION_FRAMES_V3 = 25 as const;
export const FREEZE_PROTECTION_NORMAL_FRAMES_V3 = 50 as const;
export const FREEZE_PROTECTION_BOSS_FRAMES_V3 = 100 as const;
export const BOSS_STAGGER_ACTION_PENALTY_FRAMES_V3 = 4 as const;
export const BOSS_CHILL_SLOW_CAP_RATIO_V3 = 0.15 as const;

export const SHOCK_BASE_DURATION_FRAMES_V3 = 75 as const;
export const SHOCK_MAX_STACKS_V3 = 4 as const;
export const SHOCK_VULN_PER_STACK_RATIO_V3 = 0.03 as const;
export const BOSS_SHOCK_VULN_CAP_RATIO_V3 = 0.08 as const;
export const SHOCK_DISCHARGE_COEFF_V3 = 0.60 as const;
export const SHOCK_DISCHARGE_ICD_FRAMES_V3 = 25 as const;

export const ARCANE_MARK_BASE_DURATION_FRAMES_V3 = 100 as const;
export const ARCANE_MARK_MAX_STACKS_V3 = 4 as const;
export const ARCANE_MARK_DETONATE_COEFF_V3 = 0.80 as const;
export const ARCANE_MARK_DETONATE_ICD_FRAMES_V3 = 20 as const;

export const ADVANCED_REACTION_SHARED_ICD_FRAMES_V3 = 25 as const;
export const BOSS_KNOCKBACK_PENALTY_FRAMES_V3 = 2 as const;
export const BOSS_KNOCKBACK_ICD_FRAMES_V3 = 50 as const;

export type DotAilmentKindV3 = 'bleed' | 'ignite' | 'poison';
export type AdvancedReactionKindV3 = 'thermal_shock' | 'shatter' | 'poison_burst';

export interface ActiveDotStackV3 {
  stackId: string;
  kind: DotAilmentKindV3;
  element: ElementV3;
  actorId: string;
  ownerId: string;
  ownerActorLevel: number;
  actionId: string;
  appliedSeq: number;
  startFrame: number;
  endFrame: number;
  lastSettledFrame: number;
  /** Unamplified Step 3 converted base `B` */
  baseB: number;
  /** Snapshot additive `inc` sum used at application */
  incSumSnapshot: number;
  /** Pre-resistance DPS: `tableCoeff * baseB * max(0, 1 + incSumSnapshot)` */
  dpsSnapshot: number;
  ownerPersonalPiercePctPts: Vec6;
  ownerActiveSunders: Partial<Record<ElementV3, boolean>>;
  sourceIds: string[];
  /** True on stacks copied by 2BL Plague Spread ('禁二次传染') so copied stacks never propagate again */
  cannotSpreadAgain?: boolean;
}

export interface ActiveTimedCounterStackV3 {
  appliedSeq: number;
  startFrame: number;
  endFrame: number;
  ownerId: string;
  actorId: string;
}

export interface TargetAilmentStateV3 {
  targetId: string;
  isBoss: boolean;
  /** True when target has `cannot_be_frozen` (`U20` 乌鸦之霜: 免冻结) */
  cannotBeFrozen?: boolean;
  /** Keyed by `${ownerId}::${kind}` so each source tracks its own stack cap */
  dotStacksBySource: Record<string, ActiveDotStackV3[]>;
  /** Chill pool on target (`0..100`) */
  chillAmount: number;
  lastChillAddedFrame: number | null;
  lastChillDecayFrame: number | null;
  frozenUntilFrame: number;
  staggerUntilFrame: number;
  freezeProtectionUntilFrame: number;
  bossPendingActionPenaltyFrames: number;
  bossKnockbackReadyFrame: number;
  /** Keyed by `ownerId` */
  shockStacksByOwner: Record<string, ActiveTimedCounterStackV3[]>;
  /** Keyed by `ownerId` */
  arcaneMarksByOwner: Record<string, ActiveTimedCounterStackV3[]>;
  /** Keyed by `ownerId`: fixed 25F ICD for Shock Discharge */
  nextDischargeReadyByOwner: Record<string, number>;
  /** Keyed by `ownerId`: fixed 20F ICD for Arcane Mark Detonation */
  nextMarkDetonateReadyByOwner: Record<string, number>;
  /** Keyed by `ownerId`: shared 25F ICD for Advanced Reactions on `(target, owner)` */
  nextAdvancedReactionReadyByOwner: Record<string, number>;
}

export function createTargetAilmentStateV3(
  targetId: string,
  isBoss = false,
  cannotBeFrozen = false
): TargetAilmentStateV3 {
  return {
    targetId,
    isBoss,
    cannotBeFrozen,
    dotStacksBySource: {},
    chillAmount: 0,
    lastChillAddedFrame: null,
    lastChillDecayFrame: null,
    frozenUntilFrame: 0,
    staggerUntilFrame: 0,
    freezeProtectionUntilFrame: 0,
    bossPendingActionPenaltyFrames: 0,
    bossKnockbackReadyFrame: 0,
    shockStacksByOwner: {},
    arcaneMarksByOwner: {},
    nextDischargeReadyByOwner: {},
    nextMarkDetonateReadyByOwner: {},
    nextAdvancedReactionReadyByOwner: {},
  };
}

export interface DerivedTargetAilmentModifiersV3 {
  bleedStacksTotal: number;
  igniteStacksTotal: number;
  poisonStacksTotal: number;
  shockStacksTotal: number;
  arcaneMarkStacksTotal: number;
  antiHealMultiplier: number;
  chillSlowRatio: number;
  isFrozen: boolean;
  isStaggered: boolean;
  isFreezeProtected: boolean;
  shockVulnerabilityRatio: number;
  poisonCorrosionStacks: number;
  poisonCorrosionResLoweringPctPts: number;
}

export function inspectTargetAilmentModifiersV3(
  state: TargetAilmentStateV3,
  currentFrame: number
): DerivedTargetAilmentModifiersV3 {
  let bleedStacksTotal = 0;
  let igniteStacksTotal = 0;
  let poisonStacksTotal = 0;

  for (const stacks of Object.values(state.dotStacksBySource)) {
    for (const st of stacks) {
      if (currentFrame >= st.startFrame && currentFrame < st.endFrame) {
        if (st.kind === 'bleed') bleedStacksTotal += 1;
        else if (st.kind === 'ignite') igniteStacksTotal += 1;
        else if (st.kind === 'poison') poisonStacksTotal += 1;
      }
    }
  }

  let shockStacksTotal = 0;
  for (const stacks of Object.values(state.shockStacksByOwner)) {
    for (const st of stacks) {
      if (currentFrame >= st.startFrame && currentFrame < st.endFrame) {
        shockStacksTotal += 1;
      }
    }
  }

  let arcaneMarkStacksTotal = 0;
  for (const stacks of Object.values(state.arcaneMarksByOwner)) {
    for (const st of stacks) {
      if (currentFrame >= st.startFrame && currentFrame < st.endFrame) {
        arcaneMarkStacksTotal += 1;
      }
    }
  }

  const antiHealMultiplier =
    bleedStacksTotal > 0 ? (state.isBoss ? 0.85 : 0.70) : 1.0;

  const rawSlow = Math.max(0, state.chillAmount) * 0.003;
  const chillSlowRatio = state.isBoss
    ? Math.min(BOSS_CHILL_SLOW_CAP_RATIO_V3, rawSlow)
    : Math.min(0.30, rawSlow);

  const isFrozen = !state.isBoss && currentFrame < state.frozenUntilFrame;
  const isStaggered = state.isBoss && currentFrame < state.staggerUntilFrame;
  const isFreezeProtected = currentFrame < state.freezeProtectionUntilFrame;

  const rawVuln = Math.min(SHOCK_MAX_STACKS_V3, shockStacksTotal) * SHOCK_VULN_PER_STACK_RATIO_V3;
  const shockVulnerabilityRatio = state.isBoss
    ? Math.min(BOSS_SHOCK_VULN_CAP_RATIO_V3, rawVuln)
    : Math.min(0.12, rawVuln);

  const poisonCorrosionResLoweringPctPts = state.isBoss
    ? Math.min(6, poisonStacksTotal * 2)
    : Math.min(12, poisonStacksTotal * 2);

  return {
    bleedStacksTotal,
    igniteStacksTotal,
    poisonStacksTotal,
    shockStacksTotal,
    arcaneMarkStacksTotal,
    antiHealMultiplier,
    chillSlowRatio,
    isFrozen,
    isStaggered,
    isFreezeProtected,
    shockVulnerabilityRatio,
    poisonCorrosionStacks: poisonStacksTotal,
    poisonCorrosionResLoweringPctPts,
  };
}

export interface AilmentApplicatorStatsV3 {
  actorId: string;
  ownerId: string;
  actorKind: 'hero' | 'summon' | 'trap' | 'mercenary' | 'monster';
  actorLevel: number;
  effects: readonly NormalizedEffectV3[];
  personalPiercePctPts: Vec6;
  activeSunders: Partial<Record<ElementV3, boolean>>;
  /** Secondary resonance +1% ailment chance per 5r on non-native positive-damage elements */
  nonNativeResonanceAilmentBonusRatio?: number;
  nativeElements?: readonly ElementV3[];
  conditionContext?: Partial<ConditionEvalContextV3>;
}

function collectMatchingDotIncV3(
  kind: DotAilmentKindV3,
  elem: ElementV3,
  applicator: AilmentApplicatorStatsV3
): { incSum: number; moreMult: number; durationIncRatio: number; sourceIds: string[] } {
  const seenInc = new Set<string>();
  const seenDur = new Set<string>();
  const moreGroupMax = new Map<string, number>();
  const sourceSet = new Set<string>();
  let incSum = 0;
  let durationIncRatio = 0;

  const condCtx: ConditionEvalContextV3 = {
    tags: new Set([elem, 'dot', kind]),
    hpRatio: applicator.conditionContext?.hpRatio ?? 1,
    resources: applicator.conditionContext?.resources ?? {},
    enemyCount: applicator.conditionContext?.enemyCount ?? 1,
    targetStates: applicator.conditionContext?.targetStates ?? {},
    isBoss: applicator.conditionContext?.isBoss ?? false,
    isElite: applicator.conditionContext?.isElite ?? false,
    activeHand: applicator.conditionContext?.activeHand ?? 'main',
    activeWeaponFamily: applicator.conditionContext?.activeWeaponFamily ?? null,
    routeKey: applicator.conditionContext?.routeKey ?? '',
    mutexNode: applicator.conditionContext?.mutexNode ?? 'none',
  };

  const specificKey =
    kind === 'bleed' ? 'dmg_bleed' : kind === 'ignite' ? 'dmg_ignite' : 'dmg_poison_dot';

  for (const eff of applicator.effects) {
    if (!evaluateConditionTreeV3(eff.condition, condCtx)) continue;
    if (eff.key === 'dmg_low_life' && !(condCtx.hpRatio <= 0.35 + 1e-12)) continue;

    if (eff.key === 'ailment_duration' && eff.op === 'inc' && !seenDur.has(eff.id)) {
      seenDur.add(eff.id);
      durationIncRatio += eff.normalizedValue;
      sourceSet.add(eff.sourceId);
      continue;
    }

    if (eff.op !== 'inc' && eff.op !== 'more') continue;

    // Strict DoT matchTags check: must not require direct/mode-only tags outside DoT
    let matchTagOk = true;
    for (const mt of eff.matchTags) {
      if (mt !== elem && mt !== 'dot' && mt !== kind) {
        matchTagOk = false;
        break;
      }
    }
    if (!matchTagOk) continue;

    const matchesKey =
      eff.key === 'dmg_all' ||
      eff.key === `dmg_${elem}` ||
      eff.key === 'dmg_dot' ||
      eff.key === specificKey ||
      eff.key === 'dmg_low_life' ||
      eff.key === 'dmg_conditional' ||
      (applicator.actorKind === 'summon' && (eff.key === 'dmg_summon' || eff.key === 'dmg_construct')) ||
      (applicator.actorKind === 'trap' && (eff.key === 'dmg_trap' || eff.key === 'dmg_construct')) ||
      (applicator.actorKind === 'mercenary' && eff.key === 'dmg_mercenary');

    if (!matchesKey) continue;

    if (eff.op === 'inc') {
      if (seenInc.has(eff.id)) continue;
      seenInc.add(eff.id);
      incSum += eff.normalizedValue;
      sourceSet.add(eff.sourceId);
    } else {
      const grpKey = eff.group || eff.id;
      const cur = moreGroupMax.get(grpKey);
      if (cur === undefined || eff.normalizedValue > cur) {
        moreGroupMax.set(grpKey, eff.normalizedValue);
      }
      sourceSet.add(eff.sourceId);
    }
  }

  let moreMult = 1;
  for (const g of moreGroupMax.values()) {
    moreMult *= Math.max(0, 1 + g);
  }

  return {
    incSum,
    moreMult,
    durationIncRatio,
    sourceIds: Array.from(sourceSet).sort(compareCodePointsV3),
  };
}

function collectReactionScalingV3(
  elem: ElementV3,
  applicator: AilmentApplicatorStatsV3
): { incSum: number; moreMult: number; sourceIds: string[] } {
  const seenInc = new Set<string>();
  const moreGroupMax = new Map<string, number>();
  const sourceSet = new Set<string>();
  let incSum = 0;

  const condCtx: ConditionEvalContextV3 = {
    tags: new Set([elem, 'reaction', 'direct']),
    hpRatio: applicator.conditionContext?.hpRatio ?? 1,
    resources: applicator.conditionContext?.resources ?? {},
    enemyCount: applicator.conditionContext?.enemyCount ?? 1,
    targetStates: applicator.conditionContext?.targetStates ?? {},
    isBoss: applicator.conditionContext?.isBoss ?? false,
    isElite: applicator.conditionContext?.isElite ?? false,
    activeHand: applicator.conditionContext?.activeHand ?? 'main',
    activeWeaponFamily: applicator.conditionContext?.activeWeaponFamily ?? null,
    routeKey: applicator.conditionContext?.routeKey ?? '',
    mutexNode: applicator.conditionContext?.mutexNode ?? 'none',
  };

  for (const eff of applicator.effects) {
    if (eff.op !== 'inc' && eff.op !== 'more') continue;
    if (!evaluateConditionTreeV3(eff.condition, condCtx)) continue;
    // COMBAT.md: "反应只乘自身系和反应增伤"
    const matches = eff.key === `dmg_${elem}` || eff.key === 'dmg_reaction';
    if (!matches) continue;

    let matchTagOk = true;
    for (const mt of eff.matchTags) {
      if (mt !== elem && mt !== 'reaction') {
        matchTagOk = false;
        break;
      }
    }
    if (!matchTagOk) continue;

    if (eff.op === 'inc') {
      if (seenInc.has(eff.id)) continue;
      seenInc.add(eff.id);
      incSum += eff.normalizedValue;
      sourceSet.add(eff.sourceId);
    } else {
      const cur = moreGroupMax.get(eff.group);
      if (cur === undefined || eff.normalizedValue > cur) {
        moreGroupMax.set(eff.group, eff.normalizedValue);
      }
      sourceSet.add(eff.sourceId);
    }
  }

  let moreMult = 1;
  for (const g of moreGroupMax.values()) {
    moreMult *= Math.max(0, 1 + g);
  }
  return { incSum, moreMult, sourceIds: Array.from(sourceSet).sort(compareCodePointsV3) };
}

export interface ReactionTargetCandidateV3 {
  defense: TargetDefenseProfileV3;
  ailmentState: TargetAilmentStateV3;
  distanceFromPrimary: number;
}

export interface ReactionDamageEntryV3 {
  reactionKind: AdvancedReactionKindV3 | 'shock_discharge' | 'arcane_mark_detonate';
  targetId: string;
  raw: Vec6;
  converted: Vec6;
  effective: Vec6;
  actualDealt: number;
  wardAbsorbed: number;
  lifeDealt: number;
  overkill: number;
  targetKilled: boolean;
  event: CombatEventV3;
}

function executeReactionInstanceOnTargetsV3(params: {
  frame: number;
  seqCounter: EventSequenceCounterV3;
  parentEvent: { root: number; parent: number; depth: number };
  reactionKind: ReactionDamageEntryV3['reactionKind'];
  baseByElem: Vec6;
  applicator: AilmentApplicatorStatsV3;
  candidates: readonly ReactionTargetCandidateV3[];
  maxRadius: number;
  maxTargets: number;
}): ReactionDamageEntryV3[] {
  const eligible = params.candidates
    .filter(c => c.defense.currentLife > 0 && c.distanceFromPrimary <= params.maxRadius + 1e-9)
    .sort((a, b) => {
      if (Math.abs(a.distanceFromPrimary - b.distanceFromPrimary) > 1e-9) {
        return a.distanceFromPrimary - b.distanceFromPrimary;
      }
      return compareCodePointsV3(a.defense.targetId, b.defense.targetId);
    })
    .slice(0, params.maxTargets);

  const preVec = zeroVec6();
  const sourceSet = new Set<string>();
  for (let i = 0; i < 6; i++) {
    if (params.baseByElem[i] <= 0) continue;
    const el = ELEMENT_ORDER_V3[i];
    const sc = collectReactionScalingV3(el, params.applicator);
    preVec[i] = params.baseByElem[i] * Math.max(0, 1 + sc.incSum) * sc.moreMult;
    for (const s of sc.sourceIds) sourceSet.add(s);
  }
  const sourceIds = Array.from(sourceSet).sort(compareCodePointsV3);

  const results: ReactionDamageEntryV3[] = [];
  for (const cand of eligible) {
    const mods = inspectTargetAilmentModifiersV3(cand.ailmentState, params.frame);
    const defWithRealtimeStates: TargetDefenseProfileV3 = {
      ...cand.defense,
      vulnerabilityRatio: (cand.defense.vulnerabilityRatio ?? 0) + mods.shockVulnerabilityRatio,
      poisonCorrosionStacks: (cand.defense.poisonCorrosionStacks ?? 0) + mods.poisonCorrosionStacks,
    };

    const resStep = resolveTargetResistanceStep6V3(
      preVec,
      defWithRealtimeStates,
      params.applicator.personalPiercePctPts,
      params.applicator.activeSunders,
      params.applicator.actorLevel
    );

    const effVec = resStep.postMitigation;
    const effTotal = sumVec6(effVec);
    const curWard = Math.max(0, cand.defense.currentWard ?? 0);
    const curLife = Math.max(0, cand.defense.currentLife);
    const actualDealt = Math.min(curWard + curLife, effTotal);
    const wardAbsorbed = Math.min(curWard, effTotal);
    const lifeDealt = Math.max(0, actualDealt - wardAbsorbed);
    const overkill = Math.max(0, effTotal - actualDealt);

    cand.defense.currentWard = curWard - wardAbsorbed;
    cand.defense.currentLife = Math.max(0, curLife - lifeDealt);
    const targetKilled = curLife > 0 && cand.defense.currentLife <= 0;

    const flags: string[] = [`reaction:${params.reactionKind}`];
    if (actualDealt > 0) flags.push('effective_reaction');
    if (targetKilled) flags.push('lethal');

    const ev = createCombatEventV3(params.seqCounter, {
      frame: params.frame,
      root: params.parentEvent.root,
      parent: params.parentEvent.parent,
      depth: params.parentEvent.depth + 1,
      actor: params.applicator.actorId,
      owner: params.applicator.ownerId,
      target: cand.defense.targetId,
      action: `reaction.${params.reactionKind}`,
      kind: 'reaction',
      tags: ['reaction', 'direct', params.reactionKind],
      sourceIds,
      raw: cloneVec6(params.baseByElem),
      converted: cloneVec6(params.baseByElem),
      effective: cloneVec6(effVec),
      flags,
    });

    results.push({
      reactionKind: params.reactionKind,
      targetId: cand.defense.targetId,
      raw: cloneVec6(params.baseByElem),
      converted: cloneVec6(params.baseByElem),
      effective: cloneVec6(effVec),
      actualDealt,
      wardAbsorbed,
      lifeDealt,
      overkill,
      targetKilled,
      event: ev,
    });
  }

  return results;
}

function upsertDotStackV3(params: {
  stacks: ActiveDotStackV3[];
  maxStacks: number;
  newStack: ActiveDotStackV3;
  currentFrame: number;
}): { applied: boolean; replacedStack: ActiveDotStackV3 | null; replacedStackId: string | null } {
  // Prune already expired stacks first (half-open [startFrame, endFrame))
  for (let i = params.stacks.length - 1; i >= 0; i--) {
    if (params.currentFrame >= params.stacks[i].endFrame) {
      params.stacks.splice(i, 1);
    }
  }

  if (params.stacks.length < params.maxStacks) {
    params.stacks.push(params.newStack);
    return { applied: true, replacedStack: null, replacedStackId: null };
  }

  // Stack cap full: find weakest stack (lowest dpsSnapshot; tie-break by oldest appliedSeq)
  let weakestIdx = 0;
  for (let i = 1; i < params.stacks.length; i++) {
    const cur = params.stacks[i];
    const best = params.stacks[weakestIdx];
    if (cur.dpsSnapshot < best.dpsSnapshot - 1e-12) {
      weakestIdx = i;
    } else if (
      Math.abs(cur.dpsSnapshot - best.dpsSnapshot) <= 1e-12 &&
      cur.appliedSeq < best.appliedSeq
    ) {
      weakestIdx = i;
    }
  }

  const weakest = params.stacks[weakestIdx];
  // Strictly weaker -> NEVER refreshes or replaces ("弱者不刷新", D06!)
  if (params.newStack.dpsSnapshot < weakest.dpsSnapshot - 1e-12) {
    return { applied: false, replacedStack: null, replacedStackId: null };
  }

  // Stronger or equal ("层满换最弱，等强换最旧"): return replaced stack so caller settles elapsed tail frames first!
  const replacedId = weakest.stackId;
  params.stacks[weakestIdx] = params.newStack;
  return { applied: true, replacedStack: weakest, replacedStackId: replacedId };
}

export interface ApplyHitAilmentsAndReactionsInputV3 {
  frame: number;
  seqCounter: EventSequenceCounterV3;
  parentHitEvent: { root: number; seq: number; depth: number };
  actionId: string;
  actionTags?: readonly string[];
  isDirectHit: boolean;
  isEffectiveHit: boolean;
  /** Step 3 converted vector (`converted`) */
  converted: Vec6;
  /** Non-immune positive-damage Step 3 base (`ailmentBase`) */
  ailmentBase: Vec6;
  procCoeff: number;
  applicator: AilmentApplicatorStatsV3;
  primaryTarget: ReactionTargetCandidateV3;
  nearbyTargets?: readonly ReactionTargetCandidateV3[];
  rng?: Xorshift32StreamV3;
  /** Optional deterministic roll overrides `[0, 1)` per element for unit vectors */
  fixedRollsByElem?: Partial<Record<ElementV3, number>>;
  extraAilmentChancePctPts?: Partial<Record<'bleed' | 'ignite' | 'poison', number>>;
  extraIgniteBaseDurationFrames?: number;
  extraChillFlat?: number;
  applyKnockback?: boolean;
}

export interface ApplyHitAilmentsAndReactionsResultV3 {
  appliedAilments: ElementV3[];
  rejectedWeakerDots: DotAilmentKindV3[];
  triggeredAdvancedReaction: AdvancedReactionKindV3 | null;
  reactions: ReactionDamageEntryV3[];
  partialDotSettlements: DotTickSettlementSummaryV3[];
  arcaneMarkDetonated: boolean;
  shockDischarged: boolean;
  freezeOrStaggerTriggered: 'none' | 'freeze' | 'stagger';
  knockbackResult: 'none' | 'pushed_1_grid' | 'boss_action_delay_2f' | 'boss_icd_blocked';
  events: CombatEventV3[];
}

export function applyHitAilmentsAndReactionsV3(
  input: ApplyHitAilmentsAndReactionsInputV3
): ApplyHitAilmentsAndReactionsResultV3 {
  const events: CombatEventV3[] = [];
  const reactions: ReactionDamageEntryV3[] = [];
  const partialDotSettlements: DotTickSettlementSummaryV3[] = [];
  const appliedAilments: ElementV3[] = [];
  const rejectedWeakerDots: DotAilmentKindV3[] = [];
  let triggeredAdvancedReaction: AdvancedReactionKindV3 | null = null;
  let arcaneMarkDetonated = false;
  let shockDischarged = false;
  let freezeOrStaggerTriggered: 'none' | 'freeze' | 'stagger' = 'none';
  let knockbackResult: ApplyHitAilmentsAndReactionsResultV3['knockbackResult'] = 'none';

  // COMBAT.md §2: Non-effective hits (miss/dodge/block/full-immunity/0-dealt) never roll or apply ailments/reactions!
  if (!input.isEffectiveHit) {
    return {
      appliedAilments,
      rejectedWeakerDots,
      triggeredAdvancedReaction,
      reactions,
      partialDotSettlements,
      arcaneMarkDetonated,
      shockDischarged,
      freezeOrStaggerTriggered,
      knockbackResult,
      events,
    };
  }

  const targetDef = input.primaryTarget.defense;
  const targetState = input.primaryTarget.ailmentState;

  // COMBAT.md §7: "不在尸体叠状态" — if target is already dead, skip adding states on corpse!
  const targetAliveForStates = targetDef.currentLife > 0;

  const allCandidates: ReactionTargetCandidateV3[] = [
    input.primaryTarget,
    ...(input.nearbyTargets || []).filter(c => c.defense.targetId !== targetDef.targetId),
  ];

  const ownerId = input.applicator.ownerId;
  const proc = Math.min(1, Math.max(0, input.procCoeff));

  const preCheckMods = inspectTargetAilmentModifiersV3(targetState, input.frame);
  const hitTagSet = new Set<string>([
    input.actionId,
    input.isDirectHit ? 'direct' : 'dot',
    ...(input.actionTags ?? []),
    ...(input.applicator.nativeElements ?? []),
  ]);
  for (let i = 0; i < 6; i++) {
    if (input.ailmentBase[i] > 0) hitTagSet.add(ELEMENT_ORDER_V3[i]);
  }
  const hitCondCtx: ConditionEvalContextV3 = {
    tags: hitTagSet,
    hpRatio: input.applicator.conditionContext?.hpRatio ?? 1,
    resources: input.applicator.conditionContext?.resources ?? {},
    enemyCount: input.applicator.conditionContext?.enemyCount ?? 1,
    targetStates: {
      bleed: preCheckMods.bleedStacksTotal,
      ignite: preCheckMods.igniteStacksTotal,
      poison: preCheckMods.poisonStacksTotal,
      shock: preCheckMods.shockStacksTotal,
      arcane_mark: preCheckMods.arcaneMarkStacksTotal,
      chill: targetState.chillAmount,
      frozen: preCheckMods.isFrozen ? 1 : 0,
      staggered: preCheckMods.isStaggered ? 1 : 0,
      ...(input.applicator.conditionContext?.targetStates ?? {}),
    },
    isBoss: input.applicator.conditionContext?.isBoss ?? Boolean(targetDef.isBoss || targetState.isBoss),
    isElite: input.applicator.conditionContext?.isElite ?? Boolean(targetDef.isElite),
    activeHand: input.applicator.conditionContext?.activeHand ?? 'main',
    activeWeaponFamily: input.applicator.conditionContext?.activeWeaponFamily ?? null,
    routeKey: input.applicator.conditionContext?.routeKey ?? '',
    mutexNode: input.applicator.conditionContext?.mutexNode ?? 'none',
  };

  // Extract applicator ailment modifiers & reaction authorizations (enforcing condition & matchTags!)
  let bleedChanceBonus = (input.extraAilmentChancePctPts?.bleed ?? 0) / 100;
  let igniteChanceBonus = (input.extraAilmentChancePctPts?.ignite ?? 0) / 100;
  let poisonChanceBonus = (input.extraAilmentChancePctPts?.poison ?? 0) / 100;
  let chillGainInc = 0;
  let shockDurInc = 0;
  let markDurInc = 0;
  let thermalAuthorized = false;
  let shatterAuthorized = false;
  let poisonBurstAuthorized = false;
  let knockbackGranted = Boolean(input.applyKnockback);

  const seenEff = new Set<string>();
  for (const eff of input.applicator.effects) {
    if (seenEff.has(eff.id)) continue;
    if (!evaluateConditionTreeV3(eff.condition, hitCondCtx)) continue;
    if (eff.matchTags.length > 0 && eff.matchTags.some(mt => !hitTagSet.has(mt))) continue;
    seenEff.add(eff.id);
    switch (eff.key) {
      case 'bleed_chance':
        bleedChanceBonus += eff.normalizedValue;
        break;
      case 'ignite_chance':
        igniteChanceBonus += eff.normalizedValue;
        break;
      case 'poison_chance':
        poisonChanceBonus += eff.normalizedValue;
        break;
      case 'chill_gain':
        chillGainInc += eff.normalizedValue;
        break;
      case 'shock_duration':
        shockDurInc += eff.normalizedValue;
        break;
      case 'arcane_mark_duration':
        markDurInc += eff.normalizedValue;
        break;
      case 'authorize_thermal_shock':
        if (eff.normalizedValue > 0) thermalAuthorized = true;
        break;
      case 'authorize_shatter':
        if (eff.normalizedValue > 0) shatterAuthorized = true;
        break;
      case 'authorize_poison_burst':
        if (eff.normalizedValue > 0) poisonBurstAuthorized = true;
        break;
      case 'knockback_on_hit':
        if (eff.normalizedValue > 0) knockbackGranted = true;
        break;
    }
  }
  const drawRoll = (el: ElementV3): number => {
    const fixed = input.fixedRollsByElem?.[el];
    if (fixed !== undefined) return fixed;
    return input.rng ? input.rng.nextFloat() : 0;
  };

  // Snapshot pre-hit states on primary target BEFORE applying this hit's new ailments ("需先前状态")
  const preHitMods = inspectTargetAilmentModifiersV3(targetState, input.frame);
  const preHitChill = targetState.chillAmount;
  const preHitHasIgnite = preHitMods.igniteStacksTotal > 0;
  const preHitFrozenOrStaggered = preHitMods.isFrozen || preHitMods.isStaggered;
  const preHitPoisonStacksCount = preHitMods.poisonStacksTotal;

  // Determine whether Poison procs on this hit first (since Poison Burst requires "对已有≥4毒层者再施毒")
  const bPoison = input.ailmentBase[ELEMENT_INDEX_V3.poison];
  let poisonRollPassed = false;
  if (bPoison > 0) {
    const nonNativeBonus = input.applicator.nonNativeResonanceAilmentBonusRatio ?? 0;
    const cappedChance = Math.min(1, Math.max(0, 0.20 + poisonChanceBonus + nonNativeBonus));
    const finalChance = cappedChance * proc;
    poisonRollPassed = finalChance > 0 && drawRoll('poison') < finalChance;
  }

  // ==================== Step A: Authorized Advanced Reactions (Priority: 热冲击 -> 碎裂 -> 毒爆) ====================
  const advReadyFrame = targetState.nextAdvancedReactionReadyByOwner[ownerId] ?? 0;
  if (input.isEffectiveHit && input.frame >= advReadyFrame) {
    const bFire = input.ailmentBase[ELEMENT_INDEX_V3.fire];
    const bCold = input.ailmentBase[ELEMENT_INDEX_V3.cold];

    if (thermalAuthorized && ((bFire > 0 && preHitChill >= 50) || (bCold > 0 && preHitHasIgnite))) {
      triggeredAdvancedReaction = 'thermal_shock';
      targetState.nextAdvancedReactionReadyByOwner[ownerId] =
        input.frame + ADVANCED_REACTION_SHARED_ICD_FRAMES_V3;

      let triggerBaseB = 0;
      if (bFire > 0 && preHitChill >= 50) {
        triggerBaseB = bFire;
        targetState.chillAmount = 0;
      } else {
        triggerBaseB = bCold;
        // Clear active ignite stacks across sources on target (settling any elapsed frames first)
        for (const [k, list] of Object.entries(targetState.dotStacksBySource)) {
          if (k.endsWith('::ignite') && list.length > 0) {
            const settled = settleDotStackListUpToFrameV3(
              list,
              input.frame,
              targetDef,
              targetState,
              input.seqCounter,
              true
            );
            if (settled.events.length > 0) {
              partialDotSettlements.push(settled);
              events.push(...settled.events);
            }
            targetState.dotStacksBySource[k] = [];
          }
        }
      }

      const reactBase = zeroVec6();
      reactBase[ELEMENT_INDEX_V3.fire] = triggerBaseB * 0.35;
      reactBase[ELEMENT_INDEX_V3.cold] = triggerBaseB * 0.35;

      const entries = executeReactionInstanceOnTargetsV3({
        frame: input.frame,
        seqCounter: input.seqCounter,
        parentEvent: {
          root: input.parentHitEvent.root,
          parent: input.parentHitEvent.seq,
          depth: input.parentHitEvent.depth,
        },
        reactionKind: 'thermal_shock',
        baseByElem: reactBase,
        applicator: input.applicator,
        candidates: allCandidates,
        maxRadius: 3,
        maxTargets: 4,
      });
      reactions.push(...entries);
      events.push(...entries.map(e => e.event));
    } else if (shatterAuthorized && input.isDirectHit && preHitFrozenOrStaggered) {
      triggeredAdvancedReaction = 'shatter';
      targetState.nextAdvancedReactionReadyByOwner[ownerId] =
        input.frame + ADVANCED_REACTION_SHARED_ICD_FRAMES_V3;

      // End Freeze/Stagger immediately while retaining post-control protection window ("结束该控制，保留保护期")
      targetState.frozenUntilFrame = Math.min(targetState.frozenUntilFrame, input.frame);
      targetState.staggerUntilFrame = Math.min(targetState.staggerUntilFrame, input.frame);
      const protSpan = targetState.isBoss
        ? FREEZE_PROTECTION_BOSS_FRAMES_V3
        : FREEZE_PROTECTION_NORMAL_FRAMES_V3;
      targetState.freezeProtectionUntilFrame = Math.max(
        targetState.freezeProtectionUntilFrame,
        input.frame + protSpan
      );

      const totalConvertedBase = sumVec6(input.converted);
      const reactBase = zeroVec6();
      reactBase[ELEMENT_INDEX_V3.cold] = 0.90 * totalConvertedBase;

      const entries = executeReactionInstanceOnTargetsV3({
        frame: input.frame,
        seqCounter: input.seqCounter,
        parentEvent: {
          root: input.parentHitEvent.root,
          parent: input.parentHitEvent.seq,
          depth: input.parentHitEvent.depth,
        },
        reactionKind: 'shatter',
        baseByElem: reactBase,
        applicator: input.applicator,
        candidates: allCandidates,
        maxRadius: 3,
        maxTargets: 5,
      });
      reactions.push(...entries);
      events.push(...entries.map(e => e.event));
    } else if (poisonBurstAuthorized && preHitPoisonStacksCount >= 4 && poisonRollPassed) {
      triggeredAdvancedReaction = 'poison_burst';
      targetState.nextAdvancedReactionReadyByOwner[ownerId] =
        input.frame + ADVANCED_REACTION_SHARED_ICD_FRAMES_V3;

      // Gather all active poison stacks on target, sort by appliedSeq ascending, consume 3 oldest
      const allPoisonRefs: Array<{ bucketKey: string; stack: ActiveDotStackV3 }> = [];
      for (const [bKey, list] of Object.entries(targetState.dotStacksBySource)) {
        if (!bKey.endsWith('::poison')) continue;
        for (const st of list) {
          if (input.frame >= st.startFrame && input.frame < st.endFrame) {
            allPoisonRefs.push({ bucketKey: bKey, stack: st });
          }
        }
      }
      allPoisonRefs.sort((a, b) => a.stack.appliedSeq - b.stack.appliedSeq);
      const oldest3 = allPoisonRefs.slice(0, 3);
      if (oldest3.length > 0 && targetDef.currentLife > 0) {
        const settled = settleDotStackListUpToFrameV3(
          oldest3.map(o => o.stack),
          input.frame,
          targetDef,
          targetState,
          input.seqCounter,
          true
        );
        if (settled.events.length > 0) {
          partialDotSettlements.push(settled);
          events.push(...settled.events);
        }
      }
      const consumedIds = new Set(oldest3.map(o => o.stack.stackId));

      let unamplifiedRemainingTotal = 0;
      for (const item of oldest3) {
        const remFrames = Math.max(0, item.stack.endFrame - input.frame);
        unamplifiedRemainingTotal +=
          POISON_BASE_COEFF_PER_SEC_V3 * item.stack.baseB * (remFrames / V3_FRAMES_PER_SECOND);
      }

      for (const bKey of Object.keys(targetState.dotStacksBySource)) {
        if (!bKey.endsWith('::poison')) continue;
        targetState.dotStacksBySource[bKey] = targetState.dotStacksBySource[bKey].filter(
          st => !consumedIds.has(st.stackId)
        );
      }
      const reactBase = zeroVec6();
      reactBase[ELEMENT_INDEX_V3.poison] = 0.50 * unamplifiedRemainingTotal;

      const entries = executeReactionInstanceOnTargetsV3({
        frame: input.frame,
        seqCounter: input.seqCounter,
        parentEvent: {
          root: input.parentHitEvent.root,
          parent: input.parentHitEvent.seq,
          depth: input.parentHitEvent.depth,
        },
        reactionKind: 'poison_burst',
        baseByElem: reactBase,
        applicator: input.applicator,
        candidates: allCandidates,
        maxRadius: 2,
        maxTargets: 4,
      });
      reactions.push(...entries);
      events.push(...entries.map(e => e.event));
    }
  }

  // Re-check alive status after any advanced reaction before applying new ailments on corpse
  if (!targetAliveForStates || targetDef.currentLife <= 0) {
    return {
      appliedAilments,
      rejectedWeakerDots,
      triggeredAdvancedReaction,
      reactions,
      partialDotSettlements,
      arcaneMarkDetonated,
      shockDischarged,
      freezeOrStaggerTriggered,
      knockbackResult,
      events,
    };
  }

  // ==================== Step B: Six Base Ailments ====================
  // 1. Physical -> Bleed
  const bPhys = input.ailmentBase[ELEMENT_INDEX_V3.phys];
  if (bPhys > 0) {
    const nonNativeBonus = input.applicator.nonNativeResonanceAilmentBonusRatio ?? 0;
    const chance = Math.min(1, Math.max(0, 0.20 + bleedChanceBonus + nonNativeBonus)) * proc;
    if (chance > 0 && drawRoll('phys') < chance) {
      const dotMod = collectMatchingDotIncV3('bleed', 'phys', input.applicator);
      const dur = Math.max(
        1,
        Math.ceil(BLEED_BASE_DURATION_FRAMES_V3 * Math.max(0, 1 + dotMod.durationIncRatio) - 1e-12)
      );
      const dps = BLEED_BASE_COEFF_PER_SEC_V3 * bPhys * Math.max(0, 1 + dotMod.incSum) * dotMod.moreMult;
      const bKey = `${ownerId}::bleed`;
      const bucket = (targetState.dotStacksBySource[bKey] = targetState.dotStacksBySource[bKey] ?? []);
      const appSeq = input.seqCounter.nextSeq;
      const up = upsertDotStackV3({
        stacks: bucket,
        maxStacks: BLEED_MAX_STACKS_V3,
        currentFrame: input.frame,
        newStack: {
          stackId: `${bKey}#${appSeq}`,
          kind: 'bleed',
          element: 'phys',
          actorId: input.applicator.actorId,
          ownerId,
          ownerActorLevel: input.applicator.actorLevel,
          actionId: input.actionId,
          appliedSeq: appSeq,
          startFrame: input.frame,
          endFrame: input.frame + dur,
          lastSettledFrame: input.frame,
          baseB: bPhys,
          incSumSnapshot: dotMod.incSum,
          dpsSnapshot: dps,
          ownerPersonalPiercePctPts: cloneVec6(input.applicator.personalPiercePctPts),
          ownerActiveSunders: { ...input.applicator.activeSunders },
          sourceIds: dotMod.sourceIds,
        },
      });
      if (up.replacedStack && targetDef.currentLife > 0) {
        const settled = settleDotStackListUpToFrameV3(
          [up.replacedStack],
          input.frame,
          targetDef,
          targetState,
          input.seqCounter,
          true
        );
        if (settled.events.length > 0) {
          partialDotSettlements.push(settled);
          events.push(...settled.events);
        }
      }
      if (up.applied) {
        appliedAilments.push('phys');
        events.push(
          createCombatEventV3(input.seqCounter, {
            frame: input.frame,
            root: input.parentHitEvent.root,
            parent: input.parentHitEvent.seq,
            depth: input.parentHitEvent.depth + 1,
            actor: input.applicator.actorId,
            owner: ownerId,
            target: targetDef.targetId,
            action: input.actionId,
            kind: 'ailment_apply',
            tags: ['bleed', 'phys', 'dot'],
            sourceIds: dotMod.sourceIds,
            flags: [`dps:${dps.toFixed(4)}`, `dur:${dur}`],
          })
        );
      } else {
        rejectedWeakerDots.push('bleed');
      }
    }
  }

  // 2. Fire -> Ignite
  const bFire = input.ailmentBase[ELEMENT_INDEX_V3.fire];
  if (bFire > 0) {
    const nonNativeBonus = input.applicator.nonNativeResonanceAilmentBonusRatio ?? 0;
    const chance = Math.min(1, Math.max(0, 0.20 + igniteChanceBonus + nonNativeBonus)) * proc;
    if (chance > 0 && drawRoll('fire') < chance) {
      const dotMod = collectMatchingDotIncV3('ignite', 'fire', input.applicator);
      const baseIgniteDur =
        IGNITE_BASE_DURATION_FRAMES_V3 + Math.max(0, input.extraIgniteBaseDurationFrames ?? 0);
      const dur = Math.max(
        1,
        Math.ceil(baseIgniteDur * Math.max(0, 1 + dotMod.durationIncRatio) - 1e-12)
      );
      const dps = IGNITE_BASE_COEFF_PER_SEC_V3 * bFire * Math.max(0, 1 + dotMod.incSum) * dotMod.moreMult;
      const bKey = `${ownerId}::ignite`;
      const bucket = (targetState.dotStacksBySource[bKey] = targetState.dotStacksBySource[bKey] ?? []);
      const appSeq = input.seqCounter.nextSeq;
      const up = upsertDotStackV3({
        stacks: bucket,
        maxStacks: IGNITE_MAX_STACKS_V3,
        currentFrame: input.frame,
        newStack: {
          stackId: `${bKey}#${appSeq}`,
          kind: 'ignite',
          element: 'fire',
          actorId: input.applicator.actorId,
          ownerId,
          ownerActorLevel: input.applicator.actorLevel,
          actionId: input.actionId,
          appliedSeq: appSeq,
          startFrame: input.frame,
          endFrame: input.frame + dur,
          lastSettledFrame: input.frame,
          baseB: bFire,
          incSumSnapshot: dotMod.incSum,
          dpsSnapshot: dps,
          ownerPersonalPiercePctPts: cloneVec6(input.applicator.personalPiercePctPts),
          ownerActiveSunders: { ...input.applicator.activeSunders },
          sourceIds: dotMod.sourceIds,
        },
      });
      if (up.replacedStack && targetDef.currentLife > 0) {
        const settled = settleDotStackListUpToFrameV3(
          [up.replacedStack],
          input.frame,
          targetDef,
          targetState,
          input.seqCounter,
          true
        );
        if (settled.events.length > 0) {
          partialDotSettlements.push(settled);
          events.push(...settled.events);
        }
      }
      if (up.applied) {
        appliedAilments.push('fire');
        events.push(
          createCombatEventV3(input.seqCounter, {
            frame: input.frame,
            root: input.parentHitEvent.root,
            parent: input.parentHitEvent.seq,
            depth: input.parentHitEvent.depth + 1,
            actor: input.applicator.actorId,
            owner: ownerId,
            target: targetDef.targetId,
            action: input.actionId,
            kind: 'ailment_apply',
            tags: ['ignite', 'fire', 'dot'],
            sourceIds: dotMod.sourceIds,
            flags: [`dps:${dps.toFixed(4)}`, `dur:${dur}`],
          })
        );
      } else {
        rejectedWeakerDots.push('ignite');
      }
    }
  }

  // 3. Cold -> Chill / Freeze / Boss Stagger (skipped when target has `cannotBeFrozen`, e.g. U20 乌鸦之霜)
  const bCold = input.ailmentBase[ELEMENT_INDEX_V3.cold];
  if (bCold > 0 && !targetState.cannotBeFrozen) {
    const chance = 1.0 * proc;
    if (chance > 0 && drawRoll('cold') < chance) {
      appliedAilments.push('cold');
      const addedChill =
        (CHILL_BASE_GAIN_V3 + Math.max(0, input.extraChillFlat ?? 0)) *
        Math.max(0, 1 + chillGainInc);
      targetState.chillAmount = Math.min(100, targetState.chillAmount + addedChill);
      targetState.lastChillAddedFrame = input.frame;
      targetState.lastChillDecayFrame = null;

      events.push(
        createCombatEventV3(input.seqCounter, {
          frame: input.frame,
          root: input.parentHitEvent.root,
          parent: input.parentHitEvent.seq,
          depth: input.parentHitEvent.depth + 1,
          actor: input.applicator.actorId,
          owner: ownerId,
          target: targetDef.targetId,
          action: input.actionId,
          kind: 'ailment_apply',
          tags: ['chill', 'cold'],
          sourceIds: [],
          flags: [`chill:${targetState.chillAmount.toFixed(2)}`],
        })
      );

      const currentlyControlled =
        input.frame < targetState.frozenUntilFrame || input.frame < targetState.staggerUntilFrame;
      const currentlyProtected = input.frame < targetState.freezeProtectionUntilFrame;

      if (targetState.chillAmount >= FREEZE_THRESHOLD_CHILL_V3 - 1e-9 && !currentlyControlled && !currentlyProtected) {
        targetState.chillAmount = 0;
        if (targetState.isBoss) {
          freezeOrStaggerTriggered = 'stagger';
          targetState.staggerUntilFrame = input.frame + FREEZE_DURATION_FRAMES_V3;
          targetState.bossPendingActionPenaltyFrames = Math.max(
            targetState.bossPendingActionPenaltyFrames,
            BOSS_STAGGER_ACTION_PENALTY_FRAMES_V3
          );
          targetState.freezeProtectionUntilFrame =
            targetState.staggerUntilFrame + FREEZE_PROTECTION_BOSS_FRAMES_V3;
          events.push(
            createCombatEventV3(input.seqCounter, {
              frame: input.frame,
              root: input.parentHitEvent.root,
              parent: input.parentHitEvent.seq,
              depth: input.parentHitEvent.depth + 1,
              actor: input.applicator.actorId,
              owner: ownerId,
              target: targetDef.targetId,
              action: input.actionId,
              kind: 'cc_apply',
              tags: ['stagger', 'cold', 'boss_cc'],
              sourceIds: [],
              flags: ['dur:25', 'next_action_penalty:4', 'prot_after:100'],
            })
          );
        } else {
          freezeOrStaggerTriggered = 'freeze';
          targetState.frozenUntilFrame = input.frame + FREEZE_DURATION_FRAMES_V3;
          targetState.freezeProtectionUntilFrame =
            targetState.frozenUntilFrame + FREEZE_PROTECTION_NORMAL_FRAMES_V3;
          events.push(
            createCombatEventV3(input.seqCounter, {
              frame: input.frame,
              root: input.parentHitEvent.root,
              parent: input.parentHitEvent.seq,
              depth: input.parentHitEvent.depth + 1,
              actor: input.applicator.actorId,
              owner: ownerId,
              target: targetDef.targetId,
              action: input.actionId,
              kind: 'cc_apply',
              tags: ['freeze', 'cold'],
              sourceIds: [],
              flags: ['dur:25', 'prot_after:50'],
            })
          );
        }
      }
    }
  }

  // 4. Lightning -> Shock & Discharge ("满后下一次消耗4放电.6B，ICD25F；冷却未好则停满，下次合规命中再检")
  const bLight = input.ailmentBase[ELEMENT_INDEX_V3.light];
  if (bLight > 0 && targetDef.currentLife > 0) {
    const chance = 1.0 * proc;
    if (chance > 0 && drawRoll('light') < chance) {
      appliedAilments.push('light');
      const dur = Math.max(
        1,
        Math.ceil(SHOCK_BASE_DURATION_FRAMES_V3 * Math.max(0, 1 + shockDurInc) - 1e-12)
      );
      const list = (targetState.shockStacksByOwner[ownerId] =
        (targetState.shockStacksByOwner[ownerId] ?? []).filter(s => input.frame < s.endFrame));

      if (list.length >= SHOCK_MAX_STACKS_V3) {
        const dischargeReady = targetState.nextDischargeReadyByOwner[ownerId] ?? 0;
        if (input.frame >= dischargeReady) {
          // Consume all 4 shock stacks and discharge 0.6B Lightning reaction!
          targetState.shockStacksByOwner[ownerId] = [];
          targetState.nextDischargeReadyByOwner[ownerId] =
            input.frame + SHOCK_DISCHARGE_ICD_FRAMES_V3;
          shockDischarged = true;

          const reactBase = zeroVec6();
          reactBase[ELEMENT_INDEX_V3.light] = SHOCK_DISCHARGE_COEFF_V3 * bLight;
          const entries = executeReactionInstanceOnTargetsV3({
            frame: input.frame,
            seqCounter: input.seqCounter,
            parentEvent: {
              root: input.parentHitEvent.root,
              parent: input.parentHitEvent.seq,
              depth: input.parentHitEvent.depth,
            },
            reactionKind: 'shock_discharge',
            baseByElem: reactBase,
            applicator: input.applicator,
            candidates: [input.primaryTarget],
            maxRadius: 0,
            maxTargets: 1,
          });
          reactions.push(...entries);
          events.push(...entries.map(e => e.event));
        } else {
          // On ICD -> stay full at 4 stacks, refresh oldest stack
          list.sort((a, b) => a.endFrame - b.endFrame);
          list[0] = {
            appliedSeq: input.seqCounter.nextSeq,
            startFrame: input.frame,
            endFrame: input.frame + dur,
            ownerId,
            actorId: input.applicator.actorId,
          };
        }
      } else {
        list.push({
          appliedSeq: input.seqCounter.nextSeq,
          startFrame: input.frame,
          endFrame: input.frame + dur,
          ownerId,
          actorId: input.applicator.actorId,
        });
        events.push(
          createCombatEventV3(input.seqCounter, {
            frame: input.frame,
            root: input.parentHitEvent.root,
            parent: input.parentHitEvent.seq,
            depth: input.parentHitEvent.depth + 1,
            actor: input.applicator.actorId,
            owner: ownerId,
            target: targetDef.targetId,
            action: input.actionId,
            kind: 'ailment_apply',
            tags: ['shock', 'light'],
            sourceIds: [],
            flags: [`stacks:${list.length}`],
          })
        );
      }
    }
  }

  // 5. Poison -> Poison DoT & Corrosion (roll already evaluated above)
  if (bPoison > 0 && poisonRollPassed && targetDef.currentLife > 0) {
    const dotMod = collectMatchingDotIncV3('poison', 'poison', input.applicator);
    const dur = Math.max(
      1,
      Math.ceil(POISON_BASE_DURATION_FRAMES_V3 * Math.max(0, 1 + dotMod.durationIncRatio) - 1e-12)
    );
    const dps = POISON_BASE_COEFF_PER_SEC_V3 * bPoison * Math.max(0, 1 + dotMod.incSum) * dotMod.moreMult;
    const bKey = `${ownerId}::poison`;
    const bucket = (targetState.dotStacksBySource[bKey] = targetState.dotStacksBySource[bKey] ?? []);
    const appSeq = input.seqCounter.nextSeq;
    const up = upsertDotStackV3({
      stacks: bucket,
      maxStacks: POISON_MAX_STACKS_V3,
      currentFrame: input.frame,
      newStack: {
        stackId: `${bKey}#${appSeq}`,
        kind: 'poison',
        element: 'poison',
        actorId: input.applicator.actorId,
        ownerId,
        ownerActorLevel: input.applicator.actorLevel,
        actionId: input.actionId,
        appliedSeq: appSeq,
        startFrame: input.frame,
        endFrame: input.frame + dur,
        lastSettledFrame: input.frame,
        baseB: bPoison,
        incSumSnapshot: dotMod.incSum,
        dpsSnapshot: dps,
        ownerPersonalPiercePctPts: cloneVec6(input.applicator.personalPiercePctPts),
        ownerActiveSunders: { ...input.applicator.activeSunders },
        sourceIds: dotMod.sourceIds,
      },
    });
    if (up.replacedStack && targetDef.currentLife > 0) {
      const settled = settleDotStackListUpToFrameV3(
        [up.replacedStack],
        input.frame,
        targetDef,
        targetState,
        input.seqCounter,
        true
      );
      if (settled.events.length > 0) {
        partialDotSettlements.push(settled);
        events.push(...settled.events);
      }
    }
    if (up.applied) {
      appliedAilments.push('poison');
      events.push(
        createCombatEventV3(input.seqCounter, {
          frame: input.frame,
          root: input.parentHitEvent.root,
          parent: input.parentHitEvent.seq,
          depth: input.parentHitEvent.depth + 1,
          actor: input.applicator.actorId,
          owner: ownerId,
          target: targetDef.targetId,
          action: input.actionId,
          kind: 'ailment_apply',
          tags: ['poison', 'dot', 'corrosion'],
          sourceIds: dotMod.sourceIds,
          flags: [`dps:${dps.toFixed(4)}`, `stacks:${bucket.length}`],
        })
      );
    } else {
      rejectedWeakerDots.push('poison');
    }
  }

  // 6. Magic -> Arcane Mark & 4-Stack Detonation ("印记100F，4层清空引爆.8B，ICD20F；冷却未好则停满，下次合规命中再检")
  const bMagic = input.ailmentBase[ELEMENT_INDEX_V3.magic];
  if (bMagic > 0 && targetDef.currentLife > 0) {
    const chance = 1.0 * proc;
    if (chance > 0 && drawRoll('magic') < chance) {
      appliedAilments.push('magic');
      const dur = Math.max(
        1,
        Math.ceil(ARCANE_MARK_BASE_DURATION_FRAMES_V3 * Math.max(0, 1 + markDurInc) - 1e-12)
      );
      const list = (targetState.arcaneMarksByOwner[ownerId] =
        (targetState.arcaneMarksByOwner[ownerId] ?? []).filter(s => input.frame < s.endFrame));

      if (list.length < ARCANE_MARK_MAX_STACKS_V3) {
        list.push({
          appliedSeq: input.seqCounter.nextSeq,
          startFrame: input.frame,
          endFrame: input.frame + dur,
          ownerId,
          actorId: input.applicator.actorId,
        });
      } else {
        list.sort((a, b) => a.endFrame - b.endFrame);
        list[0] = {
          appliedSeq: input.seqCounter.nextSeq,
          startFrame: input.frame,
          endFrame: input.frame + dur,
          ownerId,
          actorId: input.applicator.actorId,
        };
      }

      if (list.length >= ARCANE_MARK_MAX_STACKS_V3) {
        const detReady = targetState.nextMarkDetonateReadyByOwner[ownerId] ?? 0;
        if (input.frame >= detReady) {
          targetState.arcaneMarksByOwner[ownerId] = [];
          targetState.nextMarkDetonateReadyByOwner[ownerId] =
            input.frame + ARCANE_MARK_DETONATE_ICD_FRAMES_V3;
          arcaneMarkDetonated = true;

          const reactBase = zeroVec6();
          reactBase[ELEMENT_INDEX_V3.magic] = ARCANE_MARK_DETONATE_COEFF_V3 * bMagic;
          const entries = executeReactionInstanceOnTargetsV3({
            frame: input.frame,
            seqCounter: input.seqCounter,
            parentEvent: {
              root: input.parentHitEvent.root,
              parent: input.parentHitEvent.seq,
              depth: input.parentHitEvent.depth,
            },
            reactionKind: 'arcane_mark_detonate',
            baseByElem: reactBase,
            applicator: input.applicator,
            candidates: [input.primaryTarget],
            maxRadius: 0,
            maxTargets: 1,
          });
          reactions.push(...entries);
          events.push(...entries.map(e => e.event));
        }
      }

      if (!arcaneMarkDetonated) {
        events.push(
          createCombatEventV3(input.seqCounter, {
            frame: input.frame,
            root: input.parentHitEvent.root,
            parent: input.parentHitEvent.seq,
            depth: input.parentHitEvent.depth + 1,
            actor: input.applicator.actorId,
            owner: ownerId,
            target: targetDef.targetId,
            action: input.actionId,
            kind: 'ailment_apply',
            tags: ['arcane_mark', 'magic'],
            sourceIds: [],
            flags: [`stacks:${list.length}`],
          })
        );
      }
    }
  }

  // 7. Knockback ("击退普通退1格，首领改下次动作+2F，50F内不叠")
  if (knockbackGranted && input.isDirectHit && input.isEffectiveHit && targetDef.currentLife > 0) {
    if (targetState.isBoss) {
      if (input.frame >= targetState.bossKnockbackReadyFrame) {
        targetState.bossKnockbackReadyFrame = input.frame + BOSS_KNOCKBACK_ICD_FRAMES_V3;
        targetState.bossPendingActionPenaltyFrames += BOSS_KNOCKBACK_PENALTY_FRAMES_V3;
        knockbackResult = 'boss_action_delay_2f';
        events.push(
          createCombatEventV3(input.seqCounter, {
            frame: input.frame,
            root: input.parentHitEvent.root,
            parent: input.parentHitEvent.seq,
            depth: input.parentHitEvent.depth + 1,
            actor: input.applicator.actorId,
            owner: ownerId,
            target: targetDef.targetId,
            action: input.actionId,
            kind: 'knockback',
            tags: ['knockback', 'boss_cc'],
            sourceIds: [],
            flags: ['boss_next_action_penalty:2', 'icd:50'],
          })
        );
      } else {
        knockbackResult = 'boss_icd_blocked';
      }
    } else {
      knockbackResult = 'pushed_1_grid';
      events.push(
        createCombatEventV3(input.seqCounter, {
          frame: input.frame,
          root: input.parentHitEvent.root,
          parent: input.parentHitEvent.seq,
          depth: input.parentHitEvent.depth + 1,
          actor: input.applicator.actorId,
          owner: ownerId,
          target: targetDef.targetId,
          action: input.actionId,
          kind: 'knockback',
          tags: ['knockback'],
          sourceIds: [],
          flags: ['push_grids:1'],
        })
      );
    }
  }

  return {
    appliedAilments,
    rejectedWeakerDots,
    triggeredAdvancedReaction,
    reactions,
    partialDotSettlements,
    arcaneMarkDetonated,
    shockDischarged,
    freezeOrStaggerTriggered,
    knockbackResult,
    events,
  };
}

export interface DotTickSettlementSummaryV3 {
  totalEffectiveDealt: number;
  wardAbsorbed: number;
  lifeDealt: number;
  overkill: number;
  byElementEffective: Vec6;
  byOwnerAndKind: Array<{
    ownerId: string;
    actorId: string;
    actionId: string;
    kind: DotAilmentKindV3;
    element: ElementV3;
    dtFrames: number;
    effectiveDamage: number;
    lifeDealt: number;
    wardAbsorbed: number;
  }>;
  targetKilled: boolean;
  events: CombatEventV3[];
}

function settleDotStackListUpToFrameV3(
  stacks: ActiveDotStackV3[],
  currentFrame: number,
  targetDef: TargetDefenseProfileV3,
  targetState: TargetAilmentStateV3,
  seqCounter: EventSequenceCounterV3,
  forcePartialCleanse = false
): DotTickSettlementSummaryV3 {
  const byElementEffective = zeroVec6();
  const byOwnerAndKind: DotTickSettlementSummaryV3['byOwnerAndKind'] = [];
  const events: CombatEventV3[] = [];
  let totalEffectiveDealt = 0;
  let totalWardAbsorbed = 0;
  let totalLifeDealt = 0;
  let totalOverkill = 0;
  let targetKilled = false;

  // Deterministic order by (appliedSeq ascending, stackId code-point)
  const ordered = [...stacks].sort((a, b) =>
    a.appliedSeq !== b.appliedSeq
      ? a.appliedSeq - b.appliedSeq
      : compareCodePointsV3(a.stackId, b.stackId)
  );

  for (const st of ordered) {
    if (targetDef.currentLife <= 0) break;
    const capFrame = Math.min(currentFrame, st.endFrame);
    if (capFrame <= st.lastSettledFrame) continue;

    const elapsed = capFrame - st.lastSettledFrame;
    const isExpiring = currentFrame >= st.endFrame;
    const dueRegularTicks = Math.floor(elapsed / DOT_TICK_INTERVAL_FRAMES_V3);
    const shouldSettle =
      forcePartialCleanse || isExpiring || dueRegularTicks >= 1;
    if (!shouldSettle) continue;

    const dtFrames =
      forcePartialCleanse || isExpiring
        ? elapsed
        : dueRegularTicks * DOT_TICK_INTERVAL_FRAMES_V3;
    if (dtFrames <= 0) continue;

    const elemIdx = ELEMENT_INDEX_V3[st.element];
    const preMit = zeroVec6();
    preMit[elemIdx] = st.dpsSnapshot * (dtFrames / V3_FRAMES_PER_SECOND);

    const rawVec = zeroVec6();
    rawVec[elemIdx] = st.baseB * (dtFrames / V3_FRAMES_PER_SECOND);

    const mods = inspectTargetAilmentModifiersV3(targetState, currentFrame);
    const defWithStates: TargetDefenseProfileV3 = {
      ...targetDef,
      vulnerabilityRatio: (targetDef.vulnerabilityRatio ?? 0) + mods.shockVulnerabilityRatio,
      poisonCorrosionStacks: (targetDef.poisonCorrosionStacks ?? 0) + mods.poisonCorrosionStacks,
    };

    const resStep = resolveTargetResistanceStep6V3(
      preMit,
      defWithStates,
      st.ownerPersonalPiercePctPts,
      st.ownerActiveSunders,
      st.ownerActorLevel ?? targetDef.level
    );

    const effVec = resStep.postMitigation;
    const effDmg = effVec[elemIdx];
    const curWard = Math.max(0, targetDef.currentWard ?? 0);
    const curLife = Math.max(0, targetDef.currentLife);
    const actual = Math.min(curWard + curLife, effDmg);
    const wardAbs = Math.min(curWard, effDmg);
    const lifeDmg = Math.max(0, actual - wardAbs);
    const overkill = Math.max(0, effDmg - actual);

    targetDef.currentWard = curWard - wardAbs;
    targetDef.currentLife = Math.max(0, curLife - lifeDmg);
    st.lastSettledFrame += dtFrames;

    totalEffectiveDealt += actual;
    totalWardAbsorbed += wardAbs;
    totalLifeDealt += lifeDmg;
    totalOverkill += overkill;
    byElementEffective[elemIdx] += actual;

    byOwnerAndKind.push({
      ownerId: st.ownerId,
      actorId: st.actorId,
      actionId: st.actionId,
      kind: st.kind,
      element: st.element,
      dtFrames,
      effectiveDamage: actual,
      lifeDealt: lifeDmg,
      wardAbsorbed: wardAbs,
    });

    const killedNow = curLife > 0 && targetDef.currentLife <= 0;
    if (killedNow) targetKilled = true;

    const flags = [`ailment:${st.kind}`, `dt:${dtFrames}F`];
    if (dtFrames % DOT_TICK_INTERVAL_FRAMES_V3 !== 0) flags.push('partial_tail_settlement');
    if (killedNow) flags.push('lethal');

    events.push(
      createCombatEventV3(seqCounter, {
        frame: currentFrame,
        actor: st.actorId,
        owner: st.ownerId,
        target: targetDef.targetId,
        action: st.actionId,
        kind: 'dot_tick',
        tags: [st.kind, st.element, 'dot'],
        sourceIds: st.sourceIds,
        raw: rawVec,
        converted: rawVec,
        effective: cloneVec6(effVec),
        flags,
      })
    );
  }

  return {
    totalEffectiveDealt,
    wardAbsorbed: totalWardAbsorbed,
    lifeDealt: totalLifeDealt,
    overkill: totalOverkill,
    byElementEffective,
    byOwnerAndKind,
    targetKilled,
    events,
  };
}

/**
 * Phase 0: Settle all due 5F DoT ticks & expiring tail intervals on a target (`COMBAT.md §1 & D12`).
 */
export function settleTargetPhase0DotsV3(
  currentFrame: number,
  targetDef: TargetDefenseProfileV3,
  targetState: TargetAilmentStateV3,
  seqCounter: EventSequenceCounterV3
): DotTickSettlementSummaryV3 {
  const allStacks: ActiveDotStackV3[] = [];
  const keys = Object.keys(targetState.dotStacksBySource).sort(compareCodePointsV3);
  for (const k of keys) {
    allStacks.push(...targetState.dotStacksBySource[k]);
  }

  const summary = settleDotStackListUpToFrameV3(
    allStacks,
    currentFrame,
    targetDef,
    targetState,
    seqCounter,
    false
  );

  // Remove stacks whose half-open interval [startFrame, endFrame) has ended (`currentFrame >= endFrame`)
  for (const k of keys) {
    const remaining: ActiveDotStackV3[] = [];
    for (const st of targetState.dotStacksBySource[k]) {
      if (currentFrame >= st.endFrame) {
        summary.events.push(
          createCombatEventV3(seqCounter, {
            frame: currentFrame,
            actor: st.actorId,
            owner: st.ownerId,
            target: targetDef.targetId,
            action: st.actionId,
            kind: 'ailment_expire',
            tags: [st.kind, st.element, 'dot'],
            sourceIds: st.sourceIds,
            flags: [`expired_at:${currentFrame}`],
          })
        );
      } else {
        remaining.push(st);
      }
    }
    targetState.dotStacksBySource[k] = remaining;
  }

  return summary;
}

/**
 * Cleanses active DoTs on a target mid-interval, settling exact alive elapsed frames up to `cleanseFrame` (`D12: 中途第12F清除只结10.56`).
 */
export function cleanseTargetDotsV3(
  cleanseFrame: number,
  targetDef: TargetDefenseProfileV3,
  targetState: TargetAilmentStateV3,
  seqCounter: EventSequenceCounterV3,
  filterKinds?: readonly DotAilmentKindV3[]
): DotTickSettlementSummaryV3 {
  const kindSet = filterKinds ? new Set(filterKinds) : null;
  const toCleanse: ActiveDotStackV3[] = [];
  const keys = Object.keys(targetState.dotStacksBySource).sort(compareCodePointsV3);

  for (const k of keys) {
    for (const st of targetState.dotStacksBySource[k]) {
      if (cleanseFrame < st.endFrame && (!kindSet || kindSet.has(st.kind))) {
        toCleanse.push(st);
      }
    }
  }

  const summary = settleDotStackListUpToFrameV3(
    toCleanse,
    cleanseFrame,
    targetDef,
    targetState,
    seqCounter,
    true
  );

  const cleansedIds = new Set(toCleanse.map(s => s.stackId));
  for (const k of keys) {
    targetState.dotStacksBySource[k] = targetState.dotStacksBySource[k].filter(
      s => !cleansedIds.has(s.stackId)
    );
  }

  return summary;
}

/**
 * Phase 1: Prune expired Shock/ArcaneMark stacks and decay Chill (`50F无新增每25F减25`).
 */
export function tickTargetPhase1AilmentDecayV3(
  currentFrame: number,
  targetState: TargetAilmentStateV3
): void {
  for (const ownerId of Object.keys(targetState.shockStacksByOwner)) {
    targetState.shockStacksByOwner[ownerId] = targetState.shockStacksByOwner[ownerId].filter(
      s => currentFrame < s.endFrame
    );
  }
  for (const ownerId of Object.keys(targetState.arcaneMarksByOwner)) {
    targetState.arcaneMarksByOwner[ownerId] = targetState.arcaneMarksByOwner[ownerId].filter(
      s => currentFrame < s.endFrame
    );
  }

  if (targetState.chillAmount > 0 && targetState.lastChillAddedFrame !== null) {
    const idleFrames = currentFrame - targetState.lastChillAddedFrame;
    if (idleFrames >= CHILL_IDLE_DECAY_DELAY_FRAMES_V3) {
      const refFrame =
        targetState.lastChillDecayFrame !== null
          ? targetState.lastChillDecayFrame
          : targetState.lastChillAddedFrame + CHILL_IDLE_DECAY_DELAY_FRAMES_V3 - CHILL_DECAY_STEP_FRAMES_V3;
      if (currentFrame - refFrame >= CHILL_DECAY_STEP_FRAMES_V3) {
        const steps = Math.floor((currentFrame - refFrame) / CHILL_DECAY_STEP_FRAMES_V3);
        targetState.chillAmount = Math.max(
          0,
          targetState.chillAmount - steps * CHILL_DECAY_AMOUNT_V3
        );
        targetState.lastChillDecayFrame = refFrame + steps * CHILL_DECAY_STEP_FRAMES_V3;
      }
    }
  }
}

/**
 * S3 2BL (`扩散`): When target has `>= 3` active poison stacks, `2B-P` copies the strongest
 * non-copied poison stack to up to `2` adjacent alive enemies with half remaining duration and `cannotSpreadAgain = true`.
 */
export function spreadStrongestPoisonStackV3(params: {
  frame: number;
  seqCounter: EventSequenceCounterV3;
  parentEvent: { root: number; seq: number; depth: number };
  ownerId: string;
  actionId: string;
  sourceState: TargetAilmentStateV3;
  adjacentTargets: ReadonlyArray<{
    defense: TargetDefenseProfileV3;
    ailmentState: TargetAilmentStateV3;
    distanceFromPrimary: number;
  }>;
  maxRadiusGrids?: number;
  maxTargets?: number;
  minRequiredStacks?: number;
}): {
  copiedToTargetIds: string[];
  partialDotSettlements: DotTickSettlementSummaryV3[];
  events: CombatEventV3[];
} {
  const copiedToTargetIds: string[] = [];
  const partialDotSettlements: DotTickSettlementSummaryV3[] = [];
  const events: CombatEventV3[] = [];

  const totalPoisonOnSource = inspectTargetAilmentModifiersV3(
    params.sourceState,
    params.frame
  ).poisonStacksTotal;
  if (totalPoisonOnSource < (params.minRequiredStacks ?? 3)) {
    return { copiedToTargetIds, partialDotSettlements, events };
  }

  // Select strongest active poison stack that is NOT already a secondary spread copy ("禁二次传染")
  let strongest: ActiveDotStackV3 | null = null;
  for (const stacks of Object.values(params.sourceState.dotStacksBySource)) {
    for (const st of stacks) {
      if (
        st.kind !== 'poison' ||
        params.frame < st.startFrame ||
        params.frame >= st.endFrame ||
        st.cannotSpreadAgain
      ) {
        continue;
      }
      if (
        !strongest ||
        st.dpsSnapshot > strongest.dpsSnapshot + 1e-12 ||
        (Math.abs(st.dpsSnapshot - strongest.dpsSnapshot) <= 1e-12 &&
          st.endFrame - params.frame > strongest.endFrame - params.frame)
      ) {
        strongest = st;
      }
    }
  }

  if (!strongest) {
    return { copiedToTargetIds, partialDotSettlements, events };
  }

  const remHalfFrames = Math.max(1, Math.floor((strongest.endFrame - params.frame) * 0.5));
  const maxRad = params.maxRadiusGrids ?? 3;
  const maxT = params.maxTargets ?? 2;

  const sortedAdj = [...params.adjacentTargets]
    .filter(c => c.defense.currentLife > 0 && c.distanceFromPrimary <= maxRad + 1e-9)
    .sort((a, b) => {
      if (Math.abs(a.distanceFromPrimary - b.distanceFromPrimary) > 1e-9) {
        return a.distanceFromPrimary - b.distanceFromPrimary;
      }
      return compareCodePointsV3(a.defense.targetId, b.defense.targetId);
    })
    .slice(0, maxT);

  for (const cand of sortedAdj) {
    // Check poison immunity on adjacent target first
    const probeVec = zeroVec6();
    probeVec[ELEMENT_INDEX_V3.poison] = 100;
    const resCheck = resolveTargetResistanceStep6V3(
      probeVec,
      cand.defense,
      strongest.ownerPersonalPiercePctPts,
      strongest.ownerActiveSunders,
      strongest.ownerActorLevel
    );
    if (resCheck.isImmune[ELEMENT_INDEX_V3.poison] && !resCheck.sunderTriggered[ELEMENT_INDEX_V3.poison]) {
      continue;
    }

    const bucketKey = `${strongest.ownerId}::poison`;
    const bucket = cand.ailmentState.dotStacksBySource[bucketKey] ?? [];
    cand.ailmentState.dotStacksBySource[bucketKey] = bucket;

    const appEv = createCombatEventV3(params.seqCounter, {
      frame: params.frame,
      root: params.parentEvent.root,
      parent: params.parentEvent.seq,
      depth: params.parentEvent.depth + 1,
      actor: strongest.actorId,
      owner: strongest.ownerId,
      target: cand.defense.targetId,
      action: params.actionId,
      kind: 'ailment_apply',
      tags: ['poison', 'dot', 'plague_spread_copy'],
      sourceIds: strongest.sourceIds,
      flags: [`duration:${remHalfFrames}F`, 'cannot_spread_again'],
    });

    const copyStack: ActiveDotStackV3 = {
      stackId: `dot_spread:poison#${appEv.seq}`,
      kind: 'poison',
      element: 'poison',
      actorId: strongest.actorId,
      ownerId: strongest.ownerId,
      ownerActorLevel: strongest.ownerActorLevel,
      actionId: params.actionId,
      appliedSeq: appEv.seq,
      startFrame: params.frame,
      endFrame: params.frame + remHalfFrames,
      lastSettledFrame: params.frame,
      baseB: strongest.baseB,
      incSumSnapshot: strongest.incSumSnapshot,
      dpsSnapshot: strongest.dpsSnapshot,
      ownerPersonalPiercePctPts: cloneVec6(strongest.ownerPersonalPiercePctPts),
      ownerActiveSunders: { ...strongest.ownerActiveSunders },
      sourceIds: [...strongest.sourceIds],
      cannotSpreadAgain: true,
    };

    const up = upsertDotStackV3({
      stacks: bucket,
      maxStacks: POISON_MAX_STACKS_V3,
      newStack: copyStack,
      currentFrame: params.frame,
    });
    if (up.applied) {
      if (up.replacedStack) {
        const tail = settleDotStackListUpToFrameV3(
          [up.replacedStack],
          params.frame,
          cand.defense,
          cand.ailmentState,
          params.seqCounter,
          true
        );
        if (tail.events.length > 0) {
          partialDotSettlements.push(tail);
          events.push(...tail.events);
        }
      }
      copiedToTargetIds.push(cand.defense.targetId);
      events.push(appEv);
    }
  }

  return { copiedToTargetIds, partialDotSettlements, events };
}

/**
 * S3 PAIRS.md Standalone Ailment Grant (`按X施毒/流血只建一层不附直伤。纯状态授予同样先判该色免疫`):
 * Checks target Step-6 immunity for that element first; if not immune, applies 1 stack of Poison/Bleed
 * (with `baseB` and ZERO direct hit damage), `+chillAmount` (with freeze/boss stagger check), or `+1` Shock stack.
 */
export function applyStandaloneAilmentGrantV3(params: {
  frame: number;
  seqCounter: EventSequenceCounterV3;
  parentEvent: { root: number; seq: number; depth: number };
  actionId: string;
  grantKind: 'poison' | 'bleed' | 'chill' | 'shock';
  baseBOrAmount: number;
  applicator: AilmentApplicatorStatsV3;
  targetDef: TargetDefenseProfileV3;
  targetState: TargetAilmentStateV3;
}): {
  applied: boolean;
  blockedByImmunity: boolean;
  partialDotSettlements: DotTickSettlementSummaryV3[];
  events: CombatEventV3[];
} {
  const partialDotSettlements: DotTickSettlementSummaryV3[] = [];
  const events: CombatEventV3[] = [];
  if (params.targetDef.currentLife <= 0 || params.baseBOrAmount <= 0) {
    return { applied: false, blockedByImmunity: false, partialDotSettlements, events };
  }

  const elem: ElementV3 =
    params.grantKind === 'poison'
      ? 'poison'
      : params.grantKind === 'bleed'
        ? 'phys'
        : params.grantKind === 'chill'
          ? 'cold'
          : 'light';
  const elemIdx = ELEMENT_INDEX_V3[elem];
  const probeVec = zeroVec6();
  probeVec[elemIdx] = 100;
  const resStep = resolveTargetResistanceStep6V3(
    probeVec,
    params.targetDef,
    params.applicator.personalPiercePctPts,
    params.applicator.activeSunders,
    params.applicator.actorLevel
  );
  if (resStep.isImmune[elemIdx] && !resStep.sunderTriggered[elemIdx]) {
    return { applied: false, blockedByImmunity: true, partialDotSettlements, events };
  }

  if (params.grantKind === 'poison' || params.grantKind === 'bleed') {
    const dotKind: DotAilmentKindV3 = params.grantKind;
    const dotStats = collectMatchingDotIncV3(dotKind, elem, params.applicator);
    const coeff = dotKind === 'poison' ? POISON_BASE_COEFF_PER_SEC_V3 : BLEED_BASE_COEFF_PER_SEC_V3;
    const baseDur =
      dotKind === 'poison' ? POISON_BASE_DURATION_FRAMES_V3 : BLEED_BASE_DURATION_FRAMES_V3;
    const maxStacks = dotKind === 'poison' ? POISON_MAX_STACKS_V3 : BLEED_MAX_STACKS_V3;
    const durFrames = Math.max(1, Math.ceil(baseDur * Math.max(0, 1 + dotStats.durationIncRatio) - 1e-12));
    const dps = coeff * params.baseBOrAmount * Math.max(0, 1 + dotStats.incSum);

    const bucketKey = `${params.applicator.ownerId}::${dotKind}`;
    const bucket = params.targetState.dotStacksBySource[bucketKey] ?? [];
    params.targetState.dotStacksBySource[bucketKey] = bucket;

    const appEv = createCombatEventV3(params.seqCounter, {
      frame: params.frame,
      root: params.parentEvent.root,
      parent: params.parentEvent.seq,
      depth: params.parentEvent.depth + 1,
      actor: params.applicator.actorId,
      owner: params.applicator.ownerId,
      target: params.targetDef.targetId,
      action: params.actionId,
      kind: 'ailment_apply',
      tags: [dotKind, elem, 'dot', 'standalone_grant_zero_direct'],
      sourceIds: dotStats.sourceIds,
      flags: [`baseB:${params.baseBOrAmount.toFixed(4)}`, `duration:${durFrames}F`],
    });

    const newStack: ActiveDotStackV3 = {
      stackId: `dot_grant:${dotKind}#${appEv.seq}`,
      kind: dotKind,
      element: elem,
      actorId: params.applicator.actorId,
      ownerId: params.applicator.ownerId,
      ownerActorLevel: params.applicator.actorLevel,
      actionId: params.actionId,
      appliedSeq: appEv.seq,
      startFrame: params.frame,
      endFrame: params.frame + durFrames,
      lastSettledFrame: params.frame,
      baseB: params.baseBOrAmount,
      incSumSnapshot: dotStats.incSum,
      dpsSnapshot: dps,
      ownerPersonalPiercePctPts: cloneVec6(params.applicator.personalPiercePctPts),
      ownerActiveSunders: { ...params.applicator.activeSunders },
      sourceIds: dotStats.sourceIds,
    };

    const up = upsertDotStackV3({
      stacks: bucket,
      maxStacks,
      newStack,
      currentFrame: params.frame,
    });
    if (!up.applied) {
      return { applied: false, blockedByImmunity: false, partialDotSettlements, events };
    }
    if (up.replacedStack) {
      const tail = settleDotStackListUpToFrameV3(
        [up.replacedStack],
        params.frame,
        params.targetDef,
        params.targetState,
        params.seqCounter,
        true
      );
      if (tail.events.length > 0) {
        partialDotSettlements.push(tail);
        events.push(...tail.events);
      }
    }
    events.push(appEv);
    return { applied: true, blockedByImmunity: false, partialDotSettlements, events };
  }

  if (params.grantKind === 'chill') {
    if (params.targetState.cannotBeFrozen) {
      return { applied: false, blockedByImmunity: true, partialDotSettlements, events };
    }
    let chillGainInc = 0;
    const seenChillEff = new Set<string>();
    for (const eff of params.applicator.effects) {
      if (seenChillEff.has(eff.id)) continue;
      if (eff.condition.kind !== 'always') continue;
      if (eff.key === 'chill_gain') {
        seenChillEff.add(eff.id);
        chillGainInc += eff.normalizedValue;
      }
    }
    const scaledChill = params.baseBOrAmount * Math.max(0, 1 + chillGainInc);
    const mods = inspectTargetAilmentModifiersV3(params.targetState, params.frame);
    if (mods.isFrozen || mods.isStaggered || mods.isFreezeProtected) {
      // Protected from re-freezing, still adds chill capped below 100 while protected
      params.targetState.chillAmount = Math.min(99, params.targetState.chillAmount + scaledChill);
      params.targetState.lastChillAddedFrame = params.frame;
      params.targetState.lastChillDecayFrame = null;
    } else {
      params.targetState.chillAmount = Math.min(
        FREEZE_THRESHOLD_CHILL_V3,
        params.targetState.chillAmount + scaledChill
      );
      params.targetState.lastChillAddedFrame = params.frame;
      params.targetState.lastChillDecayFrame = null;
      if (params.targetState.chillAmount >= FREEZE_THRESHOLD_CHILL_V3) {
        params.targetState.chillAmount = 0;
        if (params.targetState.isBoss || params.targetDef.isBoss) {
          params.targetState.staggerUntilFrame = params.frame + FREEZE_DURATION_FRAMES_V3;
          params.targetState.freezeProtectionUntilFrame =
            params.frame + FREEZE_DURATION_FRAMES_V3 + FREEZE_PROTECTION_BOSS_FRAMES_V3;
          params.targetState.bossPendingActionPenaltyFrames += BOSS_STAGGER_ACTION_PENALTY_FRAMES_V3;
        } else {
          params.targetState.frozenUntilFrame = params.frame + FREEZE_DURATION_FRAMES_V3;
          params.targetState.freezeProtectionUntilFrame =
            params.frame + FREEZE_DURATION_FRAMES_V3 + FREEZE_PROTECTION_NORMAL_FRAMES_V3;
        }
      }
    }
    events.push(
      createCombatEventV3(params.seqCounter, {
        frame: params.frame,
        root: params.parentEvent.root,
        parent: params.parentEvent.seq,
        depth: params.parentEvent.depth + 1,
        actor: params.applicator.actorId,
        owner: params.applicator.ownerId,
        target: params.targetDef.targetId,
        action: params.actionId,
        kind: 'ailment_apply',
        tags: ['chill', 'cold', 'standalone_grant'],
        sourceIds: [],
        flags: [`chill_add:${scaledChill}`],
      })
    );
    return { applied: true, blockedByImmunity: false, partialDotSettlements, events };
  }

  // Shock +1 stack (scales with applicator's shock_duration / ailment_duration)
  let shockDurInc = 0;
  const seenShockEff = new Set<string>();
  for (const eff of params.applicator.effects) {
    if (seenShockEff.has(eff.id)) continue;
    if (eff.condition.kind !== 'always') continue;
    if (eff.key === 'shock_duration' || eff.key === 'ailment_duration') {
      seenShockEff.add(eff.id);
      shockDurInc += eff.normalizedValue;
    }
  }
  const shockDurFrames = Math.max(
    1,
    Math.ceil(SHOCK_BASE_DURATION_FRAMES_V3 * Math.max(0, 1 + shockDurInc) - 1e-12)
  );
  const ownerBucket = params.targetState.shockStacksByOwner[params.applicator.ownerId] ?? [];
  const active = ownerBucket.filter(s => params.frame < s.endFrame);
  const appEv = createCombatEventV3(params.seqCounter, {
    frame: params.frame,
    root: params.parentEvent.root,
    parent: params.parentEvent.seq,
    depth: params.parentEvent.depth + 1,
    actor: params.applicator.actorId,
    owner: params.applicator.ownerId,
    target: params.targetDef.targetId,
    action: params.actionId,
    kind: 'ailment_apply',
    tags: ['shock', 'light', 'standalone_grant'],
    sourceIds: [],
    flags: ['shock_add:1', `dur:${shockDurFrames}`],
  });
  if (active.length >= SHOCK_MAX_STACKS_V3) {
    active.sort((a, b) => a.appliedSeq - b.appliedSeq);
    active.shift();
  }
  active.push({
    appliedSeq: appEv.seq,
    startFrame: params.frame,
    endFrame: params.frame + shockDurFrames,
    ownerId: params.applicator.ownerId,
    actorId: params.applicator.actorId,
  });
  params.targetState.shockStacksByOwner[params.applicator.ownerId] = active;
  events.push(appEv);
  return { applied: true, blockedByImmunity: false, partialDotSettlements, events };
}
