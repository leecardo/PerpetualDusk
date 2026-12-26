/**
 * PerpetualDusk V4.4 / V4.7 (`v4.7.0` · M05 NAV-01 & F5/F6) · Holy Grail "1-Missing Completion" Top Tracker
 * & Pioneer Codex Contextual Return Stack (with `createdLogicalMs` same-slot identity guard,
 * Character `<details open>` + focus + scroll restoration, continuous lookup, and Esc parity).
 */

import {
  ChronicleRuntime,
  evaluateGrailOneMissingTrackerV44,
  Game,
  RARITY_LABELS_ZH_V41,
  type GrailOneMissingTargetV44,
  type V41LiveSession,
} from '../../core-sim';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { switchMainTab } from './eventRouter';
import { renderAll, renderGrailView, showToast } from './hudAndViewsController';
import { setBattleAdjustExpeditionDrawerOpenV44 } from './v44BattleTelemetryAndDefeatUi';
import { escHtmlV41 as esc, rarityTextClassV41 } from './v41ItemFormatterZh';
import {
  exportV41InventoryUiSnapshotV44,
  restoreV41InventoryUiSnapshotV44,
  type V41InventoryContextSnapshotV44,
} from './v41MainInventoryController';
import {
  exportAltarUiSnapshotV44,
  restoreAltarUiSnapshotV44,
  type AltarUiContextSnapshotV44,
} from './v41MainWorkshopController';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import { isGoalPinnedV44, togglePinGoalV44 } from './v44GoalTrackerUi';

export interface CodexReturnContextSnapshotV44 {
  readonly identitySig: string;
  readonly fromTab: 'inventory' | 'character' | 'workshop' | 'grail' | 'battle' | 'codex';
  readonly originLabelZh: string;
  readonly windowScrollY: number;
  readonly inventorySnap: V41InventoryContextSnapshotV44 | null;
  readonly altarSnap: AltarUiContextSnapshotV44 | null;
  readonly characterSubTab: string;
  readonly characterTreeMode: 'primary' | 'secondary';
  readonly characterOpenDetailKeys: readonly string[];
  readonly characterScrollTop: number;
  readonly triggerSelector: string;
  readonly workshopTab: string;
  readonly focusedWorkshopItemUid: string;
  readonly grailCategoryFilter: string;
  readonly grailStatusFilter: string;
  readonly grailMasteryFilter: string;
  readonly grailSearchQuery: string;
  readonly grailPinnedTipKey: string;
  readonly grailGridScrollTop: number;
  readonly codexTab: string;
  readonly codexQuery: string;
}

const _codexContextStackV44: CodexReturnContextSnapshotV44[] = [];

export function getCodexActiveIdentitySigV47(): string {
  const v41 = getActiveV41LiveSession();
  if (v41) {
    const s = v41.getSession();
    return `${s.domain}:${s.slotId}:${s.heroMeta?.createdLogicalMs ?? 0}`;
  }
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  return `${sl?.realm || 'softcore'}:${sl?.slotId || 'default'}:${sl?._v41CreatedLogicalMs ?? sl?.createdAt ?? 0}`;
}

export function clearCodexContextStackV44(): void {
  _codexContextStackV44.length = 0;
  syncCodexReturnButtonDomV44();
}

function readActiveCharSubTabV44(): string {
  if (typeof document === 'undefined') return 'overview';
  for (const id of ['overview', 'skills', 'details', 'tactics']) {
    const pane = document.querySelector<HTMLElement>(`[data-char-pane="${id}"]`);
    if (pane && !pane.classList.contains('hidden')) return id;
  }
  return 'overview';
}

function captureOriginOpenDetailKeysV47(fromTab: string): string[] {
  if (typeof document === 'undefined') return [];
  const root = document.getElementById(`view-${fromTab}`);
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const keys: string[] = [];
  for (const card of Array.from(root.querySelectorAll<HTMLElement>('[data-v44-pri-slot-card]'))) {
    const slot = card.getAttribute('data-v44-pri-slot-card');
    if (slot && card.querySelector('details')?.open) keys.push(`pri:${slot}`);
  }
  for (const det of Array.from(root.querySelectorAll<HTMLDetailsElement>('details[data-v47-keep-key]'))) {
    const k = det.getAttribute('data-v47-keep-key');
    if (k && det.open) keys.push(`keep:${k}`);
  }
  for (const det of Array.from(root.querySelectorAll<HTMLDetailsElement>('details[data-detail-key]'))) {
    const k = det.getAttribute('data-detail-key');
    if (k && det.open) keys.push(`det:${k}`);
  }
  Array.from(root.querySelectorAll<HTMLDetailsElement>('details')).forEach((det, idx) => {
    if (det.open) keys.push(`idx:${idx}`);
  });
  return keys;
}

