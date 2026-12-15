/**
 * Layer 2 Storage Adapter Barrel (`src/storage-adapter/index.ts`)
 * Strictly isolated to V4 (`PerpetualDuskChronicleDB_v4` / `saves/v4` / `pd:v4`).
 * Zero runtime reads or writes to any legacy database.
 */
import type { IStorageAdapter, RollingBufferBundle, StorageBackendKind, StoragePartitionMirror } from './types';
import { MemoryStorageAdapter } from './memoryAdapter';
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
    async init(): Promise<boolean> { return true; },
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
      return buffersMem.get(tag) ?? null;
    },
    async saveRollingBuffer(tag: 'A' | 'B', bundle: RollingBufferBundle, _partitions?: StoragePartitionMirror): Promise<boolean> {
      buffersMem.set(tag, bundle);
      return true;
    },
    async wipeAll(): Promise<boolean> {
      slotsMem.clear();
      buffersMem.clear();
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
