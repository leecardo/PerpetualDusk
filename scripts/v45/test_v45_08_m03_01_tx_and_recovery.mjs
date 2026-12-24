import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';
import { sampleInput, liveFor } from '../v42/offline_fixture.mjs';

function compileM0301Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v45-08-'));
  try {
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node', bundle: true, outfile: join(tmp, 'api.cjs'),
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          export { Game } from './src/core-sim/state';
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
          export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
          export * from './src/storage-adapter/v41/crossStoreV42';
          export * from './src/storage-adapter/v41/bundleArchiveCodecV42';
        `,
      },
    });
    return createRequire(import.meta.url)(join(tmp, 'api.cjs'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const api = compileM0301Api();

async function makeDropReadyFixture(domain = 'normal') {
  const f = await pairedRealmFixture(api, { domain });
  const env0 = (await f.cold()).envelope;
  // Advance lootAndForge 6 draws so wave 1 deterministically drops an equipment item.
  let streams = env0.runtime.rng;
  for (let i = 0; i < 6; i++) streams = api.drawUint32V4(streams, 'lootAndForge').streams;
  const seeded = api.sealEnvelopeV41({ ...env0, rev: env0.rev + 1, runtime: { ...env0.runtime, rng: streams } });
  assert.equal((await f.adapter.commitSlotCas(f.coord, seeded, { expectedRev: env0.rev })).status, 'COMMITTED');
  const wpId = api.WAYPOINT_HUNT_ZONES_V42[0].waypointId;
  const plan = api.planSingleWaveSettlementV42(sampleInput(api, wpId, 1, { rollByte: 0 }));
  return { f, plan };
}

async function testWave03AFullStashExact500LostAckReplay() {
  // WAVE-03A: Wave commits item #500 (499 -> 500), publish succeeds, ack is lost, caller retries same transactionId
  // while session now has 500/500 stash -> MUST return idempotentReplay: true, NOT STASH_CAPACITY_FULL!
  const { f, plan } = await makeDropReadyFixture('normal');
  const live = await liveFor(api, f);
  const s0 = live.getSession();
  const rolled = api.applyStashOrCombatIntentV41(s0, {
    kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: 1, areaLevel: 85,
    goldGain: 0, dustGain: 0, shardGain: 0, emberGain: 0, rollEquipmentDrop: true, rollMaterialDrop: false,
  }, 50);
  const tplItem = rolled.next.inventory[0];
  assert.ok(tplItem);

  // Fill bag to 48 and stash to 499 so the next wave's drop lands as stash item #500.
  const envNow = (await f.cold()).envelope;
  const bag48 = Array.from({ length: 48 }, (_, i) => ({ ...tplItem, itemUid: `m03_bag_${i}` }));
  const stash499 = Array.from({ length: 499 }, (_, i) => ({ ...tplItem, itemUid: `m03_st_${i}` }));
  const fullSeed = api.sealEnvelopeV41({ ...envNow, rev: envNow.rev + 1, inventory: bag48, stash: stash499 });
  assert.equal((await f.adapter.commitSlotCas(f.coord, fullSeed, { expectedRev: envNow.rev })).status, 'COMMITTED');
  await live.reloadFromGateway();

  // First commit fills 499 -> 500, but drop both publish response AND transient receipt read so caller sees failure!
  const origApply = f.adapter.applyIntent.bind(f.adapter);
  const origRead = f.adapter.readReceipt.bind(f.adapter);
  let dropOnce = true;
  f.adapter.applyIntent = async (intent, publish, valid) => {
    const r = await origApply(intent, publish, valid);
    if (publish && dropOnce) {
      dropOnce = false;
      throw new Error('SIMULATED_PUBLISH_ACK_LOST');
    }
    return r;
  };
  f.adapter.readReceipt = async (id) => {
    if (!dropOnce) throw new Error('SIMULATED_RECEIPT_READ_OUTAGE');
    return origRead(id);
  };
  await assert.rejects(
    api.commitOnlineWaveCrossStoreV42({ cr: f.cr, v41: live, adapter: f.adapter, plan, runOrBatchId: 'wave03a-500', sequence: 1, valid: () => true }),
    /SIMULATED_RECEIPT_READ_OUTAGE|SIMULATED_PUBLISH_ACK_LOST/,
  );

  // Restore adapter & cold-reload session (which now sees 500/500 full stash!), then retry SAME transactionId.
  f.adapter.applyIntent = origApply;
  f.adapter.readReceipt = origRead;
  await f.restart();
  const coldS1 = await f.cold();
  assert.equal(coldS1.envelope.stash.length, 500, 'published wave must have landed item #500');
  const liveAfter = await liveFor(api, f);
  const replay = await api.commitOnlineWaveCrossStoreV42({
    cr: f.cr, v41: liveAfter, adapter: f.adapter, plan, runOrBatchId: 'wave03a-500', sequence: 1, valid: () => true,
  });
  assert.equal(replay.ok, true, `full-stash same-ID replay must succeed idempotently, got ${JSON.stringify(replay)}`);
  assert.equal(replay.idempotentReplay, true);
  assert.deepEqual(await f.cold(), coldS1);
  assert.deepEqual(await f.cold(), coldS1);
}

async function testWave03BDualOutageAndOrphanPendingRecovery() {
  // Case A: Publish FAILED before writing + readReceipt ALSO failed -> fail-closed S0 -> later same-ID retry commits ONCE to S1.
  {
    const { f, plan } = await makeDropReadyFixture('normal');
    const live = await liveFor(api, f);
    const s0 = await f.cold();
    const origApply = f.adapter.applyIntent.bind(f.adapter);
    const origRead = f.adapter.readReceipt.bind(f.adapter);
    let failPub = true;
    f.adapter.applyIntent = async (intent, publish, valid) => {
      if (publish && failPub) {
        failPub = false;
        throw new Error('PUBLISH_BEFORE_COMMIT_FAIL');
      }
      return origApply(intent, publish, valid);
    };
    f.adapter.readReceipt = async (id) => {
      if (!failPub) throw new Error('RECEIPT_OUTAGE_AFTER_FAIL');
      return origRead(id);
    };
    await assert.rejects(
      api.commitOnlineWaveCrossStoreV42({ cr: f.cr, v41: live, adapter: f.adapter, plan, runOrBatchId: 'wave03b-fail', sequence: 1, valid: () => true }),
      /RECEIPT_OUTAGE_AFTER_FAIL|PUBLISH_BEFORE_COMMIT_FAIL/,
    );
    f.adapter.applyIntent = origApply;
    f.adapter.readReceipt = origRead;
    await f.restart();
    assert.deepEqual(await f.cold(), s0, 'pre-publish failure must keep exact S0 across cold reads');

    const live2 = await liveFor(api, f);
    const recovered = await api.commitOnlineWaveCrossStoreV42({
      cr: f.cr, v41: live2, adapter: f.adapter, plan, runOrBatchId: 'wave03b-fail', sequence: 1, valid: () => true,
    });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.idempotentReplay, false);
    const s1 = await f.cold();
    assert.equal(s1.envelope.claimWatermark, s0.envelope.claimWatermark + 1);
    assert.deepEqual(await f.cold(), s1);

    // Case B: Leave an old orphan pending receipt from an aborted tx, then verify a fresh valid tx + cold reopens succeed cleanly.
    const origApply2 = f.adapter.applyIntent.bind(f.adapter);
    f.adapter.applyIntent = async (intent, publish, valid) => {
      if (publish) throw new Error('ORPHAN_PENDING_CUT');
      return origApply2(intent, publish, valid);
    };
    await assert.rejects(
      api.commitOnlineWaveCrossStoreV42({ cr: f.cr, v41: live2, adapter: f.adapter, plan, runOrBatchId: 'wave03b-orphan', sequence: 2, valid: () => true }),
      /ORPHAN_PENDING_CUT/,
    );
    f.adapter.applyIntent = origApply2;
    assert.deepEqual(await f.cold(), s1, 'orphan pending receipt must remain invisible on cold restore');
    const freshAfterOrphan = await api.commitOnlineWaveCrossStoreV42({
      cr: f.cr, v41: live2, adapter: f.adapter, plan, runOrBatchId: 'wave03b-fresh', sequence: 2, valid: () => true,
    });
    assert.equal(freshAfterOrphan.ok, true);
    const s2 = await f.cold();
    assert.equal(s2.envelope.claimWatermark, s1.envelope.claimWatermark + 1);
    assert.deepEqual(await f.cold(), s2);
  }
}

async function testExpert02AtomicPermadeathCrossStoreSixCuts() {
  // EXPERT-02: Regular-combat expert permadeath must commit host isFallenHardcore + V4.1 expertPermadeathFrozen
  // atomically under ONE cross-store receipt: zero split-brain on prepare/host/publish/ack cuts!
  for (const cut of ['prepare', 'host', 'publish', 'ack']) {
    const f = await pairedRealmFixture(api, { domain: 'expert' });
    const live = await liveFor(api, f);
    const cr = api.ChronicleRuntime;
    Object.assign(cr, {
      initialized: true, slots: f.cr.slots, realms: f.cr.realms, itemsLedger: f.cr.itemsLedger,
      activeSlotId: f.cr.activeSlotId, lastCrc32: f.cr.lastCrc32, activeBufferTag: f.cr.activeBufferTag,
      offlineAck: {}, unclaimedOfflineSeconds: 0,
    });
    cr.getStorageAdapter = () => f.host;
    cr.captureLiveGameIntoActiveSlot = () => {};
    cr.syncDagToLegacyMapNodes = () => {};
    Object.assign(cr.slots[0], {
      heroName: '秘境测试', primaryMastery: 'zealot_penitent', level: 90,
      currentNodeId: 'd1_plains',
      dagNodes: [{ nodeId: 'd0_camp', depth: 0, name: '罗格营地', lvl: 1, type: 'camp' }, { nodeId: 'd1_plains', depth: 1, name: '血腥荒原', lvl: 68, type: 'combat' }],
    });
    const coreSeed = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: cr.activeSlotId };
    const crcSeed = api.crc32HexV4(JSON.stringify(coreSeed));
    f.banks.A = JSON.stringify({ ...coreSeed, bufferTag: 'A', savedAt: 100, checksumCrc32: crcSeed, schemaVersion: 4 });
    cr.lastCrc32 = crcSeed;
    cr.activeBufferTag = 'B';
    cr.v4Session.syncFromShellSlot(cr.slots[0]);
    api.registerActiveV41SessionForHostV4(live);
    api.registerActiveV41StorageAdapterForHostV4(f.adapter);

    const before = await f.cold();
    const origApply = f.adapter.applyIntent.bind(f.adapter);
    const origWrite = f.io.writeRollingBankV4;
    f.adapter.applyIntent = async (intent, publish, valid) => {
      if (cut === (publish ? 'publish' : 'prepare')) throw new Error(`expert_cut:${cut}`);
      const r = await origApply(intent, publish, valid);
      if (publish && cut === 'ack') throw new Error('expert_cut:ack');
      return r;
    };
    f.io.writeRollingBankV4 = async (...args) => {
      if (cut === 'host') return false;
      return origWrite(...args);
    };

    cr.settleDefeat('地狱督瑞尔');
    await api.waitForV41SettlementDrainV4();
    await cr.waitForPendingHostSaves();
    f.adapter.applyIntent = origApply;
    f.io.writeRollingBankV4 = origWrite;

    const mid1 = await f.cold();
    const mid2 = await f.cold();
    assert.deepEqual(mid1, mid2, `${cut}: repeated cold restore must be identical`);
    // Key M03-01 invariant: NEVER split-brain (host dead != V4.1 frozen)! Bundle validation must ALWAYS pass!
    assert.equal(
      Boolean(mid1.host.slots[0].isFallenHardcore),
      Boolean(mid1.envelope.expertPermadeathFrozen),
      `${cut}: split-brain detected! host.isFallenHardcore=${mid1.host.slots[0].isFallenHardcore}, v41.frozen=${mid1.envelope.expertPermadeathFrozen}`,
    );
    const code = api.encodeBundleArchiveV42(api.archiveHostV42(mid1.host), [mid1.envelope]);
    assert.ok(api.decodeBundleArchiveV42(code), `${cut}: bundle validation must never fail`);
    if (cut === 'ack') {
      assert.equal(mid1.host.slots[0].isFallenHardcore, true);
      assert.equal(mid1.envelope.expertPermadeathFrozen, true);
      assert.equal(mid1.envelope.runtime.life, 0);
    } else {
      assert.deepEqual(mid1, before, `${cut}: pre-publish cut must keep both stores at S0`);
    }
  }
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
}

await testWave03AFullStashExact500LostAckReplay();
await testWave03BDualOutageAndOrphanPendingRecovery();
await testExpert02AtomicPermadeathCrossStoreSixCuts();
console.log('PASS M03-01 V45-08: WAVE-03A full-stash 500 replay, WAVE-03B dual-outage & orphan pending recovery, EXPERT-02 atomic 4-cut permadeath');
