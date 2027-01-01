/**
 * PerpetualDusk V4.9.0 (M04–M08) · Shared Jewel Box Vertical Cards, Batch Management Toolbar,
 * 30-Group Pagination Bar & Unified Altar W05 Paginated Jewel Picker
 * Strictly omits internal `jewelUid` from all visible text, titles, aria-labels, and search strings.
 */

import {
  JEWEL_REFORGE_COST_V48,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type JewelInstanceV41,
} from '../../core-sim';
import {
  canonicalJewelAttributeKeyV48,
  classifyJewelStatTagsV48,
  formatJewelPayloadLinesZhV49,
  formatJewelStatRowsZhV49,
  getPrecomputedJewelMetaV49,
  JEWEL_SORT_OPTIONS_V49,
  type JewelRarityFilterV48,
  type JewelSortModeV49,
  type JewelStatRowZhV49,
  type JewelStatTagV48,
} from './inventory/jewelFormatAndSearchV49';
import {
  evaluateJewelSelectionStateV49,
  paginateSliceV49,
  type JewelBoxProjectionV49,
  type JewelGroupV49,
} from './inventory/jewelBoxProjectionV49';
import { getV41JewelIconUri, renderV41IconBoxHtml } from './v41IconRenderer';
import { escHtmlV41 } from './v41ItemFormatterZh';

export {
  canonicalJewelAttributeKeyV48,
  classifyJewelStatTagsV48,
  formatJewelPayloadLinesZhV49,
  JEWEL_SORT_OPTIONS_V49,
  type JewelRarityFilterV48,
  type JewelSortModeV49,
  type JewelStatTagV48,
};

export type JewelGroupV48 = JewelGroupV49;

export interface JewelProjectionResultV48 {
  readonly allGroups: readonly JewelGroupV49[];
  readonly filteredGroups: readonly JewelGroupV49[];
  readonly totalJewels: number;
  readonly totalGroups: number;
  readonly uniqueCount: number;
  readonly rareCount: number;
  readonly matchedJewels: number;
}

export function groupJewelsByExactAttributesV48(jewels: readonly JewelInstanceV41[]): readonly JewelGroupV49[] {
  const byKey = new Map<string, { list: JewelInstanceV41[]; firstIdx: number; lastIdx: number }>();
  for (let i = 0; i < jewels.length; i++) {
    const j = jewels[i];
    const meta = getPrecomputedJewelMetaV49(j);
    const cur = byKey.get(meta.groupKey);
    if (cur) { cur.list.push(j); cur.lastIdx = i; }
    else byKey.set(meta.groupKey, { list: [j], firstIdx: i, lastIdx: i });
  }
  const groups: JewelGroupV49[] = [];
  for (const [groupKey, b] of byKey.entries()) {
    const rep = b.list[0];
    const meta = getPrecomputedJewelMetaV49(rep);
    const unlockedUids = b.list.filter((x) => !x.locked).map((x) => x.jewelUid);
    groups.push({
      groupKey,
      representative: rep,
      jewels: b.list,
      members: b.list.map((jewel, idx) => ({ jewel, walletIndex: idx })),
      jewelUids: b.list.map((x) => x.jewelUid),
      unlockedUids,
      lockedCount: b.list.length - unlockedUids.length,
      count: b.list.length,
      rarity: rep.rarity,
      label: rep.label,
      reqLevel: rep.reqLevel,
      uniqueJewelFamilyId: rep.uniqueJewelFamilyId,
      statRows: meta.statRows,
      statLines: meta.statLines,
      statSummary: meta.statSummary,
      statTags: meta.statTags,
      searchText: meta.searchText,
      firstWalletIdx: b.firstIdx,
      lastWalletIdx: b.lastIdx,
      allDamageRatio: meta.allDamageRatio,
      iasPct: meta.iasPct,
      maxSingleResPct: meta.maxSingleResPct,
      rareAffixCount: meta.rareAffixCount,
    });
  }
  groups.sort((a, b) => {
    if (a.rarity !== b.rarity) return a.rarity === 'unique' ? -1 : 1;
    if (a.reqLevel !== b.reqLevel) return b.reqLevel - a.reqLevel;
    if (a.count !== b.count) return b.count - a.count;
    return a.label.localeCompare(b.label, 'zh-CN');
  });
  return groups;
}

export function projectJewelDrawerV48(
  jewels: readonly JewelInstanceV41[],
  filter: { readonly rarity: JewelRarityFilterV48; readonly statTag: JewelStatTagV48; readonly keyword: string },
): JewelProjectionResultV48 {
  const allGroups = groupJewelsByExactAttributesV48(jewels);
  let uniqueCount = 0;
  let rareCount = 0;
  for (const j of jewels) {
    if (j.rarity === 'unique') uniqueCount += 1;
    else rareCount += 1;
  }
  const kw = filter.keyword.trim().toLowerCase();
  const tokens = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const filteredGroups = allGroups.filter((g) => {
    if (filter.rarity !== 'all' && g.rarity !== filter.rarity) return false;
    if (filter.statTag !== 'all' && !g.statTags.includes(filter.statTag)) return false;
    if (tokens.length > 0 && !tokens.every((t) => g.searchText.includes(t))) return false;
    return true;
  });
  return {
    allGroups,
    filteredGroups,
    totalJewels: jewels.length,
    totalGroups: allGroups.length,
    uniqueCount,
    rareCount,
    matchedJewels: filteredGroups.reduce((s, g) => s + g.count, 0),
  };
}

