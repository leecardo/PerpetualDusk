#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.19) · Stash Deposit Persistence & Cross-Store Wave Safety Gate
 * Regression coverage for the critical v4.3.0.18 bug where depositing a bag item into the shared stash
 * (`deposit_stash_v41`) and then clearing an online cross-store combat wave (`commitOnlineWaveCrossStoreV42` /
 * `dispatchOnlineWaveSettlementV42`) stripped `vaultSha256` and overwrote `vault43:${accountId}:${domain}:shared`
 * with `EMPTY_STASH_V43` (`[]`).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildTestBundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-19-'));
  try {
    const outfile = path.join(tmp, 'v43_19_bundle.cjs');
    fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node',
      bundle: true,
      outfile,
      alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: ROOT,
        contents: `
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
          export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/index';
          export * from './src/storage-adapter/v41/crossStoreV42';
          export * from './src/releaseVersion';
        `,
      },
    });
    return createRequire(import.meta.url)(outfile);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function makeGatewayForAdapter(adapter) {
  return {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (accountId, domain, slotId) => adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };
}

async function createPairedCrossStoreFixture(api) {
  const db = api.createSimulatedIdbHostV41();
  const backend = db.createBackend();
  const adapter = new api.IndexedDbV41StorageAdapter(backend);
  const domain = 'normal';
  const slotId = 'v41_normal_slot_1';
  const coord = { accountId: 'local_pioneer', domain, slotId };
  const baseSession = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer',
    domain,
    slotId,
    heroName: '血誓战士',
    seed: 4319,
    createdLogicalMs: 9100,
    build: {
      level: 85,
      normalMilestonesCleared: 15,
      primaryClassId: 'c4_bloodsworn',
      primaryMasteryId: '4A',
      primaryPoints: { P: 15, Q: 10, T: 10, U: 5 },
      branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 80, dex: 60, vit: 80, ene: 30 },
      activeSlotReplacements: [],
    },
  });
  const session = {
    ...baseSession,
    difficulty: 'hell',
    wallet: { ...baseSession.wallet, gold: 80000, arcaneDust: 500, worldstoneEmbers: 12 },
  };
  await adapter.commitSlotCas(coord, api.toEnvelopeDraftV41(session, 1), { expectedRev: 0 });

  const realmKey = 'softcore:standard';
  const hostSlot = {
    slotId: 'slot_sc_1',
    heroName: '血誓战士',
    realm: 'softcore',
    seasonId: 'standard',
    primaryMastery: 'zealot_penitent',
    level: 85,
    difficulty: 'hell',
    hellTormentTier: 1,
    clearedDifficulties: ['normal', 'nightmare', 'hell'],
    battleTrackMode: 'waypoint',
    currentNodeId: 'wp_a1_pit',
    dagNodes: [{ nodeId: 'wp_a1_pit', cleared: true }],
    _v41SlotId: slotId,
    _v41CreatedLogicalMs: 9100,
  };
  const core = {
    slots: [hostSlot],
    realms: { [realmKey]: { pandemonium: api.normalizePandemoniumLedgerV42(undefined) } },
    itemsLedger: {},
    activeSlotId: hostSlot.slotId,
  };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 200, checksumCrc32, schemaVersion: 4 }) };
  const io = {
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => {
      banks[tag] = raw;
      return true;
    },
  };
  const host = api.createV4BackedPlatformStorageAdapter(io, { receipts: adapter });
  const cr = {
    ...core,
    lastCrc32: checksumCrc32,
    activeBufferTag: 'B',
    offlineAck: {},
    unclaimedOfflineSeconds: 0,
    getStorageAdapter: () => host,
    getActiveSlot: () => hostSlot,
    syncDagToLegacyMapNodes: () => {},
    syncLedgerScopesAndSave: () => {},
  };
  const v41 = new api.V41LiveSession({
    initialSession: session,
    catalog: api.FORMAL_CATALOG_V41,
    gateway: makeGatewayForAdapter(adapter),
  });
  await v41.reloadFromGateway();
  api.registerActiveV41SessionForHostV4(v41);
  api.registerActiveV41StorageAdapterForHostV4(adapter);
  return { backend, adapter, coord, cr, hostSlot, v41, io };
}

