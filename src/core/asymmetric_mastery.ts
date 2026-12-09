/**
 * 70/30 主副非对称双专精（Asymmetric Dual-Mastery）、异构资源拓扑与交汇形态蜕变（Keystone Transmuters）核心模块
 * 严格遵循 Node v26 erasableSyntaxOnly 与零 UI 无头规范：
 * 1. 四大暗黑专精体系：雷暴元素（storm_sorcery）、死灵构装（necrotic_artifice）、赫拉迪姆秘术学者（horadric_arcanist）、苦修狂战（zealot_penitent）
 * 2. 70/30 权限硬锁：主专精开放 Lv.1~30 全阶梯 + 异构资源槽 + 独享破格特权；副专精封顶 Lv.18 中阶节点且禁拿终极大招与破格特权
 * 3. 有序非对称交汇蜕变（A + B !== B + A）：全部 12 组有序主副搭配各自拥有独立篡改技能几何或资源行为的 Keystone 节点
 * 4. 标签化硬点协同（仅计入硬技能点，60 点软上限，四乘区桶隔离防膨胀）
 */

import type { ClassFrameProfile, DamageElement } from '../engine/d2_combat_gambit_engine.ts';
import type { ItemInstance, SeededRng, StatKey } from '../engine/d2_loot_engine.ts';
import type { SkillGeometryKind } from './render_protocol.ts';

/** 四大可选专精 ID */
export type MasteryId =
  | 'storm_sorcery'      // 雷暴元素系：极端闪电方差 + 静电削血
  | 'necrotic_artifice'  // 死灵构装系：战场尸体弹药池 + 吞噬真实装备铸造钢铁石魔
  | 'horadric_arcanist'  // 赫拉迪姆秘术学者：奥术热量槽超频 + FCR 折算压缩公共施法延迟（Casting Delay）
  | 'zealot_penitent';   // 萨卡兰姆苦修狂战：0蓝耗血契怒气 + 战后挖尸（Find Item）无视 NoDrop 二次抽 TC

/** 异构资源类型枚举 */
export type HeterogeneousResourceKind =
  | 'arcane_mana'        // 经典法力回路
  | 'corpse_and_golem'   // 亡骸计数 + 钢铁石魔继承体
  | 'arcane_heat'        // 奥术热量槽（0~100：60~88 为超频减帧区，>=100 过热自燃硬直）
  | 'penance_fury';      // 苦修血契怒气（0~100：受击/残血充能并提升有效攻速 EIAS）

/** 技能协同标签（仅认投入的硬技能点 Hard Points） */
export type SynergyTag = 'lightning' | 'projectile' | 'construct' | 'corpse' | 'temporal' | 'penance' | 'aoe_nova';

/** 技能阶梯层级（副专精严格封锁在 <= 18 级！） */
export type MasteryTierLevel = 1 | 6 | 12 | 18 | 24 | 30;

export const SECONDARY_MASTERY_MAX_TIER: MasteryTierLevel = 18;
export const PRIMARY_SKILL_MAX_HARD_POINTS = 20;
export const SECONDARY_SKILL_MAX_HARD_POINTS = 10;
export const TAG_SYNERGY_SOFT_CAP_POINTS = 60;

/** 专精技能节点定义 */
export interface MasterySkillNode {
  id: string;
  masteryId: MasteryId;
  name: string;
  tier: MasteryTierLevel;
  tags: SynergyTag[];
  element: DamageElement;
  geometry: SkillGeometryKind;
  /** 标准单帧预算基准秒伤（在 slvl=20 时） */
  budgetDpsAt20: number;
  /** 期望命中目标数 K（决定单发伤害反推与触发系数 1/K） */
  expectedTargetsK: number;
  /** 原始公共施法延迟（Ticks；仅主修秘术学者可用 FCR 折算压缩！） */
  baseCastingDelayTicks: number;
  description: string;
}

/** 主专精独占破格特权描述 */
export interface PrimaryRulePrivilege {
  id: string;
  name: string;
  summary: string;
}

/** 专精静态定义模板 */
export interface MasteryDefinition {
  id: MasteryId;
  name: string;
  heroTitle: string;
  assetKey: string;
  resourceKind: HeterogeneousResourceKind;
  privilege: PrimaryRulePrivilege;
  /** 用于 70% 主专精 + 30% 副专精插值合成角色的 25fps 帧率档案 */
  frameWeights: {
    baseCastFrames: number;
    castAnimSpeed: number;
    lightningCastFrames: number;
    baseAttackFrames: number;
    fhrAnimBaseFrames: number;
    lifePerVitality: number;
  };
  skills: MasterySkillNode[];
}

