/**
 * PerpetualDusk v21 — Three-Track Tactical Mobility & 25fps Frame-Timeline Spatial Translation Engine
 * Translates Diablo II 3D spatial mobility (Enigma Teleport, Weapon-Swap FCR Fly-Frames, High-FRW Kiting/Momentum,
 * and Assassin Dragon Flight / Shadow Ambush) into deterministic 25fps (40ms/tick) headless combat & DAG topology rules.
 */

export type CruiseModeV21 = 'pause_on_choice' | 'full_auto' | 'elite_snipe' | 'manual';

export interface MobilityProfile {
  hasTeleport: boolean;
  hasPermanentTeleport: boolean;
  enigmaTele: boolean;
  innateTele: boolean;
  chargesLeft: number;
  bestFlyFcr: number;
  usedOffhandFcr: boolean;
  swapTotalFcr: number;
  frw: number;
  isRangedKiter: boolean;
  hasShadowAmbush: boolean;
  transitFrames: number;
}

export function calcStandardCasterTeleportFrames(fcr: number): number {
  const table: ReadonlyArray<[number, number]> = [
    [200, 7],
    [105, 8],
    [63, 9],
    [37, 10],
    [20, 11],
    [9, 12],
    [0, 13],
  ];
  for (const [bp, frames] of table) {
    if (fcr >= bp) return frames;
  }
  return 13;
}

export function computeDualSwapWaveTransitFrames(params: {
  hasTeleport: boolean;
  mainFcr: number;
  swapTotalFcr: number;
  frw: number;
  hasShadowAmbush: boolean;
}): { transitFrames: number; bestFlyFcr: number; usedOffhandFcr: boolean } {
  const bestFlyFcr = Math.max(params.mainFcr, params.swapTotalFcr);
  const usedOffhandFcr = params.swapTotalFcr > params.mainFcr;
  if (params.hasTeleport) {
    return {
      transitFrames: calcStandardCasterTeleportFrames(bestFlyFcr),
      bestFlyFcr,
      usedOffhandFcr,
    };
  }
  if (params.frw > 0 || params.hasShadowAmbush) {
    return {
      transitFrames: Math.max(8, 16 - Math.floor(params.frw / 10) - (params.hasShadowAmbush ? 3 : 0)),
      bestFlyFcr,
      usedOffhandFcr: false,
    };
  }
  return { transitFrames: 16, bestFlyFcr, usedOffhandFcr: false };
}

export function calcRangedKitingChaseLagFrames(frw: number): number {
  if (frw < 15) return 0;
  return -Math.min(12, Math.floor(frw / 5));
}

export function calcMeleeOverkillMomentumCleave(overkillDmg: number, frw: number): number {
  if (overkillDmg < 25 || frw < 15) return 0;
  const ratio = Math.min(0.85, 0.30 + frw * 0.008);
  return Math.round(overkillDmg * ratio);
}

export function canPerformTwoLayerDagTeleportSkip(currDepth: number, targetDepth: number, hasTeleport: boolean): boolean {
  if (!hasTeleport) return false;
  if (targetDepth !== currDepth + 2) return false;
  const skippedLayer = currDepth + 1;
  // Act Boss gatekeepers at D5 and D10 cannot be bypassed
  if (skippedLayer === 5 || skippedLayer === 10) return false;
  return currDepth >= 1 && currDepth <= 13;
}
