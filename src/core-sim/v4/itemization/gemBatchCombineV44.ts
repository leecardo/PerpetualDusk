/**
 * PerpetualDusk V4.4 (`v4.4.0.3` · V4.4-M03) · Atomic Six-Color Gem Upward Cascade Synthesis
 * Pure zero-DOM deterministic `G1 -> G2 -> G3 -> G4` cascade with dual modes (`keep_2_for_runes` & `full_to_g4`).
 * Guarantees 100% per-color G1-equivalence (`G1 + 3*G2 + 9*G3 + 27*G4`) conservation in a single `rev + 1` CAS step.
 */

import type { EconomyWalletV41, GemColorV41, GemIdV41 } from '../contracts/index.js';
import type { V41SessionState } from './intentPlannerV41.js';

export type GemBatchCombineModeV44 = 'keep_2_for_runes' | 'full_to_g4';

export const GEM_COLORS_V44: readonly GemColorV41[] = Object.freeze([
  'ruby',
  'sapphire',
  'topaz',
  'emerald',
  'amethyst',
  'bonestone',
]);

export interface GemColorCascadeStepSummaryV44 {
  readonly color: GemColorV41;
  readonly labelZh: string;
  readonly c1To2: number;
  readonly c2To3: number;
  readonly c3To4: number;
  readonly totalSteps: number;
  readonly beforeCounts: readonly [number, number, number, number];
  readonly afterCounts: readonly [number, number, number, number];
  readonly equivalenceG1: number;
}

export interface BatchCombineGemsOutcomeV44 {
  readonly ok: boolean;
  readonly mode: GemBatchCombineModeV44;
  readonly targetColor: GemColorV41 | null;
  readonly reserveG2G3: number;
  readonly totalCombines: number;
  readonly byColor: Readonly<Record<GemColorV41, GemColorCascadeStepSummaryV44>>;
  readonly nextWallet: EconomyWalletV41;
  readonly errorCode?: 'CORRUPTED_WALLET_GEMS' | 'UNKNOWN_GEM_COLOR' | 'NO_COMBINABLE_GEMS';
}

export const GEM_COLOR_LABELS_ZH_V44: Readonly<Record<GemColorV41, string>> = Object.freeze({
  ruby: '红宝石',
  sapphire: '蓝宝石',
  topaz: '黄宝石',
  emerald: '绿宝石',
  amethyst: '紫宝石',
  bonestone: '骨晶石',
});

export function makeGemIdV44(color: GemColorV41, grade: 1 | 2 | 3 | 4): GemIdV41 {
  return `gem_${color}_g${grade}`;
}

export function computeGemG1EquivalenceByColorV44(
  gems: Readonly<Record<string, number>>,
): Readonly<Record<GemColorV41, number>> {
  const out = {} as Record<GemColorV41, number>;
  for (const c of GEM_COLORS_V44) {
    const g1 = gems[makeGemIdV44(c, 1)] ?? 0;
    const g2 = gems[makeGemIdV44(c, 2)] ?? 0;
    const g3 = gems[makeGemIdV44(c, 3)] ?? 0;
    const g4 = gems[makeGemIdV44(c, 4)] ?? 0;
    out[c] = g1 + 3 * g2 + 9 * g3 + 27 * g4;
  }
  return out;
}

