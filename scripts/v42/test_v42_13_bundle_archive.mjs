import assert from 'node:assert/strict';
import { makeEquipment } from './equipmentFixFixtures.mjs';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const tmp = mkdtempSync(join(tmpdir(), 'pd-bundle-'));
let api;
try {
  const outfile = join(tmp, 'bundle.cjs');
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({ platform: 'node', bundle: true, outfile,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: { resolveDir: process.cwd(), contents: `
      export * from './src/core-sim/v4/itemization/intentPlannerV41';
      export { ALL_90_ITEM_BASES_V41 } from './src/core-sim/v4/itemization/index';
      export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
      export * from './src/core-sim/v4/foundation/cryptoSha256';
      export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
      export * from './src/storage-adapter';
      export * from './src/storage-adapter/v41/bundleArchiveCodecV42';
      export * from './src/storage-adapter/v41/bundleArchiveV42';
      export * from './src/storage-adapter/v41/crossStoreV42';` } });
  api = createRequire(import.meta.url)(outfile);
} finally { rmSync(tmp, { recursive: true }); }

const sharedStashes = {
  normal: [makeEquipment(api, 'light_boot', 'normal:shared:stash')],
  expert: [makeEquipment(api, 'light_boot', 'expert:shared:stash')],
};
const vaults = ['expert', 'normal'].map(domain => api.sealDomainVaultV43({
  magic: api.V43_DOMAIN_VAULT_MAGIC, schemaVersion: api.V43_DOMAIN_VAULT_SCHEMA,
  accountId: 'local_pioneer', domain, vaultRev: 1,
  itemsSha256: api.computeCachedStashSha256V43(sharedStashes[domain]),
  stash: sharedStashes[domain],
}));
function envelope(domain, index) {
  const session = api.createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain,
    slotId: `v41_${domain}_slot_${index}`, heroName: `先驱${domain}${index}`, seed: 42 + index, createdLogicalMs: 70 + index,
    build: { level: 1, normalMilestonesCleared: 0, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
      primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [] } });
  const split = api.stripInlineStashToSlimDraftV43({ ...api.toEnvelopeDraftV41(session, 1), claimWatermark: 6,
    inventory: [makeEquipment(api, 'ring', `${domain}:${index}:bag`)],
    equippedBySlot: { mainHand: makeEquipment(api, 'one_hand_sword', `${domain}:${index}:equipped`) },
    stash: sharedStashes[domain],
    wallet: { ...session.wallet, gold: 321, worldstoneEmbers: 7 },
    offlinePlan: { firstClaimId: 6, seconds: 120, batches: 3, done: 1, areaLevel: 85, frames: 125 } });
  return api.sealEnvelopeV41(split.slimDraft);
}
const envelopes = [envelope('normal', 1), envelope('normal', 2), envelope('expert', 2)];
const hostData = {
  slots: envelopes.map(env => ({ slotId: `host_${env.domain}_${env.slotId}`, realm: env.domain === 'expert' ? 'hardcore' : 'softcore',
    seasonId: 'pioneer_s1', heroName: env.heroMeta.heroName, primaryMastery: 'zealot_penitent',
    _v41SlotId: env.slotId, _v41CreatedLogicalMs: env.heroMeta.createdLogicalMs, level: 1,
    currentNodeId: 'wp_a1_crypt', clearedDifficulties: ['normal'], waveProgressV42: { waveNumber: 3, commitSequence: 9 } })),
  realms: {
    'softcore:pioneer_s1': { realmKey: 'softcore:pioneer_s1', pandemonium: { keys: { terror: 2 }, worldEventPct: 88 },
      encounterFixture: { characterId: `${envelopes[0].slotId}:71`, checkpoint: { life: 31, frame: 100 }, phase: 'pending_reward' },
      entitlementFixture: { id: 'first-clear:1', claimed: false, item: { itemUid: 'fixed-reward:1', roll: 123 } },
      offlineFixture: { nextWaveNumber: 4, consumedSeconds: 125, rngStart: envelopes[0].runtime.rng } },
    'hardcore:pioneer_s1': { realmKey: 'hardcore:pioneer_s1', pandemonium: { despairSigils: 3 } },
  },
  itemsLedger: {}, activeSlotId: '', offlineAck: { batch1: 6 }, unclaimedOfflineSeconds: 240,
};
hostData.activeSlotId = hostData.slots[1].slotId;
const code = api.encodeBundleArchiveV42(hostData, envelopes, vaults);
const payload = api.decodeBundleArchiveV42(code);
assert.deepEqual(payload.host, hostData);
assert.deepEqual(payload.envelopes, [...envelopes].sort((a, b) => `${a.domain}:${a.slotId}`.localeCompare(`${b.domain}:${b.slotId}`)));

