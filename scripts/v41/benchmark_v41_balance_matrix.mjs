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
import { getSafeGitHead, resolvePackageVersionMeta } from './release_version_meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const TIERS = ['naked', 'rare', 'unique', 'set', 'graduation'];
const MODES = ['waves', 'solo_boss'];
const BRANCHES = ['L', 'R'];

const BOUND_LIMITS = Object.freeze({
  maxGraduationSpread: 4.5,
  maxSetSpread: 5.0,
  maxUniqueSpread: 5.5,
  maxRareSpread: 6.0,
  maxHeroDeathRate: 5.0,
  maxGraduationIdlePct: 35.0,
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
        maxHeroDeathRate: Math.max(...subset.map((s) => s.heroDeathRatePer100Waves)),
        avgMercSurvivalPct: Number((subset.reduce((acc, s) => acc + s.mercSurvivalRatePct, 0) / subset.length).toFixed(1)),
      });
    }
  }
  return summaries;
}

function evaluateBounds(scenarios, tierSummaries, extended) {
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
  if (!extended.liveVsOffline.withinSampleRates) {
    violations.push('离线产出效率高于在线，存在套利风险');
  }

  return {
    bounds: {
      limits: BOUND_LIMITS,
      maxDisabledSlots,
      graduationBossKillRatePct,
      graduationSpread,
      maxHeroDeathRate,
      gradMaxIdle,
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
  console.log(`  [19-B Dual/Exp] ${extended.dualAndExpertise.passedCount}/${extended.dualAndExpertise.totalCount} passed (dead=${extended.dualAndExpertise.deadChainCount}, overflow=${extended.dualAndExpertise.overflowCount}, keystoneFired=${extended.dualAndExpertise.keystoneTriggeredCount})`);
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

  const { bounds, boundViolations } = evaluateBounds(scenarios, tierSummaries, extended);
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
    bounds, boundViolations, tierSummaries, economyByTier, extended, scenarios,
    tuningNotes: [
      '- **8B 野性变形（超模收敛）**：修改 `src/core-sim/v4/hostSession/v4LiveSession.ts` 中 `clawBodyOverride` 基线曲线（由 `20 + 4.2*(lvl-1)` 调整为 `18 + 2.7*(lvl-1)` 并对 `clawBodyScale > 0.60` 施加平滑递减，保持 `CompiledLoadoutSnapshotV41.clawBodyScale` 与 M1/M2 黄金向量不变）。同种子对照：毕业装 `8B-R` 单首领 `0.84s (10815 DPS) -> 1.56s (5824 DPS)`、`8B-L` `1.05s (8826 DPS) -> 1.84s (4938 DPS)`、暗金 `8B-R` `1.19s (7760 DPS) -> 2.40s (3785 DPS)`。',
      '- **5A 神圣祝锤（装备缩放补齐）**：修改 `src/core-sim/v4/masteries/c5_paladin/paladinHandlers5A5B.ts`，令祝锤 `hammerBase` 接入英雄 `globalIncByElement[5]`、`spellAddedFlat[5]` 与 `sourcePenetration`（保持 `fieldAndConstructInc` 对 `hammer` 的隔离不变量）。同种子对照：毕业装 `5A-L` 单首领 `10.69s (850 DPS) -> 6.88s (1321 DPS)`（+55%）、暗金 `5A-R` `13.43s (677 DPS) -> 8.99s (1011 DPS)`（+49%）。',
      '- **6A 机关诡术（装备缩放补齐）**：修改 `src/core-sim/v4/masteries/c6_assassin/assassinHandlers6A6B.ts`，令哨卫/地雷 `baseScalar` 接入对应元素 `globalIncByElement`、`spellAddedFlat` 与 `sourcePenetration`。同种子对照：毕业装 `6A-L` 单首领 `7.56s (1202 DPS) -> 5.80s (1566 DPS)`（+30%）。',
      '- **整体档位收敛**：毕业装单首领极值比 `12.73x -> 4.41x`（<= 4.5x）、毕业装清波 `6.50x -> 4.22x`、暗金单首领 `11.29x -> 3.75x`、暗金清波 `8.24x -> 3.17x`、套装单首领 `4.48x -> 3.04x`，全部核心回归门禁 0 回退。',
    ],
  };

  if (writeDocs) {
    const mPath = path.join(ROOT, report.meta.metricsRelPath);
    const rPath = path.join(ROOT, report.meta.reportRelPath);
    fs.mkdirSync(path.dirname(mPath), { recursive: true });
    fs.writeFileSync(mPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    fs.writeFileSync(rPath, formatBalanceMarkdownReport(report), 'utf8');
  }
  printConsoleSummary(report, baselineOnly);
}

main().catch((err) => {
  console.error('[Dynamic Package Version Balance Matrix FAILED]', err);
  process.exit(1);
});
