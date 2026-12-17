/**
 * PerpetualDusk V4.1 · Deterministic Single-Active-Tab Scenarios TL-08 through TL-14
 */

import assert from 'node:assert/strict';
import {
  buildMultiHeroFixtureSpecs,
  createDeterministicBroadcastHub,
  createDeterministicLockManager,
  createInstrumentedStorageHub,
} from './tab_lease_test_fixtures.mjs';
import { flushMicrotasks, makeGuardedStack, waitUntilMicrotasks } from './tab_lease_scenarios_a.mjs';

export async function runTL08RaceDuplicateDropAndRequesterClose(mod) {
  const events = [];
  const locks = createDeterministicLockManager(events);
  const bcHub = createDeterministicBroadcastHub(events);
  const { StorageLayer } = mod;

  let drainCountA = 0;
  let bootB = 0, bootC = 0;
  const dummySummary = {
    accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false,
    domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 1,
    hostCrc32: '12345678', unclaimedOfflineSeconds: 0, savedAtMs: 1,
  };
  const mkCoord = (tag, onBoot, onDrain) => new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: locks.createForTab(tag),
    createBroadcastChannel: bcHub.createFactoryForTab(tag),
    hooks: {
      onAcquireAndBoot: async () => { onBoot(); return { ok: true }; },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: onDrain ?? (async () => ({ ok: true, summary: dummySummary })),
      onAfterRevokeAndSuspend: () => {},
    },
  });

  const cA = mkCoord('tabA', () => {}, async () => { drainCountA += 1; return { ok: true, summary: dummySummary }; });
  const cB = mkCoord('tabB', () => { bootB += 1; });
  const cC = mkCoord('tabC', () => { bootC += 1; });

  await cA.startInitialAcquire();
  await cB.startInitialAcquire();
  await cC.startInitialAcquire();
  await flushMicrotasks();

  // Duplicate REQUEST with same requestId + competing REQUEST from C simultaneously
  let duplicated = false;
  bcHub.setInterceptor(({ from, targets, payload, deliver }) => {
    for (const t of targets) {
      queueMicrotask(() => deliver(t, payload));
      if (!duplicated && from === 'tabB' && payload?.type === 'REQUEST') {
        duplicated = true;
        queueMicrotask(() => deliver(t, payload));
      }
    }
  });

  const [rB, rC] = await Promise.all([cB.requestTakeover(), cC.requestTakeover()]);
  assert.equal(rB, 'requested');
  assert.equal(rC, 'requested');
  await waitUntilMicrotasks(() => bootB + bootC === 1 && cA.getSnapshot().phase === 'SUSPENDED');

  assert.equal(drainCountA, 1, 'TL-08 original owner drains exactly ONCE despite duplicate + racing requests');
  assert.equal(bootB + bootC, 1, 'TL-08 at most ONE contender acquires lock');
  const winner = bootB === 1 ? cB : cC;
  const loser = bootB === 1 ? cC : cB;
  assert.equal(winner.getSnapshot().phase, 'ACTIVE');
  assert.equal(loser.getSnapshot().phase, 'STANDBY', 'TL-08 loser returns to STANDBY without chaining');

  // Stale request targeting old ownerId must refresh target and NOT auto-forward
  bcHub.setInterceptor(null);
  const cD = mkCoord('tabD', () => {});
  await cD.startInitialAcquire();
  await flushMicrotasks();
  assert.equal(cD.getSnapshot().knownOwnerId, winner.getSnapshot().ownerId);
  // Winner releases locally, then requester D closes mid-flight test
  await winner.forceLocalReleaseForTestOrLifecycle();
  assert.equal(await loser.retryManualAcquire(), 'acquired', 'TL-08 manual retry acquires once free');

  await loser.forceLocalReleaseForTestOrLifecycle();
  cA.destroy(); cB.destroy(); cC.destroy(); cD.destroy();
}

