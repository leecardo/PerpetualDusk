import assert from 'node:assert/strict';
import { compileOfflineApi, sampleInput, qualifiedFixture, freezeFixture, runAll, liveFor } from './offline_fixture.mjs';
const api = compileOfflineApi();

// A completed frozen plan is history. It cannot authorize another waypoint or swallow a later expedition.
{
  const f = await qualifiedFixture(api);
  await freezeFixture(api, f);
  await runAll(api, f);
  const live = await liveFor(api, f);
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  f.cr.getActiveSlot = () => f.cr.slots[0];
  f.cr.getCurrentDagNode = () => ({ depth: 1, type: 'normal' });
  const before = live.getSession();
  const rejected = await api.settleOfflineSecondsIntoV41DetailedV4(7200, f.cr);
  assert.equal(rejected.errorCode, 'FROZEN_OFFLINE_PLAN_REQUIRED');
  assert.deepEqual(live.getSession(), before);
  f.cr.getActiveSlot().battleTrackMode = 'expedition';
  const claimed = await api.settleOfflineSecondsIntoV41DetailedV4(7200, f.cr);
  assert.equal(claimed.settledBatches, 6);
  assert.equal(claimed.settledSec, 7200);
  assert.equal(live.getSession().claimWatermark, before.claimWatermark + 6);
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  console.log('M15 completed snapshot cannot block the next expedition or pay an unqualified waypoint');
}

// M10: only committed, distinct, consecutive online waves qualify; progress belongs to source+build.
{
  const f = await qualifiedFixture(api);
  const envNorm = { ...(await f.cold()).envelope, difficulty: 'normal' };
  const fp = api.offlineBuildFingerprintV42(envNorm);
  const slot = {};
  const normSample = (w = 1, extra = {}) => sampleInput(api, undefined, w, { difficulty: 'normal', tormentTier: 0, ...extra });
  const record = (i, extra = {}, online = true) => api.recordCommittedWaypointWaveV42(slot,
    { ticks: (i % 5 + 1) * 25, input: normSample(i % 5 + 1, extra) }, fp, i + 1, online);
  for (let i = 0; i < 14; i++) assert.ok(record(i));
  const key = api.offlineQualificationKeyV42(normSample());
  assert.equal(slot.waypointOfflineQualByKey[key].completedRounds, 2);
  assert.throws(() => api.freezeOfflinePlanV42(envNorm, slot, normSample(), { batchId: 'x', seconds: 15 }), /QUALIFICATION/);
  assert.equal(record(13), false);
  assert.equal(record(14, {}, false), false);
  assert.ok(record(14));
  assert.equal(slot.waypointOfflineQualByKey[key].status, 'unlocked');
  const upgraded = { ...envNorm, build: { ...envNorm.build, level: 91 }, inventory: [{ fake: true }] };
  assert.equal(api.offlineBuildFingerprintV42(upgraded), fp);
  const changed = { ...envNorm, build: { ...envNorm.build, branchChoice: 'L' } };
  const changedFp = api.offlineBuildFingerprintV42(changed);
  assert.notEqual(changedFp, fp);
  assert.equal(api.getOfflineQualificationV42(slot, normSample(), changedFp).status, 'reverify_build_changed');
  for (let i = 0; i < 4; i++) api.recordCommittedWaypointWaveV42(slot,
    { ticks: 25, input: normSample(i + 1) }, changedFp, 16 + i);
  assert.equal(slot.waypointOfflineQualByKey[key].status, 'reverify_build_changed');
  assert.equal(slot.waypointOfflineQualByKey[key].reverifyCompletedWaves, 4);
  api.recordCommittedWaypointWaveV42(slot, { ticks: 25, input: normSample(5) }, changedFp, 20);
  assert.equal(slot.waypointOfflineQualByKey[key].status, 'unlocked');
  api.invalidateOfflineQualificationV42(slot, 'defeat');
  assert.equal(slot.waypointOfflineQualByKey[key].status, 'reverify_defeat');
  assert.equal(slot.waypointOfflineQualByKey[key].completedRounds, 3);
  const fresh = {};
  for (let i = 0; i < 10; i++) api.recordCommittedWaypointWaveV42(fresh,
    { ticks: 25, input: normSample(i % 5 + 1) }, fp, i + 1);
  api.invalidateOfflineQualificationV42(fresh, 'retreat');
  assert.equal(fresh.waypointOfflineQualByKey[key].completedRounds, 0);
  assert.equal(api.recordCommittedWaypointWaveV42(fresh,
    { ticks: 25, input: { ...normSample(), sourceKind: 'realm' } }, fp, 11), false);
  const env = (await f.cold()).envelope;
  assert.throws(() => api.freezeOfflinePlanV42(env, f.cr.slots[0], sampleInput(api),
    { batchId: 'special', seconds: 15, specialEncounterActive: true }), /SOURCE_UNAVAILABLE/);
  console.log('M10 14/15 waves, duplicates/offline/realm exclusion, normal upgrade, changed-build 4/5 reverify and defeat OK');
}

