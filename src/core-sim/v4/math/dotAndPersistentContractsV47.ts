/**
 * PerpetualDusk V4.7 · M02 Shared DoT, Catalysis, Life-Payment & Persistent Pulse Contracts
 * (`src/core-sim/v4/math/dotAndPersistentContractsV47.ts`)
 * Pure zero-DOM mathematical & read-only prediction contracts shared across kernel handlers,
 * online tactical snapshots, and UI diagnostics (Spec §3.1, §3.2, §4.1–§4.6).
 */

import { ELEMENT_INDEX_V4, type ElementV4 } from '../contracts/index.js';
import { stepAilmentFiveFramesV4, type AilmentInstanceV4 } from './ailments.js';

export type TacticalPostureKeyV47 = 'speed' | 'balanced' | 'survival';

export type AilmentOriginCategoryV47 =
  | 'plague_primary'
  | 'plague_neighbor'
  | 'plague_transfer'
  | 'septic_pact_poison'
  | 'toxin_extract_poison'
  | 'bloodsworn_bleed'
  | 'external_or_other';

export interface PredictedAilmentAtHitV47 {
  readonly source: AilmentInstanceV4;
  readonly originCategory: AilmentOriginCategoryV47;
  readonly predictedRemainingFrames: number;
  readonly predictedTickProgress: number;
}

export interface PersistentScheduleLikeV47 {
  readonly endFrame: number;
  readonly nextTickFrame: number;
  readonly periodFrames: number;
  readonly fastPeriodPulsesRemaining?: number;
  readonly fastPeriodFrames?: number;
  readonly remainingCharges: number | null;
  readonly terminationReason: string | null;
}

export const V47_TRIAL_CANDIDATES = Object.freeze({
  plague2BL: Object.freeze({
    maxPrimaryStacksPerEnemy: 4,
    maxNeighborStacksPerEnemy: 3,
    maxCatalysisReadStacks: 4,
    minPredictedRemainingFrames: 35,
    minReadyStacksByPosture: Object.freeze({ speed: 2, balanced: 3, survival: 3 }),
    splashRadius: 5.5,
    splashMaxNeighbors: 2,
    splashTotalShareRatio: 0.55,
  }),
  boilingBlood4B: Object.freeze({
    maxPrimaryBleedStacks: 3,
    maxSepticPoisonStacks: 2,
    minPredictedBleedRemainingFrames: 40,
    minReadyBleedStacksByPosture: Object.freeze({ speed: 1, balanced: 2, survival: 2 }),
    safeFloorByBranchAndPosture: Object.freeze({
      L: Object.freeze({ speed: 0.36, balanced: 0.42, survival: 0.50 }),
      R: Object.freeze({ speed: 0.24, balanced: 0.28, survival: 0.28 }),
    }),
  }),
  deathContagionD06: Object.freeze({
    enabledByDefaultInM02: false,
    trialRadius: 5.5,
    trialMaxNeighbors: 2,
    trialMaxBudgetRatio: 0.25,
    maxTransferStacksPerNeighbor: 1,
  }),
});

export const V47_BALANCE_GUARDRAILS = Object.freeze({
  longFightFrames: 3000,
  shortFightFrames: 500,
  maxCrossBreakpointDropRatio: 0.03,
  maxInfiniteManaDropRatio: 0.03,
  expandedAuditSeedCount: 30,
  maxPredictableEmptyLifePayments: 0,
});

/**
 * Classifies an ailment instance by source category, strictly checking `plague_nb_`
 * BEFORE `plague_` so neighbor miasma never masquerades as primary seed poison (Spec §3.1).
 */
export function classifyAilmentOriginV47(ail: Pick<AilmentInstanceV4, 'instanceId' | 'element'>): AilmentOriginCategoryV47 {
  const id = ail.instanceId;
  if (id.startsWith('plague_nb_')) return 'plague_neighbor';
  if (id.startsWith('plague_transfer_')) return 'plague_transfer';
  if (id.startsWith('plague_')) return 'plague_primary';
  if (id.startsWith('septic_poison_')) return 'septic_pact_poison';
  if (id.startsWith('inh_2b_extract_')) return 'toxin_extract_poison';
  if (ail.element === 'phys' && id.startsWith('bleed_')) return 'bloodsworn_bleed';
  return 'external_or_other';
}

/**
 * Advances a read-only copy of an ailment from `decisionFrame` (after Phase 1/2 already stepped
 * on `decisionFrame`) through `hitFrame` (including Phase 1/2 natural DoT ticks on `hitFrame`
 * prior to Phase 3 hit resolution). Never mutates the live ailment (Spec §3.1).
 */
