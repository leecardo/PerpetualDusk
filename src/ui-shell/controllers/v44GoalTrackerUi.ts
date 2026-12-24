/**
 * PerpetualDusk V4.4 (`v4.4.0.16` · Wave 2 UI-16) · Cross-System 3-Goal Pinned Tracker UI
 * Lets players pin up to 3 non-mandatory goals (Grail hunt, Runeword crafting, Resistance prep)
 * with live progress, completion notifications, and direct jumps from the Battle HUD.
 */

import {
  ChronicleRuntime,
  evaluatePinnedGoalsProgressV44,
  FORMAL_CATALOG_V41,
  MAX_PINNED_GOALS_V44,
  type EvaluatedPinnedGoalV44,
  type PinnedGoalV44,
} from '../../core-sim';
import { showToast } from './hudAndViewsController';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

const STORAGE_PREFIX = 'pd_v44_pinned_goals:';
let _goalsCollapsed = false;
const _notifiedCompletedByScope = new Map<string, Set<string>>();

function resolveGoalScopeKeyV44(): string {
  const v41 = getActiveV41LiveSession();
  if (v41) {
    const s = v41.getSession();
    return `${s.domain}:${s.slotId}`;
  }
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  return `${sl?.realm || 'softcore'}:${sl?.slotId || 'default'}`;
}

export function getPinnedGoalsV44(): PinnedGoalV44[] {
  const key = `${STORAGE_PREFIX}${resolveGoalScopeKeyV44()}`;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_PINNED_GOALS_V44);
  } catch {
    return [];
  }
}

function savePinnedGoalsV44(goals: readonly PinnedGoalV44[]): void {
  const key = `${STORAGE_PREFIX}${resolveGoalScopeKeyV44()}`;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(goals.slice(0, MAX_PINNED_GOALS_V44)));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function isGoalPinnedV44(goalId: string): boolean {
  return getPinnedGoalsV44().some((g) => g.id === goalId);
}

export function pinGoalV44(goal: PinnedGoalV44): { ok: boolean; reasonZh: string } {
  const cur = getPinnedGoalsV44();
  if (cur.some((g) => g.id === goal.id)) {
    return { ok: true, reasonZh: '该目标已在追踪列表中。' };
  }
  if (cur.length >= MAX_PINNED_GOALS_V44) {
    return { ok: false, reasonZh: `最多同时追踪 ${MAX_PINNED_GOALS_V44} 个目标，请先移除一个已完成或暂缓的目标。` };
  }
  savePinnedGoalsV44([...cur, goal]);
  renderPinnedGoalsWidgetV44();
  return { ok: true, reasonZh: `已固定至征战目标追踪 (${cur.length + 1}/${MAX_PINNED_GOALS_V44})！` };
}

export function removePinnedGoalV44(goalId: string): void {
  const cur = getPinnedGoalsV44().filter((g) => g.id !== goalId);
  savePinnedGoalsV44(cur);
  renderPinnedGoalsWidgetV44();
}

export function togglePinGoalV44(goal: PinnedGoalV44): boolean {
  if (isGoalPinnedV44(goal.id)) {
    removePinnedGoalV44(goal.id);
    showToast('已取消固定该追踪目标。', 'info');
    return false;
  }
  const res = pinGoalV44(goal);
  showToast(res.reasonZh, res.ok ? 'gold' : 'warn');
  return res.ok;
}

export function togglePinnedGoalsCollapsedV44(): void {
  _goalsCollapsed = !_goalsCollapsed;
  renderPinnedGoalsWidgetV44();
}

export function resetPinnedGoalsUiCacheForTestV44(): void {
  _goalsCollapsed = false;
  _notifiedCompletedByScope.clear();
}

