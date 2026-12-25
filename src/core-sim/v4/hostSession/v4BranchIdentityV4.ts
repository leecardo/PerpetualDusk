/**
 * PerpetualDusk V4.1 / V4.6 · Pure Zero-DOM 21-Mastery Branch (L/R) Visual, Skill-Morph & Combat-Feel Registry
 */

import { V4_POINT_BUDGET } from '../contracts/index.js';
import { TRI_MASTERY_BRANCH_PROFILES_V46 } from './triMasteryBranchesV46.js';

export interface BranchCombatFeelV4 {
  readonly frameDelta: number;
  readonly damageMult: number;
  readonly extraTargets: number;
  readonly drBonusPct: number;
  readonly leechBonusPct: number;
  readonly formLabelZh: string;
}

export interface BranchVisualAndCombatProfileV4 {
  readonly branch: 'L' | 'R';
  readonly icon: string;
  readonly titleZh: string;
  readonly rhythmTagZh: string;
  readonly tacticalDiffZh: string;
  readonly skillNames: Readonly<{ T: string; P: string; Q: string; U: string }>;
  readonly combatFeel: BranchCombatFeelV4;
}

export type DualBranchPairV4 = Readonly<{
  L: BranchVisualAndCombatProfileV4;
  R: BranchVisualAndCombatProfileV4;
}>;

const HOST_KEY_TO_NUM: Readonly<Record<string, string>> = {
  storm_sorcery: '1',
  necrotic_artifice: '2',
  horadric_arcanist: '3',
  zealot_penitent: '4',
  holy_crusader: '5',
  shadow_assassin: '6',
  valkyrie_ranger: '7',
  primal_druid: '8',
};

const CLASSES_WITH_ROUTE_C_V46 = new Set(['2', '4', '5', '6', '8']);

