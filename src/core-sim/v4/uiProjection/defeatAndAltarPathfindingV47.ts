/**
 * PerpetualDusk V4.7 · M05 Defeat Primary Remediation Ranking & Altar W11 Material Pathfinding
 * (`src/core-sim/v4/uiProjection/defeatAndAltarPathfindingV47.ts`)
 * Pure zero-DOM evaluators reusing existing V44/V46 itemization & quote pipelines (`ROADMAP.md` §3.5).
 */

import {
  HERO_EQUIP_SLOTS_V41,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemIdV41,
  type HeroEquipSlotV41,
} from '../contracts/index.js';
import { formatEquipmentDisplayNameV41 } from '../hostSession/v41SingleSourceBridgeV4.js';
import type { AffixFamilyDefinitionV41 } from '../itemization/affixesLocalAndCoreV41.js';
import { getAffixFamilyByIdV41 } from '../itemization/affixesMasteryAndConvV41.js';
import { areAffixFamiliesMutexConflictingV46 } from '../itemization/affixesThreatAndTriMasteryV46.js';
import { FORMAL_CATALOG_V41 } from '../itemization/basesArmorJewelryV41.js';
import {
  computeEffectiveResistForDifficultyV44,
  evaluateDefeatGemRemediationPlanV44,
  evaluateDefeatResistanceCandidatesV44,
  type DefeatGemSocketOptionV44,
  type DefeatResistCandidateV44,
} from '../itemization/defeatPrepEvaluationV44.js';
import { canClassEquipBaseInHeroSlotV43 } from '../itemization/handOccupancyRulesV43.js';
import type { V41SessionState } from '../itemization/intentPlannerV41.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from '../itemization/m0FixturesV41.js';
import { computeItemEffectiveReqsAndPermV41 } from '../itemization/wearFixedPointV41.js';
import {
  listCompatibleW11PoolAffixesV46,
  quoteW11DirectForgeV46,
  type W11DirectForgeQuoteV46,
  type W11ForgePoolKindV46,
} from '../itemization/workshopDirectForgeW11V46.js';
import { diagnoseDirectForgeWalletDeficitV47 } from './terminologyAndRulesV47.js';
import type { DefeatDotDiagnosticsV46 } from './threatAndDefeatTelemetryV46.js';

const ELEM_LABELS_ZH_V47: Readonly<Record<ElementV4, string>> = Object.freeze({
  phys: '物理',
  fire: '火焰',
  cold: '冰冷',
  light: '闪电',
  poison: '毒素',
  magic: '奥术',
});

export type PrimaryDefeatRemediationKindV47 = 'swap_gear' | 'socket_gem' | 'direct_forge' | 'none';

export interface PrimaryDefeatRemediationPlanV47 {
  readonly kind: PrimaryDefeatRemediationKindV47;
  readonly dominantElement: ElementV4;
  readonly actionLabelZh: string;
  readonly reasonZh: string;
  readonly targetItemUid: string | null;
  readonly targetSlot: HeroEquipSlotV41 | null;
  readonly targetGemId: GemIdV41 | null;
  readonly targetAffixId: string | null;
  readonly executableSwap: DefeatResistCandidateV44 | null;
  readonly executableGem: DefeatGemSocketOptionV44 | null;
  readonly executableDirectForge: {
    readonly itemUid: string;
    readonly itemLabelZh: string;
    readonly affixId: string;
    readonly affixLabelZh: string;
  } | null;
  readonly fallbackGapZh: string;
  readonly fallbackSourcesZh: string;
}

function selectGapRelevantW11DefenseAffixesV47(
  dominantElement: ElementV4,
  dotDiag?: DefeatDotDiagnosticsV46 | null,
): readonly string[] {
  const dotShare = dotDiag?.dotSharePct ?? 0;
  const topDot = dotDiag?.dotRows?.[0]?.kind ?? null;
  if (topDot === 'frostbite' || dominantElement === 'cold') {
    return ['v46_aff_frostbite_ward', 'v46_aff_dot_mitigation', 'v46_aff_max_elem_ward', 'v46_aff_overcap_regen'];
  }
  if (topDot === 'poison' || topDot === 'bleed' || dominantElement === 'poison') {
    return ['v46_aff_bleed_poison_short', 'v46_aff_dot_mitigation', 'v46_aff_max_elem_ward', 'v46_aff_overcap_regen'];
  }
  if (dotShare >= 15 || topDot === 'burn') {
    return ['v46_aff_dot_mitigation', 'v46_aff_max_elem_ward', 'v46_aff_overcap_regen', 'v46_aff_bleed_poison_short'];
  }
  if (dominantElement === 'fire' || dominantElement === 'light') {
    return ['v46_aff_max_elem_ward', 'v46_aff_overcap_regen', 'v46_aff_dot_mitigation', 'v46_aff_curse_resist'];
  }
  return ['v46_aff_overcap_regen', 'v46_aff_dot_mitigation', 'v46_aff_curse_resist', 'v46_aff_max_elem_ward'];
}

