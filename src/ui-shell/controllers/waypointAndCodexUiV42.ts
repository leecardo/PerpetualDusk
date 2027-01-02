import { renderWaypointCardThreatBadgesHtmlV46, renderWaypointDetailThreatRowHtmlV46 } from './v46ThreatAndAltarUi';
/**
 * PerpetualDusk V4.2.0.9 · Waypoint Browser, Codex Reverse Lookup & Combat Status UI Controller
 * Pure UI projection over single-source `waypointAndRealmCatalogV42` (zero yield/level duplication).
 */

import {
  ACT_META_V42,
  ELEMENT_NAMES_CN,
  MONSTER_BY_ID_V42,
  WAYPOINT_HUNT_ZONES_V42,
  WAYPOINT_WAVE_COUNT_V42,
  findWaypointSourcesByMiCatalogIdV42,
  getWaypointByIdV42,
  getWaypointRewardBreakdownV42,
  getWaypointsByActV42,
  isWaypointUnlockedForSlotV42,
  normalizeTormentTierV42,
  normalizeWaypointDifficultyV42,
  resolveUnlockedActsForSlotV42,
  resolveWaypointLevelsV42,
  resolveWaypointSpecialtySummaryV42,
  type ElementV4,
  type WaypointActV42,
  type WaypointCatalogEntryV42,
  type WaypointDifficultyV42,
} from '../../core-sim';
import { escHtmlV41 } from './v41ItemFormatterZh';
import {
  resolveWaypointOfflineQualRuleV491,
  type OfflineReverifyReasonV491,
} from '../../core-sim/v4/hostSession/offlineQualificationV42';

export type OfflineQualificationStatusV42 =
  | 'locked'
  | 'verifying'
  | 'unlocked'
  | 'reverify_build_changed'
  | 'reverify_defeat';

export interface WaypointOfflineQualificationViewV42 {
  readonly status: OfflineQualificationStatusV42;
  readonly completedRounds: number;
  readonly requiredRounds: 1 | 3 | 9;
  readonly reverifyCompletedWaves: number;
  readonly shortBadge: string;
  readonly detailText: string;
  readonly canSettleOffline: boolean;
}

export interface CodexReturnContextV42 {
  readonly sourcePane: 'catalog_search' | 'global_search';
  readonly codexTab: string;
  readonly globalQuery: string;
  readonly section: string;
  readonly mastery: string;
  readonly actionBase: string;
  readonly keyword: string;
  readonly miCatalogId: string;
}

export interface WaypointConfirmDraftV42 {
  readonly waypointId: string;
  readonly difficulty: WaypointDifficultyV42;
  readonly tormentTier: 0 | 1 | 2 | 3;
  readonly triggerSelector: string;
}

export interface WaypointUiStateV42 {
  browsingAct: WaypointActV42;
  previewWaypointId: string;
  previewPanelOpen: boolean;
  highlightedMiCatalogId: string | null;
  codexReturn: CodexReturnContextV42 | null;
  confirmDraft: WaypointConfirmDraftV42 | null;
  lastReturnedMiId: string | null;
}

const DIFF_LABELS_ZH: Readonly<Record<WaypointDifficultyV42, string>> = {
  normal: '普通',
  nightmare: '噩梦',
  hell: '地狱',
};

const ELEM_SHORT_ZH: Readonly<Record<ElementV4, string>> = {
  phys: '物',
  fire: '火',
  cold: '冰',
  light: '电',
  poison: '毒',
  magic: '秘',
};

const MASTERY_SHORT_ZH_V42: Readonly<Record<string, string>> = {
  '1A': '雷霆', '1B': '冰火',
  '2A': '亡灵', '2B': '瘟毒', '2C': '厄咒',
  '3A': '星轨', '3B': '引力',
  '4A': '狂怒', '4B': '血誓', '4C': '重武',
  '5A': '祝锤', '5B': '圣盾', '5C': '圣歌',
  '6A': '机关', '6B': '武学', '6C': '暗影',
  '7A': '穿云', '7B': '投掷',
  '8A': '自然', '8B': '变形', '8C': '群兽',
};

const uiState: WaypointUiStateV42 = {
  browsingAct: 1,
  previewWaypointId: WAYPOINT_HUNT_ZONES_V42[0].waypointId,
  previewPanelOpen: false,
  highlightedMiCatalogId: null,
  codexReturn: null,
  confirmDraft: null,
  lastReturnedMiId: null,
};

export function getWaypointUiStateV42(): WaypointUiStateV42 {
  return uiState;
}

export function resetWaypointUiStateV42(): void {
  uiState.browsingAct = 1;
  uiState.previewWaypointId = WAYPOINT_HUNT_ZONES_V42[0].waypointId;
  uiState.previewPanelOpen = false;
  uiState.highlightedMiCatalogId = null;
  uiState.codexReturn = null;
  uiState.confirmDraft = null;
  uiState.lastReturnedMiId = null;
}

