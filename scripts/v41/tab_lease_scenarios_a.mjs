/**
 * PerpetualDusk V4.1 · Deterministic Single-Active-Tab Scenarios TL-01 through TL-07
 */

import assert from 'node:assert/strict';
import {
  buildMultiHeroFixtureSpecs,
  createDeterministicBroadcastHub,
  createDeterministicLockManager,
  createInstrumentedStorageHub,
  createTestStashEquipmentV41,
} from './tab_lease_test_fixtures.mjs';

export async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i++) await Promise.resolve();
}

export async function waitUntilMicrotasks(predicate, maxTurns = 300) {
  for (let i = 0; i < maxTurns; i++) {
    if (predicate()) return true;
    await Promise.resolve();
  }
  return predicate();
}

export function createSimpleBuild(spec) {
  return {
    level: 1, normalMilestonesCleared: 0, primaryClassId: spec.primaryClassId,
    primaryMasteryId: spec.v41MasteryId, primaryPoints: { P: 0, Q: 0, T: 0, U: 0 },
    branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 },
    activeSlotReplacements: [],
  };
}

export function makeGuardedStack(mod, storageHub, tabTag) {
  const { StorageLayer } = mod;
  const gate = new StorageLayer.TabLeaseWriteGateV41();
  const rawV4 = new StorageLayer.IndexedDbV4StorageAdapter(storageHub.createV4Backend(tabTag));
  const v4 = StorageLayer.createGuardedV4StorageAdapter(rawV4, gate);
  const host = StorageLayer.createV4BackedPlatformStorageAdapter(v4, { accountId: 'local_pioneer', writeGate: gate });
  const rawV41 = new StorageLayer.IndexedDbV41StorageAdapter(storageHub.createV41Backend(tabTag));
  const v41 = StorageLayer.createGuardedV41StorageAdapter(rawV41, gate);
  return { gate, v4, host, v41 };
}

function bindOwnerHooksForTest(CoreSim, owner) {
  CoreSim.bindShellLeaseHooksV4({
    beginOperation: (l) => owner.registerOperation(l),
    runWithinInitialLoad: (fn) => owner.runWithinInitialLoad(fn),
    runWithinDrainTask: (id, fn) => owner.runWithinDrainTask(id, fn),
    isFinalSaveActive: () => owner.canWrite({ isFinalSave: true }),
    captureWriteValidityCheck: () => () => owner.isValid(),
  });
}

function createV41SessionOnStack(CoreSim, stack, spec) {
  return new CoreSim.V41LiveSession({
    initialSession: CoreSim.createFreshPioneerSessionV41({
      accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1',
      heroName: spec.heroName, build: createSimpleBuild(spec),
    }),
    catalog: CoreSim.FORMAL_CATALOG_V41,
    captureWriteToken: () => {
      const cap = stack.gate.getActiveOwnerScope();
      if (!cap || !cap.isValid()) return null;
      return () => cap === stack.gate.getActiveOwnerScope() && cap.isValid();
    },
    gateway: {
      adapterKind: stack.v41.adapterKind,
      loadEnvelope: (a, d, s) => stack.v41.loadSlot({ accountId: a, domain: d, slotId: s }),
      commitEnvelopeCas: (dr, exp) => stack.v41.commitSlotCas({ accountId: dr.accountId, domain: dr.domain, slotId: dr.slotId }, dr, { expectedRev: exp }),
    },
  });
}

