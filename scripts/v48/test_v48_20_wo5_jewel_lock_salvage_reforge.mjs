#!/usr/bin/env node
/**
 * PerpetualDusk V4.8.5 (WO-05) · Jewel Locking, Batch Salvage & Rare Jewel Reforging Gate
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

function mkBaseBuild() {
  return {
    level: 70, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 50, dex: 50, vit: 80, ene: 60 }, activeSlotReplacements: [],
  };
}

function mkSampleJewels() {
  return [
    { jewelUid: 'j_r1', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 28, payload: { globalIasPct: 7, globalFcrPct: 7, deploySpeedPct: 7, commandPerm: 10 } },
    { jewelUid: 'j_r2', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 32, payload: { resistances: [0, 14, 0, 0, 0, 0], commandPerm: 12 } },
    { jewelUid: 'j_r3', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 36, payload: { clawBodyScale: 0.16, hostReqReductionPct: 0.15 } },
    { jewelUid: 'j_r4', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 40, payload: { globalIncByElement: [0.18, 0.18, 0.18, 0.18, 0.18, 0.18], commandPerm: 11 } },
    { jewelUid: 'j_u1', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_fire', label: '棱光刻面·焚星', reqLevel: 55, payload: { globalIncByElement: [0, 0.14, 0, 0, 0, 0], sourcePenetration: [0, 5, 0, 0, 0, 0] } },
    { jewelUid: 'j_u2', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_fire', label: '棱光刻面·焚星', reqLevel: 55, payload: { globalIncByElement: [0, 0.14, 0, 0, 0, 0], sourcePenetration: [0, 5, 0, 0, 0, 0] } },
    { jewelUid: 'j_u3', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_cold', label: '棱光刻面·凛冬', reqLevel: 55, payload: { globalIncByElement: [0, 0, 0.14, 0, 0, 0], sourcePenetration: [0, 0, 5, 0, 0, 0] } },
  ];
}

function countDistinctRareJewelPools(payload) {
  let n = 0;
  if (payload.globalIncByElement) n++;
  if (payload.globalIasPct || payload.globalFcrPct || payload.deploySpeedPct) n++;
  if (payload.resistances) n++;
  if (payload.commandPerm) n++;
  if (payload.clawBodyScale) n++;
  if (payload.hostReqReductionPct) n++;
  return n;
}

async function verifyCoreLocksSalvageAndReforge(api) {
  const idbHost = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(idbHost.createBackend());
  const gw = {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (a, d, s) => adapter.loadSlot({ accountId: a, domain: d, slotId: s }),
    commitEnvelopeCas: (draft, expectedRev) => adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };
  const init = api.createFreshPioneerSessionV41({
    accountId: 'wo05', domain: 'normal', slotId: 'wo05_slot_1', heroName: '宝珠匠师', build: mkBaseBuild(), seed: 48505,
  });
  const seeded = { ...init, wallet: { ...init.wallet, gold: 1000, arcaneDust: 100, forgeShards: 0, jewels: mkSampleJewels() } };
  const live = new api.V41LiveSession({ initialSession: seeded, catalog: api.FORMAL_CATALOG_V41, gateway: gw });

  // 1. Lock / unlock + hard lock protection + IDB cold-reload persistence
  assert.equal((await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: live.getSession().rev, jewelUids: [], locked: true })).errorCode, 'NO_JEWELS_SELECTED');
  assert.equal((await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: live.getSession().rev, jewelUids: ['missing_uid'], locked: true })).errorCode, 'JEWEL_NOT_IN_WALLET');
  assert.equal((await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: live.getSession().rev, jewelUids: ['j_r1', 'j_u2'], locked: true })).ok, true);

  const reloaded = new api.V41LiveSession({ initialSession: init, catalog: api.FORMAL_CATALOG_V41, gateway: gw });
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  assert.equal(reloaded.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r1')?.locked, true);
  assert.equal(reloaded.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_u2')?.locked, true);
  assert.equal(reloaded.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r2')?.locked, undefined);

  // Locked jewels blocked from salvage & reforge
  assert.equal((await reloaded.commitIntent({ kind: 'salvage_jewels_v48', expectedRev: reloaded.getSession().rev, jewelUids: ['j_r1'] })).errorCode, 'JEWEL_LOCKED');
  assert.equal((await reloaded.commitIntent({ kind: 'reforge_jewel_v48', expectedRev: reloaded.getSession().rev, mode: 'reroll_rare', jewelUids: ['j_r1'] })).errorCode, 'JEWEL_LOCKED');
  assert.equal((await reloaded.commitIntent({ kind: 'reforge_jewel_v48', expectedRev: reloaded.getSession().rev, mode: 'reroll_rare', jewelUids: ['j_u1'] })).errorCode, 'REFORGE_REQUIRES_RARE_JEWEL');

  // 2. Excess duplicate unique facet selection prefers keeping locked j_u2 and returns only j_u1
  assert.deepEqual(api.selectExcessDuplicateUniqueJewelUidsV48(reloaded.getSession().wallet.jewels), ['j_u1']);
  const g0 = reloaded.getSession().wallet.gold, d0 = reloaded.getSession().wallet.arcaneDust, s0 = reloaded.getSession().wallet.forgeShards;
  assert.equal((await reloaded.commitIntent({ kind: 'salvage_jewels_v48', expectedRev: reloaded.getSession().rev, jewelUids: ['j_u1'] })).ok, true);
  assert.equal(reloaded.getSession().wallet.gold, g0 + 120);
  assert.equal(reloaded.getSession().wallet.arcaneDust, d0 + 12);
  assert.equal(reloaded.getSession().wallet.forgeShards, s0 + 1);

  // 3. Single rare reroll advances ONLY lootAndForge RNG stream & preserves UID
  const rngBefore = reloaded.getSession().runtime.rng;
  assert.equal((await reloaded.commitIntent({ kind: 'reforge_jewel_v48', expectedRev: reloaded.getSession().rev, mode: 'reroll_rare', jewelUids: ['j_r2'] })).ok, true);
  const rngAfter = reloaded.getSession().runtime.rng;
  assert.notEqual(rngAfter.lootAndForge, rngBefore.lootAndForge);
  assert.equal(rngAfter.combatHitAndCrit, rngBefore.combatHitAndCrit);
  assert.equal(rngAfter.triggerAndProc, rngBefore.triggerAndProc);
  assert.equal(rngAfter.encounterSpawn, rngBefore.encounterSpawn);
  assert.ok(reloaded.getSession().wallet.jewels.some((j) => j.jewelUid === 'j_r2'));

  // 4. 3-to-1 rare fusion guarantees 3 distinct stat pools & non-arbitrage cost (60G + 4 dust)
  assert.equal((await reloaded.commitIntent({ kind: 'reforge_jewel_v48', expectedRev: reloaded.getSession().rev, mode: 'fuse_3_rare', jewelUids: ['j_r2', 'j_r3'] })).errorCode, 'JEWEL_FUSE_REQUIRES_3_RARE');
  const gFuse = reloaded.getSession().wallet.gold, dFuse = reloaded.getSession().wallet.arcaneDust;
  assert.equal((await reloaded.commitIntent({ kind: 'reforge_jewel_v48', expectedRev: reloaded.getSession().rev, mode: 'fuse_3_rare', jewelUids: ['j_r2', 'j_r3', 'j_r4'] })).ok, true);
  assert.equal(reloaded.getSession().wallet.gold, gFuse - 60);
  assert.equal(reloaded.getSession().wallet.arcaneDust, dFuse - 4);
  const fused = reloaded.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r2');
  assert.ok(fused && countDistinctRareJewelPools(fused.payload) === 3, `Expected guaranteed 3-pool fused jewel, got ${JSON.stringify(fused?.payload)}`);
  assert.equal(reloaded.getSession().wallet.jewels.some((j) => j.jewelUid === 'j_r3' || j.jewelUid === 'j_r4'), false);

  // Unlock j_r1 removes `locked` property cleanly and enables salvage (+35G +3 dust)
  assert.equal((await reloaded.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: reloaded.getSession().rev, jewelUids: ['j_r1'], locked: false })).ok, true);
  assert.equal(Object.hasOwn(reloaded.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r1'), 'locked'), false);
  const gSal = reloaded.getSession().wallet.gold, dSal = reloaded.getSession().wallet.arcaneDust;
  assert.equal((await reloaded.commitIntent({ kind: 'salvage_jewels_v48', expectedRev: reloaded.getSession().rev, jewelUids: ['j_r1'] })).ok, true);
  assert.equal(reloaded.getSession().wallet.gold, gSal + 35);
  assert.equal(reloaded.getSession().wallet.arcaneDust, dSal + 3);
}

function mountMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._wo05Patched) {
    proto._wo05Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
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
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 WO05Audit' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement; globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, { devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame, getComputedStyle: () => ({ getPropertyValue: () => '' }) });
  return ctx.document;
}

async function exerciseWo05UiDom(mod, doc) {
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  doc.getElementById('inpV41HeroName').value = '宝珠工匠';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '1A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const armorBase = mod.CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'normal');
  const armor = { ...mod.CoreSim.createVendorBaseItemV41({ itemUid: 'wo05_armor', baseId: armorBase.baseId, itemLevel: 60, guaranteedOpenSockets: 2 }), rarity: 'rare' };
  let rev = cur.rev;
  const live = new mod.CoreSim.V41LiveSession({
    initialSession: { ...cur, build: { ...cur.build, level: 70 }, inventory: [armor], wallet: { ...cur.wallet, gold: 1200, arcaneDust: 120, forgeShards: 0, jewels: mkSampleJewels() } },
    catalog: mod.CoreSim.FORMAL_CATALOG_V41,
    gateway: { adapterKind: 'memory_cas', loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }), commitEnvelopeCas: async (_d, expectedRev) => expectedRev === rev ? { status: 'COMMITTED', committedRev: ++rev } : { status: 'CONFLICT', currentRev: rev } },
  });
  globalThis.PerpetualDuskV41.session = live;
  mod.CoreSim.registerActiveV41SessionForHostV4(live);

  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');

  // Lock j_r4 -> explicitly select 3 unlocked rares in order -> two-step confirm fuse -> j_r4 survives untouched
  await strip.querySelector('[data-v48-toggle-jewel-lock-uids="j_r4"]').click();
  assert.equal(live.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r4')?.locked, true);

  await strip.querySelector('#btnToggleJewelBatchMode').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="j_r1"]').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="j_r2"]').click();
  assert.equal(strip.querySelector('[data-v49-open-jewel-confirm="fuse_3_rare"]').hasAttribute('disabled'), true, '2/3 selected must disable fuse');
  await strip.querySelector('[data-v49-toggle-select-jewel="j_r3"]').click();

  const rngBeforePreview = mod.CoreSim.sha256CanonicalV4(live.getSession().runtime.rng);
  const goldBeforeFuse = live.getSession().wallet.gold;
  await strip.querySelector('[data-v49-open-jewel-confirm="fuse_3_rare"]').click();
  assert.equal(mod.CoreSim.sha256CanonicalV4(live.getSession().runtime.rng), rngBeforePreview, 'Preview must consume 0 RNG');
  assert.equal(live.getSession().wallet.gold, goldBeforeFuse, 'Preview must charge 0 gold');
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().wallet.jewels.filter((j) => j.rarity === 'rare').length, 2, '3 unlocked rares fuse into 1, plus 1 locked rare = 2');
  assert.equal(live.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r4')?.locked, true);
  assert.equal(live.getSession().wallet.gold, goldBeforeFuse - 60);

  // Explicit excess duplicate unique facet selection + 2-step confirmation (keeps 1 fire facet + 1 cold facet)
  await strip.querySelector('[data-v49-jewel-select-excess-facets]').click();
  await strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').click();
  assert.equal(live.getSession().wallet.jewels.filter((j) => j.rarity === 'unique').length, 3, 'Opening confirm modal does not salvage yet');
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().wallet.jewels.filter((j) => j.rarity === 'unique').length, 2, 'Confirm submit salvages excess duplicate unique facet');
  assert.equal(live.getSession().wallet.forgeShards, 1);

  // Jump unlocked fused rare (j_r1) to Workshop W05_JEWEL -> 2-step confirmed reforge in place -> lock in place
  await strip.querySelector('[data-v48-socket-jewel-uid="j_r1"]').click();
  const tSel = doc.getElementById('selV41WsTargetItem');
  tSel.value = 'wo05_armor';
  await tSel.triggerAsync('change');
  const sub = doc.getElementById('v41WsDynamicSubBench');
  const goldPreWs = live.getSession().wallet.gold;
  const combatRngPreWs = JSON.stringify(live.getSession().runtime.rng.combat);
  await sub.querySelector('[data-v48-ws-reforge-jewel="j_r1"]').click();
  assert.equal(live.getSession().wallet.gold, goldPreWs, 'Workshop single reroll must require two-step confirmation');
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().wallet.gold, goldPreWs - 80);
  assert.equal(JSON.stringify(live.getSession().runtime.rng.combat), combatRngPreWs, 'Reforge must only advance lootAndForge RNG');
  await sub.querySelector('[data-v48-ws-toggle-jewel-lock="j_r1"]').click();
  assert.equal(live.getSession().wallet.jewels.find((j) => j.jewelUid === 'j_r1')?.locked, true);
  assert.equal(sub.querySelector('[data-v48-ws-reforge-jewel="j_r1"]'), null, 'Locked jewel must hide reforge button');
}

async function verifyWo05UiDomEndToEnd() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-wo05-'));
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
    const doc = mountMiniDom(1280, 800);
    const mod = await import(pathToFileURL(out).href);
    await exerciseWo05UiDom(mod, doc);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/storage-adapter/index';
`);
try {
  await verifyCoreLocksSalvageAndReforge(api);
} finally {
  cleanup();
}
await verifyWo05UiDomEndToEnd();
console.log('[V4.8.5 WO-05 Gate GREEN] Jewel lock/unlock + IDB persistence + hard lock salvage/reforge guard + batch salvage + single & 3-to-1 guaranteed-3-affix reforge ALL PASSED.');
process.exit(0);
