/**
 * PerpetualDusk V4.1 / V4.6 · 21 Compact Three-Piece Sets (21 Sets x 3 Pieces = 63 Set Pieces)
 * 1 set per primary mastery (1A..8C, incl. 2C / 5C / 6C). Every set uses 3 distinct non-weapon-locking hero slots,
 * leaving 7 free hero slots for runewords, crafted gear, uniques, and Monster Infrequents.
 * Set bonuses (2pc / 3pc) apply strictly to active pieces and NEVER enter wear fixed-point X_perm.
 */

import { V46_THREE_PIECE_SETS_3 } from './endgameCatalogV46.js';
import { mkPiece, mkSet3, type ThreePieceSetDefinitionV41 } from './setDefinitionV41.js';
import { setsC5ToC8V41 } from './setsC5ToC8V41.js';
export type { ThreePieceSetPieceDefV41, ThreePieceSetDefinitionV41 } from './setDefinitionV41.js';
export const ALL_18_THREE_PIECE_SETS_V41: readonly ThreePieceSetDefinitionV41[] = Object.freeze([
  // 1. 1A Storm Conduit (helm / gloves / belt)
  mkSet3(
    'v41_set_1A_arcweaver', '雷织天穹三件套', 'c1_elementalist', '1A', 'nightmare', '噩梦/地狱第2-3章风暴圣所首领与全域套装池',
    [
      mkPiece('v41_set_1A_helm', 'v41_set_1A_p1', '雷织灵契冠', 'helm', 'v41_base_25_spirit_crown_exc', ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr'], { spellAddedFlat: [0, 0, 0, 14, 0, 0] as const }),
      mkPiece('v41_set_1A_gloves', 'v41_set_1A_p2', '雷织导流手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_loop_global_fcr', 'v41_aff_core_res_light'], { triggerManaCostReductionPct: 10 }),
      mkPiece('v41_set_1A_belt', 'v41_set_1A_p3', '雷织脉冲带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_core_max_life', 'v41_aff_loop_global_fcr'], { manaRegenPerSec: 2.8 }),
    ],
    '2件：+3.5/s 固定回蓝与 +10% 合并法盾', { manaRegenPerSec: 3.5, manaShieldRatio: 0.10 },
    '3件：+10% 闪电穿透、+22% 闪电增伤、+15% 触发减耗与 +6% 奥能燃点转化', { sourcePenetration: [0, 0, 0, 10, 0, 0] as const, globalIncByElement: [0, 0, 0, 0.22, 0, 0] as const, triggerManaCostReductionPct: 15, manaPoolToSpellFlatPct: 6 },
    '保留主副手自由搭配符语法杖，但三件套本身不提供物理减伤与高护甲',
  ),
  // 2. 1B Bipolar Phase (offHand / bodyArmor / amulet)
  mkSet3(
    'v41_set_1B_twilight_phase', '霜烬调相三件套', 'c1_elementalist', '1B', 'hell', '地狱第4章双极圣坛与全域套装池',
    [
      mkPiece('v41_set_1B_focus', 'v41_set_1B_p1', '霜烬调相法球', 'offHand', 'v41_base_18_focus_eli', ['v41_aff_loop_global_fcr', 'v41_aff_core_mana_regen'], { chillBuildUpPct: 16 }),
      mkPiece('v41_set_1B_armor', 'v41_set_1B_p2', '霜烬星纹圣铠', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_mana_shield', 'v41_aff_core_res_all_elem'], { resistances: [0, 12, 12, 0, 0, 0] as const }),
      mkPiece('v41_set_1B_amulet', 'v41_set_1B_p3', '霜烬均衡圣徽', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_soft_caster_triad', 'v41_aff_pen_fire'], { sourcePenetration: [0, 0, 6, 0, 0, 0] as const }),
    ],
    '2件：火冰最大抗性 +2% 且魔力战术底线 +10%', { maxResBonus: [0, 2, 2, 0, 0, 0] as const, manaTacticalFloorPct: 10 },
    '3件：火冰法术点伤 +24、火冰穿透 +6% 与 +1 主专精技能', { spellAddedFlat: [0, 24, 24, 0, 0, 0] as const, sourcePenetration: [0, 6, 6, 0, 0, 0] as const, allPrimarySkills: 1 },
    '占用副手与胸甲，不能同时穿戴双手长杖或苦修胸甲',
  ),
  // 3. 2A Undead Command (helm / bodyArmor / belt)
  mkSet3(
    'v41_set_2A_dread_legion', '冥军统御三件套', 'c2_necromancer', '2A', 'nightmare', '噩梦/地狱第1-2章古墓王庭与全域套装池',
    [
      mkPiece('v41_set_2A_helm', 'v41_set_2A_p1', '冥军统帅骨冠', 'helm', 'v41_base_25_spirit_crown_exc', ['v41_aff_sum_command_perm', 'v41_aff_soft_caster_triad'], { commandPerm: 14 }),
      mkPiece('v41_set_2A_armor', 'v41_set_2A_p2', '冥军骸骨胸甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem'], { flatArmor: 90 }),
      mkPiece('v41_set_2A_belt', 'v41_set_2A_p3', '冥军魂印重带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_core_max_life', 'v41_aff_core_life_regen'], { manaRegenPerSec: 2.5 }),
    ],
    '2件：+20 永久统御与 +14/s 生命恢复', { commandPerm: 20, lifeRegenPerSec: 14 },
    '3件：+24 永久统御、盟友光环授权与 +6% 物理减伤', { commandPerm: 24, allyAuraAuthorized: true, physDrPct: 0.06 },
    '专注亡灵容量与军团续航，主人自身直伤穿透低于散装暗金',
  ),
  // 4. 2B Bone & Blight (offHand / gloves / amulet)
  mkSet3(
    'v41_set_2B_venom_ossuary', '腐骨凋零三件套', 'c2_necromancer', '2B', 'hell', '地狱第3章腐沼圣殿与全域套装池',
    [
      mkPiece('v41_set_2B_focus', 'v41_set_2B_p1', '腐骨瘟疫秘典', 'offHand', 'v41_base_18_focus_exc', ['v41_aff_loop_global_fcr', 'v41_aff_core_max_mana'], { poisonFasterTickPct: 14 }),
      mkPiece('v41_set_2B_gloves', 'v41_set_2B_p2', '腐骨蚀魂护手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_conv_s2_phys_poison', 'v41_aff_core_res_poison'], { ailmentMagnitudePct: 14 }),
      mkPiece('v41_set_2B_amulet', 'v41_set_2B_p3', '腐骨冥契项链', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_pen_magic_poison', 'v41_aff_soft_caster_triad'], { globalFcrPct: 10 }),
    ],
    '2件：毒与秘法抗性 +24% 且回蓝 +3.2/s', { resistances: [0, 0, 0, 0, 24, 24] as const, manaRegenPerSec: 3.2 },
    '3件：毒素跳伤提速 +22%，毒/魔穿透 +8%、毒/魔增伤 +20%、+18% 双异常催化，催化成功触发剧毒孢爆', {
      poisonFasterTickPct: 22, sourcePenetration: [0, 0, 0, 0, 8, 8] as const, globalIncByElement: [0, 0, 0, 0, 0.20, 0.20] as const, dualAilmentReactionPct: 18,
      grantedTrigger: {
        effectId: 'proc_catalysis_spore_bloom', hook: 'on_ailment_catalysis', allowedBases: ['W', 'S'],
        personalIcdFrames: 30, groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30,
        independentManaCost: 3, baseChance: 0.70, damageScalar: 150, element: 'poison',
      },
    },
    '占用副手，无法搭配高格挡圆盾',
  ),
  // 5. 3A Astral Heat (helm / bodyArmor / belt)
  mkSet3(
    'v41_set_3A_solstice', '曜变司辰三件套', 'c3_astromancer', '3A', 'hell', '地狱第2章观星圣殿与全域套装池',
    [
      mkPiece('v41_set_3A_helm', 'v41_set_3A_p1', '曜变日冕灵冠', 'helm', 'v41_base_25_spirit_crown_eli', ['v41_aff_soft_caster_triad', 'v41_aff_caster_arcane_decay_inc'], { heatGenEfficiencyPct: 14 }),
      mkPiece('v41_set_3A_armor', 'v41_set_3A_p2', '曜变星炉秘铠', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_mana_shield', 'v41_aff_max_fire_res'], { heatDissipationPct: 14 }),
      mkPiece('v41_set_3A_belt', 'v41_set_3A_p3', '曜变黄道织带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_loop_global_fcr', 'v41_aff_core_max_life'], { manaRegenPerSec: 3.0 }),
    ],
    '2件：+18% 主动散热速率与 +3% 火焰最大抗性', { heatDissipationPct: 18, maxResBonus: [0, 3, 0, 0, 0, 0] as const },
    '3件：+22% 热量生成率、+26 秘法法术平伤、+7% 秘法穿透与 +12% 施法速度', { heatGenEfficiencyPct: 22, spellAddedFlat: [0, 0, 0, 0, 0, 26] as const, sourcePenetration: [0, 0, 0, 0, 0, 7] as const, globalFcrPct: 12 },
    '保留主副手自由搭载长杖或法杖+法球，但无闪避与格挡强化',
  ),
  // 6. 3B Gravity Collapse (helm / gloves / amulet)
  mkSet3(
    'v41_set_3B_astrolabe', '星轨阵列三件套', 'c3_astromancer', '3B', 'nightmare', '噩梦/地狱第4章星界回廊与全域套装池',
    [
      mkPiece('v41_set_3B_helm', 'v41_set_3B_p1', '星轨测绘灵冠', 'helm', 'v41_base_25_spirit_crown_exc', ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr'], { heatGenEfficiencyPct: 16 }),
      mkPiece('v41_set_3B_gloves', 'v41_set_3B_p2', '星轨布阵护手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_loop_global_fcr', 'v41_aff_loop_slot_q_focus'], { globalIncByElement: [0, 0, 0, 0, 0, 0.14] as const }),
      mkPiece('v41_set_3B_amulet', 'v41_set_3B_p3', '星轨罗盘项链', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_pen_magic_poison', 'v41_aff_core_mana_regen'], { spellAddedFlat: [0, 0, 0, 0, 0, 18] as const }),
    ],
    '2件：+14% 施法速度与 +12% 合并法盾', { globalFcrPct: 14, manaShieldRatio: 0.12 },
    '3件：秘法法术点伤 +32、秘法增伤 +24% 与 +8% 秘法穿透', { spellAddedFlat: [0, 0, 0, 0, 0, 32] as const, globalIncByElement: [0, 0, 0, 0, 0, 0.24] as const, sourcePenetration: [0, 0, 0, 0, 0, 8] as const },
    '专注奇点热量积聚与秘法坍缩爆发，物理护甲与闪避需由副手或圣物补足',
  ),
  // 7. 4A Crimson Dual/Bleed (helm / gloves / belt)
  mkSet3(
    'v41_set_4A_bloodreaver', '赤潮断脉三件套', 'c4_bloodsworn', '4A', 'nightmare', '噩梦第1-2章鲜血角斗场与全域套装池',
    [
      mkPiece('v41_set_4A_helm', 'v41_set_4A_p1', '赤潮狂战头盔', 'helm', 'v41_base_24_helm_heavy_exc', ['v41_aff_soft_martial_triad', 'v41_aff_core_max_life'], { globalIasPct: 8 }),
      mkPiece('v41_set_4A_gloves', 'v41_set_4A_p2', '赤潮裂脉战手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_loop_parry', 'v41_aff_core_res_fire'], { ailmentMagnitudePct: 14 }),
      mkPiece('v41_set_4A_belt', 'v41_set_4A_p3', '赤潮饮血重带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_core_max_life', 'v41_aff_core_life_regen'], { lifeRegenPerSec: 10 }),
    ],
    '2件：+12% 全局攻速与 +8% 武器招架率', { globalIasPct: 12, weaponParryChance: 0.08 },
    '3件：+22% 流血异常强度、+20% 物理增伤、+7% 物理穿透，招架成功触发裂刃反击', {
      ailmentMagnitudePct: 22, globalIncByElement: [0.20, 0, 0, 0, 0, 0] as const, sourcePenetration: [7, 0, 0, 0, 0, 0] as const,
      grantedTrigger: {
        effectId: 'proc_parry_riposte', hook: 'on_parry', allowedBases: ['W', 'C'],
        personalIcdFrames: 15, groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15,
        independentManaCost: 0, baseChance: 0.60, damageScalar: 90, element: 'phys',
      },
    },
    '完全解放双持武器与胸甲槽，但抗性补足需依赖首饰或圣物',
  ),
  // 8. 4B Martyr Self-Burn (helm / bodyArmor / amulet)
  mkSet3(
    'v41_set_4B_cinder_vow', '烬誓苦修三件套', 'c4_bloodsworn', '4B', 'hell', '地狱第4章灰烬圣所与全域套装池',
    [
      mkPiece('v41_set_4B_helm', 'v41_set_4B_p1', '烬誓荆棘铁盔', 'helm', 'v41_base_24_helm_heavy_eli', ['v41_aff_loop_phys_dr', 'v41_aff_core_max_life'], { resistances: [0, 20, 0, 0, 0, 0] as const }),
      mkPiece('v41_set_4B_armor', 'v41_set_4B_p2', '烬誓烙印胸甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_grant_self_burn', 'v41_aff_max_fire_res'], { selfBurnDrainReductionPct: 16 }),
      mkPiece('v41_set_4B_amulet', 'v41_set_4B_p3', '烬誓圣血护符', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_soft_martial_triad', 'v41_aff_max_fire_res'], { lifeRegenPerSec: 14 }),
    ],
    '2件：火焰最大抗性 +3% 且自燃抽血减免 +18%', { maxResBonus: [0, 3, 0, 0, 0, 0] as const, selfBurnDrainReductionPct: 18 },
    '3件：激活自燃、+24% 火焰增伤与格挡回血 +30', { grantedSelfBurn: true, globalIncByElement: [0, 0.24, 0, 0, 0, 0] as const, onBlockHealFlat: 30 },
    '留出副手盾牌位装符语盾，单次爆发略低于极限破抗散装',
  ),
  // 9. 4C Heavy Slam (helm / bodyArmor / belt)
  mkSet3(
    'v41_set_4C_titanbreaker', '碎岳重装三件套', 'c4_bloodsworn', '4C', 'hell', '地狱第5章群山试炼与全域套装池',
    [
      mkPiece('v41_set_4C_helm', 'v41_set_4C_p1', '碎岳统帅战盔', 'helm', 'v41_base_24_helm_heavy_eli', ['v41_aff_loop_phys_dr', 'v41_aff_soft_martial_triad'], { flatArmor: 110 }),
      mkPiece('v41_set_4C_armor', 'v41_set_4C_p2', '碎岳黑曜圣铠', 'bodyArmor', 'v41_base_26_body_armor_eli', ['v41_aff_loop_phys_dr', 'v41_aff_core_max_life'], { flatArmor: 160 }),
      mkPiece('v41_set_4C_belt', 'v41_set_4C_p3', '碎岳磐石腰带', 'belt', 'v41_base_28_belt_eli', ['v41_aff_loop_phys_dr', 'v41_aff_core_res_fire'], { lifeRegenPerSec: 16 }),
    ],
    '2件：+7% 独立物理减伤与 +180 护甲', { physDrPct: 0.07, flatArmor: 180 },
    '3件：+24% 物理与火焰增伤、+8% 物理穿透与 +1 主专精技能', { globalIncByElement: [0.24, 0.24, 0, 0, 0, 0] as const, sourcePenetration: [8, 0, 0, 0, 0, 0] as const, allPrimarySkills: 1 },
    '全重装高力量需求，机动移速低于轻甲散装',
  ),
  ...setsC5ToC8V41,
  ...V46_THREE_PIECE_SETS_3,
]);
export const ALL_21_THREE_PIECE_SETS_V46 = ALL_18_THREE_PIECE_SETS_V41;
