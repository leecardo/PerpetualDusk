import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BALANCE_SEEDS, loadBalanceCoreModule, runSingleCombatSeed } from '../v41/balance_sim_core.mjs';
import { runMatrixB648BenchmarkV44 } from '../v44/matrix_b_allocation_archetypes.mjs';

const deathSeeds = [...BALANCE_SEEDS, ...Array.from({ length: 17 }, (_, i) => 0x48000001 + i)];
assert.equal(new Set(deathSeeds).size, 20);
const m = await loadBalanceCoreModule();
const rows = new Map();
function record(matrix, level, tier, allocation, { masteryId, branch, mode, seed, ...result }) {
  const route = `${masteryId}-${branch}`;
  const key = [matrix, 'control', level, route, tier, allocation, mode, seed].join(':');
  assert.ok(!rows.has(key), `duplicate: ${key}`);
  const { idleFrames } = result.trace;
  assert.ok(idleFrames >= 0 && idleFrames <= result.frames, key);
  rows.set(key, { key, matrix, route, mode, seed, ...result, actionIdleRatePct: 100 * idleFrames / result.frames });
}
const dir = 'reports/v48/m01';
mkdirSync(dir, { recursive: true });
function save(matrix, expected) {
  const sample = [...rows.values()].filter(row => row.matrix === matrix);
  assert.equal(sample.length, expected);
  const failed = sample.filter(row => row.trace.outcome !== 'cleared');
  writeFileSync(`${dir}/${matrix}.jsonl`, sample.map(row => JSON.stringify(row)).join('\n') + '\n');
  console.log(matrix, sample.length, 'incomplete', failed.length, 'resets', sample.reduce((sum, row) => sum + row.trace.resets.length, 0));
}
const b = runMatrixB648BenchmarkV44(m, { onBattle: row => record('B', 85, 'rare', row.archetype, row) });
save('B', 756);
assert.equal(b.totalSimulations, 756);
assert.deepEqual(b.violations, []);
writeFileSync(`${dir}/B-summary.json`, JSON.stringify(b, null, 2));
function collectTier(pm, branch, tier) {
  for (const mode of ['waves', 'solo_boss']) {
    const expanded = tier === 'naked' && mode === 'waves';
    for (const seed of expanded ? deathSeeds : BALANCE_SEEDS) {
      const result = runSingleCombatSeed(m, { pm, branch, tier, mode, seed, traceV48: true,
        maxFrames: mode === 'waves' ? 3000 : 2500 });
      const row = { masteryId: pm.masteryId, branch, mode, seed, ...result };
      if (BALANCE_SEEDS.includes(seed)) record('A', 75, tier, 'canonical', row);
      if (expanded) record('death', 75, tier, 'canonical', row);
    }
  }
}
for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
  for (const branch of ['L', 'R']) {
    for (const tier of ['naked', 'rare', 'unique', 'set', 'graduation']) collectTier(pm, branch, tier);
  }
  console.log(pm.masteryId, rows.size);
}
save('A', 1260);
save('death', 840);
