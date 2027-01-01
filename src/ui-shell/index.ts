/**
 * Layer 4 Barrel & Application UI Shell Bootstrap (`src/ui-shell/index.ts`)
 */
import { h, renderToString, mountVNode } from './jsx-runtime';
import { AppShell } from './components/AppShell';
import { MercEquipDiffCard } from './components/MercEquipDiffCard';
import { getSimSnapshot, subscribeSimSnapshot } from './hooks/useSimSnapshot';
import { bindRenderStageToPorts, bindUiShellToPorts } from '../core-sim/ports';
import {
  getGlobalFocusGuardStatsV43,
  isInteractiveControlFocusedInsideV43,
  markPassiveFocusGuardDeferredV43,
} from './controllers/selectDomPreserverV43';
import { ChronicleRuntime, Stage6Runtime, Stage7Runtime, Stage8Runtime } from '../core-sim';
import { RealStageBridge } from '../render-stage/stageBridge';
import { RealSoundFx } from '../render-stage/audio/soundFx';
import {
  pushLog, showToast, renderAll, renderInventoryView, renderBattleDynamic,
  renderHud, renderWorkshopView, renderCombatLogs, renderRoguelikeMap,
  renderGambitAndAtlasView, renderGrailView, renderItemInspector,
  renderSetInspectorBlock, renderCurrencyDrawer, qualityCssClass
} from './controllers/hudAndViewsController';
import {
  ProgressiveUiRuntime, HoradricCeremonyUI, Stage9Runtime,
  syncLootFilterControlsUI, refreshAutoEquipButtonsUI, copyTextSafe,
  attachStageAndChronicleUiExtensions
} from './controllers/ceremonyAndStageUiController';
import { RuinsUxRuntime } from './controllers/ruinsUxController';
import { InventoryWorkspace, registerInventoryUiDeps } from './controllers/inventoryWorkspaceController';
import { WorkshopWorkspace, registerWorkshopUiDeps } from './controllers/workshopWorkspaceController';
import { SanctuaryBuildAndCodex } from './controllers/codexAndBuildController';
import { HoradricDevInspector } from './controllers/devInspectorController';
import { HoradricHoverTooltip } from './controllers/hoverTooltipController';
import { bindV4TelemetryUiEvents, renderV4BuildTelemetryDom } from './controllers/v4UiBridgeController';
import { renderSafeHtml } from './controllers/renderSafeHtml';
import { bindV41SanctuaryUiEvents, initOrRestoreV41BrowserSession, refreshAllV41Dom } from './controllers/v41SanctuaryController';
import { renderV41AllPanelsDom } from './controllers/v41SanctuaryDomRender';
import { initAndBindLowFxPreferenceV47 } from './controllers/v47AllPagesAndStageUi';
import {
  bindPowerSaveSchedulerTargetsV49,
  getPowerSaveSchedulerTelemetryV49,
  resetPowerSaveSchedulerTelemetryV49,
  requestPassiveUiChannelV49,
  syncStagePowerSaveFreezeOverlayV49,
} from './controllers/powerSaveUiSchedulerV49';
import {
  bindAllEvents, switchMainTab, closeTopHeaderDrawers,
  restartLoopTimer, syncWorkshopTabStyles
} from './controllers/eventRouter';
import {
  bootPerpetualDuskWithTabLease,
  evaluateTakeoverPrecheckV41,
  getActiveTabLeaseCoordinator,
  isTabLeaseActiveForClocks,
  isTabLeaseOverlayBlocking,
  resetTabLeaseUiControllerForTest,
  runSafeHandoffDrainAndSaveV41,
  setDeathSettlementInFlightForLease,
  stopAllGameClocksForLease,
  type BootWithTabLeaseOptions,
} from './controllers/v41TabLeaseUiController';
import type { TabLeaseUiSnapshotV41 } from '../storage-adapter';

