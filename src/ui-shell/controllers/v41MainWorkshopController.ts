import { renderEndgameWorkbenchV42 } from './endgameUiV42';
import { getItemWearDiagnosticV41 } from './v41ItemRequirements';
/**
 * PerpetualDusk V4.1 · Single-Source Main Horadric Altar Ten-Craft Workbench (`#view-workshop`)
 * Drives `#workshopSubNav` and `#workshopContentArea` directly against V4.1 `W01..W10` & 36 Runewords.
 */

import { clearSocketsWarning, corruptionWarning } from './workshopCopy';
import {
  ALL_24_GEMS_V41,
  ChronicleRuntime,
  ALL_24_RUNES_V41,
  ALL_36_RUNEWORDS_V41,
  ALL_64_AFFIX_FAMILIES_V41,
  ALL_90_ITEM_BASES_V41,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  Game,
  HERO_EQUIP_SLOTS_V41,
  HERO_SLOT_LABELS_ZH_V41,
  MERC_EQUIP_SLOTS_V41,
  MERC_SLOT_LABELS_ZH_V41,
  projectV41LoadoutToHostGameV4,
  V41_RUNE_UPGRADE_RECIPES,
  type EquipmentInstanceV41,
  type GemColorV41,
  type GemIdV41,
  type IntentV41,
  type RuneIdV41,
  type V41LiveSession,
  type WorkshopCraftSpecV41,
} from '../../core-sim';
import { hasPendingV41SettlementsV4, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { HoradricCeremonyUI } from './ceremonyAndStageUiController';
import { renderAll, renderGambitAndAtlasView, showToast } from './hudAndViewsController';
import { renderOwnedRelicOptionsV41, translateV41ErrorCodeZh } from './v41EquipCompareAndSmartWear';
import { getV41RuneIconUri, renderV41InlineMiniIconHtml } from './v41IconRenderer';
import { syncSelectOptionsPreservingOpenV43 } from './selectDomPreserverV43';
import {
  escHtmlV41,
  formatBaseHandednessTagZhV43,
  formatPayloadLinesZhV41,
  renderFullItemTooltipHtmlV41,
} from './v41ItemFormatterZh';
import { renderV41MainInventoryWorkspace } from './v41MainInventoryController';
import { getActiveV41LiveSession, renderV41AllPanelsDom } from './v41SanctuaryDomRender';
import { WorkshopWorkspace } from './workshopWorkspaceController';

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
  ],
  relic_creation: [
    { mode: 'W07_GEM', label: '宝石 3 合 1' },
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
  W03: 'caster_craft',
  W07_GEM: 'relic_creation',
  W07_RUNE: 'relic_creation',
  W09: 'corrupt',
  W10: 'gamble',
};

const CRAFT_MODE_GUIDES_ZH: Readonly<Record<string, { readonly title: string; readonly costRule: string }>> = {
  W01: { title: '添加或强化词缀', costRule: '消耗锻造潜能、金币、奥术粉尘和 1 个铁匠碎块。下方只列出这件装备可用的词缀。' },
  W02: { title: '重置词缀数值', costRule: '消耗锻造潜能、80 金币和 6 份奥术粉尘。词缀等级不变，数值重新随机，可能变低。' },
  W03: { title: '赫拉迪姆手工橙装铸造', costRule: '消耗 120 金币 + 25 奥术粉尘 + 对应色系完美宝石 + 符文 R09，重铸为最高 22 潜能橙装' },
  W04: { title: '铁匠定向打孔', costRule: '消耗 100 金币 + 2 铁匠碎块，按底材与品质上限确定性开启指定镶孔（无需赌运气）' },
  W05_RUNE: { title: '符文镶嵌与符文之语激活', costRule: '将符文按序填入灰白有孔底材；最后一枚孔填满且匹配符语序列时即刻激活符文之语' },
  W05_GEM: { title: '六色宝石镶嵌', costRule: '将六色四阶宝石嵌入空孔，按兵刃 / 法器 / 圣盾 / 战靴 / 甲饰五类载体赋予常驻增益' },
  W05_JEWEL: { title: '亮金与刻面宝珠镶嵌', costRule: '嵌入变量宝珠或独特彩虹刻面（同穿戴者同元素系唯一）' },
  W06: { title: '清空镶孔', costRule: clearSocketsWarning },
  W07_GEM: { title: '三同阶宝石 3 合 1 升阶', costRule: '消耗 3 颗同色同阶宝石（碎裂→标准→无瑕→完美）100% 确定性升阶' },
  W07_RUNE: { title: '符文向上合成', costRule: '低阶 3 合 1、中阶 3 合 1 + 标准宝石、高阶 2 合 1 + 无瑕宝石 + 奥术粉尘，100% 确定性合成' },
  W08: { title: '装备底材阶梯晋升（普通→扩展→精华）', costRule: '普通→扩展耗 250 金币 + R09 + 完美宝石；扩展→精华耗 600 金币 + R17 + 完美宝石' },
  W09: { title: '瓦尔腐化（不可撤销）', costRule: corruptionWarning },
  W10: { title: '装备拆解与铁匠底材铺', costRule: '拆解装备回收金币与奥术粉尘；或在下方铁匠铺直购灰白符语底材' },
};

