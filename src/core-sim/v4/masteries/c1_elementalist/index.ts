/**
 * PerpetualDusk V4 · Class 1 (元素法师) Primary, Secondary & Expertise Registry Shard
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C1_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c1_elementalist',
  classIndex: 1,
  label: '元素法师',
  masteryIds: ["1A","1B"],
});

export const C1_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '1A',
    classId: 'c1_elementalist',
    label: '雷霆秘术',
    slots: {
      P: makeSlotSpec('1a_arc_build', 'P', '电击建势', 'S', 'light', 'cast_fcr', 14, 0, 6, ["spell","light"]),
      Q: makeSlotSpec('1a_chain_arc', 'Q', '连弧释放', 'S', 'light', 'cast_fcr', 16, 0, 18, ["spell","light","chain"]),
      T: makeSlotSpec('1a_lightning_rod', 'T', '导雷折光', 'S', 'light', 'active_cooldown', 12, 150, 14, ["spell","light","tactical"]),
      U: makeSlotSpec('1a_mana_shield', 'U', '秘术法盾', 'S', 'magic', 'active_cooldown', 10, 100, 10, ["spell","defense","mana_shield"]),
    },
    branches: [
      { branch: 'L', branchId: '1a_L_rapid_arc', label: '高频施放', summary: '承担魔力供给压力换取高频折光与连弧吞吐' },
      { branch: 'R', branchId: '1a_R_focused_refract', label: '折射单次质量', summary: '单敌未用跳数有限折射并强化单发释放质量' },
    ],
    awakening: { awakeningId: '1a_awk_storm_conduit', label: '雷暴导流觉醒', summary: '感电维持易伤与放电兑现按阈值协同且保留法盾施法底线' },
  },
  {
    masteryId: '1B',
    classId: 'c1_elementalist',
    label: '冰火塑能',
    slots: {
      P: makeSlotSpec('1b_elem_seed', 'P', '建立元素', 'S', 'cold', 'cast_fcr', 14, 0, 7, ["spell","cold","fire"]),
      Q: makeSlotSpec('1b_evocation_burst', 'Q', '塑能释放', 'S', 'fire', 'cast_fcr', 15, 0, 20, ["spell","fire","aoe"]),
      T: makeSlotSpec('1b_phase_shift', 'T', '调相矩阵', 'S', 'cold', 'active_cooldown', 12, 125, 12, ["spell","tactical","support"]),
      U: makeSlotSpec('1b_polarity_ward', 'U', '双极极化强化', 'S', 'fire', 'active_cooldown', 10, 100, 10, ["spell","polarity"]),
    },
    branches: [
      { branch: 'L', branchId: '1b_L_bipolar_cycle', label: '交替双极', summary: '跨真实异色施法回流魔力并触发热冲击' },
      { branch: 'R', branchId: '1b_R_mono_polarize', label: '单色极化', summary: '放弃双极回流换取纯冰碎裂或纯火多层点燃集中预算' },
    ],
    awakening: { awakeningId: '1b_awk_thermal_prism', label: '热力学棱镜觉醒', summary: '首领免控保护期内将溢出寒量或火势有界转化为棱镜直击' },
  }
]);

export const C1_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '1A',
    classId: 'c1_elementalist',
    label: '副专精·雷霆秘术',
    resonanceChoices: [{"choiceId":"1a_r_light","label":"闪电增幅","focusTags":["light"]},{"choiceId":"1a_r_shock","label":"感电态势","focusTags":["shock"]},{"choiceId":"1a_r_mana_guard","label":"魔力防护","focusTags":["mana_shield"]}],
    transmutationChannels: [{"channelId":"1a_t_mana_to_light","label":"魔力→闪电攻击点伤","kind":"attribute_transmute","inputStat":"perm_max_mana","outputStat":"flat_atk_light","xMin":50,"xMax":1600,"slopePerPoint":0.0052},{"channelId":"1a_t_phys_to_light","label":"原量转电","kind":"stage3_conversion","fromElement":"phys","toElement":"light","maxConversionAt15":0.6},{"channelId":"1a_t_fcr_to_proc","label":"施速→元素触发概率","kind":"attribute_transmute","inputStat":"perm_fcr","outputStat":"proc_chance_elem","xMin":0,"xMax":200,"slopePerPoint":0.0095},{"channelId":"1a_t_magic_to_light","label":"秘法转电","kind":"stage3_conversion","fromElement":"magic","toElement":"light","maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"1a_inh_enchant","label":"雷霆附魔","milestones":[1,5,10,15]},{"choiceId":"1a_inh_mana_shield","label":"有限法盾","milestones":[1,5,10,15]},{"choiceId":"1a_inh_lightning_proc","label":"雷电施法","milestones":[1,5,10,15]}],
  },
  {
    masteryId: '1B',
    classId: 'c1_elementalist',
    label: '副专精·冰火塑能',
    resonanceChoices: [{"choiceId":"1b_r_cold","label":"凛冬冰寒","focusTags":["cold"]},{"choiceId":"1b_r_fire","label":"炽焰点燃","focusTags":["fire"]},{"choiceId":"1b_r_alt","label":"冰火交替","focusTags":["cold","fire"]}],
    transmutationChannels: [{"channelId":"1b_t_mana_to_fc","label":"魔力→冰火攻击点伤","kind":"attribute_transmute","inputStat":"perm_max_mana","outputStat":"flat_atk_fire_cold","xMin":50,"xMax":1600,"slopePerPoint":0.0052},{"channelId":"1b_t_phys_to_cold","label":"原量转冰","kind":"stage3_conversion","fromElement":"phys","toElement":"cold","maxConversionAt15":0.6},{"channelId":"1b_t_phys_to_fire","label":"原量转火","kind":"stage3_conversion","fromElement":"phys","toElement":"fire","maxConversionAt15":0.6},{"channelId":"1b_t_magic_to_fire","label":"秘法转火","kind":"stage3_conversion","fromElement":"magic","toElement":"fire","maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"1b_inh_enchant","label":"元素附魔","milestones":[1,5,10,15]},{"choiceId":"1b_inh_evocation","label":"塑能施法","milestones":[1,5,10,15]},{"choiceId":"1b_inh_bipolar","label":"双极调和","milestones":[1,5,10,15],"replacesSlot":"T"}],
  }
]);

export const C1_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c1_elementalist',
  classId: 'c1_elementalist',
  label: '元素法师·本职精研',
  resonanceChoices: [{"choiceId":"exp1_r_cast","label":"纯粹施法","focusTags":["spell"]},{"choiceId":"exp1_r_ward","label":"奥术防护","focusTags":["mana_shield"]},{"choiceId":"exp1_r_state","label":"元素状态","focusTags":["ailment"]}],
  transmutationChannels: [{"channelId":"exp1_t_mana_elem","label":"魔力→指定元素点伤","kind":"attribute_transmute","inputStat":"perm_max_mana","outputStat":"flat_spell_magic","xMin":50,"xMax":1650,"slopePerPoint":0.0054}],
  inheritanceChoices: [{"choiceId":"exp1_inh_reserve","label":"奥术蓄池","milestones":[1,5,10,15]},{"choiceId":"exp1_inh_discharge","label":"状态兑现","milestones":[1,5,10,15]},{"choiceId":"exp1_inh_guard","label":"法盾稳流","milestones":[1,5,10,15]}],
  keystoneAdaptations: {"1A":{"adaptationId":"exp_1_1A","template":"ActualPaid","summary":"留蓝承伤与实付放电双窗口内部调谐"},"1B":{"adaptationId":"exp_1_1B","template":"Count","summary":"调相交替与单色极化的魔力回流深化"}},
});

export const C1_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(["N-M1","N-ACQ-CASTER-FOCUS","N-ACQ-FP-ELEM-PROC"]);
