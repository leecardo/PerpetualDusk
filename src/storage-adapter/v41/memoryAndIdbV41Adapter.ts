/**
 * PerpetualDusk V4.1 / V4.3 · In-Memory & Browser IndexedDB (PerpetualDuskChronicleDB_v41) CAS Adapters
 * Integrates Domain Shared Vault (`vault43:${accountId}:${domain}:shared`) Dual-Bank split & O(1) point reads.
 */

import { applyIntentV42, readReceiptV42, type CrossIntentV42 } from './crossStoreV42.js';
import { readArchiveSnapshotV42 } from './archiveSnapshotV42.js';
import { decodeArchiveCodeToEnvelopeV41, encodeEnvelopeToArchiveCodeV41 } from './archiveCodecV41.js';
import {
  evaluateDualBankLoadV41,
  parseAndVerifyBankJsonV41,
  sealEnvelopeV41,
} from './casProtocolV41.js';
import {
  evaluateVaultAwareBackupRestoreV43,
  evaluateVaultAwareCasCommitOnRecordsV43,
  formatDomainVaultKeyV43,
  hydrateSlotLoadWithDomainVaultV43,
  stripVaultPointerForStandaloneExportV43,
} from './domainVaultV43.js';
import {
  formatSlotStorageKeyV41,
  V41_IDB_DATABASE_NAME,
  V41_IDB_STORE_NAME,
  type ChronicleEnvelopeDraftV41,
  type DualBankSlotRecordV41,
  type IV41StorageAdapter,
  type V41CasCommitOptions,
  type V41CasCommitResult,
  type V41LoadSlotResult,
  type V41SlotCoordinate,
} from './typesV41.js';

export async function runImportJsonOnAdapterV41(
  adapter: IV41StorageAdapter,
  coord: V41SlotCoordinate,
  rawJson: string,
): Promise<V41CasCommitResult> {
  const verified = parseAndVerifyBankJsonV41(rawJson, coord);
  if (!verified.ok || !verified.envelope) {
    return {
      status: verified.isUnsupportedSchema ? 'UNSUPPORTED_SAVE_SCHEMA' : 'INVALID_ENVELOPE',
      errorCode: verified.errorCode,
    };
  }
  const loaded = await adapter.loadSlot(coord);
  const currentRev = loaded.envelope?.rev ?? loaded.rawSlotRev ?? 0;
  const { payloadSha256: _h, ...draft } = verified.envelope;
  return adapter.commitSlotCas(
    coord,
    { ...draft, rev: currentRev + 1 },
    { expectedRev: currentRev, forceRepairCorruptedVaultOnImport: true },
  );
}

export async function runImportArchiveCodeOnAdapterV41(
  adapter: IV41StorageAdapter,
  coord: V41SlotCoordinate,
  rawCode: string,
): Promise<V41CasCommitResult> {
  const decoded = decodeArchiveCodeToEnvelopeV41(rawCode, coord);
  if (!decoded.ok || !decoded.envelope) {
    return {
      status: decoded.isUnsupportedSchema ? 'UNSUPPORTED_SAVE_SCHEMA' : 'INVALID_ENVELOPE',
      errorCode: decoded.errorCode,
    };
  }
  const loaded = await adapter.loadSlot(coord);
  const currentRev = loaded.envelope?.rev ?? loaded.rawSlotRev ?? 0;
  const { payloadSha256: _h, ...draft } = decoded.envelope;
  return adapter.commitSlotCas(
    coord,
    { ...draft, rev: currentRev + 1 },
    { expectedRev: currentRev, forceRepairCorruptedVaultOnImport: true },
  );
}

export class MemoryV41StorageAdapter implements IV41StorageAdapter {
  public readonly adapterKind = 'memory' as const;
  private readonly store = new Map<string, DualBankSlotRecordV41>();

  public async readArchiveSnapshot() { return readArchiveSnapshotV42(this.store); }
  public async readReceipt(id: string) { return readReceiptV42(this.store, id); }
  public async applyIntent(intent: CrossIntentV42, publish: boolean, valid: () => boolean) {
    return applyIntentV42(this.store, intent, publish, valid);
  }

  public inspectRawRecord(coord: V41SlotCoordinate): DualBankSlotRecordV41 | undefined {
    return this.store.get(formatSlotStorageKeyV41(coord));
  }

  public inspectDomainVaultRecord(coord: Pick<V41SlotCoordinate, 'accountId' | 'domain'>): DualBankSlotRecordV41 | undefined {
    return this.store.get(formatDomainVaultKeyV43(coord));
  }

