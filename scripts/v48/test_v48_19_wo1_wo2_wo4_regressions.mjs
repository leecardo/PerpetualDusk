#!/usr/bin/env node
/**
 * PerpetualDusk V4.8.5 · WO-02 (D15 Auto-Promotion & Settlement Protection) & WO-04 (Jewel Grouping/Filtering/Socket Attributes) Gate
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

function mkWo02Slot(difficulty) {
  return {
    slotId: 'wo02_slot', heroName: '晋升验证先驱', level: 45, xp: 0,
    difficulty,
    unlockedDifficulties: difficulty === 'normal' ? ['normal'] : difficulty === 'nightmare' ? ['normal', 'nightmare'] : ['normal', 'nightmare', 'hell'],
    clearedDifficulties: difficulty === 'normal' ? [] : difficulty === 'nightmare' ? ['normal'] : ['normal', 'nightmare'],
    currentNodeId: 'd15_boss', battleTrackMode: 'expedition', _manualCampHold: false,
    expeditionStreak: 14, dagNodes: [{ nodeId: 'd15_boss', depth: 15, name: '毁灭之王·巴尔', cleared: false, nextNodeIds: [] }],
  };
}

function verifyWo02SettlementRollbackAndGuard(api) {
  const { Game, AutoCruiseCore, advanceExpeditionNodeIfClearedV46, handleWaveDrainedAfterSettleV46, captureWaveProgressV45, queueWaveProgressV45, stepLiveCombatTickV4, V4LiveRuntimeSession } = api;
  AutoCruiseCore.cruiseMode = 'full_auto';
  AutoCruiseCore.wavesClearedInCurrentNode = 1;
  Game.paused = false;
  Game.combat = { tick: 10, enemies: [], _awaitingWaveClearSettle: false, hero: { hp: 100, maxHp: 100, mana: 50, maxMana: 50 } };
  const slNorm = mkWo02Slot('normal');
  const beforeNorm = captureWaveProgressV45(slNorm);
  const advNorm = advanceExpeditionNodeIfClearedV46({}, slNorm, slNorm.dagNodes[0], 1);
  assert.equal(advNorm.autoPromoteTo, 'nightmare');
  assert.equal(slNorm.difficulty, 'normal', 'Must not switch difficulty before cross-store wave settlement commits');
  assert.deepEqual(slNorm.clearedDifficulties, ['normal']);
  assert.deepEqual(slNorm.unlockedDifficulties, ['normal', 'nightmare']);

  Game.combat._awaitingWaveClearSettle = true;
  const rt = new V4LiveRuntimeSession({ accountId: 'wo02' });
  const mockCr = {
    initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slNorm,
    getCurrentDagNode: () => slNorm.dagNodes[0], switchCalls: [],
    switchSlotDifficulty(nextDiff) { this.switchCalls.push(nextDiff); slNorm.difficulty = nextDiff; slNorm.currentNodeId = 'd0_camp'; return true; },
  };
  stepLiveCombatTickV4(mockCr, rt);
  assert.equal(Game.combat.enemies.length, 0, 'Must not spawn duplicate D15 wave while awaiting settlement');
  assert.equal(Game.combat._awaitingWaveClearSettle, true);

  queueWaveProgressV45(slNorm, beforeNorm).abort();
  assert.equal(slNorm.difficulty, 'normal');
  assert.deepEqual(slNorm.clearedDifficulties, []);
  assert.deepEqual(slNorm.unlockedDifficulties, ['normal']);
  assert.equal(slNorm.dagNodes[0].cleared, false);
  handleWaveDrainedAfterSettleV46({ chronicle: mockCr, sess: rt, sl: slNorm, curr: slNorm.dagNodes[0], originDiff: 'normal', autoPromoteTo: 'nightmare', inRealm: false, spawnZoneWave: () => {} });
  assert.equal(mockCr.switchCalls.length, 0, 'Aborted D15 wave must never auto-promote');
  assert.equal(slNorm.difficulty, 'normal');
  assert.equal(Game.combat._awaitingWaveClearSettle, false);
  return { slNorm, rt, mockCr };
}

function verifyWo02AutoPromotionAndSettlementProtection(api) {
  const { Game, AutoCruiseCore, advanceExpeditionNodeIfClearedV46, handleWaveDrainedAfterSettleV46 } = api;
  const { slNorm, rt, mockCr } = verifyWo02SettlementRollbackAndGuard(api);

  AutoCruiseCore.wavesClearedInCurrentNode = 1;
  const advNorm2 = advanceExpeditionNodeIfClearedV46({}, slNorm, slNorm.dagNodes[0], 1);
  assert.equal(advNorm2.autoPromoteTo, 'nightmare');
  Game.combat._awaitingWaveClearSettle = true;
  handleWaveDrainedAfterSettleV46({
    chronicle: mockCr, sess: rt, sl: slNorm, curr: slNorm.dagNodes[0], originDiff: 'normal', autoPromoteTo: advNorm2.autoPromoteTo,
    inRealm: false, spawnZoneWave: () => { throw new Error('Should promote via switchSlotDifficulty, not respawn normal D15'); },
  });
  assert.deepEqual(mockCr.switchCalls, ['nightmare']);
  assert.equal(slNorm.difficulty, 'nightmare');
  assert.equal(slNorm.currentNodeId, 'd0_camp');
  assert.equal(slNorm._manualCampHold, false);
  assert.equal(Game.combat._awaitingWaveClearSettle, false);

  const slNm = mkWo02Slot('nightmare');
  const mockCrNm = {
    switchCalls: [],
    switchSlotDifficulty(nextDiff) { this.switchCalls.push(nextDiff); slNm.difficulty = nextDiff; slNm.currentNodeId = 'd0_camp'; return true; },
  };
  AutoCruiseCore.wavesClearedInCurrentNode = 1;
  const advNm = advanceExpeditionNodeIfClearedV46({}, slNm, slNm.dagNodes[0], 1);
  assert.equal(advNm.autoPromoteTo, 'hell');
  handleWaveDrainedAfterSettleV46({ chronicle: mockCrNm, sess: rt, sl: slNm, curr: slNm.dagNodes[0], originDiff: 'nightmare', autoPromoteTo: advNm.autoPromoteTo, inRealm: false, spawnZoneWave: () => {} });
  assert.deepEqual(mockCrNm.switchCalls, ['hell']);
  assert.equal(slNm.difficulty, 'hell');

  AutoCruiseCore.cruiseMode = 'manual';
  const slMan = mkWo02Slot('normal');
  AutoCruiseCore.wavesClearedInCurrentNode = 1;
  assert.equal(advanceExpeditionNodeIfClearedV46({}, slMan, slMan.dagNodes[0], 1).autoPromoteTo, null);
  assert.deepEqual(slMan.unlockedDifficulties, ['normal', 'nightmare']);

  AutoCruiseCore.cruiseMode = 'full_auto';
  const slHell = mkWo02Slot('hell');
  AutoCruiseCore.wavesClearedInCurrentNode = 1;
  assert.equal(advanceExpeditionNodeIfClearedV46({}, slHell, slHell.dagNodes[0], 1).autoPromoteTo, null);
  assert.deepEqual(slHell.clearedDifficulties, ['normal', 'nightmare', 'hell']);
}

function verifyWo04PureJewelOrganization(api) {
  const jewels = [
    {
      jewelUid: 'j_facet_f1', rarity: 'unique', uniqueJewelFamilyId: 'facet_fire', label: '彩虹刻面·烈焰', reqLevel: 55,
      payload: { globalIncByElement: [0, 0.05, 0, 0, 0, 0], sourcePenetration: [0, 5, 0, 0, 0, 0] },
    },
    {
      jewelUid: 'j_facet_f2', rarity: 'unique', uniqueJewelFamilyId: 'facet_fire', label: '彩虹刻面·烈焰', reqLevel: 55,
      // Reordered payload keys must still stack identically!
      payload: { sourcePenetration: [0, 5, 0, 0, 0, 0], globalIncByElement: [0, 0.05, 0, 0, 0, 0] },
    },
    {
      jewelUid: 'j_facet_f3_diff', rarity: 'unique', uniqueJewelFamilyId: 'facet_fire', label: '彩虹刻面·烈焰', reqLevel: 55,
      payload: { globalIncByElement: [0, 0.04, 0, 0, 0, 0], sourcePenetration: [0, 5, 0, 0, 0, 0] },
    },
    {
      jewelUid: 'j_rare_ias_a', rarity: 'rare', label: '狂热亮金宝珠', reqLevel: 42,
      payload: { globalIasPct: 15, resistances: [0, 12, 12, 12, 12, 12] },
    },
    {
      jewelUid: 'j_rare_ias_b', rarity: 'rare', label: '狂热亮金宝珠', reqLevel: 42,
      payload: { resistances: [0, 12, 12, 12, 12, 12], globalIasPct: 15 },
    },
    {
      jewelUid: 'j_rare_life', rarity: 'rare', label: '坚毅亮金宝珠', reqLevel: 30,
      payload: { flatMaxLife: 60, flatArmor: 80 },
    },
  ];

  const hero = { itemUid: 'h', sockets: [{ kind: 'jewel', jewel: jewels[0] }] };
  const merc = { itemUid: 'm', sockets: [] };
  const families = target => [...api.facetFamiliesForTargetV48(target, [hero], [merc])];
  assert.deepEqual(families(hero), ['facet_fire']);
  assert.deepEqual(families(merc), []);
  assert.deepEqual(families({ ...merc, itemUid: 'bag' }), []);
  assert.deepEqual(families({ ...hero, itemUid: 'stash' }), ['facet_fire']);
  const groups = api.groupJewelsByExactAttributesV48(jewels);
  assert.equal(groups.length, 4, `Expected 4 exact-attribute groups from 6 jewels, got ${groups.length}`);
  const fireStack = groups.find((g) => g.jewelUids.includes('j_facet_f1'));
  assert.deepEqual(fireStack.jewelUids, ['j_facet_f1', 'j_facet_f2']);
  assert.equal(fireStack.count, 2);
  const fireDiff = groups.find((g) => g.jewelUids.includes('j_facet_f3_diff'));
  assert.equal(fireDiff.count, 1, 'Different stat roll must not merge into stack');
  const iasStack = groups.find((g) => g.jewelUids.includes('j_rare_ias_a'));
  assert.deepEqual(iasStack.jewelUids, ['j_rare_ias_a', 'j_rare_ias_b']);
  assert.equal(iasStack.count, 2);

  // Filtering: rarity, stat tag, keyword (zero UID in searchText)
  const onlyUnique = api.projectJewelDrawerV48(jewels, { rarity: 'unique', statTag: 'all', keyword: '' });
  assert.equal(onlyUnique.matchedJewels, 3);
  assert.equal(onlyUnique.filteredGroups.length, 2);
  const speedOnly = api.projectJewelDrawerV48(jewels, { rarity: 'all', statTag: 'speed', keyword: '' });
  assert.equal(speedOnly.matchedJewels, 2);
  const kwFire = api.projectJewelDrawerV48(jewels, { rarity: 'all', statTag: 'all', keyword: '火焰' });
  assert.equal(kwFire.matchedJewels, 5, 'Merged all-resist jewels must still match individual Fire stat search');
  const kwFireDmg = api.projectJewelDrawerV48(jewels, { rarity: 'all', statTag: 'all', keyword: '火焰伤害' });
  assert.equal(kwFireDmg.matchedJewels, 3);
  const kwUid = api.projectJewelDrawerV48(jewels, { rarity: 'all', statTag: 'all', keyword: 'j_rare_ias_b' });
  assert.equal(kwUid.matchedJewels, 0, 'Internal jewelUid must never appear in search index');
}

function mountMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._wo04Patched) {
    proto._wo04Patched = true;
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
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k), clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 WO04Audit' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement; globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx.document;
}

async function verifyArmedJewelSalvageGuards(doc, strip, live, sampleRare) {
  await strip.querySelector('#btnToggleJewelBatchMode').click();
  const modal = doc.getElementById('v49JewelConfirmModal');
  const openBatchConfirm = () => strip.querySelector('[data-v49-open-jewel-confirm="batch_salvage"]');
  const search = doc.getElementById('inpInvJewelSearch');

  // 1) Filter change clears selection & closes pending confirmation
  await strip.querySelector('[data-v49-toggle-select-jewel="j_r1"]').click();
  await openBatchConfirm().click();
  assert.equal(modal.classList.contains('hidden'), false);
  assert.match(modal.textContent, /确认回收/);
  search.value = '狂热';
  await search.triggerAsync('input');
  assert.equal(modal.classList.contains('hidden'), true, 'Filter change must invalidate pending confirmation');
  await strip.querySelector('#btnClearInvJewelSearch').click();

  // 2) Settlement lock change between preview and confirm rejects stale confirmation without salvaging
  const lock = (locked) => live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: live.getSession().rev, jewelUids: ['j_u2'], locked });
  await strip.querySelector('[data-v49-jewel-select-excess-facets]').click();
  await openBatchConfirm().click();
  assert.equal(modal.classList.contains('hidden'), false);
  assert.ok((await lock(true)).ok);
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.equal(modal.classList.contains('hidden'), true);
  assert.deepEqual(live.getSession().wallet.jewels.map((j) => j.jewelUid), ['j_u1', 'j_u2', 'j_r1']);
  assert.ok((await lock(false)).ok);

  // 3) Newly settled drop between preview and confirm invalidates stale confirmation
  await strip.querySelector('[data-v49-jewel-clear-selection]').click();
  await strip.querySelector('[data-v49-toggle-select-jewel="j_r1"]').click();
  await openBatchConfirm().click();
  const beforeDrop = live.getSession();
  const afterDrop = { ...beforeDrop.wallet, jewels: [...beforeDrop.wallet.jewels, { ...sampleRare, jewelUid: 'new_drop' }] };
  const getSession = live.getSession;
  try {
    live.getSession = () => ({ ...beforeDrop, wallet: afterDrop });
    await doc.getElementById('btnV49JewelConfirmSubmit').click();
    assert.equal(modal.classList.contains('hidden'), true);
  } finally {
    live.getSession = getSession;
  }
  assert.equal(live.getSession().rev, beforeDrop.rev);
  await strip.querySelector('#btnToggleJewelBatchMode').click();
}

async function exerciseWo04DomFlow(mod, doc) {
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  doc.getElementById('inpV41HeroName').value = '宝珠整理师';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '1A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const armorBase = mod.CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'normal');
  const armor = {
    ...mod.CoreSim.createVendorBaseItemV41({ itemUid: 'wo04_armor', baseId: armorBase.baseId, itemLevel: 60, guaranteedOpenSockets: 2 }),
    rarity: 'rare',
  };
  const jewels = [
    { jewelUid: 'j_u1', rarity: 'unique', uniqueJewelFamilyId: 'facet_fire', label: '彩虹刻面·烈焰', reqLevel: 55, payload: { globalIncByElement: [0, 0.05, 0, 0, 0, 0], sourcePenetration: [0, 5, 0, 0, 0, 0] } },
    { jewelUid: 'j_u2', rarity: 'unique', uniqueJewelFamilyId: 'facet_fire', label: '彩虹刻面·烈焰', reqLevel: 55, payload: { globalIncByElement: [0, 0.05, 0, 0, 0, 0], sourcePenetration: [0, 5, 0, 0, 0, 0] } },
    { jewelUid: 'j_r1', rarity: 'rare', label: '狂热亮金宝珠', reqLevel: 40, payload: { globalIasPct: 15, flatMaxLife: 50 } },
  ];
  let rev = cur.rev;
  const live = new mod.CoreSim.V41LiveSession({
    initialSession: { ...cur, build: { ...cur.build, level: 70 }, inventory: [armor], wallet: { ...cur.wallet, jewels } },
    catalog: mod.CoreSim.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: 'memory_cas', loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }),
      commitEnvelopeCas: async (_d, expectedRev) => expectedRev === rev ? { status: 'COMMITTED', committedRev: ++rev } : { status: 'CONFLICT', currentRev: rev },
    },
  });
  globalThis.PerpetualDuskV41.session = live;
  mod.CoreSim.registerActiveV41SessionForHostV4(live);

  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');
  assert.ok(strip.textContent.includes('持有 3 枚'), `Expected concise 3 jewels summary: ${strip.textContent}`);
  assert.ok(!strip.textContent.includes('j_u1') && !strip.textContent.includes('j_r1'), 'Jewel UID must never appear in visible text');
  assert.ok(strip.querySelector('[data-v48-jewel-stack-count="2"]'), 'Identical facets must show ×2 stack badge');
  assert.equal(strip.querySelectorAll('[data-v48-jewel-group-count]').length, 2);

  await verifyArmedJewelSalvageGuards(doc, strip, live, jewels[2]);
  await strip.querySelector('[data-v48-jewel-rarity="rare"]').click();
  assert.equal(strip.querySelectorAll('[data-v48-jewel-group-count]').length, 1);
  assert.ok(strip.textContent.includes('匹配 1 枚'));
  await strip.querySelector('[data-v48-jewel-rarity="all"]').click();

  // Expand ×2 duplicate facet group to manage individual copies by index (no global stack toggle)
  await strip.querySelector('[data-v49-toggle-group-expand]').click();
  assert.equal(strip.querySelectorAll('[data-v49-group-member-index]').length, 2);
  await strip.querySelector('[data-v48-socket-jewel-uid="j_u2"]').click();
  assert.equal(doc.getElementById('selV41WsCraftId').value, 'W05_JEWEL');
  const jSel = doc.getElementById('selV41WsRuneOrJewelParam');
  assert.equal(jSel.value, 'jewel:j_u2');

  const tSel = doc.getElementById('selV41WsTargetItem');
  tSel.value = 'wo04_armor';
  await tSel.triggerAsync('change');
  const sub = doc.getElementById('v41WsDynamicSubBench');
  assert.ok(sub.querySelector('[data-v48-ws-selected-jewel="j_u2"]'), 'Workshop sub-bench must show selected copy #2 preview');
  assert.ok(sub.textContent.includes('火焰伤害') && sub.textContent.includes('无视敌人'));
  assert.ok(!sub.textContent.includes('j_u2'), 'Workshop preview must not expose internal jewelUid');

  const sockRes = await live.commitIntent({
    kind: 'socket_item_v41', expectedRev: live.getSession().rev, itemUid: 'wo04_armor', insert: { kind: 'jewel', jewelUid: 'j_u2' },
  });
  assert.equal(sockRes.ok, true);
  assert.deepEqual(live.getSession().wallet.jewels.map((j) => j.jewelUid), ['j_u1', 'j_r1']);
  await mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  await strip.querySelector('[data-v48-salvage-jewel-uid="j_r1"]').click();
  await doc.getElementById('btnV49JewelConfirmSubmit').click();
  assert.deepEqual(live.getSession().wallet.jewels.map((j) => j.jewelUid), ['j_u1']);
}

async function verifyWo04UiDomEndToEnd() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-wo04-'));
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
    await exerciseWo04DomFlow(mod, doc);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/hostSession/liveDefenseTacticalHelpersV46';
  export * from './src/core-sim/v4/hostSession/onlineWaveProgressV45';
  export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
  export * from './src/core-sim/v4/hostSession/v4LiveSession';
  export * from './src/ui-shell/controllers/v48JewelOrganizationUi';
`);
try {
  verifyWo02AutoPromotionAndSettlementProtection(api);
  verifyWo04PureJewelOrganization(api);
} finally {
  cleanup();
}
await verifyWo04UiDomEndToEnd();
console.log('[V4.8.5 WO-02 & WO-04 Gate GREEN] D15 auto-promotion + settlement rollback protection + exact-attribute jewel stacking/filtering/workshop attribute display ALL PASSED.');
process.exit(0);