function restoreOriginDetailsAndFocusV47(
  fromTab: string,
  keys: readonly string[],
  triggerSelector: string,
  scrollTop: number,
): void {
  if (typeof document === 'undefined') return;
  const root = document.getElementById(`view-${fromTab}`);
  if (root) {
    const allDets = Array.from(root.querySelectorAll<HTMLDetailsElement>('details'));
    for (const entry of keys) {
      if (entry.startsWith('pri:')) {
        const det = root.querySelector<HTMLDetailsElement>(`[data-v44-pri-slot-card="${entry.slice(4)}"] details`);
        if (det) det.open = true;
      } else if (entry.startsWith('keep:')) {
        const det = root.querySelector<HTMLDetailsElement>(`details[data-v47-keep-key="${CSS?.escape ? CSS.escape(entry.slice(5)) : entry.slice(5)}"]`);
        if (det) det.open = true;
      } else if (entry.startsWith('det:')) {
        const det = root.querySelector<HTMLDetailsElement>(`details[data-detail-key="${CSS?.escape ? CSS.escape(entry.slice(4)) : entry.slice(4)}"]`);
        if (det) det.open = true;
      } else if (entry.startsWith('idx:')) {
        const idx = Number(entry.slice(4));
        if (Number.isInteger(idx) && allDets[idx]) allDets[idx].open = true;
      }
    }
    if (scrollTop > 0) root.scrollTop = scrollTop;
  }
  let focused = false;
  if (triggerSelector) {
    try {
      const el = document.querySelector<HTMLElement>(triggerSelector);
      if (el && (el.offsetParent !== null || !el.closest('.hidden'))) {
        el.focus?.({ preventScroll: true } as any);
        focused = document.activeElement === el;
      }
    } catch {
      // ignore invalid dynamic selector
    }
  }
  if (!focused) {
    const fallbackSel = fromTab === 'inventory'
      ? '#inpInventorySearch'
      : fromTab === 'workshop'
        ? '#selV41WsTargetItem'
        : fromTab === 'character'
          ? `[data-char-subtab="${readActiveCharSubTabV44()}"]`
          : fromTab === 'grail'
            ? '#inpGrailSearch'
            : '';
    const fb = fallbackSel ? document.querySelector<HTMLElement>(fallbackSel) : null;
    fb?.focus?.({ preventScroll: true } as any);
  }
}

