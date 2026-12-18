/**
 * PerpetualDusk V4 · Isolated 4-Stream Deterministic xorshift32 (13 / 17 / 5)
 * Zero-DOM, zero Math.random(), pure state transitions for bit-identical replay.
 */

import type { RngFourStreamsStateV4 } from '../contracts/index.js';

export type RngStreamKeyV4 = keyof RngFourStreamsStateV4;

const FALLBACK_NONZERO_SEED = 0x6d2b79f5;

export function sanitizeSeed32V4(seed: number): number {
  if (!Number.isFinite(seed)) return FALLBACK_NONZERO_SEED;
  const u = seed >>> 0;
  return u === 0 ? FALLBACK_NONZERO_SEED : u;
}

function mixSeed32(seed: number, salt: number): number {
  let z = (seed + salt) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  return z === 0 ? sanitizeSeed32V4(salt) : z;
}

export function createRngStreamsV4(masterSeed: number): RngFourStreamsStateV4 {
  const base = sanitizeSeed32V4(masterSeed);
  return Object.freeze({
    combatHitAndCrit: mixSeed32(base, 0x9e3779b9),
    triggerAndProc: mixSeed32(base, 0x517cc1b7),
    lootAndForge: mixSeed32(base, 0x94d049bb),
    encounterSpawn: mixSeed32(base, 0xbf58476d),
  });
}

export function stepXorshift32V4(state: number): { readonly value: number; readonly nextState: number } {
  let x = sanitizeSeed32V4(state);
  x ^= (x << 13) >>> 0;
  x ^= x >>> 17;
  x ^= (x << 5) >>> 0;
  const next = sanitizeSeed32V4(x >>> 0);
  return { value: next, nextState: next };
}

export function drawUint32V4(
  streams: RngFourStreamsStateV4,
  streamKey: RngStreamKeyV4,
): { readonly value: number; readonly streams: RngFourStreamsStateV4 } {
  const stepped = stepXorshift32V4(streams[streamKey]);
  return {
    value: stepped.value,
    streams: Object.freeze({
      ...streams,
      [streamKey]: stepped.nextState,
    }),
  };
}

export function drawCombatUint32V4(state: { rng: RngFourStreamsStateV4 }): number {
  const draw = drawUint32V4(state.rng, 'combatHitAndCrit');
  state.rng = draw.streams;
  return draw.value;
}

export function drawFloat01V4(
  streams: RngFourStreamsStateV4,
  streamKey: RngStreamKeyV4,
): { readonly value: number; readonly streams: RngFourStreamsStateV4 } {
  const drawn = drawUint32V4(streams, streamKey);
  return {
    value: drawn.value / 4294967296,
    streams: drawn.streams,
  };
}

export function rollChanceV4(
  streams: RngFourStreamsStateV4,
  streamKey: RngStreamKeyV4,
  probability: number,
): { readonly hit: boolean; readonly sample: number; readonly streams: RngFourStreamsStateV4 } {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(probability) ? probability : 0));
  const drawn = drawFloat01V4(streams, streamKey);
  return {
    hit: clamped > 0 && (clamped >= 1 || drawn.value < clamped),
    sample: drawn.value,
    streams: drawn.streams,
  };
}
