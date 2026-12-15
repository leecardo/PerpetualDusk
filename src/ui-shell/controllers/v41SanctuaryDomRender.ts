/**
 * PerpetualDusk V4.1 (M4) · Sanctuary Full UI Cutover DOM Renderer
 * Synchronizes all 6 V4.1 panels from `PerpetualDuskV41.session` (`V41LiveSession`).
 */

import {
  ALL_144_ENDGAME_CATALOG_ITEMS_V41,
  ALL_24_GEMS_V41,
  ALL_24_RUNES_V41,
  ALL_64_AFFIX_FAMILIES_V41,
  ALL_RELIC_DEFINITIONS_V41,
  computeGrailProgressSummaryV41,
  FORMAL_CATALOG_V41,
  getEndgameCatalogEntryByIdV41,
  getThreePieceSetByIdV41,
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  projectMercenaryStatsV41,
  queryCodexEntriesV41,
  type BaseKindV4,
  type CodexSectionKindV41,
  type EquipmentInstanceV41,
  type V41LiveSession,
} from '../../core-sim';

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getActiveV41LiveSession(): V41LiveSession | null {
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.session as V41LiveSession | undefined) ?? null;
}

function formatItemDisplayLabel(it: EquipmentInstanceV41): string {
  const cat = getEndgameCatalogEntryByIdV41(it.catalogRefId);
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const name = cat ? cat.label : base?.label ?? it.baseId;
  const soc = it.sockets.length > 0
    ? ` [${it.sockets.map((s) => (s.kind === 'empty' ? '○' : s.kind === 'rune' ? s.runeId : s.kind === 'gem' ? s.gemId.replace('gem_', '') : '★')).join(',')}]`
    : '';
  const rw = it.activeRunewordId ? ` <${it.activeRunewordId}>` : '';
  const cor = it.corrupted ? ' [已腐化]' : ` (FP:${it.remainingFp})`;
  return `${name}${rw}${soc}${cor}`;
}

