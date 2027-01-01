import { renderDefeatDotDiagnosticsHtmlV46 } from './v46ThreatAndAltarUi';
/**
 * PerpetualDusk V4.4 (`v4.4.0.4` · V4.4-M04) · Battle Posture Efficiency Card,
 * Boss Immunity -> Satchel Sunder Diagnostic Bar, Normal vs Expert Defeat Loop UI,
 * and Auto-Tactics Off-Cooldown Decision-Point Telemetry Panel.
 */

import {
  ChronicleRuntime,
  dismissNormalDefeatPostMortemHostV44,
  ELEM_ZH_V44,
  Game,
  evaluate2BLTacticalStateV47,
  evaluatePrimaryDefeatRemediationV47,
  FORMAL_CATALOG_V41,
  evaluate4BTacticalStateV47,
  evaluateSkillPoolsV4,
  formatFramesToPlayerSecondsV47,
  resolveActiveWorldPostureV47,
  V47_TRIAL_CANDIDATES,
  getLastDefeatPostMortemHostV44,
  getLiveBossImmunityDiagnosticHostV44,
  getLiveEfficiencyComparisonHostV44,
  getLiveTacticsTelemetrySnapshotHostV44,
  resetLiveTacticsTelemetryHostV44,
  TACTICS_NON_CAST_REASON_LABELS_ZH_V44,
  getSecondaryResourceShortageLabelZhV48,
  V4_STATIC_REGISTRY_BUNDLE,
  type BossImmunityDiagnosticV44,
  type DefeatPostMortemReportV44,
  type ElementV4,
} from '../../core-sim';
import { getActiveMasteryKit } from '../../core-sim/formulas/statsAndPierce';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { switchMainTab } from './eventRouter';
import { renderAll, renderGambitAndAtlasView, renderGrailView, showToast } from './hudAndViewsController';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';
import {
  clearV41InventoryDefeatPrepModeV47,
  focusV41MercenaryInventoryPane,
  openV41InventoryDefeatPrepV44,
  openV41RelicSatchelForImmunityV44,
} from './v41MainInventoryController';
import {
  openAltarDefeatGemPrepV44,
  openAltarW11DefensePrepV46,
  openAltarRunewordRecipeModeV44,
} from './v41MainWorkshopController';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import {
  removePinnedGoalV44,
  renderPinnedGoalsWidgetV44,
  togglePinnedGoalsCollapsedV44,
} from './v44GoalTrackerUi';

let _collapsedDefeatKeyV44 = '';

function makeDefeatCollapseKeyV44(rep: DefeatPostMortemReportV44): string {
  return `${rep.deathFrame}:${rep.totalWindowDamage}:${rep.fatalKillerNameZh}`;
}

export function renderCrossPageDefeatRetryBarV44(): void {
  if (typeof document === 'undefined' || typeof ChronicleRuntime === 'undefined') return;
  const bar = document.getElementById('v44CrossPageDefeatRetryBar');
  if (!bar) return;
  const sl = ChronicleRuntime.getActiveSlot?.();
  const v41 = getActiveV41LiveSession();
  const isExpertFallen = Boolean(sl?.isFallenHardcore || v41?.getSession().expertPermadeathFrozen);
  const rep = getLastDefeatPostMortemHostV44(ChronicleRuntime);
  const showBar = Boolean(
    rep &&
    rep.domain === 'normal' &&
    rep.allowRetrySameNode &&
    rep.originRetryTarget &&
    !isExpertFallen &&
    Game.activeTab !== 'battle',
  );
  if (!showBar || !rep?.originRetryTarget) {
    bar.classList.add('hidden');
    if (bar.innerHTML !== '') bar.innerHTML = '';
    bar.removeAttribute('data-v44-retry-sig');
    return;
  }
  bar.classList.remove('hidden');
  const sig = `${rep.deathFrame}:${rep.originRetryTarget.labelZh}:${rep.dominantElement}`;
  if (bar.getAttribute('data-v44-retry-sig') === sig) return;
  bar.setAttribute('data-v44-retry-sig', sig);
  bar.innerHTML = `
    <div class="flex flex-wrap items-center gap-2 text-[#F0DFC2]">
      <span class="font-bold text-amber-200">⚔ 战败整备中</span>
      <span>上次致死：${esc(rep.fatalKillerNameZh)}（${esc(rep.dominantElementZh)}占比 ${rep.dominantSharePct.toFixed(0)}%）</span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      <button type="button" data-v44-defeat-act="goto_battle_review" class="px-2.5 py-1 ruin-btn text-xs pd-touch-chip">返回复盘卡</button>
      <button type="button" data-v44-defeat-act="retry_origin" class="px-3 py-1 ruin-btn-ember text-xs font-bold pd-touch-chip">
        ⚔ 返回原节点重战（${esc(rep.originRetryTarget.labelZh)}）
      </button>
    </div>
  `;
}

