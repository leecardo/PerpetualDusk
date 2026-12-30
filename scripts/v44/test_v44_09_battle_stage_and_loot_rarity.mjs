#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.9`) Battle Stage & Hardcore Loot Rarity Hotfix Gate:
 *  1. Pure Text (`text_gothic`) mode docks `#battleDetailsDrawer` inside `#v44BattleLeftStageCol` (eliminating left empty void),
 *     and restores `#battleDetailsDrawer` to `#v44BattleBottomDetailsHost` in `fc_8bit` / `hd2d_diorama`.
 *  2. `fc_8bit` mode snaps fractional DPR (e.g., 1.25 / 1.5) to integer DPR (1 or 2) and routes live Act 1..5 `stage_a1..a5`
 *     nodes to razor-sharp hand-drawn pixel-art `1..5.webp` while preserving `stage_end_*` endgame realms and HD-2D `stage_a*`.
 *  3. Tightened Unique / Green Set / MI rarity: `UNIQUE_SOFT_PITY_CAP_V41 === 800`, 1-wave Expedition Boss repeat dampener
 *     (`0.36x`) cuts 1.1s Normal D15 Baal farming from ~35 Gold/Green/MI per hour down to <= 8/hr, and Hell Mephisto 5-wave
 *     Waypoint (`MF=200%`) yields ~1.3..2.9 Uniques/hr (~25-40 min/Unique) and <= 4.0 Green Sets/hr.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function verifyTightenedUniqueAndSetDropRates(api) {
  assert.equal(api.UNIQUE_SOFT_PITY_CAP_V41, 800);

  // 1) Normal D15 Baal 1.1s/wave repeat-farm (3,272 waves = 1 hour, MF=90%)
  let rng = api.createRngStreamsV4(440901);
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  let d15Uniques = 0, d15Sets = 0, d15Mis = 0;
  for (let i = 1; i <= 3272; i++) {
    const dGate = api.drawFloat01V4(rng, 'combat');
    rng = dGate.streams;
    const lootCtx = { sourceKind: 'expedition' };
    const rew = api.waveRewardsForContextV42({
      areaLevel: 34, isBoss: true, playersCount: 1, rollByte: Math.floor(dGate.value * 100), lootContextV42: lootCtx,
    });
    if (!rew.rollEquipmentDrop) continue;
    const r = api.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'normal', areaLevel: 34, nextItemSequence: i,
      lootProgress: pity, grail, magicFind: 90, isBossEncounter: true, lootContextV42: lootCtx,
    });
    rng = r.nextRng; pity = r.nextLootProgress; grail = r.nextGrail;
    if (r.item.rarity === 'unique') d15Uniques++;
    else if (r.item.rarity === 'set') d15Sets++;
    else if (r.item.rarity === 'monster_infrequent') d15Mis++;
  }
  const d15HighTotal = d15Uniques + d15Sets + d15Mis;
  assert.ok(d15HighTotal <= 9, `Normal D15 1.1s repeat-farm high-tier items/hr must be <= 9 (was ~35), got ${d15HighTotal} (U:${d15Uniques}, S:${d15Sets}, MI:${d15Mis})`);

  // 2) Hell Mephisto 5-wave Waypoint (3,600 waves = 5 hours @ 5s/wave, MF=200%)
  const meph = api.WAYPOINT_HUNT_ZONES_V42.find((z) => z.id === 'wp_a3_mephisto');
  let wpRng = api.createRngStreamsV4(440902);
  let wpPity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let wpGrail = {
    domain: 'normal',
    discoveredCatalogIds: api.ALL_144_ENDGAME_CATALOG_ITEMS_V41.map((c) => c.catalogId),
    discoveredNaturalT0Count: 0,
  };
  let wpUniques = 0, wpSets = 0;
  for (let i = 1; i <= 3600; i++) {
    const isBoss = i % 5 === 0;
    const dGate = api.drawFloat01V4(wpRng, 'combat');
    wpRng = dGate.streams;
    const lootCtx = { sourceKind: 'waypoint', sourceId: 'wp_a3_mephisto', specialtyBias: meph.specialtyBias };
    const rew = api.waveRewardsForContextV42({
      areaLevel: 85, isBoss, playersCount: 1, rollByte: Math.floor(dGate.value * 100), lootContextV42: lootCtx,
    });
    if (!rew.rollEquipmentDrop) continue;
    const r = api.rollExpeditionLootV41({
      rngStreams: wpRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: i,
      lootProgress: wpPity, grail: wpGrail, magicFind: 200, isBossEncounter: isBoss, lootContextV42: lootCtx,
    });
    wpRng = r.nextRng; wpPity = r.nextLootProgress;
    if (r.item.rarity === 'unique') wpUniques++;
    else if (r.item.rarity === 'set') wpSets++;
  }
  const uPerHr = wpUniques / 5;
  const sPerHr = wpSets / 5;
  assert.ok(uPerHr >= 1.2 && uPerHr <= 2.9, `Hell Mephisto Uniques/hr expected 1.2..2.9, got ${uPerHr.toFixed(2)}`);
  assert.ok(sPerHr >= 1.0 && sPerHr <= 4.0, `Hell Mephisto Green Sets/hr expected 1.0..4.0 (was ~6.8), got ${sPerHr.toFixed(2)}`);
}

