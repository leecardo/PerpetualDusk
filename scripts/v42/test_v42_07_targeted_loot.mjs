#!/usr/bin/env node
/**
 * PerpetualDusk V4.2.0.7 · Targeted MI Drops, Per-MI Soft Pity, Specialty Material Biases,
 * G4 Gem Drops, Lv.99 Caps & Special Endgame Realm Reward Tests (M05, M06 & Zero-Regression Gate)
 */

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from './src/core-sim/v4/contracts/index.ts';
      export * from './src/core-sim/v4/foundation/rng.ts';
      export * from './src/core-sim/v4/itemization/index.ts';
      export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42.ts';
      export * as fixturesV42 from './scripts/v42/fixturesV42.ts';
    `,
  },
  bundle: true, platform: 'node', format: 'cjs', write: false,
});
const mod = {};
new Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url));
const m = mod.exports;

const EMPTY_PITY = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
const EMPTY_GRAIL = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };

function makeBuild(classId = 'c1_elementalist', masteryId = '1A', level = 90) {
  return {
    level, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 100, dex: 100, vit: 100, ene: 100 }, activeSlotReplacements: [],
  };
}

function makeSession(difficulty = 'hell', seed = 420701, classId = 'c1_elementalist', masteryId = '1A') {
  return {
    ...m.createFreshPioneerSessionV41({
      accountId: 'v42_07_acc', domain: 'normal', slotId: 'v41_normal_slot_1',
      heroName: '掉落测试旅人', build: makeBuild(classId, masteryId, 90), seed,
    }),
    difficulty,
  };
}

function assertOnlyLootStreamMoved(beforeRng, afterRng, label) {
  assert.equal(afterRng.combatHitAndCrit, beforeRng.combatHitAndCrit, `${label}: combatHitAndCrit`);
  assert.equal(afterRng.triggerAndProc, beforeRng.triggerAndProc, `${label}: triggerAndProc`);
  assert.equal(afterRng.encounterSpawn, beforeRng.encounterSpawn, `${label}: encounterSpawn`);
}

function settleWave(sess, overrides = {}, mf = 50) {
  const res = m.applyStashOrCombatIntentV41(sess, {
    kind: 'settle_wave_loot_v41', expectedRev: sess.rev, claimId: sess.claimWatermark + 1,
    areaLevel: 85, goldGain: 200, dustGain: 4, shardGain: 2, emberGain: 0,
    rollEquipmentDrop: false, rollMaterialDrop: false, ...overrides,
  }, mf);
  assert.ok(res.next, `settleWave failed: ${res.errorCode}`);
  return res.next;
}

function sumGemGrade(gems, grade) {
  return Object.entries(gems).filter(([k]) => k.endsWith(`_g${grade}`)).reduce((a, [, v]) => a + v, 0);
}

// 1. Default context zero-regression, RNG isolation & Lv.99 clamps
function testDefaultZeroRegressionAndLv99Caps() {
  let s = makeSession('hell', 777001);
  const rng0 = s.runtime.rng;
  for (let i = 0; i < 400; i++) {
    s = settleWave(s, { areaLevel: 85, rollEquipmentDrop: true, rollMaterialDrop: true, isBossEncounter: false });
  }
  assertOnlyLootStreamMoved(rng0, s.runtime.rng, 'default V4.1 waves');
  assert.equal(s.lootProgress.miMissCounts, undefined, 'default leaves miMissCounts undefined');
  assert.equal(s.lootProgress.collectedSunderElements, undefined, 'default leaves collectedSunderElements undefined');
  assert.equal([...s.inventory, ...(s.stash ?? [])].filter((x) => x.rarity === 'monster_infrequent').length, 0);
  assert.equal(sumGemGrade(s.wallet.gems, 4), 0, 'default V4.1 context does not alter gem pool with G4');

  const r99 = m.rollExpeditionLootV41({
    rngStreams: m.createRngStreamsV4(9901), difficulty: 'hell', areaLevel: 99,
    nextItemSequence: 1, lootProgress: EMPTY_PITY, grail: EMPTY_GRAIL,
  });
  const r120 = m.rollExpeditionLootV41({
    rngStreams: m.createRngStreamsV4(9901), difficulty: 'hell', areaLevel: 120,
    nextItemSequence: 1, lootProgress: EMPTY_PITY, grail: EMPTY_GRAIL,
  });
  assert.equal(r99.item.itemLevel, 99, 'lootPipelineV41 allows alvl 99');
  assert.equal(r120.item.itemLevel, 99, 'lootPipelineV41 clamps alvl > 99 to 99');
  assert.equal(settleWave(makeSession('hell', 9902), { areaLevel: 99, rollEquipmentDrop: true, rollMaterialDrop: true }).inventory[0].itemLevel, 99);

  const fw = m.fixturesV42.wave;
  const sFix0 = makeSession(fw.difficulty, 4201);
  const sFix1 = settleWave(sFix0, { areaLevel: fw.areaLevel, rollEquipmentDrop: true, rollMaterialDrop: true, lootContextV42: fw.lootContextV42 });
  assertOnlyLootStreamMoved(sFix0.runtime.rng, sFix1.runtime.rng, 'fixturesV42.wave');
  assert.ok(sFix1.lootProgress.miMissCounts, 'fixturesV42.wave initializes miMissCounts');
}

// 2. M05: 12 maps / 18 MIs at minDifficulty, 0.8499 vs 0.85 branch, fallback-to-same, dual counters, ineligible & retry
function testM05TargetedMiDropsAndSoftPity() {
  const miWaypoints = m.WAYPOINT_HUNT_ZONES_V42.filter((w) => w.namedTargets.length > 0);
  const allTargets = miWaypoints.flatMap((w) => w.namedTargets.map((t) => ({ wp: w, target: t })));
  assert.equal(miWaypoints.length, 15, '15 MI-bound waypoints');
  assert.equal(allTargets.length, 21, '21 MI bindings');

  assert.equal(m.computeMiSoftPityMultV42(0), 1);
  assert.ok(m.computeMiSoftPityMultV42(1) > 1 && m.computeMiSoftPityMultV42(15) > m.computeMiSoftPityMultV42(8));
  assert.ok(m.computeMiSoftPityMultV42(30) > m.computeMiSoftPityMultV42(15));
  assert.equal(m.computeMiSoftPityMultV42(500), m.MI_SOFT_PITY_MAX_MULT_V42);
  assert.ok(m.computeMiPoolEntryChanceV42(500, 1) < 1, 'no fixed hard-pity turn count');

  const all18Entries = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((c) => c.rarity === 'monster_infrequent');
  assert.equal(all18Entries.length, 21);
  const targetA = all18Entries[0];
  const selT = m.selectTargetedMiCatalogEntryV42(targetA, all18Entries, 0.8499, 0.99);
  assert.equal(selT.branch, 'targeted');
  assert.equal(selT.entry.catalogId, targetA.catalogId);
  assert.equal(selT.fellBackToSameTarget, false);

  const selSame = m.selectTargetedMiCatalogEntryV42(targetA, all18Entries, 0.85, 0.0);
  assert.equal(selSame.branch, 'fallback_pool');
  assert.equal(selSame.entry.catalogId, targetA.catalogId);
  assert.equal(selSame.fellBackToSameTarget, true, 'fallback pool includes target itself');

  const selOther = m.selectTargetedMiCatalogEntryV42(targetA, all18Entries, 0.85, 0.5);
  assert.equal(selOther.branch, 'fallback_pool');
  assert.notEqual(selOther.entry.catalogId, targetA.catalogId);

  const normalThree = new Map([
    ['v41_mi_2A_cryptlord_wand', ['wp_a1_crypt', 9]],
    ['v41_mi_crimson_cleaver', ['wp_a2_sun_arena', 15]],
    ['v41_mi_8A_stormroot_club', ['wp_a3_flayer_mire', 21]],
  ]);

  for (let idx = 0; idx < allTargets.length; idx++) {
    const { wp, target } = allTargets[idx];
    const entry = m.getEndgameCatalogEntryByIdV41(target.miCatalogId);
    const minDiff = entry.minDifficulty;
    const alvl = wp.levels[minDiff];
    if (normalThree.has(entry.catalogId)) {
      const [expWp, expLvl] = normalThree.get(entry.catalogId);
      assert.equal(minDiff, 'normal');
      assert.equal(wp.waypointId, expWp);
      assert.equal(alvl, expLvl);
    }
    const ctx = m.buildWaypointLootContextBaseV42({
      waypointId: wp.waypointId, difficulty: minDiff, effectiveAreaLevel: alvl, isFinalWave: true, miDropMult: 1,
    });
    assert.ok(ctx.namedMiCatalogIds?.includes(entry.catalogId));

    let s = makeSession(minDiff, 50000 + idx * 97);
    let dropped = null;
    for (let w = 0; w < 250 && !dropped; w++) {
      const prev = new Set([...s.inventory, ...(s.stash ?? [])].map((it) => it.itemUid));
      s = settleWave(s, { areaLevel: alvl, lootContextV42: ctx });
      dropped = [...s.inventory, ...(s.stash ?? [])].find((it) => !prev.has(it.itemUid) && it.catalogRefId === entry.catalogId) ?? null;
    }
    assert.ok(dropped, `MI ${entry.catalogId} dropped at ${wp.waypointId} ${minDiff} Lv.${alvl}`);
    assert.ok(s.grail.discoveredCatalogIds.includes(entry.catalogId));
    assert.equal(s.lootProgress.miMissCounts[entry.catalogId], 0);
  }

  verifyM05EmpiricalRateDualCountersAndRetry();
}

function verifyM05EmpiricalRateDualCountersAndRetry() {
  // Empirical Hell conditional same-target rate near 0.85 + 0.15/18 = 0.8583 (do NOT assert === 0.85)
  const targetH = 'v41_mi_3B_orrery_crown';
  let rngE = m.createRngStreamsV4(202607);
  let grailE = EMPTY_GRAIL;
  let progE = EMPTY_PITY;
  let seqE = 0, empHits = 0, empSame = 0, empOther = 0;
  assert.equal(m.NAMED_MI_BASE_POOL_CHANCE_V42, 0.015);
  assert.equal(m.MI_SOFT_PITY_MAX_MULT_V42, 2.8);
  assert.equal(m.MI_DISCOVERED_REPEAT_DAMPENER_V42, 0.65);
  for (let i = 0; i < 6000; i++) {
    const r = m.rollTargetedNamedMiDropsV42({
      rngStreams: rngE, difficulty: 'hell', areaLevel: 85, nextItemSequence: seqE,
      lootProgress: progE, grail: grailE, namedMiCatalogIds: [targetH], miDropMult: 1.0, baseChance: 0.25,
    });
    rngE = r.nextRng; seqE = r.nextItemSequence; progE = r.nextLootProgress; grailE = r.nextGrail;
    for (const it of r.items) { empHits++; if (it.catalogRefId === targetH) empSame++; else empOther++; }
  }
  const sameRate = empSame / empHits;
  assert.ok(empHits > 800 && empOther > 50 && sameRate > 0.82 && sameRate < 0.90, `rate=${sameRate.toFixed(4)}`);

  // Dual counters: A falls back to B while B misses => A+1, B=0; other legal source resets C; unrelated kept
  const [idA, idB, idC] = ['v41_mi_2A_cryptlord_wand', 'v41_mi_8C_totem_amulet', 'v41_mi_1A_stormspire_wand'];
  const updDual = m.updateMiMissCountsAfterWaveV42({ [idA]: 5, [idB]: 7, [idC]: 4 }, [idA, idB], new Set([idB]));
  assert.deepEqual(updDual, { [idA]: 6, [idB]: 0, [idC]: 4 });
  assert.deepEqual(m.updateMiMissCountsAfterWaveV42(updDual, [], new Set([idC])), { [idA]: 6, [idB]: 0, [idC]: 0 });

  // Ineligible target consumes zero RNG and accumulates zero pity
  const sInelig = makeSession('normal', 61001);
  const rInelig = m.rollTargetedNamedMiDropsV42({
    rngStreams: sInelig.runtime.rng, difficulty: 'normal', areaLevel: 9, nextItemSequence: 0,
    lootProgress: sInelig.lootProgress, grail: sInelig.grail, namedMiCatalogIds: [idB], miDropMult: 1,
  });
  assert.equal(rInelig.items.length, 0);
  assert.deepEqual(rInelig.nextRng, sInelig.runtime.rng);
  assert.equal(rInelig.nextLootProgress.miMissCounts, undefined);

  // Full stash & duplicate claim retry safety
  const sBase = makeSession('hell', 62001);
  const ctxDual = { sourceKind: 'waypoint', waypointId: 'wp_a1_crypt', namedMiCatalogIds: [idA, idB], miDropMult: 1 };
  const sFull = { ...sBase, stash: Array.from({ length: 500 }, (_, i) => ({ itemUid: `dummy_${i}` })) };
  assert.equal(m.applyStashOrCombatIntentV41(sFull, {
    kind: 'settle_wave_loot_v41', expectedRev: sFull.rev, claimId: 1, areaLevel: 68, goldGain: 100,
    rollEquipmentDrop: false, lootContextV42: ctxDual,
  }, 50).errorCode, 'STASH_CAPACITY_FULL');
  const sOk1 = settleWave(sBase, { areaLevel: 68, lootContextV42: ctxDual });
  assert.equal(m.applyStashOrCombatIntentV41(sOk1, {
    kind: 'settle_wave_loot_v41', expectedRev: sOk1.rev, claimId: 1, areaLevel: 68, goldGain: 100,
    rollEquipmentDrop: false, lootContextV42: ctxDual,
  }, 50).errorCode, 'DUPLICATE_OR_STALE_CLAIM_WATERMARK');
  assert.deepEqual(settleWave(sBase, { areaLevel: 68, lootContextV42: ctxDual }), sOk1);
}

// 3. M06: Countess double rune (<= R18), Flayer Mire G4 (Hell only), Astral normalized facets, relic tilts, equipment biases
function testM06SpecialtyBiasesG4AndCountess() {
  const countessBias = m.getWaypointByIdV42('wp_a1_countess').specialtyBias;
  let rngC = m.createRngStreamsV4(30001), progC = EMPTY_PITY, runesC = {}, doubleWaves = 0, maxExtra = 0;
  for (let i = 0; i < 1000; i++) {
    const prevCnt = Object.values(runesC).reduce((a, b) => a + b, 0);
    const r = m.resolveMaterialDropV42({
      rngStreams: rngC, difficulty: 'hell', areaLevel: 72, uid: `c_${i}`,
      lootProgress: progC, runes: runesC, gems: {}, jewels: [], relics: [], specialtyBias: countessBias,
    });
    rngC = r.nextRng; progC = r.nextLootProgress; runesC = r.nextRunes;
    assert.ok(r.extraRuneId);
    const ord = Number(r.extraRuneId.slice(1));
    assert.ok(ord >= 1 && ord <= 18, `extra rune ${r.extraRuneId} <= R18`);
    maxExtra = Math.max(maxExtra, ord);
    const delta = Object.values(runesC).reduce((a, b) => a + b, 0) - prevCnt;
    assert.equal(delta, r.primaryKind === 'rune' ? 2 : 1, 'non-recursive double rune roll');
    if (r.primaryKind === 'rune') doubleWaves++;
  }
  assert.ok(doubleWaves > 250 && maxExtra === 18);

  const normC = m.resolveMaterialDropV42({
    rngStreams: m.createRngStreamsV4(30002), difficulty: 'normal', areaLevel: 7, uid: 'cn_1',
    lootProgress: EMPTY_PITY, runes: {}, gems: {}, jewels: [], relics: [], specialtyBias: countessBias,
  });
  assert.ok(m.ALL_24_RUNES_V41.find((x) => x.runeId === normC.extraRuneId).reqLevel <= 9);

  // Flayer Mire Hell G4 vs low-difficulty no-upgrade
  const flayerHellBias = m.resolveWaypointSpecialtyBiasV42(m.getWaypointByIdV42('wp_a3_flayer_mire'), 'hell');
  assert.equal(flayerHellBias.allowG4Gem, true);
  let rngF = m.createRngStreamsV4(40001), gemsHell = {};
  for (let i = 0; i < 600; i++) {
    const r = m.resolveMaterialDropV42({
      rngStreams: rngF, difficulty: 'hell', areaLevel: 84, uid: `fh_${i}`,
      lootProgress: EMPTY_PITY, runes: {}, gems: gemsHell, jewels: [], relics: [], specialtyBias: flayerHellBias,
    });
    rngF = r.nextRng; gemsHell = r.nextGems;
  }
  assert.ok(sumGemGrade(gemsHell, 4) > 100 && sumGemGrade(gemsHell, 3) > 100);

  for (const [diff, alvl] of [['normal', 21], ['nightmare', 46], ['nightmare', 74]]) {
    let rngLow = m.createRngStreamsV4(40100), gemsLow = {};
    for (let i = 0; i < 300; i++) {
      const r = m.resolveMaterialDropV42({
        rngStreams: rngLow, difficulty: diff, areaLevel: alvl, uid: `fl_${diff}_${i}`,
        lootProgress: EMPTY_PITY, runes: {}, gems: gemsLow, jewels: [], relics: [],
        specialtyBias: { gemMult: 2.5, allowG4Gem: true },
      });
      rngLow = r.nextRng; gemsLow = r.nextGems;
    }
    assert.equal(sumGemGrade(gemsLow, 4), 0, `${diff} Lv.${alvl} drops 0 G4`);
  }
  assert.equal(m.rollGemGradeV42({ difficulty: 'hell', areaLevel: 85, gradeRoll01: 0.24 }), 4);
  assert.equal(m.rollGemGradeV42({ difficulty: 'hell', areaLevel: 85, gradeRoll01: 0.25 }), 3);
  assert.equal(m.rollGemGradeV42({ difficulty: 'hell', areaLevel: 75, gradeRoll01: 0.01 }), 3);

  verifyM06AstralRelicsAndEquipBiases();
}

function verifyM06AstralRelicsAndEquipBiases() {
  // Astral Plains normalized facet weight
  const astralBias = m.getWaypointByIdV42('wp_a4_astral_plains').specialtyBias;
  const wA = m.computeNormalizedMaterialWeightsV42({ difficulty: 'hell', areaLevel: 85, specialtyBias: astralBias });
  const expFacet = (0.02 * 2.6) / (0.22 + 0.05 + 0.05 * 1.6 + 0.02 * 2.6 + 0.66);
  assert.ok(Math.abs(wA.uniqueFacet - expFacet) < 1e-9 && wA.uniqueFacet < 0.02 * 2.6);
  assert.ok(Math.abs(wA.rune + wA.relic + wA.rareJewel + wA.uniqueFacet + wA.gem - 1) < 1e-9);

  let rngA = m.createRngStreamsV4(50001), astralFacets = 0;
  for (let i = 0; i < 4000; i++) {
    const r = m.resolveMaterialDropV42({
      rngStreams: rngA, difficulty: 'hell', areaLevel: 85, uid: `ap_${i}`,
      lootProgress: EMPTY_PITY, runes: {}, gems: {}, jewels: [], relics: [], specialtyBias: astralBias,
    });
    rngA = r.nextRng;
    if (r.primaryKind === 'uniqueFacet') astralFacets++;
  }
  assert.ok(Math.abs(astralFacets / 4000 - expFacet) < 0.012);

  // Relic filter tilts still preserve Hell natural sunder drops
  for (const [wpId, pred, minShare] of [
    ['wp_a1_crypt', (r) => r.size === 1, 0.55],
    ['wp_a5_nihlathak', (r) => Boolean(r.payload.classPrimarySkills), 0.25],
    ['wp_a3_kurast_outpost', (r) => ['v41_relic_grand_command', 'v41_relic_grand_summon_pack', 'v41_relic_grand_construct_clock'].includes(r.relicDefId), 0.25],
  ]) {
    const bias = m.getWaypointByIdV42(wpId).specialtyBias;
    let rngR = m.createRngStreamsV4(60001), relics = [];
    for (let i = 0; i < 3000; i++) {
      const r = m.resolveMaterialDropV42({
        rngStreams: rngR, difficulty: 'hell', areaLevel: 85, uid: `${wpId}_${i}`,
        lootProgress: EMPTY_PITY, runes: {}, gems: {}, jewels: [], relics, specialtyBias: bias,
      });
      rngR = r.nextRng; relics = r.nextRelics ?? [];
    }
    assert.ok(relics.length > 150 && relics.filter(pred).length / relics.length >= minShare);
    assert.ok(relics.some((r) => r.isSunderRelic), `${wpId} preserves Hell sunders`);
  }

  // Secret Cow & Andariel equipment biases
  const cowBias = m.getRealmSpecByKindV42('secret_cow').specialtyBias;
  let cow2Soc = 0, base2Soc = 0, rngCow = m.createRngStreamsV4(70001), rngBase = m.createRngStreamsV4(70001);
  for (let i = 1; i <= 1200; i++) {
    const c = m.rollExpeditionLootV41({
      rngStreams: rngCow, difficulty: 'hell', areaLevel: 84, nextItemSequence: i, lootProgress: EMPTY_PITY, grail: EMPTY_GRAIL,
      lootContextV42: { sourceKind: 'realm', realmKind: 'secret_cow', specialtyBias: cowBias },
    });
    rngCow = c.nextRng; if (c.item.rarity === 'normal' && c.item.sockets.length >= 2) cow2Soc++;
    const b = m.rollExpeditionLootV41({
      rngStreams: rngBase, difficulty: 'hell', areaLevel: 84, nextItemSequence: i, lootProgress: EMPTY_PITY, grail: EMPTY_GRAIL,
    });
    rngBase = b.nextRng; if (b.item.rarity === 'normal' && b.item.sockets.length >= 2) base2Soc++;
  }
  assert.ok(cow2Soc > base2Soc * 2.2, `Cow 2+soc normal (${cow2Soc}) >> base (${base2Soc})`);

  const andyBias = m.getWaypointByIdV42('wp_a1_andariel').specialtyBias;
  let andyJew = 0, baseJew = 0, rngAndy = m.createRngStreamsV4(71001);
  rngBase = m.createRngStreamsV4(71001);
  for (let i = 1; i <= 1500; i++) {
    const a = m.rollExpeditionLootV41({
      rngStreams: rngAndy, difficulty: 'hell', areaLevel: 75, nextItemSequence: i, lootProgress: EMPTY_PITY, grail: EMPTY_GRAIL,
      isBossEncounter: true, lootContextV42: { sourceKind: 'waypoint', waypointId: 'wp_a1_andariel', specialtyBias: andyBias },
    });
    rngAndy = a.nextRng;
    if (['ring', 'amulet'].includes(m.getFormalBaseByIdV41(a.item.baseId).category)) andyJew++;
    const b = m.rollExpeditionLootV41({
      rngStreams: rngBase, difficulty: 'hell', areaLevel: 75, nextItemSequence: i, lootProgress: EMPTY_PITY, grail: EMPTY_GRAIL,
      isBossEncounter: true,
    });
    rngBase = b.nextRng;
    if (['ring', 'amulet'].includes(m.getFormalBaseByIdV41(b.item.baseId).category)) baseJew++;
  }
  assert.ok(andyJew > baseJew * 1.5, `Andariel jewelry (${andyJew}) > base (${baseJew})`);
}

// 4. Special Endgame Realm Rewards, Sunder History, Ember Rules & Deterministic Replay
function testSpecialRealmRewardsAndEmbers() {
  const s0 = makeSession('hell', 80001, 'c4_bloodsworn', '4A');
  const sReaperSigil = settleWave(s0, {
    areaLevel: 92, emberGain: 1,
    lootContextV42: {
      sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'sigils', wsBonusMult: 2,
      guaranteedRealmReward: { guaranteedNaturalT0: true, guaranteedUniqueFacet: true, bonusEmbers: 5 },
    },
  });
  assert.equal(sReaperSigil.wallet.worldstoneEmbers, 5);
  assert.ok(sReaperSigil.inventory.some((x) => x.isNaturalT0 && x.rarity === 'rare' && x.naturalT0AffixId));
  assert.equal(sReaperSigil.grail.discoveredNaturalT0Count, 1);
  assert.equal(sReaperSigil.wallet.jewels.filter((j) => j.rarity === 'unique').length, 1);

  const sReaperAlt = settleWave(s0, {
    areaLevel: 92, emberGain: 1,
    lootContextV42: {
      sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'embers', wsBonusMult: 2,
      guaranteedRealmReward: { guaranteedNaturalT0: true, guaranteedUniqueFacet: true, bonusEmbers: 5 },
    },
  });
  assert.equal(sReaperAlt.wallet.worldstoneEmbers, 0, 'ember-paid Reaper yields 0 embers');
  assert.ok(sReaperAlt.inventory.some((x) => x.isNaturalT0));
  assert.equal(sReaperAlt.wallet.jewels.filter((j) => j.rarity === 'unique').length, 1);

  assert.equal(settleWave(s0, {
    areaLevel: 92, emberGain: 1,
    lootContextV42: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'sigils', wsBonusMult: 2 },
  }).wallet.worldstoneEmbers, 0, 'realm mid-wave suppresses embers');

  assert.equal(settleWave(s0, {
    areaLevel: 85, emberGain: 1, isBossEncounter: true,
    lootContextV42: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', wsBonusMult: 2, guaranteedRealmReward: { bonusEmbers: 1 } },
  }).wallet.worldstoneEmbers, 1, 'Baal fixed +1 merged without duplication or wsBonusMult');

  // Unowned-preferred facet ((N-2) wallet + 1 socketed => must drop Nth)
  const fTotal = m.ALL_18_UNIQUE_FACET_JEWELS_V41.length;
  const ownedPrev = m.ALL_18_UNIQUE_FACET_JEWELS_V41.slice(0, fTotal - 2).map((f, i) => m.instantiateUniqueFacetJewelV41(f.facetDefId, `own_${i}`));
  const sockPrev = m.instantiateUniqueFacetJewelV41(m.ALL_18_UNIQUE_FACET_JEWELS_V41[fTotal - 2].facetDefId, 'own_sock');
  const sFacetPrev = {
    ...s0, wallet: { ...s0.wallet, jewels: ownedPrev },
    inventory: [{ itemUid: 'sock_host', baseId: 'v41_base_26_body_armor_eli', tier: 'elite', rarity: 'rare', itemLevel: 85, maxSockets: 4, sockets: [{ kind: 'jewel', jewel: sockPrev }], activeRunewordId: null, remainingFp: 20, maxInitialFp: 20, corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [], totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 10, dropSalvageDust: 1 }],
  };
  const sFacetLast = settleWave(sFacetPrev, {
    areaLevel: 92, lootContextV42: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'sigils', guaranteedRealmReward: { guaranteedUniqueFacet: true, bonusEmbers: 5 } },
  });
  assert.equal(sFacetLast.wallet.jewels.at(-1).uniqueJewelFamilyId, m.ALL_18_UNIQUE_FACET_JEWELS_V41[fTotal - 1].uniqueJewelFamilyId);

  verifyUberDcloneAndDeterministicReplay();
}

function verifyUberDcloneAndDeterministicReplay() {
  // Uber Tristram: 6 clears yield 6 distinct sunders even after discarding from wallet; 7th => class skiller
  let sUber = makeSession('hell', 82001, 'c4_bloodsworn', '4A');
  const gotElems = [];
  for (let i = 0; i < 6; i++) {
    sUber = settleWave(sUber, {
      areaLevel: 88, emberGain: 1,
      lootContextV42: { sourceKind: 'realm', realmKind: 'uber_tristram', paymentKind: 'organs', guaranteedRealmReward: { sunderMode: 'random_missing', bonusEmbers: 3 } },
    });
    const rel = sUber.wallet.relics.at(-1);
    assert.ok(rel.isSunderRelic);
    gotElems.push(rel.payload.sunderElement);
    sUber = { ...sUber, wallet: { ...sUber.wallet, relics: [] } };
  }
  assert.equal(new Set(gotElems).size, 6);
  assert.equal(sUber.wallet.worldstoneEmbers, 18);
  sUber = settleWave(sUber, {
    areaLevel: 88, emberGain: 1,
    lootContextV42: { sourceKind: 'realm', realmKind: 'uber_tristram', paymentKind: 'organs', guaranteedRealmReward: { sunderMode: 'random_missing', bonusEmbers: 3 } },
  });
  assert.equal(sUber.wallet.relics.at(-1).relicDefId, 'v41_relic_grand_skiller_martial');

  // resolveChosenSunderClaimV42: valid pick, reject duplicate, fallback to class skiller when all 6 collected
  const c1 = m.resolveChosenSunderClaimV42({
    classId: 'c7_ranger', lootProgress: { ...EMPTY_PITY, collectedSunderElements: ['fire'] }, chosenElement: 'cold', relicUid: 'ch_1',
  });
  assert.equal(c1.ok, true); assert.equal(c1.relic.payload.sunderElement, 'cold');
  assert.equal(m.resolveChosenSunderClaimV42({ classId: 'c7_ranger', lootProgress: c1.nextLootProgress, chosenElement: 'cold', relicUid: 'ch_2' }).ok, false);
  const cAll = m.resolveChosenSunderClaimV42({ classId: 'c7_ranger', lootProgress: sUber.lootProgress, chosenElement: 'fire', relicUid: 'ch_3' });
  assert.equal(cAll.ok, true); assert.equal(cAll.fallbackToSkiller, true); assert.equal(cAll.relic.relicDefId, 'v41_relic_grand_skiller_wild');

  // World DClone: excludes sunders once all 6 collected, grants +3 embers
  let sDc = { ...makeSession('hell', 83001, 'c1_elementalist', '1A'), lootProgress: sUber.lootProgress };
  for (let i = 0; i < 30; i++) {
    sDc = settleWave(sDc, {
      areaLevel: 90, emberGain: 1,
      lootContextV42: { sourceKind: 'realm', realmKind: 'world_dclone', guaranteedRealmReward: { bonusEmbers: 3 } },
    });
  }
  assert.equal(sDc.wallet.worldstoneEmbers, 90);
  assert.equal(sDc.wallet.relics.filter((r) => r.isSunderRelic).length, 0);
  assert.ok(sDc.wallet.relics.some((r) => r.relicDefId === 'v41_relic_grand_prismatic'));
  assert.ok(sDc.wallet.relics.some((r) => r.relicDefId === 'v41_relic_grand_skiller_arcane'));

  // Deterministic replay
  const runSeq = (seed) => {
    let cur = makeSession('hell', seed);
    cur = settleWave(cur, { areaLevel: 85, rollEquipmentDrop: true, rollMaterialDrop: true, lootContextV42: m.fixturesV42.wave.lootContextV42 });
    cur = settleWave(cur, {
      areaLevel: 92, rollEquipmentDrop: true, rollMaterialDrop: true,
      lootContextV42: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'sigils', guaranteedRealmReward: { guaranteedNaturalT0: true, guaranteedUniqueFacet: true, bonusEmbers: 5 } },
    });
    return cur;
  };
  assert.deepEqual(runSeq(919191), runSeq(919191));
}

testDefaultZeroRegressionAndLv99Caps();
testM05TargetedMiDropsAndSoftPity();
testM06SpecialtyBiasesG4AndCountess();
testSpecialRealmRewardsAndEmbers();
console.log('[V4.2.0.7 Targeted Loot & Special Rewards GREEN] Zero-regression, Lv.99 caps, M05 (12 maps/18 MIs/0.8499 vs 0.85/dual pity/ineligible/retry), M06 (Countess double <=R18/Flayer G4/Astral normalized facets/relic tilts/cow & boss biases), and realm rewards (Uber/WT3 T0+Facet/DClone/Embers) ALL PASSED.');