export function setWaypointBrowsingActV42(act: number): void {
  const safeAct = Math.max(1, Math.min(5, Math.floor(act || 1))) as WaypointActV42;
  uiState.browsingAct = safeAct;
  uiState.confirmDraft = null;
  const actZones = getWaypointsByActV42(safeAct);
  if (!actZones.some((w) => w.waypointId === uiState.previewWaypointId)) {
    uiState.previewWaypointId = actZones[0]?.waypointId ?? WAYPOINT_HUNT_ZONES_V42[0].waypointId;
    uiState.highlightedMiCatalogId = null;
  }
}

export function selectWaypointPreviewCardV42(waypointId: string, highlightMiId: string | null = null): boolean {
  const wp = getWaypointByIdV42(waypointId);
  if (!wp) return false;
  uiState.browsingAct = wp.act;
  uiState.previewWaypointId = wp.waypointId;
  uiState.highlightedMiCatalogId = highlightMiId;
  uiState.confirmDraft = null;
  return true;
}

export function openWaypointPreviewFromCodexV42(
  miCatalogId: string,
  returnCtx: CodexReturnContextV42,
): { readonly ok: boolean; readonly waypointId?: string; readonly act?: WaypointActV42 } {
  const sources = findWaypointSourcesByMiCatalogIdV42(miCatalogId);
  const src = sources[0];
  if (!src) return { ok: false };
  uiState.browsingAct = src.act;
  uiState.previewWaypointId = src.waypointId;
  uiState.previewPanelOpen = true;
  uiState.highlightedMiCatalogId = miCatalogId;
  uiState.codexReturn = returnCtx;
  uiState.confirmDraft = null;
  return { ok: true, waypointId: src.waypointId, act: src.act };
}

export function consumeCodexReturnContextV42(): CodexReturnContextV42 | null {
  const ctx = uiState.codexReturn;
  uiState.codexReturn = null;
  uiState.previewPanelOpen = false;
  uiState.confirmDraft = null;
  uiState.lastReturnedMiId = ctx?.miCatalogId ?? null;
  return ctx;
}

export function openWaypointSwitchConfirmV42(
  waypointId: string,
  difficulty: string,
  tormentTier: number,
  triggerSelector = `[data-wp-request-go="${waypointId}"]`,
): boolean {
  const wp = getWaypointByIdV42(waypointId);
  if (!wp) return false;
  uiState.confirmDraft = {
    waypointId: wp.waypointId,
    difficulty: normalizeWaypointDifficultyV42(difficulty),
    tormentTier: normalizeTormentTierV42(tormentTier),
    triggerSelector,
  };
  return true;
}

export function cancelWaypointSwitchConfirmV42(): string | null {
  const sel = uiState.confirmDraft?.triggerSelector ?? null;
  uiState.confirmDraft = null;
  return sel;
}

export function closeWaypointPreviewPanelV42(): void {
  uiState.previewPanelOpen = false;
  uiState.confirmDraft = null;
}

export function validateWaypointSwitchCommitV42(params: {
  readonly sl: any;
  readonly draft: WaypointConfirmDraftV42 | null;
  readonly currentDifficulty: string;
  readonly currentTormentTier: number;
  readonly activeSpecialEncounter: any;
}): { readonly ok: boolean; readonly waypointId?: string; readonly reason?: string } {
  const { sl, draft, currentDifficulty, currentTormentTier, activeSpecialEncounter } = params;
  if (!draft) return { ok: false, reason: '未选择待确认路点' };
  if (activeSpecialEncounter) {
    return { ok: false, reason: '正在挑战特殊秘境，不能借切图静默放弃秘境。' };
  }
  const curDiff = normalizeWaypointDifficultyV42(currentDifficulty);
  const curWt = curDiff === 'hell' ? normalizeTormentTierV42(currentTormentTier) : 0;
  const draftWt = draft.difficulty === 'hell' ? draft.tormentTier : 0;
  if (curDiff !== draft.difficulty || curWt !== draftWt) {
    return { ok: false, reason: '当前难度或折磨誓约已变更，请重新核对后再前往。' };
  }
  const unlock = isWaypointUnlockedForSlotV42(sl, draft.waypointId, curDiff);
  if (!unlock.unlocked) {
    return { ok: false, reason: unlock.reason };
  }
  return { ok: true, waypointId: draft.waypointId };
}

/**
 * Read-only projection of waypoint offline qualification (06 §1).
 * Never calculates offline yields or mutates save state; consumes optional slot record if present.
 */
