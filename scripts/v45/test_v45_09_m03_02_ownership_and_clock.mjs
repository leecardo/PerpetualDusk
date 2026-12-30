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

function buildBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v45-09-'));
  const entryTs = path.join(tmpDir, 'entry.ts');
  const stubMjs = path.join(tmpDir, 'stub.mjs');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(stubMjs, 'export const INLINE_SPRITE_URIS = {}; export default INLINE_SPRITE_URIS;\n');
  fs.writeFileSync(
    entryTs,
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};
export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};
export * as Storage from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/index.ts'))};
export * as RenderStage from ${JSON.stringify(path.join(ROOT, 'src/render-stage/stageBridge.ts'))};
export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};
export * as LeaseUi from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41TabLeaseUiController.ts'))};
export * as OfflineRt from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/offlineLiveRuntimeV42.ts'))};
`,
  );
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022', `--outfile=${outMjs}`,
      '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubMjs}`,
      '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
    ],
    { stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

function setupMiniDomWithControllableClock() {
  const proto = MiniElement.prototype;
  if (!proto._v4509Patched) {
    proto._v4509Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 960, bottom: 272, width: 960, height: 272, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
  }
  const ctx = createIsolatedViewportContext('', 960, 720);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, 960, 720);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 V4509' } });
  globalThis.Image = class {};
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  let nowMs = 10000;
  const origPerfNow = performance.now.bind(performance);
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => nowMs });
  const rafQueue = new Map();
  let nextRaf = 1;
  globalThis.requestAnimationFrame = (cb) => { const id = nextRaf++; rafQueue.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = (id) => { rafQueue.delete(id); };
  const docListeners = new Map();
  const winListeners = new Map();
  const addMap = (m, ev, fn) => { if (!m.has(ev)) m.set(ev, []); m.get(ev).push(fn); };
  ctx.document.hidden = false;
  ctx.document.addEventListener = (ev, fn) => addMap(docListeners, ev, fn);
  ctx.document.dispatchEvent = (ev) => { for (const fn of (docListeners.get(ev.type) || [])) fn(ev); };
  ctx.window.addEventListener = (ev, fn) => addMap(winListeners, ev, fn);
  ctx.window.dispatchEvent = (ev) => { for (const fn of (winListeners.get(ev.type) || [])) fn(ev); };
  globalThis.document = ctx.document;
  globalThis.CSS ??= { escape: String };
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return {
    doc: ctx.document,
    rafQueue,
    getNow: () => nowMs,
    setNow: (v) => { nowMs = v; },
    stepRaf: () => {
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(nowMs);
    },
    restoreClock: () => { Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: origPerfNow }); },
  };
}

function makeMemorySharedStore(Storage) {
  const banks = { A: null, B: null };
  const innerV4 = {
    adapterKind: 'indexeddb',
    async loadSlot() { return { status: 'NOT_FOUND', mode: 'empty_init', envelope: null, recoverableBackupRev: null }; },
    async commitSlotCas() { return { status: 'CONFLICT' }; },
    async restoreVerifiedBackup() { return { status: 'NOT_FOUND', mode: 'empty_init', envelope: null, recoverableBackupRev: null }; },
    async freezeExpertPermadeath() { return { status: 'CONFLICT' }; },
    async exportWholeSaveJson() { return ''; },
    async importWholeSaveJson() { return { status: 'CONFLICT' }; },
    async readRollingBankV4(_a, tag) { return banks[tag]; },
    async writeRollingBankV4(_a, tag, raw) { banks[tag] = raw; return true; },
    async wipeRollingBanksV4() { banks.A = null; banks.B = null; return true; },
  };
  const innerV41 = new Storage.MemoryV41StorageAdapter();
  return { banks, innerV4, innerV41 };
}

function bindGuardedStack(Storage, shared, gate) {
  const v41 = Storage.createGuardedV41StorageAdapter(shared.innerV41, gate);
  const host = Storage.createV4BackedPlatformStorageAdapter(
    Storage.createGuardedV4StorageAdapter(shared.innerV4, gate),
    { accountId: 'local_pioneer', writeGate: gate, receipts: v41 },
  );
  return { host, v41 };
}

