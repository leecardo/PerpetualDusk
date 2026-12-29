#!/usr/bin/env node
/**
 * PerpetualDusk V4.3.0.2 · Carrier Speeds, Construct Cap, Aura Reservation, FHR & Playtest UI Fixes Gate
 * Covers:
 *   - V4.3-M02: 5-carrier isolated local IAS (5B shield, 6B boot, 4A/7A dual-wield main/off, 8B clawBody)
 *   - V4.3-M03: 6A deploySpeedPct & constructCapBonus (+2 -> 5 sentries / 7 mines), 5A/5B/inh manaReservationEfficiency
 *   - V-05 & I-06: 1A-U / 4A-T non-overwriting defensive merges + globalFhrPct hard-control frame reduction
 *   - Playtest Issue 1: Camp blacksmith `#selV41VendorBase` DOM node & options preserved across background refreshes
 *   - Playtest Issue 2: `亮金·星穹长杖` & all caster/weapon bases explicitly display `双手长杖（占用副手）` / `单手法杖`
 *   - Playtest Issue 3: Campfire Hall 8-class order strictly `死灵 → 游侠 → 战士 → 星界 → 德鲁伊 → 骑士 → 元素 → 刺客`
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
  if (proto._v4302Patched) return;
  proto._v4302Patched = true;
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
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4302Gate' } });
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

async function compileFullAppUiBundleV43() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-02-ui-'));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'entry.ts');
  const outFile = path.join(tmpDir, 'ui_bundle_v43_02.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as Formatter from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41ItemFormatterZh.ts'))};`,
      `export * as InvCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainInventoryController.ts'))};`,
      `export * as WsCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainWorkshopController.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outFile}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.png=empty', '--loader:.css=empty',
      '--define:__APP_RELEASE_VERSION__="4.3.0.2"',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  const mod = await import(pathToFileURL(outFile).href);
  return {
    mod,
    cleanup() {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

function makeMasteryBuild(classId, masteryId, branch = 'L') {
  return {
    level: 60,
    normalMilestonesCleared: 5,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 },
    branchChoice: branch,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 60, vit: 80, ene: 60 },
    activeSlotReplacements: [],
  };
}

function verifyM02IsolatedCarrierSpeeds(m) {
  const pm5B = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '5B');
  const fBaseB = m.resolveActionFramesByDomainV43(pm5B.slots.P, {}, 'B', 'main');
  const fSwordLeakB = m.resolveActionFramesByDomainV43(pm5B.slots.P, { mainHandLocalIasPct: 85 }, 'B', 'main');
  const fShieldFastB = m.resolveActionFramesByDomainV43(pm5B.slots.P, { shieldLocalIasPct: 55 }, 'B', 'main');
  assert.equal(fSwordLeakB, fBaseB, '5B shield action frames must ignore main-hand weapon local IAS');
  assert.ok(fShieldFastB < fBaseB, '5B shield local IAS must shorten shield action frames');

  const pm6B = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '6B');
  const fKickBase = m.resolveActionFramesByDomainV43(pm6B.slots.Q, { mainHandLocalIasPct: 80 }, 'K', 'main');
  const fKickBootFast = m.resolveActionFramesByDomainV43(pm6B.slots.Q, { bootLocalIasPct: 55 }, 'K', 'main');
  assert.equal(fKickBase, m.resolveActionFramesByDomainV43(pm6B.slots.Q, {}, 'K', 'main'), '6B kick must ignore claw local IAS');
  assert.ok(fKickBootFast < fKickBase, '6B boot local IAS must shorten Phoenix Kick frames');

  for (const [cid, mid] of [['c4_bloodsworn', '4A'], ['c7_ranger', '7A']]) {
    const w = m.createInitialBattleWorldV4({
      build: makeMasteryBuild(cid, mid, 'L'),
      rng: m.createRngStreamsV4(430201),
      enemies: makeDefaultDummyPackV43(90000),
      dualWieldWeapons: true,
      mainHandLocalIasPct: 75,
      offHandLocalIasPct: 0,
    });
    w.hero.weaponParryChance = 0.45;
    w.enemies[0].markedPrey = true;
    const seenHands = [];
    const seenFrames = [];
    let lastRoot = '';
    for (let i = 0; i < 40 && seenHands.length < 2; i++) {
      m.stepFrameV4(w);
      if (w.activeAction && w.activeAction.rootId !== lastRoot) {
        lastRoot = w.activeAction.rootId;
        if (w.activeAction.slot === 'P') {
          seenHands.push(w.activeAction.activeHand);
          seenFrames.push(w.activeAction.endFrame - w.activeAction.startFrame);
        }
      }
    }
    assert.deepEqual(seenHands, ['main', 'off'], `${mid} dual-wield must alternate main -> off hand`);
    assert.ok(seenFrames[0] < seenFrames[1], `${mid} fast main-hand must execute in fewer frames than slow off-hand (${seenFrames})`);
  }

  const pm8B = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '8B');
  const f8BNaked = m.resolveActionFramesByDomainV43(pm8B.slots.Q, {}, 'C', 'main');
  const f8BPolearmIas = m.resolveActionFramesByDomainV43(pm8B.slots.Q, { mainHandLocalIasPct: 90 }, 'C', 'main');
  assert.equal(f8BPolearmIas, f8BNaked, '8B shapeshift C-base must not inherit 2H weapon local IAS');
}

function verifyM03DeployCapAuraBuffsAndFhr(m) {
  const pm6A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '6A');
  const fDeployBase = m.resolveActionFramesByDomainV43(pm6A.slots.P, {}, 'S', 'main');
  const fDeployWepIas = m.resolveActionFramesByDomainV43(pm6A.slots.P, { globalIasPct: 90, mainHandLocalIasPct: 90 }, 'S', 'main');
  const fDeployFast = m.resolveActionFramesByDomainV43(pm6A.slots.P, { deploySpeedPct: 65 }, 'S', 'main');
  assert.equal(fDeployWepIas, fDeployBase, '6A construct_deploy frames must not scale with weapon/global IAS');
  assert.ok(fDeployFast < fDeployBase, '6A deploySpeedPct must shorten construct_deploy frames');

  const w6AL = m.createInitialBattleWorldV4({
    build: makeMasteryBuild('c6_assassin', '6A', 'L'),
    rng: m.createRngStreamsV4(430202),
    enemies: makeDefaultDummyPackV43(150000),
    constructCap: 8,
    deploySpeedPct: 60,
  });
  assert.equal(m.resolveAssassinConstructCapLimitV43(w6AL, false), 5, '6A sentry cap with +2 bonus must be 5');
  assert.equal(m.resolveAssassinConstructCapLimitV43(w6AL, true), 7, '6A mine cap with +2 bonus must be 7');
  for (let f = 0; f < 85; f++) m.stepFrameV4(w6AL);
  const activeSentries = w6AL.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
  assert.equal(activeSentries.length, 5, '6A Branch L AI must deploy up to unlocked 5 sentries');

  const w5A = m.createInitialBattleWorldV4({
    build: makeMasteryBuild('c5_paladin', '5A', 'L'),
    rng: m.createRngStreamsV4(430203),
    enemies: makeDefaultDummyPackV43(90000),
    manaReservationEfficiency: 0.50,
  });
  w5A.hero.maxMana = 400;
  w5A.hero.mana = 400;
  m.stepFrameV4(w5A);
  assert.equal(w5A.hero.activeAuraId, '5a_aura_concentration');
  assert.equal(w5A.hero.reservedMana, 40, '50% manaReservationEfficiency must lower 20% main aura from 80 to 40');

  const buildInh = {
    ...makeMasteryBuild('c1_elementalist', '1B', 'L'),
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c5_paladin',
      secondaryMasteryId: '5A',
      inheritanceChoiceId: '5a_inh_blessing',
      transmutationChannels: [],
    },
    secondaryPoints: { r: 2, t: 0, inh: 5, k: 0 },
  };
  const wInh = m.createInitialBattleWorldV4({
    build: buildInh,
    rng: m.createRngStreamsV4(430204),
    enemies: makeDefaultDummyPackV43(90000),
    manaReservationEfficiency: 0.50,
  });
  assert.equal(wInh.hero.activeAuraId, 'sec_5a_blessing');
  assert.equal(wInh.hero.reservedMana, Math.floor(wInh.hero.maxMana * 0.15 * 0.50));

  const w1A = m.createInitialBattleWorldV4({
    build: makeMasteryBuild('c1_elementalist', '1A', 'L'),
    rng: m.createRngStreamsV4(430205),
    enemies: makeDefaultDummyPackV43(90000),
    gearManaShieldRatio: 0.50,
    manaShieldRatio: 0.50,
  });
  m.stepFrameV4(w1A);
  assert.ok(w1A.hero.manaShieldRatio > 0.50 && w1A.hero.manaShieldRatio <= 0.75, `1A-U must boost 0.50 gear MS`);

  const w4A = m.createInitialBattleWorldV4({
    build: makeMasteryBuild('c4_bloodsworn', '4A', 'L'),
    rng: m.createRngStreamsV4(430206),
    enemies: makeDefaultDummyPackV43(90000),
    gearParryChance: 0.30,
    weaponParryChance: 0.30,
    globalFhrPct: 100,
  });
  m.stepFrameV4(w4A);
  assert.ok(w4A.hero.weaponParryChance >= 0.45 && w4A.hero.weaponParryChance <= 0.50, `4A-T must boost 0.30 gear parry`);

  const scaledDur = m.applyHeroHardControlV43(w4A, 20);
  assert.equal(scaledDur, 10, '+100% globalFhrPct must halve 20f hard control to 10f');
  for (let i = 0; i < 9; i++) m.stepFrameV4(w4A);
  assert.equal(w4A.hero.isHardControlled, true);
  m.stepFrameV4(w4A);
  assert.equal(w4A.hero.isHardControlled, false, 'Hard control must clear after FHR-shortened 10 frames');
}

function verifyIssue2StaffHandednessLabels(ui) {
  const { CoreSim: m, Formatter: fmt } = ui;
  const mkItem = (baseId, rarity = 'rare') => {
    const base = m.FORMAL_CATALOG_V41.getBaseById(baseId);
    return {
      itemUid: `test_${baseId}`, baseId, tier: base.tier, rarity, itemLevel: 25,
      maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
      remainingFp: 20, maxInitialFp: 24, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
      locked: false, affixes: [], totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 15, dropSalvageDust: 2,
    };
  };

  const astralStaffBase = m.ALL_90_ITEM_BASES_V41.find((b) => b.label === '星穹长杖');
  assert.ok(astralStaffBase, 'Must find 星穹长杖 in ALL_90_ITEM_BASES_V41');
  const rareStaff = mkItem(astralStaffBase.baseId, 'rare');
  assert.equal(m.formatEquipmentDisplayNameV41(rareStaff, m.FORMAL_CATALOG_V41), '亮金·星穹长杖');
  const staffSub = fmt.formatCompactItemSubtitleZhV41(rareStaff);
  assert.match(staffSub, /稀有亮金 · 普通阶主手兵刃 · 双手长杖（占用副手）/, `Expected 双手长杖（占用副手） in "${staffSub}"`);
  const staffTip = fmt.renderFullItemTooltipHtmlV41(rareStaff);
  assert.match(staffTip, /基础物理伤害：46 \(14 帧动作基底 · 双手长杖（占用副手）\)/);

  const wandBase = m.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'wand' && b.tier === 'normal');
  assert.match(fmt.formatCompactItemSubtitleZhV41(mkItem(wandBase.baseId)), /单手法杖/);
  const focusBase = m.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'caster_focus' && b.tier === 'normal');
  assert.match(fmt.formatCompactItemSubtitleZhV41(mkItem(focusBase.baseId)), /副手法器/);
  const bowBase = m.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'bow' && b.tier === 'normal');
  assert.match(fmt.formatCompactItemSubtitleZhV41(mkItem(bowBase.baseId)), /双手弓（可配箭袋）/);
}

async function verifyIssue1DropdownPreservationAndIssue3CampfireOrder(doc, ui) {
  const boot = await ui.UiShell.bootPerpetualDuskBrowserApp();
  assert.equal(boot.phase, 'ACTIVE', boot.errorMessage);

  // Issue 3: Campfire Hall 8-class order: 死灵 游侠 战士 星界 德鲁伊 骑士 元素 刺客
  const expectedIds = [
    'necrotic_artifice', 'valkyrie_ranger', 'zealot_penitent', 'horadric_arcanist',
    'primal_druid', 'holy_crusader', 'storm_sorcery', 'shadow_assassin',
  ];
  const expectedNames = ['死灵法师', '逐风游侠', '血誓战士', '星界术士', '荒野德鲁伊', '圣辉骑士', '元素法师', '暮影刺客'];
  assert.deepEqual([...ui.CoreSim.CAMPFIRE_8_ARC_ORDER_V4], expectedIds);

  const priCards = doc.getElementById('campfirePrimaryCards');
  const btns = priCards.querySelectorAll('[data-camp-pri]');
  assert.equal(btns.length, 8);
  assert.deepEqual(btns.map((b) => b.getAttribute('data-camp-pri')), expectedIds);
  assert.deepEqual(btns.map((b) => b.textContent.trim()), expectedNames);

  // Quick-start Lv.1 hero, enter Inventory -> Materials -> Currencies, and test Issue 1 dropdown preservation
  await doc.getElementById('btnCampfireQuickStartLv1').click();
  await doc.getElementById('mainTabNav').querySelector('[data-tab="inventory"]').click();
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="currencies"]').click();

  const v41 = globalThis.PerpetualDuskV41.session;
  const selBefore = doc.getElementById('selV41VendorBase');
  assert.ok(selBefore, 'Inventory currencies pane must mount #selV41VendorBase');
  assert.match(selBefore.innerHTML, /双手长杖|单手法杖/, 'Vendor dropdown options must display handedness tags');
  const optBefore = selBefore.children[0];
  const chosenVal = selBefore.children[Math.min(2, selBefore.children.length - 1)].getAttribute('value');
  selBefore.value = chosenVal;
  doc.activeElement = selBefore;

  for (let wave = 1; wave <= 5; wave++) {
    await v41.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: v41.getSession().rev,
      goldDelta: 35, dustDelta: 2, shardDelta: 1, emberDelta: 0,
      droppedEquipment: [], droppedRunes: {}, droppedGems: {}, droppedJewels: [], droppedRelics: [],
    });
    ui.InvCtrl.renderV41MainInventoryWorkspace(v41);
  }

  const selAfter = doc.getElementById('selV41VendorBase');
  assert.equal(selAfter, selBefore, 'Inventory #selV41VendorBase DOM node must NOT be replaced during wave refreshes');
  assert.equal(selAfter.children[0], optBefore, 'Inventory #selV41VendorBase <option> children must NOT be recreated');
  assert.equal(selAfter.value, chosenVal, 'Selected vendor base value must remain intact across wave refreshes');

  await doc.getElementById('mainTabNav').querySelector('[data-tab="workshop"]').click();
  ui.InvCtrl.renderV41MainInventoryWorkspace(v41);
  await doc.getElementById('wsNavBtn_gamble').click();
  const allVendorSels = doc.querySelectorAll('#selV41VendorBase');
  assert.equal(allVendorSels.length, 1, 'Only one #selV41VendorBase may exist in DOM when switching to Workshop Gamble');
  const wsSelBefore = allVendorSels[0];
  const wsOptBefore = wsSelBefore.children[0];
  doc.activeElement = wsSelBefore;
  for (let i = 0; i < 4; i++) ui.WsCtrl.renderV41MainWorkshopBench(v41);
  assert.equal(doc.querySelectorAll('#selV41VendorBase')[0], wsSelBefore, 'Workshop #selV41VendorBase must NOT be replaced');
  assert.equal(wsSelBefore.children[0], wsOptBefore, 'Workshop #selV41VendorBase <option> children must NOT be recreated');
}

async function main() {
  const coreProbe = await compileCoreSimProbeV43('pd-v43-02-core-');
  try {
    verifyM02IsolatedCarrierSpeeds(coreProbe.mod);
    verifyM03DeployCapAuraBuffsAndFhr(coreProbe.mod);
  } finally {
    coreProbe.cleanup();
  }

  const doc = mountMockBrowserGlobals();
  const uiProbe = await compileFullAppUiBundleV43();
  try {
    verifyIssue2StaffHandednessLabels(uiProbe.mod);
    await verifyIssue1DropdownPreservationAndIssue3CampfireOrder(doc, uiProbe.mod);
  } finally {
    uiProbe.cleanup();
  }

  console.log('[V4.3.0.2 Carriers, Auras, FHR & Playtest UI Fixes Gate GREEN] M02 + M03 + Issues 1/2/3 verified.');
  process.exit(0);
}

main().catch((err) => {
  console.error('[V4.3.0.2 Gate FAILED]', err);
  process.exit(1);
});
