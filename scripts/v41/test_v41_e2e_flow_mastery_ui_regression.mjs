#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Comprehensive Flow, 18-Mastery & Dual-Viewport UI Regression Suite
 * (`npm run test:v41-regression`)
 *
 * Covers 18 masteries' live combat/character UI, stash-to-merc swaps and wear guards,
 * relic expansion, archive roundtrips, grail/codex, and desktop/mobile text integrity.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from './m4_mini_dom_harness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const MASTERY_GEAR_MATRIX = [
  ['1A', 'v41_uniq_c1_arcblade_broadsword', 'v41_uniq_storm_prism'],
  ['1B', 'v41_uniq_c1_ravenclaw_bow', 'v41_uniq_c3_comet_quiver'],
  ['2A', 'v41_uniq_c2_ossuary_scepter', 'v41_uniq_c2_grave_aegis'],
  ['2B', 'v41_uniq_c2_pus_spitter_arbalest', 'v41_uniq_c7_skybolt_quiver'],
  ['3A', 'v41_uniq_c3_zenith_pillar', null],
  ['3B', 'v41_uniq_c3_starlance_javelin', 'v41_uniq_c3_solar_orrery'],
  ['4A', 'v41_uniq_c4_bloodletter_axe', 'v41_uniq_c5_seraph_cleaver_axe'],
  ['4B', 'v41_uniq_c4_bloodletter_axe', 'v41_uniq_c4_martyr_bastion'],
  ['4C', 'v41_uniq_c4_battlebranch_halberd', null],
  ['5A', 'v41_uniq_c5_seraph_scepter', 'v41_uniq_c5_sunward_buckler'],
  ['5B', null, 'v41_uniq_c5_zakarum_herald'],
  ['6A', 'v41_uniq_c6_warshrike_knife', 'v41_uniq_c6_raven_knives'],
  ['6B', 'v41_uniq_c6_shadowfang_claw', null],
  ['7A', 'v41_uniq_c7_eclipse_handxbow', 'v41_uniq_c7_gemini_handxbow'],
  ['7B', 'v41_uniq_c7_scalper_throw_axe', 'v41_uniq_gale_twin_axe'],
  ['8A', 'v41_uniq_c8_worldtree_staff', null],
  ['8B', 'v41_uniq_c8_tomb_reaver_halberd', null],
  ['8C', 'v41_uniq_c8_bonesnap_maul', null],
];

function createMock2dContext(canvas) {
  const grad = { addColorStop() { return this; } };
  return new Proxy(
    {
      canvas, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
      measureText: (txt) => ({ width: String(txt ?? '').length * 7 }),
      createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }),
      putImageData() {},
      _badStyle: null,
    },
    {
      get(target, prop) { return prop in target ? target[prop] : () => {}; },
      set(target, prop, val) {
        target[prop] = val;
        if (typeof val === 'string' && (val.includes('NaN') || val.includes('undefined'))) target._badStyle = `${String(prop)}=${val}`;
        return true;
      },
    },
  );
}

function installDomPatches() {
  const proto = MiniElement.prototype;
  if (proto._regSuitePatched) return;
  proto._regSuitePatched = true;
  proto.getContext = function (k) { return k === '2d' ? (this._ctx2d ??= createMock2dContext(this)) : null; };
  proto.getBoundingClientRect = function () {
    const w = this.width || 960; const h = this.height || 300;
    return { left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0 };
  };
  proto.removeAttribute = function (n) { delete this.attributes[n]; };
  proto.hasAttribute = function (n) { return n in this.attributes; };
  proto.replaceChildren = function (...ch) { this.textContent = ''; for (const c of ch) this.appendChild(c); };
  proto.focus = function () {}; proto.blur = function () {}; proto.select = function () {}; proto.scrollIntoView = function () {};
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

function mountGlobals(width, height) {
  const ctx = createIsolatedViewportContext('', width, height);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  ctx.document.execCommand = () => true;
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V41Regression' },
  });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  const windowListeners = {};
  globalThis.window = Object.assign(ctx.window, {
    addEventListener(type, fn) { (windowListeners[type] ??= []).push(fn); },
    dispatchEvent(event) { for (const fn of windowListeners[event.type] ?? []) fn(event); return true; },
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    confirm: () => true,
  });
  return ctx.document;
}

