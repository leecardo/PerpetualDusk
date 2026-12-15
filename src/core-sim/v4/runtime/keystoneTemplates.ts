/**
 * PerpetualDusk V4 · 7 Standard Keystone (契印 k) Runtime State Machine Templates
 * Count | Cooldown | ActualPaid | Upkeep | Transform | Unit | DefenseReaction
 */

import type { KeystoneTemplateKindV4 } from '../contracts/index.js';

export interface KeystoneRuntimeConfigV4 {
  readonly adaptationId: string;
  readonly template: KeystoneTemplateKindV4;
  readonly countThreshold?: number;
  readonly groupIcdFrames?: number;
  readonly paidPoolThreshold?: number;
  readonly extraManaCost?: number;
  readonly upkeepPeriodFrames?: number;
}

export interface KeystoneRuntimeStateV4 {
  rootCounter: number;
  lastCountedRootId: string | null;
  paidAccumulator: number;
  icdEndFrame: number;
  nextUpkeepPulseFrame: number;
  firedCount: number;
}

export function createKeystoneRuntimeStateV4(): KeystoneRuntimeStateV4 {
  return {
    rootCounter: 0,
    lastCountedRootId: null,
    paidAccumulator: 0,
    icdEndFrame: 0,
    nextUpkeepPulseFrame: 0,
    firedCount: 0,
  };
}

export interface KeystoneStepSignalV4 {
  readonly frame: number;
  readonly isRootAction?: boolean;
  readonly rootId?: string;
  readonly actualPaidAmount?: number;
  readonly hasValidTarget: boolean;
  readonly currentMana: number;
  readonly primaryZoneActive?: boolean;
  readonly secondaryZoneActive?: boolean;
  readonly hasActiveAliveSynergyUnit?: boolean;
  readonly transformChargeReady?: boolean;
  readonly defenseEvent?: 'none' | 'on_block' | 'on_parry' | 'on_dodge' | 'on_shield_broken' | 'natural_expiry' | 'self_burn';
}

export interface KeystoneStepResultV4 {
  readonly fired: boolean;
  readonly manaSpent: number;
  readonly reason: string;
}

function tryFireWithCostAndIcd(
  cfg: KeystoneRuntimeConfigV4,
  st: KeystoneRuntimeStateV4,
  sig: KeystoneStepSignalV4,
  icdDefault: number,
): KeystoneStepResultV4 {
  if (!sig.hasValidTarget) {
    return { fired: false, manaSpent: 0, reason: 'no_valid_target' };
  }
  if (sig.frame < st.icdEndFrame) {
    return { fired: false, manaSpent: 0, reason: 'icd_cooldown' };
  }
  const extraCost = Math.max(0, cfg.extraManaCost ?? 0);
  if (extraCost > 0 && sig.currentMana < extraCost) {
    return { fired: false, manaSpent: 0, reason: 'insufficient_cost_retained_state' };
  }
  st.icdEndFrame = sig.frame + Math.max(1, cfg.groupIcdFrames ?? icdDefault);
  st.firedCount += 1;
  return { fired: true, manaSpent: extraCost, reason: 'fired' };
}

export function stepKeystoneTemplateV4(
  cfg: KeystoneRuntimeConfigV4,
  st: KeystoneRuntimeStateV4,
  sig: KeystoneStepSignalV4,
): KeystoneStepResultV4 {
  switch (cfg.template) {
    case 'Count': {
      if (sig.isRootAction && sig.rootId && sig.rootId !== st.lastCountedRootId) {
        st.lastCountedRootId = sig.rootId;
        st.rootCounter += 1;
      }
      const need = Math.max(1, cfg.countThreshold ?? 3);
      if (st.rootCounter < need) return { fired: false, manaSpent: 0, reason: 'accumulating_roots' };
      const attempt = tryFireWithCostAndIcd(cfg, st, sig, 25);
      if (attempt.fired) st.rootCounter = 0; // Only zeroed when actually fired!
      return attempt;
    }
    case 'Cooldown': {
      if (!sig.isRootAction) return { fired: false, manaSpent: 0, reason: 'idle' };
      return tryFireWithCostAndIcd(cfg, st, sig, 50);
    }
    case 'ActualPaid': {
      const paid = Math.max(0, sig.actualPaidAmount ?? 0);
      if (paid <= 0) return { fired: false, manaSpent: 0, reason: 'zero_actual_paid_ignored' };
      st.paidAccumulator += paid;
      const threshold = Math.max(1, cfg.paidPoolThreshold ?? 30);
      if (st.paidAccumulator < threshold) return { fired: false, manaSpent: 0, reason: 'accumulating_paid' };
      const attempt = tryFireWithCostAndIcd(cfg, st, sig, 25);
      if (attempt.fired) st.paidAccumulator -= threshold;
      return attempt;
    }
    case 'Upkeep': {
      if (!sig.primaryZoneActive || !sig.secondaryZoneActive) {
        return { fired: false, manaSpent: 0, reason: 'zones_not_overlapping' };
      }
      if (sig.frame < st.nextUpkeepPulseFrame) return { fired: false, manaSpent: 0, reason: 'awaiting_period' };
      const period = Math.max(5, cfg.upkeepPeriodFrames ?? 25);
      st.nextUpkeepPulseFrame = sig.frame + period;
      st.firedCount += 1;
      return { fired: true, manaSpent: 0, reason: 'upkeep_overlap_pulse' };
    }
    case 'Transform': {
      if (!sig.transformChargeReady) return { fired: false, manaSpent: 0, reason: 'awaiting_charge_or_schedule' };
      return tryFireWithCostAndIcd(cfg, st, sig, 50);
    }
    case 'Unit': {
      if (!sig.hasActiveAliveSynergyUnit) {
        return { fired: false, manaSpent: 0, reason: 'unit_downed_or_absent_paused' };
      }
      if (!sig.isRootAction) return { fired: false, manaSpent: 0, reason: 'awaiting_command' };
      return tryFireWithCostAndIcd(cfg, st, sig, 25);
    }
    case 'DefenseReaction': {
      const ev = sig.defenseEvent ?? 'none';
      if (ev !== 'on_block' && ev !== 'on_parry' && ev !== 'on_dodge' && ev !== 'on_shield_broken') {
        return { fired: false, manaSpent: 0, reason: 'non_real_defense_event_ignored' };
      }
      return tryFireWithCostAndIcd(cfg, st, sig, 25);
    }
  }
}
