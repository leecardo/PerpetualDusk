import type { IStorageAdapter } from './types';
import { IndexedDbStorageAdapter } from './indexedDbAdapter';
import { TauriFsCloudStorageAdapter } from './tauriFsCloudAdapter';
import { MiniGameStorageAdapter } from './miniGameAdapter';
import { MemoryStorageAdapter } from './memoryAdapter';

export * from './types';
export { IndexedDbStorageAdapter } from './indexedDbAdapter';
export { TauriFsCloudStorageAdapter } from './tauriFsCloudAdapter';
export { MiniGameStorageAdapter } from './miniGameAdapter';
export { MemoryStorageAdapter } from './memoryAdapter';
export * from './v3';

export function createPlatformStorageAdapter(): IStorageAdapter {
  const g = globalThis as any;
  if (g.__PERPETUAL_DUSK_DESKTOP_FS__ || g.__TAURI_INTERNALS__ || g.__TAURI__?.core) {
    return new TauriFsCloudStorageAdapter();
  }
  if ((g.wx && typeof g.wx.setStorage === 'function') || (g.tt && typeof g.tt.setStorage === 'function')) {
    return new MiniGameStorageAdapter();
  }
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbStorageAdapter();
  }
  return new MemoryStorageAdapter();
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
