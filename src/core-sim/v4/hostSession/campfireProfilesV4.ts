/**
 * PerpetualDusk V4 · Campfire 8-Pioneer Profiles, Hero Name Validator & 56-Pair Previewer
 * Pure Zero-DOM module backed strictly by V4_STATIC_REGISTRY_BUNDLE.
 */

import type { ClassIdV4 } from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';

export type LegacyUiMasteryKey =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin'
  | 'valkyrie_ranger'
  | 'primal_druid';

export const UI_KEY_TO_V4_CLASS_ID: Readonly<Record<LegacyUiMasteryKey, ClassIdV4>> = Object.freeze({
  storm_sorcery: 'c1_elementalist',
  necrotic_artifice: 'c2_necromancer',
  horadric_arcanist: 'c3_astromancer',
  zealot_penitent: 'c4_bloodsworn',
  holy_crusader: 'c5_paladin',
  shadow_assassin: 'c6_assassin',
  valkyrie_ranger: 'c7_ranger',
  primal_druid: 'c8_druid',
});

export interface CampfirePioneerProfileV4 {
  readonly masteryId: LegacyUiMasteryKey;
  readonly classIdV4: ClassIdV4;
  readonly arcIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly displayName: string;
  readonly shortName: string;
  readonly orderTitle: string;
  readonly defaultHeroName: string;
  readonly gameplayTags: readonly [string, string, string];
  readonly twoLineStory: readonly [string, string];
  readonly silhouettePropLabel: string;
  readonly accessibleName: string;
  readonly arcAnchor: { readonly xFrac: number; readonly yFrac: number };
  readonly breathPhaseOffsetRad: number;
  readonly idleGesturePeriodSec: number;
  readonly confirmSoundCue: 'footstep_leather' | 'robe_rustle' | 'armor_clink' | 'chain_clink';
  readonly routeASummary: string;
  readonly routeBSummary: string;
}