function makeWavePlan(api, rollByte = 85) {
  return api.planSingleWaveSettlementV42({
    sourceKind: 'waypoint',
    waypointId: 'wp_a1_pit',
    difficulty: 'hell',
    tormentTier: 1,
    heroLevel: 85,
    zoneLevel: 85,
    dropLevel: 85,
    isTz: false,
    waveNumber: 2,
    cycleIndex: 1,
    isFinalWave: false,
    isBossWave: false,
    playersCount: 1,
    killedEliteCount: 1,
    killedBossCount: 0,
    killedBossId: null,
    rollByte,
  });
}

async function readRawVaultSnapshot(api, backend) {
  return backend.runRead(api.V41_IDB_STORE_NAME, (map) => {
    const vRec = map.get('vault43:local_pioneer:normal:shared') ?? null;
    const sRec = map.get('pd:v41:local_pioneer:normal:v41_normal_slot_1') ?? null;
    const vLoad = api.evaluateDomainVaultLoadV43(vRec, { accountId: 'local_pioneer', domain: 'normal' });
    const sRaw = sRec ? (sRec.activeBank === 'A' ? sRec.bankA : sRec.bankB) : null;
    return { vRec, vLoad, slotObj: sRaw ? JSON.parse(sRaw) : null };
  });
}

async function verifyDepositSurvivesCrossStoreCombatWaves(api) {
  assert.match(api.APP_VERSION_RAW, /^4\.(3|4|5|6|7|8)\.0(\.\d+)?$/, 'APP_VERSION_RAW must follow 4.3.0(.x) version track');
  const f = await createPairedCrossStoreFixture(api);

  assert.equal((await f.v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: f.v41.getSession().rev })).ok, true);
  assert.ok(f.v41.getSession().inventory.length >= 3);
  const depositedItem = f.v41.getSession().inventory[0];

  const depRes = await f.v41.commitIntent({
    kind: 'deposit_stash_v41',
    expectedRev: f.v41.getSession().rev,
    itemUids: [depositedItem.itemUid],
  });
  assert.equal(depRes.ok, true, 'Single-item deposit_stash_v41 must commit');
  assert.equal((f.v41.getSession().stash ?? []).length, 1);
  assert.equal(f.v41.getSession().stash[0].itemUid, depositedItem.itemUid);

  const snapAfterDeposit = await readRawVaultSnapshot(api, f.backend);
  assert.equal(snapAfterDeposit.vLoad.status, 'OK');
  assert.equal(snapAfterDeposit.vLoad.vault.stash.length, 1);
  assert.equal(snapAfterDeposit.vLoad.vault.vaultRev, 1);
  assert.equal(snapAfterDeposit.slotObj.vaultSha256, snapAfterDeposit.vLoad.vault.itemsSha256);

  for (let w = 1; w <= 5; w++) {
    const plan = makeWavePlan(api, w % 2 === 0 ? 5 : 95);
    const waveRes = await api.commitOnlineWaveCrossStoreV42({
      cr: f.cr,
      v41: f.v41,
      adapter: f.adapter,
      plan,
      runOrBatchId: `hotfix-wave:${w}`,
      sequence: w,
      valid: () => true,
    });
    assert.equal(waveRes.ok, true, `Online wave ${w} failed: ${waveRes.errorCode}`);
    assert.ok(
      (f.v41.getSession().stash ?? []).some((it) => it.itemUid === depositedItem.itemUid),
      `Deposited item ${depositedItem.itemUid} MUST survive online cross-store wave ${w}!`,
    );
  }

  const snapAfterWaves = await readRawVaultSnapshot(api, f.backend);
  assert.equal(snapAfterWaves.vLoad.status, 'OK');
  assert.ok(snapAfterWaves.vLoad.vault.stash.some((it) => it.itemUid === depositedItem.itemUid));
  assert.equal(snapAfterWaves.vLoad.vault.vaultRev, 1, 'Non-stash waves must NOT rewrite or flip vault43 banks');
  assert.equal(snapAfterWaves.slotObj.vaultSha256, snapAfterWaves.vLoad.vault.itemsSha256);

  const coldReloaded = await f.adapter.loadSlot(f.coord);
  assert.equal(coldReloaded.status, 'OK');
  assert.ok((coldReloaded.envelope.stash ?? []).some((it) => it.itemUid === depositedItem.itemUid));
  return { f, depositedItem };
}