// M15: exact 4→5→1→2→3, durations and one final wave; all rewards use the online kernel.
{
  const f = await qualifiedFixture(api);
  await freezeFixture(api, f);
  let cold = await f.cold();
  let env = cold.envelope;
  let ledger = cold.ledger;
  let expected = api.sessionFromEnvelopeV41(env);
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const s = env.offlinePlan.snapshotV42;
    const t = s.templates[s.nextIndex];
    seen.push(t.waveNumber);
    const draw = api.drawUint32V4(expected.runtime.rng, 'lootAndForge');
    const wave = api.planSingleWaveSettlementV42({ ...t, heroLevel: s.heroLevel, rollByte: draw.value % 100 });
    const intent = api.buildSingleWaveLootIntentV42({ areaLevel: t.dropLevel, isBoss: t.isBossWave,
      playersCount: t.playersCount, rollByte: draw.value % 100, expectedRev: expected.rev,
      claimId: expected.claimWatermark + 1, lootContextV42: wave.lootContextV42,
      guaranteedFixedEmbers: wave.emberSettlement.guaranteedEmber });
    const result = api.applyStashOrCombatIntentV41({ ...expected, runtime: { ...expected.runtime, rng: draw.streams } }, intent, s.magicFind);
    assert.ok(result.next, result.errorCode);
    const material = api.resolvePlannedWaveHostMaterialsV42(wave, ledger, result.next.runtime.rng);
    expected = { ...result.next, runtime: { ...result.next.runtime, rng: material.nextStreams } };
    ledger = material.nextLedger;
    await api.commitOfflineWaveV42(f.context('offline', i));
    env = (await f.cold()).envelope;
    for (const key of ['wallet', 'inventory', 'stash', 'lootProgress', 'grail', 'itemSequence', 'claimWatermark']) {
      assert.deepEqual(env[key], expected[key] === undefined ? undefined : JSON.parse(JSON.stringify(expected[key])), `online/offline ${key} wave ${t.waveNumber}`);
    }
    assert.deepEqual(env.runtime.rng, expected.runtime.rng);
    assert.deepEqual((await f.cold()).ledger, ledger);
  }
  assert.deepEqual(seen, [4, 5, 1, 2, 3]);
  assert.equal(env.offlinePlan.waves, 5);
  assert.equal(env.offlinePlan.snapshotV42.consumedTicks, 375);
  assert.equal(env.offlinePlan.elapsed, 15);
  assert.equal(env.offlinePlan.done, 1);
  assert.equal(f.cr.unclaimedOfflineSeconds, 0);
  assert.equal(env.offlinePlan.snapshotV42.nextIndex, 3);
  console.log('M15 frozen 4→5→1→2→3 and per-wave wallet/items/MI/host materials/four-stream online parity OK');
}

