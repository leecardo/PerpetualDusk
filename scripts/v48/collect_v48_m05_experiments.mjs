#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 (M05 · W08) · Four-Switch Paired Experiments, Causal/Withdrawn Trials, Matrix C & T19 Economy Collector
 * Writes full raw receipts to `reports/v48/m05/` (untracked) for controlled summary rendering in `docs/v4.8/M05_W08_BALANCE_AND_ECONOMY.md`.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { BALANCE_SEEDS, createScenarioFixture, loadBalanceCoreModule, runMultiSeedScenario, runSingleCombatSeed } from '../v41/balance_sim_core.mjs';
import { auditLiveVsOfflineEconomy } from '../v41/balance_extended_audits.mjs';
import { getSafeGitHead, resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { runMatrixB648BenchmarkV44 } from '../v44/matrix_b_allocation_archetypes.mjs';
import { attachDecisionTrace } from './decisionTrace.mjs';
import { auditPaired384CrossClassSpeedV48 } from './pairedCrossClassSpeedV48.mjs';
import { checkpoints, progression } from './progression.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT, 'reports/v48/m05');
const DEATH_SEEDS = [...BALANCE_SEEDS, ...Array.from({ length: 17 }, (_, i) => 0x48000001 + i)];
const SWITCH_GROUPS = ['control', 'skill_only', 'gear_only', 'both'];

function median(vals) {
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Number((s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2).toFixed(3));
}

function runFourSwitchWorkerChunk(m, jobs) {
  const out = [];
  for (const { group, mid, branch } of jobs) {
    const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === mid);
    m.withV48BalanceSwitches(group, () => {
      const gradWaves = runMultiSeedScenario(m, {
        pm, branch, tier: 'graduation', mode: 'waves', targetWaves: 5, maxFrames: 3000,
        level: 75, monsterLevel: 55, difficulty: 'nightmare', traceV48: true, attachDecisionTrace,
      }, BALANCE_SEEDS);
      const gradBoss = runMultiSeedScenario(m, {
        pm, branch, tier: 'graduation', mode: 'solo_boss', targetWaves: 1, maxFrames: 2500,
        level: 75, monsterLevel: 55, difficulty: 'nightmare', traceV48: true, attachDecisionTrace,
      }, BALANCE_SEEDS);
      const naked3 = BALANCE_SEEDS.map((seed) => runSingleCombatSeed(m, {
        pm, branch, tier: 'naked', mode: 'waves', targetWaves: 5, maxFrames: 3000,
        level: 75, monsterLevel: 55, difficulty: 'nightmare', seed, traceV48: true,
      }));
      const nakedRest = DEATH_SEEDS.slice(3).map((seed) => runSingleCombatSeed(m, {
        pm, branch, tier: 'naked', mode: 'waves', targetWaves: 5, maxFrames: 3000,
        level: 75, monsterLevel: 55, difficulty: 'nightmare', seed, traceV48: true,
      }));
      const all20 = [...naked3, ...nakedRest];
      const deaths100w = all20.reduce((sum, r) => sum + r.trace.resets.length, 0);
      const nakedWaveSec = Number((naked3.reduce((sum, r) => sum + r.avgWaveSec, 0) / 3).toFixed(3));
      const nakedIncomplete = all20.filter((r) => r.trace.outcome !== 'cleared').length;
      out.push({
        group,
        route: `${mid}-${branch}`,
        masteryId: mid,
        branch,
        gradWaveSec: gradWaves.avgWaveSec,
        gradWaveIdlePct: gradWaves.actionIdleRatePct,
        gradWaveIdleReasons: gradWaves.idleReasonCounts,
        gradWaveSplit: gradWaves.damageLedgerSplitPct,
        gradBossSec: gradBoss.ttkSec,
        gradBossKillPct: gradBoss.bossKillRatePct,
        gradBossIdlePct: gradBoss.actionIdleRatePct,
        gradBossSplit: gradBoss.damageLedgerSplitPct,
        nakedWaveSec,
        deaths100w,
        nakedIncomplete,
      });
    });
  }
  return out;
}

