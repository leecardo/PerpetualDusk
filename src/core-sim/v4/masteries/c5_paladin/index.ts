/**
 * PerpetualDusk V4.6 · Class 5 (圣辉骑士) Primary, Secondary & Expertise Registry Shard (5A / 5B / 5C)
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C5_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c5_paladin',
  classIndex: 5,
  label: '圣辉骑士',
  masteryIds: ['5A', '5B', '5C'],
});

export const C5_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '5A',
    classId: 'c5_paladin',
    label: '神圣祝锤',
    slots: {
      P: makeSlotSpec('5a_forge_hammer', 'P', '神圣铸锤', 'S', 'magic', 'cast_fcr', 14, 0, 7, ['spell', 'magic', 'holy', 'hammer_orbit']),
      Q: makeSlotSpec('5a_hammer_recall', 'Q', '祝锤回收与阵列', 'S', 'magic', 'cast_fcr', 14, 0, 16, ['spell', 'magic', 'holy', 'aoe']),
      T: makeSlotSpec('5a_sanctum_shift', 'T', '阵地调度', 'S', 'magic', 'active_cooldown', 12, 125, 10, ['spell', 'holy', 'tactical']),
      U: makeSlotSpec('5a_blessed_aura', 'U', '圣辉祝福', 'S', 'magic', 'field_or_hammer_period', 25, 50, 0, ['aura', 'holy', 'reserve']),
    },
    branches: [
      { branch: 'L', branchId: '5a_L_swift_recall', label: '疾铸快速召回', summary: '紧凑锤数配合高频主动回收兑现定点爆发' },
      { branch: 'R', branchId: '5a_R_pilgrim_array', label: '巡礼长期布阵', summary: '维持多枚离散轨迹祝锤与奉献圣域持续压制' },
    ],
    awakening: { awakeningId: '5a_awk_halo_orbit', label: '圣环巡礼觉醒', summary: '阵地重排保持在场祝锤剩余寿命与周期余帧不重置' },
  },
  {
    masteryId: '5B',
    classId: 'c5_paladin',
    label: '圣盾裁决',
    slots: {
      P: makeSlotSpec('5b_shield_bash', 'P', '圣盾猛击', 'B', 'phys', 'attack_ias', 11, 0, 0, ['shield_attack', 'melee', 'block_build']),
      Q: makeSlotSpec('5b_verdict_smite', 'Q', '圣盾裁决', 'B', 'phys', 'attack_ias', 13, 0, 14, ['shield_attack', 'melee', 'holy']),
      T: makeSlotSpec('5b_bastion_guard', 'T', '坚壁防护', 'B', 'phys', 'active_cooldown', 10, 125, 10, ['shield_attack', 'defense', 'tactical', 'support']),
      U: makeSlotSpec('5b_holy_thorns', 'U', '荆棘圣印', 'B', 'phys', 'active_cooldown', 12, 100, 8, ['thorns', 'defense', 'holy']),
    },
    branches: [
      { branch: 'L', branchId: '5b_L_vanguard_bash', label: '破阵主动进攻', summary: '不依赖受击，以独立盾牌基础 B 与战中护甲有界附加主动推进' },
      { branch: 'R', branchId: '5b_R_thorn_bastion', label: '棘垒承压反制', summary: '强化真实盾牌格挡反制并保留低频首领主动荆棘出口' },
    ],
    awakening: { awakeningId: '5b_awk_aegis_judgment', label: '圣盾审断觉醒', summary: '真实格挡与主动盾击共享裁决层上限且低频首领可主动引爆荆棘' },
  },
  {
    masteryId: '5C',
    classId: 'c5_paladin',
    label: '圣歌光环',
    slots: {
      P: makeSlotSpec('5c_radiant_strike', 'P', '圣律导引', 'S', 'light', 'cast_fcr', 12, 0, 4, ['spell', 'holy', 'aura', 'light', 'fire', 'syllable_gen']),
      Q: makeSlotSpec('5c_hymn_crescendo', 'Q', '圣歌齐奏', 'S', 'fire', 'cast_fcr', 14, 0, 15, ['spell', 'holy', 'aura', 'fire', 'light', 'aoe']),
      T: makeSlotSpec('5c_cleansing_vow', 'T', '净世誓言', 'S', 'magic', 'active_cooldown', 10, 115, 8, ['spell', 'holy', 'cleanse', 'defense', 'tactical']),
      U: makeSlotSpec('5c_trinity_auras', 'U', '三重圣环', 'S', 'light', 'field_or_hammer_period', 25, 50, 0, ['aura', 'holy', 'reserve', 'support']),
    },
    branches: [
      { branch: 'L', branchId: '5c_L_wrath_chorus', label: '天罚战歌', summary: '将三重圣环标称保留提升至55%并将惩戒环雷火圣光脉冲周期缩短至18帧' },
      { branch: 'R', branchId: '5c_R_sanctuary_choir', label: '圣域礼赞', summary: '额外获得25%保留效率、坚毅环最大抗性与持续减伤并向存活友军共享75%坚毅环收益' },
    ],
    awakening: { awakeningId: '5c_awk_seraphic_symphony', label: '炽天交响觉醒', summary: '惩戒环周期脉冲可触发法术暴击并将四系溢出元素抗性转化为神圣雷火独立增伤' },
  },
]);

export const C5_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '5A',
    classId: 'c5_paladin',
    label: '副专精·神圣祝锤',
    resonanceChoices: [
      { choiceId: '5a_r_hammer', label: '祝锤输出', focusTags: ['hammer_orbit'] },
      { choiceId: '5a_r_sanctum', label: '持续布阵', focusTags: ['holy', 'area'] },
      { choiceId: '5a_r_aura', label: '祝福效率', focusTags: ['aura'] },
    ],
    transmutationChannels: [
      { channelId: '5a_t_aura_magic', label: '光环投资→法术魔法点伤', kind: 'attribute_transmute', inputStat: 'perm_aura_invest', outputStat: 'flat_spell_magic', xMin: 0, xMax: 150, slopePerPoint: 0.06 },
      { channelId: '5a_t_all_to_magic', label: '圣耀洗礼', kind: 'stage3_conversion', fromElements: ['phys', 'fire', 'cold', 'light', 'poison'], toElements: ['magic'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '5a_inh_hammers', label: '有限祝锤', milestones: [1, 5, 10, 15] },
      { choiceId: '5a_inh_blessing', label: '战斗祝福', milestones: [1, 5, 10, 15] },
      { choiceId: '5a_inh_sanctum', label: '圣域守护', milestones: [1, 5, 10, 15] },
    ],
  },
  {
    masteryId: '5B',
    classId: 'c5_paladin',
    label: '副专精·圣盾裁决',
    resonanceChoices: [
      { choiceId: '5b_r_bastion', label: '坚壁护甲', focusTags: ['armor', 'block'] },
      { choiceId: '5b_r_counter', label: '真实反制', focusTags: ['thorns'] },
      { choiceId: '5b_r_aegis', label: '圣盾守护', focusTags: ['defense'] },
    ],
    transmutationChannels: [
      { channelId: '5b_t_armor_thorns', label: '护甲→反伤基数', kind: 'attribute_transmute', inputStat: 'perm_armor', outputStat: 'thorns_base', xMin: 50, xMax: 4200, slopePerPoint: 0.0024 },
      { channelId: '5b_t_armor_shield_atk', label: '护甲→指定盾攻点伤', kind: 'attribute_transmute', inputStat: 'perm_armor', outputStat: 'flat_shield_atk', xMin: 50, xMax: 4200, slopePerPoint: 0.0023 },
      { channelId: '5b_t_all_to_phys', label: '圣裁重击', kind: 'stage3_conversion', fromElements: ['fire', 'cold', 'light', 'poison', 'magic'], toElements: ['phys'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '5b_inh_shield_art', label: '盾牌战技', milestones: [1, 5, 10, 15], replacesSlot: 'T' },
      { choiceId: '5b_inh_bastion', label: '坚壁守护', milestones: [1, 5, 10, 15] },
      { choiceId: '5b_inh_thorns_active', label: '荆棘反制', milestones: [1, 5, 10, 15] },
    ],
  },
  {
    masteryId: '5C',
    classId: 'c5_paladin',
    label: '副专精·圣歌光环',
    resonanceChoices: [
      { choiceId: '5c_r_reserve', label: '保留效率', focusTags: ['aura', 'reserve'] },
      { choiceId: '5c_r_ward', label: '圣环御抗', focusTags: ['aura', 'defense'] },
      { choiceId: '5c_r_pulse', label: '惩戒脉冲', focusTags: ['light', 'fire', 'aura'] },
    ],
    transmutationChannels: [
      { channelId: '5c_t_reserve_dot_mit', label: '保留投资→全域抗异常', kind: 'attribute_transmute', inputStat: 'perm_reserve_invest', outputStat: 'dot_pressure_mitigation', xMin: 0, xMax: 180, slopePerPoint: 0.0075 },
      { channelId: '5c_t_aura_holy_flat', label: '光环投资→圣炎雷点伤', kind: 'attribute_transmute', inputStat: 'perm_aura_invest', outputStat: 'flat_holy_elem', xMin: 0, xMax: 145, slopePerPoint: 0.058 },
      { channelId: '5c_t_all_to_light', label: '圣炎雷洗', kind: 'stage3_conversion', fromElements: ['phys', 'cold', 'poison', 'magic'], toElements: ['light'], maxConversionAt15: 0.6 },
    ],
    inheritanceChoices: [
      { choiceId: '5c_inh_cleansing_aura', label: '净世微环', milestones: [1, 5, 10, 15] },
      { choiceId: '5c_inh_wrath_aura', label: '神圣冲击微环', milestones: [1, 5, 10, 15] },
      { choiceId: '5c_inh_sanctuary_vow', label: '圣域誓言', milestones: [1, 5, 10, 15], replacesSlot: 'T' },
    ],
  },
]);

export const C5_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c5_paladin',
  classId: 'c5_paladin',
  label: '圣辉骑士·本职精研',
  resonanceChoices: [
    { choiceId: 'exp5_r_aura', label: '祝福统合', focusTags: ['aura'] },
    { choiceId: 'exp5_r_aegis', label: '圣盾壁垒', focusTags: ['block'] },
    { choiceId: 'exp5_r_holy', label: '圣光审断', focusTags: ['holy'] },
  ],
  transmutationChannels: [
    { channelId: 'exp5_t_armor_holy', label: '护甲→神圣打击附加', kind: 'attribute_transmute', inputStat: 'perm_armor', outputStat: 'flat_shield_atk', xMin: 50, xMax: 4500, slopePerPoint: 0.0024 },
  ],
  inheritanceChoices: [
    { choiceId: 'exp5_inh_array', label: '久驻锤阵', milestones: [1, 5, 10, 15] },
    { choiceId: 'exp5_inh_verdict', label: '主动裁决', milestones: [1, 5, 10, 15] },
    { choiceId: 'exp5_inh_vow', label: '守护誓约', milestones: [1, 5, 10, 15] },
  ],
  keystoneAdaptations: {
    '5A': { adaptationId: 'exp_5_5A', template: 'Upkeep', summary: '光环保留与祝锤长期阵地的同频圣域脉冲' },
    '5B': { adaptationId: 'exp_5_5B', template: 'DefenseReaction', summary: '真实盾牌格挡与主动裁决双出口联动' },
    '5C': { adaptationId: 'exp_5_5C', template: 'Upkeep', summary: '维持圣环期间按实战护甲为圣歌齐奏追加有界基数并延长净世誓言最大抗性窗口' },
  },
});

export const C5_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(['N-M1', 'N-ACQ-SHIELD-BASE', 'N-ACQ-CASTER-FOCUS']);
