/**
 * PerpetualDusk V4 · Class 7 (逐风游侠) Primary, Secondary & Expertise Registry Shard
 */

import type {
  ClassDefinitionV4,
  ClassExpertiseDefinitionV4,
  MasteryDefinitionV4,
  SecondaryMasteryDefinitionV4,
} from '../../contracts/index.js';
import { makeSlotSpec } from '../descriptorBuilders.js';

export const C7_CLASS_DEF: ClassDefinitionV4 = Object.freeze({
  classId: 'c7_ranger',
  classIndex: 7,
  label: '逐风游侠',
  masteryIds: ["7A","7B"],
});

export const C7_PRIMARY_MASTERIES: readonly MasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '7A',
    classId: 'c7_ranger',
    label: '穿云箭术',
    slots: {
      P: makeSlotSpec('7a_piercing_shot', 'P', '穿云箭', 'W', 'phys', 'attack_ias', 11, 0, 0, ["attack","ranged","projectile","aim_gen"]),
      Q: makeSlotSpec('7a_skyfeather_volley', 'Q', '天羽齐射', 'W', 'phys', 'attack_ias', 13, 0, 15, ["attack","ranged","projectile","aim_spend"]),
      T: makeSlotSpec('7a_prey_mark', 'T', '猎物印记', 'W', 'phys', 'active_cooldown', 10, 100, 8, ["ranged","mark","tactical"]),
      U: makeSlotSpec('7a_windstring', 'U', '风弦专注', 'W', 'phys', 'active_cooldown', 10, 110, 8, ["ranged","buff"]),
    },
    branches: [
      { branch: 'L', branchId: '7a_L_volley_spread', label: '散羽覆盖频率', summary: '强化同批齐射与连续扫射覆盖，共享根碰撞预算' },
      { branch: 'R', branchId: '7a_R_hawkeye_snipe', label: '鹰眼精准质量', summary: '消费满层瞄准强化重弓蓄力或重弩装填的单目标贯穿直击' },
    ],
    awakening: { awakeningId: '7a_awk_gale_deadeye', label: '朔风神射觉醒', summary: '移动换敌不清空瞄准层且对单一标记猎物共享有界收束额外命中' },
  },
  {
    masteryId: '7B',
    classId: 'c7_ranger',
    label: '裂变投掷',
    slots: {
      P: makeSlotSpec('7b_rapid_throw', 'P', '疾掷建势', 'W', 'phys', 'attack_ias', 10, 0, 0, ["attack","ranged","throwing","projectile","momentum_gen"]),
      Q: makeSlotSpec('7b_fission_hurl', 'Q', '裂变回旋', 'W', 'phys', 'attack_ias', 12, 0, 14, ["attack","ranged","throwing","projectile","momentum_spend"]),
      T: makeSlotSpec('7b_tether_guide', 'T', '引索调度', 'W', 'phys', 'active_cooldown', 10, 100, 8, ["throwing","trajectory","tactical","support"]),
      U: makeSlotSpec('7b_ballistic_mastery', 'U', '弹道精通', 'W', 'phys', 'active_cooldown', 10, 110, 8, ["throwing","projectile","buff"]),
    },
    branches: [
      { branch: 'L', branchId: '7b_L_arc_fission', label: '游电多连少分', summary: '强化投枪/飞刀/飞斧在敌群间的连锁与分裂覆盖' },
      { branch: 'R', branchId: '7b_R_returning_edge', label: '回锋禁连收束', summary: '禁用连锁换取去程建态、回程命中兑现与接斧自动回收增益' },
    ],
    awakening: { awakeningId: '7b_awk_ricochet_sovereign', label: '回锋裂变觉醒', summary: '回锋单敌保底积势与集中/回程共享2次额外命中额度精确协同' },
  }
]);

