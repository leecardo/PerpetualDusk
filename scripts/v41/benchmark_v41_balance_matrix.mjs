#!/usr/bin/env node
/**
 * PerpetualDusk Dynamic Package Version · Full-Class Balance Matrix & Quantitative Release Audit
 * Executes:
 *  - 19-A: 360 Base Scenarios (18 primary masteries x 2 branches x 2 combat modes x 5 gear tiers) x 3 fixed seeds
 *  - 19-A: Independent Economy Output Benchmark (separated from combat DPS)
 *  - 19-B: 56 Directed Dual-Class + 8 Class Expertise, 3 Tactical Modes, Normal/NM/Hell + Hardcore, Live vs Offline
 *  - 19-C: Locked Acceptance Bounds Verification
 * Outputs docs/v4.1/<DYNAMIC_VERSION>_BALANCE_METRICS.json and docs/v4.1/<DYNAMIC_VERSION>_BALANCE_REPORT.md
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BALANCE_SEEDS,
  loadBalanceCoreModule,
  measureIndependentEconomy,
  runMultiSeedScenario,
} from './balance_sim_core.mjs';
import {
  auditDifficultiesAndHardcore,
  auditDualAndExpertiseMatrix,
  auditLiveVsOfflineEconomy,
  auditTacticalModes,
} from './balance_extended_audits.mjs';
import { formatBalanceMarkdownReport } from './balance_report_writer.mjs';
import { runMatrixB648BenchmarkV44 } from '../v44/matrix_b_allocation_archetypes.mjs';
import { attachDecisionTrace } from '../v48/decisionTrace.mjs';
import { auditPaired384CrossClassSpeedV48 } from '../v48/pairedCrossClassSpeedV48.mjs';
import { getSafeGitHead, resolvePackageVersionMeta } from './release_version_meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const TIERS = ['naked', 'rare', 'unique', 'set', 'graduation'];
const MODES = ['waves', 'solo_boss'];
const BRANCHES = ['L', 'R'];

const BOUND_LIMITS = Object.freeze({
  maxGraduationSpread: 2.9,
  maxGraduationWavesSpread: 2.8,
  maxGraduationBossSpread: 2.9,
  graduationWavesBandSec: [1.10, 2.75],
  graduationBossBandSec: [0.80, 2.15],
  maxNakedWavesSpread: 4.2,
  maxSetSpread: 5.0,
  maxUniqueSpread: 5.5,
  maxRareSpread: 6.0,
  maxHeroDeathRate: 0,
  maxGraduationIdlePct: 20.0,
  max3ARWavesIdlePct: 16.0,
  maxPairedCrossClassSpeedGainPct: 22.0,
});

function median(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Number((s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2).toFixed(2));
}

function summarizeByTierAndMode(scenarios) {
  const summaries = [];
  for (const tier of TIERS) {
    for (const mode of MODES) {
      const subset = scenarios.filter((s) => s.tier === tier && s.mode === mode);
      const timeOf = (s) => (mode === 'waves' ? s.avgWaveSec : s.ttkSec);
      const sorted = [...subset].sort((a, b) => timeOf(a) - timeOf(b));
      const fastest = sorted[0];
      const slowest = sorted[sorted.length - 1];
      const minSec = timeOf(fastest);
      const maxSec = timeOf(slowest);
      summaries.push({
        tier,
        mode,
        count: subset.length,
        medianSec: median(subset.map(timeOf)),
        minSec,
        maxSec,
        fastestRoute: `${fastest.masteryId}-${fastest.branch}`,
        slowestRoute: `${slowest.masteryId}-${slowest.branch}`,
        ttkSpreadRatio: Number((maxSec / Math.max(0.05, minSec)).toFixed(2)),
        medianDps: median(subset.map((s) => s.effectiveDps)),
        maxIdlePct: Math.max(...subset.map((s) => s.resourceIdleRatePct)),
        maxActionIdlePct: Math.max(...subset.map((s) => s.actionIdleRatePct ?? s.resourceIdleRatePct)),
        minRealClearPct: Math.min(...subset.map((s) => s.realClearRatePct ?? 100)),
        maxHeroDeathRate: Math.max(...subset.map((s) => s.heroDeathRatePer100Waves)),
        avgMercSurvivalPct: Number((subset.reduce((acc, s) => acc + s.mercSurvivalRatePct, 0) / subset.length).toFixed(1)),
      });
    }
  }
  return summaries;
}

function evaluateV48DualModeAndIdleBounds(scenarios, tierSummaries, matrixBTimeouts, pairedSpeed, violations) {
  const gradWaves = scenarios.filter((s) => s.tier === 'graduation' && s.mode === 'waves');
  const gradBoss = scenarios.filter((s) => s.tier === 'graduation' && s.mode === 'solo_boss');
  const gradWaveSum = tierSummaries.find((t) => t.tier === 'graduation' && t.mode === 'waves');
  const gradBossSum = tierSummaries.find((t) => t.tier === 'graduation' && t.mode === 'solo_boss');
  const nakedWaveSum = tierSummaries.find((t) => t.tier === 'naked' && t.mode === 'waves');
  if (gradWaveSum.ttkSpreadRatio > BOUND_LIMITS.maxGraduationWavesSpread) {
    violations.push(`毕业群怪极值比 ${gradWaveSum.ttkSpreadRatio}x > ${BOUND_LIMITS.maxGraduationWavesSpread}x`);
  }
  if (gradBossSum.ttkSpreadRatio > BOUND_LIMITS.maxGraduationBossSpread) {
    violations.push(`毕业首领极值比 ${gradBossSum.ttkSpreadRatio}x > ${BOUND_LIMITS.maxGraduationBossSpread}x`);
  }
  if (nakedWaveSum.ttkSpreadRatio > BOUND_LIMITS.maxNakedWavesSpread) {
    violations.push(`裸装群怪极值比 ${nakedWaveSum.ttkSpreadRatio}x > ${BOUND_LIMITS.maxNakedWavesSpread}x`);
  }
  const [wLo, wHi] = BOUND_LIMITS.graduationWavesBandSec;
  const [bLo, bHi] = BOUND_LIMITS.graduationBossBandSec;
  const gradWavesOutOfBand = gradWaves.filter((s) => s.avgWaveSec < wLo || s.avgWaveSec > wHi).map((s) => `${s.masteryId}-${s.branch}:${s.avgWaveSec}s`);
  const gradBossOutOfBand = gradBoss.filter((s) => s.ttkSec < bLo || s.ttkSec > bHi).map((s) => `${s.masteryId}-${s.branch}:${s.ttkSec}s`);
  const shortBossBurstShare = gradBoss.filter((s) => s.ttkSec <= 1.05).map((s) => ({ route: `${s.masteryId}-${s.branch}`, ttkSec: s.ttkSec, split: s.damageLedgerSplitPct }));
  for (const s of [...gradWaves, ...gradBoss]) {
    if ((s.realClearRatePct ?? 100) < 100) violations.push(`毕业真实通关率不足 100%: ${s.masteryId}-${s.branch}/${s.mode}`);
    const idlePct = s.actionIdleRatePct ?? s.resourceIdleRatePct;
    if (idlePct > BOUND_LIMITS.maxGraduationIdlePct) {
      violations.push(`毕业无动作占比 ${idlePct}% > ${BOUND_LIMITS.maxGraduationIdlePct}% (${s.masteryId}-${s.branch}/${s.mode})`);
    }
  }
  const r3aWave = gradWaves.find((s) => s.masteryId === '3A' && s.branch === 'R');
  if (r3aWave && (r3aWave.actionIdleRatePct ?? r3aWave.resourceIdleRatePct) > BOUND_LIMITS.max3ARWavesIdlePct) {
    violations.push(`3A-R 毕业群怪无动作占比 ${r3aWave.actionIdleRatePct}% > ${BOUND_LIMITS.max3ARWavesIdlePct}%`);
  }
  if (matrixBTimeouts > 0) violations.push(`矩阵 B 存在 ${matrixBTimeouts} 场超时未清场`);
  if (pairedSpeed.incompleteCount > 0 || pairedSpeed.peakSpeedGainPct > BOUND_LIMITS.maxPairedCrossClassSpeedGainPct) {
    violations.push(`384 跨职配对清怪速度峰值 ${pairedSpeed.peakSpeedGainPct}% 越界 (上限 ${BOUND_LIMITS.maxPairedCrossClassSpeedGainPct}%, incomplete=${pairedSpeed.incompleteCount})`);
  }
  return {
    gradWavesMaxActionIdlePct: Number(Math.max(...gradWaves.map((s) => s.actionIdleRatePct ?? s.resourceIdleRatePct)).toFixed(2)),
    gradBossMaxActionIdlePct: Number(Math.max(...gradBoss.map((s) => s.actionIdleRatePct ?? s.resourceIdleRatePct)).toFixed(2)),
    r3aWavesActionIdlePct: r3aWave?.actionIdleRatePct ?? null,
    gradWavesOutOfBand,
    gradBossOutOfBand,
    shortBossBurstShare,
    nakedWavesSpread: nakedWaveSum.ttkSpreadRatio,
    matrixBTimeouts,
    pairedCrossClassPeakPct: pairedSpeed.peakSpeedGainPct,
  };
}

function evaluateBounds(scenarios, tierSummaries, extended, matrixBTimeouts, pairedSpeed) {
  const violations = [];
  const maxDisabledSlots = Math.max(...scenarios.map((s) => s.disabledSlots));
  if (maxDisabledSlots > 0) violations.push(`存在 ${maxDisabledSlots} 个装备槽位失活`);

  const gradBoss = scenarios.filter((s) => s.tier === 'graduation' && s.mode === 'solo_boss');
  const graduationBossKillRatePct = Number(
    (gradBoss.reduce((s, r) => s + (r.bossKillRatePct ?? 0), 0) / Math.max(1, gradBoss.length)).toFixed(1),
  );
  if (graduationBossKillRatePct < 100) {
    violations.push(`毕业装单体首领击杀率 ${graduationBossKillRatePct}% < 100%`);
  }

  const gradWaveSum = tierSummaries.find((t) => t.tier === 'graduation' && t.mode === 'waves');
  const gradBossSum = tierSummaries.find((t) => t.tier === 'graduation' && t.mode === 'solo_boss');
  const graduationSpread = Math.max(gradWaveSum.ttkSpreadRatio, gradBossSum.ttkSpreadRatio);
  if (graduationSpread > BOUND_LIMITS.maxGraduationSpread) {
    violations.push(`毕业装极值比 ${graduationSpread}x 超过阈值 ${BOUND_LIMITS.maxGraduationSpread}x（最慢 ${gradBossSum.slowestRoute} / ${gradWaveSum.slowestRoute}）`);
  }

  const tierLimitMap = {
    set: BOUND_LIMITS.maxSetSpread,
    unique: BOUND_LIMITS.maxUniqueSpread,
    rare: BOUND_LIMITS.maxRareSpread,
  };
  for (const [tier, limit] of Object.entries(tierLimitMap)) {
    for (const mode of MODES) {
      const ts = tierSummaries.find((t) => t.tier === tier && t.mode === mode);
      if (ts.ttkSpreadRatio > limit) {
        violations.push(`${tier}/${mode} 极值比 ${ts.ttkSpreadRatio}x > ${limit}x（最慢 ${ts.slowestRoute} ${ts.maxSec}s vs 最快 ${ts.fastestRoute} ${ts.minSec}s）`);
      }
    }
  }

  const equippedScenarios = scenarios.filter((s) => s.tier !== 'naked');
  const maxHeroDeathRate = Math.max(...equippedScenarios.map((s) => s.heroDeathRatePer100Waves));
  if (maxHeroDeathRate > BOUND_LIMITS.maxHeroDeathRate) {
    const worst = equippedScenarios.find((s) => s.heroDeathRatePer100Waves === maxHeroDeathRate);
    violations.push(`穿装英雄百波死亡率 ${maxHeroDeathRate} > ${BOUND_LIMITS.maxHeroDeathRate}（${worst.masteryId}-${worst.branch}/${worst.tier}）`);
  }

  const gradMaxIdle = Math.max(...gradBoss.map((s) => s.resourceIdleRatePct));
  if (gradMaxIdle > BOUND_LIMITS.maxGraduationIdlePct) {
    const worst = gradBoss.find((s) => s.resourceIdleRatePct === gradMaxIdle);
    violations.push(`毕业装资源空窗率 ${gradMaxIdle}% > ${BOUND_LIMITS.maxGraduationIdlePct}%（${worst.masteryId}-${worst.branch}）`);
  }

  if (extended.dualAndExpertise.deadChainCount > 0) {
    violations.push(`双职/精研存在 ${extended.dualAndExpertise.deadChainCount} 条死链`);
  }
  if (extended.dualAndExpertise.overflowCount > 0) {
    violations.push(`双职/精研存在 ${extended.dualAndExpertise.overflowCount} 处乘法溢出`);
  }
  if (!extended.difficulties.normalNoSunderRequired) {
    violations.push('普通难度异常出现 >=100% 免疫或清波失败');
  }
  if (!extended.difficulties.hellAllSixReachable) {
    violations.push('地狱六系免疫未全部验证可达解');
  }
  if (!extended.difficulties.hardcore.allOk) {
    violations.push('专家模式死亡/逃生/持久化断言失败');
  }
  if (extended.dualAndExpertise.dualPairCount !== 56 || extended.dualAndExpertise.expertiseCount !== 8) {
    violations.push('双职/精研验收卡缺失');
  }
  const m300 = extended.dualAndExpertise.full300Matrix;
  if (!m300 || m300.totalCards !== 405 || m300.passedCount !== 405 || m300.zeroTriggerCount > 0 || m300.zeroGainCount > 0 || m300.dpsInvertedCount > 0) {
    violations.push(`无作弊 405 卡全矩阵未全绿: passed=${m300?.passedCount ?? 0}/${m300?.totalCards ?? 405}`);
  }
  if (!extended.liveVsOffline.withinSampleRates) {
    violations.push('离线产出效率高于在线，存在套利风险');
  }

  const v48Bounds = evaluateV48DualModeAndIdleBounds(scenarios, tierSummaries, matrixBTimeouts, pairedSpeed, violations);
  return {
    bounds: {
      limits: BOUND_LIMITS,
      maxDisabledSlots,
      graduationBossKillRatePct,
      graduationSpread,
      maxHeroDeathRate,
      gradMaxIdle,
      ...v48Bounds,
    },
    boundViolations: violations,
  };
}

function getGitHead() {
  return getSafeGitHead(ROOT);
}

function printConsoleSummary(report, baselineOnly) {
  const { meta, tierSummaries, extended, boundViolations } = report;
  console.log(`[${meta.upperVersion || meta.version} Balance Matrix] ${meta.totalBaseScenarios} base scenarios x ${BALANCE_SEEDS.length} seeds + 19-B completed in ${meta.elapsedSec}s.`);
  for (const ts of tierSummaries) {
    console.log(`  [${ts.tier.padEnd(10)} ${ts.mode.padEnd(9)}] med=${ts.medianSec}s spread=${ts.ttkSpreadRatio}x (${ts.fastestRoute} ${ts.minSec}s .. ${ts.slowestRoute} ${ts.maxSec}s) medDPS=${ts.medianDps} maxIdle=${ts.maxIdlePct}% heroDeath=${ts.maxHeroDeathRate} mercSurv=${ts.avgMercSurvivalPct}%`);
  }
  console.log(`  [19-B Dual/Exp] ${extended.dualAndExpertise.passedCount}/${extended.dualAndExpertise.totalCount} passed + 300-Card No-Cheat ${extended.dualAndExpertise.full300Matrix.passedCount}/${extended.dualAndExpertise.full300Matrix.totalCards} (dead=${extended.dualAndExpertise.deadChainCount}, overflow=${extended.dualAndExpertise.overflowCount})`);
  console.log(`  [19-B Tactics ] speed=${extended.tactics.summary.speed.avgWaveSec}s balanced=${extended.tactics.summary.balanced.avgWaveSec}s survival=${extended.tactics.summary.survival.avgWaveSec}s`);
  console.log(`  [19-B Diff/HC ] normalNoSunder=${extended.difficulties.normalNoSunderRequired} hell6=${extended.difficulties.hellAllSixReachable} hc=${extended.difficulties.hardcore.allOk}`);
  console.log(`  [19-B Live/Off] liveGold/h=${extended.liveVsOffline.liveStats.goldPerHour} off2hGold/h=${extended.liveVsOffline.offlineStats[0].goldPerHour} withinSampleRates=${extended.liveVsOffline.withinSampleRates}`);

  if (boundViolations.length > 0) {
    console.warn(`[Dynamic Package Version Balance Bounds] ${boundViolations.length} violation(s):`);
    for (const v of boundViolations) console.warn('  - ' + v);
    if (!baselineOnly) process.exit(1);
  } else {
    console.log('[Dynamic Package Version Balance Matrix GREEN] All 360 base scenarios + 19-B audits within locked bounds!');
  }
}

async function main() {
  const baselineOnly = process.argv.includes('--baseline-only');
  const writeDocs = !process.argv.includes('--no-write');
  const writeTrackedV43Doc = process.argv.includes('--write-reports') && process.env.PD_NO_TRACKED_REPORT_WRITE !== '1';
  const t0 = performance.now();
  const m = await loadBalanceCoreModule();
  const masteries = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;

  const scenarios = [];
  for (const pm of masteries) {
    for (const branch of BRANCHES) {
      for (const tier of TIERS) {
        for (const mode of MODES) {
          scenarios.push(runMultiSeedScenario(m, {
            pm, branch, tier, mode,
            targetWaves: mode === 'waves' ? 5 : 1,
            maxFrames: mode === 'solo_boss' ? 2500 : 3000,
            level: 75, monsterLevel: 55, difficulty: 'nightmare',
            ...(tier === 'graduation' ? { traceV48: true, attachDecisionTrace } : {}),
          }, BALANCE_SEEDS));
        }
      }
    }
  }

  const tierSummaries = summarizeByTierAndMode(scenarios);
  const economyByTier = TIERS.map((tier) => {
    const waveSubs = scenarios.filter((s) => s.tier === tier && s.mode === 'waves');
    const avgWaveSec = Number((waveSubs.reduce((a, b) => a + b.avgWaveSec, 0) / waveSubs.length).toFixed(2));
    const avgMf = Math.round(waveSubs.reduce((a, b) => a + b.mfPct, 0) / waveSubs.length);
    return {
      tier,
      ...measureIndependentEconomy(m, { difficulty: 'nightmare', areaLevel: 55, mfPct: avgMf, avgWaveSec, sampleWaves: 300 }),
    };
  });

  const extended = {
    dualAndExpertise: auditDualAndExpertiseMatrix(m),
    tactics: auditTacticalModes(m),
    difficulties: auditDifficultiesAndHardcore(m),
    liveVsOffline: await auditLiveVsOfflineEconomy(m),
  };

  const matrixBRows = [];
  const matrixB = runMatrixB648BenchmarkV44(m, { onBattle: (row) => matrixBRows.push(row) });
  const matrixBTimeouts = matrixBRows.filter((r) => r.trace.outcome !== 'cleared').length;
  const pairedCrossClassSpeedV48 = await auditPaired384CrossClassSpeedV48(m);
  const { bounds, boundViolations } = evaluateBounds(scenarios, tierSummaries, extended, matrixBTimeouts, pairedCrossClassSpeedV48);
  for (const mv of matrixB.violations) boundViolations.push(`矩阵 B: ${mv}`);
  const elapsedSec = Number(((performance.now() - t0) / 1000).toFixed(2));
  const report = {
    meta: (() => {
      const vMeta = resolvePackageVersionMeta(ROOT);
      return {
        version: vMeta.rawVersion, displayVersion: vMeta.displayVersion, upperVersion: vMeta.upperVersion,
        metricsFileName: path.basename(vMeta.balanceMetricsRelPath),
        reportRelPath: vMeta.balanceReportRelPath, metricsRelPath: vMeta.balanceMetricsRelPath,
        generatedAt: new Date().toISOString(), gitHead: getGitHead(),
        nodeVersion: process.version, seeds: BALANCE_SEEDS, totalBaseScenarios: scenarios.length, elapsedSec,
      };
    })(),
    bounds, boundViolations, tierSummaries, economyByTier, extended, matrixB, pairedCrossClassSpeedV48, scenarios,
    tuningNotes: [
      '- **V4.4 全 18 流派 T [5] 连续成长 + ◆5/◆10/◆15 三阶硬点质变与双平衡矩阵（1080 + 648）重校准（V4.4-M01～M07）**：接通全载体 `P ↔ Q` `5/10/15` `+3%/+6%/+9%` 跨槽协同、`78` 项差异化共鸣、7 项副系 `T` 替换双源零双吃公式与 `1A～8C` 全部 `18` 系战术槽连续成长及三阶里程碑（含 `8C-P` `18%～30%` 集火、`7A` `-8%～-20%` 不破免首领折半降抗及 `DefenseReaction` 代理骰流隔离至 `triggerAndProc`），毕业装清波 `3.16x` / 单首领 `4x` 极值比稳定位于 `[3.0x, 4.3x]` 且矩阵 B 648 场三配点分化全绿。',
      '- **无作弊真实配装审计接线（V4.3-M11）**：彻底移除 `scripts/v41/balance_extended_audits.mjs` 虚拟 `0.35` 格挡与 `0.25` 闪避注入，全量接入真实 10 槽 `CompiledLoadoutSnapshotV41` 属性与 **300 张 `V4_VALIDATION_CARDS` 无作弊矩阵**（触发 > 0 达 `300/300`、有效增益 > 0 达 `300/300`、秒伤倒挂 `0`）；对齐 `3A` 配装预设主元素至 `magic` 及 `1B` 地狱 `105%` 火免破免代表专精。',
      '- **5A 神圣祝锤与 6A 机关诡术节律/倍率校准**：`paladinHandlers5A5B.ts` 祝锤脉冲周期 `15F -> 12F` 并微调基础标量，`assassinHandlers6A6B.ts` 微调哨卫/地雷标量且黄装手套对口 `deploySpeedPct`，`shellClassCombatLoopsV4.ts` 将满阵维持节律由 `21F/19F` 收敛至 `8F/9F`（消除毕业装空窗率 > 35% 越界，区分 `5A-L/R` 锤阵目标）。',
      '- **2A 亡灵统御清波冷启动与 8B-R 撼地巨熊极值收敛**：`undeadCommand2A.ts` 军团骨架勇士支持双员补编、攻击间隔 `14F -> 12F` 并上调满编集火号令倍率；`feralShapeshift8B.ts` 微调 `8B-R` 巨熊重掌倍率 `(1.85 -> 1.58)` 与余震系数，使毕业装单首领与清波极值比双双收敛至 `3.0x ~ 4.3x` 目标带且穿装百波英雄死亡率严格 `= 0`。',
      '- **地狱路点血量与 M16 经济节律对齐**：针对 V4.3 接通直击 `finalPermStats`（`f_soft`）与 `Lv.40` 技能成长带来的地狱伤害跃升，在 `zoneEcologyAndRealmsV42.ts` 对齐地狱路点生态生命倍率 `1.56x`（不影响战役与普通/噩梦），保持首件定向 MI `P50 ≈ 60m`、六系破免 `P50 ∈ [20, 40]h`（含/不含世界事件）双种子稳定落标且既有掉落概率常数零篡改。',
    ],
  };

  const mdText = formatBalanceMarkdownReport(report);
  if (writeDocs) {
    const mPath = path.join(ROOT, report.meta.metricsRelPath);
    const rPath = path.join(ROOT, report.meta.reportRelPath);
    fs.mkdirSync(path.dirname(mPath), { recursive: true });
    fs.writeFileSync(mPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    fs.writeFileSync(rPath, mdText, 'utf8');
  }
  if (writeTrackedV43Doc) {
    for (const relDoc of ['docs/v4.3/V43_BALANCE_REPORT.md', 'docs/v4.4/V44_BALANCE_REPORT.md']) {
      const docPath = path.join(ROOT, relDoc);
      fs.mkdirSync(path.dirname(docPath), { recursive: true });
      fs.writeFileSync(docPath, mdText, 'utf8');
    }
  }
  printConsoleSummary(report, baselineOnly);
}

main().catch((err) => {
  console.error('[Dynamic Package Version Balance Matrix FAILED]', err);
  process.exit(1);
});