export function predictAilmentRemainingAtHitFrameV47(
  ail: AilmentInstanceV4,
  decisionFrame: number,
  hitFrame: number,
  fasterTickRatioTotal = 0,
): PredictedAilmentAtHitV47 | null {
  const originCategory = classifyAilmentOriginV47(ail);
  if (ail.remainingFrames <= 0) return null;
  const targetFrame = Math.max(decisionFrame, hitFrame);
  let cur: AilmentInstanceV4 | null = { ...ail };
  let progress = ail.tickProgress ?? Math.max(0, (decisionFrame - 1) % 5);
  const stepInc = 1 + Math.max(0, fasterTickRatioTotal);

  for (let f = decisionFrame + 1; f <= targetFrame && cur; f++) {
    progress = (cur.tickProgress ?? (f - 1) % 5) + stepInc;
    while (cur && progress >= 5) {
      const stepped = stepAilmentFiveFramesV4(cur);
      cur = stepped.nextInstance;
      progress -= 5;
    }
    if (cur) cur = { ...cur, tickProgress: progress };
  }
  if (!cur || cur.remainingFrames <= 0) return null;
  return {
    source: ail,
    originCategory,
    predictedRemainingFrames: cur.remainingFrames,
    predictedTickProgress: progress,
  };
}

export interface StandardDoTDpsContextV47 {
  readonly globalIncByElement?: readonly number[];
  readonly ailmentMagnitudePct?: number;
  readonly hexBrandCount?: number;
  readonly hexPerCurseAilmentIncPct?: number;
  readonly hexDotVulnRatio?: number;
  readonly is2CAwakened?: boolean;
  readonly septicDualActive?: boolean;
  readonly gearDualDotAmpActive?: boolean;
  readonly targetConditionalVulnRatio?: number;
}

/**
 * Computes pre-defense effective damage per standard second (25F) `D` for a single DoT layer,
 * matching natural tick damage scaling without including tick-speed acceleration or resistances (Spec §3.2).
 * Independent benchmark: base=100, dotMult=1.55, poisonInc=1.2, ailMag=40 -> D = 373.24.
 */
export function computeAilmentEffectiveStandardDpsV47(
  ail: Pick<AilmentInstanceV4, 'element' | 'unamplifiedBasePerSec' | 'dotMultiplier'>,
  ctx: StandardDoTDpsContextV47 = {},
): number {
  if (ail.unamplifiedBasePerSec <= 0 || ail.dotMultiplier <= 0) return 0;
  const elemIdx = ELEMENT_INDEX_V4[ail.element as ElementV4] ?? 0;
  const elemInc = Math.max(0, ctx.globalIncByElement?.[elemIdx] ?? 0);
  const elemDotMult = 1 + elemInc * 0.60;
  const hexCount = Math.max(0, ctx.hexBrandCount ?? 0);
  const perCurseMag = hexCount * Math.max(0, ctx.hexPerCurseAilmentIncPct ?? 0);
  const magMult = 1 + Math.max(0, ctx.ailmentMagnitudePct ?? 0) / 100 + perCurseMag;
  const septicMult = ctx.septicDualActive ? 1.22 : 1.0;
  const gearDualMult = ctx.gearDualDotAmpActive ? 1.18 : 1.0;
  const hexVulnMult = 1 + Math.max(0, ctx.hexDotVulnRatio ?? 0);
  const awk2CMult = ctx.is2CAwakened && hexCount > 0 ? 1 + 0.08 * hexCount : 1.0;
  const condVulnMult = 1 + Math.max(0, ctx.targetConditionalVulnRatio ?? 0);
  return (
    ail.unamplifiedBasePerSec *
    ail.dotMultiplier *
    elemDotMult *
    magMult *
    septicMult *
    gearDualMult *
    hexVulnMult *
    awk2CMult *
    condVulnMult
  );
}

/**
 * Selects up to `maxLayers` eligible layers sorted by `D` desc -> `remainingFrames` desc -> `instanceId` asc,
 * returning non-consuming pre-mitigation catalysis damage `sum(D) * tauEquivalentSec * skillCatalysisMultK` (Spec §3.2 & §4.1).
 */
export function computeNonConsumingCatalysisPreMitV47(params: {
  readonly candidates: readonly AilmentInstanceV4[];
  readonly dpsContext: StandardDoTDpsContextV47;
  readonly maxLayers: number;
  readonly tauEquivalentSec: number;
  readonly skillCatalysisMultK: number;
}): {
  readonly selectedLayers: readonly AilmentInstanceV4[];
  readonly sumStandardDps: number;
  readonly preMitCatalysisDamage: number;
} {
  const scored = params.candidates
    .filter((a) => a.remainingFrames > 0 && a.unamplifiedBasePerSec > 0)
    .map((ail) => ({ ail, dps: computeAilmentEffectiveStandardDpsV47(ail, params.dpsContext) }))
    .filter((x) => x.dps > 0)
    .sort((a, b) => {
      if (Math.abs(b.dps - a.dps) > 1e-9) return b.dps - a.dps;
      if (b.ail.remainingFrames !== a.ail.remainingFrames) return b.ail.remainingFrames - a.ail.remainingFrames;
      return a.ail.instanceId < b.ail.instanceId ? -1 : a.ail.instanceId > b.ail.instanceId ? 1 : 0;
    })
    .slice(0, Math.max(0, params.maxLayers));

  const sumStandardDps = scored.reduce((s, x) => s + x.dps, 0);
  const preMitCatalysisDamage =
    sumStandardDps * Math.max(0, params.tauEquivalentSec) * Math.max(0, params.skillCatalysisMultK);
  return {
    selectedLayers: scored.map((x) => x.ail),
    sumStandardDps,
    preMitCatalysisDamage,
  };
}

