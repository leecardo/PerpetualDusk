/**
 * Layer 4 Horadric Altar (Workshop) Controller
 * (`src/ui-shell/controllers/workshopWorkspaceController.ts`)
 *
 * Implements `docs/12_WORKSHOP_REFACTOR.md` (P0-A + P0-B + P1 + P2):
 * - Single-source 4-category × 10-page responsive navigation (`syncNavigationUI`)
 * - Candidate Picker Drawer (`#workshopPickerModal`) & Irreversible Craft Confirmation (`#workshopConfirmModal`)
 *   with Cancel default focus, Escape topmost-dismiss, focus restoration, and stale-state invalidation
 * - Unified quote tables (`材料｜需求｜持有｜缺口`), zero-side-effect previews, single-owner event delegation,
 *   re-entrancy submit mutex (`_isSubmitting`), and factual post-settlement diff feedback across all 10 pages.
 */
import {
  Game,
  BASES,
  RUNES,
  RUNE_MAP,
  RUNEWORDS,
  HORADRIC_JEWELS,
  JEWEL_MAP,
  SET_ITEMS,
  SET_FAMILIES,
  ATLAS_NODES,
  ChronicleRuntime,
  Stage6Runtime,
  Stage7Runtime,
  GheedGambleRuntime,
  formatStatLine,
  getUsedSocketCount,
  resolveSocketedJewelLabel,
  getBaseUpgradeRecipeSpec,
  upgradeItemBaseToElite,
  socketRuneIntoItem,
  socketJewelIntoItem,
  unsocketWithHel,
  carveRandomJewelWithDust,
  carveKeystoneJewelWithShard,
  findItemAnywhere,
  getAllOwnedItems,
  isCraftableRareOrOrange,
  runFpCraft,
  runLpFusion,
  runWorldstoneCorrupt,
  checkCanEquipToTarget,
  returnReplacedGearToSafeContainer,
  reconcileIncompatibleOffhand,
  syncLiveVitalsToAggregatedCaps,
  buildExpeditionMap,
  getActiveRealmContextInfo,
  WORKSHOP_CATEGORIES,
  WORKSHOP_TAB_SPECS,
  normalizeWorkshopTab,
  deriveWorkshopCategory,
  getWorkshopTabSpec,
  evaluateWorkshopVisibility,
  buildWorkshopQuoteRows,
  getOwnedMaterialCount,
  computeWorkshopTargetFingerprint,
  verifyWorkshopActionPreconditions,
  evaluateHostSocketSlots,
  evaluateRunewordDiagnosticsForHost,
  evaluateCubeSocketPreview,
  evaluateBaseUpgradePreview,
  evaluateFpCraftPreview,
  ORANGE_CRAFT_RECIPES,
  evaluateOrangeCraftPreview,
  evaluateSetConvertPreview,
  evaluateLpFusionPreview,
  evaluateWorldstoneCorruptPreview,
  evaluateAtlasWorkshopModel,
  captureItemSnapshotForDiff,
  computeItemCraftDiffLines,
  type WorkshopCategoryId,
  type WorkshopTabId,
  type WorkshopVisibilitySnapshot,
  type WorkshopCostQuoteRow,
  type WorkshopFingerprintInput,
  type FpCraftModeId,
  type OrangeCraftSeriesId,
  type OrangeCraftRecipeId,
} from '../../core-sim';
import { RealSoundFx as SoundFx } from '../../render-stage/audio/soundFx';
import { InventoryWorkspace, type AltarCraftKind } from './inventoryWorkspaceController';

export interface WorkshopUiDeps {
  showToast: (msg: string, tone?: string) => void;
  pushLog: (msg: string, cls?: string) => void;
  qualityCssClass: (item: any) => string;
  renderAll: () => void;
  switchMainTab: (tab: string) => void;
  isExpertShowAll: () => boolean;
}

let _wsDeps: WorkshopUiDeps | null = null;

export function hasWorkshopUiDeps(): boolean {
  return _wsDeps !== null;
}

export function registerWorkshopUiDeps(deps: WorkshopUiDeps): void {
  _wsDeps = deps;
}

function escapeHtml(raw: any): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

type PickerTargetKind =
  | 'runeword_host'
  | 'cube_socket_host'
  | 'fp_host'
  | 'set_convert_source'
  | 'relic_gc'
  | 'lp_host'
  | 'lp_donor'
  | 'corrupt_host';

type PandemoniumEventId = 'uber_tristram' | 'world_dclone' | 'wt3_pinnacle' | 'secret_cow';

interface PendingIrreversibleConfirm {
  kind: 'hel_unsocket' | 'lp_fusion' | 'worldstone_corrupt' | 'set_convert';
  title: string;
  confirmBtnLabel: string;
  confirmBtnTone: 'danger' | 'ritual';
  fpInput: WorkshopFingerprintInput;
  initialFingerprint: string;
  snapMeta: {
    slotId: string;
    realmKey: string;
    hostStateSig?: string;
    donorStateSig?: string;
  };
  summaryHtml: string;
  quoteRows: WorkshopCostQuoteRow[];
  staleInvalidatedReason: string;
}

export interface WorkshopLastResultEntry {
  title: string;
  tone: 'success' | 'warn' | 'danger' | 'ritual';
  costSummary: string;
  changes: string[];
  addedLines: string[];
  removedLines: string[];
}

function getLocLabel(loc: string, tag?: string): string {
  if (loc === 'equipped' || tag === '已穿戴') return '已穿戴';
  if (loc === 'bag' || tag === '随身包') return '随身背包';
  if (loc === 'stash' || tag === '永久箱') return '共享仓库';
  return tag || '宝库';
}

function renderQuoteTableHtml(rows: WorkshopCostQuoteRow[], extraLimitNotes: string[] = []): string {
  if (rows.length === 0 && extraLimitNotes.length === 0) return '';
  const trs = rows
    .map(
      r => `
      <tr>
        <td class="font-semibold text-[#E6CF9E]">${escapeHtml(r.label)}</td>
        <td class="is-num mono-num">${r.need.toLocaleString()}${r.unit ? escapeHtml(r.unit) : ''}</td>
        <td class="is-num mono-num">${r.owned.toLocaleString()}${r.unit ? escapeHtml(r.unit) : ''}</td>
        <td class="is-num mono-num font-bold ${r.ok ? 'text-[#86B47A]' : 'text-[#D16B61]'}">
          ${r.ok ? '✓ 充足' : `缺 ${r.deficit.toLocaleString()}${r.unit ? escapeHtml(r.unit) : ''}`}
        </td>
      </tr>
    `
    )
    .join('');

  const notesHtml =
    extraLimitNotes.length > 0
      ? `<div class="pt-2 mt-2 border-t border-[#3A3023] space-y-1 pd-ws-helper-text mono-num">${extraLimitNotes
          .map(n => `<div>· ${escapeHtml(n)}</div>`)
          .join('')}</div>`
      : '';

  return `
    <div class="pd-ws-secondary-panel space-y-1.5">
      <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">材料与资格核对</div>
      ${
        rows.length > 0
          ? `<div class="overflow-x-auto">
              <table class="pd-ws-quote-table">
                <thead>
                  <tr>
                    <th>材料</th>
                    <th class="is-num">需求</th>
                    <th class="is-num">持有</th>
                    <th class="is-num">缺口</th>
                  </tr>
                </thead>
                <tbody>${trs}</tbody>
              </table>
            </div>`
          : ''
      }
      ${notesHtml}
    </div>
  `;
}

function renderLastResultHtml(entry: WorkshopLastResultEntry | null | undefined): string {
  if (!entry) return '';
  const borderCls =
    entry.tone === 'danger'
      ? 'border-[#D16B61]'
      : entry.tone === 'ritual'
        ? 'border-[#B69AD9]'
        : entry.tone === 'warn'
          ? 'border-[#A9894D]'
          : 'border-[#86B47A]';
  const titleCls =
    entry.tone === 'danger'
      ? 'text-[#D16B61]'
      : entry.tone === 'ritual'
        ? 'text-[#B69AD9]'
        : 'text-[#86B47A]';

  return `
    <div class="pd-ws-secondary-panel border ${borderCls} space-y-1.5" data-ws-last-result="1">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold ${titleCls}">最近一次结算：${escapeHtml(entry.title)}</span>
        <span class="pd-ws-helper-text mono-num">${escapeHtml(entry.costSummary)}</span>
      </div>
      ${
        entry.changes.length > 0
          ? `<div class="space-y-0.5 text-xs mono-num text-[#D4CAB9]">${entry.changes
              .map(c => `<div>· ${escapeHtml(c)}</div>`)
              .join('')}</div>`
          : ''
      }
      ${
        entry.addedLines.length > 0
          ? `<div class="space-y-0.5 text-xs mono-num text-[#86B47A]">${entry.addedLines
              .map(a => `<div>+ ${escapeHtml(a)}</div>`)
              .join('')}</div>`
          : ''
      }
      ${
        entry.removedLines.length > 0
          ? `<div class="space-y-0.5 text-xs mono-num text-[#D16B61]">${entry.removedLines
              .map(r => `<div>- ${escapeHtml(r)}</div>`)
              .join('')}</div>`
          : ''
      }
    </div>
  `;
}

