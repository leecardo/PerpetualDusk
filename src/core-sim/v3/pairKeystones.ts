/**
 * PerpetualDusk V3 · S3 Ordered 56 Dual-Class Pair Keystones (`src/core-sim/v3/pairKeystones.ts`)
 *
 * Implements Q5, Q11, Q29, Q40, Q41, Q47, Q125 across `docs/v3/PAIRS.md` & `docs/v3/BUILD_V3_MASTERIES.md`:
 *  - Preserves all 56 ordered `KEYSTONE_MAP[priId + '+' + secId]` keys, `DUAL_CLASS_TITLES`, and `name`
 *    from `src/core-sim/data/masteries.json` while regenerating ALL 56 `desc` from `PAIRS.md`
 *    and attaching `mechanismSubtitle` where legacy names could mislead (`名称误导时追加机制副标题`).
 *  - Reverse pairs (`A+B` vs `B+A`) are strictly distinct ordered entries, NEVER aliases (`反向组合不是别名`).
 *  - Unlock gate: `priTotalHard >= 10 && secTotalHardH >= 6 && k >= 1` (`去掉k或同职组合→无基石`).
 *  - Deterministic Milestone Runtime Rules (`PAIRS.md §基石表读法`):
 *      * Listens ONLY to `depth === 0` counting events (`只监听深0，衍生不再加计数`)
 *      * At most `+1` count per root (`每个根最多记1`; `3系增热与消热同根只计一次`)
 *      * Reaches `3` -> fires deterministic effect (no proc roll!), enters `25F` group ICD (`组ICD25F`)
 *      * During `25F` group ICD, incoming roots do NOT increment counter (`冷却期间不计`; `第4个同帧无效；25F后再3个才可用`)
 *      * Map transition clears counter without clearing CD (`切图清计数不洗CD`)
 *      * Locks onto triggering target, falling back to nearest living enemy; if no living enemy exists, holds count (`无敌不花层`)
 *      * Consumes 1 from owner trigger budget (`4/root`, `12/rolling-25F`); if budget unavailable, retains count at `2` (`预算不足保留2`)
 *      * `X = (0.30 + 0.025 * k) * S`, independent triggered spell (`eff = 0, G = 1, no sub-conversion`),
 *        explicit color word (`雷/电、冰、火、毒、魔、物`) overrides secondary branch element (`固定色词覆盖副色`)
 *      * Default AoE: radius `3` grids, max `3` enemies, each `0.65 * X`; single-target `1.0 * X`
 *      * Non-damage buff/debuff default duration `50F`, refreshes without stacking
 *      * Q29: Extra granted/jewel keystones capped at `2` distinct extra keystones; duplicates emit explicit warning and do not double-fire.
 */

import { CompiledCharacterSheetV3 } from './compiler';
import {
  MASTERY_IDENTITY_CATALOG_V3,
  MASTERY_NUMBER_BY_ID_V3,
  MASTERY_ORDER_V3,
} from './masteryRoutes';
import { SECONDARY_TRANSMUTATION_TABLE_V3 } from './pointsAndPools';
import { DefinitionV3, ElementV3, MasteryIdV3, RouteBranchV3 } from './types';

export const KEYSTONE_MILESTONE_TARGET_V3 = 3 as const;
export const KEYSTONE_GROUP_ICD_FRAMES_V3 = 25 as const;
export const KEYSTONE_DEFAULT_BUFF_FRAMES_V3 = 50 as const;
export const KEYSTONE_DEFAULT_AOE_RADIUS_GRIDS_V3 = 3 as const;
export const KEYSTONE_DEFAULT_AOE_MAX_TARGETS_V3 = 3 as const;
export const KEYSTONE_DEFAULT_AOE_COEFF_MULT_V3 = 0.65 as const;
export const MAX_EXTRA_JEWEL_KEYSTONES_V3 = 2 as const;

export type OrderedPairKeyV3 = `${MasteryIdV3}+${MasteryIdV3}`;

export type KeystoneCountingRuleKindV3 =
  | '1A_arc_bolt_hit'
  | '1B_frost_or_flame_hit'
  | '2A_summon_or_bone_carve_hit'
  | '2B_plague_needle_hit'
  | '3A_heat_gain'
  | '3B_heat_spend_or_gain'
  | '4A_clash_hit'
  | '4B_actual_life_burned'
  | '5A_hammer_hit'
  | '5B_shield_bash_or_block'
  | '6A_sentry_hit'
  | '6B_actual_charge_consumed'
  | '7A_arrow_hit'
  | '7B_javelin_hit'
  | '8A_field_hit'
  | '8B_shapeshift_hit';

