import assert from 'node:assert/strict';
import { run } from './probe_online_wave_baseline.mjs';

// Advance the seed's loot stream six draws so S1 includes an actual equipment UID.
const { initial: s0, end: s1 } = await run('normal', true);
assert.equal(s1.stash.length, 1);
assert.ok(s1.stash[0].itemUid);
assert.deepEqual((await run('burst', true)).firstCut, s1);
for (const mode of ['switch', 'transfer', 'unrestored', 'ambiguous']) {
  const result = await run(mode, true);
  assert.deepEqual(result.end, s0);
  assert.deepEqual(result.retry, s1);
}
for (const mode of ['prepared', 'staged', 'readback']) {
  assert.deepEqual((await run(mode, true)).end, s0);
}
assert.deepEqual((await run('lost-ack', true)).end, s1);
const { initial, end } = await run('capacity', true);
assert.equal(initial.stash.length, 499);
assert.equal(end.stash.length, 500);
const retained = new Set(end.stash.map(item => item.itemUid));
assert.equal(retained.size, 500);
assert.ok(initial.stash.every(item => retained.has(item.itemUid)));
assert.ok(retained.has(s1.stash[0].itemUid));
console.log('PASS M02-01 F1–F5, two cold reads per checkpoint');
