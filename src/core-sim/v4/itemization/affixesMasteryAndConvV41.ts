/**
 * PerpetualDusk V4.1 · Affix Family Catalog Part 2/3 & Unified 86-Family Registry
 * Combined Total = 32 (Local/Core) + 32 (Mastery/Conv) + 22 (Progression/Chase) = 86 Scoped Affix Families.
 */

import type { AffixScopeV41 } from '../contracts/index.js';
import {
  CATS_BOOT_K,
  CATS_CASTER_S,
  CATS_JEWELRY,
  CATS_SHIELD_B,
  CATS_WEAPON_W,
  V41_AFFIXES_LOCAL_AND_CORE_32,
  type AffixFamilyDefinitionV41,
  type FiveTierScalarRangesV41,
} from './affixesLocalAndCoreV41.js';
import { V41_AFFIXES_PROGRESSION_AND_CHASE_22 } from './affixesProgressionAndChaseV41.js';
import { ALL_90_ITEM_BASES_V41 } from './basesArmorJewelryV41.js';
import { assertNoTestFixturesInFormalListV41 } from './m0FixturesV41.js';

const MID_REQ_LVLS = [8, 24, 40, 56, 72] as const;

function mkAdvAffix(
  spec: Omit<AffixFamilyDefinitionV41, 'tierReqLevels' | 'fpCostRange' | 'goldCraftCost' | 'dustCraftCost'> & {
    readonly tierReqLevels?: readonly [number, number, number, number, number];
    readonly fpCostRange?: readonly [number, number];
    readonly goldCraftCost?: number;
    readonly dustCraftCost?: number;
  },
): AffixFamilyDefinitionV41 {
  return Object.freeze({
    tierReqLevels: spec.tierReqLevels ?? MID_REQ_LVLS,
    fpCostRange: spec.fpCostRange ?? ([5, 8] as const),
    goldCraftCost: spec.goldCraftCost ?? 120,
    dustCraftCost: spec.dustCraftCost ?? 8,
    ...spec,
  });
}

const SKILL_1_TO_2: FiveTierScalarRangesV41 = [[1, 1], [1, 1], [1, 1], [2, 2], [2, 2]];
const SKILL_1_TO_3: FiveTierScalarRangesV41 = [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3]];