function cascadeSingleGemColorV44(
  gems: Readonly<Record<string, number>>,
  color: GemColorV41,
  reserve: number,
  active: boolean,
): GemColorCascadeStepSummaryV44 {
  const g1 = gems[makeGemIdV44(color, 1)] ?? 0;
  const g2 = gems[makeGemIdV44(color, 2)] ?? 0;
  const g3 = gems[makeGemIdV44(color, 3)] ?? 0;
  const g4 = gems[makeGemIdV44(color, 4)] ?? 0;
  const equivalenceG1 = g1 + 3 * g2 + 9 * g3 + 27 * g4;
  if (!active) {
    return {
      color, labelZh: GEM_COLOR_LABELS_ZH_V44[color],
      c1To2: 0, c2To3: 0, c3To4: 0, totalSteps: 0,
      beforeCounts: [g1, g2, g3, g4], afterCounts: [g1, g2, g3, g4], equivalenceG1,
    };
  }
  const c1To2 = Math.floor(g1 / 3);
  const g1Out = g1 - 3 * c1To2;
  const g2Mid = g2 + c1To2;
  const c2To3 = g2Mid > reserve ? Math.floor((g2Mid - reserve) / 3) : 0;
  const g2Out = g2Mid - 3 * c2To3;
  const g3Mid = g3 + c2To3;
  const c3To4 = g3Mid > reserve ? Math.floor((g3Mid - reserve) / 3) : 0;
  const g3Out = g3Mid - 3 * c3To4;
  const g4Out = g4 + c3To4;
  return {
    color, labelZh: GEM_COLOR_LABELS_ZH_V44[color],
    c1To2, c2To3, c3To4, totalSteps: c1To2 + c2To3 + c3To4,
    beforeCounts: [g1, g2, g3, g4], afterCounts: [g1Out, g2Out, g3Out, g4Out], equivalenceG1,
  };
}

export function evaluateBatchCombineGemsV44(
  wallet: EconomyWalletV41,
  mode: GemBatchCombineModeV44 = 'keep_2_for_runes',
  targetColor?: GemColorV41,
): BatchCombineGemsOutcomeV44 {
  const reserve = mode === 'keep_2_for_runes' ? 2 : 0;
  const byColor = {} as Record<GemColorV41, GemColorCascadeStepSummaryV44>;
  for (const c of GEM_COLORS_V44) byColor[c] = cascadeSingleGemColorV44(wallet.gems, c, reserve, false);

  if (targetColor !== undefined && !GEM_COLORS_V44.includes(targetColor)) {
    return {
      ok: false, mode, targetColor, reserveG2G3: reserve, totalCombines: 0,
      byColor, nextWallet: wallet, errorCode: 'UNKNOWN_GEM_COLOR',
    };
  }
  for (const c of GEM_COLORS_V44) {
    for (const grade of [1, 2, 3, 4] as const) {
      const cnt = wallet.gems[makeGemIdV44(c, grade)] ?? 0;
      if (!Number.isSafeInteger(cnt) || cnt < 0) {
        return {
          ok: false, mode, targetColor: targetColor ?? null, reserveG2G3: reserve, totalCombines: 0,
          byColor, nextWallet: wallet, errorCode: 'CORRUPTED_WALLET_GEMS',
        };
      }
    }
  }

  const nextGems: Record<string, number> = { ...wallet.gems };
  let totalCombines = 0;
  for (const c of GEM_COLORS_V44) {
    const active = targetColor ? c === targetColor : true;
    const summary = cascadeSingleGemColorV44(wallet.gems, c, reserve, active);
    byColor[c] = summary;
    totalCombines += summary.totalSteps;
    if (summary.totalSteps > 0) {
      for (const grade of [1, 2, 3, 4] as const) {
        nextGems[makeGemIdV44(c, grade)] = summary.afterCounts[grade - 1];
      }
    }
  }

  if (totalCombines === 0) {
    return {
      ok: false, mode, targetColor: targetColor ?? null, reserveG2G3: reserve,
      totalCombines: 0, byColor, nextWallet: wallet, errorCode: 'NO_COMBINABLE_GEMS',
    };
  }
  return {
    ok: true, mode, targetColor: targetColor ?? null, reserveG2G3: reserve,
    totalCombines, byColor, nextWallet: { ...wallet, gems: nextGems },
  };
}

export function applyBatchCombineGemsIntentV44(
  cur: V41SessionState,
  mode: GemBatchCombineModeV44,
  targetColor?: GemColorV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const res = evaluateBatchCombineGemsV44(cur.wallet, mode, targetColor);
  if (!res.ok) return { errorCode: res.errorCode ?? 'NO_COMBINABLE_GEMS' };
  return { next: { ...cur, wallet: res.nextWallet } };
}
