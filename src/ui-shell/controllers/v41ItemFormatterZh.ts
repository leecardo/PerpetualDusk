/**
 * PerpetualDusk V4.1 · Player-Facing Chinese Stat, Affix, Socket & Item Card Formatter
 * Shared across Main Inventory Inspector, Main Holy Grail 144 Sanctuary, and Main W01..W10 Altar Workshop.
 */

import {
  ALL_36_RUNEWORDS_V41,
  computeItemEffectiveReqsAndPermV41,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  getAffixFamilyByIdV41,
  getEndgameCatalogEntryByIdV41,
  getFormalGemByIdV41,
  getFormalRuneByIdV41,
  getThreePieceSetByIdV41,
  HERO_SLOT_LABELS_ZH_V41,
  MERC_SLOT_LABELS_ZH_V41,
  RARITY_LABELS_ZH_V41,
  type ElementV4,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type ItemTierV41,
  type SocketSlotStateV41,
} from '../../core-sim';

export const TIER_LABELS_ZH_V41: Readonly<Record<ItemTierV41, string>> = {
  normal: '普通阶',
  exceptional: '扩展阶',
  elite: '精华阶',
};

export const ELEMENT_LABELS_ZH_V41: Readonly<Record<ElementV4, string>> = {
  phys: '物理',
  fire: '火焰',
  cold: '冰冷',
  light: '闪电',
  poison: '毒素',
  magic: '秘法',
};

const VEC6_NAMES_ZH = ['物理', '火焰', '冰冷', '闪电', '毒素', '秘法'] as const;

