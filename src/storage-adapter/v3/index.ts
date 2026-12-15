/**
 * Layer 2 V3 Isolated Storage Barrel (`src/storage-adapter/v3/index.ts`)
 */

export * from './types';
export * from './memoryV3Adapter';
export * from './indexedDbV3Adapter';
export * from './tauriFsV3Adapter';
export * from './miniGameV3Adapter';
export * from './v3ChronicleBridgeAdapter';

import { IndexedDbV3StorageAdapter } from './indexedDbV3Adapter';
import { MemoryV3StorageAdapter } from './memoryV3Adapter';
import { MiniGameV3StorageAdapter } from './miniGameV3Adapter';
import { TauriFsV3StorageAdapter } from './tauriFsV3Adapter';
import type { IV3StorageAdapter } from './types';
import {
  V3BackedChronicleStorageAdapter,
  type V3BackedChronicleBridgeOptions,
} from './v3ChronicleBridgeAdapter';

export function createPlatformV3StorageAdapter(): IV3StorageAdapter {
  const g = globalThis as any;
  if (
    g.__PERPETUAL_DUSK_V3_DESKTOP_FS__ ||
    typeof g.__TAURI_INTERNALS__?.invoke === 'function' ||
    typeof g.__TAURI__?.core?.invoke === 'function'
  ) {
    return new TauriFsV3StorageAdapter();
  }
  if (
    (g.wx && typeof g.wx.getStorage === 'function') ||
    (g.tt && typeof g.tt.getStorage === 'function')
  ) {
    return new MiniGameV3StorageAdapter();
  }
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbV3StorageAdapter();
  }
  return new MemoryV3StorageAdapter();
}

export function createV3BackedPlatformStorageAdapter(
  v3Adapter?: IV3StorageAdapter,
  options?: V3BackedChronicleBridgeOptions
): V3BackedChronicleStorageAdapter {
  return new V3BackedChronicleStorageAdapter(
    v3Adapter ?? createPlatformV3StorageAdapter(),
    options
  );
}
