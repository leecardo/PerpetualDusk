/**
 * PerpetualDusk V4.6 (M05) · Endgame Catalog Expansion:
 *  +3 Three-Piece Class Sets (18 -> 21, 54 -> 63 pieces)
 *  +15 Uniques (88 -> 103: 4x 2C, 4x 5C, 4x 6C, 3x All-Class Anti-DoT)
 *  +3 Monster Infrequents (18 -> 21)
 *  +6 Runewords (36 -> 42, incl. cross-host `v46_rw_plague_ward` ['S','W'])
 *  +3 Unique Facet Jewels (18 -> 21, reqLv 54)
 *  +4 Anti-DoT Small Charms (24 -> 28, reqLv 26, maxEquippedPerFamily 2)
 */

import { V4_CANONICAL_MASTERY_IDS, type ClassIdV4, type DifficultyTierV4 } from '../contracts/ids.js';
import type { EquipmentStatPayloadV41 } from '../contracts/index.js';
import type { MonsterInfrequentDefinitionV41 } from './monsterInfrequents18V41.js';
import { mkPiece, mkSet3, type ThreePieceSetDefinitionV41 } from './setDefinitionV41.js';
import { mkUniqueV41, type EndgameUniqueDefinitionV41 } from './uniquesC1ToC4V41.js';

const ALL_21_MASTERIES: readonly string[] = Object.freeze([...V4_CANONICAL_MASTERY_IDS]);

function mkMiV46(
  catalogId: string,
  label: string,
  classId: ClassIdV4,
  primaryMasteryId: string,
  baseId: string,
  minDifficulty: DifficultyTierV4,
  actAndEliteSource: string,
  miFpRange: readonly [number, number],
  fixedAffixIds: readonly string[],
  mechanismLabel: string,
  mechanismPayload: EquipmentStatPayloadV41,
  craftBridgeNote: string,
): MonsterInfrequentDefinitionV41 {
  return Object.freeze({
    catalogId,
    label,
    rarity: 'monster_infrequent',
    classId,
    primaryMasteryId,
    baseId,
    minDifficulty,
    actAndEliteSource,
    initialSockets: 0,
    miFpRange,
    fixedAffixIds: Object.freeze([...fixedAffixIds]),
    mechanismLabel,
    mechanismPayload: Object.freeze(mechanismPayload),
    targetGainBandPct: [15, 27] as const,
    craftBridgeNote,
  });
}

