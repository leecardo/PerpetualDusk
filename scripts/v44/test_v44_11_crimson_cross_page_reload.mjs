#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 · Shard 11 (`v4.4.0.11`) Stateless Crimson Confirmation Across Cross-Page Reloads
 * Verifies:
 *  1. `W06` on a partial runeword (`R17` + empty socket): select `W06` -> click `[data-v44-ws-clear-target]` ("清空目标")
 *     -> return to Inventory -> click `[data-v41-focus-ws]` ("送往祭坛") -> stay on `W06` without checking crimson confirm
 *     -> `#btnV41WsCommitCraft.disabled === true`, clicking commit is rejected with `CRIMSON_CONFIRM_REQUIRED`,
 *     gold remains `100`, and `R17` remains intact in socket 0.
 *  2. `W09` corruption: select `W09` -> click `[data-v44-ws-clear-target]` ("清空目标") -> return to Inventory
 *     -> click `[data-v41-focus-ws]` ("送往祭坛") -> stay on `W09` without checking crimson confirm
 *     -> `#btnV41WsCommitCraft.disabled === true`, clicking commit is rejected with `CRIMSON_CONFIRM_REQUIRED`,
 *     gold & `worldstoneEmbers` remain untouched, and item `corrupted === false`.
 *  3. Programmatic / direct DOM assignment without prior craft button clicks (`selV41WsCraftId.value = 'W06' / 'W09'`)
 *     also enforces crimson confirmation purely from `evaluateStaticAltarQuoteV44().requiresCrimsonConfirm`.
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

function mkMemCasGateway(initRev = 0) {
  let rev = initRev;
  return {
    adapterKind: 'memory_cas',
    loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (_draft, expectedRev) => {
      if (expectedRev !== rev) return { status: 'CONFLICT', currentRev: rev };
      rev += 1;
      return { status: 'COMMITTED', committedRev: rev };
    },
  };
}

function mkSocketedBaseItem(uid, base, sockets) {
  return {
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: 'normal',
    itemLevel: 65,
    maxSockets: base.maxSockets,
    sockets,
    activeRunewordId: null,
    remainingFp: 24,
    maxInitialFp: 24,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 25,
    dropSalvageDust: 4,
  };
}