function renderHeroAndMercLoadoutDom(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const plan = v41.getCompiledBuild();

  const heroBadge = document.getElementById('v41ActiveHeroBadge');
  if (heroBadge) {
    heroBadge.textContent =
      `${sess.heroMeta.heroName} · ${sess.domain} · ${sess.build.primaryMasteryId} Lv.${sess.build.level} · Rev #${sess.rev}`;
  }

  const w = sess.wallet;
  const runeTotal = Object.values(w.runes).reduce((a, b) => a + b, 0);
  const gemTotal = Object.values(w.gems).reduce((a, b) => a + b, 0);
  const walletText =
    `金币 ${w.gold} · 粉尘 ${w.arcaneDust} · 碎块 ${w.forgeShards} · 余烬 ${w.worldstoneEmbers}` +
    ` · 符文 ${runeTotal} · 宝石 ${gemTotal} · 宝珠 ${w.jewels.length}`;
  const wLine = document.getElementById('v41WalletSummaryLine');
  if (wLine) wLine.textContent = walletText;
  const wsWBadge = document.getElementById('v41WsWalletQuickBadge');
  if (wsWBadge) wsWBadge.textContent = walletText;

  const remBox = document.getElementById('v41DisabledRemediationBox');
  if (remBox) {
    if (snap.heroWear.disabledSlots.length === 0 && snap.mercWear.disabledSlots.length === 0) {
      remBox.className = 'p-2 rounded bg-[#151D15] border border-emerald-700/50 text-[11px] mono-num text-emerald-300 break-words';
      remBox.textContent = '✓ 十角色槽与三佣兵槽全部激活就绪（0 失活槽位），允许出征。';
    } else {
      const lines = snap.heroWear.disabledSlots.map((s) => {
        const d = snap.heroWear.bySlot[s]!;
        return `[DISABLED_UNMET_REQ] 槽位 ${s} 失活(零属性贡献)：缺 Lv ${d.missingLevel}, STR ${d.missingStats.str}, DEX ${d.missingStats.dex}, VIT ${d.missingStats.vit}, ENE ${d.missingStats.ene}（城镇可保存修复，出征已阻断）`;
      });
      remBox.className = 'p-2 rounded bg-[#241312] border border-red-600/60 text-[11px] mono-num text-red-200 break-words';
      remBox.textContent = lines.join(' ｜ ');
    }
  }

  const heroGrid = document.getElementById('v41Hero10SlotsGrid');
  if (heroGrid) {
    heroGrid.innerHTML = HERO_EQUIP_SLOTS_V41.map((slot) => {
      const it = sess.equippedBySlot[slot];
      const diag = snap.heroWear.bySlot[slot];
      if (!it) {
        return `<div class="p-1.5 rounded bg-[#0E0C0A] border border-[#2D251C] text-[#8E806A]">${esc(slot)}: 空置</div>`;
      }
      const isDis = diag?.status === 'disabled_unmet_req';
      const tone = isDis ? 'border-red-600/70 bg-red-950/30 text-red-200' : 'border-amber-700/50 bg-[#181410] text-amber-100';
      return `<div class="p-1.5 rounded border ${tone} flex flex-wrap items-center justify-between gap-1">
        <span class="min-w-0 break-words"><strong>${esc(slot)}</strong> [${isDis ? '失活' : '激活'}]: ${esc(formatItemDisplayLabel(it))}</span>
        <button type="button" data-v41-unequip-slot="${esc(slot)}" class="px-1.5 py-0.5 ruin-btn text-[10px]">卸下</button>
      </div>`;
    }).join('');
  }

  const mercProj = projectMercenaryStatsV41({
    mercLevel: sess.build.level, mercEquippedBySlot: sess.mercEquippedBySlot, catalog: FORMAL_CATALOG_V41,
  });
  const mercSum = document.getElementById('v41MercStatsSummary');
  if (mercSum) {
    mercSum.textContent = `DPS ${mercProj.estimatedDps}/s (${mercProj.attackFrames}F) · 护甲 ${mercProj.liveArmor} · 光环 ${mercProj.allyAuraCount}`;
  }
  const mercGrid = document.getElementById('v41Merc3SlotsGrid');
  if (mercGrid) {
    mercGrid.innerHTML = MERC_EQUIP_SLOTS_V41.map((ms) => {
      const it = sess.mercEquippedBySlot[ms];
      return `<div class="p-1.5 rounded bg-[#0E0C0A] border border-[#332B21]">
        <div class="text-[#A89A82]">${esc(ms)}</div>
        <div class="text-teal-200 break-words">${it ? esc(formatItemDisplayLabel(it)) : '空置'}</div>
      </div>`;
    }).join('');
  }

  const usedRelic = sess.relicSatchel.equippedRelics.reduce((a, r) => a + r.size, 0);
  const satchelSum = document.getElementById('v41RelicSatchelSummary');
  if (satchelSum) {
    satchelSum.textContent = `已用 ${usedRelic} / ${sess.relicSatchel.unlockedCapacity} (物理上限 ${sess.relicSatchel.capacity})`;
  }
  const relicSel = document.getElementById('selV41RelicCatalog') as HTMLSelectElement | null;
  if (relicSel && relicSel.options.length === 0) {
    relicSel.innerHTML = ALL_RELIC_DEFINITIONS_V41.map(
      (r) => `<option value="${esc(r.relicDefId)}">${esc(r.label)} (占格${r.size} · Lv.${r.reqLevel})</option>`,
    ).join('');
  }
  const relicList = document.getElementById('v41EquippedRelicsList');
  if (relicList) {
    relicList.innerHTML = sess.relicSatchel.equippedRelics.length === 0
      ? '<div class="text-[#8E806A]">尚未佩挂圣物或破免契石</div>'
      : sess.relicSatchel.equippedRelics.map(
          (r) => `<div class="flex items-center justify-between gap-1 p-1 rounded bg-[#0E0C0A] border border-[#2D251C]">
            <span>${esc(r.label)} (占${r.size}格${r.isSunderRelic ? ' · 破免' : ''})</span>
            <button type="button" data-v41-unequip-relic="${esc(r.relicUid)}" class="px-1.5 py-0.5 ruin-btn text-[10px]">摘除</button>
          </div>`,
        ).join('');
  }

  const bagList = document.getElementById('v41BagItemsList');
  if (bagList) {
    bagList.innerHTML = sess.inventory.length === 0
      ? '<div class="text-[#8E806A]">行囊为空（可领取起始配给、购买灰白底材或拾取远征掉落）</div>'
      : sess.inventory.map((it) => {
          const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
          const hSlot = base?.allowedHeroSlots[0] ?? 'mainHand';
          const mSlot = base?.allowedMercSlots?.[0] ?? '';
          return `<div class="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-1">
            <div class="text-amber-100 font-semibold break-words">${esc(formatItemDisplayLabel(it))}</div>
            <div class="text-[10px] text-[#A89A82]">UID:${esc(it.itemUid)} · ${esc(it.rarity)} · iLv.${it.itemLevel}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5">
              <button type="button" data-v41-equip-hero="${esc(it.itemUid)}" data-v41-slot="${esc(hSlot)}" class="px-2 py-0.5 ruin-btn-ember text-[10px]">穿戴(${esc(hSlot)})</button>
              ${mSlot ? `<button type="button" data-v41-equip-merc="${esc(it.itemUid)}" data-v41-mslot="${esc(mSlot)}" class="px-2 py-0.5 ruin-btn text-[10px] text-teal-200">佣兵(${esc(mSlot)})</button>` : ''}
              <button type="button" data-v41-focus-ws="${esc(it.itemUid)}" class="px-2 py-0.5 ruin-btn text-[10px] text-sky-200">送工坊</button>
            </div>
          </div>`;
        }).join('');
  }

  const gateBadge = document.getElementById('v41ExpeditionGateBadge');
  if (gateBadge) {
    gateBadge.textContent = `城镇可保存: ${plan.canSaveInTown ? '是' : '否'} · 出征允许: ${plan.canStartExpedition ? '是' : '阻断'}`;
    gateBadge.className = plan.canStartExpedition
      ? 'px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/60 text-emerald-200'
      : 'px-2 py-0.5 rounded bg-red-950/60 border border-red-600/60 text-red-200';
  }
  const setLine = document.getElementById('v41ActiveSetBonusesLine');
  if (setLine) {
    const entries = Object.entries(snap.activeSetCounts);
    setLine.textContent = entries.length === 0
      ? '当前激活三件套：无'
      : '当前激活三件套：' + entries.map(([sid, cnt]) => {
          const def = getThreePieceSetByIdV41(sid);
          return `${def?.setLabel ?? sid} (${cnt}/3 件激活${cnt >= 3 ? ' · 2+3件套生效' : cnt >= 2 ? ' · 2件套生效' : ''})`;
        }).join(' ｜ ');
  }
  const bdList = document.getElementById('v41SourceBreakdownList');
  if (bdList) {
    bdList.textContent = snap.sourceBreakdown.length === 0
      ? '暂无穿戴来源条目'
      : snap.sourceBreakdown.join(' · ');
  }
}

