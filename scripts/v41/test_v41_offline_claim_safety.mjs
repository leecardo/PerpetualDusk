#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Offline Claim Safety & Fault-Injection Regression Suite (v4.1.0.17 / R01)
 * Verifies:
 *  1) Batch-1 failure (STALE_REV / IDB abort / lease revoked) -> unclaimed seconds untouched, zero half-baked write
 *  2) Mid-batch (4th of 6) failure + retry -> exact partial deduction, zero replay, identical total output to no-fault baseline
 *  3) Double-click #btnClaimRealOffline + concurrent visibilitychange -> single-flight executes exactly once
 *  4) Stash already-full & mid-batch capacity hit -> deterministic stop, remaining seconds preserved, clean resume
 *  5) Cross-tab handoff (full & partial) -> claimed portion never double-awarded, remainder safely resumed
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildMultiHeroFixtureSpecs,
  createInstrumentedStorageHub,
  createTestStashEquipmentV41,
} from './tab_lease_test_fixtures.mjs';
import { makeGuardedStack } from './tab_lease_scenarios_a.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-offline-claim-'));
  const entryTs = path.join(tmpDir, 'entry.ts');
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  fs.writeFileSync(
    entryTs,
    [
      `export * as StorageLayer from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CeremonyUi from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/ceremonyAndStageUiController.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outMjs}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function createEventableDomEnv() {
  const docListeners = new Map();
  const winListeners = new Map();
  const elementsById = new Map();
  const makeEl = (id = '') => {
    const listeners = new Map();
    const classes = new Set();
    const el = {
      id, textContent: '', innerHTML: '', value: '', checked: false, disabled: false,
      style: { setProperty() {} }, dataset: {}, children: [],
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      setAttribute() {}, getAttribute: () => null, removeAttribute() {},
      appendChild: () => el, replaceChildren() {}, remove() {},
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatch(type, ev) { for (const fn of [...(listeners.get(type) ?? [])]) fn(ev); },
      querySelector: () => el, querySelectorAll: () => [], closest: () => null, contains: () => false,
      getContext: () => null, focus() {}, select() {},
    };
    if (id) elementsById.set(id, el);
    return el;
  };
  const dummy = makeEl('dummy');
  const doc = {
    hidden: false, visibilityState: 'visible', documentElement: dummy, body: dummy,
    getElementById: (id) => elementsById.get(id) ?? makeEl(id),
    querySelector: () => dummy, querySelectorAll: () => [],
    addEventListener(type, fn) { if (!docListeners.has(type)) docListeners.set(type, new Set()); docListeners.get(type).add(fn); },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatch(type, ev = {}) { for (const fn of [...(docListeners.get(type) ?? [])]) fn(ev); },
    createElement: () => makeEl(),
  };
  const win = {
    addEventListener(type, fn) { if (!winListeners.has(type)) winListeners.set(type, new Set()); winListeners.get(type).add(fn); },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    location: { reload() {} },
  };
  globalThis.document = doc;
  globalThis.window = win;
  return { doc, win };
}

function makeFreshBuild(spec) {
  return {
    level: 25, normalMilestonesCleared: 2, primaryClassId: spec.primaryClassId,
    primaryMasteryId: spec.v41MasteryId, primaryPoints: { P: 8, Q: 8, T: 2, U: 2 },
    branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 30, dex: 20, vit: 30, ene: 20 }, activeSlotReplacements: [],
  };
}

function bindActiveOwner(mod, stack, ownerId = 'own_off', tabId = 'tab_off') {
  const owner = new mod.StorageLayer.TabLeaseOwnerScopeV41({ ownerId, tabId });
  owner.setPhase('ACTIVE');
  stack.gate.bindOwnerScope(owner);
  mod.CoreSim.bindShellLeaseHooksV4({
    beginOperation: (l) => owner.registerOperation(l),
    isActiveForNewWork: () => owner.isValid() && owner.getPhase() === 'ACTIVE',
    isFinalSaveActive: () => owner.canWrite({ isFinalSave: true }),
    runWithinInitialLoad: (fn) => owner.runWithinInitialLoad(fn),
    runWithinDrainTask: (id, fn) => owner.runWithinDrainTask(id, fn),
    captureWriteValidityCheck: () => (owner.isValid() ? () => owner.isValid() : null),
  });
  return owner;
}

async function setupOfflineHarness(mod, opts = {}) {
  const events = [];
  const storageHub = opts.storageHub ?? createInstrumentedStorageHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { CoreSim } = mod;
  const stack = makeGuardedStack(mod, storageHub, opts.tabTag ?? 'tabA');
  const owner = bindActiveOwner(mod, stack, opts.ownerId ?? 'own_a', opts.tabTag ?? 'tabA');

  CoreSim.Game.paused = false;
  CoreSim.Game.filter = {
    ignoreWhite: false, salvageWhite: false, salvageMagic: false,
    salvageLowRare: false, salvageRare: false, autoStashValuableBases: false,
  };
  CoreSim.clearV41SettlementFailureV4();
  CoreSim.clearLastHostFlushErrorV4();
  await CoreSim.ChronicleRuntime.init(stack.host);
  if (!CoreSim.ChronicleRuntime.hasActiveCharacter()) {
    const slot = CoreSim.ChronicleRuntime.createNewCharacterSlot(
      specs.normalHero1.heroName, specs.normalHero1.realm,
      specs.normalHero1.primaryMastery, specs.normalHero1.secondaryMastery,
    );
    slot.level = 25;
  }
  await CoreSim.ChronicleRuntime.waitForPendingHostSaves();

  let casCommitCount = 0;
  const faultController = { staleOnCall: null, throwOnCall: null, revokeOnCall: null };
  const baseSession = CoreSim.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1',
    heroName: specs.normalHero1.heroName, build: makeFreshBuild(specs.normalHero1), rngSeed: 20261217,
  });
  const initialSession = { ...baseSession, inventory: opts.inventory ?? baseSession.inventory, stash: opts.stash ?? baseSession.stash };

  const live = new CoreSim.V41LiveSession({
    initialSession,
    catalog: CoreSim.FORMAL_CATALOG_V41,
    captureWriteToken: () => (owner.isValid() ? () => owner.isValid() : null),
    gateway: {
      adapterKind: stack.v41.adapterKind,
      loadEnvelope: (a, d, s) => stack.v41.loadSlot({ accountId: a, domain: d, slotId: s }),
      commitEnvelopeCas: async (dr, exp) => {
        casCommitCount += 1;
        if (faultController.revokeOnCall === casCommitCount) {
          faultController.revokeOnCall = null;
          owner.revoke();
        }
        if (faultController.staleOnCall === casCommitCount) {
          faultController.staleOnCall = null;
          return { status: 'STALE_REV', currentRev: exp + 1, errorCode: 'STALE_REV' };
        }
        if (faultController.throwOnCall === casCommitCount) {
          faultController.throwOnCall = null;
          throw new Error('IDB_WRITE_ABORTED');
        }
        return stack.v41.commitSlotCas({ accountId: dr.accountId, domain: dr.domain, slotId: dr.slotId }, dr, { expectedRev: exp });
      },
    },
  });
  CoreSim.registerActiveV41SessionForHostV4(live);
  if (opts.seedToStorage) {
    const draft = CoreSim.toEnvelopeDraftV41(live.getSession(), 0);
    await stack.v41.commitSlotCas({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' }, draft, { expectedRev: 0 });
  }
  return { events, storageHub, stack, owner, live, faultController, getCasCalls: () => casCommitCount };
}

function snapshotSessionRewards(mod, live) {
  const s = live.getSession();
  const world = mod.CoreSim.ChronicleRuntime.v4Session.liveWorld;
  return {
    rev: s.rev,
    claimWatermark: s.claimWatermark,
    wallet: s.wallet,
    inventoryUids: s.inventory.map((x) => `${x.itemUid}:${x.baseId}:${x.rarity}`),
    stashUids: (s.stash ?? []).map((x) => `${x.itemUid}:${x.baseId}:${x.rarity}`),
    rng: s.runtime.rng,
    v4XpGained: world.xpGained,
    v4Frame: world.frame,
  };
}

async function testScenario1Batch1FailuresPreserveUnclaimed(mod) {
  const { CoreSim } = mod;
  // 1a) STALE_REV on batch 1
  const h1 = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  const hostWritesBefore = h1.storageHub.metrics.v4.writes;
  h1.faultController.staleOnCall = 1;
  const rStale = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rStale.ok, false);
  assert.equal(rStale.claimed, false);
  assert.equal(rStale.stopReason, 'storage_error');
  assert.equal(rStale.errorCode, 'STALE_REV');
  assert.equal(rStale.settledBatches, 0);
  assert.equal(rStale.settledSec, 0);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 7200, '1a: STALE_REV must not zero unclaimed seconds');
  assert.equal(h1.live.getSession().claimWatermark, 0);
  assert.equal(h1.storageHub.metrics.v4.writes, hostWritesBefore, '1a: zero host writes on batch-1 failure');

  // 1b) IDB exception on batch 1
  h1.faultController.throwOnCall = h1.getCasCalls() + 1;
  const rIdb = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rIdb.ok, false);
  assert.equal(rIdb.claimed, false);
  assert.equal(rIdb.stopReason, 'storage_error');
  assert.equal(rIdb.errorCode, 'IDB_WRITE_ABORTED');
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 7200, '1b: IDB abort must preserve unclaimed seconds');
  assert.equal(h1.live.getSession().claimWatermark, 0);

  // 1c) Lease revoked before batch 1
  h1.owner.revoke();
  const v41WritesBefore = h1.storageHub.metrics.v41.writes;
  const rLease = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rLease.ok, false);
  assert.equal(rLease.claimed, false);
  assert.equal(rLease.stopReason, 'lease_revoked');
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 7200, '1c: revoked lease must preserve unclaimed seconds');
  assert.equal(h1.storageHub.metrics.v41.writes, v41WritesBefore, '1c: zero V41 writes when lease revoked');

  // 1d) Mid-batch lease revocation on batch 4 of 6 -> stops after 3 batches, zero post-revoke host flush
  const hMidRevoke = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  const hostBeforeRev = hMidRevoke.storageHub.metrics.v4.writes;
  hMidRevoke.faultController.revokeOnCall = hMidRevoke.getCasCalls() + 4;
  const rMidRev = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rMidRev.ok, false);
  assert.equal(rMidRev.stopReason, 'lease_revoked');
  assert.equal(rMidRev.settledBatches, 3);
  assert.equal(rMidRev.settledSec, 3600);
  assert.equal(rMidRev.hostSaved, false);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 3600);
  assert.equal(hMidRevoke.storageHub.metrics.v4.writes, hostBeforeRev, '1d: zero host writes after lease revocation');
  CoreSim.bindShellLeaseHooksV4(null);
}

async function testScenario2MidBatchFailureAndExactRetryParity(mod) {
  const { CoreSim } = mod;
  // No-fault baseline (7200s = 6 batches)
  const baseH = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  const baseRes = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(baseRes.ok, true);
  assert.equal(baseRes.stopReason, 'completed');
  assert.equal(baseRes.settledBatches, 6);
  assert.equal(baseRes.settledSec, 7200);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0);
  const baselineSnap = snapshotSessionRewards(mod, baseH.live);

  // Fault-injected run: batch 4 of 6 fails with STALE_REV, then retries!
  const faultH = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  faultH.faultController.staleOnCall = 4;
  const firstRes = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(firstRes.ok, false);
  assert.equal(firstRes.claimed, true);
  assert.equal(firstRes.stopReason, 'storage_error');
  assert.equal(firstRes.settledBatches, 3);
  assert.equal(firstRes.totalBatches, 6);
  assert.equal(firstRes.settledSec, 3600);
  assert.equal(firstRes.remainingSec, 3600);
  assert.equal(firstRes.hostSaved, true);
  assert.equal(faultH.live.getSession().claimWatermark, 3);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 3600);

  // Retry remaining 3600s -> must match no-fault baseline identically!
  const retryRes = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(retryRes.ok, true);
  assert.equal(retryRes.stopReason, 'completed');
  assert.equal(retryRes.settledBatches, 3);
  assert.equal(retryRes.totalBatches, 3);
  assert.equal(retryRes.settledSec, 3600);
  assert.equal(retryRes.remainingSec, 0);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0);
  assert.deepEqual(snapshotSessionRewards(mod, faultH.live), baselineSnap, 'Scenario 2: retry total output must match no-fault baseline identically');

  // Verify newly accrued seconds during async settlement are NOT swallowed
  const accrueH = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 2400;
  const pause = accrueH.storageHub.pauseNextWrite('v41');
  const pClaim = CoreSim.claimRealOfflineRewardsUnifiedV4();
  await pause.started;
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds += 45;
  pause.complete();
  const rAcc = await pClaim;
  assert.equal(rAcc.ok, true);
  assert.equal(rAcc.settledSec, 2400);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 45, 'Scenario 2: newly accrued seconds during async claim must be preserved');
  CoreSim.bindShellLeaseHooksV4(null);
}

async function testScenario3SingleFlightDoubleClickAndVisibility(mod, env) {
  const { CoreSim, UiShell } = mod;
  const h = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 3600; // 3 batches
  CoreSim.ChronicleRuntime.lastLiveHeartbeatAtMs = Date.now();
  mod.CeremonyUi.attachStageAndChronicleUiExtensions();
  CoreSim.Stage8Runtime.bindStage8Events();

  const pause = h.storageHub.pauseNextWrite('v41');
  const modalBody = env.doc.getElementById('offlineModalBody');
  const fakeBtn = { closest: (sel) => (sel === '#btnClaimRealOffline' ? {} : null) };

  // Trigger #btnClaimRealOffline twice + visibilitychange concurrently while batch 1 is paused!
  modalBody.dispatch('click', { target: fakeBtn });
  await pause.started;
  assert.equal(CoreSim.isOfflineClaimInFlightV4(), true, 'Scenario 3: in-flight mutex must be active');

  modalBody.dispatch('click', { target: fakeBtn });
  env.doc.hidden = false;
  env.doc.dispatch('visibilitychange');
  const directDup = await CoreSim.claimRealOfflineRewardsUnifiedV4({ source: 'manual' });
  assert.equal(directDup.skippedInFlight, true);
  assert.equal(directDup.stopReason, 'in_flight');

  pause.complete();
  await CoreSim.waitForV41SettlementDrainV4();
  await CoreSim.ChronicleRuntime.waitForPendingHostSaves();
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(CoreSim.isOfflineClaimInFlightV4(), false);
  assert.equal(h.live.getSession().claimWatermark, 3, 'Scenario 3: concurrent triggers must execute exactly 3 batches once');
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0);
  CoreSim.bindShellLeaseHooksV4(null);
}

async function testScenario4StashCapacityAlreadyFullAndMidway(mod) {
  const { CoreSim } = mod;
  // 4a) Already full (500 stash items)
  const fullStash = Array.from({ length: 500 }, (_, i) => createTestStashEquipmentV41(`full_${i}`));
  const hFull = await setupOfflineHarness(mod, { stash: fullStash });
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  const walletBefore = hFull.live.getSession().wallet;
  const rFull = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rFull.ok, false);
  assert.equal(rFull.claimed, false);
  assert.equal(rFull.stopReason, 'stash_full');
  assert.equal(rFull.settledBatches, 0);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 7200, '4a: already-full stash must NOT zero unclaimed seconds');
  assert.deepEqual(hFull.live.getSession().wallet, walletBefore);

  // 4b) Mid-way hitting 500: bag=48 (full), stash=499 (1 slot left). Batch 0 drops 1 item -> stash=500 -> stops cleanly!
  const fullBag = Array.from({ length: CoreSim.BAG_CAPACITY_V41 }, (_, i) => createTestStashEquipmentV41(`bag_${i}`));
  const almostFullStash = Array.from({ length: 499 }, (_, i) => createTestStashEquipmentV41(`st_${i}`));
  const hMid = await setupOfflineHarness(mod, { inventory: fullBag, stash: almostFullStash });
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200; // 6 batches
  const rMid = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rMid.ok, false);
  assert.equal(rMid.claimed, true);
  assert.equal(rMid.stopReason, 'stash_full');
  assert.equal(rMid.settledBatches, 1);
  assert.equal(rMid.settledSec, 1200);
  assert.equal(rMid.remainingSec, 6000);
  assert.equal(hMid.live.getSession().stash.length, 500, '4b: stash hits exactly 500 and halts');
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 6000, '4b: remaining 5 batches preserved');

  // Clean stash (salvage/clear 10 items via fresh session view synced to storage) & resume remaining 6000s
  const curS = hMid.live.getSession();
  const cleaned = { ...curS, stash: curS.stash.slice(0, 490) };
  const resumedLive = new CoreSim.V41LiveSession({
    initialSession: cleaned,
    catalog: CoreSim.FORMAL_CATALOG_V41,
    captureWriteToken: () => (hMid.owner.isValid() ? () => hMid.owner.isValid() : null),
  });
  CoreSim.registerActiveV41SessionForHostV4(resumedLive);
  const rResume = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rResume.ok, true);
  assert.equal(rResume.stopReason, 'completed');
  assert.equal(rResume.settledBatches, 5);
  assert.equal(rResume.settledSec, 6000);
  assert.equal(resumedLive.getSession().claimWatermark, 6);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0);
  CoreSim.bindShellLeaseHooksV4(null);
}

async function testScenario5CrossTabHandoffPartialAndNoReplay(mod) {
  const { CoreSim } = mod;
  // Baseline 7200s
  const baseH = await setupOfflineHarness(mod);
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  await CoreSim.claimRealOfflineRewardsUnifiedV4();
  const baseline = snapshotSessionRewards(mod, baseH.live);

  // Tab A claims 3 of 6 batches, batch 4 hits IDB error; host saves remaining 3600s; then Tab B takes over!
  const sharedHub = createInstrumentedStorageHub([]);
  const tabA = await setupOfflineHarness(mod, { storageHub: sharedHub, tabTag: 'tabA', ownerId: 'own_a' });
  CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 7200;
  tabA.faultController.throwOnCall = 4;
  const rA = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rA.settledBatches, 3);
  assert.equal(rA.remainingSec, 3600);
  assert.equal(rA.hostSaved, true);
  tabA.owner.revoke();

  // Tab B acquires fresh owner scope, reloads BOTH host and V4.1 from sharedHub!
  const stackB = makeGuardedStack(mod, sharedHub, 'tabB');
  const ownerB = bindActiveOwner(mod, stackB, 'own_b', 'tabB');
  const initB = await CoreSim.ChronicleRuntime.init(stackB.host);
  assert.equal(initB.ok, true);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 3600, 'Scenario 5: Tab B reads exact remaining 3600s');

  const loadedV41 = await stackB.v41.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' });
  assert.equal(loadedV41.status, 'OK');
  assert.equal(loadedV41.envelope.claimWatermark, 3);
  const liveB = new CoreSim.V41LiveSession({
    initialSession: CoreSim.sessionFromEnvelopeV41(loadedV41.envelope),
    catalog: CoreSim.FORMAL_CATALOG_V41,
    captureWriteToken: () => (ownerB.isValid() ? () => ownerB.isValid() : null),
    gateway: {
      adapterKind: stackB.v41.adapterKind,
      loadEnvelope: (a, d, s) => stackB.v41.loadSlot({ accountId: a, domain: d, slotId: s }),
      commitEnvelopeCas: (dr, exp) => stackB.v41.commitSlotCas({ accountId: dr.accountId, domain: dr.domain, slotId: dr.slotId }, dr, { expectedRev: exp }),
    },
  });
  CoreSim.registerActiveV41SessionForHostV4(liveB);

  const rB = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rB.ok, true);
  assert.equal(rB.settledBatches, 3);
  assert.equal(rB.settledSec, 3600);
  assert.equal(rB.remainingSec, 0);
  assert.equal(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0);

  const finalB = snapshotSessionRewards(mod, liveB);
  assert.equal(finalB.claimWatermark, baseline.claimWatermark);
  assert.deepEqual(finalB.wallet, baseline.wallet, 'Scenario 5: Tab A + Tab B wallet must match no-fault baseline');
  assert.deepEqual(finalB.inventoryUids, baseline.inventoryUids, 'Scenario 5: zero duplicate/missing inventory items across handoff');
  assert.deepEqual(finalB.stashUids, baseline.stashUids, 'Scenario 5: zero duplicate/missing stash items across handoff');
  assert.deepEqual(finalB.rng, baseline.rng, 'Scenario 5: RNG stream parity preserved across handoff');

  // Repeated claim in Tab B -> must be a no-op
  const rReplay = await CoreSim.claimRealOfflineRewardsUnifiedV4();
  assert.equal(rReplay.claimed, false);
  assert.equal(rReplay.stopReason, 'nothing_to_claim');
  CoreSim.bindShellLeaseHooksV4(null);
}

async function main() {
  const env = createEventableDomEnv();
  const { tmpDir, outMjs } = buildBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    const cases = [
      ['OC-01 Batch-1 Failures (STALE_REV / IDB / Lease)', () => testScenario1Batch1FailuresPreserveUnclaimed(mod)],
      ['OC-02 Mid-Batch (4/6) Failure + Exact Retry Parity', () => testScenario2MidBatchFailureAndExactRetryParity(mod)],
      ['OC-03 Single-Flight Double-Click + VisibilityChange', () => testScenario3SingleFlightDoubleClickAndVisibility(mod, env)],
      ['OC-04 Stash Full & Mid-Way Capacity Stop/Resume', () => testScenario4StashCapacityAlreadyFullAndMidway(mod)],
      ['OC-05 Cross-Tab Handoff Partial Resume & No Replay', () => testScenario5CrossTabHandoffPartialAndNoReplay(mod)],
    ];
    for (const [label, fn] of cases) {
      mod.UiShell.resetTabLeaseUiControllerForTest();
      await fn();
      console.log(`  [PASS] ${label}`);
    }
    console.log(`[V4.1 Offline Claim Safety Suite GREEN] ${cases.length}/${cases.length} fault-injection groups PASSED.`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[Offline Claim Safety Suite FAILED]', err);
  process.exit(1);
});
