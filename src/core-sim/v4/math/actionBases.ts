/**
 * PerpetualDusk V4 · Five Isolated Action Bases (W / S / B / K / C)
 * Enforces strict cross-hand & cross-part isolation (V4-M01, V4-M02, V4-M03).
 */

import type { BaseKindV4, ElementV4, Vec6 } from '../contracts/index.js';
import { ELEMENT_INDEX_V4, ZERO_VEC6 } from '../contracts/index.js';
import { computeAttackFramesV4, computeCastFramesV4 } from '../foundation/breakpoints.js';

export interface WeaponHandSnapshotV4 {
  readonly basePhys: number;
  readonly localEd: number;
  readonly localFlat?: Vec6;
  readonly localIasPct?: number;
  readonly localCritChance?: number;
  readonly baseAttackFrames?: number;
}

export interface ShieldBaseSnapshotV4 {
  readonly shieldBasePhys: number;
  readonly localShieldEd: number;
  readonly shieldFlat?: Vec6;
  readonly baseShieldFrames?: number;
}

export interface BootBaseSnapshotV4 {
  readonly bootBasePhys: number;
  readonly localBootEd: number;
  readonly bootFlat?: Vec6;
  readonly baseKickFrames?: number;
}

export interface ClawBodySnapshotV4 {
  readonly level: number;
  readonly bodyBaseOverride?: number;
  readonly bodyScale?: number;
  readonly bodyFlat?: Vec6;
  readonly baseMorphFrames?: number;
}

export interface ActorSourceContextV4 {
  readonly level: number;
  readonly mainHand?: WeaponHandSnapshotV4;
  readonly offHand?: WeaponHandSnapshotV4;
  readonly shield?: ShieldBaseSnapshotV4;
  readonly boots?: BootBaseSnapshotV4;
  readonly clawBody?: ClawBodySnapshotV4;
  readonly globalIasPct?: number;
  readonly globalFcrPct?: number;
}

export interface ResolvedActionBaseV4 {
  readonly baseKind: BaseKindV4;
  readonly baseVector: Vec6;
  readonly actionFrames: number;
  readonly baseCritChance: number;
}

function addPhysAndFlat(physAmount: number, flat?: Vec6): Vec6 {
  const f = flat ?? ZERO_VEC6;
  return Object.freeze([
    Math.max(0, physAmount) + (f[0] || 0),
    f[1] || 0,
    f[2] || 0,
    f[3] || 0,
    f[4] || 0,
    f[5] || 0,
  ]) as Vec6;
}

export function resolveIsolatedActionBaseV4(
  baseKind: BaseKindV4,
  ctx: ActorSourceContextV4,
  options: {
    readonly activeHand?: 'main' | 'off';
    readonly nativeSpellElement?: ElementV4;
    readonly spellBaseOverride?: number;
    readonly baseCastFrames?: number;
  } = {},
): ResolvedActionBaseV4 {
  const globalIas = ctx.globalIasPct ?? 0;

  if (baseKind === 'W') {
    const hand = options.activeHand === 'off' ? ctx.offHand : ctx.mainHand;
    if (!hand) {
      return { baseKind: 'W', baseVector: ZERO_VEC6, actionFrames: computeAttackFramesV4(12, globalIas), baseCritChance: 0.05 };
    }
    const phys = Math.max(0, hand.basePhys) * (1 + Math.max(0, hand.localEd));
    const applicableIas = globalIas + (hand.localIasPct ?? 0);
    return {
      baseKind: 'W',
      baseVector: addPhysAndFlat(phys, hand.localFlat),
      actionFrames: computeAttackFramesV4(hand.baseAttackFrames ?? 11, applicableIas),
      baseCritChance: hand.localCritChance ?? 0.05,
    };
  }

  if (baseKind === 'S') {
    const L = Math.max(1, Math.min(99, Math.floor(ctx.level)));
    const scalar = options.spellBaseOverride ?? (24 + 4.5 * (L - 1));
    const elemIdx = ELEMENT_INDEX_V4[options.nativeSpellElement ?? 'magic'];
    const arr = [0, 0, 0, 0, 0, 0];
    arr[elemIdx] = Math.max(0, scalar);
    return {
      baseKind: 'S',
      baseVector: Object.freeze(arr) as Vec6,
      actionFrames: computeCastFramesV4(options.baseCastFrames ?? 14, ctx.globalFcrPct ?? 0),
      baseCritChance: 0.05,
    };
  }

  if (baseKind === 'B') {
    const sh = ctx.shield;
    if (!sh) {
      return { baseKind: 'B', baseVector: ZERO_VEC6, actionFrames: computeAttackFramesV4(12, globalIas), baseCritChance: 0.05 };
    }
    const phys = Math.max(0, sh.shieldBasePhys) * (1 + Math.max(0, sh.localShieldEd));
    return {
      baseKind: 'B',
      baseVector: addPhysAndFlat(phys, sh.shieldFlat),
      actionFrames: computeAttackFramesV4(sh.baseShieldFrames ?? 11, globalIas),
      baseCritChance: 0.05,
    };
  }

  if (baseKind === 'K') {
    const bt = ctx.boots;
    if (!bt) {
      return { baseKind: 'K', baseVector: ZERO_VEC6, actionFrames: computeAttackFramesV4(10, globalIas), baseCritChance: 0.05 };
    }
    const phys = Math.max(0, bt.bootBasePhys) * (1 + Math.max(0, bt.localBootEd));
    return {
      baseKind: 'K',
      baseVector: addPhysAndFlat(phys, bt.bootFlat),
      actionFrames: computeAttackFramesV4(bt.baseKickFrames ?? 10, globalIas),
      baseCritChance: 0.05,
    };
  }

  // BaseKind 'C' (Claw / Shapeshift Body — strictly ignores held weapon/staff local flat, ED, IAS, FCR)
  const L = Math.max(1, Math.min(99, Math.floor(ctx.clawBody?.level ?? ctx.level)));
  const rawBody = ctx.clawBody?.bodyBaseOverride ?? (20 + 4.2 * (L - 1));
  const phys = Math.max(0, rawBody) * (1 + Math.max(0, ctx.clawBody?.bodyScale ?? 0));
  return {
    baseKind: 'C',
    baseVector: addPhysAndFlat(phys, ctx.clawBody?.bodyFlat),
    actionFrames: computeAttackFramesV4(ctx.clawBody?.baseMorphFrames ?? 9, globalIas),
    baseCritChance: 0.05,
  };
}