function renderWorkshopSelectorsDom(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  if (targetSel) {
    const prev = targetSel.value;
    const allItems: { uid: string; tag: string; it: EquipmentInstanceV41 }[] = [];
    for (const s of HERO_EQUIP_SLOTS_V41) {
      if (sess.equippedBySlot[s]) allItems.push({ uid: sess.equippedBySlot[s]!.itemUid, tag: `主角:${s}`, it: sess.equippedBySlot[s]! });
    }
    for (const ms of MERC_EQUIP_SLOTS_V41) {
      if (sess.mercEquippedBySlot[ms]) allItems.push({ uid: sess.mercEquippedBySlot[ms]!.itemUid, tag: `佣兵:${ms}`, it: sess.mercEquippedBySlot[ms]! });
    }
    for (const it of sess.inventory) allItems.push({ uid: it.itemUid, tag: '行囊', it });

    targetSel.innerHTML = allItems.length === 0
      ? '<option value="">无可用装备</option>'
      : allItems.map((x) => `<option value="${esc(x.uid)}">[${esc(x.tag)}] ${esc(formatItemDisplayLabel(x.it))}</option>`).join('');
    if (prev && allItems.some((x) => x.uid === prev)) targetSel.value = prev;
  }

  const affGemSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
  if (affGemSel && affGemSel.options.length === 0) {
    const gemOpts = ALL_24_GEMS_V41.map((g) => `<option value="${esc(g.gemId)}">宝石: ${esc(g.label)} (${esc(g.gemId)})</option>`).join('');
    const affOpts = ALL_64_AFFIX_FAMILIES_V41.map((a) => `<option value="${esc(a.affixId)}">词缀: ${esc(a.label)}</option>`).join('');
    affGemSel.innerHTML = gemOpts + affOpts;
  }

  const runeJewelSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
  if (runeJewelSel) {
    const prev = runeJewelSel.value;
    const runeOpts = ALL_24_RUNES_V41.map((r) => `<option value="${esc(r.runeId)}">符文: ${esc(r.runeId)} · ${esc(r.label)}</option>`).join('');
    const jewelOpts = sess.wallet.jewels.map((j) => `<option value="jewel:${esc(j.jewelUid)}">宝珠: ${esc(j.label)}</option>`).join('');
    runeJewelSel.innerHTML = runeOpts + jewelOpts;
    if (prev && Array.from(runeJewelSel.options).some((o) => o.value === prev)) runeJewelSel.value = prev;
  }
}

