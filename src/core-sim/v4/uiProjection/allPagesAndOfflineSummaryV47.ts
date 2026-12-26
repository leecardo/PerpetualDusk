/**
 * PerpetualDusk V4.7 · M06 All-Page Copy, 21-Mastery One-Line Playstyles, Normal/Expert Archive Boundaries,
 * Offline 4-Reason Split & Finalized Single-Source Combat Projections (`allPagesAndOfflineSummaryV47.ts`)
 * Pure zero-DOM module reading directly from frozen V4.7 kernel constants.
 */

import {
  ELEMENT_INDEX_V4,
  type CharacterBuildSpecV4,
  type MasteryIdV4,
} from '../contracts/index.js';
import { LOGIC_FPS_V4 } from '../foundation/breakpoints.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { V47_TRIAL_CANDIDATES } from '../math/dotAndPersistentContractsV47.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../runtime/battleWorld.js';
import {
  V47_2BL_CATALYSIS_TAU_SEC,
  V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED,
  V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC,
} from '../runtime/dotTacticsAndCatalysisV47.js';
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
  '普通模式与专家模式资产完全隔离：双方各自拥有独立的公共仓库（各 500 件）、金币、12 类材料、符文、宝石与圣杯图鉴，双域零互通。';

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
    ruleZh: '双击删除单个角色仅移除该角色槽位，随身装备自动归还同域公共仓库；清空当前域或整库需独立二次确认。',
  },
  {
    kind: 'expert_permadeath',
    badgeZh: '专家永久死亡',
    ruleZh: '专家角色阵亡后永久封存英灵殿、随身穿戴装备一并冻结不可复活，但专家域公共仓库、通货与圣杯完整保留供新角色继承。',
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
  readonly primaryCategory: OfflineDiagnosisCategoryV47;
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
  readonly lastRareOrUniqueDrops: number;
}): OfflineFourReasonDiagnosisV47 {
  const qualUnlocked = params.qualificationStatus === 'unlocked';
  const freezeReasons: string[] = [];
  if (!params.hasWriteLease) freezeReasons.push('当前标签页未持有写锁（只读待机）');
  if (params.isHeroFallenExpert) freezeReasons.push('专家角色已永久陨落封存');
  if (params.isDefeatHold) freezeReasons.push('战败返营待整备，需重返节点或路点');
  if (params.hasActiveRealmEncounter) freezeReasons.push('终局特殊秘境进行中（秘境仅在线推进，期间常规离线暂停）');
  if (params.isStorageFull) freezeReasons.push('共享仓库或随身行囊已满（500 件上限），挂机与领奖已暂停');
  const isFrozen = freezeReasons.length > 0;

  const isNormal = params.difficulty === 'normal';
  const isNightmare = params.difficulty === 'nightmare';
  const nonProducingActive = isNormal || isNightmare || !params.isWaypointTrack;

  const qualDetail = qualUnlocked
    ? '当前路点已完成连续 3 轮（15 波）在线验证，离线按最近完整 5 波真实采样结算。'
    : params.qualificationStatus === 'reverify_build_changed'
      ? `构筑或装备已变更，需在当前路点在线复验 1 轮（已完成 ${params.reverifyCompletedWaves}/5 波）；仅解锁路点不等同离线资格。`
      : params.qualificationStatus === 'reverify_defeat'
        ? `上次在该路点战败，需在线稳定复验 1 轮（已完成 ${params.reverifyCompletedWaves}/5 波）恢复资格。`
        : `需在同一路点与难度下连续完成 3 轮共 15 波（当前 ${params.completedRounds}/3 轮），采样只取最近完整 5 波；解锁路点不等同离线资格。`;

  const nonProducingDetail = isNormal
    ? '当前为普通难度：不产出渊瘴凝粹与冥河咒印；远征幕首领、地狱高危精英、恐怖地带加成与特殊秘境均为仅在线挑战来源。'
    : isNightmare
      ? '当前为噩梦难度：路点仅低概率产出渊瘴凝粹，不产出冥河咒印（需地狱难度）；幕首领与特殊秘境加成为仅在线来源。'
      : '地狱路点具备渊瘴凝粹与冥河咒印基础产出资格，但远征幕首领、恐怖地带加成与红门/顶峰秘境保底仍仅限在线挑战。';

  const rngZeroActive = qualUnlocked && !isFrozen && params.lastSettledWaves > 0 && params.lastRareOrUniqueDrops <= 0 && !isNormal;
  const rngDetail = rngZeroActive
    ? `最近已结算 ${params.lastSettledWaves} 波且来源具备产出资格，未出专精稀有材料或暗金圣物属于正常随机未掉落，并非资格锁定或结算异常。`
    : '当资格已解锁、未冻结且难度匹配时，单次结算未出高阶材料或暗金属于正常概率波动，可通过累计更多完整波次平滑期望。';

  const primaryCategory: OfflineDiagnosisCategoryV47 = isFrozen
    ? 'frozen'
    : !qualUnlocked
      ? 'unqualified'
      : isNormal
        ? 'source_non_producing'
        : 'rng_zero_drop';

  return {
    primaryCategory,
    cards: [
      {
        category: 'unqualified',
        titleZh: '① 未取得资格',
        active: !qualUnlocked,
        statusTagZh: qualUnlocked ? '已达标（15波已验）' : '待在线验证',
        detailZh: qualDetail,
      },
      {
        category: 'frozen',
        titleZh: '② 收益冻结',
        active: isFrozen,
        statusTagZh: isFrozen ? '当前已冻结' : '运行正常',
        detailZh: isFrozen ? freezeReasons.join('；') + '。' : '当前写锁有效、角色存活且背包与共享仓库均有空余容量，离线累计未被冻结。',
      },
      {
        category: 'source_non_producing',
        titleZh: '③ 来源不产出',
        active: nonProducingActive,
        statusTagZh: isNormal ? '普通难度无高阶咒印' : isNightmare ? '噩梦无冥河咒印' : '仅特殊首领限在线',
        detailZh: nonProducingDetail,
      },
      {
        category: 'rng_zero_drop',
        titleZh: '④ 随机未掉落',
        active: rngZeroActive,
        statusTagZh: rngZeroActive ? '本批随机 0 稀有' : '概率说明',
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
}): {
  readonly kind: 'claimed_complete' | 'pending_full_stash' | 'claim_failed';
  readonly toastMessageZh: string;
  readonly toastTone: 'gold' | 'warn' | 'error';
  readonly reportHtmlZh: string;
} {
  if (params.stopReason === 'completed' && params.remainingSec <= 0) {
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
    const partial = params.settledBatches > 0
      ? `仅核销前 ${params.settledBatches}/${params.totalBatches} 批（${params.settledSec} 秒），未领时长 ${params.remainingSec} 秒原样保留；`
      : `全部待领时长 ${params.remainingSec} 秒原样保留，未作任何核销；`;
    return {
      kind: 'pending_full_stash',
      toastMessageZh: `满仓待领：背包或共享仓库已满（500件上限），剩余 ${params.remainingSec} 秒未领取，请先清理空间。`,
      toastTone: 'warn',
      reportHtmlZh: `<div data-v47-offline-outcome="pending_full_stash" class="p-3 rounded bg-amber-950/45 border border-amber-500/80 text-xs space-y-1">
        <div class="font-bold text-amber-200">⚠ 满仓待领（未完成领取 · 共享仓库或随身行囊已达容量上限）</div>
        <div class="text-amber-100/90 mono-num">${partial}腾出背包与共享仓库空位后可继续领取。</div>
      </div>`,
    };
  }
  const reasonZh = params.stopReason === 'lease_revoked'
    ? '当前标签页写权已转移或未持锁'
    : params.stopReason === 'qualification_required'
      ? '当前路点尚未建立离线采样快照（需在线完成资格验证）'
      : `存储或事务中断（${params.errorCode ?? params.stopReason}）`;
  return {
    kind: 'claim_failed',
    toastMessageZh: `离线结算未完成：${reasonZh}，未核销时长 ${params.remainingSec} 秒已保留。`,
    toastTone: 'warn',
    reportHtmlZh: `<div data-v47-offline-outcome="claim_failed" class="p-3 rounded bg-rose-950/45 border border-rose-500/80 text-xs space-y-1">
      <div class="font-bold text-rose-200">⛔ 离线结算失败 / 未核销（${reasonZh}）</div>
      <div class="text-rose-100/90 mono-num">已完成 ${params.settledBatches}/${params.totalBatches} 批（${params.settledSec} 秒），剩余 ${params.remainingSec} 秒已安全保留，恢复条件后重试不会重复或丢失。</div>
    </div>`,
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
  readonly isReadyForCatalysisOrRend: boolean;
}

export function projectLiveEnemyDotBreakdownV47(
  world: SimBattleWorldV4 | null | undefined,
  enemyId: string,
): LiveEnemyAilmentSummaryV47 | null {
  if (!world) return null;
  const enemy: SimEnemyEntityV4 | undefined = world.enemies.find((e) => e.id === enemyId && e.life > 0);
  if (!enemy || !enemy.ailments || enemy.ailments.length === 0) return null;
  const active = enemy.ailments.filter((a) => a.remainingFrames > 0 && a.unamplifiedBasePerSec > 0);
  if (active.length === 0) return null;

  let plagueStacks = 0;
  let bleedStacks = 0;
  let otherDotStacks = 0;
  let totalRemEst = 0;
  let minFramesToTick = 99;
  let maxRemFrames = 0;

  const gearMag = 1 + (world.hero.combatEffects?.ailmentMagnitudePct ?? 0) / 100;
  for (const ail of active) {
    if (ail.instanceId.startsWith('plague_') || ail.instanceId.startsWith('septic_') || ail.element === 'poison') {
      plagueStacks += 1;
    } else if (ail.instanceId.startsWith('bleed_') || ail.element === 'phys') {
      bleedStacks += 1;
    } else {
      otherDotStacks += 1;
    }
    const elemIdx = ELEMENT_INDEX_V4[ail.element];
    const elemDotMult = 1 + Math.max(0, world.hero.globalIncByElement?.[elemIdx] ?? 0) * 0.60;
    const pen = world.hero.sourcePenetration?.[elemIdx] ?? 0;
    const rawRes = enemy.resistances?.[elemIdx] ?? 0;
    const effRes = Math.max(-100, Math.min(95, rawRes - pen * 100));
    const resMult = Math.max(0.05, 1 - effRes / 100);
    const dps = ail.unamplifiedBasePerSec * (ail.dotMultiplier ?? 1) * gearMag * elemDotMult * resMult;
    totalRemEst += dps * (ail.remainingFrames / LOGIC_FPS_V4);

    const prog = typeof ail.tickProgress === 'number' ? ail.tickProgress : ((world.frame - 1) % 5);
    const framesToNext = Math.max(1, Math.min(5, Math.ceil(5 - (prog % 5))));
    if (framesToNext < minFramesToTick) minFramesToTick = framesToNext;
    if (ail.remainingFrames > maxRemFrames) maxRemFrames = ail.remainingFrames;
  }

  const readyMinFrames = plagueStacks > 0
    ? V47_TRIAL_CANDIDATES.plague2BL.minPredictedRemainingFrames
    : V47_TRIAL_CANDIDATES.boilingBlood4B.minPredictedBleedRemainingFrames;
  const readyMinStacks = plagueStacks > 0
    ? V47_TRIAL_CANDIDATES.plague2BL.minReadyStacksByPosture.speed
    : V47_TRIAL_CANDIDATES.boilingBlood4B.minReadyBleedStacksByPosture.speed;
  const dominantStacks = Math.max(plagueStacks, bleedStacks);

  return {
    enemyId,
    plagueStacks,
    bleedStacks,
    otherDotStacks,
    totalRemainingDamageEst: Math.max(1, Math.round(totalRemEst)),
    nextTickSec: Number((minFramesToTick / LOGIC_FPS_V4).toFixed(2)),
    estimatedEndSec: Number((maxRemFrames / LOGIC_FPS_V4).toFixed(1)),
    isExpiringSoon: maxRemFrames > 0 && maxRemFrames < 35,
    isReadyForCatalysisOrRend: dominantStacks >= readyMinStacks && maxRemFrames >= readyMinFrames,
  };
}
