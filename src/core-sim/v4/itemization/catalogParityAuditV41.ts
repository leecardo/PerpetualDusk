/**
 * PerpetualDusk V4.1 / V4.6 · Endgame Catalog Structural, Mastery-Carrier Alignment & Same-Budget 4-Archetype Parity Auditor
 */

import {
  V4_CANONICAL_MASTERY_IDS,
  V4_CLASS_IDS,
  type EquipmentInstanceV41,
  type EquipmentStatPayloadV41,
} from '../contracts/index.js';
import { getAffixFamilyByIdV41 } from './affixesMasteryAndConvV41.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import type { UnifiedEndgameCatalogEntryV41 } from './catalogUniquesAndSetsV41.js';
import { compileLoadoutToBattleWorldV4 } from './loadoutAggregatorV41.js';
import { ALL_18_MONSTER_INFREQUENTS_V41 } from './monsterInfrequents18V41.js';
import { ALL_36_RUNEWORDS_V41 } from './runewordsV41.js';
import { ALL_18_THREE_PIECE_SETS_V41 } from './sets18ThreePieceV41.js';
import type { EndgameUniqueDefinitionV41 } from './uniquesC1ToC4V41.js';

export interface ArchetypeParityMetricsV41 {
  readonly archetype: 'rare' | 'runeword' | 'three_piece_set' | 'scatter_unique';
  readonly dpsIndex: number;
  readonly ehpIndex: number;
  readonly sustainIndex: number;
  readonly loopUtilityIndex: number;
}

export interface EndgameCatalogAuditContextV41 {
  readonly allUniques: readonly EndgameUniqueDefinitionV41[];
  readonly allSetPieces: readonly UnifiedEndgameCatalogEntryV41[];
  readonly allCatalogItems: readonly UnifiedEndgameCatalogEntryV41[];
  readonly catalogById: ReadonlyMap<string, UnifiedEndgameCatalogEntryV41>;
}

interface MasteryMechanicProfileV43 {
  readonly elems: readonly number[];
  readonly deploy?: boolean;
  readonly constructCap?: boolean;
  readonly field?: boolean;
  readonly summon?: boolean;
  readonly claw?: boolean;
  readonly heat?: boolean;
  readonly selfBurn?: boolean;
  readonly manaPool?: boolean;
  readonly dualAilment?: boolean;
}

const MASTERY_PROFILES_V43: Readonly<Record<string, MasteryMechanicProfileV43>> = Object.freeze({
  '1A': { elems: [3, 5], manaPool: true },
  '1B': { elems: [1, 2], dualAilment: true },
  '2A': { elems: [0, 5], summon: true },
  '2B': { elems: [0, 4, 5], dualAilment: true },
  '2C': { elems: [4, 5], field: true, dualAilment: true },
  '3A': { elems: [5], field: true, heat: true },
  '3B': { elems: [5], heat: true },
  '4A': { elems: [0], dualAilment: true },
  '4B': { elems: [0, 1], selfBurn: true, dualAilment: true },
  '4C': { elems: [0, 1] },
  '5A': { elems: [1, 3, 5], field: true },
  '5B': { elems: [0, 1, 5] },
  '5C': { elems: [1, 3, 5], field: true },
  '6A': { elems: [0, 1, 3, 4], deploy: true, constructCap: true, field: true },
  '6B': { elems: [0, 1, 2, 3, 4] },
  '6C': { elems: [0, 4, 5], dualAilment: true },
  '7A': { elems: [0, 1, 2, 3] },
  '7B': { elems: [0, 3, 4] },
  '8A': { elems: [0, 1], field: true },
  '8B': { elems: [0, 1], claw: true },
  '8C': { elems: [0, 5], summon: true },
});

