#!/usr/bin/env node
/**
 * PerpetualDusk V3 · S7 Official Release Audit CLI (`scripts/audit_v3_release_matrix.mjs`)
 *
 * Implements `docs/v3/VALIDATION.md` §工程与交付单:
 *  - Standalone V3 release acceptance & balance matrix entry (`npm run audit:v3-release`),
 *    strictly distinct from legacy pre-cutover `npm run audit:v2-balance`.
 *  - Exits with code `0` ONLY when `releaseReady === true && blockersCount === 0`;
 *    exits with code `1` on any unmet gate or blocker.
 *  - Optional flag `--json-out=<filepath>` writes full structured metrics JSON.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const candidate of [
    'esbuild',
    path.join(ROOT, 'node_modules/esbuild'),
    '/opt/react-compiler/node_modules/esbuild',
    '/app/node_modules/esbuild',
  ]) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not found');
}

const esbuild = loadEsbuild();
const bundle = esbuild.buildSync({
  stdin: {
    contents: `
      export * as ReleaseAudit from './src/core-sim/v3/s7ReleaseAuditor.ts';
      export * as StorageV3 from './src/storage-adapter/v3/index.ts';
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});

const mod = { exports: {} };
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, req);
const { StorageV3, ReleaseAudit } = mod.exports;

const summary = await ReleaseAudit.runFullV3S7ReleaseAuditMatrixV3({
  createStoragePort: () => new StorageV3.MemoryV3StorageAdapter(),
});

const jsonArg = process.argv.find(a => a.startsWith('--json-out='));
if (jsonArg) {
  const outPath = path.resolve(process.cwd(), jsonArg.slice('--json-out='.length));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');
}

console.log('================================================================================');
console.log(`PerpetualDusk V3 · S7 Master Release Audit (${summary.ruleRev} | app=${summary.appVersion})`);
console.log('================================================================================');
console.log(
  `[1/5] Denominators & Economy: defs=${summary.denominators.validatedDefinitions}/1080 | Grail=${summary.denominators.grailFixedKeys}/397 (reachable=${summary.denominators.reachability397Complete}) | ZeroArb14=${summary.denominators.zeroArbitrage14LoopsPassed}`
);
console.log(
  `[2/5] BUILDS.md 01–40 Counterfactuals: ${summary.builds40Report.passedBuilds}/${summary.builds40Report.totalBuilds} passed (0/0/0 + 15/10/10 compat) | Build03 Zero-Asset=${summary.builds40Report.build03ZeroAssetProof.passed} (altCold=${(summary.builds40Report.build03ZeroAssetProof.finalColdShareRatio * 100).toFixed(0)}%)`
);
if (!summary.builds40Report.allPassed) {
  for (const failed of summary.builds40Report.rows.filter(r => !r.passed)) {
    console.error(`  [FAIL Build ${failed.buildId} ${failed.title}] iso=${failed.isolated000Passed}, sec151010=${failed.fullSec151010Compatible}`);
  }
}
console.log(
  `[3/5] 16-Route Bucketed Balance & Q127 Perturbation: routes16=${summary.balance16RoutesReport.all16RoutesPassed} (distinctSec=${summary.balance16RoutesReport.distinctSecondariesUsedCount}/8) | Mastery A/B diff>=3: ${summary.perturbationReport.all8MasteriesABDiffGte3} | SubBranch diff>=2: ${summary.perturbationReport.allArchetypeSubBranchesDiffGte2} | Q127 Laws=(sum:${summary.perturbationReport.summonIndependentOfPlayerSpellGear}, dot:${summary.perturbationReport.dotIndependentOfCritDamage}, scat:${summary.perturbationReport.scatterIndependentOfRoRG})`
);
console.log('[4/5] Multi-Window 30-Seed Paired Offline Statistical Parity & 95% Wilson CI:');
for (const w of summary.offlineMultiWindowReport.windows) {
  console.log(
    `  - ${w.routeClass.padEnd(7)} (${w.routeKey}) ${String(w.durationHours).padStart(2)}h: maxErr=${(w.maxRelativeError * 100).toFixed(2)}% <= ${(w.toleranceLimit * 100).toFixed(0)}% | exactBitParity=${w.exactVsExactBitIdentical} | rare95CI=[${w.rareDropWilson95CI.lower}, ${w.rareDropWilson95CI.upper}] (hits=${w.rareDropWilson95CI.hits}/${w.rareDropWilson95CI.opportunities}) | pass=${w.withinTolerance}`
  );
}
const perf = summary.performanceAndSoakReport;
console.log(
  `[5/5] Performance P50/P95 & 8h Soak (digest=${perf.contentDigestSha256.slice(0, 16)}):`
);
console.log(
  `  - 10m Frame ms: Normal P50=${perf.normal10MinFrameMs.p50}ms / P95=${perf.normal10MinFrameMs.p95}ms | Extreme P50=${perf.extreme10MinFrameMs.p50}ms / P95=${perf.extreme10MinFrameMs.p95}ms | 3-Tier Digest Identical=${perf.extreme10MinFrameMs.threeTierDigestIdentical}`
);
console.log(
  `  - 100x Compare P50=${perf.compare100Ms.p50}ms / P95=${perf.compare100Ms.p95}ms (<100ms) | 100x Optimizer P50=${perf.optimizer100Ms.p50}ms / P95=${perf.optimizer100Ms.p95}ms (<1000ms, cancel=${perf.optimizer100Ms.deepCancelLatencyMs}ms)`
);
console.log(
  `  - 10x Offline 8h P50=${perf.offline8h10RunsMs.p50}ms / P95=${perf.offline8h10RunsMs.p95}ms (<=3000ms) | 10x Offline 72h P50=${perf.offline72h10RunsMs.p50}ms / P95=${perf.offline72h10RunsMs.p95}ms (<=10000ms)`
);
console.log(
  `  - 8h Soak (48x10m): maxSaveBytes=${perf.soak8hCheckpoints48.maxSaveBytes}B, maxLog=${perf.soak8hCheckpoints48.maxCombatLogEntries}/512, drift=${perf.soak8hCheckpoints48.maxLogicalClockDriftFrames}F | 100 Switches listeners=${perf.pageSwitch100AndCampfire60sIdle.activeListenerCountAfter100Switches}, Campfire 60s RNG draws=${perf.pageSwitch100AndCampfire60sIdle.campfire60sIdleRngDrawsConsumed}`
);
console.log('--------------------------------------------------------------------------------');
console.log(`FINAL VERDICT: releaseReady=${summary.releaseReady} | blockersCount=${summary.blockersCount}`);
console.log('================================================================================');

if (!summary.releaseReady || summary.blockersCount > 0) {
  process.exit(1);
}