function findExecutableDefenseDirectForgeV47(
  session: V41SessionState,
  dominantElement: ElementV4,
  dotDiag: DefeatDotDiagnosticsV46 | null | undefined,
  catalog: ItemCatalogLookupV41,
): PrimaryDefeatRemediationPlanV47['executableDirectForge'] {
  const preferredAffixes = selectGapRelevantW11DefenseAffixesV47(dominantElement, dotDiag);
  const candidates: EquipmentInstanceV41[] = [];
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const eq = session.equippedBySlot[s];
    if (eq) candidates.push(eq);
  }
  for (const it of session.inventory) {
    const base = catalog.getBaseById(it.baseId);
    const reqs = computeItemEffectiveReqsAndPermV41(it, catalog);
    const wearableByClass = Boolean(
      base &&
      reqs.effectiveReqLevel <= session.build.level &&
      base.allowedHeroSlots.some((s) => canClassEquipBaseInHeroSlotV43(base, s, session.build)),
    );
    if (wearableByClass) candidates.push(it);
  }

  for (const it of candidates) {
    const base = catalog.getBaseById(it.baseId);
    if (!base) continue;
    const compat = listCompatibleW11PoolAffixesV46(base.category, 'defense');
    for (const affId of preferredAffixes) {
      if (!compat.includes(affId)) continue;
      const q = quoteW11DirectForgeV46(session, { itemUid: it.itemUid, pool: 'defense', affixId: affId }, catalog);
      if (q.ok) {
        const fam = getAffixFamilyByIdV41(affId);
        return {
          itemUid: it.itemUid,
          itemLabelZh: formatEquipmentDisplayNameV41(it, catalog),
          affixId: affId,
          affixLabelZh: fam?.label ?? affId,
        };
      }
    }
  }
  return null;
}

function buildRankedPrimaryPlanV47(params: {
  readonly el: ElementV4;
  readonly elZh: string;
  readonly gapText: string;
  readonly fallbackSourcesZh: string;
  readonly dotGapNote: string;
  readonly executableSwap: DefeatResistCandidateV44 | null;
  readonly executableGem: DefeatGemSocketOptionV44 | null;
  readonly executableDirectForge: PrimaryDefeatRemediationPlanV47['executableDirectForge'];
  readonly catalog: ItemCatalogLookupV41;
}): PrimaryDefeatRemediationPlanV47 {
  const { el, elZh, gapText, fallbackSourcesZh, dotGapNote, executableSwap, executableGem, executableDirectForge, catalog } = params;
  if (executableSwap) {
    const itemName = formatEquipmentDisplayNameV41(executableSwap.item, catalog);
    const gainNote = el === 'phys' && executableSwap.effectiveResistGainPct <= 0
      ? `有效生命 +${executableSwap.survivalGainPct.toFixed(1)}%`
      : `实换${elZh}抗 +${executableSwap.effectiveResistGainPct}%（${executableSwap.beforeEffectiveResPct}%→${executableSwap.afterEffectiveResPct}%）`;
    return {
      kind: 'swap_gear', dominantElement: el,
      actionLabelZh: `首选建议：对比换装【${itemName}】`,
      reasonZh: `无需消耗材料，${executableSwap.containerLabelZh}有可直接穿戴的${executableSwap.targetSlotLabelZh}替换件（${gainNote}）`,
      targetItemUid: executableSwap.itemUid, targetSlot: executableSwap.targetSlot,
      targetGemId: null, targetAffixId: null,
      executableSwap, executableGem, executableDirectForge, fallbackGapZh: gapText, fallbackSourcesZh,
    };
  }
  if (executableGem) {
    const gainNote = el === 'phys'
      ? `护甲 +${executableGem.rawGemResistPct}`
      : `有效${elZh}抗 +${executableGem.projectedGainPct}%（${executableGem.beforeEffectiveResPct}%→${executableGem.afterEffectiveResPct}%）`;
    return {
      kind: 'socket_gem', dominantElement: el,
      actionLabelZh: `首选建议：为【${executableGem.itemLabelZh}】镶嵌${executableGem.gemLabelZh}`,
      reasonZh: `无可用零消费替换装；在身${executableGem.slotLabelZh}有 ${executableGem.openSocketCount} 个空孔且现持 ${executableGem.gemLabelZh}×${executableGem.gemOwnedCount}（${gainNote}）`,
      targetItemUid: executableGem.itemUid, targetSlot: executableGem.slot,
      targetGemId: executableGem.gemId, targetAffixId: null,
      executableSwap: null, executableGem, executableDirectForge, fallbackGapZh: gapText, fallbackSourcesZh,
    };
  }
  if (executableDirectForge) {
    return {
      kind: 'direct_forge', dominantElement: el,
      actionLabelZh: `首选建议：为【${executableDirectForge.itemLabelZh}】直铸辟邪词缀`,
      reasonZh: `暂无零消费换装或现成空孔宝石方案；材料与空词位报价已通过，可定向直铸「${executableDirectForge.affixLabelZh}」补强生存短板`,
      targetItemUid: executableDirectForge.itemUid, targetSlot: null,
      targetGemId: null, targetAffixId: executableDirectForge.affixId,
      executableSwap: null, executableGem: null, executableDirectForge, fallbackGapZh: gapText, fallbackSourcesZh,
    };
  }
  return {
    kind: 'none', dominantElement: el,
    actionLabelZh: '当前暂无立即可执行的整备方案',
    reasonZh: `${gapText}${dotGapNote}`,
    targetItemUid: null, targetSlot: null, targetGemId: null, targetAffixId: null,
    executableSwap: null, executableGem: null, executableDirectForge: null,
    fallbackGapZh: gapText, fallbackSourcesZh,
  };
}