function escCssAttrV47(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function computeTriggerSelectorV47(triggerEl?: HTMLElement | null): string {
  if (!triggerEl || typeof triggerEl.closest !== 'function') return '';
  const priCard = triggerEl.closest('[data-v44-pri-slot-card]') as HTMLElement | null;
  if (priCard && triggerEl.hasAttribute('data-v44-open-codex-term')) {
    return `#view-character [data-v44-pri-slot-card="${escCssAttrV47(priCard.getAttribute('data-v44-pri-slot-card') || '')}"] [data-v44-open-codex-term]`;
  }
  if (triggerEl.id) return `#${escCssAttrV47(triggerEl.id)}`;
  if (triggerEl.closest('#itemInspectorBox') && triggerEl.hasAttribute('data-v44-open-codex-term')) {
    const term = triggerEl.getAttribute('data-v44-open-codex-term') || '';
    return term
      ? `#itemInspectorBox [data-v44-open-codex-term="${escCssAttrV47(term)}"]`
      : '#itemInspectorBox [data-v44-open-codex-term]';
  }
  if (triggerEl.closest('#view-workshop') && triggerEl.hasAttribute('data-v44-open-codex-term')) {
    const term = triggerEl.getAttribute('data-v44-open-codex-term') || '';
    return term
      ? `#view-workshop [data-v44-open-codex-term="${escCssAttrV47(term)}"]`
      : '#view-workshop [data-v44-open-codex-term]';
  }
  const termAttr = triggerEl.getAttribute?.('data-v44-open-codex-term');
  if (termAttr) return `[data-v44-open-codex-term="${escCssAttrV47(termAttr)}"]`;
  const gotoAttr = triggerEl.getAttribute?.('data-goto-codex-tab');
  if (gotoAttr) return `[data-goto-codex-tab="${escCssAttrV47(gotoAttr)}"]`;
  return '';
}

export function syncCodexReturnButtonDomV44(): void {
  if (typeof document === 'undefined') return;
  const idSig = getCodexActiveIdentitySigV47();
  if (_codexContextStackV44.length > 0 && _codexContextStackV44[0].identitySig !== idSig) {
    _codexContextStackV44.length = 0;
  }
  const retBtn = document.getElementById('btnCodexCrossPageReturn');
  const banner = document.getElementById('codexContextReturnBanner');
  const latest = _codexContextStackV44[_codexContextStackV44.length - 1];
  const visible = Boolean(latest && Game.activeTab === 'codex');
  if (retBtn) {
    if (visible && latest) {
      retBtn.textContent = `← 返回${latest.originLabelZh}`;
      retBtn.classList.remove('hidden');
    } else {
      retBtn.classList.add('hidden');
    }
  }
  if (banner) {
    banner.classList.toggle('hidden', !visible);
  }
}

export function pushCodexContextSnapshotV44(originLabelZh?: string, triggerEl?: HTMLElement | null): void {
  if (typeof document === 'undefined') return;
  const idSig = getCodexActiveIdentitySigV47();
  if (_codexContextStackV44.length > 0 && _codexContextStackV44[0].identitySig !== idSig) {
    _codexContextStackV44.length = 0;
  }
  const curTabRaw = String(Game.activeTab || 'battle');
  const fromTab = (['inventory', 'character', 'workshop', 'grail', 'battle', 'codex'].includes(curTabRaw)
    ? curTabRaw
    : 'battle') as CodexReturnContextSnapshotV44['fromTab'];
  // Intra-Codex continuous lookup keeps the pre-Codex origin snapshot intact at the top of the stack
  if (fromTab === 'codex') return;

  const g = globalThis as Record<string, any>;
  const secPane = document.getElementById('charSecondaryTreeContainer') ?? document.getElementById('charSecondaryMasteryPanel');
  const treeMode: 'primary' | 'secondary' =
    secPane && !secPane.classList.contains('hidden') ? 'secondary' : 'primary';
  const activeEl = triggerEl ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null);
  const altarSnap = fromTab === 'workshop' ? exportAltarUiSnapshotV44() : null;
  const snap: CodexReturnContextSnapshotV44 = {
    identitySig: idSig,
    fromTab,
    originLabelZh:
      originLabelZh ||
      (fromTab === 'inventory'
        ? '行囊装备检视'
        : fromTab === 'workshop'
          ? '赫拉迪姆祭坛'
          : fromTab === 'grail'
            ? '永恒圣杯图鉴'
            : fromTab === 'character'
              ? '角色专精面板'
              : '征战主舞台'),
    windowScrollY: typeof window !== 'undefined' ? Number(window.scrollY || 0) : 0,
    inventorySnap: fromTab === 'inventory' ? exportV41InventoryUiSnapshotV44() : null,
    altarSnap,
    characterSubTab: readActiveCharSubTabV44(),
    characterTreeMode: treeMode,
    characterOpenDetailKeys: captureOriginOpenDetailKeysV47(fromTab),
    characterScrollTop: Number(document.getElementById(`view-${fromTab}`)?.scrollTop || 0),
    triggerSelector: computeTriggerSelectorV47(activeEl),
    workshopTab: altarSnap?.workshopTab ?? String(Game.workshopTab || 'runeword'),
    focusedWorkshopItemUid: altarSnap?.targetItemUid ?? String(g.PerpetualDuskV41?.focusedWorkshopItemUid || ''),
    grailCategoryFilter: String((Game as any).grailCategoryFilter || 'all'),
    grailStatusFilter: String((Game as any).grailStatusFilter || 'all'),
    grailMasteryFilter: String((Game as any).grailMasteryFilter || ''),
    grailSearchQuery: String((Game as any).grailSearchQuery || ''),
    grailPinnedTipKey: String((Game as any)._grailPinnedTipKey || ''),
    grailGridScrollTop: Number(document.getElementById('grailCollectionGrid')?.scrollTop || 0),
    codexTab: String(SanctuaryBuildAndCodex.codexTab || 'walkthrough'),
    codexQuery: String(SanctuaryBuildAndCodex.codexQuery || ''),
  };
  _codexContextStackV44.push(snap);
  if (_codexContextStackV44.length > 8) _codexContextStackV44.shift();
}

