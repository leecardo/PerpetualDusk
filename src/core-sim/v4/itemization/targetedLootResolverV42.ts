/**
 * PerpetualDusk V4.2 · Targeted MI Drops, Per-MI Soft Pity, Specialty Material Biases & G4 Gems
 * Pure Zero-DOM, Zero-Host-Dependency module; re-exports realmRewardsV42 for callers.
 */

import {
  GEM_COLORS_V41,
  RUNE_IDS_V41,
  type ClassIdV4,
  type DifficultyTierV4,
  type EquipmentInstanceV41,
  type GemGradeV41,
  type GemIdV41,
  type GrailDomainLedgerV41,
  type JewelInstanceV41,
  type LootPityProgressV41,
  type RelicInstanceV41,
  type RngFourStreamsStateV4,
  type RuneIdV41,
  type WaveLootContextV42,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { resolveV46SpecialMaterialsV46 } from './affixesThreatAndTriMasteryV46.js';
import { getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  getEndgameCatalogEntryByIdV41,
  type UnifiedEndgameCatalogEntryV41,
} from './catalogUniquesAndSetsV41.js';
import {
  ALL_18_UNIQUE_FACET_JEWELS_V41,
  instantiateUniqueFacetJewelV41,
  rollRareJewelV41,
} from './gemsAndJewelsV41.js';
import { instantiateEquipmentDropV41, updateGrailForDropV41 } from './lootPipelineV41.js';
import {
  collectOwnedUniqueFacetFamiliesV42,
  recordCollectedSunderElementV42,
  resolveGuaranteedRealmRewardsV42,
} from './realmRewardsV42.js';
import {
  ALL_RELIC_DEFINITIONS_V41,
  instantiateRelicByDefIdV41,
  type RelicCatalogDefinitionV41,
} from './relicSatchelAndSunderV41.js';
import { ALL_24_RUNES_V41 } from './runesV41.js';

export * from './realmRewardsV42.js';

export const NAMED_MI_BASE_POOL_CHANCE_V42 = 0.015 as const;
export const MI_TARGET_LOCK_BRANCH_THRESHOLD_V42 = 0.85 as const;
export const MI_SOFT_PITY_MAX_MULT_V42 = 2.8 as const;
export const MI_DISCOVERED_REPEAT_DAMPENER_V42 = 0.65 as const;
export const NATURAL_SUNDER_RELIC_WEIGHT_V42 = 0.05 as const;

const DIFF_RANK_V42: Readonly<Record<DifficultyTierV4, number>> = Object.freeze({
  normal: 1, nightmare: 2, hell: 3, torment: 4,
});

const SUMMON_CONSTRUCT_RELIC_IDS_V42 = new Set<string>([
  'v41_relic_grand_command',
  'v41_relic_grand_summon_pack',
  'v41_relic_grand_construct_clock',
]);

function clampNonNegInt(v?: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function posMult(v?: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 1;
}

export function computeMiSoftPityMultV42(missCount: number): number {
  const n = Math.max(0, Math.floor(Number.isFinite(missCount) ? missCount : 0));
  if (n === 0) return 1;
  const raw = 1 + n * 0.035 + Math.max(0, n - 10) * 0.075;
  return Math.min(MI_SOFT_PITY_MAX_MULT_V42, Math.round(raw * 10000) / 10000);
}

export function computeMiPoolEntryChanceV42(
  missCount: number,
  miDropMult = 1,
  baseChance: number = NAMED_MI_BASE_POOL_CHANCE_V42,
  alreadyDiscovered = false,
): number {
  const pityOrRepeatMult = alreadyDiscovered ? MI_DISCOVERED_REPEAT_DAMPENER_V42 : computeMiSoftPityMultV42(missCount);
  return Math.min(1, baseChance * posMult(miDropMult) * pityOrRepeatMult);
}

export function isMiCatalogEntryEligibleV42(
  entry: UnifiedEndgameCatalogEntryV41 | undefined,
  difficulty: DifficultyTierV4,
  areaLevel: number,
): entry is UnifiedEndgameCatalogEntryV41 {
  if (!entry || entry.rarity !== 'monster_infrequent') return false;
  return DIFF_RANK_V42[entry.minDifficulty] <= DIFF_RANK_V42[difficulty] && entry.minAreaLevel <= areaLevel;
}

export function selectTargetedMiCatalogEntryV42(
  targetEntry: UnifiedEndgameCatalogEntryV41,
  allEligibleMis: readonly UnifiedEndgameCatalogEntryV41[],
  branchRoll01: number,
  fallbackRoll01: number,
): {
  readonly entry: UnifiedEndgameCatalogEntryV41;
  readonly branch: 'targeted' | 'fallback_pool';
  readonly fellBackToSameTarget: boolean;
} {
  if (branchRoll01 < MI_TARGET_LOCK_BRANCH_THRESHOLD_V42) {
    return { entry: targetEntry, branch: 'targeted', fellBackToSameTarget: false };
  }
  const pool = allEligibleMis.length > 0 ? allEligibleMis : [targetEntry];
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(fallbackRoll01 * pool.length)));
  const picked = pool[idx];
  return { entry: picked, branch: 'fallback_pool', fellBackToSameTarget: picked.catalogId === targetEntry.catalogId };
}

