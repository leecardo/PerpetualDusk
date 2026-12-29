/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Ballistic State Machine (9 Initial / 3 Pierce / 3 Chain / 4 Split / 1 Return / 64 Root Collisions)
 * Enforces same-batch primary hit dedup, shared 2-extra-hit focus/return cap, bounded unused-chain &
 * 1A 15-pt tactical single-target refraction (never on air-miss or multi-enemy chain),
 * and 7B outbound -> return -> catch axe loop with tether split/return retention bonus (`<= 100%`).
 */

import type { BaseKindV4, ElementV4, PrimarySlotIdV4 } from '../contracts/index.js';

export const MAX_INITIAL_PROJECTILES_V4 = 9;
export const MAX_PIERCE_COUNT_V4 = 3;
export const MAX_CHAIN_HOPS_V4 = 3;
export const MAX_SPLIT_CHILDREN_V4 = 4;
export const MAX_ROOT_COLLISIONS_V4 = 64;
export const MAX_EXTRA_SAME_TARGET_HITS_V4 = 2;

export interface ProjectileBatchTrackerV4 {
  readonly batchId: string;
  readonly rootId: string;
  rootCollisions: number;
  heroActionBatch?: boolean;
  readonly primaryHitEnemyIds: string[];
  readonly extraSameTargetHits: Record<string, number>;
  caughtReturningAxes: number;
}

export interface ProjectileEntityV4 {
  readonly projUid: string;
  readonly batchId: string;
  readonly rootId: string;
  readonly ownerId: string;
  readonly generation: 0 | 1;
  isReturning: boolean;
  readonly isThrowingAxe?: boolean;
  pos: { x: number; y: number };
  readonly launchPos: { x: number; y: number };
  vel: { vx: number; vy: number };
  readonly maxRange: number;
  travelDist: number;
  damageMultiplier: number;
  readonly baseRouteMultiplier: number;
  readonly splitReturnRetentionBonus?: number;
  readonly bonusCritChanceOnMarkedTarget?: number;
  readonly bonusElementPenetration?: number;
  readonly bonusPenetrationElement?: ElementV4;
  readonly executeUnder35Mult?: number;
  remainingPierce: number;
  remainingChain: number;
  readonly splitCount: number;
  hasSplit: boolean;
  readonly allowReturnFlight: boolean;
  readonly allowScatterFocusExtraHit?: boolean;
  readonly chainRetentionOverrideV48?: number;
  readonly scatterExtraHitScaleV48?: number;
  readonly pierceFalloffMultV48?: number;
  readonly unusedChainSingleRefract?: boolean;
  readonly extraSingleRefractHops?: number;
  readonly skillId?: string;
  readonly slot?: PrimarySlotIdV4;
  readonly baseKind?: BaseKindV4;
  readonly activeHand?: 'main' | 'off';
  readonly nativeElement?: ElementV4;
  readonly tags?: readonly string[];
  readonly effectiveSkillLevel?: number;
  readonly committedStartupPaid?: number;
  readonly effectiveness?: number;
  readonly segmentWeight?: number;
  readonly visitedEnemyIds: string[];
  expired: boolean;
}

export interface ProjectileHitEventV4 {
  readonly projUid: string;
  readonly rootId: string;
  readonly enemyId: string;
  readonly damageMultiplier: number;
  readonly isReturnHit: boolean;
  readonly heroActionBatch?: boolean;
  readonly singleEnemyRefractBonus: number;
  readonly extraSingleEnemyRefractBonus?: number;
  readonly bonusCritChanceOnMarkedTarget?: number;
  readonly bonusElementPenetration?: number;
  readonly bonusPenetrationElement?: ElementV4;
  readonly executeUnder35Mult?: number;
  readonly skillId?: string;
  readonly slot?: PrimarySlotIdV4;
  readonly baseKind?: BaseKindV4;
  readonly activeHand?: 'main' | 'off';
  readonly nativeElement?: ElementV4;
  readonly tags?: readonly string[];
  readonly effectiveSkillLevel?: number;
  readonly committedStartupPaid?: number;
  readonly effectiveness?: number;
  readonly segmentWeight?: number;
}

