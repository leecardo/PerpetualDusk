/**
 * V3-Backed Chronicle Storage Bridge Adapter (`src/storage-adapter/v3/v3ChronicleBridgeAdapter.ts`)
 *
 * Implements `IStorageAdapter` 100% on top of `IV3StorageAdapter` (`PerpetualDuskChronicleDB_v3` on Web,
 * `saves/v3/<account>/` on Desktop/Tauri, `pd:v3:<account>:` on Mini-Game KV, or `MemoryV3StorageAdapter` fallback):
 *  - Zero access to legacy `PerpetualDuskChronicleDB_v2`, `rolling_A.json` / `rolling_B.json`, or `pd_v2_*` keys.
 *  - Respects `v3Storage.isReadOnly` (`readonly_recovery` or secondary writer lock) by refusing mutations.
 *  - Surfaces `v3Storage.persistent` and `v3Storage.persistenceNotice` so memory fallback never falsely reports disk persistence.
 *  - Blocks destructive `wipeAll()` by default in formal V3 mode (`17:F10`).
 */

import type {
  IStorageAdapter,
  RollingBufferBundle,
  StorageBackendKind,
  StoragePartitionMirror,
} from '../types';
import type { IV3StorageAdapter } from './types';

export interface V3BackedChronicleBridgeOptions {
  accountId?: string;
  allowDestructiveWipe?: boolean;
  onAfterRollingSave?: (bundle: RollingBufferBundle) => Promise<void> | void;
}

const RECORD_ROLLING_A = 'chronicle_rolling_A';
const RECORD_ROLLING_B = 'chronicle_rolling_B';
const RECORD_SLOTS_MAP = 'chronicle_slots_map';

export class V3BackedChronicleStorageAdapter implements IStorageAdapter {
  readonly isV3Backed = true as const;
  private readonly v3Storage: IV3StorageAdapter;
  private readonly accountId: string;
  private readonly allowDestructiveWipe: boolean;
  private onAfterRollingSaveHook: ((bundle: RollingBufferBundle) => Promise<void> | void) | null;
  private inMemoryAuxFallback = new Map<string, string>();

  constructor(v3Storage: IV3StorageAdapter, options: V3BackedChronicleBridgeOptions = {}) {
    this.v3Storage = v3Storage;
    this.accountId =
      options.accountId && /^[a-zA-Z0-9_-]+$/.test(options.accountId)
        ? options.accountId
        : 'local_pioneer';
    this.allowDestructiveWipe = Boolean(options.allowDestructiveWipe);
    this.onAfterRollingSaveHook = options.onAfterRollingSave ?? null;
  }

  get kind(): StorageBackendKind {
    switch (this.v3Storage.kind) {
      case 'indexeddb-v3':
        return 'indexeddb';
      case 'tauri-fs-v3':
        return 'tauri-fs-cloud';
      case 'minigame-kv-v3':
        return 'minigame-kv';
      case 'memory-v3':
      default:
        return 'memory';
    }
  }

  get displayLabel(): string {
    if (this.v3Storage.isReadOnly) {
      return `${this.v3Storage.displayLabel} [只读恢复]`;
    }
    return this.v3Storage.displayLabel;
  }

  get persistent(): boolean {
    return this.v3Storage.persistent;
  }

  get persistenceNotice(): string | null {
    return this.v3Storage.persistenceNotice;
  }

  get isReadOnly(): boolean {
    return this.v3Storage.isReadOnly;
  }

  getUnderlyingV3Adapter(): IV3StorageAdapter {
    return this.v3Storage;
  }

  getAccountId(): string {
    return this.accountId;
  }

  setAfterRollingSaveHook(
    hook: ((bundle: RollingBufferBundle) => Promise<void> | void) | null
  ): void {
    this.onAfterRollingSaveHook = hook;
  }

  async init(): Promise<boolean> {
    return this.v3Storage.init();
  }

  private async readAuxJson<T>(recordKey: string): Promise<T | null> {
    let raw: string | null = null;
    if (typeof this.v3Storage.loadAuxiliaryRecord === 'function') {
      raw = await this.v3Storage.loadAuxiliaryRecord(this.accountId, recordKey);
    } else {
      raw = this.inMemoryAuxFallback.get(`${this.accountId}:${recordKey}`) ?? null;
    }
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private async writeAuxJson(recordKey: string, payload: unknown): Promise<boolean> {
    if (this.v3Storage.isReadOnly) {
      return false;
    }
    const serialized = JSON.stringify(payload);
    if (typeof this.v3Storage.saveAuxiliaryRecord === 'function') {
      return this.v3Storage.saveAuxiliaryRecord(this.accountId, recordKey, serialized);
    }
    this.inMemoryAuxFallback.set(`${this.accountId}:${recordKey}`, serialized);
    return true;
  }

  async loadSlot<T = any>(slotId: string): Promise<T | null> {
    const map = (await this.readAuxJson<Record<string, T>>(RECORD_SLOTS_MAP)) || {};
    return slotId in map ? map[slotId] : null;
  }

  async saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean> {
    if (this.v3Storage.isReadOnly) return false;
    const map = (await this.readAuxJson<Record<string, T>>(RECORD_SLOTS_MAP)) || {};
    map[slotId] = JSON.parse(JSON.stringify(slotData)) as T;
    return this.writeAuxJson(RECORD_SLOTS_MAP, map);
  }

  async deleteSlot(slotId: string): Promise<boolean> {
    if (this.v3Storage.isReadOnly) return false;
    const map = (await this.readAuxJson<Record<string, unknown>>(RECORD_SLOTS_MAP)) || {};
    delete map[slotId];
    return this.writeAuxJson(RECORD_SLOTS_MAP, map);
  }

  async listSlots<T = any>(): Promise<T[]> {
    const map = (await this.readAuxJson<Record<string, T>>(RECORD_SLOTS_MAP)) || {};
    return Object.values(map);
  }

  async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
    const key = tag === 'A' ? RECORD_ROLLING_A : RECORD_ROLLING_B;
    return this.readAuxJson<RollingBufferBundle>(key);
  }

  async saveRollingBuffer(
    tag: 'A' | 'B',
    bundle: RollingBufferBundle,
    partitions?: StoragePartitionMirror
  ): Promise<boolean> {
    if (this.v3Storage.isReadOnly) {
      return false;
    }
    const key = tag === 'A' ? RECORD_ROLLING_A : RECORD_ROLLING_B;
    const saved = await this.writeAuxJson(key, bundle);
    if (!saved) return false;

    if (partitions && Array.isArray(partitions.slots)) {
      const slotMap: Record<string, unknown> = {};
      for (const sl of partitions.slots) {
        if (sl && typeof sl.slotId === 'string' && sl.slotId) {
          slotMap[sl.slotId] = sl;
        }
      }
      await this.writeAuxJson(RECORD_SLOTS_MAP, slotMap);
    }

    if (this.onAfterRollingSaveHook) {
      try {
        await this.onAfterRollingSaveHook(bundle);
      } catch {
        // Keep primary V3 rolling envelope intact even if downstream observer throws
      }
    }
    return true;
  }

  async wipeAll(): Promise<boolean> {
    // 17:F10 — Archive Management in formal V3 mode does not grant destructive wipe permission.
    if (!this.allowDestructiveWipe || this.v3Storage.isReadOnly) {
      return false;
    }
    const okA = await this.writeAuxJson(RECORD_ROLLING_A, null);
    const okB = await this.writeAuxJson(RECORD_ROLLING_B, null);
    const okS = await this.writeAuxJson(RECORD_SLOTS_MAP, {});
    return okA && okB && okS;
  }
}
