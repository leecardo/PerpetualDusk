/**
 * PerpetualDusk V4.1 · Sanctuary Character Breakdown, Archive Badge & Localized Codex Renderer
 * Works alongside `v41MainInventoryController`, `v41MainWorkshopController`, and `v41MainGrailController`.
 */

import {
  getThreePieceSetByIdV41,
  type BaseKindV4,
  type CodexSectionKindV41,
  type V41LiveSession,
} from '../../core-sim';
import { playerCatalog } from './playerCatalog';
import { renderSafeHtml, renderSafeHtmlIfChanged } from './renderSafeHtml';
import { renderArchiveBoundaryAndFiveStatesHtmlV47 } from './v47AllPagesAndStageUi';
import { getWaypointUiStateV42, renderCodexMiSourceButtonHtmlV42 } from './waypointAndCodexUiV42';

export const V41_MASTERY_LABELS_ZH: Readonly<Record<string, string>> = {
  '1A': '元素法师·雷霆秘术',
  '1B': '元素法师·冰火塑能',
  '2A': '死灵法师·亡灵统御',
  '2B': '死灵法师·瘟疫遗骸',
  '2C': '死灵法师·厄咒巫仪',
  '3A': '星界术士·星轨运转',
  '3B': '星界术士·引力坍缩',
  '4A': '血誓战士·双刃狂舞',
  '4B': '血誓战士·沸血狂战',
  '4C': '血誓战士·破军巨武',
  '5A': '圣辉骑士·神圣祝锤',
  '5B': '圣辉骑士·圣盾裁决',
  '5C': '圣辉骑士·圣歌光环',
  '6A': '暮影刺客·机关诡术',
  '6B': '暮影刺客·凤凰武学',
  '6C': '暮影刺客·暗影诡道',
  '7A': '逐风游侠·穿云箭术',
  '7B': '逐风游侠·裂变投掷',
  '8A': '荒野德鲁伊·自然灾变',
  '8B': '荒野德鲁伊·野性变形',
  '8C': '荒野德鲁伊·野兽统御',
};

const ACTION_BASE_LABELS_ZH: Readonly<Record<string, string>> = {
  W: '兵刃战技',
  S: '法术施放',
  B: '圣盾猛击',
  K: '武道踢击',
  C: '变形兽爪',
  armor: '防具与首饰',
};

const SECTION_OR_RARITY_LABELS_ZH: Readonly<Record<string, string>> = {
  unique: '暗金传奇',
  set: '职业套装',
  monster_infrequent: '首领特绿',
  runeword: '符文之语',
  rare: '亮金稀有',
  magic: '魔法精良',
  crafted: '手工橙装',
  normal: '普通白装',
  base: '装备底材',
  affix: '词缀词条',
  gem: '镶嵌宝石',
  facet: '刻面宝珠',
  relic: '圣物契石',
  rune: '赫拉迪姆符文',
};

const DIFF_OR_SUBTITLE_ZH: Readonly<Record<string, string>> = {
  normal: '普通难度',
  nightmare: '噩梦难度',
  hell: '地狱难度',
  torment: '折磨深渊',
  exceptional: '扩展阶',
  elite: '精华阶',
};

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function localizeSubtitle(raw: string): string {
  return String(raw || '')
    .split(/\s*·\s*/)
    .map((part) => DIFF_OR_SUBTITLE_ZH[part] ?? ACTION_BASE_LABELS_ZH[part] ?? SECTION_OR_RARITY_LABELS_ZH[part] ?? V41_MASTERY_LABELS_ZH[part] ?? part)
    .join(' · ');
}

export function getActiveV41LiveSession(): V41LiveSession | null {
  const g = globalThis as { PerpetualDuskV41?: { session?: V41LiveSession } };
  return g.PerpetualDuskV41?.session ?? null;
}

function renderCharacterAndArchiveBadgesDom(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const plan = v41.getCompiledBuild();

  const heroBadge = document.getElementById('v41ActiveHeroBadge');
  if (heroBadge) {
    const domLabel = sess.domain === 'expert' ? '专家模式' : '普通模式';
    const masLabel = V41_MASTERY_LABELS_ZH[sess.build.primaryMasteryId] ?? sess.build.primaryMasteryId;
    heroBadge.textContent = `${sess.heroMeta.heroName} · ${domLabel} · ${masLabel} Lv.${sess.build.level}`;
  }

  for (const gid of ['v41CharExpeditionGateBadge', 'v41ExpeditionGateBadge']) {
    const gateBadge = document.getElementById(gid);
    if (gateBadge) {
      gateBadge.textContent = `${plan.canSaveInTown ? '可在城镇保存' : '暂时无法保存'} · ${plan.canStartExpedition ? '可以出征' : '暂时无法出征'}`;
      gateBadge.className = plan.canStartExpedition
        ? 'px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/60 text-emerald-200'
        : 'px-2 py-0.5 rounded bg-red-950/60 border border-red-600/60 text-red-200';
    }
  }

  const setLine = document.getElementById('v41ActiveSetBonusesLine');
  if (setLine) {
    const entries = Object.entries(snap.activeSetCounts);
    setLine.textContent = entries.length === 0
      ? '当前激活职业三件套：无'
      : '当前激活职业三件套：' + entries.map(([sid, cnt]) => {
          const def = getThreePieceSetByIdV41(sid);
          return `${def?.setLabel ?? sid} (${cnt}/3 件${cnt >= 3 ? ' · 二件套与三件套全激活' : cnt >= 2 ? ' · 二件套生效' : ''})`;
        }).join(' ｜ ');
  }

  const bdList = document.getElementById('v41SourceBreakdownList');
  if (bdList) {
    bdList.textContent = snap.sourceBreakdown.length === 0
      ? '暂无额外装备词条增益'
      : snap.sourceBreakdown.join(' · ');
  }
}