export async function runTL01TwoTabsAndThirdColdStart(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const locks = createDeterministicLockManager(events);
  const bcHub = createDeterministicBroadcastHub(events);
  const { StorageLayer } = mod;

  let bootCountA = 0, bootCountB = 0, bootCountC = 0;
  const dummySum = {
    accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false,
    domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 0, hostCrc32: '00000000', unclaimedOfflineSeconds: 0, savedAtMs: 1,
  };
  const mkTab = (tag, onBoot) => new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: locks.createForTab(tag),
    createBroadcastChannel: bcHub.createFactoryForTab(tag),
    hooks: {
      onAcquireAndBoot: async () => { onBoot(); return { ok: true }; },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: async () => ({ ok: true, summary: dummySum }),
      onAfterRevokeAndSuspend: () => {},
    },
  });

  const cA = mkTab('tabA', () => { bootCountA += 1; });
  const cB = mkTab('tabB', () => { bootCountB += 1; });
  const [snapA, snapB] = await Promise.all([cA.startInitialAcquire(), cB.startInitialAcquire()]);
  assert.equal(snapA.phase, 'ACTIVE');
  assert.equal(snapB.phase, 'STANDBY');
  assert.equal(bootCountA, 1);
  assert.equal(bootCountB, 0);

  const cC = mkTab('tabC', () => { bootCountC += 1; });
  assert.equal((await cC.startInitialAcquire()).phase, 'STANDBY');
  assert.equal(bootCountC, 0);
  cC.destroy();

  assert.equal(storageHub.metrics.v4.reads + storageHub.metrics.v4.writes, 0);
  assert.equal(storageHub.metrics.v41.reads + storageHub.metrics.v41.writes, 0);
  await cA.forceLocalReleaseForTestOrLifecycle();
  cA.destroy(); cB.destroy();
}

export async function runTL02EmptySecondHeroExpertAndReadFailure(mod) {
  const storageHub = createInstrumentedStorageHub([]);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, V41Sanctuary } = mod;

  const stack = makeGuardedStack(mod, storageHub, 'tabA');
  const owner = new mod.StorageLayer.TabLeaseOwnerScopeV41({ ownerId: 'own_tl02', tabId: 'tabA' });
  owner.setPhase('LOADING');
  stack.gate.bindOwnerScope(owner);
  bindOwnerHooksForTest(CoreSim, owner);
  globalThis.PerpetualDuskV41 = { storageAdapter: stack.v41, session: null };

  const init1 = await CoreSim.ChronicleRuntime.init(stack.host);
  assert.equal(init1.ok, true);
  assert.equal(init1.status, 'CONFIRMED_EMPTY');
  assert.equal(storageHub.metrics.v4.writes, 1);

  owner.setPhase('ACTIVE');
  const h1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery, specs.normalHero1.secondaryMastery);
  await V41Sanctuary.syncV41SessionFromHostHero(specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery);
  // Regression: archive import / in-place host sync must reuse the mapped host slot instead of spawning a duplicate slot_sc_2_*.
  CoreSim.Game.paused = true;
  V41Sanctuary.syncHostHeroFromV41Session(false, false);
  assert.equal(CoreSim.ChronicleRuntime.slots.length, 1);
  assert.equal(CoreSim.ChronicleRuntime.activeSlotId, h1.slotId);
  assert.equal(CoreSim.Game.paused, true);
  await CoreSim.ChronicleRuntime.flushToIdb(true);
  const restore1AfterSync = await V41Sanctuary.initOrRestoreV41BrowserSession(null);
  assert.equal(restore1AfterSync.ok, true);
  assert.equal(restore1AfterSync.v41SlotId, 'v41_normal_slot_1');
  assert.ok(restore1AfterSync.v41Rev >= 1);

  const h2 = CoreSim.ChronicleRuntime.createNewCharacterSlot(specs.normalHero2.heroName, specs.normalHero2.realm, specs.normalHero2.primaryMastery, specs.normalHero2.secondaryMastery);
  await V41Sanctuary.syncV41SessionFromHostHero(specs.normalHero2.heroName, specs.normalHero2.realm, specs.normalHero2.primaryMastery);
  V41Sanctuary.syncHostHeroFromV41Session(false, false);
  assert.equal(CoreSim.ChronicleRuntime.slots.length, 2);
  assert.equal(CoreSim.ChronicleRuntime.activeSlotId, h2.slotId);
  const hc1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(specs.expertHero1.heroName, specs.expertHero1.realm, specs.expertHero1.primaryMastery, specs.expertHero1.secondaryMastery);
  await V41Sanctuary.syncV41SessionFromHostHero(specs.expertHero1.heroName, specs.expertHero1.realm, specs.expertHero1.primaryMastery);
  assert.ok(h1 && h2 && hc1);

  CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(h2.slotId, false);
  await CoreSim.ChronicleRuntime.flushToIdb(true);
  const restore2 = await V41Sanctuary.initOrRestoreV41BrowserSession(null);
  assert.equal(restore2.ok, true);
  assert.equal(restore2.v41SlotId, V41Sanctuary.resolveV41SlotIdForHostSlot('normal', h2.slotId));

  CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(hc1.slotId, false);
  await CoreSim.ChronicleRuntime.flushToIdb(true);
  const restoreHc = await V41Sanctuary.initOrRestoreV41BrowserSession(null);
  assert.equal(restoreHc.ok, true);
  assert.equal(restoreHc.domain, 'expert');
  assert.equal(restoreHc.v41SlotId, 'v41_expert_slot_1');

  const writesBeforeErr = storageHub.metrics.v4.writes;
  storageHub.faults.v4.failNextRead = new Error('IDB_IO_FAILURE');
  const errInit = await CoreSim.ChronicleRuntime.init(stack.host);
  assert.equal(errInit.ok, false);
  assert.equal(errInit.status, 'READ_ERROR');
  assert.equal(storageHub.metrics.v4.writes, writesBeforeErr);
  CoreSim.bindShellLeaseHooksV4(null);
}

