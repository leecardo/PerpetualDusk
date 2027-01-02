import assert from 'node:assert/strict';
import { compileOfflineApi, qualifiedFixture, freezeFixture, runAll, sampleInput, liveFor } from './offline_fixture.mjs';
const api = compileOfflineApi();

for (const phase of ['origin', 'duration', 'wave', 'sample', 'invalidate']) {
  for (const cut of ['prepare', 'host', 'corrupt', 'lease', 'publish', 'ack']) {
    const f = await qualifiedFixture(api);
    let lease = true;
    const ctx = (run, sequence = 0) => ({ ...f.context(run, sequence), valid: () => lease });
    let operation;
    if (phase === 'origin') operation = () => api.commitOfflinePlanV42(ctx('offline'), sampleInput(api, undefined, 4), { seconds: 15 });
    else if (phase === 'duration') {
      await api.commitOfflinePlanV42(ctx('offline'), sampleInput(api, undefined, 4), { seconds: 0 });
      operation = () => api.sealOfflineDurationV42(ctx('offline'), 15);
    }
    else if (phase === 'sample') operation = () => api.commitOfflineQualificationSampleV42(ctx('sample'),
      { ticks: 25, input: sampleInput(api) }, 15);
    else if (phase === 'invalidate') operation = () => api.commitOfflineInvalidationV42(ctx('invalidate'), 'defeat');
    else {
      await freezeFixture(api, f);
      operation = () => api.commitOfflineWaveV42(ctx('offline'));
    }
    // Give the sample fixture a new committed watermark that has not yet been sampled.
    if (phase === 'sample') {
      const env = (await f.cold()).envelope;
      const nextWm = env.claimWatermark + 1;
      assert.equal((await f.adapter.commitSlotCas(f.coord, api.sealEnvelopeV41({ ...env, rev: env.rev + 1, claimWatermark: nextWm }),
        { expectedRev: env.rev })).status, 'COMMITTED');
      operation = () => api.commitOfflineQualificationSampleV42(ctx('sample'), { ticks: 25, input: sampleInput(api) }, nextWm);
    }
    const before = await f.cold();
    const apply = f.adapter.applyIntent.bind(f.adapter);
    const write = f.io.writeRollingBankV4;
    f.adapter.applyIntent = async (intent, publish, valid) => {
      if (cut === (publish ? 'publish' : 'prepare')) throw new Error(`cut:${cut}`);
      const result = await apply(intent, publish, valid);
      if (publish && cut === 'ack') throw new Error('cut:ack');
      return result;
    };
    f.io.writeRollingBankV4 = async (...args) => {
      if (cut === 'host') return false;
      if (cut === 'lease') lease = false;
      if (cut === 'corrupt') { f.banks[args[1]] = '{bad'; return true; }
      return write(...args);
    };
    if (cut === 'ack') await operation();
    else await assert.rejects(operation());
    const interrupted = await f.cold();
    assert.deepEqual(await f.cold(), interrupted);
    if (cut !== 'ack') assert.deepEqual(interrupted, before, `${phase}/${cut}`);
    f.adapter.applyIntent = apply;
    f.io.writeRollingBankV4 = write;
    lease = true;
    await f.restart();
    const result = await operation();
    assert.equal(result.idempotentReplay, cut === 'ack');
    const after = await f.cold();
    assert.equal((await operation()).idempotentReplay, true);
    assert.deepEqual(await f.cold(), after);
  }
  console.log(`M11 offline ${phase}: six crash cuts, cold recovery, repeat recovery and idempotent retry OK`);
}

// Full storage stops before RNG/time/MI consumption, cleaning storage resumes the identical prefix.
{
  const a = await qualifiedFixture(api);
  const b = await qualifiedFixture(api);
  await freezeFixture(api, a);
  await freezeFixture(api, b);
  const ordinary = api.planOfflineWaveV42((await b.cold()).envelope, (await b.cold()).ledger);
  // Pick a real valid item from the online resolver for the capacity fixture.
  const cur = (await b.cold()).envelope;
  const rolled = api.applyStashOrCombatIntentV41(api.sessionFromEnvelopeV41(cur), {
    kind: 'settle_wave_loot_v41', expectedRev: cur.rev, claimId: cur.claimWatermark + 1, areaLevel: 92,
    goldGain: 0, dustGain: 0, shardGain: 0, emberGain: 0, rollEquipmentDrop: true, rollMaterialDrop: false }, 50);
  const item = rolled.next.inventory[0];
  assert.ok(item);
  const full = api.sealEnvelopeV41({ ...cur, rev: cur.rev + 1,
    stash: Array.from({ length: 500 }, (_, i) => ({ ...item, itemUid: `full_${i}` })) });
  assert.equal((await b.adapter.commitSlotCas(b.coord, full, { expectedRev: cur.rev })).status, 'COMMITTED');
  const before = await b.cold();
  await assert.rejects(api.commitOfflineWaveV42(b.context('offline')), /STASH_CAPACITY_FULL/);
  assert.deepEqual(await b.cold(), before);
  const clean = api.sealEnvelopeV41({ ...full, rev: full.rev + 1, stash: [] });
  assert.equal((await b.adapter.commitSlotCas(b.coord, clean, { expectedRev: full.rev })).status, 'COMMITTED');
  const baseline = await runAll(api, a);
  const resumed = await runAll(api, b);
  for (const key of ['wallet', 'inventory', 'lootProgress', 'grail', 'itemSequence', 'offlinePlan']) {
    assert.deepEqual(resumed.envelope[key], baseline.envelope[key], key);
  }
  assert.deepEqual(resumed.envelope.runtime.rng, baseline.envelope.runtime.rng);
  assert.deepEqual(resumed.ledger, baseline.ledger);
  assert.equal(resumed.host.unclaimedOfflineSeconds, 0);
  assert.equal(ordinary.wave.input.waveNumber, 4);
  console.log('M17 full stash retains untouched prefix, resumes without reroll or duplicate XP/time/items OK');
}

