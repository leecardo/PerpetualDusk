/**
 * PerpetualDusk V4.9.0 (M04, M07) · Pure Zero-DOM Jewel Attribute Formatter, Search Alias Indexer & Sort Comparators
 * Enforces <= 2 decimal trimmed percentages, 6-element / 3-speed exact equality merge rules,
 * zero-UID search indexing with Chinese/abbreviation aliases, and formal 7-pool rare affix counting.
 */

import {
  formatGrantedTriggerSummaryLineZhV48,
  normalizeLegacyGrantedTriggerV48,
  type EquipmentStatPayloadV41,
  type JewelInstanceV41,
} from '../../../core-sim';
import { combatEffectLinesV41 } from '../../../core-sim/v4/itemization/combatEffectsV41';
import { formatV46PayloadLinesZh } from '../../../core-sim/v4/itemization/loadoutV46StatsHelper';

export type JewelRarityFilterV48 = 'all' | 'unique' | 'rare';
export type JewelStatTagV48 = 'all' | 'offense' | 'defense' | 'resist' | 'speed' | 'skill';
export type JewelSortModeV49 =
  | 'default'
  | 'req_level_desc'
  | 'all_damage_desc'
  | 'ias_desc'
  | 'max_single_res_desc'
  | 'wallet_order_desc'
  | 'rare_affix_count_desc';

export const JEWEL_SORT_OPTIONS_V49: readonly { readonly value: JewelSortModeV49; readonly labelZh: string }[] = [
  { value: 'default', labelZh: '排序：默认（刻面优先）' },
  { value: 'req_level_desc', labelZh: '排序：需求等级降序' },
  { value: 'all_damage_desc', labelZh: '排序：全伤害降序' },
  { value: 'ias_desc', labelZh: '排序：攻击速度降序' },
  { value: 'max_single_res_desc', labelZh: '排序：最高单项抗性降序' },
  { value: 'wallet_order_desc', labelZh: '排序：入匣顺序（后入在前）' },
  { value: 'rare_affix_count_desc', labelZh: '排序：亮金词缀数降序' },
];

const VEC6_NAMES_ZH = ['物理', '火焰', '冰冷', '闪电', '毒素', '秘法'] as const;
const RES_SHORT_ALIASES = ['', '火抗 火焰抗性', '冰抗 冰冷抗性', '电抗 雷抗 闪电抗性', '毒抗 毒素抗性', '秘抗 秘法抗性'] as const;

export interface JewelStatRowZhV49 {
  readonly labelZh: string;
  readonly valueZh: string;
  readonly fullLineZh: string;
}

export interface PrecomputedJewelMetaV49 {
  readonly groupKey: string;
  readonly statRows: readonly JewelStatRowZhV49[];
  readonly statLines: readonly string[];
  readonly statSummary: string;
  readonly statTags: readonly Exclude<JewelStatTagV48, 'all'>[];
  readonly searchText: string;
  readonly allDamageRatio: number | null;
  readonly iasPct: number | null;
  readonly maxSingleResPct: number | null;
  readonly rareAffixCount: number | null;
}

export function formatTrimmedJewelNumberV49(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return String(Number(rounded.toFixed(2)));
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = canonicalizeValue(v);
    }
    return out;
  }
  return value;
}

export function canonicalJewelAttributeKeyV48(j: JewelInstanceV41): string {
  return JSON.stringify([
    j.rarity,
    j.label,
    j.reqLevel,
    j.uniqueJewelFamilyId ?? '',
    canonicalizeValue(j.payload),
  ]);
}

