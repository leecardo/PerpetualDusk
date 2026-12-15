/**
 * PerpetualDusk V3 · S4 Deterministic Item Generator, Socketing & Runeword Engine,
 * Comprehensive Holding/Keystone/Mercenary/Charm Validator & Protection-First Loot Filter
 * (`src/core-sim/v3/itemFactoryV3.ts`)
 *
 * Implements `ITEMS.md` (§48家族, §作用域裁决, §生成顺序与档位), `CATALOG.md`, `ECONOMY.md`, `UI.md` (X09),
 * and `VALIDATION.md` (§数据断言与生成器):
 *  - Deterministic `Xorshift32StreamV3` item generation (zero infinite retry loops, explicit error on empty pool)
 *  - White/Grey (superior `+15%`, ethereal `×1.5` base & `50` dur, `0..maxSockets`), Magic (`1+1`, `a23` blue-only T1),
 *    Rare (`3–6` affixes, `<=3` pre + `<=3` suf, Hell `ilvl>=80` 2% `★T0` up to 2 rolls), Crafted (`10` orange recipes),
 *    MI (`34` MIs, `MF/MX` `2–4` rolls, `MB/ME` `2` rolls), Fixed Catalog (`397` keys), Random Jewels (`36` pool), Charms (`1x1/1x2/1x3`)
 *  - Runeword formation (`normal|superior` non-corrupted host, exact socket count, exact rune order, allowed family, no mixed jewels)
 *  - Merged legality validator (`Q18/Q19` holding, `Q29` max 2 distinct keystone jewels + duplicate warning,
 *    `Q32` single full replacement + `J40` scatter conflict, duplicate unique ring warning, 4-mercenary weapon sub-families,
 *    `10×4` active charm matrix + single sunder per element + `X09` charm removal risk preview)
 *  - `Q14/Q79` protection-first loot filter (11 mandatory protection guards before user rules; blue-exclusive & natural T0 protected)
 *
 * Zero-DOM pure TypeScript module.
 */

import { calcActionFramesV3, calcFbrFramesV3, calcFhrFramesV3 } from './breakpoints';
import { CompiledCharacterSheetV3, compileCharacterSnapshotV3 } from './compiler';
import { DefinitionRegistryV3 } from './definitions';
import {
  AFFIX_BY_ID_V3,
  AFFIX_BY_LABEL_V3,
  AffixEntrySpecV3,
  AffixSlotSideV3,
  AffixTierBandV3,
  ALL_AFFIX_ENTRIES_V3,
  BASE_TIER_MIN_ILVL_V3,
  calcAffixLevelV3,
  calcBaseInnateRollRangeV3,
  computeAffixRegularTierBandsV3,
  computeAffixTranscendT0BandV3,
  ETHEREAL_MAX_DURABILITY_V3,
  INDEPENDENT_132_AFFIX_GROUPS_V3,
  NORMAL_MAX_DURABILITY_V3,
} from './itemAffixPool';
import {
  ALL_106_SET_PIECES_V3,
  ALL_10_ORANGE_CRAFT_RECIPES_V3,
  ALL_33_RUNES_V3,
  ALL_34_MIS_V3,
  ALL_40_FIXED_JEWELS_V3,
  ALL_6_SUNDER_CHARMS_V3,
  ALL_72_RUNEWORDS_V3,
  ENDGAME_3_RELICS_V3,
  FixedJewelSpecV3,
  GRAIL_397_COLLECTION_REGISTRY_V3,
  GRAND_CHARM_4_MOD_OPTIONS_V3,
  MonsterInfrequentSpecV3,
  ORANGE_RECIPE_BY_ID_V3,
  ORDINARY_136_UNIQUES_V3,
  RANDOM_JEWEL_36_AFFIX_POOL_V3,
  resolveCatalogIdOrAliasV3,
  resolveFixedItemBaseIdForSourceIlvlV3,
  RunewordSpecV3,
} from './itemCatalog';
import {
  BASE_FAMILY_SPECS_V3,
  RouteEquipmentValidationResultV3,
  validateRouteEquipmentLegalityV3,
} from './masteryRoutes';
import { Xorshift32StreamV3 } from './rng';
import { deepCloneV3 } from './saveProtocol';
import { MERCENARY_ARCHETYPES_V3, MercenaryArchetypeIdV3 } from './unitsAndSummons';
import {
  CharacterSlotV3,
  CharmPlacementV3,
  DomainSnapshotV3,
  ELEMENT_ORDER_V3,
  ElementV3,
  EquipSlotV3,
  ItemInstanceV3,
  ItemLocationV3,
  ItemQualityV3,
  ItemRollV3,
} from './types';

// ==================== RNG Weighted Selection Helpers ====================

function pickWeightedDeterministic<T>(
  items: readonly T[],
  getWeight: (item: T) => number,
  rng: Xorshift32StreamV3
): T {
  let total = 0;
  for (const it of items) {
    const w = getWeight(it);
    if (w > 0) total += w;
  }
  if (total <= 0 || items.length === 0) {
    throw new Error('[V3 ItemFactory] Empty or zero-weight candidate pool during generation');
  }
  let roll = rng.nextFloat() * total;
  for (const it of items) {
    const w = getWeight(it);
    if (w <= 0) continue;
    if (roll < w) return it;
    roll -= w;
  }
  return items[items.length - 1];
}

export function selectHighestLegalBaseTierWithWeightsV3(
  ilvl: number,
  rng: Xorshift32StreamV3
): 1 | 2 | 3 {
  const legalTiers: Array<1 | 2 | 3> = [];
  if (ilvl >= BASE_TIER_MIN_ILVL_V3[3]) legalTiers.push(3);
  if (ilvl >= BASE_TIER_MIN_ILVL_V3[2]) legalTiers.push(2);
  legalTiers.push(1);
  // ECONOMY.md §掉落顺序: "合法阶从高到低权70/20/10"
  const weights = [70, 20, 10];
  const entries = legalTiers.map((tier, idx) => ({ tier, weight: weights[idx] ?? 10 }));
  return pickWeightedDeterministic(entries, e => e.weight, rng).tier;
}

export function rollBaseInnateImplicitV3(params: {
  familyCode: string;
  tier: 1 | 2 | 3;
  rng?: Xorshift32StreamV3;
  fixed100Pct?: boolean;
}): ItemRollV3[] {
  const bounds = calcBaseInnateRollRangeV3(params.familyCode, params.tier);
  if (!bounds.key || bounds.nominal <= 0) return [];
  const rawValue =
    params.fixed100Pct || !params.rng
      ? bounds.nominal
      : params.rng.nextIntInclusive(bounds.minVal, bounds.maxVal);
  return [
    {
      affixDefId: `innate.${params.familyCode}`,
      group: 'base_innate',
      tier: params.tier,
      rawValue,
      natural: true,
      locked: false,
    },
  ];
}

function makeInitialDurability(familyCode: string, ethereal: boolean): { current: number; max: number } | null {
  const fam = BASE_FAMILY_SPECS_V3[familyCode];
  if (!fam) return null;
  if (fam.slotGroup === 'ring' || fam.slotGroup === 'amulet' || fam.slotGroup === 'quiver') {
    return null;
  }
  const max = ethereal ? ETHEREAL_MAX_DURABILITY_V3 : NORMAL_MAX_DURABILITY_V3;
  return { current: max, max };
}

// ==================== Eligible Affix & Tier Pool Queries ====================

export interface EligibleAffixCandidateV3 {
  spec: AffixEntrySpecV3;
  eligibleBands: AffixTierBandV3[];
}

export function getEligibleAffixesForItemV3(params: {
  familyCode: string;
  alvl: number;
  side: AffixSlotSideV3;
  allowBlueExclusive: boolean;
  excludedMutexGroups: ReadonlySet<string>;
}): EligibleAffixCandidateV3[] {
  const out: EligibleAffixCandidateV3[] = [];
  for (const spec of ALL_AFFIX_ENTRIES_V3) {
    if (spec.side !== params.side) continue;
    if (spec.magicOnlyExtreme && !params.allowBlueExclusive) continue;
    if (params.excludedMutexGroups.has(spec.mutexGroup)) continue;
    if (!spec.allowedFamilies.includes(params.familyCode)) continue;

    const bands = computeAffixRegularTierBandsV3(spec, params.familyCode).filter(
      b => b.minAlvl <= params.alvl
    );
    if (bands.length === 0) continue;
    out.push({ spec, eligibleBands: bands });
  }
  return out;
}

function countDistinctMutexGroups(candidates: readonly EligibleAffixCandidateV3[]): number {
  const groups = new Set<string>();
  for (const c of candidates) groups.add(c.spec.mutexGroup);
  return groups.size;
}

