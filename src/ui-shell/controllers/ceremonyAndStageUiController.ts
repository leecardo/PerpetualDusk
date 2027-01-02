import {
  renderArchiveBoundaryAndFiveStatesHtmlV47,
  renderOfflineFourReasonSplitHtmlV47,
  syncNewSlotModalMasteryPlaystyleDomV47,
} from './v47AllPagesAndStageUi';
import { closeGrailHuntConfirmModalV44, hasPendingCodexContextReturnV44, restoreCodexOriginContextV44 } from './v44GrailAndCodexLoopUi';
import { closeHarvestTriageModalV44 } from './v44InventoryDecisionUi';
import { renderBattleTelemetryAndDefeatUiV44, setBattleAdjustExpeditionDrawerOpenV44 } from './v44BattleTelemetryAndDefeatUi';
import { exportWholeArchiveV42, importWholeArchiveV42 } from './bundleArchiveUiV42';
import { AutoCruiseCore, claimRealOfflineRewardsUnifiedV4, isOfflineClaimInFlightV4 } from '../../core-sim';
import { hasClearedExpeditionBossInRunV491 } from '../../core-sim/v4/hostSession/expeditionBossAndRepeatV491';
import { ACT_BOSS_SPEC_V42 } from '../../core-sim/v4/hostSession/zoneEcologyTypesV42';
import { focusAndInspectV41ItemByUid } from './v41MainInventoryController';
import { syncSelectOptionsPreservingOpenV43 } from './selectDomPreserverV43';
import {
  beginInteractiveActionCommitV43,
  bindInteractivePressGuardV43,
  patchInteractiveHtmlV43,
  resolveInteractiveTargetV43,
} from './battleInteractiveDomGuardV43';
/**
 * UI Shell Extensions for Progressive Milestones, T0 Grail/Forge Ceremonies,
 * Stage 6/7/8/9 Workshop & Offline Modals, and Chronicle Roster UI (`ceremonyAndStageUiController.ts`).
 */
import {
  BASES, UNIQUES, MASTERY_DEFS, DIFFICULTY_TIERS, getKeystoneInfo,
  isSlotClassExpertiseMode, getSlotEffectiveTitle, getSlotEffectiveKeystoneInfo
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import { renderSafeHtml } from './renderSafeHtml';
import { copyTextSafe } from './copyTextSafe';
import type { DifficultyId, ItemEntity, MasteryId, RealmId } from '../../core-sim/types';

interface DagNode {
  nodeId: string;
  nextNodeIds: string[];
  depth: number;
  act: number;
  type: string;
  name: string;
  lvl: number;
  mod: string;
  cleared: boolean;
}

interface ChronicleSlot {
  slotId: string;
  heroName: string;
  realm: RealmId;
  seasonId: string;
  level: number;
  primaryMastery: MasteryId;
  secondaryMastery: MasteryId;
  isFallenHardcore: boolean;
  epitaph: string;
  ironGolem?: { sourceName: string };
  assignedRouteId?: string;
  dagNodes: DagNode[];
  difficulty: DifficultyId;
  unlockedDifficulties: DifficultyId[];
  battleTrackMode: 'expedition' | 'waypoint';
  waypointWaveNumber?: number;
  tpScrolls: number;
  expeditionStreak?: number;
  activeShrines: { name: string }[];
}

export function syncHudText(id: string, text: string) {
  const el = document.getElementById(id);
  if (el && el.textContent !== text) el.textContent = text;
}

function syncMercButton(id: string, text: string, cls: string, title: string) {
  const btn = document.getElementById(id);
  if (!btn) return;
  if (btn.textContent !== text) btn.textContent = text;
  if (btn.className !== cls) btn.className = cls;
  if (btn.title !== title) btn.title = title;
}

function escCeremonyHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
import {
  ensureSlotWaypointFields, ensureSlotDifficultyFields, getHeroAggregatedStats,
  getActiveMercSpec, getMobilityProfile, countAutoEquipUpgradesInBag, getAllOwnedItems, isT0DropItem,
  Stage6Runtime, GheedGambleRuntime, Stage7Runtime, ChronicleRuntime, Stage8Runtime,
  drinkBeltPotion, getMercBuybackCost, reviveMercenaryWithGold,
  getActiveDamageProfile, rechargeTeleportItemsAtCamp,
  spawnWaveForCurrentNode, swapHeroWeaponSet, switchMercenaryContract,
  queueManualHeroSkill, triggerTacticalManeuver, getGrailBonuses
} from '../../core-sim';
import { HoradricDevInspector } from './devInspectorController';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, renderAllUi as renderAll,
  renderBattleDynamic, renderInventoryView,
  qualityCssClass, beltInBattle, tryFreeRefillBeltAtCampUi
} from './hudAndViewsController';
import { switchMainTabUi as switchMainTab, closeTopHeaderDrawersUi as closeTopHeaderDrawers } from './eventRouter';
import { RuinsUxRuntime } from './ruinsUxController';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { InventoryWorkspace } from './inventoryWorkspaceController';
import { BAG_CAPACITY_V41, FORMAL_CATALOG_V41, projectV41LoadoutToHostGameV4, resolveEffectiveZoneAndDropLevelsV4, WAYPOINT_WAVE_COUNT_V42 } from '../../core-sim';
import { countV41BagAutoEquipUpgrades } from './v41EquipCompareAndSmartWear';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import { syncV41RulesSummaryBadgeDom } from './v41MainInventoryController';
import { WorkshopWorkspace } from './workshopWorkspaceController';
import { isTabLeaseActiveForClocks, isTabLeaseOverlayBlocking } from './v41TabLeaseUiController';
import {
  getWaypointUiStateV42,
  renderWaypointDirectPanelHtmlV42,
} from './waypointAndCodexUiV42';

export function syncLootFilterControlsUI() {
  const wChk = document.querySelector<HTMLInputElement>('#chkFilterWhite');
  const mChk = document.querySelector<HTMLInputElement>('#chkFilterMagic');
  const rChk = document.querySelector<HTMLInputElement>('#chkFilterRare');
  const sChk = document.querySelector<HTMLInputElement>('#chkAutoStashValuableBases');
  if (wChk) wChk.checked = Boolean(Game.filter.ignoreWhite);
  if (mChk) mChk.checked = Boolean(Game.filter.salvageMagic);
  if (rChk) rChk.checked = Boolean(Game.filter.salvageLowRare);
  if (sChk) sChk.checked = (Game.filter as any).autoStashValuableBases !== false;
  const qBtn = document.getElementById('btnQuickToggleLootFilter');
  if (qBtn) {
    const active = Boolean(Game.filter.salvageMagic);
    qBtn.textContent = active ? '🧹秒拆:开' : '🧹秒拆:关';
    qBtn.className = active
      ? 'px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/70 text-[11px] text-emerald-200 mono-num font-semibold transition'
      : 'px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-[11px] text-stone-400 mono-num transition';
  }
  InventoryWorkspace.syncRulesSummaryBadge();
  syncV41RulesSummaryBadgeDom();
}


export function refreshAutoEquipButtonsUI(v41 = getActiveV41LiveSession()) {
  const cnt = v41 ? countV41BagAutoEquipUpgrades(v41) : countAutoEquipUpgradesInBag();
  const b1 = document.getElementById('btnAutoEquipBag');
  const b2 = document.getElementById('btnAutoEquipBagRight');
  const b3 = document.getElementById('btnBattleQuickAutoEquip');
  if (b1) {
    b1.textContent = cnt > 0 ? `⚡ 一键换装 (${cnt})` : '⚡ 一键换装';
    b1.classList.toggle('ring-1', cnt > 0);
    b1.classList.toggle('ring-emerald-400/70', cnt > 0);
  }
  if (b2) {
    b2.textContent = cnt > 0 ? `⚡ 一键换装 (${cnt})` : '⚡ 一键换装';
    b2.classList.toggle('ring-1', cnt > 0);
    b2.classList.toggle('ring-emerald-400/70', cnt > 0);
  }
  if (b3) {
    b3.textContent = cnt > 0 ? `⚡ 换装(${cnt})` : '⚡ 换装';
    b3.classList.toggle('text-emerald-200', cnt > 0);
    b3.classList.toggle('bg-emerald-950/85', cnt > 0);
  }
}

export { copyTextSafe };


export const ProgressiveUiRuntime: any = {
  expertShowAll: false,
  fontScale: 'comfort', // 'comfort' (PC默认舒适护眼大字) | 'large' (2K/4K超大清晰) | 'standard' (紧凑原版)
  _notifiedAltarSlotIds: new Set(),

  init() {
    try {
      this.expertShowAll = localStorage.getItem('pd_ui_expert_all_v46') === '1';
      const savedFs = localStorage.getItem('pd_ui_font_scale_v70');
      if (savedFs === 'standard' || savedFs === 'comfort' || savedFs === 'large') {
        this.fontScale = savedFs;
      } else {
        this.fontScale = 'comfort';
      }
    } catch {
      this.expertShowAll = false;
      this.fontScale = 'comfort';
    }
    this.applyFontScaleToDom();
    this.syncModeBtnText();
  },

  applyFontScaleToDom() {
    const fs = this.fontScale || 'comfort';
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-ui-font-scale', fs);
    }
    const btn = typeof document !== 'undefined' ? document.getElementById('btnCycleFontScale') : null;
    if (btn) {
      const labelMap: Record<string, string> = { comfort: 'Aa 舒适', large: 'Aa 超大', standard: 'Aa 紧凑' };
      btn.textContent = labelMap[fs] || 'Aa 舒适';
    }
  },

  cycleFontScale() {
    const order = ['comfort', 'large', 'standard'];
    const idx = order.indexOf(this.fontScale || 'comfort');
    this.fontScale = order[(idx + 1) % order.length];
    try {
      localStorage.setItem('pd_ui_font_scale_v70', this.fontScale);
    } catch {
      console.warn('字号设置仅在本次会话生效。');
    }
    this.applyFontScaleToDom();
    if (typeof StageBridge !== 'undefined') {
      StageBridge.resizeCanvas();
      StageBridge.renderHero8BitPaperDollCanvases();
    }
    const descMap: Record<string, string> = {
      comfort: '已切换至【舒适护眼大字（PC默认）】：无衬线清晰正文 + 14.5px 词缀与高对比羊皮纸色阶',
      large: '已切换至【超大清晰护眼字号】：16px 词缀与宽屏展厅比例，适合 2K/4K 显示器长时间挂机检视',
      standard: '已切换至【紧凑标准字号】：高信息密度紧凑排版'
    };
    showToast(descMap[this.fontScale] || descMap.comfort, 'info');
  },

  toggleMode() {
    this.expertShowAll = !this.expertShowAll;
    try {
      localStorage.setItem('pd_ui_expert_all_v46', this.expertShowAll ? '1' : '0');
    } catch {
      console.warn('功能入口设置仅在本次会话生效。');
    }
    this.syncModeBtnText();
    this.sync();
    showToast(this.expertShowAll ? '已显示全部功能入口，游戏难度不变。' : '将根据角色等级和进度显示功能入口。', 'info');
  },

  syncModeBtnText() {
    const btn = document.getElementById('btnToggleUiCleanMode');
    if (btn) btn.textContent = this.expertShowAll ? '界面：全部显示' : '界面：按进度显示';
  },

  sync(skipWorkshopNavigation = false) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl) return;
    const hasHero = ChronicleRuntime.hasActiveCharacter();
    const wpInfo = ensureSlotWaypointFields(sl);
    const isEndgame = !((sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer' || sl.startMode === 'pure_zero_legacy_lv1') || (sl.level || 1) >= 70 || (sl.clearedDifficulties && sl.clearedDifficulties.length > 0);
    const needsAltarUnlock = hasHero && !isEndgame && (sl.level || 1) < 6;
    const v41Sess = (globalThis as any).PerpetualDuskV41?.session?.getSession?.() ?? null;
    const v41Wallet = v41Sess?.wallet ?? null;
    const hasV41Runes = v41Wallet ? Object.values<number>(v41Wallet.runes || {}).some(v => v > 0) : false;
    const hasV41CraftMat = Boolean(
      v41Wallet &&
      ((v41Wallet.arcaneDust || 0) > 0 || (v41Wallet.forgeShards || 0) > 0 || (v41Wallet.worldstoneEmbers || 0) > 0 || (Array.isArray(v41Wallet.jewels) && v41Wallet.jewels.length > 0) || Object.values<number>(v41Wallet.gems || {}).some(v => v > 0))
    );
    const isCraftGear = (it: { rarity: string }) => it && ['rare', 'unique', 'set', 'crafted', 'monster_infrequent'].includes(it.rarity);
    const hasV41RareGear = needsAltarUnlock && (v41Sess?.inventory?.some(isCraftGear) || v41Sess?.stash?.some(isCraftGear));
    const v41GrailCnt = Number(v41Sess?.grail?.discoveredCatalogIds?.length || 0);

    const hasRunes = hasV41Runes || Object.values<number>((Game.drawer && Game.drawer.runes) || {}).some(v => v > 0);
    const mats = (Game.drawer && Game.drawer.materials) || {};
    const hasCraftMat = hasV41CraftMat || (mats.arcane_dust || 0) > 0 || (mats.blacksmith_shard || 0) > 0 || (mats.worldstone_shard || 0) > 0 || (mats.eternal_ember || 0) > 0;
    const hasJewels = Object.values<number>((Game.drawer && Game.drawer.jewels) || {}).some(v => v > 0) || (Array.isArray(Game.drawer?.customJewels) && Game.drawer.customJewels.length > 0);
    const hasCraftGear = needsAltarUnlock && (hasV41RareGear || hasJewels || (mats.gold || 0) >= 5000 ||
      (typeof getAllOwnedItems === 'function' && getAllOwnedItems().some(x => x.item && ['rare', 'unique', 'set', 'crafted'].includes(x.item.quality))));

    const unlockAltar = this.expertShowAll || !needsAltarUnlock || hasRunes || hasCraftMat || hasCraftGear || v41GrailCnt > 0 || (Game.grail && (Game.grail.uniques.size > 0 || Game.grail.runes.size > 0));
    if (unlockAltar && needsAltarUnlock && (hasRunes || hasCraftMat || hasCraftGear) && !this._notifiedAltarSlotIds.has(sl.slotId)) {
      this._notifiedAltarSlotIds.add(sl.slotId);
      showToast('⚒ 已解锁顶栏【祭坛】：可随时进行符文之语镶嵌、打孔与底材打造！', 'gold');
    }

    const showAltarNav = unlockAltar || Game.activeTab === 'workshop';
    const wsTopBtn = document.getElementById('navTabWorkshopBtn');
    const wsDockBtn = document.querySelector('[data-dock-tab="workshop"]');
    if (wsTopBtn) wsTopBtn.classList.toggle('hidden', !showAltarNav);
    if (wsDockBtn) wsDockBtn.classList.toggle('hidden', !showAltarNav);

    const unlockGrail = this.expertShowAll || !hasHero || isEndgame || (sl.level || 1) >= 12 || v41GrailCnt > 0 || (Game.grail && Game.grail.uniques.size > 0);
    const showGrailNav = unlockGrail || Game.activeTab === 'grail';
    const grailTopBtn = document.getElementById('navTabGrailBtn');
    const grailDockBtn = document.querySelector('[data-dock-tab="grail"]');
    if (grailTopBtn) grailTopBtn.classList.toggle('hidden', !showGrailNav);
    if (grailDockBtn) grailDockBtn.classList.toggle('hidden', !showGrailNav);

    const showPp = this.expertShowAll || isEndgame || (sl.level || 1) >= 10 || wpInfo.unlockedActs.length > 0;
    const ppBtn = document.getElementById('btnCyclePlayersCount');
    if (ppBtn) ppBtn.classList.toggle('hidden', !showPp);

    const showTz = this.expertShowAll || isEndgame || (sl.level || 1) >= 36;
    const tzBtn = document.getElementById('btnRotateTerrorZone');
    if (tzBtn) tzBtn.classList.toggle('hidden', !showTz);

    const showDiff = this.expertShowAll || (Array.isArray(sl.unlockedDifficulties) && sl.unlockedDifficulties.length > 1);
    const diffBox = document.getElementById('dagDifficultySelector');
    if (diffBox) diffBox.classList.toggle('hidden', !showDiff);

    const ownsSunder = typeof Stage6Runtime !== 'undefined' && typeof Stage6Runtime.ownsAnySunderCharm === 'function' && Stage6Runtime.ownsAnySunderCharm();
    const showSunder = this.expertShowAll || sl.difficulty === 'hell' || ownsSunder;
    const sunderWrap = document.getElementById('sunderCheckboxLabelWrap');
    if (sunderWrap) sunderWrap.classList.toggle('hidden', !showSunder);

    // v102 §2.1：复用统一里程碑判定同步四分类与十子页可见性（mid / late 独立计算，隐藏空分类，保留当前页可见例外，不抢焦点）
    if (!skipWorkshopNavigation) WorkshopWorkspace.syncNavigationUI(this.expertShowAll);
  }
};