function renderOneGoalRowHtmlV44(ev: EvaluatedPinnedGoalV44): string {
  const g = ev.goal;
  const badgeCls = ev.completed
    ? 'bg-emerald-950/85 border-emerald-500/75 text-emerald-200 font-bold'
    : 'bg-stone-900 border-[#4A3B28] text-[#D6AC61]';
  const actAttr =
    g.kind === 'grail_item'
      ? `data-v44-goal-act="grail" data-v44-goal-target="${esc(g.catalogId)}" data-v44-goal-wp="${esc(ev.waypointId || '')}" data-v44-goal-diff="${esc(ev.waypointDifficulty || '')}"`
      : g.kind === 'runeword'
        ? `data-v44-goal-act="runeword" data-v44-goal-target="${esc(g.runewordId)}"`
        : `data-v44-goal-act="resist" data-v44-goal-target="${esc(g.element)}"`;
  return `
    <div data-v44-pinned-goal-id="${esc(g.id)}" data-v44-goal-done="${ev.completed ? '1' : '0'}" class="p-2 rounded bg-[#16120E] border ${ev.completed ? 'border-emerald-500/70' : 'border-[#332A20]'} text-xs space-y-1">
      <div class="flex items-center justify-between gap-1.5">
        <span class="font-bold ${ev.completed ? 'text-emerald-200' : 'text-[#F1DFBA]'} truncate">${ev.completed ? '✓ ' : '📌 '}${esc(ev.titleZh)}</span>
        <span class="px-1.5 py-0.5 rounded border text-[10px] mono-num shrink-0 ${badgeCls}">${esc(ev.progressTagZh)}</span>
      </div>
      <div class="text-[11px] text-[#B8A78C] leading-snug">${esc(ev.detailZh)}</div>
      <div class="flex items-center justify-between gap-1.5 pt-0.5">
        <button type="button" ${actAttr} class="px-2 py-0.5 ruin-btn-ember text-[11px] font-semibold pd-touch-chip">${esc(ev.actionLabelZh)} →</button>
        <button type="button" data-v44-unpin-goal="${esc(g.id)}" class="px-2 py-0.5 ruin-btn text-[11px] text-[#A89880] pd-touch-chip">移除</button>
      </div>
    </div>
  `;
}

export function renderPinnedGoalsWidgetV44(): void {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('v44PinnedGoalsWidget');
  if (!box) return;
  const v41 = getActiveV41LiveSession();
  const goals = getPinnedGoalsV44();
  if (!v41 || goals.length === 0) {
    box.classList.add('hidden');
    if (box.innerHTML !== '') box.innerHTML = '';
    box.removeAttribute('data-v44-goals-sig');
    return;
  }
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  const evaluated = evaluatePinnedGoalsProgressV44({
    goals,
    session: v41.getSession(),
    snap: v41.getCompiledLoadout(),
    hostSlot: sl,
    catalog: FORMAL_CATALOG_V41,
  });

  const scopeKey = resolveGoalScopeKeyV44();
  let notified = _notifiedCompletedByScope.get(scopeKey);
  if (!notified) {
    notified = new Set<string>();
    _notifiedCompletedByScope.set(scopeKey, notified);
  }
  for (const item of evaluated) {
    if (item.completed && !notified.has(item.goal.id)) {
      notified.add(item.goal.id);
      showToast(`🎉 追踪目标已达成：${item.titleZh}！`, 'gold');
    }
  }

  const sig = `${_goalsCollapsed ? 'c' : 'o'}:${evaluated.map((e) => `${e.goal.id}|${e.progressTagZh}|${e.completed ? 1 : 0}|${e.detailZh}`).join(';')}`;
  box.classList.remove('hidden');
  if (box.getAttribute('data-v44-goals-sig') === sig) return;
  box.setAttribute('data-v44-goals-sig', sig);

  box.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <button type="button" data-v44-toggle-goals-collapse="1" class="text-left flex items-center gap-1.5 text-xs font-bold text-[#F3DFB9]">
        <span>📌 当前追踪目标</span>
        <span class="px-1.5 py-0.2 rounded bg-black/60 border border-[#4A3B28] text-[10px] mono-num text-[#D6AC61]">${goals.length}/${MAX_PINNED_GOALS_V44}</span>
      </button>
      <button type="button" data-v44-toggle-goals-collapse="1" class="px-2 py-0.5 ruin-btn text-[11px] text-[#B8A78C]">
        ${_goalsCollapsed ? '展开 ▾' : '收起 ▴'}
      </button>
    </div>
    ${_goalsCollapsed ? '' : `<div class="space-y-1.5 pt-1">${evaluated.map(renderOneGoalRowHtmlV44).join('')}</div>`}
  `;
}
