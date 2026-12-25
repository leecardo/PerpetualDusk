/**
 * PerpetualDusk V4.6 (M06) · Threat Telemetry, HUD 4-Color Stacked DoTs, Defeat DoT Diagnostics
 * & Altar `W11` Dual-Pool Direct Forge UI Renderers
 */

import {
  evaluateWaypointThreatWarningV46,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  Game,
  getAffixFamilyByIdV41,
  HERO_EQUIP_SLOTS_V41,
  listCompatibleW11PoolAffixesV46,
  projectLiveCombatThreatHudV46,
  quoteW11DirectForgeV46,
  type DefeatPostMortemReportV44,
  type EquipmentInstanceV41,
  type V41LiveSession,
  type W11ForgePoolKindV46,
  type WaypointCatalogEntryV42,
} from '../../core-sim';
import { escHtmlV41, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';

const DOT_BADGE_CLASSES_V46: Readonly<Record<'emerald' | 'rose' | 'orange' | 'sky', string>> = Object.freeze({
  emerald: 'bg-emerald-950/85 border-emerald-500/75 text-emerald-200',
  rose: 'bg-rose-950/85 border-rose-500/75 text-rose-200',
  orange: 'bg-orange-950/85 border-orange-500/75 text-orange-200',
  sky: 'bg-sky-950/85 border-sky-500/75 text-sky-200',
});

const DOT_ICONS_V46: Readonly<Record<'poison' | 'bleed' | 'burn' | 'frostbite', string>> = Object.freeze({
  poison: '🧪',
  bleed: '🩸',
  burn: '🔥',
  frostbite: '❄',
});

export function renderWaypointCardThreatBadgesHtmlV46(
  wp: WaypointCatalogEntryV42,
  difficulty: string,
  tormentTier = 0,
): string {
  const proj = evaluateWaypointThreatWarningV46(wp, difficulty, tormentTier);
  const dotChips = proj.dotBadges
    .map(
      (b) =>
        `<span data-v46-wp-dot="${b.kind}" class="px-1 py-0.5 rounded border text-[10px] font-semibold ${DOT_BADGE_CLASSES_V46[b.colorKey]}">${DOT_ICONS_V46[b.kind]}${escHtmlV41(b.shortZh)}</span>`,
    )
    .join('');
  const affixChip = proj.highRiskAffixWarnings.length > 0
    ? `<span data-v46-wp-affix-warn="1" class="px-1 py-0.5 rounded border border-amber-500/70 bg-amber-950/80 text-amber-200 text-[10px]">⚠${escHtmlV41(proj.highRiskAffixWarnings[0].shortZh)}${proj.highRiskAffixWarnings.length > 1 ? `+${proj.highRiskAffixWarnings.length - 1}` : ''}</span>`
    : proj.ecologicalCurseLabelsZh.length > 0
      ? `<span data-v46-wp-curse-warn="1" class="px-1 py-0.5 rounded border border-purple-500/65 bg-purple-950/75 text-purple-200 text-[10px]">咒:${escHtmlV41(proj.ecologicalCurseLabelsZh[0])}</span>`
      : '';
  if (!dotChips && !affixChip) return '';
  return `<div data-v46-wp-threat="${escHtmlV41(wp.waypointId)}" class="flex flex-wrap items-center gap-1 text-[10px] mono-num">${dotChips}${affixChip}</div>`;
}

export function renderWaypointDetailThreatRowHtmlV46(
  wp: WaypointCatalogEntryV42,
  difficulty: string,
  tormentTier = 0,
): string {
  const proj = evaluateWaypointThreatWarningV46(wp, difficulty, tormentTier);
  const dotChips = proj.dotBadges
    .map(
      (b) =>
        `<span data-v46-wp-detail-dot="${b.kind}" class="px-1.5 py-0.5 rounded border text-[10px] font-semibold ${DOT_BADGE_CLASSES_V46[b.colorKey]}">${DOT_ICONS_V46[b.kind]}${escHtmlV41(b.labelZh)}</span>`,
    )
    .join('');
  const affixChips = proj.highRiskAffixWarnings
    .map(
      (a) =>
        `<span data-v46-wp-detail-affix="${escHtmlV41(a.affixId)}" title="${escHtmlV41(a.detailZh)}" class="px-1.5 py-0.5 rounded border border-amber-500/70 bg-amber-950/75 text-amber-200 text-[10px] font-semibold">⚠ ${escHtmlV41(a.shortZh)}</span>`,
    )
    .join('');
  const curseChips = proj.ecologicalCurseLabelsZh
    .map(
      (c) =>
        `<span class="px-1.5 py-0.5 rounded border border-purple-500/65 bg-purple-950/75 text-purple-200 text-[10px]">☠ ${escHtmlV41(c)}</span>`,
    )
    .join('');

  return `<div data-v46-wp-detail-threat="${escHtmlV41(wp.waypointId)}" class="p-2 rounded bg-[#120e0b] border border-amber-700/50 space-y-1 text-[11px]">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <span class="font-bold text-amber-200">⚠ 区域威胁预警：${escHtmlV41(proj.summaryLineZh)}</span>
      <span class="text-[10px] text-[#cbb894]">反制建议：${escHtmlV41(proj.counterGuidanceZh)}</span>
    </div>
    <div class="flex flex-wrap items-center gap-1">${dotChips}${affixChips}${curseChips || (!dotChips && !affixChips ? '<span class="text-[10px] text-stone-400">普通直伤生态，无跨波叠层压力</span>' : '')}</div>
  </div>`;
}

export function renderBattleThreatHudStripHtmlV46(enemyStatusOverride?: any): string {
  const status = enemyStatusOverride ?? (Game.combat as any)?.enemyStatusV42;
  const curTick = typeof status?.frame === 'number' ? status.frame : Number((Game.combat as any)?.tick ?? 0);
  const proj = projectLiveCombatThreatHudV46(status, curTick);
  if (!proj.hasAnyThreat) return '';

  const emberHtml = proj.pendingEmbers
    .map(
      (em) =>
        `<span data-v46-hud-ember="${escHtmlV41(em.kind)}" data-v46-ember-frames="${em.remainingFrames}" class="px-2 py-0.5 rounded border-2 border-orange-400 bg-red-950/90 text-amber-100 font-bold animate-pulse">💥 ${escHtmlV41(em.labelZh)} ${em.remainingSec.toFixed(1)} 秒</span>`,
    )
    .join('');

  const dotHtml = proj.dotBadges
    .map(
      (b) =>
        `<span data-v46-hud-dot="${b.kind}" data-v46-dot-stacks="${b.stackCount}" class="px-2 py-0.5 rounded border font-semibold ${DOT_BADGE_CLASSES_V46[b.colorKey]}">${DOT_ICONS_V46[b.kind]}${escHtmlV41(b.shortZh)} ×${b.stackCount} · ${b.remainingSec.toFixed(1)}s</span>`,
    )
    .join('');

  const curseHtml = proj.activeCurses
    .map(
      (c) =>
        `<span data-v46-hud-curse="${c.curse}" class="px-1.5 py-0.5 rounded border border-purple-500/75 bg-purple-950/85 text-purple-200 font-semibold">☠ ${escHtmlV41(c.labelZh)} ${c.remainingSec}s</span>`,
    )
    .join('');

  return `${emberHtml}${dotHtml}${curseHtml}`;
}

export function syncBattleThreatHudStripDomV46(): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('v46BattleThreatHudStrip');
  if (!el) return;
  const html = renderBattleThreatHudStripHtmlV46();
  if (!html) {
    el.classList.add('hidden');
    if (el.innerHTML !== '') el.innerHTML = '';
    el.removeAttribute('data-v46-threat-sig');
    return;
  }
  el.classList.remove('hidden');
  if (el.getAttribute('data-v46-threat-sig') !== html) {
    el.setAttribute('data-v46-threat-sig', html);
    el.innerHTML = html;
  }
}