export function resolveWaypointOfflineQualificationViewV42(
  sl: any,
  waypointId: string,
  difficulty: string,
  tormentTier = 0,
): WaypointOfflineQualificationViewV42 {
  const diff = normalizeWaypointDifficultyV42(difficulty);
  const wt = diff === 'hell' ? normalizeTormentTierV42(tormentTier) : 0;
  const key = `${waypointId}:${diff}:wt${wt}`;
  const raw = sl?.waypointOfflineQualByKey?.[key] ?? sl?.offlineWaypointQualification?.[key] ?? null;

  const statusRaw = raw?.status as OfflineQualificationStatusV42 | undefined;
  const revReason = raw?.reverifyReason as OfflineReverifyReasonV491 | undefined;
  const rule = resolveWaypointOfflineQualRuleV491(diff, statusRaw, revReason);
  const rounds = Math.max(0, Math.min(rule.initialRounds, Math.floor(Number(raw?.completedRounds ?? raw?.streakRounds ?? 0) || 0)));
  const reverifyWaves = Math.max(0, Math.min(rule.requiredWaves, Math.floor(Number(raw?.reverifyCompletedWaves ?? 0) || 0)));

  if (statusRaw === 'unlocked' || (!statusRaw && rounds >= rule.initialRounds)) {
    return {
      status: 'unlocked',
      completedRounds: rule.initialRounds,
      requiredRounds: rule.initialRounds,
      reverifyCompletedWaves: rule.initialWaves,
      shortBadge: '离线：已解锁',
      detailText: '已解锁，离线收益正常',
      canSettleOffline: true,
    };
  }
  if (statusRaw === 'reverify_build_changed') {
    return {
      status: 'reverify_build_changed',
      completedRounds: rule.initialRounds,
      requiredRounds: rule.requiredRounds,
      reverifyCompletedWaves: reverifyWaves,
      shortBadge: `离线：待复验(${reverifyWaves}/${rule.requiredWaves}波)`,
      detailText: `已解锁（构筑已变更）：在线稳定完成 ${rule.requiredRounds} 轮后恢复（${reverifyWaves}/${rule.requiredWaves} 波），恢复前暂不可按本图结算离线收益`,
      canSettleOffline: false,
    };
  }
  if (statusRaw === 'reverify_defeat') {
    const reasonZh = revReason === 'retreat' ? '濒危撤离' : '最近战斗失败';
    return {
      status: 'reverify_defeat',
      completedRounds: rule.initialRounds,
      requiredRounds: rule.requiredRounds,
      reverifyCompletedWaves: reverifyWaves,
      shortBadge: `离线：待复验(${reverifyWaves}/${rule.requiredWaves}波)`,
      detailText: `已解锁（${reasonZh}）：在线稳定完成 ${rule.requiredRounds} 轮后恢复（${reverifyWaves}/${rule.requiredWaves} 波），恢复前暂不可按本图结算离线收益`,
      canSettleOffline: false,
    };
  }
  if (statusRaw === 'verifying' || rounds > 0) {
    const r = Math.max(1, Math.min(rule.initialRounds - 1, rounds));
    const rem = rule.initialRounds - r;
    return {
      status: 'verifying',
      completedRounds: r,
      requiredRounds: rule.initialRounds,
      reverifyCompletedWaves: 0,
      shortBadge: `离线 ${r}/${rule.initialRounds}：差${rem}轮`,
      detailText: `验证中 ${r}/${rule.initialRounds}：再稳定完成 ${rem} 轮（未达标暂不可按本图结算离线收益）`,
      canSettleOffline: false,
    };
  }
  return {
    status: 'locked',
    completedRounds: 0,
    requiredRounds: rule.initialRounds,
    reverifyCompletedWaves: 0,
    shortBadge: `离线 0/${rule.initialRounds}`,
    detailText: `尚未解锁 0/${rule.initialRounds}：需在线连续稳定完成 ${rule.initialRounds} 轮（${rule.initialWaves} 波），未达标不可按本图结算离线收益`,
    canSettleOffline: false,
  };
}

export function formatNoImmuneLabelV42(elements: readonly ElementV4[]): string {
  if (!elements.length) return '无禁免窗口';
  return `无${elements.map((e) => ELEM_SHORT_ZH[e] ?? ELEMENT_NAMES_CN[e] ?? e).join('、')}免`;
}

export function formatMonsterNamesZhV42(monsterIds: readonly string[]): string {
  return monsterIds.map((id) => MONSTER_BY_ID_V42[id]?.name ?? id).join('、');
}

export function formatDiffAndWtLabelV42(difficulty: string, tormentTier = 0): string {
  const diff = normalizeWaypointDifficultyV42(difficulty);
  const diffZh = DIFF_LABELS_ZH[diff];
  return diff === 'hell' ? `${diffZh} WT${normalizeTormentTierV42(tormentTier)}` : diffZh;
}