export function facetFamiliesForTargetV48(
  target: EquipmentInstanceV41 | null,
  hero: readonly (EquipmentInstanceV41 | null | undefined)[],
  merc: readonly (EquipmentInstanceV41 | null | undefined)[],
): ReadonlySet<string> {
  const families = new Set<string>();
  if (!target) return families;
  const gear = [hero, merc].find((items) => items.some((item) => item?.itemUid === target.itemUid)) ?? [target];
  for (const item of gear) {
    for (const socket of item?.sockets ?? []) {
      if (socket.kind === 'jewel' && socket.jewel.uniqueJewelFamilyId) families.add(socket.jewel.uniqueJewelFamilyId);
    }
  }
  return families;
}

function renderStatRowsBlockHtml(rows: readonly JewelStatRowZhV49[]): string {
  if (rows.length === 0) {
    return '<div data-v49-jewel-stats="1" class="w-full text-[11px] text-stone-400">无附加词缀</div>';
  }
  return `<div data-v49-jewel-stats="1" class="w-full grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-0.5 text-[11px] text-[#e4d4b7]">
    ${rows.map((r) => r.valueZh
      ? `<span class="min-w-0 break-words">${escHtmlV41(r.labelZh)}</span><span class="whitespace-nowrap mono-num font-semibold text-amber-100 text-right">${escHtmlV41(r.valueZh)}</span>`
      : `<span class="col-span-2 break-words">${escHtmlV41(r.labelZh)}</span>`).join('')}
  </div>`;
}

export function renderJewelPaginationBarHtmlV49(scope: 'inv' | 'ws', page: number, pageCount: number): string {
  if (pageCount <= 1) return '';
  return `<div data-v49-jewel-pager="${scope}" class="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs mono-num" aria-label="宝珠分页">
    <button type="button" data-v49-jewel-page="${scope}:${page - 1}" ${page <= 0 ? 'disabled' : ''} class="px-3 py-1 ruin-btn disabled:opacity-35 pd-touch-target">上一页</button>
    <span class="text-[#cbb894] font-semibold">${page + 1} / ${pageCount}</span>
    <button type="button" data-v49-jewel-page="${scope}:${page + 1}" ${page >= pageCount - 1 ? 'disabled' : ''} class="px-3 py-1 ruin-btn disabled:opacity-35 pd-touch-target">下一页</button>
  </div>`;
}