async function fixture(seed = false, kind = 'indexeddb') {
  const db = api.createSimulatedIdbHostV41();
  const backend = db.createBackend();
  const adapter = kind === 'memory' ? new api.MemoryV41StorageAdapter() : new api.IndexedDbV41StorageAdapter(backend);
  const core = seed ? hostData : { slots: [], realms: {}, itemsLedger: {}, activeSlotId: '', offlineAck: {}, unclaimedOfflineSeconds: 0 };
  if (seed) for (const env of envelopes) assert.equal((await adapter.commitSlotCas(env, { ...env, stash: sharedStashes[env.domain] }, { expectedRev: 0 })).status, 'COMMITTED');
  const checksumCrc32 = api.archiveHostCrcV42(core);
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 10, checksumCrc32, schemaVersion: 4, v44CleanRosterMigrated: true }) };
  const io = { adapterKind: 'indexeddb', readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; } };
  const bridge = receipts => api.createV4BackedPlatformStorageAdapter(io, { receipts });
  const host = bridge(adapter);
  async function cold() {
    const reader = kind === 'memory' ? adapter : new api.IndexedDbV41StorageAdapter(db.createBackend());
    const restored = await api.tryRestoreRollingBuffersV4(bridge(reader));
    assert.ok(restored.restored, restored.errorCode);
    const states = await reader.readArchiveSnapshot();
    return { host: api.archiveHostV42(restored.bundle), envelopes: states.envelopes, savedAt: restored.bundle.savedAt };
  }
  const run = (raw = code, valid = () => true, confirm = () => true) => api.importBundleArchiveV42(host, adapter, raw, valid, confirm);
  return { db, backend, adapter, banks, host, io, bridge, cold, run };
}
const source = await fixture(true);
assert.equal(await api.exportBundleArchiveV42(source.host, source.adapter, () => true), code);
for (const kind of ['memory', 'indexeddb']) {
  const target = await fixture(false, kind);
  const bundle = await target.run();
  assert.equal(bundle.savedAt, 11);
  assert.deepEqual(api.decodeBundleArchiveV42(await api.exportBundleArchiveV42(target.host, target.adapter, () => true)), payload);
  for (let i = 0; i < 3; i++) {
    const loaded = await target.cold();
    assert.deepEqual(loaded.host, hostData);
    assert.deepEqual([...loaded.envelopes].sort((a, b) => a.slotId.localeCompare(b.slotId)), [...envelopes].sort((a, b) => a.slotId.localeCompare(b.slotId)));
  }
  await target.run(); // An identical archive is safe to replay; no re-sealing or reward re-roll.
  assert.equal((await target.cold()).savedAt, 12);
}
console.log('F02 / M18: normal + expert + secondary slots, maps, equipment, wallet, RNG, checkpoints, rights and offline watermarks round-trip');

const realmOnly = { slots: [], realms: { 'softcore:pioneer_s1': { pandemonium: { pendingRight: { id: 'retained' } } } },
  itemsLedger: {}, activeSlotId: '', offlineAck: {}, unclaimedOfflineSeconds: 0 };