  public tamperRawBankForTest(coord: V41SlotCoordinate, bank: 'A' | 'B', rawPayload: string): void {
    const key = formatSlotStorageKeyV41(coord);
    const cur = this.store.get(key) ?? { activeBank: bank, bankA: null, bankB: null };
    this.store.set(key, {
      ...cur,
      bankA: bank === 'A' ? rawPayload : cur.bankA,
      bankB: bank === 'B' ? rawPayload : cur.bankB,
    });
  }

  public tamperVaultBankForTest(coord: Pick<V41SlotCoordinate, 'accountId' | 'domain'>, bank: 'A' | 'B', rawPayload: string): void {
    const key = formatDomainVaultKeyV43(coord);
    const cur = this.store.get(key) ?? { activeBank: bank, bankA: null, bankB: null };
    this.store.set(key, {
      ...cur,
      bankA: bank === 'A' ? rawPayload : cur.bankA,
      bankB: bank === 'B' ? rawPayload : cur.bankB,
    });
  }

  public async loadSlot(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    const slotLoad = evaluateDualBankLoadV41(this.store.get(formatSlotStorageKeyV41(coord)) ?? null, coord);
    return hydrateSlotLoadWithDomainVaultV43(slotLoad, this.store.get(formatDomainVaultKeyV43(coord)) ?? null, coord);
  }

  public async commitSlotCas(
    coord: V41SlotCoordinate,
    nextDraft: ChronicleEnvelopeDraftV41,
    options: V41CasCommitOptions,
  ): Promise<V41CasCommitResult> {
    const sKey = formatSlotStorageKeyV41(coord);
    const vKey = formatDomainVaultKeyV43(coord);
    const { result, nextSlotRecord, nextVaultRecord, vaultChanged } = evaluateVaultAwareCasCommitOnRecordsV43(
      this.store.get(sKey) ?? null,
      this.store.get(vKey) ?? null,
      coord,
      nextDraft,
      options,
    );
    if (nextSlotRecord) this.store.set(sKey, nextSlotRecord);
    if (vaultChanged && nextVaultRecord) this.store.set(vKey, nextVaultRecord);
    return result;
  }

  public async restoreVerifiedBackup(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    const sKey = formatSlotStorageKeyV41(coord);
    const vKey = formatDomainVaultKeyV43(coord);
    const { loadResult, repairedSlotRecord, repairedVaultRecord } = evaluateVaultAwareBackupRestoreV43(
      this.store.get(sKey) ?? null,
      this.store.get(vKey) ?? null,
      coord,
    );
    if (repairedSlotRecord) this.store.set(sKey, repairedSlotRecord);
    if (repairedVaultRecord) this.store.set(vKey, repairedVaultRecord);
    return loadResult;
  }

  public async freezeExpertPermadeath(coord: V41SlotCoordinate, expectedRev: number): Promise<V41CasCommitResult> {
    if (coord.domain !== 'expert') {
      return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    }
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    const { payloadSha256: _h, ...rest } = loaded.envelope;
    return this.commitSlotCas(coord, { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true, runtime: { ...loaded.envelope.runtime, life: 0 } }, { expectedRev });
  }

