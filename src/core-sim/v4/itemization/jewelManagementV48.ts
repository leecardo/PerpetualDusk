/**
 * PerpetualDusk V4.8.5 (WO-05) · Jewel Locking, Batch Salvage & Rare Jewel Reforging
 * Pure Zero-DOM, zero-save-migration transactional handlers strictly isolated to `lootAndForge` RNG.
 */

import type { JewelInstanceV41 } from '../contracts/index.js';
import { rollRareJewelV41 } from './gemsAndJewelsV41.js';
import type { V41SessionState } from './intentPlannerV41.js';

export type JewelReforgeModeV48 = 'reroll_rare' | 'fuse_3_rare';

export interface JewelSalvageYieldV48 {
  readonly gold: number;
  readonly arcaneDust: number;
  readonly forgeShards: number;
}

export const JEWEL_SALVAGE_YIELD_V48: Readonly<Record<'rare' | 'unique', JewelSalvageYieldV48>> = Object.freeze({
  rare: Object.freeze({ gold: 35, arcaneDust: 3, forgeShards: 0 }),
  unique: Object.freeze({ gold: 120, arcaneDust: 12, forgeShards: 1 }),
});

export const JEWEL_REFORGE_COST_V48: Readonly<
  Record<JewelReforgeModeV48, { readonly gold: number; readonly arcaneDust: number; readonly inputCount: 1 | 3 }>
> = Object.freeze({
  reroll_rare: Object.freeze({ gold: 80, arcaneDust: 8, inputCount: 1 }),
  fuse_3_rare: Object.freeze({ gold: 60, arcaneDust: 4, inputCount: 3 }),
});

export function computeJewelSalvageYieldV48(jewel: Pick<JewelInstanceV41, 'rarity'>): JewelSalvageYieldV48 {
  return jewel.rarity === 'unique' ? JEWEL_SALVAGE_YIELD_V48.unique : JEWEL_SALVAGE_YIELD_V48.rare;
}

export function computeJewelBatchSalvageYieldV48(
  jewels: readonly Pick<JewelInstanceV41, 'rarity'>[],
): JewelSalvageYieldV48 & { readonly count: number } {
  let gold = 0;
  let arcaneDust = 0;
  let forgeShards = 0;
  for (const j of jewels) {
    const y = computeJewelSalvageYieldV48(j);
    gold += y.gold;
    arcaneDust += y.arcaneDust;
    forgeShards += y.forgeShards;
  }
  return { count: jewels.length, gold, arcaneDust, forgeShards };
}

/**
 * Selects excess unlocked duplicate unique facets while always keeping at least one copy per facet family
 * (preferring any locked copy as the kept specimen).
 */
export function selectExcessDuplicateUniqueJewelUidsV48(jewels: readonly JewelInstanceV41[]): readonly string[] {
  const byFamily = new Map<string, JewelInstanceV41[]>();
  for (const j of jewels) {
    if (j.rarity !== 'unique') continue;
    const key = j.uniqueJewelFamilyId || j.label;
    const list = byFamily.get(key);
    if (list) list.push(j);
    else byFamily.set(key, [j]);
  }
  const excess: string[] = [];
  for (const list of byFamily.values()) {
    if (list.length <= 1) continue;
    const keeperIdx = list.findIndex((j) => Boolean(j.locked));
    const keep = keeperIdx >= 0 ? keeperIdx : 0;
    for (let i = 0; i < list.length; i++) {
      if (i !== keep && !list[i].locked) excess.push(list[i].jewelUid);
    }
  }
  return excess;
}

function dedupeUids(raw: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const uid of raw) {
    if (typeof uid !== 'string' || !uid || seen.has(uid)) continue;
    seen.add(uid);
    out.push(uid);
  }
  return out;
}

export function applySetJewelLocksIntentV48(
  cur: V41SessionState,
  jewelUids: readonly string[],
  locked: boolean,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const uids = dedupeUids(jewelUids);
  if (uids.length === 0) return { errorCode: 'NO_JEWELS_SELECTED' };
  const targetSet = new Set(uids);
  let matched = 0;
  const nextJewels = cur.wallet.jewels.map((j) => {
    if (!targetSet.has(j.jewelUid)) return j;
    matched += 1;
    if (locked) return j.locked ? j : Object.freeze({ ...j, locked: true });
    if (!j.locked) return j;
    const { locked: _drop, ...rest } = j;
    return Object.freeze(rest);
  });
  if (matched !== targetSet.size) return { errorCode: 'JEWEL_NOT_IN_WALLET' };
  return { next: { ...cur, wallet: { ...cur.wallet, jewels: nextJewels } } };
}

