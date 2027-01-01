import { renderSafeHtml, renderSafeHtmlIfChanged } from './renderSafeHtml';
import { renderEndgameWorkbenchV42 } from './endgameUiV42';
import { getItemWearDiagnosticV41 } from './v41ItemRequirements';
/**
 * PerpetualDusk V4.4 (`v4.4.0.10`) · Dual-State Horadric Altar Workbench (`#view-workshop`)
 *  - State A (Target Item Loaded): 4-tier risk craft matrix (`W01..W10`), disabled reasons & zero-RNG `previewToken` quote
 *  - State B (No Target Item Overview): Single-source 36-Runeword readiness filter + W07 atomic gem/rune readiness card
 *  - Enforces strict per-item / per-craft confirmation isolation across `#chkV44WsConfirmIrreversibleRisk`,
 *    `#chkV41WsConfirmDestroySocketed` (`W10`), and `#chkV41WsConfirmDisableRisk` (`W08`).
 */

import { clearSocketsWarning, corruptionWarning } from './workshopCopy';
import {
  ALL_24_GEMS_V41,
  ALL_24_RUNES_V41,
  ALL_36_RUNEWORDS_V41,
  ALL_64_AFFIX_FAMILIES_V41,
  ALL_90_ITEM_BASES_V41,
  ChronicleRuntime,
  ELEM_ZH_V44,
  evaluateActiveRunewordProgressV44,
  evaluateDefeatGemRemediationPlanV44,
  evaluateRunewordReadinessV44,
  evaluateStaticAltarQuoteV44,
  locateWorkshopItemV41,
  findCompatibleRunewordsForBaseV44,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  getAffixFamilyByIdV41,
  getW11PoolAffixIdsV46,
  listCompatibleW11PoolAffixesV46,
  Game,
  HERO_EQUIP_SLOTS_V41,
  HERO_SLOT_LABELS_ZH_V41,
  isAltarPreviewTokenFreshV44,
  MERC_EQUIP_SLOTS_V41,
  MERC_SLOT_LABELS_ZH_V41,
  projectV41LoadoutToHostGameV4,
  V41_RUNE_UPGRADE_RECIPES,
  type ElementV4,
  type EquipmentInstanceV41,
  type GemBatchCombineModeV44,
  type GemColorV41,
  type GemIdV41,
  type IntentV41,
  type RuneIdV41,
  type V41LiveSession,
  type WorkshopCraftSpecV41,
} from '../../core-sim';
import { hasPendingV41SettlementsV4, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { HoradricCeremonyUI } from './ceremonyAndStageUiController';
import { switchMainTab } from './eventRouter';
import { renderAll, renderGambitAndAtlasView, showToast } from './hudAndViewsController';
import { syncSelectOptionsPreservingOpenV43 } from './selectDomPreserverV43';
import { renderOwnedRelicOptionsV41, translateV41ErrorCodeZh } from './v41EquipCompareAndSmartWear';
import { getV41RuneIconUri, renderV41InlineMiniIconHtml } from './v41IconRenderer';
import {
  escHtmlV41,
  formatBaseHandednessTagZhV43,
  formatPayloadLinesZhV41,
  renderFullItemTooltipHtmlV41,
} from './v41ItemFormatterZh';
import { renderV41MainInventoryWorkspace } from './v41MainInventoryController';
import { getActiveV41LiveSession, renderV41AllPanelsDom } from './v41SanctuaryDomRender';
import {
  renderAltarStateAItemCraftMatrixHtmlV44,
  renderAltarStateBOverviewHtmlV44,
  renderStaticAltarQuoteBoxHtmlV44,
  tryApplyAltarQuoteWithTokenGuardV44,
  type RunewordFilterTabV44,
} from './v44AltarWorkbenchUi';
import { isGoalPinnedV44, togglePinGoalV44 } from './v44GoalTrackerUi';
import {
  executeAtomicBatchCombineGemsUiV44,
  executeAtomicBatchCombineRunesUiV44,
  renderGemBatchCombineToolbarHtmlV44,
} from './v44InventoryDecisionUi';
import {
  findBestW11DefenseCandidateItemUidV46,
  formatW11CommitSuccessBannerHtmlV46,
  renderAltarW11DualPoolSubBenchHtmlV46,
} from './v46ThreatAndAltarUi';
import {
  facetFamiliesForTargetV48,
  renderWorkshopJewelPickerHtmlV49,
  type JewelRarityFilterV48,
  type JewelSortModeV49,
  type JewelStatTagV48,
} from './v48JewelOrganizationUi';
import {
  buildJewelFilterOnlyKeyV49,
  createJewelConfirmSnapshotV49,
  locateJewelInProjectionV49,
  projectJewelBoxCachedV49,
} from './inventory/jewelBoxProjectionV49';
import {
  buildV41HeroSessionKeyV49,
  closeJewelConfirmModalV49,
  openJewelConfirmModalV49,
} from './v49JewelConfirmModalUi';
import { WorkshopWorkspace } from './workshopWorkspaceController';

const workshopHost = globalThis as { PerpetualDuskV41?: { focusedWorkshopItemUid?: string } };

const NAV_TAB_TO_DEFAULT_CRAFT: Readonly<Record<string, string>> = {
  runeword: 'W05_RUNE',
  cube_socket: 'W04',
  fp: 'W01',
  caster_craft: 'W03',
  relic_creation: 'W07_GEM',
  corrupt: 'W09',
  gamble: 'W10',
  pandemonium: 'W06',
};

const NAV_TAB_SUB_MODES: Readonly<Record<string, readonly { readonly mode: string; readonly label: string }[]>> = {
  runeword: [
    { mode: 'W05_RUNE', label: '符文镶嵌' },
    { mode: 'W05_GEM', label: '宝石镶嵌' },
    { mode: 'W05_JEWEL', label: '宝珠镶嵌' },
    { mode: 'W06', label: '清空镶孔' },
  ],
  cube_socket: [
    { mode: 'W04', label: '铁匠打孔' },
    { mode: 'W08', label: '底材升阶' },
  ],
  fp: [
    { mode: 'W01', label: '附加 / 升阶词缀' },
    { mode: 'W02', label: '重置词缀数值' },
    { mode: 'W11_DEFENSE', label: '咒印直铸·防御池' },
    { mode: 'W11_MASTERY', label: '咒印直铸·专精池' },
  ],
  relic_creation: [
    { mode: 'W07_GEM', label: '宝石合成' },
    { mode: 'W07_RUNE', label: '符文向上合成' },
  ],
};

const CRAFT_MODE_TO_NAV_TAB: Readonly<Record<string, string>> = {
  W05_RUNE: 'runeword',
  W05_GEM: 'runeword',
  W05_JEWEL: 'runeword',
  W06: 'runeword',
  W04: 'cube_socket',
  W08: 'cube_socket',
  W01: 'fp',
  W02: 'fp',
  W11: 'fp',
  W11_DEFENSE: 'fp',
  W11_MASTERY: 'fp',
  W03: 'caster_craft',
  W07_GEM: 'relic_creation',
  W07_RUNE: 'relic_creation',
  W09: 'corrupt',
  W10: 'gamble',
};

const CRAFT_MODE_GUIDES_ZH: Readonly<Record<string, { readonly title: string; readonly costRule: string }>> = {
  W01: { title: '添加或强化词缀', costRule: '消耗锻造潜能、金币、奥术粉尘和 1 个铁匠碎块。下方只列出这件装备可用的词缀。' },
  W02: { title: '重置词缀数值', costRule: '消耗锻造潜能、80 金币和 6 份奥术粉尘。词缀阶位不变，数值重新随机，数值可能低于当前。' },
  W03: { title: '赫拉迪姆手工橙装铸造', costRule: '消耗 120 金币 + 25 奥术粉尘 + 对应色系完美宝石 + 符文 索尔(R09)~法尔(R14)，重铸为最高 22 潜能橙装' },
  W04: { title: '铁匠定向打孔', costRule: '消耗 100 金币 + 2 铁匠碎块，按底材与品质上限确定性开启指定镶孔（零随机）' },
  W05_RUNE: { title: '符文镶嵌与符文之语激活', costRule: '将符文按序填入灰白有孔底材；最后一枚孔填满且匹配符语序列时即刻激活符文之语' },
  W05_GEM: { title: '六色宝石镶嵌', costRule: '将六色四阶宝石嵌入空孔，按兵刃 / 法器 / 圣盾 / 战靴 / 甲饰五类载体赋予常驻增益' },
  W05_JEWEL: { title: '亮金与刻面宝珠镶嵌', costRule: '嵌入变量宝珠或独特彩虹刻面（同穿戴者同元素系唯一）' },
  W06: { title: '清空镶孔', costRule: clearSocketsWarning },
  W07_GEM: { title: '六色宝石一键合并与 3 合 1 升阶', costRule: '支持一键向上级联（默认每色预留 2 颗普通/无瑕宝石供符文升阶）或单步确定性 3 合 1' },
  W07_RUNE: { title: '符文向上合成', costRule: '低阶 3 合 1、中阶 3 合 1 + 无瑕宝石、高阶 2 合 1 + 完美宝石 + 奥术粉尘，100% 确定性合成' },
  W08: { title: '装备底材阶梯晋升（普通→扩展→精华）', costRule: '普通→扩展耗 250 金币 + 索尔(R09) + 完美宝石；扩展→精华耗 600 金币 + 乌姆(R17) + 完美宝石' },
  W09: { title: '瓦尔腐化（不可撤销）', costRule: corruptionWarning },
  W10: { title: '装备拆解与铁匠底材铺', costRule: '拆解装备回收金币与奥术粉尘；或在下方铁匠铺直购灰白符语底材' },
  W11: { title: '咒印直铸 · 防御池', costRule: '空词位直铸 T3~T1 防御词缀（权重 55/35/10，固定 10 潜能 + 2×金币/粉尘 + 2 碎块 + 2×渊瘴凝粹）' },
  W11_DEFENSE: { title: '咒印直铸 · 防御池', costRule: '空词位直铸 T3~T1 防御词缀（权重 55/35/10，固定 10 潜能 + 2×金币/粉尘 + 2 碎块 + 2×渊瘴凝粹）' },
  W11_MASTERY: { title: '咒印直铸 · 专精池', costRule: '空词位直铸 T3~T1 专精循环词缀（权重 55/35/10，固定 10 潜能 + 2×金币/粉尘 + 2 碎块 + 1×冥河咒印）' },
};

const WORKSHOP_RISK_CHECKBOX_IDS_V44 = [
  'chkV44WsConfirmIrreversibleRisk',
  'chkV41WsConfirmDestroySocketed',
  'chkV41WsConfirmDisableRisk',
] as const;

let _wsVendorSpec = 'v41_base_15_throw_axe_norm:2';
let _wsTargetSockets = 2;
let _lastRenderedWsTab = '';
let _lastRenderedAltarItemUid = '';
let _wsRwFilter: RunewordFilterTabV44 = 'all';
let _wsBatchGemColor: 'all' | GemColorV41 = 'all';
let _activeAltarPreviewToken = '';
let _wsActiveRunewordId = '';
let _wsDefeatGemElement: ElementV4 | null = null;
let _wsJewelRarityFilter: JewelRarityFilterV48 = 'all';
let _wsJewelStatFilter: JewelStatTagV48 = 'all';
let _wsJewelOnlyLocked = false;
let _wsJewelSearchKw = '';
let _wsJewelSortMode: JewelSortModeV49 = 'default';
let _wsJewelPage = 0;
let _wsJewelPrevFilterSortKey = '';
let _wsSelectedJewelUid = '';
let _wsJewelClearedNoticeZh = '';
let _wsExpandedGroupKey = '';
let _wsJewelMemberPage = 0;
let _wsFocusedJewelUid = '';
let _wsJewelImeComposingV49 = false;

export interface AltarUiContextSnapshotV44 {
  readonly workshopTab: string;
  readonly craftMode: string;
  readonly targetItemUid: string;
  readonly affixOrGemParam: string;
  readonly runeOrJewelParam: string;
  readonly targetSockets: number;
  readonly activeRunewordId: string;
  readonly defeatGemElement: ElementV4 | null;
  readonly workshopScrollTop?: number;
  readonly recipeScrollTop?: number;
}

export function exportAltarUiSnapshotV44(): AltarUiContextSnapshotV44 {
  const targetSel = typeof document !== 'undefined' ? (document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null) : null;
  const craftSel = typeof document !== 'undefined' ? (document.getElementById('selV41WsCraftId') as HTMLSelectElement | null) : null;
  const affSel = typeof document !== 'undefined' ? (document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null) : null;
  const runeSel = typeof document !== 'undefined' ? (document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null) : null;
  return {
    workshopTab: String(Game.workshopTab || 'runeword'),
    craftMode: String(craftSel?.value || NAV_TAB_TO_DEFAULT_CRAFT[Game.workshopTab || 'runeword'] || 'W05_RUNE'),
    targetItemUid: String(targetSel?.value || workshopHost.PerpetualDuskV41?.focusedWorkshopItemUid || ''),
    affixOrGemParam: String(affSel?.value || ''),
    runeOrJewelParam: String(runeSel?.value || ''),
    targetSockets: _wsTargetSockets,
    activeRunewordId: _wsActiveRunewordId,
    defeatGemElement: _wsDefeatGemElement,
    workshopScrollTop: Number(typeof document !== 'undefined' ? document.getElementById('view-workshop')?.scrollTop || 0 : 0),
    recipeScrollTop: Number(typeof document !== 'undefined' ? document.getElementById('v41WsRecipeCatalogBox')?.scrollTop || 0 : 0),
  };
}

let _lastWorkshopQuoteSignature = '';
let _wsCommitInFlightV47 = false;

export function restoreAltarUiSnapshotV44(snap: AltarUiContextSnapshotV44): void {
  const v41 = getActiveV41LiveSession();
  Game.workshopTab = snap.workshopTab as any;
  _wsTargetSockets = snap.targetSockets || 2;
  _wsActiveRunewordId = snap.activeRunewordId || '';
  _wsDefeatGemElement = snap.defeatGemElement ?? null;
  const itemStillExists = Boolean(
    !snap.targetItemUid || (v41 && locateWorkshopItemV41(v41.getSession(), snap.targetItemUid, FORMAL_CATALOG_V41).found),
  );
  const safeUid = itemStillExists ? (snap.targetItemUid || '') : '';
  if (snap.craftMode === 'W05_JEWEL') {
    _wsSelectedJewelUid = snap.runeOrJewelParam.startsWith('jewel:') ? snap.runeOrJewelParam.slice(6) : '';
  }
  const g = workshopHost;
  if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = safeUid;
  resetAllWorkshopRiskConfirmationsDom();
  switchMainTab('workshop');
  if (typeof document !== 'undefined') {
    const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
    if (craftSel && snap.craftMode) craftSel.value = snap.craftMode;
    const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
    if (targetSel) targetSel.value = safeUid;
  }
  if (v41) {
    renderV41MainWorkshopBench(v41);
    if (typeof document !== 'undefined') {
      const affSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
      if (affSel && snap.affixOrGemParam && Array.from(affSel.options).some((o) => o.value === snap.affixOrGemParam)) {
        affSel.value = snap.affixOrGemParam;
      }
      const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
      if (runeSel && snap.runeOrJewelParam && Array.from(runeSel.options).some((o) => o.value === snap.runeOrJewelParam)) {
        runeSel.value = snap.runeOrJewelParam;
      }
      resetAllWorkshopRiskConfirmationsDom();
      renderV41QuotePreviewDom(v41);
      const wsRoot = document.getElementById('view-workshop');
      if (wsRoot && (snap.workshopScrollTop ?? 0) > 0) wsRoot.scrollTop = snap.workshopScrollTop!;
      const recBox = document.getElementById('v41WsRecipeCatalogBox');
      if (recBox && (snap.recipeScrollTop ?? 0) > 0) recBox.scrollTop = snap.recipeScrollTop!;
      if (!itemStillExists && snap.targetItemUid) {
        const banner = document.getElementById('v41WsCommitResultBanner');
        if (banner) {
          renderSafeHtml(banner, `<span data-v47-stale-item-fallback="1" class="text-amber-200">ℹ 原置入装备已拆解或移走，已安全退回祭坛配方总览，未自动选中其他装备。</span>`);
        }
        showToast('原置入装备已拆解或移走，已返回安全列表。', 'info');
      }
    }
  }
}

export function openAltarW11ForItemV47(
  itemUid: string,
  pool: 'defense' | 'mastery' = 'defense',
  preferredAffixId?: string | null,
): void {
  const v41 = getActiveV41LiveSession();
  _wsDefeatGemElement = null;
  _wsActiveRunewordId = '';
  Game.workshopTab = 'fp';
  switchMainTab('workshop');
  if (!v41 || typeof document === 'undefined') return;
  const craftMode = pool === 'mastery' ? 'W11_MASTERY' : 'W11_DEFENSE';
  const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
  if (craftSel) craftSel.value = craftMode;
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  const g = workshopHost;
  if (itemUid) {
    if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = itemUid;
    if (targetSel) targetSel.value = itemUid;
  }
  resetAllWorkshopRiskConfirmationsDom();
  renderV41MainWorkshopBench(v41);
  if (preferredAffixId) {
    const affSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
    if (affSel && Array.from(affSel.options).some((o) => o.value === preferredAffixId)) {
      affSel.value = preferredAffixId;
      renderV41MainWorkshopBench(v41);
    }
  }
}

export function openAltarW11DefensePrepV46(preferredItemUid?: string | null, preferredAffixId?: string | null): void {
  const v41 = getActiveV41LiveSession();
  const bestUid = preferredItemUid || (v41 ? findBestW11DefenseCandidateItemUidV46(v41) : '');
  openAltarW11ForItemV47(bestUid, 'defense', preferredAffixId);
}

export function openAltarDefeatGemPrepV44(element: ElementV4): void {
  const v41 = getActiveV41LiveSession();
  _wsDefeatGemElement = element;
  _wsActiveRunewordId = '';
  Game.workshopTab = 'runeword';
  switchMainTab('workshop');
  if (!v41 || typeof document === 'undefined') return;
  const plan = evaluateDefeatGemRemediationPlanV44({
    session: v41.getSession(),
    beforeSnap: v41.getCompiledLoadout(),
    element,
    catalog: FORMAL_CATALOG_V41,
  });
  const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
  if (craftSel) craftSel.value = 'W05_GEM';
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  const g = workshopHost;
  if (plan.bestOption) {
    if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = plan.bestOption.itemUid;
    if (targetSel) targetSel.value = plan.bestOption.itemUid;
  }
  resetAllWorkshopRiskConfirmationsDom();
  renderV41MainWorkshopBench(v41);
  if (plan.bestOption) {
    const gemSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
    if (gemSel) gemSel.value = plan.bestOption.gemId;
    renderV41QuotePreviewDom(v41);
  }
}

export function openAltarRunewordRecipeModeV44(runewordId: string): void {
  const v41 = getActiveV41LiveSession();
  _wsDefeatGemElement = null;
  _wsActiveRunewordId = runewordId;
  Game.workshopTab = 'runeword';
  switchMainTab('workshop');
  if (!v41 || typeof document === 'undefined') return;
  const rep = evaluateRunewordReadinessV44(v41.getSession(), FORMAL_CATALOG_V41);
  const entry = rep.entries.find((e) => e.runeword.runewordId === runewordId);
  const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  const g = workshopHost;
  if (entry?.recommendedBase) {
    if (craftSel) craftSel.value = 'W05_RUNE';
    if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = entry.recommendedBase.itemUid;
    if (targetSel) targetSel.value = entry.recommendedBase.itemUid;
    resetAllWorkshopRiskConfirmationsDom();
    renderV41MainWorkshopBench(v41);
    const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
    if (runeSel && entry.nextRuneToInsert) runeSel.value = entry.nextRuneToInsert;
    renderV41QuotePreviewDom(v41);
  } else {
    if (targetSel) targetSel.value = '';
    if (craftSel) craftSel.value = 'W05_RUNE';
    _wsRwFilter = 'all';
    resetAllWorkshopRiskConfirmationsDom();
    renderV41MainWorkshopBench(v41);
  }
}

export function getActiveAltarRunewordIdV44(): string {
  return _wsActiveRunewordId;
}

export function getActiveAltarPreviewTokenV44(): string {
  return _activeAltarPreviewToken;
}

function resetAllWorkshopRiskConfirmationsDom(): void {
  if (typeof document === 'undefined') return;
  for (const id of WORKSHOP_RISK_CHECKBOX_IDS_V44) {
    const chk = document.getElementById(id) as HTMLInputElement | null;
    if (chk) chk.checked = false;
  }
}

function resetWorkshopJewelFiltersV49(): void {
  _wsJewelRarityFilter = 'all';
  _wsJewelStatFilter = 'all';
  _wsJewelOnlyLocked = false;
  _wsJewelSearchKw = '';
  _wsJewelSortMode = 'default';
  _wsJewelPage = 0;
  _wsJewelPrevFilterSortKey = '';
  _wsExpandedGroupKey = '';
  _wsJewelMemberPage = 0;
}

export function focusAltarSocketJewelUidV48(jewelUid: string): void {
  resetWorkshopJewelFiltersV49();
  _wsFocusedJewelUid = jewelUid;
  _wsSelectedJewelUid = jewelUid;
  _wsJewelClearedNoticeZh = '';
  _wsExpandedGroupKey = '';
  closeJewelConfirmModalV49(false);
  Game.workshopTab = 'runeword';
  if (typeof document !== 'undefined') {
    const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
    if (craftSel) craftSel.value = 'W05_JEWEL';
  }
}

export function resetAltarWorkbenchUiStateV44(): void {
  _wsRwFilter = 'all';
  _wsBatchGemColor = 'all';
  _activeAltarPreviewToken = '';
  _lastWorkshopQuoteSignature = '';
  _lastRenderedAltarItemUid = '';
  _wsActiveRunewordId = '';
  _wsDefeatGemElement = null;
  resetWorkshopJewelFiltersV49();
  _wsSelectedJewelUid = '';
  _wsJewelClearedNoticeZh = '';
  _wsExpandedGroupKey = '';
  _wsFocusedJewelUid = '';
  _wsJewelImeComposingV49 = false;
  closeJewelConfirmModalV49(false);
  resetAllWorkshopRiskConfirmationsDom();
}

function syncLeftNavHighlight(): void {
  WorkshopWorkspace.syncNavigationUI();
  const curTab = Game.workshopTab || 'runeword';
  const catByTab: Record<string, string> = {
    runeword: 'forge', cube_socket: 'forge', fp: 'forge', caster_craft: 'forge', relic_creation: 'forge',
    corrupt: 'ritual', gamble: 'trade', pandemonium: 'endgame', atlas_embed: 'endgame',
  };
  const activeCat = catByTab[curTab] ?? 'forge';
  document.querySelectorAll<HTMLElement>('[data-ws-cat]').forEach((b) => {
    const on = b.getAttribute('data-ws-cat') === activeCat;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.setAttribute('data-ws-cat-active', on ? '1' : '0');
  });
  document.querySelectorAll<HTMLElement>('[data-ws-group]').forEach((g) => {
    const on = g.getAttribute('data-ws-group') === activeCat;
    g.setAttribute('data-ws-cat-active', on ? '1' : '0');
  });
  document.querySelectorAll<HTMLElement>('[data-ws]').forEach((b) => {
    const on = b.getAttribute('data-ws') === curTab;
    b.setAttribute('data-ws-active', on ? '1' : '0');
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute?.('aria-current');
  });
}

function readAltarDomParams(v41: V41LiveSession) {
  const sess = v41.getSession();
  const itemUid = (document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null)?.value || '';
  const mode = (document.getElementById('selV41WsCraftId') as HTMLSelectElement | null)?.value || 'W05_RUNE';
  const paramA = (document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null)?.value || '';
  const paramB = (document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null)?.value || 'R01';
  const confirmDisableRisk = Boolean((document.getElementById('chkV41WsConfirmDisableRisk') as HTMLInputElement | null)?.checked);
  const confirmDestroySocketed = Boolean((document.getElementById('chkV41WsConfirmDestroySocketed') as HTMLInputElement | null)?.checked);
  const confirmCrimsonHazard = Boolean((document.getElementById('chkV44WsConfirmIrreversibleRisk') as HTMLInputElement | null)?.checked);

  const gemId: GemIdV41 = paramA.startsWith('gem_') ? (paramA as GemIdV41) : 'gem_ruby_g1';
  const gemColor: GemColorV41 = (gemId.split('_')[1] as GemColorV41 | undefined) ?? 'ruby';
  const affixId = /^v4\d_aff_/.test(paramA) ? paramA : 'v41_aff_core_max_life';
  const runeId: RuneIdV41 = paramB.startsWith('R') ? (paramB as RuneIdV41) : 'R01';
  const jewelUid = paramB.startsWith('jewel:') ? paramB.slice('jewel:'.length) : '';

  return {
    sess, itemUid, mode, gemId, gemColor, affixId, runeId, jewelUid,
    confirmDisableRisk, confirmDestroySocketed, confirmCrimsonHazard,
  };
}

export function buildMainWorkshopIntentFromDom(v41: V41LiveSession): IntentV41 | null {
  const p = readAltarDomParams(v41);
  let craft: WorkshopCraftSpecV41;
  if (p.mode === 'W01') craft = { craftId: 'W01', itemUid: p.itemUid, affixId: p.affixId };
  else if (p.mode === 'W02') craft = { craftId: 'W02', itemUid: p.itemUid };
  else if (p.mode === 'W03') craft = { craftId: 'W03', itemUid: p.itemUid, gemColor: p.gemColor };
  else if (p.mode === 'W04') craft = { craftId: 'W04', itemUid: p.itemUid, mode: 'deterministic_target', targetSockets: _wsTargetSockets };
  else if (p.mode === 'W05_GEM') craft = { craftId: 'W05', itemUid: p.itemUid, insert: { kind: 'gem', gemId: p.gemId } };
  else if (p.mode === 'W05_RUNE') craft = { craftId: 'W05', itemUid: p.itemUid, insert: { kind: 'rune', runeId: p.runeId } };
  else if (p.mode === 'W05_JEWEL') craft = { craftId: 'W05', itemUid: p.itemUid, insert: { kind: 'jewel', jewelUid: p.jewelUid } };
  else if (p.mode === 'W06') craft = { craftId: 'W06', itemUid: p.itemUid };
  else if (p.mode === 'W07_GEM') craft = { craftId: 'W07', material: { kind: 'gem', gemId: p.gemId } };
  else if (p.mode === 'W07_RUNE') craft = { craftId: 'W07', material: { kind: 'rune', outputRuneId: p.runeId === 'R01' ? 'R02' : p.runeId } };
  else if (p.mode === 'W08') craft = { craftId: 'W08', itemUid: p.itemUid, gemColor: p.gemColor };
  else if (p.mode === 'W09') craft = { craftId: 'W09', itemUid: p.itemUid };
  else if (p.mode === 'W11' || p.mode === 'W11_DEFENSE' || p.mode === 'W11_MASTERY') {
    craft = {
      craftId: 'W11',
      itemUid: p.itemUid,
      pool: p.mode === 'W11_MASTERY' ? 'mastery' : 'defense',
      affixId: p.affixId,
      ...(_activeAltarPreviewToken ? { previewToken: _activeAltarPreviewToken } : {}),
    };
  }
  else craft = { craftId: 'W10', itemUids: p.itemUid ? [p.itemUid] : [], confirmDestroySocketed: p.confirmDestroySocketed };

  return {
    kind: 'workshop_craft_v41',
    expectedRev: p.sess.rev,
    craft,
    confirmDisableRisk: p.confirmDisableRisk,
  };
}

function collectAllCraftableItems(v41: V41LiveSession): { uid: string; tag: string; it: EquipmentInstanceV41 }[] {
  const sess = v41.getSession();
  const list: { uid: string; tag: string; it: EquipmentInstanceV41 }[] = [];
  for (const s of HERO_EQUIP_SLOTS_V41) {
    if (sess.equippedBySlot[s]) list.push({ uid: sess.equippedBySlot[s]!.itemUid, tag: `已穿戴:${HERO_SLOT_LABELS_ZH_V41[s]}`, it: sess.equippedBySlot[s]! });
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    if (sess.mercEquippedBySlot[ms]) list.push({ uid: sess.mercEquippedBySlot[ms]!.itemUid, tag: MERC_SLOT_LABELS_ZH_V41[ms], it: sess.mercEquippedBySlot[ms]! });
  }
  for (const it of sess.inventory) list.push({ uid: it.itemUid, tag: '随身背包', it });
  for (const it of sess.stash ?? []) list.push({ uid: it.itemUid, tag: '共享仓库', it });
  return list;
}

function buildW10VendorAndSalvageHtml(v41: V41LiveSession): { html: string; vendorOpts: string } {
  const sess = v41.getSession();
  const vendorOpts = ALL_90_ITEM_BASES_V41.filter((b) => b.maxSockets >= 2 || b.tier === 'normal')
    .map((b) => {
      const openSoc = Math.min(2, b.maxSockets);
      const val = `${b.baseId}:${openSoc}`;
      const handTag = formatBaseHandednessTagZhV43(b, true);
      const handPart = handTag ? `${handTag} · ` : '';
      return `<option value="${escHtmlV41(val)}">${escHtmlV41(b.label)} (${handPart}${openSoc}孔 · 需Lv.${b.reqLevel} · ${b.vendorBuyGold}金币)</option>`;
    })
    .join('');
  const unlockedCnt = sess.inventory.filter((x) => !x.locked && x.sockets.every((s) => s.kind === 'empty')).length;
  const html = `<div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5 text-xs">
    <div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] space-y-2">
      <div class="font-bold text-amber-200">⚒ 铁匠铺 99 底材直购（购入后自动选为祭坛目标装备）</div>
      <div class="flex flex-wrap items-center gap-2">
        <select id="selV41VendorBase" aria-label="祭坛铁匠铺底材直购" class="flex-1 min-w-[180px] px-2 py-1.5 rounded bg-[#0b0907] border border-[#4a3c2a] text-amber-100">${vendorOpts}</select>
        <button id="btnV41BuyVendorBase" type="button" class="px-3 py-1.5 ruin-btn-ember font-bold">购买底材</button>
      </div>
    </div>
    <div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="font-bold text-rose-200">♻ 背包未锁定无镶嵌装备批量拆解</div>
        <div data-v41-ws-salvage-desc="1" class="text-[11px] text-[#a89880]">当前可安全拆解 ${unlockedCnt} 件（自动保护已锁定与已穿戴装备）</div>
      </div>
      <button id="btnV41WsBatchSalvageUnlocked" type="button" ${unlockedCnt === 0 ? 'disabled' : ''} class="px-3 py-1.5 ruin-btn text-rose-200 disabled:opacity-35">一键批量拆解 (${unlockedCnt})</button>
    </div>
  </div>`;
  return { html, vendorOpts };
}

function renderDynamicSubBench(v41: V41LiveSession, selectedItem: EquipmentInstanceV41 | null, mode: string): void {
  const subBox = document.getElementById('v41WsDynamicSubBench');
  if (!subBox) return;
  const sess = v41.getSession();
  const w = sess.wallet;
  const base = selectedItem ? FORMAL_CATALOG_V41.getBaseById(selectedItem.baseId) : null;

  if (Game.workshopTab === 'pandemonium') {
    const used = sess.relicSatchel.equippedRelics.reduce((a, r) => a + r.size, 0);
    const sunderOpts = renderOwnedRelicOptionsV41(v41);
    const canEquip = Boolean(sess.wallet.relics?.some((r) => r.reqLevel <= sess.build.level));
    const titleText = `🧿 终局破免契石祭礼 · 当前圣物匣容量 ${used} / ${sess.relicSatchel.unlockedCapacity} 格`;
    const existingQuickSel = subBox.querySelector('#selV41WsQuickRelic') as HTMLSelectElement | null;
    if (subBox.getAttribute('data-ws-submode-mounted') === 'pandemonium' && existingQuickSel) {
      const hdrEl = subBox.querySelector('[data-ws-pandemonium-hdr]');
      if (hdrEl) hdrEl.textContent = titleText;
      syncSelectOptionsPreservingOpenV43(existingQuickSel, sunderOpts);
      const btnEl = subBox.querySelector('#btnV41WsQuickEquipRelic') as HTMLButtonElement | null;
      if (btnEl) btnEl.disabled = !canEquip;
      return;
    }
    subBox.setAttribute('data-ws-submode-mounted', 'pandemonium');
    renderSafeHtml(subBox, `<div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] space-y-2 text-xs">
      <div data-ws-pandemonium-hdr="1" class="font-bold text-amber-200">${titleText}</div>
      <div class="flex flex-wrap items-center gap-2">
        <select id="selV41WsQuickRelic" class="flex-1 min-w-[200px] px-2 py-1.5 rounded bg-[#0b0907] border border-[#4a3c2a] text-amber-100">${sunderOpts}</select>
        <button id="btnV41WsQuickEquipRelic" type="button" ${canEquip ? '' : 'disabled'} class="px-3 py-1.5 ruin-btn-ember font-bold">佩挂已持有圣物</button>
      </div>
    </div>`);
    const mountedQuickSel = subBox.querySelector('#selV41WsQuickRelic') as HTMLSelectElement | null;
    if (mountedQuickSel) Object.assign(mountedQuickSel, { _v43OptsHtml: sunderOpts });
    return;
  }

  if ((mode === 'W10' || Game.workshopTab === 'gamble') && Game.activeTab !== 'inventory') {
    const invCur = document.getElementById('invCurrenciesDetailBox');
    if (invCur && invCur.getAttribute('data-v41-currencies-mounted') === '1') {
      invCur.setAttribute('data-v41-currencies-mounted', '0');
      invCur.replaceChildren();
    }
    const matrixHtml = selectedItem
      ? renderAltarStateAItemCraftMatrixHtmlV44({ v41, item: selectedItem, activeCraftMode: mode })
      : '';
    const { html: vendorHtml, vendorOpts } = buildW10VendorAndSalvageHtml(v41);
    const unlockedCnt = sess.inventory.filter((x) => !x.locked && x.sockets.every((st) => st.kind === 'empty')).length;
    const existingVendorSel = subBox.querySelector('#selV41VendorBase') as HTMLSelectElement | null;
    if (subBox.getAttribute('data-ws-submode-mounted') === 'W10' && existingVendorSel) {
      const mSlot = subBox.querySelector<HTMLElement>('[data-v44-w10-matrix-slot]');
      if (mSlot) renderSafeHtmlIfChanged(mSlot, matrixHtml);
      syncSelectOptionsPreservingOpenV43(existingVendorSel, vendorOpts, _wsVendorSpec);
      const cntDesc = subBox.querySelector('[data-v41-ws-salvage-desc]');
      if (cntDesc) cntDesc.textContent = `当前可安全拆解 ${unlockedCnt} 件（自动保护已锁定与已穿戴装备）`;
      const salvBtn = subBox.querySelector('#btnV41WsBatchSalvageUnlocked') as HTMLButtonElement | null;
      if (salvBtn) {
        salvBtn.disabled = unlockedCnt === 0;
        salvBtn.textContent = `一键批量拆解 (${unlockedCnt})`;
      }
      return;
    }
    subBox.setAttribute('data-ws-submode-mounted', 'W10');
    renderSafeHtml(subBox, `<div class="space-y-3"><div data-v44-w10-matrix-slot="1">${matrixHtml}</div>${vendorHtml}</div>`);
    const mountedSel = subBox.querySelector('#selV41VendorBase') as HTMLSelectElement | null;
    if (mountedSel) {
      Object.assign(mountedSel, { _v43OptsHtml: vendorOpts });
      if (_wsVendorSpec && Array.from(mountedSel.options).some((o) => o.value === _wsVendorSpec)) {
        mountedSel.value = _wsVendorSpec;
      }
    }
    return;
  }

  subBox.removeAttribute('data-ws-submode-mounted');

  if (!selectedItem) {
    renderSafeHtml(subBox, renderAltarStateBOverviewHtmlV44({
      v41,
      activeFilter: _wsRwFilter,
      selectedGemColor: _wsBatchGemColor,
    }));
    return;
  }

  const matrixHtml = renderAltarStateAItemCraftMatrixHtmlV44({
    v41,
    item: selectedItem,
    activeCraftMode: mode,
  });

  if (mode === 'W07_GEM' || mode === 'W07_RUNE') {
    const gemBar = renderGemBatchCombineToolbarHtmlV44(w, 'ws', _wsBatchGemColor);
    renderSafeHtml(subBox, `<div class="space-y-3">${gemBar}${matrixHtml}</div>`);
    return;
  }

  if (mode === 'W05_RUNE' || mode === 'W06') {
    const rws = findCompatibleRunewordsForBaseV44(selectedItem, FORMAL_CATALOG_V41);
    const rwCards = rws
      .map((rw) => {
        const isTargeted = _wsActiveRunewordId === rw.runewordId;
        const filledLen = selectedItem ? selectedItem.sockets.filter((s) => s.kind === 'rune').length : 0;
        const nextRid = rw.sequence[filledLen] ?? rw.sequence[0];
        const seqBadges = rw.sequence
          .map((rid, idx) => {
            const done = idx < filledLen;
            const isNext = idx === filledLen;
            const have = (w.runes[rid] ?? 0) > 0;
            const cls = done
              ? 'bg-emerald-950/85 border-emerald-400 text-emerald-200 font-bold'
              : isNext
                ? 'bg-amber-900/85 border-amber-400 text-amber-100 font-bold'
                : have
                  ? 'bg-amber-950/70 border-amber-500/70 text-amber-200 font-semibold'
                  : 'bg-stone-900 border-stone-700 text-stone-400';
            return `<button type="button" data-v41-pick-rune="${rid}" class="px-1.5 py-0.5 rounded text-[11px] border inline-flex items-center gap-1 ${cls}">${renderV41InlineMiniIconHtml(getV41RuneIconUri(rid), 'w-3.5 h-3.5')}${done ? '✓' : isNext ? '▶' : ''}${rid}(×${w.runes[rid] ?? 0})</button>`;
          })
          .join('<span class="text-stone-500 mx-0.5">→</span>');
        const sampleLines = formatPayloadLinesZhV41(rw.buildPayload((rw.rollableRange.min + rw.rollableRange.max) / 2)).slice(0, 3).join(' · ');
        return `<div class="p-2 rounded bg-[#14100d] border ${isTargeted ? 'border-amber-400 bg-[#221910]' : 'border-[#3a2f22]'} space-y-1 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-1">
            <span class="font-bold text-amber-300">符语【${escHtmlV41(rw.label)}】(${rw.sequence.length}孔 · 需Lv.${rw.reqLevel})</span>
            <button type="button" data-v44-select-rw-recipe="${escHtmlV41(rw.runewordId)}" data-v44-select-rw-next="${escHtmlV41(nextRid)}" class="px-2 py-0.5 ${isTargeted ? 'ruin-btn-ember' : 'ruin-btn'} text-[11px] pd-touch-chip">${isTargeted ? '● 正在制作' : '锁定此配方'}</button>
          </div>
          <div class="flex flex-wrap items-center gap-0.5">${seqBadges}</div>
          <div class="text-[11px] text-[#cbb894]">${escHtmlV41(sampleLines)}</div>
        </div>`;
      })
      .join('');
    renderSafeHtml(subBox, `<div class="space-y-3">
      ${matrixHtml}
      <div class="space-y-2">
        <div class="text-xs font-bold text-amber-200">◆ 当前底材精确匹配符文之语（已按实际孔数与已嵌前缀过滤）</div>
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">${rwCards || '<div class="text-xs text-stone-400">当前装备孔数、品质或已嵌序列暂无匹配的符文之语配方。</div>'}</div>
      </div>
    </div>`);
    return;
  }

  if (mode === 'W04') {
    const curS = selectedItem.sockets.length;
    const maxS = base?.maxSockets ?? 4;
    const btns = [1, 2, 3, 4]
      .filter((k) => k > curS && k <= maxS)
      .map(
        (k) => `<button type="button" data-v41-ws-soc-cnt="${k}" class="px-2.5 py-1 rounded border text-xs ${_wsTargetSockets === k ? 'bg-amber-900 border-amber-400 text-amber-100 font-bold' : 'bg-[#14100d] border-[#4a3c2a] text-[#cbb894]'}">开启至 ${k} 孔</button>`,
      )
      .join('');
    renderSafeHtml(subBox, `<div class="space-y-3">
      ${matrixHtml}
      <div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="text-[#d6c4a5]">目标孔数选择（灰白底材上限 ${maxS} 孔，暗金/绿套上限 2 孔，亮金/橙装上限 3 孔）：</span>
        <div class="flex items-center gap-1.5">${btns}</div>
      </div>
    </div>`);
    return;
  }

  if (mode === 'W05_JEWEL') {
    const proj = projectJewelBoxCachedV49('ws', buildV41HeroSessionKeyV49(v41), w.jewels, {
      rarity: _wsJewelRarityFilter,
      statTag: _wsJewelStatFilter,
      onlyLocked: _wsJewelOnlyLocked,
      keyword: _wsJewelSearchKw,
      sortMode: _wsJewelSortMode,
      page: _wsJewelPage,
      prevFilterSortKey: _wsJewelPrevFilterSortKey,
    });
    _wsJewelPage = proj.page;
    _wsJewelPrevFilterSortKey = proj.filterSortKey;

    const selectedJewel = _wsSelectedJewelUid && proj.matchedUidSet.has(_wsSelectedJewelUid)
      ? (w.jewels.find((j) => j.jewelUid === _wsSelectedJewelUid) ?? null)
      : null;

    const equippedFacetFamilies = facetFamiliesForTargetV48(
      selectedItem, Object.values(sess.equippedBySlot), Object.values(sess.mercEquippedBySlot),
    );
    const pickerHtml = renderWorkshopJewelPickerHtmlV49({
      proj,
      selectedJewel,
      clearedNoticeZh: _wsJewelClearedNoticeZh,
      rarityFilter: _wsJewelRarityFilter,
      statFilter: _wsJewelStatFilter,
      onlyLocked: _wsJewelOnlyLocked,
      keyword: _wsJewelSearchKw,
      sortMode: _wsJewelSortMode,
      expandedGroupKey: _wsExpandedGroupKey,
      memberPage: _wsJewelMemberPage,
      equippedFacetFamilies,
    });
    const activeInp = document.activeElement as HTMLInputElement | null;
    const preserveSearchFocus = Boolean(activeInp && activeInp.id === 'inpWsJewelSearch');
    const caretStart = preserveSearchFocus ? activeInp!.selectionStart : null;
    const caretEnd = preserveSearchFocus ? activeInp!.selectionEnd : null;
    renderSafeHtml(subBox, `<div class="space-y-3">${matrixHtml}${pickerHtml}</div>`);
    if (preserveSearchFocus && !_wsJewelImeComposingV49) {
      const nextInp = document.getElementById('inpWsJewelSearch') as HTMLInputElement | null;
      if (nextInp) {
        nextInp.focus();
        try {
          if (caretStart !== null && caretEnd !== null) nextInp.setSelectionRange(caretStart, caretEnd);
        } catch {
          // ignore search input without setSelectionRange support
        }
      }
    }
    return;
  }

  if (mode === 'W11' || mode === 'W11_DEFENSE' || mode === 'W11_MASTERY') {
    const curAffId = (document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null)?.value || '';
    renderSafeHtml(subBox, renderAltarW11DualPoolSubBenchHtmlV46({
      v41,
      selectedItem,
      activePool: mode === 'W11_MASTERY' ? 'mastery' : 'defense',
      selectedAffixId: curAffId,
      matrixHtml,
    }));
    return;
  }

  renderSafeHtml(subBox, matrixHtml);
}

export function renderV41QuotePreviewDom(v41Opt?: V41LiveSession | null): void {
  const v41 = v41Opt ?? getActiveV41LiveSession();
  if (!v41 || !document.getElementById('v41WsPreviewDiffBox')) return;
  applyWorkshopPreview(readWorkshopQuote(v41));
}

function readWorkshopQuote(v41: V41LiveSession) {
  const p = readAltarDomParams(v41);
  const quote = evaluateStaticAltarQuoteV44({
    session: p.sess,
    craftMode: p.mode,
    itemUid: p.itemUid,
    affixId: p.affixId,
    gemId: p.gemId,
    gemColor: p.gemColor,
    runeId: p.runeId,
    jewelUid: p.jewelUid,
    targetSockets: _wsTargetSockets,
    confirmDestroySocketed: p.confirmDestroySocketed,
    catalog: FORMAL_CATALOG_V41,
  });
  let disableRiskSlotsZh: string | null = null;
  let disableRiskCode: string | null = null;
  if (quote.ok && p.mode === 'W08') {
    const intent = buildMainWorkshopIntentFromDom(v41);
    if (intent) {
      const dry = v41.dryRunIntent(intent);
      if (!dry.ok && dry.requiresRiskConfirmation) {
        disableRiskSlotsZh = dry.newlyDisabledSlots?.map((s) => HERO_SLOT_LABELS_ZH_V41[s] ?? s).join('、') ?? '';
        disableRiskCode = dry.riskCode ?? 'UPGRADE_WILL_DISABLE_EQUIPPED_ITEM';
      }
    }
  }
  const { sess } = p;
  const target = p.itemUid && !p.mode.startsWith('W07_')
    ? locateWorkshopItemV41(sess, p.itemUid, FORMAL_CATALOG_V41).found : null;
  const jewel = p.mode === 'W05_JEWEL' ? sess.wallet.jewels.find(j => j.jewelUid === p.jewelUid) : null;
  // 挂机结算会更新提交令牌；只比较实际报价、角色及参与锻造的物品。
  const signature = JSON.stringify([
    sess.accountId, sess.domain, sess.slotId, sess.heroMeta.createdLogicalMs,
    target?.item, target?.location.container, jewel, { ...quote, previewToken: undefined },
    p.mode, p.affixId, p.gemId, p.runeId, _wsTargetSockets, p.confirmDestroySocketed,
    disableRiskSlotsZh, disableRiskCode,
  ]);
  return { p, quote, signature, disableRiskSlotsZh, disableRiskCode };
}

function applyWorkshopPreview({ p, quote, signature, disableRiskSlotsZh, disableRiskCode }: ReturnType<typeof readWorkshopQuote>): void {
  const box = document.getElementById('v41WsPreviewDiffBox');
  if (!box) return;
  _activeAltarPreviewToken = '';

  const crimsonPanel = document.getElementById('wsCrimsonRiskConfirmPanel');
  const crimsonTxt = document.getElementById('txtV44WsCrimsonWorstCase');
  const showCrimson = quote.requiresCrimsonConfirm && p.mode !== 'W10' && Boolean(p.itemUid);
  if (crimsonPanel) crimsonPanel.classList.toggle('hidden', !showCrimson);
  if (crimsonTxt && quote.worstCaseDisclosureZh) crimsonTxt.textContent = quote.worstCaseDisclosureZh;

  const crimsonGateBlocked = showCrimson && !p.confirmCrimsonHazard;
  const html = renderStaticAltarQuoteBoxHtmlV44({
    quote,
    disableRiskSlotsZh,
    disableRiskCode,
    crimsonGateBlocked,
  });

  if (tryApplyAltarQuoteWithTokenGuardV44(box, quote, quote.previewToken, html)) {
    _activeAltarPreviewToken = quote.previewToken;
    _lastWorkshopQuoteSignature = signature;
  }
  const commitBtn = document.getElementById('btnV41WsCommitCraft') as HTMLButtonElement | null;
  if (commitBtn) {
    commitBtn.setAttribute('data-preview-token', quote.previewToken);
    commitBtn.disabled = !quote.ok || Boolean(disableRiskCode) || crimsonGateBlocked;
  }
}

export function renderV41MainWorkshopBench(v41Opt?: V41LiveSession | null): boolean {
  const v41 = v41Opt ?? getActiveV41LiveSession();
  if (!v41 || typeof document === 'undefined') return false;

  syncLeftNavHighlight();
  const isAtlas = Game.workshopTab === 'atlas_embed';
  document.getElementById('workshopContentArea')?.classList.toggle('hidden', isAtlas);
  document.getElementById('view-gambit')?.classList.toggle('hidden', !isAtlas);
  if (isAtlas) {
    _lastRenderedWsTab = 'atlas_embed';
    renderGambitAndAtlasView();
    return true;
  }
  const isEndgame = Game.workshopTab === 'pandemonium';
  document.getElementById('v41WorkshopCraftBench')?.classList.toggle('hidden', isEndgame);
  document.getElementById('v42EndgameWorkbench')?.classList.toggle('hidden', !isEndgame);
  if (isEndgame) {
    _lastRenderedWsTab = 'pandemonium';
    renderEndgameWorkbenchV42();
    renderDynamicSubBench(v41, null, 'W06');
    return true;
  }

  const sess = v41.getSession();
  const w = sess.wallet;
  const runeTot = Object.values(w.runes).reduce((a, b) => a + b, 0);
  const gemTot = Object.values(w.gems).reduce((a, b) => a + b, 0);

  const badge = document.getElementById('v41WsWalletQuickBadge');
  if (badge) {
    badge.textContent =
      `金币 ${w.gold} · 奥术粉尘 ${w.arcaneDust} · 铁匠碎块 ${w.forgeShards} · 世界石余烬 ${w.worldstoneEmbers}` +
      ` · 渊瘴凝粹 ${w.miasmaEssence ?? 0} · 冥河咒印 ${w.stygianSigil ?? 0}` +
      ` · 符文 ${runeTot} · 宝石 ${gemTot} · 宝珠 ${w.jewels.length}`;
  }

  const allItems = collectAllCraftableItems(v41);
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  const g = workshopHost;
  const focusedUid = g.PerpetualDuskV41?.focusedWorkshopItemUid || '';
  if (targetSel) {
    const prev = focusedUid || targetSel.value;
    const emptyOpt = '<option value="">— 未置入目标装备（总览 42 符语完成度 &amp; 宝石符文就绪卡） —</option>';
    const itemOpts = allItems
      .map((x) => `<option value="${escHtmlV41(x.uid)}">[${escHtmlV41(x.tag)}] ${escHtmlV41(formatEquipmentDisplayNameV41(x.it, FORMAL_CATALOG_V41))}</option>`)
      .join('');
    syncSelectOptionsPreservingOpenV43(targetSel, emptyOpt + itemOpts, prev, Boolean(focusedUid));
    if (focusedUid && allItems.some((x) => x.uid === focusedUid)) {
      if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = '';
    }
  }

  const selectedUid = targetSel?.value || '';
  if (Boolean(focusedUid) || selectedUid !== _lastRenderedAltarItemUid) {
    resetAllWorkshopRiskConfirmationsDom();
    _lastRenderedAltarItemUid = selectedUid;
  }
  const selectedItem = allItems.find((x) => x.uid === selectedUid)?.it ?? null;
  const selectedBase = selectedItem ? FORMAL_CATALOG_V41.getBaseById(selectedItem.baseId) : null;

  const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
  let curTab = Game.workshopTab || 'runeword';
  let mode = craftSel?.value || NAV_TAB_TO_DEFAULT_CRAFT[curTab] || 'W05_RUNE';
  if (mode === 'W11') {
    mode = 'W11_DEFENSE';
    if (craftSel) craftSel.value = mode;
  }
  const mappedTabFromMode = CRAFT_MODE_TO_NAV_TAB[mode];
  if (mappedTabFromMode && curTab !== 'pandemonium' && curTab !== 'atlas_embed' && mappedTabFromMode !== curTab) {
    if (curTab !== _lastRenderedWsTab && NAV_TAB_TO_DEFAULT_CRAFT[curTab]) {
      mode = NAV_TAB_TO_DEFAULT_CRAFT[curTab];
      if (craftSel) craftSel.value = mode;
      syncLeftNavHighlight();
    } else {
      curTab = mappedTabFromMode;
      Game.workshopTab = curTab;
      syncLeftNavHighlight();
    }
  }
  _lastRenderedWsTab = curTab;
  const tabSubModes = NAV_TAB_SUB_MODES[curTab];

  const subModeBar = document.getElementById('v41WsSubModeBar');
  if (subModeBar) {
    if (tabSubModes && tabSubModes.length > 1) {
      subModeBar.classList.remove('hidden');
      renderSafeHtmlIfChanged(subModeBar, tabSubModes
        .map(
          (sm) => `<button type="button" role="tab" aria-selected="${sm.mode === mode ? 'true' : 'false'}" data-ws-submode="${sm.mode}" data-ws-seg-active="${sm.mode === mode ? '1' : '0'}" class="pd-ws-seg-btn">${escHtmlV41(sm.label)}</button>`,
        )
        .join(''));
    } else {
      subModeBar.classList.add('hidden');
      subModeBar.replaceChildren();
    }
  }

  const needTargetItem = mode !== 'W07_GEM' && mode !== 'W07_RUNE';
  const isW11Mode = mode === 'W11_DEFENSE' || mode === 'W11_MASTERY' || mode === 'W11';
  const needAffixOrGem = mode === 'W01' || isW11Mode || mode === 'W03' || mode === 'W05_GEM' || mode === 'W07_GEM' || mode === 'W08';
  const needRuneOrJewel = mode === 'W05_RUNE' || mode === 'W07_RUNE';
  document.getElementById('wsParamWrapTargetItem')?.classList.toggle('hidden', !needTargetItem);
  document.getElementById('wsParamWrapAffixOrGem')?.classList.toggle('hidden', !needAffixOrGem);
  document.getElementById('wsParamWrapRuneOrJewel')?.classList.toggle('hidden', !needRuneOrJewel);
  document.getElementById('wsRiskWrapDisable')?.classList.toggle('hidden', mode !== 'W08');
  document.getElementById('wsRiskWrapDestroySocketed')?.classList.toggle('hidden', mode !== 'W10');
  const lblA = document.getElementById('lblV41WsAffixOrGemParam');
  if (lblA) lblA.textContent = mode === 'W11_DEFENSE' ? '选择防御池空位直铸词缀（2×渊瘴凝粹）' : mode === 'W11_MASTERY' ? '选择专精池空位直铸词缀（1×冥河咒印）' : mode === 'W01' ? '选择要附加或升阶的适配词缀' : mode === 'W03' || mode === 'W08' ? '选择完美宝石色系' : '选择六色宝石';
  const lblB = document.getElementById('lblV41WsRuneOrJewelParam');
  if (lblB) lblB.textContent = mode === 'W05_JEWEL' ? '选择待镶嵌的宝珠' : mode === 'W07_RUNE' ? '选择要合成的目标符文' : '选择要镶嵌的符文';

  const guide = CRAFT_MODE_GUIDES_ZH[mode] ?? CRAFT_MODE_GUIDES_ZH.W05_RUNE;
  const guideTitle = document.getElementById('v41WsActiveCraftTitle');
  if (guideTitle) guideTitle.textContent = guide.title;
  const guideRule = document.getElementById('v41WsActiveCraftRule');
  if (guideRule) guideRule.textContent = guide.costRule;

  const affGemSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
  if (affGemSel) {
    const prev = affGemSel.value;
    let nextAffGemOpts = '';
    if (mode === 'W01') {
      const compatAffixes = selectedBase
        ? ALL_64_AFFIX_FAMILIES_V41.filter((a) => a.allowedCategories.includes(selectedBase.category))
        : ALL_64_AFFIX_FAMILIES_V41;
      nextAffGemOpts = compatAffixes.length === 0
        ? '<option value="">当前底材无可用词缀</option>'
        : compatAffixes.map((a) => `<option value="${escHtmlV41(a.affixId)}">${escHtmlV41(a.label)}（${a.goldCraftCost}金币 / ${a.dustCraftCost}粉尘）</option>`).join('');
    } else if (isW11Mode) {
      const pool = mode === 'W11_MASTERY' ? 'mastery' : 'defense';
      const ids = selectedBase ? listCompatibleW11PoolAffixesV46(selectedBase.category, pool) : getW11PoolAffixIdsV46(pool);
      const specialZh = pool === 'defense' ? '2×渊瘴凝粹' : '1×冥河咒印';
      const fams = ids.map((id) => getAffixFamilyByIdV41(id)).filter((f): f is NonNullable<typeof f> => Boolean(f));
      nextAffGemOpts = fams.length === 0
        ? '<option value="">当前底材在该直铸池无可用词缀</option>'
        : fams.map((a) => `<option value="${escHtmlV41(a.affixId)}">${escHtmlV41(a.label)}（${a.goldCraftCost * 2}金 / ${a.dustCraftCost * 2}尘 / 10FP / ${specialZh}）</option>`).join('');
    } else {
      const filteredGems = mode === 'W03' || mode === 'W08'
        ? ALL_24_GEMS_V41.filter((gm) => gm.grade === 4)
        : ALL_24_GEMS_V41;
      nextAffGemOpts = filteredGems
        .map((gm) => `<option value="${escHtmlV41(gm.gemId)}">${escHtmlV41(gm.label)}（库存×${w.gems[gm.gemId] ?? 0}）</option>`)
        .join('');
    }
    syncSelectOptionsPreservingOpenV43(affGemSel, nextAffGemOpts, prev);
  }

  const runeJewelSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
  if (runeJewelSel) {
    const prev = runeJewelSel.value;
    let nextRuneJewelOpts = '';
    let preferredVal = prev;
    let forceSelect = false;
    if (mode === 'W05_JEWEL') {
      if (_wsFocusedJewelUid) {
        const fullProj = projectJewelBoxCachedV49('ws', buildV41HeroSessionKeyV49(v41), w.jewels, {
          rarity: _wsJewelRarityFilter,
          statTag: _wsJewelStatFilter,
          onlyLocked: _wsJewelOnlyLocked,
          keyword: _wsJewelSearchKw,
          sortMode: _wsJewelSortMode,
          page: 0,
          prevFilterSortKey: '',
        });
        const loc = locateJewelInProjectionV49(fullProj, _wsFocusedJewelUid);
        if (loc) {
          _wsSelectedJewelUid = _wsFocusedJewelUid;
          _wsJewelPage = loc.page;
          _wsJewelPrevFilterSortKey = fullProj.filterSortKey;
          if (loc.group.count > 1) {
            _wsExpandedGroupKey = loc.group.groupKey;
            _wsJewelMemberPage = loc.memberPage;
          }
          _wsJewelClearedNoticeZh = '';
        } else {
          _wsSelectedJewelUid = '';
          _wsJewelClearedNoticeZh = '原指定宝珠已不在材料匣内，请重新选择一枚待镶嵌宝珠。';
        }
        _wsFocusedJewelUid = '';
      } else if (!_wsSelectedJewelUid && prev.startsWith('jewel:')) {
        _wsSelectedJewelUid = prev.slice(6);
      }

      const checkProj = projectJewelBoxCachedV49('ws', buildV41HeroSessionKeyV49(v41), w.jewels, {
        rarity: _wsJewelRarityFilter,
        statTag: _wsJewelStatFilter,
        onlyLocked: _wsJewelOnlyLocked,
        keyword: _wsJewelSearchKw,
        sortMode: _wsJewelSortMode,
        page: _wsJewelPage,
        prevFilterSortKey: _wsJewelPrevFilterSortKey,
      });
      _wsJewelPage = checkProj.page;
      _wsJewelPrevFilterSortKey = checkProj.filterSortKey;

      if (_wsSelectedJewelUid && !checkProj.matchedUidSet.has(_wsSelectedJewelUid)) {
        const stillInWallet = w.jewels.some((j) => j.jewelUid === _wsSelectedJewelUid);
        _wsSelectedJewelUid = '';
        _wsJewelClearedNoticeZh = stillInWallet
          ? '当前筛选条件已排除原选宝珠，已清除选择，请重新点选或重置筛选。'
          : '原选宝珠已镶嵌或移出材料匣，请在下方重新点选一枚宝珠。';
      }
      const validSel = _wsSelectedJewelUid ? w.jewels.find((j) => j.jewelUid === _wsSelectedJewelUid) : undefined;
      if (validSel) {
        const val = `jewel:${validSel.jewelUid}`;
        nextRuneJewelOpts = `<option value="${escHtmlV41(val)}">${escHtmlV41(validSel.label)} (Lv.${validSel.reqLevel})</option>`;
        preferredVal = val;
      } else {
        _wsSelectedJewelUid = '';
        nextRuneJewelOpts = '<option value="">— 未选定待镶嵌宝珠 —</option>';
        preferredVal = '';
      }
      forceSelect = true;
    } else if (mode === 'W07_RUNE') {
      nextRuneJewelOpts = ALL_24_RUNES_V41.filter((r) => V41_RUNE_UPGRADE_RECIPES.some((x) => x.outputRuneId === r.runeId))
        .map((r) => {
          const rec = V41_RUNE_UPGRADE_RECIPES.find((x) => x.outputRuneId === r.runeId)!;
          return `<option value="${escHtmlV41(r.runeId)}">${escHtmlV41(r.label)}（需 ${rec.inputRuneCount}×${rec.inputRuneId} · 现持×${w.runes[rec.inputRuneId] ?? 0}）</option>`;
        })
        .join('');
    } else {
      nextRuneJewelOpts = ALL_24_RUNES_V41.map(
        (r) => `<option value="${escHtmlV41(r.runeId)}">${escHtmlV41(r.label)}（库存×${w.runes[r.runeId] ?? 0}）</option>`,
      ).join('');
    }
    syncSelectOptionsPreservingOpenV43(runeJewelSel, nextRuneJewelOpts, preferredVal, forceSelect);
  }

  const cardBox = document.getElementById('v41WsSelectedItemCard');
  if (cardBox) {
    renderSafeHtmlIfChanged(cardBox, selectedItem
      ? renderFullItemTooltipHtmlV41(selectedItem, v41.getCompiledLoadout().activeSetCounts, getItemWearDiagnosticV41(v41, selectedItem))
      : `<div class="py-4 px-2 text-left text-xs text-[#cbb894] space-y-1.5">
          <div class="font-bold text-amber-200">◆ 祭坛总览态 · 未置入单件装备</div>
          <div>· 下方已展开 <strong>42 符文之语配方完成度</strong> 与 <strong>六色宝石一键合并 / 符文升阶就绪卡</strong>。</div>
          <div>· 在右侧下拉框选定装备、从行囊点击「送往祭坛锻造」、或点击下方「现在可做」配方的「开始制作」按钮，即可切入单装备工艺矩阵。</div>
        </div>`);
  }

  // UI-02: Defeat Gem Remediation Guided Banner
  const gemPrepBanner = document.getElementById('v44AltarDefeatGemBanner');
  if (gemPrepBanner) {
    if (_wsDefeatGemElement) {
      const plan = evaluateDefeatGemRemediationPlanV44({
        session: sess,
        beforeSnap: v41.getCompiledLoadout(),
        element: _wsDefeatGemElement,
        catalog: FORMAL_CATALOG_V41,
      });
      const elZh = ELEM_ZH_V44[_wsDefeatGemElement];
      const optsHtml = plan.openSocketOptions.length > 0
        ? plan.openSocketOptions.slice(0, 4).map((o) => {
            const isSel = selectedUid === o.itemUid && (document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null)?.value === o.gemId;
            return `<button type="button" data-v44-altar-pick-gem-opt="${escHtmlV41(o.itemUid)}" data-v44-altar-pick-gem-id="${escHtmlV41(o.gemId)}" class="px-2.5 py-1.5 rounded border text-left text-[11px] pd-touch-chip ${isSel ? 'border-sky-400 bg-sky-950/60 text-sky-100 font-bold' : 'border-[#3a2f22] bg-[#14100d] text-[#d8c7a8]'}">
              ${escHtmlV41(o.slotLabelZh)}【${escHtmlV41(o.itemLabelZh)}】(${o.openSocketCount}空孔) · 嵌 ${escHtmlV41(o.gemLabelZh)}(×${o.gemOwnedCount}) → ${o.beforeEffectiveResPct}%→${o.afterEffectiveResPct}% (+${o.projectedGainPct}%)
            </button>`;
          }).join('')
        : plan.punchableEquippedItems.length > 0
          ? `<div class="space-y-1.5">
              <div class="text-amber-200">当前在身装备均无空孔，可先为以下穿戴装备开启镶孔后再镶嵌宝石：</div>
              <div class="flex flex-wrap gap-1.5">${plan.punchableEquippedItems.slice(0, 4).map((p) => `<button type="button" data-v44-altar-punch-for-gem="${escHtmlV41(p.itemUid)}" class="px-2.5 py-1 ruin-btn-ember text-[11px] font-semibold pd-touch-chip">为 ${escHtmlV41(p.slotLabelZh)}【${escHtmlV41(p.itemLabelZh)}】开启镶孔 →</button>`).join('')}</div>
            </div>`
          : `<div class="text-amber-200">当前在身装备暂无可用空孔，也未检测到足够库存的对应宝石（建议先在「宝石符文合成」整理或去行囊筛选抗性装备）。</div>`;
      gemPrepBanner.classList.remove('hidden');
      renderSafeHtmlIfChanged(gemPrepBanner, `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-bold text-sky-200">💎 战败整备 · 补充${escHtmlV41(elZh)}${plan.element === 'phys' ? '护甲防线' : '抗性'}（当前 ${plan.status.effectivePct}% / ${plan.status.capPct}%）</div>
            <div class="text-[11px] text-[#cbb894]">推荐宝石：<strong>${escHtmlV41(plan.recommendedGemLabelZh)}</strong>（当前库存 ×${plan.recommendedGemOwnedCount}） · 选定下方装备与宝石后点击「执行祭坛锻造」即可完成镶嵌</div>
          </div>
          <button type="button" data-v44-close-altar-gem-prep="1" class="px-2.5 py-1 ruin-btn text-[11px] pd-touch-chip">退出宝石整备</button>
        </div>
        <div class="flex flex-wrap gap-1.5">${optsHtml}</div>
      `);
    } else {
      gemPrepBanner.classList.add('hidden');
      gemPrepBanner.replaceChildren();
    }
  }

  // UI-07: Runeword Recipe Continuous Crafting Mode Banner
  const rwModeBanner = document.getElementById('v44AltarRunewordModeBanner');
  if (rwModeBanner) {
    const rwProgress = mode === 'W05_RUNE' && selectedItem
      ? evaluateActiveRunewordProgressV44({
          session: sess,
          item: selectedItem,
          targetRunewordId: _wsActiveRunewordId || null,
          catalog: FORMAL_CATALOG_V41,
        })
      : null;
    if (rwProgress) {
      _wsActiveRunewordId = rwProgress.runeword.runewordId;
      const curRuneSel = (document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null)?.value || '';
      const wrongOrder = Boolean(rwProgress.nextRuneId && curRuneSel && curRuneSel !== rwProgress.nextRuneId);
      const rwGoalId = `runeword:${rwProgress.runeword.runewordId}`;
      const rwPinned = isGoalPinnedV44(rwGoalId);
      const stepHtml = rwProgress.steps.map((st) => {
        const cls = st.state === 'socketed'
          ? 'bg-emerald-950/85 border-emerald-400 text-emerald-200 font-bold'
          : st.state === 'next'
            ? 'bg-amber-900/90 border-amber-400 text-amber-100 font-bold'
            : 'bg-stone-900 border-stone-700 text-stone-400';
        const icon = st.state === 'socketed' ? '✓' : st.state === 'next' ? '▶' : '○';
        return `<span class="px-2 py-0.5 rounded border text-[11px] mono-num ${cls}">${icon} ${st.runeId}${st.state === 'socketed' ? '(已嵌)' : `(×${st.ownedCount})`}</span>`;
      }).join('<span class="text-stone-500 mx-0.5">→</span>');
      rwModeBanner.classList.remove('hidden');
      renderSafeHtmlIfChanged(rwModeBanner, `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-bold text-amber-200">📜 正在制作：符文之语【${escHtmlV41(rwProgress.runeword.label)}】 · 进度 ${rwProgress.filledCount} / ${rwProgress.totalSockets}</div>
            <div class="text-[11px] text-[#cbb894]">底材：${escHtmlV41(rwProgress.baseLabelZh)} · 下一枚：<strong>${escHtmlV41(rwProgress.nextRuneId ?? '已完成')}</strong>（库存 ×${rwProgress.nextRuneOwnedCount}）</div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-v44-pin-rw-goal="${escHtmlV41(rwProgress.runeword.runewordId)}" data-v44-pin-rw-label="${escHtmlV41(rwProgress.runeword.label)}" class="px-2 py-0.5 ruin-btn text-[11px] text-amber-200 pd-touch-chip">${rwPinned ? '📌 已追踪' : '📌 追踪符语'}</button>
            <button type="button" data-v44-exit-rw-mode="1" class="px-2 py-0.5 ruin-btn text-[11px] pd-touch-chip">退出配方模式</button>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1">${stepHtml}</div>
        ${wrongOrder && rwProgress.nextRuneId ? `<div data-v44-rw-order-warn="1" class="px-2 py-1 rounded bg-rose-950/80 border border-rose-500/80 text-rose-200 font-semibold flex flex-wrap items-center justify-between gap-2">
          <span>⚠ 符文顺序警告：下一枚应为 ${escHtmlV41(rwProgress.nextRuneId)}，当前选中的 ${escHtmlV41(curRuneSel)} 将破坏【${escHtmlV41(rwProgress.runeword.label)}】序列！</span>
          <button type="button" data-v41-pick-rune="${escHtmlV41(rwProgress.nextRuneId)}" class="px-2 py-0.5 ruin-btn-ember text-[11px] font-bold">切回 ${escHtmlV41(rwProgress.nextRuneId)}</button>
        </div>` : ''}
        ${rwProgress.nextRuneId && rwProgress.nextRuneOwnedCount === 0 ? `<div class="text-[11px] text-amber-300">⚠ 当前缺少 ${escHtmlV41(rwProgress.nextRuneId)}，可在「宝石符文合成」页将低阶符文升阶获取，或点击上方「📌 追踪符语」持续关注掉落。</div>` : ''}
      `);
    } else {
      rwModeBanner.classList.add('hidden');
      rwModeBanner.replaceChildren();
    }
  }

  renderDynamicSubBench(v41, selectedItem, mode);
  renderV41QuotePreviewDom(v41);
  return true;
}

export function bindV41MainWorkshopEvents(): void {
  if (typeof document === 'undefined') return;
  const sec = document.getElementById('view-workshop');
  if (!sec || (sec as any)._v41MainWsBound) return;
  (sec as any)._v41MainWsBound = true;

  const drainWorkshopWritesBeforeCommit = async (v41: V41LiveSession) => {
    for (let step = 0; step < 8 && (hasPendingV41SettlementsV4() || v41.hasPendingWrites()); step += 1) {
      if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
      if (v41.hasPendingWrites()) await v41.waitForPendingWrites();
    }
  };

  const refreshAllViews = (v41: V41LiveSession) => {
    projectV41LoadoutToHostGameV4(v41);
    renderV41MainInventoryWorkspace(v41);
    renderV41MainWorkshopBench(v41);
    renderV41AllPanelsDom();
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
  };

  sec.addEventListener(
    'click',
    async (ev) => {
      const v41 = getActiveV41LiveSession();
      if (!v41) return;
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const wsJewelRarityBtn = target.closest('[data-v48-ws-jewel-rarity]') as HTMLElement | null;
      if (wsJewelRarityBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsJewelRarityFilter = (wsJewelRarityBtn.getAttribute('data-v48-ws-jewel-rarity') || 'all') as JewelRarityFilterV48;
        _wsJewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
        return;
      }

      const wsJewelStatBtn = target.closest('[data-v49-ws-jewel-stat]') as HTMLElement | null;
      if (wsJewelStatBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsJewelStatFilter = (wsJewelStatBtn.getAttribute('data-v49-ws-jewel-stat') || 'all') as JewelStatTagV48;
        _wsJewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
        return;
      }

      if (target.closest('[data-v49-reset-jewel-filters="ws"]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        resetWorkshopJewelFiltersV49();
        _wsJewelClearedNoticeZh = '';
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
        return;
      }

      const wsJewelPageBtn = target.closest('[data-v49-jewel-page]') as HTMLElement | null;
      if (wsJewelPageBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const [scope, rawPage] = (wsJewelPageBtn.getAttribute('data-v49-jewel-page') || '').split(':');
        if (scope === 'ws') {
          _wsJewelPage = Math.max(0, Number(rawPage) || 0);
          renderV41MainWorkshopBench(v41);
        }
        return;
      }

      const wsToggleGroupBtn = target.closest('[data-v49-ws-toggle-group]') as HTMLElement | null;
      if (wsToggleGroupBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const gKey = wsToggleGroupBtn.getAttribute('data-v49-ws-toggle-group') || '';
        _wsExpandedGroupKey = _wsExpandedGroupKey === gKey ? '' : gKey;
        _wsJewelMemberPage = 0;
        renderV41MainWorkshopBench(v41);
        return;
      }

      const wsMemberPageBtn = target.closest('[data-v49-ws-member-page]') as HTMLElement | null;
      if (wsMemberPageBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsJewelMemberPage = Math.max(0, Number(wsMemberPageBtn.getAttribute('data-v49-ws-member-page')) || 0);
        renderV41MainWorkshopBench(v41);
        return;
      }

      const wsPickJewelBtn = target.closest('[data-v48-ws-pick-jewel]') as HTMLElement | null;
      if (wsPickJewelBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = wsPickJewelBtn.getAttribute('data-v48-ws-pick-jewel') || '';
        _wsSelectedJewelUid = uid;
        _wsJewelClearedNoticeZh = '';
        const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
        if (runeSel) runeSel.value = uid ? `jewel:${uid}` : '';
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
        return;
      }

      const wsToggleJewelLock = target.closest('[data-v48-ws-toggle-jewel-lock]') as HTMLElement | null;
      if (wsToggleJewelLock) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = wsToggleJewelLock.getAttribute('data-v48-ws-toggle-jewel-lock') || '';
        const locked = wsToggleJewelLock.getAttribute('data-v48-lock-target') === '1';
        closeJewelConfirmModalV49(false);
        if (hasPendingV41SettlementsV4() || v41.hasPendingWrites()) await drainWorkshopWritesBeforeCommit(v41);
        const res = await v41.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: v41.getSession().rev, jewelUids: [uid], locked });
        _wsSelectedJewelUid = uid;
        showToast(res.ok ? (locked ? '🔒 已锁定该宝珠' : '🔓 已解锁该宝珠') : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
        refreshAllViews(v41);
        return;
      }

      const wsReforgeJewel = target.closest('[data-v48-ws-reforge-jewel]') as HTMLElement | null;
      if (wsReforgeJewel) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = wsReforgeJewel.getAttribute('data-v48-ws-reforge-jewel') || '';
        const sess = v41.getSession();
        const targetJewel = sess.wallet.jewels.find((j) => j.jewelUid === uid);
        if (!targetJewel || targetJewel.locked || targetJewel.rarity !== 'rare') return;
        const getWsFilterKey = () => buildJewelFilterOnlyKeyV49({
          rarity: _wsJewelRarityFilter,
          statTag: _wsJewelStatFilter,
          onlyLocked: _wsJewelOnlyLocked,
          keyword: _wsJewelSearchKw,
        });
        openJewelConfirmModalV49({
          snapshot: createJewelConfirmSnapshotV49({
            opKind: 'reroll_rare',
            origin: 'workshop',
            heroKey: buildV41HeroSessionKeyV49(v41),
            heroNameZh: sess.heroMeta.heroName,
            filterOnlyKey: getWsFilterKey(),
            walletJewels: sess.wallet.jewels,
            orderedTargets: [targetJewel],
          }),
          triggerEl: wsReforgeJewel,
          getCurrentFilterOnlyKey: getWsFilterKey,
          onCommitted: (_uids, keptUid) => {
            if (keptUid) _wsSelectedJewelUid = keptUid;
            refreshAllViews(v41);
          },
          onInvalidated: () => refreshAllViews(v41),
        });
        return;
      }

      const rwFilterBtn = target.closest('[data-v44-rw-filter]') as HTMLElement | null;
      if (rwFilterBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsRwFilter = (rwFilterBtn.getAttribute('data-v44-rw-filter') || 'all') as RunewordFilterTabV44;
        renderV41MainWorkshopBench(v41);
        return;
      }

      if (target.closest('[data-v44-ws-clear-target]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
        if (targetSel) targetSel.value = '';
        _wsActiveRunewordId = '';
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      if (target.closest('[data-v44-close-altar-gem-prep]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsDefeatGemElement = null;
        renderV41MainWorkshopBench(v41);
        return;
      }

      const pickGemOpt = target.closest('[data-v44-altar-pick-gem-opt]') as HTMLElement | null;
      if (pickGemOpt) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = pickGemOpt.getAttribute('data-v44-altar-pick-gem-opt') || '';
        const gid = pickGemOpt.getAttribute('data-v44-altar-pick-gem-id') || '';
        Game.workshopTab = 'runeword';
        const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (targetSel) targetSel.value = uid;
        if (craftSel) craftSel.value = 'W05_GEM';
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        const gemSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
        if (gemSel && gid) gemSel.value = gid;
        renderV41QuotePreviewDom(v41);
        return;
      }

      const punchForGem = target.closest('[data-v44-altar-punch-for-gem]') as HTMLElement | null;
      if (punchForGem) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = punchForGem.getAttribute('data-v44-altar-punch-for-gem') || '';
        _wsTargetSockets = 1;
        Game.workshopTab = 'cube_socket';
        const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (targetSel) targetSel.value = uid;
        if (craftSel) craftSel.value = 'W04';
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      if (target.closest('[data-v44-exit-rw-mode]')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsActiveRunewordId = '';
        renderV41MainWorkshopBench(v41);
        return;
      }

      const selRwRecipe = target.closest('[data-v44-select-rw-recipe]') as HTMLElement | null;
      if (selRwRecipe) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsActiveRunewordId = selRwRecipe.getAttribute('data-v44-select-rw-recipe') || '';
        const nextR = selRwRecipe.getAttribute('data-v44-select-rw-next') || '';
        renderV41MainWorkshopBench(v41);
        const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
        if (runeSel && nextR) runeSel.value = nextR;
        renderV41QuotePreviewDom(v41);
        return;
      }

      const pinRwBtn = target.closest('[data-v44-pin-rw-goal]') as HTMLElement | null;
      if (pinRwBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const rwId = pinRwBtn.getAttribute('data-v44-pin-rw-goal') || '';
        const rwLbl = pinRwBtn.getAttribute('data-v44-pin-rw-label') || rwId;
        if (rwId) togglePinGoalV44({ id: `runeword:${rwId}`, kind: 'runeword', runewordId: rwId, labelZh: rwLbl });
        renderV41MainWorkshopBench(v41);
        return;
      }

      const loadRwBtn = target.closest('[data-v44-load-rw-base]') as HTMLElement | null;
      if (loadRwBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = loadRwBtn.getAttribute('data-v44-load-rw-base') || '';
        const rid = loadRwBtn.getAttribute('data-v44-load-rw-rune') || 'R01';
        const rwId = loadRwBtn.getAttribute('data-v44-load-rw-id') || '';
        _wsActiveRunewordId = rwId;
        _wsDefeatGemElement = null;
        Game.workshopTab = 'runeword';
        const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (targetSel) targetSel.value = uid;
        if (craftSel) craftSel.value = 'W05_RUNE';
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
        if (runeSel) runeSel.value = rid;
        renderV41MainWorkshopBench(v41);
        return;
      }

      const punchRwBtn = target.closest('[data-v44-punch-rw-base]') as HTMLElement | null;
      if (punchRwBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const uid = punchRwBtn.getAttribute('data-v44-punch-rw-base') || '';
        const rwId = punchRwBtn.getAttribute('data-v44-load-rw-id') || '';
        _wsActiveRunewordId = rwId;
        _wsTargetSockets = Math.max(1, Math.min(4, Number(punchRwBtn.getAttribute('data-v44-punch-sockets')) || 2));
        Game.workshopTab = 'cube_socket';
        const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (targetSel) targetSel.value = uid;
        if (craftSel) craftSel.value = 'W04';
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      const pickCraftBtn = target.closest('[data-v44-pick-craft]') as HTMLElement | null;
      if (pickCraftBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const nextMode = pickCraftBtn.getAttribute('data-v44-pick-craft') || 'W05_RUNE';
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (craftSel) craftSel.value = nextMode;
        const mappedTab = CRAFT_MODE_TO_NAV_TAB[nextMode];
        if (mappedTab) Game.workshopTab = mappedTab;
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      const batchGemBtn = target.closest('[data-v44-batch-gems-mode]') as HTMLElement | null;
      if (batchGemBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const mode = (batchGemBtn.getAttribute('data-v44-batch-gems-mode') || 'keep_2_for_runes') as GemBatchCombineModeV44;
        await executeAtomicBatchCombineGemsUiV44({ v41, mode, selectedColor: _wsBatchGemColor });
        refreshAllViews(v41);
        return;
      }

      const batchRuneBtn = target.closest('[data-v44-batch-runes]') as HTMLElement | null;
      if (batchRuneBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        await executeAtomicBatchCombineRunesUiV44({ v41, reserveEach: 2 });
        refreshAllViews(v41);
        return;
      }

      const quickRuneBtn = target.closest('[data-v44-ws-quick-rune]') as HTMLElement | null;
      if (quickRuneBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (hasPendingV41SettlementsV4() || v41.hasPendingWrites()) await drainWorkshopWritesBeforeCommit(v41);
        const outputRuneId = (quickRuneBtn.getAttribute('data-v44-ws-quick-rune') || 'R02') as RuneIdV41;
        const res = await v41.commitIntent({
          kind: 'workshop_craft_v41',
          expectedRev: v41.getSession().rev,
          craft: { craftId: 'W07', material: { kind: 'rune', outputRuneId } },
        });
        showToast(res.ok ? `✓ 已合成 1×${outputRuneId}！` : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
        refreshAllViews(v41);
        return;
      }

      const catBtn = target.closest('[data-ws-cat]') as HTMLElement | null;
      if (catBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const cid = catBtn.getAttribute('data-ws-cat') || 'forge';
        const grp = document.getElementById(`wsNavGroup_${cid}`);
        const firstVisBtn = grp ? Array.from(grp.querySelectorAll<HTMLElement>('[data-ws]')).find((b) => !b.classList.contains('hidden')) : null;
        const firstTab = firstVisBtn?.getAttribute('data-ws') || (cid === 'ritual' ? 'corrupt' : cid === 'trade' ? 'gamble' : cid === 'endgame' ? 'pandemonium' : 'runeword');
        Game.workshopTab = firstTab;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        const defMode = NAV_TAB_TO_DEFAULT_CRAFT[firstTab];
        if (craftSel && defMode) craftSel.value = defMode;
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      const tabBtn = target.closest('[data-ws]') as HTMLElement | null;
      if (tabBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const ws = tabBtn.getAttribute('data-ws') || 'runeword';
        Game.workshopTab = ws;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        const defMode = NAV_TAB_TO_DEFAULT_CRAFT[ws];
        if (craftSel && defMode) craftSel.value = defMode;
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      const subModeBtn = target.closest('[data-ws-submode]') as HTMLElement | null;
      if (subModeBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const nextMode = subModeBtn.getAttribute('data-ws-submode') || 'W05_RUNE';
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (craftSel) craftSel.value = nextMode;
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        return;
      }

      const pickRune = target.closest('[data-v41-pick-rune]') as HTMLElement | null;
      if (pickRune) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const rid = pickRune.getAttribute('data-v41-pick-rune') || 'R01';
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
        if (craftSel) craftSel.value = 'W05_RUNE';
        if (runeSel) runeSel.value = rid;
              resetAllWorkshopRiskConfirmationsDom();
        renderV41QuotePreviewDom(v41);
        return;
      }

      const socCntBtn = target.closest('[data-v41-ws-soc-cnt]') as HTMLElement | null;
      if (socCntBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsTargetSockets = Math.max(1, Math.min(4, Number(socCntBtn.getAttribute('data-v41-ws-soc-cnt')) || 2));
        renderV41MainWorkshopBench(v41);
        return;
      }

      if (target.closest('#btnV41BuyVendorBase')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (hasPendingV41SettlementsV4() || v41.hasPendingWrites()) await drainWorkshopWritesBeforeCommit(v41);
        const raw = (sec.querySelector('#selV41VendorBase') as HTMLSelectElement | null)?.value || _wsVendorSpec;
        _wsVendorSpec = raw;
        const [baseId, socStr] = raw.split(':');
        const res = await v41.commitIntent({
          kind: 'buy_vendor_base_v41',
          expectedRev: v41.getSession().rev,
          baseId,
          guaranteedOpenSockets: Number(socStr) || 0,
        });
        if (res.ok) {
          const newest = v41.getSession().inventory[v41.getSession().inventory.length - 1];
          const g = workshopHost;
          if (newest && g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = newest.itemUid;
          resetAllWorkshopRiskConfirmationsDom();
          showToast('已购入灰白底材并载入祭坛目标槽！', 'gold');
        } else {
          showToast(`底材购买失败: ${translateV41ErrorCodeZh(res.errorCode)}`, 'warn');
        }
        refreshAllViews(v41);
        return;
      }

      if (target.closest('#btnV41WsBatchSalvageUnlocked')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (_wsCommitInFlightV47) return;
        _wsCommitInFlightV47 = true;
        try {
          if (hasPendingV41SettlementsV4() || v41.hasPendingWrites()) await drainWorkshopWritesBeforeCommit(v41);
          const uids = v41
            .getSession()
            .inventory.filter((x) => !x.locked && x.sockets.every((s) => s.kind === 'empty'))
            .map((x) => x.itemUid);
          if (uids.length > 0) {
            const res = await v41.commitIntent({
              kind: 'workshop_craft_v41',
              expectedRev: v41.getSession().rev,
              craft: { craftId: 'W10', itemUids: uids, confirmDestroySocketed: false },
            });
            if (res.ok) showToast(`已拆解 ${uids.length} 件装备并回收金币与奥术粉尘！`, 'gold');
          }
          refreshAllViews(v41);
        } finally {
          _wsCommitInFlightV47 = false;
        }
        return;
      }

      if (target.closest('#btnV41WsQuickEquipRelic')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (_wsCommitInFlightV47) return;
        _wsCommitInFlightV47 = true;
        try {
          if (hasPendingV41SettlementsV4() || v41.hasPendingWrites()) await drainWorkshopWritesBeforeCommit(v41);
          const sess = v41.getSession();
          const relicUid = (document.getElementById('selV41WsQuickRelic') as HTMLSelectElement | null)?.value ?? '';
          const res = await v41.commitIntent({ kind: 'equip_relic', expectedRev: sess.rev, relicUid });
          showToast(res.ok ? '已佩挂至圣物匣！' : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
          refreshAllViews(v41);
        } finally {
          _wsCommitInFlightV47 = false;
        }
        return;
      }

      if (target.closest('#btnV41WsPreviewQuote')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        renderV41QuotePreviewDom(v41);
        return;
      }

      if (target.closest('#btnV41WsCommitCraft')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (_wsCommitInFlightV47) return;
        _wsCommitInFlightV47 = true;
        try {
        if (hasPendingV41SettlementsV4() || v41.hasPendingWrites()) await drainWorkshopWritesBeforeCommit(v41);

        const preview = readWorkshopQuote(v41);
        const { p: liveParams, quote: liveQuote } = preview;
        const banner = document.getElementById('v41WsCommitResultBanner');

        if (liveQuote.requiresCrimsonConfirm && liveParams.mode !== 'W10' && !liveParams.confirmCrimsonHazard) {
          applyWorkshopPreview(preview);
          if (banner) {
            renderSafeHtml(banner, `⚠ 锻造未执行：${escHtmlV41(translateV41ErrorCodeZh('CRIMSON_CONFIRM_REQUIRED'))}（原装备与材料未发生任何变动）。<span class="hidden" aria-hidden="true">CRIMSON_CONFIRM_REQUIRED</span>`);
          }
          return;
        }

        if (_activeAltarPreviewToken && _lastWorkshopQuoteSignature !== preview.signature) {
          applyWorkshopPreview(preview);
          if (banner) {
            renderSafeHtml(banner, `⚠ 锻造未执行：${escHtmlV41(translateV41ErrorCodeZh('STALE_PREVIEW_TOKEN'))}（已刷新最新零消耗报价，原装备与材料未发生任何变动）。<span class="hidden" aria-hidden="true">STALE_PREVIEW_TOKEN</span>`);
          }
          return;
        }
        if (!isAltarPreviewTokenFreshV44(_activeAltarPreviewToken, liveQuote.previewToken)) {
          applyWorkshopPreview(preview);
        }

        const selectedUidBefore = liveParams.itemUid;
        const prevItem = selectedUidBefore ? locateWorkshopItemV41(liveParams.sess, selectedUidBefore, FORMAL_CATALOG_V41).found?.item ?? null : null;
        const intent = buildMainWorkshopIntentFromDom(v41);
        if (!intent) return;
        const res = await v41.commitIntent(intent);
        const afterItemCommitted = res.ok && selectedUidBefore
          ? locateWorkshopItemV41(v41.getSession(), selectedUidBefore, FORMAL_CATALOG_V41).found?.item ?? null
          : null;
        if (banner) {
          renderSafeHtml(banner, res.ok
            ? (intent.kind === 'workshop_craft_v41' && intent.craft.craftId === 'W11'
                ? formatW11CommitSuccessBannerHtmlV46(prevItem, afterItemCommitted, intent.craft.pool)
                : `✓ 锻造完成，装备与背包已即时生效并自动保存。`)
            : `⚠ 锻造未执行：${escHtmlV41(liveQuote.customErrorZh ?? translateV41ErrorCodeZh(res.errorCode))}（原装备与材料未发生任何变动）。<span class="hidden" aria-hidden="true">${escHtmlV41(res.errorCode ?? '')}</span>`);
        }
        if (res.ok) resetAllWorkshopRiskConfirmationsDom();
        if (res.ok && selectedUidBefore && intent.kind === 'workshop_craft_v41') {
          const afterItem = afterItemCommitted;
          if (afterItem && afterItem.activeRunewordId && afterItem.activeRunewordId !== prevItem?.activeRunewordId) {
            _wsActiveRunewordId = '';
            const rw = ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === afterItem.activeRunewordId);
            HoradricCeremonyUI.triggerForgeCeremony?.({
              kind: 'runeword',
              title: formatEquipmentDisplayNameV41(afterItem, FORMAL_CATALOG_V41),
              subtitle: '42 符文之语星轨序列共鸣激活',
              runes: [...(rw?.sequence ?? [])],
              itemUid: afterItem.itemUid,
            });
          } else if (afterItem && intent.craft.craftId === 'W05' && _wsActiveRunewordId) {
            const nextProg = evaluateActiveRunewordProgressV44({
              session: v41.getSession(),
              item: afterItem,
              targetRunewordId: _wsActiveRunewordId,
              catalog: FORMAL_CATALOG_V41,
            });
            const runeSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
            if (runeSel && nextProg?.nextRuneId) runeSel.value = nextProg.nextRuneId;
          } else if (afterItem && intent.craft.craftId === 'W03') {
            HoradricCeremonyUI.triggerForgeCeremony?.({
              kind: 'fused',
              title: formatEquipmentDisplayNameV41(afterItem, FORMAL_CATALOG_V41),
              subtitle: '赫拉迪姆手工橙装铸成 · 潜能重塑',
              runes: [],
              itemUid: afterItem.itemUid,
            });
          } else if (afterItem && intent.craft.craftId === 'W09') {
            HoradricCeremonyUI.triggerForgeCeremony?.({
              kind: 'corrupt',
              title: formatEquipmentDisplayNameV41(afterItem, FORMAL_CATALOG_V41),
              subtitle: '世界之石瓦尔腐化洗礼已永久铭刻',
              runes: [],
              itemUid: afterItem.itemUid,
            });
          }
        }
        refreshAllViews(v41);
        } finally {
          _wsCommitInFlightV47 = false;
        }
      }
    },
    true,
  );

  sec.addEventListener(
    'compositionstart',
    (ev) => {
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpWsJewelSearch') _wsJewelImeComposingV49 = true;
    },
    true,
  );
  sec.addEventListener(
    'compositionend',
    (ev) => {
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpWsJewelSearch') {
        _wsJewelImeComposingV49 = false;
        const v41 = getActiveV41LiveSession();
        if (!v41) return;
        _wsJewelSearchKw = (t as HTMLInputElement).value || '';
        _wsJewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
      }
    },
    true,
  );
  sec.addEventListener(
    'keydown',
    (ev) => {
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpWsJewelSearch') ev.stopPropagation();
    },
    true,
  );
  sec.addEventListener(
    'input',
    (ev) => {
      const v41 = getActiveV41LiveSession();
      if (!v41) return;
      const t = ev.target as HTMLElement | null;
      if (t && t.id === 'inpWsJewelSearch') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (_wsJewelImeComposingV49 || (ev as InputEvent).isComposing) return;
        _wsJewelSearchKw = (t as HTMLInputElement).value || '';
        _wsJewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
      }
    },
    true,
  );

  sec.addEventListener(
    'change',
    (ev) => {
      const v41 = getActiveV41LiveSession();
      if (!v41) return;
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      if (t.id === 'selV41WsTargetItem' || t.id === 'selV41WsCraftId') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (t.id === 'selV41WsCraftId') {
          const nextMode = (t as HTMLSelectElement).value;
          const mappedTab = CRAFT_MODE_TO_NAV_TAB[nextMode];
          if (mappedTab) Game.workshopTab = mappedTab;
        }
        resetAllWorkshopRiskConfirmationsDom();
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
      } else if (t.id === 'chkWsJewelOnlyLocked') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsJewelOnlyLocked = Boolean((t as HTMLInputElement).checked);
        _wsJewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
      } else if (t.id === 'selWsJewelSort') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsJewelSortMode = ((t as HTMLSelectElement).value || 'default') as JewelSortModeV49;
        _wsJewelPage = 0;
        closeJewelConfirmModalV49(false);
        renderV41MainWorkshopBench(v41);
      } else if (
        t.id === 'selV41WsAffixOrGemParam' ||
        t.id === 'selV41WsRuneOrJewelParam' ||
        t.id === 'chkV41WsConfirmDisableRisk' ||
        t.id === 'chkV41WsConfirmDestroySocketed' ||
        t.id === 'chkV44WsConfirmIrreversibleRisk'
      ) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const curModeNow = (document.getElementById('selV41WsCraftId') as HTMLSelectElement | null)?.value || '';
        if ((t.id === 'selV41WsRuneOrJewelParam' && (_wsActiveRunewordId || curModeNow === 'W05_JEWEL')) || (t.id === 'selV41WsAffixOrGemParam' && curModeNow.startsWith('W11'))) {
          renderV41MainWorkshopBench(v41);
        } else {
          renderV41QuotePreviewDom(v41);
        }
      } else if (t.id === 'selAltarBatchGemColor') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsBatchGemColor = ((t as HTMLSelectElement).value || 'all') as 'all' | GemColorV41;
        renderV41MainWorkshopBench(v41);
      } else if (t.id === 'selV41VendorBase') {
        _wsVendorSpec = (t as HTMLSelectElement).value;
      }
    },
    true,
  );
}