export function updateMiMissCountsAfterWaveV42(
  prevMissCounts: Readonly<Record<string, number>> | undefined,
  eligibleTargetIds: readonly string[],
  obtainedMiIds: ReadonlySet<string>,
): Readonly<Record<string, number>> | undefined {
  if (!prevMissCounts && eligibleTargetIds.length === 0 && obtainedMiIds.size === 0) return undefined;
  const next: Record<string, number> = { ...(prevMissCounts ?? {}) };
  let changed = false;
  for (const id of obtainedMiIds) {
    if (next[id] !== 0) {
      next[id] = 0;
      changed = true;
    }
  }
  for (const id of eligibleTargetIds) {
    if (!obtainedMiIds.has(id)) {
      next[id] = (prevMissCounts?.[id] ?? 0) + 1;
      changed = true;
    }
  }
  if (!changed && !prevMissCounts) return undefined;
  return Object.freeze(next);
}

export function rollTargetedNamedMiDropsV42(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly nextItemSequence: number;
  readonly lootProgress: LootPityProgressV41;
  readonly grail: GrailDomainLedgerV41;
  readonly namedMiCatalogIds?: readonly string[];
  readonly miDropMult?: number;
  readonly tormentTier?: 0 | 1 | 2 | 3;
  readonly baseChance?: number;
  readonly otherObtainedMiIds?: readonly string[];
}): {
  readonly items: readonly EquipmentInstanceV41[];
  readonly eligibleTargetIds: readonly string[];
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextItemSequence: number;
  readonly nextLootProgress: LootPityProgressV41;
  readonly nextGrail: GrailDomainLedgerV41;
} {
  const alvl = Math.max(1, Math.min(99, Math.floor(params.areaLevel)));
  const seen = new Set<string>();
  const eligibleTargets: UnifiedEndgameCatalogEntryV41[] = [];
  for (const id of params.namedMiCatalogIds ?? []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = getEndgameCatalogEntryByIdV41(id);
    if (isMiCatalogEntryEligibleV42(entry, params.difficulty, alvl)) eligibleTargets.push(entry);
  }
  const obtainedMiIds = new Set<string>(params.otherObtainedMiIds ?? []);
  const prevMissCounts = params.lootProgress.miMissCounts;
  if (eligibleTargets.length === 0) {
    const nextMiMiss = updateMiMissCountsAfterWaveV42(prevMissCounts, [], obtainedMiIds);
    return {
      items: [], eligibleTargetIds: [], nextRng: params.rngStreams, nextItemSequence: params.nextItemSequence,
      nextLootProgress: nextMiMiss ? { ...params.lootProgress, miMissCounts: nextMiMiss } : params.lootProgress,
      nextGrail: params.grail,
    };
  }

  let rng = params.rngStreams;
  const pull = (): number => {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };
  const allEligibleMis = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((c) =>
    isMiCatalogEntryEligibleV42(c, params.difficulty, alvl),
  );
  const items: EquipmentInstanceV41[] = [];
  let seq = params.nextItemSequence;
  let grail = params.grail;

  for (const target of eligibleTargets) {
    const isDiscovered = grail.discoveredCatalogIds.includes(target.catalogId) || obtainedMiIds.has(target.catalogId);
    const entryChance = computeMiPoolEntryChanceV42(
      prevMissCounts?.[target.catalogId] ?? 0, params.miDropMult, params.baseChance, isDiscovered,
    );
    if (pull() >= entryChance) continue;
    const branchRoll = pull();
    const fallbackRoll = branchRoll < MI_TARGET_LOCK_BRANCH_THRESHOLD_V42 ? 0 : pull();
    const sel = selectTargetedMiCatalogEntryV42(target, allEligibleMis, branchRoll, fallbackRoll);
    const base = getFormalBaseByIdV41(sel.entry.baseId)!;
    seq += 1;
    const item = instantiateEquipmentDropV41({
      difficulty: params.difficulty, alvl, seq, rarity: 'monster_infrequent', base, catalogEntry: sel.entry, pull,
      tormentTier: params.tormentTier, miDropMult: params.miDropMult,
    });
    items.push(item);
    obtainedMiIds.add(sel.entry.catalogId);
    grail = updateGrailForDropV41(grail, item);
  }

  const eligibleTargetIds = eligibleTargets.map((t) => t.catalogId);
  const nextMiMiss = updateMiMissCountsAfterWaveV42(prevMissCounts, eligibleTargetIds, obtainedMiIds);
  return {
    items, eligibleTargetIds, nextRng: rng, nextItemSequence: seq,
    nextLootProgress: nextMiMiss ? { ...params.lootProgress, miMissCounts: nextMiMiss } : params.lootProgress,
    nextGrail: grail,
  };
}

