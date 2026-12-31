/**
 * PerpetualDusk V4.1 · 18 Chapter & Elite Monster Infrequents (MI, 1 per Primary Mastery 1A..8C)
 * Bound to specific Act Bosses / Elite Families with 1 dedicated mastery-directed mechanism seed,
 * full initial FP (28..46), and socket/forge/upgrade/corruption craftability (W01..W10).
 */

import type {
  ClassIdV4,
  DifficultyTierV4,
  EquipmentStatPayloadV41,
} from '../contracts/index.js';
import { V46_MONSTER_INFREQUENTS_3 } from './endgameCatalogV46.js';

export interface MonsterInfrequentDefinitionV41 {
  readonly catalogId: string;
  readonly label: string;
  readonly rarity: 'monster_infrequent';
  readonly classId: ClassIdV4;
  readonly primaryMasteryId: string;
  readonly baseId: string;
  readonly minDifficulty: DifficultyTierV4;
  readonly actAndEliteSource: string;
  readonly initialSockets: 0 | 1;
  readonly miFpRange: readonly [number, number];
  readonly fixedAffixIds: readonly string[];
  readonly mechanismLabel: string;
  readonly mechanismPayload: EquipmentStatPayloadV41;
  readonly targetGainBandPct: readonly [number, number];
  readonly craftBridgeNote: string;
}

function mkMi(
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
    fixedAffixIds,
    mechanismLabel,
    mechanismPayload: Object.freeze(mechanismPayload),
    targetGainBandPct: [14, 26] as const,
    craftBridgeNote,
  });
}