export function getPrimaryCountingRuleForRouteV3(
  primaryMastery: MasteryIdV3,
  routeBranch: RouteBranchV3
): { kind: KeystoneCountingRuleKindV3; label: string } {
  switch (`${primaryMastery}.${routeBranch}`) {
    case 'storm_sorcery.A':
      return { kind: '1A_arc_bolt_hit', label: '电矢(1A-P)有效命中' };
    case 'storm_sorcery.B':
      return { kind: '1B_frost_or_flame_hit', label: '冰火P或Q有效命中' };
    case 'necrotic_artifice.A':
      return { kind: '2A_summon_or_bone_carve_hit', label: '召唤物命中或刻骨(2A-P)命中' };
    case 'necrotic_artifice.B':
      return { kind: '2B_plague_needle_hit', label: '瘟针(2B-P)有效命中' };
    case 'horadric_arcanist.A':
      return { kind: '3A_heat_gain', label: '实际增热' };
    case 'horadric_arcanist.B':
      return { kind: '3B_heat_spend_or_gain', label: '实际消热或增热（同根至多计1）' };
    case 'zealot_penitent.A':
      return { kind: '4A_clash_hit', label: '交锋(4A-P)有效命中' };
    case 'zealot_penitent.B':
      return { kind: '4B_actual_life_burned', label: '实际燃血支付' };
    case 'holy_crusader.A':
      return { kind: '5A_hammer_hit', label: '祝锤(5A场或召回)有效命中' };
    case 'holy_crusader.B':
      return { kind: '5B_shield_bash_or_block', label: '盾击有效命中或成功格挡' };
    case 'shadow_assassin.A':
      return { kind: '6A_sentry_hit', label: '哨卫塔有效命中' };
    case 'shadow_assassin.B':
      return { kind: '6B_actual_charge_consumed', label: '实际消耗聚气球' };
    case 'valkyrie_ranger.A':
      return { kind: '7A_arrow_hit', label: '弓弩箭矢(7A-P/Q)有效命中' };
    case 'valkyrie_ranger.B':
      return { kind: '7B_javelin_hit', label: '投枪(7B-P/Q)有效命中' };
    case 'primal_druid.A':
      return { kind: '8A_field_hit', label: '持续场(8A龙卷/火山)有效命中' };
    case 'primal_druid.B':
      return { kind: '8B_shapeshift_hit', label: '变形近战(8B撕裂/震地)有效命中' };
  }
}

export type PairCode56V3 =
  | '1+2' | '1+3' | '1+4' | '1+5' | '1+6' | '1+7' | '1+8'
  | '2+1' | '2+3' | '2+4' | '2+5' | '2+6' | '2+7' | '2+8'
  | '3+1' | '3+2' | '3+4' | '3+5' | '3+6' | '3+7' | '3+8'
  | '4+1' | '4+2' | '4+3' | '4+5' | '4+6' | '4+7' | '4+8'
  | '5+1' | '5+2' | '5+3' | '5+4' | '5+6' | '5+7' | '5+8'
  | '6+1' | '6+2' | '6+3' | '6+4' | '6+5' | '6+7' | '6+8'
  | '7+1' | '7+2' | '7+3' | '7+4' | '7+5' | '7+6' | '7+8'
  | '8+1' | '8+2' | '8+3' | '8+4' | '8+5' | '8+6' | '8+7';

export interface PairKeystoneBlueprintV3 {
  pairKey: OrderedPairKeyV3;
  pairCode: PairCode56V3;
  definitionId: string;
  primaryMastery: MasteryIdV3;
  secondaryMastery: MasteryIdV3;
  priIndex: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  secIndex: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  dualClassTitle: string;
  /** Exact preserved `KEYSTONE_MAP[pairKey].name` from `masteries.json` */
  name: string;
  /** Added per PAIRS.md line 3 (`名称误导时追加机制副标题`) whenever legacy name mentions retired/different concepts */
  mechanismSubtitle: string | null;
  /** Exact cell instruction from PAIRS.md lines 24–33 */
  cellInstruction: string;
  /** Explicit fixed color override (`雷/电、冰、火、毒、魔、物`), or `null` to use secondary branch element */
  fixedElementOverride: ElementV3 | null;
  /** Whether the damage actor is an allied summon / virtual Wolf Shadow (`注明单位者用相应单位属性且不得触发主人效果`) */
  usesSummonOrWolfShadowActor: boolean;
  /** Regenerated V3 description per PAIRS.md */
  v3Desc: string;
}

