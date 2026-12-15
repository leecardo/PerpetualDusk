/**
 * V3 IndexedDB Atomic Domain Storage Adapter (`src/storage-adapter/v3/indexedDbV3Adapter.ts`)
 * Implements Q129 & ARCHITECTURE.md §存档协议与恢复.1 & .3:
 *  - Opens ONLY `PerpetualDuskChronicleDB_v3` (never upgrades, writes, or deletes `PerpetualDuskChronicleDB_v2`)
 *  - Single `readwrite` IDB transaction compares `rev`, writes verified domain snapshot AND previous valid backup
 *  - Checksum mismatch enters `readonly_recovery` without auto-resetting to empty save
 *  - Provides explicit read-only legacy V2 inspection/export (`exportLegacyV2ReadOnly`) that aborts on `oldVersion === 0`
 *    so it never creates, upgrades, or mutates a single byte of `PerpetualDuskChronicleDB_v2`!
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
  V3LoadSnapshotResult,
} from './types';

export const V3_IDB_DATABASE_NAME = 'PerpetualDuskChronicleDB_v3' as const;
export const LEGACY_V2_IDB_DATABASE_NAME = 'PerpetualDuskChronicleDB_v2' as const;
const V3_IDB_VERSION = 1;
const STORE_ACTIVE = 'v3_domain_snapshots';
const STORE_BACKUPS = 'v3_domain_backups';

export class IndexedDbV3StorageAdapter implements IV3StorageAdapter {
  readonly kind = 'indexeddb-v3' as const;
  readonly persistent = true as const;
  readonly persistenceNotice = null;

  private idbFactory: IDBFactory | null;
  private db: IDBDatabase | null = null;
  private _readOnly = false;

  constructor(customIdbFactory?: IDBFactory) {
    this.idbFactory =
      customIdbFactory ?? (typeof indexedDB !== 'undefined' ? indexedDB : null);
  }

  get displayLabel(): string {
    return this.db ? 'IndexedDB V3 (PerpetualDuskChronicleDB_v3)' : '未连接 IndexedDB V3';
  }

  get isReadOnly(): boolean {
    return this._readOnly;
  }

  async init(): Promise<boolean> {
    if (!this.idbFactory) return false;
    this.db = await new Promise<IDBDatabase | null>(resolve => {
      try {
        const req = this.idbFactory!.open(V3_IDB_DATABASE_NAME, V3_IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_ACTIVE)) {
            db.createObjectStore(STORE_ACTIVE, { keyPath: 'namespaceKey' });
          }
          if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
            db.createObjectStore(STORE_BACKUPS, { keyPath: 'namespaceKey' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return Boolean(this.db);
  }

  private verifySnap(raw: unknown, accountId: string, domain: DomainIdV3): DomainSnapshotV3 | null {
    if (!raw || typeof raw !== 'object') return null;
    try {
      const snap = raw as DomainSnapshotV3;
      const v = validateDomainSnapshotV3(snap, {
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
    if (!this.db) {
      return { status: 'empty', snapshot: null, backupSnapshot: null, reason: 'IDB_NOT_INITIALIZED' };
    }
    const ns = buildV3NamespacePrefix(accountId, domain);
    return new Promise<V3LoadSnapshotResult>(resolve => {
      try {
        const tx = this.db!.transaction([STORE_ACTIVE, STORE_BACKUPS], 'readonly');
        const activeReq = tx.objectStore(STORE_ACTIVE).get(ns);
        const backupReq = tx.objectStore(STORE_BACKUPS).get(ns);
        tx.oncomplete = () => {
          try {
            const activeRow = activeReq.result;
            const backupRow = backupReq.result;
            const backupSnap = backupRow ? this.verifySnap(backupRow.snapshot, accountId, domain) : null;
            if (!activeRow) {
              resolve({ status: 'empty', snapshot: null, backupSnapshot: backupSnap });
              return;
            }
            const activeSnap = this.verifySnap(activeRow.snapshot, accountId, domain);
            if (!activeSnap) {
              this._readOnly = true;
              resolve({
                status: 'readonly_recovery',
                snapshot: null,
                backupSnapshot: backupSnap,
                reason: 'IDB_ACTIVE_CHECKSUM_MISMATCH',
              });
              return;
            }
            resolve({
              status: 'ok',
              snapshot: deepCloneV3(activeSnap),
              backupSnapshot: backupSnap ? deepCloneV3(backupSnap) : null,
            });
          } catch {
            this._readOnly = true;
            resolve({
              status: 'readonly_recovery',
              snapshot: null,
              backupSnapshot: null,
              reason: 'IDB_ACTIVE_VERIFY_EXCEPTION',
            });
          }
        };
        tx.onerror = () => {
          resolve({ status: 'load_error', snapshot: null, backupSnapshot: null, reason: 'IDB_TX_ERROR' });
        };
      } catch {
        resolve({ status: 'load_error', snapshot: null, backupSnapshot: null, reason: 'IDB_EXCEPTION' });
      }
    });
  }

  async commitDomainSnapshot(
    accountId: string,
    domain: DomainIdV3,
    expectedRev: number,
    nextSnapshot: DomainSnapshotV3
  ): Promise<V3CommitSnapshotResult> {
    if (!this.db || this._readOnly) {
      return {
        ok: false,
        code: 'IO',
        field: 'adapter.isReadOnly',
        required: false,
        actual: true,
        reason: 'IndexedDB V3 unavailable or in read-only recovery mode',
      };
    }

    const ns = buildV3NamespacePrefix(accountId, domain);
    const check = validateDomainSnapshotV3(nextSnapshot, {
      expectedAccountId: accountId,
      expectedDomain: domain,
      verifyChecksum: true,
    });
    if (isIntentFailureV3(check)) return check;

    // Single readwrite transaction compares `rev`, stores previous valid backup, and writes new snapshot!
    return new Promise<V3CommitSnapshotResult>(resolve => {
      let conflictFailure: V3CommitSnapshotResult | null = null;
      try {
        const tx = this.db!.transaction([STORE_ACTIVE, STORE_BACKUPS], 'readwrite');
        const activeStore = tx.objectStore(STORE_ACTIVE);
        const backupStore = tx.objectStore(STORE_BACKUPS);
        const getReq = activeStore.get(ns);

        getReq.onsuccess = () => {
          const existingRow = getReq.result;
          let currentRev = 0;
          let verifiedPrev: DomainSnapshotV3 | null = null;
          if (existingRow) {
            verifiedPrev = this.verifySnap(existingRow.snapshot, accountId, domain);
            if (!verifiedPrev) {
              this._readOnly = true;
              conflictFailure = {
                ok: false,
                code: 'IO',
                field: 'existing.checksum',
                required: 'valid_sha256',
                actual: 'corrupted',
                reason: 'Stored active snapshot failed checksum verification during CAS check',
              };
              tx.abort();
              return;
            }
            currentRev = verifiedPrev.rev;
          }

          if (expectedRev !== currentRev) {
            conflictFailure = {
              ok: false,
              code: 'STALE',
              field: 'expectedRev',
              required: currentRev,
              actual: expectedRev,
              reason: `IndexedDB V3 single-tx CAS conflict on ${ns}: expected ${expectedRev}, found ${currentRev}`,
            };
            tx.abort();
            return;
          }
          if (nextSnapshot.rev < expectedRev + 1) {
            conflictFailure = {
              ok: false,
              code: 'STALE',
              field: 'nextSnapshot.rev',
              required: `>= ${expectedRev + 1}`,
              actual: nextSnapshot.rev,
              reason: `Revision must advance monotonically beyond ${expectedRev} on ${ns}, got ${nextSnapshot.rev}`,
            };
            tx.abort();
            return;
          }

          if (verifiedPrev) {
            backupStore.put({ namespaceKey: ns, snapshot: deepCloneV3(verifiedPrev) });
          }
          activeStore.put({ namespaceKey: ns, snapshot: deepCloneV3(nextSnapshot) });
        };

        tx.oncomplete = () => {
          resolve({
            ok: true,
            committedRev: nextSnapshot.rev,
            snapshot: deepCloneV3(nextSnapshot),
            persistent: true,
            persistenceNotice: null,
          });
        };
        tx.onabort = () => {
          resolve(
            conflictFailure ?? {
              ok: false,
              code: 'IO',
              field: 'idb.transaction',
              required: 'committed',
              actual: 'aborted',
              reason: 'IndexedDB V3 transaction aborted',
            }
          );
        };
        tx.onerror = () => {
          resolve(
            conflictFailure ?? {
              ok: false,
              code: 'IO',
              field: 'idb.transaction',
              required: 'committed',
              actual: 'error',
              reason: 'IndexedDB V3 transaction error',
            }
          );
        };
      } catch (e: any) {
        resolve({
          ok: false,
          code: 'IO',
          field: 'idb.transaction',
          required: 'committed',
          actual: 'exception',
          reason: e?.message || 'IndexedDB V3 exception',
        });
      }
    });
  }

  async restoreFromVerifiedBackup(
    accountId: string,
    domain: DomainIdV3
  ): Promise<V3CommitSnapshotResult> {
    if (!this.db) {
      return {
        ok: false,
        code: 'IO',
        field: 'db',
        required: 'IDBDatabase',
        actual: null,
        reason: 'IDB not initialized',
      };
    }
    const ns = buildV3NamespacePrefix(accountId, domain);
    return new Promise<V3CommitSnapshotResult>(resolve => {
      let restoredSnap: DomainSnapshotV3 | null = null;
      let errRes: V3CommitSnapshotResult | null = null;
      try {
        const tx = this.db!.transaction([STORE_ACTIVE, STORE_BACKUPS], 'readwrite');
        const activeStore = tx.objectStore(STORE_ACTIVE);
        const backupStore = tx.objectStore(STORE_BACKUPS);
        const bReq = backupStore.get(ns);
        bReq.onsuccess = () => {
          const row = bReq.result;
          const valid = row ? this.verifySnap(row.snapshot, accountId, domain) : null;
          if (!valid) {
            errRes = {
              ok: false,
              code: 'IO',
              field: 'backupSnapshot',
              required: 'verified_backup',
              actual: null,
              reason: 'No valid verified backup in IndexedDB V3',
            };
            tx.abort();
            return;
          }
          restoredSnap = deepCloneV3(valid);
          activeStore.put({ namespaceKey: ns, snapshot: restoredSnap });
        };
        tx.oncomplete = () => {
          this._readOnly = false;
          resolve({
            ok: true,
            committedRev: restoredSnap!.rev,
            snapshot: restoredSnap!,
            persistent: true,
            persistenceNotice: null,
          });
        };
        tx.onabort = () => resolve(errRes!);
        tx.onerror = () =>
          resolve(
            errRes ?? {
              ok: false,
              code: 'IO',
              field: 'idb.restore',
              required: 'restored',
              actual: 'error',
              reason: 'Restore transaction failed',
            }
          );
      } catch (e: any) {
        resolve({
          ok: false,
          code: 'IO',
          field: 'idb.restore',
          required: 'restored',
          actual: 'exception',
          reason: e?.message || 'Restore exception',
        });
      }
    });
  }

  private buildAuxNamespaceKey(accountId: string, recordKey: string): string {
    if (!accountId || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
      throw new Error(`[V3 IDB] Invalid accountId "${String(accountId)}"`);
    }
    if (!recordKey || !/^[a-zA-Z0-9_.-]+$/.test(recordKey)) {
      throw new Error(`[V3 IDB] Invalid auxiliary recordKey "${String(recordKey)}"`);
    }
    return `pd:v3:${accountId}:aux:${recordKey}`;
  }

  async loadAuxiliaryRecord(accountId: string, recordKey: string): Promise<string | null> {
    if (!this.db) return null;
    const ns = this.buildAuxNamespaceKey(accountId, recordKey);
    return new Promise<string | null>(resolve => {
      try {
        const tx = this.db!.transaction([STORE_ACTIVE], 'readonly');
        const req = tx.objectStore(STORE_ACTIVE).get(ns);
        tx.oncomplete = () => {
          const row = req.result;
          resolve(row && typeof row.auxPayloadJson === 'string' ? row.auxPayloadJson : null);
        };
        tx.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async saveAuxiliaryRecord(
    accountId: string,
    recordKey: string,
    payloadJson: string
  ): Promise<boolean> {
    if (!this.db || this._readOnly) return false;
    const ns = this.buildAuxNamespaceKey(accountId, recordKey);
    return new Promise<boolean>(resolve => {
      try {
        const tx = this.db!.transaction([STORE_ACTIVE], 'readwrite');
        tx.objectStore(STORE_ACTIVE).put({
          namespaceKey: ns,
          auxPayloadJson: String(payloadJson),
          savedAt: Date.now(),
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  /**
   * Explicit Read-Only Legacy V2 Export (`PerpetualDuskChronicleDB_v2`):
   * NEVER creates, NEVER upgrades, NEVER writes or deletes a single byte in V2!
   */
  static async exportLegacyV2ReadOnly(
    customIdbFactory?: IDBFactory
  ): Promise<{ exists: boolean; exportedJson: string | null }> {
    const idb = customIdbFactory ?? (typeof indexedDB !== 'undefined' ? indexedDB : null);
    if (!idb) return { exists: false, exportedJson: null };

    if (typeof idb.databases === 'function') {
      try {
        const list = await idb.databases();
        const found = list.some(d => d.name === LEGACY_V2_IDB_DATABASE_NAME);
        if (!found) return { exists: false, exportedJson: null };
      } catch {}
    }

    return new Promise(resolve => {
      try {
        // Open without version so existing version is preserved; if oldVersion === 0, abort immediately!
        const req = idb.open(LEGACY_V2_IDB_DATABASE_NAME);
        let abortedFreshCreate = false;
        req.onupgradeneeded = (ev: IDBVersionChangeEvent) => {
          if (ev.oldVersion === 0) {
            abortedFreshCreate = true;
            req.transaction?.abort();
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          if (abortedFreshCreate || !db.objectStoreNames.contains('rolling_buffers')) {
            db.close();
            resolve({ exists: false, exportedJson: null });
            return;
          }
          const tx = db.transaction(['rolling_buffers'], 'readonly');
          const st = tx.objectStore('rolling_buffers');
          const reqA = st.get('A');
          const reqB = st.get('B');
          tx.oncomplete = () => {
            const bA = reqA.result?.bundle ?? null;
            const bB = reqB.result?.bundle ?? null;
            db.close();
            if (!bA && !bB) {
              resolve({ exists: true, exportedJson: null });
              return;
            }
            const latest = bA && bB ? ((bA.savedAt ?? 0) >= (bB.savedAt ?? 0) ? bA : bB) : (bA || bB);
            resolve({
              exists: true,
              exportedJson: JSON.stringify({
                legacyDb: LEGACY_V2_IDB_DATABASE_NAME,
                readOnlyExport: true,
                bundle: latest,
              }),
            });
          };
          tx.onerror = () => {
            db.close();
            resolve({ exists: false, exportedJson: null });
          };
        };
        req.onerror = () => resolve({ exists: false, exportedJson: null });
      } catch {
        resolve({ exists: false, exportedJson: null });
      }
    });
  }
}