function rollSingleAffixFromPoolV3(params: {
  familyCode: string;
  alvl: number;
  side: AffixSlotSideV3;
  allowBlueExclusive: boolean;
  usedMutexGroups: Set<string>;
  rng: Xorshift32StreamV3;
  allowNaturalT0: boolean;
  currentT0Count: { count: number };
  forceT0ProbabilityOverride?: number;
}): ItemRollV3 {
  const eligible = getEligibleAffixesForItemV3({
    familyCode: params.familyCode,
    alvl: params.alvl,
    side: params.side,
    allowBlueExclusive: params.allowBlueExclusive,
    excludedMutexGroups: params.usedMutexGroups,
  });
  if (eligible.length === 0) {
    throw new Error(
      `[V3 ItemFactory] Empty ${params.side} affix pool for family=${params.familyCode}, alvl=${params.alvl}`
    );
  }

  const chosen = pickWeightedDeterministic(eligible, c => c.spec.weight, params.rng);
  const band = pickWeightedDeterministic(chosen.eligibleBands, b => b.weight, params.rng);

  let finalTier: number = band.tier;
  let finalValue = params.rng.nextIntInclusive(band.minVal, band.maxVal);

  // Natural ★T0 transcendence check (`ECONOMY.md` line 18: "天然黄与MI在H、ilvl≥80时，每条★且抽到T1的随机词独立2%升T0，按生成序最多2条")
  if (
    params.allowNaturalT0 &&
    params.currentT0Count.count < 2 &&
    band.tier === 1 &&
    chosen.spec.canTranscendT0 &&
    !chosen.spec.magicOnlyExtreme
  ) {
    const t0Band = computeAffixTranscendT0BandV3(chosen.spec, params.familyCode);
    if (t0Band) {
      const prob =
        params.forceT0ProbabilityOverride !== undefined ? params.forceT0ProbabilityOverride : 0.02;
      if (params.rng.nextFloat() < prob) {
        finalTier = 0;
        finalValue = params.rng.nextIntInclusive(t0Band.minVal, t0Band.maxVal);
        params.currentT0Count.count += 1;
      }
    }
  }

  params.usedMutexGroups.add(chosen.spec.mutexGroup);
  return {
    affixDefId: chosen.spec.id,
    group: chosen.spec.mutexGroup,
    tier: finalTier,
    rawValue: finalValue,
    natural: true,
    locked: false,
  };
}

/**
 * Draws `totalMin..totalMax` random affixes with `prefix <= maxPrefix` and `suffix <= maxSuffix`
 * using equal-weight feasible `(pCount, sCount)` allocations (`ITEMS.md §生成顺序与档位` rule 2:
 * "先抽合法前后数量组合等权，再按池内条目权重无放回抽组、按档权抽档和数值，固定同效果占互斥组。
 *  无合法完整组合时重选可完成的分配；若全空则配置错误，回滚并报告，禁止无限重试").
 */
function rollBalancedAffixBudgetV3(params: {
  familyCode: string;
  alvl: number;
  totalMin: number;
  totalMax: number;
  maxPrefix: number;
  maxSuffix: number;
  initialUsedMutexGroups: ReadonlySet<string>;
  rng: Xorshift32StreamV3;
  allowNaturalT0: boolean;
  forceT0ProbabilityOverride?: number;
}): ItemRollV3[] {
  const prePool = getEligibleAffixesForItemV3({
    familyCode: params.familyCode,
    alvl: params.alvl,
    side: 'prefix',
    allowBlueExclusive: false,
    excludedMutexGroups: params.initialUsedMutexGroups,
  });
  const sufPool = getEligibleAffixesForItemV3({
    familyCode: params.familyCode,
    alvl: params.alvl,
    side: 'suffix',
    allowBlueExclusive: false,
    excludedMutexGroups: params.initialUsedMutexGroups,
  });

  //Note: `a01`–`a22` have disjoint mutex groups between prefixes and suffixes (`side` is fixed per row!),
  // so `availPre` and `availSuf` are exact independent group capacities!
  const availPre = Math.min(params.maxPrefix, countDistinctMutexGroups(prePool));
  const availSuf = Math.min(params.maxSuffix, countDistinctMutexGroups(sufPool));
  if (availPre + availSuf === 0) {
    throw new Error(
      `[V3 ItemFactory] Configuration rollback: zero eligible affixes for family=${params.familyCode}, alvl=${params.alvl}`
    );
  }

  // Collect equal-weight target counts `N` in `[totalMin..totalMax]` that have >=1 feasible `(p, s)` pair;
  // if `availPre + availSuf < totalMin`, fall back cleanly to `availPre + availSuf` (`重选可完成的分配`).
  const feasibleTotalCounts: number[] = [];
  for (let n = params.totalMin; n <= params.totalMax; n++) {
    if (n <= availPre + availSuf) feasibleTotalCounts.push(n);
  }
  const chosenTotal =
    feasibleTotalCounts.length > 0
      ? feasibleTotalCounts[params.rng.nextIntInclusive(0, feasibleTotalCounts.length - 1)]
      : availPre + availSuf;

  const feasiblePairs: Array<{ p: number; s: number }> = [];
  for (let p = 0; p <= availPre; p++) {
    const s = chosenTotal - p;
    if (s >= 0 && s <= availSuf) {
      feasiblePairs.push({ p, s });
    }
  }
  if (feasiblePairs.length === 0) {
    throw new Error(
      `[V3 ItemFactory] Configuration rollback: no completable prefix/suffix split for family=${params.familyCode}, alvl=${params.alvl}`
    );
  }

  const pair = feasiblePairs[params.rng.nextIntInclusive(0, feasiblePairs.length - 1)];
  const usedGroups = new Set<string>(params.initialUsedMutexGroups);
  const t0Tracker = { count: 0 };
  const rolls: ItemRollV3[] = [];

  for (let i = 0; i < pair.p; i++) {
    rolls.push(
      rollSingleAffixFromPoolV3({
        familyCode: params.familyCode,
        alvl: params.alvl,
        side: 'prefix',
        allowBlueExclusive: false,
        usedMutexGroups: usedGroups,
        rng: params.rng,
        allowNaturalT0: params.allowNaturalT0,
        currentT0Count: t0Tracker,
        forceT0ProbabilityOverride: params.forceT0ProbabilityOverride,
      })
    );
  }
  for (let i = 0; i < pair.s; i++) {
    rolls.push(
      rollSingleAffixFromPoolV3({
        familyCode: params.familyCode,
        alvl: params.alvl,
        side: 'suffix',
        allowBlueExclusive: false,
        usedMutexGroups: usedGroups,
        rng: params.rng,
        allowNaturalT0: params.allowNaturalT0,
        currentT0Count: t0Tracker,
        forceT0ProbabilityOverride: params.forceT0ProbabilityOverride,
      })
    );
  }

  return rolls;
}

// ==================== Public Generators for All V3 Item Qualities ====================

export function generateWhiteOrGreyBaseItemV3(params: {
  uid: string;
  baseId: string;
  ilvl: number;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  registry: DefinitionRegistryV3;
  forceSuperior?: boolean;
  forceEthereal?: boolean;
  forceSockets?: number;
  fixed100PctInnate?: boolean;
  origin?: string;
}): ItemInstanceV3 {
  const baseDef = params.registry.byId.get(params.baseId);
  if (!baseDef || !baseDef.baseMeta) {
    throw new Error(`[V3 ItemFactory] Unknown base definition "${params.baseId}"`);
  }
  const bm = baseDef.baseMeta;
  const ilvl = Math.max(1, Math.min(99, Math.floor(params.ilvl)));
  if (params.forceSockets !== undefined) {
    if (!Number.isInteger(params.forceSockets) || params.forceSockets < 0 || params.forceSockets > bm.maxSockets) {
      throw new Error(
        `[V3 ItemFactory] Illegal socket count ${params.forceSockets} for base ${params.baseId} (max=${bm.maxSockets})`
      );
    }
  }

  const canBeEthOrSup = bm.slotGroup !== 'ring' && bm.slotGroup !== 'amulet' && bm.slotGroup !== 'quiver';
  const isSuperior =
    params.forceSuperior !== undefined
      ? params.forceSuperior
      : canBeEthOrSup && params.rng.nextFloat() < 0.05;
  const isEthereal =
    params.forceEthereal !== undefined
      ? params.forceEthereal
      : canBeEthOrSup && params.rng.nextFloat() < 0.05;

  let socketCount = 0;
  if (params.forceSockets !== undefined) {
    socketCount = params.forceSockets;
  } else if (bm.maxSockets > 0 && params.rng.nextFloat() < 0.25) {
    socketCount = params.rng.nextIntInclusive(1, bm.maxSockets);
  }

  return {
    uid: params.uid,
    defId: params.baseId,
    baseId: params.baseId,
    ilvl,
    quality: isSuperior ? 'superior' : 'normal',
    implicit: rollBaseInnateImplicitV3({
      familyCode: bm.familyCode,
      tier: bm.tier,
      rng: params.rng,
      fixed100Pct: params.fixed100PctInnate,
    }),
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: Array(socketCount).fill(null),
    durability: makeInitialDurability(bm.familyCode, isEthereal),
    flags: {
      identified: true,
      ...(isEthereal ? { ethereal: true } : {}),
    },
    origin: params.origin ?? (isSuperior ? 'drop:superior_base' : 'drop:white_base'),
    revision: 1,
    location: params.location,
  };
}

export function generateMagicItemV3(params: {
  uid: string;
  baseId: string;
  ilvl: number;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  registry: DefinitionRegistryV3;
  fixed100PctInnate?: boolean;
  origin?: string;
}): ItemInstanceV3 {
  const baseDef = params.registry.byId.get(params.baseId);
  if (!baseDef || !baseDef.baseMeta) {
    throw new Error(`[V3 ItemFactory] Unknown base definition "${params.baseId}"`);
  }
  const bm = baseDef.baseMeta;
  const ilvl = Math.max(1, Math.min(99, Math.floor(params.ilvl)));
  const alvl = calcAffixLevelV3(ilvl, bm.tier);
  const usedGroups = new Set<string>();
  const t0Dummy = { count: 0 };

  // ITEMS.md: "蓝固定1前1后" (row 23 `仅蓝` is in suffix pool and shares mutexGroup with ordinary group!)
  const prefixRoll = rollSingleAffixFromPoolV3({
    familyCode: bm.familyCode,
    alvl,
    side: 'prefix',
    allowBlueExclusive: true,
    usedMutexGroups: usedGroups,
    rng: params.rng,
    allowNaturalT0: false,
    currentT0Count: t0Dummy,
  });
  const suffixRoll = rollSingleAffixFromPoolV3({
    familyCode: bm.familyCode,
    alvl,
    side: 'suffix',
    allowBlueExclusive: true,
    usedMutexGroups: usedGroups,
    rng: params.rng,
    allowNaturalT0: false,
    currentT0Count: t0Dummy,
  });

  const fp = params.rng.nextIntInclusive(6, 10);
  return {
    uid: params.uid,
    defId: params.baseId,
    baseId: params.baseId,
    ilvl,
    quality: 'magic',
    implicit: rollBaseInnateImplicitV3({
      familyCode: bm.familyCode,
      tier: bm.tier,
      rng: params.rng,
      fixed100Pct: params.fixed100PctInnate,
    }),
    fixed: [],
    rolls: [prefixRoll, suffixRoll],
    fp,
    sockets: [],
    durability: makeInitialDurability(bm.familyCode, false),
    flags: { identified: true },
    origin: params.origin ?? 'drop:magic',
    revision: 1,
    location: params.location,
  };
}

