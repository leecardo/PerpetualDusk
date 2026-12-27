/**
 * PerpetualDusk V4.1 · Single-Source Main Holy Grail 144 Sanctuary Controller (`#view-grail`)
 * Directly renders V41LiveSession's domain-isolated 144-item Grail (88 Uniques + 54 Set Pieces + 18 MIs + ★T0).
 */

import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  computeGrailProgressSummaryV41,
  FORMAL_CATALOG_V41,
  Game,
  getThreePieceSetByIdV41,
  RARITY_LABELS_ZH_V41,
  resolveSearchAliasTermsV47,
  type UnifiedEndgameCatalogEntryV41,
  type V41LiveSession,
} from '../../core-sim';
import { SanctuaryBuildAndCodex } from './codexAndBuildController';
import { openCodexWithContextSnapshotV44, renderGrailOneMissingTrackerDomV44 } from './v44GrailAndCodexLoopUi';
import { syncSelectOptionsPreservingOpenV43 } from './selectDomPreserverV43';
import { getV41EquipmentIconUri, rarityBorderClassV41, renderV41IconBoxHtml } from './v41IconRenderer';
import {
  escHtmlV41,
  formatBaseHandednessTagZhV43,
  formatPayloadLinesZhV41,
  rarityTextClassV41,
} from './v41ItemFormatterZh';
import { dropText, searchText } from './playerCatalog';
import {
  getCatalogEntryTriggerSearchTextV48,
  renderCatalogEntryTriggerBoxHtmlV48,
} from './v48TriggerInspectAndContribUi';
import { getActiveV41LiveSession, V41_MASTERY_LABELS_ZH } from './v41SanctuaryDomRender';

const DIFF_LABELS_ZH: Readonly<Record<string, string>> = {
  normal: '普通难度',
  nightmare: '噩梦难度',
  hell: '地狱难度',
  torment: '折磨深渊',
};

function renderPinnedEntryDetailHtml(entry: UnifiedEndgameCatalogEntryV41, isFound: boolean): string {
  const base = FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const handTag = formatBaseHandednessTagZhV43(base);
  const masteriesZh = entry.targetMasteries.map((m) => V41_MASTERY_LABELS_ZH[m] ?? m).join(' / ');
  const mechLines = formatPayloadLinesZhV41(entry.mechanismPayload);
  const setDef = entry.setId ? getThreePieceSetByIdV41(entry.setId) : null;

  const pinIcon = renderV41IconBoxHtml(
    getV41EquipmentIconUri(entry.baseId, entry.rarity),
    'w-10 h-10',
    'w-8 h-8',
    isFound ? rarityBorderClassV41(entry.rarity) : 'border-stone-800',
    isFound ? '' : 'opacity-45 grayscale',
  );
  return `<div class="flex flex-wrap items-start justify-between gap-2 border-b border-[#403427] pb-2">
      <div class="flex items-center gap-2.5 min-w-0">
        ${pinIcon}
        <div class="min-w-0">
          <div class="text-sm font-bold ${rarityTextClassV41(entry.rarity)}">
            ${isFound ? '★ 已点亮 · ' : '◇ 未寻获 · '}${escHtmlV41(entry.label)}
          </div>
          <div class="text-[11px] text-[#b8a78c] mt-0.5">
            ${escHtmlV41(RARITY_LABELS_ZH_V41[entry.rarity])} · 底材：${escHtmlV41(base?.label ?? entry.baseId)}${handTag ? `（${escHtmlV41(handTag)}）` : ''} · 最低掉落：${escHtmlV41(DIFF_LABELS_ZH[entry.minDifficulty] ?? entry.minDifficulty)}
          </div>
        </div>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" data-v41-grail-to-codex="${escHtmlV41(entry.label)}" class="ruin-btn-ember px-2.5 py-1 text-xs font-semibold">圣典反查 →</button>
        <button id="btnCloseGrailPinnedDetail" type="button" class="ruin-btn px-2 py-1 text-xs">收起 ✕</button>
      </div>
    </div>
    <div class="space-y-1 text-xs">
      <div class="text-amber-200 font-semibold">装备效果</div>
      ${mechLines.length > 0 ? `<div class="text-sky-200">${mechLines.map(escHtmlV41).join(' · ')}</div>` : ''}
      ${renderCatalogEntryTriggerBoxHtmlV48(entry)}
      <div class="text-[#c9b798]">适配专精：${escHtmlV41(masteriesZh)}</div>
      <div class="text-stone-300">获取途径：${escHtmlV41(dropText(entry.acquisitionSource))}</div>
      ${
        setDef
          ? `<div class="pt-1 border-t border-stone-800 text-emerald-300">
              所属套装：【${escHtmlV41(setDef.setLabel)}】 · 2 件：${escHtmlV41(formatPayloadLinesZhV41(setDef.twoPieceBonus).join(' · '))} ｜ 3 件：${escHtmlV41(formatPayloadLinesZhV41(setDef.threePieceBonus).join(' · '))}
            </div>`
          : ''
      }
    </div>`;
}

