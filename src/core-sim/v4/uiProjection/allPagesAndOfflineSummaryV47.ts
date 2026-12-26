/**
 * PerpetualDusk V4.7 · M06 All-Page Copy, 21-Mastery One-Line Playstyles, Normal/Expert Archive Boundaries,
 * Offline 4-Reason Split & Finalized Single-Source Combat Projections (`allPagesAndOfflineSummaryV47.ts`)
 * Pure zero-DOM module reading directly from frozen V4.7 kernel constants.
 */

import type { CharacterBuildSpecV4, MasteryIdV4 } from '../contracts/index.js';
import { LOGIC_FPS_V4 } from '../foundation/breakpoints.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
<<<<<<< ours
import { V47_TRIAL_CANDIDATES } from '../math/dotAndPersistentContractsV47.js';
import { getWaypointByIdV42 } from '../hostSession/waypointAndRealmCatalogV42.js';
=======
import { resolveAbyssalDominionFasterTickRatioV46 } from '../masteries/triMasteryStatusHelpersV46.js';
import { AILMENT_STEP_FRAMES_V4, type AilmentInstanceV4 } from '../math/ailments.js';
import {
  classifyAilmentOriginV47,
  computeAilmentEffectiveStandardDpsV47,
  V47_TRIAL_CANDIDATES,
} from '../math/dotAndPersistentContractsV47.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
>>>>>>> theirs
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../runtime/battleWorld.js';
import {
  buildWorldSharedDoTDpsContextV47,
  evaluate2BLTacticalStateV47,
  evaluate4BTacticalStateV47,
  is4BRendableBleedAilmentV47,
  resolveActiveWorldPostureV47,
  V47_2BL_CATALYSIS_TAU_SEC,
  V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED,
  V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC,
} from '../runtime/dotTacticsAndCatalysisV47.js';
import { advanceAilmentTickProgressV47, resolveSubEntityDamageAgainstEnemyV4 } from '../runtime/frameAilmentAndDefenseV43.js';
import type { SpeedTrackDiagnosticSummaryV44 } from './characterStaticDiagnosticsV44.js';

export const MASTERY_ONE_LINE_PLAYSTYLE_ZH_V47: Readonly<Record<MasteryIdV4, string>> = Object.freeze({
  '1A': '连锁雷光高频弹射清群，开启法力护盾分摊受击伤害。',
  '1B': '寒冰控场与陨火爆发交替循环，兼顾减速风筝与范围轰炸。',
  '2A': '统领骷髅与魔像构筑前排防线，后排号令集火稳步推进。',
  '2B': '左系叠毒后施放毒雾非消耗催化爆发，右系直接引爆遗骸清场，白骨护盾稳固护体。',
  '2C': '无召唤纯咒术体系，展开巫域叠加破抗与衰弱烙印并按充能引爆。',
  '3A': '维持恒温区间加速施法并驱动环绕星体脉冲，星门机动规避重击。',
  '3B': '积蓄炉温引爆奇点高额法术爆发，按耗热与耗蓝转化为厚实护盾。',
  '4A': '左右手双兵刃高频连斩攒怒旋风，依靠高招架率正面格斗。',
  '4B': '近战叠流血并在安全生命线上燃血裂斩兑现高额爆发，高血池与吸血支撑换血。',
  '4C': '重型兵刃蓄势震地触发高额物理余震，凭厚甲强韧硬撼精英。',
  '5A': '中场螺旋祝锤驻场穿透群怪，圣印回蓝与圣盾格挡攻守兼备。',
  '5B': '以盾牌重击底伤正面裁决并触发荆棘盾反，高护甲与高格挡稳如磐石。',
  '5C': '保留法力常驻多重神圣光环自动脉冲灼敌，溢出抗性转化为全局增伤与减伤。',
  '6A': '远距布设雷光哨卫或火焰诡雷阵地输出，独立机关部署速度安全控场。',
  '6B': '爪击攒聚三系真气球后以战靴踢击倾泻元素连段，高闪避灵活游斗。',
  '6C': '双刃施加毒血双异常并唤出暗影分身复刻直伤，闪避与招架折算减伤。',
  '7A': '远后排高敏捷弓弩齐射覆盖战道，猎物印记增幅暴击远程点杀。',
  '7B': '中距投掷飞刃飞斧回旋穿透多目标，边移边投兼顾风筝与爆发。',
  '8A': '飓风物理场与火山火焰场双域重叠脉冲轰炸，风甲吸收远程威胁。',
  '8B': '常驻狂狼疾爪吸血或巨熊厚甲拍击碎甲，变形高血池正面对抗。',
  '8C': '召唤狼熊鸦藤协同作战，按在场存活野兽总攻发动群兽奔袭并印记集火。',
});

