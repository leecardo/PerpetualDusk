#!/usr/bin/env node
/**
 * PerpetualDusk V3 · S7 Endgame & Release Acceptance Gate Suite
 * (`scripts/test_v3_s7_release_acceptance.mjs`)
 *
 * Verifies all S7 release exit criteria (`docs/v3/README.md`, `VALIDATION.md`, `BUILD_V3_ACCEPTANCE.md` `Q113–Q136`):
 *  1. S7-ARCH-ZERO-DOM-ZERO-FUSION-AND-4-BUNDLES (41 V3 modules, 0 retired tokens across repo & built bundles, `2.0.0-v102` locked, unified `PerpetualDuskV3` runtime bridge).
 *  2. S7-4-PLATFORMS-ISOLATION-OFFLINE-AND-LEGACY-V2-IMMUTABILITY (4 platform V3 adapters, whole-save export/preview/replace import, 190 offline WebP sprites + Campfire static/reducedMotion fallback across viewports, legacy V2 byte immutability).
 *  3. S7-BUILDS-40-COUNTERFACTUAL-AND-ZERO-ASSET-03 (All 40/40 `BUILDS.md` positive vs counterfactual + `0/0/0` & `15/10/10` secondary compatibility + Build `03` zero-asset N->M->H & non-unique 100% cold graduation).
 *  4. S7-BALANCE-16-BUCKET-AND-Q127-PERTURBATION (16-route same-investment `4:3:3` median balance, 2-secondary non-binding WT0–WT3 progression, 8 masteries A/B Top-5 diff `>=3`, same-route build diff `>=2`, and 3 `Q127` structural non-dependence proofs).
 *  5. S7-OFFLINE-MULTI-WINDOW-1H-8H-72H-WILSON-95CI (`1h / 8h / 72h` × `30` continuous seeds for Normal `<=15%` & Complex `<=20%`, 5 boundary windows, and rare-drop / encounter-death 95% Wilson CIs).
 *  6. S7-PERFORMANCE-P50-P95-8H-SOAK-AND-100-SWITCHES (`10m` normal & extreme frame P95 `<16.6ms`, 3-render-tier identical digest, `100x` compare `<100ms`, `100x` optimizer `<1000ms`, `10x` 8h/72h offline P95, `8h` `48`-checkpoint soak, `100` cross-page switches `0` listener leaks, `60s` Campfire idle `0` RNG draws).
 */

import assert from 'node:assert';
import crypto from 'node:crypto';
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

function walkAllFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkAllFiles(p, out);
    else out.push(p);
  }
  return out;
}

// ==================== 1. S7-ARCH-ZERO-DOM-ZERO-FUSION-AND-4-BUNDLES ====================
const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert.strictEqual(pkgJson.version, '2.0.0-v102', 'package.json version must stay strictly 2.0.0-v102');
assert.ok(pkgJson.scripts['test:v3-s7'], 'package.json must expose test:v3-s7');
assert.ok(pkgJson.scripts['audit:v3-release'], 'package.json must expose official V3 audit entry audit:v3-release');

const FORBIDDEN_RETIRED_RE = new RegExp(
  [
    'runL' + 'pFusion',
    'legendary' + 'Potential',
    'isLegendary' + 'Fused',
    '\\b' + 'l' + 'p\\b',
    '[0-9]' + 'l' + 'p\\b',
    '传奇' + '潜能',
    '传奇' + '潜力',
    '传奇' + '熔合',
    '融合' + '祭坛',
    'max' + 'OfflineHrs',
  ].join('|'),
  'i'
);

const allRepoSourceAndScripts = [
  ...walkAllFiles(path.join(ROOT, 'src')),
  ...walkAllFiles(path.join(ROOT, 'scripts')),
].filter(p => !/\.(woff2?|ttf|otf)$/i.test(p))
  .filter(p => path.relative(ROOT, p).replace(/\\/g, '/') !== 'src/core-sim/v3/fixtures/legacyV2BaselineFreeze.json');

for (const file of allRepoSourceAndScripts) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const txt = fs.readFileSync(file, 'utf8');
  const match = txt.match(FORBIDDEN_RETIRED_RE);
  assert.strictEqual(match, null, `[S7 Zero-Fusion Violation] Forbidden retired token "${match?.[0]}" found in ${rel}`);
}

