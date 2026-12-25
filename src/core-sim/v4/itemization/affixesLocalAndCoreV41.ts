/**
 * PerpetualDusk V4.1 · Affix Family Schema & Part 1/2 (32 Families: Local Carrier & Core Defense/Stats)
 * Complete metadata per docs/v4.1/01 §3.3: mutexGroup, tierReqLevels, T1..T5 ranges, units, precision & T0 eligibility.
 */

import type {
  AffixScopeV41,
  EquipmentStatPayloadV41,
  ItemBaseCategoryV41,
} from '../contracts/index.js';

export type FiveTierScalarRangesV41 = readonly [
  readonly [number, number],
  readonly [number, number],
  readonly [number, number],
  readonly [number, number],
  readonly [number, number],
];

export interface AffixFamilyDefinitionV41 {
  readonly affixId: string;
  readonly label: string;
  readonly slotType: 'prefix' | 'suffix';
  readonly mutexGroup: string;
  readonly incompatibleMutexGroups?: readonly string[];
  readonly scope: AffixScopeV41;
  readonly allowedCategories: readonly ItemBaseCategoryV41[];
  readonly tierReqLevels: readonly [number, number, number, number, number];
  readonly spawnWeight: number;
  readonly tierRanges: FiveTierScalarRangesV41;
  readonly unitKind: 'int' | 'ratio' | 'pct_points';
  readonly precisionDecimals: 0 | 2 | 4;
  readonly isCoreNaturalT0Eligible: boolean;
  readonly fpCostRange: readonly [number, number];
  readonly goldCraftCost: number;
  readonly dustCraftCost: number;
  buildPayload(scalarValue: number): EquipmentStatPayloadV41;
}

export const CATS_WEAPON_W: readonly ItemBaseCategoryV41[] = [
  'one_hand_sword', 'one_hand_axe', 'scepter', 'claw', 'dagger',
  'two_hand_sword', 'two_hand_mace', 'polearm',
  'bow', 'heavy_crossbow', 'hand_crossbow',
  'javelin', 'throwing_knife', 'throwing_axe',
];
export const CATS_CASTER_S: readonly ItemBaseCategoryV41[] = ['wand', 'staff', 'caster_focus'];
export const CATS_SHIELD_B: readonly ItemBaseCategoryV41[] = ['light_shield', 'round_shield', 'tower_shield'];
export const CATS_BOOT_K: readonly ItemBaseCategoryV41[] = ['light_boot', 'iron_boot'];
export const CATS_ARMOR_CORE: readonly ItemBaseCategoryV41[] = [
  'heavy_helm', 'spirit_crown', 'body_armor', 'gloves', 'belt',
];
export const CATS_JEWELRY: readonly ItemBaseCategoryV41[] = ['amulet', 'ring'];
export const CATS_ALL_DEFENSE_AND_JEWELRY: readonly ItemBaseCategoryV41[] = [
  ...CATS_SHIELD_B, ...CATS_BOOT_K, ...CATS_ARMOR_CORE, ...CATS_JEWELRY, 'quiver', 'caster_focus',
];
export const CATS_ALL_EQUIP: readonly ItemBaseCategoryV41[] = [
  ...CATS_WEAPON_W, ...CATS_CASTER_S, ...CATS_SHIELD_B, ...CATS_BOOT_K, ...CATS_ARMOR_CORE, ...CATS_JEWELRY, 'quiver',
];

const STD_REQ_LVLS = [1, 18, 36, 54, 70] as const;

function mkAffix(
  spec: Omit<AffixFamilyDefinitionV41, 'tierReqLevels' | 'fpCostRange' | 'goldCraftCost' | 'dustCraftCost'> & {
    readonly tierReqLevels?: readonly [number, number, number, number, number];
    readonly fpCostRange?: readonly [number, number];
    readonly goldCraftCost?: number;
    readonly dustCraftCost?: number;
  },
): AffixFamilyDefinitionV41 {
  return Object.freeze({
    tierReqLevels: spec.tierReqLevels ?? STD_REQ_LVLS,
    fpCostRange: spec.fpCostRange ?? ([4, 7] as const),
    goldCraftCost: spec.goldCraftCost ?? 90,
    dustCraftCost: spec.dustCraftCost ?? 6,
    ...spec,
  });
}

