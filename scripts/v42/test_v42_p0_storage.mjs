import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

// Run from the repository root: node scripts/v42/test_v42_p0_storage.mjs
const tmp = mkdtempSync(join(tmpdir(), 'pd-storage-'));
function compile() {
  const outfile = join(tmp, 'storage.cjs');
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({ platform: 'node', bundle: true, outfile,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: { resolveDir: process.cwd(), contents: `
      export * from './src/core-sim/v4/itemization/intentPlannerV41';
      export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
      export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
      export * from './src/storage-adapter';
      export * from './src/storage-adapter/v41/crossStoreV42';
      export * from './src/ui-shell/controllers/singleArchiveV42';` } });
  return createRequire(import.meta.url)(outfile);
}
const api = (() => { try { return compile(); } finally { rmSync(tmp, { recursive: true }); } })();
const mastery = { classId: 'c4_bloodsworn', priKey: 'zealot_penitent', secKey: 'holy_crusader', doc: 'A' };
function archive(domain, suffix) {
  const session = api.createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain, slotId: `v41_${domain}_slot_${suffix}`,
    heroName: '先驱', seed: 42, createdLogicalMs: 77, build: {
      level: 1, normalMilestonesCleared: 0, primaryClassId: mastery.classId, primaryMasteryId: '4A',
      primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
    } });
  const code = api.encodeEnvelopeToArchiveCodeV41(api.toEnvelopeDraftV41(session, 1));
  const decoded = api.decodeArchiveCodeToEnvelopeV41(code);
  assert.ok(decoded.ok, decoded.errorCode);
  return decoded.envelope;
}
function fixture() {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const core = { slots: [], realms: {}, itemsLedger: {}, activeSlotId: '' };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 10, checksumCrc32, schemaVersion: 4 }) };
  const io = { adapterKind: 'indexeddb', readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; } };
  const bridge = receipts => api.createV4BackedPlatformStorageAdapter(io, { receipts });
  const host = bridge(adapter);
  const cr = { ...core, lastCrc32: checksumCrc32, activeBufferTag: 'B', offlineAck: {}, unclaimedOfflineSeconds: 0, getStorageAdapter: () => host };
  const run = (env, confirm = () => assert.fail('unexpected confirmation'), valid = () => true) =>
    api.importSingleV42(cr, adapter, env, mastery, valid, confirm);
  async function cold(env) {
    const receipts = new api.IndexedDbV41StorageAdapter(db.createBackend());
    const restored = await api.tryRestoreRollingBuffersV4(bridge(receipts));
    assert.ok(restored.restored, restored.errorCode);
    return [restored.bundle.savedAt, (await receipts.loadSlot(env)).envelope?.rev ?? 0];
  }
  return { cr, banks, adapter, io, run, cold, host };
}
const env = archive('expert', '2');
{
  const shared = fixture();
  const item = { itemUid: 'stash_1', baseId: 'v41_base_15_throw_axe_norm', tier: 'normal', rarity: 'normal',
    itemLevel: 3, maxSockets: 2, sockets: [], activeRunewordId: null, remainingFp: 22, maxInitialFp: 22,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 24, dropSalvageDust: 0 };
  const imported = await shared.run(api.sealEnvelopeV41({ ...env, stash: [item] }));
  const cold = (await shared.adapter.loadSlot(env)).envelope;
  assert.deepEqual(imported.stash, [item]);
  assert.deepEqual(api.sessionFromEnvelopeV41(imported), api.sessionFromEnvelopeV41(cold));
}
for (const prefix of ['PD-CHRONICLE-V2-', 'D2CHRONICLE-V2-']) {
  assert.equal(api.decodeAndValidateChronicleArchiveV4(api.encodeChronicleArchiveStringV4({
    slots: [], realms: {}, itemsLedger: {}, activeSlotId: '',
  }).code.replace('PD-CHRONICLE-V4-', prefix)).ok, false);
}
const envelopeJson = JSON.stringify({ ...env, rev: 2 });
for (const crc of ['bad', api.crc32HexV4(envelopeJson)]) {
  const code = 'PD-CHRONICLE-V41-' + Buffer.from(JSON.stringify({ v: 41, schemaVersion: '4.1.0', crc, envelopeJson })).toString('base64');
  assert.equal(api.decodeArchiveCodeToEnvelopeV41(code).errorCode, crc === 'bad' ? 'ARCHIVE_CRC32_MISMATCH' : 'CHECKSUM_TAMPERED');
}
for (const patch of [{ runtime: { ...env.runtime, frame: -1 } }, { build: { ...env.build, primaryPoints: {} } },
  { progression: {} }, { lootProgress: {} }, { domain: 'unknown' }]) {
  assert.equal(api.decodeArchiveCodeToEnvelopeV41(api.encodeEnvelopeToArchiveCodeV41({ ...env, ...patch })).ok, false);
}
const f = fixture();
for (const patch of [{ accountId: 'foreign' }, { slotId: 'v41_normal_slot_2' }, { expertPermadeathFrozen: true }]) {
  await assert.rejects(f.run({ ...env, ...patch }));
  assert.deepEqual(await f.cold(env), [10, 0]);
}
for (const e of [env, archive('normal', '1'), archive('normal', 'sc_a_2')]) {
  await f.run(e);
  assert.equal(api.mappedSlotV42(f.cr.slots, e.domain, f.cr.activeSlotId), e.slotId);
  assert.equal((await f.adapter.loadSlot(e)).envelope.payloadSha256, e.payloadSha256);
}
await assert.rejects(f.run({ ...env, heroMeta: { ...env.heroMeta, createdLogicalMs: 12 } }), /身份/);
await assert.rejects(f.run(env, () => false), /取消/);
await assert.rejects(f.run({ ...env, claimWatermark: 4 }, () => true), /领取/);
for (const patch of [{ wallet: { ...env.wallet, gold: env.wallet.gold + 1 } },
  { inventory: [...env.inventory, { itemUid: 'foreign-item' }] }, { itemSequence: env.itemSequence - 1 }]) {
  await assert.rejects(f.run({ ...env, ...patch }, () => true), /领取/);
}
await f.run(env, () => true);
await assert.rejects(f.run(env, message => { assert.match(message, /回档/); return false; }), /取消/);
assert.deepEqual(await f.cold(env), [14, 2]);
await assert.rejects(f.run(env, () => { f.cr.slots[0].isFallenHardcore = true; return true; }), /变化/);
await assert.rejects(f.run(env), /死亡/);
console.log('F02 / M18: normal, expert, secondary slots, legacy, integrity, identity, confirmation, watermark, death');

