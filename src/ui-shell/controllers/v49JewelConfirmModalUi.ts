/**
 * PerpetualDusk V4.9.0 (M05, M08, M09) · Shared Two-Step Jewel Salvage & Reforge Confirmation Modal
 * Enforces explicit preview, default Cancel focus, focus trap, Esc top-layer close with focus restore,
 * segmented preview list (20/page), settlement drain + lease/session/inventory re-check, and single commitIntent.
 */

import { ChronicleRuntime, projectV41LoadoutToHostGameV4, type V41LiveSession } from '../../core-sim';
import {
  hasPendingV41SettlementsV4,
  waitForV41SettlementDrainV4,
} from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { renderAll, showToast } from './hudAndViewsController';
import { formatJewelPayloadLinesZhV49 } from './inventory/jewelFormatAndSearchV49';
import {
  paginateSliceV49,
  validateJewelConfirmSnapshotV49,
  type JewelConfirmSnapshotV49,
} from './inventory/jewelBoxProjectionV49';
import { renderSafeHtml } from './renderSafeHtml';
import { translateV41ErrorCodeZh } from './v41EquipCompareAndSmartWear';
import { escHtmlV41 } from './v41ItemFormatterZh';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import { isTabLeaseActiveForClocks } from './v41TabLeaseUiController';

export interface OpenJewelConfirmModalOptionsV49 {
  readonly snapshot: JewelConfirmSnapshotV49;
  readonly triggerEl?: HTMLElement | null;
  readonly getCurrentFilterOnlyKey: () => string;
  readonly onRemoveFuseUid?: (uid: string) => void;
  readonly onCommitted: (committedUids: readonly string[], keptUid?: string) => void;
  readonly onInvalidated: () => void;
}

let _activeModal: OpenJewelConfirmModalOptionsV49 | null = null;
let _previewPage = 0;
let _commitInFlight = false;
let _globalListenersBound = false;

export function buildV41HeroSessionKeyV49(v41: V41LiveSession): string {
  const s = v41.getSession();
  return `${s.accountId}:${s.domain}:${s.slotId}:${s.heroMeta.createdLogicalMs}`;
}

export function isJewelConfirmModalOpenV49(): boolean {
  const root = typeof document !== 'undefined' ? document.getElementById('v49JewelConfirmModal') : null;
  return Boolean(root && !root.classList.contains('hidden') && _activeModal);
}

function resolveFallbackFocusTarget(origin: 'inventory' | 'workshop'): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  if (origin === 'workshop') {
    return document.getElementById('v41WsDynamicSubBench') ?? document.getElementById('btnV41WsPreviewQuote');
  }
  return document.getElementById('jewelDrawerHeading') ?? document.getElementById('btnShowMaterialsTab');
}

export function closeJewelConfirmModalV49(restoreFocus = true): void {
  const prev = _activeModal;
  _activeModal = null;
  _previewPage = 0;
  if (typeof document === 'undefined') return;
  const root = document.getElementById('v49JewelConfirmModal');
  if (root) {
    root.classList.add('hidden');
    renderSafeHtml(root, '');
  }
  if (restoreFocus && prev) {
    const trig = prev.triggerEl;
    if (trig && trig.isConnected) {
      const det = trig.closest('details');
      const target = det && !det.open && trig.tagName !== 'SUMMARY'
        ? det.querySelector<HTMLElement>('summary')
        : trig;
      if (target && target.getClientRects().length > 0) {
        target.focus();
      }
      if (!document.activeElement || document.activeElement === document.body) {
        resolveFallbackFocusTarget(prev.snapshot.origin)?.focus();
      }
    } else {
      resolveFallbackFocusTarget(prev.snapshot.origin)?.focus();
    }
  }
}

