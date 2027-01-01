/**
 * PerpetualDusk V4.4 / V4.7 (`v4.7.0` · M05) · Threat Telemetry, HUD 4-Color Stacked DoTs,
 * Defeat DoT Diagnostics & Altar `W11` Single-Switcher Direct Forge + Read-Only Material Pathfinding UI
 */

import {
  ChronicleRuntime,
  resolveUnlockedActsForSlotV42,
  evaluateW11MaterialPathfindingV47,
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
  type W11PathfindingDiagnosisV47,
  type WaypointCatalogEntryV42,
} from '../../core-sim';
import { liveOfflineFingerprintV42 } from '../../core-sim/v4/hostSession/offlineLiveRuntimeV42';
import { escHtmlV41, formatAffixTierLabelZhV43, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';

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

function renderW11PathfindingPanelHtmlV47(diag: W11PathfindingDiagnosisV47): string {
  if (diag.kind === 'ready') return '';
  if (diag.kind === 'redirect_w01') {
    return `<div data-v47-w11-pathfinding="redirect_w01" class="p-2.5 rounded bg-[#1a140d] border border-amber-500/75 space-y-1.5 text-xs">
      <div class="font-bold text-amber-200">↪ ${escHtmlV41(diag.headlineZh)}</div>
      <div class="text-[11px] text-[#e6d5b8]">${escHtmlV41(diag.guidanceZh)}</div>
      <div>
        <button type="button" data-ws-submode="W01" class="px-2.5 py-1 ruin-btn-ember text-xs font-bold pd-touch-chip">⚒ 改用「附加/升阶词缀」（从 T5 起铸）</button>
      </div>
    </div>`;
  }
  if (diag.kind === 'mutex_conflict') {
    return `<div data-v47-w11-pathfinding="mutex_conflict" data-v47-w11-mutex-conflict="${escHtmlV41(diag.conflictingAffixLabelZh ?? '')}" class="p-2.5 rounded bg-[#1d1111] border border-rose-500/75 space-y-1 text-xs">
      <div class="font-bold text-rose-200">⛔ ${escHtmlV41(diag.headlineZh)}</div>
      <div class="text-[11px] text-[#f0d0cb]">${escHtmlV41(diag.guidanceZh)}</div>
    </div>`;
  }
  if (diag.kind === 'other_item_block') {
    return `<div data-v47-w11-pathfinding="other_item_block" class="p-2 rounded bg-[#18120e] border border-stone-600/75 space-y-0.5 text-xs">
      <div class="font-semibold text-amber-200">${escHtmlV41(diag.headlineZh)}</div>
      <div class="text-[11px] text-[#cbb894]">${escHtmlV41(diag.guidanceZh)}</div>
    </div>`;
  }

  const rowsHtml = diag.deficits
    .map((d) => {
      const srcItems = d.sources
        .map(
          (s) =>
            `<div data-v47-mat-source="${escHtmlV41(s.sourceId)}" data-v47-mat-unlocked="${s.unlockedNow ? '1' : '0'}" class="p-1.5 rounded bg-[#110d0a] border ${s.unlockedNow ? 'border-emerald-700/60' : 'border-amber-700/50'} space-y-0.5">
              <div class="flex flex-wrap items-center justify-between gap-1">
                <span class="font-semibold text-[#e9d8b7]">${escHtmlV41(s.titleZh)}</span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${s.unlockedNow ? 'bg-emerald-950 text-emerald-200 border border-emerald-500/60' : 'bg-amber-950 text-amber-200 border border-amber-500/60'}">${s.unlockedNow ? '✓ 当前可达' : '🔒 未解锁'}</span>
              </div>
              <div class="text-[10px] text-[#cbb894]">难度：${escHtmlV41(s.difficultyZh)} · ${escHtmlV41(s.onlineRuleZh)}</div>
              ${s.prerequisiteGoalZh ? `<div class="text-[10px] text-amber-300">${escHtmlV41(s.prerequisiteGoalZh)}</div>` : ''}
            </div>`,
        )
        .join('');
      return `<div data-v47-w11-deficit-key="${escHtmlV41(d.key)}" class="p-2 rounded bg-[#16110d] border border-amber-600/55 space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1 mono-num">
          <span class="font-bold text-amber-100">${escHtmlV41(d.labelZh)}：持有 ${d.have} / 所需 ${d.need}（缺 ${d.missing}）</span>
          <span class="text-[11px] text-amber-300">产出难度：${escHtmlV41(d.minDifficultyZh)}</span>
        </div>
        <div class="text-[11px] text-[#cbb894]">在线限制：${escHtmlV41(d.onlineRestrictionZh)}</div>
        <details data-v47-w11-source-drawer="${escHtmlV41(d.key)}" data-v47-keep-key="w11_src_${escHtmlV41(d.key)}" class="pt-0.5">
          <summary class="cursor-pointer text-[11px] font-semibold text-amber-200 hover:text-amber-100">查看可达来源与前置目标（只读，不改变当前难度或战斗目标）</summary>
          <div class="pt-1.5 space-y-1">${srcItems}</div>
        </details>
      </div>`;
    })
    .join('');

  return `<div data-v47-w11-pathfinding="material_deficit" class="p-2.5 rounded bg-[#1a130e] border border-amber-500/75 space-y-2 text-xs">
    <div class="font-bold text-amber-200">🧭 材料寻路 · ${escHtmlV41(diag.headlineZh)}</div>
    <div class="text-[11px] text-[#cbb894]">${escHtmlV41(diag.guidanceZh)}</div>
    <div class="space-y-1.5">${rowsHtml}</div>
  </div>`;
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

  const sl = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
  const resolvedActsByDiff = sl
    ? {
        normal: resolveUnlockedActsForSlotV42(sl, 'normal'),
        nightmare: resolveUnlockedActsForSlotV42(sl, 'nightmare'),
        hell: resolveUnlockedActsForSlotV42(sl, 'hell'),
      }
    : undefined;
  const pathDiag = evaluateW11MaterialPathfindingV47({
    session: sess,
    item: selectedItem,
    pool: activePool,
    affixId: effAffixId,
    quote: q11,
    hostUnlockedDifficulties: Array.isArray(sl?.unlockedDifficulties) ? sl.unlockedDifficulties : undefined,
    hostUnlockedActsByDiff: resolvedActsByDiff,
    hostWaypointOfflineQualByKey: sl?.waypointOfflineQualByKey,
    hostBuildFingerprint: q11.errorCode === 'INSUFFICIENT_WALLET' && sl?.waypointOfflineQualByKey ? liveOfflineFingerprintV42(sess) : undefined,
    hostHellTormentTier: sl?.difficulty === 'hell' ? Number(sl?.hellTormentTier ?? 0) : 0,
  });

  const defOn = activePool === 'defense';
  const tierBadges = q11.eligibleTiers.length > 0
    ? q11.eligibleTiers
        .map(
          (t) => {
            const dispTier = formatAffixTierLabelZhV43(t.tier);
            return `<span data-v46-w11-tier="${dispTier}" class="px-2 py-1 rounded border border-amber-500/70 bg-[#1c150e] text-amber-100 text-[11px] mono-num font-semibold">${dispTier}（权重 ${t.weight} · 概率 ${(t.probability * 100).toFixed(2)}% · 区间 [${t.scalarLo}..${t.scalarHi}] · 需物等 ${t.reqLevel}）</span>`;
          },
        )
        .join('')
    : `<span class="text-xs text-rose-300">${escHtmlV41(q11.deficitSummaryZh ?? `当前物品等级（物等 ${selectedItem.itemLevel}）或现有词缀不满足该词缀 T3 准入（建议改用「附加/升阶词缀」从 T5 起铸或更换词缀）`)}</span>`;

  const promoBadge = q11.willPromoteMagicToRare
    ? `<span data-v46-w11-magic-promote="1" class="px-2 py-0.5 rounded bg-yellow-950/85 border border-yellow-400/80 text-yellow-200 text-[11px] font-bold">✦ 蓝装直铸第 3 条词缀：完成后自动晋升亮金品质</span>`
    : '';
  const lockSafeBadge = selectedItem.locked
    ? `<span data-v46-w11-lock-allowed="1" class="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/70 text-emerald-200 text-[11px]">🔒 已开启防拆锁：允许直接施工（无需解锁）</span>`
    : '';

  // ALT-01: Pool switching uses ONLY the single top `#v41WsSubModeBar` (`[data-ws-submode="W11_DEFENSE" | "W11_MASTERY"]`).
  // Here we display read-only current pool indicator + special material stocks without duplicate pool-switch buttons.
  return `<div class="space-y-3" data-v46-w11-workbench="${activePool}">
    ${matrixHtml}
    <div class="p-3 rounded-lg bg-[#14100d] border border-amber-600/70 space-y-2.5 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="font-bold text-amber-200">🔮 咒印直铸 · ${defOn ? '防御池' : '专精池'}定向空位跳阶（T3/T2/T1 权重 55/35/10，不出 ★T0）</div>
          <div class="text-[11px] text-[#cbb894]">只填空词位、不覆盖旧词；上方子模式栏可切换防御池与专精池</div>
        </div>
        <div data-v47-w11-pool-stock="${activePool}" class="flex flex-wrap items-center gap-1.5 mono-num text-[11px]">
          <span class="px-2 py-0.5 rounded border ${defOn ? 'border-emerald-400 bg-emerald-950/80 text-emerald-200 font-bold' : 'border-stone-700 bg-stone-900 text-stone-300'}">🛡 渊瘴凝粹 ×${w.miasmaEssence ?? 0}（每次 2）</span>
          <span class="px-2 py-0.5 rounded border ${!defOn ? 'border-purple-400 bg-purple-950/80 text-purple-200 font-bold' : 'border-stone-700 bg-stone-900 text-stone-300'}">✦ 冥河咒印 ×${w.stygianSigil ?? 0}（每次 1）</span>
          <button id="btnV47W11OpenCodexTerm" type="button" data-v44-open-codex-term="咒印直铸" data-v44-codex-origin="赫拉迪姆祭坛" class="px-2 py-0.5 ruin-btn text-[11px] text-amber-200">📖 圣典</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">${tierBadges}</div>
      ${promoBadge || lockSafeBadge ? `<div class="flex flex-wrap items-center gap-1.5">${promoBadge}${lockSafeBadge}</div>` : ''}
      ${renderW11PathfindingPanelHtmlV47(pathDiag)}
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
  const rolledTierZh = formatAffixTierLabelZhV43(newest.tier);
  return `<span data-v46-w11-result="1" data-v46-w11-rolled-tier="${rolledTierZh}">✓ 【咒印直铸·${poolZh}】成功为「${escHtmlV41(itemName)}」铸入 <strong>${rolledTierZh} ${escHtmlV41(fam?.label ?? newest.affixId)}</strong>（${escHtmlV41(lines)}）${promoted ? ' · ✦ 蓝装满 3 词已晋升亮金！' : ''} · 剩余锻造潜能 ${afterItem.remainingFp}</span>`;
}
