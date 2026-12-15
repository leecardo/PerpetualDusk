/**
 * Layer 2 V3 Isolated Domain Storage Types (`src/storage-adapter/v3/types.ts`)
 * Implements Q129, Q130 & ARCHITECTURE.md §存档协议与恢复.
 */

import type {
  DomainIdV3,
  DomainSnapshotV3,
  IntentFailureV3,
  IV3DomainStoragePort,
} from '../../core-sim/v3';

export type V3StorageBackendKind =
  | 'indexeddb-v3'
  | 'tauri-fs-v3'
  | 'minigame-kv-v3'
  | 'memory-v3';

export interface V3LoadSnapshotResult {
  status: 'ok' | 'empty' | 'readonly_recovery' | 'load_error';
  snapshot: DomainSnapshotV3 | null;
  backupSnapshot: DomainSnapshotV3 | null;
  reason?: string;
}

export type V3CommitSnapshotResult =
  | {
      ok: true;
      committedRev: number;
      snapshot: DomainSnapshotV3;
      persistent: boolean;
      persistenceNotice: string | null;
    }
  | IntentFailureV3;

export interface V3FaultInjectionHooks {
  failAfterTempWriteOnce?: boolean;
  failBeforePointerSwitchOnce?: boolean;
}

export interface IV3StorageAdapter extends IV3DomainStoragePort {
  readonly kind: V3StorageBackendKind;
  readonly displayLabel: string;
  readonly persistent: boolean;
  readonly persistenceNotice: string | null;
  readonly isReadOnly: boolean;
  init(): Promise<boolean>;
  loadDomainSnapshot(accountId: string, domain: DomainIdV3): Promise<V3LoadSnapshotResult>;
  commitDomainSnapshot(
    accountId: string,
    domain: DomainIdV3,
    expectedRev: number,
    nextSnapshot: DomainSnapshotV3
  ): Promise<V3CommitSnapshotResult>;
  restoreFromVerifiedBackup(
    accountId: string,
    domain: DomainIdV3
  ): Promise<V3CommitSnapshotResult>;
  loadAuxiliaryRecord?(accountId: string, recordKey: string): Promise<string | null>;
  saveAuxiliaryRecord?(accountId: string, recordKey: string, payloadJson: string): Promise<boolean>;
}
