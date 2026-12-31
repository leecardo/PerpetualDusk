/**
 * PerpetualDusk V4.1 · Signature Weapon & Kick Carrier Unique Tier Ladder (16 Uniques = 2 per Class)
 * Closes the 0-unique `polearm` gap (2-tier ladder: Normal transition -> Hell graduation) and adds the
 * missing Normal/Nightmare transition or Hell graduation counterpart across all 14 single-unique weapon/boot bases.
 * Combined with Shards 1 & 2 = 36 + 36 + 16 = 88 Mechanism Uniques (11 per class across all 8 classes).
 */

import { mkUniqueV41, type EndgameUniqueDefinitionV41 } from './uniquesC1ToC4V41.js';

export const V41_UNIQUES_WEAPON_LADDER_16: readonly EndgameUniqueDefinitionV41[] = Object.freeze([
  // === C1 Elementalist (+2: Normal Spellblade 1H Sword & Normal Enchanted Fire Bow) ===
  mkUniqueV41(
    'v41_uniq_c1_arcblade_broadsword', '星弧导魔阔剑', 'c1_elementalist', ['1A', '1B', '5A', '5C'], ['S', 'W'],
    'v41_base_01_broadsword_norm', 'normal', '普通第2章秘法圣殿首领与世界掉落', 1,
    ['v41_aff_local_wep_flat_light', 'v41_aff_local_wep_ias', 'v41_aff_core_perm_ene'],
    '导魔剑身注入冰雷法术点伤与施法速度，兼作第三幕铁狼法系随从开荒佩剑',
    { spellAddedFlat: [0, 0, 14, 18, 0, 0] as const, globalFcrPct: 15, manaRegenPerSec: 2.8 },
    [11, 20], '普通阶阔剑物理底伤适中，终局需靠 W08 升阶或换高阶专武',
  ),
  mkUniqueV41(
    'v41_uniq_c1_ravenclaw_bow', '鸦爪炽焰猎弓', 'c1_elementalist', ['1B', '7A'], ['W', 'S'],
    'v41_base_09_bow_norm', 'normal', '普通第1章邪恶洞窟首领与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_fire', 'v41_aff_local_wep_ias'],
    '爆燃火箭同时增幅火焰法术与箭矢点伤，适配附魔弓法、游侠与第一幕罗格随从开荒',
    { localFlat: [0, 22, 0, 0, 0, 0] as const, spellAddedFlat: [0, 16, 0, 0, 0, 0] as const, globalIncByElement: [0, 0.15, 0, 0, 0, 0] as const },
    [12, 21], '双手猎弓仅可配副手箭袋，不提供护甲或抗性',
  ),

  // === C2 Necromancer (+2: Normal Command Scepter & Hell Venom Siege Arbalest) ===
  mkUniqueV41(
    'v41_uniq_c2_ossuary_scepter', '冥骨敕令权杖', 'c2_necromancer', ['2A', '5A', '5C'], ['W', 'S'],
    'v41_base_03_scepter_norm', 'normal', '普通第1章大陵墓首领与世界掉落', 1,
    ['v41_aff_soft_martial_triad', 'v41_aff_loop_resv_eff', 'v41_aff_core_perm_vit'],
    '骸骨敕令同时提升永久统御与召唤物狂怒伤害，铁狼随从亦可持握施放共享圣环',
    { commandPerm: 18, summonDamageInc: 0.22, allyAuraAuthorized: true },
    [12, 21], '普通阶权杖近战白值偏低，偏向统御与光环辅助',
  ),
  mkUniqueV41(
    'v41_uniq_c2_pus_spitter_arbalest', '腐毒冥渊巨弩', 'c2_necromancer', ['2B', '7A'], ['W', 'S'],
    'v41_base_10_arbalest_eli', 'hell', '地狱第3章腐化神庙首领与折磨掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_poison', 'v41_aff_conv_s2_phys_magic'],
    '重弩毒蚀箭矢大幅加速毒跳伤并贯通毒秘抗性，游侠与第一幕罗格随从可共享穿戴',
    { poisonFasterTickPct: 26, sourcePenetration: [0, 0, 0, 0, 11, 9] as const, globalIncByElement: [0, 0, 0, 0, 0.28, 0.18] as const },
    [19, 29], '15F 重弩基帧偏慢且双手占位（仅可配箭袋）',
  ),

  // === C3 Astromancer (+2: Normal Starlance Javelin & Normal Comet Quiver) ===
  mkUniqueV41(
    'v41_uniq_c3_starlance_javelin', '坠星引力投枪', 'c3_astromancer', ['3B', '7B'], ['W', 'S'],
    'v41_base_13_javelin_norm', 'normal', '普通第2章秘法避难所首领与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_light', 'v41_aff_local_wep_ias'],
    '引力星标加速远程飞掷弹速并注入雷秘法术点伤与增伤，游侠与随从开荒可穿戴',
    { projectileSpeedPct: 18, globalIncByElement: [0, 0, 0, 0.14, 0, 0.16] as const, spellAddedFlat: [0, 0, 0, 12, 0, 14] as const },
    [11, 20], '投枪不可双持，副手需搭配盾牌或法球',
  ),
  mkUniqueV41(
    'v41_uniq_c3_comet_quiver', '彗尾星轨箭匣', 'c3_astromancer', ['3A', '7A'], ['W', 'S'],
    'v41_base_12_quiver_norm', 'normal', '普通第3章观星废墟首领与世界掉落', 1,
    ['v41_aff_core_max_life', 'v41_aff_core_res_fire', 'v41_aff_loop_dodge'],
    '星火箭匣同步加快远程攻速与星能散热，为普通难度弓弩流与罗格随从提供平滑过渡',
    { globalIasPct: 12, heatDissipationPct: 16, moveSpeedPct: 10 },
    [11, 19], '仅主手装备猎弓或重弩时可激活箭袋收益',
  ),

  // === C4 Bloodsworn (+2: Normal Battlebranch Polearm & Nightmare Crimson Greatsword) ===
  mkUniqueV41(
    'v41_uniq_c4_battlebranch_halberd', '血誓破阵长戟', 'c4_bloodsworn', ['4C', '8B'], ['W', 'C'],
    'v41_base_08_halberd_norm', 'normal', '普通第2章干涸高地督军与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_sustain_life_on_hit'],
    '长戟横扫提供稳定生命偷取并授权第二幕沙漠佣兵激发协同战意光环',
    { lifeLeechPct: 5, weaponParryChance: 0.08, allyAuraAuthorized: true },
    [13, 22], '双手长戟锁定副手位，终局可通过 W08 晋升扩展/精华阶',
  ),
  mkUniqueV41(
    'v41_uniq_c4_crimson_cleaver_gs', '断岳赤血重剑', 'c4_bloodsworn', ['4A', '4C'], ['W'],
    'v41_base_06_greatsword_exc', 'nightmare', '噩梦第3章崔凡克议会与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_sustain_life_leech'],
    '噩梦过渡重剑兼顾吸血续航、移速追击与物理减伤，第五幕野蛮人随从亦可持握',
    { moveSpeedPct: 14, physDrPct: 0.06, ailmentMagnitudePct: 20 },
    [16, 25], '双手巨剑无法搭配盾牌格挡',
  ),

  // === C5 Paladin (+2: Hell Death-Cleaver 1H Axe & Normal Goblin-Toe Iron Boots) ===
  mkUniqueV41(
    'v41_uniq_c5_seraph_cleaver_axe', '神罚破界战斧', 'c5_paladin', ['5A', '4A'], ['W'],
    'v41_base_02_waraxe_eli', 'hell', '地狱第4章混沌避难所首领与折磨掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_conv_s2_phys_magic'],
    '裁决战斧附带高额全局暴击与物理/秘法双系穿透，命中恢复生命',
    { globalCritChance: 0.07, globalCritMultiBonus: 0.22, sourcePenetration: [8, 0, 0, 0, 0, 10] as const, lifeOnHit: 24 },
    [20, 30], '单手斧攻击距离较短，需贴身输出兑现击回',
  ),
  mkUniqueV41(
    'v41_uniq_c5_goblin_iron_boots', '圣铁碎颅重靴', 'c5_paladin', ['5B', '6B'], ['K', 'B'],
    'v41_base_23_boot_iron_norm', 'normal', '普通第1章地下墓穴首领与世界掉落', 1,
    ['v41_aff_local_boot_ed', 'v41_aff_local_boot_flat_phys', 'v41_aff_core_global_fhr'],
    '重铁战靴大幅强化普通难度踢击平伤、打击恢复与物理减免',
    { localFlat: [18, 0, 0, 0, 0, 0] as const, physDrPct: 0.05, globalCritChance: 0.04 },
    [12, 20], '重靴移动速度增益较低，侧重硬直抗压与重踢破甲',
  ),

  // === C6 Assassin (+2: Normal Shadowfang Claw & Hell Warshrike Throwing Knife) ===
  mkUniqueV41(
    'v41_uniq_c6_shadowfang_claw', '影牙连袭战爪', 'c6_assassin', ['6A', '6B', '6C'], ['W', 'K'],
    'v41_base_04_claw_norm', 'normal', '普通第3章剥皮丛林首领与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_sustain_life_on_hit'],
    '9F 疾速拳爪在开荒期提供连击回血、兵刃招架与陷阱布设提速',
    { weaponParryChance: 0.08, deploySpeedPct: 16, localFlat: [0, 12, 0, 14, 0, 0] as const },
    [12, 21], '普通阶拳爪基础物理偏低，适合普通至噩梦前期双持过渡',
  ),
  mkUniqueV41(
    'v41_uniq_c6_warshrike_knife', '裂空瞬狱飞刀', 'c6_assassin', ['6A', '7B'], ['W'],
    'v41_base_14_throw_knife_eli', 'hell', '地狱第5章世界之石要塞首领与折磨掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_grant_onhit_arc'],
    '终局穿云飞刀赋予高额全局暴击率、暴击伤害与物理闪电双穿透',
    { globalCritChance: 0.08, globalCritMultiBonus: 0.24, projectileSpeedPct: 30, sourcePenetration: [9, 0, 0, 9, 0, 0] as const },
    [20, 30], '双持飞刀须搭配同类飞刀底材，不可与飞斧混持',
  ),

  // === C7 Ranger (+2: Hell Eclipse Hand-Crossbow & Normal Scalper Throwing Axe) ===
  mkUniqueV41(
    'v41_uniq_c7_eclipse_handxbow', '灾厄猎星手弩', 'c7_ranger', ['7A'], ['W'],
    'v41_base_11_hand_xbow_eli', 'hell', '地狱第4章绝望平原首领与折磨掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_sustain_life_leech'],
    '双持终局手弩兼具生命法力双吸续航与物理冰冷双系本源穿透',
    { manaLeechPct: 5, globalCritChance: 0.06, sourcePenetration: [10, 0, 10, 0, 0, 0] as const, localFlat: [0, 0, 38, 0, 0, 0] as const },
    [20, 30], '双持手弩需穿云箭术专精双弩授权',
  ),
  mkUniqueV41(
    'v41_uniq_c7_scalper_throw_axe', '追风撕裂飞斧', 'c7_ranger', ['7B', '4A'], ['W'],
    'v41_base_15_throw_axe_norm', 'normal', '普通第2章遥远绿洲首领与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_sustain_life_on_hit'],
    '开荒回旋战斧强化流血幅度、投射弹速与移动走位手感',
    { ailmentMagnitudePct: 18, projectileSpeedPct: 20, moveSpeedPct: 12 },
    [12, 20], '普通阶飞斧后期需以 W08 升阶或换装朔风双子折返刃',
  ),

  // === C8 Druid (+2: Hell Tomb-Reaver Polearm & Normal Bonesnap Maul) ===
  mkUniqueV41(
    'v41_uniq_c8_tomb_reaver_halberd', '荒古盗墓苍穹戟', 'c8_druid', ['8B', '4C'], ['C', 'W'],
    'v41_base_08_halberd_eli', 'hell', '地狱第2章远古王陵首领与折磨掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias', 'v41_aff_soft_wild_duad'],
    '终局毕业长戟同时放大变形兽爪倍率、雷冰兽爪点伤、全抗与寻宝率，亦为沙漠佣兵毕业神兵',
    {
      clawBodyScale: 0.48, clawBodyFlat: [24, 0, 36, 42, 0, 0] as const,
      resistances: [0, 18, 18, 18, 18, 18] as const, magicFindPct: 35, lifeOnHit: 22,
    },
    [22, 32], '双手精华长戟力量敏捷需求较高，锁定副手槽位',
  ),
  mkUniqueV41(
    'v41_uniq_c8_bonesnap_maul', '碎骨震地战槌', 'c8_druid', ['8B', '4C'], ['C', 'W'],
    'v41_base_07_maul_norm', 'normal', '普通第1章旧废墟首领与世界掉落', 1,
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_phys', 'v41_aff_core_perm_str'],
    '经典开荒碎骨重槌同时赋予高额兵刃冲击与变形熊狼身体物理点伤及火冰抗性',
    { clawBodyScale: 0.26, clawBodyFlat: [22, 0, 0, 0, 0, 0] as const, resistances: [0, 16, 16, 0, 0, 0] as const },
    [13, 22], '15F 慢速双手重槌，需配合攻速护手或狼人攻速弥补帧率',
  ),
]);
