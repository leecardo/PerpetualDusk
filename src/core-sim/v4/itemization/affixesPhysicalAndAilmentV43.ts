/**
 * PerpetualDusk V4.3 · Physical, Ailment, Max-Res & T/U Slot Affix Extension Catalog (87..94)
 * and Formal Base + Affix Catalog Schema Validator (Pure Zero-DOM).
 * Expands formal random affix pool from 86 -> 94 families (`V-01` / `V4.3-M10` Part 1):
 *   87. `v43_aff_phys_global_inc`    — 破军之（全局物理增伤%）
 *   88. `v43_aff_pen_phys`           — 裂甲之（本源物理穿透）
 *   89. `v43_aff_ailment_mag`        — 蚀骨之（持续异常强度%）
 *   90. `v43_aff_dot_faster_tick`    — 催命之（毒素跳伤加速%）
 *   91. `v43_aff_max_magic_res`      — 秘穹圣护（秘法最大抗性上限）
 *   92. `v43_aff_loop_slot_t_focus`  — 奇谋专精（主槽 T 技能软加成）
 *   93. `v43_aff_loop_slot_u_focus`  — 奥义专精（主槽 U 技能软加成）
 *   94. `v43_aff_ranged_ballistic`   — 贯星之（投射物速度%）
 */

import type { AffixScopeV41 } from '../contracts/index.js';
import {
  CATS_BOOT_K,
  CATS_CASTER_S,
  CATS_SHIELD_B,
  CATS_WEAPON_W,
  type AffixFamilyDefinitionV41,
  type FiveTierScalarRangesV41,
} from './affixesLocalAndCoreV41.js';
import { ALL_90_ITEM_BASES_V41 } from './basesArmorJewelryV41.js';
import { V46_AFFIXES_THREAT_AND_TRIMASTERY_11 } from './affixesThreatAndTriMasteryV46.js';
import { assertNoTestFixturesInFormalListV41 } from './m0FixturesV41.js';

export const MID_REQ_LVLS_V43 = [8, 24, 40, 56, 72] as const;
export const SKILL_1_TO_2_V43: FiveTierScalarRangesV41 = [[1, 1], [1, 1], [1, 1], [2, 2], [2, 2]];
export const SKILL_1_TO_3_V43: FiveTierScalarRangesV41 = [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3]];

export function mkAdvAffixV43(
  spec: Omit<AffixFamilyDefinitionV41, 'tierReqLevels' | 'fpCostRange' | 'goldCraftCost' | 'dustCraftCost'> & {
    readonly tierReqLevels?: readonly [number, number, number, number, number];
    readonly fpCostRange?: readonly [number, number];
    readonly goldCraftCost?: number;
    readonly dustCraftCost?: number;
  },
): AffixFamilyDefinitionV41 {
  return Object.freeze({
    tierReqLevels: spec.tierReqLevels ?? MID_REQ_LVLS_V43,
    fpCostRange: spec.fpCostRange ?? ([5, 8] as const),
    goldCraftCost: spec.goldCraftCost ?? 120,
    dustCraftCost: spec.dustCraftCost ?? 8,
    ...spec,
  });
}

/**
 * V4.3 Phase 3 Batch B (`v4.3.0.7`) — 8 formal random affix families (87..94) closing physical `%inc`/penetration,
 * DoT ailment magnitude & poison tick speed, arcane max resistance cap, T/U slot soft focus, and projectile ballistics.
 */