function runFixedTrajectoryProbe(m, { mid, branch, tier, mode, slotSeq, maxFrames = 260, switches }) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === mid);
  return m.withV48BalanceSwitches(switches, () => {
    const fx = createScenarioFixture(m, { pm, branch, tier, mode, seed: BALANCE_SEEDS[0] });
    const { c, w, chronicle, runtime } = fx;
    const trace = {};
    const sample = attachDecisionTrace(m, w, pm, trace);
    let seqIdx = 0;
    let lastRoot = '';
    let dealt = 0;
    const origStep = runtime.stepLiveFrame.bind(runtime);
    runtime.stepLiveFrame = (emit, owner) => origStep(emit, owner, (ready) => {
      const desired = slotSeq[seqIdx % slotSeq.length];
      if (ready(desired)) return { slot: desired, multiplier: 1 };
      return ready('P') ? { slot: 'P', multiplier: 1 } : null;
    });
    for (let f = 0; f < maxFrames && c.enemies.some((e) => e.hp > 0); f++) {
      const waveRef = c.enemies;
      const preHp = waveRef.reduce((s, e) => s + Math.max(0, e.hp), 0);
      const hadAct = Boolean(w.activeAction);
      m.stepLiveCombatTickV4(chronicle, runtime);
      sample(waveRef !== c.enemies, hadAct);
      if (w.activeAction && w.activeAction.rootId !== lastRoot) { lastRoot = w.activeAction.rootId; seqIdx++; }
      if (waveRef === c.enemies) dealt += Math.max(0, preHp - waveRef.reduce((s, e) => s + Math.max(0, e.hp), 0));
      else dealt += preHp;
      if (waveRef !== c.enemies && mode === 'solo_boss') break;
    }
    const reasons = {};
    for (const fr of trace.idle) reasons[fr.reason] = (reasons[fr.reason] ?? 0) + 1;
    return { frames: w.frame, dealt: Math.round(dealt), idleFrames: trace.idle.length, idleReasons: reasons, shieldPeak: Math.round(w.hero.shield) };
  });
}

