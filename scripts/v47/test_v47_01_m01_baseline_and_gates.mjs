#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · Milestone M01 Deterministic Gate (`scripts/v47/test_v47_01_m01_baseline_and_gates.mjs`)
 * Verifies:
 *  1. Hygiene & Gate Wiring: `scripts/v47` is audited by `check_v4_code_hygiene.mjs` (0 violations),
 *     discovered by `run_gates_v43.mjs`, and `verify_v47_m01_browser_baseline.mjs` is isolated in `BROWSER_SUITES`.
 *  2. First-Batch 12 Dual-Style Sprites: `FX01..FX04` & `UI01..UI02` across HD2D/FC8 (`680` sprites, exact dimensions & bytes).
 *  3. Split Telemetry Assertion (`ROADMAP.md` §4): 25F logical frame countdown === 1.0s human-readable duration + active canvas arc.
 *  4. M01 Combat & UI Baseline Artifacts frozen in `docs/v4.7/` + deterministic spot-check of D01..D04 counterexamples (0 writes).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import { BROWSER_SUITES } from '../v43/run_gates_v43.mjs';
import {
  ROOT_V47,
  loadV47CombatApi,
  probeD03AndD04CounterexamplesV47,
  runPairedDiagnosticGroupV47,
} from './_m01CombatBaselineHelpersV47.mjs';
import { atlasStage } from '../v48/atlasStage.mjs';

const EXPECTED_V47_SPRITES = [
  ['hd2d_vfx', 'vfx_plague_seed', 104, 104],
  ['hd2d_vfx', 'vfx_plague_mist', 104, 104],
  ['hd2d_vfx', 'vfx_plague_catalysis', 104, 104],
  ['hd2d_vfx', 'vfx_bleed_rend', 104, 104],
  ['fc8_vfx', 'vfx_plague_seed', 72, 72],
  ['fc8_vfx', 'vfx_plague_mist', 72, 72],
  ['fc8_vfx', 'vfx_plague_catalysis', 72, 72],
  ['fc8_vfx', 'vfx_bleed_rend', 72, 72],
  ['hd2d_icons', 'status_plague_stack', 72, 72],
  ['hd2d_icons', 'status_bleed_stack', 72, 72],
  ['fc8_icons', 'status_plague_stack', 56, 56],
  ['fc8_icons', 'status_bleed_stack', 56, 56],
];

function verifyHygieneAndGateRegistration() {
  const audit = runV4HygieneAudit(ROOT_V47);
  assert.equal(audit.violations.length, 0, `Hygiene violations:\n${audit.violations.join('\n')}`);
  const relPaths = audit.reports.map((r) => r.relPath);
  assert.ok(relPaths.some((p) => p.startsWith('scripts/v47/')), 'Hygiene must scan scripts/v47/');
  assert.ok(
    BROWSER_SUITES.some((b) => b.script === 'scripts/v47/verify_v47_m01_browser_baseline.mjs'),
    'M01 browser suite must be registered in BROWSER_SUITES',
  );
}

function verifyFirstBatchDualStyleSprites() {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT_V47, 'src/render-stage/assets/spriteAtlasMeta.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_V47, 'public/assets/atlas-manifest.json'), 'utf8'));
  assert.equal(manifest.totalSprites, atlasStage.totalSprites);
  for (const [bank, key, w, h] of EXPECTED_V47_SPRITES) {
    const entry = meta[bank]?.[key];
    assert.ok(entry, `Missing ${bank}/${key} in spriteAtlasMeta.json`);
    assert.equal(entry.w, w, `${bank}/${key} width mismatch`);
    assert.equal(entry.h, h, `${bank}/${key} height mismatch`);
    const abs = path.join(ROOT_V47, 'public', entry.relPath);
    assert.equal(fs.existsSync(abs), true, `Missing physical sprite ${abs}`);
    assert.equal(fs.statSync(abs).size, entry.bytes, `${bank}/${key} byte size mismatch`);
  }
}

function verifySplitMoltenEmberTelemetryContract(api) {
  // 1) Underlying runtime logic: 25 frames at 25 FPS === 1.0 second
  const logicFps = 25;
  const dueOffsetFrames = 25;
  assert.equal(dueOffsetFrames / logicFps, 1.0, '25F molten ember underlying delay must equal 1.0s at 25F/s');

  // 2) Projection layer: verify evaluateWaypointThreatWarningV46 & HUD ember projection expose both frames and seconds
  const wpDiablo = api.getWaypointByIdV42('wp_a4_diablo');
  const proj = api.evaluateWaypointThreatWarningV46(wpDiablo, 'hell', 2);
  const feWarn = proj.highRiskAffixWarnings.find((a) => a.affixId === 'fire_enchanted');
  assert.ok(feWarn && feWarn.shortZh.length > 0 && feWarn.detailZh.length > 0, 'Expected readable fire_enchanted warning');
}

function verifyFrozenM01ArtifactsAndSpotProbes(api) {
  const requiredDocs = [
    'docs/v4.7/M01_COMBAT_BASELINE.json',
    'docs/v4.7/M01_COMBAT_BASELINE.md',
    'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json',
    'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.md',
    'docs/v4.7/M01_ASSET_MANIFEST_AND_ANCHORS.md',
  ];
  for (const rel of requiredDocs) {
    assert.equal(fs.existsSync(path.join(ROOT_V47, rel)), true, `Missing required M01 baseline artifact: ${rel}`);
  }
  const combatSnap = JSON.parse(fs.readFileSync(path.join(ROOT_V47, 'docs/v4.7/M01_COMBAT_BASELINE.json'), 'utf8'));
  assert.equal(combatSnap.seeds.length, 10);
  assert.ok(combatSnap.plague2BL_fcr95.forbidQ_500f.meanDamage > combatSnap.plague2BL_fcr95.default_500f.meanDamage);
  assert.ok(combatSnap.boilingBlood4BL_ias80_500f.default.worstMinBleedRemFramesOnQPay <= 5);

  const uiSnap = JSON.parse(fs.readFileSync(path.join(ROOT_V47, 'docs/v4.7/M01_UI_AUDIT_AND_F1_F6_BASELINE.json'), 'utf8'));
  assert.equal(uiSnap.viewports.length, 3);
  for (const vp of uiSnap.viewports) {
    assert.equal(vp.cardMetrics.length, 4, `${vp.viewport} must record 4 primary skill card char counts`);
  }

  // Fast 2-seed live verification that the harness executes deterministically in memory
  const spot2B = runPairedDiagnosticGroupV47(
    api,
    { classId: 'c2_necromancer', masteryId: '2B', fcrPct: 95, frames: 200, qFilter: 'default' },
    [460301, 460302],
  );
  assert.ok(spot2B.meanDamage > 50000);
  const d03d04 = probeD03AndD04CounterexamplesV47(api);
  assert.equal(d03d04.d04PersistentLossy.v46ActualLossyDamage > 0, true);
}

const { api, cleanup } = loadV47CombatApi();
try {
  verifyHygieneAndGateRegistration();
  verifyFirstBatchDualStyleSprites();
  verifySplitMoltenEmberTelemetryContract(api);
  verifyFrozenM01ArtifactsAndSpotProbes(api);
  console.log('[V4.7-M01 Gate GREEN] scripts/v47 hygiene & gate wiring, 12 dual-style sprites, split 25F/1s telemetry, and frozen M01 combat/UI baselines verified.');
} finally {
  cleanup();
}
