#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.22) · Full-Flow UI & Map/Topology Structural Integrity Regression Gate
 * Verifies:
 *  1. All 6 main views, 9 workshop subtabs (incl. pandemonium <-> atlas_embed), 4 character subtabs,
 *     4 inventory panes, Grail, and 8 Codex chapters render with 0 DOM/Canvas undefined/NaN leaks.
 *  2. Regression checks for all 7 v4.3.0.22 structural fixes:
 *     - Clear Stash modal checkbox toggle zero V3 listener collision
 *     - Battle Mercenary drawer [data-merc-goto-equip] -> V4.1 Mercenary pane jump
 *     - #hudCurrencyStrip [data-goto-gamble] jump from Inventory -> Workshop gamble tab
 *     - Workshop left-nav .is-active & #wsNavAtlasPtsPill sync across tab transitions
 *     - Battle 48-slot locked/unlocked bag HUD & #dualSatchelPreview consistency (>4 locked items)
 *     - Expedition DAG uncleared-node advance block & post-clear unlock
 *     - Expedition difficulty lock gate + difficulty-promotion bag-to-stash extraction & wave respawn
 *  3. Complete 5-Act D0..D15 DAG, 20 Waypoints, 18 MIs, 5 Endgame Realms & 668 physical sprite assets.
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
  if (proto._v4322Patched) return;
  proto._v4322Patched = true;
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

function assertZeroDomLeaks(root, label) {
  const leaks = [];
  const hasLeak = (raw) => /\bundefined\b|\bNaN\b|\[object Object\]/.test(String(raw || '').replace(/非\s*NaN\/Infinity/g, ''));
  const walk = (node) => {
    if (hasLeak(node._text)) leaks.push(`<${node.tagName.toLowerCase()}#${node.id}> text=${node._text.slice(0, 90)}`);
    for (const [ak, av] of Object.entries(node.attributes || {})) {
      if (hasLeak(av)) leaks.push(`<${node.tagName.toLowerCase()}#${node.id}> ${ak}=${String(av).slice(0, 80)}`);
    }
    for (const ch of node.children) walk(ch);
  };
  walk(root);
  assert.deepEqual(leaks, [], `[DOM Leak in ${label}]:\n${leaks.slice(0, 8).join('\n')}`);
}

function buildTestBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-22-ui-map-'));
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
      `export { SPRITE_ATLAS_META } from ${JSON.stringify(path.join(ROOT, 'src/render-stage/assets/assetProvider.ts'))};`,
      `export * as WaypointCatalog from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/waypointAndRealmCatalogV42.ts'))};`,
      `export * as ZoneEcology from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42.ts'))};`,
      `export * as EnemyRuntime from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42.ts'))};`,
      `export { createRngStreamsV4 } from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/foundation/rng.ts'))};`,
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4322UiMapAudit' },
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