// Snapshot is immune to current map, WT, build and level changes, but still delivers into current storage.
{
  const baseline = await qualifiedFixture(api);
  const changed = await qualifiedFixture(api);
  await freezeFixture(api, baseline);
  await freezeFixture(api, changed);
  const cur = (await changed.cold()).envelope;
  const edited = api.sealEnvelopeV41({ ...cur, rev: cur.rev + 1, difficulty: 'normal',
    build: { ...cur.build, level: 99, branchChoice: 'L' } });
  assert.equal((await changed.adapter.commitSlotCas(changed.coord, edited, { expectedRev: cur.rev })).status, 'COMMITTED');
  changed.cr.slots[0].activeWaypointId = 'somewhere_else';
  changed.cr.slots[0].hellTormentTier = 0;
  const a = await runAll(api, baseline);
  const b = await runAll(api, changed);
  for (const key of ['wallet', 'inventory', 'lootProgress', 'grail', 'itemSequence', 'offlinePlan']) assert.deepEqual(a.envelope[key], b.envelope[key], key);
  assert.deepEqual(a.envelope.runtime.rng, b.envelope.runtime.rng);
  assert.equal(b.envelope.difficulty, 'normal');
  assert.equal(b.envelope.build.level, 99);
  const f = await qualifiedFixture(api);
  await freezeFixture(api, f);
  const live = await liveFor(api, f);
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  f.cr.getUnclaimedOfflineSeconds = () => f.cr.unclaimedOfflineSeconds;
  f.cr.getActiveSlot = () => f.cr.slots[0];
  const receipt = await api.settleOfflineSecondsIntoV41DetailedV4(15, f.cr);
  assert.ok(receipt.ok, receipt.errorCode);
  assert.equal(receipt.settledBatches, 5);
  assert.equal(receipt.settledSec, 15);
  assert.equal(f.cr.unclaimedOfflineSeconds, 0);
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  console.log('M15 changed present selection/loadout cannot rewrite origin; real coordinator resumes frozen plan OK');
}
// A bounded claim yields at the exact persisted prefix; a second click finishes identically.
{
  const baseline = await qualifiedFixture(api, { seconds: 405 });
  const split = await qualifiedFixture(api, { seconds: 405 });
  await freezeFixture(api, baseline, { seconds: 405 });
  await freezeFixture(api, split, { seconds: 405 });
  const expected = await runAll(api, baseline);
  const live = await liveFor(api, split);
  const first = await api.resumeOfflineClaimV42(split.cr, live, split.adapter, () => true);
  assert.equal(first.stopReason, 'batch_limit');
  assert.equal(first.settledBatches, 128);
  await split.restart();
  const coldLive = await liveFor(api, split);
  const second = await api.resumeOfflineClaimV42(split.cr, coldLive, split.adapter, () => true);
  assert.equal(second.stopReason, 'completed');
  const actual = await split.cold();
  for (const key of ['wallet', 'inventory', 'lootProgress', 'grail', 'itemSequence', 'offlinePlan']) {
    assert.deepEqual(actual.envelope[key], expected.envelope[key], key);
  }
  assert.deepEqual(actual.envelope.runtime.rng, expected.envelope.runtime.rng);
  assert.deepEqual(actual.ledger, expected.ledger);
  assert.equal(actual.host.unclaimedOfflineSeconds, 0);
  console.log('M15 128-wave bounded claim, cold continuation and one-shot parity OK');
}
// M10/M15: online kernel parity across difficulty/WT/level gates, including XP efficiency after leveling.
{
  for (const difficulty of ['normal', 'nightmare', 'hell']) {
    for (const tier of difficulty === 'hell' ? [0, 1, 2, 3] : [0]) {
      for (const alvl of [20, 44, 45, 79, 80, 84, 85, 90, 99]) {
        const f = await qualifiedFixture(api);
        const current = (await f.cold()).envelope;
        const input = sampleInput(api, undefined, 5, { difficulty, tormentTier: tier,
          zoneLevel: alvl, dropLevel: alvl, heroLevel: 10 });
        const slot = { level: 10, xp: 1000000, waveSample: { difficulty, area: alvl, zone: alvl,
          boss: input.isBossWave, players: 1, ticks: 25, waves: 1 } };
        const env = { ...current, difficulty, build: { ...current.build, level: 10 } };
        // Campaign keeps its original measured single-wave sample rather than inventing waypoint unlocks.
        const campaign = { ...input, sourceKind: 'expedition', waypointId: undefined };
        const plan = api.freezeOfflinePlanV42(env, slot, campaign, { batchId: 'gate', seconds: 2 });
        const first = api.planOfflineWaveV42({ ...env, offlinePlan: plan }, api.normalizePandemoniumLedgerV42({}));
        assert.equal(first.wave.xpGain, api.planSingleWaveSettlementV42({ ...campaign, heroLevel: 10 }).xpGain);
        const second = api.planOfflineWaveV42(first.envelope, first.ledger);
        const level = first.envelope.offlinePlan.snapshotV42.heroLevel;
        assert.equal(second.wave.xpGain, api.planSingleWaveSettlementV42({ ...campaign, heroLevel: level }).xpGain);
        assert.equal(first.ledger.despairSigils, 0, 'expedition never produces sigils');
        assert.equal(first.wave.lootContextV42.namedMiCatalogIds, undefined, 'expedition never borrows named targets');
      }
    }
  }
  const f = await qualifiedFixture(api);
  const before = await f.cold();
  const pending = await api.commitOfflinePlanV42(f.context('departure'), sampleInput(api, undefined, 4), { seconds: 0 });
  assert.equal(pending.nextEnvelope.offlinePlan.snapshotV42.durationPending, true);
  assert.throws(() => api.planOfflineWaveV42(pending.nextEnvelope, before.ledger), /DURATION_NOT_SEALED/);
  await api.sealOfflineDurationV42(f.context('departure'), 15);
  const sealed = await f.cold();
  assert.equal(sealed.envelope.offlinePlan.snapshotV42.durationPending, false);
  assert.deepEqual(sealed.envelope.runtime.rng, before.envelope.runtime.rng);
  const short = await qualifiedFixture(api);
  await api.commitOfflinePlanV42(short.context('short'), sampleInput(api), { seconds: 1 });
  const live = await liveFor(api, short);
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(short.adapter);
  short.cr.getActiveSlot = () => short.cr.slots[0];
  const receipt = await api.settleOfflineSecondsIntoV41DetailedV4(1, short.cr);
  assert.equal(receipt.ok, true);
  assert.equal(receipt.settledBatches, 1);
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  console.log('M10/M15 normal/NM/Hell WT0..3 level gates, current-level XP efficiency, departure then seal duration OK');
}

// Each catalog source and difficulty/WT gate is exercised against the very same online settlement primitive.
for (const wp of api.WAYPOINT_HUNT_ZONES_V42) {
  const f = await qualifiedFixture(api, { waypointId: wp.waypointId });
  await freezeFixture(api, f, { waypointId: wp.waypointId });
  const result = await runAll(api, f);
  assert.equal(result.envelope.offlinePlan.waves, 5);
  assert.ok(result.ledger.worldEventPct <= 100);
  assert.equal(result.state.encounter, null);
}
console.log('M10 catalog 20 sources complete without special battles or auto-payment');
console.log('V4.2.0.12 offline kernel GREEN (departure/live-driver integration remains .15)');
