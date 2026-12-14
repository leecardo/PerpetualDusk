/**
 * Layer 2 V3 Isolated Storage Adapters Barrel (`src/storage-adapter/v3/index.ts`)
 */

import { IndexedDbV3StorageAdapter } from './indexedDbV3Adapter';
import { MemoryV3StorageAdapter } from './memoryV3Adapter';
import { MiniGameV3StorageAdapter } from './miniGameV3Adapter';
import { TauriFsV3StorageAdapter } from './tauriFsV3Adapter';
import type { IV3StorageAdapter } from './types';

export * from './types';
export {
  IndexedDbV3StorageAdapter,
  V3_IDB_DATABASE_NAME,
  LEGACY_V2_IDB_DATABASE_NAME,
} from './indexedDbV3Adapter';
export { MemoryV3StorageAdapter } from './memoryV3Adapter';
export { MiniGameV3StorageAdapter } from './miniGameV3Adapter';
export { TauriFsV3StorageAdapter } from './tauriFsV3Adapter';
export type { DesktopFsV3Bridge } from './tauriFsV3Adapter';

export function createPlatformV3StorageAdapter(): IV3StorageAdapter {
  const g = globalThis as any;
  if (g.__PERPETUAL_DUSK_V3_DESKTOP_FS__ || g.__TAURI_INTERNALS__ || g.__TAURI__?.core) {
    return new TauriFsV3StorageAdapter();
  }
  if ((g.wx && typeof g.wx.setStorage === 'function') || (g.tt && typeof g.tt.setStorage === 'function')) {
    return new MiniGameV3StorageAdapter();
  }
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbV3StorageAdapter();
  }
  return new MemoryV3StorageAdapter();
}