async function testClock01HiddenRafAndForegroundCatchup(mod, env) {
  const { CoreSim, RenderStage, UiShell, LeaseUi } = mod;
  const { Game, Stage8Runtime, ChronicleRuntime } = CoreSim;
  const sb = RenderStage.RealStageBridge;

  // Mount minimal app shell so offlineModalBody exists, then bind Stage8 UI events
  env.doc.body.innerHTML = UiShell.renderAppShellSsrHtml();
  Stage8Runtime.bindStage8Events();
  const campEl = env.doc.getElementById('campfireHallModal');
  if (campEl) campEl.classList.add('hidden');

  let tickCalls = 0;
  const origBridge = CoreSim.getStageFacadeHostBridgeV4();
  CoreSim.bindStageFacadeHostBridgeV4({
    getChronicle: () => ChronicleRuntime,
    stepTick: () => { tickCalls += 1; Game.combat.tick = (Game.combat.tick || 0) + 1; },
    spawnWave: () => {},
  });
  const origBegin = ChronicleRuntime.beginOfflineInterval;
  const origAccrue = ChronicleRuntime.accrueOfflineSecondsFromClockGap;
  let beginCount = 0;
  let accrueCount = 0;
  ChronicleRuntime.initialized = true;
  ChronicleRuntime.beginOfflineInterval = async () => { beginCount += 1; };
  ChronicleRuntime.accrueOfflineSecondsFromClockGap = async () => { accrueCount += 1; };

  try {
    Game.paused = false;
    Game.speedMult = 1;
    Game.activeTab = 'battle';
    sb.pausedByTabLease = false;
    sb.tier = 'hd2d_diorama';
    env.doc.hidden = false;
    env.setNow(10000);
    Stage8Runtime.restartAntiThrottleClock();
    sb.startLoopOnce();

    // Foreground normal run: +160ms -> 4 ticks at 1x (40ms/tick)
    tickCalls = 0;
    env.setNow(10160);
    env.stepRaf();
    assert.equal(tickCalls, 4, `foreground 160ms should advance 4 ticks, got ${tickCalls}`);

    // Hide page -> visibilitychange -> queued rAF fires while hidden
    env.doc.hidden = true;
    env.doc.dispatchEvent({ type: 'visibilitychange' });
    assert.equal(beginCount, 1, 'visibilitychange hidden should fire beginOfflineInterval once');

    tickCalls = 0;
    env.setNow(10320);
    env.stepRaf();
    assert.equal(tickCalls, 0, `CLOCK-01: hidden rAF must advance 0 combat ticks, got ${tickCalls}`);

    // Stay hidden 60s -> return visible -> first foreground frame at +16ms must NOT leak 5 phantom ticks
    env.setNow(70320);
    env.doc.hidden = false;
    env.doc.dispatchEvent({ type: 'visibilitychange' });
    assert.equal(accrueCount, 1, 'visibilitychange visible should fire accrueOfflineSecondsFromClockGap once');

    tickCalls = 0;
    env.setNow(70336);
    env.stepRaf();
    assert.equal(tickCalls, 0, `CLOCK-01: +16ms after 60s background return must not execute phantom catch-up ticks, got ${tickCalls}`);

    env.setNow(70360);
    env.stepRaf();
    assert.equal(tickCalls, 1, `foreground +40ms after resume should execute exactly 1 real tick, got ${tickCalls}`);

    // Lease stopAllGameClocksForLease must actually invoke Stage8Runtime.stopAntiThrottleClock
    assert.equal(typeof Stage8Runtime.stopAntiThrottleClock, 'function', 'CLOCK-01: Stage8Runtime.stopAntiThrottleClock must exist');
    LeaseUi.stopAllGameClocksForLease();
    assert.equal(Stage8Runtime._vsyncLastMs, 0, 'stopAllGameClocksForLease must clear _vsyncLastMs');
    assert.equal(Stage8Runtime._vsyncAccumMs, 0, 'stopAllGameClocksForLease must clear _vsyncAccumMs');

    // CLOCK-02: duplicate bindStage8Events must not double-bind visibilitychange listeners
    const counters = { get begin() { return beginCount; }, set begin(v) { beginCount = v; }, get accrue() { return accrueCount; }, set accrue(v) { accrueCount = v; } };
    assertClock02BindIdempotency(Stage8Runtime, sb, LeaseUi, env, counters);
  } finally {
    sb.stopLoopForTabLease();
    CoreSim.bindStageFacadeHostBridgeV4(origBridge);
    ChronicleRuntime.beginOfflineInterval = origBegin;
    ChronicleRuntime.accrueOfflineSecondsFromClockGap = origAccrue;
  }
}