export const C7_SECONDARY_MASTERIES: readonly SecondaryMasteryDefinitionV4[] = Object.freeze([
  {
    masteryId: '7A',
    classId: 'c7_ranger',
    label: '副专精·穿云箭术',
    resonanceChoices: [{"choiceId":"7a_r_precision","label":"精准打击","focusTags":["ranged","crit"]},{"choiceId":"7a_r_cover","label":"远程覆盖","focusTags":["projectile"]},{"choiceId":"7a_r_mobility","label":"追猎机动","focusTags":["movement"]}],
    transmutationChannels: [{"channelId":"7a_t_pierce_chain","label":"穿刺→有限连锁加成","kind":"attribute_transmute","inputStat":"perm_pierce_count","outputStat":"limited_chain_bonus","xMin":0,"xMax":6,"slopePerPoint":0.08},{"channelId":"7a_t_dex_precision","label":"敏捷→精准攻击质量","kind":"attribute_transmute","inputStat":"perm_dex","outputStat":"precision_atk_quality","xMin":10,"xMax":520,"slopePerPoint":0.02},{"channelId":"7a_t_all_to_cold","label":"凛风霜矢","kind":"stage3_conversion","fromElements":["phys","fire","light","poison","magic"],"toElements":["cold"],"maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"7a_inh_prey_mark","label":"猎物印记","milestones":[1,5,10,15]},{"choiceId":"7a_inh_aim_art","label":"瞄准战法","milestones":[1,5,10,15],"grantsSecondResource":"ranger_aim"},{"choiceId":"7a_inh_skirmish_step","label":"游击步法","milestones":[1,5,10,15],"replacesSlot":"T"}],
  },
  {
    masteryId: '7B',
    classId: 'c7_ranger',
    label: '副专精·裂变投掷',
    resonanceChoices: [{"choiceId":"7b_r_pierce","label":"贯穿路径","focusTags":["pierce"]},{"choiceId":"7b_r_split","label":"派生覆盖","focusTags":["split","chain"]},{"choiceId":"7b_r_return","label":"折返回程","focusTags":["return_proj"]}],
    transmutationChannels: [{"channelId":"7b_t_pierce_split","label":"穿刺→分裂子弹质量","kind":"attribute_transmute","inputStat":"perm_pierce_count","outputStat":"split_child_quality","xMin":0,"xMax":6,"slopePerPoint":1.7},{"channelId":"7b_t_all_to_phys","label":"破甲猎矢","kind":"stage3_conversion","fromElements":["fire","cold","light","poison","magic"],"toElements":["phys"],"maxConversionAt15":0.6}],
    inheritanceChoices: [{"choiceId":"7b_inh_ballistic_mod","label":"弹道改造","milestones":[1,5,10,15]},{"choiceId":"7b_inh_return_art","label":"折返技艺","milestones":[1,5,10,15]},{"choiceId":"7b_inh_throw_skill","label":"有限投掷战技","milestones":[1,5,10,15],"replacesSlot":"T"}],
  }
]);

export const C7_CLASS_EXPERTISE: ClassExpertiseDefinitionV4 = Object.freeze<ClassExpertiseDefinitionV4>({
  expertiseId: 'exp_c7_ranger',
  classId: 'c7_ranger',
  label: '逐风游侠·本职精研',
  resonanceChoices: [{"choiceId":"exp7_r_aim","label":"神射精准","focusTags":["ranged"]},{"choiceId":"exp7_r_path","label":"弹道派生","focusTags":["projectile"]},{"choiceId":"exp7_r_hunt","label":"追猎专精","focusTags":["mark"]}],
  transmutationChannels: [{"channelId":"exp7_t_dex_ranged","label":"敏捷→远程与弹道质量","kind":"attribute_transmute","inputStat":"perm_dex","outputStat":"precision_atk_quality","xMin":10,"xMax":550,"slopePerPoint":0.0205}],
  inheritanceChoices: [{"choiceId":"exp7_inh_snipe","label":"聚瞄窗口","milestones":[1,5,10,15]},{"choiceId":"exp7_inh_return","label":"回锋掌控","milestones":[1,5,10,15]},{"choiceId":"exp7_inh_mark","label":"猎印锁定","milestones":[1,5,10,15]}],
  keystoneAdaptations: {"7A":{"adaptationId":"exp_7_7A","template":"Count","summary":"猎物印记与瞄准射击窗口的集中收束"},"7B":{"adaptationId":"exp_7_7B","template":"Cooldown","summary":"去程建态、回程兑现与接斧回收的三段路径节律"}},
});

export const C7_DEFAULT_ENTRY_NODES: readonly string[] = Object.freeze(["N-M1","N-ACQ-BOW-DUALXBOW","N-ACQ-THROWING-SET"]);
