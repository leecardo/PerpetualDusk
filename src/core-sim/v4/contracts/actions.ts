/**
 * PerpetualDusk V4 · Action Bases, 10 Time Domains, Triggers & 7 Keystone Templates
 */

import type { BaseKindV4, ElementV4 } from './elements.js';
import type { PrimarySlotIdV4 } from './ids.js';

export const V4_TIME_DOMAINS = [
  'attack_ias',
  'cast_fcr',
  'construct_deploy',
  'summon_unit_cycle',
  'field_or_hammer_period',
  'ailment_tick',
  'crossbow_reload',
  'heavy_charge',
  'active_cooldown',
  'fixed_icd',
] as const;

export type TimeDomainV4 = (typeof V4_TIME_DOMAINS)[number];

export type ActionPayModeV4 = 'startup' | 'per_segment';

export type ActionPhaseV4 =
  | 'prepare'
  | 'commit_pay'
  | 'execute'
  | 'effective_hit'
  | 'derive'
  | 'terminate'
  | 'skipped';

export interface ActionComponentSpecV4 {
  readonly componentId: string;
  readonly baseKind: BaseKindV4;
  readonly nativeElement: ElementV4;
  readonly routeMultiplier: number;
  readonly effectiveness: number;
  readonly segmentWeight: number;
  readonly tags: readonly string[];
}

export interface SkillSlotSpecV4 {
  readonly skillId: string;
  readonly slot: PrimarySlotIdV4;
  readonly label: string;
  readonly timeDomain: TimeDomainV4;
  readonly baseFrames: number;
  readonly baseCooldownFrames: number;
  readonly manaCost: number;
  readonly lifeCost?: number;
  readonly payMode: ActionPayModeV4;
  readonly interruptibleFrames: boolean;
  readonly allowMidSequenceRetarget: boolean;
  readonly components: readonly ActionComponentSpecV4[];
}

export interface SlotReplacementSpecV4 {
  readonly replacementId: string;
  readonly targetSlot: PrimarySlotIdV4;
  readonly sourceId: string;
  readonly replacedSkill: SkillSlotSpecV4;
}

export const V4_KEYSTONE_TEMPLATES = [
  'Count',
  'Cooldown',
  'ActualPaid',
  'Upkeep',
  'Transform',
  'Unit',
  'DefenseReaction',
] as const;

export type KeystoneTemplateKindV4 = (typeof V4_KEYSTONE_TEMPLATES)[number];

export type TriggerHookV4 =
  | 'on_effective_hit'
  | 'on_crit'
  | 'on_cast'
  | 'on_dodge'
  | 'on_parry'
  | 'on_block'
  | 'on_shield_broken'
  | 'on_kill'
  | 'on_ailment_catalysis';

export interface TriggerGateSpecV4 {
  readonly triggerId: string;
  readonly effectId?: string;
  readonly hook: TriggerHookV4;
  readonly hooks?: readonly TriggerHookV4[];
  readonly allowedBases: readonly BaseKindV4[];
  readonly maxDepth: 1 | 2;
  readonly personalIcdFrames: number;
  readonly groupIcdId?: string;
  readonly groupIcdFrames?: number;
  readonly independentManaCost: number;
  readonly baseChance: number;
}