export const MASTERY_BRANCH_PROFILES_V4: Readonly<Record<string, DualBranchPairV4>> = Object.freeze({
  '1A': {
    L: {
      branch: 'L', icon: '⚡', titleZh: '高频跃迁流', rhythmTagZh: '施法提速 -2帧 · 连锁弹射+1敌',
      tacticalDiffZh: '电弧高速跃迁清群，高频触发雷云感电与法力回流',
      skillNames: { T: '导雷瞬步', P: '疾电连弹', Q: '跃迁闪电链', U: '脉冲雷云盾' },
      combatFeel: { frameDelta: -2, damageMult: 0.94, extraTargets: 1, drBonusPct: 0, leechBonusPct: 2, formLabelZh: '高频跃迁雷法师' },
    },
    R: {
      branch: 'R', icon: '🌩', titleZh: '聚能贯雷流', rhythmTagZh: '单发伤害 ×1.26 · 强力破抗雷枪',
      tacticalDiffZh: '收敛弹射次数，将雷霆凝聚为高倍率贯雷折射重击首领',
      skillNames: { T: '聚雷折光', P: '高压雷球', Q: '贯雷折射枪', U: '极电棱镜盾' },
      combatFeel: { frameDelta: 1, damageMult: 1.26, extraTargets: -1, drBonusPct: 5, leechBonusPct: 0, formLabelZh: '聚能贯雷秘术师' },
    },
  },
  '1B': {
    L: {
      branch: 'L', icon: '❄️', titleZh: '霜火双极流', rhythmTagZh: '施法提速 -1帧 · 冰火交替覆盖',
      tacticalDiffZh: '冰冻控场与灼烧破甲双态轮转，通吃单系免疫敌群',
      skillNames: { T: '双极调相', P: '霜火交织弹', Q: '冰火双旋球', U: '双极共鸣界' },
      combatFeel: { frameDelta: -1, damageMult: 1.06, extraTargets: 1, drBonusPct: 3, leechBonusPct: 2, formLabelZh: '霜火双极塑能师' },
    },
    R: {
      branch: 'R', icon: '☄️', titleZh: '单极聚变流', rhythmTagZh: '聚变重炮 ×1.28 · 极限元素穿透',
      tacticalDiffZh: '锁定敌方最低抗性倾泻极寒冰封或焚世陨灭重炮',
      skillNames: { T: '单极聚变', P: '凛霜炎核', Q: '极寒陨灭爆', U: '极化天灾印' },
      combatFeel: { frameDelta: 1, damageMult: 1.28, extraTargets: 0, drBonusPct: 4, leechBonusPct: 0, formLabelZh: '极化天灾塑能师' },
    },
  },
  '2A': {
    L: {
      branch: 'L', icon: '💀', titleZh: '骸骨军团流', rhythmTagZh: '齐射提速 -1帧 · 多目标骨卫围猎',
      tacticalDiffZh: '骷髅战士与骨法多线齐射，军团分摊伤害稳推群怪',
      skillNames: { T: '骸骨号令', P: '唤骨齐射', Q: '亡灵军团冲锋', U: '骨卫铁壁' },
      combatFeel: { frameDelta: -1, damageMult: 1.04, extraTargets: 1, drBonusPct: 6, leechBonusPct: 0, formLabelZh: '骸骨军团统御者' },
    },
    R: {
      branch: 'R', icon: '🗿', titleZh: '独尊魔像流', rhythmTagZh: '重击倍率 ×1.27 · 巨像承伤共生',
      tacticalDiffZh: '献祭杂兵将魂力灌入独尊巨像，高额碾压首领并提供厚盾',
      skillNames: { T: '魂晶灌注', P: '骨核重塑', Q: '独尊巨像碾压', U: '魔像共生盾' },
      combatFeel: { frameDelta: 1, damageMult: 1.27, extraTargets: 0, drBonusPct: 10, leechBonusPct: 2, formLabelZh: '独尊魔像统御者' },
    },
  },
  '2B': {
    L: {
      branch: 'L', icon: '🧪', titleZh: '蚀骨瘟云流', rhythmTagZh: '蔓延范围 +1敌 · 高频持续毒蚀',
      tacticalDiffZh: '大范围瘟毒瘴气快速传染减抗，持续消融全屏生命',
      skillNames: { T: '疫源扩散', P: '腐毒新星', Q: '蚀骨瘟云海', U: '万疫凋零' },
      combatFeel: { frameDelta: -1, damageMult: 1.05, extraTargets: 1, drBonusPct: 3, leechBonusPct: 3, formLabelZh: '万疫凋零死灵师' },
    },
    R: {
      branch: 'R', icon: '💥', titleZh: '遗骸连爆流', rhythmTagZh: '尸爆威力 ×1.28 · 瞬发骸骨湮灭',
      tacticalDiffZh: '快速造尸后引爆高倍率冥火尸爆，瞬间清空密集精英群',
      skillNames: { T: '骸骨催化', P: '造尸毒矛', Q: '连环遗骸爆破', U: '冥爆余烬' },
      combatFeel: { frameDelta: 1, damageMult: 1.28, extraTargets: 0, drBonusPct: 4, leechBonusPct: 0, formLabelZh: '遗骸爆破死灵师' },
    },
  },
  '3A': {
    L: {
      branch: 'L', icon: '🪐', titleZh: '恒温稳相流', rhythmTagZh: '稳态循环 -1帧 · 星盾常驻减伤',
      tacticalDiffZh: '炉温恒定维持安全加速窗口，环轨星体稳定切割敌阵',
      skillNames: { T: '恒温校准', P: '星辉稳流', Q: '环轨星辰阵', U: '稳相双星环' },
      combatFeel: { frameDelta: -1, damageMult: 1.08, extraTargets: 1, drBonusPct: 7, leechBonusPct: 0, formLabelZh: '稳相星轨秘术师' },
    },
    R: {
      branch: 'R', icon: '☀️', titleZh: '临界超频流', rhythmTagZh: '超频提速 -2帧 · 星爆倍率 ×1.22',
      tacticalDiffZh: '逼近临界高温换取极致施法帧率与超载日冕爆发',
      skillNames: { T: '极限泄热', P: '超频星弹', Q: '临界新星迸射', U: '超载日冕环' },
      combatFeel: { frameDelta: -2, damageMult: 1.22, extraTargets: 0, drBonusPct: -3, leechBonusPct: 0, formLabelZh: '临界超频星术士' },
    },
  },
  '3B': {
    L: {
      branch: 'L', icon: '🌀', titleZh: '脉冲涟漪流', rhythmTagZh: '低耗频发 -1帧 · 持续聚怪牵引',
      tacticalDiffZh: '分段消费炉温高频释放引力涟漪，兼顾控场与机动折跃',
      skillNames: { T: '引力涟漪', P: '脉冲聚热', Q: '连续奇点震荡', U: '折跃微盾' },
      combatFeel: { frameDelta: -1, damageMult: 1.06, extraTargets: 1, drBonusPct: 5, leechBonusPct: 0, formLabelZh: '脉冲引力星术士' },
    },
    R: {
      branch: 'R', icon: '🕳', titleZh: '满热坍缩流', rhythmTagZh: '超新星 ×1.32 · 全耗重核湮灭',
      tacticalDiffZh: '蓄满熔炉热量一次性倾泻视界坍缩，打出毁天灭地单轮爆发',
      skillNames: { T: '黑洞牵引', P: '熔炉蓄热', Q: '满热超新星坍缩', U: '视界熵盾' },
      combatFeel: { frameDelta: 2, damageMult: 1.32, extraTargets: 0, drBonusPct: 8, leechBonusPct: 0, formLabelZh: '视界坍缩星术士' },
    },
  },
  '4A': {
    L: {
      branch: 'L', icon: '⚔', titleZh: '磨刃破甲流', rhythmTagZh: '双刃点伤 ×1.22 · 撕裂重创首领',
      tacticalDiffZh: '专注打磨双持直击锋芒，高额破甲与压碎精准斩杀强敌',
      skillNames: { T: '挑剑破绽', P: '磨刃双斩', Q: '破甲剑刃风暴', U: '裂甲战吼' },
      combatFeel: { frameDelta: 0, damageMult: 1.22, extraTargets: 0, drBonusPct: 4, leechBonusPct: 3, formLabelZh: '磨刃破甲剑圣' },
    },
    R: {
      branch: 'R', icon: '🌪', titleZh: '战鼓狂飙流', rhythmTagZh: '旋风提速 -2帧 · 多目标命中触发',
      tacticalDiffZh: '极致攻速驱动高频双刃旋风与命中特效，横扫群怪吸血如注',
      skillNames: { T: '疾风架招', P: '疾袭连斩', Q: '战鼓狂飙旋风', U: '激昂战吼' },
      combatFeel: { frameDelta: -2, damageMult: 0.96, extraTargets: 1, drBonusPct: 2, leechBonusPct: 5, formLabelZh: '战鼓狂飙剑圣' },
    },
  },
  '4B': {
    L: {
      branch: 'L', icon: '🩸', titleZh: '厚血怒涛流', rhythmTagZh: '重劈倍率 ×1.18 · 高血稳健物免',
      tacticalDiffZh: '维持高位生命池与鲜血护甲，大开大合稳健碾压深渊精英',
      skillNames: { T: '血涌震慑', P: '厚血重劈', Q: '沸血怒涛斩', U: '鲜血壁垒' },
      combatFeel: { frameDelta: 0, damageMult: 1.18, extraTargets: 0, drBonusPct: 9, leechBonusPct: 4, formLabelZh: '厚血怒涛狂战士' },
    },
    R: {
      branch: 'R', icon: '🔥', titleZh: '绝境锁血流', rhythmTagZh: '狂暴提速 -2帧 · 燃血爆发 ×1.24',
      tacticalDiffZh: '压低血线激发狂战潜能与超高吸血，刀尖舔血极限反杀',
      skillNames: { T: '绝境咆哮', P: '燃血撕裂', Q: '锁血舍身狂斩', U: '不屈血契' },
      combatFeel: { frameDelta: -2, damageMult: 1.24, extraTargets: 0, drBonusPct: 3, leechBonusPct: 8, formLabelZh: '绝境燃血狂战士' },
    },
  },
  '4C': {
    L: {
      branch: 'L', icon: '🪓', titleZh: '横军连斩流', rhythmTagZh: '顺劈提速 -1帧 · 横扫范围 +1敌',
      tacticalDiffZh: '免蓄力连续挥舞双手巨兵顺劈清场，行云流水推进战线',
      skillNames: { T: '疾跃突进', P: '横军顺劈', Q: '破阵连环重斩', U: '沙场巨兵诀' },
      combatFeel: { frameDelta: -1, damageMult: 1.08, extraTargets: 1, drBonusPct: 5, leechBonusPct: 3, formLabelZh: '横军连斩巨武统帅' },
    },
    R: {
      branch: 'R', icon: '🔨', titleZh: '破天蓄势流', rhythmTagZh: '蓄势一击 ×1.34 · 霸体减伤+10%',
      tacticalDiffZh: '三阶蓄势凝聚千钧之力一锤崩山，拥有全职业顶尖单发重击',
      skillNames: { T: '崩山战跃', P: '碎甲重斩', Q: '破天蓄势重劈', U: '泰坦巨武诀' },
      combatFeel: { frameDelta: 2, damageMult: 1.34, extraTargets: 0, drBonusPct: 10, leechBonusPct: 2, formLabelZh: '破天蓄势巨武战神' },
    },
  },
  '5A': {
    L: {
      branch: 'L', icon: '✨', titleZh: '疾铸飞锤流', rhythmTagZh: '铸锤提速 -2帧 · 快速召回连击',
      tacticalDiffZh: '高频投出并瞬回圣光飞锤，贴身爆发与机动走位兼备',
      skillNames: { T: '圣步急召', P: '疾铸圣锤', Q: '飞锤瞬回连击', U: '圣光疾祝' },
      combatFeel: { frameDelta: -2, damageMult: 1.02, extraTargets: 0, drBonusPct: 4, leechBonusPct: 2, formLabelZh: '疾铸飞锤圣骑士' },
    },
    R: {
      branch: 'R', icon: '🛡', titleZh: '巡礼锤阵流', rhythmTagZh: '大阵覆盖 +1敌 · 锤阵增伤 ×1.22',
      tacticalDiffZh: '维持多柄圣锤长期环绕构成神圣禁区，阵地承伤与群伤拉满',
      skillNames: { T: '圣域布阵', P: '祝锤连铸', Q: '巡礼圣锤大阵', U: '永恒圣辉' },
      combatFeel: { frameDelta: 0, damageMult: 1.22, extraTargets: 1, drBonusPct: 8, leechBonusPct: 0, formLabelZh: '巡礼圣阵圣骑士' },
    },
  },
  '5B': {
    L: {
      branch: 'L', icon: '⚔', titleZh: '破阵盾击流', rhythmTagZh: '猛击提速 -1帧 · 主动裁决 ×1.20',
      tacticalDiffZh: '以盾为刃主动突进破甲连斩，必中重击快速处决精英',
      skillNames: { T: '突进格挡', P: '破阵盾击', Q: '圣剑裁决连斩', U: '裁决圣印' },
      combatFeel: { frameDelta: -1, damageMult: 1.20, extraTargets: 0, drBonusPct: 6, leechBonusPct: 3, formLabelZh: '破阵圣剑裁决官' },
    },
    R: {
      branch: 'R', icon: '🔰', titleZh: '棘垒反制流', rhythmTagZh: '物免减伤 +14% · 格挡荆棘反裁',
      tacticalDiffZh: '化身不动圣壁，高额格挡与护甲荆棘在承压中反弹神圣震爆',
      skillNames: { T: '不动圣壁', P: '镇岳盾猛', Q: '荆棘圣盾反裁', U: '棘垒圣印' },
      combatFeel: { frameDelta: 1, damageMult: 1.15, extraTargets: 1, drBonusPct: 14, leechBonusPct: 2, formLabelZh: '棘垒不动圣盾卫' },
    },
  },
  '6A': {
    L: {
      branch: 'L', icon: '⚙', titleZh: '蜂巢哨卫流', rhythmTagZh: '布哨提速 -1帧 · 多哨持续齐射',
      tacticalDiffZh: '五座雷火哨卫高频自动索敌齐射，本体安全游走规避伤害',
      skillNames: { T: '机括快装', P: '蜂巢连布', Q: '雷火哨卫齐射', U: '永动引线网' },
      combatFeel: { frameDelta: -1, damageMult: 1.06, extraTargets: 1, drBonusPct: 5, leechBonusPct: 0, formLabelZh: '蜂巢哨卫机关师' },
    },
    R: {
      branch: 'R', icon: '💣', titleZh: '齐鸣爆破流', rhythmTagZh: '齐爆倍率 ×1.28 · 连锁诡雷清场',
      tacticalDiffZh: '集中引爆满充能超载诡雷与亡者爆破，瞬时蒸发整波敌群',
      skillNames: { T: '诡雷布索', P: '聚能诡雷', Q: '齐鸣连锁大爆破', U: '爆破引线网' },
      combatFeel: { frameDelta: 1, damageMult: 1.28, extraTargets: 0, drBonusPct: 3, leechBonusPct: 0, formLabelZh: '齐鸣诡雷爆破师' },
    },
  },
  '6B': {
    L: {
      branch: 'L', icon: '🦅', titleZh: '迅决飞踢流', rhythmTagZh: '武道提速 -2帧 · 低球高频连踢',
      tacticalDiffZh: '无需攒满气球即可高频施展流火飞踢，灵动闪避行云流水',
      skillNames: { T: '疾影步法', P: '迅爪聚气', Q: '迅决流火飞踢', U: '回环疾护' },
      combatFeel: { frameDelta: -2, damageMult: 1.02, extraTargets: 0, drBonusPct: 5, leechBonusPct: 4, formLabelZh: '迅决飞踢武道家' },
    },
    R: {
      branch: 'R', icon: '🔥', titleZh: '圆满凤舞流', rhythmTagZh: '满球奥义 ×1.30 · 三象天翔全屏爆',
      tacticalDiffZh: '聚满六颗三象真气球后腾空一脚引爆冰火雷凤凰，万军辟易',
      skillNames: { T: '凝神太虚', P: '三象聚势爪', Q: '圆满凤凰天翔踢', U: '涅槃回环' },
      combatFeel: { frameDelta: 1, damageMult: 1.30, extraTargets: 1, drBonusPct: 6, leechBonusPct: 3, formLabelZh: '圆满凤凰宗师' },
    },
  },
  '7A': {
    L: {
      branch: 'L', icon: '🏹', titleZh: '散羽箭雨流', rhythmTagZh: '射速提升 -2帧 · 箭幕覆盖 +1敌',
      tacticalDiffZh: '疾风骤雨般的扇形散射与天羽箭幕，远程压制全屏推进',
      skillNames: { T: '风语猎印', P: '疾风连矢', Q: '散羽漫天箭雨', U: '疾弦专注' },
      combatFeel: { frameDelta: -2, damageMult: 0.96, extraTargets: 1, drBonusPct: 2, leechBonusPct: 3, formLabelZh: '散羽疾风神射手' },
    },
    R: {
      branch: 'R', icon: '🎯', titleZh: '鹰眼穿云流', rhythmTagZh: '狙杀倍率 ×1.28 · 弱点必暴穿透',
      tacticalDiffZh: '鹰眼锁定首领弱点蓄力贯星一矢，千里之外洞穿重甲头目',
      skillNames: { T: '弱点鹰标', P: '贯星重矢', Q: '鹰眼穿云狙杀', U: '凝神狙杀' },
      combatFeel: { frameDelta: 1, damageMult: 1.28, extraTargets: -1, drBonusPct: 3, leechBonusPct: 2, formLabelZh: '鹰眼穿云狙猎者' },
    },
  },
  '7B': {
    L: {
      branch: 'L', icon: '⚡', titleZh: '游电标枪流', rhythmTagZh: '疾掷提速 -1帧 · 连锁电弧 +1敌',
      tacticalDiffZh: '投出雷霆标枪在怪群间多次跃迁释放高压电弧，清群效率极高',
      skillNames: { T: '雷索牵引', P: '游电疾掷', Q: '连锁雷霆标枪', U: '电弧弹道' },
      combatFeel: { frameDelta: -1, damageMult: 1.04, extraTargets: 1, drBonusPct: 3, leechBonusPct: 2, formLabelZh: '雷霆游电标枪手' },
    },
    R: {
      branch: 'R', icon: '🪃', titleZh: '回锋裂刃流', rhythmTagZh: '收束重击 ×1.26 · 往返双段切割',
      tacticalDiffZh: '禁绝分散弹射，让裂变飞刃精准回旋收束于单体目标打出双倍撕裂',
      skillNames: { T: '回旋镖索', P: '破风重掷', Q: '回锋收束裂刃', U: '归刃精通' },
      combatFeel: { frameDelta: 0, damageMult: 1.26, extraTargets: -1, drBonusPct: 4, leechBonusPct: 4, formLabelZh: '回锋裂刃女武神' },
    },
  },
  '8A': {
    L: {
      branch: 'L', icon: '🌪', titleZh: '苍穹狂风流', rhythmTagZh: '施法提速 -2帧 · 多道龙卷卷袭',
      tacticalDiffZh: '飓风护体并连续呼唤多道追踪物理龙卷风径，狂风与地火交加席卷战场',
      skillNames: { T: '风眼瞬移', P: '苍穹龙卷径', Q: '狂风多场连卷', U: '飓风护体' },
      combatFeel: { frameDelta: -2, damageMult: 1.00, extraTargets: 1, drBonusPct: 6, leechBonusPct: 0, formLabelZh: '苍穹风暴德鲁伊' },
    },
    R: {
      branch: 'R', icon: '🌋', titleZh: '地火熔岩流', rhythmTagZh: '火山爆发 ×1.28 · 熔岩裂地重创',
      tacticalDiffZh: '引燃大地脉络在敌群脚下喷发灭世火山与熔岩巨石，单场毁灭力惊人',
      skillNames: { T: '地脉引燃', P: '熔火风径', Q: '灭世火山地裂', U: '熔岩地衣' },
      combatFeel: { frameDelta: 1, damageMult: 1.28, extraTargets: 0, drBonusPct: 7, leechBonusPct: 0, formLabelZh: '熔岩灾变德鲁伊' },
    },
  },
  '8B': {
    L: {
      branch: 'L', icon: '🐺', titleZh: '猎血狼人形态', rhythmTagZh: '极速狼爪 -2帧 · 狂怒连袭+高吸血',
      tacticalDiffZh: '化身敏捷猎血狼人，以疾风四连爪击与嗜血撕咬高速收割战场',
      skillNames: { T: '追猎狼嚎', P: '狼爪撕裂', Q: '狂狼四连袭', U: '血月狼心' },
      combatFeel: { frameDelta: -2, damageMult: 1.06, extraTargets: 0, drBonusPct: 3, leechBonusPct: 7, formLabelZh: '猎血狼人形态' },
    },
    R: {
      branch: 'R', icon: '🐻', titleZh: '撼地巨熊形态', rhythmTagZh: '巨熊霸体 +14%物免 · 裂地重掌 ×1.28',
      tacticalDiffZh: '化身巍峨撼地巨熊，厚甲巨掌拍碎大地触发范围震波眩晕敌群',
      skillNames: { T: '震慑熊咆', P: '巨熊重掌', Q: '裂地熊震', U: '磐石熊心' },
      combatFeel: { frameDelta: 1, damageMult: 1.28, extraTargets: 1, drBonusPct: 14, leechBonusPct: 2, formLabelZh: '撼地巨熊形态' },
    },
  },
  '8C': {
    L: {
      branch: 'L', icon: '🐺', titleZh: '苍狼群猎流', rhythmTagZh: '群狼扑咬 -1帧 · 多狼协同围猎',
      tacticalDiffZh: '额外呼唤凶暴苍狼组成纯狼猎群，高频撕咬叠满猎手印记',
      skillNames: { T: '狼群呼唤', P: '撕喉猎印', Q: '苍狼群猎奔袭', U: '狼王共鸣' },
      combatFeel: { frameDelta: -1, damageMult: 1.10, extraTargets: 1, drBonusPct: 5, leechBonusPct: 3, formLabelZh: '苍狼群猎统御者' },
    },
    R: {
      branch: 'R', icon: '🌿', titleZh: '万兽共生流', rhythmTagZh: '熊狼藤齐出 ×1.22 · 自然护盾+10%',
      tacticalDiffZh: '灰熊抗线、狂狼侧袭、橡木智者护佑，多物种共生攻守一体',
      skillNames: { T: '万灵复苏', P: '共生猎印', Q: '熊狼万兽奔袭', U: '荒野共生' },
      combatFeel: { frameDelta: 0, damageMult: 1.22, extraTargets: 0, drBonusPct: 10, leechBonusPct: 2, formLabelZh: '万兽共生统御者' },
    },
  },
  ...TRI_MASTERY_BRANCH_PROFILES_V46,
});

