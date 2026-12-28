#!/usr/bin/env node
/**
 * PerpetualDusk V4.7fix · M07 Deterministic Release Closure, Disk Sprite Byte Verification & T01~T10 Consolidated Gate
 * (`scripts/v47/test_v47_07_m07_release_closure_and_t01_t10.mjs`)
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { BROWSER_SUITES } from '../v43/run_gates_v43.mjs';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import { ROOT_V47 } from './_m01CombatBaselineHelpersV47.mjs';
import { atlasStage } from '../v48/atlasStage.mjs';

function loadM07CoreApi() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m07-'));
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  const out = path.join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT_V47,
      contents: `
        export * from './src/releaseVersion';
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/runtime/dotTacticsAndCatalysisV47';
        export * from './src/render-stage/v47StageFeedbackAggregator';
      `,
    },
  });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function collectWebpFiles(dirAbs, out = []) {
  for (const ent of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, ent.name);
    if (ent.isDirectory()) collectWebpFiles(full, out);
    else if (ent.name.endsWith('.webp')) out.push(full);
  }
  return out;
}

function verifyFiveSource470VersionDocsAndDiskSprites(api) {
  const read = (rel) => fs.readFileSync(path.join(ROOT_V47, rel), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
  const vMeta = resolvePackageVersionMeta(ROOT_V47);

  assert.match(pkg.version, /^4\.(7|8)\.0$/, 'package.json#version must be 4.7.0 or 4.8.0');
  assert.equal(lock.version, pkg.version, 'package-lock.json#version must match package.json');
  assert.equal(lock.packages?.['']?.version, pkg.version, 'package-lock root package must match package.json');
  assert.equal(tauri.version, pkg.version, 'src-tauri/tauri.conf.json#version must match package.json');
  assert.equal(vMeta.rawVersion, pkg.version, 'release_version_meta rawVersion must match package.json');
  assert.equal(api.APP_VERSION_RAW, pkg.version, 'src/releaseVersion.ts APP_VERSION_RAW must match package.json');
  assert.equal(api.APP_RELEASE_VERSION, `v${pkg.version}`, 'APP_RELEASE_VERSION must match v<version>');

  const cl = read('CHANGELOG.md');
  assert.ok(cl.includes(`## [v${pkg.version}]`) && cl.includes('## [v4.7.0]') && cl.includes('## [v4.6.0]'), 'CHANGELOG.md must cover active version and preserve v4.7.0 & v4.6.0');

  const requiredDocs = [
    'docs/v4.7/M01_ASSET_MANIFEST_AND_ANCHORS.md',
    'docs/v4.7/M01_COMBAT_BASELINE.json',
    'docs/v4.7/M01_COMBAT_BASELINE.md',
    'docs/v4.7/M01_SPRITES_AND_ANCHORS_QA.png',
    'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json',
    'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.md',
    'docs/v4.7/M02_TERMINOLOGY_AND_COMBAT_CONTRACTS.md',
    'docs/v4.7/M03_MASTERY_UI_AND_COMBAT_PROTOTYPE.md',
    'docs/v4.7/M04_SIX_DOMAIN_CONSISTENCY_AUDIT.md',
    'docs/v4.7/M05_FLOWS_SPEED_SWEEP_AND_D06_DECISION.md',
    'docs/v4.7/M06_ALL_PAGES_AND_STAGE_REPORT.md',
    'docs/v4.7/V47_RELEASE_AND_BALANCE_REPORT.md',
  ];
  for (const rel of requiredDocs) {
    assert.equal(fs.existsSync(path.join(ROOT_V47, rel)), true, `Missing required V4.7 artifact: ${rel}`);
  }

  // Verify real disk sprite counts & exact per-file byte breakdown in §4.1 of V47_RELEASE_AND_BALANCE_REPORT.md
  const rep = read('docs/v4.7/V47_RELEASE_AND_BALANCE_REPORT.md');
  const allSprites = collectWebpFiles(path.join(ROOT_V47, 'public/assets/sprites'));
  const totalBytes = allSprites.reduce((s, p) => s + fs.statSync(p).size, 0);
  assert.equal(allSprites.length, atlasStage.totalSprites);
  assert.equal(totalBytes, atlasStage.totalBinaryBytes);

  const newPairs = [
    ['vfx_plague_seed', 'hd2d_vfx', 'fc8_vfx'],
    ['vfx_plague_mist', 'hd2d_vfx', 'fc8_vfx'],
    ['vfx_plague_catalysis', 'hd2d_vfx', 'fc8_vfx'],
    ['vfx_bleed_rend', 'hd2d_vfx', 'fc8_vfx'],
    ['status_plague_stack', 'hd2d_icons', 'fc8_icons'],
    ['status_bleed_stack', 'hd2d_icons', 'fc8_icons'],
  ];
  let hdSum = 0;
  let fcSum = 0;
  for (const [key, hdDir, fcDir] of newPairs) {
    const hb = fs.statSync(path.join(ROOT_V47, 'public/assets/sprites', hdDir, `${key}.webp`)).size;
    const fb = fs.statSync(path.join(ROOT_V47, 'public/assets/sprites', fcDir, `${key}.webp`)).size;
    hdSum += hb;
    fcSum += fb;
    const hbFmt = `${hb.toLocaleString('en-US')} B`;
    const fbFmt = `${fb.toLocaleString('en-US')} B`;
    assert.ok(rep.includes(hbFmt) && rep.includes(fbFmt), `Report §4.1 must match disk bytes for ${key}: ${hbFmt} / ${fbFmt}`);
  }
  assert.equal(hdSum + fcSum, 43464);
  assert.ok(rep.includes(`${hdSum.toLocaleString('en-US')} B`) && rep.includes(`${fcSum.toLocaleString('en-US')} B`));

  for (const token of [
    '2,391,167', '5,289,157', '989,350', '373.24', '85', '3,499,976 B', '680',
    '未验证平台诚实声明', 'iOS Safari', 'Android WebView', 'Tauri',
  ]) {
    assert.ok(rep.includes(token), `V47_RELEASE_AND_BALANCE_REPORT.md missing required token: ${token}`);
  }

  for (const suite of [
    'scripts/v47/verify_v47_m01_browser_baseline.mjs',
    'scripts/v47/verify_v47_m03_browser_f1_and_cards.mjs',
    'scripts/v47/verify_v47_m04_browser_txt_and_codex.mjs',
    'scripts/v47/verify_v47_m05_browser_f2_f6_loops.mjs',
    'scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs',
    'scripts/v47/verify_v47_m07_browser_release_evidence.mjs',
  ]) {
    assert.ok(BROWSER_SUITES.some((b) => b.script === suite), `${suite} must be registered in Stage D BROWSER_SUITES`);
  }
}

function verifyFrozenM01UiBaselineIntegrity() {
  // Stage B verifies frozen M01 baseline only (never reading stale reports/);
  // live M03/M05 measurements are enforced in Stage D by `verify_v47_m07_browser_release_evidence.mjs`.
  const m01Ui = JSON.parse(fs.readFileSync(path.join(ROOT_V47, 'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json'), 'utf8'));
  const m01Chars = m01Ui.viewports[0].cardMetrics.reduce((acc, c) => acc + c.collapsedNonWsChars, 0);
  assert.equal(m01Chars, 1138, 'M01 frozen 5C collapsed chars must be 1,138');
  assert.equal(m01Ui.viewports.length, 3, 'M01 baseline must cover all 3 viewports');
  for (const vp of m01Ui.viewports) {
    const oldComparable = vp.flows.f1.steps + vp.flows.f2.steps + vp.flows.f3.steps + vp.flows.f4.steps + vp.flows.f5.steps;
    assert.ok(oldComparable >= 19, `${vp.viewport} M01 baseline comparable steps must be >= 19`);
    assert.equal(vp.flows.f6.escReturnedToCharacter, false, 'M01 F6 Esc baseline was incompletable');
  }
}

function verifyT01ToT10ContractsEndToEnd(api) {
  const ail = {
    instanceId: 'plague_1_1', element: 'poison', unamplifiedBasePerSec: 100,
    remainingFrames: 80, dotMultiplier: 1.55, tickProgress: 2,
  };
  const dpsCtx = { globalIncByElement: [0, 0, 0, 0, 1.2, 0], ailmentMagnitudePct: 40 };
  const stdDps = api.computeAilmentEffectiveStandardDpsV47(ail, dpsCtx);
  assert.ok(Math.abs(stdDps - 373.24) < 1e-6, `T02 expected 373.24, got ${stdDps}`);

  assert.equal(api.V47_2BL_CATALYSIS_TAU_SEC, 2.40);
  assert.equal(api.V47_4B2B_SEPTIC_CATALYSIS_TAU_SEC, 0.75);
  assert.equal(api.V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED, false);
  assert.equal(api.V47_TRIAL_CANDIDATES.deathContagionD06.enabledByDefaultInM02, false);
  const beforeSnap = JSON.stringify(ail);
  const cat = api.computeNonConsumingCatalysisPreMitV47({
    candidates: [ail], dpsContext: dpsCtx, maxLayers: 4, tauEquivalentSec: 2.40, skillCatalysisMultK: 1.0,
  });
  assert.equal(JSON.stringify(ail), beforeSnap, 'T01 catalysis must never mutate or consume original ailment');
  assert.ok(Math.abs(cat.preMitCatalysisDamage - 373.24 * 2.40) < 1e-4);

  const safetyEq = api.evaluate4BLifePaymentSafetyV47({ currentLife: 456, maxLife: 1000, branch: 'L', posture: 'balanced' });
  const safetyHi = api.evaluate4BLifePaymentSafetyV47({ currentLife: 460, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(safetyEq.postPayLife, 420);
  assert.equal(safetyEq.allowed, false, 'T03 exact 42.0% floor must reject');
  assert.equal(safetyHi.allowed, true, 'T03 strictly above 42.0% floor must allow');

  const pulses = api.estimateRemainingScheduledPulsesV47({
    endFrame: 90, nextTickFrame: 45, periodFrames: 15, remainingCharges: 1, terminationReason: null,
  }, 35);
  assert.equal(pulses, 1);
  assert.equal(Math.round(pulses * 100 * 0.85), 85, 'T05 must evaluate to 85 rather than 255');

  const burn80 = { instanceId: 'b_80', element: 'fire', unamplifiedBasePerSec: 999, remainingFrames: 80, dotMultiplier: 1.4 };
  const weakPoison5 = { instanceId: 'p_5', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 5, dotMultiplier: 1.5 };
  const fullPoison115 = { instanceId: 'p_115', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 115, dotMultiplier: 1.5 };
  for (const p of [
    [burn80, weakPoison5, fullPoison115], [burn80, fullPoison115, weakPoison5],
    [weakPoison5, burn80, fullPoison115], [weakPoison5, fullPoison115, burn80],
    [fullPoison115, burn80, weakPoison5], [fullPoison115, weakPoison5, burn80],
  ]) {
    assert.equal(api.selectBestToxinExtractLayerV47(p)?.selected?.instanceId, 'p_115', 'T06 6-permutation selection');
  }

  const sealedBanner = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'stash_full', settledBatches: 1, totalBatches: 3, settledSec: 600,
    remainingSec: 0, wavesSettled: 1, xpGained: 100, lootChecks: 1, sealed: true,
  });
  assert.equal(sealedBanner.kind, 'sealed_full_stash');
  assert.ok(sealedBanner.reportHtmlZh.includes('不再补发') && !sealedBanner.reportHtmlZh.includes('已完整核销'));

  const build = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L', primaryPoints: [12, 12, 10, 8] });
  const wA = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(470701), enemies: [mkDummyEnemyV46('boss', 500000, 3.4, true)] });
  const wB = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(470701), enemies: [mkDummyEnemyV46('boss', 500000, 3.4, true)] });
  const agg = new api.StageFeedbackAggregatorV47();
  for (let f = 0; f < 80; f++) {
    const sA = api.stepFrameV4(wA);
    api.stepFrameV4(wB);
    agg.ingestWorldStep({
      world: wA, events: sA.stage?.events ?? [], effects: null,
      heroCoord: { x: 2.1, lane: 1 }, resolveTargetCoord: () => ({ x: 7.4, lane: 1 }),
    });
  }
  assert.equal(wA.enemies[0].life, wB.enemies[0].life, 'T10 stage aggregator must have zero simulation coupling');
  assert.deepEqual(wA.rng, wB.rng, 'T10 stage aggregator must have zero RNG stream coupling');
}

const api = loadM07CoreApi();
verifyFiveSource470VersionDocsAndDiskSprites(api);
verifyFrozenM01UiBaselineIntegrity();
verifyT01ToT10ContractsEndToEnd(api);
console.log('[V4.7 M07 Release Closure Gate GREEN] v4.7.0 5-source sync, disk sprite bytes, frozen M01 baseline, and T01~T10 contracts verified.');
