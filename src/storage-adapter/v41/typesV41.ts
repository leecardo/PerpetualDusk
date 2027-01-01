/**
 * PerpetualDusk V4.1 · Strictly Isolated Four-Platform Storage Namespace & CAS Contracts
 * Namespaces: PerpetualDuskChronicleDB_v41 | saves/v41 | pd:v41 | PD-CHRONICLE-V41-
 */
import type { ChronicleSaveEnvelopeV41, SaveDomainV4, TransactionReceiptV42 } from '../../core-sim/v4/contracts/index.js';
import type { CrossIntentV42 } from './crossStoreV42.js';
import type { TabLeaseWriteContextV41 } from './tabLeaseWriteGuardV41.js';
import type { ArchiveSnapshotV42 } from './archiveSnapshotV42.js';

export const V41_IDB_DATABASE_NAME = 'PerpetualDuskChronicleDB_v41' as const;
export const V41_IDB_STORE_NAME = 'chronicle_slots_v41' as const;
export const V41_TAURI_SAVE_ROOT = 'saves/v41' as const;
export const V41_MINIGAME_PREFIX = 'pd:v41' as const;
export const V41_ARCHIVE_CODE_PREFIX = 'PD-CHRONICLE-V41-' as const;
export const V41_ENVELOPE_MAGIC = 'PD_CHRONICLE_V41' as const;
export const V41_SCHEMA_VERSION = '4.1.0' as const;

export type StorageBankIdV41 = 'A' | 'B';
export type V41StorageHealthMode = 'healthy' | 'readonly_recovery';

export interface DualBankSlotRecordV41 {
  readonly activeBank: StorageBankIdV41 | null;
  readonly bankA: string | null;
  readonly bankB: string | null;
}

export interface V41SlotCoordinate {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
}

export interface V41LoadSlotResult {
  readonly status: 'EMPTY' | 'OK' | 'READONLY_RECOVERY';
  readonly mode: V41StorageHealthMode;
  readonly envelope: ChronicleSaveEnvelopeV41 | null;
  readonly recoverableBackupRev: number | null;
  readonly rawSlotRev?: number | null;
  readonly errorCode?: string;
}

export interface V41CasCommitOptions {
  readonly expectedRev: number;
  readonly writeContext?: TabLeaseWriteContextV41;
  readonly faultAbortBeforePointerFlip?: boolean;
  readonly faultTruncateWrittenBank?: boolean;
  readonly faultQuotaExceeded?: boolean;
  readonly forceRepairCorruptedVaultOnImport?: boolean;
}

export type V41CasStatus =
  | 'COMMITTED'
  | 'STALE_REV'
  | 'READONLY_RECOVERY_BLOCKED'
  | 'EXPERT_PERMADEATH_FROZEN'
  | 'UNSUPPORTED_SAVE_SCHEMA'
  | 'INVALID_ENVELOPE'
  | 'LEASE_CONTENTION'
  | 'QUOTA_EXCEEDED'
  | 'CRASH_ABORTED';

export interface V41CasCommitResult {
  readonly status: V41CasStatus;
  readonly committedRev?: number;
  readonly currentRev?: number;
  readonly errorCode?: string;
}

export type ChronicleEnvelopeDraftV41 = Omit<ChronicleSaveEnvelopeV41, 'payloadSha256'>;

export interface IV41StorageAdapter {
  readonly adapterKind: 'memory' | 'indexeddb' | 'tauri_fs' | 'minigame_kv';
  readArchiveSnapshot?(): Promise<ArchiveSnapshotV42>;
  readReceipt?(id: string): Promise<TransactionReceiptV42 | null>;
  applyIntent?(intent: CrossIntentV42, publish: boolean, valid: () => boolean, writeContext?: TabLeaseWriteContextV41): Promise<TransactionReceiptV42>;
  loadSlot(coord: V41SlotCoordinate): Promise<V41LoadSlotResult>;
  commitSlotCas(
    coord: V41SlotCoordinate,
    nextDraft: ChronicleEnvelopeDraftV41,
    options: V41CasCommitOptions,
  ): Promise<V41CasCommitResult>;
  restoreVerifiedBackup(coord: V41SlotCoordinate): Promise<V41LoadSlotResult>;
  freezeExpertPermadeath(coord: V41SlotCoordinate, expectedRev: number): Promise<V41CasCommitResult>;
  exportWholeSaveJson(coord: V41SlotCoordinate): Promise<string | null>;
  importWholeSaveJson(coord: V41SlotCoordinate, rawJson: string): Promise<V41CasCommitResult>;
  exportArchiveCode(coord: V41SlotCoordinate): Promise<string | null>;
  importArchiveCode(coord: V41SlotCoordinate, rawCode: string): Promise<V41CasCommitResult>;
  deleteSlot?(coord: V41SlotCoordinate): Promise<void>;
  wipeAllSlots?(domain?: 'normal' | 'expert'): Promise<void>;
}

export function formatSlotStorageKeyV41(coord: V41SlotCoordinate): string {
  return `${V41_MINIGAME_PREFIX}:${coord.accountId}:${coord.domain}:${coord.slotId}`;
}
