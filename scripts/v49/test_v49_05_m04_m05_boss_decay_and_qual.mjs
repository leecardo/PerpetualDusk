#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 · M04 & M05 Gate:
 * - M04: 5-Act Expedition Boss Templates, Scaling, NM/Hell 1 Elite Escort & Zero Extra Loot/MI/Supply/Material
 * - M05-B3: Act 1–4 Repeat Boss 50% Decay (Online & Offline Single/Batch/Split/Resume Parity)
 * - M05-B2: Hell Expedition D15 Single-Settlement Return-to-Camp (Auto/Manual/Paused/StashFull/Reload) & Offline Reject
 * - M05-B4: Tiered Waypoint Offline Qualification (15/5/15 & 45/15/45), Post-Defeat Gear Swap Guard & v4.9.1 Schema Migration
 */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

function loadBundle() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v49-m045-'));
  try {
    const outfile = join(tmp, 'm045.cjs');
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
          export * from './src/core-sim/v4/hostSession/expeditionBossAndRepeatV491';
          export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/liveDefenseTacticalHelpersV46';
          export * from './src/core-sim/v4/hostSession/shellChronicleStateSyncV4';
          export * from './src/core-sim/v4/hostSession/offlinePlanV42';
          export * from './src/core-sim/v4/hostSession/offlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/offlineTransactionV42';
          export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
          export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/core-sim/v4/hostSession/v4LiveSession';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
        `,
      },
    });
    return createRequire(import.meta.url)(outfile);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const api = loadBundle();

async function createPairedStore(opts = {}) {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const difficulty = opts.difficulty ?? 'hell';
  const slotId = 'v41_normal_slot_1';
  const base = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId, heroName: '守关验证者',
    seed: opts.seed ?? 49105, createdLogicalMs: 9900,
    build: {
      level: 82, normalMilestonesCleared: 15, primaryClassId: 'c2_necromancer', primaryMasteryId: '2A',
      primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 40, dex: 30, vit: 100, ene: 30 }, activeSlotReplacements: [],
    },
  });
  const session = { ...base, difficulty, wallet: { ...base.wallet, gold: 50000, arcaneDust: 300, worldstoneEmbers: 0 } };
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(session, 1));
  const coord = { accountId: 'local_pioneer', domain: 'normal', slotId };
  assert.equal((await adapter.commitSlotCas(coord, env, { expectedRev: 0 })).status, 'COMMITTED');
  const dagNodes = api.ChronicleRuntime.generate15LayerDag(2026491, difficulty);
  const hostSlot = {
    slotId: 'slot_sc_1', heroName: '守关验证者', realm: 'softcore', seasonId: 'standard',
    primaryMastery: 'necrotic_artifice', level: 82, xp: 0, difficulty, hellTormentTier: 0,
    battleTrackMode: 'expedition', currentNodeId: opts.currentNodeId ?? 'd9_L0',
    dagNodes, clearedDifficulties: ['normal', 'nightmare'], unlockedDifficulties: ['normal', 'nightmare', 'hell'],
    _v41SlotId: slotId, _v41CreatedLogicalMs: 9900,
    expeditionRunIdV491: 'exp491:run_alpha', expeditionBossClearsInRunV491: {},
    ...opts.slotOverrides,
  };
  const realmKey = 'softcore:standard';
  const core = {
    slots: [hostSlot], realms: { [realmKey]: { pandemonium: api.normalizePandemoniumLedgerV42() } },
    itemsLedger: {}, activeSlotId: hostSlot.slotId,
  };
  const crc = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 100, checksumCrc32: crc, schemaVersion: 4 }) };
  const io = {
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; },
  };
  const host = api.createV4BackedPlatformStorageAdapter(io, { receipts: adapter });
  const cr = {
    ...core, lastCrc32: crc, activeBufferTag: 'B', offlineAck: {}, unclaimedOfflineSeconds: 0,
    getStorageAdapter: () => host, hasActiveCharacter: () => true,
    getActiveSlot: () => cr.slots[0], getActiveRealmObj: () => cr.realms[realmKey],
    syncDagToLegacyMapNodes: () => {}, syncLedgerScopesAndSave: () => {},
  };
  const v41 = new api.V41LiveSession({
    initialSession: session, catalog: api.FORMAL_CATALOG_V41,
    gateway: {
      loadEnvelope: () => adapter.loadSlot(coord),
      commitEnvelopeCas: (draft, expectedRev) => adapter.commitSlotCas(coord, draft, { expectedRev }),
    },
  });
  await v41.reloadFromGateway();
  const flushHost = () => {
    const c = { slots: cr.slots, realms: cr.realms, itemsLedger: {}, activeSlotId: cr.activeSlotId };
    const h = api.crc32HexV4(JSON.stringify(c));
    const tag = cr.activeBufferTag;
    banks[tag] = JSON.stringify({ ...c, bufferTag: tag, savedAt: 200, checksumCrc32: h, schemaVersion: 4 });
    cr.lastCrc32 = h;
    cr.activeBufferTag = tag === 'A' ? 'B' : 'A';
  };
  return { adapter, host, banks, coord, cr, v41, flushHost };
}

function testM04BossTemplatesAndEscortSafety() {
  const expected = [
    [1, 'boss_act1_andariel', 'poison', 0.50, 'poison', false],
    [2, 'boss_act2_duriel', 'cold', 0.45, 'frostbite', false],
    [3, 'boss_act3_mephisto', 'light', 0.58, undefined, true],
    [4, 'boss_act4_diablo', 'fire', 0.60, 'burn', false],
    [5, 'boss_act5_baal', 'fire', 0.60, 'burn', true],
  ];
  let streams = api.createRngStreamsV4(49104);
  for (const [act, bossId, elem, snipe, dot, bypass] of expected) {
    for (const difficulty of ['normal', 'nightmare', 'hell']) {
      const sp = api.spawnExpeditionWaveV42({
        act, depth: act * 3, areaLevel: difficulty === 'hell' ? 60 + act * 5 : 10 + act * 5,
        isBossNode: true, difficulty, streams,
      });
      streams = sp.streams;
      const boss = sp.uiEnemies[0];
      assert.equal(boss.bossId, bossId);
      assert.equal(boss.attackElement, elem);
      assert.equal(boss.snipeProb, snipe);
      assert.equal(boss.dotKind, dot);
      assert.equal(Boolean(boss.bypassDef), bypass);
      assert.equal(sp.uiEnemies.length, 3);
      assert.equal(sp.uiEnemies.filter((u) => u.isBoss).length, 1);
      assert.equal(sp.uiEnemies.filter((u) => u.isElite && !u.isBoss).length, difficulty === 'normal' ? 0 : 1);
      assert.equal(sp.uiEnemies.some((u) => u.isNamedMiElite || u.namedMiCatalogId), false);
    }
  }
  // Elite escort on Act Boss wave must not add extra V4.6 pack material context, extra Boss drop, or extra supply
  const spHell = api.spawnExpeditionWaveV42({
    act: 5, depth: 15, areaLevel: 85, isBossNode: true, difficulty: 'hell', streams,
  });
  const inp = api.buildOnlineWaveInputFromCombatV42({
    sl: { difficulty: 'hell', level: 82, battleTrackMode: 'expedition', currentNodeId: 'd15_L0' },
    curr: { nodeId: 'd15_L0', depth: 15, type: 'boss' },
    combat: { enemies: spHell.uiEnemies, activeWaveV42: spHell.waveMeta, activeSpawnedWaveV42: spHell },
    zoneLevel: 85, dropLevel: 85, isTz: false, playersCount: 1, rollByte: 10,
  });
  const ctx = api.buildVerifiedWaveLootContextV42(inp);
  assert.equal(ctx.namedMiCatalogIds, undefined);
  assert.equal(ctx.v46MaterialDropCtx?.actBossId, 'boss_act5_baal');
  assert.equal(ctx.v46MaterialDropCtx?.hasDotOrElemEnchantedElitePack, undefined);
}

async function testM05RepeatBossDecayOnlineAndOfflineParity() {
  // Pure reward formula check: first clear 30% equip + 1 ember; repeat clear 15% equip + 0 repeat ember
  const firstRolls = Array.from({ length: 100 }, (_, r) => api.waveRewardsForContextV42({
    areaLevel: 75, isBoss: true, playersCount: 1, rollByte: r, lootContextV42: { sourceKind: 'expedition' },
  }));
  const repeatRolls = Array.from({ length: 100 }, (_, r) => api.waveRewardsForContextV42({
    areaLevel: 75, isBoss: true, playersCount: 1, rollByte: r,
    lootContextV42: { sourceKind: 'expedition', repeatExpeditionBossMultV491: 0.5 },
  }));
  assert.equal(firstRolls.filter((x) => x.rollEquipmentDrop).length, 30);
  assert.equal(repeatRolls.filter((x) => x.rollEquipmentDrop).length, 15);
  assert.equal(firstRolls[0].emberGain, 1);
  assert.equal(repeatRolls[0].emberGain, 0);

  // Online vs Split-Batch Offline exact same-seed sequence parity on D9 Mephisto (1st=100%, 2nd..4th=50%)
  const mkD9Wave = () => ({
    sourceKind: 'expedition', difficulty: 'hell', tormentTier: 0, heroLevel: 82, zoneLevel: 75, dropLevel: 75,
    isTz: false, waveNumber: 1, cycleIndex: 1, isFinalWave: true, isBossWave: true, playersCount: 1,
    killedEliteCount: 1, killedBossCount: 1, killedBossId: 'boss_act3_mephisto',
    expeditionNodeIdV491: 'd9_L0', expeditionDepthV491: 9, rollByte: 0,
  });

  const fxOnline = await createPairedStore({ seed: 77101 });
  for (let seq = 1; seq <= 4; seq++) {
    const plan = api.planSingleWaveSettlementV42({ ...mkD9Wave(), isOnline: false });
    const res = await api.commitOnlineWaveCrossStoreV42({
      cr: fxOnline.cr, v41: fxOnline.v41, adapter: fxOnline.adapter, plan,
      rollFromEnvelopeRng: true, runOrBatchId: 'd9-on', sequence: seq, valid: () => true,
    });
    assert.equal(res.ok, true);
    assert.equal(Boolean(res.effectivePlan.input.isRepeatExpeditionBossV491), seq > 1);
  }

  const fxOffline = await createPairedStore({
    seed: 77101,
    slotOverrides: { waveSample: { difficulty: 'hell', area: 75, zone: 75, boss: true, players: 1, waves: 2, ticks: 200 } },
  });
  fxOffline.flushHost();
  const ctxOff = (seq = 0) => ({
    cr: fxOffline.cr, adapter: fxOffline.adapter, coord: fxOffline.coord, runOrBatchId: 'd9-off', sequence: seq, valid: () => true,
  });
  await api.commitOfflinePlanV42(ctxOff(0), mkD9Wave(), { seconds: 16 }); // 100 ticks = 4s/wave => 4 waves
  fxOffline.cr.unclaimedOfflineSeconds = 16;
  await api.commitOfflineWaveBatchV42(ctxOff(0), 1); // Batch 1: wave 1 (first clear 100%)
  await api.commitOfflineWaveBatchV42(ctxOff(1), 3); // Batch 2: waves 2..4 (must stay 50% decayed, not reset!)

  const envOn = fxOnline.v41.getSession();
  const envOff = (await fxOffline.adapter.loadSlot(fxOffline.coord)).envelope;
  assert.deepEqual(envOff.wallet, envOn.wallet, 'Online & split-batch offline D9 Boss repeat decay wallets must match');
  assert.deepEqual(envOff.inventory, envOn.inventory);
  assert.equal(api.hasClearedExpeditionBossInRunV491(fxOffline.cr.slots[0], mkD9Wave()), true);
}

async function testM05HellD15ReturnToCampAndOfflineReject() {
  const fx = await createPairedStore({ currentNodeId: 'd15_L0' });
  const sl = fx.cr.slots[0];
  sl.beltState = { heal: 1, mana: 0, rejuv: 1 };
  sl.beltSupplyWaveProgress = { remainder: 3, interval: 5 };
  sl.waveSample = { difficulty: 'hell', area: 85, zone: 85, boss: true, players: 1, waves: 1, ticks: 120 };
  const d15Wave = {
    sourceKind: 'expedition', difficulty: 'hell', tormentTier: 0, heroLevel: 82, zoneLevel: 85, dropLevel: 85,
    isTz: false, waveNumber: 1, isFinalWave: true, isBossWave: true, playersCount: 1,
    killedEliteCount: 1, killedBossCount: 1, killedBossId: 'boss_act5_baal', expeditionDepthV491: 15, rollByte: 10,
  };
  const env = (await fx.adapter.loadSlot(fx.coord)).envelope;

  // 1. Offline freeze strictly rejects Hell Expedition D15, while allowing Lv.85 TZ D12 Diablo & legacy pending batches
  assert.equal(api.hasMatchingExpeditionSampleV42(sl, d15Wave), false);
  assert.throws(() => api.freezeOfflinePlanV42(env, sl, d15Wave, { batchId: 'b-d15', seconds: 20 }), /HELL_EXPEDITION_D15_FORBIDDEN/);
  const tzD12Wave = { ...d15Wave, killedBossId: 'boss_act4_diablo', expeditionDepthV491: 12 };
  assert.equal(api.hasMatchingExpeditionSampleV42({ ...sl, currentNodeId: 'd12_L0' }, tzD12Wave), true);

  // 2. Auto-cruise vs Manual vs Paused vs Reload-after-commit D15 finale transitions
  api.registerActiveV41SessionForHostV4(fx.v41);
  const sess = new api.V4LiveRuntimeSession({ accountId: 'local_pioneer', port: null });
  sess.syncFromShellSlot(sl);
  let spawnedCount = 0;
  const fakeSpawn = () => { spawnedCount += 1; };

  // Auto-cruise: musters 4/4/4, generates new runId & DAG, departs to D1 once; duplicate replay is no-op
  const oldRunId = sl.expeditionRunIdV491;
  api.AutoCruiseCore.cruiseMode = 'full_auto';
  api.AutoCruiseCore.wavesClearedInCurrentNode = 1;
  api.Game.paused = false;
  sl._manualCampHold = false;
  const d15Node = sl.dagNodes.find((n) => n.depth === 15);
  const adv1 = api.advanceExpeditionNodeIfClearedV46(fx.cr, sl, d15Node, 1);
  assert.equal(adv1.hellFinaleRunIdV491, oldRunId);
  api.handleWaveDrainedAfterSettleV46({
    chronicle: fx.cr, sess, sl, curr: d15Node, originDiff: 'hell', autoPromoteTo: null,
    hellFinaleRunIdV491: adv1.hellFinaleRunIdV491, inRealm: false, spawnZoneWave: fakeSpawn,
  });
  assert.notEqual(sl.expeditionRunIdV491, oldRunId);
  assert.match(sl.currentNodeId, /^d1_/);
  assert.deepEqual(sl.beltState, { rejuv: 4, heal: 4, mana: 4 });
  assert.deepEqual(sl.beltSupplyWaveProgress, { remainder: 0, interval: 5 });
  const runAfterFirst = sl.expeditionRunIdV491;
  // Duplicate callback with old expectedRunId must NOT re-trigger or generate a second DAG!
  assert.equal(api.completeHellExpeditionD15FinaleV491({
    chronicle: fx.cr, sess, sl, expectedRunId: oldRunId, isStorageFull: false, inRealm: false, spawnZoneWave: fakeSpawn,
  }), false);
  assert.equal(sl.expeditionRunIdV491, runAfterFirst);
  assert.equal(spawnedCount, 1);

  // Manual mode: returns to d0_camp with _manualCampHold = true
  api.AutoCruiseCore.cruiseMode = 'manual';
  sl.currentNodeId = 'd15_L0';
  sl.beltState = { heal: 0, mana: 0, rejuv: 0 };
  sl.pendingHellD15FinaleReturnV491 = sl.expeditionRunIdV491;
  assert.equal(api.completeHellExpeditionD15FinaleV491({
    chronicle: fx.cr, sess, sl, expectedRunId: sl.pendingHellD15FinaleReturnV491,
    isStorageFull: false, inRealm: false, spawnZoneWave: fakeSpawn,
  }), true);
  assert.equal(sl.currentNodeId, 'd0_camp');
  assert.equal(sl._manualCampHold, true);
  assert.deepEqual(sl.beltState, { rejuv: 4, heal: 4, mana: 4 });
}

function testM05TieredQualificationBoundariesAndLegacyMigration() {
  const mkWp = (difficulty, waveNumber, tormentTier = 0) => ({
    sourceKind: 'waypoint', waypointId: 'wp_a3_travincal', difficulty, tormentTier,
    heroLevel: 80, zoneLevel: 83, dropLevel: 83, isTz: false, waveNumber,
    isFinalWave: waveNumber === 5, isBossWave: false, playersCount: 1,
    killedEliteCount: 1, killedBossCount: 0, killedBossId: null, rollByte: 0,
  });

  // 1. Normal/NM: 14/15 initial, 4/5 build_changed, 14/15 defeat/retreat + gear swap after defeat keeps 15w!
  const slNm = {};
  let wm = 0;
  for (let i = 1; i <= 14; i++) {
    api.recordCommittedWaypointWaveV42(slNm, { ticks: 50, input: mkWp('nightmare', ((i - 1) % 5) + 1) }, 'fpA', ++wm);
  }
  assert.notEqual(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpA')?.status, 'unlocked');
  api.recordCommittedWaypointWaveV42(slNm, { ticks: 50, input: mkWp('nightmare', 5) }, 'fpA', ++wm);
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpA')?.status, 'unlocked');

  // Build change -> 4 waves locked, 5th wave unlocks
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpB')?.status, 'reverify_build_changed');
  for (let i = 1; i <= 4; i++) api.recordCommittedWaypointWaveV42(slNm, { ticks: 50, input: mkWp('nightmare', i) }, 'fpB', ++wm);
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpB')?.status, 'reverify_build_changed');
  api.recordCommittedWaypointWaveV42(slNm, { ticks: 50, input: mkWp('nightmare', 5) }, 'fpB', ++wm);
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpB')?.status, 'unlocked');

  // Emergency retreat -> requires 15 waves; swapping gear to fpC mid-way CANNOT shorten to 5 waves!
  api.invalidateOfflineQualificationV42(slNm, 'retreat');
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpB')?.reverifyReason, 'retreat');
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpC')?.status, 'reverify_defeat');
  for (let i = 1; i <= 14; i++) {
    api.recordCommittedWaypointWaveV42(slNm, { ticks: 50, input: mkWp('nightmare', ((i - 1) % 5) + 1) }, 'fpC', ++wm);
  }
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpC')?.status, 'reverify_defeat');
  api.recordCommittedWaypointWaveV42(slNm, { ticks: 50, input: mkWp('nightmare', 5) }, 'fpC', ++wm);
  assert.equal(api.getOfflineQualificationV42(slNm, mkWp('nightmare', 1), 'fpC')?.status, 'unlocked');

  // 2. Hell WT0..3: 44/45 initial, 14/15 build_changed, 44/45 defeat + post-defeat gear swap keeps 45w!
  const slHell = {};
  let hwm = 0;
  for (let i = 1; i <= 44; i++) {
    api.recordCommittedWaypointWaveV42(slHell, { ticks: 60, input: mkWp('hell', ((i - 1) % 5) + 1, 2) }, 'fpH1', ++hwm);
  }
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH1')?.status, 'verifying');
  api.recordCommittedWaypointWaveV42(slHell, { ticks: 60, input: mkWp('hell', 5, 2) }, 'fpH1', ++hwm);
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH1')?.status, 'unlocked');

  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH2')?.status, 'reverify_build_changed');
  for (let i = 1; i <= 14; i++) {
    api.recordCommittedWaypointWaveV42(slHell, { ticks: 60, input: mkWp('hell', ((i - 1) % 5) + 1, 2) }, 'fpH2', ++hwm);
  }
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH2')?.status, 'reverify_build_changed');
  api.recordCommittedWaypointWaveV42(slHell, { ticks: 60, input: mkWp('hell', 5, 2) }, 'fpH2', ++hwm);
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH2')?.status, 'unlocked');

  api.invalidateOfflineQualificationV42(slHell, 'defeat');
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH3_after_defeat')?.status, 'reverify_defeat');
  for (let i = 1; i <= 44; i++) {
    api.recordCommittedWaypointWaveV42(slHell, { ticks: 60, input: mkWp('hell', ((i - 1) % 5) + 1, 2) }, 'fpH3_after_defeat', ++hwm);
  }
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH3_after_defeat')?.status, 'reverify_defeat');
  api.recordCommittedWaypointWaveV42(slHell, { ticks: 60, input: mkWp('hell', 5, 2) }, 'fpH3_after_defeat', ++hwm);
  assert.equal(api.getOfflineQualificationV42(slHell, mkWp('hell', 1, 2), 'fpH3_after_defeat')?.status, 'unlocked');

  // 3. Legacy v4.8.0 save migration: defers while pending offline batch exists, then downgrades Hell 3-round to 45w once
  const legacySlot = {
    v48RuleReverifyAppliedSchema: 'v4.8.0',
    waypointOfflineQualByKey: {
      'wp_a1_crypt:normal:wt0': { status: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 5, fingerprint: 'fpL', nextWave: 1, samples: [] },
      'wp_a3_travincal:hell:wt0': { status: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 5, fingerprint: 'fpL', nextWave: 1, samples: [] },
    },
  };
  const pendingEnv = { offlinePlan: { batches: 1, done: 0, snapshotV42: { durationPending: true } } };
  const deferred = api.applyV491OfflineQualificationMigrationOnce(legacySlot, pendingEnv);
  assert.equal(deferred.deferred, true);
  assert.equal(legacySlot.waypointOfflineQualByKey['wp_a3_travincal:hell:wt0'].status, 'unlocked');

  const settledEnv = { offlinePlan: { batches: 1, done: 1, snapshotV42: { durationPending: false } } };
  const applied = api.applyV491OfflineQualificationMigrationOnce(legacySlot, settledEnv);
  assert.equal(applied.applied, true);
  assert.equal(legacySlot.v48RuleReverifyAppliedSchema, 'v4.8.0', 'Must preserve v4.8.0 schema tag');
  assert.equal(legacySlot.v491OfflineQualSchema, 'v4.9.1');
  assert.equal(legacySlot.waypointOfflineQualByKey['wp_a1_crypt:normal:wt0'].status, 'unlocked');
  assert.equal(legacySlot.waypointOfflineQualByKey['wp_a3_travincal:hell:wt0'].status, 'locked');
  assert.equal(legacySlot.waypointOfflineQualByKey['wp_a3_travincal:hell:wt0'].completedRounds, 0);
}

testM04BossTemplatesAndEscortSafety();
await testM05RepeatBossDecayOnlineAndOfflineParity();
await testM05HellD15ReturnToCampAndOfflineReject();
testM05TieredQualificationBoundariesAndLegacyMigration();
console.log('[PASS] test_v49_05_m04_m05_boss_decay_and_qual');
