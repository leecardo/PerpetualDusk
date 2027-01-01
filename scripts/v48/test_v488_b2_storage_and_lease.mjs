#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    contents: `
      export * as CoreSim from './src/core-sim/index.ts';
      export * as StorageLayer from './src/storage-adapter/index.ts';
      export * as DomainVault from './src/storage-adapter/v41/domainVaultV43.ts';
      export * as TauriMiniV41 from './src/storage-adapter/v41/tauriAndMiniGameV41Adapter.ts';
      export * as TauriV4 from './src/storage-adapter/v4/tauriFsV4Adapter.ts';
      export * as MemIdbV41 from './src/storage-adapter/v41/memoryAndIdbV41Adapter.ts';
      export * as IdbV4 from './src/storage-adapter/v4/indexedDbV4Adapter.ts';
      export * as ArchiveSnap from './src/storage-adapter/v41/archiveSnapshotV42.ts';
      export * as CasV41 from './src/storage-adapter/v41/casProtocolV41.ts';
      export * as LeaseGuard from './src/storage-adapter/v41/tabLeaseWriteGuardV41.ts';
      export * as LeaseCoord from './src/storage-adapter/v41/tabLeaseCoordinatorV41.ts';
      export * as LeaseUi from './src/ui-shell/controllers/v41TabLeaseUiController.ts';
      export * as WaveCoalescer from './src/core-sim/v4/hostSession/onlineWaveCoalescerV43.ts';
      export * as LeaseHooks from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts';
    `,
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'v', setup(b) {
    b.onResolve({ filter: new RegExp('^virtual:') }, a => ({ path: a.path, namespace: 'v' }));
    b.onLoad({ filter: new RegExp(''), namespace: 'v' }, () => ({ contents: 'export default {};' }));
  } }],
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const { CoreSim, StorageLayer, DomainVault, TauriMiniV41, TauriV4, MemIdbV41, IdbV4, ArchiveSnap, CasV41, LeaseGuard, LeaseCoord, LeaseUi, WaveCoalescer, LeaseHooks } = mod;

function makeBuild() {
  const pm = CoreSim.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  return {
    level: 10, normalMilestonesCleared: 0, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
    primaryPoints: { P: 1, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
  };
}
function makeStashItem(uid) {
  return {
    itemUid: uid, baseId: 'b_s1_short_sword', tier: 'normal', rarity: 'rare', itemLevel: 18, maxSockets: 2,
    sockets: [], activeRunewordId: null, remainingFp: 18, maxInitialFp: 20, corrupted: false, isNaturalT0: false,
    naturalT0AffixId: null, locked: false, affixes: [], totalGoldInvested: 0, totalDustInvested: 0,
    dropSalvageGold: 40, dropSalvageDust: 5, isTestFixture: true,
  };
}
function makeDraft(coord, rev, stash) {
  const sess = CoreSim.createFreshPioneerSessionV41({ ...coord, heroName: 'B2Hero', build: makeBuild() });
  return CoreSim.toEnvelopeDraftV41({ ...sess, rev, stash }, rev);
}

test('#4 pre-slimmed vault pointer mismatch rejects instead of wiping domain vault', () => {
  const coord = { accountId: 'acc_b2', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const d1 = makeDraft(coord, 1, [makeStashItem('it_keep_1')]);
  const c1 = DomainVault.evaluateVaultAwareCasCommitOnRecordsV43(null, null, coord, d1, { expectedRev: 0 });
  assert.equal(c1.result.status, 'COMMITTED');
  const d2Base = makeDraft(coord, 2, []);
  const { stash: _s, ...slimNoStash } = d2Base;
  const mismatchedDraft = { ...slimNoStash, vaultSha256: 'f'.repeat(64) };
  const c2 = DomainVault.evaluateVaultAwareCasCommitOnRecordsV43(c1.nextSlotRecord, c1.nextVaultRecord, coord, mismatchedDraft, { expectedRev: 1 });
  assert.equal(c2.result.status, 'INVALID_ENVELOPE');
  assert.equal(c2.result.errorCode, 'VAULT_POINTER_MISMATCH');
  assert.equal(c2.vaultChanged, false);
  assert.equal(c2.nextVaultRecord, null);
  const corruptVault = { activeBank: 'A', bankA: '{corrupt', bankB: null };
  const c3 = DomainVault.evaluateVaultAwareCasCommitOnRecordsV43(c1.nextSlotRecord, corruptVault, coord, mismatchedDraft, { expectedRev: 1 });
  assert.equal(c3.result.status, 'READONLY_RECOVERY_BLOCKED');
  const shortShaDraft = { ...slimNoStash, vaultSha256: '' };
  const c4 = DomainVault.evaluateVaultAwareCasCommitOnRecordsV43(c1.nextSlotRecord, c1.nextVaultRecord, coord, shortShaDraft, { expectedRev: 1 });
  assert.equal(c4.result.status, 'INVALID_ENVELOPE');
  assert.equal(c4.result.errorCode, 'VAULT_POINTER_MISMATCH');
});

test('#5 shared MiniGame driver serializes CAS across adapters', async () => {
  const kv = TauriMiniV41.createInMemoryMiniGameKvDriverV41();
  const coord = { accountId: 'race', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const results = await Promise.all(['a', 'b'].map(uid => new TauriMiniV41.MiniGameV41StorageAdapter(kv)
    .commitSlotCas(coord, makeDraft(coord, 1, [makeStashItem(uid)]), { expectedRev: 0 })));
  assert.equal(results.filter(r => r.status === 'COMMITTED').length, 1);
});

for (const backend of ['tauri', 'mini']) {
  test(`#5 ${backend} failed first slot pointer leaves both records retryable`, async () => {
    const coord = { accountId: 'retry', domain: 'normal', slotId: 'v41_normal_slot_1' };
    const fs = TauriMiniV41.createInMemoryDesktopFsDriverV41();
    const kv = TauriMiniV41.createInMemoryMiniGameKvDriverV41();
    const ad = backend === 'tauri' ? new TauriMiniV41.TauriFsV41StorageAdapter(fs) : new TauriMiniV41.MiniGameV41StorageAdapter(kv);
    const write = fs.writeTempAndAtomicRename.bind(fs), set = kv.setItem.bind(kv);
    fs.writeTempAndAtomicRename = (tmp, path, data) => {
      if (path.endsWith(`${coord.slotId}/pointer.json`)) throw new Error('slot failed');
      return write(tmp, path, data);
    };
    kv.setItem = (key, value) => {
      if (key.endsWith(':ptr') && key.includes(coord.slotId)) throw new Error('slot failed');
      return set(key, value);
    };
    const commit = () => ad.commitSlotCas(coord, makeDraft(coord, 1, [makeStashItem('retry')]), { expectedRev: 0 });
    await assert.rejects(commit, /slot failed/);
    fs.writeTempAndAtomicRename = write;
    kv.setItem = set;
    assert.equal((await commit()).status, 'COMMITTED');
  });
}
test('#5 Tauri/MiniGame corrupt pointer enters recovery, locks vault, and rolls back vault ptr on slot failure', async () => {
  const coord = { accountId: 'acc_t5', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const fs = TauriMiniV41.createInMemoryDesktopFsDriverV41();
  const ad = new TauriMiniV41.TauriFsV41StorageAdapter(fs);
  assert.equal((await ad.commitSlotCas(coord, makeDraft(coord, 1, [makeStashItem('v1_item')]), { expectedRev: 0 })).status, 'COMMITTED');
  assert.equal((await ad.commitSlotCas(coord, makeDraft(coord, 2, [makeStashItem('v1_item'), makeStashItem('v2_item')]), { expectedRev: 1 })).status, 'COMMITTED');
  const sDir = `saves/v41/${coord.accountId}/${coord.domain}/${coord.slotId}`;
  const vDir = `saves/v41/${coord.accountId}/${coord.domain}/__domain_vault_v43`;
  fs.files.set(`${sDir}/pointer.json`, '{corrupt_json');
  assert.equal((await ad.loadSlot(coord)).status, 'READONLY_RECOVERY');

  fs.files.set(`${sDir}/pointer.json`, JSON.stringify({ activeBank: 'B' }));
  await fs.tryAcquireLease(`${vDir}/.lease.lock`);
  assert.equal((await ad.commitSlotCas(coord, makeDraft(coord, 3, []), { expectedRev: 2 })).status, 'LEASE_CONTENTION');
  assert.equal((await ad.restoreVerifiedBackup(coord)).errorCode, 'SINGLE_WRITER_LEASE_BUSY');
  await fs.releaseLease(`${vDir}/.lease.lock`);

  const origWrite = fs.writeTempAndAtomicRename.bind(fs);
  fs.writeTempAndAtomicRename = async (tmp, target, content) => {
    if (target === `${sDir}/pointer.json`) throw new Error('SLOT_PTR_IO_FAIL');
    return origWrite(tmp, target, content);
  };
  await assert.rejects(() => ad.commitSlotCas(coord, makeDraft(coord, 3, [makeStashItem('v3_only')]), { expectedRev: 2 }));
  fs.writeTempAndAtomicRename = origWrite;
  const afterFail = await ad.loadSlot(coord);
  assert.equal(afterFail.status, 'OK');
  assert.equal(afterFail.envelope.rev, 2);
  assert.deepEqual(afterFail.envelope.stash.map(x => x.itemUid), ['v1_item', 'v2_item']);

  const fs4 = { files: new Map([[`saves/v4/a/normal/slot_1/pointer.json`, '{bad'], [`saves/v4/a/normal/slot_1/bank_A.json`, '{}']]),
    async readText(p) { return this.files.get(p) ?? null; }, async writeTempAndAtomicRename() {}, async tryAcquireLease() { return true; }, async releaseLease() {} };
  const ad4 = new TauriV4.TauriFsV4StorageAdapter(fs4);
  assert.equal((await ad4.loadSlot({ accountId: 'a', domain: 'normal', slotId: 'slot_1' })).status, 'READONLY_RECOVERY');

  // First-time vault creation (prevVault.activeBank === null) rollback on MiniGame KV + Tauri lock leak guard
  const kvStore = new Map();
  let failVaultPtr = false;
  const kv = {
    async getItem(k) { return kvStore.get(k) ?? null; },
    async setItem(k, v) { if (failVaultPtr && k.includes('vault43') && k.endsWith(':ptr')) throw new Error('KV_VAULT_PTR_FAIL'); kvStore.set(k, v); },
    async removeItem(k) { kvStore.delete(k); },
    async listKeys() { return [...kvStore.keys()]; },
  };
  const mini = new TauriMiniV41.MiniGameV41StorageAdapter(kv);
  const mc = { accountId: 'acc_mg', domain: 'normal', slotId: 'v41_normal_slot_1' };
  assert.equal((await mini.commitSlotCas(mc, makeDraft(mc, 1, []), { expectedRev: 0 })).status, 'COMMITTED');
  for (const k of [...kvStore.keys()]) if (k.includes('vault43')) kvStore.delete(k);
  failVaultPtr = true;
  await assert.rejects(() => mini.commitSlotCas(mc, makeDraft(mc, 2, [makeStashItem('dup_risk')]), { expectedRev: 1 }));
  failVaultPtr = false;
  const mgAfter = await mini.loadSlot(mc);
  assert.equal(mgAfter.status, 'OK');
  assert.equal(mgAfter.envelope.rev, 1);
  assert.deepEqual(mgAfter.envelope.stash ?? [], []);

  // Tauri withVaultAndSlotLease must release vLock if sLock acquire throws
  const fsLeak = TauriMiniV41.createInMemoryDesktopFsDriverV41();
  const adLeak = new TauriMiniV41.TauriFsV41StorageAdapter(fsLeak);
  const origAcq = fsLeak.tryAcquireLease.bind(fsLeak);
  fsLeak.tryAcquireLease = async (p) => { if (p.includes('v41_normal_slot_1')) throw new Error('SLOCK_IO_ERR'); return origAcq(p); };
  await assert.rejects(() => adLeak.commitSlotCas(coord, makeDraft(coord, 1, []), { expectedRev: 0 }));
  fsLeak.tryAcquireLease = origAcq;
  assert.equal(await fsLeak.tryAcquireLease(`${vDir}/.lease.lock`), true);
  await fsLeak.releaseLease(`${vDir}/.lease.lock`);
});

test('#11 coalesced wave flushes before SAVING and hardcore waypoint/realm rejects takeover', async () => {
  let scheduledFn = null;
  WaveCoalescer.bindOnlineWaveFlushSchedulerV43((fn) => { scheduledFn = fn; return () => { scheduledFn = null; }; });
  const gateA = new LeaseGuard.TabLeaseWriteGateV41();
  const gateB = new LeaseGuard.TabLeaseWriteGateV41();
  const holders = new Map();
  const mkLocks = (tab) => ({ async request(name, optsOrCb, maybeCb) {
    const cb = typeof optsOrCb === 'function' ? optsOrCb : maybeCb;
    const ifAvail = typeof optsOrCb === 'object' && optsOrCb?.ifAvailable;
    if (holders.has(name)) { if (ifAvail) return cb(null); return new Promise((r) => holders.get(name).waiters.push(() => r(mkLocks(tab).request(name, cb)))); }
    const entry = { tab, waiters: [] }; holders.set(name, entry);
    try { return await cb({ name }); } finally { holders.delete(name); const w = entry.waiters.shift(); if (w) w(); }
  } });
  const peers = new Set();
  const mkBc = () => () => { const ls = new Set(); const ch = { postMessage(d) { for (const p of peers) if (p !== ls) for (const fn of p) queueMicrotask(() => fn({ data: structuredClone(d) })); }, addEventListener(_, fn) { ls.add(fn); }, close() { peers.delete(ls); } }; peers.add(ls); return ch; };
  let registeredDuringFlush = null;
  const coordA = new LeaseCoord.TabLeaseCoordinatorV41({
    writeGate: gateA, hasSharedPersistentStorage: true, locks: mkLocks('A'), createBroadcastChannel: mkBc(),
    hooks: {
      onAcquireAndBoot: async (owner) => {
        LeaseHooks.bindShellLeaseHooksV4({ beginOperation: (l) => owner.registerOperation(l), runWithinDrainTask: (id, fn) => owner.runWithinDrainTask(id, fn) });
        return { ok: true };
      },
      onPrecheckTakeover: () => ({ ok: true }),
      onBeforeEnterSaving: () => LeaseHooks.runPreDrainFlushHooksV43(),
      onBeginSafeHandoff: async (owner) => { await LeaseHooks.waitForV41SettlementDrainV4(); await owner.waitForAllOperationsAndTransactions(); return { ok: true, summary: { accountId: 'local_pioneer', activeHostSlotId: '', hasActiveCharacter: false, domain: 'normal', v41SlotId: 'v41_normal_slot_1', v41Rev: 1, hostCrc32: '00000000', unclaimedOfflineSeconds: 0, savedAtMs: 1 } }; },
      onAfterRevokeAndSuspend: () => {},
    },
  });
  const coordB = new LeaseCoord.TabLeaseCoordinatorV41({
    writeGate: gateB, hasSharedPersistentStorage: true, locks: mkLocks('B'), createBroadcastChannel: mkBc(),
    hooks: { onAcquireAndBoot: async () => ({ ok: true }), onPrecheckTakeover: () => ({ ok: true }), onBeginSafeHandoff: async () => ({ ok: false }), onAfterRevokeAndSuspend: () => {} },
  });
  await coordA.startInitialAcquire();
  await coordB.startInitialAcquire();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  WaveCoalescer.scheduleOrFlushOnlineWaveTaskV43(false, () => {
    void LeaseHooks.enqueueTrackedSettlementV4('coalesced_wave', async () => { registeredDuringFlush = true; });
  });
  assert.ok(scheduledFn !== null);
  await coordB.requestTakeover();
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert.equal(registeredDuringFlush, true);
  WaveCoalescer.bindOnlineWaveFlushSchedulerV43(null);
  coordA.destroy(); coordB.destroy(); LeaseHooks.bindShellLeaseHooksV4(null);

  CoreSim.ChronicleRuntime.getStorageAdapter = () => ({ kind: 'indexeddb', isPersistentBackend: true });
  CoreSim.ChronicleRuntime.hasActiveCharacter = () => true;
  CoreSim.ChronicleRuntime.getCurrentDagNode = () => ({ depth: 0, type: 'camp' });
  CoreSim.Game.combat = { hero: { hp: 100 }, enemies: [] };
  CoreSim.ChronicleRuntime.getActiveSlot = () => ({ realm: 'hardcore', currentNodeId: 'd0_camp', battleTrackMode: 'waypoint' });
  assert.equal(LeaseUi.evaluateTakeoverPrecheckV41().ok, false);
  CoreSim.ChronicleRuntime.getActiveSlot = () => ({ realm: 'hardcore', currentNodeId: 'd0_camp', battleTrackMode: 'expedition' });
  CoreSim.Stage7Runtime.activeSpecialEncounter = { id: 'uber_echo' };
  assert.equal(LeaseUi.evaluateTakeoverPrecheckV41().ok, false);
  CoreSim.Stage7Runtime.activeSpecialEncounter = null;
  CoreSim.ChronicleRuntime.getActiveRealmObj = () => ({ activeEncounterTxV42: { runId: 'r_open' } });
  assert.equal(LeaseUi.evaluateTakeoverPrecheckV41().ok, false);
  CoreSim.ChronicleRuntime.getActiveRealmObj = () => ({});
  CoreSim.ChronicleRuntime.getCurrentDagNode = () => ({ depth: 0, type: 'camp', isDirectWaypoint: true });
  assert.equal(LeaseUi.evaluateTakeoverPrecheckV41().ok, false);
  CoreSim.ChronicleRuntime.getCurrentDagNode = () => ({ depth: 0, type: 'camp' });
});

test('#17 IndexedDB openDb recovers after failure/close and readArchiveSnapshotV42 rejects null activeBank', async () => {
  const prevIdb = globalThis.indexedDB;
  let attempts = 0;
  globalThis.indexedDB = {
    open() {
      attempts += 1;
      const req = {};
      queueMicrotask(() => {
        if (attempts === 1) { req.error = new Error('IDB_FIRST_FAIL'); req.onerror?.(); return; }
        const st = { get: () => { const r = {}; queueMicrotask(() => r.onsuccess?.()); return r; }, openCursor: () => { const r = {}; queueMicrotask(() => r.onsuccess?.()); return r; } };
        req.result = { objectStoreNames: { contains: () => true }, transaction: () => ({ objectStore: () => st }), close() {} };
        req.onsuccess?.();
      });
      return req;
    },
  };
  try {
    const a41 = new MemIdbV41.IndexedDbV41StorageAdapter();
    const c = { accountId: 'a', domain: 'normal', slotId: 'v41_normal_slot_1' };
    await assert.rejects(() => a41.loadSlot(c));
    assert.equal((await a41.loadSlot(c)).status, 'EMPTY');
    attempts = 0;
    const a4 = new IdbV4.IndexedDbV4StorageAdapter();
    await assert.rejects(() => a4.loadSlot({ accountId: 'a', domain: 'normal', slotId: 'slot_1' }));
    assert.equal((await a4.loadSlot({ accountId: 'a', domain: 'normal', slotId: 'slot_1' })).status, 'EMPTY');

    // InvalidStateError from db.transaction() must clear cached dbPromise and recover on next call
    let txCalls = 0;
    globalThis.indexedDB = {
      open() {
        const req = {};
        queueMicrotask(() => {
          const st = { get: () => { const r = {}; queueMicrotask(() => r.onsuccess?.()); return r; } };
          req.result = {
            objectStoreNames: { contains: () => true },
            transaction: () => { txCalls += 1; if (txCalls === 1) throw new Error('InvalidStateError'); return { objectStore: () => st }; },
            close() {},
          };
          req.onsuccess?.();
        });
        return req;
      },
    };
    const a41Evicted = new MemIdbV41.IndexedDbV41StorageAdapter();
    await assert.rejects(() => a41Evicted.loadSlot(c), /InvalidStateError/);
    assert.equal((await a41Evicted.loadSlot(c)).status, 'EMPTY');
  } finally {
    globalThis.indexedDB = prevIdb;
  }
  const coord = { accountId: 'a', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const sealed = CasV41.sealEnvelopeV41(makeDraft(coord, 1, []));
  const records = new Map([[`pd:v41:a:normal:v41_normal_slot_1`, { activeBank: null, bankA: null, bankB: JSON.stringify(sealed) }]]);
  assert.throws(() => ArchiveSnap.readArchiveSnapshotV42(records));
});

test('#20 SAVING phase blocks applyIntent and saveRollingBuffer without explicit writeContext', async () => {
  const gate = new LeaseGuard.TabLeaseWriteGateV41();
  const owner = new LeaseGuard.TabLeaseOwnerScopeV41({ ownerId: 'own_20', tabId: 'tab_20' });
  owner.setPhase('ACTIVE');
  gate.bindOwnerScope(owner);
  const v41 = LeaseGuard.createGuardedV41StorageAdapter(new MemIdbV41.MemoryV41StorageAdapter(), gate);
  const host = StorageLayer.createV4BackedPlatformStorageAdapter(
    StorageLayer.createGuardedV4StorageAdapter(new StorageLayer.MemoryV4StorageAdapter(), gate),
    { accountId: 'acc_20', writeGate: gate },
  );
  const op = owner.registerOperation('drain_20');
  owner.setPhase('SAVING');
  const coord = { accountId: 'acc_20', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const slim = CasV41.sealEnvelopeV41(makeDraft(coord, 1, []));
  const intent = { expectedHash: null, next: slim, receipt: { transactionId: 'tx_20', payloadHash: 'h_20', accountId: 'acc_20', domain: 'normal', slotId: 'v41_normal_slot_1', characterId: 'c1', runOrBatchId: 'r1', phase: 'p1', sequence: 1, hostRevision: 1, v41Revision: 0, status: 'pending' } };
  const bundle = { slots: [], realms: {}, itemsLedger: {}, activeSlotId: '', v44CleanRosterMigrated: true, bufferTag: 'A', checksumCrc32: '00000000', savedAt: 1, schemaVersion: 4 };
  await owner.runWithinDrainTask(op.taskId, async () => {
    await assert.rejects(() => v41.applyIntent(intent, false, () => true));
    assert.equal(await host.saveRollingBuffer('A', bundle), false);
    assert.equal(await host.saveSlot('slot_1', {}), false);
    await assert.rejects(() => v41.wipeAllSlots(), /LEASE_CONTENTION/);
    const okReceipt = await v41.applyIntent(intent, false, () => true, { scope: owner, drainTaskId: op.taskId });
    assert.equal(okReceipt.transactionId, 'tx_20');
    assert.equal(await host.saveRollingBuffer('A', bundle, undefined, { scope: owner, drainTaskId: op.taskId }), true);
  });
  op.complete();
});
