/**
 * PerpetualDusk V4.1 · Single-Source Main Inventory, Shared Stash, 3x3 Relic Satchel & Materials Controller (P0 + P1 + P2)
 * Drives `#view-inventory` directly from `V41LiveSession` with composite Hunt filters, Multi-Select,
 * Read-Only Batch Salvage/Dedupe Preview, View Switcher, Reserve-Aware Bulk Rune Combine, and Mobile Paper-Doll Drawer.
 */

import {
  ALL_24_GEMS_V41,
  ALL_24_RUNES_V41,
  ALL_64_AFFIX_FAMILIES_V41,
  ALL_6_SUNDER_RELICS_V41,
  BAG_CAPACITY_V41,
  STASH_CAPACITY_V41,
  ChronicleRuntime,
  canClassEquipBaseInHeroSlotV43,
  compareMercSlotCandidateV41,
  computeSalvageYieldV41,
  createInventoryL1ContextV44,
  ELEM_ZH_V44,
  evaluateBatchCombineRunesV44,
  evaluateDefeatResistanceCandidatesV44,
  evaluateInventoryItemL1V44,
  evaluateInventoryItemL2V44,
  evaluatePostRunLootTriageV44,
  getFormalGemByIdV41,
  isValuableRunewordBaseV41,
  isEquipmentCollectibleV41,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  Game,
  HERO_EQUIP_SLOTS_V41,
  HERO_SLOT_LABELS_ZH_V41,
  MERC_EQUIP_SLOTS_V41,
  MERC_SLOT_LABELS_ZH_V41,
  projectMercenaryStatsV41,
  projectV41LoadoutToHostGameV4,
  V41_RUNE_UPGRADE_RECIPES,
  type DefeatResistCandidateV44,
  computeJewelBatchSalvageYieldV48,
  selectExcessDuplicateUniqueJewelUidsV48,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemBatchCombineModeV44,
  type GemColorV41,
  type GemIdV41,
  type HeroEquipSlotV41,
  type MercEquipSlotV41,
  type RuneIdV41,
  type V41LiveSession,
  missingRequirementsZhV41,
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { hasPendingV41SettlementsV4, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { switchMainTab } from './eventRouter';
import { renderAll, showToast } from './hudAndViewsController';
import { refreshAutoEquipButtonsUI } from './ceremonyAndStageUiController';
import {
  createDefaultV41HuntState,
  matchesV41HuntFilter,
  openV41BatchMenuModal,
  openV41BatchSalvagePreviewModal,
  openV41HuntModal,
  openV41ViewModeModal,
  renderV41ActiveConditionsBar,
  renderV41MultiSelectBar,
  type V41HuntFilterState,
} from './v41InventoryP2Overlays';
import { isGoalPinnedV44, togglePinGoalV44 } from './v44GoalTrackerUi';
import { syncSelectOptionsPreservingOpenV43 } from './selectDomPreserverV43';
import {
  escHtmlV41,
  formatAffixTierLabelZhV43,
  formatBaseHandednessTagZhV43,
  formatCompactItemSubtitleZhV41,
  formatPayloadLinesZhV41,
  formatSocketSummaryZhV41,
  rarityTextClassV41,
  renderFullItemTooltipHtmlV41,
} from './v41ItemFormatterZh';
import {
  autoEquipBestFromV41BagSmart,
  executeSmartHeroEquipV41,
  findOwnedEquipmentFastV43,
  renderOwnedRelicOptionsV41,
  getProgressiveVendorBasesForHeroV41,
  renderEquippedComparisonHtmlV41,
  getEquipmentEvaluatorForSessionV41,
  translateV41ErrorCodeZh,
} from './v41EquipCompareAndSmartWear';
import {
  getV41CurrencyIconUri,
  getV41EquipmentIconUri,
  getV41GemIconUri,
  getV41RelicIconUri,
  getV41RuneIconUri,
  rarityBorderClassV41,
  renderV41IconBoxHtml,
  renderV41InlineMiniIconHtml,
} from './v41IconRenderer';
import { focusAltarSocketJewelUidV48, openAltarW11ForItemV47 } from './v41MainWorkshopController';
import {
  formatJewelPayloadLinesZhV49,
  JEWEL_SORT_OPTIONS_V49,
  renderJewelBatchManageBarHtmlV49,
  renderJewelGroupCardsHtmlV49,
  renderJewelPaginationBarHtmlV49,
  type JewelRarityFilterV48,
  type JewelSortModeV49,
  type JewelStatTagV48,
} from './v48JewelOrganizationUi';
import {
  buildJewelFilterOnlyKeyV49,
  createJewelConfirmSnapshotV49,
  evaluateJewelSelectionStateV49,
  invalidateJewelBoxCacheV49,
  projectJewelBoxCachedV49,
} from './inventory/jewelBoxProjectionV49';
import {
  buildV41HeroSessionKeyV49,
  closeJewelConfirmModalV49,
  openJewelConfirmModalV49,
} from './v49JewelConfirmModalUi';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import { replaceHtmlPreservingDetails } from './detailsState';
import { renderSafeHtml, renderSafeHtmlIfChanged } from './renderSafeHtml';
import { patchInteractiveHtmlV43 } from './battleInteractiveDomGuardV43';
import { getItemWearDiagnosticV41 } from './v41ItemRequirements';
import {
  executeAtomicBatchCombineGemsUiV44,
  executeAtomicBatchCombineRunesUiV44,
  formatRuneCombineBlockerSummaryZhV44,
  getLastRuneCombineGainV44,
  openHarvestContinuousTriageModalV44,
  renderGemBatchCombineToolbarHtmlV44,
  renderPostRunLootTriageBarHtmlV44,
  renderRoleTagBadgesHtmlV44,
} from './v44InventoryDecisionUi';
import { INVENTORY_PAGE_SIZE, inventoryPageKey, matchesInventoryQuality, projectInventoryList } from './inventory/listState';

type RightPaneV41 = 'bag' | 'stash' | 'charms' | 'materials';
type ActorPaneV41 = 'hero' | 'merc';
type MatSubtabV41 = 'runes' | 'gems' | 'jewels' | 'currencies';

let _invJewelImeComposingV49 = false;
let _lastLeftAndInspSigV49 = '';

const uiState = {
  actor: 'hero' as ActorPaneV41,
  rightPane: 'bag' as RightPaneV41,
  partFilter: 'all' as 'all' | 'weapon' | 'offhand' | 'armor' | 'jewelry',
  qualityFilter: 'all',
  searchKw: '',
  hunt: createDefaultV41HuntState(),
  viewMode: 'gallery' as 'gallery' | 'detail',
  page: 0,
  decisionFilter: 'all' as 'all' | 'worth_compare' | 'upgrade' | 'wearable' | 'collection',
  pageKey: '',
  multiSelectActive: false,
  multiSelectedUids: new Set<string>(),
  onlySelectedFilter: false,
  matSubtab: 'runes' as MatSubtabV41,
  selectedItemUid: '',
  selectedVendorSpec: '',
  selectedRelicUid: '',
  mobileShowEquip: false,
  mobileInspectorOpen: false,
  invBatchGemColor: 'all' as 'all' | GemColorV41,
  jewelRarityFilter: 'all' as JewelRarityFilterV48,
  jewelStatFilter: 'all' as JewelStatTagV48,
  jewelOnlyLocked: false,
  jewelSearchKw: '',
  jewelSortMode: 'default' as JewelSortModeV49,
  jewelPage: 0,
  jewelPrevFilterSortKey: '',
  jewelBatchMode: false,
  jewelSelectedUids: [] as string[],
  jewelExpandedGroups: new Set<string>(),
  jewelMemberPages: {} as Record<string, number>,
  defeatPrepElement: null as ElementV4 | null,
  defeatPrepScope: 'all' as 'all' | 'wearable' | 'bag' | 'stash',
  immunityRelicElement: null as ElementV4 | null,
  immunityRelicTargetZh: '',
  immunityMercElement: null as ElementV4 | null,
  immunityMercTargetZh: '',
  staleMissingItemNoticeZhV47: '',
};

export interface V41InventoryContextSnapshotV44 {
  readonly actor: ActorPaneV41;
  readonly rightPane: RightPaneV41;
  readonly partFilter: typeof uiState.partFilter;
  readonly qualityFilter: string;
  readonly searchKw: string;
  readonly hunt: V41HuntFilterState;
  readonly viewMode: typeof uiState.viewMode;
  readonly decisionFilter: typeof uiState.decisionFilter;
  readonly page: number;
  readonly multiSelectActive: boolean;
  readonly multiSelectedUids: readonly string[];
  readonly onlySelectedFilter: boolean;
  readonly matSubtab: MatSubtabV41;
  readonly jewelRarityFilter?: JewelRarityFilterV48;
  readonly jewelStatFilter?: JewelStatTagV48;
  readonly jewelOnlyLocked?: boolean;
  readonly jewelSearchKw?: string;
  readonly jewelSortMode?: JewelSortModeV49;
  readonly jewelPage?: number;
  readonly selectedItemUid: string;
  readonly mobileShowEquip: boolean;
  readonly mobileInspectorOpen: boolean;
  readonly defeatPrepElement: ElementV4 | null;
  readonly defeatPrepScope: typeof uiState.defeatPrepScope;
  readonly bagGridScrollTop: number;
  readonly inspectorScrollTop: number;
}

function pulseCrossPageHighlightV44(el: HTMLElement | null): void {
  if (!el) return;
  try {
    el.scrollIntoView?.({ block: 'nearest' });
  } catch {
    // ignore mini-DOM without scrollIntoView options
  }
  el.setAttribute('data-v44-focus-pulse', '1');
}

function syncInventoryMobileViewDomV44(): void {
  if (typeof document === 'undefined') return;
  const sec = document.getElementById('view-inventory');
  if (sec) {
    if (uiState.mobileShowEquip) sec.setAttribute('data-mob-equip-mode', '1');
    else sec.removeAttribute('data-mob-equip-mode');
  }
  const insp = document.getElementById('itemInspectorBox');
  const backdrop = document.getElementById('mobInvSheetBackdrop');
  if (insp) {
    if (uiState.mobileInspectorOpen) insp.setAttribute('data-mob-sheet-open', '1');
    else insp.removeAttribute('data-mob-sheet-open');
  }
  if (backdrop) {
    backdrop.classList.toggle('hidden', !uiState.mobileInspectorOpen);
  }
}

export function exportV41InventoryUiSnapshotV44(): V41InventoryContextSnapshotV44 {
  const bagEl = typeof document !== 'undefined' ? document.getElementById('inventoryItemsGrid') : null;
  const inspEl = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('#itemInspectorBox .pd-insp-scroll-body') : null;
  return {
    actor: uiState.actor,
    rightPane: uiState.rightPane,
    partFilter: uiState.partFilter,
    qualityFilter: uiState.qualityFilter,
    searchKw: uiState.searchKw,
    hunt: { ...uiState.hunt },
    viewMode: uiState.viewMode,
    decisionFilter: uiState.decisionFilter,
    page: uiState.page,
    multiSelectActive: uiState.multiSelectActive,
    multiSelectedUids: [...uiState.multiSelectedUids],
    onlySelectedFilter: uiState.onlySelectedFilter,
    matSubtab: uiState.matSubtab,
    jewelRarityFilter: uiState.jewelRarityFilter,
    jewelStatFilter: uiState.jewelStatFilter,
    jewelOnlyLocked: uiState.jewelOnlyLocked,
    jewelSearchKw: uiState.jewelSearchKw,
    jewelSortMode: uiState.jewelSortMode,
    jewelPage: uiState.jewelPage,
    selectedItemUid: uiState.selectedItemUid,
    mobileShowEquip: uiState.mobileShowEquip,
    mobileInspectorOpen: uiState.mobileInspectorOpen,
    defeatPrepElement: uiState.defeatPrepElement,
    defeatPrepScope: uiState.defeatPrepScope,
    bagGridScrollTop: Number(bagEl?.scrollTop || 0),
    inspectorScrollTop: Number(inspEl?.scrollTop || 0),
  };
}

export function restoreV41InventoryUiSnapshotV44(snap: V41InventoryContextSnapshotV44): void {
  const v41 = getActiveV41LiveSession();
  uiState.actor = snap.actor;
  uiState.rightPane = snap.rightPane;
  uiState.partFilter = snap.partFilter;
  uiState.qualityFilter = snap.qualityFilter;
  uiState.searchKw = snap.searchKw;
  uiState.hunt = snap.hunt ? { ...snap.hunt } : createDefaultV41HuntState();
  uiState.viewMode = snap.viewMode ?? 'gallery';
  uiState.decisionFilter = snap.decisionFilter;
  uiState.page = snap.page;
  uiState.multiSelectActive = Boolean(snap.multiSelectActive);
  uiState.multiSelectedUids = new Set(snap.multiSelectedUids ?? []);
  uiState.onlySelectedFilter = Boolean(snap.onlySelectedFilter);
  uiState.pageKey = inventoryPageKey(uiState);
  uiState.matSubtab = snap.matSubtab ?? 'runes';
  uiState.jewelRarityFilter = snap.jewelRarityFilter ?? 'all';
  uiState.jewelStatFilter = snap.jewelStatFilter ?? 'all';
  uiState.jewelOnlyLocked = Boolean(snap.jewelOnlyLocked);
  uiState.jewelSearchKw = snap.jewelSearchKw ?? '';
  uiState.jewelSortMode = snap.jewelSortMode ?? 'default';
  uiState.jewelPage = Math.max(0, snap.jewelPage ?? 0);
  uiState.jewelPrevFilterSortKey = '';
  uiState.jewelBatchMode = false;
  uiState.jewelSelectedUids = [];
  closeJewelConfirmModalV49(false);
  const snapItemExists = !snap.selectedItemUid || (v41 ? Boolean(findItemEverywhere(v41, snap.selectedItemUid)) : true);
  if (snapItemExists) {
    uiState.selectedItemUid = snap.selectedItemUid;
    uiState.mobileShowEquip = snap.mobileShowEquip;
    uiState.mobileInspectorOpen = snap.mobileInspectorOpen;
    uiState.staleMissingItemNoticeZhV47 = '';
  } else {
    uiState.selectedItemUid = '';
    uiState.mobileShowEquip = false;
    uiState.mobileInspectorOpen = false;
    uiState.staleMissingItemNoticeZhV47 = '原检视装备已拆解或移走，已安全退回当前容器列表，未自动选中其他装备。';
    showToast('原检视装备已拆解或移走，已返回安全列表。', 'info');
  }
  uiState.defeatPrepElement = snap.defeatPrepElement ?? null;
  uiState.defeatPrepScope = snap.defeatPrepScope ?? 'all';
  if (typeof document !== 'undefined') {
    const inp = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
    if (inp) inp.value = snap.searchKw;
    const qSel = document.getElementById('selInvQualityOrPurpose') as HTMLSelectElement | null;
    if (qSel) qSel.value = snap.qualityFilter;
  }
  syncInventoryMobileViewDomV44();
  if (v41) renderV41MainInventoryWorkspace(v41);
  if (typeof document !== 'undefined') {
    const bagEl = document.getElementById('inventoryItemsGrid');
    if (bagEl) bagEl.scrollTop = snap.bagGridScrollTop;
    const inspEl = document.querySelector<HTMLElement>('#itemInspectorBox .pd-insp-scroll-body');
    if (inspEl) inspEl.scrollTop = snap.inspectorScrollTop;
  }
}

export function openV41InventoryFilteredToV44(opts: {
  readonly rightPane?: RightPaneV41;
  readonly searchKw?: string;
  readonly decisionFilter?: typeof uiState.decisionFilter;
  readonly partFilter?: typeof uiState.partFilter;
  readonly huntStatFocus?: V41HuntFilterState['statFocus'];
  readonly clearFilters?: boolean;
}): void {
  const v41 = getActiveV41LiveSession();
  if (opts.clearFilters) {
    uiState.partFilter = 'all';
    uiState.qualityFilter = 'all';
    uiState.searchKw = '';
    uiState.hunt = createDefaultV41HuntState();
    uiState.decisionFilter = 'all';
    uiState.onlySelectedFilter = false;
  }
  uiState.defeatPrepElement = null;
  if (opts.rightPane) uiState.rightPane = opts.rightPane;
  if (opts.searchKw !== undefined) uiState.searchKw = opts.searchKw;
  if (opts.decisionFilter) uiState.decisionFilter = opts.decisionFilter;
  if (opts.partFilter) uiState.partFilter = opts.partFilter;
  if (opts.huntStatFocus) uiState.hunt = { ...uiState.hunt, statFocus: opts.huntStatFocus };
  uiState.page = 0;
  // UI-08: ensure mobile view switches to container pane (not stuck on hero/merc equipment view)
  uiState.mobileShowEquip = false;
  uiState.mobileInspectorOpen = false;
  switchMainTab('inventory');
  syncInventoryMobileViewDomV44();
  if (typeof document !== 'undefined') {
    const inp = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
    if (inp) inp.value = uiState.searchKw;
    const qSel = document.getElementById('selInvQualityOrPurpose') as HTMLSelectElement | null;
    if (qSel) qSel.value = uiState.qualityFilter;
  }
  if (v41) renderV41MainInventoryWorkspace(v41);
  if (typeof document !== 'undefined') {
    const focusEl = uiState.rightPane === 'charms'
      ? document.getElementById('charmMatrixCard')
      : uiState.rightPane === 'materials'
        ? document.getElementById('invMaterialsPane')
        : document.getElementById('invEquipmentContainerPane');
    pulseCrossPageHighlightV44(focusEl);
  }
}

export function openV41InventoryDefeatPrepV44(element: ElementV4, preferredItemUid?: string | null): void {
  const v41 = getActiveV41LiveSession();
  uiState.rightPane = 'bag';
  uiState.partFilter = 'all';
  uiState.qualityFilter = 'all';
  uiState.searchKw = '';
  uiState.hunt = createDefaultV41HuntState();
  uiState.decisionFilter = 'all';
  uiState.onlySelectedFilter = false;
  uiState.defeatPrepElement = element;
  uiState.defeatPrepScope = 'all';
  uiState.page = 0;
  uiState.staleMissingItemNoticeZhV47 = '';
  const hasPreferred = Boolean(preferredItemUid && v41 && findItemEverywhere(v41, preferredItemUid));
  if (hasPreferred && preferredItemUid) {
    uiState.selectedItemUid = preferredItemUid;
  }
  uiState.mobileShowEquip = false;
  uiState.mobileInspectorOpen = hasPreferred;
  switchMainTab('inventory');
  syncInventoryMobileViewDomV44();
  if (typeof document !== 'undefined') {
    const inp = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
    if (inp) inp.value = '';
    const qSel = document.getElementById('selInvQualityOrPurpose') as HTMLSelectElement | null;
    if (qSel) qSel.value = 'all';
  }
  if (v41) renderV41MainInventoryWorkspace(v41);
  if (typeof document !== 'undefined') {
    pulseCrossPageHighlightV44(document.getElementById('v44InvDefeatPrepBanner'));
  }
}

export function openV41RelicSatchelForImmunityV44(element: ElementV4, targetNameZh = ''): void {
  const v41 = getActiveV41LiveSession();
  uiState.rightPane = 'charms';
  uiState.defeatPrepElement = null;
  uiState.immunityRelicElement = element;
  uiState.immunityRelicTargetZh = targetNameZh;
  uiState.mobileShowEquip = false;
  uiState.mobileInspectorOpen = false;
  if (v41) {
    const relicDef = ALL_6_SUNDER_RELICS_V41.find((d) => d.payload.sunderElement === element);
    const owned = relicDef
      ? (v41.getSession().wallet.relics ?? []).find((r) => r.relicDefId === relicDef.relicDefId)
      : undefined;
    if (owned) uiState.selectedRelicUid = owned.relicUid;
  }
  switchMainTab('inventory');
  syncInventoryMobileViewDomV44();
  if (v41) renderV41MainInventoryWorkspace(v41);
  if (typeof document !== 'undefined') {
    pulseCrossPageHighlightV44(document.getElementById('charmMatrixCard'));
  }
}

export function getActiveDefeatPrepElementV44(): ElementV4 | null {
  return uiState.defeatPrepElement;
}

export function clearV41InventoryDefeatPrepModeV47(): void {
  uiState.defeatPrepElement = null;
  uiState.defeatPrepScope = 'all';
}

export function resetV41MainInventoryUiState(): void {
  uiState.actor = 'hero';
  uiState.rightPane = 'bag';
  uiState.partFilter = 'all';
  uiState.qualityFilter = 'all';
  uiState.searchKw = '';
  uiState.hunt = createDefaultV41HuntState();
  uiState.page = 0;
  uiState.pageKey = '';
  uiState.decisionFilter = 'all';
  uiState.multiSelectActive = false;
  uiState.multiSelectedUids.clear();
  uiState.onlySelectedFilter = false;
  uiState.matSubtab = 'runes';
  uiState.selectedItemUid = '';
  uiState.mobileShowEquip = false;
  uiState.mobileInspectorOpen = false;
  uiState.invBatchGemColor = 'all';
  uiState.jewelRarityFilter = 'all';
  uiState.jewelStatFilter = 'all';
  uiState.jewelOnlyLocked = false;
  uiState.jewelSearchKw = '';
  uiState.jewelSortMode = 'default';
  uiState.jewelPage = 0;
  uiState.jewelPrevFilterSortKey = '';
  uiState.jewelBatchMode = false;
  uiState.jewelSelectedUids = [];
  uiState.jewelExpandedGroups.clear();
  uiState.jewelMemberPages = {};
  _invJewelImeComposingV49 = false;
  _lastLeftAndInspSigV49 = '';
  invalidateJewelBoxCacheV49();
  closeJewelConfirmModalV49(false);
  uiState.defeatPrepElement = null;
  uiState.defeatPrepScope = 'all';
  uiState.immunityRelicElement = null;
  uiState.immunityRelicTargetZh = '';
  uiState.immunityMercElement = null;
  uiState.immunityMercTargetZh = '';
  uiState.staleMissingItemNoticeZhV47 = '';
  if (typeof document !== 'undefined') {
    document.getElementById('view-inventory')?.removeAttribute('data-mob-equip-mode');
    document.getElementById('itemInspectorBox')?.removeAttribute('data-mob-sheet-open');
    document.getElementById('mobInvSheetBackdrop')?.classList.add('hidden');
  }
}

export function setSelectedWorkshopTargetUidFromInventoryV41(itemUid: string): void {
  const g = globalThis as typeof globalThis & { PerpetualDuskV41?: { focusedWorkshopItemUid?: string } };
  if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = itemUid;
  const sel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  if (sel && itemUid) sel.value = itemUid;
}

export function focusV41MercenaryInventoryPane(
  itemUid?: string | null,
  immunityCtx?: { readonly immunityElement?: ElementV4; readonly targetNameZh?: string },
): boolean {
  const v41 = getActiveV41LiveSession();
  if (!v41) return false;
  uiState.actor = 'merc';
  // UI-08: ensure mobile view opens equipment pane so merc slots are actually visible!
  uiState.mobileShowEquip = true;
  uiState.mobileInspectorOpen = Boolean(itemUid);
  if (immunityCtx?.immunityElement) {
    uiState.immunityMercElement = immunityCtx.immunityElement;
    uiState.immunityMercTargetZh = immunityCtx.targetNameZh || '';
  }
  if (itemUid) {
    const found = findItemEverywhere(v41, itemUid);
    if (found) uiState.selectedItemUid = itemUid;
  }
  switchMainTab('inventory');
  syncInventoryMobileViewDomV44();
  renderV41MainInventoryWorkspace(v41);
  if (typeof document !== 'undefined') {
    pulseCrossPageHighlightV44(document.getElementById('invMercEquipSection'));
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
  return true;
}

export function focusAndInspectV41ItemByUid(itemUid: string): boolean {
  const v41 = getActiveV41LiveSession();
  if (!v41 || !itemUid) return false;
  const found = findItemEverywhere(v41, itemUid);
  if (!found) return false;
  uiState.selectedItemUid = itemUid;
  uiState.mobileInspectorOpen = true;
  if (found.location === 'stash') {
    uiState.rightPane = 'stash';
    uiState.mobileShowEquip = false;
  } else if (found.location === 'bag') {
    uiState.rightPane = 'bag';
    uiState.mobileShowEquip = false;
  } else if (found.location === 'merc') {
    uiState.actor = 'merc';
    uiState.mobileShowEquip = true;
  } else {
    uiState.actor = 'hero';
    uiState.mobileShowEquip = true;
  }
  switchMainTab('inventory');
  syncInventoryMobileViewDomV44();
  renderV41MainInventoryWorkspace(v41);
  if (typeof document !== 'undefined') {
    pulseCrossPageHighlightV44(document.getElementById('itemInspectorBox'));
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
  return true;
}

export function syncV41RulesSummaryBadgeDom(): void {
  if (typeof document === "undefined") return;
  const badge = document.getElementById("invRulesSummaryBadge");
  if (badge) badge.textContent = formatLootFilterSummaryText();
}

function formatLootFilterSummaryText(): string {
  const flt = (Game as any)?.filter;
  const parts: string[] = [];
  if (flt?.ignoreWhite !== false && flt?.salvageWhite !== false) parts.push('非符语白装');
  if (flt?.salvageMagic) parts.push('蓝');
  if (flt?.salvageLowRare || flt?.salvageRare) parts.push('低阶黄');
  const stashSuffix = flt?.autoStashValuableBases !== false ? ' · 符语底材自动入库' : '';
  return `自动分解：${parts.join('/') || '关闭'}${stashSuffix} · 满包转仓库`;
}

function classifyPartGroup(baseId: string): 'weapon' | 'offhand' | 'armor' | 'jewelry' {
  const base = FORMAL_CATALOG_V41.getBaseById(baseId);
  if (!base) return 'armor';
  if (base.allowedHeroSlots.includes('amulet') || base.allowedHeroSlots.includes('ringLeft')) return 'jewelry';
  if (base.allowedHeroSlots.includes('offHand') && !base.allowedHeroSlots.includes('mainHand')) return 'offhand';
  if (base.allowedHeroSlots.includes('mainHand') || base.allowedMercSlots?.includes('mercWeapon')) return 'weapon';
  return 'armor';
}

let _affixFamMapV43: Map<string, (typeof ALL_64_AFFIX_FAMILIES_V41)[number]> | null = null;
function getAffixFamilyFastV43(affixId: string) {
  if (!_affixFamMapV43) {
    _affixFamMapV43 = new Map(ALL_64_AFFIX_FAMILIES_V41.map((f) => [f.affixId, f]));
  }
  return _affixFamMapV43.get(affixId);
}

const _equipIconUriCacheV43 = new Map<string, string>();
function getCachedEquipIconUriV43(baseId: string, rarity: EquipmentInstanceV41['rarity']): string {
  const key = `${baseId}:${rarity}`;
  let uri = _equipIconUriCacheV43.get(key);
  if (uri === undefined) {
    uri = getV41EquipmentIconUri(baseId, rarity);
    if (_equipIconUriCacheV43.size < 512) _equipIconUriCacheV43.set(key, uri);
  }
  return uri;
}

function buildCraftDetailInnerHtmlV43(it: EquipmentInstanceV41, showFullAffixes: boolean): string {
  const detailAffixes =
    showFullAffixes && it.affixes.length > 0
      ? `<div class="text-[11px] text-sky-200/90 space-y-0.5 pt-0.5 border-t border-stone-800/70">${it.affixes
          .map((af) => {
            const fam = getAffixFamilyFastV43(af.affixId);
            const pTxt = formatPayloadLinesZhV41(af.payload).join('，') || fam?.label || af.affixId;
            return `<div>· [${formatAffixTierLabelZhV43(af.tier, it.isNaturalT0 && it.naturalT0AffixId === af.affixId)}] ${escHtmlV41(pTxt)}</div>`;
          })
          .join('')}</div>`
      : '';
  return `<div class="text-[11px] text-[#b5a388]">${escHtmlV41(formatCompactItemSubtitleZhV41(it))}</div>
    <div class="text-[10px] text-amber-200/80">${escHtmlV41(formatSocketSummaryZhV41(it.sockets, it.maxSockets))} · 剩余锻造潜力 ${it.remainingFp}</div>
    ${detailAffixes}`;
}

const craftSummaryHtml = '<summary class="text-xs text-stone-400 cursor-pointer">制作潜力 / 词缀详情</summary>';
function hydrateOpenCraftDetailsInGridV43(grid: HTMLElement, v41: V41LiveSession): void {
  for (const det of grid.querySelectorAll<HTMLDetailsElement>('details[data-lazy-craft-uid]')) {
    if (!det.open || det.getAttribute('data-craft-hydrated') === '1') continue;
    const uid = det.getAttribute('data-lazy-craft-uid') || '';
    const found = findOwnedEquipmentFastV43(v41, uid);
    if (!found) continue;
    det.setAttribute('data-craft-hydrated', '1');
    renderSafeHtml(det, craftSummaryHtml + buildCraftDetailInnerHtmlV43(found.item, true));
  }
}

function findItemEverywhere(v41: V41LiveSession, uid: string) {
  return findOwnedEquipmentFastV43(v41, uid);
}

function filterContainerList(sourceList: readonly EquipmentInstanceV41[], worthCompare?: ReadonlySet<string>): EquipmentInstanceV41[] {
  const kw = uiState.searchKw.trim().toLowerCase();
  const v41 = getActiveV41LiveSession();
  const needsL1 = uiState.decisionFilter === 'wearable' || (uiState.decisionFilter === 'worth_compare' && !worthCompare);
  const l1Ctx = v41 && needsL1
    ? createInventoryL1ContextV44(v41.getSession(), v41.getCompiledLoadout(), FORMAL_CATALOG_V41)
    : null;
  const upgradeEvaluate = v41 && uiState.decisionFilter === 'upgrade'
    ? getEquipmentEvaluatorForSessionV41(v41)
    : null;
  return sourceList.filter((it) => {
    if (uiState.partFilter !== 'all' && classifyPartGroup(it.baseId) !== uiState.partFilter) return false;
    if (!matchesInventoryQuality(it, uiState.qualityFilter)) return false;
    if (!matchesV41HuntFilter(it, uiState.hunt)) return false;
    if (kw) {
      const title = formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41).toLowerCase();
      if (!title.includes(kw) && !formatCompactItemSubtitleZhV41(it).toLowerCase().includes(kw)) return false;
    }
    if (uiState.decisionFilter === 'collection' && !isEquipmentCollectibleV41(it)) return false;
    if (uiState.decisionFilter === 'wearable' && l1Ctx && !evaluateInventoryItemL1V44(it, l1Ctx).staticWearable) return false;
    if (worthCompare) return worthCompare.has(it.itemUid);
    if (uiState.decisionFilter === 'worth_compare' && l1Ctx) {
      const l1 = evaluateInventoryItemL1V44(it, l1Ctx);
      if (!evaluateInventoryItemL2V44(it, l1, l1Ctx).worthComparing) return false;
    }
    if (upgradeEvaluate && !upgradeEvaluate(it).upgrade) return false;
    return true;
  });
}

function renderLeftPaperDollAndSlots(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const plan = v41.getCompiledBuild();

  const btnHero = document.getElementById('btnInvActorHero');
  const btnMerc = document.getElementById('btnInvActorMerc');
  if (btnHero && btnMerc) {
    btnHero.className = uiState.actor === 'hero' ? 'ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target' : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
    btnMerc.className = uiState.actor === 'merc' ? 'ruin-btn-ember px-2.5 py-1 text-xs font-semibold pd-touch-target' : 'ruin-btn px-2.5 py-1 text-xs font-semibold pd-touch-target';
  }
  document.getElementById('invHeroEquipSection')?.classList.toggle('hidden', uiState.actor !== 'hero');
  document.getElementById('invHeroHeaderActions')?.classList.toggle('hidden', uiState.actor !== 'hero');
  document.getElementById('invMercEquipSection')?.classList.toggle('hidden', uiState.actor !== 'merc');

  const mercImmBanner = document.getElementById('v44InvMercImmunityBanner');
  if (mercImmBanner) {
    if (uiState.actor === 'merc' && uiState.immunityMercElement) {
      const elZh = ELEM_ZH_V44[uiState.immunityMercElement];
      const mercWeapons = [...sess.inventory, ...(sess.stash ?? [])].filter((it) => {
        const b = FORMAL_CATALOG_V41.getBaseById(it.baseId);
        return Boolean(b && b.allowedMercSlots?.includes('mercWeapon'));
      });
      mercImmBanner.classList.remove('hidden');
      renderSafeHtmlIfChanged(mercImmBanner, `
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="font-bold text-teal-200">🛡 免疫应对 · 随从破甲/异元素分担（应对 ${escHtmlV41(uiState.immunityMercTargetZh || '当前强敌')} · ${escHtmlV41(elZh)}免疫）</span>
          <button type="button" data-v44-close-merc-imm="1" class="px-2 py-0.5 ruin-btn text-[11px]">关闭提示</button>
        </div>
        <div class="text-[11px] text-[#CBE6E2]">
          建议为随从佩挂带降抗/光环或异元素伤害的武器以协助击杀免疫怪。当前背包与仓库共检出 <strong>${mercWeapons.length}</strong> 件随从可用武器。
        </div>
      `);
    } else {
      mercImmBanner.classList.add('hidden');
      mercImmBanner.replaceChildren();
    }
  }

  const swapBtn = document.getElementById('btnSwapWeaponSet');
  if (swapBtn) {
    swapBtn.textContent = '⇄ 互换左右戒';
    swapBtn.title = '一键交换左戒与右戒槽位';
  }

  projectV41LoadoutToHostGameV4(v41);
  if (typeof StageBridge !== 'undefined' && typeof StageBridge.renderHero8BitPaperDollCanvases === 'function') {
    const prof = StageBridge.renderHero8BitPaperDollCanvases() || StageBridge.computeHero8BitPaperDollProfile();
    const gripEl = document.getElementById('invHero8BitGripBadge');
    if (gripEl && prof) gripEl.textContent = `${prof.gripLabel || '待佩兵刃'} · ${prof.armorThemeLabel || '猎魔行装'}`;
    const chipsEl = document.getElementById('invHero8BitFxChips');
    if (chipsEl) {
      const disCnt = snap.heroWear.disabledSlots.length;
      renderSafeHtmlIfChanged(chipsEl,
        `<span id="v41ExpeditionGateBadge" class="px-1.5 py-0.5 rounded text-[10px] mono-num border ${plan.canStartExpedition ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-200' : 'bg-red-950/70 border-red-600/60 text-red-200'}">${plan.canStartExpedition ? '可以出征' : '暂时无法出征'}</span>` +
        `<span id="v41DisabledRemediationBox" class="text-[10px] ${disCnt ? 'text-red-200' : 'text-emerald-300'}">${disCnt ? `${disCnt} 件装备未生效，请补足要求或换装` : '已穿装备均可用'}</span>`);
    }
  }

  const eqGrid = document.getElementById('equippedSlotsGrid');
  if (eqGrid) {
    renderSafeHtmlIfChanged(eqGrid, HERO_EQUIP_SLOTS_V41.map((slot) => {
      const it = sess.equippedBySlot[slot];
      const diag = snap.heroWear.bySlot[slot];
      const slotZh = HERO_SLOT_LABELS_ZH_V41[slot];
      if (!it) {
        return `<div class="p-2 rounded-lg bg-[#0e0c0a] border border-[#2c241b] text-xs flex items-center justify-between gap-1">
          <span class="text-[#8e806a]">${escHtmlV41(slotZh)}</span>
          <span class="text-[11px] text-stone-600">未穿戴</span>
        </div>`;
      }
      const isDis = diag?.status === 'disabled_unmet_req';
      const selected = uiState.selectedItemUid === it.itemUid;
      const borderCls = isDis
        ? 'border-red-500/80 bg-red-950/35'
        : selected
          ? 'border-amber-400 bg-[#221b13]'
          : 'border-[#4a3c2a] bg-[#16120d] hover:border-amber-600/60';
      const disHint = isDis
        ? `<div class="text-[10px] text-red-300">${escHtmlV41(missingRequirementsZhV41(diag))}</div>`
        : '';
      const eqIcon = renderV41IconBoxHtml(getV41EquipmentIconUri(it.baseId, it.rarity), 'w-8 h-8', 'w-6 h-6', rarityBorderClassV41(it.activeRunewordId ? 'runeword' : it.rarity), isDis ? 'opacity-45 grayscale' : '');
      return `<div data-v41-select-uid="${escHtmlV41(it.itemUid)}" class="p-2 rounded-lg border transition cursor-pointer space-y-0.5 ${borderCls}">
        <div class="flex items-center justify-between gap-1">
          <span class="text-[10px] text-[#a9987e]">${escHtmlV41(slotZh)}</span>
          <button type="button" data-v41-unequip-slot="${escHtmlV41(slot)}" class="px-1.5 py-0.5 ruin-btn text-[10px]">卸下</button>
        </div>
        <div class="flex items-center gap-1.5 min-w-0">
          ${eqIcon}
          <div class="text-xs font-semibold truncate ${rarityTextClassV41(it.rarity)}">${escHtmlV41(formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41))}</div>
        </div>
        ${disHint}
      </div>`;
    }).join(''));
  }

  const mercProj = projectMercenaryStatsV41({
    mercLevel: sess.build.level,
    mercEquippedBySlot: sess.mercEquippedBySlot,
    catalog: FORMAL_CATALOG_V41,
  });
  const mercBar = document.getElementById('invMercQuickSwitchBar');
  if (mercBar) {
    renderSafeHtmlIfChanged(mercBar, `<div id="v41MercStatsSummary" class="flex flex-wrap items-center justify-between gap-2 text-xs text-teal-200">
      <span>契约随从独立四槽（主副手/头/甲）</span>
      <span>DPS ${mercProj.estimatedDps}/s (${mercProj.attackFrames}帧) · 护甲 ${mercProj.liveArmor}${mercProj.blockChance > 0 ? ` · 格挡 ${Math.round(mercProj.blockChance * 100)}%` : ''} · 生命 ${mercProj.maxLife} · 光环 ${mercProj.allyAuraCount}</span>
    </div>`);
  }
  const mercHint = document.getElementById('invMercHighlightHintBar');
  if (mercHint) {
    mercHint.textContent = '提示：随从拥有独立四维成长与四槽装备栏（支持铁狼法杖/权杖+轻盾/法球、游侠猎弓/重弩+箭袋或投枪）；点击装备即可为随从换装。';
  }
  const mercGrid = document.getElementById('equippedMercSlotsGrid');
  if (mercGrid) {
    renderSafeHtmlIfChanged(mercGrid, MERC_EQUIP_SLOTS_V41.map((ms) => {
      const it = sess.mercEquippedBySlot[ms];
      const msZh = MERC_SLOT_LABELS_ZH_V41[ms];
      if (!it) {
        return `<div class="p-2 rounded-lg bg-[#0e0c0a] border border-[#2c241b] flex items-center justify-between text-xs">
          <span class="text-[#8e806a]">${escHtmlV41(msZh)}</span><span class="text-stone-600">未穿戴</span>
        </div>`;
      }
      const mDis = mercProj.disabledSlots.includes(ms);
      const mIcon = renderV41IconBoxHtml(getV41EquipmentIconUri(it.baseId, it.rarity), 'w-8 h-8', 'w-6 h-6', rarityBorderClassV41(it.activeRunewordId ? 'runeword' : it.rarity), mDis ? 'opacity-45 grayscale' : '');
      return `<div data-v41-select-uid="${escHtmlV41(it.itemUid)}" class="p-2 rounded-lg bg-[#15120e] border ${mDis ? 'border-red-600/80' : 'border-teal-700/50'} cursor-pointer flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          ${mIcon}
          <div class="min-w-0">
            <div class="text-[10px] text-[#a9987e]">${escHtmlV41(msZh)}${mDis ? ' <span class="text-red-300 font-bold">· 未满足穿戴要求</span>' : ''}</div>
            <div class="text-xs font-semibold truncate ${rarityTextClassV41(it.rarity)}">${escHtmlV41(formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41))}</div>
          </div>
        </div>
        <button type="button" data-v41-unequip-merc="${escHtmlV41(ms)}" class="px-2 py-0.5 ruin-btn text-[10px]">卸下</button>
      </div>`;
    }).join(''));
  }

  const usedCells = sess.relicSatchel.equippedRelics.reduce((a, r) => a + r.size, 0);
  const charmSumTxt = document.getElementById('invLeftCharmSummaryText');
  if (charmSumTxt) {
    const sunderTxt = snap.sunderElements.length > 0 ? `破免已激活(${snap.sunderElements.length}系)` : '未佩挂破免契石';
    charmSumTxt.textContent = `🧿 3×3 圣物匣 ${usedCells}/${sess.relicSatchel.unlockedCapacity} 格 · ${sunderTxt}`;
  }
}

function renderUnifiedInspector(v41: V41LiveSession): void {
  const box = document.getElementById('itemInspectorBox');
  if (!box) return;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  let found = uiState.selectedItemUid ? findItemEverywhere(v41, uiState.selectedItemUid) : null;
  if (!found && !uiState.staleMissingItemNoticeZhV47) {
    const fallback =
      sess.equippedBySlot.mainHand ??
      sess.inventory[0] ??
      (sess.stash ?? [])[0] ??
      Object.values(sess.equippedBySlot)[0];
    if (fallback) {
      uiState.selectedItemUid = fallback.itemUid;
      found = findItemEverywhere(v41, fallback.itemUid);
    }
  }
  const backdrop = document.getElementById('mobInvSheetBackdrop');
  if (!found) {
    uiState.mobileInspectorOpen = false;
    box.removeAttribute('data-mob-sheet-open');
    backdrop?.classList.add('hidden');
    const staleHtml = uiState.staleMissingItemNoticeZhV47
      ? `<div data-v47-stale-item-fallback="1" class="p-2.5 rounded bg-[#1b140e] border border-amber-500/75 text-amber-200 font-semibold">${escHtmlV41(uiState.staleMissingItemNoticeZhV47)}</div>`
      : `<div>当前尚未选中任何装备。</div>`;
    renderSafeHtml(box, `<div class="my-auto py-6 text-xs text-[#9c8d78] space-y-2">
      ${staleHtml}
      <div>可在右侧列表重新点击任意目标装备查看详情与三类净变化对比。</div>
    </div>`);
    return;
  }

  const { item, location, heroSlot, mercSlot } = found;
  const base = FORMAL_CATALOG_V41.getBaseById(item.baseId);
  const actions: string[] = [];

  if (location === 'bag' || location === 'stash') {
    for (const hs of (base?.allowedHeroSlots ?? []).filter((s) => base ? canClassEquipBaseInHeroSlotV43(base, s, sess.build) : true)) {
      const slotLabelZh = hs === 'offHand' && base?.actionBaseKind === 'W' ? '副手兵刃' : HERO_SLOT_LABELS_ZH_V41[hs];
      actions.push(
        `<button type="button" data-v41-equip-hero="${escHtmlV41(item.itemUid)}" data-v41-slot="${escHtmlV41(hs)}" class="px-2.5 py-1 ruin-btn-ember text-xs font-semibold">穿戴(${escHtmlV41(slotLabelZh)})</button>`,
      );
    }
    for (const ms of base?.allowedMercSlots ?? []) {
      const diff = compareMercSlotCandidateV41({
        mercLevel: sess.build.level,
        mercEquippedBySlot: sess.mercEquippedBySlot,
        targetSlot: ms,
        candidate: item,
      });
      const dTag = diff.deltaDps >= 0 ? `+${diff.deltaDps}` : `${diff.deltaDps}`;
      actions.push(
        `<button type="button" data-v41-equip-merc="${escHtmlV41(item.itemUid)}" data-v41-mslot="${escHtmlV41(ms)}" class="px-2.5 py-1 ruin-btn text-xs text-teal-200">随从(${escHtmlV41(MERC_SLOT_LABELS_ZH_V41[ms])} DPS ${dTag})</button>`,
      );
    }
    if (location === 'bag') {
      actions.push(
        `<button type="button" data-v41-deposit-one="${escHtmlV41(item.itemUid)}" class="px-2.5 py-1 ruin-btn text-xs">存入仓库</button>`,
      );
    } else {
      actions.push(
        `<button type="button" data-v41-withdraw-one="${escHtmlV41(item.itemUid)}" class="px-2.5 py-1 ruin-btn text-xs">取回背包</button>`,
      );
    }
  } else if (location === 'hero' && heroSlot) {
    actions.push(
      `<button type="button" data-v41-unequip-slot="${escHtmlV41(heroSlot)}" class="px-2.5 py-1 ruin-btn text-xs">卸回背包</button>`,
    );
  } else if (location === 'merc' && mercSlot) {
    actions.push(
      `<button type="button" data-v41-unequip-merc="${escHtmlV41(mercSlot)}" class="px-2.5 py-1 ruin-btn text-xs">自随从卸下</button>`,
    );
  }

  actions.push(
    `<button type="button" data-v41-toggle-lock="${escHtmlV41(item.itemUid)}" class="px-2 py-1 ruin-btn text-xs">${item.locked ? '🔓 解锁' : '🔒 锁定'}</button>`,
  );
  actions.push(
    `<button type="button" data-v41-focus-ws="${escHtmlV41(item.itemUid)}" class="px-2.5 py-1 ruin-btn text-xs text-sky-200">⚒ 送往祭坛锻造</button>`,
  );
  if (!item.corrupted && ['magic', 'rare', 'crafted', 'monster_infrequent'].includes(item.rarity) && item.affixes.length < 4) {
    actions.push(
      `<button type="button" data-v47-focus-ws-w11="${escHtmlV41(item.itemUid)}" class="px-2.5 py-1 ruin-btn text-xs text-emerald-200 font-semibold">🔮 直铸词缀</button>`,
    );
  }
  const codexKw = item.catalogRefId
    ? formatEquipmentDisplayNameV41(item, FORMAL_CATALOG_V41)
    : (base?.label ?? formatEquipmentDisplayNameV41(item, FORMAL_CATALOG_V41));
  actions.push(
    `<button type="button" data-v44-open-codex-term="${escHtmlV41(codexKw)}" data-v44-codex-origin="行囊装备检视" class="px-2.5 py-1 ruin-btn text-xs text-amber-200">📖 查阅圣典词条</button>`,
  );
  if (location === 'bag' || location === 'stash') {
    const y = computeSalvageYieldV41(item);
    actions.push(
      `<button type="button" data-v41-salvage-one="${escHtmlV41(item.itemUid)}" ${item.locked ? 'disabled title="已锁定保护，请先解锁"' : ''} class="px-2.5 py-1 ruin-btn text-xs text-rose-200 disabled:opacity-35">♻ 分解 (+${y.goldReturned}G/${y.dustReturned}尘)</button>`,
    );
  }

  const compareHtml = renderEquippedComparisonHtmlV41({
    v41,
    item,
    location,
    actor: uiState.actor,
    compact: false,
  });

  if (uiState.mobileInspectorOpen) {
    box.setAttribute('data-mob-sheet-open', '1');
    backdrop?.classList.remove('hidden');
  } else {
    box.removeAttribute('data-mob-sheet-open');
    backdrop?.classList.add('hidden');
  }
  const mobHeader = `<div class="lg:hidden flex items-center justify-between gap-2 pb-2 mb-2 border-b border-stone-800">
    <span class="text-xs font-bold text-amber-200">装备详情与三类对比</span>
    <button type="button" data-v44-close-mob-inspector="1" class="px-2.5 py-1 ruin-btn text-xs text-amber-100">✕ 收起详情</button>
  </div>`;
  const styledActions = actions.map((a) => a.replace('class="', 'class="insp-act-btn '));
  const actor = location === 'merc' ? 'merc' : location === 'hero' ? 'hero' : uiState.actor;
  replaceHtmlPreservingDetails(box, `${mobHeader}<div class="pd-insp-scroll-body text-left">${renderFullItemTooltipHtmlV41(item, snap.activeSetCounts, getItemWearDiagnosticV41(v41, item, actor), actor)}${compareHtml}</div>
    <div class="pd-insp-sticky-actions pt-2.5 mt-2.5 border-t border-stone-800 flex flex-wrap items-center justify-center gap-1.5">${styledActions.join('')}</div>`);
}

function renderCardHeroEquipButtonsHtmlV44(
  itemUid: string,
  legalSlots: readonly HeroEquipSlotV41[],
  preferredSlot: HeroEquipSlotV41,
  hasHeroSlots: boolean,
  isStash: boolean,
): string {
  const uid = escHtmlV41(itemUid);
  const canDualHands = legalSlots.includes('mainHand') && legalSlots.includes('offHand');
  if (canDualHands) {
    const mhEmber = preferredSlot === 'mainHand' ? 'ruin-btn-ember font-semibold' : 'ruin-btn';
    const ohEmber = preferredSlot === 'offHand' ? 'ruin-btn-ember font-semibold' : 'ruin-btn';
    const mhText = isStash ? '装主手' : '穿戴(主手)';
    const ohText = isStash ? '装副手' : '穿戴(副手)';
    return `<button type="button" data-v41-equip-hero="${uid}" data-v41-slot="mainHand" class="px-2 py-0.5 ${mhEmber} text-[11px]">${mhText}</button>
      <button type="button" data-v41-equip-hero="${uid}" data-v41-slot="offHand" class="px-2 py-0.5 ${ohEmber} text-[11px]">${ohText}</button>`;
  }
  const canDualRings = legalSlots.includes('ringLeft') && legalSlots.includes('ringRight');
  if (canDualRings) {
    const rlEmber = !isStash && preferredSlot === 'ringLeft' ? 'ruin-btn-ember font-semibold' : 'ruin-btn';
    const rrEmber = preferredSlot === 'ringRight' ? 'ruin-btn-ember font-semibold' : 'ruin-btn';
    const rlText = isStash ? '装左戒' : '穿戴(左戒)';
    const rrText = isStash ? '装右戒' : '穿戴(右戒)';
    return `<button type="button" data-v41-equip-hero="${uid}" data-v41-slot="ringLeft" class="px-2 py-0.5 ${rlEmber} text-[11px]">${rlText}</button>
      <button type="button" data-v41-equip-hero="${uid}" data-v41-slot="ringRight" class="px-2 py-0.5 ${rrEmber} text-[11px]">${rrText}</button>`;
  }
  if (isStash) {
    return hasHeroSlots
      ? `<button type="button" data-v41-equip-hero="${uid}" data-v41-slot="${escHtmlV41(preferredSlot)}" class="px-2 py-0.5 ruin-btn text-[11px]">穿戴</button>`
      : '';
  }
  return `<button type="button" data-v41-equip-hero="${uid}" data-v41-slot="${escHtmlV41(preferredSlot)}" class="px-2 py-0.5 ruin-btn-ember text-[11px]">穿戴(${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[preferredSlot])})</button>`;
}

function inventoryCardClass(uid: string): string {
  const colors = uiState.multiSelectedUids.has(uid)
    ? 'border-amber-300 bg-amber-950/30'
    : uiState.selectedItemUid === uid
      ? 'border-amber-400 bg-[#221a12]'
      : 'border-[#3a3024] bg-[#15110d] hover:border-amber-600/60';
  return `pd-inv-item-card p-2.5 rounded-lg border transition cursor-pointer space-y-1 ${colors}`;
}

const renderedGridKeys = new WeakMap<HTMLElement, string>();

function renderBagOrStashGrid(v41: V41LiveSession, changedBox?: HTMLInputElement, passive = false): void {
  const sess = v41.getSession();
  const isStash = uiState.rightPane === 'stash';
  const sourceList = isStash ? (sess.stash ?? []) : sess.inventory;
  const grid = document.getElementById('inventoryItemsGrid');
  // Wallet-only settlements advance the revision without changing cards. Compare actual loot, including same-UID edits.
  const gridKey = changedBox || uiState.defeatPrepElement ? '' : JSON.stringify([
    uiState.rightPane, v41.getCompilationKeyV43?.() ?? sess.rev, sess.grail.discoveredCatalogIds,
    sess.heroMeta.starterProvisionClaimed, sourceList,
  ]);
  if (passive && gridKey && grid?.firstElementChild && renderedGridKeys.get(grid) === gridKey) return;

  document.querySelectorAll<HTMLElement>('[data-inv-filter]').forEach((btn) => {
    const on = (btn.getAttribute('data-inv-filter') || 'all') === uiState.partFilter;
    btn.className = `inv-flt-btn ${on ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} px-2 py-1 pd-touch-target`;
  });

  const clearBtn = document.getElementById('btnClearInvSearch');
  if (clearBtn) clearBtn.classList.toggle('hidden', uiState.searchKw.trim().length === 0);

  const defeatPrepBanner = document.getElementById('v44InvDefeatPrepBanner');
  if (uiState.defeatPrepElement && defeatPrepBanner) {
    const prepEl = uiState.defeatPrepElement;
    const plan = evaluateDefeatResistanceCandidatesV44({
      session: sess,
      beforeSnap: v41.getCompiledLoadout(),
      element: prepEl,
      catalog: FORMAL_CATALOG_V41,
    });
    const elZh = ELEM_ZH_V44[prepEl];
    const st = plan.status;
    const resGoalId = `resist_prep:${prepEl}`;
    const goalPinned = isGoalPinnedV44(resGoalId);
    const scopeBtns: readonly [typeof uiState.defeatPrepScope, string][] = [
      ['all', `可提升${elZh}抗 ${plan.candidates.length}`],
      ['wearable', `可直接穿戴 ${plan.wearableCount}`],
      ['bag', `随身背包 ${plan.bagCount}`],
      ['stash', `共享仓库 ${plan.stashCount}`],
    ];
    defeatPrepBanner.classList.remove('hidden');
    renderSafeHtmlIfChanged(defeatPrepBanner, `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="space-y-0.5">
          <div class="font-bold text-amber-200">⚡ 战败整备 · ${escHtmlV41(elZh)}${prepEl === 'phys' ? '减伤' : '抗性'}补强（已计入难度抗性惩罚，跨背包与共享仓库按实换净收益排序）</div>
          <div class="text-[11px] mono-num text-[#E4D1B1]">
            当前有效：<strong>${st.effectivePct}% / ${st.capPct}%</strong>${st.deficitPct > 0 ? ` · <span class="text-rose-300 font-semibold">缺口 ${st.deficitPct}%</span>` : ' · <span class="text-emerald-300 font-semibold">已满上限</span>'}${st.difficultyPenaltyPct > 0 ? `（含难度惩罚 -${st.difficultyPenaltyPct}%）` : ''}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-v44-pin-resist-goal="${escHtmlV41(prepEl)}" class="px-2.5 py-1 ruin-btn text-[11px] text-amber-200 pd-touch-chip">${goalPinned ? '📌 已追踪' : '📌 追踪达标'}</button>
          <button type="button" data-v44-exit-defeat-prep="1" class="px-2.5 py-1 ruin-btn text-[11px] pd-touch-chip">退出整备模式</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        ${scopeBtns.map(([k, lbl]) => `<button type="button" data-v44-defeat-scope="${k}" class="px-2.5 py-1 rounded text-[11px] font-semibold pd-touch-chip ${uiState.defeatPrepScope === k ? 'ruin-btn-ember' : 'ruin-btn'}">${escHtmlV41(lbl)}</button>`).join('')}
      </div>
    `);

    const scopedCands: readonly DefeatResistCandidateV44[] =
      uiState.defeatPrepScope === 'wearable'
        ? plan.candidates.filter((c) => c.wearable)
        : uiState.defeatPrepScope === 'bag'
          ? plan.candidates.filter((c) => c.container === 'bag')
          : uiState.defeatPrepScope === 'stash'
            ? plan.candidates.filter((c) => c.container === 'stash')
            : plan.candidates;

    if (grid) {
      renderedGridKeys.delete(grid);
      grid.className = 'pd-inv-scroll-list grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1';
      if (scopedCands.length === 0) {
        replaceHtmlPreservingDetails(
          grid,
          `<div class="col-span-full p-5 text-center text-xs text-[#cbb894] space-y-2">
            <div>背包与共享仓库中暂无可直接提升${escHtmlV41(elZh)}${prepEl === 'phys' ? '减伤' : '抗性'}的装备。</div>
            <button type="button" data-v44-defeat-act="goto_altar_gem" data-v44-res-el="${escHtmlV41(prepEl)}" class="px-3 py-1.5 ruin-btn-ember text-xs font-bold pd-touch-target">💎 去祭坛镶嵌抗性宝石 →</button>
          </div>`,
        );
      } else {
        const candHtml = scopedCands.map((c) => {
          const it = c.item;
          const selected = uiState.selectedItemUid === it.itemUid;
          const dmgSign = c.damageGainPct >= 0 ? '+' : '';
          const survSign = c.survivalGainPct >= 0 ? '+' : '';
          const cardIcon = renderV41IconBoxHtml(getCachedEquipIconUriV43(it.baseId, it.rarity), 'w-8 h-8', 'w-6 h-6', rarityBorderClassV41(it.activeRunewordId ? 'runeword' : it.rarity));
          return `<div data-v41-select-uid="${escHtmlV41(it.itemUid)}" data-v44-defeat-cand="${escHtmlV41(it.itemUid)}" class="pd-inv-item-card p-2.5 rounded-lg border transition cursor-pointer space-y-1.5 ${selected ? 'border-amber-400 bg-[#221a12]' : 'border-emerald-700/60 bg-[#15120e] hover:border-amber-500/70'}">
            <div class="flex items-center justify-between gap-1.5">
              <span class="text-xs font-bold truncate flex items-center gap-1.5 min-w-0 ${rarityTextClassV41(it.rarity)}">${cardIcon}<span class="truncate">${it.locked ? '🔒 ' : ''}${escHtmlV41(formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41))}</span></span>
              <span class="px-1.5 py-0.5 rounded bg-stone-900 border border-[#4A3B28] text-[10px] text-[#D6AC61] shrink-0">${escHtmlV41(c.containerLabelZh)} · ${escHtmlV41(c.targetSlotLabelZh)}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-[11px] mono-num">
              <span class="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/70 text-emerald-200 font-bold">实换${escHtmlV41(elZh)}抗 +${c.effectiveResistGainPct}% (${c.beforeEffectiveResPct}%→${c.afterEffectiveResPct}%)</span>
              <span class="text-[#cbb894]">词缀 +${c.rawAffixResistPct}%</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-[11px] mono-num">
              <span class="${c.damageGainPct >= 0 ? 'text-emerald-300' : 'text-rose-300'}">伤害 ${dmgSign}${c.damageGainPct.toFixed(1)}%</span>
              <span class="${c.survivalGainPct >= 0 ? 'text-emerald-300' : 'text-rose-300'}">有效生命 ${survSign}${c.survivalGainPct.toFixed(1)}%</span>
              <span class="${c.wearable ? 'text-emerald-300' : 'text-amber-300'}">${c.wearable ? '✓ 可直接穿戴' : '⚠ 属性/等级未达标'}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button type="button" data-v41-select-uid="${escHtmlV41(it.itemUid)}" class="px-2.5 py-1 ruin-btn text-[11px] pd-touch-chip">比较详情</button>
              ${c.wearable && c.targetSlot ? `<button type="button" data-v41-equip-hero="${escHtmlV41(it.itemUid)}" data-v41-slot="${escHtmlV41(c.targetSlot)}" class="px-2.5 py-1 ruin-btn-ember text-[11px] font-bold pd-touch-chip">穿戴至${escHtmlV41(c.targetSlotLabelZh)}</button>` : ''}
            </div>
          </div>`;
        }).join('');
        replaceHtmlPreservingDetails(grid, candHtml);
      }
    }
    const pager = document.getElementById('invEquipmentPager');
    if (pager) pager.replaceChildren();
    document.getElementById('invPostRunTriageBar')?.classList.add('hidden');
    document.getElementById('invActiveConditionsBar')?.classList.add('hidden');
    return;
  }
  if (defeatPrepBanner) {
    defeatPrepBanner.classList.add('hidden');
    defeatPrepBanner.replaceChildren();
  }

  // Reuse this render's triage; a checkbox-only refresh can still skip triage entirely.
  const comparing = uiState.decisionFilter === 'worth_compare' && !changedBox;
  const context = comparing ? createInventoryL1ContextV44(sess, v41.getCompiledLoadout(), FORMAL_CATALOG_V41) : null;
  const ranked = context && evaluatePostRunLootTriageV44(sourceList, context);
  const baseFiltered = filterContainerList(sourceList, ranked ? new Set(ranked.worthCompareUids) : undefined);
  const list = projectInventoryList(sourceList, baseFiltered, uiState);
  uiState.multiSelectedUids = list.selected;
  uiState.onlySelectedFilter = list.onlySelectedFilter;
  uiState.pageKey = list.pageKey;
  uiState.page = list.page;
  const { filtered, pageCount, pageItems, lockedSelectedCount, unlockedSelectedCount, hiddenSelectedCount } = list;
  renderV41ActiveConditionsBar({
    hunt: uiState.hunt,
    qualityFilter: uiState.qualityFilter,
    partFilter: uiState.partFilter,
    searchKw: uiState.searchKw,
    matchedCount: filtered.length,
    totalCount: sourceList.length,
  });
  renderV41MultiSelectBar({
    isStash,
    active: uiState.multiSelectActive,
    selectedUids: uiState.multiSelectedUids,
    visibleCount: filtered.length,
    pageCount: pageItems.length,
    lockedSelectedCount,
    unlockedSelectedCount,
    hiddenSelectedCount,
    onlySelectedFilter: uiState.onlySelectedFilter,
  });

  // Toggling one item doesn't change its evaluation. Keep the grid, scroll position and keyboard focus.
  if (changedBox) {
    const uid = changedBox.getAttribute('data-v41-multi-uid') || '';
    const card = changedBox.closest('.pd-inv-item-card');
    if (card && pageItems.some(it => it.itemUid === uid)) {
      changedBox.checked = uiState.multiSelectedUids.has(uid);
      card.className = inventoryCardClass(uid);
      return;
    }
  }
  const l1Ctx = context ?? createInventoryL1ContextV44(sess, v41.getCompiledLoadout(), FORMAL_CATALOG_V41);
  const upgradeEvaluate = uiState.decisionFilter === 'upgrade' ? getEquipmentEvaluatorForSessionV41(v41) : null;
  const triage = ranked ?? evaluatePostRunLootTriageV44(sourceList, l1Ctx);
  const triageBar = document.getElementById('invPostRunTriageBar');
  if (triageBar) {
    if (sourceList.length === 0) {
      triageBar.classList.add('hidden');
      triageBar.replaceChildren();
    } else {
      triageBar.classList.remove('hidden');
      renderSafeHtmlIfChanged(triageBar, renderPostRunLootTriageBarHtmlV44(triage, uiState.decisionFilter, isStash, sourceList));
    }
  }
  const decisionBar = document.getElementById('invDecisionFilters');
  if (decisionBar) {
    decisionBar.replaceChildren(...[
      ['all', '全部'], ['worth_compare', '✦ 值得比较'], ['upgrade', '↑ 可提升'], ['wearable', '✓ 可穿戴'], ['collection', '★ 收藏'],
    ].map(([key, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-v41-decision', key);
      button.setAttribute('aria-pressed', String(uiState.decisionFilter === key));
      button.className = `${uiState.decisionFilter === key ? 'ruin-btn-ember' : 'ruin-btn'} px-2 py-1 pd-touch-target`;
      button.textContent = label;
      return button;
    }));
  }
  const pager = document.getElementById('invEquipmentPager');
  if (pager) {
    const previous = document.createElement('button');
    previous.type = 'button';
    previous.setAttribute('data-v41-page', '-1');
    previous.disabled = uiState.page === 0;
    previous.className = 'ruin-btn px-2 py-1';
    previous.textContent = '上一页';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.textContent = `第 ${uiState.page + 1}/${pageCount} 页 · ${filtered.length} 件匹配 · 每页最多${INVENTORY_PAGE_SIZE}件`;
    const next = document.createElement('button');
    next.type = 'button';
    next.setAttribute('data-v41-page', '1');
    next.disabled = uiState.page + 1 >= pageCount;
    next.className = 'ruin-btn px-2 py-1';
    next.textContent = '下一页';
    pager.replaceChildren(previous, status, next);
  }

  if (grid) {
    grid.className =
      uiState.viewMode === 'detail'
        ? 'pd-inv-scroll-list grid grid-cols-1 gap-2 pr-1'
        : 'pd-inv-scroll-list grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1';

    const starterBar =
      !isStash && !sess.heroMeta.starterProvisionClaimed
        ? `<div class="col-span-full p-2.5 rounded-lg bg-amber-950/35 border border-amber-600/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-amber-100">新先驱尚未领取营地起始兵刃、胸甲与战靴补给：</span>
            <button id="btnV41InvClaimStarter" type="button" class="px-3 py-1 ruin-btn-ember font-bold">领取开荒起始配给</button>
          </div>`
        : '';

    const cards =
      filtered.length === 0
        ? `<div class="col-span-full p-6 text-center text-xs text-[#9c8d78]">
            ${isStash ? '共享仓库暂无匹配装备（可将背包内战利品存入仓库，同域多角色共享保管）。' : '随身背包暂无匹配装备（可前往征战舞台刷怪掉宝，或切至「材料」页铁匠铺购入空白底材）。'}
          </div>`
        : pageItems
            .map((it) => {
              const l1 = evaluateInventoryItemL1V44(it, l1Ctx);
              const l2 = evaluateInventoryItemL2V44(it, l1, l1Ctx);
              const upgRes = upgradeEvaluate ? upgradeEvaluate(it) : null;
              const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
              const hSlot =
                l1.primaryHeroSlot === 'offHand' || l1.primaryHeroSlot === 'ringRight'
                  ? l1.primaryHeroSlot
                  : (upgRes?.bestSlot ?? l1.primaryHeroSlot ?? base?.allowedHeroSlots[0] ?? 'mainHand');
              const mSlot = base?.allowedMercSlots?.[0] ?? '';
              const heroEquipBtnsHtml = renderCardHeroEquipButtonsHtmlV44(
                it.itemUid,
                l1.legalHeroSlots,
                hSlot,
                Boolean(base && base.allowedHeroSlots.length > 0),
                isStash,
              );
              const multiChecked = uiState.multiSelectedUids.has(it.itemUid);
              const eagerDetail = uiState.viewMode === 'detail';
              const craftDetailsHtml = eagerDetail
                ? `<details data-detail-key="craft:${escHtmlV41(it.itemUid)}" data-craft-hydrated="1">${craftSummaryHtml}${buildCraftDetailInnerHtmlV43(it, true)}</details>`
                : `<details data-detail-key="craft:${escHtmlV41(it.itemUid)}" data-lazy-craft-uid="${escHtmlV41(it.itemUid)}">${craftSummaryHtml}</details>`;
              const chkHtml = uiState.multiSelectActive
                ? `<input type="checkbox" aria-label="选择${escHtmlV41(formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41))}" data-v41-multi-uid="${escHtmlV41(it.itemUid)}" ${multiChecked ? 'checked' : ''} class="mr-1.5 rounded bg-stone-900 border-amber-500" />`
                : '';

              const effReqLv = l1.effectiveReqLevel;
              const reqUnmet = sess.build.level < effReqLv;
              const tierPill = l1.highestTierBadgeZh
                ? `<span class="px-1 py-0.2 rounded border text-[11px] mono-num ${it.isNaturalT0 ? 'border-amber-400 bg-amber-950/80 text-amber-200 font-bold' : 'border-stone-700 bg-stone-900 text-[#d8c7a8]'}">${escHtmlV41(l1.highestTierBadgeZh)}</span>`
                : '';
              const socPill = it.sockets.length > 0
                ? `<span class="px-1 py-0.2 rounded bg-stone-900 border border-stone-700 text-[11px] mono-num text-sky-200">${it.sockets.length}孔</span>`
                : '';
              const corPill = it.corrupted
                ? `<span class="px-1 py-0.2 rounded bg-rose-950/80 border border-rose-600/70 text-[11px] text-rose-200">已腐化</span>`
                : '';
              const rolePills = renderRoleTagBadgesHtmlV44(l1, l2);
              const collectible = isEquipmentCollectibleV41(it);
              const cardIcon = renderV41IconBoxHtml(getCachedEquipIconUriV43(it.baseId, it.rarity), 'w-8 h-8', 'w-6 h-6', rarityBorderClassV41(it.activeRunewordId ? 'runeword' : it.rarity));
              return `<div data-v41-select-uid="${escHtmlV41(it.itemUid)}" class="${inventoryCardClass(it.itemUid)}">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="text-xs font-bold truncate flex items-center gap-1.5 min-w-0 ${rarityTextClassV41(it.rarity)}">${chkHtml}${cardIcon}<span class="truncate">${it.locked ? '🔒 ' : ''}${escHtmlV41(formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41))}</span></span>
                  <span class="text-[11px] mono-num ${reqUnmet ? 'text-rose-300 font-semibold' : 'text-[#a9987e]'} shrink-0">需Lv.${effReqLv}</span>
                </div>
                <div class="text-[11px] flex flex-wrap items-center gap-1.5">${tierPill}${socPill}${corPill}${rolePills}${upgRes?.upgrade ? '<span class="text-emerald-300 font-semibold">↑ 可提升</span>' : ''}<span class="${l1.staticWearable ? 'text-stone-300' : 'text-red-300'}">${l1.staticWearable ? '✓ 可穿戴' : `✕ ${escHtmlV41(l1.staticBlockBadgeZh)}`}</span>${collectible ? '<span class="text-amber-200">★ 收藏</span>' : ''}</div>
                ${craftDetailsHtml}
                <div class="flex flex-wrap items-center gap-1 pt-1">
                  ${
                    isStash
                      ? `<button type="button" data-v41-withdraw-one="${escHtmlV41(it.itemUid)}" class="px-2 py-0.5 ruin-btn-ember text-[11px]">取回背包</button>
                         ${heroEquipBtnsHtml}
                         ${mSlot ? `<button type="button" data-v41-equip-merc="${escHtmlV41(it.itemUid)}" data-v41-mslot="${escHtmlV41(mSlot)}" class="px-2 py-0.5 ruin-btn text-[11px] text-teal-200">随从</button>` : ''}
                         <button type="button" data-v41-focus-ws="${escHtmlV41(it.itemUid)}" class="px-2 py-0.5 ruin-btn text-[11px] text-sky-200">祭坛</button>`
                      : `${heroEquipBtnsHtml}
                         ${mSlot ? `<button type="button" data-v41-equip-merc="${escHtmlV41(it.itemUid)}" data-v41-mslot="${escHtmlV41(mSlot)}" class="px-2 py-0.5 ruin-btn text-[11px] text-teal-200">随从</button>` : ''}
                         <button type="button" data-v41-deposit-one="${escHtmlV41(it.itemUid)}" class="px-2 py-0.5 ruin-btn text-[11px]">入库</button>
                         <button type="button" data-v41-focus-ws="${escHtmlV41(it.itemUid)}" class="px-2 py-0.5 ruin-btn text-[11px] text-sky-200">祭坛</button>`
                  }
                </div>
              </div>`;
            })
            .join('');
    const focusedUid = grid.contains(document.activeElement) && document.activeElement?.getAttribute('data-v41-multi-uid');
    replaceHtmlPreservingDetails(grid, starterBar + cards);
    hydrateOpenCraftDetailsInGridV43(grid, v41);
    if (focusedUid) {
      for (const box of grid.querySelectorAll<HTMLInputElement>('input[data-v41-multi-uid]')) {
        if (box.getAttribute('data-v41-multi-uid') === focusedUid) box.focus({ preventScroll: true });
      }
    }
    renderedGridKeys.set(grid, gridKey);
  }

  const sumStrip = document.getElementById('vaultTrophySummaryStrip');
  if (sumStrip) {
    sumStrip.textContent = isStash
      ? `共享仓库 ${(sess.stash ?? []).length} / ${STASH_CAPACITY_V41} 件（同域共享 · 满仓安全返营，清理后手动继续）`
      : `随身背包 ${sess.inventory.length}/${BAG_CAPACITY_V41} 件 · 锁定保护 ${sess.inventory.filter((x) => x.locked).length} 件`;
  }
}

function renderRelicSatchel3x3Pane(v41: V41LiveSession): void {
  const card = document.getElementById('charmMatrixCard');
  if (!card) return;
  const sess = v41.getSession();
  const sat = sess.relicSatchel;
  const used = sat.equippedRelics.reduce((a, r) => a + r.size, 0);

  const cells: string[] = [];
  let cursor = 0;
  for (const r of sat.equippedRelics) {
    const rUri = getV41RelicIconUri(r.relicDefId, Boolean(r.isSunderRelic), r.size);
    for (let k = 0; k < r.size; k++) {
      cells.push(
        `<div class="p-2 rounded-lg border ${r.isSunderRelic ? 'border-rose-500/80 bg-rose-950/35 text-rose-200' : 'border-amber-500/70 bg-amber-950/30 text-amber-100'} text-xs flex items-center gap-2">
          ${renderV41IconBoxHtml(rUri, 'w-8 h-8', 'w-6 h-6', r.isSunderRelic ? 'border-rose-500/75' : 'border-amber-500/70')}
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="font-bold truncate">${escHtmlV41(r.label)} ${r.size === 2 ? `(${k + 1}/2格)` : '(1格)'}</div>
            <div class="text-[10px] opacity-85 truncate">${escHtmlV41(formatPayloadLinesZhV41(r.payload).join(' · ') || '圣物常驻增益')}</div>
          </div>
        </div>`,
      );
      cursor++;
    }
  }
  while (cursor < 9) {
    const unlocked = cursor < sat.unlockedCapacity;
    const lockReason = cursor < 6 ? '首通噩梦难度解锁 (4~6格)' : '首通地狱难度解锁 (7~9格)';
    cells.push(
      `<div class="p-2 rounded-lg border ${unlocked ? 'border-[#3d3123] bg-[#120f0c] text-[#9c8d78]' : 'border-stone-800/70 bg-black/50 text-stone-600'} text-xs flex flex-col justify-center">
        <div class="font-semibold">${unlocked ? `空置圣物格 #${cursor + 1}` : `🔒 未解锁格 #${cursor + 1}`}</div>
        <div class="text-[10px]">${unlocked ? '可佩挂圣物或破免契石' : lockReason}</div>
      </div>`,
    );
    cursor++;
  }

  const opts = renderOwnedRelicOptionsV41(v41, uiState.selectedRelicUid);

  const eqList =
    sat.equippedRelics.length === 0
      ? '<div class="text-xs text-[#8e806a]">当前圣物匣尚未佩挂任何圣物或六系破免契石。</div>'
      : sat.equippedRelics
          .map(
            (r) => `<div class="p-2 rounded bg-[#15110d] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                ${renderV41IconBoxHtml(getV41RelicIconUri(r.relicDefId, Boolean(r.isSunderRelic), r.size), 'w-9 h-9', 'w-7 h-7', r.isSunderRelic ? 'border-rose-500/75' : 'border-amber-500/70')}
                <div class="min-w-0">
                  <div class="font-bold ${r.isSunderRelic ? 'text-rose-300' : 'text-amber-200'}">${escHtmlV41(r.label)} (占 ${r.size} 格 · 需 Lv.${r.reqLevel})</div>
                  <div class="text-[11px] text-[#cbb894]">${escHtmlV41(formatPayloadLinesZhV41(r.payload).join(' · '))}</div>
                </div>
              </div>
              <button type="button" data-v41-unequip-relic="${escHtmlV41(r.relicUid)}" class="px-2.5 py-1 ruin-btn text-xs">取下圣物</button>
            </div>`,
          )
          .join('');

  const summaryText = `已占容量 ${used} / ${sat.unlockedCapacity} 格（物理上限 9 格：普通 3 → 首通噩梦 6 → 首通地狱 9）`;
  const canEquipAnyRelic = Boolean(sess.wallet.relics?.some((r) => r.reqLevel <= sess.build.level));

  let immBannerHtml = '';
  if (uiState.immunityRelicElement) {
    const immEl = uiState.immunityRelicElement;
    const elZh = ELEM_ZH_V44[immEl];
    const relicDef = ALL_6_SUNDER_RELICS_V41.find((d) => d.payload.sunderElement === immEl);
    const ownedInst = relicDef ? (sess.wallet.relics ?? []).find((r) => r.relicDefId === relicDef.relicDefId) : undefined;
    const alreadyEquipped = relicDef ? sat.equippedRelics.some((r) => r.relicDefId === relicDef.relicDefId) : false;
    const sunderEquippedCnt = sat.equippedRelics.filter((r) => r.isSunderRelic).length;
    const lvlOk = sess.build.level >= (relicDef?.reqLevel ?? 60);
    const spaceOk = used + (relicDef?.size ?? 1) <= sat.unlockedCapacity;
    const slotLimitOk = sunderEquippedCnt < 2;
    const canQuickEquip = Boolean(ownedInst && !alreadyEquipped && lvlOk && spaceOk && slotLimitOk);
    immBannerHtml = `<div id="v44RelicImmunityBanner" class="p-2.5 rounded-lg bg-[#231412] border border-amber-500/80 text-xs space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold text-amber-200">⚠ 当前遭遇：${escHtmlV41(uiState.immunityRelicTargetZh || '强敌')} · ${escHtmlV41(elZh)}免疫</span>
        <button type="button" data-v44-close-relic-imm="1" class="px-2 py-0.5 ruin-btn text-[11px]">关闭提示</button>
      </div>
      <div class="text-[#F0DFC2]">推荐破免契石：<strong>${escHtmlV41(relicDef?.label ?? '对应破免契石')}</strong></div>
      <div class="flex flex-wrap items-center gap-2 text-[11px] mono-num">
        <span class="${alreadyEquipped ? 'text-sky-300 font-bold' : ownedInst ? 'text-emerald-300 font-bold' : 'text-rose-300'}">${alreadyEquipped ? '✓ 已佩挂生效中（建议补穿透/转化）' : ownedInst ? '✓ 已拥有该破免契石' : '× 尚未拥有（地狱路点/秘境掉落）'}</span>
        <span class="${lvlOk ? 'text-emerald-300' : 'text-amber-300'}">${lvlOk ? `✓ 满足 Lv.${relicDef?.reqLevel ?? 60}` : `× 需角色 Lv.${relicDef?.reqLevel ?? 60}`}</span>
        <span class="${spaceOk && slotLimitOk ? 'text-emerald-300' : 'text-rose-300'}">${spaceOk && slotLimitOk ? `✓ 圣物匣余量充足 (${used}/${sat.unlockedCapacity}格 · 破免${sunderEquippedCnt}/2)` : !slotLimitOk ? '× 破免契石槽位已满 (2/2)，请先取下一枚' : `× 圣物匣空间不足 (${used}/${sat.unlockedCapacity}格)，请先取下其他圣物`}</span>
      </div>
      ${canQuickEquip && ownedInst ? `<div><button type="button" data-v44-quick-equip-sunder="${escHtmlV41(ownedInst.relicUid)}" class="px-3 py-1 ruin-btn-ember text-xs font-bold pd-touch-chip">立即佩挂【${escHtmlV41(relicDef?.label ?? '')}】</button></div>` : ''}
    </div>`;
  }

  if (card.getAttribute('data-v41-satchel-mounted') === '1' && card.querySelector('#selV41RelicCatalog')) {
    const immSlot = card.querySelector<HTMLElement>('[data-v44-relic-imm-slot]');
    if (immSlot) renderSafeHtmlIfChanged(immSlot, immBannerHtml);
    const sumEl = card.querySelector<HTMLElement>('#v41RelicSatchelSummary');
    if (sumEl) sumEl.textContent = summaryText;
    const gridEl = card.querySelector<HTMLElement>('[data-v41-satchel-cells]');
    if (gridEl) renderSafeHtmlIfChanged(gridEl, cells.join(''));
    const selEl = card.querySelector<HTMLSelectElement>('#selV41RelicCatalog');
    syncSelectOptionsPreservingOpenV43(selEl, opts, uiState.selectedRelicUid);
    const btnEl = card.querySelector<HTMLButtonElement>('#btnV41EquipRelic');
    if (btnEl) btnEl.disabled = !canEquipAnyRelic;
    const listEl = card.querySelector<HTMLElement>('#v41EquippedRelicsList');
    if (listEl) renderSafeHtmlIfChanged(listEl, eqList);
    return;
  }
  card.setAttribute('data-v41-satchel-mounted', '1');
  renderSafeHtml(card, `<div class="space-y-3">
    <div data-v44-relic-imm-slot="1">${immBannerHtml}</div>
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
      <div>
        <h3 class="gothic-title text-sm font-bold text-amber-200">3×3 赫拉迪姆圣物与破免契石匣</h3>
        <p id="v41RelicSatchelSummary" class="text-xs mono-num text-emerald-300">${summaryText}</p>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span class="px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-[#d5c3a3]">破免上限：最多同时佩挂 2 枚异系破免契石</span>
      </div>
    </div>
    <div data-v41-satchel-cells="1" class="grid grid-cols-1 sm:grid-cols-3 gap-2">${cells.join('')}</div>
    <div class="p-2.5 rounded-lg bg-[#14100c] border border-[#3a2f22] flex flex-wrap items-center gap-2">
      <select id="selV41RelicCatalog" aria-label="选择要佩挂的圣物或破免契石" class="flex-1 min-w-[210px] px-2.5 py-1.5 rounded bg-[#0c0a08] border border-[#4a3c2a] text-xs text-amber-100">${opts}</select>
      <button id="btnV41EquipRelic" type="button" ${canEquipAnyRelic ? '' : 'disabled'} class="px-3 py-1.5 ruin-btn-ember text-xs font-bold">佩挂至圣物匣</button>
    </div>
    <div id="v41EquippedRelicsList" class="space-y-1.5">${eqList}</div>
  </div>`);
  const mountedRelicSel = card.querySelector('#selV41RelicCatalog') as HTMLSelectElement | null;
  if (mountedRelicSel) Object.assign(mountedRelicSel, { _v43OptsHtml: opts });
}

function clearJewelSelectionAndConfirmV49(exitBatchMode = false): void {
  uiState.jewelSelectedUids = [];
  if (exitBatchMode) uiState.jewelBatchMode = false;
  closeJewelConfirmModalV49(false);
}

export function exitInventoryJewelManagementV49(): void {
  clearJewelSelectionAndConfirmV49(true);
  uiState.jewelExpandedGroups.clear();
  uiState.jewelMemberPages = {};
}

function resetInventoryJewelFiltersV49(): void {
  uiState.jewelRarityFilter = 'all';
  uiState.jewelStatFilter = 'all';
  uiState.jewelOnlyLocked = false;
  uiState.jewelSearchKw = '';
  uiState.jewelPage = 0;
  uiState.jewelPrevFilterSortKey = '';
  clearJewelSelectionAndConfirmV49(false);
  if (typeof document !== 'undefined') {
    const inp = document.getElementById('inpInvJewelSearch') as HTMLInputElement | null;
    if (inp) inp.value = '';
    const chk = document.getElementById('chkInvJewelOnlyLocked') as HTMLInputElement | null;
    if (chk) chk.checked = false;
  }
}

function computeCurrentInvJewelProjectionV49(v41: V41LiveSession) {
  const sess = v41.getSession();
  const proj = projectJewelBoxCachedV49('inv', buildV41HeroSessionKeyV49(v41), sess.wallet.jewels, {
    rarity: uiState.jewelRarityFilter,
    statTag: uiState.jewelStatFilter,
    onlyLocked: uiState.jewelOnlyLocked,
    keyword: uiState.jewelSearchKw,
    sortMode: uiState.jewelSortMode,
    page: uiState.jewelPage,
    prevFilterSortKey: uiState.jewelPrevFilterSortKey,
  });
  uiState.jewelPage = proj.page;
  uiState.jewelPrevFilterSortKey = proj.filterSortKey;
  return proj;
}

function renderMaterialsAndVendorPane(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const w = sess.wallet;

  document.querySelectorAll<HTMLElement>('[data-mat-subtab]').forEach((btn) => {
    const sub = (btn.getAttribute('data-mat-subtab') || 'runes') as MatSubtabV41;
    const active = uiState.matSubtab === sub;
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.className = `${active ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} px-2.5 py-1 text-xs pd-touch-target`;
  });
  const gemTotal = Object.values(w.gems).reduce((a, b) => a + b, 0);
  const gBadge = document.getElementById('matGemCountBadge');
  if (gBadge) gBadge.textContent = `(${gemTotal})`;
  const jBadge = document.getElementById('matJewelCountBadge');
  if (jBadge) jBadge.textContent = `(${w.jewels.length})`;

  document.getElementById('invMatRunesSection')?.classList.toggle('hidden', uiState.matSubtab !== 'runes');
  document.getElementById('invMatGemsSection')?.classList.toggle('hidden', uiState.matSubtab !== 'gems');
  document.getElementById('invMatJewelsSection')?.classList.toggle('hidden', uiState.matSubtab !== 'jewels');
  document.getElementById('invMatCurrenciesSection')?.classList.toggle('hidden', uiState.matSubtab !== 'currencies');

  if (uiState.matSubtab !== 'currencies') {
    const staleCur = document.getElementById('invCurrenciesDetailBox');
    if (staleCur?.getAttribute('data-v41-currencies-mounted') === '1') {
      staleCur.setAttribute('data-v41-currencies-mounted', '0');
      staleCur.replaceChildren();
    }
  }

  if (uiState.matSubtab === 'runes') {
    const ownedOnly = Boolean((document.getElementById('chkRunesOwnedOnly') as HTMLInputElement | null)?.checked);
    const runeBatchPreview = evaluateBatchCombineRunesV44(w, 2);
    const bulkRuneBtn = document.getElementById('btnBulkCombineRunes');
    if (bulkRuneBtn) {
      bulkRuneBtn.textContent = runeBatchPreview.totalCombines > 0
        ? `⚡ 每种保留 2 枚，其余合成 · 可合 ${runeBatchPreview.totalCombines} 步`
        : runeBatchPreview.blockedSurplusHints.length > 0
          ? '⚡ 每种保留 2 枚，其余合成 · 待补宝石/粉尘'
          : '⚡ 每种保留 2 枚，其余合成';
    }
    const ruleBanner = document.getElementById('invRuneCombineRuleBanner');
    if (ruleBanner) {
      if (runeBatchPreview.blockedSurplusHints.length > 0) {
        ruleBanner.className = 'px-2.5 py-1.5 rounded bg-amber-950/45 border border-amber-500/70 text-[11px] text-amber-200';
        ruleBanner.textContent = `⚠ 合成缺少材料：${formatRuneCombineBlockerSummaryZhV44(runeBatchPreview.blockedSurplusHints, 3)}（可切至「宝石」页合成补齐无瑕 G3 / 完美 G4）`;
      } else {
        ruleBanner.className = 'px-2.5 py-1.5 rounded bg-[#14100c] border border-stone-800 text-[11px] text-[#b5a388]';
        ruleBanner.textContent = '规则：R01→R08 仅需 3 合 1；R08→R16 每步需 1 颗无瑕宝石(G3)；R16→R24 每步需 2 合 1 + 1 颗完美宝石(G4) + 奥术粉尘。';
      }
    }
    const runeGrid = document.getElementById('currencyDrawerGrid');
    if (runeGrid) {
      const runes = ALL_24_RUNES_V41.filter((r) => !ownedOnly || (w.runes[r.runeId] ?? 0) > 0);
      renderSafeHtmlIfChanged(runeGrid,
        runes.length === 0
          ? '<div class="col-span-full p-4 text-center text-xs text-[#9c8d78]">当前尚未拾获符文（可取消勾选「仅显示已拥有符文」查看全部 R01..R24 符文图谱）。</div>'
          : runes
              .map((r) => {
                const cnt = w.runes[r.runeId] ?? 0;
                const lastGain = getLastRuneCombineGainV44(r.runeId);
                const upRec = V41_RUNE_UPGRADE_RECIPES.find((x) => x.inputRuneId === r.runeId);
                const reqGem = upRec?.requiredGemId ? getFormalGemByIdV41(upRec.requiredGemId) : undefined;
                const haveReqGem = upRec?.requiredGemId ? (w.gems[upRec.requiredGemId] ?? 0) : 0;
                const canUp =
                  upRec &&
                  cnt >= upRec.inputRuneCount &&
                  w.arcaneDust >= upRec.dustCost &&
                  (!upRec.requiredGemId || haveReqGem >= 1);
                const rBorder = r.tierBand === 'high' ? 'border-amber-500/80' : r.tierBand === 'mid' ? 'border-sky-500/70' : 'border-stone-700';
                const cardCls = lastGain > 0 ? 'bg-[#131d16] border-emerald-500/75' : 'bg-[#15110d] border-[#3a2f22]';
                const gainBadge = lastGain > 0
                  ? `<span data-v44-rune-gain="${escHtmlV41(r.runeId)}" class="px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/75 text-emerald-300 text-[10px] font-bold mono-num">▲ +${lastGain}</span>`
                  : '';
                const costTags = [
                  reqGem ? `${reqGem.label}(持${haveReqGem})` : '',
                  upRec && upRec.dustCost > 0 ? `${upRec.dustCost}尘` : '',
                ].filter(Boolean).join('+');
                const upBtnLabel = upRec
                  ? `${upRec.inputRuneCount}合1 → ${upRec.outputRuneId}${costTags ? ` (${costTags})` : ''}`
                  : '';
                return `<div data-hover-rune="${escHtmlV41(r.runeId)}" class="p-2 rounded-lg border text-xs space-y-1 ${cardCls}">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="font-bold text-amber-300 flex items-center gap-1.5 min-w-0">${renderV41IconBoxHtml(getV41RuneIconUri(r.runeId), 'w-7 h-7', 'w-5 h-5', rBorder, cnt === 0 ? 'opacity-45' : '')}<span class="truncate">${escHtmlV41(r.label)}</span></span>
                    <span class="flex items-center gap-1 shrink-0">${gainBadge}<span class="mono-num text-stone-200">×${cnt}</span></span>
                  </div>
                  <div class="text-[10px] text-[#a9987e]">需Lv.${r.reqLevel} · 兵刃:${escHtmlV41(formatPayloadLinesZhV41(r.byHost.W_weapon)[0] ?? '')}</div>
                  ${
                    upRec
                      ? `<button type="button" data-v41-up-rune="${escHtmlV41(upRec.outputRuneId)}" ${canUp ? '' : 'disabled'} class="w-full py-0.5 ruin-btn text-[10px] disabled:opacity-35">${escHtmlV41(upBtnLabel)}</button>`
                      : ''
                  }
                </div>`;
              })
              .join(''));
    }
    return;
  }

  if (uiState.matSubtab === 'gems') {
    const gemCards = ALL_24_GEMS_V41.map((g) => {
      const cnt = w.gems[g.gemId] ?? 0;
      const canComb = g.grade < 4 && cnt >= 3;
      const gBorder = g.grade === 4 ? 'border-amber-500/80' : g.grade === 3 ? 'border-sky-500/70' : 'border-stone-700';
      return `<div class="p-2 rounded bg-[#15110d] border border-[#382e22] flex items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 min-w-0">
          ${renderV41IconBoxHtml(getV41GemIconUri(g.gemId), 'w-8 h-8', 'w-6 h-6', gBorder, cnt === 0 ? 'opacity-45' : '')}
          <div class="min-w-0">
            <div class="font-semibold text-sky-200">${escHtmlV41(g.label)} <span class="mono-num text-amber-200">×${cnt}</span></div>
            <div class="text-[10px] text-[#a9987e]">兵刃:${escHtmlV41(formatPayloadLinesZhV41(g.byHost.W_weapon)[0] ?? '')} ｜ 甲饰:${escHtmlV41(formatPayloadLinesZhV41(g.byHost.A_armor_jewelry)[0] ?? '')}</div>
          </div>
        </div>
        ${g.grade < 4 ? `<button type="button" data-v41-comb-gem="${escHtmlV41(g.gemId)}" ${canComb ? '' : 'disabled'} class="px-2 py-1 ruin-btn-ember text-[10px] shrink-0 disabled:opacity-35 pd-touch-target">3合1升阶</button>` : '<span class="text-[10px] text-amber-300 shrink-0">满阶完美</span>'}
      </div>`;
    }).join('');
    const gemBarEl = document.getElementById('invGemsBatchBar');
    if (gemBarEl) renderSafeHtmlIfChanged(gemBarEl, renderGemBatchCombineToolbarHtmlV44(w, 'inv', uiState.invBatchGemColor));
    const gemGridEl = document.getElementById('invGemsGrid');
    if (gemGridEl) renderSafeHtmlIfChanged(gemGridEl, gemCards);
    return;
  }

  if (uiState.matSubtab === 'jewels') {
    const jewelStrip = document.getElementById('jewelDrawerStrip');
    if (!jewelStrip) return;
    const jewelProj = computeCurrentInvJewelProjectionV49(v41);
    const selEval = evaluateJewelSelectionStateV49(w.jewels, jewelProj, uiState.jewelSelectedUids);
    if (selEval.missingDroppedCount > 0) {
      uiState.jewelSelectedUids = [...selEval.validUids];
      closeJewelConfirmModalV49(false);
    }

    const uiSig = JSON.stringify([
      jewelProj.filterSortKey,
      jewelProj.page,
      uiState.jewelBatchMode,
      uiState.jewelSelectedUids,
      [...uiState.jewelExpandedGroups],
      uiState.jewelMemberPages,
      uiState.jewelBatchMode ? w.gold : 0,
      uiState.jewelBatchMode ? w.arcaneDust : 0,
    ]);
    if (
      jewelStrip.getAttribute('data-v49-jewels-mounted') === '1' &&
      jewelProj.cacheHit &&
      jewelStrip.getAttribute('data-v49-last-render-sig') === uiSig
    ) {
      return;
    }
    jewelStrip.setAttribute('data-v49-last-render-sig', uiSig);

    if (jewelStrip.getAttribute('data-v49-jewels-mounted') !== '1') {
      jewelStrip.setAttribute('data-v49-jewels-mounted', '1');
      const sortOptsHtml = JEWEL_SORT_OPTIONS_V49.map(
        (o) => `<option value="${o.value}">${escHtmlV41(o.labelZh)}</option>`,
      ).join('');
      renderSafeHtml(jewelStrip, `
        <div class="p-2.5 rounded-lg bg-[#130f0b] border border-[#3a2f22] space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div data-v48-jewel-summary="1" class="text-xs font-bold text-fuchsia-200"></div>
            <label class="inline-flex items-center gap-1.5 text-xs text-amber-200 cursor-pointer pd-touch-target">
              <input id="chkInvJewelOnlyLocked" type="checkbox" class="rounded bg-stone-900 border-stone-600" />
              <span>仅看已锁定</span>
            </label>
          </div>
          <div data-v48-jewel-rarity-bar="1" class="flex flex-wrap items-center gap-1"></div>
          <div class="flex flex-wrap items-center gap-1.5">
            <input id="inpInvJewelSearch" type="search" placeholder="搜索名称或属性（如：攻速 / IAS / 火抗 / 穿透 / 统御 / 兽爪）" aria-label="筛选宝珠名称或属性" class="flex-1 min-w-[168px] px-2.5 py-1 rounded bg-[#0b0907] border border-[#4a3c2a] text-xs text-amber-100 placeholder:text-[#7e6f5b] pd-touch-target" />
            <button id="btnClearInvJewelSearch" type="button" data-v49-reset-jewel-filters="inv" class="px-2.5 py-1 ruin-btn text-xs shrink-0 pd-touch-target">重置筛选</button>
          </div>
          <div data-v48-jewel-stat-bar="1" class="flex flex-wrap items-center gap-1"></div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/80">
            <span data-v49-jewel-match-readout="1" class="text-xs text-[#cbb894] mono-num"></span>
            <div class="flex flex-wrap items-center gap-1.5 ml-auto">
              <select id="selInvJewelSort" aria-label="宝珠排序方式" class="px-2 py-1 rounded bg-[#14110e] border border-[#4a3c2a] text-xs text-[#ead7b7] pd-touch-target">${sortOptsHtml}</select>
              <button id="btnToggleJewelBatchMode" type="button" data-v49-toggle-jewel-batch="1" aria-pressed="false" class="px-2.5 py-1 ruin-btn text-xs font-semibold pd-touch-target">批量管理</button>
            </div>
          </div>
        </div>
        <div data-v48-jewel-batch-bar="1"></div>
        <div data-v48-jewel-grid="1" class="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
        <div data-v49-jewel-pager-slot="1"></div>`);
    }

    const summaryEl = jewelStrip.querySelector<HTMLElement>('[data-v48-jewel-summary]');
    if (summaryEl) summaryEl.textContent = `宝珠匣 · 持有 ${jewelProj.totalJewels} 枚`;
    const onlyLockedChk = jewelStrip.querySelector<HTMLInputElement>('#chkInvJewelOnlyLocked');
    if (onlyLockedChk && onlyLockedChk.checked !== uiState.jewelOnlyLocked) onlyLockedChk.checked = uiState.jewelOnlyLocked;
    const searchInp = jewelStrip.querySelector<HTMLInputElement>('#inpInvJewelSearch');
    if (searchInp && !_invJewelImeComposingV49 && document.activeElement !== searchInp && searchInp.value !== uiState.jewelSearchKw) {
      searchInp.value = uiState.jewelSearchKw;
    }
    const sortSel = jewelStrip.querySelector<HTMLSelectElement>('#selInvJewelSort');
    if (sortSel && sortSel.value !== uiState.jewelSortMode) sortSel.value = uiState.jewelSortMode;
    const batchToggleBtn = jewelStrip.querySelector<HTMLElement>('#btnToggleJewelBatchMode');
    if (batchToggleBtn) {
      batchToggleBtn.setAttribute('aria-pressed', uiState.jewelBatchMode ? 'true' : 'false');
      batchToggleBtn.className = `px-2.5 py-1 ${uiState.jewelBatchMode ? 'ruin-btn-ember font-bold' : 'ruin-btn font-semibold'} text-xs pd-touch-target`;
      batchToggleBtn.textContent = uiState.jewelBatchMode ? '退出批量管理' : '批量管理';
      (batchToggleBtn as HTMLButtonElement).disabled = jewelProj.totalJewels === 0;
    }

    const rarityChipsHtml = ([
      ['all', `全部 ${jewelProj.totalJewels}`],
      ['unique', `独特刻面 ${jewelProj.uniqueCount}`],
      ['rare', `亮金 ${jewelProj.rareCount}`],
    ] as const).map(([k, lbl]) =>
      `<button type="button" data-v48-jewel-rarity="${k}" aria-pressed="${uiState.jewelRarityFilter === k ? 'true' : 'false'}" class="px-2.5 py-1 text-xs ${uiState.jewelRarityFilter === k ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} pd-touch-target">${escHtmlV41(lbl)}</button>`
    ).join('');
    const statChipsHtml = ([
      ['all', '全部属性'],
      ['offense', '输出'],
      ['defense', '生存'],
      ['resist', '抗性'],
      ['speed', '速度'],
      ['skill', '技能与其他'],
    ] as const).map(([k, lbl]) =>
      `<button type="button" data-v48-jewel-stat="${k}" aria-pressed="${uiState.jewelStatFilter === k ? 'true' : 'false'}" class="px-2 py-1 text-[11px] ${uiState.jewelStatFilter === k ? 'ruin-btn-ember font-semibold' : 'ruin-btn'} pd-touch-target">${escHtmlV41(lbl)}</button>`
    ).join('');

    const rarityBarEl = jewelStrip.querySelector<HTMLElement>('[data-v48-jewel-rarity-bar]');
    if (rarityBarEl) renderSafeHtmlIfChanged(rarityBarEl, rarityChipsHtml);
    const statBarEl = jewelStrip.querySelector<HTMLElement>('[data-v48-jewel-stat-bar]');
    if (statBarEl) renderSafeHtmlIfChanged(statBarEl, statChipsHtml);

    const matchReadoutEl = jewelStrip.querySelector<HTMLElement>('[data-v49-jewel-match-readout]');
    if (matchReadoutEl) {
      matchReadoutEl.textContent = jewelProj.isFiltered
        ? `匹配 ${jewelProj.matchedJewels} 枚`
        : jewelProj.pageCount > 1
          ? `第 ${jewelProj.page + 1} / ${jewelProj.pageCount} 页`
          : '';
    }

    const batchBarEl = jewelStrip.querySelector<HTMLElement>('[data-v48-jewel-batch-bar]');
    if (batchBarEl) {
      renderSafeHtmlIfChanged(
        batchBarEl,
        uiState.jewelBatchMode && jewelProj.totalJewels > 0
          ? renderJewelBatchManageBarHtmlV49({
              wallet: w,
              proj: jewelProj,
              onlyLockedFilter: uiState.jewelOnlyLocked,
              orderedSelectedUids: uiState.jewelSelectedUids,
            })
          : '',
      );
    }

    const selectedOrderMap = new Map<string, number>();
    uiState.jewelSelectedUids.forEach((uid, idx) => selectedOrderMap.set(uid, idx + 1));
    const jewelCardsHtml = renderJewelGroupCardsHtmlV49({
      proj: jewelProj,
      batchMode: uiState.jewelBatchMode,
      selectedOrderMap,
      expandedGroupKeys: uiState.jewelExpandedGroups,
      groupMemberPages: uiState.jewelMemberPages,
    });
    const jewelGridEl = jewelStrip.querySelector<HTMLElement>('[data-v48-jewel-grid]');
    if (jewelGridEl) renderSafeHtmlIfChanged(jewelGridEl, jewelCardsHtml);
    const pagerSlotEl = jewelStrip.querySelector<HTMLElement>('[data-v49-jewel-pager-slot]');
    if (pagerSlotEl) renderSafeHtmlIfChanged(pagerSlotEl, renderJewelPaginationBarHtmlV49('inv', jewelProj.page, jewelProj.pageCount));
    return;
  }

  const curBox = document.getElementById('invCurrenciesDetailBox');
  if (curBox) {
    if (uiState.matSubtab !== 'currencies' || Game.activeTab === 'workshop') {
      if (curBox.getAttribute('data-v41-currencies-mounted') === '1') {
        curBox.setAttribute('data-v41-currencies-mounted', '0');
        curBox.replaceChildren();
      }
      return;
    }
    const wsSub = document.getElementById('v41WsDynamicSubBench');
    if (wsSub && wsSub.getAttribute('data-ws-submode-mounted') === 'W10') {
      wsSub.setAttribute('data-ws-submode-mounted', '');
      wsSub.replaceChildren();
    }
    const { recommended, others } = getProgressiveVendorBasesForHeroV41(v41);
    const firstBase = recommended[0] ?? others[0];
    if (!uiState.selectedVendorSpec && firstBase) {
      uiState.selectedVendorSpec = `${firstBase.baseId}:${Math.min(2, firstBase.maxSockets)}`;
    }
    const mkVendorOpt = (b: any, prefix = '') => {
      const openSoc = Math.min(2, b.maxSockets);
      const val = `${b.baseId}:${openSoc}`;
      const handTag = formatBaseHandednessTagZhV43(b, true);
      const handPart = handTag ? `${handTag} · ` : '';
      return `<option value="${escHtmlV41(val)}">${prefix}${escHtmlV41(b.label)} (${handPart}${openSoc > 0 ? `${openSoc}孔底材` : '无孔饰品'} · 需Lv.${b.reqLevel} · ${b.vendorBuyGold}G)</option>`;
    };
    const vendorOpts =
      recommended.map((b) => mkVendorOpt(b, '★ [流派推荐] ')).join('') +
      others.map((b) => mkVendorOpt(b)).join('');

    const existingSel = curBox.querySelector('#selV41VendorBase') as HTMLSelectElement | null;
    if (curBox.getAttribute('data-v41-currencies-mounted') === '1' && existingSel) {
      const setCurVal = (k: string, val: number) => {
        const el = curBox.querySelector(`[data-v41-cur-val="${k}"]`);
        if (el) el.textContent = String(val);
      };
      setCurVal('gold', w.gold);
      setCurVal('arcaneDust', w.arcaneDust);
      setCurVal('forgeShards', w.forgeShards);
      setCurVal('worldstoneEmbers', w.worldstoneEmbers);
      setCurVal('miasmaEssence', w.miasmaEssence ?? 0);
      setCurVal('stygianSigil', w.stygianSigil ?? 0);
      syncSelectOptionsPreservingOpenV43(existingSel, vendorOpts, uiState.selectedVendorSpec);
      return;
    }

    curBox.setAttribute('data-v41-currencies-mounted', '1');
    renderSafeHtml(curBox, `
      <div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] flex items-center gap-2">${renderV41IconBoxHtml(getV41CurrencyIconUri('gold'), 'w-8 h-8', 'w-6 h-6', 'border-amber-600/70')}<div><strong>金币：</strong><span data-v41-cur-val="gold">${w.gold}</span>（底材直购、干净拆孔与工艺基础费用）</div></div>
      <div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] flex items-center gap-2">${renderV41IconBoxHtml(getV41CurrencyIconUri('arcaneDust'), 'w-8 h-8', 'w-6 h-6', 'border-sky-600/70')}<div><strong>奥术粉尘：</strong><span data-v41-cur-val="arcaneDust">${w.arcaneDust}</span>（附加/升阶词缀、重置数值、手工橙装与符文合阶）</div></div>
      <div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] flex items-center gap-2">${renderV41IconBoxHtml(getV41CurrencyIconUri('forgeShards'), 'w-8 h-8', 'w-6 h-6', 'border-stone-600/80')}<div><strong>铁匠碎块：</strong><span data-v41-cur-val="forgeShards">${w.forgeShards}</span>（词缀升阶、定向打孔与咒印直铸）</div></div>
      <div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] flex items-center gap-2">${renderV41IconBoxHtml(getV41CurrencyIconUri('worldstoneEmbers'), 'w-8 h-8', 'w-6 h-6', 'border-rose-600/75')}<div><strong>世界石余烬：</strong><span data-v41-cur-val="worldstoneEmbers">${w.worldstoneEmbers}</span>（终局瓦尔腐化洗礼）</div></div>
      <div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] flex items-center gap-2">${renderV41IconBoxHtml(getV41CurrencyIconUri('miasmaEssence'), 'w-8 h-8', 'w-6 h-6', 'border-emerald-600/75')}<div><strong>渊瘴凝粹：</strong><span data-v41-cur-val="miasmaEssence">${w.miasmaEssence ?? 0}</span>（咒印直铸·防御池，噩梦巴尔/地狱安达利尔与督瑞尔及在线高危精英产出）</div></div>
      <div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] flex items-center gap-2">${renderV41IconBoxHtml(getV41CurrencyIconUri('stygianSigil'), 'w-8 h-8', 'w-6 h-6', 'border-purple-600/75')}<div><strong>冥河咒印：</strong><span data-v41-cur-val="stygianSigil">${w.stygianSigil ?? 0}</span>（咒印直铸·专精池，地狱后三幕尾王/在线恐怖地带轮换/三魔神秘境产出）</div></div>
      <div class="col-span-full p-3 rounded-lg bg-[#17120d] border border-amber-700/50 space-y-2">
        <div class="text-xs font-bold text-amber-200">⚒ 营地铁匠铺 · 99 种三阶灰白底材直购（完美衔接 42 符语开荒与祭坛 11 项锻造工艺）</div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="selV41VendorBase" aria-label="选择铁匠铺灰白底材" class="flex-1 min-w-[220px] px-2.5 py-1.5 rounded bg-[#0b0907] border border-[#4a3c2a] text-xs text-amber-100">${vendorOpts}</select>
          <button id="btnV41BuyVendorBase" type="button" class="px-3 py-1.5 ruin-btn-ember text-xs font-bold">购买灰白底材</button>
        </div>
      </div>`);
    const mountedSel = curBox.querySelector('#selV41VendorBase') as HTMLSelectElement | null;
    if (mountedSel) {
      Object.assign(mountedSel, { _v43OptsHtml: vendorOpts });
      if (uiState.selectedVendorSpec && Array.from(mountedSel.options).some((o) => o.value === uiState.selectedVendorSpec)) {
        mountedSel.value = uiState.selectedVendorSpec;
      }
    }
  }
}

export function renderV41MainInventoryWorkspace(v41Opt?: V41LiveSession | null, passive = false): boolean {
  const v41 = v41Opt ?? getActiveV41LiveSession();
  if (!v41 || typeof document === 'undefined') return false;

  const sess = v41.getSession();
  const w = sess.wallet;

  const sec = document.getElementById('view-inventory');
  if (sec) {
    if (uiState.mobileShowEquip) sec.setAttribute('data-mob-equip-mode', '1');
    else sec.removeAttribute('data-mob-equip-mode');
  }

  const strip = document.getElementById('hudCurrencyStrip');
  if (strip) {
    patchInteractiveHtmlV43(strip,
      `<span class="px-2 py-0.5 rounded bg-[#17130e] border border-[#3c3022] text-amber-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41CurrencyIconUri('gold'))}金币 ${w.gold}</span>` +
      `<span class="px-2 py-0.5 rounded bg-[#17130e] border border-[#3c3022] text-sky-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41CurrencyIconUri('arcaneDust'))}奥术粉尘 ${w.arcaneDust}</span>` +
      `<span class="px-2 py-0.5 rounded bg-[#17130e] border border-[#3c3022] text-stone-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41CurrencyIconUri('forgeShards'))}铁匠碎块 ${w.forgeShards}</span>` +
      `<span class="px-2 py-0.5 rounded bg-[#17130e] border border-[#3c3022] text-rose-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41CurrencyIconUri('worldstoneEmbers'))}世界石余烬 ${w.worldstoneEmbers}</span>`);
  }

  const rulesBadge = document.getElementById('invRulesSummaryBadge');
  if (rulesBadge) rulesBadge.textContent = formatLootFilterSummaryText();

  const sortLbl = document.getElementById('invSortBtnLabel');
  if (sortLbl) sortLbl.textContent = '一键整理';

  const viewBtn = document.getElementById('btnOpenInvViewMenu');
  if (viewBtn) viewBtn.textContent = uiState.viewMode === 'detail' ? '视图:详单 ▾' : '视图:网格 ▾';

  refreshAutoEquipButtonsUI(v41);
  const bagCnt = document.getElementById('bagCountLabel');
  if (bagCnt) bagCnt.textContent = String(sess.inventory.length);
  const bagCap = document.getElementById('bagMaxCapLabel');
  if (bagCap) bagCap.textContent = String(BAG_CAPACITY_V41);
  const stashCnt = document.getElementById('stashCountLabel');
  if (stashCnt) stashCnt.textContent = String((sess.stash ?? []).length);

  const usedCells = sess.relicSatchel.equippedRelics.reduce((a, r) => a + r.size, 0);
  const charmTabLbl = document.getElementById('charmTabOccLabel');
  if (charmTabLbl) charmTabLbl.textContent = `${usedCells}/${sess.relicSatchel.unlockedCapacity}`;

  const realmTag = document.getElementById('stashRealmTag');
  if (realmTag) {
    realmTag.classList.toggle('hidden', uiState.rightPane !== 'stash');
    realmTag.textContent = sess.domain === 'expert' ? '[专家域同域共享仓库]' : '[普通域同域共享仓库]';
  }

  const paneBtns: readonly [string, RightPaneV41][] = [
    ['btnShowBagTab', 'bag'],
    ['btnShowStashTab', 'stash'],
    ['btnShowCharmsTab', 'charms'],
    ['btnShowMaterialsTab', 'materials'],
  ];
  for (const [bid, pid] of paneBtns) {
    const el = document.getElementById(bid);
    if (el) {
      const on = uiState.rightPane === pid;
      el.setAttribute('aria-selected', on ? 'true' : 'false');
      el.className = on
        ? 'px-2.5 py-1 rounded text-xs font-semibold bg-amber-900/60 text-amber-200 border border-amber-600/60 pd-touch-target'
        : 'px-2.5 py-1 rounded text-xs font-semibold bg-stone-900 text-stone-300 border border-stone-700 pd-touch-target';
    }
  }

  document.getElementById('invEquipmentContainerPane')?.classList.toggle('hidden', uiState.rightPane !== 'bag' && uiState.rightPane !== 'stash');
  document.getElementById('charmMatrixCard')?.classList.toggle('hidden', uiState.rightPane !== 'charms');
  document.getElementById('invMaterialsPane')?.classList.toggle('hidden', uiState.rightPane !== 'materials');
  document.getElementById('btnQuickDepositAll')?.classList.toggle('hidden', uiState.rightPane !== 'bag');

  const leftInspSig = `${sess.accountId}|${sess.domain}|${sess.slotId}|${sess.rev}|${uiState.actor}|${uiState.selectedItemUid}|${uiState.rightPane === 'charms' ? `c:${uiState.selectedRelicUid}` : 'g'}|${uiState.mobileShowEquip ? 1 : 0}|${uiState.mobileInspectorOpen ? 1 : 0}|${uiState.defeatPrepElement ?? ''}|${uiState.staleMissingItemNoticeZhV47}`;
  const paperDollMounted = Boolean(document.getElementById('invHeroPaperDollGrid')?.children.length);
  if (!paperDollMounted || leftInspSig !== _lastLeftAndInspSigV49) {
    _lastLeftAndInspSigV49 = leftInspSig;
    renderLeftPaperDollAndSlots(v41);
    renderUnifiedInspector(v41);
  }
  if (uiState.rightPane !== 'materials' || Game.activeTab === 'workshop') {
    const staleCurBox = document.getElementById('invCurrenciesDetailBox');
    if (staleCurBox?.getAttribute('data-v41-currencies-mounted') === '1') {
      staleCurBox.setAttribute('data-v41-currencies-mounted', '0');
      staleCurBox.replaceChildren();
    }
  }
  if (uiState.rightPane === 'bag' || uiState.rightPane === 'stash') renderBagOrStashGrid(v41, undefined, passive);
  else if (uiState.rightPane === 'charms') renderRelicSatchel3x3Pane(v41);
  else renderMaterialsAndVendorPane(v41);

  return true;
}

