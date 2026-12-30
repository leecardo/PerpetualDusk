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

function buildAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v45-07-'));
  const entryTs = path.join(tmpDir, 'entry.ts');
  const stubMjs = path.join(tmpDir, 'stub.mjs');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(stubMjs, 'export const INLINE_SPRITE_URIS = {}; export default INLINE_SPRITE_URIS;\n');
  fs.writeFileSync(
    entryTs,
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};
export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};
export * as RenderStage from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};
export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};
export * as InvCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainInventoryController.ts'))};
export * as GrailCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v44GrailAndCodexLoopUi.ts'))};
`,
  );
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022', `--outfile=${outMjs}`,
      '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubMjs}`,
      `--alias:dompurify=${path.join(ROOT, 'scripts/v41/mini_dom_purify_stub.mjs')}`,
    ],
    { stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function mountMiniDomWithRafTracker() {
  const proto = MiniElement.prototype;
  if (!proto._v4507Patched) {
    proto._v4507Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 390, bottom: 300, width: 390, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
    proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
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
  const ctx = createIsolatedViewportContext('', 390, 844);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, 390, 844);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4507Gate' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  const activeRafs = new Set();
  let nextRaf = 1;
  globalThis.requestAnimationFrame = () => { const id = nextRaf++; activeRafs.add(id); return id; };
  globalThis.cancelAnimationFrame = (id) => { activeRafs.delete(id); };
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1.5, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    scrollY: 0, scrollTo(_x, y) { this.scrollY = Number(y) || 0; }, confirm: () => true,
  });
  return { doc: ctx.document, activeRafs };
}

async function testThreeStageSwitchingTimersAndPauseSingleClick(mod, doc, activeRafs) {
  const { CoreSim, RenderStage, UiShell } = mod;
  const sb = RenderStage.RealStageBridge;

  // 1. Repeatedly cycle all 3 stages: hd2d_diorama -> fc_8bit -> text_gothic x2
  const seq = ['hd2d_diorama', 'fc_8bit', 'text_gothic', 'hd2d_diorama', 'fc_8bit', 'text_gothic'];
  for (const tier of seq) {
    sb.applyThemeToDom(tier, false);
    assert.equal(sb.tier, tier);
    assert.equal(doc.documentElement.getAttribute('data-ui-theme'), tier);
    if (tier === 'fc_8bit') {
      assert.equal(Number.isInteger(sb.getEffectiveStageDpr()), true, 'fc_8bit must use integer DPR');
    }
    if (tier === 'text_gothic') {
      assert.equal(sb.isVsyncActivelyDriving(), false, 'text_gothic must disable VSync battle stepping');
    }
  }

  // 2. Repeated startLoopOnce & restartLoopTimer must never leak duplicate RAFs or intervals.
  sb.applyThemeToDom('hd2d_diorama', false);
  for (let i = 0; i < 4; i++) {
    sb.startLoopOnce();
    UiShell.restartLoopTimer();
  }
  assert.equal(activeRafs.size, 1, `expected exactly 1 active RAF after repeated startLoopOnce, got ${activeRafs.size}`);
  assert.ok(CoreSim.Game.timerId !== null);

  // 3. Repeated tab transitions & single pause button click must toggle pause exactly ONCE (no duplicate listeners).
  for (let r = 0; r < 3; r++) {
    for (const tab of ['inventory', 'workshop', 'codex', 'grail', 'battle']) {
      UiShell.switchMainTab(tab);
    }
  }
  CoreSim.Game.paused = false;
  await doc.getElementById('btnTogglePause').click();
  assert.equal(CoreSim.Game.paused, true, 'single click must pause once (not double-toggle)');
  const tickPaused = CoreSim.Game.combat.tick;
  CoreSim.Stage8Runtime.stepFromVsync(50000);
  CoreSim.Stage8Runtime.stepFromVsync(50200);
  assert.equal(CoreSim.Game.combat.tick, tickPaused, 'paused engine must advance 0 ticks');
  await doc.getElementById('btnTogglePause').click();
  assert.equal(CoreSim.Game.paused, false, 'second single click must resume once');
}