function renderBossImmunityHtmlV44(diag: BossImmunityDiagnosticV44): string {
  const toneCls =
    diag.severity === 'immune'
      ? 'border-red-500/80 bg-[#241110] text-red-100'
      : 'border-amber-500/75 bg-[#22190e] text-amber-100';
  const sunderBadge =
    diag.sunderStatus === 'in_wallet_ready'
      ? `<span class="px-1.5 py-0.5 rounded bg-emerald-950/85 border border-emerald-400/75 text-emerald-200 text-[11px] font-bold">可立即佩戴【${esc(diag.sunderRelicLabelZh)}】</span>`
      : diag.sunderStatus === 'equipped_needs_pierce'
        ? `<span class="px-1.5 py-0.5 rounded bg-sky-950/85 border border-sky-400/75 text-sky-200 text-[11px]">已解除免疫，基础抗性仍为 95% · 需补穿透/转化</span>`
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
        <button type="button" data-v44-immunity-act="relic_satchel" data-v44-imm-el="${esc(diag.suppressedElement)}" data-v44-imm-target="${esc(diag.targetNameZh)}" class="min-h-[36px] px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold pd-touch-chip">
          检查${esc(diag.suppressedElementZh)}破免契石 →
        </button>
        <button type="button" data-v44-immunity-act="sec_transmute" data-v44-imm-el="${esc(diag.suppressedElement)}" data-v44-imm-target="${esc(diag.targetNameZh)}" class="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-sky-200 pd-touch-chip">
          副系跨元素转化 →
        </button>
        <button type="button" data-v44-immunity-act="merc_equip" data-v44-imm-el="${esc(diag.suppressedElement)}" data-v44-imm-target="${esc(diag.targetNameZh)}" class="min-h-[36px] px-2.5 py-1 ruin-btn text-[11px] text-teal-200 pd-touch-chip">
          随从破甲配置 →
        </button>
      </div>
    </div>
  `;
}

function renderNormalDefeatCollapsedBarHtmlV44(rep: DefeatPostMortemReportV44): string {
  const retryBtn = rep.originRetryTarget
    ? `<button id="btnV44NormalRetryOrigin" type="button" data-v44-defeat-act="retry_origin" class="min-h-[36px] px-3 py-1 ruin-btn-ember text-xs font-bold pd-touch-chip">
         ⚔ 返回原节点重战（${esc(rep.originRetryTarget.labelZh)}）
       </button>`
    : '';
  return `
    <div id="v44NormalDefeatCollapsedBar" data-v44-defeat-collapsed="1" class="px-3 py-2 bg-[#1B130F] border border-amber-600/70 text-xs flex flex-wrap items-center justify-between gap-2">
      <div class="text-[#E9D8B7]">
        <span class="font-bold text-amber-200">⚜ 最近一次战败：</span>
        致命来源 <strong>${esc(rep.fatalKillerNameZh)}</strong>（${esc(rep.dominantElementZh)} ${rep.dominantSharePct.toFixed(0)}%${rep.dotDiagnosticsV46.dotSharePct > 0 ? ` · 持续异常 ${rep.dotDiagnosticsV46.dotSharePct.toFixed(0)}%` : ''}）
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button id="btnV44ExpandNormalDefeat" type="button" data-v44-defeat-act="expand_normal" class="min-h-[36px] px-2.5 py-1 ruin-btn text-xs text-amber-200 pd-touch-chip">展开复盘 ▾</button>
        ${retryBtn}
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
          ? `物理减伤 ${r.effectiveResPct}%/${r.resCapPct}%`
          : `${r.elementZh}抗 ${r.effectiveResPct}%/${r.resCapPct}%${r.resDeficitPct > 0 ? `(差${r.resDeficitPct}%)` : ''}`;
      return `<span class="px-2 py-0.5 rounded border text-[11px] mono-num ${cls}">
        ${esc(r.elementZh)} ${r.sharePct.toFixed(1)}% (${r.totalDamage}) · ${esc(capTag)}
      </span>`;
    })
    .join('');
}

