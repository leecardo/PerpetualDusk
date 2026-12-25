/**
 * PerpetualDusk V4.1 · Shared Stash, 48-Slot Bag Cap, Valuable-Base Auto-Stash, 0/1-Socket White Auto-Salvage & Wave Intents
 * Pure Zero-DOM transaction handlers keeping `intentPlannerV41.ts` clean and below hygiene byte limits.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type DifficultyTierV4,
  type EquipmentInstanceV41,
  type GrailDomainLedgerV41,
  type ItemRarityV41,
  type MercEquipSlotV41,
  type WaveLootContextV42,
} from '../contracts/index.js';
import { settleTimedWavesV41 } from './waveRewardsV41.js';
import { getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { rollExpeditionLootV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { simulateMercEquipmentSwapV41 } from './mercProjectionV41.js';
import { ALL_36_RUNEWORDS_V41 } from './runewordsV41.js';
import { applySettleWaveLootV42Tail, resolveDefaultV41MaterialDrop } from './targetedLootResolverV42.js';

export const BAG_CAPACITY_V41 = 48 as const;
export const STASH_CAPACITY_V41 = 500 as const;
export function getMercBuybackCostV41(level = 12): number {
  return Math.min(50000, Math.max(150, Math.max(1, Math.floor(Number.isFinite(level) ? level : 12)) * 180));
}

export function isEquipmentStorageFullV41(session: Pick<V41SessionState, 'stash'>): boolean {
  return (session.stash?.length ?? 0) >= STASH_CAPACITY_V41;
}

export interface WaveLootFilterSpecV41 {
  readonly salvageWhite?: boolean;
  readonly salvageOneSocketWhite?: boolean;
  readonly autoStashValuableBases?: boolean;
  readonly autoSortStash?: boolean;
  readonly salvageMagic?: boolean;
  readonly salvageRare?: boolean;
}

export type StashAndCombatIntentV41 =
  | { readonly kind: 'buyback_merc_v41'; readonly expectedRev: number }
  | {
      readonly kind: 'deposit_stash_v41';
      readonly expectedRev: number;
      readonly itemUids?: readonly string[];
      readonly allUnlocked?: boolean;
    }
  | {
      readonly kind: 'withdraw_stash_v41';
      readonly expectedRev: number;
      readonly itemUid: string;
    }
  | {
      readonly kind: 'sort_container_v41';
      readonly expectedRev: number;
      readonly container: 'inventory' | 'stash';
    }
  | {
      readonly kind: 'sync_host_meta_v41';
      readonly expectedRev: number;
      readonly heroName?: string;
      readonly difficulty?: DifficultyTierV4;
      readonly sharedStash?: readonly EquipmentInstanceV41[];
      readonly sharedGrail?: GrailDomainLedgerV41;
      readonly minItemSequence?: number;
    }
  | {
      readonly kind: 'toggle_lock_v41';
      readonly expectedRev: number;
      readonly itemUid: string;
    }
  | {
      readonly kind: 'unequip_merc_slot_v41';
      readonly expectedRev: number;
      readonly slot: MercEquipSlotV41;
    }
  | {
      readonly kind: 'settle_wave_loot_v41';
      readonly offlinePlan?: V41SessionState['offlinePlan'];
      readonly expectedRev: number;
      readonly claimId: number;
      readonly areaLevel: number;
      readonly goldGain: number;
      readonly dustGain?: number;
      readonly shardGain?: number;
      readonly emberGain?: number;
      readonly rollEquipmentDrop: boolean;
      readonly rollMaterialDrop?: boolean;
      readonly isBossEncounter?: boolean;
      readonly lootFilter?: WaveLootFilterSpecV41;
      readonly lootContextV42?: WaveLootContextV42;
    };

const STASH_OR_COMBAT_KINDS = new Set<string>([
  'buyback_merc_v41',
  'deposit_stash_v41',
  'withdraw_stash_v41',
  'sort_container_v41',
  'sync_host_meta_v41',
  'toggle_lock_v41',
  'unequip_merc_slot_v41',
  'settle_wave_loot_v41',
]);

const RARITY_SORT_RANK: Readonly<Record<ItemRarityV41, number>> = {
  unique: 8,
  runeword: 7,
  set: 6,
  monster_infrequent: 5,
  crafted: 4,
  rare: 3,
  magic: 2,
  normal: 1,
};

export function isStashOrCombatIntentV41(intent: { readonly kind: string }): intent is StashAndCombatIntentV41 {
  return STASH_OR_COMBAT_KINDS.has(intent.kind);
}

export function isValuableRunewordBaseV41(item: EquipmentInstanceV41): boolean {
  if (item.rarity !== 'normal' || item.sockets.length < 2) return false;
  const base = getFormalBaseByIdV41(item.baseId);
  if (!base) return item.sockets.length >= 2;
  return ALL_36_RUNEWORDS_V41.some(
    (rw) => rw.sequence.length === item.sockets.length && rw.allowedCategories.includes(base.category),
  );
}

export function isSalvageProtectedV41(item: EquipmentInstanceV41): boolean {
  if (item.locked || item.sockets.some((s) => s.kind !== 'empty')) return true;
  if (item.isNaturalT0 || isValuableRunewordBaseV41(item)) return true;
  if (item.rarity === 'magic' && item.sockets.length >= 4) return true;
  if (item.affixes.some((a) => (a.payload.allPrimarySkills ?? 0) > 0 || Boolean(a.payload.classPrimarySkills))) return true;
  if (
    item.rarity === 'unique' ||
    item.rarity === 'set' ||
    item.rarity === 'monster_infrequent' ||
    item.rarity === 'runeword' ||
    item.rarity === 'crafted'
  ) {
    return true;
  }
  if (item.rarity !== 'rare' || item.affixes.length < 4) return false;
  const topT1Count = item.affixes.filter((a) => a.tier >= 5).length;
  const highT2PlusCount = item.affixes.filter((a) => a.tier >= 4).length;
  return topT1Count >= 2 || (topT1Count >= 1 && highT2PlusCount >= 3);
}

export function applyBuyVendorBaseIntentV41(
  cur: V41SessionState,
  baseId: string,
  guaranteedOpenSockets: number | undefined,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (cur.inventory.length >= BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
  const b = catalog.getBaseById(baseId);
  if (!b) return { errorCode: 'UNKNOWN_BASE_ID' };
  if (cur.wallet.gold < b.vendorBuyGold) return { errorCode: 'INSUFFICIENT_WALLET' };
  const nextSeq = safeItemSeqV43(cur) + 1;
  const openSoc = Math.max(0, Math.min(b.maxSockets, Math.floor(guaranteedOpenSockets ?? 0)));
  const item: EquipmentInstanceV41 = {
    itemUid: `v41_item_${heroUidTagV43(cur)}${nextSeq}`, baseId: b.baseId, tier: b.tier, rarity: 'normal',
    itemLevel: Math.max(b.reqLevel, cur.build.level), maxSockets: b.maxSockets,
    sockets: Array.from({ length: openSoc }, () => ({ kind: 'empty' as const })),
    activeRunewordId: null, remainingFp: b.initialFpMin, maxInitialFp: b.initialFpMin,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: b.vendorBuyGold, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
    isTestFixture: b.isTestFixture,
  };
  return {
    next: {
      ...cur, itemSequence: nextSeq,
      wallet: { ...cur.wallet, gold: cur.wallet.gold - b.vendorBuyGold },
      inventory: [...cur.inventory, item],
    },
  };
}

export function applyClaimExpeditionDropIntentV41(
  cur: V41SessionState,
  claimId: number,
  areaLevel: number,
  magicFind: number,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(claimId) || claimId <= cur.claimWatermark) {
    return { errorCode: 'DUPLICATE_OR_STALE_CLAIM_WATERMARK' };
  }
  if (isEquipmentStorageFullV41(cur)) return { errorCode: 'STASH_CAPACITY_FULL' };
  const rolled = rollExpeditionLootV41({
    rngStreams: cur.runtime.rng,
    magicFind,
    difficulty: cur.difficulty,
    areaLevel,
    nextItemSequence: safeItemSeqV43(cur) + 1,
    lootProgress: cur.lootProgress,
    grail: cur.grail,
    heroClassId: cur.build.primaryClassId,
    heroPrimaryMasteryId: cur.build.primaryMasteryId,
  });
  const bagFull = cur.inventory.length >= BAG_CAPACITY_V41;
  const droppedItem = scopeMintedItemV43(cur, rolled.item);
  return {
    next: {
      ...cur,
      runtime: { ...cur.runtime, rng: rolled.nextRng },
      itemSequence: rolled.nextItemSequence,
      claimWatermark: claimId,
      lootProgress: rolled.nextLootProgress,
      grail: rolled.nextGrail,
      inventory: bagFull ? cur.inventory : [...cur.inventory, droppedItem],
      ...(bagFull ? { stash: [...(cur.stash ?? []), droppedItem] } : {}),
    },
  };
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

function shouldAutoSalvageDroppedItem(item: EquipmentInstanceV41, flt?: WaveLootFilterSpecV41): boolean {
  if (!flt || isSalvageProtectedV41(item)) return false;
  if (item.rarity === 'normal') {
    return Boolean(flt.salvageWhite && (item.sockets.length !== 1 || flt.salvageOneSocketWhite !== false));
  }
  if (item.rarity === 'magic') return Boolean(flt.salvageMagic);
  if (item.rarity === 'rare') return Boolean(flt.salvageRare);
  return false;
}

function sortEquipmentListDeterministic(list: readonly EquipmentInstanceV41[]): readonly EquipmentInstanceV41[] {
  return [...list].sort((a, b) => {
    const rDiff = (RARITY_SORT_RANK[b.rarity] ?? 0) - (RARITY_SORT_RANK[a.rarity] ?? 0);
    if (rDiff !== 0) return rDiff;
    if (b.itemLevel !== a.itemLevel) return b.itemLevel - a.itemLevel;
    if (a.baseId !== b.baseId) return a.baseId.localeCompare(b.baseId);
    return a.itemUid.localeCompare(b.itemUid);
  });
}

function applySettleWaveLoot(
  cur: V41SessionState,
  intent: Extract<StashAndCombatIntentV41, { readonly kind: 'settle_wave_loot_v41' }>,
  magicFind: number,
  ordinal = 0,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!ordinal && (!Number.isSafeInteger(intent.claimId) || intent.claimId <= cur.claimWatermark)) {
    return { errorCode: 'DUPLICATE_OR_STALE_CLAIM_WATERMARK' };
  }
  if (isEquipmentStorageFullV41(cur)) return { errorCode: 'STASH_CAPACITY_FULL' };
  const clampAdd = (v?: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const ctxV42 = intent.lootContextV42;
  const flt = intent.lootFilter;
  let rng = cur.runtime.rng;
  let nextSeq = safeItemSeqV43(cur);
  let nextLootProg = cur.lootProgress;
  let nextGrail = cur.grail;
  let nextInv = cur.inventory;
  let nextStash = cur.stash;
  let bonusSalvageGold = 0;
  let bonusSalvageDust = 0;
  let bonusSalvageShard = 0;

  const routeDrop = (rawItem: EquipmentInstanceV41) => {
    const item = scopeMintedItemV43(cur, rawItem);
    if (shouldAutoSalvageDroppedItem(item, flt)) {
      bonusSalvageGold += item.dropSalvageGold;
      bonusSalvageDust += Math.max(1, item.dropSalvageDust);
      if (item.rarity === 'rare' && item.itemLevel >= 45) bonusSalvageShard += 1;
    } else if (nextInv.length >= BAG_CAPACITY_V41 ||
               (flt?.autoStashValuableBases && isValuableRunewordBaseV41(item))) {
      const merged = [...(nextStash ?? []), item];
      nextStash = flt?.autoSortStash !== false ? sortEquipmentListDeterministic(merged) : merged;
    } else {
      nextInv = [...nextInv, item];
    }
  };

  const obtainedMiIds: string[] = [];
  if (intent.rollEquipmentDrop) {
    const rolled = rollExpeditionLootV41({
      rngStreams: rng, magicFind, difficulty: cur.difficulty, areaLevel: intent.areaLevel,
      nextItemSequence: nextSeq + 1, lootProgress: nextLootProg, grail: nextGrail,
      isBossEncounter: Boolean(intent.isBossEncounter),
      heroClassId: cur.build.primaryClassId,
      heroPrimaryMasteryId: cur.build.primaryMasteryId,
      ...(ctxV42 ? { lootContextV42: ctxV42 } : {}),
    });
    rng = rolled.nextRng;
    nextSeq = rolled.nextItemSequence;
    nextLootProg = rolled.nextLootProgress;
    nextGrail = rolled.nextGrail;
    if (rolled.item.rarity === 'monster_infrequent' && rolled.item.catalogRefId) {
      obtainedMiIds.push(rolled.item.catalogRefId);
    }
    routeDrop(rolled.item);
  }

  let nextRunes = cur.wallet.runes;
  let nextGems = cur.wallet.gems;
  let nextJewels = cur.wallet.jewels;
  let nextRelics = cur.wallet.relics;
  let goldGain = clampAdd(intent.goldGain);
  let dustGain = clampAdd(intent.dustGain);
  let shardGain = clampAdd(intent.shardGain);
  let emberGain = clampAdd(intent.emberGain);
  let miasmaGain = 0, sigilGain = 0;
  const uid = ordinal ? `v41_drop_${cur.slotId}_${intent.offlinePlan!.firstClaimId}_${ordinal}` : `v41_drop_${cur.slotId}_${intent.claimId}`;

  if (ctxV42) {
    const tail = applySettleWaveLootV42Tail({
      rngStreams: rng, difficulty: cur.difficulty, classId: cur.build.primaryClassId, areaLevel: intent.areaLevel,
      uid, nextItemSequence: nextSeq, lootProgress: nextLootProg, grail: nextGrail,
      rollMaterialDrop: Boolean(intent.rollMaterialDrop),
      goldGain: intent.goldGain, dustGain: intent.dustGain, shardGain: intent.shardGain, emberGain: intent.emberGain,
      otherObtainedMiIds: obtainedMiIds, runes: nextRunes, gems: nextGems, jewels: nextJewels, relics: nextRelics,
      equippedRelics: cur.relicSatchel.equippedRelics,
      allEquipment: [...nextInv, ...(nextStash ?? []), ...Object.values(cur.equippedBySlot), ...Object.values(cur.mercEquippedBySlot)],
      lootContextV42: ctxV42,
    });
    rng = tail.nextRng;
    nextSeq = tail.nextItemSequence;
    nextLootProg = tail.nextLootProgress;
    nextGrail = tail.nextGrail;
    nextRunes = tail.nextRunes;
    nextGems = tail.nextGems;
    nextJewels = tail.nextJewels;
    nextRelics = tail.nextRelics;
    goldGain = tail.goldGain;
    dustGain = tail.dustGain;
    shardGain = tail.shardGain;
    emberGain = tail.emberGain; miasmaGain = tail.miasmaGain; sigilGain = tail.sigilGain;
    for (const extraItem of tail.extraItems) routeDrop(extraItem);
  } else if (intent.rollMaterialDrop) {
    const mat = resolveDefaultV41MaterialDrop({
      rngStreams: rng, difficulty: cur.difficulty, areaLevel: intent.areaLevel, uid,
      lootProgress: nextLootProg, runes: nextRunes, gems: nextGems, jewels: nextJewels, relics: nextRelics,
    });
    rng = mat.nextRng;
    nextLootProg = mat.nextLootProgress;
    nextRunes = mat.nextRunes;
    nextGems = mat.nextGems;
    nextJewels = mat.nextJewels;
    nextRelics = mat.nextRelics;
  }

  if ((nextStash?.length ?? 0) > STASH_CAPACITY_V41) return { errorCode: 'STASH_CAPACITY_FULL' };

  return {
    next: {
      ...cur,
      runtime: { ...cur.runtime, rng },
      wallet: {
        ...cur.wallet,
        gold: cur.wallet.gold + goldGain + bonusSalvageGold,
        arcaneDust: cur.wallet.arcaneDust + dustGain + bonusSalvageDust,
        forgeShards: cur.wallet.forgeShards + shardGain + bonusSalvageShard,
        worldstoneEmbers: cur.wallet.worldstoneEmbers + emberGain,
        ...(miasmaGain > 0 || cur.wallet.miasmaEssence !== undefined ? { miasmaEssence: (cur.wallet.miasmaEssence ?? 0) + miasmaGain } : {}),
        ...(sigilGain > 0 || cur.wallet.stygianSigil !== undefined ? { stygianSigil: (cur.wallet.stygianSigil ?? 0) + sigilGain } : {}),
        runes: nextRunes, gems: nextGems, jewels: nextJewels,
        ...(nextRelics ? { relics: nextRelics } : {}),
      },
      inventory: nextInv,
      ...(nextStash !== undefined ? { stash: nextStash } : {}),
      itemSequence: nextSeq, lootProgress: nextLootProg, grail: nextGrail, claimWatermark: intent.claimId,
      ...(intent.offlinePlan && { offlinePlan: intent.offlinePlan }),
    },
  };
}

function maxItemUidSeq(items: readonly (EquipmentInstanceV41 | undefined)[]): number {
  let maxSeq = 0;
  for (const it of items) {
    if (!it) continue;
    const m = /^v41_(?:item|drop)_(?:[a-z0-9_]+_)?(\d+)$/.exec(it.itemUid);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
  }
  return maxSeq;
}

const DEFAULT_FIXTURE_CREATED_MS_V43 = 1765800000000;

export function heroUidTagV43(cur: Pick<V41SessionState, 'slotId' | 'heroMeta'>): string {
  const ms = cur.heroMeta.createdLogicalMs;
  const isSecondarySlot = /_slot_(?:[2-9]|\d{2,}|sc_|hc_)/.test(cur.slotId);
  if (ms === DEFAULT_FIXTURE_CREATED_MS_V43 && !isSecondarySlot) return '';
  const slotShort = cur.slotId.replace(/^v41_(?:normal|expert)_/, '');
  return `${slotShort}_${(Math.abs(Math.trunc(ms)) % 1679616).toString(36)}_`;
}

export function scopeMintedItemV43(
  cur: Pick<V41SessionState, 'slotId' | 'heroMeta'>,
  item: EquipmentInstanceV41,
): EquipmentInstanceV41 {
  const tag = heroUidTagV43(cur);
  if (!tag) return item;
  const scopedUid = item.itemUid.replace(/^(v41_(?:item|drop)_)(\d+)$/, `$1${tag}$2`);
  return scopedUid === item.itemUid ? item : Object.freeze({ ...item, itemUid: scopedUid });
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

function normalizeOversizedInventoryAndStash(
  cur: V41SessionState,
  incomingSharedStash?: readonly EquipmentInstanceV41[],
): { readonly inventory: readonly EquipmentInstanceV41[]; readonly stash?: readonly EquipmentInstanceV41[] } {
  const trimmedInv = cur.inventory.slice(0, BAG_CAPACITY_V41);
  const overflowFromInv = cur.inventory.slice(BAG_CAPACITY_V41);
  if (incomingSharedStash === undefined && overflowFromInv.length === 0) {
    return { inventory: cur.inventory, stash: cur.stash };
  }
  const ownedHere = new Set<string>(trimmedInv.map((x) => x.itemUid));
  for (const eq of Object.values(cur.equippedBySlot)) if (eq) ownedHere.add(eq.itemUid);
  for (const meq of Object.values(cur.mercEquippedBySlot)) if (meq) ownedHere.add(meq.itemUid);
  const seen = new Set<string>();
  const rawStash = [...(incomingSharedStash ?? cur.stash ?? []), ...overflowFromInv];
  const dedupedStash = rawStash.filter((it) => {
    if (!it || ownedHere.has(it.itemUid) || seen.has(it.itemUid)) return false;
    seen.add(it.itemUid);
    return true;
  });
  return { inventory: trimmedInv, stash: dedupedStash };
}

export function applyStashOrCombatIntentV41(
  cur: V41SessionState,
  intent: StashAndCombatIntentV41,
  magicFind: number,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (intent.kind === 'buyback_merc_v41') {
    const cost = getMercBuybackCostV41(cur.build.level);
    if (cur.wallet.gold < cost) return { errorCode: 'INSUFFICIENT_WALLET' };
    return { next: { ...cur, wallet: { ...cur.wallet, gold: cur.wallet.gold - cost } } };
  }
  if (intent.kind === 'deposit_stash_v41') {
    const uidSet = intent.itemUids ? new Set(intent.itemUids) : null;
    const existingStashUids = new Set((cur.stash ?? []).map((x) => x.itemUid));
    const toMove: EquipmentInstanceV41[] = [];
    const kept: EquipmentInstanceV41[] = [];
    for (const it of cur.inventory) {
      const match = uidSet ? uidSet.has(it.itemUid) : Boolean(intent.allUnlocked && !it.locked);
      if (match) {
        if (!existingStashUids.has(it.itemUid)) {
          existingStashUids.add(it.itemUid);
          toMove.push(it);
        }
      } else {
        kept.push(it);
      }
    }
    if (toMove.length === 0 && kept.length === cur.inventory.length) return { errorCode: 'NO_ITEMS_TO_DEPOSIT' };
    if ((cur.stash?.length ?? 0) + toMove.length > STASH_CAPACITY_V41) return { errorCode: 'STASH_CAPACITY_FULL' };
    return { next: { ...cur, inventory: kept, stash: [...(cur.stash ?? []), ...toMove] } };
  }

  if (intent.kind === 'withdraw_stash_v41') {
    if (cur.inventory.length >= BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
    const curStash = cur.stash ?? [];
    const idx = curStash.findIndex((x) => x.itemUid === intent.itemUid);
    if (idx < 0) return { errorCode: 'ITEM_NOT_IN_STASH' };
    const picked = curStash[idx];
    const nextStash = curStash.filter((_, i) => i !== idx);
    return { next: { ...cur, itemSequence: safeItemSeqV43(cur), inventory: [...cur.inventory, picked], stash: nextStash } };
  }

  if (intent.kind === 'sort_container_v41') {
    if (intent.container === 'stash') {
      return { next: { ...cur, stash: sortEquipmentListDeterministic(cur.stash ?? []) } };
    }
    return { next: { ...cur, inventory: sortEquipmentListDeterministic(cur.inventory) } };
  }

  if (intent.kind === 'sync_host_meta_v41') {
    const nextName = intent.heroName?.trim() ? intent.heroName.trim() : cur.heroMeta.heroName;
    const nextDiff = intent.difficulty ?? cur.difficulty;
    const nextGrail =
      intent.sharedGrail && intent.sharedGrail.domain === cur.domain
        ? {
            domain: cur.domain,
            discoveredCatalogIds: Array.from(new Set([...cur.grail.discoveredCatalogIds, ...intent.sharedGrail.discoveredCatalogIds])),
            discoveredNaturalT0Count: Math.max(cur.grail.discoveredNaturalT0Count, intent.sharedGrail.discoveredNaturalT0Count),
          }
        : cur.grail;
    const normContainers = normalizeOversizedInventoryAndStash(cur, intent.sharedStash);
    return {
      next: {
        ...cur,
        difficulty: nextDiff,
        heroMeta: { ...cur.heroMeta, heroName: nextName },
        inventory: normContainers.inventory,
        ...(normContainers.stash !== undefined ? { stash: normContainers.stash } : {}),
        itemSequence: Math.max(
          cur.itemSequence,
          intent.minItemSequence ?? 0,
          normContainers.stash ? maxItemUidSeq(normContainers.stash) : 0,
        ),
        grail: nextGrail,
      },
    };
  }

  if (intent.kind === 'toggle_lock_v41') return applyToggleLock(cur, intent.itemUid);

  if (intent.kind === 'unequip_merc_slot_v41') {
    if (cur.inventory.length >= BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
    const prev = cur.mercEquippedBySlot[intent.slot];
    if (!prev) return { errorCode: 'SLOT_ALREADY_EMPTY' };
    const nextMerc = { ...cur.mercEquippedBySlot };
    delete nextMerc[intent.slot];
    return { next: { ...cur, inventory: [...cur.inventory, prev], mercEquippedBySlot: nextMerc } };
  }

  if (intent.offlinePlan?.snapshotV42) return { errorCode: 'OFFLINE_CROSS_STORE_REQUIRED' };
  if (intent.offlinePlan?.pace) return settleTimedWavesV41(cur, intent, magicFind, applySettleWaveLoot);
  return applySettleWaveLoot(cur, intent, magicFind);
}

export function applyEquipMercItemIntentV41(
  cur: V41SessionState,
  itemUid: string,
  targetSlot: MercEquipSlotV41,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const inBag = cur.inventory.some((x) => x.itemUid === itemUid);
  const fromStash = !inBag && Boolean((cur.stash ?? []).some((x) => x.itemUid === itemUid));
  const source = fromStash ? (cur.stash ?? []) : cur.inventory;
  const cand = source.find((x) => x.itemUid === itemUid);
  if (!cand) return { errorCode: 'ITEM_NOT_IN_INVENTORY' };
  const prevEq = cur.mercEquippedBySlot[targetSlot];
  const { nextMerc, displacedExtraSlot } = simulateMercEquipmentSwapV41(cur.mercEquippedBySlot, cand, targetSlot, catalog);
  const extraPrev = displacedExtraSlot ? cur.mercEquippedBySlot[displacedExtraSlot] : undefined;
  const remaining = source.filter((x) => x.itemUid !== itemUid);
  if (prevEq) remaining.push(prevEq);
  if (extraPrev) remaining.push(extraPrev);
  const capAfter = fromStash ? STASH_CAPACITY_V41 : BAG_CAPACITY_V41;
  if (remaining.length > Math.max(capAfter, source.length)) return { errorCode: fromStash ? 'STASH_CAPACITY_FULL' : 'BAG_CAPACITY_FULL' };
  return {
    next: {
      ...cur,
      ...(fromStash ? { stash: remaining, itemSequence: safeItemSeqV43(cur) } : { inventory: remaining }),
      mercEquippedBySlot: nextMerc,
    },
  };
}