export function classifyJewelStatTagsV48(j: JewelInstanceV41): readonly Exclude<JewelStatTagV48, 'all'>[] {
  const p = j.payload;
  const tags: Exclude<JewelStatTagV48, 'all'>[] = [];
  const hasPosVec = (v?: readonly number[]) => Array.isArray(v) && v.some((n) => n > 0);
  if (
    (p.localEd ?? 0) > 0 || hasPosVec(p.localFlat) || hasPosVec(p.spellAddedFlat) ||
    hasPosVec(p.globalIncByElement) || hasPosVec(p.sourcePenetration) ||
    (p.localCritChance ?? 0) > 0 || (p.globalCritChance ?? 0) > 0 || (p.globalCritMultiBonus ?? 0) > 0 ||
    (p.ailmentMagnitudePct ?? 0) > 0 || (p.summonDamageInc ?? 0) > 0 || (p.fieldAndConstructInc ?? 0) > 0 ||
    (p.clawBodyScale ?? 0) > 0 || hasPosVec(p.clawBodyFlat) ||
    (p.stage2Conversions?.length ?? 0) > 0 || Boolean(p.grantedTrigger)
  ) tags.push('offense');
  if (
    (p.flatMaxLife ?? 0) > 0 || (p.flatArmor ?? 0) > 0 || (p.incMaxManaPct ?? 0) > 0 ||
    (p.physDrPct ?? 0) > 0 || (p.dodgeChance ?? 0) > 0 || (p.weaponParryChance ?? 0) > 0 ||
    (p.localBlockBonus ?? 0) > 0 || (p.lifeRegenPerSec ?? 0) > 0 || (p.lifeOnHit ?? 0) > 0 ||
    (p.lifeLeechPct ?? 0) > 0 || (p.manaLeechPct ?? 0) > 0 || (p.flatMaxMana ?? 0) > 0 ||
    (p.manaRegenPerSec ?? 0) > 0 || (p.manaShieldRatio ?? 0) > 0 || (p.dotMitigationPct ?? 0) > 0 ||
    (p.curseResistPct ?? 0) > 0 || (p.selfBurnDrainReductionPct ?? 0) > 0 || (p.manaTacticalFloorPct ?? 0) > 0
  ) tags.push('defense');
  if (hasPosVec(p.resistances) || hasPosVec(p.maxResBonus)) tags.push('resist');
  if (
    (p.localIasPct ?? 0) > 0 || (p.globalIasPct ?? 0) > 0 || (p.globalFcrPct ?? 0) > 0 ||
    (p.moveSpeedPct ?? 0) > 0 || (p.globalFhrPct ?? 0) > 0 || (p.deploySpeedPct ?? 0) > 0 ||
    (p.poisonFasterTickPct ?? 0) > 0 || (p.projectileSpeedPct ?? 0) > 0
  ) tags.push('speed');
  if (
    (p.allPrimarySkills ?? 0) > 0 || Boolean(p.classPrimarySkills) || Boolean(p.primarySlotSkills) ||
    (p.inheritanceSkillBonus ?? 0) > 0 || (p.commandPerm ?? 0) > 0 || (p.constructCapBonus ?? 0) > 0 ||
    (p.magicFindPct ?? 0) > 0 || Boolean(p.permStats) || (p.hostReqReductionPct ?? 0) > 0 ||
    (p.manaReservationEfficiency ?? 0) > 0 || (p.heatDissipationPct ?? 0) > 0 || (p.cursePotencyPct ?? 0) > 0
  ) tags.push('skill');
  return tags;
}

function mkRow(labelZh: string, valueZh: string): JewelStatRowZhV49 {
  return { labelZh, valueZh, fullLineZh: valueZh ? `${labelZh} ${valueZh}` : labelZh };
}

