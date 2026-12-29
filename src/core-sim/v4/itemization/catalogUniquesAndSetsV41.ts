/**
 * PerpetualDusk V4.1 · Endgame Catalog Aggregator (72 Uniques + 18 3pc Sets / 54 Pieces + 18 MIs = 144 Entries),
 * Bidirectional Grail & Codex Search Engine, Extreme Cap Auditor & Same-Budget 4-Archetype Parity Auditor
 */

import {
  type BaseKindV4,
  type ClassIdV4,
  type DifficultyTierV4,
  type EquipmentStatPayloadV41,
  type GrailDomainLedgerV41,
  type ItemBaseDefinitionV41,
} from '../contracts/index.js';
import { ALL_AFFIX_FAMILIES_V43 } from './affixesMasteryAndConvV41.js';
import { ALL_90_ITEM_BASES_V41, FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import {
  runEndgameCatalogParityAuditV41,
  type ArchetypeParityMetricsV41,
} from './catalogParityAuditV41.js';
import { ALL_18_UNIQUE_FACET_JEWELS_V41, ALL_24_GEMS_V41 } from './gemsAndJewelsV41.js';
import { ALL_18_MONSTER_INFREQUENTS_V41, type MonsterInfrequentDefinitionV41 } from './monsterInfrequents18V41.js';
import { ALL_RELIC_DEFINITIONS_V41 } from './relicSatchelAndSunderV41.js';
import { V46_UNIQUES_15 } from './endgameCatalogV46.js';
import { ALL_24_RUNES_V41 } from './runesV41.js';
import { ALL_36_RUNEWORDS_V41, resolveRunewordActionBaseKindsV46 } from './runewordsV41.js';
import { ALL_18_THREE_PIECE_SETS_V41, type ThreePieceSetDefinitionV41 } from './sets18ThreePieceV41.js';
import { V41_UNIQUES_C1_TO_C4_36, type EndgameUniqueDefinitionV41 } from './uniquesC1ToC4V41.js';
import { V41_UNIQUES_C5_TO_C8_36 } from './uniquesC5ToC8V41.js';
import { V41_UNIQUES_WEAPON_LADDER_16 } from './uniquesWeaponLadder16V41.js';
import { registerCatalogEntryPermStatsV46 } from './wearFixedPointV41.js';

export interface UnifiedEndgameCatalogEntryV41 {
  readonly catalogId: string;
  readonly label: string;
  readonly rarity: 'unique' | 'set' | 'monster_infrequent';
  readonly classId: ClassIdV4;
  readonly targetMasteries: readonly string[];
  readonly setId?: string;
  readonly setPieceId?: string;
  readonly baseId: string;
  readonly minDifficulty: DifficultyTierV4;
  readonly minAreaLevel: number;
  readonly acquisitionSource: string;
  readonly initialSockets: 0 | 1;
  readonly miFpRange?: readonly [number, number];
  readonly fixedAffixIds: readonly string[];
  readonly mechanismLabel: string;
  readonly mechanismPayload: EquipmentStatPayloadV41;
}

function deriveCatalogMinAreaLevelV41(
  minDifficulty: DifficultyTierV4,
  acquisitionSource: string,
  baseId: string,
): number {
  const baseReq = FORMAL_CATALOG_V41.getBaseById(baseId)?.reqLevel ?? 1;
  const actMatch = /第\s*([1-5])(?:\s*[-–至]\s*[1-5])?\s*章/.exec(acquisitionSource);
  const act = actMatch ? Number(actMatch[1]) : 0;
  let floor = 12;
  if (minDifficulty === 'normal') {
    const byAct = [12, 9, 15, 21, 26, 32];
    floor = byAct[act] ?? 12;
  } else if (minDifficulty === 'nightmare') {
    const byAct = [38, 35, 39, 43, 47, 52];
    floor = byAct[act] ?? 38;
  } else if (minDifficulty === 'hell') {
    const byAct = [64, 60, 65, 70, 75, 80];
    floor = byAct[act] ?? 64;
  } else {
    floor = 82;
  }
  return Math.max(baseReq, floor);
}

export const ALL_88_UNIQUES_V41: readonly EndgameUniqueDefinitionV41[] = Object.freeze([
  ...V41_UNIQUES_C1_TO_C4_36,
  ...V41_UNIQUES_C5_TO_C8_36,
  ...V41_UNIQUES_WEAPON_LADDER_16,
  ...V46_UNIQUES_15,
]);
export const ALL_72_UNIQUES_V41 = ALL_88_UNIQUES_V41;
export const ALL_103_UNIQUES_V46 = ALL_88_UNIQUES_V41;

export const ALL_54_SET_PIECES_V41: readonly UnifiedEndgameCatalogEntryV41[] = Object.freeze(
  ALL_18_THREE_PIECE_SETS_V41.flatMap((s) =>
    s.pieces.map((p) =>
      Object.freeze({
        catalogId: p.catalogId,
        label: p.label,
        rarity: 'set' as const,
        classId: s.classId,
        targetMasteries: [s.primaryMasteryId],
        setId: s.setId,
        setPieceId: p.setPieceId,
        baseId: p.baseId,
        minDifficulty: s.minDifficulty,
        minAreaLevel: deriveCatalogMinAreaLevelV41(s.minDifficulty, s.acquisitionSource, p.baseId),
        acquisitionSource: s.acquisitionSource,
        initialSockets: p.initialSockets,
        fixedAffixIds: p.fixedAffixIds,
        mechanismLabel: `${s.setLabel}部件 · ${s.twoPieceBonusLabel}`,
        mechanismPayload: p.pieceMechanismPayload,
      }),
    ),
  ),
);

export const ALL_160_ENDGAME_CATALOG_ITEMS_V41: readonly UnifiedEndgameCatalogEntryV41[] = Object.freeze([
  ...ALL_72_UNIQUES_V41.map((u) =>
    Object.freeze({
      catalogId: u.catalogId, label: u.label, rarity: 'unique' as const,
      classId: u.classId, targetMasteries: u.targetMasteries, baseId: u.baseId,
      minDifficulty: u.minDifficulty, minAreaLevel: deriveCatalogMinAreaLevelV41(u.minDifficulty, u.acquisitionSource, u.baseId), acquisitionSource: u.acquisitionSource,
      initialSockets: u.initialSockets, fixedAffixIds: u.fixedAffixIds,
      mechanismLabel: u.mechanismLabel, mechanismPayload: u.mechanismPayload,
    }),
  ),
  ...ALL_54_SET_PIECES_V41,
  ...ALL_18_MONSTER_INFREQUENTS_V41.map((m: MonsterInfrequentDefinitionV41) =>
    Object.freeze({
      catalogId: m.catalogId, label: m.label, rarity: 'monster_infrequent' as const,
      classId: m.classId, targetMasteries: [m.primaryMasteryId], baseId: m.baseId,
      minDifficulty: m.minDifficulty, minAreaLevel: deriveCatalogMinAreaLevelV41(m.minDifficulty, m.actAndEliteSource, m.baseId), acquisitionSource: m.actAndEliteSource,
      initialSockets: m.initialSockets, miFpRange: m.miFpRange, fixedAffixIds: m.fixedAffixIds,
      mechanismLabel: m.mechanismLabel, mechanismPayload: m.mechanismPayload,
    }),
  ),
]);

export const ALL_63_SET_PIECES_V46 = ALL_54_SET_PIECES_V41;
export const ALL_144_ENDGAME_CATALOG_ITEMS_V41 = ALL_160_ENDGAME_CATALOG_ITEMS_V41;
export const ALL_187_ENDGAME_CATALOG_ITEMS_V46 = ALL_160_ENDGAME_CATALOG_ITEMS_V41;
for (const entry of ALL_160_ENDGAME_CATALOG_ITEMS_V41) {
  if (entry.rarity !== 'set' && entry.mechanismPayload.permStats) {
    registerCatalogEntryPermStatsV46(entry.catalogId, entry.mechanismPayload.permStats);
  }
}

const CATALOG_BY_ID_V41 = new Map<string, UnifiedEndgameCatalogEntryV41>(
  ALL_160_ENDGAME_CATALOG_ITEMS_V41.map((c) => [c.catalogId, c]),
);
const SET_BY_ID_V41 = new Map<string, ThreePieceSetDefinitionV41>(
  ALL_18_THREE_PIECE_SETS_V41.map((s) => [s.setId, s]),
);

export function getEndgameCatalogEntryByIdV41(catalogId?: string): UnifiedEndgameCatalogEntryV41 | undefined {
  return catalogId ? CATALOG_BY_ID_V41.get(catalogId) : undefined;
}

export function getThreePieceSetByIdV41(setId?: string): ThreePieceSetDefinitionV41 | undefined {
  return setId ? SET_BY_ID_V41.get(setId) : undefined;
}

export type CodexSectionKindV41 =
  | 'unique' | 'set' | 'monster_infrequent' | 'runeword' | 'base' | 'affix' | 'gem' | 'facet' | 'relic' | 'rune';

export interface CodexIndexRowV41 {
  readonly entryId: string;
  readonly section: CodexSectionKindV41;
  readonly title: string;
  readonly subtitle: string;
  readonly classId?: ClassIdV4;
  readonly masteryIds: readonly string[];
  readonly actionBaseKinds: readonly (BaseKindV4 | 'armor')[];
  readonly minDifficulty?: DifficultyTierV4;
  readonly summaryText: string;
}

const categoryNames: Record<string, string> = {
  one_hand_sword: '单手剑', one_hand_axe: '单手斧', scepter: '单手权杖', claw: '单手拳爪', dagger: '单手匕首',
  two_hand_sword: '双手巨剑', two_hand_mace: '双手战槌', polearm: '双手长柄武器', bow: '双手弓', heavy_crossbow: '双手重弩',
  hand_crossbow: '单手手弩', quiver: '远程箭袋', javelin: '单手标枪', throwing_knife: '单手飞刀', throwing_axe: '单手飞斧',
  wand: '单手法杖', staff: '双手长杖', caster_focus: '副手法器', light_shield: '单手轻盾', round_shield: '单手圆盾', tower_shield: '单手塔盾',
  light_boot: '轻靴', iron_boot: '铁靴', heavy_helm: '重盔', spirit_crown: '灵冠', body_armor: '胸甲',
  gloves: '手套', belt: '腰带', amulet: '护身符', ring: '戒指',
};
const slotNames: Record<string, string> = {
  mainHand: '主手', offHand: '副手', boots: '脚部', helm: '头部', bodyArmor: '身体', gloves: '手部',
  belt: '腰部', amulet: '颈部', ringLeft: '左戒指', ringRight: '右戒指',
};
const categoriesZh = (ids: readonly string[]) => ids.map(id => categoryNames[id] ?? id).join('、');
const ALL_KINDS: readonly (BaseKindV4 | 'armor')[] = ['W', 'S', 'B', 'K', 'C', 'armor'];
const NO_CLAW_KINDS: readonly (BaseKindV4 | 'armor')[] = ['W', 'S', 'B', 'K', 'armor'];
const DIFF_ZH: Record<string, string> = { normal: '普通', nightmare: '噩梦', hell: '地狱', torment: '苦痛' };
const TIER_ZH: Record<string, string> = { normal: '普通', exceptional: '扩展', elite: '精英' };
const RUNE_BAND_ZH: Record<string, string> = { low: '低阶', mid: '中阶', high: '高阶' };

function formatCodexBaseHandednessTagV43(b?: ItemBaseDefinitionV41): string {
  if (!b) return '';
  const firstSlot = b.allowedHeroSlots[0];
  if (firstSlot !== 'mainHand' && firstSlot !== 'offHand') return '';
  const catLabel = categoryNames[b.category] ?? b.category;
  if (b.category === 'bow' || b.category === 'heavy_crossbow') return `${catLabel}·可配箭袋`;
  if (b.twoHanded) return `${catLabel}·占用副手`;
  return catLabel;
}

function buildFullCodexIndexV41(): readonly CodexIndexRowV41[] {
  const rows: CodexIndexRowV41[] = [];
  for (const it of ALL_144_ENDGAME_CATALOG_ITEMS_V41) {
    const b = FORMAL_CATALOG_V41.getBaseById(it.baseId);
    const ab: (BaseKindV4 | 'armor')[] = b ? [b.actionBaseKind] : ['armor'];
    if (it.mechanismPayload.clawBodyScale || it.mechanismPayload.clawBodyFlat) ab.push('C');
    const handTag = formatCodexBaseHandednessTagV43(b);
    rows.push({
      entryId: it.catalogId, section: it.rarity, title: it.label,
      subtitle: `${b?.label ?? it.baseId}${handTag ? `（${handTag}）` : ''} · ${DIFF_ZH[it.minDifficulty]}难度起`, classId: it.classId,
      masteryIds: it.targetMasteries, actionBaseKinds: ab, minDifficulty: it.minDifficulty,
      summaryText: `${it.mechanismLabel}｜获取：${it.acquisitionSource}`,
    });
  }
  for (const rw of ALL_36_RUNEWORDS_V41) {
    const ab = resolveRunewordActionBaseKindsV46(rw, ALL_90_ITEM_BASES_V41);
    rows.push({
      entryId: rw.runewordId, section: 'runeword', title: rw.label,
      subtitle: `${rw.sequence.join('+')} · Lv.${rw.reqLevel}`, masteryIds: [], actionBaseKinds: ab,
      summaryText: `按顺序镶入：${rw.sequence.join(' → ')}。适用底材：${categoriesZh(rw.allowedCategories)}`,
    });
  }
  for (const b of ALL_90_ITEM_BASES_V41) {
    const handTag = formatCodexBaseHandednessTagV43(b);
    rows.push({
      entryId: b.baseId, section: 'base', title: b.label,
      subtitle: `${TIER_ZH[b.tier]}底材 · ${handTag || categoryNames[b.category]} · Lv.${b.reqLevel} · 最多 ${b.maxSockets} 孔`, masteryIds: [],
      actionBaseKinds: [b.actionBaseKind], summaryText: `${handTag || categoryNames[b.category]} · 可装备在：${b.allowedHeroSlots.map(s => slotNames[s]).join('、')}`,
    });
  }
  for (const af of ALL_AFFIX_FAMILIES_V43) {
    rows.push({
      entryId: af.affixId, section: 'affix', title: af.label,
      subtitle: af.slotType === 'prefix' ? '前缀' : '后缀', masteryIds: [], actionBaseKinds: ALL_KINDS,
      summaryText: `可出现于：${categoriesZh(af.allowedCategories)}`,
    });
  }
  for (const g of ALL_24_GEMS_V41) {
    rows.push({
      entryId: g.gemId, section: 'gem', title: g.label, subtitle: `G${g.grade} · Lv.${g.reqLevel}`,
      masteryIds: [], actionBaseKinds: NO_CLAW_KINDS, summaryText: '镶入装备后生效，效果取决于装备部位。',
    });
  }
  for (const f of ALL_18_UNIQUE_FACET_JEWELS_V41) {
    rows.push({
      entryId: f.facetDefId, section: 'facet', title: f.label, subtitle: `独特刻面 · Lv.${f.reqLevel}`,
      masteryIds: [], actionBaseKinds: ALL_KINDS, summaryText: '镶入装备后生效，同类刻面有镶嵌限制。',
    });
  }
  for (const rel of ALL_RELIC_DEFINITIONS_V41) {
    rows.push({
      entryId: rel.relicDefId, section: 'relic', title: rel.label, subtitle: `占格 ${rel.size} · Lv.${rel.reqLevel}`,
      masteryIds: [], actionBaseKinds: ALL_KINDS,
      summaryText: rel.isSunderRelic ? '破免契石：放入圣物匣，破除敌人对应伤害免疫。' : '放入圣物匣后生效。',
    });
  }
  for (const r of ALL_24_RUNES_V41) {
    rows.push({
      entryId: r.runeId, section: 'rune', title: `${r.runeId} · ${r.label}`, subtitle: `${RUNE_BAND_ZH[r.tierBand]} · Lv.${r.reqLevel}`,
      masteryIds: [], actionBaseKinds: NO_CLAW_KINDS, summaryText: '可镶入装备，也可按配方制作符文之语。',
    });
  }
  return Object.freeze(rows);
}

export const FULL_CODEX_INDEX_V41: readonly CodexIndexRowV41[] = buildFullCodexIndexV41();

export function queryCodexEntriesV41(filter: {
  readonly section?: CodexSectionKindV41 | 'all';
  readonly masteryId?: string;
  readonly classId?: ClassIdV4;
  readonly actionBaseKind?: BaseKindV4 | 'armor' | 'all';
  readonly keyword?: string;
}): readonly CodexIndexRowV41[] {
  const kw = (filter.keyword ?? '').trim().toLowerCase();
  return FULL_CODEX_INDEX_V41.filter((row) => {
    if (filter.section && filter.section !== 'all' && row.section !== filter.section) return false;
    if (filter.classId && row.classId && row.classId !== filter.classId) return false;
    if (filter.masteryId && row.masteryIds.length > 0 && !row.masteryIds.includes(filter.masteryId)) return false;
    if (filter.actionBaseKind && filter.actionBaseKind !== 'all' && !row.actionBaseKinds.includes(filter.actionBaseKind)) return false;
    if (!kw) return true;
    return (
      row.entryId.toLowerCase().includes(kw) ||
      row.title.toLowerCase().includes(kw) ||
      row.subtitle.toLowerCase().includes(kw) ||
      row.summaryText.toLowerCase().includes(kw)
    );
  });
}

export function computeGrailProgressSummaryV41(grail: GrailDomainLedgerV41): {
  readonly domain: string;
  readonly totalCatalogCount: number;
  readonly discoveredCount: number;
  readonly uniqueDiscovered: number;
  readonly setPieceDiscovered: number;
  readonly miDiscovered: number;
  readonly completionPct: number;
  readonly discoveredNaturalT0Count: number;
} {
  const owned = new Set(grail.discoveredCatalogIds.filter((id) => CATALOG_BY_ID_V41.has(id)));
  let u = 0; let s = 0; let m = 0;
  for (const id of owned) {
    const r = CATALOG_BY_ID_V41.get(id)!.rarity;
    if (r === 'unique') u++; else if (r === 'set') s++; else m++;
  }
  return {
    domain: grail.domain,
    totalCatalogCount: ALL_160_ENDGAME_CATALOG_ITEMS_V41.length,
    discoveredCount: owned.size,
    uniqueDiscovered: u,
    setPieceDiscovered: s,
    miDiscovered: m,
    completionPct: Math.round((owned.size / ALL_160_ENDGAME_CATALOG_ITEMS_V41.length) * 1000) / 10,
    discoveredNaturalT0Count: grail.discoveredNaturalT0Count,
  };
}

export type { ArchetypeParityMetricsV41 };

export function auditEndgameCatalogAndSameBudgetParityV41() {
  return runEndgameCatalogParityAuditV41({
    allUniques: ALL_88_UNIQUES_V41,
    allSetPieces: ALL_54_SET_PIECES_V41,
    allCatalogItems: ALL_160_ENDGAME_CATALOG_ITEMS_V41,
    catalogById: CATALOG_BY_ID_V41,
  });
}