function renderActiveConfirmModalDom(): void {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('v49JewelConfirmModal');
  const active = _activeModal;
  if (!root || !active) return;

  const snap = active.snapshot;
  const isSalvage = snap.opKind === 'single_salvage' || snap.opKind === 'batch_salvage';
  const titleZh = snap.opKind === 'single_salvage' ? '确认回收单枚宝珠'
    : snap.opKind === 'batch_salvage' ? `确认批量回收宝珠（共 ${snap.orderedEntries.length} 枚）`
    : snap.opKind === 'reroll_rare' ? '确认重铸亮金宝珠'
    : '确认三合一重铸亮金宝珠';
  const submitLabelZh = isSalvage ? '确认回收' : '确认重铸';

  const rareCnt = snap.orderedEntries.filter((e) => e.rarity === 'rare').length;
  const uniqCnt = snap.orderedEntries.length - rareCnt;
  const keptCount = Math.max(0, snap.walletTotalAtOpen - (isSalvage ? snap.orderedEntries.length : snap.opKind === 'fuse_3_rare' ? 2 : 0));

  let summaryBoxHtml = '';
  if (isSalvage) {
    const crossNote = snap.crossPageCount > 0 ? ` · 含非当前页 ${snap.crossPageCount} 枚` : '';
    const shardNote = snap.yieldShards > 0 ? ` · <strong class="text-fuchsia-200">+${snap.yieldShards} 铁匠碎块</strong>` : '';
    summaryBoxHtml = `<div class="p-2.5 rounded-lg bg-[#1a130e] border border-amber-600/60 space-y-1 text-xs">
      <div>当前角色：<strong class="text-amber-200">${escHtmlV41(snap.heroNameZh)}</strong></div>
      <div>待回收明细：<strong class="text-amber-100">${snap.orderedEntries.length} 枚</strong>（亮金 ${rareCnt} · 独特刻面 ${uniqCnt}${crossNote}） · 回收后匣内保留 <strong class="text-emerald-300">${keptCount} 枚</strong></div>
      <div>预计获得：<strong class="text-amber-300">+${snap.yieldGold} 金币</strong> · <strong class="text-sky-300">+${snap.yieldDust} 奥术粉尘</strong>${shardNote}</div>
    </div>`;
  } else if (snap.opKind === 'reroll_rare') {
    summaryBoxHtml = `<div class="p-2.5 rounded-lg bg-[#1a130e] border border-amber-600/60 space-y-1 text-xs">
      <div>当前角色：<strong class="text-amber-200">${escHtmlV41(snap.heroNameZh)}</strong> · 消耗：<strong class="text-amber-300">${snap.costGold} 金币</strong> + <strong class="text-sky-300">${snap.costDust} 奥术粉尘</strong></div>
      <div class="text-[#cbb894]">重铸规则：保留该枚亮金宝珠，将其原有词缀随机重塑为新的 2~3 条亮金属性（已锁定宝珠不可重铸）。</div>
    </div>`;
  } else {
    summaryBoxHtml = `<div class="p-2.5 rounded-lg bg-[#1a130e] border border-amber-600/60 space-y-1 text-xs">
      <div>当前角色：<strong class="text-amber-200">${escHtmlV41(snap.heroNameZh)}</strong> · 消耗：<strong class="text-amber-300">${snap.costGold} 金币</strong> + <strong class="text-sky-300">${snap.costDust} 奥术粉尘</strong></div>
      <div class="text-[#cbb894]">三合一规则：按下方选中顺序，<strong>第 1 枚承载新宝珠（保底 3 词缀）</strong>，第 2、3 枚融合消耗移除；操作后匣内保留 ${keptCount} 枚。</div>
    </div>`;
  }

  const warningHtml = snap.lastCopyFacetWarningZh
    ? `<div data-v49-last-facet-warning="1" class="p-2.5 rounded-lg bg-rose-950/85 border border-rose-500/85 text-rose-100 text-xs font-semibold">⚠ ${escHtmlV41(snap.lastCopyFacetWarningZh)}</div>`
    : '';

  const paged = paginateSliceV49(snap.orderedEntries, _previewPage, 20);
  _previewPage = paged.page;
  const rowsHtml = paged.slice.map((entry, idx) => {
    const absOrder = paged.startOffset + idx + 1;
    const roleBadge = snap.opKind === 'fuse_3_rare'
      ? (absOrder === 1
          ? '<span class="px-1.5 py-0.5 rounded bg-amber-900/90 border border-amber-400 text-amber-100 text-[10px] font-bold">第 1 枚 · 承载结果</span>'
          : `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-600 text-stone-300 text-[10px]">第 ${absOrder} 枚 · 融合消耗</span>`)
      : `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-300 text-[10px] mono-num">#${absOrder}</span>`;
    const removeBtn = snap.opKind === 'fuse_3_rare' && active.onRemoveFuseUid
      ? `<button type="button" data-v49-confirm-remove-fuse-uid="${escHtmlV41(entry.jewelUid)}" ${_commitInFlight ? 'disabled' : ''} class="px-2 py-0.5 ruin-btn text-[11px] text-amber-200 shrink-0 disabled:opacity-35 pd-touch-target">撤换</button>`
      : '';
    return `<div data-v49-confirm-entry-row="${absOrder}" class="p-2 rounded bg-[#120e0b] border border-[#3a2f22] space-y-1 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <div class="flex flex-wrap items-center gap-1.5">
          ${roleBadge}
          <span class="font-bold ${entry.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'}">${escHtmlV41(entry.label)}</span>
          <span class="text-[11px] text-[#b5a388] mono-num">Lv.${entry.reqLevel}</span>
          <span class="text-[10px] text-emerald-300">未锁定</span>
        </div>
        ${removeBtn}
      </div>
      <div class="text-[11px] text-[#e2d2b5]">${escHtmlV41(entry.statLines.join(' · ') || '无附加词缀')}</div>
    </div>`;
  }).join('');

  const previewPagerHtml = paged.pageCount > 1
    ? `<div class="flex items-center justify-center gap-2 pt-1 text-[11px] mono-num">
        <button type="button" data-v49-confirm-page="${paged.page - 1}" ${_commitInFlight || paged.page <= 0 ? 'disabled' : ''} class="px-2.5 py-1 ruin-btn disabled:opacity-35 pd-touch-target">上一页</button>
        <span class="text-[#cbb894]">明细 ${paged.page + 1} / ${paged.pageCount}</span>
        <button type="button" data-v49-confirm-page="${paged.page + 1}" ${_commitInFlight || paged.page >= paged.pageCount - 1 ? 'disabled' : ''} class="px-2.5 py-1 ruin-btn disabled:opacity-35 pd-touch-target">下一页</button>
      </div>`
    : '';

  renderSafeHtml(root, `
    <div id="v49JewelConfirmDialog" role="dialog" aria-modal="true" aria-labelledby="v49JewelConfirmTitle" class="w-full max-w-lg max-h-[90dvh] flex flex-col p-4 rounded-xl bg-[#16120e] border-2 border-amber-500/85 shadow-2xl space-y-3 text-xs text-[#e8d8bc]">
      <div class="flex items-center justify-between gap-2 border-b border-[#3a2f22] pb-2 shrink-0">
        <h3 id="v49JewelConfirmTitle" class="gothic-title text-sm font-bold text-amber-200">${escHtmlV41(titleZh)}</h3>
        <span class="text-[11px] text-[#a89880]">确认前不会扣费或消耗随机种子</span>
      </div>
      <div class="flex-1 overflow-y-auto pr-1 space-y-2">
        ${summaryBoxHtml}
        ${warningHtml}
        <div class="space-y-1.5">${rowsHtml}</div>
        ${previewPagerHtml}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#3a2f22] shrink-0">
        <button id="btnV49JewelConfirmCancel" type="button" data-v49-confirm-act="cancel" ${_commitInFlight ? 'disabled' : ''} class="px-3.5 py-1.5 ruin-btn text-xs font-semibold disabled:opacity-35 pd-touch-target">取消</button>
        <button id="btnV49JewelConfirmSubmit" type="button" data-v49-confirm-act="submit" ${_commitInFlight ? 'disabled' : ''} class="px-4 py-1.5 ${isSalvage ? 'bg-rose-900 hover:bg-rose-800 border border-rose-400 text-rose-50 rounded' : 'ruin-btn-ember'} text-xs font-bold disabled:opacity-40 pd-touch-target">${escHtmlV41(_commitInFlight ? '处理中…' : submitLabelZh)}</button>
      </div>
    </div>
  `);
}

