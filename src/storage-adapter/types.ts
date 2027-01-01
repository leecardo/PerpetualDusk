/**
 * Layer 2: Storage Adapter Interface (`IStorageAdapter`)
 * Decouples core-sim save persistence across Web (IndexedDB), Steam Desktop (Tauri 2.0 / Electron + Steam Cloud),
 * WeChat / Douyin Mini-Games (`wx.setStorage` / `tt.setStorage`), and Node.js headless memory.
 */

import type { TabLeaseWriteContextV41 } from './v41/tabLeaseWriteGuardV41';

export type StorageBackendKind = 'indexeddb' | 'tauri-fs-cloud' | 'minigame-kv' | 'memory';

export interface RollingBufferBundle<TSlot = any> {
  slots: TSlot[];
  realms: Record<string, any>;
  itemsLedger: Record<string, any>;
  activeSlotId: string;
  v44CleanRosterMigrated: boolean;
  bufferTag: 'A' | 'B';
  checksumCrc32: string;
  savedAt: number;
  schemaVersion: number;
  unclaimedOfflineSeconds?: number;
  offlineAck?: unknown;
}

export interface StoragePartitionMirror {
  slots: any[];
  realms: any[];
  items: any[];
}

export type RollingBufferLoadOutcome =
  | { readonly status: 'OK'; readonly bundle: RollingBufferBundle }
  | { readonly status: 'EMPTY'; readonly pendingHash?: string }
  | { readonly status: 'CORRUPT'; readonly errorCode: string }
  | { readonly status: 'READ_ERROR'; readonly errorCode: string };

export interface IStorageAdapter {
  readonly kind: StorageBackendKind;
  readonly displayLabel: string;
  readonly isPersistentBackend?: boolean;
  init(): Promise<boolean>;
  loadSlot<T = any>(slotId: string): Promise<T | null>;
  saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean>;
  deleteSlot(slotId: string): Promise<boolean>;
  listSlots<T = any>(): Promise<T[]>;
  loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null>;
  loadRollingBufferDetailed?(tag: 'A' | 'B'): Promise<RollingBufferLoadOutcome>;
  saveRollingBuffer(
    tag: 'A' | 'B',
    bundle: RollingBufferBundle,
    partitions?: StoragePartitionMirror,
    writeContext?: TabLeaseWriteContextV41,
  ): Promise<boolean>;
  wipeAll(): Promise<boolean>;
}
