/**
 * Compact builders for P0 declarative mastery & dual-matrix descriptors
 */

import type {
  BaseKindV4,
  ElementV4,
  SkillSlotSpecV4,
  PrimarySlotIdV4,
  TimeDomainV4,
} from '../contracts/index.js';

export function makeSlotSpec(
  skillId: string,
  slot: PrimarySlotIdV4,
  label: string,
  baseKind: BaseKindV4,
  nativeElement: ElementV4,
  timeDomain: TimeDomainV4,
  baseFrames: number,
  baseCooldownFrames: number,
  manaCost: number,
  tags: readonly string[],
  lifeCost?: number,
): SkillSlotSpecV4 {
  return {
    skillId,
    slot,
    label,
    timeDomain,
    baseFrames,
    baseCooldownFrames,
    manaCost,
    ...(lifeCost && lifeCost > 0 ? { lifeCost } : {}),
    payMode: 'startup',
    interruptibleFrames: slot === 'Q',
    allowMidSequenceRetarget: slot !== 'T',
    components: [
      {
        componentId: `${skillId}_main`,
        baseKind,
        nativeElement,
        routeMultiplier: slot === 'Q' ? 1.45 : 1.0,
        effectiveness: 1.0,
        segmentWeight: 1.0,
        tags,
      },
    ],
  };
}
