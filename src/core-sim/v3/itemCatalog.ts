/**
 * PerpetualDusk V3 · S4 Fixed Content Catalog, 397 Grail Collection Registry, 10 Orange Craft Recipes & Legacy ID Disposition
 * (`src/core-sim/v3/itemCatalog.ts`)
 *
 * Implements S0.5 (`docs/v3/CATALOG.md`), `BUILD_V3_ITEMIZATION.md` (Q13–Q32, Q66, Q81–Q83, Q135), and `ECONOMY.md`:
 *  - `136` Ordinary Uniques (`U01–64` bound to `uniques.json[0..63]` IDs/names + `64` Route `G/K1/K2/D` + `U65–72`)
 *  - `3` Endgame Despair Relics (`uniq_wt3_reaper_blade`, `uniq_wt3_tragoul_crown`, `uniq_wt3_nephalem_ring`)
 *  - `30` Sets (`16` Primary Route Sets × 4 = `64` pieces + `14` Covenant Sets × 3 = `42` pieces -> `106` set pieces + `74` set bonuses)
 *  - `34` Monster Infrequents (`16 MF` + `8 MX` + `5 MB` bound to legacy 5-act boss IDs + `5 ME`)
 *  - `33` Runes (`rune_01_el`..`rune_33_zod` cyclic single-socket effect) + `72` Runewords (`N01–20`, `R01–32`, `E01–20`)
 *  - `40` Fixed Jewels (`J01–12` stat, `J13–18` facets `30/12` cap, `J19–28` conversions, `J29–40` `12` keystones) + `36` Random Jewel Pool
 *  - `3` Charm Sizes (`1x1` Small, `1x2` Large, `1x3` Grand) + `6` Fixed Sunder Charms (`charm.sunder_phys`..`charm.sunder_magic`)
 *  - `10` Orange Crafted Recipes (`ECONOMY.md` lines 39–45)
 *  - Exact `397` Fixed Grail Collection Keys (`64 + 250 + 34 + 9 + 40 = 397`, 5 pairwise-disjoint volumes)
 *  - Complete Legacy V2 ID Disposition Table (`374` legacy IDs -> `109` retained_rebound + `265` retired_replaced)
 *
 * Zero-DOM pure TypeScript module.
 */

import { compareCodePointsV3 } from './cryptoSha256';
import {
  AFFIX_BY_ID_V3,
  AffixEntrySpecV3,
  ALL_AFFIX_ENTRIES_V3,
  BASE_TIER_MIN_ILVL_V3,
  buildS4AffixAndProcDefinitionsV3,
  EssenceMaterialKeyV3,
} from './itemAffixPool';
import {
  ALL_ROUTE_KEYS_V3,
  BASE_FAMILY_SPECS_V3,
  buildAll144BaseDefinitionsV3,
  buildMasteryRouteSkillDefinitionsV3,
  ROUTE_KITS_V3,
  RouteKeyV3,
  RouteShorthandV3,
} from './masteryRoutes';
import { buildPairKeystoneDefinitionsV3 } from './pairKeystones';
import { validateAndCompileDefinitionsV3, DefinitionRegistryV3 } from './definitions';
import {
  ConditionNodeV3,
  DefinitionV3,
  EffectOpV3,
  EffectScopeV3,
  EffectSpecV3,
  EffectUnitV3,
  ELEMENT_ORDER_V3,
  ElementV3,
  V3_CONTENT_REV_S4,
} from './types';

export type AcquisitionStageV3 = 'N' | 'M' | 'H' | 'E';

export const STAGE_MIN_BASE_TIER_V3: Readonly<Record<AcquisitionStageV3, 1 | 2 | 3>> = {
  N: 1,
  M: 2,
  H: 3,
  E: 3,
};

export const STAGE_MIN_ILVL_V3: Readonly<Record<AcquisitionStageV3, number>> = {
  N: 1,
  M: 32,
  H: 64,
  E: 85,
};

/**
 * Resolves the concrete base ID (`bXX.1|2|3`) for a fixed catalog item dropped/created at `sourceIlvl`
 * per CATALOG.md line 3: "固定件取来源允许的最高底阶，不要求同款每阶收集".
 */
export function resolveFixedItemBaseIdForSourceIlvlV3(
  familyCode: string,
  minStage: AcquisitionStageV3,
  sourceIlvl: number
): string {
  const minTier = STAGE_MIN_BASE_TIER_V3[minStage];
  const maxAllowedByIlvl: 1 | 2 | 3 =
    sourceIlvl >= BASE_TIER_MIN_ILVL_V3[3]
      ? 3
      : sourceIlvl >= BASE_TIER_MIN_ILVL_V3[2]
        ? 2
        : 1;
  const finalTier = Math.max(minTier, maxAllowedByIlvl) as 1 | 2 | 3;
  return `${familyCode}.${finalTier}`;
}

function mkEff(
  sourceId: string,
  suffix: string,
  key: string,
  op: EffectOpV3,
  value: number,
  unit: EffectUnitV3,
  scope: EffectScopeV3 = 'self',
  extra: Partial<EffectSpecV3> = {}
): EffectSpecV3 {
  return {
    id: `${sourceId}__${suffix}`,
    key,
    scope,
    op,
    value,
    unit,
    sourceId,
    ...extra,
  };
}

// ==================== 1. U01–U64 Classic & Existing Uniques (`uniques.json[0..63]`) ====================

export interface FixedUniqueSpecV3 {
  id: string;
  aliasCode: string; // e.g. `U01`, `1A-K2`, `U71`, `RELIC01`
  displayName: string;
  familyCode: string;
  stage: AcquisitionStageV3;
  roleKind: 'classic' | 'route_general' | 'route_core' | 'route_drawback' | 'supplementary' | 'endgame_relic';
  grailVolume: 'classic' | 'build' | 'endgame';
  routeRestriction?: RouteKeyV3;
  fixedSockets: number;
  hasUniqueRingMechanism?: boolean;
  sourceKeys: readonly string[];
  summaryDesc: string;
  removalCounterexampleHint: string;
  effects: readonly EffectSpecV3[];
}

const CLASSIC_64_IDENTITY: ReadonlyArray<readonly [string, string]> = [
  ['uniq_shako', '谐角之冠'],
  ['uniq_griffon', '格利风之眼'],
  ['uniq_oculus', '眼球'],
  ['uniq_vipermagi', '海蛇皮甲'],
  ['uniq_stormshield', '暴风之盾'],
  ['uniq_reapers', '死神的丧钟'],
  ['uniq_hoz', '撒卡兰姆使者'],
  ['uniq_naj_tele_staff', '娜吉的解谜秘杖'],
  ['uniq_bartuc', '巴特克的猛击'],
  ['uniq_deaths_fathom', '死亡深度'],
  ['uniq_eschuta', '艾丝屈塔的脾气'],
  ['uniq_coa', '年纪之冠'],
  ['uniq_tyrael', '泰瑞尔的力量'],
  ['uniq_arachnid', '蜘蛛之网'],
  ['uniq_thundergod', '雷神之力'],
  ['uniq_maras', '马拉的万花筒'],
  ['uniq_highlord', '大君之怒'],
  ['uniq_soj', '乔丹之石'],
  ['uniq_bk_ring', '布尔凯索之戒'],
  ['uniq_raven_frost', '乌鸦之霜'],
  ['uniq_guillaume', '吉永之脸'],
  ['uniq_windforce', '风之力'],
  ['uniq_razortail', '雷泽之尾'],
  ['uniq_jalal', '加尔的长发'],
  ['uniq_rift_quiver', '裂隙织命箭袋'],
  ['uniq_worldtree_reliquary', '万兽古树魂匣'],
  ['uniq_doom_repeater', '赫拉迪姆末日机括弩'],
  ['uniq_ossuary_wand', '寂静骨钟图腾杖'],
  ['uniq_twin_dusk_ring', '灰烬双生圣印'],
  ['uniq_worldstone_girdle', '世界之石断片扣带'],
  ['uniq_cinder_seer', '余烬先知之冠'],
  ['uniq_stygian_sunder_merc', '冥河审判破城枪'],
  ['uniq_magefist', '法师之拳'],
  ['uniq_laying_of_hands', '安置手'],
  ['uniq_dracul', '卓古拉之握'],
  ['uniq_gorerider', '蚀肉骑士'],
  ['uniq_wartraveler', '战争旅者'],
  ['uniq_sandstorm', '沙暴之旅'],
  ['uniq_kulle_astrolabe', '佐敦·库勒的以太星轨仪'],
  ['uniq_chrono_prism', '时间撕裂者·奥术棱镜冠'],
  ['uniq_penitent_bloodblade', '阿卡拉特的苦修血誓链刃'],
  ['uniq_arreat_bloodmail', '不朽先祖的沸血狂铠'],
  ['uniq_rathma_clockwork', '拉斯玛的发条魔像魂炉'],
  ['uniq_titans_revenge', '泰坦的复仇·裂变雷霆标'],
  ['uniq_phoenix_talon', '巴尔图克的凤凰炎雷爪'],
  ['uniq_ravenlore_pelt', '乌鸦之王的太古兽灵冠'],
  ['uniq_zakarum_scepter', '撒卡兰姆的天罚审判锤'],
  ['uniq_inarius_band', '伊纳瑞斯的跨界共鸣圣戒'],
  ['uniq_royal_grandeur', '赫拉迪姆皇家圣印'],
  ['uniq_deaths_web', '死亡之网·破毒白骨魔杖'],
  ['uniq_jade_trap_claw', '碧玉雷光机括爪'],
  ['uniq_ribcracker_fury', '太古碎骨者·狂狼巨熊神杖'],
  ['uniq_azurewrath_sanctuary', '青色忿怒·圣堂星辰神剑'],
  ['uniq_nightwings_veil', '夜翼面纱·极寒陨火冠'],
  ['uniq_pelta_lunata', '新月小盾'],
  ['uniq_mosers', '摩西祝福之环'],
  ['uniq_lidless', '利德之墙'],
  ['uniq_chillstrife_blade', '霜裂夜刃·渗透者寒星剑'],
  ['uniq_venomlash_talon', '曼陀罗·毒影双生刺爪'],
  ['uniq_oathfire_greatsword', '炎誓审判·守誓者炽焰重剑'],
  ['uniq_ultos_stormmaul', '乌尔托斯的风暴图腾战戟'],
  ['uniq_dagallon_purifier', '达加隆的净罪烈焰手弩'],
  ['uniq_thornwall_bastion', '马尔科夫的荆棘铁壁圣盾'],
  ['uniq_bloodsigil_codex', '鲜血盛宴·虚空虹吸秘典'],
];

interface RawClassicRow {
  fam: string;
  st: AcquisitionStageV3;
  desc: string;
  hint: string;
  fixedSockets?: number;
  uniqueRingMech?: boolean;
  buildEffects: (id: string) => EffectSpecV3[];
}

