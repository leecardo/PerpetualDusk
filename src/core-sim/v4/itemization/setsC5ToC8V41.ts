import { mkPiece, mkSet3 } from './setDefinitionV41.js';

export const setsC5ToC8V41 = Object.freeze([
  // 10. 5A Radiant Aura (helm / bodyArmor / amulet)
  mkSet3(
    'v41_set_5A_dawn_chorus', '晨曦圣咏三件套', 'c5_paladin', '5A', 'nightmare', '噩梦/地狱第4章光明圣殿与全域套装池',
    [
      mkPiece('v41_set_5A_helm', 'v41_set_5A_p1', '晨曦圣咏战盔', 'helm', 'v41_base_24_helm_heavy_exc', ['v41_aff_loop_resv_eff', 'v41_aff_soft_martial_triad'], { manaReservationEfficiency: 0.06 }),
      mkPiece('v41_set_5A_armor', 'v41_set_5A_p2', '晨曦礼赞铠甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_core_res_all_elem', 'v41_aff_core_max_life'], { allyAuraAuthorized: true }),
      mkPiece('v41_set_5A_amulet', 'v41_set_5A_p3', '晨曦圣约徽章', 'amulet', 'v41_base_29_amulet_exc', ['v41_aff_loop_resv_eff', 'v41_aff_core_all_attributes'], { manaRegenPerSec: 2.6 }),
    ],
    '2件：+12% 光环魔力保留效率与全元素抗性 +12%', { manaReservationEfficiency: 0.12, resistances: [0, 12, 12, 12, 12, 12] as const },
    '3件：盟友光环授权、祝锤与领域总伤 +22%、电/秘法增伤 +22% 且全主专精技能 +1', { allyAuraAuthorized: true, fieldAndConstructInc: 0.22, globalIncByElement: [0, 0, 0, 0.22, 0, 0.22] as const, allPrimarySkills: 1 },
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
    '3件：机关容量 +1、机关总伤 +26%、毒/电穿透 +6% 且触发减耗 +15%', { constructCapBonus: 1, fieldAndConstructInc: 0.26, sourcePenetration: [0, 0, 0, 6, 6, 0] as const, triggerManaCostReductionPct: 15 },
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
    '3件：火/电/物理增伤 +20%、全局攻速 +12%、火/电穿透 +6%，闪避成功发射暗影双毒镖', {
      globalIncByElement: [0.20, 0.20, 0, 0.20, 0, 0] as const, globalIasPct: 12, sourcePenetration: [0, 6, 0, 6, 0, 0] as const,
      grantedTrigger: {
        effectId: 'proc_dodge_shadow_dart', hook: 'on_dodge', allowedBases: ['W', 'K', 'C'],
        personalIcdFrames: 20, groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20,
        independentManaCost: 2, baseChance: 0.65, damageScalar: 105, element: 'poison',
      },
    },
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
  // 16. 8A Natural Cataclysm Phys-Wind & Volcano-Fire (helm / bodyArmor / amulet)
  mkSet3(
    'v41_set_8A_tempest_grove', '苍林雷暴三件套', 'c8_druid', '8A', 'hell', '地狱第1章翡翠风暴林与全域套装池',
    [
      mkPiece('v41_set_8A_helm', 'v41_set_8A_p1', '苍林呼风灵冠', 'helm', 'v41_base_25_spirit_crown_eli', ['v41_aff_soft_wild_duad', 'v41_aff_loop_global_fcr'], { fieldAndConstructInc: 0.14 }),
      mkPiece('v41_set_8A_armor', 'v41_set_8A_p2', '苍林盘根胸甲', 'bodyArmor', 'v41_base_26_body_armor_exc', ['v41_aff_loop_phys_dr', 'v41_aff_core_res_all_elem'], { lifeRegenPerSec: 14 }),
      mkPiece('v41_set_8A_amulet', 'v41_set_8A_p3', '苍林雷种护符', 'amulet', 'v41_base_29_amulet_exc', ['v43_aff_pen_phys', 'v41_aff_core_mana_regen'], { sourcePenetration: [0, 6, 0, 0, 0, 0] as const, ailmentMagnitudePct: 16 }),
    ],
    '2件：+3.5/s 固定回蓝、+6% 物理减伤与 +16% 异常幅度', { manaRegenPerSec: 3.5, physDrPct: 0.06, ailmentMagnitudePct: 16 },
    '3件：自然灾变领域总伤 +24%、物/火增伤 +22%、物/火法术点伤 +16 且全主专精技能 +1', { fieldAndConstructInc: 0.24, globalIncByElement: [0.22, 0.22, 0, 0, 0, 0] as const, spellAddedFlat: [16, 16, 0, 0, 0, 0] as const, allPrimarySkills: 1 },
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
    '3件：兽爪身体点伤 +28 物/+28 火、全局攻速 +12%、物/火穿透 +6% 与 +8% 狼熊流转增幅', { clawBodyFlat: [28, 28, 0, 0, 0, 0] as const, globalIasPct: 12, sourcePenetration: [6, 6, 0, 0, 0, 0] as const, shapeshiftStanceCyclePct: 8 },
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