export const HOST_CLASS_ROUTE_TO_MASTERY_V47: Readonly<Record<string, Readonly<Record<string, MasteryIdV4>>>> = Object.freeze({
  storm_sorcery: Object.freeze({ A: '1A', B: '1B' }),
  necrotic_artifice: Object.freeze({ A: '2A', B: '2B', C: '2C' }),
  horadric_arcanist: Object.freeze({ A: '3A', B: '3B' }),
  zealot_penitent: Object.freeze({ A: '4A', B: '4B', C: '4C' }),
  holy_crusader: Object.freeze({ A: '5A', B: '5B', C: '5C' }),
  shadow_assassin: Object.freeze({ A: '6A', B: '6B', C: '6C' }),
  valkyrie_ranger: Object.freeze({ A: '7A', B: '7B' }),
  primal_druid: Object.freeze({ A: '8A', B: '8B', C: '8C' }),
});

export interface MasteryPlaystyleRowV47 {
  readonly masteryId: MasteryIdV4;
  readonly routeCode: string;
  readonly masteryLabelZh: string;
  readonly oneLinePlaystyleZh: string;
  readonly isActiveRoute: boolean;
}

export function getSingleMasteryPlaystyleOneLinerV47(masteryId: MasteryIdV4): {
  readonly masteryId: MasteryIdV4;
  readonly classLabelZh: string;
  readonly masteryLabelZh: string;
  readonly oneLinePlaystyleZh: string;
} {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === masteryId);
  const cls = pm ? V4_STATIC_REGISTRY_BUNDLE.classes.find((c) => c.classId === pm.classId) : undefined;
  return {
    masteryId,
    classLabelZh: cls?.label ?? '',
    masteryLabelZh: pm?.label ?? masteryId,
    oneLinePlaystyleZh: MASTERY_ONE_LINE_PLAYSTYLE_ZH_V47[masteryId] ?? '',
  };
}

export function getClassMasteriesPlaystyleRowsV47(
  hostClassKey: string,
  activeRouteCode = 'A',
): readonly MasteryPlaystyleRowV47[] {
  const map = HOST_CLASS_ROUTE_TO_MASTERY_V47[hostClassKey] ?? HOST_CLASS_ROUTE_TO_MASTERY_V47.storm_sorcery;
  return Object.entries(map).map(([rc, mId]) => {
    const info = getSingleMasteryPlaystyleOneLinerV47(mId);
    return {
      masteryId: mId,
      routeCode: rc,
      masteryLabelZh: info.masteryLabelZh,
      oneLinePlaystyleZh: info.oneLinePlaystyleZh,
      isActiveRoute: rc === activeRouteCode,
    };
  });
}

export type ArchiveLifecycleStateKindV47 =
  | 'import_overwrite'
  | 'lease_readonly'
  | 'crash_recovery'
  | 'slot_delete'
  | 'expert_permadeath';

export interface ArchiveLifecycleDescriptorV47 {
  readonly kind: ArchiveLifecycleStateKindV47;
  readonly badgeZh: string;
  readonly ruleZh: string;
}

export const ARCHIVE_DOMAIN_BOUNDARY_HEADLINE_ZH_V47 =
  '普通模式与专家模式资产完全隔离。同域共享公共仓库（500 件）与圣杯图鉴；角色钱包中的金币、材料、符文与宝石不共享。';

