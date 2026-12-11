import type { IStorageAdapter, RollingBufferBundle, StoragePartitionMirror } from './types';

const DB_NAME = 'PerpetualDuskChronicleDB_v2';
const DB_VERSION = 2;
const STORE_NAMES = ['rolling_buffers', 'account_profiles', 'character_slots', 'realm_partitions', 'items_ledger'] as const;

export class IndexedDbStorageAdapter implements IStorageAdapter {
  readonly kind = 'indexeddb' as const;
  private db: IDBDatabase | null = null;

  get displayLabel(): string {
    return this.db ? 'IndexedDB v2' : '内存事务库';
  }

  async init(): Promise<boolean> {
    if (typeof indexedDB === 'undefined') return false;
    this.db = await new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const name of STORE_NAMES) {
            if (!db.objectStoreNames.contains(name)) {
              const kp =
                name === 'rolling_buffers' ? 'bufferTag'
                : name === 'account_profiles' ? 'profileId'
                : name === 'character_slots' ? 'slotId'
                : name === 'realm_partitions' ? 'realmKey'
                : 'uid';
              const st = db.createObjectStore(name, { keyPath: kp });
              if (name === 'items_ledger' && typeof st.createIndex === 'function') {
                st.createIndex('by_owner_scope', 'ownerScope', { unique: false });
              }
            }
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

  getRawDatabase(): IDBDatabase | null {
    return this.db;
  }

  async loadSlot<T = any>(slotId: string): Promise<T | null> {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(['character_slots'], 'readonly');
        const req = tx.objectStore('character_slots').get(slotId);
        req.onsuccess = () => resolve((req.result as T) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async saveSlot<T = any>(_slotId: string, slotData: T): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(['character_slots'], 'readwrite');
        tx.objectStore('character_slots').put(slotData);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async deleteSlot(slotId: string): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(['character_slots'], 'readwrite');
        const st = tx.objectStore('character_slots') as any;
        if (typeof st.delete === 'function') st.delete(slotId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async listSlots<T = any>(): Promise<T[]> {
    const bA = await this.loadRollingBuffer('A');
    const bB = await this.loadRollingBuffer('B');
    const latest = bA && bB ? (bA.savedAt >= bB.savedAt ? bA : bB) : (bA || bB);
    return (latest?.slots as T[]) || [];
  }

  async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
    if (!this.db) return null;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(['rolling_buffers'], 'readonly');
        const req = tx.objectStore('rolling_buffers').get(tag);
        req.onsuccess = () => resolve(req.result ? req.result.bundle : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async saveRollingBuffer(
    tag: 'A' | 'B',
    bundle: RollingBufferBundle,
    partitions?: StoragePartitionMirror
  ): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const tx = this.db!.transaction(
          ['rolling_buffers', 'character_slots', 'realm_partitions', 'items_ledger'],
          'readwrite'
        );
        tx.objectStore('rolling_buffers').put({ bufferTag: tag, bundle });
        if (partitions) {
          const cs = tx.objectStore('character_slots');
          cs.clear();
          for (const s of partitions.slots) cs.put(s);
          const rs = tx.objectStore('realm_partitions');
          rs.clear();
          for (const r of partitions.realms) rs.put(r);
          const is = tx.objectStore('items_ledger');
          is.clear();
          for (const it of partitions.items) is.put(it);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async wipeAll(): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      try {
        const existing = STORE_NAMES.filter(n => this.db!.objectStoreNames.contains(n));
        const tx = this.db!.transaction(existing as unknown as string[], 'readwrite');
        for (const n of existing) tx.objectStore(n).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }
}
