/**
 * PerpetualDusk V4 · Browser IndexedDB Dual-Bank Single-Transaction CAS Adapter
 * Database name locked to "PerpetualDuskChronicleDB_v4"; never touches legacy DBs.
 */

import type { ChronicleSaveEnvelopeV4 } from '../../core-sim/v4/contracts/index.js';
import {
  evaluateBackupRestoreV4,
  evaluateDualBankCasCommitV4,
  evaluateDualBankLoadV4,
  parseAndVerifyBankJsonV4,
  sealEnvelopeV4,
} from './casProtocol.js';
import type {
  DualBankSlotRecordV4,
  IV4StorageAdapter,
  StorageBankIdV4,
  V4CasCommitOptions,
  V4CasCommitResult,
  V4LoadSlotResult,
  V4SlotCoordinate,
} from './types.js';
import {
  formatRollingRosterKeyV4,
  formatSlotStorageKeyV4,
  V4_IDB_DATABASE_NAME,
  V4_IDB_STORE_NAME,
  V4_MINIGAME_PREFIX,
} from './types.js';

export interface MinimalIdbBackendV4 {
  readonly dbName: string;
  runRead<T>(storeName: string, fn: (map: ReadonlyMap<string, DualBankSlotRecordV4>) => T, onlyKey?: string): Promise<T>;
  runReadWrite<T>(storeName: string, fn: (map: Map<string, DualBankSlotRecordV4>) => T, onlyKey?: string): Promise<T>;
}

class BrowserNativeIdbBackendV4 implements MinimalIdbBackendV4 {
  public readonly dbName = V4_IDB_DATABASE_NAME;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    const p = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const req = indexedDB.open(V4_IDB_DATABASE_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(V4_IDB_STORE_NAME)) {
          db.createObjectStore(V4_IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (settled) { try { db.close(); } catch {} return; }
        settled = true;
        const clear = () => { if (this.dbPromise === p) this.dbPromise = null; };
        db.onclose = clear;
        db.onversionchange = () => { clear(); try { db.close(); } catch {} };
        resolve(db);
      };
      req.onerror = () => {
        if (settled) return;
        settled = true;
        if (this.dbPromise === p) this.dbPromise = null;
        reject(req.error ?? new Error('IDB_OPEN_ERROR'));
      };
      req.onblocked = () => {
        if (settled) return;
        settled = true;
        if (this.dbPromise === p) this.dbPromise = null;
        reject(new Error('IDB_OPEN_BLOCKED'));
      };
    });
    this.dbPromise = p;
    p.catch(() => { if (this.dbPromise === p) this.dbPromise = null; });
    return p;
  }

  private beginTx(db: IDBDatabase, storeName: string, mode: IDBTransactionMode): IDBTransaction {
    try {
      return db.transaction(storeName, mode);
    } catch (err) {
      this.dbPromise = null;
      throw err;
    }
  }

  public async runRead<T>(storeName: string, fn: (map: ReadonlyMap<string, DualBankSlotRecordV4>) => T, onlyKey?: string): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readonly'); } catch (err) { reject(err); return; }
      const st = tx.objectStore(storeName);
      const map = new Map<string, DualBankSlotRecordV4>();
      if (onlyKey !== undefined) {
        const getReq = st.get(onlyKey);
        getReq.onsuccess = () => {
          if (getReq.result !== undefined) map.set(onlyKey, getReq.result as DualBankSlotRecordV4);
          try { resolve(fn(map)); } catch (err) { reject(err); }
        };
        getReq.onerror = () => reject(getReq.error);
      } else {
        const cursorReq = st.openCursor();
        cursorReq.onsuccess = () => {
          const cur = cursorReq.result;
          if (cur) { map.set(String(cur.key), cur.value as DualBankSlotRecordV4); return cur.continue(); }
          try { resolve(fn(map)); } catch (err) { reject(err); }
        };
        cursorReq.onerror = () => reject(cursorReq.error);
      }
      tx.onerror = () => reject(tx.error ?? new Error('IDB_READ_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_READ_TX_ABORTED'));
    });
  }

  public async runReadWrite<T>(storeName: string, fn: (map: Map<string, DualBankSlotRecordV4>) => T, onlyKey?: string): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readwrite'); } catch (err) { reject(err); return; }
      const st = tx.objectStore(storeName);
      const map = new Map<string, DualBankSlotRecordV4>();
      const initialKeys = new Set<string>();
      let out!: T;
      const finish = () => {
        try {
          out = fn(map);
          for (const oldKey of initialKeys) { if (!map.has(oldKey)) st.delete(oldKey); }
          for (const [k, v] of map.entries()) st.put(v, k);
        } catch (err) {
          try { tx.abort(); } catch {}
          reject(err);
        }
      };
      if (onlyKey !== undefined) {
        const getReq = st.get(onlyKey);
        getReq.onsuccess = () => {
          if (getReq.result !== undefined) { initialKeys.add(onlyKey); map.set(onlyKey, getReq.result as DualBankSlotRecordV4); }
          finish();
        };
        getReq.onerror = () => reject(getReq.error ?? new Error('IDB_RW_GET_ERROR'));
      } else {
        const cursorReq = st.openCursor();
        cursorReq.onsuccess = () => {
          const cur = cursorReq.result;
          if (cur) { const k = String(cur.key); initialKeys.add(k); map.set(k, cur.value as DualBankSlotRecordV4); return cur.continue(); }
          finish();
        };
        cursorReq.onerror = () => reject(cursorReq.error ?? new Error('IDB_RW_CURSOR_ERROR'));
      }
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error ?? new Error('IDB_RW_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_RW_TX_ABORTED'));
    });
  }
}

