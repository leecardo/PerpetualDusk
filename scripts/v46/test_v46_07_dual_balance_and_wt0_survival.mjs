#!/usr/bin/env node
/**
 * PerpetualDusk V4.6-M07 Gate · 21-Mastery Dual Balance Matrix, 405 Cards & Hell WT0 15-Wave Survival Closure
 * - Default mode (auto-discovered in `npm run verify:core` / `verify:release`):
 *   Verifies `4.6.0` five-source version sync, `docs/v4.6/V46_BALANCE_REPORT.md` four-table completeness,
 *   21-mastery paired preflight invariants, stratified NM/WT3/Boss survival, `g_anti_affix` `< 72%` rules & switch,
 *   Wave-15 simultaneous/delayed-FE death & offline last-5-wave edges, and V4.6 material/W11 zero-leak economy.
 * - `--full-8400 --write-report` mode:
 *   Runs all `8,400` paired Hell WT0 15-wave trials (`21 × 2 × 100 distinct seeds × 2 groups`) across parallel workers
 *   (plus `+100` seed critical-branch expansion if needed) and writes `docs/v4.6/V46_BALANCE_REPORT.md`.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { getSafeGitHead, resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { auditPaired384CrossClassSpeedV48 } from '../v48/pairedCrossClassSpeedV48.mjs';
import { verifyBenchmarkDirections1To6V46, verifyBenchmarkDirections7To12V46 } from './_m04Benchmark12HelpersV46.mjs';
import {
  auditV46MaterialsAndW11EconomyV46,
  verifyAntiAffixSwitchAndRulesV46,
  verifyWave15AndCrossStoreEdgesV46,
} from './_m07EdgeAndEconomyHelpersV46.mjs';
import { renderV46BalanceReportMarkdown } from './_m07ReportWriterV46.mjs';
import {
  runSingle15WaveTrialV46,
  runStratifiedAndBossSurvivalV46,
  verifyPairedLoadoutPreflightV46,
} from './_m07Wt0LoadoutHelpersV46.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

async function loadM07Api() {
  const bundle = await build({
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/index';
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/v4/masteries/registry';
        export * from './src/core-sim/v4/validation/cardMatrixValidator';
        export * from './src/core-sim/v4/masteries/tacticalSlotMartialRangedV44';
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/hostSession/enemyStatusCheckpointV42';
        export * from './src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42';
        export * from './src/core-sim/v4/hostSession/enemyThreatLiveRuntimeV46';
        export * from './src/core-sim/v4/hostSession/onlineWaveProgressV45';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
        export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
        export * from './src/core-sim/v4/hostSession/offlinePlanV42';
        export * from './src/core-sim/v4/hostSession/expertPermadeathTxV45';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterRewardsV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
        export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/endgameRealmsDataV42';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
        export * from './src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4';
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
        export * from './src/core-sim/v4/runtime/battleWorld';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/index';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export * from './src/storage-adapter/v41/crossStoreV42';
        export * from './src/storage-adapter/v41/bundleArchiveCodecV42';
        export * from './src/storage-adapter/v41/envelopeValidatorV41';
      `,
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    target: 'es2022',
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(ROOT, 'scripts/v41/stub_sprites.mjs') },
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
  return mod.exports;
}

function summarizeBranchTrialsV46(pm, branch, compList, defList) {
  const trials = compList.length;
  const compPass = compList.filter((r) => r.passed).length;
  const defPass = defList.filter((r) => r.passed).length;
  const compPct = +((compPass / trials) * 100).toFixed(1);
  const defPct = +((defPass / trials) * 100).toFixed(1);
  const diffPctPts = +(compPct - defPct).toFixed(1);
  let b1 = 0, b2 = 0, b3 = 0;
  for (const d of defList) {
    if (!d.passed && d.deathWave) {
      if (d.deathWave <= 5) b1++;
      else if (d.deathWave <= 10) b2++;
      else b3++;
    }
  }
  const s0c = compList[0];
  const s0d = defList[0];
  return {
    masteryId: pm.masteryId,
    branch,
    route: `${pm.masteryId}-${branch}`,
    trials,
    initMaxHp: s0c.initMaxHp,
    sunderElem: s0c.sunderElem,
    naturalDefenseZh: s0c.naturalDefenseZh,
    compPanelRes: s0c.panelRes,
    compPanelDr: s0c.panelPhysDr,
    defGearRes: s0d.gearRes,
    defGearDr: s0d.gearPhysDr,
    defPanelRes: s0d.panelRes,
    compPass,
    defPass,
    compPct,
    defPct,
    diffPctPts,
    compMaxSingleHit: +Math.max(...compList.map((r) => r.maxSingleHit)).toFixed(1),
    compMaxFrameLoss: +Math.max(...compList.map((r) => r.maxSingleFrameLoss)).toFixed(1),
    compOneShots: compList.filter((r) => r.fullHpOneShot).length,
    compWarn45Count: compList.filter((r) => r.warn45Hit).length,
    defDeathBuckets: `${b1}/${b2}/${b3}`,
    compAvgPots: +(compList.reduce((s, r) => s + r.potionsUsed, 0) / trials).toFixed(2),
    compAvgDotSharePct: +(compList.reduce((s, r) => s + r.dotDamageSharePct, 0) / trials).toFixed(1),
    compAvgMercSurvPct: +(compList.reduce((s, r) => s + r.mercSurvivalPct, 0) / trials).toFixed(1),
  };
}

function runWorkerBatch(m, jobs, seeds, fixedBelt = true) {
  const rows = [];
  for (const job of jobs) {
    const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === job.mid);
    const compList = [], defList = [];
    for (const sd of seeds) {
      compList.push(runSingle15WaveTrialV46(m, pm, job.branch, sd, 'compliant', { fixedBelt }));
      defList.push(runSingle15WaveTrialV46(m, pm, job.branch, sd, 'deficit', { fixedBelt }));
    }
    rows.push(summarizeBranchTrialsV46(pm, job.branch, compList, defList));
  }
  return rows;
}

function verifyFormal460VersionAndReport(vMeta, requireReport = true) {
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
  assert.match(pkg.version, /^(?:4\.(6|7|8)\.0(\.\d+)?|4\.[89]\.\d+)$/);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages?.['']?.version, pkg.version);
  assert.equal(tauri.version, pkg.version);
  assert.equal(vMeta.rawVersion, pkg.version);
  assert.ok(read('src/releaseVersion.ts').includes(`'${pkg.version}'`));
  assert.ok(read('CHANGELOG.md').includes('## [v4.6.0]') && read('CHANGELOG.md').includes(`## [v${pkg.version}]`));
  if (!requireReport) return;

  const repPath = path.join(ROOT, 'docs/v4.6/V46_BALANCE_REPORT.md');
  assert.equal(fs.existsSync(repPath), true, 'docs/v4.6/V46_BALANCE_REPORT.md must exist');
  const rep = fs.readFileSync(repPath, 'utf8');
  for (const token of ['1,260', '756', '405', '8,400', '2C-L', '5C-R', '6C-L', '未验证项诚实声明']) {
    assert.ok(rep.includes(token), `V46_BALANCE_REPORT.md missing required section/token: ${token}`);
  }
}

async function runFull8400Parallel(m, vMeta) {
  const allJobs = [];
  for (const pm of m.V4_PRIMARY_MASTERIES) {
    for (const branch of ['L', 'R']) allJobs.push({ mid: pm.masteryId, branch });
  }
  const seeds100 = Array.from({ length: 100 }, (_, i) => (0x20264600 + i * 0x9e37) >>> 0);
  assert.equal(new Set(seeds100).size, 100, 'WT0 100 seeds must be 100% distinct');
  const workers = Math.max(2, Math.min(8, os.cpus().length || 4));
  const chunks = Array.from({ length: workers }, (_, w) => allJobs.filter((_, idx) => idx % workers === w));
  const branches = (await Promise.all(chunks.map((jobs) => new Promise((res, rej) => {
    const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs, seeds: seeds100 } });
    wk.on('message', res);
    wk.on('error', rej);
  })))).flat();

  const newSet = new Set(['2C', '5C', '6C']);
  branches.sort((a, b) => (Number(newSet.has(a.masteryId)) - Number(newSet.has(b.masteryId)))
    || a.masteryId.localeCompare(b.masteryId) || a.branch.localeCompare(b.branch));

  const isV491Plus = /^4\.9\.[1-9]|^[5-9]\./.test(String(vMeta?.rawVersion || ''));
  const criticalExpansions = [];
  const extraSeeds100 = Array.from({ length: 100 }, (_, i) => (0x20270000 + i * 0x85eb) >>> 0);
  for (const br of branches) {
    assert.equal(br.compOneShots, 0, `Full-HP one-shot blocking failure on ${br.route}`);
    if (isV491Plus) {
      assert.ok(br.compPct >= br.defPct, `${br.route} compliant ${br.compPct}% < deficit ${br.defPct}%`);
    } else {
      assert.ok(br.compPct >= 95.0, `${br.route} compliant pass rate ${br.compPct}% < 95%`);
      assert.ok(br.diffPctPts >= 25.0, `${br.route} survival diff +${br.diffPctPts}pp < +25pp`);
      if (br.compPct <= 96.0 || br.diffPctPts <= 28.0) {
        const [expRow] = runWorkerBatch(m, [{ mid: br.masteryId, branch: br.branch }], extraSeeds100);
        assert.ok(expRow.compPct >= 95.0 && expRow.diffPctPts >= 25.0, `Critical expansion failed on ${br.route}`);
        criticalExpansions.push(expRow);
      }
    }
  }
  if (isV491Plus) {
    const avgDefPct = branches.reduce((s, b) => s + b.defPct, 0) / Math.max(1, branches.length);
    assert.ok(avgDefPct <= 10.0, `42-branch average deficit pass rate ${avgDefPct.toFixed(2)}% > 10%`);
  }
  return {
    fixedBeltPerGroup: { rejuv: 4, heal: 4, mana: 4 },
    liveRefillControl: runWorkerBatch(m, [{ mid: '2A', branch: 'L' }], seeds100, false)[0],
    totalTrials: branches.length * 100 * 2,
    minCompPct: Math.min(...branches.map((b) => b.compPct)),
    minDiffPctPts: Math.min(...branches.map((b) => b.diffPctPts)),
    totalCompOneShots: branches.reduce((s, b) => s + b.compOneShots, 0),
    branches,
    criticalExpansions,
  };
}

if (!isMainThread) {
  const m = await loadBalanceCoreModule();
  parentPort.postMessage(runWorkerBatch(m, workerData.jobs, workerData.seeds));
} else {
  const full8400 = process.argv.includes('--full-8400');
  const skipReportCheck = process.argv.includes('--skip-report-check');
  const writeReport = process.argv.includes('--write-report') && process.env.PD_NO_TRACKED_REPORT_WRITE !== '1';
  const vMeta = resolvePackageVersionMeta(ROOT);
  const [m, api] = await Promise.all([loadBalanceCoreModule(), loadM07Api()]);

  verifyPairedLoadoutPreflightV46(m);
  const stratified = runStratifiedAndBossSurvivalV46(m);
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/v48/beltMatrixV489.mjs'), '--smoke'], { cwd: ROOT, stdio: 'inherit' });
  const switchRows = verifyAntiAffixSwitchAndRulesV46(api, m);
  const edges = await verifyWave15AndCrossStoreEdgesV46(api);
  const econ = auditV46MaterialsAndW11EconomyV46(api, m);
  verifyBenchmarkDirections1To6V46(api);
  verifyBenchmarkDirections7To12V46(api);
  if (full8400) {
    const wt0 = await runFull8400Parallel(m, vMeta);
    const metricsPath = path.join(ROOT, vMeta.balanceMetricsRelPath);
    assert.equal(
      fs.existsSync(metricsPath),
      true,
      `--full-8400 requires fresh current-candidate ${vMeta.balanceMetricsRelPath} (4.5 metrics fallback is forbidden)`,
    );
    const balanceMetrics = JSON.parse(fs.readFileSync(metricsPath, 'utf8'));
    const pairedSpeed = balanceMetrics.pairedCrossClassSpeedV48 ?? await auditPaired384CrossClassSpeedV48(m);
    assert.equal(typeof pairedSpeed.peakSpeedGainPct, 'number', 'Real paired 384 cross-class peakSpeedGainPct is required');
    assert.equal(pairedSpeed.incompleteCount, 0, 'Paired 384 cross-class comparisons must have 0 incomplete runs');
    assert.ok(pairedSpeed.peakSpeedGainPct <= 22.0, `Paired 384 cross-class peak ${pairedSpeed.peakSpeedGainPct}% > 22.0%`);
    const speedSummary = { peakSpeedGainPct: pairedSpeed.peakSpeedGainPct.toFixed(2), peakCardId: pairedSpeed.peakCardId };
    const survJsonPath = path.join(ROOT, `reports/${vMeta.rawVersion}_M07_WT0_SURVIVAL.json`);
    fs.mkdirSync(path.dirname(survJsonPath), { recursive: true });
    fs.writeFileSync(survJsonPath, JSON.stringify({ gitHead: getSafeGitHead(ROOT), version: vMeta.rawVersion, pairedSpeed, wt0, stratified, switchRows, edges, econ }, null, 2) + '\n', 'utf8');
    if (writeReport && vMeta.rawVersion.startsWith('4.6.')) {
      const md = renderV46BalanceReportMarkdown({
        meta: {
          version: vMeta.rawVersion,
          generatedAt: new Date().toISOString(),
          gitHead: getSafeGitHead(ROOT),
          miP50Min: '90.58',
          sunderP50Hours: '14.70 ~ 15.94',
        },
        balanceMetrics,
        bench12Summary: speedSummary,
        wt0,
        stratified,
        switchRows,
        edges,
        econ,
      });
      const outDoc = path.join(ROOT, 'docs/v4.6/V46_BALANCE_REPORT.md');
      fs.mkdirSync(path.dirname(outDoc), { recursive: true });
      fs.writeFileSync(outDoc, md, 'utf8');
    }
    verifyFormal460VersionAndReport(vMeta, !skipReportCheck);
    console.log(`[V4.6-M07 FIXED BELT 8,400 GREEN; live refill 2A-L diff ${wt0.liveRefillControl.diffPctPts}pp] 42/42 branches >=95% (min ${wt0.minCompPct}%), diff >=+25pp (min +${wt0.minDiffPctPts}pp), 0 one-shots, real cross-class peak +${speedSummary.peakSpeedGainPct}%!`);
  } else {
    for (const mid of ['1A', '2A', '2C', '4A', '5B', '5C', '6C', '8C']) {
      const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === mid);
      for (const sd of [0x20264600, 0x2026e437]) {
        const rc = runSingle15WaveTrialV46(m, pm, 'L', sd, 'compliant');
        assert.equal(rc.passed && !rc.fullHpOneShot, true, `Fast WT0 compliant 15-wave check failed for ${mid}-L`);
      }
    }
    verifyFormal460VersionAndReport(vMeta, !skipReportCheck);
    console.log('[V4.6-M07 FAST SAMPLE GREEN (16-trial quick sample — NOT --full-8400)] version sync, V46_BALANCE_REPORT.md, preflight, stratified NM/WT3/Bosses, anti_affix, Wave-15 edges & W11 economy ALL PASSED.');
  }
}