export function generateRareItemV3(params: {
  uid: string;
  baseId: string;
  ilvl: number;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  registry: DefinitionRegistryV3;
  difficulty?: 'normal' | 'nightmare' | 'hell';
  isNaturalDrop?: boolean;
  forceT0ProbabilityOverride?: number;
  fixed100PctInnate?: boolean;
  origin?: string;
}): ItemInstanceV3 {
  const baseDef = params.registry.byId.get(params.baseId);
  if (!baseDef || !baseDef.baseMeta) {
    throw new Error(`[V3 ItemFactory] Unknown base definition "${params.baseId}"`);
  }
  const bm = baseDef.baseMeta;
  const ilvl = Math.max(1, Math.min(99, Math.floor(params.ilvl)));
  const alvl = calcAffixLevelV3(ilvl, bm.tier);
  const allowNaturalT0 =
    (params.isNaturalDrop ?? true) && params.difficulty === 'hell' && ilvl >= 80;

  const rolls = rollBalancedAffixBudgetV3({
    familyCode: bm.familyCode,
    alvl,
    totalMin: 3,
    totalMax: 6,
    maxPrefix: 3,
    maxSuffix: 3,
    initialUsedMutexGroups: new Set(),
    rng: params.rng,
    allowNaturalT0,
    forceT0ProbabilityOverride: params.forceT0ProbabilityOverride,
  });

  const fp = params.rng.nextIntInclusive(20, 32);
  return {
    uid: params.uid,
    defId: params.baseId,
    baseId: params.baseId,
    ilvl,
    quality: 'rare',
    implicit: rollBaseInnateImplicitV3({
      familyCode: bm.familyCode,
      tier: bm.tier,
      rng: params.rng,
      fixed100Pct: params.fixed100PctInnate,
    }),
    fixed: [],
    rolls,
    fp,
    sockets: [],
    durability: makeInitialDurability(bm.familyCode, false),
    flags: { identified: true },
    origin: params.origin ?? 'drop:rare',
    revision: 1,
    location: params.location,
  };
}

export function generateCraftedOrangeItemV3(params: {
  newUid: string;
  recipeIdOrName: string;
  sourceBlueItem: ItemInstanceV3;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  registry: DefinitionRegistryV3;
  chosenElement?: 'fire' | 'cold' | 'light' | 'poison';
}): ItemInstanceV3 {
  const recipe = ORANGE_RECIPE_BY_ID_V3[params.recipeIdOrName];
  if (!recipe) {
    throw new Error(`[V3 ItemFactory] Unknown orange craft recipe "${params.recipeIdOrName}"`);
  }
  if (params.sourceBlueItem.quality !== 'magic') {
    throw new Error('[V3 ItemFactory] Orange crafting requires a magic (blue) base item');
  }
  if (params.sourceBlueItem.sockets.length > 0) {
    throw new Error('[V3 ItemFactory] Orange crafting requires an unsocketed magic base item (ECONOMY.md line 37)');
  }
  const baseDef = params.registry.byId.get(params.sourceBlueItem.baseId);
  if (!baseDef || !baseDef.baseMeta) {
    throw new Error(`[V3 ItemFactory] Missing base definition "${params.sourceBlueItem.baseId}"`);
  }
  const bm = baseDef.baseMeta;
  if (bm.familyCode !== recipe.familyCode) {
    throw new Error(
      `[V3 ItemFactory] Recipe "${recipe.recipeId}" requires family ${recipe.familyCode}, got ${bm.familyCode}`
    );
  }

  const ilvl = Math.max(1, Math.min(99, Math.floor(params.sourceBlueItem.ilvl)));
  const alvl = calcAffixLevelV3(ilvl, bm.tier);

  const fixedSpecs = recipe.fixedRolls(params.chosenElement);
  const fixedRolls: ItemRollV3[] = fixedSpecs.map(fr => ({
    affixDefId: fr.affixDefId,
    group: fr.mutexGroup,
    tier: 1,
    rawValue: fr.rawValue,
    natural: false,
    locked: true,
  }));
  const occupiedGroups = new Set<string>(fixedSpecs.map(f => f.mutexGroup));

  const randomRolls = rollBalancedAffixBudgetV3({
    familyCode: bm.familyCode,
    alvl,
    totalMin: 2,
    totalMax: 4,
    maxPrefix: 2,
    maxSuffix: 2,
    initialUsedMutexGroups: occupiedGroups,
    rng: params.rng,
    allowNaturalT0: false, // ECONOMY.md: "天然最多双超越；不能锻出" (Q72)
  });

  const fp = params.rng.nextIntInclusive(12, 18);
  return {
    uid: params.newUid,
    defId: params.sourceBlueItem.baseId,
    baseId: params.sourceBlueItem.baseId,
    ilvl,
    quality: 'crafted',
    implicit: rollBaseInnateImplicitV3({
      familyCode: bm.familyCode,
      tier: bm.tier,
      rng: params.rng,
    }),
    fixed: fixedRolls,
    rolls: randomRolls.map(r => ({ ...r, natural: false })),
    fp,
    sockets: [],
    durability: makeInitialDurability(bm.familyCode, false),
    flags: { identified: true },
    origin: `crafted:${recipe.recipeId}`,
    revision: 1,
    location: params.location,
  };
}

function collectOccupiedMutexGroupsFromDefinitionEffects(defId: string, registry: DefinitionRegistryV3): Set<string> {
  const occupied = new Set<string>();
  const def = registry.byId.get(defId);
  if (!def) return occupied;
  for (const eff of def.effects) {
    for (const afx of INDEPENDENT_132_AFFIX_GROUPS_V3) {
      if (afx.effectKey !== eff.key || afx.op !== eff.op || afx.scope !== eff.scope) continue;
      if (eff.key === 'convert_element') {
        if (afx.fromElement === eff.fromElement && afx.toElement === eff.toElement) {
          occupied.add(afx.mutexGroup);
        }
      } else if (eff.op === 'trigger') {
        if (afx.refId === eff.refId) occupied.add(afx.mutexGroup);
      } else {
        occupied.add(afx.mutexGroup);
      }
    }
  }
  return occupied;
}

export function generateMonsterInfrequentV3(params: {
  uid: string;
  miIdOrAlias: string;
  ilvl: number;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  registry: DefinitionRegistryV3;
  difficulty?: 'normal' | 'nightmare' | 'hell';
  forceT0ProbabilityOverride?: number;
  fixed100PctInnate?: boolean;
}): ItemInstanceV3 {
  const canonicalId = resolveCatalogIdOrAliasV3(params.miIdOrAlias) ?? params.miIdOrAlias;
  const miSpec = ALL_34_MIS_V3.find(m => m.id === canonicalId || m.aliasCode === params.miIdOrAlias);
  if (!miSpec) {
    throw new Error(`[V3 ItemFactory] Unknown Monster Infrequent "${params.miIdOrAlias}"`);
  }
  const ilvl = Math.max(1, Math.min(99, Math.floor(params.ilvl)));
  const baseId = resolveFixedItemBaseIdForSourceIlvlV3(miSpec.familyCode, miSpec.stage, ilvl);
  const baseDef = params.registry.byId.get(baseId);
  const bm = baseDef?.baseMeta;
  if (!bm) {
    throw new Error(`[V3 ItemFactory] Missing base definition "${baseId}" for MI "${miSpec.id}"`);
  }

  const alvl = calcAffixLevelV3(ilvl, bm.tier);
  const occupiedGroups = collectOccupiedMutexGroupsFromDefinitionEffects(miSpec.id, params.registry);
  const allowNaturalT0 = params.difficulty === 'hell' && ilvl >= 80;

  const randomRolls = rollBalancedAffixBudgetV3({
    familyCode: bm.familyCode,
    alvl,
    totalMin: miSpec.randomRollMin,
    totalMax: miSpec.randomRollMax,
    maxPrefix: 2,
    maxSuffix: 2,
    initialUsedMutexGroups: occupiedGroups,
    rng: params.rng,
    allowNaturalT0,
    forceT0ProbabilityOverride: params.forceT0ProbabilityOverride,
  });

  const fp = params.rng.nextIntInclusive(10, 16);
  return {
    uid: params.uid,
    defId: miSpec.id,
    baseId,
    ilvl,
    quality: 'unique',
    implicit: rollBaseInnateImplicitV3({
      familyCode: bm.familyCode,
      tier: bm.tier,
      rng: params.rng,
      fixed100Pct: params.fixed100PctInnate,
    }),
    fixed: [],
    rolls: randomRolls,
    fp,
    sockets: [],
    durability: makeInitialDurability(bm.familyCode, false),
    flags: { identified: true },
    origin: `drop:mi:${miSpec.id}`,
    revision: 1,
    location: params.location,
  };
}