export function applySalvageJewelsIntentV48(
  cur: V41SessionState,
  jewelUids: readonly string[],
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const uids = dedupeUids(jewelUids);
  if (uids.length === 0) return { errorCode: 'NO_JEWELS_SELECTED' };
  const targetSet = new Set(uids);
  const byUid = new Map(cur.wallet.jewels.map((j) => [j.jewelUid, j]));
  const victims: JewelInstanceV41[] = [];
  for (const uid of uids) {
    const j = byUid.get(uid);
    if (!j) return { errorCode: 'JEWEL_NOT_IN_WALLET' };
    if (j.locked) return { errorCode: 'JEWEL_LOCKED' };
    victims.push(j);
  }
  const y = computeJewelBatchSalvageYieldV48(victims);
  const remaining = cur.wallet.jewels.filter((j) => !targetSet.has(j.jewelUid));
  return {
    next: {
      ...cur,
      wallet: {
        ...cur.wallet,
        gold: cur.wallet.gold + y.gold,
        arcaneDust: cur.wallet.arcaneDust + y.arcaneDust,
        forgeShards: cur.wallet.forgeShards + y.forgeShards,
        jewels: remaining,
      },
    },
  };
}

export function applyReforgeJewelIntentV48(
  cur: V41SessionState,
  mode: JewelReforgeModeV48,
  jewelUids: readonly string[],
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const uids = dedupeUids(jewelUids);
  if (uids.length === 0) return { errorCode: 'NO_JEWELS_SELECTED' };
  const spec = JEWEL_REFORGE_COST_V48[mode];
  if (!spec) return { errorCode: 'REFORGE_REQUIRES_RARE_JEWEL' };
  if (mode === 'fuse_3_rare' && uids.length !== 3) return { errorCode: 'JEWEL_FUSE_REQUIRES_3_RARE' };
  if (mode === 'reroll_rare' && uids.length !== 1) return { errorCode: 'REFORGE_REQUIRES_RARE_JEWEL' };

  const byUid = new Map(cur.wallet.jewels.map((j) => [j.jewelUid, j]));
  const inputs: JewelInstanceV41[] = [];
  for (const uid of uids) {
    const j = byUid.get(uid);
    if (!j) return { errorCode: 'JEWEL_NOT_IN_WALLET' };
    if (j.locked) return { errorCode: 'JEWEL_LOCKED' };
    if (j.rarity !== 'rare') return { errorCode: 'REFORGE_REQUIRES_RARE_JEWEL' };
    inputs.push(j);
  }
  if (cur.wallet.gold < spec.gold || cur.wallet.arcaneDust < spec.arcaneDust) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }

  const maxReq = Math.max(...inputs.map((j) => j.reqLevel));
  const targetIlvl = Math.min(99, Math.max(40, cur.build.level, Math.round(maxReq / 0.6)));
  const keepUid = uids[0];
  const dropSet = new Set(uids.slice(1));
  const rolled = rollRareJewelV41({
    rngStreams: cur.runtime.rng,
    jewelUid: keepUid,
    itemLevel: targetIlvl,
    minAffixes: mode === 'fuse_3_rare' ? 3 : undefined,
  });

  const nextJewels: JewelInstanceV41[] = [];
  for (const j of cur.wallet.jewels) {
    if (j.jewelUid === keepUid) nextJewels.push(rolled.jewel);
    else if (!dropSet.has(j.jewelUid)) nextJewels.push(j);
  }
  return {
    next: {
      ...cur,
      runtime: { ...cur.runtime, rng: rolled.nextRng },
      wallet: {
        ...cur.wallet,
        gold: cur.wallet.gold - spec.gold,
        arcaneDust: cur.wallet.arcaneDust - spec.arcaneDust,
        jewels: nextJewels,
      },
    },
  };
}
