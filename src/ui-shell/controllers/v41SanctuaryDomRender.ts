/**
 * PerpetualDusk V4.1 (M4) · Sanctuary Full UI Cutover DOM Renderer
 * Synchronizes V4.1 panels with localized player-friendly Chinese terminology (zero raw mastery/slot/section codes).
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

export const V41_MASTERY_LABELS_ZH: Readonly<Record<string, string>> = {
  '1A': '元素使·雷暴导流',
  '1B': '元素使·霜烬调相',
  '2A': '死灵术士·亡灵统御',
  '2B': '死灵术士·腐骨凋零',
  '3A': '星界秘术·曜变星热',
  '3B': '星界秘术·星轨阵列',
  '4A': '血誓狂战·赤潮双刃',
  '4B': '血誓狂战·烬誓苦修',
  '4C': '血誓狂战·碎岳重锤',
  '5A': '圣堂骑士·晨曦圣咏',
  '5B': '圣堂骑士·圣垒盾击',
  '6A': '暗影刺客·夜梭机关',
  '6B': '暗影刺客·涅槃武道',
  '7A': '朔风游侠·苍穹猎弓',
  '7B': '朔风游侠·朔风回旋',
  '8A': '荒野德鲁伊·苍林雷暴',
  '8B': '荒野德鲁伊·血月狂爪',
  '8C': '荒野德鲁伊·万兽古契',
};

const HERO_SLOT_LABELS_ZH: Readonly<Record<string, string>> = {
  mainHand: '主手武器',
  offHand: '副手/盾牌',
  helm: '头盔',
  bodyArmor: '胸甲',
  gloves: '手套',
  belt: '腰带',
  boots: '战靴',
  amulet: '护身符项链',
  ringLeft: '左戒',
  ringRight: '右戒',
};

const MERC_SLOT_LABELS_ZH: Readonly<Record<string, string>> = {
  mercWeapon: '随从武器',
  mercHelm: '随从头盔',
  mercArmor: '随从胸甲',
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
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.session as V41LiveSession | undefined) ?? null;
}

function formatItemDisplayLabel(it: EquipmentInstanceV41): string {
  const cat = getEndgameCatalogEntryByIdV41(it.catalogRefId);
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const name = cat ? cat.label : base?.label ?? it.baseId;
  const soc = it.sockets.length > 0
    ? ` [${it.sockets.map((s) => (s.kind === 'empty' ? '空孔' : s.kind === 'rune' ? s.runeId : s.kind === 'gem' ? '宝石' : '宝珠')).join('·')}]`
    : '';
  const rw = it.activeRunewordId ? ' [符语已激活]' : '';
  const cor = it.corrupted ? ' [已瓦尔封死]' : ` (锻造潜能 ${it.remainingFp})`;
  return `${name}${rw}${soc}${cor}`;
}

function renderHeroAndMercLoadoutDom(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const plan = v41.getCompiledBuild();

  const heroBadge = document.getElementById('v41ActiveHeroBadge');
  if (heroBadge) {
    const domLabel = sess.domain === 'expert' ? '专家模式' : '普通模式';
    const masLabel = V41_MASTERY_LABELS_ZH[sess.build.primaryMasteryId] ?? sess.build.primaryMasteryId;
    heroBadge.textContent = `${sess.heroMeta.heroName} · ${domLabel} · ${masLabel} Lv.${sess.build.level}`;
  }

  const w = sess.wallet;
  const runeTotal = Object.values(w.runes).reduce((a, b) => a + b, 0);
  const gemTotal = Object.values(w.gems).reduce((a, b) => a + b, 0);
  const walletText =
    `金币 ${w.gold} · 奥术粉尘 ${w.arcaneDust} · 铁匠碎块 ${w.forgeShards} · 世界石余烬 ${w.worldstoneEmbers}` +
    ` · 符文 ${runeTotal} · 宝石 ${gemTotal} · 宝珠 ${w.jewels.length}`;
  const wLine = document.getElementById('v41WalletSummaryLine');
  if (wLine) wLine.textContent = walletText;
  const wsWBadge = document.getElementById('v41WsWalletQuickBadge');
  if (wsWBadge) wsWBadge.textContent = walletText;

  const remBox = document.getElementById('v41DisabledRemediationBox');
  if (remBox) {
    if (snap.heroWear.disabledSlots.length === 0 && snap.mercWear.disabledSlots.length === 0) {
      remBox.className = 'p-2 rounded bg-[#151D15] border border-emerald-700/50 text-[11px] mono-num text-emerald-300 break-words';
      remBox.textContent = '✓ 全身穿戴与随从装备均满足属性需求，可正常出征。';
    } else {
      const lines = snap.heroWear.disabledSlots.map((s) => {
        const d = snap.heroWear.bySlot[s]!;
        const sLbl = HERO_SLOT_LABELS_ZH[s] ?? s;
        return `[DISABLED_UNMET_REQ] ${sLbl} 属性不足暂时失活：差等级 ${d.missingLevel} / 力量 ${d.missingStats.str} / 敏捷 ${d.missingStats.dex}（补足属性或更换装备后恢复出征）`;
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
      const slotZh = HERO_SLOT_LABELS_ZH[slot] ?? slot;
      if (!it) {
        return `<div class="p-1.5 rounded bg-[#0E0C0A] border border-[#2D251C] text-[#8E806A]">${esc(slotZh)}：未穿戴</div>`;
      }
      const isDis = diag?.status === 'disabled_unmet_req';
      const tone = isDis ? 'border-red-600/70 bg-red-950/30 text-red-200' : 'border-amber-700/50 bg-[#181410] text-amber-100';
      return `<div class="p-1.5 rounded border ${tone} flex flex-wrap items-center justify-between gap-1">
        <span class="min-w-0 break-words"><strong>${esc(slotZh)}</strong> [${isDis ? '需求不足' : '生效中'}]：${esc(formatItemDisplayLabel(it))}</span>
        <button type="button" data-v41-unequip-slot="${esc(slot)}" class="px-1.5 py-0.5 ruin-btn text-[10px]">卸下</button>
      </div>`;
    }).join('');
  }

  const mercProj = projectMercenaryStatsV41({
    mercLevel: sess.build.level, mercEquippedBySlot: sess.mercEquippedBySlot, catalog: FORMAL_CATALOG_V41,
  });
  const mercSum = document.getElementById('v41MercStatsSummary');
  if (mercSum) {
    mercSum.textContent = `DPS ${mercProj.estimatedDps}/s (${mercProj.attackFrames}帧) · 护甲 ${mercProj.liveArmor} · 光环 ${mercProj.allyAuraCount}`;
  }
  const mercGrid = document.getElementById('v41Merc3SlotsGrid');
  if (mercGrid) {
    mercGrid.innerHTML = MERC_EQUIP_SLOTS_V41.map((ms) => {
      const it = sess.mercEquippedBySlot[ms];
      const msZh = MERC_SLOT_LABELS_ZH[ms] ?? ms;
      return `<div class="p-1.5 rounded bg-[#0E0C0A] border border-[#332B21]">
        <div class="text-[#A89A82]">${esc(msZh)}</div>
        <div class="text-teal-200 break-words">${it ? esc(formatItemDisplayLabel(it)) : '未穿戴'}</div>
      </div>`;
    }).join('');
  }

  const usedRelic = sess.relicSatchel.equippedRelics.reduce((a, r) => a + r.size, 0);
  const satchelSum = document.getElementById('v41RelicSatchelSummary');
  if (satchelSum) {
    satchelSum.textContent = `已占格 ${usedRelic} / ${sess.relicSatchel.unlockedCapacity} (满阶上限 ${sess.relicSatchel.capacity})`;
  }
  const relicSel = document.getElementById('selV41RelicCatalog') as HTMLSelectElement | null;
  if (relicSel && relicSel.options.length === 0) {
    relicSel.innerHTML = ALL_RELIC_DEFINITIONS_V41.map(
      (r) => `<option value="${esc(r.relicDefId)}">${esc(r.label)} (占${r.size}格 · 需Lv.${r.reqLevel})</option>`,
    ).join('');
  }
  const relicList = document.getElementById('v41EquippedRelicsList');
  if (relicList) {
    relicList.innerHTML = sess.relicSatchel.equippedRelics.length === 0
      ? '<div class="text-[#8E806A]">尚未佩挂圣物或破免契石</div>'
      : sess.relicSatchel.equippedRelics.map(
          (r) => `<div class="flex items-center justify-between gap-1 p-1 rounded bg-[#0E0C0A] border border-[#2D251C]">
            <span>${esc(r.label)} (占${r.size}格${r.isSunderRelic ? ' · 破除免疫' : ''})</span>
            <button type="button" data-v41-unequip-relic="${esc(r.relicUid)}" class="px-1.5 py-0.5 ruin-btn text-[10px]">取下</button>
          </div>`,
        ).join('');
  }

  const bagList = document.getElementById('v41BagItemsList');
  if (bagList) {
    bagList.innerHTML = sess.inventory.length === 0
      ? '<div class="text-[#8E806A]">扩展行囊为空（可在上方铁匠铺购入空白符语底材或领取新手补给）</div>'
      : sess.inventory.map((it) => {
          const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
          const hSlot = base?.allowedHeroSlots[0] ?? 'mainHand';
          const mSlot = base?.allowedMercSlots?.[0] ?? '';
          const hSlotZh = HERO_SLOT_LABELS_ZH[hSlot] ?? hSlot;
          const mSlotZh = MERC_SLOT_LABELS_ZH[mSlot] ?? mSlot;
          const rarZh = SECTION_OR_RARITY_LABELS_ZH[it.rarity] ?? it.rarity;
          return `<div class="p-2 rounded bg-[#181410] border border-[#3B3125] space-y-1">
            <div class="text-amber-100 font-semibold break-words">${esc(formatItemDisplayLabel(it))}</div>
            <div class="text-[10px] text-[#A89A82]">${esc(rarZh)} · 物品等级 Lv.${it.itemLevel}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5">
              <button type="button" data-v41-equip-hero="${esc(it.itemUid)}" data-v41-slot="${esc(hSlot)}" class="px-2 py-0.5 ruin-btn-ember text-[10px]">装备至${esc(hSlotZh)}</button>
              ${mSlot ? `<button type="button" data-v41-equip-merc="${esc(it.itemUid)}" data-v41-mslot="${esc(mSlot)}" class="px-2 py-0.5 ruin-btn text-[10px] text-teal-200">随从(${esc(mSlotZh)})</button>` : ''}
              <button type="button" data-v41-focus-ws="${esc(it.itemUid)}" class="px-2 py-0.5 ruin-btn text-[10px] text-sky-200">送往祭坛锻造</button>
            </div>
          </div>`;
        }).join('');
  }

  const gateBadge = document.getElementById('v41ExpeditionGateBadge');
  if (gateBadge) {
    gateBadge.textContent = `城镇可保存: ${plan.canSaveInTown ? '是' : '否'} · 出征状态: ${plan.canStartExpedition ? '就绪' : '阻断'}`;
    gateBadge.className = plan.canStartExpedition
      ? 'px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/60 text-emerald-200'
      : 'px-2 py-0.5 rounded bg-red-950/60 border border-red-600/60 text-red-200';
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

function renderWorkshopSelectorsDom(v41: V41LiveSession): void {
  const sess = v41.getSession();
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  if (targetSel) {
    const prev = targetSel.value;
    const allItems: { uid: string; tag: string; it: EquipmentInstanceV41 }[] = [];
    for (const s of HERO_EQUIP_SLOTS_V41) {
      if (sess.equippedBySlot[s]) allItems.push({ uid: sess.equippedBySlot[s]!.itemUid, tag: `已穿戴:${HERO_SLOT_LABELS_ZH[s] ?? s}`, it: sess.equippedBySlot[s]! });
    }
    for (const ms of MERC_EQUIP_SLOTS_V41) {
      if (sess.mercEquippedBySlot[ms]) allItems.push({ uid: sess.mercEquippedBySlot[ms]!.itemUid, tag: MERC_SLOT_LABELS_ZH[ms] ?? ms, it: sess.mercEquippedBySlot[ms]! });
    }
    for (const it of sess.inventory) allItems.push({ uid: it.itemUid, tag: '行囊', it });

    targetSel.innerHTML = allItems.length === 0
      ? '<option value="">暂无可锻造装备</option>'
      : allItems.map((x) => `<option value="${esc(x.uid)}">[${esc(x.tag)}] ${esc(formatItemDisplayLabel(x.it))}</option>`).join('');
    if (prev && allItems.some((x) => x.uid === prev)) targetSel.value = prev;
  }

  const affGemSel = document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null;
  if (affGemSel && affGemSel.options.length === 0) {
    const gemOpts = ALL_24_GEMS_V41.map((g) => `<option value="${esc(g.gemId)}">宝石：${esc(g.label)}</option>`).join('');
    const affOpts = ALL_64_AFFIX_FAMILIES_V41.map((a) => `<option value="${esc(a.affixId)}">词缀：${esc(a.label)}</option>`).join('');
    affGemSel.innerHTML = gemOpts + affOpts;
  }

  const runeJewelSel = document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null;
  if (runeJewelSel) {
    const prev = runeJewelSel.value;
    const runeOpts = ALL_24_RUNES_V41.map((r) => `<option value="${esc(r.runeId)}">符文：${esc(r.label)} (${esc(r.runeId)})</option>`).join('');
    const jewelOpts = sess.wallet.jewels.map((j) => `<option value="jewel:${esc(j.jewelUid)}">宝珠：${esc(j.label)}</option>`).join('');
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
      const domZh = sum.domain === 'expert' ? '专家模式' : '普通模式';
      badge.textContent =
        `${domZh} · 已点亮 ${sum.discoveredCount} / 144 (${sum.completionPct}%)` +
        ` [暗金${sum.uniqueDiscovered}/72 · 套装${sum.setPieceDiscovered}/54 · 特绿${sum.miDiscovered}/18] · 太古满变 ★T0: ${sum.discoveredNaturalT0Count}`;
    }
    const filterSel = document.getElementById('selV41GrailRarityFilter') as HTMLSelectElement | null;
    const rFilter = filterSel?.value || 'all';
    const ownedSet = new Set(sess.grail.discoveredCatalogIds);
    const grailGrid = document.getElementById('v41GrailCatalogGrid');
    if (grailGrid) {
      const list = ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((x) => rFilter === 'all' || x.rarity === rFilter);
      grailGrid.innerHTML = list.slice(0, 36).map((x) => {
        const hit = ownedSet.has(x.catalogId);
        const rarZh = SECTION_OR_RARITY_LABELS_ZH[x.rarity] ?? x.rarity;
        const masZh = x.targetMasteries.map((m) => V41_MASTERY_LABELS_ZH[m] ?? m).join(' / ');
        const diffZh = DIFF_OR_SUBTITLE_ZH[x.minDifficulty] ?? x.minDifficulty;
        return `<div class="p-1.5 rounded border ${hit ? 'border-amber-500 bg-amber-950/30 text-amber-100' : 'border-[#2D251C] bg-[#0E0C0A] text-[#8E806A]'}">
          <div class="font-semibold">${hit ? '★已收录 ' : '○未收录 '}${esc(x.label)}</div>
          <div class="text-[10px]">${esc(rarZh)} · ${esc(masZh)} · ${esc(diffZh)}起掉落</div>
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
  if (cntEl) cntEl.textContent = `共匹配 ${matches.length} 条图鉴`;
  const grid = document.getElementById('v41CodexResultsGrid');
  if (grid) {
    grid.innerHTML = matches.slice(0, 36).map((row) => {
      const secZh = SECTION_OR_RARITY_LABELS_ZH[row.section] ?? row.section;
      const subZh = localizeSubtitle(row.subtitle);
      const basesZh = row.actionBaseKinds.map((b) => ACTION_BASE_LABELS_ZH[b] ?? b).join(' / ');
      const masteriesZh = row.masteryIds.map((m) => V41_MASTERY_LABELS_ZH[m] ?? m).join('、');
      return `<div class="p-2.5 rounded bg-[#181410] border border-[#3B3125] space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1">
          <span class="text-amber-200 font-semibold break-words">${esc(row.title)}</span>
          <span class="px-1.5 py-0.5 rounded bg-[#0E0C0A] border border-[#3B3125] text-[10px] text-[#D8C6A5]">${esc(secZh)}</span>
        </div>
        <div class="text-[11px] text-sky-200/95 break-words">${esc(subZh)}${basesZh ? ` · 适用载体：${esc(basesZh)}` : ''}${masteriesZh ? ` · 推荐流派：${esc(masteriesZh)}` : ''}</div>
        <div class="text-[11px] text-[#B8AA93] leading-relaxed break-words">${esc(row.summaryText)}</div>
      </div>`;
    }).join('');
  }
}

export function renderV41AllPanelsDom(): void {
  if (typeof document === 'undefined') return;
  const v41 = getActiveV41LiveSession();
  if (v41) {
    renderHeroAndMercLoadoutDom(v41);
    renderWorkshopSelectorsDom(v41);
  }
  renderV41GrailAndCodexDom();
}
