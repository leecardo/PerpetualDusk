/**
 * PerpetualDusk V4.1 (M4) · Endgame Catalog (72+54+18=144), Set Bonuses, MI Craftability,
 * Extreme Cap Safety, Same-Budget Parity & Bidirectional Grail/Codex Assertions
 */

import assert from 'node:assert/strict';

export function assertEndgameCatalogAndParity(mod) {
  const {
    auditEndgameCatalogAndSameBudgetParityV41,
    ALL_72_UNIQUES_V41,
    ALL_18_THREE_PIECE_SETS_V41,
    ALL_54_SET_PIECES_V41,
    ALL_18_MONSTER_INFREQUENTS_V41,
    ALL_144_ENDGAME_CATALOG_ITEMS_V41,
    V4_CLASS_IDS,
    V4_CANONICAL_MASTERY_IDS,
  } = mod;

  const rep = auditEndgameCatalogAndSameBudgetParityV41();
  assert.equal(rep.ok, true, `Endgame catalog & parity audit failed:\n${rep.errors.join('\n')}`);
  assert.equal(ALL_72_UNIQUES_V41.length, 103);
  assert.equal(ALL_18_THREE_PIECE_SETS_V41.length, 21);
  assert.equal(ALL_54_SET_PIECES_V41.length, 63);
  assert.equal(ALL_18_MONSTER_INFREQUENTS_V41.length, 21);
  assert.equal(ALL_144_ENDGAME_CATALOG_ITEMS_V41.length, 187);
  assert.equal(rep.setStrictlyDominatesScatter, false, '3-piece set must never strictly dominate scatter across all 4 metrics');

  const expandedC = new Set(['c2_necromancer', 'c5_paladin', 'c6_assassin']);
  for (const cid of V4_CLASS_IDS) {
    assert.equal(ALL_72_UNIQUES_V41.filter((u) => u.classId === cid).length, expandedC.has(cid) ? 16 : 11);
  }
  for (const mid of V4_CANONICAL_MASTERY_IDS) {
    const s = ALL_18_THREE_PIECE_SETS_V41.find((x) => x.primaryMasteryId === mid);
    assert.ok(s, `Missing 3-piece set for mastery ${mid}`);
    assert.equal(new Set(s.pieces.map((p) => p.slot)).size, 3, 'Each set must leave 7 free hero slots');
    const mi = ALL_18_MONSTER_INFREQUENTS_V41.find((x) => x.primaryMasteryId === mid);
    assert.ok(mi && mi.miFpRange[0] >= 28 && mi.miFpRange[1] <= 46, `Invalid MI for ${mid}`);
  }
  return rep;
}