/**
 * Ranks executable defeat remediation options strictly per `ROADMAP.md` §3.5:
 * (1) zero-cost valid gear swap > (2) owned gem socket > (3) quote-passing W11 defense direct forge.
 */
export function evaluatePrimaryDefeatRemediationV47(params: {
  readonly session: V41SessionState;
  readonly beforeSnap: CompiledLoadoutSnapshotV41;
  readonly dominantElement: ElementV4;
  readonly dotDiagnosticsV46?: DefeatDotDiagnosticsV46 | null;
  readonly catalog?: ItemCatalogLookupV41;
}): PrimaryDefeatRemediationPlanV47 {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const el = params.dominantElement;
  const elZh = ELEM_LABELS_ZH_V47[el];
  const status = computeEffectiveResistForDifficultyV44(params.beforeSnap, params.session.difficulty, el);
  const hasMitigationGap = status.deficitPct > 0;
  const hasDotGap = (params.dotDiagnosticsV46?.dotWindowDamage ?? 0) > 0 || (params.dotDiagnosticsV46?.deathBurstDamage ?? 0) > 0;

  const swapPlan = evaluateDefeatResistanceCandidatesV44({
    session: params.session, beforeSnap: params.beforeSnap, element: el, catalog,
  });
  const executableSwap = hasMitigationGap
    ? (swapPlan.candidates.find((c) => c.wearable && (el === 'phys' ? (c.effectiveResistGainPct > 0 || c.survivalGainPct > 1) : c.effectiveResistGainPct > 0)) ?? null)
    : null;

  const gemPlan = evaluateDefeatGemRemediationPlanV44({
    session: params.session, beforeSnap: params.beforeSnap, element: el, catalog,
  });
  const bestGem = gemPlan.bestOption;
  const executableGem = hasMitigationGap && bestGem && (el === 'phys' ? bestGem.rawGemResistPct > 0 : bestGem.projectedGainPct > 0)
    ? bestGem
    : null;

  const executableDirectForge = (hasMitigationGap || hasDotGap)
    ? findExecutableDefenseDirectForgeV47(params.session, el, params.dotDiagnosticsV46, catalog)
    : null;

  const gapText = el === 'phys'
    ? `当前物理减伤 ${status.effectivePct}%/${status.capPct}%（差 ${status.deficitPct}%）`
    : `当前有效${elZh}抗 ${status.effectivePct}%/${status.capPct}%（缺口 ${status.deficitPct}%）`;
  const fallbackSourcesZh =
    `暂无立即可执行的换装、镶嵌或直铸方案；可前往当前已解锁古路点刷取带${elZh}抗防具与${gemPlan.recommendedGemLabelZh}，或在噩梦世界之石大殿/地狱地下墓穴与塔拉夏古墓获取渊瘴凝粹。`;
  const dotGapNote = hasDotGap && params.dotDiagnosticsV46?.dotGapDiagnosisZh ? ` · ${params.dotDiagnosticsV46.dotGapDiagnosisZh}` : '';

  return buildRankedPrimaryPlanV47({
    el, elZh, gapText, fallbackSourcesZh, dotGapNote, executableSwap, executableGem, executableDirectForge, catalog,
  });
}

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
  readonly titleZh: string;
  readonly difficultyZh: string;
  readonly onlineRuleZh: string;
  readonly unlockedNow: boolean;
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