function pushRemainingJewelRowsV49(p: EquipmentStatPayloadV41, rows: JewelStatRowZhV49[]): void {
  if (p.localEd) rows.push(mkRow('该装备物理伤害提高', `+${formatTrimmedJewelNumberV49(p.localEd * 100)}%`));
  if (p.localFlat) {
    p.localFlat.forEach((v, idx) => { if (v > 0) rows.push(mkRow(`附加${VEC6_NAMES_ZH[idx]}基础伤害`, `+${formatTrimmedJewelNumberV49(v)}`)); });
  }
  if (p.spellAddedFlat) {
    p.spellAddedFlat.forEach((v, idx) => { if (v > 0) rows.push(mkRow(`法术附加${VEC6_NAMES_ZH[idx]}伤害`, `+${formatTrimmedJewelNumberV49(v)}`)); });
  }
  if (p.clawBodyFlat) {
    p.clawBodyFlat.forEach((v, idx) => { if (v > 0) rows.push(mkRow(`野性变形兽爪附加${VEC6_NAMES_ZH[idx]}伤害`, `+${formatTrimmedJewelNumberV49(v)}`)); });
  }
  for (const line of combatEffectLinesV41(p)) rows.push(splitFormattedLineToRow(line));
  for (const line of formatV46PayloadLinesZh(p)) rows.push(splitFormattedLineToRow(line));
  if (p.globalFhrPct) rows.push(mkRow('受击后恢复速度', `+${formatTrimmedJewelNumberV49(p.globalFhrPct)}%`));
  if (p.moveSpeedPct) rows.push(mkRow('移动速度', `+${formatTrimmedJewelNumberV49(p.moveSpeedPct)}%`));
  if (p.globalCritChance) rows.push(mkRow('全局暴击率', `+${formatTrimmedJewelNumberV49(p.globalCritChance * 100)}%`));
  if (p.globalCritMultiBonus) rows.push(mkRow('全局暴击伤害', `+${formatTrimmedJewelNumberV49(p.globalCritMultiBonus * 100)}%`));
  if (p.lifeOnHit) rows.push(mkRow('击中敌人回复生命', `+${formatTrimmedJewelNumberV49(p.lifeOnHit)}`));
  if (p.lifeLeechPct) rows.push(mkRow('攻击伤害生命偷取', `+${formatTrimmedJewelNumberV49(p.lifeLeechPct)}%`));
  if (p.manaLeechPct) rows.push(mkRow('攻击伤害法力偷取', `+${formatTrimmedJewelNumberV49(p.manaLeechPct)}%`));
  if (p.flatMaxLife) rows.push(mkRow('最大生命', `+${formatTrimmedJewelNumberV49(p.flatMaxLife)}`));
  if (p.flatMaxMana) rows.push(mkRow('最大法力', `+${formatTrimmedJewelNumberV49(p.flatMaxMana)}`));
  if (p.incMaxManaPct) rows.push(mkRow('最大法力上限', `+${formatTrimmedJewelNumberV49(p.incMaxManaPct * 100)}%`));
  if (p.lifeRegenPerSec) rows.push(mkRow('每秒生命回复', `+${formatTrimmedJewelNumberV49(p.lifeRegenPerSec)}`));
  if (p.manaRegenPerSec) rows.push(mkRow('每秒法力回复', `+${formatTrimmedJewelNumberV49(p.manaRegenPerSec)}`));
  if (p.flatArmor) rows.push(mkRow('护甲值', `+${formatTrimmedJewelNumberV49(p.flatArmor)}`));
  if (p.physDrPct) rows.push(mkRow('物理伤害减免', `+${formatTrimmedJewelNumberV49(p.physDrPct * 100)}%`));
  if (p.dodgeChance) rows.push(mkRow('闪避率', `+${formatTrimmedJewelNumberV49(p.dodgeChance * 100)}%`));
  if (p.weaponParryChance) rows.push(mkRow('兵刃招架率', `+${formatTrimmedJewelNumberV49(p.weaponParryChance * 100)}%`));
  if (p.localBlockBonus) rows.push(mkRow('盾牌格挡率提高', `+${formatTrimmedJewelNumberV49(p.localBlockBonus * 100)}%`));
  if (p.maxResBonus) {
    for (let i = 1; i <= 5; i++) {
      if (p.maxResBonus[i]) rows.push(mkRow(`最大${VEC6_NAMES_ZH[i]}抗性上限`, `+${formatTrimmedJewelNumberV49(p.maxResBonus[i])}%`));
    }
  }
  if (p.allPrimarySkills) rows.push(mkRow('所有主专精技能等级', `+${p.allPrimarySkills}`));
  if (p.inheritanceSkillBonus) rows.push(mkRow('副专精传承技能等级', `+${p.inheritanceSkillBonus}`));
  if (p.commandPerm) rows.push(mkRow('永久统御上限', `+${p.commandPerm}`));
  if (p.summonDamageInc) rows.push(mkRow('召唤物伤害提高', `+${formatTrimmedJewelNumberV49(p.summonDamageInc * 100)}%`));
  if (p.constructCapBonus) rows.push(mkRow('机关构装体上限', `+${p.constructCapBonus}`));
  if (p.manaShieldRatio) rows.push(mkRow('法力护盾分担伤害比例', `+${formatTrimmedJewelNumberV49(p.manaShieldRatio * 100)}%`));
  if (p.manaReservationEfficiency) rows.push(mkRow('光环法力保留效率', `+${formatTrimmedJewelNumberV49(p.manaReservationEfficiency * 100)}%`));
  if (p.magicFindPct) rows.push(mkRow('更佳魔法装备寻获率', `+${formatTrimmedJewelNumberV49(p.magicFindPct)}%`));
  if (p.permStats) {
    if (p.permStats.str) rows.push(mkRow('力量', `+${p.permStats.str}`));
    if (p.permStats.dex) rows.push(mkRow('敏捷', `+${p.permStats.dex}`));
    if (p.permStats.vit) rows.push(mkRow('体力', `+${p.permStats.vit}`));
    if (p.permStats.ene) rows.push(mkRow('精力', `+${p.permStats.ene}`));
  }
  if (p.grantedTrigger) {
    rows.push(mkRow(formatGrantedTriggerSummaryLineZhV48(normalizeLegacyGrantedTriggerV48(p.grantedTrigger)), ''));
  }
}

