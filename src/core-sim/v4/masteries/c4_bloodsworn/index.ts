/**
 * PerpetualDusk V4 · Class 4 (血誓战士) Primary, Secondary & Expertise Registry Shard
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C4_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c4_bloodsworn',
  classIndex: 4,
  label: '血誓战士',
  masteryIds: ["4A","4B","4C"],
});

export const C4_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '4A',
    classId: 'c4_bloodsworn',
    label: '双刃狂舞',
    slots: {
      P: makeSlotSpec('4a_twin_clash', 'P', '双刃交锋', 'W', 'phys', 'attack_ias', 10, 0, 0, ["attack","melee","dual_wield"]),
      Q: makeSlotSpec('4a_whirlwind', 'Q', '旋风斩舞', 'W', 'phys', 'attack_ias', 8, 0, 12, ["attack","melee","aoe","channel"]),
      T: makeSlotSpec('4a_blade_parry', 'T', '武器招架', 'W', 'phys', 'active_cooldown', 10, 125, 6, ["attack","parry","tactical"]),
      U: makeSlotSpec('4a_battle_shout', 'U', '战吼激昂', 'W', 'phys', 'active_cooldown', 12, 150, 10, ["warcry","buff"]),
    },
    branches: [
      { branch: 'L', branchId: '4a_L_whetted_edge', label: '磨刃直击点伤', summary: '强化主副手各自局部物理与附加点伤效用' },
      { branch: 'R', branchId: '4a_R_wardrum_proc', label: '战鼓命中触发', summary: '提升高频交锋与旋风周期的合法命中/暴击触发适配' },
    ],
    awakening: { awakeningId: '4a_awk_asymmetric_dance', label: '异刃协奏觉醒', summary: '异质主副手交替命中时保持各自局部独立并返还持续旋风维持怒气' },
  },
  {
    masteryId: '4B',
    classId: 'c4_bloodsworn',
    label: '沸血狂战',
    slots: {
      P: makeSlotSpec('4b_blood_strike', 'P', '渴血猛攻', 'W', 'phys', 'attack_ias', 11, 0, 0, ["attack","melee","bleed"]),
      Q: makeSlotSpec('4b_reckless_rend', 'Q', '舍身裂斩', 'W', 'phys', 'attack_ias', 12, 0, 4, ["attack","melee","life_pay","bleed_consume"], 10),
      T: makeSlotSpec('4b_crimson_finisher', 'T', '血誓终结', 'W', 'phys', 'active_cooldown', 12, 125, 6, ["attack","melee","tactical"]),
      U: makeSlotSpec('4b_blood_oath', 'U', '血誓契约', 'W', 'phys', 'active_cooldown', 10, 100, 0, ["buff","blood_oath"]),
    },
    branches: [
      { branch: 'L', branchId: '4b_L_thick_blood', label: '厚血高位循环', summary: '依托高生命储备、吸血与恢复支撑高频真实付血舍身' },
      { branch: 'R', branchId: '4b_R_last_stand', label: '绝境低血保护', summary: '在低血安全线附近激活有限血盾与流血撕裂兑现' },
    ],
    awakening: { awakeningId: '4b_awk_crimson_torrent', label: '沸血洪流觉醒', summary: '真实付血不可付死且按实付血量强化流血剩余原量撕裂效率' },
  },
  {
    masteryId: '4C',
    classId: 'c4_bloodsworn',
    label: '破军巨武',
    slots: {
      P: makeSlotSpec('4c_cleave_build', 'P', '破军斩', 'W', 'phys', 'attack_ias', 14, 0, 0, ["attack","melee","two_handed"]),
      Q: makeSlotSpec('4c_charged_slam', 'Q', '蓄势重击', 'W', 'phys', 'heavy_charge', 18, 0, 14, ["attack","melee","slam","two_handed"]),
      T: makeSlotSpec('4c_battle_leap', 'T', '战跃接敌', 'W', 'phys', 'active_cooldown', 15, 125, 10, ["attack","melee","slam","movement"]),
      U: makeSlotSpec('4c_colossus_grip', 'U', '巨武精通', 'W', 'phys', 'active_cooldown', 10, 120, 8, ["buff","two_handed"]),
    },
    branches: [
      { branch: 'L', branchId: '4c_L_sweeping_tempo', label: '横军连续即时', summary: '缩短接敌周转并以即时横扫/贯列持续积怒压制' },
      { branch: 'R', branchId: '4c_R_skybreaker_charge', label: '破天极限蓄势', summary: '蓄势时间与挥击帧分算，满阶释放高集中震地与有限余震' },
    ],
    awakening: { awakeningId: '4c_awk_sundering_might', label: '破军神力觉醒', summary: '满阶蓄势重击附带独立单次余震且不复制启动收益' },
  }
]);

export const C4_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '4A',
    classId: 'c4_bloodsworn',
    label: '副专精·双刃狂舞',
    resonanceChoices: [{"choiceId":"4a_r_combo","label":"连续攻击","focusTags":["melee"]},{"choiceId":"4a_r_onhit","label":"命中利用","focusTags":["proc"]},{"choiceId":"4a_r_sustain","label":"战斗恢复","focusTags":["leech"]}],
    transmutationChannels: [{"channelId":"4a_t_life_melee","label":"生命→近战点伤","kind":"attribute_transmute","inputStat":"perm_max_life","outputStat":"flat_melee_phys","xMin":100,"xMax":3200,"slopePerPoint":0.0029}],
    inheritanceChoices: [{"choiceId":"4a_inh_combo","label":"连战技艺","milestones":[1,5,10,15]},{"choiceId":"4a_inh_dual_sync","label":"双持协同","milestones":[1,5,10,15]},{"choiceId":"4a_inh_rage_art","label":"怒气战法","milestones":[1,5,10,15],"grantsSecondResource":"warrior_rage"}],
  },
  {
    masteryId: '4B',
    classId: 'c4_bloodsworn',
    label: '副专精·沸血狂战',
    resonanceChoices: [{"choiceId":"4b_r_bulk","label":"厚血承压","focusTags":["max_life"]},{"choiceId":"4b_r_regen","label":"持续恢复","focusTags":["leech","regen"]},{"choiceId":"4b_r_lowlife","label":"绝境抗压","focusTags":["low_life"]}],
    transmutationChannels: [{"channelId":"4b_t_life_atk","label":"生命→指定攻击点伤","kind":"attribute_transmute","inputStat":"perm_max_life","outputStat":"flat_atk_phys","xMin":100,"xMax":3200,"slopePerPoint":0.0029},{"channelId":"4b_t_regen_mit","label":"恢复投资→承压减伤","kind":"attribute_transmute","inputStat":"perm_regen_invest","outputStat":"pressure_mitigation","xMin":0,"xMax":220,"slopePerPoint":0.0072},{"channelId":"4b_t_light_to_phys","label":"闪电转物理","kind":"stage3_conversion","fromElement":"light","toElement":"phys","maxConversionAt15":0.6},{"channelId":"4b_t_cold_to_phys","label":"冰冷转物理","kind":"stage3_conversion","fromElement":"cold","toElement":"phys","maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"4b_inh_life_pay","label":"生命献力","milestones":[1,5,10,15]},{"choiceId":"4b_inh_combat_leech","label":"战斗汲取","milestones":[1,5,10,15]},{"choiceId":"4b_inh_last_stand","label":"绝境守势","milestones":[1,5,10,15]}],
  },
  {
    masteryId: '4C',
    classId: 'c4_bloodsworn',
    label: '副专精·破军巨武',
    resonanceChoices: [{"choiceId":"4c_r_heavy","label":"重型攻击","focusTags":["slam"]},{"choiceId":"4c_r_breach","label":"破阵覆盖","focusTags":["aoe"]},{"choiceId":"4c_r_charge","label":"蓄势专注","focusTags":["heavy_charge"]}],
    transmutationChannels: [{"channelId":"4c_t_str_slam","label":"力量→重击质量","kind":"attribute_transmute","inputStat":"perm_str","outputStat":"slam_quality","xMin":10,"xMax":520,"slopePerPoint":0.02},{"channelId":"4c_t_mass_wave","label":"武器质量→有限震荡","kind":"attribute_transmute","inputStat":"perm_weapon_mass","outputStat":"shockwave_quality","xMin":20,"xMax":320,"slopePerPoint":0.027},{"channelId":"4c_t_magic_to_phys","label":"秘法转物理","kind":"stage3_conversion","fromElement":"magic","toElement":"phys","maxConversionAt15":0.6},{"channelId":"4c_t_fire_to_phys","label":"火焰转物理","kind":"stage3_conversion","fromElement":"fire","toElement":"phys","maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"4c_inh_heavy_strike","label":"重击技艺","milestones":[1,5,10,15]},{"choiceId":"4c_inh_charge_art","label":"蓄势战法","milestones":[1,5,10,15]},{"choiceId":"4c_inh_shockwave","label":"破阵震荡","milestones":[1,5,10,15]}],
  }
]);

export const C4_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c4_bloodsworn',
  classId: 'c4_bloodsworn',
  label: '血誓战士·本职精研',
  resonanceChoices: [{"choiceId":"exp4_r_weapon","label":"兵刃质量","focusTags":["attack"]},{"choiceId":"exp4_r_sustain","label":"战地恢复","focusTags":["leech"]},{"choiceId":"exp4_r_might","label":"破阵重威","focusTags":["slam"]}],
  transmutationChannels: [{"channelId":"exp4_t_str_atk","label":"力量→武器专项点伤","kind":"attribute_transmute","inputStat":"perm_str","outputStat":"flat_melee_phys","xMin":10,"xMax":550,"slopePerPoint":0.0205}],
  inheritanceChoices: [{"choiceId":"exp4_inh_tempo","label":"连战续航","milestones":[1,5,10,15]},{"choiceId":"exp4_inh_bloodline","label":"血线护持","milestones":[1,5,10,15]},{"choiceId":"exp4_inh_charge","label":"重击凝聚","milestones":[1,5,10,15]}],
  keystoneAdaptations: {"4A":{"adaptationId":"exp_4_4A","template":"Count","summary":"主副手交替交锋与旋风周期的连战怒气衔接"},"4B":{"adaptationId":"exp_4_4B","template":"ActualPaid","summary":"真实生命实付账单与安全线吸血恢复闭环"},"4C":{"adaptationId":"exp_4_4C","template":"Transform","summary":"战跃接敌与蓄势重击阶梯的节奏锁定"}},
});

export const C4_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(["N-M1","N-ACQ-DUAL-MELEE","N-ACQ-HEAVY-2H"]);