export const V41_AFFIXES_MASTERY_AND_CONV_32: readonly AffixFamilyDefinitionV41[] = Object.freeze([
  // === 33..35: Claw Body C Special Domain (claw_body_special) ===
  mkAdvAffix({
    affixId: 'v41_aff_body_claw_scale', label: '兽心怒脉（兽爪身体基础倍率）', slotType: 'prefix',
    mutexGroup: 'mtx_body_claw_scale', scope: 'claw_body_special',
    allowedCategories: ['spirit_crown', 'body_armor', 'gloves', 'amulet'],
    spawnWeight: 80, tierRanges: [[0.18, 0.30], [0.31, 0.45], [0.46, 0.62], [0.63, 0.78], [0.79, 0.95]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ clawBodyScale: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_body_claw_flat_phys', label: '撕裂利爪（兽爪身体物理点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_body_claw_phys', scope: 'claw_body_special',
    allowedCategories: ['spirit_crown', 'gloves', 'amulet', 'ring'],
    spawnWeight: 75, tierRanges: [[6, 12], [13, 20], [21, 30], [31, 42], [43, 56]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ clawBodyFlat: [v, 0, 0, 0, 0, 0] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_body_claw_flat_fire', label: '熔爪兽魂（兽爪身体火焰点伤）', slotType: 'prefix',
    mutexGroup: 'mtx_body_claw_fire', scope: 'claw_body_special',
    allowedCategories: ['spirit_crown', 'gloves', 'amulet'],
    spawnWeight: 65, tierRanges: [[8, 15], [16, 26], [27, 38], [39, 52], [53, 68]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ clawBodyFlat: [0, v, 0, 0, 0, 0] }),
  }),

  // === 36..40: Soft Skill Bonus Domain (soft_skill_bonus) ===
  mkAdvAffix({
    affixId: 'v41_aff_soft_all_primary', label: '大宗师之（所有已解锁主专精技能）', slotType: 'prefix',
    mutexGroup: 'mtx_soft_all_pri', scope: 'soft_skill_bonus',
    allowedCategories: [...CATS_CASTER_S, 'spirit_crown', 'heavy_helm', 'amulet'],
    tierReqLevels: [22, 36, 48, 62, 74], spawnWeight: 45, tierRanges: SKILL_1_TO_2,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ allPrimarySkills: Math.round(v) }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_soft_caster_triad', label: '奥术秘传之（元素/死灵/星界主专精技能）', slotType: 'prefix',
    mutexGroup: 'mtx_soft_class_pri', scope: 'soft_skill_bonus',
    allowedCategories: [...CATS_CASTER_S, 'dagger', 'spirit_crown', 'amulet'],
    tierReqLevels: [14, 28, 44, 58, 72], spawnWeight: 55, tierRanges: SKILL_1_TO_3,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => {
      const n = Math.round(v);
      return { classPrimarySkills: { c1_elementalist: n, c2_necromancer: n, c3_astromancer: n } };
    },
  }),
  mkAdvAffix({
    affixId: 'v41_aff_soft_martial_triad', label: '圣武战魂之（血誓/圣骑/刺客主专精技能）', slotType: 'prefix',
    mutexGroup: 'mtx_soft_class_pri', scope: 'soft_skill_bonus',
    allowedCategories: [
      'one_hand_sword', 'one_hand_axe', 'scepter', 'claw', 'dagger',
      'two_hand_sword', 'two_hand_mace', 'polearm', 'hand_crossbow',
      ...CATS_SHIELD_B, ...CATS_BOOT_K, 'heavy_helm', 'gloves', 'amulet',
    ],
    tierReqLevels: [14, 28, 44, 58, 72], spawnWeight: 55, tierRanges: SKILL_1_TO_3,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => {
      const n = Math.round(v);
      return { classPrimarySkills: { c4_bloodsworn: n, c5_paladin: n, c6_assassin: n } };
    },
  }),
  mkAdvAffix({
    affixId: 'v41_aff_soft_wild_duad', label: '荒野巡猎之（游侠/德鲁伊主专精技能）', slotType: 'prefix',
    mutexGroup: 'mtx_soft_class_pri', scope: 'soft_skill_bonus',
    allowedCategories: [
      'bow', 'heavy_crossbow', 'hand_crossbow',
      'javelin', 'throwing_knife', 'throwing_axe',
      'two_hand_mace', 'polearm', 'staff', 'wand',
      'spirit_crown', 'quiver', 'amulet',
    ],
    tierReqLevels: [14, 28, 44, 58, 72], spawnWeight: 55, tierRanges: SKILL_1_TO_3,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => {
      const n = Math.round(v);
      return { classPrimarySkills: { c7_ranger: n, c8_druid: n } };
    },
  }),
  mkAdvAffix({
    affixId: 'v41_aff_soft_inheritance', label: '古契传承之（已解锁副系传承技艺等级）', slotType: 'suffix',
    mutexGroup: 'mtx_soft_inh', scope: 'soft_skill_bonus',
    allowedCategories: ['amulet', 'ring', 'spirit_crown', 'caster_focus'],
    tierReqLevels: [16, 30, 46, 60, 74], spawnWeight: 50, tierRanges: SKILL_1_TO_3,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ inheritanceSkillBonus: Math.round(v) }),
  }),

  // === 41..48: Mastery Loop & Specialized Defense Domain (mastery_loop) ===
  mkAdvAffix({
    affixId: 'v41_aff_loop_global_fcr', label: '奥术流转（全局施法速度%）', slotType: 'suffix',
    mutexGroup: 'mtx_global_fcr', scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, ...CATS_JEWELRY, 'spirit_crown', 'gloves', 'belt'],
    spawnWeight: 105, tierRanges: [[8, 12], [13, 18], [19, 24], [25, 32], [33, 40]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ globalFcrPct: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_mana_shield', label: '棱镜心盾（合并法盾吸收比例）', slotType: 'prefix',
    mutexGroup: 'mtx_mana_shield', scope: 'mastery_loop',
    allowedCategories: [...CATS_CASTER_S, 'body_armor', 'amulet'],
    spawnWeight: 65, tierRanges: [[0.06, 0.09], [0.10, 0.13], [0.14, 0.18], [0.19, 0.23], [0.24, 0.28]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ manaShieldRatio: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_resv_eff', label: '圣咏节流（光环魔力保留效率）', slotType: 'suffix',
    mutexGroup: 'mtx_resv_eff', scope: 'mastery_loop',
    allowedCategories: ['scepter', ...CATS_SHIELD_B, 'heavy_helm', 'spirit_crown', 'amulet'],
    spawnWeight: 65, tierRanges: [[0.04, 0.06], [0.07, 0.09], [0.10, 0.12], [0.13, 0.16], [0.17, 0.20]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ manaReservationEfficiency: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_dodge', label: '影遁步法（全局攻击闪避率）', slotType: 'suffix',
    mutexGroup: 'mtx_dodge', scope: 'mastery_loop',
    allowedCategories: ['light_boot', 'body_armor', 'gloves', 'belt', 'quiver'],
    spawnWeight: 75, tierRanges: [[0.03, 0.05], [0.06, 0.08], [0.09, 0.11], [0.12, 0.15], [0.16, 0.19]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ dodgeChance: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_parry', label: '交锋格架（武器招架率）', slotType: 'suffix',
    mutexGroup: 'mtx_parry', scope: 'mastery_loop',
    allowedCategories: ['one_hand_sword', 'two_hand_sword', 'polearm', 'claw', 'gloves'],
    spawnWeight: 70, tierRanges: [[0.04, 0.06], [0.07, 0.09], [0.10, 0.13], [0.14, 0.17], [0.18, 0.22]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ weaponParryChance: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_phys_dr', label: '不屈铁躯（独立物理伤害减免）', slotType: 'prefix',
    mutexGroup: 'mtx_phys_dr', scope: 'mastery_loop',
    allowedCategories: ['body_armor', 'heavy_helm', 'belt', 'tower_shield'],
    spawnWeight: 60, tierRanges: [[0.03, 0.04], [0.05, 0.06], [0.07, 0.09], [0.10, 0.12], [0.13, 0.15]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ physDrPct: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_slot_p_focus', label: '建势专精（主槽 P 技能软加成）', slotType: 'prefix',
    mutexGroup: 'mtx_slot_p', scope: 'mastery_loop',
    allowedCategories: ['gloves', 'ring', 'quiver'],
    tierReqLevels: [18, 32, 48, 62, 74], spawnWeight: 55, tierRanges: SKILL_1_TO_2,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ primarySlotSkills: { P: Math.round(v) } }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_loop_slot_q_focus', label: '兑现专精（主槽 Q 技能软加成）', slotType: 'prefix',
    mutexGroup: 'mtx_slot_q', scope: 'mastery_loop',
    allowedCategories: ['gloves', 'amulet', 'caster_focus'],
    tierReqLevels: [18, 32, 48, 62, 74], spawnWeight: 55, tierRanges: SKILL_1_TO_2,
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ primarySlotSkills: { Q: Math.round(v) } }),
  }),

  // === 49..57: Stage 2 Conversions, Elemental Penetrations & Max Res (conversion_and_pen) ===
  mkAdvAffix({
    affixId: 'v41_aff_conv_s2_phys_fire', label: '炽燃锻钢（阶段2物理转火）', slotType: 'prefix',
    mutexGroup: 'mtx_conv_phys', scope: 'conversion_and_pen',
    allowedCategories: ['gloves', ...CATS_WEAPON_W, 'amulet'],
    spawnWeight: 65, tierRanges: [[0.15, 0.20], [0.21, 0.28], [0.29, 0.36], [0.37, 0.44], [0.45, 0.50]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ stage2Conversions: [{ sourceId: 'v41_aff_conv_s2_phys_fire', from: 'phys', to: 'fire', ratio: v }] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_conv_s2_phys_cold', label: '凛霜淬刃（阶段2物理转冰）', slotType: 'prefix',
    mutexGroup: 'mtx_conv_phys', scope: 'conversion_and_pen',
    allowedCategories: ['gloves', ...CATS_WEAPON_W, 'amulet'],
    spawnWeight: 65, tierRanges: [[0.15, 0.20], [0.21, 0.28], [0.29, 0.36], [0.37, 0.44], [0.45, 0.50]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ stage2Conversions: [{ sourceId: 'v41_aff_conv_s2_phys_cold', from: 'phys', to: 'cold', ratio: v }] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_conv_s2_phys_light', label: '雷弧导流（阶段2物理转电）', slotType: 'prefix',
    mutexGroup: 'mtx_conv_phys', scope: 'conversion_and_pen',
    allowedCategories: ['gloves', ...CATS_WEAPON_W, 'amulet'],
    spawnWeight: 65, tierRanges: [[0.15, 0.20], [0.21, 0.28], [0.29, 0.36], [0.37, 0.44], [0.45, 0.50]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ stage2Conversions: [{ sourceId: 'v41_aff_conv_s2_phys_light', from: 'phys', to: 'light', ratio: v }] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_conv_s2_phys_poison', label: '蛇吻浸染（阶段2物理转毒）', slotType: 'prefix',
    mutexGroup: 'mtx_conv_phys', scope: 'conversion_and_pen',
    allowedCategories: ['gloves', 'dagger', 'claw', 'throwing_knife', 'amulet'],
    spawnWeight: 60, tierRanges: [[0.15, 0.20], [0.21, 0.28], [0.29, 0.36], [0.37, 0.44], [0.45, 0.50]],
    unitKind: 'ratio', precisionDecimals: 4, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ stage2Conversions: [{ sourceId: 'v41_aff_conv_s2_phys_poison', from: 'phys', to: 'poison', ratio: v }] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_pen_fire', label: '焚界之（本源火焰抗性穿透）', slotType: 'prefix',
    mutexGroup: 'mtx_pen_fire', scope: 'conversion_and_pen',
    allowedCategories: [...CATS_CASTER_S, 'spirit_crown', 'amulet'],
    tierReqLevels: [24, 38, 52, 64, 76], spawnWeight: 50, tierRanges: [[3, 4], [5, 7], [8, 10], [11, 13], [14, 16]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ sourcePenetration: [0, v, 0, 0, 0, 0] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_pen_cold', label: '破冰之（本源冰冷抗性穿透）', slotType: 'prefix',
    mutexGroup: 'mtx_pen_cold', scope: 'conversion_and_pen',
    allowedCategories: [...CATS_CASTER_S, 'spirit_crown', 'amulet'],
    tierReqLevels: [24, 38, 52, 64, 76], spawnWeight: 50, tierRanges: [[3, 4], [5, 7], [8, 10], [11, 13], [14, 16]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ sourcePenetration: [0, 0, v, 0, 0, 0] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_pen_light', label: '贯雷之（本源闪电抗性穿透）', slotType: 'prefix',
    mutexGroup: 'mtx_pen_light', scope: 'conversion_and_pen',
    allowedCategories: [...CATS_CASTER_S, 'javelin', 'spirit_crown', 'amulet'],
    tierReqLevels: [24, 38, 52, 64, 76], spawnWeight: 50, tierRanges: [[3, 4], [5, 7], [8, 10], [11, 13], [14, 16]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ sourcePenetration: [0, 0, 0, v, 0, 0] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_pen_magic_poison', label: '蚀界之（本源毒与魔法穿透）', slotType: 'prefix',
    mutexGroup: 'mtx_pen_mp', scope: 'conversion_and_pen',
    allowedCategories: [...CATS_CASTER_S, 'dagger', 'scepter', 'amulet'],
    tierReqLevels: [24, 38, 52, 64, 76], spawnWeight: 50, tierRanges: [[3, 4], [5, 7], [8, 10], [11, 13], [14, 16]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ sourcePenetration: [0, 0, 0, 0, v, v] }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_max_fire_res', label: '余烬圣护（火焰最大抗性上限）', slotType: 'suffix',
    mutexGroup: 'mtx_max_res_fire', scope: 'conversion_and_pen',
    allowedCategories: ['body_armor', ...CATS_SHIELD_B, 'belt', 'amulet'],
    tierReqLevels: [28, 42, 56, 68, 78], spawnWeight: 45, tierRanges: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ maxResBonus: [0, Math.round(v), 0, 0, 0, 0] }),
  }),

  // === 58..60: Summon & Construct Whitelist Domains ===
  mkAdvAffix({
    affixId: 'v41_aff_sum_command_perm', label: '统帅威仪（永久统御点数）', slotType: 'prefix',
    mutexGroup: 'mtx_command_perm', scope: 'summon_whitelist',
    allowedCategories: ['wand', 'staff', 'caster_focus', ...CATS_SHIELD_B, 'spirit_crown', 'amulet', 'ring'],
    spawnWeight: 85, tierRanges: [[10, 16], [17, 26], [27, 38], [39, 52], [53, 66]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ commandPerm: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_con_deploy_speed', label: '机巧布设（机关部署速度%）', slotType: 'suffix',
    mutexGroup: 'mtx_deploy_speed', scope: 'construct_whitelist',
    allowedCategories: ['claw', 'dagger', 'hand_crossbow', 'gloves', 'belt', 'amulet'],
    spawnWeight: 80, tierRanges: [[10, 15], [16, 22], [23, 30], [31, 38], [39, 46]],
    unitKind: 'pct_points', precisionDecimals: 2, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({ deploySpeedPct: v }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_con_cap_bonus', label: '蜂巢阵列（机关总容量上限加成）', slotType: 'prefix',
    mutexGroup: 'mtx_con_cap', scope: 'construct_whitelist',
    allowedCategories: ['claw', 'gloves', 'amulet'],
    tierReqLevels: [25, 40, 55, 68, 78], spawnWeight: 40,
    tierRanges: [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ constructCapBonus: Math.round(v) }),
  }),

  // === 61..64: Granted Mechanism Domain (granted_mechanism) ===
  mkAdvAffix({
    affixId: 'v41_aff_grant_onhit_arc', label: '雷鸣刻印（有效命中独立触发电弧）', slotType: 'suffix',
    mutexGroup: 'mtx_grant_proc_hit', scope: 'granted_mechanism',
    allowedCategories: [...CATS_WEAPON_W, ...CATS_JEWELRY],
    spawnWeight: 55, tierRanges: [[24, 34], [35, 50], [51, 70], [71, 95], [96, 125]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({
      grantedTrigger: {
        effectId: 'proc_arc_bolt', hook: 'on_effective_hit', allowedBases: ['W', 'S', 'B', 'K', 'C'],
        personalIcdFrames: 12, independentManaCost: 3, baseChance: 0.35, damageScalar: v, element: 'light',
      },
    }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_grant_oncrit_frost', label: '凛星刻印（暴击独立触发寒霜新星）', slotType: 'suffix',
    mutexGroup: 'mtx_grant_proc_crit', scope: 'granted_mechanism',
    allowedCategories: [...CATS_WEAPON_W, ...CATS_CASTER_S, ...CATS_JEWELRY],
    spawnWeight: 50, tierRanges: [[30, 44], [45, 64], [65, 88], [89, 118], [119, 155]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({
      grantedTrigger: {
        effectId: 'proc_frost_nova', hook: 'on_crit', allowedBases: ['W', 'S', 'B', 'K', 'C'],
        personalIcdFrames: 18, independentManaCost: 4, baseChance: 0.50, damageScalar: v, element: 'cold',
      },
    }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_grant_onblock_pulse', label: '圣裁反震（真实格挡触发圣光脉冲）', slotType: 'suffix',
    mutexGroup: 'mtx_grant_proc_block', scope: 'granted_mechanism',
    allowedCategories: CATS_SHIELD_B,
    spawnWeight: 60, tierRanges: [[32, 46], [47, 68], [69, 94], [95, 126], [127, 165]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: true,
    buildPayload: (v) => ({
      grantedTrigger: {
        effectId: 'proc_holy_pulse', hook: 'on_block', allowedBases: ['W', 'S', 'B', 'K', 'C'],
        personalIcdFrames: 15, independentManaCost: 0, baseChance: 0.75, damageScalar: v, element: 'magic',
      },
    }),
  }),
  mkAdvAffix({
    affixId: 'v41_aff_grant_self_burn', label: '灰烬苦修（激活双阈值迟滞自燃光环）', slotType: 'prefix',
    mutexGroup: 'mtx_grant_self_burn', scope: 'granted_mechanism',
    allowedCategories: ['body_armor', ...CATS_SHIELD_B, 'amulet'],
    spawnWeight: 40, tierRanges: [[15, 25], [26, 40], [41, 60], [61, 85], [86, 115]],
    unitKind: 'int', precisionDecimals: 0, isCoreNaturalT0Eligible: false,
    buildPayload: (v) => ({ grantedSelfBurn: true, flatMaxLife: v }),
  }),
]);

export const ALL_86_AFFIX_FAMILIES_V41: readonly AffixFamilyDefinitionV41[] = Object.freeze([
  ...V41_AFFIXES_LOCAL_AND_CORE_32,
  ...V41_AFFIXES_MASTERY_AND_CONV_32,
  ...V41_AFFIXES_PROGRESSION_AND_CHASE_22,
]);

export const ALL_AFFIX_FAMILIES_V41 = ALL_86_AFFIX_FAMILIES_V41;
/** Backward-compatible symbol referencing the unified 86-family formal affix pool. */
export const ALL_64_AFFIX_FAMILIES_V41 = ALL_86_AFFIX_FAMILIES_V41;

const AFFIX_MAP_V41 = new Map<string, AffixFamilyDefinitionV41>(
  ALL_86_AFFIX_FAMILIES_V41.map((a) => [a.affixId, a]),
);

export function getAffixFamilyByIdV41(affixId: string): AffixFamilyDefinitionV41 | undefined {
  return AFFIX_MAP_V41.get(affixId);
}

const REQUIRED_AFFIX_SCOPES_V41: readonly AffixScopeV41[] = [
  'local_weapon', 'local_shield', 'local_boot', 'claw_body_special',
  'soft_skill_bonus', 'mastery_loop', 'conversion_and_pen',
  'summon_whitelist', 'construct_whitelist', 'granted_mechanism', 'global_character',
];

export function auditM1CatalogSchemaV41(): {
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
  if (ALL_90_ITEM_BASES_V41.length !== 90) errors.push(`Expected 90 bases, got ${ALL_90_ITEM_BASES_V41.length}`);
  const baseIds = new Set(ALL_90_ITEM_BASES_V41.map((b) => b.baseId));
  if (baseIds.size !== 90) errors.push(`Duplicate baseId detected (${baseIds.size}/90)`);
  const protoIds = new Set(ALL_90_ITEM_BASES_V41.map((b) => b.prototypeId));
  if (protoIds.size !== 30) errors.push(`Expected 30 prototypes, got ${protoIds.size}`);

  if (ALL_86_AFFIX_FAMILIES_V41.length !== 86) {
    errors.push(`Expected 86 affix families, got ${ALL_86_AFFIX_FAMILIES_V41.length}`);
  }
  const affixIds = new Set(ALL_86_AFFIX_FAMILIES_V41.map((a) => a.affixId));
  if (affixIds.size !== 86) errors.push(`Duplicate affixId detected (${affixIds.size}/86)`);

  const scopeSet = new Set(ALL_86_AFFIX_FAMILIES_V41.map((a) => a.scope));
  for (const reqScope of REQUIRED_AFFIX_SCOPES_V41) {
    if (!scopeSet.has(reqScope)) errors.push(`Missing required affix scope: ${reqScope}`);
  }
  for (const a of ALL_86_AFFIX_FAMILIES_V41) {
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
    weaponAndOffhandCount: 54,
    armorAndJewelryCount: 36,
    prototypeCount: protoIds.size,
    affixFamilyCount: ALL_86_AFFIX_FAMILIES_V41.length,
    errors,
  };
}