export const V43_AFFIXES_PHYSICAL_AND_AILMENT: readonly AffixFamilyDefinitionV41[] = Object.freeze([
  mkAdvAffixV43({
    affixId: 'v43_aff_phys_global_inc',
    label: '破军之（全局物理增伤%）',
    slotType: 'prefix',
    mutexGroup: 'mtx_caster_inc',
    scope: 'global_character',
    allowedCategories: [...CATS_WEAPON_W, ...CATS_SHIELD_B, ...CATS_BOOT_K, 'heavy_helm', 'amulet'],
    tierReqLevels: [24, 36, 48, 60, 72],
    spawnWeight: 90,
    tierRanges: [[0.12, 0.18], [0.19, 0.26], [0.27, 0.35], [0.36, 0.45], [0.46, 0.58]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ globalIncByElement: [v, 0, 0, 0, 0, 0] }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_pen_phys',
    label: '裂甲之（本源物理穿透）',
    slotType: 'prefix',
    mutexGroup: 'mtx_pen_phys',
    scope: 'conversion_and_pen',
    allowedCategories: [...CATS_WEAPON_W, ...CATS_BOOT_K, 'heavy_helm', 'gloves', 'amulet'],
    tierReqLevels: [24, 38, 52, 64, 76],
    spawnWeight: 50,
    tierRanges: [[3, 4], [5, 6], [7, 9], [10, 12], [13, 15]],
    unitKind: 'int',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ sourcePenetration: [Math.round(v), 0, 0, 0, 0, 0] }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_ailment_mag',
    label: '蚀骨之（持续异常强度%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_ailment_mag',
    scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'dagger', 'claw', 'one_hand_axe', 'gloves', 'belt', 'amulet'],
    tierReqLevels: [16, 30, 44, 58, 72],
    spawnWeight: 75,
    tierRanges: [[8, 12], [13, 17], [18, 22], [23, 27], [28, 36]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ ailmentMagnitudePct: Math.round(v) }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_dot_faster_tick',
    label: '催命之（毒素跳伤加速%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_poison_tick',
    scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'dagger', 'claw', 'gloves', 'ring', 'amulet'],
    tierReqLevels: [18, 32, 46, 60, 74],
    spawnWeight: 70,
    tierRanges: [[6, 9], [10, 13], [14, 17], [18, 21], [22, 28]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ poisonFasterTickPct: Math.round(v) }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_max_magic_res',
    label: '秘穹圣护（秘法最大抗性上限）',
    slotType: 'suffix',
    mutexGroup: 'mtx_max_res_magic',
    scope: 'conversion_and_pen',
    allowedCategories: ['body_armor', ...CATS_SHIELD_B, 'spirit_crown', 'belt', 'amulet'],
    tierReqLevels: [28, 42, 56, 68, 78],
    spawnWeight: 45,
    tierRanges: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
    unitKind: 'int',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ maxResBonus: [0, 0, 0, 0, 0, Math.round(v)] }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_loop_slot_t_focus',
    label: '奇谋专精（主槽 T 技能软加成）',
    slotType: 'prefix',
    mutexGroup: 'mtx_slot_t',
    scope: 'soft_skill_bonus',
    allowedCategories: [...CATS_BOOT_K, 'belt', ...CATS_SHIELD_B, 'ring'],
    tierReqLevels: [18, 32, 48, 62, 74],
    spawnWeight: 30,
    tierRanges: SKILL_1_TO_2_V43,
    unitKind: 'int',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ primarySlotSkills: { T: Math.round(v) } }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_loop_slot_u_focus',
    label: '奥义专精（主槽 U 技能软加成）',
    slotType: 'prefix',
    mutexGroup: 'mtx_slot_u',
    scope: 'soft_skill_bonus',
    allowedCategories: ['body_armor', 'heavy_helm', 'spirit_crown', 'amulet'],
    tierReqLevels: [18, 32, 48, 62, 74],
    spawnWeight: 50,
    tierRanges: SKILL_1_TO_2_V43,
    unitKind: 'int',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ primarySlotSkills: { U: Math.round(v) } }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_ranged_ballistic',
    label: '贯星之（投射物速度%）',
    slotType: 'suffix',
    mutexGroup: 'mtx_proj_speed',
    scope: 'mastery_loop',
    allowedCategories: ['bow', 'heavy_crossbow', 'hand_crossbow', 'quiver', 'javelin', 'throwing_knife', 'throwing_axe', 'gloves'],
    tierReqLevels: [16, 30, 44, 58, 72],
    spawnWeight: 75,
    tierRanges: [[8, 12], [13, 16], [17, 20], [21, 24], [25, 32]],
    unitKind: 'pct_points',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ projectileSpeedPct: Math.round(v) }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_conv_s2_elem_phys',
    label: '归元凝铁（阶段2全元素转物理）',
    slotType: 'prefix',
    mutexGroup: 'mtx_conv_elem_phys',
    scope: 'conversion_and_pen',
    allowedCategories: [...CATS_CASTER_S, 'gloves', 'amulet'],
    tierReqLevels: [24, 36, 48, 60, 72],
    spawnWeight: 55,
    tierRanges: [[0.10, 0.13], [0.14, 0.17], [0.18, 0.21], [0.22, 0.25], [0.26, 0.28]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({
      stage2Conversions: (['fire', 'cold', 'light', 'poison', 'magic'] as const).map((from) => ({
        sourceId: `v43_aff_conv_s2_elem_phys_${from}`, from, to: 'phys', ratio: v,
      })),
    }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_caster_spell_flat_phys',
    label: '陨铁塑能（附加物理法术点伤）',
    slotType: 'prefix',
    mutexGroup: 'mtx_caster_spell_flat',
    scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'scepter', 'dagger'],
    tierReqLevels: [24, 36, 48, 60, 72],
    spawnWeight: 65,
    tierRanges: [[9, 15], [16, 25], [26, 37], [38, 52], [53, 70]],
    unitKind: 'int',
    precisionDecimals: 0,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ spellAddedFlat: [Math.round(v), 0, 0, 0, 0, 0] }),
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_caster_phys_mastery',
    label: '裂界塑法（施法载体物理增伤%与物理穿透）',
    slotType: 'prefix',
    mutexGroup: 'mtx_caster_inc',
    scope: 'conversion_and_pen',
    allowedCategories: [...CATS_CASTER_S, 'spirit_crown'],
    tierReqLevels: [24, 38, 52, 64, 76],
    spawnWeight: 60,
    tierRanges: [[0.12, 0.18], [0.19, 0.26], [0.27, 0.35], [0.36, 0.45], [0.46, 0.56]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => {
      const pen = Math.max(2, Math.round(v * 20));
      return { globalIncByElement: [v, 0, 0, 0, 0, 0], sourcePenetration: [pen, 0, 0, 0, 0, 0] };
    },
  }),
  mkAdvAffixV43({
    affixId: 'v43_aff_martial_elem_mastery',
    label: '魔武破障（兵刃全元素增伤%与全元素穿透）',
    slotType: 'prefix',
    mutexGroup: 'mtx_caster_inc',
    scope: 'conversion_and_pen',
    allowedCategories: [...CATS_WEAPON_W, 'quiver', 'heavy_helm'],
    tierReqLevels: [24, 38, 52, 64, 76],
    spawnWeight: 65,
    tierRanges: [[0.12, 0.18], [0.19, 0.26], [0.27, 0.35], [0.36, 0.45], [0.46, 0.56]],
    unitKind: 'ratio',
    precisionDecimals: 4,
    isCoreNaturalT0Eligible: true,
    buildPayload: (v) => {
      const pen = Math.max(2, Math.round(v * 20));
      return { globalIncByElement: [0, v, v, v, v, v], sourcePenetration: [0, pen, pen, pen, pen, pen] };
    },
  }),
]);

