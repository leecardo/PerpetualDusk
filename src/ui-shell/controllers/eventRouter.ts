/**
 * UI Event Delegation & Main Loop Timer Router (`src/ui-shell/controllers/eventRouter.ts`)
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, HORADRIC_JEWELS,
  ATLAS_NODES, MERC_ARCHETYPES, CLAW_BASE_IDS, isOffhandDualWieldEligible
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import { nowMonotonicMs } from '../../core-sim/ports';
import {
  socketRuneIntoItem, socketJewelIntoItem, carveRandomJewelWithDust,
  carveKeystoneJewelWithShard, salvageUnlockedCustomJewels, salvageImperfectCustomJewels, reconcileIncompatibleOffhand,
  bulkCombineRunesWithReserve, unsocketWithHel, checkCanEquipToTarget,
  swapHeroWeaponSet, syncLiveVitalsToAggregatedCaps, returnReplacedGearToSafeContainer,
  autoEquipHigherIlvlFromBag, upgradeItemBaseToElite, getActiveMercSpec,
  isItemCompatibleWithActiveMercWeapon, getMercTargetSlotForHeroGear,
  switchMercenaryContract, getHeroAggregatedStats, getMercAggregatedStats,
  buildExpeditionMap, spawnWaveForCurrentNode, stepSingleTick,
  extractBagToStash, depositAllUnlockedToV41StashFromHostV4, getRegisteredV41SessionForHostV4, drinkBeltPotion, reviveMercenaryWithGold, findItemAnywhere, runFpCraft,
  corruptWithWorldstone, simulateOfflineTwoHours,
  exportCurrentBuildCode, summonPhantomFromCode, Stage6Runtime,
  Stage7Runtime, Stage8Runtime, ChronicleRuntime, GheedGambleRuntime,
  buildDefaultGambitsForMastery, getEligibleEliteUpgradeBaseId,
  getItemAllowedClasses, formatAllowedClassesLabel, isCraftableRareOrOrange, runWorldstoneCorrupt, uid, queueManualHeroSkill, triggerTacticalManeuver, applyGambitPresetMode, getUsedSocketCount, getGambitThresholdMeta
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, pushLogUi as pushLog, renderAllUi as renderAll,
  renderHud, renderBattleDynamic, renderCombatLogs, renderInventoryView,
  renderWorkshopView, renderGambitAndAtlasView, renderGrailView
} from './hudAndViewsController';
import {
  ProgressiveUiRuntime, Stage9Runtime, syncLootFilterControlsUI
} from './ceremonyAndStageUiController';
import { RuinsUxRuntime } from './ruinsUxController';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { HoradricHoverTooltip } from './hoverTooltipController';
import { autoEquipBestFromV41BagSmart } from './v41EquipCompareAndSmartWear';
import { renderV41MainInventoryWorkspace } from './v41MainInventoryController';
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
  sortInventoryContainer,
  applyQualityOrPurposeDropdownValue,
  removeActiveFilterTag,
  createDefaultHuntConditions,
  evaluateContainerPipeline,
  resolveLegalHeroEquipOptions,
  salvageSingleCustomJewel,
  normalizeWorkshopTab,
} from '../../core-sim';
import { InventoryWorkspace } from './inventoryWorkspaceController';
import { WorkshopWorkspace } from './workshopWorkspaceController';
import { isTabLeaseActiveForClocks, setTabLeaseRestartClockHook } from './v41TabLeaseUiController';
import { kickPendingOfflineIfIdleV43 } from '../../core-sim/v4/hostSession/offlineLiveRuntimeV42';
import { bindOnlineWaveFlushSchedulerV43, flushCoalescedOnlineWavesNowV43 } from '../../core-sim/v4/hostSession/onlineWaveDispatchV42';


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

export function switchMainTab(tabId) {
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
  }
  const wasWorkshop = Game.activeTab === 'workshop';
  if (wasWorkshop && resolvedTab !== 'workshop') {
    WorkshopWorkspace.closeConfirmModal(false);
    WorkshopWorkspace.closePickerModal(false);
    InventoryWorkspace.altarReturnContext = null;
  }
  if (resolvedTab === 'workshop') {
    Game.workshopTab = normalizeWorkshopTab(Game.workshopTab);
  }
  Game.activeTab = resolvedTab;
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
  renderAll();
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
    const campOpen = Boolean(document.getElementById('campfireHallModal') && !document.getElementById('campfireHallModal')?.classList.contains('hidden'));
    if (document.hidden || Game.paused || campOpen || !isTabLeaseActiveForClocks()) return;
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
    if (typeof StageBridge !== 'undefined') {
      StageBridge.frameDtSec = bgIntervalMs / 1000;
      StageBridge.smoothTimeSec = (StageBridge.smoothTimeSec || 0) + StageBridge.frameDtSec;
    }
    if ((Game.combat?.tick ?? 0) !== tickBefore) {
      const lastDomMs = (Game as any)._lastBgHudSyncMsV43 || 0;
      if (nowMs - lastDomMs >= 56 || Game.speedMult === 1) {
        (Game as any)._lastBgHudSyncMsV43 = nowMs;
        renderHud();
        if (Game.activeTab === 'battle') renderBattleDynamic();
      }
    }
    if (Game.activeTab === 'battle' && typeof StageBridge !== 'undefined' && StageBridge.tier !== 'text_gothic') {
      StageBridge.paintBattleCanvasNow?.(alpha);
    }
  }, bgIntervalMs);
}
setTabLeaseRestartClockHook(restartLoopTimer);

export function bindAllEvents() {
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
    switchMainTab(btn.getAttribute('data-tab'));
  });
  const btnTopCodex = document.getElementById('btnTopOpenCodex');
  if (btnTopCodex) {
    btnTopCodex.addEventListener('click', e => {
      e.stopPropagation();
      const campEl = document.getElementById('campfireHallModal');
      if (campEl && !campEl.classList.contains('hidden') && typeof SanctuaryBuildAndCodex !== 'undefined') {
        SanctuaryBuildAndCodex.closeCampfireHall(true);
        switchMainTab('codex');
        return;
      }
      switchMainTab(Game.activeTab === 'codex' ? 'battle' : 'codex');
    });
  }

  // 顶部栏控制
  document.getElementById('btnTogglePause').addEventListener('click', e => {
    flushCoalescedOnlineWavesNowV43();
    Game.paused = !Game.paused;
    (e.currentTarget as HTMLElement).textContent = Game.paused ? '▶ 继续' : '暂停';
    showToast(Game.paused ? '已暂停 25fps 帧引擎' : '已恢复 25fps 帧引擎运行', 'info');
  });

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
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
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
    btnBulkRune.addEventListener('click', () => bulkCombineRunesWithReserve(2));
  }

  // 装备与仓库视图交互
  document.getElementById('btnSwapWeaponSet').addEventListener('click', () => swapHeroWeaponSet());
  document.getElementById('hudCurrencyStrip').addEventListener('click', e => {
    if ((e.target as HTMLElement).closest('[data-goto-gamble]')) {
      e.stopPropagation();
      if (Game.activeTab === 'inventory') {
        InventoryWorkspace.navigateToAltarCreation('item_workshop', null, 'gamble');
      } else if (Game.activeTab === 'workshop') {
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

  // ==================== v101 行囊双栏四态容器、寻猎、多选与批量预览全量事件路由 ====================
  const triggerDepositAllFromBag = () => {
    if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.depositBagToSharedStash === 'function') {
      ChronicleRuntime.depositBagToSharedStash();
    } else {
      extractBagToStash(false);
    }
  };

  // 右列四容器页签切换（背包 / 仓库 / 护符 / 材料）
  document.getElementById('invContainerTabsBar')?.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('[data-inv-pane]') as HTMLElement | null;
    if (!btn) return;
    const pane = (btn.getAttribute('data-inv-pane') || 'bag') as any;
    InventoryWorkspace.switchRightPane(pane);
  });

  // 左列主角 / 随从分栏切换 & 只读护符摘要跳转
  document.getElementById('invActorSwitchBar')?.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('[data-inv-actor]') as HTMLElement | null;
    if (!btn) return;
    const actor = (btn.getAttribute('data-inv-actor') || 'hero') as any;
    InventoryWorkspace.switchLeftActor(actor);
  });
  document.getElementById('invLeftCharmSummaryBtn')?.addEventListener('click', () => {
    InventoryWorkspace.switchRightPane('charms');
  });

  // <1024px 单栏角色/随从穿戴独立入口与返回
  document.getElementById('btnOpenMobEquipPane')?.addEventListener('click', e => {
    InventoryWorkspace.setMobileEquipMode(true, e.currentTarget as HTMLElement);
  });
  document.getElementById('btnCloseMobEquipPane')?.addEventListener('click', () => {
    InventoryWorkspace.setMobileEquipMode(false);
  });

  // 全部鉴定（严格限定在当前显示的背包或仓库容器，不跨容器静默执行）
  document.getElementById('btnIdentifyAll')?.addEventListener('click', () => {
    const cid = InventoryWorkspace.getActiveEquipContainer();
    const list = cid === 'bag' ? Game.bag : Game.stash;
    let cnt = 0;
    for (const it of list || []) {
      if (it && !it.identified) {
        it.identified = true;
        cnt += 1;
      }
    }
    if (cnt > 0 && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
    SoundFx.runeDrop();
    showToast(cnt > 0 ? `迪卡·凯恩已鉴定当前${cid === 'bag' ? '随身背包' : '共享仓库'}内全部 ${cnt} 件装备！` : '当前容器没有需要鉴定的装备', 'gold');
    renderInventoryView();
  });

  // 全部入库（PC 与窄屏同源执行）
  document.getElementById('btnQuickDepositAll')?.addEventListener('click', () => { if (!getRegisteredV41SessionForHostV4()) triggerDepositAllFromBag(); });
  document.getElementById('btnQuickDepositAllMobile')?.addEventListener('click', () => { if (!getRegisteredV41SessionForHostV4()) triggerDepositAllFromBag(); });

  // 智能流派一键换装（PC 左列唯一按钮 / <1024px 背包工具行唯一按钮）
  document.getElementById('btnAutoEquipBag')?.addEventListener('click', () => autoEquipHigherIlvlFromBag());
  document.getElementById('btnAutoEquipBagRight')?.addEventListener('click', () => autoEquipHigherIlvlFromBag());

  // 品质与快捷用途同下拉选择
  document.getElementById('selInvQualityOrPurpose')?.addEventListener('change', e => {
    const rawVal = (e.target as HTMLSelectElement).value || 'all';
    const cid = InventoryWorkspace.getActiveEquipContainer();
    InventoryWorkspace.updateFilterState(cid, prev => applyQualityOrPurposeDropdownValue(prev, rawVal), true);
  });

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

  // 寻猎高级条件弹层
  document.getElementById('btnOpenInvHuntSheet')?.addEventListener('click', e => {
    InventoryWorkspace.openHuntModal(e.currentTarget as HTMLElement);
  });
  const closeHuntFn = () => {
    document.getElementById('invHuntSheetModal')?.classList.add('hidden');
    InventoryWorkspace.restoreOverlayFocus();
  };
  document.getElementById('btnCloseInvHuntModal')?.addEventListener('click', closeHuntFn);
  document.getElementById('btnApplyCloseInvHunt')?.addEventListener('click', closeHuntFn);
  document.getElementById('invHuntSheetModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeHuntFn();
  });
  document.getElementById('btnResetInvHuntOnly')?.addEventListener('click', () => {
    const cid = InventoryWorkspace.getActiveEquipContainer();
    InventoryWorkspace.updateFilterState(cid, prev => ({ ...prev, hunt: createDefaultHuntConditions() }), true);
  });
  document.getElementById('invHuntModalBody')?.addEventListener('click', e => {
    const target = e.target as HTMLElement;
    const cid = InventoryWorkspace.getActiveEquipContainer();
    const boolBtn = target.closest('[data-hunt-bool]') as HTMLButtonElement | null;
    if (boolBtn && !boolBtn.disabled) {
      const field = boolBtn.getAttribute('data-hunt-bool') || '';
      InventoryWorkspace.updateFilterState(cid, prev => {
        const next = { ...prev, hunt: { ...prev.hunt } } as any;
        next.hunt[field] = !next.hunt[field];
        return next;
      }, true);
      return;
    }
    const lockBtn = target.closest('[data-hunt-lock]');
    if (lockBtn) {
      const chosen = (lockBtn.getAttribute('data-hunt-lock') || 'any') as 'locked' | 'unlocked';
      InventoryWorkspace.updateFilterState(cid, prev => ({
        ...prev,
        hunt: { ...prev.hunt, lockState: prev.hunt.lockState === chosen ? 'any' : chosen },
      }), true);
      return;
    }
    const socBtn = target.closest('[data-hunt-socket]');
    if (socBtn) {
      const n = Number(socBtn.getAttribute('data-hunt-socket'));
      if (Number.isInteger(n)) {
        InventoryWorkspace.updateFilterState(cid, prev => {
          const has = prev.hunt.sockets.includes(n);
          const sockets = has ? prev.hunt.sockets.filter(x => x !== n) : [...prev.hunt.sockets, n].sort((a, b) => a - b);
          return { ...prev, hunt: { ...prev.hunt, sockets } };
        }, true);
      }
      return;
    }
    const affixBtn = target.closest('[data-hunt-affix]');
    if (affixBtn) {
      const aid = affixBtn.getAttribute('data-hunt-affix') || '';
      InventoryWorkspace.updateFilterState(cid, prev => {
        const has = prev.hunt.affixIds.includes(aid);
        const affixIds = has ? prev.hunt.affixIds.filter(x => x !== aid) : [...prev.hunt.affixIds, aid];
        return { ...prev, hunt: { ...prev.hunt, affixIds } };
      }, prev_state_membership_check(cid));
      return;
    }
    const modeBtn = target.closest('[data-hunt-affix-mode]');
    if (modeBtn) {
      const nextMode = (modeBtn.getAttribute('data-hunt-affix-mode') === 'strict' ? 'strict' : 'highlight') as 'strict' | 'highlight';
      InventoryWorkspace.updateFilterState(cid, prev => ({
        ...prev,
        hunt: { ...prev.hunt, affixMode: nextMode },
      }), true);
    }
  });

  function prev_state_membership_check(cid: 'bag' | 'stash'): boolean {
    return InventoryWorkspace.filters[cid].hunt.affixMode === 'strict';
  }

  // 排序 / 视图 / 批量管理菜单弹层与通用操作弹层
  document.getElementById('btnOpenInvSortMenu')?.addEventListener('click', e => {
    InventoryWorkspace.openSortMenu(e.currentTarget as HTMLElement);
  });
  document.getElementById('btnOpenInvViewMenu')?.addEventListener('click', e => {
    InventoryWorkspace.openViewMenu(e.currentTarget as HTMLElement);
  });
  document.getElementById('btnOpenInvBatchMenu')?.addEventListener('click', e => {
    InventoryWorkspace.openBatchMenu(e.currentTarget as HTMLElement);
  });
  document.getElementById('btnToggleInvMultiSelect')?.addEventListener('click', () => {
    if (InventoryWorkspace.multiSelect.active) InventoryWorkspace.exitMultiSelect();
    else InventoryWorkspace.enterMultiSelect();
    renderInventoryView();
  });

  const closeCtxModal = () => {
    document.getElementById('invContextActionModal')?.classList.add('hidden');
    InventoryWorkspace.contextModalKind = null;
    InventoryWorkspace.pendingRwId = null;
    InventoryWorkspace.restoreOverlayFocus();
  };
  document.getElementById('btnCloseInvContextModal')?.addEventListener('click', closeCtxModal);
  document.getElementById('invContextActionModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) {
      closeCtxModal();
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('[data-close-ctx-modal]')) {
      closeCtxModal();
      return;
    }
    if (target.closest('[data-ctx-reapply-sort]')) {
      closeCtxModal();
      InventoryWorkspace.executeContainerSort();
      return;
    }
    const sortModeBtn = target.closest('[data-ctx-sort-mode]');
    if (sortModeBtn) {
      const mId = sortModeBtn.getAttribute('data-ctx-sort-mode') || 'slot_category';
      closeCtxModal();
      InventoryWorkspace.executeContainerSort(mId);
      return;
    }
    const viewModeBtn = target.closest('[data-ctx-view-mode]');
    if (viewModeBtn) {
      const vMode = (viewModeBtn.getAttribute('data-ctx-view-mode') === 'gallery' ? 'gallery' : 'detail') as 'detail' | 'gallery';
      const cid = InventoryWorkspace.getActiveEquipContainer();
      InventoryWorkspace.setContainerViewMode(cid, vMode);
      closeCtxModal();
      renderInventoryView();
      return;
    }
    if (target.closest('[data-ctx-toggle-groups]')) {
      Game.invGroupHeaders = Game.invGroupHeaders === false;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.syncLedgerScopesAndSave();
      }
      closeCtxModal();
      renderInventoryView();
      return;
    }
    const batchPrevBtn = target.closest('[data-open-batch-preview]') as HTMLElement | null;
    if (batchPrevBtn) {
      const kind = (batchPrevBtn.getAttribute('data-open-batch-preview') || 'bulk_salvage_transition') as any;
      InventoryWorkspace.openBatchPreviewForKind(kind, document.getElementById('btnOpenInvBatchMenu'));
      return;
    }
    if (target.closest('[data-ctx-enter-multiselect]')) {
      closeCtxModal();
      InventoryWorkspace.enterMultiSelect();
      renderInventoryView();
      return;
    }
    if (target.closest('#btnOpenClearStashFromMenu')) {
      if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.openClearStashModalSafe === 'function') {
        RuinsUxRuntime.openClearStashModalSafe(document.getElementById('btnOpenInvBatchMenu'));
      }
      return;
    }
    const eqSlotBtn = target.closest('[data-ctx-equip-slot]');
    if (eqSlotBtn) {
      const sl = eqSlotBtn.getAttribute('data-ctx-equip-slot') || '';
      const u = eqSlotBtn.getAttribute('data-ctx-equip-uid') || '';
      if (sl && u) InventoryWorkspace.executeEquipToExactSlot(u, sl);
      return;
    }
    const rwOpenConfirmBtn = target.closest('[data-open-rw-confirm]') as HTMLElement | null;
    if (rwOpenConfirmBtn) {
      const rwId = rwOpenConfirmBtn.getAttribute('data-open-rw-confirm') || '';
      const hUid = rwOpenConfirmBtn.getAttribute('data-rw-host-uid') || '';
      if (rwId && hUid) InventoryWorkspace.openRunewordConfirmModal(hUid, rwId, rwOpenConfirmBtn);
      return;
    }
    const rwCommitBtn = target.closest('[data-commit-rw-craft]') as HTMLButtonElement | null;
    if (rwCommitBtn && !rwCommitBtn.disabled) {
      const rwId = rwCommitBtn.getAttribute('data-commit-rw-craft') || '';
      const hUid = rwCommitBtn.getAttribute('data-rw-host-uid') || '';
      if (rwId && hUid) InventoryWorkspace.commitRunewordCraft(hUid, rwId);
    }
  });

  // P0 批量预览与二次复核提交弹窗
  document.getElementById('btnCloseInvBatchPreview')?.addEventListener('click', () => InventoryWorkspace.closeBatchPreviewModal(true));
  document.getElementById('btnCancelInvBatchPreview')?.addEventListener('click', () => InventoryWorkspace.closeBatchPreviewModal(true));
  document.getElementById('btnConfirmInvBatchCommit')?.addEventListener('click', () => InventoryWorkspace.confirmActiveBatchCommit());
  document.getElementById('invBatchPreviewModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) {
      InventoryWorkspace.closeBatchPreviewModal(true);
      return;
    }
    const switchStrictBtn = (e.target as HTMLElement).closest('[data-preview-switch-strict]');
    if (switchStrictBtn && InventoryWorkspace.activeBatchPreview) {
      const curKind = InventoryWorkspace.activeBatchPreview.kind;
      const cid = InventoryWorkspace.activeBatchPreview.containerId;
      InventoryWorkspace.updateFilterState(cid, prev => ({
        ...prev,
        hunt: {
          ...prev.hunt,
          affixMode: prev.hunt.affixIds.length > 0 ? 'strict' : prev.hunt.affixMode,
          mercUsable: InventoryWorkspace.leftActor === 'merc' ? true : prev.hunt.mercUsable,
        },
      }), false);
      InventoryWorkspace.openBatchPreviewForKind(curKind);
    }
  });

  // 材料页子页切换与仅显已拥有符文开关
  document.getElementById('invMaterialSubTabsBar')?.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('[data-mat-subtab]');
    if (!btn) return;
    InventoryWorkspace.materialSubTab = (btn.getAttribute('data-mat-subtab') || 'runes') as any;
    renderInventoryView();
  });
  document.getElementById('chkRunesOwnedOnly')?.addEventListener('change', e => {
    InventoryWorkspace.runesOwnedOnly = (e.target as HTMLInputElement).checked;
    renderInventoryView();
  });

  // 触屏长按装备卡片进入多选 (§2.3: 长按装备可进入多选，且另有按钮入口)
  let itemLongPressTimer: any = null;
  let itemLongPressTriggeredUid = '';
  let itemPtrStartX = 0;
  let itemPtrStartY = 0;
  const invGridEl = document.getElementById('inventoryItemsGrid');
  if (invGridEl) {
    const clearItemLongPress = () => {
      if (itemLongPressTimer) {
        clearTimeout(itemLongPressTimer);
        itemLongPressTimer = null;
      }
    };
    invGridEl.addEventListener('pointerdown', (ev: PointerEvent) => {
      clearItemLongPress();
      itemLongPressTriggeredUid = '';
      const target = ev.target as HTMLElement;
      if (target.closest('button')) return;
      const card = target.closest('.item-select-btn') as HTMLElement | null;
      const uidVal = card?.getAttribute('data-select-uid') || '';
      if (!uidVal) return;
      itemPtrStartX = ev.clientX;
      itemPtrStartY = ev.clientY;
      itemLongPressTimer = setTimeout(() => {
        itemLongPressTimer = null;
        itemLongPressTriggeredUid = uidVal;
        InventoryWorkspace.enterMultiSelect(uidVal);
        showToast('已进入多选模式（点击卡片增减勾选，点击底部或右上角可退出）', 'info');
        renderInventoryView();
      }, 460);
    }, { passive: true });
    invGridEl.addEventListener('pointermove', (ev: PointerEvent) => {
      if (itemLongPressTimer && (Math.abs(ev.clientX - itemPtrStartX) > 8 || Math.abs(ev.clientY - itemPtrStartY) > 8)) {
        clearItemLongPress();
      }
    }, { passive: true });
    invGridEl.addEventListener('pointerup', clearItemLongPress, { passive: true });
    invGridEl.addEventListener('pointercancel', clearItemLongPress, { passive: true });
    invGridEl.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const target = ev.target as HTMLElement;
      if (target.classList.contains('item-select-btn')) {
        ev.preventDefault();
        target.click();
      }
    });
  }

  // 行囊主面板统一点击委托
  document.getElementById('view-inventory').addEventListener('click', e => {
    const target = e.target as HTMLElement;

    // 1) 直达赫拉迪姆祭坛造物入口 (§4.2)
    const altarBtn = target.closest('[data-goto-altar-create]') as HTMLElement | null;
    if (altarBtn) {
      const kind = (altarBtn.getAttribute('data-goto-altar-create') || 'charm_infuse') as any;
      const tUid = altarBtn.getAttribute('data-altar-target-uid') || null;
      InventoryWorkspace.navigateToAltarCreation(kind, tUid);
      return;
    }

    // 2) 通货与信物页 -> 去基德赌博（携带行囊返回上下文）
    if (target.closest('[data-goto-gamble]')) {
      InventoryWorkspace.navigateToAltarCreation('item_workshop', null, 'gamble');
      return;
    }

    // 3) 随从分栏「仅显示可用装备」快捷同步到寻猎条件 (§2.1)
    if (target.closest('[data-toggle-merc-usable-filter]')) {
      const cid = InventoryWorkspace.getActiveEquipContainer();
      InventoryWorkspace.updateFilterState(cid, prev => ({
        ...prev,
        hunt: { ...prev.hunt, mercUsable: !prev.hunt.mercUsable },
      }), true);
      return;
    }

    // 4) 条件摘要标签删除 / 清除全部 / 空态跳转 / 仓库整仓统计快捷筛选
    const rmTagBtn = target.closest('[data-remove-filter-tag]');
    if (rmTagBtn) {
      const key = rmTagBtn.getAttribute('data-remove-filter-tag') || '';
      const cid = InventoryWorkspace.getActiveEquipContainer();
      InventoryWorkspace.updateFilterState(cid, prev => removeActiveFilterTag(prev, key), true);
      return;
    }
    if (target.closest('#btnClearAllInvFilters') || target.closest('[data-clear-empty-filters]')) {
      InventoryWorkspace.clearAllFiltersForActiveContainer();
      return;
    }
    const jumpPaneBtn = target.closest('[data-jump-pane]');
    if (jumpPaneBtn) {
      InventoryWorkspace.switchRightPane((jumpPaneBtn.getAttribute('data-jump-pane') || 'stash') as any);
      return;
    }
    if (target.closest('[data-bag-quick-new]')) {
      InventoryWorkspace.updateFilterState('bag', prev => ({ ...prev, hunt: { ...prev.hunt, isNew: !prev.hunt.isNew } }), true);
      return;
    }
    const stashStatBtn = target.closest('[data-stash-quick-stat]');
    if (stashStatBtn) {
      const kind = stashStatBtn.getAttribute('data-stash-quick-stat') || '';
      InventoryWorkspace.updateFilterState('stash', prev => {
        const nextQual = (['unique', 'set', 'runeword'].includes(kind) ? kind : 'all') as any;
        return {
          ...prev,
          quality: prev.quality === nextQual ? 'all' : nextQual,
          hunt: { ...prev.hunt, runewordBase: false, pendingSocketBase: false },
        };
      }, true);
      return;
    }

    // 5) P2 多选操作栏委托
    const msActBtn = target.closest('[data-ms-act]') as HTMLButtonElement | null;
    if (msActBtn && !msActBtn.disabled) {
      const act = msActBtn.getAttribute('data-ms-act') || '';
      const cid = InventoryWorkspace.getActiveEquipContainer();
      if (act === 'exit') {
        InventoryWorkspace.exitMultiSelect();
        renderInventoryView();
      } else if (act === 'clear_selection') {
        InventoryWorkspace.multiSelect.uids.clear();
        renderInventoryView();
      } else if (act === 'select_filtered') {
        // §6.1 全选指所有当前筛选结果（含滚动区外项目），不是整个容器
        const container = cid === 'bag' ? Game.bag : Game.stash;
        const pipe = evaluateContainerPipeline(container, cid, InventoryWorkspace.filters[cid]);
        InventoryWorkspace.multiSelect.uids = new Set(pipe.displayUids);
        renderInventoryView();
      } else if (act === 'lock') {
        InventoryWorkspace.openBatchPreviewForKind('multiselect_lock', msActBtn);
      } else if (act === 'unlock') {
        InventoryWorkspace.openBatchPreviewForKind('multiselect_unlock', msActBtn);
      } else if (act === 'transfer') {
        InventoryWorkspace.openBatchPreviewForKind('multiselect_transfer', msActBtn);
      } else if (act === 'salvage') {
        InventoryWorkspace.openBatchPreviewForKind('multiselect_salvage', msActBtn);
      }
      return;
    }

    const msInspBtn = target.closest('[data-ms-inspect]') as HTMLElement | null;
    if (msInspBtn) {
      e.stopPropagation();
      const id = msInspBtn.getAttribute('data-ms-inspect') || '';
      if (id) InventoryWorkspace.selectEquipmentUid(id, msInspBtn);
      return;
    }

    // 6) 卡片快捷上锁
    const qLockBtn = target.closest('[data-quick-lock]');
    if (qLockBtn) {
      e.stopPropagation();
      const qUid = qLockBtn.getAttribute('data-quick-lock');
      const foundLock = qUid ? findItemAnywhere(qUid) : null;
      if (foundLock) {
        foundLock.item.locked = !foundLock.item.locked;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(foundLock.item.locked ? `已锁定【${foundLock.item.displayName}】` : `已解锁【${foundLock.item.displayName}】`, foundLock.item.locked ? 'gold' : 'info');
        renderInventoryView();
      }
      return;
    }

    // 7) 检视台上下件翻页、折叠装备改造、更多菜单与底部弹层关闭
    const browseBtn = target.closest('[data-browse-step]');
    if (browseBtn && typeof RuinsUxRuntime !== 'undefined') {
      const step = Number(browseBtn.getAttribute('data-browse-step')) || 1;
      const arr = RuinsUxRuntime._lastFilteredVaultUids || [];
      if (arr.length > 1) {
        const curI = Math.max(0, arr.indexOf(Game.selectedItemUid));
        const nextI = (curI + step + arr.length) % arr.length;
        Game.selectedItemUid = arr[nextI];
        InventoryWorkspace.selectedSpecial = null;
        InventoryWorkspace.inlineForgeExpanded = false;
        InventoryWorkspace.inspectorMoreOpen = false;
        (Game as any)._armedSalvageUid = '';
        (Game as any)._armedGolemUid = '';
        renderInventoryView();
      }
      return;
    }
    if (target.closest('[data-toggle-inline-forge]')) {
      InventoryWorkspace.inlineForgeExpanded = !InventoryWorkspace.inlineForgeExpanded;
      InventoryWorkspace.renderUnifiedInspector();
      return;
    }
    if (target.closest('[data-toggle-insp-more]')) {
      InventoryWorkspace.inspectorMoreOpen = !InventoryWorkspace.inspectorMoreOpen;
      InventoryWorkspace.renderUnifiedInspector();
      return;
    }
    if (target.closest('[data-close-mob-inspector]') || target.id === 'mobInvSheetBackdrop') {
      InventoryWorkspace.closeMobileInspectorSheet(true);
      return;
    }

    // 8) 可立即制作符语提示按钮（查看不扣料）
    const openRwConfirmBtn = target.closest('[data-open-rw-confirm]') as HTMLElement | null;
    if (openRwConfirmBtn) {
      const rwId = openRwConfirmBtn.getAttribute('data-open-rw-confirm') || '';
      const hUid = openRwConfirmBtn.getAttribute('data-rw-host-uid') || '';
      if (rwId && hUid) InventoryWorkspace.openRunewordConfirmModal(hUid, rwId, openRwConfirmBtn);
      return;
    }
    const openRwListBtn = target.closest('[data-open-rw-list]') as HTMLElement | null;
    if (openRwListBtn) {
      const hUid = openRwListBtn.getAttribute('data-open-rw-list') || '';
      if (hUid) InventoryWorkspace.openRunewordRecipeListModal(hUid, openRwListBtn);
      return;
    }

    // 9) 主穿戴动作（含戒指/双持自动选位弹层）与跨对象穿戴
    const priEquipBtn = target.closest('[data-primary-equip]') as HTMLElement | null;
    if (priEquipBtn) {
      const u = priEquipBtn.getAttribute('data-primary-equip') || '';
      const f = u ? findItemAnywhere(u) : null;
      if (f) InventoryWorkspace.handlePrimaryEquipAction(f.item, priEquipBtn);
      return;
    }
    const forceHeroBtn = target.closest('[data-force-hero-equip]') as HTMLElement | null;
    if (forceHeroBtn) {
      const u = forceHeroBtn.getAttribute('data-force-hero-equip') || '';
      const f = u ? findItemAnywhere(u) : null;
      if (f) {
        const prevActor = InventoryWorkspace.leftActor;
        InventoryWorkspace.leftActor = 'hero';
        const res = resolveLegalHeroEquipOptions(f.item);
        InventoryWorkspace.leftActor = prevActor;
        if (res.legalOptions.length === 0) {
          showToast(res.primaryFailReason, 'warn');
        } else if (!res.requiresSlotPicker || res.legalOptions.length === 1) {
          InventoryWorkspace.executeEquipToExactSlot(f.item.uid, res.legalOptions[0].slot);
        } else {
          const prevA2 = InventoryWorkspace.leftActor;
          InventoryWorkspace.leftActor = 'hero';
          InventoryWorkspace.handlePrimaryEquipAction(f.item, forceHeroBtn);
          InventoryWorkspace.leftActor = prevA2;
        }
      }
      return;
    }
    const directMercBtn = target.closest('[data-equip-merc-direct]');
    if (directMercBtn && Game.selectedItemUid) {
      const mSlot = directMercBtn.getAttribute('data-equip-merc-direct') || '';
      if (mSlot) InventoryWorkspace.executeEquipToExactSlot(Game.selectedItemUid, mSlot);
      return;
    }

    // 10) 非装备对象（护符 / 符文 / 宝珠）选中与检视台操作
    if (target.closest('[data-show-all-runes]')) {
      InventoryWorkspace.runesOwnedOnly = false;
      renderInventoryView();
      return;
    }
    const selRuneBtn = target.closest('[data-select-rune]') as HTMLElement | null;
    if (selRuneBtn) {
      const rid = selRuneBtn.getAttribute('data-select-rune') || '';
      if (rid) InventoryWorkspace.selectSpecialObject({ kind: 'rune', runeId: rid }, selRuneBtn);
      return;
    }
    const spCharmBtn = target.closest('[data-sp-charm-act]');
    if (spCharmBtn) {
      const cAct = spCharmBtn.getAttribute('data-sp-charm-act') || '';
      const cUid = spCharmBtn.getAttribute('data-sp-charm-uid') || '';
      if (!cUid) return;
      if (cAct === 'unequip') {
        Stage6Runtime.unequipCharmToReserve(cUid);
        if (InventoryWorkspace.selectedSpecial?.kind === 'charm') {
          InventoryWorkspace.selectedSpecial = { kind: 'charm', uid: cUid, source: 'reserve' };
        }
        renderInventoryView();
      } else if (cAct === 'place') {
        Stage6Runtime.autoPlaceFromReserve(cUid);
        const nowPlaced = (Stage6Runtime.placedCharms || []).some((p: any) => p?.charm?.uid === cUid);
        if (InventoryWorkspace.selectedSpecial?.kind === 'charm') {
          InventoryWorkspace.selectedSpecial = { kind: 'charm', uid: cUid, source: nowPlaced ? 'placed' : 'reserve' };
        }
        renderInventoryView();
      } else if (cAct === 'lock') {
        const res = InventoryWorkspace.resolveCharmObject(cUid);
        if (res) {
          res.charm.locked = !res.charm.locked;
          if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
          renderInventoryView();
        }
      } else if (cAct === 'salvage') {
        if (Stage6Runtime.salvageReserveCharm(cUid)) {
          InventoryWorkspace.selectedSpecial = null;
          InventoryWorkspace.closeMobileInspectorSheet(false);
          renderInventoryView();
        }
      }
      return;
    }
    const spJwlLock = target.closest('[data-sp-jewel-lock]');
    if (spJwlLock && Array.isArray(Game.drawer?.customJewels)) {
      const jUid = spJwlLock.getAttribute('data-sp-jewel-lock') || '';
      const foundJ = Game.drawer.customJewels.find((x: any) => x && x.uid === jUid);
      if (foundJ) {
        foundJ.locked = !foundJ.locked;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
        renderInventoryView();
      }
      return;
    }
    const spJwlSalv = target.closest('[data-sp-jewel-salvage]');
    if (spJwlSalv) {
      const jUid = spJwlSalv.getAttribute('data-sp-jewel-salvage') || '';
      if (jUid && salvageSingleCustomJewel(jUid)) {
        InventoryWorkspace.selectedSpecial = null;
        InventoryWorkspace.closeMobileInspectorSheet(false);
        renderInventoryView();
      }
      return;
    }
    if (target.closest('[data-sp-goto-ws-runeword]')) {
      InventoryWorkspace.navigateToAltarCreation('item_workshop', null, 'runeword');
      return;
    }

    // 11) 装备卡片选择（多选模式下切换当前容器勾选；长按刚触发时跳过 click 防反选）
    const selBtn = target.closest('.item-select-btn') as HTMLElement | null;
    if (selBtn) {
      const id = selBtn.getAttribute('data-select-uid') || '';
      if (!id) return;
      if (itemLongPressTriggeredUid === id) {
        itemLongPressTriggeredUid = '';
        return;
      }
      const inGrid = Boolean(selBtn.closest('#inventoryItemsGrid'));
      if (inGrid && InventoryWorkspace.multiSelect.active) {
        if (InventoryWorkspace.multiSelect.uids.has(id)) InventoryWorkspace.multiSelect.uids.delete(id);
        else InventoryWorkspace.multiSelect.uids.add(id);
        renderInventoryView();
        return;
      }
      InventoryWorkspace.selectEquipmentUid(id, selBtn);
      return;
    }

    // 12) 单次符文合阶
    const upBtn = target.closest('.up-rune-btn') as HTMLButtonElement | null;
    if (upBtn && !upBtn.disabled) {
      const rid = upBtn.getAttribute('data-up-rune') || '';
      const idx = RUNES.findIndex(r => r.id === rid);
      if (idx < 0) return;
      if (idx + 1 >= RUNES.length) {
        showToast('33# 萨德 (Zod) 已是最高阶永恒符文，无法继续向上合成', 'info');
        return;
      }
      const need = RUNES[idx].order >= 21 ? 2 : 3;
      if ((Game.drawer.runes[rid] || 0) < need) {
        showToast(`符文数量不足：合成下一阶【${RUNES[idx + 1].name}】需要 ${need} 颗【${RUNES[idx].name}】`, 'warn');
        return;
      }
      Game.drawer.runes[rid] -= need;
      const nextR = RUNES[idx + 1];
      Game.drawer.runes[nextR.id] = (Game.drawer.runes[nextR.id] || 0) + 1;
      Game.grail.runes.add(nextR.id);
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
      SoundFx.runeDrop(nextR.order);
      showToast(`赫拉迪姆符文升阶：消耗 ${need} 颗【${RUNES[idx].name}】成功合成【${nextR.name}】！`, 'gold');
      renderAll();
      return;
    }

    // 13) 统一检视台装备操作 (data-act)
    const actBtn = target.closest('.insp-act-btn');
    if (actBtn && Game.selectedItemUid) {
      const act = actBtn.getAttribute('data-act');
      if (!act) return;
      const found = findItemAnywhere(Game.selectedItemUid);
      if (!found) return;
      const { item, loc, idx } = found;

      if (act === 'toggle_item_lock') {
        item.locked = !item.locked;
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(item.locked ? `已为【${item.identified ? item.displayName : '未鉴定装备'}】开启 🔒保护锁` : '已解除锁定保护', item.locked ? 'gold' : 'info');
        renderAll();
        return;
      } else if (act === 'identify') {
        item.identified = true;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        SoundFx.uniqueDrop();
        showToast(`鉴定揭晓：【${item.displayName}】`, 'gold');
        renderAll();
      } else if (act === 'unequip_item' && loc === 'equipped') {
        const eqSlot = found.slot;
        const canStash = typeof ChronicleRuntime === 'undefined' || ChronicleRuntime.canAccessSharedStashHere();
        if (canStash) {
          Game.equipped[eqSlot] = null;
          Game.stash.unshift(item);
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
          showToast(`已将【${item.displayName}】安全卸下并存入共享仓库`, 'info');
        } else {
          const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
          if (Game.bag.length >= maxBagCap) {
            showToast(`深渊战斗中无法直存仓库，且随身背包已满 (${Game.bag.length}/${maxBagCap})！`, 'warn');
            return;
          }
          Game.equipped[eqSlot] = null;
          Game.bag.push(item);
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined') {
            ChronicleRuntime.rebalanceDualSatchel(item);
            ChronicleRuntime.syncLedgerScopesAndSave();
          }
          showToast(`已在裂隙内将【${item.displayName}】卸下至随身背包`, 'info');
        }
        renderAll();
      } else if (act === 'transfer_to_merc' && loc === 'equipped') {
        const mSlot = getMercTargetSlotForHeroGear(item);
        if (!mSlot) return;
        const eqChk = checkCanEquipToTarget(item, mSlot);
        if (!eqChk.ok) {
          showToast(`随从穿戴未达标：需要 Lv.${eqChk.req.reqLvl}${eqChk.req.reqStr ? ` / 力量 ${eqChk.req.reqStr}` : ''}`, 'warn');
          return;
        }
        const prevMerc = Game.equipped[mSlot];
        Game.equipped[found.slot] = null;
        Game.equipped[mSlot] = item;
        if (prevMerc) {
          if ((BASES[prevMerc.baseId]?.slot || '') === found.slot && checkCanEquipToTarget(prevMerc, found.slot).ok) {
            Game.equipped[found.slot] = prevMerc;
          } else {
            returnReplacedGearToSafeContainer(prevMerc);
          }
        }
        syncLiveVitalsToAggregatedCaps();
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(`已将【${item.displayName}】转授给【${getActiveMercSpec().shortTab}】穿戴！`, 'gold');
        renderAll();
      } else if (act === 'transfer_to_hero' && loc === 'equipped') {
        const hSlot = BASES[item.baseId]?.slot;
        if (!hSlot || hSlot.startsWith('merc_')) return;
        const eqChk = checkCanEquipToTarget(item, hSlot);
        if (!eqChk.ok) {
          showToast(eqChk.reason, 'warn');
          return;
        }
        const prevHero = Game.equipped[hSlot];
        Game.equipped[found.slot] = null;
        Game.equipped[hSlot] = item;
        if (prevHero) returnReplacedGearToSafeContainer(prevHero);
        if (hSlot === 'weapon') reconcileIncompatibleOffhand('weapon');
        syncLiveVitalsToAggregatedCaps();
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(`已将【${item.displayName}】从随从转交主角穿戴！`, 'gold');
        renderAll();
      } else if (act === 'equip_alt_swap' && loc !== 'equipped') {
        const baseObj = BASES[item.baseId];
        if (!baseObj || (baseObj.slot !== 'weapon' && baseObj.slot !== 'shield')) return;
        const curPriForAlt = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? (ChronicleRuntime.getActiveSlot()?.primaryMastery || '') : '';
        const altSlot = baseObj.slot === 'weapon'
          ? ((Game.equipped.alt_weapon && !Game.equipped.alt_shield && isOffhandDualWieldEligible(item.baseId, curPriForAlt)) ? 'alt_shield' : 'alt_weapon')
          : 'alt_shield';
        InventoryWorkspace.executeEquipToExactSlot(item.uid, altSlot);
      } else if (act === 'toggle_lockbox' && loc === 'bag') {
        ChronicleRuntime.togglePinLockbox(item.uid);
        renderAll();
      } else if (act === 'forge_iron_golem' && loc !== 'equipped') {
        if (item.locked) {
          showToast('该装备已开启【🔒保护锁】！如需献祭铸造钢铁石魔，请先解除锁定', 'warn');
          return;
        }
        const isValuableGolem = Boolean(item.activeRunewordId || item.quality === 'unique' || item.quality === 'set' || item.quality === 'crafted');
        const nowTsGolem = Date.now();
        if (isValuableGolem && ((Game as any)._armedGolemUid !== item.uid || nowTsGolem - ((Game as any)._armedGolemTs || 0) > 4500)) {
          (Game as any)._armedGolemUid = item.uid;
          (Game as any)._armedGolemTs = nowTsGolem;
          showToast(`⚠【防误献祭保护】4.5 秒内再次点击确认吞噬珍品【${item.displayName}】铸造钢铁石魔`, 'warn');
          return;
        }
        (Game as any)._armedGolemUid = '';
        ChronicleRuntime.sacrificeItemToIronGolem(item, loc, idx);
        renderAll();
      } else if (act === 'to_stash' && loc === 'bag') {
        if (!ChronicleRuntime.canAccessSharedStashHere()) {
          showToast('深渊战斗中无法直接远程存入共享仓库！请推进至古路点撤离，或锁入 4 格保险匣后回城。', 'warn');
          return;
        }
        item._inLockbox = false;
        item._pinnedLockbox = false;
        Game.bag.splice(idx, 1);
        ChronicleRuntime.rebalanceDualSatchel();
        Game.stash.unshift(item);
        if ((Game as any).autoSortOnDeposit !== false) {
          sortInventoryContainer(Game.stash, (Game as any).invSortMode || 'slot_category', false);
        }
        ChronicleRuntime.syncLedgerScopesAndSave();
        showToast('已安全存入共享仓库！', 'info');
        renderAll();
      } else if (act === 'to_bag' && loc === 'stash') {
        if (!ChronicleRuntime.canAccessSharedStashHere()) {
          showToast('深渊战斗中无法远程从共享仓库取物！请返回营地或推进至古路点操作。', 'warn');
          return;
        }
        const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
        if (Game.bag.length >= maxBagCap) {
          showToast(`随身背包已满 (${Game.bag.length}/${maxBagCap})！请先腾出空位或卸下护身符扩容。`, 'warn');
          return;
        }
        Game.stash.splice(idx, 1);
        item._inLockbox = false;
        Game.bag.unshift(item);
        ChronicleRuntime.rebalanceDualSatchel(item);
        ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(`已将【${item.identified ? item.displayName : '未鉴定物品'}】取回随身背包！`, 'info');
        renderAll();
      } else if (act === 'sell_soj_dclone' && loc !== 'equipped') {
        if (item.locked) {
          showToast('该乔丹之石已开启【🔒保护锁】！如需献祭召唤地表魔君，请先解除锁定', 'warn');
          return;
        }
        if (loc === 'bag') {
          Game.bag.splice(idx, 1);
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.rebalanceDualSatchel();
        } else {
          Game.stash.splice(idx, 1);
        }
        if (typeof ChronicleRuntime !== 'undefined') {
          delete ChronicleRuntime.itemsLedger[item.uid];
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        Game.selectedItemUid = null;
        pushLog('【世界事件献祭】你向庇护所商人售出了 1 枚【乔丹之石 (SoJ)】！大地震颤不已……', 'text-amber-300 font-bold');
        Stage7Runtime.triggerWorldEventDiabloClone(false, true);
        switchMainTab('battle');
        return;
      } else if (act === 'salvage' && loc !== 'equipped') {
        if (item.locked) {
          showToast('该装备已开启【🔒保护锁】！请先解锁后再分解', 'warn');
          return;
        }
        const isHighValSalv = Boolean(item.activeRunewordId || item.quality === 'unique' || item.quality === 'set' || item.quality === 'crafted' || getUsedSocketCount(item) > 0);
        const nowTsSalv = Date.now();
        if (isHighValSalv && ((Game as any)._armedSalvageUid !== item.uid || nowTsSalv - ((Game as any)._armedSalvageTs || 0) > 4500)) {
          (Game as any)._armedSalvageUid = item.uid;
          (Game as any)._armedSalvageTs = nowTsSalv;
          showToast(`⚠【珍品防误拆】4.5 秒内再次点击「分解」确认销毁【${item.identified ? item.displayName : '未鉴定珍品'}】`, 'warn');
          return;
        }
        (Game as any)._armedSalvageUid = '';
        if (loc === 'bag') {
          Game.bag.splice(idx, 1);
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.rebalanceDualSatchel();
        } else {
          Game.stash.splice(idx, 1);
        }
        const salGold = 480 + (item.ilvl || 20) * 28;
        Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + salGold;
        Game.drawer.materials.arcane_dust += 5;
        Game.drawer.materials.blacksmith_shard += 2;
        if (typeof ChronicleRuntime !== 'undefined') {
          delete ChronicleRuntime.itemsLedger[item.uid];
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        Game.selectedItemUid = null;
        InventoryWorkspace.closeMobileInspectorSheet(false);
        showToast(`已分解【${item.identified ? item.displayName : '未鉴定装备'}】→ 金币 +${salGold}, 粉尘 +5, 碎块 +2`, 'info');
        renderAll();
      } else if (act === 'send_ws') {
        Game.wsSelectedHostUid = item.uid;
        const canSocketZero = !item.corrupted && (item.sockets || 0) === 0 && (BASES[item.baseId]?.maxSoc || 0) > 0 && (item.quality === 'normal' || item.quality === 'superior');
        let wsTargetTab = 'corrupt';
        if (canSocketZero) {
          wsTargetTab = 'cube_socket';
        } else if (isCraftableRareOrOrange(item) && !item.corrupted && (item.forgingPotential || 0) > 0) {
          wsTargetTab = 'fp';
        } else if (item.sockets > 0 && !item.activeRunewordId) {
          wsTargetTab = 'runeword';
        } else if (typeof getEligibleEliteUpgradeBaseId === 'function' && getEligibleEliteUpgradeBaseId(item)) {
          wsTargetTab = 'cube_socket';
        }
        InventoryWorkspace.navigateToAltarCreation('item_workshop', item.uid, wsTargetTab);
      }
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
  const handleMercQuickAction = (e) => {
    const mtBtn = (e.target as HTMLElement).closest('[data-merc-type]');
    if (mtBtn) {
      switchMercenaryContract(mtBtn.getAttribute('data-merc-type'));
      return;
    }
    const ab = (e.target as HTMLElement).closest('.merc-aura-btn');
    if (ab) {
      Game.mercAura = ab.getAttribute('data-merc-aura');
      const spec = getActiveMercSpec();
      const stObj = spec.stances.find(s => s[0] === Game.mercAura) || spec.stances[0];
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
    trackBar.addEventListener('click', e => {
      const mBtn = (e.target as HTMLElement).closest('[data-track-mode]');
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
    wpDirectPanel.addEventListener('click', e => {
      const target = e.target as HTMLElement;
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
        const oath = ChronicleRuntime.getActiveHellTormentSpec?.(sl);
        openWaypointSwitchConfirmV42(wpId, sl?.difficulty || 'normal', oath?.tier ?? 0);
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
        const oath = ChronicleRuntime.getActiveHellTormentSpec?.(sl);
        const check = validateWaypointSwitchCommitV42({
          sl,
          draft: getWaypointUiStateV42().confirmDraft,
          currentDifficulty: sl?.difficulty || 'normal',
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
        closeWaypointPreviewPanelV42();
        ChronicleRuntime.selectDirectWaypoint(check.waypointId);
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
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.renamingSlotId) {
          ChronicleRuntime.renameCharacterSlot(ChronicleRuntime.renamingSlotId, inpRenVal.value);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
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
      const sl = ChronicleRuntime.slots.find(s => s.slotId === ChronicleRuntime.renamingSlotId) || ChronicleRuntime.getActiveSlot();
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

  // 工坊视图交互（含 v101 行囊转场原路返回横幅与四类造物专页事件）
  document.getElementById('workshopReturnContextBanner')?.addEventListener('click', e => {
    const retBtn = (e.target as HTMLElement).closest('[data-altar-return]');
    if (!retBtn) return;
    const kind = retBtn.getAttribute('data-altar-return');
    if (kind === 'back') {
      InventoryWorkspace.returnFromAltarToInventory();
    } else if (kind === 'dismiss') {
      InventoryWorkspace.altarReturnContext = null;
      InventoryWorkspace.renderWorkshopReturnBanner();
    }
  });

  document.getElementById('workshopSubNav')?.addEventListener('click', e => {
    WorkshopWorkspace.handleSubNavClick(e);
  });

  const wsAreaEl = document.getElementById('workshopContentArea');
  if (wsAreaEl) {
    wsAreaEl.addEventListener('change', e => {
      WorkshopWorkspace.handleContentChange(e);
    });
    wsAreaEl.addEventListener('compositionstart', () => {
      WorkshopWorkspace.isRwSearchComposing = true;
    });
    wsAreaEl.addEventListener('compositionend', e => {
      WorkshopWorkspace.isRwSearchComposing = false;
      WorkshopWorkspace.handleContentInput(e);
    });
    wsAreaEl.addEventListener('input', e => {
      WorkshopWorkspace.handleContentInput(e);
    });
    wsAreaEl.addEventListener('click', e => {
      WorkshopWorkspace.handleContentClick(e);
    });
  }

  document.getElementById('workshopPickerModal')?.addEventListener('click', e => {
    WorkshopWorkspace.handlePickerModalClick(e);
  });
  document.getElementById('workshopConfirmModal')?.addEventListener('click', e => {
    WorkshopWorkspace.handleConfirmModalClick(e);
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
  document.getElementById('btnCodexCrossPageReturn')?.addEventListener('click', () => popCrossPageOrigin());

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
      pushCrossPageOrigin('grail');
      SanctuaryBuildAndCodex.codexTab = targetTab;
      SanctuaryBuildAndCodex.codexQuery = '';
      const cInp = document.getElementById('inpInGameCodexSearch') as HTMLInputElement | null;
      if (cInp) cInp.value = '';
      switchMainTab('codex');
      SanctuaryBuildAndCodex.renderCodexView(true);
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
        const tk = cardEl.getAttribute('data-grail-card-open') || '';
        (Game as any)._grailPinnedTipKey = (Game as any)._grailPinnedTipKey === tk ? '' : tk;
        renderGrailView(true);
      }
    } else if (e.key === 'Escape') {
      const phDrawer = document.getElementById('grailPhantomChallengeDrawer');
      if (phDrawer && !phDrawer.classList.contains('hidden')) {
        phDrawer.classList.add('hidden');
        document.getElementById('btnTogglePhantomChallengeDrawer')?.setAttribute('aria-expanded', 'false');
        document.getElementById('btnTogglePhantomChallengeDrawer')?.focus();
        return;
      }
      if ((Game as any)._grailPinnedTipKey) {
        (Game as any)._grailPinnedTipKey = '';
        renderGrailView(true);
        return;
      }
      const side = document.getElementById('grailSidebarPanel');
      if (side && typeof window !== 'undefined' && window.innerWidth < 1024 && !side.classList.contains('hidden')) {
        side.classList.add('hidden');
        document.getElementById('btnToggleGrailVolumeDrawer')?.setAttribute('aria-expanded', 'false');
        document.getElementById('btnToggleGrailVolumeDrawer')?.focus();
      }
    }
  });

  document.getElementById('view-codex')?.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const nav = document.getElementById('codexSubTabNav');
      if (nav && typeof window !== 'undefined' && window.innerWidth < 1024 && !nav.classList.contains('hidden')) {
        nav.classList.add('hidden');
        nav.classList.remove('flex');
        document.getElementById('btnToggleCodexNavDrawer')?.setAttribute('aria-expanded', 'false');
        document.getElementById('btnToggleCodexNavDrawer')?.focus();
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
    showToast('已填入标准 PD3.1 满配电法构筑码，点击下方按钮即可召唤切磋！', 'info');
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
        activeEl.blur();
        return;
      }
      const archModal = document.getElementById('campfireArchiveManageModal');
      if (archModal && !archModal.classList.contains('hidden')) {
        e.preventDefault();
        archModal.classList.add('hidden');
        document.getElementById('btnCampfireOpenArchiveManage')?.focus();
        return;
      }
      const campModal = document.getElementById('campfireHallModal');
      if (campModal && !campModal.classList.contains('hidden') && typeof SanctuaryBuildAndCodex !== 'undefined') {
        e.preventDefault();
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
        charMore.classList.add('hidden');
        document.getElementById('btnCharToggleMoreMenu')?.focus();
        return;
      }
      const charSmart = document.getElementById('charSmartAllocDropdown');
      if (charSmart && !charSmart.classList.contains('hidden')) {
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