export function renderWaypointDirectPanelHtmlV42(params: {
  readonly sl: any;
  readonly difficulty: string;
  readonly tormentTier: number;
  readonly heroLevel: number;
  readonly tzUnlocked: boolean;
  readonly activeTerrorAct: number;
  readonly discoveredCatalogIds: ReadonlySet<string>;
  readonly activeSpecialEncounter: any;
  readonly cowReady: boolean;
  readonly isPreviewOverlay?: boolean;
}): string {
  const { sl, heroLevel, tzUnlocked, activeTerrorAct, discoveredCatalogIds, activeSpecialEncounter, cowReady } = params;
  const diff = normalizeWaypointDifficultyV42(params.difficulty);
  const wt = diff === 'hell' ? normalizeTormentTierV42(params.tormentTier) : 0;
  const diffWtZh = formatDiffAndWtLabelV42(diff, wt);
  const unlockedActs = resolveUnlockedActsForSlotV42(sl, diff);
  const isFarmingWaypoint = sl?.battleTrackMode === 'waypoint';
  const activeWp = isFarmingWaypoint ? getWaypointByIdV42(sl?.activeWaypointId) : undefined;

  if (!getWaypointByIdV42(uiState.previewWaypointId)) {
    const fallback = activeWp ?? WAYPOINT_HUNT_ZONES_V42[0];
    uiState.browsingAct = fallback.act;
    uiState.previewWaypointId = fallback.waypointId;
  }

  const actZones = getWaypointsByActV42(uiState.browsingAct);
  const previewWp = getWaypointByIdV42(uiState.previewWaypointId) ?? actZones[0];
  const previewLvl = resolveWaypointLevelsV42({
    waypointId: previewWp.waypointId, difficulty: diff, tormentTier: wt, heroLevel, tzUnlocked, activeTerrorAct,
  });
  const previewUnlock = isWaypointUnlockedForSlotV42(sl, previewWp.waypointId, diff);
  const previewQual = resolveWaypointOfflineQualificationViewV42(sl, previewWp.waypointId, diff, wt);
  const breakdown = getWaypointRewardBreakdownV42(previewWp.waypointId, diff, previewLvl.dropLevel, wt);

  const actTabsHtml = ([1, 2, 3, 4, 5] as const).map((act) => {
    const meta = ACT_META_V42[act];
    const unl = unlockedActs.includes(act);
    const isTzA = tzUnlocked && activeTerrorAct === act;
    const isCurAct = uiState.browsingAct === act;
    const cls = isCurAct
      ? 'bg-sky-900/90 border-sky-400 text-sky-100 font-bold'
      : unl
        ? 'bg-stone-900 border-stone-700 text-stone-300 hover:border-sky-500/60'
        : 'bg-stone-950 border-stone-800 text-stone-500 hover:border-stone-600';
    return `<button type="button" data-wp-act-tab="${act}" aria-pressed="${isCurAct ? 'true' : 'false'}" class="min-h-[36px] px-2.5 py-1 rounded border text-[11px] mono-num transition ${cls}">${unl ? '' : '🔒'}${escHtmlV41(meta.title)}${isTzA ? ' ⚡TZ' : ''}</button>`;
  }).join('');

  const cardsHtml = actZones.map((w) => {
    const unl = unlockedActs.includes(w.act);
    const isFarmingHere = isFarmingWaypoint && sl?.activeWaypointId === w.waypointId;
    const isBrowsingHere = previewWp.waypointId === w.waypointId;
    const lvlRes = resolveWaypointLevelsV42({
      waypointId: w.waypointId, difficulty: diff, tormentTier: wt, heroLevel, tzUnlocked, activeTerrorAct,
    });
    const qual = resolveWaypointOfflineQualificationViewV42(sl, w.waypointId, diff, wt);
    const miTags = w.namedTargets.map((t) => {
      const lit = discoveredCatalogIds.has(t.miCatalogId);
      const hi = uiState.highlightedMiCatalogId === t.miCatalogId;
      return `<span class="px-1 py-0.5 rounded text-[10px] border ${hi ? 'bg-amber-800/90 border-amber-300 text-amber-50 font-bold' : lit ? 'bg-emerald-950/80 border-emerald-600/70 text-emerald-200' : 'bg-stone-950 border-stone-700 text-stone-300'}">${escHtmlV41(MASTERY_SHORT_ZH_V42[t.masteryId] ?? t.masteryId)}${lit ? '★' : ''}</span>`;
    }).join('');
    const borderCls = isBrowsingHere
      ? 'border-2 border-amber-400 bg-[#201912]'
      : isFarmingHere
        ? 'border-2 border-sky-400 bg-sky-950/35'
        : unl
          ? 'border-[#3a3025] bg-[#141210] hover:border-sky-400/60'
          : 'border-stone-800 bg-stone-950/75 opacity-85 hover:border-stone-600';
    return `<button type="button" data-wp-preview="${w.waypointId}" aria-expanded="${isBrowsingHere ? 'true' : 'false'}" class="text-left p-2.5 rounded-lg border transition space-y-1 min-h-[76px] ${borderCls}">
      <div class="flex items-start justify-between gap-1 text-xs">
        <span class="font-semibold break-words ${isFarmingHere ? 'text-sky-200' : isBrowsingHere ? 'text-amber-200' : 'text-[#e5d4b7]'}">${isFarmingHere ? '▶ ' : !unl ? '🔒 ' : ''}${escHtmlV41(w.label)}</span>
        <span class="shrink-0 text-[10px] mono-num px-1.5 py-0.5 rounded bg-black/70 ${lvlRes.isTz ? 'text-purple-300 font-bold border border-purple-500/60' : 'text-stone-300'}">${lvlRes.isTz ? '⚡TZ ' : ''}Lv.${lvlRes.effectiveLevel}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1 text-[10px] mono-num">
        <span class="px-1 py-0.5 rounded bg-stone-900 border border-stone-700 text-emerald-200">${escHtmlV41(formatNoImmuneLabelV42(w.noImmuneElements))}</span>
        ${miTags}
        ${isFarmingHere ? '<span class="px-1 py-0.5 rounded bg-sky-900/80 text-sky-100 font-bold">挂机中</span>' : ''}
      </div>
      ${renderWaypointCardThreatBadgesHtmlV46(w, diff, wt)}
      <div class="text-[10px] text-[#cbb894] truncate">${escHtmlV41(resolveWaypointSpecialtySummaryV42(w, diff, wt))}</div>
      <div class="flex items-center justify-between gap-1 text-[10px] mono-num text-stone-400">
        <span>${escHtmlV41(qual.shortBadge)}</span>
        <span>${unl ? (isBrowsingHere ? '查看详情中' : '点击查看') : `需D${ACT_META_V42[w.act].bossDepth}`}</span>
      </div>
    </button>`;
  }).join('');

  const detailHtml = renderWaypointDetailCardHtml({
    wp: previewWp,
    lvlRes: previewLvl,
    unlock: previewUnlock,
    qual: previewQual,
    breakdown,
    diff,
    wt,
    diffWtZh,
    isFarmingHere: isFarmingWaypoint && sl?.activeWaypointId === previewWp.waypointId,
    discoveredCatalogIds,
    activeSpecialEncounter,
  });

  const confirmHtml = uiState.confirmDraft
    ? renderWaypointConfirmDialogHtml({
        draft: uiState.confirmDraft,
        sl,
        diff,
        wt,
        heroLevel,
        tzUnlocked,
        activeTerrorAct,
        activeSpecialEncounter,
      })
    : '';

  return `
    <div class="space-y-2.5" data-wp-browser-root="1">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#3a3025]">
        <div class="flex flex-wrap items-center gap-1.5 text-[11px] mono-num">
          <span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/60 text-amber-200 font-bold">${escHtmlV41(diffWtZh)}</span>
          <span class="text-stone-300">正在挂机：<strong class="text-sky-200">${escHtmlV41(activeWp ? `${ACT_META_V42[activeWp.act].title}·${activeWp.label}` : '深渊远征主线')}</strong></span>
          <span class="text-stone-400">｜正在浏览：<strong class="text-amber-200">${escHtmlV41(previewWp.label)}</strong></span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 text-xs">
          ${uiState.codexReturn ? '<button type="button" data-wp-return-codex="1" class="min-h-[34px] px-2.5 py-1 rounded border border-amber-400/80 bg-amber-950/80 hover:bg-amber-900 text-[11px] font-bold text-amber-100">← 返回圣典</button>' : ''}
          ${params.isPreviewOverlay ? '<button type="button" data-wp-close-preview="1" class="min-h-[34px] px-2.5 py-1 rounded border border-stone-600 bg-stone-900 hover:bg-stone-800 text-[11px] text-stone-200">关闭路点预览</button>' : ''}
          <button type="button" data-toggle-tz-follow="1" class="min-h-[34px] px-2.5 py-1 rounded border text-[11px] font-semibold transition ${sl?.autoFollowTzWaypoint ? 'bg-purple-900/80 border-purple-400 text-purple-100' : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-purple-500/60'}">⚡ 自动追随TZ: ${sl?.autoFollowTzWaypoint ? '开' : '关'}</button>
          ${cowReady ? '<button type="button" data-open-cow-level="1" class="min-h-[34px] px-2.5 py-1 rounded border border-amber-400/70 bg-amber-950/50 hover:bg-amber-900/60 text-[11px] font-bold text-amber-200">🐄 秘密奶牛关</button>' : ''}
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="五幕古路点导航">${actTabsHtml}</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">${cardsHtml}</div>
      ${detailHtml}
      ${confirmHtml}
    </div>
  `;
}

