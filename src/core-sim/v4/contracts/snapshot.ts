/**
 * PerpetualDusk V4 · Deterministic Runtime State, Read-Only Projections & CAS Envelope
 */

import type { BuildReadinessV4, CharacterBuildSpecV4 } from './build.js';
import type {
  CombatEventV4,
  ResourceDeltaRecordV4,
  TriggerTelemetryCountersV4,
} from './events.js';
import type { DifficultyTierV4, SaveDomainV4 } from './ids.js';

export interface RngFourStreamsStateV4 {
  readonly combatHitAndCrit: number;
  readonly triggerAndProc: number;
  readonly lootAndForge: number;
  readonly encounterSpawn: number;
}

export type SelfBurnHysteresisStateV4 = 'INACTIVE' | 'ACTIVE' | 'PAUSED';

export interface SimRuntimeStateV4 {
  readonly schemaVersion: '4.0.0';
  readonly frame: number;
  readonly rng: RngFourStreamsStateV4;
  readonly life: number;
  readonly maxLife: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly reservedMana: number;
  readonly shield: number;
  readonly selfBurnState: SelfBurnHysteresisStateV4;
  readonly skillCooldownEndFrames: Readonly<Record<string, number>>;
  readonly triggerIcdEndFrames: Readonly<Record<string, number>>;
  readonly triggerWindowFrames: readonly number[];
  readonly potionCooldownEndFrames?: Readonly<Record<string, number>>;
  readonly downedEntityReviveEndFrames?: Readonly<Record<string, number>>;
}

export interface StageProjectionV4 {
  readonly frame: number;
  readonly events: readonly CombatEventV4[];
}

export interface TelemetryProjectionV4 {
  readonly frame: number;
  readonly manaSupplyToDemandRatio: number;
  readonly firstLowManaFrame: number | null;
  readonly resourceLedgerTail: readonly ResourceDeltaRecordV4[];
  readonly triggerCounters: readonly TriggerTelemetryCountersV4[];
}

export interface HudProjectionV4 {
  readonly frame: number;
  readonly readiness: BuildReadinessV4;
  readonly life: number;
  readonly maxLife: number;
  readonly mana: number;
  readonly usableMaxMana: number;
  readonly reservedMana: number;
  readonly shield: number;
}

export interface ChronicleSaveEnvelopeV4 {
  readonly magic: 'PD_CHRONICLE_V4';
  readonly schemaVersion: '4.0.0';
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly rev: number;
  readonly difficulty: DifficultyTierV4;
  readonly build: CharacterBuildSpecV4;
  readonly runtime: SimRuntimeStateV4;
  readonly expertPermadeathFrozen?: boolean;
  readonly claimWatermark?: number;
  readonly payloadSha256: string;
}
