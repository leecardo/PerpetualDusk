/**
 * PerpetualDusk V4.4 (`v4.4.0.3` · V4.4-M03) · Inventory L1/L2/L3 UI Helpers,
 * Honest 3-Class Comparison Card, Post-Run Loot Triage Bar & Shared Six-Color Gem Batch Combine Bar
 */

import {
  createInventoryL1ContextV44,
  evaluateBatchCombineGemsV44,
  evaluateBatchCombineRunesV44,
  evaluateInventoryItemL1V44,
  evaluateInventoryItemL2V44,
  evaluateInventoryItemL3V44,
  evaluatePostRunLootTriageV44,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  GEM_COLOR_LABELS_ZH_V44,
  GEM_COLORS_V44,
  HERO_SLOT_LABELS_ZH_V41,
  type BatchCombineRunesOutcomeV44,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type GemBatchCombineModeV44,
  type GemColorV41,
  type HeroEquipSlotV41,
  type HonestComparisonReportV44,
  type InventoryItemL1StaticV44,
  type InventoryItemL2TriageV44,
  type PostRunLootTriageSummaryV44,
  type RuneCascadeBlockedHintV44,
  type RuneIdV41,
  type V41LiveSession,
} from '../../core-sim';
import { hasPendingV41SettlementsV4, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { showToast } from './hudAndViewsController';
import { executeSmartHeroEquipV41, translateV41ErrorCodeZh } from './v41EquipCompareAndSmartWear';
import { renderSafeHtml } from './renderSafeHtml';
import { openV41BatchSalvagePreviewModal } from './v41InventoryP2Overlays';
import { escHtmlV41, rarityTextClassV41, renderFullItemTooltipHtmlV41 } from './v41ItemFormatterZh';
import { getItemWearDiagnosticV41 } from './v41ItemRequirements';

export function renderRoleTagBadgesHtmlV44(
  l1: InventoryItemL1StaticV44,
  l2?: InventoryItemL2TriageV44 | null,
): string {
  const pills: string[] = [];
  if (l2?.worthComparing) {
    pills.push(
      `<span data-v44-tag="worth_compare" class="px-1.5 py-0.5 rounded bg-emerald-950/75 border border-emerald-500/70 text-emerald-200 text-[11px] font-semibold">[值得比较]</span>`,
    );
  }
  if (l1.isFirstGrail) {
    pills.push(
      `<span data-v44-tag="first_grail" class="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-400/75 text-amber-200 text-[11px] font-semibold">[首次圣杯]</span>`,
    );
  }
  if (l1.isRunewordBase) {
    pills.push(
      `<span data-v44-tag="runeword_base" class="px-1.5 py-0.5 rounded bg-stone-900 border border-amber-600/60 text-amber-100 text-[11px]">[符语底材]</span>`,
    );
  }
  if (l1.isMercUsable) {
    pills.push(
      `<span data-v44-tag="merc_usable" class="px-1.5 py-0.5 rounded bg-teal-950/65 border border-teal-600/60 text-teal-200 text-[11px]">[随从可用]</span>`,
    );
  }
  if (l1.isCrossClassTreasure) {
    pills.push(
      `<span data-v44-tag="cross_class" class="px-1.5 py-0.5 rounded bg-fuchsia-950/65 border border-fuchsia-600/60 text-fuchsia-200 text-[11px]">[跨职珍品]</span>`,
    );
  }
  return pills.join('');
}

export function renderPostRunLootTriageBarHtmlV44(
  triage: PostRunLootTriageSummaryV44,
  activeDecisionFilter: string,
  isStash: boolean,
  containerItems?: readonly EquipmentInstanceV41[],
): string {
  if (triage.totalItems === 0) return '';
  const worthActive = activeDecisionFilter === 'worth_compare';
  const salvCnt = triage.safeSalvageCandidates.length;
  const reviewCnt = triage.worthCompareUids.length;
  const byUid = containerItems ? new Map(containerItems.map((it) => [it.itemUid, it])) : null;
  const quickChips = byUid
    ? triage.worthCompareUids
        .slice(0, 3)
        .map((uid) => {
          const it = byUid.get(uid);
          if (!it) return '';
          const nm = formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41);
          return `<button type="button" data-v41-select-uid="${escHtmlV41(uid)}" data-v47-harvest-compare-uid="${escHtmlV41(uid)}" class="px-2 py-0.5 rounded bg-emerald-950/75 border border-emerald-500/70 text-emerald-100 text-[11px] font-semibold pd-touch-chip">🔍 对比【${escHtmlV41(nm)}】</button>`;
        })
        .filter(Boolean)
        .join('')
    : '';
  return `<div class="space-y-1.5"><div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex flex-wrap items-center gap-1.5 text-xs">
      <span class="font-bold text-amber-200">${isStash ? '仓库分类筛查：' : '本次收获整理：'}</span>
      <button type="button" data-v41-decision="${worthActive ? 'all' : 'worth_compare'}" class="px-2 py-0.5 rounded border text-xs font-semibold pd-touch-chip ${worthActive ? 'bg-emerald-900/80 border-emerald-400 text-emerald-100' : 'bg-emerald-950/60 border-emerald-600/60 text-emerald-200 hover:border-emerald-400'}">
        ✦ 值得比较 ${reviewCnt} 件
      </button>
      <span class="px-2 py-0.5 rounded bg-stone-900/90 border border-amber-700/45 text-amber-100 text-xs" title="自动保护：🔒锁定、含镶嵌物、★T0太古、+技能、符语底材、首次圣杯、暗金/套装/特绿/符语/手工橙装及高阶4词亮金">
        🛡 圣杯/底材/锁保保留 ${triage.keepProtectedUids.length} 件
      </span>
      <span class="px-2 py-0.5 rounded bg-stone-900/90 border border-stone-700 text-[#cbb894] text-xs">
        ♻ 可安全分解过渡装 ${salvCnt} 件${salvCnt > 0 ? ` (+${triage.safeSalvageGold}G / +${triage.safeSalvageDust}尘)` : ''}
      </span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      ${
        reviewCnt > 0 || salvCnt > 0
          ? `<button id="${isStash ? 'btnV44StartStashTriageFlow' : 'btnV44StartBagTriageFlow'}" type="button" data-v44-start-harvest-triage="1" class="px-2.5 py-1 ruin-btn-ember text-xs font-bold pd-touch-chip">
               ▶ 开始连续整理${reviewCnt > 0 ? ` (${reviewCnt})` : ''}
             </button>`
          : ''
      }
      ${
        salvCnt > 0
          ? `<button id="${isStash ? 'btnV44StashTriageSalvage' : 'btnV44BagTriageSalvage'}" type="button" data-v44-triage-salvage="1" class="px-2.5 py-1 ruin-btn text-xs text-rose-200 font-semibold pd-touch-chip">
               ♻ 预览清理过渡装 (${salvCnt})
             </button>`
          : ''
      }
    </div>
  </div>${quickChips ? `<div data-v47-harvest-quick-chips="1" class="flex flex-wrap items-center gap-1.5">${quickChips}</div>` : ''}</div>`;
}