export const EXPECTED_AFFIX_FAMILY_COUNT_V43 = 86 + V43_AFFIXES_PHYSICAL_AND_AILMENT.length + V46_AFFIXES_THREAT_AND_TRIMASTERY_11.length;
export const EXPECTED_AFFIX_FAMILY_COUNT_V46 = EXPECTED_AFFIX_FAMILY_COUNT_V43;
export const EXPECTED_AFFIX_FAMILY_COUNT = EXPECTED_AFFIX_FAMILY_COUNT_V43;

const REQUIRED_AFFIX_SCOPES_V41: readonly AffixScopeV41[] = [
  'local_weapon', 'local_shield', 'local_boot', 'claw_body_special',
  'soft_skill_bonus', 'mastery_loop', 'conversion_and_pen',
  'summon_whitelist', 'construct_whitelist', 'granted_mechanism', 'global_character',
];

export function validateFormalItemAndAffixCatalogV43(
  allAffixes: readonly AffixFamilyDefinitionV41[],
): {
  readonly ok: boolean;
  readonly baseCount: number;
  readonly weaponAndOffhandCount: number;
  readonly armorAndJewelryCount: number;
  readonly prototypeCount: number;
  readonly affixFamilyCount: number;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  assertNoTestFixturesInFormalListV41(ALL_90_ITEM_BASES_V41);
  if (ALL_90_ITEM_BASES_V41.length !== 99) errors.push(`Expected 99 bases, got ${ALL_90_ITEM_BASES_V41.length}`);
  const baseIds = new Set(ALL_90_ITEM_BASES_V41.map((b) => b.baseId));
  if (baseIds.size !== 99) errors.push(`Duplicate baseId detected (${baseIds.size}/99)`);
  const protoIds = new Set(ALL_90_ITEM_BASES_V41.map((b) => b.prototypeId));
  if (protoIds.size !== 33) errors.push(`Expected 33 prototypes, got ${protoIds.size}`);

  const expectedCount = EXPECTED_AFFIX_FAMILY_COUNT_V43;
  if (allAffixes.length !== expectedCount) {
    errors.push(`Expected ${expectedCount} affix families, got ${allAffixes.length}`);
  }
  const affixIds = new Set(allAffixes.map((a) => a.affixId));
  if (affixIds.size !== expectedCount) errors.push(`Duplicate affixId detected (${affixIds.size}/${expectedCount})`);

  const scopeSet = new Set(allAffixes.map((a) => a.scope));
  for (const reqScope of REQUIRED_AFFIX_SCOPES_V41) {
    if (!scopeSet.has(reqScope)) errors.push(`Missing required affix scope: ${reqScope}`);
  }
  for (const a of allAffixes) {
    if (a.allowedCategories.length === 0) errors.push(`${a.affixId}: empty allowedCategories`);
    for (let t = 0; t < 5; t++) {
      const [lo, hi] = a.tierRanges[t];
      if (!(lo <= hi)) errors.push(`${a.affixId} tier ${t + 1}: invalid range [${lo}, ${hi}]`);
      if (t > 0 && a.tierReqLevels[t] < a.tierReqLevels[t - 1]) {
        errors.push(`${a.affixId}: non-monotonic tierReqLevels`);
      }
    }
  }
  return {
    ok: errors.length === 0,
    baseCount: ALL_90_ITEM_BASES_V41.length,
    weaponAndOffhandCount: 60,
    armorAndJewelryCount: 39,
    prototypeCount: protoIds.size,
    affixFamilyCount: allAffixes.length,
    errors,
  };
}