let _wsVendorSpec = 'v41_base_15_throw_axe_norm:2';
let _wsTargetSockets = 2;
let _lastRenderedWsTab = '';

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

export function buildMainWorkshopIntentFromDom(v41: V41LiveSession): IntentV41 | null {
  const sess = v41.getSession();
  const itemUid = (document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null)?.value || '';
  const mode = (document.getElementById('selV41WsCraftId') as HTMLSelectElement | null)?.value || 'W01';
  const paramA = (document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null)?.value || '';
  const paramB = (document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null)?.value || 'R01';
  const confirmDisableRisk = Boolean((document.getElementById('chkV41WsConfirmDisableRisk') as HTMLInputElement | null)?.checked);
  const confirmDestroySocketed = Boolean((document.getElementById('chkV41WsConfirmDestroySocketed') as HTMLInputElement | null)?.checked);

  const gemId: GemIdV41 = paramA.startsWith('gem_') ? (paramA as GemIdV41) : 'gem_ruby_g1';
  const gemColor: GemColorV41 = (gemId.split('_')[1] as GemColorV41 | undefined) ?? 'ruby';
  const affixId = /^v4\d_aff_/.test(paramA) ? paramA : 'v41_aff_core_max_life';
  const runeId: RuneIdV41 = paramB.startsWith('R') ? (paramB as RuneIdV41) : 'R01';
  const jewelUid = paramB.startsWith('jewel:') ? paramB.slice('jewel:'.length) : (sess.wallet.jewels[0]?.jewelUid ?? '');

  let craft: WorkshopCraftSpecV41;
  if (mode === 'W01') craft = { craftId: 'W01', itemUid, affixId };
  else if (mode === 'W02') craft = { craftId: 'W02', itemUid };
  else if (mode === 'W03') craft = { craftId: 'W03', itemUid, gemColor };
  else if (mode === 'W04') craft = { craftId: 'W04', itemUid, mode: 'deterministic_target', targetSockets: _wsTargetSockets };
  else if (mode === 'W05_GEM') craft = { craftId: 'W05', itemUid, insert: { kind: 'gem', gemId } };
  else if (mode === 'W05_RUNE') craft = { craftId: 'W05', itemUid, insert: { kind: 'rune', runeId } };
  else if (mode === 'W05_JEWEL') craft = { craftId: 'W05', itemUid, insert: { kind: 'jewel', jewelUid } };
  else if (mode === 'W06') craft = { craftId: 'W06', itemUid };
  else if (mode === 'W07_GEM') craft = { craftId: 'W07', material: { kind: 'gem', gemId } };
  else if (mode === 'W07_RUNE') craft = { craftId: 'W07', material: { kind: 'rune', outputRuneId: runeId === 'R01' ? 'R02' : runeId } };
  else if (mode === 'W08') craft = { craftId: 'W08', itemUid, gemColor };
  else if (mode === 'W09') craft = { craftId: 'W09', itemUid };
  else craft = { craftId: 'W10', itemUids: itemUid ? [itemUid] : [], confirmDestroySocketed };

  return {
    kind: 'workshop_craft_v41',
    expectedRev: sess.rev,
    craft,
    confirmDisableRisk,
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
    subBox.innerHTML = `<div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] space-y-2 text-xs">
      <div data-ws-pandemonium-hdr="1" class="font-bold text-amber-200">${titleText}</div>
      <div class="flex flex-wrap items-center gap-2">
        <select id="selV41WsQuickRelic" class="flex-1 min-w-[200px] px-2 py-1.5 rounded bg-[#0b0907] border border-[#4a3c2a] text-amber-100">${sunderOpts}</select>
        <button id="btnV41WsQuickEquipRelic" type="button" ${canEquip ? '' : 'disabled'} class="px-3 py-1.5 ruin-btn-ember font-bold">佩挂已持有圣物</button>
      </div>
    </div>`;
    const mountedQuickSel = subBox.querySelector('#selV41WsQuickRelic') as HTMLSelectElement | null;
    if (mountedQuickSel) (mountedQuickSel as unknown as { _v43OptsHtml?: string })._v43OptsHtml = sunderOpts;
    return;
  }

  if (mode === 'W05_RUNE' || mode === 'W06') {
    subBox.removeAttribute('data-ws-submode-mounted');
    const rws = base
      ? ALL_36_RUNEWORDS_V41.filter((rw) => rw.allowedCategories.includes(base.category) && base.maxSockets >= rw.sequence.length)
      : ALL_36_RUNEWORDS_V41.slice(0, 12);
    const rwCards = rws
      .map((rw) => {
        const seqBadges = rw.sequence
          .map((rid) => {
            const have = (w.runes[rid] ?? 0) > 0;
            return `<button type="button" data-v41-pick-rune="${rid}" class="px-1.5 py-0.5 rounded text-[10px] border inline-flex items-center gap-1 ${have ? 'bg-amber-950/70 border-amber-500/70 text-amber-200 font-bold' : 'bg-stone-900 border-stone-700 text-stone-400'}">${renderV41InlineMiniIconHtml(getV41RuneIconUri(rid), 'w-3.5 h-3.5')}${rid}(×${w.runes[rid] ?? 0})</button>`;
          })
          .join('<span class="text-stone-500 mx-0.5">→</span>');
        const sampleLines = formatPayloadLinesZhV41(rw.buildPayload((rw.rollableRange.min + rw.rollableRange.max) / 2)).slice(0, 3).join(' · ');
        return `<div class="p-2 rounded bg-[#14100d] border border-[#3a2f22] space-y-1 text-xs">
          <div class="flex items-center justify-between gap-1">
            <span class="font-bold text-amber-300">符语【${escHtmlV41(rw.label)}】(${rw.sequence.length}孔 · 需Lv.${rw.reqLevel})</span>
          </div>
          <div class="flex flex-wrap items-center gap-0.5">${seqBadges}</div>
          <div class="text-[11px] text-[#cbb894]">${escHtmlV41(sampleLines)}</div>
        </div>`;
      })
      .join('');
    subBox.innerHTML = `<div class="space-y-2">
      <div class="text-xs font-bold text-amber-200">${base ? `适配【${escHtmlV41(base.label)}】(最大 ${base.maxSockets} 孔) 的符文之语配方 (${rws.length} 条 · 点击符文号可直接选入镶嵌栏)` : '精选 36 条全载体符文之语配方（选中目标底材后自动过滤适配配方）'}</div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${rwCards}</div>
    </div>`;
    return;
  }

  if (mode === 'W04') {
    subBox.removeAttribute('data-ws-submode-mounted');
    const maxS = base ? base.maxSockets : 4;
    const btns = [1, 2, 3, 4]
      .filter((n) => n <= Math.max(1, maxS))
      .map((n) => `<button type="button" data-v41-ws-soc-cnt="${n}" class="px-3 py-1 rounded text-xs ${_wsTargetSockets === n ? 'ruin-btn-ember font-bold' : 'ruin-btn'}">定向开启 ${n} 孔</button>`)
      .join('');
    subBox.innerHTML = `<div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="text-[#d6c4a5]">目标孔数选择（灰白底材上限 ${maxS} 孔，暗金/绿套上限 2 孔，亮金/橙装上限 3 孔）：</span>
      <div class="flex items-center gap-1.5">${btns}</div>
    </div>`;
    return;
  }

  if ((mode === 'W10' || Game.workshopTab === 'gamble') && Game.activeTab !== 'inventory') {
    const invCur = document.getElementById('invCurrenciesDetailBox');
    if (invCur && invCur.getAttribute('data-v41-currencies-mounted') === '1') {
      invCur.setAttribute('data-v41-currencies-mounted', '0');
      invCur.innerHTML = '';
    }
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
    const existingVendorSel = subBox.querySelector('#selV41VendorBase') as HTMLSelectElement | null;
    if (subBox.getAttribute('data-ws-submode-mounted') === 'W10' && existingVendorSel) {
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
    subBox.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5 text-xs">
      <div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22] space-y-2">
        <div class="font-bold text-amber-200">⚒ 铁匠铺 90 底材直购（购入后自动选为祭坛目标装备）</div>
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
    const mountedSel = subBox.querySelector('#selV41VendorBase') as HTMLSelectElement | null;
    if (mountedSel) {
      (mountedSel as unknown as { _v43OptsHtml?: string })._v43OptsHtml = vendorOpts;
      if (_wsVendorSpec && Array.from(mountedSel.options).some((o) => o.value === _wsVendorSpec)) {
        mountedSel.value = _wsVendorSpec;
      }
    }
    return;
  }

  subBox.removeAttribute('data-ws-submode-mounted');
  subBox.innerHTML = '';
}