/** 非对称交汇形态蜕变节点（Keystone Transmuter：有序绑定 primary -> secondary） */
export interface KeystoneTransmuterDef {
  id: string;
  primary: MasteryId;
  secondary: MasteryId;
  name: string;
  archetypeTitle: string;
  behaviorSummary: string;
  /** 对主技能几何拓扑或异构资源的改写标记 */
  effectKind:
    | 'soul_arc_golem_conductor'   // 主死灵+副雷暴：闪电在铁魔身上弹跳充能爆发新星
    | 'corpse_lightning_pylon'     // 主雷暴+副死灵：场上尸体化为导电骨桩二次折射闪电
    | 'temporal_storm_discharge'   // 主秘术+副雷暴：超频瞬发裂隙落雷并泄放全部热量增伤
    | 'capacitor_mana_loop'        // 主雷暴+副秘术：连锁闪电额外弹跳+2并按命中返还法力
    | 'sacrament_corpse_hork'      // 主苦修+副死灵：战后挖尸成功同时引爆亡骸回血与圣火新星
    | 'thorns_martyr_golem'        // 主死灵+副苦修：吞装备铁魔获得苦修血契反伤光环
    | 'overclock_bone_shrapnel'    // 主秘术+副死灵：泄放热量时引爆全场骨桩发射穿透骨片
    | 'chrono_martyr_zeal'         // 主苦修+副秘术：低血怒气转化为局部时间加速额外连击
    | 'penitent_heat_conversion'   // 主秘术+副苦修：过热自燃不再硬直，改为燃血换取狂暴施法
    | 'tempest_fury_strikes'       // 主苦修+副雷暴：近战压碎打击命中时向后排迸射连锁电弧
    | 'martyr_static_nova'         // 主雷暴+副苦修：受击损失生命立即无前摇反震静电新星
    | 'chrono_golem_overdrive';    // 主死灵+副秘术：铁魔共享主人的 FCR 帧率提速与冷却压缩
}

/** 钢铁石魔吞噬真实装备后的固化构装状态 */
export interface ForgedIronGolemState {
  consumedItemUid: string;
  consumedItemName: string;
  inheritedAuraStat?: 'conviction_aura_lvl' | 'meditation_aura_lvl';
  inheritedAuraLevel: number;
  crushingBlowPct: number;
  bonusDefense: number;
  thornsReflectDamage: number;
  maxHp: number;
  hp: number;
}

/** 运行时异构资源池快照 */
export interface HeterogeneousResourceState {
  kind: HeterogeneousResourceKind;
  /** 主读数（法力 / 热量 0~100 / 怒气 0~100 / 尸体数） */
  current: number;
  max: number;
  /** 秘术学者：是否处于 60~88 超频减帧区间 */
  isOverclocked: boolean;
  /** 死灵构装：当前存活的吞装备钢铁石魔 */
  ironGolem: ForgedIronGolemState | null;
  /** 苦修狂战：本场累计挖尸额外爆出战利品次数 */
  totalHorkedLootCount: number;
}

/** 玩家当前装配的 70/30 双专精构建实例 */
export interface AsymmetricClassBuild {
  primary: MasteryId;
  secondary: MasteryId;
  /** key 为 MasterySkillNode.id，value 为投入的硬技能点数 */
  allocatedHardPoints: Record<string, number>;
  transmuter: KeystoneTransmuterDef;
  synthesizedFrameProfile: ClassFrameProfile;
}

// ============================================================================
// 1. 四大暗黑专精注册表
// ============================================================================

