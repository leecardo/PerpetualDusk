#!/usr/bin/env node
/** PerpetualDusk V4.3–V4.8 · 3-Tier Gate Orchestrator (`fast` | `core` | `release` Stages A..E) */

import assert from 'node:assert/strict';
import { execFileSync, execSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveLoopbackPageHost } from '../v41/cdp_browser_harness.mjs';
import { getSafeGitHead, getSafeWorkingTreeDirty, reportPath, resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const V4_CORE_SUITES = [
  'scripts/v4/test_p0_contracts_and_hygiene.mjs',
  'scripts/v4/test_p1a_foundation_progression_storage.mjs',
  'scripts/v4/test_p1b_compiler_and_math.mjs',
  'scripts/v4/test_p2a_runtime_engine.mjs',
  'scripts/v4/test_p2b_vertical_prototypes_and_15000f.mjs',
  'scripts/v4/test_p3a_all_18_primary_masteries.mjs',
  'scripts/v4/test_p3b_economy_and_normal_campaign.mjs',
  'scripts/v4/test_p4a_secondary_expertise_and_6_high_risk_pairs.mjs',
  'scripts/v4/test_p4b_full_300_card_matrix.mjs',
  'scripts/v4/test_v4_roadmap_05_regression.mjs',
  'scripts/v4/audit_v4_p5_release.mjs',
];

const V41_CORE_SUITES = [
  'scripts/v41/test_v41_m0_foundation.mjs',
  'scripts/v41/test_v41_m1_bases_affixes_loot.mjs',
  'scripts/v41/test_v41_m2_gems_jewels_sunder.mjs',
  'scripts/v41/test_v41_m3_runes_runewords_workshop.mjs',
  'scripts/v41/test_v41_m4_release_gate.mjs',
  'scripts/v41/test_v41_p0_bridge_and_whitelists.mjs',
  'scripts/v41/test_v41_phase2_affixes.mjs',
  'scripts/v41/test_v41_phase3_uniques_relics_merc.mjs',
  'scripts/v41/test_v41_gear_effects.mjs',
  'scripts/v41/test_v41_live_loot.mjs',
  'scripts/v41/test_v41_live_rescue_regression.mjs',
  'scripts/v41/test_v41_tab_lease_preemption.mjs',
  'scripts/v41/test_v41_offline_claim_safety.mjs',
  'scripts/v41/test_v41_full_ui_integrity.mjs',
  'scripts/v41/test_v41_e2e_flow_mastery_ui_regression.mjs',
  'scripts/v41/live_build_regression.mjs',
  'scripts/v41/test_equipment_quality_and_capacity.mjs',
  'scripts/v41/test_v41_mastery_numbers.mjs',
  'scripts/v41/test_v41_starter_smart_wear.mjs',
];

const V42_CORE_SUITES = [
  'scripts/v42/test_v42_p0_baseline.mjs',
  'scripts/v42/test_v42_p0_storage.mjs',
  'scripts/v42/test_v42_04_waypoint_catalog.mjs',
  'scripts/v42/test_v42_0_5_monsters_and_status.mjs',
  'scripts/v42/test_v42_0_6_waves_and_combat.mjs',
  'scripts/v42/test_v42_07_targeted_loot.mjs',
  'scripts/v42/test_v42_08_material_economy_and_payment.mjs',
  'scripts/v42/test_v42_11_endgame_realms.mjs',
  'scripts/v42/test_v42_11_recovery.mjs',
  'scripts/v42/test_v42_12_offline.mjs',
  'scripts/v42/test_v42_12_recovery.mjs',
  'scripts/v42/test_v42_13_bundle_archive.mjs',
  'scripts/v42/test_v42_15_live_integration.mjs',
  'scripts/v42/test_v42_16_release_candidate.mjs',
  'scripts/v42/test_archery_equipment_fixes.mjs',
  'scripts/v42/test_inventory_capacity_fixes.mjs',
  'scripts/v42/test_shield_swap_and_attr_alignment.mjs',
];

export const STATISTICAL_SUITES = [
  'scripts/v41/test_v41_mf_economy_stats.mjs',
  'scripts/v41/benchmark_v41_balance_matrix.mjs',
  'scripts/v42/test_v42_15_m16_and_crash.mjs',
];

export const BROWSER_SUITES = [
  { script: 'scripts/v42/test_v42_p1_stage.mjs', args: [] },
  { script: 'scripts/v42/test_v42_p2_waypoints_and_ecology.mjs', args: ['--browser-only'] },
  { script: 'scripts/v42/test_v42_p3_targeted_loot.mjs', args: ['--browser-only'] },
  { script: 'scripts/v42/test_v42_13_bundle_browser.mjs', args: [] },
  { script: 'scripts/v42/test_v42_14_endgame_ui.mjs', args: [] },
  { script: 'scripts/v42/test_v42_15_live_browser.mjs', args: [] },
  { script: 'scripts/v42/test_v42_15_offline_browser.mjs', args: [] },
  { script: 'scripts/v41/test_v41_browser_e2e_journey.mjs', args: [] },
  { script: 'scripts/v41/verify_v41_browser_tab_lease.mjs', args: [] },
  { script: 'scripts/v41/test_v41_jewel_relic_lifecycle.mjs', args: [] },
  { script: 'scripts/v45/verify_v45_m04_browser_release.mjs', args: [] },
  { script: 'scripts/v47/verify_v47_m01_browser_baseline.mjs', args: [] },
  { script: 'scripts/v47/verify_v47_m03_browser_f1_and_cards.mjs', args: [] },
  { script: 'scripts/v47/verify_v47_m04_browser_txt_and_codex.mjs', args: [] },
  { script: 'scripts/v47/verify_v47_m05_browser_f2_f6_loops.mjs', args: [] },
  { script: 'scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs', args: [] },
  { script: 'scripts/v47/verify_v47_m07_browser_release_evidence.mjs', args: [] },
  ...discoverSuitesByPrefix('scripts/v48', /^verify_v48_.*_browser_.*\.mjs$/).map(script => ({ script, args: [] })),
  ...discoverSuitesByPrefix('scripts/v49', /^verify_v49_.*_browser_.*\.mjs$/).map(script => ({ script, args: [] })),
];

const SHARD_TEST_MAP = Object.freeze({
  '01': ['scripts/v43/test_v43_01_hygiene_and_gates.mjs', 'scripts/v42/test_v42_p0_baseline.mjs', 'scripts/v42/test_v42_p0_storage.mjs'],
  '02': ['scripts/v4/test_p2a_runtime_engine.mjs', 'scripts/v4/test_p3a_all_18_primary_masteries.mjs'],
  '03': ['scripts/v4/test_p3a_all_18_primary_masteries.mjs', 'scripts/v42/test_v42_0_6_waves_and_combat.mjs'],
  '04': ['scripts/v4/test_p4a_secondary_expertise_and_6_high_risk_pairs.mjs'],
  '05': ['scripts/v4/test_p4a_secondary_expertise_and_6_high_risk_pairs.mjs', 'scripts/v4/test_p4b_full_300_card_matrix.mjs'],
  '06': ['scripts/v41/test_v41_p0_bridge_and_whitelists.mjs', 'scripts/v42/test_v42_12_offline.mjs', 'scripts/v42/test_v42_11_recovery.mjs'],
  '07': ['scripts/v41/test_v41_m1_bases_affixes_loot.mjs', 'scripts/v41/test_v41_phase2_affixes.mjs'],
  '08': ['scripts/v4/test_p1b_compiler_and_math.mjs', 'scripts/v41/test_v41_p0_bridge_and_whitelists.mjs'],
  '09': ['scripts/v41/test_v41_gear_effects.mjs', 'scripts/v42/test_v42_07_targeted_loot.mjs'],
  '10': ['scripts/v41/test_v41_full_ui_integrity.mjs', 'scripts/v41/test_v41_starter_smart_wear.mjs'],
  '11': ['scripts/v4/test_p4b_full_300_card_matrix.mjs', 'scripts/v42/test_v42_0_6_waves_and_combat.mjs'],
  '12': ['scripts/v42/test_v42_16_release_candidate.mjs', 'scripts/v43/test_v43_01_hygiene_and_gates.mjs'],
});

function discoverSuitesByPrefix(subDir, regex) {
  const dir = path.join(ROOT, subDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => regex.test(n)).sort().map((n) => `${subDir}/${n}`);
}

function discoverDeterministicSuites() {
  return ['v43', 'v44', 'v45', 'v46', 'v47', 'v48', 'v49']
    .flatMap((v) => discoverSuitesByPrefix(`scripts/${v}`, new RegExp(`^test_${v}_.*\\.mjs$`)))
    .filter((s) => !BROWSER_SUITES.some(({ script }) => script === s));
}

export function resolveCoreSuites() {
  const heavyFirst = [
    'scripts/v43/test_v43_00_playtest_fixes.mjs',
    'scripts/v41/test_v41_full_ui_integrity.mjs',
    'scripts/v41/test_v41_live_rescue_regression.mjs',
  ];
  const all = [...V4_CORE_SUITES, ...V41_CORE_SUITES, ...V42_CORE_SUITES, ...discoverDeterministicSuites()];
  const scripts = [...all, ...STATISTICAL_SUITES, ...BROWSER_SUITES.map(b => b.script)];
  assert.equal(new Set(scripts).size, scripts.length, 'Duplicate suite registration');
  for (const dir of ['scripts/v48/', 'scripts/v49/']) {
    assert.ok(all.some(s => s.startsWith(dir)), `No ${dir} deterministic suites`);
    assert.ok(BROWSER_SUITES.some(b => b.script.startsWith(dir)), `No ${dir} browser suites`);
  }
  return [...heavyFirst.filter((s) => all.includes(s)), ...all.filter((s) => !heavyFirst.includes(s))];
}

async function runCorePool(suites, workers, env) {
  // Both FPS gates use wall time; run them separately before the worker pool.
  const benchmarks = new Set(['scripts/v41/test_v41_m4_release_gate.mjs', 'scripts/v4/audit_v4_p5_release.mjs']);
  const isolated = await runPool(suites.filter(s => benchmarks.has(s)), 1, env);
  const parallel = await runPool(suites.filter(s => !benchmarks.has(s)), workers, env);
  return [...isolated, ...parallel];
}

function parseCliOptions(argv) {
  const tier = argv.find((a) => a.startsWith('--tier='))?.split('=')[1] ?? 'fast';
  const shardRaw = argv.find((a) => a.startsWith('--shard='))?.split('=')[1] ?? null;
  return {
    tier,
    shard: shardRaw ? shardRaw.padStart(2, '0') : null,
    noBrowser: argv.includes('--no-browser'),
    writeReports: argv.includes('--write-reports'),
  };
}

function resolveFastSuites(shard) {
  const set = new Set();
  const dynamicSuites = discoverDeterministicSuites();
  if (shard && SHARD_TEST_MAP[shard]) {
    for (const s of SHARD_TEST_MAP[shard]) if (fs.existsSync(path.join(ROOT, s))) set.add(s);
    const prefix = new RegExp(`^test_v4[3456789]_${shard}_`);
    for (const s of dynamicSuites) if (prefix.test(path.basename(s))) set.add(s);
    return [...set];
  }
  for (const dir of ['scripts/v49/', 'scripts/v48/', 'scripts/v47/']) {
    const latest = dynamicSuites.filter((s) => s.startsWith(dir)).at(-1);
    if (latest) set.add(latest);
  }
  const latestV46 = dynamicSuites.filter((s) => s.startsWith('scripts/v46/') && !s.endsWith('_07_dual_balance_and_wt0_survival.mjs')).at(-1);
  if (latestV46) set.add(latestV46);
  let changed = [];
  try {
    const out = execSync('git diff --name-only HEAD', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    changed = out.split(/\r?\n/).filter(Boolean);
  } catch { changed = []; }
  for (const f of changed) {
    if (f.includes('itemization/')) {
      set.add('scripts/v41/test_v41_m1_bases_affixes_loot.mjs');
      set.add('scripts/v42/test_v42_07_targeted_loot.mjs');
    } else if (f.includes('runtime/') || f.includes('masteries/')) {
      set.add('scripts/v4/test_p2a_runtime_engine.mjs');
      set.add('scripts/v4/test_p3a_all_18_primary_masteries.mjs');
    } else if (f.includes('storage-adapter/') || f.includes('hostSession/')) {
      set.add('scripts/v42/test_v42_p0_storage.mjs');
      set.add('scripts/v42/test_v42_08_material_economy_and_payment.mjs');
    } else if (f.includes('ui-shell/')) {
      set.add('scripts/v41/test_v41_full_ui_integrity.mjs');
    }
  }
  set.add('scripts/v43/test_v43_01_hygiene_and_gates.mjs');
  for (const s of dynamicSuites.filter((s) => s.startsWith('scripts/v44/')).slice(-2)) set.add(s);
  if (set.size === 1) set.add('scripts/v42/test_v42_p0_baseline.mjs');
  return [...set].filter((s) => fs.existsSync(path.join(ROOT, s))).slice(0, 5);
}

function runNodeScriptAsync(scriptRel, args = [], extraEnv = {}) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const child = spawn(process.execPath, [path.join(ROOT, scriptRel), ...args], {
      cwd: ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      resolve({
        script: scriptRel,
        ok: code === 0,
        code: code ?? 1,
        durationMs: Math.round(performance.now() - t0),
        stdout,
        stderr,
      });
    });
  });
}