async function executeConfirmedJewelCommit(): Promise<void> {
  const active = _activeModal;
  if (!active || _commitInFlight) return;
  _commitInFlight = true;
  renderActiveConfirmModalDom();

  try {
    if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
    const v41 = getActiveV41LiveSession();
    if (!v41) {
      closeJewelConfirmModalV49(true);
      showToast('当前无有效角色会话，已取消操作。', 'warn');
      return;
    }
    for (let step = 0; step < 8 && (hasPendingV41SettlementsV4() || v41.hasPendingWrites()); step += 1) {
      if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
      if (v41.hasPendingWrites()) await v41.waitForPendingWrites();
    }
    if (_activeModal !== active || getActiveV41LiveSession() !== v41) return;

    const curSess = v41.getSession();
    const check = validateJewelConfirmSnapshotV49({
      snapshot: active.snapshot,
      currentHeroKey: buildV41HeroSessionKeyV49(v41),
      currentFilterOnlyKey: active.getCurrentFilterOnlyKey(),
      currentWallet: curSess.wallet,
      isLeaseActive: isTabLeaseActiveForClocks(),
    });
    if (!check.ok) {
      closeJewelConfirmModalV49(true);
      active.onInvalidated();
      showToast(check.reasonZh ?? '宝珠状态已变化，请重新核对后再确认。', 'warn');
      return;
    }

    const snap = active.snapshot;
    const orderedUids = snap.orderedEntries.map((e) => e.jewelUid);
    if (snap.opKind === 'single_salvage' || snap.opKind === 'batch_salvage') {
      const res = await v41.commitIntent({
        kind: 'salvage_jewels_v48',
        expectedRev: curSess.rev,
        jewelUids: orderedUids,
      });
      const liveAfter = getActiveV41LiveSession();
      if (_activeModal !== active || liveAfter !== v41 || buildV41HeroSessionKeyV49(liveAfter) !== snap.heroKey) {
        if (_activeModal === active) closeJewelConfirmModalV49(false);
        return;
      }
      if (!res.ok) {
        _commitInFlight = false;
        renderActiveConfirmModalDom();
        active.onInvalidated();
        showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        return;
      }
      closeJewelConfirmModalV49(false);
      projectV41LoadoutToHostGameV4(v41);
      active.onCommitted(orderedUids);
      const shardPart = snap.yieldShards > 0 ? ` +${snap.yieldShards}碎块` : '';
      showToast(`♻ 已回收 ${orderedUids.length} 枚宝珠：+${snap.yieldGold}金币 +${snap.yieldDust}粉尘${shardPart}`, 'gold');
      resolveFallbackFocusTarget(snap.origin)?.focus();
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
      return;
    }

    const mode = snap.opKind === 'fuse_3_rare' ? 'fuse_3_rare' : 'reroll_rare';
    const res = await v41.commitIntent({
      kind: 'reforge_jewel_v48',
      expectedRev: curSess.rev,
      mode,
      jewelUids: orderedUids,
    });
    const liveAfter = getActiveV41LiveSession();
    if (_activeModal !== active || liveAfter !== v41 || buildV41HeroSessionKeyV49(liveAfter) !== snap.heroKey) {
      if (_activeModal === active) closeJewelConfirmModalV49(false);
      return;
    }
    if (!res.ok) {
      _commitInFlight = false;
      renderActiveConfirmModalDom();
      active.onInvalidated();
      showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
      return;
    }
    const keepUid = orderedUids[0];
    const updated = v41.getSession().wallet.jewels.find((j) => j.jewelUid === keepUid);
    const summary = updated ? formatJewelPayloadLinesZhV49(updated.payload).join(' · ') : '';
    closeJewelConfirmModalV49(false);
    projectV41LoadoutToHostGameV4(v41);
    active.onCommitted(orderedUids, keepUid);
    showToast(
      mode === 'fuse_3_rare'
        ? `🎲 三合一重铸完成（保底 3 词缀）：${summary}`
        : `🎲 亮金宝珠重铸完成：${summary}`,
      'gold',
    );
    resolveFallbackFocusTarget(snap.origin)?.focus();
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
  } finally {
    _commitInFlight = false;
  }
}

