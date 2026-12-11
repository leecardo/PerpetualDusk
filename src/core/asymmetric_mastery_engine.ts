/**
 * 6 大异构主专精 × 30 种 70/30 非对称双专精融合与蜕变基石无头引擎
 * Zero-UI Headless Core Module (`src/core/asymmetric_mastery_engine.ts`)
 *
 * 核心设计准则（根除放置文字游戏换皮同质化）：
 * 1. 六大异构资源拓扑 + 独享破格特权（仅 70% 主专精可解锁 Lv.30 大招与破格特权，30% 副专精硬封顶 Lv.18）：
 *    - `storm_sorcery`（雷暴元素）：法力循环 + 独立闪电施法帧率表（117%/194% FCR）与多段电弧折射。
 *    - `necrotic_artifice`（死灵构装）：地面骸骨尸体池（0..6）+ 吞噬真实金属装备永久铸造跨局持久化【钢铁石魔】。
 *    - `horadric_arcanist`（秘术学者）：0..100 奥术热量控温槽（[60..88] 超频区间施法直减 2 帧，94+ 满载星落倾泻）。
 *    - `zealot_penitent`（苦修狂战）：0 蓝耗狂怒槽（免疫燃蓝）+ 战后【圣物搜刮（Find Item）】无视 NoDrop 双抽 TC。
 *    - `holy_crusader`（圣盾祝锤 · 第5专精）：神圣之盾 75% 极速 2 帧格挡姿态 + 螺旋祝锤环绕场（0..7 柄）+ 撒卡兰姆盾牌抗性×1.5、抗性上限破格至 85%、每 3 击夹带必中【神圣盾击（Smite 35%~50% CB）】。
 *    - `shadow_assassin`（影武陷阱 · 第6专精）：三球武学聚气连段（1->2->3 球双龙爪爆发）× 地面 5 座独立召唤物判定【雷光/亡者守卫哨卫阵】（自动引爆尸体且免疫充能弹反伤）+ 【影散（Fade）】溢出抗性转物免（物免上限破格至 60%，诅咒时长缩短 75%）。
 * 2. 6 × 5 = 30 种有序非对称双专精交汇蜕变基石（严格满足 A + B !== B + A）：
 *    - 每对 `(primary, secondary)` 均拥有唯一命名的形态蜕变基石（Keystone Transmuter）与数值/机制修正器，并内置蒙特卡洛 TTK 平衡巡检接口。
 */

export type SixMasteryId =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin'
  | 'valkyrie_ranger'
  | 'primal_druid';

export type EightMasteryId = SixMasteryId;

export const ALL_EIGHT_MASTERIES: readonly EightMasteryId[] = [
  'storm_sorcery',
  'necrotic_artifice',
  'horadric_arcanist',
  'zealot_penitent',
  'holy_crusader',
  'shadow_assassin',
  'valkyrie_ranger',
  'primal_druid',
];

export const ALL_SIX_MASTERIES: readonly SixMasteryId[] = ALL_EIGHT_MASTERIES;

export const PRIMARY_SKILL_CAP = 30;
export const SECONDARY_SKILL_CAP = 18;

export interface MasteryArchetypeSpec {
  id: SixMasteryId;
  nameZh: string;
  shortZh: string;
  resourceNameZh: string;
  exclusivePrivilegeZh: string;
  fcrBreakpoints: number[];     // 25fps 施法或连段档位阈值表
  baseActionFrames: number;     // 0% 急速时的起始动作帧
  baseSkillPower: number;       // 匹配帧率节拍的单发基础威力基数
  maxElemResistCapPct: number;  // 默认 75%，圣盾祝锤破格 85%
  maxPhysDrCapPct: number;      // 默认 50%，影武陷阱影散破格 60%
  immuneToManaBurn: boolean;
  immuneToChargedBoltReflect: boolean; // 哨卫陷阱召唤物承伤不反伤本体
}

