/**
 * PerpetualDusk V4.2 · 20 Ancient Waypoints Single-Source Data Table (A1–A5, 4 per Act)
 * Explicit 3-difficulty levels, stage keys, noImmuneElements, 18 MI bindings & specialty biases.
 */

import type { ElementV4, WaypointV42 } from '../contracts/index.js';
import type {
  WaypointActV42,
  WaypointDifficultyV42,
  WaypointSpecialtyBiasV42,
  WaypointZoneTypeV42,
} from './endgameRealmsDataV42.js';

export interface WaypointNamedTargetV42 {
  readonly name: string;
  readonly monsterId: string;
  readonly miCatalogId: string;
  readonly masteryId: string;
  readonly isBossTarget?: boolean;
}

export interface WaypointBossSpecV42 {
  readonly bossId: string;
  readonly spriteKey: string;
  readonly name: string;
  readonly kind: 'act_boss' | 'keywarden' | 'council_boss';
  readonly actBossNum?: WaypointActV42;
  readonly miCatalogId?: string;
}

export interface WaypointBossMaterialDropV42 {
  readonly kind: 'key' | 'essence';
  readonly materialId: 'terror' | 'hate' | 'destruction' | 'twisted' | 'charged' | 'burning' | 'festering';
  readonly minDifficulty: WaypointDifficultyV42;
  readonly baseChance: number;
  readonly maxPlayersChance?: number;
  readonly label: string;
}

export interface WaypointCatalogEntryV42 extends WaypointV42 {
  /** Legacy compatibility alias matching waypointId */
  readonly id: string;
  /** Legacy compatibility alias matching label */
  readonly name: string;
  readonly depth: number;
  readonly type: WaypointZoneTypeV42;
  readonly tag: string;
  readonly mod: string;
  readonly namedTargets: readonly WaypointNamedTargetV42[];
  readonly namedMiCatalogIds: readonly string[];
  readonly boss: WaypointBossSpecV42 | null;
  readonly wavePackSize?: number;
  readonly xpMult: number;
  readonly specialtySummary: string;
  readonly specialtyBias: WaypointSpecialtyBiasV42;
  readonly allowG4GemInHell?: boolean;
  readonly bossMaterialDrop: WaypointBossMaterialDropV42 | null;
  readonly guaranteedEmbers: number;
}

interface WaypointExtraV42 {
  readonly tag: string;
  readonly mod: string;
  readonly specialtySummary: string;
  readonly specialtyBias?: WaypointSpecialtyBiasV42;
  readonly allowG4GemInHell?: boolean;
  readonly namedTargets?: readonly WaypointNamedTargetV42[];
  readonly boss?: WaypointBossSpecV42 | null;
  readonly wavePackSize?: number;
  readonly xpMult?: number;
  readonly bossMaterialDrop?: WaypointBossMaterialDropV42 | null;
  readonly guaranteedEmbers?: number;
}

function mkWp(
  waypointId: string,
  act: WaypointActV42,
  depth: number,
  type: WaypointZoneTypeV42,
  label: string,
  levels: readonly [number, number, number],
  stageKey: string,
  noImmuneElements: readonly ElementV4[],
  monsterIds: readonly string[],
  x: WaypointExtraV42,
): WaypointCatalogEntryV42 {
  const namedTargets = Object.freeze((x.namedTargets ?? []).map((t) => Object.freeze({ ...t })));
  return Object.freeze({
    id: waypointId,
    waypointId,
    act,
    depth,
    type,
    name: label,
    label,
    stageKey,
    levels: Object.freeze({ normal: levels[0], nightmare: levels[1], hell: levels[2] }),
    noImmuneElements: Object.freeze([...noImmuneElements]),
    monsterIds: Object.freeze([...monsterIds]),
    tag: x.tag,
    mod: x.mod,
    namedTargets,
    namedMiCatalogIds: Object.freeze(namedTargets.map((t) => t.miCatalogId)),
    boss: x.boss ? Object.freeze({ ...x.boss }) : null,
    wavePackSize: x.wavePackSize,
    xpMult: x.xpMult ?? 1,
    specialtySummary: x.specialtySummary,
    specialtyBias: Object.freeze({ ...(x.specialtyBias ?? {}) }),
    allowG4GemInHell: x.allowG4GemInHell,
    bossMaterialDrop: x.bossMaterialDrop ? Object.freeze({ ...x.bossMaterialDrop }) : null,
    guaranteedEmbers: x.guaranteedEmbers ?? 0,
  });
}

