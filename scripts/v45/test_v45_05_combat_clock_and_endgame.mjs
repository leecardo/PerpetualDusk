import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { qualifiedFixture, sampleInput, liveFor } from '../v42/offline_fixture.mjs';
import { pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';

function compileM0203Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v45-05-'));
  try {
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node', bundle: true, outfile: join(tmp, 'api.cjs'),
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          export { Game } from './src/core-sim/state';
          export * from './src/core-sim/v4/compiler/buildCompiler';
          export * from './src/core-sim/v4/runtime/battleWorld';
          export * from './src/core-sim/v4/runtime/frameStepper';
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
          export * from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4';
          export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4';
          export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
          export * from './src/core-sim/v4/hostSession/offlineTransactionV42';
          export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
          export * from './src/core-sim/v4/hostSession/offlinePlanV42';
          export * from './src/core-sim/v4/hostSession/offlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
          export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
          export * from './src/core-sim/v4/hostSession/realmLiveRuntimeV42';
          export * from './src/core-sim/v4/hostSession/liveSessionTelemetryHostV44';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
          export * from './src/storage-adapter/v41/bundleArchiveCodecV42';
        `,
      },
    });
    return createRequire(import.meta.url)(join(tmp, 'api.cjs'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const api = compileM0203Api();

function testDeterministicReplayWithoutDomOrClock() {
  const buildSpec = {
    level: 75, normalMilestonesCleared: 15, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
    primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 30, vit: 80, ene: 20 }, activeSlotReplacements: [],
  };
  function runOnce() {
    const plan = api.compileBuildV4({ build: buildSpec });
    const world = api.createInitialBattleWorldV4({
      build: buildSpec,
      rng: api.createRngStreamsV4(4208),
      enemies: [
        { id: 'e1', x: 6, y: 0, life: 4500, maxLife: 4500, isEliteOrBoss: true, resistances: [10, 20, 10, 10, 10, 0], ailments: [] },
        { id: 'e2', x: 8, y: 2, life: 3200, maxLife: 3200, isEliteOrBoss: false, resistances: [0, 40, 0, 0, 0, 0], ailments: [] },
      ],
    });
    let lastTelemetry = null;
    for (let f = 0; f < 200; f++) {
      const out = api.stepFrameV4(world, { choose: () => ({ slot: f % 5 === 0 ? 'Q' : 'P' }) });
      lastTelemetry = out.telemetry;
    }
    const sess = api.createFreshPioneerSessionV41({
      accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: '确定性重放',
      build: buildSpec, seed: 4208, createdLogicalMs: 8800,
    });
    const roll = api.drawUint32V4(world.rng, 'lootAndForge');
    const wavePlan = api.planSingleWaveSettlementV42(sampleInput(api, undefined, 5, { rollByte: roll.value % 100 }));
    const lootIntent = api.buildSingleWaveLootIntentV42({
      areaLevel: 85, isBoss: true, playersCount: 1, rollByte: roll.value % 100,
      expectedRev: sess.rev, claimId: 1, lootContextV42: wavePlan.lootContextV42, guaranteedFixedEmbers: 1,
    });
    const lootRes = api.applyStashOrCombatIntentV41({ ...sess, runtime: { ...sess.runtime, rng: roll.streams } }, lootIntent, 120);
    assert.ok(lootRes.next);
    return {
      frame: world.frame, lastTelemetry, compiledHash: plan.compiledSha256,
      heroLife: world.hero.life, heroMana: world.hero.mana,
      enemies: world.enemies.map((e) => ({ id: e.id, life: e.life })),
      rng: lootRes.next.runtime.rng,
      wallet: lootRes.next.wallet,
      invUids: lootRes.next.inventory.map((i) => ({ uid: i.itemUid, base: i.baseId, q: i.quality })),
    };
  }
  const runA = runOnce();
  const runB = runOnce();
  assert.deepEqual(runA, runB, 'zero-DOM zero-clock replay must be bit-identical');
  assert.equal(runA.frame, 200);
}

function testClockAccumulatorBoundsAndPauseReset() {
  let steps = 0;
  const origChronicle = api.ChronicleRuntime;
  api.bindStageFacadeHostBridgeV4({ getChronicle: () => origChronicle, stepTick: () => { steps += 1; }, spawnWave: () => {} });
  const s8 = api.Stage8Runtime;
  api.Game.paused = false;

  // 1x speed (40ms/step): 120ms -> exactly 3 steps
  api.Game.speedMult = 1;
  s8._vsyncLastMs = 1000;
  s8._vsyncAccumMs = 0;
  steps = 0;
  s8.stepFromVsync(1120);
  assert.equal(steps, 3);

  // 2x speed (20ms/step): 100ms -> exactly 5 steps
  api.Game.speedMult = 2;
  s8._vsyncLastMs = 2000;
  s8._vsyncAccumMs = 0;
  steps = 0;
  s8.stepFromVsync(2100);
  assert.equal(steps, 5);

  // 5x speed (8ms/step): huge 5000ms gap clamped to 200ms and capped at 5 steps, excess remainder discarded
  api.Game.speedMult = 5;
  s8._vsyncLastMs = 3000;
  s8._vsyncAccumMs = 0;
  steps = 0;
  const alpha = s8.stepFromVsync(8000);
  assert.equal(steps, 5);
  assert.equal(s8._vsyncAccumMs, 0);
  assert.equal(alpha, 0);

  // Pause clears remainder and advances 0 steps; resuming later does not replay paused gap
  api.Game.speedMult = 1;
  s8._vsyncLastMs = 9000;
  s8._vsyncAccumMs = 30;
  api.Game.paused = true;
  steps = 0;
  assert.equal(s8.stepFromVsync(15000), 0);
  assert.equal(steps, 0);
  assert.equal(s8._vsyncAccumMs, 0);
  api.Game.paused = false;
  s8.stepFromVsync(15040);
  assert.equal(steps, 1);
}

async function testOnlineOfflineNonOverlapPauseAndIdempotentResume() {
  const f = await qualifiedFixture(api, { seconds: 0 });
  const envSeed = (await f.cold()).envelope;
  const wpId = api.WAYPOINT_HUNT_ZONES_V42[0].waypointId;
  const cr = f.cr;
  cr.initialized = true;
  cr.hasActiveCharacter = () => true;
  cr.getActiveSlot = () => cr.slots[0];
  cr.getActiveRealmObj = () => cr.realms[f.realmKey];
  cr.getCurrentDagNode = () => ({ isDirectWaypoint: true, waypointId: wpId, type: 'waypoint', name: '地穴', lvl: 85 });
  cr.getUnclaimedOfflineSeconds = () => cr.unclaimedOfflineSeconds ?? 0;
  cr.projectPandemoniumLedger = () => {};
  Object.assign(cr.slots[0], { activeWaypointId: wpId, waypointWaveNumber: 1, waypointCycleIndex: 4, waypointOfflineQualByKey: undefined, offlineSampleWatermarkV42: 0 });
  const { zoneLvl, dropLvl, isTz } = api.resolveEffectiveZoneAndDropLevelsV4(cr, cr.slots[0], cr.getCurrentDagNode());
  const live = await liveFor(api, f);
  cr.v4Session = { getLiveWorld: () => ({ rng: { ...live.getSession().runtime.rng } }), advanceLiveLevel() {}, refreshShellBuild() {} };
  api.bindRealmLiveRuntimeV42(cr);
  api.bindOfflineLiveRuntimeV42(cr);
  api.bindOfflineClaimHostBridgeV4({ getChronicle: () => cr, getStage8: () => null });
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  const liveFp = api.offlineBuildFingerprintV42(envSeed, api.liveMercenaryIdentityV42());
  for (let i = 0; i < 15; i++) {
    api.recordCommittedWaypointWaveV42(
      cr.slots[0],
      { ticks: (i % 5 + 1) * 25, input: sampleInput(api, wpId, i % 5 + 1, { zoneLevel: zoneLvl, dropLevel: dropLvl, isTz }) },
      liveFp, i + 1,
    );
  }
  const coreFp = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: cr.activeSlotId };
  const hashFp = api.crc32HexV4(JSON.stringify(coreFp));
  f.banks.A = JSON.stringify({ ...coreFp, bufferTag: 'A', savedAt: 101, checksumCrc32: hashFp, schemaVersion: 4, unclaimedOfflineSeconds: 0 });
  Object.assign(cr, { lastCrc32: hashFp, activeBufferTag: 'B', unclaimedOfflineSeconds: 0 });
  api.Game.combat.hero.hp = 500;
  api.Game.combat.enemies = [];

  const before = await f.cold();
  // 1. Paused state must not freeze an offline interval.
  api.Game.paused = true;
  await api.beginLiveOfflineV42(1_000_000);
  assert.equal(api.offlineRuntimeBlockedV42(), false);
  assert.equal((await f.cold()).envelope.offlinePlan, undefined);

  // 2. Unpaused departure freezes origin & blocks live online combat so frames and offline never overlap.
  api.Game.paused = false;
  await api.beginLiveOfflineV42(1_000_000);
  assert.equal(api.offlineRuntimeBlockedV42(), true);
  const frozen = await f.cold();
  assert.equal(frozen.envelope.offlinePlan?.snapshotV42?.durationPending, true);
  assert.equal(frozen.host.slots[0].offlineDepartureV42?.atMs, 1_000_000);

  // 3. Resume seals 30s (750 ticks), settles without overlap, and unblocks online combat.
  await api.resumeLiveOfflineV42(1_030_000);
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.offlineRuntimeBlockedV42(), false);
  const afterOff = await f.cold();
  const plan = afterOff.envelope.offlinePlan;
  assert.equal(plan.done, 1);
  assert.equal(plan.seconds, 30);
  assert.equal(plan.elapsed, 30);
  assert.ok(plan.waves >= 1);
  assert.ok(plan.snapshotV42.consumedTicks <= 30 * 25);
  assert.equal(afterOff.envelope.claimWatermark, before.envelope.claimWatermark + plan.waves);
  assert.equal(afterOff.host.unclaimedOfflineSeconds, 0);
  assert.deepEqual(afterOff.envelope.runtime.rng, plan.snapshotV42.nextRng);

  // 4. Duplicate resume & duplicate manual claim must be strict no-ops.
  await api.resumeLiveOfflineV42(1_035_000);
  const dupClaim = await api.claimRealOfflineRewardsUnifiedV4({ chronicle: cr, source: 'manual' });
  assert.equal(dupClaim.ok, false);
  assert.equal(dupClaim.stopReason, 'nothing_to_claim');
  assert.equal(dupClaim.settledBatches, 0);
  assert.deepEqual(await f.cold(), afterOff);

  // 5. Next online wave chains directly from post-offline RNG & watermark with zero overlap.
  const nextWave = await api.commitOnlineWaveCrossStoreV42({
    cr, v41: live, adapter: f.adapter, valid: () => true,
    plan: api.planSingleWaveSettlementV42(sampleInput(api, wpId, 1, { zoneLevel: zoneLvl, dropLevel: dropLvl, isTz, rollByte: 7 })),
    runOrBatchId: 'post-offline-online-1', sequence: 1,
  });
  assert.equal(nextWave.ok, true);
  const afterNext = await f.cold();
  assert.equal(afterNext.envelope.claimWatermark, afterOff.envelope.claimWatermark + 1);
  assert.deepEqual(await f.cold(), afterNext);

  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
}

async function setupDefeatFixture(domain) {
  const f = await pairedRealmFixture(api, { domain });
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
  const slot = cr.slots[0];
  Object.assign(slot, {
    heroName: '秘境测试', primaryMastery: 'zealot_penitent', level: 90,
    battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_pit', currentNodeId: 'd1_plains',
    dagNodes: [{ nodeId: 'd0_camp', depth: 0, name: '罗格营地', lvl: 1, type: 'camp' }, { nodeId: 'd1_plains', depth: 1, name: '血腥荒原', lvl: 68, type: 'combat' }],
  });
  const coreSeed = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: cr.activeSlotId };
  const crcSeed = api.crc32HexV4(JSON.stringify(coreSeed));
  f.banks.A = JSON.stringify({ ...coreSeed, bufferTag: 'A', savedAt: 100, checksumCrc32: crcSeed, schemaVersion: 4 });
  cr.lastCrc32 = crcSeed;
  cr.activeBufferTag = 'B';
  cr.v4Session.syncFromShellSlot(slot);
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  api.clearAllDefeatPostMortemsForTestV44();
  api.Game.paused = false;
  api.Game.combat.tick = 120;
  api.Game.combat.hero.maxHp = 1000;
  api.Game.combat.hero.hp = 1000;
  api.Game.combat.hero.maxMana = 300;
  api.Game.combat.hero.mana = 300;
  return { f, live, cr, slot };
}

async function testNormalDefeatRetryAndExpertPermadeathArchive() {
  // 1. Normal defeat: fatal vs 10s window contributor affix separation, camp return, retry allowed, still writable.
  {
    const { f, cr, slot } = await setupDefeatFixture('normal');
    api.recordCombatHeroHitAndLethalHostV44(api.Game.combat, 1000, 650, 'cold', '迅捷魔仆', undefined, ['extra_fast', 'mana_burn']);
    api.Game.combat.tick = 145;
    const killer = { name: '电弧督瑞尔', attackElement: 'light', affixIds: ['lightning_enchanted', 'conviction_aura'] };
    api.recordCombatHeroHitAndLethalHostV44(api.Game.combat, 650, 0, 'light', killer.name, killer, killer.affixIds);
    cr.settleDefeat(killer.name, killer);
    await cr.waitForPendingHostSaves();
    await api.waitForV41SettlementDrainV4();

    const rep = api.getLastDefeatPostMortemHostV44(cr);
    assert.ok(rep && rep.domain === 'normal' && rep.allowRetrySameNode === true);
    assert.equal(rep.originRetryTarget?.waypointId, 'wp_a1_pit');
    assert.ok(rep.fatalAffixLabelsZh.length >= 1 && rep.windowContributorAffixLabelsZh.length >= 1);
    assert.ok(rep.fatalAffixLabelsZh.every((x) => !rep.windowContributorAffixLabelsZh.includes(x)), JSON.stringify(rep));
    assert.equal(Boolean(slot.isFallenHardcore), false);
    assert.equal(slot.currentNodeId, 'd0_camp');
    const coldN = await f.cold();
    assert.equal(coldN.envelope.expertPermadeathFrozen, false);
  }

  // 2. Expert defeat: permanent archive freezes BOTH host & V4.1, blocks CAS/tx/combat, passes whole-bundle validation.
  {
    const { f, cr, slot } = await setupDefeatFixture('expert');
    api.recordCombatHeroHitAndLethalHostV44(api.Game.combat, 1000, 500, 'fire', '火墙魔仆', undefined, ['fire_enchanted']);
    api.Game.combat.tick = 160;
    const killer = { name: '地狱督瑞尔', attackElement: 'cold', affixIds: ['cold_enchanted', 'extra_strong'] };
    api.recordCombatHeroHitAndLethalHostV44(api.Game.combat, 500, 0, 'cold', killer.name, killer, killer.affixIds);
    cr.settleDefeat(killer.name, killer);
    await cr.waitForPendingHostSaves();
    await api.waitForV41SettlementDrainV4();

    const rep = api.getLastDefeatPostMortemHostV44(cr);
    assert.ok(rep && rep.domain === 'expert' && rep.allowRetrySameNode === false);
    assert.ok(rep.fatalAffixLabelsZh.length >= 1 && rep.windowContributorAffixLabelsZh.length >= 1);
    assert.ok(rep.fatalAffixLabelsZh.every((x) => !rep.windowContributorAffixLabelsZh.includes(x)));
    assert.equal(api.Game.paused, true);

    const cold1 = await f.cold();
    const cold2 = await f.cold();
    assert.deepEqual(cold1, cold2);
    assert.equal(cold1.host.slots[0].isFallenHardcore, true);
    assert.ok(cold1.host.slots[0].epitaph?.includes('地狱督瑞尔'));
    assert.equal(cold1.envelope.expertPermadeathFrozen, true, 'V4.1 envelope must be frozen on expert permadeath');
    assert.equal(cold1.envelope.runtime.life, 0, 'V4.1 runtime.life must be 0 on expert permadeath');

    // CAS write & cross-store craft must be blocked permanently.
    const casBlocked = await f.adapter.commitSlotCas(
      f.coord, api.toEnvelopeDraftV41(api.sessionFromEnvelopeV41(cold1.envelope), cold1.envelope.rev + 1), { expectedRev: cold1.envelope.rev },
    );
    assert.equal(casBlocked.status, 'EXPERT_PERMADEATH_FROZEN');
    await assert.rejects(
      api.commitSingleKeyCraftV42({ cr, adapter: f.adapter, coord: f.coord, keyId: 'terror', runOrBatchId: 'hc-dead-tx', sequence: 1, valid: () => true }),
      /已阵亡角色禁止执行资产事务/,
    );
    // Whole-save bundle archive codec must accept the fallen expert pair without host/V4.1 mismatch.
    const bundleCode = api.encodeBundleArchiveV42(api.archiveHostV42(cold1.host), [cold1.envelope]);
    const decoded = api.decodeBundleArchiveV42(bundleCode);
    assert.equal(decoded.envelopes[0].expertPermadeathFrozen, true);

    // Combat stepper must refuse to advance a fallen expert hero.
    const tickBefore = api.Game.combat.tick;
    api.Game.paused = false;
    api.stepLiveCombatTickV4(cr, cr.v4Session);
    assert.equal(api.Game.combat.tick, tickBefore);
  }
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
}

testDeterministicReplayWithoutDomOrClock();
testClockAccumulatorBoundsAndPauseReset();
await testOnlineOfflineNonOverlapPauseAndIdempotentResume();
await testNormalDefeatRetryAndExpertPermadeathArchive();
console.log('PASS M02-03 V45-05: deterministic replay, clock accumulator, non-overlapping offline, normal retry & expert permadeath archive');
