import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const baseline = { stage: 'M01', control: '5a9543a7350d169c16c89d96c440dd8ad8a98a7e', atlas: 708, samples: {} };
function load(path) {
  const raw = readFileSync(path, 'utf8');
  const rows = path.endsWith('.jsonl') ? raw.trimEnd().split('\n').map(line => JSON.parse(line)) : JSON.parse(raw);
  baseline.samples[path] = { sha256: createHash('sha256').update(raw).digest('hex'), count: rows.length };
  return rows;
}
const graduation = new Map();
for (const [name, count] of Object.entries({ A: 1260, B: 756, C: 567, death: 840, idle: 252 })) {
  const path = `reports/v48/m01/${name}.jsonl`;
  const rows = load(path);
  assert.equal(rows.length, count, name);
  assert.equal(new Set(rows.map(r => r.key)).size, count, name);
  if (name === 'idle') {
    for (const r of rows) assert.equal(r.idle.length, graduation.get(r.key), r.key);
    assert.equal(graduation.size, count);
    continue;
  }
  const sample = baseline.samples[path];
  sample.outcomes = {};
  sample.resets = 0;
  sample.waves = 0;
  for (const { key, trace, frames } of rows) {
    assert.ok(key.startsWith(`${name}:control:`) && frames > 0, key);
    assert.ok(trace.clears.every((f, i) => f > (trace.clears[i - 1] ?? 0) && f <= frames), key);
    sample.outcomes[trace.outcome] = (sample.outcomes[trace.outcome] ?? 0) + 1;
    sample.resets += trace.resets.length;
    sample.waves += trace.clears.length;
    if (name === 'A' && key.includes(':graduation:')) graduation.set(key, trace.idleFrames);
  }
}
assert.equal(load('reports/v48/m01/C-builds.json').length, 126);
const stage = load('../v48-m00-5a9543a/reports/v48/m01-stage.json');
assert.equal(stage.length, 9);
const motion = rows => rows.map(({ paintP95Ms: _timing, ...row }) => row);
assert.deepEqual(motion(JSON.parse(readFileSync('reports/v48/m01-stage.json', 'utf8'))), motion(stage));
baseline.motion = stage.map(({ x, ...row }) => ({ ...row, frames: x.length }));
writeFileSync('docs/v4.8/M01_V48_BASELINE.json', JSON.stringify(baseline, null, 2) + '\n', { flag: 'wx' });
