import assert from 'node:assert/strict';
import { compileRealmApi, pairedRealmFixture, winRealmWave } from './realm_encounter_fixture.mjs';
const api = compileRealmApi();

// The unbound production facade fails closed, without payment, loot, counters or spawning.
{
  api.bindRealmStageBridgeV42(null);
  const before = JSON.stringify(api.Stage7Runtime);
  assert.equal(await api.Stage7Runtime.openSecretCowLevel(), false);
  assert.equal(await api.Stage7Runtime.openNextMiniUberPortal(), false);
  assert.equal(await api.Stage7Runtime.openUberTristramPortal(), false);
  assert.equal(await api.Stage7Runtime.openWt3PinnacleBoss(), false);
  assert.equal(await api.Stage7Runtime.triggerWorldEventDiabloClone(true), false);
  assert.equal(JSON.stringify(api.Stage7Runtime), before);
}

// M08: entry debit + target lock, no organ until committed victory; three-way tie break.
{
  const f = await pairedRealmFixture(api, { ledger: { organs: { horn: 0, eye: 0, brain: 0 } } });
  for (const [i, organ] of ['horn', 'eye', 'brain'].entries()) {
    const run = `mini-${i}`;
    const opened = await api.openRealmEncounterV42(f.context(run), f.request('mini_uber'));
    assert.equal(opened.state.encounter.targetOrganBoss.organ, organ);
    assert.equal(opened.nextLedger.organs[organ], 0);
    assert.equal(opened.nextLedger.keys.terror, 9 - i);
    assert.equal(opened.state.encounter.checkpoint.combat.enemies.length, 3);
    assert.equal(opened.state.encounter.checkpoint.combat.enemies.filter((e) => e.isBoss).length, 1);
    const replay = await api.openRealmEncounterV42(f.context(run), f.request('mini_uber'));
    assert.equal(replay.idempotentReplay, true);
    const won = await winRealmWave(api, f, run, 1);
    assert.equal(won.nextLedger.organs[organ], 1);
    assert.equal(won.state.encounter, null);
    await api.commitRealmWaveClearV42(f.context(run, 2));
    assert.equal((await f.cold()).ledger.organs[organ], 1);
  }
  console.log('M08 mini-uber locked organ rotation, entry-only debit and idempotent victory OK');
}

// M09: cow payment and exactly 3 x 8, king only final; checkpoint retains injuries and every stream.
{
  const f = await pairedRealmFixture(api);
  const run = 'cow';
  let result = await api.openRealmEncounterV42(f.context(run), f.request('secret_cow'));
  assert.equal(result.nextEnvelope.wallet.gold, 35000);
  assert.deepEqual(result.state.victories, {});
  const cp = api.cloneRealmDataV42(result.state.encounter.checkpoint);
  cp.world.frame += 19;
  cp.world.hero.life -= 11;
  cp.world.hero.mana -= 7;
  cp.world.enemies[0].life -= 20;
  cp.combat.enemies[0].hp -= 20;
  cp.combat.hero.hp -= 11;
  cp.combat.hero.elapsed = 9;
  cp.combat.heroCurses = { amplify: 52 };
  cp.combat.belt = { heal: 1, mana: 0, rejuv: 2 };
  cp.world.rng = api.drawUint32V4(cp.world.rng, 'combatHitAndCrit').streams;
  await api.saveRealmCheckpointV42(f.context(run, 1), cp, 0);
  await f.restart();
  let state = (await f.cold()).state;
  assert.deepEqual(state.encounter.checkpoint, cp);
  const targetWorld = {}, targetCombat = {};
  api.restoreRealmCheckpointV42(state.encounter, targetWorld, targetCombat);
  assert.deepEqual(targetWorld, cp.world);
  assert.deepEqual(targetCombat, cp.combat);
  await assert.rejects(api.saveRealmCheckpointV42(f.context(run, 2), cp, 0), /STALE_REALM_CHECKPOINT/);
  for (let wave = 1; wave <= 3; wave++) {
    state = (await f.cold()).state;
    const enemies = state.encounter.checkpoint.combat.enemies;
    assert.equal(enemies.length, 8);
    assert.equal(enemies.filter((e) => e.spriteKey === 'boss_cow_king').length, wave === 3 ? 1 : 0);
    assert.equal(state.encounter.checkpoint.combat.activeWaveV42.lootContextV42.specialtyBias.baseSocketedWeightMult, 3);
    if (wave === 3) assert.deepEqual(enemies[7].affixIds, ['lightning_enchanted']);
    result = await winRealmWave(api, f, run, 10 + wave * 2);
  }
  assert.equal(result.state.victories.secret_cow, 1);
  assert.equal(result.state.encounter, null);
  assert.equal(result.state.lastTerminal.outcome, 'victory');
  assert.equal(result.state.lastTerminal.runId, run);
  assert.deepEqual(result.state.lastTerminal.returnLocation, (await f.cold()).state.lastTerminal.returnLocation);
  assert.equal(result.nextEnvelope.wallet.worldstoneEmbers, 20);
  console.log('M09 cow 15000 gold, 24 units, final king and full checkpoint restore OK');
}