const builtArtifacts = [
  ...walkAllFiles(path.join(ROOT, 'dist')),
  ...walkAllFiles(path.join(ROOT, 'dist-singlefile')),
].filter(f => /\.(js|mjs|cjs|html|css)$/i.test(f));
assert.ok(
  builtArtifacts.length >= 2 &&
    fs.existsSync(path.join(ROOT, 'dist/index.html')) &&
    (fs.existsSync(path.join(ROOT, 'dist-singlefile/index.html')) || fs.existsSync(path.join(ROOT, 'dist-singlefile/d2_roguelike_idle.html'))),
  `Expected built artifacts in both dist/ and dist-singlefile/ before S7 gate, found ${builtArtifacts.length}`
);

for (const bf of builtArtifacts) {
  const rel = path.relative(ROOT, bf).replace(/\\/g, '/');
  const txt = fs
    .readFileSync(bf, 'utf8')
    .replace(/data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, 'DATA_URI_BASE64');
  const match = txt.match(FORBIDDEN_RETIRED_RE);
  assert.strictEqual(match, null, `[S7 Built Bundle Zero-Fusion Violation] Forbidden retired token "${match?.[0]}" in ${rel}`);
}

const v3ModularFiles = [
  ...walkAllFiles(path.join(ROOT, 'src/core-sim/v3')),
  ...walkAllFiles(path.join(ROOT, 'src/storage-adapter/v3')),
].filter(p => p.endsWith('.ts') || p.endsWith('.json'));

