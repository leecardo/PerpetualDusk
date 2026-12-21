#!/usr/bin/env node
// Phase entry: reuse the authoritative catalog, combat and real UI vectors.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const browserOnly = process.argv.includes('--browser-only');
for (const script of (browserOnly ? ['test_v42_09_waypoint_codex_ui.mjs'] : [
  'test_v42_04_waypoint_catalog.mjs',
  'test_v42_0_5_monsters_and_status.mjs',
  'test_v42_0_6_waves_and_combat.mjs',
  'test_v42_09_waypoint_codex_ui.mjs',
])) {
  execFileSync(process.execPath, [`scripts/v42/${script}`], { cwd: root, stdio: 'inherit' });
}
console.log('[V4.2 P2 GREEN] M03/M04/M07/M13/M14 and M20 waypoint flows passed.');
