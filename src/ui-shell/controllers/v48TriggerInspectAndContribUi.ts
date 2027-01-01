/**
 * PerpetualDusk V4.8 · M04 (W07) Unified Equipment Trigger Inspection Box, Comparison Delta,
 * Grail/Codex Trigger Summary & Collapsible 750F (30s) Battle Contribution Panel.
 */

import {
  ChronicleRuntime,
  collectItemPayloadsV43,
  describeGrantedTriggerForPlayerV48,
  exportTriggerContributionWindowSnapshotV48,
  FORMAL_CATALOG_V41,
  formatTriggerRateOrNoSampleZhV48,
  getAffixFamilyByIdV41,
  getThreePieceSetByIdV41,
  inspectUnknownItemReferenceV48,
  normalizeLegacyGrantedTriggerV48,
  resolveTriggerInstanceDisplayTitleZhV48,
  snapshotSessionTriggerSourceLabelsV48,
  type EquipmentInstanceV41,
  type GrantedTriggerPlayerCardModelV48,
  type GrantedTriggerSpecV48,
  type SlotWearDiagnosticV41,
  type TriggerEvalContextV48,
  type UnifiedEndgameCatalogEntryV41,
  type V41LiveSession,
} from '../../core-sim';
import { replaceHtmlPreservingDetails } from './detailsState';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface ExtractedItemTriggerEntryV48 {
  readonly originLabelZh: string;
  readonly spec: GrantedTriggerSpecV48;
  readonly allyAuraAuthorized: boolean;
  readonly allyDefenseAuraAuthorized: boolean;
  readonly isSetThreePieceBonus: boolean;
  readonly activeSetCount: number;
}

function originLabelFromSourceTag(sourceTag: string): string {
  if (sourceTag.includes(':runeword')) return '符文之语';
  if (sourceTag.includes(':catalog:')) return '专属机制';
  if (sourceTag.includes(':soc')) return '镶嵌宝珠';
  if (sourceTag.includes(':affix:')) return '词缀特效';
  return '装备机制';
}

export function extractItemGrantedTriggersV48(
  it: EquipmentInstanceV41,
  activeSetCounts: Readonly<Record<string, number>> = {},
): readonly ExtractedItemTriggerEntryV48[] {
  const out: ExtractedItemTriggerEntryV48[] = [];
  for (const entry of collectItemPayloadsV43(it, FORMAL_CATALOG_V41)) {
    if (!entry.payload.grantedTrigger) continue;
    out.push({
      originLabelZh: originLabelFromSourceTag(entry.sourceTag),
      spec: entry.payload.grantedTrigger,
      allyAuraAuthorized: Boolean(entry.payload.allyAuraAuthorized),
      allyDefenseAuraAuthorized: Boolean(entry.payload.allyDefenseAuraAuthorized),
      isSetThreePieceBonus: false,
      activeSetCount: it.setId ? (activeSetCounts[it.setId] ?? 0) : 0,
    });
  }
  if (it.setId) {
    const setDef = getThreePieceSetByIdV41(it.setId);
    const setTrig = setDef?.threePieceBonus.grantedTrigger;
    if (setTrig) {
      out.push({
        originLabelZh: `三件套【${setDef!.setLabel}】`,
        spec: normalizeLegacyGrantedTriggerV48(setTrig),
        allyAuraAuthorized: Boolean(setDef!.threePieceBonus.allyAuraAuthorized),
        allyDefenseAuraAuthorized: Boolean(setDef!.threePieceBonus.allyDefenseAuraAuthorized),
        isSetThreePieceBonus: true,
        activeSetCount: activeSetCounts[it.setId] ?? 0,
      });
    }
  }
  return out;
}

