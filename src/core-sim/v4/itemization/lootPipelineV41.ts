/**
 * PerpetualDusk V4.1 · Four-Difficulty Loot Pipeline, Natural Sockets, Salvage Ledger & Soft Pity
 * Draws from full 144-item Endgame Catalog (72 Uniques + 54 Set Pieces + 18 MIs);
 * strictly isolated to lootAndForge RNG stream; zero whole-runeword drops; Torment single-affix ★T0.
 */

import type {
  DifficultyTierV4,
  EquipmentInstanceV41,
  GrailDomainLedgerV41,
  ItemBaseDefinitionV41,
  ItemRarityV41,
  LootPityProgressV41,
  RngFourStreamsStateV4,
  RolledAffixInstanceV41,
  SocketSlotStateV41,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import type { AffixFamilyDefinitionV41 } from './affixesLocalAndCoreV41.js';
import { ALL_64_AFFIX_FAMILIES_V41, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { ALL_90_ITEM_BASES_V41, getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  type UnifiedEndgameCatalogEntryV41,
} from './catalogUniquesAndSetsV41.js';

export const UNIQUE_SOFT_PITY_CAP_V41 = 200 as const;

export type M1SeedCatalogEntryV41 = UnifiedEndgameCatalogEntryV41;
export const V41_M1_CATALOG_ITEMS: readonly UnifiedEndgameCatalogEntryV41[] = ALL_144_ENDGAME_CATALOG_ITEMS_V41;

const DIFF_RANK: Readonly<Record<DifficultyTierV4, number>> = {
  normal: 1, nightmare: 2, hell: 3, torment: 4,
};

export function computeAllowedMaxSocketsV41(base: ItemBaseDefinitionV41, rarity: ItemRarityV41): number {
  if (rarity === 'normal' || rarity === 'runeword') return base.maxSockets;
  if (rarity === 'unique' || rarity === 'set') return Math.min(2, base.maxSockets);
  return Math.min(3, base.maxSockets);
}

export function quantizeAffixScalarV41(rawVal: number, family: AffixFamilyDefinitionV41): number {
  if (family.precisionDecimals === 0) return Math.round(rawVal);
  const factor = family.precisionDecimals === 2 ? 100 : 10000;
  return Math.round(rawVal * factor) / factor;
}

function highestEligibleAffixTier(family: AffixFamilyDefinitionV41, alvl: number): 1 | 2 | 3 | 4 | 5 | 0 {
  for (let t = 5; t >= 1; t--) {
    if (family.tierReqLevels[t - 1] <= alvl) return t as 1 | 2 | 3 | 4 | 5;
  }
  return 0;
}

function makeEmptySockets(count: number): readonly SocketSlotStateV41[] {
  return Array.from({ length: Math.max(0, count) }, () => ({ kind: 'empty' as const }));
}

function selectEligibleBases(difficulty: DifficultyTierV4, alvl: number): readonly ItemBaseDefinitionV41[] {
  const rank = DIFF_RANK[difficulty];
  const filtered = ALL_90_ITEM_BASES_V41.filter((b) => {
    if (b.reqLevel > alvl) return false;
    if (rank === 1) return b.tier !== 'elite';
    return true;
  });
  return filtered.length > 0 ? filtered : ALL_90_ITEM_BASES_V41.filter((b) => b.tier === 'normal' && b.reqLevel <= 1);
}

function pickLevelWeightedBase(
  bases: readonly ItemBaseDefinitionV41[],
  difficulty: DifficultyTierV4,
  alvl: number,
  sample01: number,
): ItemBaseDefinitionV41 {
  const rank = DIFF_RANK[difficulty];
  const weights = bases.map((b) => {
    let tierW = 1.0;
    if (rank >= 3) {
      tierW = b.tier === 'elite' ? 10.5 : b.tier === 'exceptional' ? 2.4 : 0.35;
    } else if (rank === 2) {
      tierW = b.tier === 'elite' ? 3.5 : b.tier === 'exceptional' ? 7 : 0.9;
    } else if (b.tier === 'exceptional') {
      tierW = 0.45;
    }
    const gap = Math.max(0, alvl - b.reqLevel);
    const proximityW = 1 / (1 + gap * 0.065);
    return Math.max(0.05, tierW * proximityW);
  });
  const totalW = weights.reduce((a, w) => a + w, 0);
  let cursor = sample01 * totalW;
  for (let i = 0; i < bases.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) return bases[i];
  }
  return bases[bases.length - 1];
}

function pickWeightedAffix(
  pool: readonly AffixFamilyDefinitionV41[],
  sample01: number,
): AffixFamilyDefinitionV41 | null {
  const totalWeight = pool.reduce((sum, a) => sum + a.spawnWeight, 0);
  if (totalWeight <= 0) return null;
  let cursor = sample01 * totalWeight;
  for (const a of pool) {
    cursor -= a.spawnWeight;
    if (cursor <= 0) return a;
  }
  return pool[pool.length - 1] ?? null;
}

function rollScopedAffixes(params: {
  readonly base: ItemBaseDefinitionV41;
  readonly alvl: number;
  readonly maxPrefixes: number;
  readonly maxSuffixes: number;
  readonly targetTotal: number;
  readonly seededAffixIds?: readonly string[];
  readonly pull: () => number;
}): RolledAffixInstanceV41[] {
  const usedMutex = new Set<string>();
  const usedIds = new Set<string>();
  const out: RolledAffixInstanceV41[] = [];
  let prefCount = 0;
  let suffCount = 0;

  for (const sid of params.seededAffixIds ?? []) {
    const fam = getAffixFamilyByIdV41(sid);
    if (!fam || !fam.allowedCategories.includes(params.base.category)) continue;
    const maxT = highestEligibleAffixTier(fam, Math.max(params.alvl, fam.tierReqLevels[0]));
    const tier = (maxT > 0 ? maxT : 1) as 1 | 2 | 3 | 4 | 5;
    const [lo, hi] = fam.tierRanges[tier - 1];
    const scalar = quantizeAffixScalarV41(lo + params.pull() * (hi - lo), fam);
    usedMutex.add(fam.mutexGroup);
    usedIds.add(fam.affixId);
    if (fam.slotType === 'prefix') prefCount++; else suffCount++;
    out.push({ affixId: fam.affixId, scope: fam.scope, tier, reqLevel: fam.tierReqLevels[tier - 1], payload: fam.buildPayload(scalar) });
  }

  while (out.length < params.targetTotal) {
    const candidates = ALL_64_AFFIX_FAMILIES_V41.filter((a) => {
      if (!a.allowedCategories.includes(params.base.category)) return false;
      if (usedIds.has(a.affixId) || usedMutex.has(a.mutexGroup)) return false;
      if (highestEligibleAffixTier(a, params.alvl) === 0) return false;
      if (a.slotType === 'prefix' && prefCount >= params.maxPrefixes) return false;
      if (a.slotType === 'suffix' && suffCount >= params.maxSuffixes) return false;
      return true;
    });
    const chosen = pickWeightedAffix(candidates, params.pull());
    if (!chosen) break;
    const maxTier = highestEligibleAffixTier(chosen, params.alvl) as 1 | 2 | 3 | 4 | 5;
    const tier = Math.max(1, Math.min(maxTier, 1 + Math.floor(Math.pow(params.pull(), 0.32) * maxTier))) as 1 | 2 | 3 | 4 | 5;
    const [lo, hi] = chosen.tierRanges[tier - 1];
    const scalar = quantizeAffixScalarV41(lo + params.pull() * (hi - lo), chosen);
    usedMutex.add(chosen.mutexGroup);
    usedIds.add(chosen.affixId);
    if (chosen.slotType === 'prefix') prefCount++; else suffCount++;
    out.push({
      affixId: chosen.affixId, scope: chosen.scope, tier,
      reqLevel: chosen.tierReqLevels[tier - 1], payload: chosen.buildPayload(scalar),
    });
  }
  return out;
}

function maybePromoteSingleTormentNaturalT0(
  difficulty: DifficultyTierV4,
  rarity: ItemRarityV41,
  alvl: number,
  affixes: readonly RolledAffixInstanceV41[],
  pull: () => number,
): {
  readonly isNaturalT0: boolean;
  readonly naturalT0AffixId: string | null;
  readonly affixes: readonly RolledAffixInstanceV41[];
} {
  if (difficulty !== 'torment' || (rarity !== 'rare' && rarity !== 'magic' && rarity !== 'monster_infrequent')) {
    return { isNaturalT0: false, naturalT0AffixId: null, affixes };
  }
  if (pull() >= 0.12) return { isNaturalT0: false, naturalT0AffixId: null, affixes };

  const eligibleIndices: number[] = [];
  affixes.forEach((inst, idx) => {
    const fam = getAffixFamilyByIdV41(inst.affixId);
    if (fam?.isCoreNaturalT0Eligible && alvl >= fam.tierReqLevels[4]) eligibleIndices.push(idx);
  });
  if (eligibleIndices.length === 0) return { isNaturalT0: false, naturalT0AffixId: null, affixes };

  const chosenIdx = eligibleIndices[Math.floor(pull() * eligibleIndices.length)];
  const target = affixes[chosenIdx];
  const fam = getAffixFamilyByIdV41(target.affixId)!;
  const t5Max = fam.tierRanges[4][1];
  const t0Scalar = quantizeAffixScalarV41(t5Max * 1.2, fam);
  const nextAffixes = affixes.map((inst, idx) =>
    idx === chosenIdx
      ? { ...inst, tier: 5 as const, reqLevel: fam.tierReqLevels[4], payload: fam.buildPayload(t0Scalar) }
      : inst,
  );
  return { isNaturalT0: true, naturalT0AffixId: target.affixId, affixes: nextAffixes };
}

export function updateGrailForDropV41(
  grail: GrailDomainLedgerV41,
  item: EquipmentInstanceV41,
): GrailDomainLedgerV41 {
  const hasNewCat = Boolean(item.catalogRefId && !grail.discoveredCatalogIds.includes(item.catalogRefId));
  const nextIds = hasNewCat ? [...grail.discoveredCatalogIds, item.catalogRefId!] : grail.discoveredCatalogIds;
  return {
    domain: grail.domain,
    discoveredCatalogIds: nextIds,
    discoveredNaturalT0Count: grail.discoveredNaturalT0Count + (item.isNaturalT0 ? 1 : 0),
  };
}

function pickGrailWeightedCatalogEntry(
  pool: readonly UnifiedEndgameCatalogEntryV41[],
  discoveredSet: ReadonlySet<string>,
  sample01: number,
): UnifiedEndgameCatalogEntryV41 | undefined {
  if (pool.length === 0) return undefined;
  let totalW = 0;
  for (const c of pool) totalW += discoveredSet.has(c.catalogId) ? 1 : 3;
  let cur = sample01 * totalW;
  for (const c of pool) {
    cur -= discoveredSet.has(c.catalogId) ? 1 : 3;
    if (cur <= 0) return c;
  }
  return pool[pool.length - 1];
}

function isCatalogEntryEligibleAtAreaLevel(
  entry: UnifiedEndgameCatalogEntryV41,
  rank: number,
  alvl: number,
  maxBaseReq: number,
): boolean {
  if (DIFF_RANK[entry.minDifficulty] > rank) return false;
  if (entry.minAreaLevel > alvl) return false;
  if ((getFormalBaseByIdV41(entry.baseId)?.reqLevel ?? 1) > maxBaseReq) return false;
  for (const fid of entry.fixedAffixIds) {
    if ((getAffixFamilyByIdV41(fid)?.tierReqLevels[0] ?? 1) > maxBaseReq + 2) return false;
  }
  return true;
}

export function rollExpeditionLootV41(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly nextItemSequence: number;
  readonly lootProgress: LootPityProgressV41;
  readonly grail: GrailDomainLedgerV41;
  readonly magicFind?: number;
  readonly isBossEncounter?: boolean;
}): {
  readonly item: EquipmentInstanceV41;
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextItemSequence: number;
  readonly nextLootProgress: LootPityProgressV41;
  readonly nextGrail: GrailDomainLedgerV41;
} {
  let rng = params.rngStreams;
  const pull = (): number => {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };
  const alvl = Math.max(1, Math.min(96, Math.floor(params.areaLevel)));
  const seq = Math.max(1, Math.floor(params.nextItemSequence));
  const rank = DIFF_RANK[params.difficulty];
  const isBoss = params.isBossEncounter === true;
  const bossBoost = isBoss ? 2.2 : 1.0;
  const earlyScale = alvl < 9 ? 0 : rank === 1 ? (alvl < 16 ? 0.35 : alvl < 26 ? 0.65 : 1.0) : 1.0;
  const baseUniqueChance = (rank === 4 ? 0.024 : rank === 3 ? 0.016 : rank === 2 ? 0.010 : 0.0045) * earlyScale * bossBoost;
  const setOrMiSpan = (rank >= 3 ? 0.016 : rank === 2 ? 0.010 : 0.005) * earlyScale * bossBoost;
  const maxBaseReq = Math.max(1, alvl + 2);

  const eligibleUniques = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter(
    (c) => c.rarity === 'unique' && isCatalogEntryEligibleAtAreaLevel(c, rank, alvl, maxBaseReq),
  );
  const eligibleSetsOrMis = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter(
    (c) =>
      c.rarity !== 'unique' &&
      (isBoss || c.rarity !== 'monster_infrequent') &&
      isCatalogEntryEligibleAtAreaLevel(c, rank, alvl, maxBaseReq),
  );

  const pityTriggered = eligibleUniques.length > 0 && params.lootProgress.normalUniqueMissCount + 1 >= UNIQUE_SOFT_PITY_CAP_V41;
  // Scale quality odds, not drop count. Zero MF preserves the original draw and RNG stream.
  const mf = Math.max(0, Math.min(500, params.magicFind ?? 0));
  const sample = pull();
  const qSample = sample / (1 + (1 - sample) * mf / (200 + mf));
  const hitUnique = eligibleUniques.length > 0 && (pityTriggered || qSample < baseUniqueChance);
  const hitSetOrMi = !hitUnique && eligibleSetsOrMis.length > 0 && qSample < baseUniqueChance + setOrMiSpan;
  const discoveredSet = new Set(params.grail.discoveredCatalogIds);

  let rarity: ItemRarityV41;
  let base: ItemBaseDefinitionV41;
  let catalogEntry: UnifiedEndgameCatalogEntryV41 | undefined;

  if (hitUnique) {
    catalogEntry = pickGrailWeightedCatalogEntry(eligibleUniques, discoveredSet, pull())!;
    rarity = 'unique';
    base = getFormalBaseByIdV41(catalogEntry.baseId)!;
  } else if (hitSetOrMi) {
    catalogEntry = pickGrailWeightedCatalogEntry(eligibleSetsOrMis, discoveredSet, pull())!;
    rarity = catalogEntry.rarity;
    base = getFormalBaseByIdV41(catalogEntry.baseId)!;
  } else {
    const bases = selectEligibleBases(params.difficulty, alvl);
    base = pickLevelWeightedBase(bases, params.difficulty, alvl, pull());
    const rareCutoff = alvl < 8 ? 0.18 : 0.32;
    const magicCutoff = alvl < 8 ? 0.64 : 0.72;
    rarity = qSample < rareCutoff ? 'rare' : qSample < magicCutoff ? 'magic' : 'normal';
  }

  const allowedSockets = computeAllowedMaxSocketsV41(base, rarity);
  const openSocketCount =
    rarity === 'unique' || rarity === 'set'
      ? Math.min(allowedSockets, catalogEntry?.initialSockets ?? 0)
      : Math.floor(pull() * (allowedSockets + 1));

  let rawAffixes: RolledAffixInstanceV41[] = [];
  if (rarity === 'unique' || rarity === 'set') {
    rawAffixes = rollScopedAffixes({
      base, alvl: Math.max(alvl, base.reqLevel), maxPrefixes: 3, maxSuffixes: 3,
      targetTotal: catalogEntry?.fixedAffixIds.length ?? 2, seededAffixIds: catalogEntry?.fixedAffixIds, pull,
    });
  } else if (rarity === 'monster_infrequent') {
    rawAffixes = rollScopedAffixes({
      base, alvl: Math.max(alvl, base.reqLevel), maxPrefixes: 2, maxSuffixes: 2,
      targetTotal: Math.max(2, catalogEntry?.fixedAffixIds.length ?? 2), seededAffixIds: catalogEntry?.fixedAffixIds, pull,
    });
  } else if (rarity === 'rare') {
    rawAffixes = rollScopedAffixes({
      base, alvl, maxPrefixes: 2, maxSuffixes: 2, targetTotal: 3 + Math.floor(pull() * 2), pull,
    });
  } else if (rarity === 'magic') {
    rawAffixes = rollScopedAffixes({
      base, alvl, maxPrefixes: 1, maxSuffixes: 1, targetTotal: 1 + Math.floor(pull() * 2), pull,
    });
  }

  const t0Promoted = maybePromoteSingleTormentNaturalT0(params.difficulty, rarity, alvl, rawAffixes, pull);
  const [fpMin, fpMax] = catalogEntry?.miFpRange ?? [base.initialFpMin, base.initialFpMax];
  const fp = fpMin + Math.floor(pull() * (fpMax - fpMin + 1));
  const dropSalvageGold = Math.max(10, Math.round(base.vendorBuyGold * 0.18) + t0Promoted.affixes.length * 6);
  const dropSalvageDust =
    rarity === 'normal' ? 0 : Math.max(1, t0Promoted.affixes.length + (rarity === 'unique' || rarity === 'set' ? 3 : 0));

  const item: EquipmentInstanceV41 = Object.freeze({
    itemUid: `v41_drop_${seq}`,
    baseId: base.baseId,
    tier: base.tier,
    rarity,
    itemLevel: alvl,
    maxSockets: base.maxSockets,
    sockets: makeEmptySockets(openSocketCount),
    activeRunewordId: null,
    remainingFp: fp,
    maxInitialFp: fp,
    corrupted: false,
    isNaturalT0: t0Promoted.isNaturalT0,
    naturalT0AffixId: t0Promoted.naturalT0AffixId,
    locked: false,
    affixes: t0Promoted.affixes,
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold,
    dropSalvageDust,
    catalogRefId: catalogEntry?.catalogId,
    setId: catalogEntry?.setId,
    setPieceId: catalogEntry?.setPieceId,
  });

  const nextLootProgress: LootPityProgressV41 = {
    normalUniqueMissCount:
      rarity === 'unique'
        ? 0
        : eligibleUniques.length > 0
          ? params.lootProgress.normalUniqueMissCount + 1
          : params.lootProgress.normalUniqueMissCount,
    highRuneMissCount: params.lootProgress.highRuneMissCount,
  };

  return {
    item,
    nextRng: rng,
    nextItemSequence: seq,
    nextLootProgress,
    nextGrail: updateGrailForDropV41(params.grail, item),
  };
}

export function createVendorBaseItemV41(params: {
  readonly itemUid: string;
  readonly baseId: string;
  readonly itemLevel: number;
  readonly guaranteedOpenSockets?: number;
}): EquipmentInstanceV41 {
  const base = getFormalBaseByIdV41(params.baseId);
  if (!base) throw new Error(`UNKNOWN_FORMAL_BASE_V41: ${params.baseId}`);
  const openCount = Math.max(0, Math.min(base.maxSockets, Math.floor(params.guaranteedOpenSockets ?? 0)));
  return Object.freeze({
    itemUid: params.itemUid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: 'normal',
    itemLevel: Math.max(base.reqLevel, Math.floor(params.itemLevel)),
    maxSockets: base.maxSockets,
    sockets: makeEmptySockets(openCount),
    activeRunewordId: null,
    remainingFp: base.initialFpMin,
    maxInitialFp: base.initialFpMin,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: base.vendorBuyGold,
    totalDustInvested: 0,
    dropSalvageGold: 0,
    dropSalvageDust: 0,
  });
}
