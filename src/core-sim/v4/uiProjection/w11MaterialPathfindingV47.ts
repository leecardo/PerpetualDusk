/**
 * PerpetualDusk V4.7fix · M05/FIX-16 Per-Waypoint W11 Material Pathfinding & Mutex Diagnosis
 * (`src/core-sim/v4/uiProjection/w11MaterialPathfindingV47.ts`)
 * Pure zero-DOM evaluator checking real act-boss waypoint unlocks and 15-wave offline qualification.
 */

import type { EquipmentInstanceV41 } from '../contracts/index.js';
import { WAYPOINT_HUNT_ZONES_V42 } from '../hostSession/waypointCatalogDataV42.js';
import type { AffixFamilyDefinitionV41 } from '../itemization/affixesLocalAndCoreV41.js';
import { getAffixFamilyByIdV41 } from '../itemization/affixesMasteryAndConvV41.js';
import { areAffixFamiliesMutexConflictingV46 } from '../itemization/affixesThreatAndTriMasteryV46.js';
import type { V41SessionState } from '../itemization/intentPlannerV41.js';
import type { W11DirectForgeQuoteV46, W11ForgePoolKindV46 } from '../itemization/workshopDirectForgeW11V46.js';
import { diagnoseDirectForgeWalletDeficitV47 } from './terminologyAndRulesV47.js';

export function findConflictingAffixOnItemV47(
  item: EquipmentInstanceV41,
  targetFam: AffixFamilyDefinitionV41 | undefined,
): AffixFamilyDefinitionV41 | null {
  if (!targetFam) return null;
  for (const rolled of item.affixes) {
    const exFam = getAffixFamilyByIdV41(rolled.affixId);
    if (exFam && areAffixFamiliesMutexConflictingV46(exFam, targetFam)) return exFam;
  }
  return null;
}

export interface W11MaterialSourceLineV47 {
  readonly sourceId: string;
  readonly waypointId?: string | null;
  readonly titleZh: string;
  readonly difficultyZh: string;
  readonly onlineRuleZh: string;
  readonly unlockedNow: boolean;
  readonly offlineQualifiedNow?: boolean;
  readonly prerequisiteGoalZh: string | null;
}

export interface W11MaterialDeficitDetailV47 {
  readonly key: 'miasmaEssence' | 'stygianSigil' | 'forgeShards' | 'dust' | 'gold';
  readonly labelZh: string;
  readonly have: number;
  readonly need: number;
  readonly missing: number;
  readonly minDifficultyZh: string;
  readonly onlineRestrictionZh: string;
  readonly sources: readonly W11MaterialSourceLineV47[];
}

export interface W11PathfindingDiagnosisV47 {
  readonly kind: 'ready' | 'redirect_w01' | 'mutex_conflict' | 'other_item_block' | 'material_deficit';
  readonly headlineZh: string;
  readonly guidanceZh: string;
  readonly conflictingAffixLabelZh: string | null;
  readonly suggestSwitchToW01: boolean;
  readonly deficits: readonly W11MaterialDeficitDetailV47[];
}

function buildWaypointBossSourceLineV47(params: {
  readonly sourceId: string;
  readonly waypointId: string;
  readonly diffKey: 'nightmare' | 'hell';
  readonly diffZh: string;
  readonly dropDetailZh: string;
  readonly unlockedNow: boolean;
  readonly offlineQualifiedNow: boolean;
  readonly prereqZh: string;
}): W11MaterialSourceLineV47 {
  const wp = WAYPOINT_HUNT_ZONES_V42.find((z) => z.id === params.waypointId);
  const wpName = wp?.name ?? params.waypointId;
  const bossName = wp?.boss?.name ?? '';
  const actNum = wp?.act ?? 1;
  const onlineRuleZh = !params.unlockedNow
    ? '需先解锁该首领古路点；离线尾波另需在线连续完成 3 轮（15 波）验证'
    : params.offlineQualifiedNow
      ? '该首领古路点已完成 15 波验证（在线与离线尾波均产出）；远征首领仅限在线'
      : '当前古路点已解锁可在线刷取；离线尾波产出需先在该路点连续在线完成 3 轮（15 波）验证';
  return {
    sourceId: params.sourceId,
    waypointId: params.waypointId,
    titleZh: `${params.diffZh} · 第${actNum}幕 ${wpName}（${bossName}，${params.dropDetailZh}）`,
    difficultyZh: params.diffZh,
    onlineRuleZh,
    unlockedNow: params.unlockedNow,
    offlineQualifiedNow: params.unlockedNow && params.offlineQualifiedNow,
    prerequisiteGoalZh: params.unlockedNow ? null : params.prereqZh,
  };
}