for (const cut of ['prepare', 'host', 'corrupt', 'lease', 'publish', 'ack']) {
  const x = fixture();
  const apply = x.adapter.applyIntent.bind(x.adapter);
  const write = x.io.writeRollingBankV4;
  let valid = true;
  x.adapter.applyIntent = async (intent, publish, check) => {
    if (cut === (publish ? 'publish' : 'prepare')) throw Error(cut);
    const result = await apply(intent, publish, check);
    if (publish && cut === 'ack') throw Error(cut);
    return result;
  };
  x.io.writeRollingBankV4 = async (...args) => {
    if (cut === 'host') return false;
    if (cut === 'lease') valid = false;
    if (cut === 'corrupt') { x.banks[args[1]] = '{}'; return true; }
    return write(...args);
  };
  const attempt = x.run(env, undefined, () => valid);
  if (cut === 'ack') assert.equal((await attempt).rev, 1);
  else await assert.rejects(attempt);
  for (let i = 0; i < 2; i++) assert.deepEqual(await x.cold(env), cut === 'ack' ? [11, 1] : [10, 0]);
  x.adapter.applyIntent = apply;
  x.io.writeRollingBankV4 = write;
  if (cut !== 'ack') await x.run(env);
  const { pendingV42: intent, ...bundle } = JSON.parse(x.banks.B);
  const retry = next => api.commitCrossStoreV42(x.host, x.adapter, bundle, next, null, intent.receipt, () => true);
  assert.equal((await retry(intent.next)).status, 'committed');
  await assert.rejects(retry({ ...intent.next, claimWatermark: 2 }), /载荷冲突/);
  assert.deepEqual(await x.cold(env), [11, 1]);
}
console.log('M11: prepare, host, lease, publish, lost ACK, repeated restart and replay');

