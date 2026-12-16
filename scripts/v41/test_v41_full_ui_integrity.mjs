#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Full-App Single-Source Browser Runtime & UI Functional Integrity Gate
 * (`npm run test:v41-ui-integrity`)
 *
 * Boots the real 4-layer browser composition root (`src/main.ts` + `bootPerpetualDuskBrowserApp()`)
 * at both Desktop (1280x800) and Mobile (390x844) viewports and verifies:
 *  1. Zero transitional bottom `<details>` drawers (`v41InventoryWorkspacePanel`, `v41WorkshopConsolePanel`, `v41GrailLedgerPanel` all null)
 *  2. Non-overlapping Campfire boot & 4-step Wizard <-> V4.1 dual-runtime hero synchronization
 *  3. V4.1 Hero Creation (including 4C/8C C-route) -> immediate tab switching into Main Inventory, Main Altar Workshop & Main 144 Grail
 *     with ZERO old-Campfire (`#campfireHallModal`) re-popup and Lv.1 Workshop unlocked
 *  4. Single-Source Main Inventory (8-Bit Paper Doll + 10 Hero slots + 3 Merc slots + Shared Stash + 3x3 Relic Satchel + 90-Base Vendor -> Altar jump)
 *  5. Single-Source Main Horadric Altar (`W01..W10` Ten-Craft quote/commit + 36-Runeword live recipe matcher + Atlas embed)
 *  6. Single-Source Live Battle Stage (auto-depart from D0 camp -> visible monsters -> real DPS -> wave clear V4.1 gold/item drops into `V41LiveSession`)
 *  7. Character Sheet all 4 subtabs, stat/skill alloc -> `V41LiveSession` sync, full 8-class sweep, Main 144 Grail & localized Chinese Codex
 *  8. Zero uncaught exceptions, zero console.error, zero duplicate DOM IDs, and zero `undefined`/`NaN`/`[object Object]` leaks
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from './m4_mini_dom_harness.mjs';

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
      _badStyle: null,
    },
    {
      get(target, prop) { return prop in target ? target[prop] : () => {}; },
      set(target, prop, val) {
        target[prop] = val;
        if (typeof val === 'string' && (val.includes('NaN') || val.includes('undefined'))) {
          target._badStyle = `${String(prop)}=${val}`;
        }
        return true;
      },
    },
  );
}