export function spawnProjectileBatchV4(params: {
  readonly batchId: string;
  readonly rootId: string;
  readonly ownerId: string;
  readonly origin: { x: number; y: number };
  readonly targetPos: { x: number; y: number };
  readonly count: number;
  readonly routeMultiplier?: number;
  readonly speedPerFrame?: number;
  readonly maxRange?: number;
  readonly pierce?: number;
  readonly chain?: number;
  readonly allowBoundedExtraChain?: boolean;
  readonly split?: number;
  readonly returnFlight?: boolean;
  readonly isThrowingAxe?: boolean;
  readonly allowScatterFocusExtraHit?: boolean;
  readonly chainRetentionOverrideV48?: number;
  readonly scatterExtraHitScaleV48?: number;
  readonly pierceFalloffMultV48?: number;
  readonly unusedChainSingleRefract?: boolean;
  readonly extraSingleRefractHops?: number;
  readonly splitReturnRetentionBonus?: number;
  readonly bonusCritChanceOnMarkedTarget?: number;
  readonly bonusElementPenetration?: number;
  readonly bonusPenetrationElement?: ElementV4;
  readonly executeUnder35Mult?: number;
  readonly skillId?: string;
  readonly slot?: PrimarySlotIdV4;
  readonly baseKind?: BaseKindV4;
  readonly activeHand?: 'main' | 'off';
  readonly nativeElement?: ElementV4;
  readonly tags?: readonly string[];
  readonly effectiveSkillLevel?: number;
  readonly committedStartupPaid?: number;
  readonly effectiveness?: number;
  readonly segmentWeight?: number;
}): {
  readonly tracker: ProjectileBatchTrackerV4;
  readonly projectiles: ProjectileEntityV4[];
} {
  const count = Math.max(1, Math.min(MAX_INITIAL_PROJECTILES_V4, Math.floor(params.count)));
  const speed = Math.max(0.5, params.speedPerFrame ?? 2.5);
  const dx = params.targetPos.x - params.origin.x;
  const dy = params.targetPos.y - params.origin.y;
  const baseAngle = Math.atan2(dy, dx);
  const baseRoute = Math.max(0.1, params.routeMultiplier ?? 1.0);

  const tracker: ProjectileBatchTrackerV4 = {
    batchId: params.batchId,
    rootId: params.rootId,
    rootCollisions: 0,
    primaryHitEnemyIds: [],
    extraSameTargetHits: {},
    caughtReturningAxes: 0,
  };

  const projectiles: ProjectileEntityV4[] = [];
  for (let i = 0; i < count; i++) {
    const spread = count === 1 ? 0 : ((i - (count - 1) / 2) * 0.08);
    const ang = baseAngle + spread;
    projectiles.push({
      projUid: `${params.batchId}_p${i}`,
      batchId: params.batchId,
      rootId: params.rootId,
      ownerId: params.ownerId,
      generation: 0,
      isReturning: false,
      isThrowingAxe: params.isThrowingAxe,
      pos: { x: params.origin.x, y: params.origin.y },
      launchPos: { x: params.origin.x, y: params.origin.y },
      vel: { vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed },
      maxRange: params.maxRange ?? 18,
      travelDist: 0,
      damageMultiplier: baseRoute,
      baseRouteMultiplier: baseRoute,
      splitReturnRetentionBonus: params.splitReturnRetentionBonus,
      bonusCritChanceOnMarkedTarget: params.bonusCritChanceOnMarkedTarget,
      bonusElementPenetration: params.bonusElementPenetration,
      bonusPenetrationElement: params.bonusPenetrationElement,
      executeUnder35Mult: params.executeUnder35Mult,
      remainingPierce: Math.max(0, Math.min(MAX_PIERCE_COUNT_V4, Math.floor(params.pierce ?? 0))),
      remainingChain: Math.max(0, Math.min(params.allowBoundedExtraChain ? MAX_CHAIN_HOPS_V4 + 1 : MAX_CHAIN_HOPS_V4, Math.floor(params.chain ?? 0))),
      splitCount: Math.max(0, Math.min(MAX_SPLIT_CHILDREN_V4, Math.floor(params.split ?? 0))),
      hasSplit: false,
      allowReturnFlight: Boolean(params.returnFlight),
      allowScatterFocusExtraHit: params.allowScatterFocusExtraHit,
      chainRetentionOverrideV48: params.chainRetentionOverrideV48,
      scatterExtraHitScaleV48: params.scatterExtraHitScaleV48,
      pierceFalloffMultV48: params.pierceFalloffMultV48,
      unusedChainSingleRefract: params.unusedChainSingleRefract,
      extraSingleRefractHops: params.extraSingleRefractHops,
      skillId: params.skillId,
      slot: params.slot,
      baseKind: params.baseKind,
      activeHand: params.activeHand,
      nativeElement: params.nativeElement,
      tags: params.tags ? [...params.tags] : undefined,
      effectiveSkillLevel: params.effectiveSkillLevel,
      committedStartupPaid: params.committedStartupPaid,
      effectiveness: params.effectiveness,
      segmentWeight: params.segmentWeight,
      visitedEnemyIds: [],
      expired: false,
    });
  }
  return { tracker, projectiles };
}

function computeExtraSingleRefractBonusV44(extraHops?: number): number {
  const hops = Math.max(0, Math.min(2, Math.floor(extraHops ?? 0)));
  if (hops >= 2) return 0.16;
  if (hops === 1) return 0.09;
  return 0;
}