function auditPayloadAgainstMasteriesV43(
  sourceTag: string,
  targetMasteries: readonly string[],
  payload: EquipmentStatPayloadV41,
  strictAllPayloadElements: boolean,
  errors: string[],
): void {
  const profs = targetMasteries.map((m) => MASTERY_PROFILES_V43[m]).filter(Boolean);
  if (profs.length === 0) {
    errors.push(`${sourceTag}: unknown targetMasteries [${targetMasteries.join(',')}]`);
    return;
  }
  const anyProf = (fn: (p: MasteryMechanicProfileV43) => boolean) => profs.some(fn);
  if (payload.deploySpeedPct && !anyProf((p) => Boolean(p.deploy))) errors.push(`${sourceTag}: dead deploySpeedPct on [${targetMasteries.join(',')}]`);
  if (payload.constructCapBonus && !anyProf((p) => Boolean(p.constructCap))) errors.push(`${sourceTag}: dead constructCapBonus on [${targetMasteries.join(',')}]`);
  if (payload.fieldAndConstructInc && !anyProf((p) => Boolean(p.field))) errors.push(`${sourceTag}: dead fieldAndConstructInc on [${targetMasteries.join(',')}]`);
  if ((payload.commandPerm || payload.summonDamageInc || payload.summonIasPct || payload.summonLifeInc) && !anyProf((p) => Boolean(p.summon))) {
    errors.push(`${sourceTag}: dead summon/command stat on [${targetMasteries.join(',')}]`);
  }
  if ((payload.clawBodyScale || payload.clawBodyFlat) && !anyProf((p) => Boolean(p.claw))) errors.push(`${sourceTag}: dead clawBody stat on [${targetMasteries.join(',')}]`);
  if ((payload.heatGenEfficiencyPct || payload.heatDissipationPct) && !anyProf((p) => Boolean(p.heat))) errors.push(`${sourceTag}: dead heat stat on [${targetMasteries.join(',')}]`);
  if ((payload.selfBurnDrainReductionPct || payload.grantedSelfBurn) && !anyProf((p) => Boolean(p.selfBurn))) errors.push(`${sourceTag}: dead selfBurn stat on [${targetMasteries.join(',')}]`);
  if (payload.chillBuildUpPct && !anyProf((p) => p.elems.includes(2))) errors.push(`${sourceTag}: dead chillBuildUpPct on [${targetMasteries.join(',')}]`);
  if (payload.poisonFasterTickPct && !anyProf((p) => p.elems.includes(4))) errors.push(`${sourceTag}: dead poisonFasterTickPct on [${targetMasteries.join(',')}]`);
  if (payload.manaPoolToSpellFlatPct && !anyProf((p) => Boolean(p.manaPool))) errors.push(`${sourceTag}: dead manaPoolToSpellFlatPct on [${targetMasteries.join(',')}]`);
  if (payload.shapeshiftStanceCyclePct && !anyProf((p) => Boolean(p.claw))) errors.push(`${sourceTag}: dead shapeshiftStanceCyclePct on [${targetMasteries.join(',')}]`);
  if (payload.dualAilmentReactionPct && !anyProf((p) => Boolean(p.dualAilment))) errors.push(`${sourceTag}: dead dualAilmentReactionPct on [${targetMasteries.join(',')}]`);

  for (const vecKey of ['globalIncByElement', 'sourcePenetration', 'spellAddedFlat', 'localFlat', 'clawBodyFlat'] as const) {
    const vec = payload[vecKey];
    if (!vec) continue;
    const activeIndices = [0, 1, 2, 3, 4, 5].filter((idx) => (vec[idx] ?? 0) > 0);
    if (activeIndices.length === 0) continue;
    const matched = activeIndices.filter((idx) => anyProf((p) => p.elems.includes(idx)));
    if (matched.length === 0) {
      errors.push(`${sourceTag}: ${vecKey} [${activeIndices.join(',')}] has zero overlap with [${targetMasteries.join(',')}]`);
    } else if (strictAllPayloadElements && vecKey !== 'localFlat' && vecKey !== 'clawBodyFlat' && matched.length < activeIndices.length) {
      errors.push(`${sourceTag}: ${vecKey} [${activeIndices.join(',')}] contains dead element index for [${targetMasteries.join(',')}]`);
    }
  }
}

