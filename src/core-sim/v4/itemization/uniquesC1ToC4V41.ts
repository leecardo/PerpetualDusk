/**
 * PerpetualDusk V4.1 · Endgame Mechanism Uniques Shard 1/2 (Classes C1..C4 · 36 Uniques = 9 per Class)
 * Every unique carries an explicit acquisition path, target budget band, tradeoff/cost note,
 * valid ALL_90_ITEM_BASES_V41 baseId, scoped fixedAffixIds, and a loop-altering mechanismPayload.
 */

import type {
  BaseKindV4,
  ClassIdV4,
  DifficultyTierV4,
  EquipmentStatPayloadV41,
} from '../contracts/index.js';

export interface EndgameUniqueDefinitionV41 {
  readonly catalogId: string;
  readonly label: string;
  readonly rarity: 'unique';
  readonly classId: ClassIdV4;
  readonly targetMasteries: readonly string[];
  readonly actionBases: readonly (BaseKindV4 | 'armor')[];
  readonly baseId: string;
  readonly minDifficulty: DifficultyTierV4;
  readonly acquisitionSource: string;
  readonly initialSockets: 0 | 1;
  readonly fixedAffixIds: readonly string[];
  readonly mechanismLabel: string;
  readonly mechanismPayload: EquipmentStatPayloadV41;
  readonly targetGainBandPct: readonly [number, number];
  readonly allowedCostNote: string;
}

export function mkUniqueV41(
  catalogId: string,
  label: string,
  classId: ClassIdV4,
  targetMasteries: readonly string[],
  actionBases: readonly (BaseKindV4 | 'armor')[],
  baseId: string,
  minDifficulty: DifficultyTierV4,
  acquisitionSource: string,
  initialSockets: 0 | 1,
  fixedAffixIds: readonly string[],
  mechanismLabel: string,
  mechanismPayload: EquipmentStatPayloadV41,
  targetGainBandPct: readonly [number, number],
  allowedCostNote: string,
): EndgameUniqueDefinitionV41 {
  return Object.freeze({
    catalogId,
    label,
    rarity: 'unique',
    classId,
    targetMasteries,
    actionBases,
    baseId,
    minDifficulty,
    acquisitionSource,
    initialSockets,
    fixedAffixIds,
    mechanismLabel,
    mechanismPayload: Object.freeze(mechanismPayload),
    targetGainBandPct,
    allowedCostNote,
  });
}