const realmOnlyTarget = await fixture();
await realmOnlyTarget.run(api.encodeBundleArchiveV42(realmOnly, []));
assert.deepEqual((await realmOnlyTarget.cold()).host, realmOnly);
assert.equal((await realmOnlyTarget.cold()).envelopes.length, 0);
function mutate(change, rehash = true) {
  const value = structuredClone(payload);
  change(value);
  if (rehash) { const { sha256: _, ...rest } = value; value.sha256 = api.sha256CanonicalV4(rest); }
  return api.BUNDLE_PREFIX_V42 + Buffer.from(JSON.stringify(value)).toString('base64');
}
for (const raw of [
  'PD-CHRONICLE-V2-AAAA', 'D2CHRONICLE-V2-AAAA', api.encodeChronicleArchiveStringV4(hostData).code,
  mutate(v => { v.host.slots[0].heroName = 'tampered'; }, false),
  mutate(v => { v.envelopes[0].wallet.gold++; }),
  mutate(v => { v.host.slots.push(v.host.slots[0]); }),
  mutate(v => { v.envelopes.push(v.envelopes[0]); }),
  mutate(v => { v.host.slots[1]._v41SlotId = v.host.slots[0]._v41SlotId; }),
  mutate(v => { v.accountId = 'foreign'; }),
  mutate(v => { v.host.activeSlotId = 'missing'; }),
  mutate(v => { delete v.host.realms['hardcore:pioneer_s1']; }),
  mutate(v => { v.host.realms['softcore:pioneer_s1']._v41LatestSlotId = 'missing'; }),
  mutate(v => { v.host.itemsLedger.bad = { uid: 'bad', ownerScope: 'char:missing:dirty_bag' }; }),
  mutate(v => { v.host.slots[2].isFallenHardcore = true; }),
  mutate(v => { v.envelopes[0] = api.sealEnvelopeV41({ ...v.envelopes[0], runtime: { ...v.envelopes[0].runtime, frame: -1 } }); }),
]) {
  const x = await fixture();
  const before = await x.cold();
  await assert.rejects(x.run(raw));
  assert.deepEqual(await x.cold(), before);
}
const legacyHost = structuredClone(hostData);
for (const slot of legacyHost.slots) { delete slot._v41CreatedLogicalMs; delete slot.waveProgressV42; }
for (const realm of Object.values(legacyHost.realms)) { delete realm.encounterFixture; delete realm.entitlementFixture; delete realm.offlineFixture; }
const legacyCode = api.encodeBundleArchiveV42(legacyHost, envelopes.map(env => { const { offlinePlan: _, ...old } = env; return api.sealEnvelopeV41(old); }));
const legacyTarget = await fixture();
await legacyTarget.run(legacyCode);
assert.equal((await legacyTarget.cold()).host.slots[0].waveProgressV42, undefined);
assert.equal((await legacyTarget.cold()).host.realms['softcore:pioneer_s1'].encounterFixture, undefined);
console.log('M18: bad hashes, malformed structure, duplicate coordinates, broken references and old missing optional fields');

for (const cut of ['prepare', 'prepared', 'host', 'host-written', 'corrupt', 'lease', 'publish', 'ack', 'post-publish-lease']) {
  const x = await fixture();
  const apply = x.adapter.applyIntent.bind(x.adapter);
  const write = x.io.writeRollingBankV4;
  let valid = true;
  x.adapter.applyIntent = async (intent, publish, check) => {
    if (cut === (publish ? 'publish' : 'prepare')) throw Error(cut);
    const result = await apply(intent, publish, check);
    if (!publish && cut === 'prepared') throw Error(cut);
    if (publish && cut === 'ack') throw Error('lost ACK');
    if (publish && cut === 'post-publish-lease') valid = false;
    return result;
  };
  x.io.writeRollingBankV4 = async (...args) => {
    if (cut === 'host') return false;
    if (cut === 'lease') valid = false;
    if (cut === 'corrupt') { x.banks[args[1]] = '{}'; return true; }
    const result = await write(...args);
    if (cut === 'host-written') throw Error(cut);
    return result;
  };
  const attempt = x.run(code, () => valid);
  if (cut === 'ack') await attempt;
  else await assert.rejects(attempt);
  const published = ['ack', 'post-publish-lease'].includes(cut);
  for (let i = 0; i < 3; i++) {
    const cold = await x.cold();
    assert.equal(cold.savedAt, published ? 11 : 10);
    assert.equal(cold.host.slots.length, published ? 3 : 0);
    assert.equal(cold.envelopes.length, published ? 3 : 0, 'never partially publish envelopes');
  }
  x.adapter.applyIntent = apply;
  x.io.writeRollingBankV4 = write;
  if (!published) await x.run();
  const { pendingV42: intent, ...bundle } = JSON.parse(x.banks.B);
  assert.equal((await api.commitCrossStoreV42(x.host, x.adapter, bundle, intent.next, null, intent.receipt, () => true, intent.archive)).status, 'committed');
  await assert.rejects(api.commitCrossStoreV42(x.host, x.adapter, bundle, intent.next, null, intent.receipt, () => true,
    { ...intent.archive, envelopes: [intent.next] }), /载荷冲突/);
}
console.log('M11: prepare/stage/publish interruption, lease loss, corruption, lost ACK, repeated restart, idempotency and payload conflicts');