function bindModalRootClickOnce(root: HTMLElement): void {
  if ((root as any)._v49JewelConfirmClickBound) return;
  (root as any)._v49JewelConfirmClickBound = true;
  root.addEventListener('click', async (ev) => {
    if (!isJewelConfirmModalOpenV49()) return;
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    if (target === root || target.closest('[data-v49-confirm-act="cancel"]')) {
      ev.stopImmediatePropagation?.();
      ev.stopPropagation?.();
      if (!_commitInFlight) closeJewelConfirmModalV49(true);
      return;
    }
    if (target.closest('[data-v49-confirm-act="submit"]')) {
      ev.stopImmediatePropagation?.();
      ev.stopPropagation?.();
      await executeConfirmedJewelCommit();
      return;
    }
    const pageBtn = target.closest('[data-v49-confirm-page]') as HTMLElement | null;
    if (pageBtn) {
      ev.stopImmediatePropagation?.();
      ev.stopPropagation?.();
      if (_commitInFlight) return;
      _previewPage = Math.max(0, Number(pageBtn.getAttribute('data-v49-confirm-page')) || 0);
      renderActiveConfirmModalDom();
      return;
    }
    const rmFuseBtn = target.closest('[data-v49-confirm-remove-fuse-uid]') as HTMLElement | null;
    if (rmFuseBtn && _activeModal?.onRemoveFuseUid) {
      ev.stopImmediatePropagation?.();
      ev.stopPropagation?.();
      if (_commitInFlight) return;
      const uid = rmFuseBtn.getAttribute('data-v49-confirm-remove-fuse-uid') || '';
      const cb = _activeModal.onRemoveFuseUid;
      closeJewelConfirmModalV49(true);
      cb(uid);
    }
  });
}

