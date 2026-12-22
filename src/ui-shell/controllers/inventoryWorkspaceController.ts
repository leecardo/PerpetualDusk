/**
 * Layer 4 Inventory Overlay & Rules Sheet Facade (`src/ui-shell/controllers/inventoryWorkspaceController.ts`)
 *
 * Slimmed in v4.3.0.20: V4.1 `v41MainInventoryController.ts` exclusively renders and handles `#view-inventory`;
 * this facade retains `#invRulesSheetModal` auto-salvage rules modal, Escape-key overlay dismissal, and focus return.
 */
import {
  Game,
  createDefaultContainerFilterState,
  cloneContainerFilterState,
  getActiveRealmContextInfo,
  type InvContainerId,
  type InvRightPaneId,
  type InvLeftActorId,
  type InvMaterialSubTabId,
  type ContainerFilterState,
  type BatchOperationPreview,
} from '../../core-sim';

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

export const InventoryWorkspace = {
  rightPane: 'bag' as InvRightPaneId,
  leftActor: 'hero' as InvLeftActorId,
  materialSubTab: 'runes' as InvMaterialSubTabId,
  runesOwnedOnly: true,
  mobEquipModeOpen: false,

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

  selectedSpecial: null as SpecialInspectObject | null,
  inlineForgeExpanded: false,
  inspectorMoreOpen: false,

  multiSelect: {
    active: false,
    containerId: 'bag' as InvContainerId,
    uids: new Set<string>(),
  },

  activeBatchPreview: null as BatchOperationPreview | null,
  contextModalKind: null as 'sort' | 'view' | 'batch_menu' | 'equip_slot_picker' | 'rw_recipes' | 'rw_confirm' | null,
  pendingRwId: null as string | null,
  overlayTriggerEl: null as HTMLElement | null,
  isSearchComposing: false,

  altarReturnContext: null as AltarReturnContext | null,
  altarCreationFocus: {
    craftKind: 'charm_infuse' as AltarCraftKind,
    selectedGcUid: null as string | null,
    disappearedWarning: '',
  },

  lastRealmSlotSig: '',

  ensureSessionConsistency(): void {
    const info = getActiveRealmContextInfo();
    const sig = `${info.slotId}::${info.realmKey}`;
    if (this.lastRealmSlotSig && this.lastRealmSlotSig !== sig) {
      this.exitMultiSelect();
      this.closeAllInventoryOverlays(false);
      this.altarReturnContext = null;
      this.altarCreationFocus.selectedGcUid = null;
      this.altarCreationFocus.disappearedWarning = '';
      this.selectedSpecial = null;
    }
    this.lastRealmSlotSig = sig;
    if (Game.inventoryTab !== 'bag' && Game.inventoryTab !== 'stash') {
      Game.inventoryTab = 'bag';
    }
  },

  getActiveEquipContainer(): InvContainerId {
    if (this.rightPane === 'bag' || this.rightPane === 'stash') return this.rightPane;
    return Game.inventoryTab === 'stash' ? 'stash' : 'bag';
  },

  setContainerViewMode(containerId: InvContainerId, mode: 'detail' | 'gallery'): void {
    this.viewModeByContainer[containerId] = mode;
  },

  rememberTrigger(el?: HTMLElement | null): void {
    if (el) this.overlayTriggerEl = el;
  },

  restoreOverlayFocus(): void {
    const el = this.overlayTriggerEl;
    this.overlayTriggerEl = null;
    if (el && typeof el.focus === 'function') {
      try {
        el.focus({ preventScroll: true });
      } catch {}
    }
  },

  enterMultiSelect(seedUid?: string): void {
    this.multiSelect.active = true;
    this.multiSelect.containerId = this.getActiveEquipContainer();
    this.multiSelect.uids.clear();
    if (seedUid) this.multiSelect.uids.add(seedUid);
  },

  exitMultiSelect(): void {
    this.multiSelect.active = false;
    this.multiSelect.uids.clear();
  },

  updateFilterState(
    containerId: InvContainerId,
    updater: (prev: ContainerFilterState) => ContainerFilterState,
    shouldRender = true,
  ): void {
    this.filters[containerId] = cloneContainerFilterState(updater(this.filters[containerId]));
    if (shouldRender) _deps?.renderInventoryView();
  },

  closeBatchPreviewModal(restoreFocus = true): void {
    this.activeBatchPreview = null;
    if (typeof document !== 'undefined') {
      document.getElementById('invBatchPreviewModal')?.classList.add('hidden');
    }
    if (restoreFocus) this.restoreOverlayFocus();
  },

  closeAllInventoryOverlays(restoreFocus = true): void {
    if (typeof document === 'undefined') return;
    for (const id of ['invRulesSheetModal', 'invHuntSheetModal', 'invContextActionModal', 'invBatchPreviewModal']) {
      document.getElementById(id)?.classList.add('hidden');
    }
    this.activeBatchPreview = null;
    this.contextModalKind = null;
    this.pendingRwId = null;
    if (restoreFocus) this.restoreOverlayFocus();
  },

  handleEscapeKey(): boolean {
    if (typeof document === 'undefined') return false;
    for (const id of ['invBatchPreviewModal', 'invContextActionModal', 'invHuntSheetModal', 'invRulesSheetModal']) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) {
        el.classList.add('hidden');
        this.activeBatchPreview = null;
        this.contextModalKind = null;
        this.pendingRwId = null;
        this.restoreOverlayFocus();
        return true;
      }
    }
    return false;
  },

  hasBlockingModalOpen(): boolean {
    if (typeof document === 'undefined') return false;
    for (const id of ['invBatchPreviewModal', 'invContextActionModal', 'invHuntSheetModal', 'invRulesSheetModal']) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
  },

  syncRulesSummaryBadge(): void {},

  openRulesModal(trigger?: HTMLElement | null): void {
    if (typeof document === 'undefined') return;
    this.closeAllInventoryOverlays(false);
    this.rememberTrigger(trigger);
    const ux = _deps?.getRuinsUx?.();
    const wChk = document.getElementById('chkFilterWhite') as HTMLInputElement | null;
    const mChk = document.getElementById('chkFilterMagic') as HTMLInputElement | null;
    const rChk = document.getElementById('chkFilterRare') as HTMLInputElement | null;
    const sChk = document.getElementById('chkAutoStashValuableBases') as HTMLInputElement | null;
    const idChk = document.getElementById('chkAutoIdentify') as HTMLInputElement | null;
    const sortChk = document.getElementById('chkAutoSortOnDeposit') as HTMLInputElement | null;
    if (wChk) wChk.checked = Boolean(Game.filter?.ignoreWhite);
    if (mChk) mChk.checked = Boolean(Game.filter?.salvageMagic);
    if (rChk) rChk.checked = Boolean(Game.filter?.salvageLowRare);
    if (sChk) sChk.checked = (Game.filter as any)?.autoStashValuableBases !== false;
    if (idChk) idChk.checked = !ux || ux.autoIdentifyEnabled !== false;
    if (sortChk) sortChk.checked = Game.autoSortOnDeposit !== false;
    document.getElementById('invRulesSheetModal')?.classList.remove('hidden');
  },

  renderFullInventoryWorkspace(): void {},
  renderMaterialsContainerPane(): void {},
  renderUnifiedInspector(): void {},
  renderWorkshopReturnBanner(): void {},
  syncPaneToSelectedItemIfExternal(_uid?: string | null): void {},
  syncSunderEffectiveStatusUI(): void {},
  selectSpecialObject(_obj: SpecialInspectObject, _trigger?: HTMLElement | null): void {},
  selectEquipmentUid(_uid: string, _trigger?: HTMLElement | null): void {},
  switchRightPane(pane: InvRightPaneId): void { this.rightPane = pane; },
  switchLeftActor(actor: InvLeftActorId): void { this.leftActor = actor; },
  setMobileEquipMode(open: boolean, _trigger?: HTMLElement | null): void { this.mobEquipModeOpen = open; },
  clearAllFiltersForActiveContainer(): void {},
  closeMobileInspectorSheet(_restoreFocus = true): void {},
  navigateToAltarCreation(_kind: AltarCraftKind, _targetUid: string | null, _tab?: string): void {},
  returnFromAltarToInventory(): void {},
  saveCurrentGridScroll(): void {},
};