export function instantiateFixedCatalogItemV3(params: {
  uid: string;
  idOrAlias: string;
  ilvl?: number;
  location: ItemLocationV3;
  origin?: string;
}): ItemInstanceV3 {
  const canonicalId = resolveCatalogIdOrAliasV3(params.idOrAlias) ?? params.idOrAlias;

  // 1. Ordinary Unique (136) or Endgame Relic (3)
  const uniq = [...ORDINARY_136_UNIQUES_V3, ...ENDGAME_3_RELICS_V3].find(u => u.id === canonicalId);
  if (uniq) {
    const defaultIlvl = uniq.stage === 'E' ? 90 : uniq.stage === 'H' ? 80 : uniq.stage === 'M' ? 50 : 20;
    const ilvl = Math.max(1, Math.min(99, Math.floor(params.ilvl ?? defaultIlvl)));
    const baseId = resolveFixedItemBaseIdForSourceIlvlV3(uniq.familyCode, uniq.stage, ilvl);
    const tier = Number(baseId.split('.')[1]) as 1 | 2 | 3;
    return {
      uid: params.uid,
      defId: uniq.id,
      baseId,
      ilvl,
      quality: 'unique',
      implicit: rollBaseInnateImplicitV3({ familyCode: uniq.familyCode, tier, fixed100Pct: true }),
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: Array(uniq.fixedSockets).fill(null),
      durability: makeInitialDurability(uniq.familyCode, false),
      flags: { identified: true },
      origin: params.origin ?? `fixed:${uniq.id}`,
      revision: 1,
      location: params.location,
    };
  }

  // 2. Set Piece (106)
  const setPiece = ALL_106_SET_PIECES_V3.find(s => s.id === canonicalId);
  if (setPiece) {
    const ilvl = Math.max(1, Math.min(99, Math.floor(params.ilvl ?? 55)));
    const baseId = resolveFixedItemBaseIdForSourceIlvlV3(setPiece.familyCode, setPiece.stage, ilvl);
    const tier = Number(baseId.split('.')[1]) as 1 | 2 | 3;
    return {
      uid: params.uid,
      defId: setPiece.id,
      baseId,
      ilvl,
      quality: 'set',
      implicit: rollBaseInnateImplicitV3({ familyCode: setPiece.familyCode, tier, fixed100Pct: true }),
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: [],
      durability: makeInitialDurability(setPiece.familyCode, false),
      flags: { identified: true },
      origin: params.origin ?? `fixed:${setPiece.id}`,
      revision: 1,
      location: params.location,
    };
  }

  // 3. Fixed Jewel (`J01–40`)
  const jwl = ALL_40_FIXED_JEWELS_V3.find(j => j.id === canonicalId);
  if (jwl) {
    const defaultIlvl = jwl.stage === 'H' ? 80 : jwl.stage === 'M' ? 50 : 20;
    return {
      uid: params.uid,
      defId: jwl.id,
      baseId: 'base.socketable_jewel',
      ilvl: Math.max(1, Math.min(99, Math.floor(params.ilvl ?? defaultIlvl))),
      quality: 'jewel',
      implicit: [],
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: [],
      durability: null,
      flags: { identified: true },
      origin: params.origin ?? `fixed:${jwl.id}`,
      revision: 1,
      location: params.location,
    };
  }

  // 4. Rune (`rune_01_el`..`rune_33_zod`)
  const rn = ALL_33_RUNES_V3.find(r => r.id === canonicalId);
  if (rn) {
    const defaultIlvl = rn.stage === 'H' ? 80 : rn.stage === 'M' ? 50 : 20;
    return {
      uid: params.uid,
      defId: rn.id,
      baseId: 'base.socketable_rune',
      ilvl: Math.max(1, Math.min(99, Math.floor(params.ilvl ?? defaultIlvl))),
      quality: 'rune',
      implicit: [],
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: [],
      durability: null,
      flags: { identified: true },
      origin: params.origin ?? `fixed:${rn.id}`,
      revision: 1,
      location: params.location,
    };
  }

  // 5. Fixed Sunder Charm (`charm.sunder_phys`..`charm.sunder_magic`)
  const sunder = ALL_6_SUNDER_CHARMS_V3.find(c => c.id === canonicalId);
  if (sunder) {
    return {
      uid: params.uid,
      defId: sunder.id,
      baseId: 'charm.grand',
      ilvl: Math.max(64, Math.min(99, Math.floor(params.ilvl ?? 80))),
      quality: 'charm',
      implicit: [],
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: [],
      durability: null,
      flags: { identified: true },
      origin: params.origin ?? `fixed:${sunder.id}`,
      revision: 1,
      location: params.location,
    };
  }

  throw new Error(`[V3 ItemFactory] Unknown fixed catalog item "${params.idOrAlias}"`);
}

export function generateRandomJewelV3(params: {
  uid: string;
  ilvl: number;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  origin?: string;
}): ItemInstanceV3 {
  // CATALOG.md line 71: "随机珠M起取a01/02/04/05/06/10共36组，忽略原部位，抽两不同组，值1至ceil(M/3)，不可锻造"
  const pool = [...RANDOM_JEWEL_36_AFFIX_POOL_V3];
  const first = pickWeightedDeterministic(pool, a => a.weight, params.rng);
  const secondPool = pool.filter(a => a.mutexGroup !== first.mutexGroup);
  const second = pickWeightedDeterministic(secondPool, a => a.weight, params.rng);

  const rollFor = (afx: AffixEntrySpecV3): ItemRollV3 => {
    const cap = Math.max(1, Math.ceil(afx.maxM / 3 - 1e-12));
    const val = params.rng.nextIntInclusive(1, cap);
    return {
      affixDefId: afx.id,
      group: afx.mutexGroup,
      tier: 3,
      rawValue: val,
      natural: true,
      locked: false,
    };
  };

  return {
    uid: params.uid,
    defId: 'jewel.random',
    baseId: 'base.socketable_jewel',
    ilvl: Math.max(32, Math.min(99, Math.floor(params.ilvl))),
    quality: 'jewel',
    implicit: [],
    fixed: [],
    rolls: [rollFor(first), rollFor(second)],
    fp: 0, // 不可锻造
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: params.origin ?? 'drop:random_jewel',
    revision: 1,
    location: params.location,
  };
}

export function generateCharmV3(params: {
  uid: string;
  size: 'small' | 'large' | 'grand';
  ilvl: number;
  location: ItemLocationV3;
  rng: Xorshift32StreamV3;
  allowSunderOnGrand?: boolean;
  origin?: string;
}): ItemInstanceV3 {
  if (params.size === 'small') {
    const pool = ALL_AFFIX_ENTRIES_V3.filter(a => [1, 2, 10].includes(a.row));
    const afx = pool[params.rng.nextIntInclusive(0, pool.length - 1)];
    const val = Math.max(1, Math.ceil(afx.maxM / 5 - 1e-12));
    return {
      uid: params.uid,
      defId: 'charm.small',
      baseId: 'charm.small',
      ilvl: Math.max(1, Math.min(99, Math.floor(params.ilvl))),
      quality: 'charm',
      implicit: [],
      fixed: [],
      rolls: [{ affixDefId: afx.id, group: afx.mutexGroup, tier: 3, rawValue: val, natural: true, locked: false }],
      fp: 0,
      sockets: [],
      durability: null,
      flags: { identified: true },
      origin: params.origin ?? 'drop:charm_small',
      revision: 1,
      location: params.location,
    };
  }

  if (params.size === 'large') {
    const mechPool = ALL_AFFIX_ENTRIES_V3.filter(a => [15, 16, 19].includes(a.row));
    const resPool = ALL_AFFIX_ENTRIES_V3.filter(a => a.row === 3);
    const mAfx = mechPool[params.rng.nextIntInclusive(0, mechPool.length - 1)];
    const rAfx = resPool[params.rng.nextIntInclusive(0, resPool.length - 1)];
    return {
      uid: params.uid,
      defId: 'charm.large',
      baseId: 'charm.large',
      ilvl: Math.max(32, Math.min(99, Math.floor(params.ilvl))),
      quality: 'charm',
      implicit: [],
      fixed: [],
      rolls: [
        {
          affixDefId: mAfx.id,
          group: mAfx.mutexGroup,
          tier: 3,
          rawValue: Math.max(1, Math.ceil(mAfx.maxM / 4 - 1e-12)),
          natural: true,
          locked: false,
        },
        {
          affixDefId: rAfx.id,
          group: rAfx.mutexGroup,
          tier: 3,
          rawValue: Math.max(1, Math.ceil(rAfx.maxM / 4 - 1e-12)),
          natural: true,
          locked: false,
        },
      ],
      fp: 0,
      sockets: [],
      durability: null,
      flags: { identified: true },
      origin: params.origin ?? 'drop:charm_large',
      revision: 1,
      location: params.location,
    };
  }

  // Grand (`1x3`): 50% sunder when `allowSunderOnGrand` is true (ECONOMY.md line 16)
  if (params.allowSunderOnGrand && params.rng.nextFloat() < 0.5) {
    const sunder = ALL_6_SUNDER_CHARMS_V3[params.rng.nextIntInclusive(0, ALL_6_SUNDER_CHARMS_V3.length - 1)];
    return instantiateFixedCatalogItemV3({
      uid: params.uid,
      idOrAlias: sunder.id,
      ilvl: Math.max(64, params.ilvl),
      location: params.location,
      origin: params.origin ?? 'drop:charm_sunder',
    });
  }

  const gm = GRAND_CHARM_4_MOD_OPTIONS_V3[params.rng.nextIntInclusive(0, GRAND_CHARM_4_MOD_OPTIONS_V3.length - 1)];
  return {
    uid: params.uid,
    defId: 'charm.grand',
    baseId: 'charm.grand',
    ilvl: Math.max(64, Math.min(99, Math.floor(params.ilvl))),
    quality: 'charm',
    implicit: [],
    fixed: [],
    rolls: [{ affixDefId: gm.affixDefId, group: gm.affixDefId, tier: 1, rawValue: gm.value, natural: true, locked: false }],
    fp: 0,
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: params.origin ?? 'drop:charm_grand',
    revision: 1,
    location: params.location,
  };
}

