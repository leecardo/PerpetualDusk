import assert from 'node:assert/strict';
import { api, createPairedFixture } from '../v42/material_economy_fixture.mjs';

const { cr, adapter, coord, coldSnapshot } = await createPairedFixture({ arcaneDust: 300 });
const before = await coldSnapshot();
const { receipt } = await api.commitSingleKeyCraftV42({
  cr, adapter, coord, keyId: 'terror', runOrBatchId: 'v45-save-reopen', sequence: 1, valid: () => true,
});
assert.equal(receipt.status, 'committed');

const after = await coldSnapshot();
assert.ok(after.savedAt > before.savedAt);
assert.equal(after.rev, before.rev + 1);
assert.deepEqual(after.wallet, { ...before.wallet, arcaneDust: 150 });
assert.deepEqual(after.ledger, { ...before.ledger, keys: { ...before.ledger.keys, terror: 1 } });
assert.deepEqual(after.rng, before.rng);
assert.deepEqual(await coldSnapshot(), after);
console.log('V4.5-M01-01: fresh save, key craft and two cold reopens passed');
