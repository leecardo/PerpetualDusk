/**
 * PerpetualDusk V4 · 8-Field Resource Ledger, 4-Counter Trigger Telemetry & Combat Events
 */

import type { BaseKindV4, Vec6 } from './elements.js';

export type ResourceDeltaKindV4 =
  | 'active_pay'
  | 'reserve_lock'
  | 'reserve_release'
  | 'damage_loss'
  | 'self_burn'
  | 'regen_or_leech'
  | 'refund'
  | 'system_clamp';

export interface ResourceDeltaRecordV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly resource: string;
  readonly sourceId: string;
  readonly kind: ResourceDeltaKindV4;
  readonly before: number;
  readonly required: number;
  /** Strictly > 0 only for genuine active expenditure; 0 for free procs, Mana Shield loss, or reservation toggles */
  readonly actualPaid: number;
  readonly reserved: number;
  readonly refunded: number;
  readonly overflow: number;
  readonly after: number;
}

export interface TriggerTelemetryCountersV4 {
  readonly sourceId: string;
  readonly theoreticalOpportunities: number;
  readonly qualifiedCandidates: number;
  readonly actualExecuted: number;
  readonly lossByCooldown: number;
  readonly lossByBudget: number;
  readonly lossByInsufficientCost: number;
  readonly lossByReentrancyOrInvalidTarget: number;
}

export const V4_PERSISTENT_TERMINATION_REASONS = [
  'natural_expiry',
  'active_lossy_detonate',
  'reposition',
  'cap_eviction',
  'system_cleanup',
] as const;

export type PersistentTerminationReasonV4 = (typeof V4_PERSISTENT_TERMINATION_REASONS)[number];

export type EntityCategoryV4 = 'Beast' | 'Undead' | 'Mercenary' | 'Construct';

export type CorpseKindV4 = 'natural_enemy' | 'artificial' | 'undead_remnant';

export interface CombatEventV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly rootId: string;
  readonly parentEventId: number | null;
  readonly kind:
    | 'action_committed'
    | 'hit_resolved'
    | 'evaded_or_blocked'
    | 'shield_broken'
    | 'ailment_tick'
    | 'ailment_consumed'
    | 'trigger_evaluated'
    | 'object_terminated'
    | 'object_repositioned'
    | 'entity_downed'
    | 'entity_revived'
    | 'entity_destroyed'
    | 'corpse_locked';
  readonly actorId: string;
  readonly targetId?: string;
  readonly baseKind?: BaseKindV4;
  readonly damageByElement?: Vec6;
  readonly detail?: string;
  readonly amount?: number;
  readonly splashTargets?: readonly { readonly targetId: string; readonly amount: number }[];
}
