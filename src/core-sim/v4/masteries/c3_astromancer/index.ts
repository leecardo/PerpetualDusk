/**
 * PerpetualDusk V4 · Class 3 (星界术士) Primary, Secondary & Expertise Registry Shard
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C3_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c3_astromancer',
  classIndex: 3,
  label: '星界术士',
  masteryIds: ["3A","3B"],
});

export const C3_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '3A',
    classId: 'c3_astromancer',
    label: '星轨运转',
    slots: {
      P: makeSlotSpec('3a_heat_rise', 'P', '星辉升温', 'S', 'magic', 'cast_fcr', 14, 0, 5, ["spell","magic","heat_gen"]),
      Q: makeSlotSpec('3a_orbit_release', 'Q', '星轨释放', 'S', 'magic', 'cast_fcr', 14, 0, 16, ["spell","magic","orbit"]),
      T: makeSlotSpec('3a_thermal_trim', 'T', '校温散热', 'S', 'magic', 'active_cooldown', 10, 100, 8, ["spell","heat_trim","tactical"]),
      U: makeSlotSpec('3a_astral_bodies', 'U', '轨道星体', 'S', 'magic', 'field_or_hammer_period', 15, 75, 12, ["spell","magic","persistent_orbit"]),
    },
    branches: [
      { branch: 'L', branchId: '3a_L_steady_phase', label: '稳相安全窗口', summary: '长驻稳态热窗改善动作帧并稳定维持近远轨道星体' },
      { branch: 'R', branchId: '3a_R_overclock_surge', label: '超频高风险', summary: '允许逼近并触发真实过载停机换取单次高额星轨爆发' },
    ],
    awakening: { awakeningId: '3a_awk_celestial_clock', label: '天体谐振觉醒', summary: '校温精准落入稳态区间时强化在场星体脉冲且不刷首跳' },
  },
  {
    masteryId: '3B',
    classId: 'c3_astromancer',
    label: '引力坍缩',
    slots: {
      P: makeSlotSpec('3b_grav_charge', 'P', '引力积热', 'S', 'magic', 'cast_fcr', 14, 0, 6, ["spell","magic","heat_gen"]),
      Q: makeSlotSpec('3b_singularity', 'Q', '奇点坍缩', 'S', 'magic', 'cast_fcr', 16, 0, 20, ["spell","magic","aoe","heat_spend"]),
      T: makeSlotSpec('3b_gravity_well', 'T', '引力牵引', 'S', 'magic', 'active_cooldown', 12, 140, 12, ["spell","pull","tactical","support"]),
      U: makeSlotSpec('3b_entropy_shield', 'U', '熵盾转化', 'S', 'magic', 'active_cooldown', 10, 110, 12, ["spell","shield","defense"]),
    },
    branches: [
      { branch: 'L', branchId: '3b_L_frequent_micro', label: '低门槛部分消费', summary: '高频释放小型瞬时奇点保障移动首领命中率' },
      { branch: 'R', branchId: '3b_R_full_collapse', label: '满热全耗坍缩', summary: '热量达顶全耗释放重型黑洞或延迟星陨并按实耗结成熵盾' },
    ],
    awakening: { awakeningId: '3b_awk_event_horizon', label: '事件视界觉醒', summary: '满热释放不被过载抢先清空且对免拉首领转化为视界内聚增幅' },
  }
]);

export const C3_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '3A',
    classId: 'c3_astromancer',
    label: '副专精·星轨运转',
    resonanceChoices: [{"choiceId":"3a_r_cadence","label":"行动节律","focusTags":["cooldown"]},{"choiceId":"3a_r_orbit","label":"轨道输出","focusTags":["persistent_orbit"]},{"choiceId":"3a_r_steady","label":"稳态维持","focusTags":["heat_steady"]}],
    transmutationChannels: [{"channelId":"3a_t_fcr_cdr","label":"施速→合法冷却恢复","kind":"attribute_transmute","inputStat":"perm_fcr","outputStat":"cd_recovery","xMin":0,"xMax":200,"slopePerPoint":0.008},{"channelId":"3a_t_ene_orbit","label":"能量→星体质量","kind":"attribute_transmute","inputStat":"perm_ene","outputStat":"orbit_quality","xMin":10,"xMax":520,"slopePerPoint":0.02},{"channelId":"3a_t_all_to_magic","label":"星辉同化","kind":"stage3_conversion","fromElements":["phys","fire","cold","light","poison"],"toElements":["magic"],"maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"3a_inh_cadence","label":"星律衔接","milestones":[1,5,10,15]},{"choiceId":"3a_inh_orbit_body","label":"轨道星体","milestones":[1,5,10,15]},{"choiceId":"3a_inh_thermal_loop","label":"稳态热循","milestones":[1,5,10,15],"grantsSecondResource":"astral_heat"}],
  },
  {
    masteryId: '3B',
    classId: 'c3_astromancer',
    label: '副专精·引力坍缩',
    resonanceChoices: [{"choiceId":"3b_r_focus","label":"集中释放","focusTags":["aoe"]},{"choiceId":"3b_r_pull","label":"引力覆盖","focusTags":["pull"]},{"choiceId":"3b_r_entropy","label":"熵盾防护","focusTags":["shield"]}],
    transmutationChannels: [{"channelId":"3b_t_ene_shield","label":"能量→实付后护盾质量","kind":"attribute_transmute","inputStat":"perm_ene","outputStat":"post_pay_shield_quality","xMin":10,"xMax":520,"slopePerPoint":0.02},{"channelId":"3b_t_mana_singularity","label":"魔力→奇点质量","kind":"attribute_transmute","inputStat":"perm_max_mana","outputStat":"singularity_quality","xMin":50,"xMax":1600,"slopePerPoint":0.005},{"channelId":"3b_t_all_to_magic","label":"奇点坍缩","kind":"stage3_conversion","fromElements":["phys","fire","cold","light","poison"],"toElements":["magic"],"maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"3b_inh_gravity","label":"引力牵制","milestones":[1,5,10,15],"replacesSlot":"T"},{"choiceId":"3b_inh_heat_dump","label":"热量倾泻","milestones":[1,5,10,15],"grantsSecondResource":"astral_heat"},{"choiceId":"3b_inh_entropy_shield","label":"熵盾回收","milestones":[1,5,10,15]}],
  }
]);

export const C3_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c3_astromancer',
  classId: 'c3_astromancer',
  label: '星界术士·本职精研',
  resonanceChoices: [{"choiceId":"exp3_r_cover","label":"星域覆盖","focusTags":["orbit"]},{"choiceId":"exp3_r_focus","label":"坍缩集中","focusTags":["aoe"]},{"choiceId":"exp3_r_entropy","label":"熵流护盾","focusTags":["shield"]}],
  transmutationChannels: [{"channelId":"exp3_t_ene_astral","label":"能量→轨道与奇点质量","kind":"attribute_transmute","inputStat":"perm_ene","outputStat":"orbit_quality","xMin":10,"xMax":550,"slopePerPoint":0.0205}],
  inheritanceChoices: [{"choiceId":"exp3_inh_trim","label":"精密校温","milestones":[1,5,10,15]},{"choiceId":"exp3_inh_collapse","label":"定点坍缩","milestones":[1,5,10,15]},{"choiceId":"exp3_inh_ward","label":"熵盾稳固","milestones":[1,5,10,15]}],
  keystoneAdaptations: {"3A":{"adaptationId":"exp_3_3A","template":"Upkeep","summary":"稳态热窗与轨道星体重合期间的周期协同"},"3B":{"adaptationId":"exp_3_3B","template":"ActualPaid","summary":"真实消热与实付魔力双账本驱动熵盾与奇点余波"}},
});

export const C3_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(["N-M1","N-ACQ-CASTER-FOCUS","N-ACQ-FP-ELEM-PROC"]);