export function assertThreePieceSetActiveOnlyAndFixedPointIsolation(mod) {
  const {
    ALL_18_THREE_PIECE_SETS_V41,
    FORMAL_CATALOG_V41,
    getAffixFamilyByIdV41,
    compileLoadoutToBattleWorldV4,
  } = mod;

  const set1A = ALL_18_THREE_PIECE_SETS_V41.find((s) => s.primaryMasteryId === '1A');
  assert.ok(set1A);
  const mkPieceInst = (piece, uid, overrideBaseId) => {
    const base = FORMAL_CATALOG_V41.getBaseById(overrideBaseId ?? piece.baseId);
    return {
      itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'set', itemLevel: 70,
      maxSockets: base.maxSockets, sockets: [{ kind: 'empty' }], activeRunewordId: null,
      remainingFp: 20, maxInitialFp: 26, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
      locked: false,
      affixes: piece.fixedAffixIds.map((aid) => {
        const f = getAffixFamilyByIdV41(aid);
        return { affixId: aid, scope: f.scope, tier: 3, reqLevel: 1, payload: f.buildPayload(f.tierRanges[2][0]) };
      }),
      totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 30, dropSalvageDust: 5,
      catalogRefId: piece.catalogId, setId: set1A.setId, setPieceId: piece.setPieceId,
    };
  };

  const buildOk = {
    level: 70, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 100 }, activeSlotReplacements: [],
  };
  const satchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };
  const p1 = mkPieceInst(set1A.pieces[0], 'set_p1');
  const p2 = mkPieceInst(set1A.pieces[1], 'set_p2');
  const p3 = mkPieceInst(set1A.pieces[2], 'set_p3');

  const snap1 = compileLoadoutToBattleWorldV4({
    build: buildOk, equippedBySlot: { [set1A.pieces[0].slot]: p1 }, relicSatchel: satchel, catalog: FORMAL_CATALOG_V41,
  });
  assert.equal(snap1.activeSetCounts[set1A.setId], 1);
  assert.equal(snap1.sourceBreakdown.some((t) => t.includes('setBonus:')), false);

  const snap2 = compileLoadoutToBattleWorldV4({
    build: buildOk, equippedBySlot: { [set1A.pieces[0].slot]: p1, [set1A.pieces[1].slot]: p2 },
    relicSatchel: satchel, catalog: FORMAL_CATALOG_V41,
  });
  assert.equal(snap2.activeSetCounts[set1A.setId], 2);
  assert.equal(snap2.sourceBreakdown.includes(`setBonus:${set1A.setId}:2pc`), true);
  assert.equal(snap2.sourceBreakdown.includes(`setBonus:${set1A.setId}:3pc`), false);

  const snap3 = compileLoadoutToBattleWorldV4({
    build: buildOk,
    equippedBySlot: { [set1A.pieces[0].slot]: p1, [set1A.pieces[1].slot]: p2, [set1A.pieces[2].slot]: p3 },
    relicSatchel: satchel, catalog: FORMAL_CATALOG_V41,
  });
  assert.equal(snap3.activeSetCounts[set1A.setId], 3);
  assert.equal(snap3.sourceBreakdown.includes(`setBonus:${set1A.setId}:3pc`), true);
  assert.ok(snap3.sourcePenetration[3] >= 10);

  const buildLow = { ...buildOk, level: 45, allocatedAttributes: { str: 30, dex: 80, vit: 80, ene: 100 } };
  const p3HeavyBelt = mkPieceInst(set1A.pieces[2], 'set_p3_eli', 'v41_base_28_belt_eli');
  const snapDisabled3rd = compileLoadoutToBattleWorldV4({
    build: buildLow,
    equippedBySlot: { [set1A.pieces[0].slot]: p1, [set1A.pieces[1].slot]: p2, [set1A.pieces[2].slot]: p3HeavyBelt },
    relicSatchel: satchel, catalog: FORMAL_CATALOG_V41,
  });
  assert.equal(snapDisabled3rd.heroWear.disabledSlots.includes('belt'), true);
  assert.equal(snapDisabled3rd.activeSetCounts[set1A.setId], 2, 'Disabled set piece must not contribute to 3pc bonus');
  assert.equal(snapDisabled3rd.sourceBreakdown.includes(`setBonus:${set1A.setId}:3pc`), false);
}

function assertExtremeCapStacking(mod, baseBuild) {
  const { compileLoadoutToBattleWorldV4, FORMAL_CATALOG_V41 } = mod;
  const mkExtreme = (uid, baseId, payload) => ({
    itemUid: uid, baseId, tier: 'elite', rarity: 'unique', itemLevel: 85, maxSockets: 2, sockets: [],
    activeRunewordId: null, remainingFp: 0, maxInitialFp: 30, corrupted: true,
    corruptionPayload: payload, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 40, dropSalvageDust: 5,
  });
  const bigPayload = {
    resistances: [0, 90, 90, 90, 90, 90], maxResBonus: [0, 15, 15, 15, 15, 15],
    manaReservationEfficiency: 0.35, commandPerm: 150, physDrPct: 0.30, dodgeChance: 0.35,
  };
  const extremeSnap = compileLoadoutToBattleWorldV4({
    build: { ...baseBuild, level: 90 },
    equippedBySlot: {
      helm: mkExtreme('ex_1', 'v41_base_25_spirit_crown_eli', bigPayload),
      bodyArmor: mkExtreme('ex_2', 'v41_base_26_body_armor_eli', bigPayload),
      amulet: mkExtreme('ex_3', 'v41_base_29_amulet_eli', bigPayload),
    },
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: FORMAL_CATALOG_V41,
  });
  assert.deepEqual(extremeSnap.maxResCaps, [75, 95, 95, 95, 95, 95]);
  assert.deepEqual(extremeSnap.effectiveResistances, [0, 95, 95, 95, 95, 95]);
  assert.equal(extremeSnap.manaReservationEfficiency, 0.60);
  assert.equal(extremeSnap.summonCap, 12);
  assert.equal(extremeSnap.physDrPct, 0.50);
  assert.equal(extremeSnap.dodgeChance, 0.60);
}