export {
  AppShell,
  bindV41SanctuaryUiEvents,
  initOrRestoreV41BrowserSession,
  refreshAllV41Dom,
  renderV41AllPanelsDom,
  MercEquipDiffCard,
  getSimSnapshot,
  subscribeSimSnapshot,
  ProgressiveUiRuntime,
  HoradricCeremonyUI,
  Stage9Runtime,
  RuinsUxRuntime,
  InventoryWorkspace,
  WorkshopWorkspace,
  SanctuaryBuildAndCodex,
  HoradricDevInspector,
  HoradricHoverTooltip,
  pushLog,
  showToast,
  renderAll,
  renderInventoryView,
  renderBattleDynamic,
  renderHud,
  renderWorkshopView,
  renderCombatLogs,
  renderRoguelikeMap,
  renderGambitAndAtlasView,
  renderGrailView,
  renderItemInspector,
  renderSetInspectorBlock,
  renderCurrencyDrawer,
  qualityCssClass,
  syncLootFilterControlsUI,
  refreshAutoEquipButtonsUI,
  copyTextSafe,
  bindAllEvents,
  switchMainTab,
  closeTopHeaderDrawers,
  restartLoopTimer,
  syncWorkshopTabStyles,
  bootPerpetualDuskWithTabLease,
  evaluateTakeoverPrecheckV41,
  getActiveTabLeaseCoordinator,
  isTabLeaseActiveForClocks,
  isTabLeaseOverlayBlocking,
  resetTabLeaseUiControllerForTest,
  runSafeHandoffDrainAndSaveV41,
  setDeathSettlementInFlightForLease,
  stopAllGameClocksForLease,
  getGlobalFocusGuardStatsV43,
  getPowerSaveSchedulerTelemetryV49,
  resetPowerSaveSchedulerTelemetryV49,
  syncStagePowerSaveFreezeOverlayV49,
};

export function renderAppShellSsrHtml(): string {
  return renderToString(h(AppShell, {}));
}

