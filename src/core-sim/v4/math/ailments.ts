/**
 * PerpetualDusk V4 · 6-Element DoT Ticking & Lossy Remaining-Unamplified-Base Consumption (V4-M10)
 * Never double-dips DoT panel multipliers into consumption burst multipliers.
 */

import type { ElementV4 } from '../contracts/index.js';
import { LOGIC_FPS_V4 } from '../foundation/breakpoints.js';

export const AILMENT_STEP_FRAMES_V4 = 5;

export interface AilmentInstanceV4 {
  readonly instanceId: string;
  readonly element: ElementV4;
  /** Snapshot unamplified B'_e * r_sec per second */
  readonly unamplifiedBasePerSec: number;
  readonly remainingFrames: number;
  readonly initialDurationFramesV48?: number;
  readonly sporeExtendedOnceV48?: boolean;
  readonly triggerId?: string;
  readonly effectId?: string;
  readonly tickProgress?: number;
  /** Snapshot DoT multiplier M_dot = max(0, 1 + sumIncDot) * prod(1 + moreDot) */
  readonly dotMultiplier: number;
}

export function computeAilmentRemainingUnamplifiedValueV4(inst: AilmentInstanceV4): number {
  if (inst.remainingFrames <= 0 || inst.unamplifiedBasePerSec <= 0) return 0;
  return inst.unamplifiedBasePerSec * (inst.remainingFrames / LOGIC_FPS_V4);
}

export function stepAilmentFiveFramesV4(
  inst: AilmentInstanceV4,
): { readonly tickDamage: number; readonly nextInstance: AilmentInstanceV4 | null } {
  if (inst.remainingFrames <= 0) {
    return { tickDamage: 0, nextInstance: null };
  }
  const activeFrames = Math.min(AILMENT_STEP_FRAMES_V4, inst.remainingFrames);
  const unamplifiedSlice = inst.unamplifiedBasePerSec * (activeFrames / LOGIC_FPS_V4);
  const tickDamage = unamplifiedSlice * Math.max(0, inst.dotMultiplier);
  const rem = inst.remainingFrames - activeFrames;

  return {
    tickDamage,
    nextInstance: rem > 0 ? { ...inst, remainingFrames: rem } : null,
  };
}

export interface AilmentConsumptionParamsV4 {
  /** Fraction of remaining unamplified value consumed: eta in (0, 1] */
  readonly consumeFractionEta: number;
  /** Skill extraction efficiency (e.g. 0.80 in V4-M10) */
  readonly extractionEfficiency: number;
  /** Consumer action's own reaction inc sum (e.g. +0.50 in V4-M10) */
  readonly consumerIncSum: number;
  readonly consumerMoreMultipliers?: readonly number[];
}

export interface AilmentConsumptionOutcomeV4 {
  readonly extractedUnamplifiedBase: number;
  readonly directConsumptionDamage: number;
  readonly nextInstance: AilmentInstanceV4 | null;
}

export function consumeAilmentRemainingBaseV4(
  inst: AilmentInstanceV4 | null,
  params: AilmentConsumptionParamsV4,
): AilmentConsumptionOutcomeV4 {
  if (!inst || inst.remainingFrames <= 0) {
    return { extractedUnamplifiedBase: 0, directConsumptionDamage: 0, nextInstance: null };
  }
  const eta = Math.max(0, Math.min(1, params.consumeFractionEta));
  if (eta <= 0) {
    return { extractedUnamplifiedBase: 0, directConsumptionDamage: 0, nextInstance: inst };
  }

  const vRem = computeAilmentRemainingUnamplifiedValueV4(inst);
  const extractedUnamplifiedBase = eta * vRem;
  const eff = Math.max(0, params.extractionEfficiency);
  const incMult = Math.max(0, 1 + params.consumerIncSum);
  let moreMult = 1;
  for (const m of params.consumerMoreMultipliers ?? []) {
    moreMult *= Math.max(0, 1 + m);
  }
  const directConsumptionDamage = extractedUnamplifiedBase * eff * incMult * moreMult;

  const nextFrames = eta >= 1 ? 0 : Math.max(0, Math.round((1 - eta) * inst.remainingFrames));
  return {
    extractedUnamplifiedBase,
    directConsumptionDamage,
    nextInstance: nextFrames > 0 ? { ...inst, remainingFrames: nextFrames } : null,
  };
}