export const V41_UNIQUES_C1_TO_C4_36: readonly EndgameUniqueDefinitionV41[] = Object.freeze([
  // === C1 Elementalist (1A Storm / 1B Bipolar Phase) · 9 Uniques ===
  mkUniqueV41(
    'v41_uniq_storm_prism', '雷穹折光镜', 'c1_elementalist', ['1A', '1B'], ['S'],
    'v41_base_18_focus_norm', 'normal', '普通第3章星陨圣殿首领与全域世界掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_core_mana_regen', 'v41_aff_loop_mana_shield'],
    '合并法盾吸收提升并降低付费触发法耗',
    { manaShieldRatio: 0.12, triggerManaCostReductionPct: 18, spellAddedFlat: [0, 0, 0, 16, 0, 0] as const },
    [12, 22], '占用副手槽位，放弃盾牌格挡率',
  ),
  mkUniqueV41(
    'v41_uniq_c1_arc_conductor', '天雷导流魔杖', 'c1_elementalist', ['1A'], ['S'],
    'v41_base_16_wand_exc', 'nightmare', '噩梦第2章雷鸣裂谷精英与世界掉落', 1,
    ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr', 'v41_aff_pen_light'],
    '闪电法术附加点伤与高频电弧触发减耗',
    { spellAddedFlat: [0, 0, 0, 34, 0, 0] as const, triggerManaCostReductionPct: 22, globalFcrPct: 12 },
    [16, 26], '无生命与护甲加成，需靠法盾承伤',
  ),
  mkUniqueV41(
    'v41_uniq_c1_bipolar_staff', '双极调相星轨杖', 'c1_elementalist', ['1B'], ['S'],
    'v41_base_17_staff_eli', 'hell', '地狱第4章熔炉回廊首领高权与全域掉落', 1,
    ['v41_aff_soft_all_primary', 'v41_aff_pen_fire', 'v41_aff_pen_cold'],
    '火冰双相法术增幅、冻伤累积与双异常催化反应强化',
    { globalIncByElement: [0, 0.28, 0.28, 0, 0, 0] as const, chillBuildUpPct: 25, manaTacticalFloorPct: 10, dualAilmentReactionPct: 22 },
    [20, 30], '双手占位，不可同时携带副手棱镜或圣盾',
  ),
  mkUniqueV41(
    'v41_uniq_c1_griffon_diadem', '风暴鹰眼灵契冠', 'c1_elementalist', ['1A', '1B'], ['S', 'W'],
    'v41_base_25_spirit_crown_eli', 'hell', '地狱第5章世界之石要塞与苦痛秘境掉落', 1,
    ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr', 'v41_aff_pen_light'],
    '本源闪电穿透与全局施法档位冲刺',
    { sourcePenetration: [0, 0, 0, 10, 0, 0] as const, globalFcrPct: 15, globalIncByElement: [0, 0, 0, 0.20, 0, 0] as const },
    [18, 28], '基础护甲偏低且不提供体力与生命词缀',
  ),
  mkUniqueV41(
    'v41_uniq_c1_frostfire_mantle', '霜烬交织秘铠', 'c1_elementalist', ['1B'], ['S', 'armor'],
    'v41_base_26_body_armor_exc', 'nightmare', '噩梦第4章灰烬议会与世界掉落', 1,
    ['v41_aff_loop_mana_shield', 'v41_aff_core_max_life', 'v41_aff_max_fire_res'],
    '火冰抗上限同步抬升，破盾或格挡释放寒霜反震并刷新寒冰护盾',
    {
      maxResBonus: [0, 3, 3, 0, 0, 0] as const,
      grantedTrigger: {
        effectId: 'uniq_c1_shield_frost', hook: 'on_shield_broken', hooks: ['on_shield_broken', 'on_block'],
        allowedBases: ['S', 'W', 'B'], personalIcdFrames: 125, groupIcdId: 'grp_shield_frost', groupIcdFrames: 125,
        independentManaCost: 0, baseChance: 1.0, damageScalar: 120, element: 'cold',
      },
    },
    [14, 24], '需维持护盾破灭循环方可兑现反震伤害',
  ),
  mkUniqueV41(
    'v41_uniq_c1_surge_gloves', '感电脉搏护手', 'c1_elementalist', ['1A'], ['S', 'W'],
    'v41_base_27_gloves_norm', 'normal', '普通第4章秘法工坊首领与世界掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_conv_s2_phys_light', 'v41_aff_core_res_light'],
    '阶段2物理转电与有效命中连锁电弧协同',
    {
      globalIncByElement: [0, 0, 0, 0.16, 0, 0] as const, ailmentMagnitudePct: 15,
      grantedTrigger: {
        effectId: 'proc_arc_bolt', hook: 'on_effective_hit', allowedBases: ['S', 'W'],
        personalIcdFrames: 12, independentManaCost: 3, baseChance: 0.35, damageScalar: 90, element: 'light',
      },
    },
    [10, 18], '普通阶低护甲，终局需靠 W08 升阶补防',
  ),
  mkUniqueV41(
    'v41_uniq_c1_leyline_sash', '魔网涌流织带', 'c1_elementalist', ['1A', '1B'], ['S'],
    'v41_base_28_belt_exc', 'nightmare', '噩梦第3章沉没神庙与全域掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_core_max_life', 'v41_aff_core_res_cold'],
    '抬升魔力战术底线、稳定回蓝并将底线以上魔力转化为奥能燃点伤害',
    { manaRegenPerSec: 4.5, manaTacticalFloorPct: 12, incMaxManaPct: 0.12, manaPoolToSpellFlatPct: 8 },
    [12, 20], '无物理减伤词缀',
  ),
  mkUniqueV41(
    'v41_uniq_c1_tempest_talisman', '极光奇点圣徽', 'c1_elementalist', ['1A', '1B'], ['S'],
    'v41_base_29_amulet_eli', 'hell', '地狱首领议会与苦痛腐化裂隙掉落', 1,
    ['v41_aff_soft_all_primary', 'v41_aff_loop_mana_shield', 'v41_aff_core_res_all_elem'],
    '元素三系本源穿透均衡补正',
    { sourcePenetration: [0, 6, 6, 6, 0, 0] as const, triggerManaCostReductionPct: 15 },
    [18, 26], '占用唯一项链位，放弃高额暴击或统御项链',
  ),
  mkUniqueV41(
    'v41_uniq_c1_singularity_ring', '以太回响指环', 'c1_elementalist', ['1A'], ['S'],
    'v41_base_30_ring_exc', 'nightmare', '噩梦全章稀有精英与世界掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_core_max_mana', 'v41_aff_grant_oncrit_frost'],
    '暴击触发寒霜新星并加速法力周转',
    { manaRegenPerSec: 3.6, globalFcrPct: 8 },
    [11, 19], '触发受 4 点独立蓝耗约束，低回蓝构筑会漏触发',
  ),

  // === C2 Necromancer (2A Undead Command / 2B Bone & Blight) · 9 Uniques ===
  mkUniqueV41(
    'v41_uniq_bone_sovereign', '白骨君王短杖', 'c2_necromancer', ['2A', '2B', '2C'], ['S'],
    'v41_base_16_wand_norm', 'normal', '普通第2章古墓王陵首领与世界掉落', 1,
    ['v41_aff_sum_command_perm', 'v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr'],
    '永久统御提升骸骨编队并附加秘法法术点伤',
    { commandPerm: 20, spellAddedFlat: [0, 0, 0, 0, 0, 18] as const },
    [12, 21], '法杖自身物理白值极低，不适配 W 近战',
  ),
  mkUniqueV41(
    'v41_uniq_c2_plague_fang', '腐疫凋零骨匕', 'c2_necromancer', ['2B'], ['W', 'S'],
    'v41_base_05_dagger_exc', 'nightmare', '噩梦第3章沼泽祭坛首领与世界掉落', 1,
    ['v41_aff_conv_s2_phys_poison', 'v41_aff_pen_magic_poison', 'v41_aff_local_wep_ias'],
    '大幅加快毒素跳伤并强化毒伤，瘟疫催化成功触发剧毒孢爆',
    {
      poisonFasterTickPct: 28, globalIncByElement: [0, 0, 0, 0, 0.26, 0] as const,
      grantedTrigger: {
        effectId: 'proc_catalysis_spore_bloom', hook: 'on_ailment_catalysis', allowedBases: ['W', 'S'],
        personalIcdFrames: 30, groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30,
        independentManaCost: 3, baseChance: 0.70, damageScalar: 135, element: 'poison',
      },
    },
    [16, 26], '匕首最高仅 2 孔，孔位扩展性低于 3 孔剑杖',
  ),
  mkUniqueV41(
    'v41_uniq_c2_ossuary_codex', '万骸圣骨秘典', 'c2_necromancer', ['2A', '2B', '2C'], ['S'],
    'v41_base_18_focus_exc', 'nightmare', '噩梦第1章修道院地下墓穴首领掉落', 1,
    ['v41_aff_sum_command_perm', 'v41_aff_core_max_mana', 'v41_aff_core_res_poison'],
    '统御与毒魔双穿透协同',
    { commandPerm: 24, sourcePenetration: [0, 0, 0, 0, 7, 7] as const },
    [15, 24], '放弃盾牌格挡，需靠骸骨前排吸收仇恨',
  ),
  mkUniqueV41(
    'v41_uniq_c2_grave_aegis', '冥河守墓圆盾', 'c2_necromancer', ['2A'], ['B', 'S'],
    'v41_base_20_shield_round_eli', 'hell', '地狱第2章亡者深渊首领与世界掉落', 1,
    ['v41_aff_sum_command_perm', 'v41_aff_local_shield_block', 'v41_aff_core_res_all_elem'],
    '格挡恢复主人生命并稳固亡灵军团统御',
    { onBlockHealFlat: 42, commandPerm: 28 },
    [17, 26], '力量门槛较高，纯智法系需靠词缀或宝石补力',
  ),
  mkUniqueV41(
    'v41_uniq_c2_lich_crown', '巫妖永寂灵冠', 'c2_necromancer', ['2A', '2B', '2C'], ['S'],
    'v41_base_25_spirit_crown_eli', 'hell', '地狱第4章魂火圣所首领与苦痛掉落', 1,
    ['v41_aff_soft_all_primary', 'v41_aff_sum_command_perm', 'v41_aff_core_mana_regen'],
    '秘法与毒素全局增伤并附加魔力上限',
    { globalIncByElement: [0, 0, 0, 0, 0.22, 0.22] as const, incMaxManaPct: 0.14 },
    [19, 28], '无物理减伤与闪避加成',
  ),
  mkUniqueV41(
    'v41_uniq_c2_shroud_of_ash', '裹尸布冥铠', 'c2_necromancer', ['2A', '2B', '2C'], ['armor'],
    'v41_base_26_body_armor_exc', 'nightmare', '噩梦第5章冰封荒原首领与世界掉落', 1,
    ['v41_aff_loop_phys_dr', 'v41_aff_core_max_life', 'v41_aff_core_res_magic'],
    '提升毒抗与魔抗上限，英雄直击击败敌人触发噬魂盛宴震波与双回',
    {
      maxResBonus: [0, 0, 0, 0, 4, 4] as const, lifeRegenPerSec: 18,
      grantedTrigger: {
        effectId: 'proc_kill_soul_feast', hook: 'on_kill', allowedBases: ['W', 'S', 'B', 'K', 'C'],
        personalIcdFrames: 25, groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25,
        independentManaCost: 0, baseChance: 0.50, damageScalar: 120, element: 'magic',
      },
    },
    [14, 22], '无施法速度加成，偏重生存稳定度',
  ),
  mkUniqueV41(
    'v41_uniq_c2_blight_grasps', '枯萎触须护手', 'c2_necromancer', ['2B', '2C'], ['S', 'W'],
    'v41_base_27_gloves_exc', 'nightmare', '噩梦第3章腐化丛林精英掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_conv_s2_phys_poison', 'v41_aff_core_max_life'],
    '加速毒蚀结算、提升持续异常强度并激活双异常催化反应',
    { poisonFasterTickPct: 18, ailmentMagnitudePct: 18, dualAilmentReactionPct: 24 },
    [14, 22], '仅对毒素与异常构筑产生完整收益',
  ),
  mkUniqueV41(
    'v41_uniq_c2_soulchain_belt', '缚魂锁链腰带', 'c2_necromancer', ['2A'], ['S'],
    'v41_base_28_belt_norm', 'normal', '普通第1章墓园督军与全域掉落', 1,
    ['v41_aff_core_max_life', 'v41_aff_core_life_regen', 'v41_aff_core_res_poison'],
    '开荒期额外提供永久统御点支持早期满编',
    { commandPerm: 16, manaRegenPerSec: 2.2 },
    [10, 18], '普通底材护甲低，后期需升级或替换',
  ),
  mkUniqueV41(
    'v41_uniq_c2_pallid_signet', '苍白契约圣戒', 'c2_necromancer', ['2A', '2B', '2C'], ['S'],
    'v41_base_30_ring_eli', 'hell', '地狱与苦痛全域首领掉落', 1,
    ['v41_aff_sum_command_perm', 'v41_aff_soft_inheritance', 'v41_aff_core_res_all_elem'],
    '永久统御与秘法法术平伤并存',
    { commandPerm: 22, spellAddedFlat: [0, 0, 0, 0, 14, 14] as const },
    [16, 24], '单孔上限 1，不能承载多符文联动',
  ),

  // === C3 Astromancer (3A Astral Heat / 3B Celestial Array) · 9 Uniques ===
  mkUniqueV41(
    'v41_uniq_c3_solar_orrery', '日冕天体仪', 'c3_astromancer', ['3A'], ['S'],
    'v41_base_18_focus_exc', 'nightmare', '噩梦第2章观星台首领与世界掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_pen_magic_poison', 'v41_aff_core_mana_regen'],
    '同步提升星能热量生成与主动散热并附加秘法法术点伤',
    { heatGenEfficiencyPct: 24, heatDissipationPct: 20, spellAddedFlat: [0, 0, 0, 0, 0, 24] as const },
    [15, 25], '占用副手槽，需配合单手法杖使用',
  ),
  mkUniqueV41(
    'v41_uniq_c3_zenith_pillar', '天顶星轨长杖', 'c3_astromancer', ['3A', '3B'], ['S'],
    'v41_base_17_staff_eli', 'hell', '地狱第4章星界断层首领与苦痛掉落', 1,
    ['v41_aff_soft_all_primary', 'v41_aff_loop_global_fcr', 'v41_aff_pen_magic_poison'],
    '大幅强化星轨天体领域与秘法点伤并加快散热',
    { fieldAndConstructInc: 0.34, heatDissipationPct: 26, spellAddedFlat: [0, 0, 0, 0, 0, 28] as const },
    [20, 30], '双手长杖锁死副手位',
  ),
  mkUniqueV41(
    'v41_uniq_c3_pulsar_wand', '脉冲星辉短杖', 'c3_astromancer', ['3B'], ['S'],
    'v41_base_16_wand_norm', 'normal', '普通第3章星陨遗迹首领与世界掉落', 1,
    ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr', 'v41_aff_core_max_mana'],
    '引力积热提速并附加秘法法术点伤与秘法增伤',
    { heatGenEfficiencyPct: 18, globalIncByElement: [0, 0, 0, 0, 0, 0.16] as const, spellAddedFlat: [0, 0, 0, 0, 0, 16] as const },
    [11, 19], '普通阶低需求入门暗金，终局面板上限受限',
  ),
  mkUniqueV41(
    'v41_uniq_c3_corona_astrolabe', '司辰日珥灵冠', 'c3_astromancer', ['3A'], ['S'],
    'v41_base_25_spirit_crown_exc', 'nightmare', '噩梦第4章熔火圣坛首领掉落', 1,
    ['v41_aff_soft_caster_triad', 'v41_aff_caster_arcane_decay_inc', 'v41_aff_core_max_life'],
    '强化星轨秘法增伤与穿透并加速过热泄放',
    { globalIncByElement: [0, 0, 0, 0, 0, 0.22] as const, sourcePenetration: [0, 0, 0, 0, 0, 7] as const, heatDissipationPct: 18 },
    [15, 24], '不加闪避或物理减伤',
  ),
  mkUniqueV41(
    'v41_uniq_c3_event_horizon_plate', '视界坍缩圣铠', 'c3_astromancer', ['3A', '3B'], ['armor'],
    'v41_base_26_body_armor_eli', 'hell', '地狱第5章天穹裂口与苦痛秘境掉落', 1,
    ['v41_aff_loop_mana_shield', 'v41_aff_loop_phys_dr', 'v41_aff_core_res_all_elem'],
    '合并法盾与秘法最大抗性上限协同',
    { manaShieldRatio: 0.14, maxResBonus: [0, 0, 0, 0, 0, 4] as const },
    [18, 27], '高力量门槛需合理规划配点或减需求词缀',
  ),
  mkUniqueV41(
    'v41_uniq_c3_constellation_gloves', '星图测绘护手', 'c3_astromancer', ['3B'], ['S'],
    'v41_base_27_gloves_eli', 'hell', '地狱第3章秘法高塔精英与世界掉落', 1,
    ['v41_aff_loop_slot_q_focus', 'v41_aff_core_max_life', 'v41_aff_loop_global_fcr'],
    '强化奇点坍缩秘法增伤并提升热量积聚与合并法盾',
    { heatGenEfficiencyPct: 16, globalIncByElement: [0, 0, 0, 0, 0, 0.22] as const, manaShieldRatio: 0.10 },
    [17, 26], '专注星界奇点坍缩与合并法盾，无闪避或攻速加成',
  ),
  mkUniqueV41(
    'v41_uniq_c3_eclipse_girdle', '蚀日星环腰带', 'c3_astromancer', ['3A'], ['S'],
    'v41_base_28_belt_exc', 'nightmare', '噩梦全章首领与世界掉落', 1,
    ['v41_aff_max_fire_res', 'v41_aff_core_max_life', 'v41_aff_loop_global_fcr'],
    '热量积聚效率提升并降低触发技能蓝耗',
    { heatGenEfficiencyPct: 18, triggerManaCostReductionPct: 14 },
    [13, 21], '仅对星界热量与触发流派提供核心循环收益',
  ),
  mkUniqueV41(
    'v41_uniq_c3_astral_pendulum', '天球摆锤护符', 'c3_astromancer', ['3A', '3B'], ['S'],
    'v41_base_29_amulet_exc', 'nightmare', '噩梦第5章观星者议会掉落', 1,
    ['v41_aff_soft_caster_triad', 'v41_aff_loop_slot_q_focus', 'v41_aff_core_mana_regen'],
    '主槽 Q 兑现技能强化并提升星界秘法穿透与散热',
    { sourcePenetration: [0, 0, 0, 0, 0, 9] as const, heatDissipationPct: 15 },
    [15, 24], '无生命与护甲加成',
  ),
  mkUniqueV41(
    'v41_uniq_c3_nebula_band', '星云坍缩指环', 'c3_astromancer', ['3A', '3B'], ['S'],
    'v41_base_30_ring_eli', 'hell', '地狱与苦痛全域掉落', 1,
    ['v41_aff_loop_global_fcr', 'v41_aff_core_all_attributes', 'v41_aff_grant_onhit_arc'],
    '星域弹道提速并增幅星轨领域输出与奇点秘法穿透',
    { projectileSpeedPct: 18, fieldAndConstructInc: 0.16, sourcePenetration: [0, 0, 0, 0, 0, 6] as const },
    [15, 23], '单孔饰品，触发电弧有独立 3 点蓝耗',
  ),

  // === C4 Bloodsworn (4A Crimson Dual/Bleed / 4B Martyr Self-Burn / 4C Heavy Slam) · 9 Uniques ===
  mkUniqueV41(
    'v41_uniq_ashen_penance', '灰烬圣徒苦修甲', 'c4_bloodsworn', ['4B', '5B', '1B'], ['armor', 'B'],
    'v41_base_26_body_armor_exc', 'nightmare', '噩梦第4章苦修圣堂首领与世界掉落', 1,
    ['v41_aff_grant_self_burn', 'v41_aff_max_fire_res', 'v41_aff_core_max_life'],
    '激活双阈值迟滞自燃光环并减免自燃抽血速率，按火抗上限增幅火伤',
    { grantedSelfBurn: true, selfBurnDrainReductionPct: 24, maxResBonus: [0, 3, 0, 0, 0, 0] as const, globalIncByElement: [0, 0.24, 0, 0, 0, 0] as const },
    [18, 28], '自燃持续消耗生命（<=20% 暂停、>=35% 恢复）',
  ),
  mkUniqueV41(
    'v41_uniq_c4_bloodletter_axe', '嗜血断脉战斧', 'c4_bloodsworn', ['4A'], ['W'],
    'v41_base_02_waraxe_exc', 'nightmare', '噩梦第1章鲜血高塔首领与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_local_wep_flat_phys'],
    '本手高攻速斩击并大幅强化流血异常强度',
    { ailmentMagnitudePct: 26, lifeRegenPerSec: 14, localCritChance: 0.02 },
    [16, 25], '单手武器局部增益仅作用于本手挥击',
  ),
  mkUniqueV41(
    'v41_uniq_c4_earthshaker_maul', '裂岳泰坦重槌', 'c4_bloodsworn', ['4C'], ['W'],
    'v41_base_07_maul_eli', 'hell', '地狱第5章远古祭坛与苦痛掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_phys', 'v41_aff_conv_s2_phys_fire'],
    '重锤蓄势猛击附带高额本源物理与火焰穿透',
    { sourcePenetration: [12, 10, 0, 0, 0, 0] as const, physDrPct: 0.08 },
    [22, 32], '15F 慢基帧双手锤，锁定副手且要求高力量（138+）',
  ),
  mkUniqueV41(
    'v41_uniq_c4_ragnarok_blade', '血誓诸神巨剑', 'c4_bloodsworn', ['4A', '4C'], ['W'],
    'v41_base_06_greatsword_eli', 'hell', '地狱第4章深渊竞技场首领掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_crit', 'v41_aff_loop_parry'],
    '双手剑招架成功触发裂刃反击流血并抬升全局物理增伤',
    {
      weaponParryChance: 0.12, globalIncByElement: [0.26, 0, 0, 0, 0, 0] as const,
      grantedTrigger: {
        effectId: 'proc_parry_riposte', hook: 'on_parry', allowedBases: ['W', 'C'],
        personalIcdFrames: 15, groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15,
        independentManaCost: 0, baseChance: 0.60, damageScalar: 130, element: 'phys',
      },
    },
    [20, 30], '双手占地禁带副手盾牌',
  ),
  mkUniqueV41(
    'v41_uniq_c4_martyr_bastion', '血荆棘苦修盾', 'c4_bloodsworn', ['4B'], ['B'],
    'v41_base_20_shield_round_exc', 'nightmare', '噩梦第3章血池祭司与世界掉落', 1,
    ['v41_aff_local_shield_ed', 'v41_aff_local_shield_block', 'v41_aff_grant_self_burn'],
    '盾击附加火焰局部点伤并在格挡时瞬回生命',
    { localFlat: [0, 38, 0, 0, 0, 0] as const, onBlockHealFlat: 36, selfBurnDrainReductionPct: 15 },
    [15, 24], '局部火伤严格限制在副手 B 盾击载体',
  ),
  mkUniqueV41(
    'v41_uniq_c4_ironjaw_helm', '狂战铁颚战盔', 'c4_bloodsworn', ['4A', '4C'], ['W', 'armor'],
    'v41_base_24_helm_heavy_exc', 'nightmare', '噩梦第2章沙暴督军与世界掉落', 1,
    ['v41_aff_soft_martial_triad', 'v41_aff_loop_phys_dr', 'v41_aff_core_max_life'],
    '提升全局攻速与物理伤害增幅',
    { globalIasPct: 12, globalIncByElement: [0.18, 0, 0, 0, 0, 0] as const },
    [14, 23], '不提供元素抗性与法力词缀',
  ),
  mkUniqueV41(
    'v41_uniq_c4_crimson_gauntlets', '沸血断筋战手', 'c4_bloodsworn', ['4A', '4B'], ['W', 'B'],
    'v41_base_27_gloves_norm', 'normal', '普通第2章角斗场首领与世界掉落', 1,
    ['v41_aff_soft_martial_triad', 'v41_aff_conv_s2_phys_fire', 'v41_aff_core_max_life'],
    '提供攻速、流血幅度与异常催化孢爆反应，延长在途主异常',
    {
      globalIasPct: 10, ailmentMagnitudePct: 16, dualAilmentReactionPct: 20,
      grantedTrigger: {
        effectId: 'proc_catalysis_spore_bloom', hook: 'on_ailment_catalysis', allowedBases: ['W', 'S', 'C'],
        personalIcdFrames: 30, groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30,
        independentManaCost: 3, baseChance: 0.70, damageScalar: 95, element: 'poison',
      },
    },
    [10, 18], '普通阶低护甲手套',
  ),
  mkUniqueV41(
    'v41_uniq_c4_undying_girdle', '不灭血誓重带', 'c4_bloodsworn', ['4B', '4C'], ['armor'],
    'v41_base_28_belt_eli', 'hell', '地狱全章首领与苦痛秘境掉落', 1,
    ['v41_aff_loop_phys_dr', 'v41_aff_max_fire_res', 'v41_aff_core_life_regen'],
    '高额秒回与自燃扣血缓释支撑高压攻坚',
    { lifeRegenPerSec: 26, selfBurnDrainReductionPct: 18, physDrPct: 0.05 },
    [16, 25], '纯防御续航取向，零直接伤害词缀',
  ),
  mkUniqueV41(
    'v41_uniq_c4_goreheart_collar', '赤心战吼圣徽', 'c4_bloodsworn', ['4A', '4B', '4C'], ['W', 'B'],
    'v41_base_29_amulet_eli', 'hell', '地狱第5章血誓先祖试炼掉落', 1,
    ['v41_aff_soft_martial_triad', 'v41_aff_core_all_attributes', 'v41_aff_core_res_all_elem'],
    '物理与火焰本源穿透同步提升',
    { sourcePenetration: [8, 8, 0, 0, 0, 0] as const, globalIasPct: 10 },
    [18, 26], '占用唯一项链槽位',
  ),
]);