export function wireFourLayerPorts(): void {
  registerWorkshopUiDeps({
    showToast,
    pushLog,
    qualityCssClass,
    renderAll: () => {
      renderAll();
    },
    switchMainTab,
    isExpertShowAll: () => Boolean(ProgressiveUiRuntime?.expertShowAll),
  });
  registerInventoryUiDeps({
    showToast,
    pushLog,
    qualityCssClass,
    renderSetInspectorBlock,
    renderAll: () => {
      renderAll();
    },
    renderInventoryView,
    renderWorkshopView,
    switchMainTab,
    syncWorkshopTabStyles,
    refreshAutoEquipButtonsUI,
    getRuinsUx: () => RuinsUxRuntime,
    onNavigateToAltarWorkshop: (craftKind, targetUid, workshopTabOverride) => {
      WorkshopWorkspace.applyDirectEntryFromInventory(craftKind, targetUid, workshopTabOverride);
    },
    onLeaveAltarWorkshop: () => {
      WorkshopWorkspace.closeConfirmModal(false);
      WorkshopWorkspace.closePickerModal(false);
    },
  });
  attachStageAndChronicleUiExtensions();
  bindRenderStageToPorts(RealStageBridge, RealSoundFx);
  bindPowerSaveSchedulerTargetsV49({
    renderHud: () => renderHud(true),
    renderBattleDynamic: (passive = true) => renderBattleDynamic(passive),
    renderCombatLogs: (passive = true) => renderCombatLogs(passive),
    renderExpeditionAndSlotsUI: () => {
      if (typeof ChronicleRuntime.renderExpeditionAndSlotsUI === 'function') {
        ChronicleRuntime.renderExpeditionAndSlotsUI();
      }
    },
    renderAllPassive: () => renderAll({ passiveBackgroundTick: true }),
  });

  bindUiShellToPorts({
    showToast,
    pushLog,
    renderAll: () => requestPassiveUiChannelV49('all'),
    renderInventoryView: () => {
      if (typeof document !== 'undefined' && isInteractiveControlFocusedInsideV43(document.getElementById('view-inventory'))) {
        markPassiveFocusGuardDeferredV43();
        return;
      }
      renderInventoryView();
    },
    renderBattleDynamic: (passive?: boolean) => {
      if (passive && RealStageBridge.powerSaveMode) {
        requestPassiveUiChannelV49('battleDynamic');
        return;
      }
      renderBattleDynamic(passive);
    },
    renderCombatLogs: () => {
      if (RealStageBridge.powerSaveMode) {
        requestPassiveUiChannelV49('combatLogs');
        return;
      }
      renderCombatLogs(true);
    },
    renderGambitAndAtlasView: () => {
      if (typeof document !== 'undefined' && (isInteractiveControlFocusedInsideV43(document.getElementById('view-character')) || isInteractiveControlFocusedInsideV43(document.getElementById('view-gambit')))) {
        markPassiveFocusGuardDeferredV43();
        return;
      }
      renderGambitAndAtlasView();
    },
    renderHud: () => requestPassiveUiChannelV49('hud'),
    renderExpeditionAndSlotsUI: () => requestPassiveUiChannelV49('expeditionSlots'),
    renderArchiveModalIfOpen: () => {
      if (typeof document === 'undefined') return;
      const archModal = document.getElementById('archiveManagerModal');
      if (archModal && !archModal.classList.contains('hidden') && typeof ChronicleRuntime.renderArchiveModalBody === 'function') {
        ChronicleRuntime.renderArchiveModalBody();
      }
    },
    renderCampfireAndCharIfActive: () => {
      SanctuaryBuildAndCodex.renderCampfireSelectorUI();
      SanctuaryBuildAndCodex.renderCharacterSheetView({ deferTelemetry: true });
      renderV4BuildTelemetryDom();
    },
    openCampfireHall: () => SanctuaryBuildAndCodex.openCampfireHall(),
    switchMainTab,
    closeTopHeaderDrawers,
    syncLootFilterControlsUI,
    refreshAutoEquipButtonsUI,
    syncCruiseButtonUI: () => RuinsUxRuntime.syncCruiseButtonUI(),
    syncPauseButtonUI: (paused: boolean, emptyRoster = false) => {
      if (typeof document === 'undefined') return;
      const pauseBtn = document.getElementById('btnTogglePause');
      if (pauseBtn) pauseBtn.textContent = emptyRoster ? '继续挂机' : (paused ? '▶ 继续' : '暂停');
      syncStagePowerSaveFreezeOverlayV49();
    },
    syncSunderCheckboxUI: (checked: boolean) => {
      if (typeof document === 'undefined') return;
      const chk = document.getElementById('chkSunderCharm') as HTMLInputElement | null;
      if (chk) chk.checked = checked;
    },
    syncCarryCubeCheckboxUI: (checked: boolean) => {
      if (typeof document === 'undefined') return;
      const chk = document.getElementById('chkCarryCubeInBag') as HTMLInputElement | null;
      if (chk) chk.checked = checked;
    },
    updateIdbBadgeUI: (label: string) => {
      if (typeof document === 'undefined') return;
      const badge = document.getElementById('idbStatusBadge');
      if (badge) badge.textContent = label;
    },
    updateClockBadgeUI: (text: string) => {
      if (typeof document === 'undefined') return;
      const el = document.getElementById('workerClockBadge');
      if (el) el.textContent = text;
    },
    updateDevInspectorBadgeUI: () => HoradricDevInspector.updateTopBadge(),
    renderDevModalIfOpen: () => {
      if (HoradricDevInspector.isOpen()) HoradricDevInspector.renderModal();
    },
    showOfflineReportModal: (rep) => {
      if (typeof document === 'undefined') return;
      const modal = document.getElementById('offlineModal');
      const body = document.getElementById('offlineModalBody');
      if (!modal || !body) return;
      body.removeAttribute('data-v43-offline-sig');
      renderSafeHtml(body, `
        <div class="p-3 rounded-lg bg-stone-900 border border-stone-800 space-y-1 mono-num">
          <div>当前主技能动作档位：<span class="text-amber-300 font-bold">${rep.castF} 帧</span></div>
          <div>单波精英平均清场耗时：<span class="text-emerald-300 font-bold">${rep.avgClearSec} 秒</span> · 2小时离线共扫荡 <span class="text-amber-200 font-bold">${rep.clearWaves} 波</span></div>
        </div>
        <div class="p-3 rounded-lg bg-black/60 border border-amber-900/50 space-y-1.5">
          <div class="q-unique font-semibold">★ 离线斩获未鉴定暗金装备：${rep.uniquesFound} 件（已自动安全存入共享仓库）</div>
          <div class="q-rune font-semibold">★ 自动吸入材料库符文：${rep.runesFound} 颗</div>
          <div class="q-corrupt">★ 世界石余烬：+${rep.wsGained} 枚</div>
          <div class="text-sky-300">★ 过滤器现场自动分解产出：奥术粉尘 +${rep.dustGained} · 铁匠碎块 +${rep.shardsGained}</div>
        </div>
      `);
      modal.classList.remove('hidden');
    },
    openStage8DispatchModal: (hours: number) => {
      if (typeof Stage8Runtime.openOfflineDispatchModal === 'function') {
        Stage8Runtime.openOfflineDispatchModal(hours);
        return true;
      }
      return false;
    },
    onBuildCodeGenerated: (code: string) => {
      if (typeof document !== 'undefined') {
        const txt = document.getElementById('txtBuildCode') as HTMLInputElement | null;
        if (txt) txt.value = code;
      }
      copyTextSafe(code);
    },
    hideModalById: (modalId: string) => {
      if (typeof document === 'undefined') return;
      const el = document.getElementById(modalId);
      if (el) el.classList.add('hidden');
    },
    isPageHidden: () => typeof document !== 'undefined' && (document as any).hidden === true,
    triggerT0DropCeremony: (p) => HoradricCeremonyUI.triggerT0DropCeremony(p),
    triggerForgeCeremony: (p) => HoradricCeremonyUI.triggerForgeCeremony(p),
    syncProgressiveUi: () => ProgressiveUiRuntime.sync(),
  });
}

