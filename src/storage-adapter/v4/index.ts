/**
 * PerpetualDusk V4 · Layer 2 Isolated Storage Adapter Barrel
 */

export * from './types.js';
export * from './casProtocol.js';
export * from './memoryV4Adapter.js';
export * from './indexedDbV4Adapter.js';
export * from './tauriFsV4Adapter.js';
export * from './miniGameV4Adapter.js';

import { IndexedDbV4StorageAdapter } from './indexedDbV4Adapter.js';
import { MemoryV4StorageAdapter } from './memoryV4Adapter.js';
import { MiniGameV4StorageAdapter } from './miniGameV4Adapter.js';
import { TauriFsV4StorageAdapter } from './tauriFsV4Adapter.js';
import type { IV4StorageAdapter } from './types.js';

export function createPlatformV4StorageAdapter(): IV4StorageAdapter {
  const g = globalThis as Record<string, any>;
  if (
    g.__PERPETUAL_DUSK_V4_DESKTOP_FS__ ||
    typeof g.__TAURI_INTERNALS__?.invoke === 'function' ||
    typeof g.__TAURI__?.core?.invoke === 'function'
  ) {
    return new TauriFsV4StorageAdapter();
  }
  if (
    (g.wx && typeof g.wx.getStorage === 'function') ||
    (g.tt && typeof g.tt.getStorage === 'function')
  ) {
    return new MiniGameV4StorageAdapter();
  }
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbV4StorageAdapter();
  }
  return new MemoryV4StorageAdapter();
}