interface HarvestTriageSessionV44 {
  readonly isStash: boolean;
  readonly queueUids: string[];
  cursor: number;
  readonly markedSalvageUids: Set<string>;
  readonly keptCount: { equipped: number; locked: number; stashed: number; skipped: number };
  readonly onUpdated: () => void;
}

let _activeHarvestTriageV44: HarvestTriageSessionV44 | null = null;

export function closeHarvestTriageModalV44(): boolean {
  const root = document.getElementById('v44ActionModalRoot');
  if (root && !root.classList.contains('hidden') && root.getAttribute('data-v44-modal-kind') === 'harvest_triage') {
    _activeHarvestTriageV44 = null;
    root.classList.add('hidden');
    renderSafeHtml(root, '');
    root.removeAttribute('data-v44-modal-kind');
    return true;
  }
  _activeHarvestTriageV44 = null;
  return false;
}

function renderHarvestTriageModalDomV44(v41: V41LiveSession): void {
  const root = document.getElementById('v44ActionModalRoot');
  const st = _activeHarvestTriageV44;
  if (!root || !st) return;
  const sess = v41.getSession();
  const containerList = st.isStash ? (sess.stash ?? []) : sess.inventory;
  const byUid = new Map(containerList.map((it) => [it.itemUid, it]));
  const l1Ctx = createInventoryL1ContextV44(sess, v41.getCompiledLoadout(), FORMAL_CATALOG_V41);
  const triage = evaluatePostRunLootTriageV44(containerList, l1Ctx);

  while (st.cursor < st.queueUids.length && !byUid.has(st.queueUids[st.cursor])) {
    st.cursor += 1;
  }

  root.setAttribute('data-v44-modal-kind', 'harvest_triage');
  root.classList.remove('hidden');

  if (st.cursor >= st.queueUids.length) {
    const markedItems = [...st.markedSalvageUids].map((u) => byUid.get(u)).filter((x): x is EquipmentInstanceV41 => Boolean(x));
    const safeMap = new Map<string, EquipmentInstanceV41>();
    for (const it of triage.safeSalvageCandidates) safeMap.set(it.itemUid, it);
    for (const it of markedItems) safeMap.set(it.itemUid, it);
    const totalSalvageList = Array.from(safeMap.values());
    renderSafeHtml(root, `
      <div id="v44HarvestTriageDialog" role="dialog" aria-modal="true" aria-label="本次收获连续整理完成" class="w-full max-w-xl p-4 rounded-xl bg-[#16120E] border-2 border-amber-500/85 shadow-2xl space-y-3 text-xs text-[#E8D8BC]">
        <div class="flex items-center justify-between gap-2 border-b border-[#3A2F22] pb-2">
          <span class="gothic-title text-sm font-bold text-amber-200">✦ 本次收获整理完成</span>
          <button type="button" data-v44-triage-act="close" class="px-2.5 py-1 ruin-btn text-xs pd-touch-chip">完成并关闭</button>
        </div>
        <div class="p-3 rounded bg-[#100D0A] border border-[#33291E] grid grid-cols-2 sm:grid-cols-4 gap-2 text-center mono-num">
          <div><div class="text-emerald-300 font-bold text-sm">${st.keptCount.equipped}</div><div class="text-[11px] text-[#A89880]">已穿戴</div></div>
          <div><div class="text-amber-200 font-bold text-sm">${st.keptCount.locked}</div><div class="text-[11px] text-[#A89880]">已锁定保留</div></div>
          <div><div class="text-sky-200 font-bold text-sm">${st.keptCount.stashed}</div><div class="text-[11px] text-[#A89880]">已存仓</div></div>
          <div><div class="text-rose-300 font-bold text-sm">${st.markedSalvageUids.size}</div><div class="text-[11px] text-[#A89880]">标记待拆</div></div>
        </div>
        <div class="text-[#cbb894]">
          合计待清理装备 <strong>${totalSalvageList.length}</strong> 件（含主动标记 ${st.markedSalvageUids.size} 件 + 可安全分解过渡装 ${triage.safeSalvageCandidates.length} 件）。
        </div>
        <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#332B21]">
          <button type="button" data-v44-triage-act="close" class="px-3 py-1.5 ruin-btn text-xs pd-touch-target">保留全部并关闭</button>
          ${totalSalvageList.length > 0 ? `<button id="btnV44TriageConfirmSalvage" type="button" data-v44-triage-act="open_salvage_preview" class="px-3.5 py-1.5 ruin-btn-ember text-xs font-bold pd-touch-target">♻ 预览并批量拆解 (${totalSalvageList.length} 件)</button>` : ''}
        </div>
      </div>
    `);
    return;
  }

  const item = byUid.get(st.queueUids[st.cursor])!;
  const l1 = evaluateInventoryItemL1V44(item, l1Ctx);
  const l2 = evaluateInventoryItemL2V44(item, l1, l1Ctx);
  const base = FORMAL_CATALOG_V41.getBaseById(item.baseId);
  const targetSlot = (l1.primaryHeroSlot ?? base?.allowedHeroSlots[0] ?? null) as HeroEquipSlotV41 | null;
  const compareHtml = renderHonestL3ComparisonSectionHtmlV44({
    v41,
    item,
    capBadgesHtml: '',
    detailRowsHtml: `<div class="text-[11px] text-[#cbb894]">${escHtmlV41(l2.reasonsZh.join(' · ') || '基础属性对比')}</div>`,
  });
  const tooltipHtml = renderFullItemTooltipHtmlV41(item, v41.getCompiledLoadout().activeSetCounts, getItemWearDiagnosticV41(v41, item));
  const categoryBadge = l1.isFirstGrail
    ? '★ 新圣杯收集'
    : l1.isRunewordBase
      ? '⚒ 优质符语底材'
      : '✦ 值得比较';

  renderSafeHtml(root, `
    <div id="v44HarvestTriageDialog" role="dialog" aria-modal="true" aria-label="本次收获连续整理" class="w-full max-w-2xl max-h-[90dvh] flex flex-col p-4 rounded-xl bg-[#16120E] border-2 border-amber-500/85 shadow-2xl space-y-3 text-xs text-[#E8D8BC]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#3A2F22] pb-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="gothic-title text-sm font-bold text-amber-200">${escHtmlV41(categoryBadge)} · ${st.cursor + 1} / ${st.queueUids.length}</span>
          <span class="text-[11px] mono-num text-[#B8A78C]">已标记待拆 ${st.markedSalvageUids.size} 件</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" data-v44-triage-act="finish_now" class="px-2.5 py-1 ruin-btn text-[11px] text-amber-200 pd-touch-chip">进入拆解汇总 →</button>
          <button type="button" data-v44-triage-act="close" class="px-2.5 py-1 ruin-btn text-[11px] pd-touch-chip">退出整理</button>
        </div>
      </div>
      <div class="flex-1 overflow-y-auto pr-1 space-y-2">
        <div class="p-3 rounded-lg bg-[#100D0A] border border-[#3A2F22]">${tooltipHtml}</div>
        ${compareHtml}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#3A2F22] shrink-0">
        <div class="flex flex-wrap items-center gap-1.5">
          ${targetSlot && l1.staticWearable ? `<button id="btnV44TriageEquip" type="button" data-v44-triage-act="equip" data-v44-triage-slot="${escHtmlV41(targetSlot)}" class="px-3 py-1.5 ruin-btn-ember text-xs font-bold pd-touch-target">⚔ 穿戴至${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[targetSlot])}</button>` : ''}
          ${l1.isMercUsable && base?.allowedMercSlots?.[0] && !st.isStash ? `<button id="btnV44TriageEquipMerc" type="button" data-v44-triage-act="equip_merc" data-v44-merc-slot="${escHtmlV41(base.allowedMercSlots[0])}" class="px-3 py-1.5 ruin-btn text-xs text-teal-200 border-teal-600/60 font-semibold pd-touch-target">🛡 随从穿戴</button>` : ''}
          <button id="btnV44TriageLock" type="button" data-v44-triage-act="lock_keep" class="px-3 py-1.5 ruin-btn text-xs text-amber-200 font-semibold pd-touch-target">🔒 锁定保留</button>
          ${!st.isStash ? `<button id="btnV44TriageStash" type="button" data-v44-triage-act="deposit" class="px-3 py-1.5 ruin-btn text-xs text-sky-200 font-semibold pd-touch-target">📦 存入仓库</button>` : ''}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 pd-danger-zone-sep">
          <button id="btnV44TriageMarkSalvage" type="button" data-v44-triage-act="mark_salvage" class="px-3 py-1.5 ruin-btn text-xs text-rose-200 border-rose-700/60 pd-touch-target">♻ 标记拆解</button>
          <button id="btnV44TriageNext" type="button" data-v44-triage-act="next" class="px-3 py-1.5 ruin-btn text-xs pd-touch-target">下一件 →</button>
        </div>
      </div>
    </div>
  `);
}