function handleDerivationOnCollision(
  p: ProjectileEntityV4,
  enemies: readonly { id: string; x: number; y: number }[],
  spawned: ProjectileEntityV4[],
): { readonly refractBonus: number; readonly extraRefractBonus: number } {
  if (p.isReturning) return { refractBonus: 0, extraRefractBonus: 0 };
  if (p.remainingPierce > 0) {
    p.remainingPierce -= 1;
    if (p.pierceFalloffMultV48 !== undefined) p.damageMultiplier *= p.pierceFalloffMultV48;
    return { refractBonus: 0, extraRefractBonus: 0 };
  }
  if (p.remainingChain > 0) {
    const candidates = enemies
      .filter((e) => !p.visitedEnemyIds.includes(e.id) && Math.hypot(e.x - p.pos.x, e.y - p.pos.y) <= 6)
      .sort((a, b) => (Math.hypot(a.x - p.pos.x, a.y - p.pos.y) - Math.hypot(b.x - p.pos.x, b.y - p.pos.y)) || (a.id < b.id ? -1 : 1));
    if (candidates.length > 0) {
      const next = candidates[0];
      const spd = Math.hypot(p.vel.vx, p.vel.vy) || 2.5;
      const ang = Math.atan2(next.y - p.pos.y, next.x - p.pos.x);
      p.vel = { vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd };
      p.remainingChain -= 1;
      p.damageMultiplier *= (p.chainRetentionOverrideV48 ?? 0.8);
      return { refractBonus: 0, extraRefractBonus: 0 };
    }
    const refractBonus = p.unusedChainSingleRefract ? Math.min(0.30, p.remainingChain * 0.12) : 0;
    const extraRefractBonus = computeExtraSingleRefractBonusV44(p.extraSingleRefractHops);
    p.remainingChain = 0;
    if (!p.allowReturnFlight && p.splitCount <= 0) p.expired = true;
    return { refractBonus, extraRefractBonus };
  }
  if (p.generation === 0 && !p.hasSplit && p.splitCount > 0) {
    p.hasSplit = true;
    const spd = Math.hypot(p.vel.vx, p.vel.vy) || 2.5;
    const baseAng = Math.atan2(p.vel.vy, p.vel.vx);
    const splitRetain = Math.min(1.0, 0.5 + Math.max(0, p.splitReturnRetentionBonus ?? 0));
    for (let k = 0; k < p.splitCount; k++) {
      const ang = baseAng + (k - (p.splitCount - 1) / 2) * 0.35;
      spawned.push({
        ...p,
        projUid: `${p.projUid}_s${k}`,
        generation: 1,
        pos: { x: p.pos.x, y: p.pos.y },
        vel: { vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd },
        damageMultiplier: p.damageMultiplier * splitRetain,
        remainingPierce: 0,
        remainingChain: 0,
        splitCount: 0,
        visitedEnemyIds: [...p.visitedEnemyIds],
      });
    }
  }
  if (!p.allowReturnFlight) {
    p.expired = true;
  }
  return { refractBonus: 0, extraRefractBonus: 0 };
}

function turnProjectileToReturn(p: ProjectileEntityV4): void {
  p.isReturning = true;
  p.travelDist = 0;
  p.visitedEnemyIds.length = 0;
  const returnRetain = Math.min(1.0, 0.4 + Math.max(0, p.splitReturnRetentionBonus ?? 0));
  p.damageMultiplier = p.baseRouteMultiplier * returnRetain;
}