for (const conflict of ['cancel', 'lease', 'confirm-host', 'confirm-v41', 'publish-v41', 'publish-lease', 'publish-abort']) {
  const x = await fixture();
  const before = await x.cold();
  let valid = true;
  const confirm = () => {
    if (conflict === 'lease') valid = false;
    if (conflict === 'confirm-host') { const b = JSON.parse(x.banks.A); b.savedAt++; x.banks.A = JSON.stringify(b); }
    return conflict !== 'cancel';
  };
  if (conflict === 'confirm-v41') {
    const read = x.adapter.readArchiveSnapshot.bind(x.adapter);
    let n = 0;
    x.adapter.readArchiveSnapshot = async () => { if (++n === 3) await x.adapter.commitSlotCas(envelopes[0], { ...envelopes[0], stash: sharedStashes[envelopes[0].domain] }, { expectedRev: 0 }); return read(); };
  }
  if (conflict.startsWith('publish-')) {
    const apply = x.adapter.applyIntent.bind(x.adapter);
    x.adapter.applyIntent = async (intent, publish, check) => {
      if (publish && conflict === 'publish-v41') await x.adapter.commitSlotCas(envelopes[0], envelopes[0], { expectedRev: 0 });
      if (publish && conflict === 'publish-lease') valid = false;
      if (publish && conflict === 'publish-abort') {
        const run = x.backend.runReadWrite;
        x.backend.runReadWrite = async (store, fn) => run(store, map => { const draft = new Map(map); fn(draft); throw Error('IDB abort'); });
        try { return await apply(intent, publish, check); } finally { x.backend.runReadWrite = run; }
      }
      return apply(intent, publish, check);
    };
  }
  await assert.rejects(x.run(code, () => valid, confirm));
  const after = await x.cold();
  assert.equal(after.host.slots.length, 0);
  assert.equal(after.savedAt, before.savedAt + (conflict === 'confirm-host' ? 1 : 0));
  assert.equal(after.envelopes.length, ['confirm-v41', 'publish-v41'].includes(conflict) ? 1 : 0);
}
for (const change of [v => { v.host.offlineAck.batch1++; }, v => { v.host.slots[0].level++; },
  v => { v.host.realms['softcore:pioneer_s1'].entitlementFixture.claimed = true; },
  v => { v.envelopes[0] = api.sealEnvelopeV41({ ...v.envelopes[0], claimWatermark: 7 }); },
  v => { v.host.slots[2].isFallenHardcore = true; const i = v.envelopes.findIndex(e => e.domain === 'expert');
    v.envelopes[i] = api.sealEnvelopeV41({ ...v.envelopes[i], expertPermadeathFrozen: true }); },
]) {
  const x = await fixture(true);
  await assert.rejects(x.run(mutate(change)), /不能安全合并/);
  assert.deepEqual((await x.cold()).host, hostData);
}
const claimed = await fixture();
await claimed.run(mutate(v => {
  v.host.offlineAck.batch1++;
  v.host.realms['softcore:pioneer_s1'].entitlementFixture.claimed = true;
  v.envelopes[0] = api.sealEnvelopeV41({ ...v.envelopes[0], claimWatermark: 7 });
}));
const consumed = await claimed.cold();
await assert.rejects(claimed.run(code), /不能安全合并/);
assert.deepEqual(await claimed.cold(), consumed);
const staleAlive = await fixture();
await staleAlive.run(mutate(v => {
  v.host.slots[2].isFallenHardcore = true;
  const i = v.envelopes.findIndex(e => e.domain === 'expert');
  v.envelopes[i] = api.sealEnvelopeV41({ ...v.envelopes[i], expertPermadeathFrozen: true });
}));
const frozen = await staleAlive.cold();
await assert.rejects(staleAlive.run(code), /不能安全合并/);
assert.deepEqual(await staleAlive.cold(), frozen);
console.log('M11 / M18: cancel, confirmation races, concurrent storage commits, transaction abort, claimed-right and death rollback rejection');

const gate = new api.TabLeaseWriteGateV41();
const scope = new api.TabLeaseOwnerScopeV41({ ownerId: 'o', tabId: 't' });
const guardedTarget = await fixture();
const guarded = api.createGuardedV41StorageAdapter(guardedTarget.adapter, gate);
assert.ok(guarded.readArchiveSnapshot);
await assert.rejects(api.importBundleArchiveV42(guardedTarget.host, guarded, code, () => true, () => true));
gate.bindOwnerScope(scope);
scope.setPhase('ACTIVE');
await api.importBundleArchiveV42(guardedTarget.host, guarded, code, () => scope.isValid(), () => true);
assert.equal((await guardedTarget.cold()).envelopes.length, 3);
console.log('Lease guard: unsupported/standby writes fail closed; active owner publishes all slots');