export const V46_THREE_PIECE_SETS_3: readonly ThreePieceSetDefinitionV41[] = Object.freeze([
  mkSet3(
    'v46_set_2C_malediction',
    '万咒冥契三件套',
    'c2_necromancer',
    '2C',
    'nightmare',
    '噩梦第3-4章灾厄圣所与全域套装池',
    [
      mkPiece('v46_set_2C_helm', 'v46_set_2C_p1', '万咒冥契灵冠', 'helm', 'v41_base_25_spirit_crown_exc',
        ['v46_aff_hex_potency', 'v41_aff_loop_global_fcr'], { spellAddedFlat: [0, 0, 0, 0, 0, 16] as const }),
      mkPiece('v46_set_2C_gloves', 'v46_set_2C_p2', '万咒冥契护手', 'gloves', 'v41_base_27_gloves_exc',
        ['v43_aff_ailment_mag', 'v46_aff_bleed_poison_short'], { ailmentMagnitudePct: 12 }),
      mkPiece('v46_set_2C_belt', 'v46_set_2C_p3', '万咒冥契织带', 'belt', 'v41_base_28_belt_exc',
        ['v41_aff_core_max_life', 'v46_aff_dot_mitigation'], { manaRegenPerSec: 2.6 }),
    ],
    '2件：全元素抗性 +18% 且承受敌方诅咒与持续异常时间缩短 25%',
    { resistances: [0, 18, 18, 18, 18, 18] as const, globalFcrPct: 10, dotDurationRedPct: 25 },
    '3件：+1 死灵主专精技能、厄咒穿透效率 +18%、【衰弱印】额外降低敌方 DoT 跳伤 20% 且 Q 宿命崩解魔耗 -20%',
    {
      classPrimarySkills: { c2_necromancer: 1 },
      cursePotencyPct: 0.22,
      globalIncByElement: [0, 0, 0, 0, 0.16, 0.16] as const,
      sourcePenetration: [0, 0, 0, 0, 7, 7] as const,
      hexWeakenExtraEnemyDotRedPct: 0.20,
      hexQCostRedPct: 0.20,
    },
    '完整保留主手短杖与副手咒颅位搭配双印记与转嫁暗金，物理护甲需胸甲补足',
  ),
  mkSet3(
    'v46_set_5C_seraph_hymn',
    '炽天使圣歌三件套',
    'c5_paladin',
    '5C',
    'hell',
    '地狱第3-4章圣咏大教堂与全域套装池',
    [
      mkPiece('v46_set_5C_armor', 'v46_set_5C_p1', '炽天使圣歌圣铠', 'bodyArmor', 'v41_base_26_body_armor_eli',
        ['v41_aff_core_max_life', 'v46_aff_dot_mitigation'], { flatArmor: 120 }),
      mkPiece('v46_set_5C_belt', 'v46_set_5C_p2', '炽天使圣歌腰带', 'belt', 'v41_base_28_belt_exc',
        ['v41_aff_core_max_life', 'v41_aff_core_res_fire'], { lifeRegenPerSec: 12 }),
      mkPiece('v46_set_5C_amulet', 'v46_set_5C_p3', '炽天使圣歌圣徽', 'amulet', 'v41_base_29_amulet_exc',
        ['v46_aff_aura_potency', 'v41_aff_loop_resv_eff'], { spellAddedFlat: [0, 14, 0, 14, 0, 0] as const }),
    ],
    '2件：魔力保留效率 +14% 且火与电最大抗性上限各 +3%',
    { manaReservationEfficiency: 0.14, globalFcrPct: 14, maxResBonus: [0, 3, 0, 3, 0, 0] as const },
    '3件：+1 骑士主专精技能、光环效果 +20% 且波次切换为英雄与存活佣兵各额外清除 1 层最危险 DoT',
    {
      classPrimarySkills: { c5_paladin: 1 },
      auraEffectPct: 0.22,
      globalIncByElement: [0, 0.20, 0, 0.20, 0, 0] as const,
      sourcePenetration: [0, 7, 0, 7, 0, 0] as const,
      extraWaveCleanseHeroAndMerc: 1,
    },
    '完整保留主手权杖与副手圣纹盾位搭配符语与暗金，友军光环授权由主系或盾牌提供',
  ),
  mkSet3(
    'v46_set_6C_nightveil',
    '夜幕影散三件套',
    'c6_assassin',
    '6C',
    'nightmare',
    '噩梦第3-5章暗影密殿与全域套装池',
    [
      mkPiece('v46_set_6C_helm', 'v46_set_6C_p1', '夜幕影散灵冠', 'helm', 'v41_base_25_spirit_crown_exc',
        ['v41_aff_core_max_life', 'v46_aff_frostbite_ward'], { dodgeChance: 0.05 }),
      mkPiece('v46_set_6C_armor', 'v46_set_6C_p2', '夜幕影散胸甲', 'bodyArmor', 'v41_base_26_body_armor_exc',
        ['v46_aff_shadow_clone_inc', 'v46_aff_fade_conversion'], { flatArmor: 85 }),
      mkPiece('v46_set_6C_gloves', 'v46_set_6C_p3', '夜幕影散护手', 'gloves', 'v41_base_27_gloves_exc',
        ['v43_aff_ailment_mag', 'v41_aff_loop_parry'], { globalIasPct: 10 }),
    ],
    '2件：+6% 独立物理减伤、+15% 闪避恢复与毒素抗性 +25%',
    { physDrPct: 0.06, dodgeRecoveryPct: 15, resistances: [0, 0, 0, 0, 25, 0] as const },
    '3件：+1 刺客主专精技能、影分身协同伤害 +24%、毒血双异常反应 +22% 且【影散】状态下免疫流血攻击动作增幅',
    {
      classPrimarySkills: { c6_assassin: 1 },
      shadowCloneDamageInc: 0.24,
      globalIncByElement: [0.30, 0, 0, 0, 0.30, 0] as const,
      dualAilmentReactionPct: 22,
      bleedActionAmpImmuneOnFade: true,
    },
    '完全解放双持影刃爪与轻靴位，物理减伤低于重装碎岳套需靠回避与影散协同',
  ),
]);

