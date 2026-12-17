/**
 * PerpetualDusk V4.1 · Endgame Catalog Aggregator (72 Uniques + 18 3pc Sets / 54 Pieces + 18 MIs = 144 Entries),
 * Bidirectional Grail & Codex Search Engine, Extreme Cap Auditor & Same-Budget 4-Archetype Parity Auditor
 */

import {
  V4_CANONICAL_MASTERY_IDS,
  V4_CLASS_IDS,
  type BaseKindV4,
  type ClassIdV4,
  type DifficultyTierV4,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
  type GrailDomainLedgerV41,
} from '../contracts/index.js';
import { ALL_64_AFFIX_FAMILIES_V41, getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { ALL_90_ITEM_BASES_V41, FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { ALL_18_UNIQUE_FACET_JEWELS_V41, ALL_24_GEMS_V41 } from './gemsAndJewelsV41.js';
import { compileLoadoutToBattleWorldV4 } from './loadoutAggregatorV41.js';
import { ALL_18_MONSTER_INFREQUENTS_V41, type MonsterInfrequentDefinitionV41 } from './monsterInfrequents18V41.js';
import { ALL_RELIC_DEFINITIONS_V41 } from './relicSatchelAndSunderV41.js';
import { ALL_24_RUNES_V41 } from './runesV41.js';
import { ALL_36_RUNEWORDS_V41 } from './runewordsV41.js';
import { ALL_18_THREE_PIECE_SETS_V41, type ThreePieceSetDefinitionV41 } from './sets18ThreePieceV41.js';
import { V41_UNIQUES_C1_TO_C4_36, type EndgameUniqueDefinitionV41 } from './uniquesC1ToC4V41.js';
import { V41_UNIQUES_C5_TO_C8_36 } from './uniquesC5ToC8V41.js';
import { V41_UNIQUES_WEAPON_LADDER_16 } from './uniquesWeaponLadder16V41.js';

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
  const actMatch = /第\s*([1-5])\s*章/.exec(acquisitionSource);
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
]);
export const ALL_72_UNIQUES_V41 = ALL_88_UNIQUES_V41;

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

