import { formatV46PayloadLinesZh } from '../../core-sim/v4/itemization/loadoutV46StatsHelper';
/**
 * PerpetualDusk V4.1 · Player-Facing Chinese Stat, Affix, Socket & Item Card Formatter
 * Shared across Main Inventory Inspector, Main Holy Grail 144 Sanctuary, and Main W01..W10 Altar Workshop.
 */

import { combatEffectLinesV41 } from '../../core-sim/v4/itemization/combatEffectsV41.js';
import {
  getV41EquipmentIconUri,
  getV41GemIconUri,
  getV41JewelIconUri,
  getV41RuneIconUri,
  rarityBorderClassV41,
  renderV41IconBoxHtml,
  renderV41InlineMiniIconHtml,
} from './v41IconRenderer';
import {
  ALL_36_RUNEWORDS_V41,
  computeItemEffectiveReqsAndPermV41,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  formatGrantedTriggerSummaryLineZhV48,
  normalizeLegacyGrantedTriggerV48,
  getAffixFamilyByIdV41,
  getEndgameCatalogEntryByIdV41,
  getFormalGemByIdV41,
  getFormalRuneByIdV41,
  getThreePieceSetByIdV41,
  HERO_SLOT_LABELS_ZH_V41,
  MERC_SLOT_LABELS_ZH_V41,
  RARITY_LABELS_ZH_V41,
  type ClassIdV4,
  type ElementV4,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type ItemBaseDefinitionV41,
  type ItemTierV41,
  type PrimarySlotIdV4,
  type SocketSlotStateV41,
} from '../../core-sim';

import { renderItemTriggerIndependentBoxHtmlV48 } from './v48TriggerInspectAndContribUi';

export function formatAffixTierLabelZhV43(internalTier: number, isT0 = false): string {
  if (isT0) return '★T0太古';
  const displayRank = Math.max(1, Math.min(5, 6 - Math.floor(internalTier || 1)));
  return `T${displayRank}`;
}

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

export const CLASS_LABELS_ZH_V41: Readonly<Record<ClassIdV4, string>> = Object.freeze({
  c1_elementalist: '元素法师',
  c2_necromancer: '死灵法师',
  c3_astromancer: '星界术士',
  c4_bloodsworn: '血誓战士',
  c5_paladin: '圣辉骑士',
  c6_assassin: '暮影刺客',
  c7_ranger: '逐风游侠',
  c8_druid: '荒野德鲁伊',
});

const SLOT_SKILL_LABELS_ZH_V41: Readonly<Record<PrimarySlotIdV4, string>> = {
  T: '战术技能',
  P: '起手技能',
  Q: '主攻技能',
  U: '终极强化技能',
};

