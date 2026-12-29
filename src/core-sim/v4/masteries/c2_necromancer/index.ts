/**
 * PerpetualDusk V4.6 · Class 2 (死灵法师) Primary, Secondary & Expertise Registry Shard (2A / 2B / 2C)
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C2_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c2_necromancer',
  classIndex: 2,
  label: '死灵法师',
  masteryIds: ['2A', '2B', '2C'],
});

export const C2_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '2A',
    classId: 'c2_necromancer',
    label: '亡灵统御',
    slots: {
      P: makeSlotSpec('2a_bone_craft', 'P', '制骨重启', 'S', 'phys', 'cast_fcr', 14, 0, 0, ['spell', 'bone', 'restart']),
      Q: makeSlotSpec('2a_legion_command', 'Q', '补员与号令', 'S', 'phys', 'cast_fcr', 15, 0, 16, ['spell', 'summon', 'command']),
      T: makeSlotSpec('2a_recast_or_sac', 'T', '白骨重铸', 'S', 'phys', 'active_cooldown', 14, 150, 12, ['spell', 'summon', 'tactical']),
      U: makeSlotSpec('2a_soul_bond', 'U', '主从保护', 'S', 'magic', 'active_cooldown', 10, 120, 10, ['spell', 'summon', 'defense']),
    },
    optionalSlotReplacements: [
      {
        replacementId: 'rep_2a_active_sacrifice',
        targetSlot: 'T',
        sourceId: '2A',
        replacedSkill: makeSlotSpec('rep_2a_active_sacrifice', 'T', '骸骨献祭', 'S', 'phys', 'active_cooldown', 12, 125, 10, ['spell', 'summon', 'sacrifice', 'aoe']),
      },
    ],
    branches: [
      { branch: 'L', branchId: '2a_L_legion', label: '多角色军团', summary: '战士、盾卫与单法术骷髅法师协同编队' },
      { branch: 'R', branchId: '2a_R_lone_golem', label: '独尊魔像', summary: '唯一魔像承载白骨/铁壁/血肉形态并将超额容量有限转质量' },
    ],
    awakening: { awakeningId: '2a_awk_undying_marshal', label: '不朽统帅觉醒', summary: '零兵零骨紧急制骨提速且满编号令附带集中破甲窗口' },
  },
  {
    masteryId: '2B',
    classId: 'c2_necromancer',
    label: '瘟疫遗骸',
    slots: {
      P: makeSlotSpec('2b_plague_seed', 'P', '施毒与造尸', 'S', 'poison', 'cast_fcr', 14, 0, 6, ['spell', 'poison', 'corpse_gen']),
      Q: makeSlotSpec('2b_miasma_or_ce', 'Q', '毒雾与遗骸爆破', 'S', 'poison', 'cast_fcr', 15, 0, 18, ['spell', 'poison', 'corpse_consume', 'aoe']),
      T: makeSlotSpec('2b_medium_supply', 'T', '补充媒介', 'S', 'phys', 'active_cooldown', 14, 125, 10, ['spell', 'corpse_gen', 'tactical']),
      U: makeSlotSpec('2b_blight_aura', 'U', '瘟疫强化', 'S', 'poison', 'active_cooldown', 10, 100, 10, ['spell', 'poison', 'dot']),
    },
    branches: [
      { branch: 'L', branchId: '2b_L_persistent_toxin', label: '持续瘟毒', summary: '叠加瘟毒并传播给附近敌人，毒雾可反复催化，不消耗毒层或遗骸。' },
      { branch: 'R', branchId: '2b_R_corpse_detonation', label: '独立遗骸爆破', summary: '用施毒与造尸或补充媒介制造遗骸，再逐具引爆，造成范围毒伤。' },
    ],
    awakening: { awakeningId: '2b_awk_blight_crucible', label: '疫源熔炉觉醒', summary: '单首领无自然敌尸时强化人造尸转化率与单体深化毒蚀' },
  },
  {
    masteryId: '2C',
    classId: 'c2_necromancer',
    label: '厄咒巫仪',
    slots: {
      P: makeSlotSpec('2c_hex_weave', 'P', '厄咒编织', 'S', 'magic', 'cast_fcr', 13, 0, 5, ['spell', 'curse', 'magic', 'hex_apply']),
      Q: makeSlotSpec('2c_doom_rupture', 'Q', '宿命崩解', 'S', 'magic', 'cast_fcr', 15, 0, 17, ['spell', 'curse', 'poison', 'aoe', 'hex_detonate']),
      T: makeSlotSpec('2c_malediction_transfer', 'T', '灾厄转嫁', 'S', 'poison', 'active_cooldown', 12, 125, 10, ['spell', 'curse', 'cleanse', 'tactical']),
      U: makeSlotSpec('2c_abyssal_dominion', 'U', '深渊巫域', 'S', 'magic', 'active_cooldown', 10, 110, 12, ['spell', 'curse', 'field', 'dot']),
    },
    branches: [
      { branch: 'L', branchId: '2c_L_poly_malediction', label: '万咒同驻', summary: '深渊巫域扩容至三印同驻，衰弱印额外压制元素强化派生直伤并维持厄毒侵蚀波' },
      { branch: 'R', branchId: '2c_R_soul_shatter', label: '碎魂榨取', summary: '宿命崩解以更高充能兑现率有损引爆目标剩余毒素向邻敌扩散并续挂基础巫毒' },
    ],
    awakening: { awakeningId: '2c_awk_arch_hexer', label: '万咒古巫觉醒', summary: '精英与首领厄咒生效系数提升至0.80且目标每带一种厄咒独立放大英雄直伤与持续伤害8%' },
  },
]);

export const C2_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '2A',
    classId: 'c2_necromancer',
    label: '副专精·亡灵统御',
    resonanceChoices: [
      { choiceId: '2a_r_off', label: '单位进攻', focusTags: ['summon'] },
      { choiceId: '2a_r_guard', label: '单位守护', focusTags: ['summon_life'] },
      { choiceId: '2a_r_sync', label: '主从协同', focusTags: ['command'] },
    ],
    transmutationChannels: [
      { channelId: '2a_t_cmd_ias', label: '统御→单位攻速质量', kind: 'attribute_transmute', inputStat: 'perm_command', outputStat: 'unit_ias_quality', xMin: 0, xMax: 300, slopePerPoint: 0.026 },
      { channelId: '2a_t_life_unit', label: '生命→单位生存', kind: 'attribute_transmute', inputStat: 'perm_max_life', outputStat: 'unit_life_survive', xMin: 100, xMax: 3200, slopePerPoint: 0.0009 },
      { channelId: '2a_t_all_to_magic', label: '冥骨蚀灵', kind: 'stage3_conversion', fromElements: ['phys', 'fire', 'cold', 'light', 'poison'], toElements: ['magic'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '2a_inh_undead', label: '有限亡灵', milestones: [1, 5, 10, 15] },
      { choiceId: '2a_inh_bone_ward', label: '骨卫护身', milestones: [1, 5, 10, 15] },
      { choiceId: '2a_inh_bone_salvage', label: '骨材回收', milestones: [1, 5, 10, 15], grantsSecondResource: 'bone_stock' },
    ],
  },
  {
    masteryId: '2B',
    classId: 'c2_necromancer',
    label: '副专精·瘟疫遗骸',
    resonanceChoices: [
      { choiceId: '2b_r_dot', label: '持续毒素', focusTags: ['poison', 'dot'] },
      { choiceId: '2b_r_consume', label: '异常兑现', focusTags: ['ailment_consume'] },
      { choiceId: '2b_r_ce', label: '遗骸爆破', focusTags: ['corpse_consume'] },
    ],
    transmutationChannels: [
      { channelId: '2b_t_all_to_poison', label: '万疫归毒', kind: 'stage3_conversion', fromElements: ['phys', 'fire', 'cold', 'light', 'magic'], toElements: ['poison'], maxConversionAt15: 0.6 },
      { channelId: '2b_t_ene_poison', label: '能量→施毒质量', kind: 'attribute_transmute', inputStat: 'perm_ene', outputStat: 'poison_quality', xMin: 10, xMax: 520, slopePerPoint: 0.02 },
      { channelId: '2b_t_cmd_poison', label: '统御→施毒质量', kind: 'attribute_transmute', inputStat: 'perm_command', outputStat: 'poison_quality', xMin: 0, xMax: 300, slopePerPoint: 0.026 },
    ],
    inheritanceChoices: [
      { choiceId: '2b_inh_venom', label: '瘟毒附着', milestones: [1, 5, 10, 15] },
      { choiceId: '2b_inh_corpse_explosion', label: '遗骸爆破', milestones: [1, 5, 10, 15] },
      { choiceId: '2b_inh_toxin_extract', label: '毒素萃取', milestones: [1, 5, 10, 15], replacesSlot: 'T' },
    ],
  },
  {
    masteryId: '2C',
    classId: 'c2_necromancer',
    label: '副专精·厄咒巫仪',
    resonanceChoices: [
      { choiceId: '2c_r_hex', label: '厄咒加深', focusTags: ['curse', 'ailment_consume'] },
      { choiceId: '2c_r_enfeeble', label: '虚弱减伤', focusTags: ['curse', 'defense'] },
      { choiceId: '2c_r_affliction', label: '秘毒侵蚀', focusTags: ['magic', 'poison'] },
    ],
    transmutationChannels: [
      { channelId: '2c_t_ene_hex_pen', label: '能量→厄咒穿透质量', kind: 'attribute_transmute', inputStat: 'perm_ene', outputStat: 'hex_pen_quality', xMin: 10, xMax: 520, slopePerPoint: 0.019 },
      { channelId: '2c_t_cmd_curse_mit', label: '统御→虚弱承压减伤', kind: 'attribute_transmute', inputStat: 'perm_command', outputStat: 'pressure_mitigation', xMin: 40, xMax: 310, slopePerPoint: 0.0048 },
      { channelId: '2c_t_all_to_magic', label: '巫毒秘契', kind: 'stage3_conversion', fromElements: ['phys', 'fire', 'cold', 'light'], toElements: ['magic'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '2c_inh_auto_hex', label: '巫咒附着', milestones: [1, 5, 10, 15] },
      { choiceId: '2c_inh_doom_pulse', label: '厄运回响', milestones: [1, 5, 10, 15] },
      { choiceId: '2c_inh_hex_transfer', label: '灾厄转嫁', milestones: [1, 5, 10, 15], replacesSlot: 'T' },
    ],
  },
]);

export const C2_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c2_necromancer',
  classId: 'c2_necromancer',
  label: '死灵法师·本职精研',
  resonanceChoices: [
    { choiceId: 'exp2_r_survive', label: '亡灵存续', focusTags: ['summon'] },
    { choiceId: 'exp2_r_toxin', label: '疫毒侵蚀', focusTags: ['poison'] },
    { choiceId: 'exp2_r_salvage', label: '残骸利用', focusTags: ['bone'] },
  ],
  transmutationChannels: [
    { channelId: 'exp2_t_cmd_toxin', label: '统御→死灵专项质量', kind: 'attribute_transmute', inputStat: 'perm_command', outputStat: 'unit_ias_quality', xMin: 0, xMax: 310, slopePerPoint: 0.027 },
  ],
  inheritanceChoices: [
    { choiceId: 'exp2_inh_reinforce', label: '紧急续编', milestones: [1, 5, 10, 15] },
    { choiceId: 'exp2_inh_plague', label: '深层疫毒', milestones: [1, 5, 10, 15] },
    { choiceId: 'exp2_inh_corpse', label: '定量造尸', milestones: [1, 5, 10, 15] },
  ],
  keystoneAdaptations: {
    '2A': { adaptationId: 'exp_2_2A', template: 'Unit', summary: '军团续编与精锐魔像修补的骨材调度联动' },
    '2B': { adaptationId: 'exp_2_2B', template: 'Cooldown', summary: '维毒深度与人造尸周期的内部双循环' },
    '2C': { adaptationId: 'exp_2_2C', template: 'Cooldown', summary: '残骸回收或满充厄咒崩解缩短灾厄转嫁冷却并强化秘法主爆与新施毒伤' },
  },
});

export const C2_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(['N-M1', 'N-ACQ-UNDEAD-BONE', 'N-ACQ-CORPSE-POISON']);