export const ALL_18_MONSTER_INFREQUENTS_V41: readonly MonsterInfrequentDefinitionV41[] = Object.freeze([
  mkMi(
    'v41_mi_1A_stormspire_wand', '特绿·雷脊执政官短杖', 'c1_elementalist', '1A',
    'v41_base_16_wand_exc', 'nightmare', '第2章·雷鸣方尖碑执政官精英固定高权掉落', [32, 42],
    ['v41_aff_loop_global_fcr', 'v41_aff_pen_light'],
    '定向词条：闪电法术平伤 +22 且付费触发蓝耗 -14%',
    { spellAddedFlat: [0, 0, 0, 22, 0, 0] as const, triggerManaCostReductionPct: 14 },
    '保留 2 个空词缀位与高 FP，可继续经 W01 添置主专精软点与法力词缀',
  ),
  mkMi(
    'v41_mi_1B_rimefire_orb', '特绿·霜焰双生聚能球', 'c1_elementalist', '1B',
    'v41_base_18_focus_exc', 'nightmare', '第4章·双极熔炉元素督军固定高权掉落', [30, 40],
    ['v41_aff_loop_mana_shield', 'v41_aff_core_mana_regen'],
    '定向词条：火冰法术增伤 +16% 且冻伤累积 +18%',
    { globalIncByElement: [0, 0.16, 0.16, 0, 0, 0] as const, chillBuildUpPct: 18 },
    '可在工坊打 2 孔嵌独特刻面珠并用 W08 升至精华阶棱镜',
  ),
  mkMi(
    'v41_mi_2A_cryptlord_wand', '特绿·墓王诏令骸骨杖', 'c2_necromancer', '2A',
    'v41_base_16_wand_norm', 'normal', '第1章·王室墓穴唤骨督军固定高权掉落', [28, 36],
    ['v41_aff_sum_command_perm'],
    '定向词条：永久统御 +18 且赋予盟友护卫光环传输',
    { commandPerm: 18, allyAuraAuthorized: true },
    '普通第1章即可刷取的统御桥梁装，支持一路 W08 升阶至终局',
  ),
  mkMi(
    'v41_mi_2B_mirefang_dagger', '特绿·腐沼毒牙骨匕', 'c2_necromancer', '2B',
    'v41_base_05_dagger_exc', 'nightmare', '第3章·腐水祭坛蛇人祭司固定高权掉落', [32, 42],
    ['v41_aff_conv_s2_phys_poison', 'v41_aff_pen_magic_poison'],
    '定向词条：毒素跳伤速度 +20% 与秘法/毒法术平伤 +16',
    { poisonFasterTickPct: 20, spellAddedFlat: [0, 0, 0, 0, 16, 16] as const },
    '拥有充足 FP 可继续定向锻造施法或攻击词缀',
  ),
  mkMi(
    'v41_mi_3A_helios_staff', '特绿·日珥熔核星轨杖', 'c3_astromancer', '3A',
    'v41_base_17_staff_exc', 'nightmare', '第2章·日晷神殿炽阳守卫固定高权掉落', [34, 44],
    ['v41_aff_soft_caster_triad', 'v41_aff_pen_magic_poison'],
    '定向词条：星界热量生成 +18% 且主动散热 +16%',
    { heatGenEfficiencyPct: 18, heatDissipationPct: 16 },
    '打孔后最高支持 3 孔（非灰白品质上限 3 孔）镶嵌高阶红/黄宝石',
  ),
  mkMi(
    'v41_mi_3B_orrery_crown', '特绿·天体仪先知冠', 'c3_astromancer', '3B',
    'v41_base_25_spirit_crown_eli', 'hell', '第4章·星界断层司辰先知固定高权掉落', [36, 46],
    ['v41_aff_loop_global_fcr', 'v41_aff_core_max_mana'],
    '定向词条：星界热量生成 +18%、秘法法术平伤 +24 且秘法穿透 +6%',
    { heatGenEfficiencyPct: 18, spellAddedFlat: [0, 0, 0, 0, 0, 24] as const, sourcePenetration: [0, 0, 0, 0, 0, 6] as const },
    '精华底材满 46 锻造潜能上限，折磨难度掉落还可自然携带单条 ★T0 词缀',
  ),
  mkMi(
    'v41_mi_crimson_cleaver', '特绿·渴血断界斧', 'c4_bloodsworn', '4A',
    'v41_base_02_waraxe_norm', 'normal', '第2章·鲜血沙场屠戮者精英固定高权掉落', [28, 38],
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias'],
    '定向词条：流血异常强度 +20%、每秒恢复 8 点生命，招架成功触发裂刃反击',
    {
      ailmentMagnitudePct: 20, lifeRegenPerSec: 8,
      grantedTrigger: {
        effectId: 'proc_parry_riposte', hook: 'on_parry', allowedBases: ['W'],
        personalIcdFrames: 15, groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15,
        independentManaCost: 0, baseChance: 0.60, damageScalar: 65, element: 'phys',
      },
    },
    '开荒近战双持高权特绿，可经 W01 补局部物理平伤并经 W08 升阶',
  ),
  mkMi(
    'v41_mi_4B_penitent_targe', '特绿·苦修烙印纹章盾', 'c4_bloodsworn', '4B',
    'v41_base_20_shield_round_exc', 'nightmare', '第4章·灰烬修道院苦修士固定高权掉落', [32, 42],
    ['v41_aff_local_shield_ed', 'v41_aff_local_shield_block'],
    '定向词条：自燃抽血减免 +16% 且格挡回血 +26',
    { selfBurnDrainReductionPct: 16, onBlockHealFlat: 26 },
    '兼顾盾击白值与自燃循环缓冲，可继续锻造火抗上限词缀',
  ),
  mkMi(
    'v41_mi_4C_colossus_maul', '特绿·崩山巨神战槌', 'c4_bloodsworn', '4C',
    'v41_base_07_maul_eli', 'hell', '第5章·远古冰窟巨神兵精英固定高权掉落', [36, 46],
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_flat_phys'],
    '定向词条：本源物理穿透 +10% 且独立物理减伤 +5%',
    { sourcePenetration: [10, 0, 0, 0, 0, 0] as const, physDrPct: 0.05 },
    '46 FP 终局重锤胚子，腐化突破局部 %ED 上限极高',
  ),
  mkMi(
    'v41_mi_5A_cantor_scepter', '特绿·圣咏大主教权杖', 'c5_paladin', '5A',
    'v41_base_03_scepter_exc', 'nightmare', '第3章·高阶议会大主教固定高权掉落', [32, 42],
    ['v41_aff_soft_martial_triad', 'v41_aff_loop_resv_eff'],
    '定向词条：光环魔力保留效率 +10% 且闪电/秘法增伤 +15%',
    { manaReservationEfficiency: 0.10, globalIncByElement: [0, 0, 0, 0.15, 0, 0.15] as const },
    '连同基底隐式共提供可观保留效率，剩余词缀位可锻造局部攻速',
  ),
  mkMi(
    'v41_mi_5B_aegis_bulwark', '特绿·不破圣城重塔盾', 'c5_paladin', '5B',
    'v41_base_21_shield_tower_eli', 'hell', '第4章·圣城回廊铁卫统领固定高权掉落', [36, 46],
    ['v41_aff_local_shield_ed', 'v41_aff_local_shield_ias'],
    '定向词条：盾击附加 +32 局部物理伤且格挡回血 +34',
    { localFlat: [32, 0, 0, 0, 0, 0] as const, onBlockHealFlat: 34 },
    '圣盾裁决空手或单手持盾高上限可锻造盾牌底材',
  ),
  mkMi(
    'v41_mi_6A_nightblade_claw', '特绿·影织机关战爪', 'c6_assassin', '6A',
    'v41_base_04_claw_exc', 'nightmare', '第3章·影宗哨站机关师固定高权掉落', [32, 42],
    ['v41_aff_con_deploy_speed', 'v41_aff_local_wep_ias'],
    '定向词条：陷阱机关容量 +1 且机关伤害 +16%',
    { constructCapBonus: 1, fieldAndConstructInc: 0.16 },
    '双持两把特绿爪可叠加部署速度并用 W01 补齐暴击与转毒词缀',
  ),
  mkMi(
    'v41_mi_phoenix_greaves', '特绿·涅槃陨铁战靴', 'c6_assassin', '6B',
    'v41_base_23_boot_iron_exc', 'nightmare', '第4章·熔火武库炎魔督军固定高权掉落', [32, 42],
    ['v41_aff_local_boot_ed', 'v41_aff_local_boot_ias'],
    '定向词条：战靴局部火焰平伤 +34 且移速 +14%',
    { localFlat: [0, 34, 0, 0, 0, 0] as const, moveSpeedPct: 14 },
    '可与《涅槃武道三件套》无冲突组合，经 W08 升精华阶解锁 3 孔上限',
  ),
  mkMi(
    'v41_mi_7A_hawkwind_bow', '特绿·疾鹰裂风长弓', 'c7_ranger', '7A',
    'v41_base_09_bow_exc', 'nightmare', '第1章·荒野高地鹰眼猎首固定高权掉落', [32, 42],
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_ias'],
    '定向词条：远程投射物速度 +22% 且局部冰冷点伤 +30',
    { projectileSpeedPct: 22, localFlat: [0, 0, 30, 0, 0, 0] as const },
    '高 FP 长弓胚子，可继续添置暴击与物理转冰词缀',
  ),
  mkMi(
    'v41_mi_7B_cyclone_hatchet', '特绿·旋风折返飞斧', 'c7_ranger', '7B',
    'v41_base_15_throw_axe_exc', 'nightmare', '第5章·凛风冰原狂斧氏族固定高权掉落', [32, 42],
    ['v41_aff_local_wep_ed', 'v41_aff_local_wep_crit'],
    '定向词条：回旋弹道提速 +20% 且物理/闪电穿透 +6%',
    { projectileSpeedPct: 20, sourcePenetration: [6, 0, 0, 6, 0, 0] as const },
    '裂变投掷核心可锻造飞斧，支持双持同款或配《朔风双子折返刃》',
  ),
  mkMi(
    'v41_mi_8A_stormroot_club', '特绿·雷根古树长杖', 'c8_druid', '8A',
    'v41_base_17_staff_norm', 'normal', '第3章·古树神庙风暴树妖固定高权掉落', [28, 38],
    ['v41_aff_soft_wild_duad', 'v41_aff_loop_global_fcr'],
    '定向词条：自然风暴领域伤害 +18% 且固定回蓝 +2.6/s',
    { fieldAndConstructInc: 0.18, manaRegenPerSec: 2.6 },
    '普通第3章稳定产出的自然法系特绿，支持跨难度升阶',
  ),
  mkMi(
    'v41_mi_8B_werewolf_crest', '特绿·苍狼嗜血兽骨冠', 'c8_druid', '8B',
    'v41_base_25_spirit_crown_exc', 'nightmare', '第2章·血月荒原狼人首领固定高权掉落', [34, 44],
    ['v41_aff_body_claw_scale', 'v41_aff_body_claw_flat_phys'],
    '定向词条：兽爪身体基础倍率 +28% 且全局攻速 +10%',
    { clawBodyScale: 0.28, globalIasPct: 10 },
    '连同灵契冠基底隐式与显式词缀可叠高额 BodyScale，专门服务 C 基础动作',
  ),
  mkMi(
    'v41_mi_8C_totem_amulet', '特绿·荒野群灵护符', 'c8_druid', '8C',
    'v41_base_29_amulet_eli', 'hell', '第1章·先祖密林万兽祭司固定高权掉落', [36, 46],
    ['v41_aff_sum_command_perm', 'v41_aff_soft_wild_duad'],
    '定向词条：永久统御 +20 且全元素抗性 +12%',
    { commandPerm: 20, resistances: [0, 12, 12, 12, 12, 12] as const },
    '46 FP 项链特绿，可继续锻造最大生命与传承软点词缀',
  ),
  ...V46_MONSTER_INFREQUENTS_3,
]);
export const ALL_21_MONSTER_INFREQUENTS_V46 = ALL_18_MONSTER_INFREQUENTS_V41;