export const WAYPOINT_HUNT_ZONES_V42: readonly WaypointCatalogEntryV42[] = Object.freeze([
  // Act 1
  mkWp('wp_a1_pit', 1, 1, 'tz', '泰摩高地·地穴', [7, 36, 85], '1', ['light', 'poison', 'phys'], ['a1_fallen_imp', 'a1_goatman_brute'], {
    tag: '7A 疾鹰长弓 / 多孔底材×1.8', mod: '泰摩高地深层洞窟 · 地狱85级区 · 多孔灰白底材高权',
    specialtySummary: '多孔灰白底材 ×1.8', specialtyBias: { baseSocketedWeightMult: 1.8 },
    namedTargets: [{ name: '鹰眼猎首', monsterId: 'a1_goatman_brute', miCatalogId: 'v41_mi_7A_hawkwind_bow', masteryId: '7A' }],
  }),
  mkWp('wp_a1_crypt', 1, 2, 'elite', '先祖密林·王室墓穴', [9, 37, 68], 'stage_a1_catacombs', ['fire', 'magic'], ['a1_plague_ghoul', 'a1_abbey_hexer'], {
    tag: '2A/8C 双特绿 / 小圣物×2.0', mod: '王室地宫双冠名精英 · 1格小圣物权重倍增',
    specialtySummary: '1 格小圣物 ×2.0', specialtyBias: { relicWeightMult: 2, relicFilter: 'small_only' },
    namedTargets: [
      { name: '唤骨督军', monsterId: 'a1_plague_ghoul', miCatalogId: 'v41_mi_2A_cryptlord_wand', masteryId: '2A' },
      { name: '万兽祭司', monsterId: 'a1_abbey_hexer', miCatalogId: 'v41_mi_8C_totem_amulet', masteryId: '8C' },
    ],
  }),
  mkWp('wp_a1_countess', 1, 2, 'rune', '遗忘高塔·女伯爵', [7, 37, 72], 'stage_a1_catacombs', ['phys', 'light', 'magic'], ['a1_abbey_hexer', 'a1_corrupt_archer'], {
    tag: '符文双抽×2.4 / 恐惧钥', mod: '高塔第五层符文密室 · 独立符文双抽(R01-R18) · 地狱产恐惧之钥',
    specialtySummary: '独立符文双抽 ×2.4（附加抽封顶 R18）', specialtyBias: { runeMult: 2.4, runeMaxOrd: 18, extraRuneRoll: true },
    boss: { bossId: 'boss_mini_countess', spriteKey: 'boss_mini_countess', name: '血腥女伯爵', kind: 'keywarden' },
    bossMaterialDrop: { kind: 'key', materialId: 'terror', minDifficulty: 'hell', baseChance: 0.12, maxPlayersChance: 0.2, label: '恐惧之钥' },
  }),
  mkWp('wp_a1_andariel', 1, 3, 'boss', '地下墓穴·安达利尔', [10, 38, 75], 'stage_a1_catacombs', ['fire'], ['a1_plague_ghoul', 'a1_spear_rogue'], {
    tag: '首饰暗金×2.2 / 扭曲精华', mod: '修道院底层魔神 · 火抗-50%弱点 · 地狱产扭曲精华',
    specialtySummary: '戒/链暗金与套装 ×2.2', specialtyBias: { uniqueSetMult: 2.2, preferCategories: ['ring', 'amulet'] },
    boss: { bossId: 'boss_act1_andariel', spriteKey: 'boss_act1_andariel', name: '痛苦女王·安达利尔', kind: 'act_boss', actBossNum: 1 },
    bossMaterialDrop: { kind: 'essence', materialId: 'twisted', minDifficulty: 'hell', baseChance: 0.25, label: '扭曲精华' },
  }),

  // Act 2
  mkWp('wp_a2_tunnels', 2, 4, 'tz', '遗失古城·古代通道', [13, 42, 85], 'stage_a2_arcane_tomb', ['cold', 'phys'], ['a2_unraveler_mage', 'a2_scarab_vanguard'], {
    tag: '1A 雷脊短杖 / TC87底材×1.85', mod: '遗失古城地下密道 · 地狱85级区 · 专产TC87精华底材',
    specialtySummary: 'TC87 精华底材 ×1.85', specialtyBias: { baseSocketedWeightMult: 1.85 },
    namedTargets: [{ name: '雷鸣执政官', monsterId: 'a2_unraveler_mage', miCatalogId: 'v41_mi_1A_stormspire_wand', masteryId: '1A' }],
  }),
  mkWp('wp_a2_sun_arena', 2, 5, 'elite', '血月沙场·蝮蛇神殿', [15, 43, 79], '2', ['fire', 'poison'], ['a2_claw_viper', 'a2_slinger_cat'], {
    tag: '4A/8B 双特绿 / 碎块×1.8', mod: '血月沙场双冠名精英 · 铁匠碎块高权产出',
    specialtySummary: '铁匠碎块 ×1.8', specialtyBias: { shardMult: 1.8 },
    namedTargets: [
      { name: '血场屠戮者', monsterId: 'a2_claw_viper', miCatalogId: 'v41_mi_crimson_cleaver', masteryId: '4A' },
      { name: '血月狼王', monsterId: 'a2_slinger_cat', miCatalogId: 'v41_mi_8B_werewolf_crest', masteryId: '8B' },
    ],
  }),
  mkWp('wp_a2_arcane', 2, 5, 'rune', '神秘避难所·星轨回廊', [15, 44, 79], 'stage_a2_arcane_tomb', ['fire', 'cold', 'light'], ['a2_unraveler_mage', 'a2_slinger_cat'], {
    tag: '3A 星轨杖 / 粉尘×2.2 / 憎恨钥', mod: '虚空星图回廊 · 赫拉森召唤者兼任3A · 地狱产憎恨之钥',
    specialtySummary: '粉尘 ×2.2、宝珠 ×1.8', specialtyBias: { dustMult: 2.2, jewelWeightMult: 1.8 },
    namedTargets: [{ name: '赫拉森召唤者', monsterId: 'a2_unraveler_mage', miCatalogId: 'v41_mi_3A_helios_staff', masteryId: '3A', isBossTarget: true }],
    boss: { bossId: 'boss_mini_summoner', spriteKey: 'boss_mini_summoner', name: '赫拉森召唤者', kind: 'keywarden', miCatalogId: 'v41_mi_3A_helios_staff' },
    bossMaterialDrop: { kind: 'key', materialId: 'hate', minDifficulty: 'hell', baseChance: 0.12, maxPlayersChance: 0.2, label: '憎恨之钥' },
  }),
  mkWp('wp_a2_duriel', 2, 6, 'boss', '塔·拉夏古墓·督瑞尔', [16, 44, 80], 'stage_a2_arcane_tomb', ['fire', 'light'], ['a2_scarab_vanguard', 'a2_unraveler_mage'], {
    tag: '重甲盾靴×1.9 / 充能精华', mod: '真实古墓密室 · 重甲/盾/靴暗金与宝珠高权 · 地狱产充能精华',
    specialtySummary: '重甲/盾/靴暗金与宝珠 ×1.9', specialtyBias: { uniqueSetMult: 1.9, jewelWeightMult: 1.5, preferCategories: ['armor', 'shield', 'boots'] },
    boss: { bossId: 'boss_act2_duriel', spriteKey: 'boss_act2_duriel', name: '痛苦之王·督瑞尔', kind: 'act_boss', actBossNum: 2 },
    bossMaterialDrop: { kind: 'essence', materialId: 'charged', minDifficulty: 'hell', baseChance: 0.25, label: '充能精华' },
  }),

  // Act 3
  mkWp('wp_a3_flayer_mire', 3, 7, 'elite', '剥皮腐沼·古树神庙', [21, 46, 84], 'stage_a3_durance_temple', ['fire', 'cold'], ['a3_blowgun_fetish', 'a3_zakarum_hierophant'], {
    tag: '2B/8A 双特绿 / 宝石×2.5(地狱G4)', mod: '每波6只高频怪群 · 双冠名精英 · 宝石×2.5且地狱开放G4完美宝石',
    specialtySummary: '宝石 ×2.5（地狱掉 G4）与小护符', specialtyBias: { gemMult: 2.5, relicWeightMult: 1.4, relicFilter: 'small_only' },
    allowG4GemInHell: true, wavePackSize: 6,
    namedTargets: [
      { name: '腐水祭司', monsterId: 'a3_zakarum_hierophant', miCatalogId: 'v41_mi_2B_mirefang_dagger', masteryId: '2B' },
      { name: '风暴树妖', monsterId: 'a3_blowgun_fetish', miCatalogId: 'v41_mi_8A_stormroot_club', masteryId: '8A' },
    ],
  }),
  mkWp('wp_a3_kurast_outpost', 3, 8, 'tz', '库拉斯特·影宗哨站', [19, 47, 85], '3', ['phys', 'poison', 'cold'], ['a3_stygian_mauler', 'a3_blowgun_fetish'], {
    tag: '6A 影织战爪 / 爪弓暗金与机关圣板', mod: '库拉斯特外围哨站 · 地狱85级区 · 爪/弓弩/飞刀暗金与机关狂猎圣板',
    specialtySummary: '爪/弓弩/飞刀暗金与机关/狂猎圣板',
    specialtyBias: { uniqueSetMult: 1.6, preferCategories: ['claw', 'bow', 'crossbow', 'throwing'], relicWeightMult: 1.6, relicFilter: 'summon_construct_only' },
    namedTargets: [{ name: '影宗机关师', monsterId: 'a3_stygian_mauler', miCatalogId: 'v41_mi_6A_nightblade_claw', masteryId: '6A' }],
  }),
  mkWp('wp_a3_travincal', 3, 8, 'rune', '崔凡克·高阶议会', [20, 48, 83], 'stage_a3_durance_temple', ['cold', 'phys'], ['a3_council_zealot', 'a3_zakarum_hierophant'], {
    tag: '5A 圣咏权杖 / 金币×3.2 / 高符×1.9', mod: '撒卡兰姆评议会祭坛 · 高阶大主教兼任5A · 金币/高符/圣物板高权',
    specialtySummary: '金币 ×3.2、高符 ×1.9、圣物板 ×1.8', specialtyBias: { goldMult: 3.2, runeMult: 1.9, relicWeightMult: 1.8, relicFilter: 'all' },
    namedTargets: [{ name: '高阶大主教', monsterId: 'a3_council_zealot', miCatalogId: 'v41_mi_5A_cantor_scepter', masteryId: '5A', isBossTarget: true }],
    boss: { bossId: 'boss_mini_high_priest', spriteKey: 'boss_council_high_priest', name: '高阶大主教', kind: 'council_boss', miCatalogId: 'v41_mi_5A_cantor_scepter' },
  }),
  mkWp('wp_a3_mephisto', 3, 9, 'boss', '憎恨囚牢·墨菲斯托', [22, 49, 84], 'stage_a3_durance_temple', ['fire', 'phys'], ['a3_council_zealot', 'a3_stygian_mauler'], {
    tag: '5C 圣律权杖 / 日用暗金与21套绿装×2.1', mod: '憎恨三层冥河宝库 · 议会狂热祭司5C特绿 · 日用暗金与21套职业绿装核心产地',
    specialtySummary: '日用暗金与 21 套职业绿装 ×2.1', specialtyBias: { uniqueSetMult: 2.1 },
    namedTargets: [{ name: '议会狂热祭司', monsterId: 'a3_council_zealot', miCatalogId: 'v46_mi_5C_council_censer', masteryId: '5C' }],
    boss: { bossId: 'boss_act3_mephisto', spriteKey: 'boss_act3_mephisto', name: '憎恨之王·墨菲斯托', kind: 'act_boss', actBossNum: 3 },
  }),

  // Act 4
  mkWp('wp_a4_sanctum_cloister', 4, 10, 'tz', '灰烬修道院·圣城回廊', [24, 51, 85], 'stage_a4_hellforge_sanctum', ['magic', 'poison', 'light'], ['a4_doom_knight', 'a4_oblivion_knight'], {
    tag: '4B/5B 双特绿 / 盾盔甲暗金×1.85', mod: '灰烬修道院圣城回廊 · 地狱85级区 · 双冠名精英与盾盔胸甲暗金高权',
    specialtySummary: '盾/重盔/胸甲暗金 ×1.85', specialtyBias: { uniqueSetMult: 1.85, preferCategories: ['shield', 'helm', 'armor'] },
    namedTargets: [
      { name: '灰烬苦修士', monsterId: 'a4_doom_knight', miCatalogId: 'v41_mi_4B_penitent_targe', masteryId: '4B' },
      { name: '铁卫统领', monsterId: 'a4_oblivion_knight', miCatalogId: 'v41_mi_5B_aegis_bulwark', masteryId: '5B' },
    ],
  }),
  mkWp('wp_a4_astral_plains', 4, 11, 'tz', '绝望平原·星界断层', [25, 52, 85], '4', ['fire', 'cold', 'phys'], ['a4_burning_soul', 'a4_oblivion_knight'], {
    tag: '3B 天体仪冠 / 18刻面宝珠×2.6', mod: '绝望平原星界断层 · 地狱85级区 · 18颗暗金刻面宝珠权重×2.6',
    specialtySummary: '18 颗暗金刻面宝珠 ×2.6', specialtyBias: { facetWeightMult: 2.6, jewelWeightMult: 1.6 },
    namedTargets: [{ name: '司辰先知', monsterId: 'a4_oblivion_knight', miCatalogId: 'v41_mi_3B_orrery_crown', masteryId: '3B' }],
  }),
  mkWp('wp_a4_river', 4, 11, 'rune', '火焰之河·地狱熔炉', [26, 53, 85], 'stage_a4_hellforge_sanctum', ['cold'], ['a4_venom_pitlord', 'a4_doom_knight'], {
    tag: '1B/6B 双特绿 / 碎块×2.5 / 高符×1.6', mod: '地狱铁砧熔岩裂隙 · 双熔炉督军 · 碎块/高符/余烬共鸣',
    specialtySummary: '碎块 ×2.5、高符 ×1.6、余烬', specialtyBias: { shardMult: 2.5, runeMult: 1.6 },
    namedTargets: [
      { name: '霜焰熔炉督军', monsterId: 'a4_venom_pitlord', miCatalogId: 'v41_mi_1B_rimefire_orb', masteryId: '1B' },
      { name: '炎魔武库督军', monsterId: 'a4_doom_knight', miCatalogId: 'v41_mi_phoenix_greaves', masteryId: '6B' },
    ],
  }),
  mkWp('wp_a4_diablo', 4, 12, 'boss', '混沌圣殿·恐惧魔君', [28, 54, 85], 'stage_a4_hellforge_sanctum', ['cold', 'magic'], ['a4_oblivion_knight', 'a4_venom_pitlord'], {
    tag: '2C 厄咒骨颅 / TC87武甲暗金×2.0 / 燃烧精华', mod: '五封印混沌圣殿 · 遗忘骑士督军2C特绿 · TC87武器/胸甲暗金 · 地狱产燃烧精华',
    specialtySummary: 'TC87 武器/胸甲暗金 ×2.0', specialtyBias: { uniqueSetMult: 2, preferCategories: ['weapon', 'armor'] },
    namedTargets: [{ name: '遗忘骑士督军', monsterId: 'a4_oblivion_knight', miCatalogId: 'v46_mi_2C_oblivion_fetish', masteryId: '2C' }],
    boss: { bossId: 'boss_act4_diablo', spriteKey: 'boss_act4_diablo', name: '深渊之主·恐惧魔君', kind: 'act_boss', actBossNum: 4 },
    bossMaterialDrop: { kind: 'essence', materialId: 'burning', minDifficulty: 'hell', baseChance: 0.25, label: '燃烧精华' },
  }),

  // Act 5
  mkWp('wp_a5_ancients_cavern', 5, 13, 'tz', '凛风冰河·远古冰窟', [30, 56, 85], 'stage_a5_glacial_worldstone', ['fire', 'light'], ['a5_frenzy_minotaur', 'a5_bone_javazon'], {
    tag: '4C/7B 双特绿 / 重兵投掷×2.0', mod: '凛风冰河远古冰窟 · 地狱85级区 · 精华双手重兵与投掷专武高权',
    specialtySummary: '精华双手重兵与投掷专武 ×2.0', specialtyBias: { uniqueSetMult: 2, preferCategories: ['two_handed', 'throwing'] },
    namedTargets: [
      { name: '巨神兵督军', monsterId: 'a5_frenzy_minotaur', miCatalogId: 'v41_mi_4C_colossus_maul', masteryId: '4C' },
      { name: '狂斧氏族长', monsterId: 'a5_bone_javazon', miCatalogId: 'v41_mi_7B_cyclone_hatchet', masteryId: '7B' },
    ],
  }),
  mkWp('wp_a5_nihlathak', 5, 14, 'elite', '痛苦之厅·尼拉塞克', [32, 57, 85], 'stage_a5_glacial_worldstone', ['fire', 'light'], ['a5_succubus_siren', 'a5_bone_javazon'], {
    tag: '技能圣板×2.5 / 毁灭钥', mod: '塞斯切隆神殿底层 · 三大职业技能圣板×2.5 · 地狱产毁灭之钥',
    specialtySummary: '三大职业技能圣板 ×2.5', specialtyBias: { relicWeightMult: 2.5, relicFilter: 'skiller_only' },
    boss: { bossId: 'boss_mini_nihlathak', spriteKey: 'boss_mini_nihlathak', name: '尼拉塞克', kind: 'keywarden' },
    bossMaterialDrop: { kind: 'key', materialId: 'destruction', minDifficulty: 'hell', baseChance: 0.14, maxPlayersChance: 0.22, label: '毁灭之钥' },
  }),
  mkWp('wp_a5_worldstone', 5, 14, 'tz', '世界之石·毁灭王座', [33, 58, 85], '5', ['magic'], ['a5_frenzy_minotaur', 'a5_succubus_siren', 'a5_hellfire_imp'], {
    tag: '6C 噬影腕刃 / 经验×1.55 / 全99底材冲99圣地', mod: '毁灭王座前厅 · 猩红魅魔女王6C特绿 · 基础经验×1.55 · 全99底材与高符无偏置全开',
    specialtySummary: '基础经验 ×1.55；全 99 底材与高符无偏置全开', xpMult: 1.55,
    namedTargets: [{ name: '猩红魅魔女王', monsterId: 'a5_succubus_siren', miCatalogId: 'v46_mi_6C_succubus_talon', masteryId: '6C' }],
  }),
  mkWp('wp_a5_baal', 5, 15, 'boss', '世界之石大殿·巴尔', [34, 59, 85], 'stage_a5_glacial_worldstone', ['phys', 'light'], ['a5_hellfire_imp', 'a5_frenzy_minotaur'], {
    tag: '高阶暗金×1.6 / 必掉余烬+1 / 腐败精华', mod: '世界之石核心 · 高阶圣杯暗金与必掉世界石余烬+1 · 地狱产腐败精华',
    specialtySummary: '高阶圣杯暗金 ×1.6（追逐暗金权重×2）', specialtyBias: { uniqueSetMult: 1.6, preferChaseUniques: true },
    boss: { bossId: 'boss_act5_baal', spriteKey: 'boss_act5_baal', name: '毁灭之王·巴尔', kind: 'act_boss', actBossNum: 5 },
    bossMaterialDrop: { kind: 'essence', materialId: 'festering', minDifficulty: 'hell', baseChance: 0.25, label: '腐败精华' },
    guaranteedEmbers: 1,
  }),
]);
