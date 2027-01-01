#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

class FakeClassList {
  constructor(initial = []) { this.set = new Set(initial); }
  add(...xs) { for (const x of xs) this.set.add(x); }
  remove(...xs) { for (const x of xs) this.set.delete(x); }
  contains(x) { return this.set.has(x); }
  toggle(x, force) { const n = force === undefined ? !this.set.has(x) : Boolean(force); if (n) this.set.add(x); else this.set.delete(x); return n; }
}
class FakeEventTarget {
  constructor(parent = null) { this.parentNode = parent; this._ls = new Map(); }
  addEventListener(type, fn) { if (!this._ls.has(type)) this._ls.set(type, []); this._ls.get(type).push(fn); }
  removeEventListener(type, fn) { const a = this._ls.get(type); if (a) this._ls.set(type, a.filter((x) => x !== fn)); }
  dispatchEvent(ev) {
    ev.target ??= this;
    for (let cur = this; cur; cur = cur.parentNode) {
      ev.currentTarget = cur;
      for (const fn of [...(cur._ls.get(ev.type) ?? [])]) { fn(ev); if (ev._immediateStopped) return !ev.defaultPrevented; }
      if (!ev.bubbles || ev._stopped) break;
    }
    return !ev.defaultPrevented;
  }
}
class FakeElement extends FakeEventTarget {
  constructor(id = '', tagName = 'DIV', parent = null) {
    super(parent);
    Object.assign(this, { id, tagName, classList: new FakeClassList(['hidden']), attrs: new Map(), style: {}, dataset: {},
      value: '', textContent: '', innerHTML: '', clientWidth: 320, clientHeight: 180, width: 320, height: 180, offsetParent: {}, clicks: 0 });
  }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  toggleAttribute(k, f) { const n = f === undefined ? !this.attrs.has(k) : Boolean(f); if (n) this.attrs.set(k, ''); else this.attrs.delete(k); return n; }
  contains() { return true; }
  replaceChildren(...xs) { this._children = xs; }
  hasChildNodes() { return Boolean(this._children?.length); }
  appendChild(c) { (this._children ??= []).push(c); return c; }
  focus() { globalThis.document.activeElement = this; }
  blur() { if (globalThis.document.activeElement === this) globalThis.document.activeElement = globalThis.document.body; }
  click() { this.clicks += 1; this.dispatchEvent(makeKeyOrClickEvent('click', { bubbles: true })); }
  closest(sel) { return (sel.includes('data-grail-card-open') && this.attrs.has('data-grail-card-open')) || (sel.includes('button') && this.tagName === 'BUTTON') ? this : null; }
  matches(sel) { return Boolean(this.closest(sel)); }
  querySelector(sel) { return globalThis.document.querySelector(sel); }
  querySelectorAll() { return []; }
  getContext(kind) { return this._customGetContext ? this._customGetContext(kind) : (kind === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, fillRect() {}, drawImage: (...a) => { (this._draws ??= []).push(a); } } : null); }
}
class FakeCanvasElement extends FakeElement { constructor(w = 64, h = 64) { super('', 'CANVAS', null); this.width = w; this.height = h; } }
function makeKeyOrClickEvent(type, init = {}) {
  return {
    type, key: init.key ?? '', altKey: Boolean(init.altKey), ctrlKey: Boolean(init.ctrlKey), metaKey: Boolean(init.metaKey),
    bubbles: init.bubbles !== false, defaultPrevented: false, _stopped: false, _immediateStopped: false,
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this._stopped = true; },
    stopImmediatePropagation() { this._stopped = true; this._immediateStopped = true; },
  };
}
function installMinimalDom() {
  const win = new FakeEventTarget(null), doc = new FakeEventTarget(win), body = new FakeElement('body', 'BODY', doc);
  body.classList.remove('hidden');
  const byId = new Map([['body', body]]);
  const ensureEl = (id, tag = 'DIV') => { if (!byId.has(id)) byId.set(id, new FakeElement(id, tag, body)); return byId.get(id); };
  const absentByDefault = new Set(['mobInvSheetBackdrop', 'v41TabLeaseOverlay']);
  Object.assign(doc, { documentElement: ensureEl('html', 'HTML'), body, activeElement: body, hidden: false, querySelectorAll: () => [],
    getElementById: (id) => (absentByDefault.has(id) ? (byId.get(id) ?? null) : ensureEl(id)),
    createElement: (tag) => String(tag).toLowerCase() === 'canvas' ? new FakeCanvasElement(64, 64) : new FakeElement('', String(tag).toUpperCase(), body),
    querySelector: (sel) => {
      if (sel.startsWith('#')) return doc.getElementById(sel.slice(1));
      if (sel.includes('role="dialog"')) for (const el of byId.values()) if (el.getAttribute('role') === 'dialog' && el.getAttribute('aria-modal') === 'true' && !el.classList.contains('hidden')) return el;
      return null;
    } });
  let nextRaf = 1;
  const rafMap = new Map();
  Object.assign(win, { document: doc, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    requestAnimationFrame: (fn) => { const id = nextRaf++; rafMap.set(id, fn); return id; }, cancelAnimationFrame: (id) => { rafMap.delete(id); } });
  Object.assign(globalThis, { window: win, document: doc, HTMLCanvasElement: FakeCanvasElement, HTMLElement: FakeElement,
    requestAnimationFrame: win.requestAnimationFrame, cancelAnimationFrame: win.cancelAnimationFrame });
  return { win, doc, body, byId, ensureEl, rafMap };
}