export function renderDefeatDotDiagnosticsHtmlV46(rep: DefeatPostMortemReportV44): string {
  const diag = rep.dotDiagnosticsV46;
  if (!diag || (diag.dotWindowDamage <= 0 && diag.deathBurstDamage <= 0)) {
    return `<div data-v46-defeat-dot-summary="1" data-v46-dot-share="0" class="text-[11px] text-[#B8A992] mono-num">持续异常致死占比 0.0%（本次阵亡由正面直伤导致）</div>`;
  }
  const rowChips = diag.dotRows
    .map((r) => {
      const colorKey = r.kind === 'poison' ? 'emerald' : r.kind === 'bleed' ? 'rose' : r.kind === 'burn' ? 'orange' : 'sky';
      return `<span data-v46-defeat-dot-kind="${r.kind}" class="px-1.5 py-0.5 rounded border text-[11px] mono-num font-semibold ${DOT_BADGE_CLASSES_V46[colorKey]}">${DOT_ICONS_V46[r.kind]}${escHtmlV41(r.labelZh)} ${r.sharePct.toFixed(1)}% (${r.totalDamage})</span>`;
    })
    .join('');
  const burstChip = diag.deathBurstDamage > 0
    ? `<span data-v46-defeat-burst="1" class="px-1.5 py-0.5 rounded border border-orange-400/80 bg-red-950/85 text-amber-100 text-[11px] mono-num font-bold">💥 亡语余烬/新星 ${diag.deathBurstSharePct.toFixed(1)}% (${diag.deathBurstDamage})</span>`
    : '';

  return `<div data-v46-defeat-dot-summary="1" data-v46-dot-share="${diag.dotSharePct.toFixed(1)}" class="p-2 rounded bg-[#140e0b] border border-amber-600/55 space-y-1 text-[11px]">
    <div class="text-amber-200 font-semibold">${escHtmlV41(diag.dotGapDiagnosisZh ?? '')}</div>
    <div class="flex flex-wrap items-center gap-1.5">${rowChips}${burstChip}</div>
  </div>`;
}

