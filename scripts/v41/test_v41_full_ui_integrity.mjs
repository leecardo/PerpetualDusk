#!/usr/bin/env node
import { verifyPlaytestFixesMasteriesAssassinOrbsDpsAndWarriorRouteC } from './verify_v41_playtest_fixes.mjs';
import { verifyLargeStashProgressiveUiAndCapacity } from './verify_equipment_storage_ui.mjs';
/**
 * PerpetualDusk V4.1 · Full-App Single-Source Browser Runtime & UI Functional Integrity Gate (P0 + P1)
 * (`npm run test:v41-ui-integrity`)
 *
 * Boots the real 4-layer browser composition root (`src/main.ts` + `bootPerpetualDuskBrowserApp()`)
 * at both Desktop (1280x800) and Mobile (390x844) viewports and verifies:
 *  1. Zero transitional bottom `<details>` drawers & unified Campfire/Top HUD V4.1 archive entry
 *  2. Multi-Slot V4.1 Character Roster + Same-Domain Shared Stash & 144 Grail inheritance (`normal` vs `expert` isolated)
 *  3. Single-Source Main Inventory (8-Bit Paper Doll + 10 Hero slots + 3 Merc slots + 1-Click Container Sort + Loot Filter Auto-Salvage + Shared Stash + 3x3 Relic Satchel + 90-Base Vendor -> Altar jump)
 *  4. Single-Source Main Horadric Altar (`W01..W10` Ten-Craft quote/commit + 36-Runeword live recipe matcher + Atlas embed)
 *  5. Single-Source Live Battle Stage + Offline 2h Simulation crediting real V4.1 drops/currencies
 *  6. Character Sheet all 4 subtabs, stat/skill/doctrine -> `V41LiveSession` sync, humanized Chinese combat breakdown (zero raw `B(0)/R(1)/Runnable` or debug buttons), and full 8-class sweep
 *  7. Single-Source V4.1 8-Chapter Horadric Codex (`#view-codex`) + global search (`#inpInGameCodexSearch`) with zero legacy pre-V4.1 text
 *  8. Zero uncaught exceptions, zero console.error, zero duplicate DOM IDs, and zero `undefined`/`NaN`/`[object Object]` leaks
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from './m4_mini_dom_harness.mjs';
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
  proto.hasChildNodes = function () { return this.children.length > 0 || Boolean(this._text); };
  proto.replaceChildren = function (...children) {
    if (children.length === 1 && children[0]?.miniFragmentHtml !== undefined) {
      this.innerHTML = children[0].miniFragmentHtml;
      return;
    }
    this.textContent = '';
    for (const child of children) this.appendChild(child);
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
  // Mini DOM has no DOMParser. Model fragment insertion only; R14 tests real sanitization in Chromium.
  const stubPurify = path.join(tmpDir, 'stub_purify.mjs');
  fs.writeFileSync(stubPurify, 'export default { sanitize: miniFragmentHtml => ({ miniFragmentHtml }) };\n');
  const entryTs = path.join(tmpDir, 'full_app_entry.ts');
  const outMjs = path.join(tmpDir, 'full_app_bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as InventoryUi from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainInventoryController.ts'))};`,
      `export * as SmartWear from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts'))};`,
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
      `--alias:dompurify=${stubPurify}`,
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

  installMiniDomParserV42(ctx, width, height);
  const kv = new Map();
  globalThis.localStorage = {
    getItem: (k) => (kv.has(k) ? kv.get(k) : null),
    setItem: (k, v) => kv.set(k, String(v)),
    removeItem: (k) => kv.delete(k),
    clear: () => kv.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V41Integrity' } });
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

async function verifyCampfireMultiSlotAndSharedStashInheritance(mod, doc, width) {
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  assert.deepEqual(doc.duplicateIds ?? [], []);
  for (const retiredId of ['v41InventoryWorkspacePanel', 'v41WorkshopConsolePanel', 'v41GrailLedgerPanel', 'btnV41ClaimStarterKit', 'btnV41EquipNextBagItem']) {
    assert.equal(doc.getElementById(retiredId), null, `Retired element #${retiredId} must not exist`);
  }
  assert.equal(doc.getElementById('btnCampfireOpenArchiveManage').classList.contains('hidden'), true);
  assert.equal(doc.getElementById('btnOpenArchiveModal').classList.contains('hidden'), true);
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), true);
  mod.UiShell.SanctuaryBuildAndCodex.drawCampfireSceneFrame?.(1000);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:boot`);

  // Create Hero #1 via 4-step Campfire Wizard -> claim starter -> deposit 1 item into Shared Stash!
  await doc.getElementById('btnCampfireConfirmStep1Primary').click();
  await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
  doc.getElementById('inpCampfireHeroName').value = '篝火向导先驱';
  await doc.getElementById('btnCampfireConfirmStep3Name').click();
  await doc.getElementById('btnStartPureZeroLegacyLv1').click();
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().slotId, 'v41_normal_slot_1');

  const s1 = globalThis.PerpetualDuskV41.session;
  await s1.commitIntent({ kind: 'claim_starter_provision', expectedRev: s1.getSession().rev });
  const sharedBootsUid = s1.getSession().inventory[2].itemUid;
  await s1.commitIntent({ kind: 'deposit_stash_v41', expectedRev: s1.getSession().rev, itemUids: [sharedBootsUid] });
  assert.equal(s1.getSession().stash.length, 1);

  // Create Hero #2 in same `normal` domain -> gets distinct V4.1 slot AND inherits Shared Stash!
  await doc.getElementById('btnOpenCampfireHall').click();
  await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '移动先驱4C' : '桌面先驱4C';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '4C';
  await doc.getElementById('btnV41CreateFreshHero').click();

  const s2 = globalThis.PerpetualDuskV41.session.getSession();
  assert.notEqual(s2.slotId, 'v41_normal_slot_1', '2nd normal character must have its own dedicated V4.1 slotId');
  assert.equal(s2.inventory.length, 0, '2nd character starts with fresh personal bag');
  assert.equal(s2.stash.some((x) => x.itemUid === sharedBootsUid), true, '2nd character in same domain must inherit Shared Stash!');
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);
  assert.equal(doc.getElementById('v41CampfireAndArchivePanel').classList.contains('hidden'), true);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:v41-multi-slot-created`);
}

async function verifySingleSourceMainInventorySortFilterWorkshopAndGrail(mod, doc, width) {
  const navContainer = width <= 390 ? doc.getElementById('bottomTacticalDock') : doc.getElementById('mainTabNav');
  const attrName = width <= 390 ? 'data-dock-tab' : 'data-tab';
  for (const tab of ['inventory', 'workshop', 'character', 'grail', 'codex', 'battle']) {
    const btn = navContainer.querySelector(`[${attrName}="${tab}"]`);
    assert.ok(btn, `Missing nav button [${attrName}="${tab}"] at ${width}px`);
    await btn.click();
    assert.equal(mod.CoreSim.Game.activeTab, tab);
    assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:tab-${tab}`);
  }

  // 1) Main Inventory: claim starter -> vendor buy -> 1-click container sort -> auto-equip onto Paper Doll -> jump to Altar
  await navContainer.querySelector(`[${attrName}="inventory"]`).click();
  await doc.getElementById('btnV41InvClaimStarter').click();
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="currencies"]').click();
  await doc.getElementById('btnV41BuyVendorBase').click();
  await doc.getElementById('btnShowBagTab').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.length, 4);

  // Exercise 1-click container sort (#btnOpenInvSortMenu)
  const revBeforeSort = globalThis.PerpetualDuskV41.session.getSession().rev;
  await doc.getElementById('btnOpenInvSortMenu').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().rev, revBeforeSort + 1, '1-click sort must commit sort_container_v41');

  // Exercise P2 Mobile <1024px Paper-Doll Drawer toggle
  await doc.getElementById('btnOpenMobEquipPane').click();
  assert.equal(doc.getElementById('view-inventory').getAttribute('data-mob-equip-mode'), '1');
  await doc.getElementById('btnCloseMobEquipPane').click();
  assert.equal(doc.getElementById('view-inventory').getAttribute('data-mob-equip-mode'), null);

  // Exercise P2 Composite Hunt Modal + Active Conditions Bar + Reset
  await doc.getElementById('btnOpenInvHuntSheet').click();
  assert.equal(doc.getElementById('invHuntSheetModal').classList.contains('hidden'), false);
  await doc.getElementById('invHuntModalBody').querySelector('[data-v41-hunt-val="2"]').click();
  assert.equal(doc.getElementById('invHuntCountBadge').textContent, '1');
  await doc.getElementById('btnApplyCloseInvHunt').click();
  assert.equal(doc.getElementById('invHuntSheetModal').classList.contains('hidden'), true);
  assert.equal(doc.getElementById('invActiveConditionsBar').classList.contains('hidden'), false);
  await doc.getElementById('btnV41ResetAllInvFilters').click();
  assert.equal(doc.getElementById('invActiveConditionsBar').classList.contains('hidden'), true);

  // Exercise P2 View Mode Switcher (detail <-> gallery) & Batch Menu + Multi-Select Bar
  await doc.getElementById('btnOpenInvViewMenu').click();
  await doc.getElementById('invContextModalBody').querySelector('[data-v41-pick-view="detail"]').click();
  assert.ok(doc.getElementById('btnOpenInvViewMenu').textContent.includes('详单'));
  await doc.getElementById('btnOpenInvViewMenu').click();
  await doc.getElementById('invContextModalBody').querySelector('[data-v41-pick-view="gallery"]').click();

  await doc.getElementById('btnToggleInvMultiSelect').click();
  assert.equal(doc.getElementById('invMultiSelectBar').classList.contains('hidden'), false);
  await doc.getElementById('btnV41MultiSelectAllVisible').click();
  await doc.getElementById('btnV41MultiClearSelection').click();
  await doc.getElementById('btnToggleInvMultiSelect').click();
  assert.equal(doc.getElementById('invMultiSelectBar').classList.contains('hidden'), true);

  await doc.getElementById('btnOpenInvBatchMenu').click();
  assert.equal(doc.getElementById('invContextActionModal').classList.contains('hidden'), false);
  await doc.getElementById('btnCloseInvContextModal').click();

  // Exercise P2 Materials Reserve-Aware Bulk Rune Combine
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.getElementById('btnBulkCombineRunes').click();
  await doc.getElementById('btnShowBagTab').click();
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:p2-inventory-overlays`);

  await doc.getElementById('btnAutoEquipBag').click();
  assert.equal(globalThis.PerpetualDuskV41.session.getCompiledLoadout().heroWear.activeSlots.length, 3);
  assert.ok(mod.CoreSim.Game.equipped.weapon && mod.CoreSim.Game.equipped.armor && mod.CoreSim.Game.equipped.boots);

  const focusWsBtn = doc.getElementById('inventoryItemsGrid').querySelector('[data-v41-focus-ws]');
  await focusWsBtn.click();
  assert.equal(mod.CoreSim.Game.activeTab, 'workshop');

  // 2) Main Horadric Altar: sweep all left-nav pages + preview quote
  await doc.getElementById('btnV41WsPreviewQuote').click();
  for (const wt of ['runeword', 'cube_socket', 'fp', 'caster_craft', 'relic_creation', 'corrupt', 'gamble', 'pandemonium', 'atlas_embed', 'runeword']) {
    await doc.getElementById(`wsNavBtn_${wt}`)?.click();
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:workshop-${wt}`);
  }

  // 3) Main 144 Holy Grail
  await navContainer.querySelector(`[${attrName}="grail"]`).click();
  assert.ok(doc.getElementById('grailProgressBadge').textContent.includes('/ 187'));
  await doc.getElementById('grailCollectionGrid').querySelector('[data-grail-card-open]').click();
  assert.equal(doc.getElementById('grailPinnedDetailPanel').classList.contains('hidden'), false);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:grail-pinned`);
}

async function verifyStageLootFilterOffline2hHumanizedCharAndV41Codex(mod, doc, width) {
  // 1) Loot Filter Auto-Salvage + Live Battle Stage + Offline 2h Simulation
  mod.CoreSim.Game.filter.salvageWhite = true;
  mod.CoreSim.Game.filter.salvageMagic = true;
  mod.UiShell.switchMainTab('battle');
  const goldBefore = globalThis.PerpetualDuskV41.session.getSession().wallet.gold;
  for (let i = 0; i < 160; i++) mod.CoreSim.stepSingleTick();
  await new Promise((r) => setTimeout(r, 10));
  const goldAfterStage = globalThis.PerpetualDuskV41.session.getSession().wallet.gold;
  assert.ok(goldAfterStage > goldBefore, 'Stage wave clears must credit V4.1 wallet gold');

  // Trigger Top HUD Offline 2h Simulation (#btnOfflineSim) -> must settle offline rewards into V41LiveSession!
  await doc.getElementById('btnOfflineSim').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(
    globalThis.PerpetualDuskV41.session.getSession().wallet.gold > goldAfterStage,
    'Offline 2h simulation must settle gold/drops directly into V41LiveSession!',
  );

  for (const spd of [1, 2, 5, 1]) {
    mod.CoreSim.Game.speedMult = spd;
    for (let f = 1; f <= 4; f++) mod.RealStageBridge.renderLoop(1000 + spd * 300 + f * 16.67);
  }
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:stage-and-offline`);

  // 2) Character Sheet: Lv.45 alloc + doctrine switch -> V41LiveSession sync + ZERO raw B(0)/R(1)/Runnable strings!
  mod.UiShell.HoradricDevInspector.setSandboxHeroLevel(45);
  mod.UiShell.switchMainTab('character');
  for (const sub of ['overview', 'skills', 'details', 'tactics']) {
    await doc.querySelector(`[data-char-subtab="${sub}"]`)?.click();
    mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:char-${sub}`);
  }
  const telemetryHtml = doc.getElementById('v4BuildTelemetryRoot').textContent;
  for (const forbiddenJargon of ['B(0)', 'R(1)', 'R(2)', 'R(3)', 'Runnable', 'Blocked']) {
    assert.equal(telemetryHtml.includes(forbiddenJargon), false, `Character details leaked raw developer jargon: ${forbiddenJargon}`);
  }
  await doc.querySelector('[data-alloc-attr="str"]')?.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(globalThis.PerpetualDuskV41.session.getSession().build.level >= 2);

  // 3) Single-Source V4.1 8-Chapter Horadric Codex + Global Search (#inpInGameCodexSearch)
  mod.UiShell.switchMainTab('codex');
  for (const ch of ['walkthrough', 'build_master_guide', 'runewords', 'class_sets', 'mechanics', 'masteries', 'breakpoints', 'proprietary_systems']) {
    const chBtn = doc.querySelector(`[data-codex-tab="${ch}"]`);
    assert.ok(chBtn, `Missing Codex chapter button [data-codex-tab="${ch}"]`);
    await chBtn.click();
    const codexText = doc.getElementById('codexContentContainer').textContent;
    assert.equal(codexText.includes('397 件'), false, `Codex chapter ${ch} leaked legacy 397-item text`);
    assert.equal(codexText.includes('10×4'), false, `Codex chapter ${ch} leaked legacy 10x4 charm text`);
    assertZeroDomAndCanvasLeaks(doc.body, `${width}:v41-codex-${ch}`);
  }
  await doc.querySelector('[data-codex-tab="runewords"]').click();
  assert.ok(doc.getElementById('codexContentContainer').textContent.includes('36'));
  mod.UiShell.SanctuaryBuildAndCodex.codexQuery = 'W09';
  mod.UiShell.SanctuaryBuildAndCodex.renderCodexView(true);
  assert.ok(doc.getElementById('codexContentContainer').textContent.includes('W09'));
  mod.UiShell.SanctuaryBuildAndCodex.codexQuery = '';

  const codexMasOpts = doc.getElementById('selV41CodexMastery').options.map((o) => o.textContent.trim());
  assert.equal(codexMasOpts.some((t) => /^[1-8][ABC]$/.test(t)), false);

  await doc.getElementById('btnHudOpenV41Panel').click();
  await doc.getElementById('btnV41ExportArchiveCode').click();
  assert.ok(doc.getElementById('txtV41ArchiveCode').value.startsWith('PD-CHRONICLE-V41-'));
  await doc.getElementById('btnV41CloseArchiveOverlay').click();
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:p1-final`);
}


async function verifyAllocationArchive(core) {
  const cr = globalThis.ChronicleRuntime;
  const sl = cr.createNewCharacterSlot('存档验证', 'softcore', 'primal_druid', 'storm_sorcery');
  sl.level = 99;
  sl.difficulty = 'hell';
  core.switchDoctrine('C');
  core.smartAllocateCurrentCombo();
  const pools = core.getPointPools(sl);
  assert.equal(pools.spentPrimary, 65);
  assert.equal(pools.spentSecondary, 35);
  assert.equal(sl.charBuild.doctrine, 'C');
  const before = JSON.stringify([sl.charBuild, sl.charBuildV2.priRanks]);
  core.allocateSkill('pri', 1, 1);
  assert.equal(JSON.stringify([sl.charBuild, sl.charBuildV2.priRanks]), before);
  const archive = cr.exportArchiveString();
  core.executeAkaraRespec();
  assert.equal(core.getPointPools(sl).spentSkill, 0);
  const adapter = cr.getStorageAdapter();
  const save = adapter.saveRollingBuffer;
  try {
    adapter.saveRollingBuffer = async () => false;
    assert.equal(await cr.importArchiveString(archive), false);
    assert.equal(core.getPointPools(cr.getActiveSlot()).spentSkill, 0);
  } finally { adapter.saveRollingBuffer = save; }
  assert.equal(await cr.importArchiveString(archive), true);
  const loaded = cr.getActiveSlot();
  assert.equal(JSON.stringify([loaded.charBuild, loaded.charBuildV2.priRanks]), before);
  loaded.charBuild.vit = 495;
  const old = structuredClone(loaded.charBuild);
  core.ensureBuild(loaded);
  const review = cr.exportArchiveString();
  assert.equal(await cr.importArchiveString(review), true);
  const pending = cr.getActiveSlot();
  assert.deepEqual(pending.allocationReview.original, JSON.parse(JSON.stringify(old)));
  core.executeAkaraRespec();
  assert.equal(pending.charBuild.respecTokens, old.respecTokens);
  assert.equal(await cr.importArchiveString(cr.exportArchiveString()), true);
  assert.deepEqual(cr.getActiveSlot().allocationHistory[0].original, JSON.parse(JSON.stringify(old)));
  assert.equal(core.getPointPools(cr.getActiveSlot()).unspentStat, 490);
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
    await verifyCampfireMultiSlotAndSharedStashInheritance(mod, ctx.document, width);
    await verifySingleSourceMainInventorySortFilterWorkshopAndGrail(mod, ctx.document, width);
    await verifyStageLootFilterOffline2hHumanizedCharAndV41Codex(mod, ctx.document, width);
    await verifyPlaytestFixesMasteriesAssassinOrbsDpsAndWarriorRouteC(mod, ctx.document, width, assertZeroDomAndCanvasLeaks);
    await verifyLargeStashProgressiveUiAndCapacity(mod, ctx.document, width);
    await verifyAllocationArchive(mod.CoreSim.BuildSynergyCore);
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
    p1ExperienceConvergence: true,
    multiSlotSharedStashInherited: true,
    v41EightChapterCodexVerified: true,
    humanizedCombatTelemetry: true,
    p2AdvancedInventoryAndCeremoniesVerified: true,
    v4PlaytestFourIssuesVerified: true,
    domAndCanvasTextLeaks: 0,
    status: 'ALL_GREEN',
  }, null, 2));
}

main().catch((err) => {
  console.error('[V4.1 Full UI Integrity Gate FAILED]', err);
  process.exit(1);
});