function collectCausalAndWithdrawnTrials(m) {
  const pm2A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '2A');
  const pm2B = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '2B');
  const evalFree = (pm, branch, mode, sw) => m.withV48BalanceSwitches(sw, () => {
    const r = runMultiSeedScenario(m, {
      pm, branch, tier: 'graduation', mode, targetWaves: mode === 'waves' ? 5 : 1,
      maxFrames: mode === 'waves' ? 3000 : 2500, traceV48: true, attachDecisionTrace,
    }, BALANCE_SEEDS);
    return { sec: mode === 'waves' ? r.avgWaveSec : r.ttkSec, idlePct: r.actionIdleRatePct, dps: r.effectiveDps };
  });
  return {
    fixed4CRNaked: {
      control: runFixedTrajectoryProbe(m, { mid: '4C', branch: 'R', tier: 'naked', mode: 'waves', slotSeq: ['T', 'P', 'P', 'P', 'Q'], switches: 'control' }),
      adopted: runFixedTrajectoryProbe(m, { mid: '4C', branch: 'R', tier: 'naked', mode: 'waves', slotSeq: ['T', 'P', 'P', 'P', 'Q'], switches: 'both' }),
    },
    fixed3AROverheat: {
      control: runFixedTrajectoryProbe(m, { mid: '3A', branch: 'R', tier: 'graduation', mode: 'waves', slotSeq: ['U', 'P', 'P', 'P', 'P', 'Q', 'T', 'P', 'Q'], switches: 'gear_only' }),
      withdrawnHeatGen25: runFixedTrajectoryProbe(m, { mid: '3A', branch: 'R', tier: 'graduation', mode: 'waves', slotSeq: ['U', 'P', 'P', 'P', 'P', 'Q', 'T', 'P', 'Q'], switches: { gearV48: true, skillV48: false, withdrawn3ARHeatGen25Pct: true } }),
      withdrawnManaRefund22: runFixedTrajectoryProbe(m, { mid: '3A', branch: 'R', tier: 'graduation', mode: 'waves', slotSeq: ['U', 'P', 'P', 'P', 'P', 'Q', 'T', 'P', 'Q'], switches: { gearV48: true, skillV48: false, withdrawn3ARHighHeatManaRefund22Pct: true } }),
      adopted: runFixedTrajectoryProbe(m, { mid: '3A', branch: 'R', tier: 'graduation', mode: 'waves', slotSeq: ['U', 'P', 'P', 'P', 'P', 'Q', 'T', 'P', 'Q'], switches: 'both' }),
    },
    fixed4ALIdleRootCause: {
      gearOnly: runFixedTrajectoryProbe(m, { mid: '4A', branch: 'L', tier: 'graduation', mode: 'waves', slotSeq: ['T', 'P', 'P', 'Q'], switches: 'gear_only' }),
      withdrawnManaCostCut: runFixedTrajectoryProbe(m, { mid: '4A', branch: 'L', tier: 'graduation', mode: 'waves', slotSeq: ['T', 'P', 'P', 'Q'], switches: { gearV48: true, skillV48: false, withdrawn4AManaCostReduction: true } }),
      adopted: runFixedTrajectoryProbe(m, { mid: '4A', branch: 'L', tier: 'graduation', mode: 'waves', slotSeq: ['T', 'P', 'P', 'Q'], switches: 'both' }),
    },
    free2ALSoloBoss: {
      gearOnly: evalFree(pm2A, 'L', 'solo_boss', 'gear_only'),
      withdrawnInterval11F: evalFree(pm2A, 'L', 'solo_boss', { gearV48: true, skillV48: false, withdrawn2ALSkeletonInterval11F: true }),
      adopted: evalFree(pm2A, 'L', 'solo_boss', 'both'),
    },
    free2BLWaves: {
      gearOnly: evalFree(pm2B, 'L', 'waves', 'gear_only'),
      withdrawnSplash65: evalFree(pm2B, 'L', 'waves', { gearV48: true, skillV48: false, withdrawn2BLSplashShare65Pct: true }),
      adopted: evalFree(pm2B, 'L', 'waves', 'both'),
    },
  };
}

function collectMatrixCAnd4C12To13(m) {
  const rows = [];
  for (const [level, depth] of checkpoints) {
    for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
      const cp = progression(m, pm, level, depth);
      for (const branch of cp.branches) {
        for (const seed of BALANCE_SEEDS) {
          const r = runSingleCombatSeed(m, {
            pm, branch, level, difficulty: cp.difficulty, tier: 'progression', mode: 'waves', seed, checkpoint: cp,
            traceV48: true, attachDecisionTrace(mod, w, p, trace) {
              const sample = attachDecisionTrace(mod, w, p, trace);
              let idle = 0, actionable = 0;
              trace.longestActionableIdle = 0;
              return (changed, hadAct) => {
                sample(changed, hadAct);
                idle = w.activeAction ? 0 : idle + 1;
                const rsn = trace.idle.at(-1)?.reason;
                actionable = idle && ['decisionIdle', 'manaBlocked', 'secondaryBlocked', 'cooldownBlocked', 'other'].includes(rsn) ? actionable + 1 : 0;
                trace.longestActionableIdle = Math.max(trace.longestActionableIdle, actionable);
              };
            },
          });
          rows.push({ route: `${pm.masteryId}-${branch}`, level, seed, avgWaveSec: r.avgWaveSec, heroDeaths: r.heroDeaths, outcome: r.trace.outcome, disabledSlots: r.trace.disabledSlots.length, longestActionableIdle: r.trace.longestActionableIdle });
        }
      }
    }
  }
  const pm4C = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '4C');
  const cp20 = progression(m, pm4C, 20, 8);
  const delta4C12To13 = ['L', 'R'].map((branch) => {
    const mk = (qPts) => {
      const customCp = { ...cp20, build: { ...cp20.build, primaryPoints: { P: 12, Q: qPts, T: 1, U: 0 } } };
      const res = runMultiSeedScenario(m, { pm: pm4C, branch, level: 20, difficulty: cp20.difficulty, tier: 'progression', mode: 'waves', checkpoint: customCp }, BALANCE_SEEDS);
      return { qPts, avgWaveSec: res.avgWaveSec, effectiveDps: res.effectiveDps };
    };
    const lv12 = mk(12), lv13 = mk(13);
    assert.ok(lv13.effectiveDps >= lv12.effectiveDps && lv13.avgWaveSec <= lv12.avgWaveSec, `4C-${branch} 12->13 inverted`);
    return { route: `4C-${branch}`, lv12, lv13 };
  });
  const cDir = process.argv.includes('--m07-receipt') ? path.join(ROOT, 'reports/v48/m07') : OUT_DIR;
  fs.mkdirSync(cDir, { recursive: true });
  fs.writeFileSync(path.join(cDir, 'C.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return {
    totalRuns: rows.length,
    incompleteCount: rows.filter((r) => r.outcome !== 'cleared').length,
    deathCount: rows.reduce((s, r) => s + r.heroDeaths, 0),
    disabledSlotCount: rows.reduce((s, r) => s + r.disabledSlots, 0),
    maxActionableIdleFrames: Math.max(...rows.map((r) => r.longestActionableIdle)),
    delta4C12To13,
  };
}