export function openHarvestContinuousTriageModalV44(params: {
  readonly v41: V41LiveSession;
  readonly isStash: boolean;
  readonly onUpdated: () => void;
}): void {
  const sess = params.v41.getSession();
  const sourceList = params.isStash ? (sess.stash ?? []) : sess.inventory;
  const l1Ctx = createInventoryL1ContextV44(sess, params.v41.getCompiledLoadout(), FORMAL_CATALOG_V41);
  const triage = evaluatePostRunLootTriageV44(sourceList, l1Ctx);
  const queueSet = new Set<string>();
  const ordered: string[] = [];
  const push = (uid: string) => {
    if (!queueSet.has(uid)) {
      queueSet.add(uid);
      ordered.push(uid);
    }
  };
  for (const it of sourceList) {
    const l1 = evaluateInventoryItemL1V44(it, l1Ctx);
    if (l1.isFirstGrail) push(it.itemUid);
  }
  for (const uid of triage.worthCompareUids) push(uid);
  for (const it of sourceList) {
    const l1 = evaluateInventoryItemL1V44(it, l1Ctx);
    if (l1.isRunewordBase) push(it.itemUid);
  }

  _activeHarvestTriageV44 = {
    isStash: params.isStash,
    queueUids: ordered,
    cursor: 0,
    markedSalvageUids: new Set<string>(),
    keptCount: { equipped: 0, locked: 0, stashed: 0, skipped: 0 },
    onUpdated: params.onUpdated,
  };

  const root = document.getElementById('v44ActionModalRoot');
  if (root && !(root as any)._v44HarvestTriageBound) {
    (root as any)._v44HarvestTriageBound = true;
    root.addEventListener('click', async (ev) => {
      if (root.getAttribute('data-v44-modal-kind') !== 'harvest_triage' || !_activeHarvestTriageV44) return;
      const btn = (ev.target as HTMLElement | null)?.closest('[data-v44-triage-act]') as HTMLElement | null;
      if (!btn) return;
      const act = btn.getAttribute('data-v44-triage-act');
      const liveV41 = (globalThis as any).PerpetualDuskV41?.session as V41LiveSession | undefined;
      if (!liveV41) return;
      const stNow = _activeHarvestTriageV44;
      const curUid = stNow.queueUids[stNow.cursor] ?? '';

      if (act === 'close') {
        closeHarvestTriageModalV44();
        stNow.onUpdated();
        return;
      }
      if (act === 'finish_now') {
        stNow.cursor = stNow.queueUids.length;
        renderHarvestTriageModalDomV44(liveV41);
        return;
      }
      if (act === 'open_salvage_preview') {
        const curList = stNow.isStash ? (liveV41.getSession().stash ?? []) : liveV41.getSession().inventory;
        const byU = new Map(curList.map((x) => [x.itemUid, x]));
        const ctxNow = createInventoryL1ContextV44(liveV41.getSession(), liveV41.getCompiledLoadout(), FORMAL_CATALOG_V41);
        const triNow = evaluatePostRunLootTriageV44(curList, ctxNow);
        const map = new Map<string, EquipmentInstanceV41>();
        for (const it of triNow.safeSalvageCandidates) map.set(it.itemUid, it);
        for (const uid of stNow.markedSalvageUids) {
          const found = byU.get(uid);
          if (found && !found.locked) map.set(uid, found);
        }
        const onUp = stNow.onUpdated;
        closeHarvestTriageModalV44();
        openV41BatchSalvagePreviewModal({
          v41: liveV41,
          titleZh: `收获整理批量拆解确认 (${map.size} 件)`,
          candidates: Array.from(map.values()),
          onCommitted: onUp,
        });
        return;
      }

      if ((stNow as any)._busy) return;
      (stNow as any)._busy = true;
      try {
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
        if ((stNow.queueUids[stNow.cursor] ?? '') !== curUid) { renderHarvestTriageModalDomV44(liveV41); return; }
        if (act === 'equip' && curUid) {
          const slot = (btn.getAttribute('data-v44-triage-slot') || 'mainHand') as HeroEquipSlotV41;
          const ok = await executeSmartHeroEquipV41(liveV41, curUid, slot);
          if (ok) { stNow.keptCount.equipped += 1; stNow.cursor += 1; stNow.onUpdated(); }
        } else if (act === 'equip_merc' && curUid) {
          const mercSlot = (btn.getAttribute('data-v44-merc-slot') || 'mercWeapon') as any;
          const r = await liveV41.commitIntent({ kind: 'equip_merc_item', expectedRev: liveV41.getSession().rev, itemUid: curUid, targetSlot: mercSlot });
          if (r.ok) { stNow.keptCount.equipped += 1; stNow.cursor += 1; stNow.onUpdated(); }
          else showToast(translateV41ErrorCodeZh(r.errorCode), 'warn');
        } else if (act === 'lock_keep' && curUid) {
          const curList = stNow.isStash ? (liveV41.getSession().stash ?? []) : liveV41.getSession().inventory;
          const it = curList.find((x) => x.itemUid === curUid);
          if (!it) { showToast('当前待审装备已变更，请重新核对', 'warn'); renderHarvestTriageModalDomV44(liveV41); return; }
          if (!it.locked) {
            const r = await liveV41.commitIntent({ kind: 'toggle_lock_v41', expectedRev: liveV41.getSession().rev, itemUid: curUid });
            if (!r.ok) { showToast(translateV41ErrorCodeZh(r.errorCode), 'warn'); renderHarvestTriageModalDomV44(liveV41); return; }
          }
          stNow.keptCount.locked += 1;
          stNow.cursor += 1;
          stNow.onUpdated();
        } else if (act === 'deposit' && curUid) {
        const r = await liveV41.commitIntent({ kind: 'deposit_stash_v41', expectedRev: liveV41.getSession().rev, itemUids: [curUid] });
        if (r.ok) {
          stNow.keptCount.stashed += 1;
          stNow.cursor += 1;
          stNow.onUpdated();
        } else {
          showToast(translateV41ErrorCodeZh(r.errorCode), 'warn');
        }
      } else if (act === 'mark_salvage' && curUid) {
        stNow.markedSalvageUids.add(curUid);
        stNow.cursor += 1;
        } else if (act === 'next') {
          stNow.keptCount.skipped += 1;
          stNow.cursor += 1;
        }
        renderHarvestTriageModalDomV44(liveV41);
      } finally {
        (stNow as any)._busy = false;
      }
    });
  }

  renderHarvestTriageModalDomV44(params.v41);
}