const RAW_U01_TO_U64: readonly RawClassicRow[] = [
  // 01–04
  { fam: 'b31', st: 'M', desc: 'P/Q+1生命80', hint: '去冠→P/Q有效级各降1、生命降80', buildEffects: id => [mkEff(id, 'p1', 'soft_rank_P', 'flat', 1, 'count'), mkEff(id, 'q1', 'soft_rank_Q', 'flat', 1, 'count'), mkEff(id, 'hp', 'life', 'flat', 80, 'point')] },
  { fam: 'b31', st: 'H', desc: '电穿15电伤30', hint: '去冠→电穿降15点、电伤降30%', buildEffects: id => [mkEff(id, 'pl', 'pierce_light', 'flat', 15, 'pct_point'), mkEff(id, 'dl', 'dmg_light', 'inc', 30, 'pct_point')] },
  { fam: 'b17', st: 'M', desc: 'FCR30寻魔40', hint: '去法球→FCR降30、寻魔降40', buildEffects: id => [mkEff(id, 'fcr', 'fcr', 'flat', 30, 'pct_point'), mkEff(id, 'mf', 'magic_find', 'flat', 40, 'pct_point')] },
  { fam: 'b28', st: 'M', desc: 'FCR30全抗20', hint: '去法袍→FCR降30、全抗降20', buildEffects: id => [mkEff(id, 'fcr', 'fcr', 'flat', 30, 'pct_point'), mkEff(id, 'res', 'res_all', 'flat', 20, 'pct_point')] },
  // 05–08
  { fam: 'b34', st: 'H', desc: '物减20格挡15', hint: '去盾→物减降20点、格挡降15点', buildEffects: id => [mkEff(id, 'pdr', 'phys_dr', 'flat', 20, 'pct_point'), mkEff(id, 'blk', 'block', 'flat', 15, 'pct_point')] },
  { fam: 'b32', st: 'H', desc: '命中30%敌物抗−15持续75F', hint: '去长柄→命中不再挂75F敌物抗−15诅咒', buildEffects: id => [mkEff(id, 'proc', 'trigger_on_hit', 'trigger', 30, 'pct_point', 'self', { refId: 'proc.u06_decrep_phys_15', icdFrames: 5, matchTags: ['direct'] })] },
  { fam: 'b35', st: 'M', desc: '盾击60格挡15', hint: '去盾→盾击增伤降60%、格挡降15点', buildEffects: id => [mkEff(id, 'sb', 'dmg_shield_bash', 'inc', 60, 'pct_point'), mkEff(id, 'blk', 'block', 'flat', 15, 'pct_point')] },
  { fam: 'b19', st: 'M', desc: 'T后移离最近敌3格ICD75F', hint: '去长杖→施放T后不再位移3格', buildEffects: id => [mkEff(id, 'blink', 'blink_away_after_T', 'flat', 3, 'point', 'self', { icdFrames: 75 })] },
  // 09–12
  { fam: 'b09', st: 'M', desc: 'IAS30武学50', hint: '去爪→IAS降30、武学增伤降50%', buildEffects: id => [mkEff(id, 'ias', 'ias', 'flat', 30, 'pct_point'), mkEff(id, 'ma', 'dmg_martial', 'inc', 50, 'pct_point')] },
  { fam: 'b17', st: 'H', desc: '冰穿15寒量30', hint: '去法球→冰穿降15点、寒量获取降30%', buildEffects: id => [mkEff(id, 'pc', 'pierce_cold', 'flat', 15, 'pct_point'), mkEff(id, 'ch', 'chill_gain', 'inc', 30, 'pct_point')] },
  { fam: 'b18', st: 'H', desc: '火电伤各45', hint: '去短杖→火电增伤各降45%', buildEffects: id => [mkEff(id, 'df', 'dmg_fire', 'inc', 45, 'pct_point'), mkEff(id, 'dl', 'dmg_light', 'inc', 45, 'pct_point')] },
  { fam: 'b30', st: 'H', desc: '物减12全抗25', hint: '去战盔→物减降12点、全抗降25点', buildEffects: id => [mkEff(id, 'pdr', 'phys_dr', 'flat', 12, 'pct_point'), mkEff(id, 'res', 'res_all', 'flat', 25, 'pct_point')] },
  // 13–16
  { fam: 'b27', st: 'H', desc: '免装备属性需求、移速35', hint: '去板甲→恢复装备属性门槛校验、移速降35', buildEffects: id => [mkEff(id, 'noreq', 'ignore_equip_attr_req', 'grant', 1, 'count'), mkEff(id, 'frw', 'frw', 'flat', 35, 'pct_point')] },
  { fam: 'b47', st: 'H', desc: 'FCR20 Q+1', hint: '去腰带→FCR降20、Q级降1', buildEffects: id => [mkEff(id, 'fcr', 'fcr', 'flat', 20, 'pct_point'), mkEff(id, 'q1', 'soft_rank_Q', 'flat', 1, 'count')] },
  { fam: 'b48', st: 'M', desc: '电抗上限+10电抗45', hint: '去腰带→电抗上限回75%、电抗降45', buildEffects: id => [mkEff(id, 'mrl', 'max_res_light', 'flat', 10, 'pct_point'), mkEff(id, 'rl', 'res_light', 'flat', 45, 'pct_point')] },
  { fam: 'b42', st: 'H', desc: '全抗30 P+1', hint: '去项链→全抗降30、P级降1', buildEffects: id => [mkEff(id, 'res', 'res_all', 'flat', 30, 'pct_point'), mkEff(id, 'p1', 'soft_rank_P', 'flat', 1, 'count')] },
  // 17–20
  { fam: 'b42', st: 'M', desc: 'IAS25暴伤45', hint: '去项链→IAS降25、暴伤降45点', buildEffects: id => [mkEff(id, 'ias', 'ias', 'flat', 25, 'pct_point'), mkEff(id, 'cd', 'crit_damage', 'flat', 45, 'pct_point')] },
  { fam: 'b41', st: 'M', desc: '蓝上限+25% Q+1', hint: '去戒→蓝上限降25%、Q级降1', buildEffects: id => [mkEff(id, 'mp', 'mana', 'inc', 25, 'pct_point'), mkEff(id, 'q1', 'soft_rank_Q', 'flat', 1, 'count')] },
  { fam: 'b40', st: 'M', desc: '生命120攻吸5', hint: '去戒→生命降120、攻吸降5点', buildEffects: id => [mkEff(id, 'hp', 'life', 'flat', 120, 'point'), mkEff(id, 'al', 'attack_leech', 'flat', 5, 'pct_point')] },
  { fam: 'b41', st: 'M', desc: '免冻结冰抗35', hint: '去戒→受冰击可被寒冻、冰抗降35', uniqueRingMech: true, buildEffects: id => [mkEff(id, 'cbf', 'cannot_be_frozen', 'grant', 1, 'count'), mkEff(id, 'rc', 'res_cold', 'flat', 35, 'pct_point')] },
  // 21–24
  { fam: 'b30', st: 'M', desc: '重击70暴率10', hint: '去盔→重击增伤降70%、暴率降10点', buildEffects: id => [mkEff(id, 'sl', 'dmg_slam', 'inc', 70, 'pct_point'), mkEff(id, 'cc', 'crit_chance', 'flat', 10, 'pct_point')] },
  { fam: 'b12', st: 'H', desc: 'ED220击退1格', hint: '去弓→本地ED降220%、命中无击退', buildEffects: id => [mkEff(id, 'ed', 'local_ed', 'inc', 220, 'pct_point', 'local_weapon'), mkEff(id, 'kb', 'knockback_on_hit', 'grant', 1, 'count')] },
  { fam: 'b47', st: 'M', desc: '穿刺45敏20', hint: '去腰→穿刺率低45点、敏捷降20', buildEffects: id => [mkEff(id, 'prc', 'pierce_chance', 'flat', 45, 'pct_point'), mkEff(id, 'dex', 'dex', 'flat', 20, 'point')] },
  { fam: 'b29', st: 'H', desc: '变形70召唤伤45', hint: '去兜帽→变形增伤降70%、召唤伤降45%', buildEffects: id => [mkEff(id, 'ss', 'dmg_shapeshift', 'inc', 70, 'pct_point'), mkEff(id, 'sm', 'dmg_summon', 'inc', 45, 'pct_point', 'summon')] },
  // 25–28
  { fam: 'b36', st: 'H', desc: '初弹+1折返', hint: '去箭袋→初弹少1且无折返段', buildEffects: id => [mkEff(id, 'prj', 'projectile_count', 'flat', 1, 'count'), mkEff(id, 'ret', 'authorize_return', 'grant', 1, 'count')] },
  { fam: 'b37', st: 'H', desc: '容量+2召唤生命50', hint: '去魂匣→召唤容量少2、召唤生命降50%', buildEffects: id => [mkEff(id, 'cap', 'summon_cap', 'flat', 2, 'count'), mkEff(id, 'sl', 'summon_life', 'inc', 50, 'pct_point', 'summon')] },
  { fam: 'b14', st: 'H', desc: 'IAS65物转魔70', hint: '去重弩→IAS降65、物转魔70%消失', buildEffects: id => [mkEff(id, 'ias', 'ias', 'flat', 65, 'pct_point'), mkEff(id, 'cv', 'convert_element', 'convert', 70, 'pct_point', 'self', { fromElement: 'phys', toElement: 'magic' })] },
  { fam: 'b20', st: 'M', desc: '统御40召唤攻速25', hint: '去骨杖→统御降40、召唤攻速降25', buildEffects: id => [mkEff(id, 'cmd', 'command', 'flat', 40, 'point'), mkEff(id, 'si', 'summon_ias', 'flat', 25, 'pct_point', 'summon')] },
  // 29–32
  { fam: 'b40', st: 'H', desc: '两种正伤同击回蓝4每根一次', hint: '去戒→双色有效命中不再回4蓝', uniqueRingMech: true, buildEffects: id => [mkEff(id, 'dm', 'dual_element_hit_mana_on_root', 'flat', 4, 'point')] },
  { fam: 'b48', st: 'H', desc: '甲300暴率10', hint: '去重带→护甲降300、暴率降10点', buildEffects: id => [mkEff(id, 'arm', 'armor', 'flat', 300, 'point'), mkEff(id, 'cc', 'crit_chance', 'flat', 10, 'pct_point')] },
  { fam: 'b31', st: 'H', desc: '法术暴率15暴伤40', hint: '去冠→法术暴率降15点、暴伤降40点', buildEffects: id => [mkEff(id, 'scc', 'crit_chance', 'flat', 15, 'pct_point', 'self', { condition: { kind: 'has_tag', tag: 'spell' } }), mkEff(id, 'cd', 'crit_damage', 'flat', 40, 'pct_point')] },
  { fam: 'b16', st: 'H', desc: '流血率65物穿15', hint: '去长矛→流血率降65点、物穿降15点', buildEffects: id => [mkEff(id, 'bl', 'bleed_chance', 'flat', 65, 'pct_point'), mkEff(id, 'pp', 'pierce_phys', 'flat', 15, 'pct_point')] },
  // 33–36
  { fam: 'b43', st: 'N', desc: 'FCR20回蓝3/s', hint: '去手→FCR降20、每秒回蓝降3', buildEffects: id => [mkEff(id, 'fcr', 'fcr', 'flat', 20, 'pct_point'), mkEff(id, 'mr', 'mana_regen_per_sec', 'flat', 3, 'point')] },
  { fam: 'b43', st: 'M', desc: 'IAS25精英增伤35', hint: '去手→IAS降25、对精英/首领增伤降35%', buildEffects: id => [mkEff(id, 'ias', 'ias', 'flat', 25, 'pct_point'), mkEff(id, 'edmg', 'dmg_conditional', 'inc', 35, 'pct_point', 'self', { condition: { kind: 'is_elite_or_boss', value: true } })] },
  { fam: 'b44', st: 'H', desc: '攻吸8击回10', hint: '去手→攻吸降8点、命中击回降10', buildEffects: id => [mkEff(id, 'al', 'attack_leech', 'flat', 8, 'pct_point'), mkEff(id, 'loh', 'life_on_hit', 'flat', 10, 'point')] },
  { fam: 'b46', st: 'M', desc: '流血率35暴率8', hint: '去靴→流血率降35点、暴率降8点', buildEffects: id => [mkEff(id, 'bl', 'bleed_chance', 'flat', 35, 'pct_point'), mkEff(id, 'cc', 'crit_chance', 'flat', 8, 'pct_point')] },
  // 37–40
  { fam: 'b45', st: 'M', desc: '寻魔45攻击物点20', hint: '去靴→寻魔降45、攻击物点降20', buildEffects: id => [mkEff(id, 'mf', 'magic_find', 'flat', 45, 'pct_point'), mkEff(id, 'ap', 'flat_attack_phys', 'flat', 20, 'point')] },
  { fam: 'b46', st: 'M', desc: '毒抗50不耗耐久', hint: '去靴→毒抗降50且承受100次受击耗损1耐久', buildEffects: id => [mkEff(id, 'rp', 'res_poison', 'flat', 50, 'pct_point'), mkEff(id, 'ind', 'indestructible', 'grant', 1, 'count')] },
  { fam: 'b38', st: 'H', desc: '热增20稳态上下各宽5', hint: '去星盘→热增降20%、3A稳态区间收窄5点', buildEffects: id => [mkEff(id, 'hg', 'heat_gain', 'inc', 20, 'pct_point'), mkEff(id, 'sbw', 'steady_heat_band_widen', 'flat', 5, 'point')] },
  { fam: 'b31', st: 'H', desc: '反应伤60授权热冲击', hint: '去冠→反应伤降60%且失去热冲击授权', buildEffects: id => [mkEff(id, 'rx', 'dmg_reaction', 'inc', 60, 'pct_point'), mkEff(id, 'ts', 'authorize_thermal_shock', 'grant', 1, 'count')] },
  // 41–44
  { fam: 'b08', st: 'M', desc: '实付血后返盾等额', hint: '去链刃→支付生命不再返还等额护盾', buildEffects: id => [mkEff(id, 'lpw', 'life_paid_to_ward_ratio', 'flat', 100, 'pct_point')] },
  { fam: 'b27', st: 'H', desc: '血量+20%低血伤60', hint: '去甲→生命百分比降20%、低血增伤降60%', buildEffects: id => [mkEff(id, 'hp', 'life', 'inc', 20, 'pct_point'), mkEff(id, 'll', 'dmg_low_life', 'inc', 60, 'pct_point', 'self', { condition: { kind: 'hp_ratio_lte', threshold: 0.35 } })] },
  { fam: 'b37', st: 'H', desc: '魔像攻速40分担15%', hint: '去魂匣→魔像攻速降40点、召唤分担降15%', buildEffects: id => [mkEff(id, 'gi', 'golem_ias', 'flat', 40, 'pct_point', 'summon'), mkEff(id, 'ds', 'damage_sharing', 'flat', 15, 'pct_point')] },
  { fam: 'b15', st: 'M', desc: '分裂+1电点45', hint: '去投枪→分裂数少1、攻击电点降45', buildEffects: id => [mkEff(id, 'sp', 'split_count', 'flat', 1, 'count'), mkEff(id, 'fl', 'flat_attack_light', 'flat', 45, 'point')] },
  // 45–48
  { fam: 'b09', st: 'H', desc: '保球30火穿12', hint: '去爪→保球率降30点、火穿降12点', buildEffects: id => [mkEff(id, 'cr', 'charge_retention', 'flat', 30, 'pct_point'), mkEff(id, 'pf', 'pierce_fire', 'flat', 12, 'pct_point')] },
  { fam: 'b29', st: 'H', desc: '场时长40狼+1', hint: '去兜帽→场时长降40%、狼上限少1', buildEffects: id => [mkEff(id, 'fd', 'field_duration', 'inc', 40, 'pct_point'), mkEff(id, 'wc', 'wolf_cap', 'flat', 1, 'count')] },
  { fam: 'b06', st: 'H', desc: '甲180锤周期−2F', hint: '去权杖→护甲降180、5A祝锤基础周期回15F', buildEffects: id => [mkEff(id, 'arm', 'armor', 'flat', 180, 'point'), mkEff(id, 'hp', 'hammer_period_delta_frames', 'flat', -2, 'frame')] },
  { fam: 'b41', st: 'H', desc: '副色穿透12 Q+1', hint: '去戒→副专精对应元素穿透降12点、Q级降1', uniqueRingMech: true, buildEffects: id => [mkEff(id, 'scp', 'secondary_color_pierce', 'flat', 12, 'pct_point'), mkEff(id, 'q1', 'soft_rank_Q', 'flat', 1, 'count')] },
  // 49–52
  { fam: 'b40', st: 'H', desc: '华戒（≥2件套需求−1，不叠第二枚）', hint: '去戒→3主+2契组合双双掉回3件/2件档', uniqueRingMech: true, buildEffects: id => [mkEff(id, 'rorg', 'set_piece_req_minus_one', 'grant', 1, 'count')] },
  { fam: 'b20', st: 'H', desc: '毒穿20施毒率30', hint: '去骨杖→毒穿降20点、施毒率降30点', buildEffects: id => [mkEff(id, 'pp', 'pierce_poison', 'flat', 20, 'pct_point'), mkEff(id, 'pc', 'poison_chance', 'flat', 30, 'pct_point')] },
  { fam: 'b09', st: 'M', desc: '塔+1部署20', hint: '去爪→哨卫上限少1、部署速降20', buildEffects: id => [mkEff(id, 'sc', 'sentry_cap', 'flat', 1, 'count'), mkEff(id, 'ds', 'deploy_speed', 'flat', 20, 'pct_point')] },
  { fam: 'b23', st: 'H', desc: '变形动作−2F流血率40', hint: '去战槌→变形动作慢2F、流血率降40点', buildEffects: id => [mkEff(id, 'afd', 'action_frame_delta', 'flat', -2, 'frame', 'self', { condition: { kind: 'has_tag', tag: 'shapeshift' } }), mkEff(id, 'bl', 'bleed_chance', 'flat', 40, 'pct_point')] },
  // 53–56
  { fam: 'b01', st: 'H', desc: '攻击魔点60 IAS25', hint: '去剑→攻击魔点降60、IAS降25', buildEffects: id => [mkEff(id, 'fm', 'flat_attack_magic', 'flat', 60, 'point'), mkEff(id, 'ias', 'ias', 'flat', 25, 'pct_point')] },
  { fam: 'b31', st: 'H', desc: '冰伤55授权碎裂', hint: '去冠→冰伤降55%且冻结命中不再触发碎裂', buildEffects: id => [mkEff(id, 'dc', 'dmg_cold', 'inc', 55, 'pct_point'), mkEff(id, 'sh', 'authorize_shatter', 'grant', 1, 'count')] },
  { fam: 'b33', st: 'N', desc: '格挡15血40', hint: '去轻盾→格挡降15点、生命降40', buildEffects: id => [mkEff(id, 'blk', 'block', 'flat', 15, 'pct_point'), mkEff(id, 'hp', 'life', 'flat', 40, 'point')] },
  { fam: 'b35', st: 'M', desc: '2孔全抗20', hint: '去圆盾→失去2固定孔位与全抗20', fixedSockets: 2, buildEffects: id => [mkEff(id, 'res', 'res_all', 'flat', 20, 'pct_point')] },
  // 57–60
  { fam: 'b33', st: 'N', desc: 'FCR20蓝40', hint: '去轻盾→FCR降20、法力降40', buildEffects: id => [mkEff(id, 'fcr', 'fcr', 'flat', 20, 'pct_point'), mkEff(id, 'mp', 'mana', 'flat', 40, 'point')] },
  { fam: 'b01', st: 'M', desc: '物转冰60 IAS20', hint: '去剑→物转冰降60%、IAS降20', buildEffects: id => [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'cold' }), mkEff(id, 'ias', 'ias', 'flat', 20, 'pct_point')] },
  { fam: 'b09', st: 'M', desc: '物转毒60施毒率40', hint: '去爪→物转毒降60%、施毒率降40点', buildEffects: id => [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'poison' }), mkEff(id, 'pc', 'poison_chance', 'flat', 40, 'pct_point')] },
  { fam: 'b02', st: 'M', desc: '物转火80 ED80', hint: '去巨剑→物转火80%与本地ED80%消失', buildEffects: id => [mkEff(id, 'cv', 'convert_element', 'convert', 80, 'pct_point', 'self', { fromElement: 'phys', toElement: 'fire' }), mkEff(id, 'ed', 'local_ed', 'inc', 80, 'pct_point', 'local_weapon')] },
  // 61–64
  { fam: 'b32', st: 'H', desc: '物转电100电穿12', hint: '去长柄→100%物转电与12点电穿消失', buildEffects: id => [mkEff(id, 'cv', 'convert_element', 'convert', 100, 'pct_point', 'self', { fromElement: 'phys', toElement: 'light' }), mkEff(id, 'pl', 'pierce_light', 'flat', 12, 'pct_point')] },
  { fam: 'b13', st: 'M', desc: '物转火60击中落雷15', hint: '去手弩→物转火降60%且失去落雷触发', buildEffects: id => [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'fire' }), mkEff(id, 'tr', 'trigger_on_hit', 'trigger', 15, 'pct_point', 'self', { refId: 'proc.a22_lightning_bolt', group: 'a22_proc', icdFrames: 10, matchTags: ['direct'] })] },
  { fam: 'b34', st: 'H', desc: '反伤180格挡15', hint: '去塔盾→固定反伤少180、格挡降15点', buildEffects: id => [mkEff(id, 'rf', 'reflect_phys', 'flat', 180, 'point'), mkEff(id, 'blk', 'block', 'flat', 15, 'pct_point')] },
  { fam: 'b39', st: 'H', desc: '法吸8溢出回复转盾', hint: '去典籍→法吸降8点且不再将回复折转护盾', buildEffects: id => [mkEff(id, 'sl', 'spell_leech', 'flat', 8, 'pct_point'), mkEff(id, 'lw', 'authorize_leech_to_ward', 'grant', 1, 'count')] },
];

// ==================== 2. Route Pack Data (`16` Rows: `64` Route Uniques, `16` Main Sets, `32` R Runewords, `16` MF MIs) ====================

export interface RoutePackRowBlueprintV3 {
  shorthand: RouteShorthandV3;
  routeKey: RouteKeyV3;
  rowTitle: string;
  G: { fam: string; desc: string; hint: string; build: (id: string) => EffectSpecV3[] };
  K1: { fam: string; desc: string; hint: string; mechId?: string; build: (id: string, rk: RouteKeyV3) => EffectSpecV3[] };
  K2: { fam: string; desc: string; hint: string; mechId?: string; build: (id: string, rk: RouteKeyV3) => EffectSpecV3[] };
  D: {
    fam: string;
    desc: string;
    hint: string;
    replaceId?: string;
    replaceTags?: readonly string[];
    mechId?: string;
    build: (id: string, rk: RouteKeyV3) => EffectSpecV3[];
  };
  S4pc: { desc: string; hint: string; mechId: string };
  MF: { monsterFamilyName: string; desc: string; hint: string; mechId?: string; build?: (id: string, rk: RouteKeyV3) => EffectSpecV3[] };
  R1: { shortName: string; desc: string; hint: string; build: (id: string) => EffectSpecV3[] };
  R2: { shortName: string; desc: string; hint: string; build: (id: string) => EffectSpecV3[] };
  rBaseFamilies: readonly string[];
}

function mkRouteMech(sourceId: string, routeKey: RouteKeyV3, mechId: string, value = 1, unit: EffectUnitV3 = 'count'): EffectSpecV3 {
  return mkEff(sourceId, 'rmech', 'route_mechanic_mod', 'grant', value, unit, 'self', {
    refId: mechId,
    condition: { kind: 'route_is', routeKey },
  });
}

function mkRouteReplace(sourceId: string, routeKey: RouteKeyV3, replaceId: string): EffectSpecV3 {
  return mkEff(sourceId, 'rrep', 'replace_action_form', 'replace', 1, 'count', 'self', {
    refId: replaceId,
    condition: { kind: 'route_is', routeKey },
  });
}

