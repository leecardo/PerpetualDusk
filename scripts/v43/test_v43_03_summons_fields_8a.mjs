#!/usr/bin/env node
/**
 * PerpetualDusk V4.3.0.3 · Summons, Persistent Fields, 8A Wind-Cold/Fire, Ailment Scaling & Unified UI Focus Guard Gate
 * Covers: V4.3-M04 (I-01), V4.3-M05 (II-01..03), II-04 Ailment DoT %inc/flat scaling,
 * Unified UI Focus Guard + 3 remaining controls + Grail/Codex handedness labels across all 21 main/off categories.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { compileCoreSimProbeV43, makeDefaultDummyPackV43 } from './_auditHelpersV43.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function installDomCanvasExtensions() {
  const proto = MiniElement.prototype;
  if (proto._v4303Patched) return;
  proto._v4303Patched = true;
  const grad = { addColorStop() { return this; } };
  proto.getContext = function (kind) {
    if (kind !== '2d') return null;
    if (!this._ctx2d) {
      this._ctx2d = new Proxy(
        {
          canvas: this, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
          measureText: (t) => ({ width: String(t ?? '').length * 7 }),
          createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
          getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }),
          putImageData() {}, fillRect() {}, clearRect() {},
        },
        { get: (t, p) => (p in t ? t[p] : () => {}), set: (t, p, v) => { t[p] = v; return true; } },
      );
    }
    return this._ctx2d;
  };
  proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 960, bottom: 300, width: 960, height: 300, x: 0, y: 0 });
  proto.removeAttribute = function (n) { delete this.attributes[n]; };
  proto.hasAttribute = function (n) { return n in this.attributes; };
  proto.replaceChildren = function (...ch) { this.textContent = ''; for (const c of ch) this.appendChild(c); };
  proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
  proto.click = function () { return this.triggerAsync('click'); };
  if (typeof proto.contains !== 'function') {
    proto.contains = function (target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode ?? cur.parentElement ?? null;
      }
      return false;
    };
  }
}

function mountMockBrowserGlobals() {
  installDomCanvasExtensions();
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4303Gate' },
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

async function compileFullAppUiBundleV4303() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-03-ui-'));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'entry.ts');
  const outFile = path.join(tmpDir, 'ui_bundle_v43_03.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as Ports from ${JSON.stringify(path.join(ROOT, 'src/core-sim/ports.ts'))};`,
      `export * as GrailCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainGrailController.ts'))};`,
      `export * as HudCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/hudAndViewsController.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outFile}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.png=empty', '--loader:.css=empty',
      '--define:__APP_RELEASE_VERSION__="4.3.0.3"',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  const mod = await import(pathToFileURL(outFile).href);
  return { mod, cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }) };
}

function makeMasteryBuild(classId, masteryId, branch = 'L', level = 65) {
  return {
    level, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: branch,
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 60, vit: 80, ene: 60 }, activeSlotReplacements: [],
  };
}

function makeDualBuild(m, priClass, priMastery, branch, secClass, secMastery, inhId, extraSec = {}) {
  const secDef = m.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((s) => s.masteryId === secMastery);
  const pair = m.V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
    (p) => p.primaryClassId === priClass && p.secondaryClassId === secClass,
  );
  return {
    level: 70, normalMilestonesCleared: 5, primaryClassId: priClass, primaryMasteryId: priMastery,
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: branch,
    secondary: {
      kind: 'dual_class', secondaryClassId: secClass, secondaryMasteryId: secMastery,
      resonanceChoiceId: secDef?.resonanceChoices[0]?.choiceId,
      transmutationChannels: secDef?.transmutationChannels[0]
        ? [{ channelId: secDef.transmutationChannels[0].channelId, points: 5 }] : [],
      inheritanceChoiceId: inhId ?? secDef?.inheritanceChoices[0]?.choiceId,
      keystoneAdaptationId: pair?.pairId,
      ...extraSec,
    },
    secondaryPoints: { r: 6, t: 5, inh: 10, k: 6 },
    allocatedAttributes: { str: 70, dex: 70, vit: 90, ene: 80 }, activeSlotReplacements: [],
  };
}

function runDealtDamage(m, world, frames = 220) {
  const startHp = world.enemies[0].life;
  for (let f = 0; f < frames && world.enemies[0].life > 0; f++) {
    m.stepFrameV4(world, { emitStageProjection: false });
  }
  return startHp - world.enemies[0].life;
}

function verifyM04PrimarySummonScaling(m) {
  for (const [cid, mid] of [['c2_necromancer', '2A'], ['c8_druid', '8C']]) {
    const mkSummonWorld = (opts = {}) => {
      const w = m.createInitialBattleWorldV4({
        build: makeMasteryBuild(cid, mid, 'L', 65), rng: m.createRngStreamsV4(430301),
        enemies: makeDefaultDummyPackV43(350000, [75, 25, 75, 25, 25, 25]),
        commandPerm: opts.commandPerm ?? 0, summonDamageInc: opts.summonDamageInc ?? 0,
        summonIasPct: opts.summonIasPct ?? 0, summonLifeInc: opts.summonLifeInc ?? 0, desiredSummonCapUsed: 10,
      });
      if (opts.sourcePenetration) {
        w.hero.sourcePenetration = opts.sourcePenetration;
        m.syncActiveCompanionStatsOnLoadoutChangeV43(w);
      }
      return w;
    };

    const wBase = mkSummonWorld();
    const dealtBase = runDealtDamage(m, wBase, 240);
    const dealtDmg = runDealtDamage(m, mkSummonWorld({ summonDamageInc: 0.65 }), 240);
    assert.ok(dealtDmg > dealtBase * 1.18, `${mid} summonDamageInc must scale live summon damage`);

    const wIas = mkSummonWorld({ summonIasPct: 75 });
    const dealtIas = runDealtDamage(m, wIas, 240);
    const baseUnit = wBase.companions.find((u) => u.category === 'Undead' || u.category === 'Beast');
    const fastUnit = wIas.companions.find((u) => u.category === 'Undead' || u.category === 'Beast');
    assert.ok(fastUnit.actionIntervalFrames < baseUnit.actionIntervalFrames, `${mid} summonIasPct must shorten frames`);
    assert.ok(dealtIas > dealtBase, `${mid} summonIasPct must increase total damage`);

    const wLife = mkSummonWorld({ summonLifeInc: 0.60 });
    runDealtDamage(m, wLife, 40);
    const lifeUnit = wLife.companions.find((u) => u.role === baseUnit.role);
    assert.ok(lifeUnit.maxLife > baseUnit.maxLife * 1.45, `${mid} summonLifeInc must increase companion maxLife`);

    const dealtPen = runDealtDamage(m, mkSummonWorld({ sourcePenetration: [40, 0, 40, 0, 0, 0] }), 240);
    assert.ok(dealtPen > dealtBase * 1.40, `${mid} summons must inherit hero sourcePenetration`);
  }
}

function verifyM04SecondarySummonsAndLiveRefresh(m) {
  const wWolf78 = m.createInitialBattleWorldV4({
    build: makeDualBuild(m, 'c7_ranger', '7B', 'R', 'c8_druid', '8C', '8c_inh_focus_order', { enableSingleWolfPath: true }),
    rng: m.createRngStreamsV4(430302), enemies: makeDefaultDummyPackV43(200000),
    summonLifeInc: 0.50, summonIasPct: 70,
  });
  wWolf78.hero.sourcePenetration = [28, 0, 0, 0, 0, 0];
  m.syncActiveCompanionStatsOnLoadoutChangeV43(wWolf78);
  const loneWolf = wWolf78.companions.find((u) => u.uid === 'keystone_single_wolf_78');
  assert.ok(loneWolf && loneWolf.actionIntervalFrames < 13);
  assert.deepEqual(loneWolf.sourcePenetration, [28, 0, 0, 0, 0, 0]);

  const wSecUndead = m.createInitialBattleWorldV4({
    build: makeDualBuild(m, 'c1_elementalist', '1A', 'L', 'c2_necromancer', '2A', '2a_inh_undead'),
    rng: m.createRngStreamsV4(430303), enemies: makeDefaultDummyPackV43(200000),
    summonLifeInc: 0.50, summonIasPct: 70,
  });
  const secSkel = wSecUndead.companions.find((u) => u.uid.startsWith('sec_undead_'));
  assert.ok(secSkel && secSkel.actionIntervalFrames < 16);

  const wLiveSync = m.createInitialBattleWorldV4({
    build: makeMasteryBuild('c8_druid', '8C', 'L', 60),
    rng: m.createRngStreamsV4(430304), enemies: makeDefaultDummyPackV43(300000),
  });
  m.stepFrameV4(wLiveSync, { emitStageProjection: false });
  const beastsBefore = wLiveSync.companions.filter((u) => u.category === 'Beast');
  assert.equal(beastsBefore.length, 3);
  const w1 = beastsBefore[0];
  const oldMax = w1.maxLife;
  const oldAtk = w1.attackScalar;
  const oldFrames = w1.actionIntervalFrames;
  w1.life = Math.round(oldMax * 0.50);

  wLiveSync.build = { ...wLiveSync.build, level: 78 };
  Object.assign(wLiveSync.hero, {
    commandPerm: 45, summonCap: 8, summonLifeInc: 0.60, summonIasPct: 70,
    summonDamageInc: 0.45, sourcePenetration: [32, 0, 0, 0, 0, 0],
  });
  m.syncActiveCompanionStatsOnLoadoutChangeV43(wLiveSync);

  assert.ok(w1.maxLife > oldMax * 1.6);
  assert.ok(Math.abs(w1.life / w1.maxLife - 0.50) <= 0.02, 'Mid-combat sync must conserve wolf HP ratio');
  assert.ok(w1.attackScalar > oldAtk && w1.actionIntervalFrames < oldFrames);
  assert.deepEqual(w1.sourcePenetration, [32, 0, 0, 0, 0, 0]);
  assert.equal(wLiveSync.companions.filter((u) => u.category === 'Beast').length, 4);
}

function verifyM05HammersSentriesAnd8A(m) {
  for (const [cid, mid, secCid, secMid] of [
    ['c5_paladin', '5A', 'c3_astromancer', '3A'],
    ['c6_assassin', '6A', 'c1_elementalist', '1A'],
  ]) {
    const wSingle = m.createInitialBattleWorldV4({
      build: makeMasteryBuild(cid, mid, 'L', 70), rng: m.createRngStreamsV4(430310), enemies: makeDefaultDummyPackV43(300000),
    });
    const wDual = m.createInitialBattleWorldV4({
      build: makeDualBuild(m, cid, mid, 'L', secCid, secMid), rng: m.createRngStreamsV4(430310), enemies: makeDefaultDummyPackV43(300000),
    });
    for (let f = 0; f < 45; f++) {
      m.stepFrameV4(wSingle, { emitStageProjection: false });
      m.stepFrameV4(wDual, { emitStageProjection: false });
    }
    const kind = mid === '5A' ? 'hammer' : 'sentry';
    const objS = wSingle.persistentObjects.find((o) => o.kind === kind && o.terminationReason === null);
    const objD = wDual.persistentObjects.find((o) => o.kind === kind && o.terminationReason === null);
    assert.ok(objS && objD && objD.basePulseScalar > objS.basePulseScalar * 1.08);
  }

  const pm8A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '8A');
  assert.equal(pm8A.slots.P.components[0].nativeElement, 'cold');
  assert.equal(pm8A.slots.Q.components[0].nativeElement, 'fire');

  const mk8A = (aff) => {
    const w = m.createInitialBattleWorldV4({
      build: makeMasteryBuild('c8_druid', '8A', 'L', 70), rng: m.createRngStreamsV4(430315),
      enemies: makeDefaultDummyPackV43(400000, [25, 55, 55, 25, 25, 25]), desiredPersistentFieldCount: 3,
    });
    if (aff) {
      w.hero.globalIncByElement = [0, 0.75, 0.85, 0, 0, 0];
      w.hero.spellAddedFlat = [0, 45, 50, 0, 0, 0];
      w.hero.sourcePenetration = [0, 30, 30, 0, 0, 0];
    }
    return w;
  };
  const w8ABase = mk8A(false);
  const w8AAff = mk8A(true);
  let sawChill = false;
  let sawBoth = false;
  for (let f = 0; f < 220; f++) {
    m.stepFrameV4(w8ABase, { emitStageProjection: false });
    m.stepFrameV4(w8AAff, { emitStageProjection: false });
    const act = w8AAff.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null);
    if (act.some((o) => o.element === 'cold') && act.some((o) => o.element === 'fire')) sawBoth = true;
    if ((w8AAff.enemies[0].chilledUntil ?? 0) > w8AAff.frame) sawChill = true;
  }
  assert.ok(sawBoth && sawChill, '8A Branch L must coexist wind+fire fields and accumulate chill');
  assert.ok((400000 - w8AAff.enemies[0].life) > (400000 - w8ABase.enemies[0].life) * 2.1);
}

function verifyM05Orbit3AAndAilmentDots(m) {
  const mk3A = (aff) => {
    const w = m.createInitialBattleWorldV4({
      build: makeMasteryBuild('c3_astromancer', '3A', 'L', 70), rng: m.createRngStreamsV4(430320),
      enemies: makeDefaultDummyPackV43(350000, [25, 25, 25, 25, 25, 55]),
    });
    if (aff) {
      w.hero.globalIncByElement = [0, 0, 0, 0, 0, 0.80];
      w.hero.spellAddedFlat = [0, 0, 0, 0, 0, 48];
      w.hero.sourcePenetration = [0, 0, 0, 0, 0, 30];
      w.hero.combatEffects = { ...(w.hero.combatEffects ?? {}), fieldAndConstructInc: 0.35 };
    }
    return w;
  };
  const w3ABase = mk3A(false);
  const w3AAff = mk3A(true);
  const d3ABase = runDealtDamage(m, w3ABase, 180);
  const d3AAff = runDealtDamage(m, w3AAff, 180);
  assert.ok(d3AAff > d3ABase * 1.9, '3A total damage must scale with magic %inc, flat, pen & fieldAndConstructInc');

  const mkDotProbe = (incPoison) => {
    const w = m.createInitialBattleWorldV4({
      build: makeMasteryBuild('c2_necromancer', '2B', 'L', 70), rng: m.createRngStreamsV4(430325),
      enemies: makeDefaultDummyPackV43(300000, [0, 0, 0, 0, 0, 0]),
    });
    w.hero.globalIncByElement = [0, 0, 0, 0, incPoison, 0];
    w.hero.spellAddedFlat = [0, 0, 0, 0, incPoison > 0 ? 60 : 0, 0];
    return w;
  };
  assert.ok(runDealtDamage(m, mkDotProbe(1.0), 160) > runDealtDamage(m, mkDotProbe(0), 160) * 1.45);
}

async function verifyUnifiedFocusGuardAndHandednessUi(doc, ui) {
  const baseRows = ui.CoreSim.queryCodexEntriesV41({ section: 'base' });
  assert.equal(baseRows.length, 90);
  const findCatSub = (cat) => {
    const b = ui.CoreSim.ALL_90_ITEM_BASES_V41.find((x) => x.category === cat);
    return baseRows.find((r) => r.entryId === b.baseId).subtitle;
  };
  assert.match(findCatSub('staff'), /双手长杖·占用副手/);
  assert.match(findCatSub('wand'), /单手法杖/);
  assert.match(findCatSub('bow'), /双手弓·可配箭袋/);
  assert.match(findCatSub('heavy_crossbow'), /双手重弩·可配箭袋/);
  assert.match(findCatSub('two_hand_sword'), /双手巨剑·占用副手/);
  assert.match(findCatSub('two_hand_mace'), /双手战槌·占用副手/);
  assert.match(findCatSub('polearm'), /双手长柄武器·占用副手/);
  assert.match(findCatSub('scepter'), /单手权杖/);
  assert.match(findCatSub('light_shield'), /单手轻盾/);
  assert.match(findCatSub('caster_focus'), /副手法器/);
  assert.match(findCatSub('quiver'), /远程箭袋/);

  for (const row of ui.CoreSim.queryCodexEntriesV41({ section: 'unique' })) {
    const entry = ui.CoreSim.getEndgameCatalogEntryByIdV41(row.entryId);
    const b = ui.CoreSim.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
    if (b && (b.allowedHeroSlots[0] === 'mainHand' || b.allowedHeroSlots[0] === 'offHand')) {
      assert.match(row.subtitle, /单手|双手|副手法器|远程箭袋/);
    }
  }

  await ui.UiShell.bootPerpetualDuskBrowserApp();
  await doc.getElementById('btnCampfireQuickStartLv1').click();
  ui.UiShell.switchMainTab('grail');
  const grailGrid = doc.getElementById('grailCollectionGrid');
  assert.match(grailGrid.innerHTML, /双手长杖（占用副手）|单手法杖|单手剑/);
  await grailGrid.querySelector('[data-grail-card-open]').click();
  assert.equal(doc.getElementById('grailPinnedDetailPanel').classList.contains('hidden'), false);

  const grailSelBefore = doc.getElementById('selV41MainGrailMastery');
  const grailOptBefore = grailSelBefore.children[1];
  grailSelBefore.value = '8A';
  doc.activeElement = grailSelBefore;
  const statsBefore = ui.UiShell.getGlobalFocusGuardStatsV43();
  ui.Ports.getUiHooks().renderAll();
  assert.ok(ui.UiShell.getGlobalFocusGuardStatsV43().deferredCount > statsBefore.deferredCount);
  ui.GrailCtrl.renderV41MainGrailSanctuary();
  assert.equal(doc.getElementById('selV41MainGrailMastery'), grailSelBefore);
  assert.equal(grailSelBefore.children[1], grailOptBefore);

  doc.activeElement = null;
  ui.UiShell.switchMainTab('character');
  ui.CoreSim.Game.gambitPreset = 'custom';
  const customBtn = doc.querySelector('[data-gambit-preset="custom"]');
  if (customBtn) await customBtn.click();
  ui.HudCtrl.renderGambitAndAtlasView();
  const thInpBefore = doc.getElementById('gambitRulesList').querySelector('[data-gambit-th]');
  doc.activeElement = thInpBefore;
  thInpBefore.value = '47';
  ui.Ports.getUiHooks().renderAll();
  ui.HudCtrl.renderGambitAndAtlasView();
  const thInpAfter = doc.getElementById('gambitRulesList').querySelector('[data-gambit-th]');
  assert.equal(thInpAfter, thInpBefore);
  assert.equal(thInpAfter.value, '47');

  doc.activeElement = null;
  ui.CoreSim.Stage8Runtime.openOfflineDispatchModal(0);
  const routeSelBefore = doc.getElementById('offlineModalBody').querySelector('[data-slot-route]');
  const routeOptBefore = routeSelBefore.children[0];
  doc.activeElement = routeSelBefore;
  for (let i = 0; i < 4; i++) ui.CoreSim.Stage8Runtime.renderOfflineModalContent();
  assert.equal(doc.getElementById('offlineModalBody').querySelector('[data-slot-route]'), routeSelBefore);
  assert.equal(routeSelBefore.children[0], routeOptBefore);
}

async function main() {
  const coreProbe = await compileCoreSimProbeV43('pd-v43-03-core-');
  try {
    verifyM04PrimarySummonScaling(coreProbe.mod);
    verifyM04SecondarySummonsAndLiveRefresh(coreProbe.mod);
    verifyM05HammersSentriesAnd8A(coreProbe.mod);
    verifyM05Orbit3AAndAilmentDots(coreProbe.mod);
  } finally {
    coreProbe.cleanup();
  }

  const doc = mountMockBrowserGlobals();
  const uiProbe = await compileFullAppUiBundleV4303();
  try {
    await verifyUnifiedFocusGuardAndHandednessUi(doc, uiProbe.mod);
  } finally {
    uiProbe.cleanup();
  }

  console.log('[V4.3.0.3 Summons, Persistent Fields, 8A, Ailments & Unified Focus Guard Gate GREEN] M04 + M05 + II-04 + UI Focus/Handedness verified.');
  process.exit(0);
}

main().catch((err) => {
  console.error('[V4.3.0.3 Gate FAILED]', err);
  process.exit(1);
});
