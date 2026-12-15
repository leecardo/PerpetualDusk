/**
 * PerpetualDusk V4 · Same-Kernel Sliced & Offline Progression Runner
 * Guarantees Slice Invariance Theorem: continuous N frames === arbitrary serialized slices
 * === headless Web Worker offline chunks (zero RNG drift when StageProjection is disabled).
 */

import { msToFramesCeilV4 } from '../foundation/breakpoints.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { stepFrameV4, type SimBattleWorldV4 } from './frameStepper.js';

export const DEFAULT_OFFLINE_SLICE_FRAMES_V4 = 2500;

export function serializeBattleWorldV4(world: SimBattleWorldV4): string {
  return JSON.stringify(world);
}

export function deserializeBattleWorldV4(rawJson: string): SimBattleWorldV4 {
  return JSON.parse(rawJson) as SimBattleWorldV4;
}

export function hashBattleWorldStateV4(world: SimBattleWorldV4): string {
  return sha256CanonicalV4(world);
}

export function runFramesContinuousV4(
  world: SimBattleWorldV4,
  frameCount: number,
  emitStageProjection = true,
): SimBattleWorldV4 {
  const n = Math.max(0, Math.floor(frameCount));
  for (let i = 0; i < n; i++) {
    stepFrameV4(world, { emitStageProjection });
  }
  return world;
}

export function runOfflineSlicedSameKernelV4(
  serializedInitialWorld: string,
  offlineDurationMs: number,
  sliceFrames = DEFAULT_OFFLINE_SLICE_FRAMES_V4,
): {
  readonly finalWorld: SimBattleWorldV4;
  readonly finalHash: string;
  readonly totalFramesSimulated: number;
  readonly slicesExecuted: number;
} {
  const totalFrames = msToFramesCeilV4(offlineDurationMs);
  const chunk = Math.max(1, Math.floor(sliceFrames));
  let remaining = totalFrames;
  let slicesExecuted = 0;
  let currentJson = serializedInitialWorld;

  while (remaining > 0) {
    const stepCount = Math.min(chunk, remaining);
    const sliceWorld = deserializeBattleWorldV4(currentJson);
    runFramesContinuousV4(sliceWorld, stepCount, false);
    currentJson = serializeBattleWorldV4(sliceWorld);
    remaining -= stepCount;
    slicesExecuted += 1;
  }

  const finalWorld = deserializeBattleWorldV4(currentJson);
  return {
    finalWorld,
    finalHash: hashBattleWorldStateV4(finalWorld),
    totalFramesSimulated: totalFrames,
    slicesExecuted,
  };
}
