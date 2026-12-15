/**
 * PerpetualDusk V4.1 · 18 Compact Three-Piece Sets (18 Sets x 3 Pieces = 54 Set Pieces)
 * 1 set per primary mastery (1A..8C). Every set uses exactly 3 distinct non-weapon-locking hero slots,
 * leaving 7 free hero slots for runewords, crafted gear, uniques, and Monster Infrequents.
 * Set bonuses (2pc / 3pc) apply strictly to active pieces and NEVER enter wear fixed-point X_perm.
 */

import type {
  ClassIdV4,
  DifficultyTierV4,
  EquipmentStatPayloadV41,
  HeroEquipSlotV41,
} from '../contracts/index.js';

export interface ThreePieceSetPieceDefV41 {
  readonly catalogId: string;
  readonly setPieceId: string;
  readonly label: string;
  readonly slot: HeroEquipSlotV41;
  readonly baseId: string;
  readonly initialSockets: 0 | 1;
  readonly fixedAffixIds: readonly string[];
  readonly pieceMechanismPayload: EquipmentStatPayloadV41;
}

export interface ThreePieceSetDefinitionV41 {
  readonly setId: string;
  readonly setLabel: string;
  readonly classId: ClassIdV4;
  readonly primaryMasteryId: string;
  readonly minDifficulty: DifficultyTierV4;
  readonly acquisitionSource: string;
  readonly pieces: readonly [ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41];
  readonly twoPieceBonusLabel: string;
  readonly twoPieceBonus: EquipmentStatPayloadV41;
  readonly threePieceBonusLabel: string;
  readonly threePieceBonus: EquipmentStatPayloadV41;
  readonly targetGainBandPct: readonly [number, number];
  readonly tradeoffNote: string;
}

function mkPiece(
  catalogId: string,
  setPieceId: string,
  label: string,
  slot: HeroEquipSlotV41,
  baseId: string,
  fixedAffixIds: readonly string[],
  pieceMechanismPayload: EquipmentStatPayloadV41,
): ThreePieceSetPieceDefV41 {
  return Object.freeze({
    catalogId,
    setPieceId,
    label,
    slot,
    baseId,
    initialSockets: 1,
    fixedAffixIds,
    pieceMechanismPayload: Object.freeze(pieceMechanismPayload),
  });
}

