/** V4.2.0.11 · Durable per-character encounters and full combat checkpoints. */
import type { ChronicleSaveEnvelopeV41, ElementV4 } from '../contracts/index.js';
import type { SimBattleWorldV4 } from '../runtime/frameStepper.js';
import type { RealmWaveInputV42 } from './realmEncounterWavesV42.js';
import type { FrozenRealmRewardV42 } from './realmEncounterRewardsV42.js';

export interface RealmCombatCheckpointV42 {
  readonly world: SimBattleWorldV4;
  readonly combat: any;
}

export interface RealmEncounterV42 extends RealmWaveInputV42 {
  readonly characterId: string;
  readonly returnLocation: {
    readonly currentNodeId: string;
    readonly battleTrackMode: string;
    readonly activeWaypointId: string | null;
    readonly waypointWaveNumber: number;
    readonly waypointCycleIndex: number;
  };
  readonly title: string;
  readonly phase: 'active' | 'settling';
  readonly checkpointNumber: number;
  readonly checkpoint: RealmCombatCheckpointV42;
  readonly frozenReward: FrozenRealmRewardV42 | null;
  readonly firstUberVictory: boolean;
}

export interface RealmCharacterStateV42 {
  readonly lastTerminal?: {
    readonly runId: string;
    readonly outcome: 'victory' | 'abandon' | 'defeat';
    readonly returnLocation: RealmEncounterV42['returnLocation'];
  };
  readonly encounter: RealmEncounterV42 | null;
  readonly victories: Partial<Record<RealmWaveInputV42['realmKind'], number>>;
  readonly sunderEntitlement: { readonly id: string; readonly status: 'pending' | 'claimed' } | null;
}

export function cloneRealmDataV42<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export function realmCharacterIdV42(env: ChronicleSaveEnvelopeV41): string {
  return `${env.slotId}:${env.heroMeta.createdLogicalMs}`;
}

export function readRealmCharacterStateV42(realm: any, characterId: string): RealmCharacterStateV42 {
  const state = realm?.realmCharactersV42?.[characterId];
  return state ? cloneRealmDataV42(state) : { encounter: null, victories: {}, sunderEntitlement: null };
}

export function purgeDeletedHeroRealmStateV48(
  realms: Record<string, any> | undefined,
  deletedSlot: any,
  remainingSlots: readonly any[],
  explicitV41SlotId?: string,
): void {
  if (!realms || typeof realms !== 'object' || !deletedSlot) return;
  const isHc = deletedSlot.realm === 'hardcore';
  const realmPrefix = isHc ? 'hardcore:' : 'softcore:';
  const v41Id = String(explicitV41SlotId || deletedSlot._v41SlotId || '');
  const createdMs = deletedSlot._v41CreatedLogicalMs;
  const exactId = v41Id && createdMs !== undefined ? `${v41Id}:${createdMs}` : '';
  const sameDomainRem = remainingSlots.filter((s) => s && !s.isStandbyPreview && (s.realm === 'hardcore') === isHc);
  const sharedV41 = Boolean(v41Id && sameDomainRem.some((s) => s._v41SlotId === v41Id));
  const matchesDeleted = (cid: string | undefined): boolean => {
    if (!cid) return false;
    if (exactId && cid === exactId) return true;
    if (v41Id && !sharedV41 && cid.startsWith(`${v41Id}:`)) return true;
    return false;
  };
  for (const [rk, rObj] of Object.entries<any>(realms)) {
    if (!rObj || !rk.startsWith(realmPrefix)) continue;
    if (rObj.realmCharactersV42 && typeof rObj.realmCharactersV42 === 'object') {
      for (const cid of Object.keys(rObj.realmCharactersV42)) {
        if (matchesDeleted(cid)) delete rObj.realmCharactersV42[cid];
      }
    }
    if (rObj.activeEncounterTxV42 && (sameDomainRem.length === 0 || matchesDeleted(rObj.activeEncounterTxV42.characterId))) {
      rObj.activeEncounterTxV42 = null;
    }
  }
}

/** Snapshot the complete world/combat, not a recipe for respawning full-health enemies. */
export function captureRealmCheckpointV42(world: SimBattleWorldV4, combat: any): RealmCombatCheckpointV42 {
  if (!world || !Number.isSafeInteger(world.frame) || world.frame < 0 ||
      !Number.isFinite(world.hero.life) || !Number.isFinite(world.hero.mana) ||
      !Array.isArray(world.enemies) || !Array.isArray(combat?.enemies) || !combat.hero) {
    throw new Error('INVALID_REALM_CHECKPOINT');
  }
  if (world.enemies.some((e) => !Number.isFinite(e.life) || e.life < 0) ||
      combat.enemies.some((e: any) => !Number.isFinite(e.hp) || e.hp < 0)) throw new Error('INVALID_REALM_CHECKPOINT');
  return cloneRealmDataV42({ world, combat });
}

export function restoreRealmCheckpointV42(encounter: RealmEncounterV42, world: SimBattleWorldV4, combat: any): void {
  const snapshot = cloneRealmDataV42(encounter.checkpoint);
  for (const key of Object.keys(world)) delete (world as any)[key];
  for (const key of Object.keys(combat)) delete combat[key];
  Object.assign(world, snapshot.world);
  world.companions ??= [];
  world.corpses ??= [];
  world.projectiles ??= [];
  world.projectileBatches ??= {};
  world.persistentObjects ??= [];
  world.terminationsLog ??= [];
  world.triggers ??= [];
  world.cooldownEndFrames ??= {};
  Object.assign(combat, snapshot.combat);
}

export function assertRealmCheckpointAdvanceV42(encounter: RealmEncounterV42, checkpoint: RealmCombatCheckpointV42): void {
  if (checkpoint.world.frame < encounter.checkpoint.world.frame) throw new Error('STALE_REALM_CHECKPOINT');
  const expected = encounter.checkpoint.world.enemies.map((e) => e.id).sort();
  if (JSON.stringify(checkpoint.world.enemies.map((e) => e.id).sort()) !== JSON.stringify(expected) ||
      JSON.stringify(checkpoint.combat.enemies.map((e: any) => e.id).sort()) !== JSON.stringify(expected)) {
    throw new Error('REALM_WAVE_IDENTITY_MISMATCH');
  }
  if (checkpoint.combat.activeWaveV42?.waveId !== `${encounter.runId}:${encounter.waveNumber}`) throw new Error('REALM_WAVE_IDENTITY_MISMATCH');
}

export interface RealmClaimSelectionV42 {
  readonly entitlementId: string;
  readonly chosenElement?: ElementV4;
}
