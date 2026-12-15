/**
 * V3 Desktop/Tauri Atomic Dual-Slot Storage Adapter (`src/storage-adapter/v3/tauriFsV3Adapter.ts`)
 * Implements ARCHITECTURE.md §存档协议与恢复.1 & .3:
 *  - Isolated directory `v3/<account>/<normal|expert>/` (never touches V2 `rolling_A.json` / `rolling_B.json`)
 *  - Single-writer mutex lock; if lock cannot be acquired (second instance without reliable mutex), marks `isReadOnly = true`
 *  - Temp-write -> read-back SHA-256 check -> inactive dual-slot replace -> pointer switch
 *  - Power-loss / mid-write crash leaves restart seeing complete rev N or complete rev N+1; tampered checksum enters `readonly_recovery`
 */

import {
  buildV3NamespacePrefix,
  deepCloneV3,
  DomainIdV3,
  DomainSnapshotV3,
  isIntentFailureV3,
  validateDomainSnapshotV3,
} from '../../core-sim/v3';
import type {
  IV3StorageAdapter,
  V3CommitSnapshotResult,
  V3FaultInjectionHooks,
  V3LoadSnapshotResult,
} from './types';

export interface DesktopFsV3Bridge {
  readTextFile(relPath: string): Promise<string | null>;
  writeTempAndReplace(relPath: string, content: string): Promise<void>;
  writeTempOnly?(relPath: string, content: string): Promise<void>;
  acquireExclusiveLock?(lockKey: string): Promise<boolean>;
}

interface PointerFilePayloadV3 {
  namespaceKey: string;
  activeSlot: 0 | 1;
  backupSlot: 0 | 1 | null;
  rev: number;
}

const ACTIVE_TAURI_RUNTIME_WRITER_LOCKS = new Map<string, string>();
let tauriBridgeInstanceSeq = 0;

export class TauriFsV3StorageAdapter implements IV3StorageAdapter {
  readonly kind = 'tauri-fs-v3' as const;
  readonly displayLabel = '桌面原子双槽存档 V3';
  readonly persistent = true as const;
  readonly persistenceNotice = null;

  private bridge: DesktopFsV3Bridge | null;
  private _readOnly = false;
  public faultHooks: V3FaultInjectionHooks = {};
  private commitQueueByNs = new Map<string, Promise<unknown>>();
  constructor(customBridge?: DesktopFsV3Bridge) {
    this.bridge = customBridge ?? TauriFsV3StorageAdapter.detectRuntimeBridge();
  }