export function renderV41QuotePreviewDom(v41Opt?: V41LiveSession | null): void {
  const v41 = v41Opt ?? getActiveV41LiveSession();
  const box = document.getElementById('v41WsPreviewDiffBox');
  if (!v41 || !box) return;
  const intent = buildMainWorkshopIntentFromDom(v41);
  if (!intent) return;
  const before = v41.getCompiledLoadout();
  const dry = v41.dryRunIntent(intent);
  if (!dry.ok) {
    box.innerHTML = dry.requiresRiskConfirmation
      ? `⚠ 风险提示：升阶后槽位「${escHtmlV41(dry.newlyDisabledSlots?.map((s) => HERO_SLOT_LABELS_ZH_V41[s] ?? s).join('、') ?? '')}」将因属性不足暂时失活，勾选「允许升阶后暂时超出当前角色属性需求」后即可继续。<span class="hidden">${escHtmlV41(dry.riskCode ?? '')}</span>`
      : `⚠ 当前无法执行：${escHtmlV41(translateV41ErrorCodeZh(dry.errorCode))}（零消耗，未改动原装备）。<span class="hidden">${escHtmlV41(dry.errorCode ?? '')}</span>`;
    return;
  }
  const after = dry.compiledLoadout;
  const bW = v41.getSession().wallet;
  const aW = dry.candidateSession?.wallet ?? bW;
  const costParts: string[] = [];
  if (bW.gold !== aW.gold) costParts.push(`金币 ${aW.gold - bW.gold >= 0 ? '+' : ''}${aW.gold - bW.gold}`);
  if (bW.arcaneDust !== aW.arcaneDust) costParts.push(`粉尘 ${aW.arcaneDust - bW.arcaneDust >= 0 ? '+' : ''}${aW.arcaneDust - bW.arcaneDust}`);
  if (bW.forgeShards !== aW.forgeShards) costParts.push(`碎块 ${aW.forgeShards - bW.forgeShards}`);
  if (bW.worldstoneEmbers !== aW.worldstoneEmbers) costParts.push(`余烬 ${aW.worldstoneEmbers - bW.worldstoneEmbers}`);

  box.textContent =
    `[预演通过 · 零消耗报价${costParts.length ? ' (' + costParts.join(' / ') + ')' : ''}]` +
    ` 生命 ${before.maxLife}→${after.maxLife} · 法力 ${before.maxMana}→${after.maxMana}` +
    ` · 主手物理 ${Math.round(before.mainHandCarrier?.effectivePhys ?? 0)}→${Math.round(after.mainHandCarrier?.effectivePhys ?? 0)}` +
    ` · 护甲 ${before.liveArmor}→${after.liveArmor}` +
    ` · 生效装备 ${before.heroWear.activeSlots.length}→${after.heroWear.activeSlots.length} 件 · ${dry.canStartExpedition ? '可以出征' : '暂时无法出征，请检查装备要求'}`;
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
      ` · 符文 ${runeTot} · 宝石 ${gemTot} · 宝珠 ${w.jewels.length}`;
  }

  const allItems = collectAllCraftableItems(v41);
  const targetSel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
  const g = globalThis as Record<string, any>;
  const focusedUid = g.PerpetualDuskV41?.focusedWorkshopItemUid || '';
  if (targetSel) {
    const prev = focusedUid || targetSel.value;
    const nextTargetOpts =
      allItems.length === 0
        ? '<option value="">暂无可锻造装备（可切至「拆解与底材铺」直接购买灰白底材）</option>'
        : allItems
            .map((x) => `<option value="${escHtmlV41(x.uid)}">[${escHtmlV41(x.tag)}] ${escHtmlV41(formatEquipmentDisplayNameV41(x.it, FORMAL_CATALOG_V41))}</option>`)
            .join('');
    syncSelectOptionsPreservingOpenV43(targetSel, nextTargetOpts, prev, Boolean(focusedUid));
    if (focusedUid && allItems.some((x) => x.uid === focusedUid)) {
      if (g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = '';
    }
  }

  const selectedUid = targetSel?.value || '';
  const selectedItem = allItems.find((x) => x.uid === selectedUid)?.it ?? null;
  const selectedBase = selectedItem ? FORMAL_CATALOG_V41.getBaseById(selectedItem.baseId) : null;

  const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
  let curTab = Game.workshopTab || 'runeword';
  let mode = craftSel?.value || NAV_TAB_TO_DEFAULT_CRAFT[curTab] || 'W05_RUNE';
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
      subModeBar.innerHTML = tabSubModes
        .map(
          (sm) => `<button type="button" role="tab" aria-selected="${sm.mode === mode ? 'true' : 'false'}" data-ws-submode="${sm.mode}" data-ws-seg-active="${sm.mode === mode ? '1' : '0'}" class="pd-ws-seg-btn">${escHtmlV41(sm.label)}</button>`,
        )
        .join('');
    } else {
      subModeBar.classList.add('hidden');
      subModeBar.innerHTML = '';
    }
  }

  const needTargetItem = mode !== 'W07_GEM' && mode !== 'W07_RUNE';
  const needAffixOrGem = mode === 'W01' || mode === 'W03' || mode === 'W05_GEM' || mode === 'W07_GEM' || mode === 'W08';
  const needRuneOrJewel = mode === 'W05_RUNE' || mode === 'W05_JEWEL' || mode === 'W07_RUNE';
  document.getElementById('wsParamWrapTargetItem')?.classList.toggle('hidden', !needTargetItem);
  document.getElementById('wsParamWrapAffixOrGem')?.classList.toggle('hidden', !needAffixOrGem);
  document.getElementById('wsParamWrapRuneOrJewel')?.classList.toggle('hidden', !needRuneOrJewel);
  document.getElementById('wsRiskWrapDisable')?.classList.toggle('hidden', mode !== 'W08');
  document.getElementById('wsRiskWrapDestroySocketed')?.classList.toggle('hidden', mode !== 'W10');
  const lblA = document.getElementById('lblV41WsAffixOrGemParam');
  if (lblA) lblA.textContent = mode === 'W01' ? '选择要附加或升阶的适配词缀' : mode === 'W03' || mode === 'W08' ? '选择完美宝石色系' : '选择六色宝石';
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
      nextAffGemOpts =
        compatAffixes.length === 0
          ? '<option value="">当前底材无可用词缀</option>'
          : compatAffixes
              .map((a) => `<option value="${escHtmlV41(a.affixId)}">${escHtmlV41(a.label)}（${a.goldCraftCost}金币 / ${a.dustCraftCost}粉尘）</option>`)
              .join('');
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
    if (mode === 'W05_JEWEL') {
      nextRuneJewelOpts =
        w.jewels.length === 0
          ? '<option value="">当前尚未持有可镶嵌宝珠</option>'
          : w.jewels
              .map((j) => `<option value="jewel:${escHtmlV41(j.jewelUid)}">${escHtmlV41(j.label)}</option>`)
              .join('');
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
    syncSelectOptionsPreservingOpenV43(runeJewelSel, nextRuneJewelOpts, prev);
  }

  const cardBox = document.getElementById('v41WsSelectedItemCard');
  if (cardBox) {
    cardBox.innerHTML = selectedItem
      ? renderFullItemTooltipHtmlV41(selectedItem, v41.getCompiledLoadout().activeSetCounts, getItemWearDiagnosticV41(v41, selectedItem))
      : '<div class="py-4 text-center text-xs text-[#9c8d78]">当前未选中目标装备。若需进行宝石或符文合成（W07），可直接选择工艺与材料执行。</div>';
  }

  renderDynamicSubBench(v41, selectedItem, mode);
  return true;
}

