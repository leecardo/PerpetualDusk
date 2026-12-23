/**
 * PerpetualDusk V4.4 (`v4.4.0.4` · V4.4-M04) · Battle Posture Efficiency Card,
 * Boss Immunity -> Satchel Sunder Diagnostic Bar, Normal vs Expert Defeat Loop UI,
 * and Auto-Tactics Off-Cooldown Decision-Point Telemetry Panel.
 */

import {
  ChronicleRuntime,
  dismissNormalDefeatPostMortemHostV44,
  Game,
  getLastDefeatPostMortemHostV44,
  getLiveBossImmunityDiagnosticHostV44,
  getLiveEfficiencyComparisonHostV44,
  getLiveTacticsTelemetrySnapshotHostV44,
  resetLiveTacticsTelemetryHostV44,
  TACTICS_NON_CAST_REASON_LABELS_ZH_V44,
  type BossImmunityDiagnosticV44,
  type DefeatPostMortemReportV44,
} from '../../core-sim';
import { getActiveMasteryKit } from '../../core-sim/formulas/statsAndPierce';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { switchMainTab } from './eventRouter';
import { renderAll, renderGambitAndAtlasView, showToast } from './hudAndViewsController';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import {
  focusV41MercenaryInventoryPane,
  openV41InventoryFilteredToV44,
} from './v41MainInventoryController';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

const ELEM_RESIST_SEARCH_KW_V44: Readonly<Record<string, string>> = {
  fire: '火',
  cold: '冰',
  light: '电',
  poison: '毒',
  phys: '护甲',
  magic: '生命',
};

function renderBossImmunityHtmlV44(diag: BossImmunityDiagnosticV44): string {
  const toneCls =
    diag.severity === 'immune'
      ? 'border-red-500/80 bg-[#241110] text-red-100'
      : 'border-amber-500/75 bg-[#22190e] text-amber-100';
  const sunderBadge =
    diag.sunderStatus === 'in_wallet_ready'
      ? `<span class="px-1.5 py-0.5 rounded bg-emerald-950/85 border border-emerald-400/75 text-emerald-200 text-[11px] font-bold">可立即佩戴【${esc(diag.sunderRelicLabelZh)}】</span>`
      : diag.sunderStatus === 'equipped_needs_pierce'
        ? `<span class="px-1.5 py-0.5 rounded bg-sky-950/85 border border-sky-400/75 text-sky-200 text-[11px]">已破免至95%基底 · 需补穿透/转化</span>`
        : `<span class="px-1.5 py-0.5 rounded bg-stone-900 border border-amber-700/60 text-amber-200 text-[11px]">破免契石 ${diag.equippedSunderCount}/2（Lv.60地狱解锁）</span>`;
  return `
    <div class="p-2.5 border ${toneCls} text-xs space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold">⚠ ${diag.severity === 'immune' ? '怪物元素免疫阻断' : '怪物高抗严重抑制'} · ${esc(diag.targetNameZh)}</span>
        ${sunderBadge}
      </div>
      <div class="leading-snug opacity-95">${esc(diag.reasonZh)}</div>
      <div class="text-[11px] text-[#DECBA8] leading-snug">${esc(diag.recommendationZh)}</div>
      <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button type="button" data-v44-immunity-act="relic_satchel" class="min-h-[32px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold">
          检查圣物匣破免契石 →
        </button>
        <button type="button" data-v44-immunity-act="sec_transmute" class="min-h-[32px] px-2.5 py-1 ruin-btn text-[11px] text-sky-200">
          副系跨元素转化 →
        </button>
        <button type="button" data-v44-immunity-act="merc_equip" class="min-h-[32px] px-2.5 py-1 ruin-btn text-[11px] text-teal-200">
          随从破甲配置 →
        </button>
      </div>
    </div>
  `;
}

function renderElementShareChipsHtmlV44(rep: DefeatPostMortemReportV44): string {
  return rep.elementRows
    .filter((r) => r.totalDamage > 0 || r.element === rep.dominantElement)
    .sort((a, b) => b.totalDamage - a.totalDamage)
    .map((r) => {
      const isDom = r.element === rep.dominantElement;
      const cls = isDom
        ? 'border-amber-400/80 bg-[#281b10] text-amber-100 font-bold'
        : 'border-[#3D3124] bg-[#14110E] text-[#C8BBA5]';
      const capTag =
        r.element === 'phys'
          ? `物免 ${r.effectiveResPct}%/${r.resCapPct}%`
          : `${r.elementZh}抗 ${r.effectiveResPct}%/${r.resCapPct}%${r.resDeficitPct > 0 ? `(差${r.resDeficitPct}%)` : ''}`;
      return `<span class="px-2 py-0.5 rounded border text-[11px] mono-num ${cls}">
        ${esc(r.elementZh)} ${r.sharePct.toFixed(1)}% (${r.totalDamage}) · ${esc(capTag)}
      </span>`;
    })
    .join('');
}