export const SIX_MASTERY_REGISTRY: Record<SixMasteryId, MasteryArchetypeSpec> = {
  storm_sorcery: {
    id: 'storm_sorcery',
    nameZh: '雷暴元素',
    shortZh: '雷暴',
    resourceNameZh: '法力池 + 静电电弧链',
    exclusivePrivilegeZh: '独享原版闪电系独立帧率表 (117%/194% FCR) 与电弧多目标折射',
    fcrBreakpoints: [7, 15, 23, 35, 52, 78, 117, 194],
    baseActionFrames: 19,
    baseSkillPower: 3420,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: false,
  },
  necrotic_artifice: {
    id: 'necrotic_artifice',
    nameZh: '死灵构装',
    shortZh: '死灵',
    resourceNameZh: '战场骸骨尸体池 (0..6)',
    exclusivePrivilegeZh: '吞噬真实金属装备铸造跨局持久化【钢铁石魔】，完整继承原装备光环与压碎属性',
    fcrBreakpoints: [9, 18, 30, 48, 75, 125],
    baseActionFrames: 15,
    baseSkillPower: 2680,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: false,
  },
  horadric_arcanist: {
    id: 'horadric_arcanist',
    nameZh: '秘术学者',
    shortZh: '秘术',
    resourceNameZh: '奥术热量控温槽 (0..100)',
    exclusivePrivilegeZh: '[60..88] 超频温区施法直减 2 帧，FCR 折算冷却延迟，94+ 满载星落全屏倾泻',
    fcrBreakpoints: [9, 20, 37, 63, 105, 200],
    baseActionFrames: 13,
    baseSkillPower: 2320,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: false,
  },
  zealot_penitent: {
    id: 'zealot_penitent',
    nameZh: '苦修狂战',
    shortZh: '苦修',
    resourceNameZh: '0 蓝耗沸腾狂怒槽',
    exclusivePrivilegeZh: '天然免疫法力燃烧 + 战后【圣物搜刮(Find Item)】无视 NoDrop 对尸体二次抽 TC',
    fcrBreakpoints: [9, 18, 27, 42, 65, 109],
    baseActionFrames: 14,
    baseSkillPower: 2540,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: true,
    immuneToChargedBoltReflect: false,
  },
  holy_crusader: {
    id: 'holy_crusader',
    nameZh: '圣盾祝锤',
    shortZh: '圣盾',
    resourceNameZh: '神圣之盾格挡姿态 + 螺旋祝锤场 (0..7)',
    exclusivePrivilegeZh: '75% 概率 2 帧无硬直圣盾格挡激荡螺旋祝锤 + 盾牌抗防×1.5 & 抗性上限 85% + 必中盾击(Smite CB)',
    fcrBreakpoints: [9, 18, 30, 48, 75, 125],
    baseActionFrames: 15,
    baseSkillPower: 2520,
    maxElemResistCapPct: 85,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: false,
  },
  shadow_assassin: {
    id: 'shadow_assassin',
    nameZh: '影武陷阱',
    shortZh: '影武',
    resourceNameZh: '三球武学聚气 (0..3) × 5 座独立哨卫阵',
    exclusivePrivilegeZh: '3球双龙爪爆发自动布设 5 座雷光/亡者尸爆哨卫(召唤物不吃反伤) + 【影散】溢出抗性转物免(上限60% DR)',
    fcrBreakpoints: [8, 16, 27, 42, 65, 102, 174],
    baseActionFrames: 14,
    baseSkillPower: 2440,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 60,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: true,
  },
  valkyrie_ranger: {
    id: 'valkyrie_ranger',
    nameZh: '游侠猎手',
    shortZh: '游侠',
    resourceNameZh: '100% 穿刺折返箭袋 + 女武神先锋',
    exclusivePrivilegeZh: '敏捷 1:1.6 直转远程增强伤害 (ED%) + 穿刺箭二次折返与风之力击退迟滞 + 38% 无硬直闪避三连 + 金甲女武神先锋',
    fcrBreakpoints: [15, 33, 55, 89],
    baseActionFrames: 11,
    baseSkillPower: 2260,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: false,
  },
  primal_druid: {
    id: 'primal_druid',
    nameZh: '荒野德鲁伊',
    shortZh: '德鲁伊',
    resourceNameZh: '橡木智者生命图腾 (+35% HP) + 狂狼灰熊活体兽群',
    exclusivePrivilegeZh: '橡木图腾全队最大生命乘算 +35% + 狂狼×2与巨熊活体兽群(主动拦截分摊36%伤+撕裂断回血+震晕CB) + 极地飓风甲',
    fcrBreakpoints: [20, 46, 68, 99, 163],
    baseActionFrames: 13,
    baseSkillPower: 2380,
    maxElemResistCapPct: 75,
    maxPhysDrCapPct: 50,
    immuneToManaBurn: false,
    immuneToChargedBoltReflect: true,
  },
};

export const EIGHT_MASTERY_REGISTRY = SIX_MASTERY_REGISTRY;

export interface KeystoneTransmuterSpec {
  id: string;
  primary: SixMasteryId;
  secondary: SixMasteryId;
  nameZh: string;
  descriptionZh: string;
  bonusFcrOrIasPct: number;
  bonusLightPiercePct: number;
  bonusCrushingBlowPct: number;
  bonusBlockChancePct: number;
  maxOrbitingHammers: number;
  corpseExplosionMaxHpPct: number;
  dpsSynergyMultiplier: number;
}

