import type { EquipmentInstanceV41 } from '../../../core-sim/v4/contracts/itemizationV41';

export const INVENTORY_PAGE_SIZE = 48;

interface ListState {
  readonly rightPane: string;
  readonly partFilter: string;
  readonly qualityFilter: string;
  readonly searchKw: string;
  readonly hunt: object;
  readonly decisionFilter: string;
  readonly multiSelectActive: boolean;
  readonly onlySelectedFilter: boolean;
  readonly multiSelectedUids: ReadonlySet<string>;
  readonly page: number;
  readonly pageKey: string;
}

export function matchesInventoryQuality(it: EquipmentInstanceV41, quality: string): boolean {
  switch (quality) {
    case 'all': return true;
    case 'normal_superior': return it.rarity === 'normal';
    case 'purpose:runeword_base': return it.rarity === 'normal' && it.sockets.length >= 2;
    case 'purpose:pending_socket_base': return !it.sockets.length && it.maxSockets >= 2 && !it.corrupted;
    case 'set': return it.rarity === 'set' || it.rarity === 'monster_infrequent';
    default: return quality.startsWith('purpose:') || it.rarity === quality;
  }
}

export function inventoryPageKey(state: ListState, onlySelected = state.onlySelectedFilter): string {
  return JSON.stringify([state.rightPane, state.partFilter, state.qualityFilter, state.searchKw,
    state.hunt, state.decisionFilter, onlySelected]);
}

export function projectInventoryList(
  source: readonly EquipmentInstanceV41[], matched: readonly EquipmentInstanceV41[], state: ListState,
) {
  // Preserve click order: capacity-limited moves take the first selected UIDs.
  const selected = new Set(state.multiSelectedUids);
  const picked = selected.size ? source.filter(it => selected.has(it.itemUid)) : [];
  if (picked.length !== selected.size) {
    const present = new Set(picked.map(it => it.itemUid));
    for (const uid of selected) if (!present.has(uid)) selected.delete(uid);
  }
  const lockedSelectedCount = picked.filter(it => it.locked).length;
  const visibleSelected = selected.size ? matched.reduce((n, it) => n + Number(selected.has(it.itemUid)), 0) : 0;
  const onlySelectedFilter = state.multiSelectActive && state.onlySelectedFilter && selected.size > 0;
  const filtered = onlySelectedFilter ? picked : matched;
  const pageKey = inventoryPageKey(state, onlySelectedFilter);
  const pageCount = Math.max(1, Math.ceil(filtered.length / INVENTORY_PAGE_SIZE));
  const page = state.pageKey === pageKey ? Math.max(0, Math.min(state.page, pageCount - 1)) : 0;
  const start = page * INVENTORY_PAGE_SIZE;
  return {
    page, pageKey, pageCount, filtered, pageItems: filtered.slice(start, start + INVENTORY_PAGE_SIZE),
    picked, selected, onlySelectedFilter, lockedSelectedCount,
    unlockedSelectedCount: picked.length - lockedSelectedCount,
    hiddenSelectedCount: picked.length - visibleSelected,
  };
}