export const ARCHIVE_LIFECYCLE_STATES_V47: readonly ArchiveLifecycleDescriptorV47[] = Object.freeze([
  {
    kind: 'import_overwrite',
    badgeZh: '导入覆盖',
    ruleZh: '先核验存档码摘要与版本；本地存在冲突进度时需确认或拒绝覆盖，校验失败时原档零改动。',
  },
  {
    kind: 'lease_readonly',
    badgeZh: '不可写 / 双标签接管',
    ruleZh: '同一时刻仅单个活跃标签页持有写锁；非持锁页自动停表只读，点击接管会先排空原页在途落盘再移交写权。',
  },
  {
    kind: 'crash_recovery',
    badgeZh: '中断恢复',
    ruleZh: '页面刷新或异常重进后，按已提交水位恢复当前秘境波次或剩余离线批次，不回满血、不重抽掉落、不重复扣票。',
  },
  {
    kind: 'slot_delete',
    badgeZh: '主动删档',
    ruleZh: '篝火确认删除后，角色随身装备与钱包一并删除，不会自动入库。删除同域最后一个角色会清空该域仓库与圣杯；删除全档最后一个角色会重置全部存档。',
  },
  {
    kind: 'expert_permadeath',
    badgeZh: '专家永久死亡',
    ruleZh: '专家角色阵亡后永久封存，不可复活。随身装备与个人钱包不由新角色继承；同域公共仓库与圣杯图鉴仍可共享。',
  },
]);

export type OfflineDiagnosisCategoryV47 =
  | 'unqualified'
  | 'frozen'
  | 'source_non_producing'
  | 'rng_zero_drop';

export interface OfflineReasonCardV47 {
  readonly category: OfflineDiagnosisCategoryV47;
  readonly titleZh: string;
  readonly active: boolean;
  readonly statusTagZh: string;
  readonly detailZh: string;
}

export interface OfflineFourReasonDiagnosisV47 {
  readonly primaryCategory: OfflineDiagnosisCategoryV47 | 'none';
  readonly cards: readonly OfflineReasonCardV47[];
}