function renderNormalDefeatLoopCardHtmlV44(rep: DefeatPostMortemReportV44): string {
  const retryBtn = rep.originRetryTarget
    ? `<button id="btnV44NormalRetryOrigin" type="button" data-v44-defeat-act="retry_origin" class="min-h-[36px] px-3 py-1.5 ruin-btn-ember text-xs font-bold">
         ⚔ 返回原节点重战（${esc(rep.originRetryTarget.labelZh)}）
       </button>`
    : '';
  const affTxt = rep.fatalAffixLabelsZh.length > 0 ? ` · 致命词缀：${rep.fatalAffixLabelsZh.join(' / ')}` : '';
  const winAffTxt = rep.windowContributorAffixLabelsZh.length > 0 ? `（近 10s 其他参战词缀：${rep.windowContributorAffixLabelsZh.join(' / ')}）` : '';
  return `
    <div id="v44NormalDefeatLoopCard" data-v44-defeat-domain="normal" class="p-3 bg-[#1D1410] border border-amber-500/75 text-xs space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="gothic-title text-sm font-bold text-amber-200">⚜ 战败短板诊断与整备重战（致死前 10s 承伤复盘）</span>
        <button type="button" data-v44-defeat-act="dismiss_normal" class="px-2 py-0.5 ruin-btn text-[11px] text-[#B8A992]">收起 ✕</button>
      </div>
      <div class="text-[#E9D8B7]">致命来源：<strong>${esc(rep.fatalKillerNameZh)}</strong>${esc(affTxt)}${esc(winAffTxt)} · ${esc(rep.shortfallPostMortemZh)}</div>
      <div class="flex flex-wrap items-center gap-1.5">${renderElementShareChipsHtmlV44(rep)}</div>
      <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-[#3B2C20]">
        <button type="button" data-v44-defeat-act="filter_inv_res" data-v44-res-el="${esc(rep.dominantElement)}" class="min-h-[36px] px-2.5 py-1 ruin-btn text-xs font-semibold text-emerald-200">
          🛡 去行囊筛${esc(rep.dominantElementZh)}抗装备
        </button>
        <button type="button" data-v44-defeat-act="goto_altar_gem" class="min-h-[36px] px-2.5 py-1 ruin-btn text-xs font-semibold text-sky-200">
          💎 去祭坛镶嵌${esc(rep.recommendedGemLabelZh)}
        </button>
        ${retryBtn}
      </div>
    </div>
  `;
}

function renderExpertFallenRecapCardHtmlV44(rep: DefeatPostMortemReportV44): string {
  const affTxt = rep.fatalAffixLabelsZh.length > 0 ? rep.fatalAffixLabelsZh.join(' · ') : '高危直伤爆发';
  const winAffHtml = rep.windowContributorAffixLabelsZh.length > 0
    ? `<div class="text-[11px] text-[#E6B8B0]">近 10s 其他参战词缀：${esc(rep.windowContributorAffixLabelsZh.join(' · '))}</div>`
    : '';
  return `
    <div id="v44ExpertFallenRecapCard" data-v44-defeat-domain="expert" class="p-3.5 bg-[#221010] border-2 border-[#CF6860] text-[#F5D8D4] text-xs space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#5A2623] pb-1.5">
        <span class="gothic-title text-sm font-bold text-[#FFD5CE]">🕯 英灵陨落复盘卡（专家模式一命永久归隐 · 只读）</span>
        <span class="px-2 py-0.5 rounded bg-red-950 border border-red-500/75 text-[11px] font-bold mono-num">永久封档 · 无重战入口</span>
      </div>
      <div class="text-[#F0C9C2] mono-num">最终构筑快照：${esc(rep.finalBuildSnapshotZh)}</div>
      <div class="text-[#F5D8D4]">致命强敌：<strong>${esc(rep.fatalKillerNameZh)}</strong>（致命词缀：${esc(affTxt)}）</div>${winAffHtml}
      <div class="text-amber-200 font-semibold">${esc(rep.shortfallPostMortemZh)}</div>
      <div class="flex flex-wrap items-center gap-1.5">${renderElementShareChipsHtmlV44(rep)}</div>
      <div class="pt-1.5 border-t border-[#5A2623] flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] text-[#D8B4AE]">专家域同域公共仓库（Shared Stash）、符文宝石与圣杯进度已完整保留供新先驱继承。</span>
        <button id="btnV44ConfirmExpertArchiveToCampfire" type="button" data-v44-defeat-act="confirm_expert_archive" class="min-h-[38px] px-3.5 py-1.5 ruin-btn-ember text-xs font-bold">
          确认复盘并归档回篝火名册 →
        </button>
      </div>
    </div>
  `;
}