export const THIRTY_KEYSTONE_MATRIX: Record<string, KeystoneTransmuterSpec> = {
  // 1. 主【雷暴元素】× 5 副修
  'storm_sorcery+necrotic_artifice': {
    id: 'storm_sorcery+necrotic_artifice',
    primary: 'storm_sorcery',
    secondary: 'necrotic_artifice',
    nameZh: '【骸骨避雷针】',
    descriptionZh: '主雷暴(70%) + 副死灵(30%≤Lv.18)：地面怪物尸体化为导电骨桩，连锁闪电每次出手自动经骨桩二次折射',
    bonusFcrOrIasPct: 10, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.22,
  },
  'storm_sorcery+horadric_arcanist': {
    id: 'storm_sorcery+horadric_arcanist',
    primary: 'storm_sorcery',
    secondary: 'horadric_arcanist',
    nameZh: '【超频雷暴矩阵】',
    descriptionZh: '主雷暴(70%) + 副秘术(30%≤Lv.18)：连锁闪电享受奥术谐振 +18% FCR 与额外 +15% 破免穿透',
    bonusFcrOrIasPct: 18, bonusLightPiercePct: 15, bonusCrushingBlowPct: 0, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.25,
  },
  'storm_sorcery+zealot_penitent': {
    id: 'storm_sorcery+zealot_penitent',
    primary: 'storm_sorcery',
    secondary: 'zealot_penitent',
    nameZh: '【狂雷战吼导流】',
    descriptionZh: '主雷暴(70%) + 副苦修(30%≤Lv.18)：苦修战吼灌注雷云，生命上限提升 18% 且电弧命中附带 15% 压碎打击',
    bonusFcrOrIasPct: 12, bonusLightPiercePct: 10, bonusCrushingBlowPct: 15, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.2,
  },
  'storm_sorcery+holy_crusader': {
    id: 'storm_sorcery+holy_crusader',
    primary: 'storm_sorcery',
    secondary: 'holy_crusader',
    nameZh: '【圣光折跃电弧】',
    descriptionZh: '主雷暴(70%) + 副圣盾(30%≤Lv.18)：获得副修圣光护盾 +35% 格挡率与 +12% 全抗，格挡瞬间瞬发无耗新星',
    bonusFcrOrIasPct: 12, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 35, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.19,
  },
  'storm_sorcery+shadow_assassin': {
    id: 'storm_sorcery+shadow_assassin',
    primary: 'storm_sorcery',
    secondary: 'shadow_assassin',
    nameZh: '【影袭感电诡雷】',
    descriptionZh: '主雷暴(70%) + 副影武(30%≤Lv.18)：副修影散提供 +12% 额外物免，闪电暴击自动在目标脚下埋设感电火花雷',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 14, bonusCrushingBlowPct: 0, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.23,
  },

  // 2. 主【死灵构装】× 5 副修
  'necrotic_artifice+storm_sorcery': {
    id: 'necrotic_artifice+storm_sorcery',
    primary: 'necrotic_artifice',
    secondary: 'storm_sorcery',
    nameZh: '【魂电导流魔像】',
    descriptionZh: '主死灵(70%) + 副雷暴(30%≤Lv.18)：本体法术为持久化钢铁石魔充能，石魔重击附带范围电击新星',
    bonusFcrOrIasPct: 10, bonusLightPiercePct: 12, bonusCrushingBlowPct: 10, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24,
  },
  'necrotic_artifice+horadric_arcanist': {
    id: 'necrotic_artifice+horadric_arcanist',
    primary: 'necrotic_artifice',
    secondary: 'horadric_arcanist',
    nameZh: '【秘银构装核心】',
    descriptionZh: '主死灵(70%) + 副秘术(30%≤Lv.18)：钢铁石魔镀上赫拉迪姆秘银层，攻速提升 35% 且本体享受奥术回蓝',
    bonusFcrOrIasPct: 16, bonusLightPiercePct: 10, bonusCrushingBlowPct: 12, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.21,
  },
  'necrotic_artifice+zealot_penitent': {
    id: 'necrotic_artifice+zealot_penitent',
    primary: 'necrotic_artifice',
    secondary: 'zealot_penitent',
    nameZh: '【荆棘血誓构装】',
    descriptionZh: '主死灵(70%) + 副苦修(30%≤Lv.18)：钢铁石魔继承狂热攻速与荆棘反伤，前排压碎性打击 +20% CB',
    bonusFcrOrIasPct: 12, bonusLightPiercePct: 0, bonusCrushingBlowPct: 20, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.22,
  },
  'necrotic_artifice+holy_crusader': {
    id: 'necrotic_artifice+holy_crusader',
    primary: 'necrotic_artifice',
    secondary: 'holy_crusader',
    nameZh: '【圣光祝福铁魔】',
    descriptionZh: '主死灵(70%) + 副圣盾(30%≤Lv.18)：钢铁石魔披挂撒卡兰姆圣纹，全队共享圣光祈祷护盾与 +18% 全抗',
    bonusFcrOrIasPct: 10, bonusLightPiercePct: 8, bonusCrushingBlowPct: 15, bonusBlockChancePct: 30, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.2,
  },
  'necrotic_artifice+shadow_assassin': {
    id: 'necrotic_artifice+shadow_assassin',
    primary: 'necrotic_artifice',
    secondary: 'shadow_assassin',
    nameZh: '【淬毒刃甲尸爆】',
    descriptionZh: '主死灵(70%) + 副影武(30%≤Lv.18)：钢铁石魔攻击必定挂撕裂伤口断魔神回血，且尸爆附带暗影穿透',
    bonusFcrOrIasPct: 14, bonusLightPiercePct: 10, bonusCrushingBlowPct: 15, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 20, dpsSynergyMultiplier: 1.25,
  },

  // 3. 主【秘术学者】× 5 副修
  'horadric_arcanist+storm_sorcery': {
    id: 'horadric_arcanist+storm_sorcery',
    primary: 'horadric_arcanist',
    secondary: 'storm_sorcery',
    nameZh: '【星落电弧坍缩】',
    descriptionZh: '主秘术(70%) + 副雷暴(30%≤Lv.18)：热量达满载倾泻时触发全屏奥术星落电爆并瞬回 25% 法力',
    bonusFcrOrIasPct: 18, bonusLightPiercePct: 14, bonusCrushingBlowPct: 0, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.26,
  },
  'horadric_arcanist+necrotic_artifice': {
    id: 'horadric_arcanist+necrotic_artifice',
    primary: 'horadric_arcanist',
    secondary: 'necrotic_artifice',
    nameZh: '【魂火虹吸反应堆】',
    descriptionZh: '主秘术(70%) + 副死灵(30%≤Lv.18)：自动汲取地面骸骨维持 [60..88] 黄金超频温区，并生成骸骨护甲吸收重击',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 10, bonusCrushingBlowPct: 0, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 14, dpsSynergyMultiplier: 1.22,
  },
  'horadric_arcanist+zealot_penitent': {
    id: 'horadric_arcanist+zealot_penitent',
    primary: 'horadric_arcanist',
    secondary: 'zealot_penitent',
    nameZh: '【沸血熔炉超载】',
    descriptionZh: '主秘术(70%) + 副苦修(30%≤Lv.18)：超频期间法力消耗降低 40%，星落倾泻附带物理粉碎震波',
    bonusFcrOrIasPct: 16, bonusLightPiercePct: 8, bonusCrushingBlowPct: 15, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.23,
  },
  'horadric_arcanist+holy_crusader': {
    id: 'horadric_arcanist+holy_crusader',
    primary: 'horadric_arcanist',
    secondary: 'holy_crusader',
    nameZh: '【圣焰恒温棱镜】',
    descriptionZh: '主秘术(70%) + 副圣盾(30%≤Lv.18)：圣盾格挡稳定奥术炉温不坠出超频区，全抗额外 +15%',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 35, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.21,
  },
  'horadric_arcanist+shadow_assassin': {
    id: 'horadric_arcanist+shadow_assassin',
    primary: 'horadric_arcanist',
    secondary: 'shadow_assassin',
    nameZh: '【暗影奥术诡雷】',
    descriptionZh: '主秘术(70%) + 副影武(30%≤Lv.18)：每次热量跨过 60 阈值自动投掷暗影震爆陷阱并获得影散减伤',
    bonusFcrOrIasPct: 20, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24,
  },

  // 4. 主【苦修狂战】× 5 副修
  'zealot_penitent+storm_sorcery': {
    id: 'zealot_penitent+storm_sorcery',
    primary: 'zealot_penitent',
    secondary: 'storm_sorcery',
    nameZh: '【雷霆狂战劈斩】',
    descriptionZh: '主苦修(70%) + 副雷暴(30%≤Lv.18)：0蓝狂怒攻击附带充能闪电链，战后挖尸(Find Item)额外提升符文爆率',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 12, bonusCrushingBlowPct: 15, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.22,
  },
  'zealot_penitent+necrotic_artifice': {
    id: 'zealot_penitent+necrotic_artifice',
    primary: 'zealot_penitent',
    secondary: 'necrotic_artifice',
    nameZh: '【血肉圣餐挖尸】',
    descriptionZh: '主苦修(70%) + 副死灵(30%≤Lv.18)：战后挖尸(Find Item)无视 NoDrop 双抽同时引爆尸爆恢复 12% 生命',
    bonusFcrOrIasPct: 12, bonusLightPiercePct: 0, bonusCrushingBlowPct: 18, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 16, dpsSynergyMultiplier: 1.23,
  },
  'zealot_penitent+horadric_arcanist': {
    id: 'zealot_penitent+horadric_arcanist',
    primary: 'zealot_penitent',
    secondary: 'horadric_arcanist',
    nameZh: '【符文铭刻狂怒】',
    descriptionZh: '主苦修(70%) + 副秘术(30%≤Lv.18)：将赫拉迪姆符文铭刻于战刃，穿透护甲 +15% 且挖尸额外产出奥术粉尘',
    bonusFcrOrIasPct: 16, bonusLightPiercePct: 15, bonusCrushingBlowPct: 12, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.21,
  },
  'zealot_penitent+holy_crusader': {
    id: 'zealot_penitent+holy_crusader',
    primary: 'zealot_penitent',
    secondary: 'holy_crusader',
    nameZh: '【祝福狂战圣印】',
    descriptionZh: '主苦修(70%) + 副圣盾(30%≤Lv.18)：狂怒连斩融合圣光格挡 (+40%格挡率)，对恶魔首领伤害提升 28% 并保留挖尸双抽',
    bonusFcrOrIasPct: 14, bonusLightPiercePct: 10, bonusCrushingBlowPct: 22, bonusBlockChancePct: 40, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.25,
  },
  'zealot_penitent+shadow_assassin': {
    id: 'zealot_penitent+shadow_assassin',
    primary: 'zealot_penitent',
    secondary: 'shadow_assassin',
    nameZh: '【暗影解剖搜刮】',
    descriptionZh: '主苦修(70%) + 副影武(30%≤Lv.18)：狂怒攻击必定触发致命撕裂伤口，挖尸(Find Item)高号符文权重额外 +20%',
    bonusFcrOrIasPct: 18, bonusLightPiercePct: 8, bonusCrushingBlowPct: 20, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24,
  },

  // 5. 主【圣盾祝锤（第5专精）】× 5 副修
  'holy_crusader+storm_sorcery': {
    id: 'holy_crusader+storm_sorcery',
    primary: 'holy_crusader',
    secondary: 'storm_sorcery',
    nameZh: '【天罚神圣冲击(双梦圣骑)】',
    descriptionZh: '主圣盾(70%·85%抗上限+2帧格挡) + 副雷暴(30%≤Lv.18)：螺旋祝锤与必中盾击缠绕天堂之拳电弧，削减敌电抗 -18%',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 18, bonusCrushingBlowPct: 35, bonusBlockChancePct: 75, maxOrbitingHammers: 5, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.27,
  },
  'holy_crusader+necrotic_artifice': {
    id: 'holy_crusader+necrotic_artifice',
    primary: 'holy_crusader',
    secondary: 'necrotic_artifice',
    nameZh: '【白骨圣物匣壁垒】',
    descriptionZh: '主圣盾(70%·85%抗上限) + 副死灵(30%≤Lv.18)：每次 2 帧圣盾格挡自动净化地面 1 具骸骨，为全队与米山恢复 10% 生命',
    bonusFcrOrIasPct: 12, bonusLightPiercePct: 10, bonusCrushingBlowPct: 35, bonusBlockChancePct: 75, maxOrbitingHammers: 5, corpseExplosionMaxHpPct: 12, dpsSynergyMultiplier: 1.22,
  },
  'holy_crusader+horadric_arcanist': {
    id: 'holy_crusader+horadric_arcanist',
    primary: 'holy_crusader',
    secondary: 'horadric_arcanist',
    nameZh: '【星轨祝锤永动场】',
    descriptionZh: '主圣盾(70%·125%FCR极速9帧) + 副秘术(30%≤Lv.18)：螺旋祝锤同屏环绕上限从 5 柄扩增至 7 柄，公转打击频率 +30%',
    bonusFcrOrIasPct: 20, bonusLightPiercePct: 12, bonusCrushingBlowPct: 35, bonusBlockChancePct: 75, maxOrbitingHammers: 7, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.29,
  },
  'holy_crusader+zealot_penitent': {
    id: 'holy_crusader+zealot_penitent',
    primary: 'holy_crusader',
    secondary: 'zealot_penitent',
    nameZh: '【狂热盾击审判(红门克星)】',
    descriptionZh: '主圣盾(70%·必中盾击+85%抗) + 副苦修(30%≤Lv.18)：狂热注入神圣盾击，压碎性打击跃升至 50% CB，专克 Lv.110 红门三魔神',
    bonusFcrOrIasPct: 18, bonusLightPiercePct: 10, bonusCrushingBlowPct: 50, bonusBlockChancePct: 75, maxOrbitingHammers: 5, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.28,
  },
  'holy_crusader+shadow_assassin': {
    id: 'holy_crusader+shadow_assassin',
    primary: 'holy_crusader',
    secondary: 'shadow_assassin',
    nameZh: '【影散圣铠裁决】',
    descriptionZh: '主圣盾(70%·盾抗×1.5+85%抗上限) + 副影武(30%≤Lv.18)：融合影散减伤与 2 帧圣盾反击，格挡必挂撕裂伤口且诅咒时长减半',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 10, bonusCrushingBlowPct: 40, bonusBlockChancePct: 75, maxOrbitingHammers: 5, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24,
  },

  // 6. 主【影武陷阱（第6专精）】× 5 副修
  'shadow_assassin+storm_sorcery': {
    id: 'shadow_assassin+storm_sorcery',
    primary: 'shadow_assassin',
    secondary: 'storm_sorcery',
    nameZh: '【雷光极电哨卫阵】',
    descriptionZh: '主影武(70%·5哨卫零反伤+影散60%物免) + 副雷暴(30%≤Lv.18)：5 座雷光守卫共享闪电穿透 -20% 敌抗，3 球龙爪终结技爆发新星',
    bonusFcrOrIasPct: 18, bonusLightPiercePct: 20, bonusCrushingBlowPct: 15, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 22, dpsSynergyMultiplier: 1.28,
  },
  'shadow_assassin+necrotic_artifice': {
    id: 'shadow_assassin+necrotic_artifice',
    primary: 'shadow_assassin',
    secondary: 'necrotic_artifice',
    nameZh: '【亡者守卫连环尸爆】',
    descriptionZh: '主影武(70%·5座亡者守卫) + 副死灵(30%≤Lv.18)：亡者守卫引爆尸体伤害跃升至怪物最大生命 32%，每爆 1 尸返还 1 颗武学聚气球',
    bonusFcrOrIasPct: 15, bonusLightPiercePct: 12, bonusCrushingBlowPct: 15, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 32, dpsSynergyMultiplier: 1.3,
  },
  'shadow_assassin+horadric_arcanist': {
    id: 'shadow_assassin+horadric_arcanist',
    primary: 'shadow_assassin',
    secondary: 'horadric_arcanist',
    nameZh: '【相位超频幻影阵】',
    descriptionZh: '主影武(70%·影散60%物免) + 副秘术(30%≤Lv.18)：每次释放 3 球武学终结技使全场 5 座哨卫超频提速 25%，附加奥术穿透',
    bonusFcrOrIasPct: 22, bonusLightPiercePct: 15, bonusCrushingBlowPct: 12, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 22, dpsSynergyMultiplier: 1.26,
  },
  'shadow_assassin+zealot_penitent': {
    id: 'shadow_assassin+zealot_penitent',
    primary: 'shadow_assassin',
    secondary: 'zealot_penitent',
    nameZh: '【狂怒双龙乱舞(KickSin)】',
    descriptionZh: '主影武(70%·三球聚气+60%物免) + 副苦修(30%≤Lv.18)：3 球双龙爪进化为 5 段极速连踢，每段独立检定 35% 压碎性打击 CB',
    bonusFcrOrIasPct: 20, bonusLightPiercePct: 10, bonusCrushingBlowPct: 35, bonusBlockChancePct: 0, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 22, dpsSynergyMultiplier: 1.27,
  },
  'shadow_assassin+holy_crusader': {
    id: 'shadow_assassin+holy_crusader',
    primary: 'shadow_assassin',
    secondary: 'holy_crusader',
    nameZh: '【圣光双爪裁决哨卫】',
    descriptionZh: '主影武(70%·5哨卫+影散60%物免) + 副圣盾(30%≤Lv.18)：十字双爪武器格挡率达 55%，哨卫射线附带神圣审判穿刺',
    bonusFcrOrIasPct: 16, bonusLightPiercePct: 14, bonusCrushingBlowPct: 20, bonusBlockChancePct: 55, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 22, dpsSynergyMultiplier: 1.25,
  },
  'storm_sorcery+valkyrie_ranger': { id: 'storm_sorcery+valkyrie_ranger', primary: 'storm_sorcery', secondary: 'valkyrie_ranger', nameZh: '【穿刺雷鹰导引弧】', descriptionZh: '主雷暴(70%) + 副游侠(30%≤Lv.18)：闪电束获得 100% 穿刺与 18% 无硬直闪避，暴击追加导引电箭', bonusFcrOrIasPct: 15, bonusLightPiercePct: 14, bonusCrushingBlowPct: 0, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24 },
  'storm_sorcery+primal_druid': { id: 'storm_sorcery+primal_druid', primary: 'storm_sorcery', secondary: 'primal_druid', nameZh: '【极地雷暴橡木核】', descriptionZh: '主雷暴(70%) + 副德鲁伊(30%≤Lv.18)：橡木智者赋予全队 +15% 最大生命，极地飓风甲迟缓近身恶魔', bonusFcrOrIasPct: 12, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.21 },
  'necrotic_artifice+valkyrie_ranger': { id: 'necrotic_artifice+valkyrie_ranger', primary: 'necrotic_artifice', secondary: 'valkyrie_ranger', nameZh: '【骨矛穿刺猎杀阵】', descriptionZh: '主死灵(70%) + 副游侠(30%≤Lv.18)：白骨之矛享游侠穿刺折返，女武神与钢铁石魔双前排并肩作战', bonusFcrOrIasPct: 14, bonusLightPiercePct: 10, bonusCrushingBlowPct: 12, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24 },
  'necrotic_artifice+primal_druid': { id: 'necrotic_artifice+primal_druid', primary: 'necrotic_artifice', secondary: 'primal_druid', nameZh: '【冥界万兽死灵王】', descriptionZh: '主死灵(70%·钢铁石魔) + 副德鲁伊(30%≤Lv.18)：钢铁石魔协同荒野灵狼与橡木图腾(+15%全队生命)，构筑五路死灵动物园大军', bonusFcrOrIasPct: 12, bonusLightPiercePct: 10, bonusCrushingBlowPct: 18, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 18, dpsSynergyMultiplier: 1.26 },
  'horadric_arcanist+valkyrie_ranger': { id: 'horadric_arcanist+valkyrie_ranger', primary: 'horadric_arcanist', secondary: 'valkyrie_ranger', nameZh: '【星轨穿云棱镜弓】', descriptionZh: '主秘术(70%) + 副游侠(30%≤Lv.18)：超频奥术弹获得游侠穿刺与 18% 无硬直侧闪，免疫远程打断', bonusFcrOrIasPct: 16, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.23 },
  'horadric_arcanist+primal_druid': { id: 'horadric_arcanist+primal_druid', primary: 'horadric_arcanist', secondary: 'primal_druid', nameZh: '【星辰古树恒温界】', descriptionZh: '主秘术(70%) + 副德鲁伊(30%≤Lv.18)：橡木图腾 +15% 生命上限，超频时飓风甲卷起奥术龙卷风', bonusFcrOrIasPct: 14, bonusLightPiercePct: 12, bonusCrushingBlowPct: 0, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.22 },
  'zealot_penitent+valkyrie_ranger': { id: 'zealot_penitent+valkyrie_ranger', primary: 'zealot_penitent', secondary: 'valkyrie_ranger', nameZh: '【飞斧穿心掠夺者】', descriptionZh: '主苦修(70%·0蓝挖尸) + 副游侠(30%≤Lv.18)：狂乱挥砍附带双倍致命暴击与闪避残影，挖尸高变率提升', bonusFcrOrIasPct: 18, bonusLightPiercePct: 0, bonusCrushingBlowPct: 18, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.25 },
  'zealot_penitent+primal_druid': { id: 'zealot_penitent+primal_druid', primary: 'zealot_penitent', secondary: 'primal_druid', nameZh: '【太古狂熊不灭血牛】', descriptionZh: '主苦修(70%·0蓝) + 副德鲁伊(30%≤Lv.18)：战斗体制 BO 与橡木智者(+15%生命)双重乘算叠血，站撸红门', bonusFcrOrIasPct: 14, bonusLightPiercePct: 0, bonusCrushingBlowPct: 22, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.24 },
  'holy_crusader+valkyrie_ranger': { id: 'holy_crusader+valkyrie_ranger', primary: 'holy_crusader', secondary: 'valkyrie_ranger', nameZh: '【神圣穿刺十字弩骑】', descriptionZh: '主圣盾(70%·85%抗) + 副游侠(30%≤Lv.18)：75% 圣盾格挡叠 18% 游侠侧闪，螺旋祝锤享鹰眼致命暴击', bonusFcrOrIasPct: 16, bonusLightPiercePct: 10, bonusCrushingBlowPct: 15, bonusBlockChancePct: 75, maxOrbitingHammers: 5, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.23 },
  'holy_crusader+primal_druid': { id: 'holy_crusader+primal_druid', primary: 'holy_crusader', secondary: 'primal_druid', nameZh: '【撒卡兰姆古树圣卫】', descriptionZh: '主圣盾(70%·85%抗+75%格挡) + 副德鲁伊(30%≤Lv.18)：橡木智者 +15% 生命上限叠加圣盾铁壁，HC 终极不死身', bonusFcrOrIasPct: 12, bonusLightPiercePct: 10, bonusCrushingBlowPct: 20, bonusBlockChancePct: 75, maxOrbitingHammers: 5, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.22 },
  'shadow_assassin+valkyrie_ranger': { id: 'shadow_assassin+valkyrie_ranger', primary: 'shadow_assassin', secondary: 'valkyrie_ranger', nameZh: '【暗影飞镖穿刺哨卫】', descriptionZh: '主影武(70%·5哨卫) + 副游侠(30%≤Lv.18)：5 座哨卫射线获得穿刺暴击加成，影散 60% 物免叠游侠闪避', bonusFcrOrIasPct: 18, bonusLightPiercePct: 14, bonusCrushingBlowPct: 15, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 22, dpsSynergyMultiplier: 1.26 },
  'shadow_assassin+primal_druid': { id: 'shadow_assassin+primal_druid', primary: 'shadow_assassin', secondary: 'primal_druid', nameZh: '【腐林狼影尸爆宗师】', descriptionZh: '主影武(70%·5亡者哨卫) + 副德鲁伊(30%≤Lv.18)：灵狼扑咬造尸并挂撕裂伤口，瞬间引爆亡者连环尸爆', bonusFcrOrIasPct: 15, bonusLightPiercePct: 12, bonusCrushingBlowPct: 18, bonusBlockChancePct: 18, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 28, dpsSynergyMultiplier: 1.27 },
  // 7. 主【游侠猎手】× 7 副修
  'valkyrie_ranger+storm_sorcery': { id: 'valkyrie_ranger+storm_sorcery', primary: 'valkyrie_ranger', secondary: 'storm_sorcery', nameZh: '【天罚雷霆穿刺弓(电马)】', descriptionZh: '主游侠(70%·100%穿刺+女武神) + 副雷暴(30%≤Lv.18)：穿刺箭贯穿路径炸开连锁闪电弧，享 -18% 敌电抗穿透', bonusFcrOrIasPct: 20, bonusLightPiercePct: 18, bonusCrushingBlowPct: 10, bonusBlockChancePct: 38, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.27 },
  'valkyrie_ranger+necrotic_artifice': { id: 'valkyrie_ranger+necrotic_artifice', primary: 'valkyrie_ranger', secondary: 'necrotic_artifice', nameZh: '【蚀骨死神穿心箭】', descriptionZh: '主游侠(70%·穿刺击退) + 副死灵(30%≤Lv.18)：穿刺排箭自带衰老破甲诅咒，击杀骸骨化为骨墙阻截突进', bonusFcrOrIasPct: 18, bonusLightPiercePct: 12, bonusCrushingBlowPct: 15, bonusBlockChancePct: 38, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.25 },
  'valkyrie_ranger+horadric_arcanist': { id: 'valkyrie_ranger+horadric_arcanist', primary: 'valkyrie_ranger', secondary: 'horadric_arcanist', nameZh: '【相位超频机关神弓】', descriptionZh: '主游侠(70%·极速7帧排箭) + 副秘术(30%≤Lv.18)：+22% 攻速折算与无限回蓝箭袋，多重箭洗地全屏', bonusFcrOrIasPct: 22, bonusLightPiercePct: 12, bonusCrushingBlowPct: 10, bonusBlockChancePct: 38, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.26 },
  'valkyrie_ranger+zealot_penitent': { id: 'valkyrie_ranger+zealot_penitent', primary: 'valkyrie_ranger', secondary: 'zealot_penitent', nameZh: '【风之力狂热重炮弓】', descriptionZh: '主游侠(70%·风之力击退) + 副苦修(30%≤Lv.18)：物理穿刺箭享双倍暴击与 +20% 压碎 CB，首领寸步难行', bonusFcrOrIasPct: 20, bonusLightPiercePct: 0, bonusCrushingBlowPct: 20, bonusBlockChancePct: 38, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.28 },
  'valkyrie_ranger+holy_crusader': { id: 'valkyrie_ranger+holy_crusader', primary: 'valkyrie_ranger', secondary: 'holy_crusader', nameZh: '【女武神圣光裁决弓】', descriptionZh: '主游侠(70%·女武神先锋) + 副圣盾(30%≤Lv.18)：女武神披挂撒卡兰姆圣光获得 +15% 全队抗性与神圣破防', bonusFcrOrIasPct: 16, bonusLightPiercePct: 14, bonusCrushingBlowPct: 12, bonusBlockChancePct: 45, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.23 },
  'valkyrie_ranger+shadow_assassin': { id: 'valkyrie_ranger+shadow_assassin', primary: 'valkyrie_ranger', secondary: 'shadow_assassin', nameZh: '【淬毒暗影穿云猎手】', descriptionZh: '主游侠(70%·38%闪避三连) + 副影武(30%≤Lv.18)：享影散 +12% 物免，导引穿心箭必挂撕裂伤口断魔神自愈', bonusFcrOrIasPct: 20, bonusLightPiercePct: 10, bonusCrushingBlowPct: 15, bonusBlockChancePct: 38, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.26 },
  'valkyrie_ranger+primal_druid': { id: 'valkyrie_ranger+primal_druid', primary: 'valkyrie_ranger', secondary: 'primal_druid', nameZh: '【丛林兽王神射(动物园弓马)】', descriptionZh: '主游侠(70%·100%穿刺机关枪) + 副德鲁伊(30%≤Lv.18)：前排女武神+灵狼兽群+米山三重肉盾护驾，橡木+15%生命', bonusFcrOrIasPct: 18, bonusLightPiercePct: 10, bonusCrushingBlowPct: 15, bonusBlockChancePct: 48, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.25 },
  // 8. 主【荒野德鲁伊】× 7 副修
  'primal_druid+storm_sorcery': { id: 'primal_druid+storm_sorcery', primary: 'primal_druid', secondary: 'storm_sorcery', nameZh: '【九天雷暴飓风德】', descriptionZh: '主德鲁伊(70%·橡木+35%血+兽群) + 副雷暴(30%≤Lv.18)：极地龙卷风裹挟连锁雷暴，享 -18% 敌抗穿透', bonusFcrOrIasPct: 16, bonusLightPiercePct: 18, bonusCrushingBlowPct: 15, bonusBlockChancePct: 36, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.26 },
  'primal_druid+necrotic_artifice': { id: 'primal_druid+necrotic_artifice', primary: 'primal_druid', secondary: 'necrotic_artifice', nameZh: '【荒野万兽死灵统帅】', descriptionZh: '主德鲁伊(70%·狂狼灰熊+橡木+35%血) + 副死灵(30%≤Lv.18)：狂狼产尸引爆自然毒爆，兽群全员享骸骨护甲', bonusFcrOrIasPct: 14, bonusLightPiercePct: 12, bonusCrushingBlowPct: 20, bonusBlockChancePct: 36, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 20, dpsSynergyMultiplier: 1.27 },
  'primal_druid+horadric_arcanist': { id: 'primal_druid+horadric_arcanist', primary: 'primal_druid', secondary: 'horadric_arcanist', nameZh: '【星界古树龙卷风】', descriptionZh: '主德鲁伊(70%·极地风火+兽群) + 副秘术(30%≤Lv.18)：+22% FCR 直达极速 8 帧龙卷风档位，狼熊享秘银附魔', bonusFcrOrIasPct: 22, bonusLightPiercePct: 14, bonusCrushingBlowPct: 15, bonusBlockChancePct: 36, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.26 },
  'primal_druid+zealot_penitent': { id: 'primal_druid+zealot_penitent', primary: 'primal_druid', secondary: 'zealot_penitent', nameZh: '【狂吼灰熊兽神团】', descriptionZh: '主德鲁伊(70%·橡木+35%血+灰熊) + 副苦修(30%≤Lv.18)：狂狼与巨熊继承狂热攻速与 +25% 压碎 CB，重拍秒首领', bonusFcrOrIasPct: 18, bonusLightPiercePct: 0, bonusCrushingBlowPct: 25, bonusBlockChancePct: 36, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.27 },
  'primal_druid+holy_crusader': { id: 'primal_druid+holy_crusader', primary: 'primal_druid', secondary: 'holy_crusader', nameZh: '【圣树庇护万兽骑】', descriptionZh: '主德鲁伊(70%·橡木+35%血+兽群分摊) + 副圣盾(30%≤Lv.18)：全队与狼熊兽群共享 +15% 全抗与圣盾格挡', bonusFcrOrIasPct: 14, bonusLightPiercePct: 10, bonusCrushingBlowPct: 20, bonusBlockChancePct: 50, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.23 },
  'primal_druid+shadow_assassin': { id: 'primal_druid+shadow_assassin', primary: 'primal_druid', secondary: 'shadow_assassin', nameZh: '【暗影毒狼撕裂群】', descriptionZh: '主德鲁伊(70%·兽群分摊36%伤) + 副影武(30%≤Lv.18)：享影散 +12% 物免，狂狼扑咬 100% 挂撕裂断回血', bonusFcrOrIasPct: 16, bonusLightPiercePct: 12, bonusCrushingBlowPct: 20, bonusBlockChancePct: 36, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.25 },
  'primal_druid+valkyrie_ranger': { id: 'primal_druid+valkyrie_ranger', primary: 'primal_druid', secondary: 'valkyrie_ranger', nameZh: '【森林猎神兽群齐射】', descriptionZh: '主德鲁伊(70%·橡木+35%血+狼熊前排) + 副游侠(30%≤Lv.18)：女武神与灰熊双巨兽镇守前线，狼獾之心强化全队暴击穿刺', bonusFcrOrIasPct: 18, bonusLightPiercePct: 10, bonusCrushingBlowPct: 20, bonusBlockChancePct: 45, maxOrbitingHammers: 0, corpseExplosionMaxHpPct: 0, dpsSynergyMultiplier: 1.26 },
};

