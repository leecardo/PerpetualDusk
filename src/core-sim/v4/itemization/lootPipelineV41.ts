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
  WaveLootContextV42,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import type { AffixFamilyDefinitionV41 } from './affixesLocalAndCoreV41.js';
import { ALL_64_AFFIX_FAMILIES_V41, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { rollWeightedAffixTierV43 } from './equipmentNamingAndTierWeightsV43.js';
import { ALL_90_ITEM_BASES_V41, getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  type UnifiedEndgameCatalogEntryV41,
} from './catalogUniquesAndSetsV41.js';

export const UNIQUE_SOFT_PITY_CAP_V41 = 800 as const;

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

const PREFER_CATEGORY_GROUPS_V42: Readonly<Record<string, readonly string[]>> = Object.freeze({
  armor: ['body_armor'],
  shield: ['light_shield', 'round_shield', 'tower_shield'],
  boots: ['light_boot', 'iron_boot'],
  helm: ['heavy_helm', 'spirit_crown'],
  crossbow: ['heavy_crossbow', 'hand_crossbow'],
  throwing: ['javelin', 'throwing_knife', 'throwing_axe'],
  jewelry: ['ring', 'amulet'],
});

export function matchesPreferredCategoryV42(
  base: ItemBaseDefinitionV41 | undefined,
  preferCategories?: readonly string[],
): boolean {
  if (!base || !preferCategories || preferCategories.length === 0) return false;
  for (const pref of preferCategories) {
    if (pref === base.category) return true;
    if (pref === 'two_handed' && base.twoHanded) return true;
    if (pref === 'weapon' && (base.actionBaseKind === 'W' || base.actionBaseKind === 'S')) return true;
    if (PREFER_CATEGORY_GROUPS_V42[pref]?.includes(base.category)) return true;
  }
  return false;
}

export function selectEligibleBasesV41(difficulty: DifficultyTierV4, alvl: number): readonly ItemBaseDefinitionV41[] {
  const rank = DIFF_RANK[difficulty];
  const filtered = ALL_90_ITEM_BASES_V41.filter((b) => {
    if (b.reqLevel > alvl) return false;
    if (rank === 1) return b.tier !== 'elite';
    return true;
  });
  return filtered.length > 0 ? filtered : ALL_90_ITEM_BASES_V41.filter((b) => b.tier === 'normal' && b.reqLevel <= 1);
}

// Slot-normalized category weights: Hand 38% (16 Weapons 26% + 3 Shields 7.5% + 2 Offhands 4.5%), 5-Slot Armor 44%, 3-Slot Jewelry 18% (Ring 12% + Amulet 6%).
const BASE_CATEGORY_SLOT_WEIGHT_V43: Readonly<Record<string, number>> = Object.freeze({
  one_hand_sword: 1.625, one_hand_axe: 1.625, scepter: 1.625, claw: 1.625, dagger: 1.625,
  two_hand_sword: 1.625, two_hand_mace: 1.625, polearm: 1.625,
  bow: 1.625, heavy_crossbow: 1.625, hand_crossbow: 1.625,
  javelin: 1.625, throwing_knife: 1.625, throwing_axe: 1.625,
  wand: 1.625, staff: 1.625,
  light_shield: 2.5, round_shield: 2.5, tower_shield: 2.5,
  caster_focus: 2.25, quiver: 2.25,
  heavy_helm: 4.4, spirit_crown: 4.4,
  body_armor: 8.8, gloves: 8.8, belt: 8.8,
  light_boot: 4.4, iron_boot: 4.4,
  amulet: 6.0, ring: 12.0,
});

function pickLevelWeightedBase(
  bases: readonly ItemBaseDefinitionV41[],
  difficulty: DifficultyTierV4,
  alvl: number,
  sample01: number,
  bias?: WaveLootContextV42['specialtyBias'],
): ItemBaseDefinitionV41 {
  const rank = DIFF_RANK[difficulty];
  const socketMult = bias?.baseSocketedWeightMult && bias.baseSocketedWeightMult > 1 ? bias.baseSocketedWeightMult : 1;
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
    const slotW = BASE_CATEGORY_SLOT_WEIGHT_V43[b.category] ?? 1.0;
    let w = Math.max(0.05, tierW * proximityW * slotW);
    if (socketMult > 1 && b.maxSockets >= 2) w *= socketMult;
    if (matchesPreferredCategoryV42(b, bias?.preferCategories)) w *= 2.65;
    return w;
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

export function rollScopedAffixesV41(params: {
  readonly base: ItemBaseDefinitionV41;
  readonly alvl: number;
  readonly maxPrefixes: number;
  readonly maxSuffixes: number;
  readonly targetTotal: number;
  readonly seededAffixIds?: readonly string[];
  readonly isBossTierBias?: boolean;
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
    const tier = rollWeightedAffixTierV43(maxTier, params.pull(), Boolean(params.isBossTierBias));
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
  preferCategories?: readonly string[],
): UnifiedEndgameCatalogEntryV41 | undefined {
  if (pool.length === 0) return undefined;
  const entryW = (c: UnifiedEndgameCatalogEntryV41): number => {
    const bDef = getFormalBaseByIdV41(c.baseId);
    const grailW = discoveredSet.has(c.catalogId) ? 1 : (c.rarity === 'unique' ? 1.75 : 3);
    const isChaseUnique = c.rarity === 'unique' && (c.minDifficulty === 'torment' || c.minAreaLevel >= 72 || (bDef?.reqLevel ?? 1) >= 64);
    const tierRarityW = isChaseUnique ? 0.45 : 1.0;
    const baseW = grailW * tierRarityW;
    if (!preferCategories || preferCategories.length === 0) return baseW;
    return matchesPreferredCategoryV42(bDef, preferCategories) ? baseW * 2.65 : baseW;
  };
  let totalW = 0;
  for (const c of pool) totalW += entryW(c);
  let cur = sample01 * totalW;
  for (const c of pool) {
    cur -= entryW(c);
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

function rollOpenSocketCountV41(
  allowedSockets: number,
  rarity: ItemRarityV41,
  catalogEntry: UnifiedEndgameCatalogEntryV41 | undefined,
  pull: () => number,
  socketBiasMult?: number,
): number {
  if (rarity === 'unique' || rarity === 'set') {
    return Math.min(allowedSockets, catalogEntry?.initialSockets ?? 0);
  }
  const u = pull();
  if (rarity !== 'normal' || !socketBiasMult || socketBiasMult <= 1 || allowedSockets < 2) {
    return Math.floor(u * (allowedSockets + 1));
  }
  const weights: number[] = [];
  let totalW = 0;
  for (let s = 0; s <= allowedSockets; s++) {
    const w = s >= 2 ? socketBiasMult : 1;
    weights.push(w);
    totalW += w;
  }
  let cur = u * totalW;
  for (let s = 0; s <= allowedSockets; s++) {
    cur -= weights[s];
    if (cur <= 0) return s;
  }
  return allowedSockets;
}

export function instantiateEquipmentDropV41(params: {
  readonly difficulty: DifficultyTierV4;
  readonly alvl: number;
  readonly seq: number;
  readonly rarity: ItemRarityV41;
  readonly base: ItemBaseDefinitionV41;
  readonly catalogEntry?: UnifiedEndgameCatalogEntryV41;
  readonly pull: () => number;
  readonly socketBiasMult?: number;
  readonly isBossEncounter?: boolean;
}): EquipmentInstanceV41 {
  const { difficulty, alvl, seq, rarity, base, catalogEntry, pull, socketBiasMult, isBossEncounter } = params;
  const allowedSockets = computeAllowedMaxSocketsV41(base, rarity);
  const openSocketCount = rollOpenSocketCountV41(allowedSockets, rarity, catalogEntry, pull, socketBiasMult);
  const bossBias = Boolean(isBossEncounter);

  let rawAffixes: RolledAffixInstanceV41[] = [];
  if (rarity === 'unique' || rarity === 'set') {
    rawAffixes = rollScopedAffixesV41({
      base, alvl: Math.max(alvl, base.reqLevel), maxPrefixes: 3, maxSuffixes: 3,
      targetTotal: catalogEntry?.fixedAffixIds.length ?? 2, seededAffixIds: catalogEntry?.fixedAffixIds, pull,
    });
  } else if (rarity === 'monster_infrequent') {
    rawAffixes = rollScopedAffixesV41({
      base, alvl: Math.max(alvl, base.reqLevel), maxPrefixes: 2, maxSuffixes: 2,
      targetTotal: Math.max(2, catalogEntry?.fixedAffixIds.length ?? 2), seededAffixIds: catalogEntry?.fixedAffixIds,
      isBossTierBias: true, pull,
    });
  } else if (rarity === 'rare') {
    const fourAffixChance = difficulty === 'torment' ? 0.28 : difficulty === 'hell' ? 0.24 : difficulty === 'nightmare' ? 0.20 : 0.16;
    rawAffixes = rollScopedAffixesV41({
      base, alvl, maxPrefixes: 2, maxSuffixes: 2, targetTotal: pull() < fourAffixChance ? 4 : 3, isBossTierBias: bossBias, pull,
    });
  } else if (rarity === 'magic') {
    rawAffixes = rollScopedAffixesV41({
      base, alvl, maxPrefixes: 1, maxSuffixes: 1, targetTotal: 1 + Math.floor(pull() * 2), isBossTierBias: bossBias, pull,
    });
  }

  const t0Promoted = maybePromoteSingleTormentNaturalT0(difficulty, rarity, alvl, rawAffixes, pull);
  const [fpMin, fpMax] = catalogEntry?.miFpRange ?? [base.initialFpMin, base.initialFpMax];
  const fp = fpMin + Math.floor(pull() * (fpMax - fpMin + 1));
  const dropSalvageGold = Math.max(10, Math.round(base.vendorBuyGold * 0.18) + t0Promoted.affixes.length * 6);
  const dropSalvageDust =
    rarity === 'normal' ? 0 : Math.max(1, t0Promoted.affixes.length + (rarity === 'unique' || rarity === 'set' ? 3 : 0));

  return Object.freeze({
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
}

function resolveNonCatalogRarityV41(
  alvl: number,
  qSample: number,
  bias?: WaveLootContextV42['specialtyBias'],
): ItemRarityV41 {
  let rareCutoff = alvl < 8 ? 0.14 : 0.22;
  let magicCutoff = alvl < 8 ? 0.58 : 0.68;
  if (bias?.suppressMagicRareToBase) {
    rareCutoff *= 0.35;
    magicCutoff = rareCutoff + (magicCutoff - rareCutoff) * 0.35;
  } else if (bias?.baseSocketedWeightMult && bias.baseSocketedWeightMult > 1) {
    const rareW = rareCutoff;
    const magicW = magicCutoff - rareCutoff;
    const normalW = (1 - magicCutoff) * bias.baseSocketedWeightMult;
    const totalW = rareW + magicW + normalW;
    rareCutoff = rareW / totalW;
    magicCutoff = (rareW + magicW) / totalW;
  }
  return qSample < rareCutoff ? 'rare' : qSample < magicCutoff ? 'magic' : 'normal';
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
  readonly lootContextV42?: WaveLootContextV42;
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
  const alvl = Math.max(1, Math.min(99, Math.floor(params.areaLevel)));
  const seq = Math.max(1, Math.floor(params.nextItemSequence));
  const rank = DIFF_RANK[params.difficulty];
  const isBoss = params.isBossEncounter === true;
  const bias = params.lootContextV42?.specialtyBias;
  const earlyScale = alvl < 9 ? 0 : rank === 1 ? (alvl < 16 ? 0.35 : alvl < 26 ? 0.65 : 0.9) : 1.0;
  const rawUMult = bias?.uniqueSetMult && bias.uniqueSetMult > 0 ? bias.uniqueSetMult : 1;
  const srcKind = params.lootContextV42?.sourceKind;
  const isWpTrash = srcKind === 'waypoint' && !isBoss;
  const expBossScale = isBoss && srcKind === 'expedition' ? 0.36 : 1.0;
  const effUniqueZoneMult = isWpTrash && rawUMult > 1 ? 1 + (rawUMult - 1) * 0.15 : rawUMult;
  const effSetZoneMult = isWpTrash && rawUMult > 1 ? 1 + (rawUMult - 1) * 0.18 : rawUMult;
  const uBossZoneMult = Math.min(3.2, (isBoss ? 1.85 : 1.0) * effUniqueZoneMult) * expBossScale;
  const sBossZoneMult = Math.min(3.2, (isBoss ? 1.70 : 1.0) * effSetZoneMult) * expBossScale;
  const rawUniqueChance = (rank === 4 ? 0.0055 : rank === 3 ? 0.0038 : rank === 2 ? 0.0025 : 0.0016) * earlyScale * uBossZoneMult;
  const rawSetOrMiSpan = (rank === 4 ? 0.0055 : rank === 3 ? 0.0042 : rank === 2 ? 0.0028 : 0.0015) * earlyScale * sBossZoneMult;
  const capScale = rawUniqueChance + rawSetOrMiSpan > 0.85 ? 0.85 / (rawUniqueChance + rawSetOrMiSpan) : 1;
  const baseUniqueChance = rawUniqueChance * capScale;
  const setOrMiSpan = rawSetOrMiSpan * capScale;
  const maxBaseReq = Math.max(1, alvl + 2);
  const eligibleUniques = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter(
    (c) => c.rarity === 'unique' && isCatalogEntryEligibleAtAreaLevel(c, rank, alvl, maxBaseReq),
  );
  const eligibleSetsOrMis = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter(
    (c) => c.rarity !== 'unique' && (isBoss || c.rarity !== 'monster_infrequent') && isCatalogEntryEligibleAtAreaLevel(c, rank, alvl, maxBaseReq),
  );
  const pityTriggered = eligibleUniques.length > 0 && params.lootProgress.normalUniqueMissCount + 1 >= UNIQUE_SOFT_PITY_CAP_V41;
  const mf = Math.max(0, Math.min(500, params.magicFind ?? 0));
  const sample = pull();
  const qSample = sample / (1 + (1 - sample) * mf / (200 + mf));
  const sSample = sample / (1 + (1 - sample) * (mf * 0.85) / (210 + mf));
  const uSample = sample / (1 + (1 - sample) * (mf * 0.90) / (190 + mf));
  const hitUnique = eligibleUniques.length > 0 && (pityTriggered || uSample < baseUniqueChance);
  const hitSetOrMi = !hitUnique && eligibleSetsOrMis.length > 0 && sSample < baseUniqueChance + setOrMiSpan;
  const discoveredSet = new Set(params.grail.discoveredCatalogIds);

  let rarity: ItemRarityV41;
  let base: ItemBaseDefinitionV41;
  let catalogEntry: UnifiedEndgameCatalogEntryV41 | undefined;

  if (hitUnique) {
    catalogEntry = pickGrailWeightedCatalogEntry(eligibleUniques, discoveredSet, pull(), bias?.preferCategories)!;
    rarity = 'unique';
    base = getFormalBaseByIdV41(catalogEntry.baseId)!;
  } else if (hitSetOrMi) {
    catalogEntry = pickGrailWeightedCatalogEntry(eligibleSetsOrMis, discoveredSet, pull(), bias?.preferCategories)!;
    rarity = catalogEntry.rarity;
    base = getFormalBaseByIdV41(catalogEntry.baseId)!;
  } else {
    const bases = selectEligibleBasesV41(params.difficulty, alvl);
    base = pickLevelWeightedBase(bases, params.difficulty, alvl, pull(), bias);
    rarity = resolveNonCatalogRarityV41(alvl, qSample, bias);
  }

  const item = instantiateEquipmentDropV41({
    difficulty: params.difficulty, alvl, seq, rarity, base, catalogEntry, pull,
    socketBiasMult: bias?.baseSocketedWeightMult, isBossEncounter: isBoss,
  });

  const prevMiMiss = params.lootProgress.miMissCounts;
  const nextMiMiss =
    rarity === 'monster_infrequent' && catalogEntry && prevMiMiss && (prevMiMiss[catalogEntry.catalogId] ?? 0) > 0
      ? { ...prevMiMiss, [catalogEntry.catalogId]: 0 }
      : prevMiMiss;

  const nextLootProgress: LootPityProgressV41 = {
    normalUniqueMissCount:
      rarity === 'unique'
        ? 0
        : eligibleUniques.length > 0
          ? params.lootProgress.normalUniqueMissCount + 1
          : params.lootProgress.normalUniqueMissCount,
    highRuneMissCount: params.lootProgress.highRuneMissCount,
    ...(nextMiMiss ? { miMissCounts: nextMiMiss } : {}),
    ...(params.lootProgress.collectedSunderElements ? { collectedSunderElements: params.lootProgress.collectedSunderElements } : {}),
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