export const ALL_144_ENDGAME_CATALOG_ITEMS_V41 = ALL_160_ENDGAME_CATALOG_ITEMS_V41;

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
  one_hand_sword: '单手剑', one_hand_axe: '单手斧', scepter: '权杖', claw: '爪', dagger: '匕首',
  two_hand_sword: '双手剑', two_hand_mace: '双手锤', polearm: '长柄武器', bow: '弓', heavy_crossbow: '重弩',
  hand_crossbow: '手弩', quiver: '箭袋', javelin: '标枪', throwing_knife: '飞刀', throwing_axe: '飞斧',
  wand: '短杖', staff: '长杖', caster_focus: '施法副手', light_shield: '轻盾', round_shield: '圆盾', tower_shield: '塔盾',
  light_boot: '轻靴', iron_boot: '铁靴', heavy_helm: '重盔', spirit_crown: '灵冠', body_armor: '胸甲',
  gloves: '手套', belt: '腰带', amulet: '护身符', ring: '戒指',
};
const slotNames: Record<string, string> = {
  mainHand: '主手', offHand: '副手', boots: '脚部', helm: '头部', bodyArmor: '身体', gloves: '手部',
  belt: '腰部', amulet: '颈部', ringLeft: '左戒指', ringRight: '右戒指',
};
const categoriesZh = (ids: readonly string[]) => ids.map(id => categoryNames[id] ?? id).join('、');
function buildFullCodexIndexV41(): readonly CodexIndexRowV41[] {
  const rows: CodexIndexRowV41[] = [];
  for (const it of ALL_144_ENDGAME_CATALOG_ITEMS_V41) {
    const b = FORMAL_CATALOG_V41.getBaseById(it.baseId);
    const ab: (BaseKindV4 | 'armor')[] = b ? [b.actionBaseKind] : ['armor'];
    if (it.mechanismPayload.clawBodyScale || it.mechanismPayload.clawBodyFlat) ab.push('C');
    rows.push({
      entryId: it.catalogId, section: it.rarity, title: it.label,
      subtitle: `${b?.label ?? it.baseId} · ${({normal:'普通', nightmare:'噩梦', hell:'地狱'})[it.minDifficulty]}难度起`, classId: it.classId,
      masteryIds: it.targetMasteries, actionBaseKinds: ab, minDifficulty: it.minDifficulty,
      summaryText: `${it.mechanismLabel}｜获取：${it.acquisitionSource}`,
    });
  }
  for (const rw of ALL_36_RUNEWORDS_V41) {
    const ab: (BaseKindV4 | 'armor')[] =
      rw.group.endsWith('_S') ? ['S'] : rw.group.endsWith('_B') ? ['B'] : rw.group.endsWith('_K') ? ['K']
      : rw.group.endsWith('_C') ? ['C', 'armor'] : ['W'];
    rows.push({
      entryId: rw.runewordId, section: 'runeword', title: rw.label,
      subtitle: `${rw.sequence.join('+')} · Lv.${rw.reqLevel}`, masteryIds: [], actionBaseKinds: ab,
      summaryText: `按顺序镶入：${rw.sequence.join(' → ')}。适用底材：${categoriesZh(rw.allowedCategories)}`,
    });
  }
  for (const b of ALL_90_ITEM_BASES_V41) {
    rows.push({
      entryId: b.baseId, section: 'base', title: b.label,
      subtitle: `${({normal:'普通', exceptional:'扩展', elite:'精英'})[b.tier]}底材 · Lv.${b.reqLevel} · 最多 ${b.maxSockets} 孔`, masteryIds: [],
      actionBaseKinds: [b.actionBaseKind], summaryText: `${categoryNames[b.category]} · 可装备在：${b.allowedHeroSlots.map(s => slotNames[s]).join('、')}`,
    });
  }
  for (const af of ALL_64_AFFIX_FAMILIES_V41) {
    rows.push({
      entryId: af.affixId, section: 'affix', title: af.label,
      subtitle: af.slotType === 'prefix' ? '前缀' : '后缀', masteryIds: [], actionBaseKinds: ['W', 'S', 'B', 'K', 'C', 'armor'],
      summaryText: `可出现于：${categoriesZh(af.allowedCategories)}`,
    });
  }
  for (const g of ALL_24_GEMS_V41) {
    rows.push({
      entryId: g.gemId, section: 'gem', title: g.label, subtitle: `G${g.grade} · Lv.${g.reqLevel}`,
      masteryIds: [], actionBaseKinds: ['W', 'S', 'B', 'K', 'armor'], summaryText: '镶入装备后生效，效果取决于装备部位。',
    });
  }
  for (const f of ALL_18_UNIQUE_FACET_JEWELS_V41) {
    rows.push({
      entryId: f.facetDefId, section: 'facet', title: f.label, subtitle: `独特刻面 · Lv.${f.reqLevel}`,
      masteryIds: [], actionBaseKinds: ['W', 'S', 'B', 'K', 'C', 'armor'], summaryText: '镶入装备后生效，同类刻面有镶嵌限制。',
    });
  }
  for (const rel of ALL_RELIC_DEFINITIONS_V41) {
    rows.push({
      entryId: rel.relicDefId, section: 'relic', title: rel.label, subtitle: `占格 ${rel.size} · Lv.${rel.reqLevel}`,
      masteryIds: [], actionBaseKinds: ['W', 'S', 'B', 'K', 'C', 'armor'],
      summaryText: rel.isSunderRelic ? '放入圣物袋，用来对付免疫对应伤害的敌人。' : '放入圣物袋后生效。',
    });
  }
  for (const r of ALL_24_RUNES_V41) {
    rows.push({
      entryId: r.runeId, section: 'rune', title: `${r.runeId} · ${r.label}`, subtitle: `${({low:'低阶', mid:'中阶', high:'高阶'})[r.tierBand]} · Lv.${r.reqLevel}`,
      masteryIds: [], actionBaseKinds: ['W', 'S', 'B', 'K', 'armor'], summaryText: '可镶入装备，也可按配方制作符文之语。',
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
  readonly totalCatalogCount: 160;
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
    totalCatalogCount: 160,
    discoveredCount: owned.size,
    uniqueDiscovered: u,
    setPieceDiscovered: s,
    miDiscovered: m,
    completionPct: Math.round((owned.size / 160) * 1000) / 10,
    discoveredNaturalT0Count: grail.discoveredNaturalT0Count,
  };
}

export interface ArchetypeParityMetricsV41 {
  readonly archetype: 'rare' | 'runeword' | 'three_piece_set' | 'scatter_unique';
  readonly dpsIndex: number;
  readonly ehpIndex: number;
  readonly sustainIndex: number;
  readonly loopUtilityIndex: number;
}

function makeBenchCatalogItem(uid: string, catalogId: string): EquipmentInstanceV41 {
  const entry = CATALOG_BY_ID_V41.get(catalogId)!;
  const base = FORMAL_CATALOG_V41.getBaseById(entry.baseId)!;
  const affixes = entry.fixedAffixIds.map((aid) => {
    const fam = getAffixFamilyByIdV41(aid)!;
    const [lo, hi] = fam.tierRanges[3];
    return { affixId: aid, scope: fam.scope, tier: 4 as const, reqLevel: fam.tierReqLevels[3], payload: fam.buildPayload((lo + hi) / 2) };
  });
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: entry.rarity, itemLevel: 68,
    maxSockets: base.maxSockets, sockets: [{ kind: 'empty' }], activeRunewordId: null,
    remainingFp: 24, maxInitialFp: 28, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false, affixes, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 40, dropSalvageDust: 5,
    catalogRefId: entry.catalogId, setId: entry.setId, setPieceId: entry.setPieceId,
  };
}

function evaluateFourArchetypesParity(): {
  readonly rows: readonly ArchetypeParityMetricsV41[];
  readonly setStrictlyDominatesScatter: boolean;
} {
  const build = {
    level: 75, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist' as const, primaryMasteryId: '1A',
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L' as const,
    secondary: { kind: 'none' as const, transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 120, dex: 100, vit: 120, ene: 140 }, activeSlotReplacements: [],
  };
  const satchel = { capacity: 9 as const, unlockedCapacity: 9 as const, equippedRelics: [] };
  const mkRare = (uid: string, baseId: string, aids: readonly string[]): EquipmentInstanceV41 => ({
    itemUid: uid, baseId, tier: 'elite', rarity: 'rare', itemLevel: 68, maxSockets: 2, sockets: [],
    activeRunewordId: null, remainingFp: 26, maxInitialFp: 34, corrupted: false, isNaturalT0: false,
    naturalT0AffixId: null, locked: false, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 35, dropSalvageDust: 4,
    affixes: aids.map((aid) => {
      const f = getAffixFamilyByIdV41(aid)!;
      const [lo, hi] = f.tierRanges[3];
      return { affixId: aid, scope: f.scope, tier: 4 as const, reqLevel: f.tierReqLevels[3], payload: f.buildPayload((lo + hi) / 2) };
    }),
  });
  const rwStaff = ALL_36_RUNEWORDS_V41.filter((r) => r.group === 'D_caster_S' && r.allowedCategories.includes('staff')).slice(-1)[0]!;
  const rwArmor = ALL_36_RUNEWORDS_V41.filter((r) => r.group === 'G_armor_crown_C' && r.allowedCategories.includes('body_armor')).slice(-1)[0]!;

  const setups: readonly [ArchetypeParityMetricsV41['archetype'], Record<string, EquipmentInstanceV41>][] = [
    ['rare', {
      mainHand: mkRare('r_mh', 'v41_base_16_wand_eli', ['v41_aff_soft_all_primary', 'v41_aff_loop_global_fcr', 'v41_aff_pen_light']),
      offHand: mkRare('r_oh', 'v41_base_20_shield_round_eli', ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem', 'v41_aff_local_shield_block']),
      helm: mkRare('r_hm', 'v41_base_25_spirit_crown_eli', ['v41_aff_core_max_life', 'v41_aff_core_mana_regen', 'v41_aff_loop_global_fcr']),
      bodyArmor: mkRare('r_ar', 'v41_base_26_body_armor_eli', ['v41_aff_loop_phys_dr', 'v41_aff_core_max_life', 'v41_aff_core_res_all_elem']),
      gloves: mkRare('r_gl', 'v41_base_27_gloves_eli', ['v41_aff_loop_global_fcr', 'v41_aff_core_max_life']),
      belt: mkRare('r_bt', 'v41_base_28_belt_eli', ['v41_aff_loop_phys_dr', 'v41_aff_core_life_regen']),
    }],
    ['runeword', {
      mainHand: {
        ...mkRare('rw_mh', 'v41_base_17_staff_eli', []), rarity: 'runeword', activeRunewordId: rwStaff.runewordId,
        runewordPayload: rwStaff.buildPayload(rwStaff.rollableRange.max),
      },
      bodyArmor: {
        ...mkRare('rw_ar', 'v41_base_26_body_armor_eli', []), rarity: 'runeword', activeRunewordId: rwArmor.runewordId,
        runewordPayload: rwArmor.buildPayload(rwArmor.rollableRange.max),
      },
      helm: mkRare('rw_hm', 'v41_base_25_spirit_crown_eli', ['v41_aff_soft_caster_triad', 'v41_aff_core_max_life']),
      gloves: mkRare('rw_gl', 'v41_base_27_gloves_eli', ['v41_aff_loop_global_fcr', 'v41_aff_core_res_light']),
      belt: mkRare('rw_bt', 'v41_base_28_belt_eli', ['v41_aff_core_max_life', 'v41_aff_core_life_regen']),
    }],
    ['three_piece_set', {
      mainHand: mkRare('s_mh', 'v41_base_16_wand_eli', ['v41_aff_soft_caster_triad', 'v41_aff_loop_global_fcr']),
      offHand: mkRare('s_oh', 'v41_base_18_focus_eli', ['v41_aff_core_mana_regen', 'v41_aff_core_max_mana']),
      helm: makeBenchCatalogItem('s_hm', 'v41_set_1A_helm'),
      gloves: makeBenchCatalogItem('s_gl', 'v41_set_1A_gloves'),
      belt: makeBenchCatalogItem('s_bt', 'v41_set_1A_belt'),
      bodyArmor: mkRare('s_ar', 'v41_base_26_body_armor_exc', ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem']),
    }],
    ['scatter_unique', {
      mainHand: makeBenchCatalogItem('u_mh', 'v41_uniq_c1_arc_conductor'),
      offHand: makeBenchCatalogItem('u_oh', 'v41_uniq_storm_prism'),
      helm: makeBenchCatalogItem('u_hm', 'v41_uniq_c1_griffon_diadem'),
      bodyArmor: makeBenchCatalogItem('u_ar', 'v41_uniq_c3_event_horizon_plate'),
      gloves: makeBenchCatalogItem('u_gl', 'v41_uniq_c1_surge_gloves'),
      belt: makeBenchCatalogItem('u_bt', 'v41_uniq_c1_leyline_sash'),
    }],
  ];

  const rows: ArchetypeParityMetricsV41[] = setups.map(([archetype, eq]) => {
    const snap = compileLoadoutToBattleWorldV4({ build, equippedBySlot: eq, relicSatchel: satchel, catalog: FORMAL_CATALOG_V41 });
    const skillMult = 1 + 0.08 * (snap.softSkills.allSkills + (snap.softSkills.classSkills.c1_elementalist ?? 0));
    const dpsIndex = Math.round((100 + snap.spellAddedFlat[3] * 1.4) * (1 + snap.globalIncByElement[3]) * (1 + snap.sourcePenetration[3] * 0.015) * (1 + snap.globalFcrPct * 0.006) * skillMult);
    const avgElemRes = (snap.effectiveResistances[1] + snap.effectiveResistances[2] + snap.effectiveResistances[3]) / 3;
    const ehpIndex = Math.round(snap.maxLife * (1 + snap.liveArmor / 900) / Math.max(0.25, (1 - snap.physDrPct) * (1 - snap.manaShieldRatio * 0.5) * (1 - avgElemRes / 200)));
    const sustainIndex = Math.round(snap.manaRegenPerSec * 12 + snap.lifeRegenPerSec * 4);
    const loopUtilityIndex = Math.round(snap.globalFcrPct + snap.manaShieldRatio * 100 + snap.sourcePenetration[3] * 2);
    return { archetype, dpsIndex, ehpIndex, sustainIndex, loopUtilityIndex };
  });

  const setRow = rows.find((r) => r.archetype === 'three_piece_set')!;
  const uniqRow = rows.find((r) => r.archetype === 'scatter_unique')!;
  const rareRow = rows.find((r) => r.archetype === 'rare')!;
  const dominatesUniq =
    setRow.dpsIndex >= uniqRow.dpsIndex && setRow.ehpIndex >= uniqRow.ehpIndex &&
    setRow.sustainIndex >= uniqRow.sustainIndex && setRow.loopUtilityIndex >= uniqRow.loopUtilityIndex;
  const dominatesRare =
    setRow.dpsIndex >= rareRow.dpsIndex && setRow.ehpIndex >= rareRow.ehpIndex &&
    setRow.sustainIndex >= rareRow.sustainIndex && setRow.loopUtilityIndex >= rareRow.loopUtilityIndex;
  return { rows, setStrictlyDominatesScatter: dominatesUniq || dominatesRare };
}

export function auditEndgameCatalogAndSameBudgetParityV41(): {
  readonly ok: boolean;
  readonly uniqueCount: number;
  readonly setCount: number;
  readonly setPieceCount: number;
  readonly miCount: number;
  readonly totalCatalogCount: number;
  readonly parityRows: readonly ArchetypeParityMetricsV41[];
  readonly setStrictlyDominatesScatter: boolean;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  if (ALL_88_UNIQUES_V41.length !== 88) errors.push(`Expected 88 uniques, got ${ALL_88_UNIQUES_V41.length}`);
  if (ALL_18_THREE_PIECE_SETS_V41.length !== 18) errors.push(`Expected 18 sets, got ${ALL_18_THREE_PIECE_SETS_V41.length}`);
  if (ALL_54_SET_PIECES_V41.length !== 54) errors.push(`Expected 54 set pieces, got ${ALL_54_SET_PIECES_V41.length}`);
  if (ALL_18_MONSTER_INFREQUENTS_V41.length !== 18) errors.push(`Expected 18 MIs, got ${ALL_18_MONSTER_INFREQUENTS_V41.length}`);
  if (ALL_160_ENDGAME_CATALOG_ITEMS_V41.length !== 160) errors.push(`Expected 160 total entries, got ${ALL_160_ENDGAME_CATALOG_ITEMS_V41.length}`);

  for (const cid of V4_CLASS_IDS) {
    const cnt = ALL_88_UNIQUES_V41.filter((u) => u.classId === cid).length;
    if (cnt !== 11) errors.push(`Class ${cid} expected 11 uniques, got ${cnt}`);
  }
  const setMasteries = new Set(ALL_18_THREE_PIECE_SETS_V41.map((s) => s.primaryMasteryId));
  const miMasteries = new Set(ALL_18_MONSTER_INFREQUENTS_V41.map((m) => m.primaryMasteryId));
  for (const mid of V4_CANONICAL_MASTERY_IDS) {
    if (!setMasteries.has(mid)) errors.push(`Missing 3pc set for mastery ${mid}`);
    if (!miMasteries.has(mid)) errors.push(`Missing MI for mastery ${mid}`);
  }
  for (const s of ALL_18_THREE_PIECE_SETS_V41) {
    const slots = new Set(s.pieces.map((p) => p.slot));
    if (slots.size !== 3) errors.push(`Set ${s.setId} must span 3 distinct slots`);
    if (s.twoPieceBonus.permStats || s.threePieceBonus.permStats) errors.push(`Set ${s.setId} bonus must not grant permStats`);
  }
  for (const m of ALL_18_MONSTER_INFREQUENTS_V41) {
    if (m.miFpRange[0] < 28 || m.miFpRange[1] > 46 || m.miFpRange[0] > m.miFpRange[1]) {
      errors.push(`MI ${m.catalogId} FP range [${m.miFpRange[0]}, ${m.miFpRange[1]}] outside [28, 46]`);
    }
  }
  const seenIds = new Set<string>();
  for (const entry of ALL_144_ENDGAME_CATALOG_ITEMS_V41) {
    if (seenIds.has(entry.catalogId)) errors.push(`Duplicate catalogId ${entry.catalogId}`);
    seenIds.add(entry.catalogId);
    const base = FORMAL_CATALOG_V41.getBaseById(entry.baseId);
    if (!base || base.isTestFixture) errors.push(`Invalid baseId ${entry.baseId} on ${entry.catalogId}`);
    const seenMtx = new Set<string>();
    for (const aid of entry.fixedAffixIds) {
      const fam = getAffixFamilyByIdV41(aid);
      if (!fam) { errors.push(`Unknown affix ${aid} on ${entry.catalogId}`); continue; }
      if (base && !fam.allowedCategories.includes(base.category)) errors.push(`Affix ${aid} illegal on ${base.category} (${entry.catalogId})`);
      if (seenMtx.has(fam.mutexGroup)) errors.push(`Duplicate mutexGroup ${fam.mutexGroup} on ${entry.catalogId}`);
      seenMtx.add(fam.mutexGroup);
    }
    if (entry.mechanismPayload.permStats) errors.push(`Entry ${entry.catalogId} mechanismPayload must not carry permStats`);
  }

  const parity = evaluateFourArchetypesParity();
  if (parity.setStrictlyDominatesScatter) errors.push('3-piece set strictly dominated scatter across all 4 metrics');

  return {
    ok: errors.length === 0,
    uniqueCount: ALL_72_UNIQUES_V41.length,
    setCount: ALL_18_THREE_PIECE_SETS_V41.length,
    setPieceCount: ALL_54_SET_PIECES_V41.length,
    miCount: ALL_18_MONSTER_INFREQUENTS_V41.length,
    totalCatalogCount: ALL_144_ENDGAME_CATALOG_ITEMS_V41.length,
    parityRows: parity.rows,
    setStrictlyDominatesScatter: parity.setStrictlyDominatesScatter,
    errors,
  };
}