async function runPool(items, concurrency, extraEnv = {}) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      const entry = typeof items[idx] === 'string' ? { script: items[idx], args: [] } : items[idx];
      const res = await runNodeScriptAsync(entry.script, entry.args, extraEnv);
      results[idx] = entry.label ? { ...res, label: entry.label } : res;
      const tag = res.ok ? 'PASS' : 'FAIL';
      console.log(`  [${tag}] ${(entry.label ?? entry.script).padEnd(54)} ${String(res.durationMs).padStart(6)}ms`);
    }
  }
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, () => worker());
  await Promise.all(workers);
  const failed = results.filter((r) => !r.ok);
  if (failed.length > 0) {
    for (const f of failed) {
      console.error(`\n=== FAILED: ${f.label ?? f.script} (exit ${f.code}) ===\n${f.stdout}\n${f.stderr}`);
    }
    throw new Error(`${failed.length} suite(s) failed`);
  }
  return results;
}

function hashDirectoryTree(dirAbs) {
  if (!fs.existsSync(dirAbs)) return 'MISSING';
  const h = crypto.createHash('sha256');
  function walk(cur) {
    for (const entry of fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(cur, entry.name);
      const rel = path.relative(dirAbs, full).replace(/\\/g, '/');
      if (entry.isDirectory()) walk(full);
      else {
        h.update(rel + '\0');
        h.update(fs.readFileSync(full));
        h.update('\0');
      }
    }
  }
  walk(dirAbs);
  return h.digest('hex');
}