// 图鉴条目来自静态配置；只在筛选、返回高亮或挂载节点变化时重建。
let lastCatalog: { grid: HTMLElement; count: HTMLElement | null; key: string; first: Element | null } | undefined;

export function renderV41GrailAndCodexDom(): void {
  if (typeof document === 'undefined') return;
  const sec = ((document.getElementById('selV41CodexSection') as HTMLSelectElement | null)?.value || 'all') as CodexSectionKindV41 | 'all';
  const mas = (document.getElementById('selV41CodexMastery') as HTMLSelectElement | null)?.value || '';
  const ab = ((document.getElementById('selV41CodexActionBase') as HTMLSelectElement | null)?.value || 'all') as BaseKindV4 | 'armor' | 'all';
  const kw = (document.getElementById('inpV41CodexKeyword') as HTMLSelectElement | null)?.value || '';
  const cntEl = document.getElementById('v41CodexResultCount');
  const grid = document.getElementById('v41CodexResultsGrid');
  if (!grid && !cntEl) return;
  const lastReturnedMi = getWaypointUiStateV42().lastReturnedMiId;
  const key = JSON.stringify([sec, mas, ab, kw, lastReturnedMi]);
  if (grid && lastCatalog?.grid === grid && lastCatalog.count === cntEl &&
      lastCatalog.key === key && lastCatalog.first === grid.firstElementChild) return;
  const matches = playerCatalog({
    section: sec,
    masteryId: mas || undefined,
    actionBaseKind: ab,
    keyword: kw,
  });
  if (cntEl) cntEl.textContent = `共匹配 ${matches.length} 条图鉴`;
  if (grid) {
    renderSafeHtml(grid, matches.slice(0, 36).map((row) => {
      const secZh = SECTION_OR_RARITY_LABELS_ZH[row.section] ?? row.section;
      const subZh = localizeSubtitle(row.subtitle);
      const basesZh = row.actionBaseKinds.map((b) => ACTION_BASE_LABELS_ZH[b] ?? b).join(' / ');
      const masteriesZh = row.masteryIds.map((m) => V41_MASTERY_LABELS_ZH[m] ?? m).join('、');
      const miSourceHtml = row.section === 'monster_infrequent' ? renderCodexMiSourceButtonHtmlV42(row.entryId) : '';
      const isReturned = lastReturnedMi === row.entryId;
      return `<div data-codex-entry-id="${esc(row.entryId)}" class="p-2.5 rounded bg-[#181410] border ${isReturned ? 'border-amber-400 ring-1 ring-amber-400/70' : 'border-[#3B3125]'} space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1">
          <span class="text-amber-200 font-semibold break-words">${esc(row.title)}</span>
          <span class="px-1.5 py-0.5 rounded bg-[#0E0C0A] border border-[#3B3125] text-[10px] text-[#D8C6A5]">${esc(secZh)}</span>
        </div>
        <div class="text-[11px] text-sky-200/95 break-words">${esc(subZh)}${basesZh ? ` · 适用类型：${esc(basesZh)}` : ''}${masteriesZh ? ` · 推荐流派：${esc(masteriesZh)}` : ''}</div>
        <div class="text-[11px] text-[#B8AA93] leading-relaxed break-words">${esc(row.summaryText)}</div>
        ${miSourceHtml}
      </div>`;
    }).join(''));
    lastCatalog = { grid, count: cntEl, key, first: grid.firstElementChild };
  }
}

export function renderV41AllPanelsDom(): void {
  if (typeof document === 'undefined') return;
  const boundEl = document.getElementById('v41ArchiveBoundaryBannerV47');
  if (boundEl) renderSafeHtmlIfChanged(boundEl, renderArchiveBoundaryAndFiveStatesHtmlV47());
  const v41 = getActiveV41LiveSession();
  if (v41) {
    renderCharacterAndArchiveBadgesDom(v41);
  }
  renderV41GrailAndCodexDom();
}