function syncGrailStatusBarPreservingSelectV43(
  statusBar: HTMLElement,
  curStatus: string,
  curMastery: string,
): void {
  const stDefs = [
    { id: 'all', label: '全部状态' },
    { id: 'found', label: '★ 已点亮' },
    { id: 'missing', label: '◇ 未寻获' },
  ];
  const masOpts =
    `<option value="">全部 ${Object.keys(V41_MASTERY_LABELS_ZH).length} 专精流派</option>` +
    Object.entries(V41_MASTERY_LABELS_ZH)
      .map(([k, v]) => `<option value="${escHtmlV41(k)}">${escHtmlV41(v)}</option>`)
      .join('');

  let sel = statusBar.querySelector('#selV41MainGrailMastery') as HTMLSelectElement | null;
  if (!sel || statusBar.getAttribute('data-v43-grail-bar-mounted') !== '1') {
    const stBtns = stDefs
      .map((s) => `<button type="button" data-v41-grail-status="${s.id}" class="ruin-btn px-2.5 py-1 text-xs pd-touch-target">${s.label}</button>`)
      .join('');
    statusBar.innerHTML = `${stBtns}<select id="selV41MainGrailMastery" aria-label="按专精流派筛选圣杯" class="ml-1 px-2 py-1 rounded bg-[#120f0c] border border-[#4a3c2a] text-xs text-[#e4c99b]"></select>`;
    statusBar.setAttribute('data-v43-grail-bar-mounted', '1');
    sel = statusBar.querySelector('#selV41MainGrailMastery') as HTMLSelectElement | null;
  }

  for (const s of stDefs) {
    const btn = statusBar.querySelector(`[data-v41-grail-status="${s.id}"]`) as HTMLElement | null;
    if (btn) {
      const on = curStatus === s.id;
      btn.className = `${on ? 'ruin-btn-ember font-bold' : 'ruin-btn'} px-2.5 py-1 text-xs pd-touch-target`;
    }
  }
  syncSelectOptionsPreservingOpenV43(sel, masOpts, curMastery, true);
}