function renderWaypointDetailCardHtml(params: {
  readonly wp: WaypointCatalogEntryV42;
  readonly lvlRes: ReturnType<typeof resolveWaypointLevelsV42>;
  readonly unlock: ReturnType<typeof isWaypointUnlockedForSlotV42>;
  readonly qual: WaypointOfflineQualificationViewV42;
  readonly breakdown: ReturnType<typeof getWaypointRewardBreakdownV42>;
  readonly diff: WaypointDifficultyV42;
  readonly wt: 0 | 1 | 2 | 3;
  readonly diffWtZh: string;
  readonly isFarmingHere: boolean;
  readonly discoveredCatalogIds: ReadonlySet<string>;
  readonly activeSpecialEncounter: any;
}): string {
  const { wp, lvlRes, unlock, qual, breakdown, diff, diffWtZh, isFarmingHere, discoveredCatalogIds, activeSpecialEncounter } = params;
  const finaleLabel = wp.boss
    ? `${wp.boss.name}${wp.namedTargets.some((t) => t.isBossTarget) ? '（兼任冠名特绿目标）' : ''}`
    : wp.namedTargets.length > 0
      ? wp.namedTargets.map((t) => `冠名「${t.name}」`).join(' + ')
      : '本图高密度生态精英组合（无绑定特绿目标）';

  const miRowsHtml = breakdown && breakdown.namedMiTargets.length > 0
    ? `<div class="space-y-1">
        <div class="text-[11px] font-semibold text-amber-200">冠名目标专属特绿（仅第 5 波对应目标检定）：</div>
        <div class="flex flex-wrap gap-1.5">${breakdown.namedMiTargets.map((t) => {
          const lit = discoveredCatalogIds.has(t.catalogId);
          const hi = uiState.highlightedMiCatalogId === t.catalogId;
          const minDiffZh = DIFF_LABELS_ZH[normalizeWaypointDifficultyV42(t.minDifficulty)];
          return `<div data-wp-mi-item="${t.catalogId}" class="px-2 py-1 rounded border text-[11px] ${hi ? 'bg-amber-900/75 border-amber-300 text-amber-50 ring-1 ring-amber-300' : 'bg-[#120f0c] border-[#3a3025] text-[#e5d4b7]'}">
            <span class="font-bold">${escHtmlV41(t.masteryId)} ${escHtmlV41(t.label)}</span>
            <span class="text-[10px] mono-num ml-1 ${lit ? 'text-emerald-300' : 'text-stone-400'}">${lit ? '★已收集' : '◇未收集'}</span>
            <span class="block text-[10px] text-stone-400">目标：${escHtmlV41(t.targetName)} · 最低 ${escHtmlV41(minDiffZh)} Lv.${t.minAreaLevel}${t.eligibleNow ? ' · 当前可掉' : ' · ⚠ 当前难度/等级暂不可掉'}</span>
          </div>`;
        }).join('')}</div>
      </div>`
    : '';

  const bossMatHtml = breakdown?.bossMaterialDrop
    ? `<div class="text-[11px] text-[#d6c5a9]">
        <strong class="text-rose-200">首领材料（仅关底首领）：</strong>
        ${escHtmlV41(DIFF_LABELS_ZH[breakdown.bossMaterialDrop.minDifficulty])} · ${escHtmlV41(breakdown.bossMaterialDrop.bossName)} → <strong class="text-amber-200">${escHtmlV41(breakdown.bossMaterialDrop.label)}</strong>
        ${breakdown.bossMaterialDrop.eligibleNow ? '<span class="text-emerald-300">（当前难度可产）</span>' : '<span class="text-stone-400">（需地狱难度）</span>'}
      </div>`
    : '';

  const clearDropsHtml = breakdown && breakdown.guaranteedClearDrops.length > 0
    ? `<div class="text-[11px] text-emerald-200"><strong>清关固定保底：</strong>${breakdown.guaranteedClearDrops.map((d) => escHtmlV41(d.label)).join('、')}</div>`
    : '';

  const noImmuneNote = `${formatNoImmuneLabelV42(wp.noImmuneElements)}（说明：“无该系免疫”不等于“无该系抗性”，地狱常规怪仍保持高抗性）`;
  const goDisabled = !unlock.unlocked || isFarmingHere || Boolean(activeSpecialEncounter);
  const goLabel = isFarmingHere
    ? '✓ 当前正在此图挂机'
    : !unlock.unlocked
      ? `🔒 需击败 D${unlock.requiredDepth} ${unlock.requiredBossName} 解锁`
      : activeSpecialEncounter
        ? '秘境进行中（不可静默切图）'
        : `前往挂机 · ${wp.label}`;

  return `<div data-wp-detail-card="${wp.waypointId}" class="p-3 rounded-lg bg-[#16120e] border border-[#5c4932] space-y-2 text-xs">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#3a3025] pb-1.5">
      <div class="space-y-0.5 min-w-0">
        <div class="font-bold text-amber-200 break-words">第 ${wp.act} 幕 · ${escHtmlV41(wp.label)} Lv.${lvlRes.effectiveLevel} · ${escHtmlV41(diffWtZh)}${lvlRes.isTz ? ` <span class="text-purple-300">⚡TZ 生效（基础 Lv.${lvlRes.baseLevel}）</span>` : ''}</div>
        <div class="text-[11px] text-stone-300 break-words">五波循环（第 5 波关底后自动重开）｜${escHtmlV41(noImmuneNote)}</div>
      </div>
      <button type="button" data-wp-request-go="${wp.waypointId}" ${goDisabled ? 'disabled' : ''} class="min-h-[38px] px-3 py-1.5 rounded border text-xs font-bold transition shrink-0 ${goDisabled ? 'bg-stone-900 border-stone-700 text-stone-500 cursor-not-allowed' : 'bg-sky-900/90 hover:bg-sky-800 border-sky-400 text-sky-50'}">${escHtmlV41(goLabel)}</button>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-[#d6c5a9]">
      <div><strong class="text-[#e5d4b7]">驻场生态怪：</strong>${escHtmlV41(formatMonsterNamesZhV42(wp.monsterIds))}${wp.wavePackSize ? `（每波 ${wp.wavePackSize} 只高频群）` : ''}</div>
      <div><strong class="text-[#e5d4b7]">第 5 波关底：</strong>${escHtmlV41(finaleLabel)}</div>
      <div><strong class="text-[#e5d4b7]">全图掉落偏置：</strong>${escHtmlV41(breakdown?.zoneSpecialty.summary ?? wp.specialtySummary)}${wp.xpMult > 1 ? `（基础经验 ×${wp.xpMult}）` : ''}</div>
      <div><strong class="text-[#e5d4b7]">离线资格（${escHtmlV41(diffWtZh)}）：</strong><span class="${qual.canSettleOffline ? 'text-emerald-300 font-semibold' : 'text-amber-200'}">${escHtmlV41(qual.detailText)}</span></div>
    </div>
    ${renderWaypointDetailThreatRowHtmlV46(wp, diff, params.wt)}
    ${miRowsHtml}
    ${bossMatHtml}
    ${clearDropsHtml}
    ${!unlock.unlocked ? `<div class="p-2 rounded bg-stone-950/90 border border-stone-700 text-[11px] text-amber-200">🔒 未解锁（${escHtmlV41(DIFF_LABELS_ZH[diff])}难度）：${escHtmlV41(unlock.reason)}。当前仅可预览，无法前往挂机。</div>` : ''}
  </div>`;
}