export const ROUTE_PACK_16_ROWS_V3: readonly RoutePackRowBlueprintV3[] = [
  {
    shorthand: '1A',
    routeKey: 'storm_sorcery.A',
    rowTitle: '雷冠',
    G: { fam: 'b41', desc: '回蓝6/s', hint: '去戒→每秒回蓝降6', build: id => [mkEff(id, 'mr', 'mana_regen_per_sec', 'flat', 6, 'point')] },
    K1: { fam: 'b17', desc: 'P跳1', hint: '去法球→1A电矢P连锁跳数回0', mechId: 'mech.1A_K1_p_chain_1', build: (id, rk) => [mkRouteMech(id, rk, 'mech.1A_K1_p_chain_1')] },
    K2: { fam: 'b31', desc: '折射再加.25段', hint: '去冠→1A单体满折光Q第二段系数降0.25', mechId: 'mech.1A_K2_refract_25', build: (id, rk) => [mkRouteMech(id, rk, 'mech.1A_K2_refract_25')] },
    D: { fam: 'b42', desc: 'P−2F耗蓝翻倍', hint: '去项链→1A电矢P帧数+2F且蓝耗恢复原值', mechId: 'mech.1A_D_fast_double_mana', build: (id, rk) => [mkRouteMech(id, rk, 'mech.1A_D_fast_double_mana')] },
    S4pc: { desc: '三次P下次Q免蓝', hint: '去四件套→连续3次P后Q仍需消耗法力', mechId: 'mech.S1A_3p_free_q' },
    MF: { monsterFamilyName: '电鬼', desc: 'P暴击回5蓝', hint: '去特绿→1A电矢P暴击不再回5蓝', mechId: 'mech.MF1A_p_crit_mana_5' },
    R1: { shortName: '连跃', desc: '连锁+1', hint: '去符语→连锁少1', build: id => [mkEff(id, 'ch', 'chain_count', 'flat', 1, 'count')] },
    R2: { shortName: '破电', desc: '电穿12', hint: '去符语→电穿降12点', build: id => [mkEff(id, 'pl', 'pierce_light', 'flat', 12, 'pct_point')] },
    rBaseFamilies: ['b17'],
  },
  {
    shorthand: '1B',
    routeKey: 'storm_sorcery.B',
    rowTitle: '昼霜',
    G: { fam: 'b42', desc: '异常时长35', hint: '去项链→异常时长加成降35%', build: id => [mkEff(id, 'ad', 'ailment_duration', 'inc', 35, 'pct_point')] },
    K1: { fam: 'b18', desc: 'Q附25寒', hint: '去短杖→1B焰印Q不再附带25寒量', mechId: 'mech.1B_K1_q_chill_25', build: (id, rk) => [mkRouteMech(id, rk, 'mech.1B_K1_q_chill_25')] },
    K2: { fam: 'b43', desc: 'P对燃敌必冻结一次ICD100F', hint: '去手→1B霜针P命中点燃敌人不再直接触发冻结', mechId: 'mech.1B_K2_p_burn_freeze', build: (id, rk) => [mkRouteMech(id, rk, 'mech.1B_K2_p_burn_freeze')] },
    D: { fam: 'b31', desc: 'Q改为2S火单体禁范围', hint: '去冠→1B焰印Q恢复1.4S范围形态', replaceId: 'replace_form.1B_D_single_2s_fire', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.1B_D_single_2s_fire')] },
    S4pc: { desc: '交替两次后下一P范围', hint: '去四件套→冰火交替两次后下一P不再扩为范围', mechId: 'mech.S1B_alt2_aoe_p' },
    MF: { monsterFamilyName: '冰妖', desc: '冰击回2蓝', hint: '去特绿→1B冰伤有效命中不再回2蓝', mechId: 'mech.MF1B_cold_hit_mana_2' },
    R1: { shortName: '热震', desc: '授权热冲击', hint: '去符语→失去热冲击授权', build: id => [mkEff(id, 'ts', 'authorize_thermal_shock', 'grant', 1, 'count')] },
    R2: { shortName: '凝寒', desc: '寒量+40', hint: '去符语→寒量获取降40%', build: id => [mkEff(id, 'cg', 'chill_gain', 'inc', 40, 'pct_point')] },
    rBaseFamilies: ['b18'],
  },
  {
    shorthand: '2A',
    routeKey: 'necrotic_artifice.A',
    rowTitle: '灰王',
    G: { fam: 'b29', desc: '统御35', hint: '去兜帽→统御降35点', build: id => [mkEff(id, 'cmd', 'command', 'flat', 35, 'point')] },
    K1: { fam: 'b20', desc: '骷髅死亡返1骨材', hint: '去骨杖→骷髅阵亡不再返还1骨材', mechId: 'mech.2A_K1_skel_death_bone', build: (id, rk) => [mkRouteMech(id, rk, 'mech.2A_K1_skel_death_bone')] },
    K2: { fam: 'b37', desc: '魔像溅射邻2敌.4段', hint: '去魂匣→魔像攻击不再溅射邻敌', mechId: 'mech.2A_K2_golem_splash', build: (id, rk) => [mkRouteMech(id, rk, 'mech.2A_K2_golem_splash')] },
    D: { fam: 'b42', desc: '容量+3本人血−20%', hint: '去项链→召唤容量少3、本人最大生命回升', build: (id, rk) => [mkEff(id, 'cap', 'summon_cap', 'flat', 3, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } }), mkEff(id, 'hp', 'life', 'inc', -20, 'pct_point', 'self', { condition: { kind: 'route_is', routeKey: rk } })] },
    S4pc: { desc: '号令时全军提前5F', hint: '去四件套→满编Q号令不再使召唤物下次攻击提前5F', mechId: 'mech.S2A_command_advance_5f' },
    MF: { monsterFamilyName: '骷髅', desc: '骨材上限+3', hint: '去特绿→骨材上限回6', build: (id, rk) => [mkEff(id, 'bc', 'bone_cap', 'flat', 3, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } })] },
    R1: { shortName: '增编', desc: '容量+1', hint: '去符语→召唤容量少1', build: id => [mkEff(id, 'cap', 'summon_cap', 'flat', 1, 'count')] },
    R2: { shortName: '疾骸', desc: '召唤速25', hint: '去符语→召唤攻速降25', build: id => [mkEff(id, 'si', 'summon_ias', 'flat', 25, 'pct_point', 'summon')] },
    rBaseFamilies: ['b20'],
  },
  {
    shorthand: '2B',
    routeKey: 'necrotic_artifice.B',
    rowTitle: '尸花',
    G: { fam: 'b44', desc: '毒穿12', hint: '去手→毒穿降12点', build: id => [mkEff(id, 'pp', 'pierce_poison', 'flat', 12, 'pct_point')] },
    K1: { fam: 'b20', desc: 'Q额外造地毒场3跳.3S每10F', hint: '去骨杖→尸爆Q不再留下3跳地毒持续场', mechId: 'mech.2B_K1_q_poison_field', build: (id, rk) => [mkRouteMech(id, rk, 'mech.2B_K1_q_poison_field')] },
    K2: { fam: 'b37', desc: 'P造尸间隔改2击', hint: '去魂匣→每3击而非2击造尸', mechId: 'mech.2B_K2_p_corpse_2hits', build: (id, rk) => [mkRouteMech(id, rk, 'mech.2B_K2_p_corpse_2hits')] },
    D: { fam: 'b40', desc: 'Q改为耗尽尸体每尸.7S毒单体', hint: '去戒→Q恢复单尸1.6S物毒范围尸爆', replaceId: 'replace_form.2B_D_all_corpse_poison', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.2B_D_all_corpse_poison')] },
    S4pc: { desc: '尸爆传最强毒至邻2敌一次', hint: '去四件套→尸爆不再向邻敌扩散最强毒层', mechId: 'mech.S2B_corpse_spread_poison' },
    MF: { monsterFamilyName: '腐尸', desc: '每次造尸回3蓝', hint: '去特绿→造尸时不再回3蓝', mechId: 'mech.MF2B_corpse_mana_3' },
    R1: { shortName: '浸毒', desc: '施毒率45', hint: '去符语→施毒率降45点', build: id => [mkEff(id, 'pc', 'poison_chance', 'flat', 45, 'pct_point')] },
    R2: { shortName: '毒爆', desc: '授权毒爆', hint: '去符语→失去毒爆反应授权', build: id => [mkEff(id, 'pb', 'authorize_poison_burst', 'grant', 1, 'count')] },
    rBaseFamilies: ['b20'],
  },
  {
    shorthand: '3A',
    routeKey: 'horadric_arcanist.A',
    rowTitle: '星盘',
    G: { fam: 'b38', desc: '冷却20', hint: '去星盘→冷却恢复降20', build: id => [mkEff(id, 'cdr', 'cd_recovery', 'flat', 20, 'pct_point')] },
    K1: { fam: 'b21', desc: '稳态P回4蓝', hint: '去星仪→稳态区间内施放P不再回4蓝', mechId: 'mech.3A_K1_steady_p_mana_4', build: (id, rk) => [mkRouteMech(id, rk, 'mech.3A_K1_steady_p_mana_4')] },
    K2: { fam: 'b31', desc: '泄热减T剩余15F', hint: '去冠→泄流Q不再缩短T冷却15F', mechId: 'mech.3A_K2_q_reduce_t_15f', build: (id, rk) => [mkRouteMech(id, rk, 'mech.3A_K2_q_reduce_t_15f')] },
    D: {
      fam: 'b41',
      desc: '稳态再−2F区间两端内缩8',
      hint: '去戒→稳态减帧回−2F且区间恢复原宽',
      build: (id, rk) => [
        mkEff(id, 'sfd', 'steady_heat_extra_frame_delta', 'flat', -2, 'frame', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
        mkEff(id, 'sbw', 'steady_heat_band_widen', 'flat', -8, 'point', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
      ],
    },
    S4pc: { desc: '入稳态得.4S盾ICD25F', hint: '去四件套→热量跨入稳态区间不再获得0.4S护盾', mechId: 'mech.S3A_enter_steady_ward' },
    MF: {
      monsterFamilyName: '星灵',
      desc: '热≥80时施速25',
      hint: '去特绿→高热≥80不再获+25 FCR',
      build: (id, rk) => [
        mkEff(id, 'fcr80', 'fcr', 'flat', 25, 'pct_point', 'self', {
          condition: { kind: 'all', children: [{ kind: 'route_is', routeKey: rk }, { kind: 'resource_gte', resource: 'heat', amount: 80 }] },
        }),
      ],
    },
    R1: { shortName: '聚温', desc: '热增20', hint: '去符语→热量获取降20%', build: id => [mkEff(id, 'hg', 'heat_gain', 'inc', 20, 'pct_point')] },
    R2: { shortName: '星泉', desc: '回蓝6/s', hint: '去符语→每秒回蓝降6', build: id => [mkEff(id, 'mr', 'mana_regen_per_sec', 'flat', 6, 'point')] },
    rBaseFamilies: ['b21'],
  },
  {
    shorthand: '3B',
    routeKey: 'horadric_arcanist.B',
    rowTitle: '暗核',
    G: { fam: 'b40', desc: '盾120', hint: '去戒→护盾上限降120', build: id => [mkEff(id, 'wc', 'ward_cap', 'flat', 120, 'point')] },
    K1: { fam: 'b21', desc: '奇点拉敌2格', hint: '去星仪→奇点Q不再拉近敌人2格', mechId: 'mech.3B_K1_q_pull_2', build: (id, rk) => [mkRouteMech(id, rk, 'mech.3B_K1_q_pull_2')] },
    K2: { fam: 'b38', desc: '满热Q追加.4S魔', hint: '去星盘→满100热施放Q不再追加0.4S魔伤副击', mechId: 'mech.3B_K2_full_heat_40s', build: (id, rk) => [mkRouteMech(id, rk, 'mech.3B_K2_full_heat_40s')] },
    D: { fam: 'b42', desc: '每热再+.01S但停机20F', hint: '去项链→Q每热系数回原值且施放后不停机20F', mechId: 'mech.3B_D_extra_heat_shutdown_20f', build: (id, rk) => [mkRouteMech(id, rk, 'mech.3B_D_extra_heat_shutdown_20f')] },
    S4pc: { desc: '耗热≥80返20热', hint: '去四件套→奇点Q消耗≥80热后归0而非返还20热', mechId: 'mech.S3B_refund_20_heat' },
    MF: { monsterFamilyName: '虚影', desc: '实耗热一半回蓝', hint: '去特绿→奇点耗热不再按50%回蓝', mechId: 'mech.MF3B_paid_heat_half_mana' },
    R1: { shortName: '破奥', desc: '魔穿12', hint: '去符语→魔穿降12点', build: id => [mkEff(id, 'pm', 'pierce_magic', 'flat', 12, 'pct_point')] },
    R2: { shortName: '核障', desc: '盾上限150', hint: '去符语→护盾上限降150', build: id => [mkEff(id, 'wc', 'ward_cap', 'flat', 150, 'point')] },
    rBaseFamilies: ['b21'],
  },
  {
    shorthand: '4A',
    routeKey: 'zealot_penitent.A',
    rowTitle: '刃环',
    G: { fam: 'b43', desc: '攻击物点40', hint: '去手→攻击物点降40', build: id => [mkEff(id, 'ap', 'flat_attack_phys', 'flat', 40, 'point')] },
    K1: { fam: 'b01', desc: 'P双手交替时多6怒', hint: '去剑→双持交锋P每次少获6怒', mechId: 'mech.4A_K1_dw_p_fury_6', build: (id, rk) => [mkRouteMech(id, rk, 'mech.4A_K1_dw_p_fury_6')] },
    K2: { fam: 'b08', desc: 'Q第二段折回.35段', hint: '去链刃→旋风Q第二段后不再追加0.35×折回副击', mechId: 'mech.4A_K2_q_return_35', build: (id, rk) => [mkRouteMech(id, rk, 'mech.4A_K2_q_return_35')] },
    D: { fam: 'b44', desc: 'Q改为三段各.6W耗36怒', hint: '去手→旋风Q恢复24怒两段各0.8W', replaceId: 'replace_form.4A_D_3seg_36fury', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.4A_D_3seg_36fury')] },
    S4pc: { desc: '招架成功立即补一次P基础伤', hint: '去四件套→招架T受击抵伤不再反击一次P', mechId: 'mech.S4A_parry_counter_p' },
    MF: {
      monsterFamilyName: '刀魔',
      desc: '满怒IAS35',
      hint: '去特绿→满100怒时不再获+35 IAS',
      build: (id, rk) => [
        mkEff(id, 'ias100', 'ias', 'flat', 35, 'pct_point', 'self', {
          condition: { kind: 'all', children: [{ kind: 'route_is', routeKey: rk }, { kind: 'resource_gte', resource: 'fury', amount: 100 }] },
        }),
      ],
    },
    R1: { shortName: '嗜血', desc: '攻吸5', hint: '去符语→攻吸降5点', build: id => [mkEff(id, 'al', 'attack_leech', 'flat', 5, 'pct_point')] },
    R2: { shortName: '惊雷', desc: '命中落雷15', hint: '去符语→失去15%命中落雷触发', build: id => [mkEff(id, 'tr', 'trigger_on_hit', 'trigger', 15, 'pct_point', 'self', { refId: 'proc.a22_lightning_bolt', group: 'a22_proc', icdFrames: 10, matchTags: ['direct'] })] },
    rBaseFamilies: ['b01'],
  },
  {
    shorthand: '4B',
    routeKey: 'zealot_penitent.B',
    rowTitle: '赤潮',
    G: { fam: 'b48', desc: '血150', hint: '去重带→生命降150', build: id => [mkEff(id, 'hp', 'life', 'flat', 150, 'point')] },
    K1: { fam: 'b04', desc: 'Q额外付血项+.6', hint: '去巨斧→舍身Q每点实付血附加物理系数降0.6', mechId: 'mech.4B_K1_q_paid_life_60', build: (id, rk) => [mkRouteMech(id, rk, 'mech.4B_K1_q_paid_life_60')] },
    K2: { fam: 'b27', desc: 'T击杀回10%血', hint: '去甲→处决T击杀不再回10%最大血', mechId: 'mech.4B_K2_t_kill_heal_10', build: (id, rk) => [mkRouteMech(id, rk, 'mech.4B_K2_t_kill_heal_10')] },
    D: {
      fam: 'b42',
      desc: 'Q无血线门槛不再吸取',
      hint: '去项链→恢复>35%血线门槛且恢复吸血生效',
      replaceId: 'replace_form.4B_D_no_floor_no_leech',
      replaceTags: ['conflicts_4BR_node'],
      build: (id, rk) => [
        mkRouteReplace(id, rk, 'replace_form.4B_D_no_floor_no_leech'),
        mkEff(id, 'noleech', 'disable_leech', 'grant', 1, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
      ],
    },
    S4pc: { desc: '每付血3次下次P双倍恢复', hint: '去四件套→第3次付血后P回血不再翻倍', mechId: 'mech.S4B_3paid_double_p_heal' },
    MF: {
      monsterFamilyName: '巨人',
      desc: '低血格挡+12',
      hint: '去特绿→≤35%低血时不再获+12格挡',
      build: (id, rk) => [
        mkEff(id, 'blk35', 'block', 'flat', 12, 'pct_point', 'self', {
          condition: { kind: 'all', children: [{ kind: 'route_is', routeKey: rk }, { kind: 'hp_ratio_lte', threshold: 0.35 }] },
        }),
      ],
    },
    R1: { shortName: '巨躯', desc: '生命+15%', hint: '去符语→生命百分比降15%', build: id => [mkEff(id, 'hp', 'life', 'inc', 15, 'pct_point')] },
    R2: { shortName: '怒血', desc: '低血伤70', hint: '去符语→低血增伤降70%', build: id => [mkEff(id, 'll', 'dmg_low_life', 'inc', 70, 'pct_point', 'self', { condition: { kind: 'hp_ratio_lte', threshold: 0.35 } })] },
    rBaseFamilies: ['b04'],
  },
  {
    shorthand: '5A',
    routeKey: 'holy_crusader.A',
    rowTitle: '天轮',
    G: { fam: 'b06', desc: '光环25', hint: '去权杖→光环效果降25%', build: id => [mkEff(id, 'ae', 'aura_effect', 'inc', 25, 'pct_point')] },
    K1: { fam: 'b06', desc: '锤数+1', hint: '去权杖→祝锤同屏上限少1', build: (id, rk) => [mkEff(id, 'fc', 'field_cap', 'flat', 1, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } })] },
    K2: { fam: 'b35', desc: '召回得每锤.3S盾', hint: '去圆盾→召回Q不再按锤数获0.3S护盾', mechId: 'mech.5A_K2_recall_ward_30s', build: (id, rk) => [mkRouteMech(id, rk, 'mech.5A_K2_recall_ward_30s')] },
    D: { fam: 'b31', desc: 'P改为固定敌心场半径+2禁追踪', hint: '去冠→祝锤恢复角色中心且允许T敕令移场', replaceId: 'replace_form.5A_D_fixed_wide_field', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.5A_D_fixed_wide_field')] },
    S4pc: { desc: '召回每锤返3蓝', hint: '去套靴→无召回返蓝，场周期不归FCR', mechId: 'mech.S5A_recall_mana_3' },
    MF: {
      monsterFamilyName: '幽魂',
      desc: '锤时长+25F',
      hint: '去特绿→祝锤基础持续时间少25F',
      build: (id, rk) => [mkEff(id, 'hd', 'hammer_duration_delta_frames', 'flat', 25, 'frame', 'self', { condition: { kind: 'route_is', routeKey: rk } })],
    },
    R1: { shortName: '旋圣', desc: '场速20', hint: '去符语→场周期速降20', build: id => [mkEff(id, 'ps', 'period_speed', 'flat', 20, 'pct_point')] },
    R2: { shortName: '圣辉', desc: '魔点40法术', hint: '去符语→法术魔点降40', build: id => [mkEff(id, 'fm', 'flat_spell_magic', 'flat', 40, 'point')] },
    rBaseFamilies: ['b06'],
  },
  {
    shorthand: '5B',
    routeKey: 'holy_crusader.B',
    rowTitle: '铁律',
    G: { fam: 'b35', desc: 'FBR40', hint: '去圆盾→FBR降40', build: id => [mkEff(id, 'fbr', 'fbr', 'flat', 40, 'pct_point')] },
    K1: { fam: 'b34', desc: '反击积2裁决', hint: '去塔盾→格挡反击仅积1层裁决', mechId: 'mech.5B_K1_block_2_judgment', build: (id, rk) => [mkRouteMech(id, rk, 'mech.5B_K1_block_2_judgment')] },
    K2: { fam: 'b05', desc: '满裁决破甲降物抗10持续50F', hint: '去钉锤→满裁决Q不再对目标挂50F物抗−10', mechId: 'mech.5B_K2_q_shred_phys_10', build: (id, rk) => [mkRouteMech(id, rk, 'mech.5B_K2_q_shred_phys_10')] },
    D: { fam: 'b27', desc: '挡反翻倍主动武器项归零', hint: '去板甲→格挡反击回原倍且P/Q恢复武器W项', mechId: 'mech.5B_D_double_thorn_zero_w', build: (id, rk) => [mkRouteMech(id, rk, 'mech.5B_D_double_thorn_zero_w')] },
    S4pc: { desc: '格挡后下一P不耗蓝且−3F', hint: '去四件套→格挡后下一盾撞P仍耗蓝且不减3F', mechId: 'mech.S5B_block_free_fast_p' },
    MF: { monsterFamilyName: '铁卫', desc: '格挡回5蓝', hint: '去特绿→格挡不再回5蓝', mechId: 'mech.MF5B_block_mana_5' },
    R1: { shortName: '荆壁', desc: '反伤120', hint: '去符语→固定反伤降120', build: id => [mkEff(id, 'rf', 'reflect_phys', 'flat', 120, 'point')] },
    R2: { shortName: '固盾', desc: '格挡15', hint: '去符语→格挡降15点', build: id => [mkEff(id, 'blk', 'block', 'flat', 15, 'pct_point')] },
    rBaseFamilies: ['b34'],
  },
  {
    shorthand: '6A',
    routeKey: 'shadow_assassin.A',
    rowTitle: '织网',
    G: { fam: 'b09', desc: '部署30', hint: '去爪→部署速降30', build: id => [mkEff(id, 'ds', 'deploy_speed', 'flat', 30, 'pct_point')] },
    K1: { fam: 'b09', desc: '首塔同步开火一次', hint: '去爪→空场部署首座哨卫不再落地同步开火', mechId: 'mech.6A_K1_first_sentry_instant_fire', build: (id, rk) => [mkRouteMech(id, rk, 'mech.6A_K1_first_sentry_instant_fire')] },
    K2: { fam: 'b29', desc: '塔死亡放.5S电范围', hint: '去兜帽→哨卫到期或超载拆除不再放0.5S电爆', mechId: 'mech.6A_K2_sentry_death_50s', build: (id, rk) => [mkRouteMech(id, rk, 'mech.6A_K2_sentry_death_50s')] },
    D: { fam: 'b42', desc: '塔限1周期减半', hint: '去项链→哨卫上限恢复且射击周期恢复', mechId: 'mech.6A_D_solo_sentry_half_period', build: (id, rk) => [mkRouteMech(id, rk, 'mech.6A_D_solo_sentry_half_period')] },
    S4pc: { desc: '超载后下一部署免蓝', hint: '去四件套→超载Q后首次部署P仍需耗蓝', mechId: 'mech.S6A_overload_free_deploy' },
    MF: { monsterFamilyName: '傀儡', desc: '塔余寿低于50F攻速40', hint: '去特绿→哨卫余寿<50F时不再获+40机关攻速', mechId: 'mech.MF6A_low_life_sentry_ias_40' },
    R1: { shortName: '增哨', desc: '塔+1', hint: '去符语→哨卫上限少1', build: id => [mkEff(id, 'sc', 'sentry_cap', 'flat', 1, 'count')] },
    R2: { shortName: '疾机', desc: '机关速25', hint: '去符语→机关攻速降25', build: id => [mkEff(id, 'ti', 'trap_ias', 'flat', 25, 'pct_point', 'trap')] },
    rBaseFamilies: ['b09'],
  },
  {
    shorthand: '6B',
    routeKey: 'shadow_assassin.B',
    rowTitle: '朝凰',
    G: { fam: 'b43', desc: 'IAS30', hint: '去手→IAS降30', build: id => [mkEff(id, 'ias', 'ias', 'flat', 30, 'pct_point')] },
    K1: { fam: 'b09', desc: '双爪P额外1球', hint: '去爪→双爪聚爪P每次仅获1球', mechId: 'mech.6B_K1_dual_claw_extra_charge', build: (id, rk) => [mkRouteMech(id, rk, 'mech.6B_K1_dual_claw_extra_charge')] },
    K2: { fam: 'b47', desc: '耗球每颗回2蓝', hint: '去腰带→凤凰Q消耗聚气球不再回蓝', mechId: 'mech.6B_K2_consume_charge_mana_2', build: (id, rk) => [mkRouteMech(id, rk, 'mech.6B_K2_consume_charge_mana_2')] },
    D: { fam: 'b44', desc: 'Q改为单体每球再+.2W火', hint: '去手→凤凰Q恢复范围且每球回原系数', replaceId: 'replace_form.6B_D_single_extra_20w', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.6B_D_single_extra_20w')] },
    S4pc: { desc: '满球释放追击.5W火', hint: '去四件套→满6球施放Q不再追加0.5W火追击', mechId: 'mech.S6B_full_charge_50w_fire' },
    MF: { monsterFamilyName: '夜刃', desc: '零球P−2F', hint: '去特绿→零球起手P不再减2F', mechId: 'mech.MF6B_zero_charge_p_fast_2f' },
    R1: { shortName: '锁气', desc: '保留25', hint: '去符语→保留少25点；极端全保仍至少耗1', build: id => [mkEff(id, 'cr', 'charge_retention', 'flat', 25, 'pct_point')] },
    R2: { shortName: '凰武', desc: '武学60', hint: '去符语→武学增伤降60%', build: id => [mkEff(id, 'dm', 'dmg_martial', 'inc', 60, 'pct_point')] },
    rBaseFamilies: ['b09'],
  },
  {
    shorthand: '7A',
    routeKey: 'valkyrie_ranger.A',
    rowTitle: '猎月',
    G: { fam: 'b36', desc: '穿刺45', hint: '去箭袋→穿刺率降45点', build: id => [mkEff(id, 'prc', 'pierce_chance', 'flat', 45, 'pct_point')] },
    K1: { fam: 'b11', desc: 'P折返', hint: '去长弓→穿云P不再折返', mechId: 'mech.7A_K1_p_return', build: (id, rk) => [mkRouteMech(id, rk, 'mech.7A_K1_p_return')] },
    K2: {
      fam: 'b36',
      desc: '齐射集中余箭最多2；带火分量齐射首落点3格4敌爆.35火基础',
      hint: '去箭袋→火仍在、落点爆炸归零且齐射余箭不再集中',
      mechId: 'mech.7A_K2_scatter_and_fire_burst',
      build: (id, rk) => [mkRouteMech(id, rk, 'mech.7A_K2_scatter_and_fire_burst')],
    },
    D: { fam: 'b12', desc: 'Q改为单发3W需满瞄准', hint: '去重弓→群敌齐射恢复无需瞄准多箭形态', replaceId: 'replace_form.7A_D_single_3w_full_aim', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.7A_D_single_3w_full_aim')] },
    S4pc: { desc: 'P命中新敌再得1瞄准', hint: '去四件套→切换命中新目标不再额外+1瞄准', mechId: 'mech.S7A_new_target_extra_aim' },
    MF: { monsterFamilyName: '猎手', desc: '标记敌穿刺必成', hint: '去特绿→对猎印标记目标不再保底100%穿刺', mechId: 'mech.MF7A_marked_guaranteed_pierce' },
    R1: { shortName: '连羽', desc: '初弹+1', hint: '去符语→初弹少1', build: id => [mkEff(id, 'prj', 'projectile_count', 'flat', 1, 'count')] },
    R2: { shortName: '回弦', desc: '折返', hint: '去符语→失去折返授权', build: id => [mkEff(id, 'ret', 'authorize_return', 'grant', 1, 'count')] },
    rBaseFamilies: ['b10', 'b11', 'b12', 'b14'],
  },
  {
    shorthand: '7B',
    routeKey: 'valkyrie_ranger.B',
    rowTitle: '枝雷',
    G: { fam: 'b15', desc: '电点55攻击', hint: '去投枪→攻击电点降55', build: id => [mkEff(id, 'fl', 'flat_attack_light', 'flat', 55, 'point')] },
    K1: { fam: 'b15', desc: '连锁后仍留1分支', hint: '去投枪→投枪发生连锁后不再保留1分裂分支', mechId: 'mech.7B_K1_chain_keep_1_split', build: (id, rk) => [mkRouteMech(id, rk, 'mech.7B_K1_chain_keep_1_split')] },
    K2: { fam: 'b33', desc: '满势Q附.6S电', hint: '去轻盾→满4势雷裂Q不再附0.6S电副击', mechId: 'mech.7B_K2_full_mom_60s_light', build: (id, rk) => [mkRouteMech(id, rk, 'mech.7B_K2_full_mom_60s_light')] },
    D: {
      fam: 'b44',
      desc: '分裂+2禁折返',
      hint: '去手→分裂数降2且恢复引索T折返能力',
      build: (id, rk) => [
        mkEff(id, 'sp', 'split_count', 'flat', 2, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
        mkEff(id, 'noret', 'disable_return', 'grant', 1, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
      ],
    },
    S4pc: { desc: '未分裂的Q返5蓝', hint: '去四件套→单敌无分裂命中目标的Q不再返5蓝', mechId: 'mech.S7B_unsplit_q_refund_5' },
    MF: {
      monsterFamilyName: '枪妖',
      desc: '分裂子弹电穿15',
      hint: '去特绿→分裂派生段电穿降15点',
      build: (id, rk) => [
        mkEff(id, 'spl', 'pierce_light', 'flat', 15, 'pct_point', 'self', {
          condition: { kind: 'all', children: [{ kind: 'route_is', routeKey: rk }, { kind: 'has_tag', tag: 'split' }] },
        }),
      ],
    },
    R1: { shortName: '分枝', desc: '分裂+1', hint: '去符语→分裂数少1', build: id => [mkEff(id, 'sp', 'split_count', 'flat', 1, 'count')] },
    R2: { shortName: '跃弧', desc: '连锁+1', hint: '去符语→连锁跳数少1', build: id => [mkEff(id, 'ch', 'chain_count', 'flat', 1, 'count')] },
    rBaseFamilies: ['b15'],
  },
  {
    shorthand: '8A',
    routeKey: 'primal_druid.A',
    rowTitle: '风穴',
    G: { fam: 'b22', desc: '场速20', hint: '去自然杖→场周期速降20', build: id => [mkEff(id, 'ps', 'period_speed', 'flat', 20, 'pct_point')] },
    K1: { fam: 'b22', desc: '龙卷上限+1', hint: '去自然杖→龙卷同屏上限少1', mechId: 'mech.8A_K1_tornado_cap_1', build: (id, rk) => [mkRouteMech(id, rk, 'mech.8A_K1_tornado_cap_1')] },
    K2: { fam: 'b31', desc: '火山到期爆.6S火范围', hint: '去K2→到期不爆，火山周期仍原值', mechId: 'mech.8A_K2_volcano_expire_60s', build: (id, rk) => [mkRouteMech(id, rk, 'mech.8A_K2_volcano_expire_60s')] },
    D: { fam: 'b42', desc: '火山改为跟随场周期+6F', hint: '去项链→火山恢复定点场且基础周期减6F', replaceId: 'replace_form.8A_D_tracking_volcano_slow6f', build: (id, rk) => [mkRouteReplace(id, rk, 'replace_form.8A_D_tracking_volcano_slow6f')] },
    S4pc: { desc: '两场重叠每25F拉敌1格', hint: '去四件套→龙卷与火山重叠时不再每25F拉近敌人', mechId: 'mech.S8A_overlap_pull_25f' },
    MF: { monsterFamilyName: '炎灵', desc: '火山点燃延长25F', hint: '去特绿→火山Q施加的点燃基础时长回100F', mechId: 'mech.MF8A_volcano_ignite_plus_25f' },
    R1: { shortName: '延岚', desc: '场时长40', hint: '去符语→场时长降40%', build: id => [mkEff(id, 'fd', 'field_duration', 'inc', 40, 'pct_point')] },
    R2: { shortName: '燎原', desc: '点燃率45', hint: '去符语→点燃率降45点', build: id => [mkEff(id, 'ig', 'ignite_chance', 'flat', 45, 'pct_point')] },
    rBaseFamilies: ['b22'],
  },
  {
    shorthand: '8B',
    routeKey: 'primal_druid.B',
    rowTitle: '兽主',
    G: { fam: 'b30', desc: '甲300', hint: '去战盔→护甲降300', build: id => [mkEff(id, 'arm', 'armor', 'flat', 300, 'point')] },
    K1: {
      fam: 'b03',
      desc: '狼与P同目标时狼速+30；狼自身物转电100%（不转角色）',
      hint: '换03→狼物理且无同目标+30速，本体不因狼转电',
      mechId: 'mech.8B_K1_wolf_focus_ias_and_light',
      build: (id, rk) => [
        mkRouteMech(id, rk, 'mech.8B_K1_wolf_focus_ias_and_light'),
        mkEff(id, 'wcv', 'convert_element', 'convert', 100, 'pct_point', 'summon', {
          fromElement: 'phys',
          toElement: 'light',
          condition: { kind: 'all', children: [{ kind: 'route_is', routeKey: rk }, { kind: 'has_tag', tag: 'summon_wolf' }] },
        }),
      ],
    },
    K2: { fam: 'b27', desc: '熊Q附护甲×.08', hint: '去甲→Q护甲系数从0.18回0.10，熊仍在', mechId: 'mech.8B_K2_bear_q_armor_08', build: (id, rk) => [mkRouteMech(id, rk, 'mech.8B_K2_bear_q_armor_08')] },
    D: {
      fam: 'b47',
      desc: '狼上限+2自身甲−30%',
      hint: '去皮带→狼上限少2且自身护甲回升',
      build: (id, rk) => [
        mkEff(id, 'wc', 'wolf_cap', 'flat', 2, 'count', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
        mkEff(id, 'arm', 'armor', 'inc', -30, 'pct_point', 'self', { condition: { kind: 'route_is', routeKey: rk } }),
      ],
    },
    S4pc: { desc: '震地命令狼协击各.25S', hint: '去四件套→震地Q不再触发在场狂狼0.25S协击', mechId: 'mech.S8B_slam_wolf_assist_25s' },
    MF: { monsterFamilyName: '野狼', desc: '野性满时物减8', hint: '去特绿→满4野性时不再获+8物减', mechId: 'mech.MF8B_full_feral_pdr_8' },
    R1: { shortName: '裂爪', desc: '流血率45', hint: '去符语→流血率降45点', build: id => [mkEff(id, 'bl', 'bleed_chance', 'flat', 45, 'pct_point')] },
    R2: { shortName: '兽牙', desc: '召唤物点45', hint: '去符语→召唤物点降45', build: id => [mkEff(id, 'fp', 'flat_summon_phys', 'flat', 45, 'point', 'summon')] },
    rBaseFamilies: ['b03'],
  },
];

// ==================== 3. Supplementary Uniques U65–U72 & 3 Endgame Limited Relics ====================

const RAW_U65_TO_U72: ReadonlyArray<{
  id: string;
  alias: string;
  name: string;
  fam: string;
  st: AcquisitionStageV3;
  role: FixedUniqueSpecV3['roleKind'];
  uniqueRingMech?: boolean;
  desc: string;
  hint: string;
  build: (id: string) => EffectSpecV3[];
}> = [
  {
    id: 'uniq.u65_windstrider',
    alias: 'U65',
    name: '旅风',
    fam: 'b45',
    st: 'M',
    role: 'supplementary',
    desc: '移速35脱战回蓝翻倍',
    hint: '去靴→移速降35且脱战回蓝回1倍',
    build: id => [mkEff(id, 'frw', 'frw', 'flat', 35, 'pct_point'), mkEff(id, 'oom', 'out_of_combat_mana_regen_mult', 'inc', 100, 'pct_point')],
  },
  {
    id: 'uniq.u66_homeward',
    alias: 'U66',
    name: '归途',
    fam: 'b47',
    st: 'M',
    role: 'supplementary',
    desc: '寻魔35全抗15',
    hint: '去皮带→寻魔降35、全抗降15',
    build: id => [mkEff(id, 'mf', 'magic_find', 'flat', 35, 'pct_point'), mkEff(id, 'res', 'res_all', 'flat', 15, 'pct_point')],
  },
  {
    id: 'uniq.u67_inversion',
    alias: 'U67',
    name: '反演',
    fam: 'b39',
    st: 'H',
    role: 'route_core',
    desc: '魔转物100',
    hint: '去典籍→100%魔法转物理消失',
    build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 100, 'pct_point', 'self', { fromElement: 'magic', toElement: 'phys' })],
  },
  {
    id: 'uniq.u68_reversescale',
    alias: 'U68',
    name: '逆鳞',
    fam: 'b42',
    st: 'H',
    role: 'route_core',
    desc: '毒转冰100',
    hint: '去项链→100%毒素转冰冷消失',
    build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 100, 'pct_point', 'self', { fromElement: 'poison', toElement: 'cold' })],
  },
  {
    id: 'uniq.u69_frostbone',
    alias: 'U69',
    name: '霜骨',
    fam: 'b37',
    st: 'H',
    role: 'route_core',
    desc: '召唤物转冰100',
    hint: '去魂匣→骷髅冰变物，角色刻骨始终物理',
    build: id => [mkEff(id, 'scv', 'convert_element', 'convert', 100, 'pct_point', 'summon', { fromElement: 'phys', toElement: 'cold' })],
  },
  {
    id: 'uniq.u70_splitmirror',
    alias: 'U70',
    name: '裂镜',
    fam: 'b38',
    st: 'H',
    role: 'route_core',
    desc: '授权一次深2（行22落雷命中可触发霜刺，不可反向）',
    hint: '去星盘→落雷命中不再链式触发深2霜刺',
    build: id => [
      mkEff(id, 'd2', 'authorize_trigger_depth2', 'grant', 1, 'count', 'self', {
        matchTags: ['proc_a22_lightning_bolt', 'target_proc_a22_frost_spike'],
      }),
    ],
  },
  {
    id: 'uniq.u71_silence',
    alias: 'U71',
    name: '缄默',
    fam: 'b41',
    st: 'H',
    role: 'route_drawback',
    uniqueRingMech: true,
    desc: '禁暴击持续伤90',
    hint: '去戒→恢复暴击，持续增伤少90%',
    build: id => [mkEff(id, 'zc', 'zero_crit', 'grant', 1, 'count'), mkEff(id, 'dot', 'dmg_dot', 'inc', 90, 'pct_point')],
  },
  {
    id: 'uniq.u72_lonebanner',
    alias: 'U72',
    name: '孤旗',
    fam: 'b40',
    st: 'H',
    role: 'route_drawback',
    desc: '佣兵速50本人伤−35%',
    hint: '去U72→佣兵攻速下降50、本人总普增回升35%',
    build: id => [mkEff(id, 'mi', 'mercenary_ias', 'flat', 50, 'pct_point', 'mercenary'), mkEff(id, 'sd', 'dmg_all', 'inc', -35, 'pct_point', 'self')],
  },
];

export const ORDINARY_136_UNIQUES_V3: readonly FixedUniqueSpecV3[] = (() => {
  const list: FixedUniqueSpecV3[] = [];

  // 1. U01–U64 (`64` items)
  RAW_U01_TO_U64.forEach((row, idx) => {
    const [id, mainName] = CLASSIC_64_IDENTITY[idx];
    const code = `U${String(idx + 1).padStart(2, '0')}`;
    list.push({
      id,
      aliasCode: code,
      displayName: mainName,
      familyCode: row.fam,
      stage: row.st,
      roleKind: 'classic',
      grailVolume: 'classic',
      fixedSockets: row.fixedSockets ?? 0,
      hasUniqueRingMechanism: row.uniqueRingMech,
      sourceKeys: [`drop:world_${row.st.toLowerCase()}`, `catalog:${code}`],
      summaryDesc: row.desc,
      removalCounterexampleHint: row.hint,
      effects: row.buildEffects(id),
    });
  });

  // 2. Route Pack `16 × 4 = 64` items (`G / K1 / K2 / D`)
  const colSuffixNames: Readonly<Record<'G' | 'K1' | 'K2' | 'D', string>> = {
    G: '旅具',
    K1: '核心',
    K2: '异相',
    D: '誓约',
  };
  for (const rRow of ROUTE_PACK_16_ROWS_V3) {
    const sh = rRow.shorthand;
    // G (stage M, general)
    const idG = `uniq.${sh}.G`;
    list.push({
      id: idG,
      aliasCode: `${sh}-G`,
      displayName: `${rRow.rowTitle}${colSuffixNames.G}`,
      familyCode: rRow.G.fam,
      stage: 'M',
      roleKind: 'route_general',
      grailVolume: 'build',
      fixedSockets: 0,
      sourceKeys: ['drop:world_m', `catalog:${sh}-G`],
      summaryDesc: rRow.G.desc,
      removalCounterexampleHint: rRow.G.hint,
      effects: rRow.G.build(idG),
    });

    // K1 (stage H, route-gated core)
    const idK1 = `uniq.${sh}.K1`;
    list.push({
      id: idK1,
      aliasCode: `${sh}-K1`,
      displayName: `${rRow.rowTitle}${colSuffixNames.K1}`,
      familyCode: rRow.K1.fam,
      stage: 'H',
      roleKind: 'route_core',
      grailVolume: 'build',
      routeRestriction: rRow.routeKey,
      fixedSockets: 0,
      sourceKeys: ['drop:world_h', `catalog:${sh}-K1`],
      summaryDesc: `【限${sh}】${rRow.K1.desc}`,
      removalCounterexampleHint: rRow.K1.hint,
      effects: rRow.K1.build(idK1, rRow.routeKey),
    });

    // K2 (stage H, route-gated core)
    const idK2 = `uniq.${sh}.K2`;
    list.push({
      id: idK2,
      aliasCode: `${sh}-K2`,
      displayName: `${rRow.rowTitle}${colSuffixNames.K2}`,
      familyCode: rRow.K2.fam,
      stage: 'H',
      roleKind: 'route_core',
      grailVolume: 'build',
      routeRestriction: rRow.routeKey,
      fixedSockets: 0,
      sourceKeys: ['drop:world_h', `catalog:${sh}-K2`],
      summaryDesc: `【限${sh}】${rRow.K2.desc}`,
      removalCounterexampleHint: rRow.K2.hint,
      effects: rRow.K2.build(idK2, rRow.routeKey),
    });

    // D (stage H, route-gated drawback)
    const idD = `uniq.${sh}.D`;
    list.push({
      id: idD,
      aliasCode: `${sh}-D`,
      displayName: `${rRow.rowTitle}${colSuffixNames.D}`,
      familyCode: rRow.D.fam,
      stage: 'H',
      roleKind: 'route_drawback',
      grailVolume: 'build',
      routeRestriction: rRow.routeKey,
      fixedSockets: 0,
      sourceKeys: ['drop:world_h', `catalog:${sh}-D`],
      summaryDesc: `【限${sh}】${rRow.D.desc}`,
      removalCounterexampleHint: rRow.D.hint,
      effects: rRow.D.build(idD, rRow.routeKey),
    });
  }

  // 3. U65–U72 (`8` items)
  for (const sup of RAW_U65_TO_U72) {
    list.push({
      id: sup.id,
      aliasCode: sup.alias,
      displayName: sup.name,
      familyCode: sup.fam,
      stage: sup.st,
      roleKind: sup.role,
      grailVolume: 'build',
      fixedSockets: 0,
      hasUniqueRingMechanism: sup.uniqueRingMech,
      sourceKeys: [`drop:world_${sup.st.toLowerCase()}`, `catalog:${sup.alias}`],
      summaryDesc: sup.desc,
      removalCounterexampleHint: sup.hint,
      effects: sup.build(sup.id),
    });
  }

  return list;
})();

export const ENDGAME_3_RELICS_V3: readonly FixedUniqueSpecV3[] = [
  {
    id: 'uniq_wt3_reaper_blade',
    aliasCode: 'RELIC01',
    displayName: '马萨伊尔的夺魂冥镰',
    familyCode: 'b32',
    stage: 'E',
    roleKind: 'endgame_relic',
    grailVolume: 'endgame',
    fixedSockets: 0,
    sourceKeys: ['endgame:red_portal_pandemonium'],
    summaryDesc: '击杀回5%最大生命',
    removalCounterexampleHint: '去夺魂镰→击杀敌人不再回复5%最大血',
    effects: [mkEff('uniq_wt3_reaper_blade', 'lok', 'life_on_kill_pct', 'flat', 5, 'pct_point')],
  },
  {
    id: 'uniq_wt3_tragoul_crown',
    aliasCode: 'RELIC02',
    displayName: '塔格奥的星骸创世冕',
    familyCode: 'b31',
    stage: 'E',
    roleKind: 'endgame_relic',
    grailVolume: 'endgame',
    fixedSockets: 0,
    sourceKeys: ['endgame:pinnacle_reaper'],
    summaryDesc: '全技能+2',
    removalCounterexampleHint: '去星骸冕→P/Q/T/U有效技能等级各降2',
    effects: [mkEff('uniq_wt3_tragoul_crown', 'all2', 'soft_rank_all', 'flat', 2, 'count')],
  },
  {
    id: 'uniq_wt3_nephalem_ring',
    aliasCode: 'RELIC03',
    displayName: '奈非天原罪破界戒',
    familyCode: 'b40',
    stage: 'E',
    roleKind: 'endgame_relic',
    grailVolume: 'endgame',
    fixedSockets: 0,
    hasUniqueRingMechanism: true,
    sourceKeys: ['endgame:wt3_boss'],
    summaryDesc: '最高伤系穿透18（以面板转换基础判定，平手按向量序）',
    removalCounterexampleHint: '去破界戒→最高转换基础系的+18穿透消失',
    effects: [mkEff('uniq_wt3_nephalem_ring', 'hcp', 'highest_converted_elem_pierce', 'flat', 18, 'pct_point')],
  },
];

// ==================== 4. Sets (`16` Main Sets × 4 + `14` Covenant Sets × 3 = `106` Set Pieces) ====================

export interface SetBonusTierSpecV3 {
  bonusDefId: string;
  requiredPieces: 2 | 3 | 4;
  summaryDesc: string;
  effects: readonly EffectSpecV3[];
}

export interface SetPieceSpecV3 {
  id: string;
  aliasCode: string;
  setId: string;
  pieceIndex: 1 | 2 | 3 | 4;
  displayName: string;
  familyCode: string;
  stage: 'M';
  summaryDesc: string;
  removalCounterexampleHint: string;
  effects: readonly EffectSpecV3[];
}

export interface SetFamilySpecV3 {
  setId: string;
  setKind: 'primary_route' | 'covenant';
  displayName: string;
  routeRestriction?: RouteKeyV3;
  pieceIds: readonly string[];
  bonuses: readonly SetBonusTierSpecV3[];
}

const COVENANT_14_RAW: ReadonlyArray<{
  code: string;
  name: string;
  desc2: string;
  desc3: string;
  build2: (id: string) => EffectSpecV3[];
  build3: (id: string) => EffectSpecV3[];
}> = [
  { code: 'C01', name: '腐蚀', desc2: '施毒率35', desc3: '授权毒爆', build2: id => [mkEff(id, 'pc', 'poison_chance', 'flat', 35, 'pct_point')], build3: id => [mkEff(id, 'pb', 'authorize_poison_burst', 'grant', 1, 'count')] },
  { code: 'C02', name: '机群', desc2: '部署速25', desc3: '塔数+1', build2: id => [mkEff(id, 'ds', 'deploy_speed', 'flat', 25, 'pct_point')], build3: id => [mkEff(id, 'sc', 'sentry_cap', 'flat', 1, 'count')] },
  { code: 'C03', name: '兽群', desc2: '召唤速20', desc3: '狼+1', build2: id => [mkEff(id, 'si', 'summon_ias', 'flat', 20, 'pct_point', 'summon')], build3: id => [mkEff(id, 'wc', 'wolf_cap', 'flat', 1, 'count')] },
  { code: 'C04', name: '交织', desc2: '反应伤40', desc3: '授权热冲击', build2: id => [mkEff(id, 'rx', 'dmg_reaction', 'inc', 40, 'pct_point')], build3: id => [mkEff(id, 'ts', 'authorize_thermal_shock', 'grant', 1, 'count')] },
  { code: 'C05', name: '蓄能', desc2: '蓝量20%', desc3: '每实付30蓝得盾40', build2: id => [mkEff(id, 'mp', 'mana', 'inc', 20, 'pct_point')], build3: id => [mkEff(id, 'mpw', 'mana_paid_30_to_ward', 'flat', 40, 'point')] },
  { code: 'C06', name: '连祷', desc2: '触发伤40', desc3: '命中落雷20', build2: id => [mkEff(id, 'ts', 'dmg_triggered_spell', 'inc', 40, 'pct_point')], build3: id => [mkEff(id, 'tr', 'trigger_on_hit', 'trigger', 20, 'pct_point', 'self', { refId: 'proc.a22_lightning_bolt', group: 'a22_proc', icdFrames: 10, matchTags: ['direct'] })] },
  { code: 'C07', name: '群星', desc2: '场速15', desc3: '场时长50', build2: id => [mkEff(id, 'ps', 'period_speed', 'flat', 15, 'pct_point')], build3: id => [mkEff(id, 'fd', 'field_duration', 'inc', 50, 'pct_point')] },
  { code: 'C08', name: '远征', desc2: '佣兵全抗25', desc3: '佣兵分担15%', build2: id => [mkEff(id, 'mr', 'mercenary_res_all', 'flat', 25, 'pct_point', 'mercenary')], build3: id => [mkEff(id, 'ms', 'mercenary_damage_sharing', 'flat', 15, 'pct_point')] },
  { code: 'C09', name: '棘墙', desc2: '格挡12', desc3: '反伤180', build2: id => [mkEff(id, 'blk', 'block', 'flat', 12, 'pct_point')], build3: id => [mkEff(id, 'rf', 'reflect_phys', 'flat', 180, 'point')] },
  { code: 'C10', name: '血河', desc2: '流血率40', desc3: '授权持续汲取', build2: id => [mkEff(id, 'bl', 'bleed_chance', 'flat', 40, 'pct_point')], build3: id => [mkEff(id, 'dl', 'authorize_dot_leech', 'grant', 1, 'count')] },
  { code: 'C11', name: '铸骨', desc2: '统御35', desc3: '授权召唤链接', build2: id => [mkEff(id, 'cmd', 'command', 'flat', 35, 'point')], build3: id => [mkEff(id, 'sl', 'authorize_summon_leech_link', 'grant', 1, 'count')] },
  { code: 'C12', name: '鸣弦', desc2: '穿刺40', desc3: '授权折返', build2: id => [mkEff(id, 'prc', 'pierce_chance', 'flat', 40, 'pct_point')], build3: id => [mkEff(id, 'ret', 'authorize_return', 'grant', 1, 'count')] },
  { code: 'C13', name: '霜环', desc2: '寒量40', desc3: '授权碎裂', build2: id => [mkEff(id, 'cg', 'chill_gain', 'inc', 40, 'pct_point')], build3: id => [mkEff(id, 'sh', 'authorize_shatter', 'grant', 1, 'count')] },
  {
    code: 'C14',
    name: '绝念',
    desc2: '低血伤60',
    desc3: '低血获法盾',
    build2: id => [mkEff(id, 'll', 'dmg_low_life', 'inc', 60, 'pct_point', 'self', { condition: { kind: 'hp_ratio_lte', threshold: 0.35 } })],
    build3: id => [mkEff(id, 'ms', 'mana_shield_enable', 'grant', 1, 'count', 'self', { condition: { kind: 'hp_ratio_lte', threshold: 0.35 } })],
  },
];

export const ALL_30_SET_FAMILIES_V3: readonly SetFamilySpecV3[] = [];
export const ALL_106_SET_PIECES_V3: readonly SetPieceSpecV3[] = (() => {
  const pieces: SetPieceSpecV3[] = [];
  const families = ALL_30_SET_FAMILIES_V3 as SetFamilySpecV3[];

  const mainSlotSpecs: ReadonlyArray<{
    idx: 1 | 2 | 3 | 4;
    fam: string;
    suffixName: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { idx: 1, fam: 'b29', suffixName: '冠', desc: '生命80', hint: '去套头→生命降80且套装件数−1', build: id => [mkEff(id, 'hp', 'life', 'flat', 80, 'point')] },
    { idx: 2, fam: 'b26', suffixName: '铠', desc: '全抗15', hint: '去套甲→全抗降15且套装件数−1', build: id => [mkEff(id, 'res', 'res_all', 'flat', 15, 'pct_point')] },
    { idx: 3, fam: 'b43', suffixName: '手', desc: '击回6', hint: '去套手→击回降6且套装件数−1', build: id => [mkEff(id, 'loh', 'life_on_hit', 'flat', 6, 'point')] },
    { idx: 4, fam: 'b45', suffixName: '靴', desc: 'FRW25', hint: '去套靴→FRW降25且套装件数−1', build: id => [mkEff(id, 'frw', 'frw', 'flat', 25, 'pct_point')] },
  ];

  // 16 Primary Route Sets (`S1A` .. `S8B`)
  for (const rRow of ROUTE_PACK_16_ROWS_V3) {
    const sh = rRow.shorthand;
    const setId = `S${sh}`;
    const pIds: string[] = [];
    for (const sl of mainSlotSpecs) {
      const id = `set.${setId}.${sl.idx}`;
      pIds.push(id);
      pieces.push({
        id,
        aliasCode: `${setId}.${sl.idx}`,
        setId,
        pieceIndex: sl.idx,
        displayName: `${rRow.rowTitle}之${sl.suffixName}`,
        familyCode: sl.fam,
        stage: 'M',
        summaryDesc: sl.desc,
        removalCounterexampleHint: sl.hint,
        effects: sl.build(id),
      });
    }

    const b2 = `set_bonus.${setId}.2pc`;
    const b3 = `set_bonus.${setId}.3pc`;
    const b4 = `set_bonus.${setId}.4pc`;
    families.push({
      setId,
      setKind: 'primary_route',
      displayName: `${rRow.rowTitle}主套`,
      routeRestriction: rRow.routeKey,
      pieceIds: pIds,
      bonuses: [
        {
          bonusDefId: b2,
          requiredPieces: 2,
          summaryDesc: `【限${sh}】P+1`,
          effects: [mkEff(b2, 'p1', 'soft_rank_P', 'flat', 1, 'count', 'self', { condition: { kind: 'route_is', routeKey: rRow.routeKey } })],
        },
        {
          bonusDefId: b3,
          requiredPieces: 3,
          summaryDesc: `【限${sh}】Q+1`,
          effects: [mkEff(b3, 'q1', 'soft_rank_Q', 'flat', 1, 'count', 'self', { condition: { kind: 'route_is', routeKey: rRow.routeKey } })],
        },
        {
          bonusDefId: b4,
          requiredPieces: 4,
          summaryDesc: `【限${sh}】${rRow.S4pc.desc}`,
          effects: [mkRouteMech(b4, rRow.routeKey, rRow.S4pc.mechId)],
        },
      ],
    });
  }

  // 14 Covenant Sets (`C01` .. `C14`)
  const covSlotSpecs: ReadonlyArray<{
    idx: 1 | 2 | 3;
    fam: string;
    suffixName: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { idx: 1, fam: 'b42', suffixName: '链', desc: '全抗12', hint: '去契约颈→全抗降12且契约套少1件', build: id => [mkEff(id, 'res', 'res_all', 'flat', 12, 'pct_point')] },
    { idx: 2, fam: 'b47', suffixName: '带', desc: '生命90', hint: '去契约腰→生命降90且契约套少1件', build: id => [mkEff(id, 'hp', 'life', 'flat', 90, 'point')] },
    { idx: 3, fam: 'b41', suffixName: '戒', desc: '法力90', hint: '去契约戒→法力降90且契约套少1件', build: id => [mkEff(id, 'mp', 'mana', 'flat', 90, 'point')] },
  ];

  for (const cov of COVENANT_14_RAW) {
    const pIds: string[] = [];
    for (const sl of covSlotSpecs) {
      const id = `set.${cov.code}.${sl.idx}`;
      pIds.push(id);
      pieces.push({
        id,
        aliasCode: `${cov.code}.${sl.idx}`,
        setId: cov.code,
        pieceIndex: sl.idx,
        displayName: `${cov.name}契约之${sl.suffixName}`,
        familyCode: sl.fam,
        stage: 'M',
        summaryDesc: sl.desc,
        removalCounterexampleHint: sl.hint,
        effects: sl.build(id),
      });
    }

    const b2 = `set_bonus.${cov.code}.2pc`;
    const b3 = `set_bonus.${cov.code}.3pc`;
    families.push({
      setId: cov.code,
      setKind: 'covenant',
      displayName: `${cov.name}契约`,
      pieceIds: pIds,
      bonuses: [
        { bonusDefId: b2, requiredPieces: 2, summaryDesc: cov.desc2, effects: cov.build2(b2) },
        { bonusDefId: b3, requiredPieces: 3, summaryDesc: cov.desc3, effects: cov.build3(b3) },
      ],
    });
  }

  return pieces;
})();

export const SET_FAMILY_BY_PIECE_ID_V3: Readonly<Record<string, SetFamilySpecV3>> = (() => {
  const map: Record<string, SetFamilySpecV3> = {};
  for (const fam of ALL_30_SET_FAMILIES_V3) {
    for (const pid of fam.pieceIds) {
      map[pid] = fam;
    }
  }
  return map;
})();

// ==================== 5. Monster Infrequents (`34` MIs: `16 MF + 8 MX + 5 MB + 5 ME`) ====================

export interface MonsterInfrequentSpecV3 {
  id: string;
  aliasCode: string;
  displayName: string;
  miSubkind: 'monster_family' | 'elite_affix' | 'act_boss' | 'endgame_boss';
  familyCode: string;
  stage: AcquisitionStageV3;
  randomRollMin: 2;
  randomRollMax: 2 | 4;
  routeRestriction?: RouteKeyV3;
  sourceKeys: readonly string[];
  summaryDesc: string;
  removalCounterexampleHint: string;
  effects: readonly EffectSpecV3[];
}

export const ALL_34_MIS_V3: readonly MonsterInfrequentSpecV3[] = (() => {
  const list: MonsterInfrequentSpecV3[] = [];

  // 16 MF (`MF1A`..`MF8B`, base same as `K1`, stage `M`, random `2–4`)
  ROUTE_PACK_16_ROWS_V3.forEach((rRow, idx) => {
    const sh = rRow.shorthand;
    const id = `mi.MF${sh}`;
    const mapZoneIdx = 1 + (idx % 15);
    const effs = rRow.MF.build
      ? rRow.MF.build(id, rRow.routeKey)
      : [mkRouteMech(id, rRow.routeKey, rRow.MF.mechId!)];
    list.push({
      id,
      aliasCode: `MF${sh}`,
      displayName: `${rRow.MF.monsterFamilyName}之${rRow.rowTitle}遗骸`,
      miSubkind: 'monster_family',
      familyCode: rRow.K1.fam,
      stage: 'M',
      randomRollMin: 2,
      randomRollMax: 4,
      routeRestriction: rRow.routeKey,
      sourceKeys: [`mi_family:${sh}`, `zone:D${mapZoneIdx}`],
      summaryDesc: rRow.MF.desc,
      removalCounterexampleHint: rRow.MF.hint,
      effects: effs,
    });
  });

  // 8 MX (`MX01`..`MX08`, stage `H`, random `2–4`)
  const rawMx: ReadonlyArray<{
    code: string;
    name: string;
    fam: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { code: 'MX01', name: '迅捷猎靴', fam: 'b45', desc: '移速40', hint: '去特绿靴→移速降40', build: id => [mkEff(id, 'frw', 'frw', 'flat', 40, 'pct_point')] },
    { code: 'MX02', name: '装甲重铠', fam: 'b27', desc: '护甲400', hint: '去特绿甲→护甲降400', build: id => [mkEff(id, 'arm', 'armor', 'flat', 400, 'point')] },
    { code: 'MX03', name: '导电灵冕', fam: 'b31', desc: '电穿16', hint: '去特绿冠→电穿降16点', build: id => [mkEff(id, 'pl', 'pierce_light', 'flat', 16, 'pct_point')] },
    { code: 'MX04', name: '灼热铁手', fam: 'b44', desc: '点燃率60', hint: '去特绿手→点燃率降60点', build: id => [mkEff(id, 'ig', 'ignite_chance', 'flat', 60, 'pct_point')] },
    { code: 'MX05', name: '严寒兜帽', fam: 'b29', desc: '寒量50', hint: '去特绿帽→寒量获取降50%', build: id => [mkEff(id, 'cg', 'chill_gain', 'inc', 50, 'pct_point')] },
    { code: 'MX06', name: '剧毒腰索', fam: 'b47', desc: '施毒率60', hint: '去特绿腰→施毒率降60点', build: id => [mkEff(id, 'pc', 'poison_chance', 'flat', 60, 'pct_point')] },
    { code: 'MX07', name: '吸能银环', fam: 'b41', desc: '法吸8', hint: '去特绿戒→法吸降8点', build: id => [mkEff(id, 'sl', 'spell_leech', 'flat', 8, 'pct_point')] },
    { code: 'MX08', name: '狂暴战斧', fam: 'b03', desc: '怒气获取60', hint: '去特绿斧→怒气获取降60%', build: id => [mkEff(id, 'fg', 'fury_gain', 'inc', 60, 'pct_point')] },
  ];
  for (const mx of rawMx) {
    const id = `mi.${mx.code}`;
    list.push({
      id,
      aliasCode: mx.code,
      displayName: mx.name,
      miSubkind: 'elite_affix',
      familyCode: mx.fam,
      stage: 'H',
      randomRollMin: 2,
      randomRollMax: 4,
      sourceKeys: [`mi_elite:${mx.code}`],
      summaryDesc: mx.desc,
      removalCounterexampleHint: mx.hint,
      effects: mx.build(id),
    });
  }

  // 5 MB (`MB1`..`MB5`, exact legacy IDs from `uniques.json[64..68]`, stage `M`, fixed `2` random rolls)
  const rawMb: ReadonlyArray<{
    id: string;
    alias: string;
    name: string;
    fam: string;
    source: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    {
      id: 'mi_andariel_venomblade',
      alias: 'MB1',
      name: '安达利尔的蚀骨毒牙链刃',
      fam: 'b08',
      source: 'act_boss:D3_andariel',
      desc: '物转毒60',
      hint: '去链刃→物转毒60%消失',
      build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'poison' })],
    },
    {
      id: 'mi_duriel_frostcarapace',
      alias: 'MB2',
      name: '督瑞尔的极寒虫壳壁垒',
      fam: 'b34',
      source: 'act_boss:D6_duriel',
      desc: '受击加盾50 ICD25F',
      hint: '去塔盾→受击不再获得50护盾',
      build: id => [mkEff(id, 'woh', 'ward_on_hit_taken', 'flat', 50, 'point', 'self', { icdFrames: 25 })],
    },
    {
      id: 'mi_mephisto_stormpelt',
      alias: 'MB3',
      name: '墨菲斯托的憎恨雷霆兽冠',
      fam: 'b29',
      source: 'act_boss:D9_mephisto',
      desc: '命中落雷20',
      hint: '去兽冠→失去20%命中落雷触发',
      build: id => [mkEff(id, 'tr', 'trigger_on_hit', 'trigger', 20, 'pct_point', 'self', { refId: 'proc.a22_lightning_bolt', group: 'a22_proc', icdFrames: 10, matchTags: ['direct'] })],
    },
    {
      id: 'mi_diablo_hellfire_xbow',
      alias: 'MB4',
      name: '恐惧魔君的红电狱火手弩',
      fam: 'b13',
      source: 'act_boss:D12_diablo',
      desc: '物转电60',
      hint: '去手弩→物转电60%消失',
      build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'light' })],
    },
    {
      id: 'mi_baal_void_orb',
      alias: 'MB5',
      name: '巴尔的世界之石虚空球',
      fam: 'b17',
      source: 'act_boss:D15_baal',
      desc: '魔转火80',
      hint: '换17→魔转火80%消失，不把法术改攻击',
      build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 80, 'pct_point', 'self', { fromElement: 'magic', toElement: 'fire' })],
    },
  ];
  for (const mb of rawMb) {
    list.push({
      id: mb.id,
      aliasCode: mb.alias,
      displayName: mb.name,
      miSubkind: 'act_boss',
      familyCode: mb.fam,
      stage: 'M',
      randomRollMin: 2,
      randomRollMax: 2,
      sourceKeys: [mb.source],
      summaryDesc: mb.desc,
      removalCounterexampleHint: mb.hint,
      effects: mb.build(mb.id),
    });
  }

  // 5 ME (`ME1`..`ME5`, stage `E`, fixed `2` random rolls)
  const rawMe: ReadonlyArray<{
    code: string;
    name: string;
    fam: string;
    source: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { code: 'ME1', name: '红门魔神心坠', fam: 'b42', source: 'endgame:red_portal_pandemonium', desc: '开启法盾', hint: '去项链→失去法盾40%分摊', build: id => [mkEff(id, 'ms', 'mana_shield_enable', 'grant', 1, 'count')] },
    { code: 'ME2', name: '死神虹吸骨戒', fam: 'b40', source: 'endgame:pinnacle_reaper', desc: '授权持续汲取', hint: '去骨戒→失去持续伤害吸血汲取', build: id => [mkEff(id, 'dl', 'authorize_dot_leech', 'grant', 1, 'count')] },
    { code: 'ME3', name: '苦痛一阶魂瓮', fam: 'b37', source: 'endgame:wt1_boss', desc: '召唤容量+2', hint: '去魂瓮→召唤容量少2', build: id => [mkEff(id, 'cap', 'summon_cap', 'flat', 2, 'count')] },
    { code: 'ME4', name: '苦痛二阶回羽筒', fam: 'b36', source: 'endgame:wt2_boss', desc: '授权折返', hint: '去箭袋→失去投射物折返段', build: id => [mkEff(id, 'ret', 'authorize_return', 'grant', 1, 'count')] },
    { code: 'ME5', name: '苦痛三阶神权冕', fam: 'b31', source: 'endgame:wt3_boss', desc: '全技能+1', hint: '去冠冕→全技能有效等级降1', build: id => [mkEff(id, 'all1', 'soft_rank_all', 'flat', 1, 'count')] },
  ];
  for (const me of rawMe) {
    const id = `mi.${me.code}`;
    list.push({
      id,
      aliasCode: me.code,
      displayName: me.name,
      miSubkind: 'endgame_boss',
      familyCode: me.fam,
      stage: 'E',
      randomRollMin: 2,
      randomRollMax: 2,
      sourceKeys: [me.source],
      summaryDesc: me.desc,
      removalCounterexampleHint: me.hint,
      effects: me.build(id),
    });
  }

  return list;
})();

