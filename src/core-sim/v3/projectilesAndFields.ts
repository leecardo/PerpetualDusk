/**
 * V3 Multi-Projectile Batch Derivation Engine (64-Collision Budget) & Persistent Ground Fields
 * (`src/core-sim/v3/projectilesAndFields.ts`)
 *
 * Implements Q45, Q46, Q122 across BUILD_V3_COMBAT.md and COMBAT.md §投射物与事件预算 (`D09`):
 *  - Projectile Batch:
 *      * 1 launch = 1 batch, max 9 initial projectiles (`最多9初弹`)
 *      * Initial target assignment sorted strictly by `(rayDistance, angleDiff, unitId)` across unhit enemies
 *      * At most 1 primary hit (`1.0x`) per enemy per batch (`同批对每敌一次主命中`); excess initial projectiles
 *        without Special Scatter authorization fizzle (`无目标失效`)
 *      * Post-hit sequential priority:
 *          1. Pierce (`穿刺`): forward enemy exists & pierce roll passes, up to `3` pierces (`最多3`)
 *          2. Else Chain (`连锁`): nearest unvisited living enemy within `3` grids (`(dist, unitId)`),
 *             up to `3` hops, each hop `×0.8` (`最多3跳，每跳×.8`)
 *          3. Else Split (`分裂`): `generation === 0`, up to `4` children (`≤4子、1代、各×.5`), inheriting
 *             already-spent pierce/chain budget and forbidden from re-splitting (`子继承已花预算不能再分裂`)
 *          4. Finally Return (`折返`): once along original path (`原路径、每敌一次×.4`), terminating derivation (`折返终止派生`)
 *      * Hard cap `64` collisions per batch (`每批最多64碰撞`)
 *      * Special Scatter (`特殊散射`): same target max `2` extra hits at `×0.25` each, sharing the `2`-extra-hits
 *        per-target quota with Return (`特殊散射同目标额外≤2次各×.25，和折返共用两次额外额`)
 *  - Persistent Fields (`持续场`):
 *      * Default cap `2` per skill (`持续场同技能默认2个、超限换最旧`)
 *      * First tick occurs strictly 1 period after placement (`首次在一周期后`, `t0 + period`)
 *      * Strict half-open interval `[startFrame, endFrame)`: NO hit on expiration endpoint (`期限端点不再直击`)
 *      * Same frame, same target hit by multiple fields: max `2` fields take effect, 2nd field `×0.5` (`同帧同目标最多2场，第二场×.5`)
 */

import { calcPeriodicIntervalFramesV3 } from './breakpoints';
import { compareCodePointsV3 } from './cryptoSha256';
import { Xorshift32StreamV3 } from './rng';
import { DamageFormTagV3 } from './types';

export const MAX_INITIAL_PROJECTILES_PER_BATCH_V3 = 9 as const;
export const MAX_PIERCE_COUNT_V3 = 3 as const;
export const MAX_CHAIN_HOPS_V3 = 3 as const;
export const CHAIN_MAX_RANGE_GRIDS_V3 = 3 as const;
export const CHAIN_HOP_DAMAGE_MULT_V3 = 0.80 as const;
export const MAX_SPLIT_CHILDREN_V3 = 4 as const;
export const SPLIT_CHILD_DAMAGE_MULT_V3 = 0.50 as const;
export const RETURN_HIT_DAMAGE_MULT_V3 = 0.40 as const;
export const SPECIAL_SCATTER_DAMAGE_MULT_V3 = 0.25 as const;
export const MAX_SHARED_EXTRA_HITS_PER_TARGET_V3 = 2 as const;
export const MAX_BATCH_COLLISIONS_V3 = 64 as const;

export const DEFAULT_FIELD_CAP_PER_SKILL_V3 = 2 as const;
export const MAX_SAME_FRAME_FIELDS_ON_TARGET_V3 = 2 as const;
export const SECOND_FIELD_OVERLAP_MULT_V3 = 0.50 as const;

export interface ProjectileSpatialTargetV3 {
  targetId: string;
  x: number;
  y: number;
  isAlive: () => boolean;
}

export type ProjectileHitStageV3 =
  | 'primary'
  | 'pierce'
  | 'chain'
  | 'split'
  | 'special_scatter'
  | 'return';