export interface NormalizedMaterialWeightsV42 {
  readonly rune: number;
  readonly relic: number;
  readonly rareJewel: number;
  readonly uniqueFacet: number;
  readonly gem: number;
  readonly rawTotal: number;
}

export function computeNormalizedMaterialWeightsV42(params: {
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly specialtyBias?: WaveLootContextV42['specialtyBias'];
}): NormalizedMaterialWeightsV42 {
  const alvl = Math.max(1, Math.min(99, Math.floor(params.areaLevel)));
  const endgame = params.difficulty === 'hell' || params.difficulty === 'torment';
  const bias = params.specialtyBias;
  const hasRelic = alvl >= 5 && ALL_RELIC_DEFINITIONS_V41.some((r) => r.reqLevel <= alvl && (!r.isSunderRelic || endgame));
  const rawRune = 0.22 * posMult(bias?.runeMult);
  const rawRelic = hasRelic ? 0.05 * posMult(bias?.relicWeightMult) : 0;
  const rawRareJewel = alvl >= 24 ? 0.05 * posMult(bias?.jewelWeightMult) : 0;
  const rawFacet = endgame && alvl >= 54 ? 0.02 * posMult(bias?.facetWeightMult) : 0;
  const rawGem = 0.66 * posMult(bias?.gemMult);
  const rawTotal = rawRune + rawRelic + rawRareJewel + rawFacet + rawGem;
  return {
    rune: rawRune / rawTotal, relic: rawRelic / rawTotal, rareJewel: rawRareJewel / rawTotal,
    uniqueFacet: rawFacet / rawTotal, gem: rawGem / rawTotal, rawTotal,
  };
}

export function matchesRelicFilterV42(
  def: RelicCatalogDefinitionV41,
  filter?: NonNullable<WaveLootContextV42['specialtyBias']>['relicFilter'],
): boolean {
  if (!filter || filter === 'all') return true;
  if (filter === 'small_only') return def.size === 1;
  if (filter === 'skiller_only') return Boolean(def.payload.classPrimarySkills);
  return SUMMON_CONSTRUCT_RELIC_IDS_V42.has(def.relicDefId);
}