// ==================== 6. 33 Runes & 72 Runewords (`N01–20`, `R01–32`, `E01–20`) ====================

export interface RuneSpecV3 {
  id: string;
  runeNumber: number; // 1..33
  displayName: string;
  stage: AcquisitionStageV3;
  summaryDesc: string;
  effects: readonly EffectSpecV3[];
}

const RUNE_33_IDENTITY: ReadonlyArray<readonly [string, string]> = [
  ['rune_01_el', '1# 艾尔 (El)'],
  ['rune_02_eld', '2# 艾德 (Eld)'],
  ['rune_03_tir', '3# 特尔 (Tir)'],
  ['rune_04_nef', '4# 那夫 (Nef)'],
  ['rune_05_eth', '5# 爱斯 (Eth)'],
  ['rune_06_ith', '6# 伊司 (Ith)'],
  ['rune_07_tal', '7# 塔尔 (Tal)'],
  ['rune_08_ral', '8# 拉尔 (Ral)'],
  ['rune_09_ort', '9# 欧特 (Ort)'],
  ['rune_10_thul', '10# 书尔 (Thul)'],
  ['rune_11_amn', '11# 安姆 (Amn)'],
  ['rune_12_sol', '12# 索尔 (Sol)'],
  ['rune_13_shael', '13# 夏 (Shael)'],
  ['rune_14_dol', '14# 多尔 (Dol)'],
  ['rune_15_hel', '15# 海尔 (Hel)'],
  ['rune_16_io', '16# 艾欧 (Io)'],
  ['rune_17_lum', '17# 卢姆 (Lum)'],
  ['rune_18_ko', '18# 科 (Ko)'],
  ['rune_19_fal', '19# 法尔 (Fal)'],
  ['rune_20_lem', '20# 兰姆 (Lem)'],
  ['rune_21_pul', '21# 普尔 (Pul)'],
  ['rune_22_um', '22# 乌姆 (Um)'],
  ['rune_23_mal', '23# 马尔 (Mal)'],
  ['rune_24_ist', '24# 伊司特 (Ist)'],
  ['rune_25_gul', '25# 古尔 (Gul)'],
  ['rune_26_vex', '26# 伐克斯 (Vex)'],
  ['rune_27_ohm', '27# 欧姆 (Ohm)'],
  ['rune_28_lo', '28# 罗 (Lo)'],
  ['rune_29_sur', '29# 瑟 (Sur)'],
  ['rune_30_ber', '30# 贝 (Ber)'],
  ['rune_31_jah', '31# 乔 (Jah)'],
  ['rune_32_cham', '32# 查姆 (Cham)'],
  ['rune_33_zod', '33# 萨德 (Zod)'],
];

