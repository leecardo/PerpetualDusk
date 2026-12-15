/**
 * PerpetualDusk V4 / V4.1 · UI Shell Controller Bridge for V4BuildTelemetryPanel
 * Synchronizes V4 tri-state readiness, V4.1 10-slot fixed-point summary, 3-stage conversion ledger,
 * 4-counter trigger loss telemetry, +1 marginal gain preview, town respec modal, and Grail/Codex jump.
 */

import { ChronicleRuntime, FORMAL_CATALOG_V41, M0_TEST_FIXTURE_CATALOG_V41, type V41LiveSession } from '../../core-sim';
import type { PrimarySlotIdV4 } from '../../core-sim/v4';
import { showToast } from './hudAndViewsController';
import { switchMainTab } from './eventRouter';
import { renderV41AllPanelsDom } from './v41SanctuaryDomRender';

const ELEMENT_LABELS_ZH: Readonly<Record<string, string>> = {
  phys: '物理',
  fire: '火焰',
  cold: '冰冷',
  light: '闪电',
  poison: '毒素',
  magic: '秘法',
};

function getGlobalV41Session(): V41LiveSession | null {
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.session as V41LiveSession | undefined) ?? null;
}

export function renderV41LoadoutSummaryDom(): void {
  if (typeof document === 'undefined') return;
  const line = document.getElementById('v41LoadoutSummaryLine');
  const v41 = getGlobalV41Session();
  if (!line || !v41) return;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const plan = v41.getCompiledBuild();
  line.textContent =
    `V4.1 新档(Rev #${sess.rev}) · 激活槽 ${snap.heroWear.activeSlots.length}/10` +
    ` · 失活槽 ${snap.heroWear.disabledSlots.length}` +
    ` · 行囊 ${sess.inventory.length} 件` +
    ` · 主手W=${Math.round(snap.mainHandCarrier?.effectivePhys ?? 0)} / 护甲=${snap.liveArmor}` +
    ` · 出征:${plan.canStartExpedition ? '允许' : '阻断'}`;
  renderV41AllPanelsDom();
}

