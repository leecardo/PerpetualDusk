#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 · M01 Gate: Per-Character Belt State, Strict Validation & Cross-Store Receipt Atomicity
 */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

function loadBundle() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v49-m01-'));
  try {
    const outfile = join(tmp, 'm01.cjs');
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node', bundle: true, outfile,
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          export * from './src/core-sim/index';
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/beltPersistenceV491';
          export * from './src/core-sim/v4/hostSession/shellBeltPotionsV4';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/shellChronicleStateSyncV4';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
          export * from './src/core-sim/v4/hostSession/offlinePlanV42';
          export * from './src/core-sim/v4/hostSession/offlineTransactionV42';
          export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
          export * from './src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4';
          export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
          export * from './src/storage-adapter/v41/bundleArchiveCodecV42';
        `,
      },
    });
    return createRequire(import.meta.url)(outfile);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const api = loadBundle();

function buildFixtureSessionAndSlot(opts = {}) {
  const domain = opts.domain ?? 'normal';
  const slotId = opts.v41SlotId ?? `v41_${domain}_slot_1`;
  const createdLogicalMs = opts.createdLogicalMs ?? 8800;
  const difficulty = opts.difficulty ?? 'hell';
  const base = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain, slotId, heroName: opts.heroName ?? '暮光先驱',
    seed: opts.seed ?? 49101, createdLogicalMs,
    build: {
      level: opts.level ?? 80, normalMilestonesCleared: 15, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
      primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 50, dex: 30, vit: 80, ene: 20 }, activeSlotReplacements: [],
    },
  });
  const session = { ...base, difficulty, wallet: { ...base.wallet, gold: 80000, arcaneDust: 500, worldstoneEmbers: 25 } };
  const realm = domain === 'expert' ? 'hardcore' : 'softcore';
  const hostSlot = {
    slotId: opts.hostSlotId ?? 'slot_sc_1', heroName: opts.heroName ?? '暮光先驱', realm, seasonId: 'standard',
    primaryMastery: 'zealot_penitent', level: opts.level ?? 80, xp: 0, difficulty,
    hellTormentTier: opts.tormentTier ?? 0, battleTrackMode: opts.battleTrackMode ?? 'expedition',
    currentNodeId: opts.currentNodeId ?? 'd5_L0', activeWaypointId: opts.activeWaypointId ?? 'wp_a3_travincal',
    clearedDifficulties: ['normal', 'nightmare', 'hell'], unlockedDifficulties: ['normal', 'nightmare', 'hell'],
    unlockedActsByDiff: { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1, 2, 3, 4, 5] },
    _v41SlotId: slotId, _v41CreatedLogicalMs: createdLogicalMs,
    ...(opts.omitBelt ? {} : {
      beltState: opts.beltState ?? { heal: 4, mana: 4, rejuv: 4 },
      beltSupplyWaveProgress: opts.beltSupplyWaveProgress ?? {
        remainder: 0, interval: api.beltSupplyIntervalForDifficultyV491(difficulty),
      },
      beltMusterEpochV491: 0,
    }),
  };
  return { domain, slotId, realmKey: `${realm}:standard`, session, hostSlot };
}

async function makePairedStore(opts = {}) {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const { domain, slotId, realmKey, session, hostSlot } = buildFixtureSessionAndSlot(opts);
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(session, 1));
  const core = {
    slots: [hostSlot], realms: { [realmKey]: { pandemonium: api.normalizePandemoniumLedgerV42() } },
    itemsLedger: {}, activeSlotId: hostSlot.slotId,
  };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 100, checksumCrc32, schemaVersion: 4 }) };
  let failNextBankWrite = false;
  const io = {
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => {
      if (failNextBankWrite) { failNextBankWrite = false; throw new Error('INJECTED_HOST_BANK_WRITE_FAIL'); }
      banks[tag] = raw;
      return true;
    },
  };
  const host = api.createV4BackedPlatformStorageAdapter(io, { receipts: adapter });
  const coord = { accountId: 'local_pioneer', domain, slotId };
  assert.equal((await adapter.commitSlotCas(coord, env, { expectedRev: 0 })).status, 'COMMITTED');
  const cr = {
    ...core, lastCrc32: checksumCrc32, activeBufferTag: 'B', offlineAck: {}, unclaimedOfflineSeconds: 0,
    getStorageAdapter: () => host, hasActiveCharacter: () => cr.slots.length > 0,
    getActiveSlot: () => cr.slots.find((s) => s.slotId === cr.activeSlotId) ?? cr.slots[0],
    getActiveRealmObj: () => cr.realms[realmKey],
    getUnclaimedOfflineSeconds: () => cr.unclaimedOfflineSeconds,
  };
  const v41 = new api.V41LiveSession({
    initialSession: session, catalog: api.FORMAL_CATALOG_V41,
    gateway: {
      loadEnvelope: () => adapter.loadSlot(coord),
      commitEnvelopeCas: (draft, expectedRev) => adapter.commitSlotCas(coord, draft, { expectedRev }),
    },
  });
  await v41.reloadFromGateway();
  return {
    db, adapter, host, banks, coord, cr, v41, realmKey,
    injectNextHostWriteFailure: () => { failNextBankWrite = true; },
    coldLoad: async () => {
      const freshReceipts = new api.IndexedDbV41StorageAdapter(db.createBackend());
      const freshHost = api.createV4BackedPlatformStorageAdapter(io, { receipts: freshReceipts });
      return {
        restored: await api.tryRestoreRollingBuffersV4(freshHost),
        envelope: (await freshReceipts.loadSlot(coord)).envelope,
      };
    },
  };
}

function makeWaveInput(overrides = {}) {
  return {
    sourceKind: 'waypoint', waypointId: 'wp_a3_travincal', difficulty: 'hell', tormentTier: 0,
    heroLevel: 80, zoneLevel: 83, dropLevel: 83, isTz: false, waveNumber: 1, cycleIndex: 1,
    isFinalWave: false, isBossWave: false, playersCount: 1, killedEliteCount: 1, killedBossCount: 0,
    killedBossId: null, isOnline: true, rollByte: 95, ...overrides,
  };
}

async function testMigrationValidationAndCorruptRejection() {
  const fxLegacy = await makePairedStore({ omitBelt: true, difficulty: 'nightmare' });
  const restored0 = await fxLegacy.coldLoad();
  assert.equal(restored0.restored.restored, true);
  const legacySlot = restored0.restored.bundle.slots[0];
  assert.equal(legacySlot.beltState, undefined);
  api.ensureSlotBeltStateV491(legacySlot);
  assert.deepEqual(legacySlot.beltState, { rejuv: 4, heal: 4, mana: 4 });
  assert.deepEqual(legacySlot.beltSupplyWaveProgress, { remainder: 0, interval: 4 });

  legacySlot.beltState = { rejuv: 0, heal: 0, mana: 0 };
  legacySlot.beltSupplyWaveProgress = { remainder: 3, interval: 4 };
  api.ensureSlotBeltStateV491(legacySlot);
  assert.deepEqual(legacySlot.beltState, { rejuv: 0, heal: 0, mana: 0 }, '0/0/0 must never be overwritten');

  const arch = api.encodeChronicleArchiveStringV4({
    slots: [legacySlot], realms: fxLegacy.cr.realms, itemsLedger: {}, activeSlotId: legacySlot.slotId,
  });
  const dec = api.decodeAndValidateChronicleArchiveV4(arch.code);
  assert.equal(dec.ok, true);
  assert.deepEqual(dec.data.slots[0].beltState, { rejuv: 0, heal: 0, mana: 0 });

  const hostSnap = api.archiveHostV42({ ...restored0.restored.bundle, slots: [legacySlot] });
  const bundleCode = api.encodeBundleArchiveV42(hostSnap, [restored0.envelope]);
  assert.deepEqual(api.decodeBundleArchiveV42(bundleCode).host.slots[0].beltState, { rejuv: 0, heal: 0, mana: 0 });

  for (const bad of [
    { beltState: { heal: -1, mana: 2, rejuv: 2 } },
    { beltState: { heal: 5, mana: 0, rejuv: 0 } },
    { beltState: { heal: '4', mana: 4, rejuv: 4 } },
    { beltSupplyWaveProgress: { remainder: 4, interval: 4 } },
    { beltSupplyWaveProgress: { remainder: 0, interval: 6 } },
    { beltMusterEpochV491: -2 },
  ]) {
    const corruptSlot = { ...legacySlot, ...bad };
    assert.equal(api.isValidSlotBeltFieldsV491(corruptSlot), false);
    const badArch = api.encodeChronicleArchiveStringV4({
      slots: [corruptSlot], realms: fxLegacy.cr.realms, itemsLedger: {}, activeSlotId: corruptSlot.slotId,
    });
    assert.equal(api.decodeAndValidateChronicleArchiveV4(badArch.code).ok, false);
    assert.throws(() => api.encodeBundleArchiveV42({ ...hostSnap, slots: [corruptSlot] }, [restored0.envelope]));
  }

  const rawCore = {
    slots: [{ ...legacySlot, beltState: { heal: 9, mana: 0, rejuv: 0 } }],
    realms: fxLegacy.cr.realms, itemsLedger: {}, activeSlotId: legacySlot.slotId,
  };
  fxLegacy.banks.B = JSON.stringify({
    ...rawCore, bufferTag: 'B', savedAt: 999, checksumCrc32: api.crc32HexV4(JSON.stringify(rawCore)), schemaVersion: 4,
  });
  const fallbackA = await fxLegacy.coldLoad();
  assert.equal(fallbackA.restored.restored, true);
  assert.equal(fallbackA.restored.bundle.savedAt, 100);
  fxLegacy.banks.A = fxLegacy.banks.B;
  const bothCorrupt = await fxLegacy.coldLoad();
  assert.equal(bothCorrupt.restored.restored, false);
  assert.equal(bothCorrupt.restored.status, 'CORRUPT');
}

async function testMultiCharConsumptionAndTransitionBoundaries() {
  const cr = api.ChronicleRuntime;
  await cr.init(new api.MemoryStorageAdapter());
  await cr.wipeAllChronicleData();

  const heroA = cr.createNewCharacterSlot({
    heroName: '先驱甲', realm: 'softcore', primaryMastery: 'storm_sorcery', secondaryMastery: 'horadric_arcanist',
  });
  assert.equal(cr.advanceToDagNode(heroA.dagNodes.find((n) => n.depth === 1).nodeId), true);
  api.Game.combat.hero.hp = 10;
  api.Game.combat.hero.mana = 5;
  assert.equal(api.useBeltPotionV4(api.Game.combat, 'hero', 'heal', false).ok, true);
  api.Game.combat.tick += 1;
  assert.equal(api.useBeltPotionV4(api.Game.combat, 'hero', 'rejuv', false).ok, true);
  assert.deepEqual(heroA.beltState, { rejuv: 3, heal: 3, mana: 4 });
  heroA.beltSupplyWaveProgress = { remainder: 2, interval: 3 };
  await cr.flushToIdb(true);

  const heroB = cr.createNewCharacterSlot({
    heroName: '先驱乙', realm: 'softcore', primaryMastery: 'holy_crusader', secondaryMastery: 'valkyrie_ranger',
  });
  assert.equal(cr.advanceToDagNode(heroB.dagNodes.find((n) => n.depth === 1).nodeId), true);
  api.Game.combat.hero.mana = 1;
  assert.equal(api.useBeltPotionV4(api.Game.combat, 'hero', 'mana', true).ok, true);
  assert.deepEqual(heroB.beltState, { rejuv: 4, heal: 4, mana: 3 });

  cr.loadSlotIntoLiveGame(heroA.slotId);
  assert.deepEqual(api.Game.combat.belt, { rejuv: 3, heal: 3, mana: 4 });
  assert.deepEqual(heroA.beltSupplyWaveProgress, { remainder: 2, interval: 3 });

  heroA.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
  heroA.unlockedActsByDiff = { normal: [1, 2, 3], nightmare: [1, 2, 3], hell: [1, 2, 3] };
  assert.equal(cr.selectDirectWaypoint('wp_a1_crypt'), true);
  assert.deepEqual(api.Game.combat.belt, { rejuv: 3, heal: 3, mana: 4 });
  assert.equal(cr.switchSlotDifficulty('nightmare', false), true);
  assert.equal(heroA.battleTrackMode, 'waypoint');
  assert.deepEqual(api.Game.combat.belt, { rejuv: 3, heal: 3, mana: 4 });
  assert.deepEqual(heroA.beltSupplyWaveProgress, { remainder: 2, interval: 4 });

  assert.equal(cr.switchSlotDifficulty('hell', false), true);
  assert.deepEqual(heroA.beltSupplyWaveProgress, { remainder: 2, interval: 5 });
  cr.cycleHellTormentTier();
  assert.equal(heroA.hellTormentTier, 1);
  assert.deepEqual(api.Game.combat.belt, { rejuv: 3, heal: 3, mana: 4 });

  const prevMusterEp = heroA.beltMusterEpochV491;
  cr.extractAtWaypointOrCamp();
  assert.equal(heroA.currentNodeId, 'd0_camp');
  assert.deepEqual(api.Game.combat.belt, { rejuv: 4, heal: 4, mana: 4 });
  assert.deepEqual(heroA.beltSupplyWaveProgress, { remainder: 0, interval: 5 });
  assert.ok(heroA.beltMusterEpochV491 > prevMusterEp);
}

async function testOnlineCrossStoreFaultInjectionReplayAndEpochs() {
  const fx = await makePairedStore({
    beltState: { heal: 0, mana: 0, rejuv: 0 },
    beltSupplyWaveProgress: { remainder: 4, interval: 5 },
    battleTrackMode: 'expedition', currentNodeId: 'd5_L0',
  });
  const sl = fx.cr.slots[0];
  api.bindLiveActiveBeltSlotV491(sl, api.Game.combat);
  api.projectSlotBeltToCombatV491(sl, api.Game.combat);

  const planA = api.planSingleWaveSettlementV42(makeWaveInput({ sourceKind: 'expedition', waypointId: undefined }));
  const resA = await api.commitOnlineWaveCrossStoreV42({
    cr: fx.cr, v41: fx.v41, adapter: fx.adapter, plan: planA,
    runOrBatchId: 'm01-online', sequence: 1, capturedMusterEpoch: sl.beltMusterEpochV491, valid: () => true,
  });
  assert.equal(resA.ok && !resA.idempotentReplay, true);
  assert.deepEqual(sl.beltState, { rejuv: 0, heal: 1, mana: 1 });
  assert.deepEqual(sl.beltSupplyWaveProgress, { remainder: 0, interval: 5 });

  const replayA = await api.commitOnlineWaveCrossStoreV42({
    cr: fx.cr, v41: fx.v41, adapter: fx.adapter, plan: planA,
    runOrBatchId: 'm01-online', sequence: 1, capturedMusterEpoch: sl.beltMusterEpochV491, valid: () => true,
  });
  assert.equal(replayA.idempotentReplay, true);
  assert.deepEqual(sl.beltState, { rejuv: 0, heal: 1, mana: 1 });
  assert.deepEqual(sl.beltSupplyWaveProgress, { remainder: 0, interval: 5 });

  api.Game.combat.hero.hp = 10;
  api.Game.combat.hero.mana = 10;
  api.Game.combat.tick += 10;
  assert.equal(api.useBeltPotionV4(api.Game.combat, 'hero', 'heal', true).ok, true);
  assert.equal(api.useBeltPotionV4(api.Game.combat, 'hero', 'mana', true).ok, true);
  assert.deepEqual(sl.beltState, { rejuv: 0, heal: 0, mana: 0 });

  fx.injectNextHostWriteFailure();
  await assert.rejects(() => api.commitOnlineWaveCrossStoreV42({
    cr: fx.cr, v41: fx.v41, adapter: fx.adapter, plan: planA,
    runOrBatchId: 'm01-online', sequence: 2, capturedMusterEpoch: sl.beltMusterEpochV491, valid: () => true,
  }));
  assert.deepEqual(sl.beltState, { rejuv: 0, heal: 0, mana: 0 }, 'Consumed potions must never be refunded on B fail');
  assert.deepEqual(sl.beltSupplyWaveProgress, { remainder: 0, interval: 5 });

  sl.navEpochV48 = 9;
  sl.currentNodeId = 'd6_L0';
  const resC = await api.commitOnlineWaveCrossStoreV42({
    cr: fx.cr, v41: fx.v41, adapter: fx.adapter, plan: planA,
    runOrBatchId: 'm01-online', sequence: 3, capturedMusterEpoch: sl.beltMusterEpochV491, valid: () => true,
  });
  assert.equal(resC.ok, true);
  assert.deepEqual(sl.beltState, { rejuv: 0, heal: 0, mana: 0 });
  assert.deepEqual(sl.beltSupplyWaveProgress, { remainder: 1, interval: 5 });

  const staleMusterEpoch = sl.beltMusterEpochV491;
  api.musterSlotBeltAtCampV491(sl, api.Game.combat, true);
  await api.commitOnlineWaveCrossStoreV42({
    cr: fx.cr, v41: fx.v41, adapter: fx.adapter, plan: planA,
    runOrBatchId: 'm01-online', sequence: 4, capturedMusterEpoch: staleMusterEpoch, valid: () => true,
  });
  assert.deepEqual(sl.beltState, { rejuv: 4, heal: 4, mana: 4 });
  assert.deepEqual(sl.beltSupplyWaveProgress, { remainder: 0, interval: 5 });
}

async function runOfflineClaimMode(mode) {
  const fx = await makePairedStore({
    beltState: { heal: 0, mana: 0, rejuv: 0 }, beltSupplyWaveProgress: { remainder: 2, interval: 5 },
    battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_crypt',
  });
  const sl = fx.cr.slots[0];
  const fp = api.offlineBuildFingerprintV42((await fx.adapter.loadSlot(fx.coord)).envelope, null);
  for (let round = 0; round < 9; round++) {
    for (let w = 1; w <= 5; w++) {
      const inp = makeWaveInput({
        waypointId: 'wp_a1_crypt', waveNumber: w, cycleIndex: round + 1,
        isFinalWave: w === 5, isBossWave: false, killedEliteCount: w > 1 ? 1 : 0,
      });
      assert.equal(api.recordCommittedWaypointWaveV42(sl, { ticks: 100, input: inp }, fp, round * 5 + w), true);
    }
  }
  const core = { slots: fx.cr.slots, realms: fx.cr.realms, itemsLedger: {}, activeSlotId: sl.slotId };
  const crc = api.crc32HexV4(JSON.stringify(core));
  fx.banks.A = JSON.stringify({ ...core, bufferTag: 'A', savedAt: 120, checksumCrc32: crc, schemaVersion: 4 });
  fx.cr.lastCrc32 = crc;
  fx.cr.activeBufferTag = 'B';

  const startWave = makeWaveInput({ waypointId: 'wp_a1_crypt', waveNumber: 1, isBossWave: false });
  const totalSec = mode === 'zero_wave' ? 2 : 36;
  const ctx = (sequence = 0) => ({
    cr: fx.cr, adapter: fx.adapter, coord: fx.coord, runOrBatchId: 'off-b1', sequence, valid: () => true,
  });
  await api.commitOfflinePlanV42(ctx(0), startWave, { seconds: totalSec, mercenary: null });
  fx.cr.unclaimedOfflineSeconds = totalSec;

  if (mode === 'single') {
    for (let seq = 0; seq < 9; seq++) await api.commitOfflineWaveV42(ctx(seq));
  } else if (mode === 'batch' || mode === 'zero_wave') {
    await api.commitOfflineWaveBatchV42(ctx(0), 64);
  } else if (mode === 'split') {
    await api.commitOfflineWaveBatchV42(ctx(0), 2);
    await api.commitOfflineWaveBatchV42(ctx(2), 4);
    await api.commitOfflineWaveBatchV42(ctx(6), 10);
  } else if (mode === 'coordinator') {
    await fx.v41.reloadFromGateway();
    api.registerActiveV41SessionForHostV4(fx.v41);
    api.registerActiveV41StorageAdapterForHostV4(fx.adapter);
    api.setExpectedHostV41CoordinateV4({ domain: fx.coord.domain, slotId: fx.coord.slotId });
    api.bindLiveActiveBeltSlotV491(sl, api.Game.combat);
    const claimed = await api.claimRealOfflineRewardsUnifiedV4({ chronicle: fx.cr, source: 'button' });
    assert.equal(claimed.claimed, true);
  }
  const cold = await fx.coldLoad();
  return {
    beltState: cold.restored.bundle.slots[0].beltState,
    progress: cold.restored.bundle.slots[0].beltSupplyWaveProgress,
    claimWatermark: cold.envelope.claimWatermark,
    xp: cold.restored.bundle.slots[0].xp,
  };
}

async function testOfflineParityAndRealmWildVictory() {
  const zero = await runOfflineClaimMode('zero_wave');
  assert.deepEqual(zero.beltState, { rejuv: 0, heal: 0, mana: 0 });
  assert.deepEqual(zero.progress, { remainder: 2, interval: 5 });

  const single = await runOfflineClaimMode('single');
  const batch = await runOfflineClaimMode('batch');
  const split = await runOfflineClaimMode('split');
  const coordRes = await runOfflineClaimMode('coordinator');
  assert.deepEqual(batch, single);
  assert.deepEqual(split, single);
  assert.deepEqual(coordRes, single);
  assert.deepEqual(api.Game.combat.belt, single.beltState);
  assert.deepEqual(single.progress, { remainder: 1, interval: 5 });

  const fxRealm = await makePairedStore({
    beltState: { heal: 1, mana: 0, rejuv: 2 }, beltSupplyWaveProgress: { remainder: 3, interval: 5 },
    battleTrackMode: 'expedition', currentNodeId: 'd5_L0',
  });
  const ctx = (seq = 0) => ({
    cr: fxRealm.cr, adapter: fxRealm.adapter, coord: fxRealm.coord, runOrBatchId: 'cow-m01', sequence: seq, valid: () => true,
  });
  const cp0 = api.captureRealmCheckpointV42(fxRealm.v41.getLiveWorld(), {
    hero: { hp: 500, maxHp: 500, mana: 200, maxMana: 200 }, enemies: [],
  });
  let opened = await api.openRealmEncounterV42(ctx(0), {
    realmKind: 'secret_cow', atSafeWaveBoundary: true, hasPendingSettlement: false, playersCount: 1, checkpoint: cp0,
  });
  for (let w = 1; w <= 3; w++) {
    const enc = opened.state.encounter;
    const killed = api.cloneRealmDataV42(enc.checkpoint);
    killed.world.frame += 25;
    killed.world.enemies.forEach((e) => { e.life = 0; e.deathSettled = true; });
    killed.combat.enemies.forEach((e) => { e.hp = 0; });
    await api.prepareRealmWaveClearV42(ctx(w * 2 - 1), killed, enc.checkpointNumber);
    opened = await api.commitRealmWaveClearV42(ctx(w * 2));
  }
  const coldRealm = await fxRealm.coldLoad();
  assert.equal(coldRealm.restored.bundle.slots[0].currentNodeId, 'd5_L0');
  assert.deepEqual(coldRealm.restored.bundle.slots[0].beltState, { rejuv: 2, heal: 1, mana: 0 });
  assert.deepEqual(coldRealm.restored.bundle.slots[0].beltSupplyWaveProgress, { remainder: 3, interval: 5 });
}

await testMigrationValidationAndCorruptRejection();
await testMultiCharConsumptionAndTransitionBoundaries();
await testOnlineCrossStoreFaultInjectionReplayAndEpochs();
await testOfflineParityAndRealmWildVictory();
console.log('[PASS] test_v49_03_m01_belt_state_and_tx');
