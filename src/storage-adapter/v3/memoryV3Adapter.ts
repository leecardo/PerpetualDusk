/**
 * V3 Non-Persistent Memory Domain Storage Adapter (`src/storage-adapter/v3/memoryV3Adapter.ts`)
 * Explicitly flags `persistent = false` and surfaces a clear non-persistence notice per ARCHITECTURE.md §存档协议.1:
 * "内存适配器明确提示不持久化，不能假报成功。"
 */

import {
  buildV3NamespacePrefix,
  deepCloneV3,
  DomainIdV3,
  DomainSnapshotV3,
  IntentFailureV3,
  isIntentFailureV3,
  validateDomainSnapshotV3,
} from '../../core-sim/v3';
import type {
  IV3StorageAdapter,
  V3CommitSnapshotResult,
  V3FaultInjectionHooks,
  V3LoadSnapshotResult,
} from './types';

interface DualSlotRecord {
  slots: [string | null, string | null];
  activeSlot: 0 | 1 | null;
  backupSlot: 0 | 1 | null;
}

export class MemoryV3StorageAdapter implements IV3StorageAdapter {
  readonly kind = 'memory-v3' as const;
  readonly displayLabel = '内存隔离会话 (不持久化)';
  readonly persistent = false as const;
  readonly persistenceNotice =
    '当前为纯内存隔离适配器（persistent=false），存档不会持久化落盘，刷新或退出后数据将丢失。';

  private _readOnly = false;
  private store = new Map<string, DualSlotRecord>();
  private auxStore = new Map<string, string>();
  public faultHooks: V3FaultInjectionHooks = {};

  constructor(options?: { forceReadOnly?: boolean }) {
    if (options?.forceReadOnly) {
      this._readOnly = true;
    }
  }

  get isReadOnly(): boolean {
    return this._readOnly;
  }

  async init(): Promise<boolean> {
    return true;
  }

  /** Test helper to inspect or tamper raw serialized slot JSON for fault-injection testing */
  debugGetRawSlotText(accountId: string, domain: DomainIdV3, slotIdx: 0 | 1): string | null {
    const key = buildV3NamespacePrefix(accountId, domain);
    return this.store.get(key)?.slots[slotIdx] ?? null;
  }

  debugTamperRawSlotText(accountId: string, domain: DomainIdV3, slotIdx: 0 | 1, rawJson: string): void {
    const key = buildV3NamespacePrefix(accountId, domain);
    const rec = this.store.get(key);
    if (rec) rec.slots[slotIdx] = rawJson;
  }

  debugGetActiveSlotIndex(accountId: string, domain: DomainIdV3): 0 | 1 | null {
    const key = buildV3NamespacePrefix(accountId, domain);
    return this.store.get(key)?.activeSlot ?? null;
  }