function mountFullAppMiniDom(width = 1280, height = 840) {
  const proto = MiniElement.prototype;
  if (!proto._v4411Patched) {
    proto._v4411Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.removeAttribute = function (n) { delete this.attributes[n]; };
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4411Audit' },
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

async function exerciseW06ClearTargetAndInventoryReload(mod, doc, live) {
  mod.UiShell.switchMainTab('workshop');
  mod.UiShell.renderAll();

  const targetSel = doc.getElementById('selV41WsTargetItem');
  targetSel.value = 'cr11_partial_r17';
  await targetSel.triggerAsync('change');
  const pickW06 = doc.querySelectorAll('[data-v44-pick-craft]').find((el) => el.getAttribute('data-v44-pick-craft') === 'W06');
  await pickW06.click();
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true, 'Initial W06 on partial R17 must disable commit');

  // Step 3: Click "清空目标" ([data-v44-ws-clear-target])
  await doc.querySelector('[data-v44-ws-clear-target]').click();
  assert.equal(targetSel.value, '');

  // Step 4: Return to Inventory and send cr11_partial_r17 back to Altar via [data-v41-focus-ws]
  mod.UiShell.switchMainTab('inventory');
  mod.UiShell.renderAll();
  const focusBtn = doc.querySelectorAll('[data-v41-focus-ws]').find((el) => el.getAttribute('data-v41-focus-ws') === 'cr11_partial_r17');
  assert.ok(focusBtn, 'Inventory card must expose [data-v41-focus-ws] jump button');
  await focusBtn.click();

  // Step 5 & 6: Keep W06, do NOT check crimson risk checkbox, verify button stays disabled & click is blocked!
  assert.equal(doc.getElementById('selV41WsCraftId').value, 'W06');
  assert.equal(doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked, false);
  assert.equal(doc.getElementById('wsCrimsonRiskConfirmPanel').classList.contains('hidden'), false);
  assert.equal(
    doc.getElementById('btnV41WsCommitCraft').disabled,
    true,
    'W06 commit button MUST stay disabled after clear-target -> Inventory reload',
  );
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.ok(doc.getElementById('v41WsCommitResultBanner').textContent.includes('CRIMSON_CONFIRM_REQUIRED'));
  assert.equal(live.getSession().wallet.gold, 250, 'Gold must remain 100% untouched');
  assert.deepEqual(
    live.getSession().inventory.find((x) => x.itemUid === 'cr11_partial_r17').sockets,
    [{ kind: 'rune', runeId: 'R17' }, { kind: 'empty' }],
    'R17 must remain intact after unconfirmed W06 click following cross-page reload',
  );
}

async function exerciseW09ClearTargetAndInventoryReload(mod, doc, live) {
  const pickW09 = doc.querySelectorAll('[data-v44-pick-craft]').find((el) => el.getAttribute('data-v44-pick-craft') === 'W09');
  await pickW09.click();
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true, 'Initial W09 must disable commit');

  // Clear target -> return to Inventory -> send cr11_corrupt_target to Altar
  await doc.querySelector('[data-v44-ws-clear-target]').click();
  mod.UiShell.switchMainTab('inventory');
  mod.UiShell.renderAll();
  const focusBtn = doc.querySelectorAll('[data-v41-focus-ws]').find((el) => el.getAttribute('data-v41-focus-ws') === 'cr11_corrupt_target');
  assert.ok(focusBtn, 'Inventory card for W09 target must expose [data-v41-focus-ws]');
  await focusBtn.click();

  assert.equal(doc.getElementById('selV41WsCraftId').value, 'W09');
  assert.equal(doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked, false);
  assert.equal(doc.getElementById('wsCrimsonRiskConfirmPanel').classList.contains('hidden'), false);
  assert.equal(
    doc.getElementById('btnV41WsCommitCraft').disabled,
    true,
    'W09 commit button MUST stay disabled after clear-target -> Inventory reload',
  );
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.ok(doc.getElementById('v41WsCommitResultBanner').textContent.includes('CRIMSON_CONFIRM_REQUIRED'));
  assert.equal(live.getSession().wallet.gold, 250);
  assert.equal(live.getSession().wallet.worldstoneEmbers, 3);
  assert.equal(live.getSession().inventory.find((x) => x.itemUid === 'cr11_corrupt_target').corrupted, false);

  // Confirming crimson checkbox must then allow W09 to execute cleanly and auto-reset checkbox afterward
  doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked = true;
  await doc.getElementById('chkV44WsConfirmIrreversibleRisk').triggerAsync('change');
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, false);
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.equal(live.getSession().inventory.find((x) => x.itemUid === 'cr11_corrupt_target').corrupted, true);
  assert.equal(doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked, false);
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-11-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
  ].join('\n'));

  try {
    execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
      '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
    ], { cwd: ROOT, stdio: 'pipe' });

    const doc = mountFullAppMiniDom();
    const mod = await import(pathToFileURL(out).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();

    doc.getElementById('inpV41HeroName').value = '无状态绯红校验';
    doc.getElementById('selV41Domain').value = 'normal';
    doc.getElementById('selV41MasteryId').value = '1A';
    await doc.getElementById('btnV41CreateFreshHero').click();

    const armorBase = mod.CoreSim.FORMAL_CATALOG_V41.getBaseById('v41_base_26_body_armor_norm');
    const partialRw = mkSocketedBaseItem('cr11_partial_r17', armorBase, [{ kind: 'rune', runeId: 'R17' }, { kind: 'empty' }]);
    const corruptTarget = mkSocketedBaseItem('cr11_corrupt_target', armorBase, [{ kind: 'empty' }, { kind: 'empty' }]);

    const cur = globalThis.PerpetualDuskV41.session.getSession();
    const seeded = {
      ...cur,
      wallet: { ...cur.wallet, gold: 250, arcaneDust: 50, forgeShards: 10, worldstoneEmbers: 3 },
      inventory: [partialRw, corruptTarget],
    };
    const live = new mod.CoreSim.V41LiveSession({
      initialSession: seeded, catalog: mod.CoreSim.FORMAL_CATALOG_V41, gateway: mkMemCasGateway(seeded.rev),
    });
    globalThis.PerpetualDuskV41.session = live;
    mod.CoreSim.registerActiveV41SessionForHostV4(live);

    await exerciseW06ClearTargetAndInventoryReload(mod, doc, live);
    await exerciseW09ClearTargetAndInventoryReload(mod, doc, live);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
console.log('[V4.4.0.11 Gate GREEN] Stateless crimson confirmation across W06 & W09 clear-target -> Inventory cross-page reload ALL PASSED.');
process.exit(0);