export function rollGemGradeV42(params: {
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly allowG4Gem?: boolean;
  readonly gradeRoll01: number;
}): GemGradeV41 {
  const endgame = params.difficulty === 'hell' || params.difficulty === 'torment';
  if (endgame && (params.areaLevel >= 80 || params.allowG4Gem === true)) {
    return params.gradeRoll01 < (params.allowG4Gem === true ? 0.45 : 0.25) ? 4 : 3;
  }
  return params.areaLevel >= 52 ? 3 : params.areaLevel >= 22 ? 2 : 1;
}

export function rollSingleRuneDropV42(params: {
  readonly areaLevel: number;
  readonly maxOrdCap?: number;
  readonly highRuneMissCount: number;
  readonly allowHighPity: boolean;
  readonly sample01: number;
}): { readonly runeId: RuneIdV41; readonly pickedIdx: number; readonly nextHighRuneMissCount: number } {
  const eligibleRuneCount = ALL_24_RUNES_V41.filter((r) => r.reqLevel <= params.areaLevel + 2).length;
  const alvlCap = Math.min(RUNE_IDS_V41.length, Math.max(1, eligibleRuneCount));
  const maxRuneOrd =
    typeof params.maxOrdCap === 'number' && params.maxOrdCap >= 1
      ? Math.min(alvlCap, Math.floor(params.maxOrdCap))
      : alvlCap;
  const forceHighPity = params.allowHighPity && maxRuneOrd >= 17 && params.highRuneMissCount + 1 >= 45;
  const u = Math.pow(params.sample01, 3.1), split = 16 / maxRuneOrd;
  const pickedIdx = maxRuneOrd > 16 && (forceHighPity || u >= split)
    ? 16 + Math.floor(Math.pow(forceHighPity ? params.sample01 : (u - split) / (1 - split), 2.3) * (maxRuneOrd - 16))
    : Math.floor(u * maxRuneOrd);
  const clampedIdx = Math.min(RUNE_IDS_V41.length - 1, Math.max(0, pickedIdx));
  const nextHighRuneMissCount =
    clampedIdx >= 16 ? 0 : params.allowHighPity ? params.highRuneMissCount + 1 : params.highRuneMissCount;
  return { runeId: RUNE_IDS_V41[clampedIdx], pickedIdx: clampedIdx, nextHighRuneMissCount };
}

