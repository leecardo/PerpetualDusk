import type { V4LiveRuntimeSession } from '../../core-sim/v4/hostSession/v4LiveSession';
import {
  hasPendingCodexContextReturnV44,
  pushCodexContextSnapshotV44,
  restoreCodexOriginContextV44,
  syncCodexReturnButtonDomV44,
} from './v44GrailAndCodexLoopUi';
/**
 * PerpetualDusk V4 / V4.1 / V4.3 · Player-Friendly UI Controller Bridge for Advanced Combat Breakdown & Overflow Warnings
 */

import {
  BuildSynergyCore,
  ChronicleRuntime,
  evaluateLoadoutCapWarningsV43,
  evaluatePrimarySpeedTrackV44,
  resolveTriggerInstanceDisplayTitleZhV48,
  snapshotSessionTriggerSourceLabelsV48,
  type V41LiveSession,
} from '../../core-sim';
import { syncV48TriggerContributionPanelsDom } from './v48TriggerInspectAndContribUi';
import type { PrimarySlotIdV4 } from '../../core-sim/v4';
import { switchMainTab } from './eventRouter';
import { showToast } from './hudAndViewsController';
import { renderCapOverflowBadgesHtmlV43 } from './v41EquipCompareAndSmartWear';
import { renderSafeHtml } from './renderSafeHtml';
import { escHtmlV41 } from './v41ItemFormatterZh';
import { renderV41AllPanelsDom, V41_MASTERY_LABELS_ZH } from './v41SanctuaryDomRender';

const ELEMENT_LABELS_ZH: Readonly<Record<string, string>> = {
  phys: '物理',
  fire: '火焰',
  cold: '冰冷',
  light: '闪电',
  poison: '毒素',
  magic: '秘法',
};

const MARGINAL_SLOT_LABELS_ZH: Readonly<Record<string, string>> = {
  '主槽 P (+1 投入点数)': '起手 (+1 技能点)',
  '主槽 Q (+1 投入点数)': '主攻 (+1 技能点)',
  '战术 T (+1 投入点数)': '战术 (+1 技能点)',
  '终极 U (+1 投入点数)': '终极强化 (+1 技能点)',
  '副系共鸣 r (+1 投入点数)': '副修共鸣 (+1 技能点)',
  '副系转译 t (+1 投入点数)': '副修转伤 (+1 技能点)',
  '副系传承 inh (+1 投入点数)': '副修传承 (+1 技能点)',
  '有向契印 k (+1 投入点数)': '双职基石 (+1 技能点)',
};

function getGlobalV41Session(): V41LiveSession | null {
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.session as V41LiveSession | undefined) ?? null;
}

function humanizeReadinessZh(raw: string): string {
  return raw.replace(/\s*\(Runnable\)/i, '').replace(/\s*\(Blocked\)/i, '').replace(/\s*\(Illegal\)/i, '');
}

export function renderV41LoadoutSummaryDom(): void {
  if (typeof document === 'undefined') return;
  const line = document.getElementById('v41LoadoutSummaryLine');
  const v41 = getGlobalV41Session();
  if (!v41) return;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const plan = v41.getCompiledBuild();
  if (line) {
    const disabledCount = snap.heroWear.disabledSlots.length;
    const disabledStatusZh = disabledCount > 0
      ? `${disabledCount} 件装备属性要求未满足`
      : '全部穿戴装备已满足属性要求';
    const speed = evaluatePrimarySpeedTrackV44(sess.build, snap);
    const speedStatusZh = speed.nextBreakpointPct === null
      ? `${speed.trackLabelZh}已达最快速度上限`
      : `距下一速度档位还差 +${Math.ceil(speed.deltaToNextPct ?? 0)}%`;
    line.textContent =
      `装备生效 ${snap.heroWear.activeSlots.length}/10` +
      ` · ${disabledStatusZh}` +
      ` · ${speedStatusZh}` +
      ` · 背包 ${sess.inventory.length} 件 / 共享仓库 ${(sess.stash ?? []).length} 件` +
      ` · 护甲 ${snap.liveArmor}` +
      ` · 出征：${plan.canStartExpedition ? '就绪' : '需调整未满足属性要求的装备'}`;
  }
  const ovBox = document.getElementById('v43OverflowWarningsList');
  if (ovBox) {
    const warnings = evaluateLoadoutCapWarningsV43(snap, sess.build);
    renderSafeHtml(
      ovBox,
      warnings.length > 0
        ? renderCapOverflowBadgesHtmlV43(warnings)
        : '✓ 当前全身词缀均处于有效收益区间，未超出属性或速度上限。',
    );
  }
  renderV41AllPanelsDom();
}

