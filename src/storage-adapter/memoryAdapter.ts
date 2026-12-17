import type { IStorageAdapter, RollingBufferBundle, StoragePartitionMirror } from './types';

export class MemoryStorageAdapter implements IStorageAdapter {
  readonly kind = 'memory' as const;
  readonly displayLabel = '临时存档，关闭后会丢失';
  private buffers = new Map<'A' | 'B', RollingBufferBundle>();
  private slots = new Map<string, any>();

  async init(): Promise<boolean> {
    return true;
  }

  async loadSlot<T = any>(slotId: string): Promise<T | null> {
    const raw = this.slots.get(slotId);
    return raw ? JSON.parse(JSON.stringify(raw)) : null;
  }

  async saveSlot<T = any>(slotId: string, slotData: T): Promise<boolean> {
    this.slots.set(slotId, JSON.parse(JSON.stringify(slotData)));
    return true;
  }

  async deleteSlot(slotId: string): Promise<boolean> {
    this.slots.delete(slotId);
    return true;
  }

  async listSlots<T = any>(): Promise<T[]> {
    return Array.from(this.slots.values()).map(v => JSON.parse(JSON.stringify(v)));
  }

  async loadRollingBuffer(tag: 'A' | 'B'): Promise<RollingBufferBundle | null> {
    const raw = this.buffers.get(tag);
    return raw ? JSON.parse(JSON.stringify(raw)) : null;
  }

  async saveRollingBuffer(
    tag: 'A' | 'B',
    bundle: RollingBufferBundle,
    partitions?: StoragePartitionMirror
  ): Promise<boolean> {
    this.buffers.set(tag, JSON.parse(JSON.stringify(bundle)));
    if (partitions?.slots) {
      this.slots.clear();
      for (const s of partitions.slots) {
        if (s?.slotId) this.slots.set(s.slotId, JSON.parse(JSON.stringify(s)));
      }
    }
    return true;
  }

  async wipeAll(): Promise<boolean> {
    this.buffers.clear();
    this.slots.clear();
    return true;
  }
}