function computeSourceCodeDigest() {
  const h = crypto.createHash('sha256');
  for (const rel of ['package.json', 'package-lock.json', 'index.html', 'vite.config.ts', 'tsconfig.json', 'tsconfig.strict-storage.json', 'tsconfig.strict-core.json', 'src-tauri/tauri.conf.json']) {
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p)) { h.update(rel); h.update(fs.readFileSync(p)); }
  }
  for (const dir of ['src', 'scripts']) h.update(`${dir}:${hashDirectoryTree(path.join(ROOT, dir))}`);
  return h.digest('hex');
}

function computeWorkspaceTrackedDigest() {
  return crypto.createHash('sha256').update(`${computeSourceCodeDigest()}|docs:${hashDirectoryTree(path.join(ROOT, 'docs'))}`).digest('hex');
}

function runHygieneSync() {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/check_v4_code_hygiene.mjs')], { cwd: ROOT, stdio: 'inherit' });
}

const tscJobs = ['tsconfig.json', 'tsconfig.strict-storage.json', 'tsconfig.strict-core.json'].map(project => ({
  script: 'node_modules/typescript/bin/tsc', args: ['--noEmit', '-p', project], label: `tsc --noEmit -p ${project}`,
}));

// Main tsc peaks near 620 MiB. Budget 1 GiB per worker, including concurrent fast suites.
export function typecheckWorkers(workers, available = process.availableMemory?.() ?? 0) {
  return Math.max(1, Math.min(workers, Math.floor(available / 2 ** 30)));
}