export function renderV41MainGrailSanctuary(v41Opt?: V41LiveSession | null): boolean {
  const v41 = v41Opt ?? getActiveV41LiveSession();
  if (!v41 || typeof document === 'undefined') return false;

  const sess = v41.getSession();
  const sum = computeGrailProgressSummaryV41(sess.grail);
  const foundSet = new Set(sess.grail.discoveredCatalogIds);
  const totalAll = sum.totalCatalogCount;
  const gotAll = sum.discoveredCount;
  const displayPct =
    totalAll <= 0 || gotAll <= 0 ? 0 : gotAll === totalAll ? 100 : Math.min(99, Math.floor((gotAll * 100) / totalAll));

  const navPctEl = document.getElementById('navGrailPctBadge');
  if (navPctEl) navPctEl.textContent = `${displayPct}%`;
  const dockPctEl = document.getElementById('dockGrailPctBadge');
  if (dockPctEl) {
    dockPctEl.textContent = `${displayPct}%`;
    dockPctEl.classList.toggle('hidden', displayPct <= 0);
  }
  if (Game.activeTab !== 'grail') return true;

  const domainText = sess.grail.domain === 'expert' ? '专家铁血独立圣杯域' : '普通先驱共享圣杯域';
  const crownTitle =
    displayPct === 100
      ? '永恒圣杯大圆满'
      : displayPct >= 75
        ? '圣杯冠冕宗师'
        : displayPct >= 50
          ? '庇护所大贤者'
          : displayPct >= 25
            ? '赫拉迪姆学者'
            : '圣殿寻宝先驱';

  const domLbl = document.getElementById('grailActiveCrownDomainLabel');
  if (domLbl) domLbl.textContent = `${crownTitle} · ${domainText} · 天然 ★T0 铭刻 ${sum.discoveredNaturalT0Count} 件`;

  const badgeEl = document.getElementById('grailProgressBadge');
  if (badgeEl) badgeEl.textContent = `${gotAll} / ${totalAll} · ${displayPct}%`;

  const barEl = document.getElementById('grailProgressBarFill') as HTMLElement | null;
  if (barEl) barEl.style.width = `${displayPct}%`;

  const totalUniques = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((c) => c.rarity === 'unique').length;
  const totalSetPieces = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((c) => c.rarity === 'set').length;
  const totalSets = Math.round(totalSetPieces / 3);
  const totalMis = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((c) => c.rarity === 'monster_infrequent').length;

  const msEl = document.getElementById('grailMilestoneSteps');
  if (msEl) {
    msEl.innerHTML = [
      { pct: 25, lbl: `25% 启蒙 (${Math.ceil(totalAll * 0.25)}件)` },
      { pct: 50, lbl: `50% 贤者 (${Math.ceil(totalAll * 0.50)}件)` },
      { pct: 75, lbl: `75% 宗师 (${Math.ceil(totalAll * 0.75)}件)` },
      { pct: 100, lbl: `100% 大圆满 (${totalAll}件)` },
    ]
      .map((m) => `<span class="mr-3 ${displayPct >= m.pct ? 'text-amber-300 font-semibold' : 'text-[#8c7b65]'}">${m.lbl}</span>`)
      .join('');
  }

  const nextHint = document.getElementById('grailNextTargetHint');
  if (nextHint) {
    nextHint.textContent =
      `暗金传奇 ${sum.uniqueDiscovered}/${totalUniques}` +
      ` · 职业三件套 ${sum.setPieceDiscovered}/${totalSetPieces} (${totalSets}套)` +
      ` · 首领特绿 ${sum.miDiscovered}/${totalMis}`;
  }

  const bonusBox = document.getElementById('grailBonusesSummary');
  if (bonusBox) {
    bonusBox.innerHTML = `
      <div class="p-2 rounded bg-[#14100d] border border-[#3a2f22]"><strong>圣杯域隔离：</strong>${escHtmlV41(domainText)}（普通域与专家域严格物理隔离）</div>
      <div class="p-2 rounded bg-[#14100d] border border-[#3a2f22]"><strong>目录构成：</strong>${totalUniques} 件机制暗金 + ${totalSets} 套职业三件套（${totalSetPieces} 件）+ ${totalMis} 件章节首领特绿</div>
      <div class="p-2 rounded bg-[#14100d] border border-[#3a2f22]"><strong>太古 ★T0 见证：</strong>折磨难度单件最多晋升 1 条天然 ★T0 词缀（累计 ${sum.discoveredNaturalT0Count} 件）</div>
    `;
  }

  const curCat = String((Game as any).grailCategoryFilter || 'all');
  const curStatus = String((Game as any).grailStatusFilter || 'all');
  const curMastery = String((Game as any).grailMasteryFilter || '');
  const kw = String((Game as any).grailSearchQuery || '').trim().toLowerCase();

  const catDefs = [
    { id: 'all', label: '全部终局藏品', got: gotAll, tot: totalAll },
    { id: 'unique', label: '暗金传奇', got: sum.uniqueDiscovered, tot: totalUniques },
    { id: 'set', label: `职业三件套 (${totalSets}套)`, got: sum.setPieceDiscovered, tot: totalSetPieces },
    { id: 'monster_infrequent', label: '首领与精英特绿', got: sum.miDiscovered, tot: totalMis },
  ];

  const catNav = document.getElementById('grailCategoryTabs');
  if (catNav) {
    catNav.innerHTML = catDefs
      .map((c) => {
        const active = curCat === c.id;
        const cls = active
          ? 'bg-amber-950/80 border-amber-500/70 text-amber-100 font-bold'
          : 'bg-[#14110d] hover:bg-[#1e1812] border-[#382e22] text-[#cbb99d]';
        return `<button type="button" data-v41-grail-cat="${c.id}" class="w-full px-2.5 py-1.5 rounded border text-left flex items-center justify-between gap-2 pd-touch-target ${cls}">
          <span>${escHtmlV41(c.label)}</span>
          <span class="mono-num text-[11px]">${c.got}/${c.tot}</span>
        </button>`;
      })
      .join('');
  }
  const mobVol = document.getElementById('grailMobileVolumeSummary');
  if (mobVol) {
    const activeCat = catDefs.find((c) => c.id === curCat) ?? catDefs[0];
    mobVol.textContent = `${activeCat.label} (${activeCat.got}/${activeCat.tot}) ▾`;
  }

  const statusBar = document.getElementById('grailStatusFilterBar');
  if (statusBar) {
    syncGrailStatusBarPreservingSelectV43(statusBar, curStatus, curMastery);
  }

  const filtered = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((e) => {
    if (curCat !== 'all' && e.rarity !== curCat) return false;
    const isFound = foundSet.has(e.catalogId);
    if (curStatus === 'found' && !isFound) return false;
    if (curStatus === 'missing' && isFound) return false;
    if (curMastery && !e.targetMasteries.includes(curMastery)) return false;
    if (kw) {
      const base = FORMAL_CATALOG_V41.getBaseById(e.baseId);
      const baseLbl = base?.label ?? '';
      const handLbl = formatBaseHandednessTagZhV43(base);
      const masLbl = e.targetMasteries.map((m) => V41_MASTERY_LABELS_ZH[m] ?? m).join(' ');
      const hay = searchText(`${e.label} ${baseLbl} ${handLbl} ${masLbl} ${e.mechanismLabel} ${formatPayloadLinesZhV41(e.mechanismPayload).join(' ')} ${getCatalogEntryTriggerSearchTextV48(e)} ${dropText(e.acquisitionSource)}`);
      const qTerms = resolveSearchAliasTermsV47(kw).map(searchText).filter(Boolean);
      if (qTerms.length > 0 && !qTerms.some((t) => hay.includes(t))) return false;
    }
    return true;
  });

  const cntLbl = document.getElementById('grailResultCountLabel');
  renderGrailOneMissingTrackerDomV44(v41);
  if (cntLbl) cntLbl.textContent = `结果 ${filtered.length} / ${totalAll} 件`;

  const pinnedId = String((Game as any)._grailPinnedTipKey || '');
  const pinnedPanel = document.getElementById('grailPinnedDetailPanel');
  if (pinnedPanel) {
    const pinnedEntry = pinnedId ? ALL_144_ENDGAME_CATALOG_ITEMS_V41.find((x) => x.catalogId === pinnedId) : null;
    if (pinnedEntry) {
      pinnedPanel.classList.remove('hidden');
      pinnedPanel.innerHTML = renderPinnedEntryDetailHtml(pinnedEntry, foundSet.has(pinnedEntry.catalogId));
    } else {
      pinnedPanel.classList.add('hidden');
      pinnedPanel.innerHTML = '';
    }
  }

  const grid = document.getElementById('grailCollectionGrid');
  if (grid) {
    grid.innerHTML =
      filtered.length === 0
        ? '<div class="col-span-full p-6 text-center text-xs text-[#9c8d78]">当前筛选条件下暂无匹配藏品，可点击右上「重置筛选」查看全部终局典藏。</div>'
        : filtered
            .map((e) => {
              const isFound = foundSet.has(e.catalogId);
              const base = FORMAL_CATALOG_V41.getBaseById(e.baseId);
              const handTag = formatBaseHandednessTagZhV43(base);
              const masShort = e.targetMasteries.map((m) => V41_MASTERY_LABELS_ZH[m] ?? m).join(' / ');
              const cardCls = isFound
                ? 'border-amber-500/75 bg-[#1d160f] hover:border-amber-400'
                : 'border-[#2e261d] bg-[#110e0b] hover:border-[#574632] opacity-85';
              const gIcon = renderV41IconBoxHtml(
                getV41EquipmentIconUri(e.baseId, e.rarity),
                'w-8 h-8',
                'w-6 h-6',
                isFound ? rarityBorderClassV41(e.rarity) : 'border-stone-800',
                isFound ? '' : 'opacity-40 grayscale',
              );
              return `<div role="button" tabindex="0" data-grail-card-open="${escHtmlV41(e.catalogId)}" class="p-2.5 rounded-lg border transition cursor-pointer text-left space-y-1 ${cardCls}">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="text-xs font-bold truncate flex items-center gap-1.5 min-w-0 ${rarityTextClassV41(e.rarity)}">${gIcon}<span class="truncate">${isFound ? '★ ' : '◇ '}${escHtmlV41(e.label)}</span></span>
                  <span class="text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-[#bda98a] shrink-0">${escHtmlV41(RARITY_LABELS_ZH_V41[e.rarity])}</span>
                </div>
                <div class="text-[11px] text-[#b4a389] truncate">${escHtmlV41(base?.label ?? e.baseId)}${handTag ? ` · ${escHtmlV41(handTag)}` : ''} · ${escHtmlV41(DIFF_LABELS_ZH[e.minDifficulty] ?? e.minDifficulty)}</div>
                <div class="text-[11px] text-amber-200/90 line-clamp-2">${escHtmlV41(formatPayloadLinesZhV41(e.mechanismPayload).join(' · '))}</div>
                <div class="text-[10px] text-[#8f7f68] truncate">${escHtmlV41(masShort)}</div>
                <div class="text-[10px] text-stone-400 truncate">掉落：${escHtmlV41(dropText(e.acquisitionSource))}</div>
              </div>`;
            })
            .join('');
  }
  return true;
}

