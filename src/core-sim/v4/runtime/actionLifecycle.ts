/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · 6-Phase Action State Machine & Genuine Multi-Segment Sequences
 */

import type {
  ActionPayModeV4,
  ActionPhaseV4,
  BaseKindV4,
  ElementV4,
  PrimarySlotIdV4,
} from '../contracts/index.js';
import type { Active5CHymnQParamsV46 } from '../masteries/c5_paladin/hymnAura5C.js';

export interface ActiveActionInstanceV4 {
  readonly rootId: string;
  readonly parentEventId: number | null;
  readonly actorId: string;
  readonly payerId: string;
  readonly ownerId: string;
  readonly skillId: string;
  readonly slot: PrimarySlotIdV4 | 'unit_basic' | 'construct_pulse';
  readonly baseKind: BaseKindV4;
  readonly activeHand?: 'main' | 'off';
  readonly nativeElement: ElementV4;
  readonly tags: readonly string[];
  targetId: string | null;
  phase: ActionPhaseV4;
  readonly startFrame: number;
  nextHitFrame: number;
  endFrame: number;
  currentSegment: number;
  readonly totalSegments: number;
  readonly segmentIntervalFrames: number;
  readonly payMode: ActionPayModeV4;
  readonly perSegmentManaCost: number;
  readonly interruptibleFrames: boolean;
  readonly allowMidSequenceRetarget: boolean;
  readonly committedStartupPaid: number;
  readonly routeMultiplier: number;
  readonly effectiveSkillLevel: number;
  readonly effectiveness: number;
  readonly segmentWeight: number;
  readonly bonusElementPenetration?: number;
  readonly bonusPenetrationElement?: ElementV4;
  readonly subSegmentBoostMult?: number;
  readonly blightCatalystBonus?: number;
  readonly hymnQ?: Active5CHymnQParamsV46;
  readonly aoeRadiusOverride?: number;
  readonly aoeSplashWeightOverride?: number;
  readonly bonusCritChanceOnMarkedTarget?: number;
  readonly executeUnder35Mult?: number;
  readonly spawnsProjectile?: boolean;
  readonly limitedChainBonus?: number;
  readonly projectileConfig?: {
    readonly count: number;
    readonly pierce: number;
    readonly chain: number;
    readonly split: number;
    readonly returnFlight: boolean;
    readonly isThrowingAxe?: boolean;
    readonly allowScatterFocusExtraHit?: boolean;
    readonly unusedChainSingleRefract?: boolean;
    readonly extraSingleRefractHops?: number;
    readonly allowBoundedExtraChain?: boolean;
    readonly speedBonusPct?: number;
    readonly splitReturnRetentionBonus?: number;
    readonly chainRetentionOverrideV48?: number;
    readonly scatterExtraHitScaleV48?: number;
    readonly pierceFalloffMultV48?: number;
  };
  readonly spawnsPersistentKind?: 'field_hit' | 'field_dot' | 'orbit' | 'hammer' | 'sentry' | 'trap' | 'mine';
}

export interface CreateActionParamsV4 {
  readonly rootId: string;
  readonly actorId: string;
  readonly payerId?: string;
  readonly ownerId?: string;
  readonly skillId: string;
  readonly slot: ActiveActionInstanceV4['slot'];
  readonly baseKind: BaseKindV4;
  readonly activeHand?: 'main' | 'off';
  readonly nativeElement: ElementV4;
  readonly tags: readonly string[];
  readonly targetId: string | null;
  readonly frame: number;
  readonly windupFrames: number;
  readonly totalActionFrames: number;
  readonly totalSegments?: number;
  readonly segmentIntervalFrames?: number;
  readonly payMode?: ActionPayModeV4;
  readonly perSegmentManaCost?: number;
  readonly interruptibleFrames?: boolean;
  readonly allowMidSequenceRetarget?: boolean;
  readonly committedStartupPaid: number;
  readonly routeMultiplier: number;
  readonly effectiveSkillLevel: number;
  readonly effectiveness?: number;
  readonly segmentWeight?: number;
  readonly bonusElementPenetration?: number;
  readonly bonusPenetrationElement?: ElementV4;
  readonly subSegmentBoostMult?: number;
  readonly blightCatalystBonus?: number;
  readonly hymnQ?: Active5CHymnQParamsV46;
  readonly aoeRadiusOverride?: number;
  readonly aoeSplashWeightOverride?: number;
  readonly bonusCritChanceOnMarkedTarget?: number;
  readonly executeUnder35Mult?: number;
  readonly spawnsProjectile?: boolean;
  readonly limitedChainBonus?: number;
  readonly projectileConfig?: ActiveActionInstanceV4['projectileConfig'];
  readonly spawnsPersistentKind?: ActiveActionInstanceV4['spawnsPersistentKind'];
}

