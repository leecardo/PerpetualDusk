#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.2 (M02) · Deterministic 8-Class Shield Lifecycle, Safe-Degradation,
 * FC8/HD2D/Power-Save Visual Stage & Zero-Drift Combat/RNG Parity Regression Gate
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

const CLASS_BY_MASTERY = Object.freeze({
  '1A': 'c1_elementalist', '1B': 'c1_elementalist',
  '2A': 'c2_necromancer', '2B': 'c2_necromancer', '2C': 'c2_necromancer',
  '3A': 'c3_astromancer', '3B': 'c3_astromancer',
  '4A': 'c4_bloodsworn', '4B': 'c4_bloodsworn', '4C': 'c4_bloodsworn',
  '5A': 'c5_paladin', '5B': 'c5_paladin', '5C': 'c5_paladin',
  '6A': 'c6_assassin', '6B': 'c6_assassin', '6C': 'c6_assassin',
  '7A': 'c7_ranger', '7B': 'c7_ranger',
  '8A': 'c8_druid', '8B': 'c8_druid', '8C': 'c8_druid',
});

function createRecordingCanvasCtx() {
  const ops = [];
  const state = { imageSmoothingEnabled: true, globalAlpha: 1, strokeStyle: '', fillStyle: '', lineWidth: 1 };
  const target = {
    ops,
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    beginPath() { ops.push({ op: 'beginPath' }); },
    closePath() { ops.push({ op: 'closePath' }); },
    moveTo(x, y) { ops.push({ op: 'moveTo', x, y }); },
    lineTo(x, y) { ops.push({ op: 'lineTo', x, y }); },
    quadraticCurveTo(cpx, cpy, x, y) { ops.push({ op: 'quad', cpx, cpy, x, y }); },
    arc(x, y, r) { ops.push({ op: 'arc', x, y, r }); },
    ellipse(x, y, rx, ry) { ops.push({ op: 'ellipse', x, y, rx, ry }); },
    stroke() { ops.push({ op: 'stroke', style: state.strokeStyle, alpha: state.globalAlpha, lw: state.lineWidth, smooth: state.imageSmoothingEnabled }); },
    fill() { ops.push({ op: 'fill', style: state.fillStyle, alpha: state.globalAlpha }); },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, style: state.fillStyle, alpha: state.globalAlpha }); },
    strokeRect(x, y, w, h) { ops.push({ op: 'strokeRect', x, y, w, h }); },
    measureText: (t) => ({ width: String(t ?? '').length * 7 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
  };
  return new Proxy(target, {
    get(o, k) { return k in o ? o[k] : (k in state ? state[k] : () => {}); },
    set(o, k, v) { if (k in state) state[k] = v; else o[k] = v; return true; },
  });
}

function mountMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._v492M02Patched) {
    proto._v492M02Patched = true;
    proto.getContext = function () {
      if (!this._recCtx) this._recCtx = createRecordingCanvasCtx();
      return this._recCtx;
    };
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.removeAttribute = function (n) { delete this.attributes[n]; };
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
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V492M02Audit' },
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

function buildBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v492-m02-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export * as RenderStage from ${JSON.stringify(path.join(ROOT, 'src/render-stage/index.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as ShieldFacts from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/runtime/shieldVisualFactsV492.ts'))};`,
    `export * as ShieldStage from ${JSON.stringify(path.join(ROOT, 'src/render-stage/v492StageShieldVisuals.ts'))};`,
  ].join('\n'));
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
    entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
    `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
    `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
    '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
  ], { cwd: ROOT, stdio: 'pipe' });
  return { tmpDir, out };
}

function makeKernelWorld(CoreSim, masteryId, branchChoice = 'R', replacements = []) {
  const build = {
    level: 75,
    normalMilestonesCleared: 5,
    primaryClassId: CLASS_BY_MASTERY[masteryId],
    primaryMasteryId: masteryId,
    branchChoice,
    primaryPoints: { P: 15, Q: 15, T: 15, U: 15 },
    activeSlotReplacements: replacements,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 },
  };
  const enemies = [{
    id: 'e_dummy', x: 6.2, y: 0, life: 50000, maxLife: 50000,
    resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false, isEliteOrBoss: true,
  }];
  const w = CoreSim.createInitialBattleWorldV4({ build, rng: CoreSim.createRngStreamsV4(49202), enemies, liveArmor: 1200 });
  w.hero.maxLife = w.hero.life = 2000;
  w.hero.maxMana = w.hero.mana = 500;
  w.hero.v41DefenseWired = true;
  w.hero.dodgeChance = w.hero.shieldBlockChance = w.hero.weaponParryChance = 0;
  w.hero.globalIncByElement = [0, 0, 0, 0, 0, 0];
  w.hero.sourcePenetration = [0, 0, 0, 0, 0, 0];
  w.hero.sunderAuthorized = [false, false, false, false, false, false];
  return w;
}

function prepareClassShieldPreconditions(CoreSim, w, masteryId) {
  w.hero.mana = w.hero.maxMana;
  if (masteryId === '2A') {
    w.companions = [{
      uid: 'golem_1', category: 'Undead', role: 'golem', summonCapCost: 4, constructCapCost: 0,
      state: 'ACTIVE', life: 900, maxLife: 900, attackScalar: 40, actionIntervalFrames: 25,
      nextActionFrame: 999, reviveEndFrame: null, pos: { x: 5.2, y: 0 },
    }];
  } else if (masteryId === '2C') {
    const st0 = CoreSim.createEnemyStatusRuntimeStateV42(0);
    w.hero.enemyStatusV46 = { ...st0, curses: { ...st0.curses, amplify: 100 } };
  } else if (masteryId === '3B') {
    w.hero.secondaryResource = 80;
  } else if (masteryId === '4B') {
    w.hero.life = 800;
    w.enemies[0].ailments = [{
      instanceId: 'bleed_m02_1', element: 'phys', unamplifiedBasePerSec: 100, remainingFrames: 125, dotMultiplier: 1,
    }];
  } else if (masteryId === '5C') {
    w.hero.secondaryResource = 4;
    w.companions = [{
      uid: 'merc_1', category: 'Mercenary', role: 'mercenary', summonCapCost: 0, constructCapCost: 0,
      state: 'ACTIVE', life: 1200, maxLife: 1200, attackScalar: 50, actionIntervalFrames: 20,
      nextActionFrame: 999, reviveEndFrame: null, pos: { x: 5.0, y: 0 },
    }];
  } else if (masteryId === '6B') {
    w.hero.secondaryResource = 4;
  }
}

function stepAndIngest(CoreSim, ShieldFacts, ctrl, w, nowMs, forcedSlot) {
  const choose = forcedSlot === 'NONE'
    ? () => null
    : (forcedSlot ? () => ({ slot: forcedSlot, multiplier: 1.0 }) : undefined);
  const stepped = CoreSim.stepFrameV4(w, { emitStageProjection: true, choose });
  const facts = ShieldFacts.drainWorldShieldFactsV492(w);
  const snapshots = ShieldFacts.extractAuthoritativeShieldSnapshotsV492({ world: w, heroTint: '#7dd3fc', mercTint: '#fde047' });
  ctrl.ingestTick({ snapshots, facts, events: stepped.stage?.events ?? [], nowMs, sceneKey: `k:${w.build.primaryMasteryId}` });
  return { stepped, facts, snapshots };
}

function clearHeroAvoidanceForHitCheck(w) {
  w.hero.dodgeChance = 0;
  w.hero.permGearDodgeChance = 0;
  w.hero.shieldBlockChance = 0;
  w.hero.weaponParryChance = 0;
  w.hero.parry4AWindowEndFrame = 0;
  w.hero.poise6BDodgeBonus = 0;
  w.hero.poise6BDodgeEndFrame = 0;
  w.hero.temp6CDodgeEndFrameV46 = 0;
  w.hero.fade6CEndFrameV46 = 0;
  w.hero.manaRegenPerSec = 0;
  w.activeAction = null;
}

function verifyAllEightClassesShieldMatrix(mod) {
  const { CoreSim, ShieldFacts, ShieldStage } = mod;
  const cases = [
    { cls: 'c1', id: '1A', br: 'L', slot: 'U', kind: 'mana', rep: [] },
    { cls: 'c1', id: '1A', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c2', id: '2A', br: 'R', slot: 'T', kind: 'numeric', rep: [CoreSim.ACTIVE_SACRIFICE_REPLACEMENT_ID_2A] },
    { cls: 'c2', id: '2C', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c3', id: '3A', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c3', id: '3B', br: 'R', slot: 'Q', kind: 'numeric', rep: [] },
    { cls: 'c4', id: '4A', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c4', id: '4B', br: 'R', slot: 'Q', kind: 'numeric', rep: [] },
    { cls: 'c4', id: '4C', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c5', id: '5B', br: 'R', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c5', id: '5C', br: 'R', slot: 'Q', kind: 'group', rep: [] },
    { cls: 'c6', id: '6A', br: 'R', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c6', id: '6B', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c6', id: '6C', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c7', id: '7A', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c7', id: '7B', br: 'L', slot: 'T', kind: 'numeric', rep: [] },
    { cls: 'c8', id: '8B', br: 'R', slot: 'T', kind: 'numeric', rep: [] },
  ];

  for (const tc of cases) {
    const ctrl = new ShieldStage.StageShieldVisualControllerV492();
    const w = makeKernelWorld(CoreSim, tc.id, tc.br, tc.rep);
    ctrl.syncFromSnapshotOnly({ snapshots: ShieldFacts.extractAuthoritativeShieldSnapshotsV492({ world: w }), nowMs: 100, sceneKey: `k:${tc.id}` });
    prepareClassShieldPreconditions(CoreSim, w, tc.id);
    stepAndIngest(CoreSim, ShieldFacts, ctrl, w, 140, tc.slot);

    const heroSt = ctrl.getUnitRenderState('hero', 160);
    assert.ok(ctrl.getTelemetry().heroOpenCount >= 1, `${tc.cls}/${tc.id} (${tc.slot}) must trigger hero shield open`);
    assert.notEqual(heroSt.sustainStyle, 'none', `${tc.cls}/${tc.id} (${tc.slot}) must enter active sustain`);
    assert.ok(heroSt.openProgress01 !== null, `${tc.cls}/${tc.id} (${tc.slot}) must expose open ring progress`);

    if (tc.kind === 'group') {
      const mercSt = ctrl.getUnitRenderState('merc', 160);
      assert.equal(ctrl.getTelemetry().mercOpenCount, 1, '5C Hymn Q must open mercenary group shield independently');
      assert.equal(mercSt.sustainStyle, 'numeric', '5C mercenary must show numeric shield sustain');
    }

    const opensBeforeRefresh = ctrl.getTelemetry().heroOpenCount;
    w.cooldownEndFrames = {};
    prepareClassShieldPreconditions(CoreSim, w, tc.id);
    w.activeAction = null;
    stepAndIngest(CoreSim, ShieldFacts, ctrl, w, 500, tc.slot);
    assert.equal(ctrl.getTelemetry().heroOpenCount, opensBeforeRefresh, `${tc.id} refresh must not replay open ring`);
    assert.ok(ctrl.getTelemetry().refreshCount >= 1, `${tc.id} refresh must increment refreshCount`);
    assert.equal(ctrl.getTelemetry().absorbFlashCount, 0, `${tc.id} refresh must not trigger absorb hit flash`);

    clearHeroAvoidanceForHitCheck(w);
    if (tc.kind !== 'group') w.companions = [];
    w.enemies[0].attackDamage = 35;
    w.enemies[0].attackIntervalFrames = 1;
    w.enemies[0].nextAttackFrame = w.frame + 1;
    stepAndIngest(CoreSim, ShieldFacts, ctrl, w, 600, 'NONE');
    assert.equal(ctrl.getTelemetry().absorbFlashCount, 1, `${tc.id} real absorption must trigger hit flash`);
    w.enemies[0].attackDamage = 9000;
    w.enemies[0].nextAttackFrame = w.frame + 1;
    stepAndIngest(CoreSim, ShieldFacts, ctrl, w, 700, 'NONE');
    assert.ok(ctrl.getTelemetry().breakCount >= 1, `${tc.id} damage depletion must emit break shatter`);
  }

  for (const nonId of ['1B', '2B', '5A', '8A', '8C']) {
    const ctrl = new ShieldStage.StageShieldVisualControllerV492();
    const w = makeKernelWorld(CoreSim, nonId, 'L');
    ctrl.syncFromSnapshotOnly({ snapshots: ShieldFacts.extractAuthoritativeShieldSnapshotsV492({ world: w }), nowMs: 100, sceneKey: `k:${nonId}` });
    for (const sl of ['U', 'T', 'P', 'Q']) {
      w.activeAction = null;
      stepAndIngest(CoreSim, ShieldFacts, ctrl, w, 200, sl);
    }
    assert.equal(ctrl.getTelemetry().openCount, 0, `Non-shield mastery ${nonId} must emit 0 shield opens`);
    assert.equal(ctrl.getUnitRenderState('hero', 220).sustainStyle, 'none');
  }
}

function makeSyntheticShieldSnap(num, manaAct, frame = 1) {
  return {
    frame,
    hero: { unitId: 'hero', alive: true, numericAmount: num, maxHp: 1000, numericActive: num > 0, manaRatio: manaAct ? 0.45 : 0, usableShieldMana: manaAct ? 120 : 0, manaActive: manaAct, tintHex: '#7dd3fc' },
    merc: { unitId: 'merc', alive: true, numericAmount: 0, maxHp: 1000, numericActive: false, manaRatio: 0, usableShieldMana: 0, manaActive: false, tintHex: '#fde047' },
  };
}

function verifyInstantExpiryAndSafeDegradation(mod) {
  const { CoreSim, ShieldFacts, ShieldStage } = mod;
  const wEmpty = makeKernelWorld(CoreSim, '3A', 'L');
  wEmpty.enemies = [];
  const ctrlEmpty = new ShieldStage.StageShieldVisualControllerV492();
  ctrlEmpty.syncFromSnapshotOnly({ snapshots: ShieldFacts.extractAuthoritativeShieldSnapshotsV492({ world: wEmpty }), nowMs: 100, sceneKey: 'empty' });
  CoreSim.grantTimedTacticalShieldV44(wEmpty, 220, 15);
  ctrlEmpty.ingestTick({
    snapshots: ShieldFacts.extractAuthoritativeShieldSnapshotsV492({ world: wEmpty }),
    facts: ShieldFacts.drainWorldShieldFactsV492(wEmpty),
    nowMs: 150,
    sceneKey: 'empty',
  });
  assert.equal(ctrlEmpty.getTelemetry().openCount, 1, 'No-enemy instant shield must trigger open pulse');
  assert.equal(ctrlEmpty.getUnitRenderState('hero', 170).sustainStyle, 'numeric');

  const rec = createRecordingCanvasCtx();
  const drawn = ShieldStage.drawStageUnitShieldsV492({
    sCtx: rec, eCtx: null, controller: ctrlEmpty,
    units: [{ id: 'sorc', phase: 'idle', prog: 0, x: 2.1, lane: 1, scale: 1 }],
    getUnitAnchors: () => ({ sx: 160, chestY: 140, footY: 170 }),
    projPt: () => ({ sx: 160, sy: 170, sc: 1 }),
    is8Bit: true, lowFxMode: false, powerSaveMode: false, nowMs: 170, frameSeq: 1,
  });
  assert.equal(drawn, 1, 'No-enemy idle hero must still draw open+sustain shield contour');

  for (let i = 0; i < 16; i++) {
    const stepped = CoreSim.stepFrameV4(wEmpty, { emitStageProjection: true });
    ctrlEmpty.ingestTick({
      snapshots: ShieldFacts.extractAuthoritativeShieldSnapshotsV492({ world: wEmpty }),
      facts: ShieldFacts.drainWorldShieldFactsV492(wEmpty),
      events: stepped.stage?.events ?? [],
      nowMs: 200 + i * 40,
      sceneKey: 'empty',
    });
  }
  assert.equal(ctrlEmpty.getTelemetry().breakCount, 0, 'Natural timed shield expiry must never emit break');
  assert.equal(ctrlEmpty.getTelemetry().expireCount, 1, 'Natural timed shield expiry must fade out');
  assert.equal(ctrlEmpty.getTelemetry().absorbFlashCount, 0, 'Expiry deduction must not trigger absorb flash');

  const ctrlUnknown = new ShieldStage.StageShieldVisualControllerV492();
  ctrlUnknown.ingestTick({ snapshots: makeSyntheticShieldSnap(0, false, 1), nowMs: 100, sceneKey: 'u1' });
  ctrlUnknown.ingestTick({ snapshots: makeSyntheticShieldSnap(200, false, 2), facts: [{ frame: 2, unitId: 'hero', kind: 'grant', layer: 'numeric', amount: 200 }], nowMs: 140, sceneKey: 'u1' });
  ctrlUnknown.ingestTick({ snapshots: makeSyntheticShieldSnap(0, false, 3), facts: [], events: [], nowMs: 180, sceneKey: 'u1' });
  assert.equal(ctrlUnknown.getTelemetry().breakCount, 0, 'Missing cause event must degrade safely to fade-out');
  assert.equal(ctrlUnknown.getTelemetry().degradedUnknownToFadeCount, 1);
  assert.equal(ctrlUnknown.getUnitRenderState('hero', 200).activeExits[0]?.kind, 'expire');
}

function verifySameFrameDualManaAndReentry(mod) {
  const { ShieldFacts, ShieldStage } = mod;
  const ctrlSame = new ShieldStage.StageShieldVisualControllerV492();
  ctrlSame.ingestTick({ snapshots: makeSyntheticShieldSnap(0, false, 1), nowMs: 100, sceneKey: 'sf' });
  ctrlSame.ingestTick({
    snapshots: makeSyntheticShieldSnap(0, false, 2),
    facts: [
      { frame: 2, unitId: 'hero', kind: 'grant', layer: 'numeric', amount: 150 },
      { frame: 2, unitId: 'hero', kind: 'absorb', layer: 'numeric', amount: 60 },
      { frame: 2, unitId: 'hero', kind: 'absorb', layer: 'numeric', amount: 90 },
      { frame: 2, unitId: 'hero', kind: 'break', layer: 'numeric' },
    ],
    nowMs: 140,
    sceneKey: 'sf',
  });
  const sameSt = ctrlSame.getUnitRenderState('hero', 160);
  assert.equal(ctrlSame.getTelemetry().openCount, 1, 'Same-frame gain+deplete must still record open');
  assert.equal(ctrlSame.getTelemetry().absorbFlashCount, 1, 'Multi-segment hits in same frame must coalesce to 1 flash');
  assert.equal(ctrlSame.getTelemetry().breakCount, 1, 'Same-frame depletion must record break');
  assert.ok(sameSt.openProgress01 !== null && sameSt.activeExits[0]?.kind === 'break');

  const ctrlDual = new ShieldStage.StageShieldVisualControllerV492();
  ctrlDual.ingestTick({ snapshots: makeSyntheticShieldSnap(0, false, 1), nowMs: 100, sceneKey: 'du' });
  ctrlDual.ingestTick({
    snapshots: makeSyntheticShieldSnap(180, true, 2),
    facts: [{ frame: 2, unitId: 'hero', kind: 'grant', layer: 'numeric', amount: 180 }, { frame: 2, unitId: 'hero', kind: 'grant', layer: 'mana' }],
    nowMs: 140,
    sceneKey: 'du',
  });
  assert.equal(ctrlDual.getUnitRenderState('hero', 160).sustainStyle, 'dual');
  assert.equal(ShieldFacts.formatStaticShieldStatusLabelV492(makeSyntheticShieldSnap(0, true, 2)), '法盾生效 45%', 'Mana shield label must not fabricate numeric capacity');

  ctrlDual.ingestTick({
    snapshots: makeSyntheticShieldSnap(0, true, 3),
    facts: [{ frame: 3, unitId: 'hero', kind: 'absorb', layer: 'numeric', amount: 180 }, { frame: 3, unitId: 'hero', kind: 'break', layer: 'numeric' }],
    nowMs: 200,
    sceneKey: 'du',
  });
  assert.equal(ctrlDual.getUnitRenderState('hero', 220).sustainStyle, 'mana', 'Remaining mana shield must switch style from dual to mana');
  assert.equal(ctrlDual.getTelemetry().partialLayerTransitionCount, 1);

  ctrlDual.ingestTick({ snapshots: makeSyntheticShieldSnap(0, false, 4), facts: [], nowMs: 280, sceneKey: 'du' });
  assert.equal(ctrlDual.getUnitRenderState('hero', 300).sustainStyle, 'none');
  assert.equal(ctrlDual.getTelemetry().breakCount, 1, 'Spending mana below floor must fade out without adding break');

  ctrlDual.ingestTick({ snapshots: makeSyntheticShieldSnap(240, true, 5), facts: [{ frame: 5, unitId: 'hero', kind: 'grant', layer: 'numeric', amount: 240 }], nowMs: 900, sceneKey: 'du' });
  const opensPreSwitch = ctrlDual.getTelemetry().openCount;
  ctrlDual.onBoundaryReset('stage_exit');
  ctrlDual.ingestTick({ snapshots: makeSyntheticShieldSnap(240, true, 12), facts: [], nowMs: 1400, sceneKey: 'du_reenter' });
  const reenterSt = ctrlDual.getUnitRenderState('hero', 1420);
  assert.equal(reenterSt.sustainStyle, 'dual');
  assert.equal(reenterSt.openProgress01, null, 'Re-entry must not replay open animation');
  assert.equal(ctrlDual.getTelemetry().openCount, opensPreSwitch);
  assert.ok(ctrlDual.getTelemetry().reentryRestoredCount >= 1);
}

async function runSingleParityArm(modUrl, armMode) {
  const doc = mountMiniDom(1280, 800);
  const mod = await import(`${modUrl}?arm=${armMode}`);
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  await doc.getElementById('btnCampfireConfirmStep1Primary').click();
  await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
  doc.getElementById('inpCampfireHeroName').value = 'M02_守恒校验员';
  await doc.getElementById('btnCampfireConfirmStep3Name').click();
  await doc.getElementById('btnStartPureZeroLegacyLv1').click();

  const sb = globalThis.StageBridge;
  const game = mod.CoreSim.Game;
  const cr = mod.CoreSim.ChronicleRuntime;
  const sl = cr.getActiveSlot();
  sl.level = 30;
  sl.charBuild.priSkills = [5, 5, 5, 5, 0, 0];
  await globalThis.syncV41HeroProgressionFromHostSlotV4?.(sl);
  const d1 = sl.dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);
  game.paused = false;
  const fixedRng = { combatHitAndCrit: 0x13572468, triggerAndProc: 0x24681357, lootAndForge: 0x369cf012, encounterSpawn: 0x49010101 };
  cr.v4Session.getLiveWorld().rng = { ...fixedRng };
  const live = globalThis.PerpetualDuskV41.session;
  live.session = { ...live.getSession(), runtime: { ...live.getSession().runtime, rng: { ...fixedRng } } };
  if (game.timerId) { clearInterval(game.timerId); game.timerId = null; }

  if (armMode === 'fc8') sb.applyThemeToDom('fc_8bit', false);
  else if (armMode === 'hd2d') sb.applyThemeToDom('hd2d_diorama', false);
  else if (armMode === 'text') sb.applyThemeToDom('text_gothic', false);
  else if (armMode === 'powersave') {
    sb.applyThemeToDom('hd2d_diorama', false);
    await doc.getElementById('btnTogglePowerSave').click();
  }

  const recCtx = doc.getElementById('stageRenderCanvas').getContext('2d');
  const startFrameSeq = sb.frameSeq;
  let sawOpenRingAfterPaint = false;
  let sawShieldRender = false;
  let sawPowerSaveBadge = false;

  for (let f = 1; f <= 360; f++) {
    await globalThis.waitForV41SettlementDrainV4?.();
    globalThis.stepSingleTick();
    sb.paintBattleFrameIfDue(0.5);
    const st = sb.v492Shields.getUnitRenderState('hero', sb._lastBattlePaintMs >= 0 ? sb._lastBattlePaintMs : sb.lastTickTimeMs);
    if ((armMode === 'fc8' || armMode === 'hd2d') && st.sustainStyle !== 'none') sawShieldRender = true;
    if ((armMode === 'fc8' || armMode === 'hd2d') && st.openProgress01 !== null) sawOpenRingAfterPaint = true;
    if (armMode === 'powersave') {
      mod.UiShell.renderBattleDynamic(false);
      const psTxt = doc.getElementById('stagePowerSaveShieldStatus')?.textContent ?? '';
      const hudTxt = doc.getElementById('compactHeroShieldBadge')?.textContent ?? '';
      if (psTxt.includes('盾') && hudTxt === psTxt) sawPowerSaveBadge = true;
    }
  }
  await globalThis.waitForV41SettlementDrainV4?.();
  await globalThis.PerpetualDuskV41.session?.waitForPendingWrites?.();

  if (armMode === 'fc8') {
    assert.equal(sawOpenRingAfterPaint, true, 'FC8 paintBattleFrameIfDue must preserve active open ring');
    assert.equal(sawShieldRender, true, 'FC8 arm must render active shield state');
    assert.ok(recCtx.ops.some((o) => o.op === 'stroke' && o.smooth === false), 'FC8 shield must render integer pixel strokes');
  } else if (armMode === 'hd2d') {
    assert.equal(sawOpenRingAfterPaint, true, 'HD2D paintBattleFrameIfDue must preserve active open ring');
    assert.equal(sawShieldRender, true, 'HD2D arm must render active shield state');
  } else if (armMode === 'powersave') {
    assert.equal(sb.frameSeq, startFrameSeq, 'Power-save arm must keep 0 canvas paints');
    assert.equal(sawPowerSaveBadge, true, 'Power-save arm must display static shield indicator');
  }

  const wEnd = cr.v4Session.getLiveWorld();
  const sEnd = globalThis.PerpetualDuskV41.session.getSession();
  return {
    tick: game.combat.tick, worldFrame: wEnd.frame,
    heroHp: Math.round(game.combat.hero.hp * 1000), heroMana: Math.round(game.combat.hero.mana * 1000),
    heroShield: Math.round((game.combat.hero.absorbShield || 0) * 1000), worldShield: Math.round((wEnd.hero.shield || 0) * 1000),
    worldRng: wEnd.rng, sessionRng: sEnd.runtime.rng, cooldowns: wEnd.cooldownEndFrames, gold: sEnd.wallet.gold,
  };
}

const { tmpDir, out } = buildBundle();
try {
  mountMiniDom(1280, 800);
  const modUrl = pathToFileURL(out).href;
  const mod = await import(`${modUrl}?unit=1`);
  verifyAllEightClassesShieldMatrix(mod);
  verifyInstantExpiryAndSafeDegradation(mod);
  verifySameFrameDualManaAndReentry(mod);
  const fc8 = await runSingleParityArm(modUrl, 'fc8');
  const hd2d = await runSingleParityArm(modUrl, 'hd2d');
  const text = await runSingleParityArm(modUrl, 'text');
  const ps = await runSingleParityArm(modUrl, 'powersave');
  assert.deepEqual(fc8, hd2d, 'FC8 vs HD2D combat/shield/RNG/timing parity must be bit-identical');
  assert.deepEqual(hd2d, text, 'HD2D vs Text-Gothic combat/shield/RNG/timing parity must be bit-identical');
  assert.deepEqual(hd2d, ps, 'HD2D vs Power-Save combat/shield/RNG/timing parity must be bit-identical');
  console.log('[V4.9.2 M02 8-Class Shield Lifecycle, Safe Degradation & 4-Arm FC8/HD2D/PowerSave Parity GREEN]');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
