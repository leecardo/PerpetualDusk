/**
 * PerpetualDusk V4.4 (`v4.4.0.3` · V4.4-M03) · Altar Dual-State Workbench UI,
 * Single-Source 36-Runeword Readiness Filter, 4-Tier Craft Risk Matrix & `previewToken` Guard
 */

import {
  evaluateAltarItemCraftMatrixV44,
  evaluateAltarMaterialReadinessV44,
  evaluateBatchCombineRunesV44,
  evaluateRunewordReadinessV44,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  isAltarPreviewTokenFreshV44,
  type AltarCraftRiskTierV44,
  type EquipmentInstanceV41,
  type GemColorV41,
  type RunewordReadinessEntryV44,
  type RunewordReadinessStatusV44,
  type StaticAltarQuoteV44,
  type V41LiveSession,
} from '../../core-sim';
import { renderSafeHtmlIfChanged } from './renderSafeHtml';
import { getV41RuneIconUri, renderV41InlineMiniIconHtml } from './v41IconRenderer';
import { translateV41ErrorCodeZh } from './v41EquipCompareAndSmartWear';
import { escHtmlV41, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';
import { isGoalPinnedV44 } from './v44GoalTrackerUi';
import {
  formatRuneCombineBlockerSummaryZhV44,
  renderGemBatchCombineToolbarHtmlV44,
} from './v44InventoryDecisionUi';

export type RunewordFilterTabV44 = 'all' | RunewordReadinessStatusV44;

export function riskTierBadgeClassesV44(tier: AltarCraftRiskTierV44): string {
  if (tier === 'safe_reversible') return 'bg-emerald-950/75 border-emerald-500/70 text-emerald-200';
  if (tier === 'deterministic_cost') return 'bg-amber-950/75 border-amber-500/70 text-amber-200';
  if (tier === 'random_variance') return 'bg-orange-950/80 border-orange-500/75 text-orange-200';
  return 'bg-rose-950/85 border-rose-500/85 text-rose-200';
}

export function renderAltarStateAItemCraftMatrixHtmlV44(params: {
  readonly v41: V41LiveSession;
  readonly item: EquipmentInstanceV41;
  readonly activeCraftMode: string;
}): string {
  const { v41, item, activeCraftMode } = params;
  const rows = evaluateAltarItemCraftMatrixV44(v41.getSession(), item.itemUid, FORMAL_CATALOG_V41);
  const cards = rows
    .map((r) => {
      const isSelected = activeCraftMode === r.craftMode
        || (r.craftMode === 'W05_RUNE' && (activeCraftMode === 'W05_GEM' || activeCraftMode === 'W05_JEWEL'))
        || (r.craftMode === 'W11' && (activeCraftMode === 'W11_DEFENSE' || activeCraftMode === 'W11_MASTERY'));
      const selBorder = isSelected
        ? 'border-amber-400 bg-[#221a12]'
        : r.available
          ? 'border-[#3a2f22] bg-[#14100d] hover:border-amber-600/60'
          : 'border-stone-800/80 bg-[#0d0b09] opacity-65';
      const marker = isSelected ? '●' : '○';
      return `<button
        type="button"
        data-v44-pick-craft="${escHtmlV41(r.craftMode === 'W11' ? 'W11_DEFENSE' : r.craftMode)}"
        ${r.available ? '' : 'disabled'}
        class="p-2 rounded-lg border text-left transition space-y-1 text-xs ${selBorder}"
      >
        <div class="flex flex-wrap items-center justify-between gap-1">
          <span class="font-bold text-amber-100">${marker} ${escHtmlV41(r.craftCodeZh)} · ${escHtmlV41(r.titleZh)}</span>
          <span class="px-1.5 py-0.5 rounded border text-[11px] font-semibold ${riskTierBadgeClassesV44(r.riskTier)}">${escHtmlV41(r.riskLabelZh)}</span>
        </div>
        <div class="text-[11px] ${r.available ? 'text-[#cbb894]' : 'text-rose-300'}">
          ${escHtmlV41(r.available ? r.costSummaryZh : `不可用：${r.disabledReasonZh ?? ''}`)}
        </div>
      </button>`;
    })
    .join('');

  return `<div data-v44-altar-state="item_loaded" class="p-3 rounded-lg bg-[#120e0b] border border-[#3a2f22] space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-xs font-bold text-amber-200">⚒ 当前置入装备【${escHtmlV41(formatEquipmentDisplayNameV41(item, FORMAL_CATALOG_V41))}】可执行工艺矩阵</div>
        <div class="text-[11px] text-[#a89880]">按四级风险分色展示可用工艺与不可用原因；点击任一可用条目立即切换参数并零消耗刷新报价</div>
      </div>
      <button type="button" data-v44-ws-clear-target="1" class="px-2.5 py-1 ruin-btn text-xs text-amber-200">
        ← 清空置入 · 查看 42 符语与合成总览
      </button>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-2">${cards}</div>
  </div>`;
}

function renderSingleRunewordReadinessCardHtmlV44(
  entry: RunewordReadinessEntryV44,
  walletRunes: Readonly<Record<string, number>>,
): string {
  const { runeword: rw, status, statusLabelZh } = entry;
  const statusCls = status === 'ready_now'
    ? 'bg-emerald-950/80 border-emerald-500/75 text-emerald-200'
    : status === 'partial_in_progress'
      ? 'bg-sky-950/80 border-sky-500/75 text-sky-200'
      : status === 'missing_base'
        ? 'bg-amber-950/75 border-amber-500/70 text-amber-200'
        : 'bg-stone-900 border-stone-700 text-stone-300';

  const seqBadges = rw.sequence
    .map((rid, idx) => {
      const filled = entry.recommendedBase && idx < entry.recommendedBase.filledPrefixLength;
      const have = (walletRunes[rid] ?? 0) > 0;
      const cls = filled
        ? 'bg-emerald-950/85 border-emerald-400 text-emerald-200 font-bold'
        : have
          ? 'bg-amber-950/70 border-amber-500/70 text-amber-200 font-semibold'
          : 'bg-stone-900 border-stone-700 text-stone-400';
      return `<span class="px-1.5 py-0.5 rounded text-[11px] border inline-flex items-center gap-1 ${cls}">${renderV41InlineMiniIconHtml(getV41RuneIconUri(rid), 'w-3.5 h-3.5')}${rid}${filled ? '(已嵌)' : `(×${walletRunes[rid] ?? 0})`}</span>`;
    })
    .join('<span class="text-stone-500 mx-0.5">→</span>');

  const sampleLines = formatPayloadLinesZhV41(
    rw.buildPayload((rw.rollableRange.min + rw.rollableRange.max) / 2),
  ).slice(0, 3).join(' · ');

  const contentionPill = entry.sharedStockContention && entry.sharedContentionNoteZh
    ? `<span data-v44-rw-contention="1" class="px-1.5 py-0.5 rounded bg-amber-950/85 border border-amber-400/75 text-amber-200 text-[11px] font-semibold">⚠ ${escHtmlV41(entry.sharedContentionNoteZh)}</span>`
    : '';

  let detailLine = '';
  if (entry.recommendedBase) {
    const b = entry.recommendedBase;
    const prefixNote = b.filledPrefixLength > 0 ? ` · 已嵌前缀 ${b.filledPrefixLength}/${rw.sequence.length} 孔` : ` · ${rw.sequence.length} 孔干净灰白底材`;
    detailLine = `<div class="text-[11px] text-emerald-200/90">匹配底材：[${escHtmlV41(b.containerTagZh)}] ${escHtmlV41(b.baseLabelZh)}${escHtmlV41(prefixNote)}</div>`;
  } else if (entry.hasPunchableUnsocketedBase) {
    detailLine = `<div class="text-[11px] text-amber-200/90">差精确 ${rw.sequence.length} 孔灰白底材（已持有无孔合法底材，可先执行装备打孔）</div>`;
  } else {
    detailLine = `<div class="text-[11px] text-stone-400">差精确 ${rw.sequence.length} 孔灰白合法底材（可在铁匠铺直购或刷宝获取）</div>`;
  }

  const missLine = entry.missingRunes.length > 0
    ? `<div class="text-[11px] text-rose-300">差符文：${entry.missingRunes.map((m) => `${m.runeId} 缺 ${m.deficitCount} (需${m.neededCount}/持${m.ownedCount})`).join('、')}</div>`
    : '';

  const rwGoalId = `runeword:${rw.runewordId}`;
  const isPinned = isGoalPinnedV44(rwGoalId);
  const actionBtn =
    (status === 'ready_now' || status === 'partial_in_progress') && entry.recommendedBase && entry.nextRuneToInsert
      ? `<button type="button" data-v44-load-rw-base="${escHtmlV41(entry.recommendedBase.itemUid)}" data-v44-load-rw-rune="${escHtmlV41(entry.nextRuneToInsert)}" data-v44-load-rw-id="${escHtmlV41(rw.runewordId)}" class="px-2.5 py-1 ruin-btn-ember text-xs font-bold pd-touch-chip">
           开始制作 · 选 ${escHtmlV41(entry.nextRuneToInsert)} →
         </button>`
      : entry.hasPunchableUnsocketedBase && entry.punchableBaseUid
        ? `<button type="button" data-v44-punch-rw-base="${escHtmlV41(entry.punchableBaseUid)}" data-v44-punch-sockets="${rw.sequence.length}" data-v44-load-rw-id="${escHtmlV41(rw.runewordId)}" class="px-2.5 py-1 ruin-btn text-xs text-amber-200 pd-touch-chip">
             置入底材去开 ${rw.sequence.length} 孔 →
           </button>`
        : '';

  return `<div data-v44-rw-card="${escHtmlV41(rw.runewordId)}" data-v44-rw-status="${status}" class="p-2.5 rounded-lg bg-[#14100d] border border-[#3a2f22] space-y-1.5 text-xs">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <span class="font-bold text-amber-200">符语【${escHtmlV41(rw.label)}】(${rw.sequence.length}孔 · 需Lv.${rw.reqLevel})${(rw.allowedCategories.some((c) => c === 'wand' || c === 'staff' || c === 'caster_focus') && rw.allowedCategories.some((c) => c === 'claw' || c === 'one_hand_sword' || c === 'scepter' || c === 'dagger')) ? ' <span data-v46-rw-cross-host="1" class="px-1 py-0.5 rounded bg-teal-950/80 border border-teal-500/70 text-teal-200 text-[10px]">法器/兵刃双宿主</span>' : ''}</span>
      <div class="flex flex-wrap items-center gap-1">
        ${contentionPill}
        <span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${statusCls}">${statusLabelZh}</span>
        <button type="button" data-v44-pin-rw-goal="${escHtmlV41(rw.runewordId)}" data-v44-pin-rw-label="${escHtmlV41(rw.label)}" class="px-1.5 py-0.5 ruin-btn text-[11px] text-amber-200 pd-touch-chip">${isPinned ? '📌 已追踪' : '📌 追踪'}</button>
        <button type="button" data-v44-open-codex-term="${escHtmlV41(rw.label)}" data-v44-codex-origin="赫拉迪姆祭坛" class="px-1.5 py-0.5 ruin-btn text-[11px] text-amber-200 pd-touch-chip">📖 圣典</button>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-0.5">${seqBadges}</div>
    ${detailLine}
    ${missLine}
    <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
      <span class="text-[11px] text-[#cbb894] flex-1 min-w-[160px]">${escHtmlV41(sampleLines)}</span>
      ${actionBtn}
    </div>
  </div>`;
}

export function renderAltarStateBOverviewHtmlV44(params: {
  readonly v41: V41LiveSession;
  readonly activeFilter: RunewordFilterTabV44;
  readonly selectedGemColor: 'all' | GemColorV41;
}): string {
  const sess = params.v41.getSession();
  const rwReport = evaluateRunewordReadinessV44(sess, FORMAL_CATALOG_V41);
  const matReady = evaluateAltarMaterialReadinessV44(sess);
  const runeBatchPreview = evaluateBatchCombineRunesV44(sess.wallet, 2);
  const runeBlockerZh = formatRuneCombineBlockerSummaryZhV44(runeBatchPreview.blockedSurplusHints, 2);
  const gemBarHtml = renderGemBatchCombineToolbarHtmlV44(sess.wallet, 'ws', params.selectedGemColor);

  const runeQuickBtns = matReady.readyRuneUpgrades.length === 0
    ? '<span class="text-xs text-stone-400">当前暂无满足材料门槛的符文升阶项</span>'
    : matReady.readyRuneUpgrades
        .slice(0, 8)
        .map(
          (r) => `<button type="button" data-v44-ws-quick-rune="${escHtmlV41(r.outputRuneId)}" class="px-2.5 py-1 ruin-btn text-xs text-amber-200 font-semibold">
            ${r.inputRuneCount}×${r.inputRuneId} → ${r.outputRuneId} (可合 ${r.maxCraftableSteps} 次)
          </button>`,
        )
        .join('');

  const filterTabs: readonly [RunewordFilterTabV44, string][] = [
    ['all', `全部 (${rwReport.counts.total})`],
    ['ready_now', `现在可做 (${rwReport.counts.readyNow})`],
    ['partial_in_progress', `半成品可继续 (${rwReport.counts.partialInProgress})`],
    ['missing_base', `差底材 (${rwReport.counts.missingBase})`],
    ['missing_runes', `差符文 (${rwReport.counts.missingRunes})`],
  ];
  const filterBar = filterTabs
    .map(([k, lbl]) => {
      const on = params.activeFilter === k;
      return `<button type="button" data-v44-rw-filter="${k}" class="px-2.5 py-1 rounded text-xs font-semibold ${on ? 'ruin-btn-ember' : 'ruin-btn'}">${escHtmlV41(lbl)}</button>`;
    })
    .join('');

  const filteredEntries = params.activeFilter === 'all'
    ? rwReport.entries
    : rwReport.entries.filter((e) => e.status === params.activeFilter);

  const rwGrid = filteredEntries.length === 0
    ? '<div class="col-span-full p-4 rounded-lg bg-[#120e0b] border border-stone-800 text-center text-xs text-stone-400">当前筛选分类下暂无符文之语配方。</div>'
    : filteredEntries.map((e) => renderSingleRunewordReadinessCardHtmlV44(e, sess.wallet.runes)).join('');

  return `<div data-v44-altar-state="empty_overview" class="space-y-3">
    <div class="p-3 rounded-lg bg-[#130f0b] border border-amber-700/50 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs font-bold text-amber-200">✦ 宝石与符文可合成就绪工作卡（未置入装备亦可直接执行）</div>
        <span class="text-[11px] text-emerald-300 mono-num">${sess.domain === 'expert' ? '[专家域独立材料库]' : '[普通域独立材料库]'}</span>
      </div>
      ${gemBarHtml}
      <div class="pt-1 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-semibold text-[#d6c4a5]">当前可直接向上合成的符文（支持一键保留 2 枚原子级联合阶或单步合阶）：</div>
          <button
            id="btnAltarBatchCombineRunes"
            type="button"
            data-v44-batch-runes="2"
            class="px-3 py-1 ruin-btn-ember text-xs font-bold pd-touch-target"
          >⚡ 符文一键级联合阶（各留 2 枚）${runeBatchPreview.totalCombines > 0 ? ` · 可合 ${runeBatchPreview.totalCombines} 步` : ''}</button>
        </div>
        ${runeBlockerZh ? `<div class="text-[11px] text-amber-300">⚠ 级联停驻提示：${escHtmlV41(runeBlockerZh)}</div>` : ''}
        <div class="flex flex-wrap items-center gap-1.5">${runeQuickBtns}</div>
      </div>
    </div>

    <div class="p-3 rounded-lg bg-[#130f0b] border border-[#3a2f22] space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-xs font-bold text-amber-200">📜 42 符文之语配方完成度总览</div>
          <div class="text-[11px] text-[#a89880]">自动核验同域符文数量、灰白合法底材精确孔数、非腐化状态与半成品已嵌序列</div>
        </div>
        <div class="flex flex-wrap items-center gap-1">${filterBar}</div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${rwGrid}</div>
    </div>
  </div>`;
}

export function renderStaticAltarQuoteBoxHtmlV44(params: {
  readonly quote: StaticAltarQuoteV44;
  readonly disableRiskSlotsZh?: string | null;
  readonly disableRiskCode?: string | null;
  readonly crimsonGateBlocked?: boolean;
}): string {
  const { quote, disableRiskSlotsZh, disableRiskCode, crimsonGateBlocked } = params;
  const riskBadge = `<span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${riskTierBadgeClassesV44(quote.riskTier)}">${escHtmlV41(quote.riskLabelZh)}</span>`;

  if (disableRiskSlotsZh && disableRiskCode) {
    return `<div class="space-y-1">
      <div class="flex flex-wrap items-center justify-between gap-1">${riskBadge}</div>
      <div class="text-amber-200">⚠ 风险提示：升阶后槽位「${escHtmlV41(disableRiskSlotsZh)}」将因属性不足暂时失活，勾选「允许升阶后暂时超出当前角色属性需求」后即可继续。<span class="hidden" aria-hidden="true">${escHtmlV41(disableRiskCode)}</span></div>
    </div>`;
  }

  if (!quote.ok) {
    const errText = quote.customErrorZh ?? translateV41ErrorCodeZh(quote.errorCode);
    return `<div class="space-y-1">
      <div class="flex flex-wrap items-center justify-between gap-1">${riskBadge}</div>
      <div class="text-amber-300">⚠ 当前无法执行：${escHtmlV41(errText)}（零消耗，未改动原装备）。<span class="hidden" aria-hidden="true">${escHtmlV41(quote.errorCode ?? '')}</span></div>
    </div>`;
  }

  const varianceLine = quote.mayLowerCurrentStats && quote.varianceWarningZh
    ? `<div data-v44-variance-warn="1" class="px-2 py-1 rounded bg-orange-950/70 border border-orange-500/70 text-orange-200 font-semibold">${escHtmlV41(quote.varianceWarningZh)}</div>`
    : '';
  const crimsonLine = quote.requiresCrimsonConfirm && quote.worstCaseDisclosureZh
    ? `<div data-v44-crimson-worst="1" class="px-2 py-1 rounded bg-rose-950/75 border border-rose-500/80 text-rose-200 font-semibold">${escHtmlV41(quote.worstCaseDisclosureZh)}${crimsonGateBlocked ? '（请先勾选上方红色高危确认框解锁执行按钮）' : ''}</div>`
    : '';

  return `<div class="space-y-1.5">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <div class="flex flex-wrap items-center gap-1.5">
        ${riskBadge}
        <span class="text-emerald-300 font-semibold">[零消耗报价 · ${escHtmlV41(quote.costSummaryZh)}]</span>
      </div>
    </div>
    ${quote.rollBoundsZh ? `<div class="text-[#e6d5b8]">${escHtmlV41(quote.rollBoundsZh)}</div>` : ''}
    ${varianceLine}
    ${crimsonLine}
  </div>`;
}

export function tryApplyAltarQuoteWithTokenGuardV44(
  boxEl: HTMLElement | null,
  quote: StaticAltarQuoteV44,
  expectedLiveToken: string,
  htmlContent: string,
): boolean {
  if (!boxEl || !isAltarPreviewTokenFreshV44(quote.previewToken, expectedLiveToken)) {
    return false;
  }
  boxEl.setAttribute('data-preview-token', quote.previewToken);
  renderSafeHtmlIfChanged(boxEl, htmlContent);
  return true;
}