function buildLiveTriggerEvalCtx(
  it: EquipmentInstanceV41,
  entry: ExtractedItemTriggerEntryV48,
  wear?: SlotWearDiagnosticV41<string>,
  actor: 'hero' | 'merc' = 'hero',
): TriggerEvalContextV48 {
  const v41 = getActiveV41LiveSession();
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const liveWorld = ChronicleRuntime.v4Session?.getLiveWorld() ?? null;
  const snap = v41?.getCompiledLoadout() ?? null;
  const hasParryOnItem = collectItemPayloadsV43(it, FORMAL_CATALOG_V41).some((p) => (p.payload.weaponParryChance ?? 0) > 0);
  const unmetParts: string[] = [];
  if (wear?.status === 'disabled_unmet_req') {
    if (wear.customReasonZh) unmetParts.push(wear.customReasonZh);
    else {
      if (wear.missingLevel > 0) unmetParts.push(`等级还差 ${wear.missingLevel}`);
      if (wear.missingStats.str > 0) unmetParts.push(`力量还差 ${wear.missingStats.str}`);
      if (wear.missingStats.dex > 0) unmetParts.push(`敏捷还差 ${wear.missingStats.dex}`);
      if (wear.missingStats.vit > 0) unmetParts.push(`体力还差 ${wear.missingStats.vit}`);
      if (wear.missingStats.ene > 0) unmetParts.push(`精力还差 ${wear.missingStats.ene}`);
    }
  }
  return {
    actor,
    slotDisabledUnmetReq: wear?.status === 'disabled_unmet_req',
    slotUnmetReasonZh: unmetParts.length > 0 ? `穿戴条件未满足（${unmetParts.join(' · ')}），特效暂不生效` : undefined,
    allyAuraAuthorized: entry.allyAuraAuthorized,
    allyDefenseAuraAuthorized: entry.allyDefenseAuraAuthorized,
    isSetThreePieceBonus: entry.isSetThreePieceBonus,
    activeSetCount: entry.activeSetCount,
    itemGrantsShieldBlock: (base?.baseBlockChance ?? 0) > 0,
    itemGrantsWeaponParry: hasParryOnItem,
    build: v41?.getSession().build ?? liveWorld?.build,
    compiledLoadout: snap,
    liveWorld,
  };
}

function renderTriggerCardRowsHtml(originZh: string, card: GrantedTriggerPlayerCardModelV48): string {
  const invalidHtml = card.invalidReasonsZh.length > 0
    ? `<div data-v48-proc-invalid="1" class="mt-1 px-2 py-1 rounded bg-red-950/55 border border-red-600/60 text-[11px] text-red-200 font-semibold">⚠ 未生效/受限原因：${esc(card.invalidReasonsZh.join('；'))}</div>`
    : '';
  return `<div class="p-2 rounded bg-[#16120e] border border-amber-500/45 space-y-0.5 text-[11px]">
    <div class="flex flex-wrap items-center justify-between gap-1">
      <span class="font-bold text-amber-200">【${esc(card.effectTitleZh)}】<span class="text-amber-300/80 font-normal">（${esc(card.shortBadgeZh)}）</span></span>
      <span class="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-600/50 text-[10px] text-amber-200">${esc(originZh)}</span>
    </div>
    <div class="text-[#e4d4b7]"><span class="text-[#a8987e]">触发条件：</span>${esc(card.triggerConditionZh)} · <span class="text-sky-200">${esc(card.allowedCarriersZh)}</span></div>
    <div class="text-amber-100"><span class="text-[#a8987e]">伤害范围：</span>${esc(card.damageRangeZh)}</div>
    <div class="text-[#d4c4a8]"><span class="text-[#a8987e]">目标上限：</span>${esc(card.maxTargetsZh)}</div>
    <div class="text-emerald-200/95"><span class="text-[#a8987e]">伴生效果：</span>${esc(card.riderEffectZh)}</div>
    <div class="text-sky-200 mono-num"><span class="text-[#a8987e]">触发参数：</span>概率 ${esc(card.chanceZh)} ｜ 魔力消耗 ${esc(card.manaCostZh)} ｜ 触发冷却 ${esc(card.icdSecondsZh)}</div>
    ${invalidHtml}
  </div>`;
}

export function renderItemTriggerIndependentBoxHtmlV48(
  it: EquipmentInstanceV41,
  activeSetCounts: Readonly<Record<string, number>> = {},
  wear?: SlotWearDiagnosticV41<string>,
  actor: 'hero' | 'merc' = 'hero',
): string {
  const unk = inspectUnknownItemReferenceV48(it, FORMAL_CATALOG_V41);
  const unkBanner = unk.unavailable && unk.noticeZh
    ? `<div data-v48-unknown-item="1" class="p-2 rounded bg-amber-950/60 border border-amber-500/70 text-[11px] text-amber-200 font-semibold">⚠ ${esc(unk.noticeZh)}</div>`
    : '';
  const entries = extractItemGrantedTriggersV48(it, activeSetCounts);
  if (entries.length === 0) return unkBanner;
  const cardsHtml = entries
    .map((e) => renderTriggerCardRowsHtml(e.originLabelZh, describeGrantedTriggerForPlayerV48(e.spec, buildLiveTriggerEvalCtx(it, e, wear, actor))))
    .join('');
  return `${unkBanner}<div data-v48-gear-proc-box="1" class="mt-1.5 p-2 rounded-lg bg-[#120e0b] border border-amber-400/65 space-y-1.5 text-left">
    <div class="flex items-center justify-between border-b border-amber-800/45 pb-1">
      <span class="text-[11px] font-bold text-amber-300">⚡ 装备特效</span>
      <span class="text-[10px] text-[#b8a586]">预计伤害与生效条件</span>
    </div>
    ${cardsHtml}
  </div>`;
}

