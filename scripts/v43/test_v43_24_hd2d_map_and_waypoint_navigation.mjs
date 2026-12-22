#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.24) · HD-2D Battle Map Switching & Ancient Waypoint Direct Teleport Regression Gate
 * Reproduces and guards against:
 *  1. HD-2D Battle page map-switching controls (#roguelikeMapGrid .dag-branch-btn / .dag-skip-btn,
 *     #expeditionAutoGuideStrip [data-guide-act], #tacticalQuickDrawer [data-drawer-next]) failing to respond
 *     due to in-flight online wave settlements (`hasPendingOnlineWaveSettlementsV42()`) or 12-60Hz VSync
 *     `innerHTML` button teardown mid-click.
 *  2. Ancient Waypoint Direct Teleport (`古路点直传` -> `前往挂机` -> `确认前往挂机` `[data-wp-confirm-go]`)
 *     closing the confirm dialog while silently aborting `selectDirectWaypoint`, leaving the player on the
 *     current map, or failing to update `#narrativeChapterBadge`, `#deliriumMetricsHud`, and `stageKey`.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function createMock2dContext(canvas) {
  const grad = { addColorStop() { return this; } };
  return new Proxy(
    {
      canvas, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
      globalCompositeOperation: 'source-over', font: '12px sans-serif', textAlign: 'left',
      textBaseline: 'alphabetic', shadowColor: 'transparent', shadowBlur: 0, imageSmoothingEnabled: true,
      measureText: (txt) => ({ width: String(txt ?? '').length * 7 }),
      createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
      getImageData: (_x, _y, w, h) => ({
        data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1,
      }),
      putImageData() {},
    },
    { get(target, prop) { return prop in target ? target[prop] : () => {}; } },
  );
}

function installDomPatches() {
  const proto = MiniElement.prototype;
  if (proto._v4324Patched) return;
  proto._v4324Patched = true;
  proto.getContext = function (kind) {
    if (kind !== '2d') return null;
    if (!this._ctx2d) this._ctx2d = createMock2dContext(this);
    return this._ctx2d;
  };
  proto.getBoundingClientRect = function () {
    const w = this.width || 960;
    const h = this.height || 300;
    return { left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0 };
  };
  proto.removeAttribute = function (name) { delete this.attributes[name]; };
  proto.hasAttribute = function (name) { return name in this.attributes; };
  proto.replaceChildren = function (...children) {
    this.textContent = '';
    for (const ch of children) this.appendChild(ch);
  };
  proto.focus = function () {};
  proto.blur = function () {};
  proto.select = function () {};
  proto.scrollIntoView = function () {};
  proto.contains = function (other) {
    for (let cur = other; cur; cur = cur.parentNode) if (cur === this) return true;
    return false;
  };
  proto.removeChild = function (ch) {
    this.children = this.children.filter((c) => c !== ch);
    if (ch) ch.parentNode = null;
    return ch;
  };
  proto.click = function () { return this.triggerAsync('click'); };
  const origMatches = proto.matchesSelector;
  proto.matchesSelector = function (sel) {
    const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) return parts.some((p) => this.matchesSelector(p));
    const s = parts[0] || sel;
    if (s.startsWith('.')) return this.classList.contains(s.slice(1));
    if (s.includes('[') && !s.startsWith('[')) {
      const idx = s.indexOf('[');
      return this.tagName === s.slice(0, idx).toUpperCase() && origMatches.call(this, s.slice(idx));
    }
    return origMatches.call(this, s);
  };
  proto.matches = proto.matchesSelector;
}

function buildTestBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-24-hd2d-wp-'));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'entry.ts');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export { RealStageBridge } from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};`,
      `export { renderBattleDynamic } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/hudAndViewsController.ts'))};`,
      `export { patchInteractiveHtmlV43 } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/battleInteractiveDomGuardV43.ts'))};`,
      `export { hasPendingOnlineWaveSettlementsV42, bindOnlineWaveFlushSchedulerV43, flushCoalescedOnlineWavesNowV43 } from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts'))};`,
      `export { getWaypointByIdV42 } from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/waypointAndRealmCatalogV42.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outMjs}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function mountGlobals() {
  const ctx = createIsolatedViewportContext('', 1280, 800);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  ctx.document.execCommand = () => true;
  installMiniDomParserV42(ctx, 1280, 800);
  const kv = new Map();
  globalThis.localStorage = {
    getItem: (k) => (kv.has(k) ? kv.get(k) : null),
    setItem: (k, v) => kv.set(k, String(v)),
    removeItem: (k) => kv.delete(k),
    clear: () => kv.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4324Hd2dNavGate' },
  });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx.document;
}

function clearCurrentWaveInLiveCombat(mod) {
  const { CoreSim } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const c = CoreSim.Game.combat;
  assert.ok(Array.isArray(c.enemies) && c.enemies.length > 0, 'Expected spawned wave enemies');
  const prevWaveMeta = c.activeWaveV42;
  for (const e of c.enemies) e.hp = 1;
  for (const ve of cr.v4Session.getLiveWorld().enemies) ve.life = 1;
  for (let t = 0; t < 40 && c.activeWaveV42 === prevWaveMeta; t++) {
    c.hero.hp = c.hero.maxHp;
    c.hero.mana = c.hero.maxMana;
    CoreSim.stepSingleTick();
  }
  assert.notEqual(c.activeWaveV42, prevWaveMeta, 'Wave must clear and advance within 40 combat ticks');
}

async function verifyHd2dDagMapSwitchingUnderInFlightWaves(mod, doc) {
  const { CoreSim, RealStageBridge, renderBattleDynamic, patchInteractiveHtmlV43 } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const sl = cr.getActiveSlot();
  RealStageBridge.tier = 'hd2d_diorama';
  CoreSim.AutoCruiseCore.cruiseMode = 'manual';
  cr.renderExpeditionAndSlotsUI();
  renderBattleDynamic();

  assert.equal(sl.currentNodeId, 'd0_camp');
  assert.match(doc.getElementById('narrativeChapterBadge').textContent, /营地/);

  // 1. Test container-target click recovery on #expeditionAutoGuideStrip (simulating DOM replacement mid-click)
  const guideStrip = doc.getElementById('expeditionAutoGuideStrip');
  const stepD1Btn = guideStrip.querySelector('[data-guide-act="force_step_next"]');
  assert.ok(stepD1Btn, 'Expected [data-guide-act="force_step_next"] at D0 camp');
  await stepD1Btn.triggerAsync('mousedown');
  const snapshotGuideHtml = guideStrip.innerHTML;
  patchInteractiveHtmlV43(guideStrip, snapshotGuideHtml, true);
  // Dispatch click directly on container (browser behavior when child node was replaced between mousedown and mouseup)
  await guideStrip.triggerAsync('click');

  const d1Node = cr.getCurrentDagNode();
  assert.equal(d1Node.depth, 1, 'Recovered click on #expeditionAutoGuideStrip must advance from D0 to D1');
  assert.ok(CoreSim.Game.mapNodes[CoreSim.Game.currentNodeIndex]?.stageKey, 'Mapped Game.mapNodes must preserve stageKey for HD-2D');
  assert.match(doc.getElementById('narrativeChapterBadge').textContent, new RegExp(`D1\\s+${d1Node.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

  // 2. Hold coalesced/in-flight online wave settlement open while clearing D1 waves so D1 unlocks D2
  const heldFlushes = [];
  mod.bindOnlineWaveFlushSchedulerV43((flushNow) => {
    heldFlushes.push(flushNow);
    return () => {};
  });
  const minWaves = CoreSim.AutoCruiseCore.getCurrentNodeMinWaves(d1Node);
  for (let w = 0; w < minWaves; w++) clearCurrentWaveInLiveCombat(mod);
  assert.equal(d1Node.cleared, true, 'D1 must be marked cleared after minWaves');
  assert.equal(mod.hasPendingOnlineWaveSettlementsV42(), true, 'Online wave settlement must be actively pending');

  // 3. Verify idempotent DOM stability & pointerdown hold guard on #roguelikeMapGrid
  cr.renderExpeditionAndSlotsUI();
  const mapGrid = doc.getElementById('roguelikeMapGrid');
  const d2Id = d1Node.nextNodeIds[0];
  const branchBtnBefore = mapGrid.querySelector(`[data-dag-next="${d2Id}"]`);
  assert.ok(branchBtnBefore, 'Expected D2 .dag-branch-btn in #roguelikeMapGrid');
  cr.renderExpeditionAndSlotsUI();
  assert.equal(
    mapGrid.querySelector(`[data-dag-next="${d2Id}"]`),
    branchBtnBefore,
    'Idempotent renderExpeditionAndSlotsUI must preserve .dag-branch-btn DOM node identity',
  );

  await branchBtnBefore.triggerAsync('mousedown');
  for (let frame = 0; frame < 5; frame++) {
    renderBattleDynamic();
    cr.renderExpeditionAndSlotsUI();
  }
  assert.equal(
    mapGrid.querySelector(`[data-dag-next="${d2Id}"]`),
    branchBtnBefore,
    'Active pointer press must prevent background VSync renders from tearing down .dag-branch-btn',
  );

  // Click .dag-branch-btn WHILE `hasPendingOnlineWaveSettlementsV42() === true`!
  await branchBtnBefore.click();
  await branchBtnBefore.triggerAsync('mouseup');
  assert.equal(sl.currentNodeId, d2Id, 'Clicking .dag-branch-btn must advance to D2 even while wave settlement is in-flight');
  assert.equal(cr.getCurrentDagNode().depth, 2);
  assert.match(doc.getElementById('narrativeChapterBadge').textContent, /D2/);

  // Drain pending wave settlements and verify D2 navigation is never rolled back
  mod.flushCoalescedOnlineWavesNowV43();
  for (const fn of heldFlushes.splice(0)) fn();
  await CoreSim.waitForV41SettlementDrainV4();
  await cr.waitForPendingHostSaves();
  assert.equal(sl.currentNodeId, d2Id, 'Drained wave settlement must not revert live DAG navigation');
}

