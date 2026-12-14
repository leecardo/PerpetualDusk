/**
 * Layer 4 Inventory, Shared Stash, Charms & Materials Workspace Controller
 * (`src/ui-shell/controllers/inventoryWorkspaceController.ts`)
 *
 * Implements `docs/11_INVENTORY_REFACTOR.md` P0 + P1 + P2 UI state, unified inspector,
 * per-container filter/view/scroll session persistence, batch preview modal wiring,
 * multi-select mode, ring/dual-wield slot picker, craftable runeword confirmation,
 * and 4-creation Altar migration with target preselection & return restoration.
 */
import {
  Game,
  BASES,
  RUNES,
  RUNE_MAP,
  RUNEWORDS,
  HORADRIC_JEWELS,
  JEWEL_MAP,
  SET_FAMILIES,
  SET_ITEMS,
  MERC_ARCHETYPES,
  INV_SORT_MODES,
  AFFIX_HUNT_DEFS,
  ChronicleRuntime,
  Stage6Runtime,
  Stage7Runtime,
  formatStatLine,
  formatAllowedClassesLabel,
  getItemAllowedClasses,
  getItemSlotCategoryMeta,
  getUsedSocketCount,
  isItemIndestructible,
  resolveRunewordModifierRange,
  getActiveMercSpec,
  getMercBuybackCost,
  getMercTargetSlotForHeroGear,
  checkCanEquipToTarget,
  checkWeaponOffhandPairCompat,
  reconcileIncompatibleOffhand,
  returnReplacedGearToSafeContainer,
  syncLiveVitalsToAggregatedCaps,
  getHeroAggregatedStats,
  getGrailBonuses,
  getActiveDamageProfile,
  findItemAnywhere,
  getAllOwnedItems,
  sortInventoryContainer,
  carveRandomJewelWithDust,
  carveKeystoneJewelWithShard,
  salvageSingleCustomJewel,
  getJewelSalvageDustValue,
  createDefaultContainerFilterState,
  cloneContainerFilterState,
  getQualityOrPurposeDropdownValue,
  applyQualityOrPurposeDropdownValue,
  evaluateContainerPipeline,
  evaluateRunewordRecipeReadiness,
  getImmediatelyCraftableRunewords,
  getMatchingRunewordsForBlankBase,
  resolveLegalHeroEquipOptions,
  resolveMercEquipOption,
  buildBatchOperationPreview,
  commitBatchOperation,
  getActiveRealmContextInfo,
  type InvContainerId,
  type InvRightPaneId,
  type InvLeftActorId,
  type InvMaterialSubTabId,
  type InvSlotFilterId,
  type ContainerFilterState,
  type BatchOperationKind,
  type BatchOperationPreview,
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';

export type SpecialInspectObject =
  | { kind: 'charm'; uid: string; source: 'placed' | 'reserve' }
  | { kind: 'rune'; runeId: string }
  | { kind: 'jewel'; ref: string };

export type AltarCraftKind =
  | 'charm_infuse'
  | 'charm_reroll_gc'
  | 'jewel_carve'
  | 'jewel_keystone'
  | 'item_workshop';

export interface AltarReturnContext {
  slotId: string;
  realmKey: string;
  craftKind: AltarCraftKind;
  targetUid: string | null;
  returnPane: InvRightPaneId;
  returnMaterialSubTab: InvMaterialSubTabId;
  returnLeftActor: InvLeftActorId;
  returnFilterSnapshot: ContainerFilterState;
  returnScrollTop: number;
  returnSelectedKind: 'item' | 'charm' | 'rune' | 'jewel' | null;
  returnSelectedId: string | null;
  returnCharmSource?: 'placed' | 'reserve';
}

export interface InventoryUiDeps {
  showToast: (msg: string, tone?: string) => void;
  pushLog: (msg: string, cls?: string) => void;
  qualityCssClass: (item: any) => string;
  renderSetInspectorBlock: (item: any) => string;
  renderAll: () => void;
  renderInventoryView: () => void;
  renderWorkshopView: () => void;
  switchMainTab: (tab: string) => void;
  syncWorkshopTabStyles: () => void;
  refreshAutoEquipButtonsUI: () => void;
  getRuinsUx: () => any;
  onNavigateToAltarWorkshop?: (craftKind: AltarCraftKind, targetUid: string | null, workshopTabOverride?: string) => void;
  onLeaveAltarWorkshop?: () => void;
}

let _deps: InventoryUiDeps | null = null;

export function hasInventoryUiDeps(): boolean {
  return _deps !== null;
}

export function registerInventoryUiDeps(deps: InventoryUiDeps): void {
  _deps = deps;
}

function escapeHtmlSafe(raw: any): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSingleColumnViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 1024;
}