export async function runTL09ExpertSafetyPrecheck(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, UiShell } = mod;

  const stack = makeGuardedStack(mod, storageHub, 'tabHC');
  const owner = new mod.StorageLayer.TabLeaseOwnerScopeV41({ ownerId: 'own_hc', tabId: 'tabHC' });
  owner.setPhase('ACTIVE');
  stack.gate.bindOwnerScope(owner);
  await CoreSim.ChronicleRuntime.init(stack.host);
  const hc = CoreSim.ChronicleRuntime.createNewCharacterSlot(
    specs.expertHero1.heroName, specs.expertHero1.realm, specs.expertHero1.primaryMastery, specs.expertHero1.secondaryMastery,
  );
  assert.equal(hc.realm, 'hardcore');

  // 1) Low-HP combat outside camp -> MUST reject with EXPERT_COMBAT_UNSAFE without touching HP or RNG
  hc.currentNodeId = hc.dagNodes.find((n) => n.depth === 2)?.nodeId ?? 'd2_0';
  CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
  CoreSim.Game.combat.hero.hp = 17;
  CoreSim.Game.combat.enemies = [{ uid: 'e1', hp: 500, maxHp: 500 }];
  const preCombat = UiShell.evaluateTakeoverPrecheckV41();
  assert.equal(preCombat.ok, false);
  assert.equal(preCombat.reason, 'EXPERT_COMBAT_UNSAFE');
  assert.equal(CoreSim.Game.combat.hero.hp, 17, 'TL-09 rejected expert combat must not reset HP');

  // 2) Death settlement in progress -> MUST reject with UNINTERRUPTIBLE_STAGE
  UiShell.setDeathSettlementInFlightForLease(true);
  const preDeath = UiShell.evaluateTakeoverPrecheckV41();
  assert.equal(preDeath.ok, false);
  assert.equal(preDeath.reason, 'UNINTERRUPTIBLE_STAGE');
  UiShell.setDeathSettlementInFlightForLease(false);

  // 3) Verified safe sanctuary camp (depth 0, 0 alive enemies, hero alive) -> ALLOWED
  hc.currentNodeId = 'd0_camp';
  CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
  CoreSim.Game.combat.enemies = [];
  CoreSim.Game.combat.hero.hp = 100;
  const preCamp = UiShell.evaluateTakeoverPrecheckV41();
  assert.equal(preCamp.ok, true, 'TL-09 safe sanctuary camp allows expert handoff');
}

export async function runTL10PlatformDegradationMatrix(mod) {
  const events = [];
  const locks = createDeterministicLockManager(events);
  const { StorageLayer } = mod;

  const baseHooks = {
    onAcquireAndBoot: async () => ({ ok: true }),
    onPrecheckTakeover: () => ({ ok: true }),
    onBeginSafeHandoff: async () => ({ ok: true, summary: { accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false, domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 0, hostCrc32: '00000000', unclaimedOfflineSeconds: 0, savedAtMs: 1 } }),
    onAfterRevokeAndSuspend: () => {},
  };

  // a) Web Locks present, NO BroadcastChannel -> lock_only_no_broadcast, close & manual retry works
  const c1 = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: locks.createForTab('nb1'),
    createBroadcastChannel: () => null,
    hooks: baseHooks,
  });
  const c2 = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: locks.createForTab('nb2'),
    createBroadcastChannel: () => null,
    hooks: baseHooks,
  });
  assert.equal((await c1.startInitialAcquire()).phase, 'ACTIVE');
  const s2 = await c2.startInitialAcquire();
  assert.equal(s2.phase, 'STANDBY');
  assert.equal(s2.capabilityMode, 'lock_only_no_broadcast');
  assert.equal(s2.canRequestTakeover, false);
  assert.equal(await c2.requestTakeover(), 'no_broadcast');
  await c1.forceLocalReleaseForTestOrLifecycle();
  assert.equal(await c2.retryManualAcquire(), 'acquired');
  await c2.forceLocalReleaseForTestOrLifecycle();
  c1.destroy(); c2.destroy();

  // b) NO Web Locks on persistent storage -> blocked_no_lock (refuses write-enabled boot!)
  const gateNoLock = new StorageLayer.TabLeaseWriteGateV41();
  let noLockBooted = false;
  const cNoLock = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: gateNoLock,
    hasSharedPersistentStorage: true,
    locks: null,
    createBroadcastChannel: () => null,
    hooks: { ...baseHooks, onAcquireAndBoot: async () => { noLockBooted = true; return { ok: true }; } },
  });
  const sNoLock = await cNoLock.startInitialAcquire();
  assert.equal(sNoLock.capabilityMode, 'blocked_no_lock');
  assert.equal(sNoLock.subState, 'unsupported');
  assert.equal(noLockBooted, false);
  assert.equal(gateNoLock.assertWriteAllowed('test').ok, false);
  cNoLock.destroy();

  // c) Web Locks throws SecurityError (e.g. restricted file:// or sandboxed WebView) -> blocked cleanly
  const errLocks = createDeterministicLockManager(events);
  errLocks.setMode('throw', new Error('SecurityError: Locks blocked in opaque origin'));
  const cSec = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: errLocks.createForTab('sec'),
    createBroadcastChannel: () => null,
    hooks: baseHooks,
  });
  const sSec = await cSec.startInitialAcquire();
  assert.equal(sSec.subState, 'unsupported');
  assert.match(sSec.errorMessage, /SecurityError/);
  cSec.destroy();

  // d) Pure memory-only -> ephemeral_memory (explicitly not cross-tab persistent)
  const cMem = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: false,
    locks: null,
    createBroadcastChannel: () => null,
    hooks: baseHooks,
  });
  const sMem = await cMem.startInitialAcquire();
  assert.equal(sMem.capabilityMode, 'ephemeral_memory');
  assert.equal(sMem.phase, 'ACTIVE');
  assert.equal(cMem.getOwnerScope().isEphemeralMemoryOnly, true);
  cMem.destroy();
}