export function stepProjectilesOneFrameV4(params: {
  readonly projectiles: ProjectileEntityV4[];
  readonly trackers: Record<string, ProjectileBatchTrackerV4>;
  readonly enemies: readonly { id: string; x: number; y: number; radius?: number }[];
  readonly ownerPos: { x: number; y: number };
}): {
  readonly hits: readonly ProjectileHitEventV4[];
  readonly activeProjectiles: ProjectileEntityV4[];
} {
  const hits: ProjectileHitEventV4[] = [];
  const spawned: ProjectileEntityV4[] = [];

  for (const p of params.projectiles) {
    if (p.expired) continue;
    const tracker = params.trackers[p.batchId];
    if (!tracker || tracker.rootCollisions >= MAX_ROOT_COLLISIONS_V4) {
      p.expired = true;
      continue;
    }

    if (p.isReturning) {
      const spd = Math.hypot(p.vel.vx, p.vel.vy) || 2.5;
      const dx = params.ownerPos.x - p.pos.x;
      const dy = params.ownerPos.y - p.pos.y;
      const d = Math.hypot(dx, dy);
      if (d <= spd * 1.1) {
        if (p.isThrowingAxe) tracker.caughtReturningAxes += 1;
        p.expired = true;
        continue;
      }
      p.vel = { vx: (dx / d) * spd, vy: (dy / d) * spd };
    }

    p.pos.x += p.vel.vx;
    p.pos.y += p.vel.vy;
    p.travelDist += Math.hypot(p.vel.vx, p.vel.vy);

    const prevX = p.pos.x - p.vel.vx;
    const prevY = p.pos.y - p.vel.vy;
    const { vx, vy } = p.vel;
    const lenSq = vx * vx + vy * vy || 1;
    const sweptHits: Array<{ readonly enemy: (typeof params.enemies)[number]; readonly along: number; readonly distPrev: number }> = [];
    for (const enemy of params.enemies) {
      if (p.visitedEnemyIds.includes(enemy.id)) continue;
      const hitRadius = enemy.radius ?? 1.5;
      const dx = p.pos.x - enemy.x, dy = p.pos.y - enemy.y;
      const t = Math.max(0, Math.min(1, (dx * vx + dy * vy) / lenSq));
      if (Math.hypot(dx - vx * t, dy - vy * t) > hitRadius) continue;
      sweptHits.push({ enemy, along: 1 - t, distPrev: Math.hypot(enemy.x - prevX, enemy.y - prevY) });
    }
    sweptHits.sort((a, b) =>
      Math.abs(a.along - b.along) > 1e-6 ? a.along - b.along
        : Math.abs(a.distPrev - b.distPrev) > 1e-6 ? a.distPrev - b.distPrev
        : (a.enemy.id < b.enemy.id ? -1 : a.enemy.id > b.enemy.id ? 1 : 0),
    );

    for (const { enemy } of sweptHits) {
      if (p.expired || tracker.rootCollisions >= MAX_ROOT_COLLISIONS_V4) break;
      if (p.visitedEnemyIds.includes(enemy.id)) continue;

      p.visitedEnemyIds.push(enemy.id);
      let mult = p.damageMultiplier;
      if (!p.isReturning && p.generation === 0) {
        if (tracker.primaryHitEnemyIds.includes(enemy.id)) {
          const usedExtra = tracker.extraSameTargetHits[enemy.id] ?? 0;
          if (!p.allowScatterFocusExtraHit || usedExtra >= MAX_EXTRA_SAME_TARGET_HITS_V4) continue;
          tracker.extraSameTargetHits[enemy.id] = usedExtra + 1;
          mult = p.damageMultiplier * 0.25 * (p.scatterExtraHitScaleV48 ?? 1);
        } else {
          tracker.primaryHitEnemyIds.push(enemy.id);
        }
      } else if (p.isReturning) {
        const usedExtra = tracker.extraSameTargetHits[enemy.id] ?? 0;
        if (usedExtra >= MAX_EXTRA_SAME_TARGET_HITS_V4) continue;
        tracker.extraSameTargetHits[enemy.id] = usedExtra + 1;
      }

      tracker.rootCollisions += 1;
      const prevVx = p.vel.vx;
      const prevVy = p.vel.vy;
      const { refractBonus, extraRefractBonus } = handleDerivationOnCollision(p, params.enemies, spawned);
      hits.push({
        projUid: p.projUid,
        rootId: p.rootId,
        enemyId: enemy.id,
        damageMultiplier: mult,
        isReturnHit: p.isReturning,
        ...(tracker.heroActionBatch ? { heroActionBatch: true } : {}),
        singleEnemyRefractBonus: refractBonus,
        ...(extraRefractBonus > 0 ? { extraSingleEnemyRefractBonus: extraRefractBonus } : {}),
        ...(p.bonusCritChanceOnMarkedTarget ? { bonusCritChanceOnMarkedTarget: p.bonusCritChanceOnMarkedTarget } : {}),
        ...(p.bonusElementPenetration ? { bonusElementPenetration: p.bonusElementPenetration } : {}),
        ...(p.bonusPenetrationElement ? { bonusPenetrationElement: p.bonusPenetrationElement } : {}),
        ...(p.executeUnder35Mult ? { executeUnder35Mult: p.executeUnder35Mult } : {}),
        skillId: p.skillId,
        slot: p.slot,
        baseKind: p.baseKind,
        activeHand: p.activeHand,
        nativeElement: p.nativeElement,
        tags: p.tags,
        effectiveSkillLevel: p.effectiveSkillLevel,
        committedStartupPaid: p.committedStartupPaid,
        effectiveness: p.effectiveness,
        segmentWeight: p.segmentWeight,
      });
      if (p.vel.vx !== prevVx || p.vel.vy !== prevVy) break;
    }

    if (!p.expired && !p.isReturning && p.travelDist >= p.maxRange) {
      if (p.allowReturnFlight) turnProjectileToReturn(p);
      else p.expired = true;
    }
  }

  const activeProjectiles = [...params.projectiles, ...spawned].filter((p) => !p.expired);
  return { hits, activeProjectiles };
}
