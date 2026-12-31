/**
 * PerpetualDusk V4.4 (`v4.4.0.12`) · Endgame Loot Economy & Affix Balance Policy
 * Pure Zero-DOM, Zero-Save-Migration rules governing:
 *  1. Torment WT1/WT2/WT3 Natural ★T0 gradient (`1% / 2% / 3%`) restricted strictly to `rare` & `monster_infrequent` (no blue ★T0).
 *  2. 18 Three-Piece Class Set affinity weighting (`×3.0` active mastery, `×1.5` same-class other mastery, `×1.0` off-class; capped `<= ×7.5` with Grail `×3.0`).
 *  3. Act 5 Baal high-tier chase unique preference (`0.45 -> 0.90`).
 *  4. Hell/Torment `-15%` basic attribute / flat-mana random weight dampening to make room for build-defining affixes.
 *  5. Endgame-only (`hell` / `torment`) `800`-drop unique soft-pity accumulation (blocks Normal speed-farm pity priming).
 *  6. Low-tier (`normal` / `nightmare`) non-catalog salvage Arcane Dust scaling to prevent overleveled Normal speed-farm currency inflation.
 */

import type {
  ClassIdV4,
  DifficultyTierV4,
  EquipmentInstanceV41,
  ItemBaseDefinitionV41,
  ItemRarityV41,
  RolledAffixInstanceV41,
  SocketSlotStateV41,
  WaveLootContextV42,
} from '../contracts/index.js';
import type { AffixFamilyDefinitionV41 } from './affixesLocalAndCoreV41.js';
import { getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { getFormalBaseByIdV41 } from './basesArmorJewelryV41.js';
import type { UnifiedEndgameCatalogEntryV41 } from './catalogUniquesAndSetsV41.js';

export const TORMENT_NATURAL_T0_CHANCE_BY_TIER_V44: Readonly<Record<1 | 2 | 3, number>> = Object.freeze({
  1: 0.01,
  2: 0.02,
  3: 0.03,
});

export const DEFAULT_CHASE_UNIQUE_WEIGHT_V44 = 0.45 as const;
export const BAAL_CHASE_UNIQUE_WEIGHT_V44 = 0.90 as const;

export const SET_ACTIVE_MASTERY_WEIGHT_V44 = 3.0 as const;
export const SET_SAME_CLASS_WEIGHT_V44 = 1.5 as const;
export const SET_OFF_CLASS_WEIGHT_V44 = 1.0 as const;
export const SET_MAX_COMBINED_BASE_WEIGHT_V44 = 7.5 as const;

export const HELL_BASIC_ATTR_WEIGHT_MULT_V44 = 0.85 as const;

const ENDGAME_DAMPENED_BASIC_AFFIX_IDS_V44: ReadonlySet<string> = new Set<string>([
  'v41_aff_core_perm_str',
  'v41_aff_core_perm_dex',
  'v41_aff_core_perm_vit',
  'v41_aff_core_perm_ene',
  'v41_aff_core_max_mana',
]);

const CONVERSION_AFFIX_IDS_V48: ReadonlySet<string> = new Set<string>([
  'v41_aff_conv_s2_phys_fire',
  'v41_aff_conv_s2_phys_cold',
  'v41_aff_conv_s2_phys_light',
  'v41_aff_conv_s2_phys_poison',
  'v41_aff_conv_s2_phys_magic',
  'v43_aff_conv_s2_elem_phys',
]);

export function makeEmptySocketsV41(count: number): readonly SocketSlotStateV41[] {
  return Array.from({ length: Math.max(0, count) }, () => ({ kind: 'empty' as const }));
}

export function quantizeAffixScalarV41(rawVal: number, family: AffixFamilyDefinitionV41): number {
  if (family.precisionDecimals === 0) return Math.round(rawVal);
  const factor = family.precisionDecimals === 2 ? 100 : 10000;
  return Math.round(rawVal * factor) / factor;
}

export function isEndgameUniquePityActiveV44(difficulty: DifficultyTierV4): boolean {
  return difficulty === 'hell' || difficulty === 'torment';
}

export function resolveEffectiveTormentTierForLootV44(
  lootContextV42?: Pick<WaveLootContextV42, 'tormentTier' | 'miDropMult'>,
  miDropMultOverride?: number,
): 1 | 2 | 3 {
  const explicit = lootContextV42?.tormentTier;
  if (explicit === 3 || explicit === 2 || explicit === 1) return explicit;
  const mult = miDropMultOverride ?? lootContextV42?.miDropMult ?? 0;
  if (mult >= 1.8) return 3;
  if (mult >= 1.45) return 2;
  if (mult > 0) return 1;
  return 2;
}

export function resolveTormentNaturalT0ChanceV44(params: {
  readonly difficulty: DifficultyTierV4;
  readonly rarity: ItemRarityV41;
  readonly lootContextV42?: Pick<WaveLootContextV42, 'tormentTier' | 'miDropMult'>;
  readonly miDropMultOverride?: number;
}): number {
  if (params.difficulty !== 'torment') return 0;
  if (params.rarity !== 'rare' && params.rarity !== 'monster_infrequent') return 0;
  const tier = resolveEffectiveTormentTierForLootV44(params.lootContextV42, params.miDropMultOverride);
  return TORMENT_NATURAL_T0_CHANCE_BY_TIER_V44[tier];
}

export function maybePromoteSingleTormentNaturalT0V44(
  difficulty: DifficultyTierV4,
  rarity: ItemRarityV41,
  alvl: number,
  affixes: readonly RolledAffixInstanceV41[],
  pull: () => number,
  tormentTier?: 0 | 1 | 2 | 3,
  miDropMult?: number,
): {
  readonly isNaturalT0: boolean;
  readonly naturalT0AffixId: string | null;
  readonly affixes: readonly RolledAffixInstanceV41[];
} {
  const t0Chance = resolveTormentNaturalT0ChanceV44({
    difficulty,
    rarity,
    lootContextV42: { tormentTier, miDropMult },
    miDropMultOverride: miDropMult,
  });
  if (t0Chance <= 0 || pull() >= t0Chance) return { isNaturalT0: false, naturalT0AffixId: null, affixes };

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

export const DRUID_PELT_AFFINITY_MULT_V48 = 2.2 as const;
export const CASTER_CROWN_AFFINITY_MULT_V48 = 1.8 as const;
const CASTER_CROWN_CLASSES_V48: ReadonlySet<ClassIdV4> = new Set(['c1_elementalist', 'c2_necromancer', 'c3_astromancer']);
const DRUID_PELT_AFFIX_IDS_V48 = new Set([
  'v41_aff_soft_wild_duad', 'v41_aff_body_claw_scale', 'v41_aff_body_claw_flat_phys', 'v41_aff_body_claw_flat_fire',
]);

export function isDruidBeastHelmBaseV48(
  base?: Pick<ItemBaseDefinitionV41, 'baseId' | 'category' | 'implicitPayload'> | null,
  heroClassId?: ClassIdV4,
): boolean {
  if (!base || base.category !== 'spirit_crown' || (base.implicitPayload?.clawBodyScale ?? 0) <= 0) return false;
  if (heroClassId === 'c8_druid' || heroClassId === 'c7_ranger') return true;
  if (heroClassId && CASTER_CROWN_CLASSES_V48.has(heroClassId)) return false;
  return !base.baseId || base.baseId === 'v41_base_25_spirit_crown_norm';
}

export function resolveDynamicAffixSpawnWeightV44(
  affixId: string,
  baseSpawnWeight: number,
  difficulty?: DifficultyTierV4,
  base?: Pick<ItemBaseDefinitionV41, 'baseId' | 'category' | 'implicitPayload'> | null,
  heroClassId?: ClassIdV4,
): number {
  const scope = getAffixFamilyByIdV41(affixId)?.scope;
  // P/Q 同样加技能等级，但归在 mastery_loop；仅调整随机抽取，不改固定词缀。
  if (scope === 'soft_skill_bonus' || affixId === 'v41_aff_loop_slot_p_focus' || affixId === 'v41_aff_loop_slot_q_focus') {
    baseSpawnWeight *= difficulty === 'normal' ? 0.18 : difficulty === 'nightmare' ? 0.32 : 0.42;
  }
  // 随机转伤词缀按难度调权，控制蓝/黄装转伤掉率上限（普通蓝<=1%、普通黄<=2%、噩梦黄<=4%、地狱/苦痛黄<=6%）；不改固定词缀。
  if (CONVERSION_AFFIX_IDS_V48.has(affixId)) {
    baseSpawnWeight *= difficulty === 'normal' ? 0.07 : difficulty === 'nightmare' ? 0.14 : 0.21;
  }
  const isWildOrClawAff = DRUID_PELT_AFFIX_IDS_V48.has(affixId) || scope === 'claw_body_special';
  if (isDruidBeastHelmBaseV48(base, heroClassId)) {
    if (affixId === 'v41_aff_soft_caster_triad') return 0;
    if (isWildOrClawAff) return baseSpawnWeight * DRUID_PELT_AFFINITY_MULT_V48;
  } else if (base?.category === 'spirit_crown' && heroClassId && CASTER_CROWN_CLASSES_V48.has(heroClassId)) {
    if (isWildOrClawAff) return 0;
    if (affixId === 'v41_aff_soft_caster_triad') return baseSpawnWeight * CASTER_CROWN_AFFINITY_MULT_V48;
  }
  if (base?.category === 'wand' && affixId === 'v41_aff_soft_wild_duad' && heroClassId !== 'c8_druid') return 0;
  if ((difficulty === 'hell' || difficulty === 'torment') && ENDGAME_DAMPENED_BASIC_AFFIX_IDS_V44.has(affixId)) {
    return baseSpawnWeight * HELL_BASIC_ATTR_WEIGHT_MULT_V44;
  }
  return baseSpawnWeight;
}

export function computeCatalogSelectionBaseWeightV44(params: {
  readonly entry: UnifiedEndgameCatalogEntryV41;
  readonly baseDef: ItemBaseDefinitionV41 | undefined;
  readonly isDiscovered: boolean;
  readonly preferChaseUniques?: boolean;
  readonly heroClassId?: ClassIdV4;
  readonly heroPrimaryMasteryId?: string;
}): number {
  const { entry, baseDef, isDiscovered, preferChaseUniques, heroClassId, heroPrimaryMasteryId } = params;
  const grailW = isDiscovered ? 1.0 : entry.rarity === 'unique' ? 1.75 : 3.0;
  if (entry.rarity === 'set') {
    const affinityW =
      heroPrimaryMasteryId && entry.targetMasteries.includes(heroPrimaryMasteryId)
        ? SET_ACTIVE_MASTERY_WEIGHT_V44
        : heroClassId && entry.classId === heroClassId
          ? SET_SAME_CLASS_WEIGHT_V44
          : SET_OFF_CLASS_WEIGHT_V44;
    return Math.min(SET_MAX_COMBINED_BASE_WEIGHT_V44, grailW * affinityW);
  }
  const isChaseUnique =
    entry.rarity === 'unique' &&
    (entry.minDifficulty === 'torment' || entry.minAreaLevel >= 72 || (baseDef?.reqLevel ?? 1) >= 64);
  const tierRarityW = isChaseUnique
    ? (preferChaseUniques ? BAAL_CHASE_UNIQUE_WEIGHT_V44 : DEFAULT_CHASE_UNIQUE_WEIGHT_V44)
    : 1.0;
  return grailW * tierRarityW;
}

export function computeDroppedItemSalvageDustV44(
  difficulty: DifficultyTierV4,
  alvl: number,
  rarity: ItemRarityV41,
  affixCount: number,
): number {
  if (rarity === 'normal') return 0;
  if (rarity === 'unique' || rarity === 'set' || rarity === 'monster_infrequent') {
    return Math.max(2, affixCount + (rarity === 'monster_infrequent' ? 1 : 3));
  }
  if (difficulty === 'normal' || alvl < 36) return 1;
  if (difficulty === 'nightmare' || alvl < 60) return Math.max(1, Math.min(2, affixCount));
  return Math.max(1, affixCount);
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
    sockets: makeEmptySocketsV41(openCount),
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