const dom = installMinimalDom();

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    contents: `
      export * as CoreSim from './src/core-sim/index.ts';
      export * as StatsMod from './src/core-sim/formulas/statsAndPierce.ts';
      export * as BridgeV41 from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
      export * as MemIdbV41 from './src/storage-adapter/v41/memoryAndIdbV41Adapter.ts';
      export * as StageMod from './src/render-stage/stageBridge.ts';
      export * as SoundMod from './src/render-stage/audio/soundFx.ts';
      export * as SanctuaryMod from './src/ui-shell/controllers/v41SanctuaryController.ts';
      export * as EventRouterMod from './src/ui-shell/controllers/eventRouter.ts';
      export * as CeremonyMod from './src/ui-shell/controllers/ceremonyAndStageUiController.ts';
      export * as HoverMod from './src/ui-shell/controllers/hoverTooltipController.ts';
      export * as CodexMod from './src/ui-shell/controllers/codexAndBuildController.ts';
      export * as LeaseUiMod from './src/ui-shell/controllers/v41TabLeaseUiController.ts';
    `,
  },
  plugins: [{
    name: 'stub-virtual-sprites',
    setup(b) {
      b.onResolve({ filter: new RegExp('^virtual:') }, (args) => ({ path: args.path, namespace: 'virt' }));
      b.onLoad({ filter: new RegExp('.*'), namespace: 'virt' }, () => ({ contents: 'export default {};', loader: 'js' }));
      b.onResolve({ filter: new RegExp('^dompurify$') }, (args) => ({ path: args.path, namespace: 'dp' }));
      b.onLoad({ filter: new RegExp('.*'), namespace: 'dp' }, () => ({ contents: 'export default { sanitize: (s) => String(s ?? "") };', loader: 'js' }));
    },
  }],
  bundle: true, outfile: join(mkdtempSync(join(tmpdir(), 'pd-b4b5-')), 'b4b5.mjs'), platform: 'node', format: 'esm', metafile: true,
});
const outPath = Object.keys(bundle.metafile.outputs)[0];
const mod = await import(pathToFileURL(outPath).href);
try { rmSync(outPath, { force: true }); } catch {}
after(() => { setTimeout(() => process.exit(process.exitCode || 0), 10).unref(); });
const { CoreSim, StatsMod, BridgeV41, MemIdbV41, StageMod, SoundMod, SanctuaryMod, EventRouterMod, CeremonyMod, HoverMod, CodexMod, LeaseUiMod } = mod;

