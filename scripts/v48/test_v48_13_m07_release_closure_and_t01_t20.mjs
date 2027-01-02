#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M07 (W10) Deterministic Release Closure & T01..T20 Traceability Gate 13
 * Verifies 4.9.1 five-source sync, 772 WebP disk sprite bytes, M00..M06 deliverables & T01..T20 zero-skip mapping.
 */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { BROWSER_SUITES, STATISTICAL_SUITES, resolveCoreSuites } from '../v43/run_gates_v43.mjs';
import { atlasStage } from './atlasStage.mjs';

const root = path.resolve(import.meta.dirname, '../..');

export const T01_TO_T20_TRACEABILITY_V48 = Object.freeze({
  T01: { wo: 'W03/W09', scripts: ['scripts/v48/test_v48_07_m03_triggers_and_defense.mjs', 'scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs', 'scripts/v48/verify_v48_m06_browser_stage_closure.mjs'], samples: '6C 1x/5x 100F + 0/1/2分身 + 6A切回' },
  T02: { wo: 'W04', scripts: ['scripts/v48/test_v48_07_m03_triggers_and_defense.mjs', 'scripts/v47/test_v47_08_combat_correctness.mjs'], samples: '9类TriggerV48 EX-01..12 + Lv10/80 + 增伤单调与免疫' },
  T03: { wo: 'W04', scripts: ['scripts/v48/test_v48_07_m03_triggers_and_defense.mjs', 'scripts/v43/test_v43_05_keystones_inheritances.mjs'], samples: '圣物等级边界 + 佣兵三态授权 + 驻场0.35/ICD>=15F' },
  T04: { wo: 'W05', scripts: ['scripts/v48/test_v48_08_m03_eval_and_mobility.mjs'], samples: 'moveSpeedPct 0/30/40/60%/99% 营地+机动+闪避三入口' },
  T05: { wo: 'W05/W07', scripts: ['scripts/v48/test_v48_08_m03_eval_and_mobility.mjs', 'scripts/v48/test_v48_10_m04_contrib_and_copy.mjs'], samples: 'BUG-05a..d 同源评估 + 双持/分身/变形 + 750F边界' },
  T06: { wo: 'W09', scripts: ['scripts/v48/test_v48_06_cadence_and_pop_v48.mjs', 'scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs', 'scripts/v48/verify_v48_m01_browser_stage.mjs'], samples: '6F近战/7F施法/2x9F连击 + 209/210/239/240ms + 5s<=5.5拍/s' },
  T07: { wo: 'W09', scripts: ['scripts/v48/test_v48_06_cadence_and_pop_v48.mjs', 'scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs', 'scripts/v47/test_v47_10_stage_hud.mjs'], samples: '六类分桶 + 200/240/300ms窗口 + 12/8与48/32上限' },
  T08: { wo: 'W02/W09', scripts: ['scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs', 'scripts/v48/verify_v48_m06_browser_stage_closure.mjs'], samples: '内核+浏览器双端 1,500F x 7变体 = 各10,500F逐帧零分歧' },
  T09: { wo: 'W09', scripts: ['scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs', 'scripts/v48/verify_v48_m06_browser_stage_closure.mjs', 'scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs'], samples: '55/110ms闪白<=1/3 + >=95ms音效 + 25F三模式预警' },
  T10: { wo: 'W01/W08', scripts: ['scripts/v41/benchmark_v41_balance_matrix.mjs', 'scripts/v48/test_v48_11_m05_balance_and_economy.mjs'], samples: '矩阵A 1,260场 + 矩阵B 756场 + 裸装百波 840场' },
  T11: { wo: 'W08', scripts: ['scripts/v46/test_v46_07_dual_balance_and_wt0_survival.mjs', 'scripts/v48/test_v48_11_m05_balance_and_economy.mjs'], samples: '405/405构筑卡 + 384x2x3配对<=22% + WT0 8,400场' },
  T12: { wo: 'W03/W07', scripts: ['scripts/v48/test_v48_01_atlas.mjs', 'scripts/v48/verify_v48_m02_browser_atlas_anchors.mjs', 'scripts/v48/verify_v48_m04_browser_w07_ui.mjs'], samples: 'Web三视口+Singlefile 772/772解码 + 足底0px + F1..F6' },
  T13: { wo: 'W06', scripts: ['scripts/v48/test_v48_09_m04_catalog_and_legacy.mjs', 'scripts/v45/test_v45_01_save_reopen.mjs'], samples: '24项scope_A/B改造 + V4.5..4.7双域旧档守恒' },
  T14: { wo: 'W04', scripts: ['scripts/v48/test_v48_07_m03_triggers_and_defense.mjs', 'scripts/v48/test_v48_05_m02_contracts.mjs'], samples: '§5.2多实例/同帧双钩子/无蓝拒付零耗骰/深度<=1' },
  T15: { wo: 'W01/W08', scripts: ['scripts/v48/test_v48_02_wave_trace.mjs', 'scripts/v48/test_v48_03_probe_replay.mjs', 'scripts/v48/test_v48_11_m05_balance_and_economy.mjs'], samples: '八类无动作主因守恒 + 3A-R/4A-L三子对照 + 探针零副作用' },
  T16: { wo: 'W01/W08', scripts: ['scripts/v48/test_v48_11_m05_balance_and_economy.mjs'], samples: '矩阵C 6档567场 + 4C Lv20 12->13单调改善' },
  T17: { wo: 'W09', scripts: ['scripts/v48/test_v48_06_cadence_and_pop_v48.mjs', 'scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs', 'scripts/v48/verify_v48_m06_browser_stage_closure.mjs'], samples: '变速/暂停/后台恢复/250ms长帧/切波/变形/死亡/30-120Hz' },
  T18: { wo: 'W09', scripts: ['scripts/v48/test_v48_04_m01_baseline_and_suites.mjs', 'scripts/v48/verify_v48_m06_browser_stage_closure.mjs'], samples: '6路线5x压力 + 10m耐久基线锚定 + 20轮进出/低动效/缺图排空' },
  T19: { wo: 'W05/W06/W08', scripts: ['scripts/v48/test_v48_09_m04_catalog_and_legacy.mjs', 'scripts/v48/test_v48_11_m05_balance_and_economy.mjs', 'scripts/v47/test_v47_09_offline_safety.mjs'], samples: '在线/离线波速不双折 + 单次换装复验 + 满仓续领与禁发门禁' },
  T20: { wo: 'W02/W04/W07/W09', scripts: ['scripts/v48/test_v48_07_m03_triggers_and_defense.mjs', 'scripts/v48/test_v48_10_m04_contrib_and_copy.mjs', 'scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs'], samples: '多目标过杀 + 多源同帧 + 治疗付血隔离 + 满槽省略 1e-6守恒' },
});

