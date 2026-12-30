/**
 * PerpetualDusk V4.1 · Workshop State Machine Part 2/2: Rituals, Vaal Corruption & Salvage (W06..W10)
 * Enforces W06 runeword wipe (gold + R08, destroys runes), W09 50/50 0-affix redistribution &
 * W10 confirmDestroySocketed zero-gold deadlock prevention.
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type GemColorV41,
  type GemIdV41,
  type ItemRarityV41,
  type JewelInstanceV41,
  type RuneIdV41,
  type SocketHostContextV41,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { combineThreeGemsDeterministicV41 } from './gemsAndJewelsV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { quantizeAffixScalarV41 } from './lootPipelineV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import { upgradeRuneDeterministicV41 } from './runesV41.js';
import { getRunewordByIdV41 } from './runewordsV41.js';
import { applyCraftW11DirectForgeV46, type W11ForgePoolKindV46 } from './workshopDirectForgeW11V46.js';
import {
  applyCraftW01FpAffixV41,
  applyCraftW02RerollValuesV41,
  applyCraftW03OrangeV41,
  applyCraftW04AddSocketsV41,
  applyCraftW05SocketInsertV41,
  locateWorkshopItemV41,
  writeBackWorkshopItemV41,
} from './workshopForgeAndSocketsV41.js';

export type WorkshopCraftSpecV41 =
  | { readonly craftId: 'W01'; readonly itemUid: string; readonly affixId: string }
  | { readonly craftId: 'W02'; readonly itemUid: string; readonly targetAffixId?: string }
  | { readonly craftId: 'W03'; readonly itemUid: string; readonly gemColor: GemColorV41 }
  | { readonly craftId: 'W04'; readonly itemUid: string; readonly mode: 'deterministic_target' | 'random_add'; readonly targetSockets?: number }
  | {
      readonly craftId: 'W05';
      readonly itemUid: string;
      readonly insert:
        | { readonly kind: 'gem'; readonly gemId: GemIdV41 }
        | { readonly kind: 'jewel'; readonly jewelUid: string }
        | { readonly kind: 'rune'; readonly runeId: RuneIdV41 };
    }
  | { readonly craftId: 'W06'; readonly itemUid: string }
  | {
      readonly craftId: 'W07';
      readonly material:
        | { readonly kind: 'gem'; readonly gemId: GemIdV41 }
        | { readonly kind: 'rune'; readonly outputRuneId: RuneIdV41 };
    }
  | { readonly craftId: 'W08'; readonly itemUid: string; readonly gemColor?: GemColorV41 }
  | { readonly craftId: 'W09'; readonly itemUid: string }
  | { readonly craftId: 'W10'; readonly itemUids: readonly string[]; readonly confirmDestroySocketed?: boolean }
  | { readonly craftId: 'W11'; readonly itemUid: string; readonly pool: W11ForgePoolKindV46; readonly affixId: string; readonly previewToken?: string };

export function applyCraftW06CleanOrWipeV41(
  cur: V41SessionState,
  itemUid: string,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (!item.sockets.some((s) => s.kind !== 'empty')) return { errorCode: 'SOCKETS_ALREADY_EMPTY' };

  const emptySockets = item.sockets.map(() => ({ kind: 'empty' as const }));
  if (item.rarity === 'runeword') {
    if (cur.wallet.gold < 120) return { errorCode: 'INSUFFICIENT_WALLET' };
    if ((cur.wallet.runes.R08 ?? 0) < 1) return { errorCode: 'INSUFFICIENT_RUNES' };
    const nextWallet: EconomyWalletV41 = {
      ...cur.wallet,
      gold: cur.wallet.gold - 120,
      runes: { ...cur.wallet.runes, R08: (cur.wallet.runes.R08 ?? 1) - 1 },
    };
    const { runewordReqLevel: _rl, runewordPayload: _rp, ...restItem } = item;
    const wiped: EquipmentInstanceV41 = {
      ...restItem,
      rarity: 'normal',
      activeRunewordId: null,
      sockets: emptySockets,
      totalGoldInvested: item.totalGoldInvested + 120,
    };
    return { next: writeBackWorkshopItemV41(cur, location, wiped, nextWallet) };
  }

  if (cur.wallet.gold < 40) return { errorCode: 'INSUFFICIENT_WALLET' };
  const nextGems: Record<string, number> = { ...cur.wallet.gems };
  const returnedJewels: JewelInstanceV41[] = [];
  for (const s of item.sockets) {
    if (s.kind === 'gem') nextGems[s.gemId] = (nextGems[s.gemId] ?? 0) + 1;
    else if (s.kind === 'jewel') returnedJewels.push(s.jewel);
  }
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - 40,
    gems: nextGems,
    jewels: [...cur.wallet.jewels, ...returnedJewels],
  };
  const cleaned: EquipmentInstanceV41 = {
    ...item,
    sockets: emptySockets,
    totalGoldInvested: item.totalGoldInvested + 40,
  };
  return { next: writeBackWorkshopItemV41(cur, location, cleaned, nextWallet) };
}

export function applyCraftW07MaterialUpgradeV41(
  cur: V41SessionState,
  material:
    | { readonly kind: 'gem'; readonly gemId: GemIdV41 }
    | { readonly kind: 'rune'; readonly outputRuneId: RuneIdV41 },
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (material.kind === 'gem') {
    const res = combineThreeGemsDeterministicV41(cur.wallet, material.gemId);
    return res.ok ? { next: { ...cur, wallet: res.nextWallet } } : { errorCode: res.errorCode };
  }
  const res = upgradeRuneDeterministicV41(cur.wallet, material.outputRuneId);
  return res.ok ? { next: { ...cur, wallet: res.nextWallet } } : { errorCode: res.errorCode };
}

const W08_UPGRADEABLE_RARITIES = new Set<ItemRarityV41>(['rare', 'crafted', 'monster_infrequent', 'unique', 'set']);

export function applyCraftW08UpgradeBaseTierV41(
  cur: V41SessionState,
  itemUid: string,
  gemColor: GemColorV41 | undefined,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (!W08_UPGRADEABLE_RARITIES.has(item.rarity)) return { errorCode: 'RARITY_CANNOT_UPGRADE_TIER' };

  const nextBase = catalog.getNextTierBase(item.baseId);
  if (!nextBase) return { errorCode: 'ALREADY_MAX_TIER' };

  const isToElite = nextBase.tier === 'elite';
  const goldCost = isToElite ? 600 : 250;
  const reqRune: RuneIdV41 = isToElite ? 'R17' : 'R09';
  const reqGem: GemIdV41 = `gem_${gemColor ?? 'ruby'}_g4`;
  if (
    cur.wallet.gold < goldCost ||
    (cur.wallet.runes[reqRune] ?? 0) < 1 ||
    (cur.wallet.gems[reqGem] ?? 0) < 1
  ) {
    return { errorCode: 'INSUFFICIENT_WALLET' };
  }

  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - goldCost,
    runes: { ...cur.wallet.runes, [reqRune]: (cur.wallet.runes[reqRune] ?? 1) - 1 },
    gems: { ...cur.wallet.gems, [reqGem]: (cur.wallet.gems[reqGem] ?? 1) - 1 },
  };
  const upgraded: EquipmentInstanceV41 = {
    ...item,
    baseId: nextBase.baseId,
    tier: nextBase.tier,
    maxSockets: nextBase.maxSockets,
    totalGoldInvested: item.totalGoldInvested + goldCost,
  };
  return { next: writeBackWorkshopItemV41(cur, location, upgraded, nextWallet) };
}

const CORRUPTION_IMPLICITS_BY_HOST: Readonly<Record<SocketHostContextV41, EquipmentStatPayloadV41>> = {
  W_weapon: Object.freeze({ localIasPct: 10, localCritChance: 0.015 }),
  S_caster: Object.freeze({ globalFcrPct: 10, manaRegenPerSec: 1.8 }),
  B_shield: Object.freeze({ localBlockBonus: 0.05, resistances: [0, 8, 8, 8, 8, 8] as const }),
  K_boot: Object.freeze({ moveSpeedPct: 10, localIasPct: 8 }),
  A_armor_jewelry: Object.freeze({ resistances: [0, 6, 6, 6, 6, 6] as const, flatMaxLife: 35 }),
};

export function applyCraftW09CorruptVaalV41(
  cur: V41SessionState,
  itemUid: string,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  const locRes = locateWorkshopItemV41(cur, itemUid, catalog);
  if (!locRes.found) return { errorCode: locRes.errorCode };
  const { item, base, location } = locRes.found;
  if (item.corrupted) return { errorCode: 'ITEM_CORRUPTED_LOCKED' };
  if (cur.wallet.worldstoneEmbers < 1 || cur.wallet.gold < 150) return { errorCode: 'INSUFFICIENT_WALLET' };

  const breakableIdx = item.affixes.findIndex((a) => Boolean(getAffixFamilyByIdV41(a.affixId)));
  const d = drawFloat01V4(cur.runtime.rng, 'lootAndForge');
  const roll = d.value;

  let nextAffixes = item.affixes;
  let corruptionPayload: EquipmentStatPayloadV41 | undefined;

  if (breakableIdx >= 0) {
    if (roll < 0.35) {
      const targetAff = item.affixes[breakableIdx];
      const fam = getAffixFamilyByIdV41(targetAff.affixId)!;
      const mult = targetAff.affixId === item.naturalT0AffixId ? 1.20 : 1.15;
      const refMax = targetAff.affixId === item.naturalT0AffixId ? fam.tierRanges[4][1] : fam.tierRanges[targetAff.tier - 1][1];
      const boostedScalar = quantizeAffixScalarV41(refMax * mult, fam);
      nextAffixes = item.affixes.map((a, idx) =>
        idx === breakableIdx ? { ...a, payload: fam.buildPayload(boostedScalar) } : a,
      );
    } else if (roll < 0.70) {
      corruptionPayload = CORRUPTION_IMPLICITS_BY_HOST[base.socketHostContext];
    }
  } else if (roll < 0.50) {
    // 0 breakable explicit affixes -> deterministic 50/50 redistribution (50% implicit / 50% lock)
    corruptionPayload = CORRUPTION_IMPLICITS_BY_HOST[base.socketHostContext];
  }

  const corruptedItem: EquipmentInstanceV41 = {
    ...item,
    corrupted: true,
    remainingFp: 0,
    affixes: nextAffixes,
    corruptionPayload,
    totalGoldInvested: item.totalGoldInvested + 150,
  };
  const nextWallet: EconomyWalletV41 = {
    ...cur.wallet,
    gold: cur.wallet.gold - 150,
    worldstoneEmbers: cur.wallet.worldstoneEmbers - 1,
  };
  return { next: writeBackWorkshopItemV41(cur, location, corruptedItem, nextWallet, d.streams) };
}

export function computeSalvageYieldV41(item: EquipmentInstanceV41): {
  readonly goldReturned: number;
  readonly dustReturned: number;
} {
  return {
    goldReturned: item.dropSalvageGold + Math.floor(0.25 * item.totalGoldInvested),
    dustReturned: item.dropSalvageDust + Math.floor(0.35 * item.totalDustInvested),
  };
}

export function applyCraftW10SalvageV41(
  cur: V41SessionState,
  itemUids: readonly string[],
  confirmDestroySocketed: boolean | undefined,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (itemUids.length === 0) return { errorCode: 'EMPTY_SALVAGE_LIST' };
  const uidSet = new Set<string>(itemUids);
  if (uidSet.size !== itemUids.length) return { errorCode: 'DUPLICATE_SALVAGE_UID' };

  for (const s of HERO_EQUIP_SLOTS_V41) {
    if (cur.equippedBySlot[s] && uidSet.has(cur.equippedBySlot[s]!.itemUid)) {
      return { errorCode: 'EQUIPPED_ITEM_CANNOT_SALVAGE' };
    }
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    if (cur.mercEquippedBySlot[ms] && uidSet.has(cur.mercEquippedBySlot[ms]!.itemUid)) {
      return { errorCode: 'EQUIPPED_ITEM_CANNOT_SALVAGE' };
    }
  }

  const selected = new Map<string, EquipmentInstanceV41>();
  for (const container of [cur.inventory, cur.stash ?? []]) {
    for (const item of container) {
      if (!uidSet.has(item.itemUid)) continue;
      if (selected.has(item.itemUid)) return { errorCode: 'DUPLICATE_SALVAGE_UID' };
      selected.set(item.itemUid, item);
    }
  }
  let totalGold = 0;
  let totalDust = 0;
  for (const uid of itemUids) {
    const it = selected.get(uid);
    if (!it) return { errorCode: 'ITEM_NOT_FOUND' };
    if (it.locked) return { errorCode: 'ITEM_LOCKED' };
    const hasSocketed = it.sockets.some((s) => s.kind !== 'empty');
    if (hasSocketed && !(itemUids.length === 1 && confirmDestroySocketed === true)) {
      return { errorCode: 'SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM' };
    }
    const y = computeSalvageYieldV41(it);
    totalGold += y.goldReturned;
    totalDust += y.dustReturned;
  }

  return {
    next: {
      ...cur,
      wallet: {
        ...cur.wallet,
        gold: cur.wallet.gold + totalGold,
        arcaneDust: cur.wallet.arcaneDust + totalDust,
      },
      inventory: cur.inventory.filter((x) => !uidSet.has(x.itemUid)),
      ...(cur.stash ? { stash: cur.stash.filter((x) => !uidSet.has(x.itemUid)) } : {}),
    },
  };
}

export function applyWorkshopCraftV41(
  cur: V41SessionState,
  craft: WorkshopCraftSpecV41,
  catalog: ItemCatalogLookupV41,
): { readonly next?: V41SessionState; readonly errorCode?: string } {
  if (craft.craftId === 'W01') return applyCraftW01FpAffixV41(cur, craft.itemUid, craft.affixId, catalog);
  if (craft.craftId === 'W02') return applyCraftW02RerollValuesV41(cur, craft.itemUid, craft.targetAffixId, catalog, getRunewordByIdV41);
  if (craft.craftId === 'W03') return applyCraftW03OrangeV41(cur, craft.itemUid, craft.gemColor, catalog);
  if (craft.craftId === 'W04') return applyCraftW04AddSocketsV41(cur, craft.itemUid, craft.mode, craft.targetSockets, catalog);
  if (craft.craftId === 'W05') return applyCraftW05SocketInsertV41(cur, craft.itemUid, craft.insert, catalog);
  if (craft.craftId === 'W06') return applyCraftW06CleanOrWipeV41(cur, craft.itemUid, catalog);
  if (craft.craftId === 'W07') return applyCraftW07MaterialUpgradeV41(cur, craft.material);
  if (craft.craftId === 'W08') return applyCraftW08UpgradeBaseTierV41(cur, craft.itemUid, craft.gemColor, catalog);
  if (craft.craftId === 'W09') return applyCraftW09CorruptVaalV41(cur, craft.itemUid, catalog);
  if (craft.craftId === 'W11') return applyCraftW11DirectForgeV46(cur, craft, catalog);
  return applyCraftW10SalvageV41(cur, craft.itemUids, craft.confirmDestroySocketed);
}