function formatSignedPctV44(val: number): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

function renderExactPanelRowsHtmlV44(rep: HonestComparisonReportV44): string {
  const ep = rep.exactPanel;
  const lines: string[] = [];

  if (ep.beforeSpeedPct !== ep.afterSpeedPct || ep.frameDelta !== 0) {
    const frameTag = ep.frameDelta < 0
      ? `<span class="text-emerald-300 font-semibold">▲ 加快 ${Math.abs(ep.frameDelta)} 帧（跨档生效）</span>`
      : ep.frameDelta > 0
        ? `<span class="text-rose-300 font-semibold">▼ 变慢 ${ep.frameDelta} 帧</span>`
        : `<span class="text-stone-400">帧档未变${ep.afterDeltaToNextBpPct !== null ? `（距下一档差 +${ep.afterDeltaToNextBpPct}%）` : '（已达极速帧底线）'}</span>`;
    lines.push(
      `<div class="text-xs text-[#e6d5b8]">· ${escHtmlV41(ep.speedTrackLabelZh)}：<span class="mono-num">${ep.beforeSpeedPct}% → ${ep.afterSpeedPct}%</span>（动作帧 <span class="mono-num font-bold">${ep.beforeFrames}F → ${ep.afterFrames}F</span> · ${frameTag}）</div>`,
    );
  }

  if (ep.resistanceDeltas.length > 0) {
    const resChips = ep.resistanceDeltas
      .map((r) => {
        const cls = r.deltaEffective > 0 ? 'text-emerald-300' : r.deltaEffective < 0 ? 'text-rose-300' : 'text-stone-300';
        const gapTxt = r.afterCapGap > 0 ? `缺口${r.afterCapGap}%` : '已满上限';
        return `<span class="${cls} mono-num">${escHtmlV41(r.labelZh)} ${r.beforeEffective}%→${r.afterEffective}% (${r.deltaEffective >= 0 ? '+' : ''}${r.deltaEffective}%·${gapTxt})</span>`;
      })
      .join(' ｜ ');
    lines.push(`<div class="text-xs text-[#e6d5b8]">· 净有效抗性与上限缺口：${resChips}</div>`);
  }

  const statParts: string[] = [];
  for (const [lbl, d] of [
    ['最大生命', ep.deltaLife],
    ['最大魔力', ep.deltaMana],
    ['护甲', ep.deltaArmor],
    ['力量', ep.deltaStr],
    ['敏捷', ep.deltaDex],
    ['体力', ep.deltaVit],
    ['精力', ep.deltaEne],
  ] as const) {
    if (d !== 0) {
      const cls = d > 0 ? 'text-emerald-300' : 'text-rose-300';
      statParts.push(`<span class="${cls} mono-num">${lbl} ${d > 0 ? '+' : ''}${d}</span>`);
    }
  }
  if (statParts.length > 0) {
    lines.push(`<div class="text-xs text-[#e6d5b8]">· 面板基础与永久属性：${statParts.join(' · ')}</div>`);
  }

  if (lines.length === 0) {
    return '<div class="text-xs text-stone-400">· 抗性、当前主攻速度轨帧档与四维永久属性无变化</div>';
  }
  return lines.join('');
}