interface RawPairRowEntry {
  pairCode: PairCode56V3;
  dualClassTitle: string;
  name: string;
  mechanismSubtitle: string | null;
  cellInstruction: string;
  fixedElementOverride: ElementV3 | null;
  usesSummonOrWolfShadowActor?: boolean;
}

const RAW_56_PAIR_TABLE_V3: readonly RawPairRowEntry[] = [
  // ==================== Row 1: 主 1 苍穹司祭 (电矢命中 / 冰火P或Q命中) ====================
  {
    pairCode: '1+2',
    dualClassTitle: '苍白引雷使',
    name: '【圣骸引雷仪】',
    mechanismSubtitle: '骨桩折射 · 独敌回击',
    cellInstruction: '骨桩折射X至另一敌，独敌回击.8X',
    fixedElementOverride: null,
  },
  {
    pairCode: '1+3',
    dualClassTitle: '星渊破法者',
    name: '【星轨天罚圣印】',
    mechanismSubtitle: '下一次施法减帧回蓝',
    cellInstruction: '下一法术−2F并回5蓝',
    fixedElementOverride: null,
  },
  {
    pairCode: '1+4',
    dualClassTitle: '狂雷苦修士',
    name: '【铁棘雷鸣圣咏】',
    mechanismSubtitle: '燃血2%留1血放范围X',
    cellInstruction: '付2%当前血放范围X，留1血',
    fixedElementOverride: null,
  },
  {
    pairCode: '1+5',
    dualClassTitle: '天罚大主教',
    name: '【圣堂折光雷冕】',
    mechanismSubtitle: '凝结护盾 · 破盾爆裂',
    cellInstruction: '得X盾，破盾放.5X',
    fixedElementOverride: null,
  },
  {
    pairCode: '1+6',
    dualClassTitle: '暗雷夜行官',
    name: '【夜帷惊雷秘契】',
    mechanismSubtitle: '延迟10F固定雷印范围爆破',
    cellInstruction: '落延迟10F雷印范围X',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '1+7',
    dualClassTitle: '雷鹰狩魔司',
    name: '【贯云雷翎圣契】',
    mechanismSubtitle: '下一P穿2敌 · 独敌补伤',
    cellInstruction: '下一P穿2敌，独敌补.6X',
    fixedElementOverride: null,
  },
  {
    pairCode: '1+8',
    dualClassTitle: '极北风暴先知',
    name: '【霜林雷暴古印】',
    mechanismSubtitle: '脚下双跳风圈（随副色）',
    cellInstruction: '脚下风圈2次.5X间隔10F',
    fixedElementOverride: null,
  },

  // ==================== Row 2: 主 2 圣骸炼金师 (召唤命中或刻骨命中 / 瘟针命中) ====================
  {
    pairCode: '2+1',
    dualClassTitle: '雷骸构装师',
    name: '【魂电导流魔像】',
    mechanismSubtitle: '主目标固定电击连锁（无需魔像）',
    cellInstruction: '主目标电击X跳1',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '2+3',
    dualClassTitle: '秘银尸骸学者',
    name: '【秘银圣骸炉心】',
    mechanismSubtitle: '下次Q免蓝且T减冷却（无需石魔）',
    cellInstruction: '下一次Q免蓝，T减10F',
    fixedElementOverride: null,
  },
  {
    pairCode: '2+4',
    dualClassTitle: '血棘守墓人',
    name: '【荆棘血誓魔像】',
    mechanismSubtitle: '召唤回血且目标建流血层（无需石魔）',
    cellInstruction: '召唤回10%血且目标流血一次按X',
    fixedElementOverride: 'phys',
  },
  {
    pairCode: '2+5',
    dualClassTitle: '圣骨匣执事',
    name: '【撒卡兰姆圣骨匣】',
    mechanismSubtitle: '我方最低血比单位获X护盾',
    cellInstruction: '我方最残单位得X盾',
    fixedElementOverride: null,
  },
  {
    pairCode: '2+6',
    dualClassTitle: '腐毒解剖官',
    name: '【夜帷蚀骨秘仪】',
    mechanismSubtitle: '尸旁15F诡雷（无尸落目标处）',
    cellInstruction: '尸旁布雷15F后范围X',
    fixedElementOverride: null,
  },
  {
    pairCode: '2+7',
    dualClassTitle: '冥翎狩魂师',
    name: '【白骨穿云猎阵】',
    mechanismSubtitle: '满穿刺骨矢（不召女武神/石魔）',
    cellInstruction: '骨矢X穿刺100%一次',
    fixedElementOverride: null,
  },
  {
    pairCode: '2+8',
    dualClassTitle: '枯林万骸主祭',
    name: '【冥林万兽骸契】',
    mechanismSubtitle: '最近召唤/狼影协击并挂集火标记',
    cellInstruction: '最近召唤协击X并标记',
    fixedElementOverride: null,
    usesSummonOrWolfShadowActor: true,
  },

  // ==================== Row 3: 主 3 司辰秘术师 (增热 / 消热或增热) ====================
  {
    pairCode: '3+1',
    dualClassTitle: '天体坍缩使',
    name: '【星落雷渊坍缩】',
    mechanismSubtitle: '高热固定放电 · 低热回蓝（不重置热量）',
    cellInstruction: '热≥50放电X，否则回8蓝',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '3+2',
    dualClassTitle: '魂火占星官',
    name: '【魂火虹吸星盘】',
    mechanismSubtitle: '凭空造1尸并建中毒层',
    cellInstruction: '造1尸并在目标施毒按X',
    fixedElementOverride: 'poison',
  },
  {
    pairCode: '3+4',
    dualClassTitle: '沸血秘仪官',
    name: '【沸血超载秘炉】',
    mechanismSubtitle: '消10热换X盾 · 热不足得0.3X盾',
    cellInstruction: '消10热换X盾，不足不消改.3X盾',
    fixedElementOverride: null,
  },
  {
    pairCode: '3+5',
    dualClassTitle: '圣焰观星使',
    name: '【圣焰恒温棱镜】',
    mechanismSubtitle: '余热全队回5蓝并得0.4X盾',
    cellInstruction: '余热光环全队回5蓝得.4X盾',
    fixedElementOverride: null,
  },
  {
    pairCode: '3+6',
    dualClassTitle: '夜蚀秘术师',
    name: '【夜蚀相位诡印】',
    mechanismSubtitle: '下次泄热Q附5F延迟范围爆破',
    cellInstruction: '下一泄热附延迟5F范围X',
    fixedElementOverride: null,
  },
  {
    pairCode: '3+7',
    dualClassTitle: '星弦司命官',
    name: '【星轨穿云棱镜】',
    mechanismSubtitle: '星轨贯穿至多2敌各0.7X',
    cellInstruction: '轨迹贯穿2敌各.7X',
    fixedElementOverride: null,
  },
  {
    pairCode: '3+8',
    dualClassTitle: '荒星守望者',
    name: '【苍星古树结界】',
    mechanismSubtitle: '目标处留3跳固定火场',
    cellInstruction: '留下3跳火场各.35X间隔10F',
    fixedElementOverride: 'fire',
  },

  // ==================== Row 4: 主 4 荆棘苦修者 (交锋命中 / 实际燃血) ====================
  {
    pairCode: '4+1',
    dualClassTitle: '怒雷鞭笞者',
    name: '【雷霆苦修圣痕】',
    mechanismSubtitle: '近敌固定链电（无战后剖尸掉率加成）',
    cellInstruction: '近敌链电X跳1',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '4+2',
    dualClassTitle: '食尸苦行僧',
    name: '【血肉圣餐秘礼】',
    mechanismSubtitle: '目标建毒层并授权50F持续汲取',
    cellInstruction: '击中者施毒按X并授权汲取50F',
    fixedElementOverride: 'poison',
  },
  {
    pairCode: '4+3',
    dualClassTitle: '铭痕破界者',
    name: '【秘文烙铁狂怒】',
    mechanismSubtitle: '下次Q减2F并回5%最大生命',
    cellInstruction: '下次Q后摇−2F，回5%血',
    fixedElementOverride: null,
  },
  {
    pairCode: '4+5',
    dualClassTitle: '血誓十字军',
    name: '【苦修圣印铁誓】',
    mechanismSubtitle: '50F全队护甲+20%且自身得0.5X盾',
    cellInstruction: '全队护甲+20%，本人得.5X盾',
    fixedElementOverride: null,
  },
  {
    pairCode: '4+6',
    dualClassTitle: '剥皮处刑官',
    name: '【夜帷剖尸圣礼】',
    mechanismSubtitle: '下次P附背刺X（无剖尸符文掉率特权）',
    cellInstruction: '下次P附背刺X',
    fixedElementOverride: null,
  },
  {
    pairCode: '4+7',
    dualClassTitle: '裂风掠夺者',
    name: '【朔风断骨血契】',
    mechanismSubtitle: '扇面3弹不重叠打击',
    cellInstruction: '向前扇面3弹各.6X不重叠',
    fixedElementOverride: null,
  },
  {
    pairCode: '4+8',
    dualClassTitle: '荒血狂信徒',
    name: '【太古荒血图腾】',
    mechanismSubtitle: '狼影虚拟召唤协击并返怒/回血',
    cellInstruction: '召狼影协击X，返5怒或2%血',
    fixedElementOverride: null,
    usesSummonOrWolfShadowActor: true,
  },

  // ==================== Row 5: 主 5 圣堂裁决官 (锤命中 / 盾击或格挡) ====================
  {
    pairCode: '5+1',
    dualClassTitle: '雷霆审判官',
    name: '【天罚神圣雷冕】',
    mechanismSubtitle: '目标+50寒并受固定冰击0.6X',
    cellInstruction: '目标寒量+50并冰击.6X',
    fixedElementOverride: 'cold',
  },
  {
    pairCode: '5+2',
    dualClassTitle: '苍白审讯官',
    name: '【净骨圣物壁垒】',
    mechanismSubtitle: '目标50F降毒抗6点并爆范围X',
    cellInstruction: '目标腐蚀降毒抗6并范围X',
    fixedElementOverride: null,
  },
  {
    pairCode: '5+3',
    dualClassTitle: '星环圣殿骑士',
    name: '【星轨圣锤圣域】',
    mechanismSubtitle: 'T技能冷却减20F并获0.6X护盾',
    cellInstruction: 'T减20F，得.6X盾',
    fixedElementOverride: null,
  },
  {
    pairCode: '5+4',
    dualClassTitle: '铁血异端锤',
    name: '【狂热裁决铁印】',
    mechanismSubtitle: '下次受直击/格挡额外固定反伤X',
    cellInstruction: '下次受攻击额外反伤X',
    fixedElementOverride: 'phys',
  },
  {
    pairCode: '5+6',
    dualClassTitle: '灰烬猎巫人',
    name: '【影散圣铠裁决】',
    mechanismSubtitle: '目标脚下哨印两连射',
    cellInstruction: '目标脚下哨印2射各.5X间隔12F',
    fixedElementOverride: null,
  },
  {
    pairCode: '5+7',
    dualClassTitle: '银翼圣堂骑',
    name: '【圣光穿刺羽誓】',
    mechanismSubtitle: '下一锤或盾击波及额外2敌',
    cellInstruction: '下一锤或盾波多命中2敌各.6X',
    fixedElementOverride: null,
  },
  {
    pairCode: '5+8',
    dualClassTitle: '古树护教军',
    name: '【古橡圣堂铁壁】',
    mechanismSubtitle: '护卫/狼影协击 · 有真实召唤时分担+10%',
    cellInstruction: '护卫协击X并分担10%',
    fixedElementOverride: null,
    usesSummonOrWolfShadowActor: true,
  },

  // ==================== Row 6: 主 6 夜帷刺客 (塔命中 / 实耗球) ====================
  {
    pairCode: '6+1',
    dualClassTitle: '雷影弑法者',
    name: '【极电夜帷哨阵】',
    mechanismSubtitle: '固定电印X并叠1层感电',
    cellInstruction: '电印X并附1感电',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '6+2',
    dualClassTitle: '尸骸织影者',
    name: '【亡者连环葬仪】',
    mechanismSubtitle: '3跳固定毒雾（非怪物最大生命百分比尸爆）',
    cellInstruction: '毒雾3跳各.35X间隔10F',
    fixedElementOverride: 'poison',
  },
  {
    pairCode: '6+3',
    dualClassTitle: '幻星潜杀官',
    name: '【星蚀超频影阵】',
    mechanismSubtitle: '最近哨卫提前5F射击 · 无塔则回1球',
    cellInstruction: '最近塔提前5F射或回1球',
    fixedElementOverride: null,
  },
  {
    pairCode: '6+4',
    dualClassTitle: '血刃处决者',
    name: '【狂怒裂影连环】',
    mechanismSubtitle: '燃2%当前血留1血使下次Q附X',
    cellInstruction: '支付2%当前血使下次Q附X',
    fixedElementOverride: null,
  },
  {
    pairCode: '6+5',
    dualClassTitle: '圣罚暗影司',
    name: '【圣堂双爪审判】',
    mechanismSubtitle: '主人获X护盾且50F护甲+10%',
    cellInstruction: '塔或本人得X盾，护甲+10%',
    fixedElementOverride: null,
  },
  {
    pairCode: '6+7',
    dualClassTitle: '暗羽猎杀者',
    name: '【夜羽穿心机括】',
    mechanismSubtitle: '下一塔弹或P动作授权折返一次',
    cellInstruction: '下一塔弹或P折返一次',
    fixedElementOverride: null,
  },
  {
    pairCode: '6+8',
    dualClassTitle: '腐林夜猎官',
    name: '【腐林狼影葬歌】',
    mechanismSubtitle: '狼影虚拟召唤追击并减速10%',
    cellInstruction: '狼影追击X并减速10%',
    fixedElementOverride: null,
    usesSummonOrWolfShadowActor: true,
  },

  // ==================== Row 7: 主 7 朔风游侠 (箭命中 / 枪命中) ====================
  {
    pairCode: '7+1',
    dualClassTitle: '雷翎神射手',
    name: '【天罚雷霆羽契】',
    mechanismSubtitle: '固定落雷X · 目标已感电时连锁跳1',
    cellInstruction: '落雷X，目标感电时跳1',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '7+2',
    dualClassTitle: '冥矢送葬人',
    name: '【蚀骨冥矢猎印】',
    mechanismSubtitle: '按X施毒 · 目标已有毒则扩至1邻敌',
    cellInstruction: '施毒按X，已有毒则扩至邻敌1个',
    fixedElementOverride: 'poison',
  },
  {
    pairCode: '7+3',
    dualClassTitle: '星矢司弦官',
    name: '【星轨超频神弓】',
    mechanismSubtitle: 'T技能冷却减15F且下一P减2F',
    cellInstruction: 'T减15F，下一P−2F',
    fixedElementOverride: null,
  },
  {
    pairCode: '7+4',
    dualClassTitle: '怒风破阵使',
    name: '【狂怒破城重矢】',
    mechanismSubtitle: '下次Q附3%最大生命物理伤（封顶X）',
    cellInstruction: '下次Q附最大血3%物，封顶X',
    fixedElementOverride: 'phys',
  },
  {
    pairCode: '7+5',
    dualClassTitle: '圣翎女武神',
    name: '【圣堂女武神契】',
    mechanismSubtitle: '后续3次P各附0.35X魔伤（不召常驻女武神）',
    cellInstruction: '下一3次P各附.35X魔',
    fixedElementOverride: 'magic',
  },
  {
    pairCode: '7+6',
    dualClassTitle: '极夜追猎者',
    name: '【夜帷断疗穿心】',
    mechanismSubtitle: '布设机弩两连射各0.5X',
    cellInstruction: '置机弩2射各.5X间隔8F',
    fixedElementOverride: null,
  },
  {
    pairCode: '7+8',
    dualClassTitle: '苍林巡林官',
    name: '【荒林万兽护猎】',
    mechanismSubtitle: '挂集火标记并唤狼影协击X',
    cellInstruction: '兽群集火标记，狼影协击X',
    fixedElementOverride: null,
    usesSummonOrWolfShadowActor: true,
  },

  // ==================== Row 8: 主 8 荒野古祭司 (场命中 / 变形命中) ====================
  {
    pairCode: '8+1',
    dualClassTitle: '灾变唤雷师',
    name: '【极北灾变雷涡】',
    mechanismSubtitle: '目标固定链电X跳1',
    cellInstruction: '目标链电X跳1',
    fixedElementOverride: 'light',
  },
  {
    pairCode: '8+2',
    dualClassTitle: '腐殖荒神官',
    name: '【荒冢腐殖兽契】',
    mechanismSubtitle: '按X建毒层 · 50F内阵亡额外产1尸',
    cellInstruction: '施毒按X，死亡造额外1尸',
    fixedElementOverride: 'poison',
  },
  {
    pairCode: '8+3',
    dualClassTitle: '星蚀荒野使',
    name: '【星蚀古林秘印】',
    mechanismSubtitle: '有持续场则最近场延寿15F · 否则T减15F',
    cellInstruction: '最近场延15F或T减15F',
    fixedElementOverride: null,
  },
  {
    pairCode: '8+4',
    dualClassTitle: '狂兽血祭司',
    name: '【沸血巨兽图腾】',
    mechanismSubtitle: '获4%最大生命护盾且下一P附0.5X',
    cellInstruction: '得最大血4%盾，下一P附.5X',
    fixedElementOverride: null,
  },
  {
    pairCode: '8+5',
    dualClassTitle: '圣橡守林官',
    name: '【圣橡不朽誓约】',
    mechanismSubtitle: '全队获0.5X护盾并回3蓝',
    cellInstruction: '全队得.5X盾并回3蓝',
    fixedElementOverride: null,
  },
  {
    pairCode: '8+6',
    dualClassTitle: '夜嚎猎首祭',
    name: '【夜嚎撕裂兽群】',
    mechanismSubtitle: '埋设种子陷阱10F后范围爆破X',
    cellInstruction: '种子陷阱10F后范围X',
    fixedElementOverride: null,
  },
  {
    pairCode: '8+7',
    dualClassTitle: '霜月兽王祭',
    name: '【霜月双兽先锋】',
    mechanismSubtitle: '发射2枚不重叠风刃各0.6X（不召双巨兽）',
    cellInstruction: '射出2枚风刃各.6X不重叠',
    fixedElementOverride: null,
  },
];