export const MASTERY_REGISTRY: Record<MasteryId, MasteryDefinition> = {
  storm_sorcery: {
    id: 'storm_sorcery',
    name: '雷暴元素',
    heroTitle: '冰雷女巫',
    assetKey: 'hero_sorceress',
    resourceKind: 'arcane_mana',
    privilege: {
      id: 'priv_storm_variance',
      name: '极端电弧方差与全屏静电力场',
      summary: '主修独占：闪电上限伤害额外 ×1.35（保留 1~极高上限过山车体感），静电立场可无视距离削减全屏非电免怪当前血量。',
    },
    frameWeights: {
      baseCastFrames: 14,
      castAnimSpeed: 256,
      lightningCastFrames: 19,
      baseAttackFrames: 20,
      fhrAnimBaseFrames: 8,
      lifePerVitality: 2.0,
    },
    skills: [
      { id: 'st_bolt', masteryId: 'storm_sorcery', name: '充能电弹', tier: 1, tags: ['lightning', 'projectile'], element: 'lightning', geometry: 'single', budgetDpsAt20: 3200, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '基础高频单体电弹' },
      { id: 'st_static', masteryId: 'storm_sorcery', name: '静电立场', tier: 6, tags: ['lightning', 'aoe_nova'], element: 'lightning', geometry: 'ring_nova', budgetDpsAt20: 2800, expectedTargetsK: 3.5, baseCastingDelayTicks: 0, description: '按百分比削减周围非电免敌人当前生命（地狱保底50%）' },
      { id: 'st_chain', masteryId: 'storm_sorcery', name: '连锁闪电', tier: 18, tags: ['lightning', 'projectile'], element: 'lightning', geometry: 'chain_bounce', budgetDpsAt20: 6800, expectedTargetsK: 3.4, baseCastingDelayTicks: 0, description: '在邻近敌群间连续折线弹跳（副修封顶可用）' },
      { id: 'st_beam', masteryId: 'storm_sorcery', name: '极光贯穿束', tier: 24, tags: ['lightning', 'projectile'], element: 'lightning', geometry: 'pierce_line', budgetDpsAt20: 8400, expectedTargetsK: 2.0, baseCastingDelayTicks: 0, description: '【主修独占 Lv.24】沿战线贯穿整排敌军的高压电束' },
      { id: 'st_mastery', masteryId: 'storm_sorcery', name: '毁灭雷暴支配', tier: 30, tags: ['lightning'], element: 'lightning', geometry: 'single', budgetDpsAt20: 0, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '【主修独占 Lv.30】大幅拉高闪电伤害峰值与破免后穿透' },
    ],
  },
  necrotic_artifice: {
    id: 'necrotic_artifice',
    name: '死灵构装',
    heroTitle: '构装死灵法师',
    assetKey: 'hero_necromancer',
    resourceKind: 'corpse_and_golem',
    privilege: {
      id: 'priv_iron_golem_consume',
      name: '钢铁石魔吞噬真实装备',
      summary: '主修独占：永久献祭一件真实暗金或符文之语铸造前排钢铁石魔，100% 继承该装备的信念/冥思灵气、压碎性打击与防御！',
    },
    frameWeights: {
      baseCastFrames: 16,
      castAnimSpeed: 256,
      lightningCastFrames: 19,
      baseAttackFrames: 20,
      fhrAnimBaseFrames: 7,
      lifePerVitality: 2.5,
    },
    skills: [
      { id: 'nc_teeth', masteryId: 'necrotic_artifice', name: '骨牙散射', tier: 1, tags: ['projectile', 'construct'], element: 'magic', geometry: 'pierce_line', budgetDpsAt20: 3100, expectedTargetsK: 2.2, baseCastingDelayTicks: 0, description: '穿透前排的魔法骨片' },
      { id: 'nc_ce', masteryId: 'necrotic_artifice', name: '尸体爆炸', tier: 12, tags: ['corpse', 'aoe_nova'], element: 'fire', geometry: 'ring_nova', budgetDpsAt20: 7500, expectedTargetsK: 3.6, baseCastingDelayTicks: 0, description: '引爆一具战场亡骸，造成怪物最大生命比例的物理与火焰混合爆炸' },
      { id: 'nc_pylon', masteryId: 'necrotic_artifice', name: '骸骨图腾桩', tier: 18, tags: ['corpse', 'construct'], element: 'magic', geometry: 'ground_zone', budgetDpsAt20: 4200, expectedTargetsK: 2.5, baseCastingDelayTicks: 0, description: '将地面尸体立为骨桩提供战术折射（副修封顶可用）' },
      { id: 'nc_iron_golem', masteryId: 'necrotic_artifice', name: '钢铁石魔铸造', tier: 24, tags: ['construct'], element: 'physical', geometry: 'melee_front', budgetDpsAt20: 6200, expectedTargetsK: 1.0, baseCastingDelayTicks: 25, description: '【主修独占 Lv.24】吞噬一件真实装备铸造继承其光环与特效的金属魔像' },
      { id: 'nc_revive_lord', masteryId: 'necrotic_artifice', name: '亡者大军统御', tier: 30, tags: ['construct', 'corpse'], element: 'physical', geometry: 'melee_front', budgetDpsAt20: 0, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '【主修独占 Lv.30】强化构装体生命、攻速与继承光环半径' },
    ],
  },
  horadric_arcanist: {
    id: 'horadric_arcanist',
    name: '秘术学者',
    heroTitle: '赫拉迪姆时序学者',
    assetKey: 'hero_arcanist',
    resourceKind: 'arcane_heat',
    privilege: {
      id: 'priv_fcr_compress_cd',
      name: '时序超频与 FCR 压缩施法延迟',
      summary: '主修独占：热量处于 60~88 超频区时施法动作帧立减 2 帧（最快 6 帧），且唯一允许将面板 FCR 折算缩减大招公共冷却（Casting Delay）！',
    },
    frameWeights: {
      baseCastFrames: 15,
      castAnimSpeed: 256,
      lightningCastFrames: 18,
      baseAttackFrames: 19,
      fhrAnimBaseFrames: 7,
      lifePerVitality: 2.2,
    },
    skills: [
      { id: 'ar_pulse', masteryId: 'horadric_arcanist', name: '奥术升温脉冲', tier: 1, tags: ['temporal', 'projectile'], element: 'magic', geometry: 'single', budgetDpsAt20: 3600, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '0蓝耗快速连发，每次施放积累 +16 点奥术热量' },
      { id: 'ar_slow_zone', masteryId: 'horadric_arcanist', name: '时间缓滞力场', tier: 12, tags: ['temporal', 'aoe_nova'], element: 'magic', geometry: 'ground_zone', budgetDpsAt20: 2900, expectedTargetsK: 3.0, baseCastingDelayTicks: 20, description: '使区域内敌人攻击帧延长 35%' },
      { id: 'ar_flux', masteryId: 'horadric_arcanist', name: '相位电容', tier: 18, tags: ['temporal'], element: 'magic', geometry: 'single', budgetDpsAt20: 0, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '稳定能量回路（副修封顶可用）' },
      { id: 'ar_starfall', masteryId: 'horadric_arcanist', name: '裂隙湮灭星落', tier: 30, tags: ['temporal', 'aoe_nova'], element: 'magic', geometry: 'ring_nova', budgetDpsAt20: 11200, expectedTargetsK: 3.2, baseCastingDelayTicks: 45, description: '【主修独占 Lv.30】原具有 1.8 秒延迟的核弹大招，可通过 FCR 压缩冷却并一次性泄放全部热量按每点 +1.5% 爆发增伤！' },
    ],
  },
  zealot_penitent: {
    id: 'zealot_penitent',
    name: '苦修狂战',
    heroTitle: '萨卡兰姆苦修审判官',
    assetKey: 'hero_penitent',
    resourceKind: 'penance_fury',
    privilege: {
      id: 'priv_hork_double_tc',
      name: '血契狂热与战后挖尸（Find Item）',
      summary: '主修独占：0 蓝耗靠受击与燃血积累怒气提速；击杀怪物后自动对亡骸执行【翻找物品】无视 NoDrop 二次独立抽取符文与暗金 TC！',
    },
    frameWeights: {
      baseCastFrames: 15,
      castAnimSpeed: 256,
      lightningCastFrames: 19,
      baseAttackFrames: 15,
      fhrAnimBaseFrames: 5, // 9帧极速受击硬直底子
      lifePerVitality: 3.8,
    },
    skills: [
      { id: 'zp_flagellate', masteryId: 'zealot_penitent', name: '苦修血鞭', tier: 1, tags: ['penance'], element: 'physical', geometry: 'melee_front', budgetDpsAt20: 4500, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '消耗微量生命换取怒气与高额压碎性打击' },
      { id: 'zp_thorns', masteryId: 'zealot_penitent', name: '圣火荆棘烙印', tier: 12, tags: ['penance', 'aoe_nova'], element: 'fire', geometry: 'ring_nova', budgetDpsAt20: 3800, expectedTargetsK: 3.0, baseCastingDelayTicks: 0, description: '受击时向周围反震圣火穿刺伤害（副修可用）' },
      { id: 'zp_vow', masteryId: 'zealot_penitent', name: '殉道坚韧誓言', tier: 18, tags: ['penance'], element: 'physical', geometry: 'single', budgetDpsAt20: 0, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '提升受击硬直恢复与低血物理减伤（副修封顶可用）' },
      { id: 'zp_hork', masteryId: 'zealot_penitent', name: '圣物搜刮（挖尸）', tier: 24, tags: ['penance', 'corpse'], element: 'physical', geometry: 'single', budgetDpsAt20: 0, expectedTargetsK: 1.0, baseCastingDelayTicks: 0, description: '【主修独占 Lv.24】搜刮怪物亡骸，65% 高概率无视 NoDrop 爆出第二份符文或暗金！' },
      { id: 'zp_martyr_zeal', masteryId: 'zealot_penitent', name: '狂热审判连击', tier: 30, tags: ['penance'], element: 'physical', geometry: 'melee_front', budgetDpsAt20: 9600, expectedTargetsK: 1.4, baseCastingDelayTicks: 0, description: '【主修独占 Lv.30】怒气越满攻速帧越快的高频重击' },
    ],
  },
};

