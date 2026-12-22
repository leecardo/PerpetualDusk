/**
 * PerpetualDusk V4 · 3-Stage Unamplified Base Conversion Pipeline
 * Enforces non-recursive stage conversion, exact sum conservation, and intuitive
 * Stage 2 (gear) + Stage 3 (secondary mastery) same-source additive-to-100% cap.
 */

import type { ConversionEdgeSpecV4, ElementV4, Vec6 } from '../contracts/index.js';
import { ELEMENT_INDEX_V4 } from '../contracts/index.js';

export interface ExtraAddedEdgeSpecV4 {
  readonly sourceId: string;
  readonly from: ElementV4;
  readonly to: ElementV4;
  readonly ratio: number;
}

export interface ThreeStageConversionLedgerV4 {
  readonly b0: Vec6;
  readonly r1: Vec6;
  readonly r2: Vec6;
  readonly r3: Vec6;
  readonly convertedIn: Vec6;
  readonly extraAdded: Vec6;
  readonly bPrime: Vec6;
  readonly wastedByStage: Readonly<{
    readonly stage1: Vec6;
    readonly stage2: Vec6;
    readonly stage3: Vec6;
  }>;
}

function freezeVec6(arr: readonly number[]): Vec6 {
  return Object.freeze([
    arr[0] || 0, arr[1] || 0, arr[2] || 0,
    arr[3] || 0, arr[4] || 0, arr[5] || 0,
  ]) as Vec6;
}

function runSingleConversionStage(
  remainderIn: readonly number[],
  accumIn: number[],
  edges: readonly ConversionEdgeSpecV4[],
  referenceBase?: readonly number[],
): { readonly remainderOut: Vec6; readonly wasted: Vec6 } {
  const matrix: number[][] = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0, 0]);
  for (const edge of edges) {
    if (!Number.isFinite(edge.ratio) || edge.ratio <= 0) continue;
    const i = ELEMENT_INDEX_V4[edge.from];
    const j = ELEMENT_INDEX_V4[edge.to];
    if (i === undefined || j === undefined || i === j) continue;
    matrix[i][j] += edge.ratio;
  }

  const nextRem = [0, 0, 0, 0, 0, 0];
  const wasted = [0, 0, 0, 0, 0, 0];

  for (let i = 0; i < 6; i++) {
    const rem = Math.max(0, remainderIn[i] || 0);
    const ref = referenceBase ? Math.max(rem, referenceBase[i] || 0) : rem;
    let sumOut = 0;
    for (let j = 0; j < 6; j++) {
      if (j !== i) sumOut += matrix[i][j];
    }
    if (sumOut <= 0 || ref <= 0) {
      nextRem[i] = rem;
      wasted[i] = Math.max(0, sumOut - 1);
      continue;
    }
    const desiredTotal = ref * sumOut;
    wasted[i] = Math.max(0, (desiredTotal - rem) / ref);
    if (rem <= 0) {
      nextRem[i] = 0;
      continue;
    }
    const actualTotal = Math.min(rem, desiredTotal);
    let movedTotal = 0;
    for (let j = 0; j < 6; j++) {
      if (j === i || matrix[i][j] <= 0) continue;
      const moved = actualTotal * (matrix[i][j] / sumOut);
      accumIn[j] += moved;
      movedTotal += moved;
    }
    nextRem[i] = Math.max(0, rem - movedTotal);
  }

  return { remainderOut: freezeVec6(nextRem), wasted: freezeVec6(wasted) };
}

export function resolveThreeStageConversionV4(
  unamplifiedBase: Vec6,
  edges: readonly ConversionEdgeSpecV4[],
  extraAddedEdges: readonly ExtraAddedEdgeSpecV4[] = [],
): ThreeStageConversionLedgerV4 {
  const b0 = freezeVec6(unamplifiedBase.map((v) => Math.max(0, Number.isFinite(v) ? v : 0)));
  const accum = [0, 0, 0, 0, 0, 0];

  const s1 = runSingleConversionStage(b0, accum, edges.filter((e) => e.stage === 1));
  const s2 = runSingleConversionStage(s1.remainderOut, accum, edges.filter((e) => e.stage === 2));
  const s3 = runSingleConversionStage(s2.remainderOut, accum, edges.filter((e) => e.stage === 3), s1.remainderOut);

  const extra = [0, 0, 0, 0, 0, 0];
  for (const ex of extraAddedEdges) {
    if (!Number.isFinite(ex.ratio) || ex.ratio <= 0) continue;
    const i = ELEMENT_INDEX_V4[ex.from];
    const j = ELEMENT_INDEX_V4[ex.to];
    if (i === undefined || j === undefined) continue;
    extra[j] += b0[i] * ex.ratio;
  }

  const convertedIn = freezeVec6(accum);
  const extraAdded = freezeVec6(extra);
  const out = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < 6; k++) {
    out[k] = s3.remainderOut[k] + convertedIn[k] + extraAdded[k];
  }

  return {
    b0,
    r1: s1.remainderOut,
    r2: s2.remainderOut,
    r3: s3.remainderOut,
    convertedIn,
    extraAdded,
    bPrime: freezeVec6(out),
    wastedByStage: {
      stage1: s1.wasted,
      stage2: s2.wasted,
      stage3: s3.wasted,
    },
  };
}