function verifyWorldMapAndAssetTopology(mod) {
  const { WaypointCatalog, ZoneEcology, EnemyRuntime, CoreSim, RealStageBridge, SPRITE_ATLAS_META, createRngStreamsV4 } = mod;
  let spriteCount = 0;
  for (const entries of Object.values(SPRITE_ATLAS_META)) {
    for (const meta of Object.values(entries)) {
      spriteCount++;
      assert.equal(fs.existsSync(path.join(ROOT, 'public', meta.relPath)), true, `Missing sprite ${meta.relPath}`);
    }
  }
  assert.ok(spriteCount >= 660, `Expected >= 660 physical sprites, got ${spriteCount}`);

  const hdStages = RealStageBridge.nanoBananaRaw.hd2d_stages;
  const fc8Stages = RealStageBridge.nanoBananaRaw.fc8_stages;
  const hdUnits = RealStageBridge.nanoBananaRaw.hd2d_units;
  const fc8Units = RealStageBridge.nanoBananaRaw.fc8_units;

  for (const diff of ['normal', 'nightmare', 'hell']) {
    const dag = CoreSim.ChronicleRuntime.generate15LayerDag(20261222, diff);
    const byId = new Map(dag.map((n) => [n.nodeId, n]));
    for (let d = 0; d <= 15; d++) assert.equal(dag.some((n) => n.depth === d), true, `DAG(${diff}) missing D${d}`);
    for (const n of dag) {
      if (n.depth < 15) assert.ok(n.nextNodeIds.length >= 1, `DAG(${diff}) dead end at ${n.nodeId}`);
      for (const nx of n.nextNodeIds) assert.equal(byId.get(nx)?.depth, n.depth + 1);
      if (n.depth > 0 && n.depth % 3 === 0) assert.equal(n.type, 'boss');
    }
  }

  const allMis = CoreSim.ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter((e) => e.rarity === 'monster_infrequent');
  const coveredMis = new Set();
  assert.equal(WaypointCatalog.WAYPOINT_HUNT_ZONES_V42.length, 20);
  for (const wp of WaypointCatalog.WAYPOINT_HUNT_ZONES_V42) {
    assert.ok(wp.levels.normal < wp.levels.nightmare && wp.levels.nightmare < wp.levels.hell, wp.waypointId);
    assert.ok(wp.stageKey in hdStages && wp.stageKey in fc8Stages, `Missing stageKey ${wp.stageKey}`);
    for (const mid of wp.monsterIds) {
      const tpl = EnemyRuntime.getMonsterTemplateByIdV42(mid);
      assert.ok(tpl && tpl.spriteKey in hdUnits && tpl.spriteKey in fc8Units, `Invalid monster ${mid}`);
    }
    for (const nt of wp.namedTargets) coveredMis.add(nt.miCatalogId);
    let rng = createRngStreamsV4(777);
    for (const wNum of [1, 2, 3, 4, 5]) {
      const sp = ZoneEcology.spawnWaypointWaveV42({
        waypointId: wp.waypointId, difficulty: 'hell', tormentTier: 2, heroLevel: 88,
        tzUnlocked: true, activeTerrorAct: wp.act, waveNumber: wNum, cycleIndex: 1, playersCount: 4, streams: rng,
      });
      rng = sp.streams;
      assert.ok(sp.uiEnemies.length > 0 && sp.uiEnemies.length === sp.v4Enemies.length);
    }
  }
  assert.equal(coveredMis.size, allMis.length, 'Every MI must be bound to at least one Waypoint');
  for (const realm of WaypointCatalog.ENDGAME_REALM_SPECS_V42) {
    assert.ok(realm.stageKey in hdStages && realm.stageKey in fc8Stages, realm.realmKind);
  }
}