export const ALL_33_RUNES_V3: readonly RuneSpecV3[] = RUNE_33_IDENTITY.map(([id, displayName], idx) => {
  const i = idx + 1;
  const mult = Math.ceil(i / 11); // 1 for 1..11, 2 for 12..22, 3 for 23..33
  const stage: AcquisitionStageV3 = i <= 11 ? 'N' : i <= 22 ? 'M' : 'H';
  const cycle = (i - 1) % 6;
  let key = 'life';
  let baseVal = 10;
  let unit: EffectUnitV3 = 'point';
  let label = '生命';
  if (cycle === 1) {
    key = 'mana';
    baseVal = 10;
    unit = 'point';
    label = '法力';
  } else if (cycle === 2) {
    key = 'flat_attack_phys';
    baseVal = 3;
    unit = 'point';
    label = '攻击物点';
  } else if (cycle === 3) {
    key = 'armor';
    baseVal = 20;
    unit = 'point';
    label = '护甲';
  } else if (cycle === 4) {
    key = 'res_all';
    baseVal = 2;
    unit = 'pct_point';
    label = '全抗';
  } else if (cycle === 5) {
    key = 'mana_regen_per_sec';
    baseVal = 1;
    unit = 'point';
    label = '回蓝/s';
  }
  const val = baseVal * mult;
  return {
    id,
    runeNumber: i,
    displayName,
    stage,
    summaryDesc: `${label}+${val}`,
    effects: [mkEff(id, 'single_soc', key, 'flat', val, unit)],
  };
});