  private static detectRuntimeBridge(): DesktopFsV3Bridge | null {
    const g = globalThis as any;
    if (g.__PERPETUAL_DUSK_V3_DESKTOP_FS__) return g.__PERPETUAL_DUSK_V3_DESKTOP_FS__;
    const tauriInvoke = g.__TAURI_INTERNALS__?.invoke || g.__TAURI__?.core?.invoke;
    if (typeof tauriInvoke === 'function') {
      const instanceToken = `tauri_v3_writer_${Date.now()}_${++tauriBridgeInstanceSeq}`;
      const readTextFile = async (relPath: string): Promise<string | null> => {
        try {
          return await tauriInvoke('plugin:fs|read_text_file', { path: `saves/${relPath}` });
        } catch {
          return null;
        }
      };
      const writeTempAndReplace = async (relPath: string, content: string): Promise<void> => {
        const dst = `saves/${relPath}`;
        const tmp = `${dst}.${tauriBridgeInstanceSeq}.tmp`;
        const lastSlash = dst.lastIndexOf('/');
        if (lastSlash > 0) {
          try {
            await tauriInvoke('plugin:fs|mkdir', { path: dst.slice(0, lastSlash), recursive: true });
          } catch {}
        }
        await tauriInvoke('plugin:fs|write_text_file', { path: tmp, contents: content });
        await tauriInvoke('plugin:fs|rename', { oldPath: tmp, newPath: dst });
      };
      return {
        readTextFile,
        writeTempAndReplace,
        async acquireExclusiveLock(lockKey: string): Promise<boolean> {
          const safeKey = lockKey.replace(/[^a-zA-Z0-9_-]/g, '_');
          const inProcOwner = ACTIVE_TAURI_RUNTIME_WRITER_LOCKS.get(safeKey);
          if (inProcOwner && inProcOwner !== instanceToken) {
            return false;
          }
          const lockRelPath = `v3/.${safeKey}.json`;
          const nowMs = Date.now();
          const rawExisting = await readTextFile(lockRelPath);
          if (rawExisting) {
            try {
              const parsed = JSON.parse(rawExisting) as {
                lockKey?: string;
                instanceToken?: string;
                leaseExpiresAtMs?: number;
              };
              if (
                parsed &&
                parsed.instanceToken &&
                parsed.instanceToken !== instanceToken &&
                typeof parsed.leaseExpiresAtMs === 'number' &&
                parsed.leaseExpiresAtMs > nowMs
              ) {
                return false;
              }
            } catch {
              // Corrupted stale lock file can be safely superseded below
            }
          }
          try {
            const payload = JSON.stringify({
              lockKey,
              instanceToken,
              acquiredAtMs: nowMs,
              leaseExpiresAtMs: nowMs + 12 * 3600 * 1000,
            });
            await writeTempAndReplace(lockRelPath, payload);
            const verifyRaw = await readTextFile(lockRelPath);
            if (!verifyRaw) return false;
            const verified = JSON.parse(verifyRaw) as { instanceToken?: string };
            if (verified.instanceToken !== instanceToken) return false;
            ACTIVE_TAURI_RUNTIME_WRITER_LOCKS.set(safeKey, instanceToken);
            return true;
          } catch {
            return false;
          }
        },
      };
    }
    return null;
  }

  static resetRuntimeWriterLocksForTest(): void {
    ACTIVE_TAURI_RUNTIME_WRITER_LOCKS.clear();
  }

  get isReadOnly(): boolean {
    return this._readOnly;
  }

  async init(): Promise<boolean> {
    if (!this.bridge) return false;
    if (typeof this.bridge.acquireExclusiveLock === 'function') {
      let locked = false;
      try {
        locked = await this.bridge.acquireExclusiveLock('pd:v3:desktop:writer_lock');
      } catch {
        locked = false;
      }
      if (!locked) {
        // ARCHITECTURE.md §存档协议.3: "无可靠互斥时第二实例只读"
        this._readOnly = true;
      }
    }
    return true;
  }

  private dirFor(accountId: string, domain: DomainIdV3): string {
    buildV3NamespacePrefix(accountId, domain);
    return `v3/${accountId}/${domain}`;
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
    if (!this.bridge) {
      return { status: 'empty', snapshot: null, backupSnapshot: null, reason: 'NO_FS_BRIDGE' };
    }
    const baseDir = this.dirFor(accountId, domain);
    const ptrTxt = await this.bridge.readTextFile(`${baseDir}/pointer.json`);
    if (!ptrTxt) {
      const raw0 = await this.bridge.readTextFile(`${baseDir}/slot_0.json`);
      const raw1 = await this.bridge.readTextFile(`${baseDir}/slot_1.json`);
      if (!raw0 && !raw1) {
        return { status: 'empty', snapshot: null, backupSnapshot: null };
      }
      this._readOnly = true;
      const s0 = this.parseAndVerify(raw0, accountId, domain);
      const s1 = this.parseAndVerify(raw1, accountId, domain);
      const bestBackup = s0 && s1 ? (s0.rev >= s1.rev ? s0 : s1) : (s0 || s1);
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: bestBackup,
        reason: 'POINTER_MISSING_WITH_SLOT_DATA',
      };
    }

    let ptr: PointerFilePayloadV3 | null = null;
    try {
      ptr = JSON.parse(ptrTxt) as PointerFilePayloadV3;
    } catch {
      ptr = null;
    }

