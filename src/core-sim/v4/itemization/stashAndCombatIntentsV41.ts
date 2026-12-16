/**
 * PerpetualDusk V4.1 · Shared Stash, Item Lock, Merc Unequip, Vendor Base & Wave-Clear Loot Intents
 * Pure Zero-DOM transaction handlers keeping `intentPlannerV41.ts` clean and below hygiene byte limits.
 */

import {
  GEM_COLORS_V41,
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  RUNE_IDS_V41,
  type EquipmentInstanceV41,
  type GemGradeV41,
  type GemIdV41,
  type MercEquipSlotV41,
  type RuneIdV41,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { rollExpeditionLootV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';

export type StashAndCombatIntentV41 =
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
      readonly expectedRev: number;
      readonly claimId: number;
      readonly areaLevel: number;
      readonly goldGain: number;
      readonly dustGain?: number;
      readonly shardGain?: number;
      readonly emberGain?: number;
      readonly rollEquipmentDrop: boolean;
      readonly rollMaterialDrop?: boolean;
    };

const STASH_OR_COMBAT_KINDS = new Set<string>([
  'deposit_stash_v41',
  'withdraw_stash_v41',
  'toggle_lock_v41',
  'unequip_merc_slot_v41',
  'settle_wave_loot_v41',
]);

export function isStashOrCombatIntentV41(intent: { readonly kind: string }): intent is StashAndCombatIntentV41 {
  return STASH_OR_COMBAT_KINDS.has(intent.kind);
}

export function applyBuyVendorBaseIntentV41(
  cur: V41SessionState,
  baseId: string,
  guaranteedOpenSockets: number | undefined,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const b = catalog.getBaseById(baseId);
  if (!b) return { errorCode: 'UNKNOWN_BASE_ID' };
  if (cur.wallet.gold < b.vendorBuyGold) return { errorCode: 'INSUFFICIENT_WALLET' };
  const nextSeq = cur.itemSequence + 1;
  const openSoc = Math.max(0, Math.min(b.maxSockets, Math.floor(guaranteedOpenSockets ?? 0)));
  const item: EquipmentInstanceV41 = {
    itemUid: `v41_item_${nextSeq}`, baseId: b.baseId, tier: b.tier, rarity: 'normal',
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
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(claimId) || claimId <= cur.claimWatermark) {
    return { errorCode: 'DUPLICATE_OR_STALE_CLAIM_WATERMARK' };
  }
  const rolled = rollExpeditionLootV41({
    rngStreams: cur.runtime.rng,
    difficulty: cur.difficulty,
    areaLevel,
    nextItemSequence: cur.itemSequence + 1,
    lootProgress: cur.lootProgress,
    grail: cur.grail,
  });
  return {
    next: {
      ...cur,
      runtime: { ...cur.runtime, rng: rolled.nextRng },
      itemSequence: rolled.nextItemSequence,
      claimWatermark: claimId,
      lootProgress: rolled.nextLootProgress,
      grail: rolled.nextGrail,
      inventory: [...cur.inventory, rolled.item],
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

function applySettleWaveLoot(
  cur: V41SessionState,
  intent: Extract<StashAndCombatIntentV41, { readonly kind: 'settle_wave_loot_v41' }>,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(intent.claimId) || intent.claimId <= cur.claimWatermark) {
    return { errorCode: 'DUPLICATE_OR_STALE_CLAIM_WATERMARK' };
  }
  const clampAdd = (v?: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  let rng = cur.runtime.rng;
  let nextSeq = cur.itemSequence;
  let nextLootProg = cur.lootProgress;
  let nextGrail = cur.grail;
  let nextInv = cur.inventory;

  if (intent.rollEquipmentDrop) {
    const rolled = rollExpeditionLootV41({
      rngStreams: rng,
      difficulty: cur.difficulty,
      areaLevel: intent.areaLevel,
      nextItemSequence: nextSeq + 1,
      lootProgress: nextLootProg,
      grail: nextGrail,
    });
    rng = rolled.nextRng;
    nextSeq = rolled.nextItemSequence;
    nextLootProg = rolled.nextLootProgress;
    nextGrail = rolled.nextGrail;
    nextInv = [...nextInv, rolled.item];
  }

  let nextRunes = cur.wallet.runes;
  let nextGems = cur.wallet.gems;
  if (intent.rollMaterialDrop) {
    const kindDraw = drawFloat01V4(rng, 'lootAndForge');
    const valDraw = drawFloat01V4(kindDraw.streams, 'lootAndForge');
    rng = valDraw.streams;
    const alvl = Math.max(1, Math.min(90, Math.floor(intent.areaLevel)));
    if (kindDraw.value < 0.45) {
      const maxRuneOrd = Math.min(RUNE_IDS_V41.length, Math.max(4, Math.floor(alvl / 3.5) + 3));
      const forceHighPity = maxRuneOrd >= 17 && nextLootProg.highRuneMissCount + 1 >= 120;
      const pickedIdx = forceHighPity
        ? 16 + Math.floor(valDraw.value * (maxRuneOrd - 16))
        : Math.floor(valDraw.value * maxRuneOrd);
      const rid: RuneIdV41 = RUNE_IDS_V41[Math.min(RUNE_IDS_V41.length - 1, Math.max(0, pickedIdx))];
      nextRunes = { ...nextRunes, [rid]: (nextRunes[rid] ?? 0) + 1 };
      nextLootProg = {
        ...nextLootProg,
        highRuneMissCount: pickedIdx >= 16 ? 0 : nextLootProg.highRuneMissCount + 1,
      };
    } else {
      const color = GEM_COLORS_V41[Math.floor(valDraw.value * GEM_COLORS_V41.length) % GEM_COLORS_V41.length];
      const grade: GemGradeV41 = alvl >= 52 ? 3 : alvl >= 22 ? 2 : 1;
      const gid: GemIdV41 = `gem_${color}_g${grade}`;
      nextGems = { ...nextGems, [gid]: (nextGems[gid] ?? 0) + 1 };
    }
  }

  const nextWallet = {
    ...cur.wallet,
    gold: cur.wallet.gold + clampAdd(intent.goldGain),
    arcaneDust: cur.wallet.arcaneDust + clampAdd(intent.dustGain),
    forgeShards: cur.wallet.forgeShards + clampAdd(intent.shardGain),
    worldstoneEmbers: cur.wallet.worldstoneEmbers + clampAdd(intent.emberGain),
    runes: nextRunes,
    gems: nextGems,
  };

  return {
    next: {
      ...cur,
      runtime: { ...cur.runtime, rng },
      wallet: nextWallet,
      inventory: nextInv,
      itemSequence: nextSeq,
      lootProgress: nextLootProg,
      grail: nextGrail,
      claimWatermark: intent.claimId,
    },
  };
}

export function applyStashOrCombatIntentV41(
  cur: V41SessionState,
  intent: StashAndCombatIntentV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (intent.kind === 'deposit_stash_v41') {
    const uidSet = intent.itemUids ? new Set(intent.itemUids) : null;
    const toMove: EquipmentInstanceV41[] = [];
    const kept: EquipmentInstanceV41[] = [];
    for (const it of cur.inventory) {
      const match = uidSet ? uidSet.has(it.itemUid) : Boolean(intent.allUnlocked && !it.locked);
      if (match) toMove.push(it);
      else kept.push(it);
    }
    if (toMove.length === 0) return { errorCode: 'NO_ITEMS_TO_DEPOSIT' };
    return { next: { ...cur, inventory: kept, stash: [...(cur.stash ?? []), ...toMove] } };
  }

  if (intent.kind === 'withdraw_stash_v41') {
    const curStash = cur.stash ?? [];
    const idx = curStash.findIndex((x) => x.itemUid === intent.itemUid);
    if (idx < 0) return { errorCode: 'ITEM_NOT_IN_STASH' };
    const picked = curStash[idx];
    const nextStash = curStash.filter((_, i) => i !== idx);
    return { next: { ...cur, inventory: [...cur.inventory, picked], stash: nextStash } };
  }

  if (intent.kind === 'toggle_lock_v41') {
    return applyToggleLock(cur, intent.itemUid);
  }

  if (intent.kind === 'unequip_merc_slot_v41') {
    const prev = cur.mercEquippedBySlot[intent.slot];
    if (!prev) return { errorCode: 'SLOT_ALREADY_EMPTY' };
    const nextMerc = { ...cur.mercEquippedBySlot };
    delete nextMerc[intent.slot];
    return { next: { ...cur, inventory: [...cur.inventory, prev], mercEquippedBySlot: nextMerc } };
  }

  return applySettleWaveLoot(cur, intent);
}