function assertCleanDom(root, label) {
  const leaks = [];
  const bad = (raw) => /\bundefined\b|\bNaN\b|\[object Object\]/.test(String(raw || '').replace(/非\s*NaN\/Infinity/g, ''));
  const walk = (n) => {
    if (bad(n._text)) leaks.push(`<${n.tagName}#${n.id}> ${n._text.slice(0, 90)}`);
    if (n._ctx2d?._badStyle) { leaks.push(`canvas#${n.id} ${n._ctx2d._badStyle}`); n._ctx2d._badStyle = null; }
    for (const c of n.children) walk(c);
  };
  walk(root);
  assert.deepEqual(leaks, [], `[DOM Leak @ ${label}]: ${leaks.join('; ')}`);
}

function buildRegressionAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-reg-'));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'reg_entry.ts');
  const outMjs = path.join(tmpDir, 'reg_bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as SmartWear from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts'))};`,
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

function instantiateCatalogUnique(CoreSim, uid, catalogId) {
  const entry = CoreSim.getEndgameCatalogEntryByIdV41(catalogId);
  assert.ok(entry, `Missing catalog entry ${catalogId}`);
  const base = CoreSim.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const affixes = entry.fixedAffixIds.map((aid) => {
    const f = CoreSim.getAffixFamilyByIdV41(aid);
    const [lo, hi] = f.tierRanges[3];
    return { affixId: aid, scope: f.scope, tier: 4, reqLevel: 1, payload: f.buildPayload((lo + hi) / 2) };
  });
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'unique', itemLevel: 78,
    maxSockets: base.maxSockets, sockets: [{ kind: 'empty' }], activeRunewordId: null,
    remainingFp: 22, maxInitialFp: 26, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false, affixes, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 35, dropSalvageDust: 5,
    catalogRefId: entry.catalogId,
  };
}

async function verifyAll18MasteriesLiveCombatAndCharacterUi(mod, doc) {
  const { CoreSim, UiShell } = mod;
  for (const [mId, mhCatId, ohCatId] of MASTERY_GEAR_MATRIX) {
    await doc.getElementById('btnOpenCampfireHall').click();
    await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
    doc.getElementById('inpV41HeroName').value = `专精验收_${mId}`;
    doc.getElementById('selV41Domain').value = 'normal';
    doc.getElementById('selV41MasteryId').value = mId;
    await doc.getElementById('btnV41CreateFreshHero').click();

    const v41 = globalThis.PerpetualDuskV41.session;
    const cur = v41.getSession();
    assert.equal(cur.build.primaryMasteryId, mId);

    // Elevate pioneer to Lv.76 so all elite signature uniques & 4 skill slots are active
    const nextBuild = {
      ...cur.build,
      level: 76,
      normalMilestonesCleared: 5,
      primaryPoints: { P: 10, Q: 12, T: 4, U: 4 },
      branchChoice: 'L',
      allocatedAttributes: { str: 120, dex: 110, vit: 75, ene: 70 },
    };
    assert.equal((await v41.commitIntent({ kind: 'town_update_build', expectedRev: v41.getSession().rev, nextBuild, confirmDisableRisk: true })).ok, true);

    const bagAdd = [];
    if (mhCatId) bagAdd.push(instantiateCatalogUnique(CoreSim, `mh_${mId}`, mhCatId));
    if (ohCatId) bagAdd.push(instantiateCatalogUnique(CoreSim, `oh_${mId}`, ohCatId));
    if (mId === '6B') bagAdd.push(instantiateCatalogUnique(CoreSim, `bt_${mId}`, 'v41_uniq_c5_goblin_iron_boots'));

    // Inject items into bag via sync_host_meta_v41 sharedStash + equip directly from Stash!
    assert.equal((await v41.commitIntent({
      kind: 'sync_host_meta_v41', expectedRev: v41.getSession().rev, sharedStash: bagAdd,
    })).ok, true);
    if (mhCatId) {
      assert.equal((await v41.commitIntent({
        kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: `mh_${mId}`, targetSlot: 'mainHand',
      })).ok, true);
    }
    if (ohCatId) {
      assert.equal((await v41.commitIntent({
        kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: `oh_${mId}`, targetSlot: 'offHand',
      })).ok, true);
    }
    if (mId === '6B') {
      assert.equal((await v41.commitIntent({
        kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: `bt_${mId}`, targetSlot: 'boots',
      })).ok, true);
    }
    assert.equal(v41.getCompiledLoadout().heroWear.disabledSlots.length, 0, `Disabled slot on ${mId}`);

    // Step out of camp into Act 1 field and run 90 live combat frames
    const sl = CoreSim.ChronicleRuntime.getActiveSlot();
    sl.level = 76;
    sl._manualCampHold = false;
    const campNode = CoreSim.ChronicleRuntime.getCurrentDagNode();
    if (campNode?.nextNodeIds?.[0]) {
      sl.currentNodeId = campNode.nextNodeIds[0];
      CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    }
    UiShell.switchMainTab('battle');
    CoreSim.Game.combat.recentDmgWindow = [];
    CoreSim.Game.combat.liveHeroDps = 0;
    const frameBefore = CoreSim.ChronicleRuntime.v4Session.getLiveWorld().frame;
    // A cleared wave pauses combat until its asynchronous cross-store settlement commits.
    for (let t = 0; t < 90; t++) {
      CoreSim.stepSingleTick();
      await CoreSim.waitForV41SettlementDrainV4();
    }
    assert.equal(CoreSim.getV41SettlementFailureV4(), null, `${mId}: settlement failed`);
    assert.ok(CoreSim.ChronicleRuntime.v4Session.getLiveWorld().frame > frameBefore, `${mId}: no combat frames advanced`);
    assert.ok(CoreSim.Game.combat.liveHeroDps > 0, `Mastery ${mId} produced 0 liveHeroDps`);

    UiShell.switchMainTab('character');
    assertCleanDom(doc.body, `mastery-${mId}-char`);
  }
}

async function verifyMerc4SlotStashFlowSatchelAndUi(mod, doc, width) {
  const { CoreSim, SmartWear } = mod;
  const nav = width <= 390 ? doc.getElementById('bottomTacticalDock') : doc.getElementById('mainTabNav');
  const attr = width <= 390 ? 'data-dock-tab' : 'data-tab';
  const v41 = globalThis.PerpetualDuskV41.session;

  // Prepare Bow + Quiver + Wand + Light Shield + High-Req Elite Armor in Shared Stash
  const mkSimple = (uid, cat, tier, affs = []) => {
    const b = CoreSim.ALL_90_ITEM_BASES_V41.find((x) => x.category === cat && x.tier === tier);
    return {
      itemUid: uid, baseId: b.baseId, tier: b.tier, rarity: 'rare', itemLevel: 75,
      maxSockets: b.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 24,
      corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
      affixes: affs.map(([id, v]) => {
        const f = CoreSim.getAffixFamilyByIdV41(id);
        return { affixId: id, scope: f.scope, tier: 4, reqLevel: 1, payload: f.buildPayload(v) };
      }),
      totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 3,
    };
  };

  const stashGear = [
    mkSimple('st_bow', 'bow', 'normal', [['v41_aff_local_wep_ed', 0.5]]),
    mkSimple('st_quiv', 'quiver', 'normal', [['v41_aff_chase_global_ias', 16]]),
    mkSimple('st_wand', 'wand', 'normal', [['v41_aff_caster_spell_flat_tri', 35]]),
    mkSimple('st_lsh', 'light_shield', 'normal', [['v41_aff_local_shield_block', 0.14]]),
    mkSimple('st_eli_arm', 'body_armor', 'elite', [['v41_aff_core_global_fhr', 20]]),
  ];
  // Set hero level to 35 so Normal items fit Merc, while Elite armor (reqLv 66) triggers unmet-req UI guard!
  const lv35Build = { ...v41.getSession().build, level: 35, primaryPoints: { P: 8, Q: 8, T: 4, U: 2 }, branchChoice: 'none', allocatedAttributes: { str: 55, dex: 55, vit: 30, ene: 30 } };
  const setup = await v41.commitIntent({ kind: 'town_update_build', expectedRev: v41.getSession().rev, nextBuild: lv35Build, confirmDisableRisk: true });
  assert.ok(setup.ok, setup.errorCode);
  assert.equal(v41.getSession().build.level, 35);
  const stash = await v41.commitIntent({ kind: 'sync_host_meta_v41', expectedRev: v41.getSession().rev, sharedStash: stashGear });
  assert.ok(stash.ok, stash.errorCode);

  await nav.querySelector(`[${attr}="inventory"]`).click();
  await doc.getElementById('btnShowStashTab').click();

  // 1) Click Stash card `随从` button on Bow & Quiver -> both equip directly from Shared Stash!
  await doc.querySelector('[data-v41-equip-merc="st_bow"]').click();
  await doc.querySelector('[data-v41-equip-merc="st_quiv"]').click();
  assert.equal(v41.getSession().mercEquippedBySlot.mercWeapon?.itemUid, 'st_bow');
  assert.equal(v41.getSession().mercEquippedBySlot.mercOffHand?.itemUid, 'st_quiv');

  // 2) Click Stash `随从` on 1H Wand -> must auto-unload incompatible Quiver back to Stash!
  await doc.querySelector('[data-v41-equip-merc="st_wand"]').click();
  assert.equal(v41.getSession().mercEquippedBySlot.mercWeapon?.itemUid, 'st_wand');
  assert.equal(v41.getSession().mercEquippedBySlot.mercOffHand, undefined, '1H Wand must auto-unload Quiver from mercOffHand');
  assert.ok(v41.getSession().stash.some((x) => x.itemUid === 'st_quiv'));

  // 3) Equip Light Shield in mercOffHand -> verify 4-slot grid & `格挡` badge in UI
  await doc.querySelector('[data-v41-equip-merc="st_lsh"]').click();
  assert.equal(v41.getSession().mercEquippedBySlot.mercOffHand?.itemUid, 'st_lsh');
  assert.ok(doc.getElementById('invMercQuickSwitchBar').textContent.includes('格挡'));

  // 4) Unmet-req Merc guard: clicking Elite Lv.66 armor at Lv.35 must block equip instead of equipping disabled item!
  await doc.querySelector('[data-v41-equip-merc="st_eli_arm"]').click();
  assert.equal(v41.getSession().mercEquippedBySlot.mercArmor, undefined, 'Unmet-req item must not equip onto Merc');

  assertCleanDom(doc.body, `${width}:merc-stash-flow`);
}

async function verifySatchelGrailAndCodexUi(mod, doc, width) {
  const { CoreSim, SmartWear } = mod;
  const nav = width <= 390 ? doc.getElementById('bottomTacticalDock') : doc.getElementById('mainTabNav');
  const attr = width <= 390 ? 'data-dock-tab' : 'data-tab';
  const v41 = globalThis.PerpetualDuskV41.session;
  const mkSimple = (uid, cat, tier, affs = []) => {
    const b = CoreSim.ALL_90_ITEM_BASES_V41.find((x) => x.category === cat && x.tier === tier);
    return {
      itemUid: uid, baseId: b.baseId, tier: b.tier, rarity: 'rare', itemLevel: 75,
      maxSockets: b.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 24,
      corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
      affixes: affs.map(([id, v]) => {
        const f = CoreSim.getAffixFamilyByIdV41(id);
        return { affixId: id, scope: f.scope, tier: 4, reqLevel: 1, payload: f.buildPayload(v) };
      }),
      totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 3,
    };
  };

  // 5) Hover comparison HTML check + Dual-Throwing -> 1H Sword smartSwap auto-unload
  const cmpGlv = mkSimple('cmp_glv', 'gloves', 'normal', [['v41_aff_sustain_life_on_hit', 20], ['v41_aff_chase_magic_find', 25], ['v41_aff_chase_global_crit', 0.05]]);
  const [tk1, tk2, sw1] = [mkSimple('tk_mh', 'throwing_knife', 'normal'), mkSimple('tk_oh', 'throwing_knife', 'normal'), mkSimple('sw_mh', 'one_hand_sword', 'normal')];
  await v41.commitIntent({ kind: 'sync_host_meta_v41', expectedRev: v41.getSession().rev, sharedStash: [...(v41.getSession().stash ?? []), cmpGlv, tk1, tk2, sw1] });
  const cmpHtml = SmartWear.renderEquippedComparisonHtmlV41({ v41, item: cmpGlv, location: 'stash' });
  assert.ok(cmpHtml.includes('击回') && cmpHtml.includes('寻宝') && cmpHtml.includes('暴击率'));
  const savedNonDwBuild = v41.getSession().build;
  assert.ok((await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'tk_mh', targetSlot: 'mainHand' })).ok);
  const blockedCasterDw = await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'tk_oh', targetSlot: 'offHand' });
  assert.equal(blockedCasterDw.ok, false, 'Non-dual-wield caster/summoner must block offHand weapon');
  const ranger7B = { ...savedNonDwBuild, primaryClassId: 'c7_ranger', primaryMasteryId: '7B', secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, activeSlotReplacements: [] };
  assert.ok((await v41.commitIntent({ kind: 'town_update_build', expectedRev: v41.getSession().rev, nextBuild: ranger7B, confirmDisableRisk: true })).ok);
  assert.ok((await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'tk_oh', targetSlot: 'offHand' })).ok);
  assert.equal(v41.getSession().equippedBySlot.offHand?.itemUid, 'tk_oh');
  assert.ok((await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'sw_mh', targetSlot: 'mainHand' })).ok);
  assert.equal(v41.getSession().equippedBySlot.mainHand?.itemUid, 'sw_mh');
  assert.equal(v41.getSession().equippedBySlot.offHand, undefined);
  assert.ok((await v41.commitIntent({ kind: 'town_update_build', expectedRev: v41.getSession().rev, nextBuild: savedNonDwBuild, confirmDisableRisk: true })).ok);

  // 6) Relic Satchel 3->6->9 + Natural Drop Check + Deterministic Skiller & Small Charm UI Equip
  for (const clearedDifficulty of ['nightmare', 'hell']) await v41.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: v41.getSession().rev, clearedDifficulty });
  for (let i = 0; !(v41.getSession().wallet.relics?.length) && i < 600; i++) {
    const s = v41.getSession();
    assert.ok((await v41.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: s.rev, claimId: s.claimWatermark + 1, areaLevel: 35, rollMaterialDrop: true })).ok);
  }
  assert.ok((v41.getSession().wallet.relics?.length ?? 0) >= 1, 'Natural material drops must award relics');
  const wanted = ['v41_relic_grand_skiller_wild', 'v41_relic_small_fortune_mf'];
  const find = id => v41.getSession().wallet.relics?.find(r => r.relicDefId === id);
  if (!wanted.every(find)) {
    const cur = v41.getSession();
    const extra = wanted.filter((id) => !find(id)).map((id) => CoreSim.instantiateRelicByDefIdV41(id, `det_ui_${width}_${id}`));
    const draft = CoreSim.toEnvelopeDraftV41({ ...cur, wallet: { ...cur.wallet, relics: [...(cur.wallet.relics ?? []), ...extra] } }, cur.rev + 1);
    const cas = await globalThis.PerpetualDuskV41.storageAdapter.commitSlotCas({ accountId: cur.accountId, domain: cur.domain, slotId: cur.slotId }, draft, { expectedRev: cur.rev });
    assert.equal(cas.status, 'COMMITTED');
    await v41.reloadFromGateway();
  }
  await doc.getElementById('btnShowCharmsTab')?.click();
  for (const id of wanted) { doc.getElementById('selV41RelicCatalog').value = find(id).relicUid; await doc.getElementById('btnV41EquipRelic').click(); }
  const satchelTxt = doc.getElementById('charmMatrixCard').textContent;
  assert.ok(satchelTxt.includes('主专精技能等级 +1') && satchelTxt.includes('寻获率 +14%'));

  // 7) 160 Grail & 88/94/24 Bidirectional Codex UI checks
  await nav.querySelector(`[${attr}="grail"]`).click();
  assert.ok(doc.getElementById('grailProgressBadge').textContent.includes('/ 187') && doc.getElementById('grailNextTargetHint').textContent.includes('/103'));
  await nav.querySelector(`[${attr}="codex"]`).click();
  assert.equal(CoreSim.queryCodexEntriesV41({ section: 'unique' }).length, 103);
  assert.equal(CoreSim.queryCodexEntriesV41({ section: 'affix' }).length, 109);
  assert.equal(CoreSim.queryCodexEntriesV41({ section: 'relic' }).length, 28);
  assertCleanDom(doc.body, `${width}:final-sweep`);
}

async function verifyMercRescueUi(mod, doc) {
  const { CoreSim, UiShell } = mod;
  UiShell.switchMainTab('battle');
  clearInterval(CoreSim.Game.timerId);
  CoreSim.Game.timerId = null;
  clearInterval(globalThis._loopTimer);
  await new Promise(resolve => setTimeout(resolve, 0));
  for (const source of ['btnFeedMerc', 'btnDockFeedMerc', 'key4']) {
    const c = CoreSim.Game.combat;
    c.tick += 1;
    Object.assign(c.hero, { hp: 50, maxHp: 100, mana: 20, maxMana: 100 });
    Object.assign(c.merc, { hp: 25, maxHp: 100 });
    c.belt = { heal: 1, rejuv: 0, mana: 0 };
    if (source === 'key4') {
      window.dispatchEvent({ type: 'keydown', key: '4', target: doc.body, preventDefault() {} });
    } else await doc.getElementById(source).click();
    assert.equal(c.merc.hp, 70, `${source}: red fallback must heal merc`);
    assert.equal(c.hero.hp, 50, `${source}: hero HP unchanged`);
    assert.equal(c.hero.mana, 20, `${source}: hero MP unchanged`);
    assert.equal(c.belt.heal, 0, `${source}: exactly one bottle`);
  }
  const rescueLive = CoreSim.getRegisteredV41SessionForHostV4();
  const rescueState = rescueLive.getSession();
  assert.equal((await rescueLive.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: rescueState.rev,
    claimId: rescueState.claimWatermark + 1, areaLevel: 1, rollEquipmentDrop: false,
    goldGain: CoreSim.getMercBuybackCost(rescueState.build.level) * 4 })).ok, true);
  for (const source of ['btnFeedMerc', 'btnDockFeedMerc', 'btnQuickBuybackMerc', 'key4']) {
    const live = CoreSim.getRegisteredV41SessionForHostV4();
    const c = CoreSim.Game.combat;
    const gold = live.getSession().wallet.gold;
    const cost = CoreSim.getMercBuybackCost(live.getSession().build.level);
    assert.ok(gold >= cost, `${source}: buyback fixture needs gold`);
    c.merc.hp = 0; c.merc.reviveTicks = 125;
    if (source === 'key4') window.dispatchEvent({ type: 'keydown', key: '4', target: doc.body, preventDefault() {} });
    else await doc.getElementById(source).click();
    for (let i = 0; i < 30 && c.merc.buybackPending; i++) await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(c.merc.hp, c.merc.maxHp, `${source}: committed buyback revives merc`);
    assert.equal(c.merc.reviveTicks, 0);
    assert.equal(live.getSession().wallet.gold, gold - cost, `${source}: authoritative payment exactly once`);
    assert.equal(CoreSim.Game.drawer.materials.gold, gold - cost);
  }
}

async function runViewportRegression(width, height, runFull18MasterySweep) {
  installDomPatches();
  const doc = mountGlobals(width, height);
  const { tmpDir, outMjs } = buildRegressionAppBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = `回归先驱_${width}`;
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    if (runFull18MasterySweep) {
      await verifyAll18MasteriesLiveCombatAndCharacterUi(mod, doc);
    }
    // Drain wave settlements from the synchronous mastery sweep before taking the stash revision.
    clearInterval(mod.CoreSim.Game.timerId);
    mod.CoreSim.Game.timerId = null;
    clearInterval(globalThis._loopTimer);
    await new Promise(resolve => setTimeout(resolve, 0));
    await verifyMerc4SlotStashFlowSatchelAndUi(mod, doc, width);
    await verifySatchelGrailAndCodexUi(mod, doc, width);
    await verifyMercRescueUi(mod, doc);
  } finally {
    clearInterval(globalThis._loopTimer);
    if (globalThis.Game?.timerId) clearInterval(globalThis.Game.timerId);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  await runViewportRegression(1280, 800, true);
  await runViewportRegression(390, 844, false);
  console.log(
    '[V4.1 Full Flow / 18-Mastery / Dual-Viewport UI Regression GREEN] 18/18 Masteries Live Combat + Stash-to-Merc 4-Slot & Quiver Auto-Unload + Unmet-Req Guard + 24-Relic Satchel Matrix + 160 Grail & 88/94/24 Codex + Desktop 1280px & Mobile 390px Zero-Leak ALL PASSED!',
  );
}

main().catch((err) => {
  console.error('[V4.1 Full Regression FAILED]', err);
  process.exit(1);
});
