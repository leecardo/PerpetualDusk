#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Work Package 18-A (R03): L02 MF Drop Economy Statistical Regression
 * Verifies MF gradient (0/50/150/300/500/800) with 95% Wilson CI, CRN exact monotonicity,
 * diminishing returns, 500 cap, constant drop count, online/offline parity, soft pity,
 * loot filter/salvage conservation, full storage & deterministic replay.
 */

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from './src/core-sim/index.ts';
      export * from './src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts';
      export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
    `,
  },
  bundle: true, platform: 'node', format: 'cjs', write: false,
});
const mod = {};
new Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url));
const m = mod.exports;

const MF_TIERS = [0, 50, 150, 300, 500, 800];
const SAMPLES_PER_TIER = 10000;
const CRN_SAMPLES = 3000;
const SCENARIOS = [
  { id: 'normal_wave', label: '普通·普通波(alvl30)', difficulty: 'normal', areaLevel: 30, isBoss: false },
  { id: 'normal_boss', label: '普通·首领波(alvl30)', difficulty: 'normal', areaLevel: 30, isBoss: true },
  { id: 'nightmare_wave', label: '噩梦·普通波(alvl55)', difficulty: 'nightmare', areaLevel: 55, isBoss: false },
  { id: 'nightmare_boss', label: '噩梦·首领波(alvl55)', difficulty: 'nightmare', areaLevel: 55, isBoss: true },
  { id: 'hell_wave', label: '地狱·普通波(alvl85)', difficulty: 'hell', areaLevel: 85, isBoss: false },
  { id: 'hell_boss', label: '地狱·首领波(alvl85)', difficulty: 'hell', areaLevel: 85, isBoss: true },
];
const BASE_BUILD = {
  level: 90, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
  primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
  secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  allocatedAttributes: { str: 100, dex: 100, vit: 100, ene: 100 }, activeSlotReplacements: [],
};

function wilson95Pct(hits, total) {
  if (total <= 0) return { pct: 0, lo: 0, hi: 0 };
  const z = 1.959963984540054;
  const p = hits / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    pct: Number((p * 100).toFixed(3)),
    lo: Number((Math.max(0, center - half) * 100).toFixed(3)),
    hi: Number((Math.min(1, center + half) * 100).toFixed(3)),
  };
}

function runMfTierDrops(scenario, mf, sampleCount, seed) {
  let rng = m.createRngStreamsV4(seed);
  let lootProgress = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const counts = { unique: 0, set: 0, monster_infrequent: 0, rare: 0, magic: 0, normal: 0 };
  const digest = [];
  for (let i = 1; i <= sampleCount; i++) {
    const out = m.rollExpeditionLootV41({
      rngStreams: rng, difficulty: scenario.difficulty, areaLevel: scenario.areaLevel,
      nextItemSequence: i, lootProgress, grail, magicFind: mf, isBossEncounter: scenario.isBoss,
    });
    rng = out.nextRng;
    lootProgress = out.nextLootProgress;
    grail = out.nextGrail;
    counts[out.item.rarity] = (counts[out.item.rarity] ?? 0) + 1;
    digest.push(`${out.item.rarity}|${out.item.baseId}|${out.item.catalogRefId ?? ''}|${out.item.dropSalvageGold}|${out.item.dropSalvageDust}`);
  }
  const setOrMi = counts.set + counts.monster_infrequent;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    mf, total, counts, setOrMi,
    uniqueCi: wilson95Pct(counts.unique, total), setOrMiCi: wilson95Pct(setOrMi, total),
    rareCi: wilson95Pct(counts.rare, total),
    highTierRate: (counts.unique + setOrMi) / total,
    rarePlusRate: (counts.unique + setOrMi + counts.rare) / total,
    finalRng: rng, digest,
  };
}

function verifyCoupledCrnMonotonicity(sc, seed) {
  const emptyPity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  const emptyGrail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const tierSums = MF_TIERS.map(() => ({ unique: 0, highTier: 0, rarePlus: 0 }));
  for (let i = 1; i <= CRN_SAMPLES; i++) {
    const itemSeed = seed + i * 37;
    const rarities = MF_TIERS.map((mf, idx) => {
      const r = m.rollExpeditionLootV41({
        rngStreams: m.createRngStreamsV4(itemSeed), difficulty: sc.difficulty, areaLevel: sc.areaLevel,
        nextItemSequence: i, lootProgress: emptyPity, grail: emptyGrail, magicFind: mf, isBossEncounter: sc.isBoss,
      }).item.rarity;
      if (r === 'unique') tierSums[idx].unique += 1;
      if (r === 'unique' || r === 'set' || r === 'monster_infrequent') tierSums[idx].highTier += 1;
      if (r === 'unique' || r === 'set' || r === 'monster_infrequent' || r === 'rare') tierSums[idx].rarePlus += 1;
      return r;
    });
    assert.equal(rarities[5], rarities[4], `${sc.id} CRN sample ${i} MF=800 === MF=500`);
  }
  for (let t = 1; t < 5; t++) {
    assert.ok(tierSums[t].unique >= tierSums[t - 1].unique, `${sc.id} CRN unique monotonic at MF=${MF_TIERS[t]}`);
    assert.ok(tierSums[t].highTier >= tierSums[t - 1].highTier, `${sc.id} CRN highTier monotonic at MF=${MF_TIERS[t]}`);
    assert.ok(tierSums[t].rarePlus >= tierSums[t - 1].rarePlus, `${sc.id} CRN rare+ monotonic at MF=${MF_TIERS[t]}`);
  }
  assert.ok(tierSums[4].unique > tierSums[0].unique, `${sc.id} CRN unique strictly higher at MF=500 vs MF=0`);
  assert.ok(tierSums[4].highTier > tierSums[0].highTier, `${sc.id} CRN highTier strictly higher at MF=500 vs MF=0`);
  assert.ok((tierSums[2].rarePlus - tierSums[0].rarePlus) > (tierSums[4].rarePlus - tierSums[3].rarePlus), `${sc.id} CRN diminishing returns`);
}

function assertScenarioMfCurve(sc, rawBaseline, byMf) {
  const [r0, r50, r150, r300, r500, r800] = MF_TIERS.map((mf) => byMf.get(mf));
  assert.deepEqual(r0.digest, rawBaseline.digest, `${sc.id} MF=0 must match undefined baseline`);
  assert.deepEqual(r0.finalRng, rawBaseline.finalRng, `${sc.id} MF=0 must preserve RNG stream`);
  assert.deepEqual(r800.digest, r500.digest, `${sc.id} MF=800 must clamp to MF=500`);
  assert.deepEqual(r800.finalRng, r500.finalRng, `${sc.id} MF=800 RNG must match MF=500`);
  const ordered = [r0, r50, r150, r300, r500];
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(ordered[i].rarePlusRate > ordered[i - 1].rarePlusRate, `${sc.id} rare+ monotonic MF=${ordered[i].mf}`);
  }
  assert.ok(r500.counts.unique > r150.counts.unique && r150.counts.unique > r0.counts.unique, `${sc.id} unique lift 0 < 150 < 500`);
  assert.ok(r500.setOrMi > r0.setOrMi && r150.setOrMi > r0.setOrMi, `${sc.id} set+MI lift 0 < 150, 500`);
  assert.ok((r150.highTierRate - r0.highTierRate) > (r500.highTierRate - r300.highTierRate), `${sc.id} high-tier diminishing returns`);
  assert.ok((r150.rarePlusRate - r0.rarePlusRate) > (r500.rarePlusRate - r300.rarePlusRate), `${sc.id} rare+ diminishing returns`);
  assert.ok(r0.uniqueCi.pct > 0.08 && r500.uniqueCi.pct < 12, `${sc.id} unique rate healthy band: ${r0.uniqueCi.pct}%..${r500.uniqueCi.pct}%`);
}

function runMfGradientSuite(seedBase, includeCrn = true) {
  const report = [];
  for (let sIdx = 0; sIdx < SCENARIOS.length; sIdx++) {
    const sc = SCENARIOS[sIdx];
    const seed = seedBase + sIdx * 1009;
    const rawBaseline = runMfTierDrops(sc, undefined, SAMPLES_PER_TIER, seed);
    const byMf = new Map();
    for (const mf of MF_TIERS) {
      const res = runMfTierDrops(sc, mf, SAMPLES_PER_TIER, seed);
      assert.equal(res.total, SAMPLES_PER_TIER, `${sc.id} MF=${mf} drop count constant`);
      byMf.set(mf, res);
    }
    assertScenarioMfCurve(sc, rawBaseline, byMf);
    if (includeCrn) verifyCoupledCrnMonotonicity(sc, seed + 50000);
    report.push({
      scenario: sc,
      tiers: MF_TIERS.map((mf) => {
        const x = byMf.get(mf);
        return {
          mf, total: x.total, unique: x.counts.unique, setOrMi: x.setOrMi, rare: x.counts.rare,
          magic: x.counts.magic, normal: x.counts.normal,
          uniqueCi: x.uniqueCi, setOrMiCi: x.setOrMiCi, rareCi: x.rareCi,
        };
      }),
    });
  }
  return report;
}

function makeMfRingItem(uid, mfValue) {
  const base = m.FORMAL_CATALOG_V41.getBaseById('v41_base_30_ring_norm');
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 85,
    maxSockets: 0, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: [{ affixId: 'aff_magic_find', scope: 'global', tier: 5, reqLevel: 1, payload: { magicFindPct: mfValue } }],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 3,
  };
}

function makeConfiguredV41Session(seed, difficulty, mfBonusPct) {
  const fresh = m.createFreshPioneerSessionV41({
    accountId: 'mf_econ', slotId: 'mf_slot', domain: 'normal',
    heroName: '经济校准者', build: BASE_BUILD, rngSeed: seed,
  });
  const equippedBySlot = mfBonusPct > 0 ? { ringLeft: makeMfRingItem('mf_ring_1', mfBonusPct) } : {};
  return new m.V41LiveSession({ initialSession: { ...fresh, difficulty, equippedBySlot }, catalog: m.FORMAL_CATALOG_V41 });
}

async function verifyPairedOnlineOfflineScenario(difficulty, mfBonus) {
  const alvl = difficulty === 'hell' ? 85 : difficulty === 'nightmare' ? 55 : 30;
  const baseSeed = 20261218 + mfBonus * 13 + alvl;
  const chronicle = {
    getActiveSlot: () => ({ level: 90, difficulty }),
    getCurrentDagNode: () => ({ act: 4, depth: 3, lvl: alvl, type: 'boss' }),
    isTerrorZoneUnlockedForSlot: () => false,
  };
  for (let k = 0; k < 200; k++) {
    const seed = baseSeed + k * 97;
    const onlineSess = makeConfiguredV41Session(seed, difficulty, mfBonus);
    const offlineSess = makeConfiguredV41Session(seed, difficulty, mfBonus);
    assert.equal(onlineSess.getCompiledLoadout().magicFindPct, mfBonus);
    assert.equal(offlineSess.getCompiledLoadout().magicFindPct, mfBonus);
    m.registerActiveV41SessionForHostV4(onlineSess);
    assert.equal(m.settleWaveLootIntoV41SessionV4({ areaLevel: alvl, isBoss: true, playersCount: 1, rollByte: 10 }), true);
    await m.waitForV41SettlementDrainV4();
    m.registerActiveV41SessionForHostV4(offlineSess);
    assert.equal(await m.settleOfflineSecondsIntoV41V4(1200, chronicle), true);
    const onLast = [...onlineSess.getSession().inventory, ...(onlineSess.getSession().stash ?? [])].find((x) => x.itemUid === 'v41_drop_1');
    const offLast = [...offlineSess.getSession().inventory, ...(offlineSess.getSession().stash ?? [])].find((x) => x.itemUid === 'v41_drop_1');
    assert.ok(onLast && offLast, `drop #${k + 1} present on both paths`);
    assert.deepEqual(
      [onLast.rarity, onLast.baseId, onLast.catalogRefId, onLast.dropSalvageGold, onLast.dropSalvageDust],
      [offLast.rarity, offLast.baseId, offLast.catalogRefId, offLast.dropSalvageGold, offLast.dropSalvageDust],
      `${difficulty} mf+${mfBonus} drop #${k + 1} online/offline parity`,
    );
  }
}