function buildSourcesForMaterialKeyV47(params: {
  readonly key: W11MaterialDeficitDetailV47['key'];
  readonly unlockedDiffs: ReadonlySet<string>;
  readonly unlockedActsByDiff: Readonly<Record<string, readonly number[]>>;
  readonly isWpOfflineQualified: (wpId: string, diff: 'nightmare' | 'hell') => boolean;
}): { minDifficultyZh: string; onlineRestrictionZh: string; sources: readonly W11MaterialSourceLineV47[] } {
  const { key, unlockedDiffs, unlockedActsByDiff, isWpOfflineQualified } = params;
  const hasAct = (diff: string, act: number): boolean =>
    unlockedDiffs.has(diff) && Boolean(unlockedActsByDiff[diff]?.includes(act));

  if (key === 'miasmaEssence') {
    return {
      minDifficultyZh: '噩梦第 5 幕起 / 地狱第 1~2 幕首领路点',
      onlineRestrictionZh: '首领古路点尾波在线/离线（需 15 波资格）均可掉落；远征首领与地狱高危精英额外掉落仅限在线征战',
      sources: [
        buildWaypointBossSourceLineV47({
          sourceId: 'nm_wp_a5_baal', waypointId: 'wp_a5_baal', diffKey: 'nightmare', diffZh: '噩梦',
          dropDetailZh: '尾波必掉 1 枚', unlockedNow: hasAct('nightmare', 5),
          offlineQualifiedNow: isWpOfflineQualified('wp_a5_baal', 'nightmare'),
          prereqZh: '前置目标：通关普通难度并在噩梦难度击败第 5 幕守关魔神 D15（毁灭之王·巴尔）解锁该古路点',
        }),
        buildWaypointBossSourceLineV47({
          sourceId: 'hell_wp_a1_andariel', waypointId: 'wp_a1_andariel', diffKey: 'hell', diffZh: '地狱',
          dropDetailZh: '尾波掉 1~2 枚', unlockedNow: hasAct('hell', 1),
          offlineQualifiedNow: isWpOfflineQualified('wp_a1_andariel', 'hell'),
          prereqZh: '前置目标：击败噩梦巴尔开启地狱难度，并在地狱第 1 幕击败守关魔神 D3（痛苦女王·安达利尔）解锁该古路点',
        }),
        buildWaypointBossSourceLineV47({
          sourceId: 'hell_wp_a2_duriel', waypointId: 'wp_a2_duriel', diffKey: 'hell', diffZh: '地狱',
          dropDetailZh: '尾波掉 1~2 枚', unlockedNow: hasAct('hell', 2),
          offlineQualifiedNow: isWpOfflineQualified('wp_a2_duriel', 'hell'),
          prereqZh: '前置目标：在地狱难度推进至第 2 幕并击败守关魔神 D6（痛苦之王·督瑞尔）解锁该古路点',
        }),
      ],
    };
  }
  if (key === 'stygianSigil') {
    return {
      minDifficultyZh: '地狱第 3~5 幕首领路点 / 终局三魔神秘境',
      onlineRestrictionZh: '首领古路点尾波（离线需 15 波资格）与终局秘境产出；远征首领与地狱恐怖地带（3% 额外）仅限在线',
      sources: [
        buildWaypointBossSourceLineV47({
          sourceId: 'hell_wp_a3_mephisto', waypointId: 'wp_a3_mephisto', diffKey: 'hell', diffZh: '地狱',
          dropDetailZh: '尾波 25% 掉率', unlockedNow: hasAct('hell', 3),
          offlineQualifiedNow: isWpOfflineQualified('wp_a3_mephisto', 'hell'),
          prereqZh: '前置目标：推进至地狱第 3 幕并击败守关魔神 D9（憎恨之王·墨菲斯托）解锁该古路点',
        }),
        buildWaypointBossSourceLineV47({
          sourceId: 'hell_wp_a4_diablo', waypointId: 'wp_a4_diablo', diffKey: 'hell', diffZh: '地狱',
          dropDetailZh: '尾波 25% 掉率', unlockedNow: hasAct('hell', 4),
          offlineQualifiedNow: isWpOfflineQualified('wp_a4_diablo', 'hell'),
          prereqZh: '前置目标：推进至地狱第 4 幕并击败守关魔神 D12（深渊之主·恐惧魔君）解锁该古路点',
        }),
        buildWaypointBossSourceLineV47({
          sourceId: 'hell_wp_a5_baal', waypointId: 'wp_a5_baal', diffKey: 'hell', diffZh: '地狱',
          dropDetailZh: '尾波 25% 掉率', unlockedNow: hasAct('hell', 5),
          offlineQualifiedNow: isWpOfflineQualified('wp_a5_baal', 'hell'),
          prereqZh: '前置目标：推进至地狱第 5 幕并击败守关魔神 D15（毁灭之王·巴尔）解锁该古路点',
        }),
        {
          sourceId: 'hell_pandemonium_realm',
          waypointId: null,
          titleZh: '地狱 · 终局三魔神混沌崔斯特瑞姆秘境（通关奖励）',
          difficultyZh: '地狱',
          onlineRuleZh: '需集齐三钥与三魔神器官开启秘境（仅限在线挑战，无离线挂机产出）',
          unlockedNow: hasAct('hell', 5),
          offlineQualifiedNow: false,
          prerequisiteGoalZh: hasAct('hell', 5) ? null : '前置目标：通关地狱第 5 幕解锁终局混沌秘境入口',
        },
      ],
    };
  }
  const hasAnyWp = ['normal', 'nightmare', 'hell'].some((d) => hasAct(d, 1));
  return {
    minDifficultyZh: '普通难度起',
    onlineRestrictionZh: '在线征战、已获资格路点离线巡航与行囊拆解过渡装备均可获取',
    sources: [
      {
        sourceId: 'any_unlocked_wp_or_salvage',
        waypointId: null,
        titleZh: hasAnyWp
          ? '当前已解锁古路点刷宝与行囊批量拆解未锁定过渡装备'
          : '推进当前主线远征并拆解未锁定过渡装备（击败第 1 幕首领后解锁古路点）',
        difficultyZh: '当前难度',
        onlineRuleZh: '在线征战与行囊分解立即可用；路点离线巡航需完成 15 波资格验证',
        unlockedNow: true,
        offlineQualifiedNow: false,
        prerequisiteGoalZh: null,
      },
    ],
  };
}