async function verifyWithdrawToEmptyAndBatchDepositWaves(api, f, depositedItem) {
  const wdRes = await f.v41.commitIntent({
    kind: 'withdraw_stash_v41',
    expectedRev: f.v41.getSession().rev,
    itemUid: depositedItem.itemUid,
  });
  assert.equal(wdRes.ok, true);
  assert.equal((f.v41.getSession().stash ?? []).length, 0);

  const emptyWave = await api.commitOnlineWaveCrossStoreV42({
    cr: f.cr,
    v41: f.v41,
    adapter: f.adapter,
    plan: makeWavePlan(api, 95),
    runOrBatchId: 'hotfix-empty-wave',
    sequence: 99,
    valid: () => true,
  });
  assert.equal(emptyWave.ok, true);
  assert.equal((f.v41.getSession().stash ?? []).length, 0);

  const bagCountBeforeAll = f.v41.getSession().inventory.length;
  assert.ok(bagCountBeforeAll >= 2);
  const depAll = await f.v41.commitIntent({
    kind: 'deposit_stash_v41',
    expectedRev: f.v41.getSession().rev,
    allUnlocked: true,
  });
  assert.equal(depAll.ok, true);
  assert.equal((f.v41.getSession().stash ?? []).length, bagCountBeforeAll);

  const postBatchWave = await api.commitOnlineWaveCrossStoreV42({
    cr: f.cr,
    v41: f.v41,
    adapter: f.adapter,
    plan: makeWavePlan(api, 95),
    runOrBatchId: 'hotfix-post-batch-wave',
    sequence: 100,
    valid: () => true,
  });
  assert.equal(postBatchWave.ok, true);
  assert.equal((f.v41.getSession().stash ?? []).length, bagCountBeforeAll, 'Batch-deposited items must survive subsequent waves');
}

async function verifyConcurrentDepositDuringInFlightWave(api, f) {
  const buyRes = await f.v41.commitIntent({
    kind: 'buy_vendor_base_v41',
    expectedRev: f.v41.getSession().rev,
    baseId: 'v41_base_01_broadsword_norm',
    guaranteedOpenSockets: 2,
  });
  assert.equal(buyRes.ok, true);
  const concurrentItem = f.v41.getSession().inventory.find((x) => x.baseId === 'v41_base_01_broadsword_norm');
  assert.ok(concurrentItem);
  const stashCountBefore = (f.v41.getSession().stash ?? []).length;
  const watermarkBefore = f.v41.getSession().claimWatermark;

  const origWrite = f.io.writeRollingBankV4;
  let injectedDepositPromise = null;
  let injectedOnce = false;
  f.io.writeRollingBankV4 = async (...args) => {
    if (!injectedOnce) {
      injectedOnce = true;
      injectedDepositPromise = f.v41.commitIntent({
        kind: 'deposit_stash_v41',
        expectedRev: f.v41.getSession().rev,
        itemUids: [concurrentItem.itemUid],
      });
      await injectedDepositPromise;
    }
    return origWrite(...args);
  };

  const world = { rng: api.createRngStreamsV4(777) };
  const runtime = { getLiveWorld: () => world };
  api.clearV41SettlementFailureV4();
  api.dispatchOnlineWaveSettlementV42(f.cr, runtime, f.hostSlot, makeWavePlan(api, 92));
  await api.waitForV41SettlementDrainV4();
  f.io.writeRollingBankV4 = origWrite;

  assert.equal(api.getV41SettlementFailureV4(), null, 'Wave must self-heal when user deposits an item mid-wave');
  const depOutcome = await injectedDepositPromise;
  assert.equal(depOutcome?.ok, true, 'Concurrent mid-wave deposit must commit cleanly');
  const finalStash = f.v41.getSession().stash ?? [];
  assert.ok(
    finalStash.some((it) => it.itemUid === concurrentItem.itemUid),
    'Mid-wave deposited item must remain in shared stash after wave self-heal completes',
  );
  assert.ok(finalStash.length >= stashCountBefore + 1);
  assert.equal(f.v41.getSession().claimWatermark, watermarkBefore + 1, 'Self-healed wave must also commit its claimWatermark');
}

async function main() {
  const api = buildTestBundle();
  const { f, depositedItem } = await verifyDepositSurvivesCrossStoreCombatWaves(api);
  await verifyWithdrawToEmptyAndBatchDepositWaves(api, f, depositedItem);
  await verifyConcurrentDepositDuringInFlightWave(api, f);
  console.log('[PASS] test_v43_19_stash_deposit_hotfix: all deposit + online cross-store wave & concurrency checks GREEN');
}

main().catch((err) => {
  console.error('[FAIL] test_v43_19_stash_deposit_hotfix:', err);
  process.exit(1);
});