function runTypecheckPool(workers, suites = []) {
  return runPool([...tscJobs, ...suites], typecheckWorkers(workers));
}

const MIME_MAP = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
});

export function startSharedReadOnlyDistServer(distDir) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const abs = path.resolve(distDir, safeRel);
      if (!abs.startsWith(distDir) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404); res.end('Not Found'); return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] ?? 'application/octet-stream' });
      res.end(fs.readFileSync(abs));
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({
        origin: `http://${resolveLoopbackPageHost()}:${addr.port}`,
        close: () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(() => r()); }),
      });
    });
  });
}

function verifyFiveSourcesAndHeavyReceiptsV48(stage, vMeta, gitHead) {
  if (stage === 'A') {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
    const tauri = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri/tauri.conf.json'), 'utf8'));
    const relTs = fs.readFileSync(path.join(ROOT, 'src/releaseVersion.ts'), 'utf8');
    const cl = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
    assert.equal(lock.version, pkg.version); assert.equal(lock.packages?.['']?.version, pkg.version);
    assert.equal(tauri.version, pkg.version); assert.ok(relTs.includes(`'${pkg.version}'`) && cl.includes(`## [v${pkg.version}]`));
    return;
  }
  for (const rel of [vMeta.balanceMetricsRelPath, `reports/${vMeta.rawVersion}_M07_WT0_SURVIVAL.json`, 'reports/v48/m07/m07_stage_c_receipt.json']) {
    const abs = path.join(ROOT, rel);
    assert.equal(fs.existsSync(abs), true, `Missing Stage C receipt: ${rel}`);
    const data = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const head = data.gitHead ?? data.meta?.gitHead;
    const ver = data.version ?? data.meta?.version;
    assert.equal(head, gitHead, `Receipt ${rel} gitHead ${head} !== ${gitHead}`);
    assert.equal(ver, vMeta.rawVersion, `Receipt ${rel} version ${ver} !== ${vMeta.rawVersion}`);
  }
}