function makeBenchCatalogItem(
  catalogById: ReadonlyMap<string, UnifiedEndgameCatalogEntryV41>,
  uid: string,
  catalogId: string,
): EquipmentInstanceV41 {
  const entry = catalogById.get(catalogId)!;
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

function evaluateFourArchetypesParity(
  catalogById: ReadonlyMap<string, UnifiedEndgameCatalogEntryV41>,
): {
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
  const mkBench = (uid: string, cid: string) => makeBenchCatalogItem(catalogById, uid, cid);
  const rwStaff = ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === 'v41_rw_d6_event_horizon')!;
  const rwArmor = ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === 'v41_rw_g5_cinder_penance')!;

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
      helm: mkBench('s_hm', 'v41_set_1A_helm'),
      gloves: mkBench('s_gl', 'v41_set_1A_gloves'),
      belt: mkBench('s_bt', 'v41_set_1A_belt'),
      bodyArmor: mkRare('s_ar', 'v41_base_26_body_armor_exc', ['v41_aff_core_max_life', 'v41_aff_core_res_all_elem']),
    }],
    ['scatter_unique', {
      mainHand: mkBench('u_mh', 'v41_uniq_c1_arc_conductor'),
      offHand: mkBench('u_oh', 'v41_uniq_storm_prism'),
      helm: mkBench('u_hm', 'v41_uniq_c1_griffon_diadem'),
      bodyArmor: mkBench('u_ar', 'v41_uniq_c3_event_horizon_plate'),
      gloves: mkBench('u_gl', 'v41_uniq_c1_surge_gloves'),
      belt: mkBench('u_bt', 'v41_uniq_c1_leyline_sash'),
    }],
  ];

  const rows: ArchetypeParityMetricsV41[] = setups.map(([archetype, eq]) => {
    const snap = compileLoadoutToBattleWorldV4({ build, equippedBySlot: eq, relicSatchel: satchel, catalog: FORMAL_CATALOG_V41 });
    const skillMult = 1 + 0.08 * ((snap.softSkills.allSkills ?? 0) + (snap.softSkills.classSkills?.c1_elementalist ?? 0));
    const dpsIndex = Math.round((100 + snap.spellAddedFlat[3] * 1.4) * (1 + snap.globalIncByElement[3]) * (1 + snap.sourcePenetration[3] * 0.015) * (1 + snap.globalFcrPct * 0.006) * skillMult);
    const avgElemRes = (snap.effectiveResistances[1] + snap.effectiveResistances[2] + snap.effectiveResistances[3]) / 3;
    const ehpIndex = Math.round(snap.maxLife * (1 + snap.liveArmor / 900) / Math.max(0.25, (1 - snap.physDrPct) * (1 - snap.manaShieldRatio * 0.5) * (1 - avgElemRes / 200)));
    const sustainIndex = Math.round(snap.manaRegenPerSec * 12 + snap.lifeRegenPerSec * 4);
    const loopUtilityIndex = Math.round(snap.globalFcrPct + snap.manaShieldRatio * 100 + snap.sourcePenetration[3] * 2);
    return { archetype, dpsIndex, ehpIndex, sustainIndex, loopUtilityIndex };
  });

  const setRow = rows.find((r) => r.archetype === 'three_piece_set')!;
  const dominates = (other: ArchetypeParityMetricsV41) =>
    setRow.dpsIndex >= other.dpsIndex && setRow.ehpIndex >= other.ehpIndex &&
    setRow.sustainIndex >= other.sustainIndex && setRow.loopUtilityIndex >= other.loopUtilityIndex;
  return {
    rows,
    setStrictlyDominatesScatter:
      dominates(rows.find((r) => r.archetype === 'scatter_unique')!) ||
      dominates(rows.find((r) => r.archetype === 'rare')!),
  };
}