export interface ProjectileCollisionRecordV3 {
  collisionIndex: number;
  projectileIndex: number;
  generation: 0 | 1;
  stage: ProjectileHitStageV3;
  targetId: string;
  segmentWeight: number;
  extraFormTags: DamageFormTagV3[];
}

export interface ProjectileBatchConfigV3 {
  batchId: string;
  originX?: number;
  originY?: number;
  aimAngleRad?: number;
  requestedProjectileCount: number;
  /** Effective pierce chance ratio in `[0, 1]` */
  pierceChanceRatio?: number;
  /** Max pierces allowed on this projectile skill (clamped to `0..3`, defaults to 3 if pierceChance > 0 else 0) */
  maxPierces?: number;
  /** Chain hops granted (`0..3`) */
  chainCount?: number;
  /** Split child count granted (`0..4`) */
  splitCount?: number;
  /** Extra split branches retained ONLY after >= 1 chain hop (`7B-K1: 连锁后仍留1分支`) */
  extraSplitAfterChain?: number;
  /** Whether projectile returns along original path once (`折返`) */
  returnAuthorized?: boolean;
  /** Whether excess initial projectiles or unallocated split branches can concentrate onto same target (`特殊散射` / `7B-R 回锋`) */
  specialScatterAuthorized?: boolean;
  /** Whether projectile tracks targets; if false and assigned initial target died after release, non-homing projectile fizzles */
  isHoming?: boolean;
  /** Optional target status snapshot at release: if targetId is in `deadAfterReleaseSet` and `!isHoming`, initial arrow fizzles */
  deadAfterReleaseTargetIds?: ReadonlySet<string>;
  rng?: Xorshift32StreamV3;
  /** Deterministic pierce roll override in `[0, 1)` */
  fixedPierceRoll?: number;
  /** Optional hook executed synchronously on each collision so lethal hits update `isAlive()` mid-batch */
  onCollision?: (collision: ProjectileCollisionRecordV3) => void;
}

export interface ProjectileBatchResolutionResultV3 {
  batchId: string;
  initialProjectilesLaunched: number;
  initialProjectilesClampedOverflow: number;
  collisions: ProjectileCollisionRecordV3[];
  totalCollisions: number;
  budgetExhaustedAt64: boolean;
  fizzledInitialCount: number;
  unusedSplitBranchesCount: number;
  hitsPerTarget: Record<
    string,
    {
      primaryHits: number;
      extraScatterHits: number;
      returnHits: number;
      derivationHits: number;
      weights: number[];
    }
  >;
}