async function executeReleasePipeline(opts, workers) {
  const t0 = performance.now();
  const vMeta = resolvePackageVersionMeta(ROOT);
  const gitHead = getSafeGitHead(ROOT);
  console.log('[Stage A] Running 5-source version check, hygiene, typecheck & single clean dual build...');
  verifyFiveSourcesAndHeavyReceiptsV48('A', vMeta, gitHead);
  runHygieneSync();
  await runTypecheckPool(workers);
  const smokeTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-smoke-'));
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/build_targets.mjs'), '--target=web', `--out-dir=${path.join(smokeTmp, 'dist')}`], { cwd: ROOT, stdio: 'pipe' });
  } finally {
    fs.rmSync(smokeTmp, { recursive: true, force: true });
  }
  execSync('npm run build && npm run build:singlefile', { cwd: ROOT, stdio: 'inherit' });
  await runPool(['scripts/v42/test_v42_p0_atlas_integrity.mjs'], 1);
  const distHashBefore = hashDirectoryTree(path.join(ROOT, 'dist'));
  const sfBefore = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'dist-singlefile/index.html'))).digest('hex');

  console.log(`[Stage B] Running deterministic suites across ${workers} worker(s)...`);
  const coreSuites = resolveCoreSuites();
  const stageB = await runCorePool(coreSuites, workers, { PD_NO_TRACKED_REPORT_WRITE: '1' });

  console.log('[Stage C] Running heavy statistical, WT0-8400 & Matrix-C/Naked/Economy benchmarks...');
  const stageC1 = await runPool(STATISTICAL_SUITES.map((s) => ({ script: s, args: [] })), Math.min(3, workers));
  const stageC2 = await runPool([
    { script: 'scripts/v46/test_v46_07_dual_balance_and_wt0_survival.mjs', args: ['--full-8400'] },
    { script: 'scripts/v48/collect_v48_m05_experiments.mjs', args: ['--candidate-only', '--m07-receipt'] },
  ], 1);
  const stageC = [...stageC1, ...stageC2];

  const skippedRequiresHostChromium = [];
  let stageD = [];
  if (opts.noBrowser) {
    for (const b of BROWSER_SUITES) skippedRequiresHostChromium.push(b.script);
    console.log(`[Stage D] --no-browser active: recorded ${skippedRequiresHostChromium.length} suite(s) in skippedRequiresHostChromium (l4ReleaseReady=false).`);
  } else {
    for (const staleMetric of ['V47_CARD_METRICS.json', 'V47_FLOW_METRICS.json']) {
      fs.rmSync(reportPath(staleMetric, ROOT), { force: true });
    }
    console.log('[Stage D] Starting shared read-only static dist/ server & serial Chromium suites...');
    const srv = await startSharedReadOnlyDistServer(path.join(ROOT, 'dist'));
    try {
      stageD = await runPool(BROWSER_SUITES, 1, { STATIC_DIST_ORIGIN: srv.origin });
    } finally {
      await srv.close();
    }
  }

  console.log('[Stage E] Verifying dist/ & singlefile SHA-256 anti-clobber + Stage C receipts...');
  const distHashAfter = hashDirectoryTree(path.join(ROOT, 'dist'));
  const sfAfter = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'dist-singlefile/index.html'))).digest('hex');
  assert.equal(distHashAfter, distHashBefore, 'Stage E FAILED: dist/ snapshot hash was mutated!');
  assert.equal(sfAfter, sfBefore, 'Stage E FAILED: dist-singlefile/index.html hash was mutated!');
  verifyFiveSourcesAndHeavyReceiptsV48('E', vMeta, gitHead);
  const auditPayload = {
    version: vMeta.rawVersion, displayVersion: vMeta.displayVersion,
    generatedAt: new Date().toISOString(),
    gitHead, sourceCodeSha256: computeSourceCodeDigest(),
    workingTreeDirty: getSafeWorkingTreeDirty(ROOT),
    nodeVersion: process.version,
    platform: `${process.platform}-${process.arch}`,
    elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)),
    distSha256: distHashAfter,
    singlefileSha256: sfAfter,
    distZeroClobberVerified: true,
    deterministicPassed: stageB.length,
    statisticalPassed: stageC.length,
    browserPassed: stageD.length,
    skippedRequiresHostChromium,
    hostL4Command: 'npm run verify:release -- --write-reports',
    l4ReleaseReady: skippedRequiresHostChromium.length === 0,
  };
  const trackedAudit = vMeta.rawVersion.startsWith('4.9.') ? 'docs/v4.9/V49_RELEASE_AUDIT.json'
    : vMeta.rawVersion.startsWith('4.8.') ? 'docs/v4.8/V48_RELEASE_AUDIT.json' : 'docs/v4.7/V47_RELEASE_AUDIT.json';
  const auditFiles = opts.writeReports
    ? [reportPath('RELEASE_AUDIT.json', ROOT), path.join(ROOT, trackedAudit)]
    : [reportPath('RELEASE_AUDIT.json', ROOT), reportPath('V43_RELEASE_AUDIT.json', ROOT), reportPath('V44_RELEASE_AUDIT.json', ROOT)];
  for (const outFile of auditFiles) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(auditPayload, null, 2) + '\n', 'utf8');
  }
  console.log(`[V4.3 verify:release GREEN] deterministic=${stageB.length}, statistical=${stageC.length}, browser=${stageD.length}, skipped=${skippedRequiresHostChromium.length}, l4ReleaseReady=${auditPayload.l4ReleaseReady}`);
}