const CAMPFIRE_PROFILE_SEEDS: ReadonlyArray<CampfirePioneerProfileV4> = [
  {
    masteryId: 'valkyrie_ranger', classIdV4: 'c7_ranger', arcIndex: 0,
    displayName: '朔风游侠', shortName: '游侠', orderTitle: '盲眼姐妹会斥候', defaultHeroName: '弗拉维',
    gameplayTags: ['双弩箭矢', '投枪折返', '猎狼协同'],
    twoLineStory: ['她曾在没有月亮的夜里追逐猎物。', '如今，猎物开始追逐她。'],
    silhouettePropLabel: '长弓与投枪筒剪影', accessibleName: '朔风游侠（远程弹道与投掷专精）',
    arcAnchor: { xFrac: 0.11, yFrac: 0.76 }, breathPhaseOffsetRad: 0.0, idleGesturePeriodSec: 17, confirmSoundCue: 'footstep_leather',
    routeASummary: '7A 箭弩连射：穿透分裂与双弩齐射', routeBSummary: '7B 投枪飞斧：折返飞行与散射聚焦',
  },
  {
    masteryId: 'storm_sorcery', classIdV4: 'c1_elementalist', arcIndex: 1,
    displayName: '苍穹元素使', shortName: '元素', orderTitle: '伊苏圣殿司祭', defaultHeroName: '伊森德拉',
    gameplayTags: ['连锁电弧', '冰火双态', '法盾争用'],
    twoLineStory: ['雷暴撕开圣堂穹顶的那一夜，他记住了天火的走向。', '灰烬尚未冷却，指尖已再度结霜。'],
    silhouettePropLabel: '法杖与残卷剪影', accessibleName: '苍穹元素使（三元法术与法盾专精）',
    arcAnchor: { xFrac: 0.21, yFrac: 0.68 }, breathPhaseOffsetRad: 0.85, idleGesturePeriodSec: 21, confirmSoundCue: 'robe_rustle',
    routeASummary: '1A 雷霆秘术：单敌有限折射与感电放电', routeBSummary: '1B 凛焰元素：冰火交替与熔寒穿透',
  },
  {
    masteryId: 'necrotic_artifice', classIdV4: 'c2_necromancer', arcIndex: 2,
    displayName: '圣骸死灵师', shortName: '死灵', orderTitle: '拉斯玛祭司', defaultHeroName: '祖尔',
    gameplayTags: ['亡灵统御', '零骨重启', '疫毒尸爆'],
    twoLineStory: ['墓园比活人的城邦更守秩序。', '他捡起碎裂的指骨，替死者排好队列。'],
    silhouettePropLabel: '骨杖与魂匣剪影', accessibleName: '圣骸死灵师（亡灵编队与尸骸专精）',
    arcAnchor: { xFrac: 0.31, yFrac: 0.62 }, breathPhaseOffsetRad: 1.72, idleGesturePeriodSec: 23, confirmSoundCue: 'robe_rustle',
    routeASummary: '2A 亡灵统御：零骨重启与献祭重铸', routeBSummary: '2B 骸骨瘟疫：造尸产毒与连锁尸爆',
  },
  {
    masteryId: 'horadric_arcanist', classIdV4: 'c3_astromancer', arcIndex: 3,
    displayName: '司辰秘术师', shortName: '秘术', orderTitle: '赫拉迪姆秘学者', defaultHeroName: '塔·拉夏门徒',
    gameplayTags: ['星轨公转', '炉温调控', '过热泄放'],
    twoLineStory: ['旧修会的星盘早已停摆。', '她仍在余烬旁推演下一道不灭刻度。'],
    silhouettePropLabel: '星盘与秘典剪影', accessibleName: '司辰秘术师（星轨阵列与炉温专精）',
    arcAnchor: { xFrac: 0.41, yFrac: 0.58 }, breathPhaseOffsetRad: 2.54, idleGesturePeriodSec: 19, confirmSoundCue: 'robe_rustle',
    routeASummary: '3A 星轨炉温：公转星体与最佳温区爆发', routeBSummary: '3B 时空裂隙：重力奇点与秘法洪流',
  },
  {
    masteryId: 'primal_druid', classIdV4: 'c8_druid', arcIndex: 4,
    displayName: '荒野古祭司', shortName: '德鲁伊', orderTitle: '索格伦德鲁伊', defaultHeroName: '阿尔德',
    gameplayTags: ['灾变风眼', '常驻狼熊', '四兽共生'],
    twoLineStory: ['枯树根下还有未死透的脉搏。', '风雪起时，林间的影子会替他开口。'],
    silhouettePropLabel: '鹿角杖与披毛剪影', accessibleName: '荒野古祭司（自然持续场与兽化兽群专精）',
    arcAnchor: { xFrac: 0.59, yFrac: 0.58 }, breathPhaseOffsetRad: 3.31, idleGesturePeriodSec: 22, confirmSoundCue: 'footstep_leather',
    routeASummary: '8A 自然灾变：风眼迁移不刷首跳与折损引爆', routeBSummary: '8B/8C 兽化荒野：常驻狼熊与四物种兽群',
  },
  {
    masteryId: 'holy_crusader', classIdV4: 'c5_paladin', arcIndex: 5,
    displayName: '圣辉裁决官', shortName: '圣骑', orderTitle: '撒卡兰姆圣骑士', defaultHeroName: '卡兰图',
    gameplayTags: ['祝锤阵列', '光环保留', '盾击裁决'],
    twoLineStory: ['钟楼坍塌后，誓言再没有回声。', '她把裂盾立在火边，像立起最后一块界碑。'],
    silhouettePropLabel: '鸢盾与战锤剪影', accessibleName: '圣辉裁决官（祝锤阵列与持盾光环专精）',
    arcAnchor: { xFrac: 0.69, yFrac: 0.62 }, breathPhaseOffsetRad: 4.18, idleGesturePeriodSec: 20, confirmSoundCue: 'armor_clink',
    routeASummary: '5A 圣锤阵列：螺旋祝锤与光环同名取强', routeBSummary: '5B 圣盾惩戒：B基础必中盾击与神圣附魔',
  },
  {
    masteryId: 'zealot_penitent', classIdV4: 'c4_bloodsworn', arcIndex: 6,
    displayName: '哈洛加斯战狂', shortName: '战士', orderTitle: '亚瑞特守望者', defaultHeroName: '科力克后裔',
    gameplayTags: ['双持异质', '重盾格挡', '燃血迟滞'],
    twoLineStory: ['铁链磨平了掌纹，却没磨断呼吸。', '只要血还在烧，残垣下就有人守夜。'],
    silhouettePropLabel: '双战斧与塔盾剪影', accessibleName: '哈洛加斯战狂（双持武器、盾垒与战吼自燃专精）',
    arcAnchor: { xFrac: 0.79, yFrac: 0.68 }, breathPhaseOffsetRad: 5.03, idleGesturePeriodSec: 18, confirmSoundCue: 'chain_clink',
    routeASummary: '4A 狂战双持：主副手逐手独立结算与怒气斩', routeBSummary: '4B/4C 盾垒血誓：重盾反震与双阈值自燃',
  },
  {
    masteryId: 'shadow_assassin', classIdV4: 'c6_assassin', arcIndex: 7,
    displayName: '夜帷影武者', shortName: '刺客', orderTitle: '维兹贾克塔刺客', defaultHeroName: '娜塔亚',
    gameplayTags: ['机关哨卫', '聚气球消耗', 'K基础靴踢'],
    twoLineStory: ['她习惯站在火光刚好照不到的石缝里。', '等木柴爆裂声落下，刃口已经归鞘。'],
    silhouettePropLabel: '双爪与铁靴机关剪影', accessibleName: '夜帷影武者（机关构装与靴踢武学专精）',
    arcAnchor: { xFrac: 0.89, yFrac: 0.76 }, breathPhaseOffsetRad: 5.79, idleGesturePeriodSec: 16, confirmSoundCue: 'footstep_leather',
    routeASummary: '6A 机关诡道：6/9/12独立机关池与尸爆哨卫', routeBSummary: '6B 影武聚气：K基础铁靴龙爪踢与留球终结',
  },
];

