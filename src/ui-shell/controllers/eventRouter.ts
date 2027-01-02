import {
  clearCodexContextStackV44,
  hasPendingCodexContextReturnV44,
  pushCodexContextSnapshotV44,
  restoreCodexOriginContextV44,
  syncCodexReturnButtonDomV44,
} from './v44GrailAndCodexLoopUi';
import { renderCrossPageDefeatRetryBarV44 } from './v44BattleTelemetryAndDefeatUi';
/**
 * UI Event Delegation & Main Loop Timer Router (`src/ui-shell/controllers/eventRouter.ts`)
 */
import { Game } from '../../core-sim/state';
import { nowMonotonicMs } from '../../core-sim/ports';
import {
  bulkCombineRunesWithReserve, swapHeroWeaponSet, autoEquipHigherIlvlFromBag,
  getActiveMercSpec, switchMercenaryContract, getHeroAggregatedStats,
  buildExpeditionMap, spawnWaveForCurrentNode, stepSingleTick,
  extractBagToStash, depositAllUnlockedToV41StashFromHostV4, getRegisteredV41SessionForHostV4,
  drinkBeltPotion, reviveMercenaryWithGold, simulateOfflineTwoHours,
  exportCurrentBuildCode, summonPhantomFromCode, Stage6Runtime,
  Stage7Runtime, Stage8Runtime, ChronicleRuntime, buildDefaultGambitsForMastery,
  queueManualHeroSkill, triggerTacticalManeuver, applyGambitPresetMode, getGambitThresholdMeta
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, pushLogUi as pushLog, renderAllUi as renderAll,
  renderHud, renderBattleDynamic, renderCombatLogs, renderInventoryView,
  renderGambitAndAtlasView, renderGrailView, beltInBattle, tryFreeRefillBeltAtCampUi
} from './hudAndViewsController';
import {
  ProgressiveUiRuntime, Stage9Runtime, syncLootFilterControlsUI
} from './ceremonyAndStageUiController';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { HoradricHoverTooltip } from './hoverTooltipController';
import { autoEquipBestFromV41BagSmart } from './v41EquipCompareAndSmartWear';
import {
  exitInventoryJewelManagementV49,
  focusV41MercenaryInventoryPane,
  renderV41MainInventoryWorkspace,
} from './v41MainInventoryController';
import { closeJewelConfirmModalV49 } from './v49JewelConfirmModalUi';
import { renderV41GrailAndCodexDom } from './v41SanctuaryDomRender';
import {
  cancelWaypointSwitchConfirmV42,
  closeWaypointPreviewPanelV42,
  consumeCodexReturnContextV42,
  getWaypointUiStateV42,
  openWaypointPreviewFromCodexV42,
  openWaypointSwitchConfirmV42,
  selectWaypointPreviewCardV42,
  setWaypointBrowsingActV42,
  validateWaypointSwitchCommitV42,
} from './waypointAndCodexUiV42';
import {
  normalizeWorkshopTab,
  ensureSlotDifficultyFields,
} from '../../core-sim';
import {
  beginInteractiveActionCommitV43,
  bindInteractivePressGuardV43,
  resolveInteractiveTargetV43,
} from './battleInteractiveDomGuardV43';
import { InventoryWorkspace } from './inventoryWorkspaceController';
import { WorkshopWorkspace } from './workshopWorkspaceController';
import { isTabLeaseActiveForClocks, setTabLeaseRestartClockHook } from './v41TabLeaseUiController';
import { kickPendingOfflineIfIdleV43 } from '../../core-sim/v4/hostSession/offlineLiveRuntimeV42';
import { bindOnlineWaveFlushSchedulerV43, flushCoalescedOnlineWavesNowV43, isOnlineWaveQueueFullV42 } from '../../core-sim/v4/hostSession/onlineWaveDispatchV42';
import {
  markActiveUiInteractionV49,
  requestPassiveUiChannelV49,
  syncStagePowerSaveFreezeOverlayV49,
} from './powerSaveUiSchedulerV49';


function SanctuaryBuildAndexHasSuspended(sbc: any): boolean {
  return Boolean(sbc && sbc._campfireSuspendedForWiki);
}
function restoreCampfireSuspendedFromWiki(sbc: any): void {
  const sus = sbc._campfireSuspendedForWiki;
  if (!sus) return;
  sbc._campfireSuspendedForWiki = null;
  sbc.campfireMode = sus.mode;
  sbc.campfireWizardStep = sus.step;
  sbc.campfirePri = sus.pri;
  sbc.campfireSec = sus.sec;
  sbc.campfirePreviewSlotId = sus.previewSlotId;
  sbc.renderCampfireSelectorUI?.();
}

export function closeTopHeaderDrawers() {
  const rDrw = document.getElementById('rosterCollapseDrawer');
  const eDrw = document.getElementById('sanctuaryEngineDrawer');
  if (rDrw) rDrw.classList.add('hidden');
  if (eDrw) eDrw.classList.add('hidden');
}

export function switchMainTab(tabId: string) {
  flushCoalescedOnlineWavesNowV43();
  HoradricHoverTooltip.hide();
  closeTopHeaderDrawers();
  let resolvedTab = tabId;
  if (tabId === 'gambit') {
    resolvedTab = 'workshop';
    Game.workshopTab = 'atlas_embed';
    syncWorkshopTabStyles();
  }
  const ALL_MAIN_SECTIONS = ['battle', 'character', 'inventory', 'workshop', 'grail', 'codex'];
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && !ChronicleRuntime.hasActiveCharacter()) {
    const campModal = typeof document !== 'undefined' ? document.getElementById('campfireHallModal') : null;
    const v41Global = (globalThis as any).PerpetualDuskV41;
    const v41HasHero = Boolean(v41Global?.session && (v41Global.session.getSession?.()?.rev >= 1 || (campModal && campModal.classList.contains('hidden'))));
    if (v41HasHero && typeof v41Global.syncHostHeroFromV41 === 'function') {
      v41Global.syncHostHeroFromV41(false, false);
    }
  }
  const noActiveHero = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && !ChronicleRuntime.hasActiveCharacter();
  if (noActiveHero && resolvedTab !== 'codex') {
    exitInventoryJewelManagementV49();
    Game.activeTab = 'battle';
    for (const sec of ALL_MAIN_SECTIONS) {
      const el = document.getElementById('view-' + sec);
      if (el) el.classList.toggle('hidden', sec !== 'battle');
    }
    if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.openCampfireHall();
    renderAll();
    return;
  }
  if (Game.activeTab === 'inventory' && resolvedTab !== 'inventory') {
    InventoryWorkspace.saveCurrentGridScroll();
    InventoryWorkspace.closeAllInventoryOverlays(false);
    exitInventoryJewelManagementV49();
  }
  const wasWorkshop = Game.activeTab === 'workshop';
  if (wasWorkshop && resolvedTab !== 'workshop') {
    WorkshopWorkspace.closeConfirmModal(false);
    WorkshopWorkspace.closePickerModal(false);
    closeJewelConfirmModalV49(false);
    InventoryWorkspace.altarReturnContext = null;
  }
  if (resolvedTab === 'workshop') {
    Game.workshopTab = normalizeWorkshopTab(Game.workshopTab);
  }
  const wasBattleTab = Game.activeTab === 'battle';
  Game.activeTab = resolvedTab;
  if (wasBattleTab !== (resolvedTab === 'battle')) {
    StageBridge.v492Shields?.onBoundaryReset?.('stage_exit');
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.v3Session) {
    const sess = ChronicleRuntime.v3Session;
    const validPages = new Set(['battle', 'inventory', 'workshop', 'character', 'grail', 'codex']);
    if (validPages.has(resolvedTab)) {
      sess.locationStack.replaceCurrent({ page: resolvedTab as any });
    }
  }
  if (wasWorkshop || resolvedTab === 'workshop') {
    syncWorkshopTabStyles();
  }
  for (const sec of ALL_MAIN_SECTIONS) {
    const el = document.getElementById('view-' + sec);
    if (el) el.classList.toggle('hidden', sec !== resolvedTab);
  }
  const backBtn = document.getElementById('btnCodexBackToBattle');
  if (backBtn) {
    backBtn.textContent = noActiveHero ? '← 返回篝火创建先驱' : '← 返回征战';
  }
  const dockFooter = document.getElementById('bottomTacticalDock');
  if (dockFooter) {
    dockFooter.setAttribute('data-active-page', resolvedTab);
  }
  if (noActiveHero && resolvedTab !== 'codex' && typeof SanctuaryBuildAndCodex !== 'undefined' && SanctuaryBuildAndexHasSuspended(SanctuaryBuildAndCodex)) {
    restoreCampfireSuspendedFromWiki(SanctuaryBuildAndCodex);
  }
  if (typeof Stage9Runtime !== 'undefined') Stage9Runtime.syncDockActiveTab(resolvedTab);
  document.querySelectorAll('.tab-btn').forEach(btn => {
    const wasHidden = btn.classList.contains('hidden');
    const t = btn.getAttribute('data-tab');
    const active = t === resolvedTab;
    const padCls = btn.id === 'btnTopOpenCodex' ? 'px-2 py-1' : 'px-2 xl:px-2.5 py-1';
    btn.className = (active
      ? `tab-btn pd-tb-btn ${padCls} font-semibold ruin-btn-ember`
      : `tab-btn pd-tb-btn ${padCls} font-semibold ruin-btn` + (t === 'codex' ? ' text-[#d6be8a]' : t === 'grail' ? ' text-amber-200' : '')) + (wasHidden && !active ? ' hidden' : '');
  });
  renderAll({ activeTabOnly: true });
  renderCrossPageDefeatRetryBarV44();
  syncCodexReturnButtonDomV44();
}