export function renderHonestL3ComparisonSectionHtmlV44(params: {
  readonly v41: V41LiveSession;
  readonly item: EquipmentInstanceV41;
  readonly capBadgesHtml: string;
  readonly detailRowsHtml: string;
}): string {
  const { v41, item, capBadgesHtml, detailRowsHtml } = params;
  const sess = v41.getSession();
  const beforeSnap = v41.getCompiledLoadout();
  const compKey = typeof v41.getCompilationKeyV43 === 'function'
    ? v41.getCompilationKeyV43()
    : JSON.stringify([sess.difficulty, sess.build, sess.equippedBySlot, sess.mercEquippedBySlot, sess.relicSatchel]);

  const rep = evaluateInventoryItemL3V44({
    session: sess,
    compilationKey: compKey,
    beforeSnap,
    item,
    catalog: FORMAL_CATALOG_V41,
  });

  const slotZh = rep.targetSlot ? HERO_SLOT_LABELS_ZH_V41[rep.targetSlot] : '目标槽位';
  const curEq = rep.targetSlot ? sess.equippedBySlot[rep.targetSlot] : undefined;
  const curEqLabel = curEq
    ? `<span class="${rarityTextClassV41(curEq.rarity)} font-semibold">${escHtmlV41(formatEquipmentDisplayNameV41(curEq, FORMAL_CATALOG_V41))}</span>`
    : '<span class="text-stone-400">当前空槽</span>';

  const roleHtml = rep.roleTagsZh.length > 0
    ? `<div class="flex flex-wrap items-center gap-1 pt-0.5"><span class="text-[11px] text-[#a89880]">用途去向：</span>${rep.roleTagsZh.map((t) => `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-amber-700/50 text-amber-200 text-[11px] font-semibold">${escHtmlV41(t)}</span>`).join('')}</div>`
    : '';

  const mastery = sess.build.primaryMasteryId;
  let dualNote = '';
  if ((mastery === '6C' || mastery === '6B') && (rep.targetSlot === 'mainHand' || rep.targetSlot === 'offHand')) {
    const base = FORMAL_CATALOG_V41.getBaseById(item.baseId);
    const shield = base?.actionBaseKind === 'B';
    if (shield || base?.category === 'claw' || base?.category === 'dagger') {
      if (mastery === '6B') {
        dualNote = `${shield ? '持盾将失去双持收益：' : '双持：'}[6] 主副手交替出击，[7] 双爪踢击倍率最高 +18%。`;
      } else {
        dualNote = shield
          ? '持盾以格挡提高有效生命，但失去双持 [6] 影毒裂刃 -1F 加速和 Q [7] 幽影突袭第 2 段 65% 副手攻击。'
          : '双爪或双匕首：[6] 影毒裂刃加快 -1F，主副手交替施毒、流血；Q [7] 幽影突袭追加第 2 段 65% 副手攻击，分身同步复刻双段。';
      }
    }
  }

  const offVal = rep.marginalEstimate.estimatedOffensePct;
  const ehpVal = rep.marginalEstimate.estimatedEffectiveLifePct;
  const offCls = offVal > 0.05 ? 'text-emerald-300 border-emerald-600/60 bg-emerald-950/50'
    : offVal < -0.05 ? 'text-rose-300 border-rose-600/60 bg-rose-950/50'
    : 'text-stone-300 border-stone-700 bg-stone-900/70';
  const ehpCls = ehpVal > 0.05 ? 'text-emerald-300 border-emerald-600/60 bg-emerald-950/50'
    : ehpVal < -0.05 ? 'text-rose-300 border-rose-600/60 bg-rose-950/50'
    : 'text-stone-300 border-stone-700 bg-stone-900/70';

  const marginalBlock = rep.wearable
    ? `<div class="p-2 rounded-lg bg-[#14100c] border border-[#3a2f22] space-y-1">
         <div class="flex items-center justify-between gap-1 text-[11px] text-[#b8a78c]">
           <span>固定目标边际估算（非实战秒伤）</span>
           <span class="mono-num">溢出上限按 0 计</span>
         </div>
         <div class="flex flex-wrap items-center gap-1.5">
           <span data-v44-est="offense" class="px-2 py-0.5 rounded border text-xs mono-num font-bold ${offCls}">
             预计主攻输出 ${offVal > 0.05 ? '▲' : offVal < -0.05 ? '▼' : '—'} ${formatSignedPctV44(offVal)}
           </span>
           <span data-v44-est="ehp" class="px-2 py-0.5 rounded border text-xs mono-num font-bold ${ehpCls}">
             预计有效生命 ${ehpVal > 0.05 ? '▲' : ehpVal < -0.05 ? '▼' : '—'} ${formatSignedPctV44(ehpVal)}
           </span>
         </div>
       </div>`
    : `<div class="p-2 rounded-lg bg-amber-950/35 border border-amber-600/55 text-xs text-amber-200 font-semibold">
         ⚠ ${escHtmlV41(rep.unmetReasonZh ?? '当前未满足穿戴条件')}
       </div>`;

  return `<div data-v44-honest-compare="1" class="mt-2.5 pt-2.5 border-t border-stone-800 text-left space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-1 text-xs">
      <span class="font-bold text-amber-200">⚖ 与当前在身装备属性对比</span>
      <span class="text-[#cbb894]">对比在身【${escHtmlV41(slotZh)}】：${curEqLabel}</span>
    </div>
    <div data-v44-exact-panel="1" class="p-2 rounded-lg bg-[#100d0a] border border-emerald-800/45 space-y-1">
      <div class="text-[11px] font-bold text-emerald-300">精确面板计算（实心直显）</div>
      ${renderExactPanelRowsHtmlV44(rep)}
      ${dualNote ? `<div data-v48-dual-claw-note="1" class="text-xs text-amber-200">· ${dualNote}</div>` : ''}
    </div>
    ${marginalBlock}
    ${roleHtml}
    ${capBadgesHtml}
    <details data-detail-key="compare:${escHtmlV41(item.itemUid)}:hero">
      <summary class="cursor-pointer text-xs text-stone-400 hover:text-amber-200">展开全部细分属性差值明细</summary>
      <div class="pt-1.5 space-y-1">${detailRowsHtml}</div>
    </details>
  </div>`;
}