function renderWaypointConfirmDialogHtml(params: {
  readonly draft: WaypointConfirmDraftV42;
  readonly sl: any;
  readonly diff: WaypointDifficultyV42;
  readonly wt: 0 | 1 | 2 | 3;
  readonly heroLevel: number;
  readonly tzUnlocked: boolean;
  readonly activeTerrorAct: number;
  readonly activeSpecialEncounter: any;
}): string {
  const { draft, sl, diff, wt, heroLevel, tzUnlocked, activeTerrorAct, activeSpecialEncounter } = params;
  const wp = getWaypointByIdV42(draft.waypointId);
  if (!wp) return '';
  const lvlRes = resolveWaypointLevelsV42({
    waypointId: wp.waypointId, difficulty: diff, tormentTier: wt, heroLevel, tzUnlocked, activeTerrorAct,
  });
  const check = validateWaypointSwitchCommitV42({
    sl, draft, currentDifficulty: diff, currentTormentTier: wt, activeSpecialEncounter,
  });
  const curLabel = sl?.battleTrackMode === 'waypoint'
    ? (getWaypointByIdV42(sl?.activeWaypointId)?.label ?? '当前古路点')
    : '深渊远征主线';
  return `<div data-wp-confirm-modal="1" role="dialog" aria-modal="true" aria-label="确认前往古路点挂机" class="p-3 rounded-lg bg-[#1c150f] border-2 border-amber-400/90 shadow-xl space-y-2 text-xs">
    <div class="font-bold text-amber-200 text-sm">确认切换挂机地图</div>
    <div class="space-y-1 text-[11px] text-[#e5d4b7]">
      <div>目的图：<strong>第 ${wp.act} 幕 · ${escHtmlV41(wp.label)}（Lv.${lvlRes.effectiveLevel}${lvlRes.isTz ? ' ⚡TZ' : ''}）</strong></div>
      <div>难度与誓约：<strong>${escHtmlV41(formatDiffAndWtLabelV42(diff, wt))}</strong></div>
      <div>当前挂机影响：将中断当前【${escHtmlV41(curLabel)}】的进行中波次，并切至目标古路点重新开启第 1/5 波循环。</div>
      ${!check.ok ? `<div class="text-rose-300 font-semibold">⚠ 无法切换：${escHtmlV41(check.reason)}</div>` : ''}
    </div>
    <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
      <button type="button" data-wp-cancel-go="1" class="min-h-[38px] px-3 py-1.5 rounded border border-stone-600 bg-stone-900 hover:bg-stone-800 text-stone-200 text-xs">取消（保持原图）</button>
      <button type="button" data-wp-confirm-go="${wp.waypointId}" ${check.ok ? '' : 'disabled'} class="min-h-[38px] px-3.5 py-1.5 rounded border text-xs font-bold ${check.ok ? 'bg-amber-600 hover:bg-amber-500 border-amber-300 text-black' : 'bg-stone-900 border-stone-700 text-stone-500 cursor-not-allowed'}">确认前往挂机</button>
    </div>
  </div>`;
}