export function renderV4BuildTelemetryDom(): void {
  if (typeof document === 'undefined') return;
  renderV41LoadoutSummaryDom();
  const session: V4LiveRuntimeSession | null = ChronicleRuntime.v4Session;
  if (!session) return;
  const model = session.getBuildPreviewModel();

  const badge = document.getElementById('v4ReadinessBadge');
  if (badge) {
    badge.textContent = humanizeReadinessZh(model.readinessBadge.labelZh);
    badge.setAttribute('data-readiness', model.readinessBadge.status);
    badge.className =
      model.readinessBadge.tone === 'crimson'
        ? 'px-2.5 py-0.5 rounded border border-red-600/80 bg-red-950/60 text-red-200 font-bold mono-num text-[11px]'
        : model.readinessBadge.tone === 'amber'
          ? 'px-2.5 py-0.5 rounded border border-amber-500/80 bg-amber-950/60 text-amber-200 font-bold mono-num text-[11px]'
          : 'px-2.5 py-0.5 rounded border border-emerald-600/70 bg-emerald-950/50 text-emerald-200 font-bold mono-num text-[11px]';
  }

  const hintsList = document.getElementById('v4RemediationHintsList');
  if (hintsList) {
    if (model.conflictRemediationHints.length === 0) {
      hintsList.textContent = '✓ 当前武器、伤害转换和技能搭配没有冲突。';
    } else {
      renderSafeHtml(
        hintsList,
        model.conflictRemediationHints
          .map((d) => `<div class="${d.severity === 'illegal' ? 'text-red-300' : 'text-amber-300'}">${escHtmlV41(d.remediation)}</div>`)
          .join(''),
      );
    }
  }

  const tbody = document.getElementById('v4ConversionLedgerTbody');
  if (tbody) {
    tbody.innerHTML = model.conversionLedgerRows
      .map(
        (r) => `<tr class="border-b border-[#241E17]">
          <td class="px-2 py-1 font-semibold">${escHtmlV41(ELEMENT_LABELS_ZH[r.element] ?? r.element)}</td>
          <td class="px-2 py-1 text-right">${r.b0}</td>
          <td class="px-2 py-1 text-right">${r.r1}</td>
          <td class="px-2 py-1 text-right">${r.r2}</td>
          <td class="px-2 py-1 text-right">${r.r3}</td>
          <td class="px-2 py-1 text-right text-sky-300">${r.convertedIn}</td>
          <td class="px-2 py-1 text-right font-bold text-amber-200">${r.finalBase}</td>
          <td class="px-2 py-1 text-right ${r.wastedTotal > 0 ? 'text-red-300' : 'text-stone-500'}">${r.wastedTotal}</td>
        </tr>`,
      )
      .join('');
  }

  syncV48TriggerContributionPanelsDom();
  const trigBox = document.getElementById('v4TriggerCountersGrid');
  if (trigBox) {
    const gearRows = model.triggerLossRows.filter((t) => t.triggerId.startsWith('hero:'));
    let nextTrigHtml = '<div class="text-stone-400">当前尚未挂载装备触发特效</div>';
    if (gearRows.length > 0) {
      const world = session.getLiveWorld();
      const v41Now = getGlobalV41Session();
      if (v41Now) snapshotSessionTriggerSourceLabelsV48(world, v41Now.getSession());
      const activeSet = new Set(world.triggers.map((x) => x.triggerId));
      nextTrigHtml = gearRows
        .map((t) => {
          const effId = t.triggerId.split(':').at(-1) || 'generic_proc';
          const lbl = resolveTriggerInstanceDisplayTitleZhV48({
            triggerId: t.triggerId,
            effectId: effId,
            currentlyEquipped: activeSet.has(t.triggerId),
            labelSnapshot: world.triggerContribWindowV48.labelSnapshotsByTriggerId[t.triggerId],
          });
          return `<div class="flex flex-wrap items-center justify-between gap-1 border-b border-[#27211A] pb-0.5">
                <span class="text-amber-200">${escHtmlV41(lbl)}</span>
                <span>累计释放 ${t.firedCount} 次 · 冷却拦截 ${t.missedCooldownCount} · 法力不足 ${t.missedManaCount} · 无效目标 ${t.missedTargetCount}</span>
              </div>`;
        })
        .join('');
    }
    if ((trigBox as any).__v48LastTrigHtml !== nextTrigHtml) {
      (trigBox as any).__v48LastTrigHtml = nextTrigHtml;
      renderSafeHtml(trigBox, nextTrigHtml);
    }
  }

  const margBox = document.getElementById('v4PlusOneMarginalTable');
  if (margBox) {
    renderSafeHtml(
      margBox,
      model.plusOneMarginalRows
        .map((m) => {
          const cleanLbl = MARGINAL_SLOT_LABELS_ZH[m.labelZh] ?? m.labelZh;
          return `<div class="flex items-center justify-between border-b border-[#27211A] pb-0.5">
          <span>${escHtmlV41(cleanLbl)}（当前 ${m.currentPoints} 点）</span>
          <span class="${m.deltaValue > 0 ? 'text-emerald-300' : 'text-stone-500'}">${m.beforeValue} → ${m.afterValue} (+${m.deltaValue})</span>
        </div>`;
        })
        .join(''),
    );
  }
}

