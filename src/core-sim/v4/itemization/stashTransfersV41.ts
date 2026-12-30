import type { EquipmentInstanceV41 } from '../contracts/index.js';
import type { V41SessionState } from './intentPlannerV41.js';
import type { StashAndCombatIntentV41 } from './stashAndCombatIntentsV41.js';

export const BAG_CAPACITY_V41 = 48 as const;
export const STASH_CAPACITY_V41 = 500 as const;

export function maxItemUidSeq(items: readonly (EquipmentInstanceV41 | undefined)[]): number {
  let maxSeq = 0;
  for (const it of items) {
    if (!it) continue;
    const m = /^v41_(?:item|drop)_(?:[a-z0-9_]+_)?(\d+)$/.exec(it.itemUid);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
  }
  return maxSeq;
}

export function safeItemSeqV43(cur: V41SessionState): number {
  return Math.max(
    cur.itemSequence,
    maxItemUidSeq(cur.inventory),
    maxItemUidSeq(cur.stash ?? []),
    maxItemUidSeq(Object.values(cur.equippedBySlot)),
    maxItemUidSeq(Object.values(cur.mercEquippedBySlot)),
  );
}

export function withdrawItems(cur: V41SessionState, ids: readonly string[]) {
  if (cur.inventory.length + ids.length > BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
  const wanted = new Set(ids);
  if (!wanted.size || wanted.size !== ids.length || cur.inventory.some(it => wanted.has(it.itemUid))) {
    return { errorCode: 'ITEM_NOT_IN_STASH' };
  }
  const picked = new Map<string, EquipmentInstanceV41>();
  const stash: EquipmentInstanceV41[] = [];
  for (const it of cur.stash ?? []) {
    if (!wanted.has(it.itemUid)) stash.push(it);
    else if (picked.has(it.itemUid)) return { errorCode: 'ITEM_NOT_IN_STASH' };
    else picked.set(it.itemUid, it);
  }
  if (picked.size !== ids.length) return { errorCode: 'ITEM_NOT_IN_STASH' };
  const inventory = [...cur.inventory, ...ids.map(uid => picked.get(uid)!)];
  return { next: { ...cur, itemSequence: safeItemSeqV43(cur), inventory, stash } };
}

export function depositItems(cur: V41SessionState, intent: Extract<StashAndCombatIntentV41, { kind: 'deposit_stash_v41' }>) {
  const uidSet = intent.itemUids ? new Set(intent.itemUids) : null;
  const existingStashUids = new Set((cur.stash ?? []).map((x) => x.itemUid));
  const toMove: EquipmentInstanceV41[] = [];
  const kept: EquipmentInstanceV41[] = [];
  for (const it of cur.inventory) {
    const match = uidSet ? uidSet.has(it.itemUid) : Boolean(intent.allUnlocked && !it.locked);
    if (match) {
      if (existingStashUids.has(it.itemUid)) return { errorCode: 'ITEM_NOT_FOUND' };
      existingStashUids.add(it.itemUid);
      toMove.push(it);
    } else {
      kept.push(it);
    }
  }
  if (intent.itemUids && toMove.length !== intent.itemUids.length) return { errorCode: 'ITEM_NOT_FOUND' };
  if (!toMove.length) return { errorCode: 'NO_ITEMS_TO_DEPOSIT' };
  if ((cur.stash?.length ?? 0) + toMove.length > STASH_CAPACITY_V41) return { errorCode: 'STASH_CAPACITY_FULL' };
  return { next: { ...cur, inventory: kept, stash: [...(cur.stash ?? []), ...toMove] } };
}