/**
 * Evaluates 4B Boiling Blood life payment amount and strict post-payment safety floor check (Spec §4.2).
 * Rejects equality (`postPayRatio <= safeFloor`). Never credits future leech, refunds, or shields.
 */
export function evaluate4BLifePaymentSafetyV47(params: {
  readonly currentLife: number;
  readonly maxLife: number;
  readonly branch: 'none' | 'L' | 'R';
  readonly posture?: TacticalPostureKeyV47;
}): {
  readonly lifeCost: number;
  readonly postPayLife: number;
  readonly postPayRatio: number;
  readonly safeFloor: number;
  readonly allowed: boolean;
} {
  const maxLife = Math.max(1, params.maxLife);
  const lifeCost = Math.max(10, Math.floor(Math.max(0, params.currentLife) * 0.08));
  const postPayLife = params.currentLife - lifeCost;
  const postPayRatio = postPayLife / maxLife;
  const posture = params.posture ?? 'balanced';
  const table = params.branch === 'R'
    ? V47_TRIAL_CANDIDATES.boilingBlood4B.safeFloorByBranchAndPosture.R
    : V47_TRIAL_CANDIDATES.boilingBlood4B.safeFloorByBranchAndPosture.L;
  const safeFloor = table[posture];
  const allowed = postPayLife >= 1 && postPayRatio > safeFloor + 1e-12;
  return { lifeCost, postPayLife, postPayRatio, safeFloor, allowed };
}

/**
 * Selects the single strongest active poison layer for `2b_inh_toxin_extract` by remaining unamplified base
 * (`unamplifiedBasePerSec * remainingFrames / 25` desc, tie-break `instanceId` asc), ignoring non-poison DoTs (Spec §4.3).
 */
export function selectBestToxinExtractLayerV47(ailments: readonly AilmentInstanceV4[]): {
  readonly selected: AilmentInstanceV4 | null;
  readonly remainingUnamplifiedBase: number;
} {
  const eligible = ailments
    .filter((a) => a.element === 'poison' && a.remainingFrames > 0 && a.unamplifiedBasePerSec > 0)
    .map((a) => ({ ail: a, remBase: a.unamplifiedBasePerSec * (a.remainingFrames / 25) }))
    .sort((a, b) => {
      if (Math.abs(b.remBase - a.remBase) > 1e-9) return b.remBase - a.remBase;
      return a.ail.instanceId < b.ail.instanceId ? -1 : a.ail.instanceId > b.ail.instanceId ? 1 : 0;
    });
  if (eligible.length === 0) return { selected: null, remainingUnamplifiedBase: 0 };
  return { selected: eligible[0].ail, remainingUnamplifiedBase: eligible[0].remBase };
}

/**
 * Read-only scheduled pulse upper-bound estimator for persistent objects before termination (Spec §4.4 & §7.1 T05).
 * Counts scheduled ticks `t` starting at `max(frame, nextTickFrame)` (or `nextTickFrame` if `nextTickFrame >= frame`
 * and not yet fired) strictly `< endFrame`, honoring `fastPeriodPulsesRemaining` and `remainingCharges`.
 */
export function estimateRemainingScheduledPulsesV47(
  obj: PersistentScheduleLikeV47,
  frame: number,
  sameFrameAlreadyPulsed = false,
): number {
  if (obj.terminationReason !== null || frame >= obj.endFrame) return 0;
  if (obj.remainingCharges !== null && obj.remainingCharges <= 0) return 0;

  const basePeriod = Math.max(1, Math.floor(obj.periodFrames || 1));
  const fastPeriod = Math.max(1, Math.floor(obj.fastPeriodFrames || basePeriod));
  let fastLeft = Math.max(0, Math.floor(obj.fastPeriodPulsesRemaining ?? 0));
  const chargeCap = obj.remainingCharges === null ? Infinity : Math.max(0, Math.floor(obj.remainingCharges));

  let t = obj.nextTickFrame;
  while (t < frame || (sameFrameAlreadyPulsed && t === frame)) {
    const step = fastLeft > 0 ? fastPeriod : basePeriod;
    if (fastLeft > 0) fastLeft -= 1;
    t += step;
  }

  let count = 0;
  while (t < obj.endFrame && count < chargeCap) {
    count += 1;
    const step = fastLeft > 0 ? fastPeriod : basePeriod;
    if (fastLeft > 0) fastLeft -= 1;
    t += step;
  }
  return count;
}
