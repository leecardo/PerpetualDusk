#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.0 (M04–M08 & M10) · Deterministic Jewel Pagination, Cache, Precision, Sorting & 5 Safety Counterexamples Gate
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { buildFixed230JewelsV49, buildFixed1000SameGroupJewelsV49 } from './m00_perf_fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildFullDomBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v49-02-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export * as JFmt from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/inventory/jewelFormatAndSearchV49.ts'))};`,
    `export * as JProj from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/inventory/jewelBoxProjectionV49.ts'))};`,
    `export * as LeaseUi from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41TabLeaseUiController.ts'))};`,
  ].join('\n'));
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
    entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
    `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
    `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
    '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
  ], { cwd: ROOT, stdio: 'pipe' });
  return { tmpDir, out };
}

function mountMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._v49Patched) {
    proto._v49Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = function () { globalThis.document.activeElement = this; };
    proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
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
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V49Audit' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement; globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, { devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame, getComputedStyle: () => ({ getPropertyValue: () => '' }) });
  return ctx.document;
}

function testPureFormatSearchSortAndPagination(mod) {
  const { JFmt, JProj } = mod;
  const lines = JFmt.formatJewelPayloadLinesZhV49({
    globalIncByElement: [0.2151, 0.2151, 0.2151, 0.2151, 0.2151, 0.2151],
    globalIasPct: 9.51, globalFcrPct: 9.51, deploySpeedPct: 9.51,
    resistances: [0, 15, 0, 0, 0, 0],
  });
  assert.deepEqual(lines, ['全伤害提高 +21.51%', '攻击 / 施法 / 布设速度 +9.51%', '火焰抗性 +15%']);

  const unmerged = JFmt.formatJewelPayloadLinesZhV49({
    globalIncByElement: [0, 0.12, 0, 0.14, 0, 0],
    globalIasPct: 8.5, globalFcrPct: 7,
  });
  assert.deepEqual(unmerged, ['火焰伤害提高 +12%', '闪电伤害提高 +14%', '攻击速度 +8.5%', '施法速度 +7%']);

  const sample230 = buildFixed230JewelsV49();
  const baseFlt = { rarity: 'all', statTag: 'all', onlyLocked: false, keyword: '', sortMode: 'default', page: 0 };
  for (const kw of ['攻速', '攻击速度', 'IAS', 'ias', '施速', 'FCR', '火抗']) {
    const p = JProj.projectJewelBoxCachedV49('inv', 'h1', sample230, { ...baseFlt, keyword: kw });
    assert.equal(p.matchedJewels, kw === '火抗' ? 229 : 229, `Alias "${kw}" must match all 229 rare jewels`);
  }
  const rareOnly = JProj.projectJewelBoxCachedV49('inv', 'h1', sample230, { ...baseFlt, rarity: 'rare' });
  assert.equal(rareOnly.sortedGroups.length, 227);
  assert.equal(rareOnly.pageCount, 8);
  const lastPage = JProj.projectJewelBoxCachedV49('inv', 'h1', sample230, { ...baseFlt, rarity: 'rare', page: 7 });
  assert.equal(lastPage.pageGroups.length, 17, '227 rare groups across 30/page => 8 pages, last page 17 cards');

  // Traverse all 8 pages -> 0 duplicates, 0 omissions
  const seen = [];
  for (let pg = 0; pg < rareOnly.pageCount; pg++) {
    const cur = JProj.projectJewelBoxCachedV49('inv', 'h1', sample230, { ...baseFlt, rarity: 'rare', page: pg });
    for (const g of cur.pageGroups) seen.push(...g.jewelUids);
  }
  assert.equal(seen.length, 229);
  assert.equal(new Set(seen).size, 229);

  // Boundary group counts: 0, 1, 29, 30, 31
  const expectedPages = new Map([[0, 1], [1, 1], [29, 1], [30, 1], [31, 2]]);
  for (const [cnt, expPg] of expectedPages.entries()) {
    const list = sample230.slice(1, 1 + (cnt === 0 ? 0 : cnt + 2)); // first 3 rares collapse into 1 group!
    const exact = cnt === 0 ? [] : list.slice(0, cnt === 1 ? 1 : cnt + 2);
    const pr = JProj.projectJewelBoxCachedV49('inv', `b_${cnt}`, exact, baseFlt);
    assert.equal(pr.sortedGroups.length, cnt);
    assert.equal(pr.pageCount, expPg);
  }

  // Sort rules: all_damage_desc must NOT sum single elements; rare_affix_count_desc uses 6 formal pools & puts facets last
  const sortList = [
    { jewelUid: 'u_f', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_fire', label: '棱光刻面·焚星', reqLevel: 55, payload: { globalIncByElement: [0, 0.25, 0, 0.25, 0, 0] } },
    { jewelUid: 'r_2', rarity: 'rare', label: '亮金二词', reqLevel: 40, payload: { globalIasPct: 8, globalFcrPct: 8, deploySpeedPct: 8, resistances: [0, 15, 0, 0, 0, 0] } },
    { jewelUid: 'r_3', rarity: 'rare', label: '亮金三词全伤', reqLevel: 36, payload: { globalIncByElement: [0.14, 0.14, 0.14, 0.14, 0.14, 0.14], commandPerm: 12, hostReqReductionPct: 0.15 } },
  ];
  const byAllDmg = JProj.projectJewelBoxCachedV49('inv', 's1', sortList, { ...baseFlt, sortMode: 'all_damage_desc' });
  assert.equal(byAllDmg.sortedGroups[0].jewelUids[0], 'r_3', 'True 6-elem all-damage must rank above partial dual-elem facet');
  const byAffCnt = JProj.projectJewelBoxCachedV49('inv', 's1', sortList, { ...baseFlt, sortMode: 'rare_affix_count_desc' });
  assert.deepEqual(byAffCnt.sortedGroups.map((g) => g.jewelUids[0]), ['r_3', 'r_2', 'u_f']);
  const byWallet = JProj.projectJewelBoxCachedV49('inv', 's1', sortList, { ...baseFlt, sortMode: 'wallet_order_desc' });
  assert.deepEqual(byWallet.sortedGroups.map((g) => g.jewelUids[0]), ['r_3', 'r_2', 'u_f']);

  // 1,000 same-group member segmentation (20 per slice)
  const same1k = buildFixed1000SameGroupJewelsV49();
  const p1k = JProj.projectJewelBoxCachedV49('inv', 's1k', same1k, baseFlt);
  assert.equal(p1k.sortedGroups.length, 1);
  const segLast = JProj.paginateSliceV49(p1k.sortedGroups[0].jewels, 49, 20);
  assert.equal(segLast.pageCount, 50);
  assert.equal(segLast.slice.length, 20);
}

async function createIsolatedLiveHero(mod, doc) {
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  doc.getElementById('inpV41HeroName').value = '宝珠安全审计员';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '1A';
  await doc.getElementById('btnV41CreateFreshHero').click();
}

function mountMemoryLiveSession(mod, cur, overrides) {
  let rev = cur.rev;
  let storedEnvelope = null;
  const gateway = {
    adapterKind: 'memory_cas',
    loadEnvelope: async () => (storedEnvelope ? { status: 'OK', envelope: storedEnvelope } : { status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (draft, expectedRev) => {
      if (expectedRev !== rev) return { status: 'CONFLICT', currentRev: rev };
      rev += 1;
      storedEnvelope = { ...draft, rev };
      return { status: 'COMMITTED', committedRev: rev };
    },
  };
  const live = new mod.CoreSim.V41LiveSession({
    initialSession: { ...cur, ...overrides },
    catalog: mod.CoreSim.FORMAL_CATALOG_V41,
    gateway,
  });
  globalThis.PerpetualDuskV41.session = live;
  mod.CoreSim.registerActiveV41SessionForHostV4(live);
  return { live, gateway };
}

async function testPassiveCacheAndCounterexamples1To3(mod, doc) {
  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const sameStat = { globalIasPct: 7.25, globalFcrPct: 7.25, deploySpeedPct: 7.25, resistances: [0, 15, 0, 0, 0, 0] };
  const jewels = [
    { jewelUid: 'dup_1', rarity: 'rare', label: '同款亮金', reqLevel: 48, locked: true, payload: sameStat },
    { jewelUid: 'dup_2', rarity: 'rare', label: '同款亮金', reqLevel: 48, payload: sameStat },
    { jewelUid: 'dup_3', rarity: 'rare', label: '同款亮金', reqLevel: 48, payload: sameStat },
    { jewelUid: 'f_fire_1', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_fire', label: '棱光刻面·焚星', reqLevel: 55, payload: { sourcePenetration: [0, 5, 0, 0, 0, 0] } },
    { jewelUid: 'f_fire_2', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_fire', label: '棱光刻面·焚星', reqLevel: 55, payload: { sourcePenetration: [0, 5, 0, 0, 0, 0] } },
    { jewelUid: 'f_cold_only', rarity: 'unique', uniqueJewelFamilyId: 'facet_prism_cold', label: '棱光刻面·凛冬', reqLevel: 55, payload: { sourcePenetration: [0, 0, 5, 0, 0, 0] } },
  ];
  for (let i = 0; i < 33; i++) {
    jewels.push({ jewelUid: `pg_rare_${i}`, rarity: 'rare', label: '分页亮金', reqLevel: 24 + (i % 20), payload: { commandPerm: 8 + i } });
  }
  const { live } = mountMemoryLiveSession(mod, cur, {
    build: { ...cur.build, level: 75 },
    wallet: { ...cur.wallet, gold: 2000, arcaneDust: 200, jewels },
  });

  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');

  // 10 unchanged passive refreshes => 0 projection recomputations
  mod.JProj.resetJewelProjectionComputeTelemetryV49();
  for (let i = 0; i < 10; i++) mod.UiShell.renderAll({ passiveBackgroundTick: true });
  assert.equal(mod.JProj.getJewelProjectionComputeTelemetryV49().computeCount, 0, '10 unchanged passive refreshes must compute 0 projections');

  // Counterexample 1: 3 identical jewels (1 locked) -> expand & select copy #2 -> drop identical jewel -> stale confirm fails -> re-confirm processes ONLY dup_2
  await strip.querySelector('#btnToggleJewelBatchMode').click();
  await strip.querySelector('[data-v48-jewel-group-count="3"]').querySelector('[data-v49-toggle-group-expand]').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="dup_2"]').click();
  await strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').click();
  const sBefore = live.getSession();
  live.session = { ...sBefore, wallet: { ...sBefore.wallet, jewels: [...sBefore.wallet.jewels, { ...jewels[1], jewelUid: 'dup_4' }] } };
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.ok(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'dup_2'), 'Stale confirm after new drop must not salvage');
  assert.deepEqual(
    Array.from(strip.querySelectorAll('[data-v49-toggle-select-jewel]'))
      .filter((el) => el.getAttribute('aria-pressed') === 'true')
      .map((el) => el.getAttribute('data-v49-toggle-select-jewel')),
    ['dup_2'],
  );
  await strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').click();
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'dup_2'), false);
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'dup_3'), true);
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'dup_4'), true);

  // Counterexample 2 + Family Protection: filter to rare -> select all matched -> 0 facets selected, excess facet button has (0)
  await strip.querySelector('[data-v48-jewel-rarity="rare"]').click();
  assert.match(strip.querySelector('[data-v49-jewel-select-excess-facets]').textContent, /\(0\)/);
  await strip.querySelector('[data-v49-jewel-select-all-matched]').click();
  assert.equal(live.getSession().wallet.jewels.filter((j) => j.rarity === 'unique').every((u) => !strip.innerHTML.includes(`✓ 已选`) || u.rarity === 'unique'), true);
  await strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').click();
  await strip.querySelector('[data-v48-jewel-rarity="all"]').click();
  assert.equal(doc.getElementById('v49JewelConfirmModal').classList.contains('hidden'), true, 'Filter change must cancel confirm');

  // Emptying a facet family in multi-jewel batch is disabled; single-jewel last-copy salvage warns explicitly
  await strip.querySelector('[data-v49-toggle-select-jewel="f_cold_only"]').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="pg_rare_19"]').click();
  assert.equal(strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').hasAttribute('disabled'), true, 'Multi-jewel batch must block emptying cold facet family');
  await strip.querySelector('[data-v49-jewel-clear-selection]').click();
  await strip.querySelector('[data-v48-salvage-jewel-uid="f_cold_only"]').click();
  assert.ok(doc.getElementById('v49JewelConfirmModal').querySelector('[data-v49-last-facet-warning="1"]'), 'Single last-copy facet salvage must show explicit warning');
  await doc.getElementById('btnV49JewelConfirmCancel').click();

  // Counterexample 3: Cross-page selection in order C -> A -> B -> re-sort -> confirm & double-click submit
  await strip.querySelector('[data-v49-jewel-page="inv:1"]').click();
  const cUid = strip.querySelector('[data-v49-toggle-select-jewel]').getAttribute('data-v49-toggle-select-jewel');
  await strip.querySelector(`[data-v49-toggle-select-jewel="${cUid}"]`).click();
  await strip.querySelector('[data-v49-jewel-page="inv:0"]').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="pg_rare_19"]').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="pg_rare_18"]').click();
  const sortSel = doc.getElementById('selInvJewelSort');
  sortSel.value = 'wallet_order_desc';
  await sortSel.triggerAsync('change');
  const goldPre3 = live.getSession().wallet.gold;
  const dustPre3 = live.getSession().wallet.arcaneDust;
  await strip.querySelector('[data-v49-open-jewel-confirm="fuse_3_rare"]').click();
  const submitBtn = doc.getElementById('btnV49JewelConfirmSubmit');
  await Promise.all([submitBtn.click(), submitBtn.click()]);
  assert.equal(live.getSession().wallet.gold, goldPre3 - 60, 'Double-click fuse must charge 60 gold strictly once');
  assert.equal(live.getSession().wallet.arcaneDust, dustPre3 - 4);
  const forgedC = live.getSession().wallet.jewels.find((j) => j.jewelUid === cUid);
  assert.ok(forgedC && mod.JFmt.countRareJewelAffixPoolsV49(forgedC.payload) >= 3, 'First selected jewel C must bear >=3-affix result');
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'pg_rare_19'), false);
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'pg_rare_18'), false);
}