export function isSixElemEqualAllDamageV49(inc?: readonly number[] | null): boolean {
  return Boolean(inc && inc.length === 6 && inc[0] > 0 && inc.every((v) => v === inc[0]));
}

export function isThreeSpeedsEqualV49(p: EquipmentStatPayloadV41): boolean {
  return Boolean((p.globalIasPct ?? 0) > 0 && p.globalIasPct === p.globalFcrPct && p.globalIasPct === p.deploySpeedPct);
}

function splitFormattedLineToRow(line: string): JewelStatRowZhV49 {
  const m = /^(.*?)\s+([+-]\d+(?:\.\d+)?%?(?:\/秒)?)$/.exec(line.trim());
  if (m && m[1] && !m[1].includes('：')) return { labelZh: m[1], valueZh: m[2], fullLineZh: line };
  return { labelZh: line, valueZh: '', fullLineZh: line };
}

export function formatJewelStatRowsZhV49(p?: EquipmentStatPayloadV41 | null): readonly JewelStatRowZhV49[] {
  if (!p) return [];
  const rows: JewelStatRowZhV49[] = [];
  if (p.globalIncByElement) {
    const inc = p.globalIncByElement;
    if (isSixElemEqualAllDamageV49(inc)) {
      rows.push(mkRow('全伤害提高', `+${formatTrimmedJewelNumberV49(inc[0] * 100)}%`));
    } else if (!inc[0] && inc[1] > 0 && inc[1] === inc[2] && inc[2] === inc[3] && inc[3] === inc[4] && inc[4] === inc[5]) {
      rows.push(mkRow('全元素与毒秘伤害提高', `+${formatTrimmedJewelNumberV49(inc[1] * 100)}%`));
    } else {
      for (let i = 0; i < 6; i++) {
        if ((inc[i] ?? 0) > 0) rows.push(mkRow(`${VEC6_NAMES_ZH[i]}伤害提高`, `+${formatTrimmedJewelNumberV49(inc[i] * 100)}%`));
      }
    }
  }
  if (isThreeSpeedsEqualV49(p)) {
    rows.push(mkRow('攻击 / 施法 / 布设速度', `+${formatTrimmedJewelNumberV49(p.globalIasPct!)}%`));
  } else {
    if (p.localIasPct) rows.push(mkRow('攻击速度提高', `+${formatTrimmedJewelNumberV49(p.localIasPct)}%`));
    if (p.globalIasPct) rows.push(mkRow('攻击速度', `+${formatTrimmedJewelNumberV49(p.globalIasPct)}%`));
    if (p.globalFcrPct) rows.push(mkRow('施法速度', `+${formatTrimmedJewelNumberV49(p.globalFcrPct)}%`));
    if (p.deploySpeedPct) rows.push(mkRow('召唤与布设速度', `+${formatTrimmedJewelNumberV49(p.deploySpeedPct)}%`));
  }
  if (p.clawBodyScale) rows.push(mkRow('野性变形兽爪基础倍率', `+${formatTrimmedJewelNumberV49(p.clawBodyScale * 100)}%`));
  if (p.resistances) {
    const r = p.resistances;
    if (r[1] && r[1] === r[2] && r[2] === r[3] && r[3] === r[4] && r[4] === r[5] && !r[0]) {
      rows.push(mkRow('全元素与秘法抗性', `${r[1] >= 0 ? '+' : ''}${formatTrimmedJewelNumberV49(r[1])}%`));
    } else if (r[1] && r[1] === r[2] && r[2] === r[3] && r[3] === r[4] && !r[5]) {
      rows.push(mkRow('全元素抗性', `${r[1] >= 0 ? '+' : ''}${formatTrimmedJewelNumberV49(r[1])}%`));
    } else {
      for (let i = 1; i <= 5; i++) {
        if (r[i]) rows.push(mkRow(`${VEC6_NAMES_ZH[i]}抗性`, `${r[i] >= 0 ? '+' : ''}${formatTrimmedJewelNumberV49(r[i])}%`));
      }
    }
  }
  if (p.sourcePenetration) {
    const sp = p.sourcePenetration;
    if (!sp[0] && sp[1] > 0 && sp[1] === sp[2] && sp[2] === sp[3] && sp[3] === sp[4] && sp[4] === sp[5]) {
      rows.push(mkRow('无视敌人全元素与毒秘抗性', `${formatTrimmedJewelNumberV49(sp[1])}%`));
    } else {
      for (let i = 0; i < 6; i++) {
        if (sp[i]) rows.push(mkRow(`无视敌人${VEC6_NAMES_ZH[i]}抗性`, `${formatTrimmedJewelNumberV49(sp[i])}%`));
      }
    }
  }
  if (p.hostReqReductionPct) rows.push(mkRow('装备属性需求降低', `-${formatTrimmedJewelNumberV49(p.hostReqReductionPct * 100)}%`));
  pushRemainingJewelRowsV49(p, rows);
  return rows;
}

