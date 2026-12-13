/**
 * UI Event Delegation & Main Loop Timer Router (`src/ui-shell/controllers/eventRouter.ts`)
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, HORADRIC_JEWELS,
  ATLAS_NODES, MERC_ARCHETYPES, CLAW_BASE_IDS, isOffhandDualWieldEligible
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import {
  socketRuneIntoItem, socketJewelIntoItem, carveRandomJewelWithDust,
  carveKeystoneJewelWithShard, salvageUnlockedCustomJewels, salvageImperfectCustomJewels, reconcileIncompatibleOffhand,
  bulkCombineRunesWithReserve, unsocketWithHel, checkCanEquipToTarget,
  swapHeroWeaponSet, syncLiveVitalsToAggregatedCaps, returnReplacedGearToSafeContainer,
  autoEquipHigherIlvlFromBag, upgradeItemBaseToElite, getActiveMercSpec,
  isItemCompatibleWithActiveMercWeapon, getMercTargetSlotForHeroGear,
  switchMercenaryContract, getHeroAggregatedStats, getMercAggregatedStats,
  buildExpeditionMap, spawnWaveForCurrentNode, stepSingleTick,
  extractBagToStash, drinkBeltPotion, reviveMercenaryWithGold, findItemAnywhere, runFpCraft,
  runLpFusion, corruptWithWorldstone, simulateOfflineTwoHours,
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
import { sortInventoryContainer } from '../../core-sim';

export function closeTopHeaderDrawers() {
  const rDrw = document.getElementById('rosterCollapseDrawer');
  const eDrw = document.getElementById('sanctuaryEngineDrawer');
  if (rDrw) rDrw.classList.add('hidden');
  if (eDrw) eDrw.classList.add('hidden');
}

export function switchMainTab(tabId) {
  HoradricHoverTooltip.hide();
  closeTopHeaderDrawers();
  let resolvedTab = tabId;
  if (tabId === 'gambit') {
    resolvedTab = 'workshop';
    Game.workshopTab = 'atlas_embed';
    syncWorkshopTabStyles();
  }
  const ALL_MAIN_SECTIONS = ['battle', 'character', 'inventory', 'workshop', 'grail', 'codex'];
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
  Game.activeTab = resolvedTab;
  for (const sec of ALL_MAIN_SECTIONS) {
    const el = document.getElementById('view-' + sec);
    if (el) el.classList.toggle('hidden', sec !== resolvedTab);
  }
  const backBtn = document.getElementById('btnCodexBackToBattle');
  if (backBtn) {
    backBtn.textContent = noActiveHero ? '← 返回篝火创建先驱' : '← 返回征战';
  }
  if (typeof Stage9Runtime !== 'undefined') Stage9Runtime.syncDockActiveTab(resolvedTab);
  document.querySelectorAll('.tab-btn').forEach(btn => {
    const wasHidden = btn.classList.contains('hidden');
    const t = btn.getAttribute('data-tab');
    const active = t === resolvedTab;
    const padCls = btn.id === 'btnTopOpenCodex' ? 'px-2 py-1' : 'px-2.5 py-1';
    btn.className = (active
      ? `tab-btn ${padCls} text-xs font-semibold ruin-btn-ember`
      : `tab-btn ${padCls} text-xs font-semibold ruin-btn` + (t === 'codex' ? ' text-[#d6be8a]' : '')) + (wasHidden && !active ? ' hidden' : '');
  });
  renderAll();
}

export function restartLoopTimer() {
  if (typeof Stage8Runtime !== 'undefined') {
    Stage8Runtime.restartAntiThrottleClock();
    return;
  }
  if (Game.timerId) clearInterval(Game.timerId);
  const intervalMs = Game.speedMult === 5 ? 16 : Game.speedMult === 2 ? 20 : 40;
  const ticksPerStep = Game.speedMult === 5 ? 2 : 1;
  Game.timerId = setInterval(() => {
    if (Game.paused) return;
    for (let i = 0; i < ticksPerStep; i++) stepSingleTick();
    renderHud();
    renderBattleDynamic();
  }, intervalMs);
}

export function bindAllEvents() {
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
    Game.paused = !Game.paused;
    (e.currentTarget as HTMLElement).textContent = Game.paused ? '▶ 继续' : '暂停';
    showToast(Game.paused ? '已暂停 25fps 帧引擎' : '已恢复 25fps 帧引擎运行', 'info');
  });

  document.getElementById('btnCycleSpeed').addEventListener('click', e => {
    Game.speedMult = Game.speedMult === 1 ? 2 : Game.speedMult === 2 ? 5 : 1;
    (e.currentTarget as HTMLElement).textContent = `${Game.speedMult}x (${Game.speedMult * 25}fps)`;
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
  bindMobileSegmentedBar('mobInvSubTabBar', 'data-mob-inv-tab', 'data-mob-inv-pane', () => {
    document.getElementById('itemInspectorBox')?.removeAttribute('data-mob-sheet-open');
    document.getElementById('mobInvSheetBackdrop')?.classList.add('hidden');
  });
  bindMobileSegmentedBar('mobCharSubTabBar', 'data-mob-char-tab', 'data-mob-char-pane');
  bindMobileSegmentedBar('mobBattleDetailSubTabBar', 'data-mob-bdet-tab', 'data-mob-bdet-pane', (chosen) => {
    const rightCol = document.querySelector('[data-mob-bdet-right]');
    if (rightCol) rightCol.classList.toggle('mob-bdet-right-hidden', chosen === 'allies');
  });
  document.querySelector('[data-mob-bdet-right]')?.classList.add('mob-bdet-right-hidden');

  const btnMobCharmInsp = document.getElementById('btnToggleMobCharmInspect');
  if (btnMobCharmInsp) {
    btnMobCharmInsp.addEventListener('click', () => {
      HoradricHoverTooltip.charmTouchInspectMode = !HoradricHoverTooltip.charmTouchInspectMode;
      const on = HoradricHoverTooltip.charmTouchInspectMode;
      btnMobCharmInsp.textContent = on ? '🔍 点检:开' : '🔍 点检:关';
      btnMobCharmInsp.className = on
        ? 'md:hidden px-2 py-1 rounded text-[11px] font-semibold border border-sky-400 bg-sky-950 text-sky-100'
        : 'md:hidden px-2 py-1 rounded text-[11px] font-semibold border border-sky-600/60 bg-stone-900 text-sky-200';
      showToast(on ? '已开启护符点检模式：轻点任意护身符可查看完整词缀而不触发装卸' : '已返回护符装卸模式：轻点护身符直接摆入或卸下', 'info');
    });
  }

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

  document.getElementById('btnExtractToStash').addEventListener('click', () => extractBagToStash(false));
  const btnBattleAutoEq = document.getElementById('btnBattleQuickAutoEquip');
  if (btnBattleAutoEq) btnBattleAutoEq.addEventListener('click', () => autoEquipHigherIlvlFromBag());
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
  const btnQuickFlt = document.getElementById('btnQuickToggleLootFilter');
  if (btnQuickFlt) {
    btnQuickFlt.addEventListener('click', () => {
      const nextOn = !(Game.filter.ignoreWhite && Game.filter.salvageMagic);
      Game.filter.ignoreWhite = nextOn;
      Game.filter.salvageMagic = nextOn;
      syncLootFilterControlsUI();
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
      showToast(nextOn ? '已开启【深渊白蓝杂物秒拆】：0~1孔普通白板与非4孔蓝装将现场化为金币与粉尘（保留≥2孔底材/4孔蓝盾/无形/超强）' : '已关闭现场杂物秒拆（所有白板蓝装将正常拾取入包）', nextOn ? 'gold' : 'info');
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
      Game.workshopTab = 'gamble';
      syncWorkshopTabStyles();
      switchMainTab('workshop');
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

  document.getElementById('btnShowBagTab').addEventListener('click', e => {
    Game.inventoryTab = 'bag';
    (e.currentTarget as HTMLElement).className = 'px-2.5 py-1 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60';
    document.getElementById('btnShowStashTab').className = 'px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700';
    renderInventoryView();
  });
  document.getElementById('btnShowStashTab').addEventListener('click', e => {
    Game.inventoryTab = 'stash';
    (e.currentTarget as HTMLElement).className = 'px-2.5 py-1 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60';
    document.getElementById('btnShowBagTab').className = 'px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700';
    renderInventoryView();
  });

  document.getElementById('btnIdentifyAll').addEventListener('click', () => {
    let cnt = 0;
    for (const it of [...Game.bag, ...Game.stash]) {
      if (!it.identified) { it.identified = true; cnt++; }
    }
    if (cnt > 0 && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
    SoundFx.runeDrop();
    showToast(cnt > 0 ? `迪卡·凯恩已为你鉴定全部 ${cnt} 件未鉴定物品！` : '当前没有需要鉴定的物品', 'gold');
    renderInventoryView();
  });
  document.getElementById('btnQuickDepositAll').addEventListener('click', () => {
    if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.depositBagToSharedStash === 'function') {
      ChronicleRuntime.depositBagToSharedStash();
    } else {
      extractBagToStash(false);
    }
  });
  const btnAutoEqLeft = document.getElementById('btnAutoEquipBag');
  if (btnAutoEqLeft) btnAutoEqLeft.addEventListener('click', () => autoEquipHigherIlvlFromBag());
  const btnAutoEqRight = document.getElementById('btnAutoEquipBagRight');
  if (btnAutoEqRight) btnAutoEqRight.addEventListener('click', () => autoEquipHigherIlvlFromBag());

  document.getElementById('view-inventory').addEventListener('click', e => {
    const qLockBtn = (e.target as HTMLElement).closest('[data-quick-lock]');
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
    const browseBtn = (e.target as HTMLElement).closest('[data-browse-step]');
    if (browseBtn && typeof RuinsUxRuntime !== 'undefined') {
      const step = Number(browseBtn.getAttribute('data-browse-step')) || 1;
      const arr = RuinsUxRuntime._lastFilteredVaultUids || [];
      if (arr.length > 1) {
        const curI = Math.max(0, arr.indexOf(Game.selectedItemUid));
        const nextI = (curI + step + arr.length) % arr.length;
        Game.selectedItemUid = arr[nextI];
        renderInventoryView();
      }
      return;
    }
    const vaultTabBtn = (e.target as HTMLElement).closest('[data-vault-page]');
    if (vaultTabBtn && typeof RuinsUxRuntime !== 'undefined') {
      RuinsUxRuntime.vaultPage = vaultTabBtn.getAttribute('data-vault-page') || 'all';
      renderInventoryView();
      return;
    }
    if ((e.target as HTMLElement).closest('[data-close-mob-inspector]') || (e.target as HTMLElement).id === 'mobInvSheetBackdrop') {
      const inspBox = document.getElementById('itemInspectorBox');
      const bd = document.getElementById('mobInvSheetBackdrop');
      if (inspBox) inspBox.removeAttribute('data-mob-sheet-open');
      if (bd) bd.classList.add('hidden');
      return;
    }
    const selBtn = (e.target as HTMLElement).closest('.item-select-btn');
    if (selBtn) {
      const id = selBtn.getAttribute('data-select-uid');
      if (id) {
        const fObj = findItemAnywhere(id);
        if (fObj && fObj.item._isNewLoot) delete fObj.item._isNewLoot;
        Game.selectedItemUid = id;
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          const inspBox = document.getElementById('itemInspectorBox');
          const bd = document.getElementById('mobInvSheetBackdrop');
          if (inspBox) inspBox.setAttribute('data-mob-sheet-open', '1');
          if (bd) bd.classList.remove('hidden');
        }
        renderInventoryView();
      }
      return;
    }
    const upBtn = (e.target as HTMLElement).closest('.up-rune-btn');
    if (upBtn) {
      const rid = upBtn.getAttribute('data-up-rune');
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
    const actBtn = (e.target as HTMLElement).closest('.insp-act-btn');
    if (actBtn && Game.selectedItemUid) {
      const act = actBtn.getAttribute('data-act');
      const found = findItemAnywhere(Game.selectedItemUid);
      if (!found) return;
      const { item, loc, idx } = found;

      if (act === 'toggle_item_lock') {
        item.locked = !item.locked;
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(item.locked ? `已为【${item.identified ? item.displayName : '未鉴定装备'}】开启 🔒圣物防误拆/防砖化保护` : '已解除圣物锁定保护', item.locked ? 'gold' : 'info');
        renderAll();
        return;
      } else if (act === 'identify') {
        item.identified = true;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        SoundFx.uniqueDrop();
        showToast(`鉴定揭晓：【${item.displayName}】${item.legendaryPotential ? ` (附带 ★${item.legendaryPotential} LP 传奇潜能！)` : ''}`, 'gold');
        renderAll();
      } else if (act === 'unequip_item' && loc === 'equipped') {
        const eqSlot = found.slot;
        const canStash = typeof ChronicleRuntime === 'undefined' || ChronicleRuntime.canAccessSharedStashHere();
        if (canStash) {
          Game.equipped[eqSlot] = null;
          Game.stash.unshift(item);
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
          showToast(`已将【${item.displayName}】安全卸下并存入公共大箱子`, 'info');
        } else {
          const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
          if (Game.bag.length >= maxBagCap) {
            showToast(`深渊战斗中无法直存大箱子，且随身行囊已满 (${Game.bag.length}/${maxBagCap})！请先到路点撤离或清理空位`, 'warn');
            return;
          }
          Game.equipped[eqSlot] = null;
          Game.bag.push(item);
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined') {
            ChronicleRuntime.rebalanceDualSatchel(item);
            ChronicleRuntime.syncLedgerScopesAndSave();
          }
          showToast(`已在裂隙内将【${item.displayName}】卸下至随身行囊`, 'info');
        }
        renderAll();
      } else if (act === 'transfer_to_merc' && loc === 'equipped') {
        const mSlot = getMercTargetSlotForHeroGear(item);
        if (!mSlot) return;
        const eqChk = checkCanEquipToTarget(item, mSlot);
        if (!eqChk.ok) {
          showToast(`随从穿戴未达标：需要 Lv.${eqChk.req.reqLvl}${eqChk.req.reqStr ? ` / 力量 ${eqChk.req.reqStr}` : ''}（当前随从 Lv.${eqChk.curLvl} / 力 ${eqChk.curStr}）`, 'warn');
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
          showToast((!eqChk.okClass || eqChk.okHandCompat === false) ? eqChk.reason : `主角穿戴未达标：需要 Lv.${eqChk.req.reqLvl}${eqChk.req.reqStr ? ` / 力 ${eqChk.req.reqStr}` : ''}${eqChk.req.reqDex ? ` / 敏 ${eqChk.req.reqDex}` : ''}（可按 [C] 分配属性点）`, 'warn');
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
        const eqChk = checkCanEquipToTarget(item, altSlot);
        if (!eqChk.ok) {
          showToast((!eqChk.okClass || eqChk.okHandCompat === false) ? eqChk.reason : `无法挂入副手：需要 Lv.${eqChk.req.reqLvl}${eqChk.req.reqStr ? ` / 力量 ${eqChk.req.reqStr}` : ''}${eqChk.req.reqDex ? ` / 敏捷 ${eqChk.req.reqDex}` : ''}（当前 Lv.${eqChk.curLvl} / 力 ${eqChk.curStr} / 敏 ${eqChk.curDex}，可按 [C] 加点或镶 15#Hel 减需）`, 'warn');
          return;
        }
        const prevAlt = Game.equipped[altSlot];
        if (loc === 'bag') Game.bag.splice(idx, 1);
        else Game.stash.splice(idx, 1);
        if (prevAlt) returnReplacedGearToSafeContainer(prevAlt);
        Game.equipped[altSlot] = item;
        if (altSlot === 'alt_weapon') reconcileIncompatibleOffhand('alt_weapon');
        syncLiveVitalsToAggregatedCaps();
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        const heroSt = getHeroAggregatedStats();
        showToast(`已将【${item.displayName}】挂入后台副手套装栏${heroSt.cta_from_swap ? '，【战争召唤 BO】已常驻生效！' : ''}`, 'gold');
        renderAll();
      } else if ((act === 'equip' || act === 'equip_offhand_claw' || act === 'equip_offhand_dual' || act === 'equip_ring_2' || act === 'equip_merc_wep' || act === 'equip_merc_gear') && loc !== 'equipped') {
        const baseObj = BASES[item.baseId];
        let slot = act === 'equip_merc_wep'
          ? 'merc_weapon'
          : (act === 'equip_merc_gear'
            ? (baseObj.slot === 'helm' ? 'merc_helm' : 'merc_armor')
            : ((act === 'equip_offhand_claw' || act === 'equip_offhand_dual')
              ? 'shield'
              : (act === 'equip_ring_2' ? 'ring_2' : baseObj.slot)));
        if (slot === 'merc_weapon' && !isItemCompatibleWithActiveMercWeapon(item)) {
          const clsRestr = getItemAllowedClasses(item);
          if (clsRestr) {
            showToast(`职业限制：【${item.displayName}】仅限【${formatAllowedClassesLabel(clsRestr)}】穿戴，随从无法使用！`, 'warn');
          } else {
            showToast(`当前随从【${getActiveMercSpec().name}】仅可使用 (${getActiveMercSpec().allowedWeaponSubs.join('/')}) 类武器！请先在战场卡切换对应契约随从`, 'warn');
          }
          return;
        }
        const eqChk = checkCanEquipToTarget(item, slot);
        if (!eqChk.ok) {
          showToast((!eqChk.okClass || eqChk.okHandCompat === false) ? eqChk.reason : `${eqChk.actorLabel}未达穿戴门槛：需 Lv.${eqChk.req.reqLvl}${eqChk.req.reqStr ? ` · 力${eqChk.req.reqStr}` : ''}${eqChk.req.reqDex ? ` · 敏${eqChk.req.reqDex}` : ''}（当前 Lv.${eqChk.curLvl} · 力${eqChk.curStr} · 敏${eqChk.curDex}，升级或按 [C] 分配属性点后可穿）`, 'warn');
          return;
        }
        const prev = Game.equipped[slot];
        if (loc === 'bag') Game.bag.splice(idx, 1);
        else Game.stash.splice(idx, 1);
        if (prev) returnReplacedGearToSafeContainer(prev);
        Game.equipped[slot] = item;
        if (slot === 'weapon') reconcileIncompatibleOffhand('weapon');
        syncLiveVitalsToAggregatedCaps();
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          document.getElementById('itemInspectorBox')?.removeAttribute('data-mob-sheet-open');
          document.getElementById('mobInvSheetBackdrop')?.classList.add('hidden');
        }
        showToast(`已装备【${item.displayName}】至${slot.startsWith('merc_') ? getActiveMercSpec().shortTab : '主角'}槽位，25fps 档位已重算`, 'gold');
        renderAll();
      } else if (act === 'toggle_lockbox' && loc === 'bag') {
        ChronicleRuntime.togglePinLockbox(item.uid);
        renderAll();
      } else if (act === 'forge_iron_golem' && loc !== 'equipped') {
        if (item.locked) {
          showToast('该装备已开启【🔒圣物锁】！如需献祭铸造钢铁石魔，请先解除锁定', 'warn');
          return;
        }
        const isValuableGolem = Boolean(item.activeRunewordId || item.quality === 'unique' || item.quality === 'set' || item.quality === 'crafted' || item.isLegendaryFused);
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
          showToast('深渊战斗中无法直接远程塞入公共大箱子！请推进至【各幕古路点 (D2/D5/D8/D11/D14)】撤离，或将其锁入 4 格保险匣后捏回城卷轴。', 'warn');
          return;
        }
        item._inLockbox = false;
        Game.bag.splice(idx, 1);
        Game.stash.unshift(item);
        if ((Game as any).autoSortOnDeposit !== false) {
          sortInventoryContainer(Game.stash, (Game as any).invSortMode || 'slot_category', false);
        }
        ChronicleRuntime.syncLedgerScopesAndSave();
        showToast('已在安全区通过原子事务存入同域公共大箱子！', 'info');
        renderAll();
      } else if (act === 'to_bag' && loc === 'stash') {
        if (!ChronicleRuntime.canAccessSharedStashHere()) {
          showToast('深渊战斗中无法远程从公共大箱子取物！请返回罗格营地或推进至各幕古路点 (D2/D5/D8/D11/D14) 操作。', 'warn');
          return;
        }
        const maxBagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
        if (Game.bag.length >= maxBagCap) {
          showToast(`当前角色随身行囊已满 (${Game.bag.length}/${maxBagCap})！请先腾出空位或从 10×4 矩阵卸下护身符扩容。`, 'warn');
          return;
        }
        Game.stash.splice(idx, 1);
        item._inLockbox = false;
        Game.bag.unshift(item);
        ChronicleRuntime.rebalanceDualSatchel(item);
        ChronicleRuntime.syncLedgerScopesAndSave();
        showToast(`已将【${item.identified ? item.displayName : '未鉴定物品'}】从公共大箱子取出至随身行囊！`, 'info');
        renderAll();
      } else if (act === 'sell_soj_dclone' && loc !== 'equipped') {
        if (item.locked) {
          showToast('该乔丹之石已开启【🔒圣物锁】保护！如需献祭召唤地表魔君，请先解除锁定', 'warn');
          return;
        }
        if (loc === 'bag') Game.bag.splice(idx, 1);
        else Game.stash.splice(idx, 1);
        if (typeof ChronicleRuntime !== 'undefined') {
          delete ChronicleRuntime.itemsLedger[item.uid];
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        Game.selectedItemUid = null;
        pushLog('【世界事件献祭】你向庇护所商人售出了 1 枚【乔丹之石 (SoJ)】！大地震颤不已（本次讨伐 100% 必掉毁灭小护身符）……', 'text-amber-300 font-bold');
        Stage7Runtime.triggerWorldEventDiabloClone(false, true);
        switchMainTab('battle');
        return;
      } else if (act === 'salvage' && loc !== 'equipped') {
        if (item.locked) {
          showToast('该装备已开启【🔒圣物锁】防误拆保护！请先解锁后再分解', 'warn');
          return;
        }
        const isHighValSalv = Boolean(item.activeRunewordId || item.quality === 'unique' || item.quality === 'set' || item.quality === 'crafted' || item.isLegendaryFused || getUsedSocketCount(item) > 0);
        const nowTsSalv = Date.now();
        if (isHighValSalv && ((Game as any)._armedSalvageUid !== item.uid || nowTsSalv - ((Game as any)._armedSalvageTs || 0) > 4500)) {
          (Game as any)._armedSalvageUid = item.uid;
          (Game as any)._armedSalvageTs = nowTsSalv;
          showToast(`⚠【珍品防误拆】4.5 秒内再次点击「拆解」确认销毁【${item.identified ? item.displayName : '未鉴定珍品'}】（建议点🔒上锁保护）`, 'warn');
          return;
        }
        (Game as any)._armedSalvageUid = '';
        if (loc === 'bag') Game.bag.splice(idx, 1);
        else Game.stash.splice(idx, 1);
        const salGold = 480 + (item.ilvl || 20) * 28;
        Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + salGold;
        Game.drawer.materials.arcane_dust += 5;
        Game.drawer.materials.blacksmith_shard += 2;
        if (typeof ChronicleRuntime !== 'undefined') {
          delete ChronicleRuntime.itemsLedger[item.uid];
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        Game.selectedItemUid = null;
        showToast(`已拆解【${item.identified ? item.displayName : '未鉴定装备'}】→ 金币 +${salGold}, 粉尘 +5, 碎块 +2`, 'info');
        renderAll();
      } else if (act === 'send_ws') {
        Game.wsSelectedHostUid = item.uid;
        const canSocketZero = !item.corrupted && (item.sockets || 0) === 0 && (BASES[item.baseId]?.maxSoc || 0) > 0 && (item.quality === 'normal' || item.quality === 'superior');
        if (item.quality === 'unique' && (item.legendaryPotential || 0) > 0 && !item.isLegendaryFused) {
          Game.workshopTab = 'lp';
        } else if (canSocketZero) {
          Game.workshopTab = 'cube_socket';
        } else if (isCraftableRareOrOrange(item) && !item.corrupted && (item.forgingPotential || 0) > 0) {
          Game.workshopTab = 'fp';
        } else if (item.sockets > 0 && !item.activeRunewordId) {
          Game.workshopTab = 'runeword';
        } else if (typeof getEligibleEliteUpgradeBaseId === 'function' && getEligibleEliteUpgradeBaseId(item)) {
          Game.workshopTab = 'cube_socket';
        } else {
          Game.workshopTab = 'corrupt';
        }
        syncWorkshopTabStyles();
        switchMainTab('workshop');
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
      ChronicleRuntime.setBattleTrackMode(mBtn.getAttribute('data-track-mode'));
    });
  }

  const wpDirectPanel = document.getElementById('waypointDirectPanel');
  if (wpDirectPanel) {
    wpDirectPanel.addEventListener('click', e => {
      const wpBtn = (e.target as HTMLElement).closest('[data-select-waypoint]');
      if (wpBtn && typeof ChronicleRuntime !== 'undefined') {
        ChronicleRuntime.selectDirectWaypoint(wpBtn.getAttribute('data-select-waypoint'));
        return;
      }
      if ((e.target as HTMLElement).closest('[data-toggle-tz-follow]') && typeof ChronicleRuntime !== 'undefined') {
        ChronicleRuntime.toggleAutoFollowTzWaypoint();
        return;
      }
      if ((e.target as HTMLElement).closest('[data-open-cow-level]') && typeof Stage7Runtime !== 'undefined') {
        Stage7Runtime.openSecretCowLevel();
      }
    });
  }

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
    btnCodexBack.addEventListener('click', () => switchMainTab('battle'));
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

  // 工坊视图交互
  document.getElementById('workshopSubNav').addEventListener('click', e => {
    if ((e.target as HTMLElement).closest('[data-goto-top-grail]')) {
      switchMainTab('grail');
      return;
    }
    const btn = (e.target as HTMLElement).closest('.ws-btn');
    if (!btn) return;
    Game.workshopTab = btn.getAttribute('data-ws');
    syncWorkshopTabStyles();
    renderWorkshopView();
  });

  document.getElementById('workshopContentArea').addEventListener('change', e => {
    const gAuto = (e.target as HTMLElement).closest<HTMLInputElement>('[data-gheed-autosalv]');
    if (gAuto) {
      GheedGambleRuntime.autoSalvageTrash = Boolean(gAuto.checked);
      showToast(GheedGambleRuntime.autoSalvageTrash ? '已开启赌博自动清包：仅保留暗金/绿装/+技能亮金入库，普通蓝黄自动折算粉尘与25%回血金币' : '已关闭赌博自动拆解：全部赌出装备均存入大箱子', 'info');
    }
  });
  document.getElementById('workshopContentArea').addEventListener('click', e => {
    if ((e.target as HTMLElement).closest('[data-buy-tele-staff]')) {
      GheedGambleRuntime.buyDrognanTeleportStaff();
      return;
    }
    const gBuy = (e.target as HTMLElement).closest('[data-gheed-buy]');
    if (gBuy) {
      GheedGambleRuntime.executeGamble(gBuy.getAttribute('data-gheed-buy'), Number(gBuy.getAttribute('data-gheed-cnt')) || 1);
      return;
    }
    const gInsp = (e.target as HTMLElement).closest('[data-gheed-inspect]');
    if (gInsp) {
      Game.selectedItemUid = gInsp.getAttribute('data-gheed-inspect');
      Game.inventoryTab = 'stash';
      switchMainTab('inventory');
      return;
    }
    const hostBtn = (e.target as HTMLElement).closest('.ws-host-btn');
    if (hostBtn) {
      Game.wsSelectedHostUid = hostBtn.getAttribute('data-ws-host');
      renderWorkshopView();
      return;
    }
    const donorBtn = (e.target as HTMLElement).closest('.ws-donor-btn');
    if (donorBtn) {
      Game.wsSelectedDonorUid = donorBtn.getAttribute('data-ws-donor');
      renderWorkshopView();
      return;
    }
    const jwlBtn = (e.target as HTMLElement).closest('.insert-jewel-btn');
    if (jwlBtn && Game.wsSelectedHostUid) {
      const found = findItemAnywhere(Game.wsSelectedHostUid);
      if (found) {
        socketJewelIntoItem(found.item, jwlBtn.getAttribute('data-insert-jewel'), false);
        renderAll();
      }
      return;
    }
    const runeBtn = (e.target as HTMLElement).closest('.insert-rune-btn');
    if (runeBtn && Game.wsSelectedHostUid) {
      const found = findItemAnywhere(Game.wsSelectedHostUid);
      if (found) {
        socketRuneIntoItem(found.item, runeBtn.getAttribute('data-insert-rune'), false);
        renderAll();
      }
      return;
    }
    if ((e.target as HTMLElement).closest('#btnHelUnsocket') && Game.wsSelectedHostUid) {
      const found = findItemAnywhere(Game.wsSelectedHostUid);
      if (found) { unsocketWithHel(found.item); renderAll(); }
      return;
    }
    const fpBtn = (e.target as HTMLElement).closest('.fp-craft-btn');
    if (fpBtn && Game.wsSelectedHostUid) {
      runFpCraft(Game.wsSelectedHostUid, fpBtn.getAttribute('data-fp-mode'));
      return;
    }
    if ((e.target as HTMLElement).closest('#btnExecuteLpFuse')) {
      runLpFusion(Game.wsSelectedHostUid, Game.wsSelectedDonorUid);
      return;
    }
    if ((e.target as HTMLElement).closest('#btnExecuteCorrupt') && Game.wsSelectedHostUid) {
      runWorldstoneCorrupt(Game.wsSelectedHostUid);
    }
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
  document.getElementById('atlasNodesList').addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('.atlas-alloc-btn');
    if (!btn) return;
    const id = btn.getAttribute('data-atlas-id');
    const def = ATLAS_NODES.find(n => n.id === id);
    if (def && Game.atlasPoints > 0 && (Game.atlasRanks[id] || 0) < def.maxRank) {
      Game.atlasRanks[id] = (Game.atlasRanks[id] || 0) + 1;
      Game.atlasPoints -= 1;
      buildExpeditionMap();
      showToast(`已点亮星盘【${def.name}】，恐怖地带生态已实时升级！`, 'gold');
      renderAll();
    }
  });
  document.getElementById('btnResetAtlas').addEventListener('click', () => {
    let spent = 0;
    for (const k of Object.keys(Game.atlasRanks)) {
      spent += Game.atlasRanks[k];
      Game.atlasRanks[k] = 0;
    }
    Game.atlasPoints += spent;
    buildExpeditionMap();
    showToast('已重置庇护所异界星盘点数', 'info');
    renderAll();
  });

  // 独立圣杯殿堂分类筛选、检索与幻影构建码
  const grailCatTabs = document.getElementById('grailCategoryTabs');
  if (grailCatTabs) {
    grailCatTabs.addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest('[data-grail-cat]');
      if (!btn) return;
      (Game as any).grailCategoryFilter = btn.getAttribute('data-grail-cat') || 'all';
      renderGrailView();
    });
  }
  const grailStatusBar = document.getElementById('grailStatusFilterBar');
  if (grailStatusBar) {
    grailStatusBar.addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest('[data-grail-status]');
      if (!btn) return;
      (Game as any).grailStatusFilter = btn.getAttribute('data-grail-status') || 'all';
      renderGrailView();
    });
  }
  const inpGrailSearch = document.getElementById('inpGrailSearch') as HTMLInputElement | null;
  if (inpGrailSearch) {
    inpGrailSearch.addEventListener('input', e => {
      (Game as any).grailSearchQuery = (e.target as HTMLInputElement).value || '';
      renderGrailView();
    });
  }
  const btnClrGrailSearch = document.getElementById('btnClearGrailSearch');
  if (btnClrGrailSearch) {
    btnClrGrailSearch.addEventListener('click', () => {
      (Game as any).grailSearchQuery = '';
      (Game as any).grailCategoryFilter = 'all';
      (Game as any).grailStatusFilter = 'all';
      if (inpGrailSearch) inpGrailSearch.value = '';
      renderGrailView();
    });
  }
  document.getElementById('btnExportBuildCode').addEventListener('click', () => exportCurrentBuildCode());
  document.getElementById('btnLoadPresetBuildCode').addEventListener('click', () => {
    const preset = { v: 1, name: '200FCR极限新星女巫·阿卡拉之怒', lvl: 96, fcr: 200, sk: 22, pierce: 55, hp: 2100 };
    document.querySelector<HTMLTextAreaElement>('#txtBuildCode').value = 'PD-BUILD-' + btoa(encodeURIComponent(JSON.stringify(preset)));
    showToast('已填入满配新星女巫构建码，点击下方按钮即可召唤切磋！', 'info');
  });
  document.getElementById('btnChallengeBuildCode').addEventListener('click', () => {
    const code = document.querySelector<HTMLTextAreaElement>('#txtBuildCode').value;
    summonPhantomFromCode(code);
  });
}

export function syncWorkshopTabStyles() {
  document.querySelectorAll('.ws-btn').forEach(b => {
    const wasHidden = b.classList.contains('hidden');
    const act = b.getAttribute('data-ws') === Game.workshopTab;
    b.className = (act
      ? 'ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60'
      : 'ws-btn px-2.5 py-1.5 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-800') + (wasHidden && !act ? ' hidden' : '');
  });
}

export const switchMainTabUi = switchMainTab;
export const closeTopHeaderDrawersUi = closeTopHeaderDrawers;