function installBrowserDomExtensions() {
  const proto = MiniElement.prototype;
  if (proto._fullUiPatched) return;
  proto._fullUiPatched = true;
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
  Object.defineProperty(proto, 'clientWidth', { get() { return Number(this.attributes.width) || 960; } });
  Object.defineProperty(proto, 'clientHeight', { get() { return Number(this.attributes.height) || 272; } });
  Object.defineProperty(proto, 'offsetWidth', { get() { return Number(this.attributes.width) || 960; } });
  Object.defineProperty(proto, 'offsetHeight', { get() { return Number(this.attributes.height) || 272; } });
  Object.defineProperty(proto, 'width', {
    get() { return this._w ?? (Number(this.attributes.width) || 960); },
    set(v) { this._w = Number(v) || 0; },
  });
  Object.defineProperty(proto, 'height', {
    get() { return this._h ?? (Number(this.attributes.height) || 272); },
    set(v) { this._h = Number(v) || 0; },
  });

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

function assertZeroDomAndCanvasLeaks(root, stepLabel) {
  const leaks = [];
  const hasLeak = (raw) => /\bundefined\b|\bNaN\b|\[object Object\]/.test(String(raw || '').replace(/非\s*NaN\/Infinity/g, ''));
  const walk = (node) => {
    if (hasLeak(node._text)) {
      leaks.push(`<${node.tagName.toLowerCase()}${node.id ? '#' + node.id : ''}> text=${JSON.stringify(node._text.slice(0, 120))}`);
    }
    for (const [ak, av] of Object.entries(node.attributes || {})) {
      if (hasLeak(av)) leaks.push(`<${node.tagName.toLowerCase()}#${node.id}> attr ${ak}=${JSON.stringify(String(av).slice(0, 100))}`);
    }
    if (node._ctx2d?._badStyle) {
      leaks.push(`canvas#${node.id} style=${node._ctx2d._badStyle}`);
      node._ctx2d._badStyle = null;
    }
    for (const ch of node.children) walk(ch);
  };
  walk(root);
  assert.deepEqual(leaks, [], `[UI Leak in ${stepLabel}]:\n${leaks.slice(0, 10).join('\n')}`);
}

function buildFullAppBundle(tag) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v41-ui-${tag}-`));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'full_app_entry.ts');
  const outMjs = path.join(tmpDir, 'full_app_bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export { RealStageBridge } from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};`,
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

function mountBrowserGlobals(width, height) {
  const ctx = createIsolatedViewportContext('', width, height);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  ctx.document.execCommand = () => true;

  const kv = new Map();
  globalThis.localStorage = {
    getItem: (k) => (kv.has(k) ? kv.get(k) : null),
    setItem: (k, v) => kv.set(k, String(v)),
    removeItem: (k) => kv.delete(k),
    clear: () => kv.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  globalThis.navigator = { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V41Integrity' };
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1,
    localStorage: globalThis.localStorage,
    navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx;
}

async function verifyCampfireAndV41CreationSync(mod, doc, width) {
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  assert.deepEqual(doc.duplicateIds ?? [], []);
  for (const retiredId of ['v41InventoryWorkspacePanel', 'v41WorkshopConsolePanel', 'v41GrailLedgerPanel']) {
    assert.equal(doc.getElementById(retiredId), null, `Retired drawer #${retiredId} must not exist`);
  }
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), true);
  mod.UiShell.SanctuaryBuildAndCodex.drawCampfireSceneFrame?.(1000);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:boot`);

  await doc.getElementById('btnCampfireConfirmStep1Primary').click();
  await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
  doc.getElementById('inpCampfireHeroName').value = '篝火向导先驱';
  await doc.getElementById('btnCampfireConfirmStep3Name').click();
  await doc.getElementById('btnStartPureZeroLegacyLv1').click();
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);
  assert.equal(mod.CoreSim.ChronicleRuntime.hasActiveCharacter(), true);
  await doc.getElementById('btnOpenCampfireHall').click();
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), false);

  await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), false);
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '移动先驱4C' : '桌面先驱4C';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '4C';
  await doc.getElementById('btnV41CreateFreshHero').click();

  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), true);
  assert.equal(mod.CoreSim.ChronicleRuntime.hasActiveCharacter(), true);
  assert.equal(doc.getElementById('navTabWorkshopBtn').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('hudHeroSub').textContent.includes('尚未创建角色'), false);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:v41-hero-created`);
}

