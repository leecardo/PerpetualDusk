/**
 * PerpetualDusk V4 · 10 Isolated Speed & Time Domains (F = 40ms, 25 FPS)
 * Enforces strict cross-domain non-interference per docs/v4/16_EVENT_AND_RUNTIME_SPEC.md.
 */

export const LOGIC_FRAME_MS_V4 = 40;
export const LOGIC_FPS_V4 = 25;

export const ATTACK_IAS_BREAKPOINTS_V4 = Object.freeze([0, 10, 25, 45, 75, 120, 180]);
export const CAST_FCR_BREAKPOINTS_V4 = Object.freeze([0, 10, 20, 35, 55, 80, 115, 160, 215, 280]);
export const DEPLOY_SPEED_BREAKPOINTS_V4 = Object.freeze([0, 15, 35, 60, 95, 140, 195]);
export const SUMMON_SPEED_BREAKPOINTS_V4 = Object.freeze([0, 15, 35, 65, 105, 155]);

export function msToFramesCeilV4(durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;
  return Math.ceil(durationMs / LOGIC_FRAME_MS_V4);
}

function lookupStepReduction(speedPctPoints: number, table: readonly number[]): number {
  const s = Number.isFinite(speedPctPoints) ? speedPctPoints : 0;
  if (s >= 0) {
    let steps = 0;
    for (let i = 1; i < table.length; i++) {
      if (s >= table[i]) steps = i;
      else break;
    }
    return steps;
  }
  const absS = Math.abs(s);
  let penalty = 0;
  for (let i = 1; i < table.length; i++) {
    if (absS >= table[i]) penalty = i;
    else break;
  }
  return -penalty;
}

/** Domain 1: W (active hand only) / B / K / C attack frames; floor >= 4F */
export function computeAttackFramesV4(baseFrames: number, applicableIasPct: number): number {
  const base = Math.max(4, Math.ceil(baseFrames));
  const delta = lookupStepReduction(applicableIasPct, ATTACK_IAS_BREAKPOINTS_V4);
  return Math.max(4, base - delta);
}

/** Domain 2: Spell FCR frames (default base 14F, chain arc 16F); floor >= 4F */
export function computeCastFramesV4(baseFrames: number, fcrPct: number): number {
  const base = Math.max(4, Math.ceil(baseFrames));
  const delta = lookupStepReduction(fcrPct, CAST_FCR_BREAKPOINTS_V4);
  return Math.max(4, base - delta);
}

/** Domain 3: Construct deployment frames (ignores weapon IAS & FCR); floor >= 5F */
export function computeDeployFramesV4(baseFrames: number, deploySpeedPct: number): number {
  const base = Math.max(5, Math.ceil(baseFrames));
  const delta = lookupStepReduction(deploySpeedPct, DEPLOY_SPEED_BREAKPOINTS_V4);
  return Math.max(5, base - delta);
}

/** Domain 4: Summon unit autonomous action frames (ignores master weapon IAS); floor >= 6F */
export function computeSummonActionFramesV4(unitBaseFrames: number, unitSpeedPct: number): number {
  const base = Math.max(6, Math.ceil(unitBaseFrames));
  const delta = lookupStepReduction(unitSpeedPct, SUMMON_SPEED_BREAKPOINTS_V4);
  return Math.max(6, base - delta);
}

/** Domain 5: Persistent field / Blessed Hammer period; floor >= 3F; never scaled by FCR */
export function computeFieldOrHammerPeriodFramesV4(
  basePeriodFrames: number,
  authorizedFieldPeriodSpeed = 0,
): number {
  const speed = Math.max(0, Number.isFinite(authorizedFieldPeriodSpeed) ? authorizedFieldPeriodSpeed : 0);
  return Math.max(3, Math.ceil(basePeriodFrames / (1 + speed)));
}

export function repositionPeriodicObjectTimerV4(
  currentEndFrame: number,
  currentNextTickFrame: number,
  newPos: Readonly<{ x: number; y: number }>,
): { readonly endFrame: number; readonly nextTickFrame: number; readonly pos: Readonly<{ x: number; y: number }> } {
  return {
    endFrame: currentEndFrame,
    nextTickFrame: currentNextTickFrame,
    pos: { x: newPos.x, y: newPos.y },
  };
}

/** Domain 6: Ailment tick schedule (standard 5F); faster ticks compress duration without inflating total base value */
export function computeAilmentTickScheduleV4(
  baseDurationFrames: number,
  totalUnamplifiedBaseValue: number,
  authorizedFasterTick = 0,
): {
  readonly tickIntervalFrames: number;
  readonly effectiveDurationFrames: number;
  readonly unamplifiedValuePerSecond: number;
  readonly conservedTotalUnamplifiedValue: number;
} {
  const tickIntervalFrames = 5;
  const faster = Math.max(0, Number.isFinite(authorizedFasterTick) ? authorizedFasterTick : 0);
  const rawCompressed = Math.ceil(baseDurationFrames / (1 + faster));
  const effectiveDurationFrames = Math.max(tickIntervalFrames, rawCompressed);
  const conserved = Math.max(0, totalUnamplifiedBaseValue);
  const seconds = effectiveDurationFrames / LOGIC_FPS_V4;
  return {
    tickIntervalFrames,
    effectiveDurationFrames,
    unamplifiedValuePerSecond: seconds > 0 ? conserved / seconds : 0,
    conservedTotalUnamplifiedValue: conserved,
  };
}