export const V46_UNIQUES_15: readonly EndgameUniqueDefinitionV41[] = Object.freeze([
  // === 2C Curse & Hex Necromancer Uniques (4) ===
  mkUniqueV41(
    'v46_uni_2C_wand_blackhand', '黑手古巫杖', 'c2_necromancer', ['2C'], ['S'],
    'v41_base_16_wand_exc', 'nightmare', '噩梦第2章亡骨回廊精英与全域掉落', 1,
    ['v41_aff_soft_caster_triad', 'v46_aff_hex_potency', 'v41_aff_loop_global_fcr'],
    '厄咒编织一次同时施加 2 种不重复印记',
    { hexDualBrandWeave: true, spellAddedFlat: [0, 0, 0, 0, 18, 18] as const, globalIncByElement: [0, 0, 0, 0, 0.16, 0.16] as const },
    [15, 25], '扩展阶法杖基础点伤适中，专注快速铺满三咒印记',
  ),
  mkUniqueV41(
    'v46_uni_2C_focus_homunculus_curse', '冥河怨颅', 'c2_necromancer', ['2C'], ['S'],
    'v41_base_31_hex_skull_exc', 'hell', '地狱第1章王室地宫精英与全域掉落', 1,
    ['v46_aff_hex_potency', 'v46_aff_hex_linger', 'v41_aff_core_mana_regen'],
    '灾厄转嫁冷却缩短 25% 且转嫁护盾量翻倍',
    { hexTransferenceCdRedPct: 0.25, hexTransferenceShieldMult: 2.0 },
    [16, 26], '占用副手槽位，放弃盾牌格挡率换取高频净化转嫁护盾',
  ),
  mkUniqueV41(
    'v46_uni_2C_ring_carrion_hex', '腐肉宿命戒', 'c2_necromancer', ['2C'], ['armor'],
    'v41_base_30_ring_exc', 'hell', '地狱第2章古墓深层与全域掉落', 0,
    ['v46_aff_hex_linger', 'v41_aff_core_max_life'],
    '毒素抗性 +35%、最大毒抗 +4%，目标每带 1 种厄咒提升持续异常强度 +12%',
    {
      resistances: [0, 0, 0, 0, 35, 0] as const,
      maxResBonus: [0, 0, 0, 0, 4, 0] as const,
      hexPerCurseAilmentIncPct: 0.12,
    },
    [14, 24], '无施法速度加成，专注毒抗封顶与多咒持续伤放大',
  ),
  mkUniqueV41(
    'v46_uni_2C_helm_crown_of_sighs', '叹息骨冠', 'c2_necromancer', ['2C'], ['armor'],
    'v41_base_25_spirit_crown_eli', 'hell', '地狱第4章混沌圣殿首领追逐池与全域掉落', 1,
    ['v41_aff_soft_caster_triad', 'v46_aff_hex_potency', 'v46_aff_curse_resist'],
    '+2 主槽 Q 宿命崩解等级，且对精英与首领厄咒生效系数额外 +10%（最高 90%）',
    { primarySlotSkills: { Q: 2 }, hexBossEffectivenessBonus: 0.10 },
    [18, 28], '追逐级灵冠护甲偏低，专注首领压制与宿命崩解爆发',
  ),

  // === 5C Hymn Aura Paladin Uniques (4) ===
  mkUniqueV41(
    'v46_uni_5C_amulet_seraph_psalm', '炽天圣咏徽', 'c5_paladin', ['5C'], ['armor'],
    'v41_base_29_amulet_exc', 'nightmare', '噩梦第3章撒卡兰姆圣所与全域掉落', 0,
    ['v41_aff_soft_martial_triad', 'v46_aff_aura_potency'],
    '魔力保留效率 +18%，且施放 T 净世誓言额外恢复 12% 最大法力',
    { manaReservationEfficiency: 0.18, hymnTExtraManaRestorePct: 0.12, spellAddedFlat: [0, 18, 0, 18, 0, 0] as const },
    [15, 25], '不提供穿透与暴击，专注高保留圣歌法力周转',
  ),
  mkUniqueV41(
    'v46_uni_5C_scepter_heaven_choir', '天界赞美诗权杖', 'c5_paladin', ['5C'], ['W', 'S'],
    'v41_base_03_scepter_eli', 'hell', '地狱第2章塔·拉夏古墓与全域掉落', 1,
    ['v46_aff_aura_potency', 'v41_aff_loop_resv_eff'],
    '+2 骑士主专精技能，每激活 1 个圣环附加 +18 闪电与 +18 火焰法术/攻击点伤（上限计 4 环）',
    { classPrimarySkills: { c5_paladin: 2 }, hymnPerAuraFlatLightFire: 18, globalIncByElement: [0, 0.18, 0, 0.18, 0, 0] as const, sourcePenetration: [0, 8, 0, 8, 0, 0] as const, globalFcrPct: 16 },
    [17, 27], '不提供局部物理 %ED，专为多圣环雷火交响构筑设计',
  ),
  mkUniqueV41(
    'v46_uni_5C_shield_herald_aegis', '圣咏纹章盾', 'c5_paladin', ['5C'], ['B'],
    'v41_base_32_herald_shield_exc', 'hell', '地狱第3章憎恨囚牢与全域掉落', 1,
    ['v46_aff_aura_potency', 'v46_aff_dot_mitigation'],
    '额外格挡率 +12%、全元素抗性 +35%，且格挡擦伤挂载异常概率降低 50%',
    {
      localBlockBonus: 0.12,
      resistances: [0, 35, 35, 35, 35, 35] as const,
      blockGrazeStatusMult: 0.50,
    },
    [16, 26], '圣纹盾基础盾击白值低于塔盾，专精抗压防擦伤与光环承托',
  ),
  mkUniqueV41(
    'v46_uni_5C_armor_guardian_templar', '圣堂守护铠', 'c5_paladin', ['5C', '5A', '5B'], ['armor'],
    'v41_base_26_body_armor_eli', 'torment', '苦痛誓约与巴尔追逐暗金池高权掉落', 1,
    ['v41_aff_core_flat_armor', 'v41_aff_core_max_life', 'v46_aff_overcap_regen'],
    '火/冰/电三系最大抗性上限各 +5%（不含毒/魔最大抗与友军光环授权）',
    { maxResBonus: [0, 5, 5, 5, 0, 0] as const, flatArmor: 165 },
    [18, 28], '不含毒/魔最大抗与友军光环授权，与圣殿骑士金甲错位分工',
  ),

  // === 6C Shadow Arts Assassin Uniques (4) ===
  mkUniqueV41(
    'v46_uni_6C_belt_umbral_sash', '幽影缠腰', 'c6_assassin', ['6C'], ['armor'],
    'v41_base_28_belt_exc', 'nightmare', '噩梦第2章影沙遗迹与全域掉落', 0,
    ['v46_aff_fade_conversion', 'v46_aff_bleed_poison_short'],
    '腰带药水受剧毒减疗惩罚减半，且攻击生命偷取 +6%',
    { potionPoisonPenaltyMult: 0.50, lifeLeechPct: 6 },
    [14, 24], '无独立物理减伤词缀，专克剧毒压血与续航断档',
  ),
  mkUniqueV41(
    'v46_uni_6C_claw_crimson_artery', '绯红裂脉爪', 'c6_assassin', ['6C'], ['W'],
    'v41_base_33_shadow_claw_exc', 'hell', '地狱第2章蝮蛇神殿与全域掉落', 1,
    ['v41_aff_local_wep_ias', 'v43_aff_ailment_mag'],
    '局部物理伤害 +65%、附加 +48 物理点伤，主动作命中流血目标必定补挂 1 层剧毒（每次主动作限 1 次）',
    {
      localEd: 0.65,
      localFlat: [48, 0, 0, 0, 0, 0] as const,
      crimsonArteryAutoPoisonOnBleed: true,
      grantedTrigger: {
        effectId: 'proc_catalysis_spore_bloom', hook: 'on_ailment_catalysis', allowedBases: ['W', 'C'],
        personalIcdFrames: 30, groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30,
        independentManaCost: 3, baseChance: 0.70, damageScalar: 160, element: 'poison',
      },
    },
    [17, 27], '不提供暴击伤害加成，专精裂脉流血联动双异常催化',
  ),
  mkUniqueV41(
    'v46_uni_6C_boots_shadow_dancer', '影舞踏风靴', 'c6_assassin', ['6C', '6B'], ['K', 'armor'],
    'v41_base_22_boot_light_eli', 'hell', '地狱第3章库拉斯特哨站与全域掉落', 1,
    ['v41_aff_loop_dodge', 'v46_aff_fade_conversion'],
    '永久敏捷 +24、移动速度 +22%、免疫霜蚀动作减速，且影分身协同伤害 +20%',
    {
      permStats: { dex: 24 },
      moveSpeedPct: 22,
      chillImmune: true,
      shadowCloneDamageInc: 0.20,
    },
    [17, 27], '无独立攻击速度与重甲护甲，专注高敏闪避与分身机动输出',
  ),
  mkUniqueV41(
    'v46_uni_6C_claw_jade_shadow', '翠影噬魂爪', 'c6_assassin', ['6C'], ['W'],
    'v41_base_33_shadow_claw_eli', 'hell', '地狱第5章毁灭王座追逐池与巴尔掉落', 1,
    ['v46_aff_shadow_clone_inc', 'v46_aff_fade_conversion', 'v41_aff_local_wep_ed'],
    '全元素抗性 +30%、独立物理减伤 +8%，且影散减伤转化上限 +5%（仍受全局物理减伤 50% 硬顶约束）',
    {
      resistances: [0, 30, 30, 30, 30, 30] as const,
      physDrPct: 0.08,
      fadePhysDrCapBonusPct: 0.05,
      grantedTrigger: {
        effectId: 'proc_kill_soul_feast', hook: 'on_kill', allowedBases: ['W', 'S', 'B', 'K', 'C'],
        personalIcdFrames: 25, groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25,
        independentManaCost: 0, baseChance: 0.50, damageScalar: 140, element: 'magic',
      },
    },
    [18, 28], '局部攻速低于纯输出暗金爪，提供终局副手全抗与影散硬减伤上限',
  ),

  // === All-Class Hell Anti-DoT Countermeasure Uniques (3, distributed 1 each across C2/C5/C6 for class parity) ===
  mkUniqueV41(
    'v46_uni_all_ring_ember_star', '熔心矮人戒', 'c2_necromancer', ALL_21_MASTERIES, ['armor'],
    'v41_base_30_ring_exc', 'hell', '地狱第1章地下墓穴与全域反持续伤掉落', 0,
    ['v41_aff_core_max_life', 'v41_aff_core_life_regen'],
    '火焰抗性 +35%、最大火抗 +4%，且灼烧熔甲惩罚降低 50%',
    {
      resistances: [0, 35, 0, 0, 0, 0] as const,
      maxResBonus: [0, 4, 0, 0, 0, 0] as const,
      burnArmorMeltMult: 0.50,
    },
    [14, 23], '全职业通用反灼烧熔甲对策戒，不提供进攻增伤词缀',
  ),
  mkUniqueV41(
    'v46_uni_all_amulet_permafrost_ward', '破霜圣护符', 'c5_paladin', ALL_21_MASTERIES, ['armor'],
    'v41_base_29_amulet_exc', 'hell', '地狱第2章古代通道与全域反持续伤掉落', 0,
    ['v41_aff_core_max_life', 'v46_aff_dot_mitigation'],
    '冰冷抗性 +35%、最大冰抗 +4%，且霜蚀动作减速惩罚降低 50%',
    {
      resistances: [0, 0, 35, 0, 0, 0] as const,
      maxResBonus: [0, 0, 4, 0, 0, 0] as const,
      frostbiteSlowRedPct: 50,
    },
    [14, 23], '全职业通用反霜蚀减速护符，放弃项链技能等级换取冰系高压生存',
  ),
  mkUniqueV41(
    'v46_uni_all_belt_coagulate', '凝血圣带', 'c6_assassin', ALL_21_MASTERIES, ['armor'],
    'v41_base_28_belt_eli', 'hell', '地狱第4章火焰之河追逐池与全域掉落', 0,
    ['v41_aff_core_max_life', 'v46_aff_dot_mitigation'],
    '独立物理减伤 +8%、承受流血最大叠层上限 -1（最多叠 3 层），且每秒生命回复 +28',
    {
      physDrPct: 0.08,
      maxBleedStacksDelta: -1,
      lifeRegenPerSec: 28,
    },
    [16, 26], '全职业通用反流血追逐圣带，无施法与攻速词缀',
  ),
]);