export function createCommittedActionV4(p: CreateActionParamsV4): ActiveActionInstanceV4 {
  const totalSegs = Math.max(1, Math.floor(p.totalSegments ?? 1));
  const interval = Math.max(1, Math.floor(p.segmentIntervalFrames ?? Math.max(1, Math.floor(p.totalActionFrames / totalSegs))));
  const windup = Math.max(1, Math.floor(p.windupFrames));
  const totalDur = Math.max(windup + (totalSegs - 1) * interval, Math.floor(p.totalActionFrames));

  return {
    rootId: p.rootId,
    parentEventId: null,
    actorId: p.actorId,
    payerId: p.payerId ?? p.actorId,
    ownerId: p.ownerId ?? p.actorId,
    skillId: p.skillId,
    slot: p.slot,
    baseKind: p.baseKind,
    activeHand: p.activeHand,
    nativeElement: p.nativeElement,
    tags: [...p.tags],
    targetId: p.targetId,
    phase: 'execute',
    startFrame: p.frame,
    nextHitFrame: p.frame + windup,
    endFrame: p.frame + totalDur,
    currentSegment: 0,
    totalSegments: totalSegs,
    segmentIntervalFrames: interval,
    payMode: p.payMode ?? 'startup',
    perSegmentManaCost: p.perSegmentManaCost ?? 0,
    interruptibleFrames: p.interruptibleFrames ?? true,
    allowMidSequenceRetarget: p.allowMidSequenceRetarget ?? false,
    committedStartupPaid: p.committedStartupPaid,
    routeMultiplier: p.routeMultiplier,
    effectiveSkillLevel: p.effectiveSkillLevel,
    effectiveness: p.effectiveness ?? 1.0,
    segmentWeight: p.segmentWeight ?? (1 / totalSegs),
    bonusElementPenetration: p.bonusElementPenetration,
    bonusPenetrationElement: p.bonusPenetrationElement,
    subSegmentBoostMult: p.subSegmentBoostMult,
    blightCatalystBonus: p.blightCatalystBonus,
    hymnQ: p.hymnQ,
    aoeRadiusOverride: p.aoeRadiusOverride,
    aoeSplashWeightOverride: p.aoeSplashWeightOverride,
    bonusCritChanceOnMarkedTarget: p.bonusCritChanceOnMarkedTarget,
    executeUnder35Mult: p.executeUnder35Mult,
    spawnsProjectile: p.spawnsProjectile,
    limitedChainBonus: p.limitedChainBonus,
    projectileConfig: p.projectileConfig,
    spawnsPersistentKind: p.spawnsPersistentKind,
  };
}

export function createInstantRecoveryActionV4(
  p: CreateActionParamsV4,
  recoveryFrames?: number,
): ActiveActionInstanceV4 {
  const dur = Math.max(1, Math.floor(recoveryFrames ?? p.totalActionFrames));
  const act = createCommittedActionV4({
    ...p,
    windupFrames: 1,
    totalActionFrames: dur,
    totalSegments: 1,
  });
  act.currentSegment = act.totalSegments;
  act.phase = 'derive';
  act.endFrame = p.frame + dur;
  return act;
}

export function interruptActionIfControlledV4(
  action: ActiveActionInstanceV4,
  isHardControlled: boolean,
): boolean {
  if (!isHardControlled || !action.interruptibleFrames || action.phase === 'terminate') {
    return false;
  }
  action.phase = 'terminate';
  return true;
}

export function checkSegmentDueThisFrameV4(
  action: ActiveActionInstanceV4,
  frame: number,
  isTargetAlive: (targetId: string | null) => boolean,
  findRetargetId: () => string | null,
): 'not_due' | 'ready_to_resolve' | 'terminated_target_lost' | 'completed' {
  if (action.phase === 'terminate') return 'completed';
  if (action.currentSegment >= action.totalSegments) {
    if (frame >= action.endFrame) {
      action.phase = 'terminate';
      return 'completed';
    }
    return 'not_due';
  }
  if (frame < action.nextHitFrame) return 'not_due';

  if (action.targetId && !isTargetAlive(action.targetId)) {
    if (action.allowMidSequenceRetarget) {
      const nextTarget = findRetargetId();
      if (!nextTarget) {
        action.phase = 'terminate';
        return 'terminated_target_lost';
      }
      action.targetId = nextTarget;
    } else {
      action.phase = 'terminate';
      return 'terminated_target_lost';
    }
  }
  return 'ready_to_resolve';
}

export function advanceActionAfterSegmentV4(
  action: ActiveActionInstanceV4,
  frame: number,
  wasEffectiveHit: boolean,
): void {
  action.phase = wasEffectiveHit ? 'derive' : 'execute';
  action.currentSegment += 1;
  if (action.currentSegment < action.totalSegments) {
    action.nextHitFrame = frame + action.segmentIntervalFrames;
    action.phase = 'execute';
  } else if (frame >= action.endFrame) {
    action.phase = 'terminate';
  }
}