async function main() {
  const opts = parseCliOptions(process.argv.slice(2));
  const avail = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const workers = Math.max(1, Math.min(6, avail));
  const t0 = performance.now();

  if (opts.tier === 'fast') {
    runHygieneSync();
    const suites = resolveFastSuites(opts.shard);
    console.log(`[V4.3 verify:fast] Running tsc --noEmit + ${suites.length} targeted suite(s) (shard=${opts.shard ?? 'auto'})...`);
    await runTypecheckPool(Math.min(4, workers), suites);
    const sec = ((performance.now() - t0) / 1000).toFixed(2);
    console.log(`[V4.3 verify:fast GREEN] Completed in ${sec}s.`);
    return;
  }

  if (opts.tier === 'core') {
    runHygieneSync();
    const beforeDigest = computeWorkspaceTrackedDigest();
    const coreSuites = resolveCoreSuites();
    console.log(`[V4.3 verify:core] Running tsc --noEmit + ${coreSuites.length} deterministic suites across ${workers} worker(s)...`);
    await runTypecheckPool(workers);
    await runCorePool(coreSuites, workers, { PD_NO_TRACKED_REPORT_WRITE: '1' });
    const afterDigest = computeWorkspaceTrackedDigest();
    assert.equal(afterDigest, beforeDigest, 'verify:core violated zero-write rule on tracked src/scripts/docs files');
    const sec = ((performance.now() - t0) / 1000).toFixed(2);
    console.log(`[V4.3 verify:core GREEN] ${coreSuites.length}/${coreSuites.length} suites passed in ${sec}s (0 tracked-file mutations).`);
    return;
  }

  if (opts.tier === 'release') {
    await executeReleasePipeline(opts, workers);
    return;
  }
  throw new Error(`Unknown --tier=${opts.tier} (expected fast | core | release)`);
}

const isDirectCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectCli) {
  main().catch((err) => {
    console.error('[V4.3 Gate Runner FAILED]', err);
    process.exit(1);
  });
}