function pickWeightedRelicDefV42(
  pool: readonly RelicCatalogDefinitionV41[],
  sample01: number,
  bias?: WaveLootContextV42['specialtyBias'],
): RelicCatalogDefinitionV41 {
  const filter = bias?.relicFilter;
  const hasTilt = Boolean(filter && filter !== 'all');
  const tilt = hasTilt ? Math.max(3.5, posMult(bias?.relicWeightMult)) : 1;
  const weights = pool.map((def) => {
    const baseW = def.isSunderRelic ? NATURAL_SUNDER_RELIC_WEIGHT_V42 : 1;
    return hasTilt && matchesRelicFilterV42(def, filter) ? baseW * tilt : baseW;
  });
  const totalW = weights.reduce((a, w) => a + w, 0);
  let cur = sample01 * totalW;
  for (let i = 0; i < pool.length; i++) {
    cur -= weights[i];
    if (cur <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function resolveMaterialDropV42(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly uid: string;
  readonly lootProgress: LootPityProgressV41;
  readonly runes: Readonly<Record<string, number>>;
  readonly gems: Readonly<Record<string, number>>;
  readonly jewels: readonly JewelInstanceV41[];
  readonly relics?: readonly RelicInstanceV41[];
  readonly specialtyBias?: WaveLootContextV42['specialtyBias'];
}): {
  readonly primaryKind: 'rune' | 'relic' | 'rareJewel' | 'uniqueFacet' | 'gem';
  readonly extraRuneId: RuneIdV41 | null;
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextLootProgress: LootPityProgressV41;
  readonly nextRunes: Readonly<Record<string, number>>;
  readonly nextGems: Readonly<Record<string, number>>;
  readonly nextJewels: readonly JewelInstanceV41[];
  readonly nextRelics?: readonly RelicInstanceV41[];
} {
  const alvl = Math.max(1, Math.min(99, Math.floor(params.areaLevel)));
  const endgame = params.difficulty === 'hell' || params.difficulty === 'torment';
  const bias = params.specialtyBias;
  const w = computeNormalizedMaterialWeightsV42({ difficulty: params.difficulty, areaLevel: alvl, specialtyBias: bias });
  const kindDraw = drawFloat01V4(params.rngStreams, 'lootAndForge');
  const valDraw = drawFloat01V4(kindDraw.streams, 'lootAndForge');
  let rng = valDraw.streams;
  let nextLootProgress = params.lootProgress;
  let nextRunes = params.runes;
  let nextGems = params.gems;
  let nextJewels = params.jewels;
  let nextRelics = params.relics;
  let primaryKind: 'rune' | 'relic' | 'rareJewel' | 'uniqueFacet' | 'gem' = 'gem';

  if (kindDraw.value < w.rune) {
    primaryKind = 'rune';
    const r = rollSingleRuneDropV42({
      areaLevel: alvl, highRuneMissCount: nextLootProgress.highRuneMissCount, allowHighPity: true, sample01: valDraw.value,
    });
    nextRunes = { ...nextRunes, [r.runeId]: (nextRunes[r.runeId] ?? 0) + 1 };
    nextLootProgress = { ...nextLootProgress, highRuneMissCount: r.nextHighRuneMissCount };
  } else if (kindDraw.value < w.rune + w.relic) {
    primaryKind = 'relic';
    const pool = ALL_RELIC_DEFINITIONS_V41.filter((r) => r.reqLevel <= alvl && (!r.isSunderRelic || endgame));
    const relic = instantiateRelicByDefIdV41(pickWeightedRelicDefV42(pool, valDraw.value, bias).relicDefId, params.uid);
    nextRelics = [...(nextRelics ?? []), relic];
    if (relic.isSunderRelic && relic.payload.sunderElement) {
      nextLootProgress = recordCollectedSunderElementV42(nextLootProgress, relic.payload.sunderElement);
    }
  } else if (kindDraw.value < w.rune + w.relic + w.rareJewel) {
    primaryKind = 'rareJewel';
    const rolled = rollRareJewelV41({ rngStreams: rng, jewelUid: params.uid, itemLevel: alvl });
    rng = rolled.nextRng;
    nextJewels = [...nextJewels, rolled.jewel];
  } else if (kindDraw.value < w.rune + w.relic + w.rareJewel + w.uniqueFacet) {
    primaryKind = 'uniqueFacet';
    const fLen = ALL_18_UNIQUE_FACET_JEWELS_V41.length;
    const def = ALL_18_UNIQUE_FACET_JEWELS_V41[Math.min(fLen - 1, Math.floor(valDraw.value * fLen))];
    nextJewels = [...nextJewels, instantiateUniqueFacetJewelV41(def.facetDefId, params.uid)];
  } else {
    const color = GEM_COLORS_V41[Math.floor(valDraw.value * GEM_COLORS_V41.length) % GEM_COLORS_V41.length];
    let gradeRoll01 = 1;
    if (endgame && (alvl >= 80 || bias?.allowG4Gem === true)) {
      const gDraw = drawFloat01V4(rng, 'lootAndForge');
      rng = gDraw.streams;
      gradeRoll01 = gDraw.value;
    }
    const grade = rollGemGradeV42({ difficulty: params.difficulty, areaLevel: alvl, allowG4Gem: bias?.allowG4Gem, gradeRoll01 });
    const gid: GemIdV41 = `gem_${color}_g${grade}`;
    nextGems = { ...nextGems, [gid]: (nextGems[gid] ?? 0) + 1 };
  }

  let extraRuneId: RuneIdV41 | null = null;
  if (bias?.extraRuneRoll === true) {
    const extraDraw = drawFloat01V4(rng, 'lootAndForge');
    rng = extraDraw.streams;
    const extra = rollSingleRuneDropV42({
      areaLevel: alvl, maxOrdCap: bias.runeMaxOrd ?? 18,
      highRuneMissCount: nextLootProgress.highRuneMissCount, allowHighPity: false, sample01: extraDraw.value,
    });
    extraRuneId = extra.runeId;
    nextRunes = { ...nextRunes, [extra.runeId]: (nextRunes[extra.runeId] ?? 0) + 1 };
    if (extra.nextHighRuneMissCount !== nextLootProgress.highRuneMissCount) {
      nextLootProgress = { ...nextLootProgress, highRuneMissCount: extra.nextHighRuneMissCount };
    }
  }
  return { primaryKind, extraRuneId, nextRng: rng, nextLootProgress, nextRunes, nextGems, nextJewels, nextRelics };
}

export function resolveWaveCurrenciesV42(params: {
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly goldGain: number;
  readonly dustGain?: number;
  readonly shardGain?: number;
  readonly emberGain?: number;
  readonly lootContextV42: WaveLootContextV42;
  readonly rngStreams: RngFourStreamsStateV4;
}): {
  readonly goldGain: number;
  readonly dustGain: number;
  readonly shardGain: number;
  readonly emberGain: number;
  readonly miasmaGain: number;
  readonly sigilGain: number;
  readonly nextRng: RngFourStreamsStateV4;
} {
  const ctx = params.lootContextV42;
  const bias = ctx.specialtyBias;
  const goldGain = Math.round(clampNonNegInt(params.goldGain) * posMult(bias?.goldMult));
  const dustGain = Math.round(clampNonNegInt(params.dustGain) * posMult(bias?.dustMult));
  const shardGain = Math.round(clampNonNegInt(params.shardGain) * posMult(bias?.shardMult));
  let rng = params.rngStreams;

  if (ctx.sourceKind === 'realm') {
    const guaranteed =
      ctx.realmKind === 'wt3_pinnacle' && ctx.paymentKind === 'embers'
        ? 0
        : clampNonNegInt(ctx.guaranteedRealmReward?.bonusEmbers);
    const sp = resolveV46SpecialMaterialsV46({ difficulty: params.difficulty, lootContextV42: ctx, rngStreams: rng });
    return { goldGain, dustGain, shardGain, emberGain: guaranteed, miasmaGain: sp.miasmaGain, sigilGain: sp.sigilGain, nextRng: sp.nextRng };
  }
  const fixedEmber = Math.max(clampNonNegInt(params.emberGain), clampNonNegInt(ctx.guaranteedRealmReward?.bonusEmbers));
  let randomEmber = 0;
  const endgame = params.difficulty === 'hell' || params.difficulty === 'torment';
  if (fixedEmber === 0 && endgame && params.areaLevel >= 60 && ctx.wsBonusMult !== undefined && ctx.wsBonusMult > 0) {
    const chance = Math.min(0.25, (ctx.waypointId === 'wp_a4_river' ? 0.04 : 0.015) * posMult(ctx.wsBonusMult));
    const draw = drawFloat01V4(rng, 'lootAndForge');
    rng = draw.streams;
    if (draw.value < chance) randomEmber = 1;
  }
  const sp = resolveV46SpecialMaterialsV46({ difficulty: params.difficulty, lootContextV42: ctx, rngStreams: rng });
  return { goldGain, dustGain, shardGain, emberGain: fixedEmber + randomEmber, miasmaGain: sp.miasmaGain, sigilGain: sp.sigilGain, nextRng: sp.nextRng };
}

export function applySettleWaveLootV42Tail(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly difficulty: DifficultyTierV4;
  readonly classId: ClassIdV4;
  readonly areaLevel: number;
  readonly uid: string;
  readonly nextItemSequence: number;
  readonly lootProgress: LootPityProgressV41;
  readonly grail: GrailDomainLedgerV41;
  readonly rollMaterialDrop: boolean;
  readonly goldGain: number;
  readonly dustGain?: number;
  readonly shardGain?: number;
  readonly emberGain?: number;
  readonly otherObtainedMiIds: readonly string[];
  readonly runes: Readonly<Record<string, number>>;
  readonly gems: Readonly<Record<string, number>>;
  readonly jewels: readonly JewelInstanceV41[];
  readonly relics?: readonly RelicInstanceV41[];
  readonly equippedRelics: readonly RelicInstanceV41[];
  readonly allEquipment: readonly (EquipmentInstanceV41 | undefined)[];
  readonly lootContextV42: WaveLootContextV42;
}): {
  readonly extraItems: readonly EquipmentInstanceV41[];
  readonly goldGain: number;
  readonly dustGain: number;
  readonly shardGain: number;
  readonly emberGain: number;
  readonly miasmaGain: number;
  readonly sigilGain: number;
  readonly nextRng: RngFourStreamsStateV4;
  readonly nextItemSequence: number;
  readonly nextLootProgress: LootPityProgressV41;
  readonly nextGrail: GrailDomainLedgerV41;
  readonly nextRunes: Readonly<Record<string, number>>;
  readonly nextGems: Readonly<Record<string, number>>;
  readonly nextJewels: readonly JewelInstanceV41[];
  readonly nextRelics?: readonly RelicInstanceV41[];
} {
  const ctx = params.lootContextV42;
  const miRes = rollTargetedNamedMiDropsV42({
    rngStreams: params.rngStreams, difficulty: params.difficulty, areaLevel: params.areaLevel,
    nextItemSequence: params.nextItemSequence, lootProgress: params.lootProgress, grail: params.grail,
    baseChance: ctx.specialtyBias?.namedMiBaseChance,
    namedMiCatalogIds: ctx.namedMiCatalogIds, miDropMult: ctx.miDropMult, tormentTier: ctx.tormentTier, otherObtainedMiIds: params.otherObtainedMiIds,
  });
  let rng = miRes.nextRng;
  let seq = miRes.nextItemSequence;
  let lootProgress = miRes.nextLootProgress;
  let grail = miRes.nextGrail;
  let nextRunes = params.runes;
  let nextGems = params.gems;
  let nextJewels = params.jewels;
  let nextRelics = params.relics;
  const extraItems: EquipmentInstanceV41[] = [...miRes.items];

  if (params.rollMaterialDrop) {
    const mat = resolveMaterialDropV42({
      rngStreams: rng, difficulty: params.difficulty, areaLevel: params.areaLevel, uid: params.uid,
      lootProgress, runes: nextRunes, gems: nextGems, jewels: nextJewels, relics: nextRelics, specialtyBias: ctx.specialtyBias,
    });
    rng = mat.nextRng;
    lootProgress = mat.nextLootProgress;
    nextRunes = mat.nextRunes;
    nextGems = mat.nextGems;
    nextJewels = mat.nextJewels;
    nextRelics = mat.nextRelics;
  }

  if (ctx.guaranteedRealmReward) {
    const ownedFacets = collectOwnedUniqueFacetFamiliesV42({ walletJewels: nextJewels, allEquipment: params.allEquipment });
    const realm = resolveGuaranteedRealmRewardsV42({
      rngStreams: rng, classId: params.classId, areaLevel: params.areaLevel, nextItemSequence: seq,
      uidPrefix: params.uid, lootProgress, grail, walletRelics: nextRelics,
      equippedRelics: params.equippedRelics, ownedFacetFamilies: ownedFacets, lootContextV42: ctx,
    });
    rng = realm.nextRng;
    seq = realm.nextItemSequence;
    lootProgress = realm.nextLootProgress;
    grail = realm.nextGrail;
    extraItems.push(...realm.bonusItems);
    if (realm.bonusRelics.length > 0) nextRelics = [...(nextRelics ?? []), ...realm.bonusRelics];
    if (realm.bonusJewels.length > 0) nextJewels = [...nextJewels, ...realm.bonusJewels];
  }

  const cur = resolveWaveCurrenciesV42({
    difficulty: params.difficulty, areaLevel: params.areaLevel,
    goldGain: params.goldGain, dustGain: params.dustGain, shardGain: params.shardGain, emberGain: params.emberGain,
    lootContextV42: ctx, rngStreams: rng,
  });
  return {
    extraItems, goldGain: cur.goldGain, dustGain: cur.dustGain, shardGain: cur.shardGain, emberGain: cur.emberGain, miasmaGain: cur.miasmaGain, sigilGain: cur.sigilGain,
    nextRng: cur.nextRng, nextItemSequence: seq, nextLootProgress: lootProgress, nextGrail: grail,
    nextRunes, nextGems, nextJewels, nextRelics,
  };
}