export function renderGemBatchCombineToolbarHtmlV44(
  wallet: EconomyWalletV41,
  scope: 'inv' | 'ws',
  selectedColor: 'all' | GemColorV41 = 'all',
): string {
  const keep2 = evaluateBatchCombineGemsV44(wallet, 'keep_2_for_runes');
  const targetCol = selectedColor === 'all' ? undefined : selectedColor;
  const fullG4 = evaluateBatchCombineGemsV44(wallet, 'full_to_g4', targetCol);

  const btnKeepId = scope === 'inv' ? 'btnInvBatchCombineGemsKeep2' : 'btnAltarBatchCombineGemsKeep2';
  const btnFullId = scope === 'inv' ? 'btnInvBatchCombineGemsFull' : 'btnAltarBatchCombineGemsFull';
  const selColorId = scope === 'inv' ? 'selInvBatchGemColor' : 'selAltarBatchGemColor';

  const colorOpts = [
    `<option value="all" ${selectedColor === 'all' ? 'selected' : ''}>全部六色 → 完美 G4</option>`,
    ...GEM_COLORS_V44.map(
      (c) => `<option value="${c}" ${selectedColor === c ? 'selected' : ''}>仅${GEM_COLOR_LABELS_ZH_V44[c]} → 完美 G4</option>`,
    ),
  ].join('');

  return `<div data-v44-gem-batch-bar="${scope}" class="p-2.5 rounded-lg bg-[#17120d] border border-amber-700/55 space-y-2 text-xs">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="font-bold text-amber-200">◆ 六色宝石一键原子向上合并（G1→G2→G3→G4 单次事务）</div>
        <div class="text-[11px] text-[#b5a388]">默认每色保留 2 颗标准(G2)与无瑕(G3)宝石供中高阶符文合成，杜绝抽干卡死</div>
      </div>
      <button
        id="${btnKeepId}"
        type="button"
        data-v44-batch-gems-mode="keep_2_for_runes"
        data-v44-batch-gems-scope="${scope}"
        ${keep2.ok ? '' : 'disabled'}
        class="px-3 py-1.5 ruin-btn-ember text-xs font-bold disabled:opacity-40 pd-touch-target"
      >
        ⚡ 一键向上合并（每色留 2 颗 G2/G3 供合符文）${keep2.totalCombines > 0 ? ` · 可合 ${keep2.totalCombines} 步` : ''}
      </button>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/80">
      <span class="text-[11px] text-[#a89880]">后期制作手工橙装或升级装备底材急需完美宝石时：</span>
      <div class="flex flex-wrap items-center gap-1.5">
        <select
          id="${selColorId}"
          data-v44-batch-gem-color="${scope}"
          aria-label="选择合至完美宝石的色系范围"
          class="px-2 py-1 rounded bg-[#0c0a08] border border-[#4a3c2a] text-xs text-amber-100"
        >${colorOpts}</select>
        <button
          id="${btnFullId}"
          type="button"
          data-v44-batch-gems-mode="full_to_g4"
          data-v44-batch-gems-scope="${scope}"
          ${fullG4.ok ? '' : 'disabled'}
          class="px-2.5 py-1 ruin-btn text-xs text-sky-200 font-semibold disabled:opacity-40 pd-touch-target"
        >
          ✦ 单色 / 全量合至完美 G4${fullG4.totalCombines > 0 ? ` (${fullG4.totalCombines}步)` : ''}
        </button>
      </div>
    </div>
  </div>`;
}