export function renderJewelBatchManageBarHtmlV49(params: {
  readonly wallet: Pick<EconomyWalletV41, 'gold' | 'arcaneDust' | 'jewels'>;
  readonly proj: JewelBoxProjectionV49;
  readonly onlyLockedFilter: boolean;
  readonly orderedSelectedUids: readonly string[];
}): string {
  const { wallet, proj, onlyLockedFilter, orderedSelectedUids } = params;
  const sel = evaluateJewelSelectionStateV49(wallet.jewels, proj, orderedSelectedUids);
  const pagePickableUids = proj.pageGroups.flatMap((g) =>
    g.jewels.filter((j) => (onlyLockedFilter ? Boolean(j.locked) : !j.locked)).map((j) => j.jewelUid),
  );
  const allMatchedPickableUids = proj.matchedInstances
    .filter((j) => (onlyLockedFilter ? Boolean(j.locked) : !j.locked))
    .map((j) => j.jewelUid);

  const rerollCost = JEWEL_REFORGE_COST_V48.reroll_rare;
  const fuseCost = JEWEL_REFORGE_COST_V48.fuse_3_rare;
  const canAffordReroll = wallet.gold >= rerollCost.gold && wallet.arcaneDust >= rerollCost.arcaneDust;
  const canAffordFuse = wallet.gold >= fuseCost.gold && wallet.arcaneDust >= fuseCost.arcaneDust;

  const rerollReason = sel.singleRerollDisabledReasonZh || (!canAffordReroll ? `金币或粉尘不足（需 ${rerollCost.gold}金+${rerollCost.arcaneDust}尘）` : '');
  const fuseReason = sel.fuse3DisabledReasonZh || (!canAffordFuse ? `金币或粉尘不足（需 ${fuseCost.gold}金+${fuseCost.arcaneDust}尘）` : '');

  const fuseSlotsHtml = sel.selectedJewels.length > 0 && sel.selectedJewels.length <= 3 && sel.uniqueSelectedCount === 0 && sel.lockedSelectedCount === 0
    ? `<div data-v49-fuse-slots-strip="1" class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
        ${[0, 1, 2].map((slotIdx) => {
          const j = sel.selectedJewels[slotIdx];
          if (!j) {
            return `<div class="px-2 py-1.5 rounded bg-[#100d0a] border border-dashed border-[#3a2f22] text-[11px] text-stone-500">槽位 ${slotIdx + 1}：待点击卡片选入亮金宝珠</div>`;
          }
          const lines = formatJewelPayloadLinesZhV49(j.payload);
          return `<div class="px-2 py-1.5 rounded bg-[#18130e] border border-amber-500/65 text-[11px] space-y-0.5">
            <div class="flex items-center justify-between gap-1">
              <span class="font-bold text-amber-200">${slotIdx === 0 ? '槽 1 [结果承载]' : `槽 ${slotIdx + 1} [融合消耗]`}</span>
              <button type="button" data-v49-toggle-select-jewel="${escHtmlV41(j.jewelUid)}" class="px-1.5 py-0.5 ruin-btn text-[10px] text-amber-100">移除</button>
            </div>
            <div class="text-[#d8c7a8] truncate">${escHtmlV41(lines.join(' · '))}</div>
          </div>`;
        }).join('')}
      </div>`
    : '';

  const activeHint = sel.batchSalvageDisabledReasonZh && sel.selectedJewels.length > 0
    ? sel.batchSalvageDisabledReasonZh
    : sel.selectedJewels.length === 2 && sel.rareSelectedCount === 2 && sel.lockedSelectedCount === 0
      ? fuseReason
      : '';

  return `<div data-v49-jewel-batch-panel="1" class="p-2.5 rounded-lg bg-[#16110c] border border-amber-600/65 space-y-2 text-xs">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <div class="text-amber-100 font-semibold">
        已明确选择 <span class="mono-num text-amber-300">${sel.selectedJewels.length}</span> 枚
        ${sel.crossPageSelectedCount > 0 ? `<span class="text-sky-300 mono-num">（含其他页 ${sel.crossPageSelectedCount} 枚）</span>` : ''}
        ${sel.selectedJewels.length > 0 ? `<span class="text-[11px] text-[#b8a78c] font-normal"> · 亮金 ${sel.rareSelectedCount} / 刻面 ${sel.uniqueSelectedCount}${sel.lockedSelectedCount > 0 ? ` / 已锁 ${sel.lockedSelectedCount}` : ''}</span>` : ''}
      </div>
      <div class="flex flex-wrap items-center gap-1">
        <button type="button" data-v49-jewel-select-page="1" ${pagePickableUids.length === 0 ? 'disabled' : ''} class="px-2 py-1 ruin-btn text-[11px] disabled:opacity-35 pd-touch-target">全选本页${onlyLockedFilter ? '已锁' : '未锁'} (${pagePickableUids.length})</button>
        <button type="button" data-v49-jewel-select-all-matched="1" ${allMatchedPickableUids.length === 0 ? 'disabled' : ''} class="px-2 py-1 ruin-btn text-[11px] disabled:opacity-35 pd-touch-target">选择全部筛选结果 (${allMatchedPickableUids.length})</button>
        <button type="button" data-v49-jewel-select-excess-facets="1" ${sel.matchedExcessFacetUids.length === 0 ? 'disabled' : ''} class="px-2 py-1 ruin-btn text-[11px] text-amber-200 disabled:opacity-35 pd-touch-target">选择多余刻面 (${sel.matchedExcessFacetUids.length})</button>
        <button type="button" data-v49-jewel-clear-selection="1" ${sel.selectedJewels.length === 0 ? 'disabled' : ''} class="px-2 py-1 ruin-btn text-[11px] disabled:opacity-35 pd-touch-target">取消选择</button>
      </div>
    </div>
    ${fuseSlotsHtml}
    <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-stone-800/80">
      <div class="flex flex-wrap items-center gap-1">
        <button type="button" data-v49-batch-lock-selected="1" ${sel.unlockedSelectedCount === 0 ? 'disabled' : ''} class="px-2.5 py-1 ruin-btn text-[11px] disabled:opacity-35 pd-touch-target">🔒 锁定已选 (${sel.unlockedSelectedCount})</button>
        <button type="button" data-v49-batch-lock-selected="0" ${sel.lockedSelectedCount === 0 ? 'disabled' : ''} class="px-2.5 py-1 ruin-btn text-[11px] disabled:opacity-35 pd-touch-target">🔓 解锁已选 (${sel.lockedSelectedCount})</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 pd-danger-zone-sep">
        <button type="button" data-v49-open-jewel-confirm="reroll_rare" ${rerollReason ? `disabled title="${escHtmlV41(rerollReason)}"` : ''} class="px-2.5 py-1 ruin-btn text-[11px] disabled:opacity-35 pd-touch-target">🎲 单枚重铸 (${rerollCost.gold}金+${rerollCost.arcaneDust}尘)</button>
        <button type="button" data-v49-open-jewel-confirm="fuse_3_rare" ${fuseReason ? `disabled title="${escHtmlV41(fuseReason)}"` : ''} class="px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold disabled:opacity-35 pd-touch-target">🎲 三合一重铸 (${Math.min(3, sel.rareSelectedCount)}/3 · ${fuseCost.gold}金+${fuseCost.arcaneDust}尘)</button>
        <button type="button" data-v49-open-jewel-confirm="batch_salvage" ${sel.batchSalvageDisabledReasonZh ? `disabled title="${escHtmlV41(sel.batchSalvageDisabledReasonZh)}"` : ''} class="px-2.5 py-1 ruin-btn text-[11px] text-rose-200 border-rose-700/60 disabled:opacity-35 pd-touch-target">♻ 回收已选 (${sel.selectedJewels.length})</button>
      </div>
    </div>
    ${activeHint ? `<div data-v49-batch-reason="1" class="text-[11px] text-amber-300">提示：${escHtmlV41(activeHint)}</div>` : ''}
  </div>`;
}