function bindGlobalJewelConfirmListenersOnce(): void {
  if (_globalListenersBound || typeof document === 'undefined') return;
  _globalListenersBound = true;

  document.addEventListener('keydown', (ev) => {
    if (!isJewelConfirmModalOpenV49()) return;
    const dialog = document.getElementById('v49JewelConfirmDialog');
    if (!dialog) return;

    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      ev.stopPropagation();
      if (!_commitInFlight) closeJewelConfirmModalV49(true);
      return;
    }
    if (ev.key === 'Tab') {
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;
      if (ev.shiftKey && (activeEl === first || !dialog.contains(activeEl))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (activeEl === last || !dialog.contains(activeEl))) {
        ev.preventDefault();
        first.focus();
      }
    }
    ev.stopPropagation();
  }, true);
}

export function openJewelConfirmModalV49(opts: OpenJewelConfirmModalOptionsV49): void {
  bindGlobalJewelConfirmListenersOnce();
  if (_commitInFlight || typeof document === 'undefined') return;
  _activeModal = opts;
  _previewPage = 0;
  const root = document.getElementById('v49JewelConfirmModal');
  if (!root) return;
  bindModalRootClickOnce(root);
  root.classList.remove('hidden');
  renderActiveConfirmModalDom();
  const cancelBtn = document.getElementById('btnV49JewelConfirmCancel') as HTMLButtonElement | null;
  cancelBtn?.focus();
}