export const V46_MONSTER_INFREQUENTS_3: readonly MonsterInfrequentDefinitionV41[] = Object.freeze([
  mkMiV46(
    'v46_mi_2C_oblivion_fetish',
    '特绿·遗忘骑士厄咒骨颅',
    'c2_necromancer',
    '2C',
    'v41_base_31_hex_skull_exc',
    'nightmare',
    '第4章·混沌圣殿遗忘骑士督军固定高权掉落',
    [32, 42],
    ['v46_aff_hex_potency', 'v46_aff_hex_linger'],
    '定向词条：毒与秘法本源穿透 +8%、厄咒强度 +10%，直击击败敌人触发噬魂盛宴',
    {
      sourcePenetration: [0, 0, 0, 0, 8, 8] as const, cursePotencyPct: 0.10,
      grantedTrigger: {
        effectId: 'proc_kill_soul_feast', hook: 'on_kill', allowedBases: ['S', 'W'],
        personalIcdFrames: 25, groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25,
        independentManaCost: 0, baseChance: 0.50, damageScalar: 85, element: 'magic',
      },
    },
    '保留 2 个空词缀位与充沛 FP，可经 W11 直铸补齐抗性或法术平伤',
  ),
  mkMiV46(
    'v46_mi_5C_council_censer',
    '特绿·崔凡克议会圣律权杖',
    'c5_paladin',
    '5C',
    'v41_base_03_scepter_exc',
    'nightmare',
    '第3章·憎恨囚牢议会狂热祭司固定高权掉落',
    [32, 42],
    ['v46_aff_aura_potency', 'v41_aff_loop_resv_eff'],
    '定向词条：魔力保留效率 +8% 且火焰与闪电增伤各 +14%',
    { manaReservationEfficiency: 0.08, globalIncByElement: [0, 0.14, 0, 0.14, 0, 0] as const },
    '保留 2 个空词缀位与高 FP，可继续经 W01/W11 添置圣武技能与施法词缀',
  ),
  mkMiV46(
    'v46_mi_6C_succubus_talon',
    '特绿·世界之石魅魔噬影腕刃',
    'c6_assassin',
    '6C',
    'v41_base_33_shadow_claw_eli',
    'hell',
    '第5章·毁灭王座猩红魅魔女王固定高权掉落',
    [36, 46],
    ['v46_aff_shadow_clone_inc', 'v41_aff_local_wep_ias'],
    '定向词条：影分身协同伤害 +14% 且毒血双异常催化反应 +16%',
    { shadowCloneDamageInc: 0.14, dualAilmentReactionPct: 16 },
    '46 FP 终局影刃爪胚子，保留 2 个空位可直铸影散转化或局部物理 %ED',
  ),
]);