function mkSet3(
  setId: string,
  setLabel: string,
  classId: ClassIdV4,
  primaryMasteryId: string,
  minDifficulty: DifficultyTierV4,
  acquisitionSource: string,
  pieces: readonly [ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41, ThreePieceSetPieceDefV41],
  twoPieceBonusLabel: string,
  twoPieceBonus: EquipmentStatPayloadV41,
  threePieceBonusLabel: string,
  threePieceBonus: EquipmentStatPayloadV41,
  tradeoffNote: string,
): ThreePieceSetDefinitionV41 {
  return Object.freeze({
    setId,
    setLabel,
    classId,
    primaryMasteryId,
    minDifficulty,
    acquisitionSource,
    pieces,
    twoPieceBonusLabel,
    twoPieceBonus: Object.freeze(twoPieceBonus),
    threePieceBonusLabel,
    threePieceBonus: Object.freeze(threePieceBonus),
    targetGainBandPct: [18, 28] as const,
    tradeoffNote,
  });
}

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
    '3件：+10% 闪电穿透、+22% 闪电增伤与 +15% 触发减耗', { sourcePenetration: [0, 0, 0, 10, 0, 0] as const, globalIncByElement: [0, 0, 0, 0.22, 0, 0] as const, triggerManaCostReductionPct: 15 },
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
    '3件：毒素跳伤提速 +22%，毒/魔穿透 +8% 且毒/魔增伤 +20%', { poisonFasterTickPct: 22, sourcePenetration: [0, 0, 0, 0, 8, 8] as const, globalIncByElement: [0, 0, 0, 0, 0.20, 0.20] as const },
    '占用副手，无法搭配高格挡圆盾',
  ),
  // 5. 3A Astral Heat (helm / bodyArmor / belt)
  mkSet3(
    'v41_set_3A_solstice', '曜变司辰三件套', 'c3_astromancer', '3A', 'hell', '地狱第2章观星圣殿与全域套装池',
    [
      mkPiece('v41_set_3A_helm', 'v41_set_3A_p1', '曜变日冕灵冠', 'helm', 'v41_base_25_spirit_crown_eli', ['v41_aff_soft_caster_triad', 'v41_aff_pen_fire'], { heatGenEfficiencyPct: 14 }),
      mkPiece('v41_set_3A_armor', 'v41_set_3A_p2', '曜变星炉秘铠', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_mana_shield', 'v41_aff_max_fire_res'], { heatDissipationPct: 14 }),
      mkPiece('v41_set_3A_belt', 'v41_set_3A_p3', '曜变黄道织带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_loop_global_fcr', 'v41_aff_core_max_life'], { manaRegenPerSec: 3.0 }),
    ],
    '2件：+18% 主动散热速率与 +3% 火焰最大抗性', { heatDissipationPct: 18, maxResBonus: [0, 3, 0, 0, 0, 0] as const },
    '3件：+22% 热量生成率、+22 火/秘法法术平伤与 +12% 施法速度', { heatGenEfficiencyPct: 22, spellAddedFlat: [0, 22, 0, 0, 0, 22] as const, globalFcrPct: 12 },
    '保留主副手自由搭载长杖或法杖+法球，但无闪避与格挡强化',
  ),
  // 6. 3B Celestial Array (helm / gloves / amulet)
  mkSet3(
    'v41_set_3B_astrolabe', '星轨阵列三件套', 'c3_astromancer', '3B', 'nightmare', '噩梦/地狱第4章星界回廊与全域套装池',
    [
      mkPiece('v41_set_3B_helm', 'v41_set_3B_p1', '星轨测绘灵冠', 'helm', 'v41_base_25_spirit_crown_exc', ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr'], { fieldAndConstructInc: 0.12 }),
      mkPiece('v41_set_3B_gloves', 'v41_set_3B_p2', '星轨布阵护手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_con_deploy_speed', 'v41_aff_con_cap_bonus'], { deploySpeedPct: 12 }),
      mkPiece('v41_set_3B_amulet', 'v41_set_3B_p3', '星轨罗盘项链', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_pen_magic_poison', 'v41_aff_core_mana_regen'], { fieldAndConstructInc: 0.12 }),
    ],
    '2件：+20% 部署速度与 +10% 合并法盾', { deploySpeedPct: 20, manaShieldRatio: 0.10 },
    '3件：机关阵列容量 +1、领域机关总伤 +24% 与 +7% 秘法穿透', { constructCapBonus: 1, fieldAndConstructInc: 0.24, sourcePenetration: [0, 0, 0, 0, 0, 7] as const },
    '专注持续星轨阵列，单发直击爆发低于散装高穿法爷',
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
    '3件：+22% 流血异常强度、+20% 物理增伤与 +7% 物理穿透', { ailmentMagnitudePct: 22, globalIncByElement: [0.20, 0, 0, 0, 0, 0] as const, sourcePenetration: [7, 0, 0, 0, 0, 0] as const },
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
  // 10. 5A Radiant Aura (helm / bodyArmor / amulet)
  mkSet3(
    'v41_set_5A_dawn_chorus', '晨曦圣咏三件套', 'c5_paladin', '5A', 'nightmare', '噩梦/地狱第4章光明圣殿与全域套装池',
    [
      mkPiece('v41_set_5A_helm', 'v41_set_5A_p1', '晨曦圣咏战盔', 'helm', 'v41_base_24_helm_heavy_exc', ['v41_aff_loop_resv_eff', 'v41_aff_soft_martial_triad'], { manaReservationEfficiency: 0.06 }),
      mkPiece('v41_set_5A_armor', 'v41_set_5A_p2', '晨曦礼赞铠甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_core_res_all_elem', 'v41_aff_core_max_life'], { allyAuraAuthorized: true }),
      mkPiece('v41_set_5A_amulet', 'v41_set_5A_p3', '晨曦圣约徽章', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_loop_resv_eff', 'v41_aff_core_all_attributes'], { manaRegenPerSec: 2.6 }),
    ],
    '2件：+12% 光环魔力保留效率与全元素抗性 +12%', { manaReservationEfficiency: 0.12, resistances: [0, 12, 12, 12, 12, 12] as const },
    '3件：盟友光环授权、电/秘法增伤 +22% 且全主专精技能 +1', { allyAuraAuthorized: true, globalIncByElement: [0, 0, 0, 0.22, 0, 0.22] as const, allPrimarySkills: 1 },
    '偏重团队光环与保留效率，单手武器局部 DPS 需靠主手符语补齐',
  ),
  // 11. 5B Cathedral Bastion (offHand / gloves / belt) — includes M1 seed v41_set_cathedral_shield!
  mkSet3(
    'v41_set_cathedral', '圣垒大教堂三件套', 'c5_paladin', '5B', 'normal', '普通第4章至地狱圣城卫戍首领与全域套装池',
    [
      mkPiece('v41_set_cathedral_shield', 'v41_set_cathedral_p1', '圣垒大教堂塔盾', 'offHand', 'v41_base_21_shield_tower_norm', ['v41_aff_local_shield_ed', 'v41_aff_local_shield_block', 'v41_aff_grant_onblock_pulse'], { onBlockHealFlat: 20 }),
      mkPiece('v41_set_cathedral_gloves', 'v41_set_cathedral_p2', '圣垒执盾护手', 'gloves', 'v41_base_27_gloves_norm', ['v41_aff_soft_martial_triad', 'v41_aff_core_max_life'], { globalIasPct: 10 }),
      mkPiece('v41_set_cathedral_belt', 'v41_set_cathedral_p3', '圣垒守御重带', 'belt', 'v41_base_28_belt_norm', ['v41_aff_loop_phys_dr', 'v41_aff_core_res_fire'], { flatArmor: 75 }),
    ],
    '2件：格挡恢复生命 +28 且独立物理减伤 +5%', { onBlockHealFlat: 28, physDrPct: 0.05 },
    '3件：全元素最大抗性 +2%、秘法/物理增伤 +20% 与格挡反击强化', { maxResBonus: [0, 2, 2, 2, 2, 2] as const, globalIncByElement: [0.20, 0, 0, 0, 0, 0.20] as const },
    '普通阶底材起步平滑，终局需使用 W08 将塔盾升阶以解锁更高盾击白值',
  ),
  // 12. 6A Shadow Blades & Traps (helm / gloves / amulet)
  mkSet3(
    'v41_set_6A_nightloom', '夜梭影机关三件套', 'c6_assassin', '6A', 'nightmare', '噩梦第3章暗影工坊首领与全域套装池',
    [
      mkPiece('v41_set_6A_helm', 'v41_set_6A_p1', '夜梭匿影头冠', 'helm', 'v41_base_24_helm_heavy_exc', ['v41_aff_soft_martial_triad', 'v41_aff_core_max_life'], { deploySpeedPct: 14 }),
      mkPiece('v41_set_6A_gloves', 'v41_set_6A_p2', '夜梭千丝护手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_con_deploy_speed', 'v41_aff_conv_s2_phys_poison'], { fieldAndConstructInc: 0.14 }),
      mkPiece('v41_set_6A_amulet', 'v41_set_6A_p3', '夜梭无声徽记', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_con_cap_bonus', 'v41_aff_core_res_all_elem'], { poisonFasterTickPct: 14 }),
    ],
    '2件：+18% 机关部署速度与 +8% 闪避率', { deploySpeedPct: 18, dodgeChance: 0.08 },
    '3件：机关容量 +1、机关总伤 +22% 且毒/电穿透 +6%', { constructCapBonus: 1, fieldAndConstructInc: 0.22, sourcePenetration: [0, 0, 0, 6, 6, 0] as const },
    '保留双爪槽位自由，本身无高护甲与高生命词缀',
  ),
  // 13. 6B Martial Kick K (bodyArmor / gloves / belt — leaves boots K open for Runeword/Unique/MI boots!)
  mkSet3(
    'v41_set_6B_phoenix_stride', '涅槃武道三件套', 'c6_assassin', '6B', 'hell', '地狱第5章武道圣坛与全域套装池',
    [
      mkPiece('v41_set_6B_armor', 'v41_set_6B_p1', '涅槃流火战衣', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_dodge', 'v41_aff_core_max_life'], { dodgeRecoveryPct: 18 }),
      mkPiece('v41_set_6B_gloves', 'v41_set_6B_p2', '涅槃聚气战手', 'gloves', 'v41_base_27_gloves_eli', ['v41_aff_soft_martial_triad', 'v41_aff_conv_s2_phys_fire'], { globalIasPct: 12 }),
      mkPiece('v41_set_6B_belt', 'v41_set_6B_p3', '涅槃璇玑腰带', 'belt', 'v41_base_28_belt_eli', ['v41_aff_loop_dodge', 'v41_aff_core_res_fire'], { moveSpeedPct: 12 }),
    ],
    '2件：+10% 闪避率与 +20% 闪避恢复速度', { dodgeChance: 0.10, dodgeRecoveryPct: 20 },
    '3件：火/电/物理增伤 +20%、全局攻速 +12% 与火/电穿透 +6%', { globalIncByElement: [0.20, 0.20, 0, 0.20, 0, 0] as const, globalIasPct: 12, sourcePenetration: [0, 6, 0, 6, 0, 0] as const },
    '特意留空战靴 K 槽位供玩家穿戴精华暗金靴或特绿靴，套装自身不加格挡',
  ),
  // 14. 7A Bow & Dual Crossbow (helm / gloves / belt)
  mkSet3(
    'v41_set_7A_valkyrie_aim', '苍穹猎隼三件套', 'c7_ranger', '7A', 'nightmare', '噩梦/地狱第1-3章巡林猎场与全域套装池',
    [
      mkPiece('v41_set_7A_helm', 'v41_set_7A_p1', '苍穹鹰眼灵冠', 'helm', 'v41_base_25_spirit_crown_exc', ['v41_aff_soft_wild_duad', 'v41_aff_pen_cold'], { projectileSpeedPct: 16 }),
      mkPiece('v41_set_7A_gloves', 'v41_set_7A_p2', '苍穹挽弓战手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_loop_slot_p_focus', 'v41_aff_loop_dodge'], { globalIasPct: 10 }),
      mkPiece('v41_set_7A_belt', 'v41_set_7A_p3', '苍穹羽弦腰带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_loop_dodge', 'v41_aff_core_max_life'], { moveSpeedPct: 10 }),
    ],
    '2件：+20% 投射物速度与 +10% 移动速度', { projectileSpeedPct: 20, moveSpeedPct: 10 },
    '3件：+14% 全局攻速、冰/电/物增伤 +18% 且冻伤累积 +20%', { globalIasPct: 14, globalIncByElement: [0.18, 0, 0.18, 0.18, 0, 0] as const, chillBuildUpPct: 20 },
    '兼容弓+箭袋与双持手弩两种手部形态，近身硬减伤偏薄',
  ),
  // 15. 7B Returning Thrown & Javelin (bodyArmor / belt / amulet)
  mkSet3(
    'v41_set_7B_stormflight', '朔风回旋三件套', 'c7_ranger', '7B', 'hell', '地狱第3章风暴海岸与全域套装池',
    [
      mkPiece('v41_set_7B_armor', 'v41_set_7B_p1', '朔风猎影胸甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_dodge', 'v41_aff_core_res_all_elem'], { projectileSpeedPct: 16 }),
      mkPiece('v41_set_7B_belt', 'v41_set_7B_p2', '朔风挂刃腰带', 'belt', 'v41_base_28_belt_eli', ['v41_aff_loop_dodge', 'v41_aff_core_max_life'], { ailmentMagnitudePct: 14 }),
      mkPiece('v41_set_7B_amulet', 'v41_set_7B_p3', '朔风羽翎圣徽', 'amulet', 'v41_base_29_amulet_eli', ['v41_aff_soft_wild_duad', 'v41_aff_pen_light'], { globalIasPct: 10 }),
    ],
    '2件：+18% 投射物速度与 +15% 异常幅度', { projectileSpeedPct: 18, ailmentMagnitudePct: 15 },
    '3件：物理与闪电穿透 +7%、物/电增伤 +20% 与触发减耗 +15%', { sourcePenetration: [7, 0, 0, 7, 0, 0] as const, globalIncByElement: [0.20, 0, 0, 0.20, 0, 0] as const, triggerManaCostReductionPct: 15 },
    '完全解放主副手投掷武器槽，但不提供高护甲或法力护盾',
  ),
  // 16. 8A Primal Storm/Earth (helm / bodyArmor / amulet)
  mkSet3(
    'v41_set_8A_tempest_grove', '苍林雷暴三件套', 'c8_druid', '8A', 'hell', '地狱第1章翡翠风暴林与全域套装池',
    [
      mkPiece('v41_set_8A_helm', 'v41_set_8A_p1', '苍林呼风灵冠', 'helm', 'v41_base_25_spirit_crown_eli', ['v41_aff_soft_wild_duad', 'v41_aff_loop_global_fcr'], { fieldAndConstructInc: 0.14 }),
      mkPiece('v41_set_8A_armor', 'v41_set_8A_p2', '苍林盘根胸甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_phys_dr', 'v41_aff_core_res_all_elem'], { lifeRegenPerSec: 14 }),
      mkPiece('v41_set_8A_amulet', 'v41_set_8A_p3', '苍林雷种护符', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_pen_cold', 'v41_aff_core_mana_regen'], { sourcePenetration: [0, 0, 0, 6, 0, 0] as const }),
    ],
    '2件：+3.5/s 固定回蓝与 +6% 物理减伤', { manaRegenPerSec: 3.5, physDrPct: 0.06 },
    '3件：自然风暴领域总伤 +24%、冰/电增伤 +20% 且全主专精技能 +1', { fieldAndConstructInc: 0.24, globalIncByElement: [0, 0, 0.20, 0.20, 0, 0] as const, allPrimarySkills: 1 },
    '适配单手法杖+盾或双手自然长杖，对兽形 C 无额外身体倍率',
  ),
  // 17. 8B Feral Claw Body C (helm / gloves / belt)
  mkSet3(
    'v41_set_8B_bloodmoon_claw', '血月狂爪三件套', 'c8_druid', '8B', 'nightmare', '噩梦/地狱第2章血月荒原与全域套装池',
    [
      mkPiece('v41_set_8B_helm', 'v41_set_8B_p1', '血月狼首灵冠', 'helm', 'v41_base_25_spirit_crown_exc', ['v41_aff_body_claw_scale', 'v41_aff_core_max_life'], { clawBodyScale: 0.20 }),
      mkPiece('v41_set_8B_gloves', 'v41_set_8B_p2', '血月裂骨护手', 'gloves', 'v41_base_27_gloves_exc', ['v41_aff_body_claw_flat_phys', 'v41_aff_body_claw_flat_fire'], { globalIasPct: 10 }),
      mkPiece('v41_set_8B_belt', 'v41_set_8B_p3', '血月兽筋腰带', 'belt', 'v41_base_28_belt_exc', ['v41_aff_loop_phys_dr', 'v41_aff_core_life_regen'], { moveSpeedPct: 10 }),
    ],
    '2件：兽爪身体倍率 +26% 与生命秒回 +16', { clawBodyScale: 0.26, lifeRegenPerSec: 16 },
    '3件：兽爪身体点伤 +28 物/+28 火、全局攻速 +12% 与物/火穿透 +6%', { clawBodyFlat: [28, 28, 0, 0, 0, 0] as const, globalIasPct: 12, sourcePenetration: [6, 6, 0, 0, 0, 0] as const },
    '留空胸甲可混搭《荒原狼王图腾铠》，但三件套抗性低于棱光散装',
  ),
  // 18. 8C Pack Summon (helm / offHand / amulet)
  mkSet3(
    'v41_set_8C_ancient_pack', '万兽古契三件套', 'c8_druid', '8C', 'hell', '地狱第1章先祖兽林与全域套装池',
    [
      mkPiece('v41_set_8C_helm', 'v41_set_8C_p1', '万兽王冠', 'helm', 'v41_base_25_spirit_crown_eli', ['v41_aff_sum_command_perm', 'v41_aff_soft_wild_duad'], { commandPerm: 16 }),
      mkPiece('v41_set_8C_shield', 'v41_set_8C_p2', '万兽图腾木盾', 'offHand', 'v41_base_20_shield_round_exc', ['v41_aff_sum_command_perm', 'v41_aff_local_shield_block'], { onBlockHealFlat: 24 }),
      mkPiece('v41_set_8C_amulet', 'v41_set_8C_p3', '万兽呼唤圣徽', 'amulet', 'v41_base_29_amulet_eli', ['v41_aff_sum_command_perm', 'v41_aff_core_res_all_elem'], { commandPerm: 14 }),
    ],
    '2件：+22 永久统御与 +15% 全元素抗性', { commandPerm: 22, resistances: [0, 15, 15, 15, 15, 15] as const },
    '3件：+24 永久统御、盟友光环授权与全主专精技能 +1', { commandPerm: 24, allyAuraAuthorized: true, allPrimarySkills: 1 },
    '占用副手圆盾位，兽群上限仍严格受 12 离散封顶约束',
  ),
]);