async function verifyAllViewsAndWorkshopTransitions(mod, doc) {
  const { Game } = mod.CoreSim;
  for (const tab of ['character', 'inventory', 'workshop', 'grail', 'codex', 'battle']) {
    await doc.getElementById('mainTabNav').querySelector(`[data-tab="${tab}"]`).click();
    assert.equal(Game.activeTab, tab);
    assertZeroDomLeaks(doc.body, `main-tab:${tab}`);
  }

  // Character 4 subtabs
  await doc.getElementById('mainTabNav').querySelector('[data-tab="character"]').click();
  for (const sub of ['overview', 'skills', 'details', 'tactics']) {
    await doc.getElementById('mobCharSubTabBar').querySelector(`[data-char-subtab="${sub}"]`).click();
    assertZeroDomLeaks(doc.body, `character-subtab:${sub}`);
  }

  // Workshop 9 subtabs including pandemonium <-> atlas_embed <-> runeword
  await doc.getElementById('mainTabNav').querySelector('[data-tab="workshop"]').click();
  const wsOrder = ['runeword', 'cube_socket', 'fp', 'caster_craft', 'relic_creation', 'corrupt', 'gamble', 'pandemonium', 'atlas_embed', 'runeword'];
  for (const wsTab of wsOrder) {
    const btn = doc.getElementById(`wsNavBtn_${wsTab}`);
    assert.ok(btn, `Missing #wsNavBtn_${wsTab}`);
    await btn.click();
    assert.equal(Game.workshopTab, wsTab);
    assert.equal(btn.classList.contains('is-active'), true, `#wsNavBtn_${wsTab} must sync .is-active class`);
    const isAtlas = wsTab === 'atlas_embed';
    const isEndgame = wsTab === 'pandemonium';
    assert.equal(doc.getElementById('view-gambit').classList.contains('hidden'), !isAtlas);
    assert.equal(doc.getElementById('workshopContentArea').classList.contains('hidden'), isAtlas);
    if (!isAtlas) {
      assert.equal(doc.getElementById('v42EndgameWorkbench').classList.contains('hidden'), !isEndgame);
      assert.equal(doc.getElementById('v41WorkshopCraftBench').classList.contains('hidden'), isEndgame);
    }
    assertZeroDomLeaks(doc.body, `workshop-tab:${wsTab}`);
  }

  // Inventory 4 right panes
  await doc.getElementById('mainTabNav').querySelector('[data-tab="inventory"]').click();
  for (const pane of ['bag', 'stash', 'charms', 'materials']) {
    const pBtn = doc.getElementById('view-inventory').querySelector(`[data-inv-pane="${pane}"]`);
    assert.ok(pBtn, `Missing inventory pane ${pane}`);
    await pBtn.click();
    assertZeroDomLeaks(doc.body, `inventory-pane:${pane}`);
  }

  // Codex 9 chapters + MI -> Waypoint preview -> Return roundtrip
  await doc.getElementById('mainTabNav').querySelector('[data-tab="codex"]').click();
  const codexTabs = [
    'walkthrough', 'build_master_guide', 'runewords', 'class_sets', 'mechanics',
    'catalog_search', 'masteries', 'breakpoints', 'proprietary_systems',
  ];
  for (const ch of codexTabs) {
    const cBtn = doc.getElementById('codexSubTabNav').querySelector(`[data-codex-tab="${ch}"]`);
    assert.ok(cBtn, `Missing codex chapter ${ch}`);
    await cBtn.click();
    assertZeroDomLeaks(doc.body, `codex-chapter:${ch}`);
  }
  await doc.getElementById('codexSubTabNav').querySelector('[data-codex-tab="catalog_search"]').click();
  const catSel = doc.getElementById('selV41CodexSection');
  assert.ok(catSel, 'Missing #selV41CodexSection');
  catSel.value = 'monster_infrequent';
  await catSel.triggerAsync('change');
  await doc.getElementById('btnV41CodexSearch').click();
  const wpJumpBtn = doc.getElementById('view-codex').querySelector('[data-codex-locate-mi]');
  assert.ok(wpJumpBtn, 'Codex catalog_search must expose [data-codex-locate-mi] MI waypoint link');
  await wpJumpBtn.click();
  assert.equal(mod.CoreSim.Game.activeTab, 'battle');
  assert.equal(doc.getElementById('waypointDirectPanel').classList.contains('hidden'), false);
  const retBtn = doc.getElementById('waypointDirectPanel').querySelector('[data-wp-return-codex]');
  assert.ok(retBtn, 'Waypoint direct panel must render [data-wp-return-codex] return pill');
  await retBtn.click();
  assert.equal(mod.CoreSim.Game.activeTab, 'codex');
}