export function openCodexWithContextSnapshotV44(
  termKeyword: string,
  originLabelZh?: string,
  triggerEl?: HTMLElement | null,
): void {
  if (typeof document === 'undefined') return;
  pushCodexContextSnapshotV44(originLabelZh, triggerEl);

  const kw = termKeyword.trim();
  SanctuaryBuildAndCodex.codexQuery = kw;
  switchMainTab('codex');
  const topInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
  if (topInp) topInp.value = kw;
  const catInp = document.getElementById('inpV41CodexKeyword') as HTMLInputElement | null;
  if (catInp) catInp.value = kw;
  SanctuaryBuildAndCodex.renderCodexView?.(true);
  (document.getElementById('btnV41CodexSearch') as HTMLElement | null)?.click?.();
  syncCodexReturnButtonDomV44();
}

export function hasPendingCodexContextReturnV44(): boolean {
  if (_codexContextStackV44.length === 0) return false;
  if (_codexContextStackV44[_codexContextStackV44.length - 1].identitySig !== getCodexActiveIdentitySigV47()) {
    _codexContextStackV44.length = 0;
    syncCodexReturnButtonDomV44();
    return false;
  }
  return true;
}

export function restoreCodexOriginContextV44(): boolean {
  if (_codexContextStackV44.length === 0) return false;
  const snap = _codexContextStackV44.pop()!;
  if (snap.identitySig !== getCodexActiveIdentitySigV47()) {
    _codexContextStackV44.length = 0;
    syncCodexReturnButtonDomV44();
    showToast('当前角色或存档域已变更，旧圣典返回快照已清空。', 'info');
    return false;
  }

  if (snap.fromTab === 'inventory' && snap.inventorySnap) {
    switchMainTab('inventory');
    restoreV41InventoryUiSnapshotV44(snap.inventorySnap);
    restoreOriginDetailsAndFocusV47('inventory', snap.characterOpenDetailKeys, snap.triggerSelector, snap.characterScrollTop);
    const bagEl = document.getElementById('inventoryItemsGrid');
    if (bagEl) bagEl.scrollTop = snap.inventorySnap.bagGridScrollTop;
    const inspEl = document.querySelector<HTMLElement>('#itemInspectorBox .pd-insp-scroll-body');
    if (inspEl) inspEl.scrollTop = snap.inventorySnap.inspectorScrollTop;
  } else if (snap.fromTab === 'grail') {
    (Game as any).grailCategoryFilter = snap.grailCategoryFilter;
    (Game as any).grailStatusFilter = snap.grailStatusFilter;
    (Game as any).grailMasteryFilter = snap.grailMasteryFilter;
    (Game as any).grailSearchQuery = snap.grailSearchQuery;
    (Game as any)._grailPinnedTipKey = snap.grailPinnedTipKey;
    const inp = document.getElementById('inpGrailSearch') as HTMLInputElement | null;
    if (inp) inp.value = snap.grailSearchQuery;
    switchMainTab('grail');
    renderGrailView(true);
    restoreOriginDetailsAndFocusV47('grail', snap.characterOpenDetailKeys, snap.triggerSelector, snap.characterScrollTop);
    const grid = document.getElementById('grailCollectionGrid');
    if (grid) grid.scrollTop = snap.grailGridScrollTop;
  } else if (snap.fromTab === 'workshop') {
    if (snap.altarSnap) {
      restoreAltarUiSnapshotV44(snap.altarSnap);
    } else {
      const g = globalThis as Record<string, any>;
      if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = snap.focusedWorkshopItemUid;
      Game.workshopTab = snap.workshopTab as any;
      switchMainTab('workshop');
      document.getElementById(`wsNavBtn_${snap.workshopTab}`)?.click();
    }
    restoreOriginDetailsAndFocusV47('workshop', snap.characterOpenDetailKeys, snap.triggerSelector, snap.characterScrollTop);
  } else if (snap.fromTab === 'character') {
    switchMainTab('character');
    document.querySelector<HTMLElement>(`[data-char-subtab="${snap.characterSubTab}"]`)?.click();
    if (snap.characterSubTab === 'skills') {
      document.querySelector<HTMLElement>(`[data-char-tree-toggle="${snap.characterTreeMode}"]`)?.click();
    }
    restoreOriginDetailsAndFocusV47('character', snap.characterOpenDetailKeys, snap.triggerSelector, snap.characterScrollTop);
  } else {
    switchMainTab('battle');
  }

  syncCodexReturnButtonDomV44();
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, snap.windowScrollY);
  }
  return true;
}

