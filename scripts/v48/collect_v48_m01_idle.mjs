import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { loadBalanceCoreModule, runSingleCombatSeed } from '../v41/balance_sim_core.mjs';
import { attachDecisionTrace } from './decisionTrace.mjs';

const dir = 'reports/v48/m01';
const m = await loadBalanceCoreModule();
const samples = readFileSync(`${dir}/A.jsonl`, 'utf8').trim().split('\n').map(line => JSON.parse(line))
  .filter(row => row.key.includes(':graduation:'));
assert.equal(new Set(samples.map(row => row.key)).size, 252);
const totals = new Map();
const snapshots = [];
for (const { key, matrix, route, mode, seed, actionIdleRatePct, ...control } of samples) {
  assert.equal(matrix, 'A');
  const [id, branch] = route.split('-');
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(item => item.masteryId === id);
  const result = runSingleCombatSeed(m, { pm, branch, tier: 'graduation', mode, seed,
    maxFrames: mode === 'waves' ? 3000 : 2500, traceV48: true, attachDecisionTrace });
  const { idle, engagedFrames, ...trace } = result.trace;
  assert.deepEqual({ ...result, trace }, control, key);
  assert.equal(idle.length, trace.idleFrames, key);
  const group = `${route}:${mode}`;
  if (!totals.has(group)) totals.set(group, { route, mode, rates: [], reasons: {} });
  const { rates, reasons } = totals.get(group);
  rates.push(actionIdleRatePct);
  for (const frame of idle) {
    assert.ok(frame.tick && (frame.reason !== 'other' || frame.checks.length), `${key}: ${JSON.stringify(frame)}`);
    reasons[frame.reason] = (reasons[frame.reason] ?? 0) + 1;
  }
  snapshots.push(JSON.stringify({ key, engagedFrames, idle }));
}
assert.equal(totals.size, 84);
for (const { route, mode, reasons, rates } of totals.values()) {
  assert.equal(rates.length, 3);
  const mean = rates.reduce((a, b) => a + b) / rates.length;
  if (mean > 20) console.log(route, mode, mean.toFixed(2), JSON.stringify(reasons));
}
writeFileSync(`${dir}/idle.jsonl`, snapshots.join('\n') + '\n');