function assertClock02BindIdempotency(Stage8Runtime, sb, LeaseUi, env, counters) {
  const catchBefore = Stage8Runtime.catchUpCount || 0;
  counters.begin = 0;
  counters.accrue = 0;
  Stage8Runtime.bindStage8Events();
  sb.pausedByTabLease = false;
  LeaseUi.resetTabLeaseUiControllerForTest();
  env.doc.hidden = true;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  env.doc.hidden = false;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(counters.begin, 1, `CLOCK-02: duplicate bindStage8Events caused ${counters.begin} beginOfflineInterval calls`);
  assert.equal(counters.accrue, 1, `CLOCK-02: duplicate bindStage8Events caused ${counters.accrue} accrue calls`);
  assert.equal((Stage8Runtime.catchUpCount || 0) - catchBefore, 1, 'CLOCK-02: catchUpCount must increment by 1');
}

function makeStarterBuild(primaryMasteryId = '4A') {
  return {
    level: 20, normalMilestonesCleared: 3, primaryClassId: 'c4_bloodsworn', primaryMasteryId,
    primaryPoints: { P: 5, Q: 5, T: 5, U: 5 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 30, dex: 30, vit: 20, ene: 10 }, activeSlotReplacements: [],
  };
}

function mintFullStashItems(CoreSim, count, seedStart = 1) {
  const s0 = CoreSim.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'mint_src',
    heroName: 'Mint', build: makeStarterBuild('4A'), seed: 99, createdLogicalMs: 1000,
  });
  const buy = CoreSim.planIntentV41(
    { ...s0, wallet: { ...s0.wallet, gold: 999999 } },
    { kind: 'buy_vendor_base_v41', expectedRev: 0, baseId: CoreSim.ALL_90_ITEM_BASES_V41[0].baseId, guaranteedOpenSockets: 0 },
    CoreSim.FORMAL_CATALOG_V41,
  );
  assert.equal(buy.ok, true);
  const tmpl = buy.candidateSession.inventory[0];
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({ ...tmpl, itemUid: `v45_stash_${seedStart + i}`, locked: false });
  }
  return out;
}

async function setupTwoSlotLeaseFixture(mod) {
  const { CoreSim, Storage } = mod;
  const { ChronicleRuntime } = CoreSim;
  const shared = makeMemorySharedStore(Storage);
  const gate1 = new Storage.TabLeaseWriteGateV41();
  const owner1 = new Storage.TabLeaseOwnerScopeV41({ ownerId: 'own_1', tabId: 'tab_1' });
  owner1.setPhase('ACTIVE');
  gate1.bindOwnerScope(owner1);
  const stack1 = bindGuardedStack(Storage, shared, gate1);
  CoreSim.bindShellLeaseHooksV4({
    beginOperation: (label) => gate1.getActiveOwnerScope()?.registerOperation(label) ?? null,
    isActiveForNewWork: () => Boolean(gate1.getActiveOwnerScope()?.isValid() && gate1.getActiveOwnerScope()?.getPhase() === 'ACTIVE'),
    isFinalSaveActive: () => Boolean(gate1.getActiveOwnerScope()?.canWrite({ isFinalSave: true })),
    runWithinInitialLoad: (fn) => gate1.getActiveOwnerScope()?.runWithinInitialLoad(fn) ?? fn(),
    runWithinDrainTask: (id, fn) => gate1.getActiveOwnerScope()?.runWithinDrainTask(id, fn) ?? fn(),
    captureWriteValidityCheck: () => {
      const s = gate1.getActiveOwnerScope();
      return s && s.isValid() ? () => s === gate1.getActiveOwnerScope() && s.isValid() : null;
    },
  });
  assert.equal((await ChronicleRuntime.init(stack1.host)).ok, true);
  const slotA = ChronicleRuntime.createNewCharacterSlot({ heroName: '英雄甲', realm: 'softcore', primaryMastery: 'storm_sorcery', secondaryMastery: 'horadric_arcanist' });
  const slotB = ChronicleRuntime.createNewCharacterSlot({ heroName: '专家乙', realm: 'hardcore', primaryMastery: 'zealot_penitent', secondaryMastery: 'holy_crusader' });
  slotA._v41SlotId = 'v41_normal_slot_1'; slotA._v41CreatedLogicalMs = 7001;
  slotB._v41SlotId = 'v41_expert_slot_1'; slotB._v41CreatedLogicalMs = 7002;
  slotB.currentNodeId = slotB.dagNodes[1].nodeId; slotB._manualCampHold = false;

  const mkLive = async (domain, slotId, heroName, build, seed, createdMs, extra = {}) => {
    const base = { ...CoreSim.createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain, slotId, heroName, build, seed, createdLogicalMs: createdMs }), ...extra };
    const cas = await stack1.v41.commitSlotCas({ accountId: 'local_pioneer', domain, slotId }, CoreSim.toEnvelopeDraftV41(base, 1), { expectedRev: 0 });
    assert.equal(cas.status, 'COMMITTED');
    const loaded = await stack1.v41.loadSlot({ accountId: 'local_pioneer', domain, slotId });
    return new CoreSim.V41LiveSession({
      initialSession: CoreSim.sessionFromEnvelopeV41(loaded.envelope),
      catalog: CoreSim.FORMAL_CATALOG_V41,
      gateway: {
        loadEnvelope: (a, d, s) => stack1.v41.loadSlot({ accountId: a, domain: d, slotId: s }),
        commitEnvelopeCas: (dr, exp) => stack1.v41.commitSlotCas({ accountId: dr.accountId, domain: dr.domain, slotId: dr.slotId }, dr, { expectedRev: exp }),
      },
    });
  };
  const liveA = await mkLive('normal', 'v41_normal_slot_1', '英雄甲', makeStarterBuild('4A'), 4209, 7001, {
    stash: mintFullStashItems(CoreSim, 500, 1), inventory: mintFullStashItems(CoreSim, 1, 9001), itemSequence: 9100,
  });
  const liveB = await mkLive('expert', 'v41_expert_slot_1', '专家乙', makeStarterBuild('4B'), 4210, 7002);
  CoreSim.registerActiveV41StorageAdapterForHostV4(stack1.v41);
  CoreSim.registerActiveV41SessionForHostV4(liveA);
  ChronicleRuntime.loadSlotIntoLiveGame(slotA.slotId, true);
  assert.equal(await ChronicleRuntime.flushToIdb(true), true);
  return { shared, owner1, stack1, slotA, slotB, liveA, liveB };
}

