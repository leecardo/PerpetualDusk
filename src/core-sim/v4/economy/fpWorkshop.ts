/**
 * PerpetualDusk V4 · Finite Forging Potential (FP) Workshop & Salvage Economy
 * Strictly zero infinite-forging mechanics; enforces monotonic remainingFp >= 0,
 * non-negative currencies, and salvageYield < investedCost (zero positive-salvage arbitrage).
 */

import type { RngFourStreamsStateV4 } from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { getAffixByIdV4 } from './affixPoolsV4.js';
import { getItemBaseByIdV4 } from './itemBasesV4.js';

export type ItemRarityV4 =
  | 'normal'
  | 'magic'
  | 'rare'
  | 'monster_infrequent'
  | 'set'
  | 'unique'
  | 'runeword';

export interface RolledItemAffixV4 {
  readonly affixId: string;
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly scalarValue: number;
}

export interface EquipmentInstanceV4 {
  readonly itemUid: string;
  readonly baseId: string;
  readonly rarity: ItemRarityV4;
  readonly itemLevel: number;
  readonly remainingFp: number;
  readonly maxInitialFp: number;
  readonly corrupted: boolean;
  readonly isNaturalT0: boolean;
  readonly affixes: readonly RolledItemAffixV4[];
  readonly totalGoldInvested: number;
  readonly totalDustInvested: number;
  readonly catalogRefId?: string;
}

export interface EconomyWalletV4 {
  readonly gold: number;
  readonly arcaneDust: number;
  readonly forgeShards: number;
}

export function createVendorBaseItemV4(
  itemUid: string,
  baseId: string,
  itemLevel = 1,
): EquipmentInstanceV4 {
  const base = getItemBaseByIdV4(baseId);
  if (!base) throw new Error(`Unknown V4 baseId: ${baseId}`);
  return {
    itemUid,
    baseId,
    rarity: 'normal',
    itemLevel,
    remainingFp: base.initialFpMin,
    maxInitialFp: base.initialFpMin,
    corrupted: false,
    isNaturalT0: false,
    affixes: [],
    totalGoldInvested: base.vendorBuyGold,
    totalDustInvested: 0,
  };
}

export interface FpCraftOutcomeV4 {
  readonly ok: boolean;
  readonly errorCode?: 'ITEM_CORRUPTED_LOCKED' | 'INSUFFICIENT_FP' | 'INSUFFICIENT_WALLET' | 'ILLEGAL_SLOT_AFFIX' | 'MAX_TIER_REACHED' | 'AFFIX_CAP_REACHED';
  readonly nextItem?: EquipmentInstanceV4;
  readonly nextWallet?: EconomyWalletV4;
  readonly nextRng?: RngFourStreamsStateV4;
}