// ============================================================================
// 2. 全部 12 组有序主副搭配的非对称交汇蜕变矩阵（严格保证 A + B !== B + A）
// ============================================================================

export const KEYSTONE_TRANSMUTERS: KeystoneTransmuterDef[] = [
  {
    id: 'kt_necro_storm',
    primary: 'necrotic_artifice',
    secondary: 'storm_sorcery',
    name: '魂电导流',
    archetypeTitle: '雷铸魔像统领',
    effectKind: 'soul_arc_golem_conductor',
    behaviorSummary: '主死灵+副雷暴：闪电法术不再直击敌人，改为注入己方【钢铁石魔】体内过载充能，使铁魔每次近战重击向周围爆发大范围雷暴新星！',
  },
  {
    id: 'kt_storm_necro',
    primary: 'storm_sorcery',
    secondary: 'necrotic_artifice',
    name: '骸骨避雷针',
    archetypeTitle: '骸骨雷暴女巫',
    effectKind: 'corpse_lightning_pylon',
    behaviorSummary: '主雷暴+副死灵：无法铸造铁魔，但场上所有怪物尸体自动立为【导电骨桩】；每次释放闪电时，每具骨桩同步向周围敌人二次折射电弧！',
  },
  {
    id: 'kt_arc_storm',
    primary: 'horadric_arcanist',
    secondary: 'storm_sorcery',
    name: '时序雷暴湮灭',
    archetypeTitle: '超频风暴学者',
    effectKind: 'temporal_storm_discharge',
    behaviorSummary: '主秘术+副雷暴：在 60~88 热量超频区施放【裂隙湮灭星落】时转化为无延迟瞬发高频雷暴，一次性泄放全部热量造成巨额闪电爆发！',
  },
  {
    id: 'kt_storm_arc',
    primary: 'storm_sorcery',
    secondary: 'horadric_arcanist',
    name: '奥术电容回路',
    archetypeTitle: '永动电弧大法师',
    effectKind: 'capacitor_mana_loop',
    behaviorSummary: '主雷暴+副秘术：不启用热量槽与冷却压缩，但连锁闪电最大弹跳次数 +2，且每次成功弹跳自动返还法力并抬升下一击电伤下限！',
  },
  {
    id: 'kt_pen_necro',
    primary: 'zealot_penitent',
    secondary: 'necrotic_artifice',
    name: '血肉圣餐挖尸',
    archetypeTitle: '掘墓苦修审判官',
    effectKind: 'sacrament_corpse_hork',
    behaviorSummary: '主苦修+副死灵：执行【圣物搜刮（挖尸）】翻出双倍战利品的瞬间同步引爆该亡骸，对周围敌群造成尸爆火伤并恢复自身 18% 生命！',
  },
  {
    id: 'kt_necro_pen',
    primary: 'necrotic_artifice',
    secondary: 'zealot_penitent',
    name: '苦修荆棘铁魔',
    archetypeTitle: '血誓铁魔死灵',
    effectKind: 'thorns_martyr_golem',
    behaviorSummary: '主死灵+副苦修：吞噬装备铸造的【钢铁石魔】额外披挂圣火荆棘烙印，每次在前排拦截怪物攻击时向全场反弹高额圣火穿刺伤害！',
  },
  {
    id: 'kt_arc_necro',
    primary: 'horadric_arcanist',
    secondary: 'necrotic_artifice',
    name: '超频骸骨破片',
    archetypeTitle: '时序骨爆学者',
    effectKind: 'overclock_bone_shrapnel',
    behaviorSummary: '主秘术+副死灵：泄放奥术热量时自动引爆场上最多 3 具亡骸，发射贯穿三条战线的高速时序骨矛！',
  },
  {
    id: 'kt_necro_arc',
    primary: 'necrotic_artifice',
    secondary: 'horadric_arcanist',
    name: '发条超频魔像',
    archetypeTitle: '发条构装宗师',
    effectKind: 'chrono_golem_overdrive',
    behaviorSummary: '主死灵+副秘术：角色面板 FCR 的 50% 直接转化为【钢铁石魔】的额外攻击速度 EIAS，打造抽搐级极速压碎铁魔！',
  },
  {
    id: 'kt_pen_arc',
    primary: 'zealot_penitent',
    secondary: 'horadric_arcanist',
    name: '刹那殉道连击',
    archetypeTitle: '时裂狂热苦修士',
    effectKind: 'chrono_martyr_zeal',
    behaviorSummary: '主苦修+副秘术：怒气超过 50 点时扭曲自身周围时间流，每次近战重击必定追加一次无动作帧消耗的残影重击！',
  },
  {
    id: 'kt_arc_pen',
    primary: 'horadric_arcanist',
    secondary: 'zealot_penitent',
    name: '苦修熔炉转化',
    archetypeTitle: '燃血秘术学者',
    effectKind: 'penitent_heat_conversion',
    behaviorSummary: '主秘术+副苦修：奥术热量达到 100 时不再触发过热自燃硬直，改为灼烧自身 12% 当前生命强制维持 6 帧极限超频施法！',
  },
  {
    id: 'kt_pen_storm',
    primary: 'zealot_penitent',
    secondary: 'storm_sorcery',
    name: '雷霆鞭笞审判',
    archetypeTitle: '雷罚狂战士',
    effectKind: 'tempest_fury_strikes',
    behaviorSummary: '主苦修+副雷暴：前排近战触发压碎性打击（CB）时，自动从受击目标身上向后排怪物迸射 3 道连锁闪电弧！',
  },
  {
    id: 'kt_storm_pen',
    primary: 'storm_sorcery',
    secondary: 'zealot_penitent',
    name: '殉道静电反震',
    archetypeTitle: '荆棘雷暴女巫',
    effectKind: 'martyr_static_nova',
    behaviorSummary: '主雷暴+副苦修：每次受击损失超过 8% 生命时，零蓝耗瞬发一次强化【静电立场】新星并获得短暂硬直免疫！',
  },
];

