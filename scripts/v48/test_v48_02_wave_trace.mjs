import assert from 'node:assert/strict';
import { BALANCE_SEEDS, loadBalanceCoreModule, runSingleCombatSeed } from '../v41/balance_sim_core.mjs';
import { attachDecisionTrace } from './decisionTrace.mjs';

const m = await loadBalanceCoreModule();
const cfg = {
  pm: m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0], branch: 'L', tier: 'graduation',
  mode: 'waves', seed: BALANCE_SEEDS[0], targetWaves: 2,
};
const run = options => runSingleCombatSeed(m, { ...cfg, traceV48: true, ...options });
const { trace, ...metrics } = run();
assert.deepEqual(metrics, runSingleCombatSeed(m, cfg));
assert.equal(trace.outcome, 'cleared');
assert.equal(trace.clears.length, 2);
const [first, second] = trace.clears;
assert.ok(first > 0 && first < second);
const timeout = run({ maxFrames: second - 1 }).trace;
assert.equal(timeout.outcome, 'timeout');
assert.deepEqual(timeout.clears, [first]);
assert.deepEqual(timeout.resets, []);
assert.equal(Number((100 * trace.idleFrames / second).toFixed(1)), metrics.resourceIdleRatePct);
assert.deepEqual(run({ maxFrames: second }).trace, trace);
const observed = run({ attachDecisionTrace });
const { idle, engagedFrames, ...base } = observed.trace;
assert.deepEqual(base, trace);
assert.equal(idle.length, trace.idleFrames);
assert.ok(engagedFrames > 0 && engagedFrames <= metrics.frames);
assert.ok(idle.every(frame => frame.tick && frame.reason));