export const FIFTY_SIX_KEYSTONE_MATRIX = THIRTY_KEYSTONE_MATRIX;

export function resolveAsymmetricKeystone(
  primary: SixMasteryId,
  secondary: SixMasteryId
): KeystoneTransmuterSpec {
  if (primary === secondary) {
    throw new Error(`主专精与副专精不可相同: ${primary}`);
  }
  const key = `${primary}+${secondary}`;
  const found = THIRTY_KEYSTONE_MATRIX[key];
  if (!found) {
    throw new Error(`未注册的双专精基石组合: ${key}`);
  }
  return found;
}

export function calcMasteryActionFrames(mastery: SixMasteryId, fcrOrIasPct: number): number {
  const spec = SIX_MASTERY_REGISTRY[mastery];
  const safeVal = Math.max(0, fcrOrIasPct);
  let tiersPassed = 0;
  for (const bp of spec.fcrBreakpoints) {
    if (safeVal >= bp) tiersPassed += 1;
  }
  return Math.max(7, spec.baseActionFrames - tiersPassed);
}

export interface HolyCrusaderInput {
  isPrimaryHolyCrusader: boolean;
  shieldAllResPct: number;
  shieldDefense: number;
  uncappedElemResPct: number;
  enemyConvictionStripPct: number;
}