let _browserGameUiBound = false;

async function runLockedBrowserGameBootOnce(
  handoffSummary: import('../storage-adapter').TabLeaseHandoffSummaryV41 | null,
): Promise<import('../storage-adapter').TabLeaseBootResultV41> {
  if (typeof document !== 'undefined') {
    const appRoot = document.getElementById('app');
    if (appRoot) {
      mountVNode(h(AppShell, { snapshot: getSimSnapshot() }), appRoot);
    }
  }

  if (!_browserGameUiBound) {
    _browserGameUiBound = true;
    subscribeSimSnapshot(() => {
      refreshAutoEquipButtonsUI();
    });
    // ceremonyAndStageUiController installs this UI hook on the simulation object.
    (Stage6Runtime as typeof Stage6Runtime & { bindStage6Events(): void }).bindStage6Events();
    Stage7Runtime.bindStage7Events();
    Stage8Runtime.bindStage8Events();
    Stage9Runtime.bindStage9Events();
    RuinsUxRuntime.bindRuinsUxEvents();
    bindAllEvents();
    ChronicleRuntime.bindChronicleEvents();
    SanctuaryBuildAndCodex.bindEvents();
    HoradricDevInspector.bindEvents();
    HoradricHoverTooltip.bindEvents();
    bindV4TelemetryUiEvents();
    bindV41SanctuaryUiEvents();
    initAndBindLowFxPreferenceV47();
  }

  const hostInit = await ChronicleRuntime.init(undefined, {
    allowEmptyInitWrite: !handoffSummary || !handoffSummary.hasActiveCharacter,
  });
  if (hostInit && !hostInit.ok) {
    return {
      ok: false,
      errorCode: hostInit.errorCode ?? hostInit.status,
      summaryMismatch: hostInit.errorCode === 'UNEXPECTED_EMPTY_ON_HANDOFF_RESTORE',
      message: `宿主存档初始化或读取失败（${hostInit.status}${hostInit.errorCode ? `: ${hostInit.errorCode}` : ''}），已暂停启动以防覆盖原档。`,
    };
  }

  if (RealStageBridge.tier === 'text_gothic') {
    void RealStageBridge.preloadCampfireHallAssets('hd2d');
  } else {
    void RealStageBridge.preloadNanoBananaAssets();
  }
  const v41Init = await initOrRestoreV41BrowserSession(handoffSummary);
  if (!v41Init.ok) {
    return {
      ok: false,
      errorCode: v41Init.errorCode ?? v41Init.status,
      message: v41Init.message ?? `V4.1 存档恢复失败（${v41Init.status}）`,
      summaryMismatch: v41Init.summaryMismatch,
    };
  }

  HoradricDevInspector.runInvariantAudit(true);
  const activeStorageLabel = ChronicleRuntime.getStorageAdapter().displayLabel;
  pushLog(
    `存档方式：${activeStorageLabel}。在【选人厅】创建或切换角色，在【角色加点】分配属性和技能点。按 W 打开圣典查看玩法。`,
    'q-unique'
  );
  renderAll();
  SanctuaryBuildAndCodex.openCampfireHall();
  return { ok: true };
}

export async function bootPerpetualDuskBrowserApp(
  opts?: Partial<Omit<BootWithTabLeaseOptions, 'onAcquireAndBootGame'>>,
): Promise<TabLeaseUiSnapshotV41> {
  const g = globalThis as { PerpetualDuskV41?: { tabLeaseWriteGate?: BootWithTabLeaseOptions['writeGate'] } };
  const writeGate = opts?.writeGate ?? g.PerpetualDuskV41?.tabLeaseWriteGate;
  const snap = await bootPerpetualDuskWithTabLease({
    ...opts,
    writeGate,
    onAcquireAndBootGame: async (_owner, handoffSummary) => runLockedBrowserGameBootOnce(handoffSummary),
  });
  if (snap.phase === 'ACTIVE') {
    restartLoopTimer();
  }
  return snap;
}

export * from './controllers/v44CharacterDiagnosticsUi';
export * from './controllers/v44MasteryCardsUi';
export * from './controllers/v44InventoryDecisionUi';
export * from './controllers/v44AltarWorkbenchUi';
