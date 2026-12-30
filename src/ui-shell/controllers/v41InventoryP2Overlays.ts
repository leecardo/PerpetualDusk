/**
 * PerpetualDusk V4.1 (P2) · Advanced Inventory Overlays, Composite Hunt Filter, Multi-Select,
 * Read-Only Batch Salvage/Dedupe Preview Modal & Reserve-Aware Bulk Rune Synthesis
 */

import {
  ALL_64_AFFIX_FAMILIES_V41,
  ChronicleRuntime,
  computeSalvageYieldV41,
  evaluateBatchCombineRunesV44,
  FORMAL_CATALOG_V41,
  isSalvageProtectedV41,
  formatEquipmentDisplayNameV41,
  projectV41LoadoutToHostGameV4,
  RARITY_LABELS_ZH_V41,
  type EquipmentInstanceV41,
  type V41LiveSession,
} from '../../core-sim';
import { hasPendingV41SettlementsV4, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { translateV41ErrorCodeZh } from './v41EquipCompareAndSmartWear';
import { renderAll, showToast } from './hudAndViewsController';
import { escHtmlV41, rarityTextClassV41 } from './v41ItemFormatterZh';
import { renderSafeHtml, renderSafeHtmlIfChanged } from './renderSafeHtml';

export interface V41HuntFilterState {
  actorFit: 'all' | 'hero' | 'merc';
  forgeState: 'all' | 'craftable_fp' | 'corrupted' | 'natural_t0';
  socketFilter: 'all' | '0' | '2' | '3' | '4';
  statFocus: 'all' | 'pierce' | 'speed' | 'defense_life' | 'resist' | 'skills' | 'resource';
}

let _huntModalAction: ((ev: Event) => void) | null = null;
let _huntResetAction: (() => void) | null = null;
let _huntApplyAction: (() => void) | null = null;
let _contextBodyAction: ((ev: Event) => void) | null = null;
let _batchCommitAction: (() => void) | null = null;
let _clearStashCommitAction: (() => void) | null = null;
let _clearStashChkAction: (() => void) | null = null;
let overlayCommitInFlight = false;

async function commitOverlayOnce(button: HTMLButtonElement, commit: () => Promise<void>, checkbox?: HTMLInputElement | null): Promise<void> {
  if (overlayCommitInFlight || button.disabled) return;
  overlayCommitInFlight = button.disabled = true;
  if (checkbox) checkbox.disabled = true;
  try {
    await commit();
  } finally {
    overlayCommitInFlight = button.disabled = false;
    if (checkbox) checkbox.disabled = false;
  }
}

function ensureGlobalOverlayListenersBound(): void {
  if (typeof document === 'undefined' || (document as any)._v41P2ModalListenersBound) return;
  (document as any)._v41P2ModalListenersBound = true;

  document.getElementById('invHuntModalBody')?.addEventListener('click', (ev) => _huntModalAction?.(ev));
  document.getElementById('btnResetInvHuntOnly')?.addEventListener('click', () => _huntResetAction?.());
  document.getElementById('btnCloseInvHuntModal')?.addEventListener('click', () => {
    document.getElementById('invHuntSheetModal')?.classList.add('hidden');
  });
  document.getElementById('btnApplyCloseInvHunt')?.addEventListener('click', () => _huntApplyAction?.());

  document.getElementById('invContextModalBody')?.addEventListener('click', (ev) => _contextBodyAction?.(ev));
  document.getElementById('btnCloseInvContextModal')?.addEventListener('click', () => {
    document.getElementById('invContextActionModal')?.classList.add('hidden');
  });

  const closeBatchPreview = () => document.getElementById('invBatchPreviewModal')?.classList.add('hidden');
  document.getElementById('btnCloseInvBatchPreview')?.addEventListener('click', closeBatchPreview);
  document.getElementById('btnCancelInvBatchPreview')?.addEventListener('click', closeBatchPreview);
  document.getElementById('btnConfirmInvBatchCommit')?.addEventListener('click', () => _batchCommitAction?.());

  const closeClearStash = () => document.getElementById('clearStashConfirmModal')?.classList.add('hidden');
  document.getElementById('btnCloseClearStashModal')?.addEventListener('click', closeClearStash);
  document.getElementById('btnCancelClearStash')?.addEventListener('click', closeClearStash);
  document.getElementById('chkClearStashIncludeLocked')?.addEventListener('change', () => _clearStashChkAction?.());
  document.getElementById('btnConfirmClearStash')?.addEventListener('click', () => _clearStashCommitAction?.());
}

export function createDefaultV41HuntState(): V41HuntFilterState {
  return { actorFit: 'all', forgeState: 'all', socketFilter: 'all', statFocus: 'all' };
}

export function countActiveV41HuntConditions(hunt: V41HuntFilterState): number {
  let c = 0;
  if (hunt.actorFit !== 'all') c++;
  if (hunt.forgeState !== 'all') c++;
  if (hunt.socketFilter !== 'all') c++;
  if (hunt.statFocus !== 'all') c++;
  return c;
}

function itemMatchesStatFocus(it: EquipmentInstanceV41, focus: V41HuntFilterState['statFocus']): boolean {
  if (focus === 'all') return true;
  if (focus === 'skills' && (it.rarity === 'unique' || it.rarity === 'set' || it.rarity === 'runeword')) {
    return true;
  }
  for (const af of it.affixes) {
    const id = af.affixId;
    if (focus === 'pierce' && (id.includes('pen') || id.includes('pierce') || id.includes('conv'))) return true;
    if (focus === 'speed' && (id.includes('ias') || id.includes('fcr') || id.includes('move'))) return true;
    if (focus === 'defense_life' && (id.includes('life') || id.includes('armor') || id.includes('phys_dr') || id.includes('dodge'))) return true;
    if (focus === 'resist' && id.includes('res')) return true;
    if (focus === 'skills' && id.includes('skill')) return true;
    if (focus === 'resource' && (id.includes('mana') || id.includes('leech') || id.includes('regen') || id.includes('ene') || id.includes('reserv'))) return true;
    const fam = ALL_64_AFFIX_FAMILIES_V41.find((x) => x.affixId === id);
    const lbl = fam?.label ?? '';
    if (focus === 'pierce' && (lbl.includes('穿透') || lbl.includes('转'))) return true;
    if (focus === 'speed' && (lbl.includes('攻速') || lbl.includes('施法') || lbl.includes('移速'))) return true;
    if (focus === 'defense_life' && (lbl.includes('生命') || lbl.includes('护甲') || lbl.includes('减伤'))) return true;
    if (focus === 'resist' && lbl.includes('抗性')) return true;
    if (focus === 'skills' && lbl.includes('技能')) return true;
    if (focus === 'resource' && (lbl.includes('魔力') || lbl.includes('法力') || lbl.includes('回复') || lbl.includes('吸取') || lbl.includes('保留'))) return true;
  }
  return false;
}

export function matchesV41HuntFilter(it: EquipmentInstanceV41, hunt: V41HuntFilterState): boolean {
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  if (hunt.actorFit === 'hero' && !(base && base.allowedHeroSlots.length > 0)) return false;
  if (hunt.actorFit === 'merc' && !(base && (base.allowedMercSlots?.length ?? 0) > 0)) return false;

  if (hunt.forgeState === 'craftable_fp' && (it.corrupted || it.remainingFp <= 0)) return false;
  if (hunt.forgeState === 'corrupted' && !it.corrupted) return false;
  if (hunt.forgeState === 'natural_t0' && !it.isNaturalT0) return false;

  if (hunt.socketFilter !== 'all') {
    const want = Number(hunt.socketFilter);
    if (want === 4 ? it.sockets.length < 4 : it.sockets.length !== want) return false;
  }

  return itemMatchesStatFocus(it, hunt.statFocus);
}

export function renderV41ActiveConditionsBar(params: {
  readonly hunt: V41HuntFilterState;
  readonly qualityFilter: string;
  readonly partFilter: string;
  readonly searchKw: string;
  readonly matchedCount: number;
  readonly totalCount: number;
}): void {
  const huntCnt = countActiveV41HuntConditions(params.hunt);
  const badge = document.getElementById('invHuntCountBadge');
  if (badge) {
    badge.classList.toggle('hidden', huntCnt === 0);
    badge.textContent = String(huntCnt);
  }

  const bar = document.getElementById('invActiveConditionsBar');
  if (!bar) return;
  const tags: string[] = [];
  if (params.partFilter !== 'all') tags.push(`部位:${params.partFilter}`);
  if (params.qualityFilter !== 'all') tags.push(`品质:${params.qualityFilter}`);
  if (params.searchKw.trim()) tags.push(`搜索:"${params.searchKw.trim()}"`);
  if (params.hunt.actorFit !== 'all') tags.push(params.hunt.actorFit === 'merc' ? '随从可穿' : '主角可穿');
  if (params.hunt.forgeState !== 'all') {
    tags.push(
      params.hunt.forgeState === 'craftable_fp' ? '可继续锻造(FP>0)' :
      params.hunt.forgeState === 'corrupted' ? '已瓦尔腐化' : '天选 ★T0',
    );
  }
  if (params.hunt.socketFilter !== 'all') tags.push(`${params.hunt.socketFilter}孔`);
  if (params.hunt.statFocus !== 'all') {
    const mapZh: Record<string, string> = {
      pierce: '穿透/转伤', speed: '急速档位', defense_life: '生命/护甲', resist: '元素抗性', skills: '技能增益',
    };
    tags.push(`词条:${mapZh[params.hunt.statFocus] ?? params.hunt.statFocus}`);
  }

  if (tags.length === 0) {
    bar.classList.add('hidden');
    bar.replaceChildren();
    return;
  }
  bar.classList.remove('hidden');
  renderSafeHtmlIfChanged(bar, `
    <div class="flex flex-wrap items-center gap-1.5 text-[#e6d5b8]">
      <span class="text-amber-300 font-semibold">命中 ${params.matchedCount} / ${params.totalCount} 件</span>
      ${tags.map((t) => `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-amber-700/50 text-amber-100">${escHtmlV41(t)}</span>`).join('')}
    </div>
    <button id="btnV41ResetAllInvFilters" type="button" class="px-2 py-0.5 ruin-btn text-[11px] text-amber-200">清除全部条件</button>
  `);
}

export function renderV41MultiSelectBar(params: {
  readonly isStash: boolean;
  readonly active: boolean;
  readonly selectedUids: ReadonlySet<string>;
  readonly visibleCount: number;
  readonly pageCount?: number;
  readonly lockedSelectedCount?: number;
  readonly unlockedSelectedCount?: number;
  readonly hiddenSelectedCount?: number;
  readonly onlySelectedFilter?: boolean;
}): void {
  const btn = document.getElementById('btnToggleInvMultiSelect');
  if (btn) {
    btn.className = params.active
      ? 'ruin-btn-ember px-2.5 py-1 text-xs font-bold pd-touch-target'
      : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
    btn.textContent = params.active ? `退出多选 (${params.selectedUids.size})` : '多选';
  }
  const bar = document.getElementById('invMultiSelectBar');
  if (!bar) return;
  if (!params.active) {
    bar.classList.add('hidden');
    bar.replaceChildren();
    return;
  }
  const selCnt = params.selectedUids.size;
  const lockedCnt = params.lockedSelectedCount ?? 0;
  const unlockedCnt = params.unlockedSelectedCount ?? Math.max(0, selCnt - lockedCnt);
  const hiddenCnt = params.hiddenSelectedCount ?? 0;
  const pageCnt = params.pageCount ?? params.visibleCount;
  const disAttr = selCnt === 0 ? 'disabled' : '';
  const hiddenWarnHtml = hiddenCnt > 0
    ? `<span class="px-1.5 py-0.5 rounded bg-amber-950/85 border border-amber-500/75 text-amber-200 font-semibold">⚠ 其中 ${hiddenCnt} 件不在当前筛选结果中</span>`
    : '';
  bar.classList.remove('hidden');
  renderSafeHtmlIfChanged(bar, `
    <div class="w-full flex flex-wrap items-center justify-between gap-1.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="font-bold text-amber-200">已选择 ${selCnt} 件 · 已锁 ${lockedCnt} 件 · 未锁 ${unlockedCnt} 件</span>
        ${hiddenWarnHtml}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button id="btnV41MultiSelectPage" type="button" class="px-2 py-0.5 ruin-btn text-[11px] pd-touch-chip">选择本页 ${pageCnt} 件</button>
        <button id="btnV41MultiInvertPage" type="button" class="px-2 py-0.5 ruin-btn text-[11px] pd-touch-chip">反选本页</button>
        <button id="btnV41MultiSelectAllVisible" type="button" class="px-2 py-0.5 ruin-btn text-[11px] pd-touch-chip">选择全部结果 ${params.visibleCount} 件</button>
        ${selCnt > 0 ? `<button id="btnV41MultiToggleOnlySelected" type="button" class="px-2 py-0.5 ${params.onlySelectedFilter ? 'ruin-btn-ember' : 'ruin-btn'} text-[11px] pd-touch-chip">${params.onlySelectedFilter ? '查看全部结果' : '查看已选'}</button>` : ''}
        <button id="btnV41MultiClearSelection" type="button" class="px-2 py-0.5 ruin-btn text-[11px] pd-touch-chip">清空选择</button>
      </div>
    </div>
    <div class="w-full flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-amber-700/30">
      <div class="flex flex-wrap items-center gap-1.5">
        <button id="btnV41MultiLockAll" type="button" ${disAttr} class="px-2.5 py-1 ruin-btn text-[11px] text-amber-200 font-semibold disabled:opacity-35 pd-touch-chip">🔒 全部锁定</button>
        <button id="btnV41MultiUnlockAll" type="button" ${disAttr} class="px-2.5 py-1 ruin-btn text-[11px] text-stone-200 disabled:opacity-35 pd-touch-chip">🔓 全部解锁</button>
        <button id="btnV41MultiMoveContainer" type="button" ${disAttr} class="px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold disabled:opacity-35 pd-touch-chip">${params.isStash ? '📤 批量取回背包' : '📦 批量存入仓库'}</button>
      </div>
      <div class="pd-danger-zone-sep flex items-center">
        <button id="btnV41MultiSalvagePreview" type="button" ${disAttr} class="px-2.5 py-1 ruin-btn text-[11px] text-rose-200 border-rose-700/60 disabled:opacity-35 pd-touch-chip">♻ 批量拆解预览</button>
      </div>
    </div>
  `);
}

export function openV41HuntModal(
  sourceList: readonly EquipmentInstanceV41[],
  hunt: V41HuntFilterState,
  onChanged: () => void,
): void {
  ensureGlobalOverlayListenersBound();
  const modal = document.getElementById('invHuntSheetModal');
  const body = document.getElementById('invHuntModalBody');
  const readout = document.getElementById('invHuntLiveMatchReadout');
  if (!modal || !body) return;

  const paint = () => {
    const matched = sourceList.filter((it) => matchesV41HuntFilter(it, hunt)).length;
    if (readout) readout.textContent = `当前容器匹配 ${matched} / ${sourceList.length} 件`;

    const mkPill = (group: keyof V41HuntFilterState, val: string, label: string) => {
      const on = hunt[group] === val;
      return `<button type="button" data-v41-hunt-group="${group}" data-v41-hunt-val="${val}" class="px-2.5 py-1 rounded text-xs ${on ? 'ruin-btn-ember font-bold' : 'ruin-btn'}">${label}</button>`;
    };

    renderSafeHtml(body, `
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold text-amber-200">1. 适用配装对象</div>
        <div class="flex flex-wrap gap-1.5">
          ${mkPill('actorFit', 'all', '全部对象')}
          ${mkPill('actorFit', 'hero', '主角可穿戴')}
          ${mkPill('actorFit', 'merc', '契约随从可穿戴')}
        </div>
      </div>
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold text-amber-200">2. 锻造潜能与圣杯异变状态</div>
        <div class="flex flex-wrap gap-1.5">
          ${mkPill('forgeState', 'all', '全部状态')}
          ${mkPill('forgeState', 'craftable_fp', '可继续锻造 (未腐化且 FP>0)')}
          ${mkPill('forgeState', 'corrupted', '已瓦尔腐化')}
          ${mkPill('forgeState', 'natural_t0', '★T0 天选满变')}
        </div>
      </div>
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold text-amber-200">3. 镶孔数量筛选</div>
        <div class="flex flex-wrap gap-1.5">
          ${mkPill('socketFilter', 'all', '不限孔数')}
          ${mkPill('socketFilter', '0', '无孔 (0孔)')}
          ${mkPill('socketFilter', '2', '2 孔底材/装备')}
          ${mkPill('socketFilter', '3', '3 孔底材/装备')}
          ${mkPill('socketFilter', '4', '4+ 孔终局底材')}
        </div>
      </div>
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold text-amber-200">4. 核心构筑词条方向</div>
        <div class="flex flex-wrap gap-1.5">
          ${mkPill('statFocus', 'all', '全部词条')}
          ${mkPill('statFocus', 'pierce', '元素穿透 / 转伤')}
          ${mkPill('statFocus', 'speed', '攻速 / 施法急速 / 移速')}
          ${mkPill('statFocus', 'defense_life', '生命上限 / 护甲 / 减伤')}
          ${mkPill('statFocus', 'resist', '元素与毒素抗性')}
          ${mkPill('statFocus', 'skills', '技能等级与传世特效')}
        </div>
      </div>
    `);
  };

  paint();
  modal.classList.remove('hidden');

  _huntModalAction = (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest('[data-v41-hunt-group]') as HTMLElement | null;
    if (!btn) return;
    const g = btn.getAttribute('data-v41-hunt-group') as keyof V41HuntFilterState;
    const v = btn.getAttribute('data-v41-hunt-val') || 'all';
    (hunt as any)[g] = v;
    paint();
    onChanged();
  };
  _huntResetAction = () => {
    Object.assign(hunt, createDefaultV41HuntState());
    paint();
    onChanged();
  };
  _huntApplyAction = () => {
    onChanged();
    modal.classList.add('hidden');
  };
}

export function openV41ViewModeModal(
  currentMode: 'gallery' | 'detail',
  onSelect: (nextMode: 'gallery' | 'detail') => void,
): void {
  ensureGlobalOverlayListenersBound();
  const modal = document.getElementById('invContextActionModal');
  const title = document.getElementById('invContextModalTitle');
  const body = document.getElementById('invContextModalBody');
  if (!modal || !body) return;
  if (title) title.textContent = '切换装备列表视图模式';
  renderSafeHtml(body, `
    <button type="button" data-v41-pick-view="gallery" class="w-full p-2.5 rounded-lg text-left border ${currentMode === 'gallery' ? 'border-amber-500 bg-amber-950/35 text-amber-100' : 'border-stone-800 bg-[#14100c] text-stone-300'}">
      <div class="font-bold">❖ 双列博物架紧凑网格 ${currentMode === 'gallery' ? '(当前)' : ''}</div>
      <div class="text-[11px] opacity-80">同屏浏览更多战利品，显示品质、等级、孔位与快捷穿戴/祭坛操作</div>
    </button>
    <button type="button" data-v41-pick-view="detail" class="w-full p-2.5 rounded-lg text-left border ${currentMode === 'detail' ? 'border-amber-500 bg-amber-950/35 text-amber-100' : 'border-stone-800 bg-[#14100c] text-stone-300'}">
      <div class="font-bold">📜 单列完整词缀详单视图 ${currentMode === 'detail' ? '(当前)' : ''}</div>
      <div class="text-[11px] opacity-80">在卡片上直接展开装备完整中文词缀数值与套装/符语详情，方便逐条对比</div>
    </button>
  `);
  modal.classList.remove('hidden');
  _contextBodyAction = (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest('[data-v41-pick-view]') as HTMLElement | null;
    if (!btn) return;
    const mode = btn.getAttribute('data-v41-pick-view') === 'detail' ? 'detail' : 'gallery';
    onSelect(mode);
    modal.classList.add('hidden');
  };
}

function unlockedKeepers(v41: V41LiveSession, ids: readonly string[] = []) {
  if (!ids.length) return [];
  const remaining = new Set(ids);
  const session = v41.getSession();
  const pending: string[] = [];
  for (const items of [session.inventory, session.stash ?? []]) {
    for (const item of items) {
      if (remaining.delete(item.itemUid) && !item.locked) pending.push(item.itemUid);
    }
  }
  return remaining.size ? null : pending;
}
export function openV41BatchSalvagePreviewModal(params: {
  readonly v41: V41LiveSession;
  readonly titleZh: string;
  readonly candidates: readonly EquipmentInstanceV41[];
  readonly keeperUidsToLock?: readonly string[];
  readonly onCommitted: () => void;
}): void {
  ensureGlobalOverlayListenersBound();
  const modal = document.getElementById('invBatchPreviewModal');
  const titleEl = document.getElementById('invBatchPreviewTitle');
  const bodyEl = document.getElementById('invBatchPreviewBody');
  const confirmBtn = document.getElementById('btnConfirmInvBatchCommit') as HTMLButtonElement | null;
  if (overlayCommitInFlight || !modal || !bodyEl || !confirmBtn) return;
  const keeperCount = unlockedKeepers(params.v41, params.keeperUidsToLock)?.length ?? 0;

  const safeCandidates = params.candidates.filter(
    (it) => !it.locked && it.sockets.every((s) => s.kind === 'empty'),
  );
  const skippedLockedOrSocketed = params.candidates.length - safeCandidates.length;
  let sumGold = 0;
  let sumDust = 0;
  for (const it of safeCandidates) {
    const y = computeSalvageYieldV41(it);
    sumGold += y.goldReturned;
    sumDust += y.dustReturned;
  }

  if (titleEl) titleEl.textContent = params.titleZh;
  const listHtml =
    safeCandidates.length === 0
      ? '<div class="p-3 rounded bg-stone-950 border border-stone-800 text-stone-400">当前没有符合安全拆解条件的装备（已自动保护所有 🔒 上锁装备与含镶嵌物装备）。</div>'
      : `<div class="max-h-48 overflow-y-auto space-y-1 pr-1">
          ${safeCandidates
            .map((it) => {
              const y = computeSalvageYieldV41(it);
              return `<div class="px-2 py-1 rounded bg-[#14100c] border border-stone-800 flex items-center justify-between gap-2 text-[11px]">
                <span class="truncate ${rarityTextClassV41(it.rarity)}">${escHtmlV41(formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41))} (Lv.${it.itemLevel})</span>
                <span class="text-amber-200 shrink-0">+${y.goldReturned}G / +${y.dustReturned}尘</span>
              </div>`;
            })
            .join('')}
        </div>`;

  renderSafeHtml(bodyEl, `
    <div class="p-2.5 rounded bg-amber-950/35 border border-amber-600/50 space-y-1 text-xs">
      <div>待拆解件数：<strong class="text-amber-200">${safeCandidates.length} 件</strong>${skippedLockedOrSocketed > 0 ? `（已自动跳过保护 ${skippedLockedOrSocketed} 件上锁/已镶嵌装备）` : ''}</div>
      ${keeperCount ? `<div class="text-emerald-300">去重保护：将自动为 ${keeperCount} 件最高品质首选藏品加上 🔒 锁定保护</div>` : ''}
      <div>预计回收通货：<strong class="text-amber-300">+${sumGold} 金币</strong> · <strong class="text-sky-300">+${sumDust} 奥术粉尘</strong></div>
    </div>
    ${listHtml}
  `);

  confirmBtn.disabled = safeCandidates.length === 0 && keeperCount === 0;
  modal.classList.remove('hidden');

  _batchCommitAction = () => {
    void commitOverlayOnce(confirmBtn, async () => {
      if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
      const keepers = unlockedKeepers(params.v41, params.keeperUidsToLock);
      if (!keepers) { showToast('首选藏品已变动，请重新预览。', 'warn'); return; }
      if (keepers.length) {
        const result = await params.v41.commitIntent({ kind: 'set_locks_v48', expectedRev: params.v41.getSession().rev, itemUids: keepers, locked: true });
        if (!result.ok) {
          showToast(`首选藏品锁定失败，已停止拆解：${translateV41ErrorCodeZh(result.errorCode)}`, 'warn');
          return;
        }
      }
      if (safeCandidates.length > 0) {
        const res = await params.v41.commitIntent({
          kind: 'workshop_craft_v41',
          expectedRev: params.v41.getSession().rev,
          craft: {
            craftId: 'W10',
            itemUids: safeCandidates.map((x) => x.itemUid),
            confirmDestroySocketed: false,
          },
        });
        if (res.ok) {
          showToast(`批量拆解完成：共拆解 ${safeCandidates.length} 件，回收 +${sumGold} 金币 / +${sumDust} 奥术粉尘！`, 'gold');
        } else {
          const saved = keepers.length ? `已锁定 ${keepers.length} 件首选珍品。` : '';
          showToast(`${saved}拆解被拦截: ${translateV41ErrorCodeZh(res.errorCode)}`, 'warn');
          if (keepers.length) projectV41LoadoutToHostGameV4(params.v41);
          if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
          return;
        }
      } else if (keepers.length) {
        showToast(`已自动锁定保护 ${keepers.length} 件首选珍品！`, 'gold');
      } else {
        showToast('首选藏品均已锁定，无需重复操作。', 'gold');
      }
      modal.classList.add('hidden');
      projectV41LoadoutToHostGameV4(params.v41);
      params.onCommitted();
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
    });
  };
}

export function openV41ClearStashConfirmModal(v41: V41LiveSession, onCommitted: () => void): void {
  ensureGlobalOverlayListenersBound();
  const modal = document.getElementById('clearStashConfirmModal');
  const sumBox = document.getElementById('clearStashSummaryBox');
  const chkInc = document.getElementById('chkClearStashIncludeLocked') as HTMLInputElement | null;
  const confirmBtn = document.getElementById('btnConfirmClearStash') as HTMLButtonElement | null;
  if (overlayCommitInFlight || !modal || !sumBox || !confirmBtn) return;
  if (chkInc) chkInc.checked = false;

  const paintSummary = () => {
    const stash = v41.getSession().stash ?? [];
    const includeProtected = Boolean(chkInc?.checked);
    const eligible = stash.filter((it) => {
      if (it.sockets.some((s) => s.kind !== 'empty')) return false;
      if (includeProtected) return !it.locked;
      return !isSalvageProtectedV41(it);
    });
    let g = 0;
    let d = 0;
    for (const it of eligible) {
      const y = computeSalvageYieldV41(it);
      g += y.goldReturned;
      d += y.dustReturned;
    }
    renderSafeHtml(sumBox, `
      <div>当前共享仓库总藏品：<strong>${stash.length} 件</strong></div>
      <div>本次将清理过渡装：<strong class="text-amber-300">${eligible.length} 件</strong>（保留保护 ${stash.length - eligible.length} 件）</div>
      <div>折算通货收益：<strong class="text-amber-200">+${g} 金币</strong> · <strong class="text-sky-200">+${d} 奥术粉尘</strong></div>
    `);
    return eligible;
  };

  let preview = paintSummary();
  _clearStashChkAction = () => { preview = paintSummary(); };
  modal.classList.remove('hidden');

  _clearStashCommitAction = () => {
    void commitOverlayOnce(confirmBtn, async () => {
      if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
      const current = new Map((v41.getSession().stash ?? []).map((it) => [it.itemUid, it]));
      if (preview.some((it) => current.get(it.itemUid) !== it)) {
        preview = paintSummary();
        showToast('仓库物品已变化，请重新核对清理范围', 'warn');
        return;
      }
      const eligible = preview;
      if (eligible.length === 0) {
        showToast('当前共享仓库内没有可清理的未保护过渡装备', 'info');
        modal.classList.add('hidden');
        return;
      }
      const res = await v41.commitIntent({
        kind: 'workshop_craft_v41',
        expectedRev: v41.getSession().rev,
        craft: { craftId: 'W10', itemUids: eligible.map((x) => x.itemUid), confirmDestroySocketed: false },
      });
      if (res.ok) showToast(`已清理共享仓库 ${eligible.length} 件过渡装备并折算通货！`, 'gold');
      else showToast('仓库清理未完成，请重新预览', 'warn');
      modal.classList.add('hidden');
      projectV41LoadoutToHostGameV4(v41);
      onCommitted();
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
    }, chkInc);
  };
}

export function openV41BatchMenuModal(params: {
  readonly v41: V41LiveSession;
  readonly isStash: boolean;
  readonly visibleItems: readonly EquipmentInstanceV41[];
  readonly onCommitted: () => void;
}): void {
  ensureGlobalOverlayListenersBound();
  const modal = document.getElementById('invContextActionModal');
  const title = document.getElementById('invContextModalTitle');
  const body = document.getElementById('invContextModalBody');
  if (!modal || !body) return;
  if (title) title.textContent = params.isStash ? '共享仓库批量管理' : '随身背包批量管理';

  const transitionItems = params.visibleItems.filter((it) => !isSalvageProtectedV41(it));

  const byCatalog = new Map<string, EquipmentInstanceV41[]>();
  for (const it of params.visibleItems) {
    if (!it.catalogRefId) continue;
    const arr = byCatalog.get(it.catalogRefId) ?? [];
    arr.push(it);
    byCatalog.set(it.catalogRefId, arr);
  }
  const dedupeKeepers: string[] = [];
  const dedupeExtras: EquipmentInstanceV41[] = [];
  for (const [, group] of byCatalog) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => Number(b.isNaturalT0) - Number(a.isNaturalT0) || b.itemLevel - a.itemLevel);
    dedupeKeepers.push(sorted[0].itemUid);
    for (let i = 1; i < sorted.length; i++) {
      if (!sorted[i].locked && sorted[i].sockets.every((s) => s.kind === 'empty')) dedupeExtras.push(sorted[i]);
    }
  }

  const isUnlockedTreasure = (it: EquipmentInstanceV41) => !it.locked && (it.isNaturalT0 ||
    ['unique', 'set', 'monster_infrequent', 'runeword', 'crafted'].includes(it.rarity));
  const unlockedTreasures = new Set(params.visibleItems.filter(isUnlockedTreasure).map(it => it.itemUid));

  renderSafeHtml(body, `
    <button type="button" data-v41-batch-op="salvage_transition" class="w-full p-2.5 rounded-lg text-left border border-stone-800 hover:border-amber-600/70 bg-[#14100c] space-y-0.5">
      <div class="font-bold text-amber-200">♻ 批量拆解当前列表过渡装 (${transitionItems.length} 件)</div>
      <div class="text-[11px] text-stone-400">打开只读预览核对无孔白板/蓝装/黄装回收明细，自动保护 ≥2 孔符语底材与全部珍品</div>
    </button>
    <button type="button" data-v41-batch-op="dedupe_catalog" class="w-full p-2.5 rounded-lg text-left border border-stone-800 hover:border-amber-600/70 bg-[#14100c] space-y-0.5">
      <div class="font-bold text-emerald-200">🏆 同名暗金/绿套/特绿智能去重 (冗余 ${dedupeExtras.length} 件)</div>
      <div class="text-[11px] text-stone-400">自动加锁每件同名藏品中最高等级/★T0 的首选件，预览拆解多余未上锁重复件</div>
    </button>
    <button type="button" data-v41-batch-op="lock_treasures" class="w-full p-2.5 rounded-lg text-left border border-stone-800 hover:border-amber-600/70 bg-[#14100c] space-y-0.5">
      <div class="font-bold text-sky-200">🔒 一键锁定全部高阶珍品 (${unlockedTreasures.size} 件未锁)</div>
      <div class="text-[11px] text-stone-400">为当前列表内全部暗金、套装、特绿、符文之语、手工橙装与 ★T0 装备加上锁定保护</div>
    </button>
    ${
      params.isStash
        ? `<button type="button" data-v41-batch-op="clear_stash_modal" class="w-full p-2.5 rounded-lg text-left border border-red-900/70 hover:border-red-500/80 bg-red-950/25 space-y-0.5">
            <div class="font-bold text-red-200">🗑 共享仓库整仓过渡装清理…</div>
            <div class="text-[11px] text-red-300/80">进入独立二次确认弹窗清理整座仓库未保护过渡装</div>
          </button>`
        : ''
    }
  `);
  modal.classList.remove('hidden');

  _contextBodyAction = (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest('[data-v41-batch-op]') as HTMLButtonElement | null;
    if (!btn) return;
    const op = btn.getAttribute('data-v41-batch-op');
    modal.classList.add('hidden');
    if (op === 'salvage_transition') {
      openV41BatchSalvagePreviewModal({
        v41: params.v41,
        titleZh: '批量拆解过渡装备预览（二次确认）',
        candidates: transitionItems,
        onCommitted: params.onCommitted,
      });
    } else if (op === 'dedupe_catalog') {
      openV41BatchSalvagePreviewModal({
        v41: params.v41,
        titleZh: '同名圣杯藏品去重与首选加锁预览',
        candidates: dedupeExtras,
        keeperUidsToLock: dedupeKeepers,
        onCommitted: params.onCommitted,
      });
    } else if (op === 'lock_treasures') {
      void commitOverlayOnce(btn, async () => {
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
        const session = params.v41.getSession();
        const source = params.isStash ? session.stash ?? [] : session.inventory;
        const itemUids = source.filter(it => unlockedTreasures.has(it.itemUid) && isUnlockedTreasure(it)).map(it => it.itemUid);
        const cnt = itemUids.length;
        if (cnt) {
          const result = await params.v41.commitIntent({ kind: 'set_locks_v48', expectedRev: session.rev, itemUids, locked: true });
          if (!result.ok) { showToast(`锁定失败：${translateV41ErrorCodeZh(result.errorCode)}`, 'warn'); return; }
        }
        showToast(cnt > 0 ? `🔒 已锁定保护 ${cnt} 件高阶珍品 (${RARITY_LABELS_ZH_V41.unique}/套装/符语/橙装)！` : '原列表中已没有需要锁定的高阶珍品', 'gold');
        params.onCommitted();
      });
    } else if (op === 'clear_stash_modal') {
      openV41ClearStashConfirmModal(params.v41, params.onCommitted);
    }
  };
}

export async function bulkCombineV41RunesKeepingReserve(v41: V41LiveSession, reserveEach = 2): Promise<number> {
  if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
  for (let attempt = 0; attempt < 2; attempt++) {
    const sess = v41.getSession();
    const preview = evaluateBatchCombineRunesV44(sess.wallet, reserveEach);
    if (!preview.ok) return 0;
    const res = await v41.commitIntent({
      kind: 'batch_combine_runes_v44',
      expectedRev: sess.rev,
      reserveEach,
    });
    if (res.ok) return preview.totalCombines;
    if (res.errorCode === 'STALE_REV' || res.errorCode === 'EXPECTED_REV_MISMATCH') {
      await v41.reloadFromGateway();
      continue;
    }
    return 0;
  }
  return 0;
}
