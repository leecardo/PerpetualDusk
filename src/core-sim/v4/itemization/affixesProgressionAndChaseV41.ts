/**
 * PerpetualDusk V4.1 · Affix Family Catalog Part 3/3 (22 Stratified Families: 65..86)
 * Follows "Easy to Learn, Hard to Master" progressive `alvl` gating:
 *  - Early Normal (Lv.1..18): Intuitive Boot %FRW, Life-on-Hit, Boot Kick Phys Flat & %FHR
 *  - Nightmare+ (Lv.24+): Caster %Spell/Elem Inc & Spell Added Flat, Glove/Quiver/Amulet Global %IAS,
 *    Dual Leech, Global Crit/CritMulti, %MF, Cold/Light/Poison Claw Body, Elemental Kick Boots,
 *    %Summon Damage/IAS/Toughness, Stage-2 Phys->Magic Conversion & Max Cold/Light/Poison Res Caps.
 */

import {
  CATS_BOOT_K,
  CATS_CASTER_S,
  CATS_SHIELD_B,
  CATS_WEAPON_W,
  type AffixFamilyDefinitionV41,
} from './affixesLocalAndCoreV41.js';

const EARLY_FEEL_LVLS = [1, 14, 28, 44, 62] as const;
const NM_CHASE_LVLS = [24, 36, 48, 60, 72] as const;
const MAX_RES_LVLS = [28, 42, 56, 68, 78] as const;

function mkStratAffix(
  spec: Omit<AffixFamilyDefinitionV41, 'tierReqLevels' | 'fpCostRange' | 'goldCraftCost' | 'dustCraftCost'> & {
    readonly tierReqLevels?: readonly [number, number, number, number, number];
    readonly fpCostRange?: readonly [number, number];
    readonly goldCraftCost?: number;
    readonly dustCraftCost?: number;
  },
): AffixFamilyDefinitionV41 {
  return Object.freeze({
    tierReqLevels: spec.tierReqLevels ?? NM_CHASE_LVLS,
    fpCostRange: spec.fpCostRange ?? ([5, 8] as const),
    goldCraftCost: spec.goldCraftCost ?? 115,
    dustCraftCost: spec.dustCraftCost ?? 8,
    ...spec,
  });
}

