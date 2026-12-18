#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Unified Release Closure Audit Gate (`npm run audit:v41-release`)
 * Chains typecheck, hygiene, web+singlefile builds, V4/V4.1 regressions, .17/.18/.19 gates,
 * 360-scene balance matrix, and real Chromium Desktop+Mobile E2E journey.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSafeGitHead, getSafeWorkingTreeDirty, resolvePackageVersionMeta } from './release_version_meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const MANDATORY_STEPS = [
  { id: 'typecheck', cmd: 'npm run typecheck', source: 'core' },
  { id: 'hygiene', cmd: 'npm run check:v4-hygiene', source: 'core' },
  { id: 'build_singlefile', cmd: 'npm run build:singlefile', source: 'core' },
  { id: 'v4_p3a', cmd: 'npm run test:v4-p3a', source: 'v4' },
  { id: 'v4_roadmap05', cmd: 'npm run test:v4-roadmap05', source: 'v4.1.0.17' },
  { id: 'v41_live_build', cmd: 'node scripts/v41/live_build_regression.mjs', source: 'v4.1.0.13' },
  { id: 'v41_m0', cmd: 'npm run test:v41-m0', source: 'v4.1' },
  { id: 'v41_m1', cmd: 'npm run test:v41-m1', source: 'v4.1' },
  { id: 'v41_m2', cmd: 'npm run test:v41-m2', source: 'v4.1' },
  { id: 'v41_m3', cmd: 'npm run test:v41-m3', source: 'v4.1' },
  { id: 'v41_m4', cmd: 'npm run test:v41-m4', source: 'v4.1' },
  // M4 builds the standalone esbuild target. Restore the Vite web build for browser journeys.
  { id: 'build_web', cmd: 'npm run build', source: 'core' },
  { id: 'v41_p0_bridge', cmd: 'npm run test:v41-p0-bridge', source: 'v4.1' },
  { id: 'v41_p2_affixes', cmd: 'npm run test:v41-p2-affixes', source: 'v4.1' },
  { id: 'v41_p3_uniques_relics_merc', cmd: 'npm run test:v41-p3-uniques-relics-merc', source: 'v4.1' },
  { id: 'v41_live_rescue', cmd: 'npm run test:v41-live-rescue', source: 'v4.1.0.12' },
  { id: 'v41_gear_effects', cmd: 'npm run test:v41-gear-effects', source: 'v4.1.0.14' },
  { id: 'v41_live_loot', cmd: 'npm run test:v41-live-loot', source: 'v4.1.0.15' },
  { id: 'v41_regression', cmd: 'npm run test:v41-regression', source: 'v4.1' },
  { id: 'v41_ui_integrity', cmd: 'npm run test:v41-ui-integrity', source: 'v4.1' },
  { id: 'v41_tab_lease', cmd: 'npm run test:v41-tab-lease', source: 'v4.1.0.16' },
  { id: 'v41_offline_claim', scriptKey: 'test:v41-offline-claim', cmd: 'npm run test:v41-offline-claim', source: 'v4.1.0.17' },
  { id: 'v41_mf_economy', scriptKey: 'test:v41-mf-economy', cmd: 'npm run test:v41-mf-economy', source: 'v4.1.0.18' },
  { id: 'v41_jewel_relic_lifecycle', scriptKey: 'test:v41-jewel-relic-lifecycle', cmd: 'npm run test:v41-jewel-relic-lifecycle', source: 'v4.1.0.18' },
  { id: 'v41_browser_lease', scriptKey: 'test:v41-browser-lease', cmd: 'npm run test:v41-browser-lease', source: 'v4.1.0.18' },
  { id: 'v41_balance', cmd: 'npm run audit:v41-balance', source: 'v4.1.0.19' },
  { id: 'v41_browser_e2e', cmd: 'npm run test:v41-browser-e2e', source: 'v4.1.0.19' },
];

function getGitHead() {
  return getSafeGitHead(ROOT);
}

function runOneStep(step, pkgScripts) {
  if (step.scriptKey && !pkgScripts[step.scriptKey]) {
    return {
      id: step.id,
      source: step.source,
      cmd: step.cmd,
      status: 'PENDING_MERGE',
      durationMs: 0,
      note: `Script "${step.scriptKey}" not yet present on this branch (owned by ${step.source})`,
    };
  }
  const t0 = performance.now();
  try {
    execSync(step.cmd, { cwd: ROOT, stdio: 'pipe', encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    return { id: step.id, source: step.source, cmd: step.cmd, status: 'PASS', durationMs: Math.round(performance.now() - t0) };
  } catch (err) {
    const lines = String(err.stderr || err.stdout || err.message || '').trim().split('\n');
    const tail = [lines.find((line) => /error|failed|assertion/i.test(line)), ...lines.slice(-4)].filter(Boolean).join(' | ');
    return {
      id: step.id,
      source: step.source,
      cmd: step.cmd,
      status: 'FAIL',
      durationMs: Math.round(performance.now() - t0),
      note: tail.slice(0, 320),
    };
  }
}

function main() {
  const reportOnly = process.argv.includes('--report-only');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const pkgScripts = pkg.scripts || {};
  const t0 = performance.now();
  const results = [];

  for (const step of MANDATORY_STEPS) {
    const res = runOneStep(step, pkgScripts);
    results.push(res);
    const badge = res.status === 'PASS' ? 'PASS' : res.status === 'PENDING_MERGE' ? 'PEND' : 'FAIL';
    console.log(`  [${badge}] ${res.id.padEnd(28)} (${res.source.padEnd(9)}) ${res.durationMs}ms${res.note ? ' :: ' + res.note : ''}`);
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  const pending = results.filter((r) => r.status === 'PENDING_MERGE').length;
  const elapsedSec = Number(((performance.now() - t0) / 1000).toFixed(2));

  const vMeta = resolvePackageVersionMeta(ROOT);
  const summary = {
    version: vMeta.rawVersion,
    displayVersion: vMeta.displayVersion,
    generatedAt: new Date().toISOString(),
    gitHead: getGitHead(),
    workingTreeDirty: getSafeWorkingTreeDirty(ROOT),
    nodeVersion: process.version,
    elapsedSec,
    totalChecks: results.length,
    passed,
    failed,
    pendingMerge: pending,
    automatedChecksPassed: failed === 0 && pending === 0,
    l4ReleaseReady: false,
    releaseNote: 'Automation only; manual sign-off and device coverage are not inferred from green gates.',
    results,
  };
  const outPath = path.join(ROOT, vMeta.releaseAuditRelPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');

  console.log(`\n[V4.1 Release Audit] passed=${passed}/${results.length}, failed=${failed}, pendingMerge=${pending}, elapsed=${elapsedSec}s, l4ReleaseReady=${summary.l4ReleaseReady}`);
  if (!reportOnly && (failed > 0 || pending > 0)) {
    process.exit(1);
  }
}

main();