async function testDefeatPrepRetryAndHuntCancelSingleExec(mod, doc) {
  const { CoreSim, GrailCtrl } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const sl = cr.getActiveSlot();
  const d1 = sl.dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);

  // Normal defeat -> prep -> failed retry preserves report -> single click retry executes advanceToDagNode ONCE.
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl, frame: CoreSim.Game.combat.tick,
    element: 'light', mitigatedDamage: 480, sourceName: '电鬼', affixIds: ['conviction_aura'],
  });
  cr.settleDefeat('电鬼');
  await doc.querySelector('[data-v44-defeat-act="filter_inv_res"]').click();
  assert.equal(CoreSim.Game.activeTab, 'inventory');
  assert.equal(doc.getElementById('v44CrossPageDefeatRetryBar').classList.contains('hidden'), false);
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  await doc.querySelector('[data-v44-defeat-act="goto_altar_gem"]').click();
  assert.equal(CoreSim.Game.activeTab, 'workshop');
  assert.equal(CoreSim.Game.workshopTab, 'runeword');

  const origAdv = cr.advanceToDagNode.bind(cr);
  cr.advanceToDagNode = () => false;
  await doc.querySelector('[data-v44-defeat-act="retry_origin"]').click();
  assert.ok(CoreSim.getLastDefeatPostMortemHostV44(cr), 'failed retry must keep defeat report');

  let retryCalls = 0;
  cr.advanceToDagNode = (...args) => { retryCalls += 1; return origAdv(...args); };
  await doc.querySelector('[data-v44-defeat-act="retry_origin"]').click();
  cr.advanceToDagNode = origAdv;
  assert.equal(retryCalls, 1, 'single retry click must invoke advanceToDagNode exactly once');
  assert.equal(CoreSim.getLastDefeatPostMortemHostV44(cr), null);
  assert.equal(sl.currentNodeId, d1.nodeId);

  // Hunt cancel must close modal without mutating difficulty, streak, trackMode, or node.
  sl.unlockedDifficulties = ['normal', 'nightmare'];
  sl.difficulty = 'nightmare';
  sl.expeditionStreak = 7;
  sl.battleTrackMode = 'expedition';
  const nodeBefore = sl.currentNodeId;
  assert.equal(GrailCtrl.executeGrailWaypointHuntV44({
    wpId: 'wp_a1_crypt', recDiff: 'normal', wpLabelZh: '第1幕 · 墓穴', catalogId: 'cat_1', itemLabelZh: '追猎目标',
  }), false);
  assert.ok(doc.getElementById('v44GrailDiffConfirmDialog'));
  await doc.querySelector('[data-v44-grail-confirm-cancel]').click();
  assert.equal(sl.difficulty, 'nightmare');
  assert.equal(sl.expeditionStreak, 7);
  assert.equal(sl.battleTrackMode, 'expedition');
  assert.equal(sl.currentNodeId, nodeBefore);
}