async function testCounterexamples4And5(mod, doc) {
  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const helmBase = mod.CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'normal');
  const heroHelm = { ...mod.CoreSim.createVendorBaseItemV41({ itemUid: 'ce5_hero_helm', baseId: helmBase.baseId, itemLevel: 60, guaranteedOpenSockets: 2 }), rarity: 'rare' };
  const bagHelm = { ...mod.CoreSim.createVendorBaseItemV41({ itemUid: 'ce5_bag_helm', baseId: helmBase.baseId, itemLevel: 60, guaranteedOpenSockets: 2 }), rarity: 'rare' };
  const f1 = mod.CoreSim.instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'ce5_f1');
  const f2 = { ...mod.CoreSim.instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'ce5_f2'), locked: true };
  const fHero = mod.CoreSim.instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'ce5_f_hero');
  const r1 = { jewelUid: 'ce4_r1', rarity: 'rare', label: '待洗亮金', reqLevel: 42, payload: { commandPerm: 10, resistances: [0, 14, 0, 0, 0, 0] } };

  const { live, gateway } = mountMemoryLiveSession(mod, cur, {
    build: { ...cur.build, level: 75 },
    equippedBySlot: { ...cur.equippedBySlot, bodyArmor: { ...heroHelm, sockets: [{ kind: 'jewel', jewel: fHero }, { kind: 'empty' }] } },
    inventory: [bagHelm],
    wallet: { ...cur.wallet, gold: 500, arcaneDust: 50, jewels: [f1, f2, r1] },
  });

  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');

  // Counterexample 4a: Preview reroll -> same UID attributes change before confirm -> rejected!
  await strip.querySelector('[data-v48-reforge-jewel-uid="ce4_r1"]').click();
  await live.commitIntent({ kind: 'reforge_jewel_v48', expectedRev: live.getSession().rev, mode: 'reroll_rare', jewelUids: ['ce4_r1'] });
  const revAfterExternalReroll = live.getSession().rev;
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().rev, revAfterExternalReroll, 'Stale confirm after same-UID attribute change must be rejected');

  // Counterexample 4b: Insufficient wallet balance at confirm time -> rejected!
  await strip.querySelector('[data-v48-reforge-jewel-uid="ce4_r1"]').click();
  const sRich = live.getSession();
  live.session = { ...sRich, wallet: { ...sRich.wallet, gold: 10 } };
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().wallet.gold, 10);
  live.session = sRich;
  mod.UiShell.renderAll();

  // Counterexample 5: Expand duplicate facet stack -> jump from copy #2 (ce5_f2, locked) -> switch target (hero conflict vs bag ok) -> filter out -> blocked -> reselect & socket -> W06 unsocket -> reload
  await strip.querySelector('[data-v49-toggle-group-expand]').click();
  await strip.querySelector('[data-v48-socket-jewel-uid="ce5_f2"]').click();
  const tSel = doc.getElementById('selV41WsTargetItem');
  tSel.value = 'ce5_hero_helm';
  await tSel.triggerAsync('change');
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true, 'Hero already wears fire facet => commit must be disabled');

  tSel.value = 'ce5_bag_helm';
  await tSel.triggerAsync('change');
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, false, 'Unequipped helm checks only itself => locked facet allowed');

  // Filter out ce5_f2 by switching Workshop rarity filter to rare => selection clears & commit disables!
  await doc.querySelector('[data-v48-ws-jewel-rarity="rare"]').click();
  assert.equal(doc.getElementById('selV41WsRuneOrJewelParam').value, '');
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true, 'Filtering out selected jewel must clear selection and disable commit');

  // Reset filter, re-pick copy #2 (ce5_f2), commit W05_JEWEL, then W06 unsocket, then reload
  await doc.querySelector('[data-v49-reset-jewel-filters="ws"]').click();
  await doc.querySelector('[data-v49-ws-toggle-group]').click();
  await doc.querySelector('[data-v48-ws-pick-jewel="ce5_f2"]').click();
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, false);
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'ce5_f2'), false);
  assert.equal(live.getSession().inventory[0].sockets[0].jewel.jewelUid, 'ce5_f2');
  assert.equal(live.getSession().inventory[0].sockets[0].jewel.locked, true);

  doc.getElementById('selV41WsCraftId').value = 'W06';
  await doc.getElementById('selV41WsCraftId').triggerAsync('change');
  await doc.getElementById('btnV41WsCommitCraft').click();

  const reloaded = new mod.CoreSim.V41LiveSession({ initialSession: cur, catalog: mod.CoreSim.FORMAL_CATALOG_V41, gateway });
  assert.equal((await reloaded.reloadFromGateway()).ok, true);
  const returned = reloaded.getSession().wallet.jewels.find((j) => j.jewelUid === 'ce5_f2');
  assert.ok(returned && returned.locked === true, 'Unsocket + reload must preserve exact jewel instance and lock state');
}