export async function runTL03RevokedAndStandbyWriteDenial(mod) {
  const storageHub = createInstrumentedStorageHub([]);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, StorageLayer } = mod;
  const stack = makeGuardedStack(mod, storageHub, 'tabStandby');

  const coord = { accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const fresh = CoreSim.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1',
    heroName: specs.normalHero1.heroName, build: createSimpleBuild(specs.normalHero1),
  });
  const draft = CoreSim.toEnvelopeDraftV41(fresh, 1);

  assert.equal((await stack.v41.commitSlotCas(coord, draft, { expectedRev: 0 })).status, 'LEASE_CONTENTION');
  assert.equal((await stack.v41.importWholeSaveJson(coord, '{}')).status, 'LEASE_CONTENTION');
  assert.equal((await stack.v41.importArchiveCode(coord, 'PD-CHRONICLE-V41-bad')).status, 'LEASE_CONTENTION');
  assert.equal(await stack.host.saveRollingBuffer('A', {
    slots: [], realms: {}, itemsLedger: {}, activeSlotId: '', v44CleanRosterMigrated: true,
    bufferTag: 'A', checksumCrc32: '00000000', savedAt: 1, schemaVersion: 4,
  }), false);
  assert.equal(await stack.host.wipeAll(), false);
  await assert.rejects(() => stack.v41.wipeAllSlots(), /LEASE_CONTENTION/);
  assert.equal(storageHub.metrics.v4.writes + storageHub.metrics.v41.writes, 0);

  const owner1 = new StorageLayer.TabLeaseOwnerScopeV41({ ownerId: 'own_1', tabId: 'tabX' });
  owner1.setPhase('ACTIVE');
  stack.gate.bindOwnerScope(owner1);
  const live = createV41SessionOnStack(CoreSim, stack, specs.normalHero1);

  const pauseFirst = storageHub.pauseNextWrite('v41');
  const firstCommit = live.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: 0, claimId: 1, areaLevel: 1, goldGain: 50, rollEquipmentDrop: false });
  const staleQueuedCommit = live.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: 1, claimId: 2, areaLevel: 1, goldGain: 99, rollEquipmentDrop: false });
  await pauseFirst.started;
  pauseFirst.complete();
  assert.equal((await firstCommit).ok, true);
  owner1.revoke();
  const owner2 = new StorageLayer.TabLeaseOwnerScopeV41({ ownerId: 'own_2', tabId: 'tabX' });
  owner2.setPhase('ACTIVE');
  stack.gate.bindOwnerScope(owner2);

  const resStale = await staleQueuedCommit;
  assert.equal(resStale.ok, false);
  assert.equal(resStale.status, 'LEASE_CONTENTION');
  assert.equal(live.getSession().rev, 1);
}

