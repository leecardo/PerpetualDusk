import { HoradricHoverTooltip } from './hoverTooltipController';
/**
 * UI Shell Extensions for Progressive Milestones, T0 Grail/Forge Ceremonies,
 * Stage 6/7/8/9 Workshop & Offline Modals, and Chronicle Roster UI (`ceremonyAndStageUiController.ts`).
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  HORADRIC_JEWELS, MERC_ARCHETYPES, MASTERY_DEFS, DIFFICULTY_TIERS,
  WAYPOINT_HUNT_ZONES, formatStatLine, getDualClassTitle, getKeystoneInfo
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import {
  ensureSlotWaypointFields, ensureSlotDifficultyFields, getActiveDifficultySpec,
  ensureSlotQuestRewards, getHeroAggregatedStats, getMercAggregatedStats,
  getActiveMercSpec, getActiveMasteryKey, getActiveMasteryKit, getMobilityProfile,
  checkCanEquipToTarget, returnReplacedGearToSafeContainer, syncLiveVitalsToAggregatedCaps,
  countAutoEquipUpgradesInBag, getAllOwnedItems, findItemAnywhere, isT0DropItem,
  Stage6Runtime, GheedGambleRuntime, MonsterEcologyRuntime, Stage7Runtime,
  ChronicleRuntime, Stage8Runtime, drinkBeltPotion, extractBagToStash, getMercBuybackCost, reviveMercenaryWithGold,
  getActiveDamageProfile, getBaseUpgradeRecipeSpec, rechargeTeleportItemsAtCamp,
  spawnWaveForCurrentNode, swapHeroWeaponSet, switchMercenaryContract,
  uid, upgradeItemBaseToElite, queueManualHeroSkill, triggerTacticalManeuver, getGrailBonuses
} from '../../core-sim';
import { HoradricDevInspector } from './devInspectorController';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import {
  showToastUi as showToast, pushLogUi as pushLog, renderAllUi as renderAll,
  renderBattleDynamic, renderCombatLogs, renderInventoryView, renderWorkshopView,
  qualityCssClass
} from './hudAndViewsController';
import { switchMainTabUi as switchMainTab, closeTopHeaderDrawersUi as closeTopHeaderDrawers } from './eventRouter';
import { RuinsUxRuntime } from './ruinsUxController';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { InventoryWorkspace } from './inventoryWorkspaceController';

export function syncLootFilterControlsUI() {
  const wChk = document.querySelector<HTMLInputElement>('#chkFilterWhite');
  const mChk = document.querySelector<HTMLInputElement>('#chkFilterMagic');
  const rChk = document.querySelector<HTMLInputElement>('#chkFilterRare');
  if (wChk) wChk.checked = Boolean(Game.filter.ignoreWhite);
  if (mChk) mChk.checked = Boolean(Game.filter.salvageMagic);
  if (rChk) rChk.checked = Boolean(Game.filter.salvageLowRare);
  const qBtn = document.getElementById('btnQuickToggleLootFilter');
  if (qBtn) {
    const active = Boolean(Game.filter.ignoreWhite && Game.filter.salvageMagic);
    qBtn.textContent = active ? '🧹秒拆:开' : '🧹秒拆:关';
    qBtn.className = active
      ? 'px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/70 text-[11px] text-emerald-200 mono-num font-semibold transition'
      : 'px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-[11px] text-stone-400 mono-num transition';
  }
  InventoryWorkspace.syncRulesSummaryBadge();
}


export function refreshAutoEquipButtonsUI() {
  const cnt = countAutoEquipUpgradesInBag();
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

export function copyTextSafe(str) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).catch(() => {});
      return;
    }
  } catch (e) {}
  const ta = document.createElement('textarea');
  ta.value = str;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}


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
    } catch (_e) {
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
    } catch (_e) {}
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
    } catch (_e) {}
    this.syncModeBtnText();
    this.sync();
    showToast(this.expertShowAll ? '已切换至【专家全显模式】：所有高阶祭坛子页与周目控件全部常驻显示' : '已切换至【里程碑渐进极简模式】：按角色成长进度清爽解锁控件', 'info');
  },

  syncModeBtnText() {
    const btn = document.getElementById('btnToggleUiCleanMode');
    if (btn) btn.textContent = this.expertShowAll ? '界面: 专家全显' : '界面: 渐进极简';
  },

  sync() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl) return;
    const hasHero = ChronicleRuntime.hasActiveCharacter();
    const wpInfo = ensureSlotWaypointFields(sl);
    const isEndgame = !((sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer') || (sl.level || 1) >= 70 || (sl.clearedDifficulties && sl.clearedDifficulties.length > 0);
    const hasRunes = Object.values<number>((Game.drawer && Game.drawer.runes) || {}).some(v => v > 0);
    const mats = (Game.drawer && Game.drawer.materials) || {};
    const hasCraftMat = (mats.arcane_dust || 0) > 0 || (mats.blacksmith_shard || 0) > 0 || (mats.worldstone_shard || 0) > 0 || (mats.eternal_ember || 0) > 0;
    const allItems = typeof getAllOwnedItems === 'function' ? getAllOwnedItems() : [];
    const hasJewels = Object.values<number>((Game.drawer && Game.drawer.jewels) || {}).some(v => v > 0) || (Array.isArray(Game.drawer?.customJewels) && Game.drawer.customJewels.length > 0);
    const hasCraftGear = hasJewels || (mats.gold || 0) >= 5000 || allItems.some(x => x.item && ['rare', 'unique', 'set', 'crafted'].includes(x.item.quality));

    const unlockAltar = this.expertShowAll || !hasHero || isEndgame || (sl.level || 1) >= 6 || hasRunes || hasCraftMat || hasCraftGear || (Game.grail && (Game.grail.uniques.size > 0 || Game.grail.runes.size > 0));
    if (unlockAltar && hasHero && !isEndgame && (sl.level || 1) < 6 && (hasRunes || hasCraftMat || hasCraftGear) && !this._notifiedAltarSlotIds.has(sl.slotId)) {
      this._notifiedAltarSlotIds.add(sl.slotId);
      showToast('⚒ 已解锁顶栏【祭坛】：可随时进行符文之语镶嵌、打孔与圣杯收集！', 'gold');
    }

    const showAltarNav = unlockAltar || Game.activeTab === 'workshop';
    const wsTopBtn = document.getElementById('navTabWorkshopBtn');
    const wsDockBtn = document.querySelector('[data-dock-tab="workshop"]');
    if (wsTopBtn) wsTopBtn.classList.toggle('hidden', !showAltarNav);
    if (wsDockBtn) wsDockBtn.classList.toggle('hidden', !showAltarNav);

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

    // 祭坛高阶子页渐进折叠：前期仅展示符文镶嵌、打孔升阶、FP洗练、基德赌博、圣杯图鉴
    const showMidAltar = this.expertShowAll || isEndgame || (sl.level || 1) >= 24 || (Game.atlasPoints || 0) > 0 || Object.values<number>(Game.atlasRanks || {}).some(v => v > 0);
    const hasLpItem = allItems.some(x => x.item && (x.item.legendaryPotential || 0) > 0);
    const hasKeys = typeof Stage7Runtime !== 'undefined' && ((Stage7Runtime.keys?.terror || 0) + (Stage7Runtime.keys?.hate || 0) + (Stage7Runtime.keys?.destruction || 0) > 0);
    const showLateAltar = this.expertShowAll || isEndgame || sl.difficulty !== 'normal' || (sl.level || 1) >= 40 || (mats.worldstone_shard || 0) > 0 || hasLpItem || hasKeys;

    document.querySelectorAll('#workshopSubNav [data-ws-tier="mid"]').forEach(el => {
      el.classList.toggle('hidden', !showMidAltar && Game.workshopTab !== el.getAttribute('data-ws'));
    });
    document.querySelectorAll('#workshopSubNav [data-ws-tier="late"]').forEach(el => {
      el.classList.toggle('hidden', !showLateAltar && Game.workshopTab !== el.getAttribute('data-ws'));
    });
  }
};

export const HoradricCeremonyUI: any = {
  t0Timer: null,
  forgeTimer: null,

  isT0DropItem(item, base) {
    if (!item) return false;
    if ((item.legendaryPotential || 0) >= 2) return true;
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
      bannerEl.innerHTML = `
        <div ${itemUid ? `data-t0-inspect="${itemUid}"` : ''} class="px-4 py-2.5 rounded-lg border-2 ${borderPalette} ${itemUid ? 'cursor-pointer hover:brightness-110' : ''} backdrop-blur-md text-center space-y-0.5">
          <div class="text-[10px] tracking-[0.2em] uppercase font-bold opacity-90">${crest}</div>
          <div class="gothic-title text-sm font-bold">${title}</div>
          <div class="text-[11px] opacity-80">${subTag}${itemUid ? ' · 点击直达检视' : ''}</div>
        </div>
      `;
      const inspectCard = bannerEl.querySelector<HTMLElement>('[data-t0-inspect]');
      if (inspectCard) {
        inspectCard.onclick = () => {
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

  triggerForgeCeremony({ kind = 'runeword', title = '', subtitle = '', runes = [], itemUid = null }) {
    const box = document.getElementById('horadricForgeCeremonyBanner');
    if (!box) return;
    const themeCls = kind === 'fused'
      ? 'border-purple-400 bg-[#170d21]/95 text-purple-100 shadow-[0_0_32px_rgba(168,85,247,0.45)]'
      : (kind === 'corrupt'
        ? 'border-red-500 bg-[#1f0b0b]/95 text-red-100 shadow-[0_0_32px_rgba(239,68,68,0.45)]'
        : 'border-[#e5c158] bg-[#16120b]/95 text-[#fef08a] shadow-[0_0_32px_rgba(212,175,55,0.48)]');
    const headerLbl = kind === 'fused' ? '✦ 永恒祭坛 · 传奇潜能吞噬铭刻 ✦'
      : (kind === 'corrupt' ? '✦ 世界之石 · 瓦尔神恩觉醒铭刻 ✦' : '✦ 赫拉迪姆 · 符文星轨共鸣铭刻 ✦');
    const runeTrackHtml = runes.length > 0
      ? `<div class="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          ${runes.map((rn, idx) => `<span style="animation-delay:${idx * 95}ms" class="forge-rune-chip-lit px-2 py-0.5 rounded border border-amber-400/80 bg-amber-950/90 text-[11px] mono-num q-rune font-bold">${idx + 1}. ${rn}</span>`).join('<span class="text-amber-400/80 text-xs">━</span>')}
         </div>`
      : '';
    box.className = 'fixed top-24 left-1/2 -translate-x-1/2 z-[57] max-w-lg w-[94vw] sm:w-auto cursor-pointer';
    box.innerHTML = `
      <div class="px-5 py-3 rounded-xl border-2 ${themeCls} backdrop-blur-md text-center space-y-1">
        <div class="text-[10px] tracking-[0.18em] font-bold opacity-90">${headerLbl}</div>
        <div class="gothic-title text-sm sm:text-base font-bold">${title}</div>
        ${runeTrackHtml}
        <div class="text-[11px] opacity-90 pt-0.5">${subtitle} <span class="opacity-60">(点击关闭)</span></div>
      </div>
    `;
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
  openRenameSlotModal(slotId) {
    const target = this.slots.find(s => s.slotId === (slotId || this.activeSlotId));
    if (!target) {
      showToast('当前尚无已创建的先驱角色可供改名', 'warn');
      return false;
    }
    this.renamingSlotId = target.slotId;
    const modal = document.getElementById('renameHeroModal');
    const meta = document.getElementById('renameHeroTargetMeta');
    const inp = document.querySelector<HTMLInputElement>('#inpRenameHeroValue');
    if (meta) {
      const dualTitle = getDualClassTitle(target.primaryMastery, target.secondaryMastery);
      meta.textContent = `当前档案：Lv.${target.level || 1} ${target.heroName} · 【${dualTitle}】(${target.realm === 'hardcore' ? '专家HC' : '软核SC'})`;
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
    const clearModal = document.getElementById('clearStashConfirmModal');
    if (clearModal) clearModal.classList.add('hidden');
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
      sumBox.innerHTML = `
        <div>• <strong>先驱角色与英灵殿</strong>：<span class="text-red-300 font-bold">${slotCnt}</span> 位角色槽 · 跨角色装备账本 <span class="text-amber-300 font-bold">${itemCnt}</span> 件 · 护身符/火炬/毁灭 <span class="text-amber-300 font-bold">${charmSum}</span> 枚</div>
        <div>• <strong>符文与宝珠匣</strong>：1#~33# 符文共 <span class="q-rune font-bold">${runeSum}</span> 枚 · 暗金/基石宝珠 <span class="text-fuchsia-300 font-bold">${staticJewelSum}</span> 颗 · 随机亮金宝珠 <span class="q-rare font-bold">${rareJewelSum}</span> 颗</div>
        <div>• <strong>粉尘与终局通货</strong>：奥术粉尘 <span class="text-sky-300 font-bold">${dustSum.toLocaleString()}</span> · 铁匠碎块 <span class="text-stone-200 font-bold">${shardSum.toLocaleString()}</span> · 世界之石碎片 <span class="text-rose-300 font-bold">${wsSum}</span> · 永恒余烬 <span class="text-orange-300 font-bold">${emberSum}</span> · 金币 <span class="text-yellow-300 font-bold">${goldSum.toLocaleString()}</span></div>
        <div>• <strong>全局收集与首领祭品</strong>：圣杯点亮记录 <span class="text-emerald-300 font-bold">${grailSum}</span> 项 · 红门钥匙/魔神器官/四色洗点精华/星盘点数全部归零</div>
      `;
    }
    const chk = document.querySelector<HTMLInputElement>('#chkConfirmWipeAllChronicle');
    const btn = document.querySelector<HTMLButtonElement>('#btnConfirmWipeAllChronicle');
    if (chk) chk.checked = false;
    if (btn) btn.disabled = true;
    const modal = document.getElementById('wipeAllChronicleModal');
    if (modal) modal.classList.remove('hidden');
  },

  renderExpeditionAndSlotsUI() {
    const sl = this.getActiveSlot();
    if (!sl) return;
    const curr = this.getCurrentDagNode();
    const dm = this.getDeliriumMetrics();
    const ks = getKeystoneInfo(sl.primaryMastery, sl.secondaryMastery);

    // 顶部角色副标题与存档槽切换药丸（支持 0 角色待建号状态）
    const priDef = MASTERY_DEFS[sl.primaryMastery];
    const secDef = MASTERY_DEFS[sl.secondaryMastery];
    const subEl = document.getElementById('hudHeroSub');
    if (subEl) {
      subEl.textContent = !this.hasActiveCharacter()
        ? '点击【🔥 选人】创建角色'
        : `${sl.realm === 'hardcore' ? '[HC] ' : ''}${sl.heroName} · ${getDualClassTitle(sl.primaryMastery, sl.secondaryMastery)}`;
    }

    const pillsBox = document.getElementById('slotSwitcherPills');
    if (pillsBox) {
      pillsBox.innerHTML = !this.hasActiveCharacter()
        ? '<span class="text-[11px] text-amber-300/90 px-2 py-1">当前暂无角色存档，请点击【🔥 选人厅】或【+ 新建存档槽】创建先驱</span>'
        : this.slots.map((s, i) => {
        const active = s.slotId === this.activeSlotId;
        const armed = this.armedDeleteSlotId === s.slotId;
        const hcTag = s.realm === 'hardcore'
          ? (s.isFallenHardcore ? '<span class="text-red-400">[英灵]</span>' : '<span class="text-red-300">[HC]</span>')
          : '<span class="text-emerald-300">[SC]</span>';
        const totalSlots = this.slots.length;
        return `<span class="inline-flex items-stretch rounded overflow-hidden border ${active ? 'border-amber-400' : 'border-stone-700'}">
          ${totalSlots > 1 && i > 0 ? `<button type="button" data-top-move-slot="${s.slotId}" data-move-dir="up" class="px-1 py-1 text-[10px] bg-stone-950 hover:bg-stone-800 text-stone-400 border-r border-stone-800" title="向前移动顺位">◀</button>` : ''}
          <button type="button" data-switch-slot="${s.slotId}" class="slot-pill-btn px-2 py-1 text-[11px] mono-num transition ${active ? 'bg-amber-900/75 text-amber-100 font-bold' : 'bg-stone-900 hover:bg-stone-800 text-stone-300'}">#${i + 1} ${hcTag} Lv.${s.level || 85} ${s.heroName} · ${getDualClassTitle(s.primaryMastery, s.secondaryMastery)}</button>
          <button type="button" data-top-rename-slot="${s.slotId}" class="px-1.5 py-1 text-[10px] bg-stone-950 hover:bg-stone-800 text-[#d8be8c] border-l border-stone-800" title="重命名【${s.heroName}】">✎</button>
          ${totalSlots > 1 && i < totalSlots - 1 ? `<button type="button" data-top-move-slot="${s.slotId}" data-move-dir="down" class="px-1 py-1 text-[10px] bg-stone-950 hover:bg-stone-800 text-stone-400 border-l border-stone-800" title="向后移动顺位">▶</button>` : ''}
          <button type="button" data-top-del-slot="${s.slotId}" class="slot-pill-del px-1.5 py-1 text-[10px] mono-num border-l border-stone-700 transition ${armed ? 'bg-red-700 text-white font-bold' : 'bg-stone-950 hover:bg-red-950/80 text-rose-300'}" title="删除角色【${s.heroName}】（装备自动退回同域公共箱）">${armed ? '确认删?' : '×'}</button>
        </span>`;
      }).join('');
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
      stashRealmTag.textContent = `${isPure ? '[纯净零遗产开荒域 · ' : '['}${sl.realm === 'hardcore' ? '专家HC隔离]' : '软核SC共享]'}`;
      stashRealmTag.className = sl.realm === 'hardcore' ? 'text-[10px] text-red-300 font-bold' : (isPure ? 'text-[10px] text-[#e3c678] font-bold' : 'text-[10px] text-emerald-300');
    }

    // 远征顶部指标条
    const rBadge = document.getElementById('dagRealmBadge');
    if (rBadge) {
      rBadge.textContent = sl.realm === 'hardcore' ? 'HC 专家' : 'SC';
      rBadge.className = sl.realm === 'hardcore'
        ? 'text-[11px] px-2 py-0.5 rounded font-bold mono-num bg-red-950 border border-red-500/70 text-red-200'
        : 'text-[11px] px-2 py-0.5 rounded font-bold mono-num bg-emerald-950 border border-emerald-600/60 text-emerald-200';
    }
    const ppBtn = document.getElementById('btnCyclePlayersCount');
    if (ppBtn) {
      const pp = Game.playersCount || 1;
      ppBtn.textContent = `👥 ${pp}PP`;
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
        tormentBtn.title = `【${oathSpec.short}】${oathSpec.desc}（点击切换下一阶地狱苦痛誓约）`;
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
        ? `⚡ TZ:第${this.activeTerrorAct}幕${onTzHere ? '★' : ''}`
        : `🔒 TZ:杀巴尔开启`;
      tzBtn.className = tzUnlocked
        ? 'px-2 py-0.5 rounded text-[11px] font-semibold mono-num bg-purple-950/85 hover:bg-purple-900 border border-purple-500/70 text-purple-200 transition'
        : 'px-2 py-0.5 rounded text-[11px] font-semibold mono-num bg-stone-950 border border-stone-700 text-stone-400 opacity-85 transition';
    }
    const kBadge = document.getElementById('dagKeystoneBadge');
    if (kBadge) {
      kBadge.textContent = `【${getDualClassTitle(sl.primaryMastery, sl.secondaryMastery)}】· ${ks.name}`;
      kBadge.title = ks.desc;
    }

    const lbCapNow = ChronicleRuntime.LOCKBOX_CAPACITY || 4;
    const maxBagNow = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
    const dirtyCapNow = Math.max(16, maxBagNow - lbCapNow);
    const lbItems = Game.bag.filter(x => x._inLockbox);
    const dirtyItems = Game.bag.filter(x => !x._inLockbox);
    document.getElementById('expeditionBagCount').textContent = String(Game.bag.length);
    document.getElementById('lockboxCountHud').textContent = `${lbItems.length}/${lbCapNow}`;
    document.getElementById('dirtyBagCountHud').textContent = `${dirtyItems.length}/${dirtyCapNow}`;
    document.getElementById('tpScrollCountLabel').textContent = String(sl.tpScrolls ?? 3);
    const extraResTag = sl.primaryMastery === 'holy_crusader'
      ? ` · 圣盾75%格挡(2帧) · 螺旋祝锤 ×${this.orbitingHammers}`
      : sl.primaryMastery === 'shadow_assassin'
        ? ` · 武学聚气 ${this.martialCharges}/3球 · 亡者哨卫 ${this.activeSentries}/5座`
        : sl.primaryMastery === 'horadric_arcanist'
          ? ` · 奥术热量 ${this.arcaneHeat}/100`
          : sl.primaryMastery === 'valkyrie_ranger'
            ? ` · 100%穿刺排箭 · 38%闪避三连 · 女武神在场`
            : sl.primaryMastery === 'primal_druid'
              ? ` · 橡木图腾+35%生命 · 狂狼×2+灰熊在场(分摊36%伤)`
              : '';
    document.getElementById('deliriumMetricsHud').textContent = `深渊 D${curr.depth}/15 · 全抗剥离 -${dm.abyssalStrip}% · 空掉率 NoDrop ${dm.emptyDropPct}%${extraResTag}${this.corpsesOnStage > 0 ? ` · 地面骸骨 ×${this.corpsesOnStage}` : ''}`;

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
    const btnExpTrack = document.getElementById('btnTrackModeExpedition');
    const btnWpTrack = document.getElementById('btnTrackModeWaypoint');
    const wpCntBadge = document.getElementById('waypointUnlockCountBadge');
    if (wpCntBadge) wpCntBadge.textContent = `(${wpInfoNow.unlockedActs.length}/5幕)`;
    if (btnExpTrack) {
      btnExpTrack.className = !isWpMode
        ? 'px-2.5 py-1 font-semibold bg-amber-900/85 text-amber-100 transition'
        : 'px-2.5 py-1 font-semibold text-stone-400 hover:text-amber-200 transition';
    }
    if (btnWpTrack) {
      btnWpTrack.className = isWpMode
        ? 'px-2.5 py-1 font-semibold bg-sky-900/85 text-sky-100 transition'
        : (wpInfoNow.unlockedActs.length > 0
          ? 'px-2.5 py-1 font-semibold text-stone-300 hover:text-sky-200 transition'
          : 'px-2.5 py-1 font-semibold text-stone-600 transition');
    }
    const cruiseBtnEl = document.getElementById('btnToggleAutoCruise');
    const tpBtnEl = document.getElementById('btnEmergencyTp');
    const wpPanel = document.getElementById('waypointDirectPanel');
    const mapGridEl = document.getElementById('roguelikeMapGrid');
    if (cruiseBtnEl) cruiseBtnEl.classList.toggle('hidden', isWpMode);
    if (tpBtnEl) tpBtnEl.classList.toggle('hidden', isWpMode);
    if (wpPanel) wpPanel.classList.toggle('hidden', !isWpMode);
    if (mapGridEl) mapGridEl.classList.toggle('hidden', isWpMode);

    if (isWpMode && wpPanel) {
      const diffSpecWp = ensureSlotDifficultyFields(sl);
      const tzUnlockedWpUi = this.isTerrorZoneUnlockedForSlot(sl);
      const hellOathWpUi = this.getActiveHellTormentSpec(sl);
      const hellAlvl85IdsUi = ['wp_a2_tunnels', 'wp_a4_river', 'wp_a4_diablo', 'wp_a5_nihlathak', 'wp_a5_worldstone', 'wp_a5_baal'];
      const actTitles = { 1: 'A1 修道院', 2: 'A2 鲁高因', 3: 'A3 库拉斯特', 4: 'A4 混沌城', 5: 'A5 亚瑞特' };
      const cowReady = typeof Stage7Runtime !== 'undefined' && Stage7Runtime.canOpenSecretCowLevel();
      wpPanel.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div class="flex flex-wrap items-center gap-1.5 text-[11px] mono-num">
            ${[1, 2, 3, 4, 5].map(a => {
              const unl = wpInfoNow.unlockedActs.includes(a);
              const isTzA = tzUnlockedWpUi && (this.activeTerrorAct === a);
              return `<span class="px-2 py-0.5 rounded border ${unl ? (isTzA ? 'bg-purple-950/80 border-purple-400 text-purple-200 font-bold' : 'bg-stone-900 border-stone-700 text-stone-300') : 'bg-stone-950 border-stone-800 text-stone-600'}">${unl ? '' : '🔒'}${actTitles[a]}${isTzA ? ' ⚡TZ' : ''}</span>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <button type="button" data-toggle-tz-follow="1" class="px-2.5 py-1 rounded border text-[11px] font-semibold transition ${sl.autoFollowTzWaypoint ? 'bg-purple-900/80 border-purple-400 text-purple-100' : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-purple-500/60'}" title="开启后每当恐怖地带轮换至已解锁章节，清完当前波自动跃迁至该幕最高阶古路点">
              ⚡ 自动追随TZ: ${sl.autoFollowTzWaypoint ? '开' : '关'}
            </button>
            ${cowReady ? `<button type="button" data-open-cow-level="1" class="px-2.5 py-1 rounded border border-amber-400/70 bg-amber-950/50 hover:bg-amber-900/60 text-[11px] font-bold text-amber-200">🐄 秘密奶牛关</button>` : ''}
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          ${WAYPOINT_HUNT_ZONES.map(w => {
            const unl = wpInfoNow.unlockedActs.includes(w.act);
            const isSel = sl.activeWaypointId === w.id;
            const isTzW = tzUnlockedWpUi && (this.activeTerrorAct === w.act);
            const wpCapUi = diffSpecWp.id === 'hell' ? (hellOathWpUi.tzCap || 96) : (diffSpecWp.id === 'nightmare' ? 74 : 45);
            let baseLvl = Math.round(diffSpecWp.lvlBase + w.depth * diffSpecWp.lvlStep);
            if (diffSpecWp.id === 'hell' && (hellAlvl85IdsUi.includes(w.id) || w.depth >= 12)) baseLvl = Math.max(85, baseLvl);
            baseLvl = Math.min(wpCapUi, baseLvl);
            const effLvl = isTzW ? Math.min(wpCapUi, Math.max(baseLvl, (sl.level || 1) + 2)) : baseLvl;
            const cls = !unl
              ? 'border-stone-800/70 bg-stone-950/60 opacity-50 cursor-not-allowed'
              : isSel
                ? 'border-2 border-sky-400 bg-sky-950/45 shadow-inner'
                : (w.type === 'boss' ? 'border-[#5c2c28] bg-[#171110] hover:border-red-400/70' : 'border-[#332c24] bg-[#141210] hover:border-sky-400/60');
            return `
              <button type="button" data-select-waypoint="${w.id}" class="text-left p-2 rounded-lg border transition ${cls}" title="${unl ? w.mod : `需先在${diffSpecWp.name}深渊远征击败第${w.act}幕守关魔神 (D${w.act * 3}) 解锁`}">
                <div class="flex items-center justify-between gap-1 text-xs">
                  <span class="font-semibold truncate ${isSel ? 'text-sky-200' : (w.type === 'boss' ? 'text-red-200' : 'text-[#e5d4b7]')}">${isSel ? '▶ ' : (!unl ? '🔒 ' : '')}${w.name}</span>
                  <span class="text-[10px] mono-num px-1 rounded bg-black/60 ${isTzW ? 'text-purple-300 font-bold' : 'text-stone-400'}">${isTzW ? '⚡' : ''}Lv.${effLvl}</span>
                </div>
                <div class="text-[10px] mono-num text-[#b8a27e] truncate mt-0.5">${w.tag}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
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
        stepper.innerHTML = pills.join('');
      }
    }

    // 双轨容器快览（v71 扩容：4格赫拉迪姆保险匣 vs 44格随身次元脏包）
    const dualBox = document.getElementById('dualSatchelPreview');
    if (dualBox) {
      const lbIndices = Array.from({ length: lbCapNow }, (_, idx) => idx);
      const lbHtml = lbIndices.map(i => {
        const it = lbItems[i];
        if (!it) return `<div class="p-1.5 rounded bg-black/50 border border-dashed border-yellow-700/40 text-[11px] text-stone-500">保险匣空位 #${i + 1} (高价值自动晋升)</div>`;
        const title = it.identified ? it.displayName : `未鉴定的 ${BASES[it.baseId].name}`;
        return `<div class="p-1.5 rounded bg-yellow-950/30 border border-yellow-600/60 text-[11px] flex items-center justify-between gap-1"><span class="truncate font-semibold ${qualityCssClass(it)}">★ ${title}${it.legendaryPotential ? ` [${it.legendaryPotential}LP]` : ''}</span><span class="text-[10px] text-yellow-300 shrink-0">保底</span></div>`;
      }).join('');
      dualBox.innerHTML = `
        <div class="lg:col-span-6 p-2 rounded-lg bg-stone-950/80 border border-yellow-700/40 space-y-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-bold text-yellow-300">赫拉迪姆保险匣 (${lbCapNow}格 · 捏卷轴逃生与专家陨落 100% 保底继承)</span>
            <span class="text-stone-400 mono-num">${lbItems.length}/${lbCapNow}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${lbHtml}</div>
        </div>
        <div class="lg:col-span-6 p-2 rounded-lg bg-stone-950/80 border border-stone-800 flex flex-col justify-between">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-semibold text-orange-300">随身扩容次元脏包 (${dirtyItems.length}/${dirtyCapNow}格 · 踩古路点或杀魔神 100% 带出)</span>
            <span class="text-stone-400">${ks.name}</span>
          </div>
          <div class="text-[11px] text-stone-400 truncate mt-1">
            ${dirtyItems.length > 0 ? dirtyItems.slice(0, 5).map(x => x.identified ? x.displayName : `未鉴定${BASES[x.baseId].name}`).join(' · ') + (dirtyItems.length > 5 ? ` 等 ${dirtyItems.length} 件` : '') : `暂无风险脏包物品（前 ${lbCapNow} 件战利品已自动护入左侧保险匣）`}
          </div>
        </div>
      `;
    }

    // 当前节点与下一层可达 DAG 分支渲染到 #roguelikeMapGrid
    document.getElementById('currentZoneTitle').textContent = `当前区域：${curr.name} (Lv.${curr.lvl})`;
    document.getElementById('currentZoneMod').textContent = `${curr.mod} · ${ks.desc}`;

    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    const cards = [];
    // 当前所在节点卡
    cards.push(`
      <div class="p-2.5 rounded-lg border-2 border-amber-500 bg-amber-950/40 space-y-1">
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-amber-200">▶ 当前所在：${curr.name}</span>
          <span class="text-[10px] mono-num px-1.5 py-0.5 rounded bg-black/70 text-amber-300">Lv.${curr.lvl}</span>
        </div>
        <p class="text-[11px] text-stone-300 line-clamp-2">${curr.mod}</p>
      </div>
    `);
    // 下一层可达分支按钮
    for (const nx of nextNodes) {
      const isWp = nx.type === 'waypoint';
      const isBoss = nx.type === 'boss';
        const borderCls = isWp ? 'border-[#4d6b47] bg-[#141c13] hover:bg-[#1b2619]'
          : isBoss ? 'border-[#7c342f] bg-[#1f1211] hover:bg-[#2a1715]'
          : 'border-[#383027] bg-[#161310] hover:border-[#8e734b] hover:bg-[#1e1a15]';
      cards.push(`
        <button type="button" data-dag-next="${nx.nodeId}" class="dag-branch-btn text-left p-2.5 rounded-lg border transition ${borderCls}">
          <div class="flex items-center justify-between text-xs mb-1">
            <span class="font-bold ${isWp ? 'text-emerald-300' : isBoss ? 'text-red-300' : 'text-purple-200'}">推进分支 → ${nx.name}</span>
            <span class="text-[10px] mono-num px-1 rounded bg-black/60 text-stone-300">Lv.${nx.lvl}</span>
          </div>
          <p class="text-[11px] text-stone-400 line-clamp-2">${nx.mod}</p>
        </button>
      `);
    }
    // 空间折跃拓扑特权：若拥有传送能力且前方中间层非守关魔神层（D3/D6/D9/D12/D15），解锁直飞 D(n+2) 的跨层折跃石碑！
    const mobProfMap = getMobilityProfile(getHeroAggregatedStats());
    const midIsBoss = sl.dagNodes.some(n => n.depth === curr.depth + 1 && n.type === 'boss');
    if (mobProfMap.hasTeleport && curr.depth >= 1 && curr.depth <= 13 && !midIsBoss) {
      const skipNodes = sl.dagNodes.filter(n => n.depth === curr.depth + 2);
      for (const sn of skipNodes) {
        cards.push(`
          <button type="button" data-dag-skip="${sn.nodeId}" class="dag-skip-btn text-left p-2.5 rounded-lg border border-fuchsia-500/70 bg-purple-950/35 hover:bg-purple-900/45 transition">
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="font-bold text-fuchsia-200">✦ 传送越层折跃 → ${sn.name}</span>
              <span class="text-[10px] mono-num px-1 rounded bg-purple-950 border border-fuchsia-500/50 text-fuchsia-200">越过D${curr.depth + 1}</span>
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
      diffBox.innerHTML = ['normal', 'nightmare', 'hell'].map(did => {
        const dObj = DIFFICULTY_TIERS[did];
        const unlocked = sl.unlockedDifficulties.includes(did);
        const isCurD = sl.difficulty === did;
        return `<button type="button" data-switch-diff="${did}" class="px-2 py-0.5 rounded border transition ${isCurD ? dObj.pillActiveCls : (unlocked ? dObj.pillIdleCls : 'bg-stone-950 border-stone-800 text-stone-600 opacity-60')}" title="${unlocked ? `${dObj.fullLabel} · 抗性惩罚 -${dObj.resPenalty}%（在营地或路点可随时切换重绘远征）` : `击败前一难度 D15 毁灭之王·巴尔后解锁`}">${unlocked ? '' : '🔒 '}${dObj.name}${dObj.resPenalty > 0 ? `(-${dObj.resPenalty}抗)` : ''}</button>`;
      }).join('');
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
          <p class="text-[11px] text-emerald-300/80">携带全部脏包与保险匣战利品存入大箱子，并立即生成新一轮 15 层远征地图！</p>
        </button>
      `);
    }
    document.getElementById('roguelikeMapGrid').innerHTML = cards.join('');
    if (typeof RuinsUxRuntime !== 'undefined' && typeof RuinsUxRuntime.renderExpeditionAutoGuide === 'function') {
      RuinsUxRuntime.renderExpeditionAutoGuide();
    }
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
    box.innerHTML = `
      <div class="font-bold text-amber-200">激活交汇形态蜕变节点：${ks.name}</div>
      <div class="text-[11px] text-indigo-200">${ks.desc}</div>
      <div class="text-[11px] text-lime-300">独享主专精破格特权：${MASTERY_DEFS[pri].priv}</div>
    `;
  },

  renderArchiveModalBody() {
    const line = document.getElementById('archiveTelemetryLine');
    if (line) {
      line.textContent = `存储后端: ${this.db ? '浏览器原生 IndexedDB (PerpetualDuskChronicleDB_v2)' : '沙箱内存回退驱动'} · 最近写入槽: ${this.activeBufferTag === 'A' ? 'B' : 'A'} · CRC32: ${this.lastCrc32} · 账本唯一装备总数: ${Object.keys(this.itemsLedger).length} 件`;
    }
    const tbl = document.getElementById('archiveSlotsTable');
    if (tbl) {
      tbl.innerHTML = this.slots.map((s, idx) => {
        const isCur = s.slotId === this.activeSlotId;
        const rKey = `${s.realm}:${s.seasonId || 'standard'}`;
        const eqCnt = Object.values<import('../../core-sim/types').ItemEntity>(this.itemsLedger).filter(x => x.ownerScope.startsWith(`char:${s.slotId}:equipped:`)).length;
        const sharedCnt = Object.values<import('../../core-sim/types').ItemEntity>(this.itemsLedger).filter(x => x.ownerScope === `shared:${rKey}:stash`).length;
        return `
          <div class="p-2.5 rounded-lg bg-stone-900 border ${isCur ? 'border-amber-400' : 'border-stone-800'} flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-bold ${s.realm === 'hardcore' ? 'text-red-300' : 'text-emerald-300'}">[${s.realm === 'hardcore' ? '专家HC' : '软核SC'}]</span>
              <span class="font-bold text-amber-100 ml-1">#${idx + 1} ${s.heroName}</span>
              <span class="text-stone-400 ml-1">Lv.${s.level} · 【${getDualClassTitle(s.primaryMastery, s.secondaryMastery)}】(${MASTERY_DEFS[s.primaryMastery].name}${MASTERY_DEFS[s.primaryMastery].genderSign} / ${MASTERY_DEFS[s.secondaryMastery].name})</span>
              ${s.isFallenHardcore ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-red-950 text-red-300 text-[10px] font-bold">已陨落封存</span>' : ''}
              <div class="text-[11px] text-stone-400 mono-num mt-0.5">穿戴: ${eqCnt} 件 · 所属分区公共大箱子(${rKey}): ${sharedCnt} 件${s.ironGolem ? ` · 持久化钢铁石魔: ${s.ironGolem.sourceName}` : ''}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${this.slots.length > 1 ? `
                <button type="button" data-modal-move="${s.slotId}" data-move-dir="up" ${idx === 0 ? 'disabled' : ''} class="px-1.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-700 text-[11px] text-stone-300 disabled:opacity-25" title="上移">▲</button>
                <button type="button" data-modal-move="${s.slotId}" data-move-dir="down" ${idx === this.slots.length - 1 ? 'disabled' : ''} class="px-1.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-700 text-[11px] text-stone-300 disabled:opacity-25" title="下移">▼</button>
              ` : ''}
              <button type="button" data-modal-rename="${s.slotId}" class="px-2 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-700 text-xs text-amber-200" title="重命名此角色">✎ 改名</button>
              <button type="button" data-modal-switch="${s.slotId}" class="modal-slot-switch px-2.5 py-1 rounded text-xs font-semibold ${isCur ? 'bg-amber-800 text-amber-100' : 'bg-stone-800 hover:bg-stone-700 text-stone-200'}">${isCur ? '当前激活' : '切换'}</button>
              <button type="button" data-modal-delete="${s.slotId}" class="modal-slot-delete px-2 py-1 rounded text-xs font-semibold border ${this.armedDeleteSlotId === s.slotId ? 'bg-red-800 border-red-400 text-white' : 'bg-stone-950 hover:bg-red-950/60 border-stone-700 text-red-300'}">${this.armedDeleteSlotId === s.slotId ? '确认永删?' : '删除'}</button>
            </div>
          </div>
        `;
      }).join('');
    }
    const fallen = this.slots.filter(s => s.isFallenHardcore);
    const fBox = document.getElementById('hallOfFallenList');
    if (fBox) {
      fBox.innerHTML = fallen.length === 0
        ? '<div class="text-stone-500">暂无陨落的专家级英雄（切换到 [HC] 槽位后点击【测试致死结算】可验证英灵殿封存与保险匣遗物继承）</div>'
        : fallen.map(f => `<div class="p-2 rounded bg-red-950/40 border border-red-800/60 text-red-200">✝ ${f.epitaph}</div>`).join('');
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
      diffSelEl.addEventListener('click', e => {
        const btn = (e.target as HTMLElement).closest('[data-switch-diff]');
        if (btn) this.switchSlotDifficulty(btn.getAttribute('data-switch-diff'), false);
      });
    }
    document.getElementById('roguelikeMapGrid').addEventListener('click', e => {
      const promBtn = (e.target as HTMLElement).closest('[data-promote-diff]');
      if (promBtn) {
        e.stopPropagation();
        this.switchSlotDifficulty(promBtn.getAttribute('data-promote-diff'), true);
        return;
      }
      const recBtn = (e.target as HTMLElement).closest('[data-recycle-diff]');
      if (recBtn) {
        e.stopPropagation();
        this.switchSlotDifficulty(this.getActiveSlot().difficulty || 'hell', true);
        return;
      }
      if ((e.target as HTMLElement).closest('.dag-cow-btn') && typeof Stage7Runtime !== 'undefined') {
        e.stopPropagation();
        Stage7Runtime.openSecretCowLevel();
        return;
      }
      const skipBtn = (e.target as HTMLElement).closest('.dag-skip-btn');
      if (skipBtn) {
        e.stopPropagation();
        this.advanceToDagNode(skipBtn.getAttribute('data-dag-skip'), true);
        return;
      }
      const branchBtn = (e.target as HTMLElement).closest('.dag-branch-btn');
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
        showToast('当前随身携带未撤离脏包战利品！请先推进至路点入库或捏回城卷轴撤离后再重开新轮次。', 'warn');
        return;
      }
      if (Game.bag.length > 0) this.extractAtWaypointOrCamp();
      ensureSlotDifficultyFields(sl);
      sl.dagNodes = this.generate15LayerDag((Date.now() & 0x7fffffff) ^ (Math.random() * 999999 | 0), sl.difficulty);
      sl.currentNodeId = 'd0_camp';
      sl.expeditionStreak = 0;
    rechargeTeleportItemsAtCamp();
      sl.tpScrolls = 3;
      sl.activeShrines = [];
      this.syncDagToLegacyMapNodes();
      spawnWaveForCurrentNode();
      this.syncLedgerScopesAndSave();
      showToast('已用新确定性种子生成 15 层五幕远征 DAG 路线！', 'gold');
      renderAll();
    }, true);

    document.getElementById('btnFlushSaveNow').addEventListener('click', () => this.flushToIdb(false));

    // 新建角色弹窗
    const openNewModal = () => {
      closeTopHeaderDrawers();
      this.renderKeystonePreviewInModal();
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
    document.getElementById('btnConfirmCreateSlot').addEventListener('click', () => {
      const name = document.querySelector<HTMLInputElement>('#inpNewHeroName')?.value || '';
      const pri = document.querySelector<HTMLSelectElement>('#selPrimaryMastery')?.value || 'storm_sorcery';
      const sec = document.querySelector<HTMLSelectElement>('#selSecondaryMastery')?.value || 'horadric_arcanist';
      const realm = document.querySelector<HTMLInputElement>('input[name="newSlotRealm"]:checked')?.value || 'softcore';
      const startMode = document.querySelector<HTMLInputElement>('input[name="newSlotStartMode"]:checked')?.value || 'lv88_endgame';
      if (this.createNewCharacterSlot(name, realm, pri, sec, startMode)) {
        document.getElementById('newSlotModal').classList.add('hidden');
      }
    });

    // 存档库与导入导出弹窗
    document.getElementById('btnOpenArchiveModal').addEventListener('click', () => {
      closeTopHeaderDrawers();
      this.captureLiveGameIntoActiveSlot();
      this.renderArchiveModalBody();
      { const _tc = document.querySelector<HTMLTextAreaElement>('#txtChronicleCode'); if (_tc) _tc.value = this.exportArchiveString(); }
      document.getElementById('archiveManagerModal').classList.remove('hidden');
    });
    document.getElementById('btnCloseArchiveModal').addEventListener('click', () => {
      document.getElementById('archiveManagerModal').classList.add('hidden');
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
        const remaining = this.slots.filter(s => !(s.seasonId || '').startsWith('pioneer'));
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
    document.getElementById('btnExportChronicle').addEventListener('click', () => {
      const code = this.exportArchiveString();
      { const _tc = document.querySelector<HTMLTextAreaElement>('#txtChronicleCode'); if (_tc) _tc.value = code; }
      copyTextSafe(code);
      showToast('已生成带 CRC32 校验头的全库存档码并复制到剪贴板！', 'gold');
    });
    document.getElementById('btnImportChronicle').addEventListener('click', () => {
      const raw = document.querySelector<HTMLTextAreaElement>('#txtChronicleCode')?.value || '';
      this.importArchiveString(raw);
    });
  }
  });

  Object.assign(Stage6Runtime, {
  renderCharmMatrixUI() {
    const gridEl = document.getElementById('charmGrid10x4');
    const sum = this.getCharmSummary();
    const tabOccEl = document.getElementById('charmTabOccLabel');
    if (tabOccEl) tabOccEl.textContent = String(sum.occupied);
    const bagCntEl = document.getElementById('bagCountLabel');
    if (bagCntEl) bagCntEl.textContent = String(Game.bag.length);
    const maxCapSpan = document.getElementById('bagMaxCapLabel');
    if (maxCapSpan) maxCapSpan.textContent = String(sum.bagCap);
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
          cells.push(`<button type="button" data-charm-cell-uid="${ch.uid}" data-hover-charm="placed:${ch.uid}" class="charm-cell-btn h-8 rounded border ${ch.color} ${isSel ? 'ring-2 ring-amber-300' : ''} flex items-center justify-center text-[9px] font-bold truncate px-0.5 hover:brightness-125 transition" title="点击检视详情（桌面双击可快捷卸下）">${cell.isHead ? ch.short : '⋮'}</button>`);
        }
      }
    }
    gridEl.innerHTML = cells.join('');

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
    resEl.innerHTML = this.reserveCharms.length === 0
      ? '<span class="text-[11px] text-stone-500">备用匣为空（卸下的护身符或祭坛新灌注的护身符将存放于此）</span>'
      : this.reserveCharms.map((ch: any) => {
          const isSel = selCharmUid === ch.uid;
          const isRerollableGc = ch.w === 1 && ch.h === 3 && !ch.uniqueGroup;
          return `<div data-hover-charm="reserve:${ch.uid}" class="group inline-flex items-center gap-1 rounded-lg border ${isSel ? 'border-amber-400 bg-[#251c10]' : 'border-stone-800/90 bg-stone-950/85'} p-1">
            <button type="button" data-inspect-reserve-charm="${ch.uid}" class="px-2 py-1 rounded text-[11px] border ${ch.color} hover:brightness-125 transition text-left pd-touch-target">[${ch.w}×${ch.h}] ${ch.locked ? '🔒 ' : ''}${ch.name}</button>
            <button type="button" data-equip-charm="${ch.uid}" class="hidden lg:inline-flex reserve-charm-btn px-1.5 py-0.5 rounded text-[10px] bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200" title="快捷摆入 10×4 矩阵">+摆入</button>
            <button type="button" data-lock-charm="${ch.uid}" aria-label="${ch.locked ? '解锁护符' : '锁定护符'}" class="hidden lg:inline-flex group-hover:inline-flex focus:inline-flex lock-charm-btn px-1.5 py-0.5 rounded text-[10px] border ${ch.locked ? 'border-amber-500 bg-amber-950/75 text-amber-200' : 'border-stone-700 bg-stone-900 text-stone-400'}">${ch.locked ? '🔒' : '🔓'}</button>
            ${isRerollableGc ? `<button type="button" data-goto-altar-create="charm_reroll_gc" data-altar-target-uid="${ch.uid}" class="hidden lg:inline-flex group-hover:inline-flex focus:inline-flex px-1.5 py-0.5 rounded text-[10px] border border-amber-500/60 bg-amber-950/75 text-amber-200 hover:bg-amber-900" title="前往祭坛洗练此 1×3 大板">↻洗板</button>` : ''}
          </div>`;
        }).join('');
  },
  renderCubeSocketWorkshop(area, allOwned) {
    const candidates = allOwned.filter(x => (x.item.sockets || 0) === 0 && BASES[x.item.baseId].maxSoc > 0);
    if (!candidates.some(x => x.item.uid === Game.wsSelectedHostUid) && candidates.length > 0) {
      Game.wsSelectedHostUid = candidates[0].item.uid;
    }
    const host = (candidates.find(x => x.item.uid === Game.wsSelectedHostUid) || {}).item;
    const base = host ? BASES[host.baseId] : null;
    const dist = base ? this.getCubeSocketDist(base.maxSoc) : [];
    const isNormalWhite = host && host.quality === 'normal';
    const isSuperior = host && host.quality === 'superior';

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 space-y-1.5 max-h-80 overflow-y-auto">
          <div class="text-xs font-semibold text-sky-200 mb-1">选择无孔底材或暗金/亮金装备（已预置无形0孔巨长斧与超强0孔执政官）：</div>
          ${candidates.map(({ item, tag }) => `
            <button type="button" data-ws-host="${item.uid}" class="ws-host-btn w-full text-left p-2.5 rounded-lg border ${item.uid === Game.wsSelectedHostUid ? 'border-sky-400 bg-sky-950/30' : 'border-stone-800 bg-stone-900'} text-xs">
              <div class="flex justify-between">
                <span class="font-bold ${qualityCssClass(item)}">${item.displayName}${item.ethereal ? ' [无形]' : ''}</span>
                <span class="text-stone-400">${tag} · 上限${BASES[item.baseId].maxSoc}孔</span>
              </div>
            </button>
          `).join('') || '<div class="text-xs text-stone-500">当前无 0 孔可打孔装备</div>'}
        </div>
        <div class="lg:col-span-7">
          <div class="p-4 rounded-xl bg-stone-950 border border-sky-700/50 space-y-3 text-xs">
            <div class="flex items-center justify-between">
              <span class="gothic-title text-base font-bold text-sky-200">赫拉迪姆方块 1d6 随机打孔 vs 第五幕拉苏克任务</span>
              <span class="mono-num text-stone-400">7#Tal:${Game.drawer.runes.rune_07_tal || 0} · 10#Thul:${Game.drawer.runes.rune_10_thul || 0} · 余烬:${Game.drawer.materials.eternal_ember}</span>
            </div>
            ${host ? `
              <div class="p-3 rounded bg-stone-900 border border-stone-800 space-y-1.5">
                <div class="font-bold ${qualityCssClass(host)}">${host.displayName} (底材最大孔数 maxSoc = ${base.maxSoc})</div>
                <div class="text-[11px] text-stone-300">原版 1d6 投骰截断概率分布（投出大于 ${base.maxSoc} 时全部折算为 ${base.maxSoc} 孔！）：</div>
                <div class="flex flex-wrap gap-1.5 mono-num">
                  ${dist.map(d => `<span class="px-2 py-0.5 rounded bg-black/70 border ${d.soc === base.maxSoc ? 'border-amber-500 text-amber-300 font-bold' : 'border-stone-700 text-stone-300'}">${d.soc} 孔: ${d.pct}%</span>`).join('')}
                </div>
                ${isSuperior ? '<div class="text-[11px] text-red-400 font-semibold">⚠ 原版防坑提示：该底材为【超强 Superior】，方块公式将被拒绝，只能使用下方【拉苏克任务打孔】必定出满孔！</div>' : ''}
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button type="button" id="btnCubeRollSockets" class="py-2.5 px-3 rounded-lg font-bold ${isNormalWhite ? 'bg-sky-900 hover:bg-sky-800 border border-sky-400 text-sky-100' : 'bg-stone-900 border border-stone-700 text-stone-400'} transition">
                  方块公式 1d6 随机打孔<br><span class="text-[10px] font-normal">(耗 7#Tal + 10#Thul + 8粉尘 · 仅普通白板)</span>
                </button>
                <button type="button" id="btnLarzukSocket" class="py-2.5 px-3 rounded-lg font-bold bg-amber-900/80 hover:bg-amber-800 border border-amber-500 text-amber-100 transition">
                  第五幕拉苏克任务打孔<br><span class="text-[10px] font-normal">${(() => { const v = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? (ensureSlotQuestRewards(ChronicleRuntime.getActiveSlot()).larzukVouchers || 0) : 0; return v > 0 ? `(★ 优先免材料消耗任务打孔券 · 剩余 ${v} 张)` : '(耗 1 永恒余烬 · 白板/超强必满孔，暗金/黄装1孔)'; })()}</span>
                </button>
              </div>
            ` : '<div class="text-stone-500 py-6 text-center">请在左侧选择一件 0 孔装备</div>'}
          </div>

          ${(() => {
            const upgList = allOwned.filter(x => typeof getBaseUpgradeRecipeSpec === 'function' && getBaseUpgradeRecipeSpec(x.item));
            const ralCnt = Game.drawer.runes.rune_08_ral || 0;
            const thulCnt = Game.drawer.runes.rune_10_thul || 0;
            const koCnt = Game.drawer.runes.rune_18_ko || 0;
            const pulCnt = Game.drawer.runes.rune_21_pul || 0;
            const shdCnt = Game.drawer.materials.blacksmith_shard || 0;
            return `
              <div class="mt-3 p-4 rounded-xl bg-stone-950 border border-amber-700/50 space-y-2.5 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="gothic-title text-sm font-bold text-amber-200">⬆ 赫拉迪姆方块 · 普通→扩展→精华级底材升阶台（暗金 / 亮金 / 绿装 / 橙装）</span>
                  <span class="mono-num text-[11px] text-stone-300">一阶: 8#拉尔(${ralCnt})+10#书尔(${thulCnt})+3碎块 · 二阶: 18#科(${koCnt})+21#普尔(${pulCnt})+5碎块(余${shdCnt})</span>
                </div>
                <p class="text-[11px] text-stone-400">支持完整的「普通级 → 扩展级 → 精华级」两段连续升阶（保留全部原有词缀、孔数与无形 1.5× 加成；无形水晶剑升至次元之刃再升至幻化之刃将蜕变为永不磨损神兵）。</p>
                <div class="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  ${upgList.map(({ item, tag }) => {
                    const uSpec = getBaseUpgradeRecipeSpec(item);
                    const nextB = BASES[uSpec.to];
                    return `
                      <div class="p-2 rounded-lg bg-stone-900/90 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span class="font-bold ${qualityCssClass(item)}">${item.displayName}${item.ethereal ? ' [无形]' : ''}</span>
                          <span class="text-[11px] text-stone-400 ml-1">(${tag} · [${uSpec.stageTag}] ${BASES[item.baseId]?.name.split(' ')[0] || item.baseId} → <strong class="text-amber-300">${nextB ? nextB.name : uSpec.to}</strong>)</span>
                        </div>
                        <button type="button" data-ws-upgrade-uid="${item.uid}" class="px-2.5 py-1 rounded text-[11px] font-bold ${uSpec.canAfford ? 'bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50' : 'bg-stone-800 border border-stone-700 text-stone-400'} transition">
                          ⬆ ${uSpec.btnLabel} (${uSpec.r1Name}+${uSpec.r2Name}+${uSpec.shards}块)
                        </button>
                      </div>
                    `;
                  }).join('') || '<div class="text-stone-500 py-2">当前已穿戴与宝库中暂无可继续升阶的普通/扩展级暗金、亮金、绿装或手工橙装</div>'}
                </div>
              </div>
            `;
          })()}
        </div>
      </div>
    `;
  },

  renderCasterCraftWorkshop(area) {
    const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot() : { level: 89, primaryMastery: 'storm_sorcery' };
    const charLvl = sl.level || 89;
    const gambledAmuIlvl = (typeof GheedGambleRuntime !== 'undefined' && GheedGambleRuntime.lastBlueAmuletIlvl) ? GheedGambleRuntime.lastBlueAmuletIlvl : null;
    const blueIlvl = gambledAmuIlvl || Math.max(1, Math.min(99, charLvl >= 93 ? 94 : charLvl));
    const craftedIlvl = Math.floor(charLvl / 2) + Math.floor(blueIlvl / 2);
    const canRollPlus2 = craftedIlvl >= 90;
    const curAmu = Game.equipped.amulet;
    const previewCraft = this.lastCraftedItem || this.lastCraftedBlood || this.lastCraftedAmulet;
    const setDuplicates = [
      ...Game.bag.filter(it => it && it.identified && it.quality === 'set' && it.setItemId && !it.locked).map(it => ({ it, locLabel: '行囊' })),
      ...Game.stash.filter(it => it && it.identified && it.quality === 'set' && it.setItemId && !it.locked).map(it => ({ it, locLabel: '大箱' }))
    ];
    const rCnt = (id) => Game.drawer.runes[id] || 0;

    area.innerHTML = `
      <div class="space-y-4 text-xs">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-7 p-4 rounded-xl bg-stone-950 border border-orange-600/60 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="gothic-title text-base font-bold q-crafted">赫拉迪姆手工橙装十部位全系熔炉（施法 / 鲜血 / 圣护三系 · 支持FP洗练、两段升阶与LP献祭）</span>
              <span class="mono-num text-[11px] text-stone-300">粉尘:${Game.drawer.materials.arcane_dust} · 3#Tir:${rCnt('rune_03_tir')} · 10#Thul:${rCnt('rune_10_thul')} · 5#Eth:${rCnt('rune_05_eth')} · 6#Ith:${rCnt('rune_06_ith')} · 7#Tal:${rCnt('rune_07_tal')} · 8#Ral:${rCnt('rune_08_ral')} · 9#Ort:${rCnt('rune_09_ort')} · 11#Amn:${rCnt('rune_11_amn')} · 12#Sol:${rCnt('rune_12_sol')}</span>
            </div>
            <div class="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 space-y-1 mono-num text-[11px] text-stone-300">
              <div>· <strong class="q-crafted">施法四件套（项链 / 法冠头环 / 秘银轻甲 / 元素法球）</strong>：craftedIlvl = <span class="${canRollPlus2 ? 'text-amber-300' : 'text-orange-400'} font-bold">${craftedIlvl} ${canRollPlus2 ? '(★≥90 解锁 +2全技 2/20 神链)' : '(升至Lv.93解锁2/20神链)'}</span>，固定 FCR + 法力/穿透/超频</div>
              <div>· <strong class="text-rose-300">鲜血五件套（CB手套 / 双吸戒 / 撕裂腰带 / 狂战兵刃 / 疾风战靴）</strong>：固定生命偷取 + 生命 + 部位核心攻击属性（压碎CB / 撕裂断回血 / 高ED / 高跑FRW）</div>
              <div>· <strong class="text-sky-300">圣护偏折盾（副手盾牌）</strong>：固定 +15%~22% 圣盾格挡率 + 8%~12% 物理减伤(DR) + 四系全抗（低级角色自动匹配当前等级可穿戴阶位，后续可两段升阶至精华级！）</div>
            </div>

            <div class="space-y-1.5">
              <div class="text-[11px] font-semibold text-orange-300">🔮 施法者系列 (Caster · FCR / 法力 / 技能 / 破抗)</div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button type="button" id="btnCraftCasterAmulet" class="py-2 px-2 rounded-lg font-bold bg-orange-900/85 hover:bg-orange-800 border border-orange-400 text-orange-50 shadow transition">
                  施法者橙链<br><span class="text-[10px] font-normal mono-num">8#Ral + 12尘</span>
                </button>
                <button type="button" data-craft-recipe="caster_helm" class="py-2 px-2 rounded-lg font-bold bg-orange-950/90 hover:bg-orange-900 border border-orange-400/75 text-orange-100 shadow transition">
                  施法者法冠<br><span class="text-[10px] font-normal mono-num">10#Thul + 10尘</span>
                </button>
                <button type="button" data-craft-recipe="caster_armor" class="py-2 px-2 rounded-lg font-bold bg-orange-950/90 hover:bg-orange-900 border border-orange-400/75 text-orange-100 shadow transition">
                  施法者秘甲<br><span class="text-[10px] font-normal mono-num">7#Tal + 12尘</span>
                </button>
                <button type="button" data-craft-recipe="caster_weapon" class="py-2 px-2 rounded-lg font-bold bg-orange-950/90 hover:bg-orange-900 border border-orange-400/75 text-orange-100 shadow transition">
                  施法者法球<br><span class="text-[10px] font-normal mono-num">3#Tir + 12尘</span>
                </button>
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="text-[11px] font-semibold text-rose-300">🩸 鲜血与圣护系列 (Blood & Safety · 吸血 / 压碎CB / 撕裂 / 偏折物免盾)</div>
              <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <button type="button" id="btnCraftBloodGloves" class="py-2 px-1.5 rounded-lg font-bold bg-amber-950/95 hover:bg-amber-900 border border-orange-400/80 text-amber-100 shadow transition">
                  鲜血CB手套<br><span class="text-[10px] font-normal mono-num">9#Ort+10尘</span>
                </button>
                <button type="button" id="btnCraftBloodRing" class="py-2 px-1.5 rounded-lg font-bold bg-rose-950/90 hover:bg-rose-900 border border-rose-400/80 text-rose-100 shadow transition">
                  鲜血系橙戒<br><span class="text-[10px] font-normal mono-num">12#Sol+10尘</span>
                </button>
                <button type="button" id="btnCraftBloodBelt" class="py-2 px-1.5 rounded-lg font-bold bg-red-950/90 hover:bg-red-900 border border-red-400/80 text-red-100 shadow transition">
                  鲜血重腰带<br><span class="text-[10px] font-normal mono-num">7#Tal+10尘</span>
                </button>
                <button type="button" data-craft-recipe="blood_weapon" class="py-2 px-1.5 rounded-lg font-bold bg-red-950/90 hover:bg-red-900 border border-rose-400/80 text-rose-100 shadow transition">
                  鲜血狂战刃<br><span class="text-[10px] font-normal mono-num">11#Amn+12尘</span>
                </button>
                <button type="button" data-craft-recipe="blood_boots" class="py-2 px-1.5 rounded-lg font-bold bg-rose-950/90 hover:bg-rose-900 border border-rose-400/80 text-rose-100 shadow transition">
                  鲜血疾风靴<br><span class="text-[10px] font-normal mono-num">5#Eth+10尘</span>
                </button>
                <button type="button" data-craft-recipe="safety_shield" class="py-2 px-1.5 rounded-lg font-bold bg-sky-950/90 hover:bg-sky-900 border border-sky-400/80 text-sky-100 shadow transition">
                  圣护偏折盾<br><span class="text-[10px] font-normal mono-num">6#Ith+10尘</span>
                </button>
              </div>
            </div>
          </div>

          <div class="lg:col-span-5 p-4 rounded-xl bg-stone-950 border border-stone-800 flex flex-col justify-between space-y-2.5">
            <div>
              <div class="text-xs font-semibold text-stone-400 mb-1.5">最新出炉手工橙装成品：</div>
              ${previewCraft ? `
                <div class="p-3 rounded-lg bg-black/75 border border-orange-500/70 space-y-1 text-center">
                  <div class="gothic-title text-sm font-bold q-crafted">${previewCraft.displayName}</div>
                  <div class="text-[11px] text-stone-400 mono-num">手工橙装 · 底材 ${BASES[previewCraft.baseId]?.name.split(' ')[0] || previewCraft.baseId} · ilvl ${previewCraft.ilvl} · 潜能 ${previewCraft.forgingPotential} FP</div>
                  ${previewCraft.defense ? `<div class="text-[11px] text-amber-200 mono-num">防御力: ${previewCraft.defense}</div>` : ''}
                  ${previewCraft.weaponDamage ? `<div class="text-[11px] text-amber-200 mono-num">武器伤害: ${previewCraft.weaponDamage[0]} - ${previewCraft.weaponDamage[1]}</div>` : ''}
                  <div class="d2-affix-list space-y-0.5 pt-1 mono-num q-magic">
                    ${previewCraft.modifiers.map(m => `<div>${formatStatLine(m.stat, m.value, previewCraft)}</div>`).join('')}
                  </div>
                  <div class="pt-2 flex flex-wrap justify-center gap-2">
                    ${this.lastCraftedAmulet && previewCraft.uid === this.lastCraftedAmulet.uid
                      ? `<button type="button" id="btnEquipLastCraftedAmu" data-equip-crafted-uid="${previewCraft.uid}" class="px-3 py-1 rounded font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400/70 text-amber-50">一键穿戴最新橙链</button>`
                      : (this.lastCraftedBlood && previewCraft.uid === this.lastCraftedBlood.uid
                        ? `<button type="button" id="btnEquipLastCraftedBlood" data-equip-crafted-uid="${previewCraft.uid}" class="px-3 py-1 rounded font-bold bg-rose-800 hover:bg-rose-700 border border-rose-400/70 text-rose-50">一键穿戴此鲜血橙装</button>`
                        : `<button type="button" data-equip-crafted-uid="${previewCraft.uid}" class="px-3 py-1 rounded font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400/70 text-amber-50">一键穿戴此橙装</button>`)}
                  </div>
                </div>
              ` : '<div class="py-6 text-center text-stone-500">点击左侧任一橙装配方开炉熔铸（成品自动存入同域公共大箱子）</div>'}
            </div>
            <div class="p-2 rounded bg-stone-900/80 border border-stone-800 text-[11px] mono-num text-stone-300 truncate">
              当前项链：${curAmu ? `<span class="${qualityCssClass(curAmu)} font-bold">${curAmu.displayName}</span>` : '<span class="text-stone-500">空置</span>'}
            </div>
          </div>
        </div>

        <div class="p-3.5 rounded-xl bg-stone-950 border border-emerald-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-0.5">
            <div class="gothic-title text-sm font-bold q-set">赫拉迪姆同套绿装定向转换祭坛（告别四缺一卡死痛点）</div>
            <div class="text-[11px] text-stone-400 mono-num">消耗任意未上锁闲置绿色套装部件 + <span class="text-sky-300">10 奥术粉尘</span> + <span class="text-amber-300">2 铁匠碎块</span> → 必定向重铸为<strong>同一套装家族</strong>的其他缺失部位！（碎块余 ${Game.drawer.materials.blacksmith_shard || 0}）</div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <select id="selSetConvertSource" class="px-2.5 py-1.5 rounded bg-stone-900 border border-emerald-700/60 text-xs text-emerald-200 mono-num">
              ${setDuplicates.length > 0
                ? setDuplicates.map(({ it, locLabel }) => {
                    const def = SET_ITEMS.find(x => x.id === it.setItemId);
                    const famName = def ? (SET_FAMILIES[def.setId]?.name.split(' ')[0] || def.setId) : '套装';
                    return `<option value="${it.uid}">[${locLabel}] ${it.displayName} (${famName})</option>`;
                  }).join('')
                : '<option value="">暂无闲置未锁绿色套装部件</option>'}
            </select>
            <button type="button" id="btnConvertSetPiece" ${setDuplicates.length === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg font-bold bg-emerald-900/85 hover:bg-emerald-800 border border-emerald-400/80 text-emerald-50 disabled:opacity-35 transition">
              转换同套其他部位 (10尘+2碎块)
            </button>
          </div>
        </div>
      </div>
    `;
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
      const stObj = spec.stances.find(s => s[0] === Game.mercAura) || spec.stances[0];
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
          charmDragMoved = false;
          return;
        }
        const altarBtn = (e.target as HTMLElement).closest('[data-goto-altar-create]') as HTMLElement | null;
        if (altarBtn) {
          const kind = (altarBtn.getAttribute('data-goto-altar-create') || 'charm_reroll_gc') as any;
          const tUid = altarBtn.getAttribute('data-altar-target-uid') || null;
          InventoryWorkspace.navigateToAltarCreation(kind, tUid);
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
        if ((e.target as HTMLInputElement).checked) {
          const conflict = this.placedCharms.filter((p: any) => p.col >= 8 && p.row < 2);
          for (const c of conflict) this.unequipCharmToReserve(c.charm.uid);
        }
        this.carriesCubeInBag = (e.target as HTMLInputElement).checked;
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

    // 工坊子视图 5 & 6 点击委托（含精华级底材升阶）
    document.getElementById('workshopContentArea').addEventListener('click', e => {
      const upgBtn = (e.target as HTMLElement).closest('[data-ws-upgrade-uid]');
      if (upgBtn) {
        const uid = upgBtn.getAttribute('data-ws-upgrade-uid');
        if (uid && typeof upgradeItemBaseToElite === 'function' && upgradeItemBaseToElite(uid)) {
          renderAll();
        }
        return;
      }
      if ((e.target as HTMLElement).closest('#btnCubeRollSockets')) {
        this.executeCubeSocketRoll();
      } else if ((e.target as HTMLElement).closest('#btnLarzukSocket')) {
        this.executeLarzukQuestSocket();
      } else if ((e.target as HTMLElement).closest('[data-craft-recipe]')) {
        this.executeExtendedCraftRecipe((e.target as HTMLElement).closest('[data-craft-recipe]')?.getAttribute('data-craft-recipe'));
      } else if ((e.target as HTMLElement).closest('[data-equip-crafted-uid]')) {
        const cUid = (e.target as HTMLElement).closest('[data-equip-crafted-uid]')?.getAttribute('data-equip-crafted-uid');
        const found = cUid ? findItemAnywhere(cUid) : null;
        if (found && found.loc !== 'equipped') {
          const rawSlot = BASES[found.item.baseId]?.slot || 'amulet';
          const targetSlot = rawSlot === 'ring'
            ? (!Game.equipped.ring ? 'ring' : (!Game.equipped.ring_2 ? 'ring_2' : 'ring'))
            : rawSlot;
          const chk = checkCanEquipToTarget(found.item, targetSlot);
          if (!chk.ok) {
            showToast(`未达穿戴门槛：需 Lv.${chk.req.reqLvl}${chk.req.reqStr ? ` · 力${chk.req.reqStr}` : ''}${chk.req.reqDex ? ` · 敏${chk.req.reqDex}` : ''}`, 'warn');
            return;
          }
          if (found.loc === 'stash') Game.stash.splice(found.idx, 1);
          else if (found.loc === 'bag') Game.bag.splice(found.idx, 1);
          if (Game.equipped[targetSlot]) returnReplacedGearToSafeContainer(Game.equipped[targetSlot]);
          Game.equipped[targetSlot] = found.item;
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
          showToast(`已穿戴手工橙装【${found.item.displayName}】！`, 'gold');
          renderAll();
        }
      } else if ((e.target as HTMLElement).closest('#btnCraftCasterAmulet')) {
        this.executeCraftCasterAmulet();
      } else if ((e.target as HTMLElement).closest('#btnCraftBloodGloves')) {
        this.executeCraftBloodGloves();
      } else if ((e.target as HTMLElement).closest('#btnCraftBloodRing')) {
        this.executeCraftBloodRing();
      } else if ((e.target as HTMLElement).closest('#btnCraftBloodBelt')) {
        this.executeCraftBloodBelt();
      } else if ((e.target as HTMLElement).closest('#btnConvertSetPiece')) {
        const sel = document.querySelector<HTMLSelectElement>('#selSetConvertSource');
        this.executeConvertDuplicateSetPiece(sel ? sel.value : '');
      } else if ((e.target as HTMLElement).closest('#btnEquipLastCraftedBlood') && this.lastCraftedBlood) {
        const found = findItemAnywhere(this.lastCraftedBlood.uid);
        if (found && found.loc !== 'equipped') {
          const rawBSlot = BASES[this.lastCraftedBlood.baseId]?.slot || 'belt_eq';
          const bSlot = rawBSlot === 'ring'
            ? (!Game.equipped.ring ? 'ring' : (!Game.equipped.ring_2 ? 'ring_2' : 'ring'))
            : rawBSlot;
          const chk = checkCanEquipToTarget(this.lastCraftedBlood, bSlot);
          if (!chk.ok) {
            showToast(chk.reason, 'warn');
            return;
          }
          if (found.loc === 'stash') Game.stash.splice(found.idx, 1);
          else if (found.loc === 'bag') Game.bag.splice(found.idx, 1);
          if (Game.equipped[bSlot]) returnReplacedGearToSafeContainer(Game.equipped[bSlot]);
          Game.equipped[bSlot] = this.lastCraftedBlood;
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
          showToast(`已穿戴鲜血手工橙装【${this.lastCraftedBlood.displayName}】！`, 'gold');
          renderAll();
        }
      } else if ((e.target as HTMLElement).closest('#btnEquipLastCraftedAmu') && this.lastCraftedAmulet) {
        const found = findItemAnywhere(this.lastCraftedAmulet.uid);
        if (found && found.loc !== 'equipped') {
          const chk = checkCanEquipToTarget(this.lastCraftedAmulet, 'amulet');
          if (!chk.ok) {
            showToast(chk.reason, 'warn');
            return;
          }
          if (found.loc === 'stash') Game.stash.splice(found.idx, 1);
          else if (found.loc === 'bag') Game.bag.splice(found.idx, 1);
          if (Game.equipped.amulet) returnReplacedGearToSafeContainer(Game.equipped.amulet);
          Game.equipped.amulet = this.lastCraftedAmulet;
          syncLiveVitalsToAggregatedCaps();
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
          showToast(`已穿戴手工橙链【${this.lastCraftedAmulet.displayName}】，25fps 施法档位已实时重算！`, 'gold');
          renderAll();
        }
      }
    });
  }
  });

  Object.assign(GheedGambleRuntime, {
  renderGambleWorkshop(area) {
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : { level: 85 };
    const clvl = sl ? (sl.level || 85) : 85;
    const gold = Game.drawer.materials.gold || 0;
    const hasDiscount = typeof Stage6Runtime !== 'undefined' && Stage6Runtime.hasPlacedGheedCharm();

    area.innerHTML = `
      <div class="space-y-3 text-xs">
        <div class="p-3.5 rounded-xl bg-stone-950 border border-yellow-600/50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="gothic-title text-base font-bold text-yellow-200">基德的荒野黑市赌博台 (Gheed's Gambling Emporium)</div>
            <p class="text-[11px] text-stone-400 mt-0.5">赌博产出等级严格遵循 <span class="mono-num text-amber-200">ilvl = 角色Lv.${clvl} ± 5</span>（4.8%直出暗金 · 6.7%绿装 · 44.5%四词缀亮金 · 赌出的高 ilvl 蓝项链可直接联动第6页手工橙链！）</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 mono-num">
            <label class="flex items-center gap-1.5 px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 cursor-pointer" title="开启后五连豪赌仅保留暗金、绿装与+技能极品亮金入库，普通蓝黄装现场自动拆解为粉尘并退还25%金币（仍正常捕获高ilvl蓝链供橙链熔铸）">
              <input type="checkbox" data-gheed-autosalv="1" ${this.autoSalvageTrash ? 'checked' : ''} class="rounded bg-stone-950 border-stone-600" />
              <span>自动拆解非极品蓝黄(返25%金+粉尘)</span>
            </label>
            ${hasDiscount ? '<span class="px-2 py-1 rounded bg-emerald-950 border border-emerald-500/60 text-emerald-200 font-semibold">★ 基德的财运生效 (-15%赌资)</span>' : '<span class="px-2 py-1 rounded bg-stone-900 border border-stone-800 text-stone-400">置入基德大板可享85折</span>'}
            <span class="px-3 py-1 rounded bg-amber-950/90 border border-yellow-500 text-yellow-200 font-bold text-sm">🪙 金库: ${gold.toLocaleString()}</span>
          </div>
        </div>

        <div class="p-3 rounded-xl bg-purple-950/35 border border-fuchsia-500/50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-bold text-fuchsia-200 text-xs">🔮 卓格南的秘法直供柜台 · 传送聚气橡木杖 (33/33 聚气 · 需Lv.18)</div>
            <p class="text-[11px] text-purple-200/80 mt-0.5">承袭经典普通第三章刷商店传送杖神技：尚未集齐《谜团》的物理/召唤开荒号，购入后在行囊点击<strong>「装备到副手 II 栏」</strong>即可解锁地图越层折跃、斩首跳小怪与 Gambit 自动 TP 救随从（回营地自动充能）！</p>
          </div>
          <button type="button" data-buy-tele-staff="1" class="px-3 py-1.5 rounded bg-purple-900/90 hover:bg-purple-800 border border-fuchsia-400/80 text-fuchsia-100 font-bold mono-num shrink-0">
            ✦ 6,500金 直购聚气传送杖
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          ${this.STOCK.map(st => {
            const c1 = this.getSingleCost(st, clvl);
            const c5 = c1 * 5;
            return `
              <div class="p-3 rounded-xl bg-stone-900/90 border border-stone-800 flex flex-col justify-between space-y-2.5">
                <div>
                  <div class="font-bold text-amber-100 text-sm">❓ ${st.name}</div>
                  <p class="text-[11px] text-stone-400 mt-1 leading-relaxed">${st.desc}</p>
                </div>
                <div class="flex items-center justify-between gap-1.5 pt-2 border-t border-stone-800 mono-num">
                  <button type="button" data-gheed-buy="${st.id}" data-gheed-cnt="1" class="flex-1 py-1.5 px-2 rounded bg-amber-900/80 hover:bg-amber-800 border border-amber-500/60 text-amber-100 font-semibold">
                    盲赌1件 (${c1.toLocaleString()})
                  </button>
                  <button type="button" data-gheed-buy="${st.id}" data-gheed-cnt="5" class="py-1.5 px-2.5 rounded bg-yellow-950 hover:bg-yellow-900 border border-yellow-500/70 text-yellow-200 font-bold">
                    五连 (${c5.toLocaleString()})
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="p-3 rounded-xl bg-black/70 border border-stone-800 space-y-2">
          <div class="flex items-center justify-between text-[11px] text-stone-400">
            <span class="font-semibold text-stone-200">最近赌博揭晓记录（点击直接跳转行囊检视/穿戴）：</span>
            ${this.lastBlueAmuletIlvl ? `<span class="q-crafted font-semibold mono-num">★ 已捕获赌博蓝项链 ilvl ${this.lastBlueAmuletIlvl}（可切至【6. 橙色手工施法项链】熔铸！）</span>` : ''}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            ${this.lastGambledItems.length === 0
              ? '<div class="col-span-3 py-3 text-center text-stone-500">尚未下注 — 选择上方任意神秘部位一试手气！</div>'
              : this.lastGambledItems.map(it => `
                  <button type="button" data-gheed-inspect="${it.uid}" class="text-left p-2 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 transition">
                    <div class="font-bold truncate ${qualityCssClass(it)}">${it.displayName}</div>
                    <div class="text-[10px] text-stone-400 mono-num mt-0.5">ilvl ${it.ilvl} · ${(it.modifiers || []).slice(0, 2).map(m => formatStatLine(m.stat, m.value)).join(' / ') || '魔法底材'}</div>
                  </button>
                `).join('')}
          </div>
        </div>
      </div>
    `;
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

  renderEnemyAffixRowHtml(e) {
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

  renderPandemoniumWorkshop(area) {
    const canMini = this.keys.terror >= 1 && this.keys.hate >= 1 && this.keys.destruction >= 1;
    const canUber = this.organs.horn >= 1 && this.organs.eye >= 1 && this.organs.brain >= 1;
    const eqTorch = Stage6Runtime.placedCharms.find(p => p.charm.uniqueGroup === 'torch')?.charm;
    const eqAnni = Stage6Runtime.placedCharms.find(p => p.charm.uniqueGroup === 'anni')?.charm;

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <!-- 左：次级红门三钥 -> 三魔神器官 -> 混沌崔斯特瑞姆 -->
        <div class="lg:col-span-7 p-4 rounded-xl bg-gradient-to-b from-red-950/45 to-stone-950 border border-red-600/60 space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-red-900/60 pb-2">
            <span class="gothic-title text-base font-bold text-red-200">红门三魔神终局事件链 (Pandemonium Event · Uber Tristram)</span>
            <span class="mono-num text-[11px] text-amber-300">已讨伐红门: ${this.ubersSlain} 次 · 地表魔君: ${this.dcloneSlain} 次</span>
          </div>

          <div class="grid grid-cols-3 gap-2 mono-num text-center">
            <div class="p-2.5 rounded-lg bg-black/70 border border-rose-800/60">
              <div class="text-[11px] text-stone-400">恐惧之钥 (D1-5)</div>
              <div class="text-base font-bold text-rose-300 mt-0.5">${this.keys.terror}</div>
            </div>
            <div class="p-2.5 rounded-lg bg-black/70 border border-rose-800/60">
              <div class="text-[11px] text-stone-400">憎恨之钥 (D6-10)</div>
              <div class="text-base font-bold text-rose-300 mt-0.5">${this.keys.hate}</div>
            </div>
            <div class="p-2.5 rounded-lg bg-black/70 border border-rose-800/60">
              <div class="text-[11px] text-stone-400">毁灭之钥 (D11-15)</div>
              <div class="text-base font-bold text-rose-300 mt-0.5">${this.keys.destruction}</div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-stone-900/90 border border-stone-800">
            <div class="text-[11px] text-stone-300">
              <div>第一步：三钥合成为次级红门（同轮不重复开启主母之巢 / 遗忘沙丘 / 痛苦熔炉）</div>
              <div class="text-stone-400 mono-num mt-0.5">本轮已开: ${this.openedMiniPortals.length}/3 扇 · 缺钥匙也可点击右侧用 15 粉尘快速凝练补齐一套三钥</div>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" id="btnForgeKeySet" class="px-2.5 py-1.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 font-semibold">
                15粉尘凝练三钥
              </button>
              <button type="button" id="btnOpenMiniUber" class="px-3 py-1.5 rounded font-bold ${canMini ? 'bg-rose-800 hover:bg-rose-700 border border-rose-400 text-white' : 'bg-stone-800 text-stone-500 border border-stone-700'}">
                开启次级红门 (夺取器官)
              </button>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2 mono-num text-center">
            <div class="p-2.5 rounded-lg bg-black/70 border border-orange-700/60">
              <div class="text-[11px] text-stone-400">恐惧魔君之角</div>
              <div class="text-base font-bold text-orange-300 mt-0.5">${this.organs.horn}</div>
            </div>
            <div class="p-2.5 rounded-lg bg-black/70 border border-orange-700/60">
              <div class="text-[11px] text-stone-400">巴尔之眼</div>
              <div class="text-base font-bold text-orange-300 mt-0.5">${this.organs.eye}</div>
            </div>
            <div class="p-2.5 rounded-lg bg-black/70 border border-orange-700/60">
              <div class="text-[11px] text-stone-400">墨菲斯托之脑</div>
              <div class="text-base font-bold text-orange-300 mt-0.5">${this.organs.brain}</div>
            </div>
          </div>

          <button type="button" id="btnOpenUberTristram" class="w-full py-2.5 rounded-lg font-bold ${canUber ? 'bg-gradient-to-r from-red-800 to-orange-700 hover:from-red-700 hover:to-orange-600 border border-amber-300 text-white shadow-lg' : 'bg-stone-900 border border-stone-700 text-stone-400'} transition">
            熔炼三魔神器官 · 撕裂【混沌崔斯特瑞姆】终极红门（迎战 Lv.20 信念墨菲斯托 · 必掉 1×2 地狱火炬）
          </button>
        </div>

        <!-- 右：世界事件地表裂隙魔君 + 火炬/毁灭唯一护身符以旧换新对比 -->
        <div class="lg:col-span-5 p-4 rounded-xl bg-stone-950 border border-purple-700/60 flex flex-col justify-between space-y-3">
          <div class="space-y-2.5">
            <div class="flex items-center justify-between border-b border-stone-800 pb-2">
              <span class="gothic-title text-sm font-bold text-purple-200">世界事件 · 地表裂隙恐惧魔君 (World Event)</span>
              <span class="mono-num text-purple-300 font-bold">${this.worldEventPct}% / 100%</span>
            </div>
            <div class="h-2.5 rounded bg-black overflow-hidden border border-stone-800">
              <div class="h-full bg-gradient-to-r from-purple-700 to-amber-500" style="width:${this.worldEventPct}%"></div>
            </div>
            <p class="text-[11px] text-stone-300">地狱 Lv.85+ 精英极低速积累裂隙共鸣（<strong>绝不在挂机中自动乱入刷屏</strong>）；满 100% 后可投入 <span class="q-corrupt font-bold">5 枚世界石碎片</span> 召唤，未满时需献祭 <span class="q-corrupt font-bold">16 世界石碎片 + 3 永恒余烬</span>（首杀或售出【乔丹之石】100% 必掉 1×1【毁灭小护身符】，常规复刷掉率 28%）！</p>
            <button type="button" id="btnSummonDCloneNow" class="w-full py-2 rounded-lg font-bold bg-purple-900/90 hover:bg-purple-800 border border-purple-400/70 text-purple-50 transition">
              ${(this.worldEventPct || 0) >= 100 ? '🔥 共鸣已满 100% + 献祭 5 枚世界石碎片 · 召唤地表裂隙魔君！' : '献祭 16 世界石碎片 + 3 永恒余烬 · 强行召唤地表裂隙魔君！'}
            </button>
          </div>

          <div class="p-3 rounded-lg bg-black/70 border border-stone-800 space-y-1.5 text-[11px] mono-num">
            <div class="font-bold text-amber-200">当前 10×4 背包生效唯一圣物护身符检视（备用匣点击原位以旧换新）：</div>
            <div>· 1×2 地狱火炬：${eqTorch ? `<span class="q-crafted font-bold">${eqTorch.name}</span>` : '<span class="text-stone-500">未放置</span>'}</div>
            <div>· 1×1 毁灭小符：${eqAnni ? `<span class="q-fused font-bold">${eqAnni.name}</span>` : '<span class="text-stone-500">未放置</span>'}</div>
            <div>· 1×1 夺魂圣匣：${(() => { const eqR = Stage6Runtime.placedCharms.find(p => p.charm && p.charm.uniqueGroup === 'reaper')?.charm; return eqR ? `<span class="text-cyan-300 font-bold">${eqR.name}</span>` : '<span class="text-stone-500">未放置 (绝望III巅峰王掉落)</span>'; })()}</div>
            ${this.lastDroppedTorch ? `<div class="text-orange-300">★ 最新红门斩获：${this.lastDroppedTorch.name}</div>` : ''}
            ${this.lastDroppedAnni ? `<div class="text-purple-300">★ 最新地表斩获：${this.lastDroppedAnni.name}</div>` : ''}
            ${this.lastDroppedReaperCharm ? `<div class="text-cyan-300">★ 最新绝望巅峰斩获：${this.lastDroppedReaperCharm.name}</div>` : ''}
          </div>
        </div>

        <!-- v68 新增：地狱绝望深渊 III (WT3) 专属巅峰首领【堕天死神·马萨伊尔 (Lv.115)】与限定圣物圣殿 -->
        <div class="lg:col-span-12 p-4 rounded-xl bg-gradient-to-r from-[#091318] via-[#0e151d] to-[#140e1a] border border-cyan-500/70 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/60 pb-2">
            <div>
              <span class="gothic-title text-sm font-bold text-cyan-200">💀 地狱【绝望深渊 III (WT3)】专属巅峰圣殿 · 堕天死神马萨伊尔 (Lv.115)</span>
              <span class="ml-2 px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-950 border border-cyan-400/70 text-cyan-200 mono-num">绝望III限定 · 保底 2~3 LP</span>
            </div>
            <div class="mono-num text-xs flex items-center gap-3">
              <span class="text-cyan-300 font-bold">绝望死神印记: ${this.despairSigils || 0} 枚</span>
              <span class="text-amber-300">已斩杀死神: ${this.pinnacleSlain || 0} 次</span>
            </div>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 text-[11px] leading-relaxed">
            <div class="lg:col-span-7 text-stone-300 space-y-1">
              <p>· <strong>开启条件</strong>：角色处于 <strong>地狱难度 · 绝望深渊 III (WT3)</strong> 誓约下，消耗 <strong>1 枚【绝望死神印记】</strong>（WT3 击败巴尔 100% 必掉、其他幕首领 42%、四词缀双精英 3.2% 掉落；无印记时可代付 <strong>3 世界之石碎片 + 1 永恒余烬</strong>）。</p>
              <p>· <strong>巅峰机制压迫</strong>：Lv.115 马萨伊尔携左右双翼【夺魂冥卫】同屏降临，常驻 <strong>-145% 夺魂抗性剥离</strong> 与 <strong>3.2%/s 灵魂虹吸自愈</strong>（需撕裂伤口/剧毒锁死断疗），血量降至 50% 时触发 <strong>【死神二阶段·终焉夺魂黑雾】</strong>！</p>
            </div>
            <div class="lg:col-span-5 p-2.5 rounded-lg bg-black/65 border border-cyan-800/60 mono-num space-y-1 text-cyan-100">
              <div class="font-bold text-cyan-300">★ 每次讨伐 100% 必掉双限定圣物（常规地图与赌博绝不产出）：</div>
              <div>① 唯一 1×1 巅峰护符：<strong>【马萨伊尔的夺魂圣匣】</strong>(+1~2全技/+14~20全抗/+20~35%ED)</div>
              <div>② 绝望限定暗金(3选1·优先未收集·保底2~3LP)：<strong>【夺魂冥镰】/【星骸创世冕】/【奈非天原罪破界戒】</strong></div>
            </div>
          </div>
          ${(() => {
            const pinChk = this.canOpenWt3PinnacleBoss();
            return `<button type="button" id="btnOpenWt3PinnacleBoss" class="w-full py-2.5 rounded-lg font-bold ${pinChk.ok ? 'bg-gradient-to-r from-cyan-900 via-sky-800 to-indigo-900 hover:from-cyan-800 hover:to-indigo-800 border border-cyan-300 text-cyan-50 shadow-lg' : 'bg-stone-900 border border-stone-800 text-stone-400'} transition">
              ${pinChk.ok
                ? (pinChk.useSigil ? '💀 献祭 1 枚【绝望死神印记】· 撕裂混沌要塞迎战 Lv.115【堕天死神·马萨伊尔】！' : '💀 代付 3 世界之石碎片 + 1 永恒余烬 · 立即迎战 Lv.115【堕天死神·马萨伊尔】！')
                : `🔒 尚未满足绝望巅峰开启条件（${pinChk.reason}）`}
            </button>`;
          })()}
        </div>

        <!-- 下左：通关巴尔专属牧场【🐄 秘密奶牛关 (Moo Moo Farm)】 -->
        <div class="lg:col-span-6 p-4 rounded-xl bg-stone-950 border border-amber-600/60 flex flex-col justify-between space-y-3">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between border-b border-stone-800 pb-2">
              <span class="gothic-title text-sm font-bold text-amber-200">🐄 秘密奶牛关 · 哞哞寻材牧场 (Moo Moo Farm)</span>
              <span class="mono-num text-[11px] text-amber-300">已荡平牧场: ${this.cowsCleared || 0} 次</span>
            </div>
            <p class="text-[11px] text-stone-300 leading-relaxed">通关当前难度 <strong>D15 毁灭之王·巴尔</strong> 后解锁：在罗格营地用【维特之脚 + 回城之书 (15,000金)】撕开红色传送门，连续迎战 <strong>5 波双倍密度长戟狂牛 (6头/波) 与末波【牛魔王】</strong>——专为高概率刷取 <strong>3~4孔执政官甲、4孔君主盾、无形巨长斧、高号符文与彩虹刻面宝珠</strong> 打造！</p>
          </div>
          <button type="button" id="btnOpenSecretCowLevel" class="w-full py-2.5 rounded-lg font-bold ${this.canOpenSecretCowLevel() ? 'bg-red-900/90 hover:bg-red-800 border border-amber-400/80 text-amber-100' : 'bg-stone-900 border border-stone-800 text-stone-500'} transition">
            ${this.canOpenSecretCowLevel() ? '🐄 投入 15,000 金币 (维特之脚+回城书) · 立即开启秘密奶牛关！' : '🔒 需先击败当前难度 D15 巴尔解锁秘密奶牛关'}
          </button>
        </div>

        <!-- 下右：地狱四魔王精华与【赦免徽章 (Token of Absolution)】正统洗点熔铸 -->
        <div class="lg:col-span-6 p-4 rounded-xl bg-stone-950 border border-sky-600/50 flex flex-col justify-between space-y-3">
          <div class="space-y-2">
            <div class="flex items-center justify-between border-b border-stone-800 pb-2">
              <span class="gothic-title text-sm font-bold text-sky-200">✦ 四魔王精华 · 熔铸【赦免徽章】终局洗点</span>
              <span class="mono-num text-xs font-bold text-amber-300">持有徽章: ${this.absolutionTokens || 0} 枚</span>
            </div>
            <div class="grid grid-cols-4 gap-1.5 mono-num text-center text-[11px]">
              <div class="p-2 rounded bg-black/70 border border-sky-800/60"><div class="text-sky-300">扭曲(安姐)</div><div class="text-sm font-bold mt-0.5">${this.essences?.twisted || 0}</div></div>
              <div class="p-2 rounded bg-black/70 border border-yellow-800/60"><div class="text-yellow-300">充能(墨菲)</div><div class="text-sm font-bold mt-0.5">${this.essences?.charged || 0}</div></div>
              <div class="p-2 rounded bg-black/70 border border-red-800/60"><div class="text-red-300">燃烧(恐惧)</div><div class="text-sm font-bold mt-0.5">${this.essences?.burning || 0}</div></div>
              <div class="p-2 rounded bg-black/70 border border-emerald-800/60"><div class="text-emerald-300">腐败(巴尔)</div><div class="text-sm font-bold mt-0.5">${this.essences?.festering || 0}</div></div>
            </div>
            <p class="text-[11px] text-stone-400">地狱难度各幕守关首领高概率掉落对应精华（恐怖地带必掉）；集齐四色精华即可合成【赦免徽章】，在角色面板 [C] 无限重塑属性与 65/35 专精加点！</p>
          </div>
          <button type="button" id="btnCubeAbsolutionToken" class="w-full py-2.5 rounded-lg font-bold ${((this.essences?.twisted||0)>=1 && (this.essences?.charged||0)>=1 && (this.essences?.burning||0)>=1 && (this.essences?.festering||0)>=1) ? 'bg-sky-900/90 hover:bg-sky-800 border border-sky-400 text-sky-50' : 'bg-stone-900 border border-stone-800 text-stone-500'} transition">
            ✦ 四色精华合一 · 熔铸【赦免徽章 (Token of Absolution)】
          </button>
        </div>
      </div>
    `;
  },

  bindStage7Events() {
    this.initStage7();
    document.getElementById('workshopContentArea').addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('#btnOpenMiniUber')) {
        this.openNextMiniUberPortal();
      } else if ((e.target as HTMLElement).closest('#btnOpenUberTristram')) {
        this.openUberTristramPortal();
      } else if ((e.target as HTMLElement).closest('#btnSummonDCloneNow')) {
        this.triggerWorldEventDiabloClone(true);
      } else if ((e.target as HTMLElement).closest('#btnOpenWt3PinnacleBoss')) {
        this.openWt3PinnacleBoss();
      } else if ((e.target as HTMLElement).closest('#btnOpenSecretCowLevel')) {
        this.openSecretCowLevel();
      } else if ((e.target as HTMLElement).closest('#btnCubeAbsolutionToken')) {
        this.cubeTokenOfAbsolution();
      } else if ((e.target as HTMLElement).closest('#btnForgeKeySet')) {
        if ((Game.drawer.materials.arcane_dust || 0) < 15) {
          showToast('奥术粉尘不足 15 点，无法快速凝练红门三钥', 'error');
          return;
        }
        Game.drawer.materials.arcane_dust -= 15;
        this.keys.terror += 1;
        this.keys.hate += 1;
        this.keys.destruction += 1;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
        SoundFx.runeDrop();
        showToast('已凝练【恐惧 + 憎恨 + 毁灭之钥】各 1 把，可立即开启次级红门！', 'gold');
        renderAll();
      }
    });
  }
  });

  Object.assign(Stage8Runtime, {
  renderOfflineModalContent() {
    const body = document.getElementById('offlineModalBody');
    if (!body || typeof ChronicleRuntime === 'undefined') return;
    const tm = this.getClockTelemetry();

    body.innerHTML = `
      <!-- 1. Web Worker 防后台节流时钟实时遥测 -->
      <div class="p-3 rounded-lg bg-stone-950 border border-sky-800/60 flex flex-wrap items-center justify-between gap-2 mono-num text-[11px]">
        <div>
          <span class="font-bold text-sky-300">● 独立时钟源：${this.driverKind === 'web_worker' ? 'Dedicated Web Worker 线程 (防切后台节流)' : '主线程单调补偿定时器'}</span>
          <span class="text-stone-400 ml-2">螺旋死亡熔断阈值: 3,000ms (75帧)</span>
        </div>
        <div class="text-amber-200">实测 ${tm.tps} Ticks/s · 抖动 ±${tm.jitter}ms · 后台追帧 ${tm.catchUpCount} 次</div>
      </div>

      <!-- 2. 多存档槽驻守农场派遣配置 -->
      <div class="space-y-2">
        <div class="font-bold text-amber-200">各角色存档槽后台并行驻守农场指派（可随时切换路线）：</div>
        ${ChronicleRuntime.slots.map((sl, idx) => {
          const curRoute = this.ensureSlotDefaultRoute(sl);
          const ev = this.evaluateSlotForRoute(sl, false);
          const safeBadge = sl.isFallenHardcore
            ? '<span class="px-1.5 py-0.5 rounded bg-red-950 text-red-300">已封存英灵殿</span>'
            : (ev.survivalScore >= 0.78
                ? `<span class="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-600/60 text-emerald-300">生存稳健 (${ev.survivalScore})</span>`
                : `<span class="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/70 text-amber-200">${sl.realm === 'hardcore' ? '越级·触发HC自动回城保护' : '越级·含跑尸耗时惩罚'} (${ev.survivalScore})</span>`);
          return `
            <div class="p-2.5 rounded-lg bg-stone-900/90 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
              <div class="space-y-0.5">
                <div class="flex items-center gap-1.5">
                  <span class="font-bold ${sl.realm === 'hardcore' ? 'text-red-300' : 'text-emerald-300'}">#${idx + 1} [${sl.realm === 'hardcore' ? 'HC' : 'SC'}] ${sl.heroName}</span>
                  <span class="text-[#dfc382]">${getDualClassTitle(sl.primaryMastery, sl.secondaryMastery)}</span>
                  ${safeBadge}
                </div>
                <div class="text-[11px] text-stone-400 mono-num">测算 ${ev.estDps.toLocaleString()} DPS · ${ev.effTtk}s/波${ev.horkMult > 1 ? ` · <span class="text-amber-300">苦修挖尸双抽 ×${ev.horkMult}</span>` : ''}</div>
              </div>
              <select data-slot-route="${sl.slotId}" ${sl.isFallenHardcore ? 'disabled' : ''} class="slot-route-select rounded bg-black border border-stone-700 px-2 py-1 text-[11px] text-amber-100 focus:outline-none focus:border-amber-500">
                ${Object.values<{ id: string; name: string }>(this.FARM_ROUTES).map(r => `<option value="${r.id}" ${r.id === curRoute ? 'selected' : ''}>${r.name}</option>`).join('')}
              </select>
            </div>
          `;
        }).join('')}
      </div>

      <!-- 2.5 真实离线挂机可领取时长账本（严格按真实离线流逝时间核销，杜绝重复刷奖） -->
      ${(() => {
        const unclaimedSec = typeof ChronicleRuntime.getUnclaimedOfflineSeconds === 'function' ? ChronicleRuntime.getUnclaimedOfflineSeconds() : 0;
        const fmtUnclaimed = unclaimedSec >= 3600
          ? `${Math.floor(unclaimedSec / 3600)}小时${Math.floor((unclaimedSec % 3600) / 60)}分${unclaimedSec % 60}秒`
          : (unclaimedSec >= 60 ? `${Math.floor(unclaimedSec / 60)}分${unclaimedSec % 60}秒` : `${unclaimedSec}秒`);
        return `
          <div class="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/60 flex flex-wrap items-center justify-between gap-2 text-xs mono-num">
            <div>
              <span class="font-bold text-emerald-200">⏳ 待结算真实离线挂机时长：</span>
              <strong class="text-amber-300">${fmtUnclaimed}</strong>
              <span class="text-[11px] text-stone-400 ml-1.5">（关闭页面或切后台自动累计，单次最高累计 ${getGrailBonuses().maxOfflineHrs || 12}h）</span>
            </div>
            <button type="button" id="btnClaimRealOffline" ${unclaimedSec < 5 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg font-bold bg-emerald-800 hover:bg-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed border border-emerald-400/80 text-emerald-50 transition">
              🎁 领取真实离线收益
            </button>
          </div>
        `;
      })()}

      <!-- 3. 纯沙盒无损收益预演与专家熔断压测（只读测算 · 不写入正式存档） -->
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

      <!-- 4. 最新一次结算/预演回执 -->
      ${this.lastReportHtml || '<div class="p-3 rounded bg-black/50 border border-stone-800 text-center text-stone-400">真实离线收益请点击上方「🎁 领取真实离线收益」；下方三枚沙盒按钮可随时无损测算构筑挂机期望</div>'}
    `;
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
      const slot = ChronicleRuntime.slots.find(s => s.slotId === sid);
      if (slot) {
        slot.assignedRouteId = sel.value;
        ChronicleRuntime.flushToIdb(true);
        showToast(`已将【${slot.heroName}】后台驻守路线切换至：${this.FARM_ROUTES[sel.value].name.split(' · ')[0]}`, 'info');
        this.renderOfflineModalContent();
      }
    });

    modalBody.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('#btnClaimRealOffline')) {
        this.claimRealOfflineRewards();
        this.renderOfflineModalContent();
      } else if ((e.target as HTMLElement).closest('#btnRunParallel2h')) {
        this.executeParallelMonteCarlo(2 * 3600, false, false);
      } else if ((e.target as HTMLElement).closest('#btnRunParallel8h')) {
        this.executeParallelMonteCarlo(8 * 3600, false, false);
      } else if ((e.target as HTMLElement).closest('#btnRunHcBailoutTest')) {
        this.executeParallelMonteCarlo(12 * 3600, false, true);
      }
    });

    // 监听浏览器/移动端 WebView 前后台切换与锁屏：切后台立即原子落盘防杀进程丢档，回前台通过统一离线账本单次核销离线收益
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now());
          ChronicleRuntime.flushToIdb(true);
        }
      } else {
        if (typeof SoundFx !== 'undefined' && SoundFx.enabled && SoundFx.ctx && SoundFx.ctx.state === 'suspended') {
          SoundFx.ctx.resume().catch(() => {});
        }
        this.lastPulseMs = performance.now();
        if (!Game.paused && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now());
          if (ChronicleRuntime.getUnclaimedOfflineSeconds() >= 5) {
            this.catchUpCount += 1;
            this.claimRealOfflineRewards();
          }
        }
      }
    });
    window.addEventListener('pagehide', () => {
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.flushToIdb(true);
      }
    });
  }
  });
}

export const Stage9Runtime: any = {
  drawerOpen: false,

  toggleDrawer(forceState = null) {
    this.drawerOpen = forceState !== null ? Boolean(forceState) : !this.drawerOpen;
    const drawer = document.getElementById('tacticalQuickDrawer');
    const btn = document.getElementById('btnToggleTacticalDrawer');
    if (drawer) drawer.classList.toggle('hidden', !this.drawerOpen);
    if (btn) btn.textContent = this.drawerOpen ? '战术抽屉 ▼' : '战术抽屉 ▲';
    if (this.drawerOpen) this.renderDrawerBranches();
  },

  renderDrawerBranches() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    const curr = ChronicleRuntime.getCurrentDagNode();
    const badge = document.getElementById('drawerNodeBadge');
    if (badge && curr) badge.textContent = `D${curr.depth}/15 · ${curr.name}`;
    const box = document.getElementById('drawerNextBranchesBox');
    if (!box || !curr) return;
    const nextNodes = (curr.nextNodeIds || []).map(id => sl.dagNodes.find(n => n.nodeId === id)).filter(Boolean);
    if (nextNodes.length === 0) {
      box.innerHTML = `<button type="button" data-drawer-extract="1" class="px-2.5 py-1.5 rounded bg-emerald-900 hover:bg-emerald-800 border border-emerald-400 text-emerald-100 font-bold">已通关D15 · 一键完美入库重置</button>`;
      return;
    }
    box.innerHTML = nextNodes.map(n => `
      <button type="button" data-drawer-next="${n.nodeId}" class="px-2.5 py-1.5 rounded bg-amber-950/85 hover:bg-amber-900 border border-amber-600/60 text-amber-100 font-semibold">
        推进 D${n.depth} · ${n.name}
      </button>
    `).join('');
  },

  syncDockActiveTab(tabId) {
    document.querySelectorAll('.dock-tab-btn').forEach(b => {
      const wasHidden = b.classList.contains('hidden');
      const t = b.getAttribute('data-dock-tab');
      const act = t === tabId;
      b.className = (act
        ? 'dock-tab-btn px-2.5 py-1 rounded bg-amber-900/60 text-amber-200 border border-amber-600/60 font-semibold'
        : 'dock-tab-btn px-2.5 py-1 rounded bg-stone-900 border border-stone-800 ' + (t === 'codex' ? 'text-[#d6be8a]' : 'text-stone-300')) + (wasHidden && !act ? ' hidden' : '');
    });
  },

  updateDockVitals() {
    const c = Game.combat;
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const mDef = (sl && typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[sl.primaryMastery]) ? MASTERY_DEFS[sl.primaryMastery] : null;
    const mSpec = getActiveMercSpec();
    const rawHeroName = sl && sl.heroName ? sl.heroName : (mDef ? mDef.short : '先驱');
    const shortHero = rawHeroName.length > 6 ? rawHeroName.slice(0, 6) : rawHeroName;
    const hLbl = document.getElementById('dockHeroLabel');
    const mLbl = document.getElementById('dockMercLabel');
    const hWrap = document.getElementById('dockHeroWrap');
    const mWrap = document.getElementById('dockMercWrap');
    const dockFeedBtn = document.getElementById('btnDockFeedMerc');
    const beltFeedBtn = document.getElementById('btnFeedMerc');
    if (hLbl) hLbl.textContent = mDef && !rawHeroName.includes(mDef.short) && rawHeroName.length <= 4 ? `${shortHero}·${mDef.short}` : shortHero;
    if (hWrap && sl) hWrap.title = `${sl.heroName} [${mDef ? mDef.name : sl.primaryMastery}] Lv.${sl.level || 1}`;
    if (mLbl) mLbl.textContent = mSpec.shortTab;
    if (mWrap) mWrap.title = `${mSpec.name} (${mSpec.roleTag})`;
    const buyCostDock = getMercBuybackCost(sl?.level || 1);
    if (dockFeedBtn) {
      if (c.merc.hp <= 0) {
        dockFeedBtn.textContent = '🪙买活';
        dockFeedBtn.className = 'px-2 py-1 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 font-bold';
        dockFeedBtn.title = `快捷键 4：花费 ${buyCostDock.toLocaleString()} 金币立即买活【${mSpec.name}】`;
      } else {
        dockFeedBtn.textContent = `${mSpec.shortTab}[4]`;
        dockFeedBtn.className = 'ruin-btn px-2 py-1';
        dockFeedBtn.title = `快捷键 4：给【${mSpec.name}】喂药`;
      }
    }
    if (beltFeedBtn) {
      if (c.merc.hp <= 0) {
        beltFeedBtn.textContent = '🪙 买活[4]';
        beltFeedBtn.className = 'px-2 py-1 rounded bg-amber-800/90 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold transition';
        beltFeedBtn.title = `快捷键 4：花费 ${buyCostDock.toLocaleString()} 金币立即买活【${mSpec.name}】`;
      } else {
        beltFeedBtn.textContent = `喂${mSpec.shortTab}`;
        beltFeedBtn.className = 'px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/50 text-amber-200 text-[11px] transition';
        beltFeedBtn.title = `快捷键 4：给【${mSpec.name}】喂药`;
      }
    }
    const fpTitle = document.getElementById('friendlyPanelHeaderTitle');
    if (fpTitle) {
      const heroDisp = sl && sl.heroName ? sl.heroName : (mDef ? mDef.name : '先驱');
      const mercTitle = mSpec.name.split('·')[0] || mSpec.shortTab;
      fpTitle.textContent = `${heroDisp} 与 ${mercTitle}（25fps 帧进度）`;
    }
    const hEl = document.getElementById('dockHeroHpPct');
    const mEl = document.getElementById('dockMercHpPct');
    if (hEl) hEl.textContent = `${Math.max(0, Math.round((c.hero.hp / Math.max(1, c.hero.maxHp)) * 100))}%`;
    if (mEl) mEl.textContent = c.merc.hp > 0 ? `${Math.max(0, Math.round((c.merc.hp / Math.max(1, c.merc.maxHp)) * 100))}%` : '重整中';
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
    document.getElementById('tacticalQuickDrawer').addEventListener('click', e => {
      const nextBtn = (e.target as HTMLElement).closest('[data-drawer-next]');
      if (nextBtn && typeof ChronicleRuntime !== 'undefined') {
        ChronicleRuntime.advanceToDagNode(nextBtn.getAttribute('data-drawer-next'));
        this.renderDrawerBranches();
        return;
      }
      if ((e.target as HTMLElement).closest('[data-drawer-extract]') && typeof ChronicleRuntime !== 'undefined') {
        ChronicleRuntime.extractAtWaypointOrCamp();
        this.renderDrawerBranches();
        return;
      }
      if ((e.target as HTMLElement).closest('#btnDrawerRefill')) {
        Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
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
      if (e.ctrlKey || e.metaKey) return;
      const isOpenEl = (id) => {
        const el = document.getElementById(id);
        return Boolean(el && !el.classList.contains('hidden'));
      };

      // 1. 最高优先级 Esc：按 Z 轴由顶向下逐层关闭当前开启的模态框或抽屉（绝不触发分解或提交）
      if (e.key === 'Escape') {
        if (isOpenEl('clearStashConfirmModal')) {
          e.preventDefault();
          document.getElementById('clearStashConfirmModal')!.classList.add('hidden');
          InventoryWorkspace.restoreOverlayFocus();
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
        if (isOpenEl('compactMercQuickDrawer')) {
          e.preventDefault();
          document.getElementById('compactMercQuickDrawer').classList.add('hidden');
          return;
        }
        if (Game.activeTab === 'codex') {
          e.preventDefault();
          switchMainTab('battle');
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
      if (InventoryWorkspace.hasBlockingModalOpen()) return;

      // 开发者看门狗 [~] 全局随时可唤醒/收起
      if (e.key === '`' || e.key === '~' || e.code === 'Backquote') {
        e.preventDefault();
        closeTopHeaderDrawers();
        if (typeof HoradricDevInspector !== 'undefined') HoradricDevInspector.toggleModal();
        return;
      }

      // 若二级功能模态框处于打开态，拦截后台战斗与切页热键防穿透误触
      if (isOpenEl('clearStashConfirmModal') || isOpenEl('renameHeroModal') || isOpenEl('devInspectorModal') || isOpenEl('newSlotModal') || isOpenEl('archiveManagerModal') || isOpenEl('offlineModal')) {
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
            const tabs = { '1': 'battle', '2': 'inventory', '3': 'workshop', '4': 'gambit', '5': 'grail' };
            if (tabs[e.key]) {
              e.preventDefault();
              if (typeof SanctuaryBuildAndCodex !== 'undefined') SanctuaryBuildAndCodex.closeCampfireHall();
              switchMainTab(tabs[e.key]);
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
        const tabs = { '1': 'battle', '2': 'inventory', '3': 'workshop', '3_num': 'workshop', '4': 'gambit', '5': 'grail' };
        if (tabs[e.key]) {
          e.preventDefault();
          switchMainTab(tabs[e.key]);
        }
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        document.getElementById('btnTogglePause').click();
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
