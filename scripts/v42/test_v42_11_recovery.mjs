import assert from 'node:assert/strict';
import { compileRealmApi, pairedRealmFixture, killedCheckpoint, winRealmWave } from './realm_encounter_fixture.mjs';
const api = compileRealmApi();

// M11: each business boundary uses real cross-store storage with six independent crash cuts.
for (const phase of ['entry', 'checkpoint', 'killed', 'delivery', 'claim']) {
  for (const cut of ['prepare', 'host', 'corrupt', 'lease', 'publish', 'ack']) {
    const f = await pairedRealmFixture(api);
    const run = `fault-${phase}`;
    let operation;
    let lease = true;
    const ctx = (sequence) => ({ ...f.context(run, sequence), valid: () => lease });
    if (phase === 'entry') {
      const request = f.request('uber_tristram');
      operation = () => api.openRealmEncounterV42(ctx(0), request);
    } else {
      await api.openRealmEncounterV42(ctx(0), f.request('uber_tristram'));
      const e = (await f.cold()).state.encounter;
      const cp = killedCheckpoint(api, e);
      if (phase === 'checkpoint') operation = () => api.saveRealmCheckpointV42(ctx(1), cp, e.checkpointNumber);
      if (phase === 'killed') operation = () => api.prepareRealmWaveClearV42(ctx(1), cp, e.checkpointNumber);
      if (phase === 'delivery' || phase === 'claim') {
        await api.prepareRealmWaveClearV42(ctx(1), cp, e.checkpointNumber);
        if (phase === 'delivery') operation = () => api.commitRealmWaveClearV42(ctx(2));
        else {
          const won = await api.commitRealmWaveClearV42(ctx(2));
          const selection = { entitlementId: won.state.sunderEntitlement.id, chosenElement: 'fire' };
          operation = () => api.claimRealmSunderV42(ctx(3), selection);
        }
      }
    }
    const before = await f.cold();
    const apply = f.adapter.applyIntent.bind(f.adapter);
    const write = f.io.writeRollingBankV4;
    f.adapter.applyIntent = async (intent, publish, valid) => {
      if (cut === (publish ? 'publish' : 'prepare')) throw new Error(`cut:${cut}`);
      const res = await apply(intent, publish, valid);
      if (publish && cut === 'ack') throw new Error('cut:ack');
      return res;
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
    assert.deepEqual(await f.cold(), interrupted, 'repeated cold restore must be stable');
    if (cut !== 'ack') assert.deepEqual(interrupted, before, `${phase}/${cut} must publish neither store`);
    f.adapter.applyIntent = apply;
    f.io.writeRollingBankV4 = write;
    lease = true;
    await f.restart();
    const retried = await operation();
    assert.equal(retried.idempotentReplay, cut === 'ack');
    const after = await f.cold();
    assert.equal((await operation()).idempotentReplay, true);
    assert.deepEqual(await f.cold(), after);
  }
  console.log(`M11 ${phase}: prepare/host/corrupt/lease/publish/lost-ack cuts + cold retry OK`);
}

// M17: full stash cannot prevent kill-fact persistence or reroll frozen T0/facet rewards.
{
  const f = await pairedRealmFixture(api);
  await api.openRealmEncounterV42(f.context('full'), f.request('wt3_pinnacle'));
  await winRealmWave(api, f, 'full', 1);
  const current = await f.cold();
  const e = current.state.encounter;
  const rewardSeed = e.checkpoint.world.rng;
  // Generate legal equipment with the normal resolver, then use distinct UIDs for a capacity fixture.
  const killed = killedCheckpoint(api, e);
  await api.prepareRealmWaveClearV42(f.context('full', 3), killed, e.checkpointNumber);
  const frozen = (await f.cold()).state.encounter.frozenReward;
  assert.ok(frozen.inventory.length > 0);
  const item = frozen.inventory.find((it) => it.isNaturalT0);
  const latest = (await f.cold()).envelope;
  const full = api.sealEnvelopeV41({ ...latest, rev: latest.rev + 1,
    inventory: Array.from({ length: 48 }, (_, i) => ({ ...item, itemUid: `bag_${i}` })),
    stash: Array.from({ length: 500 }, (_, i) => ({ ...item, itemUid: `full_${i}` })) });
  const cas = await f.adapter.commitSlotCas(f.coord, full, { expectedRev: latest.rev });
  assert.equal(cas.status, 'COMMITTED', cas.errorCode);
  const before = await f.cold();
  for (let retry = 0; retry < 2; retry++) {
    await assert.rejects(api.commitRealmWaveClearV42(f.context('full', 4)), /STASH_CAPACITY_FULL/);
    await f.restart();
    assert.deepEqual((await f.cold()).state.encounter.frozenReward, frozen);
    assert.deepEqual((await f.cold()).envelope.runtime.rng, before.envelope.runtime.rng);
  }
  assert.notDeepEqual(frozen.nextRng, rewardSeed);
  const fullEnv = (await f.cold()).envelope;
  const free = api.sealEnvelopeV41({ ...fullEnv, rev: fullEnv.rev + 1, stash: fullEnv.stash.slice(frozen.inventory.length + frozen.stash.length) });
  assert.equal((await f.adapter.commitSlotCas(f.coord, free, { expectedRev: fullEnv.rev })).status, 'COMMITTED');
  const delivered = await api.commitRealmWaveClearV42(f.context('full', 4));
  assert.equal(delivered.nextEnvelope.stash.length, 500);
  assert.ok([...delivered.nextEnvelope.inventory, ...(delivered.nextEnvelope.stash ?? [])].some((it) => it.itemUid === item.itemUid));
  assert.equal(delivered.nextEnvelope.wallet.worldstoneEmbers, 25);
  console.log('M17 full stash retains killed fact, exact rewards/RNG, frees once without duplicate award OK');
}

// M19: deterministic replay, failed preflight consumes nothing, same ID with different payload conflicts.
{
  async function replay() {
    const f = await pairedRealmFixture(api);
    const before = await f.cold();
    await assert.rejects(api.openRealmEncounterV42(f.context('invalid'), f.request('wt3_pinnacle', { requestedPaymentKind: 'embers' })));
    assert.deepEqual(await f.cold(), before);
    await api.openRealmEncounterV42(f.context('repeat'), f.request('secret_cow'));
    await assert.rejects(api.openRealmEncounterV42(f.context('repeat'), f.request('mini_uber')), /载荷冲突/);
    for (let i = 0; i < 3; i++) await winRealmWave(api, f, 'repeat', 1 + i * 2);
    return f.cold();
  }
  assert.deepEqual(await replay(), await replay());
  console.log('M19 deterministic UID/four streams/watermarks/terminal state and failed preflight zero draw OK');
}

// F07: another async task's drain/final-save scope must not authorize a bare CAS.
{
  const f = await pairedRealmFixture(api);
  const gate = new api.TabLeaseWriteGateV41();
  const owner = new api.TabLeaseOwnerScopeV41({ ownerId: 'owner', tabId: 'tab' });
  owner.setPhase('ACTIVE');
  gate.bindOwnerScope(owner);
  const guarded = api.createGuardedV41StorageAdapter(f.adapter, gate);
  const task = owner.registerOperation('registered-drain');
  owner.setPhase('SAVING');
  const env = (await f.cold()).envelope;
  const draft = api.sealEnvelopeV41({ ...env, rev: env.rev + 1 });
  const bare = () => guarded.commitSlotCas(f.coord, draft, { expectedRev: env.rev });
  await owner.runWithinDrainTask(task.taskId, async () => {
    assert.equal((await bare()).status, 'LEASE_CONTENTION', 'ambient drain must not bless unrelated CAS');
  });
  await owner.runWithinFinalSave(async () => {
    assert.equal((await bare()).status, 'LEASE_CONTENTION', 'ambient final-save must not bless unrelated CAS');
  });
  const approved = await owner.runWithinDrainTask(task.taskId, () => guarded.commitSlotCas(f.coord, draft,
    { expectedRev: env.rev, writeContext: { scope: owner, drainTaskId: task.taskId } }));
  assert.equal(approved.status, 'COMMITTED');
  task.complete();
  const finalDraft = api.sealEnvelopeV41({ ...draft, rev: draft.rev + 1 });
  const finalOptions = { expectedRev: draft.rev, writeContext: { scope: owner, isFinalSave: true } };
  assert.equal((await guarded.commitSlotCas(f.coord, finalDraft, finalOptions)).status, 'LEASE_CONTENTION');
  const final = await owner.runWithinFinalSave(() => guarded.commitSlotCas(f.coord, finalDraft, finalOptions));
  assert.equal(final.status, 'COMMITTED');
  owner.revoke();
  await owner.runWithinFinalSave(async () => {
    assert.equal((await guarded.commitSlotCas(f.coord, finalDraft, finalOptions)).status, 'LEASE_CONTENTION');
  });
  console.log('F07 bare CAS denied within concurrent drain/final-save; explicit registered token allowed OK');
}
console.log('V4.2.0.11 recovery vectors GREEN');