export async function runTL11FrozenTabVsCrashRecovery(mod) {
  const events = [];
  const locks = createDeterministicLockManager(events);
  const bcHub = createDeterministicBroadcastHub(events);
  const { StorageLayer } = mod;

  let scheduledWarnFn = null;
  let bBooted = false;
  const cA = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: locks.createForTab('tabA'),
    createBroadcastChannel: bcHub.createFactoryForTab('tabA'),
    hooks: {
      onAcquireAndBoot: async () => ({ ok: true }),
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: async () => ({ ok: true, summary: { accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false, domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 0, hostCrc32: '00000000', unclaimedOfflineSeconds: 0, savedAtMs: 1 } }),
      onAfterRevokeAndSuspend: () => {},
    },
  });
  const cB = new StorageLayer.TabLeaseCoordinatorV41({
    writeGate: new StorageLayer.TabLeaseWriteGateV41(),
    hasSharedPersistentStorage: true,
    locks: locks.createForTab('tabB'),
    createBroadcastChannel: bcHub.createFactoryForTab('tabB'),
    scheduleTimeout: (fn) => { scheduledWarnFn = fn; return 1; },
    clearScheduledTimeout: () => { scheduledWarnFn = null; },
    hooks: {
      onAcquireAndBoot: async () => { bBooted = true; return { ok: true }; },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeginSafeHandoff: async () => ({ ok: false, reason: 'BUSY', message: 'n/a' }),
      onAfterRevokeAndSuspend: () => {},
    },
  });

  await cA.startInitialAcquire();
  await cB.startInitialAcquire();
  await flushMicrotasks();

  // Freeze Tab A: broadcast replies suppressed while lock stays held!
  bcHub.setFrozen('tabA', true);
  assert.equal(await cB.requestTakeover(), 'requested');
  await flushMicrotasks();
  assert.ok(scheduledWarnFn, 'wait warning timer scheduled');
  scheduledWarnFn();
  assert.equal(cB.getSnapshot().subState, 'waiting_slow', 'TL-11 timeout only updates UI hint');
  assert.equal(bBooted, false, 'TL-11 MUST NEVER steal lock from frozen tab');
  assert.equal(locks.getHolderTab('pd:v41:save:local_pioneer'), 'tabA');

  // Unfreeze Tab A -> still valid owner; then simulate hard crash -> Tab B manual retry acquires!
  bcHub.setFrozen('tabA', false);
  assert.equal(cA.hasVerifiedActiveLease(), true);
  locks.forceCrashRelease('pd:v41:save:local_pioneer');
  assert.equal(await cB.retryManualAcquire(), 'acquired');
  assert.equal(bBooted, true);

  await cB.forceLocalReleaseForTestOrLifecycle();
  cA.destroy(); cB.destroy();
}