export function renderV4BuildTelemetryDom(): void {
  if (typeof document === 'undefined') return;
  renderV41LoadoutSummaryDom();
  const session = ChronicleRuntime.v4Session;
  if (!session) return;
  const model = session.getBuildPreviewModel();

  const badge = document.getElementById('v4ReadinessBadge');
  if (badge) {
    badge.textContent = model.readinessBadge.labelZh;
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
      hintsList.innerHTML = '<div class="text-emerald-300">✓ 当前构筑满足五基础底材、单跳转译 DAG 与槽位占用约束（0 阻断冲突）。</div>';
    } else {
      hintsList.innerHTML = model.conflictRemediationHints
        .map((d) => `<div class="${d.severity === 'illegal' ? 'text-red-300' : 'text-amber-300'}">[${d.severity.toUpperCase()}] ${d.slotOrField}: ${d.remediation}</div>`)
        .join('');
    }
  }

  const tbody = document.getElementById('v4ConversionLedgerTbody');
  if (tbody) {
    tbody.innerHTML = model.conversionLedgerRows
      .map(
        (r) => `<tr class="border-b border-[#241E17]">
          <td class="px-2 py-1 font-semibold">${ELEMENT_LABELS_ZH[r.element] ?? r.element}</td>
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

  const trigBox = document.getElementById('v4TriggerCountersGrid');
  if (trigBox) {
    trigBox.innerHTML = model.triggerLossRows.length === 0
      ? '<div class="text-stone-400">暂无挂载触发器事件样本</div>'
      : model.triggerLossRows
          .map(
            (t) => `<div class="flex flex-wrap items-center justify-between gap-1 border-b border-[#27211A] pb-0.5">
              <span class="text-amber-200">${t.triggerId}</span>
              <span>触发:${t.firedCount} | CD失:${t.missedCooldownCount} | 蓝失:${t.missedManaCount} | 靶失:${t.missedTargetCount} (损:${t.lossRatePct}%)</span>
            </div>`,
          )
          .join('');
  }

  const margBox = document.getElementById('v4PlusOneMarginalTable');
  if (margBox) {
    margBox.innerHTML = model.plusOneMarginalRows
      .map(
        (m) => `<div class="flex items-center justify-between border-b border-[#27211A] pb-0.5">
          <span>${m.labelZh} (现:${m.currentPoints})</span>
          <span class="${m.deltaValue > 0 ? 'text-emerald-300' : 'text-stone-500'}">${m.beforeValue} → ${m.afterValue} (+${m.deltaValue})</span>
        </div>`,
      )
      .join('');
  }
}

export function bindV4TelemetryUiEvents(): void {
  if (typeof document === 'undefined') return;
  const session = ChronicleRuntime.v4Session;
  if (!session) return;

  document.getElementById('btnV41ClaimStarterKit')?.addEventListener('click', async () => {
    const v41 = getGlobalV41Session();
    if (!v41) return;
    const res = await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
    showToast(
      res.ok ? `V4.1 起始装备已配给并写入独立 CAS (Rev #${res.committedRev})` : `配给被拒绝: ${res.errorCode}`,
      res.ok ? 'gold' : 'warn',
    );
    renderV41LoadoutSummaryDom();
  });

  document.getElementById('btnV41EquipNextBagItem')?.addEventListener('click', async () => {
    const v41 = getGlobalV41Session();
    if (!v41) return;
    const first = v41.getSession().inventory[0];
    if (!first) {
      showToast('V4.1 行囊为空，请先领取起始配给', 'warn');
      return;
    }
    const base =
      v41.getCatalog().getBaseById(first.baseId) ??
      FORMAL_CATALOG_V41.getBaseById(first.baseId) ??
      M0_TEST_FIXTURE_CATALOG_V41.getBaseById(first.baseId);
    const targetSlot = base?.allowedHeroSlots[0] ?? 'mainHand';
    const res = await v41.commitIntent({
      kind: 'equip_hero_item',
      expectedRev: v41.getSession().rev,
      itemUid: first.itemUid,
      targetSlot,
      confirmDisableRisk: true,
    });
    showToast(
      res.ok ? `已穿戴至 ${targetSlot} 并提交 V4.1 CAS (Rev #${res.committedRev})` : `穿戴被拦截: ${res.errorCode}`,
      res.ok ? 'gold' : 'warn',
    );
    renderV41LoadoutSummaryDom();
  });

  document.getElementById('v4ConversionSlotTabs')?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest('[data-v4-preview-slot]');
    const slot = btn?.getAttribute('data-v4-preview-slot') as PrimarySlotIdV4 | null;
    if (!slot) return;
    session.setPreviewSlot(slot);
    renderV4BuildTelemetryDom();
  });

  document.getElementById('btnV4OpenTownRespecModal')?.addEventListener('click', () => {
    const modal = document.getElementById('v4TownRespecConfirmModal');
    const summary = document.getElementById('v4TownRespecModalSummary');
    const model = session.getBuildPreviewModel();
    if (summary) {
      summary.textContent = `${model.townRespecModal.summaryZh} (当前 CAS Rev: ${model.townRespecModal.currentRev})`;
    }
    modal?.classList.remove('hidden');
  });

  const closeRespecModal = () => document.getElementById('v4TownRespecConfirmModal')?.classList.add('hidden');
  document.getElementById('btnCloseV4TownRespecModal')?.addEventListener('click', closeRespecModal);
  document.getElementById('btnCancelV4TownRespec')?.addEventListener('click', closeRespecModal);

  document.getElementById('btnConfirmV4TownRespec')?.addEventListener('click', async () => {
    const res = await session.commitTownRespecToStarterClean();
    closeRespecModal();
    if (res.ok) {
      showToast(`V4 城镇重配已完成并写入 CAS (Rev #${res.newRev})！`, 'gold');
    } else {
      showToast(`重配被拦截: ${res.errorCode}`, 'warn');
    }
    renderV4BuildTelemetryDom();
  });

  document.getElementById('btnV4JumpToGrail')?.addEventListener('click', () => {
    const st = session.navigateGrailCodex('grail', 'details');
    switchMainTab('grail');
    const bar = document.getElementById('grailCrossPageReturnBar');
    const lbl = document.getElementById('grailCrossPageReturnLabel');
    if (lbl) lbl.textContent = `来自 V4 构筑编译器（主专精 ${st.focusMasteryId} · 基础 ${st.focusBaseKind}）`;
    bar?.classList.remove('hidden');
  });

  document.getElementById('btnV4JumpToCodex')?.addEventListener('click', () => {
    const st = session.navigateGrailCodex('codex', 'details');
    switchMainTab('codex');
    const retBtn = document.getElementById('btnCodexCrossPageReturn');
    if (retBtn) {
      retBtn.textContent = `← 返回 V4 构筑 (${st.focusMasteryId}/${st.focusBaseKind})`;
      retBtn.classList.remove('hidden');
    }
  });

  const handleReturnToV4Build = () => {
    if (session.getJumpState().activeDestination === 'build') return;
    session.navigateGrailCodex('build', 'details');
    document.getElementById('grailCrossPageReturnBar')?.classList.add('hidden');
    document.getElementById('btnCodexCrossPageReturn')?.classList.add('hidden');
    switchMainTab('character');
    renderV4BuildTelemetryDom();
  };

  document.getElementById('btnGrailReturnOrigin')?.addEventListener('click', handleReturnToV4Build);
  document.getElementById('btnCodexCrossPageReturn')?.addEventListener('click', handleReturnToV4Build);

  renderV4BuildTelemetryDom();
}
