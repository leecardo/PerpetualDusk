import { HERO_EQUIP_SLOTS_V41, MERC_EQUIP_SLOTS_V41, type EquipmentInstanceV41 } from '../contracts/index.js';
import type { V41SessionState } from './intentPlannerV41.js';

export function setContainerLocks(cur: V41SessionState, ids: readonly string[], locked: boolean) {
  const wanted = new Set(ids);
  if (!wanted.size || wanted.size !== ids.length || typeof locked !== 'boolean') return { errorCode: 'ITEM_NOT_FOUND' };
  const seen = new Set<string>();
  let duplicate = false;
  const update = (item: EquipmentInstanceV41) => {
    if (!wanted.has(item.itemUid)) return item;
    if (seen.has(item.itemUid)) duplicate = true;
    seen.add(item.itemUid);
    return item.locked === locked ? item : { ...item, locked };
  };
  const inventory = cur.inventory.map(update);
  const stash = cur.stash?.map(update);
  if (duplicate || seen.size !== wanted.size) return { errorCode: 'ITEM_NOT_FOUND' };
  return { next: { ...cur, inventory, ...(stash ? { stash } : {}) } };
}

function applyToggleLock(cur: V41SessionState, itemUid: string): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const invIdx = cur.inventory.findIndex((x) => x.itemUid === itemUid);
  if (invIdx >= 0) {
    const nextInv = [...cur.inventory];
    nextInv[invIdx] = { ...nextInv[invIdx], locked: !nextInv[invIdx].locked };
    return { next: { ...cur, inventory: nextInv } };
  }
  const curStash = cur.stash ?? [];
  const stashIdx = curStash.findIndex((x) => x.itemUid === itemUid);
  if (stashIdx >= 0) {
    const nextStash = [...curStash];
    nextStash[stashIdx] = { ...nextStash[stashIdx], locked: !nextStash[stashIdx].locked };
    return { next: { ...cur, stash: nextStash } };
  }
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const eq = cur.equippedBySlot[s];
    if (eq?.itemUid === itemUid) {
      return { next: { ...cur, equippedBySlot: { ...cur.equippedBySlot, [s]: { ...eq, locked: !eq.locked } } } };
    }
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    const eq = cur.mercEquippedBySlot[ms];
    if (eq?.itemUid === itemUid) {
      return { next: { ...cur, mercEquippedBySlot: { ...cur.mercEquippedBySlot, [ms]: { ...eq, locked: !eq.locked } } } };
    }
  }
  return { errorCode: 'ITEM_NOT_FOUND' };
}

export { applyToggleLock };
