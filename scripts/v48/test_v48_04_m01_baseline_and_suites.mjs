import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BROWSER_SUITES, STATISTICAL_SUITES, resolveCoreSuites } from '../v43/run_gates_v43.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const readJson = rel => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

const m01 = readJson('docs/v4.8/M01_V48_BASELINE.json');
assert.equal(m01.stage, 'M01');
assert.equal(m01.control, '5a9543a7350d169c16c89d96c440dd8ad8a98a7e');
assert.equal(m01.atlas, 708);
for (const [rel, expected] of [
  ['reports/v48/m01/A.jsonl', 1260],
  ['reports/v48/m01/B.jsonl', 756],
  ['reports/v48/m01/C.jsonl', 567],
  ['reports/v48/m01/death.jsonl', 840],
  ['reports/v48/m01/idle.jsonl', 252],
  ['reports/v48/m01/C-builds.json', 126],
  ['../v48-m00-5a9543a/reports/v48/m01-stage.json', 9],
]) {
  assert.equal(m01.samples[rel]?.count, expected, rel);
  assert.match(m01.samples[rel]?.sha256 ?? '', /^[0-9a-f]{64}$/, rel);
}
assert.equal(m01.motion.length, 9);

const perf = readJson('docs/v4.8/M01_STAGE_PERF_BASELINE.json');
assert.equal(perf.stage, 'M01');
assert.equal(perf.env.viewport, '1280x800');
assert.equal(perf.env.dpr, 1);
assert.equal(perf.env.speedMult, 5);
assert.equal(perf.env.hasMemoryApi, true);
assert.equal(perf.env.audioContextState, 'running');
assert.equal(perf.rounds60s.length, 3);
for (const route of ['4A-L', '6C-L', '7A-L', '2B-L', '5C-L', '2A-L+8A']) {
  const samples = perf.byRoute10s[route];
  assert.equal(samples?.length, 3, route);
  assert.ok(samples.every(s => s.createdTotal > 0 && s.paintFrames > 0 && s.logicTicks > 0), route);
  assert.ok(perf.medians60s.byRoute[route]?.paintP95Ms > 0, route);
}
assert.ok(perf.byRoute10s['2A-L+8A'].every(s => s.peakCompanions >= 1 && s.peakPersistentFields >= 1));
assert.equal(perf.soak10m.minutes.length, 10);
assert.ok(perf.soak10m.overall.elapsedSec >= 595);
assert.equal(perf.soak10m.overall.longFramesOver50Ms, 0);
assert.ok(perf.soak10m.overall.audioActiveEnd <= 6);

const counterexamples = fs.readFileSync(path.join(root, 'docs/v4.8/M01_COUNTEREXAMPLES.md'), 'utf8');
for (const tag of ['BUG-01', 'BUG-02', 'BUG-03', 'BUG-04', 'BUG-05a', 'BUG-05b', 'BUG-05c', 'BUG-05d']) {
  assert.ok(counterexamples.includes(tag), `Missing ${tag} in M01_COUNTEREXAMPLES.md`);
}

const ledger = readJson('docs/v4.8/M01_SUITE_MIGRATION.json');
assert.deepEqual(ledger.m00Counts, { deterministic: 115, statistical: 3, browser: 17 });
const liveCore = new Set(resolveCoreSuites());
const liveStat = new Set(STATISTICAL_SUITES);
const liveBrowser = new Set(BROWSER_SUITES.map(b => b.script));
const detEntries = Object.entries(ledger.deterministic);
assert.equal(detEntries.filter(([, v]) => v.status === 'retained').length, 112);
assert.equal(detEntries.filter(([, v]) => v.status === 'migrated').length, 3);
assert.ok(ledger.migratedHelpers['scripts/v42/test_v42_p0_atlas_integrity.mjs']);
for (const [script, meta] of detEntries) {
  assert.ok(liveCore.has(script), `Missing deterministic suite: ${script}`);
  assert.ok(fs.existsSync(path.join(root, script)), script);
  if (meta.status === 'migrated') assert.ok(meta.reason?.length > 0, script);
}
for (const s of liveCore) {
  if (!s.startsWith('scripts/v48/') && !s.startsWith('scripts/v49/')) assert.ok(ledger.deterministic[s], `Unregistered legacy core suite: ${s}`);
}
assert.deepEqual(Object.keys(ledger.statistical).sort(), [...liveStat].sort());
for (const [script] of Object.entries(ledger.browser)) {
  assert.ok(liveBrowser.has(script), `Missing browser suite: ${script}`);
}
assert.equal(Object.values(ledger.browser).filter(v => v.status === 'retained').length, 17);
console.log(`[V4.8-M01 Baseline & Suite Ledger GREEN] core=${liveCore.size} stat=${liveStat.size} browser=${liveBrowser.size}`);