/**
 * Deterministic `BUILDS.md` §展开约定 yellow item builder (`Y家族(词…)`):
 *  - Tier 3 (`bXX.3`), `ilvl=90`, `100%` innate, full durability, non-superior non-ethereal, 0 T0
 *  - Listed affixes take highest legal conventional tier upper bound on that base family
 *  - If `< 3` affixes listed, pads from `['生命', '体力', '法力', '能量']` skipping duplicate mutex groups & prefix/suffix cap 3
 */
export function buildCanonicalYellowTestItemV3(params: {
  uid: string;
  familyCode: string;
  affixLabelsOrIds: readonly string[];
  location: ItemLocationV3;
}): ItemInstanceV3 {
  const baseId = `${params.familyCode}.3`;
  const ilvl = 90;
  const alvl = calcAffixLevelV3(ilvl, 3);
  const rolls: ItemRollV3[] = [];
  const usedGroups = new Set<string>();
  let pCount = 0;
  let sCount = 0;

  const addSpec = (spec: AffixEntrySpecV3, strict: boolean) => {
    if (spec.magicOnlyExtreme) {
      throw new Error(`[V3 CanonicalYellow] Blue-exclusive affix "${spec.id}" is illegal on rare items`);
    }
    if (!spec.allowedFamilies.includes(params.familyCode)) {
      if (strict) {
        throw new Error(`[V3 CanonicalYellow] Affix "${spec.id}" (${spec.label}) is illegal on family ${params.familyCode}`);
      }
      return;
    }
    if (usedGroups.has(spec.mutexGroup)) {
      if (strict) {
        throw new Error(`[V3 CanonicalYellow] Duplicate mutex group "${spec.mutexGroup}" on rare item`);
      }
      return;
    }
    if (spec.side === 'prefix' && pCount >= 3) {
      if (strict) throw new Error('[V3 CanonicalYellow] Prefix budget > 3');
      return;
    }
    if (spec.side === 'suffix' && sCount >= 3) {
      if (strict) throw new Error('[V3 CanonicalYellow] Suffix budget > 3');
      return;
    }
    const bands = computeAffixRegularTierBandsV3(spec, params.familyCode).filter(b => b.minAlvl <= alvl);
    if (bands.length === 0) {
      if (strict) throw new Error(`[V3 CanonicalYellow] No eligible tier for "${spec.id}" at alvl=${alvl}`);
      return;
    }
    const highestBand = bands[bands.length - 1];
    usedGroups.add(spec.mutexGroup);
    if (spec.side === 'prefix') pCount += 1;
    else sCount += 1;
    rolls.push({
      affixDefId: spec.id,
      group: spec.mutexGroup,
      tier: highestBand.tier,
      rawValue: highestBand.maxVal,
      natural: true,
      locked: false,
    });
  };

  for (const key of params.affixLabelsOrIds) {
    const spec = AFFIX_BY_ID_V3[key] ?? AFFIX_BY_LABEL_V3[key];
    if (!spec) throw new Error(`[V3 CanonicalYellow] Unknown affix "${key}"`);
    addSpec(spec, true);
  }

  const padOrder = ['生命', '体力', '法力', '能量'];
  for (const padLabel of padOrder) {
    if (rolls.length >= 3) break;
    const spec = AFFIX_BY_LABEL_V3[padLabel];
    if (spec) addSpec(spec, false);
  }

  return {
    uid: params.uid,
    defId: baseId,
    baseId,
    ilvl,
    quality: 'rare',
    implicit: rollBaseInnateImplicitV3({ familyCode: params.familyCode, tier: 3, fixed100Pct: true }),
    fixed: [],
    rolls,
    fp: 24,
    sockets: [],
    durability: makeInitialDurability(params.familyCode, false),
    flags: { identified: true },
    origin: 'canonical_build_test',
    revision: 1,
    location: params.location,
  };
}

// ==================== Socketing & Runeword Formation Engine ====================

export interface RunewordEvaluationResultV3 {
  formsRuneword: boolean;
  matchedRuneword: RunewordSpecV3 | null;
  rejectReason:
    | null
    | 'COLORED_OR_CORRUPTED_HOST'
    | 'NO_SOCKETS'
    | 'INCOMPLETE_SOCKETS'
    | 'NON_RUNE_CHILD_PRESENT'
    | 'NO_MATCHING_RECIPE_FOR_SEQUENCE_OR_SOCKETS'
    | 'BASE_FAMILY_INCOMPATIBLE';
}

/**
 * Evaluates whether a host item and its currently socketed children form an active V3 Runeword
 * per CATALOG.md line 62:
 * "符语生效替换单镶效果，保留底材，不得多孔少孔、错序、用彩装或同配方跨不合格家族".
 */
export function evaluateRunewordMatchOnItemV3(params: {
  host: ItemInstanceV3;
  ledger: Readonly<Record<string, ItemInstanceV3>>;
  registry: DefinitionRegistryV3;
}): RunewordEvaluationResultV3 {
  const { host, ledger, registry } = params;
  const hostEligibleQuality =
    host.quality === 'normal' || host.quality === 'superior' || host.quality === 'runeword';
  if (!hostEligibleQuality || host.flags.corrupted) {
    return {
      formsRuneword: false,
      matchedRuneword: null,
      rejectReason: 'COLORED_OR_CORRUPTED_HOST',
    };
  }
  if (host.sockets.length === 0) {
    return { formsRuneword: false, matchedRuneword: null, rejectReason: 'NO_SOCKETS' };
  }
  if (host.sockets.some(s => s === null)) {
    return { formsRuneword: false, matchedRuneword: null, rejectReason: 'INCOMPLETE_SOCKETS' };
  }

  const orderedRuneIds: string[] = [];
  for (const cUid of host.sockets) {
    const child = cUid ? ledger[cUid] : undefined;
    if (!child || child.quality !== 'rune') {
      return {
        formsRuneword: false,
        matchedRuneword: null,
        rejectReason: 'NON_RUNE_CHILD_PRESENT',
      };
    }
    orderedRuneIds.push(child.defId);
  }

  const baseMeta = registry.byId.get(host.baseId)?.baseMeta;
  const familyCode = baseMeta?.familyCode ?? '';

  const exactSeqMatches = ALL_72_RUNEWORDS_V3.filter(
    rw =>
      rw.requiredSockets === host.sockets.length &&
      rw.runeIds.length === orderedRuneIds.length &&
      rw.runeIds.every((rid, idx) => rid === orderedRuneIds[idx])
  );
  if (exactSeqMatches.length === 0) {
    return {
      formsRuneword: false,
      matchedRuneword: null,
      rejectReason: 'NO_MATCHING_RECIPE_FOR_SEQUENCE_OR_SOCKETS',
    };
  }

  const familyMatch = exactSeqMatches.find(rw => rw.allowedFamilies.includes(familyCode));
  if (!familyMatch) {
    return {
      formsRuneword: false,
      matchedRuneword: null,
      rejectReason: 'BASE_FAMILY_INCOMPATIBLE',
    };
  }

  return {
    formsRuneword: true,
    matchedRuneword: familyMatch,
    rejectReason: null,
  };
}

/**
 * Helper to instantiate a completed Runeword + its exact socketed rune instances into `ledger`.
 */
export function instantiateCompletedRunewordV3(params: {
  hostUid: string;
  runewordIdOrAlias: string;
  baseId: string;
  ilvl: number;
  location: ItemLocationV3;
  ledger: Record<string, ItemInstanceV3>;
  registry: DefinitionRegistryV3;
  superior?: boolean;
  ethereal?: boolean;
  fixed100PctInnate?: boolean;
}): ItemInstanceV3 {
  const canonicalId = resolveCatalogIdOrAliasV3(params.runewordIdOrAlias) ?? params.runewordIdOrAlias;
  const rw = ALL_72_RUNEWORDS_V3.find(r => r.id === canonicalId || r.aliasCode === params.runewordIdOrAlias);
  if (!rw) {
    throw new Error(`[V3 ItemFactory] Unknown runeword "${params.runewordIdOrAlias}"`);
  }
  const baseDef = params.registry.byId.get(params.baseId);
  const bm = baseDef?.baseMeta;
  if (!bm) {
    throw new Error(`[V3 ItemFactory] Unknown base "${params.baseId}"`);
  }
  if (!rw.allowedFamilies.includes(bm.familyCode)) {
    throw new Error(
      `[V3 ItemFactory] Runeword "${rw.id}" is illegal on base family ${bm.familyCode} (allowed: ${rw.allowedFamilies.join(',')})`
    );
  }
  if (rw.requiredSockets > bm.maxSockets) {
    throw new Error(
      `[V3 ItemFactory] Runeword "${rw.id}" requires ${rw.requiredSockets} sockets, exceeding ${params.baseId} maxSockets=${bm.maxSockets}`
    );
  }

  const childUids: string[] = [];
  rw.runeIds.forEach((runeId, sIdx) => {
    const rUid = `${params.hostUid}_rune_${sIdx}`;
    params.ledger[rUid] = instantiateFixedCatalogItemV3({
      uid: rUid,
      idOrAlias: runeId,
      ilvl: params.ilvl,
      location: { kind: 'socketed', parentUid: params.hostUid, socketIndex: sIdx },
    });
    childUids.push(rUid);
  });

  const host: ItemInstanceV3 = {
    uid: params.hostUid,
    defId: rw.id,
    baseId: params.baseId,
    ilvl: Math.max(1, Math.min(99, Math.floor(params.ilvl))),
    quality: 'runeword',
    implicit: rollBaseInnateImplicitV3({
      familyCode: bm.familyCode,
      tier: bm.tier,
      fixed100Pct: params.fixed100PctInnate ?? true,
    }),
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: childUids,
    durability: makeInitialDurability(bm.familyCode, Boolean(params.ethereal)),
    flags: {
      identified: true,
      ...(params.ethereal ? { ethereal: true } : {}),
    },
    origin: params.superior ? `runeword_superior:${rw.id}` : `runeword:${rw.id}`,
    revision: 1,
    location: params.location,
  };
  params.ledger[params.hostUid] = host;
  return host;
}

