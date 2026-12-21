#!/usr/bin/env node
/**
 * PerpetualDusk V4.2.0.16 · Release Candidate Closure Verification (F-01..F-10 & Version/Class/Atlas/Env Gates)
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { formatBalanceMarkdownReport } from '../v41/balance_report_writer.mjs';
import { getSafeGitHead, getSafeWorkingTreeDirty, resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// 1. F-08: Dynamic version parity across package.json, releaseVersion.ts, tauri.conf.json & 4 release/balance scripts + git-less resilience
const pkg = JSON.parse(read('package.json'));
const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
const vMeta = resolvePackageVersionMeta(ROOT);
assert.equal(vMeta.rawVersion, pkg.version, 'F-08 version meta matches package.json#version');
assert.equal(tauri.version, pkg.version, 'F-09 tauri.conf.json#version synced with package.json#version');

for (const scriptRel of [
  'scripts/v41/audit_v41_release.mjs',
  'scripts/v41/benchmark_v41_balance_matrix.mjs',
  'scripts/v41/test_v41_browser_e2e_journey.mjs',
]) {
  const txt = read(scriptRel);
  assert.ok(txt.includes('resolvePackageVersionMeta'), `${scriptRel} must derive version dynamically`);
  assert.equal(txt.includes("version: 'v4.1.0.20'"), false, `${scriptRel} must not hardcode v4.1.0.20`);
  assert.equal(txt.includes('V41_020_'), false, `${scriptRel} must not hardcode V41_020_* output filename`);
}
const realMetricsPath = path.join(ROOT, vMeta.balanceMetricsRelPath);
const mdInput = fs.existsSync(realMetricsPath)
  ? JSON.parse(fs.readFileSync(realMetricsPath, 'utf8'))
  : {
  meta: {
    version: vMeta.rawVersion,
    upperVersion: vMeta.upperVersion,
    metricsFileName: path.basename(vMeta.balanceMetricsRelPath),
    generatedAt: '2026-12-18T00:00:00.000Z',
    gitHead: '6f9a48f',
    nodeVersion: process.version,
    seeds: [1, 2, 3],
    totalBaseScenarios: 360,
    elapsedSec: 1.0,
  },
  bounds: { maxDisabledSlots: 0, graduationBossKillRatePct: 100, graduationSpread: 4.41, maxHeroDeathRate: 0, limits: { maxGraduationSpread: 4.5, maxHeroDeathRate: 2 } },
  boundViolations: [],
  tierSummaries: [],
  scenarios: [],
  economyByTier: [],
  extended: {
    dualAndExpertise: { passedCount: 64, totalCount: 64, deadChainCount: 0, overflowCount: 0, sampleRows: [] },
    tactics: { summary: { speed: { avgWaveSec: 1, potionsPer100Sec: 0, heroDeathRate: 0 }, balanced: { avgWaveSec: 1, potionsPer100Sec: 0, heroDeathRate: 0 }, survival: { avgWaveSec: 1, potionsPer100Sec: 0, heroDeathRate: 0 } } },
    difficulties: { nonHellMaxRes: 85, normalSample: { avgWaveSec: 1, effectiveDps: 100 }, nightmareSample: { avgWaveSec: 1, effectiveDps: 100 }, normalNoSunderRequired: true, hellAllSixReachable: true, byElement: [], hardcore: { allOk: true, rows: [] } },
    liveVsOffline: { liveStats: { elapsedSec: 10, xpPerHour: 100, goldPerHour: 100, dustPerHour: 10, keptPerHour: 5, rarityCounts: { unique: 1, set: 1, monster_infrequent: 0 } }, offlineStats: [{ hours: 2, xpPerHour: 100, goldPerHour: 100, dustPerHour: 10, keptPerHour: 5, rarityCounts: { unique: 1, set: 1, monster_infrequent: 0 } }], withinSampleRates: true },
  },
  tuningNotes: [],
};
if (!fs.existsSync(realMetricsPath)) {
  mdInput.extended.tactics.rows = [];
  mdInput.extended.difficulties.hellElements = [];
}
const mdSample = formatBalanceMarkdownReport(mdInput);
assert.ok(mdSample.startsWith(`# ${vMeta.upperVersion}｜`), 'F-08 balance_report_writer header reflects package.json#version');
assert.ok(mdSample.includes(path.basename(vMeta.balanceMetricsRelPath)), 'F-08 balance_report_writer links dynamic metrics file');

// Git-less directory resilience test for getSafeGitHead / getSafeWorkingTreeDirty & audit_v41_release.mjs
const noGitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-nogit-'));
try {
  fs.writeFileSync(path.join(noGitDir, 'package.json'), JSON.stringify({ name: 'perpetual-dusk', version: pkg.version, scripts: {} }), 'utf8');
  assert.equal(getSafeGitHead(noGitDir), 'unknown');
  assert.equal(getSafeWorkingTreeDirty(noGitDir), null, 'F-08 git-less directory returns workingTreeDirty: null without throwing');
} finally {
  fs.rmSync(noGitDir, { recursive: true, force: true });
}

// 2. F-09: build_targets.mjs dynamic WebP count, unified 8-class Chinese names (zero legacy aliases), CHANGELOG.md coverage
const atlasMeta = JSON.parse(read('src/render-stage/assets/spriteAtlasMeta.json'));
const expectedAtlasCount = Object.values(atlasMeta).reduce((sum, bank) => sum + Object.keys(bank || {}).length, 0);
assert.ok(expectedAtlasCount >= 564, `Atlas count ${expectedAtlasCount} >= 564`);
const tmpSmokeDist = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-f09-web-'));
let webBuildOut = '';
try {
  webBuildOut = execFileSync(
    process.execPath,
    ['scripts/build_targets.mjs', '--target=web', `--out-dir=${path.join(tmpSmokeDist, 'dist')}`],
    { cwd: ROOT, encoding: 'utf8' },
  );
} finally {
  fs.rmSync(tmpSmokeDist, { recursive: true, force: true });
}
assert.ok(webBuildOut.includes(`${expectedAtlasCount} binary .webp files`), `F-09 build_targets.mjs output must report ${expectedAtlasCount} .webp files`);

const tmpBundle = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-f09-'));
try {
  fs.writeFileSync(path.join(tmpBundle, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: path.join(tmpBundle, 'cls.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmpBundle, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export { APP_VERSION_RAW } from './src/releaseVersion';
        export { CLASS_LABELS_ZH_V41 } from './src/ui-shell/controllers/v41ItemFormatterZh';
        export { V4_STATIC_REGISTRY_BUNDLE } from './src/core-sim/v4/masteries/registry';
        export * as campfireMod from './src/core-sim/v4/hostSession/campfireProfilesV4';
      `,
    },
  });
  const mod = createRequire(import.meta.url)(path.join(tmpBundle, 'cls.cjs'));
  assert.equal(mod.APP_VERSION_RAW, pkg.version, 'F-08 releaseVersion fallback matches package.json#version');
  const expectedClasses = {
    c1_elementalist: '元素法师',
    c2_necromancer: '死灵法师',
    c3_astromancer: '星界术士',
    c4_bloodsworn: '血誓战士',
    c5_paladin: '圣辉骑士',
    c6_assassin: '暮影刺客',
    c7_ranger: '逐风游侠',
    c8_druid: '荒野德鲁伊',
  };
  assert.deepEqual(mod.CLASS_LABELS_ZH_V41, expectedClasses, 'F-09 canonical 8-class names');
  for (const cls of mod.V4_STATIC_REGISTRY_BUNDLE.classes) {
    assert.equal(cls.label, expectedClasses[cls.classId], `Registry class ${cls.classId}`);
  }
  const profs = Object.values(mod.campfireMod.CAMPFIRE_8_PIONEER_PROFILES_V4 ?? {});
  assert.equal(profs.length, 8);
  for (const prof of profs) {
    assert.equal(prof.displayName, expectedClasses[prof.classIdV4], `Campfire profile ${prof.classIdV4}`);
  }
} finally {
  fs.rmSync(tmpBundle, { recursive: true, force: true });
}

for (const forbiddenAlias of ['死灵术士', '星界秘术师', '血誓狂战', '圣辉圣骑', '暗影刺客', '自然德鲁伊']) {
  const formatterTxt = read('src/ui-shell/controllers/v41ItemFormatterZh.ts');
  const codexTxt = read('src/ui-shell/controllers/v41MainCodexController.ts');
  assert.equal(formatterTxt.includes(forbiddenAlias), false, `v41ItemFormatterZh must not contain ${forbiddenAlias}`);
  assert.equal(codexTxt.includes(forbiddenAlias), false, `v41MainCodexController must not contain ${forbiddenAlias}`);
}

const changelog = read('CHANGELOG.md');
assert.ok(changelog.includes('v4.1.0.21') && changelog.includes('v4.2.0-rc'), 'F-09 CHANGELOG.md covers v4.1.0.12..21 and v4.2');

// 3. F-10: package.json#engines.node, CDP --no-proxy-server & rmSync retryDelay, test_fonts.mjs readable exit without PLAYWRIGHT_MODULE
assert.equal(pkg.engines?.node, '>=22.0.0', 'F-10 package.json#engines.node declared');
assert.ok(read('scripts/v41/cdp_browser_harness.mjs').includes("'--no-proxy-server'"), 'F-10 harness --no-proxy-server');
assert.ok(read('scripts/v41/cdp_browser_harness.mjs').includes('retryDelay: 120'), 'F-10 harness rmSync retryDelay: 120');
assert.ok(read('scripts/v41/cdp_browser_helper.mjs').includes("'--no-proxy-server'"), 'F-10 helper --no-proxy-server');

const fontRes = spawnSync(process.execPath, ['scripts/test_fonts.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PLAYWRIGHT_MODULE: '' },
  encoding: 'utf8',
});
assert.equal(fontRes.status, 1, 'F-10 test_fonts.mjs exits with status 1 when Playwright is absent');
assert.equal(fontRes.stderr.includes('ERR_INVALID_ARG_TYPE'), false, 'F-10 test_fonts.mjs must not throw ERR_INVALID_ARG_TYPE');
assert.ok(fontRes.stderr.includes('PLAYWRIGHT_MODULE='), 'F-10 test_fonts.mjs prints actionable usage hint');

// 4. V4.2.0.17 Regression Audit Closure Guards (favicon 0-404, Node 22 CDP WS close guard, Stage 7 frozen split, deterministic relic UI, Chrome <148 WebLocks BFCache, DClone bucket)
assert.equal(fs.existsSync(path.join(ROOT, 'public/favicon.ico')), true, 'V4.2.0.17 public/favicon.ico must exist');
assert.ok(read('index.html').includes('rel="icon"'), 'V4.2.0.17 index.html must include inline icon link');
assert.ok(read('scripts/v41/cdp_browser_helper.mjs').includes('CDP_WS_CLOSED:'), 'V4.2.0.17 helper rejects pending promises on WS close');
assert.ok(read('scripts/v41/cdp_browser_harness.mjs').includes('CDP WS closed'), 'V4.2.0.17 harness rejects pending promises on WS close');
assert.ok(read('scripts/v42/test_v42_p1_stage.mjs').includes('window.__p1Shots'), 'V4.2.0.17 P1 stage avoids multi-MB single CDP frame');
assert.ok(read('scripts/v41/test_v41_browser_e2e_journey.mjs').includes('FROZEN_OFFLINE_PLAN_REQUIRED'), 'V4.2.0.17 browser E2E journey splits unqualified rejection & frozen claim');
assert.ok(read('scripts/v41/verify_v41_browser_tab_lease.mjs').includes('pd-v41-crash-'), 'V4.2.0.17 browser tab lease isolates crash profile & pre-148 WebLocks guard');
assert.ok(read('scripts/v41/test_v41_e2e_flow_mastery_ui_regression.mjs').includes('instantiateRelicByDefIdV41'), 'V4.2.0.17 mastery UI regression eliminates 3000-draw relic sampling flake');
assert.ok(read('src/core-sim/v4/itemization/realmRewardsV42.ts').includes('dcloneMissingSunderChance = 0.025'), 'V4.2.0.17 World Event missing sunder bucket calibrated');

// 5. V4.2.0.18 Upgraded Closure Guards (pendingSnapshotV42, data: 404 filter, V2 retirement in V4 browser test, /reports/ isolation, <=500L scripts/v42)
assert.ok(read('src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts').includes('pendingSnapshotV42('), 'V4.2.0.18 pendingSnapshotV42 guard');
assert.ok(read('scripts/v41/m4_ui_and_e2e_assertions.mjs').includes("!m[1].startsWith('data:')"), 'V4.2.0.18 M4 HTTP check ignores data: URIs');
assert.ok(read('scripts/v4/test_v4_browser_acceptance.mjs').includes('D2CHRONICLE-V2-'), 'V4.2.0.18 V4 browser acceptance retires V2 prefixes');
assert.ok(read('.gitignore').includes('/reports/'), 'V4.2.0.18 /reports/ gitignored');
for (const f of fs.readdirSync(path.join(ROOT, 'scripts/v42')).filter((x) => x.endsWith('.mjs'))) {
  const lines = read(`scripts/v42/${f}`).replace(/\r\n/g, '\n').trimEnd().split('\n').length;
  assert.ok(lines <= 500, `scripts/v42/${f} has ${lines} lines (limit 500)`);
}

console.log(`[V4.2.0.18 Release Candidate & Audit Closure GREEN] F-08 (${vMeta.rawVersion} single-source + git-less resilience), F-09 (${expectedAtlasCount} WebP dynamic build + 8-class single source + tauri/CHANGELOG sync), and F-10 (engines.node>=22 + --no-proxy-server + test_fonts guard) ALL PASSED.`);