// M09: both payment paths have exactly one natural T0 and one unique facet; no altar self-farming.
for (const payment of ['sigils', 'embers']) {
  const f = await pairedRealmFixture(api, { ledger: { despairSigils: payment === 'sigils' ? 3 : 0 } });
  const run = `altar-${payment}`;
  const opened = await api.openRealmEncounterV42(f.context(run), f.request('wt3_pinnacle', { requestedPaymentKind: payment }));
  assert.equal(opened.state.encounter.checkpoint.combat.enemies.length, 2);
  await winRealmWave(api, f, run, 1);
  const middle = await f.cold();
  assert.equal(middle.state.encounter.checkpoint.combat.enemies.length, 3);
  assert.equal(middle.state.encounter.checkpoint.combat.enemies.filter((e) => e.isBoss).length, 1);
  const won = await winRealmWave(api, f, run, 3);
  assert.equal(won.nextEnvelope.wallet.worldstoneEmbers, payment === 'sigils' ? 25 : 14);
  const items = [...won.nextEnvelope.inventory, ...(won.nextEnvelope.stash ?? [])];
  assert.ok(items.some((e) => e.isNaturalT0));
  assert.equal(won.nextEnvelope.wallet.jewels.filter((j) => j.rarity === 'unique').length, 1);
  assert.equal(won.nextLedger.despairSigils, 0);
  assert.equal(won.state.victories.wt3_pinnacle, 1);
}
{
  const mechanic = api.reaperMechanicsV42(0, 10000, false);
  const suppressed = api.reaperMechanicsV42(125, 10000, true);
  assert.equal(mechanic.regen, 11.2);
  assert.equal(suppressed.regen, 5.6);
  assert.notDeepEqual(mechanic.resistances, suppressed.resistances);
  assert.equal(mechanic.resistances.filter((r) => r >= 100).length, 2);
  assert.ok(mechanic.percentStrike > 0);
  console.log('M09 altar +5 / net -6, guaranteed rewards, rotating immunity/regen model OK');
}

// M08/M17: one durable first-clear entitlement, later victories while pending, live missing history.
{
  const f = await pairedRealmFixture(api);
  const initial = (await f.cold()).envelope.wallet.worldstoneEmbers;
  const first = await api.openRealmEncounterV42(f.context('uber-first'), f.request('uber_tristram'));
  const mephisto = first.state.encounter.checkpoint.combat.enemies.find((e) => e.spriteKey === 'boss_act3_mephisto');
  assert.equal(mephisto.isUberMephisto, true);
  assert.equal(mephisto.convictionStrip, 80);
  let won = await winRealmWave(api, f, 'uber-first', 1);
  const entitlement = won.state.sunderEntitlement;
  assert.equal(entitlement.status, 'pending');
  assert.equal(won.nextEnvelope.wallet.worldstoneEmbers, initial + 3);
  for (let n = 0; n < 6; n++) {
    const run = `uber-${n}`;
    await api.openRealmEncounterV42(f.context(run), f.request('uber_tristram'));
    won = await winRealmWave(api, f, run, 1);
    assert.deepEqual(won.state.sunderEntitlement, entitlement);
  }
  assert.equal(api.getRealmSunderChoicesV42(won.nextEnvelope).length, 0);
  const claim = await api.claimRealmSunderV42(f.context('claim'), { entitlementId: entitlement.id });
  assert.equal(claim.state.sunderEntitlement.status, 'claimed');
  assert.equal(claim.nextEnvelope.wallet.worldstoneEmbers, initial + 21);
  assert.equal(Boolean(claim.nextEnvelope.wallet.relics.at(-1).isSunderRelic), false);
  const replay = await api.claimRealmSunderV42(f.context('claim'), { entitlementId: entitlement.id });
  assert.equal(replay.idempotentReplay, true);
  await assert.rejects(api.claimRealmSunderV42(f.context('claim-again'), { entitlementId: entitlement.id }), /NO_PENDING/);
  console.log('M08/M17 persistent unique first-clear entitlement, random missing, all-collected skiller OK');
}