export const V41_AFFIXES_LOCAL_AND_CORE_32: readonly AffixFamilyDefinitionV41[] = Object.freeze([
  // === 1..14: Local Carrier Domain (local_weapon / local_shield / local_boot) ===
  mkAffix({
    affixId: 'v41_aff_local_wep_ed', label: '锋锐之（本手局部物理%ED）', slotType: 'prefix',
    mutexGroup: 'mtx_local_wep_ed', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 120, tierRanges: [[0.20, 0.35], [0.36, 0.55], [0.56, 0.80], [0.81, 1.08], [1.09, 1.35]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localEd: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_flat_phys', label: '重刃之（本手局部物理点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_wep_phys', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 110, tierRanges: [[6, 12], [13, 22], [23, 34], [35, 48], [49, 64]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localFlat: [v, 0, 0, 0, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_flat_fire', label: '炽焰之（本手局部火焰点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_wep_elem_fire', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 90, tierRanges: [[8, 16], [17, 28], [29, 44], [45, 62], [63, 84]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ localFlat: [0, v, 0, 0, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_flat_cold', label: '霜寒之（本手局部冰冷点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_wep_elem_cold', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 90, tierRanges: [[8, 15], [16, 27], [28, 42], [43, 60], [61, 80]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ localFlat: [0, 0, v, 0, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_flat_light', label: '雷鸣之（本手局部闪电点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_wep_elem_light', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 90, tierRanges: [[10, 18], [19, 32], [33, 48], [49, 68], [69, 92]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ localFlat: [0, 0, 0, v, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_flat_poison', label: '腐毒之（本手局部毒素点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_wep_elem_poison', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 85, tierRanges: [[8, 15], [16, 26], [27, 40], [41, 58], [59, 78]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ localFlat: [0, 0, 0, 0, v, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_ias', label: '迅捷之（本手局部攻速%）', slotType: 'suffix',
    mutexGroup: 'mtx_local_wep_ias', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 105, tierRanges: [[10, 13], [14, 18], [19, 23], [24, 29], [30, 35]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localIasPct: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_wep_crit', label: '致命之（本手局部暴击率）', slotType: 'suffix',
    mutexGroup: 'mtx_local_wep_crit', scope: 'local_weapon', allowedCategories: CATS_WEAPON_W,
    spawnWeight: 85, tierRanges: [[0.01, 0.015], [0.016, 0.024], [0.025, 0.035], [0.036, 0.048], [0.049, 0.060]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localCritChance: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_shield_ed', label: '坚垒之（盾牌局部打击与护甲%ED）', slotType: 'prefix',
    mutexGroup: 'mtx_local_shield_ed', scope: 'local_shield', allowedCategories: CATS_SHIELD_B,
    spawnWeight: 115, tierRanges: [[0.22, 0.38], [0.39, 0.60], [0.61, 0.85], [0.86, 1.12], [1.13, 1.40]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localEd: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_shield_flat_phys', label: '撞击之（盾击局部物理点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_shield_phys', scope: 'local_shield', allowedCategories: CATS_SHIELD_B,
    spawnWeight: 95, tierRanges: [[8, 14], [15, 25], [26, 38], [39, 52], [53, 68]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ localFlat: [v, 0, 0, 0, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_shield_block', label: '偏斜之（盾牌额外格挡率）', slotType: 'suffix',
    mutexGroup: 'mtx_local_shield_block', scope: 'local_shield', allowedCategories: CATS_SHIELD_B,
    spawnWeight: 100, tierRanges: [[0.04, 0.06], [0.07, 0.09], [0.10, 0.12], [0.13, 0.15], [0.16, 0.18]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localBlockBonus: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_shield_ias', label: '猛盾之（盾击局部攻速%）', slotType: 'suffix',
    mutexGroup: 'mtx_local_shield_ias', scope: 'local_shield', allowedCategories: CATS_SHIELD_B,
    spawnWeight: 85, tierRanges: [[8, 11], [12, 16], [17, 21], [22, 26], [27, 32]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ localIasPct: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_boot_ed', label: '铁胫之（战靴局部踢击%ED）', slotType: 'prefix',
    mutexGroup: 'mtx_local_boot_ed', scope: 'local_boot', allowedCategories: CATS_BOOT_K,
    spawnWeight: 110, tierRanges: [[0.22, 0.38], [0.39, 0.60], [0.61, 0.85], [0.86, 1.12], [1.13, 1.40]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localEd: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_local_boot_ias', label: '连环之（战靴局部踢击攻速%）', slotType: 'suffix',
    mutexGroup: 'mtx_local_boot_ias', scope: 'local_boot', allowedCategories: CATS_BOOT_K,
    spawnWeight: 95, tierRanges: [[8, 12], [13, 17], [18, 22], [23, 27], [28, 34]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localIasPct: v }),
  }),

  // === 15..32: Core Attributes, Life/Mana Pools, Regen, Armor, Reduced Req & 6 Resistances ===
  mkAffix({
    affixId: 'v41_aff_core_perm_str', label: '巨力之（永久力量）', slotType: 'suffix',
    mutexGroup: 'mtx_attr_str', scope: 'global_character', allowedCategories: CATS_ALL_EQUIP,
    spawnWeight: 110, tierRanges: [[5, 9], [10, 15], [16, 22], [23, 30], [31, 40]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ permStats: { str: v } }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_perm_dex', label: '灵巧之（永久敏捷）', slotType: 'suffix',
    mutexGroup: 'mtx_attr_dex', scope: 'global_character', allowedCategories: CATS_ALL_EQUIP,
    spawnWeight: 110, tierRanges: [[5, 9], [10, 15], [16, 22], [23, 30], [31, 40]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ permStats: { dex: v } }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_perm_vit', label: '坚韧之（永久体力）', slotType: 'suffix',
    mutexGroup: 'mtx_attr_vit', scope: 'global_character', allowedCategories: CATS_ALL_EQUIP,
    spawnWeight: 110, tierRanges: [[5, 9], [10, 15], [16, 22], [23, 30], [31, 40]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ permStats: { vit: v } }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_perm_ene', label: '睿智之（永久能量）', slotType: 'suffix',
    mutexGroup: 'mtx_attr_ene', scope: 'global_character', allowedCategories: CATS_ALL_EQUIP,
    spawnWeight: 110, tierRanges: [[5, 9], [10, 15], [16, 22], [23, 30], [31, 40]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ permStats: { ene: v } }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_all_attributes', label: '万象之（永久全四属性）', slotType: 'suffix',
    mutexGroup: 'mtx_attr_all', scope: 'global_character', allowedCategories: [...CATS_JEWELRY, 'spirit_crown', 'heavy_helm'],
    spawnWeight: 65, tierRanges: [[3, 5], [6, 8], [9, 12], [13, 16], [17, 22]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ permStats: { str: v, dex: v, vit: v, ene: v } }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_max_life', label: '强健体魄（最大生命附加）', slotType: 'prefix',
    mutexGroup: 'mtx_pool_life', scope: 'global_character', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 130, tierRanges: [[28, 48], [49, 80], [81, 120], [121, 165], [166, 220]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ flatMaxLife: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_max_mana', label: '深邃魔泉（最大魔力附加）', slotType: 'prefix',
    mutexGroup: 'mtx_pool_mana', scope: 'global_character', allowedCategories: [...CATS_CASTER_S, ...CATS_ALL_DEFENSE_AND_JEWELRY],
    spawnWeight: 115, tierRanges: [[22, 38], [39, 64], [65, 96], [97, 135], [136, 180]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ flatMaxMana: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_inc_max_mana', label: '扩容秘藏（全局最大魔力%）', slotType: 'prefix',
    mutexGroup: 'mtx_inc_mana', scope: 'global_character', allowedCategories: [...CATS_CASTER_S, ...CATS_JEWELRY, 'spirit_crown'],
    spawnWeight: 70, tierRanges: [[0.04, 0.06], [0.07, 0.10], [0.11, 0.14], [0.15, 0.19], [0.20, 0.25]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ incMaxManaPct: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_life_regen', label: '生机涌动（每秒生命恢复）', slotType: 'suffix',
    mutexGroup: 'mtx_regen_life', scope: 'global_character', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 95, tierRanges: [[3, 6], [7, 11], [12, 18], [19, 26], [27, 38]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ lifeRegenPerSec: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_mana_regen', label: '冥想源泉（每秒固定回蓝）', slotType: 'suffix',
    mutexGroup: 'mtx_regen_mana', scope: 'global_character', allowedCategories: [...CATS_CASTER_S, ...CATS_JEWELRY, 'spirit_crown'],
    spawnWeight: 105, tierRanges: [[1.2, 2.2], [2.3, 3.6], [3.7, 5.2], [5.3, 7.0], [7.1, 9.5]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ manaRegenPerSec: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_flat_armor', label: '锻钢加固（全局护甲附加）', slotType: 'prefix',
    mutexGroup: 'mtx_flat_armor', scope: 'global_character', allowedCategories: [...CATS_ARMOR_CORE, ...CATS_SHIELD_B, ...CATS_BOOT_K],
    spawnWeight: 110, tierRanges: [[25, 45], [46, 80], [81, 130], [131, 190], [191, 260]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ flatArmor: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_host_req_red', label: '轻灵减负（宿主属性需求降低）', slotType: 'suffix',
    mutexGroup: 'mtx_host_req_red', scope: 'global_character', allowedCategories: [...CATS_WEAPON_W, ...CATS_SHIELD_B, ...CATS_ARMOR_CORE],
    spawnWeight: 70, tierRanges: [[0.08, 0.10], [0.11, 0.14], [0.15, 0.18], [0.19, 0.22], [0.23, 0.28]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ hostReqReductionPct: v }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_res_fire', label: '辟火之（火焰抗性）', slotType: 'suffix',
    mutexGroup: 'mtx_res_fire', scope: 'conversion_and_pen', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 115, tierRanges: [[10, 15], [16, 22], [23, 29], [30, 36], [37, 44]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ resistances: [0, v, 0, 0, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_res_cold', label: '御寒之（冰冷抗性）', slotType: 'suffix',
    mutexGroup: 'mtx_res_cold', scope: 'conversion_and_pen', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 115, tierRanges: [[10, 15], [16, 22], [23, 29], [30, 36], [37, 44]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ resistances: [0, 0, v, 0, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_res_light', label: '避雷之（闪电抗性）', slotType: 'suffix',
    mutexGroup: 'mtx_res_light', scope: 'conversion_and_pen', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 115, tierRanges: [[10, 15], [16, 22], [23, 29], [30, 36], [37, 44]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ resistances: [0, 0, 0, v, 0, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_res_poison', label: '净毒之（毒素抗性）', slotType: 'suffix',
    mutexGroup: 'mtx_res_poison', scope: 'conversion_and_pen', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 110, tierRanges: [[10, 15], [16, 22], [23, 29], [30, 36], [37, 44]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ resistances: [0, 0, 0, 0, v, 0] }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_res_magic', label: '镇魔之（魔法抗性）', slotType: 'suffix',
    mutexGroup: 'mtx_res_magic', scope: 'conversion_and_pen', allowedCategories: CATS_ALL_DEFENSE_AND_JEWELRY,
    spawnWeight: 90, tierRanges: [[8, 12], [13, 18], [19, 24], [25, 30], [31, 38]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ resistances: [0, 0, 0, 0, 0, v] }),
  }),
  mkAffix({
    affixId: 'v41_aff_core_res_all_elem', label: '棱光护佑（全元素抗性）', slotType: 'prefix',
    mutexGroup: 'mtx_res_all', scope: 'conversion_and_pen', allowedCategories: [...CATS_SHIELD_B, ...CATS_JEWELRY, 'body_armor', 'spirit_crown'],
    spawnWeight: 60, tierRanges: [[5, 8], [9, 12], [13, 16], [17, 21], [22, 26]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ resistances: [0, v, v, v, v, v] }),
  }),
]);