export function formatJewelPayloadLinesZhV49(p?: EquipmentStatPayloadV41 | null): readonly string[] {
  return formatJewelStatRowsZhV49(p).map((r) => r.fullLineZh);
}

const HANDLED_POOL_KEYS = new Set([
  'globalIncByElement', 'globalIasPct', 'globalFcrPct', 'deploySpeedPct',
  'resistances', 'commandPerm', 'clawBodyScale', 'hostReqReductionPct',
  'flatMaxLife', 'flatArmor', 'lifeRegenPerSec',
]);

export function countRareJewelAffixPoolsV49(p: EquipmentStatPayloadV41): number {
  let count = 0;
  if (p.globalIncByElement && p.globalIncByElement.some((v) => v !== 0)) count += 1;
  if (isThreeSpeedsEqualV49(p)) count += 1;
  else {
    if ((p.globalIasPct ?? 0) !== 0) count += 1;
    if ((p.globalFcrPct ?? 0) !== 0) count += 1;
    if ((p.deploySpeedPct ?? 0) !== 0) count += 1;
  }
  if (p.resistances && p.resistances.some((v) => v !== 0)) count += 1;
  if ((p.commandPerm ?? 0) !== 0) count += 1;
  if ((p.clawBodyScale ?? 0) !== 0) count += 1;
  if ((p.hostReqReductionPct ?? 0) !== 0) count += 1;
  if ((p.flatMaxLife ?? 0) !== 0 || (p.flatArmor ?? 0) !== 0 || (p.lifeRegenPerSec ?? 0) !== 0) count += 1;
  for (const [k, v] of Object.entries(p)) {
    if (HANDLED_POOL_KEYS.has(k) || v === undefined || v === null || v === false || v === 0) continue;
    if (Array.isArray(v) && v.every((x) => x === 0)) continue;
    count += 1;
  }
  return count;
}