export function extractCatalogEntryTriggersV48(entry: UnifiedEndgameCatalogEntryV41): readonly { readonly originZh: string; readonly spec: GrantedTriggerSpecV48 }[] {
  const out: { readonly originZh: string; readonly spec: GrantedTriggerSpecV48 }[] = [];
  const seen = new Set<string>();
  if (entry.mechanismPayload.grantedTrigger) {
    const sp = normalizeLegacyGrantedTriggerV48(entry.mechanismPayload.grantedTrigger);
    seen.add(sp.effectId);
    out.push({ originZh: '专属机制', spec: sp });
  }
  for (const aid of entry.fixedAffixIds) {
    const fam = getAffixFamilyByIdV41(aid);
    if (!fam) continue;
    const mid = Math.round((fam.tierRanges[3][0] + fam.tierRanges[3][1]) / 2);
    const gt = fam.buildPayload(mid).grantedTrigger;
    if (gt) {
      const sp = normalizeLegacyGrantedTriggerV48(gt);
      if (!seen.has(sp.effectId)) {
        seen.add(sp.effectId);
        out.push({ originZh: '固定词缀特效', spec: sp });
      }
    }
  }
  if (entry.setId) {
    const setDef = getThreePieceSetByIdV41(entry.setId);
    const st = setDef?.threePieceBonus.grantedTrigger;
    if (st) {
      const sp = normalizeLegacyGrantedTriggerV48(st);
      if (!seen.has(`set:${sp.effectId}`)) {
        seen.add(`set:${sp.effectId}`);
        out.push({ originZh: `三件套【${setDef!.setLabel}】`, spec: sp });
      }
    }
  }
  return out;
}

export function renderCatalogEntryTriggerBoxHtmlV48(entry: UnifiedEndgameCatalogEntryV41): string {
  const list = extractCatalogEntryTriggersV48(entry);
  if (list.length === 0) return '';
  const cards = list.map((x) => renderTriggerCardRowsHtml(x.originZh, describeGrantedTriggerForPlayerV48(x.spec))).join('');
  return `<div data-v48-gear-proc-box="1" class="mt-1.5 p-2 rounded-lg bg-[#120e0b] border border-amber-400/65 space-y-1.5 text-left">
    <div class="text-[11px] font-bold text-amber-300 border-b border-amber-800/45 pb-1">⚡ 装备特效</div>
    ${cards}
  </div>`;
}

export function getCatalogEntryTriggerSearchTextV48(entry: UnifiedEndgameCatalogEntryV41): string {
  return extractCatalogEntryTriggersV48(entry)
    .map((x) => {
      const c = describeGrantedTriggerForPlayerV48(x.spec);
      return `${c.effectTitleZh} ${c.shortBadgeZh} ${c.triggerConditionZh} ${c.allowedCarriersZh} ${c.riderEffectZh}`;
    })
    .join(' ');
}