function loadReleaseVersionApi() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m07-'));
  const out = path.join(tmp, 'rel.cjs');
  buildSync({ platform: 'node', bundle: true, outfile: out, entryPoints: [path.join(root, 'src/releaseVersion.ts')] });
  try { return createRequire(import.meta.url)(out); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

function collectWebpFiles(dirAbs, out = []) {
  for (const ent of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, ent.name);
    if (ent.isDirectory()) collectWebpFiles(full, out);
    else if (ent.name.endsWith('.webp')) out.push(full);
  }
  return out;
}

function verifyFiveSource480AndPlannedDocs() {
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const tauri = JSON.parse(read('src-tauri/tauri.conf.json'));
  const vMeta = resolvePackageVersionMeta(root);
  const relApi = loadReleaseVersionApi();
  assert.equal(pkg.version, '4.9.1');
  assert.equal(lock.version, '4.9.1');
  assert.equal(lock.packages?.['']?.version, '4.9.1');
  assert.equal(tauri.version, '4.9.1');
  assert.equal(vMeta.rawVersion, '4.9.1');
  assert.equal(relApi.APP_VERSION_RAW, '4.9.1');
  assert.equal(relApi.APP_RELEASE_VERSION, 'v4.9.1');
  const cl = read('CHANGELOG.md');
  assert.ok(cl.includes('## [v4.9.1]') && cl.includes('## [v4.9.0]') && cl.includes('## [v4.8.9]') && cl.includes('## [v4.8.8]') && cl.includes('## [v4.7.0]') && cl.includes('## [v4.6.0]'));

  for (const rel of [
    'docs/v4.8/v48_roadmap_and_technical_spec.md', 'docs/v4.8/M00_BASELINE.md',
    'docs/v4.8/M01_V48_BASELINE.json', 'docs/v4.8/M01_COUNTEREXAMPLES.md',
    'docs/v4.8/M01_MATRIX_NOTES.md', 'docs/v4.8/M01_STAGE_PERF_BASELINE.json',
    'docs/v4.8/M01_STAGE_PERF_AND_SUITES.md', 'docs/v4.8/M01_SUITE_MIGRATION.json',
    'docs/v4.8/M02_CONTRACTS.md', 'docs/v4.8/V48_ASSET_MANIFEST_AND_ANCHORS.md',
    'docs/v4.8/V48_ASSET_STAGE_MANIFEST.json', 'docs/v4.8/V48_SPRITES_AND_ANCHORS_QA.png',
    'docs/v4.8/M05_W08_BALANCE_AND_ECONOMY.md', 'docs/v4.8/M06_W09_STAGE_CLOSURE.md',
  ]) {
    assert.equal(fs.existsSync(path.join(root, rel)), true, `Missing planned V4.8 deliverable: ${rel}`);
  }
}