  private parseAndVerify(raw: string | null, accountId: string, domain: DomainIdV3): DomainSnapshotV3 | null {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as DomainSnapshotV3;
      const v = validateDomainSnapshotV3(parsed, {
        expectedAccountId: accountId,
        expectedDomain: domain,
        verifyChecksum: true,
      });
      return v.ok ? v.snapshot : null;
    } catch {
      return null;
    }
  }

  async loadDomainSnapshot(accountId: string, domain: DomainIdV3): Promise<V3LoadSnapshotResult> {
    const ns = buildV3NamespacePrefix(accountId, domain);
    const rec = this.store.get(ns);
    if (!rec || rec.activeSlot === null) {
      return { status: 'empty', snapshot: null, backupSnapshot: null };
    }

    const activeRaw = rec.slots[rec.activeSlot];
    const activeSnap = this.parseAndVerify(activeRaw, accountId, domain);
    const backupSnap =
      rec.backupSlot !== null ? this.parseAndVerify(rec.slots[rec.backupSlot], accountId, domain) : null;

    if (!activeSnap) {
      // Checksum tamper or corruption: enter read-only recovery mode, NEVER auto-wipe to empty save!
      this._readOnly = true;
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: backupSnap,
        reason: 'ACTIVE_SNAPSHOT_CHECKSUM_OR_PARSE_FAILED',
      };
    }

    return {
      status: 'ok',
      snapshot: deepCloneV3(activeSnap),
      backupSnapshot: backupSnap ? deepCloneV3(backupSnap) : null,
    };
  }

  async commitDomainSnapshot(
    accountId: string,
    domain: DomainIdV3,
    expectedRev: number,
    nextSnapshot: DomainSnapshotV3
  ): Promise<V3CommitSnapshotResult> {
    if (this._readOnly) {
      return {
        ok: false,
        code: 'IO',
        field: 'adapter.isReadOnly',
        required: false,
        actual: true,
        reason: 'Adapter is in read-only mode (recovery pending or secondary instance)',
      };
    }

    const ns = buildV3NamespacePrefix(accountId, domain);
    const check = validateDomainSnapshotV3(nextSnapshot, {
      expectedAccountId: accountId,
      expectedDomain: domain,
      verifyChecksum: true,
    });
    if (isIntentFailureV3(check)) return check;

    let rec = this.store.get(ns);
    let currentRev = 0;
    if (rec && rec.activeSlot !== null) {
      const curSnap = this.parseAndVerify(rec.slots[rec.activeSlot], accountId, domain);
      if (!curSnap) {
        this._readOnly = true;
        return {
          ok: false,
          code: 'IO',
          field: 'activeSlot.checksum',
          required: 'valid_sha256',
          actual: 'corrupted',
          reason: 'Existing active slot failed checksum verification; switched to read-only recovery',
        };
      }
      currentRev = curSnap.rev;
    }

    if (expectedRev !== currentRev) {
      const err: IntentFailureV3 = {
        ok: false,
        code: 'STALE',
        field: 'expectedRev',
        required: currentRev,
        actual: expectedRev,
        reason: `Optimistic concurrency conflict on ${ns}: expected rev ${expectedRev}, found ${currentRev}`,
      };
      return err;
    }
    if (nextSnapshot.rev < expectedRev + 1) {
      return {
        ok: false,
        code: 'STALE',
        field: 'nextSnapshot.rev',
        required: `>= ${expectedRev + 1}`,
        actual: nextSnapshot.rev,
        reason: `Revision must advance monotonically beyond ${expectedRev} on ${ns}, got ${nextSnapshot.rev}`,
      };
    }

    if (!rec) {
      rec = { slots: [null, null], activeSlot: null, backupSlot: null };
      this.store.set(ns, rec);
    }

    const targetIdx: 0 | 1 = rec.activeSlot === 0 ? 1 : 0;
    const serialized = JSON.stringify(nextSnapshot);

    if (this.faultHooks.failAfterTempWriteOnce) {
      this.faultHooks.failAfterTempWriteOnce = false;
      return {
        ok: false,
        code: 'IO',
        field: 'faultInjection.failAfterTempWriteOnce',
        required: 'complete_write',
        actual: 'interrupted_after_tmp',
        reason: 'Simulated power loss after temp write before slot commit',
      };
    }

    // Write inactive slot and verify read-back checksum BEFORE switching active pointer
    rec.slots[targetIdx] = serialized;
    const verifiedReadBack = this.parseAndVerify(rec.slots[targetIdx], accountId, domain);
    if (!verifiedReadBack) {
      return {
        ok: false,
        code: 'IO',
        field: 'readBack.checksum',
        required: nextSnapshot.checksum,
        actual: 'invalid',
        reason: 'Read-back verification failed before pointer switch',
      };
    }

    if (this.faultHooks.failBeforePointerSwitchOnce) {
      this.faultHooks.failBeforePointerSwitchOnce = false;
      return {
        ok: false,
        code: 'IO',
        field: 'faultInjection.failBeforePointerSwitchOnce',
        required: 'pointer_switched',
        actual: 'interrupted_before_pointer_switch',
        reason: 'Simulated power loss after inactive slot write before pointer switch',
      };
    }

    const prevActive = rec.activeSlot;
    rec.activeSlot = targetIdx;
    if (prevActive !== null) {
      rec.backupSlot = prevActive;
    }

    return {
      ok: true,
      committedRev: nextSnapshot.rev,
      snapshot: deepCloneV3(nextSnapshot),
      persistent: false,
      persistenceNotice: this.persistenceNotice,
    };
  }

  async restoreFromVerifiedBackup(
    accountId: string,
    domain: DomainIdV3
  ): Promise<V3CommitSnapshotResult> {
    const ns = buildV3NamespacePrefix(accountId, domain);
    const rec = this.store.get(ns);
    if (!rec || rec.backupSlot === null) {
      return {
        ok: false,
        code: 'IO',
        field: 'backupSlot',
        required: 'verified_backup',
        actual: null,
        reason: 'No verified backup slot available for recovery',
      };
    }
    const backupSnap = this.parseAndVerify(rec.slots[rec.backupSlot], accountId, domain);
    if (!backupSnap) {
      return {
        ok: false,
        code: 'IO',
        field: 'backupSlot.checksum',
        required: 'valid_sha256',
        actual: 'corrupted',
        reason: 'Backup slot also failed SHA-256 verification',
      };
    }
    rec.activeSlot = rec.backupSlot;
    this._readOnly = false;
    return {
      ok: true,
      committedRev: backupSnap.rev,
      snapshot: deepCloneV3(backupSnap),
      persistent: false,
      persistenceNotice: this.persistenceNotice,
    };
  }

  private buildAuxMemKey(accountId: string, recordKey: string): string {
    if (!accountId || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
      throw new Error(`[V3 Memory] Invalid accountId "${String(accountId)}"`);
    }
    if (!recordKey || !/^[a-zA-Z0-9_.-]+$/.test(recordKey)) {
      throw new Error(`[V3 Memory] Invalid auxiliary recordKey "${String(recordKey)}"`);
    }
    return `pd:v3:${accountId}:aux:${recordKey}`;
  }

  async loadAuxiliaryRecord(accountId: string, recordKey: string): Promise<string | null> {
    return this.auxStore.get(this.buildAuxMemKey(accountId, recordKey)) ?? null;
  }

  async saveAuxiliaryRecord(
    accountId: string,
    recordKey: string,
    payloadJson: string
  ): Promise<boolean> {
    if (this._readOnly) return false;
    this.auxStore.set(this.buildAuxMemKey(accountId, recordKey), String(payloadJson));
    return true;
  }
}