export async function executeAtomicBatchCombineGemsUiV44(params: {
  readonly v41: V41LiveSession;
  readonly mode: GemBatchCombineModeV44;
  readonly selectedColor: 'all' | GemColorV41;
}): Promise<boolean> {
  if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
  const sess = params.v41.getSession();
  const targetColor = params.mode === 'full_to_g4' && params.selectedColor !== 'all'
    ? params.selectedColor
    : undefined;
  const preview = evaluateBatchCombineGemsV44(sess.wallet, params.mode, targetColor);
  if (!preview.ok) {
    showToast(
      params.mode === 'keep_2_for_runes'
        ? '当前各色宝石扣除 2 颗 G2/G3 符文预留后暂无可合并余量'
        : '所选范围内暂无满 3 颗可向上合并的同阶宝石',
      'info',
    );
    return false;
  }
  const res = await params.v41.commitIntent({
    kind: 'batch_combine_gems_v44',
    expectedRev: sess.rev,
    mode: params.mode,
    ...(targetColor ? { targetColor } : {}),
  });
  if (!res.ok) {
    showToast(`宝石一键合并未生效 (${res.errorCode ?? 'REJECTED'})`, 'warn');
    return false;
  }
  const changedColors = GEM_COLORS_V44
    .map((c) => preview.byColor[c])
    .filter((s) => s.totalSteps > 0)
    .map((s) => `${s.labelZh}(${s.totalSteps}步)`)
    .join('、');
  const reserveNote = params.mode === 'keep_2_for_runes' ? '（已保留每色 G2/G3 余量）' : '（已全量冲刺 G4）';
  showToast(`⚡ 已单次原子完成 ${preview.totalCombines} 步宝石向上合并${reserveNote}：${changedColors}`, 'gold');
  return true;
}