export const HoradricCeremonyUI: any = {
  t0Timer: null,
  forgeTimer: null,

  isT0DropItem(item: ItemEntity & { isPerfectRoll?: boolean }, base?: { qlvl?: number }) {
    if (!item) return false;
    if (item.isPerfectRoll) return true;
    if (item.quality === 'unique') {
      const uDef = UNIQUES.find(u => u.id === item.uniqueId);
      if (uDef && (uDef.qlvl || 0) >= 81) return true;
    }
    if (item.quality === 'set' && base && (base.qlvl || 0) >= 80) return true;
    return false;
  },

  triggerT0DropCeremony({ tier = 'unique', title = '未鉴定的太古圣物', subTag = 'T0 圣杯神物', itemUid = null }) {
    const edgeEl = document.getElementById('t0RelicScreenEdgePulse');
    const bannerEl = document.getElementById('t0RelicDropBanner');
    if (edgeEl) {
      edgeEl.className = 'fixed inset-0 z-[55] pointer-events-none';
      void edgeEl.offsetWidth;
      const pulseCls = tier === 'rune' ? 't0-edge-pulse-rune' : (tier === 'keystone' ? 't0-edge-pulse-keystone' : 't0-edge-pulse-gold');
      edgeEl.classList.add(pulseCls);
    }
    if (bannerEl) {
      const borderPalette = tier === 'rune'
        ? 'border-[#ea7a2e] bg-[#1a0f08]/95 text-[#fed7aa] shadow-[0_0_28px_rgba(234,122,46,0.45)]'
        : (tier === 'keystone'
          ? 'border-[#d946ef] bg-[#190b1e]/95 text-[#f5d0fe] shadow-[0_0_28px_rgba(217,70,239,0.45)]'
          : 'border-[#e5c158] bg-[#16120b]/95 text-[#fef08a] shadow-[0_0_28px_rgba(212,175,55,0.45)]');
      const crest = tier === 'rune' ? '◈ 终局高符降临' : (tier === 'keystone' ? '★ 基石圣珠现世' : '★ T0 圣杯异象降临');
      bannerEl.className = 'fixed top-14 left-1/2 -translate-x-1/2 z-[56] max-w-md w-[92vw] sm:w-auto t0-drop-banner-anim';
      renderSafeHtml(bannerEl, `
        <div ${itemUid ? `data-t0-inspect="${escCeremonyHtml(itemUid)}"` : ''} class="px-4 py-2.5 rounded-lg border-2 ${borderPalette} ${itemUid ? 'cursor-pointer hover:brightness-110' : ''} backdrop-blur-md text-center space-y-0.5">
          <div class="text-[10px] tracking-[0.2em] uppercase font-bold opacity-90">${crest}</div>
          <div class="gothic-title text-sm font-bold">${escCeremonyHtml(title)}</div>
          <div class="text-[11px] opacity-80">${escCeremonyHtml(subTag)}${itemUid ? ' · 点击直达检视' : ''}</div>
        </div>
      `);
      const inspectCard = bannerEl.querySelector<HTMLElement>('[data-t0-inspect]');
      if (inspectCard) {
        inspectCard.onclick = () => {
          if (focusAndInspectV41ItemByUid(String(itemUid || ''))) {
            bannerEl.classList.add('hidden');
            return;
          }
          Game.selectedItemUid = itemUid;
          Game.inventoryTab = (Array.isArray(Game.stash) && Game.stash.some(x => x && x.uid === itemUid)) ? 'stash' : 'bag';
          InventoryWorkspace.syncPaneToSelectedItemIfExternal();
          switchMainTab('inventory');
          bannerEl.classList.add('hidden');
        };
      }
    }
    if (typeof StageBridge !== 'undefined') {
      StageBridge.hitStopFrames = Math.max(StageBridge.hitStopFrames || 0, 4);
    }
    if (this.t0Timer) clearTimeout(this.t0Timer);
    this.t0Timer = setTimeout(() => {
      if (edgeEl) edgeEl.className = 'hidden fixed inset-0 z-[55] pointer-events-none';
      if (bannerEl) bannerEl.classList.add('hidden');
    }, 2850);
  },

  triggerForgeCeremony({ kind = 'runeword', title = '', subtitle = '', runes = [], itemUid: _itemUid = null }) {
    const box = document.getElementById('horadricForgeCeremonyBanner');
    if (!box) return;
    const themeCls = kind === 'fused'
      ? 'border-purple-400 bg-[#170d21]/95 text-purple-100 shadow-[0_0_32px_rgba(168,85,247,0.45)]'
      : (kind === 'corrupt'
        ? 'border-red-500 bg-[#1f0b0b]/95 text-red-100 shadow-[0_0_32px_rgba(239,68,68,0.45)]'
        : 'border-[#e5c158] bg-[#16120b]/95 text-[#fef08a] shadow-[0_0_32px_rgba(212,175,55,0.48)]');
    const headerLbl = kind === 'corrupt' ? '✦ 世界之石 · 瓦尔神恩觉醒铭刻 ✦' : '✦ 赫拉迪姆 · 符文星轨共鸣铭刻 ✦';
    const runeTrackHtml = runes.length > 0
      ? `<div class="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          ${runes.map((rn, idx) => `<span style="animation-delay:${idx * 95}ms" class="forge-rune-chip-lit px-2 py-0.5 rounded border border-amber-400/80 bg-amber-950/90 text-[11px] mono-num q-rune font-bold">${idx + 1}. ${rn}</span>`).join('<span class="text-amber-400/80 text-xs">━</span>')}
         </div>`
      : '';
    box.className = 'fixed top-24 left-1/2 -translate-x-1/2 z-[57] max-w-lg w-[94vw] sm:w-auto cursor-pointer';
    renderSafeHtml(box, `
      <div class="px-5 py-3 rounded-xl border-2 ${themeCls} backdrop-blur-md text-center space-y-1">
        <div class="text-[10px] tracking-[0.18em] font-bold opacity-90">${headerLbl}</div>
        <div class="gothic-title text-sm sm:text-base font-bold">${title}</div>
        ${runeTrackHtml}
        <div class="text-[11px] opacity-90 pt-0.5">${subtitle} <span class="opacity-60">(点击关闭)</span></div>
      </div>
    `);
    box.onclick = () => box.classList.add('hidden');
    if (this.forgeTimer) clearTimeout(this.forgeTimer);
    this.forgeTimer = setTimeout(() => {
      box.classList.add('hidden');
    }, 2700);
  }
};
HoradricCeremonyUI.isT0DropItem = isT0DropItem;