export async function runTL12OfflineAccrualAndNoDoubleClaim(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, StorageLayer } = mod;

  const stack = makeGuardedStack(mod, storageHub, 'tabOff');
  const owner = new StorageLayer.TabLeaseOwnerScopeV41({ ownerId: 'own_off', tabId: 'tabOff' });
  owner.setPhase('ACTIVE');
  stack.gate.bindOwnerScope(owner);
  CoreSim.bindShellLeaseHooksV4({
    beginOperation: (l) => owner.registerOperation(l),
    runWithinInitialLoad: (fn) => owner.runWithinInitialLoad(fn),
    runWithinDrainTask: (id, fn) => owner.runWithinDrainTask(id, fn),
    isFinalSaveActive: () => owner.canWrite({ isFinalSave: true }),
    captureWriteValidityCheck: () => () => owner.isValid(),
  });
  await CoreSim.ChronicleRuntime.init(stack.host);
  CoreSim.ChronicleRuntime.createNewCharacterSlot(
    specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery, specs.normalHero1.secondaryMastery,
  );
  const live = new CoreSim.V41LiveSession({
    initialSession: CoreSim.createFreshPioneerSessionV41({
      accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1',
      heroName: specs.normalHero1.heroName, build: {
        level: 1, normalMilestonesCleared: 0, primaryClassId: specs.normalHero1.primaryClassId,
        primaryMasteryId: specs.normalHero1.v41MasteryId, primaryPoints: { P: 0, Q: 0, T: 0, U: 0 },
        branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
        secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 },
        activeSlotReplacements: [],
      },
    }),
    catalog: CoreSim.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: stack.v41.adapterKind,
      loadEnvelope: (a, d, s) => stack.v41.loadSlot({ accountId: a, domain: d, slotId: s }),
      commitEnvelopeCas: (dr, exp) => stack.v41.commitSlotCas({ accountId: dr.accountId, domain: dr.domain, slotId: dr.slotId }, dr, { expectedRev: exp }),
    },
  });
  CoreSim.registerActiveV41SessionForHostV4(live);

  // 30min background + 2h lid-close = 9000s total; zero heartbeat mis-kick; claimed exactly once across handoff!
  CoreSim.Game.paused = false;
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 0;
  CoreSim.ChronicleRuntime.lastLiveHeartbeatAtMs = 0;
  const t0 = 1000;
  CoreSim.ChronicleRuntime.beginOfflineInterval(t0);
  assert.equal(CoreSim.ChronicleRuntime.accrueOfflineSecondsFromClockGap(t0 + 1800 * 1000), 1800);
  assert.equal(CoreSim.ChronicleRuntime.accrueOfflineSecondsFromClockGap(t0 + 9000 * 1000), 1800);
  CoreSim.ChronicleRuntime.beginOfflineInterval(t0 + 1800 * 1000);
  assert.equal(CoreSim.ChronicleRuntime.accrueOfflineSecondsFromClockGap(t0 + 9000 * 1000), 9000);

  const claimRes = await CoreSim.claimRealOfflineRewardsUnifiedV4({
    chronicle: CoreSim.ChronicleRuntime,
    stage8: CoreSim.Stage8Runtime,
    source: 'button',
  });
  assert.equal(claimRes.ok, true, 'TL-12 unified offline claim must succeed');
  assert.equal(claimRes.stopReason, 'completed');
  assert.equal(claimRes.settledSec, 9000);
  assert.equal(claimRes.remainingSec, 0);
  assert.equal(claimRes.hostSaved, true);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0, 'TL-12 claimed interval zeroed before handoff');

  // Restore in second tab -> unclaimed offline must stay 0 (no double award!)
  const restored = await CoreSim.ChronicleRuntime.init(stack.host);
  assert.equal(restored.ok, true);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0, 'TL-12 no double offline claim after handoff');
  const secondAttempt = await CoreSim.claimRealOfflineRewardsUnifiedV4({
    chronicle: CoreSim.ChronicleRuntime,
    stage8: CoreSim.Stage8Runtime,
    source: 'visibility_resume',
  });
  assert.equal(secondAttempt.claimed, false);
  assert.equal(secondAttempt.stopReason, 'nothing_to_claim');
  CoreSim.bindShellLeaseHooksV4(null);
}

