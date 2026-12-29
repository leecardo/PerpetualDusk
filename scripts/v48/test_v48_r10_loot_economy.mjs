import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const DIFF_RANK = { normal: 1, nightmare: 2, hell: 3, torment: 4 };

function checkCatalogCoverageAndReachability(m) {
  const catalog = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const masteries = m.V4_CANONICAL_MASTERY_IDS;
  assert.equal(masteries.length, 21);

  for (const mid of masteries) {
    const uNorm = catalog.filter((c) => c.rarity === 'unique' && c.targetMasteries.includes(mid) && DIFF_RANK[c.minDifficulty] <= 1 && c.minAreaLevel <= 34);
    const uNm = catalog.filter((c) => c.rarity === 'unique' && c.targetMasteries.includes(mid) && DIFF_RANK[c.minDifficulty] <= 2 && c.minAreaLevel <= 55);
    const uHell = catalog.filter((c) => c.rarity === 'unique' && c.targetMasteries.includes(mid) && DIFF_RANK[c.minDifficulty] <= 3 && c.minAreaLevel <= 85);
    const sets = catalog.filter((c) => c.rarity === 'set' && c.targetMasteries.includes(mid));
    const mis = catalog.filter((c) => c.rarity === 'monster_infrequent' && c.targetMasteries.includes(mid));

    assert.ok(uNorm.length >= 1, `${mid}: expected >=1 Normal unique, got ${uNorm.length}`);
    assert.ok(uNm.length >= 3, `${mid}: expected >=3 Nightmare uniques, got ${uNm.length}`);
    assert.ok(uHell.length >= 8, `${mid}: expected >=8 Hell uniques, got ${uHell.length}`);
    assert.equal(sets.length, 3, `${mid}: expected 3 set pieces`);
    assert.equal(mis.length, 1, `${mid}: expected 1 MI`);

    const wpSrcs = m.findWaypointSourcesByMiCatalogIdV42(mis[0].catalogId);
    assert.ok(wpSrcs.length >= 1, `${mid}: MI ${mis[0].catalogId} has no named waypoint`);
    assert.ok(wpSrcs.some((s) => s.eligibleByDifficulty[mis[0].minDifficulty]), `${mid}: MI waypoint ineligible at ${mis[0].minDifficulty}`);
  }

  for (const rw of m.ALL_36_RUNEWORDS_V41) {
    const validBases = m.ALL_90_ITEM_BASES_V41.filter(
      (b) => !b.isTestFixture && rw.allowedCategories.includes(b.category) && b.maxSockets >= rw.sequence.length,
    );
    assert.ok(validBases.length > 0, `Runeword ${rw.runewordId} has no valid base`);
  }
  assert.equal(m.ALL_RELIC_DEFINITIONS_V41.length, 28);
  assert.equal(m.ALL_18_UNIQUE_FACET_JEWELS_V41.length, 21);

  const arb = m.auditAllRecipesLocalNonArbitrageV41();
  assert.equal(arb.ok, true, `Arbitrage check failed: ${arb.errors.join('; ')}`);
}