export const WorkshopWorkspace = {
  // 会话级临时 UI 状态（绝不写入存档）
  lastRealmSlotSig: '',
  lastTabByCategory: {
    forge: 'runeword',
    ritual: 'lp',
    trade: 'gamble',
    endgame: 'atlas_embed',
  } as Record<WorkshopCategoryId, WorkshopTabId>,

  // 页内分段与筛选状态
  rwSlotFilter: 'all' as 'all' | 'weapon' | 'shield' | 'armor',
  rwSubPane: 'runes' as 'runes' | 'jewels' | 'codex',
  rwRunesOwnedOnly: false,
  rwReferenceId: null as string | null,
  rwCodexQuery: '',
  rwCodexShowAll: false,
  isRwSearchComposing: false,

  cubeSubMode: 'socket' as 'socket' | 'upgrade',
  fpPlanMode: 'lock_prefix' as FpCraftModeId,

  casterSubMode: 'orange' as 'orange' | 'set_convert',
  orangeSeries: 'caster' as OrangeCraftSeriesId,
  orangeRecipeId: 'caster_amulet' as OrangeCraftRecipeId,
  setConvertSourceUid: null as string | null,

  gambleProbHelpOpen: false,
  pandemoniumViewEvent: null as PandemoniumEventId | null,
  lastPandemoniumCardId: null as PandemoniumEventId | null,

  helpOpenByTab: {} as Partial<Record<WorkshopTabId, boolean>>,
  lastResultByTab: {} as Partial<Record<WorkshopTabId, WorkshopLastResultEntry>>,

  // 目标追踪与失效防误替换保护 (§4.1.1)
  trackedHostUidByScope: {} as Record<string, string | null>,
  staleTargetNoticeByScope: {} as Record<string, string>,

  // 弹层、确认框、焦点恢复与防连击提交锁
  pickerOpenKind: null as PickerTargetKind | null,
  pendingConfirm: null as PendingIrreversibleConfirm | null,
  overlayTriggerEl: null as HTMLElement | null,
  _isSubmitting: false,

  resetTransientSessionState(): void {
    this.closeConfirmModal(false);
    this.closePickerModal(false);
    this.rwReferenceId = null;
    this.rwCodexQuery = '';
    this.setConvertSourceUid = null;
    this.pandemoniumViewEvent = null;
    this.lastPandemoniumCardId = null;
    this.lastResultByTab = {};
    this.trackedHostUidByScope = {};
    this.staleTargetNoticeByScope = {};
    this._isSubmitting = false;
  },

  ensureSessionConsistency(): void {
    const info = getActiveRealmContextInfo();
    const sig = `${info.slotId}::${info.realmKey}`;
    if (this.lastRealmSlotSig && this.lastRealmSlotSig !== sig) {
      // §4.2 切换角色、软硬核共享域或重载存档时，清理旧候选、确认、结果及返回信息
      this.resetTransientSessionState();
      Game.wsSelectedHostUid = null;
      Game.wsSelectedDonorUid = null;
      GheedGambleRuntime.lastGambleSummary = null;
      GheedGambleRuntime.lastGambledItems = [];
      GheedGambleRuntime.lastBlueAmuletIlvl = null;
      Stage6Runtime.lastCraftedItem = null;
      Stage6Runtime.lastCraftedBlood = null;
      Stage6Runtime.lastCraftedAmulet = null;
      InventoryWorkspace.ensureSessionConsistency();
    }
    this.lastRealmSlotSig = sig;
    Game.workshopTab = normalizeWorkshopTab(Game.workshopTab);
  },

  hasBlockingModalOpen(): boolean {
    if (typeof document === 'undefined') return false;
    const confirmEl = document.getElementById('workshopConfirmModal');
    const pickerEl = document.getElementById('workshopPickerModal');
    return Boolean(
      (confirmEl && !confirmEl.classList.contains('hidden')) ||
        (pickerEl && !pickerEl.classList.contains('hidden'))
    );
  },

  rememberTrigger(trigger?: HTMLElement | null): void {
    if (trigger) {
      this.overlayTriggerEl = trigger;
    } else if (
      typeof document !== 'undefined' &&
      document.activeElement &&
      typeof (document.activeElement as HTMLElement).focus === 'function'
    ) {
      this.overlayTriggerEl = document.activeElement as HTMLElement;
    }
  },

  restoreTriggerFocus(): void {
    const el = this.overlayTriggerEl;
    this.overlayTriggerEl = null;
    if (el && el.isConnected && typeof el.focus === 'function') {
      try {
        el.focus({ preventScroll: true });
      } catch {}
    }
  },

  announceLiveStatus(msg: string): void {
    if (typeof document === 'undefined') return;
    const region = document.getElementById('workshopLiveStatusRegion');
    if (region) region.textContent = msg;
  },

  setLastResult(tab: WorkshopTabId, entry: WorkshopLastResultEntry): void {
    this.lastResultByTab[tab] = entry;
    this.announceLiveStatus(`${entry.title}（${entry.costSummary}）`);
  },

  /**
   * §4.2 从行囊直达祭坛时接收目标工艺与可选目标 UID（优先于工坊上次页内选择，无效目标清空并提示）
   */
  applyDirectEntryFromInventory(
    craftKind: AltarCraftKind,
    targetUid: string | null,
    workshopTabOverride?: string
  ): void {
    this.ensureSessionConsistency();
    this.closeConfirmModal(false);
    this.closePickerModal(false);

    if (craftKind !== 'item_workshop') {
      Game.workshopTab = 'relic_creation';
      return;
    }

    const targetTab = normalizeWorkshopTab(workshopTabOverride || Game.workshopTab || 'runeword');
    Game.workshopTab = targetTab;
    const scopeKey = this.getScopeKeyForTab(targetTab);
    this.staleTargetNoticeByScope[scopeKey] = '';

    if (!targetUid) {
      return;
    }

    const found = findItemAnywhere(targetUid);
    if (!found || !found.item || !found.item.identified) {
      Game.wsSelectedHostUid = null;
      this.trackedHostUidByScope[scopeKey] = null;
      this.staleTargetNoticeByScope[scopeKey] =
        '从行囊指定的目标装备不存在或尚未鉴定，已清空目标选择（未自动替换为首件装备）';
      return;
    }

    // 若直达符文镶嵌，重置上次遗留的部位筛选避免合法带孔装备被误判为不在候选集
    if (targetTab === 'runeword') {
      this.rwSlotFilter = 'all';
    }
    // 若直达打孔升阶，按装备实际条件自动对齐对应子模式
    if (targetTab === 'cube_socket') {
      const canZeroSoc =
        !found.item.corrupted && (found.item.sockets || 0) === 0 && (BASES[found.item.baseId]?.maxSoc || 0) > 0;
      const canUpg = Boolean(getBaseUpgradeRecipeSpec(found.item));
      if (!canZeroSoc && canUpg) {
        this.cubeSubMode = 'upgrade';
      } else if (canZeroSoc) {
        this.cubeSubMode = 'socket';
      }
    }

    const nextScope = this.getScopeKeyForTab(targetTab);
    const eligibleList = this.getCandidatesForTabScope(targetTab);
    if (eligibleList.some(c => c.item.uid === targetUid)) {
      Game.wsSelectedHostUid = targetUid;
      this.trackedHostUidByScope[nextScope] = targetUid;
      this.staleTargetNoticeByScope[nextScope] = '';
      if (targetTab === 'lp') {
        this.revalidateLpDonorAgainstHost(found.item);
      }
    } else {
      Game.wsSelectedHostUid = null;
      this.trackedHostUidByScope[nextScope] = null;
      this.staleTargetNoticeByScope[nextScope] = `直达目标【${found.item.displayName}】不符合当前「${getWorkshopTabSpec(targetTab).title}」资格，已清空选择（请手动重选）`;
    }
  },

  getScopeKeyForTab(tab: WorkshopTabId): string {
    if (tab === 'cube_socket') return `cube_socket:${this.cubeSubMode}`;
    if (tab === 'caster_craft') return `caster_craft:${this.casterSubMode}`;
    return tab;
  },

  getCandidatesForTabScope(tab: WorkshopTabId): Array<{ item: any; tag: string; loc: 'equipped' | 'bag' | 'stash' }> {
    const out: Array<{ item: any; tag: string; loc: 'equipped' | 'bag' | 'stash' }> = [];
    for (const [slot, it] of Object.entries(Game.equipped || {})) {
      if (it && it.identified) out.push({ item: it, tag: '已穿戴', loc: 'equipped' });
    }
    for (const it of Game.stash || []) {
      if (it && it.identified) out.push({ item: it, tag: '共享仓库', loc: 'stash' });
    }
    for (const it of Game.bag || []) {
      if (it && it.identified) out.push({ item: it, tag: '随身背包', loc: 'bag' });
    }

    if (tab === 'runeword') {
      return out.filter(({ item }) => {
        if ((item.sockets || 0) <= 0) return false;
        if (this.rwSlotFilter === 'all') return true;
        const b = BASES[item.baseId] || {};
        if (this.rwSlotFilter === 'weapon') return Boolean(b.baseDamage || b.slot === 'weapon' || b.slot === 'merc_weapon');
        if (this.rwSlotFilter === 'shield') return b.slot === 'shield';
        return b.slot === 'helm' || b.slot === 'armor' || b.slot === 'merc_helm' || b.slot === 'merc_armor';
      });
    }
    if (tab === 'cube_socket') {
      if (this.cubeSubMode === 'socket') {
        return out.filter(({ item }) => !item.corrupted && (item.sockets || 0) === 0 && (BASES[item.baseId]?.maxSoc || 0) > 0);
      }
      // 底材升阶候选：所有已鉴定暗金/套装/亮金/手工橙装（可升阶优先排前，满阶/受限项亦可选中查看明确原因 §5.2）
      const upgItems = out.filter(({ item }) => ['unique', 'set', 'rare', 'crafted'].includes(item.quality));
      upgItems.sort((a, b) => Number(Boolean(getBaseUpgradeRecipeSpec(b.item))) - Number(Boolean(getBaseUpgradeRecipeSpec(a.item))));
      return upgItems;
    }
    if (tab === 'fp') {
      return out.filter(({ item }) => !item.corrupted && isCraftableRareOrOrange(item));
    }
    if (tab === 'lp') {
      return out.filter(
        ({ item }) => item.quality === 'unique' && (item.legendaryPotential || 0) > 0 && !item.isLegendaryFused
      );
    }
    if (tab === 'corrupt') {
      return out.filter(({ item }) => !item.corrupted);
    }
    return out;
  },

  /**
   * 解析当前页选中的宿主装备：
   * - 若之前选定的 UID 已消耗/转移/不合法，立即置空并给出提示，绝不悄悄替换成列表第 1 件 (§4.1.1)
   * - 仅在首次无失效记录且无直达异常时允许保持已有合法 UID
   */
  resolveActiveHostForTab(
    tab: WorkshopTabId
  ): {
    candidates: Array<{ item: any; tag: string; loc: 'equipped' | 'bag' | 'stash' }>;
    selectedEntry: { item: any; tag: string; loc: 'equipped' | 'bag' | 'stash' } | null;
    staleNotice: string;
  } {
    const scopeKey = this.getScopeKeyForTab(tab);
    const candidates = this.getCandidatesForTabScope(tab);
    const curUid = Game.wsSelectedHostUid;

    if (curUid) {
      const hit = candidates.find(c => c.item.uid === curUid) || null;
      if (hit) {
        this.trackedHostUidByScope[scopeKey] = hit.item.uid;
        return {
          candidates,
          selectedEntry: hit,
          staleNotice: this.staleTargetNoticeByScope[scopeKey] || '',
        };
      }
      // 当前 wsSelectedHostUid 不在合法候选集中：若曾是本页已选目标则提示失效，绝不自动顶替为 candidates[0]！
      const wasTrackedHere = this.trackedHostUidByScope[scopeKey] === curUid;
      this.trackedHostUidByScope[scopeKey] = null;
      Game.wsSelectedHostUid = null;
      if (wasTrackedHere) {
        this.staleTargetNoticeByScope[scopeKey] =
          '原选定装备已完成改造、被转移或不再符合当前工艺条件，已清空选择以防误操作其他装备';
      }
      return {
        candidates,
        selectedEntry: null,
        staleNotice: this.staleTargetNoticeByScope[scopeKey] || '',
      };
    }

    // 若存在上一帧记录的目标但已被外部置空
    if (this.trackedHostUidByScope[scopeKey]) {
      const prevTracked = this.trackedHostUidByScope[scopeKey];
      const stillThere = candidates.find(c => c.item.uid === prevTracked) || null;
      if (stillThere) {
        Game.wsSelectedHostUid = stillThere.item.uid;
        return {
          candidates,
          selectedEntry: stillThere,
          staleNotice: this.staleTargetNoticeByScope[scopeKey] || '',
        };
      }
      this.trackedHostUidByScope[scopeKey] = null;
      if (!this.staleTargetNoticeByScope[scopeKey]) {
        this.staleTargetNoticeByScope[scopeKey] = '原选定装备已不在候选列表中，请重新手动选择目标';
      }
    }

    return {
      candidates,
      selectedEntry: null,
      staleNotice: this.staleTargetNoticeByScope[scopeKey] || '',
    };
  },

  revalidateLpDonorAgainstHost(host: any | null): void {
    if (!Game.wsSelectedDonorUid) return;
    if (!host) {
      Game.wsSelectedDonorUid = null;
      return;
    }
    const dFound = findItemAnywhere(Game.wsSelectedDonorUid);
    const hostSlot = BASES[host.baseId]?.slot || '';
    if (
      !dFound ||
      dFound.loc === 'equipped' ||
      dFound.item.locked ||
      !dFound.item.identified ||
      !isCraftableRareOrOrange(dFound.item) ||
      BASES[dFound.item.baseId]?.slot !== hostSlot ||
      dFound.item.uid === host.uid
    ) {
      Game.wsSelectedDonorUid = null;
    }
  },

  // ==========================================================================
  // §2.1 & §6 导航同步（状态属性/classList 切换，不重写整段 className）
  // ==========================================================================

  syncNavigationUI(expertShowAllOverride?: boolean): WorkshopVisibilitySnapshot {
    this.ensureSessionConsistency();
    const expert =
      expertShowAllOverride !== undefined
        ? expertShowAllOverride
        : Boolean(_wsDeps?.isExpertShowAll ? _wsDeps.isExpertShowAll() : false);

    Game.workshopTab = normalizeWorkshopTab(Game.workshopTab);
    const vis = evaluateWorkshopVisibility(expert, Game.workshopTab);
    if (vis.visibleTabs.includes(vis.resolvedTab)) {
      this.lastTabByCategory[vis.activeCategory] = vis.resolvedTab;
    }

    if (typeof document === 'undefined') return vis;

    const catBar = document.getElementById('workshopCatBar');
    if (catBar && catBar.style && typeof catBar.style.setProperty === 'function') {
      catBar.style.setProperty('--pd-ws-cat-cols', String(Math.max(1, vis.visibleCategories.length)));
    } else if (catBar) {
      (catBar as any).style = `--pd-ws-cat-cols:${Math.max(1, vis.visibleCategories.length)}`;
    }

    for (const cat of WORKSHOP_CATEGORIES) {
      const isCatVis = vis.visibleCategories.includes(cat.id);
      const isCatAct = vis.activeCategory === cat.id;
      const catTabs = vis.visibleTabsByCategory[cat.id];

      const catBtn = document.getElementById(`wsCatBtn_${cat.id}`);
      if (catBtn) {
        catBtn.classList.toggle('hidden', !isCatVis);
        catBtn.setAttribute('aria-selected', isCatAct ? 'true' : 'false');
        catBtn.setAttribute('data-ws-cat-active', isCatAct ? '1' : '0');
      }

      const grpEl = document.getElementById(`wsNavGroup_${cat.id}`);
      if (grpEl) {
        grpEl.classList.toggle('hidden', !isCatVis);
        grpEl.setAttribute('data-ws-cat-active', isCatAct ? '1' : '0');
        grpEl.setAttribute('data-ws-vis-count', String(catTabs.length));
      }

      for (const spec of WORKSHOP_TAB_SPECS) {
        if (spec.category !== cat.id) continue;
        const btn = document.getElementById(`wsNavBtn_${spec.id}`);
        if (!btn) continue;
        const isVis = vis.visibleTabs.includes(spec.id);
        const isAct = vis.resolvedTab === spec.id;
        const visIdx = catTabs.indexOf(spec.id) + 1;

        btn.classList.toggle('hidden', !isVis);
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('data-ws-active', isAct ? '1' : '0');
        btn.setAttribute('data-ws-vis-idx', String(Math.max(0, visIdx)));
        if (isAct) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      }
    }

    const atlasPill = document.getElementById('wsNavAtlasPtsPill');
    if (atlasPill) {
      const pts = Math.max(0, Number(Game.atlasPoints) || 0);
      atlasPill.textContent = pts > 0 ? `+${pts}` : '0';
      atlasPill.classList.toggle('hidden', pts <= 0);
    }

    return vis;
  },

  switchWorkshopTab(rawTab: any): void {
    this.ensureSessionConsistency();
    const nextTab = normalizeWorkshopTab(rawTab);
    this.closeConfirmModal(false);
    this.closePickerModal(false);
    Game.workshopTab = nextTab;
    const cat = deriveWorkshopCategory(nextTab);
    this.lastTabByCategory[cat] = nextTab;
    this.syncNavigationUI();
    this.renderActiveWorkshopPage();
  },

  switchMobileCategory(catId: WorkshopCategoryId): void {
    this.ensureSessionConsistency();
    const expert = Boolean(_wsDeps?.isExpertShowAll ? _wsDeps.isExpertShowAll() : false);
    const vis = evaluateWorkshopVisibility(expert, Game.workshopTab);
    const catVisibleTabs = vis.visibleTabsByCategory[catId] || [];
    if (catVisibleTabs.length === 0) return;

    const remembered = this.lastTabByCategory[catId];
    const targetTab = remembered && catVisibleTabs.includes(remembered) ? remembered : catVisibleTabs[0];
    this.switchWorkshopTab(targetTab);
  },

  // ==========================================================================
  // 候选选择抽屉 (#workshopPickerModal) & 不可逆确认框 (#workshopConfirmModal)
  // ==========================================================================

  openPickerModal(kind: PickerTargetKind, trigger?: HTMLElement | null): void {
    if (typeof document === 'undefined') return;
    this.closeConfirmModal(false);
    this.rememberTrigger(trigger);
    this.pickerOpenKind = kind;
    this.renderPickerModalContent();
    const modal = document.getElementById('workshopPickerModal');
    if (modal) {
      modal.classList.remove('hidden');
      document.body?.classList?.add('overflow-hidden');
      const closeBtn = document.getElementById('btnCloseWorkshopPicker');
      if (closeBtn && typeof closeBtn.focus === 'function') {
        try {
          closeBtn.focus({ preventScroll: true });
        } catch {}
      }
    }
  },

  closePickerModal(restoreFocus = true): void {
    this.pickerOpenKind = null;
    if (typeof document !== 'undefined') {
      document.getElementById('workshopPickerModal')?.classList.add('hidden');
      if (!this.hasBlockingModalOpen()) {
        document.body?.classList?.remove('overflow-hidden');
      }
    }
    if (restoreFocus) this.restoreTriggerFocus();
  },

  renderPickerModalContent(): void {
    if (typeof document === 'undefined' || !this.pickerOpenKind) return;
    const titleEl = document.getElementById('workshopPickerModalTitle');
    const bodyEl = document.getElementById('workshopPickerModalBody');
    if (!bodyEl) return;

    const kind = this.pickerOpenKind;
    if (kind === 'relic_gc') {
      if (titleEl) titleEl.textContent = '选择备用匣中的 1×3 超大型护身符';
      const gcs = (Stage6Runtime.reserveCharms || []).filter((c: any) => c && c.w === 1 && c.h === 3);
      const selUid = InventoryWorkspace.altarCreationFocus.selectedGcUid;
      bodyEl.innerHTML =
        gcs.length === 0
          ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">备用护符匣中暂无 1×3 超大型护身符（若摆在 10×4 矩阵中请先卸回备用匣，或先使用护符灌注获取）。</div>'
          : gcs
              .map((gc: any) => {
                const canReroll = Stage6Runtime.canRerollGrandCharm(gc);
                const isSel = selUid === gc.uid;
                const lockReason = gc.uniqueGroup
                  ? '唯一圣物大板（不可洗练）'
                  : gc.locked
                    ? '🔒 已锁定保护（请先在行囊护符匣解锁）'
                    : '';
                return `
                  <button
                    type="button"
                    ${canReroll ? `data-ws-pick-gc="${escapeHtml(gc.uid)}"` : 'disabled'}
                    data-ws-selected="${isSel ? '1' : '0'}"
                    class="pd-ws-cand-card ${!canReroll ? 'opacity-55 cursor-not-allowed' : ''}"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-bold text-[#E6CF9E]">${isSel ? '◆ ' : ''}${escapeHtml(gc.name)}</span>
                      <span class="pd-ws-helper-text mono-num shrink-0">iLvl ${gc.ilvl || 85}</span>
                    </div>
                    <div class="pd-ws-helper-text mono-num mt-0.5">${escapeHtml(gc.desc || '')}</div>
                    ${lockReason ? `<div class="text-xs text-[#D16B61] mt-0.5">${escapeHtml(lockReason)}</div>` : ''}
                  </button>
                `;
              })
              .join('');
      return;
    }

    if (kind === 'set_convert_source') {
      if (titleEl) titleEl.textContent = '选择要投入同套转化的闲置套装部件';
      const setPrev = evaluateSetConvertPreview(this.setConvertSourceUid);
      const lockedSetItems = [
        ...Game.bag.filter(it => it && it.identified && it.quality === 'set' && it.locked).map(it => ({ item: it, locLabel: '随身背包' })),
        ...Game.stash.filter(it => it && it.identified && it.quality === 'set' && it.locked).map(it => ({ item: it, locLabel: '共享仓库' })),
      ];
      bodyEl.innerHTML =
        setPrev.eligibleSources.length === 0 && lockedSetItems.length === 0
          ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">背包与共享仓库中暂无闲置绿色套装部件（穿戴中的套装请先卸下）。</div>'
          : [
              ...setPrev.eligibleSources.map(({ item, locLabel }) => {
                const isSel = this.setConvertSourceUid === item.uid;
                const def = SET_ITEMS.find((x: any) => x.id === item.setItemId);
                const famName = def ? SET_FAMILIES[def.setId]?.name || def.setId : '套装';
                return `
                  <button
                    type="button"
                    data-ws-pick-set-src="${escapeHtml(item.uid)}"
                    data-ws-selected="${isSel ? '1' : '0'}"
                    class="pd-ws-cand-card"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-bold q-set">${isSel ? '◆ ' : ''}${escapeHtml(item.displayName)}</span>
                      <span class="pd-ws-helper-text mono-num shrink-0">${escapeHtml(locLabel)}</span>
                    </div>
                    <div class="pd-ws-helper-text mt-0.5">所属套装：${escapeHtml(famName)}</div>
                  </button>
                `;
              }),
              ...lockedSetItems.map(({ item, locLabel }) => `
                <button type="button" disabled class="pd-ws-cand-card opacity-55 cursor-not-allowed">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold q-set">🔒 ${escapeHtml(item.displayName)}</span>
                    <span class="pd-ws-helper-text mono-num shrink-0">${escapeHtml(locLabel)}</span>
                  </div>
                  <div class="text-xs text-[#D16B61] mt-0.5">圣物锁保护中，不可消耗转化（如需转化请先在行囊解锁）</div>
                </button>
              `),
            ].join('');
      return;
    }

    if (kind === 'lp_donor') {
      if (titleEl) titleEl.textContent = '选择同部位亮金或手工橙装祭品';
      const hFound = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
      const host = hFound?.item || null;
      const hostSlot = host ? BASES[host.baseId]?.slot || '' : '';
      const all = getAllOwnedItems().filter(
        x =>
          x.item &&
          x.item.identified &&
          isCraftableRareOrOrange(x.item) &&
          (!hostSlot || BASES[x.item.baseId]?.slot === hostSlot)
      );
      bodyEl.innerHTML = !host
        ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">请先选择一件带 LP 潜能的暗金宿主，再挑选同部位祭品。</div>'
        : all.length === 0
          ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">当前无同部位（${escapeHtml(BASES[host.baseId]?.name || hostSlot)}）的亮金或手工橙装。</div>`
          : all
              .map(({ item, tag }) => {
                const isEq = tag === '已穿戴';
                const isLocked = Boolean(item.locked);
                const blocked = isEq || isLocked;
                const isSel = Game.wsSelectedDonorUid === item.uid;
                const blockMsg = isEq
                  ? '穿戴中受保护（请先卸下）'
                  : isLocked
                    ? '🔒 圣物锁保护中（受保护祭品不可吞噬，如需吞噬请先在行囊解锁）'
                    : '';
                return `
                  <button
                    type="button"
                    ${blocked ? 'disabled' : `data-ws-pick-donor="${escapeHtml(item.uid)}"`}
                    data-ws-selected="${isSel ? '1' : '0'}"
                    class="pd-ws-cand-card ${blocked ? 'opacity-55 cursor-not-allowed' : ''}"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-bold ${_wsDeps?.qualityCssClass(item) || ''}">${isSel ? '◆ ' : ''}${isLocked ? '🔒 ' : ''}${escapeHtml(item.displayName)}</span>
                      <span class="pd-ws-helper-text mono-num shrink-0">${escapeHtml(getLocLabel('', tag))} · ${(item.modifiers || []).length} 词条</span>
                    </div>
                    <div class="pd-ws-helper-text mono-num mt-0.5">${(item.modifiers || [])
                      .slice(0, 3)
                      .map((m: any) => escapeHtml(formatStatLine(m.stat, m.value, item)))
                      .join(' · ')}</div>
                    ${blockMsg ? `<div class="text-xs text-[#D16B61] mt-0.5">${escapeHtml(blockMsg)}</div>` : ''}
                  </button>
                `;
              })
              .join('');
      return;
    }

    // 通用宿主选择（runeword_host / cube_socket_host / fp_host / lp_host / corrupt_host）
    const tabMap: Record<string, WorkshopTabId> = {
      runeword_host: 'runeword',
      cube_socket_host: 'cube_socket',
      fp_host: 'fp',
      lp_host: 'lp',
      corrupt_host: 'corrupt',
    };
    const targetTab = tabMap[kind] || normalizeWorkshopTab(Game.workshopTab);
    if (titleEl) titleEl.textContent = `选择「${getWorkshopTabSpec(targetTab).title}」目标装备`;
    const candidates = this.getCandidatesForTabScope(targetTab);
    bodyEl.innerHTML =
      candidates.length === 0
        ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint(targetTab))}</div>`
        : candidates.map(entry => this.renderCandidateCardHtml(targetTab, entry, true)).join('');
  },

  openConfirmModal(spec: PendingIrreversibleConfirm, trigger?: HTMLElement | null): void {
    if (typeof document === 'undefined') return;
    this.closePickerModal(false);
    this.rememberTrigger(trigger);
    this.pendingConfirm = spec;
    this.syncOpenConfirmModalDOM();
    const modal = document.getElementById('workshopConfirmModal');
    if (modal) {
      modal.classList.remove('hidden');
      document.body?.classList?.add('overflow-hidden');
      // §3 & §4.1.4 不可逆操作默认焦点放在「取消」按钮上
      const cancelBtn = document.getElementById('btnCancelWorkshopConfirm');
      if (cancelBtn && typeof cancelBtn.focus === 'function') {
        try {
          cancelBtn.focus({ preventScroll: true });
        } catch {}
      }
    }
  },

  syncOpenConfirmModalDOM(): void {
    if (typeof document === 'undefined' || !this.pendingConfirm) return;
    const c = this.pendingConfirm;
    const titleEl = document.getElementById('workshopConfirmModalTitle');
    const bodyEl = document.getElementById('workshopConfirmModalBody');
    const commitBtn = document.getElementById('btnCommitWorkshopConfirm') as HTMLButtonElement | null;
    if (titleEl) titleEl.textContent = c.title;

    // 实时核验确认期间目标/材料是否发生外部变化 (§6.1 确认期间状态变化立即使旧确认失效)
    const curFp = computeWorkshopTargetFingerprint(c.fpInput);
    if (curFp !== c.initialFingerprint && !c.staleInvalidatedReason) {
      c.staleInvalidatedReason = '确认期间目标装备或库存材料已发生变化，本次确认已自动失效（未扣费），请关闭后重新核对。';
    }

    if (bodyEl) {
      bodyEl.innerHTML = `
        ${c.summaryHtml}
        ${renderQuoteTableHtml(c.quoteRows)}
        ${
          c.staleInvalidatedReason
            ? `<div class="pd-ws-disable-reason font-semibold">⚠ ${escapeHtml(c.staleInvalidatedReason)}</div>`
            : ''
        }
      `;
    }
    if (commitBtn) {
      commitBtn.textContent = c.confirmBtnLabel;
      commitBtn.classList.toggle('pd-ws-btn-ritual', c.confirmBtnTone === 'ritual');
      commitBtn.classList.toggle('pd-ws-btn-danger', c.confirmBtnTone !== 'ritual');
      commitBtn.disabled = Boolean(c.staleInvalidatedReason);
    }
  },

  closeConfirmModal(restoreFocus = true): void {
    this.pendingConfirm = null;
    if (typeof document !== 'undefined') {
      document.getElementById('workshopConfirmModal')?.classList.add('hidden');
      if (!this.hasBlockingModalOpen()) {
        document.body?.classList?.remove('overflow-hidden');
      }
    }
    if (restoreFocus) this.restoreTriggerFocus();
  },

  /**
   * 按最顶层优先顺序响应 Escape（绝不触发执行提交！）
   */
  handleEscapeKey(): boolean {
    if (typeof document === 'undefined') return false;
    const confirmEl = document.getElementById('workshopConfirmModal');
    if (confirmEl && !confirmEl.classList.contains('hidden')) {
      this.closeConfirmModal(true);
      return true;
    }
    const pickerEl = document.getElementById('workshopPickerModal');
    if (pickerEl && !pickerEl.classList.contains('hidden')) {
      this.closePickerModal(true);
      return true;
    }
    return false;
  },

  // ==========================================================================
  // 候选卡与空态辅助
  // ==========================================================================

  getEmptyCandidateHint(tab: WorkshopTabId): string {
    if (tab === 'runeword') {
      return '当前筛选部位下暂无已鉴定的带孔装备。可通过刷怪拾取多孔底材，或前往「打孔升阶」为无孔装备开启插槽。';
    }
    if (tab === 'cube_socket') {
      return this.cubeSubMode === 'socket'
        ? '当前暂无未腐化的 0 孔可打孔装备（项链、戒指、腰带、手套、战靴天生无插槽）。可在秘密奶牛关或地狱远征刷取无孔底材。'
        : '当前暂无已鉴定的暗金、套装、亮金或手工橙装可供检视底材升阶。';
    }
    if (tab === 'fp') {
      return '当前暂无未腐化且已鉴定的亮金或手工橙色装备。可通过远征掉落、「基德黑市」盲赌或「手工铸造」获取。';
    }
    if (tab === 'lp') {
      return '当前暂无带 LP 传奇潜能（≥1 LP）且尚未融合的已鉴定暗金装备。提升「异界星盘 · 恐怖浪潮」或挑战高苦痛首领可提高暗金 LP 产出。';
    }
    if (tab === 'corrupt') {
      return '当前拥有装备均已腐化或尚无已鉴定装备。';
    }
    return '暂无符合当前工艺资格的目标装备。';
  },

  renderCandidateCardHtml(
    tab: WorkshopTabId,
    entry: { item: any; tag: string; loc: 'equipped' | 'bag' | 'stash' },
    inPickerModal = false
  ): string {
    const { item, tag, loc } = entry;
    const isSel = item.uid === Game.wsSelectedHostUid;
    const qCls = _wsDeps?.qualityCssClass(item) || '';
    const base = BASES[item.baseId] || {};
    const usedSoc = getUsedSocketCount(item);

    let keyMetric = `ilvl ${item.ilvl || 1}`;
    if (tab === 'runeword') {
      keyMetric = `${usedSoc}/${item.sockets || 0} 孔`;
    } else if (tab === 'cube_socket') {
      if (this.cubeSubMode === 'socket') {
        keyMetric = `0/${base.maxSoc || 0} 孔上限`;
      } else {
        const upSpec = getBaseUpgradeRecipeSpec(item);
        keyMetric = upSpec ? upSpec.stageTag : item.corrupted ? '已腐化' : '已满阶/不可升';
      }
    } else if (tab === 'fp') {
      keyMetric = `${item.forgingPotential ?? 0} FP`;
    } else if (tab === 'lp') {
      keyMetric = `★ ${item.legendaryPotential || 0} LP`;
    } else if (tab === 'corrupt') {
      keyMetric = item.locked ? '🔒 圣物锁保护' : `${item.sockets || 0} 孔`;
    }

    const actionAttr = inPickerModal
      ? `data-ws-pick-host="${escapeHtml(item.uid)}"`
      : `data-ws-host="${escapeHtml(item.uid)}"`;

    return `
      <button
        type="button"
        ${actionAttr}
        data-ws-selected="${isSel ? '1' : '0'}"
        class="ws-host-btn pd-ws-cand-card"
      >
        <div class="flex items-start justify-between gap-2">
          <span class="pd-ws-item-title ${qCls}">
            ${isSel ? '<span class="text-[#E6CF9E]" aria-hidden="true">◆ </span>' : ''}${item.locked ? '🔒 ' : ''}${escapeHtml(item.displayName)}${item.ethereal ? ' <span class="q-eth text-xs">[无形]</span>' : ''}
          </span>
          <span class="pd-ws-res-chip mono-num text-xs">${escapeHtml(keyMetric)}</span>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 mt-1 pd-ws-helper-text mono-num">
          <span>${escapeHtml(base.name || item.baseId)}</span>
          <span>${escapeHtml(getLocLabel(loc, tag))}</span>
        </div>
      </button>
    `;
  },

  renderPageHeaderHtml(
    tab: WorkshopTabId,
    resourceChipsHtml: string,
    helpText: string
  ): string {
    const spec = getWorkshopTabSpec(tab);
    const helpOpen = Boolean(this.helpOpenByTab[tab]);
    return `
      <div class="pd-ws-page-header">
        <div class="space-y-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="gothic-title pd-ws-page-title">${escapeHtml(spec.title)}</h2>
            <button
              type="button"
              data-ws-toggle-help="${tab}"
              aria-expanded="${helpOpen ? 'true' : 'false'}"
              class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
            >
              工艺说明 ${helpOpen ? '▴' : '▾'}
            </button>
          </div>
          ${
            helpOpen
              ? `<p class="pd-ws-helper-text max-w-3xl pt-0.5">${escapeHtml(helpText)}</p>`
              : ''
          }
        </div>
        <div class="pd-ws-header-res mono-num">
          ${resourceChipsHtml}
        </div>
      </div>
    `;
  },

  renderCompactTargetBarHtml(
    pickerKind: PickerTargetKind,
    selectedItem: any | null,
    selectedLocLabel: string,
    candidateCount: number,
    emptyLabel = '尚未选择目标装备'
  ): string {
    const qCls = selectedItem ? _wsDeps?.qualityCssClass(selectedItem) || '' : '';
    return `
      <div class="pd-ws-compact-target-bar pd-ws-secondary-panel mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="pd-ws-helper-text">当前选定目标（可用候选 ${candidateCount} 件）</div>
          ${
            selectedItem
              ? `<div class="pd-ws-item-title ${qCls}">${selectedItem.locked ? '🔒 ' : ''}${escapeHtml(selectedItem.displayName)} <span class="pd-ws-helper-text mono-num">(${escapeHtml(selectedLocLabel)})</span></div>`
              : `<div class="pd-ws-body-text text-[#A79C8A]">${escapeHtml(emptyLabel)}</div>`
          }
        </div>
        <button
          type="button"
          data-ws-open-picker="${pickerKind}"
          class="pd-ws-btn pd-ws-btn-secondary shrink-0"
        >
          ${selectedItem ? '更换目标' : `选择目标 (${candidateCount})`}
        </button>
      </div>
    `;
  },

  // ==========================================================================
  // 主视图总渲染入口（带滚动位置与焦点保持）
  // ==========================================================================

  renderActiveWorkshopPage(): void {
    if (Game.activeTab !== 'workshop') return;
    this.ensureSessionConsistency();
    InventoryWorkspace.renderWorkshopReturnBanner();

    const vis = this.syncNavigationUI();
    const tab = vis.resolvedTab;

    const area = document.getElementById('workshopContentArea');
    const embedAtlas = document.getElementById('view-gambit');
    const isAtlasTab = tab === 'atlas_embed';

    if (area) area.classList.toggle('hidden', isAtlasTab);
    if (embedAtlas) embedAtlas.classList.toggle('hidden', !isAtlasTab);

    if (this.pendingConfirm) {
      this.syncOpenConfirmModalDOM();
    }
    if (this.pickerOpenKind) {
      this.renderPickerModalContent();
    }

    if (isAtlasTab) {
      this.renderAtlasWorkshopPane();
      return;
    }
    if (!area) return;

    // 组合输入法 (IME) 进行中不销毁配方检索框，避免 compositionend 丢失导致搜索卡死
    const activeEl = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    if (tab === 'runeword' && this.isRwSearchComposing && activeEl && activeEl.id === 'inpWsRwCodexSearch') {
      return;
    }
    this.isRwSearchComposing = false;
    const searchInput = tab === 'runeword' && activeEl?.id === 'inpWsRwCodexSearch' ? activeEl as HTMLInputElement : null;
    const selectionStart = searchInput?.selectionStart ?? null;
    const selectionEnd = searchInput?.selectionEnd ?? selectionStart;
    const selectionDirection = searchInput?.selectionDirection ?? 'none';
    // 记录重绘前候选滚动与主面板滚动锚点
    const prevCandEl = typeof area.querySelector === 'function' ? (area.querySelector('.pd-ws-cand-list') as HTMLElement | null) : null;
    const prevCandScroll = prevCandEl ? prevCandEl.scrollTop || 0 : 0;
    const prevAreaScroll = area.scrollTop || 0;

    if (tab === 'runeword') {
      this.renderRunewordPage(area);
    } else if (tab === 'cube_socket') {
      this.renderCubeSocketPage(area);
    } else if (tab === 'fp') {
      this.renderFpPage(area);
    } else if (tab === 'caster_craft') {
      this.renderCasterCraftPage(area);
    } else if (tab === 'relic_creation') {
      this.renderRelicCreationPage(area);
    } else if (tab === 'lp') {
      this.renderLpPage(area);
    } else if (tab === 'corrupt') {
      this.renderCorruptPage(area);
    } else if (tab === 'gamble') {
      this.renderGamblePage(area);
    } else if (tab === 'pandemonium') {
      this.renderPandemoniumPage(area);
    }

    // 恢复同页滚动位置
    const nextCandEl = typeof area.querySelector === 'function' ? (area.querySelector('.pd-ws-cand-list') as HTMLElement | null) : null;
    if (nextCandEl && prevCandScroll > 0) {
      nextCandEl.scrollTop = prevCandScroll;
    }
    if (prevAreaScroll > 0) {
      area.scrollTop = prevAreaScroll;
    }
    if (searchInput) {
      const nextInput = document.getElementById('inpWsRwCodexSearch') as HTMLInputElement | null;
      if (nextInput) {
        nextInput.focus({ preventScroll: true });
        if (selectionStart !== null) nextInput.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
      }
    }
  },

  // ==========================================================================
  // 5.1 符文镶嵌 · `runeword`
  // ==========================================================================

  renderRunewordPage(area: HTMLElement): void {
    const { candidates, selectedEntry, staleNotice } = this.resolveActiveHostForTab('runeword');
    const host = selectedEntry?.item || null;
    const loc = selectedEntry?.loc || 'bag';

    const sockEval = evaluateHostSocketSlots(host, this.rwReferenceId);
    const rwDiag = evaluateRunewordDiagnosticsForHost(host, loc, this.rwCodexQuery);

    const helOwned = getOwnedMaterialCount('rune_15_hel');
    const totalOwnedRunes = Object.values<number>((Game.drawer && Game.drawer.runes) || {}).reduce(
      (s, v) => s + (Number(v) || 0),
      0
    );
    const staticJewelCnt = Object.values<number>((Game.drawer && Game.drawer.jewels) || {}).reduce(
      (s, v) => s + (Number(v) || 0),
      0
    );
    const customJewels = Array.isArray(Game.drawer?.customJewels) ? Game.drawer.customJewels.filter(Boolean) : [];

    const headerHtml = this.renderPageHeaderHtml(
      'runeword',
      `
        <span class="pd-ws-res-chip">持有符文：<strong class="q-rune">${totalOwnedRunes}</strong></span>
        <span class="pd-ws-res-chip">15# 海尔：<strong class="q-rune">${helOwned}</strong></span>
        <span class="pd-ws-res-chip">持有宝珠：<strong class="text-[#B69AD9]">${staticJewelCnt + customJewels.length}</strong></span>
      `,
      '符文之语须满足四重铁律：① 普通或超强白灰底材（蓝色魔法、亮金、暗金、套装、手工装备镶入符文仅生效单颗散装插槽属性，不触发符语，但仍允许普通镶嵌）；② 底材部位类型精确匹配；③ 总孔数精确等于配方符文数；④ 零宝珠混插且按配方顺序镶满。'
    );

    const slotFilterBar = `
      <div class="pd-ws-seg-bar mb-2" role="group" aria-label="带孔装备部位筛选">
        ${(
          [
            ['all', '全部'],
            ['weapon', '武器'],
            ['shield', '盾牌'],
            ['armor', '头甲'],
          ] as const
        )
          .map(
            ([k, lbl]) => `
            <button
              type="button"
              data-ws-rw-slot="${k}"
              data-ws-seg-active="${this.rwSlotFilter === k ? '1' : '0'}"
              class="pd-ws-seg-btn pd-ws-btn-compact"
            >${lbl}</button>
          `
          )
          .join('')}
      </div>
    `;

    const slotsVisualHtml = host
      ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${sockEval.slots
            .map(sl => {
              const borderCls =
                sl.state === 'rune'
                  ? 'border-[#A9894D] bg-[#1D170E]'
                  : sl.state === 'jewel'
                    ? 'border-[#B69AD9] bg-[#1A1422]'
                    : sl.suggestedRuneId
                      ? 'border-dashed border-[#E6CF9E] bg-[#19150E]'
                      : 'border-[#3A3023] bg-[#0D0C0B]';
              return `
                <div class="p-2.5 rounded border ${borderCls} mono-num">
                  <div class="text-xs font-bold ${sl.state === 'rune' ? 'q-rune' : sl.state === 'jewel' ? 'text-[#B69AD9]' : 'text-[#E6CF9E]'}">
                    #${sl.index + 1} · ${escapeHtml(sl.label)}
                  </div>
                  <div class="pd-ws-helper-text mt-0.5">${escapeHtml(sl.subLabel)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    let subPaneHtml = '';
    if (this.rwSubPane === 'runes') {
      const base = host ? BASES[host.baseId] : null;
      const slotType = base ? (base.slot === 'shield' ? 'shield' : base.baseDamage ? 'weapon' : 'armor') : 'weapon';
      const runesList = RUNES.filter((r: any) => !this.rwRunesOwnedOnly || (Game.drawer?.runes?.[r.id] || 0) > 0);
      subPaneHtml = `
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="pd-ws-helper-text">
              ${
                !host
                  ? '请先选择带孔装备后再点击符文镶入（浏览不扣材料）。'
                  : sockEval.canOrdinarySocket
                    ? `点击符文卡立即按序镶入第 ${sockEval.usedSockets + 1} 槽（当前生效部位：${slotType === 'shield' ? '盾牌' : slotType === 'weapon' ? '武器' : '防具'}属性）。`
                    : escapeHtml(sockEval.ordinaryBlockReason)
              }
            </span>
            <button
              type="button"
              data-ws-rw-toggle-owned="1"
              class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
            >
              ${this.rwRunesOwnedOnly ? '显示全部 33 号符文' : '仅显示有库存符文'}
            </button>
          </div>
          ${
            host && !sockEval.canOrdinarySocket
              ? `<div class="pd-ws-disable-reason">${escapeHtml(sockEval.ordinaryBlockReason)}</div>`
              : ''
          }
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1">
            ${
              runesList.length === 0
                ? '<div class="pd-ws-secondary-panel pd-ws-helper-text col-span-full">当前暂无已持有符文，可切换显示全部 33 号符文或在远征中刷取。</div>'
                : runesList
                    .map((r: any) => {
                      const cnt = Number(Game.drawer?.runes?.[r.id]) || 0;
                      const [st, val] = r.eff[slotType];
                      const canClick = Boolean(host && sockEval.canOrdinarySocket && cnt > 0);
                      const isSuggested = sockEval.slots[sockEval.usedSockets]?.suggestedRuneId === r.id;
                      return `
                        <button
                          type="button"
                          data-insert-rune="${escapeHtml(r.id)}"
                          ${!canClick ? 'disabled' : ''}
                          class="insert-rune-btn pd-ws-cand-card mono-num ${isSuggested ? 'border-[#E6CF9E]' : ''} ${!canClick ? 'opacity-45 cursor-not-allowed' : ''}"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-bold q-rune">${isSuggested ? '★ ' : ''}${escapeHtml(r.name)}</span>
                            <span class="text-xs ${cnt > 0 ? 'text-[#86B47A] font-bold' : 'text-[#A79C8A]'}">库存 ×${cnt}</span>
                          </div>
                          <div class="pd-ws-helper-text mt-0.5">${escapeHtml(formatStatLine(st, val))}</div>
                        </button>
                      `;
                    })
                    .join('')
            }
          </div>
        </div>
      `;
    } else if (this.rwSubPane === 'jewels') {
      const ownedStatic = HORADRIC_JEWELS.filter((jw: any) => (Number(Game.drawer?.jewels?.[jw.id]) || 0) > 0);
      const sortedCustom = [...customJewels].sort(
        (a: any, b: any) => (b.rollQualityPct ?? 50) - (a.rollQualityPct ?? 50)
      );
      subPaneHtml = `
        <div class="space-y-2.5">
          <div class="pd-ws-helper-text">
            注意：在普通/超强空白底材中镶入宝珠会占用孔槽并阻止形成符文之语，但对暗金、套装、亮金、手工装备及散装插槽可直接赋予宝珠属性。
          </div>
          ${
            host && !sockEval.canOrdinarySocket
              ? `<div class="pd-ws-disable-reason">${escapeHtml(sockEval.ordinaryBlockReason)}</div>`
              : ''
          }
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
            ${
              ownedStatic.length === 0 && sortedCustom.length === 0
                ? '<div class="pd-ws-secondary-panel pd-ws-helper-text col-span-full">当前无可用宝珠库存，可前往「圣物造物 → 宝珠雕琢 / 基石凝练」制作。</div>'
                : [
                    ...ownedStatic.map((jw: any) => {
                      const jCnt = Number(Game.drawer?.jewels?.[jw.id]) || 0;
                      const canClick = Boolean(host && sockEval.canOrdinarySocket && jCnt > 0);
                      return `
                        <button
                          type="button"
                          data-insert-jewel="${escapeHtml(jw.id)}"
                          ${!canClick ? 'disabled' : ''}
                          class="insert-jewel-btn pd-ws-cand-card mono-num ${!canClick ? 'opacity-45 cursor-not-allowed' : ''}"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-bold ${jw.cls || 'q-unique'}">❖ ${escapeHtml(jw.name)}</span>
                            <span class="text-xs text-[#86B47A] font-bold">库存 ×${jCnt}</span>
                          </div>
                          <div class="pd-ws-helper-text mt-0.5">${escapeHtml(jw.desc)}</div>
                        </button>
                      `;
                    }),
                    ...sortedCustom.map((cj: any) => {
                      const jCls = cj.tier === 'keystone' ? 'q-keystone' : cj.tier === 'unique' ? 'q-unique' : 'q-rare';
                      const canClick = Boolean(host && sockEval.canOrdinarySocket);
                      return `
                        <button
                          type="button"
                          data-insert-jewel="${escapeHtml(cj.uid)}"
                          ${!canClick ? 'disabled' : ''}
                          class="insert-jewel-btn pd-ws-cand-card mono-num ${!canClick ? 'opacity-45 cursor-not-allowed' : ''}"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-bold ${jCls}">❖ ${escapeHtml(cj.name)}</span>
                            <span class="pd-ws-helper-text">${cj.rollQualityPct ?? 50}%</span>
                          </div>
                          <div class="pd-ws-helper-text mt-0.5">${escapeHtml(cj.desc)}</div>
                        </button>
                      `;
                    }),
                  ].join('')
            }
          </div>
        </div>
      `;
    } else {
      // 配方图鉴与多配方前缀反查 (§5.1 + P2 V03)
      const listToShow = this.rwCodexShowAll || !host
        ? [...rwDiag.compatibleRecipes, ...rwDiag.otherRecipes]
        : rwDiag.compatibleRecipes.length > 0
          ? rwDiag.compatibleRecipes
          : rwDiag.otherRecipes;

      subPaneHtml = `
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <input
              id="inpWsRwCodexSearch"
              type="search"
              value="${escapeHtml(this.rwCodexQuery)}"
              placeholder="搜索符语名称、符文号或词缀..."
              class="px-3 py-2 rounded bg-[#0D0C0B] border border-[#3A3023] text-sm text-[#E6CF9E] min-w-[200px] flex-1"
            />
            <button
              type="button"
              data-ws-rw-toggle-all="1"
              class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
            >
              ${this.rwCodexShowAll || !host ? '仅看当前底材适配配方' : `查看全部 44 条符语速查`}
            </button>
          </div>
          <div class="pd-ws-helper-text">
            当前底材可完成配方：<strong class="text-[#E6CF9E]">${rwDiag.compatibleRecipes.length}</strong> 条（点击「设为参考配方」仅在上方空槽标示下一枚建议符文，绝不自动扣除或自动镶嵌）。
          </div>
          <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
            ${
              listToShow.length === 0
                ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">未匹配到对应符文之语配方。</div>'
                : listToShow
                    .map(d => {
                      const isRef = this.rwReferenceId === d.rw.id;
                      const seqText = d.rw.seq.map((rid: string) => RUNE_MAP[rid]?.name || rid).join(' + ');
                      const missList = d.remainingQuoteRows
                        .filter(r => !r.ok)
                        .map(r => `${r.label} 缺 ${r.deficit}`)
                        .join(' · ');
                      return `
                        <div class="pd-ws-secondary-panel border ${d.canCompleteOnThisHost ? 'border-[#A9894D]' : 'border-[#3A3023] opacity-85'} space-y-1.5">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="pd-ws-item-title q-unique">${escapeHtml(d.rw.name)} <span class="pd-ws-helper-text mono-num">(${d.rw.seq.length} 孔 · 成装 Lv.${d.maxReqLvl})</span></span>
                            <span class="text-xs mono-num font-semibold ${d.canCompleteOnThisHost && d.allRemainingOwned && d.equippedLevelOk ? 'text-[#86B47A]' : 'text-[#A79C8A]'}">
                              ${escapeHtml(d.statusTag)}
                            </span>
                          </div>
                          <div class="text-xs mono-num text-[#E6CF9E]">顺序：${escapeHtml(seqText)}</div>
                          <div class="pd-ws-helper-text">${escapeHtml(d.rw.desc)}</div>
                          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#3A3023]">
                            <span class="pd-ws-helper-text mono-num ${missList ? 'text-[#D16B61]' : ''}">
                              ${escapeHtml(d.reasonDetail)}
                            </span>
                            ${
                              d.canCompleteOnThisHost
                                ? `<button
                                    type="button"
                                    data-ws-rw-ref="${escapeHtml(isRef ? '' : d.rw.id)}"
                                    class="pd-ws-btn ${isRef ? 'pd-ws-btn-primary' : 'pd-ws-btn-secondary'} pd-ws-btn-compact"
                                  >
                                    ${isRef ? '★ 已设为参考（点击取消）' : '设为参考配方'}
                                  </button>`
                                : ''
                            }
                          </div>
                        </div>
                      `;
                    })
                    .join('')
            }
          </div>
        </div>
      `;
    }

    area.innerHTML = `
      ${headerHtml}
      ${staleNotice ? `<div class="pd-ws-disable-reason mb-3">${escapeHtml(staleNotice)}</div>` : ''}
      ${this.renderCompactTargetBarHtml(
        'runeword_host',
        host,
        selectedEntry ? getLocLabel(selectedEntry.loc, selectedEntry.tag) : '',
        candidates.length,
        '请选择一件带孔装备'
      )}
      <div class="pd-ws-split-layout">
        <div class="pd-ws-inline-cand-col space-y-2">
          <div class="flex items-center justify-between">
            <span class="pd-ws-section-title">有孔装备 (${candidates.length})</span>
          </div>
          ${slotFilterBar}
          <div class="pd-ws-cand-list">
            ${
              candidates.length === 0
                ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('runeword'))}</div>`
                : candidates.map(c => this.renderCandidateCardHtml('runeword', c)).join('')
            }
          </div>
        </div>

        <div class="space-y-4 min-w-0">
          ${
            host
              ? `
                <div class="pd-ws-secondary-panel space-y-3">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div class="pd-ws-item-title ${_wsDeps?.qualityCssClass(host) || ''}">
                        ${host.locked ? '🔒 ' : ''}${escapeHtml(host.displayName)}${host.ethereal ? ' <span class="q-eth text-xs">[无形]</span>' : ''}
                      </div>
                      <div class="pd-ws-helper-text mono-num mt-0.5">
                        来源：${escapeHtml(getLocLabel(loc, selectedEntry?.tag))} · 品质：${escapeHtml(host.quality)} · 插槽已用：<strong>${sockEval.usedSockets} / ${sockEval.totalSockets}</strong> 孔（含宝珠）
                      </div>
                    </div>
                    ${
                      rwDiag.compatibleRecipes.length > 0
                        ? `<span class="pd-ws-res-chip text-[#86B47A] mono-num">可匹配 ${rwDiag.compatibleRecipes.length} 条符语</span>`
                        : `<span class="pd-ws-res-chip mono-num">${host.activeRunewordId ? '成品符语' : '散装插槽态'}</span>`
                    }
                  </div>

                  <div class="pd-ws-helper-text p-2.5 rounded bg-[#151310] border border-[#3A3023]">
                    ${escapeHtml(rwDiag.qualityRuleExplain)}
                  </div>

                  ${slotsVisualHtml}

                  <div class="space-y-0.5 text-xs mono-num border-t border-[#3A3023] pt-2">
                    ${
                      (host.modifiers || []).length > 0
                        ? host.modifiers
                            .map((m: any) => `<div class="q-magic">${escapeHtml(formatStatLine(m.stat, m.value, host))}</div>`)
                            .join('')
                        : '<div class="pd-ws-helper-text">当前无附加词缀（空白底材，等待按序镶入）</div>'
                    }
                  </div>
                </div>
              `
              : `
                <div class="pd-ws-secondary-panel space-y-1.5">
                  <div class="pd-ws-item-title text-[#E6CF9E]">尚未选定带孔装备</div>
                  <div class="pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('runeword'))}（下方仍可随时切换「配方图鉴」查阅全部 44 条符文之语顺序与缺口）。</div>
                </div>
              `
          }

          <div class="pd-ws-primary-panel space-y-3">
            <div class="pd-ws-seg-bar" role="tablist" aria-label="镶嵌材料与配方切换">
              <button
                type="button"
                data-ws-rw-pane="runes"
                data-ws-seg-active="${this.rwSubPane === 'runes' ? '1' : '0'}"
                class="pd-ws-seg-btn"
              >符文抽屉</button>
              <button
                type="button"
                data-ws-rw-pane="jewels"
                data-ws-seg-active="${this.rwSubPane === 'jewels' ? '1' : '0'}"
                class="pd-ws-seg-btn"
              >宝珠收纳 (${staticJewelCnt + customJewels.length})</button>
              <button
                type="button"
                data-ws-rw-pane="codex"
                data-ws-seg-active="${this.rwSubPane === 'codex' ? '1' : '0'}"
                class="pd-ws-seg-btn"
              >配方图鉴 ${host && rwDiag.compatibleRecipes.length > 0 ? `(${rwDiag.compatibleRecipes.length})` : '(44)'}</button>
            </div>
            ${subPaneHtml}
          </div>

          ${
            host
              ? `
                <div class="pd-ws-secondary-panel border border-[#5B2B26] space-y-2.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="pd-ws-item-title text-[#D16B61]">次级危险操作 · 15# 海尔洗空插槽</div>
                      <div class="pd-ws-helper-text">
                        保留装备本体与原有基底/固有词缀，但孔内当前已镶嵌的符文与宝珠将被永久销毁（不退回材料匣）。
                      </div>
                    </div>
                  </div>
                  ${
                    sockEval.destroyedItemsList.length > 0
                      ? `<div class="text-xs mono-num text-[#F2B5AE]">洗孔将永久销毁：${escapeHtml(sockEval.destroyedItemsList.join('、'))}</div>`
                      : ''
                  }
                  ${renderQuoteTableHtml(sockEval.helQuoteRows)}
                  ${
                    !sockEval.canHelUnsocket && sockEval.helBlockReason
                      ? `<div class="pd-ws-disable-reason">${escapeHtml(sockEval.helBlockReason)}</div>`
                      : ''
                  }
                  <div class="flex justify-end">
                    <button
                      type="button"
                      id="btnHelUnsocket"
                      ${!sockEval.canHelUnsocket ? 'disabled' : ''}
                      class="pd-ws-btn pd-ws-btn-danger"
                    >
                      洗空全部插槽（需确认）
                    </button>
                  </div>
                </div>
              `
              : ''
          }

          ${renderLastResultHtml(this.lastResultByTab.runeword)}
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 5.2 打孔升阶 · `cube_socket`
  // ==========================================================================

  renderCubeSocketPage(area: HTMLElement): void {
    const { candidates, selectedEntry, staleNotice } = this.resolveActiveHostForTab('cube_socket');
    const host = selectedEntry?.item || null;
    const loc = selectedEntry?.loc || 'bag';
    const foundFull = host ? findItemAnywhere(host.uid) : null;

    const vouchers = getOwnedMaterialCount('larzuk_voucher');
    const headerHtml = this.renderPageHeaderHtml(
      'cube_socket',
      `
        <span class="pd-ws-res-chip">拉苏克打孔券：<strong class="text-[#E6CF9E]">${vouchers}</strong></span>
        <span class="pd-ws-res-chip">永恒余烬：<strong class="q-fused">${getOwnedMaterialCount('eternal_ember')}</strong></span>
        <span class="pd-ws-res-chip">铁匠碎块：<strong>${getOwnedMaterialCount('blacksmith_shard')}</strong></span>
      `,
      '页内分为「装备打孔」与「底材升阶」两套独立候选：方块 1d6 打孔投出大于底材上限的点数将全部截断合算为最大孔数（并非各孔等概率），且仅适用于普通白灰底材；底材升阶支持暗金、套装、亮金、手工橙装沿「普通 → 扩展 → 精华」两段晋升。'
    );

    const subModeBar = `
      <div class="pd-ws-seg-bar mb-3" role="tablist" aria-label="打孔或底材升阶模式">
        <button
          type="button"
          data-ws-cube-submode="socket"
          data-ws-seg-active="${this.cubeSubMode === 'socket' ? '1' : '0'}"
          class="pd-ws-seg-btn"
        >装备打孔</button>
        <button
          type="button"
          data-ws-cube-submode="upgrade"
          data-ws-seg-active="${this.cubeSubMode === 'upgrade' ? '1' : '0'}"
          class="pd-ws-seg-btn"
        >底材升阶（普通→扩展→精华）</button>
      </div>
    `;

    let rightBodyHtml = '';
    if (this.cubeSubMode === 'socket') {
      const sp = evaluateCubeSocketPreview(host);
      rightBodyHtml = !host
        ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('cube_socket'))}</div>`
        : `
          <div class="pd-ws-secondary-panel space-y-2">
            <div class="pd-ws-item-title ${_wsDeps?.qualityCssClass(host) || ''}">
              ${host.locked ? '🔒 ' : ''}${escapeHtml(host.displayName)}${host.ethereal ? ' <span class="q-eth text-xs">[无形]</span>' : ''}
            </div>
            <div class="pd-ws-helper-text mono-num">
              当前孔数：${host.sockets || 0} 孔 · 底材最大上限：<strong>${sp.maxSoc} 孔</strong> · 品质：${escapeHtml(host.quality)} · 来源：${escapeHtml(getLocLabel(loc, selectedEntry?.tag))}
            </div>
          </div>

          <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <!-- 方案 A：方块 1d6 随机打孔 -->
            <div class="pd-ws-primary-panel space-y-3 flex flex-col justify-between">
              <div class="space-y-2.5">
                <div class="pd-ws-section-title">方案一 · 赫拉迪姆方块 1d6 投骰打孔</div>
                <div class="pd-ws-helper-text">
                  投掷 1~6 点骰子，超出底材上限 (${sp.maxSoc} 孔) 的骰点全部截断折算为 ${sp.maxSoc} 孔（受上限截断，各孔数并非等概率）：
                </div>
                <div class="flex flex-wrap gap-1.5 mono-num">
                  ${sp.cubeDist
                    .map(
                      d => `
                      <span class="pd-ws-res-chip ${d.soc === sp.maxSoc ? 'border-[#A9894D] text-[#E6CF9E] font-bold' : ''}">
                        ${d.soc} 孔：${d.pct}%
                      </span>
                    `
                    )
                    .join('')}
                </div>
                ${renderQuoteTableHtml(sp.cubeQuote.rows, ['资格限制：仅限未腐化、0 孔的普通 (Normal) 白板或无形灰板'])}
                ${!sp.cubeEligible ? `<div class="pd-ws-disable-reason">${escapeHtml(sp.cubeBlockReason)}</div>` : ''}
              </div>
              <button
                type="button"
                id="btnCubeRollSockets"
                ${!sp.cubeEligible ? 'disabled' : ''}
                class="pd-ws-btn pd-ws-btn-primary w-full"
              >
                执行方块 1d6 打孔
              </button>
            </div>

            <!-- 方案 B：第五幕拉苏克任务打孔 -->
            <div class="pd-ws-primary-panel space-y-3 flex flex-col justify-between">
              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="pd-ws-section-title">方案二 · 第五幕拉苏克任务打孔</span>
                  <span class="pd-ws-res-chip mono-num">任务余次：${sp.larzukVouchers} 张</span>
                </div>
                <div class="p-2.5 rounded bg-[#1C1915] border border-[#3A3023] text-xs mono-num text-[#E6CF9E]">
                  预期结果：${escapeHtml(sp.larzukOutcomeText)}
                </div>
                ${renderQuoteTableHtml(sp.larzukQuote.rows, [
                  sp.larzukVouchers > 0
                    ? `优先消耗免费任务打孔券（当前剩余 ${sp.larzukVouchers} 张，不扣永恒余烬）`
                    : '当前任务打孔券余次为 0（首通各难度第五幕可获赠），本次将消耗 1 枚永恒余烬代付',
                ])}
                ${!sp.larzukEligible ? `<div class="pd-ws-disable-reason">${escapeHtml(sp.larzukBlockReason)}</div>` : ''}
              </div>
              <button
                type="button"
                id="btnLarzukSocket"
                ${!sp.larzukEligible ? 'disabled' : ''}
                class="pd-ws-btn pd-ws-btn-primary w-full"
              >
                执行拉苏克任务打孔
              </button>
            </div>
          </div>
        `;
    } else {
      const up = evaluateBaseUpgradePreview(host, loc, foundFull?.loc === 'equipped' ? foundFull.slot : undefined);
      rightBodyHtml = !host
        ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('cube_socket'))}</div>`
        : `
          <div class="pd-ws-primary-panel space-y-3">
            <div>
              <div class="pd-ws-item-title ${_wsDeps?.qualityCssClass(host) || ''}">
                ${host.locked ? '🔒 ' : ''}${escapeHtml(host.displayName)}${host.ethereal ? ' <span class="q-eth text-xs">[无形]</span>' : ''}
              </div>
              <div class="pd-ws-helper-text mono-num mt-0.5">
                来源：${escapeHtml(getLocLabel(loc, selectedEntry?.tag))} · 保留原有全部词缀、已开孔数与镶嵌物
              </div>
            </div>

            <!-- 普通 → 扩展 → 精华路径 -->
            <div class="p-3 rounded bg-[#1C1915] border border-[#3A3023] space-y-2">
              <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">底材阶位演进路径</div>
              <div class="flex flex-wrap items-center gap-2 mono-num text-xs">
                ${up.chainNodes
                  .map(
                    (nd, idx) => `
                    ${idx > 0 ? '<span class="text-[#A79C8A]">→</span>' : ''}
                    <span class="px-2.5 py-1.5 rounded border ${
                      nd.isCurrent
                        ? 'border-[#A9894D] bg-[#2A2113] text-[#E6CF9E] font-bold'
                        : nd.isNext
                          ? 'border-[#86B47A] bg-[#162116] text-[#86B47A] font-bold'
                          : 'border-[#3A3023] bg-[#151310] text-[#A79C8A]'
                    }">
                      [${escapeHtml(nd.tierLabel)}] ${escapeHtml(nd.name)}${nd.isCurrent ? ' (当前)' : nd.isNext ? ' (下一阶)' : ''}
                    </span>
                  `
                  )
                  .join('')}
              </div>
            </div>

            ${
              up.spec
                ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mono-num text-xs">
                    <div class="pd-ws-secondary-panel space-y-1">
                      <div class="pd-ws-helper-text">升阶前底材与门槛</div>
                      <div>${escapeHtml(up.curMetricLabel)}</div>
                      <div class="text-[#A79C8A]">需求：${escapeHtml(up.curReqLabel)}</div>
                    </div>
                    <div class="pd-ws-secondary-panel border border-[#A9894D] space-y-1">
                      <div class="pd-ws-helper-text text-[#E6CF9E]">升阶后底材与门槛</div>
                      <div class="text-[#86B47A] font-semibold">${escapeHtml(up.nextMetricRangeLabel)}</div>
                      <div class="${up.wearWarning ? 'text-[#D16B61] font-bold' : 'text-[#E6CF9E]'}">需求：${escapeHtml(up.nextReqLabel)}</div>
                    </div>
                  </div>
                  ${
                    up.wearWarning
                      ? `<div class="pd-ws-disable-reason font-semibold">⚠ ${escapeHtml(up.wearWarning)}</div>`
                      : ''
                  }
                  ${renderQuoteTableHtml(up.quote.rows)}
                  ${!up.canUpgrade && up.blockReason && !up.wearWarning ? `<div class="pd-ws-disable-reason">${escapeHtml(up.blockReason)}</div>` : ''}
                  <div class="pd-ws-sticky-action-bar flex justify-end">
                    <button
                      type="button"
                      id="btnExecuteBaseUpgrade"
                      data-ws-upgrade-uid="${escapeHtml(host.uid)}"
                      ${!up.canUpgrade ? 'disabled' : ''}
                      class="pd-ws-btn pd-ws-btn-primary w-full sm:w-auto"
                    >
                      ⬆ ${escapeHtml(up.spec.btnLabel)}
                    </button>
                  </div>
                `
                : `<div class="pd-ws-disable-reason">${escapeHtml(up.blockReason)}</div>`
            }
          </div>
        `;
    }

    area.innerHTML = `
      ${headerHtml}
      ${subModeBar}
      ${staleNotice ? `<div class="pd-ws-disable-reason mb-3">${escapeHtml(staleNotice)}</div>` : ''}
      ${this.renderCompactTargetBarHtml(
        'cube_socket_host',
        host,
        selectedEntry ? getLocLabel(selectedEntry.loc, selectedEntry.tag) : '',
        candidates.length,
        this.cubeSubMode === 'socket' ? '请选择一件 0 孔装备' : '请选择一件装备检视升阶路径'
      )}
      <div class="pd-ws-split-layout">
        <div class="pd-ws-inline-cand-col space-y-2">
          <div class="pd-ws-section-title">
            ${this.cubeSubMode === 'socket' ? `可打孔候选 (${candidates.length})` : `升阶检视列表 (${candidates.length})`}
          </div>
          <div class="pd-ws-cand-list">
            ${
              candidates.length === 0
                ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('cube_socket'))}</div>`
                : candidates.map(c => this.renderCandidateCardHtml('cube_socket', c)).join('')
            }
          </div>
        </div>
        <div class="space-y-4 min-w-0">
          ${rightBodyHtml}
          ${renderLastResultHtml(this.lastResultByTab.cube_socket)}
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 5.3 潜能洗练 · `fp`
  // ==========================================================================

  renderFpPage(area: HTMLElement): void {
    const { candidates, selectedEntry, staleNotice } = this.resolveActiveHostForTab('fp');
    const host = selectedEntry?.item || null;
    const loc = selectedEntry?.loc || 'bag';
    const fpPrev = evaluateFpCraftPreview(host, this.fpPlanMode);

    const headerHtml = this.renderPageHeaderHtml(
      'fp',
      `
        <span class="pd-ws-res-chip">奥术粉尘：<strong class="text-sky-300">${getOwnedMaterialCount('arcane_dust')}</strong></span>
        <span class="pd-ws-res-chip">铁匠碎块：<strong class="text-[#E6CF9E]">${getOwnedMaterialCount('blacksmith_shard')}</strong></span>
      `,
      '先选择洗练方案核对保留项与重铸范围，再点击底部主按钮执行（切换方案仅更新预览，不扣材料）。手工橙装的固定基底词缀（固有）在任何方案下均永久锁定保留。'
    );

    const planLabels: Record<FpCraftModeId, { title: string; sub: string }> = {
      lock_prefix: { title: '锁前缀 · 重铸后缀', sub: '保留前缀与橙装固有，重抽后缀 (10尘+3碎块)' },
      lock_suffix: { title: '锁后缀 · 重铸前缀', sub: '保留后缀与橙装固有，重抽前缀 (10尘+3碎块)' },
      divine: { title: '神圣重洗数值', sub: '保留全部词缀种类，仅重随数值区间 (6尘+1碎块)' },
    };

    area.innerHTML = `
      ${headerHtml}
      ${staleNotice ? `<div class="pd-ws-disable-reason mb-3">${escapeHtml(staleNotice)}</div>` : ''}
      ${this.renderCompactTargetBarHtml(
        'fp_host',
        host,
        selectedEntry ? getLocLabel(selectedEntry.loc, selectedEntry.tag) : '',
        candidates.length,
        '请选择一件亮金或手工橙装'
      )}
      <div class="pd-ws-split-layout">
        <div class="pd-ws-inline-cand-col space-y-2">
          <div class="pd-ws-section-title">可洗练装备 (${candidates.length})</div>
          <div class="pd-ws-cand-list">
            ${
              candidates.length === 0
                ? `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('fp'))}</div>`
                : candidates.map(c => this.renderCandidateCardHtml('fp', c)).join('')
            }
          </div>
        </div>

        <div class="space-y-4 min-w-0">
          ${
            host
              ? `
                <div class="pd-ws-primary-panel space-y-3.5">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div class="pd-ws-item-title ${_wsDeps?.qualityCssClass(host) || ''}">
                        ${host.locked ? '🔒 ' : ''}${escapeHtml(host.displayName)}
                      </div>
                      <div class="pd-ws-helper-text mono-num">
                        来源：${escapeHtml(getLocLabel(loc, selectedEntry?.tag))} · 物品等级 ilvl ${host.ilvl || 1} / 词缀等级 alvl ${host.alvl || host.ilvl || 1}
                      </div>
                    </div>
                  </div>

                  <!-- §5.3 当前 FP、单次消耗范围、免消耗概率放在词缀上方，不使用无依据的百分比进度条 -->
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 mono-num text-xs">
                    <div class="pd-ws-secondary-panel">
                      <div class="pd-ws-helper-text">当前剩余锻造潜能</div>
                      <div class="text-base font-bold ${fpPrev.isSealed ? 'text-[#D16B61]' : 'text-[#E6CF9E]'}">${fpPrev.fp} FP</div>
                    </div>
                    <div class="pd-ws-secondary-panel">
                      <div class="pd-ws-helper-text">单次潜能消耗范围</div>
                      <div class="font-bold text-[#D4CAB9]">${escapeHtml(fpPrev.fpCostRangeLabel)}</div>
                    </div>
                    <div class="pd-ws-secondary-panel">
                      <div class="pd-ws-helper-text">赫拉迪姆免耗暴击</div>
                      <div class="font-bold text-[#86B47A]">${fpPrev.freeCritPct}% 概率 0 FP 消耗</div>
                    </div>
                  </div>

                  ${
                    fpPrev.isSealed
                      ? `<div class="pd-ws-disable-reason font-semibold">🔒 ${escapeHtml(fpPrev.sealedReason)}</div>`
                      : ''
                  }

                  <!-- 方案选择（仅选方案，不触发即时扣费！） -->
                  <div class="space-y-1.5">
                    <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">第一步：选择洗练方案（点击切换预览，不扣材料）</div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="潜能洗练方案">
                      ${(['lock_prefix', 'lock_suffix', 'divine'] as FpCraftModeId[])
                        .map(
                          m => `
                          <button
                            type="button"
                            data-ws-fp-plan="${m}"
                            role="radio"
                            aria-checked="${this.fpPlanMode === m ? 'true' : 'false'}"
                            data-ws-seg-active="${this.fpPlanMode === m ? '1' : '0'}"
                            class="pd-ws-seg-btn text-left p-2.5"
                          >
                            <div class="font-bold">${this.fpPlanMode === m ? '◆ ' : ''}${escapeHtml(planLabels[m].title)}</div>
                            <div class="pd-ws-helper-text mt-0.5 font-normal">${escapeHtml(planLabels[m].sub)}</div>
                          </button>
                        `
                        )
                        .join('')}
                    </div>
                  </div>

                  <!-- 真实词缀来源标注与当前方案影响范围 -->
                  <div class="space-y-1.5">
                    <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">第二步：核对当前词缀真实来源与「${escapeHtml(planLabels[this.fpPlanMode].title)}」影响范围</div>
                    <div class="space-y-1.5 mono-num">
                      ${
                        fpPrev.affixRows.length === 0
                          ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">该装备当前无词缀记录。</div>'
                          : fpPrev.affixRows
                              .map(row => {
                                const originBadgeCls =
                                  row.originKind === 'innate'
                                    ? 'bg-[#2C1D0E] border-[#E08A3C] q-crafted'
                                    : row.originKind === 'prefix'
                                      ? 'bg-[#17212B] border-[#5B8DB8] text-sky-200'
                                      : row.originKind === 'suffix'
                                        ? 'bg-[#251D29] border-[#9F7EC2] text-purple-200'
                                        : 'bg-[#1C1915] border-[#574938] text-[#A79C8A]';
                                const dispCls =
                                  row.disposition === 'kept'
                                    ? 'text-[#86B47A] font-semibold'
                                    : row.disposition === 'reroll_value'
                                      ? 'text-[#E6CF9E] font-semibold'
                                      : 'text-[#D16B61] font-semibold';
                                return `
                                  <div class="p-2.5 rounded border ${row.disposition === 'kept' ? 'border-[#3A4B34] bg-[#141A13]' : 'border-[#4B3928] bg-[#1C1712]'} flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div class="flex flex-wrap items-center gap-2 min-w-0">
                                      <span class="px-2 py-0.5 rounded border text-[12px] font-bold shrink-0 ${originBadgeCls}">
                                        ${escapeHtml(row.originLabel)}
                                      </span>
                                      <span class="text-[#E6CF9E]">${escapeHtml(row.formattedLine)}</span>
                                    </div>
                                    <span class="${dispCls} shrink-0">${escapeHtml(row.dispositionLabel)}</span>
                                  </div>
                                `;
                              })
                              .join('')
                      }
                    </div>
                  </div>

                  ${renderQuoteTableHtml(fpPrev.quote.rows)}
                  ${!fpPrev.canExecute && !fpPrev.isSealed ? `<div class="pd-ws-disable-reason">${escapeHtml(fpPrev.blockReason)}</div>` : ''}

                  <div class="pd-ws-sticky-action-bar flex justify-end">
                    <button
                      type="button"
                      id="btnExecuteFpCraft"
                      ${!fpPrev.canExecute ? 'disabled' : ''}
                      class="pd-ws-btn pd-ws-btn-primary w-full sm:w-auto"
                    >
                      执行「${escapeHtml(planLabels[this.fpPlanMode].title)}」
                    </button>
                  </div>
                </div>
              `
              : `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('fp'))}</div>`
          }

          ${renderLastResultHtml(this.lastResultByTab.fp)}
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 5.4 手工铸造 · `caster_craft`
  // ==========================================================================

  renderCasterCraftPage(area: HTMLElement): void {
    const headerHtml = this.renderPageHeaderHtml(
      'caster_craft',
      `
        <span class="pd-ws-res-chip">奥术粉尘：<strong class="text-sky-300">${getOwnedMaterialCount('arcane_dust')}</strong></span>
        <span class="pd-ws-res-chip">铁匠碎块：<strong class="text-[#E6CF9E]">${getOwnedMaterialCount('blacksmith_shard')}</strong></span>
      `,
      '手工橙装自动写入 26~38 点锻造潜能 (FP) 并存入当前共享域仓库，后续可前往「潜能洗练」继续锁词精铸；套装转化仅消耗背包或仓库中未上锁的闲置绿装部件，按同家族稀有度权重随机重铸为该套装的其他部位。'
    );

    const subModeBar = `
      <div class="pd-ws-seg-bar mb-3" role="tablist" aria-label="手工铸造子功能">
        <button
          type="button"
          data-ws-caster-submode="orange"
          data-ws-seg-active="${this.casterSubMode === 'orange' ? '1' : '0'}"
          class="pd-ws-seg-btn"
        >橙装制作（施法 / 鲜血 / 圣护）</button>
        <button
          type="button"
          data-ws-caster-submode="set_convert"
          data-ws-seg-active="${this.casterSubMode === 'set_convert' ? '1' : '0'}"
          class="pd-ws-seg-btn"
        >套装转化（同套其他部位）</button>
      </div>
    `;

    if (this.casterSubMode === 'orange') {
      // 确保所选配方始终隶属当前系列，切换系列绝不残留旧系列报价！
      const seriesRecipes = ORANGE_CRAFT_RECIPES.filter(r => r.series === this.orangeSeries);
      if (!seriesRecipes.some(r => r.id === this.orangeRecipeId)) {
        this.orangeRecipeId = seriesRecipes[0].id;
      }
      const prev = evaluateOrangeCraftPreview(this.orangeRecipeId);
      const latestCrafted =
        Stage6Runtime.lastCraftedItem || Stage6Runtime.lastCraftedBlood || Stage6Runtime.lastCraftedAmulet || null;
      const latestFound = latestCrafted ? findItemAnywhere(latestCrafted.uid) : null;

      area.innerHTML = `
        ${headerHtml}
        ${subModeBar}
        <div class="space-y-4">
          <div class="pd-ws-primary-panel space-y-4">
            <div class="space-y-2">
              <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">1. 选择手工系列</div>
              <div class="pd-ws-seg-bar">
                ${(
                  [
                    ['caster', '施法系列（FCR / 法力 / 技能 / 穿透）'],
                    ['blood', '鲜血系列（吸血 / 压碎CB / 撕裂 / 高跑）'],
                    ['safety', '圣护系列（高格挡 / 物理减伤 / 全抗）'],
                  ] as const
                )
                  .map(
                    ([sid, lbl]) => `
                    <button
                      type="button"
                      data-ws-orange-series="${sid}"
                      data-ws-seg-active="${this.orangeSeries === sid ? '1' : '0'}"
                      class="pd-ws-seg-btn"
                    >${lbl}</button>
                  `
                  )
                  .join('')}
              </div>
            </div>

            <div class="space-y-2">
              <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">2. 选择铸造部位</div>
              <div class="pd-ws-seg-bar">
                ${seriesRecipes
                  .map(
                    r => `
                    <button
                      type="button"
                      data-ws-orange-recipe="${r.id}"
                      data-ws-seg-active="${this.orangeRecipeId === r.id ? '1' : '0'}"
                      class="pd-ws-seg-btn"
                    >${escapeHtml(r.slotLabel)} · ${escapeHtml(r.title)}</button>
                  `
                  )
                  .join('')}
              </div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div class="pd-ws-secondary-panel space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="pd-ws-item-title q-crafted">${escapeHtml(prev.spec.title)}</span>
                  <span class="pd-ws-res-chip mono-num">底材：${escapeHtml(prev.baseName)}</span>
                </div>
                <div class="pd-ws-helper-text mono-num">${escapeHtml(prev.ilvlFormulaNote)}</div>
                <div class="border-t border-[#3A3023] pt-2 space-y-1">
                  <div class="text-xs font-semibold text-[#E6CF9E]">固定固有属性（橙装锁定基底）：</div>
                  ${prev.spec.fixedModsDesc.map(line => `<div class="text-xs mono-num q-crafted">· ${escapeHtml(line)}</div>`).join('')}
                </div>
                <div class="border-t border-[#3A3023] pt-2 space-y-1">
                  <div class="text-xs font-semibold text-[#D4CAB9]">随机附加词缀池范围：</div>
                  ${prev.spec.randomModsDesc.map(line => `<div class="pd-ws-helper-text mono-num">· ${escapeHtml(line)}</div>`).join('')}
                </div>
              </div>

              <div class="space-y-3 flex flex-col justify-between">
                ${renderQuoteTableHtml(prev.quote.rows, ['产物去向：自动存入当前软/硬核共享域的共享仓库'])}
                ${!prev.canExecute ? `<div class="pd-ws-disable-reason">${escapeHtml(prev.blockReason)}</div>` : ''}
                <div class="pd-ws-sticky-action-bar flex justify-end">
                  <button
                    type="button"
                    id="btnExecuteOrangeCraft"
                    data-ws-exec-orange="${prev.spec.id}"
                    ${!prev.canExecute ? 'disabled' : ''}
                    class="pd-ws-btn pd-ws-btn-primary w-full"
                  >
                    开炉熔铸【${escapeHtml(prev.spec.title)}】
                  </button>
                </div>
              </div>
            </div>
          </div>

          ${
            latestFound
              ? `
                <div class="pd-ws-secondary-panel border border-[#A9894D] space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span class="pd-ws-helper-text">最近出炉且仍在库的手工橙装：</span>
                      <div class="pd-ws-item-title q-crafted">${escapeHtml(latestFound.item.displayName)} <span class="pd-ws-helper-text mono-num">(ilvl ${latestFound.item.ilvl} · ${latestFound.item.forgingPotential} FP · ${escapeHtml(getLocLabel(latestFound.loc))})</span></div>
                    </div>
                    ${
                      latestFound.loc !== 'equipped'
                        ? `<button type="button" data-equip-crafted-uid="${escapeHtml(latestFound.item.uid)}" class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact">一键穿戴至角色</button>`
                        : '<span class="pd-ws-res-chip text-[#86B47A]">已穿戴中</span>'
                    }
                  </div>
                  <div class="text-xs mono-num space-y-0.5">
                    ${(latestFound.item.modifiers || [])
                      .map((m: any) => `<div class="${m.source === 'crafted_fixed' ? 'q-crafted' : 'q-magic'}">${escapeHtml(formatStatLine(m.stat, m.value, latestFound.item))}</div>`)
                      .join('')}
                  </div>
                </div>
              `
              : ''
          }

          ${renderLastResultHtml(this.lastResultByTab.caster_craft)}
        </div>
      `;
      return;
    }

    // 套装转化子页 (§5.4 明确区分当前实际持有 vs 圣杯历史点亮，随机结果绝不写成必得指定缺件)
    const setCheck = evaluateSetConvertPreview(this.setConvertSourceUid);
    if (this.setConvertSourceUid && !setCheck.hasSource) {
      this.setConvertSourceUid = null;
    }
    const setPrev = evaluateSetConvertPreview(this.setConvertSourceUid);

    area.innerHTML = `
      ${headerHtml}
      ${subModeBar}
      ${this.renderCompactTargetBarHtml(
        'set_convert_source',
        setPrev.sourceItem,
        setPrev.sourceLocLabel,
        setPrev.eligibleSources.length,
        '请选择一件未上锁的闲置绿色套装部件'
      )}
      <div class="pd-ws-split-layout">
        <div class="pd-ws-inline-cand-col space-y-2">
          <div class="pd-ws-section-title">闲置未锁绿装 (${setPrev.eligibleSources.length})</div>
          <div class="pd-ws-cand-list">
            ${
              setPrev.eligibleSources.length === 0
                ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">背包与共享仓库中暂无未上锁的闲置绿色套装部件（已穿戴或已上锁部件自动排除保护）。</div>'
                : setPrev.eligibleSources
                    .map(({ item, locLabel }) => {
                      const isSel = this.setConvertSourceUid === item.uid;
                      const def = SET_ITEMS.find((x: any) => x.id === item.setItemId);
                      const famName = def ? SET_FAMILIES[def.setId]?.name || def.setId : '套装';
                      return `
                        <button
                          type="button"
                          data-ws-set-src="${escapeHtml(item.uid)}"
                          data-ws-selected="${isSel ? '1' : '0'}"
                          class="pd-ws-cand-card"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <span class="pd-ws-item-title q-set">${isSel ? '◆ ' : ''}${escapeHtml(item.displayName)}</span>
                            <span class="pd-ws-helper-text mono-num shrink-0">${escapeHtml(locLabel)}</span>
                          </div>
                          <div class="pd-ws-helper-text mt-0.5">${escapeHtml(famName)}</div>
                        </button>
                      `;
                    })
                    .join('')
            }
          </div>
        </div>

        <div class="space-y-4 min-w-0">
          ${
            setPrev.hasSource && setPrev.sourceItem
              ? `
                <div class="pd-ws-primary-panel space-y-3.5">
                  <div>
                    <div class="pd-ws-item-title q-set">${escapeHtml(setPrev.sourceItem.displayName)} <span class="pd-ws-helper-text mono-num">(${escapeHtml(setPrev.sourceLocLabel)} · 转化时将被消耗替换)</span></div>
                    <div class="pd-ws-helper-text mt-0.5">所属套装家族：<strong class="q-set">${escapeHtml(setPrev.familyName)}</strong></div>
                  </div>

                  <div class="pd-ws-secondary-panel space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-bold text-[#E6CF9E]">同套装部件池（严格区分「当前实际持有」与「圣杯历史点亮」）</span>
                      <span class="pd-ws-helper-text mono-num">可转候选 ${setPrev.targetSiblingsCount} 件 · 当前实持缺件 ${setPrev.missingOwnedSiblingsCount} 件</span>
                    </div>
                    <div class="pd-ws-helper-text">
                      规则说明：转化将从下方 <strong>除当前投入部件以外的 ${setPrev.targetSiblingsCount} 个同套部位</strong> 中按套装部件稀有度权重随机重铸 1 件（圣杯历史点亮仅代表曾收集过，不计入当前持有；当同套候选多于 1 件时并非必出指定缺件）。
                    </div>
                    <div class="space-y-1.5 mono-num text-xs">
                      ${setPrev.familyRows
                        .map(
                          r => `
                          <div class="p-2 rounded border ${r.isSourcePiece ? 'border-[#A9894D] bg-[#221B11]' : 'border-[#3A3023] bg-[#151310]'} flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span class="font-bold q-set">${escapeHtml(r.name)}</span>
                              <span class="pd-ws-helper-text ml-1">(${escapeHtml(r.slotLabel)})</span>
                              ${r.isSourcePiece ? '<span class="ml-1 text-[#E6CF9E]">[本次投入源部件]</span>' : '<span class="ml-1 text-[#86B47A]">[可转换目标]</span>'}
                            </div>
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="${r.ownedNowCount > 0 ? 'text-[#86B47A] font-semibold' : 'text-[#D16B61]'}">
                                当前持有：${r.ownedNowCount > 0 ? `×${r.ownedNowCount} (${escapeHtml(r.ownedLocations.join('/'))})` : '0（当前缺件）'}
                              </span>
                              <span class="text-[#A79C8A]">｜</span>
                              <span class="${r.grailEverLit ? 'text-[#E6CF9E]' : 'text-[#A79C8A]'}">
                                圣杯历史：${r.grailEverLit ? '★已点亮' : '未点亮'}
                              </span>
                            </div>
                          </div>
                        `
                        )
                        .join('')}
                    </div>
                  </div>

                  ${renderQuoteTableHtml(setPrev.quote.rows, [`将永久消耗源部件：【${setPrev.sourceItem.displayName}】 ×1`])}
                  ${!setPrev.canExecute ? `<div class="pd-ws-disable-reason">${escapeHtml(setPrev.blockReason)}</div>` : ''}

                  <div class="pd-ws-sticky-action-bar flex justify-end">
                    <button
                      type="button"
                      id="btnConvertSetPiece"
                      ${!setPrev.canExecute ? 'disabled' : ''}
                      class="pd-ws-btn pd-ws-btn-danger w-full sm:w-auto"
                    >
                      转化同套其他部位（需确认）
                    </button>
                  </div>
                </div>
              `
              : `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(setPrev.blockReason)}</div>`
          }
          ${renderLastResultHtml(this.lastResultByTab.caster_craft)}
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 5.5 圣物造物 · `relic_creation`（严格复用原有结算委托，无目标分段绝不继承其他分段 UID）
  // ==========================================================================

  renderRelicCreationPage(area: HTMLElement): void {
    const rawSeg = InventoryWorkspace.altarCreationFocus.craftKind;
    const activeSeg: 'charm_infuse' | 'charm_reroll_gc' | 'jewel_carve' | 'jewel_keystone' =
      rawSeg === 'charm_reroll_gc' || rawSeg === 'jewel_carve' || rawSeg === 'jewel_keystone'
        ? rawSeg
        : 'charm_infuse';
    InventoryWorkspace.altarCreationFocus.craftKind = activeSeg;

    // §5.5 无目标工艺绝不继承大板分段 UID
    if (activeSeg !== 'charm_reroll_gc' && InventoryWorkspace.altarCreationFocus.selectedGcUid) {
      InventoryWorkspace.altarCreationFocus.selectedGcUid = null;
      InventoryWorkspace.altarCreationFocus.disappearedWarning = '';
    }

    const dust = getOwnedMaterialCount('arcane_dust');
    const wsShard = getOwnedMaterialCount('worldstone_shard');
    const reserveCharms = Array.isArray(Stage6Runtime.reserveCharms) ? Stage6Runtime.reserveCharms : [];
    const customJewels = Array.isArray(Game.drawer?.customJewels) ? Game.drawer.customJewels.filter(Boolean) : [];

    const sl =
      typeof ChronicleRuntime !== 'undefined' &&
      (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
        ? ChronicleRuntime.getActiveSlot()
        : null;
    const heroLvl = sl ? sl.level || 1 : 85;
    const diffId = sl ? sl.difficulty || 'normal' : 'hell';
    const unlockedHell = Boolean(
      diffId === 'hell' || (sl && Array.isArray(sl.unlockedDifficulties) && sl.unlockedDifficulties.includes('hell'))
    );

    const headerHtml = this.renderPageHeaderHtml(
      'relic_creation',
      `
        <span class="pd-ws-res-chip">奥术粉尘：<strong class="text-sky-300">${dust}</strong></span>
        <span class="pd-ws-res-chip">世界之石碎片：<strong class="q-corrupt">${wsShard}</strong></span>
        <span class="pd-ws-res-chip">备用护符匣：<strong>${reserveCharms.length}</strong></span>
        <span class="pd-ws-res-chip">宝珠收纳匣：<strong>${customJewels.length}/60</strong></span>
      `,
      '四项圣物造物均直接读写当前角色的护符备用匣与 60 槽宝珠收纳匣；从行囊护符/宝珠页直达时可通过顶部返回条一键回到原筛选与滚动位置。'
    );

    const segBar = `
      <div class="pd-ws-seg-bar mb-4" role="tablist" aria-label="圣物造物分段">
        ${(
          [
            ['charm_infuse', '护符灌注'],
            ['charm_reroll_gc', '大板洗练 (1×3)'],
            ['jewel_carve', '宝珠雕琢'],
            ['jewel_keystone', '基石凝练'],
          ] as const
        )
          .map(
            ([k, lbl]) => `
            <button
              type="button"
              data-ws-relic-seg="${k}"
              data-ws-seg-active="${activeSeg === k ? '1' : '0'}"
              class="pd-ws-seg-btn"
            >${lbl}</button>
          `
          )
          .join('')}
      </div>
    `;

    let segBodyHtml = '';
    if (activeSeg === 'charm_infuse') {
      const q = buildWorkshopQuoteRows([{ id: 'arcane_dust', label: '奥术粉尘', need: 6, owned: dust, unit: '点' }]);
      const latestCharm = reserveCharms[0] || null;
      segBodyHtml = `
        <div class="pd-ws-primary-panel space-y-3.5">
          <div class="pd-ws-section-title">护符灌注（随机抽取 1×1 / 1×2 / 1×3 护身符）</div>
          <div class="pd-ws-secondary-panel space-y-1 text-xs">
            <div>· <strong>产物范围</strong>：按当前角色等级抽取 1×1 小护身符、1×2 大型护身符或 1×3 超大型护身符（11 类前缀 × 7 类后缀独立变量）。</div>
            <div>· <strong>产物去向与保护</strong>：直接存入「备用护身符匣」（当前持有 ${reserveCharms.length} 枚，备用护符匣无硬性槽位阻塞；满变或带 +1 专精技能大板自动开启 🔒 锁定保护）。</div>
          </div>
          ${
            latestCharm
              ? `<div class="pd-ws-secondary-panel mono-num text-xs">备用匣最新护符：<strong class="text-[#E6CF9E]">${escapeHtml(latestCharm.name)}</strong> · <span class="pd-ws-helper-text">${escapeHtml(latestCharm.desc || '')}</span></div>`
              : ''
          }
          ${renderQuoteTableHtml(q.rows)}
          ${!q.allOk ? '<div class="pd-ws-disable-reason">奥术粉尘不足 6 点，无法灌注新护身符</div>' : ''}
          <div class="pd-ws-sticky-action-bar flex justify-end">
            <button
              type="button"
              data-altar-create-act="charm_infuse"
              ${!q.allOk ? 'disabled' : ''}
              class="pd-ws-btn pd-ws-btn-primary w-full sm:w-auto"
            >
              消耗 6 粉尘灌注新护身符
            </button>
          </div>
        </div>
      `;
    } else if (activeSeg === 'charm_reroll_gc') {
      const eligibleGcs = reserveCharms.filter((c: any) => c && Stage6Runtime.canRerollGrandCharm(c));
      if (
        InventoryWorkspace.altarCreationFocus.selectedGcUid &&
        !eligibleGcs.some((c: any) => c.uid === InventoryWorkspace.altarCreationFocus.selectedGcUid)
      ) {
        InventoryWorkspace.altarCreationFocus.selectedGcUid = null;
        InventoryWorkspace.altarCreationFocus.disappearedWarning =
          '原选中的 1×3 超大型护身符已不在备用匣或已被加锁（可能已摆入 10×4 矩阵或被拆解），已清空选择以防误洗相邻大板';
      }
      const selectedGc =
        eligibleGcs.find((c: any) => c.uid === InventoryWorkspace.altarCreationFocus.selectedGcUid) || null;
      const q = buildWorkshopQuoteRows([{ id: 'arcane_dust', label: '奥术粉尘', need: 4, owned: dust, unit: '点' }]);
      const canAct = Boolean(selectedGc && q.allOk);
      const blockMsg = !selectedGc
        ? '请先从备用护符匣选择一枚未锁定的普通 1×3 超大型护身符'
        : !q.allOk
          ? '奥术粉尘不足 4 点，无法执行重洗'
          : '';

      segBodyHtml = `
        ${
          InventoryWorkspace.altarCreationFocus.disappearedWarning
            ? `<div class="pd-ws-disable-reason mb-3">⚠ ${escapeHtml(InventoryWorkspace.altarCreationFocus.disappearedWarning)}</div>`
            : ''
        }
        ${this.renderCompactTargetBarHtml(
          'relic_gc',
          selectedGc ? { displayName: selectedGc.name, locked: selectedGc.locked, quality: 'magic' } : null,
          '备用护符匣',
          eligibleGcs.length,
          '请选择一枚未锁定的 1×3 超大板'
        )}
        <div class="pd-ws-split-layout">
          <div class="pd-ws-inline-cand-col space-y-2">
            <div class="pd-ws-section-title">可洗练 1×3 大板 (${eligibleGcs.length})</div>
            <div class="pd-ws-cand-list">
              ${
                eligibleGcs.length === 0
                  ? '<div class="pd-ws-secondary-panel pd-ws-helper-text">备用护符匣中暂无未锁定的普通 1×3 超大型护身符（10×4 矩阵生效中的大板请先卸回备用匣；破免板/基德板等唯一圣物不可洗练）。</div>'
                  : eligibleGcs
                      .map((gc: any) => {
                        const on = Boolean(selectedGc && selectedGc.uid === gc.uid);
                        return `
                          <button
                            type="button"
                            data-altar-select-gc="${escapeHtml(gc.uid)}"
                            data-ws-selected="${on ? '1' : '0'}"
                            class="pd-ws-cand-card mono-num"
                          >
                            <div class="flex items-center justify-between gap-2">
                              <span class="font-bold text-[#E6CF9E]">${on ? '◆ ' : ''}${escapeHtml(gc.name)}</span>
                              <span class="pd-ws-helper-text">iLvl ${gc.ilvl || 85}</span>
                            </div>
                            <div class="pd-ws-helper-text mt-0.5">${escapeHtml(gc.desc || '')}</div>
                          </button>
                        `;
                      })
                      .join('')
              }
            </div>
          </div>

          <div class="pd-ws-primary-panel space-y-3.5 min-w-0">
            <div class="pd-ws-section-title">1×3 超大型护身符重洗</div>
            ${
              selectedGc
                ? `
                  <div class="pd-ws-secondary-panel space-y-1.5 mono-num">
                    <div class="pd-ws-item-title text-[#E6CF9E]">${escapeHtml(selectedGc.name)} <span class="pd-ws-helper-text">(UID 校验锁定 · iLvl ${selectedGc.ilvl || 85})</span></div>
                    <div class="text-xs text-[#D4CAB9]">当前属性：${escapeHtml(selectedGc.desc || '')}</div>
                    <div class="pd-ws-helper-text text-[#D16B61]">重洗影响：当前词缀将被全新随机词缀直接覆盖（若洗出满变或 +1 专精技能将自动加锁保护）。</div>
                  </div>
                `
                : '<div class="pd-ws-secondary-panel pd-ws-helper-text">请先在左侧或点击「选择目标」选定一枚未锁定的 1×3 超大型护身符。</div>'
            }
            ${renderQuoteTableHtml(q.rows)}
            ${blockMsg ? `<div class="pd-ws-disable-reason">${escapeHtml(blockMsg)}</div>` : ''}
            <div class="pd-ws-sticky-action-bar flex justify-end">
              <button
                type="button"
                data-altar-create-act="charm_reroll_gc"
                ${!canAct ? 'disabled' : ''}
                class="pd-ws-btn pd-ws-btn-primary w-full sm:w-auto"
              >
                ${selectedGc ? `消耗 4 粉尘重洗【${escapeHtml(selectedGc.name)}】` : '请先选择 1×3 超大板'}
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (activeSeg === 'jewel_carve') {
      const q = buildWorkshopQuoteRows([{ id: 'arcane_dust', label: '奥术粉尘', need: 15, owned: dust, unit: '点' }]);
      const canFacet = (diffId !== 'normal' || unlockedHell) && heroLvl >= 36;
      const canKs = unlockedHell && heroLvl >= 75;
      const isVaultFull = customJewels.length >= 60;
      const latestJewel = customJewels[0] || null;

      segBodyHtml = `
        <div class="pd-ws-primary-panel space-y-3.5">
          <div class="pd-ws-section-title">奥术粉尘雕琢宝珠</div>
          <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
            <div>· 当前角色进度：<strong>Lv.${heroLvl} · ${escapeHtml(diffId)}</strong></div>
            <div>· 亮金赫拉迪姆宝珠：基础池常驻产出</div>
            <div class="${canFacet ? 'text-[#86B47A]' : 'text-[#A79C8A]'}">· 12% 彩虹刻面暗金宝珠池：${canFacet ? '✓ 已解锁（噩梦/地狱且 Lv.36+）' : '🔒 未解锁（需进入噩梦/地狱且 Lv.36+）'}</div>
            <div class="${canKs ? 'text-[#B69AD9]' : 'text-[#A79C8A]'}">· 1.2% ★基石机制神珠惊喜池：${canKs ? '✓ 已解锁（地狱且 Lv.75+）' : '🔒 未解锁（需解锁地狱难度且 Lv.75+）'}</div>
            <div class="${isVaultFull ? 'text-[#E6CF9E]' : 'text-[#A79C8A]'}">· 宝珠收纳匣容量：<strong>${customJewels.length} / 60</strong>${isVaultFull ? '（当前已满 60 槽：新宝珠若品质高于未锁最低分旧珠将自动汰换旧珠并返尘，若全锁则自动折算粉尘）' : ''}</div>
          </div>
          ${
            latestJewel
              ? `<div class="pd-ws-secondary-panel mono-num text-xs">收纳匣最新：<strong class="${latestJewel.tier === 'keystone' ? 'q-keystone' : latestJewel.tier === 'unique' ? 'q-unique' : 'q-rare'}">${escapeHtml(latestJewel.name)}</strong> · <span class="pd-ws-helper-text">${escapeHtml(latestJewel.desc)}</span></div>`
              : ''
          }
          ${renderQuoteTableHtml(q.rows)}
          ${!q.allOk ? '<div class="pd-ws-disable-reason">奥术粉尘不足 15 点，无法雕琢宝珠</div>' : ''}
          <div class="pd-ws-sticky-action-bar flex justify-end">
            <button
              type="button"
              data-altar-create-act="jewel_carve"
              ${!q.allOk ? 'disabled' : ''}
              class="pd-ws-btn pd-ws-btn-primary w-full sm:w-auto"
            >
              消耗 15 粉尘雕琢宝珠
            </button>
          </div>
        </div>
      `;
    } else {
      const ksUnlocked = heroLvl >= 60 && diffId !== 'normal';
      const q = buildWorkshopQuoteRows([
        { id: 'arcane_dust', label: '奥术粉尘', need: 45, owned: dust, unit: '点' },
        { id: 'worldstone_shard', label: '世界之石碎片', need: 1, owned: wsShard, unit: '枚' },
      ]);
      const canAct = ksUnlocked && q.allOk;
      const blockMsg = !ksUnlocked
        ? `尚未满足资格门槛：需处于噩梦或地狱难度且角色达 Lv.60+（当前 Lv.${heroLvl} · ${diffId}）`
        : !q.allOk
          ? `材料不足（缺少 ${q.rows.filter(r => !r.ok).map(r => r.label).join(' / ')}）`
          : '';

      segBodyHtml = `
        <div class="pd-ws-primary-panel space-y-3.5">
          <div class="pd-ws-section-title">世界石定向凝练基石神珠</div>
          <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
            <div>· <strong>定向产物池</strong>：100% 必出【★基石机制神珠】或【四系彩虹刻面暗金宝珠】（独立变量掷骰）。</div>
            <div class="${ksUnlocked ? 'text-[#86B47A] font-semibold' : 'text-[#D16B61] font-semibold'}">
              · <strong>角色资格校验</strong>：${ksUnlocked ? `✓ 已满足（当前 Lv.${heroLvl} · ${escapeHtml(diffId)}）` : `🔒 需噩梦/地狱难度且 Lv.60+（当前 Lv.${heroLvl} · ${escapeHtml(diffId)}）`}
            </div>
            <div>· <strong>产物去向</strong>：存入 60 槽宝珠收纳匣（当前 ${customJewels.length} / 60）。</div>
          </div>
          ${renderQuoteTableHtml(q.rows)}
          ${blockMsg ? `<div class="pd-ws-disable-reason">${escapeHtml(blockMsg)}</div>` : ''}
          <div class="pd-ws-sticky-action-bar flex justify-end">
            <button
              type="button"
              data-altar-create-act="jewel_keystone"
              ${!canAct ? 'disabled' : ''}
              class="pd-ws-btn pd-ws-btn-ritual w-full sm:w-auto"
            >
              消耗 45 粉尘 + 1 世界石凝练基石神珠
            </button>
          </div>
        </div>
      `;
    }

    area.innerHTML = `
      ${headerHtml}
      ${segBar}
      <div class="space-y-4">
        ${segBodyHtml}
        ${renderLastResultHtml(this.lastResultByTab.relic_creation)}
      </div>
    `;
  },

  // ==========================================================================
  // 5.6 传奇熔合 · `lp`
  // ==========================================================================

  renderLpPage(area: HTMLElement): void {
    const { candidates: hostCandidates, selectedEntry: hostEntry, staleNotice } = this.resolveActiveHostForTab('lp');
    const host = hostEntry?.item || null;
    this.revalidateLpDonorAgainstHost(host);

    const lpPrev = evaluateLpFusionPreview(host ? host.uid : null, Game.wsSelectedDonorUid);
    const hostSlot = host ? BASES[host.baseId]?.slot || '' : '';
    const donorCandidatesCount = host
      ? getAllOwnedItems().filter(
          x =>
            x.item &&
            x.item.identified &&
            x.tag !== '已穿戴' &&
            !x.item.locked &&
            isCraftableRareOrOrange(x.item) &&
            BASES[x.item.baseId]?.slot === hostSlot
        ).length
      : 0;

    const headerHtml = this.renderPageHeaderHtml(
      'lp',
      `
        <span class="pd-ws-res-chip">永恒余烬：<strong class="q-fused">${getOwnedMaterialCount('eternal_ember')}</strong></span>
        <span class="pd-ws-res-chip">可用 LP 宿主：<strong>${hostCandidates.length}</strong></span>
      `,
      '点击宿主或祭品卡片上的「更换」按钮从抽屉中挑选目标，不常驻冗长双列表。熔合确认后将永久吞噬销毁祭品装备，并从祭品词缀池中随机抽取对应 LP 数量的词缀永久铭刻到暗金宿主上（受 🔒 圣物锁保护的装备禁止作为祭品吞噬）。'
    );

    area.innerHTML = `
      ${headerHtml}
      ${staleNotice ? `<div class="pd-ws-disable-reason mb-3">${escapeHtml(staleNotice)}</div>` : ''}
      <div class="space-y-4">
        <!-- 桌面并列：暗金宿主 + 熔炉标记 + 亮金祭品；手机纵向：宿主 -> 祭品 -> 结果 -->
        <div class="grid grid-cols-1 md:grid-cols-11 gap-3.5 items-stretch">
          <!-- 1. 暗金宿主卡 -->
          <div class="md:col-span-5 pd-ws-primary-panel border border-[#6E4D9E] flex flex-col justify-between space-y-3">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="pd-ws-section-title text-[#B69AD9]">1. 暗金宿主</span>
                <button
                  type="button"
                  data-ws-open-picker="lp_host"
                  class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
                >
                  ${host ? '更换宿主' : `选择宿主 (${hostCandidates.length})`}
                </button>
              </div>
              ${
                host
                  ? `
                    <div class="pd-ws-item-title q-unique">${host.locked ? '🔒 ' : ''}${escapeHtml(host.displayName)}</div>
                    <div class="flex flex-wrap items-center gap-2 mono-num text-xs">
                      <span class="pd-ws-res-chip text-[#B69AD9] border-[#B69AD9]">★ ${host.legendaryPotential} LP 潜能槽</span>
                      <span class="pd-ws-res-chip">部位：${escapeHtml(BASES[host.baseId]?.name || host.baseId)}</span>
                      <span class="pd-ws-res-chip">来源：${escapeHtml(getLocLabel(lpPrev.hostLoc || ''))}</span>
                    </div>
                    <div class="space-y-0.5 text-xs mono-num border-t border-[#3A3023] pt-2 max-h-40 overflow-y-auto">
                      ${(host.modifiers || [])
                        .map((m: any) => `<div class="q-magic">${escapeHtml(formatStatLine(m.stat, m.value, host))}</div>`)
                        .join('')}
                    </div>
                  `
                  : `<div class="pd-ws-helper-text py-4">${escapeHtml(this.getEmptyCandidateHint('lp'))}</div>`
              }
            </div>
          </div>

          <!-- 中央简洁熔炉标记 -->
          <div class="md:col-span-1 flex md:flex-col items-center justify-center py-1 text-[#B69AD9]">
            <div class="px-3 py-2 rounded-full border border-[#B69AD9]/60 bg-[#1B1424] mono-num text-xs font-bold">
              ◈ 熔炉
            </div>
          </div>

          <!-- 2. 亮金 / 手工橙装祭品卡 -->
          <div class="md:col-span-5 pd-ws-primary-panel border border-[#7A6230] flex flex-col justify-between space-y-3">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="pd-ws-section-title text-[#E6CF9E]">2. 同部位祭品（永久消耗）</span>
                <button
                  type="button"
                  data-ws-open-picker="lp_donor"
                  ${!host ? 'disabled' : ''}
                  class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
                >
                  ${lpPrev.donor ? '更换祭品' : `选择祭品 (${donorCandidatesCount})`}
                </button>
              </div>
              ${
                lpPrev.donor
                  ? `
                    <div class="pd-ws-item-title ${_wsDeps?.qualityCssClass(lpPrev.donor) || ''}">
                      ${lpPrev.donor.locked ? '🔒 ' : ''}${escapeHtml(lpPrev.donor.displayName)}
                    </div>
                    <div class="flex flex-wrap items-center gap-2 mono-num text-xs">
                      <span class="pd-ws-res-chip">可继承词缀池：${lpPrev.donorMods.length} 条</span>
                      <span class="pd-ws-res-chip">${lpPrev.donor.locked ? '🔒 已上锁受保护（禁吞噬）' : '🔓 未上锁（可作为祭品）'}</span>
                      <span class="pd-ws-res-chip">来源：${escapeHtml(getLocLabel(lpPrev.donorLoc || ''))}</span>
                    </div>
                    <div class="space-y-0.5 text-xs mono-num border-t border-[#3A3023] pt-2 max-h-40 overflow-y-auto">
                      ${lpPrev.donorMods.map(m => `<div class="text-[#E6CF9E]">◇ ${escapeHtml(m.line)}</div>`).join('')}
                    </div>
                  `
                  : `<div class="pd-ws-helper-text py-4">${escapeHtml(lpPrev.donorReason)}</div>`
              }
            </div>
          </div>
        </div>

        <!-- 下方：结果范围预览、材料核对与主执行动作 -->
        <div class="pd-ws-primary-panel space-y-3.5">
          <div class="pd-ws-section-title text-[#B69AD9]">熔合结果范围预览（不提前抽取随机词缀）</div>
          ${
            lpPrev.hostValid && lpPrev.donorValid
              ? `
                <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
                  <div>· 目标产物：<strong class="q-fused">传奇·${escapeHtml(host.displayName)}</strong>（保留暗金原有全部属性，标记为已完成融合）</div>
                  <div>· 随机继承数量：从祭品 <strong>${lpPrev.donorMods.length}</strong> 条词缀中等权无放回随机抽取 <strong class="text-[#B69AD9]">${lpPrev.inheritCount}</strong> 条永久拓印为紫色传奇词缀</div>
                  <div class="text-[#D16B61]">· 不可逆损失：祭品【${escapeHtml(lpPrev.donor.displayName)}】将在融合完成后永久销毁并从账本移除</div>
                </div>
              `
              : `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(lpPrev.blockReason)}</div>`
          }

          ${renderQuoteTableHtml(
            lpPrev.quote.rows,
            lpPrev.donor ? [`永久销毁祭品：【${lpPrev.donor.displayName}】 ×1（受保护锁定装备不可吞噬）`] : []
          )}
          ${!lpPrev.canExecute ? `<div class="pd-ws-disable-reason">${escapeHtml(lpPrev.blockReason)}</div>` : ''}

          <div class="pd-ws-sticky-action-bar flex justify-end">
            <button
              type="button"
              id="btnExecuteLpFuse"
              ${!lpPrev.canExecute ? 'disabled' : ''}
              class="pd-ws-btn pd-ws-btn-ritual w-full sm:w-auto"
            >
              启动传奇熔合（需二次确认）
            </button>
          </div>
        </div>

        ${renderLastResultHtml(this.lastResultByTab.lp)}
      </div>
    `;
  },

  // ==========================================================================
  // 5.7 世界腐化 · `corrupt`
  // ==========================================================================

  renderCorruptPage(area: HTMLElement): void {
    const { candidates, selectedEntry, staleNotice } = this.resolveActiveHostForTab('corrupt');
    const host = selectedEntry?.item || null;
    const cp = evaluateWorldstoneCorruptPreview(host ? host.uid : null);

    const headerHtml = this.renderPageHeaderHtml(
      'corrupt',
      `
        <span class="pd-ws-res-chip">世界之石碎片：<strong class="q-corrupt">${getOwnedMaterialCount('worldstone_shard')}</strong></span>
        <span class="pd-ws-res-chip">未腐化装备：<strong>${candidates.length}</strong></span>
      `,
      '世界之石腐化为终局不可逆单次博弈：一旦执行，目标装备立即打上【已腐化】印记且锻造潜能 (FP) 归零（无法再打孔、洗孔、升阶或洗练），并有 24.0% 概率崩解退化为随机亮金。开启 🔒 圣物锁会直接拦截腐化操作以保护珍贵圣物，并非免除砖化概率。'
    );

    area.innerHTML = `
      ${headerHtml}
      ${staleNotice ? `<div class="pd-ws-disable-reason mb-3">${escapeHtml(staleNotice)}</div>` : ''}
      <div class="space-y-4">
        <!-- 目标装备卡 -->
        <div class="pd-ws-primary-panel space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="pd-ws-section-title">腐化目标装备</span>
            <button
              type="button"
              data-ws-open-picker="corrupt_host"
              class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
            >
              ${host ? '更换目标' : `选择目标 (${candidates.length})`}
            </button>
          </div>

          ${
            host
              ? `
                <div class="pd-ws-secondary-panel space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="pd-ws-item-title ${_wsDeps?.qualityCssClass(host) || ''}">
                      ${host.locked ? '🔒 ' : ''}${escapeHtml(host.displayName)}${host.ethereal ? ' <span class="q-eth text-xs">[无形]</span>' : ''}
                    </span>
                    <span class="pd-ws-res-chip mono-num">
                      ${escapeHtml(getLocLabel(cp.hostLoc || ''))} · ${host.sockets || 0}/${BASES[host.baseId]?.maxSoc || 0} 孔${host.forgingPotential !== undefined ? ` · ${host.forgingPotential} FP` : ''}
                    </span>
                  </div>
                  <div class="text-xs mono-num space-y-0.5">
                    ${
                      (host.modifiers || []).length > 0
                        ? (host.modifiers || [])
                            .map((m: any) => `<div class="q-magic">${escapeHtml(formatStatLine(m.stat, m.value, host))}</div>`)
                            .join('')
                        : '<div class="pd-ws-helper-text">当前无附加魔法词缀</div>'
                    }
                  </div>
                </div>

                <!-- 圣物锁保护范围或不可逆风险醒目说明 -->
                <div class="p-3 rounded border ${
                  cp.isLockedProtected
                    ? 'border-[#A9894D] bg-[#211A10] text-[#E6CF9E]'
                    : 'border-[#D16B61] bg-[#241211] text-[#F5C6C1]'
                } text-xs">
                  ${escapeHtml(cp.protectionExplain)}
                </div>

                <!-- 四类真实分支概率（文字百分比 + 条形图并列） -->
                <div class="space-y-2">
                  <div class="pd-ws-helper-text font-semibold text-[#E6CF9E]">
                    ${cp.isLockedProtected ? '解锁后若投入裂隙的四分支结果分布参考（当前锁定受保护未开放执行）：' : '本次投入裂隙的真实四分支结果分布：'}
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    ${cp.branches
                      .map(b => {
                        const barColor =
                          b.tone === 'danger' ? '#D16B61' : b.tone === 'beneficial' ? '#86B47A' : '#A9894D';
                        const borderCls = b.tone === 'danger' ? 'border-[#6E2A25]' : 'border-[#3A3023]';
                        return `
                          <div class="pd-ws-secondary-panel border ${borderCls} space-y-1.5">
                            <div class="flex items-center justify-between gap-2 mono-num">
                              <span class="font-bold ${b.tone === 'danger' ? 'text-[#D16B61]' : 'text-[#E6CF9E]'}">${escapeHtml(b.title)}</span>
                              <span class="font-bold ${b.tone === 'danger' ? 'text-[#D16B61]' : 'text-[#D4CAB9]'}">${b.pctText}</span>
                            </div>
                            <div class="h-2 w-full rounded bg-[#0D0C0B] border border-[#3A3023] overflow-hidden" aria-hidden="true">
                              <div class="h-full rounded" style="width:${b.pct}%;background:${barColor};"></div>
                            </div>
                            <div class="pd-ws-helper-text">${escapeHtml(b.detail)}</div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </div>

                ${renderQuoteTableHtml(cp.quote.rows, [
                  '不可逆后果：装备永久标记为已腐化，剩余锻造潜能 (FP) 清零，24.0% 概率退化为 0 孔随机亮金',
                ])}
                ${!cp.canExecute ? `<div class="pd-ws-disable-reason">${escapeHtml(cp.blockReason)}</div>` : ''}

                <div class="pd-ws-sticky-action-bar flex justify-end">
                  <button
                    type="button"
                    id="btnExecuteCorrupt"
                    ${!cp.canExecute ? 'disabled' : ''}
                    class="pd-ws-btn pd-ws-btn-danger w-full sm:w-auto"
                  >
                    献祭 1 枚世界之石碎片 · 执行腐化（需二次确认）
                  </button>
                </div>
              `
              : `<div class="pd-ws-secondary-panel pd-ws-helper-text">${escapeHtml(this.getEmptyCandidateHint('corrupt'))}</div>`
          }
        </div>

        ${renderLastResultHtml(this.lastResultByTab.corrupt)}
      </div>
    `;
  },

  // ==========================================================================
  // 5.8 基德黑市 · `gamble`
  // ==========================================================================

  renderGamblePage(area: HTMLElement): void {
    const sl =
      typeof ChronicleRuntime !== 'undefined' &&
      (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))
        ? ChronicleRuntime.getActiveSlot()
        : { level: 85 };
    const clvl = sl ? sl.level || 85 : 85;
    const gold = getOwnedMaterialCount('gold');
    const hasDiscount = typeof Stage6Runtime !== 'undefined' && Stage6Runtime.hasPlacedGheedCharm();
    const staffCost = 6500;
    const staffDeficit = Math.max(0, staffCost - gold);
    const summary = GheedGambleRuntime.lastGambleSummary;

    const headerHtml = this.renderPageHeaderHtml(
      'gamble',
      `
        <span class="pd-ws-res-chip">当前金币：<strong class="text-[#E6CF9E]">${gold.toLocaleString()}</strong></span>
        <span class="pd-ws-res-chip ${hasDiscount ? 'border-[#86B47A] text-[#86B47A]' : ''}">
          ${hasDiscount ? '★ 基德大板折扣生效 (-15%)' : '折扣：未置入基德大板 (原价)'}
        </span>
      `,
      `盲赌装备物品等级遵循 ilvl = clamp(角色 Lv.${clvl} - 5 ~ +4, 5, 99)，有机会直出暗金、套装或高词缀亮金；赌出魔法蓝项链将自动记录高 ilvl 供「手工铸造 → 施法项链」联动冲击 +2 全技。`
    );

    area.innerHTML = `
      ${headerHtml}
      <div class="space-y-4">
        <!-- 顶栏常驻自动拆解开关与概率展开说明 (§5.8) -->
        <div class="pd-ws-secondary-panel space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <label class="flex items-start sm:items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                data-gheed-autosalv="1"
                ${GheedGambleRuntime.autoSalvageTrash ? 'checked' : ''}
                class="mt-1 sm:mt-0 rounded bg-[#0D0C0B] border-[#574938]"
              />
              <div>
                <div class="font-bold text-[#E6CF9E]">自动拆解普通魔法/亮金过渡装（同时适用于「盲赌 1 件」与「五连」）</div>
                <div class="pd-ws-helper-text">
                  开启后仅保留暗金、套装及带 +技能 / ≥18%FCR 的极品亮金入库；其余蓝黄装现场自动拆解，每件退还 <strong>25% 实付单价金币</strong> + 奥术粉尘（亮金 +3尘/+2碎块，魔法 +4尘，高 ilvl 蓝链仍自动捕获记录；直购特殊商品不受此开关影响）。
                </div>
              </div>
            </label>
            <button
              type="button"
              data-ws-toggle-gamble-prob="1"
              aria-expanded="${this.gambleProbHelpOpen ? 'true' : 'false'}"
              class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact shrink-0"
            >
              概率与返还细则 ${this.gambleProbHelpOpen ? '▴' : '▾'}
            </button>
          </div>
          ${
            this.gambleProbHelpOpen
              ? `
                <div class="p-3 rounded bg-[#151310] border border-[#3A3023] pd-ws-helper-text mono-num space-y-1">
                  <div>· 产出等级区间：当前角色 Lv.${clvl} → 盲赌产出 ilvl ${Math.max(5, clvl - 5)} ~ ${Math.min(99, clvl + 4)}</div>
                  <div>· 品质层级：正统圣杯盲赌稀有度（暗金基础 ~0.045%×圣杯幸运倍率、套装 ~0.095%×圣杯倍率、亮金四词缀 ~38%、其余为魔法双词缀；世界绝望III限定圣物与特绿不在黑市产出）</div>
                  <div>· 入库顺序：营地安全区优先存入当前共享域仓库（上限 160），裂隙内或仓满时存入随身背包；全满时自动折算 +5 奥术粉尘</div>
                </div>
              `
              : ''
          }
        </div>

        <!-- 特殊商品单独入口：传送聚气长杖直购 -->
        <div class="pd-ws-primary-panel border border-[#6E4D9E] flex flex-wrap items-center justify-between gap-3">
          <div class="space-y-1 max-w-3xl">
            <div class="flex flex-wrap items-center gap-2">
              <span class="pd-ws-section-title text-[#B69AD9]">特殊商品 · 卓格南的传送聚气长杖</span>
              <span class="pd-ws-res-chip mono-num">需角色 Lv.18 · 33/33 聚气传送${clvl < 18 ? `（当前 Lv.${clvl} 购入后暂不可穿戴）` : ''}</span>
            </div>
            <div class="pd-ws-helper-text">
              直购双手魔法长杖（+20% FCR / +45 法力 / Lv.1 传送 33 发聚气，存入共享仓库）。购入后可在行囊装备至副手 II 栏用于越层飞图或救援濒危随从，回营自动补满聚气。
            </div>
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0 mono-num">
            <button
              type="button"
              data-buy-tele-staff="1"
              ${staffDeficit > 0 ? 'disabled' : ''}
              class="pd-ws-btn pd-ws-btn-ritual"
            >
              直购聚气传送杖（${staffCost.toLocaleString()} 金币）
            </button>
            ${
              staffDeficit > 0
                ? `<span class="text-xs text-[#D16B61] font-semibold">金币不足：还缺 ${staffDeficit.toLocaleString()} 金币</span>`
                : ''
            }
          </div>
        </div>

        <!-- 盲赌商品网格：宽屏三列、中屏两列、窄屏单列 (§5.8) -->
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          ${GheedGambleRuntime.STOCK.map((st: any) => {
            const c1 = GheedGambleRuntime.getSingleCost(st, clvl);
            const c5 = c1 * 5;
            const def1 = Math.max(0, c1 - gold);
            const def5 = Math.max(0, c5 - gold);
            return `
              <div class="pd-ws-primary-panel flex flex-col justify-between space-y-3">
                <div class="space-y-1">
                  <div class="pd-ws-item-title text-[#E6CF9E]">${escapeHtml(st.name)}</div>
                  <p class="pd-ws-helper-text">${escapeHtml(st.desc)}</p>
                </div>
                <div class="space-y-2 pt-2 border-t border-[#3A3023] mono-num">
                  <div class="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-gheed-buy="${escapeHtml(st.id)}"
                      data-gheed-cnt="1"
                      ${def1 > 0 ? 'disabled' : ''}
                      class="pd-ws-btn pd-ws-btn-primary text-xs px-2"
                    >
                      单件 · ${c1.toLocaleString()} 金
                    </button>
                    <button
                      type="button"
                      data-gheed-buy="${escapeHtml(st.id)}"
                      data-gheed-cnt="5"
                      ${def5 > 0 ? 'disabled' : ''}
                      class="pd-ws-btn pd-ws-btn-secondary text-xs px-2 border-[#A9894D] text-[#E6CF9E]"
                    >
                      五连 · ${c5.toLocaleString()} 金
                    </button>
                  </div>
                  ${
                    def1 > 0
                      ? `<div class="text-xs text-[#D16B61]">单件缺 ${def1.toLocaleString()} 金 · 五连缺 ${def5.toLocaleString()} 金</div>`
                      : def5 > 0
                        ? `<div class="text-xs text-[#A79C8A]">单件可购 · 五连还缺 <span class="text-[#D16B61] font-semibold">${def5.toLocaleString()}</span> 金</div>`
                        : `<div class="pd-ws-helper-text">${hasDiscount ? '已含 85 折优惠总价' : '当前原价结算'}</div>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- 本次保留、拆解与返还摘要（绝不把已拆解物品渲染为可穿戴卡片！） -->
        <div class="pd-ws-secondary-panel space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="pd-ws-section-title">最近黑市结算与保留入库物品</span>
            ${
              GheedGambleRuntime.lastBlueAmuletIlvl
                ? `<span class="pd-ws-res-chip q-crafted mono-num">已记录赌博蓝链 ilvl ${GheedGambleRuntime.lastBlueAmuletIlvl}（可联动手工施法橙链）</span>`
                : ''
            }
          </div>
          ${
            summary
              ? `
                <div class="p-2.5 rounded bg-[#151310] border border-[#3A3023] text-xs mono-num flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>项目：<strong class="text-[#E6CF9E]">${escapeHtml(summary.stockName)} ×${summary.requestedCount}</strong></span>
                  <span>支出：<strong>${Number(summary.spentGold || 0).toLocaleString()} 金</strong></span>
                  <span class="text-[#86B47A]">保留入库：<strong>${summary.keptCount} 件</strong></span>
                  <span>自动拆解：<strong>${summary.salvagedCount} 件</strong>${summary.fullContainerDustCount ? `（满仓折粉 ${summary.fullContainerDustCount} 件）` : ''}</span>
                  ${
                    summary.refundGold || summary.refundDust || summary.refundShards
                      ? `<span class="text-[#E6CF9E]">拆解返还：${[
                          summary.refundGold ? `金币 +${summary.refundGold.toLocaleString()}` : '',
                          summary.refundDust ? `粉尘 +${summary.refundDust}` : '',
                          summary.refundShards ? `碎块 +${summary.refundShards}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}</span>`
                      : ''
                  }
                </div>
              `
              : ''
          }
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            ${
              (GheedGambleRuntime.lastGambledItems || []).filter((it: any) => it && findItemAnywhere(it.uid)).length === 0
                ? '<div class="col-span-full pd-ws-helper-text py-2">当前暂无最近保留入库的黑市装备（现场自动拆解的过渡装已直接折算返还，不会显示为可穿戴物品）。</div>'
                : (GheedGambleRuntime.lastGambledItems || [])
                    .filter((it: any) => it && findItemAnywhere(it.uid))
                    .map(
                      (it: any) => `
                      <button
                        type="button"
                        data-gheed-inspect="${escapeHtml(it.uid)}"
                        class="pd-ws-cand-card mono-num"
                      >
                        <div class="font-bold ${_wsDeps?.qualityCssClass(it) || ''}">${escapeHtml(it.displayName)}</div>
                        <div class="pd-ws-helper-text mt-0.5">
                          ilvl ${it.ilvl} · ${(it.modifiers || [])
                            .slice(0, 2)
                            .map((m: any) => escapeHtml(formatStatLine(m.stat, m.value, it)))
                            .join(' / ') || '魔法装备'}（点击前往行囊检视）
                        </div>
                      </button>
                    `
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 5.9 终局秘境 · `pandemonium`
  // ==========================================================================

  getActiveSpecialEncounterStatus(): { active: boolean; kind: string; title: string } {
    const enc = Stage7Runtime?.activeSpecialEncounter;
    if (!enc) return { active: false, kind: '', title: '' };
    const hasLiveSpecialEnemy =
      (enc.kind === 'secret_cow_level' && (enc.wavesLeft || 0) > 0) ||
      (Game.combat?.enemies || []).some((e: any) => e && e.hp > 0 && (e.isUber || e.isCow || e.isWt3Pinnacle));
    if (!hasLiveSpecialEnemy) return { active: false, kind: '', title: '' };
    return { active: true, kind: enc.kind || '', title: enc.title || '终局特殊事件' };
  },

  renderPandemoniumPage(area: HTMLElement): void {
    const encStatus = this.getActiveSpecialEncounterStatus();
    const keys = Stage7Runtime.keys || { terror: 0, hate: 0, destruction: 0 };
    const organs = Stage7Runtime.organs || { horn: 0, eye: 0, brain: 0 };
    const ess = Stage7Runtime.essences || { twisted: 0, charged: 0, burning: 0, festering: 0 };
    const canMini = keys.terror >= 1 && keys.hate >= 1 && keys.destruction >= 1;
    const canUber = organs.horn >= 1 && organs.eye >= 1 && organs.brain >= 1;
    const wePct = Number(Stage7Runtime.worldEventPct) || 0;
    const wsShard = getOwnedMaterialCount('worldstone_shard');
    const ember = getOwnedMaterialCount('eternal_ember');
    const dust = getOwnedMaterialCount('arcane_dust');
    const gold = getOwnedMaterialCount('gold');
    const pinChk = Stage7Runtime.canOpenWt3PinnacleBoss();
    const cowUnlocked = Stage7Runtime.canOpenSecretCowLevel();

    const headerHtml = this.renderPageHeaderHtml(
      'pandemonium',
      `
        <span class="pd-ws-res-chip">三钥：<strong class="text-[#D16B61]">${keys.terror}/${keys.hate}/${keys.destruction}</strong></span>
        <span class="pd-ws-res-chip">三器官：<strong class="q-crafted">${organs.horn}/${organs.eye}/${organs.brain}</strong></span>
        <span class="pd-ws-res-chip">裂隙共鸣：<strong class="text-[#B69AD9]">${wePct}%</strong></span>
        <span class="pd-ws-res-chip">死神印记：<strong class="text-cyan-300">${Stage7Runtime.despairSigils || 0}</strong></span>
      `,
      '点击任意终局事件卡的「查看」仅展示完整阶段、门槛与材料缺口（零材料消耗、不自动开启事件）。当已有特殊首领或牧场事件正在战场进行中时，锁定重复开启以保护当前讨伐进度。'
    );

    const activeEncBanner = encStatus.active
      ? `
        <div class="pd-ws-secondary-panel border border-[#D16B61] mb-4 flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs">
            <strong class="text-[#D16B61]">● 事件进行中：${escapeHtml(encStatus.title)}</strong>
            <span class="pd-ws-helper-text ml-2">当前战场尚有未完成的秘境讨伐，活动进行中禁止重复开启覆盖现有事件。</span>
          </div>
          <button type="button" data-ws-goto-battle="1" class="pd-ws-btn pd-ws-btn-primary pd-ws-btn-compact">前往战场继续讨伐 →</button>
        </div>
      `
      : '';

    if (this.pandemoniumViewEvent) {
      const evId = this.pandemoniumViewEvent;
      let detailBody = '';

      if (evId === 'uber_tristram') {
        const eqTorch = (Stage6Runtime.placedCharms || []).find((p: any) => p?.charm?.uniqueGroup === 'torch')?.charm;
        const keyQuote = buildWorkshopQuoteRows([
          { id: 'key_terror', label: '恐惧之钥 (D1-5)', need: 1, owned: keys.terror, unit: '把' },
          { id: 'key_hate', label: '憎恨之钥 (D6-10)', need: 1, owned: keys.hate, unit: '把' },
          { id: 'key_destruction', label: '毁灭之钥 (D11-15)', need: 1, owned: keys.destruction, unit: '把' },
        ]);
        const organQuote = buildWorkshopQuoteRows([
          { id: 'organ_horn', label: '恐惧魔君之角', need: 1, owned: organs.horn, unit: '件' },
          { id: 'organ_eye', label: '巴尔之眼', need: 1, owned: organs.eye, unit: '件' },
          { id: 'organ_brain', label: '墨菲斯托之脑', need: 1, owned: organs.brain, unit: '件' },
        ]);

        detailBody = `
          <div class="pd-ws-primary-panel space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#3A3023] pb-3">
              <div>
                <h3 class="gothic-title pd-ws-section-title">红门讨伐 · 三魔神终局事件链</h3>
                <div class="pd-ws-helper-text mono-num">累计通关红门：${Stage7Runtime.ubersSlain || 0} 次 · 当前生效火炬：${eqTorch ? escapeHtml(eqTorch.name) : '未放置'}</div>
              </div>
            </div>

            <!-- 阶段 1：钥匙与凝练 -->
            <div class="pd-ws-secondary-panel space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-bold text-[#E6CF9E]">阶段一 · 收集三把红门之钥（或 15 粉尘快速凝练一套）</span>
                <span class="pd-ws-helper-text mono-num">本轮已开次级红门：${(Stage7Runtime.openedMiniPortals || []).length} / 3 扇</span>
              </div>
              ${renderQuoteTableHtml(keyQuote.rows)}
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="pd-ws-helper-text">缺钥匙时可消耗 15 点奥术粉尘（当前持有 ${dust} 点）凝练三钥各 1 把。</span>
                <button
                  type="button"
                  id="btnForgeKeySet"
                  ${dust < 15 ? 'disabled' : ''}
                  class="pd-ws-btn pd-ws-btn-secondary"
                >
                  消耗 15 粉尘凝练三钥
                </button>
              </div>
              ${dust < 15 ? `<div class="pd-ws-helper-text text-[#D16B61]">凝练三钥还缺 ${15 - dust} 点奥术粉尘</div>` : ''}
            </div>

            <!-- 阶段 2：次级红门夺取器官 -->
            <div class="pd-ws-secondary-panel space-y-2.5">
              <div class="font-bold text-[#E6CF9E]">阶段二 · 开启次级红门（主母之巢 / 遗忘沙丘 / 痛苦熔炉，同轮不重复）</div>
              <div class="pd-ws-helper-text">消耗恐惧、憎恨、毁灭之钥各 1 把，传送迎战 Lv.110 次级魔神夺取三魔神器官。</div>
              ${
                encStatus.active
                  ? `<div class="pd-ws-disable-reason">活动「${escapeHtml(encStatus.title)}」进行中，禁止重复开启</div>`
                  : !canMini
                    ? '<div class="pd-ws-disable-reason">三色钥匙尚未集齐，无法开启次级红门</div>'
                    : ''
              }
              <div class="flex justify-end">
                <button
                  type="button"
                  id="btnOpenMiniUber"
                  ${!canMini || encStatus.active ? 'disabled' : ''}
                  class="pd-ws-btn pd-ws-btn-primary"
                >
                  开启次级红门（夺取魔神器官）
                </button>
              </div>
            </div>

            <!-- 阶段 3：混沌崔斯特瑞姆终极挑战 -->
            <div class="pd-ws-secondary-panel border border-[#6E2A25] space-y-2.5">
              <div class="font-bold text-[#E6CF9E]">阶段三 · 混沌崔斯特瑞姆终极挑战（必掉 1×2 地狱火炬 + 2 永恒余烬）</div>
              ${renderQuoteTableHtml(organQuote.rows)}
              ${
                encStatus.active
                  ? `<div class="pd-ws-disable-reason">活动「${escapeHtml(encStatus.title)}」进行中，禁止重复开启</div>`
                  : !canUber
                    ? '<div class="pd-ws-disable-reason">三魔神器官尚未集齐，请先通过阶段二次级红门获取</div>'
                    : ''
              }
              <div class="flex justify-end">
                <button
                  type="button"
                  id="btnOpenUberTristram"
                  ${!canUber || encStatus.active ? 'disabled' : ''}
                  class="pd-ws-btn pd-ws-btn-danger"
                >
                  熔炼三魔神器官 · 开启混沌崔斯特瑞姆
                </button>
              </div>
            </div>
          </div>
        `;
      } else if (evId === 'world_dclone') {
        const isFull = wePct >= 100;
        const dQuote = isFull
          ? buildWorkshopQuoteRows([
              { id: 'worldstone_shard', label: '世界之石碎片 (满共鸣锚点)', need: 5, owned: wsShard, unit: '枚' },
            ])
          : buildWorkshopQuoteRows([
              { id: 'worldstone_shard', label: '世界之石碎片 (未满共鸣强召)', need: 16, owned: wsShard, unit: '枚' },
              { id: 'eternal_ember', label: '永恒余烬', need: 3, owned: ember, unit: '枚' },
            ]);
        const eqAnni = (Stage6Runtime.placedCharms || []).find((p: any) => p?.charm?.uniqueGroup === 'anni')?.charm;
        const canSummon = dQuote.allOk && !encStatus.active;

        detailBody = `
          <div class="pd-ws-primary-panel space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="gothic-title pd-ws-section-title text-[#B69AD9]">世界事件 · 地表裂隙恐惧魔君</h3>
              <span class="pd-ws-res-chip mono-num">已讨伐：${Stage7Runtime.dcloneSlain || 0} 次 · 当前毁灭小符：${eqAnni ? escapeHtml(eqAnni.name) : '未放置'}</span>
            </div>
            <div class="pd-ws-secondary-panel space-y-2">
              <div class="flex items-center justify-between text-xs mono-num">
                <span>地狱 Lv.85+ 精英裂隙共鸣进度（绝不自动乱入打断挂机）</span>
                <strong class="text-[#B69AD9]">${wePct}% / 100%</strong>
              </div>
              <div class="h-2.5 rounded bg-[#0D0C0B] border border-[#3A3023] overflow-hidden">
                <div class="h-full bg-[#B69AD9]" style="width:${Math.min(100, Math.max(0, wePct))}%"></div>
              </div>
              <div class="pd-ws-helper-text">
                奖励说明：首杀或从行囊献祭【乔丹之石】100% 必掉唯一 1×1【毁灭小护身符】；常规碎片召唤复刷掉率 28%（未出毁灭时保底获得永恒余烬 ×2）。
              </div>
            </div>
            ${renderQuoteTableHtml(dQuote.rows)}
            ${
              encStatus.active
                ? `<div class="pd-ws-disable-reason">活动「${escapeHtml(encStatus.title)}」进行中，禁止重复开启</div>`
                : !dQuote.allOk
                  ? '<div class="pd-ws-disable-reason">召唤材料不足（亦可在行囊对【乔丹之石】执行献祭直接召唤）</div>'
                  : ''
            }
            <div class="flex justify-end">
              <button
                type="button"
                id="btnSummonDCloneNow"
                ${!canSummon ? 'disabled' : ''}
                class="pd-ws-btn pd-ws-btn-ritual"
              >
                ${isFull ? '献祭 5 世界石碎片 · 召唤地表裂隙魔君' : '献祭 16 世界石碎片 + 3 永恒余烬 · 强行召唤地表裂隙魔君'}
              </button>
            </div>
          </div>
        `;
      } else if (evId === 'wt3_pinnacle') {
        const hasSigil = (Stage7Runtime.despairSigils || 0) >= 1;
        const pQuote = hasSigil
          ? buildWorkshopQuoteRows([
              { id: 'despair_sigil', label: '绝望死神印记', need: 1, owned: Stage7Runtime.despairSigils || 0, unit: '枚' },
            ])
          : buildWorkshopQuoteRows([
              { id: 'worldstone_shard', label: '世界之石碎片 (无印记代付)', need: 3, owned: wsShard, unit: '枚' },
              { id: 'eternal_ember', label: '永恒余烬 (无印记代付)', need: 1, owned: ember, unit: '枚' },
            ]);
        const canOpen = Boolean(pinChk.ok && !encStatus.active);

        detailBody = `
          <div class="pd-ws-primary-panel space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="gothic-title pd-ws-section-title text-cyan-200">绝望深渊 III (WT3) 巅峰圣殿 · 堕天死神马萨伊尔</h3>
              <span class="pd-ws-res-chip mono-num">已斩杀死神：${Stage7Runtime.pinnacleSlain || 0} 次</span>
            </div>
            <div class="pd-ws-secondary-panel space-y-1.5 text-xs">
              <div>· <strong>门槛要求</strong>：角色处于地狱难度 · 绝望深渊 III (WT3) 誓约下。</div>
              <div>· <strong>机制压迫</strong>：Lv.115 马萨伊尔携左右双翼夺魂冥卫同屏降临，常驻 -145% 抗性剥离与 3.2%/s 自愈（需撕裂伤口/毒素断疗）。</div>
              <div>· <strong>必掉奖励</strong>：① 唯一 1×1【马萨伊尔的夺魂圣匣】 + ② 绝望限定保底 2~3 LP 暗金圣物（夺魂冥镰 / 星骸创世冕 / 奈非天原罪破界戒）。</div>
            </div>
            ${renderQuoteTableHtml(pQuote.rows)}
            ${
              encStatus.active
                ? `<div class="pd-ws-disable-reason">活动「${escapeHtml(encStatus.title)}」进行中，禁止重复开启</div>`
                : !pinChk.ok
                  ? `<div class="pd-ws-disable-reason">尚未满足开启条件：${escapeHtml(pinChk.reason)}</div>`
                  : ''
            }
            <div class="flex justify-end">
              <button
                type="button"
                id="btnOpenWt3PinnacleBoss"
                ${!canOpen ? 'disabled' : ''}
                class="pd-ws-btn pd-ws-btn-primary"
              >
                ${hasSigil ? '献祭 1 枚绝望死神印记 · 迎战堕天死神马萨伊尔' : '代付 3 世界石碎片 + 1 永恒余烬 · 迎战堕天死神马萨伊尔'}
              </button>
            </div>
          </div>
        `;
      } else {
        const cowQuote = buildWorkshopQuoteRows([
          { id: 'gold', label: '金币（购置维特之脚 + 回城之书）', need: 15000, owned: gold, unit: '金' },
        ]);
        const canCow = Boolean(cowUnlocked && cowQuote.allOk && !encStatus.active);

        detailBody = `
          <div class="pd-ws-primary-panel space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="gothic-title pd-ws-section-title">秘密奶牛关 · 哞哞寻材牧场</h3>
              <span class="pd-ws-res-chip mono-num">已荡平牧场：${Stage7Runtime.cowsCleared || 0} 次</span>
            </div>
            <div class="pd-ws-secondary-panel space-y-1.5 text-xs">
              <div>· <strong>解锁条件</strong>：通关当前难度 D15 毁灭之王·巴尔（${cowUnlocked ? '✓ 当前难度已解锁' : '🔒 当前难度尚未通关 D15 巴尔'}）。</div>
              <div>· <strong>关卡结构与奖励方向</strong>：连续 5 波高密度长戟狂牛 + 末波【牛魔王】，专产 3~6 孔高阶符语空白底材、高号符文与赫拉迪姆宝珠。</div>
            </div>
            ${renderQuoteTableHtml(cowQuote.rows)}
            ${
              encStatus.active
                ? `<div class="pd-ws-disable-reason">活动「${escapeHtml(encStatus.title)}」进行中，禁止重复开启</div>`
                : !cowUnlocked
                  ? '<div class="pd-ws-disable-reason">需先击败当前难度 D15 毁灭之王·巴尔解锁秘密奶牛关</div>'
                  : !cowQuote.allOk
                    ? `<div class="pd-ws-disable-reason">金币不足 15,000（还缺 ${(15000 - gold).toLocaleString()} 金）</div>`
                    : ''
            }
            <div class="flex justify-end">
              <button
                type="button"
                id="btnOpenSecretCowLevel"
                ${!canCow ? 'disabled' : ''}
                class="pd-ws-btn pd-ws-btn-primary"
              >
                投入 15,000 金币 · 开启秘密奶牛关
              </button>
            </div>
          </div>
        `;
      }

      area.innerHTML = `
        ${headerHtml}
        ${activeEncBanner}
        <div class="mb-3">
          <button type="button" data-ws-event-back="1" class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact">
            ← 返回终局秘境总览
          </button>
        </div>
        ${detailBody}
      `;
      return;
    }

    // 总览视图：四类事件总览卡 + 独立紧凑的四魔王精华合成赦免徽章区 (§5.9)
    const eventCards: Array<{
      id: PandemoniumEventId;
      title: string;
      reward: string;
      condition: string;
      deficitText: string;
      ready: boolean;
    }> = [
      {
        id: 'uber_tristram',
        title: '红门讨伐（三魔神终局事件链）',
        reward: '奖励方向：唯一 1×2【地狱火炬】(+3 专精 / 全属 / 全抗) + 永恒余烬',
        condition: `当前进度：三钥 ${keys.terror}/${keys.hate}/${keys.destruction} · 三器官 ${organs.horn}/${organs.eye}/${organs.brain} · 已讨伐 ${Stage7Runtime.ubersSlain || 0} 次`,
        deficitText: canUber
          ? '✓ 三魔神器官齐备，可开启混沌崔斯特瑞姆'
          : canMini
            ? '✓ 三色钥匙齐备，可开启次级红门夺取器官'
            : `缺口：次级红门缺 ${[
                keys.terror < 1 ? '恐惧钥' : '',
                keys.hate < 1 ? '憎恨钥' : '',
                keys.destruction < 1 ? '毁灭钥' : '',
              ]
                .filter(Boolean)
                .join('/')}（可用 15 粉尘凝练）`,
        ready: canUber || canMini,
      },
      {
        id: 'world_dclone',
        title: '地表裂隙魔君（世界事件）',
        reward: '奖励方向：唯一 1×1【毁灭小护身符】(+1 全技能 / 全属 / 全抗 / MF)',
        condition: `当前共鸣：${wePct}% / 100% · 世界石碎片 ${wsShard} 枚 · 已讨伐 ${Stage7Runtime.dcloneSlain || 0} 次`,
        deficitText:
          wePct >= 100
            ? wsShard >= 5
              ? '✓ 共鸣已满且持有 ≥5 世界石碎片，可立即召唤'
              : `缺口：满共鸣召唤还缺 ${5 - wsShard} 枚世界石碎片`
            : wsShard >= 16 && ember >= 3
              ? '✓ 材料满足未满共鸣强行召唤（16 碎片 + 3 余烬）'
              : `缺口：未满 100% 强召需 16 碎片 + 3 余烬（或献祭乔丹之石）`,
        ready: wePct >= 100 ? wsShard >= 5 : wsShard >= 16 && ember >= 3,
      },
      {
        id: 'wt3_pinnacle',
        title: '绝望深渊 III 巅峰圣殿（堕天死神·马萨伊尔）',
        reward: '奖励方向：唯一 1×1【夺魂圣匣】 + 保底 2~3 LP 绝望限定暗金圣物',
        condition: `当前印记：${Stage7Runtime.despairSigils || 0} 枚 · 已讨伐 ${Stage7Runtime.pinnacleSlain || 0} 次`,
        deficitText: pinChk.ok ? '✓ 已满足地狱 WT3 誓约与信物条件' : `缺口：${pinChk.reason}`,
        ready: Boolean(pinChk.ok),
      },
      {
        id: 'secret_cow',
        title: '秘密奶牛关（哞哞寻材牧场）',
        reward: '奖励方向：3~6 孔精华符语底材、高号符文与彩虹刻面/亮金宝珠',
        condition: `当前状态：${cowUnlocked ? '已通关当前难度巴尔' : '未通关当前难度 D15 巴尔'} · 已荡平 ${Stage7Runtime.cowsCleared || 0} 次`,
        deficitText: !cowUnlocked
          ? '缺口：需先击败当前难度 D15 毁灭之王·巴尔'
          : gold < 15000
            ? `缺口：金币还缺 ${(15000 - gold).toLocaleString()}（需 15,000 金）`
            : '✓ 资格与 15,000 金币齐备',
        ready: Boolean(cowUnlocked && gold >= 15000),
      },
    ];

    const essQuote = buildWorkshopQuoteRows([
      { id: 'ess_twisted', label: '扭曲精华 (安达利尔)', need: 1, owned: ess.twisted || 0, unit: '枚' },
      { id: 'ess_charged', label: '充能精华 (督瑞尔/墨菲)', need: 1, owned: ess.charged || 0, unit: '枚' },
      { id: 'ess_burning', label: '燃烧精华 (恐惧魔君)', need: 1, owned: ess.burning || 0, unit: '枚' },
      { id: 'ess_festering', label: '腐败精华 (巴尔)', need: 1, owned: ess.festering || 0, unit: '枚' },
    ]);

    area.innerHTML = `
      ${headerHtml}
      ${activeEncBanner}
      <div class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          ${eventCards
            .map(
              c => `
              <div
                id="wsEventCard_${c.id}"
                class="pd-ws-primary-panel border ${c.ready ? 'border-[#A9894D]' : 'border-[#3A3023]'} flex flex-col justify-between space-y-3"
              >
                <div class="space-y-1.5">
                  <div class="flex items-start justify-between gap-2">
                    <span class="pd-ws-section-title">${escapeHtml(c.title)}</span>
                    <span class="pd-ws-res-chip text-xs mono-num ${encStatus.active ? 'text-[#D16B61]' : c.ready ? 'text-[#86B47A]' : 'text-[#A79C8A]'}">
                      ${encStatus.active ? '事件进行中' : c.ready ? '可开启' : '条件未满'}
                    </span>
                  </div>
                  <div class="text-xs text-[#E6CF9E]">${escapeHtml(c.reward)}</div>
                  <div class="pd-ws-helper-text mono-num">${escapeHtml(c.condition)}</div>
                  <div class="text-xs mono-num ${c.ready ? 'text-[#86B47A]' : 'text-[#D16B61]'}">${escapeHtml(c.deficitText)}</div>
                </div>
                <div class="flex justify-end pt-2 border-t border-[#3A3023]">
                  <button
                    type="button"
                    id="btnViewEvent_${c.id}"
                    data-ws-event-view="${c.id}"
                    class="pd-ws-btn pd-ws-btn-secondary pd-ws-btn-compact"
                  >
                    查看详情（零消耗） →
                  </button>
                </div>
              </div>
            `
            )
            .join('')}
        </div>

        <!-- 四魔王精华合成赦免徽章独立紧凑区 (§5.9) -->
        <div class="pd-ws-secondary-panel space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="pd-ws-section-title">四魔王精华 · 合成【赦免徽章】</div>
              <div class="pd-ws-helper-text">地狱各幕守关首领掉落四色精华（恐怖地带必掉），集齐各 1 枚即可合成赦免徽章用于角色面板重塑属性与专精配点。</div>
            </div>
            <span class="pd-ws-res-chip mono-num">当前持有徽章：<strong class="text-[#E6CF9E]">${Stage7Runtime.absolutionTokens || 0} 枚</strong></span>
          </div>
          ${renderQuoteTableHtml(essQuote.rows)}
          ${!essQuote.allOk ? `<div class="pd-ws-disable-reason">缺少四色魔王精华：${escapeHtml(essQuote.rows.filter(r => !r.ok).map(r => r.label).join('、'))}</div>` : ''}
          <div class="flex justify-end">
            <button
              type="button"
              id="btnCubeAbsolutionToken"
              ${!essQuote.allOk ? 'disabled' : ''}
              class="pd-ws-btn pd-ws-btn-primary"
            >
              合成【赦免徽章 ×1】
            </button>
          </div>
        </div>
      </div>
    `;
  },

  // ==========================================================================
  // 5.10 异界星盘 · `atlas_embed`（无重复外框、按效果分组、每节点唯一、保滚动位置）
  // ==========================================================================

  renderAtlasWorkshopPane(): void {
    if (typeof document === 'undefined') return;
    const model = evaluateAtlasWorkshopModel();

    const ptsEl = document.getElementById('atlasPointsBadge');
    if (ptsEl) ptsEl.textContent = String(model.availablePoints);
    const spentEl = document.getElementById('atlasSpentPointsBadge');
    if (spentEl) spentEl.textContent = String(model.spentPoints);

    const resetBtn = document.getElementById('btnResetAtlas') as HTMLButtonElement | null;
    if (resetBtn) {
      resetBtn.disabled = model.spentPoints <= 0;
    }
    const resetImpactEl = document.getElementById('atlasResetImpactText');
    if (resetImpactEl) {
      resetImpactEl.textContent =
        model.spentPoints > 0
          ? `免费重置（零金币/材料消耗）：全额退还已投入的 ${model.spentPoints} 点星盘点至可用池，并立即按 0 点星盘重算当前恐怖地带远征生态。`
          : '当前尚未投入任何星盘点，无需洗点重置。';
    }

    const listEl = document.getElementById('atlasNodesList');
    if (!listEl) return;
    const prevScroll = listEl.scrollTop || 0;

    listEl.innerHTML = model.groups
      .map(
        grp => `
        <div class="space-y-2">
          <div class="pd-ws-helper-text font-bold text-[#E6CF9E] tracking-wide">${escapeHtml(grp.title)}</div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${grp.nodes
              .map(
                n => `
                <div class="pd-ws-primary-panel border ${n.rank > 0 ? 'border-[#B69AD9]' : 'border-[#3A3023]'} flex flex-col justify-between space-y-2.5">
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="pd-ws-item-title text-[#E6CF9E]">${escapeHtml(n.name)}</span>
                      <span class="pd-ws-res-chip mono-num ${n.rank >= n.maxRank ? 'text-[#86B47A] border-[#86B47A]' : 'text-[#B69AD9]'}">
                        等级 ${n.rank} / ${n.maxRank}
                      </span>
                    </div>
                    <div class="pd-ws-helper-text">${escapeHtml(n.desc)}</div>
                    <div class="p-2.5 rounded bg-[#1C1915] border border-[#3A3023] text-xs mono-num space-y-1">
                      <div class="text-[#D4CAB9]">${escapeHtml(n.currentEffectText)}</div>
                      <div class="${n.rank >= n.maxRank ? 'text-[#86B47A] font-semibold' : 'text-[#B69AD9]'}">${escapeHtml(n.nextEffectText)}</div>
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#3A3023]">
                    <span class="pd-ws-helper-text mono-num ${!n.canAllocate ? 'text-[#A79C8A]' : 'text-[#86B47A]'}">
                      ${n.canAllocate ? '消耗 1 点可用星盘点' : escapeHtml(n.disableReason)}
                    </span>
                    <button
                      type="button"
                      data-atlas-id="${escapeHtml(n.id)}"
                      ${!n.canAllocate ? 'disabled' : ''}
                      class="atlas-alloc-btn pd-ws-btn pd-ws-btn-ritual pd-ws-btn-compact"
                    >
                      点亮星盘 (+1)
                    </button>
                  </div>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      `
      )
      .join('');

    if (prevScroll > 0) {
      listEl.scrollTop = prevScroll;
    }
    this.syncNavigationUI();
  },

  // ==========================================================================
  // §6.1 单一所有者事件委托与防重复提交执行器
  // ==========================================================================

  runWithSubmitGuard(fn: () => void): void {
    if (this._isSubmitting) return;
    this._isSubmitting = true;
    try {
      fn();
    } finally {
      this._isSubmitting = false;
    }
  },

  handleSubNavClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;

    const catBtn = target.closest('[data-ws-cat]') as HTMLElement | null;
    if (catBtn) {
      const cid = catBtn.getAttribute('data-ws-cat') as WorkshopCategoryId | null;
      if (cid) this.switchMobileCategory(cid);
      return;
    }

    const tabBtn = target.closest('.ws-btn[data-ws]') as HTMLElement | null;
    if (tabBtn) {
      const ws = tabBtn.getAttribute('data-ws');
      this.switchWorkshopTab(ws);
    }
  },

  handleContentChange(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;
    const gAuto = target.closest('[data-gheed-autosalv]') as HTMLInputElement | null;
    if (gAuto) {
      GheedGambleRuntime.autoSalvageTrash = Boolean(gAuto.checked);
      _wsDeps?.showToast(
        GheedGambleRuntime.autoSalvageTrash
          ? '已开启黑市自动拆解：单件与五连均仅保留暗金/套装/极品亮金入库，其余现场拆解返还 25% 金币与粉尘'
          : '已关闭黑市自动拆解：全部赌出装备均正常存入宝库',
        'info'
      );
      this.renderActiveWorkshopPage();
    }
  },

  handleContentInput(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || target.id !== 'inpWsRwCodexSearch') return;
    if (this.isRwSearchComposing) return;
    const inp = target as HTMLInputElement;
    this.rwCodexQuery = inp.value || '';
    this.renderActiveWorkshopPage();
  },

  handlePickerModalClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;
    if (target.id === 'workshopPickerModal' || target.closest('#btnCloseWorkshopPicker')) {
      this.closePickerModal(true);
      return;
    }
    const pickHost = target.closest('[data-ws-pick-host]') as HTMLElement | null;
    if (pickHost) {
      const uid = pickHost.getAttribute('data-ws-pick-host') || null;
      const tab = normalizeWorkshopTab(Game.workshopTab);
      const scopeKey = this.getScopeKeyForTab(tab);
      Game.wsSelectedHostUid = uid;
      this.trackedHostUidByScope[scopeKey] = uid;
      this.staleTargetNoticeByScope[scopeKey] = '';
      if (tab === 'lp') {
        const f = uid ? findItemAnywhere(uid) : null;
        this.revalidateLpDonorAgainstHost(f?.item || null);
      }
      this.closePickerModal(true);
      this.renderActiveWorkshopPage();
      return;
    }
    const pickDonor = target.closest('[data-ws-pick-donor]') as HTMLElement | null;
    if (pickDonor && !(pickDonor as HTMLButtonElement).disabled) {
      Game.wsSelectedDonorUid = pickDonor.getAttribute('data-ws-pick-donor') || null;
      this.closePickerModal(true);
      this.renderActiveWorkshopPage();
      return;
    }
    const pickSet = target.closest('[data-ws-pick-set-src]') as HTMLElement | null;
    if (pickSet) {
      this.setConvertSourceUid = pickSet.getAttribute('data-ws-pick-set-src') || null;
      this.closePickerModal(true);
      this.renderActiveWorkshopPage();
      return;
    }
    const pickGc = target.closest('[data-ws-pick-gc]') as HTMLElement | null;
    if (pickGc && !(pickGc as HTMLButtonElement).disabled) {
      InventoryWorkspace.altarCreationFocus.selectedGcUid = pickGc.getAttribute('data-ws-pick-gc') || null;
      InventoryWorkspace.altarCreationFocus.disappearedWarning = '';
      this.closePickerModal(true);
      this.renderActiveWorkshopPage();
    }
  },

  handleConfirmModalClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;
    if (
      target.id === 'workshopConfirmModal' ||
      target.closest('#btnCancelWorkshopConfirm') ||
      target.closest('#btnCloseWorkshopConfirmX')
    ) {
      this.closeConfirmModal(true);
      return;
    }
    if (target.closest('#btnCommitWorkshopConfirm')) {
      this.commitIrreversibleConfirm();
    }
  },

  openHelUnsocketConfirm(trigger?: HTMLElement | null): void {
    const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
    if (!found) return;
    const sockEval = evaluateHostSocketSlots(found.item, this.rwReferenceId);
    if (!sockEval.canHelUnsocket) {
      _wsDeps?.showToast(sockEval.helBlockReason || '当前不可洗孔', 'warn');
      return;
    }
    const realm = getActiveRealmContextInfo();
    const fpInput: WorkshopFingerprintInput = {
      actionId: 'hel_unsocket',
      hostUid: found.item.uid,
      materialKeys: ['rune_15_hel'],
      materialNeeds: { rune_15_hel: 1 },
    };
    const fp = computeWorkshopTargetFingerprint(fpInput);
    const hostSig = fp.split('::H(')[1]?.split(')::D(')[0] || '';

    this.openConfirmModal(
      {
        kind: 'hel_unsocket',
        title: '确认使用 15# 海尔洗空插槽',
        confirmBtnLabel: '确认销毁镶嵌物并洗空',
        confirmBtnTone: 'danger',
        fpInput,
        initialFingerprint: fp,
        snapMeta: { slotId: realm.slotId, realmKey: realm.realmKey, hostStateSig: hostSig },
        quoteRows: sockEval.helQuoteRows,
        staleInvalidatedReason: '',
        summaryHtml: `
          <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
            <div>目标装备：<strong class="${_wsDeps?.qualityCssClass(found.item) || ''}">${escapeHtml(found.item.displayName)}</strong> (${escapeHtml(getLocLabel(found.loc))})</div>
            <div class="text-[#86B47A]">保留部分：装备本体、总孔数 (${found.item.sockets} 孔) 与原有非插槽词缀</div>
            <div class="text-[#D16B61] font-semibold">永久失去：${escapeHtml(sockEval.destroyedItemsList.join('、'))}（不退回材料匣）</div>
          </div>
        `,
      },
      trigger
    );
  },

  openLpFusionConfirm(trigger?: HTMLElement | null): void {
    const lpPrev = evaluateLpFusionPreview(Game.wsSelectedHostUid, Game.wsSelectedDonorUid);
    if (!lpPrev.canExecute || !lpPrev.host || !lpPrev.donor) {
      _wsDeps?.showToast(lpPrev.blockReason || '未满足传奇熔合条件', 'warn');
      return;
    }
    const realm = getActiveRealmContextInfo();
    const fpInput: WorkshopFingerprintInput = {
      actionId: 'lp_fusion',
      hostUid: lpPrev.host.uid,
      donorUid: lpPrev.donor.uid,
      materialKeys: ['eternal_ember'],
      materialNeeds: { eternal_ember: 1 },
    };
    const fp = computeWorkshopTargetFingerprint(fpInput);
    const hostSig = fp.split('::H(')[1]?.split(')::D(')[0] || '';
    const donorSig = fp.split(')::D(')[1]?.split(')::C(')[0] || '';

    this.openConfirmModal(
      {
        kind: 'lp_fusion',
        title: '确认执行永恒传奇吞噬熔合',
        confirmBtnLabel: '确认吞噬祭品并熔合',
        confirmBtnTone: 'ritual',
        fpInput,
        initialFingerprint: fp,
        snapMeta: { slotId: realm.slotId, realmKey: realm.realmKey, hostStateSig: hostSig, donorStateSig: donorSig },
        quoteRows: lpPrev.quote.rows,
        staleInvalidatedReason: '',
        summaryHtml: `
          <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
            <div>暗金宿主：<strong class="q-unique">${escapeHtml(lpPrev.host.displayName)}</strong> (★ ${lpPrev.host.legendaryPotential} LP)</div>
            <div class="text-[#D16B61] font-semibold">永久销毁祭品：<strong class="${_wsDeps?.qualityCssClass(lpPrev.donor) || ''}">${escapeHtml(lpPrev.donor.displayName)}</strong>（未上锁 · 共 ${lpPrev.donorMods.length} 条词缀）</div>
            <div class="text-[#B69AD9]">融合效果：随机抽取 ${lpPrev.inheritCount} 条祭品词缀永久铭刻至宿主，宿主标记为已完成融合</div>
          </div>
        `,
      },
      trigger
    );
  },

  openCorruptConfirm(trigger?: HTMLElement | null): void {
    const cp = evaluateWorldstoneCorruptPreview(Game.wsSelectedHostUid);
    if (!cp.canExecute || !cp.host) {
      _wsDeps?.showToast(cp.blockReason || '当前装备不可执行腐化', 'warn');
      return;
    }
    const realm = getActiveRealmContextInfo();
    const fpInput: WorkshopFingerprintInput = {
      actionId: 'worldstone_corrupt',
      hostUid: cp.host.uid,
      materialKeys: ['worldstone_shard'],
      materialNeeds: { worldstone_shard: 1 },
    };
    const fp = computeWorkshopTargetFingerprint(fpInput);
    const hostSig = fp.split('::H(')[1]?.split(')::D(')[0] || '';

    this.openConfirmModal(
      {
        kind: 'worldstone_corrupt',
        title: '确认投入世界之石裂隙执行不可逆腐化',
        confirmBtnLabel: '确认承担 24% 砖化风险并腐化',
        confirmBtnTone: 'danger',
        fpInput,
        initialFingerprint: fp,
        snapMeta: { slotId: realm.slotId, realmKey: realm.realmKey, hostStateSig: hostSig },
        quoteRows: cp.quote.rows,
        staleInvalidatedReason: '',
        summaryHtml: `
          <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
            <div>目标装备：<strong class="${_wsDeps?.qualityCssClass(cp.host) || ''}">${escapeHtml(cp.host.displayName)}</strong> (${escapeHtml(getLocLabel(cp.hostLoc || ''))})</div>
            <div>保护状态：当前未开启圣物锁（不享受防砖化拦截保护）</div>
            <div class="text-[#D16B61] font-semibold">不可逆后果：立即标记为【已腐化】、剩余 FP 归零封盘，且有 24.0% 概率原有暗金/套装/符语/镶嵌崩解退化为 0 孔随机亮金！</div>
          </div>
        `,
      },
      trigger
    );
  },

  openSetConvertConfirm(trigger?: HTMLElement | null): void {
    const sp = evaluateSetConvertPreview(this.setConvertSourceUid);
    if (!sp.canExecute || !sp.sourceItem) {
      _wsDeps?.showToast(sp.blockReason || '未满足套装转化条件', 'warn');
      return;
    }
    const realm = getActiveRealmContextInfo();
    const fpInput: WorkshopFingerprintInput = {
      actionId: 'set_convert',
      hostUid: sp.sourceItem.uid,
      materialKeys: ['arcane_dust', 'blacksmith_shard'],
      materialNeeds: { arcane_dust: 10, blacksmith_shard: 2 },
    };
    const fp = computeWorkshopTargetFingerprint(fpInput);
    const hostSig = fp.split('::H(')[1]?.split(')::D(')[0] || '';

    this.openConfirmModal(
      {
        kind: 'set_convert',
        title: '确认消耗套装部件转化同套部位',
        confirmBtnLabel: '确认消耗并重铸同套部位',
        confirmBtnTone: 'danger',
        fpInput,
        initialFingerprint: fp,
        snapMeta: { slotId: realm.slotId, realmKey: realm.realmKey, hostStateSig: hostSig },
        quoteRows: sp.quote.rows,
        staleInvalidatedReason: '',
        summaryHtml: `
          <div class="pd-ws-secondary-panel space-y-1.5 text-xs mono-num">
            <div>所属套装：<strong class="q-set">${escapeHtml(sp.familyName)}</strong></div>
            <div class="text-[#D16B61] font-semibold">永久消耗源部件：【${escapeHtml(sp.sourceItem.displayName)}】 (${escapeHtml(sp.sourceLocLabel)})</div>
            <div class="text-[#86B47A]">转化范围：按稀有度权重随机转化为同套装其余 ${sp.targetSiblingsCount} 个部位之一</div>
          </div>
        `,
      },
      trigger
    );
  },

  commitIrreversibleConfirm(): void {
    this.runWithSubmitGuard(() => {
      const pending = this.pendingConfirm;
      if (!pending) return;

      // 提交前重读实时角色/共享域、UID、锁定、腐化与材料价格；任何不符立即中止重算，零消耗！
      const curFp = computeWorkshopTargetFingerprint(pending.fpInput);
      let liveQuoteRows: WorkshopCostQuoteRow[] = [];
      if (pending.kind === 'hel_unsocket') {
        const f = pending.fpInput.hostUid ? findItemAnywhere(pending.fpInput.hostUid) : null;
        liveQuoteRows = evaluateHostSocketSlots(f?.item || null).helQuoteRows;
      } else if (pending.kind === 'lp_fusion') {
        liveQuoteRows = evaluateLpFusionPreview(pending.fpInput.hostUid, pending.fpInput.donorUid).quote.rows;
      } else if (pending.kind === 'worldstone_corrupt') {
        liveQuoteRows = evaluateWorldstoneCorruptPreview(pending.fpInput.hostUid).quote.rows;
      } else if (pending.kind === 'set_convert') {
        liveQuoteRows = evaluateSetConvertPreview(pending.fpInput.hostUid).quote.rows;
      }

      const preChk = verifyWorkshopActionPreconditions(pending.fpInput, pending.snapMeta, liveQuoteRows);
      if (!preChk.ok || curFp !== pending.initialFingerprint) {
        const msg = preChk.reason || '目标装备或材料状态已发生变更，已安全中止（未消耗任何材料），请重新核对确认';
        this.closeConfirmModal(false);
        _wsDeps?.showToast(msg, 'error');
        this.renderActiveWorkshopPage();
        return;
      }

      const kind = pending.kind;
      const hostUid = pending.fpInput.hostUid || null;
      const donorUid = pending.fpInput.donorUid || null;
      this.closeConfirmModal(false);

      if (kind === 'hel_unsocket' && hostUid) {
        const found = findItemAnywhere(hostUid);
        if (!found) return;
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        unsocketWithHel(found.item);
        const diff = computeItemCraftDiffLines(beforeSnap, found.item);
        this.setLastResult('runeword', {
          title: `已洗空【${found.item.displayName}】插槽`,
          tone: 'warn',
          costSummary: '消耗：15# 海尔 (Hel) ×1',
          changes: diff.changes,
          addedLines: diff.addedLines,
          removedLines: diff.removedLines,
        });
        _wsDeps?.renderAll();
      } else if (kind === 'lp_fusion' && hostUid && donorUid) {
        const hFound = findItemAnywhere(hostUid);
        const dFound = findItemAnywhere(donorUid);
        if (!hFound || !dFound) return;
        const beforeSnap = captureItemSnapshotForDiff(hFound.item);
        const donorName = dFound.item.displayName;
        runLpFusion(hostUid, donorUid);
        const afterHost = findItemAnywhere(hostUid)?.item;
        const diff = computeItemCraftDiffLines(beforeSnap, afterHost);
        // LP 融合完成后宿主不再满足未融合 LP 候选，清理已消耗宿主追踪防止误选下一件
        this.trackedHostUidByScope.lp = null;
        Game.wsSelectedHostUid = null;
        this.staleTargetNoticeByScope.lp = '';
        this.setLastResult('lp', {
          title: afterHost ? `熔合完成：${afterHost.displayName}` : '传奇熔合完成',
          tone: 'ritual',
          costSummary: `消耗：永恒余烬 ×1 · 已吞噬销毁【${donorName}】`,
          changes: diff.changes,
          addedLines: diff.addedLines,
          removedLines: diff.removedLines,
        });
        this.renderActiveWorkshopPage();
      } else if (kind === 'worldstone_corrupt' && hostUid) {
        const found = findItemAnywhere(hostUid);
        if (!found) return;
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        runWorldstoneCorrupt(hostUid);
        const afterItem = findItemAnywhere(hostUid)?.item;
        const diff = computeItemCraftDiffLines(beforeSnap, afterItem);
        const isBrick = Boolean(afterItem && String(afterItem.corruptionTag || '').includes('砖化'));
        // 已腐化目标不可再次腐化，清除选中防止误点下一件装备
        this.trackedHostUidByScope.corrupt = null;
        Game.wsSelectedHostUid = null;
        this.staleTargetNoticeByScope.corrupt = '';
        this.setLastResult('corrupt', {
          title: afterItem ? `${isBrick ? '腐化坍缩砖化' : '世界之石腐化完成'}：${afterItem.displayName}` : '世界腐化完成',
          tone: isBrick ? 'danger' : 'success',
          costSummary: '消耗：世界之石碎片 ×1',
          changes: diff.changes,
          addedLines: diff.addedLines,
          removedLines: diff.removedLines,
        });
        this.renderActiveWorkshopPage();
      } else if (kind === 'set_convert' && hostUid) {
        const srcFound = findItemAnywhere(hostUid);
        const srcName = srcFound?.item?.displayName || '原套装部件';
        const converted = Stage6Runtime.executeConvertDuplicateSetPiece(hostUid);
        if (converted) {
          this.setConvertSourceUid = converted.uid;
          this.setLastResult('caster_craft', {
            title: `套装转化完成：获得【${converted.displayName}】`,
            tone: 'success',
            costSummary: `消耗：【${srcName}】 ×1 + 奥术粉尘 ×10 + 铁匠碎块 ×2`,
            changes: [`${srcName} → ${converted.displayName}`],
            addedLines: (converted.modifiers || []).map((m: any) => formatStatLine(m.stat, m.value, converted)),
            removedLines: [],
          });
          this.renderActiveWorkshopPage();
        }
      }
    });
  },

  handleContentClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;

    // 1. 纯 UI 切换动作（零资源副作用）
    const helpBtn = target.closest('[data-ws-toggle-help]') as HTMLElement | null;
    if (helpBtn) {
      const t = normalizeWorkshopTab(helpBtn.getAttribute('data-ws-toggle-help'));
      this.helpOpenByTab[t] = !this.helpOpenByTab[t];
      this.renderActiveWorkshopPage();
      return;
    }

    const openPickerBtn = target.closest('[data-ws-open-picker]') as HTMLElement | null;
    if (openPickerBtn && !(openPickerBtn as HTMLButtonElement).disabled) {
      const pKind = openPickerBtn.getAttribute('data-ws-open-picker') as PickerTargetKind | null;
      if (pKind) this.openPickerModal(pKind, openPickerBtn);
      return;
    }

    const hostBtn = target.closest('.ws-host-btn[data-ws-host]') as HTMLElement | null;
    if (hostBtn) {
      const uid = hostBtn.getAttribute('data-ws-host') || null;
      const tab = normalizeWorkshopTab(Game.workshopTab);
      const scopeKey = this.getScopeKeyForTab(tab);
      Game.wsSelectedHostUid = uid;
      this.trackedHostUidByScope[scopeKey] = uid;
      this.staleTargetNoticeByScope[scopeKey] = '';
      if (tab === 'lp') {
        const f = uid ? findItemAnywhere(uid) : null;
        this.revalidateLpDonorAgainstHost(f?.item || null);
      }
      this.renderActiveWorkshopPage();
      return;
    }

    const rwSlotBtn = target.closest('[data-ws-rw-slot]') as HTMLElement | null;
    if (rwSlotBtn) {
      this.rwSlotFilter = (rwSlotBtn.getAttribute('data-ws-rw-slot') as any) || 'all';
      this.renderActiveWorkshopPage();
      return;
    }

    const rwPaneBtn = target.closest('[data-ws-rw-pane]') as HTMLElement | null;
    if (rwPaneBtn) {
      this.rwSubPane = (rwPaneBtn.getAttribute('data-ws-rw-pane') as any) || 'runes';
      this.renderActiveWorkshopPage();
      return;
    }

    if (target.closest('[data-ws-rw-toggle-owned]')) {
      this.rwRunesOwnedOnly = !this.rwRunesOwnedOnly;
      this.renderActiveWorkshopPage();
      return;
    }

    if (target.closest('[data-ws-rw-toggle-all]')) {
      this.rwCodexShowAll = !this.rwCodexShowAll;
      this.renderActiveWorkshopPage();
      return;
    }

    const rwRefBtn = target.closest('[data-ws-rw-ref]') as HTMLElement | null;
    if (rwRefBtn) {
      const rid = rwRefBtn.getAttribute('data-ws-rw-ref') || '';
      this.rwReferenceId = rid || null;
      this.renderActiveWorkshopPage();
      return;
    }

    const cubeModeBtn = target.closest('[data-ws-cube-submode]') as HTMLElement | null;
    if (cubeModeBtn) {
      const nextMode = (cubeModeBtn.getAttribute('data-ws-cube-submode') === 'upgrade' ? 'upgrade' : 'socket') as
        | 'socket'
        | 'upgrade';
      if (this.cubeSubMode !== nextMode) {
        this.cubeSubMode = nextMode;
        // §5.2 切换模式仅在目标仍合法时保留
        const nextCands = this.getCandidatesForTabScope('cube_socket');
        if (Game.wsSelectedHostUid && !nextCands.some(c => c.item.uid === Game.wsSelectedHostUid)) {
          Game.wsSelectedHostUid = null;
        }
        const scopeKey = this.getScopeKeyForTab('cube_socket');
        this.trackedHostUidByScope[scopeKey] = Game.wsSelectedHostUid;
        this.staleTargetNoticeByScope[scopeKey] = '';
        this.renderActiveWorkshopPage();
      }
      return;
    }

    const fpPlanBtn = target.closest('[data-ws-fp-plan]') as HTMLElement | null;
    if (fpPlanBtn) {
      const m = fpPlanBtn.getAttribute('data-ws-fp-plan') as FpCraftModeId | null;
      if (m === 'lock_prefix' || m === 'lock_suffix' || m === 'divine') {
        this.fpPlanMode = m;
        this.renderActiveWorkshopPage();
      }
      return;
    }

    const casterSubBtn = target.closest('[data-ws-caster-submode]') as HTMLElement | null;
    if (casterSubBtn) {
      this.casterSubMode = casterSubBtn.getAttribute('data-ws-caster-submode') === 'set_convert' ? 'set_convert' : 'orange';
      this.renderActiveWorkshopPage();
      return;
    }

    const orangeSeriesBtn = target.closest('[data-ws-orange-series]') as HTMLElement | null;
    if (orangeSeriesBtn) {
      const nextSeries = (orangeSeriesBtn.getAttribute('data-ws-orange-series') || 'caster') as OrangeCraftSeriesId;
      this.orangeSeries = nextSeries;
      const firstInSeries = ORANGE_CRAFT_RECIPES.find(r => r.series === nextSeries);
      if (firstInSeries) this.orangeRecipeId = firstInSeries.id;
      this.renderActiveWorkshopPage();
      return;
    }

    const orangeRecBtn = target.closest('[data-ws-orange-recipe]') as HTMLElement | null;
    if (orangeRecBtn) {
      const rid = orangeRecBtn.getAttribute('data-ws-orange-recipe') as OrangeCraftRecipeId | null;
      if (rid && ORANGE_CRAFT_RECIPES.some(r => r.id === rid)) {
        this.orangeRecipeId = rid;
        this.renderActiveWorkshopPage();
      }
      return;
    }

    const setSrcBtn = target.closest('[data-ws-set-src]') as HTMLElement | null;
    if (setSrcBtn) {
      this.setConvertSourceUid = setSrcBtn.getAttribute('data-ws-set-src') || null;
      this.renderActiveWorkshopPage();
      return;
    }

    const relicSegBtn = target.closest('[data-ws-relic-seg]') as HTMLElement | null;
    if (relicSegBtn) {
      const seg = relicSegBtn.getAttribute('data-ws-relic-seg') as AltarCraftKind | null;
      if (seg) {
        InventoryWorkspace.altarCreationFocus.craftKind = seg;
        if (seg !== 'charm_reroll_gc') {
          InventoryWorkspace.altarCreationFocus.selectedGcUid = null;
          InventoryWorkspace.altarCreationFocus.disappearedWarning = '';
        }
        this.renderActiveWorkshopPage();
      }
      return;
    }

    const altarSelGc = target.closest('[data-altar-select-gc]') as HTMLElement | null;
    if (altarSelGc) {
      InventoryWorkspace.altarCreationFocus.selectedGcUid = altarSelGc.getAttribute('data-altar-select-gc') || null;
      InventoryWorkspace.altarCreationFocus.disappearedWarning = '';
      this.renderActiveWorkshopPage();
      return;
    }

    if (target.closest('[data-ws-toggle-gamble-prob]')) {
      this.gambleProbHelpOpen = !this.gambleProbHelpOpen;
      this.renderActiveWorkshopPage();
      return;
    }

    const evViewBtn = target.closest('[data-ws-event-view]') as HTMLElement | null;
    if (evViewBtn) {
      const evId = evViewBtn.getAttribute('data-ws-event-view') as PandemoniumEventId | null;
      if (evId) {
        this.lastPandemoniumCardId = evId;
        this.pandemoniumViewEvent = evId;
        this.renderActiveWorkshopPage();
      }
      return;
    }

    if (target.closest('[data-ws-event-back]')) {
      const returnCardId = this.lastPandemoniumCardId;
      this.pandemoniumViewEvent = null;
      this.renderActiveWorkshopPage();
      if (returnCardId && typeof document !== 'undefined') {
        const viewBtn = document.getElementById(`btnViewEvent_${returnCardId}`);
        if (viewBtn && typeof viewBtn.focus === 'function') {
          try {
            viewBtn.focus({ preventScroll: false });
          } catch {}
        }
      }
      return;
    }

    if (target.closest('[data-ws-goto-battle]')) {
      _wsDeps?.switchMainTab('battle');
      return;
    }

    const gInsp = target.closest('[data-gheed-inspect]') as HTMLElement | null;
    if (gInsp) {
      const uid = gInsp.getAttribute('data-gheed-inspect');
      const found = uid ? findItemAnywhere(uid) : null;
      if (!found) {
        _wsDeps?.showToast('该装备已被转移或拆解', 'info');
        this.renderActiveWorkshopPage();
        return;
      }
      Game.selectedItemUid = found.item.uid;
      if (found.loc === 'bag' || found.loc === 'stash') {
        Game.inventoryTab = found.loc;
      }
      InventoryWorkspace.syncPaneToSelectedItemIfExternal();
      _wsDeps?.switchMainTab('inventory');
      return;
    }

    // 2. 不可逆操作 -> 打开二次确认框（零即时消耗！）
    const helBtn = target.closest('#btnHelUnsocket') as HTMLButtonElement | null;
    if (helBtn && !helBtn.disabled) {
      this.openHelUnsocketConfirm(helBtn);
      return;
    }

    const lpFuseBtn = target.closest('#btnExecuteLpFuse') as HTMLButtonElement | null;
    if (lpFuseBtn && !lpFuseBtn.disabled) {
      this.openLpFusionConfirm(lpFuseBtn);
      return;
    }

    const corruptBtn = target.closest('#btnExecuteCorrupt') as HTMLButtonElement | null;
    if (corruptBtn && !corruptBtn.disabled) {
      this.openCorruptConfirm(corruptBtn);
      return;
    }

    const setConvBtn = target.closest('#btnConvertSetPiece') as HTMLButtonElement | null;
    if (setConvBtn && !setConvBtn.disabled) {
      this.openSetConvertConfirm(setConvBtn);
      return;
    }

    // 3. 普通连续工艺与单次提交操作（统一走 _isSubmitting 互斥防连击）
    this.runWithSubmitGuard(() => {
      const runeBtn = target.closest('.insert-rune-btn[data-insert-rune]') as HTMLButtonElement | null;
      if (runeBtn && !runeBtn.disabled) {
        const rid = runeBtn.getAttribute('data-insert-rune') || '';
        const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
        if (!found) {
          _wsDeps?.showToast('目标装备已不存在，请重新选择（零消耗）', 'warn');
          this.renderActiveWorkshopPage();
          return;
        }
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        const ok = socketRuneIntoItem(found.item, rid, false);
        if (ok) {
          const diff = computeItemCraftDiffLines(beforeSnap, found.item);
          this.setLastResult('runeword', {
            title: found.item.activeRunewordId
              ? `符文之语觉醒：${found.item.displayName}`
              : `已镶入【${RUNE_MAP[rid]?.name || rid}】`,
            tone: 'success',
            costSummary: `消耗：${RUNE_MAP[rid]?.name || rid} ×1`,
            changes: diff.changes,
            addedLines: diff.addedLines,
            removedLines: diff.removedLines,
          });
          _wsDeps?.renderAll();
        }
        return;
      }

      const jwlBtn = target.closest('.insert-jewel-btn[data-insert-jewel]') as HTMLButtonElement | null;
      if (jwlBtn && !jwlBtn.disabled) {
        const jid = jwlBtn.getAttribute('data-insert-jewel') || '';
        const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
        if (!found) {
          _wsDeps?.showToast('目标装备已不存在，请重新选择（零消耗）', 'warn');
          this.renderActiveWorkshopPage();
          return;
        }
        const jName =
          JEWEL_MAP[jid]?.name ||
          (Game.drawer?.customJewels || []).find((x: any) => x && x.uid === jid)?.name ||
          '赫拉迪姆宝珠';
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        const ok = socketJewelIntoItem(found.item, jid, false);
        if (ok) {
          const diff = computeItemCraftDiffLines(beforeSnap, found.item);
          this.setLastResult('runeword', {
            title: `已镶入宝珠【${jName}】`,
            tone: 'success',
            costSummary: `消耗：${jName} ×1`,
            changes: diff.changes,
            addedLines: diff.addedLines,
            removedLines: diff.removedLines,
          });
          _wsDeps?.renderAll();
        }
        return;
      }

      const cubeSocBtn = target.closest('#btnCubeRollSockets') as HTMLButtonElement | null;
      if (cubeSocBtn && !cubeSocBtn.disabled) {
        const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
        if (!found) return;
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        Stage6Runtime.executeCubeSocketRoll();
        const afterItem = findItemAnywhere(beforeSnap!.uid)?.item;
        if (afterItem && (afterItem.sockets || 0) > 0) {
          const diff = computeItemCraftDiffLines(beforeSnap, afterItem);
          // 已开孔装备不再属于 0 孔候选，清理追踪防止自动滑向下一件 0 孔底材
          this.trackedHostUidByScope['cube_socket:socket'] = null;
          Game.wsSelectedHostUid = null;
          this.staleTargetNoticeByScope['cube_socket:socket'] = '';
          this.setLastResult('cube_socket', {
            title: `方块打孔完成：${afterItem.displayName}（开启 ${afterItem.sockets} 孔）`,
            tone: 'success',
            costSummary: '消耗：7# 塔尔 ×1 + 10# 书尔 ×1 + 奥术粉尘 ×8',
            changes: diff.changes,
            addedLines: diff.addedLines,
            removedLines: diff.removedLines,
          });
          this.renderActiveWorkshopPage();
        }
        return;
      }

      const larzukBtn = target.closest('#btnLarzukSocket') as HTMLButtonElement | null;
      if (larzukBtn && !larzukBtn.disabled) {
        const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
        if (!found) return;
        const vBefore = getOwnedMaterialCount('larzuk_voucher');
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        Stage6Runtime.executeLarzukQuestSocket();
        const afterItem = findItemAnywhere(beforeSnap!.uid)?.item;
        if (afterItem && (afterItem.sockets || 0) > 0) {
          const diff = computeItemCraftDiffLines(beforeSnap, afterItem);
          this.trackedHostUidByScope['cube_socket:socket'] = null;
          Game.wsSelectedHostUid = null;
          this.staleTargetNoticeByScope['cube_socket:socket'] = '';
          this.setLastResult('cube_socket', {
            title: `拉苏克打孔完成：${afterItem.displayName}（开启 ${afterItem.sockets} 孔）`,
            tone: 'success',
            costSummary: vBefore > 0 ? '消耗：拉苏克任务打孔券 ×1（免余烬）' : '消耗：永恒余烬 ×1',
            changes: diff.changes,
            addedLines: diff.addedLines,
            removedLines: diff.removedLines,
          });
          this.renderActiveWorkshopPage();
        }
        return;
      }

      const upgBtn = target.closest('[data-ws-upgrade-uid]') as HTMLButtonElement | null;
      if (upgBtn && !upgBtn.disabled) {
        const uid = upgBtn.getAttribute('data-ws-upgrade-uid') || '';
        const found = uid ? findItemAnywhere(uid) : null;
        if (!found) return;
        const specBefore = getBaseUpgradeRecipeSpec(found.item);
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        if (specBefore && upgradeItemBaseToElite(uid)) {
          const afterItem = findItemAnywhere(uid)?.item;
          const diff = computeItemCraftDiffLines(beforeSnap, afterItem);
          this.setLastResult('cube_socket', {
            title: `底材升阶完成：${afterItem?.displayName || beforeSnap?.displayName}`,
            tone: 'success',
            costSummary: `消耗：${specBefore.r1Name} ×1 + ${specBefore.r2Name} ×1 + 铁匠碎块 ×${specBefore.shards}`,
            changes: diff.changes,
            addedLines: diff.addedLines,
            removedLines: diff.removedLines,
          });
          _wsDeps?.renderAll();
        }
        return;
      }

      const fpExecBtn = target.closest('#btnExecuteFpCraft') as HTMLButtonElement | null;
      if (fpExecBtn && !fpExecBtn.disabled) {
        const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
        if (!found) return;
        const fpCheck = evaluateFpCraftPreview(found.item, this.fpPlanMode);
        if (!fpCheck.canExecute) {
          _wsDeps?.showToast(fpCheck.blockReason || '当前不可执行潜能洗练', 'warn');
          this.renderActiveWorkshopPage();
          return;
        }
        const beforeSnap = captureItemSnapshotForDiff(found.item);
        const dustCost = this.fpPlanMode === 'divine' ? 6 : 10;
        const shardCost = this.fpPlanMode === 'divine' ? 1 : 3;
        runFpCraft(found.item.uid, this.fpPlanMode);
        const diff = computeItemCraftDiffLines(beforeSnap, found.item, true);
        const fpSpent = (beforeSnap?.fp || 0) - (found.item.forgingPotential || 0);
        this.setLastResult('fp', {
          title: `潜能洗练完成：${found.item.displayName}${found.item.forgingPotential <= 0 ? '（潜能归零已封盘）' : ''}`,
          tone: fpSpent === 0 ? 'ritual' : 'success',
          costSummary: `消耗：奥术粉尘 ×${dustCost} + 铁匠碎块 ×${shardCost} · ${fpSpent === 0 ? '★免耗暴击 0 FP' : `潜能 -${fpSpent} FP`}`,
          changes: diff.changes,
          addedLines: diff.addedLines,
          removedLines: diff.removedLines,
        });
        this.renderActiveWorkshopPage();
        return;
      }

      const orangeExecBtn = target.closest('#btnExecuteOrangeCraft') as HTMLButtonElement | null;
      if (orangeExecBtn && !orangeExecBtn.disabled) {
        const prev = evaluateOrangeCraftPreview(this.orangeRecipeId);
        if (!prev.canExecute) {
          _wsDeps?.showToast(prev.blockReason || '手工铸造材料不足', 'error');
          this.renderActiveWorkshopPage();
          return;
        }
        const rId = prev.spec.id;
        if (rId === 'caster_amulet') Stage6Runtime.executeCraftCasterAmulet();
        else if (rId === 'blood_gloves') Stage6Runtime.executeCraftBloodGloves();
        else if (rId === 'blood_ring') Stage6Runtime.executeCraftBloodRing();
        else if (rId === 'blood_belt') Stage6Runtime.executeCraftBloodBelt();
        else Stage6Runtime.executeExtendedCraftRecipe(rId);

        const minted = Stage6Runtime.lastCraftedItem;
        if (minted) {
          this.setLastResult('caster_craft', {
            title: `熔铸出炉：${minted.displayName}（已存入共享仓库）`,
            tone: 'success',
            costSummary: `消耗：${RUNE_MAP[prev.spec.runeId]?.name || prev.spec.runeId} ×1 + 奥术粉尘 ×${prev.spec.dust}`,
            changes: [`物品等级 ilvl ${minted.ilvl} · 锻造潜能 ${minted.forgingPotential} FP`],
            addedLines: (minted.modifiers || []).map((m: any) => formatStatLine(m.stat, m.value, minted)),
            removedLines: [],
          });
          this.renderActiveWorkshopPage();
        }
        return;
      }

      const eqCraftBtn = target.closest('[data-equip-crafted-uid]') as HTMLElement | null;
      if (eqCraftBtn) {
        const cUid = eqCraftBtn.getAttribute('data-equip-crafted-uid');
        const found = cUid ? findItemAnywhere(cUid) : null;
        if (!found || found.loc === 'equipped') return;
        const rawSlot = BASES[found.item.baseId]?.slot || 'amulet';
        const targetSlot =
          rawSlot === 'ring' ? (!Game.equipped.ring ? 'ring' : !Game.equipped.ring_2 ? 'ring_2' : 'ring') : rawSlot;
        const chk = checkCanEquipToTarget(found.item, targetSlot);
        if (!chk.ok) {
          _wsDeps?.showToast(
            chk.reason ||
              `未达穿戴门槛：需 Lv.${chk.req.reqLvl}${chk.req.reqStr ? ` · 力${chk.req.reqStr}` : ''}${chk.req.reqDex ? ` · 敏${chk.req.reqDex}` : ''}`,
            'warn'
          );
          return;
        }
        if (found.loc === 'stash') Game.stash.splice(found.idx, 1);
        else if (found.loc === 'bag') {
          Game.bag.splice(found.idx, 1);
          if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.rebalanceDualSatchel === 'function') {
            ChronicleRuntime.rebalanceDualSatchel();
          }
        }
        if (Game.equipped[targetSlot]) returnReplacedGearToSafeContainer(Game.equipped[targetSlot]);
        Game.equipped[targetSlot] = found.item;
        if (targetSlot === 'weapon' || targetSlot === 'alt_weapon') {
          reconcileIncompatibleOffhand(targetSlot);
        }
        syncLiveVitalsToAggregatedCaps();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        _wsDeps?.showToast(`已穿戴手工橙装【${found.item.displayName}】`, 'gold');
        _wsDeps?.renderAll();
        return;
      }

      const altarCreateAct = target.closest('[data-altar-create-act]') as HTMLButtonElement | null;
      if (altarCreateAct && !altarCreateAct.disabled) {
        const cKind = altarCreateAct.getAttribute('data-altar-create-act');
        if (cKind === 'charm_infuse') {
          const prevCnt = (Stage6Runtime.reserveCharms || []).length;
          Stage6Runtime.rollNewCharmWithDust();
          const newest = (Stage6Runtime.reserveCharms || [])[0];
          if ((Stage6Runtime.reserveCharms || []).length > prevCnt && newest) {
            this.setLastResult('relic_creation', {
              title: `灌注获得护身符：【${newest.name}】`,
              tone: 'success',
              costSummary: '消耗：奥术粉尘 ×6 · 已存入备用护符匣',
              changes: [newest.desc || ''],
              addedLines: [],
              removedLines: [],
            });
          }
          _wsDeps?.renderAll();
        } else if (cKind === 'charm_reroll_gc') {
          const selUid = InventoryWorkspace.altarCreationFocus.selectedGcUid;
          const validGc = selUid
            ? (Stage6Runtime.reserveCharms || []).find((c: any) => c && c.uid === selUid && Stage6Runtime.canRerollGrandCharm(c))
            : null;
          if (!validGc) {
            InventoryWorkspace.altarCreationFocus.selectedGcUid = null;
            InventoryWorkspace.altarCreationFocus.disappearedWarning =
              '目标 1×3 超大板已不存在、已转移或已被锁定，请重新手动选择目标（未消耗粉尘）';
            _wsDeps?.showToast('目标 1×3 超大板已失效，请重新手动选择（未扣除粉尘）', 'warn');
            this.renderActiveWorkshopPage();
            return;
          }
          const oldDesc = validGc.desc || validGc.name;
          const ok = Stage6Runtime.rerollGrandCharmInReserve(validGc.uid);
          if (ok) {
            if (validGc.locked) {
              InventoryWorkspace.altarCreationFocus.selectedGcUid = null;
              InventoryWorkspace.altarCreationFocus.disappearedWarning = '';
            }
            this.setLastResult('relic_creation', {
              title: `大板重洗完成：【${validGc.name}】${validGc.locked ? '（出极品已自动🔒加锁）' : ''}`,
              tone: 'success',
              costSummary: '消耗：奥术粉尘 ×4',
              changes: [`洗练前：${oldDesc}`, `洗练后：${validGc.desc || validGc.name}`],
              addedLines: [],
              removedLines: [],
            });
            this.renderActiveWorkshopPage();
          }
        } else if (cKind === 'jewel_carve') {
          const dustBefore = getOwnedMaterialCount('arcane_dust');
          const prevTopUid = (Game.drawer?.customJewels || [])[0]?.uid || null;
          carveRandomJewelWithDust();
          const dustAfter = getOwnedMaterialCount('arcane_dust');
          const newest = (Game.drawer?.customJewels || [])[0];
          const storedNew = Boolean(newest && newest.uid !== prevTopUid);
          if (storedNew && newest) {
            this.setLastResult('relic_creation', {
              title: `雕琢出炉：【${newest.name}】`,
              tone: 'success',
              costSummary: '消耗：奥术粉尘 ×15',
              changes: [newest.desc || ''],
              addedLines: [],
              removedLines: [],
            });
            this.renderActiveWorkshopPage();
          } else if (dustAfter !== dustBefore) {
            const refundDust = Math.max(0, dustAfter - (dustBefore - 15));
            this.setLastResult('relic_creation', {
              title: '宝珠雕琢完成（60 槽宝珠匣已满，新宝珠已自动折算粉尘）',
              tone: 'warn',
              costSummary: `消耗：奥术粉尘 ×15${refundDust > 0 ? ` · 自动折粉返还 +${refundDust}` : ''}`,
              changes: ['当前 60 槽宝珠收纳匣已满且无法汰换更高分旧珠，新雕琢宝珠已自动折算粉尘'],
              addedLines: [],
              removedLines: [],
            });
            this.renderActiveWorkshopPage();
          }
        } else if (cKind === 'jewel_keystone') {
          const shardBefore = getOwnedMaterialCount('worldstone_shard');
          const dustBefore = getOwnedMaterialCount('arcane_dust');
          const prevTopUid = (Game.drawer?.customJewels || [])[0]?.uid || null;
          carveKeystoneJewelWithShard();
          const shardAfter = getOwnedMaterialCount('worldstone_shard');
          const dustAfter = getOwnedMaterialCount('arcane_dust');
          const newest = (Game.drawer?.customJewels || [])[0];
          const storedNew = Boolean(newest && newest.uid !== prevTopUid);
          if (shardAfter < shardBefore) {
            if (storedNew && newest) {
              this.setLastResult('relic_creation', {
                title: `世界石凝练出炉：【${newest.name}】`,
                tone: 'ritual',
                costSummary: '消耗：奥术粉尘 ×45 + 世界之石碎片 ×1',
                changes: [newest.desc || ''],
                addedLines: [],
                removedLines: [],
              });
            } else {
              const refundDust = Math.max(0, dustAfter - (dustBefore - 45));
              this.setLastResult('relic_creation', {
                title: '世界石凝练完成（60 槽宝珠匣已满，新神珠已自动折算粉尘）',
                tone: 'warn',
                costSummary: `消耗：奥术粉尘 ×45 + 世界之石碎片 ×1${refundDust > 0 ? ` · 自动折粉返还 +${refundDust}` : ''}`,
                changes: ['当前 60 槽宝珠收纳匣已满且全为锁定/满变旧珠，新凝练神珠已自动折算粉尘'],
                addedLines: [],
                removedLines: [],
              });
            }
            this.renderActiveWorkshopPage();
          }
        }
        return;
      }

      const teleBtn = target.closest('[data-buy-tele-staff]') as HTMLButtonElement | null;
      if (teleBtn && !teleBtn.disabled) {
        const prevWinY = typeof window !== 'undefined' ? (window as any).scrollY || 0 : 0;
        GheedGambleRuntime.buyDrognanTeleportStaff();
        if (typeof window !== 'undefined' && typeof (window as any).scrollTo === 'function' && prevWinY > 0) {
          (window as any).scrollTo(0, prevWinY);
        }
        return;
      }

      const gBuyBtn = target.closest('[data-gheed-buy]') as HTMLButtonElement | null;
      if (gBuyBtn && !gBuyBtn.disabled) {
        const prevWinY = typeof window !== 'undefined' ? (window as any).scrollY || 0 : 0;
        const stId = gBuyBtn.getAttribute('data-gheed-buy');
        const cnt = Number(gBuyBtn.getAttribute('data-gheed-cnt')) || 1;
        GheedGambleRuntime.executeGamble(stId, cnt);
        if (typeof window !== 'undefined' && typeof (window as any).scrollTo === 'function' && prevWinY > 0) {
          (window as any).scrollTo(0, prevWinY);
        }
        return;
      }

      // 终局秘境操作（含活动进行中防重复开启拦截 §5.9）
      if (target.closest('#btnForgeKeySet')) {
        if ((Game.drawer.materials.arcane_dust || 0) < 15) {
          _wsDeps?.showToast('奥术粉尘不足 15 点，无法凝练红门三钥', 'error');
          return;
        }
        Game.drawer.materials.arcane_dust -= 15;
        Stage7Runtime.keys.terror += 1;
        Stage7Runtime.keys.hate += 1;
        Stage7Runtime.keys.destruction += 1;
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        SoundFx.runeDrop();
        _wsDeps?.showToast('已凝练【恐惧 + 憎恨 + 毁灭之钥】各 1 把', 'gold');
        _wsDeps?.renderAll();
        return;
      }

      if (target.closest('#btnCubeAbsolutionToken')) {
        Stage7Runtime.cubeTokenOfAbsolution();
        return;
      }

      const isEventLaunchBtn =
        target.closest('#btnOpenMiniUber') ||
        target.closest('#btnOpenUberTristram') ||
        target.closest('#btnSummonDCloneNow') ||
        target.closest('#btnOpenWt3PinnacleBoss') ||
        target.closest('#btnOpenSecretCowLevel');
      if (isEventLaunchBtn) {
        const enc = this.getActiveSpecialEncounterStatus();
        if (enc.active) {
          _wsDeps?.showToast(`【${enc.title}】正在进行中，禁止重复开启覆盖当前首领战`, 'warn');
          this.renderActiveWorkshopPage();
          return;
        }
        if (target.closest('#btnOpenMiniUber')) Stage7Runtime.openNextMiniUberPortal();
        else if (target.closest('#btnOpenUberTristram')) Stage7Runtime.openUberTristramPortal();
        else if (target.closest('#btnSummonDCloneNow')) Stage7Runtime.triggerWorldEventDiabloClone(true);
        else if (target.closest('#btnOpenWt3PinnacleBoss')) Stage7Runtime.openWt3PinnacleBoss();
        else if (target.closest('#btnOpenSecretCowLevel')) Stage7Runtime.openSecretCowLevel();
      }
    });
  },

  handleAtlasNodeClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return;
    const btn = target.closest('.atlas-alloc-btn[data-atlas-id]') as HTMLButtonElement | null;
    if (!btn || btn.disabled) return;
    this.runWithSubmitGuard(() => {
      const id = btn.getAttribute('data-atlas-id') || '';
      const def = ATLAS_NODES.find((n: any) => n.id === id);
      if (def && Game.atlasPoints > 0 && (Game.atlasRanks[id] || 0) < def.maxRank) {
        Game.atlasRanks[id] = (Game.atlasRanks[id] || 0) + 1;
        Game.atlasPoints -= 1;
        buildExpeditionMap();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
          ChronicleRuntime.syncLedgerScopesAndSave();
        }
        _wsDeps?.showToast(`已点亮星盘【${def.name}】(${Game.atlasRanks[id]}/${def.maxRank})`, 'gold');
        this.renderAtlasWorkshopPane();
      }
    });
  },

  handleResetAtlasClick(): void {
    this.runWithSubmitGuard(() => {
      let spent = 0;
      for (const k of Object.keys(Game.atlasRanks || {})) {
        spent += Number(Game.atlasRanks[k]) || 0;
        Game.atlasRanks[k] = 0;
      }
      if (spent <= 0) {
        _wsDeps?.showToast('当前尚未投入任何星盘点', 'info');
        return;
      }
      Game.atlasPoints += spent;
      buildExpeditionMap();
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.syncLedgerScopesAndSave();
      }
      _wsDeps?.showToast(`已重置异界星盘，全额退还 ${spent} 点星盘点`, 'info');
      this.renderAtlasWorkshopPane();
    });
  },
};