test('#14 WebGL context loss falls back to 2D without thrashing canvases and recovers on restore', () => {
  const sb = StageMod.RealStageBridge;
  sb._glState = null;
  sb._glCvs = null;
  sb._glContextLost = false;
  sb.lowFxMode = false;
  sb.powerSaveMode = false;
  let lost = false;
  let glDraws = 0;
  let glCanvas = null;
  let canvasCreates = 0;
  const origCreate = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => {
    const c = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      canvasCreates += 1;
      glCanvas = c;
      c._customGetContext = (kind) => {
        if (kind !== 'webgl' && kind !== 'experimental-webgl') return null;
        return {
          VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
          ARRAY_BUFFER: 5, STATIC_DRAW: 6, TEXTURE_2D: 7, TEXTURE_WRAP_S: 8, TEXTURE_WRAP_T: 9,
          CLAMP_TO_EDGE: 10, TEXTURE_MIN_FILTER: 11, TEXTURE_MAG_FILTER: 12, LINEAR: 13,
          TEXTURE0: 14, TEXTURE1: 15, RGBA: 16, UNSIGNED_BYTE: 17, FLOAT: 18, TRIANGLES: 19,
          isContextLost: () => lost,
          createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true,
          createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true,
          createBuffer: () => ({}), bindBuffer() {}, bufferData() {},
          createTexture: () => ({}), bindTexture() {}, texParameteri() {},
          getAttribLocation: () => 0, getUniformLocation: () => ({}),
          viewport() {}, useProgram() {}, activeTexture() {}, texImage2D() {},
          uniform1i() {}, uniform2f() {}, uniform1f() {}, uniform4f() {},
          enableVertexAttribArray() {}, vertexAttribPointer() {},
          drawArrays: () => { glDraws += 1; },
        };
      };
    }
    return c;
  };
  try {
    const st = sb.initWebGLCompositor(100, 80);
    assert.ok(st && !st.failed);
    const sCvs = { tag: 'scene2d' };
    const eCvs = { tag: 'emissive2d' };
    const drawnSources = [];
    const outCtx = {
      save() {}, restore() {}, filter: 'none', globalAlpha: 1, globalCompositeOperation: 'source-over',
      drawImage: (src) => { drawnSources.push(src); },
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData() {}, fillRect() {},
    };
    lost = true;
    sb.compositeHd2dToScreen(outCtx, sCvs, eCvs, 100, 80);
    assert.equal(glDraws, 0, 'lost WebGL context must not run drawArrays');
    assert.equal(drawnSources[0], sCvs, 'must fall back to 2D scene canvas');
    assert.equal(sb._glState, null);
    const createsAfterLoss = canvasCreates;
    sb.compositeHd2dToScreen(outCtx, sCvs, eCvs, 100, 80);
    sb.compositeHd2dToScreen(outCtx, sCvs, eCvs, 100, 80);
    assert.equal(canvasCreates, createsAfterLoss, 'frames while context is lost must not allocate new canvases');
    assert.equal(sb._glState, null, 'lost context must not poison _glState with failed:true');

    lost = false;
    glCanvas.dispatchEvent(makeKeyOrClickEvent('webglcontextrestored', { bubbles: false }));
    const restoredSt = sb.initWebGLCompositor(100, 80);
    assert.ok(restoredSt && !restoredSt.failed && canvasCreates === createsAfterLoss, 'restore must reuse canvas and rebuild WebGL');
    const lostEv = makeKeyOrClickEvent('webglcontextlost', { bubbles: false });
    glCanvas.dispatchEvent(lostEv);
    assert.equal(lostEv.defaultPrevented, true);
    assert.equal(sb._glState, null);
    assert.equal(sb._glContextLost, true);
  } finally {
    sb._glContextLost = false;
    globalThis.document.createElement = origCreate;
  }
});