export function restartLoopTimer() {
  if (!isTabLeaseActiveForClocks()) {
    if (Game.timerId) {
      clearInterval(Game.timerId);
      Game.timerId = null;
    }
    return;
  }
  void ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now());
  if (typeof Stage8Runtime !== 'undefined') {
    Stage8Runtime.restartAntiThrottleClock();
  }
  if (typeof StageBridge !== 'undefined' && !StageBridge.rafId && !StageBridge.pausedByTabLease) {
    StageBridge.startLoopOnce();
  }
  if (Game.timerId) clearInterval(Game.timerId);
  const bgIntervalMs = Game.speedMult === 5 ? 16 : Game.speedMult === 2 ? 20 : 32;
  Game.timerId = setInterval(() => {
    if (document.hidden || Game.paused || !isTabLeaseActiveForClocks()) return;
    const campModal = document.getElementById('campfireHallModal');
    if (campModal && !campModal.classList.contains('hidden')) return;
    kickPendingOfflineIfIdleV43(Date.now());
    if (typeof StageBridge !== 'undefined' && !StageBridge.rafId && !StageBridge.pausedByTabLease) {
      StageBridge.startLoopOnce();
    }
    const nowMs = nowMonotonicMs();
    const vsyncActive =
      Game.activeTab === 'battle' &&
      typeof StageBridge !== 'undefined' &&
      (typeof StageBridge.isVsyncActivelyDriving === 'function'
        ? StageBridge.isVsyncActivelyDriving(nowMs)
        : StageBridge.tier !== 'text_gothic');
    if (vsyncActive) return;

    const tickBefore = Game.combat?.tick ?? 0;
    let alpha = 0;
    if (typeof Stage8Runtime !== 'undefined' && typeof Stage8Runtime.stepFromVsync === 'function') {
      alpha = Stage8Runtime.stepFromVsync(nowMs);
    } else {
      const steps = Game.speedMult === 5 ? 2 : 1;
      for (let i = 0; i < steps; i++) stepSingleTick();
    }
    // 保持时钟同步，但结算积压且战斗未推进时不重复合成同一帧。
    const advanced = (Game.combat?.tick ?? 0) !== tickBefore;
    if (!advanced && isOnlineWaveQueueFullV42()) return;
    if (typeof StageBridge !== 'undefined') {
      StageBridge.frameDtSec = bgIntervalMs / 1000;
      StageBridge.smoothTimeSec = (StageBridge.smoothTimeSec || 0) + StageBridge.frameDtSec;
    }
    if (advanced) {
      if (StageBridge.powerSaveMode) {
        requestPassiveUiChannelV49('hud');
        if (Game.activeTab === 'battle') requestPassiveUiChannelV49('battleDynamic');
      } else {
        const lastDomMs = (Game as any)._lastBgHudSyncMsV43 || 0;
        if (nowMs - lastDomMs >= (Game.activeTab === 'battle' ? 100 : 200)) {
          (Game as any)._lastBgHudSyncMsV43 = nowMs;
          renderHud(true);
          if (Game.activeTab === 'battle') renderBattleDynamic(true);
        }
      }
    }
    if (Game.activeTab === 'battle' && typeof StageBridge !== 'undefined' && StageBridge.tier !== 'text_gothic') {
      StageBridge.paintBattleFrameIfDue(alpha, nowMs);
    }
  }, bgIntervalMs);
}