export async function assertMiCraftabilityAndExtremeCaps(mod) {
  const {
    ALL_18_MONSTER_INFREQUENTS_V41,
    FORMAL_CATALOG_V41,
    getAffixFamilyByIdV41,
    createFreshPioneerSessionV41,
    V41LiveSession,
  } = mod;

  const mi = ALL_18_MONSTER_INFREQUENTS_V41.find((m) => m.catalogId === 'v41_mi_crimson_cleaver');
  assert.ok(mi);
  const base = FORMAL_CATALOG_V41.getBaseById(mi.baseId);
  const miItem = {
    itemUid: 'mi_craft_1', baseId: base.baseId, tier: base.tier, rarity: 'monster_infrequent',
    itemLevel: 45, maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 36, maxInitialFp: 36, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false,
    affixes: mi.fixedAffixIds.map((aid) => {
      const f = getAffixFamilyByIdV41(aid);
      return { affixId: aid, scope: f.scope, tier: 2, reqLevel: 1, payload: f.buildPayload(f.tierRanges[1][0]) };
    }),
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 22, dropSalvageDust: 3,
    catalogRefId: mi.catalogId,
  };

  const build = {
    level: 65, normalMilestonesCleared: 5, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
    primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 120, dex: 80, vit: 80, ene: 40 }, activeSlotReplacements: [],
  };
  const initSess = {
    ...createFreshPioneerSessionV41({ accountId: 'm4_mi', domain: 'normal', slotId: 's1', heroName: '特绿匠师', build }),
    wallet: {
      gold: 5000, arcaneDust: 200, forgeShards: 20, worldstoneEmbers: 5,
      runes: { R09: 2, R17: 2 }, gems: { gem_ruby_g4: 4 }, jewels: [],
    },
    inventory: [miItem],
  };
  const live = new V41LiveSession({ initialSession: initSess, catalog: FORMAL_CATALOG_V41 });

  for (const craft of [
    { craftId: 'W01', itemUid: 'mi_craft_1', affixId: 'v41_aff_local_wep_flat_phys' },
    { craftId: 'W04', itemUid: 'mi_craft_1', mode: 'deterministic_target', targetSockets: 2 },
    { craftId: 'W05', itemUid: 'mi_craft_1', insert: { kind: 'gem', gemId: 'gem_ruby_g4' } },
    { craftId: 'W08', itemUid: 'mi_craft_1', gemColor: 'ruby' },
    { craftId: 'W09', itemUid: 'mi_craft_1' },
  ]) {
    const res = await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: live.getSession().rev, craft });
    assert.equal(res.ok, true);
  }

  const craftedMi = live.getSession().inventory[0];
  assert.equal(craftedMi.tier, 'exceptional');
  assert.equal(craftedMi.corrupted, true);
  assert.equal(craftedMi.remainingFp, 0);
  assert.equal(craftedMi.affixes.length, 3);
  assertExtremeCapStacking(mod, build);
}

export function assertGrailAndBidirectionalCodexQueries(mod) {
  const { queryCodexEntriesV41, computeGrailProgressSummaryV41 } = mod;

  const c8B = queryCodexEntriesV41({ masteryId: '8B', actionBaseKind: 'C' });
  assert.ok(c8B.length >= 4, 'Must find 8B Claw Body C uniques/set/runewords');
  assert.ok(c8B.some((r) => r.entryId === 'v41_uniq_wild_symbiosis'));

  assert.equal(queryCodexEntriesV41({ section: 'runeword', actionBaseKind: 'B' }).length, 7);
  assert.equal(queryCodexEntriesV41({ section: 'runeword', actionBaseKind: 'K' }).length, 4);
  assert.equal(mod.EXPECTED_AFFIX_FAMILY_COUNT, 109);
  assert.equal(queryCodexEntriesV41({ section: 'affix' }).length, mod.EXPECTED_AFFIX_FAMILY_COUNT);
  assert.equal(queryCodexEntriesV41({ section: 'relic', keyword: '破免' }).length, 6);

  const grailNormal = computeGrailProgressSummaryV41({
    domain: 'normal',
    discoveredCatalogIds: ['v41_uniq_storm_prism', 'v41_set_cathedral_shield', 'v41_mi_crimson_cleaver'],
    discoveredNaturalT0Count: 2,
  });
  const grailExpert = computeGrailProgressSummaryV41({
    domain: 'expert', discoveredCatalogIds: [], discoveredNaturalT0Count: 0,
  });
  assert.equal(grailNormal.totalCatalogCount, 187);
  assert.equal(grailNormal.discoveredCount, 3);
  assert.equal(grailNormal.uniqueDiscovered, 1);
  assert.equal(grailNormal.setPieceDiscovered, 1);
  assert.equal(grailNormal.miDiscovered, 1);
  assert.equal(grailNormal.discoveredNaturalT0Count, 2);
  assert.equal(grailExpert.discoveredCount, 0);
}
