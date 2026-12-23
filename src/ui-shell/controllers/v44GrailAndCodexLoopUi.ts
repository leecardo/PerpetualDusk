/**
 * PerpetualDusk V4.4 (`v4.4.0.4` · V4.4-M04) · Holy Grail "1-Missing Completion" Top Tracker
 * & Pioneer Codex Contextual Return Controller (restoring exact tab, item UID, filters & scroll offset).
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
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

export interface CodexReturnContextSnapshotV44 {
  readonly identitySig: string;
  readonly fromTab: 'inventory' | 'character' | 'workshop' | 'grail' | 'battle';
  readonly originLabelZh: string;
  readonly windowScrollY: number;
  readonly inventorySnap: V41InventoryContextSnapshotV44 | null;
  readonly characterSubTab: string;
  readonly characterTreeMode: 'primary' | 'secondary';
  readonly workshopTab: string;
  readonly focusedWorkshopItemUid: string;
  readonly grailCategoryFilter: string;
  readonly grailStatusFilter: string;
  readonly grailMasteryFilter: string;
  readonly grailSearchQuery: string;
  readonly grailPinnedTipKey: string;
  readonly grailGridScrollTop: number;
}

const _codexContextStackV44: CodexReturnContextSnapshotV44[] = [];

function getIdentitySigV44(): string {
  const v41 = getActiveV41LiveSession();
  if (v41) return `${v41.getSession().domain}:${v41.getSession().slotId}`;
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  return `${sl?.realm || 'softcore'}:${sl?.slotId || 'default'}`;
}

function readActiveCharSubTabV44(): string {
  if (typeof document === 'undefined') return 'overview';
  for (const id of ['overview', 'skills', 'details', 'tactics']) {
    const pane = document.querySelector<HTMLElement>(`[data-char-pane="${id}"]`);
    if (pane && !pane.classList.contains('hidden')) return id;
  }
  return 'overview';
}

export function openCodexWithContextSnapshotV44(termKeyword: string, originLabelZh?: string): void {
  if (typeof document === 'undefined') return;
  const idSig = getIdentitySigV44();
  const curTabRaw = String(Game.activeTab || 'battle');
  const fromTab = (['inventory', 'character', 'workshop', 'grail', 'battle'].includes(curTabRaw)
    ? curTabRaw
    : 'battle') as CodexReturnContextSnapshotV44['fromTab'];
  const g = globalThis as Record<string, any>;
  const secPane = document.getElementById('charSecondaryMasteryPanel');
  const treeMode: 'primary' | 'secondary' =
    secPane && !secPane.classList.contains('hidden') ? 'secondary' : 'primary';

  if (fromTab !== 'codex' as string) {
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
      characterSubTab: readActiveCharSubTabV44(),
      characterTreeMode: treeMode,
      workshopTab: String(Game.workshopTab || 'runeword'),
      focusedWorkshopItemUid: String(g.PerpetualDuskV41?.focusedWorkshopItemUid || ''),
      grailCategoryFilter: String((Game as any).grailCategoryFilter || 'all'),
      grailStatusFilter: String((Game as any).grailStatusFilter || 'all'),
      grailMasteryFilter: String((Game as any).grailMasteryFilter || ''),
      grailSearchQuery: String((Game as any).grailSearchQuery || ''),
      grailPinnedTipKey: String((Game as any)._grailPinnedTipKey || ''),
      grailGridScrollTop: Number(document.getElementById('grailCollectionGrid')?.scrollTop || 0),
    };
    if (_codexContextStackV44.length > 0 && _codexContextStackV44[0].identitySig !== idSig) {
      _codexContextStackV44.length = 0;
    }
    _codexContextStackV44.push(snap);
    if (_codexContextStackV44.length > 8) _codexContextStackV44.shift();
  }

  const kw = termKeyword.trim();
  SanctuaryBuildAndCodex.codexQuery = kw;
  switchMainTab('codex');
  const topInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
  if (topInp) topInp.value = kw;
  const catInp = document.getElementById('inpV41CodexKeyword') as HTMLInputElement | null;
  if (catInp) catInp.value = kw;
  SanctuaryBuildAndCodex.renderCodexView?.(true);
  (document.getElementById('btnV41CodexSearch') as HTMLElement | null)?.click?.();

  const retBtn = document.getElementById('btnCodexCrossPageReturn');
  const latest = _codexContextStackV44[_codexContextStackV44.length - 1];
  if (retBtn && latest) {
    retBtn.textContent = `← 返回${latest.originLabelZh}`;
    retBtn.classList.remove('hidden');
  }
}

export function hasPendingCodexContextReturnV44(): boolean {
  return _codexContextStackV44.length > 0;
}

export function restoreCodexOriginContextV44(): boolean {
  if (_codexContextStackV44.length === 0) return false;
  const snap = _codexContextStackV44.pop()!;
  if (snap.identitySig !== getIdentitySigV44()) {
    _codexContextStackV44.length = 0;
    document.getElementById('btnCodexCrossPageReturn')?.classList.add('hidden');
    return false;
  }

  if (_codexContextStackV44.length === 0) {
    document.getElementById('btnCodexCrossPageReturn')?.classList.add('hidden');
  }

  if (snap.fromTab === 'inventory' && snap.inventorySnap) {
    switchMainTab('inventory');
    restoreV41InventoryUiSnapshotV44(snap.inventorySnap);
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
    const grid = document.getElementById('grailCollectionGrid');
    if (grid) grid.scrollTop = snap.grailGridScrollTop;
  } else if (snap.fromTab === 'workshop') {
    const g = globalThis as Record<string, any>;
    if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = snap.focusedWorkshopItemUid;
    Game.workshopTab = snap.workshopTab as any;
    switchMainTab('workshop');
    document.getElementById(`wsNavBtn_${snap.workshopTab}`)?.click();
  } else if (snap.fromTab === 'character') {
    switchMainTab('character');
    document.querySelector<HTMLElement>(`[data-char-subtab="${snap.characterSubTab}"]`)?.click();
    if (snap.characterSubTab === 'skills') {
      document.querySelector<HTMLElement>(`[data-char-tree-toggle="${snap.characterTreeMode}"]`)?.click();
    }
  } else {
    switchMainTab('battle');
  }

  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, snap.windowScrollY);
  }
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
      <span class="text-[11px] mono-num text-[#B8A992]">绑定真实掉落古路点与定向特绿池</span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
      ${shown
        .map(
          (t) => `<div data-v44-one-missing-id="${esc(t.missingCatalogId)}" class="p-2.5 rounded bg-[#14100C] border ${t.isActiveMasteryMatch || t.isActiveClassMatch ? 'border-amber-500/80' : 'border-[#3B3022]'} text-xs space-y-1">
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
              <span class="text-[10px] ${t.waypointUnlockedNow ? 'text-emerald-300' : 'text-amber-300/90'}">${t.waypointUnlockedNow ? '✓ 当前路点已解锁可直传' : esc(t.unlockHintZh)}</span>
              <div class="flex items-center gap-1.5">
                <button type="button" data-grail-card-open="${esc(t.missingCatalogId)}" class="px-2 py-0.5 ruin-btn text-[11px]">查看属性</button>
                <button type="button" data-v44-grail-hunt-wp="${esc(t.recommendedWaypointId)}" data-v44-grail-hunt-diff="${esc(t.recommendedDifficulty)}" class="px-2.5 py-0.5 ruin-btn-ember text-[11px] font-semibold">
                  前往路点追猎 →
                </button>
              </div>
            </div>
          </div>`,
        )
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
        openCodexWithContextSnapshotV44(kw, label);
        return;
      }

      const huntBtn = target.closest('[data-v44-grail-hunt-wp]') as HTMLElement | null;
      if (huntBtn) {
        const wpId = huntBtn.getAttribute('data-v44-grail-hunt-wp') || '';
        const recDiff = huntBtn.getAttribute('data-v44-grail-hunt-diff') || '';
        switchMainTab('battle');
        setBattleAdjustExpeditionDrawerOpenV44(true);
        const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
        if (sl && recDiff && Array.isArray(sl.unlockedDifficulties) && sl.unlockedDifficulties.includes(recDiff) && sl.difficulty !== recDiff) {
          ChronicleRuntime.switchSlotDifficulty?.(recDiff, true);
        }
        const ok = ChronicleRuntime.selectDirectWaypoint?.(wpId);
        if (!ok) {
          ChronicleRuntime.setBattleTrackMode?.('waypoint');
          showToast('已打开古路点直传面板，击败对应幕守关魔神后即可直传该猎场。', 'info');
        } else {
          showToast('已直传目标掉落古路点开启追猎！', 'gold');
        }
        renderAll();
        return;
      }

      if (target.closest('#btnCodexCrossPageReturn') && hasPendingCodexContextReturnV44()) {
        ev.preventDefault();
        restoreCodexOriginContextV44();
      }
    },
  );
}