export const V41_AFFIXES_PROGRESSION_AND_CHASE_22: readonly AffixFamilyDefinitionV41[] = Object.freeze([
  // === 65..68: Normal Onboarding Feel & Kick Carrier Layer (Lv.1..18 progressive entry) ===
  mkStratAffix({
    affixId: 'v41_aff_boot_move_speed', label: '疾风步履（战靴移动速度%FRW）', slotType: 'suffix',
    mutexGroup: 'mtx_move_speed', scope: 'global_character',
    allowedCategories: CATS_BOOT_K,
    tierReqLevels: EARLY_FEEL_LVLS, fpCostRange: [4, 7], goldCraftCost: 90, dustCraftCost: 6,
    spawnWeight: 115, tierRanges: [[10, 14], [15, 19], [20, 24], [25, 30], [31, 35]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ moveSpeedPct: v }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_sustain_life_on_hit', label: '汲血锋芒（击中回复生命）', slotType: 'suffix',
    mutexGroup: 'mtx_life_on_hit', scope: 'global_character',
    allowedCategories: [...CATS_WEAPON_W, 'gloves', 'ring'],
    tierReqLevels: [3, 16, 32, 48, 66], fpCostRange: [4, 7], goldCraftCost: 90, dustCraftCost: 6,
    spawnWeight: 95, tierRanges: [[3, 5], [6, 10], [11, 17], [18, 26], [27, 38]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ lifeOnHit: Math.round(v) }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_local_boot_flat_phys', label: '碎骨重踢（战靴局部物理踢击点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_boot_phys', scope: 'local_boot',
    allowedCategories: CATS_BOOT_K,
    tierReqLevels: [6, 20, 36, 52, 68], fpCostRange: [4, 7], goldCraftCost: 95, dustCraftCost: 6,
    spawnWeight: 95, tierRanges: [[6, 11], [12, 20], [21, 32], [33, 46], [47, 62]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localFlat: [v, 0, 0, 0, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_core_global_fhr', label: '磐石定力（快速打击恢复%FHR）', slotType: 'suffix',
    mutexGroup: 'mtx_global_fhr', scope: 'global_character',
    allowedCategories: ['heavy_helm', 'spirit_crown', 'body_armor', 'belt', ...CATS_BOOT_K, ...CATS_SHIELD_B],
    tierReqLevels: [4, 18, 34, 50, 66], fpCostRange: [4, 7], goldCraftCost: 90, dustCraftCost: 6,
    spawnWeight: 90, tierRanges: [[8, 10], [11, 14], [15, 18], [19, 24], [25, 30]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ globalFhrPct: v }),
  }),

  // === 69..72: Nightmare+ Caster Weapon & Focus Depth (%Spell/Elem Inc & Spell Added Flat, Lv.24+) ===
  mkStratAffix({
    affixId: 'v41_aff_caster_elem_tri_inc', label: '元素潮汐（火/冰/电法术与元素增伤%）', slotType: 'prefix',
    mutexGroup: 'mtx_caster_inc', scope: 'global_character',
    allowedCategories: [...CATS_CASTER_S, 'spirit_crown', 'amulet'],
    spawnWeight: 95, tierRanges: [[0.12, 0.18], [0.19, 0.27], [0.28, 0.37], [0.38, 0.48], [0.49, 0.62]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ globalIncByElement: [0, v, v, v, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_caster_arcane_decay_inc', label: '秘仪凋零（秘法与毒素伤害提高%）', slotType: 'prefix',
    mutexGroup: 'mtx_caster_inc', scope: 'global_character',
    allowedCategories: [...CATS_CASTER_S, 'dagger', 'scepter', 'spirit_crown', 'amulet'],
    spawnWeight: 90, tierRanges: [[0.12, 0.18], [0.19, 0.27], [0.28, 0.37], [0.38, 0.48], [0.49, 0.62]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ globalIncByElement: [0, 0, 0, 0, v, v] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_caster_spell_flat_tri', label: '星火凝晶（附加火/冰/电法术点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_caster_spell_flat', scope: 'mastery_loop',
    allowedCategories: CATS_CASTER_S,
    spawnWeight: 100, tierRanges: [[8, 14], [15, 23], [24, 34], [35, 48], [49, 64]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ spellAddedFlat: [0, v, v, v, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_caster_spell_flat_arcane', label: '冥渊秘契（附加秘法与毒素法术点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_caster_spell_flat', scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'dagger', 'scepter'],
    spawnWeight: 95, tierRanges: [[9, 15], [16, 25], [26, 37], [38, 52], [53, 68]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ spellAddedFlat: [0, 0, 0, 0, v, v] }),
  }),

  // === 73..77: Nightmare+ Classic Diablo Chase Stats (%IAS, Dual Leech, Global Crit, %MF, Lv.24+) ===
  mkStratAffix({
    affixId: 'v41_aff_chase_global_ias', label: '狂热攻势（全局攻击速度%IAS）', slotType: 'suffix',
    mutexGroup: 'mtx_global_ias', scope: 'global_character',
    allowedCategories: ['gloves', 'quiver', 'amulet'],
    spawnWeight: 85, tierRanges: [[8, 10], [11, 14], [15, 18], [19, 22], [23, 26]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ globalIasPct: v }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_sustain_life_leech', label: '鲜血饥渴（攻击生命偷取%）', slotType: 'suffix',
    mutexGroup: 'mtx_life_leech', scope: 'global_character',
    allowedCategories: [...CATS_WEAPON_W, 'gloves', 'belt', 'ring', 'amulet', 'heavy_helm'],
    spawnWeight: 80, tierRanges: [[2, 3], [3, 4], [4, 5], [6, 7], [7, 9]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ lifeLeechPct: v }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_sustain_mana_leech', label: '噬魔之吻（攻击法力偷取%）', slotType: 'suffix',
    mutexGroup: 'mtx_mana_leech', scope: 'global_character',
    allowedCategories: [...CATS_WEAPON_W, 'gloves', 'quiver', 'ring', 'amulet'],
    spawnWeight: 75, tierRanges: [[2, 3], [3, 4], [4, 5], [5, 6], [6, 8]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ manaLeechPct: v }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_chase_global_crit', label: '鹰眼破绽（全局暴击率与暴击伤害）', slotType: 'suffix',
    mutexGroup: 'mtx_global_crit', scope: 'global_character',
    allowedCategories: ['gloves', 'quiver', 'amulet', 'ring', 'spirit_crown', 'heavy_helm'],
    tierReqLevels: [26, 38, 50, 62, 74],
    spawnWeight: 75, tierRanges: [[0.02, 0.03], [0.031, 0.045], [0.046, 0.06], [0.061, 0.075], [0.076, 0.095]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ globalCritChance: v, globalCritMultiBonus: Number((v * 2.5).toFixed(4)) }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_chase_magic_find', label: '贪婪吉运（更佳魔法装备寻宝率%MF）', slotType: 'suffix',
    mutexGroup: 'mtx_magic_find', scope: 'global_character',
    allowedCategories: [...CATS_BOOT_K, 'gloves', 'belt', 'heavy_helm', 'spirit_crown', 'amulet', 'ring'],
    spawnWeight: 75, tierRanges: [[8, 13], [14, 20], [21, 28], [29, 36], [37, 45]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ magicFindPct: v }),
  }),

  // === 78..86: Mastery-Specific Symmetry (Cold/Light/Poison Claw, Elem Kick, Summon, Phys->Magic, Max Cold/Light/Poison Res) ===
  mkStratAffix({
    affixId: 'v41_aff_body_claw_flat_cold', label: '霜牙兽魂（兽爪身体冰冷点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_body_claw_cold', scope: 'claw_body_special',
    allowedCategories: ['spirit_crown', 'gloves', 'amulet', 'ring'],
    spawnWeight: 65, tierRanges: [[10, 18], [19, 30], [31, 44], [45, 60], [61, 78]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ clawBodyFlat: [0, 0, v, 0, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_body_claw_flat_light', label: '雷咆兽魂（兽爪身体闪电点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_body_claw_light', scope: 'claw_body_special',
    allowedCategories: ['spirit_crown', 'gloves', 'amulet', 'ring'],
    spawnWeight: 65, tierRanges: [[12, 22], [23, 36], [37, 52], [53, 70], [71, 90]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ clawBodyFlat: [0, 0, 0, v, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_body_claw_flat_poison', label: '瘟爪兽魂（兽爪身体毒素点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_body_claw_poison', scope: 'claw_body_special',
    allowedCategories: ['spirit_crown', 'gloves', 'amulet', 'ring'],
    spawnWeight: 60, tierRanges: [[10, 18], [19, 30], [31, 44], [45, 60], [61, 78]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ clawBodyFlat: [0, 0, 0, 0, v, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_local_boot_flat_elem', label: '凰炎雷胫（战靴局部火焰与闪电踢击点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_local_boot_elem', scope: 'local_boot',
    allowedCategories: CATS_BOOT_K,
    spawnWeight: 75, tierRanges: [[10, 16], [17, 26], [27, 38], [39, 52], [53, 68]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ localFlat: [0, v, 0, v, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_sum_minion_ferocity', label: '群灵狂怒（召唤物伤害/攻速/坚韧强化）', slotType: 'suffix',
    mutexGroup: 'mtx_summon_ferocity', scope: 'summon_whitelist',
    allowedCategories: ['wand', 'staff', 'caster_focus', ...CATS_SHIELD_B, 'spirit_crown', 'amulet', 'ring', 'belt'],
    spawnWeight: 80, tierRanges: [[0.12, 0.18], [0.19, 0.27], [0.28, 0.38], [0.39, 0.50], [0.51, 0.64]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({
      summonDamageInc: v,
      summonIasPct: Math.round(v * 35),
      summonLifeInc: Number((v * 0.75).toFixed(4)),
    }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_conv_s2_phys_magic', label: '星魂圣淬（阶段2物理转秘法）', slotType: 'prefix',
    mutexGroup: 'mtx_conv_phys', scope: 'conversion_and_pen',
    allowedCategories: ['gloves', ...CATS_WEAPON_W, ...CATS_CASTER_S, 'amulet'],
    spawnWeight: 60, tierRanges: [[0.15, 0.20], [0.21, 0.28], [0.29, 0.36], [0.37, 0.44], [0.45, 0.50]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ stage2Conversions: [{ sourceId: 'v41_aff_conv_s2_phys_magic', from: 'phys', to: 'magic', ratio: v }] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_max_cold_res', label: '极寒圣护（冰冷最大抗性上限）', slotType: 'suffix',
    mutexGroup: 'mtx_max_res_cold', scope: 'conversion_and_pen',
    allowedCategories: ['body_armor', ...CATS_SHIELD_B, 'belt', 'amulet'],
    tierReqLevels: MAX_RES_LVLS, spawnWeight: 45, tierRanges: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ maxResBonus: [0, 0, Math.round(v), 0, 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_max_light_res', label: '雷穹圣护（闪电最大抗性上限）', slotType: 'suffix',
    mutexGroup: 'mtx_max_res_light', scope: 'conversion_and_pen',
    allowedCategories: ['body_armor', ...CATS_SHIELD_B, 'belt', 'amulet'],
    tierReqLevels: MAX_RES_LVLS, spawnWeight: 45, tierRanges: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ maxResBonus: [0, 0, 0, Math.round(v), 0, 0] }),
  }),
  mkStratAffix({
    affixId: 'v41_aff_max_poison_res', label: '翠玉圣护（毒素最大抗性上限）', slotType: 'suffix',
    mutexGroup: 'mtx_max_res_poison', scope: 'conversion_and_pen',
    allowedCategories: ['body_armor', ...CATS_SHIELD_B, 'belt', 'amulet'],
    tierReqLevels: MAX_RES_LVLS, spawnWeight: 45, tierRanges: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ maxResBonus: [0, 0, 0, 0, Math.round(v), 0] }),
  }),
]);
