import type { IStorageAdapter, RollingBufferBundle, StoragePartitionMirror } from './types';

/**
 * WeChat (`wx`) & Douyin (`tt`) Mini-Game KV Storage Adapter:
 * Wraps `wx.getStorage` / `wx.setStorage` / `wx.removeStorage` in Promises with namespace prefixing.
 */
export interface MiniGameKvApi {
  getStorage(opts: { key: string; success: (res: { data: any }) => void; fail: () => void }): void;
  setStorage(opts: { key: string; data: any; success: () => void; fail: () => void }): void;
  removeStorage(opts: { key: string; success: () => void; fail: () => void }): void;
  clearStorage?(opts: { success: () => void; fail: () => void }): void;
}

export class MiniGameStorageAdapter implements IStorageAdapter {
  readonly kind = 'minigame-kv' as const;
  readonly displayLabel = '小游戏云端KV';
  private api: MiniGameKvApi | null;
  private prefix: string;

  constructor(customApi?: MiniGameKvApi, prefix = 'pd_v2_') {
    const g = globalThis as any;
    this.api = customApi || g.wx || g.tt || null;
    this.prefix = prefix;
  }

  async init(): Promise<boolean> {
    return Boolean(this.api && typeof this.api.getStorage === 'function');
  }

  private getKey(k: string): Promise<any | null> {
    if (!this.api) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.api!.getStorage({
        key: this.prefix + k,
        success: (res) => resolve(res?.data ? (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) : null),
        fail: () => resolve(null),
      });
    });
  }

  private setKey(k: string, val: any): Promise<boolean> {
    if (!this.api) return Promise.resolve(false);
    return new Promise((resolve) => {
      this.api!.setStorage({
        key: this.prefix + k,
        data: JSON.stringify(val),
        success: () => resolve(true),
        fail: () => resolve(false),
      });
    });
  }

  private delKey(k: string): Promise<boolean> {
    if (!this.api) return Promise.resolve(false);
    return new Promise((resolve) => {
      this.api!.removeStorage({
        key: this.prefix + k,
        success: () => resolve(true),
        fail: () => resolve(false),
      });
    });
  }

  async loadSlot<T = any>(slotId: string): Promise<T | null> {
    return this.getKey(`slot_${slotId}`);
  }

  async saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean> {
    return this.setKey(`slot_${slotId}`, slotData);
  }

  async deleteSlot(slotId: string): Promise<boolean> {
    return this.delKey(`slot_${slotId}`);
  }

  async listSlots<T = any>(): Promise<T[]> {
    const bA = await this.loadRollingBuffer('A');
    const bB = await this.loadRollingBuffer('B');
    const latest = bA && bB ? (bA.savedAt >= bB.savedAt ? bA : bB) : (bA || bB);
    return (latest?.slots as T[]) || [];
  }

  async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
    return this.getKey(`rolling_${tag}`);
  }

  async saveRollingBuffer(
    tag: 'A' | 'B',
    bundle: RollingBufferBundle,
    partitions?: StoragePartitionMirror
  ): Promise<boolean> {
    const ok = await this.setKey(`rolling_${tag}`, bundle);
    if (partitions?.slots) {
      for (const s of partitions.slots) {
        if (s?.slotId) await this.setKey(`slot_${s.slotId}`, s);
      }
    }
    return ok;
  }

  async wipeAll(): Promise<boolean> {
    await this.delKey('rolling_A');
    await this.delKey('rolling_B');
    return true;
  }
}