async function testFilteredBatchPartialFailureAnd500StashPerf(mod, doc) {
  const { CoreSim, InvCtrl } = mod;
  const v41 = globalThis.PerpetualDuskV41.session;
  const ad = globalThis.PerpetualDuskV41.storageAdapter;
  const swordBase = CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('mainHand') && !b.twoHanded);
  const helmBase = CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('helm'));
  assert.ok(swordBase && helmBase);

  // Seed 499 items in shared stash + 4 items in bag using real engine-minted bases.
  const sInit = v41.getSession();
  const coord = { accountId: sInit.accountId, domain: sInit.domain, slotId: sInit.slotId };
  const richDraft = CoreSim.toEnvelopeDraftV41({ ...sInit, wallet: { ...sInit.wallet, gold: 50000 } }, sInit.rev + 1);
  assert.equal((await ad.commitSlotCas(coord, richDraft, { expectedRev: sInit.rev })).status, 'COMMITTED');
  await v41.reloadFromGateway();
  assert.equal((await v41.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: v41.getSession().rev, baseId: swordBase.baseId, guaranteedOpenSockets: 0 })).ok, true);
  assert.equal((await v41.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: v41.getSession().rev, baseId: helmBase.baseId, guaranteedOpenSockets: 0 })).ok, true);
  const s0 = v41.getSession();
  const [tplSword, tplHelm] = s0.inventory.slice(-2);
  const stash499 = Array.from({ length: 499 }, (_, i) => ({ ...tplSword, itemUid: `v45_st_${i}` }));
  const bag4 = [
    { ...tplSword, itemUid: 'v45_bg_1' },
    { ...tplSword, itemUid: 'v45_bg_2' },
    { ...tplSword, itemUid: 'v45_bg_3' },
    { ...tplHelm, itemUid: 'v45_bg_other' },
  ];
  const seedDraft = CoreSim.toEnvelopeDraftV41({ ...s0, inventory: bag4, stash: stash499 }, s0.rev + 1);
  const seedRes = await ad.commitSlotCas(coord, seedDraft, { expectedRev: s0.rev });
  assert.equal(seedRes.status, 'COMMITTED', seedRes.errorCode);
  await v41.reloadFromGateway();

  // 1. Filtered bag -> stash partial failure (499/500 capacity allows exactly 1 of 3 selected).
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'bag', searchKw: swordBase.label });
  await doc.getElementById('btnToggleInvMultiSelect').click();
  await doc.getElementById('btnV41MultiSelectPage').click();
  const commit = v41.commitIntent.bind(v41);
  const initialRev = v41.getSession().rev;
  let attempts = 0;
  v41.commitIntent = async () => { attempts++; return { ok: false, errorCode: 'REV_CONFLICT' }; };
  await doc.getElementById('btnV41MultiMoveContainer').click();
  assert.equal(attempts, 1, 'A storage failure must not trigger individual retries');
  assert.equal(v41.getSession().rev, initialRev);
  v41.commitIntent = commit;
  await doc.getElementById('btnV41MultiLockAll').click();
  assert.equal(v41.getSession().rev, initialRev + 1, 'Three locks must commit together');
  assert.ok(v41.getSession().inventory.slice(0, 3).every(it => it.locked));
  await doc.getElementById('btnV41MultiLockAll').click();
  assert.equal(v41.getSession().rev, initialRev + 1, 'Already locked selection needs no write');
  await doc.getElementById('btnV41MultiUnlockAll').click();
  assert.equal(v41.getSession().rev, initialRev + 2);
  assert.ok(v41.getSession().inventory.every(it => !it.locked));
  await doc.getElementById('btnV41MultiMoveContainer').click();
  await v41.waitForPendingWrites();
  const afterDep1 = (await ad.loadSlot(coord)).envelope;
  const afterDep2 = (await ad.loadSlot(coord)).envelope;
  assert.deepEqual(afterDep1, afterDep2);
  assert.equal(afterDep1.stash.length, 500, 'partial deposit must fill stash from 499 to exact 500');
  assert.equal(afterDep1.inventory.length, 3, '2 failed items + 1 unfiltered item must stay safely in bag');
  const allUidsDep = [...afterDep1.inventory, ...afterDep1.stash].map((x) => x.itemUid);
  assert.equal(new Set(allUidsDep).size, 503, 'zero item loss and zero duplicate UIDs after partial deposit');

  // 2. 500-item full stash render must NOT trigger per-item full compilation (dryRunIntent === 0, cached getter << 500).
  let dryRunCalls = 0;
  let getterCalls = 0;
  const origDryRun = v41.dryRunIntent.bind(v41);
  const origGetComp = v41.getCompiledLoadout.bind(v41);
  v41.dryRunIntent = (...args) => { dryRunCalls += 1; return origDryRun(...args); };
  v41.getCompiledLoadout = (...args) => { getterCalls += 1; return origGetComp(...args); };
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'stash', clearFilters: true });
  v41.dryRunIntent = origDryRun;
  v41.getCompiledLoadout = origGetComp;
  assert.ok(dryRunCalls <= 4, `500-item stash list render must only compile focused L3 item, not per-item (got ${dryRunCalls})`);
  assert.ok(getterCalls < 50, `500-item stash render must not loop compiled getter per item (got ${getterCalls})`);

  // 3. Stash -> bag partial failure (fill bag to 47/48, select stash page -> single click moves exact 1 to 48/48).
  const cur = v41.getSession();
  const bag47 = Array.from({ length: 47 }, (_, i) => ({ ...tplHelm, itemUid: `v45_b47_${i}` }));
  assert.equal((await ad.commitSlotCas(coord, CoreSim.toEnvelopeDraftV41({ ...cur, inventory: bag47 }, cur.rev + 1), { expectedRev: cur.rev })).status, 'COMMITTED');
  await v41.reloadFromGateway();
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'stash', searchKw: swordBase.label });
  await doc.getElementById('btnV41MultiSelectPage').click();
  await doc.getElementById('btnV41MultiMoveContainer').click();
  await v41.waitForPendingWrites();
  const afterW1 = (await ad.loadSlot(coord)).envelope;
  const afterW2 = (await ad.loadSlot(coord)).envelope;
  assert.deepEqual(afterW1, afterW2);
  assert.equal(afterW1.inventory.length, 48, 'partial withdraw must fill bag from 47 to exact 48');
  assert.equal(afterW1.stash.length, 499, 'only 1 item moved out of 500-stash, failed items preserved');
  const allUidsW = [...afterW1.inventory, ...afterW1.stash].map((x) => x.itemUid);
  assert.equal(new Set(allUidsW).size, 547, 'zero item loss and zero duplicate UIDs after partial withdraw');
}

async function main() {
  const { doc, activeRafs } = mountMiniDomWithRafTracker();
  const { tmpDir, outMjs } = buildAppBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = '舞台交互先驱';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    await testThreeStageSwitchingTimersAndPauseSingleClick(mod, doc, activeRafs);
    await testDefeatPrepRetryAndHuntCancelSingleExec(mod, doc);
    await testFilteredBatchPartialFailureAnd500StashPerf(mod, doc);
    console.log('PASS M02-05 V45-07: 3-stage switching, timer/listener single-exec, defeat retry, hunt cancel, filtered partial batch failure & 500-stash perf');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
