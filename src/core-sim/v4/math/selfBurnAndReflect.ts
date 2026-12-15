/**
 * PerpetualDusk V4 · Passive/Active Thorns Separation & Self-Burn Dual-Threshold Hysteresis
 * Enforces 20% low pause / 35% high resume hysteresis, actualPaid = 0, and zero on_damaged events (V4-M11).
 */

import type { ResourceDeltaRecordV4, SelfBurnHysteresisStateV4 } from '../contracts/index.js';
import { createNonPaymentResourceRecordV4 } from './resourceLedger.js';

export const SELF_BURN_LOW_PAUSE_RATIO_V4 = 0.20;
export const SELF_BURN_HIGH_RESUME_RATIO_V4 = 0.35;
export const SELF_BURN_MIN_BURDEN_FLOOR_RATIO_V4 = 0.20;

export interface SelfBurnStepInputV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly authorizedAndInCombat: boolean;
  readonly prevState: SelfBurnHysteresisStateV4;
  readonly currentLife: number;
  readonly maxLife: number;
  /** Raw self-drain over this step before fire resistance */
  readonly rawSelfDrainStep: number;
  /** Player fire resistance in percentage points (e.g. 0..95); ignored if rawAlreadyPostMitigation */
  readonly playerFireResPct?: number;
  readonly rawAlreadyPostMitigation?: boolean;
  readonly baseEnemyFireDotStep: number;
  readonly fireAreaDotMultiplier?: number;
}

export interface SelfBurnStepOutcomeV4 {
  readonly nextState: SelfBurnHysteresisStateV4;
  readonly nextLife: number;
  readonly selfLifeDrained: number;
  readonly enemyAreaFireDamage: number;
  readonly emittedOnDamagedEvent: false;
  readonly actualPaid: 0;
  readonly ledgerRecord: ResourceDeltaRecordV4 | null;
}

export function evaluateSelfBurnHysteresisTransitionV4(
  prevState: SelfBurnHysteresisStateV4,
  currentLife: number,
  maxLife: number,
  authorizedAndInCombat: boolean,
): SelfBurnHysteresisStateV4 {
  if (!authorizedAndInCombat || maxLife <= 0) return 'INACTIVE';
  const ratio = currentLife / maxLife;
  if (prevState === 'PAUSED') {
    return ratio >= SELF_BURN_HIGH_RESUME_RATIO_V4 ? 'ACTIVE' : 'PAUSED';
  }
  return ratio <= SELF_BURN_LOW_PAUSE_RATIO_V4 ? 'PAUSED' : 'ACTIVE';
}

export function stepSelfBurnFiveFramesV4(input: SelfBurnStepInputV4): SelfBurnStepOutcomeV4 {
  const maxLife = Math.max(1, input.maxLife);
  const preState = evaluateSelfBurnHysteresisTransitionV4(
    input.prevState,
    input.currentLife,
    maxLife,
    input.authorizedAndInCombat,
  );

  if (preState !== 'ACTIVE') {
    return {
      nextState: preState,
      nextLife: input.currentLife,
      selfLifeDrained: 0,
      enemyAreaFireDamage: 0,
      emittedOnDamagedEvent: false,
      actualPaid: 0,
      ledgerRecord: null,
    };
  }

  let effectiveDrain = Math.max(0, input.rawSelfDrainStep);
  if (!input.rawAlreadyPostMitigation) {
    const resFactor = Math.max(SELF_BURN_MIN_BURDEN_FLOOR_RATIO_V4, 1 - (input.playerFireResPct ?? 0) / 100);
    effectiveDrain = effectiveDrain * resFactor;
  }

  const maxSafeDrain = Math.max(0, input.currentLife - 1);
  const selfLifeDrained = Math.min(maxSafeDrain, effectiveDrain);
  const nextLife = input.currentLife - selfLifeDrained;
  const enemyAreaFireDamage = Math.max(0, input.baseEnemyFireDotStep) * Math.max(0, input.fireAreaDotMultiplier ?? 1);

  const postState: SelfBurnHysteresisStateV4 =
    nextLife / maxLife <= SELF_BURN_LOW_PAUSE_RATIO_V4 ? 'PAUSED' : 'ACTIVE';

  const ledgerRecord = selfLifeDrained > 0
    ? createNonPaymentResourceRecordV4({
        frame: input.frame,
        eventSeq: input.eventSeq,
        resource: 'life',
        sourceId: 'self_burn_aura',
        kind: 'self_burn',
        before: input.currentLife,
        after: nextLife,
      })
    : null;

  return {
    nextState: postState,
    nextLife,
    selfLifeDrained,
    enemyAreaFireDamage,
    emittedOnDamagedEvent: false,
    actualPaid: 0,
    ledgerRecord,
  };
}

export function resolvePassiveThornsDamageV4(params: {
  readonly wasDirectEnemyAttackHitOrRealBlock: boolean;
  readonly flatThorns: number;
  readonly authorizedArmorThornsBonus: number;
  readonly enemyAttackBaseScalar: number;
  readonly enemyWeightRatio?: number;
  readonly targetElemResPct: number;
}): {
  readonly thornsDamage: number;
  readonly canCrit: false;
  readonly canLeech: false;
  readonly isTriggerRootEligible: false;
} {
  if (!params.wasDirectEnemyAttackHitOrRealBlock) {
    return { thornsDamage: 0, canCrit: false, canLeech: false, isTriggerRootEligible: false };
  }
  const weight = Math.min(0.10, Math.max(0, params.enemyWeightRatio ?? 0));
  const raw = Math.max(0, params.flatThorns) +
    Math.max(0, params.authorizedArmorThornsBonus) +
    Math.max(0, params.enemyAttackBaseScalar) * weight;
  const rEff = Math.max(-100, Math.min(95, params.targetElemResPct));
  return {
    thornsDamage: raw * (1 - rEff / 100),
    canCrit: false,
    canLeech: false,
    isTriggerRootEligible: false,
  };
}