export function findBestW11DefenseCandidateItemUidV46(v41: V41LiveSession): string {
  const sess = v41.getSession();
  const candidates: EquipmentInstanceV41[] = [];
  for (const s of HERO_EQUIP_SLOTS_V41) {
    if (sess.equippedBySlot[s]) candidates.push(sess.equippedBySlot[s]!);
  }
  for (const it of sess.inventory) candidates.push(it);
  for (const it of candidates) {
    if (it.corrupted || it.affixes.length >= 4) continue;
    if (!['magic', 'rare', 'crafted', 'monster_infrequent'].includes(it.rarity)) continue;
    const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
    if (!base) continue;
    if (listCompatibleW11PoolAffixesV46(base.category, 'defense').length > 0 && it.remainingFp >= 10) {
      return it.itemUid;
    }
  }
  return candidates.find((it) => !it.corrupted && ['magic', 'rare', 'crafted', 'monster_infrequent'].includes(it.rarity))?.itemUid ?? '';
}

export function renderAltarW11DualPoolSubBenchHtmlV46(params: {
  readonly v41: V41LiveSession;
  readonly selectedItem: EquipmentInstanceV41;
  readonly activePool: W11ForgePoolKindV46;
  readonly selectedAffixId: string;
  readonly matrixHtml: string;
}): string {
  const { v41, selectedItem, activePool, selectedAffixId, matrixHtml } = params;
  const sess = v41.getSession();
  const w = sess.wallet;
  const base = FORMAL_CATALOG_V41.getBaseById(selectedItem.baseId);
  const compatIds = base ? listCompatibleW11PoolAffixesV46(base.category, activePool) : [];
  const effAffixId = compatIds.includes(selectedAffixId) ? selectedAffixId : (compatIds[0] ?? '');
  const q11 = quoteW11DirectForgeV46(sess, { itemUid: selectedItem.itemUid, pool: activePool, affixId: effAffixId }, FORMAL_CATALOG_V41);

  const defOn = activePool === 'defense';
  const tierBadges = q11.eligibleTiers.length > 0
    ? q11.eligibleTiers
        .map(
          (t) =>
            `<span data-v46-w11-tier="T${t.tier}" class="px-2 py-1 rounded border border-amber-500/70 bg-[#1c150e] text-amber-100 text-[11px] mono-num font-semibold">T${t.tier}（权重 ${t.weight} · 概率 ${(t.probability * 100).toFixed(2)}% · 区间 [${t.scalarLo}..${t.scalarHi}] · 需ilvl ${t.reqLevel}）</span>`,
        )
        .join('')
    : `<span class="text-xs text-rose-300">${escHtmlV41(q11.deficitSummaryZh ?? `当前物品等级 (ilvl ${selectedItem.itemLevel}) 或现有词缀不满足该词缀 T3 准入（建议改用「附加/升阶词缀」从 T1 起铸或更换词缀）`)}</span>`;

  const promoBadge = q11.willPromoteMagicToRare
    ? `<span data-v46-w11-magic-promote="1" class="px-2 py-0.5 rounded bg-yellow-950/85 border border-yellow-400/80 text-yellow-200 text-[11px] font-bold">✦ 蓝装直铸第 3 条词缀：完成后自动晋升亮金品质</span>`
    : '';
  const lockSafeBadge = selectedItem.locked
    ? `<span data-v46-w11-lock-allowed="1" class="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/70 text-emerald-200 text-[11px]">🔒 已开启防拆锁：允许直接施工（无需解锁）</span>`
    : '';

  return `<div class="space-y-3" data-v46-w11-workbench="${activePool}">
    ${matrixHtml}
    <div class="p-3 rounded-lg bg-[#14100d] border border-amber-600/70 space-y-2.5 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="font-bold text-amber-200">🔮 咒印直铸 · 双池定向空位跳阶（T3/T4/T5 权重 55/35/10，不出 ★T0）</div>
          <div class="text-[11px] text-[#cbb894]">只填空词位、不覆盖旧词；固定消耗 10 点锻造潜能 + 2×金币/粉尘 + 2 枚铁匠碎块 + 对应专项材料</div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-ws-submode="W11_DEFENSE" class="px-2.5 py-1 rounded text-xs font-bold ${defOn ? 'ruin-btn-ember' : 'ruin-btn text-emerald-200'}">
            🛡 防御池（2×渊瘴凝粹 · 现持×${w.miasmaEssence ?? 0}）
          </button>
          <button type="button" data-ws-submode="W11_MASTERY" class="px-2.5 py-1 rounded text-xs font-bold ${!defOn ? 'ruin-btn-ember' : 'ruin-btn text-purple-200'}">
            ✦ 专精池（1×冥河咒印 · 现持×${w.stygianSigil ?? 0}）
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">${tierBadges}</div>
      ${promoBadge || lockSafeBadge ? `<div class="flex flex-wrap items-center gap-1.5">${promoBadge}${lockSafeBadge}</div>` : ''}
    </div>
  </div>`;
}