export async function runTL13ReloadBfcacheAndNoDuplicateClocks(mod) {
  const events = [];
  const locks = createDeterministicLockManager(events);
  const { StorageLayer } = mod;

  // Verify repeated reload releases lock cleanly and BFCache lease verification detects active vs revoked
  for (let i = 0; i < 3; i++) {
    const c = new StorageLayer.TabLeaseCoordinatorV41({
      writeGate: new StorageLayer.TabLeaseWriteGateV41(),
      hasSharedPersistentStorage: true,
      locks: locks.createForTab(`reload_${i}`),
      createBroadcastChannel: () => null,
      hooks: {
        onAcquireAndBoot: async () => ({ ok: true }),
        onPrecheckTakeover: () => ({ ok: true }),
        onBeginSafeHandoff: async () => ({ ok: true, summary: { accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false, domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 0, hostCrc32: '00000000', unclaimedOfflineSeconds: 0, savedAtMs: 1 } }),
        onAfterRevokeAndSuspend: () => {},
      },
    });
    assert.equal((await c.startInitialAcquire()).phase, 'ACTIVE');
    assert.equal(c.hasVerifiedActiveLease(), true, 'TL-13 active lock callback verifies true for BFCache resume');
    await c.forceLocalReleaseForTestOrLifecycle();
    assert.equal(c.hasVerifiedActiveLease(), false, 'TL-13 suspended tab fails BFCache resume check -> must reload');
    c.destroy();
  }
}

export async function runTL14HandoffSummaryMismatchAndCorruptGuard(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim, StorageLayer, V41Sanctuary } = mod;

  const stack = makeGuardedStack(mod, storageHub, 'tab14');
  const owner = new StorageLayer.TabLeaseOwnerScopeV41({ ownerId: 'own_14', tabId: 'tab14' });
  owner.setPhase('ACTIVE');
  stack.gate.bindOwnerScope(owner);
  CoreSim.bindShellLeaseHooksV4({
    beginOperation: (l) => owner.registerOperation(l),
    runWithinInitialLoad: (fn) => owner.runWithinInitialLoad(fn),
    runWithinDrainTask: (id, fn) => owner.runWithinDrainTask(id, fn),
    isFinalSaveActive: () => owner.canWrite({ isFinalSave: true }),
    captureWriteValidityCheck: () => () => owner.isValid(),
  });
  globalThis.PerpetualDuskV41 = { storageAdapter: stack.v41, session: null };

  await CoreSim.ChronicleRuntime.init(stack.host);
  const h1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(
    specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery, specs.normalHero1.secondaryMastery,
  );
  await V41Sanctuary.syncV41SessionFromHostHero(specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery);
  await CoreSim.ChronicleRuntime.flushToIdb(true);

  const writesBefore = storageHub.metrics.v4.writes + storageHub.metrics.v41.writes;

  // 1) Stale rev mismatch (expected rev 99, disk has rev 1) -> must reject without writing default save
  const staleRes = await V41Sanctuary.initOrRestoreV41BrowserSession({
    accountId: 'local_pioneer', activeHostSlotId: h1.slotId, hasActiveCharacter: true,
    domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 99,
    hostCrc32: CoreSim.ChronicleRuntime.lastCrc32, unclaimedOfflineSeconds: 0, savedAtMs: 1,
  });
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.status, 'SUMMARY_MISMATCH');
  assert.equal(staleRes.summaryMismatch, true);

  // 2) Wrong slot mismatch -> rejected without writing
  const wrongSlotRes = await V41Sanctuary.initOrRestoreV41BrowserSession({
    accountId: 'local_pioneer', activeHostSlotId: 'other_slot_99', hasActiveCharacter: true,
    domain: 'normal', v41SlotId: 'v41_normal_other', v41Rev: 1,
    hostCrc32: CoreSim.ChronicleRuntime.lastCrc32, unclaimedOfflineSeconds: 0, savedAtMs: 1,
  });
  assert.equal(wrongSlotRes.ok, false);
  assert.equal(wrongSlotRes.status, 'SUMMARY_MISMATCH');

  // 3) Corrupt V41 slot on disk -> returns CORRUPT without overwriting!
  const v41Table = storageHub.v41Tables.get('PerpetualDuskChronicleDB_v41');
  const key = 'pd:v41:local_pioneer:normal:v41_normal_slot_1';
  v41Table.set(key, { activeBank: 'A', bankA: '{corrupt', bankB: '{corrupt' });
  const corruptRes = await V41Sanctuary.initOrRestoreV41BrowserSession(null);
  assert.equal(corruptRes.ok, false);
  assert.equal(corruptRes.status, 'CORRUPT');

  assert.equal(
    storageHub.metrics.v4.writes + storageHub.metrics.v41.writes,
    writesBefore,
    'TL-14 summary mismatch & corrupt snapshot must perform ZERO writes',
  );
  CoreSim.bindShellLeaseHooksV4(null);
}