function renderNormalDefeatLoopCardHtmlV44(rep: DefeatPostMortemReportV44): string {
  const v41 = getActiveV41LiveSession();
  const primary = v41
    ? evaluatePrimaryDefeatRemediationV47({
        session: v41.getSession(),
        beforeSnap: v41.getCompiledLoadout(),
        dominantElement: rep.dominantElement,
        dotDiagnosticsV46: rep.dotDiagnosticsV46,
        catalog: FORMAL_CATALOG_V41,
      })
    : null;
  const primaryHtml = primary
    ? (primary.kind !== 'none'
        ? `<div data-v47-defeat-primary-kind="${primary.kind}" class="p-2.5 rounded bg-[#141913] border border-emerald-500/75 flex flex-wrap items-center justify-between gap-2">
            <div class="space-y-0.5 flex-1 min-w-[180px]">
              <div class="font-bold text-emerald-200">✦ ${esc(primary.actionLabelZh)}</div>
              <div class="text-[11px] text-[#d9ccb4]">依据：${esc(primary.reasonZh)}</div>
            </div>
            <button
              id="btnV47DefeatPrimaryAction"
              type="button"
              data-v44-defeat-act="primary_remediation"
              data-v47-rem-kind="${primary.kind}"
              data-v47-rem-uid="${esc(primary.targetItemUid ?? '')}"
              data-v47-rem-affix="${esc(primary.targetAffixId ?? '')}"
              data-v44-res-el="${esc(rep.dominantElement)}"
              class="min-h-[38px] px-3 py-1.5 ruin-btn-ember text-xs font-bold pd-touch-target"
            >${esc(primary.actionLabelZh)} →</button>
          </div>`
        : `<div data-v47-defeat-primary-kind="none" data-v47-defeat-no-exec="1" class="p-2.5 rounded bg-[#19130f] border border-amber-600/65 space-y-1">
            <div class="font-bold text-amber-200">ℹ ${esc(primary.actionLabelZh)} · ${esc(primary.reasonZh)}</div>
            <div class="text-[11px] text-[#cbb894]">${esc(primary.fallbackSourcesZh)}</div>
          </div>`)
    : '';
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
      ${renderDefeatDotDiagnosticsHtmlV46(rep)}
      ${primaryHtml}
      <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-[#3B2C20]">
        <button type="button" data-v44-defeat-act="filter_inv_res" data-v44-res-el="${esc(rep.dominantElement)}" class="min-h-[38px] px-2.5 py-1 ruin-btn text-xs font-semibold text-emerald-200 pd-touch-target">
          🛡 其他方式：筛${esc(rep.dominantElementZh)}抗装备
        </button>
        <button type="button" data-v44-defeat-act="goto_altar_gem" data-v44-res-el="${esc(rep.dominantElement)}" class="min-h-[38px] px-2.5 py-1 ruin-btn text-xs font-semibold text-sky-200 pd-touch-target">
          💎 其他方式：镶嵌${esc(rep.recommendedGemLabelZh)}
        </button>
        <button type="button" data-v44-defeat-act="goto_altar_w11_def" class="min-h-[38px] px-2.5 py-1 ruin-btn text-xs font-semibold text-amber-200 pd-touch-target">
          🔮 其他方式：直铸辟邪防御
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
      <div class="text-[#F0C9C2] mono-num">最终构筑记录：${esc(rep.finalBuildSnapshotZh)}</div>
      <div class="text-[#F5D8D4]">致命强敌：<strong>${esc(rep.fatalKillerNameZh)}</strong>（致命词缀：${esc(affTxt)}）</div>${winAffHtml}
      <div class="text-amber-200 font-semibold">${esc(rep.shortfallPostMortemZh)}</div>
      <div class="flex flex-wrap items-center gap-1.5">${renderElementShareChipsHtmlV44(rep)}</div>
      ${renderDefeatDotDiagnosticsHtmlV46(rep)}
      <div class="pt-1.5 border-t border-[#5A2623] flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] text-[#D8B4AE]">专家域公共仓库与圣杯进度仍可共享；个人钱包中的金币、材料、符文与宝石不由新先驱继承。</span>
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
      const key = makeDefeatCollapseKeyV44(rep);
      const collapsed = _collapsedDefeatKeyV44 === key;
      const revSig = v41 ? `${v41.getSession().rev}` : '0';
      const sig = `norm:${key}:${collapsed ? 'c' : 'o'}:${rep.originRetryTarget?.labelZh ?? ''}:${revSig}`;
      if (defeatBox.getAttribute('data-v44-defeat-sig') !== sig) {
        defeatBox.setAttribute('data-v44-defeat-sig', sig);
        defeatBox.innerHTML = collapsed
          ? renderNormalDefeatCollapsedBarHtmlV44(rep)
          : renderNormalDefeatLoopCardHtmlV44(rep);
      }
    } else {
      defeatBox.classList.add('hidden');
      if (defeatBox.innerHTML !== '') defeatBox.innerHTML = '';
      defeatBox.removeAttribute('data-v44-defeat-sig');
    }
  }

  renderCrossPageDefeatRetryBarV44();
  renderPinnedGoalsWidgetV44();
}