let _runeCombineInFlightV44 = false;
let _lastRuneCombineGainsV44: Readonly<Partial<Record<RuneIdV41, number>>> = {};

export function getLastRuneCombineGainV44(runeId: RuneIdV41): number {
  return _lastRuneCombineGainsV44[runeId] ?? 0;
}

export function clearLastRuneCombineGainsV44(): void {
  _lastRuneCombineGainsV44 = {};
}

export function formatRuneCombineBlockerSummaryZhV44(
  hints: readonly RuneCascadeBlockedHintV44[],
  maxItems = 2,
): string {
  if (hints.length === 0) return '';
  const parts = hints.slice(0, maxItems).map((h) => {
    const lacks: string[] = [];
    if (h.missingGemLabelZh) lacks.push(`缺${h.missingGemLabelZh}`);
    if (h.missingDust > 0) lacks.push(`缺奥术粉尘×${h.missingDust}`);
    return `${h.inputRuneId}(余${h.remainingRunes})→${h.outputRuneId} ${lacks.join('+') || '材料不足'}`;
  });
  return hints.length > maxItems ? `${parts.join('；')} 等${hints.length}项` : parts.join('；');
}

export async function executeAtomicBatchCombineRunesUiV44(params: {
  readonly v41: V41LiveSession;
  readonly reserveEach?: number;
}): Promise<BatchCombineRunesOutcomeV44 | null> {
  if (_runeCombineInFlightV44) return null;
  _runeCombineInFlightV44 = true;
  const reserveEach = params.reserveEach ?? 2;
  try {
    if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
    for (let attempt = 0; attempt < 2; attempt++) {
      const sess = params.v41.getSession();
      const preview = evaluateBatchCombineRunesV44(sess.wallet, reserveEach);
      if (!preview.ok) {
        _lastRuneCombineGainsV44 = {};
        const blockerZh = formatRuneCombineBlockerSummaryZhV44(preview.blockedSurplusHints, 3);
        showToast(
          blockerZh
            ? `⚠ 符文余量充足但受材料门禁阻断：${blockerZh}（可先合并宝石补充无瑕 G3 / 完美 G4）`
            : `当前各阶符文扣除 ${reserveEach} 枚保底余量后暂无可继续合阶项`,
          blockerZh ? 'warn' : 'info',
        );
        return preview;
      }
      const res = await params.v41.commitIntent({
        kind: 'batch_combine_runes_v44',
        expectedRev: sess.rev,
        reserveEach,
      });
      if (!res.ok) {
        if (attempt === 0 && (res.errorCode === 'STALE_REV' || res.errorCode === 'EXPECTED_REV_MISMATCH')) {
          await params.v41.reloadFromGateway();
          continue;
        }
        showToast(`符文一键合阶未生效 (${res.errorCode ?? 'REJECTED'})`, 'warn');
        return null;
      }
      const gainsMap: Partial<Record<RuneIdV41, number>> = {};
      for (const g of preview.gainedRunes) gainsMap[g.runeId] = g.netGain;
      _lastRuneCombineGainsV44 = gainsMap;
      const gainZh = preview.gainedRunes
        .slice(0, 4)
        .map((g) => `${g.labelZh} +${g.netGain} (${g.beforeCount}→${g.afterCount})`)
        .join('、');
      const gemCostZh = preview.consumedGems.map((c) => `${c.labelZh}×${c.count}`).join('、');
      const costParts = [gemCostZh, preview.consumedDust > 0 ? `粉尘×${preview.consumedDust}` : ''].filter(Boolean);
      const blockerZh = formatRuneCombineBlockerSummaryZhV44(preview.blockedSurplusHints, 2);
      const tailZh = [
        costParts.length > 0 ? `消耗 ${costParts.join('+')}` : '',
        blockerZh ? `停于 ${blockerZh}` : '',
      ].filter(Boolean).join('；');
      showToast(
        `⚡ 单次原子完成 ${preview.totalCombines} 步符文合阶（各留 ${reserveEach} 枚）｜新增：${gainZh || preview.highestCreatedLabelZh || '已合阶'}${tailZh ? `（${tailZh}）` : ''}`,
        'gold',
      );
      return preview;
    }
    return null;
  } finally {
    _runeCombineInFlightV44 = false;
  }
}