test('#15 btnV41CreateFreshHero enforces mutation mutex and rolls back host slot on CAS failure', async () => {
  const btn = dom.ensureEl('btnV41CreateFreshHero', 'BUTTON');
  const inp = dom.ensureEl('inpV41HeroName', 'INPUT');
  inp.value = '回滚英雄';
  const selDom = dom.ensureEl('selV41Domain', 'SELECT');
  selDom.value = 'normal';
  const selMas = dom.ensureEl('selV41MasteryId', 'SELECT');
  selMas.value = '4A';

  const cr = CoreSim.ChronicleRuntime;
  const existingSlot = { slotId: 'slot_orig', heroName: '原英雄', realm: 'softcore', _v41SlotId: 'v41_normal_slot_1', _v41CreatedLogicalMs: 500 };
  cr.initialized = true;
  cr.slots = [existingSlot];
  cr.activeSlotId = 'slot_orig';
  cr.realms = { 'softcore:standard': {} };
  let seq = 0;
  let reloadedId = null;
  let flushedCount = 0;
  cr.itemsLedger = {};
  cr.flushToIdb = async () => { flushedCount += 1; return true; };
  cr.createNewCharacterSlot = (heroName, realm) => {
    const s = { slotId: `slot_new_${++seq}`, heroName, realm };
    cr.slots.push(s);
    cr.itemsLedger[`it_${s.slotId}`] = { ownerScope: `char:${s.slotId}:bag` };
    cr.activeSlotId = s.slotId;
    return s;
  };
  cr.getActiveSlot = () => cr.slots.find((s) => s.slotId === cr.activeSlotId) ?? null;
  cr.getCurrentDagNode = () => ({ depth: 0, type: 'camp', lvl: 1, name: '营地' });
  cr.getActiveRealmObj = () => cr.realms['softcore:standard'];
  CoreSim.Game.mapNodes = [{ idx: 0, name: '营地', type: 'camp', lvl: 1, mod: '' }];
  CoreSim.Game.currentNodeIndex = 0;
  cr.loadSlotIntoLiveGame = (id) => { cr.activeSlotId = id; reloadedId = id; };

  let casCalls = 0, releaseCas;
  const pending = new Promise(resolve => { releaseCas = resolve; });
  const failAdapter = new MemIdbV41.MemoryV41StorageAdapter();
  failAdapter.commitSlotCas = () => { casCalls++; return pending; };
  SanctuaryMod.bindV41SanctuaryUiEvents();
  globalThis.PerpetualDuskV41 = { ...(globalThis.PerpetualDuskV41 ?? {}), storageAdapter: failAdapter };
  btn.click();
  await new Promise(r => setTimeout(r, 15));
  assert.equal(SanctuaryMod.isV41SanctuaryMutationInFlight(), true, 'mutation lock must be held during create');
  btn.click();
  await new Promise(r => setTimeout(r, 10));
  assert.equal(casCalls, 1, 'second concurrent click must be blocked by mutex');
  releaseCas({ status: 'CRASH_ABORTED', errorCode: 'DISK_FULL' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(SanctuaryMod.isV41SanctuaryMutationInFlight(), false);
  assert.equal(cr.slots.length, 1, 'failed CAS must rollback created host slot');
  assert.equal(cr.activeSlotId, 'slot_orig', 'activeSlotId must restore to previous hero');
  assert.equal(reloadedId, 'slot_orig');
  assert.equal(Object.keys(cr.itemsLedger).length, 0, 'rollback must purge created slot ledger items');
  assert.ok(flushedCount >= 1, 'rollback must flush IDB to prevent orphan resurrection');

  let conflicts = 0;
  failAdapter.commitSlotCas = async () => { conflicts++; return { status: 'STALE_REV', currentRev: 7 }; };
  btn.click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(conflicts, 1, 'creation must not retry against an occupied slot');
  assert.equal(cr.slots.length, 1);
  assert.equal(cr.activeSlotId, 'slot_orig');

  // Falsy createNewCharacterSlot must abort and never delete existing hero
  cr.createNewCharacterSlot = () => null;
  btn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(cr.slots.length, 1);
  assert.equal(cr.activeSlotId, 'slot_orig');
});

test('#18 Escape/Space stopPropagation and secondary modals block battle hotkeys', () => {
  const campModal = dom.ensureEl('campfireHallModal');
  const viewGrail = dom.ensureEl('view-grail');
  viewGrail.classList.remove('hidden');
  const grailCard = new FakeElement('grailCard1', 'DIV', viewGrail);
  grailCard.setAttribute('data-grail-card-open', 'uniq_1');
  const pauseBtn = dom.ensureEl('btnTogglePause', 'BUTTON');
  const speedBtn = dom.ensureEl('btnCycleSpeed', 'BUTTON');
  const audioBtn = dom.ensureEl('btnToggleAudio', 'BUTTON');
  const townRespec = dom.ensureEl('v4TownRespecConfirmModal');

  CoreSim.ChronicleRuntime.initialized = true;
  CoreSim.ChronicleRuntime.hasActiveCharacter = () => true;
  CoreSim.ChronicleRuntime.getActiveSlot = () => ({ slotId: 'slot_orig', isFallenHardcore: false });

  EventRouterMod.bindAllEvents();
  CeremonyMod.attachStageAndChronicleUiExtensions();
  CoreSim.ChronicleRuntime.bindChronicleEvents();
  CeremonyMod.Stage9Runtime.bindStage9Events();
  HoverMod.HoradricHoverTooltip?.bindEvents?.();

  // Double-layer modal Escape must only close top wipeAllChronicleModal, not underlying campfireHallModal
  const wipeModal = dom.ensureEl('wipeAllChronicleModal');
  campModal.classList.remove('hidden');
  wipeModal.classList.remove('hidden');
  CodexMod.SanctuaryBuildAndCodex.campfireMode = 'return';
  dom.body.dispatchEvent(makeKeyOrClickEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(wipeModal.classList.contains('hidden'), true);
  assert.equal(campModal.classList.contains('hidden'), false, 'top modal Escape must stopImmediatePropagation');

  campModal.classList.remove('hidden');
  CodexMod.SanctuaryBuildAndCodex.campfireMode = 'first_sight';
  CodexMod.SanctuaryBuildAndCodex.campfireWizardStep = 3;
  CodexMod.SanctuaryBuildAndCodex.renderCampfireSelectorUI = () => {};
  let campClosed = false;
  const origClose = CodexMod.SanctuaryBuildAndCodex.closeCampfireHall;
  CodexMod.SanctuaryBuildAndCodex.closeCampfireHall = () => { campClosed = true; campModal.classList.add('hidden'); };
  try {
    dom.body.dispatchEvent(makeKeyOrClickEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(CodexMod.SanctuaryBuildAndCodex.campfireWizardStep, 2);
    assert.equal(campClosed, false, 'Escape stepping wizard back must not also close campfireHallModal on window');
  } finally {
    CodexMod.SanctuaryBuildAndCodex.closeCampfireHall = origClose;
    campModal.classList.add('hidden');
  }

  const pauseBefore = pauseBtn.clicks;
  grailCard.focus();
  grailCard.dispatchEvent(makeKeyOrClickEvent('keydown', { key: ' ', bubbles: true }));
  assert.equal(pauseBtn.clicks, pauseBefore, 'Space on Grail card must not toggle battle pause');

  townRespec.classList.remove('hidden');
  const speedBefore = speedBtn.clicks;
  dom.body.focus();
  dom.win.dispatchEvent(makeKeyOrClickEvent('keydown', { key: 's', bubbles: true }));
  townRespec.classList.add('hidden');
  assert.equal(speedBtn.clicks, speedBefore, 'open v4TownRespecConfirmModal must block battle speed hotkey');
  void audioBtn;
});

test('#19 getHeroAggregatedStats and getMercAggregatedStats invalidate on in-place build and merc buff changes', () => {
  const pm = CoreSim.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  const base = CoreSim.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_19', heroName: 'StatHero', createdLogicalMs: 1900,
    build: {
      level: 40, normalMilestonesCleared: 0, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
      primaryPoints: { P: 1, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
    },
  });
  const live = new CoreSim.V41LiveSession({ initialSession: base, catalog: CoreSim.FORMAL_CATALOG_V41 });
  BridgeV41.registerActiveV41SessionForHostV4(live);
  const sl = {
    slotId: 'slot_19', _v41SlotId: 'v41_normal_slot_19', _v41CreatedLogicalMs: 1900,
    level: 40, difficulty: 'normal', hellTormentTier: 0, primaryMastery: 'sorceress_lightning', secondaryMastery: 'paladin_aura',
    charBuild: { str: 0, dex: 0, vit: 0, ene: 0, priSkills: [1, 0, 0, 0], secSkills: [0, 0, 0, 0], doctrine: 'A', branchChoice: 'none' },
    questRewards: { completed: [], akaraAllStats: 0, bonusSkillPts: 0, bonusBaseLife: 0, anyaAllRes: 0, larzukVouchers: 0 },
  };
  CoreSim.ChronicleRuntime.initialized = true;
  CoreSim.ChronicleRuntime.getActiveSlot = () => sl;
  CoreSim.Game.combat.mercChillingArmorTicks = 0;

  const st1 = StatsMod.getHeroAggregatedStats();
  assert.equal(st1.quest_base_life, 0);
  sl.questRewards.bonusBaseLife = 40;
  const st2 = StatsMod.getHeroAggregatedStats();
  assert.equal(st2.quest_base_life, 40, 'questRewards mutation must reflect immediately without stale hero stats cache');
  sl.ironGolem = { uid: 'ig_1', fanaticismLvl: 12 };
  const st3 = StatsMod.getHeroAggregatedStats();
  assert.equal(st3.fanaticism_active, true, 'ironGolem mutation must invalidate hero aggregated stats cache');

  const m1 = StatsMod.getMercAggregatedStats();
  CoreSim.Game.combat.mercChillingArmorTicks = 50;
  const m2 = StatsMod.getMercAggregatedStats();
  assert.equal(m2.defense, Math.round(m1.defense * 1.18), 'mercChillingArmorTicks must apply exact 1.18x once without fabricated +80');

  // Same-length placedCharms replacement must invalidate hero stats cache via ch.charm.uid
  CoreSim.Stage6Runtime.placedCharms = [{ charm: { uid: 'ch_1', stat: { all_res: 5 } }, col: 0, row: 0 }];
  const c1 = StatsMod.getHeroAggregatedStats();
  CoreSim.Stage6Runtime.placedCharms = [{ charm: { uid: 'ch_2', stat: { all_res: 20 } }, col: 0, row: 0 }];
  const c2 = StatsMod.getHeroAggregatedStats();
  assert.notEqual(c2, c1, 'swapping placedCharms with same array length must invalidate hero stats cache');
  CoreSim.Stage6Runtime.placedCharms = [];
});

test('#22 campfireReducedMotion staticSig detects HTMLCanvasElement primal_druid and stage 1 background', () => {
  const campModal = dom.ensureEl('campfireHallModal');
  campModal.classList.remove('hidden');
  const cvs = dom.ensureEl('campfireHallCanvas', 'CANVAS');
  cvs.clientWidth = 320;
  cvs.clientHeight = 180;
  StageMod.RealStageBridge.tier = 'hd2d';
  StageMod.RealStageBridge.imgCache = { hd2d_units: {}, hd2d_stages: {} };
  CoreSim.bindUiShellToPorts({});
  CodexMod.SanctuaryBuildAndCodex.campfireReducedMotion = true;
  CodexMod.SanctuaryBuildAndCodex.campfirePri = 'primal_druid';
  let draws = 0;
  const origDraw = CodexMod.SanctuaryBuildAndCodex.drawCampfireScene;
  CodexMod.SanctuaryBuildAndCodex.drawCampfireScene = () => { draws += 1; };
  try {
    dom.rafMap.clear();
    CodexMod.SanctuaryBuildAndCodex.startCampfireLoop();
    const start = performance.now();
    let fn = [...dom.rafMap.values()].pop();
    fn(start + 1000);
    assert.equal(draws, 1);
    StageMod.RealStageBridge.imgCache.hd2d_units.primal_druid = { img: new FakeCanvasElement(64, 64) };
    fn = [...dom.rafMap.values()].pop();
    fn(start + 1100);
    assert.equal(draws, 2, 'Canvas-backed primal_druid sprite becoming ready must trigger redraw');
    StageMod.RealStageBridge.imgCache.hd2d_stages['1'] = { complete: true, naturalWidth: 0, width: 512 };
    fn = [...dom.rafMap.values()].pop();
    fn(start + 1180);
    assert.equal(draws, 2, 'broken image with naturalWidth 0 must not count as ready');
    StageMod.RealStageBridge.imgCache.hd2d_stages['1'] = { complete: true, naturalWidth: 512, width: 512 };
    fn = [...dom.rafMap.values()].pop();
    fn(start + 1260);
    assert.equal(draws, 3, 'Act 1 stage background becoming ready must trigger redraw');
  } finally {
    CodexMod.SanctuaryBuildAndCodex.drawCampfireScene = origDraw;
    campModal.classList.add('hidden');
  }
});

test('#23 SoundFx ignores suspended AudioContext and disconnects BiquadFilterNode on ended', () => {
  const sfx = SoundMod.RealSoundFx;
  sfx.enabled = true;
  sfx.masterVol = 0.5;
  sfx.activeTransientNodeCountV48 = 0;
  sfx.activeTransientSourcesV48.clear();
  let oscCreated = 0;
  let fltDisconnected = 0;
  let endedCb = null;
  sfx.noiseBuffer = {};
  sfx.masterBus = {};
  sfx.init = () => {};
  sfx.ctx = {
    state: 'suspended',
    currentTime: 0,
    createOscillator: () => {
      oscCreated += 1;
      return {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, disconnect() {}, start() {}, stop() {},
        addEventListener: (ev, cb) => { if (ev === 'ended') endedCb = cb; },
      };
    },
    createGain: () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }),
    createBiquadFilter: () => ({ frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { setValueAtTime() {} }, connect() {}, disconnect: () => { fltDisconnected += 1; } }),
    createBufferSource: () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, addEventListener() {} }),
  };
  for (let i = 0; i < 12; i++) {
    sfx.playTone(440, 0.1, 'sine', 0.1, null, 0, { kind: 'lowpass', f0: 900 });
    sfx.playNoiseBurst(0.1, 0.1);
  }
  assert.equal(oscCreated, 0, 'suspended AudioContext must not allocate oscillator nodes');
  assert.equal(sfx.activeTransientNodeCountV48, 0);

  sfx.ctx.state = 'running';
  sfx.playTone(440, 0.1, 'sine', 0.1, null, 0, { kind: 'lowpass', f0: 900 });
  assert.equal(oscCreated, 1);
  assert.ok(endedCb);
  endedCb();
  assert.equal(fltDisconnected, 1, 'BiquadFilterNode must disconnect on cleanup');

  // drainTransientStageAudioV48 must also disconnect filter nodes
  sfx.playTone(440, 0.1, 'sine', 0.1, null, 0, { kind: 'lowpass', f0: 900 });
  sfx.drainTransientStageAudioV48();
  assert.equal(fltDisconnected, 2);
  assert.equal(sfx.activeTransientNodeCountV48, 0);
});