async function collectT19MobilityEconomy(m) {
  const zeroMove = await auditLiveVsOfflineEconomy(m);
  assert.equal(zeroMove.withinSampleRates, true);
  const camp0 = m.computeCampDepartureFramesV48(8, 0);
  const camp99 = m.computeCampDepartureFramesV48(8, 99);
  assert.equal(camp0, 8);
  assert.equal(camp99, 6);
  return { campFramesZeroMove: camp0, campFramesRaw99Move: camp99, effMoveAtRaw99Pct: Number(m.computeEffectiveMoveSpeedPctV48(99).toFixed(2)), liveVsOffline: zeroMove };
}

function summarizeSwitchGroup(rows) {
  const gw = rows.map((r) => r.gradWaveSec), gb = rows.map((r) => r.gradBossSec), nw = rows.map((r) => r.nakedWaveSec);
  const fast = (arr, fn) => [...arr].sort((a, b) => fn(a) - fn(b));
  const wS = fast(rows, (r) => r.gradWaveSec), bS = fast(rows, (r) => r.gradBossSec), nS = fast(rows, (r) => r.nakedWaveSec);
  return {
    gradWaves: { spread: Number((wS.at(-1).gradWaveSec / wS[0].gradWaveSec).toFixed(3)), medianSec: median(gw), fastest: `${wS[0].route}(${wS[0].gradWaveSec}s)`, slowest: `${wS.at(-1).route}(${wS.at(-1).gradWaveSec}s)`, maxIdlePct: Math.max(...rows.map((r) => r.gradWaveIdlePct)), r3aIdlePct: rows.find((r) => r.route === '3A-R').gradWaveIdlePct },
    gradBoss: { spread: Number((bS.at(-1).gradBossSec / bS[0].gradBossSec).toFixed(3)), medianSec: median(gb), fastest: `${bS[0].route}(${bS[0].gradBossSec}s)`, slowest: `${bS.at(-1).route}(${bS.at(-1).gradBossSec}s)`, maxIdlePct: Math.max(...rows.map((r) => r.gradBossIdlePct)) },
    nakedWaves: { spread: Number((nS.at(-1).nakedWaveSec / nS[0].nakedWaveSec).toFixed(3)), medianSec: median(nw), fastest: `${nS[0].route}(${nS[0].nakedWaveSec}s)`, slowest: `${nS.at(-1).route}(${nS.at(-1).nakedWaveSec}s)`, maxDeaths100w: Math.max(...rows.map((r) => r.deaths100w)), totalDeaths4200w: rows.reduce((s, r) => s + r.deaths100w, 0), over5DeathRoutes: rows.filter((r) => r.deaths100w > 5).map((r) => `${r.route}:${r.deaths100w}`) },
  };
}