const DIFF_LABELS_ZH_V44: Readonly<Record<string, string>> = {
  normal: '普通',
  nightmare: '噩梦',
  hell: '地狱',
  torment: '折磨',
};

export function closeGrailHuntConfirmModalV44(): boolean {
  const root = document.getElementById('v44ActionModalRoot');
  if (!root || root.classList.contains('hidden')) return false;
  if (root.getAttribute('data-v44-modal-kind') === 'grail_diff_confirm') {
    root.classList.add('hidden');
    root.innerHTML = '';
    root.removeAttribute('data-v44-modal-kind');
    return true;
  }
  return false;
}

export function executeGrailWaypointHuntV44(params: {
  readonly wpId: string;
  readonly recDiff: string;
  readonly wpLabelZh?: string;
  readonly catalogId?: string;
  readonly itemLabelZh?: string;
  readonly confirmedDifficultySwitch?: boolean;
}): boolean {
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  const curDiff = String(sl?.difficulty || 'normal');
  const needsDiffSwitch = Boolean(sl && params.recDiff && curDiff !== params.recDiff);

  if (needsDiffSwitch && !params.confirmedDifficultySwitch) {
    const canSwitch = Boolean(Array.isArray(sl?.unlockedDifficulties) && sl.unlockedDifficulties.includes(params.recDiff));
    if (!canSwitch) {
      showToast(`目标追猎难度「${DIFF_LABELS_ZH_V44[params.recDiff] || params.recDiff}」尚未解锁，可先设为追猎目标！`, 'warn');
      return false;
    }
    const root = document.getElementById('v44ActionModalRoot');
    if (root) {
      const currNode = ChronicleRuntime.getCurrentDagNode?.();
      const curPosZh = `${DIFF_LABELS_ZH_V44[curDiff] || curDiff} · ${currNode ? `D${currNode.depth ?? 0} ${currNode.name || ''}` : '营地'}`;
      const targetDiffZh = DIFF_LABELS_ZH_V44[params.recDiff] || params.recDiff;
      root.setAttribute('data-v44-modal-kind', 'grail_diff_confirm');
      root.classList.remove('hidden');
      root.innerHTML = `
        <div id="v44GrailDiffConfirmDialog" role="dialog" aria-modal="true" aria-label="确认切换难度追猎" class="w-full max-w-md p-4 rounded-xl bg-[#16120E] border-2 border-amber-500/85 shadow-2xl space-y-3 text-xs text-[#E8D8BC]">
          <div class="gothic-title text-sm font-bold text-amber-200">⚠ 即将切换难度前往追猎</div>
          <div class="p-2.5 rounded bg-[#100D0A] border border-[#3A2F22] space-y-1 mono-num">
            <div>当前进度：<strong>${esc(curPosZh)}</strong></div>
            <div>目标猎场：<strong class="text-amber-200">${esc(targetDiffZh)} · ${esc(params.wpLabelZh || params.wpId)}</strong></div>
          </div>
          <div class="space-y-1 text-[#D8C7AB]">
            <div class="font-semibold text-rose-200">此次切换难度将会：</div>
            <div>· 结束当前正在进行的远征进度</div>
            <div>· 重置当前远征连胜计数</div>
            <div>· 尝试将背包内未锁定装备存入共享仓库</div>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#332B21]">
            ${params.catalogId ? `<button type="button" data-v44-grail-confirm-track="${esc(params.catalogId)}" data-v44-grail-confirm-label="${esc(params.itemLabelZh || '')}" class="px-3 py-1.5 ruin-btn text-xs text-amber-200 font-semibold pd-touch-target">📌 仅追踪目标</button>` : ''}
            <button type="button" data-v44-grail-confirm-cancel="1" class="px-3 py-1.5 ruin-btn text-xs pd-touch-target">取消</button>
            <button id="btnV44ConfirmGrailDiffSwitch" type="button" data-v44-grail-confirm-go="1" data-v44-hunt-wp="${esc(params.wpId)}" data-v44-hunt-diff="${esc(params.recDiff)}" data-v44-hunt-label="${esc(params.wpLabelZh || '')}" class="px-3.5 py-1.5 ruin-btn-ember text-xs font-bold pd-touch-target">确认切换并前往 →</button>
          </div>
        </div>
      `;
      return false;
    }
    return false;
  }

  closeGrailHuntConfirmModalV44();
  if (needsDiffSwitch) {
    const switched = ChronicleRuntime.switchSlotDifficulty?.(params.recDiff, true);
    if (!switched) {
      showToast('难度切换未成功，未更改当前远征进度。', 'warn');
      return false;
    }
  }

  const ok = Boolean(ChronicleRuntime.selectDirectWaypoint?.(params.wpId));
  if (!ok) {
    showToast(`暂无法直传【${params.wpLabelZh || params.wpId}】（该古路点尚未在当前难度解锁或仓库已满），未切换至其他无关猎场。`, 'warn');
    renderAll();
    return false;
  }
  switchMainTab('battle');
  setBattleAdjustExpeditionDrawerOpenV44(true);
  showToast(`已直传【${params.wpLabelZh || params.wpId}】开启追猎！`, 'gold');
  renderAll();
  return true;
}