export function renderCodexMiSourceButtonHtmlV42(entryId: string): string {
  const sources = findWaypointSourcesByMiCatalogIdV42(entryId);
  const src = sources[0];
  if (!src) return '';
  return `<div class="pt-1 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#2d241b]">
    <span class="text-[10px] text-emerald-300/95">定向出处：第 ${src.act} 幕 · ${escHtmlV41(src.waypointLabel)}（${escHtmlV41(src.targetName)}）</span>
    <button type="button" data-codex-locate-mi="${escHtmlV41(entryId)}" class="min-h-[30px] px-2 py-0.5 rounded border border-sky-500/75 bg-sky-950/80 hover:bg-sky-900 text-sky-100 text-[10px] font-semibold">📍 查看来源</button>
  </div>`;
}

export function formatCompactWaveSummaryV42(params: {
  readonly sl: any;
  readonly curr: any;
  readonly combat: any;
  readonly tormentTier: number;
  readonly activeSpecialEncounter: any;
  readonly wavesClearedInNode: number;
}): string {
  const { sl, curr, combat, tormentTier, activeSpecialEncounter, wavesClearedInNode } = params;
  const alive = (combat?.enemies ?? []).filter((e: any) => e && e.hp > 0);
  const lead = alive.find((e: any) => e.isBoss || e.isUber) ?? alive[0];
  const diff = normalizeWaypointDifficultyV42(sl?.difficulty);
  const wtTag = diff === 'hell' ? ` WT${normalizeTormentTierV42(tormentTier)}` : '';
  let scopePrefix = '';
  if (activeSpecialEncounter) {
    const total = Number(activeSpecialEncounter.totalWaves || 1);
    const waveNum = Math.max(1, Math.min(total, Number(activeSpecialEncounter.waveNumber || 1)));
    scopePrefix = `${activeSpecialEncounter.title || '秘境'}${wtTag} 第${waveNum}/${total}波 · `;
  } else if (sl?.battleTrackMode === 'waypoint') {
    const wp = getWaypointByIdV42(sl?.activeWaypointId);
    const rawWave = Number(combat?.waypointWaveNumber || ((wavesClearedInNode % WAYPOINT_WAVE_COUNT_V42) + 1));
    const waveNum = Math.max(1, Math.min(WAYPOINT_WAVE_COUNT_V42, rawWave));
    scopePrefix = `${wp?.label ?? curr?.name ?? '古路点'}${wtTag} 第${waveNum}/${WAYPOINT_WAVE_COUNT_V42}波 · `;
  } else {
    scopePrefix = `D${curr?.depth ?? 0}/15${wtTag} · `;
  }
  if (!lead) return `${scopePrefix}清场待刷新`;
  const cleanName = String(lead.name || '敌人').replace(/\s*\(.*?\)/, '');
  return `${scopePrefix}${cleanName} ${alive.length > 1 ? `×${alive.length}` : `${Math.max(0, Math.round((lead.hp / Math.max(1, lead.maxHp)) * 100))}%`}`;
}

