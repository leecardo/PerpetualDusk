#!/usr/bin/env node
/**
 * PerpetualDusk V4.2 · Phase P4 Aggregated Verification Entry (`scripts/v42/test_v42_p4_endgame_realms.mjs`)
 * Covers P4-A (.11 realms & recovery), P4-B (.12 offline & recovery, .13 bundle archive, .15 live integration + M16/crash),
 * and P4-C (.16 F08-F10 release candidate closure). Pass `--with-browser` on a Node >= 22 + local-loopback Chromium host
 * to also chain `.13`/`.14`/`.15` real-Chromium suites.
 */

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const withBrowser = process.argv.includes('--with-browser');

const nodeSuites = [
  'test_v42_11_endgame_realms.mjs',
  'test_v42_11_recovery.mjs',
  'test_v42_12_offline.mjs',
  'test_v42_12_recovery.mjs',
  'test_v42_13_bundle_archive.mjs',
  'test_v42_15_live_integration.mjs',
  'test_v42_15_m16_and_crash.mjs',
  'test_v42_16_release_candidate.mjs',
];

const browserSuites = [
  'test_v42_13_bundle_browser.mjs',
  'test_v42_14_endgame_ui.mjs',
  'test_v42_15_live_browser.mjs',
  'test_v42_15_offline_browser.mjs',
];

for (const script of [...nodeSuites, ...(withBrowser ? browserSuites : [])]) {
  console.log(`\n>>> [V4.2-P4] node scripts/v42/${script}`);
  execFileSync(process.execPath, [`scripts/v42/${script}`], { cwd: root, stdio: 'inherit' });
}

console.log(`\n[V4.2 P4 GREEN] ${nodeSuites.length} core/integration/M16/RC suites${withBrowser ? ` + ${browserSuites.length} real-Chromium suites` : ' (pass --with-browser on Node>=22+Chromium host for CDP UI suites)'} ALL PASSED.`);
