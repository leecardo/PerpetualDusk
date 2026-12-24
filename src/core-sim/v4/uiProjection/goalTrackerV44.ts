/**
 * PerpetualDusk V4.4 (`v4.4.0.16` · Wave 2 UI-16) · Cross-System Pinned Goal Tracker (Max 3 Goals)
 * Pure Zero-DOM goal progress evaluator bridging Holy Grail, Runeword Crafting, and Resistance Prep.
 */

import type { ElementV4 } from '../contracts/index.js';
import { FORMAL_CATALOG_V41 } from '../itemization/basesArmorJewelryV41.js';
import { getEndgameCatalogEntryByIdV41 } from '../itemization/catalogUniquesAndSetsV41.js';
import { computeEffectiveResistForDifficultyV44 } from '../itemization/defeatPrepEvaluationV44.js';
import type { V41SessionState } from '../itemization/intentPlannerV41.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from '../itemization/m0FixturesV41.js';
import { evaluateRunewordReadinessV44 } from '../itemization/runewordReadinessV44.js';
import { ALL_18_THREE_PIECE_SETS_V41 } from '../itemization/sets18ThreePieceV41.js';
import { resolveBestDropWaypointForEntryV44 } from './grailOneMissingTrackerV44.js';
import { ELEM_ZH_V44 } from './masteryGrowthAndStatusV44.js';

export const MAX_PINNED_GOALS_V44 = 3 as const;

export type PinnedGoalV44 =
  | { readonly id: string; readonly kind: 'grail_item'; readonly catalogId: string; readonly labelZh?: string }
  | { readonly id: string; readonly kind: 'runeword'; readonly runewordId: string; readonly labelZh?: string }
  | { readonly id: string; readonly kind: 'resist_prep'; readonly element: ElementV4; readonly targetPct?: number };

export interface EvaluatedPinnedGoalV44 {
  readonly goal: PinnedGoalV44;
  readonly titleZh: string;
  readonly progressTagZh: string;
  readonly detailZh: string;
  readonly completed: boolean;
  readonly actionLabelZh: string;
  readonly waypointId?: string;
  readonly waypointDifficulty?: 'normal' | 'nightmare' | 'hell';
}

function collectOwnedCatalogIdsV44(session: V41SessionState): Set<string> {
  const owned = new Set<string>(session.grail.discoveredCatalogIds);
  const add = (it: { catalogRefId?: string } | undefined) => {
    if (it?.catalogRefId) owned.add(it.catalogRefId);
  };
  for (const it of Object.values(session.equippedBySlot)) add(it);
  for (const it of Object.values(session.mercEquippedBySlot)) add(it);
  for (const it of session.inventory) add(it);
  for (const it of session.stash ?? []) add(it);
  return owned;
}

function evaluateGrailGoalV44(
  goal: Extract<PinnedGoalV44, { kind: 'grail_item' }>,
  owned: ReadonlySet<string>,
  hostSlot?: unknown,
): EvaluatedPinnedGoalV44 {
  const entry = getEndgameCatalogEntryByIdV41(goal.catalogId);
  if (!entry) {
    return {
      goal,
      titleZh: goal.labelZh || goal.catalogId,
      progressTagZh: '未知',
      detailZh: '图鉴条目未找到',
      completed: false,
      actionLabelZh: '查看圣杯',
    };
  }
  const completed = owned.has(entry.catalogId);
  const setDef = ALL_18_THREE_PIECE_SETS_V41.find((s) => s.pieces.some((p) => p.catalogId === entry.catalogId));
  const wp = resolveBestDropWaypointForEntryV44(entry, hostSlot);
  const diffZh = wp.recommendedDifficulty === 'hell' ? '地狱' : wp.recommendedDifficulty === 'nightmare' ? '噩梦' : '普通';
  const progressTagZh = setDef
    ? `${setDef.pieces.filter((p) => owned.has(p.catalogId)).length}/${setDef.pieces.length}`
    : completed
      ? '已获得'
      : '未获得';
  return {
    goal,
    titleZh: setDef ? `集齐【${setDef.setLabel}】· 缺 ${entry.label}` : `追猎【${entry.label}】`,
    progressTagZh,
    detailZh: completed
      ? '✓ 已收入圣杯图鉴，可前往行囊比较或穿戴'
      : `推荐：${diffZh} · ${wp.waypointLabelZh}`,
    completed,
    actionLabelZh: completed ? '查看圣杯' : '查看猎场',
    waypointId: wp.waypointId,
    waypointDifficulty: wp.recommendedDifficulty,
  };
}