export function createSimulatedIdbHostV4(): {
  readonly openedDatabases: Set<string>;
  createBackend(dbName?: string): MinimalIdbBackendV4;
} {
  const dbs = new Map<string, Map<string, DualBankSlotRecordV4>>();
  const openedDatabases = new Set<string>();
  let mutex: Promise<void> = Promise.resolve();

  return {
    openedDatabases,
    createBackend(dbName = V4_IDB_DATABASE_NAME): MinimalIdbBackendV4 {
      openedDatabases.add(dbName);
      if (!dbs.has(dbName)) dbs.set(dbName, new Map());
      const table = dbs.get(dbName)!;
      return {
        dbName,
        async runRead<T>(_storeName: string, fn: (map: ReadonlyMap<string, DualBankSlotRecordV4>) => T): Promise<T> {
          const prev = mutex;
          let release!: () => void;
          mutex = new Promise((r) => { release = r; });
          await prev;
          try { return fn(table); } finally { release(); }
        },
        async runReadWrite<T>(_storeName: string, fn: (map: Map<string, DualBankSlotRecordV4>) => T): Promise<T> {
          const prev = mutex;
          let release!: () => void;
          mutex = new Promise((r) => { release = r; });
          await prev;
          try { return fn(table); } finally { release(); }
        },
      };
    },
  };
}

export class IndexedDbV4StorageAdapter implements IV4StorageAdapter {
  public readonly adapterKind = 'indexeddb' as const;
  private readonly backend: MinimalIdbBackendV4;

  public constructor(backend?: MinimalIdbBackendV4) {
    if (backend && backend.dbName !== V4_IDB_DATABASE_NAME) {
      throw new Error(`IndexedDbV4StorageAdapter requires dbName ${V4_IDB_DATABASE_NAME}`);
    }
    this.backend = backend ?? new BrowserNativeIdbBackendV4();
  }

  public async loadSlot(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    const key = formatSlotStorageKeyV4(coord);
    return this.backend.runRead(V4_IDB_STORE_NAME, (map) => evaluateDualBankLoadV4(map.get(key) ?? null, coord), key);
  }