// ============================================================================
// 3. 70/30 双专精构建器、四乘区预算公式与异构资源核心算法
// ============================================================================

export function findKeystoneTransmuter(primary: MasteryId, secondary: MasteryId): KeystoneTransmuterDef {
  if (primary === secondary) {
    throw new Error('主专精与副专精不可相同');
  }
  const found = KEYSTONE_TRANSMUTERS.find((k) => k.primary === primary && k.secondary === secondary);
  if (!found) {
    throw new Error(`未定义的专精组合: ${primary} -> ${secondary}`);
  }
  return found;
}

/**
 * 按 70% 主专精 + 30% 副专精权重合成角色的 25fps AnimData.d2 帧率档案
 */
export function synthesizeDualMasteryFrameProfile(
  primary: MasteryId,
  secondary: MasteryId
): ClassFrameProfile {
  const p = MASTERY_REGISTRY[primary].frameWeights;
  const s = MASTERY_REGISTRY[secondary].frameWeights;
  const blend = (a: number, b: number) => Math.round(a * 0.7 + b * 0.3);

  const baseCast = blend(p.baseCastFrames, s.baseCastFrames);
  const baseAtk = blend(p.baseAttackFrames, s.baseAttackFrames);
  return {
    classId: 'sorceress',
    baseCastFrames: baseCast,
    castAnimSpeed: blend(p.castAnimSpeed, s.castAnimSpeed),
    castActionFrame: Math.max(3, Math.floor(baseCast * 0.48)),
    lightningCastFrames: blend(p.lightningCastFrames, s.lightningCastFrames),
    lightningActionFrame: 7,
    baseAttackFrames: baseAtk,
    attackActionFrame: Math.max(3, Math.floor(baseAtk * 0.45)),
    fhrAnimBaseFrames: blend(p.fhrAnimBaseFrames, s.fhrAnimBaseFrames),
  };
}

