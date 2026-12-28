/**
 * PerpetualDusk V4.1 / V4.6 · Transactional Socket, Lossless Unsocket, 3->1 Gem Synthesis,
 * Starter Provision, Base Tier Upgrade & Relic Satchel Intents
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type DifficultyTierV4,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type GemIdV41,
  type HeroEquipSlotV41,
  type JewelInstanceV41,
  type MercEquipSlotV41,
  type SocketSlotStateV41,
} from '../contracts/index.js';
import { combineThreeGemsDeterministicV41, getFormalGemByIdV41 } from './gemsAndJewelsV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { computeUnlockedSatchelCapacityV41 } from './relicSatchelAndSunderV41.js';
import { BAG_CAPACITY_V41, heroUidTagV43, safeItemSeqV43 } from './stashAndCombatIntentsV41.js';

interface LocatedEquipmentV41 {
  readonly item: EquipmentInstanceV41;
  readonly location:
    | { readonly container: 'inventory'; readonly index: number }
    | { readonly container: 'hero'; readonly slot: HeroEquipSlotV41 }
    | { readonly container: 'merc'; readonly slot: MercEquipSlotV41 };
}

function locateOwnedEquipmentV41(cur: V41SessionState, itemUid: string): LocatedEquipmentV41 | null {
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const it = cur.equippedBySlot[s];
    if (it?.itemUid === itemUid) return { item: it, location: { container: 'hero', slot: s } };
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    const it = cur.mercEquippedBySlot[ms];
    if (it?.itemUid === itemUid) return { item: it, location: { container: 'merc', slot: ms } };
  }
  const idx = cur.inventory.findIndex((x) => x.itemUid === itemUid);
  if (idx >= 0) return { item: cur.inventory[idx], location: { container: 'inventory', index: idx } };
  return null;
}

function replaceOwnedEquipmentV41(
  cur: V41SessionState,
  loc: LocatedEquipmentV41['location'],
  updated: EquipmentInstanceV41,
  nextWallet: EconomyWalletV41,
): V41SessionState {
  if (loc.container === 'hero') {
    return { ...cur, wallet: nextWallet, equippedBySlot: { ...cur.equippedBySlot, [loc.slot]: updated } };
  }
  if (loc.container === 'merc') {
    return { ...cur, wallet: nextWallet, mercEquippedBySlot: { ...cur.mercEquippedBySlot, [loc.slot]: updated } };
  }
  const nextInv = [...cur.inventory];
  nextInv[loc.index] = updated;
  return { ...cur, wallet: nextWallet, inventory: nextInv };
}

export function applyCombineGems3To1IntentV41(
  cur: V41SessionState,
  gemId: GemIdV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const res = combineThreeGemsDeterministicV41(cur.wallet, gemId);
  if (!res.ok) return { errorCode: res.errorCode };
  return { next: { ...cur, wallet: res.nextWallet } };
}

export function applySocketItemIntentV41(
  cur: V41SessionState,
  itemUid: string,
  insert: { readonly kind: 'gem'; readonly gemId: GemIdV41 } | { readonly kind: 'jewel'; readonly jewelUid: string },
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const found = locateOwnedEquipmentV41(cur, itemUid);
  if (!found) return { errorCode: 'ITEM_NOT_FOUND' };
  const { item } = found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (item.rarity === 'runeword') return { errorCode: 'RUNEWORD_SOCKETS_LOCKED' };
  const emptyIdx = item.sockets.findIndex((s) => s.kind === 'empty');
  if (emptyIdx < 0) return { errorCode: 'NO_EMPTY_SOCKET' };

  let newSocketState: SocketSlotStateV41;
  let nextWallet: EconomyWalletV41;

  if (insert.kind === 'gem') {
    const gemDef = catalog.getGemById(insert.gemId) ?? getFormalGemByIdV41(insert.gemId);
    if (!gemDef) return { errorCode: 'UNKNOWN_GEM_ID' };
    const count = cur.wallet.gems[insert.gemId] ?? 0;
    if (!Number.isSafeInteger(count) || count < 1) return { errorCode: 'INSUFFICIENT_GEMS' };
    const nextGems = { ...cur.wallet.gems, [insert.gemId]: count - 1 };
    nextWallet = { ...cur.wallet, gems: nextGems };
    newSocketState = { kind: 'gem', gemId: insert.gemId };
  } else {
    const jIdx = cur.wallet.jewels.findIndex((j) => j.jewelUid === insert.jewelUid);
    if (jIdx < 0) return { errorCode: 'JEWEL_NOT_IN_WALLET' };
    const jewel = cur.wallet.jewels[jIdx];
    nextWallet = { ...cur.wallet, jewels: cur.wallet.jewels.filter((_, i) => i !== jIdx) };
    newSocketState = { kind: 'jewel', jewel };
  }

  const nextSockets = item.sockets.map((s, idx) => (idx === emptyIdx ? newSocketState : s));
  const updated: EquipmentInstanceV41 = { ...item, sockets: nextSockets };
  return { next: replaceOwnedEquipmentV41(cur, found.location, updated, nextWallet) };
}

export function applyUnsocketCleanIntentV41(
  cur: V41SessionState,
  itemUid: string,
  goldCost: number,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(goldCost) || goldCost < 0 || cur.wallet.gold < goldCost) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }
  const found = locateOwnedEquipmentV41(cur, itemUid);
  if (!found) return { errorCode: 'ITEM_NOT_FOUND' };
  const { item } = found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (item.rarity === 'runeword' || item.sockets.some((s) => s.kind === 'rune')) {
    return { errorCode: 'RUNE_UNSOCKET_REQUIRES_W06_DESTROY' };
  }
  if (!item.sockets.some((s) => s.kind !== 'empty')) {
    return { errorCode: 'SOCKETS_ALREADY_EMPTY' };
  }

  const nextGems: Record<string, number> = { ...cur.wallet.gems };
  const returnedJewels: JewelInstanceV41[] = [];
  for (const s of item.sockets) {
    if (s.kind === 'gem') nextGems[s.gemId] = (nextGems[s.gemId] ?? 0) + 1;
    else if (s.kind === 'jewel') returnedJewels.push(s.jewel);
  }
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - goldCost,
    gems: nextGems,
    jewels: [...cur.wallet.jewels, ...returnedJewels],
  };
  const clearedSockets = item.sockets.map(() => ({ kind: 'empty' as const }));
  const updated: EquipmentInstanceV41 = {
    ...item,
    sockets: clearedSockets,
    totalGoldInvested: item.totalGoldInvested + goldCost,
  };
  return { next: replaceOwnedEquipmentV41(cur, found.location, updated, nextWallet) };
}

export function applyUnequipRelicIntentV41(
  cur: V41SessionState,
  relicUid: string,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const idx = cur.relicSatchel.equippedRelics.findIndex((r) => r.relicUid === relicUid);
  if (idx < 0) return { errorCode: 'RELIC_NOT_EQUIPPED' };
  return {
    next: {
      ...cur,
      wallet: { ...cur.wallet, relics: [...(cur.wallet.relics ?? []), cur.relicSatchel.equippedRelics[idx]] },
      relicSatchel: {
        ...cur.relicSatchel,
        equippedRelics: cur.relicSatchel.equippedRelics.filter((_, i) => i !== idx),
      },
    },
  };
}

export function applyRecordDifficultyClearIntentV41(
  cur: V41SessionState,
  clearedDifficulty: DifficultyTierV4,
): { readonly next: V41SessionState } {
  const nextProg = {
    nightmareCleared: cur.progression.nightmareCleared || clearedDifficulty === 'nightmare' || clearedDifficulty === 'hell' || clearedDifficulty === 'torment',
    hellCleared: cur.progression.hellCleared || clearedDifficulty === 'hell' || clearedDifficulty === 'torment',
    tormentCleared: cur.progression.tormentCleared || clearedDifficulty === 'torment',
  };
  const nextUnlocked = computeUnlockedSatchelCapacityV41(nextProg, cur.relicSatchel.unlockedCapacity);
  return {
    next: {
      ...cur,
      progression: nextProg,
      relicSatchel: { ...cur.relicSatchel, unlockedCapacity: nextUnlocked },
    },
  };
}

export function applyUpgradeBaseIntentV41(
  cur: V41SessionState,
  itemUid: string,
  goldCost: number,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (!Number.isSafeInteger(goldCost) || goldCost < 0 || cur.wallet.gold < goldCost) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }
  let foundItem: EquipmentInstanceV41 | undefined;
  let foundHeroSlot: HeroEquipSlotV41 | null = null;
  for (const s of HERO_EQUIP_SLOTS_V41) {
    if (cur.equippedBySlot[s]?.itemUid === itemUid) {
      foundItem = cur.equippedBySlot[s];
      foundHeroSlot = s;
    }
  }
  const invIdx = foundItem ? -1 : cur.inventory.findIndex((x) => x.itemUid === itemUid);
  if (!foundItem && invIdx >= 0) foundItem = cur.inventory[invIdx];
  if (!foundItem) return { errorCode: 'ITEM_NOT_FOUND' };
  if (foundItem.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  const nextBase = catalog.getNextTierBase(foundItem.baseId);
  if (!nextBase) return { errorCode: 'ALREADY_MAX_TIER' };
  const upgraded: EquipmentInstanceV41 = {
    ...foundItem, baseId: nextBase.baseId, tier: nextBase.tier,
    maxSockets: nextBase.maxSockets, totalGoldInvested: foundItem.totalGoldInvested + goldCost,
  };
  const nextWallet = { ...cur.wallet, gold: cur.wallet.gold - goldCost };
  if (foundHeroSlot) {
    return { next: { ...cur, wallet: nextWallet, equippedBySlot: { ...cur.equippedBySlot, [foundHeroSlot]: upgraded } } };
  }
  const nextInv = [...cur.inventory];
  nextInv[invIdx] = upgraded;
  return { next: { ...cur, wallet: nextWallet, inventory: nextInv } };
}

function makeStarterItemV41(uidStr: string, baseId: string, catalog: ItemCatalogLookupV41): EquipmentInstanceV41 {
  const b = catalog.getBaseById(baseId)!;
  return {
    itemUid: uidStr, baseId, tier: b.tier, rarity: 'normal', itemLevel: 1,
    maxSockets: b.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: b.initialFpMin, maxInitialFp: b.initialFpMin,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
    isTestFixture: b.isTestFixture,
  };
}

export function applyStarterProvisionIntentV41(
  cur: V41SessionState,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (cur.heroMeta.starterProvisionClaimed) return { errorCode: 'STARTER_ALREADY_CLAIMED' };
  const hasFormal = Boolean(catalog.getBaseById('v41_base_01_broadsword_norm'));
  const mastery = cur.build.primaryMasteryId;
  const isCaster = ['1A', '1B', '2A', '2B', '2C', '3A', '3B', '5A', '6A', '8A', '8C'].includes(mastery);
  const shadowClawId = catalog.getBaseById('v41_base_33_shadow_claw_norm') ? 'v41_base_33_shadow_claw_norm' : 'v41_base_04_claw_norm';
  const formalWeapon = mastery === '7A' ? 'v41_base_09_bow_norm'
    : mastery === '7B' ? 'v41_base_13_javelin_norm'
    : mastery === '6C' ? shadowClawId
    : mastery === '6B' ? 'v41_base_04_claw_norm'
    : (mastery === '5B' || mastery === '5C') ? 'v41_base_03_scepter_norm'
    // A weaker alternating off-hand lowers DPS and gets rejected by smart wear.
    : mastery === '4A' ? 'v41_base_02_waraxe_norm'
    : mastery === '4C' ? 'v41_base_06_greatsword_norm'
    : isCaster ? 'v41_base_16_wand_norm' : 'v41_base_01_broadsword_norm';
  const extraOff =
    mastery === '5B' || mastery === '5C' ? ['v41_base_19_shield_light_norm']
    : mastery === '4A' ? ['v41_base_02_waraxe_norm']
    : mastery === '6C' ? ['v41_base_04_claw_norm']
    : mastery === '2C' && catalog.getBaseById('v41_base_31_hex_skull_norm') ? ['v41_base_31_hex_skull_norm']
    : [];
  const baseIds = hasFormal
    ? [formalWeapon, 'v41_base_26_body_armor_norm', 'v41_base_22_boot_light_norm', ...extraOff]
    : [isCaster ? 'm0_fix_wand_norm' : 'm0_fix_sword_norm', 'm0_fix_armor_starter', 'm0_fix_boots_iron'];
  if (cur.inventory.length + baseIds.length > BAG_CAPACITY_V41) return { errorCode: 'BAG_CAPACITY_FULL' };
  const baseSeq = safeItemSeqV43(cur);
  const items = baseIds.map((id, i) => makeStarterItemV41(`v41_item_${heroUidTagV43(cur)}${baseSeq + i + 1}`, id, catalog));
  return {
    next: {
      ...cur, heroMeta: { ...cur.heroMeta, starterProvisionClaimed: true },
      itemSequence: baseSeq + items.length, claimWatermark: cur.claimWatermark + 1,
      inventory: [...cur.inventory, ...items],
    },
  };
}