async function testOwner01SwitchMisalignmentAndLeaseHandover(mod) {
  const { CoreSim, Storage, RenderStage, LeaseUi, OfflineRt } = mod;
  const { ChronicleRuntime, Game } = CoreSim;
  const { shared, owner1, slotA, slotB, liveA, liveB } = await setupTwoSlotLeaseFixture(mod);

  // Simulate the REAL async switch window: host already loaded Expert Hero B, V4.1 session is still Normal Hero A
  ChronicleRuntime.loadSlotIntoLiveGame(slotB.slotId, false);
  const bNodeBefore = slotB.currentNodeId;
  const bXpBefore = slotB.xp;
  const aRevBefore = liveA.getSession().rev;
  const tickBefore = Game.combat.tick || 0;

  // (a) stepSingleTick must NOT evict Expert Hero B to camp because Normal Hero A's stash is 500/500 full
  CoreSim.stepSingleTick();
  assert.equal(slotB.currentNodeId, bNodeBefore, 'OWNER-01a: Expert Hero B must not be evicted to camp by Hero A full stash');
  assert.equal(Boolean(slotB._manualCampHold), false, 'OWNER-01a: Expert Hero B must not gain _manualCampHold from Hero A');
  assert.equal(Game.combat.tick || 0, tickBefore, 'OWNER-01a: combat tick must wait until V4.1 aligns with active host slot');

  // (b) depositAllUnlockedToV41StashFromHostV4 during mismatch window must refuse without mutating Hero A
  const depOk = await CoreSim.depositAllUnlockedToV41StashFromHostV4();
  assert.equal(depOk, false, 'OWNER-01b: deposit during switch mismatch must return false');
  assert.equal(liveA.getSession().rev, aRevBefore, 'OWNER-01b: Hero A rev must stay unchanged');
  assert.equal(liveA.getSession().inventory.length, 1, 'OWNER-01b: Hero A bag item must stay untouched');

  // (c) claimRealOfflineRewardsUnifiedV4 during mismatch window must NOT claim Hero A or credit Hero B
  ChronicleRuntime.unclaimedOfflineSeconds = 120;
  const offRes = await CoreSim.claimRealOfflineRewardsUnifiedV4({ chronicle: ChronicleRuntime, source: 'manual' });
  assert.equal(offRes.claimed, false, 'OWNER-01c: offline claim during switch mismatch must not claim');
  assert.equal(liveA.getSession().rev, aRevBefore, 'OWNER-01c: Hero A rev must stay unchanged during mismatched offline claim');
  assert.equal(slotB.xp, bXpBefore, 'OWNER-01c: Expert Hero B host XP must stay unchanged');

  // (d) beginLiveOfflineV42 queued on Hero A, then session detached before execution -> no TypeError / settlement error
  CoreSim.clearV41SettlementFailureV4();
  ChronicleRuntime.loadSlotIntoLiveGame(slotA.slotId, true);
  CoreSim.registerActiveV41SessionForHostV4(liveA);
  Game.paused = false;
  Game.combat.hero.hp = 100;
  let releaseBlocker;
  const blockerReady = new Promise((r) => { releaseBlocker = r; });
  const blocker = CoreSim.enqueueTrackedSettlementV4('test_block', () => blockerReady);
  const departPromise = OfflineRt.beginLiveOfflineV42(123456);
  CoreSim.registerActiveV41SessionForHostV4(null);
  releaseBlocker();
  await Promise.all([blocker, departPromise]);
  await OfflineRt.resumeLiveOfflineV42(124000);
  assert.equal(CoreSim.getV41SettlementFailureV4(), null, `OWNER-01d: detached session must not poison settlement error: ${CoreSim.getV41SettlementFailureV4()}`);

  // Complete alignment to Hero B, flush, then revoke Owner 1 -> verify stale writes & clocks are blocked
  ChronicleRuntime.loadSlotIntoLiveGame(slotB.slotId, true);
  CoreSim.registerActiveV41SessionForHostV4(liveB);
  assert.equal(await ChronicleRuntime.flushToIdb(true), true);
  const bRevCommitted = liveB.getSession().rev;
  const hostCrcCommitted = ChronicleRuntime.lastCrc32;

  owner1.setPhase('SAVING');
  LeaseUi.stopAllGameClocksForLease();
  owner1.revoke();
  assert.equal(await ChronicleRuntime.flushToIdb(true), false, 'Revoked owner host flush must be rejected');
  const staleV41 = await liveB.commitIntent({ kind: 'sort_container_v41', expectedRev: bRevCommitted, container: 'bag' });
  assert.equal(staleV41.ok, false, 'Revoked owner V4.1 commit must be rejected');
  assert.equal(staleV41.status, 'LEASE_CONTENTION');
  assert.equal(RenderStage.RealStageBridge.pausedByTabLease, true);

  // Two independent cold reopens under Owner 2 verify persisted state matches S1 with zero diff
  const coldRead = async () => {
    const g2 = new Storage.TabLeaseWriteGateV41();
    const o2 = new Storage.TabLeaseOwnerScopeV41({ ownerId: 'own_2', tabId: 'tab_2' });
    o2.setPhase('ACTIVE');
    g2.bindOwnerScope(o2);
    const s2 = bindGuardedStack(Storage, shared, g2);
    const h = await CoreSim.tryRestoreRollingBuffersV4(s2.host);
    const a = await s2.v41.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' });
    const b = await s2.v41.loadSlot({ accountId: 'local_pioneer', domain: 'expert', slotId: 'v41_expert_slot_1' });
    return { h, a, b };
  };
  const c1 = await coldRead();
  const c2 = await coldRead();
  assert.equal(c1.h.restored, true);
  assert.equal(c1.h.bundle.activeSlotId, slotB.slotId);
  assert.equal(c1.h.bundle.checksumCrc32, hostCrcCommitted);
  assert.equal(c1.a.envelope.rev, aRevBefore);
  assert.equal(c1.a.envelope.inventory.length, 1);
  assert.equal(c1.b.envelope.rev, bRevCommitted);
  assert.equal(c1.h.bundle.slots.find((s) => s.slotId === slotB.slotId).currentNodeId, bNodeBefore);
  assert.deepEqual(c1, c2, 'Two independent cold reads must match identically');
}

async function main() {
  const { tmpDir, outMjs } = buildBundle();
  const env = setupMiniDomWithControllableClock();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await testClock01HiddenRafAndForegroundCatchup(mod, env);
    await testOwner01SwitchMisalignmentAndLeaseHandover(mod);
    console.log('[V45-09] PASS: CLOCK-01/02 + OWNER-01 + lease handover & two cold reopens verified');
  } finally {
    env.restoreClock();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V45-09] FAIL:', err);
  process.exit(1);
});