  public async exportWholeSaveJson(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? JSON.stringify(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importWholeSaveJson(coord: V41SlotCoordinate, rawJson: string): Promise<V41CasCommitResult> {
    return runImportJsonOnAdapterV41(this, coord, rawJson);
  }

  public async exportArchiveCode(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? encodeEnvelopeToArchiveCodeV41(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importArchiveCode(coord: V41SlotCoordinate, rawCode: string): Promise<V41CasCommitResult> {
    return runImportArchiveCodeOnAdapterV41(this, coord, rawCode);
  }

  public async deleteSlot(coord: V41SlotCoordinate): Promise<void> {
    this.store.delete(formatSlotStorageKeyV41(coord));
  }

  public async wipeAllSlots(domain?: 'normal' | 'expert'): Promise<void> {
    if (!domain) {
      this.store.clear();
      return;
    }
    for (const k of [...this.store.keys()]) {
      if (k.includes(`:${domain}:`)) this.store.delete(k);
    }
  }
}

export interface MinimalIdbBackendV41 {
  readonly dbName: string;
  runRead<T>(storeName: string, fn: (map: ReadonlyMap<string, DualBankSlotRecordV41>) => T): Promise<T>;
  runReadWrite<T>(storeName: string, fn: (map: Map<string, DualBankSlotRecordV41>) => T): Promise<T>;
  getOne?<T>(storeName: string, key: string, fn: (row: DualBankSlotRecordV41 | undefined) => T): Promise<T>;
  getMany?<T>(storeName: string, keys: readonly string[], fn: (map: ReadonlyMap<string, DualBankSlotRecordV41>) => T): Promise<T>;
  mutateKeys?<T>(storeName: string, keys: readonly string[], fn: (map: Map<string, DualBankSlotRecordV41>) => T): Promise<T>;
}

function createTrackedWriteMap(seed: ReadonlyMap<string, DualBankSlotRecordV41>) {
  const map = new Map<string, DualBankSlotRecordV41>(seed);
  const dirty = new Set<string>();
  const deleted = new Set<string>();
  const origSet = map.set.bind(map);
  const origDel = map.delete.bind(map);
  const origClear = map.clear.bind(map);
  map.set = (k: string, v: DualBankSlotRecordV41) => { dirty.add(k); deleted.delete(k); return origSet(k, v); };
  map.delete = (k: string) => {
    const had = origDel(k);
    if (had || seed.has(k)) { dirty.delete(k); deleted.add(k); }
    return had;
  };
  map.clear = () => { for (const k of seed.keys()) deleted.add(k); dirty.clear(); origClear(); };
  return { map, dirty, deleted };
}

class BrowserNativeIdbBackendV41 implements MinimalIdbBackendV41 {
  public readonly dbName = V41_IDB_DATABASE_NAME;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    const p = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const req = indexedDB.open(V41_IDB_DATABASE_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(V41_IDB_STORE_NAME)) {
          db.createObjectStore(V41_IDB_STORE_NAME);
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

  public async getOne<T>(storeName: string, key: string, fn: (row: DualBankSlotRecordV41 | undefined) => T): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readonly'); } catch (err) { reject(err); return; }
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => {
        try { resolve(fn(req.result as DualBankSlotRecordV41 | undefined)); } catch (error) { reject(error); }
      };
      req.onerror = () => reject(req.error ?? new Error('IDB_GET_ERROR'));
      tx.onerror = () => reject(tx.error ?? new Error('IDB_READ_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_READ_TX_ABORTED'));
    });
  }

  public async getMany<T>(storeName: string, keys: readonly string[], fn: (map: ReadonlyMap<string, DualBankSlotRecordV41>) => T): Promise<T> {
    const db = await this.openDb();
    const uniq = [...new Set(keys)];
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readonly'); } catch (err) { reject(err); return; }
      const st = tx.objectStore(storeName);
      const map = new Map<string, DualBankSlotRecordV41>();
      let pending = uniq.length;
      if (pending === 0) {
        try { resolve(fn(map)); } catch (error) { reject(error); }
        return;
      }
      for (const k of uniq) {
        const req = st.get(k);
        req.onsuccess = () => {
          if (req.result !== undefined) map.set(k, req.result as DualBankSlotRecordV41);
          pending -= 1;
          if (pending === 0) {
            try { resolve(fn(map)); } catch (error) { reject(error); }
          }
        };
        req.onerror = () => reject(req.error ?? new Error('IDB_GET_MANY_ERROR'));
      }
      tx.onerror = () => reject(tx.error ?? new Error('IDB_READ_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_READ_TX_ABORTED'));
    });
  }