export async function runTL04OrderedDrainAndDelayedTx(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const locks = createDeterministicLockManager(events);
  const bcHub = createDeterministicBroadcastHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, StorageLayer } = mod;
  const stackA = makeGuardedStack(mod, storageHub, 'tabA');
  const stackB = makeGuardedStack(mod, storageHub, 'tabB');
  let liveA = null;
  let tabBBooted = false;

  const coordA = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: stackA.gate, hasSharedPersistentStorage: true,
    locks: locks.createForTab('tabA'), createBroadcastChannel: bcHub.createFactoryForTab('tabA'),
    hooks: {
      onAcquireAndBoot: async (owner) => {
        bindOwnerHooksForTest(CoreSim, owner);
        await CoreSim.ChronicleRuntime.init(stackA.host);
        liveA = createV41SessionOnStack(CoreSim, stackA, specs.normalHero1);
        CoreSim.registerActiveV41SessionForHostV4(liveA);
        return { ok: true };
      },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: async (owner) => {
        events.push({ type: 'freeze_entry' });
        await CoreSim.waitForV41SettlementDrainV4();
        await liveA.waitForPendingWrites();
        await CoreSim.waitForPendingHostFlushesV4();
        events.push({ type: 'drain_complete' });
        const ok = await owner.runWithinFinalSave(() => CoreSim.ChronicleRuntime.flushToIdb(true, { isFinalSave: true }));
        events.push({ type: 'final_commit', ok });
        return { ok, summary: { accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false, domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: liveA.getSession().rev, hostCrc32: CoreSim.ChronicleRuntime.lastCrc32, unclaimedOfflineSeconds: 0, savedAtMs: 1 } };
      },
      onAfterRevokeAndSuspend: () => { events.push({ type: 'revoke_suspend' }); },
    },
  });
  const coordB = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: stackB.gate, hasSharedPersistentStorage: true,
    locks: locks.createForTab('tabB'), createBroadcastChannel: bcHub.createFactoryForTab('tabB'),
    hooks: {
      onAcquireAndBoot: async () => {
        await stackB.v41.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' });
        events.push({ type: 'tabB_clock_started' });
        tabBBooted = true;
        return { ok: true };
      },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: async () => ({ ok: false, reason: 'BUSY', message: 'n/a' }),
      onAfterRevokeAndSuspend: () => {},
    },
  });

  await coordA.startInitialAcquire();
  await coordB.startInitialAcquire();
  await flushMicrotasks();

  const slowTx = storageHub.pauseNextWrite('v41');
  CoreSim.settleWaveLootIntoV41SessionV4({ areaLevel: 10, isBoss: true, playersCount: 1, rollByte: 11 });
  await slowTx.started;
  assert.equal(await coordB.requestTakeover(), 'requested');
  await flushMicrotasks();
  assert.equal(tabBBooted, false);

  slowTx.complete();
  await waitUntilMicrotasks(() => tabBBooted && coordB.getSnapshot().phase === 'ACTIVE');
  assert.equal(tabBBooted, true);
  assert.equal(coordA.getSnapshot().phase, 'SUSPENDED');
  const idx = (t) => events.findIndex((e) => e.type === t);
  const idxLockRel = events.findIndex((e) => e.type === 'lock_released' && e.tabTag === 'tabA');
  const idxRelPost = events.findIndex((e) => e.type === 'bc_post' && e.msgType === 'RELEASED');
  const idxLockAcqB = events.findIndex((e) => e.type === 'lock_acquired' && e.tabTag === 'tabB');
  assert.ok(idx('freeze_entry') < idx('drain_complete') && idx('drain_complete') < idx('final_commit'));
  assert.ok(idx('final_commit') < idx('revoke_suspend') && idx('revoke_suspend') < idxLockRel);
  assert.ok(idxLockRel < idxRelPost && idxRelPost < idxLockAcqB && idxLockAcqB < idx('tabB_clock_started'));
  await coordB.forceLocalReleaseForTestOrLifecycle();
  coordA.destroy(); coordB.destroy();
  CoreSim.bindShellLeaseHooksV4(null);
}