export function formatEnemyResistanceStatusBadgeV42(ri: {
  readonly immune?: boolean;
  readonly res: number;
  readonly rawBase?: number;
  readonly elemLabel?: string;
}): string {
  const elem = escHtmlV41(ri.elemLabel || '电');
  const rawB = ri.rawBase ?? ri.res;
  if (ri.immune) {
    return `<span class="px-1.5 py-0.5 rounded bg-yellow-950 border border-yellow-500 text-yellow-200 font-bold" data-status-kind="immune">🛡 免疫(${elem} ${ri.res}%)</span>`;
  }
  if (rawB >= 100) {
    return `<span class="px-1.5 py-0.5 rounded bg-purple-950 border border-purple-400 text-purple-100 font-semibold" data-status-kind="sundered">⚡ 已破免(${elem} ${rawB}%→${ri.res}%)</span>`;
  }
  return `<span class="px-1.5 py-0.5 rounded bg-stone-800 border border-stone-700 text-stone-200" data-status-kind="resist">${elem}抗 ${ri.res}%</span>`;
}

export function formatEnemyTimedStatusesHtmlV42(enemy: any): string {
  if (!enemy) return '';
  const badges: string[] = [];
  const pushTimed = (ticks: number, icon: string, label: string, cls: string) => {
    if (ticks > 0) {
      badges.push(`<span class="px-1.5 py-0.5 rounded border ${cls}">${icon} ${label} ${(ticks / 25).toFixed(1)}s</span>`);
    }
  };
  pushTimed(Number(enemy.lowerResistTicks || 0), '☠', '降抗', 'bg-indigo-950 border-indigo-400 text-indigo-100');
  pushTimed(Number(enemy.amplifyTicks || 0), '☠', '伤深', 'bg-fuchsia-950 border-fuchsia-400 text-fuchsia-100');
  pushTimed(Number(enemy.decrepifyTicks || 0), '☠', '衰老', 'bg-amber-950 border-amber-500 text-amber-100');
  pushTimed(Number(enemy.poisonDotTicks || 0), '🧪', '剧毒', 'bg-lime-950 border-lime-500 text-lime-200');
  pushTimed(Number(enemy.bleedDotTicks || 0), '🩸', '流血', 'bg-rose-950 border-rose-500 text-rose-200');
  pushTimed(Number(enemy.burnDotTicks || 0), '🔥', '灼烧', 'bg-orange-950 border-orange-500 text-orange-200');
  return badges.join('');
}

export function formatWorldEventStatusBadgeV42(difficulty: string, worldEventPct: number, isOfflinePending = false): string {
  if (normalizeWaypointDifficultyV42(difficulty) !== 'hell') return '';
  const pct = Math.max(0, Math.min(100, Math.floor(Number(worldEventPct) || 0)));
  if (pct >= 100) {
    return `<span class="px-1.5 py-0.5 rounded bg-rose-950 border border-rose-400 text-rose-100 font-bold" data-world-event-status="ready">🌋 世界事件 100% · ${isOfflinePending ? '待上线遭遇' : '待安全边界触发'}</span>`;
  }
  return `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-300" data-world-event-status="charging">🌋 世界事件 ${pct}%</span>`;
}