export function evaluateOfflineFourReasonDiagnosisV47(params: {
  readonly qualificationStatus: 'locked' | 'verifying' | 'unlocked' | 'reverify_build_changed' | 'reverify_defeat';
  readonly completedRounds: number;
  readonly reverifyCompletedWaves: number;
  readonly difficulty: string;
  readonly isWaypointTrack: boolean;
  readonly isHeroFallenExpert: boolean;
  readonly isDefeatHold: boolean;
  readonly hasActiveRealmEncounter: boolean;
  readonly isStorageFull: boolean;
  readonly hasWriteLease: boolean;
  readonly lastSettledWaves: number;
  readonly lastRareOrUniqueDrops: number | null;
  readonly waypointId?: string;
  readonly includesFinalWave?: boolean;
  readonly frozenSource?: boolean;
  readonly liveWaypointTrack?: boolean;
  readonly pending?: boolean;
}): OfflineFourReasonDiagnosisV47 {
  const qualUnlocked = params.qualificationStatus === 'unlocked';
  const freezeReasons: string[] = [];
  if (!params.hasWriteLease) freezeReasons.push('当前标签页未持有写锁（只读待机）');
  if (params.isHeroFallenExpert) freezeReasons.push('专家角色已永久陨落封存');
  if (params.isDefeatHold) freezeReasons.push('战败返营待整备，需重返节点或路点');
  if (params.hasActiveRealmEncounter) freezeReasons.push('终局特殊秘境进行中（秘境仅在线推进，期间常规离线暂停）');
  if (params.isStorageFull) freezeReasons.push('共享仓库已满（500 件上限），请先清理仓库');
  const isFrozen = freezeReasons.length > 0;
  const liveWaypoint = params.liveWaypointTrack ?? params.isWaypointTrack;
  const qualDetail = params.pending ? '待结算批次沿用离开时已验证的来源，不按当前构筑重新判定。'
    : !liveWaypoint ? `远征按难度、区域、掉落等级、首领与人数匹配实测样本，${qualUnlocked ? '已匹配' : '请先在线完成匹配的波次'}。`
    : qualUnlocked
    ? '当前路点已完成连续 3 轮（15 波）在线验证，离线按最近完整 5 波真实采样结算。'
    : params.qualificationStatus === 'reverify_build_changed'
      ? `构筑或装备已变更，需在当前路点在线复验 1 轮（已完成 ${params.reverifyCompletedWaves}/5 波）；仅解锁路点不等同离线资格。`
      : params.qualificationStatus === 'reverify_defeat'
        ? `上次在该路点战败，需在线稳定复验 1 轮（已完成 ${params.reverifyCompletedWaves}/5 波）恢复资格。`
        : `需在同一路点与难度下连续完成 3 轮共 15 波（当前 ${params.completedRounds}/3 轮），采样只取最近完整 5 波；解锁路点不等同离线资格。`;

  const wp = params.waypointId && getWaypointByIdV42(params.waypointId);
  const act = wp?.boss?.actBossNum;
  const hell = params.difficulty === 'hell' || params.difficulty === 'torment';
  const material = !params.isWaypointTrack || params.includesFinalWave === false ? null
    : hell && act ? (act <= 2 ? '渊瘴凝粹' : '冥河咒印')
    : params.difficulty === 'nightmare' && act === 5 ? '渊瘴凝粹' : null;
  const nonProducingActive = !material && !(params.isWaypointTrack && !params.waypointId && hell);
  const source = `${params.frozenSource ? '离开时' : '当前'}${params.isWaypointTrack ? wp?.name ?? '路点' : '远征'}`;
  const nonProducingDetail = `${source}：${material ? `尾波可产出${material}` : '仅噩梦巴尔与地狱各幕首领路点尾波可产出专精材料'}。远征首领、高危精英和恐怖地带的专精材料仅限在线。`;
  const count = params.lastRareOrUniqueDrops;
  const known = params.lastSettledWaves > 0 && Number.isSafeInteger(count) && count >= 0;
  const rngZeroActive = known && count === 0 && qualUnlocked && !isFrozen && !nonProducingActive;
  const rngDetail = known
    ? `最近结算 ${params.lastSettledWaves} 波，专精材料、暗金装备与圣物净增 ${count}。${rngZeroActive ? '符合来源条件也可能随机未掉落。' : ''}`
    : '暂无可核对的结算增量，不能判定随机未掉落。';
  const primaryCategory = isFrozen ? 'frozen' : !qualUnlocked ? 'unqualified'
    : nonProducingActive ? 'source_non_producing' : rngZeroActive ? 'rng_zero_drop' : 'none';

  return {
    primaryCategory,
    cards: [
      {
        category: 'unqualified',
        titleZh: '① 未取得资格',
        active: !qualUnlocked,
        statusTagZh: params.pending ? '历史来源已验证' : qualUnlocked ? (liveWaypoint ? '已达标（15波已验）' : '远征样本匹配') : '待在线验证',
        detailZh: qualDetail,
      },
      {
        category: 'frozen',
        titleZh: '② 收益冻结',
        active: isFrozen,
        statusTagZh: isFrozen ? '当前已冻结' : '运行正常',
        detailZh: isFrozen ? freezeReasons.join('；') + '。' : '未发现当前离线冻结条件。',
      },
      {
        category: 'source_non_producing',
        titleZh: '③ 来源不产出',
        active: nonProducingActive,
        statusTagZh: isNormal ? '普通难度无高阶咒印' : isNightmare ? '噩梦无冥河咒印' : '仅特殊首领限在线',
        statusTagZh: nonProducingActive ? '来源不产专精材料' : '路点尾波来源',
      },
      {
        category: 'rng_zero_drop',
        titleZh: '④ 随机未掉落',
        active: rngZeroActive,
        statusTagZh: rngZeroActive ? '本批随机 0 稀有' : known ? '实测增量' : '掉落未知',
        detailZh: rngDetail,
      },
    ],
  };
}