function dist2D(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

function normalizeAngleDiff(angleA: number, angleB: number): number {
  let diff = Math.abs(angleA - angleB) % (2 * Math.PI);
  if (diff > Math.PI) diff = 2 * Math.PI - diff;
  return diff;
}

/**
 * Resolves a complete multi-projectile batch under strict 64-collision budget and sequential derivation rules.
 */
export function resolveProjectileBatchV3(
  config: ProjectileBatchConfigV3,
  targets: readonly ProjectileSpatialTargetV3[]
): ProjectileBatchResolutionResultV3 {
  const originX = config.originX ?? 0;
  const originY = config.originY ?? 0;
  const aimAngle = config.aimAngleRad ?? 0;

  const rawReq = Math.max(0, Math.floor(config.requestedProjectileCount));
  const initialCount = Math.min(MAX_INITIAL_PROJECTILES_PER_BATCH_V3, rawReq);
  const initialOverflow = Math.max(0, rawReq - MAX_INITIAL_PROJECTILES_PER_BATCH_V3);

  const effPierceChance = Math.min(1, Math.max(0, config.pierceChanceRatio ?? 0));
  const maxPiercesCap = Math.min(
    MAX_PIERCE_COUNT_V3,
    Math.max(0, Math.floor(config.maxPierces ?? (effPierceChance > 0 ? MAX_PIERCE_COUNT_V3 : 0)))
  );
  const maxChainCap = Math.min(MAX_CHAIN_HOPS_V3, Math.max(0, Math.floor(config.chainCount ?? 0)));
  const splitCap = Math.min(MAX_SPLIT_CHILDREN_V3, Math.max(0, Math.floor(config.splitCount ?? 0)));
  const returnAuthorized = Boolean(config.returnAuthorized);
  const scatterAuthorized = Boolean(config.specialScatterAuthorized);
  const isHoming = Boolean(config.isHoming);

  const collisions: ProjectileCollisionRecordV3[] = [];
  let budgetExhaustedAt64 = false;
  let fizzledInitialCount = 0;
  let unusedSplitBranchesCount = 0;

  const hitsPerTarget: ProjectileBatchResolutionResultV3['hitsPerTarget'] = {};
  const ensureTargetLedger = (tid: string) => {
    if (!hitsPerTarget[tid]) {
      hitsPerTarget[tid] = {
        primaryHits: 0,
        extraScatterHits: 0,
        returnHits: 0,
        derivationHits: 0,
        weights: [],
      };
    }
    return hitsPerTarget[tid];
  };

  // Shared 2-extra-hits quota per target across Special Scatter (x0.25) and Return (x0.4, max 1 return/target)
  const sharedExtraQuotaUsed = new Map<string, number>();
  const returnHitUsedOnTarget = new Set<string>();
  const primaryHitTargets = new Set<string>();

  const recordCollision = (
    projIdx: number,
    gen: 0 | 1,
    stage: ProjectileHitStageV3,
    targetId: string,
    weight: number,
    extraTags: DamageFormTagV3[]
  ): boolean => {
    if (collisions.length >= MAX_BATCH_COLLISIONS_V3) {
      budgetExhaustedAt64 = true;
      return false;
    }
    const rec: ProjectileCollisionRecordV3 = {
      collisionIndex: collisions.length,
      projectileIndex: projIdx,
      generation: gen,
      stage,
      targetId,
      segmentWeight: weight,
      extraFormTags: extraTags,
    };
    collisions.push(rec);
    const ledger = ensureTargetLedger(targetId);
    ledger.weights.push(weight);
    if (stage === 'primary') ledger.primaryHits += 1;
    else if (stage === 'special_scatter') ledger.extraScatterHits += 1;
    else if (stage === 'return') ledger.returnHits += 1;
    else ledger.derivationHits += 1;

    if (config.onCollision) {
      config.onCollision(rec);
    }
    if (collisions.length >= MAX_BATCH_COLLISIONS_V3) {
      // Mark exhausted only if another collision is attempted later; handled at top of recordCollision
    }
    return true;
  };

  const drawPierceRoll = (): number => {
    if (config.fixedPierceRoll !== undefined) return config.fixedPierceRoll;
    return config.rng ? config.rng.nextFloat() : 0.999;
  };

  // Sort candidate targets for initial launch by (rayDistance ascending, angleDiff ascending, unitId code-point)
  const sortedInitialTargets = [...targets]
    .filter(t => t.isAlive() || Boolean(config.deadAfterReleaseTargetIds?.has(t.targetId)))
    .map(t => {
      const dist = dist2D(originX, originY, t.x, t.y);
      const ang = dist > 1e-12 ? Math.atan2(t.y - originY, t.x - originX) : aimAngle;
      const angleDiff = normalizeAngleDiff(ang, aimAngle);
      return { target: t, dist, angleDiff };
    })
    .sort((a, b) => {
      if (Math.abs(a.dist - b.dist) > 1e-9) return a.dist - b.dist;
      if (Math.abs(a.angleDiff - b.angleDiff) > 1e-9) return a.angleDiff - b.angleDiff;
      return compareCodePointsV3(a.target.targetId, b.target.targetId);
    });

  interface FlightState {
    projIdx: number;
    generation: 0 | 1;
    currentTarget: ProjectileSpatialTargetV3;
    currentWeight: number;
    piercesSpent: number;
    chainsSpent: number;
    visitedIds: Set<string>;
    forwardPathTargets: ProjectileSpatialTargetV3[];
    inheritedFormTags: DamageFormTagV3[];
  }

  // Recursive/iterative forward derivation for a single projectile after landing a hit
  const advanceDerivationAfterHit = (state: FlightState): void => {
    if (collisions.length >= MAX_BATCH_COLLISIONS_V3) {
      budgetExhaustedAt64 = true;
      return;
    }

    const curDistFromOrigin = dist2D(originX, originY, state.currentTarget.x, state.currentTarget.y);
    const curAng =
      curDistFromOrigin > 1e-12
        ? Math.atan2(state.currentTarget.y - originY, state.currentTarget.x - originX)
        : aimAngle;

    // 1. Priority 1: Pierce ("命中后能向前且通过穿刺判定则穿（最多3）")
    if (state.piercesSpent < maxPiercesCap && effPierceChance > 0) {
      const forwardCandidates = targets
        .filter(t => t.isAlive() && !state.visitedIds.has(t.targetId))
        .map(t => {
          const d = dist2D(originX, originY, t.x, t.y);
          const ang = d > 1e-12 ? Math.atan2(t.y - originY, t.x - originX) : curAng;
          const angDiff = normalizeAngleDiff(ang, curAng);
          return { target: t, d, angDiff };
        })
        .filter(c => c.d > curDistFromOrigin + 1e-9 && c.angDiff <= Math.PI / 3 + 1e-9)
        .sort((a, b) => {
          if (Math.abs(a.d - b.d) > 1e-9) return a.d - b.d;
          if (Math.abs(a.angDiff - b.angDiff) > 1e-9) return a.angDiff - b.angDiff;
          return compareCodePointsV3(a.target.targetId, b.target.targetId);
        });

      if (forwardCandidates.length > 0 && drawPierceRoll() < effPierceChance) {
        const nextT = forwardCandidates[0].target;
        state.piercesSpent += 1;
        state.visitedIds.add(nextT.targetId);
        state.forwardPathTargets.push(nextT);
        state.currentTarget = nextT;
        const ok = recordCollision(
          state.projIdx,
          state.generation,
          'pierce',
          nextT.targetId,
          state.currentWeight,
          [...state.inheritedFormTags]
        );
        if (!ok) return;
        advanceDerivationAfterHit(state);
        return;
      }
    }

    // 2. Priority 2: Chain ("否则3格内寻未访最近敌连锁（最多3跳，每跳×.8）")
    if (state.chainsSpent < maxChainCap) {
      const chainCandidates = targets
        .filter(t => t.isAlive() && !state.visitedIds.has(t.targetId))
        .map(t => ({
          target: t,
          hopDist: dist2D(state.currentTarget.x, state.currentTarget.y, t.x, t.y),
        }))
        .filter(c => c.hopDist <= CHAIN_MAX_RANGE_GRIDS_V3 + 1e-9)
        .sort((a, b) => {
          if (Math.abs(a.hopDist - b.hopDist) > 1e-9) return a.hopDist - b.hopDist;
          return compareCodePointsV3(a.target.targetId, b.target.targetId);
        });

      if (chainCandidates.length > 0) {
        const nextT = chainCandidates[0].target;
        state.chainsSpent += 1;
        state.visitedIds.add(nextT.targetId);
        state.forwardPathTargets.push(nextT);
        state.currentTarget = nextT;
        state.currentWeight *= CHAIN_HOP_DAMAGE_MULT_V3;
        const nextTags: DamageFormTagV3[] = state.inheritedFormTags.includes('chain')
          ? [...state.inheritedFormTags]
          : [...state.inheritedFormTags, 'chain'];
        state.inheritedFormTags = nextTags;
        const ok = recordCollision(
          state.projIdx,
          state.generation,
          'chain',
          nextT.targetId,
          state.currentWeight,
          nextTags
        );
        if (!ok) return;
        advanceDerivationAfterHit(state);
        return;
      }
    }

    // 3. Priority 3: Split ("否则分裂（≤4子、1代、各×.5）... 子继承已花预算不能再分裂")
    let splitDispatchedAny = false;
    const effectiveSplitCap = Math.min(
      MAX_SPLIT_CHILDREN_V3,
      splitCap + (state.chainsSpent > 0 ? Math.max(0, Math.floor(config.extraSplitAfterChain ?? 0)) : 0)
    );
    if (state.generation === 0 && effectiveSplitCap > 0) {
      const otherCandidates = targets
        .filter(t => t.isAlive() && !state.visitedIds.has(t.targetId))
        .map(t => ({
          target: t,
          d: dist2D(state.currentTarget.x, state.currentTarget.y, t.x, t.y),
        }))
        .sort((a, b) => {
          if (Math.abs(a.d - b.d) > 1e-9) return a.d - b.d;
          return compareCodePointsV3(a.target.targetId, b.target.targetId);
        });

      let branchesUsed = 0;
      const childQueue: FlightState[] = [];

      for (let cIdx = 0; cIdx < effectiveSplitCap && cIdx < otherCandidates.length; cIdx++) {
        const childTarget = otherCandidates[cIdx].target;
        const childTags: DamageFormTagV3[] = state.inheritedFormTags.includes('split')
          ? [...state.inheritedFormTags]
          : [...state.inheritedFormTags, 'split'];
        const childWeight = state.currentWeight * SPLIT_CHILD_DAMAGE_MULT_V3;
        const ok = recordCollision(
          state.projIdx,
          1,
          'split',
          childTarget.targetId,
          childWeight,
          childTags
        );
        branchesUsed += 1;
        splitDispatchedAny = true;
        if (!ok) return;

        const childVisited = new Set(state.visitedIds);
        childVisited.add(childTarget.targetId);
        childQueue.push({
          projIdx: state.projIdx,
          generation: 1,
          currentTarget: childTarget,
          currentWeight: childWeight,
          // Child inherits already-spent pierce & chain budget and generation=1 forbids re-splitting!
          piercesSpent: state.piercesSpent,
          chainsSpent: state.chainsSpent,
          visitedIds: childVisited,
          forwardPathTargets: [...state.forwardPathTargets, childTarget],
          inheritedFormTags: childTags,
        });
      }

      // Remaining unused split branches: if specialScatterAuthorized (e.g. 7B-R 回锋), up to 2 extra hits at x0.25 on current target!
      const remainingBranches = effectiveSplitCap - branchesUsed;
      if (remainingBranches > 0) {
        if (scatterAuthorized && state.currentTarget.isAlive()) {
          let concentrated = 0;
          for (let b = 0; b < remainingBranches; b++) {
            const usedExtra = sharedExtraQuotaUsed.get(state.currentTarget.targetId) ?? 0;
            if (usedExtra >= MAX_SHARED_EXTRA_HITS_PER_TARGET_V3) break;
            sharedExtraQuotaUsed.set(state.currentTarget.targetId, usedExtra + 1);
            concentrated += 1;
            const ok = recordCollision(
              state.projIdx,
              1,
              'special_scatter',
              state.currentTarget.targetId,
              state.currentWeight * SPECIAL_SCATTER_DAMAGE_MULT_V3,
              [...state.inheritedFormTags, 'split']
            );
            if (!ok) return;
          }
          unusedSplitBranchesCount += remainingBranches - concentrated;
        } else {
          unusedSplitBranchesCount += remainingBranches;
        }
      }

      for (const child of childQueue) {
        advanceDerivationAfterHit(child);
        if (collisions.length >= MAX_BATCH_COLLISIONS_V3) {
          budgetExhaustedAt64 = true;
          return;
        }
      }
    }

    // 4. Finally Return ("最后折返一次（原路径、每敌一次×.4）... 折返终止派生；和折返共用两次额外额")
    if (!splitDispatchedAny && returnAuthorized) {
      const reversedPath = [...state.forwardPathTargets].reverse();
      for (const pathTarget of reversedPath) {
        if (!pathTarget.isAlive()) continue;
        if (returnHitUsedOnTarget.has(pathTarget.targetId)) continue;
        const usedExtra = sharedExtraQuotaUsed.get(pathTarget.targetId) ?? 0;
        if (usedExtra >= MAX_SHARED_EXTRA_HITS_PER_TARGET_V3) continue;

        returnHitUsedOnTarget.add(pathTarget.targetId);
        sharedExtraQuotaUsed.set(pathTarget.targetId, usedExtra + 1);
        const retTags: DamageFormTagV3[] = state.inheritedFormTags.includes('return')
          ? [...state.inheritedFormTags]
          : [...state.inheritedFormTags, 'return'];
        const ok = recordCollision(
          state.projIdx,
          state.generation,
          'return',
          pathTarget.targetId,
          state.currentWeight * RETURN_HIT_DAMAGE_MULT_V3,
          retTags
        );
        if (!ok) return;
      }
    }
  };

  // Launch initial projectiles 0 .. initialCount - 1
  let unhitCursor = 0;
  for (let pIdx = 0; pIdx < initialCount; pIdx++) {
    if (collisions.length >= MAX_BATCH_COLLISIONS_V3) {
      budgetExhaustedAt64 = true;
      break;
    }

    // Find next unhit target in sorted ray order
    let chosen: ProjectileSpatialTargetV3 | null = null;
    let fizzledOnDeadTarget = false;
    while (unhitCursor < sortedInitialTargets.length) {
      const cand = sortedInitialTargets[unhitCursor++].target;
      if (primaryHitTargets.has(cand.targetId)) continue;

      // Check post-release target death rule ("释放后目标死亡，非追踪弹作废")
      if (config.deadAfterReleaseTargetIds?.has(cand.targetId) || !cand.isAlive()) {
        if (!isHoming) {
          // Non-homing arrow assigned to dead target fizzles immediately!
          chosen = null;
          fizzledOnDeadTarget = true;
          fizzledInitialCount += 1;
          break;
        }
        continue;
      }
      chosen = cand;
      break;
    }

    if (fizzledOnDeadTarget) {
      continue;
    }

    if (chosen) {
      primaryHitTargets.add(chosen.targetId);
      const ok = recordCollision(pIdx, 0, 'primary', chosen.targetId, 1.0, ['projectile']);
      if (!ok) break;
      const visited = new Set<string>([chosen.targetId]);
      advanceDerivationAfterHit({
        projIdx: pIdx,
        generation: 0,
        currentTarget: chosen,
        currentWeight: 1.0,
        piercesSpent: 0,
        chainsSpent: 0,
        visitedIds: visited,
        forwardPathTargets: [chosen],
        inheritedFormTags: ['projectile'],
      });
    } else if (
      scatterAuthorized &&
      // Excess initial projectile when Special Scatter is authorized can hit nearest living target up to 2 extra times at x0.25!
      sortedInitialTargets.some(t => t.target.isAlive())
    ) {
      const fallback = sortedInitialTargets.find(
        t =>
          t.target.isAlive() &&
          (sharedExtraQuotaUsed.get(t.target.targetId) ?? 0) < MAX_SHARED_EXTRA_HITS_PER_TARGET_V3
      );
      if (fallback) {
        const tid = fallback.target.targetId;
        sharedExtraQuotaUsed.set(tid, (sharedExtraQuotaUsed.get(tid) ?? 0) + 1);
        const ok = recordCollision(
          pIdx,
          0,
          'special_scatter',
          tid,
          SPECIAL_SCATTER_DAMAGE_MULT_V3,
          ['projectile']
        );
        if (!ok) break;
      } else {
        fizzledInitialCount += 1;
      }
    } else {
      // Excess initial projectile with no unhit living target and no overlap authorization fizzles
      fizzledInitialCount += 1;
    }
  }

  return {
    batchId: config.batchId,
    initialProjectilesLaunched: initialCount,
    initialProjectilesClampedOverflow: initialOverflow,
    collisions,
    totalCollisions: collisions.length,
    budgetExhaustedAt64,
    fizzledInitialCount,
    unusedSplitBranchesCount,
    hitsPerTarget,
  };
}

// ==================== Persistent Ground Fields (`持续场`, Q46, COMBAT.md §投射物与事件预算) ====================

export interface PersistentFieldInstanceV3 {
  fieldId: string;
  skillId: string;
  actorId: string;
  ownerId: string;
  creationOrder: number;
  startFrame: number;
  /** Half-open `[startFrame, endFrame)`: strictly NO hit when `currentFrame >= endFrame`! */
  endFrame: number;
  periodFrames: number;
  /** First hit at `startFrame + periodFrames` ("首次在一周期后") */
  nextTickFrame: number;
  x: number;
  y: number;
  radiusGrids: number;
  maxTargetsPerTick: number;
  isTracking: boolean;
  trackingTargetId: string | null;
}

export class PersistentFieldManagerV3 {
  private _fields: PersistentFieldInstanceV3[] = [];
  private _nextCreationOrder = 1;

  get activeFields(): readonly PersistentFieldInstanceV3[] {
    return this._fields;
  }

  /**
   * Places a persistent field, evicting the oldest active field of the same `(ownerId, skillId)` if over cap.
   */
  placeField(params: {
    fieldId: string;
    skillId: string;
    actorId: string;
    ownerId: string;
    currentFrame: number;
    baseDurationFrames: number;
    fieldDurationIncRatio?: number;
    basePeriodFrames: number;
    fieldPeriodSpeedRatio?: number;
    capForSkill?: number;
    x: number;
    y: number;
    radiusGrids?: number;
    maxTargetsPerTick?: number;
    isTracking?: boolean;
    trackingTargetId?: string | null;
  }): {
    placed: PersistentFieldInstanceV3;
    evictedOldest: PersistentFieldInstanceV3 | null;
  } {
    // Prune already expired fields first
    this._fields = this._fields.filter(f => params.currentFrame < f.endFrame);

    const cap = Math.max(1, Math.floor(params.capForSkill ?? DEFAULT_FIELD_CAP_PER_SKILL_V3));
    const sameSkill = this._fields
      .filter(f => f.ownerId === params.ownerId && f.skillId === params.skillId)
      .sort((a, b) => a.creationOrder - b.creationOrder);

    let evictedOldest: PersistentFieldInstanceV3 | null = null;
    while (sameSkill.length >= cap) {
      const victim = sameSkill.shift()!;
      evictedOldest = victim;
      this._fields = this._fields.filter(f => f.fieldId !== victim.fieldId);
    }

    const durationFrames = Math.max(
      1,
      Math.ceil(params.baseDurationFrames * Math.max(0, 1 + (params.fieldDurationIncRatio ?? 0)) - 1e-12)
    );
    const periodFrames = calcPeriodicIntervalFramesV3(
      params.basePeriodFrames,
      params.fieldPeriodSpeedRatio ?? 0
    );

    const placed: PersistentFieldInstanceV3 = {
      fieldId: params.fieldId,
      skillId: params.skillId,
      actorId: params.actorId,
      ownerId: params.ownerId,
      creationOrder: this._nextCreationOrder++,
      startFrame: params.currentFrame,
      endFrame: params.currentFrame + durationFrames,
      periodFrames,
      nextTickFrame: params.currentFrame + periodFrames,
      x: params.x,
      y: params.y,
      radiusGrids: params.radiusGrids ?? 3,
      maxTargetsPerTick: params.maxTargetsPerTick ?? 5,
      isTracking: Boolean(params.isTracking),
      trackingTargetId: params.trackingTargetId ?? null,
    };

    this._fields.push(placed);
    return { placed, evictedOldest };
  }

  /**
   * Phase 1: Expire fields whose `currentFrame >= endFrame` (`[startFrame, endFrame)` half-open).
   */
  expireFieldsAtPhase1(currentFrame: number): PersistentFieldInstanceV3[] {
    const expired: PersistentFieldInstanceV3[] = [];
    const kept: PersistentFieldInstanceV3[] = [];
    for (const f of this._fields) {
      if (currentFrame >= f.endFrame) {
        expired.push(f);
      } else {
        kept.push(f);
      }
    }
    this._fields = kept;
    expired.sort((a, b) => a.creationOrder - b.creationOrder);
    return expired;
  }

  /**
   * Phase 2: Resolve periodic ticks for fields due at `currentFrame`.
   * - Strict `< endFrame` check ensures NO hit at expiration endpoint ("期限端点不再直击").
   * - Same frame, same target: at most 2 fields hit; 2nd field multiplied by `0.5` ("同帧同目标最多2场，第二场×.5").
   */
  collectPhase2FieldHits(
    currentFrame: number,
    targets: readonly ProjectileSpatialTargetV3[]
  ): Array<{
    field: PersistentFieldInstanceV3;
    targetId: string;
    overlapIndexOnTarget: 1 | 2;
    segmentWeight: number;
  }> {
    const dueFields = this._fields
      .filter(f => currentFrame < f.endFrame && currentFrame >= f.nextTickFrame)
      .sort((a, b) => {
        const uCmp = compareCodePointsV3(a.actorId, b.actorId);
        return uCmp !== 0 ? uCmp : a.creationOrder - b.creationOrder;
      });

    const targetHitCountThisFrame = new Map<string, number>();
    const hits: Array<{
      field: PersistentFieldInstanceV3;
      targetId: string;
      overlapIndexOnTarget: 1 | 2;
      segmentWeight: number;
    }> = [];

    for (const f of dueFields) {
      // Update tracking position if field tracks a living enemy
      if (f.isTracking) {
        const tracked =
          (f.trackingTargetId && targets.find(t => t.targetId === f.trackingTargetId && t.isAlive())) ||
          targets.find(t => t.isAlive());
        if (tracked) {
          f.x = tracked.x;
          f.y = tracked.y;
          f.trackingTargetId = tracked.targetId;
        }
      }

      const inRange = targets
        .filter(t => t.isAlive() && dist2D(f.x, f.y, t.x, t.y) <= f.radiusGrids + 1e-9)
        .sort((a, b) => {
          const da = dist2D(f.x, f.y, a.x, a.y);
          const db = dist2D(f.x, f.y, b.x, b.y);
          if (Math.abs(da - db) > 1e-9) return da - db;
          return compareCodePointsV3(a.targetId, b.targetId);
        })
        .slice(0, f.maxTargetsPerTick);

      for (const t of inRange) {
        const prevCount = targetHitCountThisFrame.get(t.targetId) ?? 0;
        if (prevCount >= MAX_SAME_FRAME_FIELDS_ON_TARGET_V3) {
          continue;
        }
        const nextCount = (prevCount + 1) as 1 | 2;
        targetHitCountThisFrame.set(t.targetId, nextCount);
        hits.push({
          field: f,
          targetId: t.targetId,
          overlapIndexOnTarget: nextCount,
          segmentWeight: nextCount === 1 ? 1.0 : SECOND_FIELD_OVERLAP_MULT_V3,
        });
      }

      f.nextTickFrame += f.periodFrames;
    }

    return hits;
  }

  takeAllFieldsForSkill(
    ownerId: string,
    skillId: string,
    currentFrame: number
  ): PersistentFieldInstanceV3[] {
    const taken: PersistentFieldInstanceV3[] = [];
    const remaining: PersistentFieldInstanceV3[] = [];
    for (const f of this._fields) {
      if (currentFrame >= f.endFrame) continue;
      if (f.ownerId === ownerId && f.skillId === skillId) {
        taken.push(f);
      } else {
        remaining.push(f);
      }
    }
    this._fields = remaining;
    taken.sort((a, b) => a.creationOrder - b.creationOrder);
    return taken;
  }

  moveAllFieldsForSkillTo(ownerId: string, skillId: string, destX: number, destY: number): number {
    let moved = 0;
    for (const f of this._fields) {
      if (f.ownerId === ownerId && f.skillId === skillId) {
        f.x = destX;
        f.y = destY;
        moved += 1;
      }
    }
    return moved;
  }

  extendNearestFieldDuration(
    ownerId: string,
    refX: number,
    refY: number,
    extraFrames: number,
    currentFrame: number
  ): PersistentFieldInstanceV3 | null {
    const owned = this._fields.filter(f => f.ownerId === ownerId && currentFrame < f.endFrame);
    if (owned.length === 0) return null;
    owned.sort((a, b) => {
      const da = dist2D(a.x, a.y, refX, refY);
      const db = dist2D(b.x, b.y, refX, refY);
      if (Math.abs(da - db) > 1e-9) return da - db;
      return b.creationOrder - a.creationOrder;
    });
    const chosen = owned[0];
    chosen.endFrame += Math.max(0, Math.floor(extraFrames));
    return chosen;
  }

  clearAllFields(): void {
    this._fields = [];
  }

    repositionNearestFieldTo(ownerId: string, destX: number, destY: number): PersistentFieldInstanceV3 | null {
    const owned = this._fields.filter(f => f.ownerId === ownerId);
    if (owned.length === 0) return null;
    owned.sort((a, b) => {
      const da = dist2D(a.x, a.y, destX, destY);
      const db = dist2D(b.x, b.y, destX, destY);
      if (Math.abs(da - db) > 1e-9) return da - db;
      return a.creationOrder - b.creationOrder;
    });
    const chosen = owned[0];
    chosen.x = destX;
    chosen.y = destY;
    return chosen;
  }
}