export async function runTL05AndTL06FailureBranchesAndSplitCrash(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const locks = createDeterministicLockManager(events);
  const bcHub = createDeterministicBroadcastHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, StorageLayer, UiShell } = mod;
  const stackA = makeGuardedStack(mod, storageHub, 'tabA');
  const stackB = makeGuardedStack(mod, storageHub, 'tabB');
  let liveA = null;
  let bBooted = false;

  const coordA = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: stackA.gate, hasSharedPersistentStorage: true,
    locks: locks.createForTab('tabA'), createBroadcastChannel: bcHub.createFactoryForTab('tabA'),
    hooks: {
      onAcquireAndBoot: async (owner) => {
        bindOwnerHooksForTest(CoreSim, owner);
        await CoreSim.ChronicleRuntime.init(stackA.host);
        liveA = createV41SessionOnStack(CoreSim, stackA, specs.normalHero1);
        globalThis.PerpetualDuskV41 = { storageAdapter: stackA.v41, session: liveA };
        CoreSim.registerActiveV41SessionForHostV4(liveA);
        return { ok: true };
      },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: (owner) => UiShell.runSafeHandoffDrainAndSaveV41(owner),
      onAfterRevokeAndSuspend: () => {},
    },
  });
  const coordB = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: stackB.gate, hasSharedPersistentStorage: true,
    locks: locks.createForTab('tabB'), createBroadcastChannel: bcHub.createFactoryForTab('tabB'),
    hooks: {
      onAcquireAndBoot: async () => { bBooted = true; return { ok: true }; },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: async () => ({ ok: false, reason: 'BUSY', message: 'n/a' }),
      onAfterRevokeAndSuspend: () => {},
    },
  });

  await coordA.startInitialAcquire();
  await coordB.startInitialAcquire();
  await flushMicrotasks();

  storageHub.faults.v41.failNextWrite = new Error('QUOTA_EXCEEDED_SIM');
  CoreSim.settleWaveLootIntoV41SessionV4({ areaLevel: 5, isBoss: false, playersCount: 1, rollByte: 4 });
  await CoreSim.waitForV41SettlementDrainV4();
  assert.ok(CoreSim.getV41SettlementFailureV4());
  assert.equal(await coordB.requestTakeover(), 'requested');
  await waitUntilMicrotasks(() => coordA.getSnapshot().subState === 'save_error' && coordB.getSnapshot().lastRejectReason === 'SAVE_FAILED');
  assert.equal(bBooted, false);
  assert.equal(locks.getHolderTab('pd:v41:save:local_pioneer'), 'tabA');

  assert.equal(coordA.recoverFromSaveErrorToActive(), true);
  CoreSim.clearV41SettlementFailureV4();
  liveA.clearLastCommitError();
  assert.equal((await liveA.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: 0, claimId: 1, areaLevel: 5, goldGain: 120, rollEquipmentDrop: false })).ok, true);
  storageHub.faults.v4.failNextWrite = new Error('HOST_DISK_FULL');
  assert.equal(await coordB.requestTakeover(), 'requested');
  await waitUntilMicrotasks(() => coordA.getSnapshot().subState === 'save_error' && coordB.getSnapshot().lastRejectReason === 'SAVE_FAILED');
  assert.equal(bBooted, false);

  locks.forceCrashRelease('pd:v41:save:local_pioneer');
  assert.equal(await coordB.retryManualAcquire(), 'acquired');
  const loadedV41OnB = await stackB.v41.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' });
  assert.equal(loadedV41OnB.status, 'OK');
  assert.equal(loadedV41OnB.envelope.rev, 1);
  await coordB.forceLocalReleaseForTestOrLifecycle();
  coordA.destroy(); coordB.destroy();
  CoreSim.bindShellLeaseHooksV4(null);
}

