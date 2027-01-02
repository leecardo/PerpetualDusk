/**
 * PerpetualDusk V4.1 · Workshop State Machine Part 1/2: Forge & Socket Table (W01..W05)
 * Strictly enforces pre-draw FP/wallet validation, lootAndForge-only draws, and atomic runeword promotion.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type GemColorV41,
  type GemIdV41,
  type HeroEquipSlotV41,
  type ItemBaseDefinitionV41,
  type ItemRarityV41,
  type MercEquipSlotV41,
  type RngFourStreamsStateV4,
  type RolledAffixInstanceV41,
  type RuneIdV41,
  type SocketSlotStateV41,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { ALL_64_AFFIX_FAMILIES_V41, areAffixFamiliesMutexConflictingV46, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { rollW03MasterAffixTierV43 } from './equipmentNamingAndTierWeightsV43.js';
import { getFormalGemByIdV41 } from './gemsAndJewelsV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { resolveW03AffixPoolWeightV492 } from './lootBalancePolicyV44.js';
import { computeAllowedMaxSocketsV41, quantizeAffixScalarV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { getFormalRuneByIdV41 } from './runesV41.js';
import { matchRunewordV41, quantizeRunewordRollV41 } from './runewordsV41.js';

export const W03_CRAFTED_FP_CAP_V41 = 22 as const;

export interface LocatedWorkshopItemV41 {
  readonly item: EquipmentInstanceV41;
  readonly base: ItemBaseDefinitionV41;
  readonly location:
    | { readonly container: 'inventory'; readonly index: number }
    | { readonly container: 'stash'; readonly index: number }
    | { readonly container: 'hero'; readonly slot: HeroEquipSlotV41 }
    | { readonly container: 'merc'; readonly slot: MercEquipSlotV41 };
}

export function locateWorkshopItemV41(
  cur: V41SessionState,
  itemUid: string,
  catalog: ItemCatalogLookupV41,
): { readonly found?: LocatedWorkshopItemV41; readonly errorCode?: string } {
  let item: EquipmentInstanceV41 | undefined;
  let location: LocatedWorkshopItemV41['location'] | null = null;
  for (const s of HERO_EQUIP_SLOTS_V41) {
    if (cur.equippedBySlot[s]?.itemUid === itemUid) {
      item = cur.equippedBySlot[s];
      location = { container: 'hero', slot: s };
    }
  }
  if (!item) {
    for (const ms of MERC_EQUIP_SLOTS_V41) {
      if (cur.mercEquippedBySlot[ms]?.itemUid === itemUid) {
        item = cur.mercEquippedBySlot[ms];
        location = { container: 'merc', slot: ms };
      }
    }
  }
  if (!item) {
    const idx = cur.inventory.findIndex((x) => x.itemUid === itemUid);
    if (idx >= 0) {
      item = cur.inventory[idx];
      location = { container: 'inventory', index: idx };
    }
  }
  if (!item && cur.stash) {
    const sIdx = cur.stash.findIndex((x) => x.itemUid === itemUid);
    if (sIdx >= 0) {
      item = cur.stash[sIdx];
      location = { container: 'stash', index: sIdx };
    }
  }
  if (!item || !location) return { errorCode: 'ITEM_NOT_FOUND' };
  const base = catalog.getBaseById(item.baseId);
  if (!base) return { errorCode: 'UNKNOWN_BASE_ID' };
  return { found: { item, base, location } };
}

export function writeBackWorkshopItemV41(
  cur: V41SessionState,
  loc: LocatedWorkshopItemV41['location'],
  updated: EquipmentInstanceV41,
  nextWallet: EconomyWalletV41,
  nextRng: RngFourStreamsStateV4 = cur.runtime.rng,
): V41SessionState {
  const runtime = nextRng === cur.runtime.rng ? cur.runtime : { ...cur.runtime, rng: nextRng };
  if (loc.container === 'hero') {
    return { ...cur, runtime, wallet: nextWallet, equippedBySlot: { ...cur.equippedBySlot, [loc.slot]: updated } };
  }
  if (loc.container === 'merc') {
    return { ...cur, runtime, wallet: nextWallet, mercEquippedBySlot: { ...cur.mercEquippedBySlot, [loc.slot]: updated } };
  }
  if (loc.container === 'stash') {
    const nextStash = [...(cur.stash ?? [])];
    nextStash[loc.index] = updated;
    return { ...cur, runtime, wallet: nextWallet, stash: nextStash };
  }
  const nextInv = [...cur.inventory];
  nextInv[loc.index] = updated;
  return { ...cur, runtime, wallet: nextWallet, inventory: nextInv };
}

const FORGEABLE_RARITIES = new Set<ItemRarityV41>(['normal', 'magic', 'rare', 'crafted', 'monster_infrequent']);

export function applyCraftW01FpAffixV41(
  cur: V41SessionState,
  itemUid: string,
  affixId: string,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, base, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (!FORGEABLE_RARITIES.has(item.rarity)) return { errorCode: 'RARITY_NOT_FORGEABLE' };

  const fam = getAffixFamilyByIdV41(affixId);
  if (!fam || !fam.allowedCategories.includes(base.category)) return { errorCode: 'AFFIX_INCOMPATIBLE_WITH_BASE' };

  const existingIdx = item.affixes.findIndex((a) => a.affixId === affixId);
  let targetTier: 1 | 2 | 3 | 4 | 5 = 1;
  if (existingIdx >= 0) {
    const ex = item.affixes[existingIdx];
    if (ex.tier >= 5 || ex.affixId === item.naturalT0AffixId) return { errorCode: 'AFFIX_ALREADY_MAX_TIER' };
    targetTier = (ex.tier + 1) as 2 | 3 | 4 | 5;
  } else {
    if (item.affixes.length >= 4) return { errorCode: 'MAX_AFFIX_SLOTS_REACHED' };
    const sameMutex = item.affixes.some((a) => { const ex = getAffixFamilyByIdV41(a.affixId); return ex ? areAffixFamiliesMutexConflictingV46(ex, fam) : false; });
    if (sameMutex) return { errorCode: 'AFFIX_MUTEX_CONFLICT' };
    const slotCount = item.affixes.filter((a) => getAffixFamilyByIdV41(a.affixId)?.slotType === fam.slotType).length;
    if (slotCount >= 2) return { errorCode: 'PREFIX_OR_SUFFIX_SLOTS_FULL' };
  }
  if (item.itemLevel < fam.tierReqLevels[targetTier - 1]) return { errorCode: 'ITEM_LEVEL_TOO_LOW_FOR_TIER' };

  const [fpMin, fpMax] = fam.fpCostRange;
  if (item.remainingFp < fpMax) return { errorCode: 'INSUFFICIENT_FP' };
  if (cur.wallet.gold < fam.goldCraftCost || cur.wallet.arcaneDust < fam.dustCraftCost || cur.wallet.forgeShards < 1) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }

  const d1 = drawFloat01V4(cur.runtime.rng, 'lootAndForge');
  const d2 = drawFloat01V4(d1.streams, 'lootAndForge');
  const fpSpent = fpMin + Math.floor(d1.value * (fpMax - fpMin + 1));
  const [lo, hi] = fam.tierRanges[targetTier - 1];
  const scalar = quantizeAffixScalarV41(lo + d2.value * (hi - lo), fam);
  const rolledInst: RolledAffixInstanceV41 = {
    affixId: fam.affixId, scope: fam.scope, tier: targetTier,
    reqLevel: fam.tierReqLevels[targetTier - 1], payload: fam.buildPayload(scalar),
  };

  const nextAffixes = existingIdx >= 0
    ? item.affixes.map((a, idx) => (idx === existingIdx ? rolledInst : a))
    : [...item.affixes, rolledInst];
  const nextRarity: ItemRarityV41 =
    item.rarity === 'normal'
      ? 'magic'
      : item.rarity === 'magic' && nextAffixes.length >= 3
      ? 'rare'
      : item.rarity;

  const updated: EquipmentInstanceV41 = {
    ...item, rarity: nextRarity, affixes: nextAffixes, remainingFp: item.remainingFp - fpSpent,
    totalGoldInvested: item.totalGoldInvested + fam.goldCraftCost,
    totalDustInvested: item.totalDustInvested + fam.dustCraftCost,
  };
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - fam.goldCraftCost,
    arcaneDust: cur.wallet.arcaneDust - fam.dustCraftCost,
    forgeShards: cur.wallet.forgeShards - 1,
  };
  return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, d2.streams) };
}

export function applyCraftW02RerollValuesV41(
  cur: V41SessionState,
  itemUid: string,
  targetAffixId: string | undefined,
  catalog: ItemCatalogLookupV41,
  getRwById: (id: string) => ReturnType<typeof matchRunewordV41>,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (item.remainingFp < 4) return { errorCode: 'INSUFFICIENT_FP' };
  if (cur.wallet.gold < 80 || cur.wallet.arcaneDust < 6) return { errorCode: 'INSUFFICIENT_WALLET' };

  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet, gold: cur.wallet.gold - 80, arcaneDust: cur.wallet.arcaneDust - 6,
  };
  if (item.rarity === 'runeword' && item.activeRunewordId) {
    const rw = getRwById(item.activeRunewordId);
    if (!rw) return { errorCode: 'NO_REROLLABLE_VALUE' };
    const d = drawFloat01V4(cur.runtime.rng, 'lootAndForge');
    const rolled = quantizeRunewordRollV41(d.value, rw);
    const updated: EquipmentInstanceV41 = {
      ...item, remainingFp: item.remainingFp - 4, runewordPayload: rw.buildPayload(rolled),
      totalGoldInvested: item.totalGoldInvested + 80, totalDustInvested: item.totalDustInvested + 6,
    };
    return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, d.streams) };
  }

  const idx = item.affixes.findIndex((a) =>
    targetAffixId ? a.affixId === targetAffixId : (a.affixId !== item.naturalT0AffixId && Boolean(getAffixFamilyByIdV41(a.affixId))),
  );
  if (idx < 0 || item.affixes[idx].affixId === item.naturalT0AffixId) return { errorCode: 'NO_REROLLABLE_VALUE' };
  const targetAff = item.affixes[idx];
  const fam = getAffixFamilyByIdV41(targetAff.affixId);
  if (!fam) return { errorCode: 'NO_REROLLABLE_VALUE' };

  const d = drawFloat01V4(cur.runtime.rng, 'lootAndForge');
  const [lo, hi] = fam.tierRanges[targetAff.tier - 1];
  const scalar = quantizeAffixScalarV41(lo + d.value * (hi - lo), fam);
  const nextAffixes = item.affixes.map((a, i) => (i === idx ? { ...a, payload: fam.buildPayload(scalar) } : a));
  const updated: EquipmentInstanceV41 = {
    ...item, affixes: nextAffixes, remainingFp: item.remainingFp - 4,
    totalGoldInvested: item.totalGoldInvested + 80, totalDustInvested: item.totalDustInvested + 6,
  };
  return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, d.streams) };
}

const W03_RUNE_BY_COLOR: Readonly<Record<GemColorV41, RuneIdV41>> = {
  ruby: 'R09', sapphire: 'R10', topaz: 'R11', emerald: 'R12', amethyst: 'R13', bonestone: 'R14',
};

const W03_FIXED_PAYLOAD_BY_COLOR: Readonly<Record<GemColorV41, EquipmentStatPayloadV41>> = {
  ruby: { flatMaxLife: 75, lifeRegenPerSec: 12 },
  sapphire: { flatMaxMana: 65, manaRegenPerSec: 2.8 },
  topaz: { globalFcrPct: 12, triggerManaCostReductionPct: 12 },
  emerald: { projectileSpeedPct: 14, moveSpeedPct: 10 },
  amethyst: { clawBodyScale: 0.24, commandPerm: 16 },
  bonestone: { fieldAndConstructInc: 0.16, commandPerm: 14 },
};

function pickWeightedW03AffixV492(
  cands: readonly (typeof ALL_64_AFFIX_FAMILIES_V41)[number][],
  base: ItemBaseDefinitionV41,
  heroClassId: V41SessionState['build']['primaryClassId'] | undefined,
  sample01: number,
): (typeof ALL_64_AFFIX_FAMILIES_V41)[number] | null {
  let totalW = 0;
  for (const a of cands) totalW += resolveW03AffixPoolWeightV492(a.affixId, base, heroClassId);
  if (totalW <= 0) return null;
  const target = sample01 * totalW;
  let acc = 0;
  for (const a of cands) {
    acc += resolveW03AffixPoolWeightV492(a.affixId, base, heroClassId);
    if (target < acc) return a;
  }
  return cands[cands.length - 1] ?? null;
}

export function applyCraftW03OrangeV41(
  cur: V41SessionState,
  itemUid: string,
  gemColor: GemColorV41,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, base, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (item.rarity !== 'magic') return { errorCode: 'W03_REQUIRES_MAGIC_BASE' };
  if (item.isNaturalT0) return { errorCode: 'NATURAL_T0_INGREDIENT_FORBIDDEN' };
  if (item.sockets.some((s) => s.kind !== 'empty')) return { errorCode: 'W03_SOCKETS_MUST_BE_EMPTY' };

  const reqGem: GemIdV41 = `gem_${gemColor}_g4`;
  const reqRune: RuneIdV41 = W03_RUNE_BY_COLOR[gemColor];
  if (
    cur.wallet.gold < 120 ||
    cur.wallet.arcaneDust < 25 ||
    (cur.wallet.gems[reqGem] ?? 0) < 1 ||
    (cur.wallet.runes[reqRune] ?? 0) < 1
  ) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }

  let rng = cur.runtime.rng;
  const pull = () => {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };
  const extraCount = 2 + Math.floor(pull() * 2);
  const chosenW03Fams: (typeof ALL_64_AFFIX_FAMILIES_V41)[number][] = [];
  const rolledAffixes: RolledAffixInstanceV41[] = [
    {
      affixId: `v41_w03_fixed_${gemColor}`,
      scope: 'global_character',
      tier: 3,
      reqLevel: Math.min(40, Math.max(18, base.reqLevel)),
      payload: W03_FIXED_PAYLOAD_BY_COLOR[gemColor],
    },
  ];
  const heroClassId = cur.build?.primaryClassId;
  const eligiblePool = ALL_64_AFFIX_FAMILIES_V41.filter(
    (a) => a.allowedCategories.includes(base.category) && a.tierReqLevels[0] <= Math.max(18, item.itemLevel)
      && resolveW03AffixPoolWeightV492(a.affixId, base, heroClassId) > 0,
  );
  for (let i = 0; i < extraCount; i++) {
    const cands = eligiblePool.filter((a) => !chosenW03Fams.some((ex) => areAffixFamiliesMutexConflictingV46(ex, a)));
    if (cands.length === 0) break;
    const fam = pickWeightedW03AffixV492(cands, base, heroClassId, pull());
    if (!fam) break;
    chosenW03Fams.push(fam);
    const maxT = ([5, 4, 3, 2, 1] as const).find((t) => fam.tierReqLevels[t - 1] <= Math.max(18, item.itemLevel)) ?? 1;
    const tier = rollW03MasterAffixTierV43(maxT, pull());
    const [lo, hi] = fam.tierRanges[tier - 1];
    rolledAffixes.push({
      affixId: fam.affixId, scope: fam.scope, tier,
      reqLevel: fam.tierReqLevels[tier - 1],
      payload: fam.buildPayload(quantizeAffixScalarV41(lo + pull() * (hi - lo), fam)),
    });
  }

  const cappedFp = Math.min(item.remainingFp, W03_CRAFTED_FP_CAP_V41);
  const updated: EquipmentInstanceV41 = {
    ...item,
    rarity: 'crafted',
    affixes: rolledAffixes,
    remainingFp: cappedFp,
    totalGoldInvested: item.totalGoldInvested + 120,
    totalDustInvested: item.totalDustInvested + 25,
  };
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - 120,
    arcaneDust: cur.wallet.arcaneDust - 25,
    gems: { ...cur.wallet.gems, [reqGem]: (cur.wallet.gems[reqGem] ?? 1) - 1 },
    runes: { ...cur.wallet.runes, [reqRune]: (cur.wallet.runes[reqRune] ?? 1) - 1 },
  };
  return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, rng) };
}

export function applyCraftW04AddSocketsV41(
  cur: V41SessionState,
  itemUid: string,
  mode: 'deterministic_target' | 'random_add',
  targetSockets: number | undefined,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, base, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (item.rarity === 'runeword') return { errorCode: 'RUNEWORD_SOCKETS_LOCKED' };

  const isUniqOrSet = item.rarity === 'unique' || item.rarity === 'set';
  const qualityCap = computeAllowedMaxSocketsV41(base, item.rarity);
  const effectiveCap = isUniqOrSet ? Math.min(qualityCap, item.sockets.length + 1) : qualityCap;
  if (item.sockets.length >= effectiveCap) return { errorCode: 'ALREADY_AT_MAX_SOCKETS' };

  const goldCost = mode === 'deterministic_target' && !isUniqOrSet ? 100 : 60;
  const shardCost = mode === 'deterministic_target' && !isUniqOrSet ? 2 : 1;
  const emberCost = isUniqOrSet ? 1 : 0;
  if (cur.wallet.gold < goldCost || cur.wallet.forgeShards < shardCost || cur.wallet.worldstoneEmbers < emberCost) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }

  let rng = cur.runtime.rng;
  let finalSocketCount = effectiveCap;
  if (mode === 'deterministic_target') {
    if (
      targetSockets === undefined ||
      !Number.isSafeInteger(targetSockets) ||
      targetSockets <= item.sockets.length ||
      targetSockets > effectiveCap
    ) {
      return { errorCode: 'INVALID_TARGET_SOCKETS' };
    }
    finalSocketCount = targetSockets;
  } else {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    const maxAdd = effectiveCap - item.sockets.length;
    finalSocketCount = item.sockets.length + 1 + Math.floor(d.value * maxAdd);
  }

  const addedEmpty = Array.from({ length: finalSocketCount - item.sockets.length }, () => ({ kind: 'empty' as const }));
  const updated: EquipmentInstanceV41 = {
    ...item,
    sockets: [...item.sockets, ...addedEmpty],
    totalGoldInvested: item.totalGoldInvested + goldCost,
  };
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - goldCost,
    forgeShards: cur.wallet.forgeShards - shardCost,
    worldstoneEmbers: cur.wallet.worldstoneEmbers - emberCost,
  };
  return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, rng) };
}

export function applyCraftW05SocketInsertV41(
  cur: V41SessionState,
  itemUid: string,
  insert:
    | { readonly kind: 'gem'; readonly gemId: GemIdV41 }
    | { readonly kind: 'jewel'; readonly jewelUid: string }
    | { readonly kind: 'rune'; readonly runeId: RuneIdV41 },
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, base, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (item.rarity === 'runeword') return { errorCode: 'RUNEWORD_SOCKETS_LOCKED' };
  const emptyIdx = item.sockets.findIndex((s) => s.kind === 'empty');
  if (emptyIdx < 0) return { errorCode: 'NO_EMPTY_SOCKET' };

  let nextWallet: EconomyWalletV41;
  let newSlot: SocketSlotStateV41;

  if (insert.kind === 'gem') {
    if (!(catalog.getGemById(insert.gemId) ?? getFormalGemByIdV41(insert.gemId))) return { errorCode: 'UNKNOWN_GEM_ID' };
    const cnt = cur.wallet.gems[insert.gemId] ?? 0;
    if (cnt < 1) return { errorCode: 'INSUFFICIENT_GEMS' };
    nextWallet = { ...cur.wallet, gems: { ...cur.wallet.gems, [insert.gemId]: cnt - 1 } };
    newSlot = { kind: 'gem', gemId: insert.gemId };
  } else if (insert.kind === 'rune') {
    if (!(catalog.getRuneById(insert.runeId) ?? getFormalRuneByIdV41(insert.runeId))) return { errorCode: 'UNKNOWN_RUNE_ID' };
    const cnt = cur.wallet.runes[insert.runeId] ?? 0;
    if (cnt < 1) return { errorCode: 'INSUFFICIENT_RUNES' };
    nextWallet = { ...cur.wallet, runes: { ...cur.wallet.runes, [insert.runeId]: cnt - 1 } };
    newSlot = { kind: 'rune', runeId: insert.runeId };
  } else {
    if (!insert.jewelUid) return { errorCode: 'NO_JEWELS_SELECTED' };
    const jIdx = cur.wallet.jewels.findIndex((j) => j.jewelUid === insert.jewelUid);
    if (jIdx < 0) return { errorCode: 'JEWEL_NOT_IN_WALLET' };
    const jewel = cur.wallet.jewels[jIdx];
    if (jewel.uniqueJewelFamilyId) {
      const ownerGear = location.container === 'hero'
        ? Object.values(cur.equippedBySlot)
        : location.container === 'merc'
          ? Object.values(cur.mercEquippedBySlot)
          : [item];
      const conflict = ownerGear.some((it) =>
        it?.sockets.some((s) => s.kind === 'jewel' && s.jewel.uniqueJewelFamilyId === jewel.uniqueJewelFamilyId),
      );
      if (conflict) return { errorCode: 'DUPLICATE_UNIQUE_FACET_FAMILY' };
    }
    nextWallet = { ...cur.wallet, jewels: cur.wallet.jewels.filter((_, i) => i !== jIdx) };
    newSlot = { kind: 'jewel', jewel };
  }

  const nextSockets = item.sockets.map((s, idx) => (idx === emptyIdx ? newSlot : s));
  let rng = cur.runtime.rng;
  let updated: EquipmentInstanceV41 = { ...item, sockets: nextSockets };

  if (item.rarity === 'normal' && nextSockets.length >= 2 && nextSockets.every((s) => s.kind === 'rune')) {
    const seq = nextSockets.map((s) => (s as { readonly kind: 'rune'; readonly runeId: RuneIdV41 }).runeId);
    const rw = matchRunewordV41(base.category, seq);
    if (rw) {
      const d = drawFloat01V4(rng, 'lootAndForge');
      rng = d.streams;
      const rolledScalar = quantizeRunewordRollV41(d.value, rw);
      updated = {
        ...updated,
        rarity: 'runeword',
        activeRunewordId: rw.runewordId,
        runewordReqLevel: rw.reqLevel,
        runewordPayload: rw.buildPayload(rolledScalar),
      };
    }
  }
  return { next: writeBackWorkshopItemV41(cur, location, updated, nextWallet, rng) };
}