export function attachStageAndChronicleUiExtensions(): void {
  Object.assign(ChronicleRuntime, {
  openRenameSlotModal(slotId: string | null) {
    const target = this.slots.find((s: ChronicleSlot) => s.slotId === (slotId || this.activeSlotId));
    if (!target) {
      showToast('当前尚无已创建的先驱角色可供改名', 'warn');
      return false;
    }
    this.renamingSlotId = target.slotId;
    const modal = document.getElementById('renameHeroModal');
    const meta = document.getElementById('renameHeroTargetMeta');
    const inp = document.querySelector<HTMLInputElement>('#inpRenameHeroValue');
    if (meta) {
      const dualTitle = getSlotEffectiveTitle(target);
      meta.textContent = `当前档案：Lv.${target.level || 1} ${target.heroName} · 【${dualTitle}】(${target.realm === 'hardcore' ? '专家模式' : '普通模式'})`;
    }
    if (inp) {
      inp.value = target.heroName || '';
    }
    if (modal) {
      modal.classList.remove('hidden');
      setTimeout(() => {
        if (inp) { inp.focus(); inp.select(); }
      }, 20);
    }
    return true;
  },

  closeRenameSlotModal() {
    this.renamingSlotId = null;
    const modal = document.getElementById('renameHeroModal');
    if (modal) modal.classList.add('hidden');
  },
  renderHeroXpStripHtml() {
    const sl = this.getActiveSlot();
    if (!sl) return '';
    const lvl = sl.level || 85;
    if (lvl >= 99) {
      return `<div class="pt-1 flex items-center justify-between text-[10px] mono-num text-[#e3c678]"><span>★ Lv.99 庇护所满级巅峰</span><span>手工橙链 ilvl≥90 已解锁</span></div>`;
    }
    const req = Math.max(1, this.calcXpRequiredForLevel(lvl));
    const cur = Math.min(req, sl.xp || 0);
    const pct = Math.min(100, Math.round((cur / req) * 100));
    const hint = lvl < 93 ? `距 Lv.93 手工2/20橙链门槛差 ${93 - lvl} 级` : '★ 已解锁 Lv.93 手工2/20橙链满词缀池';
    return `
      <div class="pt-1 space-y-0.5">
        <div class="flex items-center justify-between text-[10px] mono-num text-[#b5a489]">
          <span>Lv.${lvl} 历练经验 ${pct}% (${cur.toLocaleString()}/${req.toLocaleString()})</span>
          <span class="${lvl >= 93 ? 'text-[#e3c678]' : 'text-[#8e8270]'}">${hint}</span>
        </div>
        <div class="h-1 bg-[#0e0c0a] border border-[#2b241c] overflow-hidden">
          <div class="h-full bg-[#cbb474]" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  },

  openWipeAllChronicleModal() {
    if (typeof closeTopHeaderDrawers === 'function') closeTopHeaderDrawers();
    if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.closeClearStashModalSafe === 'function') {
      RuinsUxRuntime.closeClearStashModalSafe(false);
    } else {
      document.getElementById('clearStashConfirmModal')?.classList.add('hidden');
    }
    const archModal = document.getElementById('archiveManagerModal');
    if (archModal) archModal.classList.add('hidden');
    this.captureLiveGameIntoActiveSlot();

    // 跨所有领域分区汇总当前将被抹除的角色、装备、符文、宝珠与通货总量
    const slotCnt = (this.slots || []).length;
    const itemCnt = Object.keys(this.itemsLedger || {}).length;
    let runeSum = 0, staticJewelSum = 0, rareJewelSum = 0, goldSum = 0, dustSum = 0, shardSum = 0, wsSum = 0, emberSum = 0, charmSum = 0, grailSum = 0;
    for (const r of Object.values<any>(this.realms || {})) {
      if (!r) continue;
      for (const v of Object.values(r.runes || {})) runeSum += (Number(v) || 0);
      for (const v of Object.values(r.jewels || {})) staticJewelSum += (Number(v) || 0);
      if (Array.isArray(r.customJewels)) rareJewelSum += r.customJewels.length;
      const m = r.materials || {};
      goldSum += (Number(m.gold) || 0);
      dustSum += (Number(m.arcane_dust) || 0);
      shardSum += (Number(m.blacksmith_shard) || 0);
      wsSum += (Number(m.worldstone_shard) || 0);
      emberSum += (Number(m.eternal_ember) || 0);
      if (Array.isArray(r.reserveCharms)) charmSum += r.reserveCharms.length;
      grailSum += ((r.grailUniques || []).length + (r.grailSets || []).length + (r.grailRunewords || []).length);
    }
    for (const sl of (this.slots || [])) {
      if (sl && sl.charmState && Array.isArray(sl.charmState.placedCharms)) {
        charmSum += sl.charmState.placedCharms.length;
      }
    }

    const sumBox = document.getElementById('wipeAllSummaryBox');
    if (sumBox) {
      renderSafeHtml(sumBox, `
        <div>• <strong>先驱角色与英灵殿</strong>：<span class="text-red-300 font-bold">${slotCnt}</span> 位角色槽 · 跨角色装备账本 <span class="text-amber-300 font-bold">${itemCnt}</span> 件 · 护身符/火炬/毁灭 <span class="text-amber-300 font-bold">${charmSum}</span> 枚</div>
        <div>• <strong>符文与宝珠匣</strong>：1#~33# 符文共 <span class="q-rune font-bold">${runeSum}</span> 枚 · 暗金/基石宝珠 <span class="text-fuchsia-300 font-bold">${staticJewelSum}</span> 颗 · 随机亮金宝珠 <span class="q-rare font-bold">${rareJewelSum}</span> 颗</div>
        <div>• <strong>粉尘与终局通货</strong>：奥术粉尘 <span class="text-sky-300 font-bold">${dustSum.toLocaleString()}</span> · 铁匠碎块 <span class="text-stone-200 font-bold">${shardSum.toLocaleString()}</span> · 世界之石碎片 <span class="text-rose-300 font-bold">${wsSum}</span> · 永恒余烬 <span class="text-orange-300 font-bold">${emberSum}</span> · 金币 <span class="text-yellow-300 font-bold">${goldSum.toLocaleString()}</span></div>
        <div>• <strong>全局收集与首领祭品</strong>：圣杯点亮记录 <span class="text-emerald-300 font-bold">${grailSum}</span> 项 · 红门钥匙/魔神器官/四色洗点精华/星盘点数全部归零</div>
      `);
    }
    const chk = document.querySelector<HTMLInputElement>('#chkConfirmWipeAllChronicle');
    const btn = document.querySelector<HTMLButtonElement>('#btnConfirmWipeAllChronicle');
    if (chk) chk.checked = false;
    if (btn) btn.disabled = true;
    const modal = document.getElementById('wipeAllChronicleModal');
    if (modal) modal.classList.remove('hidden');
  },

  renderExpeditionAndSlotsUI() {
    if (typeof document === 'undefined') return;
    const sl: ChronicleSlot = this.getActiveSlot();
    if (!sl) return;
    const curr: DagNode = this.getCurrentDagNode();
    const dm = this.getDeliriumMetrics();
    const ks = getSlotEffectiveKeystoneInfo(sl);

    // 顶部角色副标题与存档槽切换药丸（支持 0 角色待建号状态）
    const subEl = document.getElementById('hudHeroSub');
    if (subEl) {
      subEl.textContent = !this.hasActiveCharacter()
        ? '点击【🔥 选人】创建角色'
        : `${sl.realm === 'hardcore' ? '[HC] ' : ''}${sl.heroName} · ${getSlotEffectiveTitle(sl)}`;
    }

    const escSlotHtml = escCeremonyHtml;
    const pillsBox = document.getElementById('slotSwitcherPills');
    if (pillsBox) {
      patchInteractiveHtmlV43(pillsBox, !this.hasActiveCharacter()
        ? '<span class="text-[11px] text-amber-300/90 px-2 py-1">当前暂无角色存档，请点击【🔥 选人厅】或【+ 新建存档槽】创建先驱</span>'
        : this.slots.map((s: ChronicleSlot, i: number) => {
        const active = s.slotId === this.activeSlotId;
        const armed = this.armedDeleteSlotId === s.slotId;
        const hcTag = s.realm === 'hardcore'
          ? (s.isFallenHardcore ? '<span class="text-red-400">[英灵]</span>' : '<span class="text-red-300">[HC]</span>')
          : '<span class="text-emerald-300">[SC]</span>';
        const totalSlots = this.slots.length;
        const safeName = escSlotHtml(s.heroName);
        const safeTitle = escSlotHtml(getSlotEffectiveTitle(s));
        return `<span class="inline-flex items-stretch rounded overflow-hidden border ${active ? 'border-amber-400' : 'border-stone-700'}">
          ${totalSlots > 1 && i > 0 ? `<button type="button" data-top-move-slot="${escSlotHtml(s.slotId)}" data-move-dir="up" class="px-1 py-1 text-[10px] bg-stone-950 hover:bg-stone-800 text-stone-400 border-r border-stone-800" title="向前移动顺位">◀</button>` : ''}
          <button type="button" data-switch-slot="${escSlotHtml(s.slotId)}" class="slot-pill-btn px-2 py-1 text-[11px] mono-num transition ${active ? 'bg-amber-900/75 text-amber-100 font-bold' : 'bg-stone-900 hover:bg-stone-800 text-stone-300'}">#${i + 1} ${hcTag} Lv.${s.level || 85} ${safeName} · ${safeTitle}</button>
          <button type="button" data-top-rename-slot="${escSlotHtml(s.slotId)}" class="px-1.5 py-1 text-[10px] bg-stone-950 hover:bg-stone-800 text-[#d8be8c] border-l border-stone-800" title="重命名【${safeName}】">✎</button>
          ${totalSlots > 1 && i < totalSlots - 1 ? `<button type="button" data-top-move-slot="${escSlotHtml(s.slotId)}" data-move-dir="down" class="px-1 py-1 text-[10px] bg-stone-950 hover:bg-stone-800 text-stone-400 border-l border-stone-800" title="向后移动顺位">▶</button>` : ''}
          <button type="button" data-top-del-slot="${escSlotHtml(s.slotId)}" class="slot-pill-del px-1.5 py-1 text-[10px] mono-num border-l border-stone-700 transition ${armed ? 'bg-red-700 text-white font-bold' : 'bg-stone-950 hover:bg-red-950/80 text-rose-300'}" title="删除角色【${safeName}】（请先手动存放需保留的装备）">${armed ? '确认删?' : '×'}</button>
        </span>`;
      }).join(''));
    }

    // 专家级英灵殿封存横幅
    const banner = document.getElementById('fallenHcBanner');
    if (banner) {
      banner.classList.toggle('hidden', !sl.isFallenHardcore);
      if (sl.isFallenHardcore) {
        document.getElementById('fallenHcEpitaphText').textContent = sl.epitaph || '于深渊远征中英勇陨落';
      }
    }

    // 背包共享域徽标
    const stashRealmTag = document.getElementById('stashRealmTag');
    if (stashRealmTag) {
      const isPure = (sl.seasonId || 'standard').startsWith('pioneer');
      stashRealmTag.textContent = `[${isPure ? '纯净开荒 · ' : ''}${sl.realm === 'hardcore' ? '专家模式仓库' : '普通模式仓库'}]`;
      stashRealmTag.className = sl.realm === 'hardcore' ? 'text-[10px] text-red-300 font-bold' : (isPure ? 'text-[10px] text-[#e3c678] font-bold' : 'text-[10px] text-emerald-300');
    }

    const kBadge = document.getElementById('dagKeystoneBadge');
    if (kBadge) {
      kBadge.textContent = isSlotClassExpertiseMode(sl)
        ? `${ks.name}`
        : `【${getSlotEffectiveTitle(sl)}】· ${ks.name}`;
      kBadge.title = ks.desc;
    }
    document.getElementById('currentZoneMod').textContent = `${curr.mod} · ${ks.desc}`;
    if (typeof Game !== 'undefined' && Game.activeTab && Game.activeTab !== 'battle') return;
    // 远征顶部指标条
    const rBadge = document.getElementById('dagRealmBadge');
    if (rBadge) {
      rBadge.textContent = sl.realm === 'hardcore' ? '专家模式' : '普通模式';
      rBadge.className = sl.realm === 'hardcore'
        ? 'text-[11px] px-2 py-0.5 rounded font-bold mono-num bg-red-950 border border-red-500/70 text-red-200'
        : 'text-[11px] px-2 py-0.5 rounded font-bold mono-num bg-emerald-950 border border-emerald-600/60 text-emerald-200';
    }
    const ppBtn = document.getElementById('btnCyclePlayersCount');
    if (ppBtn) {
      const pp = Game.playersCount || 1;
      ppBtn.textContent = `👥 ${pp}人难度`;
    }
    const tormentBtn = document.getElementById('btnCycleHellTorment');
    const wt3PinBtn = document.getElementById('btnChallengeWt3Pinnacle');
    if (tormentBtn) {
      const inHellNow = (sl.difficulty || 'normal') === 'hell';
      tormentBtn.classList.toggle('hidden', !inHellNow);
      const oathSpec = this.getActiveHellTormentSpec(sl);
      if (inHellNow) {
        tormentBtn.textContent = oathSpec.badge;
        tormentBtn.className = `px-2 py-0.5 rounded text-[11px] font-bold mono-num border transition ${oathSpec.pillCls}`;
        tormentBtn.title = `【${oathSpec.short}】${oathSpec.desc}（点击切换下一阶地狱折磨誓约）`;
      }
      if (wt3PinBtn) {
        const showPin = inHellNow && oathSpec.tier === 3;
        wt3PinBtn.classList.toggle('hidden', !showPin);
        if (showPin && typeof Stage7Runtime !== 'undefined') {
          const sigs = Stage7Runtime.despairSigils || 0;
          wt3PinBtn.textContent = `💀 巅峰死神(${sigs}印)`;
        }
      }
    }
    const tzBtn = document.getElementById('btnRotateTerrorZone');
    if (tzBtn) {
      const tzUnlocked = this.isTerrorZoneUnlockedForSlot(sl);
      const onTzHere = tzUnlocked && curr && curr.depth > 0 && curr.act === this.activeTerrorAct;
      tzBtn.textContent = tzUnlocked
        ? `⚡ 恐怖地带:第${this.activeTerrorAct}幕${onTzHere ? '★' : ''}`
        : `🔒 恐怖地带:击败巴尔开启`;
      tzBtn.className = tzUnlocked
        ? 'px-2 py-0.5 rounded text-[11px] font-semibold mono-num bg-purple-950/85 hover:bg-purple-900 border border-purple-500/70 text-purple-200 transition'
        : 'px-2 py-0.5 rounded text-[11px] font-semibold mono-num bg-stone-950 border border-stone-700 text-stone-400 opacity-85 transition';
    }
    const v41Cer = getActiveV41LiveSession();
    const lbCapNow = ChronicleRuntime.LOCKBOX_CAPACITY || 4;
    const maxBagNow = v41Cer ? BAG_CAPACITY_V41 : (typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : BAG_CAPACITY_V41);
    const dirtyCapNow = Math.max(16, maxBagNow - lbCapNow);
    if (v41Cer && Game.bag.length !== v41Cer.getSession().inventory.length) projectV41LoadoutToHostGameV4(v41Cer);
    const bagItemsCer: any[] = Game.bag;
    const lbItems = v41Cer
      ? bagItemsCer.filter(x => Boolean(x.locked))
      : bagItemsCer.filter(x => x._inLockbox).slice(0, lbCapNow);
    const dirtyItems = v41Cer
      ? bagItemsCer.filter(x => !x.locked)
      : bagItemsCer.filter(x => !x._inLockbox);
    syncHudText('expeditionBagCount', String(bagItemsCer.length));
    syncHudText('lockboxCountHud', v41Cer ? `${lbItems.length}件` : `${lbItems.length}/${lbCapNow}`);
    syncHudText('dirtyBagCountHud', v41Cer ? `${dirtyItems.length}件` : `${dirtyItems.length}/${dirtyCapNow}`);
    document.getElementById('tpScrollCountLabel').textContent = String(sl.tpScrolls ?? 3);
    const effLvInfo = resolveEffectiveZoneAndDropLevelsV4(this, sl, curr);
    const activeSpecialEnc = typeof Stage7Runtime !== 'undefined' ? Stage7Runtime.activeSpecialEncounter : null;
    const isWpHudMode = sl.battleTrackMode === 'waypoint' && !activeSpecialEnc;
    const chapterBadgeEl = document.getElementById('narrativeChapterBadge');
    if (chapterBadgeEl) {
      if (activeSpecialEnc) {
        chapterBadgeEl.textContent = `终局秘境 · ${activeSpecialEnc.title || curr.name}`;
      } else if (isWpHudMode) {
        chapterBadgeEl.textContent = `古路点 · 第${curr.act || 1}幕 · ${curr.name} (Lv.${effLvInfo.zoneLvl}${effLvInfo.isTz ? ' ⚡TZ' : ''})`;
      } else if ((curr.depth || 0) === 0 || curr.type === 'camp') {
        chapterBadgeEl.textContent = `营地 · ${curr.name}`;
      } else {
        chapterBadgeEl.textContent = `第${curr.act || Math.ceil((curr.depth || 1) / 3)}幕 · D${curr.depth} ${curr.name} (Lv.${effLvInfo.zoneLvl}${effLvInfo.isTz ? ' ⚡TZ' : ''})`;
      }
    }
    const wpWaveCur = Math.max(1, Math.min(WAYPOINT_WAVE_COUNT_V42, Number((Game.combat as any)?.waypointWaveNumber || sl.waypointWaveNumber || 1)));
    const expDiffHud = ensureSlotDifficultyFields(sl).id;
    const expWtHud = this.getActiveHellTormentSpec(sl)?.tier ?? 0;
    const isExpBossNodeHud = !activeSpecialEnc && !isWpHudMode && curr?.type === 'boss' && Number(curr.depth || 0) > 0;
    const isHellD15BossHud = isExpBossNodeHud && expDiffHud === 'hell' && Number(curr.depth) === 15;
    const autoCruiseOnHud = typeof AutoCruiseCore !== 'undefined' && Boolean(AutoCruiseCore.enabled);
    const d15DestModeHud = autoCruiseOnHud ? 'camp_restart_d1' : 'camp_standby_wp_baal';
    const d15DestZhHud = autoCruiseOnHud
      ? '终章结算后返营重开 D1'
      : '终章结算后返营待命（刷巴尔请走古路点·毁灭王座）';
    const actNumHud = Math.max(1, Math.min(5, Number(curr.act || Math.ceil((Number(curr.depth || 3)) / 3)))) as 1 | 2 | 3 | 4 | 5;
    const liveBossIdHud = Array.isArray((Game.combat as any)?.enemies)
      ? ((Game.combat as any).enemies.find((e: any) => e && e.isBoss)?.bossId ?? null)
      : null;
    const bossAlreadyClearedHud = isExpBossNodeHud && !isHellD15BossHud && hasClearedExpeditionBossInRunV491(sl, {
      sourceKind: 'expedition',
      isBossWave: true,
      difficulty: expDiffHud,
      tormentTier: expWtHud,
      killedBossId: liveBossIdHud ?? ACT_BOSS_SPEC_V42[actNumHud]?.bossId ?? null,
      expeditionNodeIdV491: curr.nodeId,
    });
    const bossRewardModeHud = bossAlreadyClearedHud ? 'repeat_50' : 'first_100';
    const bossRewardZhHud = bossAlreadyClearedHud
      ? '↺ 驻留重复：掉装率 50%（无保底余烬）'
      : '★ 本轮首杀：100% 完整奖励';
    const expBossSuffixHud = isHellD15BossHud
      ? ` · ${d15DestZhHud}`
      : isExpBossNodeHud
        ? ` · ${bossRewardZhHud}`
        : '';
    const hudScopePrefix = activeSpecialEnc
      ? `终局秘境 第${Math.max(1, Number(activeSpecialEnc.waveNumber || 1))}/${Math.max(1, Number(activeSpecialEnc.totalWaves || 1))}波`
      : isWpHudMode
        ? `古路点循环 第${wpWaveCur}/${WAYPOINT_WAVE_COUNT_V42}波`
        : `深渊 D${curr.depth}/15`;
    document.getElementById('deliriumMetricsHud').textContent = `${hudScopePrefix} · 全抗剥离 -${dm.abyssalStrip}% · 未掉落概率 ${dm.emptyDropPct}%${this.corpsesOnStage > 0 ? ` · 地面骸骨 ×${this.corpsesOnStage}` : ''}${expBossSuffixHud}`;

    const extBtn = document.getElementById('btnExtractToStash');
    if (extBtn) {
      const canSafe = this.canAccessSharedStashHere();
      extBtn.textContent = canSafe ? '完美入库(100%)' : '非路点(禁入库)';
      extBtn.className = canSafe
        ? 'px-2.5 py-1.5 rounded text-xs font-bold bg-emerald-900/90 hover:bg-emerald-800 border border-emerald-400 text-emerald-100 transition'
        : 'px-2.5 py-1.5 rounded text-xs font-medium bg-stone-900 border border-stone-700 text-stone-400 transition';
    }

    // 双轨模式按钮状态、古路点直传矩阵与 15 层紧凑步进条
    const wpInfoNow = ensureSlotWaypointFields(sl);
    const isWpMode = wpInfoNow.mode === 'waypoint';
    const wpUiState = getWaypointUiStateV42();
    const showWpPanel = isWpMode || wpUiState.previewPanelOpen;
    const btnExpTrack = document.getElementById('btnTrackModeExpedition');
    const btnWpTrack = document.getElementById('btnTrackModeWaypoint');
    const wpCntBadge = document.getElementById('waypointUnlockCountBadge');
    if (wpCntBadge) wpCntBadge.textContent = `(${wpInfoNow.unlockedActs.length}/5幕)`;
    if (btnExpTrack) {
      btnExpTrack.className = !showWpPanel
        ? 'px-2.5 py-1 font-semibold bg-amber-900/85 text-amber-100 transition'
        : 'px-2.5 py-1 font-semibold text-stone-400 hover:text-amber-200 transition';
    }
    if (btnWpTrack) {
      btnWpTrack.className = showWpPanel
        ? 'px-2.5 py-1 font-semibold bg-sky-900/85 text-sky-100 transition'
        : 'px-2.5 py-1 font-semibold text-stone-300 hover:text-sky-200 transition';
    }
    const cruiseBtnEl = document.getElementById('btnToggleAutoCruise');
    const tpBtnEl = document.getElementById('btnEmergencyTp');
    const wpPanel = document.getElementById('waypointDirectPanel');
    const mapGridEl = document.getElementById('roguelikeMapGrid');
    if (cruiseBtnEl) cruiseBtnEl.classList.toggle('hidden', isWpMode);
    if (tpBtnEl) tpBtnEl.classList.toggle('hidden', isWpMode);
    if (wpPanel) wpPanel.classList.toggle('hidden', !showWpPanel);
    if (mapGridEl) mapGridEl.classList.toggle('hidden', showWpPanel);

    if (showWpPanel && wpPanel) {
      setBattleAdjustExpeditionDrawerOpenV44(true);
      const diffSpecWp = ensureSlotDifficultyFields(sl);
      const tzUnlockedWpUi = this.isTerrorZoneUnlockedForSlot(sl);
      const hellOathWpUi = this.getActiveHellTormentSpec(sl);
      const cowReady = typeof Stage7Runtime !== 'undefined' && Stage7Runtime.canOpenSecretCowLevel();
      const discovered = new Set<string>(v41Cer?.getSession().grail.discoveredCatalogIds ?? []);
      patchInteractiveHtmlV43(wpPanel, renderWaypointDirectPanelHtmlV42({
        sl,
        difficulty: diffSpecWp.id,
        tormentTier: hellOathWpUi?.tier ?? 0,
        heroLevel: Number(sl?.level || 1),
        tzUnlocked: tzUnlockedWpUi,
        activeTerrorAct: Number(this.activeTerrorAct || 1),
        discoveredCatalogIds: discovered,
        activeSpecialEncounter: typeof Stage7Runtime !== 'undefined' ? Stage7Runtime.activeSpecialEncounter : null,
        cowReady,
        isPreviewOverlay: !isWpMode && wpUiState.previewPanelOpen,
      }));
    }

    // 15 层进度步进条（古路点直传模式下隐藏，远征模式下显示紧凑节点）
    const stepper = document.getElementById('dagDepthStepper');
    if (stepper) {
      stepper.classList.toggle('hidden', isWpMode);
      if (!isWpMode) {
        const pills = [];
        for (let d = 0; d <= 15; d++) {
          const isCur = curr.depth === d;
          const isWp = sl.dagNodes ? sl.dagNodes.some(n => n.depth === d && n.type === 'waypoint') : (d % 3 === 2);
          const isBoss = sl.dagNodes ? sl.dagNodes.some(n => n.depth === d && n.type === 'boss') : (d > 0 && d % 3 === 0);
          const cls = isCur
            ? 'bg-amber-600 text-black font-bold border-amber-300'
            : d < curr.depth
              ? 'bg-stone-800 text-stone-400 border-stone-700'
              : isBoss
                ? 'bg-red-950/70 text-red-300 border-red-700/60'
                : isWp
                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                  : 'bg-stone-900/80 text-stone-400 border-stone-800';
          const tag = d === 0 ? '营' : isBoss ? `D${d}王` : isWp ? `D${d}路` : `${d}`;
          pills.push(`<span class="px-1.5 py-0.5 rounded border ${cls}" title="${isBoss ? '章节守关魔神' : isWp ? '安全古路点' : `深渊第 ${d} 层`}">${tag}</span>`);
        }
        if ((sl.expeditionStreak || 0) > 0) {
          pills.push(`<span class="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-500/70 text-amber-200 font-semibold" title="连续深入层数奖励：每层 +6% MF 与 +2.5% 经验金币，9层+额外提升世界之石与余烬掉率">🔥连斩×${sl.expeditionStreak} (+${sl.expeditionStreak * 6}%MF)</span>`);
        }
        if ((sl.activeShrines || []).length > 0) {
          for (const sh of sl.activeShrines) {
            pills.push(`<span class="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-500 text-indigo-200 font-semibold">${sh.name}</span>`);
          }
        }
        if (isHellD15BossHud) {
          pills.push(`<span data-v491-d15-dest="${d15DestModeHud}" class="px-2 py-0.5 rounded bg-rose-950/90 border border-rose-500/70 text-rose-200 font-semibold">${d15DestZhHud}</span>`);
        } else if (isExpBossNodeHud) {
          const rewardCls = bossAlreadyClearedHud
            ? 'bg-stone-900/90 border-stone-500/70 text-stone-300'
            : 'bg-emerald-950/90 border-emerald-500/70 text-emerald-200';
          pills.push(`<span data-v491-boss-reward="${bossRewardModeHud}" class="px-2 py-0.5 rounded border font-semibold ${rewardCls}">${bossRewardZhHud}</span>`);
        }
        patchInteractiveHtmlV43(stepper, pills.join(''));
      }
    }

    // 随身 48 格行囊快览（V4.1 单源：已锁定保护装备 vs 待入库未锁战利品）
    const dualBox = document.getElementById('dualSatchelPreview');
    if (dualBox) {
      const previewLocked = lbItems.slice(0, 4);
      const lbHtml = previewLocked.length > 0
        ? previewLocked.map(it => {
            const title = escSlotHtml((it.identified && it.displayName) ? it.displayName : `未鉴定的 ${BASES[it.baseId]?.name || FORMAL_CATALOG_V41.getBaseById(it.baseId)?.label || '装备'}`);
            return `<div class="p-1.5 rounded bg-yellow-950/30 border border-yellow-600/60 text-[11px] flex items-center justify-between gap-1"><span class="truncate font-semibold ${qualityCssClass(it)}">🔒 ${title}</span><span class="text-[10px] text-yellow-300 shrink-0">已锁</span></div>`;
          }).join('') + (lbItems.length > 4 ? `<div class="col-span-full text-[11px] text-yellow-200/80">另有 ${lbItems.length - 4} 件已锁定保护装备</div>` : '')
        : `<div class="col-span-full p-1.5 rounded bg-black/50 border border-dashed border-yellow-700/40 text-[11px] text-stone-500">当前随身包暂无已锁定装备（可在行囊点击 🔒 保护核心装备免于一键入库与批量拆解）</div>`;
      patchInteractiveHtmlV43(dualBox, `
        <div class="lg:col-span-6 p-2 rounded-lg bg-stone-950/80 border border-yellow-700/40 space-y-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-bold text-yellow-300">已锁定保护装备（免于一键入库与批量分解）</span>
            <span class="text-stone-400 mono-num">${lbItems.length} 件</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${lbHtml}</div>
        </div>
        <div class="lg:col-span-6 p-2 rounded-lg bg-stone-950/80 border border-stone-800 flex flex-col justify-between">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-semibold text-orange-300">待整理未锁战利品（共 ${bagItemsCer.length}/${maxBagNow} 格 · 营地/路点一键入库）</span>
            <span class="text-stone-400">${escSlotHtml(ks.name)}</span>
          </div>
          <div class="text-[11px] text-stone-400 truncate mt-1">
            ${dirtyItems.length > 0 ? dirtyItems.slice(0, 5).map(x => escSlotHtml((x.identified && x.displayName) ? x.displayName : `未鉴定${BASES[x.baseId]?.name || FORMAL_CATALOG_V41.getBaseById(x.baseId)?.label || '装备'}`)).join(' · ') + (dirtyItems.length > 5 ? ` 等 ${dirtyItems.length} 件` : '') : '当前随身包暂无未锁待入库战利品'}
          </div>
        </div>
      `);
    }

    // 当前节点与下一层可达 DAG 分支渲染到 #roguelikeMapGrid
    document.getElementById('currentZoneTitle').textContent = `当前区域：${curr.name} (Lv.${effLvInfo.zoneLvl})`;

    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    const cards = [];
    // 当前所在节点卡
    cards.push(`
      <div class="p-2.5 rounded-lg border-2 border-amber-500 bg-amber-950/40 space-y-1">
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-amber-200">▶ 当前所在：${escSlotHtml(curr.name)}</span>
          <span class="text-[10px] mono-num px-1.5 py-0.5 rounded bg-black/70 text-amber-300">Lv.${escSlotHtml(curr.lvl)}</span>
        </div>
        <p class="text-[11px] text-stone-300 line-clamp-2">${escSlotHtml(curr.mod)}</p>
      </div>
    `);
    // 下一层可达分支按钮（当前层清剿完成后解锁推进）
    const canStepNext = (curr.depth || 0) === 0 || Boolean(curr.cleared);
    const lockedBranchCls = canStepNext ? '' : 'opacity-65 cursor-not-allowed';
    for (const nx of nextNodes) {
      const isWp = nx.type === 'waypoint';
      const isBoss = nx.type === 'boss';
      const borderCls = isWp ? 'border-[#4d6b47] bg-[#141c13] hover:bg-[#1b2619]'
        : isBoss ? 'border-[#7c342f] bg-[#1f1211] hover:bg-[#2a1715]'
        : 'border-[#383027] bg-[#161310] hover:border-[#8e734b] hover:bg-[#1e1a15]';
      const actionVerb = canStepNext ? '推进分支 →' : '⏳ 清剿后推进 →';
      cards.push(`
        <button type="button" data-dag-next="${escSlotHtml(nx.nodeId)}" aria-disabled="${canStepNext ? 'false' : 'true'}" class="dag-branch-btn text-left p-2.5 rounded-lg border transition ${borderCls} ${lockedBranchCls}">
          <div class="flex items-center justify-between text-xs mb-1">
            <span class="font-bold ${isWp ? 'text-emerald-300' : isBoss ? 'text-red-300' : 'text-purple-200'}">${actionVerb} ${escSlotHtml(nx.name)}</span>
            <span class="text-[10px] mono-num px-1 rounded bg-black/60 text-stone-300">Lv.${escSlotHtml(nx.lvl)}</span>
          </div>
          <p class="text-[11px] text-stone-400 line-clamp-2">${escSlotHtml(nx.mod)}</p>
        </button>
      `);
    }
    // 空间折跃拓扑特权：若拥有传送能力且前方中间层非守关魔神层（D3/D6/D9/D12/D15），解锁直飞 D(n+2) 的跨层折跃石碑！
    const mobProfMap = getMobilityProfile(getHeroAggregatedStats());
    const midIsBoss = sl.dagNodes.some(n => n.depth === curr.depth + 1 && n.type === 'boss');
    if (mobProfMap.hasTeleport && curr.depth >= 1 && curr.depth <= 13 && !midIsBoss) {
      const skipNodes = sl.dagNodes.filter(n => n.depth === curr.depth + 2);
      const skipVerb = canStepNext ? '✦ 传送越层折跃 →' : '⏳ 清剿后折跃 →';
      for (const sn of skipNodes) {
        cards.push(`
          <button type="button" data-dag-skip="${escSlotHtml(sn.nodeId)}" aria-disabled="${canStepNext ? 'false' : 'true'}" class="dag-skip-btn text-left p-2.5 rounded-lg border border-fuchsia-500/70 bg-purple-950/35 hover:bg-purple-900/45 transition ${lockedBranchCls}">
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="font-bold text-fuchsia-200">${skipVerb} ${escSlotHtml(sn.name)}</span>
              <span class="text-[10px] mono-num px-1 rounded bg-purple-950 border border-fuchsia-500/50 text-fuchsia-200">越过D${escSlotHtml(curr.depth + 1)}</span>
            </div>
            <p class="text-[11px] text-purple-200/80 line-clamp-2">${mobProfMap.hasPermanentTeleport ? '零消耗空间穿墙' : `消耗1发传送聚气(余${mobProfMap.chargesLeft})`} · 直扑目标节点！</p>
          </button>
        `);
      }
    }
    if (typeof Stage7Runtime !== 'undefined' && curr.depth === 0 && Stage7Runtime.canOpenSecretCowLevel()) {
      cards.push(`
        <button type="button" data-open-cow-level="1" class="dag-cow-btn text-left p-2.5 rounded-lg border border-amber-400/70 bg-amber-950/30 hover:bg-amber-900/40 transition">
          <div class="flex items-center justify-between text-xs mb-1">
            <span class="font-bold text-amber-200">🐄 维特之脚+回城书 → 开启【秘密奶牛关】</span>
            <span class="text-[10px] mono-num px-1 rounded bg-black/70 text-amber-300">15,000金</span>
          </div>
          <p class="text-[11px] text-stone-300 line-clamp-2">D15巴尔通关牧场：5波双倍高密度地狱狂牛+牛魔王 · 专产多孔无形精英底材/符文/宝珠！</p>
        </button>
      `);
    }
    const diffSpecCur = ensureSlotDifficultyFields(sl);
    const diffBox = document.getElementById('dagDifficultySelector');
    if (diffBox) {
      patchInteractiveHtmlV43(diffBox, ['normal', 'nightmare', 'hell'].map((did: DifficultyId) => {
        const dObj = DIFFICULTY_TIERS[did];
        const unlocked = sl.unlockedDifficulties.includes(did);
        const isCurD = sl.difficulty === did;
        return `<button type="button" data-switch-diff="${did}" aria-disabled="${unlocked ? 'false' : 'true'}" class="px-2 py-0.5 rounded border transition ${isCurD ? dObj.pillActiveCls : (unlocked ? dObj.pillIdleCls : 'bg-stone-950 border-stone-800 text-stone-600 opacity-60 cursor-not-allowed')}" title="${unlocked ? `${dObj.fullLabel} · 抗性惩罚 -${dObj.resPenalty}%（在营地或路点可随时切换重绘远征）` : `击败前一难度 D15 毁灭之王·巴尔后解锁`}">${unlocked ? '' : '🔒 '}${dObj.name}${dObj.resPenalty > 0 ? `(-${dObj.resPenalty}抗)` : ''}</button>`;
      }).join(''));
    }
    if (nextNodes.length === 0 && curr.depth === 15) {
      const nextDiffId = diffSpecCur.id === 'normal' ? 'nightmare' : (diffSpecCur.id === 'nightmare' ? 'hell' : null);
      if (nextDiffId && curr.cleared && sl.unlockedDifficulties.includes(nextDiffId)) {
        const nxDiff = DIFFICULTY_TIERS[nextDiffId];
        cards.push(`
          <button type="button" data-promote-diff="${nextDiffId}" class="text-left p-2.5 rounded-lg border border-amber-400 bg-amber-950/55 hover:bg-amber-900/60 transition">
            <div class="text-xs font-bold text-amber-200 mb-1">🏆 难度晋升 → 满载入库并踏入【${nxDiff.fullLabel}】！</div>
            <p class="text-[11px] text-amber-100/85">100% 撤离当前战利品，开启 ${nxDiff.name} 五幕新征途（抗性惩罚 -${nxDiff.resPenalty}% · 解锁更高阶符文与底材）！</p>
          </button>
        `);
      }
      cards.push(`
        <button type="button" data-recycle-diff="1" class="text-left p-2.5 rounded-lg border border-emerald-500 bg-emerald-950/40 hover:bg-emerald-900/50 transition">
          <div class="text-xs font-bold text-emerald-200 mb-1">★ 第五幕凯旋 → 100% 撤离入库并刷新【${diffSpecCur.name}】新轮次</div>
          <p class="text-[11px] text-emerald-300/80">将随身未入库战利品与保险匣全部存入共享仓库，并立即生成新的五幕远征路线（共 15 层）！</p>
        </button>
      `);
    }
    patchInteractiveHtmlV43(mapGridEl, cards.join(''));
    if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.renderExpeditionAutoGuide === 'function') {
      RuinsUxRuntime.renderExpeditionAutoGuide();
    }
    renderBattleTelemetryAndDefeatUiV44();
  },

  renderKeystonePreviewInModal() {
    const pri = document.querySelector<HTMLSelectElement>('#selPrimaryMastery')?.value || 'storm_sorcery';
    const sec = document.querySelector<HTMLSelectElement>('#selSecondaryMastery')?.value || 'horadric_arcanist';
    const box = document.getElementById('keystonePreviewBox');
    if (!box) return;
    if (pri === sec) {
      box.innerHTML = `<div class="text-red-300 font-semibold">主专精与副专精不可相同，请选择两系不同的专精组合！</div>`;
      return;
    }
    const ks = getKeystoneInfo(pri, sec);
    renderSafeHtml(box, `
      <div class="font-bold text-amber-200">激活交汇形态蜕变节点：${ks.name}</div>
      <div class="text-[11px] text-indigo-200">${ks.desc}</div>
      <div class="text-[11px] text-lime-300">独享主专精破格特权：${MASTERY_DEFS[pri].priv}</div>
    `);
  },

  renderArchiveModalBody() {
    const v41Arch = getActiveV41LiveSession();
    const v41SessArch = v41Arch?.getSession() ?? null;
    const line = document.getElementById('archiveTelemetryLine');
    if (line) {
      const adapterLabel = this.getStorageAdapter ? this.getStorageAdapter().displayLabel : '临时存档，关闭后会丢失';
      const activeTotalItems = v41SessArch
        ? Object.values(v41SessArch.equippedBySlot).filter(Boolean).length +
          Object.values(v41SessArch.mercEquippedBySlot).filter(Boolean).length +
          v41SessArch.inventory.length +
          (v41SessArch.stash?.length ?? 0)
        : Object.keys(this.itemsLedger).length;
      line.textContent = `保存位置：${adapterLabel} · 当前域与先驱共 ${activeTotalItems} 件装备。清除浏览器数据前请先导出存档。`;
    }
    const archBound = document.getElementById('archiveBoundaryBannerV47');
    if (archBound) renderSafeHtml(archBound, renderArchiveBoundaryAndFiveStatesHtmlV47());
    const tbl = document.getElementById('archiveSlotsTable');
    if (tbl) {
      renderSafeHtml(tbl, this.slots.map((s: ChronicleSlot, idx: number) => {
        const isCur = s.slotId === this.activeSlotId;
        const rKey = `${s.realm}:${s.seasonId || 'standard'}`;
        const sameDomainAsActive = v41SessArch && ((s.realm === 'hardcore' ? 'expert' : 'normal') === v41SessArch.domain);
        const eqCnt = isCur && v41SessArch
          ? Object.values(v41SessArch.equippedBySlot).filter(Boolean).length
          : Object.values<import('../../core-sim/types').ItemEntity>(this.itemsLedger).filter(x => x.ownerScope.startsWith(`char:${s.slotId}:equipped:`)).length;
        const sharedCnt = sameDomainAsActive && v41SessArch
          ? (v41SessArch.stash?.length ?? 0)
          : Object.values<import('../../core-sim/types').ItemEntity>(this.itemsLedger).filter(x => x.ownerScope === `shared:${rKey}:stash`).length;
        const safeSid = escCeremonyHtml(s.slotId);
        const safeName = escCeremonyHtml(s.heroName);
        const safeTitle = escCeremonyHtml(getSlotEffectiveTitle(s));
        const safeRKey = escCeremonyHtml(rKey);
        const safeGolem = s.ironGolem ? escCeremonyHtml(s.ironGolem.sourceName) : '';
        return `
          <div class="p-2.5 rounded-lg bg-stone-900 border ${isCur ? 'border-amber-400' : 'border-stone-800'} flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-bold ${s.realm === 'hardcore' ? 'text-red-300' : 'text-emerald-300'}">[${s.realm === 'hardcore' ? '专家模式' : '普通模式'}]</span>
              <span class="font-bold text-amber-100 ml-1">#${idx + 1} ${safeName}</span>
              <span class="text-stone-400 ml-1">Lv.${s.level} · 【${safeTitle}】(${isSlotClassExpertiseMode(s) ? `${MASTERY_DEFS[s.primaryMastery].name}${MASTERY_DEFS[s.primaryMastery].genderSign} · 单职宗师` : `${MASTERY_DEFS[s.primaryMastery].name}${MASTERY_DEFS[s.primaryMastery].genderSign} / ${MASTERY_DEFS[s.secondaryMastery].name}`})</span>
              ${s.isFallenHardcore ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-red-950 text-red-300 text-[10px] font-bold">已陨落封存</span>' : ''}
              <div class="text-[11px] text-stone-400 mono-num mt-0.5">穿戴: ${eqCnt} 件 · 所属分区公共大箱子(${safeRKey}): ${sharedCnt} 件${s.ironGolem ? ` · 持久化钢铁石魔: ${safeGolem}` : ''}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${this.slots.length > 1 ? `
                <button type="button" data-modal-move="${safeSid}" data-move-dir="up" ${idx === 0 ? 'disabled' : ''} class="px-1.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-700 text-[11px] text-stone-300 disabled:opacity-25" title="上移">▲</button>
                <button type="button" data-modal-move="${safeSid}" data-move-dir="down" ${idx === this.slots.length - 1 ? 'disabled' : ''} class="px-1.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-700 text-[11px] text-stone-300 disabled:opacity-25" title="下移">▼</button>
              ` : ''}
              <button type="button" data-modal-rename="${safeSid}" class="px-2 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-700 text-xs text-amber-200" title="重命名此角色">✎ 改名</button>
              <button type="button" data-modal-switch="${safeSid}" class="modal-slot-switch px-2.5 py-1 rounded text-xs font-semibold ${isCur ? 'bg-amber-800 text-amber-100' : 'bg-stone-800 hover:bg-stone-700 text-stone-200'}">${isCur ? '当前激活' : '切换'}</button>
              <button type="button" data-modal-delete="${safeSid}" class="modal-slot-delete px-2 py-1 rounded text-xs font-semibold border ${this.armedDeleteSlotId === s.slotId ? 'bg-red-800 border-red-400 text-white' : 'bg-stone-950 hover:bg-red-950/60 border-stone-700 text-red-300'}">${this.armedDeleteSlotId === s.slotId ? '确认永删?' : '删除'}</button>
            </div>
          </div>
        `;
      }).join(''));
    }
    const fallen: ChronicleSlot[] = this.slots.filter((s: ChronicleSlot) => s.isFallenHardcore);
    const fBox = document.getElementById('hallOfFallenList');
    if (fBox) {
      renderSafeHtml(fBox, fallen.length === 0
        ? '<div class="text-stone-500">暂无陨落的专家级英雄（切换到 [HC] 槽位后点击【测试致死结算】可验证英灵殿封存与保险匣遗物继承）</div>'
        : fallen.map(f => `<div class="p-2 rounded bg-red-950/40 border border-red-800/60 text-red-200">✝ ${escCeremonyHtml(f.epitaph)}</div>`).join(''));
    }
  },

  bindChronicleEvents() {
    document.getElementById('slotSwitcherPills').addEventListener('click', e => {
      const renBtn = (e.target as HTMLElement).closest('[data-top-rename-slot]');
      if (renBtn) {
        e.stopPropagation();
        this.openRenameSlotModal(renBtn.getAttribute('data-top-rename-slot'));
        return;
      }
      const mvBtn = (e.target as HTMLElement).closest('[data-top-move-slot]');
      if (mvBtn) {
        e.stopPropagation();
        this.moveCharacterSlot(mvBtn.getAttribute('data-top-move-slot'), mvBtn.getAttribute('data-move-dir'));
        return;
      }
      const delBtn = (e.target as HTMLElement).closest('.slot-pill-del');
      if (delBtn) {
        e.stopPropagation();
        const delSid = delBtn.getAttribute('data-top-del-slot');
        if (delSid) this.handleSafeDeleteSlotClick(delSid);
        return;
      }
      const btn = (e.target as HTMLElement).closest('.slot-pill-btn');
      if (!btn) return;
      const sid = btn.getAttribute('data-switch-slot');
      if (sid && sid !== this.activeSlotId) {
        this.loadSlotIntoLiveGame(sid, false);
        this.flushToIdb(true);
        const sl = this.getActiveSlot();
        showToast(`已切换至存档槽【${sl.heroName}】(${sl.realm === 'hardcore' ? '专家级独立分区' : '软核共享分区'})`, 'info');
      }
    });

    const ppCycleBtn = document.getElementById('btnCyclePlayersCount');
    if (ppCycleBtn) ppCycleBtn.addEventListener('click', () => this.cyclePlayersDifficulty());
    const hellTormentBtn = document.getElementById('btnCycleHellTorment');
    if (hellTormentBtn) hellTormentBtn.addEventListener('click', () => this.cycleHellTormentTier());
    const wt3PinChallengeBtn = document.getElementById('btnChallengeWt3Pinnacle');
    if (wt3PinChallengeBtn) wt3PinChallengeBtn.addEventListener('click', () => {
      if (typeof Stage7Runtime !== 'undefined') Stage7Runtime.openWt3PinnacleBoss();
    });
    const tzRotBtn = document.getElementById('btnRotateTerrorZone');
    if (tzRotBtn) tzRotBtn.addEventListener('click', () => this.rotateTerrorZoneAct(true));
    const diffSelEl = document.getElementById('dagDifficultySelector');
    if (diffSelEl) {
      bindInteractivePressGuardV43(diffSelEl);
      diffSelEl.addEventListener('click', e => {
        const target = resolveInteractiveTargetV43(diffSelEl, e);
        const btn = target?.closest?.('[data-switch-diff]');
        if (btn) {
          beginInteractiveActionCommitV43(diffSelEl);
          this.switchSlotDifficulty(btn.getAttribute('data-switch-diff'), false);
        }
      });
    }
    const mapGridBindEl = document.getElementById('roguelikeMapGrid');
    bindInteractivePressGuardV43(mapGridBindEl);
    mapGridBindEl.addEventListener('click', e => {
      const target = resolveInteractiveTargetV43(mapGridBindEl, e);
      if (!target || typeof target.closest !== 'function') return;
      beginInteractiveActionCommitV43(mapGridBindEl);
      const promBtn = target.closest('[data-promote-diff]');
      if (promBtn) {
        e.stopPropagation();
        this.switchSlotDifficulty(promBtn.getAttribute('data-promote-diff'), true);
        return;
      }
      const recBtn = target.closest('[data-recycle-diff]');
      if (recBtn) {
        e.stopPropagation();
        this.switchSlotDifficulty(this.getActiveSlot()?.difficulty || 'hell', true);
        return;
      }
      if (target.closest('.dag-cow-btn') && typeof Stage7Runtime !== 'undefined') {
        e.stopPropagation();
        Stage7Runtime.openSecretCowLevel();
        return;
      }
      const skipBtn = target.closest('.dag-skip-btn');
      if (skipBtn) {
        e.stopPropagation();
        this.advanceToDagNode(skipBtn.getAttribute('data-dag-skip'), true);
        return;
      }
      const branchBtn = target.closest('.dag-branch-btn');
      if (branchBtn) {
        e.stopPropagation();
        this.advanceToDagNode(branchBtn.getAttribute('data-dag-next'), false);
      }
    }, true);

    document.getElementById('btnEmergencyTp').addEventListener('click', () => this.triggerEmergencyTownPortal(false));
    document.getElementById('btnSimulateLethal').addEventListener('click', () => this.settleDefeat('深渊 D12 信念电鬼齐射压测'));
    document.getElementById('btnNewExpedition').addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      const sl = this.getActiveSlot();
      if (sl.isFallenHardcore) {
        showToast('已陨落专家级角色无法重开远征，请创建新角色继承专家公共大箱子！', 'error');
        return;
      }
      if (Game.bag.length > 0 && !this.canAccessSharedStashHere()) {
        showToast(`还有 ${Game.bag.length} 件战利品未入库，请先到路点或使用回城卷轴`, 'warn');
        return;
      }
      if (Game.bag.length > 0) this.extractAtWaypointOrCamp();
      ensureSlotDifficultyFields(sl);
      sl.dagNodes = this.generate15LayerDag((Date.now() & 0x7fffffff) ^ (Math.random() * 999999 | 0), sl.difficulty);
      sl.currentNodeId = 'd0_camp';
      sl.expeditionStreak = 0;
      sl.expeditionRunIdV491 = `exp491:${String(sl.slotId || 'slot')}:${Date.now().toString(36)}`;
      sl.expeditionBossClearsInRunV491 = {};
      sl.pendingHellD15FinaleReturnV491 = null;
    rechargeTeleportItemsAtCamp();
      sl.tpScrolls = 3;
      sl.activeShrines = [];
      this.syncDagToLegacyMapNodes();
      spawnWaveForCurrentNode();
      this.syncLedgerScopesAndSave();
      showToast('已生成新的五幕远征路线，共 15 层', 'gold');
      renderAll();
    }, true);

    document.getElementById('btnFlushSaveNow').addEventListener('click', () => this.flushToIdb(false));

    // 新建角色弹窗
    const openNewModal = () => {
      closeTopHeaderDrawers();
      this.renderKeystonePreviewInModal();
      syncNewSlotModalMasteryPlaystyleDomV47();
      document.getElementById('newSlotModal').classList.remove('hidden');
    };
    document.getElementById('btnOpenNewSlotModal').addEventListener('click', openNewModal);
    document.getElementById('btnCreateSuccessorHc').addEventListener('click', () => {
      const hcRadio = document.querySelector<HTMLInputElement>('input[name="newSlotRealm"][value="hardcore"]');
      if (hcRadio) hcRadio.checked = true;
      openNewModal();
    });
    document.getElementById('btnCloseNewSlotModal').addEventListener('click', () => {
      document.getElementById('newSlotModal').classList.add('hidden');
    });
    const newSlotModalEl = document.getElementById('newSlotModal');
    if (newSlotModalEl) {
      newSlotModalEl.addEventListener('click', e => {
        if ((e.target as HTMLElement) === newSlotModalEl) newSlotModalEl.classList.add('hidden');
      });
    }
    document.querySelector<HTMLSelectElement>('#selPrimaryMastery')?.addEventListener('change', () => this.renderKeystonePreviewInModal());
    document.querySelector<HTMLSelectElement>('#selSecondaryMastery')?.addEventListener('change', () => this.renderKeystonePreviewInModal());
    document.getElementById('btnConfirmCreateSlot').addEventListener('click', async () => {
      const name = document.querySelector<HTMLInputElement>('#inpNewHeroName')?.value || '';
      const pri = document.querySelector<HTMLSelectElement>('#selPrimaryMastery')?.value || 'storm_sorcery';
      const sec = document.querySelector<HTMLSelectElement>('#selSecondaryMastery')?.value || 'horadric_arcanist';
      const realm = document.querySelector<HTMLInputElement>('input[name="newSlotRealm"]:checked')?.value || 'softcore';
      const startMode = document.querySelector<HTMLInputElement>('input[name="newSlotStartMode"]:checked')?.value || 'pure_zero_legacy_lv1';
      const created = this.createNewCharacterSlot(name, realm, pri, sec, startMode);
      if (created) {
        const v41Bridge = (globalThis as any).PerpetualDuskV41;
        if (v41Bridge && typeof v41Bridge.syncV41FromHostHero === 'function') {
          await v41Bridge.syncV41FromHostHero(created.heroName || name, realm, pri, created.charBuild?.doctrine || 'A', created.slotId);
        }
        document.getElementById('newSlotModal').classList.add('hidden');
      }
    });

    // 存档库与导入导出弹窗
    document.getElementById('btnOpenArchiveModal').addEventListener('click', async () => {
      closeTopHeaderDrawers();
      this.renderArchiveModalBody();
      const code = await exportWholeArchiveV42();
      { const _tc = document.querySelector<HTMLTextAreaElement>('#txtChronicleCode'); if (_tc) _tc.value = code; }
      document.getElementById('archiveManagerModal').classList.remove('hidden');
    });
    document.getElementById('btnCloseArchiveModal').addEventListener('click', () => {
      document.getElementById('archiveManagerModal').classList.add('hidden');
    });
    document.getElementById('btnExportLegacyV2ReadOnly')?.addEventListener('click', async () => {
      const g = globalThis as any;
      const v4Info = g.PerpetualDuskV4?.getBuildPreview?.();
      showToast(`V4 独立账本 (PerpetualDuskChronicleDB_v4) 运行正常，就绪态: ${v4Info?.readinessBadge?.status ?? 'runnable'}`, 'gold');
    });
    const archModalEl = document.getElementById('archiveManagerModal');
    if (archModalEl) {
      archModalEl.addEventListener('click', e => {
        if ((e.target as HTMLElement) === archModalEl) archModalEl.classList.add('hidden');
      });
    }
    document.getElementById('archiveSlotsTable').addEventListener('click', e => {
      const delBtn = (e.target as HTMLElement).closest('.modal-slot-delete');
      if (delBtn) {
        const sid = delBtn.getAttribute('data-modal-delete');
        if (sid) this.handleSafeDeleteSlotClick(sid, () => this.renderArchiveModalBody());
        return;
      }
      const mRen = (e.target as HTMLElement).closest('[data-modal-rename]');
      if (mRen) {
        this.openRenameSlotModal(mRen.getAttribute('data-modal-rename'));
        return;
      }
      const mMv = (e.target as HTMLElement).closest('[data-modal-move]');
      if (mMv) {
        this.moveCharacterSlot(mMv.getAttribute('data-modal-move'), mMv.getAttribute('data-move-dir'));
        return;
      }
      const sw = (e.target as HTMLElement).closest('.modal-slot-switch');
      if (!sw) return;
      const sid = sw.getAttribute('data-modal-switch');
      if (sid) {
        this.loadSlotIntoLiveGame(sid, false);
        this.renderArchiveModalBody();
      }
    });
    for (const openWipeId of ['btnOpenWipeAllFromArchive', 'btnOpenWipeAllFromDrawer', 'btnOpenWipeAllFromCampfire', 'btnJumpToWipeAllFromClearStash']) {
      const trigEl = document.getElementById(openWipeId);
      if (trigEl) {
        trigEl.addEventListener('click', () => this.openWipeAllChronicleModal());
      }
    }
    const wipeModalEl = document.getElementById('wipeAllChronicleModal');
    const chkWipeEl = document.querySelector<HTMLInputElement>('#chkConfirmWipeAllChronicle');
    const btnConfirmWipeEl = document.querySelector<HTMLButtonElement>('#btnConfirmWipeAllChronicle');
    const closeWipeFn = () => { if (wipeModalEl) wipeModalEl.classList.add('hidden'); };
    if (chkWipeEl && btnConfirmWipeEl) {
      chkWipeEl.addEventListener('change', () => {
        btnConfirmWipeEl.disabled = !chkWipeEl.checked;
      });
    }
    if (btnConfirmWipeEl) {
      btnConfirmWipeEl.addEventListener('click', async () => {
        if (!chkWipeEl || !chkWipeEl.checked) return;
        await this.wipeAllChronicleData();
      });
    }
    const btnCloseWipeX = document.getElementById('btnCloseWipeAllModal');
    const btnCancelWipe = document.getElementById('btnCancelWipeAllChronicle');
    if (btnCloseWipeX) btnCloseWipeX.addEventListener('click', closeWipeFn);
    if (btnCancelWipe) btnCancelWipe.addEventListener('click', closeWipeFn);
    if (wipeModalEl) {
      wipeModalEl.addEventListener('click', e => {
        if ((e.target as HTMLElement) === wipeModalEl) closeWipeFn();
      });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && wipeModalEl && !wipeModalEl.classList.contains('hidden')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeWipeFn();
      }
    });

    const resetPureBtn = document.getElementById('btnResetPureSeason');
    if (resetPureBtn) {
      resetPureBtn.addEventListener('click', () => {
        if (!this.armedPureReset) {
          this.armedPureReset = true;
          resetPureBtn.textContent = '⚠ 再次点击确认清空纯净赛季?';
          resetPureBtn.className = 'px-2.5 py-1 rounded bg-red-800 border border-red-300 text-white text-[11px] font-bold';
          setTimeout(() => {
            this.armedPureReset = false;
            resetPureBtn.textContent = '🔥 重置纯净开荒赛季域';
            resetPureBtn.className = 'px-2.5 py-1 rounded bg-stone-900 hover:bg-red-950/70 border border-amber-700/60 text-amber-200 text-[11px] font-semibold';
          }, 4500);
          showToast('再次点击将重置纯净开荒域 (pioneer_s1) 的全部角色与公共箱（标准终局沙盒角色不受影响）', 'warn');
          return;
        }
        this.armedPureReset = false;
        resetPureBtn.textContent = '🔥 重置纯净开荒赛季域';
        resetPureBtn.className = 'px-2.5 py-1 rounded bg-stone-900 hover:bg-red-950/70 border border-amber-700/60 text-amber-200 text-[11px] font-semibold';
        this.captureLiveGameIntoActiveSlot();
        // 删除所有归属 pioneer_s1 的装备账本与角色槽（若仅剩纯净槽则自动保留或切换到标准槽/新建Lv.1拓荒者）
        for (const [uidKey, rec] of Object.entries<import('../../core-sim/types').ItemEntity>(this.itemsLedger)) {
          if ((rec.realmKey || '').includes('pioneer')) delete this.itemsLedger[uidKey];
        }
        delete this.realms['softcore:pioneer_s1'];
        delete this.realms['hardcore:pioneer_s1'];
        const remaining = this.slots.filter((s: ChronicleSlot) => !(s.seasonId || '').startsWith('pioneer'));
        if (remaining.length > 0) {
          this.slots = remaining;
          this.activeSlotId = this.slots[0].slotId;
          this.loadSlotIntoLiveGame(this.activeSlotId, true);
          this.flushToIdb(true);
          this.renderArchiveModalBody();
          showToast('纯净零遗产开荒赛季域 (pioneer_s1) 已彻底归零重置！（终局沙盒角色保留完好）', 'gold');
          renderAll();
        } else {
          this.slots = [];
          this.activeSlotId = '';
          this.loadSlotIntoLiveGame('', true);
          this.flushToIdb(true);
          document.getElementById('archiveManagerModal').classList.add('hidden');
          renderAll();
          if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.openCampfireHall();
          showToast('纯净零遗产开荒赛季域 (pioneer_s1) 已彻底归零重置！请在篝火大厅选择新赛季先驱', 'gold');
        }
      });
    }
    document.getElementById('btnExportChronicle').addEventListener('click', async () => {
      const code = await exportWholeArchiveV42();
      if (!code) return;
      { const _tc = document.querySelector<HTMLTextAreaElement>('#txtChronicleCode'); if (_tc) _tc.value = code; }
      const copied = await copyTextSafe(code);
      showToast(copied ? '已复制全部角色的存档码，请粘贴到安全的地方保存。' : '已生成存档码，请从文本框手动复制。', copied ? 'gold' : 'info');
    });
    document.getElementById('btnImportChronicle').addEventListener('click', () => {
      const raw = document.querySelector<HTMLTextAreaElement>('#txtChronicleCode')?.value || '';
      void importWholeArchiveV42(raw);
    });
  }
  });

  Object.assign(Stage6Runtime, {
  renderCharmMatrixUI() {
    const gridEl = document.getElementById('charmGrid10x4');
    const sum = this.getCharmSummary();
    const tabOccEl = document.getElementById('charmTabOccLabel');
    if (tabOccEl) tabOccEl.textContent = String(sum.occupied);
    const v41Ch = getActiveV41LiveSession();
    const bagCntEl = document.getElementById('bagCountLabel');
    if (bagCntEl) bagCntEl.textContent = String(v41Ch ? v41Ch.getSession().inventory.length : Game.bag.length);
    const maxCapSpan = document.getElementById('bagMaxCapLabel');
    if (maxCapSpan) maxCapSpan.textContent = String(v41Ch ? BAG_CAPACITY_V41 : sum.bagCap);
    const cubeChk = document.getElementById('chkCarryCubeInBag') as HTMLInputElement | null;
    if (cubeChk) cubeChk.checked = Boolean(this.carriesCubeInBag);
    InventoryWorkspace.syncSunderEffectiveStatusUI();

    if (!gridEl) return;
    const grid = this.buildGridMap();
    const spEl = document.getElementById('charmSpaceReadout');
    if (spEl) {
      spEl.textContent = `已占 ${sum.occupied}/40 格 (空余 ${sum.freeCells} 格${this.carriesCubeInBag ? ' + 方块盒扩容' : ''}) · 有效拾取上限 ${sum.bagCap} 件`;
    }

    const selCharmUid = InventoryWorkspace.selectedSpecial?.kind === 'charm' ? InventoryWorkspace.selectedSpecial.uid : '';
    const cells = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = grid[r][c];
        if (!cell) {
          cells.push(`<div class="h-8 rounded border border-stone-800/80 bg-stone-950/60 flex items-center justify-center text-[9px] text-stone-700 mono-num" title="空闲格 (${c + 1},${r + 1})">空</div>`);
        } else if (cell.kind === 'cube') {
          cells.push(`<div class="h-8 rounded border border-amber-500/80 bg-amber-950/60 flex items-center justify-center text-[9px] font-bold text-amber-200" title="赫拉迪姆方块盒 (2×2)">方块</div>`);
        } else {
          const ch = cell.charm;
          const isSel = selCharmUid === ch.uid;
          const uid = escCeremonyHtml(ch.uid);
          cells.push(`<button type="button" data-charm-cell-uid="${uid}" data-hover-charm="placed:${uid}" class="charm-cell-btn h-8 rounded border ${escCeremonyHtml(ch.color)} ${isSel ? 'ring-2 ring-amber-300' : ''} flex items-center justify-center text-[9px] font-bold truncate px-0.5 hover:brightness-125 transition" title="点击检视详情（桌面双击可快捷卸下）">${cell.isHead ? escCeremonyHtml(ch.short) : '⋮'}</button>`);
        }
      }
    }
    renderSafeHtml(gridEl, cells.join(''));

    const a = sum.agg;
    const sunderLbl = (typeof getActiveDamageProfile === 'function') ? getActiveDamageProfile().sunderTag : '破免大板';
    const placedSunder = (this.placedCharms || []).find((p: any) => p?.charm && (p.charm.uniqueGroup === 'sunder' || p.charm.stats?.sunderLight))?.charm;
    const statChips: string[] = [];
    if ((a.allSkills + a.skills) > 0) statChips.push(`+${a.allSkills + a.skills}技能`);
    if (a.life > 0) statChips.push(`+${a.life}生命`);
    if (a.mana > 0) statChips.push(`+${a.mana}法力`);
    if (a.allRes > 0) statChips.push(`+${a.allRes}%全抗`);
    if (a.lightRes > 0) statChips.push(`+${a.lightRes}%电抗`);
    if (a.fireRes > 0) statChips.push(`+${a.fireRes}%火抗`);
    if (a.coldRes > 0) statChips.push(`+${a.coldRes}%冰抗`);
    if (a.poisonRes > 0) statChips.push(`+${a.poisonRes}%毒抗`);
    if (a.ed > 0) statChips.push(`+${a.ed}%ED`);
    if (a.flatDmg > 0) statChips.push(`+${a.flatDmg}点伤`);
    if (a.fhr > 0) statChips.push(`+${a.fhr}%FHR`);
    if (a.frw > 0) statChips.push(`+${a.frw}%高跑`);
    if (a.str > 0) statChips.push(`+${a.str}力`);
    if (a.dex > 0) statChips.push(`+${a.dex}敏`);
    if (a.def > 0) statChips.push(`+${a.def}防`);
    if (a.mf > 0) statChips.push(`+${a.mf}%MF`);
    if (a.gf > 0) statChips.push(`+${a.gf}%聚金`);
    if (Game.sunderEnabled && placedSunder) statChips.push(`[${placedSunder.short || sunderLbl}生效]`);
    const aggEl = document.getElementById('charmAggStatsBar');
    if (aggEl) {
      aggEl.textContent = `矩阵实际生效属性：${statChips.length > 0 ? statChips.join(' · ') : '暂无置入生效护身符'}`;
    }

    // 同步按钮上的预估数量与收益 (§5)
    const normalSalvCnt = (this.reserveCharms || []).filter((ch: any) => ch && !ch.uniqueGroup && !ch.locked && !ch.isPerfect && !(ch.stats && ch.stats.skills)).length;
    const btnNorm = document.getElementById('btnSalvageNormalCharms');
    if (btnNorm) {
      btnNorm.textContent = normalSalvCnt > 0 ? `🧹 拆普通符 (${normalSalvCnt}枚 / +${normalSalvCnt * 3}尘)` : '🧹 拆普通符';
    }

    const resEl = document.getElementById('charmReserveList');
    if (!resEl) return;
    renderSafeHtml(resEl, this.reserveCharms.length === 0
      ? '<span class="text-[11px] text-stone-500">备用匣为空（卸下的护身符或祭坛新灌注的护身符将存放于此）</span>'
      : this.reserveCharms.map((ch: any) => {
          const isSel = selCharmUid === ch.uid;
          const isRerollableGc = this.canRerollGrandCharm(ch);
          const uid = escCeremonyHtml(ch.uid);
          return `<div data-hover-charm="reserve:${uid}" class="group inline-flex items-center gap-1 rounded-lg border ${isSel ? 'border-amber-400 bg-[#251c10]' : 'border-stone-800/90 bg-stone-950/85'} p-1">
            <button type="button" data-inspect-reserve-charm="${uid}" class="px-2 py-1 rounded text-[11px] border ${escCeremonyHtml(ch.color)} hover:brightness-125 transition text-left pd-touch-target">[${Number(ch.w)}×${Number(ch.h)}] ${ch.locked ? '🔒 ' : ''}${escCeremonyHtml(ch.name)}</button>
            <button type="button" data-equip-charm="${uid}" class="hidden lg:inline-flex reserve-charm-btn px-1.5 py-0.5 rounded text-[10px] bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200" title="快捷摆入 10×4 矩阵">+摆入</button>
            <button type="button" data-lock-charm="${uid}" aria-label="${ch.locked ? '解锁护符' : '锁定护符'}" class="hidden lg:inline-flex group-hover:inline-flex focus:inline-flex lock-charm-btn px-1.5 py-0.5 rounded text-[10px] border ${ch.locked ? 'border-amber-500 bg-amber-950/75 text-amber-200' : 'border-stone-700 bg-stone-900 text-stone-400'}">${ch.locked ? '🔒' : '🔓'}</button>
            ${isRerollableGc ? `<button type="button" data-goto-altar-create="charm_reroll_gc" data-altar-target-uid="${uid}" class="hidden lg:inline-flex group-hover:inline-flex focus:inline-flex px-1.5 py-0.5 rounded text-[10px] border border-amber-500/60 bg-amber-950/75 text-amber-200 hover:bg-amber-900" title="前往祭坛洗练此 1×3 大板">↻洗板</button>` : ''}
          </div>`;
        }).join(''));
  },
  renderCubeSocketWorkshop(area: HTMLElement, _allOwned: ReturnType<typeof getAllOwnedItems>) {
    if (area) WorkshopWorkspace.renderCubeSocketPage(area);
  },

  renderCasterCraftWorkshop(area: HTMLElement) {
    if (area) WorkshopWorkspace.renderCasterCraftPage(area);
  },

  bindStage6Events() {
    this.initDefaultCharms();

    // 四大契约随从改签与专属战术姿态切换委托
    document.getElementById('mercBattleCard').addEventListener('click', e => {
    if ((e.target as HTMLElement).closest('[data-merc-buyback]')) {
      reviveMercenaryWithGold();
      return;
    }
      const mtBtn = (e.target as HTMLElement).closest('[data-merc-type]');
      if (mtBtn) {
        switchMercenaryContract(mtBtn.getAttribute('data-merc-type'));
        return;
      }
      const ab = (e.target as HTMLElement).closest('.merc-aura-btn');
      if (!ab) return;
      Game.mercAura = ab.getAttribute('data-merc-aura');
      const spec = getActiveMercSpec();
      const stObj = spec.stances.find((s: [string, string, string]) => s[0] === Game.mercAura) || spec.stances[0];
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        const sl = ChronicleRuntime.getActiveSlot();
        if (sl) sl.mercAura = Game.mercAura;
        ChronicleRuntime.syncLedgerScopesAndSave();
      }
      showToast(`【${spec.shortTab}】已切换姿态为「${stObj[1]}」：${stObj[2]}`, 'gold');
      renderAll();
    });

    // v101：10×4 护身符矩阵滑动防误触 + 点击先检视详情 + 桌面快捷摆入 + 祭坛联动
    let charmPtrStartX = 0;
    let charmPtrStartY = 0;
    let charmDragMoved = false;
    const charmCardEl = document.getElementById('charmMatrixCard');
    if (charmCardEl) {
      charmCardEl.addEventListener('pointerdown', (ev: PointerEvent) => {
        charmPtrStartX = ev.clientX;
        charmPtrStartY = ev.clientY;
        charmDragMoved = false;
      }, { passive: true });
      charmCardEl.addEventListener('pointermove', (ev: PointerEvent) => {
        if (Math.abs(ev.clientX - charmPtrStartX) > 8 || Math.abs(ev.clientY - charmPtrStartY) > 8) {
          charmDragMoved = true;
        }
      }, { passive: true });
    }

    const charmGridEl = document.getElementById('charmGrid10x4');
    if (charmGridEl) {
      charmGridEl.addEventListener('click', e => {
        if (charmDragMoved) {
          e.preventDefault();
          e.stopPropagation();
          charmDragMoved = false;
          return;
        }
        const btn = (e.target as HTMLElement).closest('[data-charm-cell-uid]') as HTMLElement | null;
        if (!btn) return;
        const uid = btn.getAttribute('data-charm-cell-uid') || '';
        if (uid) {
          InventoryWorkspace.selectSpecialObject({ kind: 'charm', uid, source: 'placed' }, btn);
        }
      });
      charmGridEl.addEventListener('dblclick', e => {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
        const btn = (e.target as HTMLElement).closest('[data-charm-cell-uid]') as HTMLElement | null;
        if (!btn) return;
        const uid = btn.getAttribute('data-charm-cell-uid') || '';
        if (uid) this.unequipCharmToReserve(uid);
      });
    }

    const charmResEl = document.getElementById('charmReserveList');
    if (charmResEl) {
      charmResEl.addEventListener('click', e => {
        if (charmDragMoved) {
          e.stopPropagation();
          charmDragMoved = false;
          return;
        }
        const lockBtn = (e.target as HTMLElement).closest('.lock-charm-btn');
        if (lockBtn) {
          const targetUid = lockBtn.getAttribute('data-lock-charm');
          const foundCh = this.reserveCharms.find((x: any) => x && x.uid === targetUid);
          if (foundCh) {
            foundCh.locked = !foundCh.locked;
            if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
            renderInventoryView();
          }
          return;
        }
        const quickPlaceBtn = (e.target as HTMLElement).closest('.reserve-charm-btn');
        if (quickPlaceBtn) {
          this.autoPlaceFromReserve(quickPlaceBtn.getAttribute('data-equip-charm'));
          return;
        }
        const inspBtn = (e.target as HTMLElement).closest('[data-inspect-reserve-charm]') as HTMLElement | null;
        if (inspBtn) {
          const uid = inspBtn.getAttribute('data-inspect-reserve-charm') || '';
          if (uid) InventoryWorkspace.selectSpecialObject({ kind: 'charm', uid, source: 'reserve' }, inspBtn);
        }
      });
    }

    const chkCubeEl = document.getElementById('chkCarryCubeInBag');
    if (chkCubeEl) {
      chkCubeEl.addEventListener('change', e => {
        const checked = (e.target as HTMLInputElement).checked;
        if (checked) {
          const conflict = this.placedCharms.filter((p: any) => p.col >= 8 && p.row < 2);
          for (const c of conflict) this.unequipCharmToReserve(c.charm.uid);
        }
        this.carriesCubeInBag = checked;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        showToast(this.carriesCubeInBag ? '已携带赫拉迪姆方块盒 (占2×2，折叠扩容战利品拾取上限)' : '已将方块盒移出随身矩阵', 'info');
        renderAll();
      });
    }
    const btnSalvNormChm = document.getElementById('btnSalvageNormalCharms');
    if (btnSalvNormChm) {
      btnSalvNormChm.addEventListener('click', () => this.salvageNormalReserveCharms());
    }
    const btnDedupeUniqChm = document.getElementById('btnDedupeUniqueCharms');
    if (btnDedupeUniqChm) {
      btnDedupeUniqChm.addEventListener('click', () => this.dedupeInferiorUniqueCharmsInReserve());
    }

    // v102 §6.1：工坊动作统一收敛至 WorkshopWorkspace 单一事件所有者，不在 Stage6 重复挂载 workshopContentArea 监听
  }
  });

  Object.assign(GheedGambleRuntime, {
  renderGambleWorkshop(area: HTMLElement) {
    if (area) WorkshopWorkspace.renderGamblePage(area);
  }
  });

  Object.assign(Stage7Runtime, {
  renderHudBadgesHtml() {
    return `
      <span class="px-2 py-0.5 rounded bg-rose-950/80 border border-rose-700/60 text-rose-200" title="恐惧/憎恨/毁灭三钥库存">红门钥: ${this.keys.terror}/${this.keys.hate}/${this.keys.destruction}</span>
      <span class="px-2 py-0.5 rounded bg-orange-950/80 border border-orange-700/60 text-orange-200" title="恐惧之角/巴尔之眼/墨菲斯托之脑">器官: ${this.organs.horn}/${this.organs.eye}/${this.organs.brain}</span>
      <span class="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-700/60 text-purple-200" title="满100%触发地表裂隙魔君世界事件">地表魔君: ${this.worldEventPct}%</span>
    `;
  },

  renderEnemyAffixRowHtml(e: {
    comboWarn?: string;
    affixIds?: readonly string[];
    dualCapTriggered?: boolean;
    regenPerTick?: number;
    openWoundsTicks?: number;
  }) {
    const chips = [];
    if (e.comboWarn) {
      chips.push(`<span class="px-1.5 py-0.5 rounded bg-red-950 border border-red-400 text-red-200 font-bold animate-pulse">⚠ ${e.comboWarn}</span>`);
    }
    if (e.affixIds && e.affixIds.length > 0) {
      for (const id of e.affixIds) {
        const d = this.AFFIX_DEFS[id];
        if (d) chips.push(`<span class="px-1.5 py-0.5 rounded border ${d.cls}">${d.tag}</span>`);
      }
    }
    if (e.dualCapTriggered) {
      chips.push(`<span class="px-1.5 py-0.5 rounded bg-stone-950 border border-amber-600/60 text-amber-300" title="原版双免疫硬上限生效：第3系抗性已被截断在95%以内">双免封顶95%</span>`);
    }
    if (e.regenPerTick > 0) {
      const ow = (e.openWoundsTicks || 0) > 0;
      chips.push(ow
        ? `<span class="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-300">撕裂伤口断回血 (${(e.openWoundsTicks / 25).toFixed(1)}s)</span>`
        : `<span class="px-1.5 py-0.5 rounded bg-rose-950 border border-rose-600 text-rose-300">魔神自愈 +${e.regenPerTick * 25}/s</span>`);
    }
    if (chips.length === 0) return '';
    return `<div class="flex flex-wrap items-center gap-1 text-[10px] mono-num">${chips.join('')}</div>`;
  },

  renderPandemoniumWorkshop(area: HTMLElement) {
    if (area) WorkshopWorkspace.renderPandemoniumPage(area);
  },

  bindStage7Events() {
    this.initStage7();
    // v102 §6.1：终局秘境点击委托统一由 WorkshopWorkspace 单一所有者处理（含活动进行中防重开拦截）
  }
  });

  Object.assign(Stage8Runtime, {
  renderOfflineModalContent() {
    if (typeof document === 'undefined') return;
    const body = document.getElementById('offlineModalBody');
    if (!body || typeof ChronicleRuntime === 'undefined') return;
    const tm = this.getClockTelemetry();
    const routeOptsHtml = Object.values<{ id: string; name: string }>(this.FARM_ROUTES)
      .map((r) => `<option value="${r.id}">${r.name}</option>`)
      .join('');
    const slotsSig = ChronicleRuntime.slots.map((sl: ChronicleSlot) => `${sl.slotId}:${sl.isFallenHardcore ? 1 : 0}`).join('|');

    const renderTelemetryInner = () => `
      <div>
        <span class="font-bold text-sky-300">● 独立时钟源：${this.driverKind === 'web_worker' ? 'Dedicated Web Worker 线程 (防切后台节流)' : '主线程单调补偿定时器'}</span>
        <span class="text-stone-400 ml-2">螺旋死亡熔断阈值: 3,000ms (75帧)</span>
      </div>
      <div class="text-amber-200">实测 ${tm.tps} Ticks/s · 抖动 ±${tm.jitter}ms · 后台追帧 ${tm.catchUpCount} 次</div>
    `;

    const renderSlotMetaInner = (sl: ChronicleSlot, idx: number) => {
      const ev = this.evaluateSlotForRoute(sl, false);
      const safeBadge = sl.isFallenHardcore
        ? '<span class="px-1.5 py-0.5 rounded bg-red-950 text-red-300">已封存英灵殿</span>'
        : (ev.survivalScore >= 0.78
            ? `<span class="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-600/60 text-emerald-300">生存稳健 (${ev.survivalScore})</span>`
            : `<span class="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/70 text-amber-200">${sl.realm === 'hardcore' ? '越级·触发HC自动回城保护' : '越级·含跑尸耗时惩罚'} (${ev.survivalScore})</span>`);
      return `
        <div class="flex items-center gap-1.5">
          <span class="font-bold ${sl.realm === 'hardcore' ? 'text-red-300' : 'text-emerald-300'}">#${idx + 1} [${sl.realm === 'hardcore' ? 'HC' : 'SC'}] ${escCeremonyHtml(sl.heroName)}</span>
          <span class="text-[#dfc382]">${escCeremonyHtml(getSlotEffectiveTitle(sl))}</span>
          ${safeBadge}
        </div>
        <div class="text-[11px] text-stone-400 mono-num">测算 ${ev.estDps.toLocaleString()} DPS · ${ev.effTtk}s/波${ev.horkMult > 1 ? ` · <span class="text-amber-300">苦修挖尸双抽 ×${ev.horkMult}</span>` : ''}</div>
      `;
    };

    const renderUnclaimedInner = () => {
      const unclaimedSec = typeof ChronicleRuntime.getUnclaimedOfflineSeconds === 'function' ? ChronicleRuntime.getUnclaimedOfflineSeconds() : 0;
      const claimInFlight = isOfflineClaimInFlightV4();
      const fmtUnclaimed = unclaimedSec >= 3600
        ? `${Math.floor(unclaimedSec / 3600)}小时${Math.floor((unclaimedSec % 3600) / 60)}分${unclaimedSec % 60}秒`
        : (unclaimedSec >= 60 ? `${Math.floor(unclaimedSec / 60)}分${unclaimedSec % 60}秒` : `${unclaimedSec}秒`);
      return `
        <div>
          <span class="font-bold text-emerald-200">⏳ 待结算真实离线挂机时长：</span>
          <strong class="text-amber-300">${fmtUnclaimed}</strong>
          <span class="text-[11px] text-stone-400 ml-1.5">（关闭页面或切后台自动累计，单次最高累计 ${getGrailBonuses().offlineCapHours || 72}h）</span>
        </div>
        <button type="button" id="btnClaimRealOffline" ${unclaimedSec < 5 || claimInFlight ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg font-bold bg-emerald-800 hover:bg-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed border border-emerald-400/80 text-emerald-50 transition">
          ${claimInFlight ? '⏳ 正在结算离线收益…' : '🎁 领取真实离线收益'}
        </button>
      `;
    };

    const fallbackReportHtml = '<div class="p-3 rounded bg-black/50 border border-stone-800 text-center text-stone-400">真实离线收益请点击上方「🎁 领取真实离线收益」；下方三枚沙盒按钮可随时无损测算构筑挂机期望</div>';

    if (body.getAttribute('data-v43-offline-sig') !== slotsSig) {
      renderSafeHtml(body, `
        <div data-v43-off-telemetry="1" class="p-3 rounded-lg bg-stone-950 border border-sky-800/60 flex flex-wrap items-center justify-between gap-2 mono-num text-[11px]">
          ${renderTelemetryInner()}
        </div>
        <div class="space-y-2">
          <div class="font-bold text-amber-200">各角色存档槽后台并行驻守农场指派（可随时切换路线）：</div>
          ${ChronicleRuntime.slots.map((sl: ChronicleSlot, idx: number) => `
            <div class="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
              <div data-v43-off-slot-meta="${escCeremonyHtml(sl.slotId)}" class="space-y-0.5">
                ${renderSlotMetaInner(sl, idx)}
              </div>
              <select data-slot-route="${escCeremonyHtml(sl.slotId)}" ${sl.isFallenHardcore ? 'disabled' : ''} class="slot-route-select rounded bg-black border border-stone-700 px-2 py-1 text-[11px] text-amber-100 focus:outline-none focus:border-amber-500"></select>
            </div>
          `).join('')}
        </div>
        <div data-v43-off-unclaimed="1" class="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/60 flex flex-wrap items-center justify-between gap-2 text-xs mono-num">
          ${renderUnclaimedInner()}
        </div>
        <div data-v43-off-4reasons="1">${renderOfflineFourReasonSplitHtmlV47()}</div>
        <div class="space-y-1.5">
          <div class="text-[11px] text-stone-400">🧪 沙盒无损推演（仅预估当前配装效率、收益期望与专家 HC 熔断回城阈值，不写入正式存档）：</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button type="button" id="btnRunParallel2h" class="py-2 px-3 rounded-lg font-bold bg-indigo-900/90 hover:bg-indigo-800 border border-indigo-400/70 text-indigo-50 transition">
              🧪 沙盒预演 2 小时
            </button>
            <button type="button" id="btnRunParallel8h" class="py-2 px-3 rounded-lg font-bold bg-amber-900/90 hover:bg-amber-800 border border-amber-400/70 text-amber-50 transition">
              🧪 沙盒预演 8 小时
            </button>
            <button type="button" id="btnRunHcBailoutTest" class="py-2 px-3 rounded-lg font-bold bg-rose-950 hover:bg-rose-900 border border-rose-500/70 text-rose-100 transition" title="纯沙盒模拟专家级角色越级驻守尼拉塞克尸爆神殿，验证 HC 离线自动捏回城卷轴保护（不污染正式存档）">
              🧪 12h 越级压测 (沙盒)
            </button>
          </div>
        </div>
        <div data-v43-off-report="1">${this.lastReportHtml || fallbackReportHtml}</div>
      `);
      body.setAttribute('data-v43-offline-sig', slotsSig);
    } else {
      const telEl = body.querySelector('[data-v43-off-telemetry]') as HTMLElement | null;
      if (telEl) renderSafeHtml(telEl, renderTelemetryInner());
      ChronicleRuntime.slots.forEach((sl: ChronicleSlot, idx: number) => {
        const metaEl = body.querySelector(`[data-v43-off-slot-meta="${CSS.escape(sl.slotId)}"]`) as HTMLElement | null;
        if (metaEl) renderSafeHtml(metaEl, renderSlotMetaInner(sl, idx));
      });
      const uncEl = body.querySelector('[data-v43-off-unclaimed]') as HTMLElement | null;
      if (uncEl) renderSafeHtml(uncEl, renderUnclaimedInner());
      const rsnEl = body.querySelector('[data-v43-off-4reasons]') as HTMLElement | null;
      if (rsnEl) renderSafeHtml(rsnEl, renderOfflineFourReasonSplitHtmlV47());
      const repEl = body.querySelector('[data-v43-off-report]') as HTMLElement | null;
      if (repEl) renderSafeHtml(repEl, this.lastReportHtml || fallbackReportHtml);
    }

    for (const sl of ChronicleRuntime.slots) {
      const curRoute = this.ensureSlotDefaultRoute(sl);
      const sel = body.querySelector(`[data-slot-route="${CSS.escape(sl.slotId)}"]`) as HTMLSelectElement | null;
      if (sel) {
        sel.disabled = Boolean(sl.isFallenHardcore);
        syncSelectOptionsPreservingOpenV43(sel, routeOptsHtml, curRoute, true);
      }
    }
  },

  openOfflineDispatchModal(initialHours = 0) {
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && typeof ChronicleRuntime.accrueOfflineSecondsFromClockGap === 'function') {
      ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now());
    }
    if (initialHours > 0) {
      this.executeParallelMonteCarlo(initialHours * 3600, false, false);
    } else {
      this.renderOfflineModalContent();
    }
    document.getElementById('offlineModal').classList.remove('hidden');
  },

  bindStage8Events() {
    if (typeof document !== 'undefined' && (document as any)._v45Stage8EventsBound) return;
    if (typeof document !== 'undefined') (document as any)._v45Stage8EventsBound = true;
    const btnDisp = document.getElementById('btnOpenDispatchOnly');
    if (btnDisp) btnDisp.addEventListener('click', () => {
      closeTopHeaderDrawers();
      this.openOfflineDispatchModal(0);
    });
    const modalBody = document.getElementById('offlineModalBody');
    modalBody.addEventListener('change', e => {
      const sel = (e.target as HTMLElement).closest<HTMLSelectElement>('.slot-route-select');
      if (!sel || typeof ChronicleRuntime === 'undefined') return;
      const sid = sel.getAttribute('data-slot-route');
      const slot = ChronicleRuntime.slots.find((s: ChronicleSlot) => s.slotId === sid);
      if (slot) {
        slot.assignedRouteId = sel.value;
        ChronicleRuntime.flushToIdb(true);
        showToast(`已将【${slot.heroName}】后台驻守路线切换至：${this.FARM_ROUTES[sel.value].name.split(' · ')[0]}`, 'info');
        this.renderOfflineModalContent();
      }
    });

    modalBody.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('#btnClaimRealOffline')) {
        void claimRealOfflineRewardsUnifiedV4({
          chronicle: ChronicleRuntime,
          stage8: this,
          source: 'button',
        }).finally(() => {
          this.renderOfflineModalContent();
        });
        this.renderOfflineModalContent();
      } else if ((e.target as HTMLElement).closest('#btnRunParallel2h')) {
        this.executeParallelMonteCarlo(2 * 3600, false, false);
      } else if ((e.target as HTMLElement).closest('#btnRunParallel8h')) {
        this.executeParallelMonteCarlo(8 * 3600, false, false);
      } else if ((e.target as HTMLElement).closest('#btnRunHcBailoutTest')) {
        this.executeParallelMonteCarlo(12 * 3600, false, true);
      }
    });

    // 监听浏览器/移动端 WebView 前后台切换与锁屏：仅当前持锁 ACTIVE 会话按既有规则记录心跳、保存与单次核销离线收益
    document.addEventListener('visibilitychange', () => {
      if (!isTabLeaseActiveForClocks()) return;
      if (document.hidden) {
        this.stopAntiThrottleClock?.();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          if (ChronicleRuntime.v3Session) {
            ChronicleRuntime.v3Session.recordHeartbeat(Date.now());
          } else {
            void ChronicleRuntime.beginOfflineInterval(Date.now());
          }
        }
      } else {
        if (!isTabLeaseActiveForClocks()) return;
        if (typeof SoundFx !== 'undefined' && SoundFx.enabled && !SoundFx.suspendedByTabLease && SoundFx.ctx && SoundFx.ctx.state === 'suspended') {
          SoundFx.ctx.resume().catch(() => {});
        }
        this.lastPulseMs = performance.now();
        this.restartAntiThrottleClock?.();
        if (!Game.paused && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          if (ChronicleRuntime.v3Session) {
            this.catchUpCount += 1;
            void ChronicleRuntime.settleV3OfflineOnResume(Date.now());
          } else {
            this.catchUpCount += 1;
            void ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now()).finally(() => this.renderOfflineModalContent());
          }
        }
      }
    });
    window.addEventListener('pagehide', (ev: PageTransitionEvent) => {
      if (ev?.persisted || !isTabLeaseActiveForClocks()) return;
      if ((globalThis as any).PerpetualDuskV41?.tabLeaseCoordinator) return;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.flushToIdb(true);
      }
    });
  }
  });
}

export const Stage9Runtime: any = {
  drawerOpen: false,

  toggleDrawer(forceState: boolean | null = null) {
    this.drawerOpen = forceState !== null ? Boolean(forceState) : !this.drawerOpen;
    const drawer = document.getElementById('tacticalQuickDrawer');
    const btn = document.getElementById('btnToggleTacticalDrawer');
    if (drawer) drawer.classList.toggle('hidden', !this.drawerOpen);
    if (btn) btn.textContent = this.drawerOpen ? '战术抽屉 ▼' : '战术抽屉 ▲';
    if (this.drawerOpen) this.renderDrawerBranches();
  },

  renderDrawerBranches() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl: ChronicleSlot = ChronicleRuntime.getActiveSlot();
    const curr: DagNode = ChronicleRuntime.getCurrentDagNode();
    const badge = document.getElementById('drawerNodeBadge');
    if (badge && curr) badge.textContent = `D${curr.depth}/15 · ${curr.name}`;
    const box = document.getElementById('drawerNextBranchesBox');
    if (!box || !curr) return;
    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    if (nextNodes.length === 0) {
      patchInteractiveHtmlV43(box, `<button type="button" data-drawer-extract="1" class="px-2.5 py-1.5 rounded bg-emerald-900 hover:bg-emerald-800 border border-emerald-400 text-emerald-100 font-bold">已通关D15 · 一键完美入库重置</button>`);
      return;
    }
    const canStepDrawer = (curr.depth || 0) === 0 || Boolean(curr.cleared);
    patchInteractiveHtmlV43(box, nextNodes.map(n => `
      <button type="button" data-drawer-next="${escCeremonyHtml(n.nodeId)}" aria-disabled="${canStepDrawer ? 'false' : 'true'}" class="px-2.5 py-1.5 rounded bg-amber-950/85 hover:bg-amber-900 border border-amber-600/60 text-amber-100 font-semibold ${canStepDrawer ? '' : 'opacity-65 cursor-not-allowed'}">
        ${canStepDrawer ? '推进' : '⏳ 清剿后推进'} D${escCeremonyHtml(n.depth)} · ${escCeremonyHtml(n.name)}
      </button>
    `).join(''));
  },

  syncDockActiveTab(tabId: string) {
    document.querySelectorAll('.dock-tab-btn').forEach(b => {
      const wasHidden = b.classList.contains('hidden');
      const t = b.getAttribute('data-dock-tab');
      const act = t === tabId;
      b.className = (act
        ? 'dock-tab-btn min-h-[38px] px-2.5 py-1 rounded bg-amber-900/60 text-amber-200 border border-amber-600/60 font-semibold'
        : 'dock-tab-btn min-h-[38px] px-2.5 py-1 rounded bg-stone-900 border border-stone-800 ' + (t === 'codex' ? 'text-[#d6be8a]' : t === 'grail' ? 'text-amber-200' : 'text-stone-300')) + (wasHidden && !act ? ' hidden' : '');
    });
  },

  updateDockVitals(battleBuyCost?: number) {
    const c = Game.combat;
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const mDef = (sl && typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[sl.primaryMastery]) ? MASTERY_DEFS[sl.primaryMastery] : null;
    const mSpec = getActiveMercSpec();
    const rawHeroName = sl && sl.heroName ? sl.heroName : (mDef ? mDef.short : '先驱');
    const shortHero = rawHeroName.length > 6 ? rawHeroName.slice(0, 6) : rawHeroName;
    syncHudText('dockHeroLabel', mDef && !rawHeroName.includes(mDef.short) && rawHeroName.length <= 4 ? `${shortHero}·${mDef.short}` : shortHero);
    syncHudText('dockMercLabel', mSpec.shortTab);
    const hWrap = document.getElementById('dockHeroWrap');
    const mWrap = document.getElementById('dockMercWrap');
    if (hWrap && sl) {
      const title = `${sl.heroName} [${mDef ? mDef.name : sl.primaryMastery}] Lv.${sl.level || 1}`;
      if (hWrap.title !== title) hWrap.title = title;
    }
    const mercTitle = `${mSpec.name} (${mSpec.roleTag})`;
    if (mWrap && mWrap.title !== mercTitle) mWrap.title = mercTitle;
    if (c.merc.hp <= 0) {
      const cost = getMercBuybackCost(sl?.level || 1);
      const title = `快捷键 4：花费 ${cost.toLocaleString()} 金币立即买活【${mSpec.name}】`;
      syncMercButton('btnDockFeedMerc', '🪙买活', 'px-2 py-1 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 font-bold', title);
      syncMercButton('btnFeedMerc', '🪙 买活[4]', 'px-2 py-1 rounded bg-amber-800/90 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold transition',
        battleBuyCost === undefined ? title : `快捷键 4：花费 ${battleBuyCost.toLocaleString()} 金币立即满血买活随从并恢复光环`);
    } else {
      const title = `快捷键 4：给【${mSpec.name}】喂药`;
      syncMercButton('btnDockFeedMerc', `${mSpec.shortTab}[4]`, 'ruin-btn px-2 py-1', title);
      syncMercButton('btnFeedMerc', `喂${mSpec.shortTab}`, 'px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/50 text-amber-200 text-[11px] transition', title);
    }
    const heroDisp = sl?.heroName || mDef?.name || '先驱';
    syncHudText('friendlyPanelHeaderTitle', `${heroDisp} 与 ${mSpec.name.split('·')[0] || mSpec.shortTab}`);
    syncHudText('dockHeroHpPct', `${Math.max(0, Math.round((c.hero.hp / Math.max(1, c.hero.maxHp)) * 100))}%`);
    syncHudText('dockMercHpPct', c.merc.hp > 0 ? `${Math.max(0, Math.round((c.merc.hp / Math.max(1, c.merc.maxHp)) * 100))}%` : '重整中');
    if (this.drawerOpen) this.renderDrawerBranches();
  },

  ensureAudioUnmutedForAudition() {
    if (!SoundFx.enabled) {
      SoundFx.enabled = true;
      const btn = document.getElementById('btnToggleAudio');
      if (btn) btn.textContent = '音效: 开';
    }
  },

  bindStage9Events() {
    document.getElementById('btnToggleTacticalDrawer').addEventListener('click', () => {
      closeTopHeaderDrawers();
      this.toggleDrawer();
    });
    document.getElementById('btnOpenTacticalDrawerTop').addEventListener('click', () => {
      closeTopHeaderDrawers();
      this.toggleDrawer(true);
    });
    document.getElementById('btnCloseTacticalDrawer').addEventListener('click', () => this.toggleDrawer(false));

    // 底部单手战术底栏快捷动作
    document.getElementById('bottomTacticalDock').addEventListener('click', e => {
      const tb = (e.target as HTMLElement).closest('.dock-tab-btn');
      if (tb) {
        switchMainTab(tb.getAttribute('data-dock-tab'));
        return;
      }
      if ((e.target as HTMLElement).closest('#btnDockRejuv')) {
        drinkBeltPotion('hero', 'rejuv');
        renderBattleDynamic();
      } else if ((e.target as HTMLElement).closest('#btnDockFeedMerc')) {
        if (Game.combat?.merc && Game.combat.merc.hp <= 0) {
          reviveMercenaryWithGold();
        } else {
          drinkBeltPotion('merc', 'rejuv');
          renderBattleDynamic();
        }
      } else if ((e.target as HTMLElement).closest('#btnDockExtract')) {
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.extractAtWaypointOrCamp();
      } else if ((e.target as HTMLElement).closest('#btnDockTp')) {
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.triggerEmergencyTownPortal(false);
      }
    });

    // 上滑抽屉内部交互（远征分支推进 + 声学试听 + 音量/Drone）
    const tacDrawerEl = document.getElementById('tacticalQuickDrawer');
    const drawerBranchesBox = document.getElementById('drawerNextBranchesBox');
    bindInteractivePressGuardV43(drawerBranchesBox);
    tacDrawerEl.addEventListener('click', e => {
      const target = resolveInteractiveTargetV43(drawerBranchesBox, e) || (e.target as HTMLElement);
      if (!target || typeof target.closest !== 'function') return;
      const nextBtn = target.closest('[data-drawer-next]');
      if (nextBtn && typeof ChronicleRuntime !== 'undefined') {
        beginInteractiveActionCommitV43(drawerBranchesBox);
        ChronicleRuntime.advanceToDagNode(nextBtn.getAttribute('data-drawer-next'));
        this.renderDrawerBranches();
        return;
      }
      if (target.closest('[data-drawer-extract]') && typeof ChronicleRuntime !== 'undefined') {
        beginInteractiveActionCommitV43(drawerBranchesBox);
        ChronicleRuntime.extractAtWaypointOrCamp();
        this.renderDrawerBranches();
        return;
      }
      if ((e.target as HTMLElement).closest('#btnDrawerRefill')) {
        if (beltInBattle() || !tryFreeRefillBeltAtCampUi()) {
          showToast('交战或野外探索中无法免费补药，请返回营地（D0）整备补给', 'warn');
          return;
        }
        SoundFx.potionGulp();
        showToast('腰带药水已补满', 'info');
        renderBattleDynamic();
        return;
      }
      if ((e.target as HTMLElement).closest('#btnDrawerQuickFlush') && typeof ChronicleRuntime !== 'undefined') {
        ChronicleRuntime.flushToIdb(false);
        return;
      }
      const aud = (e.target as HTMLElement).closest('.audition-sfx-btn');
      if (aud) {
        this.ensureAudioUnmutedForAudition();
        const kind = aud.getAttribute('data-audition');
        if (kind === 'high_rune') { SoundFx.highRuneDrop(); showToast('正在试听：30# 贝(Ber) 高号符文天籁石磬三泛音', 'gold'); }
        else if (kind === 'unique_gong') { SoundFx.uniqueDrop(); showToast('正在试听：暗金/地狱火炬大教堂 D3 青铜钟鸣', 'gold'); }
        else if (kind === 'break_shatter') { SoundFx.breakShatter(); showToast('正在试听：八方旅人式破除免疫玻璃碎裂冲击', 'gold'); }
        else if (kind === 'cube_chime') { SoundFx.cubeTransmute(); showToast('正在试听：赫拉迪姆方块 D 小调哥特合成琶音', 'gold'); }
      }
    });

    document.getElementById('rngMasterVolume').addEventListener('input', e => {
      const pct = Number((e.target as HTMLInputElement).value) || 0;
      document.getElementById('lblMasterVolume').textContent = `${pct}%`;
      SoundFx.setMasterVolume(pct / 100);
    });

    document.getElementById('chkAmbientDrone').addEventListener('change', e => {
      if ((e.target as HTMLInputElement).checked) this.ensureAudioUnmutedForAudition();
      SoundFx.setAmbientDrone((e.target as HTMLInputElement).checked);
      showToast((e.target as HTMLInputElement).checked ? '已开启裂隙低频深渊环境呼吸音 (-28dB)' : '已关闭深渊环境呼吸音', 'info');
    });

    // 桌面端全局无冲突热键路由（v51：统一顶层弹窗 Z 栈 Esc 逐层收起、遮罩防穿透与 0 角色防呆）
    window.addEventListener('keydown', e => {
      if (isTabLeaseOverlayBlocking() || !isTabLeaseActiveForClocks()) return;
      if (e.ctrlKey || e.metaKey) return;
      const isOpenEl = (id: string) => {
        const el = document.getElementById(id);
        return Boolean(el && !el.classList.contains('hidden'));
      };

      // 1. 最高优先级 Esc：按 Z 轴由顶向下逐层关闭当前开启的模态框或抽屉（绝不触发分解或提交）
      if (e.key === 'Escape') {
        if (isOpenEl('clearStashConfirmModal')) {
          e.preventDefault();
          if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.closeClearStashModalSafe === 'function') {
            RuinsUxRuntime.closeClearStashModalSafe(true);
          } else {
            document.getElementById('clearStashConfirmModal')!.classList.add('hidden');
            InventoryWorkspace.restoreOverlayFocus();
          }
          return;
        }
        if (WorkshopWorkspace.handleEscapeKey()) {
          e.preventDefault();
          return;
        }
        if (InventoryWorkspace.handleEscapeKey()) {
          e.preventDefault();
          return;
        }
        if (isOpenEl('renameHeroModal')) {
          e.preventDefault();
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.closeRenameSlotModal();
          return;
        }
        if (typeof HoradricDevInspector !== 'undefined' && HoradricDevInspector.isOpen()) {
          e.preventDefault();
          HoradricDevInspector.closeModal();
          return;
        }
        if (isOpenEl('newSlotModal')) {
          e.preventDefault();
          document.getElementById('newSlotModal').classList.add('hidden');
          return;
        }
        if (isOpenEl('archiveManagerModal')) {
          e.preventDefault();
          document.getElementById('archiveManagerModal').classList.add('hidden');
          return;
        }
        if (isOpenEl('offlineModal')) {
          e.preventDefault();
          document.getElementById('offlineModal').classList.add('hidden');
          return;
        }
        if (isOpenEl('campfireHallModal')) {
          e.preventDefault();
          if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.closeCampfireHall();
          return;
        }
        if (this.drawerOpen || isOpenEl('tacticalQuickDrawer')) {
          e.preventDefault();
          this.toggleDrawer(false);
          return;
        }
        if (isOpenEl('rosterCollapseDrawer') || isOpenEl('sanctuaryEngineDrawer')) {
          e.preventDefault();
          closeTopHeaderDrawers();
          return;
        }
        if (isOpenEl('v44ActionModalRoot')) {
          e.preventDefault();
          if (!closeGrailHuntConfirmModalV44() && !closeHarvestTriageModalV44()) {
            const modalRoot = document.getElementById('v44ActionModalRoot');
            if (modalRoot) {
              modalRoot.classList.add('hidden');
              modalRoot.replaceChildren();
              modalRoot.removeAttribute('data-v44-modal-kind');
            }
          }
          return;
        }
        if (isOpenEl('compactMercQuickDrawer')) {
          e.preventDefault();
          document.getElementById('compactMercQuickDrawer').classList.add('hidden');
          return;
        }
        if (Game.activeTab === 'codex') {
          const codexNav = document.getElementById('codexSubTabNav');
          if (codexNav && typeof window !== 'undefined' && window.innerWidth < 1024 && !codexNav.classList.contains('hidden')) {
            e.preventDefault();
            codexNav.classList.add('hidden');
            codexNav.classList.remove('flex');
            document.getElementById('btnToggleCodexNavDrawer')?.setAttribute('aria-expanded', 'false');
            (document.getElementById('btnToggleCodexNavDrawer') as HTMLElement | null)?.focus?.();
            return;
          }
          e.preventDefault();
          if (hasPendingCodexContextReturnV44()) {
            if (!restoreCodexOriginContextV44()) switchMainTab('battle');
          } else {
            switchMainTab('battle');
          }
          return;
        }
        return;
      }

      if (e.isComposing) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      const targetTag = ((e.target as HTMLElement | null)?.tagName || '').toUpperCase();
      if (
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
        targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT' ||
        Boolean((document.activeElement as HTMLElement | null)?.isContentEditable)
      ) {
        return;
      }
      if (WorkshopWorkspace.hasBlockingModalOpen()) {
        if (e.key === 'Tab') {
          const topModalId = isOpenEl('workshopConfirmModal') ? 'workshopConfirmModal' : 'workshopPickerModal';
          const modalEl = document.getElementById(topModalId);
          if (modalEl && typeof modalEl.querySelectorAll === 'function') {
            const focusables = Array.from(
              modalEl.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
            );
            if (focusables.length > 0) {
              const first = focusables[0];
              const last = focusables[focusables.length - 1];
              const cur = document.activeElement as HTMLElement | null;
              if (e.shiftKey && (cur === first || !modalEl.contains(cur))) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && (cur === last || !modalEl.contains(cur))) {
                e.preventDefault();
                first.focus();
              }
            }
          }
        }
        return;
      }
      if (InventoryWorkspace.hasBlockingModalOpen()) return;

      // 开发者看门狗 [~] 全局随时可唤醒/收起
      if (e.key === '`' || e.key === '~' || e.code === 'Backquote') {
        e.preventDefault();
        closeTopHeaderDrawers();
        if (typeof HoradricDevInspector !== 'undefined') HoradricDevInspector.toggleModal();
        return;
      }

      // 若二级功能模态框处于打开态，拦截后台战斗与切页热键防穿透误触
      const openDialogEl = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]:not(.hidden):not(#campfireHallModal)');
      if (
        isOpenEl('clearStashConfirmModal') || isOpenEl('renameHeroModal') || isOpenEl('devInspectorModal') ||
        isOpenEl('newSlotModal') || isOpenEl('archiveManagerModal') || isOpenEl('offlineModal') ||
        isOpenEl('v4TownRespecConfirmModal') || isOpenEl('v44ActionModalRoot') || isOpenEl('v44SecSwitchDiffModal') ||
        isOpenEl('wipeAllChronicleModal') || isOpenEl('campfireArchiveManageModal') || isOpenEl('mobileTouchTooltipModal') ||
        isOpenEl('invBatchPreviewModal') || isOpenEl('invContextActionModal') || isOpenEl('invRulesSheetModal') || isOpenEl('invHuntSheetModal') ||
        Boolean(openDialogEl && openDialogEl.id !== 'campfireHallModal')
      ) {
        return;
      }

      const hasHeroNow = typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized || ChronicleRuntime.hasActiveCharacter();
      const campOpen = isOpenEl('campfireHallModal');

      // 篝火选人大厅打开时的热键直觉化穿透：W 直看攻略圣典；已有角色时按 C 或 Alt+1~5 自动收起篝火并切至对应面板
      if (campOpen) {
        if (e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.closeCampfireHall(true);
          switchMainTab('codex');
          return;
        }
        if (hasHeroNow) {
          if (e.altKey) {
            const tabs: Record<string, string> = { '1': 'battle', '2': 'inventory', '3': 'workshop', '4': 'character', '5': 'grail' };
            if (tabs[e.key]) {
              e.preventDefault();
              if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.closeCampfireHall();
              switchMainTab(tabs[e.key]);
              if (e.key === '4') document.querySelector<HTMLElement>('[data-char-subtab="tactics"]')?.click();
            }
            return;
          }
          if (e.key === 'c' || e.key === 'C') {
            e.preventDefault();
            if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.closeCampfireHall();
            switchMainTab('character');
            return;
          }
        }
        return;
      }

      // 0 角色首屏阅读圣典期间：仅响应 W / H / G / M（切回篝火建号或调画质音效），拦截空角色战斗按键
      if (!hasHeroNow) {
        if (e.key === 'h' || e.key === 'H' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          switchMainTab('battle');
        } else if (e.key === 'g' || e.key === 'G') {
          StageBridge.cycleTier();
        } else if (e.key === 'm' || e.key === 'M') {
          document.getElementById('btnToggleAudio').click();
        }
        return;
      }

      if (e.altKey) {
        const tabs: Record<string, string> = { '1': 'battle', '2': 'inventory', '3': 'workshop', '3_num': 'workshop', '4': 'character', '5': 'grail' };
        if (tabs[e.key]) {
          e.preventDefault();
          switchMainTab(tabs[e.key]);
          if (e.key === '4') document.querySelector<HTMLElement>('[data-char-subtab="tactics"]')?.click();
        }
        return;
      }

      if (e.key === ' ') {
        const actEl = document.activeElement as HTMLElement | null;
        const tgtEl = e.target as HTMLElement | null;
        const onInteractive =
          actEl?.tagName === 'BUTTON' || actEl?.tagName === 'A' ||
          tgtEl?.tagName === 'BUTTON' || tgtEl?.tagName === 'A' ||
          Boolean(actEl?.closest?.('button, a, [role="button"]')) ||
          Boolean(tgtEl?.closest?.('button, a, [role="button"]'));
        if (!onInteractive) {
          e.preventDefault();
          document.getElementById('btnTogglePause')?.click();
        }
      } else if (e.key === 's' || e.key === 'S') {
        document.getElementById('btnCycleSpeed').click();
      } else if (e.key === 'g' || e.key === 'G') {
        StageBridge.cycleTier();
      } else if (e.key === 'm' || e.key === 'M') {
        document.getElementById('btnToggleAudio').click();
      } else if (e.key === 'x' || e.key === 'X') {
        swapHeroWeaponSet();
      } else if (e.key === 'd' || e.key === 'D') {
        closeTopHeaderDrawers();
        this.toggleDrawer();
      } else if (e.key === '1') {
        drinkBeltPotion('hero', 'rejuv'); renderBattleDynamic();
      } else if (e.key === '2') {
        drinkBeltPotion('hero', 'heal'); renderBattleDynamic();
      } else if (e.key === '3') {
        drinkBeltPotion('hero', 'mana'); renderBattleDynamic();
      } else if (e.key === '4') {
        if (Game.combat?.merc && Game.combat.merc.hp <= 0) reviveMercenaryWithGold();
        else { drinkBeltPotion('merc', 'rejuv'); renderBattleDynamic(); }
      } else if ((e.key === '5' || e.key === 'F1') && Game.activeTab === 'battle') {
        e.preventDefault(); queueManualHeroSkill('curse_lr'); renderBattleDynamic();
      } else if ((e.key === '6' || e.key === 'F2') && Game.activeTab === 'battle') {
        e.preventDefault(); queueManualHeroSkill('static_field'); renderBattleDynamic();
      } else if ((e.key === '7' || e.key === 'F3') && Game.activeTab === 'battle') {
        e.preventDefault(); queueManualHeroSkill('chain_light'); renderBattleDynamic();
      } else if ((e.key === '8' || e.key === 'F4') && Game.activeTab === 'battle') {
        e.preventDefault(); queueManualHeroSkill('light_bolt'); renderBattleDynamic();
      } else if ((e.key === '9' || e.key === 'F5') && Game.activeTab === 'battle') {
        e.preventDefault(); if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.triggerFifthSlotOskillManual(); renderBattleDynamic();
      } else if ((e.key === 'f' || e.key === 'F' || e.key === 'q' || e.key === 'Q') && Game.activeTab === 'battle') {
        e.preventDefault(); triggerTacticalManeuver(); renderBattleDynamic();
      } else if (e.key === 'c' || e.key === 'C') {
        switchMainTab('character');
      } else if (e.key === 'w' || e.key === 'W') {
        switchMainTab(Game.activeTab === 'codex' ? 'battle' : 'codex');
      } else if (e.key === 'h' || e.key === 'H') {
        closeTopHeaderDrawers();
        if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.openCampfireHall();
      } else if ((e.key === 'e' || e.key === 'E') && Game.activeTab === 'battle') {
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.extractAtWaypointOrCamp();
      } else if ((e.key === 't' || e.key === 'T') && Game.activeTab === 'battle') {
        if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.triggerEmergencyTownPortal(false);
      }
    });
  }
};
