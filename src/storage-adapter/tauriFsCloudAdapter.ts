import type { IStorageAdapter, RollingBufferBundle, StoragePartitionMirror } from './types';

/**
 * Steam Desktop Adapter (Tauri 2.0 / Electron IPC + Steamworks Cloud Sync):
 * Uses write-temp-then-atomic-rename (`rolling_A.json.tmp` -> `rolling_A.json`) so power loss
 * never corrupts save files, then mirrors the verified CRC32 bundle to Steam Cloud when present.
 */
export interface DesktopFsBridge {
  readTextFile(relPath: string): Promise<string | null>;
  writeAtomicTextFile(relPath: string, content: string): Promise<void>;
  removeFile(relPath: string): Promise<void>;
  listDir?(relDir: string): Promise<string[]>;
  steamCloudWrite?(relPath: string, content: string): Promise<void>;
}

export class TauriFsCloudStorageAdapter implements IStorageAdapter {
  readonly kind = 'tauri-fs-cloud' as const;
  readonly displayLabel = 'Steam/Tauri 原子存档';
  private bridge: DesktopFsBridge | null;

  constructor(customBridge?: DesktopFsBridge) {
    this.bridge = customBridge || TauriFsCloudStorageAdapter.detectRuntimeBridge();
  }

  private static detectRuntimeBridge(): DesktopFsBridge | null {
    const g = globalThis as any;
    if (g.__PERPETUAL_DUSK_DESKTOP_FS__) return g.__PERPETUAL_DUSK_DESKTOP_FS__;
    const tauriInvoke = g.__TAURI_INTERNALS__?.invoke || g.__TAURI__?.core?.invoke;
    if (typeof tauriInvoke === 'function') {
      return {
        async readTextFile(relPath: string) {
          try {
            return await tauriInvoke('plugin:fs|read_text_file', { path: `saves/${relPath}` });
          } catch {
            return null;
          }
        },
        async writeAtomicTextFile(relPath: string, content: string) {
          const tmp = `saves/${relPath}.tmp`;
          const dst = `saves/${relPath}`;
          await tauriInvoke('plugin:fs|write_text_file', { path: tmp, contents: content });
          await tauriInvoke('plugin:fs|rename', { oldPath: tmp, newPath: dst });
        },
        async removeFile(relPath: string) {
          try {
            await tauriInvoke('plugin:fs|remove', { path: `saves/${relPath}` });
          } catch {}
        },
        async steamCloudWrite(relPath: string, content: string) {
          if (typeof g.__STEAMWORKS_CLOUD__?.writeFile === 'function') {
            await g.__STEAMWORKS_CLOUD__.writeFile(relPath, content);
          }
        },
      };
    }
    return null;
  }

  async init(): Promise<boolean> {
    return Boolean(this.bridge);
  }

  async loadSlot<T = any>(slotId: string): Promise<T | null> {
    if (!this.bridge) return null;
    const txt = await this.bridge.readTextFile(`slots/${slotId}.json`);
    return txt ? (JSON.parse(txt) as T) : null;
  }

  async saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean> {
    if (!this.bridge) return false;
    const payload = JSON.stringify(slotData);
    await this.bridge.writeAtomicTextFile(`slots/${slotId}.json`, payload);
    if (this.bridge.steamCloudWrite) await this.bridge.steamCloudWrite(`slots_${slotId}.json`, payload);
    return true;
  }

  async deleteSlot(slotId: string): Promise<boolean> {
    if (!this.bridge) return false;
    await this.bridge.removeFile(`slots/${slotId}.json`);
    return true;
  }

  async listSlots<T = any>(): Promise<T[]> {
    const bA = await this.loadRollingBuffer('A');
    const bB = await this.loadRollingBuffer('B');
    const latest = bA && bB ? (bA.savedAt >= bB.savedAt ? bA : bB) : (bA || bB);
    return (latest?.slots as T[]) || [];
  }

  async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
    if (!this.bridge) return null;
    const txt = await this.bridge.readTextFile(`rolling_${tag}.json`);
    if (!txt) return null;
    try {
      return JSON.parse(txt) as RollingBufferBundle;
    } catch {
      return null;
    }
  }

  async saveRollingBuffer(
    tag: 'A' | 'B',
    bundle: RollingBufferBundle,
    partitions?: StoragePartitionMirror
  ): Promise<boolean> {
    if (!this.bridge) return false;
    const serialized = JSON.stringify(bundle);
    await this.bridge.writeAtomicTextFile(`rolling_${tag}.json`, serialized);
    if (partitions?.slots) {
      for (const s of partitions.slots) {
        if (s?.slotId) {
          await this.bridge.writeAtomicTextFile(`slots/${s.slotId}.json`, JSON.stringify(s));
        }
      }
    }
    if (this.bridge.steamCloudWrite) {
      await this.bridge.steamCloudWrite(`rolling_${tag}.json`, serialized);
    }
    return true;
  }

  async wipeAll(): Promise<boolean> {
    if (!this.bridge) return false;
    await this.bridge.removeFile('rolling_A.json');
    await this.bridge.removeFile('rolling_B.json');
    return true;
  }
}