export function renderComparisonTriggerDeltaHtmlV48(params: {
  readonly v41: V41LiveSession;
  readonly candidate: EquipmentInstanceV41;
  readonly targetSlot?: string;
  readonly actor?: 'hero' | 'merc';
}): string {
  const actor = params.actor ?? 'hero';
  const beforeSnap = params.v41.getCompiledLoadout();
  const sess = params.v41.getSession();
  if (actor === 'merc') {
    const candTrigs = extractItemGrantedTriggersV48(params.candidate, beforeSnap.activeSetCounts);
    if (candTrigs.length === 0) return '';
    const notes = candTrigs.map((e) => {
      const c = describeGrantedTriggerForPlayerV48(e.spec, buildLiveTriggerEvalCtx(params.candidate, e, undefined, 'merc'));
      return c.invalidReasonsZh.length > 0
        ? `【${c.effectTitleZh}】：${c.invalidReasonsZh[0]}`
        : `随从协同激活【${c.effectTitleZh}】（${c.chanceZh} · 冷却 ${c.icdSecondsZh}）`;
    });
    return `<div data-v48-cmp-proc="1" class="mt-1 px-2 py-1 rounded bg-[#14100d] border border-amber-700/50 text-[11px] text-amber-200">⚡ 装备特效对比：${esc(notes.join(' ｜ '))}</div>`;
  }
  if (
    beforeSnap.equipmentTriggers.length === 0 &&
    extractItemGrantedTriggersV48(params.candidate, beforeSnap.activeSetCounts).length === 0 &&
    !Object.values(sess.equippedBySlot).some((eq) => eq && extractItemGrantedTriggersV48(eq, beforeSnap.activeSetCounts).length > 0)
  ) {
    return '';
  }
  const base = FORMAL_CATALOG_V41.getBaseById(params.candidate.baseId);
  const slot = base?.allowedHeroSlots.find(s => params.targetSlot == null || s === params.targetSlot);
  if (!slot) return '';
  const plan = params.v41.dryRunIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: sess.rev, itemUid: params.candidate.itemUid, targetSlot: slot });
  if (!plan.candidateSession || !plan.compiledLoadout) return '';
  const beforeIds = new Set(beforeSnap.equipmentTriggers.map((t) => `${t.triggerId}` ));
  const afterIds = new Set(plan.compiledLoadout.equipmentTriggers.map((t) => `${t.triggerId}` ));
  const gained = plan.compiledLoadout.equipmentTriggers.filter((t) => !beforeIds.has(t.triggerId));
  const lost = beforeSnap.equipmentTriggers.filter((t) => !afterIds.has(t.triggerId));
  const candEntries = extractItemGrantedTriggersV48(params.candidate, plan.compiledLoadout.activeSetCounts);
  const warnNotes = candEntries
    .flatMap((e) => describeGrantedTriggerForPlayerV48(e.spec, {
      ...buildLiveTriggerEvalCtx(params.candidate, e, plan.compiledLoadout!.heroWear.bySlot[slot], 'hero'),
      compiledLoadout: plan.compiledLoadout,
      activeSetCount: params.candidate.setId ? (plan.compiledLoadout!.activeSetCounts[params.candidate.setId] ?? 0) : 0,
    }).invalidReasonsZh);
  if (gained.length === 0 && lost.length === 0 && warnNotes.length === 0) return '';
  const parts: string[] = [];
  if (gained.length > 0) {
    const names = gained.map((t) => `【${describeGrantedTriggerForPlayerV48(t as any).effectTitleZh}】`).join('、');
    parts.push(`新增生效 ${names}`);
  }
  if (lost.length > 0) {
    const names = lost.map((t) => `【${describeGrantedTriggerForPlayerV48(t as any).effectTitleZh}】`).join('、');
    parts.push(`卸下失去 ${names}`);
  }
  if (warnNotes.length > 0) parts.push(`注意：${warnNotes[0]}`);
  return `<div data-v48-cmp-proc="1" class="mt-1 px-2 py-1 rounded bg-[#14100d] border border-amber-600/50 text-[11px] text-amber-200">⚡ 装备特效变化：${esc(parts.join(' ｜ '))}</div>`;
}

