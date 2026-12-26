import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BALANCE_SEEDS, loadBalanceCoreModule, runSingleCombatSeed } from '../v41/balance_sim_core.mjs';
import { attachDecisionTrace } from './decisionTrace.mjs';
import { checkpoints, progression } from './progression.mjs';

const m = await loadBalanceCoreModule();
const runs = new Map(), builds = [];
for (const [level, depth] of checkpoints) {
  for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const checkpoint = progression(m, pm, level, depth);
    const { difficulty, node, branches, build } = checkpoint;
    builds.push(checkpoint);
    for (const branch of branches) for (const seed of BALANCE_SEEDS) {
      const route = `${pm.masteryId}-${branch}`;
      const key = ['C', 'control', level, route, 'progression', 'primary', node.nodeId, seed].join(':');
      assert.ok(!runs.has(key), key);
      const result = runSingleCombatSeed(m, { pm, branch, level, difficulty, tier: 'progression', mode: 'waves', seed, checkpoint,
        traceV48: true, attachDecisionTrace(m, w, pm, trace) {
          assert.deepEqual(w.build.primaryPoints, build.primaryPoints, key);
          assert.equal(w.build.branchChoice, branch, key);
          const sample = attachDecisionTrace(m, w, pm, trace);
          let tick = 0, idle = 0, actionable = 0;
          trace.longestIdle = trace.longestActionableIdle = 0;
          trace.first = { P: null, Q: null };
          return (changed, hadAction) => {
            tick++;
            sample(changed, hadAction);
            const slot = w.activeAction?.slot;
            if (slot === 'P' || slot === 'Q') trace.first[slot] ??= tick;
            idle = w.activeAction ? 0 : idle + 1;
            actionable = idle && ['decisionIdle', 'manaBlocked', 'secondaryBlocked', 'cooldownBlocked', 'other'].includes(trace.idle.at(-1).reason) ? actionable + 1 : 0;
            trace.longestIdle = Math.max(trace.longestIdle, idle);
            trace.longestActionableIdle = Math.max(trace.longestActionableIdle, actionable);
          };
        } });
      const { idle, ...trace } = result.trace;
      assert.equal(idle.length, trace.idleFrames);
      assert.deepEqual(trace.disabledSlots, [], key);
      runs.set(key, { key, route, level, seed, ...result, trace });
    }
  }
  console.log(level, runs.size);
}
assert.equal(builds.length, 126);
assert.equal(runs.size, 189 * 3);
const rows = [...runs.values()];
mkdirSync('reports/v48/m01', { recursive: true });
writeFileSync('reports/v48/m01/C-builds.json', JSON.stringify(builds));
writeFileSync('reports/v48/m01/C.jsonl', rows.map(row => JSON.stringify(row)).join('\n') + '\n');
console.log('incomplete', rows.filter(r => r.trace.outcome !== 'cleared').length, 'no hit', rows.filter(r => !r.trace.firstHit).length,
  'stalls', rows.filter(r => r.trace.longestActionableIdle >= 250).length);