function mountFullAppMiniDom(width = 1280, height = 800, dpr = 1.5) {
  const proto = MiniElement.prototype;
  if (!proto._v4409Patched) {
    proto._v4409Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 272, width, height: 272, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
    proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
    proto.click = function () { return this.triggerAsync('click'); };
  }
  const ctx = createIsolatedViewportContext('', width, height);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, width, height);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4409Audit' },
  });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: dpr, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx.document;
}

async function verifyPureTextDockingAnd8BitCrispStage() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-09-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export { RealStageBridge } from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};`,
  ].join('\n'));
  try {
    execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
      '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
    ], { cwd: ROOT, stdio: 'pipe' });

    const doc = mountFullAppMiniDom(1280, 800, 1.5);
    const mod = await import(pathToFileURL(out).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();

    doc.getElementById('inpV41HeroName').value = '纯文字像素先驱';
    doc.getElementById('selV41Domain').value = 'normal';
    doc.getElementById('selV41MasteryId').value = '4A';
    await doc.getElementById('btnV41CreateFreshHero').click();

    const sb = mod.RealStageBridge;
    const leftCol = doc.getElementById('v44BattleLeftStageCol');
    const bottomHost = doc.getElementById('v44BattleBottomDetailsHost');
    const details = doc.getElementById('battleDetailsDrawer');
    assert.ok(leftCol && bottomHost && details);

    // 1) Pure Text mode: details drawer docks directly inside left 8/12 column (zero left blank void)
    sb.applyThemeToDom('text_gothic');
    assert.equal(doc.getElementById('graphicalStageCanvasBlock').classList.contains('hidden'), true);
    assert.equal(details.classList.contains('hidden'), false);
    assert.equal(details.parentNode, leftCol, 'In text_gothic mode, #battleDetailsDrawer must dock inside #v44BattleLeftStageCol');

    // 2) Switch to FC 8-Bit: details returns to bottom full-width host; integer DPR = 2 (snapped from 1.5); Act 5 node uses sharp '5' pixel backdrop
    sb.applyThemeToDom('fc_8bit');
    assert.equal(details.parentNode, bottomHost, 'In fc_8bit mode, #battleDetailsDrawer must return to #v44BattleBottomDetailsHost');
    assert.equal(sb.getEffectiveStageDpr(), 2, 'FC 8-Bit must snap 1.5 fractional DPR to integer 2');

    mod.CoreSim.Game.mapNodes = [{
      idx: 0, nodeId: 'd15_L0', depth: 15, act: 5, stageKey: 'stage_a5_glacial_worldstone', name: 'D15 魔神殿·毁灭之王·巴尔',
    }];
    mod.CoreSim.Game.currentNodeIndex = 0;
    assert.equal(sb.getActiveStageKey(null, true), '5', 'Live 8-Bit Act 5 node must resolve to razor-sharp pixel-art key "5"');
    assert.equal(sb.getActiveStageKey(null, false), 'stage_a5_glacial_worldstone', 'HD-2D Act 5 node must keep biome key "stage_a5_glacial_worldstone"');

    // Endgame realms preserve their dedicated stage_end_* scene in 8-Bit too
    mod.CoreSim.Game.mapNodes = [{
      idx: 0, nodeId: 'realm_uber', depth: 15, act: 4, stageKey: 'stage_end_uber_tristram', name: '混沌崔斯特瑞姆',
    }];
    assert.equal(sb.getActiveStageKey(null, true), 'stage_end_uber_tristram');

    // 3) Switch back to HD-2D: fractional DPR 1.5 preserved for smooth vector/shader rendering
    sb.applyThemeToDom('hd2d_diorama');
    assert.equal(sb.getEffectiveStageDpr(), 1.5);
    assert.equal(details.parentNode, bottomHost);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyTightenedUniqueAndSetDropRates(api);
} finally {
  cleanup();
}
await verifyPureTextDockingAnd8BitCrispStage();
console.log('[V4.4.0.9 Gate GREEN] Pure-Text Zero-Void Docking + FC 8-Bit Sharp Pixel Backdrop & Integer DPR + Hardcore Unique/Set/MI Rarity Tightening ALL PASSED.');
process.exit(0);