async function testOnlineOfflineQualityParity() {
  const prevFilter = m.Game.filter;
  m.Game.filter = { ignoreWhite: false, salvageWhite: false, autoStashValuableBases: false, salvageMagic: false, salvageLowRare: false };
  try {
    for (const mfBonus of [0, 200]) {
      for (const difficulty of ['normal', 'nightmare', 'hell']) {
        await verifyPairedOnlineOfflineScenario(difficulty, mfBonus);
      }
    }
  } finally {
    m.Game.filter = prevFilter;
  }
}

function testSoftPityBehavior() {
  const lowRoll = m.rollExpeditionLootV41({
    rngStreams: m.createRngStreamsV4(778899), difficulty: 'normal', areaLevel: 5, nextItemSequence: 1,
    lootProgress: { normalUniqueMissCount: m.UNIQUE_SOFT_PITY_CAP_V41 - 1, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 }, magicFind: 0,
  });
  assert.equal(lowRoll.nextLootProgress.normalUniqueMissCount, m.UNIQUE_SOFT_PITY_CAP_V41 - 1, 'alvl < 9 must not reset soft pity');
  const normalBlocked = m.rollExpeditionLootV41({
    rngStreams: m.createRngStreamsV4(778899), difficulty: 'normal', areaLevel: 30, nextItemSequence: 2,
    lootProgress: { normalUniqueMissCount: m.UNIQUE_SOFT_PITY_CAP_V41 - 1, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 }, magicFind: 0,
  });
  assert.equal(normalBlocked.nextLootProgress.normalUniqueMissCount, m.UNIQUE_SOFT_PITY_CAP_V41 - 1, 'Normal difficulty must not consume or advance 800 endgame soft pity');
  const pityRoll = m.rollExpeditionLootV41({
    rngStreams: m.createRngStreamsV4(778899), difficulty: 'hell', areaLevel: 68, nextItemSequence: 3,
    lootProgress: { normalUniqueMissCount: m.UNIQUE_SOFT_PITY_CAP_V41 - 1, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 }, magicFind: 0,
  });
  assert.equal(pityRoll.item.rarity, 'unique', '800th Hell/Torment miss must trigger soft pity unique');
  assert.equal(pityRoll.nextLootProgress.normalUniqueMissCount, 0, 'soft pity hit must reset miss counter');
}

