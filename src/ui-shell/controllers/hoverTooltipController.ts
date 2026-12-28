import { getItemWearDiagnosticV41 } from './v41ItemRequirements';
/**
 * Global Diablo II Floating Detail Hover Tooltip (`src/ui-shell/controllers/hoverTooltipController.ts`)
 * Renders viewport-clamped floating item/relic/charm/jewel/rune/runeword detail cards across:
 *   - [Alt+5] 圣杯图鉴 (`[data-grail-tip]`: Uniques, MIs, WT3 Pinnacle Relics, Set Items, Runewords, Runes)
 *   - [I] 行囊与大箱子 (`[data-select-uid]`, `[data-hover-charm]`, `[data-hover-jewel]`, `[data-hover-rune]`)
 *   - [G] 赫拉迪姆工坊宿主/祭品列表 (`[data-ws-host]`, `[data-ws-donor]`) & 战利品光柱 (`[data-beam-inspect]`)
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, SET_FAMILIES,
  HORADRIC_JEWELS, JEWEL_MAP, MASTERY_DEFS, formatStatLine, formatStatRangeLine,
  getUniqueGrailRarityTier, getSetGrailRarityTier, calcRunewordEquipLevelInfo, isOriginalRuneword,
  matchesRunewordBase, formatRunewordAllowedBasesLabel
} from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import {
  checkCanEquipToTarget, isItemIndestructible, getUsedSocketCount,
  formatAllowedClassesLabel, getItemAllowedClasses, findItemAnywhere,
  getAllOwnedItems, getActiveDoctrineCode, Stage6Runtime, ChronicleRuntime,
  resolveRunewordModifierRange, resolveRunewordEquipStatus
} from '../../core-sim';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import {
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  getFormalRuneByIdV41,
  HERO_EQUIP_SLOTS_V41,
  HERO_SLOT_LABELS_ZH_V41,
  MERC_EQUIP_SLOTS_V41,
  MERC_SLOT_LABELS_ZH_V41,
} from '../../core-sim';
import { qualityCssClass, renderSetInspectorBlock } from './hudAndViewsController';
import { findOwnedEquipmentFastV43, renderEquippedComparisonHtmlV41 } from './v41EquipCompareAndSmartWear';
import { escHtmlV41, formatPayloadLinesZhV41, renderFullItemTooltipHtmlV41 } from './v41ItemFormatterZh';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';

const SUBTYPE_LABELS: Record<string, string> = {
  body_armor: '胸甲',
  armor: '胸甲',
  shield: '盾牌/副手护盾',
  helm: '头盔',
  circlet: '头环/权冠',
  polearm: '长柄战戟',
  spear: '长矛/战枪',
  sword: '刀剑',
  mace: '钉锤/连枷',
  orb: '法师法球/法杖',
  staff: '双手法杖',
  wand: '死灵骨杖',
  bow: '弓箭',
  crossbow: '重弩/手弩',
  xbow: '重弩/手弩',
  claw: '刺客腕爪',
  javelin: '亚马逊标枪',
  quiver: '猎鹰箭袋',
  totem: '祭祀骨颅/图腾',
  astrolabe: '秘术星盘/构装核',
  weapon: '任意近战/远程武器',
  melee_weapon: '近战武器',
  missile_weapon: '远程弓弩',
};

const SLOT_LABELS: Record<string, string> = {
  weapon: '主手兵刃',
  shield: '副手护具',
  alt_weapon: '副套主手(II)',
  alt_shield: '副套副手(II)',
  helm: '头部防具',
  armor: '躯干胸甲',
  belt_eq: '腰带',
  gloves: '手套',
  boots: '战靴',
  amulet: '项链',
  ring: '戒指',
  ring_2: '右戒',
  merc_weapon: '随从主武',
  merc_helm: '随从头盔',
  merc_armor: '随从胸甲',
};

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatVariableTupleLine(tuple: any[], mockItem?: any): string {
  if (!Array.isArray(tuple) || tuple.length < 2) return '';
  const stat = String(tuple[0]);
  const v1 = Number(tuple[1] ?? 0);
  const v2 = Number(tuple.length >= 3 ? tuple[2] : tuple[1]);
  const lo = Math.min(v1, v2);
  const hi = Math.max(v1, v2);
  if (lo === hi) {
    return `<div class="q-magic">${escapeHtml(formatStatLine(stat, lo, mockItem))}</div>`;
  }
  const rangeLine = formatStatRangeLine(stat, lo, hi, mockItem);
  return `<div class="q-magic">${escapeHtml(rangeLine)} <span class="text-amber-300/90 text-[10px]">[随机变量]</span></div>`;
}

function formatRuneEffPairs(rawEff: any): string {
  if (!rawEff || !Array.isArray(rawEff) || rawEff.length === 0) return '无属性';
  const pairs = Array.isArray(rawEff[0]) ? rawEff : [rawEff];
  return pairs
    .map((p: any) => (Array.isArray(p) && p.length >= 2 ? escapeHtml(formatStatLine(String(p[0]), Number(p[1]))) : ''))
    .filter(Boolean)
    .join(' · ');
}

function renderIconBadge(iconUri: string, borderCls: string): string {
  if (!iconUri) return '';
  const isPixel = typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
  return `<div class="w-11 h-11 rounded-lg bg-black/85 border ${borderCls} flex items-center justify-center shrink-0"><img src="${iconUri}" alt="" class="w-9 h-9 object-contain" style="${isPixel ? 'image-rendering:pixelated;' : ''}" /></div>`;
}

function renderBaseSpecLines(base: any, qlvl?: number): string {
  if (!base) return '';
  const lines: string[] = [];
  if (Array.isArray(base.baseDef)) {
    lines.push(`<div class="text-stone-300">基础防御: <span class="text-white font-semibold">${base.baseDef[0]}~${base.baseDef[1]}</span>${base.maxSoc ? ` · 最大 ${base.maxSoc} 孔` : ''}</div>`);
  }
  if (Array.isArray(base.baseDmg)) {
    lines.push(`<div class="text-stone-300">基础白字伤害: <span class="text-white font-semibold">${base.baseDmg[0]} - ${base.baseDmg[1]}</span>${base.twoHanded ? ' <span class="text-amber-300">[双手]</span>' : ''}${base.maxSoc ? ` · 最大 ${base.maxSoc} 孔` : ''}</div>`);
  } else if (!Array.isArray(base.baseDef) && base.maxSoc) {
    lines.push(`<div class="text-stone-400">最大孔数: ${base.maxSoc} 孔</div>`);
  }
  const reqCls = base.allowedClasses && Array.isArray(base.allowedClasses)
    ? ` · 限 ${formatAllowedClassesLabel(base.allowedClasses, true)}`
    : '';
  const slotName = SLOT_LABELS[base.slot] || base.slot || '装备';
  lines.push(`<div class="text-[11px] text-stone-400">${escapeHtml(base.name)} (${slotName})${qlvl ? ` · qlvl ${qlvl}` : ''}${escapeHtml(reqCls)}</div>`);
  return lines.join('');
}

function buildOwnedCopiesFooterHtml(predicate: (it: any) => boolean): string {
  const matches = getAllOwnedItems().filter(x => x && x.item && predicate(x.item));
  if (matches.length === 0) {
    return `<div class="mt-2 pt-1.5 border-t border-stone-800/90 text-[10px] text-stone-500">当前分区账本库存：暂未持有实体（历史点亮永久保留圣杯加成）</div>`;
  }
  const locs = Array.from(new Set(matches.map(x => x.tag))).slice(0, 3).join(' / ');
  return `<div class="mt-2 pt-1.5 border-t border-stone-800/90 text-[10px] text-emerald-300 mono-num">★ 当前持有 ${matches.length} 件 (${escapeHtml(locs)})</div>`;
}

function buildRuneTooltipHtml(runeId: string): string {
  const v41Rune = getFormalRuneByIdV41(runeId as any);
  if (v41Rune) {
    const v41 = getActiveV41LiveSession();
    const owned = v41 ? (v41.getSession().wallet.runes[v41Rune.runeId] ?? 0) : 0;
    const runeIconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(v41Rune, 'rune') : '';
    return `<div class="space-y-1.5 text-xs mono-num text-left">
      <div class="flex items-center gap-2.5">
        ${renderIconBadge(runeIconUri, v41Rune.tierBand === 'high' ? 'border-amber-500/80 shadow-[0_0_12px_rgba(245,158,11,0.28)]' : v41Rune.tierBand === 'mid' ? 'border-sky-500/75' : 'border-stone-600')}
        <div>
          <div class="font-bold text-sm text-amber-300">${escHtmlV41(v41Rune.label)} <span class="text-[11px] text-emerald-300">(库存 ×${owned})</span></div>
          <div class="text-[11px] text-stone-400">镶嵌等级门槛：需 Lv.${v41Rune.reqLevel}</div>
        </div>
      </div>
      <div class="pt-1 border-t border-stone-800 space-y-0.5 text-[11px]">
        <div class="text-amber-100">⚔ 兵刃镶嵌：${escHtmlV41(formatPayloadLinesZhV41(v41Rune.byHost.W_weapon).join(' · '))}</div>
        <div class="text-sky-200">✦ 法器镶嵌：${escHtmlV41(formatPayloadLinesZhV41(v41Rune.byHost.S_caster).join(' · '))}</div>
        <div class="text-stone-200">🛡 防具/首饰：${escHtmlV41(formatPayloadLinesZhV41(v41Rune.byHost.A_armor_jewelry).join(' · '))}</div>
      </div>
    </div>`;
  }
  const r = RUNE_MAP[runeId];
  if (!r) return '';
  const cnt = (Game.drawer && Game.drawer.runes && Game.drawer.runes[r.id]) || 0;
  const collected = Boolean(Game.grail && Game.grail.runes && Game.grail.runes.has(r.id));
  const idx = RUNES.findIndex(x => x.id === r.id);
  const nextRune = idx >= 0 ? RUNES[idx + 1] : null;
  const need = r.order >= 21 ? 2 : 3;
  const reqLvl = Math.min(85, Math.max(11, 9 + r.order * 2));
  const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(r, 'rune') : '';
  const compatRws = RUNEWORDS.filter(rw => Array.isArray(rw.seq) && rw.seq.includes(r.id));
  const dropWhere = r.order <= 12
    ? '普通/噩梦/地狱全境 & 遗忘高塔女伯爵'
    : (r.order <= 20 ? '噩梦/地狱女伯爵、地狱灵魂熔炉或 3合1 升阶' : '地狱 85 裂隙 / 秘密母牛关 / 恐怖地带或 2合1 升阶');

  return `
    <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
      ${renderIconBadge(iconUri, r.order >= 20 ? 'border-amber-500/80 shadow-[0_0_12px_rgba(245,158,11,0.25)]' : 'border-stone-700')}
      <div class="min-w-0 flex-1">
        <div class="gothic-title text-sm font-bold q-rune">${escapeHtml(r.name)}</div>
        <div class="text-[11px] text-stone-400 mono-num">第 ${r.order}# 号太古符文 · 镶嵌需 Lv.${reqLvl} · 库存 <span class="text-amber-200 font-bold">×${cnt}</span></div>
        <div class="text-[10px] ${collected ? 'text-emerald-300' : 'text-stone-500'}">${collected ? '★ 圣杯图鉴已点亮' : '🔒 圣杯图鉴待收集'}</div>
      </div>
    </div>
    <div class="text-left space-y-1 mono-num text-[11px] my-2">
      <div><span class="text-stone-400">镶入武器：</span><span class="q-magic">${formatRuneEffPairs(r.eff?.weapon)}</span></div>
      <div><span class="text-stone-400">镶入头/甲：</span><span class="q-magic">${formatRuneEffPairs(r.eff?.armor)}</span></div>
      <div><span class="text-stone-400">镶入盾/副手：</span><span class="q-magic">${formatRuneEffPairs(r.eff?.shield)}</span></div>
    </div>
    <div class="text-left text-[10px] space-y-1 border-t border-stone-800 pt-1.5 mono-num">
      <div class="text-amber-200/90">方块升阶：${nextRune ? `${need} 枚合成 → <span class="q-rune font-bold">${escapeHtml(nextRune.name)}</span> (当前 ${cnt}/${need})` : '★ 已达 33# 萨德 (Zod) 最高阶不灭神符'}</div>
      ${compatRws.length > 0 ? `<div class="text-stone-300">可构筑符语 (${compatRws.length})：<span class="q-crafted">${compatRws.slice(0, 6).map(rw => escapeHtml(rw.name.split(' ')[0])).join(' · ')}${compatRws.length > 6 ? ` 等${compatRws.length}种` : ''}</span></div>` : ''}
      <div class="text-stone-400">掉落途径：${dropWhere}</div>
    </div>
  `;
}

function buildGrailTooltipHtml(tipKey: string): string {
  const sep = tipKey.indexOf(':');
  if (sep <= 0) return '';
  const kind = tipKey.slice(0, sep);
  const id = tipKey.slice(sep + 1);

  if (kind === 'rune') {
    return buildRuneTooltipHtml(id);
  }

  if (kind === 'uniq') {
    const u: any = UNIQUES.find(x => x.id === id);
    if (!u) return '';
    const base: any = BASES[u.baseId];
    const mockItem = { quality: 'unique', uniqueId: u.id, baseId: u.baseId, identified: true };
    const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(mockItem, base?.slot || '') : '';
    const collected = Boolean(Game.grail && Game.grail.uniques && Game.grail.uniques.has(u.id));
    const ql = u.qlvl || base?.qlvl || 30;
    const reqLvl = Math.max(1, Math.min(88, Math.round(ql * 0.82)));
    const rTier = getUniqueGrailRarityTier(u);
    const actBossNames: Record<number, string> = {
      1: '第1幕魔神·安达利尔',
      2: '第2幕魔神·督瑞尔',
      3: '第3幕魔神·墨菲斯托',
      4: '第4幕魔神·恐惧魔君',
      5: '第5幕魔神·巴尔',
    };
    const catBadge = u.isWt3PinnacleRelic
      ? '💀 绝望深渊III (WT3) 巅峰限定圣物'
      : u.isMonsterInfrequent
        ? `☣ 魔神专属特绿 (MI · ${actBossNames[u.miBossAct || 1] || '守关魔神'})`
        : `${rTier.badge} 传世暗金圣物`;
    const titleCls = u.isWt3PinnacleRelic ? 'text-cyan-300' : (u.isMonsterInfrequent ? 'text-lime-300' : (rTier.tier === 'T0' ? 'text-amber-300' : 'q-unique'));
    const sourceLine = u.isWt3PinnacleRelic
      ? '地狱【绝望深渊 III (WT3)】讨伐 Lv.115 堕天死神·马萨伊尔专属掉落（终局限定圣物）'
      : u.isMonsterInfrequent
        ? `定点讨伐 ${actBossNames[u.miBossAct || 1] || '守关魔神'} 专属掉落`
        : `怪物等级 mLvl ≥ ${Math.max(1, ql - 4)}（${rTier.tier === 'T0' ? '地狱 85+ 高危区 / 恐怖地带' : rTier.tier === 'T1' ? '地狱精英与魔神' : '噩梦/地狱首领与精英'}）`;
    const modLines = (u.mods || []).map((t: any[]) => formatVariableTupleLine(t, mockItem)).join('');

    return `
      <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
        ${renderIconBadge(iconUri, 'border-amber-500/80 shadow-[0_0_12px_rgba(217,119,6,0.28)]')}
        <div class="min-w-0 flex-1">
          <div class="gothic-title text-sm font-bold ${titleCls}">${escapeHtml(u.name)}</div>
          <div class="text-[10px] text-amber-200/90">${escapeHtml(catBadge)}</div>
          <div class="text-[10px] ${collected ? 'text-emerald-300' : 'text-stone-500'}">${collected ? '★ 圣杯图鉴已点亮' : '🔒 圣杯图鉴待收集'} · 预估需 Lv.${reqLvl}${u.fixedSockets ? ` · 固定 ${u.fixedSockets} 孔` : ''}</div>
        </div>
      </div>
      <div class="space-y-0.5 text-[11px] mono-num my-1.5">
        ${renderBaseSpecLines(base, ql)}
      </div>
      <div class="d2-affix-list space-y-0.5 mono-num border-t border-stone-800 pt-1.5 text-[11px]">
        ${modLines || '<div class="text-stone-500">特殊机制暗金圣物</div>'}
      </div>
      <div class="mt-2 pt-1.5 border-t border-stone-800/90 text-[10px] text-amber-300/85 text-left">${escapeHtml(sourceLine)}</div>
      ${buildOwnedCopiesFooterHtml(it => it.uniqueId === u.id)}
    `;
  }

  if (kind === 'set') {
    const si: any = SET_ITEMS.find(x => x.id === id);
    if (!si) return '';
    const base: any = BASES[si.baseId];
    const fam: any = SET_FAMILIES[si.setId];
    const mockItem = { quality: 'set', setItemId: si.id, setId: si.setId, baseId: si.baseId, identified: true };
    const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(mockItem, base?.slot || '') : '';
    const collected = Boolean(Game.grail && Game.grail.sets && Game.grail.sets.has(si.id));
    const ql = si.qlvl || base?.qlvl || 50;
    const sTier = getSetGrailRarityTier(si);
    const modLines = (si.mods || []).map((t: any[]) => formatVariableTupleLine(t, mockItem)).join('');
    const partialLines = Array.isArray(si.partialMods) && si.partialMods.length > 0
      ? si.partialMods.map((pm: any) => `<div class="q-set font-semibold">(${pm.minPieces}件绿字) ${escapeHtml(pm.label)}</div>`).join('')
      : '';
    const famItems = SET_ITEMS.filter(x => x.setId === si.setId);
    const curDoc = typeof getActiveDoctrineCode === 'function' ? getActiveDoctrineCode() : 'A';
    const famTierLines = fam
      ? (fam.tiers || []).map((t: any) => `<div class="text-amber-300/90">${escapeHtml(t.label)}</div>`).join('') +
        (fam.adaptiveFull && fam.adaptiveFull[curDoc] ? `<div class="text-yellow-300 font-semibold">${escapeHtml(fam.adaptiveFull[curDoc].label)}</div>` : '')
      : '';
    const pieceList = famItems.map(p => {
      const gotP = Boolean(Game.grail && Game.grail.sets && Game.grail.sets.has(p.id));
      return `<span class="${gotP ? 'q-set font-bold' : 'text-stone-500'}">${gotP ? '✓' : '·'}${escapeHtml(p.name)}</span>`;
    }).join(' · ');

    return `
      <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
        ${renderIconBadge(iconUri, 'border-emerald-500/80 shadow-[0_0_12px_rgba(16,185,129,0.22)]')}
        <div class="min-w-0 flex-1">
          <div class="gothic-title text-sm font-bold q-set">${escapeHtml(si.name)}</div>
          <div class="text-[10px] text-emerald-300/90">${escapeHtml(fam ? fam.name : '传世套装')} · ${escapeHtml(sTier.badge)}${si.branchTag ? ` · [${escapeHtml(si.branchTag)}]` : ''}</div>
          <div class="text-[10px] ${collected ? 'text-emerald-300' : 'text-stone-500'}">${collected ? '★ 圣杯图鉴已点亮' : '🔒 圣杯图鉴待收集'}${si.fixedSockets ? ` · 固定 ${si.fixedSockets} 孔` : ''}</div>
        </div>
      </div>
      <div class="space-y-0.5 text-[11px] mono-num my-1.5">
        ${renderBaseSpecLines(base, ql)}
      </div>
      <div class="d2-affix-list space-y-0.5 mono-num border-t border-stone-800 pt-1.5 text-[11px]">
        ${modLines}
        ${partialLines}
      </div>
      ${fam ? `
        <div class="mt-2 pt-1.5 border-t border-stone-800 text-[10px] mono-num space-y-0.5 text-left">
          <div class="q-set font-bold">${escapeHtml(fam.name)} (${fam.fullPieces} 件满套全局共鸣)：</div>
          ${famTierLines}
          <div class="pt-0.5 text-[10px] leading-relaxed">${pieceList}</div>
        </div>
      ` : ''}
      ${buildOwnedCopiesFooterHtml(it => it.setItemId === si.id)}
    `;
  }

  if (kind === 'rw') {
    const rw: any = RUNEWORDS.find(x => x.id === id);
    if (!rw) return '';
    const collected = Boolean(Game.grail && Game.grail.runewords && Game.grail.runewords.has(rw.id));
    const seq: string[] = Array.isArray(rw.seq) ? rw.seq : [];
    const sampleBase = Object.values(BASES).find((b: any) => b && matchesRunewordBase(rw, b) && (b.maxSoc || 0) >= seq.length)
      || Object.values(BASES).find((b: any) => b && matchesRunewordBase(rw, b));
    const iconUri = typeof StageBridge !== 'undefined'
      ? StageBridge.getRelicIconUri(sampleBase ? { baseId: (sampleBase as any).id } : null, (sampleBase as any)?.slot || 'weapon')
      : '';
    const allowedText = formatRunewordAllowedBasesLabel(rw);
    const rwLvlInfo = calcRunewordEquipLevelInfo(rw);
    const isOrigRw = isOriginalRuneword(rw);
    const slHeroLvl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0)))
      ? (ChronicleRuntime.getActiveSlot()?.level || 1)
      : 85;
    const rwEqStatus = resolveRunewordEquipStatus(rw, slHeroLvl);
    const rwLvlLineCls = rwEqStatus.hasConcreteItem
      ? (rwEqStatus.usableNow ? 'text-emerald-300' : 'text-rose-300 font-semibold')
      : (slHeroLvl >= rwLvlInfo.reqLvl ? 'text-emerald-300' : 'text-amber-200/90');
    const rwLvlLineText = rwEqStatus.hasConcreteItem
      ? `实际需求 Lv.${rwEqStatus.effectiveReqLvl}${rwEqStatus.starterExemptApplied ? ` (新手免门槛·常规Lv.${rwLvlInfo.reqLvl})` : ''} ${rwEqStatus.usableNow ? `(当前Lv.${slHeroLvl}可穿)` : `(当前Lv.${slHeroLvl}差${rwEqStatus.effectiveReqLvl - slHeroLvl}级)`}`
      : `常规需求等级 Lv.${rwLvlInfo.reqLvl}${rwLvlInfo.starterBaseLv1Eligible && slHeroLvl < rwLvlInfo.reqLvl ? ' (ilvl≤5新手底材Lv.1)' : ''}`;
    const runeChips = seq.map(rid => {
      const rObj = RUNE_MAP[rid];
      const have = (Game.drawer && Game.drawer.runes && Game.drawer.runes[rid]) || 0;
      const lbl = rObj ? `${rObj.order}#${rObj.name.split(' ')[1] || ''}` : rid;
      return `<span class="px-1.5 py-0.5 rounded border text-[10px] mono-num ${have > 0 ? 'border-emerald-600/70 bg-emerald-950/60 text-emerald-200' : 'border-red-800/60 bg-red-950/50 text-red-300'}">${escapeHtml(lbl)} ${have > 0 ? `✓×${have}` : '✗缺'}</span>`;
    }).join(' ');
    const modLines = (rw.mods || []).map((t: any[]) => formatVariableTupleLine(t)).join('');

    return `
      <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
        ${renderIconBadge(iconUri, 'border-orange-500/80 shadow-[0_0_12px_rgba(249,115,22,0.25)]')}
        <div class="min-w-0 flex-1">
          <div class="gothic-title text-sm font-bold q-crafted">${escapeHtml(rw.name)} <span class="text-[10px] font-sans px-1 py-0.2 border ${isOrigRw ? 'border-cyan-500/70 bg-cyan-950/70 text-cyan-200' : 'border-amber-600/60 bg-amber-950/70 text-amber-200'}">${isOrigRw ? '★庇护所原创' : '经典符语'}</span></div>
          <div class="text-[10px] mono-num ${rwLvlLineCls}">${seq.length} 孔符文之语 · ${rwLvlLineText}${rwLvlInfo.hasHelAttrDiscount ? ' · 含15#力敏需求-20%' : ''}</div>
          <div class="text-[10px] ${collected ? 'text-emerald-300' : 'text-stone-500'}">${collected ? '★ 圣杯图鉴已唤醒' : '🔒 圣杯图鉴待唤醒'} · ${rwLvlInfo.variableModCount}项随机变量</div>
        </div>
      </div>
      <div class="text-left space-y-1.5 my-2 text-[11px] mono-num">
        <div class="text-stone-300">限定底材：<span class="text-amber-200 font-semibold">恰为 ${seq.length} 孔的非魔法（白/灰/超强）${escapeHtml(allowedText)}</span></div>
        <div class="flex flex-wrap items-center gap-1">${runeChips}</div>
        ${rw.desc ? `<div class="text-[10px] text-stone-400 leading-snug">${escapeHtml(rw.desc)}</div>` : ''}
      </div>
      <div class="d2-affix-list space-y-0.5 mono-num border-t border-stone-800 pt-1.5 text-[11px]">
        ${modLines}
      </div>
      ${buildOwnedCopiesFooterHtml(it => it.activeRunewordId === rw.id)}
    `;
  }

  return '';
}

function buildCharmTooltipHtml(rawRef: string): string {
  const sep = rawRef.indexOf(':');
  if (sep <= 0) return '';
  const where = rawRef.slice(0, sep);
  const targetUid = rawRef.slice(sep + 1);
  let ch: any = null;
  let posLabel = '';
  if (where === 'placed') {
    const found = (Stage6Runtime.placedCharms || []).find((p: any) => p && p.charm && p.charm.uid === targetUid);
    if (found) {
      ch = found.charm;
      posLabel = `已置入 10×4 矩阵生效中 (列${found.col + 1}, 行${found.row + 1})`;
    }
  } else {
    ch = (Stage6Runtime.reserveCharms || []).find((x: any) => x && x.uid === targetUid);
    posLabel = '存放于备用护符匣（未占格 · 点击可自动摆入生效）';
  }
  if (!ch) return '';

  const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(ch, 'charm') : '';
  const sunderType = typeof Stage6Runtime.resolveSunderCharmType === 'function' ? Stage6Runtime.resolveSunderCharmType(ch) : null;
  const sunderMap: Record<string, string> = {
    phys: '物理破免 (怪物物理免疫破除至 95%) · 同类型全局唯一',
    magic: '奥术/魔法破免 (怪物魔法免疫破除至 95%) · 同类型全局唯一',
    elem: '四系元素破免 (冰/火/电/毒免疫破除至 95%) · 同类型全局唯一',
  };
  const uniqueBadge = sunderType
    ? `★ 破免超大板 · ${sunderMap[sunderType] || '同类型唯一'}`
    : ch.uniqueGroup
      ? `★ 唯一圣物护符 [${ch.uniqueGroup}]（矩阵内同组限激活 1 枚，多余备用符可解锁拆解或一键去重）`
      : `${ch.w}×${ch.h} 魔法护身符`;

  const charmStatText = (k: string, rawVal: any): string | null => {
    if (k === 'torchMastery') return null;
    if (k === 'sunderLight') return rawVal ? '★ 破除怪物免疫锁至 95%（受破免板开关控制）' : null;
    const v = Number(rawVal);
    if (!Number.isFinite(v) || v === 0) return null;
    const sign = v > 0 ? `+${v}` : `${v}`;
    if (k === 'skills' || k === 'mastery_kit_skills') {
      const mKey = ch.stats?.torchMastery || ch.targetMastery;
      const mName = mKey && MASTERY_DEFS[mKey] ? MASTERY_DEFS[mKey].name : '当前主专精';
      return `${sign} 【${mName}】本命技能等级`;
    }
    const map: Record<string, string> = {
      allSkills: `${sign} 所有技能等级`,
      life: `${sign} 最大生命`,
      mana: `${sign} 最大法力`,
      allRes: `${sign}% 所有抗性`,
      lightRes: `${sign}% 闪电抗性`,
      fireRes: `${sign}% 火焰抗性`,
      coldRes: `${sign}% 冰冷抗性`,
      poisonRes: `${sign}% 毒素抗性`,
      fhr: `${sign}% 快速打击恢复 (FHR)`,
      frw: `${sign}% 高速奔跑/行走 (FRW)`,
      mf: `${sign}% 寻获魔法装备几率 (MF)`,
      gf: `${sign}% 额外金币掉落 (GF)`,
      str: `${sign} 力量`,
      dex: `${sign} 敏捷`,
      def: `${sign} 基础防御力`,
      ed: `${sign}% 增强伤害 (ED)`,
      flatDmg: `${sign} 附加基础平伤`,
    };
    return map[k] || formatStatLine(k, v);
  };
  const statEntries = ch.stats && typeof ch.stats === 'object' ? Object.entries(ch.stats) : [];
  const statLines = statEntries
    .map(([k, v]) => {
      const line = charmStatText(k, v);
      if (!line) return '';
      const cls = k === 'sunderLight' ? 'q-corrupt font-semibold' : (Number(v) < 0 ? 'text-red-400 font-semibold' : 'q-magic');
      return `<div class="${cls}">${escapeHtml(line)}</div>`;
    })
    .filter(Boolean)
    .join('');

  const rew = typeof Stage6Runtime.getCharmSalvageReward === 'function'
    ? Stage6Runtime.getCharmSalvageReward(ch)
    : { dust: 3, shard: 0, ember: 0 };
  const rewText = `+${rew.dust} 奥术粉尘${rew.shard ? ` +${rew.shard} 铁匠碎块` : ''}${rew.ember ? ` +${rew.ember} 永恒余烬` : ''}`;

  return `
    <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
      ${renderIconBadge(iconUri, ch.uniqueGroup ? 'border-amber-500/80 shadow-[0_0_12px_rgba(245,158,11,0.28)]' : 'border-sky-600/60')}
      <div class="min-w-0 flex-1">
        <div class="gothic-title text-sm font-bold ${ch.uniqueGroup ? 'q-unique' : 'q-magic'}">${ch.locked ? '🔒 ' : ''}${escapeHtml(ch.name)}</div>
        <div class="text-[10px] text-amber-200/90">${escapeHtml(uniqueBadge)}</div>
        <div class="text-[10px] text-stone-400">规格 ${ch.w}×${ch.h} (${ch.w * ch.h} 格) · ${escapeHtml(posLabel)}</div>
      </div>
    </div>
    <div class="d2-affix-list space-y-0.5 mono-num my-2 text-[11px]">
      ${statLines || `<div class="q-magic">${escapeHtml(ch.desc || '')}</div>`}
    </div>
    ${ch.desc ? `<div class="text-[10px] text-stone-300 border-t border-stone-800 pt-1.5 text-left">${escapeHtml(ch.desc)}</div>` : ''}
    <div class="mt-1.5 pt-1 border-t border-stone-800/80 text-[10px] text-stone-400 mono-num flex items-center justify-between">
      <span>${ch.locked ? '🔒 已上锁保护（解锁后可拆解）' : '🔓 未上锁'}</span>
      <span>拆解回收：${rewText}</span>
    </div>
  `;
}

function buildJewelTooltipHtml(rawRef: string): string {
  const sep = rawRef.indexOf(':');
  if (sep <= 0) return '';
  const kind = rawRef.slice(0, sep);
  const id = rawRef.slice(sep + 1);

  if (kind === 'static') {
    const jw: any = JEWEL_MAP[id] || HORADRIC_JEWELS.find(x => x.id === id);
    if (!jw) return '';
    const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(jw, 'jewel') : '';
    const cnt = (Game.drawer && Game.drawer.jewels && Game.drawer.jewels[jw.id]) || 0;
    const isKs = jw.tier === 'keystone';
    const modLines = Array.isArray(jw.mods)
      ? jw.mods.map((m: any) => `<div class="q-magic">${escapeHtml(formatStatLine(m.stat || m[0], Number(m.value ?? m[1])))}</div>`).join('')
      : '';
    return `
      <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
        ${renderIconBadge(iconUri, isKs ? 'border-fuchsia-500/80' : 'border-purple-500/70')}
        <div class="min-w-0 flex-1">
          <div class="gothic-title text-sm font-bold ${jw.cls || (isKs ? 'q-keystone' : 'q-unique')}">${escapeHtml(jw.name || jw.short)}</div>
          <div class="text-[10px] text-purple-300">${isKs ? '★ 传承基石机制神珠' : '🏛 传承典藏暗金宝珠'} · 库存 ×${cnt}</div>
        </div>
      </div>
      <div class="d2-affix-list space-y-0.5 mono-num my-2 text-[11px]">
        ${modLines}
        <div class="text-stone-300 text-[10px] pt-1">${escapeHtml(jw.desc || '')}</div>
      </div>
    `;
  }

  const list = Array.isArray(Game.drawer?.customJewels) ? Game.drawer.customJewels : [];
  const cj: any = list.find((x: any) => x && x.uid === id);
  if (!cj) return '';
  const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(cj, 'jewel') : '';
  const isKs = cj.tier === 'keystone';
  const isUniq = cj.tier === 'unique';
  const titleCls = isKs ? 'q-keystone' : (isUniq ? 'q-unique' : 'q-rare');
  const tierLabel = isKs ? '★ 基石机制神珠 (Keystone Jewel)' : (isUniq ? '★ 暗金彩虹刻面 / 传世宝珠' : '❖ 赫拉迪姆亮金变量宝珠');
  const dustVal = isKs ? 18 : (isUniq ? 12 : 8);
  const modLines = Array.isArray(cj.mods)
    ? cj.mods.map((m: any) => `<div class="q-magic">${escapeHtml(formatStatLine(m.stat, Number(m.value)))}</div>`).join('')
    : '';

  return `
    <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
      ${renderIconBadge(iconUri, cj.isPerfect ? 'border-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.3)]' : (isKs ? 'border-fuchsia-500/80' : (isUniq ? 'border-amber-500/80' : 'border-yellow-600/60')))}
      <div class="min-w-0 flex-1">
        <div class="gothic-title text-sm font-bold ${titleCls}">${cj.locked ? '🔒 ' : ''}${escapeHtml(cj.name)}</div>
        <div class="text-[10px] text-amber-200/90">${tierLabel}</div>
        <div class="text-[10px] mono-num ${cj.isPerfect ? 'text-yellow-300 font-bold' : 'text-stone-400'}">变量完整度: ${cj.rollQualityPct ?? 100}%${cj.isPerfect ? ' ★PERFECT满变' : ''}</div>
      </div>
    </div>
    <div class="d2-affix-list space-y-0.5 mono-num my-2 text-[11px]">
      ${modLines}
    </div>
    ${cj.desc ? `<div class="text-[10px] text-stone-300 border-t border-stone-800 pt-1.5 text-left">${escapeHtml(cj.desc)}</div>` : ''}
    <div class="mt-1.5 pt-1 border-t border-stone-800/80 text-[10px] text-stone-400 mono-num flex items-center justify-between">
      <span>${cj.locked ? '🔒 已上锁防拆解' : '🔓 未上锁（可镶嵌或单拆）'}</span>
      <span>拆解返还：+${dustVal} 奥术粉尘</span>
    </div>
  `;
}

function buildEquippedComparisonFooter(item: any, base: any): string {
  if (!item || !item.identified || !base) return '';
  const slot = base.slot;
  const curEq = slot === 'ring'
    ? (Game.equipped.ring || Game.equipped.ring_2)
    : Game.equipped[slot];
  const slotLbl = SLOT_LABELS[slot] || slot;
  if (!curEq) {
    return `<div class="mt-2 pt-1.5 border-t border-stone-800/90 text-[10px] text-emerald-300 text-left">对比当前【${escapeHtml(slotLbl)}】：当前槽位空置，达标即可直接穿戴提升</div>`;
  }
  if (curEq.uid === item.uid) return '';
  const diffs: string[] = [];
  if (item.defense || curEq.defense) {
    const d = Number(item.defense || 0) - Number(curEq.defense || 0);
    if (d !== 0) diffs.push(`防御 <span class="${d > 0 ? 'text-emerald-300' : 'text-red-400'}">${d > 0 ? `+${d}` : d}</span>`);
  }
  if (item.weaponDamage || curEq.weaponDamage) {
    const avgNew = item.weaponDamage ? Math.round((item.weaponDamage[0] + item.weaponDamage[1]) / 2) : 0;
    const avgCur = curEq.weaponDamage ? Math.round((curEq.weaponDamage[0] + curEq.weaponDamage[1]) / 2) : 0;
    const d = avgNew - avgCur;
    if (d !== 0) diffs.push(`均伤 <span class="${d > 0 ? 'text-emerald-300' : 'text-red-400'}">${d > 0 ? `+${d}` : d}</span>`);
  }
  const ilvlDiff = Number(item.ilvl || 1) - Number(curEq.ilvl || 1);
  if (ilvlDiff !== 0) diffs.push(`iLvl ${ilvlDiff > 0 ? `+${ilvlDiff}` : ilvlDiff}`);
  const socDiff = Number(item.sockets || 0) - Number(curEq.sockets || 0);
  if (socDiff !== 0) diffs.push(`孔数 ${socDiff > 0 ? `+${socDiff}` : socDiff}`);
  const curTitle = curEq.identified ? curEq.displayName : BASES[curEq.baseId]?.name || '已穿戴装备';

  return `
    <div class="mt-2 pt-1.5 border-t border-stone-800/90 text-[10px] mono-num text-left space-y-0.5">
      <div class="text-stone-400 truncate">对比在身【${escapeHtml(slotLbl)}】：<span class="${qualityCssClass(curEq)} font-semibold">${escapeHtml(curTitle)}</span></div>
      ${diffs.length > 0 ? `<div class="text-stone-300">直观差值：${diffs.join(' · ')} <span class="text-stone-500">(点击卡片可看完整攻防模拟)</span></div>` : `<div class="text-stone-500">点击该装备可在左侧检视台查看精准 DPS/EHP 换装收益对比</div>`}
    </div>
  `;
}

const _v41TooltipHtmlCacheV43 = new Map<string, string>();

function buildV41OwnedItemTooltipHtml(itemUid: string): string {
  const v41 = getActiveV41LiveSession();
  if (!v41 || !itemUid) return '';
  const found = findOwnedEquipmentFastV43(v41, itemUid);
  if (!found) return '';
  const { item, location, heroSlot, mercSlot } = found;
  const compKey = typeof v41.getCompilationKeyV43 === 'function' ? v41.getCompilationKeyV43() : String(v41.getSession().rev);
  const cacheKey = `${item.itemUid}:${location}:${item.remainingFp}:${item.corrupted ? 1 : 0}:${item.locked ? 1 : 0}:${item.sockets.length}:${item.activeRunewordId ?? ''}:${compKey}`;
  const cachedHtml = _v41TooltipHtmlCacheV43.get(cacheKey);
  if (cachedHtml !== undefined) return cachedHtml;

  const snap = v41.getCompiledLoadout();
  const locBadge =
    location === 'bag'
      ? '随身背包'
      : location === 'stash'
        ? '共享仓库'
        : location === 'hero' && heroSlot
          ? `当前已穿戴 (${HERO_SLOT_LABELS_ZH_V41[heroSlot]})`
          : location === 'merc' && mercSlot
            ? `随从已穿戴 (${MERC_SLOT_LABELS_ZH_V41[mercSlot]})`
            : '已穿戴';

  const effActor = location === 'merc' ? 'merc' : 'hero';
  const cmpHtml = renderEquippedComparisonHtmlV41({
    v41,
    item,
    location,
    actor: effActor,
    compact: false,
  });

  const html = `<div class="text-left space-y-1">
    <div class="flex items-center justify-between gap-2 text-[10px] text-[#a89880] border-b border-stone-800/80 pb-1">
      <span>位置：${escHtmlV41(locBadge)}</span>
      <span>物等 Lv.${item.itemLevel} · 点击卡片可在左侧操作</span>
    </div>
    ${renderFullItemTooltipHtmlV41(item, snap.activeSetCounts, getItemWearDiagnosticV41(v41, item, effActor), effActor)}
    ${cmpHtml}
  </div>`;
  if (_v41TooltipHtmlCacheV43.size >= 256) {
    const oldest = _v41TooltipHtmlCacheV43.keys().next().value;
    if (oldest !== undefined) _v41TooltipHtmlCacheV43.delete(oldest);
  }
  _v41TooltipHtmlCacheV43.set(cacheKey, html);
  return html;
}

function buildOwnedItemTooltipHtml(itemUid: string): string {
  if (!itemUid) return '';
  const v41Html = buildV41OwnedItemTooltipHtml(itemUid);
  if (v41Html) return v41Html;
  const found = findItemAnywhere(itemUid);
  if (!found || !found.item) return '';
  const { item, loc } = found;
  const base = BASES[item.baseId];
  if (!base) return '';

  const title = item.identified ? item.displayName : `未鉴定的 ${base.name}`;
  const iconUri = typeof StageBridge !== 'undefined' ? StageBridge.getRelicIconUri(item, base.slot || '') : '';
  const borderCls = item.quality === 'unique' || item.activeRunewordId
    ? 'border-amber-500/80 shadow-[0_0_12px_rgba(217,119,6,0.28)]'
    : item.quality === 'set'
      ? 'border-emerald-500/80'
      : item.quality === 'crafted'
        ? 'border-orange-500/80'
        : 'border-stone-700';
  const locText = loc === 'equipped'
    ? `当前角色已穿戴 (${SLOT_LABELS[found.slot || base.slot] || '在身'})`
    : loc === 'stash'
      ? '同域公共大箱子'
      : (item._inLockbox ? '★赫拉迪姆4格保底保险匣' : '随身行囊');

  if (!item.identified) {
    return `
      <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
        ${renderIconBadge(iconUri, borderCls)}
        <div class="min-w-0 flex-1">
          <div class="gothic-title text-sm font-bold ${qualityCssClass(item)}">${item.locked ? '🔒 ' : ''}${escapeHtml(title)}</div>
          <div class="text-[11px] text-stone-400">${escapeHtml(base.name)} · ${escapeHtml(locText)}</div>
        </div>
      </div>
      <div class="py-3 text-red-400 text-xs font-semibold">未鉴定 · 点击鉴定揭晓完整词缀属性</div>
      <div class="text-[11px] text-stone-400 mono-num">物品等级 ilvl ${item.ilvl}${item.ethereal ? ' · <span class="q-eth">无形的</span>' : ''}</div>
    `;
  }

  const chk = checkCanEquipToTarget(item, base.slot);
  const r = chk.req;
  const classLine = chk.reqClassLabel
    ? `<div class="text-[11px] font-bold ${chk.okClass ? 'text-amber-300' : 'text-red-400'}">${chk.okClass ? `✦ 仅限 ${escapeHtml(chk.reqClassLabel)}` : `⚠ 仅限 ${escapeHtml(chk.reqClassLabel)} (当前 ${escapeHtml(chk.activePriName || chk.actorLabel)})`}</div>`
    : '';
  const reqParts = [`需 Lv.${r.reqLvl}${chk.curLvl < r.reqLvl ? `(当前${chk.curLvl})` : ''}`];
  if (r.reqStr > 0) reqParts.push(`力 ${r.reqStr}${chk.curStr < r.reqStr ? `(当前${chk.curStr})` : ''}`);
  if (r.reqDex > 0) reqParts.push(`敏 ${r.reqDex}${chk.curDex < r.reqDex ? `(当前${chk.curDex})` : ''}`);
  const statOk = chk.curLvl >= r.reqLvl && chk.curStr >= r.reqStr && chk.curDex >= r.reqDex;

  const filledTokens = [
    ...(item.socketedRunes || []).map((rid: string) => {
      const rObj = RUNE_MAP[rid];
      return rObj ? { label: `${rObj.name.split(' ')[0]} ${rObj.name.split(' ')[1] || ''}`, cls: 'border-amber-500 bg-amber-950/80 q-rune' } : null;
    }).filter(Boolean),
    ...(item.socketedJewels || []).map((jid: string) => {
      const jw = JEWEL_MAP[jid] || (Array.isArray(Game.drawer?.customJewels) ? Game.drawer.customJewels.find((x: any) => x && x.uid === jid) : null);
      return jw ? { label: jw.short || jw.name, cls: 'border-fuchsia-400 bg-purple-950/85 text-fuchsia-200 font-semibold' } : null;
    }).filter(Boolean),
  ];
  const socketsHtml = item.sockets > 0
    ? `<div class="flex flex-wrap items-center justify-center gap-1 my-1.5">
        ${Array.from({ length: item.sockets }).map((_, idx) => {
          const tok: any = filledTokens[idx];
          return `<span class="px-1.5 py-0.5 rounded-full text-[10px] mono-num border ${tok ? tok.cls : 'border-stone-600 bg-stone-900 text-stone-400'}">${tok ? escapeHtml(tok.label) : '空孔'}</span>`;
        }).join('')}
      </div>`
    : '';

  const modLines = (item.modifiers || []).map((m: any) => {
    const cls = m.source === 'legendary_fused'
      ? 'q-fused font-semibold'
      : m.source === 'worldstone_corrupt'
        ? 'q-corrupt font-semibold'
        : 'q-magic';
    const prefix = m.source === 'legendary_fused' ? '◆ ' : m.source === 'worldstone_corrupt' ? '❖ ' : '';
    const rwRng = resolveRunewordModifierRange(item, m);
    const rngBadge = rwRng
      ? ` <span class="text-[10px] ${m.value >= rwRng[1] ? 'text-amber-300 font-bold' : 'text-stone-400'}">[${rwRng[0]}~${rwRng[1]}${m.value >= rwRng[1] ? ' ★满' : ''}]</span>`
      : '';
    return `<div class="${cls}">${prefix}${escapeHtml(formatStatLine(m.stat, m.value, item))}${rngBadge}</div>`;
  }).join('');

  return `
    <div class="flex items-center gap-2.5 text-left border-b border-stone-800 pb-2">
      ${renderIconBadge(iconUri, borderCls)}
      <div class="min-w-0 flex-1">
        <div class="gothic-title text-sm font-bold ${qualityCssClass(item)}">${item.locked ? '🔒 ' : ''}${escapeHtml(title)}</div>
        <div class="text-[11px] text-stone-400">${escapeHtml(base.name)} · ${escapeHtml(locText)}</div>
        <div class="text-[10px] text-stone-500 mono-num">ilvl ${item.ilvl} · alvl ${item.alvl}${item.sockets > 0 ? ` · 孔位 ${getUsedSocketCount(item)}/${item.sockets}` : ''}</div>
      </div>
    </div>
    <div class="space-y-0.5 text-[11px] mono-num my-1.5">
      ${item.defense ? `<div class="text-stone-200">防御力: <span class="text-white font-bold">${item.defense}</span></div>` : ''}
      ${item.weaponDamage ? `<div class="text-stone-200">武器伤害: <span class="text-white font-bold">${item.weaponDamage[0]} - ${item.weaponDamage[1]}</span>${base.twoHanded ? ' <span class="text-amber-300">[双手]</span>' : ''}</div>` : ''}
      ${classLine}
      <div class="text-[11px] font-semibold ${statOk ? 'text-stone-300' : 'text-red-400'}">${statOk ? '' : '⚠ 未达门槛 · '}${escapeHtml(reqParts.join(' · '))}</div>
      ${item.ethereal ? `<div class="${item.ethBroken ? 'text-red-400 font-bold' : 'q-eth'} text-[11px]">无形的 (白字×1.5 · ${isItemIndestructible(item) ? '★永不磨损' : `耐久 ${item.ethDur ?? 36}/${item.ethMaxDur || 36}`})</div>` : ''}
      ${item.activeRunewordId && typeof item.rwRollQualityPct === 'number' ? `<div class="text-amber-200 text-[11px]">符语随机变量品级: <span class="font-bold ${item.isPerfectRoll ? 'text-yellow-300' : 'text-amber-300'}">${item.rwRollQualityPct}%${item.isPerfectRoll ? ' ★全部满变' : ''}</span></div>` : ''}
      ${item.forgingPotential !== undefined ? `<div class="text-amber-300 text-[11px]">锻造潜能: ${item.forgingPotential} FP</div>` : ''}
    </div>
    ${socketsHtml}
    <div class="d2-affix-list space-y-0.5 mono-num border-t border-stone-800 pt-1.5 text-[11px]">
      ${modLines || '<div class="text-stone-500">无魔法词缀（符文之语优质底材）</div>'}
    </div>
    ${item.quality === 'set' ? renderSetInspectorBlock(item) : ''}
    ${item.corrupted ? `<div class="mt-1.5 text-[11px] font-bold q-corrupt">[ 已腐化 · ${escapeHtml(item.corruptionTag || '世界之石印记')} ]</div>` : ''}
    ${loc !== 'equipped' ? buildEquippedComparisonFooter(item, base) : ''}
  `;
}

export const HoradricHoverTooltip = {
  _bound: false,
  _activeKey: '',
  _lastX: 0,
  _lastY: 0,
  _cachedTipW: 330,
  _cachedTipH: 240,
  _scrollingUntilMs: 0,
  _isPointerDragging: false,
  _hoverIntentTimer: null as any,
  _pendingHoverKey: '',
  _lastHoverEvent: null as MouseEvent | null,
  _lastPointerType: 'mouse' as string,
  _longPressTimer: null as any,
  _suppressClickUntil: 0,
  charmTouchInspectMode: false,

  isTouchEnvironment(): boolean {
    if (this._lastPointerType === 'touch') return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    }
    return false;
  },

  openTouchDetailModal(html: string): void {
    if (typeof document === 'undefined' || !html) return;
    const modal = document.getElementById('mobileTouchTooltipModal');
    const body = document.getElementById('mobileTouchTooltipBody');
    if (!modal || !body) return;
    body.innerHTML = html;
    modal.classList.remove('hidden');
  },

  closeTouchDetailModal(): void {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('mobileTouchTooltipModal');
    if (modal && !modal.classList.contains('hidden')) {
      modal.classList.add('hidden');
    }
  },

  shouldInterceptCharmTap(e: Event): boolean {
    if (Date.now() < this._suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return true;
    }
    if (!this.charmTouchInspectMode) return false;
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== 'function') return false;
    if (target.closest('.lock-charm-btn, .reroll-gc-btn, .salvage-charm-btn')) return false;
    const charmEl = target.closest('[data-hover-charm]') as HTMLElement | null;
    if (!charmEl) return false;
    const ref = charmEl.getAttribute('data-hover-charm') || '';
    if (!ref) return false;
    const html = buildCharmTooltipHtml(ref);
    if (html) {
      e.preventDefault();
      e.stopPropagation();
      this.openTouchDetailModal(html);
      return true;
    }
    return false;
  },

  getEl(): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    return document.getElementById('horadricHoverTooltip');
  },

  cancelHoverIntent(): void {
    if (this._hoverIntentTimer) {
      clearTimeout(this._hoverIntentTimer);
      this._hoverIntentTimer = null;
    }
    this._pendingHoverKey = '';
    this._lastHoverEvent = null;
  },

  isScrollOrDragLocked(): boolean {
    return this._isPointerDragging || Date.now() < this._scrollingUntilMs;
  },

  hide(): void {
    this.cancelHoverIntent();
    this._activeKey = '';
    const el = this.getEl();
    if (el && !el.classList.contains('hidden')) {
      el.classList.add('hidden');
    }
    this.closeTouchDetailModal();
  },

  positionAt(clientX: number, clientY: number): void {
    const el = this.getEl();
    if (!el || el.classList.contains('hidden') || typeof window === 'undefined') return;
    const pad = 12;
    const offsetX = 18;
    const offsetY = 16;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const w = this._cachedTipW || 330;
    const h = this._cachedTipH || 240;

    let left = clientX + offsetX;
    let top = clientY + offsetY;
    if (left + w + pad > vw) {
      left = Math.max(pad, clientX - w - 14);
    }
    if (top + h + pad > vh) {
      top = Math.max(pad, vh - h - pad);
    }
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  },

  resolveTargetDescriptor(target: HTMLElement | null): { key: string; build: () => string; hostEl: HTMLElement } | null {
    if (!target || typeof target.closest !== 'function') return null;

    const grailEl = target.closest('[data-grail-tip]') as HTMLElement | null;
    if (grailEl) {
      const tipKey = grailEl.getAttribute('data-grail-tip') || '';
      if (tipKey) return { key: `grail:${tipKey}`, build: () => buildGrailTooltipHtml(tipKey), hostEl: grailEl };
    }

    const charmEl = target.closest('[data-hover-charm]') as HTMLElement | null;
    if (charmEl) {
      const ref = charmEl.getAttribute('data-hover-charm') || '';
      if (ref) return { key: `charm:${ref}`, build: () => buildCharmTooltipHtml(ref), hostEl: charmEl };
    }

    const jewelEl = target.closest('[data-hover-jewel]') as HTMLElement | null;
    if (jewelEl) {
      const ref = jewelEl.getAttribute('data-hover-jewel') || '';
      if (ref) return { key: `jewel:${ref}`, build: () => buildJewelTooltipHtml(ref), hostEl: jewelEl };
    }

    const runeEl = target.closest('[data-hover-rune]') as HTMLElement | null;
    if (runeEl) {
      const rid = runeEl.getAttribute('data-hover-rune') || '';
      if (rid) return { key: `rune:${rid}`, build: () => buildRuneTooltipHtml(rid), hostEl: runeEl };
    }

    const itemEl = target.closest('[data-v41-select-uid], [data-select-uid], [data-ws-host], [data-ws-donor], [data-beam-inspect]') as HTMLElement | null;
    if (itemEl) {
      const uid =
        itemEl.getAttribute('data-v41-select-uid') ||
        itemEl.getAttribute('data-select-uid') ||
        itemEl.getAttribute('data-ws-host') ||
        itemEl.getAttribute('data-ws-donor') ||
        itemEl.getAttribute('data-beam-inspect') ||
        '';
      if (uid) {
        return { key: `item:${uid}`, build: () => buildOwnedItemTooltipHtml(uid), hostEl: itemEl };
      }
    }

    return null;
  },

  showForEvent(e: MouseEvent): void {
    const el = this.getEl();
    if (!el) return;
    const desc = this.resolveTargetDescriptor(e.target as HTMLElement | null);
    if (!desc) {
      if (this._activeKey) this.hide();
      return;
    }

    // Suppress overlapping native yellow browser title tooltip on the host card
    if (desc.hostEl.hasAttribute('title')) {
      desc.hostEl.setAttribute('data-suppressed-title', desc.hostEl.getAttribute('title') || '');
      desc.hostEl.removeAttribute('title');
    }

    this._lastX = e.clientX;
    this._lastY = e.clientY;
    if (this._activeKey !== desc.key) {
      const html = desc.build();
      if (!html) {
        this.hide();
        return;
      }
      this._activeKey = desc.key;
      el.innerHTML = html;
      el.classList.remove('hidden');
      const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
      this._cachedTipW = (rect && rect.width) || 330;
      this._cachedTipH = (rect && rect.height) || 240;
    }
    this.positionAt(e.clientX, e.clientY);
  },

  scheduleHoverForEvent(e: MouseEvent): void {
    if (this.isScrollOrDragLocked()) return;
    const desc = this.resolveTargetDescriptor(e.target as HTMLElement | null);
    if (!desc) {
      this.cancelHoverIntent();
      if (this._activeKey) this.hide();
      return;
    }
    if (desc.key === this._activeKey) {
      this.cancelHoverIntent();
      this.positionAt(e.clientX, e.clientY);
      return;
    }
    this._lastHoverEvent = e;
    if (desc.key === this._pendingHoverKey && this._hoverIntentTimer) {
      return;
    }
    this.cancelHoverIntent();
    this._lastHoverEvent = e;
    this._pendingHoverKey = desc.key;
    // Debounce equipment cards inside scrollable grids by 85ms so sweeping/dragging over 500-item stash never blocks frames.
    const inScrollGrid = Boolean(desc.hostEl.closest('#inventoryItemsGrid, .pd-inv-scroll-list'));
    const delayMs = inScrollGrid ? 85 : 24;
    this._hoverIntentTimer = setTimeout(() => {
      this._hoverIntentTimer = null;
      this._pendingHoverKey = '';
      const ev = this._lastHoverEvent;
      this._lastHoverEvent = null;
      if (!ev || this.isScrollOrDragLocked()) return;
      this.showForEvent(ev);
    }, delayMs);
  },

  bindEvents(): void {
    if (this._bound || typeof document === 'undefined') return;
    this._bound = true;

    const clearLongPress = () => {
      if (this._longPressTimer) {
        clearTimeout(this._longPressTimer);
        this._longPressTimer = null;
      }
    };

    document.addEventListener('pointerdown', (e: PointerEvent) => {
      this._lastPointerType = e.pointerType || 'mouse';
      clearLongPress();
      if (e.pointerType !== 'touch') return;
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('#mobileTouchTooltipModal')) return;
      const pressHost = target.closest('[data-v41-select-uid], [data-hover-charm], [data-ws-host], [data-ws-donor]') as HTMLElement | null;
      if (pressHost) {
        const desc = this.resolveTargetDescriptor(pressHost);
        if (desc) {
          this._longPressTimer = setTimeout(() => {
            this._longPressTimer = null;
            const html = desc.build();
            if (html) {
              this._suppressClickUntil = Date.now() + 800;
              this.openTouchDetailModal(html);
            }
          }, 360);
        }
      }
    }, { passive: true });

    document.addEventListener('pointerup', () => {
      this._isPointerDragging = false;
      clearLongPress();
    }, { passive: true });
    document.addEventListener('pointercancel', () => {
      this._isPointerDragging = false;
      clearLongPress();
    }, { passive: true });
    document.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerType === 'touch' && this._longPressTimer) {
        clearLongPress();
      }
    }, { passive: true });

    // 移动端触屏点选图鉴/符文/宝珠/光柱时弹出底部详情抽屉（不影响任何升级/锻造子按钮）
    document.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('#btnCloseMobileTouchTooltip') || target.id === 'mobileTouchTooltipModal') {
        this.closeTouchDetailModal();
        return;
      }
      if (!this.isTouchEnvironment()) return;
      if (target.closest('.up-rune-btn, .insp-act-btn, [data-salvage-jewel], [data-lock-jewel], [data-socket-jewel], [data-socket-rune]')) {
        return;
      }
      const tapTipHost = target.closest('[data-grail-tip], [data-hover-rune], [data-hover-jewel], [data-beam-inspect]') as HTMLElement | null;
      if (tapTipHost) {
        const desc = this.resolveTargetDescriptor(tapTipHost);
        if (desc) {
          const html = desc.build();
          if (html) this.openTouchDetailModal(html);
        }
      }
    });

    // PC 鼠标悬停：滚动/拖拽期间零开销熔断，背包滚动列表启用 85ms 悬停意图防抖
    document.addEventListener('mouseover', (e: MouseEvent) => {
      if (this.isTouchEnvironment() || this.isScrollOrDragLocked()) return;
      this.scheduleHoverForEvent(e);
    }, { passive: true });

    document.addEventListener('mousemove', (e: MouseEvent) => {
      if (this.isTouchEnvironment() || this.isScrollOrDragLocked()) return;
      if (this._pendingHoverKey) {
        this._lastHoverEvent = e;
      }
      if (!this._activeKey) return;
      const desc = this.resolveTargetDescriptor(e.target as HTMLElement | null);
      if (!desc) {
        this.hide();
        return;
      }
      if (desc.key !== this._activeKey) {
        this.scheduleHoverForEvent(e);
        return;
      }
      this.positionAt(e.clientX, e.clientY);
    }, { passive: true });

    document.addEventListener('mousedown', () => {
      if (this._lastPointerType !== 'touch') {
        this._isPointerDragging = true;
        this.cancelHoverIntent();
        if (this._activeKey) this.hide();
      }
    }, { passive: true });

    document.addEventListener('mouseup', () => {
      this._isPointerDragging = false;
    }, { passive: true });

    document.addEventListener('wheel', () => {
      this._scrollingUntilMs = Date.now() + 160;
      this.cancelHoverIntent();
      if (this._lastPointerType !== 'touch' && this._activeKey) this.hide();
    }, { passive: true });

    document.addEventListener('scroll', () => {
      this._scrollingUntilMs = Date.now() + 160;
      clearLongPress();
      this.cancelHoverIntent();
      if (this._lastPointerType !== 'touch' && this._activeKey) this.hide();
    }, { capture: true, passive: true });

    document.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') this.closeTouchDetailModal();
      if (this._activeKey) this.hide();
    });
  },
};