export const RUNE_BY_NUMBER_V3: Readonly<Record<number, RuneSpecV3>> = (() => {
  const map: Record<number, RuneSpecV3> = {};
  for (const r of ALL_33_RUNES_V3) map[r.runeNumber] = r;
  return map;
})();

export interface RunewordSpecV3 {
  id: string;
  aliasCode: string; // N01..N20, R01..R32, E01..E20
  displayName: string;
  stage: 'N' | 'M' | 'H';
  runeNumbers: readonly number[];
  runeIds: readonly string[];
  requiredSockets: 2 | 3 | 4;
  allowedFamilies: readonly string[];
  routeTag?: RouteShorthandV3;
  summaryDesc: string;
  removalCounterexampleHint: string;
  effects: readonly EffectSpecV3[];
}

export const ALL_72_RUNEWORDS_V3: readonly RunewordSpecV3[] = (() => {
  const list: RunewordSpecV3[] = [];
  const bowXbowJav = ['b10', 'b11', 'b12', 'b13', 'b14', 'b15'];

  // 1. N01–N20 (`[1 + floor((i-1)/10), 2 + (i-1)%10]`)
  const rawN: ReadonlyArray<{
    fams: readonly string[];
    shortName: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { fams: ['b01'], shortName: '剑盾', desc: 'IAS20', hint: '去符语→IAS降20', build: id => [mkEff(id, 'ias', 'ias', 'flat', 20, 'pct_point')] },
    { fams: ['b17'], shortName: '迅咏', desc: 'FCR20', hint: '去符语→FCR降20', build: id => [mkEff(id, 'fcr', 'fcr', 'flat', 20, 'pct_point')] },
    {
      fams: bowXbowJav,
      shortName: '火引',
      desc: '攻击火点25、物转火60',
      hint: '去符语→攻击火点25与物转火60%消失',
      build: id => [
        mkEff(id, 'ff', 'flat_attack_fire', 'flat', 25, 'point'),
        mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'fire' }),
      ],
    },
    {
      fams: bowXbowJav,
      shortName: '冰裂',
      desc: '分裂+1、物转冰60',
      hint: '去符语→分裂+1与物转冰60%消失',
      build: id => [
        mkEff(id, 'sp', 'split_count', 'flat', 1, 'count'),
        mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'cold' }),
      ],
    },
    {
      fams: ['b09', ...bowXbowJav],
      shortName: '起势',
      desc: '起势（零球首次P额外1球，硬顶仍6）、物转电60',
      hint: '去符语→零球P不再额外得1球且物转电60%消失',
      build: id => [
        mkEff(id, 'zc', 'zero_charge_bonus_charge', 'flat', 1, 'count'),
        mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'light' }),
      ],
    },
    {
      fams: ['b20', ...bowXbowJav],
      shortName: '腐统',
      desc: '统御25、物转毒60',
      hint: '去符语→统御25与物转毒60%消失',
      build: id => [
        mkEff(id, 'cmd', 'command', 'flat', 25, 'point'),
        mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'poison' }),
      ],
    },
    { fams: ['b21'], shortName: '星池', desc: '法力60', hint: '去符语→法力降60', build: id => [mkEff(id, 'mp', 'mana', 'flat', 60, 'point')] },
    { fams: ['b06'], shortName: '颂歌', desc: '光环15', hint: '去符语→光环效果降15%', build: id => [mkEff(id, 'ae', 'aura_effect', 'inc', 15, 'pct_point')] },
    { fams: ['b22'], shortName: '驻风', desc: '场时长30', hint: '去符语→场时长降30%', build: id => [mkEff(id, 'fd', 'field_duration', 'inc', 30, 'pct_point')] },
    { fams: ['b03'], shortName: '饮血', desc: '攻吸4', hint: '去符语→攻吸降4点', build: id => [mkEff(id, 'al', 'attack_leech', 'flat', 4, 'pct_point')] },
    { fams: ['b26'], shortName: '坚誓', desc: '全抗15', hint: '去符语→全抗降15', build: id => [mkEff(id, 'res', 'res_all', 'flat', 15, 'pct_point')] },
    { fams: ['b29'], shortName: '觅宝', desc: '寻魔25', hint: '去符语→寻魔降25', build: id => [mkEff(id, 'mf', 'magic_find', 'flat', 25, 'pct_point')] },
    { fams: ['b33'], shortName: '守御', desc: '格挡12', hint: '去符语→格挡降12点', build: id => [mkEff(id, 'blk', 'block', 'flat', 12, 'pct_point')] },
    { fams: ['b43'], shortName: '汲掌', desc: '击回8', hint: '去符语→击回降8', build: id => [mkEff(id, 'loh', 'life_on_hit', 'flat', 8, 'point')] },
    { fams: ['b45'], shortName: '疾行', desc: '移速20', hint: '去符语→移速降20', build: id => [mkEff(id, 'frw', 'frw', 'flat', 20, 'pct_point')] },
    { fams: ['b36'], shortName: '贯羽', desc: '穿刺35', hint: '去符语→穿刺率降35点', build: id => [mkEff(id, 'prc', 'pierce_chance', 'flat', 35, 'pct_point')] },
    { fams: ['b37'], shortName: '催魂', desc: '召唤速15', hint: '去符语→召唤攻速降15', build: id => [mkEff(id, 'si', 'summon_ias', 'flat', 15, 'pct_point', 'summon')] },
    { fams: ['b38'], shortName: '星障', desc: '护盾80', hint: '去符语→护盾上限降80', build: id => [mkEff(id, 'wc', 'ward_cap', 'flat', 80, 'point')] },
    { fams: ['b39'], shortName: '源典', desc: '回蓝4/s', hint: '去符语→每秒回蓝降4', build: id => [mkEff(id, 'mr', 'mana_regen_per_sec', 'flat', 4, 'point')] },
    { fams: ['b09'], shortName: '巧布', desc: '部署25', hint: '去符语→部署速降25', build: id => [mkEff(id, 'ds', 'deploy_speed', 'flat', 25, 'pct_point')] },
  ];

  rawN.forEach((nSpec, idx) => {
    const i = idx + 1;
    const code = `N${String(i).padStart(2, '0')}`;
    const id = `rw.${code}`;
    const rNums = [1 + Math.floor((i - 1) / 10), 2 + ((i - 1) % 10)];
    list.push({
      id,
      aliasCode: code,
      displayName: `初誓·${nSpec.shortName}`,
      stage: 'N',
      runeNumbers: rNums,
      runeIds: rNums.map(n => RUNE_BY_NUMBER_V3[n].id),
      requiredSockets: 2,
      allowedFamilies: nSpec.fams,
      summaryDesc: nSpec.desc,
      removalCounterexampleHint: nSpec.hint,
      effects: nSpec.build(id),
    });
  });

  // 2. R01–R32 (`[3 + floor((i-1)/11), 12 + (i-1)%11, 6]`, stage M, each ALSO grants `res_all +10`)
  let rIdx = 0;
  for (const rRow of ROUTE_PACK_16_ROWS_V3) {
    for (const rEntry of [rRow.R1, rRow.R2]) {
      rIdx += 1;
      const code = `R${String(rIdx).padStart(2, '0')}`;
      const id = `rw.${code}`;
      const rNums = [3 + Math.floor((rIdx - 1) / 11), 12 + ((rIdx - 1) % 11), 6];
      list.push({
        id,
        aliasCode: code,
        displayName: `构筑·${rRow.shorthand}${rEntry.shortName}`,
        stage: 'M',
        runeNumbers: rNums,
        runeIds: rNums.map(n => RUNE_BY_NUMBER_V3[n].id),
        requiredSockets: 3,
        allowedFamilies: rRow.rBaseFamilies,
        routeTag: rRow.shorthand,
        summaryDesc: `${rEntry.desc}、全抗10`,
        removalCounterexampleHint: rEntry.hint,
        effects: [...rEntry.build(id), mkEff(id, 'r_res10', 'res_all', 'flat', 10, 'pct_point')],
      });
    }
  }

  // 3. E01–E20 (`[7 + floor((i-1)/11), 23 + (i-1)%11, 9, 10]`, stage H)
  const rawE: ReadonlyArray<{
    fam: string;
    shortName: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { fam: 'b12', shortName: '破穹', desc: '本地ED200', hint: '去符语→武器本地ED降200%', build: id => [mkEff(id, 'ed', 'local_ed', 'inc', 200, 'pct_point', 'local_weapon')] },
    { fam: 'b14', shortName: '疾弩', desc: 'IAS60', hint: '去符语→IAS降60', build: id => [mkEff(id, 'ias', 'ias', 'flat', 60, 'pct_point')] },
    { fam: 'b32', shortName: '统军', desc: '佣兵伤80', hint: '去符语→佣兵增伤降80%', build: id => [mkEff(id, 'md', 'dmg_mercenary', 'inc', 80, 'pct_point', 'mercenary')] },
    { fam: 'b19', shortName: '星陨', desc: '法术暴率18', hint: '去符语→法术暴率降18点', build: id => [mkEff(id, 'scc', 'crit_chance', 'flat', 18, 'pct_point', 'self', { condition: { kind: 'has_tag', tag: 'spell' } })] },
    { fam: 'b26', shortName: '圣御', desc: '全抗35', hint: '去符语→全抗降35', build: id => [mkEff(id, 'res', 'res_all', 'flat', 35, 'pct_point')] },
    { fam: 'b34', shortName: '不动', desc: '物减15', hint: '去符语→物减降15点', build: id => [mkEff(id, 'pdr', 'phys_dr', 'flat', 15, 'pct_point')] },
    {
      fam: 'b01',
      shortName: '三曜剑',
      desc: '攻击火冰电点各40',
      hint: '去符语→攻击火/冰/电点伤各降40',
      build: id => [
        mkEff(id, 'ff', 'flat_attack_fire', 'flat', 40, 'point'),
        mkEff(id, 'fc', 'flat_attack_cold', 'flat', 40, 'point'),
        mkEff(id, 'fl', 'flat_attack_light', 'flat', 40, 'point'),
      ],
    },
    { fam: 'b04', shortName: '绝血', desc: '低血伤90', hint: '去符语→低血增伤降90%', build: id => [mkEff(id, 'll', 'dmg_low_life', 'inc', 90, 'pct_point', 'self', { condition: { kind: 'hp_ratio_lte', threshold: 0.35 } })] },
    { fam: 'b20', shortName: '万骸', desc: '召唤容量+2', hint: '去符语→召唤容量少2', build: id => [mkEff(id, 'cap', 'summon_cap', 'flat', 2, 'count')] },
    { fam: 'b21', shortName: '裂虚', desc: '魔穿18', hint: '去符语→魔穿降18点', build: id => [mkEff(id, 'pm', 'pierce_magic', 'flat', 18, 'pct_point')] },
    { fam: 'b22', shortName: '飓核', desc: '场速30', hint: '去符语→场周期速降30', build: id => [mkEff(id, 'ps', 'period_speed', 'flat', 30, 'pct_point')] },
    { fam: 'b06', shortName: '天威', desc: '光环40', hint: '去符语→光环效果降40%', build: id => [mkEff(id, 'ae', 'aura_effect', 'inc', 40, 'pct_point')] },
    { fam: 'b27', shortName: '铁城', desc: '护甲500', hint: '去符语→护甲降500', build: id => [mkEff(id, 'arm', 'armor', 'flat', 500, 'point')] },
    { fam: 'b28', shortName: '汲灵', desc: '法吸10', hint: '去符语→法吸降10点', build: id => [mkEff(id, 'sl', 'spell_leech', 'flat', 10, 'pct_point')] },
    { fam: 'b11', shortName: '虚弦', desc: '物转魔100', hint: '去符语→100%物转魔消失', build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 100, 'pct_point', 'self', { fromElement: 'phys', toElement: 'magic' })] },
    { fam: 'b15', shortName: '万枝', desc: '分裂+2', hint: '去符语→分裂数少2', build: id => [mkEff(id, 'sp', 'split_count', 'flat', 2, 'count')] },
    { fam: 'b02', shortName: '裁断', desc: '暴伤90', hint: '去符语→暴伤降90点', build: id => [mkEff(id, 'cd', 'crit_damage', 'flat', 90, 'pct_point')] },
    { fam: 'b16', shortName: '血矛', desc: '攻吸10', hint: '去符语→攻吸降10点', build: id => [mkEff(id, 'al', 'attack_leech', 'flat', 10, 'pct_point')] },
    { fam: 'b23', shortName: '棘锤', desc: '反伤250', hint: '去符语→固定反伤降250', build: id => [mkEff(id, 'rf', 'reflect_phys', 'flat', 250, 'point')] },
    {
      fam: 'b18',
      shortName: '三曜杖',
      desc: '法术火冰电点各35',
      hint: '去符语→法术火/冰/电点伤各降35',
      build: id => [
        mkEff(id, 'ff', 'flat_spell_fire', 'flat', 35, 'point'),
        mkEff(id, 'fc', 'flat_spell_cold', 'flat', 35, 'point'),
        mkEff(id, 'fl', 'flat_spell_light', 'flat', 35, 'point'),
      ],
    },
  ];

  rawE.forEach((eSpec, idx) => {
    const i = idx + 1;
    const code = `E${String(i).padStart(2, '0')}`;
    const id = `rw.${code}`;
    const rNums = [7 + Math.floor((i - 1) / 11), 23 + ((i - 1) % 11), 9, 10];
    list.push({
      id,
      aliasCode: code,
      displayName: `终局·${eSpec.shortName}`,
      stage: 'H',
      runeNumbers: rNums,
      runeIds: rNums.map(n => RUNE_BY_NUMBER_V3[n].id),
      requiredSockets: 4,
      allowedFamilies: [eSpec.fam],
      summaryDesc: eSpec.desc,
      removalCounterexampleHint: eSpec.hint,
      effects: eSpec.build(id),
    });
  });

  return list;
})();

// ==================== 7. 40 Fixed Jewels (`J01–40`), 36 Random Jewel Groups & Charms ====================

export interface FixedJewelSpecV3 {
  id: string;
  aliasCode: string; // J01..J40
  displayName: string;
  jewelKind: 'stat' | 'facet' | 'conversion' | 'keystone';
  stage: 'N' | 'M' | 'H';
  isKeystoneJewel: boolean;
  summaryDesc: string;
  removalCounterexampleHint: string;
  effects: readonly EffectSpecV3[];
}

export const ALL_40_FIXED_JEWELS_V3: readonly FixedJewelSpecV3[] = (() => {
  const list: FixedJewelSpecV3[] = [];

  // J01–J12 (`N` stat jewels: a01.1..6, a02.1..6 with `ceil(M / 3)`)
  const statGroups = [
    ...ALL_AFFIX_ENTRIES_V3.filter(a => a.row === 1),
    ...ALL_AFFIX_ENTRIES_V3.filter(a => a.row === 2),
  ];
  statGroups.forEach((afx, idx) => {
    const jNum = idx + 1;
    const code = `J${String(jNum).padStart(2, '0')}`;
    const id = `jewel.${code}`;
    const val = Math.ceil(afx.maxM / 3 - 1e-12);
    list.push({
      id,
      aliasCode: code,
      displayName: `${afx.label}宝珠`,
      jewelKind: 'stat',
      stage: 'N',
      isKeystoneJewel: false,
      summaryDesc: `${afx.label}+${val}`,
      removalCounterexampleHint: `去${code}→${afx.label}降${val}`,
      effects: [mkEff(id, 'stat', afx.effectKey, afx.op, val, afx.unit)],
    });
  });

  // J13–J18 (`H` facets in 6-element order `[物,火,冰,电,毒,魔]`: +10 dmg, +4 pierce, per-element cap 30 / 12)
  const elemNames: Readonly<Record<ElementV3, string>> = {
    phys: '物理',
    fire: '火焰',
    cold: '冰冷',
    light: '闪电',
    poison: '毒素',
    magic: '奥术',
  };
  ELEMENT_ORDER_V3.forEach((el, idx) => {
    const code = `J${13 + idx}`;
    const id = `jewel.${code}`;
    list.push({
      id,
      aliasCode: code,
      displayName: `${elemNames[el]}彩虹刻面`,
      jewelKind: 'facet',
      stage: 'H',
      isKeystoneJewel: false,
      summaryDesc: `${elemNames[el]}伤+10、${elemNames[el]}穿+4（同系刻面上限30/12）`,
      removalCounterexampleHint: `去${code}→${elemNames[el]}增伤少10%、穿透少4点`,
      effects: [
        mkEff(id, 'fdmg', `dmg_${el}`, 'inc', 10, 'pct_point', 'self', { group: `facet_dmg_${el}`, limit: 30 }),
        mkEff(id, 'fprc', `pierce_${el}`, 'flat', 4, 'pct_point', 'self', { group: `facet_pierce_${el}`, limit: 12 }),
      ],
    });
  });

  // J19–J22 (`M` phys -> fire/cold/light/poison 40)
  const physConvTargets: readonly ElementV3[] = ['fire', 'cold', 'light', 'poison'];
  physConvTargets.forEach((toEl, idx) => {
    const code = `J${19 + idx}`;
    const id = `jewel.${code}`;
    list.push({
      id,
      aliasCode: code,
      displayName: `转${elemNames[toEl]}棱珠`,
      jewelKind: 'conversion',
      stage: 'M',
      isKeystoneJewel: false,
      summaryDesc: `物转${elemNames[toEl]}40`,
      removalCounterexampleHint: `去${code}→物转${elemNames[toEl]}比例降40%`,
      effects: [mkEff(id, 'cv', 'convert_element', 'convert', 40, 'pct_point', 'self', { fromElement: 'phys', toElement: toEl })],
    });
  });

  // J23–J28 (`H` fire->cold, fire->light, cold->fire, cold->light, light->fire, light->cold 60)
  const crossConvs: ReadonlyArray<readonly [ElementV3, ElementV3]> = [
    ['fire', 'cold'],
    ['fire', 'light'],
    ['cold', 'fire'],
    ['cold', 'light'],
    ['light', 'fire'],
    ['light', 'cold'],
  ];
  crossConvs.forEach(([fromEl, toEl], idx) => {
    const code = `J${23 + idx}`;
    const id = `jewel.${code}`;
    list.push({
      id,
      aliasCode: code,
      displayName: `${elemNames[fromEl]}化${elemNames[toEl]}棱珠`,
      jewelKind: 'conversion',
      stage: 'H',
      isKeystoneJewel: false,
      summaryDesc: `${elemNames[fromEl]}转${elemNames[toEl]}60`,
      removalCounterexampleHint: `去${code}→${elemNames[fromEl]}转${elemNames[toEl]}60%消失`,
      effects: [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: fromEl, toElement: toEl })],
    });
  });

  // J29–J40 (`12` Keystone Jewels; J29–31 stage M, J32–40 stage H; max 2 distinct active keystones Q29)
  const ksJewels: ReadonlyArray<{
    code: string;
    st: 'M' | 'H';
    name: string;
    desc: string;
    hint: string;
    build: (id: string) => EffectSpecV3[];
  }> = [
    { code: 'J29', st: 'M', name: '基石珠·热冲击', desc: '授权热冲击', hint: '去J29→冰火反应热冲击不再触发', build: id => [mkEff(id, 'ks', 'authorize_thermal_shock', 'grant', 1, 'count')] },
    { code: 'J30', st: 'M', name: '基石珠·碎裂', desc: '授权碎裂', hint: '去J30→冻结仍在、无碎裂反应', build: id => [mkEff(id, 'ks', 'authorize_shatter', 'grant', 1, 'count')] },
    { code: 'J31', st: 'M', name: '基石珠·毒爆', desc: '授权毒爆', hint: '去J31→4层施毒不再触发毒爆', build: id => [mkEff(id, 'ks', 'authorize_poison_burst', 'grant', 1, 'count')] },
    {
      code: 'J32',
      st: 'H',
      name: '基石珠·元素过载',
      desc: '禁暴但点伤效用+25%',
      hint: '去J32→恢复暴击且附加点伤效用回1.0×',
      build: id => [mkEff(id, 'zc', 'zero_crit', 'grant', 1, 'count'), mkEff(id, 'eff', 'added_dmg_eff_mult', 'inc', 25, 'pct_point')],
    },
    { code: 'J33', st: 'H', name: '基石珠·奥术法盾', desc: '开启法盾', hint: '去J33→不再由法力吸收40%余伤', build: id => [mkEff(id, 'ks', 'mana_shield_enable', 'grant', 1, 'count')] },
    { code: 'J34', st: 'H', name: '基石珠·持续汲取', desc: '授权持续汲取', hint: '去J34→持续伤害不再产2%回血', build: id => [mkEff(id, 'ks', 'authorize_dot_leech', 'grant', 1, 'count')] },
    { code: 'J35', st: 'H', name: '基石珠·召唤链接', desc: '授权召唤链接', hint: '去J35→召唤扣血不再给主人产2%回血', build: id => [mkEff(id, 'ks', 'authorize_summon_leech_link', 'grant', 1, 'count')] },
    { code: 'J36', st: 'H', name: '基石珠·散射集中', desc: '授权散射集中', hint: '去J36→多弹同目标不再有0.25×额外命中', build: id => [mkEff(id, 'ks', 'authorize_special_scatter', 'grant', 1, 'count')] },
    {
      code: 'J37',
      st: 'H',
      name: '基石珠·虚空转化',
      desc: '物转魔60',
      hint: '去J37→物转魔60%消失',
      build: id => [mkEff(id, 'cv', 'convert_element', 'convert', 60, 'pct_point', 'self', { fromElement: 'phys', toElement: 'magic' })],
    },
    {
      code: 'J38',
      st: 'H',
      name: '基石珠·瘟疫统御',
      desc: '召唤物转毒80',
      hint: '去J38→召唤物物理转毒80%消失',
      build: id => [mkEff(id, 'scv', 'convert_element', 'convert', 80, 'pct_point', 'summon', { fromElement: 'phys', toElement: 'poison' })],
    },
    {
      code: 'J39',
      st: 'H',
      name: '基石珠·贯月孤矢',
      desc: '7A-Q改为单箭1.8W且必折返（9蓝，群体或满瞄准可用，满瞄准清空）',
      hint: '去J39→7A齐射Q恢复原3箭/狙击形态',
      build: id => [mkRouteReplace(id, 'valkyrie_ranger.A', 'replace_form.J39_7A_single_return_18w')],
    },
    {
      code: 'J40',
      st: 'H',
      name: '基石珠·漫天散雨',
      desc: '7A-Q改为5箭各.7W且禁止集中（9蓝，群体或满瞄准可用，满瞄准清空）',
      hint: '去J40→7A齐射Q恢复原形态且解除禁止集中限制',
      build: id => [
        mkRouteReplace(id, 'valkyrie_ranger.A', 'replace_form.J40_7A_5arrow_no_scatter'),
        mkEff(id, 'nosc', 'disable_special_scatter', 'grant', 1, 'count'),
      ],
    },
  ];

  for (const kj of ksJewels) {
    const id = `jewel.${kj.code}`;
    list.push({
      id,
      aliasCode: kj.code,
      displayName: kj.name,
      jewelKind: 'keystone',
      stage: kj.st,
      isKeystoneJewel: true,
      summaryDesc: kj.desc,
      removalCounterexampleHint: kj.hint,
      effects: kj.build(id),
    });
  }

  return list;
})();