export const CAMPFIRE_8_PIONEER_PROFILES_V4: Readonly<Record<LegacyUiMasteryKey, CampfirePioneerProfileV4>> = Object.freeze(
  Object.fromEntries(CAMPFIRE_PROFILE_SEEDS.map((p) => [p.masteryId, p])) as Record<LegacyUiMasteryKey, CampfirePioneerProfileV4>,
);

export const CAMPFIRE_8_PIONEER_PROFILES_V3 = CAMPFIRE_8_PIONEER_PROFILES_V4;

export function validateCampfireHeroNameV4(rawInput: string) {
  const trimmed = String(rawInput ?? '').trim();
  if (trimmed.length === 0) {
    return { valid: false, normalizedName: '', reasonCode: 'EMPTY_NAME' as const, reasonMessageZh: '姓名不能为空或仅包含空白字符。' };
  }
  const codePointLen = Array.from(trimmed).length;
  if (codePointLen > 18) {
    return { valid: false, normalizedName: trimmed, reasonCode: 'TOO_LONG' as const, reasonMessageZh: `姓名长度不能超过 18 个字符（当前 ${codePointLen} 个）。` };
  }
  if (/[\u0000-\u001F\u007F<>]/.test(trimmed)) {
    return { valid: false, normalizedName: trimmed, reasonCode: 'CONTROL_OR_TAG_CHARS' as const, reasonMessageZh: '姓名不能包含控制字符或尖括号。' };
  }
  if (/[:|\\/"]/.test(trimmed)) {
    return { valid: false, normalizedName: trimmed, reasonCode: 'RESERVED_DELIMITER' as const, reasonMessageZh: '姓名不能包含存档保留分隔符。' };
  }
  return { valid: true, normalizedName: trimmed, reasonCode: 'OK' as const, reasonMessageZh: '姓名可用。' };
}

export const validateCampfireHeroNameV3 = validateCampfireHeroNameV4;

export function buildCampfireOrderedPairPreviewV4(primaryMastery: LegacyUiMasteryKey, secondaryMastery: LegacyUiMasteryKey) {
  if (primaryMastery === secondaryMastery) {
    return { ok: false as const, code: 'ILLEGAL' as const, field: 'secondaryMastery', required: `!= ${primaryMastery}`, actual: secondaryMastery, reason: '副专精不能与主专精相同（纯职深化请在角色面板选择本职精研）。' };
  }
  const priProf = CAMPFIRE_8_PIONEER_PROFILES_V4[primaryMastery];
  const secProf = CAMPFIRE_8_PIONEER_PROFILES_V4[secondaryMastery];
  if (!priProf || !secProf) {
    return { ok: false as const, code: 'ILLEGAL' as const, field: 'mastery', required: 'valid_mastery_id', actual: `${String(primaryMastery)}/${String(secondaryMastery)}`, reason: '未知专精标识。' };
  }
  const pair = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
    (p) => p.primaryClassId === priProf.classIdV4 && p.secondaryClassId === secProf.classIdV4,
  );
  const secMasteries = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.filter((s) => s.classId === secProf.classIdV4);
  const chA = secMasteries[0]?.transmutationChannels[0];
  const chB = (secMasteries[1] ?? secMasteries[0])?.transmutationChannels[0];
  const ksTitle = pair?.title ?? `${priProf.shortName}·${secProf.shortName}先驱`;

  return {
    pairKey: `${primaryMastery}__${secondaryMastery}`,
    pairCode: pair?.pairId ?? `${priProf.classIdV4}_${secProf.classIdV4}`,
    primaryMastery,
    primaryName: priProf.displayName,
    secondaryMastery,
    secondaryName: secProf.displayName,
    dualClassTitle: ksTitle,
    keystoneId: pair?.pairId ?? 'v4_pair_keystone',
    keystoneName: ksTitle,
    coreMechanicOneLiner: pair
      ? `${ksTitle}（${pair.variants[0]?.driverSummary ?? pair.pairId}）：有向适配主 ${priProf.displayName} × 副 ${secProf.displayName}`
      : 'V4 有向双职契印脉冲机制',
    pointPoolsAndThresholdsDetail: {
      primaryMaxHardPoints: 65 as const,
      secondaryMaxHardPoints: 35 as const,
      keystoneUnlockRequirement: '主专精硬点 ≥ 10、副专精总硬点 ≥ 6 且契印槽 k ≥ 1（7+8 实体猎狼需 k ≥ 5）',
      transmutationBranchA: chA ? `副系通道 ${chA.label}（显式投点生效，零自动强转）` : '副系单跳属性转译通道 A',
      transmutationBranchB: chB ? `副系通道 ${chB.label}（显式投点生效，零自动强转）` : '副系三阶段原量转伤通道 B',
      isPreviewOnlyZeroAllocated: true as const,
    },
  };
}

export const buildCampfireOrderedPairPreviewV3 = buildCampfireOrderedPairPreviewV4;