  public async mutateKeys<T>(storeName: string, keys: readonly string[], fn: (map: Map<string, DualBankSlotRecordV41>) => T): Promise<T> {
    const db = await this.openDb();
    const uniq = [...new Set(keys)];
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readwrite'); } catch (err) { reject(err); return; }
      const st = tx.objectStore(storeName);
      const seed = new Map<string, DualBankSlotRecordV41>();
      let out!: T;
      let pending = uniq.length;
      const runMutation = () => {
        const tracked = createTrackedWriteMap(seed);
        try {
          out = fn(tracked.map);
          for (const k of tracked.deleted) st.delete(k);
          for (const k of tracked.dirty) {
            const v = tracked.map.get(k);
            if (v !== undefined) st.put(v, k);
          }
        } catch (error) {
          try { tx.abort(); } catch {}
          reject(error);
        }
      };
      if (pending === 0) {
        runMutation();
      } else {
        for (const k of uniq) {
          const req = st.get(k);
          req.onsuccess = () => {
            if (req.result !== undefined) seed.set(k, req.result as DualBankSlotRecordV41);
            pending -= 1;
            if (pending === 0) runMutation();
          };
          req.onerror = () => reject(req.error ?? new Error('IDB_MUTATE_GET_ERROR'));
        }
      }
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error ?? new Error('IDB_RW_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_RW_TX_ABORTED'));
    });
  }

  public async runRead<T>(storeName: string, fn: (map: ReadonlyMap<string, DualBankSlotRecordV41>) => T): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readonly'); } catch (err) { reject(err); return; }
      const map = new Map<string, DualBankSlotRecordV41>();
      const cursorReq = tx.objectStore(storeName).openCursor();
      cursorReq.onsuccess = () => {
        const cur = cursorReq.result;
        if (cur) {
          map.set(String(cur.key), cur.value as DualBankSlotRecordV41);
          cur.continue();
        } else {
          try { resolve(fn(map)); } catch (error) { reject(error); }
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
      tx.onerror = () => reject(tx.error ?? new Error('IDB_READ_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_READ_TX_ABORTED'));
    });
  }

  public async runReadWrite<T>(storeName: string, fn: (map: Map<string, DualBankSlotRecordV41>) => T): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = this.beginTx(db, storeName, 'readwrite'); } catch (err) { reject(err); return; }
      const st = tx.objectStore(storeName);
      const seed = new Map<string, DualBankSlotRecordV41>();
      let out!: T;
      const cursorReq = st.openCursor();
      cursorReq.onsuccess = () => {
        const cur = cursorReq.result;
        if (cur) {
          seed.set(String(cur.key), cur.value as DualBankSlotRecordV41);
          cur.continue();
        } else {
          const tracked = createTrackedWriteMap(seed);
          try {
            out = fn(tracked.map);
            for (const oldK of tracked.deleted) st.delete(oldK);
            for (const k of tracked.dirty) {
              const v = tracked.map.get(k);
              if (v !== undefined) st.put(v, k);
            }
          } catch (error) {
            try { tx.abort(); } catch {}
            reject(error);
          }
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error ?? new Error('IDB_RW_CURSOR_ERROR'));
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error ?? new Error('IDB_RW_TX_ERROR'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_RW_TX_ABORTED'));
    });
  }
}

export function createSimulatedIdbHostV41(): {
  readonly openedDatabases: Set<string>;
  createBackend(dbName?: string): MinimalIdbBackendV41;
} {
  const dbs = new Map<string, Map<string, DualBankSlotRecordV41>>();
  const openedDatabases = new Set<string>();
  let mutex: Promise<void> = Promise.resolve();
  return {
    openedDatabases,
    createBackend(dbName = V41_IDB_DATABASE_NAME): MinimalIdbBackendV41 {
      openedDatabases.add(dbName);
      if (!dbs.has(dbName)) dbs.set(dbName, new Map());
      const table = dbs.get(dbName)!;
      const runSerial = async <T>(fn: (m: Map<string, DualBankSlotRecordV41>) => T): Promise<T> => {
        const prev = mutex;
        let release!: () => void;
        mutex = new Promise((r) => { release = r; });
        await prev;
        try { return fn(table); } finally { release(); }
      };
      return {
        dbName,
        runRead: (_st, fn) => runSerial(fn),
        runReadWrite: (_st, fn) => runSerial(fn),
      };
    },
  };
}

export class IndexedDbV41StorageAdapter implements IV41StorageAdapter {
  public readonly adapterKind = 'indexeddb' as const;
  private readonly backend: MinimalIdbBackendV41;

  public readArchiveSnapshot() {
    return this.backend.runRead(V41_IDB_STORE_NAME, map => readArchiveSnapshotV42(map));
  }

  public readReceipt(id: string) {
    const rKey = `txn42:${id}`;
    if (this.backend.getOne) {
      return this.backend.getOne(V41_IDB_STORE_NAME, rKey, (row) => {
        const single = new Map<string, DualBankSlotRecordV41>();
        if (row !== undefined) single.set(rKey, row);
        return readReceiptV42(single, id);
      });
    }
    return this.backend.runRead(V41_IDB_STORE_NAME, map => readReceiptV42(map, id));
  }

  public applyIntent(intent: CrossIntentV42, publish: boolean, valid: () => boolean) {
    if (!intent.archive && this.backend.mutateKeys) {
      const keys = [
        `txn42:${intent.receipt.transactionId}`,
        formatSlotStorageKeyV41(intent.receipt),
        formatDomainVaultKeyV43(intent.receipt),
      ];
      return this.backend.mutateKeys(V41_IDB_STORE_NAME, keys, map => applyIntentV42(map, intent, publish, valid));
    }
    return this.backend.runReadWrite(V41_IDB_STORE_NAME, map => applyIntentV42(map, intent, publish, valid));
  }

