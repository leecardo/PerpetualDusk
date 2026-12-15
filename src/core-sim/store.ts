/**
 * Unidirectional Reactive Snapshot Store (`src/core-sim/store.ts`)
 * Publishes immutable read-only `SimSnapshot` views to `src/ui-shell/` TSX components & controllers.
 */
import type { SimSnapshot } from './types';
import { Game } from './state';
import { registerSnapshotNotifier } from './ports';
import { countAutoEquipUpgradesInBag } from './items/itemFactory';
import { ChronicleRuntime } from './v4/hostSession/shellRuntimeFacadeV4';
import { BuildSynergyCore } from './formulas/buildSynergyEngine';

export type SimSnapshotListener = (snapshot: SimSnapshot) => void;

class CoreSimSnapshotStore {
  private version = 0;
  private listeners = new Set<SimSnapshotListener>();
  private cachedSnapshot: SimSnapshot | null = null;

  getSnapshot(): SimSnapshot {
    if (this.cachedSnapshot) return this.cachedSnapshot;
    const hasHero = Boolean(ChronicleRuntime.initialized && ChronicleRuntime.hasActiveCharacter());
    const sl = ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    const b = sl ? BuildSynergyCore.ensureBuild(sl) : null;
    const adapter = ChronicleRuntime.getStorageAdapter();
    this.cachedSnapshot = {
      version: this.version,
      tick: Game.combat?.tick || 0,
      paused: Boolean(Game.paused),
      speedMult: Game.speedMult || 1,
      activeTab: Game.activeTab || 'battle',
      inventoryTab: Game.inventoryTab || 'bag',
      workshopTab: Game.workshopTab || 'runeword',
      hasActiveHero: hasHero,
      activeSlotId: ChronicleRuntime.activeSlotId || '',
      heroName: sl?.heroName || '待缔约先驱',
      heroLevel: sl?.level || 1,
      primaryMastery: sl?.primaryMastery || 'storm_sorcery',
      secondaryMastery: sl?.secondaryMastery || 'horadric_arcanist',
      doctrine: b?.doctrine || 'A',
      secDoctrine: b?.secDoctrine || 'A',
      difficulty: sl?.difficulty || 'normal',
      mercType: Game.mercType || 'act2_desert',
      bagCount: Array.isArray(Game.bag) ? Game.bag.length : 0,
      stashCount: Array.isArray(Game.stash) ? Game.stash.length : 0,
      autoEquipUpgradeCount: countAutoEquipUpgradesInBag(),
      selectedItemUid: Game.selectedItemUid || null,
      storageStatusLabel: `${adapter.displayLabel} · 槽${ChronicleRuntime.activeBufferTag} · CRC:${(ChronicleRuntime.lastCrc32 || '000000').slice(0, 6)}`,
    };
    return this.cachedSnapshot;
  }

  notify(): void {
    this.version += 1;
    this.cachedSnapshot = null;
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  subscribe(listener: SimSnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const coreSimStore = new CoreSimSnapshotStore();
registerSnapshotNotifier(() => coreSimStore.notify());