export interface HolyCrusaderOutput {
  effectiveShieldAllRes: number;
  effectiveShieldDefense: number;
  maxResistCapPct: number;
  finalClampedResistPct: number;
  blockChancePct: number;
  blockRecoveryFrames: number;
}

export function evaluateHolyCrusaderPrivileges(params: HolyCrusaderInput): HolyCrusaderOutput {
  const mult = params.isPrimaryHolyCrusader ? 1.5 : 1.0;
  const effectiveShieldAllRes = Math.round(params.shieldAllResPct * mult);
  const effectiveShieldDefense = Math.round(params.shieldDefense * mult);
  const bonusRes = effectiveShieldAllRes - params.shieldAllResPct;
  const maxResistCapPct = params.isPrimaryHolyCrusader ? 85 : 75;
  const netUncapped = params.uncappedElemResPct + bonusRes - params.enemyConvictionStripPct;
  const finalClampedResistPct = Math.max(-100, Math.min(maxResistCapPct, netUncapped));

  return {
    effectiveShieldAllRes,
    effectiveShieldDefense,
    maxResistCapPct,
    finalClampedResistPct,
    blockChancePct: params.isPrimaryHolyCrusader ? 75 : 0,
    blockRecoveryFrames: params.isPrimaryHolyCrusader ? 2 : 7,
  };
}