export function bindV41MainWorkshopEvents(): void {
  if (typeof document === 'undefined') return;
  const sec = document.getElementById('view-workshop');
  if (!sec || (sec as any)._v41MainWsBound) return;
  (sec as any)._v41MainWsBound = true;

  sec.addEventListener(
    'click',
    async (ev) => {
      const v41 = getActiveV41LiveSession();
      if (!v41) return;
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const catBtn = target.closest('[data-ws-cat]') as HTMLElement | null;
      if (catBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const cid = catBtn.getAttribute('data-ws-cat') || 'forge';
        const grp = document.getElementById(`wsNavGroup_${cid}`);
        const firstVisBtn = grp ? Array.from(grp.querySelectorAll<HTMLElement>('[data-ws]')).find((b) => !b.classList.contains('hidden')) : null;
        const firstTab = firstVisBtn?.getAttribute('data-ws') || (cid === 'ritual' ? 'corrupt' : cid === 'trade' ? 'gamble' : cid === 'endgame' ? 'pandemonium' : 'runeword');
        Game.workshopTab = firstTab;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (craftSel && NAV_TAB_TO_DEFAULT_CRAFT[firstTab]) craftSel.value = NAV_TAB_TO_DEFAULT_CRAFT[firstTab];
        renderV41MainWorkshopBench(v41);
        return;
      }

      const tabBtn = target.closest('[data-ws]') as HTMLElement | null;
      if (tabBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const ws = tabBtn.getAttribute('data-ws') || 'runeword';
        Game.workshopTab = ws;
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (craftSel && NAV_TAB_TO_DEFAULT_CRAFT[ws]) craftSel.value = NAV_TAB_TO_DEFAULT_CRAFT[ws];
        renderV41MainWorkshopBench(v41);
        return;
      }

      const subModeBtn = target.closest('[data-ws-submode]') as HTMLElement | null;
      if (subModeBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        const nextMode = subModeBtn.getAttribute('data-ws-submode') || 'W05_RUNE';
        const craftSel = document.getElementById('selV41WsCraftId') as HTMLSelectElement | null;
        if (craftSel) craftSel.value = nextMode;
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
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
        renderV41QuotePreviewDom(v41);
        return;
      }

      const socCntBtn = target.closest('[data-v41-ws-soc-cnt]') as HTMLElement | null;
      if (socCntBtn) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        _wsTargetSockets = Math.max(1, Math.min(4, Number(socCntBtn.getAttribute('data-v41-ws-soc-cnt')) || 2));
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
        return;
      }

      if (target.closest('#btnV41BuyVendorBase')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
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
          const g = globalThis as Record<string, any>;
          if (newest && g.PerpetualDuskV41) g.PerpetualDuskV41.focusedWorkshopItemUid = newest.itemUid;
          showToast('已购入灰白底材并载入祭坛目标槽！', 'gold');
        } else {
          showToast(`底材购买失败: ${res.errorCode}`, 'warn');
        }
        projectV41LoadoutToHostGameV4(v41);
        renderV41MainInventoryWorkspace(v41);
        renderV41MainWorkshopBench(v41);
        renderV41AllPanelsDom();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }

      if (target.closest('#btnV41WsBatchSalvageUnlocked')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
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
        projectV41LoadoutToHostGameV4(v41);
        renderV41MainInventoryWorkspace(v41);
        renderV41MainWorkshopBench(v41);
        renderV41AllPanelsDom();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }

      if (target.closest('#btnV41WsQuickEquipRelic')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
        const sess = v41.getSession();
        const relicUid = (document.getElementById('selV41WsQuickRelic') as HTMLSelectElement | null)?.value ?? '';
        const res = await v41.commitIntent({ kind: 'equip_relic', expectedRev: sess.rev, relicUid });
        showToast(res.ok ? '已佩挂至圣物匣！' : translateV41ErrorCodeZh(res.errorCode), res.ok ? 'gold' : 'warn');
        projectV41LoadoutToHostGameV4(v41);
        renderV41MainInventoryWorkspace(v41);
        renderV41MainWorkshopBench(v41);
        renderV41AllPanelsDom();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
        return;
      }

      if (target.closest('#btnV41WsPreviewQuote')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        renderV41QuotePreviewDom(v41);
        return;
      }

      if (target.closest('#btnV41WsCommitCraft')) {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
        const selectedUidBefore = (document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null)?.value || '';
        const prevItem = collectAllCraftableItems(v41).find((x) => x.uid === selectedUidBefore)?.it ?? null;
        const intent = buildMainWorkshopIntentFromDom(v41);
        const banner = document.getElementById('v41WsCommitResultBanner');
        if (!intent) return;
        const res = await v41.commitIntent(intent);
        if (banner) {
          banner.innerHTML = res.ok
            ? `✓ 锻造完成，装备与背包已即时生效并自动保存。`
            : `⚠ 锻造未执行：${escHtmlV41(translateV41ErrorCodeZh(res.errorCode))}（原装备与材料未发生任何变动）。<span class="hidden">${escHtmlV41(res.errorCode ?? '')}</span>`;
        }
        if (res.ok && selectedUidBefore && intent.kind === 'workshop_craft_v41') {
          const afterItem = collectAllCraftableItems(v41).find((x) => x.uid === selectedUidBefore)?.it ?? null;
          if (afterItem && afterItem.activeRunewordId && afterItem.activeRunewordId !== prevItem?.activeRunewordId) {
            const rw = ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === afterItem.activeRunewordId);
            HoradricCeremonyUI.triggerForgeCeremony?.({
              kind: 'runeword',
              title: formatEquipmentDisplayNameV41(afterItem, FORMAL_CATALOG_V41),
              subtitle: '36 符文之语星轨序列共鸣激活',
              runes: [...(rw?.sequence ?? [])],
              itemUid: afterItem.itemUid,
            });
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
        projectV41LoadoutToHostGameV4(v41);
        renderV41MainInventoryWorkspace(v41);
        renderV41MainWorkshopBench(v41);
        renderV41AllPanelsDom();
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) renderAll();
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
        renderV41MainWorkshopBench(v41);
        renderV41QuotePreviewDom(v41);
      } else if (t.id === 'selV41WsAffixOrGemParam' || t.id === 'selV41WsRuneOrJewelParam' || t.id === 'chkV41WsConfirmDisableRisk' || t.id === 'chkV41WsConfirmDestroySocketed') {
        ev.stopImmediatePropagation?.(); ev.stopPropagation?.();
        renderV41QuotePreviewDom(v41);
      } else if (t.id === 'selV41VendorBase') {
        _wsVendorSpec = (t as HTMLSelectElement).value;
      }
    },
    true,
  );
}