function testLootFilterSalvageConservation() {
  const filter = {
    salvageWhite: true, salvageOneSocketWhite: true, salvageMagic: true,
    salvageRare: true, autoStashValuableBases: true, autoSortStash: true,
  };
  let sess = {
    ...m.createFreshPioneerSessionV41({
      accountId: 'salvage_test', slotId: 'salvage_slot', domain: 'normal',
      heroName: '分解审计员', build: BASE_BUILD, rngSeed: 314159,
    }),
    difficulty: 'hell',
  };
  let shadowRng = sess.runtime.rng;
  let shadowPity = sess.lootProgress;
  let shadowGrail = sess.grail;
  let expectedGold = sess.wallet.gold;
  let expectedDust = sess.wallet.arcaneDust;
  let expectedShards = sess.wallet.forgeShards;
  let salvagedCount = 0;
  let keptCount = 0;

  for (let i = 1; i <= 400; i++) {
    const shadow = m.rollExpeditionLootV41({
      rngStreams: shadowRng, magicFind: 50, difficulty: 'hell', areaLevel: 85,
      nextItemSequence: i, lootProgress: shadowPity, grail: shadowGrail, isBossEncounter: i % 10 === 0,
      heroClassId: sess.build.primaryClassId, heroPrimaryMasteryId: sess.build.primaryMasteryId,
    });
    shadowRng = shadow.nextRng;
    shadowPity = shadow.nextLootProgress;
    shadowGrail = shadow.nextGrail;
    const applied = m.applyStashOrCombatIntentV41(sess, {
      kind: 'settle_wave_loot_v41', expectedRev: sess.rev, claimId: i, areaLevel: 85,
      goldGain: 100, dustGain: 2, shardGain: 1, rollEquipmentDrop: true, rollMaterialDrop: false,
      isBossEncounter: i % 10 === 0, lootFilter: filter,
    }, 50);
    assert.ok(applied.next, `wave ${i} must succeed`);
    sess = applied.next;
    expectedGold += 100;
    expectedDust += 2;
    expectedShards += 1;
    const shouldSalvage = !m.isSalvageProtectedV41(shadow.item) && (
      shadow.item.rarity === 'normal' || shadow.item.rarity === 'magic' ||
      shadow.item.rarity === 'rare'
    );
    if (shouldSalvage) {
      salvagedCount += 1;
      expectedGold += shadow.item.dropSalvageGold;
      expectedDust += Math.max(1, shadow.item.dropSalvageDust);
      if (shadow.item.rarity === 'rare') expectedShards += 1;
    } else {
      keptCount += 1;
    }
    assert.deepEqual([sess.wallet.gold, sess.wallet.arcaneDust, sess.wallet.forgeShards], [expectedGold, expectedDust, expectedShards], `wave ${i} ledger`);
  }
  assert.ok(salvagedCount > 100 && keptCount > 20, `salvaged=${salvagedCount} kept=${keptCount}`);
  assert.equal(sess.inventory.length + (sess.stash?.length ?? 0), keptCount, 'kept items count exact');
  for (const it of [...sess.inventory, ...(sess.stash ?? [])]) {
    assert.ok(m.isSalvageProtectedV41(it), `non-protected ${it.itemUid} should be salvaged`);
  }
  return { sess, salvagedCount, keptCount };
}