/**
 * 创建并校验符合 70/30 权限硬锁的双专精角色构建：
 * - 自动拦截副专精任何 > Lv.18 的越权加点（即副专精 24/30 级大招强制锁 0 点！）
 * - 主专精单技能上限 20 硬点，副专精单技能上限 10 硬点
 */
export function createAsymmetricClassBuild(
  primary: MasteryId,
  secondary: MasteryId,
  requestedHardPoints: Record<string, number> = {}
): AsymmetricClassBuild {
  const transmuter = findKeystoneTransmuter(primary, secondary);
  const allNodes = [
    ...MASTERY_REGISTRY[primary].skills,
    ...MASTERY_REGISTRY[secondary].skills,
  ];
  const sanitizedPoints: Record<string, number> = {};

  for (const node of allNodes) {
    const raw = Math.max(0, Math.floor(requestedHardPoints[node.id] ?? 0));
    if (node.masteryId === secondary) {
      if (node.tier > SECONDARY_MASTERY_MAX_TIER) {
        // 70/30 硬性权限锁：副专精严禁解锁 24 级与 30 级终极技能！
        sanitizedPoints[node.id] = 0;
      } else {
        sanitizedPoints[node.id] = Math.min(SECONDARY_SKILL_MAX_HARD_POINTS, raw);
      }
    } else {
      sanitizedPoints[node.id] = Math.min(PRIMARY_SKILL_MAX_HARD_POINTS, raw);
    }
  }

  return {
    primary,
    secondary,
    allocatedHardPoints: sanitizedPoints,
    transmuter,
    synthesizedFrameProfile: synthesizeDualMasteryFrameProfile(primary, secondary),
  };
}

/**
 * 计算标签化硬点协同乘区（桶 2）：
 * - 仅统计 allocatedHardPoints（装备 +全技能 严禁计入协同乘区！）
 * - 共享至少一个 SynergyTag 的其他技能每 1 硬点提供 +6% 协同，最多计入 60 硬点软上限（最高 +360% = 4.6x 封顶）
 */