  public async commitSlotCas(
    coord: V4SlotCoordinate,
    nextDraft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
    options: V4CasCommitOptions,
  ): Promise<V4CasCommitResult> {
    const key = formatSlotStorageKeyV4(coord);
    return this.backend.runReadWrite(V4_IDB_STORE_NAME, (map) => {
      const { result, nextRecord } = evaluateDualBankCasCommitV4(map.get(key) ?? null, coord, nextDraft, options);
      if (nextRecord) map.set(key, nextRecord);
      return result;
    }, key);
  }

  public async restoreVerifiedBackup(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    const key = formatSlotStorageKeyV4(coord);
    return this.backend.runReadWrite(V4_IDB_STORE_NAME, (map) => {
      const { loadResult, repairedRecord } = evaluateBackupRestoreV4(map.get(key) ?? null, coord);
      if (repairedRecord) map.set(key, repairedRecord);
      return loadResult;
    }, key);
  }

  public async freezeExpertPermadeath(coord: V4SlotCoordinate, expectedRev: number): Promise<V4CasCommitResult> {
    if (coord.domain !== 'expert') {
      return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    }
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    const { payloadSha256: _h, ...rest } = loaded.envelope;
    return this.commitSlotCas(coord, { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true }, { expectedRev });
  }

  public async exportWholeSaveJson(coord: V4SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? JSON.stringify(sealEnvelopeV4(loaded.envelope)) : null;
  }

  public async importWholeSaveJson(coord: V4SlotCoordinate, rawJson: string): Promise<V4CasCommitResult> {
    const verified = parseAndVerifyBankJsonV4(rawJson, coord);
    if (!verified.ok || !verified.envelope) return { status: 'INVALID_ENVELOPE', errorCode: verified.errorCode };
    const loaded = await this.loadSlot(coord);
    const currentRev = loaded.envelope?.rev ?? 0;
    if (verified.envelope.rev < currentRev + 1) {
      return { status: 'STALE_REV', currentRev, errorCode: 'IMPORT_REV_NOT_NEWER' };
    }
    const { payloadSha256: _h, ...draft } = verified.envelope;
    return this.commitSlotCas(coord, draft, { expectedRev: currentRev });
  }

  public async readRollingBankV4(accountId: string, tag: StorageBankIdV4): Promise<string | null> {
    const key = formatRollingRosterKeyV4(accountId);
    const rec = await this.backend.runRead(V4_IDB_STORE_NAME, map =>
      map.has(key) ? map.get(key) : { activeBank: null, bankA: null, bankB: null }, key);
    if (rec && rec.activeBank === null && rec.bankA === null && rec.bankB === null) return null;
    if (!rec || (rec.bankA == null && rec.bankB == null)) {
      throw new Error('INVALID_ROLLING_RECORD');
    }
    return tag === 'A' ? rec.bankA : rec.bankB;
  }

  public async writeRollingBankV4(accountId: string, tag: StorageBankIdV4, rawJson: string): Promise<boolean> {
    const key = formatRollingRosterKeyV4(accountId);
    return this.backend.runReadWrite(V4_IDB_STORE_NAME, (map) => {
      const cur = map.get(key) ?? { activeBank: null, bankA: null, bankB: null };
      map.set(key, {
        activeBank: tag,
        bankA: tag === 'A' ? rawJson : cur.bankA,
        bankB: tag === 'B' ? rawJson : cur.bankB,
      });
      return true;
    }, key);
  }

  public async wipeRollingBanksV4(accountId: string): Promise<boolean> {
    const prefix = `${V4_MINIGAME_PREFIX}:${accountId}:`;
    return this.backend.runReadWrite(V4_IDB_STORE_NAME, (map) => {
      for (const k of Array.from(map.keys())) {
        if (k.startsWith(prefix)) map.delete(k);
      }
      return true;
    });
  }
}