export function evaluateW11MaterialPathfindingV47(params: {
  readonly session: V41SessionState;
  readonly item: EquipmentInstanceV41 | null;
  readonly pool: W11ForgePoolKindV46;
  readonly affixId: string;
  readonly quote: W11DirectForgeQuoteV46;
  readonly hostUnlockedDifficulties?: readonly string[];
  readonly hostUnlockedActsByDiff?: Readonly<Record<string, readonly number[]>>;
  readonly hostWaypointOfflineQualByKey?: Readonly<Record<string, { readonly fingerprint?: string; readonly status?: string; readonly effectiveSamples?: readonly unknown[] }>>;
  readonly hostBuildFingerprint?: string;
  readonly hostHellTormentTier?: number;
}): W11PathfindingDiagnosisV47 {
  const { session, item, pool, affixId, quote } = params;
  if (quote.ok) {
    return {
      kind: 'ready', headlineZh: '材料与词位核验通过，可直接执行咒印直铸',
      guidanceZh: quote.costSummaryZh, conflictingAffixLabelZh: null, suggestSwitchToW01: false, deficits: [],
    };
  }

  const targetFam = getAffixFamilyByIdV41(affixId);
  if (quote.errorCode === 'ITEM_LEVEL_TOO_LOW_FOR_W11_USE_W01' || quote.errorCode === 'AFFIX_ALREADY_PRESENT_USE_W01') {
    const isLowIlvl = quote.errorCode === 'ITEM_LEVEL_TOO_LOW_FOR_W11_USE_W01';
    const minT3Ilvl = targetFam ? targetFam.tierReqLevels[2] : 30;
    return {
      kind: 'redirect_w01',
      headlineZh: isLowIlvl
        ? `物品等级不足 T3 准入（当前 ilvl ${item?.itemLevel ?? 0} / 需 ilvl ${minT3Ilvl}），无需去刷直铸材料`
        : `该装备已拥有「${targetFam?.label ?? affixId}」，咒印直铸只填空位不升旧词`,
      guidanceZh: isLowIlvl
        ? '请改用「附加/升阶词缀」从 T1 起逐步锻造，或更换更高物品等级的装备底材。'
        : '请改用「附加/升阶词缀」对该已有词缀继续升阶。',
      conflictingAffixLabelZh: null, suggestSwitchToW01: true, deficits: [],
    };
  }

  if (quote.errorCode === 'AFFIX_MUTEX_CONFLICT') {
    const conflict = item ? findConflictingAffixOnItemV47(item, targetFam) : null;
    const conflictLbl = conflict?.label ?? '同互斥组现有词缀';
    return {
      kind: 'mutex_conflict',
      headlineZh: `词缀互斥：与该装备现有词缀「${conflictLbl}」冲突`,
      guidanceZh: `同一件装备不能同时共存「${conflictLbl}」与「${targetFam?.label ?? affixId}」；请更换其他不冲突的直铸词缀或目标装备，无需刷取直铸材料。`,
      conflictingAffixLabelZh: conflictLbl, suggestSwitchToW01: false, deficits: [],
    };
  }

  if (quote.errorCode !== 'INSUFFICIENT_WALLET') {
    return {
      kind: 'other_item_block',
      headlineZh: quote.deficitSummaryZh ?? '当前装备状态不满足咒印直铸条件',
      guidanceZh: '此限制属于装备品质、潜能或前后缀空位约束，补充直铸材料无法解除。',
      conflictingAffixLabelZh: null, suggestSwitchToW01: false, deficits: [],
    };
  }

  const w = session.wallet;
  const diag = diagnoseDirectForgeWalletDeficitV47(
    { pool, goldCost: quote.goldCost, dustCost: quote.dustCost, shardCost: quote.shardCost, specialCost: pool === 'defense' ? quote.miasmaCost : quote.sigilCost },
    { gold: w.gold, dust: w.arcaneDust, forgeShards: w.forgeShards, miasmaEssence: w.miasmaEssence ?? 0, stygianSigil: w.stygianSigil ?? 0 },
  );
  const unlockedSet = new Set<string>(params.hostUnlockedDifficulties?.length ? params.hostUnlockedDifficulties : [session.difficulty]);
  const actsMap: Readonly<Record<string, readonly number[]>> = params.hostUnlockedActsByDiff ?? {
    normal: session.progression.nightmareCleared || session.difficulty !== 'normal' ? [1, 2, 3, 4, 5] : [],
    nightmare: session.progression.hellCleared || session.difficulty === 'hell' || session.difficulty === 'torment' ? [1, 2, 3, 4, 5] : [],
    hell: session.progression.hellCleared ? [1, 2, 3, 4, 5] : [],
  };
  const wt = Math.max(0, Math.floor(params.hostHellTormentTier ?? 0));
  const qualMap = params.hostWaypointOfflineQualByKey ?? {};
  const isWpOfflineQualified = (wpId: string, diff: 'nightmare' | 'hell'): boolean => {
    const q = qualMap[`${wpId}:${diff}:wt${diff === 'hell' ? wt : 0}`];
    return Boolean(q && params.hostBuildFingerprint && q.fingerprint === params.hostBuildFingerprint && q.status === 'unlocked' && Array.isArray(q.effectiveSamples) && q.effectiveSamples.length === 5);
  };
  const deficits: W11MaterialDeficitDetailV47[] = diag.deficits.map((d) => {
    const meta = buildSourcesForMaterialKeyV47({ key: d.key, unlockedDiffs: unlockedSet, unlockedActsByDiff: actsMap, isWpOfflineQualified });
    return {
      key: d.key, labelZh: d.labelZh, have: d.have, need: d.need, missing: d.missing,
      minDifficultyZh: meta.minDifficultyZh, onlineRestrictionZh: meta.onlineRestrictionZh, sources: meta.sources,
    };
  });

  return {
    kind: 'material_deficit',
    headlineZh: `${pool === 'defense' ? '咒印直铸·防御池' : '咒印直铸·专精池'}材料不足：${diag.summaryZh}`,
    guidanceZh: '以下仅展示材料获取来源与解锁前置，查看来源不会切换当前难度或中断正在进行的战斗目标。',
    conflictingAffixLabelZh: null, suggestSwitchToW01: false, deficits,
  };
}
