/**
 * PerpetualDusk V4.6 (M02) · 11 New Affix Families (99..109: 6 Anti-DoT Defense + 5 Tri-Mastery Loop),
 * Bidirectional Cross-Group Mutex Check (`incompatibleMutexGroups`), and Special Material Drop Resolver.
 * Pure Zero-DOM, strictly isolated to `lootAndForge` RNG stream.
 */

import type {
  DifficultyTierV4,
  RngFourStreamsStateV4,
  WaveLootContextV42,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import {
  CATS_BOOT_K,
  CATS_CASTER_S,
  CATS_SHIELD_B,
  type AffixFamilyDefinitionV41,
} from './affixesLocalAndCoreV41.js';

export function areAffixFamiliesMutexConflictingV46(
  a: Pick<AffixFamilyDefinitionV41, 'affixId' | 'mutexGroup' | 'incompatibleMutexGroups'>,
  b: Pick<AffixFamilyDefinitionV41, 'affixId' | 'mutexGroup' | 'incompatibleMutexGroups'>,
): boolean {
  if (a.affixId === b.affixId || a.mutexGroup === b.mutexGroup) return true;
  if (a.incompatibleMutexGroups?.includes(b.mutexGroup)) return true;
  if (b.incompatibleMutexGroups?.includes(a.mutexGroup)) return true;
  return false;
}

function mkV46Affix(spec: AffixFamilyDefinitionV41): AffixFamilyDefinitionV41 {
  return Object.freeze(spec);
}

const DEF_NM_LVLS = [24, 36, 48, 60, 72] as const;

export const V46_AFFIXES_THREAT_AND_TRIMASTERY_11: readonly AffixFamilyDefinitionV41[] = Object.freeze([
  // === 99..104: Anti-DoT & High-Pressure Defense Pool (`W11` Defense Pool) ===
  mkV46Affix({
    affixId: 'v46_aff_dot_mitigation',
    label: '净血之（持续伤害承受降低%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_dot_mitigation',
    scope: 'global_character',
    allowedCategories: ['body_armor', 'belt', 'amulet', ...CATS_SHIELD_B],
    tierReqLevels: DEF_NM_LVLS,
    spawnWeight: 45,
    tierRanges: [[6, 8], [9, 12], [13, 15], [16, 18], [19, 22]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [4, 7],
    goldCraftCost: 90,
    dustCraftCost: 6,
    buildPayload: (v) => ({ dotMitigationPct: Math.round(v) }),
  }),
  mkV46Affix({
    affixId: 'v46_aff_bleed_poison_short',
    label: '凝血之（流血与剧毒缩时%及生命秒回）',
    slotType: 'suffix',
    mutexGroup: 'mtx_bleed_poison_short',
    scope: 'global_character',
    allowedCategories: ['belt', 'gloves', ...CATS_BOOT_K, 'ring'],
    tierReqLevels: DEF_NM_LVLS,
    spawnWeight: 45,
    tierRanges: [[12, 16], [17, 21], [22, 26], [27, 31], [32, 36]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [4, 7],
    goldCraftCost: 90,
    dustCraftCost: 6,
    buildPayload: (v) => {
      const n = Math.round(v);
      return {
        bleedDurationRedPct: n,
        poisonDurationRedPct: n,
        lifeRegenPerSec: Math.round(0.5 * n),
      };
    },
  }),
  mkV46Affix({
    affixId: 'v46_aff_frostbite_ward',
    label: '暖流之（霜蚀减速与回蓝惩罚降低%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_frostbite_ward',
    scope: 'global_character',
    allowedCategories: [...CATS_BOOT_K, 'belt', 'ring', 'spirit_crown'],
    tierReqLevels: DEF_NM_LVLS,
    spawnWeight: 45,
    tierRanges: [[18, 23], [24, 30], [31, 37], [38, 44], [45, 50]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [4, 7],
    goldCraftCost: 90,
    dustCraftCost: 6,
    buildPayload: (v) => {
      const n = Math.round(v);
      return { frostbiteSlowRedPct: n, frostbiteManaRedPct: n };
    },
  }),
  mkV46Affix({
    affixId: 'v46_aff_curse_resist',
    label: '破咒之（敌方诅咒时长与减抗幅度降低%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_curse_resist',
    scope: 'global_character',
    allowedCategories: ['heavy_helm', 'spirit_crown', 'amulet', ...CATS_SHIELD_B],
    tierReqLevels: DEF_NM_LVLS,
    spawnWeight: 45,
    tierRanges: [[12, 15], [16, 20], [21, 25], [26, 30], [31, 35]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [4, 7],
    goldCraftCost: 90,
    dustCraftCost: 6,
    buildPayload: (v) => ({ curseResistPct: Math.round(v) }),
  }),
  mkV46Affix({
    affixId: 'v46_aff_max_elem_ward',
    label: '圣护之（火/冰/电最大抗性上限）',
    slotType: 'suffix',
    mutexGroup: 'mtx_max_res_elem_trio',
    incompatibleMutexGroups: ['mtx_max_res_fire', 'mtx_max_res_cold', 'mtx_max_res_light'],
    scope: 'conversion_and_pen',
    allowedCategories: ['body_armor', 'heavy_helm', ...CATS_SHIELD_B],
    tierReqLevels: [28, 42, 56, 68, 78],
    spawnWeight: 35,
    tierRanges: [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3]],
    unitKind: 'int',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: false,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => {
      const n = Math.round(v);
      return { maxResBonus: [0, n, n, n, 0, 0] };
    },
  }),
  mkV46Affix({
    affixId: 'v46_aff_overcap_regen',
    label: '溢抗归元（四系溢出抗性转生命秒回）',
    slotType: 'prefix',
    mutexGroup: 'mtx_overcap_regen',
    scope: 'global_character',
    allowedCategories: ['body_armor', 'amulet'],
    tierReqLevels: [24, 38, 52, 64, 76],
    spawnWeight: 35,
    tierRanges: [[0.40, 0.52], [0.56, 0.68], [0.72, 0.84], [0.88, 1.02], [1.06, 1.20]],
    unitKind: 'ratio',
    precisionDecimals: 2,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => ({ overcapRegenPer4Pts: Number(v.toFixed(2)) }),
  }),

  // === 105..109: Three New Masteries (`2C` / `5C` / `6C`) Core Loop Pool (`W11` Mastery Pool) ===
  mkV46Affix({
    affixId: 'v46_aff_hex_potency',
    label: '恶咒之（厄咒效应与宿命崩解增幅）',
    slotType: 'prefix',
    mutexGroup: 'mtx_hex_potency',
    scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'spirit_crown', 'amulet'],
    tierReqLevels: [16, 30, 44, 58, 72],
    spawnWeight: 40,
    tierRanges: [[0.08, 0.11], [0.12, 0.15], [0.16, 0.19], [0.20, 0.22], [0.23, 0.26]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => ({ cursePotencyPct: v }),
  }),
  mkV46Affix({
    affixId: 'v46_aff_hex_linger',
    label: '宿命之（厄咒持续时间增幅）',
    slotType: 'suffix',
    mutexGroup: 'mtx_hex_linger',
    scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'ring'],
    tierReqLevels: [16, 30, 44, 58, 72],
    spawnWeight: 40,
    tierRanges: [[0.10, 0.13], [0.14, 0.17], [0.18, 0.21], [0.22, 0.25], [0.26, 0.30]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => ({ curseDurationPct: v }),
  }),
  mkV46Affix({
    affixId: 'v46_aff_aura_potency',
    label: '圣咏之（自身光环效应与脉冲增幅）',
    slotType: 'prefix',
    mutexGroup: 'mtx_aura_potency',
    scope: 'mastery_loop',
    allowedCategories: ['scepter', ...CATS_SHIELD_B, 'spirit_crown', 'amulet'],
    tierReqLevels: [18, 32, 46, 60, 74],
    spawnWeight: 40,
    tierRanges: [[0.06, 0.08], [0.09, 0.11], [0.12, 0.14], [0.15, 0.17], [0.18, 0.20]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => ({ auraEffectPct: v }),
  }),
  mkV46Affix({
    affixId: 'v46_aff_shadow_clone_inc',
    label: '幻影之（影分身协同伤害%与招架率）',
    slotType: 'prefix',
    mutexGroup: 'mtx_shadow_clone_inc',
    scope: 'mastery_loop',
    allowedCategories: ['claw', 'dagger', 'body_armor', 'gloves'],
    tierReqLevels: [16, 30, 44, 58, 72],
    spawnWeight: 40,
    tierRanges: [[10, 13], [14, 17], [18, 21], [22, 25], [26, 30]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => {
      const n = Math.round(v);
      return {
        shadowCloneDamageInc: n / 100,
        weaponParryChance: Math.round(n / 5) / 100,
      };
    },
  }),
  mkV46Affix({
    affixId: 'v46_aff_fade_conversion',
    label: '影散之（影散转化系数与闪避恢复%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_fade_conversion',
    scope: 'mastery_loop',
    allowedCategories: ['body_armor', 'light_boot', 'belt', 'claw'],
    tierReqLevels: [18, 32, 46, 60, 74],
    spawnWeight: 40,
    tierRanges: [[0.06, 0.08], [0.09, 0.10], [0.11, 0.13], [0.14, 0.15], [0.16, 0.18]],
    unitKind: 'ratio',
    precisionDecimals: 2,
    isCoreNaturalT0Eligible: true,
    fpCostRange: [5, 8],
    goldCraftCost: 120,
    dustCraftCost: 8,
    buildPayload: (v) => ({
      fadeConversionAffixPct: Number(v.toFixed(4)),
      dodgeRecoveryPct: Math.round(v * 100 * 0.8),
    }),
  }),
]);

export const W11_DEFENSE_POOL_AFFIX_IDS_V46: readonly string[] = Object.freeze([
  'v46_aff_dot_mitigation',
  'v46_aff_bleed_poison_short',
  'v46_aff_frostbite_ward',
  'v46_aff_curse_resist',
  'v46_aff_max_elem_ward',
  'v46_aff_overcap_regen',
]);

export const W11_MASTERY_POOL_AFFIX_IDS_V46: readonly string[] = Object.freeze([
  // 14 Frozen Existing Mastery-Loop / Spell-Flat Whitelist IDs (§6.2)
  'v41_aff_loop_global_fcr',
  'v41_aff_loop_mana_shield',
  'v41_aff_loop_resv_eff',
  'v41_aff_loop_dodge',
  'v41_aff_loop_parry',
  'v41_aff_loop_phys_dr',
  'v41_aff_loop_slot_p_focus',
  'v41_aff_loop_slot_q_focus',
  'v43_aff_ailment_mag',
  'v43_aff_dot_faster_tick',
  'v43_aff_ranged_ballistic',
  'v41_aff_caster_spell_flat_tri',
  'v41_aff_caster_spell_flat_arcane',
  'v43_aff_caster_spell_flat_phys',
  // 5 New V4.6 Mastery Affixes (105..109)
  'v46_aff_hex_potency',
  'v46_aff_hex_linger',
  'v46_aff_aura_potency',
  'v46_aff_shadow_clone_inc',
  'v46_aff_fade_conversion',
]);

const ELITE_MIASMA_CHANCE_BY_WT_V46 = [0.06, 0.08, 0.10, 0.12] as const;

export interface SpecialMaterialWaveDropResultV46 {
  readonly miasmaGain: number;
  readonly sigilGain: number;
  readonly nextRng: RngFourStreamsStateV4;
}

/**
 * Resolves §6.1 Chronicle `EconomyWalletV41` special material drops (`miasmaEssence` & `stygianSigil`).
 * Deduplication priority per material: Realm > Act Boss > Waypoint/Elite (no fallback draw on miss).
 * Strictly enforces `isOnline` gating for elite packs, Terror Zones, and Expedition Act Bosses.
 */
export function resolveV46SpecialMaterialsV46(params: {
  readonly difficulty: DifficultyTierV4;
  readonly lootContextV42: WaveLootContextV42;
  readonly rngStreams: RngFourStreamsStateV4;
}): SpecialMaterialWaveDropResultV46 {
  const ctx = params.lootContextV42;
  let rng = params.rngStreams;
  if (ctx.sourceKind === 'realm') {
    const sigilGain = Math.max(0, Math.floor(ctx.guaranteedRealmReward?.bonusStygianSigils ?? 0));
    return { miasmaGain: 0, sigilGain, nextRng: rng };
  }
  const mCtx = ctx.v46MaterialDropCtx;
  if (!mCtx) return { miasmaGain: 0, sigilGain: 0, nextRng: rng };

  const isHell = params.difficulty === 'hell' || params.difficulty === 'torment';
  const isNm = params.difficulty === 'nightmare';
  const wt = Math.max(0, Math.min(3, Math.floor(ctx.tormentTier ?? 0)));
  // Waypoint Act Bosses drop online & offline; Expedition Act Bosses drop strictly online only!
  const actBossEligible = Boolean(
    mCtx.actBossId && (ctx.sourceKind === 'waypoint' || (ctx.sourceKind === 'expedition' && mCtx.isOnline)),
  );
  const bossId = actBossEligible ? mCtx.actBossId : null;

  // 1. miasmaEssence (渊瘴凝粹): Act Boss > Online Hell DoT/Elem-Enchanted Elite Pack
  let miasmaGain = 0;
  let miasmaMatched = false;
  if (isNm && bossId === 'boss_act5_baal') {
    miasmaMatched = true;
    miasmaGain = 1;
  } else if (isHell && (bossId === 'boss_act1_andariel' || bossId === 'boss_act2_duriel')) {
    miasmaMatched = true;
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    miasmaGain = d.value < 0.50 ? 2 : 1;
  }
  if (!miasmaMatched && mCtx.isOnline && isHell && mCtx.hasDotOrElemEnchantedElitePack) {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    if (d.value < ELITE_MIASMA_CHANCE_BY_WT_V46[wt]) miasmaGain = 1;
  }

  // 2. stygianSigil (冥河咒印): Realm (handled above) > Hell A3-A5 Act Boss > Online Hell Terror Zone Waypoint
  let sigilGain = 0;
  let sigilMatched = false;
  if (isHell && (bossId === 'boss_act3_mephisto' || bossId === 'boss_act4_diablo' || bossId === 'boss_act5_baal')) {
    sigilMatched = true;
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    if (d.value < 0.25) sigilGain = 1;
  }
  if (!sigilMatched && mCtx.isOnline && isHell && ctx.sourceKind === 'waypoint' && mCtx.isTzOnline) {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    if (d.value < 0.03) sigilGain = 1;
  }

  return { miasmaGain, sigilGain, nextRng: rng };
}