export const PAIR_KEYSTONE_TABLE_V3: Readonly<Record<OrderedPairKeyV3, PairKeystoneBlueprintV3>> =
  (() => {
    const out = {} as Record<OrderedPairKeyV3, PairKeystoneBlueprintV3>;
    for (const raw of RAW_56_PAIR_TABLE_V3) {
      const [pNumStr, sNumStr] = raw.pairCode.split('+');
      const pIdx = Number(pNumStr) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
      const sIdx = Number(sNumStr) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
      const priId = MASTERY_ORDER_V3[pIdx - 1];
      const secId = MASTERY_ORDER_V3[sIdx - 1];
      const pairKey: OrderedPairKeyV3 = `${priId}+${secId}`;
      const priMeta = MASTERY_IDENTITY_CATALOG_V3[priId];
      const secMeta = MASTERY_IDENTITY_CATALOG_V3[secId];
      const countA = getPrimaryCountingRuleForRouteV3(priId, 'A').label;
      const countB = getPrimaryCountingRuleForRouteV3(priId, 'B').label;
      const definitionId = `keystone.${priId}__${secId}`;
      const subtitlePart = raw.mechanismSubtitle ? ` · ${raw.mechanismSubtitle}` : '';
      const v3Desc =
        `${raw.dualClassTitle}（主${priMeta.shortName} 65% · 副${secMeta.shortName} 35%${subtitlePart}）：` +
        `主A[${countA}] / 主B[${countB}]每满3次合规深0根触发（组ICD 25F，X=(0.30+0.025k)S）：${raw.cellInstruction}。`;

      out[pairKey] = {
        pairKey,
        pairCode: raw.pairCode,
        definitionId,
        primaryMastery: priId,
        secondaryMastery: secId,
        priIndex: pIdx,
        secIndex: sIdx,
        dualClassTitle: raw.dualClassTitle,
        name: raw.name,
        mechanismSubtitle: raw.mechanismSubtitle,
        cellInstruction: raw.cellInstruction,
        fixedElementOverride: raw.fixedElementOverride,
        usesSummonOrWolfShadowActor: Boolean(raw.usesSummonOrWolfShadowActor),
        v3Desc,
      };
    }
    return out;
  })();