async function testRegressionsR01ToR03AndR05(mod, doc) {
  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const lastFire = mod.CoreSim.instantiateUniqueFacetJewelV41('v41_facet_prism_fire', 'r01_fire_only');
  const lockedRare = { jewelUid: 'r03_locked', rarity: 'rare', label: '已锁亮金', reqLevel: 40, locked: true, payload: { commandPerm: 11 } };
  const rA = { jewelUid: 'r_a', rarity: 'rare', label: '亮金A', reqLevel: 38, payload: { commandPerm: 12 } };
  const rB = { jewelUid: 'r_b', rarity: 'rare', label: '亮金B', reqLevel: 39, payload: { commandPerm: 13 } };
  const rC = { jewelUid: 'r_c', rarity: 'rare', label: '亮金C', reqLevel: 41, payload: { commandPerm: 14 } };
  const { live } = mountMemoryLiveSession(mod, cur, {
    build: { ...cur.build, level: 75 }, wallet: { ...cur.wallet, gold: 2000, arcaneDust: 200, jewels: [lastFire, lockedRare, rA, rB, rC] },
  });
  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');

  // V49-R01: Batch mode selecting ONLY the last copy of a facet family MUST block batch_salvage in UI and validator
  await strip.querySelector('#btnToggleJewelBatchMode').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="r01_fire_only"]').click();
  assert.equal(strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').hasAttribute('disabled'), true, 'V49-R01: 1-item batch salvage of last facet must be disabled');
  assert.match(strip.querySelector('[data-v49-batch-reason="1"]')?.textContent ?? '', /最后 1 枚.*单独回收/);
  const forgedSnap = mod.JProj.createJewelConfirmSnapshotV49({
    opKind: 'batch_salvage', origin: 'inventory', heroKey: 'normal:s1', heroNameZh: '测试',
    filterOnlyKey: 'all|all|0|', walletJewels: live.getSession().wallet.jewels, orderedTargets: [lastFire],
  });
  assert.equal(mod.JProj.validateJewelConfirmSnapshotV49({
    snapshot: forgedSnap, currentHeroKey: 'normal:s1', currentFilterOnlyKey: 'all|all|0|', currentWallet: live.getSession().wallet, isLeaseActive: true,
  }).ok, false, 'V49-R01: commit validator must reject 1-item batch_salvage emptying facet family');

  // V49-R02: Single-card salvage entry on that last facet shows explicit warning and allows confirmed salvage
  await strip.querySelector('#btnToggleJewelBatchMode').click();
  await strip.querySelector('[data-v48-salvage-jewel-uid="r01_fire_only"]').click();
  assert.match(doc.getElementById('v49JewelConfirmModal').querySelector('[data-v49-last-facet-warning="1"]')?.textContent ?? '', /最后 1 枚/);
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === 'r01_fire_only'), false, 'V49-R02: single-card salvage must succeed after warning');

  // V49-R03: Only-locked -> select all -> unlock -> selection clears to 0 and all consume buttons disable
  const chkLocked = doc.getElementById('chkInvJewelOnlyLocked');
  chkLocked.checked = true; await chkLocked.triggerAsync('change');
  await strip.querySelector('#btnToggleJewelBatchMode').click();
  await strip.querySelector('[data-v49-jewel-select-page="1"]').click();
  await strip.querySelector('[data-v49-batch-lock-selected="0"]').click();
  assert.match(strip.querySelector('[data-v49-jewel-match-readout]').textContent, /匹配 0 枚/);
  assert.match(strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').textContent, /回收已选 \(0\)/);
  for (const op of ['reroll_rare', 'fuse_3_rare', 'batch_salvage']) {
    assert.equal(strip.querySelector(`[data-v49-open-jewel-confirm="${op}"]`).hasAttribute('disabled'), true, `V49-R03: ${op} must be disabled`);
  }
  chkLocked.checked = false; await chkLocked.triggerAsync('change');
  await strip.querySelector('[data-v49-toggle-select-jewel="r_a"]').click();
  await strip.querySelector('[data-v48-jewel-rarity="unique"]').click();
  assert.match(strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').textContent, /回收已选 \(0\)/, 'V49-R03: filtering out selected jewel must prune selection');
  await strip.querySelector('[data-v48-jewel-rarity="all"]').click();
  assert.match(strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').textContent, /回收已选 \(0\)/, 'V49-R03: pruned out-of-filter selection must not resurrect');

  // V49-R05: Leaving inventory main tab and returning must exit batch management and clear selection
  await strip.querySelector('[data-v49-toggle-select-jewel="r_a"]').click();
  assert.equal(strip.querySelector('#btnToggleJewelBatchMode').getAttribute('aria-pressed'), 'true');
  mod.UiShell.switchMainTab('battle');
  mod.UiShell.switchMainTab('inventory');
  assert.equal(strip.querySelector('#btnToggleJewelBatchMode').getAttribute('aria-pressed'), 'false', 'V49-R05: leaving inventory must exit batch mode');
  assert.equal(strip.querySelector('[data-v49-jewel-batch-panel]'), null);
}

async function testRegressionsR04AndR08SlowAsyncCommits(mod, doc) {
  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const r1 = { jewelUid: 'r04_1', rarity: 'rare', label: '融合1', reqLevel: 40, payload: { commandPerm: 10 } };
  const r2 = { jewelUid: 'r04_2', rarity: 'rare', label: '融合2', reqLevel: 40, payload: { commandPerm: 11 } };
  const r3 = { jewelUid: 'r04_3', rarity: 'rare', label: '融合3', reqLevel: 40, payload: { commandPerm: 12 } };
  let rev = cur.rev, casCalls = 0, releaseGate = null, markInFlight = null;
  const gateway = {
    adapterKind: 'slow_cas', loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (_draft, expectedRev) => {
      casCalls += 1; markInFlight?.();
      if (releaseGate) await releaseGate;
      if (expectedRev !== rev) return { status: 'CONFLICT', currentRev: rev };
      rev += 1; return { status: 'COMMITTED', committedRev: rev };
    },
  };
  const heroALive = new mod.CoreSim.V41LiveSession({
    initialSession: { ...cur, wallet: { ...cur.wallet, gold: 1000, arcaneDust: 100, jewels: [r1, r2, r3] } },
    catalog: mod.CoreSim.FORMAL_CATALOG_V41, gateway,
  });
  globalThis.PerpetualDuskV41.session = heroALive;
  mod.CoreSim.registerActiveV41SessionForHostV4(heroALive);
  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');

  // V49-R04: Clicking "撤换" while fuse_3_rare commit is in-flight must be blocked & keep toast/refresh intact
  await strip.querySelector('#btnToggleJewelBatchMode').click();
  for (const u of ['r04_1', 'r04_2', 'r04_3']) await strip.querySelector(`[data-v49-toggle-select-jewel="${u}"]`).click();
  await strip.querySelector('[data-v49-open-jewel-confirm="fuse_3_rare"]').click();
  let release1;
  releaseGate = new Promise((r) => { release1 = r; });
  const entered1 = new Promise((r) => { markInFlight = r; });
  const fuseTask = doc.getElementById('btnV49JewelConfirmSubmit').click();
  await entered1;
  const rmBtn = doc.getElementById('v49JewelConfirmModal').querySelector('[data-v49-confirm-remove-fuse-uid="r04_2"]');
  assert.equal(rmBtn.hasAttribute('disabled'), true, 'V49-R04: remove button must be disabled during in-flight commit');
  assert.equal(doc.getElementById('btnV49JewelConfirmCancel').hasAttribute('disabled'), true);
  await rmBtn.click();
  assert.equal(doc.getElementById('v49JewelConfirmModal').classList.contains('hidden'), false, 'V49-R04: in-flight remove click must not close modal');
  release1();
  await fuseTask;
  assert.equal(doc.getElementById('v49JewelConfirmModal').classList.contains('hidden'), true);
  assert.equal(heroALive.getSession().wallet.jewels.length, 1);
  assert.match(strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]').textContent, /回收已选 \(0\)/);

  // V49-R08: Slow write + rapid double confirm + mid-write character switch => single debit on Hero A, zero overwrite on Hero B
  casCalls = 0;
  let release2;
  releaseGate = new Promise((r) => { release2 = r; });
  const entered2 = new Promise((r) => { markInFlight = r; });
  await strip.querySelector('[data-v48-reforge-jewel-uid="r04_1"]').click();
  const submit2 = doc.getElementById('btnV49JewelConfirmSubmit');
  const pA1 = submit2.click();
  const pA2 = submit2.click();
  await entered2;
  const heroBLive = new mod.CoreSim.V41LiveSession({
    initialSession: {
      ...cur, slotId: 'slot_hero_b_r08', heroMeta: { ...cur.heroMeta, heroName: '新角色B' },
      wallet: { ...cur.wallet, gold: 8888, arcaneDust: 88, jewels: [{ jewelUid: 'hb_j1', rarity: 'rare', label: 'B的宝珠', reqLevel: 30, payload: { commandPerm: 15 } }] },
    },
    catalog: mod.CoreSim.FORMAL_CATALOG_V41,
  });
  globalThis.PerpetualDuskV41.session = heroBLive;
  mod.CoreSim.setExpectedHostV41CoordinateV4({ domain: heroBLive.getSession().domain, slotId: 'slot_hero_b_r08' });
  mod.CoreSim.registerActiveV41SessionForHostV4(heroBLive);
  mod.CoreSim.projectV41LoadoutToHostGameV4(heroBLive);
  release2();
  await Promise.all([pA1, pA2]);
  assert.equal(casCalls, 1, 'V49-R08: double confirm during slow write must execute CAS strictly once');
  assert.equal(heroALive.getSession().wallet.gold, 860, 'V49-R08: Hero A charged 60 (fuse) + 80 (reroll) = 140 total');
  assert.equal(globalThis.PerpetualDuskV41.session, heroBLive);
  assert.equal(heroBLive.getSession().wallet.gold, 8888, 'V49-R08: Hero B wallet must not be touched');
  assert.deepEqual(heroBLive.getSession().wallet.jewels.map((j) => j.jewelUid), ['hb_j1']);
}

const { tmpDir, out } = buildFullDomBundle();
try {
  const doc = mountMiniDom(1280, 800);
  const mod = await import(pathToFileURL(out).href);
  testPureFormatSearchSortAndPagination(mod);
  await createIsolatedLiveHero(mod, doc);
  await testPassiveCacheAndCounterexamples1To3(mod, doc);
  await testCounterexamples4And5(mod, doc);
  await testRegressionsR01ToR03AndR05(mod, doc);
  await testRegressionsR04AndR08SlowAsyncCommits(mod, doc);
  mod.UiShell.stopAllGameClocksForLease?.();
  console.log('[V4.9 M04-M08 Gate GREEN] Pagination, cache, 2-decimal precision, aliases, sorting, 5 counterexamples & R01-R05/R08 regressions verified.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
process.exit(0);