// M12: automatic versus force share a durable lock; offline/pending/dead never replace a battlefield.
{
  const f = await pairedRealmFixture(api);
  const contenders = await Promise.allSettled([
    api.openRealmEncounterV42(f.context('auto'), f.request('world_dclone')),
    api.openRealmEncounterV42(f.context('force'), f.request('world_dclone', { forceSummon: true })),
  ]);
  assert.equal(contenders.filter((r) => r.status === 'fulfilled').length, 1);
  const current = await f.cold();
  assert.equal(current.state.encounter.runId, 'auto');
  assert.equal(current.state.encounter.checkpoint.combat.enemies.length, 1);
  await winRealmWave(api, f, 'auto', 1);
  let cold = await f.cold();
  assert.equal(cold.ledger.worldEventPct, 0);
  assert.equal(cold.envelope.wallet.worldstoneEmbers, 23);
  assert.equal(cold.state.victories.world_dclone, 1);
  await api.commitRealmWaveClearV42(f.context('auto', 2));
  assert.equal((await f.cold()).envelope.wallet.worldstoneEmbers, 23);
  const forced = await api.openRealmEncounterV42(f.context('force-after'), f.request('world_dclone', { forceSummon: true }));
  assert.ok(forced.nextEnvelope.wallet.worldstoneEmbers < 23, 'force is never free');
  await api.abandonRealmEncounterV42(f.context('force-after', 1), 'abandon');
  cold = await f.cold();
  assert.equal(cold.state.encounter, null);
  assert.equal(cold.state.victories.world_dclone, 1);
  const fresh = await pairedRealmFixture(api);
  const before = await fresh.cold();
  for (const extra of [{ isOffline: true }, { atSafeWaveBoundary: false }, { hasPendingSettlement: true }]) {
    await assert.rejects(api.openRealmEncounterV42(fresh.context(JSON.stringify(extra)), fresh.request('world_dclone', extra)));
  }
  assert.deepEqual(await fresh.cold(), before);
  console.log('M12 world-event race, single clear/award, paid force, safe-boundary/offline guards OK');
}

// M17: abandon is non-refundable; character identity isolates old entitlements; hardcore death blocks restore writes.
{
  const f = await pairedRealmFixture(api, { domain: 'expert' });
  await api.openRealmEncounterV42(f.context('abandon'), f.request('secret_cow'));
  await api.abandonRealmEncounterV42(f.context('abandon', 1), 'abandon');
  assert.equal((await f.cold()).envelope.wallet.gold, 35000);
  assert.equal((await f.cold()).state.lastTerminal.outcome, 'abandon');
  await api.openRealmEncounterV42(f.context('death'), f.request('secret_cow'));
  const env = (await f.cold()).envelope;
  await f.adapter.freezeExpertPermadeath(f.coord, env.rev);
  await assert.rejects(api.saveRealmCheckpointV42(f.context('death', 1), (await f.cold()).state.encounter.checkpoint, 0), /阵亡/);
  assert.equal(api.readRealmCharacterStateV42(f.cr.realms[f.realmKey], `${f.coord.slotId}:9999`).encounter, null);
  console.log('M17 non-refundable abandon, identity isolation and hardcore terminal precedence OK');
}
console.log('V4.2.0.11 endgame state-machine vectors GREEN (live-driver/UI integration remains .15)');
