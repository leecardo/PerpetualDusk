/**
 * Layer 2 Storage Adapter Barrel (`src/storage-adapter/index.ts`)
 * Strictly isolated to V4 (`PerpetualDuskChronicleDB_v4` / `saves/v4` / `pd:v4`) + V4.1 (`PerpetualDuskChronicleDB_v41`).
 * Zero runtime reads or writes to any legacy database.
 */
import type {
  IStorageAdapter,
  RollingBufferBundle,
  RollingBufferLoadOutcome,
  StorageBackendKind,
  StoragePartitionMirror,
} from './types';
import { createPlatformV4StorageAdapter, type IV4StorageAdapter } from './v4';
import type { TabLeaseWriteContextV41, TabLeaseWriteGateV41 } from './v41/tabLeaseWriteGuardV41';
import { resolveHostV42, type StagedHostV42 } from './v41/crossStoreV42';
import type { IV41StorageAdapter } from './v41/typesV41';

export * from './types';
export { MemoryStorageAdapter } from './memoryAdapter';
export * from './v4';

function mapAdapterKind(v4Kind: IV4StorageAdapter['adapterKind']): StorageBackendKind {
  if (v4Kind === 'indexeddb') return 'indexeddb';
  if (v4Kind === 'tauri_fs') return 'tauri-fs-cloud';
  if (v4Kind === 'minigame_kv') return 'minigame-kv';
  return 'memory';
}

export function createGuardedV4StorageAdapter(
  inner: IV4StorageAdapter,
  gate: TabLeaseWriteGateV41,
): IV4StorageAdapter {
  return {
    get adapterKind() {
      return inner.adapterKind;
    },
    loadSlot: (coord) => inner.loadSlot(coord),
    exportWholeSaveJson: (coord) => inner.exportWholeSaveJson(coord),
    readRollingBankV4: inner.readRollingBankV4 ? (acct, tag) => inner.readRollingBankV4!(acct, tag) : undefined,
    async commitSlotCas(coord, nextDraft, options) {
      const scope = gate.getActiveOwnerScope();
      if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas()) {
        return { status: 'LEASE_CONTENTION', errorCode: 'LEASE_EXPLICIT_CAS_CONTEXT_REQUIRED' };
      }
      const res = await gate.trackWrite('v4.commitSlotCas', () => inner.commitSlotCas(coord, nextDraft, options));
      if (!res.allowed) return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      return res.value;
    },
    async restoreVerifiedBackup(coord) {
      const scope = gate.getActiveOwnerScope();
      if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas()) {
        return {
          status: 'READONLY_RECOVERY',
          mode: 'readonly_recovery',
          envelope: null,
          recoverableBackupRev: null,
          errorCode: 'LEASE_EXPLICIT_CAS_CONTEXT_REQUIRED',
        };
      }
      const res = await gate.trackWrite('v4.restoreVerifiedBackup', () => inner.restoreVerifiedBackup(coord));
      if (!res.allowed) {
        return {
          status: 'READONLY_RECOVERY',
          mode: 'readonly_recovery',
          envelope: null,
          recoverableBackupRev: null,
          errorCode: res.errorCode,
        };
      }
      return res.value;
    },
    async freezeExpertPermadeath(coord, expectedRev) {
      const scope = gate.getActiveOwnerScope();
      if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas()) {
        return { status: 'LEASE_CONTENTION', errorCode: 'LEASE_EXPLICIT_CAS_CONTEXT_REQUIRED' };
      }
      const res = await gate.trackWrite('v4.freezeExpertPermadeath', () =>
        inner.freezeExpertPermadeath(coord, expectedRev),
      );
      if (!res.allowed) return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      return res.value;
    },
    async importWholeSaveJson(coord, rawJson) {
      const scope = gate.getActiveOwnerScope();
      if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas()) {
        return { status: 'LEASE_CONTENTION', errorCode: 'LEASE_EXPLICIT_CAS_CONTEXT_REQUIRED' };
      }
      const res = await gate.trackWrite('v4.importWholeSaveJson', () => inner.importWholeSaveJson(coord, rawJson));
      if (!res.allowed) return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      return res.value;
    },
    async writeRollingBankV4(accountId, tag, rawJson, writeContext) {
      if (typeof inner.writeRollingBankV4 !== 'function') return false;
      const scope = gate.getActiveOwnerScope();
      if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas(writeContext)) return false;
      const res = await gate.trackWrite('v4.writeRollingBankV4', () => inner.writeRollingBankV4!(accountId, tag, rawJson), writeContext);
      if (!res.allowed) return false;
      return Boolean(res.value);
    },
    async wipeRollingBanksV4(accountId) {
      if (typeof inner.wipeRollingBanksV4 !== 'function') return false;
      const scope = gate.getActiveOwnerScope();
      if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas()) return false;
      const res = await gate.trackWrite('v4.wipeRollingBanksV4', () => inner.wipeRollingBanksV4!(accountId));
      if (!res.allowed) return false;
      return Boolean(res.value);
    },
  };
}