/** Exact 36 affix groups eligible for Random Jewels (`M`起, `a01/02/04/05/06/10`, value `1..ceil(M/3)`, `fp: 0`) */
export const RANDOM_JEWEL_36_AFFIX_POOL_V3: readonly AffixEntrySpecV3[] = ALL_AFFIX_ENTRIES_V3.filter(a =>
  [1, 2, 4, 5, 6, 10].includes(a.row)
);

// ==================== 8. Charms (`1x1`, `1x2`, `1x3`) & `6` Fixed Sunder Charms ====================

export interface FixedSunderCharmSpecV3 {
  id: string;
  aliasCode: string;
  element: ElementV3;
  displayName: string;
  height: 3;
  stage: 'H';
  summaryDesc: string;
  removalCounterexampleHint: string;
  effects: readonly EffectSpecV3[];
}

export const ALL_6_SUNDER_CHARMS_V3: readonly FixedSunderCharmSpecV3[] = ELEMENT_ORDER_V3.map((el, idx) => {
  const names: Readonly<Record<ElementV3, string>> = {
    phys: '破骨裂甲板（物理破免）',
    fire: '焚天破烬板（火焰破免）',
    cold: '裂冰寒渊板（冰冷破免）',
    light: '破空雷裂板（闪电破免）',
    poison: '腐界破瘴板（毒素破免）',
    magic: '虚空破魔板（奥术破免）',
  };
  const id = `charm.sunder_${el}`;
  return {
    id,
    aliasCode: `SUNDER0${idx + 1}`,
    element: el,
    displayName: names[el],
    height: 3,
    stage: 'H',
    summaryDesc: `破除敌方${el}免疫至95%，自身${el}抗性−40（同系仅限一枚）`,
    removalCounterexampleHint: `移出随身区→立即失去${el}破免（对免疫怪回0伤）且自身${el}抗性回升40点`,
    effects: [
      mkEff(id, 'sunder', `sunder_${el}`, 'grant', 1, 'count'),
      mkEff(id, 'penalty', `res_${el}`, 'flat', -40, 'pct_point'),
    ],
  };
});

export const GRAND_CHARM_4_MOD_OPTIONS_V3: ReadonlyArray<{
  affixDefId: string;
  displayName: string;
  effectKey: string;
  op: EffectOpV3;
  value: number;
  unit: EffectUnitV3;
}> = [
  { affixDefId: 'charm.mod.grand_p1', displayName: 'P技能+1', effectKey: 'soft_rank_P', op: 'flat', value: 1, unit: 'count' },
  { affixDefId: 'charm.mod.grand_q1', displayName: 'Q技能+1', effectKey: 'soft_rank_Q', op: 'flat', value: 1, unit: 'count' },
  { affixDefId: 'charm.mod.grand_aura20', displayName: '光环效果+20', effectKey: 'aura_effect', op: 'inc', value: 20, unit: 'pct_point' },
  { affixDefId: 'charm.mod.grand_cmd25', displayName: '统御+25', effectKey: 'command', op: 'flat', value: 25, unit: 'point' },
];

// ==================== 9. 10 Orange Crafted Recipes (`ECONOMY.md` lines 39–45) ====================

export interface OrangeCraftRecipeSpecV3 {
  recipeId: string;
  directionName: string;
  familyCode: string;
  essenceKey: EssenceMaterialKeyV3;
  goldCost: 2000;
  dustCost: 10;
  essenceCost: 5;
  requiresElementChoice?: boolean;
  fixedRolls: (chosenElement?: 'fire' | 'cold' | 'light' | 'poison') => Array<{
    affixDefId: string;
    mutexGroup: string;
    rawValue: number;
  }>;
  summaryDesc: string;
}

export const ALL_10_ORANGE_CRAFT_RECIPES_V3: readonly OrangeCraftRecipeSpecV3[] = [
  {
    recipeId: 'craft.blood',
    directionName: '鲜血',
    familyCode: 'b44',
    essenceKey: 'essence_martial',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a10.4', mutexGroup: 'a10.4', rawValue: 4 },
      { affixDefId: 'a01.1', mutexGroup: 'a01.1', rawValue: 80 },
    ],
    summaryDesc: '铁手(44)+武力精华：固定攻吸4、生命80 + 随机2–4条',
  },
  {
    recipeId: 'craft.caster',
    directionName: '施法',
    familyCode: 'b41',
    essenceKey: 'essence_arcane',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a10.2', mutexGroup: 'a10.2', rawValue: 20 },
      { affixDefId: 'a12.5', mutexGroup: 'a12.5', rawValue: 4 },
    ],
    summaryDesc: '银戒(41)+秘术精华：固定FCR20、每秒回蓝4 + 随机2–4条',
  },
  {
    recipeId: 'craft.safety',
    directionName: '安全',
    familyCode: 'b35',
    essenceKey: 'essence_guardian',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a11.4', mutexGroup: 'a11.4', rawValue: 12 },
      { affixDefId: 'a03.7', mutexGroup: 'a03.7', rawValue: 15 },
    ],
    summaryDesc: '圆盾(35)+守护精华：固定格挡12、全抗15 + 随机2–4条',
  },
  {
    recipeId: 'craft.hitpower',
    directionName: '强击',
    familyCode: 'b05',
    essenceKey: 'essence_martial',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a09.1', mutexGroup: 'a09.1', rawValue: 80 },
      { affixDefId: 'a09.5', mutexGroup: 'a09.5', rawValue: 35 },
    ],
    summaryDesc: '钉锤(05)+武力精华：固定本地ED80、重击伤35 + 随机2–4条',
  },
  {
    recipeId: 'craft.elemental',
    directionName: '元素',
    familyCode: 'b43',
    essenceKey: 'essence_elemental',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    requiresElementChoice: true,
    fixedRolls: (el = 'cold') => {
      const convMap: Record<'fire' | 'cold' | 'light' | 'poison', string> = {
        fire: 'a08.1',
        cold: 'a08.2',
        light: 'a08.3',
        poison: 'a08.4',
      };
      const afxId = convMap[el];
      return [
        { affixDefId: afxId, mutexGroup: afxId, rawValue: 40 },
        { affixDefId: 'a10.1', mutexGroup: 'a10.1', rawValue: 15 },
      ];
    },
    summaryDesc: '皮手(43)+元素精华：固定指定物转火/冰/电/毒40、IAS15 + 随机2–4条',
  },
  {
    recipeId: 'craft.summon',
    directionName: '召唤',
    familyCode: 'b42',
    essenceKey: 'essence_soul',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a02.5', mutexGroup: 'a02.5', rawValue: 25 },
      { affixDefId: 'a15.2', mutexGroup: 'a15.2', rawValue: 15 },
    ],
    summaryDesc: '项链(42)+灵魂精华：固定统御25、召唤攻速15 + 随机2–4条',
  },
  {
    recipeId: 'craft.trap',
    directionName: '机关',
    familyCode: 'b09',
    essenceKey: 'essence_ingenuity',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a16.2', mutexGroup: 'a16.2', rawValue: 20 },
      { affixDefId: 'a16.3', mutexGroup: 'a16.3', rawValue: 15 },
    ],
    summaryDesc: '腕爪(09)+机巧精华：固定部署速20、机关攻速15 + 随机2–4条',
  },
  {
    recipeId: 'craft.arcane',
    directionName: '奥术',
    familyCode: 'b38',
    essenceKey: 'essence_arcane',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a19.5', mutexGroup: 'a19.5', rawValue: 15 },
      { affixDefId: 'a01.4', mutexGroup: 'a01.4', rawValue: 80 },
    ],
    summaryDesc: '星盘(38)+秘术精华：固定热量获取15、护盾上限80 + 随机2–4条',
  },
  {
    recipeId: 'craft.hunt',
    directionName: '狩猎',
    familyCode: 'b36',
    essenceKey: 'essence_martial',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a13.1', mutexGroup: 'a13.1', rawValue: 30 },
      { affixDefId: 'a05.4', mutexGroup: 'a05.4', rawValue: 25 },
    ],
    summaryDesc: '箭袋(36)+武力精华：固定穿刺30、攻击电点25 + 随机2–4条',
  },
  {
    recipeId: 'craft.blight',
    directionName: '灾厄',
    familyCode: 'b20',
    essenceKey: 'essence_soul',
    goldCost: 2000,
    dustCost: 10,
    essenceCost: 5,
    fixedRolls: () => [
      { affixDefId: 'a17.5', mutexGroup: 'a17.5', rawValue: 30 },
      { affixDefId: 'a18.4', mutexGroup: 'a18.4', rawValue: 35 },
    ],
    summaryDesc: '骨杖(20)+灵魂精华：固定施毒率30、持续伤35 + 随机2–4条',
  },
];

export const ORANGE_RECIPE_BY_ID_V3: Readonly<Record<string, OrangeCraftRecipeSpecV3>> = (() => {
  const map: Record<string, OrangeCraftRecipeSpecV3> = {};
  for (const r of ALL_10_ORANGE_CRAFT_RECIPES_V3) {
    map[r.recipeId] = r;
    map[r.directionName] = r;
  }
  return map;
})();

// ==================== 10. Exact 397 Grail Fixed Collection Registry (`ECONOMY.md` line 49 & `VALIDATION.md` line 21) ====================

export type GrailVolumeIdV3 = 'classic' | 'build' | 'monster_infrequent' | 'endgame' | 'jewel';

export interface GrailCollectionEntryV3 {
  grailKey: string;
  aliasCode: string;
  volume: GrailVolumeIdV3;
  displayName: string;
  stage: AcquisitionStageV3;
  sourceKeys: readonly string[];
  summaryDesc: string;
}

export const GRAIL_397_COLLECTION_REGISTRY_V3: readonly GrailCollectionEntryV3[] = (() => {
  const list: GrailCollectionEntryV3[] = [];

  // 1) Classic U01–64 (64) + Build 72 newly added uniques (72)
  for (const u of ORDINARY_136_UNIQUES_V3) {
    list.push({
      grailKey: u.id,
      aliasCode: u.aliasCode,
      volume: u.grailVolume === 'classic' ? 'classic' : 'build',
      displayName: u.displayName,
      stage: u.stage,
      sourceKeys: u.sourceKeys,
      summaryDesc: u.summaryDesc,
    });
  }

  // 2) Build: 106 Set Pieces (64 main + 42 covenant)
  for (const sp of ALL_106_SET_PIECES_V3) {
    list.push({
      grailKey: sp.id,
      aliasCode: sp.aliasCode,
      volume: 'build',
      displayName: sp.displayName,
      stage: sp.stage,
      sourceKeys: ['drop:world_m', `set:${sp.setId}`],
      summaryDesc: sp.summaryDesc,
    });
  }

  // 3) Build: 72 Runewords (`N01–20` + `R01–32` + `E01–20`)
  for (const rw of ALL_72_RUNEWORDS_V3) {
    list.push({
      grailKey: rw.id,
      aliasCode: rw.aliasCode,
      volume: 'build',
      displayName: rw.displayName,
      stage: rw.stage,
      sourceKeys: [`runeword_craft:${rw.stage.toLowerCase()}`, `catalog:${rw.aliasCode}`],
      summaryDesc: rw.summaryDesc,
    });
  }

  // 4) Monster Infrequent: 34 MIs
  for (const mi of ALL_34_MIS_V3) {
    list.push({
      grailKey: mi.id,
      aliasCode: mi.aliasCode,
      volume: 'monster_infrequent',
      displayName: mi.displayName,
      stage: mi.stage,
      sourceKeys: mi.sourceKeys,
      summaryDesc: mi.summaryDesc,
    });
  }

  // 5) Endgame: 3 Despair Relics + 6 Fixed Sunder Charms = 9
  for (const rel of ENDGAME_3_RELICS_V3) {
    list.push({
      grailKey: rel.id,
      aliasCode: rel.aliasCode,
      volume: 'endgame',
      displayName: rel.displayName,
      stage: rel.stage,
      sourceKeys: rel.sourceKeys,
      summaryDesc: rel.summaryDesc,
    });
  }
  for (const sc of ALL_6_SUNDER_CHARMS_V3) {
    list.push({
      grailKey: sc.id,
      aliasCode: sc.aliasCode,
      volume: 'endgame',
      displayName: sc.displayName,
      stage: sc.stage,
      sourceKeys: ['drop:world_h_sunder', 'quest:act1_hell_first_clear'],
      summaryDesc: sc.summaryDesc,
    });
  }

  // 6) Jewel: 40 Fixed Jewels (`J01–40`)
  for (const jw of ALL_40_FIXED_JEWELS_V3) {
    list.push({
      grailKey: jw.id,
      aliasCode: jw.aliasCode,
      volume: 'jewel',
      displayName: jw.displayName,
      stage: jw.stage,
      sourceKeys: [`drop:jewel_${jw.stage.toLowerCase()}`, `catalog:${jw.aliasCode}`],
      summaryDesc: jw.summaryDesc,
    });
  }

  return list;
})();

export const GRAIL_VOLUME_EXPECTED_COUNTS_V3: Readonly<Record<GrailVolumeIdV3, number>> = {
  classic: 64,
  build: 250,
  monster_infrequent: 34,
  endgame: 9,
  jewel: 40,
};

// ==================== 11. Alias & Lookup Maps + Page 15 / Page 16 Pure Read-Models ====================

const ALIAS_TO_CANONICAL_ID_MAP: Readonly<Record<string, string>> = (() => {
  const map: Record<string, string> = {};
  for (const u of [...ORDINARY_136_UNIQUES_V3, ...ENDGAME_3_RELICS_V3]) {
    map[u.id] = u.id;
    map[u.aliasCode] = u.id;
  }
  for (const sp of ALL_106_SET_PIECES_V3) {
    map[sp.id] = sp.id;
    map[sp.aliasCode] = sp.id;
  }
  for (const mi of ALL_34_MIS_V3) {
    map[mi.id] = mi.id;
    map[mi.aliasCode] = mi.id;
  }
  for (const rw of ALL_72_RUNEWORDS_V3) {
    map[rw.id] = rw.id;
    map[rw.aliasCode] = rw.id;
  }
  for (const rn of ALL_33_RUNES_V3) {
    map[rn.id] = rn.id;
    map[`RUNE${String(rn.runeNumber).padStart(2, '0')}`] = rn.id;
  }
  for (const jw of ALL_40_FIXED_JEWELS_V3) {
    map[jw.id] = jw.id;
    map[jw.aliasCode] = jw.id;
  }
  for (const sc of ALL_6_SUNDER_CHARMS_V3) {
    map[sc.id] = sc.id;
    map[sc.aliasCode] = sc.id;
  }
  return map;
})();

export function resolveCatalogIdOrAliasV3(idOrAlias: string): string | null {
  return ALIAS_TO_CANONICAL_ID_MAP[idOrAlias] ?? null;
}

/**
 * Pure zero-side-effect Grail progress projection for Page 15 (`15 圣杯`, `Q81–Q82`, `ECONOMY.md` line 49):
 *  - Integer completion rule: `396/397` MUST NOT display `100%` (`isComplete` strictly checks `collected === total`).
 */
export function projectGrailCatalogSummaryV3(unlockedGrailKeys: readonly string[]): {
  totalDenominator: 397;
  totalCollected: number;
  isAllComplete: boolean;
  displayPercentText: string;
  byVolume: Record<
    GrailVolumeIdV3,
    {
      collected: number;
      total: number;
      halfMilestoneReached: boolean;
      fullMilestoneReached: boolean;
      displayPercentText: string;
    }
  >;
} {
  const validSet = new Set(GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey));
  const collectedSet = new Set(unlockedGrailKeys.filter(k => validSet.has(k)));
  const byVolCounts: Record<GrailVolumeIdV3, { collected: number; total: number }> = {
    classic: { collected: 0, total: 0 },
    build: { collected: 0, total: 0 },
    monster_infrequent: { collected: 0, total: 0 },
    endgame: { collected: 0, total: 0 },
    jewel: { collected: 0, total: 0 },
  };
  for (const entry of GRAIL_397_COLLECTION_REGISTRY_V3) {
    byVolCounts[entry.volume].total += 1;
    if (collectedSet.has(entry.grailKey)) {
      byVolCounts[entry.volume].collected += 1;
    }
  }

  const fmtPct = (c: number, t: number): string => {
    if (t <= 0) return '0.0%';
    if (c >= t) return '100%';
    const raw = Math.min(99.9, Math.floor((c / t) * 1000) / 10);
    return `${raw.toFixed(1)}%`;
  };

  const totalCollected = collectedSet.size;
  const byVolume = {} as ReturnType<typeof projectGrailCatalogSummaryV3>['byVolume'];
  for (const vol of ['classic', 'build', 'monster_infrequent', 'endgame', 'jewel'] as GrailVolumeIdV3[]) {
    const { collected, total } = byVolCounts[vol];
    byVolume[vol] = {
      collected,
      total,
      halfMilestoneReached: collected * 2 >= total,
      fullMilestoneReached: collected === total,
      displayPercentText: fmtPct(collected, total),
    };
  }

  return {
    totalDenominator: 397,
    totalCollected,
    isAllComplete: totalCollected === 397,
    displayPercentText: fmtPct(totalCollected, 397),
    byVolume,
  };
}

/**
 * Deterministic Page 16 Codex item/affix/runeword/set search (`精确ID → 名称 → 标签，同级按ID`).
 */
export function searchCodexItemEntriesV3(query: string): Array<{
  id: string;
  aliasCode: string;
  displayName: string;
  matchRank: 1 | 2 | 3;
  stage: AcquisitionStageV3;
  sourceKeys: readonly string[];
  summaryDesc: string;
}> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: Array<{
    id: string;
    aliasCode: string;
    displayName: string;
    matchRank: 1 | 2 | 3;
    stage: AcquisitionStageV3;
    sourceKeys: readonly string[];
    summaryDesc: string;
  }> = [];

  for (const g of GRAIL_397_COLLECTION_REGISTRY_V3) {
    const idLow = g.grailKey.toLowerCase();
    const aliasLow = g.aliasCode.toLowerCase();
    const nameLow = g.displayName.toLowerCase();
    const descLow = g.summaryDesc.toLowerCase();
    const srcLow = g.sourceKeys.join(' ').toLowerCase();

    let matchRank: 1 | 2 | 3 | null = null;
    if (idLow === q || aliasLow === q) matchRank = 1;
    else if (nameLow.includes(q) || idLow.includes(q) || aliasLow.includes(q)) matchRank = 2;
    else if (descLow.includes(q) || srcLow.includes(q)) matchRank = 3;

    if (matchRank !== null) {
      hits.push({
        id: g.grailKey,
        aliasCode: g.aliasCode,
        displayName: g.displayName,
        matchRank,
        stage: g.stage,
        sourceKeys: g.sourceKeys,
        summaryDesc: g.summaryDesc,
      });
    }
  }

  hits.sort((a, b) => (a.matchRank !== b.matchRank ? a.matchRank - b.matchRank : compareCodePointsV3(a.id, b.id)));
  return hits;
}

// ==================== 12. Complete Legacy V2 ID Disposition Table (`旧ID去留表`) ====================