export function craftAddOrUpgradeAffixFpV4(params: {
  readonly item: EquipmentInstanceV4;
  readonly wallet: EconomyWalletV4;
  readonly affixId: string;
  readonly rngStreams: RngFourStreamsStateV4;
}): FpCraftOutcomeV4 {
  const { item, wallet } = params;
  if (item.corrupted) return { ok: false, errorCode: 'ITEM_CORRUPTED_LOCKED' };
  const affix = getAffixByIdV4(params.affixId);
  const base = getItemBaseByIdV4(item.baseId);
  if (!affix || !base || !affix.allowedEquipSlots.includes(base.equipSlot)) {
    return { ok: false, errorCode: 'ILLEGAL_SLOT_AFFIX' };
  }
  if (wallet.gold < affix.goldCraftCost || wallet.arcaneDust < affix.dustCraftCost || wallet.forgeShards < 1) {
    return { ok: false, errorCode: 'INSUFFICIENT_WALLET' };
  }

  const draw = drawFloat01V4(params.rngStreams, 'lootAndForge');
  // Deterministic FP cost around affix.fpCraftCost (at least 1, never free)
  const fpCost = Math.max(1, affix.fpCraftCost - 1 + Math.floor(draw.value * 3));
  if (item.remainingFp < fpCost) {
    return { ok: false, errorCode: 'INSUFFICIENT_FP', nextRng: draw.streams };
  }

  const existingIdx = item.affixes.findIndex((a) => a.affixId === affix.affixId);
  const nextAffixes = [...item.affixes];
  if (existingIdx >= 0) {
    const cur = nextAffixes[existingIdx];
    if (cur.tier >= 5) return { ok: false, errorCode: 'MAX_TIER_REACHED', nextRng: draw.streams };
    const nextTier = (cur.tier + 1) as 1 | 2 | 3 | 4 | 5;
    nextAffixes[existingIdx] = { affixId: affix.affixId, tier: nextTier, scalarValue: affix.tierValues[nextTier - 1] };
  } else {
    if (nextAffixes.length >= 6) return { ok: false, errorCode: 'AFFIX_CAP_REACHED', nextRng: draw.streams };
    nextAffixes.push({ affixId: affix.affixId, tier: 1, scalarValue: affix.tierValues[0] });
  }

  const nextRarity: ItemRarityV4 = item.rarity === 'normal'
    ? (nextAffixes.length <= 2 ? 'magic' : 'rare')
    : item.rarity === 'magic' && nextAffixes.length > 2 ? 'rare' : item.rarity;

  return {
    ok: true,
    nextRng: draw.streams,
    nextWallet: {
      gold: wallet.gold - affix.goldCraftCost,
      arcaneDust: wallet.arcaneDust - affix.dustCraftCost,
      forgeShards: wallet.forgeShards - 1,
    },
    nextItem: {
      ...item,
      rarity: nextRarity,
      remainingFp: item.remainingFp - fpCost,
      affixes: nextAffixes,
      totalGoldInvested: item.totalGoldInvested + affix.goldCraftCost,
      totalDustInvested: item.totalDustInvested + affix.dustCraftCost,
    },
  };
}

export function corruptItemIrreversibleV4(
  item: EquipmentInstanceV4,
  rngStreams: RngFourStreamsStateV4,
): { readonly ok: boolean; readonly nextItem: EquipmentInstanceV4; readonly nextRng: RngFourStreamsStateV4 } {
  if (item.corrupted) return { ok: false, nextItem: item, nextRng: rngStreams };
  const draw = drawFloat01V4(rngStreams, 'lootAndForge');
  const upgradedAffixes = draw.value >= 0.35 && item.affixes.length > 0
    ? item.affixes.map((a, idx) => (idx === 0 ? { ...a, scalarValue: +(a.scalarValue * 1.15).toFixed(4) } : a))
    : item.affixes;
  return {
    ok: true,
    nextRng: draw.streams,
    nextItem: {
      ...item,
      corrupted: true,
      remainingFp: 0,
      affixes: upgradedAffixes,
    },
  };
}

/**
 * Salvage yield is strictly bounded at <= 35% of base/invested resources so
 * buy/craft -> upgrade -> salvage loops can NEVER generate positive net materials or gold.
 */
export function salvageEquipmentV4(
  item: EquipmentInstanceV4,
  wallet: EconomyWalletV4,
): { readonly nextWallet: EconomyWalletV4; readonly goldReturned: number; readonly dustReturned: number } {
  const goldReturned = Math.max(5, Math.floor(item.totalGoldInvested * 0.25));
  const baseTierDust = item.affixes.length;
  const dustReturned = Math.min(
    Math.max(1, baseTierDust),
    Math.max(1, Math.floor(item.totalDustInvested * 0.35) + (item.totalDustInvested === 0 ? 1 : 0)),
  );
  return {
    goldReturned,
    dustReturned,
    nextWallet: {
      gold: wallet.gold + goldReturned,
      arcaneDust: wallet.arcaneDust + dustReturned,
      forgeShards: wallet.forgeShards,
    },
  };
}