export function bindAllEvents() {
  setTabLeaseRestartClockHook(restartLoopTimer);
  bindOnlineWaveFlushSchedulerV43((flushNow) => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) flushNow();
    });
    return () => {
      cancelled = true;
    };
  });
  if (typeof document !== 'undefined' && !(document as any)._v43WaveFlushVisibilityBound) {
    (document as any)._v43WaveFlushVisibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushCoalescedOnlineWavesNowV43();
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => flushCoalescedOnlineWavesNowV43());
    }
  }
  // 主导航切换 + 顶栏右侧独立【📖 圣典】按钮唤醒（防止 btnTopOpenCodex 冒泡回 mainTabNav 导致切不回征战页）
  document.getElementById('mainTabNav').addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('.tab-btn');
    if (!btn || btn.id === 'btnTopOpenCodex') return;
    const nextTab = btn.getAttribute('data-tab');
    if (nextTab === 'codex') clearCodexContextStackV44();
    switchMainTab(nextTab);
  });
  const btnTopCodex = document.getElementById('btnTopOpenCodex');
  if (btnTopCodex) {
    btnTopCodex.addEventListener('click', e => {
      e.stopPropagation();
      const campEl = document.getElementById('campfireHallModal');
      if (campEl && !campEl.classList.contains('hidden') && typeof SanctuaryBuildAndCodex !== 'undefined') {
        SanctuaryBuildAndCodex.closeCampfireHall(true);
        clearCodexContextStackV44();
        switchMainTab('codex');
        return;
      }
      if (Game.activeTab === 'codex') {
        if (hasPendingCodexContextReturnV44()) {
          if (!restoreCodexOriginContextV44()) switchMainTab('battle');
        } else {
          switchMainTab('battle');
        }
      } else {
        clearCodexContextStackV44();
        switchMainTab('codex');
      }
    });
  }

  // 顶部栏控制
  document.getElementById('btnTogglePause').addEventListener('click', e => {
    flushCoalescedOnlineWavesNowV43();
    Game.paused = !Game.paused;
    (e.currentTarget as HTMLElement).textContent = Game.paused ? '▶ 继续' : '暂停';
    markActiveUiInteractionV49();
    showToast(Game.paused ? '战斗已暂停' : '战斗已继续', 'info');
  });

  const applyPowerSave = (enabled: boolean, persist = false) => {
    StageBridge.setPowerSaveModeV49(enabled);
    markActiveUiInteractionV49();
    if (!enabled) {
      renderHud();
      if (Game.activeTab === 'battle') {
        renderBattleDynamic();
        renderCombatLogs();
      }
    }
    if (persist) {
      try { localStorage.setItem('pd_power_save', StageBridge.powerSaveMode ? '1' : '0'); }
      catch { showToast('浏览器无法保存设置，刷新后需重新选择。', 'info'); }
    }
  };
  try { applyPowerSave(localStorage.getItem('pd_power_save') === '1', false); } catch { applyPowerSave(false, false); }
  const powerBtn = document.getElementById('btnTogglePowerSave');
  if (powerBtn) {
    powerBtn.addEventListener('click', () => {
      applyPowerSave(!StageBridge.powerSaveMode, true);
    });
  }
  const resumeStageBtn = document.getElementById('btnResumeStageFromPowerSave');
  if (resumeStageBtn) {
    resumeStageBtn.addEventListener('click', () => {
      if (StageBridge.powerSaveMode) applyPowerSave(false, true);
    });
  }

  document.getElementById('btnCycleSpeed').addEventListener('click', e => {
    Game.speedMult = Game.speedMult === 1 ? 2 : Game.speedMult === 2 ? 5 : 1;
    const btn = e.currentTarget as HTMLElement;
    btn.textContent = `${Game.speedMult}x`;
    btn.title = `快捷键 S：当前 ${Game.speedMult}x 挂机倍速（点击循环切换 1x / 2x / 5x）`;
    restartLoopTimer();
  });

  document.getElementById('btnOfflineSim').addEventListener('click', () => {
    closeTopHeaderDrawers();
    simulateOfflineTwoHours();
  });
  document.getElementById('btnCloseOfflineModal').addEventListener('click', () => {
    document.getElementById('offlineModal').classList.add('hidden');
  });
  const offModalEl = document.getElementById('offlineModal');
  if (offModalEl) {
    offModalEl.addEventListener('click', e => {
      if ((e.target as HTMLElement) === offModalEl) offModalEl.classList.add('hidden');
    });
  }

  // v81 移动端专属分段子页签路由（仅控制 .mob-pane-hidden，PC >=768px 完全不受影响）
  const bindMobileSegmentedBar = (
    barId: string,
    btnAttr: string,
    paneAttr: string,
    onAfterSwitch?: (tabKey: string) => void
  ) => {
    const barEl = document.getElementById(barId);
    if (!barEl) return;
    barEl.addEventListener('click', ev => {
      const tBtn = (ev.target as HTMLElement).closest(`[${btnAttr}]`) as HTMLElement | null;
      if (!tBtn) return;
      const chosen = tBtn.getAttribute(btnAttr) || '';
      barEl.querySelectorAll(`[${btnAttr}]`).forEach(b => {
        const isAct = b.getAttribute(btnAttr) === chosen;
        b.className = isAct ? 'ruin-btn-ember py-2 text-xs font-semibold' : 'ruin-btn py-2 text-xs font-semibold';
      });
      document.querySelectorAll(`[${paneAttr}]`).forEach(p => {
        p.classList.toggle('mob-pane-hidden', p.getAttribute(paneAttr) !== chosen);
      });
      if (onAfterSwitch) onAfterSwitch(chosen);
    });
  };

  // `mobCharSubTabBar` decoupled from mobile-only segmented helper per 13_CHARACTER_REFACTOR.md §7 (unified desktop+mobile 4-tab controller in codexAndBuildController)
  bindMobileSegmentedBar('mobBattleDetailSubTabBar', 'data-mob-bdet-tab', 'data-mob-bdet-pane', (chosen) => {
    const rightCol = document.querySelector('[data-mob-bdet-right]');
    if (rightCol) rightCol.classList.toggle('mob-bdet-right-hidden', chosen === 'allies');
  });
  document.querySelector('[data-mob-bdet-right]')?.classList.add('mob-bdet-right-hidden');

  document.getElementById('btnCycleRenderTier').addEventListener('click', () => StageBridge.cycleTier());
  window.addEventListener('resize', () => StageBridge.resizeCanvas());
  document.getElementById('btnToggleAudio').addEventListener('click', e => {
    SoundFx.enabled = !SoundFx.enabled;
    if (SoundFx.enabled) {
      SoundFx.highRuneDrop();
      if (SoundFx.droneEnabled) SoundFx.setAmbientDrone(true);
    } else {
      SoundFx.setAmbientDrone(false);
    }
    (e.currentTarget as HTMLElement).textContent = `音效: ${SoundFx.enabled ? '开' : '关'}`;
  });

  // 战场与肉鸽地图交互
  document.getElementById('roguelikeMapGrid').addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('.map-node-btn');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-node-idx'));
    Game.currentNodeIndex = idx;
    const node = Game.mapNodes[idx];
    if (node.type === 'camp') {
      extractBagToStash(false);
    }
    spawnWaveForCurrentNode();
    renderAll();
  });

  document.getElementById('btnExtractToStash').addEventListener('click', () => { if (getRegisteredV41SessionForHostV4()) { depositAllUnlockedToV41StashFromHostV4(); renderAll(); } else { extractBagToStash(false); } });
  const btnBattleAutoEq = document.getElementById('btnBattleQuickAutoEquip');
  if (btnBattleAutoEq) {
    btnBattleAutoEq.addEventListener('click', () => {
      const v41 = getRegisteredV41SessionForHostV4();
      if (v41) {
        void autoEquipBestFromV41BagSmart(v41).then(() => {
          renderV41MainInventoryWorkspace(v41);
          renderAll();
        });
      } else {
        autoEquipHigherIlvlFromBag();
      }
    });
  }
  document.getElementById('btnSpawnPhantom').addEventListener('click', () => summonPhantomFromCode(''));
  document.getElementById('btnNewExpedition').addEventListener('click', () => {
    buildExpeditionMap();
    showToast('已刷新新一轮恐怖地带远征路线', 'info');
    renderAll();
  });

  const tacSkillStripEl = document.getElementById('tacticalActiveSkillStrip');
  if (tacSkillStripEl) {
    let lastTacPointerTs = 0;
    const handleTacAction = (e: Event, isPointerDown: boolean) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      const skBtn = target.closest('[data-manual-skill]');
      const oskBtn = target.closest('[data-manual-oskill]');
      const dashBtn = target.closest('[data-tactical-dash]');
      if (!skBtn && !oskBtn && !dashBtn) return;
      const now = Date.now();
      if (!isPointerDown && now - lastTacPointerTs < 320) return;
      if (isPointerDown) {
        lastTacPointerTs = now;
        e.preventDefault();
      }
      if (skBtn) {
        if (skBtn.getAttribute('data-slot-locked') === '1') {
          showToast(skBtn.getAttribute('title') || '该主修技能槽尚未满足解锁点数', 'warn');
          return;
        }
        const skKind = skBtn.getAttribute('data-manual-skill');
        if (skKind) {
          queueManualHeroSkill(skKind);
          if (!Game.paused && typeof Stage8Runtime !== 'undefined') {
            Stage8Runtime._vsyncAccumMs = Math.max(Stage8Runtime._vsyncAccumMs || 0, 40);
          }
          renderBattleDynamic();
        }
        return;
      }
      if (oskBtn) {
        SanctuaryBuildAndCodex.triggerFifthSlotOskillManual();
        renderBattleDynamic();
        return;
      }
      if (dashBtn) {
        triggerTacticalManeuver();
        renderBattleDynamic();
      }
    };
    tacSkillStripEl.addEventListener('pointerdown', (e: Event) => handleTacAction(e, true));
    tacSkillStripEl.addEventListener('click', (e: Event) => handleTacAction(e, false));
  }
  document.getElementById('btnDrinkRejuv').addEventListener('click', () => { drinkBeltPotion('hero', 'rejuv'); renderBattleDynamic(); });
  document.getElementById('btnDrinkHeal').addEventListener('click', () => { drinkBeltPotion('hero', 'heal'); renderBattleDynamic(); });
  document.getElementById('btnDrinkMana').addEventListener('click', () => { drinkBeltPotion('hero', 'mana'); renderBattleDynamic(); });
  document.getElementById('btnFeedMerc').addEventListener('click', () => {
    if (Game.combat?.merc && Game.combat.merc.hp <= 0) reviveMercenaryWithGold();
    else { drinkBeltPotion('merc', 'rejuv'); renderBattleDynamic(); }
  });
  const btnQuickBuyMercEl = document.getElementById('btnQuickBuybackMerc');
  if (btnQuickBuyMercEl) {
    btnQuickBuyMercEl.addEventListener('click', () => { reviveMercenaryWithGold(); });
  }
  document.getElementById('btnRefillBelt').addEventListener('click', () => {
    if (beltInBattle() || !tryFreeRefillBeltAtCampUi()) {
      showToast('交战或野外探索中无法免费补药，请返回营地（D0）整备补给', 'warn');
      return;
    }
    showToast('腰带药水已补满', 'info');
    renderBattleDynamic();
  });
  document.getElementById('btnClearLog').addEventListener('click', () => {
    Game.combat.logs = [];
    renderCombatLogs();
  });
  document.getElementById('battleGambitQuickBar')?.addEventListener('click', (e) => {
    const pBtn = (e.target as HTMLElement | null)?.closest('[data-gambit-preset]') as HTMLElement | null;
    if (!pBtn) return;
    const mode = (pBtn.getAttribute('data-gambit-preset') || 'balanced') as 'speed' | 'balanced' | 'survival';
    const sl = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    if (sl) sl.gambitPreset = mode;
    (Game as any).gambitPreset = mode;
    const lw = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.v4Session?.getLiveWorld?.() : null;
    if (lw) lw.gambitPreset = mode;
    const pri = sl?.primaryMastery || 'storm_sorcery';
    const isHc = sl?.realm === 'hardcore';
    Game.gambits = buildDefaultGambitsForMastery(pri, isHc, mode);
    if (sl) sl.gambits = Game.gambits;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    const labelZh = mode === 'speed' ? '⚡ 速刷清场' : mode === 'survival' ? '🛡 稳健保命' : '⚖ 均衡推进';
    showToast(`已切换自动战术姿态为【${labelZh}】`, 'gold');
    renderBattleDynamic();
    renderGambitAndAtlasView();
  });
  const btnQuickFlt = document.getElementById('btnQuickToggleLootFilter');
  if (btnQuickFlt) {
    btnQuickFlt.addEventListener('click', () => {
      const nextOn = !Game.filter.salvageMagic;
      Game.filter.ignoreWhite = true;
      Game.filter.salvageMagic = nextOn;
      syncLootFilterControlsUI();
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
      showToast(
        nextOn
          ? '已开启【魔法蓝装现场秒拆】：0~1孔灰白底材与魔法蓝装自动拆为金币与粉尘（≥2孔合法符语底材自动入库）'
          : '已关闭魔法蓝装秒拆（0~1孔灰白底材仍保持自动分解，≥2孔符语底材继续自动入库）',
        nextOn ? 'gold' : 'info',
      );
    });
  }
  const btnBulkRune = document.getElementById('btnBulkCombineRunes');
  if (btnBulkRune) {
    btnBulkRune.addEventListener('click', () => {
      if (getRegisteredV41SessionForHostV4()) return;
      bulkCombineRunesWithReserve(2);
    });
  }

  // 装备与仓库视图交互
  document.getElementById('btnSwapWeaponSet').addEventListener('click', () => {
    if (getRegisteredV41SessionForHostV4()) return;
    swapHeroWeaponSet();
  });
  document.getElementById('hudCurrencyStrip').addEventListener('click', e => {
    if ((e.target as HTMLElement).closest('[data-goto-gamble]')) {
      e.stopPropagation();
      if (Game.activeTab === 'workshop') {
        WorkshopWorkspace.switchWorkshopTab('gamble');
      } else {
        Game.workshopTab = 'gamble';
        syncWorkshopTabStyles();
        switchMainTab('workshop');
      }
    }
  });
  document.getElementById('chkSunderCharm').addEventListener('change', e => {
    if (typeof Stage6Runtime !== 'undefined') {
      if ((e.target as HTMLInputElement).checked) {
        if (!Stage6Runtime.tryActivateSunderFromOwned()) {
          (e.target as HTMLInputElement).checked = false;
          Game.sunderEnabled = false;
          showToast('尚未持有【破免超大护身符】！通关噩梦晋升至【地狱难度】讨伐精英或恐怖地带即可真实掉落破免板', 'warn');
          return;
        }
      } else {
        Stage6Runtime.deactivatePlacedSunderToReserve();
      }
    }
    Game.sunderEnabled = (e.target as HTMLInputElement).checked;
    showToast(Game.sunderEnabled ? '已置入【破空裂隙】：怪物免疫锁 95%，自身抗性 -72%' : '已将破免大板移回备用护身符匣', 'info');
    renderAll();
  });
  document.getElementById('chkFilterWhite').addEventListener('change', e => { Game.filter.ignoreWhite = (e.target as HTMLInputElement).checked; syncLootFilterControlsUI(); if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave(); });
  document.getElementById('chkFilterMagic').addEventListener('change', e => { Game.filter.salvageMagic = (e.target as HTMLInputElement).checked; syncLootFilterControlsUI(); if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave(); });
  document.getElementById('chkFilterRare').addEventListener('change', e => { Game.filter.salvageLowRare = (e.target as HTMLInputElement).checked; syncLootFilterControlsUI(); if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave(); });
  document.getElementById('chkAutoStashValuableBases')?.addEventListener('change', e => { (Game.filter as any).autoStashValuableBases = (e.target as HTMLInputElement).checked; syncLootFilterControlsUI(); if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave(); });

  // 顶栏规则弹层
  document.getElementById('btnOpenInvRulesModal')?.addEventListener('click', e => {
    InventoryWorkspace.openRulesModal(e.currentTarget as HTMLElement);
  });
  document.getElementById('btnCloseInvRulesModal')?.addEventListener('click', () => {
    document.getElementById('invRulesSheetModal')?.classList.add('hidden');
    InventoryWorkspace.restoreOverlayFocus();
  });
  document.getElementById('invRulesSheetModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) {
      document.getElementById('invRulesSheetModal')?.classList.add('hidden');
      InventoryWorkspace.restoreOverlayFocus();
    }
  });


  // v46：渐进极简/专家全显切换、主战场折叠详单、双轨古路点直传、角色页 Gambit 预设与圣典返回绑定
  if (typeof ProgressiveUiRuntime !== 'undefined') ProgressiveUiRuntime.init();

  const btnCleanUi = document.getElementById('btnToggleUiCleanMode');
  if (btnCleanUi) {
    btnCleanUi.addEventListener('click', () => {
      if (typeof ProgressiveUiRuntime !== 'undefined') ProgressiveUiRuntime.toggleMode();
    });
  }

  // v70 PC 护眼三档字号一键切换按钮
  const btnFontScale = document.getElementById('btnCycleFontScale');
  if (btnFontScale) {
    btnFontScale.addEventListener('click', () => {
      if (typeof ProgressiveUiRuntime !== 'undefined') ProgressiveUiRuntime.cycleFontScale();
    });
  }

  // v70 8-Bit 纸娃娃神装异象动效开关与悬停/点击单独聚光预览（角色神龛 + 行囊穿戴栏双处委托）
  const btnPdAnim = document.getElementById('btnToggle8BitPaperDollAnim');
  if (btnPdAnim) {
    btnPdAnim.addEventListener('click', () => {
      StageBridge.paperDoll8BitAnimEnabled = StageBridge.paperDoll8BitAnimEnabled === false;
      btnPdAnim.textContent = StageBridge.paperDoll8BitAnimEnabled ? '✨ 动效: 开' : '⏸ 动效: 停';
      StageBridge.renderHero8BitPaperDollCanvases();
    });
  }
  const triggerPoseAction = () => {
    if (typeof StageBridge !== 'undefined' && typeof StageBridge.triggerPaperDollPosePreview === 'function') {
      StageBridge.triggerPaperDollPosePreview();
    }
  };
  const btnPdPose = document.getElementById('btnTrigger8BitPosePreview');
  if (btnPdPose) btnPdPose.addEventListener('click', triggerPoseAction);
  const charPdCvs = document.getElementById('charHero8BitShrineCanvas');
  if (charPdCvs) charPdCvs.addEventListener('click', triggerPoseAction);
  const invPdCvs = document.getElementById('invHero8BitPaperDollCanvas');
  if (invPdCvs) invPdCvs.addEventListener('click', triggerPoseAction);
  const bindRelicFxChipPreview = (containerId: string) => {
    const box = document.getElementById(containerId);
    if (!box) return;
    box.addEventListener('mouseover', (e: any) => {
      const chip = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-relic-fx-id]') : null;
      if (chip) {
        const fxId = chip.getAttribute('data-relic-fx-id') || '';
        if (StageBridge.highlightedRelicFxId !== fxId) {
          StageBridge.highlightedRelicFxId = fxId;
          StageBridge.renderHero8BitPaperDollCanvases();
        }
      }
    });
    box.addEventListener('mouseleave', () => {
      if (StageBridge.highlightedRelicFxId) {
        StageBridge.highlightedRelicFxId = '';
        StageBridge.renderHero8BitPaperDollCanvases();
      }
    });
    box.addEventListener('click', (e: any) => {
      const chip = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-relic-fx-id]') : null;
      if (chip) {
        const fxId = chip.getAttribute('data-relic-fx-id') || '';
        StageBridge.highlightedRelicFxId = (StageBridge.highlightedRelicFxId === fxId) ? '' : fxId;
        StageBridge.renderHero8BitPaperDollCanvases();
        if (Game.activeTab === 'character') SanctuaryBuildAndCodex.renderCharacterSheetView();
        else if (Game.activeTab === 'inventory') renderInventoryView();
      }
    });
  };
  bindRelicFxChipPreview('charHero8BitFxChips');
  bindRelicFxChipPreview('invHero8BitFxChips');

  // v48：主战场随从胶囊展开抽屉 + 行囊随从快切委托
  const btnCompactMerc = document.getElementById('compactMercHpPill');
  if (btnCompactMerc) {
    btnCompactMerc.addEventListener('click', () => {
      const mDrw = document.getElementById('compactMercQuickDrawer');
      if (!mDrw) return;
      mDrw.classList.toggle('hidden');
      renderBattleDynamic();
    });
  }
  const handleMercQuickAction = (e: MouseEvent) => {
    const mtBtn = (e.target as HTMLElement).closest('[data-merc-type]');
    if (mtBtn) {
      switchMercenaryContract(mtBtn.getAttribute('data-merc-type'));
      return;
    }
    const ab = (e.target as HTMLElement).closest('.merc-aura-btn');
    if (ab) {
      Game.mercAura = ab.getAttribute('data-merc-aura');
      const spec = getActiveMercSpec();
      const stObj = spec.stances.find((s: readonly string[]) => s[0] === Game.mercAura) || spec.stances[0];
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        const sl = ChronicleRuntime.getActiveSlot();
        if (sl) sl.mercAura = Game.mercAura;
        ChronicleRuntime.syncLedgerScopesAndSave();
      }
      showToast(`【${spec.shortTab}】已切换姿态为「${stObj[1]}」：${stObj[2]}`, 'gold');
      renderAll();
      return;
    }
    if ((e.target as HTMLElement).closest('[data-merc-buyback]')) {
      reviveMercenaryWithGold();
      return;
    }
    const eqJump = (e.target as HTMLElement).closest('[data-merc-goto-equip]');
    if (eqJump) {
      const uidVal = eqJump.getAttribute('data-merc-goto-equip');
      if (focusV41MercenaryInventoryPane(uidVal)) return;
      if (uidVal) Game.selectedItemUid = uidVal;
      InventoryWorkspace.leftActor = 'merc';
      InventoryWorkspace.syncPaneToSelectedItemIfExternal();
      switchMainTab('inventory');
    }
  };
  const mercQDrawerEl = document.getElementById('compactMercQuickDrawer');
  if (mercQDrawerEl) mercQDrawerEl.addEventListener('click', handleMercQuickAction);
  const invMercBarEl = document.getElementById('invMercQuickSwitchBar');
  if (invMercBarEl) invMercBarEl.addEventListener('click', handleMercQuickAction);

  const btnBattleDrawer = document.getElementById('btnToggleBattleDetailsDrawer');
  if (btnBattleDrawer) {
    btnBattleDrawer.addEventListener('click', () => {
      const drw = document.getElementById('battleDetailsDrawer');
      if (!drw) return;
      const willOpen = drw.classList.contains('hidden');
      if (typeof StageBridge !== 'undefined' && StageBridge.tier !== 'text_gothic') {
        StageBridge._manualBattleDrawerOpen = willOpen;
      }
      drw.classList.toggle('hidden', !willOpen);
      btnBattleDrawer.textContent = willOpen ? '收起详单 ▴' : '详单与日志 ▾';
      if (willOpen) {
        renderBattleDynamic();
        renderCombatLogs();
      }
    });
  }

  const trackBar = document.getElementById('battleTrackModeBar');
  if (trackBar) {
    bindInteractivePressGuardV43(trackBar);
    trackBar.addEventListener('click', e => {
      const target = resolveInteractiveTargetV43(trackBar, e);
      const mBtn = target?.closest?.('[data-track-mode]');
      if (!mBtn || typeof ChronicleRuntime === 'undefined') return;
      const mode = mBtn.getAttribute('data-track-mode');
      if (mode === 'waypoint') {
        const sl = ChronicleRuntime.getActiveSlot?.();
        const wpUi = getWaypointUiStateV42();
        if (sl?.battleTrackMode === 'waypoint') {
          wpUi.previewPanelOpen = false;
        } else {
          // 06 §1: 浏览不改变战斗；从远征切入先打开只读预览面板，待玩家确认切图后再切换。
          wpUi.previewPanelOpen = true;
        }
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
        return;
      }
      closeWaypointPreviewPanelV42();
      const sl = ChronicleRuntime.getActiveSlot?.();
      if (sl?.battleTrackMode === 'waypoint') {
        ChronicleRuntime.setBattleTrackMode('expedition');
      } else {
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
      }
    });
  }

  const restoreWaypointTriggerFocus = (sel: string | null) => {
    if (!sel) return;
    const panel = document.getElementById('waypointDirectPanel');
    const el = panel?.querySelector<HTMLElement>(sel);
    el?.focus?.();
  };

  const wpDirectPanel = document.getElementById('waypointDirectPanel');
  if (wpDirectPanel) {
    bindInteractivePressGuardV43(wpDirectPanel);
    wpDirectPanel.addEventListener('click', e => {
      const target = resolveInteractiveTargetV43(wpDirectPanel, e);
      if (!target || typeof target.closest !== 'function') return;
      beginInteractiveActionCommitV43(wpDirectPanel);
      const actBtn = target.closest('[data-wp-act-tab]');
      if (actBtn && typeof ChronicleRuntime !== 'undefined') {
        setWaypointBrowsingActV42(Number(actBtn.getAttribute('data-wp-act-tab') || 1));
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
        return;
      }
      const prevBtn = target.closest('[data-wp-preview]');
      if (prevBtn && typeof ChronicleRuntime !== 'undefined') {
        const wpId = prevBtn.getAttribute('data-wp-preview') || '';
        selectWaypointPreviewCardV42(wpId, null);
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
        return;
      }
      const reqBtn = target.closest('[data-wp-request-go]');
      if (reqBtn && typeof ChronicleRuntime !== 'undefined') {
        const wpId = reqBtn.getAttribute('data-wp-request-go') || '';
        const sl = ChronicleRuntime.getActiveSlot?.();
        const diffSpec = ensureSlotDifficultyFields(sl);
        const oath = ChronicleRuntime.getActiveHellTormentSpec?.(sl);
        openWaypointSwitchConfirmV42(wpId, diffSpec.id, oath?.tier ?? 0);
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
        wpDirectPanel.querySelector<HTMLElement>('[data-wp-confirm-go], [data-wp-cancel-go]')?.focus?.();
        return;
      }
      const cancelBtn = target.closest('[data-wp-cancel-go]');
      if (cancelBtn && typeof ChronicleRuntime !== 'undefined') {
        const sel = cancelWaypointSwitchConfirmV42();
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
        restoreWaypointTriggerFocus(sel);
        return;
      }
      const confirmBtn = target.closest('[data-wp-confirm-go]');
      if (confirmBtn && typeof ChronicleRuntime !== 'undefined') {
        const sl = ChronicleRuntime.getActiveSlot?.();
        const diffSpec = ensureSlotDifficultyFields(sl);
        const oath = ChronicleRuntime.getActiveHellTormentSpec?.(sl);
        const wpUi = getWaypointUiStateV42();
        const prevPreviewOpen = wpUi.previewPanelOpen;
        const check = validateWaypointSwitchCommitV42({
          sl,
          draft: wpUi.confirmDraft,
          currentDifficulty: diffSpec.id,
          currentTormentTier: oath?.tier ?? 0,
          activeSpecialEncounter: typeof Stage7Runtime !== 'undefined' ? Stage7Runtime.activeSpecialEncounter : null,
        });
        const sel = cancelWaypointSwitchConfirmV42();
        if (!check.ok || !check.waypointId) {
          showToast(check.reason || '当前无法切换至目标古路点。', 'warn');
          ChronicleRuntime.renderExpeditionAndSlotsUI?.();
          restoreWaypointTriggerFocus(sel);
          return;
        }
        selectWaypointPreviewCardV42(check.waypointId, wpUi.highlightedMiCatalogId);
        closeWaypointPreviewPanelV42();
        const switched = ChronicleRuntime.selectDirectWaypoint(check.waypointId);
        if (!switched) {
          wpUi.previewPanelOpen = prevPreviewOpen;
          ChronicleRuntime.renderExpeditionAndSlotsUI?.();
          restoreWaypointTriggerFocus(sel);
        }
        return;
      }
      if (target.closest('[data-wp-close-preview]') && typeof ChronicleRuntime !== 'undefined') {
        closeWaypointPreviewPanelV42();
        ChronicleRuntime.renderExpeditionAndSlotsUI?.();
        return;
      }
      if (target.closest('[data-wp-return-codex]')) {
        const ctx = consumeCodexReturnContextV42();
        switchMainTab('codex');
        if (ctx) {
          SanctuaryBuildAndCodex.codexTab = ctx.codexTab;
          SanctuaryBuildAndCodex.codexQuery = ctx.globalQuery;
          const gInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
          if (gInp) gInp.value = ctx.globalQuery;
          const secEl = document.getElementById('selV41CodexSection') as HTMLSelectElement | null;
          const masEl = document.getElementById('selV41CodexMastery') as HTMLSelectElement | null;
          const abEl = document.getElementById('selV41CodexActionBase') as HTMLSelectElement | null;
          const kwEl = document.getElementById('inpV41CodexKeyword') as HTMLInputElement | null;
          if (secEl) secEl.value = ctx.section;
          if (masEl) masEl.value = ctx.mastery;
          if (abEl) abEl.value = ctx.actionBase;
          if (kwEl) kwEl.value = ctx.keyword;
          SanctuaryBuildAndCodex.renderCodexView?.(true);
          renderV41GrailAndCodexDom();
          const retCard = document.querySelector<HTMLElement>(`[data-codex-locate-mi="${ctx.miCatalogId}"]`);
          retCard?.focus?.();
        }
        return;
      }
      if (target.closest('[data-toggle-tz-follow]') && typeof ChronicleRuntime !== 'undefined') {
        ChronicleRuntime.toggleAutoFollowTzWaypoint();
        return;
      }
      if (target.closest('[data-open-cow-level]') && typeof Stage7Runtime !== 'undefined') {
        Stage7Runtime.openSecretCowLevel();
      }
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && getWaypointUiStateV42().confirmDraft) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const sel = cancelWaypointSwitchConfirmV42();
      if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.renderExpeditionAndSlotsUI?.();
      restoreWaypointTriggerFocus(sel);
    }
  });

  const handleCodexLocateMiClick = (e: Event, sourcePane: 'catalog_search' | 'global_search') => {
    const locBtn = (e.target as HTMLElement)?.closest('[data-codex-locate-mi]');
    if (!locBtn) return;
    const miId = locBtn.getAttribute('data-codex-locate-mi') || '';
    const gInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
    const secEl = document.getElementById('selV41CodexSection') as HTMLSelectElement | null;
    const masEl = document.getElementById('selV41CodexMastery') as HTMLSelectElement | null;
    const abEl = document.getElementById('selV41CodexActionBase') as HTMLSelectElement | null;
    const kwEl = document.getElementById('inpV41CodexKeyword') as HTMLInputElement | null;
    const res = openWaypointPreviewFromCodexV42(miId, {
      sourcePane,
      codexTab: SanctuaryBuildAndCodex.codexTab || (sourcePane === 'catalog_search' ? 'catalog_search' : 'walkthrough'),
      globalQuery: gInp?.value || SanctuaryBuildAndCodex.codexQuery || '',
      section: secEl?.value || 'all',
      mastery: masEl?.value || '',
      actionBase: abEl?.value || 'all',
      keyword: kwEl?.value || '',
      miCatalogId: miId,
    });
    if (!res.ok) {
      showToast('未找到该特绿的路点绑定信息。', 'warn');
      return;
    }
    switchMainTab('battle');
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.renderExpeditionAndSlotsUI?.();
    document.getElementById('waypointDirectPanel')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  };
  document.getElementById('codexContentContainer')?.addEventListener('click', e => handleCodexLocateMiClick(e, 'global_search'));
  document.getElementById('v41CodexResultsGrid')?.addEventListener('click', e => handleCodexLocateMiClick(e, 'catalog_search'));

  const btnCharGambitDrawer = document.getElementById('btnToggleCharGambitDrawer');
  if (btnCharGambitDrawer) {
    btnCharGambitDrawer.addEventListener('click', () => {
      const gDrw = document.getElementById('charGambitRulesDrawer');
      if (!gDrw) return;
      const openNow = gDrw.classList.contains('hidden');
      gDrw.classList.toggle('hidden', !openNow);
      btnCharGambitDrawer.textContent = openNow ? '收起规则链 ▴' : '自定义规则链 ▾';
      if (openNow) renderGambitAndAtlasView();
    });
  }

  const gambitPresetGrp = document.getElementById('gambitPresetBtnGroup');
  if (gambitPresetGrp) {
    gambitPresetGrp.addEventListener('click', e => {
      const pBtn = (e.target as HTMLElement)?.closest('[data-gambit-preset]');
      if (!pBtn) return;
      const rawPreset = pBtn.getAttribute('data-gambit-preset') || 'balanced';
      const preset = (rawPreset === 'speed' || rawPreset === 'survival') ? rawPreset : 'balanced';
      const spec = applyGambitPresetMode(preset);
      showToast(`已切换 Gambit 战术 AI 为【${spec.label}】(${spec.shortBadge})！`, 'gold');
      pushLog(`⚙ Gambit 战术姿态切换 → 【${spec.label}】：${spec.desc}`, 'text-amber-200 font-semibold');
      renderGambitAndAtlasView();
    });
  }

  const btnCodexBack = document.getElementById('btnCodexBackToBattle');
  if (btnCodexBack) {
    btnCodexBack.addEventListener('click', () => {
      const stack = (Game as any)._crossPageOriginStack;
      if (Array.isArray(stack) && stack.length > 0) {
        document.getElementById('btnCodexCrossPageReturn')?.click();
        return;
      }
      switchMainTab('battle');
    });
  }

  // v47：角色重命名弹窗、角色面板改名按钮与全局多维名册排序绑定
  const btnRenameActive = document.getElementById('btnRenameActiveHero');
  if (btnRenameActive) {
    btnRenameActive.addEventListener('click', () => {
      if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.openRenameSlotModal(ChronicleRuntime.activeSlotId);
    });
  }
  const btnConfirmRen = document.getElementById('btnConfirmRenameHero');
  if (btnConfirmRen) {
    btnConfirmRen.addEventListener('click', () => {
      if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.renamingSlotId) return;
      const inp = document.querySelector<HTMLInputElement>('#inpRenameHeroValue');
      ChronicleRuntime.renameCharacterSlot(ChronicleRuntime.renamingSlotId, inp ? inp.value : '');
    });
  }
  const closeRenFn = () => {
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.closeRenameSlotModal();
  };
  const btnCancelRen = document.getElementById('btnCancelRenameHero');
  if (btnCancelRen) btnCancelRen.addEventListener('click', closeRenFn);
  const btnCloseRenX = document.getElementById('btnCloseRenameHeroX');
  if (btnCloseRenX) btnCloseRenX.addEventListener('click', closeRenFn);
  const renModalEl = document.getElementById('renameHeroModal');
  if (renModalEl) {
    renModalEl.addEventListener('click', e => {
      if ((e.target as HTMLElement) === renModalEl) closeRenFn();
    });
  }
  const inpRenVal = document.querySelector<HTMLInputElement>('#inpRenameHeroValue');
  if (inpRenVal) {
    inpRenVal.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.renamingSlotId) {
          ChronicleRuntime.renameCharacterSlot(ChronicleRuntime.renamingSlotId, inpRenVal.value);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRenFn();
      }
    });
  }
  const renTagBar = document.getElementById('renameQuickTagBar');
  if (renTagBar) {
    renTagBar.addEventListener('click', e => {
      const tBtn = (e.target as HTMLElement).closest('[data-rename-tag]');
      if (!tBtn || typeof ChronicleRuntime === 'undefined') return;
      const inp = document.querySelector<HTMLInputElement>('#inpRenameHeroValue');
      if (!inp) return;
      const act = tBtn.getAttribute('data-rename-tag');
      const sl = ChronicleRuntime.slots.find((s: { slotId: string }) => s.slotId === ChronicleRuntime.renamingSlotId) || ChronicleRuntime.getActiveSlot();
      let cur = String(inp.value || '').trim();
      const stripped = cur.replace(/^\[(开荒|速刷|红门)\]\s*/, '');
      if (act === 'random_lore') {
        inp.value = ChronicleRuntime.rollLoreNameForMastery(sl ? sl.primaryMastery : 'storm_sorcery');
      } else if (act === 'prefix_pioneer') {
        inp.value = `[开荒] ${stripped}`.slice(0, 18);
      } else if (act === 'prefix_mf') {
        inp.value = `[速刷] ${stripped}`.slice(0, 18);
      } else if (act === 'prefix_uber') {
        inp.value = `[红门] ${stripped}`.slice(0, 18);
      } else if (act === 'strip_tag') {
        inp.value = stripped;
      }
      inp.focus();
    });
  }
  document.addEventListener('click', e => {
    const sortBtn = (e.target as HTMLElement).closest('[data-roster-sort]');
    if (sortBtn && typeof ChronicleRuntime !== 'undefined') {
      ChronicleRuntime.sortCharacterSlots(sortBtn.getAttribute('data-roster-sort'));
    }
  });

  document.getElementById('workshopSubNav')?.addEventListener('click', e => {
    WorkshopWorkspace.handleSubNavClick(e);
  });

  const persistActiveSlotGambits = () => {
    if (typeof ChronicleRuntime !== 'undefined') {
      const slNow = ChronicleRuntime.getActiveSlot?.();
      if (slNow && !slNow.isStandbyPreview) {
        slNow._v90GambitMigrated = true;
        slNow.gambits = (Game.gambits || []).map((g: any) => ({ ...g, lastTick: -99 }));
      }
      if (ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    }
  };
  // Gambit 与星盘交互（P0-2：每次变更立即持久化写入角色槽并打上已迁移标记）
  document.getElementById('gambitRulesList').addEventListener('change', e => {
    if ((e.target as HTMLElement).classList.contains('gambit-chk')) {
      const idx = Number((e.target as HTMLElement).getAttribute('data-gambit-toggle'));
      Game.gambits[idx].enabled = (e.target as HTMLInputElement).checked;
      persistActiveSlotGambits();
      renderGambitAndAtlasView();
    } else if ((e.target as HTMLElement).classList.contains('gambit-th-input')) {
      const idx = Number((e.target as HTMLElement).getAttribute('data-gambit-th'));
      if (Game.gambits[idx]) {
        const thMeta = getGambitThresholdMeta(Game.gambits[idx]);
        if (thMeta.editable) {
          const parsed = Number((e.target as HTMLInputElement).value);
          Game.gambits[idx].threshold = Number.isFinite(parsed)
            ? Math.max(thMeta.min, Math.min(thMeta.max, Math.round(parsed)))
            : thMeta.defaultVal;
          (e.target as HTMLInputElement).value = String(Game.gambits[idx].threshold);
          persistActiveSlotGambits();
        }
      }
    }
  });
  document.getElementById('gambitRulesList').addEventListener('input', e => {
    if ((e.target as HTMLElement).classList.contains('gambit-th-input')) {
      const idx = Number((e.target as HTMLElement).getAttribute('data-gambit-th'));
      const rawVal = Number((e.target as HTMLInputElement).value);
      if (Game.gambits[idx] && Number.isFinite(rawVal)) {
        const thMeta = getGambitThresholdMeta(Game.gambits[idx]);
        if (thMeta.editable && rawVal >= thMeta.min) {
          Game.gambits[idx].threshold = Math.max(thMeta.min, Math.min(thMeta.max, Math.round(rawVal)));
        }
      }
    }
  });
  document.getElementById('gambitRulesList').addEventListener('click', e => {
    const up = (e.target as HTMLElement).closest('.gambit-up-btn');
    if (up) {
      const idx = Number(up.getAttribute('data-gambit-up'));
      if (idx > 0) {
        const tmp = Game.gambits[idx - 1];
        Game.gambits[idx - 1] = Game.gambits[idx];
        Game.gambits[idx] = tmp;
        persistActiveSlotGambits();
        renderGambitAndAtlasView();
      }
      return;
    }
    const down = (e.target as HTMLElement).closest('.gambit-down-btn');
    if (down) {
      const idx = Number(down.getAttribute('data-gambit-down'));
      if (idx >= 0 && idx < Game.gambits.length - 1) {
        const tmp = Game.gambits[idx + 1];
        Game.gambits[idx + 1] = Game.gambits[idx];
        Game.gambits[idx] = tmp;
        persistActiveSlotGambits();
        renderGambitAndAtlasView();
      }
    }
  });
  const fifthSlotCardDom = document.getElementById('gambitFifthSlotCard');
  if (fifthSlotCardDom) {
    fifthSlotCardDom.addEventListener('click', e => {
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl) return;
      const unmBtn = targetEl.closest('[data-unmount-oskill]');
      if (unmBtn) {
        SanctuaryBuildAndCodex.setMountedFifthSlotOskill(null);
        renderGambitAndAtlasView();
        return;
      }
      const mBtn = targetEl.closest('[data-mount-oskill]');
      if (!mBtn || (mBtn as HTMLButtonElement).disabled) return;
      const oid = mBtn.getAttribute('data-mount-oskill') || null;
      const curMountedId = getHeroAggregatedStats()?.mounted_oskill_v2?.oskillId || null;
      SanctuaryBuildAndCodex.setMountedFifthSlotOskill(oid && oid === curMountedId ? null : oid);
      renderGambitAndAtlasView();
    });
  }
  const btnResetGambits = document.getElementById('btnResetGambitsDefault');
  if (btnResetGambits) {
    btnResetGambits.addEventListener('click', () => {
      applyGambitPresetMode('balanced');
      showToast('已恢复当前主专精推荐 Gambit 战术链与【⚖ 均衡推进】姿态！', 'gold');
      renderGambitAndAtlasView();
    });
  }
  document.getElementById('atlasNodesList')?.addEventListener('click', e => {
    WorkshopWorkspace.handleAtlasNodeClick(e);
  });
  document.getElementById('btnResetAtlas')?.addEventListener('click', () => {
    WorkshopWorkspace.handleResetAtlasClick();
  });

  // 独立圣杯殿堂分类筛选、检索与幻影构建码
  const getActiveIdentitySig = () => {
    const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
    const slotId = typeof ChronicleRuntime !== 'undefined' ? String(ChronicleRuntime.activeSlotId || '') : '';
    const realm = sl?.realm || 'softcore';
    return `${realm}:${slotId}`;
  };

  const pushCrossPageOrigin = (fromTab: 'grail' | 'codex' | 'character' | 'inventory' | 'workshop') => {
    const idSig = getActiveIdentitySig();
    if ((Game as any)._crossPageIdentitySig !== idSig) {
      (Game as any)._crossPageOriginStack = [];
      (Game as any)._crossPageIdentitySig = idSig;
    }
    if (!Array.isArray((Game as any)._crossPageOriginStack)) {
      (Game as any)._crossPageOriginStack = [];
    }
    const stack = (Game as any)._crossPageOriginStack;
    stack.push({
      tab: fromTab,
      identitySig: idSig,
      grailCat: (Game as any).grailCategoryFilter || 'all',
      grailStatus: (Game as any).grailStatusFilter || 'all',
      grailQuery: (Game as any).grailSearchQuery || '',
      grailPinned: (Game as any)._grailPinnedTipKey || '',
      codexTab: SanctuaryBuildAndCodex.codexTab || 'walkthrough',
      codexQuery: SanctuaryBuildAndCodex.codexQuery || '',
      scrollY: typeof window !== 'undefined' ? window.scrollY || 0 : 0,
    });
    if (stack.length > 8) stack.shift();
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.v3Session) {
      const sess = ChronicleRuntime.v3Session;
      const slNow = ChronicleRuntime.hasActiveCharacter() ? ChronicleRuntime.getActiveSlot() : null;
      const domNow = slNow?.realm === 'hardcore' ? 'expert' : 'normal';
      sess.locationStack.navigateTo({
        domain: domNow,
        slotId: slNow && !slNow.isStandbyPreview ? slNow.slotId : null,
        contentRev: sess.getDomainSnapshot(domNow).contentRev,
        fromOverride: {
          page: fromTab,
          scroll: typeof window !== 'undefined' ? window.scrollY || 0 : 0,
        },
        target: {
          page: fromTab === 'grail' ? 'codex' : 'grail',
          section: 'main',
          entryKind: null,
          entryId: null,
          anchor: null,
          filter: {},
          scroll: 0,
          focusKey: null,
        },
      });
    }
  };

  const popCrossPageOrigin = () => {
    if (hasPendingCodexContextReturnV44()) { restoreCodexOriginContextV44(); return; }
    const idSig = getActiveIdentitySig();
    const stack = (Game as any)._crossPageOriginStack;
    if (!Array.isArray(stack) || stack.length === 0) return;
    const prev = stack.pop();
    if (prev.identitySig && prev.identitySig !== idSig) {
      (Game as any)._crossPageOriginStack = [];
      (Game as any)._grailDeepLinkTipKey = '';
      (Game as any)._grailPinnedTipKey = '';
      renderGrailView(true);
      SanctuaryBuildAndCodex.syncCodexTabButtonsUI();
      return;
    }
    (Game as any)._grailDeepLinkTipKey = '';
    if (prev.tab === 'grail') {
      (Game as any).grailCategoryFilter = prev.grailCat;
      (Game as any).grailStatusFilter = prev.grailStatus;
      (Game as any).grailSearchQuery = prev.grailQuery;
      (Game as any)._grailPinnedTipKey = prev.grailPinned;
      const inp = document.getElementById('inpGrailSearch') as HTMLInputElement | null;
      if (inp) inp.value = prev.grailQuery;
      switchMainTab('grail');
      renderGrailView(true);
    } else if (prev.tab === 'codex') {
      SanctuaryBuildAndCodex.codexTab = prev.codexTab;
      SanctuaryBuildAndCodex.codexQuery = prev.codexQuery;
      const inp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
      if (inp) inp.value = prev.codexQuery;
      switchMainTab('codex');
      SanctuaryBuildAndCodex.renderCodexView(true);
    } else if (prev.tab === 'character' || prev.tab === 'inventory' || prev.tab === 'workshop') {
      switchMainTab(prev.tab);
    }
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.v3Session) {
      const sess = ChronicleRuntime.v3Session;
      const slNow = ChronicleRuntime.hasActiveCharacter() ? ChronicleRuntime.getActiveSlot() : null;
      const domNow = slNow?.realm === 'hardcore' ? 'expert' : 'normal';
      sess.locationStack.returnToPrevious({
        currentDomain: domNow,
        currentSlotId: slNow && !slNow.isStandbyPreview ? slNow.slotId : null,
        currentContentRev: sess.getDomainSnapshot(domNow).contentRev,
      });
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, prev.scrollY || 0);
    }
  };

  document.getElementById('btnGrailReturnOrigin')?.addEventListener('click', () => popCrossPageOrigin());
  // UI-05: #btnCodexCrossPageReturn is exclusively handled by v44GrailAndCodexLoopUi to prevent double-pop.

  const grailCatTabs = document.getElementById('grailCategoryTabs');
  if (grailCatTabs) {
    grailCatTabs.addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest('[data-grail-cat]');
      if (!btn) return;
      (Game as any).grailCategoryFilter = btn.getAttribute('data-grail-cat') || 'all';
      (Game as any)._grailDeepLinkTipKey = '';
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        document.getElementById('grailSidebarPanel')?.classList.add('hidden');
        document.getElementById('btnToggleGrailVolumeDrawer')?.setAttribute('aria-expanded', 'false');
      }
      renderGrailView(true);
    });
  }
  const grailStatusBar = document.getElementById('grailStatusFilterBar');
  if (grailStatusBar) {
    grailStatusBar.addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest('[data-grail-status]');
      if (!btn) return;
      (Game as any).grailStatusFilter = btn.getAttribute('data-grail-status') || 'all';
      (Game as any)._grailDeepLinkTipKey = '';
      renderGrailView(true);
    });
  }
  const inpGrailSearch = document.getElementById('inpGrailSearch') as HTMLInputElement | null;
  let grailComposing = false;
  if (inpGrailSearch) {
    inpGrailSearch.addEventListener('compositionstart', () => { grailComposing = true; });
    inpGrailSearch.addEventListener('compositionend', e => {
      grailComposing = false;
      (Game as any).grailSearchQuery = (e.target as HTMLInputElement).value || '';
      renderGrailView(true);
    });
    inpGrailSearch.addEventListener('input', e => {
      if (grailComposing) return;
      (Game as any).grailSearchQuery = (e.target as HTMLInputElement).value || '';
      renderGrailView(true);
    });
  }
  document.getElementById('btnClearGrailQueryOnly')?.addEventListener('click', () => {
    (Game as any).grailSearchQuery = '';
    if (inpGrailSearch) {
      inpGrailSearch.value = '';
      inpGrailSearch.focus();
    }
    renderGrailView(true);
  });
  const btnClrGrailSearch = document.getElementById('btnClearGrailSearch');
  if (btnClrGrailSearch) {
    btnClrGrailSearch.addEventListener('click', () => {
      (Game as any).grailSearchQuery = '';
      (Game as any).grailCategoryFilter = 'all';
      (Game as any).grailStatusFilter = 'all';
      (Game as any)._grailDeepLinkTipKey = '';
      if (inpGrailSearch) inpGrailSearch.value = '';
      renderGrailView(true);
    });
  }

  document.getElementById('btnToggleGrailBlessingsDrawer')?.addEventListener('click', e => {
    const drawer = document.getElementById('grailBonusesDrawer');
    const btn = e.currentTarget as HTMLElement;
    if (!drawer) return;
    const willOpen = drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !willOpen);
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });
  document.getElementById('btnToggleGrailVolumeDrawer')?.addEventListener('click', e => {
    const side = document.getElementById('grailSidebarPanel');
    const btn = e.currentTarget as HTMLElement;
    if (!side) return;
    const willOpen = side.classList.contains('hidden');
    side.classList.toggle('hidden', !willOpen);
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });
  document.getElementById('view-grail')?.addEventListener('click', e => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-toggle-phantom-drawer]')) {
      const dr = document.getElementById('grailPhantomChallengeDrawer');
      if (dr) {
        const open = dr.classList.contains('hidden');
        dr.classList.toggle('hidden', !open);
        document.getElementById('btnTogglePhantomChallengeDrawer')?.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      return;
    }
    if (target.closest('#btnClosePhantomChallengeDrawer')) {
      document.getElementById('grailPhantomChallengeDrawer')?.classList.add('hidden');
      document.getElementById('btnTogglePhantomChallengeDrawer')?.setAttribute('aria-expanded', 'false');
      return;
    }
    if (target.closest('#btnCloseGrailPinnedDetail')) {
      (Game as any)._grailPinnedTipKey = '';
      renderGrailView(true);
      return;
    }
    const gotoCodexBtn = target.closest('[data-grail-goto-codex]');
    if (gotoCodexBtn) {
      const targetTab = gotoCodexBtn.getAttribute('data-grail-goto-codex') || 'walkthrough';
      pushCodexContextSnapshotV44('永恒圣杯图鉴');
      SanctuaryBuildAndCodex.codexTab = targetTab;
      SanctuaryBuildAndCodex.codexQuery = '';
      const cInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
      if (cInp) cInp.value = '';
      switchMainTab('codex');
      SanctuaryBuildAndCodex.renderCodexView(true);
      syncCodexReturnButtonDomV44();
      return;
    }
    const cardEl = target.closest('[data-grail-card-open]');
    if (cardEl) {
      const tk = cardEl.getAttribute('data-grail-card-open') || '';
      (Game as any)._grailPinnedTipKey = (Game as any)._grailPinnedTipKey === tk ? '' : tk;
      renderGrailView(true);
    }
  });

  // Keyboard support for Grail cards (`Enter`/`Space` open pinned detail) and layered `Escape` close (`G12, G15`)
  document.getElementById('view-grail')?.addEventListener('keydown', e => {
    const target = e.target as HTMLElement;
    if (e.key === 'Enter' || e.key === ' ') {
      const cardEl = target.closest('[data-grail-card-open]') as HTMLElement | null;
      if (cardEl && target === cardEl) {
        e.preventDefault();
        e.stopPropagation();
        const tk = cardEl.getAttribute('data-grail-card-open') || '';
        (Game as any)._grailPinnedTipKey = (Game as any)._grailPinnedTipKey === tk ? '' : tk;
        renderGrailView(true);
      }
    } else if (e.key === 'Escape') {
      const phDrawer = document.getElementById('grailPhantomChallengeDrawer');
      if (phDrawer && !phDrawer.classList.contains('hidden')) {
        e.preventDefault();
        e.stopPropagation();
        phDrawer.classList.add('hidden');
        document.getElementById('btnTogglePhantomChallengeDrawer')?.setAttribute('aria-expanded', 'false');
        document.getElementById('btnTogglePhantomChallengeDrawer')?.focus();
        return;
      }
      if ((Game as any)._grailPinnedTipKey) {
        e.preventDefault();
        e.stopPropagation();
        (Game as any)._grailPinnedTipKey = '';
        renderGrailView(true);
        return;
      }
      const side = document.getElementById('grailSidebarPanel');
      if (side && typeof window !== 'undefined' && window.innerWidth < 1024 && !side.classList.contains('hidden')) {
        e.preventDefault();
        e.stopPropagation();
        side.classList.add('hidden');
        document.getElementById('btnToggleGrailVolumeDrawer')?.setAttribute('aria-expanded', 'false');
        document.getElementById('btnToggleGrailVolumeDrawer')?.focus();
      }
    }
  });



  document.getElementById('view-codex')?.addEventListener('click', e => {
    const target = e.target as HTMLElement;
    const gotoGrailBtn = target.closest('[data-codex-goto-grail]');
    if (gotoGrailBtn) {
      const hasHero =
        typeof ChronicleRuntime === 'undefined' ||
        typeof ChronicleRuntime.hasActiveCharacter !== 'function' ||
        ChronicleRuntime.hasActiveCharacter();
      if (!hasHero) {
        showToast('尚未创建或激活先驱角色，无法查看圣杯收集状态', 'warn');
        return;
      }
      const tipKey = gotoGrailBtn.getAttribute('data-codex-goto-grail') || '';
      pushCrossPageOrigin('codex');
      if (tipKey === 'blessings') {
        switchMainTab('grail');
        document.getElementById('grailBonusesDrawer')?.classList.remove('hidden');
        document.getElementById('btnToggleGrailBlessingsDrawer')?.setAttribute('aria-expanded', 'true');
        renderGrailView(true);
      } else {
        (Game as any)._grailDeepLinkTipKey = tipKey;
        (Game as any)._grailPinnedTipKey = tipKey;
        switchMainTab('grail');
        renderGrailView(true);
      }
      return;
    }
    if (target.closest('[data-codex-tab]') && typeof window !== 'undefined' && window.innerWidth < 1024) {
      const nav = document.getElementById('codexSubTabNav');
      nav?.classList.add('hidden');
      nav?.classList.remove('flex');
      document.getElementById('btnToggleCodexNavDrawer')?.setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('btnToggleCodexNavDrawer')?.addEventListener('click', e => {
    const nav = document.getElementById('codexSubTabNav');
    const btn = e.currentTarget as HTMLElement;
    if (!nav) return;
    const willOpen = nav.classList.contains('hidden');
    nav.classList.toggle('hidden', !willOpen);
    nav.classList.toggle('flex', willOpen);
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });
  document.getElementById('btnClearCodexInputX')?.addEventListener('click', () => {
    SanctuaryBuildAndCodex.codexQuery = '';
    const cInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
    if (cInp) {
      cInp.value = '';
      cInp.focus();
    }
    SanctuaryBuildAndCodex.renderCodexView(true);
  });
  document.getElementById('btnExportBuildCode').addEventListener('click', () => {
    const errEl = document.getElementById('grailBuildCodeErrorNotice');
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
    exportCurrentBuildCode();
  });
  document.getElementById('btnLoadPresetBuildCode').addEventListener('click', () => {
    const v3PresetPayload = {
      v: '3.1',
      pri: 'storm_sorcery',
      sec: 'horadric_arcanist',
      route: 'A',
      secRoute: 'A',
      node: '1A',
      reqLevel: 94,
      points: {
        attrs: { str: 90, dex: 40, vit: 265, ene: 70 },
        pri: { P: 20, Q: 20, T: 15, U: 10 },
        sec: { r: 8, t: 8, k: 8 },
      },
      goal: {
        objective: 'balanced',
        conversionMin: [0, 0, 0, 1, 0, 0],
        resistMin: [0, 75, 75, 75, 0, 75],
        reserve: 0.25,
        hpFloor: 1800,
      },
      defIds: ['uniq_griffon', 'uniq_vipermagi'],
      tags: ['storm_sorcery.A', 'chain', 'lightning'],
    };
    const b64Url = btoa(JSON.stringify(v3PresetPayload))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    const txtEl = document.querySelector<HTMLTextAreaElement>('#txtBuildCode');
    if (txtEl) txtEl.value = `PD3.1.${b64Url}`;
    const errEl = document.getElementById('grailBuildCodeErrorNotice');
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
    showToast('已填入示例满配雷霆秘术流派码，点击下方按钮即可召唤切磋！', 'info');
  });
  document.getElementById('btnChallengeBuildCode')?.addEventListener('click', () => {
    const txtEl = document.querySelector<HTMLTextAreaElement>('#txtBuildCode');
    const code = txtEl?.value || '';
    const errEl = document.getElementById('grailBuildCodeErrorNotice');
    if (!code.trim()) {
      if (errEl) {
        errEl.textContent = '请先粘贴或导出构筑分享码后再发起幻影切磋。';
        errEl.classList.remove('hidden');
      }
      showToast('请先粘贴构筑分享码。', 'warn');
      return;
    }
    const res = summonPhantomFromCode(code) as any;
    if (res && res.ok === false) {
      if (errEl) {
        errEl.textContent = res.errorReasonZh || '构筑分享码校验未通过（输入未清空）。';
        errEl.classList.remove('hidden');
      }
      return;
    }
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  });
  // 14:B19 征战页按主 HUD 可见性动态切换底栏紧凑应急条（观察稳定锚点 #compactBattleHudStrip，无闪烁）
  if (typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined') {
    const hudAnchor = document.getElementById('compactBattleHudStrip');
    const dockEl = document.getElementById('bottomTacticalDock');
    if (hudAnchor && dockEl) {
      dockEl.setAttribute('data-active-page', Game.activeTab || 'battle');
      const obs = new IntersectionObserver(
        entries => {
          const vis = entries[0]?.isIntersecting ?? true;
          dockEl.setAttribute('data-battle-hud-visible', vis ? '1' : '0');
        },
        { threshold: 0.1 }
      );
      obs.observe(hudAnchor);
    }
  }

  // 17:F10 篝火首页与角色栏浮层 Esc 逐层归位（姓名键入时不拦截，无角色时不进空战场）
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        activeEl.blur();
        return;
      }
      // Layered top-down dismissal for all floating overlays/modals/drawers with focus restoration
      const layeredOverlays: Array<readonly [string, string | null, string | null]> = [
        ['wipeAllChronicleModal', 'btnCancelWipeAllChronicle', null],
        ['mobileTouchTooltipModal', 'btnCloseMobileTouchTooltip', null],
        ['invBatchPreviewModal', 'btnCloseInvBatchPreview', 'btnV41MultiSalvagePreview'],
        ['invContextActionModal', 'btnCloseInvContextModal', null],
        ['invRulesSheetModal', 'btnCloseInvRulesModal', 'btnOpenInvRulesModal'],
        ['invHuntSheetModal', 'btnCloseInvHuntModal', 'btnOpenInvHuntSheet'],
        ['v44SecSwitchDiffModal', null, 'btnV44ToggleRouteDrawer'],
        ['v4TownRespecConfirmModal', 'btnCloseV4TownRespecModal', 'btnV4OpenTownRespecModal'],
        ['devInspectorModal', null, null],
        ['tacticalQuickDrawer', 'btnCloseTacticalDrawer', 'btnToggleTacticalDrawer'],
      ];
      for (const [modalId, closeBtnId, restoreFocusId] of layeredOverlays) {
        const el = document.getElementById(modalId);
        if (!el || el.classList.contains('hidden')) continue;
        e.preventDefault();
        e.stopImmediatePropagation();
        const closeBtn = closeBtnId ? document.getElementById(closeBtnId) : null;
        if (closeBtn) closeBtn.click();
        else el.classList.add('hidden');
        if (restoreFocusId) document.getElementById(restoreFocusId)?.focus();
        return;
      }
      const mobInvClose = document.querySelector<HTMLElement>('[data-v44-close-mob-inspector]');
      if (mobInvClose && document.getElementById('mobInvSheetBackdrop')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        mobInvClose.click();
        return;
      }
      const archModal = document.getElementById('campfireArchiveManageModal');
      if (archModal && !archModal.classList.contains('hidden')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        archModal.classList.add('hidden');
        document.getElementById('btnCampfireOpenArchiveManage')?.focus();
        return;
      }
      const campModal = document.getElementById('campfireHallModal');
      if (campModal && !campModal.classList.contains('hidden') && typeof SanctuaryBuildAndCodex !== 'undefined') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const curHero = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
        const canEnterHero = Boolean(curHero && !curHero.isFallenHardcore);
        if (SanctuaryBuildAndCodex.campfireMode === 'first_sight' && SanctuaryBuildAndCodex.campfireWizardStep > 1) {
          SanctuaryBuildAndCodex.campfireWizardStep -= 1;
          SanctuaryBuildAndCodex.renderCampfireSelectorUI();
          return;
        }
        if (SanctuaryBuildAndCodex.campfireMode !== 'return' && canEnterHero) {
          SanctuaryBuildAndCodex.campfireMode = 'return';
          SanctuaryBuildAndCodex.campfirePreviewSlotId = curHero.slotId;
          SanctuaryBuildAndCodex.renderCampfireSelectorUI();
          return;
        }
        if (canEnterHero) {
          SanctuaryBuildAndCodex.closeCampfireHall(false);
        }
        return;
      }
      const charMore = document.getElementById('charHeaderMoreDropdown');
      if (charMore && !charMore.classList.contains('hidden')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        charMore.classList.add('hidden');
        document.getElementById('btnCharToggleMoreMenu')?.focus();
        return;
      }
      const charSmart = document.getElementById('charSmartAllocDropdown');
      if (charSmart && !charSmart.classList.contains('hidden')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        charSmart.classList.add('hidden');
        document.getElementById('btnToggleSmartAllocMenu')?.focus();
      }
    });
  }

}

export function syncWorkshopTabStyles() {
  WorkshopWorkspace.syncNavigationUI();
}

export const switchMainTabUi = switchMainTab;
export const closeTopHeaderDrawersUi = closeTopHeaderDrawers;
