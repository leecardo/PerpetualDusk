#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Phase 5 Final Release Gate Auditor (`scripts/v4/audit_v4_p5_release.mjs`)
 * Verifies 17_IMPLEMENTATION_ROADMAP.md Phase 5 (`P5`) + v3.1 Merged Baseline Gates:
 *  1. Legacy physical purge + global Zero-LP & Zero-old-DB scan + v3.1 self-hosted font/Tailwind/campfire/docs audit;
 *  2. V4 Code Hygiene Gate (`check_v4_code_hygiene.mjs` -> 0 violations) + Isolated Release Auditor bundle check;
 *  3. V4 UI Build Preview, 3-Stage Conversion Ledger, 4-Counter Trigger Telemetry, +1 Marginal Gain,
 *     Town Respec CAS commit, Grail/Codex bidirectional jump, and Stage Visual & Audio mappings (15 cues);
 *  4. 8-Class Counterfactual Ablation Experiments (8/8 classes pass structural delta hypotheses);
 *  5. Single-Core Simulation Throughput (>= 150,000 FPS; 720,000F 8h offline < 5s) + Extreme Concurrent Object Soak.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function collectAllSourceFiles(dirAbs) {
  const out = [];
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) out.push(...collectAllSourceFiles(full));
    else if (!/\.(woff2?|ttf|otf)$/i.test(entry.name) && /\.(ts|tsx|json|css)$/i.test(entry.name)) out.push(full);
  }
  return out.sort();
}