function evaluateRunewordGoalV44(
  goal: Extract<PinnedGoalV44, { kind: 'runeword' }>,
  session: V41SessionState,
  catalog: ItemCatalogLookupV41,
): EvaluatedPinnedGoalV44 {
  const rep = evaluateRunewordReadinessV44(session, catalog);
  const entry = rep.entries.find((e) => e.runeword.runewordId === goal.runewordId);
  const allItems = [
    ...Object.values(session.equippedBySlot).filter(Boolean),
    ...Object.values(session.mercEquippedBySlot).filter(Boolean),
    ...session.inventory,
    ...(session.stash ?? []),
  ];
  const alreadyCrafted = allItems.some((it) => it?.activeRunewordId === goal.runewordId);
  if (!entry) {
    return {
      goal,
      titleZh: goal.labelZh || goal.runewordId,
      progressTagZh: alreadyCrafted ? '已制成' : '未知',
      detailZh: alreadyCrafted ? '✓ 已拥有此符文之语成品' : '未找到符语配方',
      completed: alreadyCrafted,
      actionLabelZh: '查看祭坛',
    };
  }
  const total = entry.runeword.sequence.length;
  const filled = entry.recommendedBase?.filledPrefixLength ?? 0;
  const ownedUniqueSteps = entry.runeword.sequence.filter((rid, idx) => idx < filled || (session.wallet.runes[rid] ?? 0) > 0).length;
  const missText = entry.missingRunes.length > 0
    ? `缺少：${entry.missingRunes.map((m) => `${m.runeId}×${m.deficitCount}`).join('、')}`
    : entry.recommendedBase
      ? `底材就绪（已嵌 ${filled}/${total}）· 可立即制作`
      : `符文已齐 · 缺 ${total} 孔灰白底材`;
  return {
    goal,
    titleZh: `制作符文之语【${entry.runeword.label}】`,
    progressTagZh: alreadyCrafted ? '已制成' : `${Math.min(total, ownedUniqueSteps)}/${total}`,
    detailZh: alreadyCrafted ? '✓ 符文之语已制成并激活' : missText,
    completed: alreadyCrafted,
    actionLabelZh: '前往制作',
  };
}

function evaluateResistGoalV44(
  goal: Extract<PinnedGoalV44, { kind: 'resist_prep' }>,
  session: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): EvaluatedPinnedGoalV44 {
  const st = computeEffectiveResistForDifficultyV44(snap, session.difficulty, goal.element);
  const target = goal.targetPct ?? st.capPct;
  const elZh = ELEM_ZH_V44[goal.element];
  const completed = st.effectivePct >= target;
  return {
    goal,
    titleZh: goal.element === 'phys' ? '提升物理减伤防线' : `补齐${elZh}抗至 ${target}%`,
    progressTagZh: `${st.effectivePct}%/${target}%`,
    detailZh: completed
      ? `✓ 当前${elZh}防线已达标 (${st.effectivePct}%)`
      : `还差 ${target - st.effectivePct}% · 可筛选抗性装备或镶嵌对应宝石`,
    completed,
    actionLabelZh: '去整备',
  };
}

export function evaluatePinnedGoalsProgressV44(params: {
  readonly goals: readonly PinnedGoalV44[];
  readonly session: V41SessionState;
  readonly snap: CompiledLoadoutSnapshotV41;
  readonly hostSlot?: unknown;
  readonly catalog?: ItemCatalogLookupV41;
}): readonly EvaluatedPinnedGoalV44[] {
  const catalog = params.catalog ?? FORMAL_CATALOG_V41;
  const owned = collectOwnedCatalogIdsV44(params.session);
  return params.goals.slice(0, MAX_PINNED_GOALS_V44).map((goal) => {
    if (goal.kind === 'grail_item') return evaluateGrailGoalV44(goal, owned, params.hostSlot);
    if (goal.kind === 'runeword') return evaluateRunewordGoalV44(goal, params.session, catalog);
    return evaluateResistGoalV44(goal, params.session, params.snap);
  });
}
