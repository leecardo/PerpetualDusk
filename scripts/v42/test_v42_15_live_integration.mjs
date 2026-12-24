import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pairedRealmFixture } from './realm_encounter_fixture.mjs';
import { makeEquipment } from './equipmentFixFixtures.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-15-'));
try {
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({ platform: 'node', bundle: true, outfile: join(tmp, 'api.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: { resolveDir: process.cwd(), contents: `
      export { Stage7Runtime } from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4';
      export * from './src/core-sim/v4/hostSession/realmLiveRuntimeV42';
      export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
      export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
      export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
      export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
      export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
      export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
      export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
      export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
      export * from './src/core-sim/v4/itemization/intentPlannerV41';
      export * from './src/core-sim/v4/itemization/basesArmorJewelryV41';
      export * from './src/core-sim/v4/itemization/sessionV41';
      export * from './src/core-sim/v4/foundation/rng';
      export * from './src/core-sim/state';
      export * from './src/storage-adapter';
      export * from './src/storage-adapter/v41/casProtocolV41';
      export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
      export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
      export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
      export * from './src/ui-shell/controllers/endgameLivePortV42';
    ` } });
  const api = createRequire(import.meta.url)(join(tmp, 'api.cjs'));
  const f = await pairedRealmFixture(api);
  const loaded = await f.cold();
  const live = new api.V41LiveSession({ initialSession: api.sessionFromEnvelopeV41(loaded.envelope), catalog: api.FORMAL_CATALOG_V41,
    gateway: { adapterKind: 'indexeddb', loadEnvelope: (accountId, domain, slotId) => f.adapter.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) => f.adapter.commitSlotCas(f.coord, draft, { expectedRev }) } });
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  const cr = api.ChronicleRuntime;
  Object.assign(cr, f.cr, { initialized: true, hasActiveCharacter: () => true,
    getActiveSlot: () => cr.slots.find(s => s.slotId === cr.activeSlotId),
    getActiveRealmObj: () => cr.realms[f.realmKey], getCurrentDagNode: () => ({ depth: 0, type: 'camp' }) });
  cr.getActiveSlot().level = 90;
  cr.getActiveSlot().xp = 0;
  cr.getActiveSlot().currentNodeId = 'd0_camp';
  cr.getActiveSlot().battleTrackMode = 'expedition';
  cr.v4Session.syncFromShellSlot(cr.getActiveSlot());
  api.Game.paused = false;
  api.Game.combat.hero.hp = cr.v4Session.getLiveWorld().hero.life;
  api.Game.combat.hero.mana = cr.v4Session.getLiveWorld().hero.mana;
  api.Stage7Runtime.worldEventPct = cr.getActiveRealmObj().pandemonium.worldEventPct;
  assert.ok(await cr.flushToIdb(true));
  const scope = api.realmScopeV42();
  assert.ok(scope);
  const q = api.liveRealmQuoteV42('secret_cow');
  assert.ok(q.eligible, q.reason);
  assert.equal(await api.endgameLivePortV42.execute({ kind: 'open', quote: q }, { scopeId: scope, operationId: 'live-cows' }).then(r => r.ok), true);
  let state = await f.cold();
  assert.equal(state.envelope.wallet.gold, loaded.envelope.wallet.gold - 15000);
  assert.equal(api.Game.combat.enemies.length, 8);
  const before = api.captureRealmCheckpointV42(cr.v4Session.getLiveWorld(), api.Game.combat);
  api.stepLiveCombatTickV4(cr, cr.v4Session);
  await api.waitForV41SettlementDrainV4();
  state = await f.cold();
  assert.equal(state.state.encounter.checkpoint.world.frame, before.world.frame + 1);
  assert.equal(state.state.encounter.checkpointNumber, 1);
  const saved = state.state.encounter.checkpoint;
  api.Game.combat.hero.hp = 1;
  api.Game.combat.enemies[0].hp = 1;
  assert.equal(api.restoreLiveRealmV42(), true);
  assert.deepEqual(api.captureRealmCheckpointV42(cr.v4Session.getLiveWorld(), api.Game.combat), saved);
  assert.equal(cr.selectDirectWaypoint('wp_a1_crypt'), false);
  assert.equal(await api.abandonLiveRealmV42('live-cows'), true);
  state = await f.cold();
  assert.equal(state.state.encounter, null);
  assert.equal(state.state.lastTerminal.outcome, 'abandon');
  assert.equal(state.envelope.wallet.gold, loaded.envelope.wallet.gold - 15000);
  assert.equal(cr.getActiveSlot().currentNodeId, 'd0_camp');
  assert.equal((await api.endgameLivePortV42.execute({ kind: 'open', quote: q }, { scopeId: 'wrong', operationId: 'wrong' })).ok, false);
  // Full camp must defer the world event. A later kill with both containers full must resume once.
  async function setStorage(bag, stash) {
    const env = (await f.cold()).envelope;
    const items = (length, prefix) => Array.from({ length }, (_, i) => makeEquipment(api, 'light_boot', `${prefix}_${i}`));
    const next = api.sealEnvelopeV41({ ...env, rev: env.rev + 1, inventory: items(bag, 'bag'), stash: items(stash, 'stash') });
    assert.equal((await f.adapter.commitSlotCas(f.coord, next, { expectedRev: env.rev })).status, 'COMMITTED');
    assert.ok((await live.reloadFromGateway()).ok);
  }
  await setStorage(0, 500);
  assert.equal(await api.depositAllUnlockedToV41StashFromHostV4(), true);
  assert.equal(api.liveRealmQuoteV42('world_dclone').errorCode, 'STASH_CAPACITY_FULL');
  api.stepLiveCombatTickV4(cr, cr.v4Session);
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.hasLiveRealmV42(), false);
  assert.equal(cr.getActiveRealmObj().pandemonium.worldEventPct, 100);
  await setStorage(0, 499);
  api.stepLiveCombatTickV4(cr, cr.v4Session);
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.liveRealmStateV42().encounter?.realmKind, 'world_dclone');
  await setStorage(48, 500);
  cr.v4Session.getLiveWorld().enemies.forEach(e => { e.life = 0; e.deathSettled = true; });
  api.Game.combat.enemies.forEach(e => { e.hp = 0; });
  api.commitLiveRealmTickV42();
  await api.waitForV41SettlementDrainV4();
  const pending = await f.cold();
  const encounter = pending.state.encounter;
  assert.equal(encounter?.phase, 'settling');
  assert.equal(api.realmNavigationBlockedV42(true), true);
  assert.equal(await api.settleLiveRealmV42(encounter.runId), false);
  api.prepareLiveRealmTickV42();
  await api.waitForV41SettlementDrainV4();
  assert.equal((await f.cold()).envelope.rev, pending.envelope.rev);
  const drops = [...encounter.frozenReward.inventory, ...encounter.frozenReward.stash];
  await setStorage(48 - drops.length, 500);
  // A queued inventory change may consume the last slot after preflight.
  void api.enqueueTrackedSettlementV4('refill', () => setStorage(48, 500));
  api.prepareLiveRealmTickV42();
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.realmRuntimeBusyV42(), false);
  assert.deepEqual((await f.cold()).state.encounter.frozenReward, encounter.frozenReward);
  await setStorage(48 - drops.length, 500);
  const rev = live.getSession().rev;
  api.prepareLiveRealmTickV42();
  api.prepareLiveRealmTickV42();
  await api.waitForV41SettlementDrainV4();
  const settled = await f.cold();
  assert.equal(settled.state.encounter, null);
  assert.equal(settled.envelope.rev, rev + 1);
  assert.equal(settled.envelope.stash.length, 500);
  assert.deepEqual(settled.envelope.inventory.slice(-drops.length), drops);
  assert.equal(api.realmNavigationBlockedV42(), false);
  console.log('PASS full camp defers DClone, frozen loot survives refill and resumes exactly once into bag');
  await setStorage(0, 0);
  // Departure at the committed third-wave boundary must start from wave four, not replay wave three.
  const slot = cr.getActiveSlot();
  Object.assign(slot, { _manualCampHold: false, battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_crypt', waypointWaveNumber: 4,
    waypointCycleIndex: 4, level: 90, xp: 0 });
  const fp = api.offlineBuildFingerprintV42((await f.cold()).envelope, api.liveMercenaryIdentityV42());
  for (let i = 0; i < 15; i++) {
    const spawned = api.spawnWaypointWaveV42({ waypointId: slot.activeWaypointId, difficulty: 'hell', tormentTier: 3,
      heroLevel: 90, waveNumber: i % 5 + 1, cycleIndex: 1, playersCount: 1, streams: api.createRngStreamsV4(4215) });
    const combat = { enemies: spawned.uiEnemies, activeWaveV42: spawned.waveMeta, activeSpawnedWaveV42: spawned };
    const input = api.buildOnlineWaveInputFromCombatV42({ sl: slot, curr: { isDirectWaypoint: true, waypointId: slot.activeWaypointId },
      combat, zoneLevel: spawned.waveMeta.areaLevel, dropLevel: spawned.waveMeta.areaLevel, isTz: false, playersCount: 1, rollByte: 0 });
    assert.ok(api.recordCommittedWaypointWaveV42(slot, { ticks: (i % 5 + 1) * 25, input }, fp, i + 1));
    if (i === 12) Object.assign(api.Game.combat, structuredClone(combat));
  }
  api.Game.combat.enemies.forEach(e => { e.hp = 0; });
  assert.ok(await cr.flushToIdb(true));
  await api.beginLiveOfflineV42(100000);
  state = await f.cold();
  assert.equal(state.envelope.offlinePlan.snapshotV42.startIndex, 3);
  assert.equal(state.host.slots[0].offlineDepartureV42.atMs, 100000);
  assert.equal(api.offlineRuntimeBlockedV42(), true);
  await api.resumeLiveOfflineV42(115000);
  state = await f.cold();
  assert.equal(state.envelope.offlinePlan.done, 1);
  assert.equal(state.envelope.offlinePlan.waves, 5);
  assert.equal(state.host.unclaimedOfflineSeconds, 0);
  assert.equal(api.Game.combat.enemies.length, 0);
  assert.equal(api.offlineRuntimeBlockedV42(), false);
  console.log('PASS .15 real departure → frozen 4→5→1→2→3 → atomic duration/claim → live RNG/cursor projection');
  console.log('PASS .15 production port → real payment → real frame checkpoint → restore → no-refund abandon; stale scope/navigation rejected');

  // Reuse the host slot after a failed realm operation, as on delete → recreate.
  const old = live.getSession();
  assert.equal(await api.runLiveRealmOperationV42(async () => { throw new Error('事务 ID 载荷冲突'); }, 'old-conflict'), false);
  assert.equal(api.getV41SettlementFailureV4(), '事务 ID 载荷冲突');
  assert.equal(api.realmNavigationBlockedV42(), true);
  const fresh = api.createFreshPioneerSessionV41({ ...f.coord, heroName: '新先驱',
    createdLogicalMs: old.heroMeta.createdLogicalMs + 1, build: { ...old.build, level: 1 } });
  const oldSlot = cr.getActiveSlot();
  const newSlot = { ...oldSlot, _v41CreatedLogicalMs: fresh.heroMeta.createdLogicalMs, level: 1, xp: 0,
    difficulty: 'normal', currentNodeId: 'd0_camp', battleTrackMode: 'expedition', _manualCampHold: true };
  cr.slots = [newSlot];
  const recreated = new api.V41LiveSession({ initialSession: fresh, catalog: api.FORMAL_CATALOG_V41 });
  api.registerActiveV41SessionForHostV4(recreated);
  assert.ok(api.realmScopeV42() && api.realmScopeV42() !== scope);
  assert.equal(api.hasLiveRealmV42(), false);
  assert.equal(api.Stage7Runtime.activeSpecialEncounter, null);
  assert.equal(api.realmNavigationBlockedV42(true), false, '新角色不应被旧角色的秘境结算失败锁住');
  assert.equal(api.prepareLiveRealmTickV42(), true);
  assert.equal(cr.selectDirectWaypoint('wp_a1_crypt'), true);
  const frame = cr.v4Session.getLiveWorld().frame;
  api.stepLiveCombatTickV4(cr, cr.v4Session);
  assert.equal(cr.v4Session.getLiveWorld().frame, frame + 1);
  cr.slots = [oldSlot];
  api.registerActiveV41SessionForHostV4(live);
  assert.equal(api.realmNavigationBlockedV42(), true);
  console.log('PASS failed realm settlement stays with its owner; level-one replacement can fight');
} finally { rmSync(tmp, { recursive: true, force: true }); }