// Distinct transaction IDs cannot bypass the persisted cursor; same ID with changed payload is rejected.
{
  const f = await qualifiedFixture(api);
  await freezeFixture(api, f);
  const result = await Promise.allSettled([api.commitOfflineWaveV42(f.context('offline')), api.commitOfflineWaveV42(f.context('offline'))]);
  assert.ok(result.every(r => r.status === 'fulfilled'));
  assert.equal((await f.cold()).envelope.offlinePlan.waves, 1);
  const before = await f.cold();
  await assert.rejects(api.commitOfflinePlanV42(f.context('offline'), sampleInput(api, undefined, 4), { seconds: 16 }), /载荷冲突/);
  assert.deepEqual(await f.cold(), before);
  await assert.rejects(api.commitOfflineWaveV42({ ...f.context('offline', 1), valid: () => false }), /租约/);
  assert.deepEqual(await f.cold(), before);
  const wrong = { ...before.envelope, slotId: 'wrong' };
  assert.throws(() => api.planOfflineWaveV42(wrong, before.ledger), /INVALID_OFFLINE_PLAN/);
  const rngChanged = { ...before.envelope, runtime: { ...before.envelope.runtime, rng: api.createRngStreamsV4(123) } };
  assert.throws(() => api.planOfflineWaveV42(rngChanged, before.ledger), /RNG_PREFIX_CONFLICT/);
  const invalid = api.sealEnvelopeV41({ ...before.envelope, rev: before.envelope.rev + 1,
    offlinePlan: { ...before.envelope.offlinePlan, snapshotV42: { ...before.envelope.offlinePlan.snapshotV42, nextIndex: 99 } } });
  assert.notEqual((await f.adapter.commitSlotCas(f.coord, invalid, { expectedRev: before.envelope.rev })).status, 'COMMITTED');
  assert.deepEqual(await f.cold(), before);
  const completed = await runAll(api, f);
  const watermark = completed.envelope.claimWatermark;
  await assert.rejects(api.commitOfflineQualificationSampleV42(f.context('offline-sample'),
    { ticks: 25, input: sampleInput(api) }, watermark), /UNCOMMITTED_OR_SPECIAL_WAVE/);
  assert.deepEqual(await f.cold(), completed);
  console.log('M19 competing calls, payload conflict, invalid origin/indices, lost lease and RNG drift: zero new draws OK');
}

// Existing ordinary origins remain separate from paid encounters; no online event can spawn offline.
{
  const f = await qualifiedFixture(api, { ledger: { worldEventPct: 99.99 } });
  await freezeFixture(api, f);
  await api.openRealmEncounterV42(f.context('cow'), f.request('secret_cow'));
  const entered = await f.cold();
  const result = await runAll(api, f);
  assert.deepEqual(result.state.encounter, entered.state.encounter);
  assert.equal(result.ledger.worldEventPct, 100);
  assert.equal(result.envelope.wallet.gold - entered.envelope.wallet.gold > 0, true);
  assert.equal(result.state.lastTerminal, undefined);
  const next = await qualifiedFixture(api);
  const noPlan = await next.cold();
  const live = await liveFor(api, next);
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(next.adapter);
  next.cr.getActiveSlot = () => next.cr.slots[0];
  const rejected = await api.settleOfflineSecondsIntoV41DetailedV4(15, next.cr);
  assert.equal(rejected.stopReason, 'qualification_required');
  assert.deepEqual(await next.cold(), noPlan);
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  console.log('M10/M12 paid encounter checkpoint/ticket isolated; event caps at 100%; no implicit waypoint plan OK');
}
// A configured lease hook returning no token is denial, never the permissive no-hook case.
{
  const f = await qualifiedFixture(api);
  await freezeFixture(api, f);
  const live = await liveFor(api, f);
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  const before = await f.cold();
  api.bindShellLeaseHooksV4({ captureWriteValidityCheck: () => null });
  const denied = await api.settleOfflineSecondsIntoV41DetailedV4(15, f.cr);
  assert.equal(denied.stopReason, 'lease_revoked');
  assert.deepEqual(await f.cold(), before);
  api.bindShellLeaseHooksV4(null);
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  console.log('M19 missing captured lease denies the frozen-plan path without publishing changes OK');
}
console.log('V4.2.0.12 recovery vectors GREEN');