export function createV4BackedPlatformStorageAdapter(
  v4Adapter: IV4StorageAdapter,
  options: { readonly accountId?: string; readonly writeGate?: TabLeaseWriteGateV41; readonly receipts?: IV41StorageAdapter } = {},
): IStorageAdapter {
  const slotsMem = new Map<string, any>();
  const buffersMem = new Map<'A' | 'B', RollingBufferBundle>();
  const acct = options.accountId ?? 'local_pioneer';
  const gate = options.writeGate ?? null;
  const kind = mapAdapterKind(v4Adapter.adapterKind);
  const isPersistent = kind !== 'memory' && typeof v4Adapter.writeRollingBankV4 === 'function';

  const checkGate = (opName: string): boolean => {
    if (!gate) return true;
    const scope = gate.getActiveOwnerScope();
    if (!gate.isPermissiveTestMode() && scope && !scope.canCommitCas()) return false;
    return gate.assertWriteAllowed(opName).ok;
  };

  async function loadRollingBufferDetailed(tag: 'A' | 'B'): Promise<RollingBufferLoadOutcome> {
    if (typeof v4Adapter.readRollingBankV4 === 'function') {
      let raw: string | null;
      try {
        raw = await v4Adapter.readRollingBankV4(acct, tag);
      } catch (err) {
        return { status: 'READ_ERROR', errorCode: err instanceof Error ? err.message : 'ROLLING_READ_ERROR' };
      }
      if (raw == null) return { status: 'EMPTY' };
      try {
        const parsed = JSON.parse(raw) as StagedHostV42;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { status: 'CORRUPT', errorCode: 'ROLLING_JSON_CORRUPT' };
        }
        try {
          const visible = await resolveHostV42(parsed, options.receipts);
          if (!visible) return { status: 'EMPTY', pendingHash: parsed.pendingV42?.receipt.payloadHash };
          return { status: 'OK', bundle: visible };
        } catch {
          return { status: 'READ_ERROR', errorCode: 'CROSS_STORE_RECOVERY_FAILED' };
        }
      } catch {
        return { status: 'CORRUPT', errorCode: 'ROLLING_JSON_CORRUPT' };
      }
    }
    const stored: StagedHostV42 | undefined = buffersMem.get(tag);
    if (!stored) return { status: 'EMPTY' };
    try {
      const mem = await resolveHostV42(stored, options.receipts);
      return mem ? { status: 'OK', bundle: mem } : { status: 'EMPTY', pendingHash: stored.pendingV42?.receipt.payloadHash };
    } catch {
      return { status: 'READ_ERROR', errorCode: 'CROSS_STORE_RECOVERY_FAILED' };
    }
  }

  return {
    kind,
    isPersistentBackend: isPersistent,
    displayLabel: { memory: '临时存档，关闭后会丢失', indexeddb: '浏览器本地存档', tauri_fs: '本机存档', minigame_kv: '小游戏本地存档' }[v4Adapter.adapterKind],
    async init(): Promise<boolean> {
      let hadReadError = false;
      for (const tag of ['A', 'B'] as const) {
        const res = await loadRollingBufferDetailed(tag);
        if (res.status === 'READ_ERROR') {
          hadReadError = true;
          continue;
        }
        if (res.status === 'OK' && Array.isArray(res.bundle.slots)) {
          for (const sl of res.bundle.slots) {
            if (sl && typeof sl.slotId === 'string') slotsMem.set(sl.slotId, sl);
          }
        }
      }
      return !hadReadError;
    },
    async loadSlot<T = any>(slotId: string): Promise<T | null> {
      return (slotsMem.get(slotId) as T) ?? null;
    },
    async saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean> {
      if (!checkGate('host.saveSlot')) return false;
      slotsMem.set(slotId, slotData);
      return true;
    },
    async deleteSlot(slotId: string): Promise<boolean> {
      if (!checkGate('host.deleteSlot')) return false;
      slotsMem.delete(slotId);
      return true;
    },
    async listSlots<T = any>(): Promise<T[]> {
      return Array.from(slotsMem.values()) as T[];
    },
    loadRollingBufferDetailed,
    async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
      const res = await loadRollingBufferDetailed(tag);
      return res.status === 'OK' ? res.bundle : null;
    },
    async saveRollingBuffer(
      tag: 'A' | 'B',
      bundle: RollingBufferBundle,
      partitions?: StoragePartitionMirror,
      writeContext?: TabLeaseWriteContextV41,
    ): Promise<boolean> {
      const scope = gate?.getActiveOwnerScope();
      if (gate && !gate.isPermissiveTestMode() && scope && !scope.canCommitCas(writeContext)) return false;
      if (gate && !gate.assertWriteAllowed('host.saveRollingBuffer', writeContext).ok) return false;
      if (typeof v4Adapter.writeRollingBankV4 === 'function') {
        const persistFn = () => v4Adapter.writeRollingBankV4!(acct, tag, JSON.stringify(bundle), writeContext);
        let persisted = false;
        try {
          if (gate) {
            const tracked = await gate.trackWrite('host.writeRollingBankV4', persistFn, writeContext);
            persisted = tracked.allowed && Boolean(tracked.value);
          } else {
            persisted = Boolean(await persistFn());
          }
        } catch {
          persisted = false;
        }
        if (!persisted) return false;
      } else if (kind !== 'memory') {
        // Non-memory backend without a real write method must NOT fake persistence success.
        return false;
      }
      buffersMem.set(tag, structuredClone(bundle));
      if (partitions?.slots) {
        slotsMem.clear();
        for (const sl of partitions.slots) {
          if (sl && typeof (sl as any).slotId === 'string') {
            slotsMem.set((sl as any).slotId, sl);
          }
        }
      }
      return true;
    },
    async wipeAll(): Promise<boolean> {
      if (!checkGate('host.wipeAll')) return false;
      if (typeof v4Adapter.wipeRollingBanksV4 === 'function') {
        const wipeFn = () => v4Adapter.wipeRollingBanksV4!(acct);
        let wiped = false;
        try {
          if (gate) {
            const tracked = await gate.trackWrite('host.wipeRollingBanksV4', wipeFn);
            wiped = tracked.allowed && Boolean(tracked.value);
          } else {
            wiped = Boolean(await wipeFn());
          }
        } catch {
          wiped = false;
        }
        if (!wiped) return false;
      } else if (kind !== 'memory') {
        return false;
      }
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

export * from './v41';