test('#24 stopAllGameClocksForLease cancels spriteRetryTimer and campfireRaf cleanly in isolation', () => {
  const sb = StageMod.RealStageBridge;
  sb.pausedByTabLease = false;
  sb.tier = 'hd2d';
  const t = setTimeout(() => {}, 60000);
  t.unref?.();
  sb._spriteRetryTimer = t;
  sb._failedAssetTasks = new Map([['spr1', { due: performance.now() + 5000, run: async () => {} }]]);
  dom.rafMap.clear();
  const campModal = dom.ensureEl('campfireHallModal');
  campModal.classList.remove('hidden');
  const origDraw = CodexMod.SanctuaryBuildAndCodex.drawCampfireScene;
  CodexMod.SanctuaryBuildAndCodex.drawCampfireScene = () => {};
  CodexMod.SanctuaryBuildAndCodex.startCampfireLoop();
  assert.ok(CodexMod.SanctuaryBuildAndCodex.campfireRaf !== null);
  try {
    LeaseUiMod.stopAllGameClocksForLease();
    assert.equal(sb._spriteRetryTimer, null, 'stopLoopForTabLease must cancel _spriteRetryTimer');
    assert.equal(CodexMod.SanctuaryBuildAndCodex.campfireRaf, null, 'stopAllGameClocksForLease must clear campfireRaf');
    assert.equal(dom.rafMap.size, 0);
    // Scheduling sprite retry while pausedByTabLease must stay suppressed
    sb._scheduleSpriteRetry();
    assert.equal(sb._spriteRetryTimer, null, '_scheduleSpriteRetry must not re-arm while pausedByTabLease');
  } finally {
    CodexMod.SanctuaryBuildAndCodex.drawCampfireScene = origDraw;
    clearTimeout(t);
    sb._cancelSpriteRetry();
    sb._failedAssetTasks.clear();
    sb.pausedByTabLease = false;
    campModal.classList.add('hidden');
  }
});