export interface ShadowAssassinInput {
  isPrimaryShadowAssassin: boolean;
  baseGearPhysDrPct: number;
  uncappedElemResPct: number;
  currentCharges: number;
  currentSentries: number;
}

export interface ShadowAssassinOutput {
  fadeBonusDrPct: number;
  finalClampedPhysDrPct: number;
  curseDurationMultiplier: number;
  nextCharges: number;
  nextSentries: number;
  triggeredFinisher: boolean;
}

export function evaluateShadowAssassinFadeAndCombo(
  params: ShadowAssassinInput
): ShadowAssassinOutput {
  if (!params.isPrimaryShadowAssassin) {
    return {
      fadeBonusDrPct: 0,
      finalClampedPhysDrPct: Math.max(0, Math.min(50, params.baseGearPhysDrPct)),
      curseDurationMultiplier: 1.0,
      nextCharges: 0,
      nextSentries: 0,
      triggeredFinisher: false,
    };
  }

  const fadeBonusDrPct = Math.max(0, Math.min(25, Math.floor(Math.max(0, params.uncappedElemResPct) / 6)));
  const finalClampedPhysDrPct = Math.max(0, Math.min(60, params.baseGearPhysDrPct + fadeBonusDrPct));

  if (params.currentCharges >= 3) {
    return {
      fadeBonusDrPct,
      finalClampedPhysDrPct,
      curseDurationMultiplier: 0.25,
      nextCharges: 0,
      nextSentries: Math.min(5, params.currentSentries + 1),
      triggeredFinisher: true,
    };
  }

  return {
    fadeBonusDrPct,
    finalClampedPhysDrPct,
    curseDurationMultiplier: 0.25,
    nextCharges: params.currentCharges + 1,
    nextSentries: params.currentSentries,
    triggeredFinisher: false,
  };
}