export function renderTacticsDecisionTelemetryPanelV44(): void {
  if (typeof document === 'undefined' || typeof ChronicleRuntime === 'undefined') return;
  const panel = document.getElementById('v44TacticsDecisionTelemetryPanel');
  if (!panel) return;
  const kit = getActiveMasteryKit();
  const snap = getLiveTacticsTelemetrySnapshotHostV44(ChronicleRuntime, {
    T: kit?.skills?.curse_lr?.name,
    P: kit?.skills?.static_field?.name,
    Q: kit?.skills?.chain_light?.name,
    U: kit?.skills?.light_bolt?.name,
  });
  if (!snap) {
    panel.innerHTML = '';
    return;
  }
  const liveWorld = ChronicleRuntime.v4Session?.getLiveWorld?.();
  let v47ReasonBanner = '';
  if (liveWorld) {
    const pls = evaluateSkillPoolsV4(liveWorld.build, liveWorld.hero.softSkills);
    const slPosture = String(ChronicleRuntime.getActiveSlot?.()?.gambitPreset || (Game as any)?.gambitPreset || '');
    const posture = (slPosture === 'speed' || slPosture === 'balanced' || slPosture === 'survival')
      ? slPosture
      : resolveActiveWorldPostureV47(liveWorld);
    if (liveWorld.build.primaryMasteryId === '2B' && pls.activeBranch === 'L') {
      const st = evaluate2BLTacticalStateV47(liveWorld, pls, posture);
      const remaining = formatFramesToPlayerSecondsV47(V47_TRIAL_CANDIDATES.plague2BL.minPredictedRemainingFrames);
      const rZh = `${st.reasonZh} · 预测命中时剩余 ≥${remaining} 的本职瘟毒 ${st.predictedReadyCount}/${st.requiredReadyCount} 层，达标后非消耗催化`;
      v47ReasonBanner = `<div data-v47-live-tactics-reason="2B-L" class="p-2 rounded bg-[#131912] border border-emerald-700/60 text-xs text-emerald-200">当前战术状态：<strong>${esc(rZh)}</strong></div>`;
    } else if (liveWorld.build.primaryMasteryId === '4B') {
      const st = evaluate4BTacticalStateV47(liveWorld, pls, posture);
      const remaining = formatFramesToPlayerSecondsV47(V47_TRIAL_CANDIDATES.boilingBlood4B.minPredictedBleedRemainingFrames);
      const rZh = `${st.reasonZh} · 预测命中时剩余 ≥${remaining} 的流血 ${st.predictedSelectionBleedCount}/${st.requiredSelectionCount} 层，付血后生命须高于 ${Math.round(st.safeFloor * 100)}% 安全线`;
      v47ReasonBanner = `<div data-v47-live-tactics-reason="4B" class="p-2 rounded bg-[#1c1111] border border-rose-700/60 text-xs text-rose-200">当前战术状态：<strong>${esc(rZh)}</strong></div>`;
    }
  }
  const secLabelZh = getSecondaryResourceShortageLabelZhV48(liveWorld?.build?.primaryMasteryId);
  panel.innerHTML = `
    ${v47ReasonBanner}
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#332C23] pb-1.5">
      <div>
        <span class="font-bold text-[#E9D8B7]">自动战术：技能就绪后为什么没放？</span>
        <span class="ml-2 text-[11px] mono-num text-[#A4937D]">只统计角色空闲且技能冷却结束时的选择（技能选择时机：${snap.totalDecisionPoints} 次）</span>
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
            <th class="py-1 px-1.5">就绪次数</th>
            <th class="py-1 px-1.5 text-emerald-300">已施放</th>
            <th class="py-1 px-1.5 text-rose-300">${esc(TACTICS_NON_CAST_REASON_LABELS_ZH_V44.mana_or_life_shortage)}</th>
            <th class="py-1 px-1.5 text-amber-200">${esc(secLabelZh)}</th>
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

function openSecondaryTransmuteForImmunityV44(el: ElementV4, targetNameZh: string): void {
  const v41 = getActiveV41LiveSession();
  switchMainTab('character');
  document.querySelector<HTMLElement>('[data-char-subtab="skills"]')?.click();
  document.querySelector<HTMLElement>('[data-char-tree-toggle="secondary"]')?.click();

  const banner = document.getElementById('v44CharImmunityGuidanceBanner');
  if (!banner) return;
  const elZh = ELEM_ZH_V44[el];
  const build = v41?.getSession().build;
  const secKind = build?.secondary.kind ?? 'none';
  const secId = build?.secondary.secondaryMasteryId ?? null;
  let matchingChannels: { label: string; toZh: string }[] = [];
  const collectMatching = (channels: readonly { kind: string; label: string; fromElements?: readonly ElementV4[]; toElements?: readonly ElementV4[] }[] | undefined) =>
    (channels ?? [])
      .filter((ch) => ch.kind === 'stage3_conversion' && (ch.fromElements ?? []).includes(el) && (ch.toElements ?? []).some((to) => to !== el))
      .map((ch) => ({
        label: ch.label,
        toZh: (ch.toElements ?? []).filter((to) => to !== el).map((to) => ELEM_ZH_V44[to] ?? String(to)).join('/'),
      }));
  if (build && secKind === 'dual_class' && secId) {
    const secDef = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((s) => s.masteryId === secId);
    matchingChannels = collectMatching(secDef?.transmutationChannels);
  } else if (build && secKind === 'class_expertise') {
    const expDef = V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === build.primaryClassId);
    matchingChannels = collectMatching(expDef?.transmutationChannels);
  }

  banner.classList.remove('hidden');
  if (matchingChannels.length > 0) {
    const chList = matchingChannels.map((c) => `【${c.label}】(→${c.toZh})`).join('、');
    banner.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold text-sky-200">⚡ 免疫应对 · 副系跨元素转化（${esc(targetNameZh || '当前强敌')} · ${esc(elZh)}免疫）</span>
        <button type="button" data-v44-close-char-imm="1" class="px-2 py-0.5 ruin-btn text-[11px]">关闭提示</button>
      </div>
      <div class="text-[#E6D5B8]">当前副专精可用跨元素转伤通道：<strong>${esc(chList)}</strong>。请在下方「转化」能力卡投入点数并切换对应通道即可绕过${esc(elZh)}免疫。</div>
    `;
  } else {
    const modeNote = secKind === 'class_expertise'
      ? '当前选择的【本职精研】不含针对此元素的跨元素转伤通道'
      : secKind === 'none'
        ? '尚未选择副专精路线'
        : '当前跨职副专精不含将此元素转出的跨元素转伤通道';
    banner.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold text-amber-200">⚠ 免疫应对提示：${esc(modeNote)}（${esc(elZh)}免疫）</span>
        <button type="button" data-v44-close-char-imm="1" class="px-2 py-0.5 ruin-btn text-[11px]">关闭提示</button>
      </div>
      <div class="text-[#E6D5B8]">建议改用圣物匣「${esc(elZh)}破免契石」、随从异元素武器协助，或前往城镇洗点切换带跨元素转伤的异职副专精。</div>
      <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button type="button" data-v44-immunity-act="relic_satchel" data-v44-imm-el="${esc(el)}" data-v44-imm-target="${esc(targetNameZh)}" class="px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold pd-touch-chip">检查圣物匣破免契石 →</button>
        <button type="button" data-v44-immunity-act="merc_equip" data-v44-imm-el="${esc(el)}" data-v44-imm-target="${esc(targetNameZh)}" class="px-2.5 py-1 ruin-btn text-[11px] text-teal-200 pd-touch-chip">配置随从破甲 →</button>
      </div>
    `;
  }
  try {
    banner.scrollIntoView?.({ block: 'nearest' });
  } catch {
    // ignore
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

    if (target.closest('[data-v44-toggle-goals-collapse]')) {
      togglePinnedGoalsCollapsedV44();
      return;
    }

    const unpinGoal = target.closest('[data-v44-unpin-goal]') as HTMLElement | null;
    if (unpinGoal) {
      const id = unpinGoal.getAttribute('data-v44-unpin-goal') || '';
      if (id) removePinnedGoalV44(id);
      return;
    }

    const goalActBtn = target.closest('[data-v44-goal-act]') as HTMLElement | null;
    if (goalActBtn) {
      const kind = goalActBtn.getAttribute('data-v44-goal-act');
      const targetId = goalActBtn.getAttribute('data-v44-goal-target') || '';
      if (kind === 'grail') {
        (Game as any)._grailPinnedTipKey = targetId;
        switchMainTab('grail');
        renderGrailView(true);
      } else if (kind === 'runeword') {
        openAltarRunewordRecipeModeV44(targetId);
      } else if (kind === 'resist') {
        openV41InventoryDefeatPrepV44((targetId || 'fire') as ElementV4);
      }
      return;
    }

    if (target.closest('[data-v44-close-char-imm]')) {
      const banner = document.getElementById('v44CharImmunityGuidanceBanner');
      if (banner) {
        banner.classList.add('hidden');
        banner.innerHTML = '';
      }
      return;
    }

    const resetTac = target.closest('[data-v44-reset-tactics-stat]');
    if (resetTac) {
      resetLiveTacticsTelemetryHostV44(ChronicleRuntime);
      renderGambitAndAtlasView();
      showToast('已清空本套配置的自动战术统计。', 'info');
      return;
    }

    const immBtn = target.closest('[data-v44-immunity-act]') as HTMLElement | null;
    if (immBtn) {
      const act = immBtn.getAttribute('data-v44-immunity-act');
      const el = (immBtn.getAttribute('data-v44-imm-el') || 'fire') as ElementV4;
      const targetName = immBtn.getAttribute('data-v44-imm-target') || '';
      if (act === 'relic_satchel') {
        openV41RelicSatchelForImmunityV44(el, targetName);
      } else if (act === 'sec_transmute') {
        openSecondaryTransmuteForImmunityV44(el, targetName);
      } else if (act === 'merc_equip') {
        focusV41MercenaryInventoryPane(undefined, { immunityElement: el, targetNameZh: targetName });
      }
      return;
    }

    const defBtn = target.closest('[data-v44-defeat-act]') as HTMLElement | null;
    if (!defBtn) return;
    const act = defBtn.getAttribute('data-v44-defeat-act');
    if (act === 'dismiss_normal') {
      // UI-04: Collapse instead of deleting defeat post-mortem report!
      const rep = getLastDefeatPostMortemHostV44(ChronicleRuntime);
      if (rep) _collapsedDefeatKeyV44 = makeDefeatCollapseKeyV44(rep);
      renderBattleTelemetryAndDefeatUiV44();
    } else if (act === 'expand_normal') {
      _collapsedDefeatKeyV44 = '';
      renderBattleTelemetryAndDefeatUiV44();
    } else if (act === 'goto_battle_review') {
      _collapsedDefeatKeyV44 = '';
      switchMainTab('battle');
      renderBattleTelemetryAndDefeatUiV44();
    } else if (act === 'primary_remediation') {
      const remKind = defBtn.getAttribute('data-v47-rem-kind') || 'swap_gear';
      const remUid = defBtn.getAttribute('data-v47-rem-uid') || '';
      const remAff = defBtn.getAttribute('data-v47-rem-affix') || '';
      const el = (defBtn.getAttribute('data-v44-res-el') || 'fire') as ElementV4;
      if (remKind === 'swap_gear') {
        openV41InventoryDefeatPrepV44(el, remUid || undefined);
      } else if (remKind === 'socket_gem') {
        openAltarDefeatGemPrepV44(el);
      } else if (remKind === 'direct_forge') {
        openAltarW11DefensePrepV46(remUid || undefined, remAff || undefined);
      }
    } else if (act === 'filter_inv_res') {
      const el = (defBtn.getAttribute('data-v44-res-el') || 'fire') as ElementV4;
      openV41InventoryDefeatPrepV44(el);
    } else if (act === 'goto_altar_gem') {
      const el = (defBtn.getAttribute('data-v44-res-el') || getLastDefeatPostMortemHostV44(ChronicleRuntime)?.dominantElement || 'fire') as ElementV4;
      openAltarDefeatGemPrepV44(el);
    } else if (act === 'goto_altar_w11_def') {
      openAltarW11DefensePrepV46();
    } else if (act === 'retry_origin') {
      const rep = getLastDefeatPostMortemHostV44(ChronicleRuntime);
      if (!rep || rep.domain !== 'normal' || !rep.allowRetrySameNode || !rep.originRetryTarget) return;
      const origin = rep.originRetryTarget;
      let navOk = false;
      if (origin.trackMode === 'waypoint' && origin.waypointId) {
        navOk = Boolean(ChronicleRuntime.selectDirectWaypoint(origin.waypointId));
      } else {
        ChronicleRuntime.setBattleTrackMode?.('expedition');
        navOk = Boolean(ChronicleRuntime.advanceToDagNode(origin.nodeId, true));
      }
      if (!navOk) {
        // UI-04: Preserve defeat report & explain failure instead of false success!
        showToast(`未能返回【${origin.labelZh}】重战（请检查背包/仓库是否已满或当前路径状态），战败复盘已保留。`, 'warn');
        renderBattleTelemetryAndDefeatUiV44();
        return;
      }
      _collapsedDefeatKeyV44 = '';
      clearV41InventoryDefeatPrepModeV47();
      dismissNormalDefeatPostMortemHostV44(ChronicleRuntime);
      Game.paused = false;
      switchMainTab('battle');
      renderAll();
      showToast(`已重返【${origin.labelZh}】继续征战！`, 'gold');
    } else if (act === 'confirm_expert_archive') {
      SanctuaryBuildAndCodex.openCampfireHall();
    }
  });
}
