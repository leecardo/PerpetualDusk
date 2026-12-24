import assert from 'node:assert/strict';
import { api, createPairedFixture } from '../v42/material_economy_fixture.mjs';

const { banks, cr, io, host, coord, session } = await createPairedFixture();
const good = JSON.parse(banks.A);
const foreign = JSON.stringify({ ...good, schemaVersion: 999 }); // CRC covers the roster, not the schema.
let writes = 0;
cr.captureLiveGameIntoActiveSlot = () => {};
io.writeRollingBankV4 = async () => { writes++; return false; };
for (const raw of ['', 'false', '0', 'null', '""', '{}', '{', foreign]) {
  banks.A = raw;
  const result = await api.runChronicleInitWithLeaseV4(cr);
  assert.equal(writes, 0, `unexpected init write for ${JSON.stringify(raw)}`);
  assert.ok(!result.ok && ['CORRUPT', 'READ_ERROR'].includes(result.status), result.status);
  assert.equal(cr.initialized, false);
}
banks.B = JSON.stringify({ ...good, bufferTag: 'B' });
assert.equal((await api.tryRestoreRollingBuffersV4(host)).restored, false, 'do not roll back over an unknown schema');
banks.A = '{';
assert.equal((await api.tryRestoreRollingBuffersV4(host)).bundle.bufferTag, 'B');
banks.A = banks.B = null;
assert.equal((await api.tryRestoreRollingBuffersV4(host)).status, 'CONFIRMED_EMPTY');

const backend = api.createSimulatedIdbHostV4().createBackend();
const idb = api.createV4BackedPlatformStorageAdapter(new api.IndexedDbV4StorageAdapter(backend));
const key = api.formatRollingRosterKeyV4(coord.accountId);
for (const unknown of [{ future: true }, false, null, { activeBank: 'A', bankA: null, bankB: null }]) {
  await backend.runReadWrite(api.V4_IDB_STORE_NAME, map => map.set(key, unknown));
  assert.equal((await api.tryRestoreRollingBuffersV4(idb)).status, 'READ_ERROR');
}

const draft = api.toEnvelopeDraftV41(session, 1);
const valid = JSON.stringify(api.sealEnvelopeV41(draft));
const empty = { activeBank: null, bankA: null, bankB: null };
const loads = [api.evaluateDualBankLoadV4, api.evaluateDualBankLoadV41, api.evaluateDomainVaultLoadV43];
for (const load of loads) assert.equal(load(empty, coord).status, 'EMPTY');
for (const record of [
  { ...empty, bankA: valid }, { ...empty, activeBank: 'X', bankB: valid },
  { ...empty, activeBank: 'A', bankA: '' }, { ...empty, activeBank: 'B' },
  { ...empty, activeBank: 'A', bankA: JSON.stringify({ ...draft, schemaVersion: 'unknown' }) },
]) {
  for (const load of loads) assert.equal(load(record, coord).status, 'READONLY_RECOVERY');
  if (record.activeBank === null || record.activeBank === 'X') {
    for (const restore of [api.evaluateBackupRestoreV4, api.evaluateBackupRestoreV41]) {
      assert.equal(restore(record, coord).loadResult.status, 'READONLY_RECOVERY');
    }
    assert.equal(api.evaluateVaultAwareBackupRestoreV43(null, record, coord).loadResult.status, 'READONLY_RECOVERY');
  }
  for (const [slot, vault] of [[record, null], [null, record]]) {
    const plan = api.evaluateVaultAwareCasCommitOnRecordsV43(slot, vault, coord, draft, { expectedRev: 0 });
    assert.equal(plan.result.status, 'READONLY_RECOVERY_BLOCKED');
    assert.equal(plan.nextSlotRecord, null);
    assert.equal(plan.nextVaultRecord, null);
  }
}
console.log('V45-02: unknown data blocks initialization and fresh CAS; empty and same-schema recovery remain distinct');