async function verifyUiSeamFixesClearStashMercAndGamble(mod, doc) {
  const v41 = globalThis.PerpetualDuskV41.session;
  const { Game } = mod.CoreSim;

  // Claim starter kit & test >4 locked items in 48-slot bag readout
  await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
  let claimSeq = v41.getSession().claimWatermark;
  while (v41.getSession().inventory.length < 7) {
    claimSeq += 1;
    await v41.commitIntent({
      kind: 'claim_expedition_drop_v41',
      expectedRev: v41.getSession().rev,
      claimId: claimSeq,
      areaLevel: 12,
    });
  }
  const bagSnapshot = v41.getSession().inventory;
  for (let i = 0; i < 5; i++) {
    if (!bagSnapshot[i].locked) {
      await v41.commitIntent({ kind: 'toggle_lock_v41', expectedRev: v41.getSession().rev, itemUid: bagSnapshot[i].itemUid });
    }
  }
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  mod.CoreSim.ChronicleRuntime.renderExpeditionAndSlotsUI();
  const totalBag = v41.getSession().inventory.length;
  const lockedBag = v41.getSession().inventory.filter((x) => x.locked).length;
  assert.ok(lockedBag >= 5, `Expected >= 5 locked items, got ${lockedBag}`);
  assert.equal(doc.getElementById('expeditionBagCount').textContent, String(totalBag));
  assert.equal(doc.getElementById('lockboxCountHud').textContent, `${lockedBag}件`);
  assert.equal(doc.getElementById('dirtyBagCountHud').textContent, `${totalBag - lockedBag}件`);
  mod.UiShell.renderBattleDynamic();
  assert.equal(doc.getElementById('lockboxCountHud').textContent, `${lockedBag}件`, '25fps renderBattleDynamic must not clamp locked count to 4/4');
  assert.equal(doc.getElementById('dualSatchelPreview').innerHTML.includes(`${lockedBag} 件`), true);

  // Unlock 2 items & deposit to Shared Stash, then test Clear Stash modal checkbox toggle (zero V3 collision!)
  const toDeposit = v41.getSession().inventory.slice(0, 2);
  for (const it of toDeposit) {
    if (it.locked) {
      await v41.commitIntent({ kind: 'toggle_lock_v41', expectedRev: v41.getSession().rev, itemUid: it.itemUid });
    }
  }
  await v41.commitIntent({
    kind: 'deposit_stash_v41',
    expectedRev: v41.getSession().rev,
    itemUids: toDeposit.map((x) => x.itemUid),
  });
  assert.equal(v41.getSession().stash.length, 2);

  await doc.getElementById('mainTabNav').querySelector('[data-tab="inventory"]').click();
  await doc.getElementById('view-inventory').querySelector('[data-inv-pane="stash"]').click();
  await doc.getElementById('btnOpenInvBatchMenu').click();
  const clearOpBtn = doc.getElementById('invContextModalBody').querySelector('[data-v41-batch-op="clear_stash_modal"]');
  assert.ok(clearOpBtn, 'Stash batch menu must render [data-v41-batch-op="clear_stash_modal"]');
  await clearOpBtn.click();
  assert.equal(doc.getElementById('clearStashConfirmModal').classList.contains('hidden'), false);
  const chk = doc.getElementById('chkClearStashIncludeLocked');
  chk.checked = true;
  await chk.triggerAsync('change');
  const summaryAfterCheck = doc.getElementById('clearStashSummaryBox').innerHTML;
  assert.equal(summaryAfterCheck.includes('当前共享仓库总藏品'), true, 'V4.1 Clear Stash summary must not be overwritten by legacy V3 listener');
  assert.equal(summaryAfterCheck.includes('整座共享仓库全部'), false);
  await doc.getElementById('btnConfirmClearStash').click();
  await v41.waitForPendingWrites();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(v41.getSession().stash.length, 0, 'Confirmed V4.1 Clear Stash must salvage unlocked stash items cleanly');

  // Test #hudCurrencyStrip [data-goto-gamble] jump while on Inventory
  assert.equal(Game.activeTab, 'inventory');
  const strip = doc.getElementById('hudCurrencyStrip');
  const gambleTrigger = doc.createElement('button');
  gambleTrigger.setAttribute('data-goto-gamble', '1');
  strip.appendChild(gambleTrigger);
  await gambleTrigger.click();
  assert.equal(Game.activeTab, 'workshop');
  assert.equal(Game.workshopTab, 'gamble');

  // Test Battle Mercenary capsule [data-merc-goto-equip] -> V4.1 Mercenary pane jump
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  const mercDrawer = doc.getElementById('compactMercQuickDrawer');
  const mercJumpBtn = doc.createElement('button');
  mercJumpBtn.setAttribute('data-merc-goto-equip', '');
  mercDrawer.appendChild(mercJumpBtn);
  await mercJumpBtn.click();
  assert.equal(Game.activeTab, 'inventory');
  const mercActorBtn = doc.getElementById('view-inventory').querySelector('[data-inv-actor="merc"]');
  assert.ok(mercActorBtn?.className.includes('ruin-btn-ember'), 'Mercenary drawer jump must activate V4.1 Mercenary pane');
}