export function renderJewelGroupCardsHtmlV49(params: {
  readonly proj: JewelBoxProjectionV49;
  readonly batchMode: boolean;
  readonly selectedOrderMap: ReadonlyMap<string, number>;
  readonly expandedGroupKeys: ReadonlySet<string>;
  readonly groupMemberPages: Readonly<Record<string, number>>;
}): string {
  const { proj, batchMode, selectedOrderMap, expandedGroupKeys, groupMemberPages } = params;
  if (proj.totalJewels === 0) {
    return `<div class="col-span-full p-4 rounded-lg bg-[#14100d] border border-[#3a2f22] text-xs text-[#a89880] space-y-1">
      <div class="font-semibold text-amber-200">当前宝珠匣为空</div>
      <div>角色达到 Lv.24 后可在远征战斗中获取亮金宝珠，地狱难度及终局秘境可掉落独特彩虹刻面宝珠。</div>
    </div>`;
  }
  if (proj.pageGroups.length === 0) {
    return `<div class="col-span-full p-4 rounded-lg bg-[#14100d] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8a78c]">
      <span>当前筛选条件下没有匹配的宝珠。</span>
      <button type="button" data-v49-reset-jewel-filters="inv" class="px-3 py-1 ruin-btn-ember text-xs font-semibold pd-touch-target">重置筛选</button>
    </div>`;
  }

  const rerollCost = JEWEL_REFORGE_COST_V48.reroll_rare;
  return proj.pageGroups.map((g) => {
    const isSingle = g.count === 1;
    const singleJewel = g.representative;
    const selInGroup = g.jewelUids.filter((u) => selectedOrderMap.has(u));
    const singleSelOrder = isSingle ? (selectedOrderMap.get(singleJewel.jewelUid) ?? 0) : 0;
    const isExpanded = !isSingle && expandedGroupKeys.has(g.groupKey);
    const borderCls = selInGroup.length > 0
      ? 'border-amber-300 bg-[#221a11]'
      : g.rarity === 'unique'
        ? 'border-amber-600/65 bg-[#191310]'
        : 'border-fuchsia-700/50 bg-[#191310]';

    const stackBadge = !isSingle
      ? `<span data-v48-jewel-stack-count="${g.count}" class="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/75 text-amber-200 text-[10px] font-bold mono-num">×${g.count}</span>`
      : '';
    const lockBadge = g.lockedCount > 0
      ? `<span data-v48-jewel-locked-badge="${g.lockedCount}" class="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/75 text-amber-300 text-[10px] mono-num">🔒 已锁${!isSingle ? ` ${g.lockedCount}/${g.count}` : ''}</span>`
      : '';
    const selectedBadge = selInGroup.length > 0
      ? `<span data-v49-jewel-selected-badge="${selInGroup.length}" class="px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/80 text-emerald-200 text-[10px] font-bold mono-num">✓ 已选${isSingle ? ` #${singleSelOrder}` : ` ${selInGroup.length}/${g.count}`}</span>`
      : '';

    let actionRowHtml = '';
    if (isSingle) {
      const locked = Boolean(singleJewel.locked);
      const selectBtn = batchMode
        ? `<button type="button" data-v49-toggle-select-jewel="${escHtmlV41(singleJewel.jewelUid)}" aria-pressed="${singleSelOrder > 0 ? 'true' : 'false'}" class="px-2.5 py-1 ${singleSelOrder > 0 ? 'ruin-btn-ember font-bold' : 'ruin-btn'} text-[11px] pd-touch-target">${singleSelOrder > 0 ? `✓ 已选 (#${singleSelOrder})` : '☐ 选择'}</button>`
        : '';
      const reforgeMenuBtn = singleJewel.rarity === 'rare'
        ? `<button type="button" data-v48-reforge-jewel-uid="${escHtmlV41(singleJewel.jewelUid)}" ${locked ? 'disabled' : ''} class="w-full text-left px-2.5 py-1.5 rounded hover:bg-stone-800 text-[11px] text-amber-100 disabled:opacity-40 pd-touch-target">${locked ? '🎲 重铸（请先解锁）' : `🎲 单枚重铸 (${rerollCost.gold}金+${rerollCost.arcaneDust}尘)`}</button>`
        : '';
      const salvageMenuBtn = `<button type="button" data-v48-salvage-jewel-uid="${escHtmlV41(singleJewel.jewelUid)}" ${locked ? 'disabled' : ''} class="w-full text-left px-2.5 py-1.5 rounded hover:bg-rose-950/80 text-[11px] text-rose-200 disabled:opacity-40 pd-touch-target">${locked ? '♻ 回收（请先解锁）' : '♻ 回收此枚'}</button>`;
      actionRowHtml = `<div class="pt-1.5 border-t border-stone-800/80 flex flex-wrap items-center gap-1.5">
        ${selectBtn}
        <button type="button" data-v48-socket-jewel-uid="${escHtmlV41(singleJewel.jewelUid)}" class="px-2.5 py-1 ruin-btn text-[11px] pd-touch-target">镶嵌 →</button>
        <button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(singleJewel.jewelUid)}" data-v48-lock-target="${locked ? '0' : '1'}" class="px-2.5 py-1 ruin-btn text-[11px] pd-touch-target">${locked ? '🔓 解锁' : '🔒 锁定'}</button>
        <details data-v49-jewel-more="1" class="relative ml-auto">
          <summary tabindex="0" class="list-none cursor-pointer px-2.5 py-1 ruin-btn text-[11px] select-none pd-touch-target">更多 ▾</summary>
          <div class="absolute right-0 bottom-full mb-1 z-20 min-w-[176px] p-1 rounded-lg bg-[#14100c] border border-amber-600/75 shadow-xl space-y-0.5">
            ${reforgeMenuBtn}
            ${salvageMenuBtn}
          </div>
        </details>
      </div>`;
    } else {
      const unlockedCnt = g.unlockedUids.length;
      const unselectedUnlocked = g.unlockedUids.filter((u) => !selectedOrderMap.has(u));
      const groupMoreItems: string[] = [];
      if (unlockedCnt > 0) {
        groupMoreItems.push(`<button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(g.unlockedUids.join(','))}" data-v48-lock-target="1" class="w-full text-left px-2.5 py-1.5 rounded hover:bg-stone-800 text-[11px] text-amber-100 pd-touch-target">🔒 锁定本组未锁 (${unlockedCnt} 枚)</button>`);
      }
      if (g.lockedCount > 0) {
        const lockedUids = g.jewels.filter((j) => j.locked).map((j) => j.jewelUid);
        groupMoreItems.push(`<button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(lockedUids.join(','))}" data-v48-lock-target="0" class="w-full text-left px-2.5 py-1.5 rounded hover:bg-stone-800 text-[11px] text-stone-200 pd-touch-target">🔓 解锁本组已锁 (${lockedUids.length} 枚)</button>`);
      }
      if (batchMode && unselectedUnlocked.length > 0) {
        groupMoreItems.push(`<button type="button" data-v49-select-group-uids="${escHtmlV41(unselectedUnlocked.join(','))}" class="w-full text-left px-2.5 py-1.5 rounded hover:bg-stone-800 text-[11px] text-emerald-200 pd-touch-target">☑ 选入本组未锁 (${unselectedUnlocked.length} 枚)</button>`);
      }
      if (batchMode && selInGroup.length > 0) {
        groupMoreItems.push(`<button type="button" data-v49-unselect-group-uids="${escHtmlV41(selInGroup.join(','))}" class="w-full text-left px-2.5 py-1.5 rounded hover:bg-stone-800 text-[11px] text-rose-200 pd-touch-target">✕ 取消本组已选 (${selInGroup.length} 枚)</button>`);
      }
      actionRowHtml = `<div class="pt-1.5 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-1.5">
        <button type="button" data-v49-toggle-group-expand="${escHtmlV41(g.groupKey)}" aria-expanded="${isExpanded ? 'true' : 'false'}" class="px-2.5 py-1 ${isExpanded ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} text-[11px] pd-touch-target">${isExpanded ? `收起 ${g.count} 枚明细 ▴` : `管理 ${g.count} 枚 ▾`}</button>
        <details data-v49-jewel-more="1" class="relative">
          <summary tabindex="0" class="list-none cursor-pointer px-2.5 py-1 ruin-btn text-[11px] select-none pd-touch-target">更多 ▾</summary>
          <div class="absolute right-0 bottom-full mb-1 z-20 min-w-[186px] p-1 rounded-lg bg-[#14100c] border border-amber-600/75 shadow-xl space-y-0.5">
            ${groupMoreItems.join('')}
          </div>
        </details>
      </div>`;
    }

    let memberPanelHtml = '';
    if (isExpanded) {
      const mPaged = paginateSliceV49(g.jewels, groupMemberPages[g.groupKey] ?? 0, 20);
      const memberRows = mPaged.slice.map((j, idx) => {
        const copyNo = mPaged.startOffset + idx + 1;
        const locked = Boolean(j.locked);
        const selOrder = selectedOrderMap.get(j.jewelUid) ?? 0;
        return `<div data-v49-group-member-index="${copyNo}" class="px-2 py-1.5 rounded bg-[#120e0b] border ${selOrder > 0 ? 'border-amber-400' : 'border-[#33291e]'} flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="mono-num font-semibold text-amber-100">第 ${copyNo} 枚</span>
            <span class="px-1.5 py-0.2 rounded border text-[10px] ${locked ? 'bg-amber-950 border-amber-500/70 text-amber-300' : 'bg-stone-900 border-stone-700 text-stone-400'}">${locked ? '🔒 已锁定' : '未锁定'}</span>
            ${selOrder > 0 ? `<span class="px-1.5 py-0.2 rounded bg-emerald-950 border border-emerald-400/75 text-emerald-200 text-[10px] mono-num font-bold">✓ 已选 #${selOrder}</span>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1">
            ${batchMode ? `<button type="button" data-v49-toggle-select-jewel="${escHtmlV41(j.jewelUid)}" aria-pressed="${selOrder > 0 ? 'true' : 'false'}" class="px-2 py-0.5 ${selOrder > 0 ? 'ruin-btn-ember font-bold' : 'ruin-btn'} text-[10px] pd-touch-target">${selOrder > 0 ? '取消' : '选择'}</button>` : ''}
            <button type="button" data-v48-socket-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-2 py-0.5 ruin-btn text-[10px] pd-touch-target">镶嵌 →</button>
            <button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(j.jewelUid)}" data-v48-lock-target="${locked ? '0' : '1'}" class="px-2 py-0.5 ruin-btn text-[10px] pd-touch-target">${locked ? '解锁' : '锁定'}</button>
            ${j.rarity === 'rare' && !locked ? `<button type="button" data-v48-reforge-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-2 py-0.5 ruin-btn text-[10px] pd-touch-target">重铸</button>` : ''}
            ${!locked ? `<button type="button" data-v48-salvage-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-2 py-0.5 ruin-btn text-[10px] text-rose-200 pd-touch-target">回收</button>` : ''}
          </div>
        </div>`;
      }).join('');
      const subPager = mPaged.pageCount > 1
        ? `<div class="flex items-center justify-between gap-2 pt-1 text-[11px] mono-num">
            <button type="button" data-v49-group-member-page="${escHtmlV41(g.groupKey)}" data-v49-page-val="${mPaged.page - 1}" ${mPaged.page <= 0 ? 'disabled' : ''} class="px-2 py-0.5 ruin-btn disabled:opacity-35 pd-touch-target">上一组</button>
            <span class="text-[#b8a78c]">组内 ${mPaged.page + 1} / ${mPaged.pageCount}（共 ${g.count} 枚）</span>
            <button type="button" data-v49-group-member-page="${escHtmlV41(g.groupKey)}" data-v49-page-val="${mPaged.page + 1}" ${mPaged.page >= mPaged.pageCount - 1 ? 'disabled' : ''} class="px-2 py-0.5 ruin-btn disabled:opacity-35 pd-touch-target">下一组</button>
          </div>`
        : '';
      memberPanelHtml = `<div data-v49-group-members="1" class="pt-1.5 space-y-1">${memberRows}${subPager}</div>`;
    }

    return `<div data-v48-jewel-group-count="${g.count}" class="p-2.5 rounded-lg border ${borderCls} text-xs space-y-2">
      <div class="flex flex-wrap items-center gap-1.5">
        ${renderV41IconBoxHtml(getV41JewelIconUri(g.rarity, g.label), 'w-8 h-8', 'w-6 h-6', g.rarity === 'unique' ? 'border-amber-500/80' : 'border-yellow-500/70')}
        <span class="flex-1 min-w-0 font-bold ${g.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'} break-words">${escHtmlV41(g.label)} <span class="font-normal text-[11px] text-[#cbb894] mono-num">Lv.${g.reqLevel}</span></span>
        ${stackBadge}${lockBadge}${selectedBadge}
      </div>
      ${renderStatRowsBlockHtml(g.statRows)}
      ${actionRowHtml}
      ${memberPanelHtml}
    </div>`;
  }).join('');
}

export function renderWorkshopJewelPickerHtmlV49(params: {
  readonly proj: JewelBoxProjectionV49;
  readonly selectedJewel: JewelInstanceV41 | null;
  readonly clearedNoticeZh: string;
  readonly rarityFilter: JewelRarityFilterV48;
  readonly statFilter: JewelStatTagV48;
  readonly onlyLocked: boolean;
  readonly keyword: string;
  readonly sortMode: JewelSortModeV49;
  readonly expandedGroupKey: string;
  readonly memberPage: number;
  readonly equippedFacetFamilies: ReadonlySet<string>;
}): string {
  const { proj, selectedJewel, clearedNoticeZh, equippedFacetFamilies } = params;
  const rerollCost = JEWEL_REFORGE_COST_V48.reroll_rare;
  const selRows = selectedJewel ? formatJewelStatRowsZhV49(selectedJewel.payload) : [];
  const selFacetConflict = Boolean(
    selectedJewel?.uniqueJewelFamilyId && equippedFacetFamilies.has(selectedJewel.uniqueJewelFamilyId),
  );

  const selectedPreview = selectedJewel
    ? `<div data-v48-ws-selected-jewel="${escHtmlV41(selectedJewel.jewelUid)}" class="p-2.5 rounded-lg bg-[#18130e] border border-amber-500/70 text-xs space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-400/75 text-emerald-200 text-[10px] font-bold">✓ 当前待镶嵌宝珠</span>
            <span class="font-bold ${selectedJewel.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'}">${escHtmlV41(selectedJewel.label)}</span>
            <span class="text-[11px] text-[#cbb894] mono-num">Lv.${selectedJewel.reqLevel}</span>
            ${selectedJewel.locked ? '<span class="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/75 text-amber-300 text-[10px]">🔒 已锁（可镶嵌，防回收/重铸）</span>' : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-v48-ws-toggle-jewel-lock="${escHtmlV41(selectedJewel.jewelUid)}" data-v48-lock-target="${selectedJewel.locked ? '0' : '1'}" class="px-2 py-1 ruin-btn text-[11px] pd-touch-target">${selectedJewel.locked ? '🔓 解锁' : '🔒 锁定'}</button>
            ${selectedJewel.rarity === 'rare' && !selectedJewel.locked ? `<button type="button" data-v48-ws-reforge-jewel="${escHtmlV41(selectedJewel.jewelUid)}" class="px-2 py-1 ruin-btn-ember text-[11px] pd-touch-target">🎲 重铸 (${rerollCost.gold}金+${rerollCost.arcaneDust}尘)</button>` : ''}
          </div>
        </div>
        ${renderStatRowsBlockHtml(selRows)}
        ${selFacetConflict ? '<div data-v49-ws-facet-conflict="1" class="text-[11px] text-rose-300 font-semibold">⚠ 目标穿戴者（或当前未穿戴装备自身）已嵌有同家族独特刻面，不可重复镶嵌。</div>' : ''}
      </div>`
    : `<div data-v49-ws-no-jewel="1" class="p-2.5 rounded-lg bg-[#15100c] border ${clearedNoticeZh ? 'border-amber-500/80 text-amber-200' : 'border-[#3a2f22] text-stone-300'} text-xs">
        ${escHtmlV41(clearedNoticeZh || (proj.totalJewels === 0 ? '当前宝珠匣为空（Lv.24+ 掉落亮金宝珠，地狱及秘境掉落独特彩虹刻面）。' : '尚未选定待镶嵌宝珠，请在下方卡片中明确点选一枚。'))}
      </div>`;

  const rarityChips = ([
    ['all', `全部 ${proj.totalJewels}`],
    ['unique', `独特刻面 ${proj.uniqueCount}`],
    ['rare', `亮金 ${proj.rareCount}`],
  ] as const).map(([k, lbl]) =>
    `<button type="button" data-v48-ws-jewel-rarity="${k}" class="px-2 py-1 text-[11px] ${params.rarityFilter === k ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} pd-touch-target">${escHtmlV41(lbl)}</button>`,
  ).join('');

  const statChips = ([
    ['all', '全部属性'],
    ['offense', '输出'],
    ['defense', '生存'],
    ['resist', '抗性'],
    ['speed', '速度'],
    ['skill', '技能与其他'],
  ] as const).map(([k, lbl]) =>
    `<button type="button" data-v49-ws-jewel-stat="${k}" class="px-2 py-1 text-[11px] ${params.statFilter === k ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} pd-touch-target">${escHtmlV41(lbl)}</button>`,
  ).join('');

  const sortOpts = JEWEL_SORT_OPTIONS_V49.map(
    (o) => `<option value="${o.value}" ${params.sortMode === o.value ? 'selected' : ''}>${escHtmlV41(o.labelZh)}</option>`,
  ).join('');

  const cardsHtml = proj.pageGroups.length === 0
    ? `<div class="col-span-full p-3 rounded bg-[#14100d] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-300">
        <span>${proj.totalJewels === 0 ? '暂无可镶嵌宝珠。' : '当前筛选下没有匹配的宝珠。'}</span>
        ${proj.totalJewels > 0 ? '<button type="button" data-v49-reset-jewel-filters="ws" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold pd-touch-target">重置筛选</button>' : ''}
      </div>`
    : proj.pageGroups.map((g) => {
        const pickedIdx = selectedJewel ? g.jewelUids.indexOf(selectedJewel.jewelUid) : -1;
        const isPickedGroup = pickedIdx >= 0;
        const conflict = Boolean(g.uniqueJewelFamilyId && equippedFacetFamilies.has(g.uniqueJewelFamilyId));
        const isExpanded = g.count > 1 && (params.expandedGroupKey === g.groupKey || isPickedGroup);
        const cardCls = isPickedGroup ? 'bg-[#221910] border-amber-400' : 'bg-[#14100d] border-[#3a2f22]';
        const footerHtml = g.count === 1
          ? `<div class="pt-1 border-t border-stone-800/80 flex items-center justify-between gap-1.5">
              ${conflict ? '<span class="text-[10px] text-rose-300 font-semibold">⚠ 同系刻面冲突</span>' : '<span class="text-[10px] text-[#9c8d78]">单枚可直接选定</span>'}
              <button type="button" data-v48-ws-pick-jewel="${escHtmlV41(g.representative.jewelUid)}" aria-pressed="${isPickedGroup ? 'true' : 'false'}" class="px-2.5 py-1 ${isPickedGroup ? 'ruin-btn-ember font-bold' : 'ruin-btn'} text-[11px] pd-touch-target">${isPickedGroup ? '✓ 已选中' : '选此枚'}</button>
            </div>`
          : `<div class="pt-1 border-t border-stone-800/80 flex items-center justify-between gap-1.5">
              ${conflict ? '<span class="text-[10px] text-rose-300 font-semibold">⚠ 同系刻面冲突</span>' : `<span class="text-[10px] text-[#b8a78c]">同属性 ${g.count} 枚，请展开逐枚选定</span>`}
              <button type="button" data-v49-ws-toggle-group="${escHtmlV41(g.groupKey)}" aria-expanded="${isExpanded ? 'true' : 'false'}" class="px-2.5 py-1 ${isExpanded ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} text-[11px] pd-touch-target">${isExpanded ? '收起明细 ▴' : `选择具体枚 (${g.count}) ▾`}</button>
            </div>`;
        let membersHtml = '';
        if (isExpanded) {
          const mPaged = paginateSliceV49(g.jewels, params.memberPage, 20);
          membersHtml = `<div class="pt-1.5 space-y-1">
            ${mPaged.slice.map((j, idx) => {
              const copyNo = mPaged.startOffset + idx + 1;
              const isThisPicked = selectedJewel?.jewelUid === j.jewelUid;
              return `<div class="px-2 py-1 rounded bg-[#100c09] border ${isThisPicked ? 'border-amber-400' : 'border-stone-800'} flex items-center justify-between gap-1.5 text-[11px]">
                <span class="mono-num text-amber-100">第 ${copyNo} 枚 ${j.locked ? '· 🔒 已锁' : '· 未锁定'}</span>
                <button type="button" data-v48-ws-pick-jewel="${escHtmlV41(j.jewelUid)}" aria-pressed="${isThisPicked ? 'true' : 'false'}" class="px-2 py-0.5 ${isThisPicked ? 'ruin-btn-ember font-bold' : 'ruin-btn'} text-[10px] pd-touch-target">${isThisPicked ? '✓ 已选中' : '选定此枚'}</button>
              </div>`;
            }).join('')}
            ${mPaged.pageCount > 1 ? `<div class="flex items-center justify-between gap-2 text-[10px] mono-num">
              <button type="button" data-v49-ws-member-page="${mPaged.page - 1}" ${mPaged.page <= 0 ? 'disabled' : ''} class="px-2 py-0.5 ruin-btn disabled:opacity-35">上一组</button>
              <span>${mPaged.page + 1} / ${mPaged.pageCount}</span>
              <button type="button" data-v49-ws-member-page="${mPaged.page + 1}" ${mPaged.page >= mPaged.pageCount - 1 ? 'disabled' : ''} class="px-2 py-0.5 ruin-btn disabled:opacity-35">下一组</button>
            </div>` : ''}
          </div>`;
        }
        return `<div data-v49-ws-jewel-group="${g.count}" class="p-2.5 rounded-lg border ${cardCls} text-xs space-y-1.5">
          <div class="flex items-center justify-between gap-1.5">
            <span class="font-bold ${g.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'} break-words">${isPickedGroup ? '✓ ' : ''}${escHtmlV41(g.label)}</span>
            <span class="shrink-0 text-[11px] mono-num text-[#cbb894]">Lv.${g.reqLevel}${g.count > 1 ? ` · ×${g.count}` : ''}${g.lockedCount > 0 ? ` · 🔒${g.count > 1 ? `${g.lockedCount}/${g.count}` : '已锁'}` : ''}</span>
          </div>
          ${renderStatRowsBlockHtml(g.statRows)}
          ${footerHtml}
          ${membersHtml}
        </div>`;
      }).join('');

  return `<div class="space-y-2.5">
    ${selectedPreview}
    <div class="p-2.5 rounded-lg bg-[#130f0b] border border-[#3a2f22] space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-xs font-bold text-fuchsia-200">◆ 宝珠匣选珠（持有 ${proj.totalJewels} 枚${proj.isFiltered ? ` · 匹配 ${proj.matchedJewels} 枚` : ''}）</span>
        <label class="inline-flex items-center gap-1.5 text-xs text-amber-200 cursor-pointer pd-touch-target">
          <input id="chkWsJewelOnlyLocked" type="checkbox" ${params.onlyLocked ? 'checked' : ''} class="rounded bg-stone-900 border-stone-600" />
          <span>仅看已锁定</span>
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-1">${rarityChips}</div>
      <div class="flex flex-wrap items-center gap-1.5">
        <input id="inpWsJewelSearch" type="search" value="${escHtmlV41(params.keyword)}" placeholder="搜索名称或属性（如：攻速 / IAS / 火抗 / 穿透 / 兽爪）" aria-label="在祭坛筛选可镶嵌宝珠" class="flex-1 min-w-[168px] px-2.5 py-1 rounded bg-[#0b0907] border border-[#4a3c2a] text-xs text-amber-100 placeholder:text-[#7e6f5b] pd-touch-target" />
        <select id="selWsJewelSort" aria-label="祭坛宝珠排序方式" class="px-2 py-1 rounded bg-[#14110e] border border-[#4a3c2a] text-xs text-[#ead7b7] pd-touch-target">${sortOpts}</select>
        <button type="button" data-v49-reset-jewel-filters="ws" class="px-2.5 py-1 ruin-btn text-xs pd-touch-target">重置筛选</button>
      </div>
      <div class="flex flex-wrap items-center gap-1">${statChips}</div>
    </div>
    <div data-v49-ws-jewel-grid="1" class="grid grid-cols-1 sm:grid-cols-2 gap-2">${cardsHtml}</div>
    ${renderJewelPaginationBarHtmlV49('ws', proj.page, proj.pageCount)}
  </div>`;
}
