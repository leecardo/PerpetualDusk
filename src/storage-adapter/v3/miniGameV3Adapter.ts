/**
 * V3 Mini-Game KV Dual-Slot Isolated Storage Adapter (`src/storage-adapter/v3/miniGameV3Adapter.ts`)
 * Strictly uses `pd:v3:<account>:<normal|expert>:` prefix, never touching V2 `pd_v2_` keys!
 */

import {
  buildV3NamespacePrefix,
  deepCloneV3,
  DomainIdV3,
  DomainSnapshotV3,
  isIntentFailureV3,
  validateDomainSnapshotV3,
} from '../../core-sim/v3';
import type { MiniGameKvApi } from '../miniGameAdapter';
import type {
  IV3StorageAdapter,
  V3CommitSnapshotResult,
  V3FaultInjectionHooks,
  V3LoadSnapshotResult,
} from './types';

interface MiniGamePointerV3 {
  activeSlot: 0 | 1;
  backupSlot: 0 | 1 | null;
  rev: number;
}

export class MiniGameV3StorageAdapter implements IV3StorageAdapter {
  readonly kind = 'minigame-kv-v3' as const;
  readonly displayLabel = '小游戏云端KV V3';
  readonly persistent = true as const;
  readonly persistenceNotice = null;

  private api: MiniGameKvApi | null;
  private _readOnly = false;
  public faultHooks: V3FaultInjectionHooks = {};
  private commitQueueByNs = new Map<string, Promise<unknown>>();
  constructor(customApi?: MiniGameKvApi) {
    const g = globalThis as any;
    this.api = customApi || g.wx || g.tt || null;
  }

  get isReadOnly(): boolean {
    return this._readOnly;
  }

  async init(): Promise<boolean> {
    return Boolean(this.api && typeof this.api.getStorage === 'function');
  }

  private rawGet(fullKey: string): Promise<string | null> {
    if (!this.api) return Promise.resolve(null);
    return new Promise(resolve => {
      this.api!.getStorage({
        key: fullKey,
        success: res => {
          if (res?.data === undefined || res?.data === null) resolve(null);
          else resolve(typeof res.data === 'string' ? res.data : JSON.stringify(res.data));
        },
        fail: () => resolve(null),
      });
    });
  }