for (const conflict of ['host-only', 'v41-only', 'host-version', 'v41-version', 'unknown-identity', 'receipt-read']) {
  const x = fixture();
  if (conflict === 'v41-only') await x.adapter.commitSlotCas(env, env, { expectedRev: 0 });
  else if (conflict === 'host-only') x.cr.slots.push({ slotId: 'orphan', realm: 'hardcore', _v41SlotId: env.slotId });
  else await x.run(env);
  const before = await x.cold(env);
  let confirm = () => true;
  if (conflict === 'host-version') confirm = () => { const { pendingV42: _, ...b } = JSON.parse(x.banks.B); b.savedAt++; b.bufferTag = 'A'; x.banks.A = JSON.stringify(b); return true; };
  if (conflict === 'v41-version') {
    const apply = x.adapter.applyIntent.bind(x.adapter);
    x.adapter.applyIntent = async (...args) => {
      await x.adapter.commitSlotCas(env, { ...env, rev: 2 }, { expectedRev: 1 });
      return apply(...args);
    };
  }
  if (conflict === 'unknown-identity') delete x.cr.slots[0]._v41CreatedLogicalMs;
  if (conflict === 'receipt-read') x.adapter.readReceipt = async () => { throw Error('unreadable'); };
  await assert.rejects(x.run(env, confirm));
  const after = await x.cold(env);
  assert.equal(after[0], before[0] + (conflict === 'host-version' ? 1 : 0));
  assert.equal(after[1], before[1] + (conflict === 'v41-version' ? 1 : 0));
}
console.log('M11: one-sided slots, unknown identity, concurrent revisions and receipt read failure');

const uncertain = fixture();
const publish = uncertain.adapter.applyIntent.bind(uncertain.adapter);
uncertain.adapter.applyIntent = async (...args) => {
  const result = await publish(...args);
  if (args[1]) throw Error('lost acknowledgement');
  return result;
};
const readReceipt = uncertain.adapter.readReceipt.bind(uncertain.adapter);
uncertain.adapter.readReceipt = async id => {
  const result = await readReceipt(id);
  if (result?.status === 'committed') throw Error('receipt temporarily unavailable');
  return result;
};
await assert.rejects(uncertain.run(env));
assert.deepEqual(await uncertain.cold(env), [11, 1]);
assert.equal(await api.runSerializedHostFlushV4(uncertain.cr), false, 'stale runtime must not overwrite a committed import');
const reader = { ...uncertain.adapter, readReceipt: async () => { throw Error('unreadable'); } };
assert.equal((await api.tryRestoreRollingBuffersV4(api.createV4BackedPlatformStorageAdapter(uncertain.io, { receipts: reader }))).status, 'READ_ERROR');
const memHost = api.createV4BackedPlatformStorageAdapter({ adapterKind: 'memory' }, { receipts: reader });
await memHost.saveRollingBuffer('A', JSON.parse(uncertain.banks.A));
await memHost.saveRollingBuffer('B', JSON.parse(uncertain.banks.B));
assert.equal((await api.tryRestoreRollingBuffersV4(memHost)).errorCode, 'CROSS_STORE_RECOVERY_FAILED');
await assert.rejects(api.commitCrossStoreV42(memHost, uncertain.adapter,
  { ...JSON.parse(uncertain.banks.A), bufferTag: 'B', savedAt: 11 }, env, null,
  { transactionId: 'overwrite-blocked', characterId: env.slotId, runOrBatchId: 'r', phase: 'single-import', sequence: 1, hostRevision: 10 },
  () => true), /变化/);
console.log('M11: uncertain acknowledgement blocks stale autosave and unreadable receipts fail closed');