    if (!ptr || (ptr.activeSlot !== 0 && ptr.activeSlot !== 1)) {
      this._readOnly = true;
      const s0 = this.parseAndVerify(await this.bridge.readTextFile(`${baseDir}/slot_0.json`), accountId, domain);
      const s1 = this.parseAndVerify(await this.bridge.readTextFile(`${baseDir}/slot_1.json`), accountId, domain);
      const bestBackup = s0 && s1 ? (s0.rev >= s1.rev ? s0 : s1) : (s0 || s1);
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: bestBackup,
        reason: 'POINTER_CORRUPTED',
      };
    }

    const activeRaw = await this.bridge.readTextFile(`${baseDir}/slot_${ptr.activeSlot}.json`);
    const activeSnap = this.parseAndVerify(activeRaw, accountId, domain);
    const backupSnap =
      ptr.backupSlot !== null
        ? this.parseAndVerify(await this.bridge.readTextFile(`${baseDir}/slot_${ptr.backupSlot}.json`), accountId, domain)
        : null;

    if (!activeSnap) {
      this._readOnly = true;
      return {
        status: 'readonly_recovery',
        snapshot: null,
        backupSnapshot: backupSnap,
        reason: 'ACTIVE_SLOT_CHECKSUM_MISMATCH',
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
    if (!this.bridge || this._readOnly) {
      return {
        ok: false,
        code: 'IO',
        field: 'adapter.isReadOnly',
        required: false,
        actual: true,
        reason: 'Desktop V3 storage adapter is unavailable or in read-only mode',
      };
    }

    const ns = buildV3NamespacePrefix(accountId, domain);
    const baseDir = this.dirFor(accountId, domain);
    const check = validateDomainSnapshotV3(nextSnapshot, {
      expectedAccountId: accountId,
      expectedDomain: domain,
      verifyChecksum: true,
    });
    if (isIntentFailureV3(check)) return check;

    return this.serializeCommit(ns, () =>
      this.commitDomainSnapshotSerialized(ns, baseDir, accountId, domain, expectedRev, nextSnapshot)
    );
  }

  private async commitDomainSnapshotSerialized(
    ns: string,
    baseDir: string,
    accountId: string,
    domain: DomainIdV3,
    expectedRev: number,
    nextSnapshot: DomainSnapshotV3
  ): Promise<V3CommitSnapshotResult> {
    if (!this.bridge || this._readOnly) {
      return {
        ok: false,
        code: 'IO',
        field: 'adapter.isReadOnly',
        required: false,
        actual: true,
        reason: 'Desktop V3 storage adapter entered read-only mode',
      };
    }

    const currentLoaded = await this.loadDomainSnapshot(accountId, domain);
    if (currentLoaded.status === 'readonly_recovery') {
      return {
        ok: false,
        code: 'IO',
        field: 'loadStatus',
        required: 'ok|empty',
        actual: 'readonly_recovery',
        reason: currentLoaded.reason || 'Storage in read-only recovery state',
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
        reason: `Revision conflict on ${ns}: expected ${expectedRev}, current ${currentRev}`,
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
    const ptrTxt = await this.bridge.readTextFile(`${baseDir}/pointer.json`);
    if (ptrTxt) {
      try {
        const p = JSON.parse(ptrTxt) as PointerFilePayloadV3;
        if (p.activeSlot === 0 || p.activeSlot === 1) prevActive = p.activeSlot;
      } catch {}
    }

    const nextSlotIdx: 0 | 1 = prevActive === 0 ? 1 : 0;
    const serialized = JSON.stringify(nextSnapshot);

    if (this.faultHooks.failAfterTempWriteOnce) {
      this.faultHooks.failAfterTempWriteOnce = false;
      if (this.bridge.writeTempOnly) {
        await this.bridge.writeTempOnly(`${baseDir}/slot_${nextSlotIdx}.json`, serialized.slice(0, 32));
      }
      return {
        ok: false,
        code: 'IO',
        field: 'faultInjection.failAfterTempWriteOnce',
        required: 'slot_write_complete',
        actual: 'interrupted_during_tmp',
        reason: 'Simulated power loss while writing .tmp file',
      };
    }

    try {
      await this.bridge.writeTempAndReplace(`${baseDir}/slot_${nextSlotIdx}.json`, serialized);

      // Read-back verification BEFORE pointer switch
      const readBackRaw = await this.bridge.readTextFile(`${baseDir}/slot_${nextSlotIdx}.json`);
      const verified = this.parseAndVerify(readBackRaw, accountId, domain);
      if (!verified) {
        return {
          ok: false,
          code: 'IO',
          field: 'readBack.checksum',
          required: nextSnapshot.checksum,
          actual: 'verification_failed',
          reason: 'Read-back SHA-256 verification failed on inactive slot; active pointer preserved',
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
          reason: 'Simulated power loss after slot write before pointer.json switch',
        };
      }

      const nextPtr: PointerFilePayloadV3 = {
        namespaceKey: ns,
        activeSlot: nextSlotIdx,
        backupSlot: prevActive,
        rev: nextSnapshot.rev,
      };
      await this.bridge.writeTempAndReplace(`${baseDir}/pointer.json`, JSON.stringify(nextPtr));
    } catch (e: any) {
      return {
        ok: false,
        code: 'IO',
        field: 'desktopFs.writeTempAndReplace',
        required: 'atomic_write_success',
        actual: 'io_exception',
        reason: e?.message || 'Desktop FS write failed; previous active pointer preserved',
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
    if (!this.bridge) {
      return {
        ok: false,
        code: 'IO',
        field: 'bridge',
        required: 'DesktopFsV3Bridge',
        actual: null,
        reason: 'No desktop FS bridge',
      };
    }
    const ns = buildV3NamespacePrefix(accountId, domain);
    const baseDir = this.dirFor(accountId, domain);
    const s0 = this.parseAndVerify(await this.bridge.readTextFile(`${baseDir}/slot_0.json`), accountId, domain);
    const s1 = this.parseAndVerify(await this.bridge.readTextFile(`${baseDir}/slot_1.json`), accountId, domain);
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
        reason: 'No valid verified slot found on disk',
      };
    }

    const restoredPtr: PointerFilePayloadV3 = {
      namespaceKey: ns,
      activeSlot: bestSlot,
      backupSlot: null,
      rev: bestSnap.rev,
    };
    try {
      await this.bridge.writeTempAndReplace(`${baseDir}/pointer.json`, JSON.stringify(restoredPtr));
    } catch (e: any) {
      return {
        ok: false,
        code: 'IO',
        field: 'desktopFs.restorePointer',
        required: 'pointer_restored',
        actual: 'io_exception',
        reason: e?.message || 'Failed to persist restored pointer.json',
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

  private buildAuxRelPath(accountId: string, recordKey: string): string {
    if (!accountId || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
      throw new Error(`[V3 Desktop FS] Invalid accountId "${String(accountId)}"`);
    }
    if (!recordKey || !/^[a-zA-Z0-9_.-]+$/.test(recordKey)) {
      throw new Error(`[V3 Desktop FS] Invalid auxiliary recordKey "${String(recordKey)}"`);
    }
    return `v3/${accountId}/aux/${recordKey}.json`;
  }

  async loadAuxiliaryRecord(accountId: string, recordKey: string): Promise<string | null> {
    if (!this.bridge) return null;
    const relPath = this.buildAuxRelPath(accountId, recordKey);
    try {
      return await this.bridge.readTextFile(relPath);
    } catch {
      return null;
    }
  }

  async saveAuxiliaryRecord(
    accountId: string,
    recordKey: string,
    payloadJson: string
  ): Promise<boolean> {
    if (!this.bridge || this._readOnly) return false;
    const relPath = this.buildAuxRelPath(accountId, recordKey);
    try {
      await this.bridge.writeTempAndReplace(relPath, String(payloadJson));
      return true;
    } catch {
      return false;
    }
  }
}
