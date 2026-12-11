/**
 * Unidirectional `core-sim` Snapshot Subscription Hook (`src/ui-shell/hooks/useSimSnapshot.ts`)
 * UI components & view reconcilers subscribe strictly read-only to `coreSimStore` snapshots.
 */
import { coreSimStore, type SimSnapshotListener } from '../../core-sim/store';
import type { SimSnapshot } from '../../core-sim/types';

export function getSimSnapshot(): SimSnapshot {
  return coreSimStore.getSnapshot();
}

export function subscribeSimSnapshot(listener: SimSnapshotListener): () => void {
  return coreSimStore.subscribe(listener);
}