function auditPhysicalPurgeAndV31Integration() {
  const deletedTargets = [
    'src/core-sim/v2',
    'src/core-sim/v3',
    'src/core-sim/combat',
    'src/storage-adapter/v3',
    'src/storage-adapter/indexedDbAdapter.ts',
    'src/storage-adapter/miniGameAdapter.ts',
  ];
  for (const rel of deletedTargets) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), false, `Legacy path must be physically deleted: ${rel}`);
  }
  const rootScripts = fs.readdirSync(path.join(ROOT, 'scripts'));
  const leftoverV3Scripts = rootScripts.filter((n) => n.startsWith('test_v3_') || n.startsWith('audit_v2_') || n.startsWith('audit_v3_'));
  assert.equal(leftoverV3Scripts.length, 0, `Legacy test scripts must be removed: ${leftoverV3Scripts.join(', ')}`);

  // Verify v3.1 self-hosted fonts, docs, campfire frame & .gitignore prototype untrack
  const requiredV31Assets = [
    'docs/FONTS.md',
    'docs/v3.1/MANUAL_DEPLOYMENT.md',
    'docs/v3.1/perpetualdusk_v3.1_deployandi18n.md',
    'postcss.config.cjs',
    'tailwind.config.cjs',
    'src/ui-shell/styles/fonts.css',
    'src/ui-shell/assets/fonts/cinzel.woff2',
    'src/ui-shell/assets/fonts/inter.woff2',
    'src/ui-shell/assets/fonts/jetbrains-mono.woff2',
    'src/ui-shell/assets/fonts/pixel-mono-sc.woff2',
    'src/ui-shell/assets/fonts/pixel-sc.woff2',
    'src/ui-shell/assets/fonts/press-start.woff2',
    'src/ui-shell/assets/fonts/serif-sc.woff2',
  ];
  for (const rel of requiredV31Assets) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing v3.1 asset: ${rel}`);
  }
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(indexHtml.includes('cdn.tailwindcss.com'), false, 'index.html must not depend on external Tailwind CDN');
  assert.equal(indexHtml.includes('fonts.googleapis.com'), false, 'index.html must not depend on Google Fonts CDN');
  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.equal(gitignore.includes('/prototype/d2_roguelike_idle.html'), true, '.gitignore must untrack prototype HTML');

  const lpRegex = /\b(legendaryPotential|lpAltar|lpFusion|lpSlots|legendary_potential)\b/i;
  const legacyDbRegex = /PerpetualDuskChronicleDB_v[23]\b/;
  const allSrcFiles = collectAllSourceFiles(path.join(ROOT, 'src'));
  for (const abs of allSrcFiles) {
    const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
    const txt = fs.readFileSync(abs, 'utf8');
    assert.equal(lpRegex.test(txt), false, `Forbidden LP token found in ${rel}`);
    assert.equal(legacyDbRegex.test(txt), false, `Forbidden legacy DB identifier found in ${rel}`);
  }
  return { scannedSrcFiles: allSrcFiles.length };
}

async function bundleV4IsolatedForNode() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd_v4_p5_'));
  const v4Out = path.join(tmpDir, 'v4_runtime_bundle.mjs');
  const auditOut = path.join(tmpDir, 'v4_release_auditor.mjs');
  const stageMapOut = path.join(tmpDir, 'v4_stage_map.mjs');

  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/core-sim/v4/index.ts')],
    bundle: true, platform: 'node', format: 'esm', outfile: v4Out,
  });
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/core-sim/v4/validation/index.ts')],
    bundle: true, platform: 'node', format: 'esm', outfile: auditOut,
  });
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/render-stage/v4ActionVisualAndAudioMap.ts')],
    bundle: true, platform: 'node', format: 'esm', outfile: stageMapOut,
  });
  const v4 = await import(v4Out);
  const releaseAudit = await import(auditOut);
  const stageMap = await import(stageMapOut);

  // Assert release auditor is strictly isolated from production V4 runtime barrel
  assert.equal('runEightClassCounterfactualAblationsV4' in v4, false, 'Release auditor must not leak into production runtime barrel');
  assert.equal('validateSingleCardV4' in v4, false, 'Card matrix validator must not leak into production runtime barrel');
  return { v4, releaseAudit, stageMap };
}

async function verifyUiSessionAndStageMappings(v4, stageMap) {
  const memWrites = [];
  const session = new v4.V4LiveRuntimeSession({
    accountId: 'audit_pioneer',
    port: {
      backendName: 'memory-v4-cas',
      async readEnvelope() { return null; },
      async writeEnvelopeCas(env, expectedRev) {
        memWrites.push({ rev: env.rev, expectedRev, magic: env.magic });
        return { ok: true, currentRev: env.rev };
      },
    },
  });

  for (let i = 0; i < 40; i++) session.stepLiveFrame(true);
  const preview = session.getBuildPreviewModel();
  assert.equal(preview.readinessBadge.status, 'runnable');
  assert.equal(preview.conversionLedgerRows.length, 6);
  assert.equal(preview.plusOneMarginalRows.length, 8);
  assert.ok(preview.triggerLossRows.length >= 1);
  assert.ok(preview.grailCodexLinks.matchingBaseIds.length >= 1);

  assert.equal(session.navigateGrailCodex('grail', 'details').activeDestination, 'grail');
  assert.equal(session.navigateGrailCodex('build', 'details').activeDestination, 'build');

  const respec = await session.commitTownRespecToStarterClean();
  assert.equal(respec.ok, true);
  assert.equal(respec.newRev, 1);
  assert.equal(memWrites.length, 1);
  assert.equal(memWrites[0].magic, 'PD_CHRONICLE_V4');

  const cueKeys = Object.keys(stageMap.V4_STAGE_VISUAL_AND_AUDIO_SPECS);
  assert.equal(cueKeys.length, 15);
  assert.equal(stageMap.mapActionBaseToV4Cue('B', '4B'), 'shield_bash_B');
  assert.equal(stageMap.mapActionBaseToV4Cue('K', '6B'), 'boot_kick_K');
  assert.equal(stageMap.mapActionBaseToV4Cue('C', '8B'), 'feral_burst_C');
  return { mappedStageCueCount: cueKeys.length, townRespecCasRev: respec.newRev };
}

function measureThroughputAndOfflineBudget(v4, releaseAudit) {
  const card = v4.V4_STATIC_REGISTRY_BUNDLE.validationCards[0];
  const buildSpec = releaseAudit.constructCanonicalBuildForCardV4(card);
  const mkEnemies = (seq) => [
    { id: `tp_a_${seq}`, x: 3.2, y: 0, life: 6000, maxLife: 6000, resistances: [20, 20, 20, 20, 20, 20], ailments: [], deathSettled: false },
    { id: `tp_b_${seq}`, x: 4.1, y: 1, life: 6000, maxLife: 6000, resistances: [20, 20, 20, 20, 20, 20], ailments: [], deathSettled: false },
  ];
  let waveSeq = 1;
  const world = v4.createInitialBattleWorldV4({
    build: buildSpec,
    rng: v4.createRngStreamsV4(0x95002026),
    enemies: mkEnemies(waveSeq),
  });

  for (let i = 0; i < 6000; i++) {
    if (!world.enemies.some((e) => e.life > 0)) world.enemies = mkEnemies(++waveSeq);
    v4.stepFrameV4(world, { emitStageProjection: false });
  }

  const FULL_8H_FRAMES = 720000;
  const t0 = performance.now();
  for (let i = 0; i < FULL_8H_FRAMES; i++) {
    if (!world.enemies.some((e) => e.life > 0)) world.enemies = mkEnemies(++waveSeq);
    v4.stepFrameV4(world, { emitStageProjection: false });
  }
  const elapsedSec = (performance.now() - t0) / 1000;
  const fps = Math.round(FULL_8H_FRAMES / elapsedSec);
  assert.ok(fps >= 150000, `Throughput ${fps} FPS below 150,000 FPS release gate!`);
  assert.ok(elapsedSec < 5.0, `8h offline 720,000F took ${elapsedSec.toFixed(3)}s (must be < 5.0s)!`);
  return { frames8h: FULL_8H_FRAMES, elapsed8hSec: Number(elapsedSec.toFixed(3)), singleCoreFps: fps };
}

async function main() {
  console.log('=== [PerpetualDusk V4 + v3.1 Merged Baseline · Final Release Audit] ===');
  const purge = auditPhysicalPurgeAndV31Integration();
  console.log(`[1/5] Legacy Purge, v3.1 Self-Hosted Fonts/Docs & Zero-LP/Zero-Old-DB Scan GREEN (${purge.scannedSrcFiles} src files clean)`);

  const hygiene = runV4HygieneAudit(ROOT);
  assert.equal(hygiene.violations.length, 0, `Hygiene violations: ${hygiene.violations.join('; ')}`);
  console.log(`[2/5] V4 Code Hygiene Gate GREEN (${hygiene.checkedFiles} V4 files, 0 violations)`);

  const { v4, releaseAudit, stageMap } = await bundleV4IsolatedForNode();
  const uiStage = await verifyUiSessionAndStageMappings(v4, stageMap);
  console.log(`[3/5] Isolated Runtime Bundle, UI Telemetry, Town Respec CAS (rev=${uiStage.townRespecCasRev}) & Stage Cues (${uiStage.mappedStageCueCount}) GREEN`);

  const ablation = releaseAudit.runEightClassCounterfactualAblationsV4();
  for (const c of ablation.cases) {
    console.log(`      - [${c.passed ? 'PASS' : 'FAIL'}] ${c.caseId} (${c.classId}): ${c.metricName} ${c.baselineValue} -> ${c.ablatedValue}`);
    assert.equal(c.passed, true, `Counterfactual ablation failed: ${c.caseId}`);
  }
  console.log(`[4/5] 8-Class Counterfactual Ablation Experiments GREEN (${ablation.cases.length}/8 passed)`);

  const perf = measureThroughputAndOfflineBudget(v4, releaseAudit);
  const soak = releaseAudit.runExtremeObjectConcurrencySoakV4(2500);
  assert.equal(soak.passed, true, `Extreme concurrency soak failed: ${JSON.stringify(soak)}`);
  console.log(
    `[5/5] Performance & Extreme Soak GREEN: ${perf.singleCoreFps.toLocaleString()} FPS (720,000F 8h in ${perf.elapsed8hSec}s < 5s); ` +
      `Soak peaks: ${soak.peakCompanions} summons / ${soak.peakConstructs} constructs / ${soak.peakProjectiles} projectiles / ${soak.peakFields} fields, 0 OOB`,
  );

  const summary = {
    engineVersion: '4.0.0',
    appVersion: '2.0.0-v102',
    v31MergedCommits: [
      'fix(campfire): frame stage with dark border, shrink intro panel, and fix corner actor selection',
      'build: isolate release auditor and untrack generated prototype',
      'docs: add v3.1 deployment guide and i18n roadmap',
      'feat: self-host theme fonts with local subsets',
    ],
    releaseAuditorIsolatedFromProdBundle: true,
    blockersCount: 0,
    v4FilesAudited: hygiene.checkedFiles,
    hygieneViolations: 0,
    totalSrcFilesClean: purge.scannedSrcFiles,
    mappedStageCues: uiStage.mappedStageCueCount,
    ablationCases: ablation.cases,
    performance: perf,
    extremeConcurrencySoak: soak,
  };
  const auditOutPath = process.env.PD_NO_TRACKED_REPORT_WRITE === '1'
    ? path.join(ROOT, 'reports/P5_RELEASE_AUDIT.json')
    : path.join(ROOT, 'docs/v4/P5_RELEASE_AUDIT.json');
  fs.mkdirSync(path.dirname(auditOutPath), { recursive: true });
  fs.writeFileSync(auditOutPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log('[P5 + v3.1 Release Gate ALL GREEN] blockersCount = 0 -> docs/v4/P5_RELEASE_AUDIT.json archived.');
}

main().catch((err) => {
  console.error('[P5 Release Audit FAILED]', err);
  process.exit(1);
});