function buildSourcesForMaterialKeyV47(
  key: W11MaterialDeficitDetailV47['key'],
  unlockedDiffs: ReadonlySet<string>,
  unlockedActsByDiff: Readonly<Record<string, readonly number[]>>,
): { minDifficultyZh: string; onlineRestrictionZh: string; sources: readonly W11MaterialSourceLineV47[] } {
  const hasAct = (diff: string, act: number): boolean =>
    unlockedDiffs.has(diff) && (unlockedActsByDiff[diff]?.includes(act) ?? (diff === 'normal' && act === 1));

  if (key === 'miasmaEssence') {
    return {
      minDifficultyZh: '噩梦第 5 幕起 / 地狱全幕',
      onlineRestrictionZh: '古路点幕尾首领在线/离线均可掉落；远征幕尾首领与地狱高危持续伤/元素附魔精英额外掉落仅限在线征战',
      sources: [
        {
          sourceId: 'nm_a5_baal',
          titleZh: '噩梦 · 第5幕 世界之石大殿（巴尔，必掉 1 枚）',
          difficultyZh: '噩梦',
          onlineRuleZh: '古路点在线/离线均产出；远征尾王仅在线',
          unlockedNow: hasAct('nightmare', 5),
          prerequisiteGoalZh: hasAct('nightmare', 5) ? null : '前置目标：通关普通难度并推进至噩梦第 5 幕解锁世界之石大殿古路点',
        },
        {
          sourceId: 'hell_a1_a2_boss',
          titleZh: '地狱 · 第1幕 地下墓穴安达利尔 / 第2幕 塔拉夏古墓督瑞尔（掉 1~2 枚）',
          difficultyZh: '地狱',
          onlineRuleZh: '古路点在线/离线均产出；在线地狱高危精英另有 6%~12% 额外掉落',
          unlockedNow: hasAct('hell', 1),
          prerequisiteGoalZh: hasAct('hell', 1) ? null : '前置目标：击败噩梦巴尔解锁地狱难度第 1 幕古路点',
        },
      ],
    };
  }
  if (key === 'stygianSigil') {
    return {
      minDifficultyZh: '地狱第 3 幕起 / 终局三魔神秘境',
      onlineRestrictionZh: '古路点首领与终局秘境均产出；远征尾王与地狱恐怖地带轮换路点（3% 额外掉落）仅限在线征战',
      sources: [
        {
          sourceId: 'hell_a3_a5_boss',
          titleZh: '地狱 · 第3~5幕 憎恨囚牢墨菲斯托 / 混沌避难所迪亚波罗 / 世界之石巴尔（25% 掉率）',
          difficultyZh: '地狱',
          onlineRuleZh: '古路点在线/离线均产出；在线地狱恐怖地带轮换路点额外 3% 产出',
          unlockedNow: hasAct('hell', 3),
          prerequisiteGoalZh: hasAct('hell', 3) ? null : '前置目标：解锁地狱难度并推进至地狱第 3 幕憎恨囚牢古路点',
        },
        {
          sourceId: 'hell_pandemonium_realm',
          titleZh: '地狱 · 终局三魔神混沌崔斯特瑞姆秘境（通关奖励）',
          difficultyZh: '地狱',
          onlineRuleZh: '需集齐三钥与三魔神器官开启秘境（仅在线）',
          unlockedNow: hasAct('hell', 5),
          prerequisiteGoalZh: hasAct('hell', 5) ? null : '前置目标：通关地狱第 5 幕解锁终局混沌秘境入口',
        },
      ],
    };
  }
  return {
    minDifficultyZh: '普通难度起',
    onlineRestrictionZh: '在线征战、离线巡航与行囊分解过渡装备均可获取',
    sources: [
      {
        sourceId: 'any_unlocked_wp_or_salvage',
        titleZh: '当前已解锁古路点刷宝与行囊批量拆解未锁定过渡装备',
        difficultyZh: '当前难度',
        onlineRuleZh: '在线与离线均稳定产出金币、奥术粉尘与铁匠碎块',
        unlockedNow: true,
        prerequisiteGoalZh: null,
      },
    ],
  };
}

/**
 * Classifies W11 direct forge blockers into material pathfinding vs non-material guidance (`ROADMAP.md` §3.5).
 * Non-material blocks (low ilvl, existing affix, mutex conflict, full slots, low FP) NEVER misdirect players to farm materials.
 */
export function evaluateW11MaterialPathfindingV47(params: {
  readonly session: V41SessionState;
  readonly item: EquipmentInstanceV41 | null;
  readonly pool: W11ForgePoolKindV46;
  readonly affixId: string;
  readonly quote: W11DirectForgeQuoteV46;
  readonly hostUnlockedDifficulties?: readonly string[];
  readonly hostUnlockedActsByDiff?: Readonly<Record<string, readonly number[]>>;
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
  const actsMap = params.hostUnlockedActsByDiff ?? { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1, 2, 3, 4, 5] };
  const deficits: W11MaterialDeficitDetailV47[] = diag.deficits.map((d) => {
    const meta = buildSourcesForMaterialKeyV47(d.key, unlockedSet, actsMap);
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