async function unequipWithWarning(v41: V41LiveSession, change: { kind: 'unequip_hero_slot'; slot: HeroEquipSlotV41 } | { kind: 'unequip_relic'; relicUid: string }) {
  if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
  const intent = { ...change, expectedRev: v41.getSession().rev };
  const disabled = v41.dryRunIntent(intent).newlyDisabledSlots ?? [];
  if (disabled.length && !window.confirm(`卸下后，${disabled.map((s) => HERO_SLOT_LABELS_ZH_V41[s]).join('、')}将失效。仍要卸下吗？`)) return;
  const res = await v41.commitIntent({ ...intent, confirmDisableRisk: disabled.length > 0 });
  if (!res.ok) showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
}

export function bindV41MainInventoryEvents(): void {
  if (typeof document === 'undefined') return;
  const sec = document.getElementById('view-inventory');
  if (!sec || (sec as any)._v41MainInvBound) return;
  (sec as any)._v41MainInvBound = true;

  sec.addEventListener(
    'toggle',
    (ev) => {
      const det = ev.target as HTMLDetailsElement | null;
      if (!det || det.tagName !== 'DETAILS' || !det.open) return;
      const uid = det.getAttribute('data-lazy-craft-uid');
      if (!uid || det.getAttribute('data-craft-hydrated') === '1') return;
      const v41 = getActiveV41LiveSession();
      if (!v41) return;
      const found = findOwnedEquipmentFastV43(v41, uid);
      if (!found) return;
      det.setAttribute('data-craft-hydrated', '1');
      renderSafeHtml(det, craftSummaryHtml + buildCraftDetailInnerHtmlV43(found.item, true));
    },
    true,
  );

  let _invBatchInFlightV48 = false;

  sec.addEventListener(
    'click',
    async (ev) => {
      const v41 = getActiveV41LiveSession();
      if (!v41) return;
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const finish = () => {
        const gridEl = document.getElementById('inventoryItemsGrid');
        const prevScrollTop = gridEl ? gridEl.scrollTop : 0;
        projectV41LoadoutToHostGameV4(v41);
        renderV41MainInventoryWorkspace(v41);
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        if (gridEl && prevScrollTop > 0) {
          gridEl.scrollTop = Math.min(prevScrollTop, Math.max(0, gridEl.scrollHeight - gridEl.clientHeight));
        }
      };
      const drainWavesIfPending = async () => {
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
      };

      const pageButton = target.closest('[data-v41-page]');
      if (pageButton) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.page = Math.max(0, uiState.page + Number(pageButton.getAttribute('data-v41-page')));
        renderBagOrStashGrid(v41);
        return;
      }
      const decisionButton = target.closest('[data-v41-decision]');
      if (decisionButton) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.decisionFilter = decisionButton.getAttribute('data-v41-decision') as typeof uiState.decisionFilter;
        uiState.multiSelectedUids.clear();
        renderBagOrStashGrid(v41);
        return;
      }
      if (target.closest('summary')) return;

      if (target.id === 'mobInvSheetBackdrop' || target.closest('[data-v44-close-mob-inspector]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.mobileInspectorOpen = false;
        renderUnifiedInspector(v41);
        return;
      }
      if (target.closest('[data-v44-triage-salvage]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const isStash = uiState.rightPane === 'stash';
        const src = isStash ? (v41.getSession().stash ?? []) : v41.getSession().inventory;
        const l1Ctx = createInventoryL1ContextV44(v41.getSession(), v41.getCompiledLoadout(), FORMAL_CATALOG_V41);
        const triage = evaluatePostRunLootTriageV44(src, l1Ctx);
        openV41BatchSalvagePreviewModal({
          v41,
          titleZh: isStash ? `仓库过渡装安全分解预览 (${triage.safeSalvageCandidates.length} 件)` : `刷宝收获过渡装安全分解预览 (${triage.safeSalvageCandidates.length} 件)`,
          candidates: triage.safeSalvageCandidates,
          onCommitted: finish,
        });
        return;
      }
      const batchGemBtn = target.closest('[data-v44-batch-gems-mode]') as HTMLElement | null;
      if (batchGemBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const mode = (batchGemBtn.getAttribute('data-v44-batch-gems-mode') || 'keep_2_for_runes') as GemBatchCombineModeV44;
        await executeAtomicBatchCombineGemsUiV44({ v41, mode, selectedColor: uiState.invBatchGemColor });
        finish();
        return;
      }

      // Mobile <1024px Paper-Doll Drawer toggle
      if (target.closest('#btnOpenMobEquipPane')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.mobileShowEquip = true;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('#btnCloseMobEquipPane')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.mobileShowEquip = false;
        uiState.mobileInspectorOpen = false;
        renderV41MainInventoryWorkspace(v41);
        return;
      }

      const paneBtn = target.closest('[data-inv-pane]') as HTMLElement | null;
      if (paneBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const nextPane = (paneBtn.getAttribute('data-inv-pane') || 'bag') as RightPaneV41;
        if (nextPane !== 'materials') clearJewelSelectionAndConfirmV49(true);
        uiState.rightPane = nextPane;
        uiState.multiSelectActive = false;
        uiState.multiSelectedUids.clear();
        uiState.onlySelectedFilter = false;
        uiState.mobileShowEquip = false;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('#invLeftCharmSummaryBtn')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.rightPane = 'charms';
        uiState.mobileShowEquip = false;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const actorBtn = target.closest('[data-inv-actor]') as HTMLElement | null;
      if (actorBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.actor = (actorBtn.getAttribute('data-inv-actor') || 'hero') as ActorPaneV41;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const fltBtn = target.closest('[data-inv-filter]') as HTMLElement | null;
      if (fltBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.partFilter = (fltBtn.getAttribute('data-inv-filter') || 'all') as any;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const matTabBtn = target.closest('[data-mat-subtab]') as HTMLElement | null;
      if (matTabBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const nextSub = (matTabBtn.getAttribute('data-mat-subtab') || 'runes') as MatSubtabV41;
        if (nextSub !== uiState.matSubtab) clearJewelSelectionAndConfirmV49(true);
        uiState.matSubtab = nextSub;
        renderMaterialsAndVendorPane(v41);
        return;
      }

      // P2 Hunt Composite Filter Sheet & Reset All Conditions
      if (target.closest('#btnOpenInvHuntSheet')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const src = uiState.rightPane === 'stash' ? (v41.getSession().stash ?? []) : v41.getSession().inventory;
        openV41HuntModal(src, uiState.hunt, () => renderV41MainInventoryWorkspace(v41));
        return;
      }
      if (target.closest('#btnV41ResetAllInvFilters')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.partFilter = 'all';
        uiState.qualityFilter = 'all';
        uiState.searchKw = '';
        uiState.hunt = createDefaultV41HuntState();
        uiState.decisionFilter = 'all';
        const inp = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
        if (inp) inp.value = '';
        const qSel = document.getElementById('selInvQualityOrPurpose') as HTMLSelectElement | null;
        if (qSel) qSel.value = 'all';
        renderV41MainInventoryWorkspace(v41);
        return;
      }

      // P2 View Mode Switcher & Batch Management Menu
      if (target.closest('#btnOpenInvViewMenu')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        openV41ViewModeModal(uiState.viewMode, (nextMode) => {
          uiState.viewMode = nextMode;
          renderV41MainInventoryWorkspace(v41);
        });
        return;
      }
      if (target.closest('#btnOpenInvBatchMenu')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const isStash = uiState.rightPane === 'stash';
        const src = isStash ? (v41.getSession().stash ?? []) : v41.getSession().inventory;
        openV41BatchMenuModal({
          v41,
          isStash,
          visibleItems: filterContainerList(src),
          onCommitted: finish,
        });
        return;
      }

      // Wave 1 & 2: Defeat Prep, Harvest Triage & Immunity Banners
      if (target.closest('[data-v44-start-harvest-triage]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        openHarvestContinuousTriageModalV44({
          v41,
          isStash: uiState.rightPane === 'stash',
          onUpdated: finish,
        });
        return;
      }
      if (target.closest('[data-v44-exit-defeat-prep]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.defeatPrepElement = null;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const defScopeBtn = target.closest('[data-v44-defeat-scope]') as HTMLElement | null;
      if (defScopeBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.defeatPrepScope = (defScopeBtn.getAttribute('data-v44-defeat-scope') || 'all') as typeof uiState.defeatPrepScope;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const pinResBtn = target.closest('[data-v44-pin-resist-goal]') as HTMLElement | null;
      if (pinResBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const el = (pinResBtn.getAttribute('data-v44-pin-resist-goal') || 'fire') as ElementV4;
        togglePinGoalV44({ id: `resist_prep:${el}`, kind: 'resist_prep', element: el });
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('[data-v44-close-relic-imm]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.immunityRelicElement = null;
        uiState.immunityRelicTargetZh = '';
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('[data-v44-close-merc-imm]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.immunityMercElement = null;
        uiState.immunityMercTargetZh = '';
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const quickSunderBtn = target.closest('[data-v44-quick-equip-sunder]') as HTMLElement | null;
      if (quickSunderBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const relicUid = quickSunderBtn.getAttribute('data-v44-quick-equip-sunder') || '';
        const res = await v41.commitIntent({ kind: 'equip_relic', expectedRev: v41.getSession().rev, relicUid });
        showToast(res.ok ? '✓ 已佩挂破免契石至圣物匣！' : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
        finish();
        return;
      }

      // P2 Multi-Select Mode & Action Bar
      if (target.closest('#btnToggleInvMultiSelect')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.multiSelectActive = !uiState.multiSelectActive;
        if (!uiState.multiSelectActive) {
          uiState.multiSelectedUids.clear();
          uiState.onlySelectedFilter = false;
        }
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      // Only bag/stash cards contain a checkbox. Keep embedded actions and equipped slots independent.
      const multiChk = target.closest('[data-v41-multi-uid]') ?? (uiState.multiSelectActive && !target.closest('button, a, details, input, select')
        ? target.closest('[data-v41-select-uid]')?.querySelector('[data-v41-multi-uid]')
        : null);
      if (multiChk && uiState.multiSelectActive) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = multiChk.getAttribute('data-v41-multi-uid') || '';
        if (uiState.multiSelectedUids.has(uid)) uiState.multiSelectedUids.delete(uid);
        else if (uid) uiState.multiSelectedUids.add(uid);
        const refreshList = uiState.onlySelectedFilter;
        if (!uiState.multiSelectedUids.size) uiState.onlySelectedFilter = false;
        renderBagOrStashGrid(v41, refreshList ? undefined : multiChk as HTMLInputElement);
        return;
      }
      const invertPage = target.closest('#btnV41MultiInvertPage');
      const selectAll = target.closest('#btnV41MultiSelectAllVisible');
      if (invertPage || selectAll || target.closest('#btnV41MultiSelectPage')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const src = uiState.rightPane === 'stash' ? (v41.getSession().stash ?? []) : v41.getSession().inventory;
        const list = projectInventoryList(src, filterContainerList(src), uiState);
        const items = selectAll ? list.filtered : list.pageItems;
        if (!invertPage && items.every(it => uiState.multiSelectedUids.has(it.itemUid))) return;
        for (const it of items) {
          if (invertPage && uiState.multiSelectedUids.has(it.itemUid)) uiState.multiSelectedUids.delete(it.itemUid);
          else uiState.multiSelectedUids.add(it.itemUid);
        }
        if (!uiState.multiSelectedUids.size) uiState.onlySelectedFilter = false;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('#btnV41MultiToggleOnlySelected')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.onlySelectedFilter = !uiState.onlySelectedFilter;
        uiState.page = 0;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('#btnV41MultiClearSelection')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.multiSelectedUids.clear();
        uiState.onlySelectedFilter = false;
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      const move = target.closest('#btnV41MultiMoveContainer');
      const lock = target.closest('#btnV41MultiLockAll');
      if (move || lock || target.closest('#btnV41MultiUnlockAll')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (_invBatchInFlightV48 || !uiState.multiSelectedUids.size) return;
        const pane = uiState.rightPane;
        const selected = [...uiState.multiSelectedUids];
        _invBatchInFlightV48 = true;
        try {
          await drainWavesIfPending();
          if (pane !== uiState.rightPane || selected.length !== uiState.multiSelectedUids.size || selected.some(uid => !uiState.multiSelectedUids.has(uid))) return;
          const s = v41.getSession();
          const fromStash = pane === 'stash';
          const source = fromStash ? (s.stash ?? []) : s.inventory;
          const byUid = new Map(source.map(it => [it.itemUid, it]));
          if (selected.some(uid => !byUid.has(uid))) { showToast(translateV41ErrorCodeZh('ITEM_NOT_FOUND'), 'warn'); return; }
          if (move) {
            // Capacity may limit the selection, but a failed save must never trigger per-item retries.
            const free = fromStash ? BAG_CAPACITY_V41 - s.inventory.length : STASH_CAPACITY_V41 - (s.stash?.length ?? 0);
            if (free <= 0) {
              showToast(translateV41ErrorCodeZh(fromStash ? 'BAG_CAPACITY_FULL' : 'STASH_CAPACITY_FULL'), 'warn');
              return;
            }
            const itemUids = selected.slice(0, free);
            const res = await v41.commitIntent({ kind: fromStash ? 'withdraw_many_v48' : 'deposit_stash_v41', expectedRev: s.rev, itemUids });
            if (!res.ok) { showToast(translateV41ErrorCodeZh(res.errorCode), 'warn'); return; }
            for (const uid of itemUids) uiState.multiSelectedUids.delete(uid);
            if (!uiState.multiSelectedUids.size) uiState.onlySelectedFilter = false;
            const partial = itemUids.length < selected.length;
            showToast(`已${fromStash ? '取回' : '入库'} ${itemUids.length} / ${selected.length} 件${partial ? '，容量不足，剩余装备已保留勾选。' : '！'}`, partial ? 'warn' : 'gold');
          } else {
            const locked = Boolean(lock);
            const itemUids = selected.filter(uid => Boolean(byUid.get(uid)?.locked) !== locked);
            if (!itemUids.length) { showToast(locked ? '所选装备均已处于锁定状态。' : '所选装备均未锁定。', 'info'); return; }
            const res = await v41.commitIntent({ kind: 'set_locks_v48', expectedRev: s.rev, itemUids, locked });
            if (!res.ok) { showToast(translateV41ErrorCodeZh(res.errorCode), 'warn'); return; }
            showToast(`${locked ? '🔒 已锁定' : '🔓 已解锁'} ${itemUids.length} 件装备！`, 'gold');
          }
        } finally {
          _invBatchInFlightV48 = false;
          finish();
        }
        return;
      }
      if (target.closest('#btnV41MultiSalvagePreview')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const src = uiState.rightPane === 'stash' ? (v41.getSession().stash ?? []) : v41.getSession().inventory;
        const { picked, hiddenSelectedCount: hiddenCnt } = projectInventoryList(src, filterContainerList(src), uiState);
        openV41BatchSalvagePreviewModal({
          v41,
          titleZh: hiddenCnt > 0
            ? `多选装备批量拆解预览 (共选 ${picked.length} 件 · 含 ${hiddenCnt} 件当前筛选外装备)`
            : `多选装备批量拆解预览 (共选 ${picked.length} 件)`,
          candidates: picked,
          onCommitted: () => {
            uiState.multiSelectedUids.clear();
            uiState.onlySelectedFilter = false;
            finish();
          },
        });
        return;
      }

      // P2 Materials: Atomic Bulk Combine Runes Keeping 2 Reserve & Jewel -> Altar Quick Jump
      if (target.closest('#btnBulkCombineRunes')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await executeAtomicBatchCombineRunesUiV44({ v41, reserveEach: 2 });
        finish();
        return;
      }
      const gotoAltar = target.closest('[data-goto-altar-create]') as HTMLElement | null;
      if (gotoAltar) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const kind = gotoAltar.getAttribute('data-goto-altar-create') || 'jewel_socket';
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (kind === 'gem_combine') {
          Game.workshopTab = 'relic_creation';
          if (craftSel) craftSel.value = 'W07_GEM';
        } else {
          Game.workshopTab = 'runeword';
          if (craftSel) craftSel.value = 'W05_JEWEL';
        }
        switchMainTab('workshop');
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }

      const jewelRarityBtn = target.closest('[data-v48-jewel-rarity]') as HTMLElement | null;
      if (jewelRarityBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.jewelRarityFilter = (jewelRarityBtn.getAttribute('data-v48-jewel-rarity') || 'all') as JewelRarityFilterV48;
        uiState.jewelPage = 0;
        clearJewelSelectionAndConfirmV49(false);
        renderMaterialsAndVendorPane(v41);
        return;
      }
      const jewelStatBtn = target.closest('[data-v48-jewel-stat]') as HTMLElement | null;
      if (jewelStatBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.jewelStatFilter = (jewelStatBtn.getAttribute('data-v48-jewel-stat') || 'all') as JewelStatTagV48;
        uiState.jewelPage = 0;
        clearJewelSelectionAndConfirmV49(false);
        renderMaterialsAndVendorPane(v41);
        return;
      }
      const resetJewelBtn = target.closest('[data-v49-reset-jewel-filters="inv"]') as HTMLElement | null;
      if (resetJewelBtn || target.closest('#btnClearInvJewelSearch')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        resetInventoryJewelFiltersV49();
        renderMaterialsAndVendorPane(v41);
        return;
      }
      const jewelPageBtn = target.closest('[data-v49-jewel-page]') as HTMLElement | null;
      if (jewelPageBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const [scope, rawPage] = (jewelPageBtn.getAttribute('data-v49-jewel-page') || '').split(':');
        if (scope === 'inv') {
          uiState.jewelPage = Math.max(0, Number(rawPage) || 0);
          renderMaterialsAndVendorPane(v41);
        }
        return;
      }
      if (target.closest('[data-v49-toggle-jewel-batch]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.jewelBatchMode = !uiState.jewelBatchMode;
        if (!uiState.jewelBatchMode) clearJewelSelectionAndConfirmV49(true);
        renderMaterialsAndVendorPane(v41);
        return;
      }
      const toggleGroupBtn = target.closest('[data-v49-toggle-group-expand]') as HTMLElement | null;
      if (toggleGroupBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const gKey = toggleGroupBtn.getAttribute('data-v49-toggle-group-expand') || '';
        if (gKey) {
          if (uiState.jewelExpandedGroups.has(gKey)) uiState.jewelExpandedGroups.delete(gKey);
          else uiState.jewelExpandedGroups.add(gKey);
          renderMaterialsAndVendorPane(v41);
        }
        return;
      }
      const memberPageBtn = target.closest('[data-v49-group-member-page]') as HTMLElement | null;
      if (memberPageBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const gKey = memberPageBtn.getAttribute('data-v49-group-member-page') || '';
        const pVal = Math.max(0, Number(memberPageBtn.getAttribute('data-v49-page-val')) || 0);
        if (gKey) {
          uiState.jewelMemberPages = { ...uiState.jewelMemberPages, [gKey]: pVal };
          renderMaterialsAndVendorPane(v41);
        }
        return;
      }
      const toggleSelBtn = target.closest('[data-v49-toggle-select-jewel]') as HTMLElement | null;
      if (toggleSelBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = toggleSelBtn.getAttribute('data-v49-toggle-select-jewel') || '';
        if (uid) {
          closeJewelConfirmModalV49(false);
          const idx = uiState.jewelSelectedUids.indexOf(uid);
          if (idx >= 0) uiState.jewelSelectedUids.splice(idx, 1);
          else uiState.jewelSelectedUids.push(uid);
          renderMaterialsAndVendorPane(v41);
        }
        return;
      }
      const selGroupBtn = target.closest('[data-v49-select-group-uids]') as HTMLElement | null;
      if (selGroupBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        closeJewelConfirmModalV49(false);
        const uids = (selGroupBtn.getAttribute('data-v49-select-group-uids') || '').split(',').filter(Boolean);
        for (const u of uids) {
          if (!uiState.jewelSelectedUids.includes(u)) uiState.jewelSelectedUids.push(u);
        }
        selGroupBtn.closest('details')?.removeAttribute('open');
        renderMaterialsAndVendorPane(v41);
        return;
      }
      const unselGroupBtn = target.closest('[data-v49-unselect-group-uids]') as HTMLElement | null;
      if (unselGroupBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        closeJewelConfirmModalV49(false);
        const drop = new Set((unselGroupBtn.getAttribute('data-v49-unselect-group-uids') || '').split(',').filter(Boolean));
        uiState.jewelSelectedUids = uiState.jewelSelectedUids.filter((u) => !drop.has(u));
        unselGroupBtn.closest('details')?.removeAttribute('open');
        renderMaterialsAndVendorPane(v41);
        return;
      }
      if (target.closest('[data-v49-jewel-select-page]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        closeJewelConfirmModalV49(false);
        const proj = computeCurrentInvJewelProjectionV49(v41);
        const pickUids = proj.pageGroups.flatMap((g) =>
          g.jewels.filter((j) => (uiState.jewelOnlyLocked ? Boolean(j.locked) : !j.locked)).map((j) => j.jewelUid),
        );
        for (const u of pickUids) {
          if (!uiState.jewelSelectedUids.includes(u)) uiState.jewelSelectedUids.push(u);
        }
        renderMaterialsAndVendorPane(v41);
        return;
      }
      if (target.closest('[data-v49-jewel-select-all-matched]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        closeJewelConfirmModalV49(false);
        const proj = computeCurrentInvJewelProjectionV49(v41);
        uiState.jewelSelectedUids = proj.matchedInstances
          .filter((j) => (uiState.jewelOnlyLocked ? Boolean(j.locked) : !j.locked))
          .map((j) => j.jewelUid);
        renderMaterialsAndVendorPane(v41);
        return;
      }
      if (target.closest('[data-v49-jewel-select-excess-facets]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        closeJewelConfirmModalV49(false);
        const proj = computeCurrentInvJewelProjectionV49(v41);
        const selEval = evaluateJewelSelectionStateV49(v41.getSession().wallet.jewels, proj, []);
        uiState.jewelSelectedUids = [...selEval.matchedExcessFacetUids];
        renderMaterialsAndVendorPane(v41);
        return;
      }
      if (target.closest('[data-v49-jewel-clear-selection]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        clearJewelSelectionAndConfirmV49(false);
        renderMaterialsAndVendorPane(v41);
        return;
      }
      const batchLockBtn = target.closest('[data-v49-batch-lock-selected]') as HTMLElement | null;
      if (batchLockBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const locked = batchLockBtn.getAttribute('data-v49-batch-lock-selected') === '1';
        closeJewelConfirmModalV49(false);
        await drainWavesIfPending();
        const byUid = new Map(v41.getSession().wallet.jewels.map((j) => [j.jewelUid, j]));
        const uids = uiState.jewelSelectedUids.filter((u) => {
          const item = byUid.get(u);
          return item && Boolean(item.locked) !== locked;
        });
        if (uids.length === 0) return;
        const res = await v41.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: v41.getSession().rev, jewelUids: uids, locked });
        if (res.ok) {
          const done = new Set(uids);
          uiState.jewelSelectedUids = uiState.jewelSelectedUids.filter((u) => !done.has(u));
        }
        showToast(res.ok ? (locked ? `🔒 已锁定 ${uids.length} 枚所选宝珠` : `🔓 已解锁 ${uids.length} 枚所选宝珠`) : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
        finish();
        return;
      }
      const jewelLockBtn = target.closest('[data-v48-toggle-jewel-lock-uids]') as HTMLElement | null;
      if (jewelLockBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uids = (jewelLockBtn.getAttribute('data-v48-toggle-jewel-lock-uids') || '').split(',').filter(Boolean);
        const locked = jewelLockBtn.getAttribute('data-v48-lock-target') === '1';
        jewelLockBtn.closest('details')?.removeAttribute('open');
        closeJewelConfirmModalV49(false);
        await drainWavesIfPending();
        const res = await v41.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: v41.getSession().rev, jewelUids: uids, locked });
        if (res.ok) {
          const done = new Set(uids);
          uiState.jewelSelectedUids = uiState.jewelSelectedUids.filter((u) => !done.has(u));
        }
        showToast(res.ok ? (locked ? `🔒 已锁定 ${uids.length} 枚宝珠` : `🔓 已解锁 ${uids.length} 枚宝珠`) : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
        finish();
        return;
      }

      const getCurrentInvJewelFilterOnlyKey = () => buildJewelFilterOnlyKeyV49({
        rarity: uiState.jewelRarityFilter,
        statTag: uiState.jewelStatFilter,
        onlyLocked: uiState.jewelOnlyLocked,
        keyword: uiState.jewelSearchKw,
      });

      const reforgeOneBtn = target.closest('[data-v48-reforge-jewel-uid]') as HTMLElement | null;
      if (reforgeOneBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        reforgeOneBtn.closest('details')?.removeAttribute('open');
        const uid = reforgeOneBtn.getAttribute('data-v48-reforge-jewel-uid') || '';
        const sess = v41.getSession();
        const proj = computeCurrentInvJewelProjectionV49(v41);
        const jewel = sess.wallet.jewels.find((j) => j.jewelUid === uid);
        if (!jewel || jewel.locked || jewel.rarity !== 'rare' || !proj.matchedUidSet.has(uid)) return;
        openJewelConfirmModalV49({
          snapshot: createJewelConfirmSnapshotV49({
            opKind: 'reroll_rare',
            origin: 'inventory',
            heroKey: buildV41HeroSessionKeyV49(v41),
            heroNameZh: sess.heroMeta.heroName,
            filterOnlyKey: getCurrentInvJewelFilterOnlyKey(),
            walletJewels: sess.wallet.jewels,
            orderedTargets: [jewel],
          }),
          triggerEl: reforgeOneBtn,
          getCurrentFilterOnlyKey: getCurrentInvJewelFilterOnlyKey,
          onCommitted: () => renderMaterialsAndVendorPane(v41),
          onInvalidated: () => renderMaterialsAndVendorPane(v41),
        });
        return;
      }
      const salvageOneBtn = target.closest('[data-v48-salvage-jewel-uid]') as HTMLElement | null;
      if (salvageOneBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        salvageOneBtn.closest('details')?.removeAttribute('open');
        const uid = salvageOneBtn.getAttribute('data-v48-salvage-jewel-uid') || '';
        const sess = v41.getSession();
        const proj = computeCurrentInvJewelProjectionV49(v41);
        const victim = sess.wallet.jewels.find((j) => j.jewelUid === uid);
        if (!victim || victim.locked || !proj.matchedUidSet.has(uid)) return;
        openJewelConfirmModalV49({
          snapshot: createJewelConfirmSnapshotV49({
            opKind: 'single_salvage',
            origin: 'inventory',
            heroKey: buildV41HeroSessionKeyV49(v41),
            heroNameZh: sess.heroMeta.heroName,
            filterOnlyKey: getCurrentInvJewelFilterOnlyKey(),
            walletJewels: sess.wallet.jewels,
            orderedTargets: [victim],
          }),
          triggerEl: salvageOneBtn,
          getCurrentFilterOnlyKey: getCurrentInvJewelFilterOnlyKey,
          onCommitted: (committed) => {
            const drop = new Set(committed);
            uiState.jewelSelectedUids = uiState.jewelSelectedUids.filter((u) => !drop.has(u));
            renderMaterialsAndVendorPane(v41);
          },
          onInvalidated: () => renderMaterialsAndVendorPane(v41),
        });
        return;
      }
      const openBatchConfirmBtn = target.closest('[data-v49-open-jewel-confirm]') as HTMLElement | null;
      if (openBatchConfirmBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const kindAttr = openBatchConfirmBtn.getAttribute('data-v49-open-jewel-confirm');
        if (kindAttr !== 'batch_salvage' && kindAttr !== 'reroll_rare' && kindAttr !== 'fuse_3_rare') return;
        const sess = v41.getSession();
        const proj = computeCurrentInvJewelProjectionV49(v41);
        const selEval = evaluateJewelSelectionStateV49(sess.wallet.jewels, proj, uiState.jewelSelectedUids);
        if (kindAttr === 'batch_salvage' && selEval.batchSalvageDisabledReasonZh) {
          showToast(selEval.batchSalvageDisabledReasonZh, 'warn');
          return;
        }
        if (kindAttr === 'reroll_rare' && selEval.singleRerollDisabledReasonZh) {
          showToast(selEval.singleRerollDisabledReasonZh, 'warn');
          return;
        }
        if (kindAttr === 'fuse_3_rare' && selEval.fuse3DisabledReasonZh) {
          showToast(selEval.fuse3DisabledReasonZh, 'warn');
          return;
        }
        openJewelConfirmModalV49({
          snapshot: createJewelConfirmSnapshotV49({
            opKind: kindAttr,
            origin: 'inventory',
            heroKey: buildV41HeroSessionKeyV49(v41),
            heroNameZh: sess.heroMeta.heroName,
            filterOnlyKey: getCurrentInvJewelFilterOnlyKey(),
            walletJewels: sess.wallet.jewels,
            orderedTargets: selEval.selectedJewels,
            crossPageCount: selEval.crossPageSelectedCount,
          }),
          triggerEl: openBatchConfirmBtn,
          getCurrentFilterOnlyKey: getCurrentInvJewelFilterOnlyKey,
          onRemoveFuseUid: kindAttr === 'fuse_3_rare'
            ? (rmUid) => {
                uiState.jewelSelectedUids = uiState.jewelSelectedUids.filter((u) => u !== rmUid);
                renderMaterialsAndVendorPane(v41);
              }
            : undefined,
          onCommitted: (committed) => {
            if (kindAttr === 'fuse_3_rare') {
              uiState.jewelSelectedUids = [];
            } else {
              const drop = new Set(committed);
              uiState.jewelSelectedUids = uiState.jewelSelectedUids.filter((u) => !drop.has(u));
            }
            renderMaterialsAndVendorPane(v41);
          },
          onInvalidated: () => renderMaterialsAndVendorPane(v41),
        });
        return;
      }
      const socketJewelJump = target.closest('[data-v48-socket-jewel-uid]') as HTMLElement | null;
      if (socketJewelJump) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = socketJewelJump.getAttribute('data-v48-socket-jewel-uid') || '';
        clearJewelSelectionAndConfirmV49(true);
        focusAltarSocketJewelUidV48(uid);
        switchMainTab('workshop');
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }

      if (target.closest('#btnClearInvSearch')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.searchKw = '';
        const inp = document.getElementById('inpInventorySearch') as HTMLInputElement | null;
        if (inp) inp.value = '';
        renderV41MainInventoryWorkspace(v41);
        return;
      }
      if (target.closest('#btnOpenInvSortMenu')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const container = uiState.rightPane === 'stash' ? 'stash' : 'inventory';
        await v41.commitIntent({ kind: 'sort_container_v41', expectedRev: v41.getSession().rev, container });
        showToast(container === 'stash' ? '已按品质、等级与底材重新整理共享仓库！' : '已按品质、等级与底材重新整理随身背包！', 'gold');
        finish();
        return;
      }
      if (target.closest('#btnSwapWeaponSet') || target.closest('#btnV41SwapRings')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        await v41.commitIntent({ kind: 'swap_rings', expectedRev: v41.getSession().rev });
        finish();
        return;
      }
      if (target.closest('#btnAutoEquipBag') || target.closest('#btnAutoEquipBagRight')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await autoEquipBestFromV41BagSmart(v41);
        finish();
        return;
      }
      if (target.closest('#btnQuickDepositAll') || target.closest('#btnQuickDepositAllMobile')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const res = await v41.commitIntent({ kind: 'deposit_stash_v41', expectedRev: v41.getSession().rev, allUnlocked: true });
        const autoSort = (document.getElementById('chkAutoSortOnDeposit') as HTMLInputElement | null)?.checked ?? true;
        if (res.ok && autoSort) {
          await v41.commitIntent({ kind: 'sort_container_v41', expectedRev: v41.getSession().rev, container: 'stash' });
        }
        showToast(res.ok ? '已将背包内未锁定装备全部存入共享仓库！' : '入库未完成：仓库最多500件，或背包内没有未锁定装备', res.ok ? 'gold' : 'warn');
        finish();
        return;
      }
      if (target.closest('#btnV41InvClaimStarter')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
        finish();
        return;
      }
      if (target.closest('#btnV41BuyVendorBase')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const raw = (sec.querySelector('#selV41VendorBase') as HTMLSelectElement | null)?.value || uiState.selectedVendorSpec;
        uiState.selectedVendorSpec = raw;
        const [baseId, socStr] = raw.split(':');
        const res = await v41.commitIntent({
          kind: 'buy_vendor_base_v41',
          expectedRev: v41.getSession().rev,
          baseId,
          guaranteedOpenSockets: Number(socStr) || 0,
        });
        if (!res.ok) showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        else showToast('已购入灰白底材并放入背包！', 'gold');
        finish();
        return;
      }
      if (target.closest('#btnV41EquipRelic')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const sess = v41.getSession();
        const relicUid = (document.getElementById('selV41RelicCatalog') as HTMLSelectElement | null)?.value ?? '';
        const res = await v41.commitIntent({ kind: 'equip_relic', expectedRev: sess.rev, relicUid });
        if (!res.ok) showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        finish();
        return;
      }
      const unRelic = target.closest('[data-v41-unequip-relic]') as HTMLElement | null;
      if (unRelic) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await unequipWithWarning(v41, { kind: 'unequip_relic', relicUid: unRelic.getAttribute('data-v41-unequip-relic') || '' });
        finish();
        return;
      }
      const eqHero = target.closest('[data-v41-equip-hero]') as HTMLElement | null;
      if (eqHero) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const itemUid = eqHero.getAttribute('data-v41-equip-hero') || '';
        const targetSlot = (eqHero.getAttribute('data-v41-slot') || 'mainHand') as HeroEquipSlotV41;
        const ok = await executeSmartHeroEquipV41(v41, itemUid, targetSlot);
        if (ok) uiState.selectedItemUid = itemUid;
        finish();
        return;
      }
      const salvOne = target.closest('[data-v41-salvage-one]') as HTMLElement | null;
      if (salvOne) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const uid = salvOne.getAttribute('data-v41-salvage-one') || '';
        const found = findItemEverywhere(v41, uid);
        if (!found || (found.location !== 'bag' && found.location !== 'stash')) return;
        const it = found.item;
        if (it.locked) {
          showToast(translateV41ErrorCodeZh('ITEM_LOCKED'), 'warn');
          return;
        }
        if (it.sockets.some((s) => s.kind !== 'empty')) {
          showToast(translateV41ErrorCodeZh('SOCKETED_ITEM_REQUIRES_CONFIRM'), 'warn');
          return;
        }
        const isHighValue =
          it.isNaturalT0 ||
          isValuableRunewordBaseV41(it) ||
          it.rarity === 'unique' ||
          it.rarity === 'set' ||
          it.rarity === 'monster_infrequent' ||
          it.rarity === 'runeword' ||
          it.rarity === 'crafted';
        if (isHighValue) {
          openV41BatchSalvagePreviewModal({
            v41,
            titleZh: `确认拆解高价值装备【${formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41)}】`,
            candidates: [it],
            onCommitted: finish,
          });
          return;
        }
        const y = computeSalvageYieldV41(it);
        const res = await v41.commitIntent({
          kind: 'workshop_craft_v41',
          expectedRev: v41.getSession().rev,
          craft: { craftId: 'W10', itemUids: [uid], confirmDestroySocketed: false },
        });
        if (res.ok) showToast(`♻ 已拆解【${formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41)}】，回收 +${y.goldReturned} 金币 / +${y.dustReturned} 奥术粉尘`, 'gold');
        else showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        finish();
        return;
      }
      const unHero = target.closest('[data-v41-unequip-slot]') as HTMLElement | null;
      if (unHero) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const slot = unHero.getAttribute('data-v41-unequip-slot') as HeroEquipSlotV41;
        await unequipWithWarning(v41, { kind: 'unequip_hero_slot', slot });
        finish();
        return;
      }
      const eqMerc = target.closest('[data-v41-equip-merc]') as HTMLElement | null;
      if (eqMerc) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const itemUid = eqMerc.getAttribute('data-v41-equip-merc') || '';
        const targetSlot = (eqMerc.getAttribute('data-v41-mslot') || 'mercWeapon') as MercEquipSlotV41;
        const dry = v41.dryRunIntent({ kind: 'equip_merc_item', expectedRev: v41.getSession().rev, itemUid, targetSlot });
        if (!dry.candidateSession) {
          showToast(translateV41ErrorCodeZh(dry.errorCode), 'warn');
          return;
        }
        const mDiag = dry.compiledLoadout.mercWear.bySlot[targetSlot];
        if (mDiag?.status === 'disabled_unmet_req') {
          const miss: string[] = [];
          if (mDiag.missingLevel > 0) miss.push(`需Lv.${mDiag.effectiveReqLevel}`);
          if (mDiag.missingStats.str > 0) miss.push(`差力量${mDiag.missingStats.str}`);
          if (mDiag.missingStats.dex > 0) miss.push(`差敏捷${mDiag.missingStats.dex}`);
          showToast(`暂未满足随从穿戴条件：${miss.join('，')}`, 'warn');
          return;
        }
        const res = await v41.commitIntent({ kind: 'equip_merc_item', expectedRev: v41.getSession().rev, itemUid, targetSlot });
        if (!res.ok) showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        finish();
        return;
      }
      const unMerc = target.closest('[data-v41-unequip-merc]') as HTMLElement | null;
      if (unMerc) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const slot = unMerc.getAttribute('data-v41-unequip-merc') as MercEquipSlotV41;
        const res = await v41.commitIntent({ kind: 'unequip_merc_slot_v41', expectedRev: v41.getSession().rev, slot });
        if (!res.ok && res.errorCode === 'BAG_CAPACITY_FULL') {
          showToast(`随身背包已满 (${BAG_CAPACITY_V41}/${BAG_CAPACITY_V41})，请先一键入库或分解杂物！`, 'warn');
        }
        finish();
        return;
      }
      const depOne = target.closest('[data-v41-deposit-one]') as HTMLElement | null;
      if (depOne) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = depOne.getAttribute('data-v41-deposit-one') || '';
        await drainWavesIfPending();
        const res = await v41.commitIntent({ kind: 'deposit_stash_v41', expectedRev: v41.getSession().rev, itemUids: [uid] });
        if (!res.ok) {
          showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        } else {
          showToast('已存入共享仓库！', 'gold');
        }
        finish();
        return;
      }
      const wdOne = target.closest('[data-v41-withdraw-one]') as HTMLElement | null;
      if (wdOne) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = wdOne.getAttribute('data-v41-withdraw-one') || '';
        await drainWavesIfPending();
        const res = await v41.commitIntent({ kind: 'withdraw_stash_v41', expectedRev: v41.getSession().rev, itemUid: uid });
        if (!res.ok) {
          showToast(
            res.errorCode === 'BAG_CAPACITY_FULL'
              ? `随身背包已满 (${BAG_CAPACITY_V41}/${BAG_CAPACITY_V41})，请先清理随身背包后再从仓库取出！`
              : translateV41ErrorCodeZh(res.errorCode),
            'warn',
          );
        }
        finish();
        return;
      }
      const lockBtn = target.closest('[data-v41-toggle-lock]') as HTMLElement | null;
      if (lockBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const uid = lockBtn.getAttribute('data-v41-toggle-lock') || '';
        const res = await v41.commitIntent({ kind: 'toggle_lock_v41', expectedRev: v41.getSession().rev, itemUid: uid });
        if (!res.ok) showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
        finish();
        return;
      }
      const combGem = target.closest('[data-v41-comb-gem]') as HTMLElement | null;
      if (combGem) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const gemId = combGem.getAttribute('data-v41-comb-gem') as GemIdV41;
        const res = await v41.commitIntent({ kind: 'combine_gems_3to1_v41', expectedRev: v41.getSession().rev, gemId });
        if (!res.ok) showToast(`宝石合成失败：${translateV41ErrorCodeZh(res.errorCode)}`, 'warn');
        finish();
        return;
      }
      const upRune = target.closest('[data-v41-up-rune]') as HTMLElement | null;
      if (upRune) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await drainWavesIfPending();
        const outputRuneId = upRune.getAttribute('data-v41-up-rune') as RuneIdV41;
        const res = await v41.commitIntent({
          kind: 'workshop_craft_v41',
          expectedRev: v41.getSession().rev,
          craft: { craftId: 'W07', material: { kind: 'rune', outputRuneId } },
        });
        if (!res.ok) showToast(`符文合成失败：${translateV41ErrorCodeZh(res.errorCode)}`, 'warn');
        finish();
        return;
      }
      const wsW11Jump = target.closest('[data-v47-focus-ws-w11]') as HTMLElement | null;
      if (wsW11Jump) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = wsW11Jump.getAttribute('data-v47-focus-ws-w11') || '';
        openAltarW11ForItemV47(uid, 'defense');
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }
      const wsJump = target.closest('[data-v41-focus-ws]') as HTMLElement | null;
      if (wsJump) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = wsJump.getAttribute('data-v41-focus-ws') || '';
        setSelectedWorkshopTargetUidFromInventoryV41(uid);
        switchMainTab('workshop');
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }
      const selCard = target.closest('[data-v41-select-uid]') as HTMLElement | null;
      if (selCard) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = selCard.getAttribute('data-v41-select-uid') || '';
        uiState.staleMissingItemNoticeZhV47 = '';
        uiState.selectedItemUid = uid;
        uiState.mobileInspectorOpen = true;
        renderV41MainInventoryWorkspace(v41);
      }
    },
    true,
  );

  sec.addEventListener(
    'compositionstart',
    (ev) => {
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpInvJewelSearch') _invJewelImeComposingV49 = true;
    },
    true,
  );
  sec.addEventListener(
    'compositionend',
    (ev) => {
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpInvJewelSearch') {
        _invJewelImeComposingV49 = false;
        const v41 = getActiveV41LiveSession();
        if (!v41) return;
        uiState.jewelSearchKw = (t as HTMLInputElement).value || '';
        uiState.jewelPage = 0;
        clearJewelSelectionAndConfirmV49(false);
        renderMaterialsAndVendorPane(v41);
      }
    },
    true,
  );
  sec.addEventListener(
    'keydown',
    (ev) => {
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      if (t.id === 'inpInvJewelSearch') {
        ev.stopPropagation();
        return;
      }
      const matTab = t.closest('[data-mat-subtab]') as HTMLElement | null;
      if (matTab && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
        const tabs = Array.from(sec.querySelectorAll<HTMLElement>('[data-mat-subtab]'));
        const curIdx = tabs.indexOf(matTab);
        if (curIdx >= 0 && tabs.length > 1) {
          ev.preventDefault();
          const nextIdx = (curIdx + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
          tabs[nextIdx].focus();
          tabs[nextIdx].click();
        }
      }
    },
    true,
  );

  sec.addEventListener(
    'input',
    (ev) => {
      if (!getActiveV41LiveSession()) return;
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpInventorySearch') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.searchKw = (t as HTMLInputElement).value || '';
        renderV41MainInventoryWorkspace();
      } else if (t && t.id === 'inpInvJewelSearch') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (_invJewelImeComposingV49 || (ev as InputEvent).isComposing) return;
        uiState.jewelSearchKw = (t as HTMLInputElement).value || '';
        uiState.jewelPage = 0;
        clearJewelSelectionAndConfirmV49(false);
        renderMaterialsAndVendorPane(getActiveV41LiveSession()!);
      }
    },
    true,
  );

  sec.addEventListener(
    'change',
    (ev) => {
      if (!getActiveV41LiveSession()) return;
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      if (t.id === 'selInvQualityOrPurpose') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.qualityFilter = (t as HTMLSelectElement).value || 'all';
        renderV41MainInventoryWorkspace();
      } else if (t.id === 'chkRunesOwnedOnly') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        renderV41MainInventoryWorkspace();
      } else if (t.id === 'selV41VendorBase') {
        uiState.selectedVendorSpec = (t as HTMLSelectElement).value;
      } else if (t.id === 'selV41RelicCatalog') {
        uiState.selectedRelicUid = (t as HTMLSelectElement).value;
      } else if (t.id === 'selInvBatchGemColor') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.invBatchGemColor = ((t as HTMLSelectElement).value || 'all') as 'all' | GemColorV41;
        renderV41MainInventoryWorkspace();
      } else if (t.id === 'chkInvJewelOnlyLocked') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.jewelOnlyLocked = Boolean((t as HTMLInputElement).checked);
        uiState.jewelPage = 0;
        clearJewelSelectionAndConfirmV49(false);
        renderMaterialsAndVendorPane(getActiveV41LiveSession()!);
      } else if (t.id === 'selInvJewelSort') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        uiState.jewelSortMode = ((t as HTMLSelectElement).value || 'default') as JewelSortModeV49;
        uiState.jewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderMaterialsAndVendorPane(getActiveV41LiveSession()!);
      }
    },
    true,
  );

  document.addEventListener('change', (ev) => {
    const t = ev.target as HTMLElement | null;
    if (!t) return;
    if (t.id === 'chkFilterWhite' || t.id === 'chkFilterMagic' || t.id === 'chkFilterRare' || t.id === 'chkAutoStashValuableBases') {
      const badge = document.getElementById('invRulesSummaryBadge');
      if (badge) badge.textContent = formatLootFilterSummaryText();
    }
  });
}