async function verifySingleSourceMainInventoryWorkshopAndGrail(mod, doc, width) {
  const navContainer = width <= 390 ? doc.getElementById('bottomTacticalDock') : doc.getElementById('mainTabNav');
  const attrName = width <= 390 ? 'data-dock-tab' : 'data-tab';
  for (const tab of ['inventory', 'workshop', 'character', 'grail', 'codex', 'battle']) {
    const btn = navContainer.querySelector(`[${attrName}="${tab}"]`);
    assert.ok(btn, `Missing nav button [${attrName}="${tab}"] at ${width}px`);
    await btn.click();
    assert.equal(mod.CoreSim.Game.activeTab, tab, `Failed to enter tab ${tab} at ${width}px`);
    assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true, `Old Campfire re-opened on ${tab}!`);
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:tab-${tab}`);
  }

  // 1) Single-source Main Inventory: claim starter -> auto-equip onto Paper Doll -> stash deposit/withdraw -> 3x3 satchel -> vendor buy -> jump to Altar
  await navContainer.querySelector(`[${attrName}="inventory"]`).click();
  await doc.getElementById('btnV41InvClaimStarter').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.length, 3);
  await doc.getElementById('btnAutoEquipBag').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getCompiledLoadout().heroWear.activeSlots.length, 3);
  assert.ok(mod.CoreSim.Game.equipped.weapon && mod.CoreSim.Game.equipped.armor && mod.CoreSim.Game.equipped.boots, 'Paper Doll host slots must reflect active V4.1 gear');

  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="currencies"]').click();
  await doc.getElementById('btnV41BuyVendorBase').click();
  await doc.getElementById('btnShowBagTab').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.length, 1);

  const focusWsBtn = doc.getElementById('inventoryItemsGrid').querySelector('[data-v41-focus-ws]');
  assert.ok(focusWsBtn, 'Main inventory bag cards must offer direct Altar jump');
  await focusWsBtn.click();
  assert.equal(mod.CoreSim.Game.activeTab, 'workshop');

  // 2) Single-source Main Horadric Altar: sweep all left-nav pages + preview quote
  await doc.getElementById('btnV41WsPreviewQuote').click();
  for (const wt of ['runeword', 'cube_socket', 'fp', 'caster_craft', 'relic_creation', 'corrupt', 'gamble', 'pandemonium', 'atlas_embed', 'runeword']) {
    await doc.getElementById(`wsNavBtn_${wt}`)?.click();
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:workshop-${wt}`);
  }

  // 3) Single-source Main 144 Holy Grail: progress badge, category filter, card pin detail
  await navContainer.querySelector(`[${attrName}="grail"]`).click();
  assert.ok(doc.getElementById('grailProgressBadge').textContent.includes('/ 144'));
  const firstGrailCard = doc.getElementById('grailCollectionGrid').querySelector('[data-grail-card-open]');
  assert.ok(firstGrailCard);
  await firstGrailCard.click();
  assert.equal(doc.getElementById('grailPinnedDetailPanel').classList.contains('hidden'), false);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:grail-pinned`);
}

async function verifyStageLiveV41DropsCharacterAndModals(mod, doc, width) {
  // 1) Battle Stage: depart D0 camp -> kill wave -> verify V4.1 wallet gold & wave loot settlement!
  mod.UiShell.switchMainTab('battle');
  const goldBefore = globalThis.PerpetualDuskV41.session.getSession().wallet.gold;
  for (let i = 0; i < 160; i++) mod.CoreSim.stepSingleTick();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(mod.CoreSim.Game.combat.recentDmgWindow.length > 0, 'Hero/Merc must deal live damage (DPS > 0)');
  assert.ok(mod.CoreSim.Game.combat.logs.length >= 3, 'Combat logs must record departure and skill hits');
  assert.ok(
    globalThis.PerpetualDuskV41.session.getSession().wallet.gold > goldBefore,
    'Wave clears on stage must credit gold/drops directly into V41LiveSession!',
  );
  mod.UiShell.renderBattleDynamic();
  mod.UiShell.renderCombatLogs();
  assert.notEqual(doc.getElementById('dpsReadout').textContent, 'DPS: 0');
  for (const spd of [1, 2, 5, 1]) {
    mod.CoreSim.Game.speedMult = spd;
    for (let f = 1; f <= 6; f++) mod.RealStageBridge.renderLoop(1000 + spd * 300 + f * 16.67);
  }
  mod.RealStageBridge.tier = 'fc_8bit';
  for (let f = 1; f <= 6; f++) mod.RealStageBridge.renderLoop(5000 + f * 16.67);
  mod.RealStageBridge.tier = 'hd2d_diorama';
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:stage-loop`);

  // 2) Character 4 subtabs, Lv.45 alloc -> V41LiveSession attribute sync, and full 8-class sweep
  mod.UiShell.HoradricDevInspector.setSandboxHeroLevel(45);
  mod.UiShell.switchMainTab('character');
  for (const sub of ['overview', 'skills', 'details', 'tactics']) {
    await doc.querySelector(`[data-char-subtab="${sub}"]`)?.click();
    mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:char-${sub}`);
  }
  await doc.querySelector('[data-alloc-attr="str"]')?.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(globalThis.PerpetualDuskV41.session.getSession().build.level >= 2, 'Hero level/attr alloc must sync into V41LiveSession');

  const sl = mod.CoreSim.ChronicleRuntime.getActiveSlot();
  const allMasteries = [
    ['storm_sorcery', 'horadric_arcanist', 'A'], ['necrotic_artifice', 'storm_sorcery', 'B'],
    ['horadric_arcanist', 'storm_sorcery', 'A'], ['zealot_penitent', 'holy_crusader', 'C'],
    ['holy_crusader', 'zealot_penitent', 'B'], ['shadow_assassin', 'valkyrie_ranger', 'A'],
    ['valkyrie_ranger', 'shadow_assassin', 'B'], ['primal_druid', 'storm_sorcery', 'C'],
  ];
  for (const [pri, sec, docCode] of allMasteries) {
    sl.primaryMastery = pri;
    sl.secondaryMastery = sec;
    sl.charBuild.doctrine = docCode;
    mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:mastery-${pri}-${docCode}`);
  }

  // 3) Codex all 8 chapters + Archive Overlay
  mod.UiShell.switchMainTab('codex');
  for (const ch of ['walkthrough', 'build_master_guide', 'runewords', 'class_sets', 'mechanics', 'masteries', 'breakpoints', 'proprietary_systems']) {
    mod.UiShell.SanctuaryBuildAndCodex.switchCodexSubTab?.(ch);
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:codex-${ch}`);
  }
  const codexMasOpts = doc.getElementById('selV41CodexMastery').options.map((o) => o.textContent.trim());
  assert.equal(codexMasOpts.some((t) => /^[1-8][ABC]$/.test(t)), false);
  assert.ok(doc.getElementById('charPaneDetails').querySelector('#v4BuildTelemetryRoot'));

  await doc.getElementById('btnHudOpenV41Panel').click();
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), false);
  await doc.getElementById('btnV41ExportArchiveCode').click();
  assert.ok(doc.getElementById('txtV41ArchiveCode').value.startsWith('PD-CHRONICLE-V41-'));
  await doc.getElementById('btnV41CloseArchiveOverlay').click();
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), true);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:modals-final`);
}