export function calculateTagSynergyMultiplier(
  build: AsymmetricClassBuild,
  activeSkill: MasterySkillNode
): number {
  const allNodes = [
    ...MASTERY_REGISTRY[build.primary].skills,
    ...MASTERY_REGISTRY[build.secondary].skills,
  ];
  let matchingHardPoints = 0;
  for (const node of allNodes) {
    if (node.id === activeSkill.id) continue;
    const pts = build.allocatedHardPoints[node.id] ?? 0;
    if (pts <= 0) continue;
    if (node.tags.some((t) => activeSkill.tags.includes(t))) {
      matchingHardPoints += pts;
    }
  }
  const capped = Math.min(TAG_SYNERGY_SOFT_CAP_POINTS, matchingHardPoints);
  return Number((1 + capped * 0.06).toFixed(3));
}

/**
 * 单帧伤害预算与四乘区桶隔离结算公式：
 * Bucket 1 (单帧预算反推基础值) × Bucket 2 (硬点标签协同) × Bucket 3 (装备增伤/热量泄放池) × Bucket 4 (1 - 怪物有效抗性)
 * 同时返回归一化击中触发系数 procCoefficient = 1 / K，彻底杜绝高频多目标无限触发特效！
 */
export function evaluateFourBucketSkillDamage(
  build: AsymmetricClassBuild,
  skill: MasterySkillNode,
  bonusAllSkills: number,
  gearDamageBonusPct: number,
  effectiveEnemyResistPct: number,
  baseFrames: number,
  effectiveDelayTicks: number
): {
  expectedSingleHitDamage: number;
  damageRange: [number, number];
  procCoefficient: number;
} {
  const hardPts = Math.max(1, build.allocatedHardPoints[skill.id] ?? 1);
  const slvl = hardPts + Math.max(0, bonusAllSkills);
  const scaledBudgetDps = skill.budgetDpsAt20 * (0.35 + (slvl / 20) * 0.65);

  // Bucket 1: 按动作帧长、延迟与目标期望数 K 反推单次命中基准值
  const bucket1Base =
    (scaledBudgetDps * (baseFrames + 0.55 * effectiveDelayTicks)) /
    (25 * Math.max(1, skill.expectedTargetsK));

  // Bucket 2: 硬点标签协同桶
  const bucket2Synergy = calculateTagSynergyMultiplier(build, skill);

  // Bucket 3: 装备增伤与异构资源池加法合并
  const bucket3Gear = 1 + Math.max(0, gearDamageBonusPct) / 100;

  // Bucket 4: 抗性乘区
  const bucket4Res = Math.max(0, 1 - effectiveEnemyResistPct / 100);

  const meanDmg = Math.max(1, Math.round(bucket1Base * bucket2Synergy * bucket3Gear * bucket4Res));

  // 保留不同元素与主专精特权的“方差人格”
  let minDmg: number;
  let maxDmg: number;
  if (skill.element === 'lightning') {
    const peakMult = build.primary === 'storm_sorcery' ? 2.15 : 1.85;
    minDmg = Math.max(1, Math.round(meanDmg * 0.05));
    maxDmg = Math.max(minDmg + 2, Math.round(meanDmg * peakMult));
  } else {
    minDmg = Math.round(meanDmg * 0.82);
    maxDmg = Math.round(meanDmg * 1.18);
  }

  return {
    expectedSingleHitDamage: meanDmg,
    damageRange: [minDmg, maxDmg],
    procCoefficient: Number((1 / Math.max(1, skill.expectedTargetsK)).toFixed(3)),
  };
}

// ============================================================================
// 4. 三大新增异构资源与破格特权独立结算函数
// ============================================================================

/**
 * 死灵构装主专精特权：永久吞噬一件真实装备铸造【钢铁石魔】，完整继承其光环与压碎打击！
 * 若主专精不是 necrotic_artifice，直接拒绝铸造（验证 70/30 主修独占权！）
 */
