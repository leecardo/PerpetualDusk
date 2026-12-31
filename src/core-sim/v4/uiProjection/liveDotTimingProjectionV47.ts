/**
 * PerpetualDusk V4.7fix · Live Enemy DoT Timing & Mitigation Projection (`liveDotTimingProjectionV47.ts`)
 * Pure zero-DOM projection reusing kernel ailment progress, resistance/penetration/immunity, and posture readiness.
 */

import { LOGIC_FPS_V4 } from '../foundation/breakpoints.js';
import { resolveAbyssalDominionFasterTickRatioV46 } from '../masteries/triMasteryStatusHelpersV46.js';
import { AILMENT_STEP_FRAMES_V4, type AilmentInstanceV4 } from '../math/ailments.js';
import {
  classifyAilmentOriginV47,
  computeAilmentEffectiveStandardDpsV47,
} from '../math/dotAndPersistentContractsV47.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../runtime/battleWorld.js';
import {
  buildWorldSharedDoTDpsContextV47,
  evaluate2BLTacticalStateV47,
  evaluate4BTacticalStateV47,
  is4BRendableBleedAilmentV47,
  resolveActiveWorldPostureV47,
} from '../runtime/dotTacticsAndCatalysisV47.js';
import { advanceAilmentTickProgressV47, resolveSubEntityDamageAgainstEnemyV4 } from '../runtime/frameAilmentAndDefenseV43.js';

export interface LiveEnemyAilmentSummaryV47 {
  readonly enemyId: string;
  readonly plagueStacks: number;
  readonly bleedStacks: number;
  readonly burnStacks: number;
  readonly frostbiteStacks: number;
  readonly otherDotStacks: number;
  readonly totalRemainingDamageEst: number;
  readonly nextTickSec: number | null;
  readonly estimatedEndSec: number | null;
  readonly isExpiringSoon: boolean;
  readonly plagueExpiringSoon: boolean;
  readonly bleedExpiringSoon: boolean;
  readonly burnExpiringSoon: boolean;
  readonly frostbiteExpiringSoon: boolean;
  readonly isReadyForCatalysisOrRend: boolean;
}

function projectDotTimingV47(
  world: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  pools: EvaluatedSkillPoolsV4,
  ail: AilmentInstanceV4,
): { next: number; end: number } {
  const step = AILMENT_STEP_FRAMES_V4;
  const ticks = Math.ceil(ail.remainingFrames / step);
  const poisonPct = world.hero.combatEffects?.poisonFasterTickPct ?? 0;
  const domain = resolveAbyssalDominionFasterTickRatioV46(world, pools, enemy) > 0 ? { ...world } : null;
  const progress = ail.tickProgress ?? world.frame % step;
  if (!domain && (ail.element !== 'poison' || !poisonPct)) {
    return { next: Math.ceil(step - progress), end: Math.ceil(ticks * step - progress) };
  }

  let carry = progress;
  let next = 0;
  let remaining = ticks;
  for (let f = 1; f <= ticks * step; f++) {
    if (domain) domain.frame = world.frame + f;
    const fasterU = domain ? resolveAbyssalDominionFasterTickRatioV46(domain, pools, enemy) : 0;
    carry = advanceAilmentTickProgressV47(world.frame + f, carry, ail.element, poisonPct, fasterU);
    if (carry < step) continue;
    if (!next) next = f;
    const due = Math.floor(carry / step);
    remaining -= due;
    if (remaining <= 0) return { next, end: f };
    carry -= due * step;
  }
  return { next, end: ticks * step };
}

export function projectLiveEnemyDotBreakdownV47(
  world: SimBattleWorldV4 | null | undefined,
  enemyId: string,
): LiveEnemyAilmentSummaryV47 | null {
  if (!world) return null;
  const enemy = world.enemies.find((e) => e.id === enemyId && e.life > 0);
  if (!enemy?.ailments.length) return null;
  const active = enemy.ailments.filter((a) => a.remainingFrames > 0 && a.unamplifiedBasePerSec > 0);
  if (!active.length) return null;

  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  const context = buildWorldSharedDoTDpsContextV47(world, pools, enemy, false);
  let plagueStacks = 0;
  let bleedStacks = 0;
  let plagueEnd = 0;
  let bleedEnd = 0;
  let burnStacks = 0, burnEnd = 0;
  let frostbiteStacks = 0, frostbiteEnd = 0;
  let totalRemEst = 0;
  let minFramesToTick = Infinity;
  let maxRemFrames = 0;
  for (const ail of active) {
    const { next, end } = projectDotTimingV47(world, enemy, pools, ail);
    minFramesToTick = Math.min(minFramesToTick, next);
    maxRemFrames = Math.max(maxRemFrames, end);
    const origin = classifyAilmentOriginV47(ail);
    if (origin === 'plague_primary' || origin === 'plague_neighbor') {
      plagueStacks++;
      plagueEnd = Math.max(plagueEnd, end);
    } else if (is4BRendableBleedAilmentV47(ail)) {
      bleedStacks++;
      bleedEnd = Math.max(bleedEnd, end);
    } else if (ail.element === 'fire') {
      burnStacks++;
      burnEnd = Math.max(burnEnd, end);
    } else if (ail.element === 'cold') {
      frostbiteStacks++;
      frostbiteEnd = Math.max(frostbiteEnd, end);
    }
    const raw = computeAilmentEffectiveStandardDpsV47(ail, context) * (ail.remainingFrames / LOGIC_FPS_V4);
    totalRemEst += resolveSubEntityDamageAgainstEnemyV4(world, enemy, raw, ail.element, world.hero.sourcePenetration, true);
  }

  const posture = resolveActiveWorldPostureV47(world);
  const focused = { ...world, enemies: [enemy] };
  const ready = (world.build.primaryMasteryId === '2B' && pools.activeBranch === 'L' && plagueStacks > 0
    && evaluate2BLTacticalStateV47(focused, pools, posture).readyForCatalysis)
    || (world.build.primaryMasteryId === '4B' && bleedStacks > 0
      && evaluate4BTacticalStateV47(focused, pools, posture).readyToSelectQ);
  const expiring = (frames: number) => frames > 0 && frames < 35;
  return {
    enemyId,
    plagueStacks,
    bleedStacks,
    burnStacks,
    frostbiteStacks,
    otherDotStacks: active.length - plagueStacks - bleedStacks - burnStacks - frostbiteStacks,
    totalRemainingDamageEst: Math.round(totalRemEst),
    nextTickSec: Number((minFramesToTick / LOGIC_FPS_V4).toFixed(2)),
    estimatedEndSec: Number((maxRemFrames / LOGIC_FPS_V4).toFixed(1)),
    isExpiringSoon: expiring(maxRemFrames),
    plagueExpiringSoon: expiring(plagueEnd),
    bleedExpiringSoon: expiring(bleedEnd),
    burnExpiringSoon: expiring(burnEnd),
    frostbiteExpiringSoon: expiring(frostbiteEnd),
    isReadyForCatalysisOrRend: ready,
  };
}