export interface LegacyIdDispositionEntryV3 {
  legacyCategory: 'base' | 'affix' | 'unique_or_mi_or_relic' | 'set_item' | 'rune' | 'runeword' | 'jewel' | 'mercenary';
  legacyId: string;
  disposition: 'retained_rebound' | 'retired_replaced';
  v3TargetRule: string;
}

const LEGACY_82_BASE_IDS = [
  'oculus_base','crystal_sword','dimensional_shard','phase_blade','flail','shako_base','diadem','archon_plate',
  'serpentskin','monarch','zakarum_shield','runic_talons','hydra_bow','grand_matron_bow','sky_spirit','corona',
  'sacred_armor','lacquered_plate','amulet_base','spiderweb_sash','ring_base','giant_thresher','war_pike','demonhead_merc',
  'merc_archon','bladed_quiver','worldtree_fetish','repeater_xbow','oaken_wand','runic_belt','obsidian_signet','stygian_pike_merc',
  'colossus_blade','hunter_bow','quilted_armor','light_gauntlets','vampirebone_gloves','battle_boots','myrmidon_greaves','horadric_astrolabe',
  'penitent_chainblade','construct_core_shield','titan_matriarch_jav','katar_phoenix_talon','totemic_antler_pelt','elder_feral_staff','kite_shield','bone_shield',
  'heraldic_shield','shrunken_head','hunting_quiver','round_shield','grim_shield','skull_cap','wolf_head','circlet_base',
  'alpha_helm','tiara_base','heavy_boots','plated_belt','sharkskin_gloves','breast_plate','mage_plate','voulge_merc',
  'full_helm_merc','chain_mail_merc','bec_de_corbin_merc','lance_merc','death_mask_merc','templar_coat_merc','wrist_blade','jared_stone',
  'razor_bow','razor_quiver','dimensional_blade','knout','cantor_trophy','greater_talons','royal_shield','primal_thunder_halberd',
  'inquisitor_hand_xbow','purifier_twin_repeater',
] as const;

const LEGACY_69_AFFIX_IDS = [
  'pfx_initiate','pfx_archangel','pfx_jagged_t3','pfx_merciless_t2','pfx_cruel','pfx_shimmer_t3','pfx_prismatic','pfx_chromatic_t1',
  'pfx_packleader_t3','pfx_overlord_t1','pfx_duality_t2','pfx_eclipse_t1','pfx_sundering_t2','pfx_voidpierce_t1','pfx_hawk_t3','pfx_valkyrie_t1',
  'pfx_sturdy_t3','pfx_saintly','pfx_cobalt','sfx_apprentice_t3','sfx_magus','sfx_readiness_t3','sfx_quickness','sfx_precision_t3',
  'sfx_annihilation_t1','sfx_crushing_t2','sfx_executioner_t1','sfx_carnage_t2','sfx_zephyr_frw','sfx_hemorrhage_t1','sfx_vita_t3','sfx_colossus',
  'sfx_ironward_t2','sfx_adamant_t1','sfx_balance','sfx_titan_t2','sfx_atlas_t1','sfx_luck_t3','sfx_fortune','pfx_overclock_t1',
  'pfx_bloodfury_t1','sfx_artifice_sync','sfx_cross_haste','pfx_ruby_t3','pfx_ruby_t1','pfx_amber_t3','pfx_amber_t1','pfx_sapphire_t3',
  'pfx_sapphire_t1','pfx_emerald_t2','sfx_dex_t3','sfx_dex_t2','sfx_dex_t1','sfx_ene_t3','sfx_ene_t2','sfx_ene_t1',
  'sfx_vit_t2','sfx_vit_t1','sfx_zodiac_t1','sfx_deflect_t3','sfx_deflect_t1','sfx_thawing_cbf','pfx_king_ed_ar','pfx_lich_caster',
  'pfx_iron_fortress','pfx_hunter_greed','sfx_slayer_bleed','sfx_vampire_sustain','sfx_archmage_flow',
] as const;

const LEGACY_53_SET_ITEM_IDS = [
  'set_tal_orb','set_tal_tome','set_tal_helm','set_tal_armor','set_tal_amulet','set_tal_belt',
  'set_trang_wand','set_trang_gloves','set_trang_helm','set_trang_armor','set_trang_shield',
  'set_kulle_orb','set_kulle_astrolabe','set_kulle_diadem','set_kulle_robe',
  'set_ik_weapon','set_ik_boots','set_ik_helm','set_ik_armor','set_ik_belt',
  'set_gris_weapon','set_gris_foh_scepter','set_gris_shield','set_gris_helm','set_gris_armor',
  'set_nat_claw','set_nat_core','set_nat_helm','set_nat_armor','set_nat_boots',
  'set_hunt_bow','set_hunt_javelin','set_hunt_quiver','set_hunt_armor','set_hunt_belt',
  'set_pack_helm','set_pack_wand','set_pack_maul','set_pack_totem','set_pack_amulet',
  'set_inf_blade','set_inf_veil','set_warder_halberd','set_warder_plate','set_purifier_xbow1',
  'set_purifier_amulet','set_cab_wand','set_cab_trophy','set_pack_belt','set_inf_gloves',
  'set_warlord_gloves','set_warlord_belt','set_warlord_shield',
] as const;

const LEGACY_44_RUNEWORD_IDS = [
  'rw_stealth','rw_lore','rw_rhyme','rw_ancients_pledge','rw_spirit','rw_insight','rw_enigma','rw_infinity',
  'rw_treachery','rw_crescent_moon','rw_hoto','rw_cta','rw_grief','rw_fortitude','rw_exile','rw_faith',
  'rw_astral_quiver','rw_pack_pact','rw_perpetual_dusk','rw_botd','rw_plague','rw_astral_overclock','rw_blood_oath','rw_artificer',
  'rw_duality','rw_mosaic','rw_chaos','rw_rift','rw_dream','rw_phoenix','rw_cure','rw_bulwark',
  'rw_white','rw_metamorphosis','rw_thunder_pact','rw_obsession','rw_bramble','rw_radiance','rw_lionheart','rw_wealth',
  'rw_kingslayer','rw_primal_tempest','rw_inquisitor_seal','rw_retaliation_bastion',
] as const;

const LEGACY_17_JEWEL_IDS = [
  'jwl_rainbow_facet','jwl_ruby_fervor','jwl_scintillating','jwl_primal_pack','jwl_facet_lightning','jwl_facet_blizzard',
  'jwl_facet_meteor','jwl_facet_venom','jwl_ks_elemental_overload','jwl_ks_mind_over_matter','jwl_ks_mosaic_zen','jwl_ks_blood_magic',
  'jwl_ks_lone_wolf','jwl_ks_iron_reflex','jwl_ks_cold_infiltrator','jwl_ks_venom_dervish','jwl_ks_fire_oath',
] as const;

export const LEGACY_ID_DISPOSITION_TABLE_V3: readonly LegacyIdDispositionEntryV3[] = (() => {
  const rows: LegacyIdDispositionEntryV3[] = [];
  for (const [id] of CLASSIC_64_IDENTITY) {
    rows.push({ legacyCategory: 'unique_or_mi_or_relic', legacyId: id, disposition: 'retained_rebound', v3TargetRule: `CATALOG.md U01-U64 -> ${id}` });
  }
  for (const id of ['mi_andariel_venomblade', 'mi_duriel_frostcarapace', 'mi_mephisto_stormpelt', 'mi_diablo_hellfire_xbow', 'mi_baal_void_orb']) {
    rows.push({ legacyCategory: 'unique_or_mi_or_relic', legacyId: id, disposition: 'retained_rebound', v3TargetRule: `CATALOG.md MB1-MB5 -> ${id}` });
  }
  for (const id of ['uniq_wt3_reaper_blade', 'uniq_wt3_tragoul_crown', 'uniq_wt3_nephalem_ring']) {
    rows.push({ legacyCategory: 'unique_or_mi_or_relic', legacyId: id, disposition: 'retained_rebound', v3TargetRule: `CATALOG.md Endgame Relics -> ${id}` });
  }
  for (const [id] of RUNE_33_IDENTITY) {
    rows.push({ legacyCategory: 'rune', legacyId: id, disposition: 'retained_rebound', v3TargetRule: `CATALOG.md 33 Runes -> ${id}` });
  }
  for (const id of ['act1_rogue', 'act2_desert', 'act3_ironwolf', 'act5_barbarian']) {
    rows.push({ legacyCategory: 'mercenary', legacyId: id, disposition: 'retained_rebound', v3TargetRule: `ROUTES.md Mercenaries -> ${id}` });
  }
  for (const id of LEGACY_82_BASE_IDS) {
    rows.push({ legacyCategory: 'base', legacyId: id, disposition: 'retired_replaced', v3TargetRule: 'ITEMS.md b01.1..b48.3 (144 bases)' });
  }
  for (const id of LEGACY_69_AFFIX_IDS) {
    rows.push({ legacyCategory: 'affix', legacyId: id, disposition: 'retired_replaced', v3TargetRule: 'ITEMS.md a01.1..a22.6 (132 groups) + a23.1..a23.6 (blue)' });
  }
  for (const id of LEGACY_53_SET_ITEM_IDS) {
    rows.push({ legacyCategory: 'set_item', legacyId: id, disposition: 'retired_replaced', v3TargetRule: 'CATALOG.md set.S1A..S8B + set.C01..C14 (106 pieces)' });
  }
  for (const id of LEGACY_44_RUNEWORD_IDS) {
    rows.push({ legacyCategory: 'runeword', legacyId: id, disposition: 'retired_replaced', v3TargetRule: 'CATALOG.md rw.N01..N20 + rw.R01..R32 + rw.E01..E20 (72 runewords)' });
  }
  for (const id of LEGACY_17_JEWEL_IDS) {
    rows.push({ legacyCategory: 'jewel', legacyId: id, disposition: 'retired_replaced', v3TargetRule: 'CATALOG.md jewel.J01..J40 + 36-group random jewel pool' });
  }
  return rows;
})();

// ==================== 13. Build Complete S4 `DefinitionV3[]` & `DefinitionRegistryV3` ====================

const ALL_ROUTE_MECH_TARGET_DEFS: readonly DefinitionV3[] = (() => {
  const ids = new Set<string>();
  for (const rRow of ROUTE_PACK_16_ROWS_V3) {
    if (rRow.K1.mechId) ids.add(rRow.K1.mechId);
    if (rRow.K2.mechId) ids.add(rRow.K2.mechId);
    if (rRow.D.mechId) ids.add(rRow.D.mechId);
    ids.add(rRow.S4pc.mechId);
    if (rRow.MF.mechId) ids.add(rRow.MF.mechId);
  }
  return Array.from(ids)
    .sort()
    .map(id => ({
      id,
      revision: 1,
      category: 'skill' as const,
      displayName: id,
      description: `V3 S4 route-specific item mechanic handler ${id}`,
      tags: ['v3_route_item_mechanic'],
      effects: [],
      sourceKeys: ['catalog:route_pack'],
    }));
})();

const ALL_REPLACE_FORM_TARGET_DEFS: readonly DefinitionV3[] = [
  { id: 'replace_form.1B_D_single_2s_fire', revision: 1, category: 'skill', displayName: '昼霜誓约形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:1B-D'] },
  { id: 'replace_form.2B_D_all_corpse_poison', revision: 1, category: 'skill', displayName: '尸花誓约形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:2B-D'] },
  { id: 'replace_form.4A_D_3seg_36fury', revision: 1, category: 'skill', displayName: '刃环誓约形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:4A-D'] },
  { id: 'replace_form.4B_D_no_floor_no_leech', revision: 1, category: 'skill', displayName: '赤潮誓约形态', tags: ['v3_replace_form', 'slot_Q', 'conflicts_4BR_node'], effects: [], sourceKeys: ['catalog:4B-D'] },
  { id: 'replace_form.5A_D_fixed_wide_field', revision: 1, category: 'skill', displayName: '天轮誓约形态', tags: ['v3_replace_form', 'slot_P'], effects: [], sourceKeys: ['catalog:5A-D'] },
  { id: 'replace_form.6B_D_single_extra_20w', revision: 1, category: 'skill', displayName: '朝凰誓约形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:6B-D'] },
  { id: 'replace_form.7A_D_single_3w_full_aim', revision: 1, category: 'skill', displayName: '猎月誓约形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:7A-D'] },
  { id: 'replace_form.8A_D_tracking_volcano_slow6f', revision: 1, category: 'skill', displayName: '风穴誓约形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:8A-D'] },
  { id: 'replace_form.J39_7A_single_return_18w', revision: 1, category: 'skill', displayName: '贯月孤矢形态', tags: ['v3_replace_form', 'slot_Q'], effects: [], sourceKeys: ['catalog:J39'] },
  { id: 'replace_form.J40_7A_5arrow_no_scatter', revision: 1, category: 'skill', displayName: '漫天散雨形态', tags: ['v3_replace_form', 'slot_Q', 'forbids_scatter'], effects: [], sourceKeys: ['catalog:J40'] },
];

export function buildS4CatalogDefinitionsV3(): DefinitionV3[] {
  const defs: DefinitionV3[] = [
    ...ALL_ROUTE_MECH_TARGET_DEFS,
    ...ALL_REPLACE_FORM_TARGET_DEFS,
  ];

  // Uniques (136) + Endgame Relics (3)
  for (const u of [...ORDINARY_136_UNIQUES_V3, ...ENDGAME_3_RELICS_V3]) {
    defs.push({
      id: u.id,
      revision: 1,
      category: 'unique',
      displayName: u.displayName,
      description: u.summaryDesc,
      tags: [
        'v3_unique',
        u.roleKind,
        `stage_${u.stage}`,
        u.familyCode,
        ...(u.fixedSockets > 0 ? [`fixed_sockets_${u.fixedSockets}`] : []),
        ...(u.hasUniqueRingMechanism ? ['unique_ring_mechanism'] : []),
        ...(u.routeRestriction ? [`route_only_${u.routeRestriction}`] : []),
      ],
      effects: [...u.effects],
      sourceKeys: [...u.sourceKeys],
    });
  }

  // Set Pieces (106) + Set Bonuses (74)
  for (const sp of ALL_106_SET_PIECES_V3) {
    defs.push({
      id: sp.id,
      revision: 1,
      category: 'set_piece',
      displayName: sp.displayName,
      description: sp.summaryDesc,
      tags: ['v3_set_piece', `set_${sp.setId}`, sp.familyCode, 'stage_M'],
      effects: [...sp.effects],
      sourceKeys: ['drop:world_m', `set:${sp.setId}`],
    });
  }
  for (const fam of ALL_30_SET_FAMILIES_V3) {
    for (const bon of fam.bonuses) {
      defs.push({
        id: bon.bonusDefId,
        revision: 1,
        category: 'set_bonus',
        displayName: `${fam.displayName}（${bon.requiredPieces}件）`,
        description: bon.summaryDesc,
        tags: ['v3_set_bonus', `set_${fam.setId}`, `pieces_${bon.requiredPieces}`],
        effects: [...bon.effects],
        sourceKeys: [`set_bonus:${fam.setId}`],
      });
    }
  }

  // MIs (34)
  for (const mi of ALL_34_MIS_V3) {
    defs.push({
      id: mi.id,
      revision: 1,
      category: 'mi',
      displayName: mi.displayName,
      description: mi.summaryDesc,
      tags: [
        'v3_mi',
        mi.miSubkind,
        mi.familyCode,
        `stage_${mi.stage}`,
        ...(mi.routeRestriction ? [`route_only_${mi.routeRestriction}`] : []),
      ],
      effects: [...mi.effects],
      sourceKeys: [...mi.sourceKeys],
    });
  }

  // Runes (33) & Runewords (72)
  for (const rn of ALL_33_RUNES_V3) {
    defs.push({
      id: rn.id,
      revision: 1,
      category: 'rune',
      displayName: rn.displayName,
      description: rn.summaryDesc,
      tags: ['v3_rune', `rune_${rn.runeNumber}`, `stage_${rn.stage}`],
      effects: [...rn.effects],
      sourceKeys: [`drop:rune_${rn.stage.toLowerCase()}`],
    });
  }
  for (const rw of ALL_72_RUNEWORDS_V3) {
    defs.push({
      id: rw.id,
      revision: 1,
      category: 'runeword',
      displayName: rw.displayName,
      description: rw.summaryDesc,
      tags: ['v3_runeword', rw.aliasCode, `stage_${rw.stage}`, `sockets_${rw.requiredSockets}`, ...rw.allowedFamilies],
      effects: [...rw.effects],
      sourceKeys: [`runeword:${rw.aliasCode}`],
    });
  }

  // Fixed Jewels (40) + Random Jewel Base Definition (`jewel.random`)
  for (const jw of ALL_40_FIXED_JEWELS_V3) {
    defs.push({
      id: jw.id,
      revision: 1,
      category: 'jewel',
      displayName: jw.displayName,
      description: jw.summaryDesc,
      tags: ['v3_fixed_jewel', jw.jewelKind, `stage_${jw.stage}`, ...(jw.isKeystoneJewel ? ['keystone_jewel'] : [])],
      effects: [...jw.effects],
      sourceKeys: [`drop:jewel_${jw.stage.toLowerCase()}`, `catalog:${jw.aliasCode}`],
    });
  }
  defs.push({
    id: 'jewel.random',
    revision: 1,
    category: 'jewel',
    displayName: '随机雕琢宝珠',
    description: '噩梦起掉落，从36组属性池抽取2条不重复词缀（不可锻造）',
    tags: ['v3_random_jewel', 'stage_M'],
    effects: [],
    sourceKeys: ['drop:jewel_m'],
  });
  defs.push({
    id: 'base.socketable_jewel',
    revision: 1,
    category: 'base',
    displayName: '宝珠基底',
    description: '可镶嵌宝珠通用基底',
    tags: ['v3_socketable_base'],
    effects: [],
    sourceKeys: ['catalog:jewel_base'],
  });
  defs.push({
    id: 'base.socketable_rune',
    revision: 1,
    category: 'base',
    displayName: '符文基底',
    description: '可镶嵌符文通用基底',
    tags: ['v3_socketable_base'],
    effects: [],
    sourceKeys: ['catalog:rune_base'],
  });

  // Charms: 3 size bases (`charm.small`, `charm.large`, `charm.grand`), 4 grand non-sunder mods, and 6 fixed sunder charms
  defs.push(
    { id: 'charm.small', revision: 1, category: 'charm', displayName: '小型护符', description: '随身占1×1格', tags: ['v3_charm', 'height_1', 'stage_N'], effects: [], sourceKeys: ['drop:charm_n'] },
    { id: 'charm.large', revision: 1, category: 'charm', displayName: '大型护符', description: '随身占1×2格', tags: ['v3_charm', 'height_2', 'stage_M'], effects: [], sourceKeys: ['drop:charm_m'] },
    { id: 'charm.grand', revision: 1, category: 'charm', displayName: '超大型护符', description: '随身占1×3格', tags: ['v3_charm', 'height_3', 'stage_H'], effects: [], sourceKeys: ['drop:charm_h'] }
  );
  for (const gm of GRAND_CHARM_4_MOD_OPTIONS_V3) {
    defs.push({
      id: gm.affixDefId,
      revision: 1,
      category: 'affix',
      displayName: gm.displayName,
      description: gm.displayName,
      tags: ['v3_grand_charm_mod'],
      effects: [mkEff(gm.affixDefId, 'eff', gm.effectKey, gm.op, gm.value, gm.unit)],
      sourceKeys: ['drop:charm_h'],
    });
  }
  for (const sc of ALL_6_SUNDER_CHARMS_V3) {
    defs.push({
      id: sc.id,
      revision: 1,
      category: 'charm',
      displayName: sc.displayName,
      description: sc.summaryDesc,
      tags: ['v3_charm', 'v3_sunder_charm', 'height_3', `sunder_${sc.element}`, 'stage_H'],
      effects: [...sc.effects],
      sourceKeys: ['drop:world_h_sunder', 'quest:act1_hell_first_clear'],
    });
  }

  // Mercenaries (4 retained IDs)
  for (const mId of ['act1_rogue', 'act2_desert', 'act3_ironwolf', 'act5_barbarian']) {
    defs.push({
      id: mId,
      revision: 1,
      category: 'mercenary',
      displayName: mId,
      description: `V3 Mercenary archetype ${mId}`,
      tags: ['v3_mercenary', mId],
      effects: [],
      sourceKeys: [`routes:mercenary_${mId}`],
    });
  }

  return defs;
}

/**
 * Compiles and returns the complete, strictly validated V3 S4 `DefinitionRegistryV3`
 * uniting S3 skills/nodes/keystones + 144 bases + S4 affixes/procs + S4 fixed catalog!
 * ZERO unhandled keys, ZERO duplicate IDs, ZERO dangling references, ZERO legacy surplus definitions.
 */
export function buildS4FullDefinitionRegistryV3(contentRev = V3_CONTENT_REV_S4): DefinitionRegistryV3 {
  const allDefs: DefinitionV3[] = [
    ...buildAll144BaseDefinitionsV3(),
    ...buildMasteryRouteSkillDefinitionsV3(),
    ...buildPairKeystoneDefinitionsV3(),
    ...buildS4AffixAndProcDefinitionsV3(),
    ...buildS4CatalogDefinitionsV3(),
  ];
  return validateAndCompileDefinitionsV3(allDefs, contentRev);
}
