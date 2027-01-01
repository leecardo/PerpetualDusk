/**
 * PerpetualDusk V4 · Isolated Four-Platform CAS Storage Contracts
 * Strictly isolated namespaces: PerpetualDuskChronicleDB_v4, saves/v4/, pd:v4:<account>:<domain>
 */

import type { ChronicleSaveEnvelopeV4, SaveDomainV4 } from '../../core-sim/v4/contracts/index.js';

export const V4_IDB_DATABASE_NAME = 'PerpetualDuskChronicleDB_v4' as const;
export const V4_IDB_STORE_NAME = 'chronicle_slots_v4' as const;
export const V4_TAURI_SAVE_ROOT = 'saves/v4' as const;
export const V4_MINIGAME_PREFIX = 'pd:v4' as const;

export type StorageBankIdV4 = 'A' | 'B';
export type V4StorageHealthMode = 'healthy' | 'readonly_recovery';

export interface DualBankSlotRecordV4 {
  readonly activeBank: StorageBankIdV4 | null;
  readonly bankA: string | null;
  readonly bankB: string | null;
}

export interface V4SlotCoordinate {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
}

export interface V4LoadSlotResult {
  readonly status: 'EMPTY' | 'OK' | 'READONLY_RECOVERY';
  readonly mode: V4StorageHealthMode;
  readonly envelope: ChronicleSaveEnvelopeV4 | null;
  readonly recoverableBackupRev: number | null;
  readonly errorCode?: string;
}

export interface V4CasCommitOptions {
  readonly expectedRev: number;
  readonly faultAbortBeforePointerFlip?: boolean;
  readonly faultTruncateWrittenBank?: boolean;
}

export interface V4CasCommitResult {
  readonly status:
    | 'COMMITTED'
    | 'STALE_REV'
    | 'READONLY_RECOVERY_BLOCKED'
    | 'EXPERT_PERMADEATH_FROZEN'
    | 'INVALID_ENVELOPE'
    | 'LEASE_CONTENTION'
    | 'CRASH_ABORTED';
  readonly committedRev?: number;
  readonly currentRev?: number;
  readonly errorCode?: string;
}

import type { TabLeaseWriteContextV41 } from '../v41/tabLeaseWriteGuardV41.js';

export interface IV4StorageAdapter {
  readonly adapterKind: 'memory' | 'indexeddb' | 'tauri_fs' | 'minigame_kv';
  loadSlot(coord: V4SlotCoordinate): Promise<V4LoadSlotResult>;
  commitSlotCas(
    coord: V4SlotCoordinate,
    nextDraft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
    options: V4CasCommitOptions,
  ): Promise<V4CasCommitResult>;
  restoreVerifiedBackup(coord: V4SlotCoordinate): Promise<V4LoadSlotResult>;
  freezeExpertPermadeath(coord: V4SlotCoordinate, expectedRev: number): Promise<V4CasCommitResult>;
  exportWholeSaveJson(coord: V4SlotCoordinate): Promise<string | null>;
  importWholeSaveJson(coord: V4SlotCoordinate, rawJson: string): Promise<V4CasCommitResult>;
  readRollingBankV4?(accountId: string, tag: StorageBankIdV4): Promise<string | null>;
  writeRollingBankV4?(accountId: string, tag: StorageBankIdV4, rawJson: string, writeContext?: TabLeaseWriteContextV41): Promise<boolean>;
  wipeRollingBanksV4?(accountId: string): Promise<boolean>;
}

export function formatSlotStorageKeyV4(coord: V4SlotCoordinate): string {
  return `${V4_MINIGAME_PREFIX}:${coord.accountId}:${coord.domain}:${coord.slotId}`;
}

export function formatRollingRosterKeyV4(accountId: string): string {
  return `${V4_MINIGAME_PREFIX}:${accountId}:chronicle_rolling:roster`;
}