export function renderBattleTelemetryAndDefeatUiV44(): void {
  if (typeof document === 'undefined') return;
  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  const curr = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getCurrentDagNode?.() : null;
  const v41 = getActiveV41LiveSession();

  const postureSumEl = document.getElementById('v44PostureZoneSummary');
  if (postureSumEl && sl) {
    const isWp = Boolean(sl.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint);
    const diffZh = sl.difficulty === 'hell' ? `地狱 WT${sl.hellTormentTier || 0}` : sl.difficulty === 'nightmare' ? '噩梦' : '普通';
    const locZh = isWp ? `古路点 · ${curr?.name || sl.activeWaypointId || '直传猎场'}` : `深渊 D${curr?.depth ?? 0}/15 · ${curr?.name || '罗格营地'}`;
    const nextTxt = `${locZh} ｜ ${diffZh} · ${Game.playersCount || 1}PP`;
    if (postureSumEl.textContent !== nextTxt) postureSumEl.textContent = nextTxt;
  }

  const effBox = document.getElementById('v44LiveEfficiencyCompareBox');
  if (effBox && typeof ChronicleRuntime !== 'undefined') {
    const eff = getLiveEfficiencyComparisonHostV44(ChronicleRuntime);
    const deltaTone =
      eff.hasValidComparison && (eff.efficiencyDeltaPct ?? 0) > 0
        ? 'text-emerald-300 font-bold'
        : eff.hasValidComparison && (eff.efficiencyDeltaPct ?? 0) < 0
          ? 'text-rose-300 font-bold'
          : 'text-[#E9D8B7] font-semibold';
    const sig = `${eff.current.epochKey}:${eff.current.clearCount}:${eff.current.defeatCount}:${eff.previous?.epochKey ?? ''}:${eff.previous?.clearCount ?? 0}`;
    if (effBox.getAttribute('data-v44-eff-sig') !== sig) {
      effBox.setAttribute('data-v44-eff-sig', sig);
      effBox.innerHTML = `
        <div class="text-xs mono-num ${deltaTone}">${esc(eff.headlineZh)}</div>
        <div class="text-[11px] mono-num text-[#A4937D]">${esc(eff.detailZh)}</div>
      `;
    }
  }

  const immBar = document.getElementById('v44BossImmunityDiagnosticBar');
  if (immBar && typeof ChronicleRuntime !== 'undefined') {
    const diag = getLiveBossImmunityDiagnosticHostV44(ChronicleRuntime);
    if (!diag) {
      immBar.classList.add('hidden');
      if (immBar.innerHTML !== '') immBar.innerHTML = '';
      immBar.removeAttribute('data-v44-imm-sig');
    } else {
      immBar.classList.remove('hidden');
      const sig = `${diag.targetNameZh}:${diag.suppressedElement}:${diag.severity}:${diag.effectiveResistPct}:${diag.sunderStatus}:${diag.equippedSunderCount}`;
      if (immBar.getAttribute('data-v44-imm-sig') !== sig) {
        immBar.setAttribute('data-v44-imm-sig', sig);
        immBar.innerHTML = renderBossImmunityHtmlV44(diag);
      }
    }
  }

  const defeatBox = document.getElementById('v44DefeatPostMortemContainer');
  if (defeatBox && typeof ChronicleRuntime !== 'undefined') {
    const rep = getLastDefeatPostMortemHostV44(ChronicleRuntime);
    const isExpertFallen = Boolean(sl?.isFallenHardcore || v41?.getSession().expertPermadeathFrozen);
    if (rep && rep.domain === 'expert' && isExpertFallen) {
      defeatBox.classList.remove('hidden');
      const sig = `exp:${rep.deathFrame}:${rep.totalWindowDamage}:${rep.fatalKillerNameZh}`;
      if (defeatBox.getAttribute('data-v44-defeat-sig') !== sig) {
        defeatBox.setAttribute('data-v44-defeat-sig', sig);
        defeatBox.innerHTML = renderExpertFallenRecapCardHtmlV44(rep);
      }
    } else if (rep && rep.domain === 'normal' && !isExpertFallen) {
      defeatBox.classList.remove('hidden');
      const sig = `norm:${rep.deathFrame}:${rep.totalWindowDamage}:${rep.originRetryTarget?.labelZh ?? ''}`;
      if (defeatBox.getAttribute('data-v44-defeat-sig') !== sig) {
        defeatBox.setAttribute('data-v44-defeat-sig', sig);
        defeatBox.innerHTML = renderNormalDefeatLoopCardHtmlV44(rep);
      }
    } else {
      defeatBox.classList.add('hidden');
      if (defeatBox.innerHTML !== '') defeatBox.innerHTML = '';
      defeatBox.removeAttribute('data-v44-defeat-sig');
    }
  }
}

