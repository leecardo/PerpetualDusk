/**
 * PerpetualDusk V4 / V4.6 · Campfire 8-Pioneer Profiles, Hero Name Validator & 56-Pair Previewer
 * Pure Zero-DOM module backed strictly by V4_STATIC_REGISTRY_BUNDLE (V4.6 finalized names & routes).
 * Campfire Hall Arc Order (V4.3.0.2): 死灵 -> 游侠 -> 战士 -> 星界 -> 德鲁伊 -> 骑士 -> 元素 -> 刺客.
 */

import { V4_POINT_BUDGET as points, type ClassIdV4 } from '../contracts/index.js';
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

export const CAMPFIRE_8_ARC_ORDER_V4: readonly LegacyUiMasteryKey[] = Object.freeze([
  'necrotic_artifice',
  'valkyrie_ranger',
  'zealot_penitent',
  'horadric_arcanist',
  'primal_druid',
  'holy_crusader',
  'storm_sorcery',
  'shadow_assassin',
]);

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
  readonly routeCSummary?: string;
}

const CAMPFIRE_PROFILE_SEEDS: ReadonlyArray<CampfirePioneerProfileV4> = [
  {
    masteryId: 'necrotic_artifice', classIdV4: 'c2_necromancer', arcIndex: 0,
    displayName: '死灵法师', shortName: '死灵', orderTitle: '拉斯玛祭司', defaultHeroName: '祖尔',
    gameplayTags: ['亡灵统御', '瘟疫遗骸', '厄咒巫仪'],
    twoLineStory: ['墓园比活人的城邦更守秩序。', '他捡起碎裂的指骨，替死者排好队列。'],
    silhouettePropLabel: '骨杖与魂匣剪影', accessibleName: '死灵法师（亡灵统御 / 瘟疫遗骸 / 厄咒巫仪）',
    arcAnchor: { xFrac: 0.11, yFrac: 0.76 }, breathPhaseOffsetRad: 0.0, idleGesturePeriodSec: 23, confirmSoundCue: 'robe_rustle',
    routeASummary: '亡灵统御：制骨重启、补员号令与白骨重铸',
    routeBSummary: '瘟疫遗骸：施毒造尸、毒雾扩散与遗骸爆破',
    routeCSummary: '厄咒巫仪：厄咒编织、宿命崩解与灾厄转嫁',
  },
  {
    masteryId: 'valkyrie_ranger', classIdV4: 'c7_ranger', arcIndex: 1,
    displayName: '逐风游侠', shortName: '游侠', orderTitle: '盲眼姐妹会斥候', defaultHeroName: '弗拉维',
    gameplayTags: ['穿云箭术', '裂变投掷', '猎物印记'],
    twoLineStory: ['她曾在没有月亮的夜里追逐猎物。', '如今，猎物开始追逐她。'],
    silhouettePropLabel: '长弓与投枪筒剪影', accessibleName: '逐风游侠（穿云箭术 / 裂变投掷）',
    arcAnchor: { xFrac: 0.21, yFrac: 0.68 }, breathPhaseOffsetRad: 0.85, idleGesturePeriodSec: 17, confirmSoundCue: 'footstep_leather',
    routeASummary: '穿云箭术：穿云箭建势与天羽齐射远程压制',
    routeBSummary: '裂变投掷：疾掷建势与裂变回旋弹道牵引',
  },
  {
    masteryId: 'zealot_penitent', classIdV4: 'c4_bloodsworn', arcIndex: 2,
    displayName: '血誓战士', shortName: '战士', orderTitle: '亚瑞特守望者', defaultHeroName: '科力克后裔',
    gameplayTags: ['双刃狂舞', '沸血狂战', '破军巨武'],
    twoLineStory: ['铁链磨平了掌纹，却没磨断呼吸。', '只要血还在烧，残垣下就有人守夜。'],
    silhouettePropLabel: '双战斧与重剑巨武剪影', accessibleName: '血誓战士（双刃狂舞 / 沸血狂战 / 破军巨武）',
    arcAnchor: { xFrac: 0.31, yFrac: 0.62 }, breathPhaseOffsetRad: 1.72, idleGesturePeriodSec: 18, confirmSoundCue: 'chain_clink',
    routeASummary: '双刃狂舞：双刃交锋、旋风斩舞与武器招架',
    routeBSummary: '沸血狂战：渴血猛攻、舍身裂斩与血誓契约',
    routeCSummary: '破军巨武：破军斩、蓄势重击与战跃接敌',
  },
  {
    masteryId: 'horadric_arcanist', classIdV4: 'c3_astromancer', arcIndex: 3,
    displayName: '星界术士', shortName: '星术', orderTitle: '赫拉迪姆秘学者', defaultHeroName: '塔·拉夏门徒',
    gameplayTags: ['星轨运转', '引力坍缩', '星热调控'],
    twoLineStory: ['旧修会的星盘早已停摆。', '她仍在余烬旁推演下一道不灭刻度。'],
    silhouettePropLabel: '星盘与秘典剪影', accessibleName: '星界术士（星轨运转 / 引力坍缩）',
    arcAnchor: { xFrac: 0.41, yFrac: 0.58 }, breathPhaseOffsetRad: 2.54, idleGesturePeriodSec: 19, confirmSoundCue: 'robe_rustle',
    routeASummary: '星轨运转：星辉升温、最佳温区星轨释放与轨道星体',
    routeBSummary: '引力坍缩：引力积热、奇点坍缩与熵盾转化',
  },
  {
    masteryId: 'primal_druid', classIdV4: 'c8_druid', arcIndex: 4,
    displayName: '荒野德鲁伊', shortName: '德鲁伊', orderTitle: '索格伦德鲁伊', defaultHeroName: '阿尔德',
    gameplayTags: ['自然灾变', '野性变形', '野兽统御'],
    twoLineStory: ['枯树根下还有未死透的脉搏。', '风雪起时，林间的影子会替他开口。'],
    silhouettePropLabel: '鹿角杖与披毛剪影', accessibleName: '荒野德鲁伊（自然灾变 / 野性变形 / 野兽统御）',
    arcAnchor: { xFrac: 0.59, yFrac: 0.58 }, breathPhaseOffsetRad: 3.31, idleGesturePeriodSec: 22, confirmSoundCue: 'footstep_leather',
    routeASummary: '自然灾变：龙卷风径、火山地裂与风眼迁移',
    routeBSummary: '野性变形：兽击撕裂、狂袭震地与兽心常驻',
    routeCSummary: '野兽统御：猎手印记、群兽奔袭与野性共鸣',
  },
  {
    masteryId: 'holy_crusader', classIdV4: 'c5_paladin', arcIndex: 5,
    displayName: '圣辉骑士', shortName: '圣骑', orderTitle: '撒卡兰姆圣骑士', defaultHeroName: '卡兰图',
    gameplayTags: ['神圣祝锤', '圣盾裁决', '圣歌光环'],
    twoLineStory: ['钟楼坍塌后，誓言再没有回声。', '她把裂盾立在火边，像立起最后一块界碑。'],
    silhouettePropLabel: '鸢盾与战锤剪影', accessibleName: '圣辉骑士（神圣祝锤 / 圣盾裁决 / 圣歌光环）',
    arcAnchor: { xFrac: 0.69, yFrac: 0.62 }, breathPhaseOffsetRad: 4.18, idleGesturePeriodSec: 20, confirmSoundCue: 'armor_clink',
    routeASummary: '神圣祝锤：神圣铸锤、祝锤回收阵列与圣辉祝福',
    routeBSummary: '圣盾裁决：圣盾猛击、圣盾裁决与荆棘圣印',
    routeCSummary: '圣歌光环：三重圣环、圣歌齐奏与净世誓言',
  },
  {
    masteryId: 'storm_sorcery', classIdV4: 'c1_elementalist', arcIndex: 6,
    displayName: '元素法师', shortName: '法师', orderTitle: '伊苏圣殿司祭', defaultHeroName: '伊森德拉',
    gameplayTags: ['雷霆秘术', '冰火塑能', '秘术法盾'],
    twoLineStory: ['雷暴撕开圣堂穹顶的那一夜，他记住了天火的走向。', '灰烬尚未冷却，指尖已再度结霜。'],
    silhouettePropLabel: '法杖与残卷剪影', accessibleName: '元素法师（雷霆秘术 / 冰火塑能）',
    arcAnchor: { xFrac: 0.79, yFrac: 0.68 }, breathPhaseOffsetRad: 5.03, idleGesturePeriodSec: 21, confirmSoundCue: 'robe_rustle',
    routeASummary: '雷霆秘术：电击建势、连弧释放与导雷折光',
    routeBSummary: '冰火塑能：双极元素建势、塑能释放与调相矩阵',
  },
  {
    masteryId: 'shadow_assassin', classIdV4: 'c6_assassin', arcIndex: 7,
    displayName: '暮影刺客', shortName: '刺客', orderTitle: '维兹贾克塔刺客', defaultHeroName: '娜塔亚',
    gameplayTags: ['机关诡术', '凤凰武学', '暗影诡道'],
    twoLineStory: ['她习惯站在火光刚好照不到的石缝里。', '等木柴爆裂声落下，刃口已经归鞘。'],
    silhouettePropLabel: '双爪与铁靴机关剪影', accessibleName: '暮影刺客（机关诡术 / 凤凰武学 / 暗影诡道）',
    arcAnchor: { xFrac: 0.89, yFrac: 0.76 }, breathPhaseOffsetRad: 5.79, idleGesturePeriodSec: 16, confirmSoundCue: 'footstep_leather',
    routeASummary: '机关诡术：机关布设、超载齐爆与引线网络',
    routeBSummary: '凤凰武学：聚势爪击攒球、凤凰踢击释放与回环留球',
    routeCSummary: '暗影诡道：影毒裂刃、幽影绝杀与暮影分身',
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
  const secList = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.filter((s) => s.classId === secProf.classIdV4);
  const title = pair?.title ?? `${priProf.shortName}·${secProf.shortName}行者`;
  return {
    primaryMastery,
    secondaryMastery,
    primaryName: priProf.displayName,
    secondaryName: secProf.displayName,
    dualClassTitle: title,
    coreMechanicOneLiner: `主修${priProf.displayName}，副修${secProf.displayName}。可选路线：${secList.map(s => s.label.replace(/^副专精·/, '')).join('、')}。在圣典查看【${title}】的基石触发条件。`,
    pointPoolsAndThresholdsDetail: {
      primaryMaxHardPoints: points.maxPrimaryHardPoints,
      secondaryMaxHardPoints: points.maxSecondaryHardPoints,
      keystoneUnlockRequirement: `主专精累计 ${points.awakeningUnlockHardPoints} 点开启觉醒。激活基石需要主专精 ${points.keystoneMinPrimaryPoints} 点、副专精 ${points.keystoneMinSecondaryPoints} 点，其中基石至少 ${points.keystoneMinColumnPoints} 点。`,
      transmutationBranchA: secList[0] ? `${secList[0].label.replace(/^副专精·/, '副修·')}：${secList[0].transmutationChannels.map((c) => c.label).join('、')}` : '副修元素转化方向一',
      transmutationBranchB: secList.slice(1).map((s) => `${s.label.replace(/^副专精·/, '副修·')}：${s.transmutationChannels.map((c) => c.label).join('、')}`).join(' ｜ ') || '副修元素转化方向二',
    },
  };
}

export const buildCampfireOrderedPairPreviewV3 = buildCampfireOrderedPairPreviewV4;