export const ALL_56_ORDERED_PAIR_KEYS_V3: readonly OrderedPairKeyV3[] = Object.keys(
  PAIR_KEYSTONE_TABLE_V3
) as OrderedPairKeyV3[];

export function getOrderedPairKeystoneV3(
  primaryMastery: MasteryIdV3,
  secondaryMastery: MasteryIdV3 | null
): PairKeystoneBlueprintV3 | null {
  if (!secondaryMastery || secondaryMastery === primaryMastery) return null;
  return PAIR_KEYSTONE_TABLE_V3[`${primaryMastery}+${secondaryMastery}`] ?? null;
}

/**
 * Resolves the effective element for a pair keystone given the hero's chosen secondary branch (`A` or `B`).
 * Explicit color words (`雷/电、冰、火、毒、魔、物`) strictly override `secElement` (`PAIRS.md` line 35).
 */
export function resolvePairKeystoneElementV3(
  blueprint: PairKeystoneBlueprintV3,
  secBranch: RouteBranchV3
): ElementV3 {
  if (blueprint.fixedElementOverride) {
    return blueprint.fixedElementOverride;
  }
  const secSpec = SECONDARY_TRANSMUTATION_TABLE_V3[`${blueprint.secondaryMastery}:${secBranch}`];
  return secSpec.element;
}