  private rawSet(fullKey: string, data: string): Promise<boolean> {
    if (!this.api) return Promise.resolve(false);
    return new Promise(resolve => {
      this.api!.setStorage({
        key: fullKey,
        data,
        success: () => resolve(true),
        fail: () => resolve(false),
      });
    });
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
    const ptrTxt = await this.rawGet(`${ns}:pointer`);
    if (!ptrTxt) {
      const raw0 = await this.rawGet(`${ns}:slot_0`);
      const raw1 = await this.rawGet(`${ns}:slot_1`);
      if (!raw0 && !raw1) {
        return { status: 'empty', snapshot: null, backupSnapshot: null };
      }
      this._readOnly = true;
      const s0 = this.parseAndVerify(raw0, accountId, domain);
      const s1 = this.parseAndVerify(raw1, accountId, domain);
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: s0 && s1 ? (s0.rev >= s1.rev ? s0 : s1) : (s0 || s1),
        reason: 'MINIGAME_POINTER_MISSING_WITH_SLOT_DATA',
      };
    }
    let ptr: MiniGamePointerV3 | null = null;
    try {
      ptr = JSON.parse(ptrTxt) as MiniGamePointerV3;
    } catch {
      ptr = null;
    }
    if (!ptr || (ptr.activeSlot !== 0 && ptr.activeSlot !== 1)) {
      this._readOnly = true;
      const s0 = this.parseAndVerify(await this.rawGet(`${ns}:slot_0`), accountId, domain);
      const s1 = this.parseAndVerify(await this.rawGet(`${ns}:slot_1`), accountId, domain);
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: s0 && s1 ? (s0.rev >= s1.rev ? s0 : s1) : (s0 || s1),
        reason: 'MINIGAME_POINTER_CORRUPTED',
      };
    }
    const activeSnap = this.parseAndVerify(await this.rawGet(`${ns}:slot_${ptr.activeSlot}`), accountId, domain);
    const backupSnap =
      ptr.backupSlot !== null
        ? this.parseAndVerify(await this.rawGet(`${ns}:slot_${ptr.backupSlot}`), accountId, domain)
        : null;

    if (!activeSnap) {
      this._readOnly = true;
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: backupSnap,
        reason: 'MINIGAME_ACTIVE_CHECKSUM_MISMATCH',
      };
    }

    return {
      status: 'ok',
      snapshot: deepCloneV3(activeSnap),
      backupSnapshot: backupSnap ? deepCloneV3(backupSnap) : null,
    };
  }

  private serializeCommit<T>(ns: string, task: () => Promise<T>): Promise<T> {
    const prev = this.commitQueueByNs.get(ns) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(task);
    const tail = run.finally(() => {
      if (this.commitQueueByNs.get(ns) === tail) {
        this.commitQueueByNs.delete(ns);
      }
    });
    this.commitQueueByNs.set(ns, tail);
    return run;
  }

  async commitDomainSnapshot(
    accountId: string,
    domain: DomainIdV3,
    expectedRev: number,
    nextSnapshot: DomainSnapshotV3
  ): Promise<V3CommitSnapshotResult> {
    if (!this.api || this._readOnly) {
      return {
        ok: false,
        code: 'IO',
        field: 'adapter.isReadOnly',
        required: false,
        actual: true,
        reason: 'MiniGame V3 adapter unavailable or in read-only mode',
      };
    }
    const ns = buildV3NamespacePrefix(accountId, domain);
    const check = validateDomainSnapshotV3(nextSnapshot, {
      expectedAccountId: accountId,
      expectedDomain: domain,
      verifyChecksum: true,
    });
    if (isIntentFailureV3(check)) return check;

    return this.serializeCommit(ns, () =>
      this.commitDomainSnapshotSerialized(ns, accountId, domain, expectedRev, nextSnapshot)
    );
  }

  private async commitDomainSnapshotSerialized(
    ns: string,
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
        reason: 'MiniGame V3 adapter entered read-only mode',
      };
    }

    const currentLoaded = await this.loadDomainSnapshot(accountId, domain);
    if (currentLoaded.status === 'readonly_recovery') {
      return {
        ok: false,
        code: 'IO',
        field: 'status',
        required: 'ok|empty',
        actual: 'readonly_recovery',
        reason: 'MiniGame storage is in read-only recovery state',
      };
    }
    const currentRev = currentLoaded.snapshot ? currentLoaded.snapshot.rev : 0;
    if (expectedRev !== currentRev) {
      return {
        ok: false,
        code: 'STALE',
        field: 'expectedRev',
        required: currentRev,
        actual: expectedRev,
        reason: `Revision mismatch on ${ns}: expected ${expectedRev}, found ${currentRev}`,
      };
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

    let prevActive: 0 | 1 | null = null;
    const ptrTxt = await this.rawGet(`${ns}:pointer`);
    if (ptrTxt) {
      try {
        const p = JSON.parse(ptrTxt) as MiniGamePointerV3;
        if (p.activeSlot === 0 || p.activeSlot === 1) prevActive = p.activeSlot;
      } catch {}
    }

    const nextIdx: 0 | 1 = prevActive === 0 ? 1 : 0;
    const serialized = JSON.stringify(nextSnapshot);

    if (this.faultHooks.failAfterTempWriteOnce) {
      this.faultHooks.failAfterTempWriteOnce = false;
      return {
        ok: false,
        code: 'IO',
        field: 'faultInjection.failAfterTempWriteOnce',
        required: 'complete',
        actual: 'interrupted',
        reason: 'Simulated write failure before inactive slot write',
      };
    }

    const wroteSlot = await this.rawSet(`${ns}:slot_${nextIdx}`, serialized);
    if (!wroteSlot) {
      return {
        ok: false,
        code: 'IO',
        field: `${ns}:slot_${nextIdx}`,
        required: 'setStorage_success',
        actual: 'setStorage_failed',
        reason: 'MiniGame setStorage failed on inactive slot; old pointer retained',
      };
    }

    const verified = this.parseAndVerify(await this.rawGet(`${ns}:slot_${nextIdx}`), accountId, domain);
    if (!verified) {
      return {
        ok: false,
        code: 'IO',
        field: 'readBack.checksum',
        required: nextSnapshot.checksum,
        actual: 'invalid',
        reason: 'MiniGame read-back SHA-256 verification failed',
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
        reason: 'Simulated interruption before MiniGame pointer switch',
      };
    }

    const nextPtr: MiniGamePointerV3 = {
      activeSlot: nextIdx,
      backupSlot: prevActive,
      rev: nextSnapshot.rev,
    };
    const wrotePtr = await this.rawSet(`${ns}:pointer`, JSON.stringify(nextPtr));
    if (!wrotePtr) {
      return {
        ok: false,
        code: 'IO',
        field: `${ns}:pointer`,
        required: 'pointer_write_success',
        actual: 'pointer_write_failed',
        reason: 'MiniGame pointer switch failed; old pointer preserved',
      };
    }

    return {
      ok: true,
      committedRev: nextSnapshot.rev,
      snapshot: deepCloneV3(nextSnapshot),
      persistent: true,
      persistenceNotice: null,
    };
  }

  async restoreFromVerifiedBackup(
    accountId: string,
    domain: DomainIdV3
  ): Promise<V3CommitSnapshotResult> {
    const ns = buildV3NamespacePrefix(accountId, domain);
    const s0 = this.parseAndVerify(await this.rawGet(`${ns}:slot_0`), accountId, domain);
    const s1 = this.parseAndVerify(await this.rawGet(`${ns}:slot_1`), accountId, domain);
    const bestSlot: 0 | 1 | null =
      s0 && s1 ? (s0.rev >= s1.rev ? 0 : 1) : s0 ? 0 : s1 ? 1 : null;
    const bestSnap = bestSlot === 0 ? s0 : bestSlot === 1 ? s1 : null;
    if (bestSlot === null || !bestSnap) {
      return {
        ok: false,
        code: 'IO',
        field: 'backupSlot',
        required: 'valid_backup',
        actual: null,
        reason: 'No valid backup slot in MiniGame KV',
      };
    }
    const ok = await this.rawSet(
      `${ns}:pointer`,
      JSON.stringify({ activeSlot: bestSlot, backupSlot: null, rev: bestSnap.rev })
    );
    if (!ok) {
      return {
        ok: false,
        code: 'IO',
        field: `${ns}:pointer`,
        required: 'pointer_restored',
        actual: 'failed',
        reason: 'Failed to write restored pointer',
      };
    }
    this._readOnly = false;
    return {
      ok: true,
      committedRev: bestSnap.rev,
      snapshot: deepCloneV3(bestSnap),
      persistent: true,
      persistenceNotice: null,
    };
  }

  private buildAuxKvKey(accountId: string, recordKey: string): string {
    if (!accountId || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
      throw new Error(`[V3 MiniGame KV] Invalid accountId "${String(accountId)}"`);
    }
    if (!recordKey || !/^[a-zA-Z0-9_.-]+$/.test(recordKey)) {
      throw new Error(`[V3 MiniGame KV] Invalid auxiliary recordKey "${String(recordKey)}"`);
    }
    return `pd:v3:${accountId}:aux:${recordKey}`;
  }

  async loadAuxiliaryRecord(accountId: string, recordKey: string): Promise<string | null> {
    return this.rawGet(this.buildAuxKvKey(accountId, recordKey));
  }

  async saveAuxiliaryRecord(
    accountId: string,
    recordKey: string,
    payloadJson: string
  ): Promise<boolean> {
    if (this._readOnly) return false;
    return this.rawSet(this.buildAuxKvKey(accountId, recordKey), String(payloadJson));
  }
}