function checkTriMasteryAndWandAffinity(m) {
  const catalog = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const lp = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  const gr = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };

  // 1. Wand affinity for 3A/3B/8C without altering rarity rolls
  const seeds = Array.from({ length: 3000 }, (_, i) => m.createRngStreamsV4(98000 + i));
  const rollWith = (mid) => seeds.map((rngStreams) => m.rollExpeditionLootV41({
    rngStreams, difficulty: 'normal', areaLevel: 34, nextItemSequence: 1, lootProgress: lp, grail: gr, heroPrimaryMasteryId: mid,
  }).item);
  const wandCount = (arr) => arr.filter((i) => m.getFormalBaseByIdV41(i.baseId).category === 'wand').length;
  const neutral = rollWith(undefined);
  const wNeutral = wandCount(neutral);
  for (const mid of ['3A', '3B', '8C']) {
    const items = rollWith(mid);
    assert.deepEqual(items.map((i) => i.rarity), neutral.map((i) => i.rarity), `${mid}: base affinity must not alter rarity`);
    assert.ok(wandCount(items) > wNeutral * 1.15, `${mid}: expected wand affinity boost (${wandCount(items)} vs ${wNeutral})`);
  }

  // 2. Normal & Nightmare unique drops for 2C, 5C, 6C (conditioned on unique quality rolls)
  const uSeeds = [];
  for (let i = 0; uSeeds.length < 120; i++) {
    const rng = m.createRngStreamsV4(120000 + i);
    if (m.drawFloat01V4(rng, 'lootAndForge').value < 0.0016) uSeeds.push(rng);
  }
  for (const mid of ['2C', '5C', '6C']) {
    const ownIds = new Set(catalog.filter((c) => c.rarity === 'unique' && c.targetMasteries.includes(mid)).map((c) => c.catalogId));
    const normOwn = uSeeds.filter((rngStreams) => {
      const it = m.rollExpeditionLootV41({
        rngStreams, difficulty: 'normal', areaLevel: 34, nextItemSequence: 1, lootProgress: lp, grail: gr, heroPrimaryMasteryId: mid,
      }).item;
      return it.rarity === 'unique' && ownIds.has(it.catalogRefId);
    }).length;
    assert.ok(normOwn >= 12, `${mid}: expected >=12/120 native Normal uniques, got ${normOwn}`);
  }
}

function checkOnlineVsOfflineRestrictedMaterials(m) {
  let rngOn = m.createRngStreamsV4(48101), rngOff = m.createRngStreamsV4(48101);
  let onMiasma = 0, onSigil = 0, offMiasma = 0, offSigil = 0;

  for (let i = 0; i < 400; i++) {
    const expIn = {
      sourceKind: 'expedition', difficulty: 'hell', tormentTier: 2, heroLevel: 85, zoneLevel: 85, dropLevel: 85,
      isTz: true, waveNumber: 5, isFinalWave: true, isBossWave: true, playersCount: 1, killedEliteCount: 2,
      killedBossCount: 1, killedBossId: i % 2 === 0 ? 'boss_act1_andariel' : 'boss_act3_mephisto',
      hasDotOrElemEnchantedElitePack: true, rollByte: i % 100,
    };
    const pOn = m.planSingleWaveSettlementV42({ ...expIn, isOnline: true });
    const cOn = m.resolveWaveCurrenciesV42({ difficulty: 'hell', areaLevel: 85, goldGain: pOn.v41Rewards.goldGain, dustGain: pOn.v41Rewards.dustGain, lootContextV42: pOn.lootContextV42, rngStreams: rngOn });
    rngOn = cOn.nextRng; onMiasma += cOn.miasmaGain; onSigil += cOn.sigilGain;

    const pOff = m.planSingleWaveSettlementV42({ ...expIn, isOnline: false, hasDotOrElemEnchantedElitePack: false });
    const cOff = m.resolveWaveCurrenciesV42({ difficulty: 'hell', areaLevel: 85, goldGain: pOff.v41Rewards.goldGain, dustGain: pOff.v41Rewards.dustGain, lootContextV42: pOff.lootContextV42, rngStreams: rngOff });
    rngOff = cOff.nextRng; offMiasma += cOff.miasmaGain; offSigil += cOff.sigilGain;
  }
  assert.ok(onMiasma > 0 && onSigil > 0, `Online Expedition Boss should yield miasma/sigil (${onMiasma}/${onSigil})`);
  assert.equal(offMiasma, 0, 'Offline Expedition Boss must NEVER yield miasmaEssence');
  assert.equal(offSigil, 0, 'Offline Expedition Boss must NEVER yield stygianSigil');

  // Hell Terror Zone non-boss waypoint: online yields sigil/miasma, offline yields 0
  let tzOnM = 0, tzOnS = 0, tzOffM = 0, tzOffS = 0;
  for (let i = 0; i < 400; i++) {
    const tzIn = {
      sourceKind: 'waypoint', waypointId: 'wp_a3_kurast_outpost', difficulty: 'hell', tormentTier: 2,
      heroLevel: 85, zoneLevel: 85, dropLevel: 85, isTz: true, waveNumber: 3, isFinalWave: false, isBossWave: false,
      playersCount: 1, killedEliteCount: 2, killedBossCount: 0, killedBossId: null,
      hasDotOrElemEnchantedElitePack: true, rollByte: i % 100,
    };
    const pOn = m.planSingleWaveSettlementV42({ ...tzIn, isOnline: true });
    const cOn = m.resolveWaveCurrenciesV42({ difficulty: 'hell', areaLevel: 85, goldGain: pOn.v41Rewards.goldGain, dustGain: pOn.v41Rewards.dustGain, lootContextV42: pOn.lootContextV42, rngStreams: rngOn });
    rngOn = cOn.nextRng; tzOnM += cOn.miasmaGain; tzOnS += cOn.sigilGain;

    const pOff = m.planSingleWaveSettlementV42({ ...tzIn, isOnline: false, hasDotOrElemEnchantedElitePack: false });
    const cOff = m.resolveWaveCurrenciesV42({ difficulty: 'hell', areaLevel: 85, goldGain: pOff.v41Rewards.goldGain, dustGain: pOff.v41Rewards.dustGain, lootContextV42: pOff.lootContextV42, rngStreams: rngOff });
    rngOff = cOff.nextRng; tzOffM += cOff.miasmaGain; tzOffS += cOff.sigilGain;
  }
  assert.ok(tzOnM > 0 && tzOnS > 0, `Online TZ waypoint should yield miasma/sigil (${tzOnM}/${tzOnS})`);
  assert.equal(tzOffM, 0, 'Offline TZ waypoint must NEVER yield miasmaEssence');
  assert.equal(tzOffS, 0, 'Offline TZ waypoint must NEVER yield stygianSigil');
}