export function runEndgameCatalogParityAuditV41(ctx: EndgameCatalogAuditContextV41): {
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
  const { allUniques, allSetPieces, allCatalogItems, catalogById } = ctx;
  const errors: string[] = [];
  const expandedV46 = ALL_18_THREE_PIECE_SETS_V41.length >= 21;
  const expectedUniques = expandedV46 ? 103 : 88;
  const expectedSets = expandedV46 ? 21 : 18;
  const expectedSetPieces = expandedV46 ? 63 : 54;
  const expectedMis = expandedV46 ? 21 : 18;
  const expectedTotal = expandedV46 ? 187 : 160;
  if (allUniques.length !== expectedUniques) errors.push(`Expected ${expectedUniques} uniques, got ${allUniques.length}`);
  if (ALL_18_THREE_PIECE_SETS_V41.length !== expectedSets) errors.push(`Expected ${expectedSets} sets, got ${ALL_18_THREE_PIECE_SETS_V41.length}`);
  if (allSetPieces.length !== expectedSetPieces) errors.push(`Expected ${expectedSetPieces} set pieces, got ${allSetPieces.length}`);
  if (ALL_18_MONSTER_INFREQUENTS_V41.length !== expectedMis) errors.push(`Expected ${expectedMis} MIs, got ${ALL_18_MONSTER_INFREQUENTS_V41.length}`);
  if (allCatalogItems.length !== expectedTotal) errors.push(`Expected ${expectedTotal} total entries, got ${allCatalogItems.length}`);

  const expandedClasses = new Set(['c2_necromancer', 'c5_paladin', 'c6_assassin']);
  for (const cid of V4_CLASS_IDS) {
    const cnt = allUniques.filter((u) => u.classId === cid).length;
    const expCnt = expandedV46 && expandedClasses.has(cid) ? 16 : 11;
    if (cnt !== expCnt) errors.push(`Class ${cid} expected ${expCnt} uniques, got ${cnt}`);
  }
  const setMasteries = new Set(ALL_18_THREE_PIECE_SETS_V41.map((s) => s.primaryMasteryId));
  const miMasteries = new Set(ALL_18_MONSTER_INFREQUENTS_V41.map((m) => m.primaryMasteryId));
  const auditedMasteries = expandedV46
    ? V4_CANONICAL_MASTERY_IDS
    : V4_CANONICAL_MASTERY_IDS.filter((m) => m !== '2C' && m !== '5C' && m !== '6C');
  for (const mid of auditedMasteries) {
    if (!setMasteries.has(mid)) errors.push(`Missing 3pc set for mastery ${mid}`);
    if (!miMasteries.has(mid)) errors.push(`Missing MI for mastery ${mid}`);
  }
  for (const s of ALL_18_THREE_PIECE_SETS_V41) {
    const slots = new Set(s.pieces.map((p) => p.slot));
    if (slots.size !== 3) errors.push(`Set ${s.setId} must span 3 distinct slots`);
    if (s.twoPieceBonus.permStats || s.threePieceBonus.permStats) errors.push(`Set ${s.setId} bonus must not grant permStats`);
    auditPayloadAgainstMasteriesV43(`${s.setId}:2pc`, [s.primaryMasteryId], s.twoPieceBonus, true, errors);
    auditPayloadAgainstMasteriesV43(`${s.setId}:3pc`, [s.primaryMasteryId], s.threePieceBonus, true, errors);
  }
  for (const m of ALL_18_MONSTER_INFREQUENTS_V41) {
    if (m.miFpRange[0] < 28 || m.miFpRange[1] > 46 || m.miFpRange[0] > m.miFpRange[1]) {
      errors.push(`MI ${m.catalogId} FP range [${m.miFpRange[0]}, ${m.miFpRange[1]}] outside [28, 46]`);
    }
  }
  const seenIds = new Set<string>();
  for (const entry of allCatalogItems) {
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
      auditPayloadAgainstMasteriesV43(`${entry.catalogId}:affix:${aid}`, entry.targetMasteries, fam.buildPayload(fam.tierRanges[3][1]), false, errors);
    }
    if (entry.rarity === 'set' && entry.mechanismPayload.permStats) errors.push(`Set piece ${entry.catalogId} mechanismPayload must not carry permStats`);
    const strictElems = entry.rarity !== 'unique' || entry.targetMasteries.length === 1;
    auditPayloadAgainstMasteriesV43(`${entry.catalogId}:payload`, entry.targetMasteries, entry.mechanismPayload, strictElems, errors);
  }

  const parity = evaluateFourArchetypesParity(catalogById);
  if (parity.setStrictlyDominatesScatter) errors.push('3-piece set strictly dominated scatter across all 4 metrics');

  return {
    ok: errors.length === 0,
    uniqueCount: allUniques.length,
    setCount: ALL_18_THREE_PIECE_SETS_V41.length,
    setPieceCount: allSetPieces.length,
    miCount: ALL_18_MONSTER_INFREQUENTS_V41.length,
    totalCatalogCount: allCatalogItems.length,
    parityRows: parity.rows,
    setStrictlyDominatesScatter: parity.setStrictlyDominatesScatter,
    errors,
  };
}