/**
 * Exports all `56` ordered pair keystones as strict `DefinitionV3[]` (`category: 'keystone'`)
 * for compile-time validation and content-digest inclusion.
 */
export function buildPairKeystoneDefinitionsV3(): DefinitionV3[] {
  return ALL_56_ORDERED_PAIR_KEYS_V3.map(pairKey => {
    const bp = PAIR_KEYSTONE_TABLE_V3[pairKey];
    return {
      id: bp.definitionId,
      revision: 1,
      category: 'keystone',
      displayName: bp.mechanismSubtitle ? `${bp.name}（${bp.mechanismSubtitle}）` : bp.name,
      description: bp.v3Desc,
      tags: [
        'v3_pair_keystone',
        `pair_${bp.priIndex}_${bp.secIndex}`,
        `pri_${bp.primaryMastery}`,
        `sec_${bp.secondaryMastery}`,
        ...(bp.fixedElementOverride ? [`fixed_${bp.fixedElementOverride}`] : ['follows_sec_branch_color']),
        ...(bp.usesSummonOrWolfShadowActor ? ['unit_attributed'] : ['hero_attributed']),
      ],
      effects: [],
      sourceKeys: [`pairs_table:${bp.priIndex}_${bp.secIndex}`],
    };
  });
}

export interface ActiveHeroKeystoneEntryV3 {
  pairKey: OrderedPairKeyV3;
  blueprint: PairKeystoneBlueprintV3;
  source: 'innate_dual_class' | 'extra_jewel';
  effectiveElement: ElementV3;
  scaleCoeffX: number;
  baseAmountX: number;
}