if (!isMainThread && workerData?.v48M05FourSwitchWorker) {
  const m = await loadBalanceCoreModule();
  parentPort.postMessage(runFourSwitchWorkerChunk(m, workerData.jobs));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const candOnly = process.argv.includes('--candidate-only');
  const m07Receipt = process.argv.includes('--m07-receipt');
  const targetDir = m07Receipt ? path.join(ROOT, 'reports/v48/m07') : OUT_DIR;
  const activeGroups = candOnly ? ['both'] : SWITCH_GROUPS;
  fs.mkdirSync(targetDir, { recursive: true });
  if (!m07Receipt) fs.mkdirSync(OUT_DIR, { recursive: true });
  const m = await loadBalanceCoreModule();
  const jobs = [];
  for (const group of activeGroups) {
    for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
      for (const branch of ['L', 'R']) jobs.push({ group, mid: pm.masteryId, branch });
    }
  }
  const W = Math.max(2, Math.min(8, os.cpus().length || 4));
  const chunks = Array.from({ length: W }, (_, w) => jobs.filter((_, i) => i % W === w));
  const fourSwitchRows = (await Promise.all(chunks.map((c) => new Promise((res, rej) => {
    const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { v48M05FourSwitchWorker: true, jobs: c } });
    wk.on('message', res); wk.on('error', rej);
  })))).flat();

  const byGroup = {};
  for (const g of activeGroups) {
    const sub = fourSwitchRows.filter((r) => r.group === g).sort((a, b) => a.route.localeCompare(b.route));
    fs.writeFileSync(path.join(targetDir, `${g}_42routes.json`), JSON.stringify(sub, null, 2) + '\n');
    byGroup[g] = summarizeSwitchGroup(sub);
  }
  const causalAndWithdrawn = candOnly ? null : collectCausalAndWithdrawnTrials(m);
  const matrixC = collectMatrixCAnd4C12To13(m);
  const vMeta = resolvePackageVersionMeta(ROOT);
  const gitHead = getSafeGitHead(ROOT);
  const bmPath = path.join(ROOT, vMeta.balanceMetricsRelPath);
  const cachedBm = m07Receipt && fs.existsSync(bmPath) ? JSON.parse(fs.readFileSync(bmPath, 'utf8')) : null;
  const reuseBm = Boolean(cachedBm && cachedBm.meta?.gitHead === gitHead && cachedBm.meta?.version === vMeta.rawVersion && cachedBm.pairedCrossClassSpeedV48);
  const bRows = [];
  const matrixB = reuseBm ? cachedBm.matrixB : runMatrixB648BenchmarkV44(m, { onBattle: (r) => bRows.push(r) });
  const paired384 = reuseBm ? cachedBm.pairedCrossClassSpeedV48 : await auditPaired384CrossClassSpeedV48(m);
  const t19Economy = await collectT19MobilityEconomy(m);
  const receipt = {
    generatedAt: new Date().toISOString(), gitHead, version: vMeta.rawVersion,
    seeds: { balanceSeeds: BALANCE_SEEDS, deathSeedsCount: DEATH_SEEDS.length },
    switchGroupSummaries: byGroup, causalAndWithdrawn, matrixC,
    matrixB: { totalSimulations: matrixB.totalSimulations, violations: matrixB.violations, timeouts: reuseBm ? 0 : bRows.filter((r) => r.trace.outcome !== 'cleared').length, winnerCounts: matrixB.winnerCounts, summaryByArchetype: matrixB.summaryByArchetype },
    paired384, t19Economy,
  };
  fs.writeFileSync(path.join(targetDir, m07Receipt ? 'm07_stage_c_receipt.json' : 'm05_w08_receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log('[V4.8-M05 W08 Experiments GREEN]', JSON.stringify({ byGroup, matrixC: { ...matrixC, delta4C12To13: matrixC.delta4C12To13.length }, matrixBTimeouts: receipt.matrixB.timeouts, pairedPeak: paired384.peakSpeedGainPct }));
}