export interface MasteryBalanceAuditRow {
  comboId: string;
  keystoneName: string;
  estimatedDps: number;
  standardWaveTtkSec: number;
}

export function auditAllThirtyCombinationsBalance(): MasteryBalanceAuditRow[] {
  const results: MasteryBalanceAuditRow[] = [];

  for (const pri of ALL_SIX_MASTERIES) {
    for (const sec of ALL_SIX_MASTERIES) {
      if (pri === sec) continue;
      const ks = resolveAsymmetricKeystone(pri, sec);
      const frames = calcMasteryActionFrames(pri, 105 + ks.bonusFcrOrIasPct);
      const castsPerSec = 25 / frames;
      const pierceMult = 1 + ks.bonusLightPiercePct * 0.008;
      const cbMult = 1 + ks.bonusCrushingBlowPct * 0.004;
      const basePow = SIX_MASTERY_REGISTRY[pri].baseSkillPower;
      const dps = Math.round(basePow * castsPerSec * ks.dpsSynergyMultiplier * pierceMult * cbMult);
      const ttk = Number((45000 / dps).toFixed(2));
      results.push({
        comboId: ks.id,
        keystoneName: ks.nameZh,
        estimatedDps: dps,
        standardWaveTtkSec: ttk,
      });
    }
  }
  return results;
}

// v58: Route-specific weapon silhouette & Dual-AoE VFX asset resolver
export function resolveRouteHeroSpriteKey(
  mastery: string,
  doctrine: 'A' | 'B' = 'A',
  skillKind: string = 'chain_light'
): string {
  if (mastery === 'primal_druid' && doctrine === 'B') {
    return skillKind === 'light_bolt' || skillKind === 'static_field' ? 'druid_werebear' : 'druid_werewolf';
  }
  if (mastery === 'valkyrie_ranger' && doctrine === 'B') return 'valkyrie_javazon';
  if (mastery === 'zealot_penitent' && doctrine === 'B') return 'zealot_berserker_2h';
  if (mastery === 'holy_crusader' && doctrine === 'B') return 'crusader_zeal_sword';
  return mastery || 'storm_sorcery';
}
