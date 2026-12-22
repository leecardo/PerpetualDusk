/**
 * PerpetualDusk V4.1 / V4.3 · Isolated Four-Platform Storage Adapter Barrel (`src/storage-adapter/v41`)
 */

export * from './typesV41.js';
export * from './envelopeValidatorV41.js';
export * from './casProtocolV41.js';
export * from './domainVaultV43.js';
export * from './archiveCodecV41.js';
export * from './memoryAndIdbV41Adapter.js';
export * from './tauriAndMiniGameV41Adapter.js';
export * from './tabLeaseWriteGuardV41.js';
export * from './tabLeaseCoordinatorV41.js';

import { IndexedDbV41StorageAdapter, MemoryV41StorageAdapter } from './memoryAndIdbV41Adapter.js';
import { MiniGameV41StorageAdapter, TauriFsV41StorageAdapter } from './tauriAndMiniGameV41Adapter.js';
import type { IV41StorageAdapter } from './typesV41.js';

export function createPlatformV41StorageAdapter(): IV41StorageAdapter {
  const g = globalThis as Record<string, any>;
  if (
    g.__PERPETUAL_DUSK_V41_DESKTOP_FS__ ||
    typeof g.__TAURI_INTERNALS__?.invoke === 'function' ||
    typeof g.__TAURI__?.core?.invoke === 'function'
  ) {
    return new TauriFsV41StorageAdapter();
  }
  if (
    (g.wx && typeof g.wx.getStorage === 'function') ||
    (g.tt && typeof g.tt.getStorage === 'function')
  ) {
    return new MiniGameV41StorageAdapter();
  }
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbV41StorageAdapter();
  }
  return new MemoryV41StorageAdapter();
}