export interface ResolvedHeroKeystoneSetV3 {
  activeKeystones: ActiveHeroKeystoneEntryV3[];
  duplicateWarnings: string[];
  overCapRejectedExtraIds: string[];
}

/**
 * Resolves innate pair keystone (`priHard >= 10 && secHardH >= 6 && k >= 1`) plus up to `2` distinct
 * extra socketed/jewel keystones (`Q29: 两颗不同基石上限；重复要预警`).
 */
export function resolveActiveKeystonesForHeroV3(
  compiled: CompiledCharacterSheetV3,
  extraGrantedPairKeys: readonly OrderedPairKeyV3[] = []
): ResolvedHeroKeystoneSetV3 {
  const activeKeystones: ActiveHeroKeystoneEntryV3[] = [];
  const duplicateWarnings: string[] = [];
  const overCapRejectedExtraIds: string[] = [];
  const seenPairs = new Set<OrderedPairKeyV3>();

  if (
    compiled.secondaryPool.keystoneUnlocked &&
    compiled.secondaryMastery &&
    compiled.secondaryMastery !== compiled.primaryMastery
  ) {
    const bp = getOrderedPairKeystoneV3(compiled.primaryMastery, compiled.secondaryMastery);
    if (bp) {
      const coeffX = compiled.secondaryPool.keystoneSpellScaleX; // 0.30 + 0.025 * k
      const sScale = bp.usesSummonOrWolfShadowActor
        ? 20 + 4 * compiled.level
        : compiled.spellScaleS;
      seenPairs.add(bp.pairKey);
      activeKeystones.push({
        pairKey: bp.pairKey,
        blueprint: bp,
        source: 'innate_dual_class',
        effectiveElement: resolvePairKeystoneElementV3(bp, compiled.secRouteBranch),
        scaleCoeffX: coeffX,
        baseAmountX: coeffX * sScale,
      });
    }
  }

  let extraAdded = 0;
  const fallbackCoeffX =
    compiled.secondaryPool.k >= 1 ? 0.30 + 0.025 * compiled.secondaryPool.k : 0.325;

  for (const extraKey of extraGrantedPairKeys) {
    const bp = PAIR_KEYSTONE_TABLE_V3[extraKey];
    if (!bp) continue;
    if (seenPairs.has(extraKey)) {
      duplicateWarnings.push(`DUPLICATE_KEYSTONE_IGNORED:${extraKey}`);
      continue;
    }
    if (extraAdded >= MAX_EXTRA_JEWEL_KEYSTONES_V3) {
      overCapRejectedExtraIds.push(extraKey);
      continue;
    }
    seenPairs.add(extraKey);
    extraAdded += 1;
    const sScale = bp.usesSummonOrWolfShadowActor
      ? 20 + 4 * compiled.level
      : compiled.spellScaleS;
    activeKeystones.push({
      pairKey: bp.pairKey,
      blueprint: bp,
      source: 'extra_jewel',
      effectiveElement: resolvePairKeystoneElementV3(bp, compiled.secRouteBranch),
      scaleCoeffX: fallbackCoeffX,
      baseAmountX: fallbackCoeffX * sScale,
    });
  }

  return {
    activeKeystones,
    duplicateWarnings,
    overCapRejectedExtraIds,
  };
}

export function getMasteryNumberV3(id: MasteryIdV3): number {
  return MASTERY_NUMBER_BY_ID_V3[id];
}