// ==================== Comprehensive Loadout, Keystone Jewel, Mercenary & Charm Validation ====================

export const CHARM_GRID_COLS_V3 = 10 as const;
export const CHARM_GRID_ROWS_V3 = 4 as const;
export const MAX_ACTIVE_KEYSTONE_JEWELS_V3 = 2 as const;

export function getCharmHeightFromItemV3(item: ItemInstanceV3, registry: DefinitionRegistryV3): 1 | 2 | 3 {
  const def = registry.byId.get(item.defId);
  if (def?.tags.includes('height_3') || item.baseId === 'charm.grand') return 3;
  if (def?.tags.includes('height_2') || item.baseId === 'charm.large') return 2;
  return 1;
}

export interface ComprehensiveLoadoutValidationResultV3 {
  valid: boolean;
  routeHolding: RouteEquipmentValidationResultV3;
  activeKeystoneJewelIds: string[];
  duplicateKeystoneJewelIds: string[];
  overCapKeystoneJewelIds: string[];
  duplicateUniqueRingDefId: string | null;
  inactiveRouteRestrictedItemUids: string[];
  warnings: string[];
  blockingErrors: Array<{
    code:
      | 'ROUTE_HOLDING_OR_REPLACEMENT_ILLEGAL'
      | 'OVER_CAP_KEYSTONE_JEWELS_MAX_2'
      | 'ILLEGAL_SOCKET_COUNT'
      | 'MERC_WEAPON_FAMILY_FORBIDDEN'
      | 'MERC_SHIELD_FORBIDDEN'
      | 'MERC_SLOT_INCOMPATIBLE'
      | 'CHARM_NOT_IN_BAG'
      | 'CHARM_OUT_OF_BOUNDS'
      | 'CHARM_HEIGHT_MISMATCH'
      | 'CHARM_CELL_OVERLAP'
      | 'DUPLICATE_ELEMENT_SUNDER_CHARM';
    field: string;
    detail: string;
  }>;
}

const HERO_10_ACTIVE_SLOTS: readonly EquipSlotV3[] = [
  'main_hand',
  'off_hand',
  'helm',
  'armor',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring_1',
  'ring_2',
];

export function validateComprehensiveSlotLoadoutV3(params: {
  slot: CharacterSlotV3;
  ledger: Readonly<Record<string, ItemInstanceV3>>;
  registry: DefinitionRegistryV3;
  equippedOverride?: Partial<Record<EquipSlotV3, string>>;
}): ComprehensiveLoadoutValidationResultV3 {
  const eq = params.equippedOverride ?? params.slot.equippedUids;
  const routeKey = `${params.slot.primaryMastery}.${params.slot.routeBranch}`;
  const blockingErrors: ComprehensiveLoadoutValidationResultV3['blockingErrors'] = [];
  const warnings: string[] = [];

  // 1. Route holding & Q32 single replacement + J40 scatter conflict
  const routeHolding = validateRouteEquipmentLegalityV3({
    primaryMastery: params.slot.primaryMastery,
    routeBranch: params.slot.routeBranch,
    mutexNode: params.slot.mutexNode,
    equippedUids: eq,
    ledger: params.ledger,
    registry: params.registry,
  });
  const HARD_ROUTE_HOLDING_REJECT_CODES = new Set([
    'OFFHAND_ALONE_NO_MAINHAND',
    'TWO_HANDED_BLOCKS_OFFHAND',
    'QUIVER_INCOMPATIBLE_MAINHAND',
    'DUAL_WIELD_UNAUTHORIZED',
    'MULTIPLE_FULL_REPLACEMENTS',
    'REPLACE_CONFLICTS_WITH_HARD_ACTION_CONDITION',
    'SCATTER_FORBIDDEN_CONFLICT',
  ]);
  for (const v of routeHolding.violations) {
    if (HARD_ROUTE_HOLDING_REJECT_CODES.has(v.code)) {
      blockingErrors.push({
        code: 'ROUTE_HOLDING_OR_REPLACEMENT_ILLEGAL',
        field: v.equipSlot === 'global' ? 'equippedUids' : `equippedUids.${v.equipSlot}`,
        detail: `${v.code}: ${v.detail}`,
      });
    }
  }

  // 2. Socket count legality, Q29 keystone jewel cap (max 2 distinct), and route-mismatch grayed items
  const activeKeystoneJewelIds: string[] = [];
  const duplicateKeystoneJewelIds: string[] = [];
  const overCapKeystoneJewelIds: string[] = [];
  const seenKeystoneJewelSet = new Set<string>();
  const inactiveRouteRestrictedItemUids: string[] = [];

  for (const eqSlot of HERO_10_ACTIVE_SLOTS) {
    const uid = eq[eqSlot];
    if (!uid) continue;
    const item = params.ledger[uid];
    if (!item) continue;

    const baseMeta = params.registry.byId.get(item.baseId)?.baseMeta;
    if (baseMeta && item.sockets.length > baseMeta.maxSockets) {
      blockingErrors.push({
        code: 'ILLEGAL_SOCKET_COUNT',
        field: `equippedUids.${eqSlot}`,
        detail: `Item "${uid}" has ${item.sockets.length} sockets, exceeding base "${item.baseId}" maxSockets=${baseMeta.maxSockets}`,
      });
    }

    const itemDef = params.registry.byId.get(item.defId);
    if (itemDef) {
      const routeTag = itemDef.tags.find(t => t.startsWith('route_only_'));
      if (routeTag && routeTag !== `route_only_${routeKey}`) {
        inactiveRouteRestrictedItemUids.push(uid);
        warnings.push(`GRAYED_ROUTE_MISMATCH:${uid}:${item.defId}:requires_${routeTag.slice('route_only_'.length)}`);
      }
    }

    if (item.quality !== 'runeword') {
      for (let sIdx = 0; sIdx < item.sockets.length; sIdx++) {
        const cUid = item.sockets[sIdx];
        if (!cUid) continue;
        const child = params.ledger[cUid];
        if (!child) continue;
        const cDef = params.registry.byId.get(child.defId);
        if (cDef?.tags.includes('keystone_jewel')) {
          if (seenKeystoneJewelSet.has(child.defId)) {
            duplicateKeystoneJewelIds.push(child.defId);
            warnings.push(`DUPLICATE_KEYSTONE_JEWEL:${child.defId}:socketed_in_${uid}`);
          } else if (activeKeystoneJewelIds.length >= MAX_ACTIVE_KEYSTONE_JEWELS_V3) {
            overCapKeystoneJewelIds.push(child.defId);
            blockingErrors.push({
              code: 'OVER_CAP_KEYSTONE_JEWELS_MAX_2',
              field: `equippedUids.${eqSlot}.sockets[${sIdx}]`,
              detail: `Cannot activate a 3rd distinct keystone jewel "${child.defId}" (Q29 max 2 active: ${activeKeystoneJewelIds.join(', ')})`,
            });
          } else {
            seenKeystoneJewelSet.add(child.defId);
            activeKeystoneJewelIds.push(child.defId);
          }
        }
      }
    }
  }

  // 3. Same-name Unique Ring second copy warning (CATALOG.md line 3)
  let duplicateUniqueRingDefId: string | null = null;
  const r1 = eq.ring_1 ? params.ledger[eq.ring_1] : undefined;
  const r2 = eq.ring_2 ? params.ledger[eq.ring_2] : undefined;
  if (r1 && r2 && r1.uid !== r2.uid && r1.quality === 'unique' && r2.quality === 'unique' && r1.defId === r2.defId) {
    duplicateUniqueRingDefId = r1.defId;
    warnings.push(`DUPLICATE_UNIQUE_RING_SECOND_MECH_INACTIVE:${r1.defId}`);
  }

  // 4. Mercenary equipment sub-family legality (`act1_rogue | act2_desert | act3_ironwolf | act5_barbarian`)
  const mercId: MercenaryArchetypeIdV3 = (params.slot.activeMercenaryId as MercenaryArchetypeIdV3) || 'act2_desert';
  const mercSpec = MERCENARY_ARCHETYPES_V3[mercId];
  if (mercSpec) {
    const mwUid = eq.merc_weapon;
    if (mwUid && params.ledger[mwUid]) {
      const mwBm = params.registry.byId.get(params.ledger[mwUid].baseId)?.baseMeta;
      if (!mwBm || (mwBm.slotGroup !== 'weapon_1h' && mwBm.slotGroup !== 'weapon_2h')) {
        blockingErrors.push({
          code: 'MERC_SLOT_INCOMPATIBLE',
          field: 'equippedUids.merc_weapon',
          detail: `Item "${mwUid}" is not a weapon for merc_weapon`,
        });
      } else if (!mercSpec.allowedWeaponFamilies.includes(mwBm.familyCode)) {
        blockingErrors.push({
          code: 'MERC_WEAPON_FAMILY_FORBIDDEN',
          field: 'equippedUids.merc_weapon',
          detail: `Mercenary "${mercId}" forbids weapon family ${mwBm.familyCode} (allowed: ${mercSpec.allowedWeaponFamilies.join(',')})`,
        });
      }
    }
    const moUid = eq.merc_off_hand;
    if (moUid && params.ledger[moUid]) {
      const moBm = params.registry.byId.get(params.ledger[moUid].baseId)?.baseMeta;
      if (!mercSpec.canEquipShield || moBm?.slotGroup !== 'shield') {
        blockingErrors.push({
          code: 'MERC_SHIELD_FORBIDDEN',
          field: 'equippedUids.merc_off_hand',
          detail: `Mercenary "${mercId}" cannot equip off-hand item "${moUid}" (${moBm?.slotGroup ?? 'unknown'})`,
        });
      }
    }
    const mhUid = eq.merc_helm;
    if (mhUid && params.ledger[mhUid]) {
      const mhBm = params.registry.byId.get(params.ledger[mhUid].baseId)?.baseMeta;
      if (mhBm?.slotGroup !== 'helm') {
        blockingErrors.push({
          code: 'MERC_SLOT_INCOMPATIBLE',
          field: 'equippedUids.merc_helm',
          detail: `Item "${mhUid}" is not a helm for merc_helm`,
        });
      }
    }
    const maUid = eq.merc_armor;
    if (maUid && params.ledger[maUid]) {
      const maBm = params.registry.byId.get(params.ledger[maUid].baseId)?.baseMeta;
      if (maBm?.slotGroup !== 'armor') {
        blockingErrors.push({
          code: 'MERC_SLOT_INCOMPATIBLE',
          field: 'equippedUids.merc_armor',
          detail: `Item "${maUid}" is not armor for merc_armor`,
        });
      }
    }
  }

  // 5. Active 10×4 Charm Matrix & Single-Sunder-Per-Element validation
  const placements = params.slot.activeCharmPlacements ?? [];
  if (placements.length > 0) {
    const bagSet = new Set(params.slot.bagUids);
    const occupiedCells = new Set<string>();
    const activeSunderElems = new Set<string>();

    placements.forEach((pl, idx) => {
      const cItem = params.ledger[pl.uid];
      if (!cItem || cItem.quality !== 'charm' || !bagSet.has(pl.uid)) {
        blockingErrors.push({
          code: 'CHARM_NOT_IN_BAG',
          field: `activeCharmPlacements[${idx}]`,
          detail: `Placed charm "${pl.uid}" must exist in character bag with quality="charm"`,
        });
        return;
      }
      const expectedHeight = getCharmHeightFromItemV3(cItem, params.registry);
      if (pl.height !== expectedHeight) {
        blockingErrors.push({
          code: 'CHARM_HEIGHT_MISMATCH',
          field: `activeCharmPlacements[${idx}].height`,
          detail: `Charm "${pl.uid}" requires height=${expectedHeight}, got ${pl.height}`,
        });
      }
      if (
        !Number.isInteger(pl.col) ||
        !Number.isInteger(pl.row) ||
        pl.col < 0 ||
        pl.col >= CHARM_GRID_COLS_V3 ||
        pl.row < 0 ||
        pl.row + pl.height > CHARM_GRID_ROWS_V3
      ) {
        blockingErrors.push({
          code: 'CHARM_OUT_OF_BOUNDS',
          field: `activeCharmPlacements[${idx}]`,
          detail: `Charm "${pl.uid}" at (col=${pl.col}, row=${pl.row}, h=${pl.height}) exceeds 10×4 charm matrix`,
        });
        return;
      }
      for (let r = pl.row; r < pl.row + pl.height; r++) {
        const key = `${pl.col}:${r}`;
        if (occupiedCells.has(key)) {
          blockingErrors.push({
            code: 'CHARM_CELL_OVERLAP',
            field: `activeCharmPlacements[${idx}]`,
            detail: `Charm "${pl.uid}" overlaps occupied cell (${pl.col}, ${r})`,
          });
        } else {
          occupiedCells.add(key);
        }
      }

      const cDef = params.registry.byId.get(cItem.defId);
      const sunderTag = cDef?.tags.find(t => t.startsWith('sunder_'));
      if (sunderTag) {
        if (activeSunderElems.has(sunderTag)) {
          blockingErrors.push({
            code: 'DUPLICATE_ELEMENT_SUNDER_CHARM',
            field: `activeCharmPlacements[${idx}]`,
            detail: `At most 1 sunder charm per element is allowed (${sunderTag} duplicated)`,
          });
        } else {
          activeSunderElems.add(sunderTag);
        }
      }
    });
  }

  return {
    valid: blockingErrors.length === 0,
    routeHolding,
    activeKeystoneJewelIds,
    duplicateKeystoneJewelIds,
    overCapKeystoneJewelIds,
    duplicateUniqueRingDefId,
    inactiveRouteRestrictedItemUids,
    warnings,
    blockingErrors,
  };
}