  public constructor(backend?: MinimalIdbBackendV41) {
    if (backend && backend.dbName !== V41_IDB_DATABASE_NAME) {
      throw new Error(`IndexedDbV41StorageAdapter requires dbName ${V41_IDB_DATABASE_NAME}`);
    }
    this.backend = backend ?? new BrowserNativeIdbBackendV41();
  }

  public async loadSlot(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    const sKey = formatSlotStorageKeyV41(coord);
    const vKey = formatDomainVaultKeyV43(coord);
    const hydrate = (map: ReadonlyMap<string, DualBankSlotRecordV41>) =>
      hydrateSlotLoadWithDomainVaultV43(evaluateDualBankLoadV41(map.get(sKey) ?? null, coord), map.get(vKey) ?? null, coord);
    if (this.backend.getMany) return this.backend.getMany(V41_IDB_STORE_NAME, [sKey, vKey], hydrate);
    return this.backend.runRead(V41_IDB_STORE_NAME, hydrate);
  }

  public async commitSlotCas(
    coord: V41SlotCoordinate,
    nextDraft: ChronicleEnvelopeDraftV41,
    options: V41CasCommitOptions,
  ): Promise<V41CasCommitResult> {
    const sKey = formatSlotStorageKeyV41(coord);
    const vKey = formatDomainVaultKeyV43(coord);
    const applyCas = (map: Map<string, DualBankSlotRecordV41>) => {
      const { result, nextSlotRecord, nextVaultRecord, vaultChanged } = evaluateVaultAwareCasCommitOnRecordsV43(
        map.get(sKey) ?? null,
        map.get(vKey) ?? null,
        coord,
        nextDraft,
        options,
      );
      if (nextSlotRecord) map.set(sKey, nextSlotRecord);
      if (vaultChanged && nextVaultRecord) map.set(vKey, nextVaultRecord);
      return result;
    };
    if (this.backend.mutateKeys) return this.backend.mutateKeys(V41_IDB_STORE_NAME, [sKey, vKey], applyCas);
    return this.backend.runReadWrite(V41_IDB_STORE_NAME, applyCas);
  }

  public async restoreVerifiedBackup(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    const sKey = formatSlotStorageKeyV41(coord);
    const vKey = formatDomainVaultKeyV43(coord);
    return this.backend.runReadWrite(V41_IDB_STORE_NAME, (map) => {
      const { loadResult, repairedSlotRecord, repairedVaultRecord } = evaluateVaultAwareBackupRestoreV43(
        map.get(sKey) ?? null,
        map.get(vKey) ?? null,
        coord,
      );
      if (repairedSlotRecord) map.set(sKey, repairedSlotRecord);
      if (repairedVaultRecord) map.set(vKey, repairedVaultRecord);
      return loadResult;
    });
  }

  public async freezeExpertPermadeath(coord: V41SlotCoordinate, expectedRev: number): Promise<V41CasCommitResult> {
    if (coord.domain !== 'expert') {
      return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    }
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    const { payloadSha256: _h, ...rest } = loaded.envelope;
    return this.commitSlotCas(coord, { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true, runtime: { ...loaded.envelope.runtime, life: 0 } }, { expectedRev });
  }

  public async exportWholeSaveJson(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? JSON.stringify(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importWholeSaveJson(coord: V41SlotCoordinate, rawJson: string): Promise<V41CasCommitResult> {
    return runImportJsonOnAdapterV41(this, coord, rawJson);
  }

  public async exportArchiveCode(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? encodeEnvelopeToArchiveCodeV41(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importArchiveCode(coord: V41SlotCoordinate, rawCode: string): Promise<V41CasCommitResult> {
    return runImportArchiveCodeOnAdapterV41(this, coord, rawCode);
  }

  public async deleteSlot(coord: V41SlotCoordinate): Promise<void> {
    const key = formatSlotStorageKeyV41(coord);
    await this.backend.runReadWrite(V41_IDB_STORE_NAME, (map) => {
      map.delete(key);
    });
  }

  public async wipeAllSlots(domain?: 'normal' | 'expert'): Promise<void> {
    await this.backend.runReadWrite(V41_IDB_STORE_NAME, (map) => {
      if (!domain) {
        map.clear();
        return;
      }
      for (const k of [...map.keys()]) {
        if (k.includes(`:${domain}:`)) map.delete(k);
      }
    });
  }
}