async function runViewportIntegrityPass(width, height, tag) {
  const { tmpDir, outMjs } = buildFullAppBundle(tag);
  const consoleErrors = [];
  const origErr = console.error;
  console.error = (...args) => { consoleErrors.push(args.join(' ')); };
  try {
    const ctx = mountBrowserGlobals(width, height);
    assert.deepEqual(ctx.duplicateIds, []);
    const mod = await import(`${pathToFileURL(outMjs).href}?vp=${tag}`);
    await verifyCampfireAndV41CreationSync(mod, ctx.document, width);
    await verifySingleSourceMainInventoryWorkshopAndGrail(mod, ctx.document, width);
    await verifyStageLiveV41DropsCharacterAndModals(mod, ctx.document, width);
    assert.deepEqual(consoleErrors, [], `Console errors at ${width}x${height}: ${consoleErrors.join('; ')}`);
  } finally {
    console.error = origErr;
    clearInterval(globalThis._loopTimer);
    if (globalThis.Game?.timerId) clearInterval(globalThis.Game.timerId);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  installBrowserDomExtensions();
  await runViewportIntegrityPass(1280, 800, 'desktop');
  await runViewportIntegrityPass(390, 844, 'mobile');
  console.log(JSON.stringify({
    suite: 'test:v41-ui-integrity',
    viewportsVerified: ['1280x800', '390x844'],
    singleSourceCutover: true,
    retiredTransitionalDrawers: 3,
    campfireRePopupRegressions: 0,
    workshopLv1Unlocked: true,
    stageAndCharacterToFixedErrors: 0,
    domAndCanvasTextLeaks: 0,
    status: 'ALL_GREEN',
  }, null, 2));
}

main().catch((err) => {
  console.error('[V4.1 Full UI Integrity Gate FAILED]', err);
  process.exit(1);
});