function buildJewelSearchTextV49(j: JewelInstanceV41, statLines: readonly string[]): string {
  const p = j.payload;
  const parts: string[] = [
    j.label,
    `lv.${j.reqLevel}`,
    `lv${j.reqLevel}`,
    j.rarity === 'unique' ? '独特 刻面 彩虹刻面 unique' : '亮金 稀有 rare',
    ...statLines,
  ];
  if ((p.globalIasPct ?? 0) > 0 || (p.localIasPct ?? 0) > 0) parts.push('攻速 攻击速度 全局攻击速度 ias');
  if ((p.globalFcrPct ?? 0) > 0) parts.push('施速 施法速度 fcr');
  if ((p.deploySpeedPct ?? 0) > 0) parts.push('布设 布设速度 召唤与布设速度');
  if (p.globalIncByElement) {
    if (isSixElemEqualAllDamageV49(p.globalIncByElement)) parts.push('全伤 全伤害');
    for (let i = 0; i < 6; i++) {
      if ((p.globalIncByElement[i] ?? 0) > 0) parts.push(`${VEC6_NAMES_ZH[i]}伤害`);
    }
  }
  if (p.resistances) {
    for (let i = 1; i <= 5; i++) {
      if ((p.resistances[i] ?? 0) !== 0) parts.push(`抗性 ${RES_SHORT_ALIASES[i]}`);
    }
  }
  if (p.sourcePenetration && p.sourcePenetration.some((v) => v > 0)) {
    parts.push('穿透 减抗 无视抗性 无视敌人');
    for (let i = 0; i < 6; i++) {
      if ((p.sourcePenetration[i] ?? 0) > 0) parts.push(`${VEC6_NAMES_ZH[i]}穿透 ${VEC6_NAMES_ZH[i]}减抗`);
    }
  }
  if ((p.commandPerm ?? 0) > 0) parts.push('统御 统御上限 永久统御上限 召唤');
  if ((p.clawBodyScale ?? 0) > 0 || (p.clawBodyFlat?.some((v) => v > 0) ?? false)) parts.push('兽爪 野性变形 变形');
  if ((p.hostReqReductionPct ?? 0) > 0) parts.push('需求降低 减需求 属性需求');
  if ((p.flatMaxLife ?? 0) > 0) parts.push('生命 血量 生命上限 最大生命');
  if ((p.flatArmor ?? 0) > 0) parts.push('护甲 护甲值 防御');
  if ((p.lifeRegenPerSec ?? 0) > 0) parts.push('秒回 回血 生命恢复 每秒生命恢复 生命回复');
  return parts.join(' ').toLowerCase();
}

interface CachedInstanceEntry {
  readonly rarity: 'unique' | 'rare';
  readonly label: string;
  readonly reqLevel: number;
  readonly familyId: string;
  readonly payloadRef: EquipmentStatPayloadV41;
  readonly meta: PrecomputedJewelMetaV49;
}

const _metaWeakCache = new WeakMap<JewelInstanceV41, CachedInstanceEntry>();

