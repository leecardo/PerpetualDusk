/**
 * PerpetualDusk V4.1 · Four-Difficulty Loot Pipeline, Natural Sockets, Salvage Ledger & Soft Pity
 * Draws from full 144-item Endgame Catalog (72 Uniques + 54 Set Pieces + 18 MIs);
 * strictly isolated to lootAndForge RNG stream; zero whole-runeword drops; Torment single-affix ★T0.
 */

import type {
  ClassIdV4,
  DifficultyTierV4,
  EquipmentInstanceV41,
  GrailDomainLedgerV41,
  ItemBaseDefinitionV41,
  ItemRarityV41,
  LootPityProgressV41,
  RngFourStreamsStateV4,
  RolledAffixInstanceV41,
  WaveLootContextV42,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { WEAPON_RULE_BY_MASTERY } from './masteryEquipmentV4.js';
import type { AffixFamilyDefinitionV41 } from './affixesLocalAndCoreV41.js';
import { ALL_64_AFFIX_FAMILIES_V41, areAffixFamiliesMutexConflictingV46, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { rollWeightedAffixTierV43 } from './equipmentNamingAndTierWeightsV43.js';
import {
  computeCatalogSelectionBaseWeightV44,
  computeDroppedItemSalvageDustV44,
  createVendorBaseItemV41,
  isEndgameUniquePityActiveV44,
  makeEmptySocketsV41,
  maybePromoteSingleTormentNaturalT0V44,
  quantizeAffixScalarV41,
  resolveDynamicAffixSpawnWeightV44,
} from './lootBalancePolicyV44.js';
import { ALL_90_ITEM_BASES_V41, getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  type UnifiedEndgameCatalogEntryV41,
} from './catalogUniquesAndSetsV41.js';

export { createVendorBaseItemV41, quantizeAffixScalarV41 };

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

function highestEligibleAffixTier(family: AffixFamilyDefinitionV41, alvl: number): 1 | 2 | 3 | 4 | 5 | 0 {
  for (let t = 5; t >= 1; t--) {
    if (family.tierReqLevels[t - 1] <= alvl) return t as 1 | 2 | 3 | 4 | 5;
  }
  return 0;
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
const PROTOTYPE_COUNT_BY_CATEGORY_V46: Readonly<Record<string, number>> = (() => {
  const byCat = new Map<string, Set<string>>();
  for (const b of ALL_90_ITEM_BASES_V41) {
    if (!byCat.has(b.category)) byCat.set(b.category, new Set());
    byCat.get(b.category)!.add(b.prototypeId);
  }
  const rec: Record<string, number> = {};
  for (const [cat, set] of byCat.entries()) rec[cat] = Math.max(1, set.size);
  return Object.freeze(rec);
})();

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
  masteryId?: string,
): ItemBaseDefinitionV41 {
  const rank = DIFF_RANK[difficulty];
  const recommended = masteryId && WEAPON_RULE_BY_MASTERY[masteryId]?.tags;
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
    const slotW = (BASE_CATEGORY_SLOT_WEIGHT_V43[b.category] ?? 1.0) / (PROTOTYPE_COUNT_BY_CATEGORY_V46[b.category] ?? 1);
    let w = Math.max(0.05, tierW * proximityW * slotW);
    if (recommended && recommended.includes(b.category)) w *= 1.5;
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
  difficulty?: DifficultyTierV4,
  base?: ItemBaseDefinitionV41,
  heroClassId?: ClassIdV4,
): AffixFamilyDefinitionV41 | null {
  const totalWeight = pool.reduce((sum, a) => sum + resolveDynamicAffixSpawnWeightV44(a.affixId, a.spawnWeight, difficulty, base, heroClassId), 0);
  if (totalWeight <= 0) return null;
  let cursor = sample01 * totalWeight;
  for (const a of pool) {
    cursor -= resolveDynamicAffixSpawnWeightV44(a.affixId, a.spawnWeight, difficulty, base, heroClassId);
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
  readonly difficulty?: DifficultyTierV4;
  readonly heroClassId?: ClassIdV4;
  readonly pull: () => number;
}): RolledAffixInstanceV41[] {
  const chosenFams: AffixFamilyDefinitionV41[] = [];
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
    if (chosenFams.some((ex) => areAffixFamiliesMutexConflictingV46(ex, fam))) continue;
    chosenFams.push(fam);
    if (fam.slotType === 'prefix') prefCount++; else suffCount++;
    out.push({ affixId: fam.affixId, scope: fam.scope, tier, reqLevel: fam.tierReqLevels[tier - 1], payload: fam.buildPayload(scalar) });
  }

  while (out.length < params.targetTotal) {
    const candidates = ALL_64_AFFIX_FAMILIES_V41.filter((a) => {
      if (!a.allowedCategories.includes(params.base.category)) return false;
      if (chosenFams.some((ex) => areAffixFamiliesMutexConflictingV46(ex, a))) return false;
      if (highestEligibleAffixTier(a, params.alvl) === 0) return false;
      if (a.slotType === 'prefix' && prefCount >= params.maxPrefixes) return false;
      if (a.slotType === 'suffix' && suffCount >= params.maxSuffixes) return false;
      return resolveDynamicAffixSpawnWeightV44(a.affixId, a.spawnWeight, params.difficulty, params.base, params.heroClassId) > 0;
    });
    const chosen = pickWeightedAffix(candidates, params.pull(), params.difficulty, params.base, params.heroClassId);
    if (!chosen) break;
    const maxTier = highestEligibleAffixTier(chosen, params.alvl) as 1 | 2 | 3 | 4 | 5;
    const tier = rollWeightedAffixTierV43(maxTier, params.pull(), Boolean(params.isBossTierBias));
    const [lo, hi] = chosen.tierRanges[tier - 1];
    const scalar = quantizeAffixScalarV41(lo + params.pull() * (hi - lo), chosen);
    chosenFams.push(chosen);
    if (chosen.slotType === 'prefix') prefCount++; else suffCount++;
    out.push({
      affixId: chosen.affixId, scope: chosen.scope, tier,
      reqLevel: chosen.tierReqLevels[tier - 1], payload: chosen.buildPayload(scalar),
    });
  }
  return out;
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
  preferCategories: readonly string[] | undefined,
  opts: { readonly rank: number; readonly preferChaseUniques?: boolean; readonly heroClassId?: ClassIdV4; readonly heroPrimaryMasteryId?: string },
): UnifiedEndgameCatalogEntryV41 | undefined {
  if (pool.length === 0) return undefined;
  const entryW = (c: UnifiedEndgameCatalogEntryV41): number => {
    const bDef = getFormalBaseByIdV41(c.baseId);
    const baseW = computeCatalogSelectionBaseWeightV44({
      entry: c, baseDef: bDef, isDiscovered: discoveredSet.has(c.catalogId),
      preferChaseUniques: opts?.preferChaseUniques, heroClassId: opts?.heroClassId, heroPrimaryMasteryId: opts?.heroPrimaryMasteryId,
    });
    if (!preferCategories || preferCategories.length === 0) return baseW;
    return matchesPreferredCategoryV42(bDef, preferCategories) ? baseW * 2.65 : baseW;
  };
  const weights = pool.map(entryW);
  const totalW = weights.reduce((sum, w) => sum + w, 0);
  const mastery = opts.heroPrimaryMasteryId;
  if (mastery) {
    // Redirect 10/15/20/25% within the unlocked quality pool; leave boss MI odds intact.
    const missing = pool.map(c => c.rarity !== 'monster_infrequent' && c.targetMasteries.includes(mastery) && !discoveredSet.has(c.catalogId));
    const missingW = weights.reduce((sum, w, i) => sum + (missing[i] ? w : 0), 0);
    if (missingW > 0) {
      const eligibleW = weights.reduce((sum, w, i) => sum + (pool[i].rarity === 'monster_infrequent' ? 0 : w), 0);
      const share = (opts.rank + 1) * 0.05;
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].rarity !== 'monster_infrequent') weights[i] *= 1 - share + (missing[i] ? share * eligibleW / missingW : 0);
      }
    }
  }
  let cur = sample01 * totalW;
  for (let i = 0; i < pool.length; i++) {
    cur -= weights[i];
    if (cur <= 0) return pool[i];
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
  readonly isEliteTierBias?: boolean;
  readonly tormentTier?: 0 | 1 | 2 | 3;
  readonly miDropMult?: number;
  readonly heroClassId?: ClassIdV4;
}): EquipmentInstanceV41 {
  const { difficulty, alvl, seq, rarity, base, catalogEntry, pull, socketBiasMult, isBossEncounter, isEliteTierBias, tormentTier, miDropMult, heroClassId } = params;
  const allowedSockets = computeAllowedMaxSocketsV41(base, rarity);
  const openSocketCount = rollOpenSocketCountV41(allowedSockets, rarity, catalogEntry, pull, socketBiasMult);
  const tierBias = Boolean(isBossEncounter || isEliteTierBias);

  let rawAffixes: RolledAffixInstanceV41[] = [];
  if (rarity === 'unique' || rarity === 'set') {
    rawAffixes = rollScopedAffixesV41({
      base, alvl: Math.max(alvl, base.reqLevel), maxPrefixes: 3, maxSuffixes: 3,
      targetTotal: catalogEntry?.fixedAffixIds.length ?? 2, seededAffixIds: catalogEntry?.fixedAffixIds, difficulty, heroClassId, pull,
    });
  } else if (rarity === 'monster_infrequent') {
    rawAffixes = rollScopedAffixesV41({
      base, alvl: Math.max(alvl, base.reqLevel), maxPrefixes: 2, maxSuffixes: 2,
      targetTotal: Math.max(2, catalogEntry?.fixedAffixIds.length ?? 2), seededAffixIds: catalogEntry?.fixedAffixIds,
      isBossTierBias: true, difficulty, heroClassId, pull,
    });
  } else if (rarity === 'rare') {
    const fourAffixChance = difficulty === 'torment' ? 0.28 : difficulty === 'hell' ? 0.24 : difficulty === 'nightmare' ? 0.20 : 0.16;
    rawAffixes = rollScopedAffixesV41({
      base, alvl, maxPrefixes: 2, maxSuffixes: 2, targetTotal: pull() < fourAffixChance ? 4 : 3, isBossTierBias: tierBias, difficulty, heroClassId, pull,
    });
  } else if (rarity === 'magic') {
    rawAffixes = rollScopedAffixesV41({
      base, alvl, maxPrefixes: 1, maxSuffixes: 1, targetTotal: 1 + Math.floor(pull() * 2), isBossTierBias: tierBias, difficulty, heroClassId, pull,
    });
  }

  const t0Promoted = maybePromoteSingleTormentNaturalT0V44(difficulty, rarity, alvl, rawAffixes, pull, tormentTier, miDropMult);
  const [fpMin, fpMax] = catalogEntry?.miFpRange ?? [base.initialFpMin, base.initialFpMax];
  const fp = fpMin + Math.floor(pull() * (fpMax - fpMin + 1));
  const dropSalvageGold = Math.max(10, Math.round(base.vendorBuyGold * 0.18) + t0Promoted.affixes.length * 6);
  const dropSalvageDust = computeDroppedItemSalvageDustV44(difficulty, alvl, rarity, t0Promoted.affixes.length);

  return Object.freeze({
    itemUid: `v41_drop_${seq}`,
    baseId: base.baseId,
    tier: base.tier,
    rarity,
    itemLevel: alvl,
    maxSockets: base.maxSockets,
    sockets: makeEmptySocketsV41(openSocketCount),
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
  readonly heroClassId?: ClassIdV4;
  readonly heroPrimaryMasteryId?: string;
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
  const expBossScale = isBoss && srcKind === 'expedition' ? (rank >= 2 ? 0.85 : 0.60) : 1.0;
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
  const endgamePityActive = isEndgameUniquePityActiveV44(params.difficulty);
  const pityTriggered = endgamePityActive && eligibleUniques.length > 0 && params.lootProgress.normalUniqueMissCount + 1 >= UNIQUE_SOFT_PITY_CAP_V41;
  const mf = Math.max(0, Math.min(500, params.magicFind ?? 0));
  const sample = pull();
  const qSample = sample / (1 + (1 - sample) * mf / (200 + mf));
  const sSample = sample / (1 + (1 - sample) * (mf * 0.85) / (210 + mf));
  const uSample = sample / (1 + (1 - sample) * (mf * 0.90) / (190 + mf));
  const hitUnique = eligibleUniques.length > 0 && (pityTriggered || uSample < baseUniqueChance);
  const hitSetOrMi = !hitUnique && eligibleSetsOrMis.length > 0 && sSample < baseUniqueChance + setOrMiSpan;
  const discoveredSet = new Set(params.grail.discoveredCatalogIds);
  const preferChaseUniques = Boolean(bias?.preferChaseUniques || params.lootContextV42?.waypointId === 'wp_a5_baal');
  const catOpts = { rank, preferChaseUniques, heroClassId: params.heroClassId, heroPrimaryMasteryId: params.heroPrimaryMasteryId };

  let rarity: ItemRarityV41;
  let base: ItemBaseDefinitionV41;
  let catalogEntry: UnifiedEndgameCatalogEntryV41 | undefined;

  if (hitUnique) {
    catalogEntry = pickGrailWeightedCatalogEntry(eligibleUniques, discoveredSet, pull(), bias?.preferCategories, catOpts)!;
    rarity = 'unique';
    base = getFormalBaseByIdV41(catalogEntry.baseId)!;
  } else if (hitSetOrMi) {
    catalogEntry = pickGrailWeightedCatalogEntry(eligibleSetsOrMis, discoveredSet, pull(), bias?.preferCategories, catOpts)!;
    rarity = catalogEntry.rarity;
    base = getFormalBaseByIdV41(catalogEntry.baseId)!;
  } else {
    const bases = selectEligibleBasesV41(params.difficulty, alvl);
    base = pickLevelWeightedBase(bases, params.difficulty, alvl, pull(), bias, params.heroPrimaryMasteryId);
    rarity = resolveNonCatalogRarityV41(alvl, qSample, bias);
  }

  const hasEliteTierBias = isBoss || (params.lootContextV42?.namedMiCatalogIds?.length ?? 0) > 0 || srcKind === 'realm';
  const item = instantiateEquipmentDropV41({
    difficulty: params.difficulty, alvl, seq, rarity, base, catalogEntry, pull,
    socketBiasMult: bias?.baseSocketedWeightMult, isBossEncounter: isBoss, isEliteTierBias: hasEliteTierBias,
    tormentTier: params.lootContextV42?.tormentTier, miDropMult: params.lootContextV42?.miDropMult, heroClassId: params.heroClassId,
  });

  const prevMiMiss = params.lootProgress.miMissCounts;
  const nextMiMiss =
    rarity === 'monster_infrequent' && catalogEntry && prevMiMiss && (prevMiMiss[catalogEntry.catalogId] ?? 0) > 0
      ? { ...prevMiMiss, [catalogEntry.catalogId]: 0 }
      : prevMiMiss;

  const nextLootProgress: LootPityProgressV41 = {
    normalUniqueMissCount:
      !endgamePityActive
        ? params.lootProgress.normalUniqueMissCount
        : rarity === 'unique'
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
