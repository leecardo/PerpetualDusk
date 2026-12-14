/**
 * Isolated Deterministic PRNG & Same-Frame Ordering (`src/core-sim/v3/rng.ts`)
 * Implements ARCHITECTURE.md §契约:
 *  - xorshift32 with non-zero seed, shifts 13 / 17 / 5, unsigned 32-bit step, output / 2^32
 *  - Isolated streams for `combat`, `loot`, `workshop` with fixed algo version, seed, and cursor
 *  - VFX/previews never consume logical streams
 *  - Same-frame ordering strictly by (frame, phase, unitId, creationOrder) without localeCompare or object iteration order
 */

import { compareCodePointsV3 } from './cryptoSha256';
import {
  IsolatedRngSnapshotV3,
  RngStreamSnapshotV3,
  SameFramePhaseV3,
  V3_RNG_ALGO_VERSION,
} from './types';

const TWO_POW_32 = 4294967296;

export class Xorshift32StreamV3 {
  readonly algo = V3_RNG_ALGO_VERSION;
  readonly initialSeed: number;
  private _state: number;
  private _cursor: number;

  constructor(seed: number, state?: number, cursor = 0) {
    if (typeof seed !== 'number' || !Number.isFinite(seed) || !Number.isInteger(seed)) {
      throw new Error(`[V3 RNG] Seed must be a finite integer, got ${String(seed)}`);
    }
    const uSeed = seed >>> 0;
    if (uSeed === 0) {
      throw new Error('[V3 RNG] xorshift32 requires a non-zero 32-bit unsigned seed');
    }
    this.initialSeed = uSeed;
    const uState = state !== undefined ? (state >>> 0) : uSeed;
    if (uState === 0) {
      throw new Error('[V3 RNG] xorshift32 internal state cannot be zero');
    }
    if (!Number.isInteger(cursor) || cursor < 0) {
      throw new Error(`[V3 RNG] Invalid cursor: ${String(cursor)}`);
    }
    this._state = uState;
    this._cursor = cursor;
  }

  get state(): number {
    return this._state;
  }

  get cursor(): number {
    return this._cursor;
  }

  nextUint32(): number {
    let x = this._state >>> 0;
    x = (x ^ ((x << 13) >>> 0)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ ((x << 5) >>> 0)) >>> 0;
    this._state = x >>> 0;
    this._cursor += 1;
    return this._state;
  }

  /** Returns float in (0, 1) via uint32 / 2^32 per ARCHITECTURE.md */
  nextFloat(): number {
    return this.nextUint32() / TWO_POW_32;
  }

  /** Uniform integer in [min, max] inclusive */
  nextIntInclusive(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error(`[V3 RNG] Invalid integer range [${min}, ${max}]`);
    }
    const span = max - min + 1;
    if (span === 1) return min;
    return min + Math.floor(this.nextFloat() * span);
  }

  clone(): Xorshift32StreamV3 {
    return new Xorshift32StreamV3(this.initialSeed, this._state, this._cursor);
  }

  snapshot(): RngStreamSnapshotV3 {
    return {
      algo: V3_RNG_ALGO_VERSION,
      initialSeed: this.initialSeed,
      state: this._state,
      cursor: this._cursor,
    };
  }

  static fromSnapshot(snap: RngStreamSnapshotV3): Xorshift32StreamV3 {
    if (!snap || snap.algo !== V3_RNG_ALGO_VERSION) {
      throw new Error(`[V3 RNG] Unsupported RNG algorithm version: ${String(snap?.algo)}`);
    }
    return new Xorshift32StreamV3(snap.initialSeed, snap.state, snap.cursor);
  }
}

function deriveSubSeed(masterSeed: number, salt: number): number {
  const u = ((masterSeed >>> 0) ^ (salt >>> 0)) >>> 0;
  return u === 0 ? (salt >>> 0) : u;
}

export class IsolatedRngBankV3 {
  readonly combat: Xorshift32StreamV3;
  readonly loot: Xorshift32StreamV3;
  readonly workshop: Xorshift32StreamV3;

  constructor(
    combat: Xorshift32StreamV3,
    loot: Xorshift32StreamV3,
    workshop: Xorshift32StreamV3
  ) {
    this.combat = combat;
    this.loot = loot;
    this.workshop = workshop;
  }

  static fromMasterSeed(masterSeed: number): IsolatedRngBankV3 {
    if (typeof masterSeed !== 'number' || !Number.isInteger(masterSeed) || (masterSeed >>> 0) === 0) {
      throw new Error(`[V3 RNG] Master seed must be a non-zero integer, got ${String(masterSeed)}`);
    }
    return new IsolatedRngBankV3(
      new Xorshift32StreamV3(deriveSubSeed(masterSeed, 0x9e3779b9)),
      new Xorshift32StreamV3(deriveSubSeed(masterSeed, 0x85ebca6b)),
      new Xorshift32StreamV3(deriveSubSeed(masterSeed, 0xc2b2ae35))
    );
  }

  static fromSnapshot(snap: IsolatedRngSnapshotV3): IsolatedRngBankV3 {
    if (!snap || typeof snap !== 'object') {
      throw new Error('[V3 RNG] Missing isolated RNG bank snapshot');
    }
    return new IsolatedRngBankV3(
      Xorshift32StreamV3.fromSnapshot(snap.combat),
      Xorshift32StreamV3.fromSnapshot(snap.loot),
      Xorshift32StreamV3.fromSnapshot(snap.workshop)
    );
  }

  cloneForPreview(): IsolatedRngBankV3 {
    return new IsolatedRngBankV3(
      this.combat.clone(),
      this.loot.clone(),
      this.workshop.clone()
    );
  }

  snapshot(): IsolatedRngSnapshotV3 {
    return {
      combat: this.combat.snapshot(),
      loot: this.loot.snapshot(),
      workshop: this.workshop.snapshot(),
    };
  }
}

export interface SchedulableFrameEntryV3 {
  frame: number;
  phase: SameFramePhaseV3;
  unitId: string;
  creationOrder: number;
}

/**
 * Deterministic event/task ordering per ARCHITECTURE.md §契约:
 * Same frame sorted strictly by (phase, unitId code-point order, creationOrder).
 */
export function compareScheduledEntriesV3<T extends SchedulableFrameEntryV3>(a: T, b: T): number {
  if (a.frame !== b.frame) return a.frame - b.frame;
  if (a.phase !== b.phase) return a.phase - b.phase;
  const unitCmp = compareCodePointsV3(a.unitId, b.unitId);
  if (unitCmp !== 0) return unitCmp;
  return a.creationOrder - b.creationOrder;
}

export function sortScheduledEntriesDeterministicV3<T extends SchedulableFrameEntryV3>(items: readonly T[]): T[] {
  return [...items].sort(compareScheduledEntriesV3);
}