export function renderGrailOneMissingTrackerDomV44(v41Opt?: V41LiveSession | null): void {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('v44GrailOneMissingTracker');
  if (!box) return;
  const v41 = v41Opt ?? getActiveV41LiveSession();
  if (!v41) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  const curDiff = String(sl?.difficulty || 'normal');
  const targets = evaluateGrailOneMissingTrackerV44({
    session: v41.getSession(),
    hostSlot: sl,
  });
  if (targets.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  const shown: readonly GrailOneMissingTargetV44[] = targets.slice(0, 4);
  box.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#4A3B28] pb-1.5">
      <span class="gothic-title text-xs sm:text-sm font-bold text-[#F3DFB9]">✦ 圣杯「差 1 件圆满」置顶追踪（${targets.length} 项即将集齐）</span>
      <span class="text-[11px] mono-num text-[#B8A992]">优先匹配当前难度有效猎场 · 支持非侵入式目标追踪</span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
      ${shown
        .map((t) => {
          const goalId = `grail_item:${t.missingCatalogId}`;
          const pinned = isGoalPinnedV44(goalId);
          const diffWarn = curDiff !== t.recommendedDifficulty
            ? `（需切${DIFF_LABELS_ZH_V44[t.recommendedDifficulty] || t.recommendedDifficulty}难度）`
            : '';
          return `<div data-v44-one-missing-id="${esc(t.missingCatalogId)}" class="p-2.5 rounded bg-[#14100C] border ${t.isActiveMasteryMatch || t.isActiveClassMatch ? 'border-amber-500/80' : 'border-[#3B3022]'} text-xs space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-1">
              <span class="font-bold text-amber-200">${esc(t.groupTitleZh)}</span>
              <span class="px-1.5 py-0.5 rounded bg-black/60 text-[10px] mono-num text-[#D6AC61]">${t.ownedCount}/${t.totalCount}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[#B8A992]">仅缺：</span>
              <span class="font-bold ${rarityTextClassV41(t.missingRarity)}">◇ ${esc(t.missingItemLabelZh)}</span>
              <span class="text-[10px] text-[#9C8D78]">(${esc(RARITY_LABELS_ZH_V41[t.missingRarity])})</span>
            </div>
            <div class="text-[11px] text-[#C8BBA5] leading-snug">
              推荐追猎路点：<strong class="text-[#E9D8B7]">${esc(t.recommendedWaypointLabelZh)}</strong> · ${esc(t.targetMonsterOrSourceZh)}
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1">
              <span class="text-[10px] ${t.waypointUnlockedNow ? 'text-emerald-300' : 'text-amber-300/90'}">${t.waypointUnlockedNow ? '✓ 路点已解锁' : esc(t.unlockHintZh)}</span>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" data-grail-card-open="${esc(t.missingCatalogId)}" class="px-2 py-0.5 ruin-btn text-[11px] pd-touch-chip">查看掉落</button>
                <button type="button" data-v44-pin-grail-goal="${esc(t.missingCatalogId)}" data-v44-pin-grail-label="${esc(t.missingItemLabelZh)}" class="px-2 py-0.5 ruin-btn text-[11px] text-amber-200 pd-touch-chip">${pinned ? '📌 已追踪' : '📌 设为追猎目标'}</button>
                <button type="button" data-v44-grail-hunt-wp="${esc(t.recommendedWaypointId)}" data-v44-grail-hunt-diff="${esc(t.recommendedDifficulty)}" data-v44-grail-hunt-label="${esc(t.recommendedWaypointLabelZh)}" data-v44-grail-hunt-cat="${esc(t.missingCatalogId)}" data-v44-grail-hunt-item="${esc(t.missingItemLabelZh)}" class="px-2.5 py-0.5 ruin-btn-ember text-[11px] font-semibold pd-touch-chip">
                  立即前往${esc(diffWarn)} →
                </button>
              </div>
            </div>
          </div>`;
        })
        .join('')}
    </div>
  `;
}

export function bindV44GrailAndCodexLoopEvents(): void {
  if (typeof document === 'undefined') return;
  const appRoot = document.getElementById('app') ?? document.body;
  if (!appRoot || (appRoot as any)._v44GrailCodexBound) return;
  (appRoot as any)._v44GrailCodexBound = true;

  appRoot.addEventListener(
    'click',
    (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const openTermBtn = target.closest('[data-v44-open-codex-term]') as HTMLElement | null;
      if (openTermBtn) {
        ev.preventDefault();
        const kw = openTermBtn.getAttribute('data-v44-open-codex-term') || '';
        const label = openTermBtn.getAttribute('data-v44-codex-origin') || undefined;
        openCodexWithContextSnapshotV44(kw, label, openTermBtn);
        return;
      }

      const pinGrailBtn = target.closest('[data-v44-pin-grail-goal]') as HTMLElement | null;
      if (pinGrailBtn) {
        const catId = pinGrailBtn.getAttribute('data-v44-pin-grail-goal') || '';
        const lbl = pinGrailBtn.getAttribute('data-v44-pin-grail-label') || catId;
        if (catId) {
          togglePinGoalV44({ id: `grail_item:${catId}`, kind: 'grail_item', catalogId: catId, labelZh: lbl });
          renderGrailOneMissingTrackerDomV44();
        }
        return;
      }

      const huntBtn = target.closest('[data-v44-grail-hunt-wp]') as HTMLElement | null;
      if (huntBtn) {
        executeGrailWaypointHuntV44({
          wpId: huntBtn.getAttribute('data-v44-grail-hunt-wp') || '',
          recDiff: huntBtn.getAttribute('data-v44-grail-hunt-diff') || '',
          wpLabelZh: huntBtn.getAttribute('data-v44-grail-hunt-label') || '',
          catalogId: huntBtn.getAttribute('data-v44-grail-hunt-cat') || '',
          itemLabelZh: huntBtn.getAttribute('data-v44-grail-hunt-item') || '',
          confirmedDifficultySwitch: false,
        });
        return;
      }

      if (target.closest('[data-v44-grail-confirm-cancel]')) {
        closeGrailHuntConfirmModalV44();
        return;
      }

      const trackOnlyBtn = target.closest('[data-v44-grail-confirm-track]') as HTMLElement | null;
      if (trackOnlyBtn) {
        const catId = trackOnlyBtn.getAttribute('data-v44-grail-confirm-track') || '';
        const lbl = trackOnlyBtn.getAttribute('data-v44-grail-confirm-label') || catId;
        if (catId) togglePinGoalV44({ id: `grail_item:${catId}`, kind: 'grail_item', catalogId: catId, labelZh: lbl });
        closeGrailHuntConfirmModalV44();
        renderGrailOneMissingTrackerDomV44();
        return;
      }

      const confirmGoBtn = target.closest('[data-v44-grail-confirm-go]') as HTMLElement | null;
      if (confirmGoBtn) {
        executeGrailWaypointHuntV44({
          wpId: confirmGoBtn.getAttribute('data-v44-hunt-wp') || '',
          recDiff: confirmGoBtn.getAttribute('data-v44-hunt-diff') || '',
          wpLabelZh: confirmGoBtn.getAttribute('data-v44-hunt-label') || '',
          confirmedDifficultySwitch: true,
        });
        return;
      }

      if (target.closest('#btnCodexCrossPageReturn')) {
        ev.preventDefault();
        if (!restoreCodexOriginContextV44()) {
          switchMainTab('battle');
        }
      }
    },
  );
}