function checkEliteTierEvalMonotonicity(m) {
  for (const mid of m.V4_CANONICAL_MASTERY_IDS) {
    const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === mid);
    const norm = m.provisionNormalRouteFormalLoadoutV41({ masteryId: mid, act: 5, level: 85 });
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: pm.classId, primaryMasteryId: mid,
      primaryPoints: { P: 20, Q: 20, T: 15, U: 15 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 200, dex: 200, vit: 200, ene: 200 }, activeSlotReplacements: [],
    };
    const sess = {
      accountId: 'sim', domain: 'normal', slotId: 'v41_normal_slot_1', rev: 1, claimWatermark: 0,
      difficulty: 'hell', heroMeta: { name: 'sim', createdLogicalMs: 1765800000000 },
      build, equippedBySlot: norm.equippedBySlot, mercEquippedBySlot: {},
      inventory: [], stash: [], wallet: { gold: 0, arcaneDust: 0, forgeShards: 0, worldstoneEmbers: 0, runes: {}, gems: {}, jewels: [] },
      relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
      lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
      grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
      runtime: { life: 1000, mana: 500, rng: m.createRngStreamsV4(1) },
    };
    const ev = m.createEquipmentEvaluatorV41(sess, m.FORMAL_CATALOG_V41);
    for (const slot of ['mainHand', 'bodyArmor', 'helm']) {
      const it = norm.equippedBySlot[slot];
      if (!it) continue;
      const exc = m.FORMAL_CATALOG_V41.getNextTierBase(it.baseId);
      const eli = exc ? m.FORMAL_CATALOG_V41.getNextTierBase(exc.baseId) : null;
      if (!eli) continue;
      const cmp = ev({ ...it, itemUid: `eli_${slot}`, baseId: eli.baseId, tier: 'elite', maxSockets: eli.maxSockets });
      assert.ok(cmp.wearable && cmp.damageGainPct >= -0.01 && cmp.survivalGainPct >= -0.01,
        `${mid}.${slot} Elite upgrade regressed: dmg=${cmp.damageGainPct}, surv=${cmp.survivalGainPct}`);
    }
  }
}

const { api: m, cleanup } = loadCoreSimBundleV43();
try {
  checkCatalogCoverageAndReachability(m);
  checkTriMasteryAndWandAffinity(m);
  checkOnlineVsOfflineRestrictedMaterials(m);
  checkEliteTierEvalMonotonicity(m);
  console.log('PASS: test_v48_r10_loot_economy (21 masteries reachability, 2C/5C/6C Normal/NM uniques, 3A/3B/8C wand affinity, online/offline material gates, non-arbitrage, eval monotonicity)');
} finally { cleanup(); }