export function escHtmlV41(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function rarityTextClassV41(rarity: string): string {
  if (rarity === 'unique') return 'q-unique text-amber-300';
  if (rarity === 'set' || rarity === 'monster_infrequent') return 'q-set text-emerald-300';
  if (rarity === 'runeword') return 'text-amber-400';
  if (rarity === 'crafted') return 'text-orange-300';
  if (rarity === 'rare') return 'q-rare text-yellow-200';
  if (rarity === 'magic') return 'q-magic text-sky-300';
  return 'text-stone-200';
}

export function formatPayloadLinesZhV41(p?: EquipmentStatPayloadV41 | null): string[] {
  if (!p) return [];
  const lines: string[] = [];
  if (p.localEd) lines.push(`该装备物理伤害提高 +${Math.round(p.localEd * 100)}%`);
  if (p.localFlat) {
    p.localFlat.forEach((v, idx) => {
      if (v > 0) lines.push(`附加 +${Math.round(v)} 点${VEC6_NAMES_ZH[idx]}基础伤害`);
    });
  }
  if (p.localIasPct) lines.push(`攻击速度提高 +${Math.round(p.localIasPct)}%`);
  if (p.localCritChance) lines.push(`本地暴击率提高 +${(p.localCritChance * 100).toFixed(1)}%`);
  if (p.localBlockBonus) lines.push(`盾牌格挡率提高 +${Math.round(p.localBlockBonus * 100)}%`);
  if (p.spellAddedFlat) {
    p.spellAddedFlat.forEach((v, idx) => {
      if (v > 0) lines.push(`法术附加 +${Math.round(v)} 点${VEC6_NAMES_ZH[idx]}伤害`);
    });
  }
  if (p.globalIncByElement) {
    p.globalIncByElement.forEach((v, idx) => {
      if (v > 0) lines.push(`${VEC6_NAMES_ZH[idx]}伤害提高 +${Math.round(v * 100)}%`);
    });
  }
  if (p.globalIasPct) lines.push(`全局攻击速度 +${Math.round(p.globalIasPct)}%`);
  if (p.globalFcrPct) lines.push(`施法速度 +${Math.round(p.globalFcrPct)}%`);
  if (p.moveSpeedPct) lines.push(`移动速度 +${Math.round(p.moveSpeedPct)}%`);
  if (p.flatMaxLife) lines.push(`最大生命 +${Math.round(p.flatMaxLife)}`);
  if (p.flatMaxMana) lines.push(`最大法力 +${Math.round(p.flatMaxMana)}`);
  if (p.incMaxManaPct) lines.push(`最大法力上限 +${Math.round(p.incMaxManaPct * 100)}%`);
  if (p.lifeRegenPerSec) lines.push(`每秒生命回复 +${p.lifeRegenPerSec.toFixed(1)}`);
  if (p.manaRegenPerSec) lines.push(`每秒法力回复 +${p.manaRegenPerSec.toFixed(1)}`);
  if (p.flatArmor) lines.push(`护甲值 +${Math.round(p.flatArmor)}`);
  if (p.physDrPct) lines.push(`物理伤害减免 +${Math.round(p.physDrPct * 100)}%`);
  if (p.physVuln) lines.push(`承受物理易伤 +${Math.round(p.physVuln * 100)}%`);
  if (p.dodgeChance) lines.push(`闪避率 +${Math.round(p.dodgeChance * 100)}%`);
  if (p.weaponParryChance) lines.push(`兵刃招架率 +${Math.round(p.weaponParryChance * 100)}%`);
  if (p.resistances) {
    const r = p.resistances;
    if (r[1] && r[1] === r[2] && r[2] === r[3] && r[3] === r[4]) {
      lines.push(`全元素抗性 ${r[1] >= 0 ? '+' : ''}${Math.round(r[1])}%`);
    } else {
      for (let i = 1; i <= 5; i++) {
        if (r[i]) lines.push(`${VEC6_NAMES_ZH[i]}抗性 ${r[i] >= 0 ? '+' : ''}${Math.round(r[i])}%`);
      }
    }
  }
  if (p.maxResBonus) {
    for (let i = 1; i <= 5; i++) {
      if (p.maxResBonus[i]) lines.push(`最大${VEC6_NAMES_ZH[i]}抗性上限 +${Math.round(p.maxResBonus[i])}%`);
    }
  }
  if (p.sourcePenetration) {
    for (let i = 0; i <= 5; i++) {
      if (p.sourcePenetration[i]) lines.push(`无视敌人 ${Math.round(p.sourcePenetration[i])}% ${VEC6_NAMES_ZH[i]}抗性`);
    }
  }
  if (p.sunderElement) lines.push(`破除敌人【${ELEMENT_LABELS_ZH_V41[p.sunderElement]}】免疫（压至 95% 抗性上限）`);
  if (p.allPrimarySkills) lines.push(`所有主专精技能等级 +${p.allPrimarySkills}`);
  if (p.inheritanceSkillBonus) lines.push(`副专精传承技能等级 +${p.inheritanceSkillBonus}`);
  if (p.commandPerm) lines.push(`永久统御上限 +${p.commandPerm}`);
  if (p.constructCapBonus) lines.push(`机关构装体上限 +${p.constructCapBonus}`);
  if (p.deploySpeedPct) lines.push(`召唤与布设速度 +${Math.round(p.deploySpeedPct)}%`);
  if (p.manaShieldRatio) lines.push(`法力护盾承伤分摊 +${Math.round(p.manaShieldRatio * 100)}%`);
  if (p.manaReservationEfficiency) lines.push(`光环法力保留效率 +${Math.round(p.manaReservationEfficiency * 100)}%`);
  if (p.magicFindPct) lines.push(`更佳魔法装备寻获率 +${Math.round(p.magicFindPct)}%`);
  if (p.permStats) {
    const ps: string[] = [];
    if (p.permStats.str) ps.push(`力量 +${p.permStats.str}`);
    if (p.permStats.dex) ps.push(`敏捷 +${p.permStats.dex}`);
    if (p.permStats.vit) ps.push(`体力 +${p.permStats.vit}`);
    if (p.permStats.ene) ps.push(`精力 +${p.permStats.ene}`);
    if (ps.length > 0) lines.push(ps.join(' · '));
  }
  if (p.hostReqReductionPct) lines.push(`装备属性需求降低 -${Math.round(p.hostReqReductionPct * 100)}%`);
  if (p.stage2Conversions && p.stage2Conversions.length > 0) {
    for (const e of p.stage2Conversions) {
      lines.push(`装备转伤：${Math.round(e.ratio * 100)}% ${ELEMENT_LABELS_ZH_V41[e.from]}转化为${ELEMENT_LABELS_ZH_V41[e.to]}`);
    }
  }
  if (p.allyAuraAuthorized) lines.push(`契约光环：赋予全队协同圣环`);
  if (p.grantedSelfBurn) lines.push(`灰烬苦修：激活自燃增伤领域`);
  if (p.grantedTrigger) {
    lines.push(
      `触发特效：${Math.round(p.grantedTrigger.baseChance * 100)}% 概率释放【${ELEMENT_LABELS_ZH_V41[p.grantedTrigger.element]}新星】(冷却 ${p.grantedTrigger.personalIcdFrames}帧)`,
    );
  }
  return lines;
}

export function formatSocketSummaryZhV41(sockets: readonly SocketSlotStateV41[], maxSockets: number): string {
  if (sockets.length === 0) return `未打孔 (上限 ${maxSockets} 孔)`;
  const parts = sockets.map((s) => {
    if (s.kind === 'empty') return '○空孔';
    if (s.kind === 'rune') return getFormalRuneByIdV41(s.runeId)?.label ?? s.runeId;
    if (s.kind === 'gem') return getFormalGemByIdV41(s.gemId)?.label ?? s.gemId;
    return s.jewel.label;
  });
  return `${sockets.length}/${maxSockets}孔 [${parts.join(' · ')}]`;
}

export function formatCompactItemSubtitleZhV41(it: EquipmentInstanceV41): string {
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const rar = RARITY_LABELS_ZH_V41[it.rarity] ?? it.rarity;
  const tier = TIER_LABELS_ZH_V41[it.tier] ?? it.tier;
  const slotZh = base?.allowedHeroSlots[0]
    ? HERO_SLOT_LABELS_ZH_V41[base.allowedHeroSlots[0]]
    : base?.allowedMercSlots?.[0]
      ? MERC_SLOT_LABELS_ZH_V41[base.allowedMercSlots[0]]
      : '装备';
  const effReqLv = computeItemEffectiveReqsAndPermV41(it, FORMAL_CATALOG_V41).effectiveReqLevel;
  const fp = it.corrupted ? '瓦尔封死' : `潜能 ${it.remainingFp}/${it.maxInitialFp}`;
  return `${rar} · ${tier}${slotZh} · 需Lv.${effReqLv} · ${fp}`;
}

export function renderFullItemTooltipHtmlV41(
  it: EquipmentInstanceV41,
  activeSetCounts: Readonly<Record<string, number>> = {},
): string {
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const catEntry = getEndgameCatalogEntryByIdV41(it.catalogRefId);
  const title = formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41);
  const reqLv = computeItemEffectiveReqsAndPermV41(it, FORMAL_CATALOG_V41).effectiveReqLevel;
  const reqParts = [`需等级 ${reqLv}`];
  if (base?.reqStats.str) reqParts.push(`需力量 ${base.reqStats.str}`);
  if (base?.reqStats.dex) reqParts.push(`需敏捷 ${base.reqStats.dex}`);
  if (base?.reqStats.vit) reqParts.push(`需体力 ${base.reqStats.vit}`);
  if (base?.reqStats.ene) reqParts.push(`需精力 ${base.reqStats.ene}`);

  const baseCarrierLines: string[] = [];
  if (base && base.basePhys > 0) baseCarrierLines.push(`基础物理伤害：${base.basePhys} (${base.baseFrames} 帧动作基底)`);
  if (base && base.baseArmor > 0) baseCarrierLines.push(`基础护甲：${base.baseArmor}`);
  if (base && base.baseBlockChance > 0) baseCarrierLines.push(`基础格挡率：${Math.round(base.baseBlockChance * 100)}%`);

  const implicitLines = formatPayloadLinesZhV41(base?.implicitPayload);
  const mechLines = catEntry ? [catEntry.mechanismLabel, ...formatPayloadLinesZhV41(catEntry.mechanismPayload)] : [];
  const rwDef = it.activeRunewordId ? ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === it.activeRunewordId) : null;
  const rwLines = it.runewordPayload ? formatPayloadLinesZhV41(it.runewordPayload) : [];
  const corruptLines = it.corruptionPayload ? formatPayloadLinesZhV41(it.corruptionPayload) : [];

  const affixHtml = it.affixes
    .map((a) => {
      const fam = getAffixFamilyByIdV41(a.affixId);
      const isT0 = it.isNaturalT0 && it.naturalT0AffixId === a.affixId;
      const tierBadge = isT0 ? '★T0太古' : `T${a.tier}`;
      const pText = formatPayloadLinesZhV41(a.payload).join('，') || fam?.label || a.affixId;
      return `<div class="${isT0 ? 'text-amber-300 font-bold' : 'text-sky-200'}">[${tierBadge}] ${escHtmlV41(pText)}</div>`;
    })
    .join('');

  let setHtml = '';
  if (it.setId) {
    const setDef = getThreePieceSetByIdV41(it.setId);
    if (setDef) {
      const cnt = activeSetCounts[it.setId] ?? 0;
      setHtml = `<div class="pt-1.5 mt-1.5 border-t border-stone-800 text-left space-y-0.5 text-[11px]">
        <div class="text-emerald-300 font-bold">${escHtmlV41(setDef.setLabel)} (已生效 ${cnt}/3 件)</div>
        <div class="${cnt >= 2 ? 'text-emerald-200' : 'text-stone-500'}">(2件套) ${escHtmlV41(setDef.twoPieceBonusLabel)}</div>
        <div class="${cnt >= 3 ? 'text-amber-300 font-semibold' : 'text-stone-500'}">(3件套) ${escHtmlV41(setDef.threePieceBonusLabel)}</div>
      </div>`;
    }
  }

  return `<div class="space-y-1.5 text-xs mono-num">
    <div class="font-bold text-sm ${rarityTextClassV41(it.rarity)}">${it.locked ? '🔒 ' : ''}${escHtmlV41(title)}</div>
    <div class="text-[11px] text-[#b8a78c]">${escHtmlV41(formatCompactItemSubtitleZhV41(it))}</div>
    <div class="text-[11px] text-stone-400">${escHtmlV41(reqParts.join(' · '))}</div>
    ${baseCarrierLines.length > 0 ? `<div class="text-[#e6d5b8]">${baseCarrierLines.map(escHtmlV41).join(' ｜ ')}</div>` : ''}
    ${implicitLines.length > 0 ? `<div class="text-stone-300">${implicitLines.map(escHtmlV41).join(' · ')}</div>` : ''}
    <div class="text-[11px] text-amber-200/90">${escHtmlV41(formatSocketSummaryZhV41(it.sockets, it.maxSockets))}${rwDef ? ` · 符语序列 ${rwDef.sequence.join('-')}` : ''}</div>
    ${mechLines.length > 0 ? `<div class="pt-1 border-t border-stone-800/80 text-amber-200 space-y-0.5">${mechLines.map((l) => `<div>✦ ${escHtmlV41(l)}</div>`).join('')}</div>` : ''}
    ${rwLines.length > 0 ? `<div class="pt-1 border-t border-stone-800/80 text-amber-300 space-y-0.5">${rwLines.map((l) => `<div>◈ ${escHtmlV41(l)}</div>`).join('')}</div>` : ''}
    ${affixHtml ? `<div class="pt-1 border-t border-stone-800/80 space-y-0.5">${affixHtml}</div>` : ''}
    ${corruptLines.length > 0 ? `<div class="text-rose-300 font-semibold">☣ 瓦尔异变：${corruptLines.map(escHtmlV41).join(' · ')}</div>` : ''}
    ${setHtml}
  </div>`;
}