export const InventoryWorkspace = {
  // §7 状态归属与生命周期
  rightPane: 'bag' as InvRightPaneId,
  leftActor: 'hero' as InvLeftActorId,
  materialSubTab: 'runes' as InvMaterialSubTabId,
  runesOwnedOnly: true,
  mobEquipModeOpen: false,

  // 按容器独立保留的会话状态
  filters: {
    bag: createDefaultContainerFilterState(),
    stash: createDefaultContainerFilterState(),
  } as Record<InvContainerId, ContainerFilterState>,

  viewModeByContainer: {
    bag: null,
    stash: null,
  } as Record<InvContainerId, 'detail' | 'gallery' | null>,

  scrollTopByContainer: {
    bag: 0,
    stash: 0,
  } as Record<InvContainerId, number>,

  // 当前选中对象（装备沿用 Game.selectedItemUid；护符/符文/宝珠独立存储，绝不冒充装备 UID）
  selectedSpecial: null as SpecialInspectObject | null,
  inspectorStaleNotice: '',
  lastInspectedKey: '',
  inlineForgeExpanded: false,
  inspectorMoreOpen: false,

  // P2 多选临时状态
  multiSelect: {
    active: false,
    containerId: 'bag' as InvContainerId,
    uids: new Set<string>(),
  },

  // 预览与弹层临时状态
  activeBatchPreview: null as BatchOperationPreview | null,
  contextModalKind: null as 'sort' | 'view' | 'batch_menu' | 'equip_slot_picker' | 'rw_recipes' | 'rw_confirm' | null,
  pendingRwId: null as string | null,
  overlayTriggerEl: null as HTMLElement | null,
  isSearchComposing: false,

  // P2 祭坛造物预选与原路返回上下文
  altarReturnContext: null as AltarReturnContext | null,
  altarCreationFocus: {
    craftKind: 'charm_infuse' as AltarCraftKind,
    selectedGcUid: null as string | null,
    disappearedWarning: '',
  },

  // 跨角色 / 跨共享域检测签名
  lastRealmSlotSig: '',
  lastRenderedContainer: 'bag' as InvContainerId,

  ensureSessionConsistency(): void {
    const info = getActiveRealmContextInfo();
    const sig = `${info.slotId}::${info.realmKey}`;
    if (this.lastRealmSlotSig && this.lastRealmSlotSig !== sig) {
      // §4.2, §6.1, §7：跨角色或共享域变化时丢弃多选、预览、祭坛返回上下文与临时弹层
      this.exitMultiSelect();
      this.closeAllInventoryOverlays(false);
      this.altarReturnContext = null;
      this.altarCreationFocus.selectedGcUid = null;
      this.altarCreationFocus.disappearedWarning = '';
      this.selectedSpecial = null;
      this.inspectorStaleNotice = '';
      this.inlineForgeExpanded = false;
      this.inspectorMoreOpen = false;
    }
    this.lastRealmSlotSig = sig;

    // 防御性守卫：确保 Game.inventoryTab 永远只取 'bag' 或 'stash'
    if (Game.inventoryTab !== 'bag' && Game.inventoryTab !== 'stash') {
      Game.inventoryTab = 'bag';
    }
    // 清理旧版 vaultPage 残留，杜绝后台隐式二次过滤
    const ux = _deps?.getRuinsUx?.();
    if (ux && ux.vaultPage && ux.vaultPage !== 'all') {
      ux.vaultPage = 'all';
    }
  },

  getActiveEquipContainer(): InvContainerId {
    if (this.rightPane === 'bag' || this.rightPane === 'stash') {
      return this.rightPane;
    }
    return Game.inventoryTab === 'stash' ? 'stash' : 'bag';
  },

  getEffectiveViewMode(containerId: InvContainerId): 'detail' | 'gallery' {
    const saved = this.viewModeByContainer[containerId];
    if (saved === 'detail' || saved === 'gallery') return saved;
    if (isSingleColumnViewport()) return 'gallery';
    return containerId === 'stash' ? 'gallery' : 'detail';
  },

  setContainerViewMode(containerId: InvContainerId, mode: 'detail' | 'gallery'): void {
    this.viewModeByContainer[containerId] = mode;
    const ux = _deps?.getRuinsUx?.();
    if (ux) ux.vaultViewMode = mode;
  },

  saveCurrentGridScroll(): void {
    if (typeof document === 'undefined') return;
    if (this.rightPane !== 'bag' && this.rightPane !== 'stash') return;
    const grid = document.getElementById('inventoryItemsGrid');
    if (grid) {
      this.scrollTopByContainer[this.rightPane] = grid.scrollTop || 0;
    }
  },

  restoreGridScroll(containerId: InvContainerId): void {
    if (typeof document === 'undefined') return;
    const grid = document.getElementById('inventoryItemsGrid');
    if (grid) {
      grid.scrollTop = this.scrollTopByContainer[containerId] || 0;
    }
  },

  switchRightPane(nextPane: InvRightPaneId): void {
    this.ensureSessionConsistency();
    if (this.rightPane === nextPane) {
      if (isSingleColumnViewport() && this.mobEquipModeOpen) {
        this.setMobileEquipMode(false);
      }
      _deps?.renderInventoryView();
      return;
    }
    this.saveCurrentGridScroll();
    // §6.1 切容器时退出多选并清空勾选，关闭过期预览
    this.exitMultiSelect();
    this.closeBatchPreviewModal(false);

    this.rightPane = nextPane;
    // §7 Game.inventoryTab 仍只表示 'bag' 或 'stash'；护符/材料绝不写入此字段
    if (nextPane === 'bag' || nextPane === 'stash') {
      Game.inventoryTab = nextPane;
      Game.invSearchQuery = this.filters[nextPane].searchQuery || '';
    }
    if (isSingleColumnViewport() && this.mobEquipModeOpen) {
      this.setMobileEquipMode(false);
    }
    _deps?.renderInventoryView();
    if (nextPane === 'bag' || nextPane === 'stash') {
      this.restoreGridScroll(nextPane);
    }
  },

  /**
   * 供外部跳转（如 T0 掉落横幅、基德赌博检视、圣典底材定位）在切到行囊前自动同步到对应容器
   */
  syncPaneToSelectedItemIfExternal(): void {
    if (!Game.selectedItemUid) return;
    const found = findItemAnywhere(Game.selectedItemUid);
    if (!found) return;
    this.selectedSpecial = null;
    if (found.loc === 'bag' || found.loc === 'stash') {
      Game.inventoryTab = found.loc;
      if (this.rightPane !== found.loc) {
        this.exitMultiSelect();
        this.rightPane = found.loc;
      }
    }
  },

  switchLeftActor(actor: InvLeftActorId): void {
    if (this.leftActor === actor) return;
    this.leftActor = actor;
    this.inspectorMoreOpen = false;
    _deps?.renderInventoryView();
  },

  setMobileEquipMode(open: boolean, triggerEl?: HTMLElement | null): void {
    if (typeof document === 'undefined') return;
    if (open) {
      this.saveCurrentGridScroll();
      if (triggerEl) this.overlayTriggerEl = triggerEl;
    }
    this.mobEquipModeOpen = open;
    const sec = document.getElementById('view-inventory');
    if (sec) {
      if (open) sec.setAttribute('data-mob-equip-mode', '1');
      else sec.removeAttribute('data-mob-equip-mode');
    }
    _deps?.renderInventoryView();
    if (!open) {
      const cId = this.getActiveEquipContainer();
      this.restoreGridScroll(cId);
      this.restoreOverlayFocus();
    }
  },

  // ==========================================================================
  // 多选与筛选联动安全规则 (§6.1)
  // ==========================================================================

  enterMultiSelect(initialUid?: string): void {
    const cid = this.getActiveEquipContainer();
    this.multiSelect.active = true;
    this.multiSelect.containerId = cid;
    if (initialUid) {
      this.multiSelect.uids.add(initialUid);
    }
  },

  exitMultiSelect(): void {
    this.multiSelect.active = false;
    this.multiSelect.uids.clear();
  },

  onFilterMembershipChanged(containerId: InvContainerId): void {
    // §6.1 切换会改变成员的筛选条件时退出多选并清空勾选，关闭过期预览
    if (this.multiSelect.active) {
      this.exitMultiSelect();
    }
    this.closeBatchPreviewModal(false);
    this.scrollTopByContainer[containerId] = 0;
  },

  pruneMultiSelectByLiveContainer(containerId: InvContainerId, displayUids?: string[]): void {
    if (!this.multiSelect.active) return;
    if (this.multiSelect.containerId !== containerId) {
      this.exitMultiSelect();
      return;
    }
    const list = containerId === 'bag' ? Game.bag : Game.stash;
    const liveUids = new Set(displayUids ?? evaluateContainerPipeline(list, containerId, this.filters[containerId]).displayUids);
    for (const id of this.multiSelect.uids) {
      if (!liveUids.has(id)) this.multiSelect.uids.delete(id);
    }
  },

  updateFilterState(
    containerId: InvContainerId,
    mutator: (prev: ContainerFilterState) => ContainerFilterState,
    membershipChanged = true
  ): void {
    const prev = this.filters[containerId];
    const next = cloneContainerFilterState(mutator(cloneContainerFilterState(prev)));
    this.filters[containerId] = next;
    if (containerId === this.getActiveEquipContainer()) {
      Game.invSearchQuery = next.searchQuery;
    }
    if (membershipChanged) {
      this.onFilterMembershipChanged(containerId);
    }
    _deps?.renderInventoryView();
    if (typeof document !== 'undefined') {
      const huntModal = document.getElementById('invHuntSheetModal');
      if (huntModal && !huntModal.classList.contains('hidden')) {
        this.renderHuntModalBody();
      }
    }
  },

  clearAllFiltersForActiveContainer(): void {
    const cid = this.getActiveEquipContainer();
    this.filters[cid] = createDefaultContainerFilterState();
    Game.invSearchQuery = '';
    if (typeof document !== 'undefined') {
      const inp = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
      if (inp) inp.value = '';
    }
    this.onFilterMembershipChanged(cid);
    _deps?.renderInventoryView();
  },

  // ==========================================================================
  // 单顶层交互弹层管理与 Esc / 焦点恢复 (§2.3)
  // ==========================================================================

  rememberTrigger(trigger?: HTMLElement | null): void {
    if (trigger) {
      this.overlayTriggerEl = trigger;
    } else if (typeof document !== 'undefined' && document.activeElement && typeof (document.activeElement as any).focus === 'function') {
      this.overlayTriggerEl = document.activeElement as HTMLElement;
    }
  },

  restoreOverlayFocus(): void {
    const el = this.overlayTriggerEl;
    this.overlayTriggerEl = null;
    if (el && typeof el.focus === 'function' && el.isConnected) {
      try {
        el.focus({ preventScroll: true });
      } catch {}
    }
  },

  closeMobileInspectorSheet(restoreFocus = true): void {
    if (typeof document === 'undefined') return;
    const inspBox = document.getElementById('itemInspectorBox');
    const bd = document.getElementById('mobInvSheetBackdrop');
    if (inspBox) inspBox.removeAttribute('data-mob-sheet-open');
    if (bd) bd.classList.add('hidden');
    this.inspectorMoreOpen = false;
    if (restoreFocus) {
      this.restoreGridScroll(this.getActiveEquipContainer());
      this.restoreOverlayFocus();
    }
  },

  openMobileInspectorSheetIfNeeded(trigger?: HTMLElement | null): void {
    if (typeof document === 'undefined' || !isSingleColumnViewport()) return;
    this.saveCurrentGridScroll();
    this.closeAllInventoryOverlays(false, true);
    this.rememberTrigger(trigger);
    const inspBox = document.getElementById('itemInspectorBox');
    const bd = document.getElementById('mobInvSheetBackdrop');
    if (inspBox) inspBox.setAttribute('data-mob-sheet-open', '1');
    if (bd) bd.classList.remove('hidden');
  },

  closeBatchPreviewModal(restoreFocus = true): void {
    this.activeBatchPreview = null;
    if (typeof document !== 'undefined') {
      document.getElementById('invBatchPreviewModal')?.classList.add('hidden');
    }
    if (restoreFocus) this.restoreOverlayFocus();
  },

  closeAllInventoryOverlays(restoreFocus = true, keepMobileInspector = false): void {
    if (typeof document === 'undefined') return;
    document.getElementById('invRulesSheetModal')?.classList.add('hidden');
    document.getElementById('invHuntSheetModal')?.classList.add('hidden');
    document.getElementById('invContextActionModal')?.classList.add('hidden');
    document.getElementById('invBatchPreviewModal')?.classList.add('hidden');
    this.activeBatchPreview = null;
    this.contextModalKind = null;
    this.pendingRwId = null;
    this.inspectorMoreOpen = false;
    if (!keepMobileInspector) {
      const inspBox = document.getElementById('itemInspectorBox');
      if (inspBox?.getAttribute('data-mob-sheet-open') === '1') {
        inspBox.removeAttribute('data-mob-sheet-open');
        document.getElementById('mobInvSheetBackdrop')?.classList.add('hidden');
      }
    }
    if (restoreFocus) this.restoreOverlayFocus();
  },

  /**
   * 按 Z 轴从最顶层逐级响应 Escape（绝不触发分解或提交）
   */
  handleEscapeKey(): boolean {
    if (typeof document === 'undefined') return false;
    const isVisible = (id: string) => {
      const el = document.getElementById(id);
      return Boolean(el && !el.classList.contains('hidden'));
    };
    if (isVisible('invBatchPreviewModal')) {
      this.closeBatchPreviewModal(true);
      return true;
    }
    if (isVisible('invContextActionModal')) {
      document.getElementById('invContextActionModal')?.classList.add('hidden');
      this.contextModalKind = null;
      this.pendingRwId = null;
      this.restoreOverlayFocus();
      return true;
    }
    if (isVisible('invHuntSheetModal')) {
      document.getElementById('invHuntSheetModal')?.classList.add('hidden');
      this.restoreOverlayFocus();
      return true;
    }
    if (isVisible('invRulesSheetModal')) {
      document.getElementById('invRulesSheetModal')?.classList.add('hidden');
      this.restoreOverlayFocus();
      return true;
    }
    if (this.inspectorMoreOpen) {
      this.inspectorMoreOpen = false;
      this.renderUnifiedInspector();
      return true;
    }
    const inspBox = document.getElementById('itemInspectorBox');
    if (inspBox?.getAttribute('data-mob-sheet-open') === '1') {
      this.closeMobileInspectorSheet(true);
      return true;
    }
    if (Game.activeTab === 'inventory' && isSingleColumnViewport() && this.mobEquipModeOpen) {
      this.setMobileEquipMode(false);
      return true;
    }
    if (Game.activeTab === 'inventory' && this.multiSelect.active) {
      this.exitMultiSelect();
      _deps?.renderInventoryView();
      return true;
    }
    return false;
  },

  hasBlockingModalOpen(): boolean {
    if (typeof document === 'undefined') return false;
    for (const id of ['invBatchPreviewModal', 'invContextActionModal', 'invHuntSheetModal', 'invRulesSheetModal']) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) return true;
    }
    if (document.getElementById('itemInspectorBox')?.getAttribute('data-mob-sheet-open') === '1') return true;
    return false;
  },

  // ==========================================================================
  // 弹层渲染：规则 / 寻猎 / 排序 / 视图 / 批量菜单 / 穿戴选位 / 符语确认 / 批量预览
  // ==========================================================================

  syncRulesSummaryBadge(): void {
    if (typeof document === 'undefined') return;
    const badge = document.getElementById('invRulesSummaryBadge');
    if (!badge) return;
    const parts: string[] = [];
    if (Game.filter?.ignoreWhite) parts.push('白');
    if (Game.filter?.salvageMagic) parts.push('蓝');
    if (Game.filter?.salvageLowRare) parts.push('黄');
    const fltText = parts.length > 0 ? `过滤:${parts.join('/')}` : '过滤:关';
    const ux = _deps?.getRuinsUx?.();
    const autoIdOn = !ux || ux.autoIdentifyEnabled !== false;
    badge.textContent = `${fltText}${autoIdOn ? '' : ' · 手动辨识'}`;
  },

  openRulesModal(trigger?: HTMLElement | null): void {
    if (typeof document === 'undefined') return;
    this.closeAllInventoryOverlays(false);
    this.rememberTrigger(trigger);
    const ux = _deps?.getRuinsUx?.();
    const wChk = document.getElementById('chkFilterWhite') as HTMLInputElement | null;
    const mChk = document.getElementById('chkFilterMagic') as HTMLInputElement | null;
    const rChk = document.getElementById('chkFilterRare') as HTMLInputElement | null;
    const idChk = document.getElementById('chkAutoIdentify') as HTMLInputElement | null;
    const sortChk = document.getElementById('chkAutoSortOnDeposit') as HTMLInputElement | null;
    if (wChk) wChk.checked = Boolean(Game.filter?.ignoreWhite);
    if (mChk) mChk.checked = Boolean(Game.filter?.salvageMagic);
    if (rChk) rChk.checked = Boolean(Game.filter?.salvageLowRare);
    if (idChk) idChk.checked = !ux || ux.autoIdentifyEnabled !== false;
    if (sortChk) sortChk.checked = Game.autoSortOnDeposit !== false;
    document.getElementById('invRulesSheetModal')?.classList.remove('hidden');
  },

  openHuntModal(trigger?: HTMLElement | null): void {
    if (typeof document === 'undefined') return;
    this.closeAllInventoryOverlays(false);
    this.rememberTrigger(trigger);
    this.renderHuntModalBody();
    document.getElementById('invHuntSheetModal')?.classList.remove('hidden');
  },

  renderHuntModalBody(): void {
    if (typeof document === 'undefined') return;
    const body = document.getElementById('invHuntModalBody');
    const readout = document.getElementById('invHuntLiveMatchReadout');
    if (!body) return;
    const cid = this.getActiveEquipContainer();
    const st = this.filters[cid];
    const h = st.hunt;
    const container = cid === 'bag' ? Game.bag : Game.stash;
    const pipe = evaluateContainerPipeline(container, cid, st, { mercAutoHighlight: this.leftActor === 'merc' });
    if (readout) {
      readout.textContent =
        h.affixIds.length > 0 && h.affixMode === 'highlight'
          ? `当前列表 ${pipe.displayList.length}/${pipe.rawCount} 件（词缀高亮命中 ${pipe.affixHitCount} 件）`
          : `当前匹配 ${pipe.displayList.length}/${pipe.rawCount} 件`;
    }

    const togglePill = (attr: string, val: string, label: string, active: boolean, disabled = false) => `
      <button type="button" ${attr}="${val}" ${disabled ? 'disabled' : ''} class="px-2.5 py-1.5 rounded-lg border text-xs transition pd-touch-target ${
        disabled
          ? 'bg-stone-950 border-stone-900 text-stone-600 cursor-not-allowed'
          : active
            ? 'bg-[#2c2112] border-amber-400 text-amber-100 font-bold shadow-sm'
            : 'bg-[#15120f] hover:bg-[#1e1914] border-stone-800 text-[#c9bca6]'
      }">${active ? '✓ ' : ''}${label}</button>
    `;

    body.innerHTML = `
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold text-amber-200/90">使用对象（按当前实际穿戴资格实时判定）</div>
        <div class="flex flex-wrap gap-1.5">
          ${togglePill('data-hunt-bool', 'heroUsable', '主角可用', h.heroUsable)}
          ${togglePill('data-hunt-bool', 'mercUsable', `当前随从可用 (${getActiveMercSpec().shortTab})`, h.mercUsable)}
          ${togglePill('data-hunt-bool', 'mercExclusive', '随从专属部位', h.mercExclusive)}
        </div>
      </div>

      <div class="space-y-1.5 border-t border-stone-800/80 pt-2.5">
        <div class="text-[11px] font-semibold text-amber-200/90">物品状态（已锁与未锁互斥；保险匣仅随身背包可选）</div>
        <div class="flex flex-wrap gap-1.5">
          ${togglePill('data-hunt-bool', 'isNew', '✨ 新获得', h.isNew)}
          ${togglePill('data-hunt-bool', 'unidentified', '未鉴定', h.unidentified)}
          ${togglePill('data-hunt-lock', 'locked', '🔒 已锁定', h.lockState === 'locked')}
          ${togglePill('data-hunt-lock', 'unlocked', '🔓 未锁定', h.lockState === 'unlocked')}
          ${togglePill('data-hunt-bool', 'duplicateRelic', '♻ 重复收藏(同款≥2)', h.duplicateRelic)}
          ${togglePill('data-hunt-bool', 'inLockbox', cid === 'bag' ? '★ 保险匣' : '★ 保险匣(仅背包)', cid === 'bag' && h.inLockbox, cid !== 'bag')}
          ${togglePill('data-hunt-bool', 'isFused', '已传奇融合', h.isFused)}
        </div>
      </div>

      <div class="space-y-1.5 border-t border-stone-800/80 pt-2.5">
        <div class="text-[11px] font-semibold text-amber-200/90">装备与底材特性（LP 潜能与多孔严格独立）</div>
        <div class="flex flex-wrap gap-1.5">
          ${togglePill('data-hunt-bool', 'ethereal', '无形 (Eth)', h.ethereal)}
          ${togglePill('data-hunt-bool', 'superior', '超强 (Superior)', h.superior)}
          ${togglePill('data-hunt-bool', 'hasLp', '★ LP 潜能 (>0)', h.hasLp)}
          ${togglePill('data-hunt-bool', 'runewordBase', '合法符语底材', h.runewordBase)}
          ${togglePill('data-hunt-bool', 'pendingSocketBase', '待打孔空白底材', h.pendingSocketBase)}
          ${togglePill('data-hunt-bool', 'craftableRunewordNow', '✦ 可立即制作符语', h.craftableRunewordNow)}
        </div>
      </div>

      <div class="space-y-1.5 border-t border-stone-800/80 pt-2.5">
        <div class="text-[11px] font-semibold text-amber-200/90">总孔数（0~6 孔，表示总孔数而非剩余空孔；多选取并集）</div>
        <div class="flex flex-wrap gap-1.5 mono-num">
          ${[0, 1, 2, 3, 4, 5, 6]
            .map(n => togglePill('data-hunt-socket', String(n), `${n} 孔`, h.sockets.includes(n)))
            .join('')}
        </div>
      </div>

      <div class="space-y-2 border-t border-stone-800/80 pt-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-semibold text-amber-200/90">核心词缀寻猎（多选须同时满足）</span>
          <div class="inline-flex rounded-lg border border-stone-700 overflow-hidden">
            <button type="button" data-hunt-affix-mode="strict" class="px-2.5 py-1 text-[11px] transition ${
              h.affixMode === 'strict' ? 'bg-amber-900/80 text-amber-100 font-bold' : 'bg-stone-900 text-stone-400'
            }">🎯 仅显示命中</button>
            <button type="button" data-hunt-affix-mode="highlight" class="px-2.5 py-1 text-[11px] transition ${
              h.affixMode === 'highlight' ? 'bg-amber-900/80 text-amber-100 font-bold' : 'bg-stone-900 text-stone-400'
            }">✨ 高亮命中</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${AFFIX_HUNT_DEFS.map(d => togglePill('data-hunt-affix', d.id, d.label, h.affixIds.includes(d.id))).join('')}
        </div>
      </div>
    `;
  },

  openContextModal(
    kind: NonNullable<typeof InventoryWorkspace.contextModalKind>,
    title: string,
    bodyHtml: string,
    trigger?: HTMLElement | null
  ): void {
    if (typeof document === 'undefined') return;
    const keepMobInsp = kind === 'equip_slot_picker' || kind === 'rw_recipes' || kind === 'rw_confirm';
    this.closeAllInventoryOverlays(false, keepMobInsp);
    this.rememberTrigger(trigger);
    this.contextModalKind = kind;
    const titleEl = document.getElementById('invContextModalTitle');
    const bodyEl = document.getElementById('invContextModalBody');
    const modalEl = document.getElementById('invContextActionModal');
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.innerHTML = bodyHtml;
    if (modalEl) modalEl.classList.remove('hidden');
  },

  openSortMenu(trigger?: HTMLElement | null): void {
    const curMode = Game.invSortMode || 'slot_category';
    const cid = this.getActiveEquipContainer();
    const cLabel = cid === 'bag' ? '随身背包' : '共享仓库';
    const curMeta = INV_SORT_MODES.find(m => m.id === curMode) || INV_SORT_MODES[0];
    const html = `
      <div class="text-[11px] text-stone-400 pb-1">整理作用域：完整${cLabel}（不受当前搜索/筛选截断，若在多选中将按 UID 保留已勾选项）</div>
      <button type="button" data-ctx-reapply-sort="1" class="w-full p-2.5 rounded-lg bg-amber-950/75 hover:bg-amber-900/80 border border-amber-500/70 text-amber-100 font-bold text-left flex items-center justify-between pd-touch-target">
        <span>⇅ 按当前规则重新整理（${escapeHtmlSafe(curMeta.shortLabel)}）</span>
        <span class="text-[11px] text-amber-300">立即执行</span>
      </button>
      <div class="space-y-1.5 pt-1">
        ${INV_SORT_MODES.map(m => {
          const on = m.id === curMode;
          return `
            <button type="button" data-ctx-sort-mode="${m.id}" class="w-full p-2.5 rounded-lg border text-left transition pd-touch-target ${
              on ? 'bg-[#261d11] border-amber-400 text-amber-100' : 'bg-[#14110e] hover:bg-[#1c1713] border-stone-800 text-stone-200'
            }">
              <div class="flex items-center justify-between font-semibold">
                <span>${on ? '★ ' : ''}${escapeHtmlSafe(m.label)}</span>
                ${on ? '<span class="text-[10px] text-amber-300">当前默认</span>' : ''}
              </div>
              <div class="text-[11px] text-stone-400 mt-0.5">${escapeHtmlSafe(m.desc)}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;
    this.openContextModal('sort', `⇅ 整理${cLabel}`, html, trigger);
  },

  executeContainerSort(modeId?: string): void {
    const cid = this.getActiveEquipContainer();
    const isBag = cid === 'bag';
    const container = isBag ? Game.bag : Game.stash;
    if (modeId && INV_SORT_MODES.some(m => m.id === modeId)) {
      Game.invSortMode = modeId;
    }
    if (isBag && typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.rebalanceDualSatchel === 'function') {
      ChronicleRuntime.rebalanceDualSatchel();
    }
    const effMode = sortInventoryContainer(container, Game.invSortMode || 'slot_category', isBag);
    // §6.1 仅排序按 UID 保留选择，绝不按索引恢复
    this.pruneMultiSelectByLiveContainer(cid);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
    SoundFx.socketClink();
    const modeMeta = INV_SORT_MODES.find(m => m.id === effMode) || INV_SORT_MODES[0];
    _deps?.showToast(`⇅ 已按【${modeMeta.label}】整理整个${isBag ? '随身背包' : '共享仓库'}并保存顺序`, 'gold');
    _deps?.renderInventoryView();
  },

  openViewMenu(trigger?: HTMLElement | null): void {
    const cid = this.getActiveEquipContainer();
    const cLabel = cid === 'bag' ? '随身背包' : '共享仓库';
    const curView = this.getEffectiveViewMode(cid);
    const grpOn = Game.invGroupHeaders !== false;
    const html = `
      <div class="text-[11px] text-stone-400">卡片密度偏好按容器（${cLabel}）独立保存：</div>
      <div class="grid grid-cols-1 gap-2">
        <button type="button" data-ctx-view-mode="detail" class="p-2.5 rounded-lg border text-left pd-touch-target ${
          curView === 'detail' ? 'bg-[#261d11] border-amber-400 text-amber-100 font-bold' : 'bg-[#14110e] border-stone-800 text-stone-200'
        }">
          <div>${curView === 'detail' ? '★ ' : ''}☰ 词缀详列卡</div>
          <div class="text-[11px] text-stone-400 font-normal mt-0.5">直接预览核心词缀、等级、孔数与同款优劣标记</div>
        </button>
        <button type="button" data-ctx-view-mode="gallery" class="p-2.5 rounded-lg border text-left pd-touch-target ${
          curView === 'gallery' ? 'bg-[#261d11] border-amber-400 text-amber-100 font-bold' : 'bg-[#14110e] border-stone-800 text-stone-200'
        }">
          <div>${curView === 'gallery' ? '★ ' : ''}▦ 博物架大图标网格</div>
          <div class="text-[11px] text-stone-400 font-normal mt-0.5">高密度展示图标、名称、品质、等级、孔点与锁定/LP 角标</div>
        </button>
      </div>
      <div class="border-t border-stone-800 pt-2.5">
        <button type="button" data-ctx-toggle-groups="1" class="w-full p-2.5 rounded-lg border bg-[#14110e] hover:bg-[#1c1713] border-stone-700 text-left flex items-center justify-between pd-touch-target">
          <span>▤ 部位分区标题栏（与上方五部位同一映射）</span>
          <span class="px-2 py-0.5 rounded text-[11px] font-bold ${grpOn ? 'bg-amber-900/70 text-amber-200' : 'bg-stone-800 text-stone-400'}">${grpOn ? '已开启' : '已隐藏'}</span>
        </button>
      </div>
    `;
    this.openContextModal('view', `视图与分区（${cLabel}）`, html, trigger);
  },

  openBatchMenu(trigger?: HTMLElement | null): void {
    const cid = this.getActiveEquipContainer();
    const st = this.filters[cid];
    const container = cid === 'bag' ? Game.bag : Game.stash;
    const mercHl = this.leftActor === 'merc';
    const pipe = evaluateContainerPipeline(container, cid, st, { mercAutoHighlight: mercHl });

    // §6.2 菜单数量、预览和提交复用完全同一套资格与收益计算！
    const prevSalv = buildBatchOperationPreview({
      kind: 'bulk_salvage_transition',
      containerId: cid,
      candidateUids: pipe.displayUids,
      multiSelectMode: false,
      filterState: st,
      mercAutoHighlight: mercHl,
    });
    const prevDedupe = buildBatchOperationPreview({
      kind: 'dedupe_inferior_relics',
      containerId: cid,
      candidateUids: pipe.displayUids,
      multiSelectMode: false,
      filterState: st,
      mercAutoHighlight: mercHl,
    });
    const prevLock = buildBatchOperationPreview({
      kind: 'lock_valuables',
      containerId: cid,
      candidateUids: pipe.displayUids,
      multiSelectMode: false,
      filterState: st,
      mercAutoHighlight: mercHl,
    });

    const scopeNote = pipe.hasMembershipFilter
      ? `当前作用范围：筛选后的 ${pipe.displayUids.length} / ${pipe.rawCount} 件装备（隐藏装备绝不被波及）`
      : `当前作用范围：${cid === 'bag' ? '随身背包' : '共享仓库'}全部 ${pipe.displayUids.length} 件装备`;
    const hlNote =
      prevSalv.hasAffixHighlightWarning || prevSalv.hasMercHighlightWarning
        ? `<div class="p-2 rounded bg-amber-950/60 border border-amber-600/60 text-[11px] text-amber-200">⚠ 当前开启了高亮提示：列表含 ${prevSalv.unhighlightedInScopeCount} 件未高亮装备；数量按实际可处理列表成员统计（预览页可一键切为仅显命中）。</div>`
        : '';

    const dedupeActionCnt = prevDedupe.processItems.length;
    const dedupeLockCnt = prevDedupe.autoLockBestItems.length;

    const html = `
      <div class="p-2 rounded-lg bg-[#15110d] border border-stone-800 text-[11px] text-[#cbb894] mono-num">${escapeHtmlSafe(scopeNote)}</div>
      ${hlNote}
      <div class="space-y-1.5">
        <button type="button" data-open-batch-preview="bulk_salvage_transition" class="w-full p-2.5 rounded-lg border bg-[#16120f] hover:bg-[#221a14] border-stone-700 text-left flex items-center justify-between gap-2 pd-touch-target">
          <div>
            <div class="font-semibold text-[#ebcfc6]">🧹 快速分解过渡装</div>
            <div class="text-[11px] text-stone-400">仅分解范围内未锁黄/蓝/白装（保护已锁、保险匣、高阶与≥2孔/无形/超强底材）</div>
          </div>
          <span class="px-2 py-0.5 rounded mono-num font-bold shrink-0 ${prevSalv.processItems.length > 0 ? 'bg-amber-900/80 text-amber-100' : 'bg-stone-900 text-stone-500'}">可处理 ${prevSalv.processItems.length}</span>
        </button>

        <button type="button" data-open-batch-preview="dedupe_inferior_relics" class="w-full p-2.5 rounded-lg border bg-[#16120f] hover:bg-[#221a14] border-stone-700 text-left flex items-center justify-between gap-2 pd-touch-target">
          <div>
            <div class="font-semibold text-amber-200">♻ 清理同款次级暗金/套装</div>
            <div class="text-[11px] text-stone-400">按完整${cid === 'bag' ? '背包' : '仓库'}评分定最佳，仅拆解当前范围内未锁未镶嵌次级件</div>
          </div>
          <span class="px-2 py-0.5 rounded mono-num font-bold shrink-0 ${dedupeActionCnt + dedupeLockCnt > 0 ? 'bg-amber-900/80 text-amber-100' : 'bg-stone-900 text-stone-500'}">拆 ${dedupeActionCnt}${dedupeLockCnt > 0 ? ` · 锁 ${dedupeLockCnt}` : ''}</span>
        </button>

        <button type="button" data-open-batch-preview="lock_valuables" class="w-full p-2.5 rounded-lg border bg-[#16120f] hover:bg-[#221a14] border-stone-700 text-left flex items-center justify-between gap-2 pd-touch-target">
          <div>
            <div class="font-semibold text-[#f3dc99]">🔒 锁定范围内珍贵装备</div>
            <div class="text-[11px] text-stone-400">为当前范围内未上锁的暗金、套装、符文之语、手工与 LP 装备加锁</div>
          </div>
          <span class="px-2 py-0.5 rounded mono-num font-bold shrink-0 ${prevLock.processItems.length > 0 ? 'bg-emerald-950 text-emerald-200 border border-emerald-600/50' : 'bg-stone-900 text-stone-500'}">可锁 ${prevLock.processItems.length}</span>
        </button>

        <button type="button" data-ctx-enter-multiselect="1" class="w-full p-2.5 rounded-lg border bg-[#14110e] hover:bg-[#1c1713] border-stone-800 text-left flex items-center justify-between gap-2 pd-touch-target">
          <div>
            <div class="font-semibold text-stone-200">☑ 进入手动多选模式</div>
            <div class="text-[11px] text-stone-400">逐件勾选或全选当前结果后批量锁定、解锁、转移或分解</div>
          </div>
          <span class="text-amber-300 text-xs">开启 →</span>
        </button>
      </div>

      ${
        cid === 'stash'
          ? `
        <div class="border-t border-red-950/90 pt-2.5 mt-2">
          <div class="text-[10px] text-red-300/80 mb-1">危险深层操作（整仓例外 · 与搜索/多选无关）：</div>
          <button type="button" id="btnOpenClearStashFromMenu" class="w-full p-2.5 rounded-lg border border-red-800/75 bg-red-950/50 hover:bg-red-900/60 text-left flex items-center justify-between gap-2 pd-touch-target">
            <div>
              <div class="font-bold text-red-200">🗑 清空当前共享域整座仓库…</div>
              <div class="text-[11px] text-red-300/80">默认保留🔒上锁与高阶珍品，进入独立二次确认弹窗</div>
            </div>
            <span class="text-red-200 mono-num text-xs">整仓 ${Game.stash.length} 件</span>
          </button>
        </div>
      `
          : ''
      }
    `;
    this.openContextModal('batch_menu', cid === 'bag' ? '背包批量管理' : '共享仓库批量管理', html, trigger);
  },

  openBatchPreviewForKind(kind: BatchOperationKind, trigger?: HTMLElement | null): void {
    const cid = this.getActiveEquipContainer();
    const st = this.filters[cid];
    const isMs = kind.startsWith('multiselect_');
    let candidateUids: string[] = [];
    if (isMs) {
      this.pruneMultiSelectByLiveContainer(cid);
      candidateUids = Array.from(this.multiSelect.uids);
    } else {
      const container = cid === 'bag' ? Game.bag : Game.stash;
      const pipe = evaluateContainerPipeline(container, cid, st, { mercAutoHighlight: this.leftActor === 'merc' });
      candidateUids = pipe.displayUids;
    }

    const preview = buildBatchOperationPreview({
      kind,
      containerId: cid,
      candidateUids,
      multiSelectMode: isMs,
      filterState: st,
      mercAutoHighlight: this.leftActor === 'merc',
    });

    this.closeAllInventoryOverlays(false);
    this.rememberTrigger(trigger);
    this.activeBatchPreview = preview;
    this.renderBatchPreviewModal(preview);
    document.getElementById('invBatchPreviewModal')?.classList.remove('hidden');
  },

  renderBatchPreviewModal(preview: BatchOperationPreview, staleAlertMsg = ''): void {
    if (typeof document === 'undefined') return;
    const titleEl = document.getElementById('invBatchPreviewTitle');
    const bodyEl = document.getElementById('invBatchPreviewBody');
    const confirmBtn = document.getElementById('btnConfirmInvBatchCommit') as HTMLButtonElement | null;
    if (titleEl) titleEl.textContent = `📋 ${preview.title} · 预览复核`;
    if (confirmBtn) {
      confirmBtn.disabled = !preview.canSubmit;
      confirmBtn.textContent =
        preview.kind === 'multiselect_transfer'
          ? `确认转移 (${preview.processItems.length} 件)`
          : preview.kind === 'lock_valuables' || preview.kind === 'multiselect_lock'
            ? `确认锁定 (${preview.processItems.length} 件)`
            : preview.kind === 'multiselect_unlock'
              ? `确认解锁 (${preview.processItems.length} 件)`
              : `确认执行 (${preview.processItems.length + preview.autoLockBestItems.length} 项)`;
    }
    if (!bodyEl) return;

    const staleHtml = staleAlertMsg
      ? `<div class="p-2.5 rounded-lg bg-red-950/80 border border-red-500 text-red-100 text-xs font-semibold">⚠ ${escapeHtmlSafe(staleAlertMsg)}</div>`
      : '';

    const hlWarnHtml =
      preview.hasAffixHighlightWarning || preview.hasMercHighlightWarning
        ? `
        <div class="p-2.5 rounded-lg bg-amber-950/75 border border-amber-500/80 space-y-1.5 text-amber-100">
          <div class="font-bold">⚠ 含未高亮项目提示（当前处于仅高亮模式）</div>
          <div class="text-[11px] text-amber-200/95">本次候选包含当前列表中的 <strong>${preview.unhighlightedInScopeCount} 件未高亮项目</strong>。若只想处理命中项目，请切换为仅显示命中后重新预览：</div>
          <div>
            <button type="button" data-preview-switch-strict="1" class="ruin-btn-ember px-2.5 py-1 text-[11px] font-bold">🎯 切换为仅显示命中并重新预览</button>
          </div>
        </div>
      `
        : '';

    const y = preview.estimatedYield;
    const hasYield = y.gold > 0 || y.dust > 0 || y.shard > 0 || y.ember > 0;
    const yieldHtml = hasYield
      ? `
        <div class="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-700/50 text-emerald-200">
          预计获得收益：金币 <strong>+${y.gold.toLocaleString()}</strong> · 奥术粉尘 <strong>+${y.dust}</strong> · 铁匠碎块 <strong>+${y.shard}</strong>${
            y.ember > 0 ? ` · <span class="q-fused font-bold">永恒余烬 +${y.ember}</span>` : ''
          }
        </div>
      `
      : preview.transferTargetContainer
        ? `
        <div class="p-2.5 rounded-lg bg-teal-950/35 border border-teal-700/50 text-teal-200">
          转移目标：<strong>${preview.transferTargetContainer === 'stash' ? '共享仓库' : '随身背包'}</strong>（共 ${preview.processItems.length} 件）
        </div>
      `
        : '';

    const outOfScopeBestHtml =
      preview.outOfScopeBestKeptCount > 0
        ? `<div class="p-2 rounded bg-stone-900 border border-stone-700 text-[11px] text-amber-200">ℹ 范围外最佳件保留（共 ${preview.outOfScopeBestKeptCount} 组），未改锁、未拆解。</div>`
        : '';

    const autoLockHtml =
      preview.autoLockBestItems.length > 0
        ? `
        <div class="p-2.5 rounded-lg bg-[#17140d] border border-amber-700/60 space-y-1">
          <div class="font-semibold text-amber-200">🔒 附带自动加锁同款最佳（${preview.autoLockBestItems.length} 件，均在本次范围内）：</div>
          <div class="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-stone-300">
            ${preview.autoLockBestItems
              .map(it => `<div>· ${escapeHtmlSafe(it.displayName)} <span class="text-amber-300">[${it.badges.join(' ')}]</span></div>`)
              .join('')}
          </div>
        </div>
      `
        : '';

    const processListHtml =
      preview.processItems.length > 0
        ? `
        <details open class="p-2.5 rounded-lg bg-[#14110e] border border-stone-800">
          <summary class="cursor-pointer font-semibold text-amber-100">将执行处理的物品明细（${preview.processItems.length} 件）</summary>
          <div class="mt-2 max-h-40 overflow-y-auto space-y-1 text-[11px]">
            ${preview.processItems
              .map(
                it => `
              <div class="flex items-center justify-between gap-2 py-0.5 border-b border-stone-900">
                <span class="truncate text-stone-200">${escapeHtmlSafe(it.displayName)} <span class="text-stone-500">(L${it.ilvl})</span></span>
                <span class="text-amber-300/90 shrink-0">${escapeHtmlSafe(it.badges.join(' · '))}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </details>
      `
        : '';

    const skippedHtml =
      preview.skippedItems.length > 0
        ? `
        <details class="p-2.5 rounded-lg bg-[#12100e] border border-stone-800/90">
          <summary class="cursor-pointer text-stone-300">受保护跳过项及原因（${preview.skippedItems.length} 件）</summary>
          <div class="mt-2 max-h-36 overflow-y-auto space-y-1 text-[11px] text-stone-400">
            ${preview.skippedItems
              .map(
                it => `
              <div class="flex items-center justify-between gap-2">
                <span class="truncate">${escapeHtmlSafe(it.displayName)}</span>
                <span class="text-sky-300 shrink-0">${escapeHtmlSafe(it.reason || '跳过')}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </details>
      `
        : '';

    const blockerHtml = preview.blockerReason
      ? `<div class="p-2.5 rounded-lg bg-stone-900 border border-amber-700/50 text-amber-200">${escapeHtmlSafe(preview.blockerReason)}</div>`
      : '';

    bodyEl.innerHTML = `
      ${staleHtml}
      <div class="p-2.5 rounded-lg bg-[#15120e] border border-stone-800 space-y-1 text-[11px]">
        <div>容器与共享域：<strong class="text-amber-200">${escapeHtmlSafe(preview.containerLabel)}</strong> · <span class="text-emerald-300">${escapeHtmlSafe(preview.realmLabel)}</span></div>
        <div>作用范围：<strong class="text-stone-200">${escapeHtmlSafe(preview.scopeDescription)}</strong></div>
        <div>生效条件：<span class="text-[#cbb894]">${escapeHtmlSafe(preview.filterTagsSummary)}</span></div>
      </div>
      ${hlWarnHtml}
      ${blockerHtml}
      ${outOfScopeBestHtml}
      ${autoLockHtml}
      ${processListHtml}
      ${skippedHtml}
      ${yieldHtml}
    `;
  },

  confirmActiveBatchCommit(): void {
    const preview = this.activeBatchPreview;
    if (!preview) return;
    const cid = preview.containerId;
    const res = commitBatchOperation(preview, this.filters[cid]);
    if (!res.ok) {
      if (res.abortCode === 'already_committed') return;
      if (res.abortCode === 'state_changed' && res.refreshedPreview) {
        // §6.2 范围、结果或收益变化时中止并刷新预览，零副作用！
        this.activeBatchPreview = res.refreshedPreview;
        this.renderBatchPreviewModal(res.refreshedPreview, res.abortMessage || '状态已变化，请重新确认');
        _deps?.showToast(res.abortMessage || '目标状态已变化，已中止提交并刷新预览', 'warn');
        return;
      }
      _deps?.showToast(res.abortMessage || '当前无可提交项目', 'warn');
      return;
    }

    SoundFx.socketClink();
    const y = res.actualYield;
    if (preview.multiSelectMode) {
      this.exitMultiSelect();
    }
    this.closeBatchPreviewModal(true);

    if (preview.kind === 'multiselect_transfer') {
      const dstLbl = preview.transferTargetContainer === 'stash' ? '共享仓库' : '随身背包';
      _deps?.showToast(`⇄ 已安全转移 ${res.processedCount} 件装备至${dstLbl}`, 'gold');
    } else if (preview.kind === 'lock_valuables' || preview.kind === 'multiselect_lock') {
      _deps?.showToast(`🔒 已锁定保护 ${res.processedCount} 件装备`, 'gold');
    } else if (preview.kind === 'multiselect_unlock') {
      _deps?.showToast(`🔓 已解锁 ${res.processedCount} 件装备`, 'info');
    } else {
      const emberTxt = y.ember > 0 ? ` · 余烬+${y.ember}` : '';
      const lockTxt = res.autoLockedCount > 0 ? `（自动加锁最佳 ${res.autoLockedCount} 件）` : '';
      _deps?.pushLog(
        `⚒【${preview.title}】处理 ${res.processedCount} 件${lockTxt} → 金币 +${y.gold.toLocaleString()} · 粉尘 +${y.dust} · 碎块 +${y.shard}${emberTxt}`,
        'text-amber-300 font-semibold'
      );
      _deps?.showToast(
        `已完成：处理 ${res.processedCount} 件${lockTxt} → 金币+${y.gold.toLocaleString()} / 粉尘+${y.dust} / 碎块+${y.shard}${emberTxt}`,
        'gold'
      );
    }
    _deps?.renderAll();
  },

  // ==========================================================================
  // P2 戒指 / 双持穿戴合法槽位选择 & 可立即制作符语查看与提交复核 (§4.1 & §4.2)
  // ==========================================================================

  handlePrimaryEquipAction(item: any, trigger?: HTMLElement | null): void {
    if (!item || !item.identified) return;
    const found = findItemAnywhere(item.uid);
    if (!found || found.loc === 'equipped') return;

    // 随从配装分栏优先给当前随从穿戴
    if (this.leftActor === 'merc' || String(BASES[item.baseId]?.slot || '').startsWith('merc_')) {
      const mOpt = resolveMercEquipOption(item);
      if (!mOpt) {
        _deps?.showToast('该装备不适用于当前契约随从', 'warn');
        return;
      }
      if (!mOpt.canEquip) {
        _deps?.showToast(mOpt.failReason, 'warn');
        return;
      }
      this.executeEquipToExactSlot(item.uid, mOpt.slot);
      return;
    }

    const res = resolveLegalHeroEquipOptions(item);
    if (res.legalOptions.length === 0) {
      _deps?.showToast(res.primaryFailReason, 'warn');
      return;
    }
    // §4.1 没有第二合法选项时直接执行！
    if (!res.requiresSlotPicker || res.legalOptions.length === 1) {
      this.executeEquipToExactSlot(item.uid, res.legalOptions[0].slot);
      return;
    }

    // 存在 2 个合法穿戴位置（左右戒指 或 主副手双持武器）：弹出位置选择，分别展示将替换的装备与净对比
    const ux = _deps?.getRuinsUx?.();
    const html = `
      <div class="text-[11px] text-stone-300">为 <strong class="${_deps?.qualityCssClass(item) || ''}">${escapeHtmlSafe(item.displayName)}</strong> 选择穿戴槽位：</div>
      <div class="space-y-2">
        ${res.legalOptions
          .map(opt => {
            const diffBlock =
              ux && opt.replacedItem
                ? ux.buildSingleSlotDiffBlock(item, opt.replacedItem, opt.slot === 'ring_2' ? 'ring' : opt.slot, opt.slotLabel)
                : `<div class="text-emerald-300 text-[11px]">▲ 槽位当前空置，穿戴享纯正向增益</div>`;
            return `
              <button type="button" data-ctx-equip-slot="${opt.slot}" data-ctx-equip-uid="${item.uid}" class="w-full p-3 rounded-lg border border-amber-600/60 bg-[#17130e] hover:bg-[#241c12] text-left space-y-1 transition pd-touch-target">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-amber-200">穿戴至【${escapeHtmlSafe(opt.slotLabel)}】</span>
                  <span class="text-[11px] text-stone-300">替换：<strong>${escapeHtmlSafe(opt.replacedLabel)}</strong></span>
                </div>
                <div class="text-[11px] mono-num">${diffBlock}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
    this.openContextModal('equip_slot_picker', '选择穿戴位置', html, trigger);
  },

  executeEquipToExactSlot(itemUid: string, targetSlot: string): boolean {
    const found = findItemAnywhere(itemUid);
    if (!found || found.loc === 'equipped') return false;
    const { item, loc, idx } = found;
    if (!item.identified) {
      _deps?.showToast('请先鉴定该装备后再穿戴', 'warn');
      return false;
    }
    const eqChk = checkCanEquipToTarget(item, targetSlot);
    if (!eqChk.ok) {
      _deps?.showToast(eqChk.reason, 'warn');
      return false;
    }
    const prev = Game.equipped[targetSlot];
    if (loc === 'bag') Game.bag.splice(idx, 1);
    else Game.stash.splice(idx, 1);
    if (prev) returnReplacedGearToSafeContainer(prev);
    Game.equipped[targetSlot] = item;
    if (targetSlot === 'weapon' || targetSlot === 'alt_weapon') {
      reconcileIncompatibleOffhand(targetSlot);
    }
    syncLiveVitalsToAggregatedCaps();
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
    document.getElementById('invContextActionModal')?.classList.add('hidden');
    this.contextModalKind = null;
    if (isSingleColumnViewport()) {
      this.closeMobileInspectorSheet(false);
    }
    _deps?.showToast(
      `已装备【${item.displayName}】至${targetSlot.startsWith('merc_') ? getActiveMercSpec().shortTab : '主角'}槽位`,
      'gold'
    );
    _deps?.renderAll();
    return true;
  },

  openRunewordRecipeListModal(itemUid: string, trigger?: HTMLElement | null): void {
    const found = findItemAnywhere(itemUid);
    if (!found) return;
    const { item, loc } = found;
    const matching = getMatchingRunewordsForBlankBase(item);
    if (matching.length === 0) return;
    const evals = matching.map(rw => evaluateRunewordRecipeReadiness(item, rw, loc));
    const html = `
      <div class="text-[11px] text-stone-300">目标底材：<strong class="${_deps?.qualityCssClass(item) || ''}">${escapeHtmlSafe(item.displayName)}</strong> (${item.sockets} 孔空白底材 · 点击查看不扣材料)</div>
      <div class="space-y-2">
        ${evals
          .map(ev => {
            const seqNames = ev.rw.seq.map((rid: string) => RUNE_MAP[rid]?.name.split(' ')[0] || rid).join(' + ');
            return `
              <div class="p-2.5 rounded-lg border ${ev.canCraftNow ? 'border-amber-500/75 bg-[#19140d]' : 'border-stone-800 bg-[#13110e] opacity-80'} space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold q-unique">${escapeHtmlSafe(ev.rw.name)}</span>
                  <span class="text-[10px] mono-num ${ev.canCraftNow ? 'text-emerald-300 font-bold' : 'text-stone-400'}">${ev.canCraftNow ? `✦ 材料齐备 · 成装 Lv.${ev.maxReqLvl}` : escapeHtmlSafe(ev.failReason)}</span>
                </div>
                <div class="text-[11px] text-amber-200/90 mono-num">符文序：${escapeHtmlSafe(seqNames)}</div>
                <div class="text-[11px] text-stone-400">${escapeHtmlSafe(ev.rw.desc)}</div>
                <div class="pt-1 flex justify-end">
                  <button type="button" data-open-rw-confirm="${ev.rw.id}" data-rw-host-uid="${item.uid}" class="${ev.canCraftNow ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1 text-xs pd-touch-target">
                    查看消耗与制作 →
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.openContextModal('rw_recipes', `适配符文之语配方 (${evals.length})`, html, trigger);
  },

  openRunewordConfirmModal(itemUid: string, rwId: string, trigger?: HTMLElement | null): void {
    // §4.2 单击查看绝不扣料！展示目标 UID 物品、材料明细与消耗，提交时复核
    const found = findItemAnywhere(itemUid);
    const rw = RUNEWORDS.find((x: any) => x.id === rwId);
    if (!found || !rw) return;
    const { item, loc } = found;
    this.pendingRwId = rwId;
    const ev = evaluateRunewordRecipeReadiness(item, rw, loc);
    const seqVisual = rw.seq
      .map((rid: string, idx: number) => `<span class="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-600/60 q-rune text-[11px] mono-num">${idx + 1}. ${escapeHtmlSafe(RUNE_MAP[rid]?.name || rid)}</span>`)
      .join(' ');
    const html = `
      <div class="p-2.5 rounded-lg bg-[#15110d] border border-stone-800 space-y-1 text-[11px] mono-num">
        <div>目标底材：<strong class="${_deps?.qualityCssClass(item) || ''}">${escapeHtmlSafe(item.displayName)}</strong></div>
        <div>底材位置与标识：${loc === 'bag' ? '随身背包' : loc === 'stash' ? '共享仓库' : '已穿戴'} · ${item.sockets} 孔空白 · 成装需求 Lv.${ev.maxReqLvl}</div>
      </div>
      <div class="p-2.5 rounded-lg bg-[#18130d] border border-amber-700/60 space-y-2">
        <div class="font-bold q-unique text-sm">${escapeHtmlSafe(rw.name)}</div>
        <div class="text-[11px] text-stone-300">${escapeHtmlSafe(rw.desc)}</div>
        <div class="text-[11px] text-amber-200">镶嵌顺序：</div>
        <div class="flex flex-wrap gap-1">${seqVisual}</div>
        <div class="border-t border-stone-800 pt-2 space-y-1 text-[11px] mono-num">
          <div class="text-stone-400">符文消耗核对（同一符文多颗将合计校验）：</div>
          ${ev.runeRequirements
            .map(
              r => `
            <div class="flex items-center justify-between">
              <span class="q-rune">${escapeHtmlSafe(r.runeName)}</span>
              <span class="${r.ok ? 'text-emerald-300' : 'text-red-400 font-bold'}">需 ${r.need} 枚 / 当前持有 ${r.owned} 枚 ${r.ok ? '✓' : '✗'}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
      ${!ev.canCraftNow ? `<div class="p-2 rounded bg-red-950/60 border border-red-700/70 text-red-200 text-[11px]">⚠ ${escapeHtmlSafe(ev.failReason)}</div>` : ''}
      <div class="flex items-center justify-end gap-2 pt-1">
        <button type="button" data-close-ctx-modal="1" class="ruin-btn px-3 py-1.5 text-xs pd-touch-target">取消（不扣料）</button>
        <button type="button" data-commit-rw-craft="${rw.id}" data-rw-host-uid="${item.uid}" ${!ev.canCraftNow ? 'disabled' : ''} class="px-3.5 py-1.5 rounded text-xs font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 disabled:opacity-35 disabled:cursor-not-allowed pd-touch-target">
          确认消耗符文并制作
        </button>
      </div>
    `;
    this.openContextModal('rw_confirm', '符文之语制作复核', html, trigger);
  },

  commitRunewordCraft(itemUid: string, rwId: string): void {
    // §4.2 & M03 提交时重新复核目标 UID、空白未腐化孔位、重复符文库存与穿戴等级；过期操作立即拒绝零扣料
    const found = findItemAnywhere(itemUid);
    const rw = RUNEWORDS.find((x: any) => x.id === rwId);
    if (!found || !rw) {
      _deps?.showToast('目标底材已转移或不存在，制作已安全中止（未消耗符文）', 'error');
      document.getElementById('invContextActionModal')?.classList.add('hidden');
      return;
    }
    const ev = evaluateRunewordRecipeReadiness(found.item, rw, found.loc);
    if (!ev.canCraftNow) {
      _deps?.showToast(`材料或底材状态已变更，已拒绝过期制作：${ev.failReason}`, 'error');
      this.openRunewordConfirmModal(itemUid, rwId);
      return;
    }
    const ux = _deps?.getRuinsUx?.();
    document.getElementById('invContextActionModal')?.classList.add('hidden');
    this.contextModalKind = null;
    this.pendingRwId = null;
    if (ux && typeof ux.executeAutoFillRuneword === 'function') {
      ux.executeAutoFillRuneword(found.item, rwId);
    }
  },

  // ==========================================================================
  // P2 四类造物迁至赫拉迪姆祭坛 + 目标预选与原路返回恢复 (§4.2 & M04)
  // ==========================================================================

  navigateToAltarCreation(craftKind: AltarCraftKind, targetUid: string | null = null, workshopTabOverride?: string): void {
    this.ensureSessionConsistency();
    this.saveCurrentGridScroll();
    this.closeAllInventoryOverlays(false);

    const realmInfo = getActiveRealmContextInfo();
    const activeContainer = this.getActiveEquipContainer();
    let selKind: AltarReturnContext['returnSelectedKind'] = null;
    let selId: string | null = null;
    let selCharmSrc: 'placed' | 'reserve' | undefined;

    if (Game.selectedItemUid && this.selectedSpecial) {
      this.selectedSpecial = null;
    }
    if (this.selectedSpecial) {
      selKind = this.selectedSpecial.kind;
      selId =
        this.selectedSpecial.kind === 'charm'
          ? this.selectedSpecial.uid
          : this.selectedSpecial.kind === 'rune'
            ? this.selectedSpecial.runeId
            : this.selectedSpecial.ref;
      if (this.selectedSpecial.kind === 'charm') selCharmSrc = this.selectedSpecial.source;
    } else if (Game.selectedItemUid) {
      selKind = 'item';
      selId = Game.selectedItemUid;
    }

    // §4.2 转场只传操作类型、目标 UID（如有）和返回位置，绝不复制装备对象！
    this.altarReturnContext = {
      slotId: realmInfo.slotId,
      realmKey: realmInfo.realmKey,
      craftKind,
      targetUid: targetUid || null,
      returnPane: this.rightPane,
      returnMaterialSubTab: this.materialSubTab,
      returnLeftActor: this.leftActor,
      returnFilterSnapshot: cloneContainerFilterState(this.filters[activeContainer]),
      returnScrollTop: this.scrollTopByContainer[activeContainer] || 0,
      returnSelectedKind: selKind,
      returnSelectedId: selId,
      returnCharmSource: selCharmSrc,
    };

    if (craftKind === 'item_workshop') {
      Game.workshopTab = workshopTabOverride || Game.workshopTab || 'runeword';
    } else {
      Game.workshopTab = 'relic_creation';
      this.altarCreationFocus.craftKind = craftKind;
      this.altarCreationFocus.disappearedWarning = '';
      if (craftKind === 'charm_reroll_gc') {
        const eligibleGcs = (Stage6Runtime.reserveCharms || []).filter(
          (c: any) => c && Stage6Runtime.canRerollGrandCharm(c)
        );
        if (targetUid) {
          if (eligibleGcs.some((c: any) => c.uid === targetUid)) {
            this.altarCreationFocus.selectedGcUid = targetUid;
          } else {
            this.altarCreationFocus.selectedGcUid = null;
            this.altarCreationFocus.disappearedWarning = '原指定的 1×3 超大板已不在备用匣中，请手动重新选择目标';
          }
        } else {
          this.altarCreationFocus.selectedGcUid = null;
        }
      } else {
        // §5.5 无目标造物分段不得继承大板洗练分段 UID
        this.altarCreationFocus.selectedGcUid = null;
      }
    }

    _deps?.onNavigateToAltarWorkshop?.(craftKind, targetUid, workshopTabOverride);
    _deps?.syncWorkshopTabStyles();
    _deps?.switchMainTab('workshop');
  },

  returnFromAltarToInventory(): void {
    _deps?.onLeaveAltarWorkshop?.();
    const ctx = this.altarReturnContext;
    this.altarReturnContext = null;
    if (!ctx) {
      _deps?.switchMainTab('inventory');
      return;
    }

    const nowInfo = getActiveRealmContextInfo();
    if (ctx.slotId !== nowInfo.slotId || ctx.realmKey !== nowInfo.realmKey) {
      // §4.2 跨角色或共享域变化时丢弃旧上下文
      _deps?.showToast('角色或共享域已切换，已打开当前角色默认行囊', 'info');
      _deps?.switchMainTab('inventory');
      return;
    }

    this.rightPane = ctx.returnPane;
    if (ctx.returnPane === 'bag' || ctx.returnPane === 'stash') {
      Game.inventoryTab = ctx.returnPane;
      this.filters[ctx.returnPane] = cloneContainerFilterState(ctx.returnFilterSnapshot);
      Game.invSearchQuery = this.filters[ctx.returnPane].searchQuery || '';
      this.scrollTopByContainer[ctx.returnPane] = ctx.returnScrollTop || 0;
    }
    this.materialSubTab = ctx.returnMaterialSubTab;
    this.leftActor = ctx.returnLeftActor;
    this.closeAllInventoryOverlays(false);

    // 校验原选中目标是否仍然有效且符合原容器当前筛选（失效则清空详情并提示，绝不自动选中邻近物品！）
    this.inspectorStaleNotice = '';
    if (ctx.returnSelectedKind === 'item' && ctx.returnSelectedId) {
      const found = findItemAnywhere(ctx.returnSelectedId);
      let stillValid = Boolean(found);
      if (stillValid && (ctx.returnPane === 'bag' || ctx.returnPane === 'stash')) {
        if (found!.loc !== ctx.returnPane && found!.loc !== 'equipped') {
          stillValid = false;
        } else if (found!.loc === ctx.returnPane) {
          const container = ctx.returnPane === 'bag' ? Game.bag : Game.stash;
          const pipe = evaluateContainerPipeline(container, ctx.returnPane, this.filters[ctx.returnPane]);
          if (!pipe.displayUids.includes(ctx.returnSelectedId)) {
            stillValid = false;
          }
        }
      }
      if (stillValid) {
        Game.selectedItemUid = ctx.returnSelectedId;
        this.selectedSpecial = null;
      } else {
        Game.selectedItemUid = null;
        this.selectedSpecial = null;
        this.inspectorStaleNotice = '原选中装备已在祭坛消耗、转移或不再符合当前筛选条件（未自动替换选中邻近装备）';
        _deps?.showToast('原选中目标已变更或不再匹配当前筛选，已清空详情选中态', 'info');
      }
    } else if (ctx.returnSelectedKind === 'charm' && ctx.returnSelectedId) {
      const inPlaced = (Stage6Runtime.placedCharms || []).some((p: any) => p?.charm?.uid === ctx.returnSelectedId);
      const inReserve = (Stage6Runtime.reserveCharms || []).some((c: any) => c?.uid === ctx.returnSelectedId);
      Game.selectedItemUid = null;
      if (inPlaced || inReserve) {
        this.selectedSpecial = {
          kind: 'charm',
          uid: ctx.returnSelectedId,
          source: inPlaced ? 'placed' : 'reserve',
        };
      } else {
        this.selectedSpecial = null;
        this.inspectorStaleNotice = '原选中护身符已被转移或拆解，已清空选中状态';
      }
    } else if (ctx.returnSelectedKind === 'jewel' && ctx.returnSelectedId) {
      Game.selectedItemUid = null;
      const exists = this.resolveJewelObject(ctx.returnSelectedId) !== null;
      if (exists) {
        this.selectedSpecial = { kind: 'jewel', ref: ctx.returnSelectedId };
      } else {
        this.selectedSpecial = null;
        this.inspectorStaleNotice = '原选中宝珠已镶嵌或拆解，已清空选中状态';
      }
    } else if (ctx.returnSelectedKind === 'rune' && ctx.returnSelectedId) {
      Game.selectedItemUid = null;
      this.selectedSpecial = { kind: 'rune', runeId: ctx.returnSelectedId };
    } else {
      Game.selectedItemUid = null;
      this.selectedSpecial = null;
    }

    _deps?.switchMainTab('inventory');
    if (ctx.returnPane === 'bag' || ctx.returnPane === 'stash') {
      this.restoreGridScroll(ctx.returnPane);
    }
  },

  renderWorkshopReturnBanner(): void {
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('workshopReturnContextBanner');
    if (!banner) return;
    this.ensureSessionConsistency();
    const ctx = this.altarReturnContext;
    if (!ctx) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }
    const paneNameMap: Record<InvRightPaneId, string> = {
      bag: '随身背包',
      stash: '共享仓库',
      charms: '护符匣',
      materials: ctx.returnMaterialSubTab === 'jewels' ? '材料 · 宝珠' : ctx.returnMaterialSubTab === 'runes' ? '材料 · 符文' : '材料 · 通货',
    };
    const craftLabelMap: Record<AltarCraftKind, string> = {
      charm_infuse: '圣物造物 · 护符灌注',
      charm_reroll_gc: '圣物造物 · 大板洗练',
      jewel_carve: '圣物造物 · 宝珠雕琢',
      jewel_keystone: '圣物造物 · 基石凝练',
      item_workshop: '装备改造联动',
    };
    let liveTargetLabel = craftLabelMap[ctx.craftKind] || '祭坛工艺';
    if (ctx.targetUid) {
      if (ctx.craftKind === 'charm_reroll_gc') {
        const ch = this.resolveCharmObject(ctx.targetUid);
        liveTargetLabel = ch ? `${liveTargetLabel}（目标：${ch.charm.name}）` : `${liveTargetLabel}（原指定大板已变更）`;
      } else {
        const f = findItemAnywhere(ctx.targetUid);
        liveTargetLabel = f ? `${liveTargetLabel}（目标：${f.item.displayName}）` : `${liveTargetLabel}（原指定装备已变更）`;
      }
    }
    banner.classList.remove('hidden');
    banner.innerHTML = `
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-altar-return="back" class="pd-ws-btn pd-ws-btn-primary pd-ws-btn-compact">← 返回行囊</button>
        <span class="text-xs text-[#D4CAB9]">来源：<strong class="text-[#E6CF9E]">${escapeHtmlSafe(paneNameMap[ctx.returnPane])}</strong> · ${escapeHtmlSafe(liveTargetLabel)}</span>
      </div>
      <div class="flex items-center gap-1.5 ml-auto">
        <button type="button" data-altar-return="dismiss" class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact" title="丢弃返回上下文并留在祭坛">关闭 ×</button>
      </div>
    `;
  },

  renderRelicCreationWorkshop(area: HTMLElement): void {
    const mats = Game.drawer.materials || {};
    const dust = mats.arcane_dust || 0;
    const wsShard = mats.worldstone_shard || 0;
    const sl =
      typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    const heroLvl = sl ? sl.level || 1 : 85;
    const diffId = sl ? sl.difficulty || 'normal' : 'hell';
    const focusKind = this.altarCreationFocus.craftKind;

    const eligibleGcs = (Stage6Runtime.reserveCharms || []).filter(
      (c: any) => c && Stage6Runtime.canRerollGrandCharm(c)
    );
    // M04: 若之前选中的 targetUid 已消失，绝不悄悄替换成邻居大板！记录警示并置空等待手动重选
    if (
      this.altarCreationFocus.selectedGcUid &&
      !eligibleGcs.some((c: any) => c.uid === this.altarCreationFocus.selectedGcUid)
    ) {
      this.altarCreationFocus.selectedGcUid = null;
      this.altarCreationFocus.disappearedWarning = '原选中的 1×3 超大板已不在备用匣中（可能已摆入矩阵或被拆解），请重新选择目标';
    }
    const selectedGc = eligibleGcs.find((c: any) => c.uid === this.altarCreationFocus.selectedGcUid) || null;
    const customJewels = Array.isArray(Game.drawer.customJewels) ? Game.drawer.customJewels.filter(Boolean) : [];
    const latestCharm = (Stage6Runtime.reserveCharms || [])[0] || null;
    const latestJewel = customJewels[0] || null;
    const ksUnlocked = heroLvl >= 60 && diffId !== 'normal';

    const cardHighlight = (k: AltarCraftKind) =>
      focusKind === k ? 'border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.22)]' : 'border-stone-800';

    area.innerHTML = `
      <div class="space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 mono-num">
          <span class="gothic-title font-bold text-indigo-200">🧿 赫拉迪姆护符灌注 · 大板洗练 · 宝珠雕琢祭坛</span>
          <span class="text-stone-300">奥术粉尘: <strong class="text-sky-300">${dust}</strong> · 世界之石碎片: <strong class="q-corrupt">${wsShard}</strong> · 备用护符: <strong>${(Stage6Runtime.reserveCharms || []).length}</strong> · 宝珠匣: <strong>${customJewels.length}/60</strong></span>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <!-- 1. 护符灌注 -->
          <div class="p-3.5 rounded-xl bg-stone-950 border ${cardHighlight('charm_infuse')} space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="gothic-title text-sm font-bold text-indigo-200">✦ 1. 奥术粉尘灌注护身符</span>
                <span class="mono-num text-[11px] text-sky-300">消耗 6 奥术粉尘</span>
              </div>
              <p class="text-[11px] text-stone-400">随机抽取 1×1 小符 / 1×2 大符 / 1×3 超大板（11 类前缀 × 7 类后缀独立变量，满变或 +1 技能大板自动加锁并收入备用护符匣）。</p>
              ${
                latestCharm
                  ? `<div class="p-2 rounded bg-black/60 border border-stone-800 text-[11px] mono-num">备用匣最新：<strong class="text-amber-200">${escapeHtmlSafe(latestCharm.name)}</strong> · <span class="text-stone-400">${escapeHtmlSafe(latestCharm.desc || '')}</span></div>`
                  : ''
              }
            </div>
            <button type="button" data-altar-create-act="charm_infuse" ${dust < 6 ? 'disabled' : ''} class="w-full py-2 rounded-lg font-bold bg-indigo-900/90 hover:bg-indigo-800 border border-indigo-400/70 text-indigo-50 disabled:opacity-35 disabled:cursor-not-allowed transition pd-touch-target">
              + 消耗 6 粉尘灌注新护身符
            </button>
          </div>

          <!-- 2. 1×3 超大板洗练 -->
          <div class="p-3.5 rounded-xl bg-stone-950 border ${cardHighlight('charm_reroll_gc')} space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="gothic-title text-sm font-bold text-amber-200">↻ 2. 1×3 超大型护身符重洗</span>
                <span class="mono-num text-[11px] text-sky-300">消耗 4 奥术粉尘</span>
              </div>
              <p class="text-[11px] text-stone-400">选择备用护符匣中的未锁定的普通 1×3 超大板重洗词缀（追梦 +1 专精技能 + 45 巨神生命；唯一破免板/基德板不可洗练）。</p>
              ${
                this.altarCreationFocus.disappearedWarning
                  ? `<div class="p-2 rounded bg-amber-950/80 border border-amber-500/80 text-[11px] text-amber-200">⚠ ${escapeHtmlSafe(this.altarCreationFocus.disappearedWarning)}</div>`
                  : ''
              }
              <div class="max-h-32 overflow-y-auto space-y-1 pr-1">
                ${
                  eligibleGcs.length > 0
                    ? eligibleGcs
                        .map((gc: any) => {
                          const on = selectedGc && selectedGc.uid === gc.uid;
                          return `
                            <button type="button" data-altar-select-gc="${gc.uid}" class="w-full text-left p-2 rounded border text-[11px] mono-num transition ${
                              on ? 'bg-amber-950/60 border-amber-400 text-amber-100 font-bold' : 'bg-stone-900 border-stone-800 text-stone-300 hover:border-stone-600'
                            }">
                              <div class="flex items-center justify-between gap-2">
                                <span class="truncate">${on ? '★ ' : ''}${gc.locked ? '🔒 ' : ''}${escapeHtmlSafe(gc.name)}</span>
                                <span class="text-[10px] text-stone-400 shrink-0">iLvl ${gc.ilvl || 85}</span>
                              </div>
                            </button>
                          `;
                        })
                        .join('')
                    : '<div class="p-2 rounded bg-stone-900 text-[11px] text-stone-500">备用护符匣中暂无未锁定的普通 1×3 超大型护身符（若在 10×4 矩阵中请先卸回备用匣，或先在左侧灌注获取）</div>'
                }
              </div>
            </div>
            <button type="button" data-altar-create-act="charm_reroll_gc" ${!selectedGc || dust < 4 ? 'disabled' : ''} class="w-full py-2 rounded-lg font-bold bg-amber-900/90 hover:bg-amber-800 border border-amber-400/70 text-amber-50 disabled:opacity-35 disabled:cursor-not-allowed transition pd-touch-target">
              ${selectedGc ? `↻ 消耗 4 粉尘重洗【${escapeHtmlSafe(selectedGc.name)}】` : '请先选择一枚 1×3 超大板'}
            </button>
          </div>

          <!-- 3. 宝珠雕琢 -->
          <div class="p-3.5 rounded-xl bg-stone-950 border ${cardHighlight('jewel_carve')} space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="gothic-title text-sm font-bold text-amber-200">❖ 3. 奥术粉尘雕琢宝珠</span>
                <span class="mono-num text-[11px] text-sky-300">消耗 15 奥术粉尘</span>
              </div>
              <p class="text-[11px] text-stone-400">按当前角色等级 (Lv.${heroLvl}) 与难度阶梯雕琢：普通出亮金珠；噩梦且 Lv.36+ 开放 12% 彩虹刻面暗金珠；地狱且 Lv.75+ 开放 1.2% ★基石神珠。</p>
              ${
                latestJewel
                  ? `<div class="p-2 rounded bg-black/60 border border-stone-800 text-[11px] mono-num">宝珠匣最新：<strong class="${latestJewel.tier === 'keystone' ? 'q-keystone' : latestJewel.tier === 'unique' ? 'q-unique' : 'q-rare'}">${escapeHtmlSafe(latestJewel.name)}</strong> · <span class="text-stone-400">${escapeHtmlSafe(latestJewel.desc)}</span></div>`
                  : ''
              }
            </div>
            <button type="button" data-altar-create-act="jewel_carve" ${dust < 15 ? 'disabled' : ''} class="w-full py-2 rounded-lg font-bold ruin-btn-ember disabled:opacity-35 disabled:cursor-not-allowed transition pd-touch-target">
              ❖ 消耗 15 粉尘雕琢宝珠
            </button>
          </div>

          <!-- 4. 世界石基石凝练 -->
          <div class="p-3.5 rounded-xl bg-stone-950 border ${cardHighlight('jewel_keystone')} space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="gothic-title text-sm font-bold text-fuchsia-200">★ 4. 世界石定向凝练基石神珠</span>
                <span class="mono-num text-[11px] text-fuchsia-300">45 粉尘 + 1 世界石</span>
              </div>
              <p class="text-[11px] text-stone-400">终局定向凝练（需角色达到噩梦/地狱难度且 Lv.60+）：100% 必出【★基石机制神珠】或【四系 5/5 彩虹刻面暗金珠】。</p>
              <div class="text-[11px] mono-num ${ksUnlocked ? 'text-emerald-300' : 'text-amber-300'}">
                ${ksUnlocked ? `✓ 当前角色已满足凝练门槛 (Lv.${heroLvl})` : `🔒 需噩梦/地狱难度且 Lv.60+（当前 Lv.${heroLvl} · ${diffId}）`}
              </div>
            </div>
            <button type="button" data-altar-create-act="jewel_keystone" ${!ksUnlocked || dust < 45 || wsShard < 1 ? 'disabled' : ''} class="w-full py-2 rounded-lg font-bold bg-purple-950/90 hover:bg-purple-900 border border-fuchsia-400/75 text-fuchsia-100 disabled:opacity-35 disabled:cursor-not-allowed transition pd-touch-target">
              ★ 消耗 45 粉尘 + 1 世界石凝练基石珠
            </button>
          </div>
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 护符 / 符文 / 宝珠 辅助查询与统一检视台渲染 (§4.1 & §4.2 & §5)
  // ==========================================================================

  resolveCharmObject(uid: string): { charm: any; source: 'placed' | 'reserve' } | null {
    const p = (Stage6Runtime.placedCharms || []).find((x: any) => x?.charm?.uid === uid);
    if (p) return { charm: p.charm, source: 'placed' };
    const r = (Stage6Runtime.reserveCharms || []).find((x: any) => x?.uid === uid);
    if (r) return { charm: r, source: 'reserve' };
    return null;
  },

  resolveJewelObject(ref: string): { kind: 'custom' | 'static'; jewel: any; count: number } | null {
    if (!ref) return null;
    if (ref.startsWith('custom:')) {
      const uid = ref.slice('custom:'.length);
      const cj = (Game.drawer?.customJewels || []).find((x: any) => x && x.uid === uid);
      return cj ? { kind: 'custom', jewel: cj, count: 1 } : null;
    }
    if (ref.startsWith('static:')) {
      const id = ref.slice('static:'.length);
      const jw = JEWEL_MAP[id] || HORADRIC_JEWELS.find((x: any) => x.id === id);
      const cnt = Number(Game.drawer?.jewels?.[id]) || 0;
      return jw && cnt > 0 ? { kind: 'static', jewel: jw, count: cnt } : null;
    }
    return null;
  },

  selectEquipmentUid(uid: string, trigger?: HTMLElement | null): void {
    this.selectedSpecial = null;
    this.inspectorStaleNotice = '';
    if (Game.selectedItemUid !== uid) {
      this.inlineForgeExpanded = false;
      this.inspectorMoreOpen = false;
      (Game as any)._armedSalvageUid = '';
      (Game as any)._armedGolemUid = '';
    }
    const fObj = findItemAnywhere(uid);
    if (fObj && fObj.item._isNewLoot) delete fObj.item._isNewLoot;
    Game.selectedItemUid = uid;
    this.openMobileInspectorSheetIfNeeded(trigger);
    _deps?.renderInventoryView();
  },

  selectSpecialObject(obj: SpecialInspectObject, trigger?: HTMLElement | null): void {
    Game.selectedItemUid = null;
    this.selectedSpecial = obj;
    this.inspectorStaleNotice = '';
    this.inlineForgeExpanded = false;
    this.inspectorMoreOpen = false;
    (Game as any)._armedSalvageUid = '';
    (Game as any)._armedGolemUid = '';
    this.openMobileInspectorSheetIfNeeded(trigger);
    _deps?.renderInventoryView();
  },

  renderUnifiedInspector(): void {
    if (typeof document === 'undefined' || !_deps) return;
    const box = document.getElementById('itemInspectorBox');
    if (!box) return;

    // 若外部（合成/赌博/掉落跳转等）已新赋值 Game.selectedItemUid，则自动清除旧的护符/符文/宝珠选中态
    if (Game.selectedItemUid && this.selectedSpecial) {
      this.selectedSpecial = null;
    }

    // 1. 优先检查护符 / 符文 / 宝珠非装备选中态 (§4.1 & §7)
    if (this.selectedSpecial) {
      const spKey = `${this.selectedSpecial.kind}:${
        this.selectedSpecial.kind === 'charm'
          ? this.selectedSpecial.uid
          : this.selectedSpecial.kind === 'rune'
            ? this.selectedSpecial.runeId
            : this.selectedSpecial.ref
      }`;
      if (this.lastInspectedKey !== spKey) {
        this.lastInspectedKey = spKey;
        this.inlineForgeExpanded = false;
        this.inspectorMoreOpen = false;
      }
      if (this.renderSpecialObjectInspector(box, this.selectedSpecial)) {
        return;
      }
      this.selectedSpecial = null;
    }

    // 2. 装备检视态
    const found = Game.selectedItemUid ? findItemAnywhere(Game.selectedItemUid) : null;
    if (!found) {
      if (Game.selectedItemUid) Game.selectedItemUid = null;
      this.lastInspectedKey = '';
      this.inlineForgeExpanded = false;
      this.inspectorMoreOpen = false;
      box.removeAttribute('data-mob-sheet-open');
      document.getElementById('mobInvSheetBackdrop')?.classList.add('hidden');
      const noticeHtml = this.inspectorStaleNotice
        ? `<div class="p-2.5 mb-2 rounded-lg bg-amber-950/50 border border-amber-700/60 text-[11px] text-amber-200">${escapeHtmlSafe(this.inspectorStaleNotice)}</div>`
        : '';
      box.innerHTML = `
        <div class="my-auto py-4 text-xs text-stone-500 space-y-1">
          ${noticeHtml}
          <div>点击任意装备、护符、符文或宝珠，查看详情与可执行操作</div>
        </div>
      `;
      return;
    }

    const { item, loc } = found;
    const objKey = `item:${item.uid}`;
    if (this.lastInspectedKey !== objKey) {
      // §4.1 选择新 UID 后收起旧气泡、旧加工面板和旧确认状态
      this.lastInspectedKey = objKey;
      this.inlineForgeExpanded = false;
      this.inspectorMoreOpen = false;
      this.pendingRwId = null;
    }

    if (item._isNewLoot) delete item._isNewLoot;
    const base = BASES[item.baseId] || { name: item.baseId, slot: '' };
    const title = item.identified ? item.displayName : `未鉴定的 ${base.name}`;
    const ux = _deps.getRuinsUx();
    const browseList: string[] = Array.isArray(ux?._lastFilteredVaultUids) ? ux._lastFilteredVaultUids : [];
    const browseIdx = browseList.indexOf(item.uid);

    // 属性与插槽主体
    let statsHtml = '';
    if (!item.identified) {
      statsHtml = `<div class="py-5 text-red-300 text-xs font-semibold">未鉴定装备 · 鉴定后揭晓随机变量词缀与潜能（未鉴定前不可穿戴或改造）</div>`;
    } else {
      const modLines = (item.modifiers || [])
        .map((m: any) => {
          const cls =
            m.source === 'legendary_fused'
              ? 'q-fused font-semibold'
              : m.source === 'worldstone_corrupt'
                ? 'q-corrupt font-semibold'
                : 'q-magic';
          const prefix = m.source === 'legendary_fused' ? '◆ ' : m.source === 'worldstone_corrupt' ? '❖ ' : '';
          const rwRng = resolveRunewordModifierRange(item, m);
          const rngBadge = rwRng
            ? ` <span class="text-[10px] ${m.value >= rwRng[1] ? 'text-amber-300 font-bold' : 'text-stone-400'}">[${rwRng[0]}~${rwRng[1]}${m.value >= rwRng[1] ? ' ★满' : ''}]</span>`
            : '';
          return `<div class="${cls}">${prefix}${escapeHtmlSafe(formatStatLine(m.stat, m.value, item))}${rngBadge}</div>`;
        })
        .join('');

      const filledTokens = [
        ...(item.socketedRunes || [])
          .map((rid: string) => {
            const r = RUNE_MAP[rid];
            return r ? { label: `${r.name.split(' ')[0]} ${r.name.split(' ')[1]}`, cls: 'border-amber-500 bg-amber-950/80 q-rune' } : null;
          })
          .filter(Boolean),
        ...(item.socketedJewels || [])
          .map((jid: string) => {
            const jw = JEWEL_MAP[jid] || (Game.drawer?.customJewels || []).find((x: any) => x?.uid === jid) || item.socketedJewelMetas?.[jid];
            return jw ? { label: jw.short || jw.name, cls: 'border-fuchsia-400 bg-purple-950/85 text-fuchsia-200 font-semibold' } : null;
          })
          .filter(Boolean),
      ] as Array<{ label: string; cls: string }>;

      const runeCircles =
        item.sockets > 0
          ? `<div class="flex flex-wrap items-center justify-center gap-1.5 my-1.5">
              ${Array.from({ length: item.sockets })
                .map((_, idx) => {
                  const tok = filledTokens[idx];
                  return `<span class="px-2 py-0.5 rounded-full text-[10px] mono-num border ${tok ? tok.cls : 'border-stone-600 bg-stone-900 text-stone-500'}">${tok ? escapeHtmlSafe(tok.label) : '空孔'}</span>`;
                })
                .join('')}
            </div>`
          : '';

      const targetSlotForReq =
        this.leftActor === 'merc' && getMercTargetSlotForHeroGear(item)
          ? getMercTargetSlotForHeroGear(item)!
          : base.slot;
      const chk = checkCanEquipToTarget(item, targetSlotForReq);
      const r = chk.req;
      const classLine = chk.reqClassLabel
        ? `<div class="text-[11px] font-bold ${chk.okClass ? 'text-amber-300' : 'text-red-400'}">${
            chk.okClass ? `✦ (仅限 ${escapeHtmlSafe(chk.reqClassLabel)})` : `⚠ (仅限 ${escapeHtmlSafe(chk.reqClassLabel)} · 当前为 ${escapeHtmlSafe(chk.activePriName || chk.actorLabel)})`
          }</div>`
        : '';
      const reqParts = [`需等级 Lv.${r.reqLvl}${chk.curLvl < r.reqLvl ? ` (当前${chk.curLvl})` : ''}`];
      if (r.reqStr > 0) reqParts.push(`需力量 ${r.reqStr}${chk.curStr < r.reqStr ? ` (当前${chk.curStr})` : ''}`);
      if (r.reqDex > 0) reqParts.push(`需敏捷 ${r.reqDex}${chk.curDex < r.reqDex ? ` (当前${chk.curDex})` : ''}`);
      const statOk = chk.curLvl >= r.reqLvl && chk.curStr >= r.reqStr && chk.curDex >= r.reqDex;

      statsHtml = `
        <div class="space-y-0.5 text-xs mono-num my-1.5">
          ${item.defense ? `<div class="text-stone-200">防御力: <span class="text-white font-bold">${item.defense}</span></div>` : ''}
          ${item.weaponDamage ? `<div class="text-stone-200">武器伤害: <span class="text-white font-bold">${item.weaponDamage[0]} - ${item.weaponDamage[1]}</span></div>` : ''}
          <div class="text-[11px] text-stone-400">物品等级 ilvl ${item.ilvl} · 词缀等级 alvl ${item.alvl}</div>
          ${classLine}
          <div class="text-[11px] font-semibold ${statOk ? 'text-stone-300' : 'text-red-400'}">${statOk ? '' : '⚠ 未达门槛 · '}${reqParts.join(' · ')}</div>
          ${
            item.ethereal
              ? `<div class="${item.ethBroken ? 'text-red-400 font-bold' : 'q-eth'} text-[11px]">无形的 (防/伤×1.5 · ${
                  isItemIndestructible(item)
                    ? '★永不磨损'
                    : item.ethBroken
                      ? `⚠耐久 0/${item.ethMaxDur || 36} 已破损`
                      : `耐久 ${item.ethDur ?? 36}/${item.ethMaxDur || 36} · 随从穿戴零损耗`
                })</div>`
              : ''
          }
          ${item.legendaryPotential ? `<div class="q-fused text-[11px] font-bold">★ 传奇潜能: ${item.legendaryPotential} LP ${item.isLegendaryFused ? '(已完成融合)' : '(可吞噬同部位亮金)'}</div>` : ''}
          ${
            item.activeRunewordId && typeof item.rwRollQualityPct === 'number'
              ? `<div class="text-amber-200 text-[11px]">符文之语随机变量品级: <span class="font-bold ${item.isPerfectRoll ? 'text-yellow-300' : 'text-amber-300'}">${item.rwRollQualityPct}%${item.isPerfectRoll ? ' ★满变' : ''}</span></div>`
              : ''
          }
          ${item.forgingPotential !== undefined ? `<div class="text-amber-300 text-[11px]">锻造潜能: ${item.forgingPotential} FP</div>` : ''}
        </div>
        ${runeCircles}
        <div class="d2-affix-list space-y-0.5 mono-num border-t border-stone-800 pt-2">${modLines || '<div class="text-stone-500">无魔法词缀（纯净底材）</div>'}</div>
        ${item.quality === 'set' ? _deps.renderSetInspectorBlock(item) : ''}
        ${item.corrupted ? `<div class="mt-1.5 text-xs font-bold q-corrupt tracking-wider">[ 已腐化 · ${escapeHtmlSafe(item.corruptionTag || '世界之石印记')} ]</div>` : ''}
      `;
    }

    // §4.2 可立即制作符语智能提示条（1 个显示名称+查看并制作；多个显示数量+配方列表；0 个不占位；查看不扣料）
    let craftableRwBannerHtml = '';
    if (item.identified) {
      const readyRws = getImmediatelyCraftableRunewords(item, loc);
      if (readyRws.length === 1) {
        const only = readyRws[0];
        craftableRwBannerHtml = `
          <div class="mt-2 px-2.5 py-1.5 rounded-lg bg-amber-950/70 border border-amber-500/75 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <span class="text-amber-100 font-semibold">✦ 可立即制作：<strong class="q-unique">${escapeHtmlSafe(only.rw.name)}</strong></span>
            <button type="button" data-open-rw-confirm="${only.rw.id}" data-rw-host-uid="${item.uid}" class="ruin-btn-ember px-2.5 py-0.5 font-bold">查看并制作</button>
          </div>
        `;
      } else if (readyRws.length > 1) {
        craftableRwBannerHtml = `
          <div class="mt-2 px-2.5 py-1.5 rounded-lg bg-amber-950/70 border border-amber-500/75 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <span class="text-amber-100 font-semibold">✦ 当前底材可立即制作 <strong>${readyRws.length}</strong> 种符文之语</span>
            <button type="button" data-open-rw-list="${item.uid}" class="ruin-btn-ember px-2.5 py-0.5 font-bold">配方列表 (${readyRws.length})</button>
          </div>
        `;
      }
    }

    // 换装对比与默认折叠的「装备改造 ▾」
    const diffAndForge = ux ? ux.buildSplitDiffAndForgeSections(item, loc, found.slot || null) : { diffHtml: '', forgeSections: [] as string[] };
    const forgeCount = diffAndForge.forgeSections.length;
    const collapsibleForgeHtml =
      item.identified && forgeCount > 0
        ? `
        <div class="mt-2 border-t border-[#2c251e] pt-2 text-left">
          <button type="button" data-toggle-inline-forge="1" aria-expanded="${this.inlineForgeExpanded ? 'true' : 'false'}" class="w-full px-2.5 py-1.5 rounded-lg bg-[#15120e] hover:bg-[#1d1813] border border-[#3a2f22] flex items-center justify-between text-xs font-semibold text-[#dfc79a] pd-touch-target">
            <span>⚒ 装备改造 (${forgeCount} 项可用)</span>
            <span>${this.inlineForgeExpanded ? '收起 ▴' : '展开 ▾'}</span>
          </button>
          ${this.inlineForgeExpanded ? `<div class="mt-1.5 space-y-1.5">${diffAndForge.forgeSections.join('')}</div>` : ''}
        </div>
      `
        : '';

    // §4.1 动作优先级：严格上限「1 主操作 + 2 辅助操作 + 更多（分解置于更多危险区）」
    const { primaryHtml, auxHtmlList, moreItemsHtml } = this.buildEquipmentActionRow(item, loc, found.slot || null);

    const inspIconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(item, base.slot || '') : '';
    const inspIsPixel = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
    const locLabel =
      loc === 'equipped'
        ? found.slot?.startsWith('merc_')
          ? `${getActiveMercSpec().shortTab}已穿戴`
          : '主角已穿戴'
        : loc === 'stash'
          ? '共享仓库'
          : item._inLockbox
            ? '随身背包 · ★4格保险匣'
            : '随身背包';

    const browseNavHtml =
      loc !== 'equipped' && browseIdx >= 0 && browseList.length > 1
        ? `
        <div class="w-full flex items-center justify-between text-[11px] mono-num text-[#a89a85] pb-1.5 mb-1.5 border-b border-stone-800/80">
          <button type="button" data-browse-step="-1" class="ruin-btn px-2 py-0.5">◀ 上一件</button>
          <span>当前列表 <strong class="text-amber-200">${browseIdx + 1}</strong> / ${browseList.length}</span>
          <button type="button" data-browse-step="1" class="ruin-btn px-2 py-0.5">下一件 ▶</button>
        </div>
      `
        : '';

    box.innerHTML = `
      <div class="flex lg:hidden items-center justify-between pb-2 mb-1.5 border-b border-[#3a2f22] shrink-0">
        <span class="gothic-title text-xs font-bold text-amber-200">📜 装备详情与操作</span>
        <button type="button" data-close-mob-inspector="1" class="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 text-xs pd-touch-target">✕ 收起</button>
      </div>

      <div class="pd-insp-scroll-body">
        ${browseNavHtml}
        <div class="flex flex-col items-center">
          ${
            inspIconUri
              ? `<div class="w-12 h-12 mb-1 rounded-lg bg-black/80 border ${
                  item.quality === 'unique' || item.activeRunewordId
                    ? 'border-amber-500/80'
                    : item.quality === 'set'
                      ? 'border-emerald-500/80'
                      : item.quality === 'crafted'
                        ? 'border-orange-500/80'
                        : 'border-stone-700'
                } flex items-center justify-center"><img src="${inspIconUri}" alt="" class="w-10 h-10 object-contain" style="${inspIsPixel ? 'image-rendering:pixelated;' : ''}" /></div>`
              : ''
          }
          <div class="gothic-title text-sm sm:text-base font-bold ${_deps.qualityCssClass(item)}">${escapeHtmlSafe(title)}</div>
          <div class="text-[11px] text-stone-400">${escapeHtmlSafe(base.name)} · ${escapeHtmlSafe(locLabel)}</div>
        </div>
        ${statsHtml}
        ${craftableRwBannerHtml}
        ${diffAndForge.diffHtml}
        ${collapsibleForgeHtml}
      </div>

      <div class="pd-insp-sticky-actions pt-2.5 mt-2 border-t border-[#2a231c] space-y-2">
        <div class="flex flex-wrap items-center justify-center gap-1.5">
          ${primaryHtml}
          ${auxHtmlList.join('')}
          ${
            moreItemsHtml.length > 0
              ? `<button type="button" data-toggle-insp-more="1" aria-expanded="${this.inspectorMoreOpen ? 'true' : 'false'}" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs font-semibold" title="更多特殊与分解操作">更多 ${this.inspectorMoreOpen ? '▴' : '⋯'}</button>`
              : ''
          }
        </div>
        ${
          this.inspectorMoreOpen && moreItemsHtml.length > 0
            ? `<div class="p-2 rounded-lg bg-[#14110d] border border-stone-700 flex flex-wrap items-center justify-center gap-1.5">${moreItemsHtml.join('')}</div>`
            : ''
        }
      </div>
    `;
  },

  buildEquipmentActionRow(
    item: any,
    loc: 'bag' | 'stash' | 'equipped',
    equippedSlot: string | null
  ): { primaryHtml: string; auxHtmlList: string[]; moreItemsHtml: string[] } {
    const base = BASES[item.baseId] || { slot: '' };
    const lockBtnHtml = `<button type="button" data-act="toggle_item_lock" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold border ${
      item.locked ? 'bg-[#2b2212] border-[#cbb474] text-[#f3dc99]' : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-300'
    }">${item.locked ? '🔒 已锁' : '🔓 锁定'}</button>`;

    // A. 未鉴定装备：主动作 = 鉴定；不可绕过鉴定穿戴
    if (!item.identified) {
      const free = getGrailBonuses().freeId;
      const primaryHtml = `<button type="button" data-act="identify" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">${
        free ? '✦ 免费鉴定' : '📜 辨识鉴定'
      }</button>`;
      const auxHtmlList: string[] = [];
      if (loc === 'bag') {
        auxHtmlList.push(`<button type="button" data-act="to_stash" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">存入仓库</button>`);
      } else if (loc === 'stash') {
        auxHtmlList.push(`<button type="button" data-act="to_bag" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">取回背包</button>`);
      }
      auxHtmlList.push(lockBtnHtml);

      const moreItemsHtml: string[] = [];
      if (loc === 'bag') {
        moreItemsHtml.push(
          `<button type="button" data-act="toggle_lockbox" class="insp-act-btn px-2.5 py-1 rounded text-xs border border-stone-700 bg-stone-900 text-yellow-200">${
            item._inLockbox ? '★ 移出保险匣' : '☆ 锁入4格保险匣'
          }</button>`
        );
      }
      if (loc !== 'equipped') {
        moreItemsHtml.push(
          `<button type="button" data-act="salvage" class="insp-act-btn px-2.5 py-1 rounded text-xs border border-red-800/80 bg-red-950/80 hover:bg-red-900 text-red-200 ${
            item.locked ? 'opacity-40' : ''
          }">🗑 分解</button>`
        );
      }
      return { primaryHtml, auxHtmlList: auxHtmlList.slice(0, 2), moreItemsHtml };
    }

    // B. 已穿戴装备：主动作 = 卸下
    if (loc === 'equipped') {
      const canStashHere = typeof ChronicleRuntime === 'undefined' || ChronicleRuntime.canAccessSharedStashHere();
      const primaryHtml = `<button type="button" data-act="unequip_item" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">${
        canStashHere ? '卸下至仓库' : '卸下至背包'
      }</button>`;
      const auxHtmlList: string[] = [lockBtnHtml];
      const moreItemsHtml: string[] = [];

      if (equippedSlot && !equippedSlot.startsWith('merc_') && getMercTargetSlotForHeroGear(item)) {
        auxHtmlList.push(
          `<button type="button" data-act="transfer_to_merc" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs text-emerald-200">转授${escapeHtmlSafe(getActiveMercSpec().shortTab)}</button>`
        );
        moreItemsHtml.push(
          `<button type="button" data-act="send_ws" class="insp-act-btn px-2.5 py-1 rounded text-xs bg-purple-950 hover:bg-purple-900 border border-purple-600/60 text-purple-200">⚒ 送往祭坛</button>`
        );
      } else if (equippedSlot && equippedSlot.startsWith('merc_') && (base.slot === 'weapon' || base.slot === 'helm' || base.slot === 'armor')) {
        auxHtmlList.push(
          `<button type="button" data-act="transfer_to_hero" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs text-amber-200">转交主角</button>`
        );
        moreItemsHtml.push(
          `<button type="button" data-act="send_ws" class="insp-act-btn px-2.5 py-1 rounded text-xs bg-purple-950 hover:bg-purple-900 border border-purple-600/60 text-purple-200">⚒ 送往祭坛</button>`
        );
      } else {
        auxHtmlList.push(
          `<button type="button" data-act="send_ws" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs text-purple-200">⚒ 祭坛</button>`
        );
      }
      return { primaryHtml, auxHtmlList: auxHtmlList.slice(0, 2), moreItemsHtml };
    }

    // C. 背包或仓库中的已鉴定装备
    let primaryHtml = '';
    const isMercExclusive = String(base.slot || '').startsWith('merc_');
    const mercOpt = resolveMercEquipOption(item);
    const heroRes = resolveLegalHeroEquipOptions(item);

    if (this.leftActor === 'merc') {
      // §4.1 随从配装中：仅适用当前随从时出现「给当前随从穿戴」
      if (mercOpt) {
        primaryHtml = `<button type="button" data-primary-equip="${item.uid}" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">给${escapeHtmlSafe(getActiveMercSpec().shortTab)}穿戴</button>`;
      } else if (!isMercExclusive) {
        primaryHtml = `<button type="button" data-force-hero-equip="${item.uid}" class="insp-act-btn ruin-btn px-3 py-1.5 rounded text-xs font-semibold">给主角穿戴${heroRes.requiresSlotPicker ? ' ▾' : ''}</button>`;
      }
    } else {
      if (isMercExclusive) {
        if (mercOpt) {
          primaryHtml = `<button type="button" data-primary-equip="${item.uid}" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">给${escapeHtmlSafe(getActiveMercSpec().shortTab)}穿戴</button>`;
        }
      } else {
        primaryHtml = `<button type="button" data-primary-equip="${item.uid}" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">穿戴${heroRes.requiresSlotPicker ? ' ▾' : ''}</button>`;
      }
    }

    const transferBtnHtml =
      loc === 'bag'
        ? `<button type="button" data-act="to_stash" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">存入</button>`
        : `<button type="button" data-act="to_bag" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">取回</button>`;

    const auxHtmlList: string[] = [transferBtnHtml, lockBtnHtml];

    // 更多菜单：完整保留 II 套、保险匣、跨对象授予、祭坛、钢铁石魔献祭、乔丹之石献祭与危险区分解
    const moreItemsHtml: string[] = [];
    if (base.slot === 'weapon' || base.slot === 'shield') {
      moreItemsHtml.push(
        `<button type="button" data-act="equip_alt_swap" class="insp-act-btn px-2.5 py-1 rounded text-xs bg-amber-950/90 hover:bg-amber-900 border border-amber-500/60 text-amber-200">⇄ 挂入 II 套副手</button>`
      );
    }
    if (this.leftActor === 'hero' && !isMercExclusive && mercOpt) {
      moreItemsHtml.push(
        `<button type="button" data-equip-merc-direct="${mercOpt.slot}" class="insp-act-btn px-2.5 py-1 rounded text-xs bg-emerald-950 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200">🛡 授予${escapeHtmlSafe(getActiveMercSpec().shortTab)}</button>`
      );
    } else if (this.leftActor === 'merc' && !isMercExclusive && mercOpt) {
      moreItemsHtml.push(
        `<button type="button" data-force-hero-equip="${item.uid}" class="insp-act-btn px-2.5 py-1 rounded text-xs bg-amber-950 hover:bg-amber-900 border border-amber-600/60 text-amber-200">⚔ 给主角穿戴${heroRes.requiresSlotPicker ? ' ▾' : ''}</button>`
      );
    }
    if (loc === 'bag') {
      moreItemsHtml.push(
        `<button type="button" data-act="toggle_lockbox" class="insp-act-btn px-2.5 py-1 rounded text-xs border border-yellow-700/60 bg-stone-900 text-yellow-200">${
          item._inLockbox ? '★ 移出保险匣' : '☆ 锁入4格保险匣'
        }</button>`
      );
    }
    moreItemsHtml.push(
      `<button type="button" data-act="send_ws" class="insp-act-btn px-2.5 py-1 rounded text-xs bg-purple-950 hover:bg-purple-900 border border-purple-600/60 text-purple-200">⚒ 送往祭坛</button>`
    );
    if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.canSacrificeForIronGolem === 'function' && ChronicleRuntime.canSacrificeForIronGolem()) {
      moreItemsHtml.push(
        `<button type="button" data-act="forge_iron_golem" class="insp-act-btn px-2.5 py-1 rounded text-xs font-bold bg-amber-950 hover:bg-amber-900 border border-amber-500/70 text-amber-200 ${
          item.locked ? 'opacity-40' : ''
        }">⚙ 献祭铸造钢铁石魔</button>`
      );
    }
    if (item.uniqueId === 'uniq_soj') {
      moreItemsHtml.push(
        `<button type="button" data-act="sell_soj_dclone" class="insp-act-btn px-2.5 py-1 rounded text-xs font-bold bg-purple-900 hover:bg-purple-800 border border-amber-400 text-amber-100 ${
          item.locked ? 'opacity-40' : ''
        }">★ 献祭召唤裂隙魔君</button>`
      );
    }
    // 危险区：分解
    moreItemsHtml.push(
      `<button type="button" data-act="salvage" class="insp-act-btn px-2.5 py-1 rounded text-xs font-semibold border border-red-700/80 bg-red-950/85 hover:bg-red-900 text-red-200 ${
        item.locked ? 'opacity-40' : ''
      }">🗑 分解</button>`
    );

    if (!primaryHtml) {
      primaryHtml = auxHtmlList.shift() || '';
    }
    return { primaryHtml, auxHtmlList: auxHtmlList.slice(0, 2), moreItemsHtml };
  },

  renderSpecialObjectInspector(box: HTMLElement, sp: SpecialInspectObject): boolean {
    if (sp.kind === 'charm') {
      const resolved = this.resolveCharmObject(sp.uid);
      if (!resolved) return false;
      const { charm, source } = resolved;
      const isGcRerollable = source === 'reserve' && Stage6Runtime.canRerollGrandCharm(charm);
      const rew =
        typeof Stage6Runtime.getCharmSalvageReward === 'function'
          ? Stage6Runtime.getCharmSalvageReward(charm)
          : { dust: 3, shard: 0, ember: 0, label: '奥术粉尘 +3' };

      const primaryHtml =
        source === 'placed'
          ? `<button type="button" data-sp-charm-act="unequip" data-sp-charm-uid="${charm.uid}" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">卸下回备用匣</button>`
          : `<button type="button" data-sp-charm-act="place" data-sp-charm-uid="${charm.uid}" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">摆入 10×4 矩阵</button>`;

      const aux1 = `<button type="button" data-sp-charm-act="lock" data-sp-charm-uid="${charm.uid}" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold border ${
        charm.locked ? 'bg-[#2b2212] border-[#cbb474] text-[#f3dc99]' : 'bg-stone-900 border-stone-700 text-stone-300'
      }">${charm.locked ? '🔒 已锁' : '🔓 锁定'}</button>`;

      const aux2 = isGcRerollable
        ? `<button type="button" data-goto-altar-create="charm_reroll_gc" data-altar-target-uid="${charm.uid}" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs text-amber-200">↻ 祭坛洗板</button>`
        : '';

      const moreHtml =
        source === 'reserve'
          ? `<button type="button" data-sp-charm-act="salvage" data-sp-charm-uid="${charm.uid}" class="insp-act-btn px-2.5 py-1 rounded text-xs border border-red-700/80 bg-red-950/85 hover:bg-red-900 text-red-200 ${
              charm.locked ? 'opacity-40' : ''
            }">🗑 拆解 (${escapeHtmlSafe(rew.label)})</button>`
          : '';

      box.innerHTML = `
        <div class="flex lg:hidden items-center justify-between pb-2 mb-1.5 border-b border-[#3a2f22] shrink-0">
          <span class="gothic-title text-xs font-bold text-amber-200">🧿 护身符检视</span>
          <button type="button" data-close-mob-inspector="1" class="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 text-xs pd-touch-target">✕ 收起</button>
        </div>
        <div class="pd-insp-scroll-body space-y-2 py-1">
          <div class="gothic-title text-base font-bold text-amber-200">${charm.locked ? '🔒 ' : ''}${escapeHtmlSafe(charm.name)}</div>
          <div class="text-xs text-stone-400 mono-num">尺寸 ${charm.w}×${charm.h} 格 · ${source === 'placed' ? '已在 10×4 矩阵生效中' : '备用护符匣（未占格未生效）'}</div>
          <div class="p-2.5 rounded-lg bg-black/60 border border-stone-800 text-xs text-emerald-200 mono-num">${escapeHtmlSafe(charm.desc || charm.short || '')}</div>
        </div>
        <div class="pd-insp-sticky-actions pt-2.5 mt-2 border-t border-[#2a231c] space-y-2">
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            ${primaryHtml}
            ${aux1}
            ${aux2}
            ${moreHtml ? `<button type="button" data-toggle-insp-more="1" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">更多 ${this.inspectorMoreOpen ? '▴' : '⋯'}</button>` : ''}
          </div>
          ${this.inspectorMoreOpen && moreHtml ? `<div class="p-2 rounded-lg bg-[#14110d] border border-stone-700 flex justify-center">${moreHtml}</div>` : ''}
        </div>
      `;
      return true;
    }

    if (sp.kind === 'rune') {
      const idx = RUNES.findIndex((r: any) => r.id === sp.runeId);
      if (idx < 0) return false;
      const r = RUNES[idx];
      const nextR = RUNES[idx + 1] || null;
      const cnt = Number(Game.drawer?.runes?.[r.id]) || 0;
      const need = r.order >= 21 ? 2 : 3;
      const canUp = Boolean(nextR && r.order < 33 && cnt >= need);
      const reqLvl = r.reqLvl || Math.min(85, Math.max(11, 9 + r.order * 2));
      const fmtEff = (rawEff: any): string => {
        if (!rawEff || !Array.isArray(rawEff) || rawEff.length === 0) return '无属性';
        const pairs = Array.isArray(rawEff[0]) ? rawEff : [rawEff];
        return (
          pairs
            .map((pair: any) => (Array.isArray(pair) && pair.length >= 2 ? escapeHtmlSafe(formatStatLine(String(pair[0]), Number(pair[1]))) : ''))
            .filter(Boolean)
            .join(' · ') || '无属性'
        );
      };
      const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(r, 'rune') : '';
      const matchingRws = RUNEWORDS.filter((rw: any) => Array.isArray(rw.seq) && rw.seq.includes(r.id));

      box.innerHTML = `
        <div class="flex lg:hidden items-center justify-between pb-2 mb-1.5 border-b border-[#3a2f22] shrink-0">
          <span class="gothic-title text-xs font-bold text-amber-200">◈ 符文详情与合阶</span>
          <button type="button" data-close-mob-inspector="1" class="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 text-xs pd-touch-target">✕ 收起</button>
        </div>
        <div class="pd-insp-scroll-body space-y-2 py-1">
          <div class="flex flex-col items-center">
            ${iconUri ? `<img src="${iconUri}" alt="" class="w-10 h-10 object-contain mb-1" />` : ''}
            <div class="gothic-title text-base font-bold q-rune">#${String(r.order).padStart(2, '0')} · ${escapeHtmlSafe(r.name)}</div>
            <div class="text-xs mono-num text-stone-300">当前持有：<strong>×${cnt}</strong> · 镶嵌需 Lv.${reqLvl}</div>
          </div>
          <div class="p-2.5 rounded-lg bg-black/60 border border-stone-800 text-xs text-left space-y-1 mono-num">
            <div><span class="text-stone-400">镶入武器：</span><span class="q-magic">${fmtEff(r.eff?.weapon)}</span></div>
            <div><span class="text-stone-400">镶入头/甲：</span><span class="q-magic">${fmtEff(r.eff?.armor)}</span></div>
            <div><span class="text-stone-400">镶入盾/副手：</span><span class="q-magic">${fmtEff(r.eff?.shield)}</span></div>
          </div>
          <div class="text-[11px] text-stone-400 text-left">
            关联符文之语 (${matchingRws.length})：${matchingRws.slice(0, 6).map((rw: any) => escapeHtmlSafe(rw.name.split(' ')[0])).join(' · ') || '通用单镶'}
          </div>
        </div>
        <div class="pd-insp-sticky-actions pt-2.5 mt-2 border-t border-[#2a231c] flex flex-wrap items-center justify-center gap-2">
          ${
            nextR
              ? `<button type="button" data-up-rune="${r.id}" ${!canUp ? 'disabled' : ''} class="insp-act-btn up-rune-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold disabled:opacity-35 disabled:cursor-not-allowed">
                  ${need}合1 升阶为 ${escapeHtmlSafe(nextR.name)} (${cnt}/${need})
                </button>`
              : `<span class="text-xs text-amber-300 font-semibold">33# 萨德 (Zod) 已是最高阶符文</span>`
          }
          <button type="button" data-sp-goto-ws-runeword="1" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">⚒ 去祭坛镶嵌</button>
        </div>
      `;
      return true;
    }

    if (sp.kind === 'jewel') {
      const resolved = this.resolveJewelObject(sp.ref);
      if (!resolved) return false;
      const { kind, jewel, count } = resolved;
      const isCustom = kind === 'custom';
      const dustVal = isCustom ? getJewelSalvageDustValue(jewel) : 0;
      const nameCls = jewel.tier === 'keystone' ? 'q-keystone' : jewel.tier === 'unique' ? 'q-unique' : 'q-rare';
      const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(jewel, 'jewel') : '';

      box.innerHTML = `
        <div class="flex lg:hidden items-center justify-between pb-2 mb-1.5 border-b border-[#3a2f22] shrink-0">
          <span class="gothic-title text-xs font-bold text-amber-200">❖ 赫拉迪姆宝珠检视</span>
          <button type="button" data-close-mob-inspector="1" class="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 text-xs pd-touch-target">✕ 收起</button>
        </div>
        <div class="pd-insp-scroll-body space-y-2 py-1">
          <div class="flex flex-col items-center">
            ${iconUri ? `<img src="${iconUri}" alt="" class="w-10 h-10 object-contain mb-1" />` : ''}
            <div class="gothic-title text-base font-bold ${nameCls}">${jewel.locked ? '🔒 ' : ''}${escapeHtmlSafe(jewel.name)}</div>
            <div class="text-xs text-stone-400 mono-num">${
              isCustom ? `变量品级 ${jewel.rollQualityPct ?? 100}%${jewel.isPerfect ? ' · ★满变' : ''}` : `典藏宝珠库存 ×${count}`
            }</div>
          </div>
          <div class="p-2.5 rounded-lg bg-black/60 border border-stone-800 text-xs text-fuchsia-100 mono-num">${escapeHtmlSafe(jewel.desc)}</div>
          <div class="text-[11px] text-stone-400">用途：选中带空孔的非符语底材装备后可在「装备改造」镶入，或送往祭坛符文镶嵌台镶嵌。</div>
        </div>
        <div class="pd-insp-sticky-actions pt-2.5 mt-2 border-t border-[#2a231c] space-y-2">
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            <button type="button" data-sp-goto-ws-runeword="1" class="insp-act-btn ruin-btn-ember px-3.5 py-1.5 rounded text-xs font-bold">⚒ 去祭坛镶嵌</button>
            ${
              isCustom
                ? `
              <button type="button" data-sp-jewel-lock="${jewel.uid}" class="insp-act-btn px-2.5 py-1.5 rounded text-xs font-semibold border ${
                jewel.locked ? 'bg-[#2b2212] border-[#cbb474] text-[#f3dc99]' : 'bg-stone-900 border-stone-700 text-stone-300'
              }">${jewel.locked ? '🔒 已锁' : '🔓 锁定'}</button>
              <button type="button" data-toggle-insp-more="1" class="insp-act-btn ruin-btn px-2.5 py-1.5 rounded text-xs">更多 ${this.inspectorMoreOpen ? '▴' : '⋯'}</button>
            `
                : ''
            }
          </div>
          ${
            isCustom && this.inspectorMoreOpen
              ? `<div class="p-2 rounded-lg bg-[#14110d] border border-stone-700 flex justify-center">
                  <button type="button" data-sp-jewel-salvage="${jewel.uid}" class="insp-act-btn px-2.5 py-1 rounded text-xs border border-red-700/80 bg-red-950/85 hover:bg-red-900 text-red-200 ${
                    jewel.locked ? 'opacity-40' : ''
                  }">🗑 拆解回收 (+${dustVal} 粉尘)</button>
                </div>`
              : ''
          }
        </div>
      `;
      return true;
    }

    return false;
  },

  // ==========================================================================
  // 主视图渲染：左列主角/随从 + 只读护符摘要 + 右列四页签容器
  // ==========================================================================

  renderFullInventoryWorkspace(): void {
    if (typeof document === 'undefined' || !_deps) return;
    if (Game.activeTab !== 'inventory') return;
    this.ensureSessionConsistency();
    this.syncRulesSummaryBadge();

    // 1. 顶部四页签计数与高亮态
    const bagCap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
    const charmSum =
      typeof Stage6Runtime !== 'undefined' && typeof Stage6Runtime.getCharmSummary === 'function'
        ? Stage6Runtime.getCharmSummary()
        : { occupied: 0, freeCells: 40, bagCap, agg: {} };

    const bagCntEl = document.getElementById('bagCountLabel');
    const bagMaxEl = document.getElementById('bagMaxCapLabel');
    const stashCntEl = document.getElementById('stashCountLabel');
    const charmOccEl = document.getElementById('charmTabOccLabel');
    if (bagCntEl) bagCntEl.textContent = String(Game.bag.length);
    if (bagMaxEl) bagMaxEl.textContent = String(bagCap);
    if (stashCntEl) stashCntEl.textContent = String(Game.stash.length);
    if (charmOccEl) charmOccEl.textContent = String(charmSum.occupied);

    document.querySelectorAll<HTMLElement>('#invContainerTabsBar [data-inv-pane]').forEach(btn => {
      const pid = btn.getAttribute('data-inv-pane') as InvRightPaneId;
      const on = pid === this.rightPane;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.className = on
        ? 'px-2.5 py-1 rounded text-xs font-semibold bg-amber-900/65 text-amber-100 border border-amber-500/80 shadow-sm pd-touch-target'
        : 'px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-stone-300 border border-stone-700 pd-touch-target';
    });

    // 2. 渲染左列主角 / 随从配装与只读护符摘要
    this.renderLeftEquipColumn(charmSum);

    // 3. 右列四页签显隐与情境按钮
    const isEquipPane = this.rightPane === 'bag' || this.rightPane === 'stash';
    document.getElementById('invEquipmentContainerPane')?.classList.toggle('hidden', !isEquipPane);
    document.getElementById('charmMatrixCard')?.classList.toggle('hidden', this.rightPane !== 'charms');
    document.getElementById('invMaterialsPane')?.classList.toggle('hidden', this.rightPane !== 'materials');

    const realmTagEl = document.getElementById('stashRealmTag');
    if (realmTagEl) realmTagEl.classList.toggle('hidden', this.rightPane !== 'stash');

    // 窄屏顶栏快捷行：背包显示一键换装与全部入库；其他页签保留「角色/随从 ›」入口并隐藏背包专属按钮
    const btnAutoEqMob = document.getElementById('btnAutoEquipBagRight');
    const btnDepMob = document.getElementById('btnQuickDepositAllMobile');
    if (btnAutoEqMob) btnAutoEqMob.classList.toggle('hidden', this.rightPane !== 'bag');
    if (btnDepMob) btnDepMob.classList.toggle('hidden', this.rightPane !== 'bag');

    const btnDepPc = document.getElementById('btnQuickDepositAll');
    if (btnDepPc) {
      btnDepPc.className =
        this.rightPane === 'bag'
          ? 'hidden lg:inline-flex ruin-btn-ember px-2.5 py-1 text-xs font-semibold items-center justify-center'
          : 'hidden';
    }

    // 全部鉴定按需出现 (§1.3, §2.2, §3.3, U01)
    const btnIdAll = document.getElementById('btnIdentifyAll');
    if (btnIdAll) {
      if (isEquipPane) {
        const listForId = this.rightPane === 'bag' ? Game.bag : Game.stash;
        const unidCnt = (listForId || []).filter((x: any) => x && !x.identified).length;
        if (unidCnt > 0) {
          btnIdAll.classList.remove('hidden');
          btnIdAll.textContent = `全部鉴定 (${this.rightPane === 'bag' ? '背包' : '仓库'} ${unidCnt})`;
        } else {
          btnIdAll.classList.add('hidden');
        }
      } else {
        btnIdAll.classList.add('hidden');
      }
    }

    // 4. 渲染活动页签主体
    if (isEquipPane) {
      this.renderEquipmentContainerPane(this.rightPane as InvContainerId);
    } else if (this.rightPane === 'charms') {
      if (typeof Stage6Runtime !== 'undefined') Stage6Runtime.renderCharmMatrixUI();
      this.syncSunderEffectiveStatusUI();
    } else if (this.rightPane === 'materials') {
      this.renderMaterialsContainerPane();
    }

    // 5. 渲染统一检视台与一键换装角标
    this.renderUnifiedInspector();
    _deps.refreshAutoEquipButtonsUI();
  },

  syncSunderEffectiveStatusUI(): void {
    if (typeof document === 'undefined') return;
    const pill = document.getElementById('sunderEffectiveStatusPill');
    const chk = document.getElementById('chkSunderCharm') as HTMLInputElement | null;
    if (chk) chk.checked = Boolean(Game.sunderEnabled);
    if (!pill) return;
    const placedSunder = (Stage6Runtime.placedCharms || []).find(
      (p: any) => p?.charm && (p.charm.uniqueGroup === 'sunder' || p.charm.stats?.sunderLight)
    )?.charm;
    const profTag = typeof getActiveDamageProfile === 'function' ? getActiveDamageProfile().sunderTag : '破免板';
    if (Game.sunderEnabled && placedSunder) {
      pill.className = 'px-2 py-0.5 rounded text-[11px] mono-num border border-emerald-500/70 bg-emerald-950/80 text-emerald-200 font-bold';
      pill.textContent = `✓ 实际生效 (${placedSunder.short || profTag})`;
    } else if (Game.sunderEnabled && !placedSunder) {
      pill.className = 'px-2 py-0.5 rounded text-[11px] mono-num border border-amber-500/70 bg-amber-950/80 text-amber-200 font-semibold';
      pill.textContent = '⚠ 已开启 · 矩阵未置入(未生效)';
    } else {
      pill.className = 'px-2 py-0.5 rounded text-[11px] mono-num border border-stone-700 bg-stone-900 text-stone-400';
      pill.textContent = Stage6Runtime.ownsAnySunderCharm?.() ? '已关闭 (备用匣持有)' : '未激活';
    }
  },

  renderLeftEquipColumn(charmSum: any): void {
    if (typeof document === 'undefined' || !_deps) return;
    const isHero = this.leftActor === 'hero';
    const btnHero = document.getElementById('btnInvActorHero');
    const btnMerc = document.getElementById('btnInvActorMerc');
    if (btnHero) {
      btnHero.setAttribute('aria-selected', isHero ? 'true' : 'false');
      btnHero.className = isHero
        ? 'ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target'
        : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
    }
    if (btnMerc) {
      btnMerc.setAttribute('aria-selected', !isHero ? 'true' : 'false');
      btnMerc.className = !isHero
        ? 'ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target'
        : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
    }

    document.getElementById('invHeroHeaderActions')?.classList.toggle('hidden', !isHero);
    document.getElementById('invHeroEquipSection')?.classList.toggle('hidden', !isHero);
    document.getElementById('invMercEquipSection')?.classList.toggle('hidden', isHero);

    // I / II 套按钮文案
    const swapBtn = document.getElementById('btnSwapWeaponSet');
    if (swapBtn) {
      const heroStNow = getHeroAggregatedStats();
      swapBtn.innerHTML = `⇄ ${Game.activeWeaponSet === 2 ? 'II套' : 'I套'}${heroStNow.cta_from_swap ? '·CTA' : ''} <span class="pd-kb-hint">[X]</span>`;
    }

    const activeSl =
      typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    const activePri = activeSl ? activeSl.primaryMastery || 'storm_sorcery' : 'storm_sorcery';
    const setTagCur = Game.activeWeaponSet === 2 ? 'II套当前' : 'I套主战';
    const setTagAlt = Game.activeWeaponSet === 2 ? 'I套后台' : 'II套备用';

    const renderSlotBtn = (slot: string, label: string) => {
      const it = Game.equipped[slot];
      const sel = Boolean(it && !this.selectedSpecial && it.uid === Game.selectedItemUid);
      const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(it, slot) : '';
      const isPixelIcon = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
      let emptySlotHint = '空置';
      if (!it && (slot === 'shield' || slot === 'alt_shield')) {
        const pairedMain = Game.equipped[slot === 'alt_shield' ? 'alt_weapon' : 'weapon'];
        const pairInfo = checkWeaponOffhandPairCompat(pairedMain, null, activePri);
        if (pairInfo.lockBadge === '双手武器占用副手') {
          emptySlotHint = '<span class="text-amber-400/90">[双手占用]</span>';
        } else if (pairInfo.lockBadge === '弓弩副手·仅限箭袋') {
          emptySlotHint = '<span class="text-emerald-300/90">[限箭袋]</span>';
        }
      }
      return `
        <button type="button" data-select-uid="${it ? it.uid : ''}" class="item-select-btn text-left p-2 rounded-lg bg-stone-900/90 border ${
          sel ? 'border-amber-400 bg-[#231a0f]' : 'border-stone-800'
        } hover:border-stone-600 transition flex items-center gap-2">
          ${
            iconUri
              ? `<div class="w-8 h-8 rounded bg-black/70 border ${
                  it
                    ? it.quality === 'unique' || it.activeRunewordId
                      ? 'border-amber-600/70'
                      : it.quality === 'set'
                        ? 'border-emerald-600/70'
                        : it.quality === 'crafted'
                          ? 'border-orange-500/70'
                          : 'border-stone-700'
                    : 'border-stone-800/80'
                } flex items-center justify-center shrink-0 overflow-hidden"><img src="${iconUri}" alt="" class="w-7 h-7 object-contain ${
                  it ? '' : 'opacity-25 grayscale'
                }" style="${isPixelIcon ? 'image-rendering:pixelated;' : ''}" /></div>`
              : ''
          }
          <div class="min-w-0 flex-1">
            <div class="text-[10px] text-stone-500 truncate">${escapeHtmlSafe(label)}</div>
            <div class="text-xs font-semibold truncate ${_deps!.qualityCssClass(it)}">${
              it ? `${it.locked ? '<span class="text-[#e5c46b]">🔒 </span>' : ''}${escapeHtmlSafe(it.displayName)}` : emptySlotHint
            }</div>
            ${
              it
                ? `<div class="text-[10px] text-stone-400 mono-num truncate">${it.sockets > 0 ? `[${getUsedSocketCount(it)}/${it.sockets}孔] ` : ''}${
                    it.legendaryPotential ? `★${it.legendaryPotential}LP ` : ''
                  }${it.corrupted ? '<span class="q-corrupt">[腐化]</span>' : ''}</div>`
                : ''
            }
          </div>
        </button>
      `;
    };

    if (isHero) {
      const heroSlots: Array<[string, string]> = [
        ['weapon', `主手 [${setTagCur}]`],
        ['shield', Game.equipped.shield && BASES[Game.equipped.shield.baseId]?.slot === 'weapon' ? `副手双持 [${setTagCur}]` : `副手 [${setTagCur}]`],
        ['alt_weapon', `II套主武 [${setTagAlt}]`],
        ['alt_shield', `II套副手 [${setTagAlt}]`],
        ['helm', '头盔 / 头环'],
        ['armor', '胸甲'],
        ['amulet', '项链'],
        ['belt_eq', '腰带'],
        ['gloves', '手套'],
        ['boots', '战靴'],
        ['ring', '左戒 ①'],
        ['ring_2', '右戒 ②'],
      ];
      const heroGrid = document.getElementById('equippedSlotsGrid');
      if (heroGrid) {
        heroGrid.innerHTML = heroSlots.map(([s, l]) => renderSlotBtn(s, l)).join('');
      }
      if (typeof StageBridge !== 'undefined' && typeof StageBridge.renderHero8BitPaperDollCanvases === 'function') {
        const pdProfInv = StageBridge.renderHero8BitPaperDollCanvases() || StageBridge.computeHero8BitPaperDollProfile();
        const gripBadgeEl = document.getElementById('invHero8BitGripBadge');
        if (gripBadgeEl && pdProfInv) {
          gripBadgeEl.textContent = `${pdProfInv.activeSetNum} · ${pdProfInv.gripLabel}`;
          gripBadgeEl.title = `${pdProfInv.formLabel} · ${pdProfInv.armorThemeLabel}`;
        }
        const invChipsEl = document.getElementById('invHero8BitFxChips');
        if (invChipsEl && pdProfInv) {
          if (pdProfInv.activeRelicFx && pdProfInv.activeRelicFx.length > 0) {
            invChipsEl.innerHTML = pdProfInv.activeRelicFx
              .map((fx: any) => {
                const isHl = StageBridge.highlightedRelicFxId === fx.id;
                return `<button type="button" data-relic-fx-id="${fx.id}" class="px-1.5 py-0.5 rounded border text-[10px] font-semibold transition ${fx.badgeCls} ${
                  isHl ? 'ring-1 ring-amber-300' : ''
                }" title="${escapeHtmlSafe(fx.desc)}">${escapeHtmlSafe(fx.name)}</button>`;
              })
              .join('');
          } else {
            invChipsEl.innerHTML = `<span class="text-[10px] text-[#9f917d] text-center">穿戴核心圣物点亮异象</span>`;
          }
        }
      }
    } else {
      // 契约随从专属分栏
      const curMSpec = getActiveMercSpec();
      const wepHint: Record<string, string> = {
        act1_rogue: '弓',
        act2_desert: '长柄',
        act3_ironwolf: '单手剑/法球',
        act5_barbarian: '剑/斧/锤',
      };
      const invBuyCost = getMercBuybackCost();
      const mercDeadInv = Boolean(Game.combat?.merc && Game.combat.merc.hp <= 0);
      const invMercBar = document.getElementById('invMercQuickSwitchBar');
      if (invMercBar) {
        invMercBar.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div>
              <span class="font-bold text-amber-200">${escapeHtmlSafe(curMSpec.name)}</span>
              <span class="text-stone-400 ml-1">(可用武器: ${escapeHtmlSafe(wepHint[curMSpec.id] || '')})</span>
            </div>
            ${
              mercDeadInv
                ? `<button type="button" data-merc-buyback="1" class="px-2.5 py-0.5 rounded bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 text-[11px] font-bold">🪙 立即复活 (${invBuyCost.toLocaleString()}金)</button>`
                : `<span class="text-emerald-300">在场 HP ${Math.round(Game.combat?.merc?.hp || 0)}/${Game.combat?.merc?.maxHp || 0}</span>`
            }
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <span class="text-stone-400 mr-1">切换契约:</span>
            ${Object.values(MERC_ARCHETYPES)
              .map(
                (ma: any) =>
                  `<button type="button" data-merc-type="${ma.id}" class="px-2 py-0.5 rounded border transition ${
                    Game.mercType === ma.id ? 'ruin-btn-ember font-bold' : 'ruin-btn text-[11px]'
                  }" title="${escapeHtmlSafe(ma.name)} · ${escapeHtmlSafe(ma.roleTag)}">${escapeHtmlSafe(ma.shortTab)}</button>`
              )
              .join('')}
          </div>
        `;
      }

      const cid = this.getActiveEquipContainer();
      const curFlt = this.filters[cid];
      const pipe = evaluateContainerPipeline(cid === 'bag' ? Game.bag : Game.stash, cid, curFlt, { mercAutoHighlight: true });
      const hintBar = document.getElementById('invMercHighlightHintBar');
      if (hintBar) {
        const filterOn = curFlt.hunt.mercUsable;
        hintBar.innerHTML = `
          <span class="text-teal-200">${
            filterOn
              ? `🎯 已过滤：仅显示【${escapeHtmlSafe(curMSpec.shortTab)}】可用装备 (${pipe.displayList.length} 件)`
              : `✦ 默认高亮【${escapeHtmlSafe(curMSpec.shortTab)}】可用装备 (${pipe.mercHighlightCount}/${pipe.displayList.length} 件，未隐藏其余装备)`
          }</span>
          <button type="button" data-toggle-merc-usable-filter="1" class="px-2 py-0.5 rounded border text-[11px] font-semibold ${
            filterOn ? 'bg-teal-900 border-teal-300 text-teal-50' : 'bg-stone-900 hover:bg-stone-800 border-teal-600/60 text-teal-200'
          }">${filterOn ? '✓ 仅显可用(点击取消)' : '仅显示可用装备'}</button>
        `;
      }

      const mercSlotsGrid = document.getElementById('equippedMercSlotsGrid');
      if (mercSlotsGrid) {
        const mercSlots: Array<[string, string]> = [
          ['merc_weapon', `${curMSpec.shortTab} · 武器 (${wepHint[curMSpec.id] || '专武'})`],
          ['merc_helm', `${curMSpec.shortTab} · 头盔`],
          ['merc_armor', `${curMSpec.shortTab} · 胸甲`],
        ];
        mercSlotsGrid.innerHTML = mercSlots.map(([s, l]) => renderSlotBtn(s, l)).join('');
      }
    }

    // 只读护符摘要条（窄屏缩为占格与状态；PC 附加关键生效属性）
    const sumTextEl = document.getElementById('invLeftCharmSummaryText');
    if (sumTextEl) {
      const placedSunder = (Stage6Runtime.placedCharms || []).find(
        (p: any) => p?.charm && (p.charm.uniqueGroup === 'sunder' || p.charm.stats?.sunderLight)
      )?.charm;
      const sunderTxt =
        Game.sunderEnabled && placedSunder
          ? `破免生效(${placedSunder.short || '破免'})`
          : Game.sunderEnabled
            ? '破免未置入(未生效)'
            : '破免关';
      const a = charmSum.agg || {};
      const keyAttrs: string[] = [];
      if ((a.allSkills || 0) + (a.skills || 0) > 0) keyAttrs.push(`+${(a.allSkills || 0) + (a.skills || 0)}技`);
      if ((a.life || 0) > 0) keyAttrs.push(`+${a.life}血`);
      if ((a.allRes || 0) > 0) keyAttrs.push(`+${a.allRes}%全抗`);
      if ((a.mf || 0) > 0) keyAttrs.push(`+${a.mf}%MF`);
      const extraAttrStr = !isSingleColumnViewport() && keyAttrs.length > 0 ? ` · ${keyAttrs.slice(0, 3).join(' ')}` : '';
      sumTextEl.textContent = `🧿 护符 ${charmSum.occupied}/40 格 · ${sunderTxt}${extraAttrStr}`;
    }
  },

  renderEquipmentContainerPane(containerId: InvContainerId): void {
    if (typeof document === 'undefined' || !_deps) return;
    const grid = document.getElementById('inventoryItemsGrid');
    if (!grid) return;

    const sameContainer = this.lastRenderedContainer === containerId;
    const prevLiveScroll = sameContainer ? grid.scrollTop : this.scrollTopByContainer[containerId] || 0;
    this.lastRenderedContainer = containerId;

    const st = this.filters[containerId];
    const rawList = containerId === 'bag' ? Game.bag : Game.stash;
    const mercAutoHl = this.leftActor === 'merc';
    const pipe = evaluateContainerPipeline(rawList, containerId, st, { mercAutoHighlight: mercAutoHl });
    this.pruneMultiSelectByLiveContainer(containerId, pipe.displayUids);
    const viewMode = this.getEffectiveViewMode(containerId);

    const ux = _deps.getRuinsUx();
    if (ux) {
      ux._lastFilteredVaultUids = pipe.displayUids;
      ux.vaultViewMode = viewMode;
    }

    // 1. 部位分类按钮与实时计数（按其余条件已应用、唯独忽略当前部位计算）
    const slotBaseLabels: Record<InvSlotFilterId, string> = {
      all: '全部',
      weapon: '武器',
      offhand: '副手',
      armor: '防具',
      jewelry: '首饰',
    };
    document.querySelectorAll<HTMLElement>('#inventoryFilterBar .inv-flt-btn').forEach(btn => {
      const fid = (btn.getAttribute('data-inv-filter') || 'all') as InvSlotFilterId;
      const cnt = pipe.slotCounts[fid] ?? 0;
      const on = st.slot === fid;
      btn.textContent = `${slotBaseLabels[fid] || fid}(${cnt})`;
      btn.className = on
        ? 'inv-flt-btn ruin-btn-ember px-2 py-1 font-semibold pd-touch-target'
        : 'inv-flt-btn ruin-btn px-2 py-1 pd-touch-target';
    });

    // 2. 搜索框（保护焦点与中文 IME 组合输入态！）、品质/用途下拉、寻猎角标与排序按钮文案
    const inpSearch = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
    if (inpSearch && !this.isSearchComposing && document.activeElement !== inpSearch) {
      if (inpSearch.value !== st.searchQuery) inpSearch.value = st.searchQuery;
    }
    const btnClrSearch = document.getElementById('btnClearInvSearch');
    if (btnClrSearch) {
      btnClrSearch.classList.toggle('hidden', !(st.searchQuery && st.searchQuery.length > 0));
    }
    const selQual = document.getElementById('selInvQualityOrPurpose') as HTMLSelectElement | null;
    const expectedDropdownVal = getQualityOrPurposeDropdownValue(st);
    if (selQual && selQual.value !== expectedDropdownVal) {
      selQual.value = expectedDropdownVal;
    }
    const huntBadge = document.getElementById('invHuntCountBadge');
    if (huntBadge) {
      huntBadge.textContent = String(pipe.huntBadgeCount);
      huntBadge.classList.toggle('hidden', pipe.huntBadgeCount <= 0);
    }
    const sortLblEl = document.getElementById('invSortBtnLabel');
    if (sortLblEl) {
      const curSortMeta = INV_SORT_MODES.find(m => m.id === (Game.invSortMode || 'slot_category')) || INV_SORT_MODES[0];
      sortLblEl.textContent = curSortMeta.shortLabel;
    }

    // 3. 激活条件摘要条（按需出现）
    const condBar = document.getElementById('invActiveConditionsBar');
    if (condBar) {
      if (pipe.hasAnyCondition || mercAutoHl) {
        condBar.classList.remove('hidden');
        const chipsHtml = pipe.activeTags
          .map(
            t =>
              `<button type="button" data-remove-filter-tag="${escapeHtmlSafe(t.key)}" class="px-2 py-0.5 rounded border ${
                t.isHighlightOnly ? 'bg-[#281e0e] border-amber-500/70 text-amber-200' : 'bg-[#1c1712] border-stone-700 text-[#e5d4b7]'
              } hover:border-amber-400 inline-flex items-center gap-1">${escapeHtmlSafe(t.label)} <span aria-hidden="true">✕</span></button>`
          )
          .join('');
        const mercChip =
          mercAutoHl && !st.hunt.mercUsable
            ? `<span class="px-2 py-0.5 rounded bg-teal-950/70 border border-teal-600/60 text-teal-200">🛡 随从可用高亮 ${pipe.mercHighlightCount} 件</span>`
            : '';
        const countSummary =
          st.hunt.affixIds.length > 0 && st.hunt.affixMode === 'highlight'
            ? `显示 <strong>${pipe.displayList.length}</strong>/${pipe.rawCount} · 高亮命中 <strong class="text-amber-300">${pipe.affixHitCount}</strong>`
            : `命中 <strong class="text-amber-200">${pipe.displayList.length}</strong> / ${pipe.rawCount}`;
        condBar.innerHTML = `
          <div class="flex flex-wrap items-center gap-1">${chipsHtml}${mercChip}</div>
          <div class="flex items-center gap-2 ml-auto shrink-0">
            <span class="text-[#cbb894]">${countSummary}</span>
            ${
              pipe.hasAnyCondition
                ? `<button type="button" id="btnClearAllInvFilters" class="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-amber-200 font-semibold">清除全部</button>`
                : ''
            }
          </div>
        `;
      } else {
        condBar.classList.add('hidden');
        condBar.innerHTML = '';
      }
    }

    // 4. P2 多选操作栏（按需出现；零勾选禁用提交按钮，绝不回退整仓！）
    const msBtn = document.getElementById('btnToggleInvMultiSelect');
    if (msBtn) {
      msBtn.textContent = this.multiSelect.active ? `退出多选 (${this.multiSelect.uids.size})` : '多选';
      msBtn.className = this.multiSelect.active
        ? 'ruin-btn-ember px-2.5 py-1 text-xs font-bold pd-touch-target'
        : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
    }
    const msBar = document.getElementById('invMultiSelectBar');
    if (msBar) {
      if (this.multiSelect.active) {
        msBar.classList.remove('hidden');
        const selCnt = this.multiSelect.uids.size;
        const zeroDis = selCnt === 0 ? 'disabled' : '';
        const disCls = 'disabled:opacity-35 disabled:cursor-not-allowed';
        msBar.innerHTML = `
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-amber-200 font-bold">☑ 已选 ${selCnt} 件 <span class="text-stone-400 font-normal">(当前结果 ${pipe.displayList.length} 件)</span></span>
            <button type="button" data-ms-act="select_filtered" ${pipe.displayList.length === 0 ? 'disabled' : ''} class="ruin-btn px-2 py-0.5 ${disCls}">全选当前结果</button>
            <button type="button" data-ms-act="clear_selection" ${zeroDis} class="ruin-btn px-2 py-0.5 ${disCls}">清空勾选</button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 ml-auto">
            <button type="button" data-ms-act="lock" ${zeroDis} class="ruin-btn px-2 py-0.5 text-amber-200 ${disCls}">🔒 锁定</button>
            <button type="button" data-ms-act="unlock" ${zeroDis} class="ruin-btn px-2 py-0.5 ${disCls}">🔓 解锁</button>
            <button type="button" data-ms-act="transfer" ${zeroDis} class="ruin-btn-ember px-2.5 py-0.5 font-semibold ${disCls}">${containerId === 'bag' ? '存入仓库' : '取回背包'}</button>
            <button type="button" data-ms-act="salvage" ${zeroDis} class="px-2.5 py-0.5 rounded border border-red-700/80 bg-red-950/80 hover:bg-red-900 text-red-200 font-semibold ${disCls}">🗑 分解</button>
            <button type="button" data-ms-act="exit" class="ruin-btn px-2 py-0.5 text-stone-400">✕</button>
          </div>
        `;
      } else {
        msBar.classList.add('hidden');
        msBar.innerHTML = '';
      }
    }

    // 5. 渲染卡片网格（无任何 max-h-[430px]！）
    grid.className =
      viewMode === 'gallery'
        ? 'pd-inv-scroll-list grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 pr-1'
        : 'pd-inv-scroll-list grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1';

    if (pipe.displayList.length === 0) {
      if (pipe.rawCount === 0) {
        if (containerId === 'bag' && Game.stash.length > 0) {
          grid.innerHTML = `
            <div class="col-span-full py-7 px-4 text-center text-xs text-stone-400 space-y-2 rounded-lg bg-[#120f0c] border border-[#33291e]">
              <div>随身背包当前为空（新战斗掉落将进入此处）。</div>
              <div class="text-[#cbb894]">共享仓库中存有 <strong class="text-emerald-300">${Game.stash.length} 件</strong> 装备。</div>
              <div><button type="button" data-jump-pane="stash" class="ruin-btn-ember px-3 py-1 text-xs font-semibold pd-touch-target">→ 切至「仓库」查看 (${Game.stash.length})</button></div>
            </div>
          `;
        } else {
          grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-stone-500">${
            containerId === 'bag' ? '随身背包为空（战斗掉落将自动进入此处）' : '当前共享域仓库为空'
          }</div>`;
        }
      } else {
        grid.innerHTML = `
          <div class="col-span-full py-8 px-4 text-center text-xs text-stone-400 space-y-2 rounded-lg bg-[#120f0c] border border-[#33291e]">
            <div>没有符合条件的装备（当前容器共 ${pipe.rawCount} 件装备）</div>
            <div><button type="button" data-clear-empty-filters="1" class="ruin-btn-ember px-3 py-1 text-xs font-semibold pd-touch-target">清除条件</button></div>
          </div>
        `;
      }
    } else {
      const renderCard = (it: any) => this.renderEquipmentCardHtml(it, containerId, viewMode, pipe);
      if (Game.invGroupHeaders !== false) {
        const bucketOrder = ['weapon_main', 'offhand', 'armor_core', 'jewelry', 'other'];
        const buckets = new Map<string, { title: string; items: any[] }>();
        for (const it of pipe.displayList) {
          const cat = getItemSlotCategoryMeta(it);
          const b = buckets.get(cat.groupKey) || { title: cat.title, items: [] };
          b.items.push(it);
          buckets.set(cat.groupKey, b);
        }
        const sections: string[] = [];
        for (const gk of bucketOrder) {
          const b = buckets.get(gk);
          if (!b || b.items.length === 0) continue;
          sections.push(
            `<div class="inv-category-group-header col-span-full px-2.5 py-1 rounded bg-[#16120e] border border-[#3a2e21] flex items-center justify-between text-[11px] mono-num"><span class="gothic-title font-bold text-[#e6cf9e]">${escapeHtmlSafe(b.title)}</span><span class="text-[#a89880]">${b.items.length} 件</span></div>`
          );
          for (const it of b.items) sections.push(renderCard(it));
        }
        grid.innerHTML = sections.join('');
      } else {
        grid.innerHTML = pipe.displayList.map(renderCard).join('');
      }
    }

    // 恢复原滚动锚点，杜绝重绘跳顶
    grid.scrollTop = prevLiveScroll;

    // 6. 底部容量 / 整仓收藏统计摘要（点击仓库统计项仅设置现有筛选条件，不造隐形分类！）
    const sumEl = document.getElementById('vaultTrophySummaryStrip');
    const batchBtnLbl = document.getElementById('invBatchMenuBtnLabel');
    if (batchBtnLbl) {
      batchBtnLbl.textContent = containerId === 'stash' ? '仓库管理 ▾' : '批量管理 ▾';
    }
    if (sumEl) {
      const newCnt = (rawList || []).filter((x: any) => x && x._isNewLoot).length;
      if (containerId === 'bag') {
        const lbC = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.LOCKBOX_CAPACITY ? ChronicleRuntime.LOCKBOX_CAPACITY : 4;
        const totC = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
        const inLb = Game.bag.filter((x: any) => x && x._inLockbox).length;
        const inNormal = Game.bag.filter((x: any) => x && !x._inLockbox).length;
        sumEl.innerHTML = `保险匣 <strong class="text-yellow-300">${inLb}/${lbC}</strong> · 普通区 <strong class="text-stone-200">${inNormal}/${Math.max(16, totC - lbC)}</strong>${
          newCnt > 0 ? ` · <button type="button" data-bag-quick-new="1" class="text-yellow-300 underline font-bold">✨新掉落 ${newCnt}</button>` : ''
        }`;
      } else {
        const allStash = Game.stash || [];
        const uCnt = allStash.filter((x: any) => x && !x.activeRunewordId && x.quality === 'unique').length;
        const sCnt = allStash.filter((x: any) => x && !x.activeRunewordId && x.quality === 'set').length;
        const rwCnt = allStash.filter((x: any) => x && x.activeRunewordId).length;
        const lpCnt = allStash.filter((x: any) => x && (Number(x.legendaryPotential) || 0) > 0).length;
        const ownedSetIds = new Set(
          getAllOwnedItems()
            .filter((e: any) => e.item.quality === 'set')
            .map((e: any) => e.item.setItemId)
        );
        const completedSets = Object.values(SET_FAMILIES).filter((fam: any) =>
          SET_ITEMS.filter((si: any) => si.setId === fam.id).every((si: any) => ownedSetIds.has(si.id))
        ).length;
        sumEl.innerHTML = `
          <span class="text-stone-400">整仓统计：</span>
          <button type="button" data-stash-quick-stat="unique" class="hover:underline q-unique font-semibold" title="点击筛选暗金">暗金 ${uCnt}</button> ·
          <button type="button" data-stash-quick-stat="set" class="hover:underline q-set font-semibold" title="点击筛选套装（全角色含已穿戴共集齐 ${completedSets}/8 套）">套装 ${sCnt}</button><span class="text-emerald-300">(${completedSets}/8套)</span> ·
          <button type="button" data-stash-quick-stat="runeword" class="hover:underline text-amber-300 font-semibold" title="点击筛选符文之语">符语 ${rwCnt}</button> ·
          <button type="button" data-stash-quick-stat="lp" class="hover:underline q-fused font-semibold" title="点击筛选 LP>0 装备">★LP ${lpCnt}</button>
        `;
      }
    }
  },

  renderEquipmentCardHtml(
    it: any,
    containerId: InvContainerId,
    viewMode: 'detail' | 'gallery',
    pipe: ReturnType<typeof evaluateContainerPipeline>
  ): string {
    const base = BASES[it.baseId] || { name: it.baseId, slot: '' };
    const sel = !this.selectedSpecial && it.uid === Game.selectedItemUid;
    const msOn = this.multiSelect.active;
    const msChecked = msOn && this.multiSelect.uids.has(it.uid);
    const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(it, base.slot || '') : '';
    const isPixelIcon = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';

    const st = this.filters[containerId];
    const affixActive = st.hunt.affixIds.length > 0 && st.hunt.affixMode === 'highlight';
    const hl = pipe.affixEvalMap.get(it.uid);
    const isMercHl = pipe.mercHighlightUids.has(it.uid);

    // 词缀高亮（金色光晕）与随从自动高亮（青绿左边框+徽标）使用完全不同的视觉标识 (§3.1)
    let hlCls = '';
    if (affixActive) {
      hlCls += hl?.matched
        ? ' ring-1 ring-[#f3c969] !border-[#eab949] shadow-[0_0_12px_rgba(234,179,8,0.30)]'
        : ' opacity-40 hover:opacity-85';
    }
    if (isMercHl) {
      hlCls += ' pd-merc-usable-hl';
    }
    if (msChecked) {
      hlCls += ' pd-ms-checked-card';
    }

    let cardTone = 'border-stone-800 bg-stone-900/90 hover:border-stone-600';
    if (sel) cardTone = 'border-amber-300 bg-[#241b10] shadow-[0_0_12px_rgba(245,158,11,0.28)]';
    else if (it.isLegendaryFused) cardTone = 'border-purple-500/75 bg-[#17111d] hover:border-purple-400';
    else if (it.activeRunewordId) cardTone = 'border-amber-600/75 bg-[#18140e] hover:border-amber-400';
    else if (it.quality === 'unique') cardTone = 'border-[#6e5326] bg-[#16130e] hover:border-amber-500';
    else if (it.quality === 'set') cardTone = 'border-emerald-700/75 bg-[#0f1712] hover:border-emerald-400';
    else if (it.quality === 'crafted') cardTone = 'border-orange-600/70 bg-[#18120d] hover:border-orange-400';

    const dm = pipe.dupRelicMap.get(it.uid);
    const dupBadge = dm
      ? dm.isBest
        ? `<span class="px-1 rounded bg-emerald-950/90 border border-emerald-500/70 text-[9px] text-emerald-200 font-bold">★最佳1/${dm.total}</span>`
        : `<span class="px-1 rounded bg-amber-950/85 border border-amber-700/70 text-[9px] text-amber-300">次级${dm.rank}/${dm.total}</span>`
      : '';

    const summarizeTopAffixes = (limit = 3): string[] => {
      if (!it.identified) return ['未鉴定'];
      const chips: string[] = [];
      if (it.weaponDamage) chips.push(`伤${it.weaponDamage[0]}-${it.weaponDamage[1]}`);
      else if (it.defense) chips.push(`防${it.defense}`);
      const shortMap: Record<string, (v: any) => string> = {
        all_skills: v => `+${v}全技`,
        sorceress_skills: v => `+${v}法技`,
        faster_cast_rate: v => `+${v}%FCR`,
        increased_attack_speed: v => `+${v}%IAS`,
        faster_run_walk: v => `+${v}%高跑`,
        enhanced_damage_pct: v => `+${v}%ED`,
        flat_grief_damage: v => `+${v}悔恨伤`,
        all_resistances: v => `+${v}%全抗`,
        enemy_light_res_pierce: v => `-${v}%敌抗`,
        crushing_blow_pct: v => `+${v}%CB`,
        crit_deadly_pct: v => `+${v}%暴击`,
        damage_reduced_pct: v => `${v}%物免`,
        conviction_aura_lvl: v => `Lv.${v}信念`,
        fanaticism_aura_lvl: v => `Lv.${v}狂热`,
        meditation_aura_lvl: v => `Lv.${v}冥思`,
        teleport_oskill: v => `+${v}传送`,
        cannot_be_frozen: () => '防冰冻',
        indestructible: () => '不灭',
        magic_find: v => `+${v}%MF`,
        life_leech_pct: v => `${v}%吸血`,
        max_life: v => `+${v}生命`,
      };
      for (const m of it.modifiers || []) {
        if (chips.length >= limit) break;
        const fn = shortMap[m.stat];
        if (fn) chips.push(fn(m.value));
      }
      if (chips.length === 0 && it.sockets > 0) chips.push(`${it.sockets}孔底材`);
      return chips.slice(0, limit);
    };

    const msCheckIndicator = msOn
      ? `<span class="px-1.5 py-0.2 rounded border text-[10px] font-bold ${
          msChecked ? 'bg-amber-500 border-amber-300 text-black' : 'bg-stone-950 border-stone-600 text-stone-400'
        }">${msChecked ? '✓' : '☐'}</span>`
      : '';

    if (viewMode === 'gallery') {
      const title = it.identified ? it.displayName : `未鉴定 ${base.name}`;
      const chips = hl?.matched && hl.badges.length ? hl.badges.slice(0, 2) : summarizeTopAffixes(2);
      const usedS = getUsedSocketCount(it);
      const socDots =
        it.sockets > 0
          ? Array.from({ length: Math.min(6, it.sockets) })
              .map((_, i) => (i < usedS ? '●' : '○'))
              .join('')
          : '';
      return `
        <div data-select-uid="${it.uid}" tabindex="0" role="button" aria-label="${escapeHtmlSafe(title)}" class="item-select-btn cursor-pointer relative p-2 rounded-lg border transition flex flex-col items-center text-center justify-between gap-1 ${cardTone}${hlCls}">
          <div class="w-full flex items-center justify-between text-[9px] mono-num gap-0.5">
            ${msOn ? msCheckIndicator : `<span class="${it._isNewLoot ? 'px-1 rounded bg-yellow-500/20 border border-yellow-400 text-yellow-200 font-bold' : 'text-stone-500'}">${it._isNewLoot ? '✨新' : `L${it.ilvl}`}</span>`}
            ${isMercHl ? '<span class="px-1 rounded bg-teal-950 border border-teal-500/70 text-[8px] text-teal-200">随从</span>' : dupBadge}
            ${
              msOn
                ? `<button type="button" data-ms-inspect="${it.uid}" aria-label="查看详情" class="px-1 rounded bg-stone-900 border border-stone-700 text-stone-300 text-[10px]">🔍</button>`
                : `<button type="button" data-quick-lock="${it.uid}" aria-label="${it.locked ? '解锁装备' : '锁定装备'}" class="px-1 rounded hover:bg-black/60 ${
                    it.locked ? 'text-[#f3dc99]' : 'text-stone-500 hover:text-stone-200'
                  }">${it.locked ? '🔒' : '🔓'}</button>`
            }
          </div>
          <div class="relative w-12 h-12 rounded-lg bg-black/80 border border-stone-700/70 flex items-center justify-center">
            ${iconUri ? `<img src="${iconUri}" alt="" class="w-10 h-10 object-contain" style="${isPixelIcon ? 'image-rendering:pixelated;' : ''}" />` : ''}
            ${it.legendaryPotential ? `<span class="absolute -bottom-1 -right-1 px-1 rounded bg-purple-950 border border-purple-400 text-[9px] mono-num q-fused font-bold">${it.legendaryPotential}LP</span>` : ''}
            ${it.ethereal ? `<span class="absolute -top-1 -left-1 px-1 rounded bg-sky-950/90 border border-sky-500/60 text-[8px] mono-num text-sky-200">无形</span>` : ''}
          </div>
          <div class="w-full min-w-0">
            <div class="text-[11px] font-bold truncate ${_deps!.qualityCssClass(it)}" title="${escapeHtmlSafe(title)}">${escapeHtmlSafe(title)}</div>
            <div class="text-[10px] mono-num ${hl?.matched ? 'text-[#fde08d] font-bold' : 'text-[#b8ab96]'} truncate">${escapeHtmlSafe(chips.join(' · '))}</div>
            ${socDots ? `<div class="text-[9px] mono-num text-amber-300/90 tracking-tighter">${socDots}</div>` : ''}
          </div>
        </div>
      `;
    }

    // 词缀详列卡
    const title = it.identified ? it.displayName : `未鉴定的 ${base.name}`;
    const baseChips = summarizeTopAffixes(3);
    const reqCls = getItemAllowedClasses(it);
    const curPri =
      typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized && ChronicleRuntime.getActiveSlot()
        ? ChronicleRuntime.getActiveSlot().primaryMastery
        : 'storm_sorcery';
    const classBadge = reqCls
      ? `<span class="${reqCls.includes(curPri) ? 'text-amber-300' : 'text-red-400 font-semibold'}">[限:${escapeHtmlSafe(formatAllowedClassesLabel(reqCls, true))}]</span>`
      : '';

    return `
      <div data-select-uid="${it.uid}" tabindex="0" role="button" aria-label="${escapeHtmlSafe(title)}" class="item-select-btn cursor-pointer text-left p-2 rounded-lg border transition flex items-start gap-2 ${cardTone}${hlCls}">
        ${msOn ? `<div class="pt-1 shrink-0">${msCheckIndicator}</div>` : ''}
        ${
          iconUri
            ? `<div class="w-9 h-9 rounded bg-black/75 border border-stone-700/80 flex items-center justify-center shrink-0 mt-0.5"><img src="${iconUri}" alt="" class="w-8 h-8 object-contain" style="${isPixelIcon ? 'image-rendering:pixelated;' : ''}" /></div>`
            : ''
        }
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-semibold truncate ${_deps!.qualityCssClass(it)}">${
              it._isNewLoot ? '<span class="px-1 mr-1 rounded bg-yellow-500/20 border border-yellow-400 text-[9px] text-yellow-200 font-bold">✨新</span>' : ''
            }${escapeHtmlSafe(title)}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${isMercHl ? '<span class="text-[9px] px-1 rounded bg-teal-950 text-teal-200 border border-teal-600/60">随从可用</span>' : ''}
              ${!it.identified ? '<span class="text-[10px] px-1 rounded bg-red-950 text-red-300 border border-red-700/50">未鉴定</span>' : ''}
              ${
                msOn
                  ? `<button type="button" data-ms-inspect="${it.uid}" aria-label="查看详情" class="px-1.5 py-0.2 rounded bg-stone-900 border border-stone-700 text-[10px] text-stone-300">详情</button>`
                  : `<button type="button" data-quick-lock="${it.uid}" aria-label="${it.locked ? '解锁装备' : '锁定装备'}" class="px-1 py-0.2 rounded text-[11px] hover:bg-black/60 ${
                      it.locked ? 'text-[#f3dc99]' : 'text-stone-500 hover:text-stone-200'
                    }">${it.locked ? '🔒' : '🔓'}</button>`
              }
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1 text-[10px] mono-num text-[#c7b89e] mt-0.5">
            ${(hl?.matched
              ? hl.badges.map((b: string) => `<span class="px-1.5 py-0.1 rounded bg-[#36270e] border border-[#f2c45a] text-[#ffe59e] font-bold">${escapeHtmlSafe(b)}</span>`)
              : []
            )
              .concat(baseChips.map((c: string) => `<span class="px-1.5 py-0.1 rounded bg-black/55 border border-stone-800">${escapeHtmlSafe(c)}</span>`))
              .slice(0, 4)
              .join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] mono-num text-stone-400 mt-1">
            <span>${escapeHtmlSafe(base.name.split(' ')[0])} · L${it.ilvl}</span>
            ${dupBadge}
            ${classBadge}
            ${it._inLockbox && containerId === 'bag' ? '<span class="text-yellow-300 font-semibold">[★保险匣]</span>' : ''}
            ${it.ethereal ? '<span class="q-eth">[无形]</span>' : ''}
            ${it.sockets > 0 ? `<span class="text-stone-300">[${getUsedSocketCount(it)}/${it.sockets}孔]</span>` : ''}
            ${it.legendaryPotential ? `<span class="q-fused font-bold">★${it.legendaryPotential}LP</span>` : ''}
            ${it.isLegendaryFused ? '<span class="q-fused">[已融合]</span>' : ''}
            ${it.corrupted ? '<span class="q-corrupt font-bold">[已腐化]</span>' : ''}
          </div>
        </div>
      </div>
    `;
  },

  renderMaterialsContainerPane(): void {
    if (typeof document === 'undefined' || !_deps) return;
    const sub = this.materialSubTab;
    document.querySelectorAll<HTMLElement>('#invMaterialSubTabsBar [data-mat-subtab]').forEach(btn => {
      const sid = btn.getAttribute('data-mat-subtab') as InvMaterialSubTabId;
      const on = sid === sub;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.className = on
        ? 'ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target'
        : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
    });

    document.getElementById('invMatRunesSection')?.classList.toggle('hidden', sub !== 'runes');
    document.getElementById('invMatJewelsSection')?.classList.toggle('hidden', sub !== 'jewels');
    document.getElementById('invMatCurrenciesSection')?.classList.toggle('hidden', sub !== 'currencies');

    const rawCustomJewels = Array.isArray(Game.drawer?.customJewels) ? Game.drawer.customJewels.filter(Boolean) : [];
    const jBadge = document.getElementById('matJewelCountBadge');
    if (jBadge) jBadge.textContent = `(${rawCustomJewels.length}/60)`;

    const chkOwned = document.getElementById('chkRunesOwnedOnly') as HTMLInputElement | null;
    if (chkOwned) chkOwned.checked = this.runesOwnedOnly;

    if (sub === 'runes') {
      const runeGrid = document.getElementById('currencyDrawerGrid');
      if (runeGrid) {
        const list = this.runesOwnedOnly
          ? RUNES.filter((r: any) => (Number(Game.drawer?.runes?.[r.id]) || 0) > 0)
          : RUNES;
        if (list.length === 0) {
          runeGrid.innerHTML = `
            <div class="col-span-full py-7 px-4 text-center text-xs text-stone-400 space-y-2 rounded-lg bg-[#120f0c] border border-[#33291e]">
              <div>当前尚未持有任何符文（讨伐女伯爵、精英或符文圣殿可稳定获取 1#~33# 符文）。</div>
              <div><button type="button" data-show-all-runes="1" class="ruin-btn px-3 py-1 text-xs pd-touch-target">查看完整 33# 符文图鉴</button></div>
            </div>
          `;
        } else {
          runeGrid.innerHTML = list
            .map((r: any) => {
              const cnt = Number(Game.drawer?.runes?.[r.id]) || 0;
              const isSel = this.selectedSpecial?.kind === 'rune' && this.selectedSpecial.runeId === r.id;
              const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(r, 'rune') : '';
              return `
                <button type="button" data-select-rune="${r.id}" data-hover-rune="${r.id}" class="p-2 rounded-lg text-left border transition flex items-center justify-between gap-1.5 text-xs mono-num pd-touch-target ${
                  isSel
                    ? 'border-amber-400 bg-[#251c10] shadow-sm'
                    : cnt > 0
                      ? r.order >= 20
                        ? 'bg-stone-900/95 border-amber-700/60 hover:border-amber-400'
                        : 'bg-stone-900/90 border-stone-800 hover:border-stone-600'
                      : 'bg-stone-950/70 border-stone-900 opacity-55 hover:opacity-85'
                }">
                  <div class="flex items-center gap-1.5 min-w-0">
                    ${iconUri ? `<img src="${iconUri}" alt="" class="w-5 h-5 object-contain shrink-0" />` : ''}
                    <div class="min-w-0">
                      <div class="text-[10px] text-stone-400">#${String(r.order).padStart(2, '0')}</div>
                      <div class="q-rune font-semibold truncate">${escapeHtmlSafe(r.name.replace(/^\d+#\s*/, ''))}</div>
                    </div>
                  </div>
                  <span class="px-1.5 py-0.5 rounded bg-black/60 border border-stone-800 ${cnt > 0 ? 'text-amber-100 font-bold' : 'text-stone-600'} shrink-0">×${cnt}</span>
                </button>
              `;
            })
            .join('');
        }
      }
    } else if (sub === 'jewels') {
      this.renderJewelVaultSubPane();
    } else if (sub === 'currencies') {
      this.renderCurrenciesDetailSubPane();
    }
  },

  renderJewelVaultSubPane(): void {
    const jBox = document.getElementById('jewelDrawerStrip');
    if (!jBox) return;
    const ownedLegacyStatic = HORADRIC_JEWELS.filter((jw: any) => (Number(Game.drawer?.jewels?.[jw.id]) || 0) > 0);
    const rawCustom = Array.isArray(Game.drawer?.customJewels) ? Game.drawer.customJewels.filter(Boolean) : [];
    const tierOrder = (t: string) => (t === 'keystone' ? 3 : t === 'unique' ? 2 : 1);
    const sortedCustom = [...rawCustom].sort((a: any, b: any) => {
      if (Boolean(b.isPerfect) !== Boolean(a.isPerfect)) return b.isPerfect ? 1 : -1;
      if (tierOrder(b.tier || 'rare') !== tierOrder(a.tier || 'rare')) return tierOrder(b.tier || 'rare') - tierOrder(a.tier || 'rare');
      return (b.rollQualityPct ?? 50) - (a.rollQualityPct ?? 50);
    });
    const jwlFlt = (Game as any).jewelVaultFilter || 'all';
    const filteredCustom = sortedCustom.filter((cj: any) => {
      if (jwlFlt === 'keystone_facet') return cj.tier === 'keystone' || cj.tier === 'unique';
      if (jwlFlt === 'rare') return !cj.tier || cj.tier === 'rare';
      if (jwlFlt === 'perfect') return Boolean(cj.isPerfect);
      return true;
    });
    const ksFacetCnt = sortedCustom.filter((x: any) => x.tier === 'keystone' || x.tier === 'unique').length;
    const rareCnt = sortedCustom.filter((x: any) => !x.tier || x.tier === 'rare').length;
    const perfCnt = sortedCustom.filter((x: any) => x.isPerfect).length;
    const imperfectUnlockedCnt = sortedCustom.filter((x: any) => !x.locked && !x.isPerfect).length;

    const legacyHtml =
      ownedLegacyStatic.length > 0
        ? `
      <div class="p-2 rounded-lg bg-[#141018] border border-purple-800/50 space-y-1.5">
        <div class="text-[11px] text-purple-200 font-semibold">🏛 传承典藏整珠库存（点击查看用途）：</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          ${ownedLegacyStatic
            .map((jw: any) => {
              const cnt = Number(Game.drawer?.jewels?.[jw.id]) || 0;
              const ref = `static:${jw.id}`;
              const isSel = this.selectedSpecial?.kind === 'jewel' && this.selectedSpecial.ref === ref;
              return `
                <button type="button" data-select-jewel="${ref}" data-hover-jewel="${ref}" class="px-2 py-1.5 rounded border text-left ${
                  isSel ? 'border-amber-400 bg-[#251a2b]' : 'border-purple-800/60 bg-[#161218] hover:border-fuchsia-400'
                } transition flex items-center justify-between gap-1 text-[11px] mono-num pd-touch-target">
                  <span class="${jw.cls} font-bold truncate">${escapeHtmlSafe(jw.short)}</span>
                  <span class="text-stone-200 font-semibold shrink-0">×${cnt}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `
        : '';

    const fltPills = [
      ['all', `全部 (${sortedCustom.length}/60)`],
      ['keystone_facet', `★基石/刻面 (${ksFacetCnt})`],
      ['rare', `亮金珠 (${rareCnt})`],
      ['perfect', `★满变 (${perfCnt})`],
    ]
      .map(([fid, lbl]) => {
        const on = jwlFlt === fid;
        return `<button type="button" data-jewel-vault-filter="${fid}" class="px-2 py-1 rounded border text-[11px] transition pd-touch-target ${
          on ? 'bg-[#2a2013] border-[#d4af37] text-amber-200 font-bold' : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'
        }">${lbl}</button>`;
      })
      .join('');

    jBox.innerHTML = `
      ${legacyHtml}
      <div class="p-2.5 rounded-lg bg-[#15120e] border border-[#4a3b24] space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1">${fltPills}</div>
          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-salvage-imperfect-jewels="1" class="px-2 py-1 rounded border border-emerald-600/60 bg-emerald-950/80 hover:bg-emerald-900 text-[11px] text-emerald-200 font-semibold pd-touch-target">♻ 拆未锁非满变 (${imperfectUnlockedCnt})</button>
            <button type="button" data-salvage-rare-jewels="1" class="ruin-btn px-2 py-1 text-[11px] text-amber-200 pd-touch-target">🧹 拆未锁黄珠</button>
          </div>
        </div>
        ${
          filteredCustom.length > 0
            ? `<div class="pd-inv-scroll-list grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                ${filteredCustom
                  .map((cj: any) => {
                    const ref = `custom:${cj.uid}`;
                    const isSel = this.selectedSpecial?.kind === 'jewel' && this.selectedSpecial.ref === ref;
                    const isKs = cj.tier === 'keystone';
                    const isUniq = cj.tier === 'unique';
                    const nameCls = isKs ? 'q-keystone' : isUniq ? 'q-unique' : 'q-rare';
                    const cardBorder = isSel
                      ? 'border-amber-400 bg-[#251d11]'
                      : cj.isPerfect
                        ? 'border-yellow-400/90 bg-[#1d170b]'
                        : isKs
                          ? 'border-fuchsia-500/70 bg-[#180d1e]'
                          : isUniq
                            ? 'border-amber-600/55 bg-[#16120c]'
                            : 'border-stone-800 bg-black/60';
                    const jwIconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(cj, 'jewel') : '';
                    return `
                      <div data-select-jewel="${ref}" data-hover-jewel="${ref}" tabindex="0" role="button" class="cursor-pointer px-2 py-1.5 rounded border ${cardBorder} hover:border-amber-400/75 transition flex items-center justify-between gap-1.5 text-[11px] mono-num">
                        ${jwIconUri ? `<img src="${jwIconUri}" alt="" class="w-6 h-6 object-contain shrink-0 rounded bg-black/50 p-0.5 border border-stone-800" />` : ''}
                        <div class="min-w-0 flex-1">
                          <div class="${nameCls} font-bold truncate">${escapeHtmlSafe(cj.name)}</div>
                          <div class="text-[10px] text-stone-300 truncate">${escapeHtmlSafe(cj.desc)}</div>
                        </div>
                        <button type="button" data-lock-rare-jewel="${cj.uid}" aria-label="${cj.locked ? '解锁宝珠' : '锁定宝珠'}" class="px-1.5 py-0.5 rounded border shrink-0 ${
                          cj.locked ? 'border-amber-500 bg-amber-950/70 text-amber-200' : 'border-stone-700 bg-stone-900 text-stone-400'
                        } text-[10px]">${cj.locked ? '🔒' : '🔓'}</button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
            : `<div class="text-xs text-stone-500 py-4 text-center">${
                sortedCustom.length === 0 ? '宝珠收纳匣为空（地狱后期掉落，或点击上方前往祭坛雕琢/凝练）' : '当前筛选分类下暂无宝珠'
              }</div>`
        }
      </div>
    `;
  },

  renderCurrenciesDetailSubPane(): void {
    const box = document.getElementById('invCurrenciesDetailBox');
    if (!box) return;
    const m = Game.drawer?.materials || {};
    const totalRunes = Object.values<number>(Game.drawer?.runes || {}).reduce((a, b) => a + (Number(b) || 0), 0);
    const sl = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    const larzukVouchers = Number(sl?.questRewards?.larzukVouchers) || 0;
    const keys = (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.keys) || { terror: 0, hate: 0, destruction: 0 };
    const organs = (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.organs) || { brain: 0, eye: 0, horn: 0 };

    const items = [
      {
        title: '🪙 庇护所金币',
        val: (m.gold || 0).toLocaleString(),
        cls: 'text-yellow-300',
        desc: '用于复活契约随从、基德黑市盲赌暗金/绿装与购买传送聚气杖',
        actHtml: `<button type="button" data-goto-gamble="1" class="ruin-btn-ember px-2 py-0.5 text-[11px] font-semibold">去基德赌博 →</button>`,
      },
      {
        title: '✦ 奥术粉尘',
        val: String(m.arcane_dust || 0),
        cls: 'text-sky-300',
        desc: '分解魔法/亮金装备产出；用于 FP 洗练、手工橙装、方块打孔、护符灌注与宝珠雕琢',
      },
      {
        title: '⚒ 铁匠碎块',
        val: String(m.blacksmith_shard || 0),
        cls: 'text-amber-300',
        desc: '分解亮金与高阶装备产出；用于 FP 定向洗练、底材两段升阶与套装同族转换',
      },
      {
        title: '❖ 世界之石碎片',
        val: String(m.worldstone_shard || 0),
        cls: 'q-corrupt',
        desc: '恐怖地带与终局魔神掉落；用于瓦尔腐化博弈与定向凝练★基石神珠',
      },
      {
        title: '◆ 永恒余烬',
        val: String(m.eternal_ember || 0),
        cls: 'q-fused',
        desc: '守关魔神与去重 ≥2LP 重复暗金产出；用于 LP 传奇吞噬融合与拉苏克打孔',
      },
      {
        title: '🎫 拉苏克免费打孔券',
        val: `${larzukVouchers} 张`,
        cls: 'text-emerald-300',
        desc: '各难度首通第五幕 D15 奖励；免永恒余烬为任意未腐化 0 孔装备开启必出孔位',
      },
      {
        title: '◈ 符文总储备',
        val: `${totalRunes} 枚`,
        cls: 'q-rune',
        desc: '1# 艾尔 ~ 33# 萨德无限堆叠，零背包空间占用',
      },
      {
        title: '🗝 红门钥匙与魔神器官',
        val: `钥 ${keys.terror || 0}/${keys.hate || 0}/${keys.destruction || 0} · 器官 ${organs.brain || 0}/${organs.eye || 0}/${organs.horn || 0}`,
        cls: 'text-red-300',
        desc: '地狱三魔钥合成红门裂隙，集齐三器官开启崔斯特瑞姆讨伐地狱火炬',
      },
    ];

    box.innerHTML = items
      .map(
        it => `
        <div class="p-3 rounded-lg bg-[#14110d] border border-stone-800 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold ${it.cls}">${it.title}</span>
            <span class="font-bold text-sm text-white">${it.val}</span>
          </div>
          <div class="text-[11px] text-stone-400 leading-snug">${it.desc}</div>
          ${it.actHtml ? `<div class="pt-1">${it.actHtml}</div>` : ''}
        </div>
      `
      )
      .join('');
  },
};
