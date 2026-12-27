function effectiveSpeed(gearPct: number): number {
  const m = Math.max(0, gearPct);
  return Math.min(45, m / (1 + m / 80));
}

export function campFrames(projectedPct: number, gearPct: number): number {
  // The host already added gear to the rounded class total.
  const innate = Math.max(0, projectedPct - Math.round(gearPct));
  const base = Math.max(4, 8 - Math.floor(innate / 20));
  return Math.ceil(base * Math.max(0.70, 1 / (1 + effectiveSpeed(gearPct) / 100)));
}

export function maneuverFrames(gearPct: number): number {
  return Math.ceil(150 * Math.max(0.75, 1 / (1 + 0.75 * effectiveSpeed(gearPct) / 100)));
}

export function dodgeFrames(gearPct: number, recoveryPct: number): number {
  return Math.max(1, Math.ceil(10 / (1 + (recoveryPct + 0.5 * effectiveSpeed(gearPct)) / 100)));
}