export function resolveMasteryCodeForHostSlotV4(sl: any): string {
  const num = HOST_KEY_TO_NUM[String(sl?.primaryMastery || 'storm_sorcery')] ?? '1';
  const rawDoc = String(sl?.charBuild?.doctrine || sl?.build?.doctrine || sl?.charBuildV2?.priDoctrine || 'A').toUpperCase();
  const supportsC = CLASSES_WITH_ROUTE_C_V46.has(num);
  const doc = rawDoc === 'C' && supportsC ? 'C' : rawDoc === 'B' ? 'B' : 'A';
  return `${num}${doc}`;
}

export function computeHostSlotPrimaryHardSumV4(sl: any): number {
  const cb = sl?.charBuild;
  if (cb && Array.isArray(cb.priSkills)) {
    const doc = String(cb.doctrine || 'A').toUpperCase();
    const t = Math.max(0, Math.floor(Number(cb.priSkills[0] || 0)));
    const p = Math.max(0, Math.floor(Number(cb.priSkills[1] || 0)));
    if (doc === 'C') {
      const ranks = sl?.charBuildV2?.priRanks ?? {};
      let cSum = 0;
      for (const v of Object.values(ranks)) cSum += Math.max(0, Math.floor(Number(v || 0)));
      return t + p + cSum;
    }
    const q = Math.max(0, Math.floor(Number(cb.priSkills[doc === 'B' ? 4 : 2] || 0)));
    const u = Math.max(0, Math.floor(Number(cb.priSkills[doc === 'B' ? 5 : 3] || 0)));
    return t + p + q + u;
  }
  const ps = sl?.build?.priSkills;
  if (ps && typeof ps === 'object') {
    return ['curse_lr', 'static_field', 'chain_light', 'light_bolt'].reduce(
      (s, k) => s + Math.max(0, Math.floor(Number(ps[k] || 0))),
      0,
    );
  }
  return 0;
}

export function resolveEffectiveBranchChoiceV4(sl: any): 'none' | 'L' | 'R' {
  if (!sl) return 'none';
  const priSum = computeHostSlotPrimaryHardSumV4(sl);
  if (priSum < V4_POINT_BUDGET.branchUnlockHardPoints) return 'none';
  const raw = sl?.charBuild?.branchChoice ?? sl?.build?.branchChoice;
  return raw === 'L' || raw === 'R' ? raw : 'none';
}

export function getMasteryDualBranchSpecsV4(masteryCodeV4: string): DualBranchPairV4 {
  return MASTERY_BRANCH_PROFILES_V4[masteryCodeV4] ?? MASTERY_BRANCH_PROFILES_V4['1A'];
}

export function getActiveSlotBranchProfileV4(sl: any): BranchVisualAndCombatProfileV4 | null {
  const branch = resolveEffectiveBranchChoiceV4(sl);
  if (branch === 'none') return null;
  const code = resolveMasteryCodeForHostSlotV4(sl);
  return getMasteryDualBranchSpecsV4(code)[branch];
}