/**
 * Pure zero-side-effect preview of removing/stashing a charm (`CATALOG.md` line 72 & `UI.md` X09:
 * "挪出随身区立即失效，回仓前预览掉档与破免风险").
 */
export function previewCharmRemovalRiskV3(params: {
  snapshot: DomainSnapshotV3;
  slotId: string;
  charmUid: string;
  registry: DefinitionRegistryV3;
}): {
  wasActiveInCharmZone: boolean;
  occupiedCellsReleased: number;
  lostSunders: ElementV3[];
  resistanceDeltasPctPts: Record<ElementV3, number>;
  breakpointChanges: string[];
  softRankDeltas: { P: number; Q: number; T: number; U: number };
} {
  const beforeSheet: CompiledCharacterSheetV3 = compileCharacterSnapshotV3(
    params.snapshot,
    params.slotId,
    params.registry
  );

  const cloned = deepCloneV3(params.snapshot);
  const sl = cloned.slots[params.slotId];
  const prevPlacements = sl.activeCharmPlacements ?? [];
  const targetPl = prevPlacements.find(p => p.uid === params.charmUid);
  sl.activeCharmPlacements = prevPlacements.filter(p => p.uid !== params.charmUid);

  const afterSheet: CompiledCharacterSheetV3 = compileCharacterSnapshotV3(
    cloned,
    params.slotId,
    params.registry
  );

  const lostSunders: ElementV3[] = [];
  const resistanceDeltasPctPts = {} as Record<ElementV3, number>;
  for (const el of ELEMENT_ORDER_V3) {
    if (beforeSheet.activeSunders[el] && !afterSheet.activeSunders[el]) {
      lostSunders.push(el);
    }
    resistanceDeltasPctPts[el] =
      afterSheet.playerCaps.resistancesPctPts[el] - beforeSheet.playerCaps.resistancesPctPts[el];
  }

  const breakpointChanges: string[] = [];
  const iasF0 = calcActionFramesV3({
    driver: 'ias',
    speedPctPts: beforeSheet.speedsPctPts.ias,
    baseFrames: beforeSheet.mainHandWeapon.baseFrames,
  });
  const iasF1 = calcActionFramesV3({
    driver: 'ias',
    speedPctPts: afterSheet.speedsPctPts.ias,
    baseFrames: afterSheet.mainHandWeapon.baseFrames,
  });
  if (iasF1 > iasF0) breakpointChanges.push(`IAS_DROP:${iasF0}F->${iasF1}F`);

  const fcrF0 = calcActionFramesV3({
    driver: 'fcr_normal',
    speedPctPts: beforeSheet.speedsPctPts.fcr,
  });
  const fcrF1 = calcActionFramesV3({
    driver: 'fcr_normal',
    speedPctPts: afterSheet.speedsPctPts.fcr,
  });
  if (fcrF1 > fcrF0) breakpointChanges.push(`FCR_DROP:${fcrF0}F->${fcrF1}F`);

  const fhrF0 = calcFhrFramesV3(beforeSheet.speedsPctPts.fhr);
  const fhrF1 = calcFhrFramesV3(afterSheet.speedsPctPts.fhr);
  if (fhrF1 > fhrF0) breakpointChanges.push(`FHR_DROP:${fhrF0}F->${fhrF1}F`);

  const fbrF0 = calcFbrFramesV3(beforeSheet.speedsPctPts.fbr);
  const fbrF1 = calcFbrFramesV3(afterSheet.speedsPctPts.fbr);
  if (fbrF1 > fbrF0) breakpointChanges.push(`FBR_DROP:${fbrF0}F->${fbrF1}F`);

  return {
    wasActiveInCharmZone: Boolean(targetPl),
    occupiedCellsReleased: targetPl ? targetPl.height : 0,
    lostSunders,
    resistanceDeltasPctPts,
    breakpointChanges,
    softRankDeltas: {
      P: afterSheet.primaryTree.slots.P.effectiveSlvl - beforeSheet.primaryTree.slots.P.effectiveSlvl,
      Q: afterSheet.primaryTree.slots.Q.effectiveSlvl - beforeSheet.primaryTree.slots.Q.effectiveSlvl,
      T: afterSheet.primaryTree.slots.T.effectiveSlvl - beforeSheet.primaryTree.slots.T.effectiveSlvl,
      U: afterSheet.primaryTree.slots.U.effectiveSlvl - beforeSheet.primaryTree.slots.U.effectiveSlvl,
    },
  };
}

// ==================== Durability Wear (`1 per 100 uses`), U38 Indestructible & Ethereal Repair Rule ====================

export function isItemIndestructibleV3(
  item: ItemInstanceV3,
  ledger: Readonly<Record<string, ItemInstanceV3>>,
  registry: DefinitionRegistryV3
): boolean {
  const checkDef = (defId: string): boolean => {
    const def = registry.byId.get(defId);
    return Boolean(def?.effects.some(e => e.key === 'indestructible' && e.normalizedValue > 0));
  };
  if (checkDef(item.defId) || checkDef(item.baseId)) return true;
  for (const r of [...item.implicit, ...item.fixed, ...item.rolls]) {
    if (checkDef(r.affixDefId)) return true;
  }
  if (item.quality !== 'runeword') {
    for (const cUid of item.sockets) {
      if (cUid && ledger[cUid] && checkDef(ledger[cUid].defId)) return true;
    }
  }
  return false;
}

/**
 * Applies deterministic durability wear (`ECONOMY.md` line 18: "耐久普通100无形50，每100次有效动作或受击耗1，归零禁用并预警；无形不可修除非不朽").
 */