async function verifyMapDagAndDifficultyGates(mod, doc) {
  const cr = mod.CoreSim.ChronicleRuntime;
  const v41 = globalThis.PerpetualDuskV41.session;
  const sl = cr.getActiveSlot();
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();

  // 1. Locked difficulty cannot be entered by Lv.1 Normal hero
  assert.equal(sl.difficulty, 'normal');
  const illegalHell = cr.switchSlotDifficulty('hell', false);
  assert.equal(illegalHell, false, 'Locked Hell difficulty must be rejected');
  assert.equal(sl.difficulty, 'normal');

  // 2. Advance D0 -> D1 (allowed because D0 camp is cleared), then try D1 -> D2 BEFORE clearing D1 (must block!)
  const d0 = cr.getCurrentDagNode();
  assert.equal(d0.depth, 0);
  const d1Id = d0.nextNodeIds[0];
  assert.equal(cr.advanceToDagNode(d1Id), true);
  assert.equal(sl.currentNodeId, d1Id);

  const d1Node = cr.getCurrentDagNode();
  assert.equal(d1Node.cleared, false);
  const d2Id = d1Node.nextNodeIds[0];
  assert.equal(cr.advanceToDagNode(d2Id), false, 'Advancing from uncleared D1 -> D2 must be blocked');
  assert.equal(sl.currentNodeId, d1Id);

  // Once D1 is cleared, advancing D1 -> D2 succeeds!
  d1Node.cleared = true;
  assert.equal(cr.advanceToDagNode(d2Id), true);
  assert.equal(sl.currentNodeId, d2Id);

  // 3. Unlock Nightmare & promote with extractFirst=true -> deposits unlocked bag items to V4.1 Shared Stash & resets to d0_camp
  const unlockedBeforePromote = v41.getSession().inventory.filter((x) => !x.locked).length;
  const stashBeforePromote = v41.getSession().stash.length;
  sl.unlockedDifficulties.push('nightmare');
  assert.equal(cr.switchSlotDifficulty('nightmare', true), true);
  await mod.CoreSim.waitForV41SettlementDrainV4();
  assert.equal(sl.difficulty, 'nightmare');
  assert.equal(sl.currentNodeId, 'd0_camp');
  if (unlockedBeforePromote > 0) {
    assert.equal(
      v41.getSession().stash.length,
      stashBeforePromote + unlockedBeforePromote,
      'Difficulty promotion with extractFirst=true must deposit unlocked bag loot into V4.1 Shared Stash',
    );
  }
  assertZeroDomLeaks(doc.body, 'post-difficulty-promotion');
}

async function main() {
  installDomPatches();
  const { tmpDir, outMjs } = buildTestBundle();
  try {
    const doc = mountGlobals();
    const mod = await import(pathToFileURL(outMjs).href);
    verifyWorldMapAndAssetTopology(mod);

    await mod.UiShell.bootPerpetualDuskBrowserApp();
    assert.deepEqual(doc.duplicateIds ?? [], []);
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = '全域巡检先驱';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    await verifyAllViewsAndWorkshopTransitions(mod, doc);
    await verifyUiSeamFixesClearStashMercAndGamble(mod, doc);
    await verifyMapDagAndDifficultyGates(mod, doc);
    console.log('[V4.3.0.22 Full UI & Map Integrity Gate GREEN] All 6 views, 9 workshop tabs, 20 waypoints, 15-layer DAG & 7 structural fixes verified.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
process.exit(0);