export function renderTacticsDecisionTelemetryPanelV44(): void {
  if (typeof document === 'undefined' || typeof ChronicleRuntime === 'undefined') return;
  const panel = document.getElementById('v44TacticsDecisionTelemetryPanel');
  if (!panel) return;
  const kit = getActiveMasteryKit();
  const snap = getLiveTacticsTelemetrySnapshotHostV44(ChronicleRuntime, {
    T: kit?.skills?.curse_lr?.name,
    U: kit?.skills?.static_field?.name,
    Q: kit?.skills?.chain_light?.name,
    P: kit?.skills?.light_bolt?.name,
  });
  if (!snap) {
    panel.innerHTML = '';
    return;
  }
  panel.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-1.5">
      <div>
        <span class="font-bold text-[#E9D8B7]">自动战术「就绪决策点」未释放统计</span>
        <span class="ml-2 text-[11px] mono-num text-[#A4937D]">仅统计空闲且冷却已就绪决策点（累计 ${snap.totalDecisionPoints} 次 · 构筑 #${esc(snap.buildFingerprint.slice(0, 6))}）</span>
      </div>
      <button id="btnV44ResetTacticsTelemetry" type="button" data-v44-reset-tactics-stat="1" class="min-h-[32px] px-2.5 py-0.5 ruin-btn text-[11px] text-[#D6AC61]">
        重置统计
      </button>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-left text-[11px] mono-num border-collapse">
        <thead>
          <tr class="border-b border-[#332C23] text-[#B8A992]">
            <th class="py-1 pr-2">技能槽位</th>
            <th class="py-1 px-1.5">就绪点</th>
            <th class="py-1 px-1.5 text-emerald-300">已施放</th>
            <th class="py-1 px-1.5 text-rose-300">${esc(TACTICS_NON_CAST_REASON_LABELS_ZH_V44.mana_or_life_shortage)}</th>
            <th class="py-1 px-1.5 text-amber-200">${esc(TACTICS_NON_CAST_REASON_LABELS_ZH_V44.secondary_resource_unmet)}</th>
            <th class="py-1 px-1.5 text-stone-300">${esc(TACTICS_NON_CAST_REASON_LABELS_ZH_V44.no_valid_target_or_cap_full)}</th>
            <th class="py-1 pl-1.5 text-sky-200">${esc(TACTICS_NON_CAST_REASON_LABELS_ZH_V44.preempted_by_higher_priority)}</th>
          </tr>
        </thead>
        <tbody>
          ${snap.slots
            .map(
              (r) => `<tr data-v44-tactics-slot="${esc(r.slot)}" class="border-b border-[#241E17] last:border-b-0 ${r.unlocked ? 'text-[#E9D8B7]' : 'text-[#6F6354]'}">
                <td class="py-1 pr-2 font-semibold">${esc(r.hotkeyZh)} ${esc(r.skillNameZh)}${r.unlocked ? '' : ' (未解锁)'}</td>
                <td class="py-1 px-1.5">${r.readyDecisionPoints}</td>
                <td class="py-1 px-1.5 text-emerald-300">${r.committedCasts}</td>
                <td class="py-1 px-1.5 ${r.nonCastByReason.mana_or_life_shortage > 0 ? 'text-rose-300 font-bold' : ''}">${r.nonCastByReason.mana_or_life_shortage}</td>
                <td class="py-1 px-1.5 ${r.nonCastByReason.secondary_resource_unmet > 0 ? 'text-amber-200 font-bold' : ''}">${r.nonCastByReason.secondary_resource_unmet}</td>
                <td class="py-1 px-1.5">${r.nonCastByReason.no_valid_target_or_cap_full}</td>
                <td class="py-1 pl-1.5">${r.nonCastByReason.preempted_by_higher_priority}</td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function setBattleAdjustExpeditionDrawerOpenV44(open: boolean): void {
  const drawer = document.getElementById('battleAdjustExpeditionDrawer');
  const btn = document.getElementById('btnToggleAdjustExpeditionDrawer');
  if (!drawer) return;
  drawer.classList.toggle('hidden', !open);
  if (btn) {
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = open ? '收起调整远征 ▴' : '调整远征 ▾';
  }
}

export function bindV44BattleTelemetryAndDefeatEvents(): void {
  if (typeof document === 'undefined') return;
  const appRoot = document.getElementById('app') ?? document.body;
  if (!appRoot || (appRoot as any)._v44BattleTelemetryBound) return;
  (appRoot as any)._v44BattleTelemetryBound = true;

  appRoot.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('#btnToggleAdjustExpeditionDrawer')) {
      const drawer = document.getElementById('battleAdjustExpeditionDrawer');
      const isHidden = drawer?.classList.contains('hidden') ?? true;
      setBattleAdjustExpeditionDrawerOpenV44(isHidden);
      return;
    }

    if (target.closest('#btnTrackModeWaypoint') || target.closest('#btnTrackModeExpedition')) {
      setBattleAdjustExpeditionDrawerOpenV44(true);
    }

    const resetTac = target.closest('[data-v44-reset-tactics-stat]');
    if (resetTac) {
      resetLiveTacticsTelemetryHostV44(ChronicleRuntime);
      renderGambitAndAtlasView();
      showToast('已重置当前构筑的就绪决策点统计。', 'info');
      return;
    }

    const immBtn = target.closest('[data-v44-immunity-act]') as HTMLElement | null;
    if (immBtn) {
      const act = immBtn.getAttribute('data-v44-immunity-act');
      if (act === 'relic_satchel') {
        openV41InventoryFilteredToV44({ rightPane: 'charms' });
      } else if (act === 'sec_transmute') {
        switchMainTab('character');
        document.querySelector<HTMLElement>('[data-char-subtab="skills"]')?.click();
        document.querySelector<HTMLElement>('[data-char-tree-toggle="secondary"]')?.click();
      } else if (act === 'merc_equip') {
        focusV41MercenaryInventoryPane();
      }
      return;
    }

    const defBtn = target.closest('[data-v44-defeat-act]') as HTMLElement | null;
    if (!defBtn) return;
    const act = defBtn.getAttribute('data-v44-defeat-act');
    if (act === 'dismiss_normal') {
      dismissNormalDefeatPostMortemHostV44(ChronicleRuntime);
      renderBattleTelemetryAndDefeatUiV44();
    } else if (act === 'filter_inv_res') {
      const el = defBtn.getAttribute('data-v44-res-el') || 'fire';
      openV41InventoryFilteredToV44({ rightPane: 'bag', searchKw: ELEM_RESIST_SEARCH_KW_V44[el] ?? '抗', decisionFilter: 'all' });
    } else if (act === 'goto_altar_gem') {
      Game.workshopTab = 'cube_socket';
      switchMainTab('workshop');
      document.getElementById('wsNavBtn_cube_socket')?.click();
    } else if (act === 'retry_origin') {
      const rep = getLastDefeatPostMortemHostV44(ChronicleRuntime);
      if (!rep || rep.domain !== 'normal' || !rep.allowRetrySameNode || !rep.originRetryTarget) return;
      const origin = rep.originRetryTarget;
      dismissNormalDefeatPostMortemHostV44(ChronicleRuntime);
      Game.paused = false;
      if (origin.trackMode === 'waypoint' && origin.waypointId) {
        ChronicleRuntime.selectDirectWaypoint(origin.waypointId);
      } else {
        ChronicleRuntime.setBattleTrackMode?.('expedition');
        ChronicleRuntime.advanceToDagNode(origin.nodeId, true);
      }
      renderAll();
      showToast(`已重返【${origin.labelZh}】继续征战！`, 'gold');
    } else if (act === 'confirm_expert_archive') {
      SanctuaryBuildAndCodex.openCampfireModal?.();
    }
  });
}