export function applyItemDurabilityUsesV3(params: {
  item: ItemInstanceV3;
  usesCount: number;
  ledger: Readonly<Record<string, ItemInstanceV3>>;
  registry: DefinitionRegistryV3;
}): {
  durabilityLost: number;
  remainingDurability: number | null;
  brokenNow: boolean;
  lowDurabilityWarning: boolean;
  protectedByIndestructible: boolean;
} {
  const { item } = params;
  if (!item.durability) {
    return {
      durabilityLost: 0,
      remainingDurability: null,
      brokenNow: false,
      lowDurabilityWarning: false,
      protectedByIndestructible: false,
    };
  }
  if (isItemIndestructibleV3(item, params.ledger, params.registry)) {
    return {
      durabilityLost: 0,
      remainingDurability: item.durability.current,
      brokenNow: false,
      lowDurabilityWarning: false,
      protectedByIndestructible: true,
    };
  }
  const loss = Math.floor(Math.max(0, params.usesCount) / 100);
  const prev = item.durability.current;
  const next = Math.max(0, prev - loss);
  item.durability = { current: next, max: item.durability.max };
  return {
    durabilityLost: prev - next,
    remainingDurability: next,
    brokenNow: prev > 0 && next === 0,
    lowDurabilityWarning: next > 0 && next <= Math.ceil(item.durability.max * 0.15),
    protectedByIndestructible: false,
  };
}

export function repairItemDurabilityV3(params: {
  item: ItemInstanceV3;
  ledger: Readonly<Record<string, ItemInstanceV3>>;
  registry: DefinitionRegistryV3;
}): { ok: true; repairedPoints: number } | { ok: false; reason: 'NO_DURABILITY' | 'ETHEREAL_UNREPAIRABLE' } {
  const { item } = params;
  if (!item.durability) return { ok: false, reason: 'NO_DURABILITY' };
  if (item.flags.ethereal && !isItemIndestructibleV3(item, params.ledger, params.registry)) {
    return { ok: false, reason: 'ETHEREAL_UNREPAIRABLE' };
  }
  const diff = Math.max(0, item.durability.max - item.durability.current);
  item.durability = { current: item.durability.max, max: item.durability.max };
  return { ok: true, repairedPoints: diff };
}

// ==================== Protection-First Loot Filter (`Q14`, `Q79`, `ECONOMY.md` line 48) ====================

export type LootProtectionReasonV3 =
  | 'LOCKED'
  | 'REFERENCED_BY_LOADOUT'
  | 'UNCOLLECTED_FIRST_GRAIL_KEY'
  | 'TRACKED_TARGET'
  | 'MONSTER_INFREQUENT'
  | 'ENDGAME_LIMITED'
  | 'HAS_NATURAL_T0'
  | 'HAS_BLUE_EXCLUSIVE_EXTREME'
  | 'HIGH_RUNE_GTE_23'
  | 'ETHEREAL_SUPERIOR_OR_TARGET_SOCKET_BASE'
  | 'HIGH_FP_RARE_WITH_OPEN_SLOT';

export interface UserLootFilterRuleV3 {
  ruleId: string;
  matchQualities?: readonly ItemQualityV3[];
  matchFamilyCodes?: readonly string[];
  matchAffixIds?: readonly string[];
  maxBestAffixTierNumber?: number; // e.g. keep if item has any roll with tier <= 2 (T2/T1/T0)
  minBestAffixTierNumber?: number; // e.g. salvage if worst/all rolls have tier >= 5
  action: 'keep' | 'salvage';
}

export interface LootFilterEvaluationContextV3 {
  unlockedGrailKeys: ReadonlySet<string>;
  loadoutReferencedUids: ReadonlySet<string>;
  trackedTargetDefId?: string | null;
  targetSocketCountsByFamily?: Readonly<Record<string, readonly number[]>>;
  mode: 'novice' | 'advanced' | 'disabled';
  userOrderedRules?: readonly UserLootFilterRuleV3[];
}

export interface LootFilterDecisionV3 {
  action: 'keep' | 'salvage';
  isProtected: boolean;
  protectionReasons: LootProtectionReasonV3[];
  matchedRuleId: string | null;
}

const VALID_397_GRAIL_KEY_SET = new Set(GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey));
const MI_ID_SET = new Set(ALL_34_MIS_V3.map(m => m.id));
const ENDGAME_LIMITED_ID_SET = new Set([
  ...ENDGAME_3_RELICS_V3.map(r => r.id),
  ...ALL_6_SUNDER_CHARMS_V3.map(s => s.id),
  ...ALL_34_MIS_V3.filter(m => m.stage === 'E').map(m => m.id),
]);

/**
 * Evaluates loot retention/salvage with strict `Q14` & `Q79` protection-first priority:
 * "过滤按锁/方案/首次键/目标/MI/限定/T0/独占蓝/符文≥23/无形超强或目标孔/黄FP≥24且有空位优先保留，
 *  再读用户有序首命中规则，未知保留。新手仅自动拆非保护非目标普通无孔白，进阶按标签与档".
 */
export function evaluateLootFilterDecisionV3(
  item: ItemInstanceV3,
  ctx: LootFilterEvaluationContextV3,
  registry: DefinitionRegistryV3
): LootFilterDecisionV3 {
  const protectionReasons: LootProtectionReasonV3[] = [];
  const baseMeta = registry.byId.get(item.baseId)?.baseMeta;
  const familyCode = baseMeta?.familyCode ?? '';

  // 1. Locked
  if (item.flags.locked) protectionReasons.push('LOCKED');
  // 2. Loadout referenced
  if (ctx.loadoutReferencedUids.has(item.uid)) protectionReasons.push('REFERENCED_BY_LOADOUT');
  // 3. First-time uncollected Grail fixed key
  if (VALID_397_GRAIL_KEY_SET.has(item.defId) && !ctx.unlockedGrailKeys.has(item.defId)) {
    protectionReasons.push('UNCOLLECTED_FIRST_GRAIL_KEY');
  }
  // 4. Tracked target
  if (
    ctx.trackedTargetDefId &&
    (item.defId === ctx.trackedTargetDefId || item.baseId === ctx.trackedTargetDefId || familyCode === ctx.trackedTargetDefId)
  ) {
    protectionReasons.push('TRACKED_TARGET');
  }
  // 5. Monster Infrequent
  if (MI_ID_SET.has(item.defId)) protectionReasons.push('MONSTER_INFREQUENT');
  // 6. Endgame Limited
  if (ENDGAME_LIMITED_ID_SET.has(item.defId)) protectionReasons.push('ENDGAME_LIMITED');
  // 7. Natural ★T0
  if (item.rolls.some(r => r.tier === 0 && r.natural)) protectionReasons.push('HAS_NATURAL_T0');
  // 8. Blue-exclusive extreme (`a23.1..6`, Q14)
  if (item.rolls.some(r => AFFIX_BY_ID_V3[r.affixDefId]?.magicOnlyExtreme)) {
    protectionReasons.push('HAS_BLUE_EXCLUSIVE_EXTREME');
  }
  // 9. Rune >= 23
  if (item.quality === 'rune') {
    const rn = ALL_33_RUNES_V3.find(r => r.id === item.defId);
    if (rn && rn.runeNumber >= 23) protectionReasons.push('HIGH_RUNE_GTE_23');
  }
  // 10. Ethereal / Superior / Target-Socket white/grey base
  const isWhiteOrGreyBase = item.quality === 'normal' || item.quality === 'superior';
  const targetSocs = ctx.targetSocketCountsByFamily?.[familyCode] ?? [];
  if (
    isWhiteOrGreyBase &&
    (item.quality === 'superior' ||
      Boolean(item.flags.ethereal) ||
      (item.sockets.length > 0 && targetSocs.includes(item.sockets.length)))
  ) {
    protectionReasons.push('ETHEREAL_SUPERIOR_OR_TARGET_SOCKET_BASE');
  }
  // 11. Rare with FP >= 24 and open affix slot (< 6 rolls)
  if (item.quality === 'rare' && item.fp >= 24 && item.rolls.length < 6) {
    protectionReasons.push('HIGH_FP_RARE_WITH_OPEN_SLOT');
  }

  if (protectionReasons.length > 0) {
    return {
      action: 'keep',
      isProtected: true,
      protectionReasons,
      matchedRuleId: null,
    };
  }

  if (ctx.mode === 'disabled') {
    return {
      action: 'keep',
      isProtected: false,
      protectionReasons: [],
      matchedRuleId: null,
    };
  }

  // Novice mode: ONLY auto-salvages unprotected, non-target, 0-socket normal white items
  if (ctx.mode === 'novice') {
    if (item.quality === 'normal' && item.sockets.length === 0 && !item.flags.ethereal) {
      return {
        action: 'salvage',
        isProtected: false,
        protectionReasons: [],
        matchedRuleId: 'novice_auto_salvage_unsocketed_white',
      };
    }
    return {
      action: 'keep',
      isProtected: false,
      protectionReasons: [],
      matchedRuleId: null,
    };
  }

  // Advanced mode: user ordered first-hit rule; unmatched defaults to keep ("未知保留")
  for (const rule of ctx.userOrderedRules ?? []) {
    if (rule.matchQualities && !rule.matchQualities.includes(item.quality)) continue;
    if (rule.matchFamilyCodes && !rule.matchFamilyCodes.includes(familyCode)) continue;
    if (
      rule.matchAffixIds &&
      !rule.matchAffixIds.some(aid => item.rolls.some(r => r.affixDefId === aid))
    ) {
      continue;
    }
    if (rule.maxBestAffixTierNumber !== undefined) {
      if (!item.rolls.some(r => r.tier <= rule.maxBestAffixTierNumber!)) continue;
    }
    if (rule.minBestAffixTierNumber !== undefined) {
      if (item.rolls.length === 0 || !item.rolls.every(r => r.tier >= rule.minBestAffixTierNumber!)) continue;
    }
    return {
      action: rule.action,
      isProtected: false,
      protectionReasons: [],
      matchedRuleId: rule.ruleId,
    };
  }

  return {
    action: 'keep',
    isProtected: false,
    protectionReasons: [],
    matchedRuleId: null,
  };
}