export function formatW11CommitSuccessBannerHtmlV46(
  prevItem: EquipmentInstanceV41 | null,
  afterItem: EquipmentInstanceV41 | null,
  pool: W11ForgePoolKindV46,
): string {
  if (!afterItem || afterItem.affixes.length === 0) {
    return '✓ 咒印直铸完成，装备与背包已即时生效并自动保存。';
  }
  const newest = afterItem.affixes[afterItem.affixes.length - 1];
  const fam = getAffixFamilyByIdV41(newest.affixId);
  const lines = formatPayloadLinesZhV41(newest.payload).join(' · ');
  const promoted = prevItem?.rarity === 'magic' && afterItem.rarity === 'rare';
  const poolZh = pool === 'defense' ? '防御池' : '专精池';
  const itemName = formatEquipmentDisplayNameV41(afterItem, FORMAL_CATALOG_V41);
  return `<span data-v46-w11-result="1" data-v46-w11-rolled-tier="T${newest.tier}">✓ 【咒印直铸·${poolZh}】成功为「${escHtmlV41(itemName)}」铸入 <strong>T${newest.tier} ${escHtmlV41(fam?.label ?? newest.affixId)}</strong>（${escHtmlV41(lines)}）${promoted ? ' · ✦ 蓝装满 3 词已晋升亮金！' : ''} · 剩余潜能 ${afterItem.remainingFp} FP</span>`;
}