export function escHtmlV41(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function rarityTextClassV41(rarity: string): string {
  if (rarity === 'unique') return 'q-unique';
  if (rarity === 'set' || rarity === 'monster_infrequent') return 'q-set text-emerald-300';
  if (rarity === 'runeword') return 'text-amber-400';
  if (rarity === 'crafted') return 'text-orange-300';
  if (rarity === 'rare') return 'q-rare';
  if (rarity === 'magic') return 'q-magic text-sky-300';
  return 'text-stone-200';
}

export function formatPayloadLinesZhV41(p?: EquipmentStatPayloadV41 | null, opts?: { readonly omitGrantedTriggerLine?: boolean }): string[] {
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
  if (p.clawBodyScale) lines.push(`野性变形兽爪基础倍率 +${Math.round(p.clawBodyScale * 100)}%`);
  if (p.clawBodyFlat) {
    p.clawBodyFlat.forEach((v, idx) => {
      if (v > 0) lines.push(`野性变形兽爪附加 +${Math.round(v)} 点${VEC6_NAMES_ZH[idx]}伤害`);
    });
  }
  if (p.spellAddedFlat) {
    const sf = p.spellAddedFlat;
    if (sf[1] > 0 && sf[1] === sf[2] && sf[2] === sf[3] && !sf[0] && !sf[4] && !sf[5]) {
      lines.push(`法术附加 +${Math.round(sf[1])} 点火焰/冰冷/闪电伤害`);
    } else if (sf[4] > 0 && sf[4] === sf[5] && !sf[0] && !sf[1] && !sf[2] && !sf[3]) {
      lines.push(`法术附加 +${Math.round(sf[4])} 点毒素与秘法伤害`);
    } else {
      sf.forEach((v, idx) => {
        if (v > 0) lines.push(`法术附加 +${Math.round(v)} 点${VEC6_NAMES_ZH[idx]}伤害`);
      });
    }
  }
  if (p.globalIncByElement) {
    const inc = p.globalIncByElement;
    if (inc[1] > 0 && inc[1] === inc[2] && inc[2] === inc[3] && inc[3] === inc[4] && inc[4] === inc[5] && !inc[0]) {
      lines.push(`全元素与毒秘伤害提高 +${Math.round(inc[1] * 100)}%`);
    } else if (inc[1] > 0 && inc[1] === inc[2] && inc[2] === inc[3] && !inc[0] && !inc[4] && !inc[5]) {
      lines.push(`火焰/冰冷/闪电伤害提高 +${Math.round(inc[1] * 100)}%`);
    } else if (inc[4] > 0 && inc[4] === inc[5] && !inc[0] && !inc[1] && !inc[2] && !inc[3]) {
      lines.push(`毒素与秘法伤害提高 +${Math.round(inc[4] * 100)}%`);
    } else {
      inc.forEach((v, idx) => {
        if (v > 0) lines.push(`${VEC6_NAMES_ZH[idx]}伤害提高 +${Math.round(v * 100)}%`);
      });
    }
  }
  lines.push(...combatEffectLinesV41(p), ...formatV46PayloadLinesZh(p));
  if (p.globalIasPct) lines.push(`全局攻击速度 +${Math.round(p.globalIasPct)}%`);
  if (p.globalFcrPct) lines.push(`施法速度 +${Math.round(p.globalFcrPct)}%`);
  if (p.globalFhrPct) lines.push(`受击后恢复速度 +${Math.round(p.globalFhrPct)}%`);
  if (p.moveSpeedPct) lines.push(`移动速度 +${Math.round(p.moveSpeedPct)}%`);
  if (p.globalCritChance) lines.push(`全局暴击率 +${(p.globalCritChance * 100).toFixed(1)}%`);
  if (p.globalCritMultiBonus) lines.push(`全局暴击伤害 +${Math.round(p.globalCritMultiBonus * 100)}%`);
  if (p.lifeOnHit) lines.push(`击中敌人回复 +${Math.round(p.lifeOnHit)} 点生命`);
  if (p.lifeLeechPct) lines.push(`攻击伤害生命偷取 +${Number(p.lifeLeechPct.toFixed(1))}%`);
  if (p.manaLeechPct) lines.push(`攻击伤害法力偷取 +${Number(p.manaLeechPct.toFixed(1))}%`);
  if (p.flatMaxLife) lines.push(`最大生命 +${Math.round(p.flatMaxLife)}`);
  if (p.flatMaxMana) lines.push(`最大法力 +${Math.round(p.flatMaxMana)}`);
  if (p.incMaxManaPct) lines.push(`最大法力上限 ${p.incMaxManaPct > 0 ? '+' : ''}${Math.round(p.incMaxManaPct * 100)}%`);
  if (p.lifeRegenPerSec) lines.push(`每秒生命回复 +${p.lifeRegenPerSec.toFixed(1)}`);
  if (p.manaRegenPerSec) lines.push(`每秒法力回复 +${p.manaRegenPerSec.toFixed(1)}`);
  if (p.flatArmor) lines.push(`护甲值 +${Math.round(p.flatArmor)}`);
  if (p.physDrPct) lines.push(`物理伤害减免 +${Math.round(p.physDrPct * 100)}%`);
  if (p.physVuln) lines.push(`受到的物理伤害 +${Math.round(p.physVuln * 100)}%`);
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
    const sp = p.sourcePenetration;
    if (sp[1] > 0 && sp[1] === sp[2] && sp[2] === sp[3] && sp[3] === sp[4] && sp[4] === sp[5] && !sp[0]) {
      lines.push(`无视敌人 ${Math.round(sp[1])}% 全元素与毒秘抗性`);
    } else {
      for (let i = 0; i <= 5; i++) {
        if (sp[i]) lines.push(`无视敌人 ${Math.round(sp[i])}% ${VEC6_NAMES_ZH[i]}抗性`);
      }
    }
  }
  if (p.sunderElement) lines.push(`破除敌人【${ELEMENT_LABELS_ZH_V41[p.sunderElement]}】免疫（压至 95% 抗性上限）`);
  if (p.allPrimarySkills) lines.push(`所有主专精技能等级 +${p.allPrimarySkills}`);
  if (p.classPrimarySkills) {
    const entries = Object.entries(p.classPrimarySkills).filter(([, v]) => (v ?? 0) > 0) as [ClassIdV4, number][];
    if (entries.length > 0) {
      const names = entries.map(([cid]) => CLASS_LABELS_ZH_V41[cid] ?? cid).join('/');
      lines.push(`${names}主专精技能等级 +${entries[0][1]}`);
    }
  }
  if (p.primarySlotSkills) {
    const entries = Object.entries(p.primarySlotSkills).filter(([, v]) => (v ?? 0) > 0) as [PrimarySlotIdV4, number][];
    if (entries.length > 0) {
      const names = entries.map(([sid]) => SLOT_SKILL_LABELS_ZH_V41[sid] ?? sid).join('/');
      lines.push(`${names}等级 +${entries[0][1]}`);
    }
  }
  if (p.inheritanceSkillBonus) lines.push(`副专精传承技能等级 +${p.inheritanceSkillBonus}`);
  if (p.commandPerm) lines.push(`永久统御上限 +${p.commandPerm}`);
  if (p.summonDamageInc) lines.push(`召唤物伤害提高 +${Math.round(p.summonDamageInc * 100)}%`);
  if (p.summonIasPct) lines.push(`召唤物攻击速度 +${Math.round(p.summonIasPct)}%`);
  if (p.summonLifeInc) lines.push(`召唤物最大生命 +${Math.round(p.summonLifeInc * 100)}%`);
  if (p.constructCapBonus) lines.push(`机关构装体上限 +${p.constructCapBonus}`);
  if (p.deploySpeedPct) lines.push(`召唤与布设速度 +${Math.round(p.deploySpeedPct)}%`);
  if (p.manaShieldRatio) lines.push(`法力护盾分担的伤害比例 +${Math.round(p.manaShieldRatio * 100)}%`);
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
    const grouped = new Map<string, ElementV4[]>();
    for (const e of p.stage2Conversions) {
      const k = `${e.to}:${Math.round(e.ratio * 100)}`;
      const arr = grouped.get(k) ?? [];
      if (!arr.includes(e.from)) arr.push(e.from);
      grouped.set(k, arr);
    }
    for (const [k, froms] of grouped.entries()) {
      const [to, pctStr] = k.split(':');
      const srcLabel = froms.length >= 5 && to === 'phys' ? '全元素与毒秘' : froms.map((f) => ELEMENT_LABELS_ZH_V41[f]).join('/');
      lines.push(`装备转伤：${pctStr}% ${srcLabel}转化为${ELEMENT_LABELS_ZH_V41[to as ElementV4]}`);
    }
  }
  if (p.allyAuraAuthorized) lines.push(`契约光环：赋予全队协同圣环`);
  if (p.grantedSelfBurn) lines.push(`灰烬苦修：激活自燃增伤领域`);
  if (p.grantedTrigger && !opts?.omitGrantedTriggerLine) {
    lines.push(formatGrantedTriggerSummaryLineZhV48(normalizeLegacyGrantedTriggerV48(p.grantedTrigger)));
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

const WEAPON_TYPES_ZH: Readonly<Record<string, string>> = {
  one_hand_sword: '剑', one_hand_axe: '斧', one_hand_mace: '锤', scepter: '权杖', dagger: '匕首', claw: '拳爪', wand: '法杖',
  two_hand_sword: '巨剑', two_hand_axe: '巨斧', two_hand_mace: '战槌', polearm: '长柄', spear_melee: '长矛', staff: '长杖',
  bow: '弓', heavy_crossbow: '重弩', hand_crossbow: '手弩', javelin: '投枪', throwing_knife: '飞刀', throwing_axe: '飞斧',
};

const OFFHAND_SUBTYPES_ZH: Readonly<Record<string, string>> = {
  caster_focus: '副手法器',
  quiver: '远程箭袋',
  light_shield: '单手轻盾',
  round_shield: '单手圆盾',
  tower_shield: '单手塔盾',
};

/**
 * Formats an explicit handedness & subtype tag for any weapon, caster staff/wand, or off-hand base.
 * Examples:
 * - `staff` (`星穹长杖`): `双手长杖（占用副手）`
 * - `wand`: `单手法杖`
 * - `bow`: `双手弓（可配箭袋）`
 * - `two_hand_sword`: `双手巨剑（占用副手）`
 * - `one_hand_sword`: `单手剑`
 * - `caster_focus`: `副手法器`
 */
export function formatBaseHandednessTagZhV43(
  base?: Pick<ItemBaseDefinitionV41, 'category' | 'twoHanded' | 'actionBaseKind' | 'label' | 'allowedHeroSlots'> | null,
  compact = false,
): string {
  if (!base) return '';
  const wepType = WEAPON_TYPES_ZH[base.category];
  if (wepType || base.actionBaseKind === 'W') {
    const typeName = wepType ?? base.label;
    const handPrefix = base.twoHanded ? '双手' : '单手';
    if (compact) return `${handPrefix}${typeName}`;
    if (base.category === 'bow' || base.category === 'heavy_crossbow') {
      return `${handPrefix}${typeName}（可配箭袋）`;
    }
    return base.twoHanded ? `${handPrefix}${typeName}（占用副手）` : `${handPrefix}${typeName}`;
  }
  return OFFHAND_SUBTYPES_ZH[base.category] ?? '';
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
  const handTag = formatBaseHandednessTagZhV43(base);
  const weapon = handTag ? ` · ${handTag}` : '';
  return `${rar} · ${tier}${slotZh}${weapon} · 需Lv.${effReqLv} · ${fp}`;
}

export function renderFullItemTooltipHtmlV41(
  it: EquipmentInstanceV41,
  activeSetCounts: Readonly<Record<string, number>> = {},
  wear?: import('../../core-sim').SlotWearDiagnosticV41<string>,
  actor: 'hero' | 'merc' = 'hero',
): string {
  const base = FORMAL_CATALOG_V41.getBaseById(it.baseId);
  const catEntry = getEndgameCatalogEntryByIdV41(it.catalogRefId);
  const title = formatEquipmentDisplayNameV41(it, FORMAL_CATALOG_V41);
  const { effectiveReqStats: req, effectiveReqLevel } = computeItemEffectiveReqsAndPermV41(it, FORMAL_CATALOG_V41);
  const requirement = (label: string, need: number, missing = 0) =>
    `<span class="${missing > 0 ? 'text-red-300 font-semibold' : 'text-stone-400'}">${label} ${need}${missing > 0 ? `（还差 ${missing}）` : ''}</span>`;
  const reqParts = [escHtmlV41(`物品等级 ${it.itemLevel}`), requirement('需等级', effectiveReqLevel, wear?.missingLevel)];
  for (const [key, label] of [['str', '力量'], ['dex', '敏捷'], ['vit', '体力'], ['ene', '精力']] as const) {
    if (req[key]) reqParts.push(requirement(`需${label}`, req[key], wear?.missingStats[key]));
  }

  const baseCarrierLines: string[] = [];
  const handTag = formatBaseHandednessTagZhV43(base);
  if (base && base.basePhys > 0) {
    const handNote = handTag ? ` · ${handTag}` : '';
    baseCarrierLines.push(`基础物理伤害：${base.basePhys} (${base.baseFrames} 帧动作基底${handNote})`);
  } else if (base && (base.category === 'staff' || base.category === 'wand')) {
    const offNote = base.twoHanded ? '双手握持 · 占用副手槽位' : '单手握持 · 可配副手法器或护盾';
    baseCarrierLines.push(`主手：${formatBaseHandednessTagZhV43(base, true)}（基础施法耗时 ${(base.baseFrames / 25).toFixed(2)} 秒 · ${offNote}）`);
  } else if (base && base.category === 'caster_focus') {
    baseCarrierLines.push('副手：秘术法器（需搭配单手主手武器）');
  } else if (base && base.category === 'quiver') {
    baseCarrierLines.push('副手：战术箭袋（可搭配双手弓或双手重弩）');
  }
  if (base && base.baseArmor > 0) baseCarrierLines.push(`基础护甲：${base.baseArmor}`);
  if (base && base.baseBlockChance > 0) baseCarrierLines.push(`基础格挡率：${Math.round(base.baseBlockChance * 100)}%`);

  const implicitLines = formatPayloadLinesZhV41(base?.implicitPayload, { omitGrantedTriggerLine: true });
  const mechLines = catEntry ? formatPayloadLinesZhV41(catEntry.mechanismPayload, { omitGrantedTriggerLine: true }) : [];
  const rwDef = it.activeRunewordId ? ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === it.activeRunewordId) : null;
  const rwLines = it.runewordPayload ? formatPayloadLinesZhV41(it.runewordPayload, { omitGrantedTriggerLine: true }) : [];
  const corruptLines = it.corruptionPayload ? formatPayloadLinesZhV41(it.corruptionPayload, { omitGrantedTriggerLine: true }) : [];
  const triggerBoxHtml = renderItemTriggerIndependentBoxHtmlV48(it, activeSetCounts, wear, actor);

  const affixHtml = it.affixes
    .map((a) => {
      const fam = getAffixFamilyByIdV41(a.affixId);
      const isT0 = it.isNaturalT0 && it.naturalT0AffixId === a.affixId;
      const tierBadge = formatAffixTierLabelZhV43(a.tier, isT0);
      const pText = formatPayloadLinesZhV41(a.payload, { omitGrantedTriggerLine: true }).join('，') || fam?.label || a.affixId;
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
        <div class="${cnt >= 2 ? 'text-emerald-200' : 'text-stone-500'}">(2件套) ${escHtmlV41(formatPayloadLinesZhV41(setDef.twoPieceBonus).join(' · '))}</div>
        <div class="${cnt >= 3 ? 'text-amber-300 font-semibold' : 'text-stone-500'}">(3件套) ${escHtmlV41(formatPayloadLinesZhV41(setDef.threePieceBonus).join(' · '))}</div>
      </div>`;
    }
  }

  const itemIconHtml = renderV41IconBoxHtml(
    getV41EquipmentIconUri(it.baseId, it.rarity),
    'w-11 h-11',
    'w-9 h-9',
    rarityBorderClassV41(it.activeRunewordId ? 'runeword' : it.rarity),
  );
  const socketChipsHtml = it.sockets.length > 0
    ? `<div class="flex flex-wrap items-center gap-1 pt-0.5">${it.sockets.map((s) => {
        if (s.kind === 'empty') return `<span class="px-1.5 py-0.5 rounded bg-stone-950 border border-stone-700 text-[10px] text-stone-400">○ 空孔</span>`;
        if (s.kind === 'rune') {
          const rLbl = getFormalRuneByIdV41(s.runeId)?.label ?? s.runeId;
          return `<span class="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-[10px] text-amber-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41RuneIconUri(s.runeId), 'w-3.5 h-3.5')}${escHtmlV41(rLbl)}</span>`;
        }
        if (s.kind === 'gem') {
          const gLbl = getFormalGemByIdV41(s.gemId)?.label ?? s.gemId;
          return `<span class="px-1.5 py-0.5 rounded bg-sky-950/60 border border-sky-600/60 text-[10px] text-sky-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41GemIconUri(s.gemId), 'w-3.5 h-3.5')}${escHtmlV41(gLbl)}</span>`;
        }
        return `<span class="px-1.5 py-0.5 rounded bg-fuchsia-950/60 border border-fuchsia-600/60 text-[10px] text-fuchsia-200 inline-flex items-center gap-1">${renderV41InlineMiniIconHtml(getV41JewelIconUri(s.jewel.rarity, s.jewel.label), 'w-3.5 h-3.5')}${escHtmlV41(s.jewel.label)}</span>`;
      }).join('')}</div>`
    : '';

  return `<div class="space-y-1.5 text-xs mono-num">
    <div class="flex items-start gap-2.5">
      ${itemIconHtml}
      <div class="min-w-0 flex-1 space-y-0.5">
        <div class="font-bold text-sm ${rarityTextClassV41(it.rarity)}">${it.locked ? '🔒 ' : ''}${escHtmlV41(title)}</div>
        <div class="text-[11px] text-[#b8a78c]">${escHtmlV41(formatCompactItemSubtitleZhV41(it))}</div>
        <div class="text-[11px] text-stone-400">${reqParts.join(' · ')}</div>
      </div>
    </div>
    ${baseCarrierLines.length > 0 ? `<div class="text-[#e6d5b8]">${baseCarrierLines.map(escHtmlV41).join(' ｜ ')}</div>` : ''}
    ${implicitLines.length > 0 ? `<div class="text-stone-300">${implicitLines.map(escHtmlV41).join(' · ')}</div>` : ''}
    <div class="text-[11px] text-amber-200/90">${escHtmlV41(formatSocketSummaryZhV41(it.sockets, it.maxSockets))}${rwDef ? ` · 符语序列 ${rwDef.sequence.join('-')}` : ''}</div>
    ${socketChipsHtml}
    ${mechLines.length > 0 ? `<div class="pt-1 border-t border-stone-800/80 text-amber-200 space-y-0.5">${mechLines.map((l) => `<div>✦ ${escHtmlV41(l)}</div>`).join('')}</div>` : ''}
    ${rwLines.length > 0 ? `<div class="pt-1 border-t border-stone-800/80 text-amber-300 space-y-0.5">${rwLines.map((l) => `<div>◈ ${escHtmlV41(l)}</div>`).join('')}</div>` : ''}
    ${affixHtml ? `<div class="pt-1 border-t border-stone-800/80 space-y-0.5">${affixHtml}</div>` : ''}
    ${corruptLines.length > 0 ? `<div class="text-rose-300 font-semibold">☣ 瓦尔异变：${corruptLines.map(escHtmlV41).join(' · ')}</div>` : ''}
    ${triggerBoxHtml}
    ${setHtml}
  </div>`;
}
