/**
 * PerpetualDusk V4 · Class 8 (荒野德鲁伊) Primary, Secondary & Expertise Registry Shard
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C8_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c8_druid',
  classIndex: 8,
  label: '荒野德鲁伊',
  masteryIds: ["8A","8B","8C"],
});

export const C8_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '8A',
    classId: 'c8_druid',
    label: '自然灾变',
    slots: {
      P: makeSlotSpec('8a_tornado', 'P', '龙卷风径', 'S', 'phys', 'cast_fcr', 14, 0, 7, ["spell","nature","wind","phys","persistent_field"]),
      Q: makeSlotSpec('8a_volcano', 'Q', '火山地裂', 'S', 'fire', 'cast_fcr', 16, 0, 20, ["spell","nature","fire","persistent_field"]),
      T: makeSlotSpec('8a_storm_eye', 'T', '风眼迁移', 'S', 'phys', 'active_cooldown', 10, 100, 8, ["spell","nature","wind","phys","reposition","tactical"]),
      U: makeSlotSpec('8a_cataclysm_keep', 'U', '灾变维持', 'S', 'fire', 'field_or_hammer_period', 15, 75, 10, ["spell","nature","field_upkeep"]),
    },
    branches: [
      { branch: 'L', branchId: '8a_L_gale_roam', label: '风系多场路径', summary: '维持限量多道物理龙卷风场与地火覆盖，风眼迁移不刷首跳' },
      { branch: 'R', branchId: '8a_R_caldera_focus', label: '地火单场质量', summary: '集中预算于高质火山熔岩阵地并支持有损提前引爆' },
    ],
    awakening: { awakeningId: '8a_awk_primal_cataclysm', label: '原初灾变觉醒', summary: '无杂兵单首领下物理风火重叠区获得稳定脉冲增幅且载体倒地原位留场' },
  },
  {
    masteryId: '8B',
    classId: 'c8_druid',
    label: '野性变形',
    slots: {
      P: makeSlotSpec('8b_feral_claw', 'P', '兽击撕裂', 'C', 'phys', 'attack_ias', 9, 0, 0, ["claw_attack","melee","shapeshift","ferocity_gen"]),
      Q: makeSlotSpec('8b_rabid_flurry', 'Q', '狂袭与震地', 'C', 'phys', 'attack_ias', 12, 0, 12, ["claw_attack","melee","shapeshift","multi_segment","ferocity_spend"]),
      T: makeSlotSpec('8b_predator_pounce', 'T', '追猎咆哮', 'C', 'phys', 'active_cooldown', 11, 110, 8, ["claw_attack","melee","shapeshift","tactical"]),
      U: makeSlotSpec('8b_beast_heart', 'U', '兽心常驻', 'C', 'phys', 'active_cooldown', 10, 100, 0, ["shapeshift","body","passive_upkeep"]),
    },
    branches: [
      { branch: 'L', branchId: '8b_L_bloodhunt_wolf', label: '猎血狼人', summary: '常驻狼形零蓝 P 有效命中积野性，Q 真实 4 连击启动支付可中断' },
      { branch: 'R', branchId: '8b_R_earthshaker_bear', label: '撼地巨熊', summary: '常驻熊形破甲重掌、震地余震与战中护甲有界打击附加' },
    ],
    awakening: { awakeningId: '8b_awk_alpha_instinct', label: '荒野兽王觉醒', summary: 'C 与 W 严格隔离，满野性释放返还追猎节律且与在场伙伴真实围猎' },
  },
  {
    masteryId: '8C',
    classId: 'c8_druid',
    label: '野兽统御',
    slots: {
      P: makeSlotSpec('8c_hunter_mark', 'P', '猎手印记', 'S', 'phys', 'cast_fcr', 13, 0, 4, ["spell","command","beast_mark"]),
      Q: makeSlotSpec('8c_pack_stampede', 'Q', '群兽奔袭', 'S', 'phys', 'cast_fcr', 15, 0, 16, ["spell","command","beast_order"]),
      T: makeSlotSpec('8c_nature_revive', 'T', '自然复苏', 'S', 'magic', 'active_cooldown', 12, 125, 14, ["spell","beast_revive","tactical"]),
      U: makeSlotSpec('8c_wild_bond', 'U', '野性共鸣', 'S', 'phys', 'active_cooldown', 10, 100, 0, ["command","beast_passive"]),
    },
    branches: [
      { branch: 'L', branchId: '8c_L_same_species_pack', label: '同种群猎', summary: '放开狼/熊编制上限（6/3/3/2），围绕同种兽群集中围猎或双熊护卫' },
      { branch: 'R', branchId: '8c_R_multi_species_symbiosis', label: '多物种共生', summary: '狼、熊、鸦、藤多物种同时在场实际参与时激发共生增益' },
    ],
    awakening: { awakeningId: '8c_awk_lord_of_the_wild', label: '万兽之主觉醒', summary: '倒地占位野兽定时复苏提速且群兽奔袭对单一首领集中协击' },
  }
]);

export const C8_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '8A',
    classId: 'c8_druid',
    label: '副专精·自然灾变',
    resonanceChoices: [{"choiceId":"8a_r_hit","label":"自然直击","focusTags":["nature","spell"]},{"choiceId":"8a_r_field","label":"持续灾变","focusTags":["persistent_field"]},{"choiceId":"8a_r_area","label":"区域覆盖","focusTags":["aoe"]}],
    transmutationChannels: [{"channelId":"8a_t_cmd_period","label":"统御→自然场周期加速","kind":"attribute_transmute","inputStat":"perm_command","outputStat":"field_period_speed","xMin":0,"xMax":280,"slopePerPoint":0.0075},{"channelId":"8a_t_ene_disaster","label":"能量→灾变质量","kind":"attribute_transmute","inputStat":"perm_ene","outputStat":"disaster_quality","xMin":10,"xMax":520,"slopePerPoint":0.02},{"channelId":"8a_t_cataclysm_confluence","label":"灾变合流","kind":"stage3_conversion","fromElements":["phys","fire","cold","light","poison","magic"],"toElements":["phys","fire"],"maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"8a_inh_cataclysm","label":"有限灾变","milestones":[1,5,10,15]},{"choiceId":"8a_inh_carrier_field","label":"依附灾变","milestones":[1,5,10,15]}],
  },
  {
    masteryId: '8B',
    classId: 'c8_druid',
    label: '副专精·野性变形',
    resonanceChoices: [{"choiceId":"8b_r_chase","label":"近战追猎","focusTags":["melee"]},{"choiceId":"8b_r_body","label":"身体承压","focusTags":["max_life","armor"]},{"choiceId":"8b_r_regen","label":"持续恢复","focusTags":["regen","leech"]}],
    transmutationChannels: [{"channelId":"8b_t_cmd_pack_hit","label":"统御→兽群协击质量","kind":"attribute_transmute","inputStat":"perm_command","outputStat":"pack_assist_quality","xMin":0,"xMax":300,"slopePerPoint":0.026},{"channelId":"8b_t_all_to_phys","label":"兽魂扑杀","kind":"stage3_conversion","fromElements":["fire","cold","light","poison","magic"],"toElements":["phys"],"maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"8b_inh_feral_chase","label":"兽性追猎","milestones":[1,5,10,15]},{"choiceId":"8b_inh_stout_hide","label":"强健兽躯","milestones":[1,5,10,15]},{"choiceId":"8b_inh_ferocity","label":"有限野性","milestones":[1,5,10,15],"grantsSecondResource":"feral_ferocity"}],
  },
  {
    masteryId: '8C',
    classId: 'c8_druid',
    label: '副专精·野兽统御',
    resonanceChoices: [{"choiceId":"8c_r_off","label":"单位进攻","focusTags":["summon"]},{"choiceId":"8c_r_guard","label":"单位守护","focusTags":["summon_life"]},{"choiceId":"8c_r_cmd","label":"协同指挥","focusTags":["command"]}],
    transmutationChannels: [{"channelId":"8c_t_cmd_quality","label":"统御→单位质量","kind":"attribute_transmute","inputStat":"perm_command","outputStat":"unit_ias_quality","xMin":0,"xMax":300,"slopePerPoint":0.026},{"channelId":"8c_t_life_survive","label":"生命→指定单位生存","kind":"attribute_transmute","inputStat":"perm_max_life","outputStat":"unit_life_survive","xMin":100,"xMax":3200,"slopePerPoint":0.0009}],
    inheritanceChoices: [{"choiceId":"8c_inh_focus_order","label":"集火号令","milestones":[1,5,10,15],"requiresCompanionOrMercenary":true},{"choiceId":"8c_inh_pack_mend","label":"护群恢复","milestones":[1,5,10,15],"requiresCompanionOrMercenary":true},{"choiceId":"8c_inh_master_sync","label":"主从协作","milestones":[1,5,10,15],"requiresCompanionOrMercenary":true}],
  }
]);

export const C8_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c8_druid',
  classId: 'c8_druid',
  label: '荒野德鲁伊·本职精研',
  resonanceChoices: [{"choiceId":"exp8_r_nature","label":"自然覆盖","focusTags":["nature"]},{"choiceId":"exp8_r_feral","label":"兽躯本能","focusTags":["shapeshift"]},{"choiceId":"exp8_r_pack","label":"荒野统御","focusTags":["command"]}],
  transmutationChannels: [{"channelId":"exp8_t_cmd_wild","label":"统御→荒野协同质量","kind":"attribute_transmute","inputStat":"perm_command","outputStat":"pack_assist_quality","xMin":0,"xMax":310,"slopePerPoint":0.027}],
  inheritanceChoices: [{"choiceId":"exp8_inh_storm","label":"驻场灾变","milestones":[1,5,10,15]},{"choiceId":"exp8_inh_alpha","label":"独行兽魄","milestones":[1,5,10,15]},{"choiceId":"exp8_inh_pack","label":"兽群默契","milestones":[1,5,10,15]}],
  keystoneAdaptations: {"8A":{"adaptationId":"exp_8_8A","template":"Upkeep","summary":"风眼迁移不刷首跳与长期自然场维持增效"},"8B":{"adaptationId":"exp_8_8B","template":"Count","summary":"常驻兽躯有效命中积野性与真实多段释放闭环"},"8C":{"adaptationId":"exp_8_8C","template":"Unit","summary":"在场四物种倒地复苏管理与同种/共生号令深化"}},
});

export const C8_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(["N-M1","N-ACQ-CASTER-FOCUS","N-ACQ-BEAST-PACK"]);