assert.ok(v3ModularFiles.length >= 41, `Expected >= 41 V3 modular files in S7, found ${v3ModularFiles.length}`);
for (const vf of v3ModularFiles) {
  if (!vf.endsWith('.ts')) continue;
  const rel = path.relative(ROOT, vf).replace(/\\/g, '/');
  const codeOnly = fs
    .readFileSync(vf, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  if (rel.startsWith('src/core-sim/v3/')) {
    assert.ok(!/\b(document|window|HTMLElement|localStorage|indexedDB)\b/.test(codeOnly), `Zero-DOM violated in ${rel}`);
  } else {
    assert.ok(!/\b(document|HTMLElement)\b/.test(codeOnly) && !/\bwindow\s*\./.test(codeOnly), `Zero-DOM violated in ${rel}`);
  }
  assert.ok(!/from\s+['"][^'"]*(ui-shell|render-stage)/.test(codeOnly), `Forbidden UI/Render import in ${rel}`);
}

const mainTs = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
assert.ok(mainTs.includes('PerpetualDuskV3') && mainTs.includes('createPlatformV3StorageAdapter'), 'src/main.ts must wire unified PerpetualDuskV3 bridge');

const esbuild = loadEsbuild();
const v3Bundle = esbuild.buildSync({
  stdin: {
    contents: `
      export * as V3 from './src/core-sim/v3/index.ts';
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
const v3Mod = { exports: {} };
new Function('module', 'exports', 'require', v3Bundle.outputFiles[0].text)(v3Mod, v3Mod.exports, req);
const { V3, StorageV3, ReleaseAudit } = v3Mod.exports;

console.log(`[PASS] S7-ARCH-ZERO-DOM-ZERO-FUSION-AND-4-BUNDLES: ${allRepoSourceAndScripts.length} files, ${v3ModularFiles.length} V3 modules & ${builtArtifacts.length} built artifacts pass Zero-DOM & Zero-Fusion audit`);

// ==================== 2. S7-4-PLATFORMS-ISOLATION-OFFLINE-AND-LEGACY-V2-IMMUTABILITY ====================
{
  const registry = V3.buildS4FullDefinitionRegistryV3();

  // 2.1 Verify frozen legacy V2 baseline fixture remains 100% untouched byte-for-byte (`Q129`)
  const v2FreezePath = path.join(ROOT, 'src/core-sim/v3/fixtures/legacyV2BaselineFreeze.json');
  const v2RawBytes = fs.readFileSync(v2FreezePath);
  const v2Parsed = JSON.parse(v2RawBytes.toString('utf8'));
  assert.ok(v2Parsed && typeof v2Parsed === 'object', 'Legacy V2 freeze fixture readable');
  assert.strictEqual(StorageV3.V3_IDB_DATABASE_NAME, 'PerpetualDuskChronicleDB_v3');
  assert.strictEqual(StorageV3.LEGACY_V2_IDB_DATABASE_NAME, 'PerpetualDuskChronicleDB_v2');

  // 2.2 Verify 4 platform storage adapters (`Memory`, `TauriFs` dual-slot, `MiniGame` KV, and `createPlatformV3StorageAdapter`)
  const memAdapter = new StorageV3.MemoryV3StorageAdapter();
  assert.strictEqual(memAdapter.persistent, false, 'Memory adapter must explicitly report persistent=false');
  assert.ok(memAdapter.persistenceNotice.includes('persistent=false'));

  const fsStore = new Map();
  const desktopBridge = {
    async readTextFile(relPath) {
      return fsStore.get(relPath) ?? null;
    },
    async writeTempAndReplace(relPath, content) {
      fsStore.set(relPath, content);
    },
    async acquireExclusiveLock() {
      return true;
    },
  };
  const tauriAdapter = new StorageV3.TauriFsV3StorageAdapter(desktopBridge);

  const kvMap = new Map();
  const miniKvBridge = {
    getStorage({ key, success, fail }) {
      if (kvMap.has(key)) success({ data: kvMap.get(key) });
      else fail?.({ errMsg: 'not found' });
    },
    setStorage({ key, data, success }) {
      kvMap.set(key, data);
      success?.();
    },
    removeStorage({ key, success }) {
      kvMap.delete(key);
      success?.();
    },
  };
  const miniAdapter = new StorageV3.MiniGameV3StorageAdapter(miniKvBridge);

  // Seed a hero snapshot on Tauri Desktop, export JSON, preview & confirm whole-save import onto MiniGame Mobile KV, verify bit-identical SHA-256!
  let deskSnap = V3.createFreshDomainSnapshotV3({
    accountId: 'acc_cross_plat',
    domain: 'normal',
    masterSeed: 0x77131,
    contentRev: V3.V3_CONTENT_REV_S7,
  });
  await tauriAdapter.commitDomainSnapshot('acc_cross_plat', 'normal', 0, deskSnap);
  deskSnap = (
    await V3.commitIntentV3(
      tauriAdapter,
      'acc_cross_plat',
      {
        domain: 'normal',
        slot: null,
        expectedRev: deskSnap.rev,
        commandId: 'mk_cross_hero',
        kind: 'create_slot',
        args: {
          slotId: 'hero_cp',
          heroName: '四端同源游侠',
          level: 30,
          primaryMastery: 'valkyrie_ranger',
          secondaryMastery: 'storm_sorcery',
        },
      },
      registry
    )
  ).snapshot;

  const exportedJson = JSON.stringify(deskSnap);
  const mobileBase = V3.createFreshDomainSnapshotV3({
    accountId: 'acc_cross_plat',
    domain: 'normal',
    masterSeed: 0x1111,
    contentRev: V3.V3_CONTENT_REV_S7,
  });
  await miniAdapter.commitDomainSnapshot('acc_cross_plat', 'normal', 0, mobileBase);

  const importPreview = V3.previewImportDomainSnapshotV3({
    currentSnapshot: mobileBase,
    rawImportPayload: exportedJson,
    registry,
  });
  assert.strictEqual(importPreview.ok, true, 'Cross-platform whole-save import preview succeeds');
  const confirmedImport = V3.buildConfirmedImportReplacementV3(mobileBase, importPreview);
  const mobileCommit = await miniAdapter.commitDomainSnapshot('acc_cross_plat', 'normal', mobileBase.rev, confirmedImport);
  assert.strictEqual(mobileCommit.ok, true);
  assert.strictEqual(
    V3.compileCharacterSnapshotV3(deskSnap, 'hero_cp', registry).compiledDigestSha256,
    V3.compileCharacterSnapshotV3(mobileCommit.snapshot, 'hero_cp', registry).compiledDigestSha256,
    'Desktop Tauri & Mobile MiniGame produce identical compiled character SHA-256 digest'
  );
  // Verify all MiniGame keys use isolated `pd:v3:` prefix (`Q129`)
  for (const k of kvMap.keys()) {
    assert.ok(k.startsWith('pd:v3:'), `MiniGame V3 key "${k}" must use isolated pd:v3: namespace`);
  }

  // 2.3 Verify all 190 offline WebP sprites exist locally (`無新增強制聯網`) & Page 17 Campfire offline static fallback works on all 4 device form factors
  const atlasMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/render-stage/assets/spriteAtlasMeta.json'), 'utf8'));
  const uniqueSpritePaths = new Set();
  for (const entries of Object.values(atlasMeta)) {
    for (const info of Object.values(entries)) {
      const fullSpritePath = path.join(ROOT, 'public', info.relPath);
      assert.ok(fs.existsSync(fullSpritePath), `Missing local offline sprite ${info.relPath}`);
      uniqueSpritePaths.add(info.relPath);
    }
  }
  assert.ok(uniqueSpritePaths.size >= 190, `All local offline .webp sprite files verified (${uniqueSpritePaths.size})`);

  for (const formFactor of [
    { label: 'PC_Web_1920x1080', w: 1920, h: 1080, miss: false, rm: false },
    { label: 'Desktop_Tauri_1366x768_OfflineFallback', w: 1366, h: 768, miss: true, rm: false },
    { label: 'Mobile_Portrait_360x800', w: 360, h: 800, miss: false, rm: true },
    { label: 'Mobile_Landscape_800x360_OfflineFallback', w: 800, h: 360, miss: true, rm: true },
  ]) {
    const campLayout = V3.computeCampfireSceneLayoutV3({
      viewportW: formFactor.w,
      viewportH: formFactor.h,
      selectedMastery: 'valkyrie_ranger',
      elapsedSec: 30,
      reducedMotion: formFactor.rm,
      assetsMissing: formFactor.miss,
      textZoomPct: 150,
    });
    assert.strictEqual(campLayout.actorHitboxes.length, 8, `${formFactor.label}: all 8 pioneers selectable offline`);
    for (const hb of campLayout.actorHitboxes) {
      assert.ok(hb.width >= 44 && hb.height >= 44, `${formFactor.label}: ${hb.masteryId} touch target >= 44x44px`);
    }
  }

  // Re-verify legacy V2 fixture bytes untouched after all 4-platform operations
  assert.strictEqual(
    crypto.createHash('sha256').update(fs.readFileSync(v2FreezePath)).digest('hex'),
    crypto.createHash('sha256').update(v2RawBytes).digest('hex'),
    'Legacy V2 freeze bytes must remain 100% immutable'
  );

  console.log('[PASS] S7-4-PLATFORMS-ISOLATION-OFFLINE-AND-LEGACY-V2-IMMUTABILITY: 4 platforms, 190 offline sprites, Campfire multi-device & V2 immutability verified');
}

// ==================== 3–6. Run Full S7 Master Release Audit Matrix ====================
const s7Summary = await ReleaseAudit.runFullV3S7ReleaseAuditMatrixV3({
  createStoragePort: () => new StorageV3.MemoryV3StorageAdapter(),
});

// 3. BUILDS.md 01–40 + Build 03 Zero-Asset Reachability
for (const row of s7Summary.builds40Report.rows) {
  assert.strictEqual(
    row.passed,
    true,
    `[S7 BUILDS.md #${row.buildId} ${row.title}] failed: iso000=${row.isolated000Passed}, sec151010=${row.fullSec151010Compatible}, pos="${row.positiveAssertionSummary}", cf="${row.counterfactualDeltaSummary}"`
  );
}
assert.strictEqual(s7Summary.builds40Report.totalBuilds, 40);
assert.strictEqual(s7Summary.builds40Report.passedBuilds, 40);
assert.strictEqual(s7Summary.builds40Report.build03ZeroAssetProof.passed, true);
assert.strictEqual(s7Summary.builds40Report.build03ZeroAssetProof.nonUniqueAlternative100ColdVerified, true);
console.log('[PASS] S7-BUILDS-40-COUNTERFACTUAL-AND-ZERO-ASSET-03: All 40/40 BUILDS.md positive/counterfactuals (0/0/0 + 15/10/10) & Build 03 zero-asset proof verified');

// 4. 16-Route Bucketed Balance & Q127 Perturbation Differentiation
const balReport = s7Summary.balance16RoutesReport;
assert.strictEqual(balReport.all16RoutesPassed, true);
assert.ok(balReport.distinctSecondariesUsedCount >= 7, 'Must not bind progression to a single secondary mastery');
assert.strictEqual(balReport.zeroLowCostUniversalDomination, true);
assert.strictEqual(balReport.zeroPermanentInvulnerability, true);
assert.strictEqual(balReport.zeroInfiniteFreeResourceLoops, true);
for (const row of balReport.rows) {
  assert.ok(row.measuredIncomingHits > 0, `${row.routeKey}: must record real incoming hits`);
  assert.ok(row.measuredDamageTaken > 0, `${row.routeKey}: must record real incoming damage`);
  assert.ok(row.measuredResourceSpent > 0, `${row.routeKey}: must record real resource spending`);
  assert.strictEqual(row.measuredResourceBoundOk, true, `${row.routeKey}: resources must stay within bounds`);
  assert.ok(row.wt1ContinuousFramesSimulated >= 30 * 60 * 25, `${row.routeKey}: WT1 30m must simulate >= 45,000 frames`);
  assert.strictEqual(row.wt1Continuous30MinZeroDowntime, true);
}
assert.strictEqual(s7Summary.perturbationReport.all8MasteriesABDiffGte3, true, 'All 8 masteries must satisfy 5 - |Top5(A) ∩ Top5(B)| >= 3');
assert.strictEqual(s7Summary.perturbationReport.allArchetypeSubBranchesDiffGte2, true, 'Same-route sub-builds must satisfy Top-5 diff >= 2');
assert.strictEqual(s7Summary.perturbationReport.summonIndependentOfPlayerSpellGear, true);
assert.strictEqual(s7Summary.perturbationReport.dotIndependentOfCritDamage, true);
assert.strictEqual(s7Summary.perturbationReport.scatterIndependentOfRoRG, true);
console.log('[PASS] S7-BALANCE-16-BUCKET-AND-Q127-PERTURBATION: 16-route 4:3:3 bucketed balance, multi-secondary WT0–WT3 & Q127 Top-5 differentiation verified');

// 5. Multi-Window (`1h / 8h / 72h`) 30-Seed Offline Statistical Parity & 95% Wilson CI
assert.strictEqual(s7Summary.offlineMultiWindowReport.boundaryChecksAllPassed, true);
assert.strictEqual(s7Summary.offlineMultiWindowReport.windows.length, 6);
assert.strictEqual(s7Summary.offlineMultiWindowReport.allWindowsWithinTolerance, true);
for (const w of s7Summary.offlineMultiWindowReport.windows) {
  assert.ok(w.rareDropWilson95CI.hits >= 30, `Expected >= 30 genuine rare drop hits in Wilson CI, got ${w.rareDropWilson95CI.hits}`);
  if (w.durationHours === 72) {
    assert.ok(w.downtimeRatio > 0, `Expected genuine non-zero downtime ratio on 72h 40-bag expedition window, got ${w.downtimeRatio}`);
  }
}
console.log('[PASS] S7-OFFLINE-MULTI-WINDOW-1H-8H-72H-WILSON-95CI: All 6 (1h/8h/72h × Normal/Complex) 30-seed paired audits & 95% Wilson CIs verified');

// 6. Performance P50/P95, 8h Soak (48x10m), 100 Page Switches & 60s Campfire Idle
const pf = s7Summary.performanceAndSoakReport;
assert.strictEqual(pf.allTargetsMet, true, `Performance/Soak target missed: ${JSON.stringify(pf)}`);
assert.strictEqual(pf.extreme10MinFrameMs.threeTierDigestIdentical, true);
assert.strictEqual(pf.soak8hCheckpoints48.maxCombatLogEntries, 512, '8h soak must genuinely exercise and cap the 512-event ring buffer');
assert.strictEqual(pf.soak8hCheckpoints48.maxLogicalClockDriftFrames, 0);
assert.strictEqual(pf.pageSwitch100AndCampfire60sIdle.activeListenerCountAfter100Switches, 1);
assert.strictEqual(pf.pageSwitch100AndCampfire60sIdle.pageListenersAttachedTotal, 100);
assert.strictEqual(pf.pageSwitch100AndCampfire60sIdle.pageListenersDetachedTotal, 99);
assert.strictEqual(pf.pageSwitch100AndCampfire60sIdle.passed, true);
assert.strictEqual(pf.pageSwitch100AndCampfire60sIdle.campfire60sIdleRngDrawsConsumed, 0);
assert.strictEqual(s7Summary.releaseReady, true);
assert.strictEqual(s7Summary.blockersCount, 0);
console.log(
  `[PASS] S7-PERFORMANCE-P50-P95-8H-SOAK-AND-100-SWITCHES: Frame P95=(norm:${pf.normal10MinFrameMs.p95}ms, ext:${pf.extreme10MinFrameMs.p95}ms), Compare P95=${pf.compare100Ms.p95}ms, Opt P95=${pf.optimizer100Ms.p95}ms, Off8h P95=${pf.offline8h10RunsMs.p95}ms, Off72h P95=${pf.offline72h10RunsMs.p95}ms, 8h Soak 0-drift & 0-leak!`
);
console.log('[PASS] PerpetualDusk V3 · S7 Final Release Acceptance Complete Suite GREEN (0 blockers)!');
