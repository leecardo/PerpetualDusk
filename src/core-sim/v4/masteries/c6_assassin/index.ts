/**
 * PerpetualDusk V4.6 · Class 6 (暮影刺客) Primary, Secondary & Expertise Registry Shard (6A / 6B / 6C)
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C6_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c6_assassin',
  classIndex: 6,
  label: '暮影刺客',
  masteryIds: ['6A', '6B', '6C'],
});

export const C6_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '6A',
    classId: 'c6_assassin',
    label: '机关诡术',
    slots: {
      P: makeSlotSpec('6a_deploy_device', 'P', '机关布设', 'S', 'light', 'construct_deploy', 14, 0, 8, ['construct', 'trap', 'martial', 'light', 'fire']),
      Q: makeSlotSpec('6a_overload_detonate', 'Q', '超载与齐爆', 'S', 'fire', 'construct_deploy', 14, 0, 16, ['construct', 'detonate', 'martial', 'aoe']),
      T: makeSlotSpec('6a_retarget_calibrate', 'T', '校靶重装', 'S', 'phys', 'active_cooldown', 10, 100, 8, ['construct', 'tactical']),
      U: makeSlotSpec('6a_fuse_network', 'U', '引线网络', 'S', 'phys', 'active_cooldown', 10, 120, 10, ['construct', 'buff']),
    },
    branches: [
      { branch: 'L', branchId: '6a_L_hive_upkeep', label: '蜂巢持续维护', summary: '满额装置优先重装与激发，避免反复顶替损失部署周期' },
      { branch: 'R', branchId: '6a_R_synchronized_blast', label: '齐鸣集中爆破', summary: '满储地雷与陷阱按固定成员顺序同步引爆并支持静止首领' },
    ],
    awakening: { awakeningId: '6a_awk_master_mechanist', label: '诡械宗师觉醒', summary: '精锐装置质量强化且死亡哨卫争尸落败时零扣费无缝切回雷火射击' },
  },
  {
    masteryId: '6B',
    classId: 'c6_assassin',
    label: '凤凰武学',
    slots: {
      P: makeSlotSpec('6b_gather_qi', 'P', '聚势爪击', 'W', 'phys', 'attack_ias', 9, 0, 0, ['attack', 'martial', 'charge_gen']),
      Q: makeSlotSpec('6b_phoenix_kick', 'Q', '凤凰踢击释放', 'K', 'fire', 'attack_ias', 11, 0, 12, ['kick', 'martial', 'charge_spend']),
      T: makeSlotSpec('6b_focus_poise', 'T', '凝神步法', 'K', 'phys', 'active_cooldown', 10, 110, 8, ['martial', 'dodge', 'tactical', 'support']),
      U: makeSlotSpec('6b_qi_cycle', 'U', '回环护体', 'W', 'phys', 'active_cooldown', 10, 100, 8, ['martial', 'charge_retain']),
    },
    branches: [
      { branch: 'L', branchId: '6b_L_swift_release', label: '迅决低门槛', summary: '2 球即可高频兑现靴术连踢或元素释放' },
      { branch: 'R', branchId: '6b_R_full_orbit', label: '圆满满额释放', summary: '6 球三色 2+2+2 满额释放并严格保证至少实耗 1 球' },
    ],
    awakening: { awakeningId: '6b_awk_phoenix_reborn', label: '凤凰涅槃觉醒', summary: '逐球判定高保留（上限85%，至少实耗1球）并按实耗球数放大靴术 K 终结段' },
  },
  {
    masteryId: '6C',
    classId: 'c6_assassin',
    label: '暗影诡道',
    slots: {
      P: makeSlotSpec('6c_venom_lacerate', 'P', '影毒裂刃', 'W', 'poison', 'attack_ias', 9, 0, 0, ['attack', 'melee', 'martial', 'dual_wield', 'poison', 'bleed']),
      Q: makeSlotSpec('6c_phantom_assault', 'Q', '幽影绝杀', 'W', 'phys', 'attack_ias', 11, 0, 13, ['attack', 'melee', 'martial', 'shadow_exec', 'dual_ailment_burst']),
      T: makeSlotSpec('6c_mind_veil_step', 'T', '影散震爆', 'W', 'magic', 'active_cooldown', 10, 110, 9, ['martial', 'dodge', 'cleanse', 'crowd_control', 'tactical']),
      U: makeSlotSpec('6c_shadow_master', 'U', '暮影分身', 'W', 'poison', 'active_cooldown', 10, 130, 12, ['martial', 'shadow_clone', 'fade', 'buff']),
    },
    branches: [
      { branch: 'L', branchId: '6c_L_twin_phantoms', label: '双影合击', summary: '暮影分身同时维持两具影分身复刻本体实际命中的直击伤害段' },
      { branch: 'R', branchId: '6c_R_arterial_blight', label: '蚀骨裂脉', summary: '赋予35%双异常反应率并将毒血反应冷却缩至16帧，幽影绝杀异常催发独立乘1.30x' },
    ],
    awakening: { awakeningId: '6c_awk_eternal_nightfall', label: '永暮影主觉醒', summary: '影散常驻且持续伤害减免上限升至35%，分身在场时本体暴击恢复生命与法力' },
  },
]);

export const C6_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '6A',
    classId: 'c6_assassin',
    label: '副专精·机关诡术',
    resonanceChoices: [
      { choiceId: '6a_r_output', label: '机关输出', focusTags: ['construct'] },
      { choiceId: '6a_r_deploy', label: '部署经营', focusTags: ['construct_deploy'] },
      { choiceId: '6a_r_proc', label: '触发利用', focusTags: ['proc'] },
    ],
    transmutationChannels: [
      { channelId: '6a_t_deploy_proc', label: '部署速度→合法触发概率', kind: 'attribute_transmute', inputStat: 'perm_deploy_speed', outputStat: 'proc_chance_construct', xMin: 0, xMax: 200, slopePerPoint: 0.0095 },
      { channelId: '6a_t_all_to_fire', label: '烈焰诡雷', kind: 'stage3_conversion', fromElements: ['phys', 'cold', 'light', 'poison', 'magic'], toElements: ['fire'], maxConversionAt15: 0.6 },
      { channelId: '6a_t_all_to_light', label: '雷暴诡雷', kind: 'stage3_conversion', fromElements: ['phys', 'fire', 'cold', 'poison', 'magic'], toElements: ['light'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '6a_inh_sentry', label: '有限哨卫', milestones: [1, 5, 10, 15] },
      { choiceId: '6a_inh_ambush_mine', label: '伏设爆破', milestones: [1, 5, 10, 15] },
      { choiceId: '6a_inh_blade_trap', label: '飞刃机关', milestones: [1, 5, 10, 15] },
    ],
  },
  {
    masteryId: '6B',
    classId: 'c6_assassin',
    label: '副专精·凤凰武学',
    resonanceChoices: [
      { choiceId: '6b_r_martial', label: '连续技击', focusTags: ['martial'] },
      { choiceId: '6b_r_elem', label: '元素释放', focusTags: ['fire', 'cold', 'light'] },
      { choiceId: '6b_r_evade', label: '身法防护', focusTags: ['dodge'] },
    ],
    transmutationChannels: [
      { channelId: '6b_t_ias_retain', label: '攻速→聚气保留率', kind: 'attribute_transmute', inputStat: 'perm_ias', outputStat: 'charge_retain_rate', xMin: 0, xMax: 200, slopePerPoint: 0.006 },
      { channelId: '6b_t_dex_martial', label: '敏捷→武学质量', kind: 'attribute_transmute', inputStat: 'perm_dex', outputStat: 'martial_quality', xMin: 10, xMax: 520, slopePerPoint: 0.02 },
      { channelId: '6b_t_all_to_poison', label: '影毒淬刃', kind: 'stage3_conversion', fromElements: ['phys', 'fire', 'cold', 'light', 'magic'], toElements: ['poison'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '6b_inh_qi_charge', label: '有限聚气', milestones: [1, 5, 10, 15], grantsSecondResource: 'phoenix_charges' },
      { choiceId: '6b_inh_boot_art', label: '靴术战技', milestones: [1, 5, 10, 15], replacesSlot: 'T' },
      { choiceId: '6b_inh_venom_strike', label: '淬毒技击', milestones: [1, 5, 10, 15] },
    ],
  },
  {
    masteryId: '6C',
    classId: 'c6_assassin',
    label: '副专精·暗影诡道',
    resonanceChoices: [
      { choiceId: '6c_r_fade', label: '影散抗压', focusTags: ['dodge', 'defense'] },
      { choiceId: '6c_r_dual_dot', label: '毒血裂脉', focusTags: ['poison', 'bleed', 'dot'] },
      { choiceId: '6c_r_clone', label: '幻影协战', focusTags: ['martial', 'melee'] },
    ],
    transmutationChannels: [
      { channelId: '6c_t_evade_fade_mit', label: '身法→影散减伤转化', kind: 'attribute_transmute', inputStat: 'perm_evasion_invest', outputStat: 'fade_dot_and_phys_mit', xMin: 10, xMax: 160, slopePerPoint: 0.0088 },
      { channelId: '6c_t_dex_bleed_poison', label: '敏捷→毒血裂脉质量', kind: 'attribute_transmute', inputStat: 'perm_dex', outputStat: 'dual_ailment_quality', xMin: 10, xMax: 520, slopePerPoint: 0.02 },
      { channelId: '6c_t_all_to_poison', label: '暗刃淬毒', kind: 'stage3_conversion', fromElements: ['fire', 'cold', 'light', 'magic'], toElements: ['poison'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '6c_inh_fade_ward', label: '影散护体', milestones: [1, 5, 10, 15] },
      { choiceId: '6c_inh_shadow_clone', label: '有限影分身', milestones: [1, 5, 10, 15] },
      { choiceId: '6c_inh_artery_cut', label: '裂脉暗刃', milestones: [1, 5, 10, 15] },
    ],
  },
]);

export const C6_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c6_assassin',
  classId: 'c6_assassin',
  label: '暮影刺客·本职精研',
  resonanceChoices: [
    { choiceId: 'exp6_r_construct', label: '诡械精密', focusTags: ['construct'] },
    { choiceId: 'exp6_r_martial', label: '武学身法', focusTags: ['martial'] },
    { choiceId: 'exp6_r_shadow', label: '影遁杀意', focusTags: ['dodge'] },
  ],
  transmutationChannels: [
    { channelId: 'exp6_t_dex_shadow', label: '敏捷→技击与精准质量', kind: 'attribute_transmute', inputStat: 'perm_dex', outputStat: 'martial_quality', xMin: 10, xMax: 550, slopePerPoint: 0.0205 },
  ],
  inheritanceChoices: [
    { choiceId: 'exp6_inh_upkeep', label: '装置续航', milestones: [1, 5, 10, 15] },
    { choiceId: 'exp6_inh_qi', label: '聚气掌控', milestones: [1, 5, 10, 15] },
    { choiceId: 'exp6_inh_evade', label: '影遁反击', milestones: [1, 5, 10, 15] },
  ],
  keystoneAdaptations: {
    '6A': { adaptationId: 'exp_6_6A', template: 'Cooldown', summary: '满额哨卫重装维护与定点齐爆的引线节律' },
    '6B': { adaptationId: 'exp_6_6B', template: 'ActualPaid', summary: '真实耗球数驱动靴术 K 与双爪 W 分工追击' },
    '6C': { adaptationId: 'exp_6_6C', template: 'Count', summary: '每3次本体影毒裂刃有效命中追加第3击税前直伤的0.75倍并额外叠加1层死印' },
  },
});

export const C6_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(['N-M1', 'N-ACQ-CONSTRUCT-KIT', 'N-ACQ-BOOT-BASE', 'N-ACQ-DUAL-MELEE']);
