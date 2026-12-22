#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 5 Release Candidate (v4.3.0.12) Closure Gate (`V4.3-M12` & `V4.3-M13`)
 * Verifies:
 *  1. Four-source version metadata sync (`package.json`, `package-lock.json`, `src/releaseVersion.ts`, `src-tauri/tauri.conf.json`).
 *  2. `CHANGELOG.md` coverage (`v4.3.0.0` .. `v4.3.0.12`), canonical 8-class Chinese names & zero banned strings.
 *  3. Shared read-only static server (`startSharedReadOnlyDistServer`) `.ico` / `.webmanifest` / `200 OK` HTTP serving,
 *     `STATIC_DIST_ORIGIN` reuse in `cdp_browser_harness.mjs` & `cdp_browser_helper.mjs` (preserving temp-dir isolation),
 *     and `--browser-only` deduplication in P2/P3 browser wrappers.
 *  4. Honest Stage D degradation contract (`l4ReleaseReady === (skippedRequiresHostChromium.length === 0)`).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';
import { resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { ROOT_V43 } from './_auditHelpersV43.mjs';
import { BROWSER_SUITES, startSharedReadOnlyDistServer } from './run_gates_v43.mjs';

const read = (rel) => fs.readFileSync(path.join(ROOT_V43, rel), 'utf8');

function verifyFourSourceVersionAndChangelog() {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
  const vMeta = resolvePackageVersionMeta(ROOT_V43);

  assert.equal(vMeta.rawVersion, pkg.version, 'release_version_meta must match package.json#version');
  assert.equal(lock.version, pkg.version, 'package-lock.json#version must match package.json#version');
  assert.equal(lock.packages?.['']?.version, pkg.version, 'package-lock.json root package version must match');
  assert.equal(tauri.version, pkg.version, 'src-tauri/tauri.conf.json#version must match package.json#version');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-12-ver-'));
  try {
    buildSync({
      platform: 'node',
      bundle: true,
      format: 'cjs', alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(ROOT_V43, 'scripts/v41/stub_sprites.mjs') },
      outfile: path.join(tmp, 'ver.cjs'),
      stdin: {
        resolveDir: ROOT_V43,
        contents: `
          export { APP_VERSION_RAW, APP_RELEASE_VERSION } from './src/releaseVersion';
          export { CLASS_LABELS_ZH_V41 } from './src/ui-shell/controllers/v41ItemFormatterZh';
          export { V4_STATIC_REGISTRY_BUNDLE } from './src/core-sim/v4/masteries/registry';
        `,
      },
    });
    const mod = createRequire(import.meta.url)(path.join(tmp, 'ver.cjs'));
    assert.equal(mod.APP_VERSION_RAW, pkg.version, 'src/releaseVersion.ts fallback must match package.json#version');
    assert.equal(mod.APP_RELEASE_VERSION, `v${pkg.version}`);

    const expectedOrder = [
      ['c1_elementalist', '元素法师'],
      ['c2_necromancer', '死灵法师'],
      ['c3_astromancer', '星界术士'],
      ['c4_bloodsworn', '血誓战士'],
      ['c5_paladin', '圣辉骑士'],
      ['c6_assassin', '暮影刺客'],
      ['c7_ranger', '逐风游侠'],
      ['c8_druid', '荒野德鲁伊'],
    ];
    assert.deepEqual(
      mod.V4_STATIC_REGISTRY_BUNDLE.classes.map((c) => [c.classId, c.label]),
      expectedOrder,
    );
    for (const [cid, label] of expectedOrder) {
      assert.equal(mod.CLASS_LABELS_ZH_V41[cid], label);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const cl = read('CHANGELOG.md');
  for (let i = 0; i <= 16; i++) {
    assert.ok(cl.includes(`[v4.3.0.${i}]`), `CHANGELOG.md must document v4.3.0.${i}`);
  }
}

function verifyZeroBannedTitleAcrossSourceAndConfigs() {
  const banned = '\u5e87\u62a4\u6240\u7f16\u5e74\u53f2';
  const checkTargets = ['package.json', 'index.html', 'src-tauri/tauri.conf.json'];
  function collectFiles(dirRel) {
    const abs = path.join(ROOT_V43, dirRel);
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = `${dirRel}/${ent.name}`;
      if (ent.isDirectory()) collectFiles(rel);
      else if (/\.(ts|tsx|js|mjs|json|html|css)$/.test(ent.name)) checkTargets.push(rel);
    }
  }
  collectFiles('src');
  collectFiles('scripts/v43');
  for (const rel of checkTargets) {
    if (rel === 'scripts/v43/test_v43_12_release_candidate.mjs') continue;
    const txt = read(rel);
    assert.equal(txt.includes(banned), false, `${rel} must never contain legacy banned title`);
  }
}

async function verifySharedReadOnlyStaticServerAndHonestContract() {
  assert.ok(BROWSER_SUITES.length >= 9, 'Stage D BROWSER_SUITES must register all real-Chromium E2E suites');
  assert.ok(read('scripts/v42/test_v42_p2_waypoints_and_ecology.mjs').includes("'--browser-only'"));
  assert.ok(read('scripts/v42/test_v42_p3_targeted_loot.mjs').includes("'--browser-only'"));

  // Spin up startSharedReadOnlyDistServer on a temporary mock dist containing index.html, favicon.ico & manifest.webmanifest
  const mockDist = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-12-dist-'));
  const prevOrigin = process.env.STATIC_DIST_ORIGIN;
  try {
    fs.writeFileSync(path.join(mockDist, 'index.html'), '<!doctype html><title>永暮</title>', 'utf8');
    fs.copyFileSync(path.join(ROOT_V43, 'public/favicon.ico'), path.join(mockDist, 'favicon.ico'));
    fs.writeFileSync(path.join(mockDist, 'manifest.webmanifest'), '{"name":"永暮"}', 'utf8');

    const srv = await startSharedReadOnlyDistServer(mockDist);
    try {
      const rHtml = await fetch(`${srv.origin}/`);
      assert.equal(rHtml.status, 200);
      assert.ok((rHtml.headers.get('content-type') || '').includes('text/html'));

      const rIco = await fetch(`${srv.origin}/favicon.ico`);
      assert.equal(rIco.status, 200, '/favicon.ico must return 200 OK (zero 404)');
      assert.ok((rIco.headers.get('content-type') || '').includes('image/x-icon'));

      const rMan = await fetch(`${srv.origin}/manifest.webmanifest`);
      assert.equal(rMan.status, 200);
      assert.ok((rMan.headers.get('content-type') || '').includes('application/manifest+json'));

      const r404 = await fetch(`${srv.origin}/nonexistent-asset.webp`);
      assert.equal(r404.status, 404);

      // Verify STATIC_DIST_ORIGIN reuse on main dist vs isolation on custom temp dir
      process.env.STATIC_DIST_ORIGIN = srv.origin;
      const reusedStatic = await startStaticDistServer(path.join(ROOT_V43, 'dist'));
      assert.equal(reusedStatic.origin, srv.origin, 'Main dist/ must reuse STATIC_DIST_ORIGIN');
      await reusedStatic.close();

      const isolatedTemp = await startStaticDistServer(mockDist);
      assert.notEqual(isolatedTemp.origin, srv.origin, 'Non-main temp fixture dir must keep isolated HTTP server');
      await isolatedTemp.close();

      const reusedPreview = await startVitePreviewServer(ROOT_V43, 0);
      assert.equal(reusedPreview.url, `${srv.origin}/`, 'Main ROOT preview must reuse STATIC_DIST_ORIGIN');
      reusedPreview.close();
    } finally {
      await srv.close();
    }
  } finally {
    if (prevOrigin === undefined) delete process.env.STATIC_DIST_ORIGIN;
    else process.env.STATIC_DIST_ORIGIN = prevOrigin;
    fs.rmSync(mockDist, { recursive: true, force: true });
  }

  const gatesSrc = read('scripts/v43/run_gates_v43.mjs');
  assert.ok(
    gatesSrc.includes('l4ReleaseReady: skippedRequiresHostChromium.length === 0'),
    'Honest degradation contract must force l4ReleaseReady=false whenever any browser suite is skipped',
  );
}

async function main() {
  verifyFourSourceVersionAndChangelog();
  verifyZeroBannedTitleAcrossSourceAndConfigs();
  await verifySharedReadOnlyStaticServerAndHonestContract();
  console.log('[V4.3.0.12 Gate GREEN] V4.3-M12 & V4.3-M13 (4-Source Version Parity + Shared Static Server 0-404 + Honest Release Audit Contract) PASSED.');
}

main().catch((err) => {
  console.error('[V4.3.0.12 Gate FAILED]', err);
  process.exit(1);
});
