/**
 * Layer 4 Horadric Altar Navigation & Endgame Atlas Star-Chart Controller
 * (`src/ui-shell/controllers/workshopWorkspaceController.ts`)
 *
 * Slimmed in v4.3.0.20: V4.1 `v41MainWorkshopController.ts` exclusively owns W01..W10 crafting UI;
 * this controller retains responsive sub-navigation (`syncNavigationUI`) and Endgame Atlas (`atlas_embed`).
 */
import {
  Game,
  ATLAS_NODES,
  ChronicleRuntime,
  buildExpeditionMap,
  getActiveRealmContextInfo,
  WORKSHOP_CATEGORIES,
  WORKSHOP_TAB_SPECS,
  normalizeWorkshopTab,
  deriveWorkshopCategory,
  evaluateWorkshopVisibility,
  evaluateAtlasWorkshopModel,
  type WorkshopCategoryId,
  type WorkshopTabId,
  type WorkshopVisibilitySnapshot,
} from '../../core-sim';
import { renderSafeHtmlIfChanged } from './renderSafeHtml';
import type { AltarCraftKind } from './inventoryWorkspaceController';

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

export const WorkshopWorkspace = {
  lastRealmSlotSig: '',
  _isSubmitting: false,
  isRwSearchComposing: false,
  lastTabByCategory: {
    forge: 'runeword',
    ritual: 'corrupt',
    trade: 'gamble',
    endgame: 'atlas_embed',
  } as Record<WorkshopCategoryId, WorkshopTabId>,

  ensureSessionConsistency(): void {
    const info = getActiveRealmContextInfo();
    const sig = `${info.slotId}::${info.realmKey}`;
    if (this.lastRealmSlotSig && this.lastRealmSlotSig !== sig) {
      this.closeConfirmModal(false);
      this.closePickerModal(false);
    }
    this.lastRealmSlotSig = sig;
  },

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
    _wsDeps?.renderAll();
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

  applyDirectEntryFromInventory(_craftKind: AltarCraftKind, targetUid: string | null, workshopTabOverride?: string): void {
    if (targetUid) Game.wsSelectedHostUid = targetUid;
    if (workshopTabOverride) Game.workshopTab = normalizeWorkshopTab(workshopTabOverride);
    this.syncNavigationUI();
  },

  renderActiveWorkshopPage(): void {
    const vis = this.syncNavigationUI();
    if (vis.resolvedTab === 'atlas_embed') {
      this.renderAtlasWorkshopPane();
    }
  },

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

    renderSafeHtmlIfChanged(listEl, model.groups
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
              `,
              )
              .join('')}
          </div>
        </div>
      `,
      )
      .join(''));

    if (prevScroll > 0) {
      listEl.scrollTop = prevScroll;
    }
    this.syncNavigationUI();
  },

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

  closePickerModal(_restoreFocus = true): void {
    if (typeof document !== 'undefined') document.getElementById('workshopPickerModal')?.classList.add('hidden');
  },
  closeConfirmModal(_restoreFocus = true): void {
    if (typeof document !== 'undefined') document.getElementById('workshopConfirmModal')?.classList.add('hidden');
  },
  hasBlockingModalOpen(): boolean { return false; },
  handleEscapeKey(): boolean { return false; },
  handleContentChange(_e?: Event): void {},
  handleContentInput(_e?: Event): void {},
  handleContentClick(_e?: Event): void {},
  handlePickerModalClick(_e?: Event): void {},
  handleConfirmModalClick(_e?: Event): void {},
  renderCasterCraftPage(_arg?: any): void {},
  renderCubeSocketPage(_arg?: any): void {},
  renderGamblePage(_arg?: any): void {},
  renderPandemoniumPage(_arg?: any): void {},
};