export function renderV41GrailAndCodexDom(): void {
  if (typeof document === 'undefined') return;
  const v41 = getActiveV41LiveSession();
  if (v41) {
    const sess = v41.getSession();
    const sum = computeGrailProgressSummaryV41(sess.grail);
    const badge = document.getElementById('v41GrailSummaryBadge');
    if (badge) {
      badge.textContent =
        `${sum.domain} 域 · ${sum.discoveredCount} / 144 (${sum.completionPct}%)` +
        ` [暗金${sum.uniqueDiscovered}/72 · 套装${sum.setPieceDiscovered}/54 · 特绿${sum.miDiscovered}/18] · 天然 ★T0: ${sum.discoveredNaturalT0Count}`;
    }
    const filterSel = document.getElementById('selV41GrailRarityFilter') as HTMLSelectElement | null;
    const rFilter = filterSel?.value || 'all';
    const ownedSet = new Set(sess.grail.discoveredCatalogIds);
    const grailGrid = document.getElementById('v41GrailCatalogGrid');
    if (grailGrid) {
      const list = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((x) => rFilter === 'all' || x.rarity === rFilter);
      grailGrid.innerHTML = list.slice(0, 36).map((x) => {
        const hit = ownedSet.has(x.catalogId);
        return `<div class="p-1.5 rounded border ${hit ? 'border-amber-500 bg-amber-950/30 text-amber-100' : 'border-[#2D251C] bg-[#0E0C0A] text-[#8E806A]'}">
          <div class="font-semibold">${hit ? '★已点亮 ' : '○未收录 '}${esc(x.label)}</div>
          <div class="text-[10px]">${esc(x.rarity)} · ${esc(x.targetMasteries.join('/'))} · ${esc(x.minDifficulty)}</div>
        </div>`;
      }).join('');
    }
  }

  const sec = ((document.getElementById('selV41CodexSection') as HTMLSelectElement | null)?.value || 'all') as CodexSectionKindV41 | 'all';
  const mas = (document.getElementById('selV41CodexMastery') as HTMLSelectElement | null)?.value || '';
  const ab = ((document.getElementById('selV41CodexActionBase') as HTMLSelectElement | null)?.value || 'all') as BaseKindV4 | 'armor' | 'all';
  const kw = (document.getElementById('inpV41CodexKeyword') as HTMLInputElement | null)?.value || '';
  const matches = queryCodexEntriesV41({
    section: sec,
    masteryId: mas || undefined,
    actionBaseKind: ab,
    keyword: kw,
  });
  const cntEl = document.getElementById('v41CodexResultCount');
  if (cntEl) cntEl.textContent = `匹配 ${matches.length} 条`;
  const grid = document.getElementById('v41CodexResultsGrid');
  if (grid) {
    grid.innerHTML = matches.slice(0, 36).map((row) => `<div class="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-0.5">
      <div class="text-amber-200 font-semibold break-words">${esc(row.title)} <span class="text-[10px] text-[#A89A82]">[${esc(row.section)}]</span></div>
      <div class="text-[10px] text-sky-200">${esc(row.subtitle)} · 基础:${esc(row.actionBaseKinds.join('/'))}${row.masteryIds.length ? ` · 专精:${esc(row.masteryIds.join('/'))}` : ''}</div>
      <div class="text-[10px] text-[#B8AA93] break-words">${esc(row.summaryText)}</div>
    </div>`).join('');
  }
}

export function renderV41AllPanelsDom(): void {
  if (typeof document === 'undefined') return;
  const v41 = getActiveV41LiveSession();
  if (!v41) return;
  renderHeroAndMercLoadoutDom(v41);
  renderWorkshopSelectorsDom(v41);
  renderV41GrailAndCodexDom();
}
