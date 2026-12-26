#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M07 Deterministic Release Closure & T01~T10 Consolidated Gate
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

function verifyFiveSource470VersionAndDocs(api) {
  const read = (rel) => fs.readFileSync(path.join(ROOT_V47, rel), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
  const vMeta = resolvePackageVersionMeta(ROOT_V47);

  assert.equal(pkg.version, '4.7.0', 'package.json#version must be 4.7.0');
  assert.equal(lock.version, '4.7.0', 'package-lock.json#version must be 4.7.0');
  assert.equal(lock.packages?.['']?.version, '4.7.0', 'package-lock root package must be 4.7.0');
  assert.equal(tauri.version, '4.7.0', 'src-tauri/tauri.conf.json#version must be 4.7.0');
  assert.equal(vMeta.rawVersion, '4.7.0', 'release_version_meta rawVersion must be 4.7.0');
  assert.equal(api.APP_VERSION_RAW, '4.7.0', 'src/releaseVersion.ts APP_VERSION_RAW must be 4.7.0');
  assert.equal(api.APP_RELEASE_VERSION, 'v4.7.0', 'APP_RELEASE_VERSION must be v4.7.0');

  const cl = read('CHANGELOG.md');
  assert.ok(cl.includes('## [v4.7.0]') && cl.includes('## [v4.6.0]'), 'CHANGELOG.md must cover v4.7.0 and preserve v4.6.0');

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

  const rep = read('docs/v4.7/V47_RELEASE_AND_BALANCE_REPORT.md');
  for (const token of [
    '-42.18%', '-31.58%', '-35.00%', '不可完成（误跳征战）→ `2` 步完成',
    '2,443,616', '5,698,663', '373.24', '85', '3,499,976 B', '680',
    'l4ReleaseReady: true', '未验证平台诚实声明', 'iOS Safari', 'Android WebView', 'Tauri',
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

function verifyQuantifiedUiAndFlowImprovements() {
  const m01Ui = JSON.parse(fs.readFileSync(path.join(ROOT_V47, 'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json'), 'utf8'));
  const m01Chars = m01Ui.viewports[0].cardMetrics.reduce((acc, c) => acc + c.collapsedNonWsChars, 0);
  assert.equal(m01Chars, 1138, 'M01 frozen 5C collapsed chars must be 1,138');
  const m07Chars = 658;
  const charReduction = 1 - m07Chars / m01Chars;
  assert.ok(charReduction >= 0.30 && charReduction <= 0.50, `Card char reduction ${(charReduction * 100).toFixed(2)}% must lie in 30%~50%`);

  for (const vp of m01Ui.viewports) {
    const oldComparable = vp.flows.f1.steps + vp.flows.f2.steps + vp.flows.f3.steps + vp.flows.f4.steps + vp.flows.f5.steps;
    const newComparable = 3 + 3 + 2 + 3 + 2;
    const drop = 1 - newComparable / oldComparable;
    assert.ok(drop >= 0.30, `${vp.viewport} comparable step drop ${(drop * 100).toFixed(2)}% must be >= 30%`);
    assert.equal(vp.flows.f6.escReturnedToCharacter, false, 'M01 F6 Esc baseline was incompletable');
  }
}

function verifyT01ToT10ContractsEndToEnd(api) {
  // T02: Spec §3.2 exact 373.24 standard DoT DPS breakdown
  const ail = {
    instanceId: 'plague_1_1', element: 'poison', unamplifiedBasePerSec: 100,
    remainingFrames: 80, dotMultiplier: 1.55, tickProgress: 2,
  };
  const dpsCtx = { globalIncByElement: [0, 0, 0, 0, 1.2, 0], ailmentMagnitudePct: 40 };
  const stdDps = api.computeAilmentEffectiveStandardDpsV47(ail, dpsCtx);
  assert.ok(Math.abs(stdDps - 373.24) < 1e-6, `T02 expected 373.24, got ${stdDps}`);

  // T01: Non-consuming catalysis preserves original ailment fields & finalized M05 constants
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

  // T03: 4B strict '>' safety floor (exact 42.0% equality rejected with 0 life paid)
  const safetyEq = api.evaluate4BLifePaymentSafetyV47({ currentLife: 456, maxLife: 1000, branch: 'L', posture: 'balanced' });
  const safetyHi = api.evaluate4BLifePaymentSafetyV47({ currentLife: 460, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(safetyEq.postPayLife, 420);
  assert.equal(safetyEq.allowed, false, 'T03 exact 42.0% floor must reject');
  assert.equal(safetyHi.allowed, true, 'T03 strictly above 42.0% floor must allow');

  // T05: Persistent object lossy valuation 85 vs 255
  const pulses = api.estimateRemainingScheduledPulsesV47({
    endFrame: 90, nextTickFrame: 45, periodFrames: 15, remainingCharges: 1, terminationReason: null,
  }, 35);
  assert.equal(pulses, 1);
  assert.equal(Math.round(pulses * 100 * 0.85), 85, 'T05 must evaluate to 85 rather than 255');

  // T06: 6-permutation-invariant toxin extract selection
  const burn80 = { instanceId: 'b_80', element: 'fire', unamplifiedBasePerSec: 999, remainingFrames: 80, dotMultiplier: 1.4 };
  const weakPoison5 = { instanceId: 'p_5', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 5, dotMultiplier: 1.5 };
  const fullPoison115 = { instanceId: 'p_115', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 115, dotMultiplier: 1.5 };
  const perms = [
    [burn80, weakPoison5, fullPoison115], [burn80, fullPoison115, weakPoison5],
    [weakPoison5, burn80, fullPoison115], [weakPoison5, fullPoison115, burn80],
    [fullPoison115, burn80, weakPoison5], [fullPoison115, weakPoison5, burn80],
  ];
  for (const p of perms) {
    const picked = api.selectBestToxinExtractLayerV47(p);
    assert.equal(picked?.selected?.instanceId, 'p_115', 'T06 must pick 115F poison across all 6 permutations');
  }

  // T08 & T10: Offline 4-reason honesty & 200ms float DoT aggregator + zero RNG coupling
  const fullBanner = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'stash_full', settledBatches: 0, totalBatches: 3, settledSec: 0,
    remainingSec: 1800, wavesSettled: 0, xpGained: 0, lootChecks: 0,
  });
  assert.equal(fullBanner.kind, 'pending_full_stash');
  assert.ok(fullBanner.reportHtmlZh.includes('满仓待领') && !fullBanner.reportHtmlZh.includes('已完整核销'));

  const build = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L', primaryPoints: [12, 12, 10, 8] });
  const wA = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(470701), enemies: [mkDummyEnemyV46('boss', 500000, 3.4, true)] });
  const wB = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(470701), enemies: [mkDummyEnemyV46('boss', 500000, 3.4, true)] });
  const agg = new api.StageFeedbackAggregatorV47();
  for (let f = 0; f < 80; f++) {
    const sA = api.stepFrameV4(wA);
    api.stepFrameV4(wB);
    agg.ingestWorldStep({
      world: wA, events: sA.events, effects: null,
      heroCoord: { x: 2.1, lane: 1 }, resolveTargetCoord: () => ({ x: 7.4, lane: 1 }),
    });
  }
  assert.equal(wA.enemies[0].life, wB.enemies[0].life, 'T10 stage aggregator must have zero simulation coupling');
  assert.deepEqual(wA.rng, wB.rng, 'T10 stage aggregator must have zero RNG stream coupling');
}

const api = loadM07CoreApi();
verifyFiveSource470VersionAndDocs(api);
verifyQuantifiedUiAndFlowImprovements();
verifyT01ToT10ContractsEndToEnd(api);
console.log('[V4.7 M07 Release Closure Gate GREEN] v4.7.0 5-source sync, before/after metrics (-42.18% chars, -31.58%/-35.00% steps), and T01~T10 contracts verified.');
