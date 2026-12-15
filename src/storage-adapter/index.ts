/**
 * Layer 2 Storage Adapter Barrel (`src/storage-adapter/index.ts`)
 * Strictly isolated to V4 (`PerpetualDuskChronicleDB_v4` / `saves/v4` / `pd:v4`).
 * Zero runtime reads or writes to any legacy database.
 */
import type { IStorageAdapter, RollingBufferBundle, StorageBackendKind, StoragePartitionMirror } from './types';
import { createPlatformV4StorageAdapter, type IV4StorageAdapter } from './v4';

export * from './types';
export { MemoryStorageAdapter } from './memoryAdapter';
export * from './v4';

function mapAdapterKind(v4Kind: IV4StorageAdapter['adapterKind']): StorageBackendKind {
  if (v4Kind === 'indexeddb') return 'indexeddb';
  if (v4Kind === 'tauri_fs') return 'tauri-fs-cloud';
  if (v4Kind === 'minigame_kv') return 'minigame-kv';
  return 'memory';
}

export function createV4BackedPlatformStorageAdapter(
  v4Adapter: IV4StorageAdapter,
  options: { readonly accountId?: string } = {},
): IStorageAdapter {
  const slotsMem = new Map<string, any>();
  const buffersMem = new Map<'A' | 'B', RollingBufferBundle>();
  const acct = options.accountId ?? 'local_pioneer';
  return {
    kind: mapAdapterKind(v4Adapter.adapterKind),
    displayLabel: `${v4Adapter.adapterKind}(PerpetualDuskChronicleDB_v4:${acct})`,
    async init(): Promise<boolean> {
      for (const tag of ['A', 'B'] as const) {
        if (typeof v4Adapter.readRollingBankV4 === 'function') {
          try {
            const raw = await v4Adapter.readRollingBankV4(acct, tag);
            if (raw) {
              const parsed = JSON.parse(raw) as RollingBufferBundle;
              buffersMem.set(tag, parsed);
              if (Array.isArray(parsed.slots)) {
                for (const sl of parsed.slots) {
                  if (sl && typeof sl.slotId === 'string') slotsMem.set(sl.slotId, sl);
                }
              }
            }
          } catch {
            // Keep clean buffer map on corrupt raw string; CRC32 check handles fallback
          }
        }
      }
      return true;
    },
    async loadSlot<T = any>(slotId: string): Promise<T | null> {
      return (slotsMem.get(slotId) as T) ?? null;
    },
    async saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean> {
      slotsMem.set(slotId, slotData);
      return true;
    },
    async deleteSlot(slotId: string): Promise<boolean> {
      slotsMem.delete(slotId);
      return true;
    },
    async listSlots<T = any>(): Promise<T[]> {
      return Array.from(slotsMem.values()) as T[];
    },
    async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
      if (typeof v4Adapter.readRollingBankV4 === 'function') {
        try {
          const raw = await v4Adapter.readRollingBankV4(acct, tag);
          if (raw) {
            const parsed = JSON.parse(raw) as RollingBufferBundle;
            buffersMem.set(tag, parsed);
            return parsed;
          }
          return null;
        } catch {
          return null;
        }
      }
      return buffersMem.get(tag) ?? null;
    },
    async saveRollingBuffer(tag: 'A' | 'B', bundle: RollingBufferBundle, partitions?: StoragePartitionMirror): Promise<boolean> {
      buffersMem.set(tag, bundle);
      if (partitions?.slots) {
        slotsMem.clear();
        for (const sl of partitions.slots) {
          if (sl && typeof (sl as any).slotId === 'string') {
            slotsMem.set((sl as any).slotId, sl);
          }
        }
      }
      if (typeof v4Adapter.writeRollingBankV4 === 'function') {
        try {
          return await v4Adapter.writeRollingBankV4(acct, tag, JSON.stringify(bundle));
        } catch {
          return false;
        }
      }
      return true;
    },
    async wipeAll(): Promise<boolean> {
      slotsMem.clear();
      buffersMem.clear();
      if (typeof v4Adapter.wipeRollingBanksV4 === 'function') {
        try {
          return await v4Adapter.wipeRollingBanksV4(acct);
        } catch {
          return false;
        }
      }
      return true;
    },
  };
}

export function createPlatformStorageAdapter(): IStorageAdapter {
  const v4 = createPlatformV4StorageAdapter();
  return createV4BackedPlatformStorageAdapter(v4);
}

let _activeAdapter: IStorageAdapter | null = null;

export function getActiveStorageAdapter(): IStorageAdapter {
  if (!_activeAdapter) {
    _activeAdapter = createPlatformStorageAdapter();
  }
  return _activeAdapter;
}

export function setActiveStorageAdapter(adapter: IStorageAdapter): void {
  _activeAdapter = adapter;
}

export * from './v41';