function verify772SpritesAndT01ToT20Traceability() {
  const allWebp = collectWebpFiles(path.join(root, 'public/assets/sprites'));
  const totalBytes = allWebp.reduce((s, p) => s + fs.statSync(p).size, 0);
  assert.equal(allWebp.length, 772);
  assert.equal(allWebp.length, atlasStage.totalSprites);
  assert.equal(totalBytes, 3804050);
  assert.equal(totalBytes, atlasStage.totalBinaryBytes);
  const stageManifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/v4.8/V48_ASSET_STAGE_MANIFEST.json'), 'utf8'));
  assert.equal(stageManifest.sprites.length, 92);
  for (const sp of stageManifest.sprites) {
    const diskPath = path.join(root, 'public', sp.relPath);
    assert.equal(fs.existsSync(diskPath), true, `Missing V4.8 sprite ${sp.relPath}`);
    assert.equal(fs.statSync(diskPath).size, sp.bytes, `Byte mismatch on ${sp.relPath}`);
  }

  const registered = new Set([...resolveCoreSuites(), ...STATISTICAL_SUITES, ...BROWSER_SUITES.map(b => b.script)]);
  const core = resolveCoreSuites();
  assert.ok(core.includes('scripts/v48/test_v48_r11_kernel_endurance.mjs'));
  for (const name of ['r11_browser_perf_and_sprites', 'r12_browser_mobile_and_pages_ux', 'r14_browser_save_security_and_chunks', 'inventory_browser_scroll', 'slow_browser_sprites']) {
    const file = `scripts/v48/verify_v48_${name}.mjs`;
    assert.equal(BROWSER_SUITES.filter(b => b.script === file).length, 1, file);
    assert.ok(!core.includes(file), file);
  }
  const expectedIds = Array.from({ length: 20 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
  assert.deepEqual(Object.keys(T01_TO_T20_TRACEABILITY_V48), expectedIds);
  for (const tid of expectedIds) {
    const entry = T01_TO_T20_TRACEABILITY_V48[tid];
    assert.ok(entry.scripts.length >= 1 && entry.samples.length > 0, `Empty mapping for ${tid}`);
    for (const s of entry.scripts) {
      assert.equal(fs.existsSync(path.join(root, s)), true, `${tid} missing script ${s}`);
      assert.equal(registered.has(s), true, `${tid} script ${s} is not registered in active release gates`);
    }
  }
}

verifyFiveSource480AndPlannedDocs();
verify772SpritesAndT01ToT20Traceability();
console.log('[V4.8-M07 Gate 13 GREEN] v4.9.1 5-source sync, 772 WebP (3,804,050 B), M00..M06 artifacts & T01..T20 (20/20) active gate mapping verified.');