export async function runTL07RoundTripMultiHeroAndCrossDomainStash(mod) {
  const storageHub = createInstrumentedStorageHub([]);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, StorageLayer, V41Sanctuary } = mod;
  const bindTab = (tabTag) => {
    const stack = makeGuardedStack(mod, storageHub, tabTag);
    const owner = new StorageLayer.TabLeaseOwnerScopeV41({ ownerId: `own_${tabTag}`, tabId: tabTag });
    owner.setPhase('ACTIVE');
    stack.gate.bindOwnerScope(owner);
    bindOwnerHooksForTest(CoreSim, owner);
    globalThis.PerpetualDuskV41 = { storageAdapter: stack.v41, session: null };
    return { stack, owner };
  };

  const tA = bindTab('tabA');
  await CoreSim.ChronicleRuntime.init(tA.stack.host);
  const h1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery, specs.normalHero1.secondaryMastery);
  await V41Sanctuary.syncV41SessionFromHostHero(specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery);
  const h2 = CoreSim.ChronicleRuntime.createNewCharacterSlot(specs.normalHero2.heroName, specs.normalHero2.realm, specs.normalHero2.primaryMastery, specs.normalHero2.secondaryMastery);
  await V41Sanctuary.syncV41SessionFromHostHero(specs.normalHero2.heroName, specs.normalHero2.realm, specs.normalHero2.primaryMastery);
  const hc1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(specs.expertHero1.heroName, specs.expertHero1.realm, specs.expertHero1.primaryMastery, specs.expertHero1.secondaryMastery);
  await V41Sanctuary.syncV41SessionFromHostHero(specs.expertHero1.heroName, specs.expertHero1.realm, specs.expertHero1.primaryMastery);
  await CoreSim.ChronicleRuntime.flushToIdb(true);
  tA.owner.revoke();

  const tB = bindTab('tabB');
  await CoreSim.ChronicleRuntime.init(tB.stack.host);
  await V41Sanctuary.initOrRestoreV41BrowserSession(null);
  CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(h2.slotId, false);
  await V41Sanctuary.switchOrSyncActiveHostSlotToV41();
  const sessB = globalThis.PerpetualDuskV41.session;
  sessB.injectInventoryItemForTownTest(createTestStashEquipmentV41('tl07_normal_shared_sword'));
  assert.equal((await sessB.commitIntent({ kind: 'deposit_stash_v41', expectedRev: sessB.getSession().rev, allUnlocked: true })).ok, true);
  await CoreSim.ChronicleRuntime.flushToIdb(true);
  const summaryB = V41Sanctuary.buildCurrentTabLeaseHandoffSummary();
  tB.owner.revoke();

  const tA2 = bindTab('tabA2');
  await CoreSim.ChronicleRuntime.init(tA2.stack.host);
  assert.equal((await V41Sanctuary.initOrRestoreV41BrowserSession(summaryB)).ok, true);
  assert.equal(CoreSim.ChronicleRuntime.activeSlotId, h2.slotId);
  assert.deepEqual(globalThis.PerpetualDuskV41.session.getSession().stash.map((x) => x.itemUid), ['tl07_normal_shared_sword']);

  CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(hc1.slotId, false);
  await V41Sanctuary.switchOrSyncActiveHostSlotToV41();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().stash.length, 0);
  await CoreSim.ChronicleRuntime.flushToIdb(true);
  tA2.owner.revoke();

  const tA3 = bindTab('tabA3');
  await CoreSim.ChronicleRuntime.init(tA3.stack.host);
  await V41Sanctuary.initOrRestoreV41BrowserSession(null);
  CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(h1.slotId, false);
  await V41Sanctuary.switchOrSyncActiveHostSlotToV41();
  assert.deepEqual(globalThis.PerpetualDuskV41.session.getSession().stash.map((x) => x.itemUid), ['tl07_normal_shared_sword']);
  CoreSim.bindShellLeaseHooksV4(null);
}
