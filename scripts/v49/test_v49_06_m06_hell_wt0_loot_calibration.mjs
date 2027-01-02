#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 · M06 Hell WT0 Holy Grail & Loot Calibration Gate
 * Verifies strict Hell-WT0-only (`difficulty === 'hell' && tormentTier === 0` on `waypoint | expedition`)
 * scoping for C1..C5, zero collateral impact on Normal/Nightmare/WT1..3/Realms/unscoped compat paths,
 * UI specialty parity (`×1.6` vs `×2.1`), online/offline reward equivalence, and cross-class MI pity safety.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

const tmp = mkdtempSync(join(tmpdir(), 'pd-v491-m06-'));
let api;
try {
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  const out = join(tmp, 'm06_bundle.cjs');
  buildSync({
    platform: 'node', bundle: true, outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/itemization/lootBalancePolicyV44';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/offlineWaveSettlementV42';
        export * from './src/ui-shell/controllers/waypointAndCodexUiV42';
        export * from './src/storage-adapter/v41/casProtocolV41';
      `,
    },
  });
  api = createRequire(import.meta.url)(out);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

function testScopeGuardAndConstants() {
  assert.equal(api.HELL_WT0_WAYPOINT_BOSS_EQUIP_PCT_V491, 38);
  assert.equal(api.HELL_WT0_UNIQUE_BASE_RATE_V491, 0.0029);
  assert.equal(api.HELL_WT0_SET_OR_MI_BASE_RATE_V491, 0.0034);
  assert.equal(api.HELL_WT0_MEPHISTO_UNIQUE_SET_MULT_V491, 1.6);
  assert.equal(api.HELL_WT0_NAMED_MI_BASE_CHANCE_V491, 0.0115);
  assert.equal(api.HELL_WT0_OFF_CLASS_MI_PITY_CAP_V491, 1.6);
  assert.equal(api.NAMED_MI_BASE_POOL_CHANCE_V42, 0.015);
  assert.equal(api.MI_SOFT_PITY_MAX_MULT_V42, 2.8);

  assert.equal(api.isHellWt0ScopedLootContextV491('hell', { sourceKind: 'waypoint', tormentTier: 0 }), true);
  assert.equal(api.isHellWt0ScopedLootContextV491('hell', { sourceKind: 'expedition', tormentTier: 0 }), true);
  // Negative scope guards: never trigger on missing tormentTier, WT1..3, Normal, NM, Torment, or Realms
  assert.equal(api.isHellWt0ScopedLootContextV491('hell', { sourceKind: 'waypoint' }), false);
  assert.equal(api.isHellWt0ScopedLootContextV491('hell', undefined), false);
  for (const wt of [1, 2, 3]) {
    assert.equal(api.isHellWt0ScopedLootContextV491('hell', { sourceKind: 'waypoint', tormentTier: wt }), false);
    assert.equal(api.isHellWt0ScopedLootContextV491('torment', { sourceKind: 'waypoint', tormentTier: wt }), false);
  }
  assert.equal(api.isHellWt0ScopedLootContextV491('torment', { sourceKind: 'waypoint', tormentTier: 0 }), false);
  assert.equal(api.isHellWt0ScopedLootContextV491('normal', { sourceKind: 'waypoint', tormentTier: 0 }), false);
  assert.equal(api.isHellWt0ScopedLootContextV491('nightmare', { sourceKind: 'waypoint', tormentTier: 0 }), false);
  assert.equal(api.isHellWt0ScopedLootContextV491('hell', { sourceKind: 'realm', tormentTier: 0 }), false);
}

function testC1QualityRatesAnd800Pity() {
  const lp = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  const gr = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  let uniqBandRng = null;
  let setBandRng = null;
  for (let i = 0; i < 80000 && (!uniqBandRng || !setBandRng); i++) {
    const r = api.createRngStreamsV4(310000 + i);
    const q = api.drawFloat01V4(r, 'lootAndForge').value;
    if (!uniqBandRng && q > 0.0030 && q < 0.0037) uniqBandRng = r;
    if (!setBandRng && q > 0.0065 && q < 0.0079) setBandRng = r;
  }
  assert.ok(uniqBandRng && setBandRng, 'Expected deterministic boundary RNG states');

  // At q in (0.0030, 0.0037): unscoped Hell (0.0038) rolls Unique; Hell WT0 (0.0029, sum 0.0063) rolls Set!
  const unscopedU = api.rollExpeditionLootV41({
    rngStreams: uniqBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: lp, grail: gr,
  });
  const hw0FromUBand = api.rollExpeditionLootV41({
    rngStreams: uniqBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: lp, grail: gr,
    lootContextV42: { sourceKind: 'waypoint', tormentTier: 0 },
  });
  const wt1FromUBand = api.rollExpeditionLootV41({
    rngStreams: uniqBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: lp, grail: gr,
    lootContextV42: { sourceKind: 'waypoint', tormentTier: 1 },
  });
  const realmFromUBand = api.rollExpeditionLootV41({
    rngStreams: uniqBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: lp, grail: gr,
    lootContextV42: { sourceKind: 'realm', tormentTier: 0 },
  });
  assert.equal(unscopedU.item.rarity, 'unique');
  assert.equal(hw0FromUBand.item.rarity, 'set');
  assert.equal(wt1FromUBand.item.rarity, 'unique');
  assert.equal(realmFromUBand.item.rarity, 'unique');

  // At q in (0.0065, 0.0079): unscoped Hell (0.0038+0.0042=0.0080) rolls Set; Hell WT0 (0.0029+0.0034=0.0063) rolls non-catalog!
  const unscopedS = api.rollExpeditionLootV41({
    rngStreams: setBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: lp, grail: gr,
  });
  const hw0FromSBand = api.rollExpeditionLootV41({
    rngStreams: setBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: lp, grail: gr,
    lootContextV42: { sourceKind: 'waypoint', tormentTier: 0 },
  });
  assert.equal(unscopedS.item.rarity, 'set');
  assert.ok(['normal', 'magic', 'rare'].includes(hw0FromSBand.item.rarity));

  // 800-roll unique soft pity still cashes out in Hell WT0
  const pityHit = api.rollExpeditionLootV41({
    rngStreams: setBandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 2,
    lootProgress: { normalUniqueMissCount: 799, highRuneMissCount: 0 }, grail: gr,
    lootContextV42: { sourceKind: 'waypoint', tormentTier: 0 },
  });
  assert.equal(pityHit.item.rarity, 'unique');
  assert.equal(pityHit.nextLootProgress.normalUniqueMissCount, 0);
}

function testC2MephistoHotspotAndUiParity() {
  const ctxHw0 = api.buildWaypointLootContextBaseV42({
    waypointId: 'wp_a3_mephisto', difficulty: 'hell', effectiveAreaLevel: 84, isFinalWave: true, tormentTier: 0,
  });
  const ctxWt1 = api.buildWaypointLootContextBaseV42({
    waypointId: 'wp_a3_mephisto', difficulty: 'hell', effectiveAreaLevel: 84, isFinalWave: true, tormentTier: 1,
  });
  const ctxNm = api.buildWaypointLootContextBaseV42({
    waypointId: 'wp_a3_mephisto', difficulty: 'nightmare', effectiveAreaLevel: 49, isFinalWave: true, tormentTier: 0,
  });
  const ctxOmitted = api.buildWaypointLootContextBaseV42({
    waypointId: 'wp_a3_mephisto', difficulty: 'hell', effectiveAreaLevel: 84, isFinalWave: true,
  });
  assert.equal(ctxHw0.tormentTier, 0);
  assert.equal(ctxHw0.specialtyBias.uniqueSetMult, 1.6);
  assert.equal(ctxWt1.specialtyBias.uniqueSetMult, 2.1);
  assert.equal(ctxNm.specialtyBias.uniqueSetMult, 2.1);
  assert.equal(ctxOmitted.tormentTier, undefined);
  assert.equal(ctxOmitted.specialtyBias.uniqueSetMult, 2.1);

  const unlockedSlot = {
    seasonId: 'pioneer_s1', startMode: 'pure_zero_legacy_lv1', level: 85,
    difficulty: 'hell', clearedDifficulties: ['normal', 'nightmare', 'hell'],
    battleTrackMode: 'waypoint', activeWaypointId: 'wp_a3_mephisto',
  };
  api.resetWaypointUiStateV42();
  api.selectWaypointPreviewCardV42('wp_a3_mephisto');
  const htmlWt0 = api.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 0, heroLevel: 85,
    tzUnlocked: false, activeTerrorAct: 1, discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  const htmlWt2 = api.renderWaypointDirectPanelHtmlV42({
    sl: unlockedSlot, difficulty: 'hell', tormentTier: 2, heroLevel: 85,
    tzUnlocked: false, activeTerrorAct: 1, discoveredCatalogIds: new Set(), activeSpecialEncounter: null, cowReady: false,
  });
  assert.ok(htmlWt0.includes('日用暗金与 21 套职业绿装 ×1.6'));
  assert.ok(htmlWt2.includes('日用暗金与 21 套职业绿装 ×2.1'));
}

function testC3WaypointBossDropAndOfflineParity() {
  const mkWpBossInput = (difficulty, tormentTier, rollByte) => ({
    sourceKind: 'waypoint', waypointId: 'wp_a5_baal', difficulty, tormentTier,
    heroLevel: 85, zoneLevel: 85, dropLevel: 85, isTz: false, waveNumber: 5, cycleIndex: 1,
    isFinalWave: true, isBossWave: true, playersCount: 1, killedEliteCount: 0, killedBossCount: 1,
    killedBossId: 'boss_act5_baal', rollByte,
  });
  // rollByte 39: < 42 (drops in Normal/NM/WT1..3), >= 38 (does NOT drop in Hell WT0); rollByte 37 drops in all
  assert.equal(api.planSingleWaveSettlementV42(mkWpBossInput('hell', 0, 39)).v41Rewards.rollEquipmentDrop, false);
  assert.equal(api.planSingleWaveSettlementV42(mkWpBossInput('hell', 0, 37)).v41Rewards.rollEquipmentDrop, true);
  assert.equal(api.planSingleWaveSettlementV42(mkWpBossInput('hell', 1, 39)).v41Rewards.rollEquipmentDrop, true);
  assert.equal(api.planSingleWaveSettlementV42(mkWpBossInput('nightmare', 0, 39)).v41Rewards.rollEquipmentDrop, true);
  assert.equal(api.planSingleWaveSettlementV42(mkWpBossInput('normal', 0, 39)).v41Rewards.rollEquipmentDrop, true);

  // Expedition first-clear Boss at alvl>=40 keeps 30% in Hell WT0 (repeat decays to 15%)
  const expFirst = api.planSingleWaveSettlementV42({
    sourceKind: 'expedition', difficulty: 'hell', tormentTier: 0, heroLevel: 80, zoneLevel: 80, dropLevel: 80,
    isTz: false, waveNumber: 1, isFinalWave: true, isBossWave: true, playersCount: 1,
    killedEliteCount: 1, killedBossCount: 1, killedBossId: 'boss_act4_diablo', rollByte: 28,
  });
  assert.equal(expFirst.v41Rewards.rollEquipmentDrop, true);

  // Offline settlement parity at rollByte in [38, 41]: Hell WT0 skips equip drop while Hell WT1 rolls equip drop
  let seed39 = null;
  for (let s = 1; s < 5000; s++) {
    const r = api.createRngStreamsV4(s);
    const b = api.drawUint32V4(r, 'lootAndForge').value % 100;
    if (b >= 38 && b < 42) { seed39 = s; break; }
  }
  assert.ok(seed39 !== null);
  const runOfflineBoss = (tormentTier) => {
    const sess = {
      ...api.createFreshPioneerSessionV41({
        accountId: 'm06_off', domain: 'normal', slotId: 'slot_1', heroName: 'M06Off',
        build: {
          level: 85, normalMilestonesCleared: 5, primaryClassId: 'c2_necromancer', primaryMasteryId: '2A',
          primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L',
          secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
          allocatedAttributes: { str: 80, dex: 80, vit: 180, ene: 60 }, activeSlotReplacements: [],
        },
        seed: seed39,
      }),
      difficulty: tormentTier > 0 ? 'torment' : 'hell',
    };
    const tmpl = mkWpBossInput('hell', tormentTier, 0);
    const templates = Array.from({ length: 5 }, (_, idx) => ({ ...tmpl, waveNumber: idx + 1, isFinalWave: idx === 4, isBossWave: idx === 4, ticks: 75 }));
    const env = api.sealEnvelopeV41({
      ...api.toEnvelopeDraftV41(sess, 1),
      offlinePlan: {
        firstClaimId: 1, seconds: 10, batches: 1, done: 0, waves: 0, elapsed: 0, areaLevel: 85, frames: 250,
        snapshotV42: {
          version: 42, batchId: 'b_m06', accountId: 'm06_off', domain: 'normal', slotId: 'slot_1',
          characterId: `slot_1:${sess.heroMeta.createdLogicalMs}`, durationPending: false, fingerprint: 'fp_m06',
          startRng: sess.runtime.rng, nextRng: sess.runtime.rng, templates, startIndex: 4, nextIndex: 4,
          magicFind: 0, build: sess.build, equippedBySlot: {}, mercEquippedBySlot: {},
          relicSatchel: sess.relicSatchel, heroLevel: 85, heroXp: 0, xpGained: 0, consumedTicks: 0,
        },
      },
    });
    const ledger = { keys: { terror: 0, hate: 0, destruction: 0 }, organs: { horn: 0, brain: 0, eye: 0 }, essences: { twisted: 0, charged: 0, burning: 0, festering: 0 }, absolutionTokens: 0, despairSigils: 0, worldEventPct: 0 };
    return api.planOfflineWaveV42(env, ledger).envelope.inventory.length;
  };
  assert.equal(runOfflineBoss(0), 0);
  assert.equal(runOfflineBoss(1), 1);
}

function testC4MiPoolAndCrossClassPitySafety() {
  const prog30 = { normalUniqueMissCount: 0, highRuneMissCount: 0, miMissCounts: { v46_mi_5C_council_censer: 30 } };
  const gr = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  // Find RNG pull0 in (0.0115 * 1.6 = 0.0184, 0.0115 * 2.8 = 0.0322) and pull1 < 0.85
  let boundaryRng = null;
  for (let i = 0; i < 50000; i++) {
    const r0 = api.createRngStreamsV4(510000 + i);
    const d1 = api.drawFloat01V4(r0, 'lootAndForge');
    const d2 = api.drawFloat01V4(d1.streams, 'lootAndForge');
    if (d1.value > 0.019 && d1.value < 0.031 && d2.value < 0.80) { boundaryRng = r0; break; }
  }
  assert.ok(boundaryRng);

  // 1. Cross-class hero (Necromancer farming Crusader 5C MI in Hell WT0 waypoint): capped at 1.6 -> misses!
  const crossRes = api.rollTargetedNamedMiDropsV42({
    rngStreams: boundaryRng, difficulty: 'hell', areaLevel: 84, nextItemSequence: 0,
    lootProgress: prog30, grail: gr, namedMiCatalogIds: ['v46_mi_5C_council_censer'],
    miDropMult: 1, tormentTier: 0, heroClassId: 'c2_necromancer', sourceKind: 'waypoint',
  });
  assert.equal(crossRes.items.length, 0);

  // 2. Same-class hero (Paladin/Crusader farming 5C MI in Hell WT0 waypoint): full 2.8 pity -> drops!
  const sameRes = api.rollTargetedNamedMiDropsV42({
    rngStreams: boundaryRng, difficulty: 'hell', areaLevel: 84, nextItemSequence: 0,
    lootProgress: prog30, grail: gr, namedMiCatalogIds: ['v46_mi_5C_council_censer'],
    miDropMult: 1, tormentTier: 0, heroClassId: 'c5_paladin', sourceKind: 'waypoint',
  });
  assert.equal(sameRes.items.length, 1);

  // 3. Missing heroClassId MUST NOT default to cross-class -> retains full 2.8 pity -> drops!
  const missingClsRes = api.rollTargetedNamedMiDropsV42({
    rngStreams: boundaryRng, difficulty: 'hell', areaLevel: 84, nextItemSequence: 0,
    lootProgress: prog30, grail: gr, namedMiCatalogIds: ['v46_mi_5C_council_censer'],
    miDropMult: 1, tormentTier: 0, sourceKind: 'waypoint',
  });
  assert.equal(missingClsRes.items.length, 1);

  // 4. Hell WT1 cross-class hero retains baseline 0.015 * 2.8 -> drops!
  const wt1CrossRes = api.rollTargetedNamedMiDropsV42({
    rngStreams: boundaryRng, difficulty: 'hell', areaLevel: 84, nextItemSequence: 0,
    lootProgress: prog30, grail: gr, namedMiCatalogIds: ['v46_mi_5C_council_censer'],
    miDropMult: 1, tormentTier: 1, heroClassId: 'c2_necromancer', sourceKind: 'waypoint',
  });
  assert.equal(wt1CrossRes.items.length, 1);
}

function testC5TieredGrailWeights() {
  const cat = api.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const set2A = cat.find((c) => c.rarity === 'set' && c.targetMasteries.includes('2A'));
  const uniq2A = cat.find((c) => c.rarity === 'unique' && c.classId === 'c2_necromancer'
    && c.targetMasteries.includes('2A') && !c.targetMasteries.includes('2B')
    && c.minAreaLevel < 72 && api.getFormalBaseByIdV41(c.baseId).reqLevel < 64);
  const mi2A = cat.find((c) => c.rarity === 'monster_infrequent' && c.targetMasteries.includes('2A'));
  const bSet = api.getFormalBaseByIdV41(set2A.baseId);
  const bUniq = api.getFormalBaseByIdV41(uniq2A.baseId);
  const bMi = api.getFormalBaseByIdV41(mi2A.baseId);

  // Own mastery (2A), Same-class sibling (2B), Cross-class (1A) in Hell WT0
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: set2A, baseDef: bSet, isDiscovered: false, heroClassId: 'c2_necromancer', heroPrimaryMasteryId: '2A', isHellWt0V491: true }), 7.5);
  assert.ok(Math.abs(api.computeCatalogSelectionBaseWeightV44({ entry: set2A, baseDef: bSet, isDiscovered: false, heroClassId: 'c2_necromancer', heroPrimaryMasteryId: '2B', isHellWt0V491: true }) - 1.6 * 1.5) < 1e-9);
  assert.ok(Math.abs(api.computeCatalogSelectionBaseWeightV44({ entry: set2A, baseDef: bSet, isDiscovered: false, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A', isHellWt0V491: true }) - 0.8) < 1e-9);

  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: uniq2A, baseDef: bUniq, isDiscovered: false, heroClassId: 'c2_necromancer', heroPrimaryMasteryId: '2A', isHellWt0V491: true }), 1.75);
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: uniq2A, baseDef: bUniq, isDiscovered: false, heroClassId: 'c2_necromancer', heroPrimaryMasteryId: '2B', isHellWt0V491: true }), 1.35);
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: uniq2A, baseDef: bUniq, isDiscovered: false, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A', isHellWt0V491: true }), 0.76);

  // Main-pool MI, discovered items, missing hero context, and non-Hell-WT0 stay untouched
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: mi2A, baseDef: bMi, isDiscovered: false, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A', isHellWt0V491: true }), 3.0);
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: set2A, baseDef: bSet, isDiscovered: true, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A', isHellWt0V491: true }), 1.0);
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: uniq2A, baseDef: bUniq, isDiscovered: false, isHellWt0V491: true }), 1.75);
  assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry: set2A, baseDef: bSet, isDiscovered: false, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A', isHellWt0V491: false }), 3.0);
}

testScopeGuardAndConstants();
testC1QualityRatesAnd800Pity();
testC2MephistoHotspotAndUiParity();
testC3WaypointBossDropAndOfflineParity();
testC4MiPoolAndCrossClassPitySafety();
testC5TieredGrailWeights();
console.log('[PASS] test_v49_06_m06_hell_wt0_loot_calibration');