export function renderBattleTriggerContributionPanelHtmlV48(hostScope: 'battle' | 'char'): string {
  const world = ChronicleRuntime.v4Session?.getLiveWorld();
  const v41 = getActiveV41LiveSession();
  if (world && v41) snapshotSessionTriggerSourceLabelsV48(world, v41.getSession());
  const snap = world
    ? exportTriggerContributionWindowSnapshotV48(world.triggerContribWindowV48, world.frame, world.triggers)
    : { currentFrame: 0, windowFrames: 750, windowStartFrame: 0, totalAllyPostMitDamage: 0, rows: [] };
  const totalExec = snap.rows.reduce((s, r) => s + r.actualExecuted, 0);
  const activeCnt = snap.rows.filter((r) => r.currentlyEquipped).length;
  const badgeText = snap.rows.length === 0
    ? '当前未穿戴装备触发特效'
    : `在身 ${activeCnt} 项 · 近30秒触发 ${totalExec} 次`;
  const rowsHtml = snap.rows.length === 0
    ? '<div class="text-[11px] text-stone-400">最近 30 秒战斗时间内暂无装备特效统计记录（副专精传承效果不计入装备特效统计）。</div>'
    : snap.rows.map((r, idx) => {
        const title = resolveTriggerInstanceDisplayTitleZhV48(r);
        const shareZh = formatTriggerRateOrNoSampleZhV48(r.postMitDamage, snap.totalAllyPostMitDamage);
        const trigRateZh = formatTriggerRateOrNoSampleZhV48(r.actualExecuted, r.theoreticalOpportunities);
        const condRateZh = formatTriggerRateOrNoSampleZhV48(r.actualExecuted, r.qualifiedCandidates);
        const execStatusZh = r.theoreticalOpportunities === 0
          ? `尚未出现触发机会（触发率 ${trigRateZh} · 条件命中率 ${condRateZh}）`
          : `已统计 ${r.theoreticalOpportunities} 次机会，实际触发 ${r.actualExecuted} 次（触发率 ${trigRateZh} · 条件命中率 ${condRateZh}）`;
        return `<div data-v48-contrib-row="${esc(r.effectId)}" class="p-2 rounded bg-[#16120e] border border-[#3a2f22] space-y-1 text-[11px] mono-num">
          <div class="flex flex-wrap items-center justify-between gap-1">
            <span class="font-semibold text-amber-200">${esc(title)}</span>
            <span class="text-sky-200">${esc(execStatusZh)}</span>
          </div>
          <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-[#d8c7aa]">
            <span>实际造成伤害：<strong class="text-amber-100">${Math.round(r.postMitDamage).toLocaleString()}</strong>（占比 <strong class="text-amber-200">${esc(shareZh)}</strong>）</span>
            <span>有效治疗：<strong class="text-emerald-300">${Math.round(r.effectiveHeal).toLocaleString()}</strong></span>
            <span>护盾吸收：<strong class="text-cyan-200">${Math.round(r.shieldAbsorbed).toLocaleString()}</strong></span>
            <span>控制次数：<strong class="text-indigo-200">${r.controlCount}</strong></span>
            <span>实际法力消耗：<strong class="text-blue-300">${Number(r.actualManaPaid.toFixed(1))}</strong></span>
          </div>
          <details data-detail-key="v48-tb-${hostScope}-${idx}" data-v48-trigbook-detail="1" class="pt-0.5 text-[10px] text-[#b9a789]">
            <summary class="cursor-pointer select-none text-amber-300/90 hover:text-amber-200">展开查看未触发原因与触发率计算方式</summary>
            <div class="mt-1 p-1.5 rounded bg-[#0f0c0a] border border-[#2c2319] space-y-0.5">
              <div>触发机会 ${r.theoreticalOpportunities} → 满足条件 ${r.qualifiedCandidates} → 实际触发 ${r.actualExecuted} ｜ 未触发原因：概率未中 ${r.lossByProcMiss} · 冷却中 ${r.lossByCooldown} · 次数上限 ${r.lossByBudget} · 魔力不足 ${r.lossByInsufficientCost} · 无有效目标 ${r.lossByReentrancyOrInvalidTarget}</div>
              <div class="text-[#9c8c73]">触发率 = 实际触发 ÷ 触发机会；条件命中率 = 实际触发 ÷ 满足条件次数。</div>
            </div>
          </details>
        </div>`;
      }).join('');
  return `<details data-detail-key="v48-750f-${hostScope}" data-v48-750f-panel="${hostScope}" class="rounded bg-[#120f0c] border border-amber-700/45 text-xs">
    <summary class="cursor-pointer select-none px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-semibold text-amber-200 hover:text-amber-100">
      <span>⚡ 最近 30 秒战斗时间 · 装备特效实战贡献</span>
      <span class="text-[11px] mono-num text-[#cbb894]">${esc(badgeText)}</span>
    </summary>
    <div class="p-2.5 border-t border-[#2d241b] space-y-1.5">${rowsHtml}</div>
  </details>`;
}

const _lastPanelHtmlV48 = new WeakMap<HTMLElement, string>();

function isHiddenEl(el: HTMLElement | null): boolean {
  if (!el) return true;
  if (el.classList && typeof el.classList.contains === 'function') return el.classList.contains('hidden');
  const cls = typeof el.className === 'string' ? el.className : '';
  return cls.split(/\s+/).includes('hidden');
}

function syncHostIfChanged(host: HTMLElement, scope: 'battle' | 'char'): void {
  const nextHtml = renderBattleTriggerContributionPanelHtmlV48(scope);
  if (_lastPanelHtmlV48.get(host) === nextHtml) return;
  _lastPanelHtmlV48.set(host, nextHtml);
  replaceHtmlPreservingDetails(host, nextHtml);
}

export function syncV48TriggerContributionPanelsDom(): void {
  if (typeof document === 'undefined') return;
  const batHost = document.getElementById('v48BattleTriggerContribHost');
  if (batHost && (!_lastPanelHtmlV48.has(batHost) || !isHiddenEl(document.getElementById('battleDetailsDrawer')))) {
    syncHostIfChanged(batHost, 'battle');
  }
  const charHost = document.getElementById('v48CharTriggerContribHost');
  if (charHost && (!_lastPanelHtmlV48.has(charHost) || (!isHiddenEl(document.getElementById('view-character')) && !isHiddenEl(document.getElementById('charPaneDetails'))))) {
    syncHostIfChanged(charHost, 'char');
  }
}