export function bindV4TelemetryUiEvents(): void {
  if (typeof document === 'undefined') return;
  const session = ChronicleRuntime.v4Session;
  if (!session) return;

  document.getElementById('v4ConversionSlotTabs')?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest('[data-v4-preview-slot]');
    const slot = btn?.getAttribute('data-v4-preview-slot') as PrimarySlotIdV4 | null;
    if (!slot) return;
    session.setPreviewSlot(slot);
    document.querySelectorAll<HTMLElement>('[data-v4-preview-slot]').forEach((b) => {
      b.className = b.getAttribute('data-v4-preview-slot') === slot ? 'px-2 py-0.5 ruin-btn-ember' : 'px-2 py-0.5 ruin-btn';
    });
    renderV4BuildTelemetryDom();
  });

  document.getElementById('btnV4OpenTownRespecModal')?.addEventListener('click', () => {
    const modal = document.getElementById('v4TownRespecConfirmModal');
    const summary = document.getElementById('v4TownRespecModalSummary');
    const model = session.getBuildPreviewModel();
    if (summary) summary.textContent = model.townRespecModal.summaryZh;
    modal?.classList.remove('hidden');
  });

  const closeRespecModal = () => document.getElementById('v4TownRespecConfirmModal')?.classList.add('hidden');
  document.getElementById('btnCloseV4TownRespecModal')?.addEventListener('click', closeRespecModal);
  document.getElementById('btnCancelV4TownRespec')?.addEventListener('click', closeRespecModal);

  document.getElementById('btnConfirmV4TownRespec')?.addEventListener('click', async () => {
    const sl = ChronicleRuntime.getActiveSlot?.();
    if (sl && !sl.isStandbyPreview) {
      BuildSynergyCore.executeAkaraRespec();
    }
    const res = await session.commitTownRespecToStarterClean();
    closeRespecModal();
    if (sl && !sl.isStandbyPreview) {
      session.syncFromShellSlot(sl);
    } else {
      showToast(res.ok ? '城镇构筑重置已完成并自动保存！' : `重置未执行：${res.errorCode}`, res.ok ? 'gold' : 'warn');
    }
    renderV4BuildTelemetryDom();
  });

  document.getElementById('btnV4JumpToGrail')?.addEventListener('click', () => {
    const st = session.navigateGrailCodex('grail', 'details');
    const masZh = V41_MASTERY_LABELS_ZH[st.focusMasteryId] ?? st.focusMasteryId;
    switchMainTab('grail');
    const bar = document.getElementById('grailCrossPageReturnBar');
    const lbl = document.getElementById('grailCrossPageReturnLabel');
    if (lbl) lbl.textContent = `来自角色构筑页定位（${masZh}）`;
    bar?.classList.remove('hidden');
  });

  document.getElementById('btnV4JumpToCodex')?.addEventListener('click', () => {
    const st = session.navigateGrailCodex('codex', 'details');
    const masZh = V41_MASTERY_LABELS_ZH[st.focusMasteryId] ?? st.focusMasteryId;
    pushCodexContextSnapshotV44(`角色详情（${masZh}）`);
    switchMainTab('codex');
    syncCodexReturnButtonDomV44();
  });

  const handleReturnToV4Build = () => {
    if (hasPendingCodexContextReturnV44()) { restoreCodexOriginContextV44(); return; }
    if (session.getJumpState().activeDestination === 'build') return;
    session.navigateGrailCodex('build', 'details');
    document.getElementById('grailCrossPageReturnBar')?.classList.add('hidden');
    document.getElementById('btnCodexCrossPageReturn')?.classList.add('hidden');
    switchMainTab('character');
    renderV4BuildTelemetryDom();
  };
  document.getElementById('btnGrailReturnOrigin')?.addEventListener('click', handleReturnToV4Build);
  // UI-05: #btnCodexCrossPageReturn is handled exclusively by v44GrailAndCodexLoopUi.
}