/** Domain 7: Heavy crossbow reload window; floor >= 6F */
export function computeCrossbowReloadFramesV4(baseReloadFrames: number, reloadSpeed = 0): number {
  const factor = Math.max(0.25, 1 + (Number.isFinite(reloadSpeed) ? reloadSpeed : 0));
  return Math.max(6, Math.ceil(baseReloadFrames / factor));
}

/** Domain 8: Heavy weapon / heavy bow charge time vs swing frames (anti-slow-IAS arbitrage) */
export function computeHeavyChargeTimingV4(params: {
  readonly baseChargeFrames: number;
  readonly baseReleaseSwingFrames: number;
  readonly chargeSpeed: number;
  readonly activeHandIasPct: number;
  readonly completedChargeStage: 0 | 1 | 2 | 3;
}): {
  readonly chargeFrames: number;
  readonly releaseSwingFrames: number;
  readonly stageMultiplier: number;
} {
  const chargeFactor = Math.max(0.25, 1 + (Number.isFinite(params.chargeSpeed) ? params.chargeSpeed : 0));
  const chargeFrames = Math.max(4, Math.ceil(params.baseChargeFrames / chargeFactor));
  const releaseSwingFrames = computeAttackFramesV4(params.baseReleaseSwingFrames, params.activeHandIasPct);
  const stageMultipliers: readonly [number, number, number, number] = [1.0, 1.35, 1.75, 2.25];
  return {
    chargeFrames,
    releaseSwingFrames,
    stageMultiplier: stageMultipliers[params.completedChargeStage],
  };
}

/** Domain 9: Skill active cooldown; floor >= 1F when baseCdFrames > 0 */
export function computeActiveCooldownFramesV4(baseCooldownFrames: number, cooldownRecovery = 0): number {
  if (!Number.isFinite(baseCooldownFrames) || baseCooldownFrames <= 0) return 0;
  const factor = Math.max(0.25, 1 + (Number.isFinite(cooldownRecovery) ? cooldownRecovery : 0));
  return Math.max(1, Math.ceil(baseCooldownFrames / factor));
}

/** Domain 10: Trigger & reaction fixed internal cooldown (zero scaling from FCR / IAS / CDR) */
export function computeFixedIcdFramesV4(
  fixedIcdFrames: number,
  _ignoredSpeedStats?: Readonly<Record<string, number>>,
): number {
  if (!Number.isFinite(fixedIcdFrames) || fixedIcdFrames <= 0) return 0;
  return Math.max(1, Math.floor(fixedIcdFrames));
}

/** V4.8 §5.3: Soft-capped effective equipment move speed e = min(45, m / (1 + m / 80)) */
export function computeEffectiveMoveSpeedPctV48(moveSpeedPct = 0): number {
  const m = Math.max(0, Number.isFinite(moveSpeedPct) ? moveSpeedPct : 0);
  return Math.min(45, m / (1 + m / 80));
}

/** V4.8 §5.3 Entry 1: Automatic camp departure frames (excludes equipment FRW from baseCampFrames) */
export function computeCampDepartureFramesV48(baseCampFrames: number, moveSpeedPct = 0): number {
  const base = Math.max(1, Math.ceil(Number.isFinite(baseCampFrames) ? baseCampFrames : 8));
  const e = computeEffectiveMoveSpeedPctV48(moveSpeedPct);
  return Math.ceil(base * Math.max(0.70, 1 / (1 + e / 100)));
}

/** V4.8 §5.3 Entry 2: Tactical maneuver cooldown frames (base 150F = 6s, floor 0.75 -> 113F) */
export function computeTacticalManeuverCooldownFramesV48(moveSpeedPct = 0): number {
  const e = computeEffectiveMoveSpeedPctV48(moveSpeedPct);
  return Math.ceil(150 * Math.max(0.75, 1 / (1 + (0.75 * e) / 100)));
}

/** V4.8 §5.3 Entry 3: Dodge recovery frames max(1, ceil(10 / (1 + (dodgeRecoveryPct + 0.5*e)/100))) */
export function computeDodgeRecoveryFramesV48(dodgeRecoveryPct = 0, moveSpeedPct = 0): number {
  const rec = Math.max(0, Number.isFinite(dodgeRecoveryPct) ? dodgeRecoveryPct : 0);
  const e = computeEffectiveMoveSpeedPctV48(moveSpeedPct);
  return Math.max(1, Math.ceil(10 / (1 + (rec + 0.5 * e) / 100)));
}