async function verifyWaypointDirectTeleportUnderInFlightWaves(mod, doc) {
  const { CoreSim, RealStageBridge, renderBattleDynamic, getWaypointByIdV42 } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const sl = cr.getActiveSlot();
  const hostAdapter = cr.getStorageAdapter();
  assert.ok(hostAdapter?.loadRollingBufferDetailed, 'Expected host storage adapter');

  // Unlock Act 1 & Act 2 waypoints on current difficulty and test unnormalized difficulty resilience
  sl.unlockedActsByDiff = { normal: [1, 2], nightmare: [1, 2], hell: [1, 2] };
  sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
  sl.level = 82;
  sl.seasonId = 'standard';
  delete sl.difficulty; // Force ensureSlotDifficultyFields normalization path ('hell')
  cr.renderExpeditionAndSlotsUI();

  // Pause V4.1 cross-store commit mid-flight to simulate real browser IndexedDB latency during wave clear!
  let releaseIdbBarrier;
  const idbBarrier = new Promise((resolve) => { releaseIdbBarrier = resolve; });
  const origLoadRolling = hostAdapter.loadRollingBufferDetailed.bind(hostAdapter);
  let barrierArmed = true;
  hostAdapter.loadRollingBufferDetailed = async (...args) => {
    if (barrierArmed) await idbBarrier;
    return origLoadRolling(...args);
  };

  mod.bindOnlineWaveFlushSchedulerV43(null); // Flush immediately into async cross-store storage barrier
  clearCurrentWaveInLiveCombat(mod);
  assert.equal(mod.hasPendingOnlineWaveSettlementsV42(), true, 'Cross-store wave commit must be in-flight');

  // Open Ancient Waypoint Direct Teleport preview from Expedition mode
  const wpTrackBtn = doc.getElementById('battleTrackModeBar').querySelector('[data-track-mode="waypoint"]');
  assert.ok(wpTrackBtn, 'Missing [data-track-mode="waypoint"] button');
  await wpTrackBtn.click();
  const wpPanel = doc.getElementById('waypointDirectPanel');
  assert.equal(wpPanel.classList.contains('hidden'), false, '#waypointDirectPanel must open on track click');
  assert.equal(sl.battleTrackMode, 'expedition', 'Browsing waypoints must keep expedition active until confirmed');

  // Switch to Act 2 -> select Arcane Sanctuary (wp_a2_arcane) -> Request Go -> Confirm Go
  await wpPanel.querySelector('[data-wp-act-tab="2"]').click();
  await wpPanel.querySelector('[data-wp-preview="wp_a2_arcane"]').click();
  const reqBtn = wpPanel.querySelector('[data-wp-request-go="wp_a2_arcane"]');
  assert.ok(reqBtn && !reqBtn.hasAttribute('disabled'), 'wp_a2_arcane request-go button must be enabled');
  await reqBtn.click();

  const confirmBtn = wpPanel.querySelector('[data-wp-confirm-go="wp_a2_arcane"]');
  assert.ok(confirmBtn && !confirmBtn.hasAttribute('disabled'), 'Confirm modal [data-wp-confirm-go] must render enabled');

  // Press down on Confirm button while background HD-2D ticks fire, then click!
  await confirmBtn.triggerAsync('mousedown');
  for (let i = 0; i < 4; i++) {
    renderBattleDynamic();
    cr.renderExpeditionAndSlotsUI();
  }
  assert.equal(
    wpPanel.querySelector('[data-wp-confirm-go="wp_a2_arcane"]'),
    confirmBtn,
    'Confirm button DOM node must survive background HD-2D renders while pressed',
  );
  await confirmBtn.click();
  await confirmBtn.triggerAsync('mouseup');

  const targetWp = getWaypointByIdV42('wp_a2_arcane');
  assert.equal(sl.battleTrackMode, 'waypoint', 'Confirming waypoint teleport must switch battleTrackMode to waypoint');
  assert.equal(sl.activeWaypointId, 'wp_a2_arcane', 'Confirming waypoint teleport must switch activeWaypointId to wp_a2_arcane');
  assert.equal(sl.waypointWaveNumber, 1);
  assert.equal(CoreSim.Game.mapNodes[0]?.nodeId, 'wp_a2_arcane');
  assert.equal(RealStageBridge.getActiveStageKey(), targetWp.stageKey, 'HD-2D stageKey must switch to target waypoint biome');
  assert.equal(CoreSim.Game.combat.activeWaveV42?.lootContextV42?.sourceKind, 'waypoint');
  assert.equal(CoreSim.Game.combat.activeDisplayV42?.stageKey, targetWp.stageKey);
  assert.equal(CoreSim.Game.combat.activeWaveV42?.nodeId, 'wp_a2_arcane');
  assert.match(doc.getElementById('narrativeChapterBadge').textContent, /古路点.*第2幕.*神秘避难所/);
  assert.match(doc.getElementById('deliriumMetricsHud').textContent, /古路点循环 第1\/5波/);
  assert.equal(wpPanel.querySelector('[data-wp-confirm-modal]'), null, 'Confirm modal must close after successful switch');

  // Release the in-flight IndexedDB wave barrier and verify waypoint state remains on wp_a2_arcane!
  barrierArmed = false;
  releaseIdbBarrier();
  await CoreSim.waitForV41SettlementDrainV4();
  await cr.waitForPendingHostSaves();
  hostAdapter.loadRollingBufferDetailed = origLoadRolling;

  assert.equal(sl.battleTrackMode, 'waypoint', 'Completed prior wave commit must NOT revert waypoint mode');
  assert.equal(sl.activeWaypointId, 'wp_a2_arcane', 'Completed prior wave commit must NOT revert activeWaypointId');
  assert.match(doc.getElementById('narrativeChapterBadge').textContent, /神秘避难所/);
}

async function main() {
  installDomPatches();
  const { tmpDir, outMjs } = buildTestBundle();
  try {
    const doc = mountGlobals();
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();

    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = '切图路点巡检先驱';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    await verifyHd2dDagMapSwitchingUnderInFlightWaves(mod, doc);
    await verifyWaypointDirectTeleportUnderInFlightWaves(mod, doc);
    console.log('[V4.3.0.24 HD-2D Map & Waypoint Direct Teleport Gate GREEN] All live-wave concurrency, DOM press-guard & stage sync assertions passed.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
process.exit(0);