export function bindV41MainGrailEvents(): void {
  if (typeof document === 'undefined') return;
  const sec = document.getElementById('view-grail');
  if (!sec || (sec as any)._v41GrailBound) return;
  (sec as any)._v41GrailBound = true;

  sec.addEventListener('click', (ev) => {
    if (!getActiveV41LiveSession()) return;
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const catBtn = target.closest('[data-v41-grail-cat]') as HTMLElement | null;
    if (catBtn) {
      (Game as any).grailCategoryFilter = catBtn.getAttribute('data-v41-grail-cat') || 'all';
      renderV41MainGrailSanctuary();
      return;
    }
    const stBtn = target.closest('[data-v41-grail-status]') as HTMLElement | null;
    if (stBtn) {
      (Game as any).grailStatusFilter = stBtn.getAttribute('data-v41-grail-status') || 'all';
      renderV41MainGrailSanctuary();
      return;
    }
    const codexBtn = target.closest('[data-v41-grail-to-codex]') as HTMLElement | null;
    if (codexBtn) {
      const kw = codexBtn.getAttribute('data-v41-grail-to-codex') || '';
      openCodexWithContextSnapshotV44(kw, '永恒圣杯图鉴');
    }
  });

  sec.addEventListener('change', (ev) => {
    if (!getActiveV41LiveSession()) return;
    const target = ev.target as HTMLElement | null;
    if (target && target.id === 'selV41MainGrailMastery') {
      (Game as any).grailMasteryFilter = (target as HTMLSelectElement).value || '';
      renderV41MainGrailSanctuary();
    }
  });
}