export function getPrecomputedJewelMetaV49(j: JewelInstanceV41): PrecomputedJewelMetaV49 {
  const hit = _metaWeakCache.get(j);
  const fam = j.uniqueJewelFamilyId ?? '';
  if (hit && hit.rarity === j.rarity && hit.label === j.label && hit.reqLevel === j.reqLevel && hit.familyId === fam && hit.payloadRef === j.payload) {
    return hit.meta;
  }
  const p = j.payload;
  const statRows = formatJewelStatRowsZhV49(p);
  const statLines = statRows.map((r) => r.fullLineZh);
  const allDamageRatio = isSixElemEqualAllDamageV49(p.globalIncByElement) ? p.globalIncByElement![0] : null;
  const rawIas = Math.max(p.globalIasPct ?? 0, p.localIasPct ?? 0);
  const iasPct = rawIas > 0 ? rawIas : null;
  const maxRes = p.resistances ? Math.max(0, ...p.resistances.slice(1, 6)) : 0;
  const maxSingleResPct = maxRes > 0 ? maxRes : null;
  const rareAffixCount = j.rarity === 'rare' ? countRareJewelAffixPoolsV49(p) : null;
  const meta: PrecomputedJewelMetaV49 = {
    groupKey: canonicalJewelAttributeKeyV48(j),
    statRows,
    statLines,
    statSummary: statLines.join(' · '),
    statTags: classifyJewelStatTagsV48(j),
    searchText: buildJewelSearchTextV49(j, statLines),
    allDamageRatio,
    iasPct,
    maxSingleResPct,
    rareAffixCount,
  };
  _metaWeakCache.set(j, { rarity: j.rarity, label: j.label, reqLevel: j.reqLevel, familyId: fam, payloadRef: p, meta });
  return meta;
}

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

export interface SortableJewelGroupFieldsV49 {
  readonly rarity: 'unique' | 'rare';
  readonly reqLevel: number;
  readonly count: number;
  readonly label: string;
  readonly firstWalletIdx: number;
  readonly lastWalletIdx: number;
  readonly allDamageRatio: number | null;
  readonly iasPct: number | null;
  readonly maxSingleResPct: number | null;
  readonly rareAffixCount: number | null;
}

function compareDefaultOrder(a: SortableJewelGroupFieldsV49, b: SortableJewelGroupFieldsV49): number {
  if (a.rarity !== b.rarity) return a.rarity === 'unique' ? -1 : 1;
  if (a.reqLevel !== b.reqLevel) return b.reqLevel - a.reqLevel;
  if (a.count !== b.count) return b.count - a.count;
  const lbl = a.label.localeCompare(b.label, 'zh-CN');
  if (lbl !== 0) return lbl;
  return a.firstWalletIdx - b.firstWalletIdx;
}

export function compareJewelGroupsBySortV49(
  a: SortableJewelGroupFieldsV49,
  b: SortableJewelGroupFieldsV49,
  sortMode: JewelSortModeV49,
): number {
  if (sortMode === 'req_level_desc' && a.reqLevel !== b.reqLevel) return b.reqLevel - a.reqLevel;
  if (sortMode === 'all_damage_desc') {
    const d = compareNullableDesc(a.allDamageRatio, b.allDamageRatio);
    if (d !== 0) return d;
  }
  if (sortMode === 'ias_desc') {
    const d = compareNullableDesc(a.iasPct, b.iasPct);
    if (d !== 0) return d;
  }
  if (sortMode === 'max_single_res_desc') {
    const d = compareNullableDesc(a.maxSingleResPct, b.maxSingleResPct);
    if (d !== 0) return d;
  }
  if (sortMode === 'wallet_order_desc' && a.lastWalletIdx !== b.lastWalletIdx) {
    return b.lastWalletIdx - a.lastWalletIdx;
  }
  if (sortMode === 'rare_affix_count_desc') {
    const d = compareNullableDesc(a.rareAffixCount, b.rareAffixCount);
    if (d !== 0) return d;
  }
  return compareDefaultOrder(a, b);
}