export function forgeIronGolemFromItem(
  build: AsymmetricClassBuild,
  sacrificedItem: ItemInstance
): { ok: boolean; golem?: ForgedIronGolemState; reason?: string } {
  if (build.primary !== 'necrotic_artifice') {
    return { ok: false, reason: '仅【死灵构装】作为主专精（Lv.24）时可吞噬真实装备铸造钢铁石魔！' };
  }
  if (!sacrificedItem.identified) {
    return { ok: false, reason: '未鉴定的装备无法作为钢铁石魔构装核心' };
  }

  const sumStat = (key: StatKey) =>
    sacrificedItem.modifiers.filter((m) => m.stat === key).reduce((s, m) => s + m.value, 0);

  const convLvl = sumStat('conviction_aura_lvl');
  const medLvl = sumStat('meditation_aura_lvl');
  const inheritedAuraStat = convLvl > 0 ? 'conviction_aura_lvl' : medLvl > 0 ? 'meditation_aura_lvl' : undefined;
  const inheritedAuraLevel = convLvl > 0 ? convLvl : medLvl;
  const cbPct = sumStat('crushing_blow_pct');
  const defBonus = (sacrificedItem.defense ?? 150) + sumStat('flat_defense');
  const thorns = build.transmuter.effectKind === 'thorns_martyr_golem' ? 980 : 160;
  const golemHp = 3400 + defBonus * 2;

  return {
    ok: true,
    golem: {
      consumedItemUid: sacrificedItem.uid,
      consumedItemName: sacrificedItem.displayName,
      inheritedAuraStat,
      inheritedAuraLevel,
      crushingBlowPct: cbPct,
      bonusDefense: defBonus,
      thornsReflectDamage: thorns,
      maxHp: golemHp,
      hp: golemHp,
    },
  };
}

/**
 * 赫拉迪姆秘术学者主专精特权：计算奥术热量超频帧率修正与 FCR 折算公共施法延迟（Casting Delay）
 */
export function evaluateArcanistTemporalState(
  build: AsymmetricClassBuild,
  currentHeat: number,
  fcr: number,
  baseCastFrames: number,
  baseCastingDelayTicks: number
): {
  effectiveCastFrames: number;
  effectiveDelayTicks: number;
  isOverclocked: boolean;
  isOverheatedStun: boolean;
} {
  if (build.primary !== 'horadric_arcanist') {
    return {
      effectiveCastFrames: baseCastFrames,
      effectiveDelayTicks: baseCastingDelayTicks,
      isOverclocked: false,
      isOverheatedStun: false,
    };
  }

  const isOverclocked = currentHeat >= 60 && currentHeat <= 88;
  const hasBurnConversion = build.transmuter.effectKind === 'penitent_heat_conversion';
  const isOverheatedStun = currentHeat >= 100 && !hasBurnConversion;

  // 超频区立减 2 帧（最快可突破至 6 帧极速脉冲），过热临近（89~99）阻滞 +2 帧
  let effectiveCastFrames = baseCastFrames;
  if (isOverclocked || (currentHeat >= 100 && hasBurnConversion)) {
    effectiveCastFrames = Math.max(6, baseCastFrames - 2);
  } else if (currentHeat > 88) {
    effectiveCastFrames = baseCastFrames + 2;
  }

  // 独享破格特权：将有效 FCR 压缩原本锁死的公共施法延迟（如 45 帧星落压缩至 22 帧！）
  const efcr = Math.min(75, Math.floor((Math.max(0, fcr) * 120) / (Math.max(0, fcr) + 120)));
  const effectiveDelayTicks =
    baseCastingDelayTicks > 0
      ? Math.max(10, Math.round(baseCastingDelayTicks * (100 / (100 + efcr * 1.45))))
      : 0;

  return {
    effectiveCastFrames,
    effectiveDelayTicks,
    isOverclocked,
    isOverheatedStun,
  };
}

/**
 * 萨卡兰姆苦修狂战主专精特权：战后对亡骸执行【圣物搜刮（挖尸 Find Item）】，无视 NoDrop 二次独立抽取战利品！
 */
export function attemptPenitentCorpseHork(
  build: AsymmetricClassBuild,
  isEliteCorpse: boolean,
  rng: SeededRng
): {
  attempted: boolean;
  horkSuccess: boolean;
  bonusRuneOrUniqueTier: 'high_rune' | 'unique_item' | 'crafting_shards' | null;
  triggersSacramentExplosion: boolean;
} {
  if (build.primary !== 'zealot_penitent') {
    return {
      attempted: false,
      horkSuccess: false,
      bonusRuneOrUniqueTier: null,
      triggersSacramentExplosion: false,
    };
  }

  const successChance = isEliteCorpse ? 0.72 : 0.56;
  const horkSuccess = rng.nextFloat() < successChance;
  if (!horkSuccess) {
    return {
      attempted: true,
      horkSuccess: false,
      bonusRuneOrUniqueTier: null,
      triggersSacramentExplosion: false,
    };
  }

  const roll = rng.nextFloat();
  const tier = roll < 0.22 ? 'high_rune' : roll < 0.52 ? 'unique_item' : 'crafting_shards';
  return {
    attempted: true,
    horkSuccess: true,
    bonusRuneOrUniqueTier: tier,
    triggersSacramentExplosion: build.transmuter.effectKind === 'sacrament_corpse_hork',
  };
}