export function formatOfflineClaimOutcomeBannerV47(params: {
  readonly stopReason: string;
  readonly settledBatches: number;
  readonly totalBatches: number;
  readonly settledSec: number;
  readonly remainingSec: number;
  readonly wavesSettled: number;
  readonly xpGained: number;
  readonly lootChecks: number;
  readonly errorCode?: string;
  readonly sealed?: boolean;
}): {
  readonly kind: 'claimed_complete' | 'pending_full_stash' | 'sealed_full_stash' | 'claim_failed';
  readonly toastMessageZh: string;
  readonly toastTone: 'gold' | 'warn' | 'error';
  readonly reportHtmlZh: string;
} {
  if (params.stopReason === 'completed' && !params.errorCode && params.remainingSec === 0) {
    const hrs = (params.settledSec / 3600).toFixed(2);
    return {
      kind: 'claimed_complete',
      toastMessageZh: `离线收益已领取：共结算 ${params.wavesSettled} 波（${hrs} 小时）。`,
      toastTone: 'gold',
      reportHtmlZh: `<div data-v47-offline-outcome="claimed_complete" class="p-3 rounded bg-stone-950 border border-emerald-600/65 text-xs mono-num space-y-1">
        <div class="font-bold text-emerald-200">✓ 离线收益已完整核销（${hrs} 小时 · ${params.wavesSettled} 波 · ${params.settledBatches}/${params.totalBatches} 批）</div>
        <div class="text-stone-300">累计经验 +${Math.round(params.xpGained).toLocaleString()} · 掉落检定 ${params.lootChecks} 次</div>
      </div>`,
    };
  }
  if (params.stopReason === 'stash_full') {
    const pending = params.remainingSec > 0;
    const kind = pending ? 'pending_full_stash' : 'sealed_full_stash';
    const detail = pending ? `满仓待领：仍有 ${params.remainingSec} 秒待结算，请先清理共享仓库。`
      : '满仓停止：本次离线已封存，未结算部分不再补发。清理共享仓库后可重新出征。';
    return {
      kind, toastMessageZh: detail, toastTone: 'warn',
      reportHtmlZh: `<div data-v47-offline-outcome="${kind}" class="p-3 rounded bg-amber-950/45 border border-amber-500/80 text-xs">⚠ ${detail}本次结算 ${params.settledSec} 秒（${params.wavesSettled} 波）。</div>`,
    };
  }
  const reasonZh = params.stopReason === 'lease_revoked' ? '当前标签页写权已转移或未持锁'
    : params.stopReason === 'qualification_required' ? '当前路点缺少离开时的采样快照'
    : params.errorCode === 'HOST_FLUSH_FAILED' ? '角色进度保存失败，请重新加载核对已提交进度'
    : params.stopReason === 'batch_limit' || params.stopReason === 'completed' ? '仍有待结算时长'
    : params.sealed ? '异常离线计划已封存，未结算部分不再补发' : '存储或事务中断，请重新加载核对';
  return {
    kind: 'claim_failed',
    toastMessageZh: `离线结算未完成：${reasonZh}。`,
    toastTone: 'warn',
    reportHtmlZh: `<div data-v47-offline-outcome="claim_failed" class="p-3 rounded bg-rose-950/45 border border-rose-500/80 text-xs">
      <div class="font-bold text-rose-200">⛔ 离线结算未完成：${reasonZh}。</div>
      <div>本次已提交 ${params.wavesSettled} 波（${params.settledSec} 秒），当前显示剩余 ${params.remainingSec} 秒。</div>
  };
}

export interface FinalizedCombatCopyV47 {
  readonly actionDurationSecZh: string;
  readonly nextTierDeltaSecZh: string;
  readonly technicalFramesDetailZh: string;
  readonly speedVsDotRuleZh: string;
  readonly masteryMechanismNoteZh: string | null;
}

export function projectFinalizedCombatCopyV47(params: {
  readonly build: CharacterBuildSpecV4;
  readonly speed: SpeedTrackDiagnosticSummaryV44;
}): FinalizedCombatCopyV47 {
  const { build, speed } = params;
  const curSec = Number((speed.currentFrames / LOGIC_FPS_V4).toFixed(2));
  const actionDurationSecZh = `${curSec} 秒`;
  const nextSec = Number((Math.max(4, speed.currentFrames - 1) / LOGIC_FPS_V4).toFixed(2));
  const stepSavedSec = Number(((speed.currentFrames - Math.max(4, speed.currentFrames - 1)) / LOGIC_FPS_V4).toFixed(2));
  const speedDomainNameZh = speed.baseKind === 'S'
    ? '施法速度'
    : build.primaryMasteryId === '6A'
      ? '机关部署速度'
      : '攻击速度';
  const nextTierDeltaSecZh = speed.deltaToNextPct !== null
    ? `再提升 +${speed.deltaToNextPct}% ${speedDomainNameZh}，单次动作缩短 ${stepSavedSec} 秒（至 ${nextSec} 秒）`
    : `已达 ${speedDomainNameZh}最高极速档（${curSec} 秒）`;
  const technicalFramesDetailZh = speed.deltaToNextPct !== null
    ? `当前 ${speedDomainNameZh} +${Math.round(speed.currentSpeedPct)}% → ${speed.currentFrames} 帧（25 帧 = 1 秒），下一档需再 +${speed.deltaToNextPct}% 至 ${speed.currentFrames - 1} 帧`
    : `当前 ${speedDomainNameZh} +${Math.round(speed.currentSpeedPct)}% → 极速 ${speed.currentFrames} 帧（25 帧 = 1 秒）`;

  const mId = build.primaryMasteryId;
  const br = build.branchChoice;
  let speedVsDotRuleZh = `${speedDomainNameZh}缩短每次出手耗时，不改变固定每 0.20 秒（5 帧）一次的持续异常跳伤间隔。`;
  let masteryMechanismNoteZh: string | null = null;

  if (mId === '2B' && br === 'L') {
    const pCfg = V47_TRIAL_CANDIDATES.plague2BL;
    speedVsDotRuleZh = '施法速度提高施毒和催化频率，不加快毒素跳伤。';
    const contagionNote = V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED ? '；击败目标触发单次余毒传染' : '';
    masteryMechanismNoteZh =
      `主目标最多维持 ${pCfg.maxPrimaryStacksPerEnemy} 层瘟毒（邻近最多 ${pCfg.maxNeighborStacksPerEnemy} 层）；主攻毒雾每次读取最多 ${pCfg.maxCatalysisReadStacks} 层瘟毒、按 ${V47_2BL_CATALYSIS_TAU_SEC.toFixed(1)} 秒等效窗口额外结算毒伤且不缩短剩余持续时间，邻近最多 ${pCfg.splashMaxNeighbors} 名敌人分摊 ${Math.round(pCfg.splashTotalShareRatio * 100)}% 溅射${contagionNote}。`;
  } else if (mId === '2B') {
    speedVsDotRuleZh = '施法速度提高施毒与遗骸引爆频率，不加快毒素跳伤。';
    masteryMechanismNoteZh = '主攻直接消耗遗骸造成范围毒伤，无需先铺满毒层。';
  } else if (mId === '4B') {
    const bCfg = V47_TRIAL_CANDIDATES.boilingBlood4B;
    const floorTable = br === 'R' ? bCfg.safeFloorByBranchAndPosture.R : bCfg.safeFloorByBranchAndPosture.L;
    const has2BSec = build.secondary.kind === 'dual_class' && build.secondary.secondaryMasteryId === '2B' && build.secondaryPoints.k >= 1;
    speedVsDotRuleZh = '攻击速度提高渴血猛攻和舍身裂斩频率，不加快流血跳伤。';
    masteryMechanismNoteZh =
      `单目标流血上限 ${bCfg.maxPrimaryBleedStacks} 层；预测命中时目标仍有至少 ${(bCfg.minPredictedBleedRemainingFrames / LOGIC_FPS_V4).toFixed(1)} 秒流血，且支付当前生命 ${8}%（至少 10 点）后生命严格高于安全线（速刷 ${Math.round(floorTable.speed * 100)}% / 均衡 ${Math.round(floorTable.balanced * 100)}% / 稳健 ${Math.round(floorTable.survival * 100)}%）才会施放舍身裂斩兑现 60% 剩余流血${has2BSec ? `，并同步催化最多 ${bCfg.maxSepticPoisonStacks} 层败血毒（${V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC.toFixed(2)} 秒窗口）` : ''}。`;
  }

  return {
    actionDurationSecZh,
    nextTierDeltaSecZh,
    technicalFramesDetailZh,
    speedVsDotRuleZh,
    masteryMechanismNoteZh,
  };
}

export interface LiveEnemyAilmentSummaryV47 {
  readonly enemyId: string;
  readonly plagueStacks: number;
  readonly bleedStacks: number;
  readonly otherDotStacks: number;
  readonly totalRemainingDamageEst: number;
  readonly nextTickSec: number | null;
  readonly estimatedEndSec: number | null;
  readonly isExpiringSoon: boolean;
  readonly plagueExpiringSoon: boolean;
  readonly bleedExpiringSoon: boolean;
  readonly isReadyForCatalysisOrRend: boolean;
}

function projectDotTimingV47(
  world: SimBattleWorldV4, enemy: SimEnemyEntityV4, pools: EvaluatedSkillPoolsV4, ail: AilmentInstanceV4,
): { next: number; end: number } {
  const step = AILMENT_STEP_FRAMES_V4;
  const ticks = Math.ceil(ail.remainingFrames / step);
  const poisonPct = world.hero.combatEffects?.poisonFasterTickPct ?? 0;
  const domain = resolveAbyssalDominionFasterTickRatioV46(world, pools, enemy) > 0 ? { ...world } : null;
  const progress = ail.tickProgress ?? world.frame % step;
  if (!domain && (ail.element !== 'poison' || !poisonPct)) {
    return { next: Math.ceil(step - progress), end: Math.ceil(ticks * step - progress) };
  }

  // Preserve fractional carry and the domain's exclusive end frame without replaying combat.
  let carry = progress;
  let next = 0;
  let remaining = ticks;
  for (let f = 1; f <= ticks * step; f++) {
    if (domain) domain.frame = world.frame + f;
    const fasterU = domain ? resolveAbyssalDominionFasterTickRatioV46(domain, pools, enemy) : 0;
    carry = advanceAilmentTickProgressV47(world.frame + f, carry, ail.element, poisonPct, fasterU);
    if (carry < step) continue;
    if (!next) next = f;
    const due = Math.floor(carry / step);
    remaining -= due;
    if (remaining <= 0) return { next, end: f };
    carry -= due * step;
  }
  return { next, end: ticks * step };
}

export function projectLiveEnemyDotBreakdownV47(
  world: SimBattleWorldV4 | null | undefined,
  enemyId: string,
): LiveEnemyAilmentSummaryV47 | null {
  if (!world) return null;
  const enemy = world.enemies.find((e) => e.id === enemyId && e.life > 0);
  if (!enemy?.ailments.length) return null;
  const active = enemy.ailments.filter((a) => a.remainingFrames > 0 && a.unamplifiedBasePerSec > 0);
  if (!active.length) return null;

  const pools = evaluateSkillPoolsV4(world.build, world.hero.softSkills);
  // The mitigation kernel already applies target vulnerability.
  const context = buildWorldSharedDoTDpsContextV47(world, pools, enemy, false);
  let plagueStacks = 0;
  let bleedStacks = 0;
  let plagueEnd = 0;
  let bleedEnd = 0;
  let totalRemEst = 0;
  let minFramesToTick = Infinity;
  let maxRemFrames = 0;
  for (const ail of active) {
    const { next, end } = projectDotTimingV47(world, enemy, pools, ail);
    minFramesToTick = Math.min(minFramesToTick, next);
    maxRemFrames = Math.max(maxRemFrames, end);
    const origin = classifyAilmentOriginV47(ail);
    if (origin === 'plague_primary' || origin === 'plague_neighbor') {
      plagueStacks++;
      plagueEnd = Math.max(plagueEnd, end);
    } else if (is4BRendableBleedAilmentV47(ail)) {
      bleedStacks++;
      bleedEnd = Math.max(bleedEnd, end);
    }
    const raw = computeAilmentEffectiveStandardDpsV47(ail, context) * (ail.remainingFrames / LOGIC_FPS_V4);
    totalRemEst += resolveSubEntityDamageAgainstEnemyV4(world, enemy, raw, ail.element, world.hero.sourcePenetration, true);
  }

  const posture = resolveActiveWorldPostureV47(world);
  const focused = { ...world, enemies: [enemy] };
  const ready = (world.build.primaryMasteryId === '2B' && pools.activeBranch === 'L' && plagueStacks > 0
    && evaluate2BLTacticalStateV47(focused, pools, posture).readyForCatalysis)
    || (world.build.primaryMasteryId === '4B' && bleedStacks > 0
      && evaluate4BTacticalStateV47(focused, pools, posture).readyToSelectQ);
  const expiring = (frames: number) => frames > 0 && frames < 35;
  return {
    enemyId,
    plagueStacks,
    bleedStacks,
    otherDotStacks: active.length - plagueStacks - bleedStacks,
    totalRemainingDamageEst: Math.round(totalRemEst),
    nextTickSec: Number((minFramesToTick / LOGIC_FPS_V4).toFixed(2)),
    estimatedEndSec: Number((maxRemFrames / LOGIC_FPS_V4).toFixed(1)),
    isExpiringSoon: expiring(maxRemFrames),
    plagueExpiringSoon: expiring(plagueEnd),
    bleedExpiringSoon: expiring(bleedEnd),
    isReadyForCatalysisOrRend: ready,
  };
}