function makeDummyUnique(uid) {
  const base = m.FORMAL_CATALOG_V41.getBaseById('v41_base_01_broadsword_norm');
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'unique', itemLevel: 85,
    maxSockets: 2, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 4,
  };
}

async function testBagOverflowAndFullStash(baseSess) {
  const bagFull = { ...baseSess, runtime: { ...baseSess.runtime, rng: m.createRngStreamsV4(20261219) }, inventory: Array.from({ length: m.BAG_CAPACITY_V41 }, (_, i) => makeDummyUnique(`bag_${i}`)), stash: [] };
  const overflowed = m.applyStashOrCombatIntentV41(bagFull, {
    kind: 'settle_wave_loot_v41', expectedRev: bagFull.rev, claimId: bagFull.claimWatermark + 1,
    areaLevel: 85, goldGain: 50, rollEquipmentDrop: true, rollMaterialDrop: false,
    lootFilter: { salvageWhite: false, salvageMagic: false, salvageRare: false },
  }, 50);
  assert.ok(overflowed.next);
  assert.equal(overflowed.next.inventory.length, m.BAG_CAPACITY_V41);
  assert.equal(overflowed.next.stash.length, 1);

  const stashFull = { ...bagFull, stash: Array.from({ length: m.STASH_CAPACITY_V41 }, (_, i) => makeDummyUnique(`st_${i}`)) };
  const liveFull = new m.V41LiveSession({ initialSession: stashFull, catalog: m.FORMAL_CATALOG_V41 });
  const blocked = await liveFull.commitIntent({
    kind: 'settle_wave_loot_v41', expectedRev: stashFull.rev, claimId: stashFull.claimWatermark + 1,
    areaLevel: 85, goldGain: 500, dustGain: 10, rollEquipmentDrop: true, rollMaterialDrop: true,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, 'STASH_CAPACITY_FULL');
  assert.deepEqual(liveFull.getSession().wallet, stashFull.wallet);
  assert.deepEqual(liveFull.getSession().runtime.rng, stashFull.runtime.rng);
  assert.equal(liveFull.getSession().claimWatermark, stashFull.claimWatermark);

  const almostFull = { ...bagFull, stash: Array.from({ length: m.STASH_CAPACITY_V41 - 1 }, (_, i) => makeDummyUnique(`al_${i}`)) };
  const liveAlmost = new m.V41LiveSession({ initialSession: almostFull, catalog: m.FORMAL_CATALOG_V41 });
  m.registerActiveV41SessionForHostV4(liveAlmost);
  const prevFlt = m.Game.filter;
  m.Game.filter = { ignoreWhite: false, salvageWhite: false, salvageMagic: false, salvageLowRare: false };
  try {
    const receipt = await m.settleOfflineSecondsIntoV41DetailedV4(14400, {
      getActiveSlot: () => ({ level: 90, difficulty: 'hell' }),
      getCurrentDagNode: () => ({ act: 4, depth: 3, lvl: 85, type: 'combat' }),
    });
    assert.equal(receipt.stopReason, 'stash_full');
    assert.ok(receipt.settledBatches >= 1 && receipt.settledBatches < receipt.totalBatches);
    assert.equal(liveAlmost.getSession().stash.length, m.STASH_CAPACITY_V41);
  } finally {
    m.Game.filter = prevFlt;
  }
}

function formatMarkdownTable(report) {
  const lines = [
    '| 场景 | MF | 样本量 | 暗金件数 (占比 / 95% CI) | 套装+特绿件数 (占比 / 95% CI) | 稀有件数 (占比 / 95% CI) | 蓝装 | 白装 |',
    '| --- | ---: | ---: | --- | --- | --- | ---: | ---: |',
  ];
  for (const entry of report) {
    for (const t of entry.tiers) {
      lines.push(
        `| ${entry.scenario.label} | ${t.mf} | ${t.total} | ${t.unique} (${t.uniqueCi.pct.toFixed(2)}% [${t.uniqueCi.lo.toFixed(2)}%, ${t.uniqueCi.hi.toFixed(2)}%]) | ${t.setOrMi} (${t.setOrMiCi.pct.toFixed(2)}% [${t.setOrMiCi.lo.toFixed(2)}%, ${t.setOrMiCi.hi.toFixed(2)}%]) | ${t.rare} (${t.rareCi.pct.toFixed(2)}% [${t.rareCi.lo.toFixed(2)}%, ${t.rareCi.hi.toFixed(2)}%]) | ${t.magic} | ${t.normal} |`,
      );
    }
  }
  return lines.join('\n');
}

const report1 = runMfGradientSuite(20261218, true);
const report2 = runMfGradientSuite(20261218, false);
assert.deepEqual(report1, report2, 'deterministic replay must be field-by-field identical');
await testOnlineOfflineQualityParity();
testSoftPityBehavior();
const salvageSummary = testLootFilterSalvageConservation();
await testBagOverflowAndFullStash(salvageSummary.sess);

if (process.argv.includes('--markdown')) {
  console.log(formatMarkdownTable(report1));
} else if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ samplesPerTier: SAMPLES_PER_TIER, crnSamples: CRN_SAMPLES, seedBase: 20261218, salvageSummary: { salvagedCount: salvageSummary.salvagedCount, keptCount: salvageSummary.keptCount }, report: report1 }, null, 2));
} else {
  console.log(
    `[V4.1 MF Economy GREEN] 6 scenarios x 6 MF tiers x ${SAMPLES_PER_TIER} drops (${6 * 6 * SAMPLES_PER_TIER} total) + ${CRN_SAMPLES} CRN exact monotonicity, online/offline parity, soft pity, filter/salvage conservation (${salvageSummary.salvagedCount} salvaged / ${salvageSummary.keptCount} kept), full-storage stop & deterministic replay ALL PASSED.`,
  );
}
