#!/usr/bin/env node
/**
 * PerpetualDusk V4.2 · Unified One-Command Host Release Audit (`npm run audit:v42-release`)
 * Runs initial Vite build, starts 5-minute Hardcore soak concurrently on an immutable dist copy,
 * runs 27-check legacy V4.1 audit, V4 archive rejection, P0-P4 (with real Chromium suites),
 * equipment/mastery supplements, and restores a clean verified Vite Web build at the end.
 * Pass `--skip-soak` to skip the 5-minute hardcore soak during quick verification.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSafeGitHead, getSafeWorkingTreeDirty, reportPath, resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const vMeta = resolvePackageVersionMeta(root);
const skipSoak = process.argv.includes('--skip-soak');
const started = new Date().toISOString();
const results = [];
const shotsDir = join(root, 'reports', 'stage');
mkdirSync(shotsDir, { recursive: true });

const nodeV42 = (name, ...extra) => ['node', `scripts/v42/test_${name}.mjs`, ...extra];
const npmRun = (key, ...extra) => ['npm', 'run', key, ...(extra.length ? ['--', ...extra] : [])];

async function runStep(id, command) {
  const t0 = performance.now();
  const [bin, ...args] = command;
  const proc = spawn(bin === 'node' ? process.execPath : bin, args, {
    cwd: root,
    env: { ...process.env, STAGE_SHOTS: shotsDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  for (const stream of [proc.stdout, proc.stderr]) {
    stream.on('data', (chunk) => {
      log += chunk;
      process.stdout.write(chunk);
    });
  }
  const exitCode = await new Promise((resolve) => {
    proc.on('error', (error) => { log += error.message; });
    proc.on('close', (code) => resolve(code ?? -1));
  });
  const logName = `${id}.log`;
  writeFileSync(reportPath(logName, root), log, 'utf8');
  const status = exitCode === 0 ? 'PASS' : 'FAIL';
  results.push({ id, command: command.join(' '), status, exitCode, log: `${vMeta.rawVersion}_${logName}`, ms: Math.round(performance.now() - t0) });
  console.log('[%s] %s', status, id);
  return status === 'PASS';
}

const built = await runStep('initial-web', npmRun('build'));
const soakPromise = built && !skipSoak ? runStep('hardcore-5min', nodeV42('v42_16_hardcore')) : Promise.resolve(true);

const checks = [
  ['legacy-v41-audit', npmRun('audit:v41-release')],
  ['v4-archive-v2-reject', npmRun('test:v4-browser-acceptance')],
  ['p0-atlas', nodeV42('v42_p0_atlas_integrity')],
  ['p0-baseline', nodeV42('v42_p0_baseline')],
  ['p0-storage', nodeV42('v42_p0_storage')],
  ['p1-stage', nodeV42('v42_p1_stage')],
  ['p2-waypoints', nodeV42('v42_p2_waypoints_and_ecology')],
  ['p3-targeted-loot', nodeV42('v42_p3_targeted_loot')],
  ['p4-endgame-all', nodeV42('v42_p4_endgame_realms', '--with-browser')],
  ['archery-fixes', nodeV42('archery_equipment_fixes')],
  ['equipment-ui-fixes', nodeV42('equipment_ui_fixes')],
  ['inventory-cap-fixes', nodeV42('inventory_capacity_fixes')],
  ['shield-swap-fixes', nodeV42('shield_swap_and_attr_alignment')],
  ['equip-quality-cap', ['node', 'scripts/v41/test_equipment_quality_and_capacity.mjs']],
  ['mastery-numbers', ['node', 'scripts/v41/test_v41_mastery_numbers.mjs']],
  ['starter-smart-wear', ['node', 'scripts/v41/test_v41_starter_smart_wear.mjs']],
];

for (const [id, cmd] of checks) {
  await runStep(id, cmd);
}
const soakOk = await soakPromise;
await runStep('final-web-restore', npmRun('build'));
await runStep('final-atlas-verify', nodeV42('v42_p0_atlas_integrity'));

const passed = results.filter((r) => r.status === 'PASS').length;
const allGreen = Boolean(built) && Boolean(soakOk) && passed === results.length;
const summary = {
  version: vMeta.rawVersion,
  displayVersion: vMeta.displayVersion,
  gitHead: getSafeGitHead(root),
  workingTreeDirty: getSafeWorkingTreeDirty(root),
  started,
  finished: new Date().toISOString(),
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  skipSoak,
  totalChecks: results.length,
  passed,
  automatedChecksPassed: allGreen,
  l4ReleaseReady: allGreen && !skipSoak,
  results,
};
const outFile = join(root, 'reports', 'V42_RELEASE_AUDIT.json');
writeFileSync(outFile, JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(`V4.2 Release Audit: ${passed}/${results.length} passed (l4ReleaseReady=${summary.l4ReleaseReady}) -> reports/V42_RELEASE_AUDIT.json`);
if (!allGreen) process.exitCode = 1;
