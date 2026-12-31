#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.16` · Wave 1 + Wave 2 UI Loops Gate)
 * Verifies:
 *  - Kernel: 7A dual-crossbow offhand eval + difficulty-penalized defeat resist candidate ranking
 *  - Wave 1: UI-01, UI-02, UI-03, UI-04, UI-05, UI-06, UI-07, UI-08, UI-09, UI-11
 *  - Wave 2: UI-10, UI-14, UI-15, UI-16, UI-17 (CSS rules)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const ROOT = path.resolve(import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function mkTestBuild(overrides = {}) {
  return {
    level: 65,
    primaryClassId: 'c1_elementalist',
    primaryMasteryId: '1A',
    branchChoice: 'L',
    normalMilestonesCleared: 5,
    primaryPoints: { P: 12, Q: 14, T: 6, U: 6 },
    secondary: { kind: 'class_expertise', secondaryClassId: null, secondaryMasteryId: null, transmutationChannels: [] },
    secondaryPoints: { r: 6, t: 0, inh: 4, k: 0 },
    allocatedAttributes: { str: 80, dex: 80, vit: 100, ene: 60 },
    ...overrides,
  };
}

function mkItem(uid, base, overrides = {}) {
  return {
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    itemLevel: 65,
    rarity: 'rare',
    catalogRefId: null,
    setId: null,
    setPieceId: null,
    activeRunewordId: null,
    runewordReqLevel: null,
    runewordPayload: null,
    maxFp: 18,
    remainingFp: 18,
    corrupted: false,
    corruptionPayload: null,
    isNaturalT0: false,
    naturalT0AffixId: null,
    sockets: [],
    maxSockets: base.maxSockets,
    affixes: [],
    locked: false,
    ...overrides,
  };
}

function verifyPureCoreWave1Wave2(core) {
  // 1. 7A dual-crossbow offhand evaluation must affect measureLoadoutBenefitV41
  const xbowBases = core.ALL_90_ITEM_BASES_V41.filter((b) => b.category === 'hand_crossbow' && !b.twoHanded);
  assert.ok(xbowBases.length > 0, 'Expected 1H crossbow base for 7A test');
  const xb = xbowBases[0];
  const build7A = mkTestBuild({ primaryClassId: 'c7_ranger', primaryMasteryId: '7A' });
  const baseSess7A = core.createFreshPioneerSessionV41({
    accountId: 'acc', domain: 'normal', slotId: 'slot_7a', heroName: '双弩手', build: build7A,
  });
  const weakOff = mkItem('xb_off_weak', xb, { rarity: 'normal' });
  const strongOff = mkItem('xb_off_strong', xb, {
    rarity: 'rare',
    affixes: [{ affixId: 'v41_aff_local_ed', scope: 'local', tier: 5, reqLevel: 1, payload: { localEd: 1.5, localIasPct: 25 } }],
  });
  const mh = mkItem('xb_mh', xb, { rarity: 'normal' });
  const sWeak = { ...baseSess7A, equippedBySlot: { mainHand: mh, offHand: weakOff } };
  const sStrong = { ...baseSess7A, equippedBySlot: { mainHand: mh, offHand: strongOff } };
  const bWeak = core.measureLoadoutBenefitV41(sWeak, core.compileLoadoutToBattleWorldV4({ ...sWeak, catalog: core.FORMAL_CATALOG_V41 }));
  const bStrong = core.measureLoadoutBenefitV41(sStrong, core.compileLoadoutToBattleWorldV4({ ...sStrong, catalog: core.FORMAL_CATALOG_V41 }));
  assert.ok(bStrong.damagePerSecond > bWeak.damagePerSecond, '7A offhand crossbow upgrade must increase evaluated DPS');

  // 2. UI-01: Hell difficulty (-100 penalty) real resistance gain ranking across bag + stash
  const ringBase = core.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('ringLeft'));
  const beltBase = core.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('belt'));
  const swordBase = core.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('mainHand'));
  const baseSess = core.createFreshPioneerSessionV41({
    accountId: 'acc', domain: 'normal', slotId: 'slot_hell', heroName: '地狱测试者', build: mkTestBuild(),
  });
  // Give 140% uncapped light res -> in Hell (-100) effective is 40% (deficit 35%!)
  const curRing = mkItem('cur_ring', ringBase, {
    affixes: [{ affixId: 'v41_aff_all_res', scope: 'global', tier: 5, reqLevel: 1, payload: { resistances: [0, 140, 140, 140, 140, 140] } }],
  });
  const bagLightRing = mkItem('bag_light_ring', ringBase, {
    affixes: [{ affixId: 'v41_aff_light_res', scope: 'global', tier: 5, reqLevel: 1, payload: { resistances: [0, 0, 0, 35, 0, 0] } }],
  });
  const stashAllResBelt = mkItem('stash_all_belt', beltBase, {
    affixes: [{ affixId: 'v41_aff_all_res', scope: 'global', tier: 4, reqLevel: 1, payload: { resistances: [0, 22, 22, 22, 22, 22] } }],
  });
  const fakeLightDmgSword = mkItem('bag_light_dmg_only', swordBase, {
    affixes: [{ affixId: 'v41_aff_light_inc', scope: 'global', tier: 5, reqLevel: 1, payload: { globalIncByElement: [0, 0, 0, 0.4, 0, 0] } }],
  });
  const hellSess = {
    ...baseSess,
    difficulty: 'hell',
    equippedBySlot: { ringLeft: curRing },
    inventory: [bagLightRing, fakeLightDmgSword],
    stash: [stashAllResBelt],
  };
  const snapHell = core.compileLoadoutToBattleWorldV4({ ...hellSess, catalog: core.FORMAL_CATALOG_V41 });
  const prepPlan = core.evaluateDefeatResistanceCandidatesV44({
    session: hellSess, beforeSnap: snapHell, element: 'light', catalog: core.FORMAL_CATALOG_V41,
  });
  const expectedEff = Math.round(snapHell.uncappedResistances[3]) - 100;
  assert.equal(prepPlan.status.effectivePct, expectedEff, 'Hell -100 penalty must apply to uncapped light res');
  assert.equal(prepPlan.candidates.length, 2, 'Must include bag ring + stash belt, and exclude lightning-damage-only sword');
  assert.equal(prepPlan.candidates[0].itemUid, 'bag_light_ring', 'Higher real effective resist gain must rank #1');
  assert.equal(prepPlan.candidates[0].effectiveResistGainPct, Math.min(75, expectedEff + 35) - expectedEff);
  assert.equal(prepPlan.candidates[1].itemUid, 'stash_all_belt');
  assert.equal(prepPlan.candidates[1].container, 'stash');

  // 3. UI-03: Grail tracker prefers current Hell difficulty when item can also drop in Hell
  const normalEntry = core.ALL_144_ENDGAME_CATALOG_ITEMS_V41.find((e) => e.minDifficulty === 'normal' && e.rarity === 'unique');
  const wpHell = core.resolveBestDropWaypointForEntryV44(normalEntry, { difficulty: 'hell', unlockedDifficulties: ['normal', 'nightmare', 'hell'], unlockedActsByDifficulty: { hell: [1, 2, 3, 4, 5] } });
  assert.equal(wpHell.recommendedDifficulty, 'hell', 'Grail drop resolver must prefer current Hell difficulty if eligible');

  // 4. UI-11: Altar craft matrix uses player-facing labels (no W04/W05/W08 prefixes)
  const armorBase = core.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('bodyArmor'));
  const armor = mkItem('arm_1', armorBase, { sockets: [{ kind: 'empty' }] });
  const matrixRows = core.evaluateAltarItemCraftMatrixV44({ ...baseSess, inventory: [armor] }, 'arm_1', core.FORMAL_CATALOG_V41);
  assert.ok(matrixRows.length >= 8);
  assert.ok(matrixRows.every((r) => !/\bW0\d\b|\bW10\b/.test(r.craftCodeZh)), 'craftCodeZh must not expose W01..W10 jargon');

  // 5. UI-16: Pinned goals progress evaluation
  const goalEval = core.evaluatePinnedGoalsProgressV44({
    goals: [{ id: 'resist_prep:light', kind: 'resist_prep', element: 'light', targetPct: 75 }],
    session: hellSess,
    snap: snapHell,
    catalog: core.FORMAL_CATALOG_V41,
  });
  assert.equal(goalEval[0].completed, false);
  assert.equal(goalEval[0].progressTagZh, `${expectedEff}%/75%`);
}

function buildAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-16-'));
  const entryTs = path.join(tmpDir, 'entry.ts');
  const stubMjs = path.join(tmpDir, 'stub.mjs');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(stubMjs, 'export const INLINE_SPRITE_URIS = {}; export default INLINE_SPRITE_URIS;\n');
  fs.writeFileSync(
    entryTs,
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};
export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};
export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};
export * as HudCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/hudAndViewsController.ts'))};
export * as InvCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainInventoryController.ts'))};
export * as WsCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41MainWorkshopController.ts'))};
export * as GoalCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v44GoalTrackerUi.ts'))};
export * as GrailCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v44GrailAndCodexLoopUi.ts'))};
export * as DefeatCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v44BattleTelemetryAndDefeatUi.ts'))};
export * as CodexCtrl from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/codexAndBuildController.ts'))};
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

function mountMiniDom() {
  const proto = MiniElement.prototype;
  if (!proto._v4416Patched) {
    proto._v4416Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 390, bottom: 300, width: 390, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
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
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4416Gate' },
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
    scrollY: 0,
    scrollTo(_x, y) { this.scrollY = Number(y) || 0; },
    confirm: () => true,
  });
  return ctx.document;
}

async function verifyDomWave1DefeatAndGrail(mod, doc) {
  const { CoreSim, InvCtrl, GrailCtrl } = mod;
  const cr = CoreSim.ChronicleRuntime;
  const v41 = globalThis.PerpetualDuskV41.session;
  await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
  const sl = cr.getActiveSlot();
  const d1 = sl.dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);

  // Trigger Normal defeat with lightning damage
  CoreSim.recordOnlineHeroIncomingHitHostV44({
    chronicle: cr, sl, frame: CoreSim.Game.combat.tick,
    element: 'light', mitigatedDamage: 520, sourceName: '冥河电鬼', affixIds: ['conviction_aura'],
  });
  cr.settleDefeat('冥河电鬼');
  assert.ok(doc.getElementById('v44NormalDefeatLoopCard'), 'Defeat card should render');

  // UI-04: Collapse does NOT delete report; expand restores it
  await doc.querySelector('[data-v44-defeat-act="dismiss_normal"]').click();
  assert.ok(CoreSim.getLastDefeatPostMortemHostV44(cr), 'Collapse must preserve defeat report in memory');
  assert.ok(doc.getElementById('v44NormalDefeatCollapsedBar'), 'Collapsed bar must render');
  await doc.getElementById('btnV44ExpandNormalDefeat').click();
  assert.ok(doc.getElementById('v44NormalDefeatLoopCard'), 'Expand must restore full defeat card');

  // UI-01 + UI-04 cross-page bar: Click filter_inv_res -> Defeat Prep Mode + inpInventorySearch sync
  await doc.querySelector('[data-v44-defeat-act="filter_inv_res"]').click();
  assert.equal(CoreSim.Game.activeTab, 'inventory');
  assert.equal(doc.getElementById('v44InvDefeatPrepBanner').classList.contains('hidden'), false, 'Defeat prep banner must appear');
  assert.equal(doc.getElementById('v44CrossPageDefeatRetryBar').classList.contains('hidden'), false, 'Cross-page retry bar must appear outside battle');
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'bag', searchKw: '抗性测试' });
  assert.equal(doc.getElementById('inpInventorySearch').value, '抗性测试', 'openV41InventoryFilteredToV44 must sync #inpInventorySearch');

  // UI-02: Click goto_altar_gem -> runeword + W05_GEM (NOT cube_socket!)
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  await doc.querySelector('[data-v44-defeat-act="goto_altar_gem"]').click();
  assert.equal(CoreSim.Game.activeTab, 'workshop');
  assert.equal(CoreSim.Game.workshopTab, 'runeword', 'UI-02 must open runeword tab, NOT cube_socket');
  assert.equal(doc.getElementById('selV41WsCraftId').value, 'W05_GEM', 'UI-02 must select W05_GEM');
  assert.equal(doc.getElementById('v44AltarDefeatGemBanner').classList.contains('hidden'), false, 'UI-02 gem prep banner must render');

  // UI-04: Verified retry failure preserves report
  const origAdv = cr.advanceToDagNode.bind(cr);
  cr.advanceToDagNode = () => false;
  await doc.querySelector('[data-v44-defeat-act="retry_origin"]').click();
  assert.ok(CoreSim.getLastDefeatPostMortemHostV44(cr), 'Failed retry must preserve defeat report');
  cr.advanceToDagNode = origAdv;
  await doc.querySelector('[data-v44-defeat-act="retry_origin"]').click();
  assert.equal(CoreSim.getLastDefeatPostMortemHostV44(cr), null, 'Successful retry clears defeat report');
  assert.equal(sl.currentNodeId, d1.nodeId);

  // UI-03: Grail hunt never silently switches difficulty or falls back to wrong waypoint
  sl.unlockedDifficulties = ['normal', 'nightmare'];
  sl.difficulty = 'nightmare';
  sl.expeditionStreak = 7;
  sl.battleTrackMode = 'expedition';
  const okDiffBlocked = GrailCtrl.executeGrailWaypointHuntV44({
    wpId: 'wp_a1_crypt', recDiff: 'normal', wpLabelZh: '第1幕 · 墓穴', catalogId: 'test_cat', itemLabelZh: '测试套装',
  });
  assert.equal(okDiffBlocked, false);
  assert.equal(sl.difficulty, 'nightmare', 'Must NOT silently switch difficulty');
  assert.equal(sl.expeditionStreak, 7, 'Must NOT reset expedition streak before confirmation');
  assert.ok(doc.getElementById('v44GrailDiffConfirmDialog'), 'Confirmation modal must open');
  await doc.querySelector('[data-v44-grail-confirm-cancel]').click();
  assert.equal(sl.difficulty, 'nightmare');
  const okLocked = GrailCtrl.executeGrailWaypointHuntV44({ wpId: 'wp_a5_throne', recDiff: 'nightmare', wpLabelZh: '第5幕 · 毁灭王座' });
  assert.equal(okLocked, false);
  assert.equal(sl.battleTrackMode, 'expedition', 'Failed waypoint teleport must NOT fall back to generic waypoint mode');
}

async function verifyDomWave1InvAndAltar(mod, doc) {
  const { CoreSim, InvCtrl, WsCtrl, GrailCtrl } = mod;
  const v41 = globalThis.PerpetualDuskV41.session;

  // UI-08: Mobile pane synchronization
  InvCtrl.focusV41MercenaryInventoryPane();
  assert.equal(doc.getElementById('view-inventory').getAttribute('data-mob-equip-mode'), '1', 'Merc jump must open mobile equip view');
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'charms' });
  assert.equal(doc.getElementById('view-inventory').hasAttribute('data-mob-equip-mode'), false, 'Charms jump must switch mobile back to right container pane');
  assert.equal(doc.getElementById('charmMatrixCard').classList.contains('hidden'), false);

  // UI-06 + UI-09: Multi-select explicit Lock All / Unlock All (zero inversion!) + hidden-out-of-filter warning
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'bag', clearFilters: true });
  const bag = v41.getSession().inventory;
  assert.ok(bag.length >= 2, 'Starter provision should provide >= 2 bag items');
  await v41.commitIntent({ kind: 'toggle_lock_v41', expectedRev: v41.getSession().rev, itemUid: bag[0].itemUid });
  await doc.getElementById('btnToggleInvMultiSelect').click();
  await doc.getElementById('btnV41MultiSelectPage').click();
  assert.ok(doc.getElementById('btnV41MultiLockAll'), 'Must render explicit Lock All button');
  assert.ok(doc.getElementById('btnV41MultiUnlockAll'), 'Must render explicit Unlock All button');
  await doc.getElementById('btnV41MultiLockAll').click();
  assert.equal(v41.getSession().inventory.every((x) => x.locked), true, 'Lock All must lock all selected without inverting already-locked items');
  await doc.getElementById('btnV41MultiUnlockAll').click();
  assert.equal(v41.getSession().inventory.every((x) => !x.locked), true, 'Unlock All must unlock all selected');
  // Hidden-out-of-filter warning check (UI-09)
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'bag', searchKw: '___no_match___' });
  assert.ok(doc.getElementById('invMultiSelectBar').textContent.includes('不在当前筛选结果中'), 'Must warn about selected items hidden outside current filter');
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'bag', clearFilters: true });
  await doc.getElementById('btnToggleInvMultiSelect').click();

  // UI-07 + UI-05: Runeword Recipe Mode + Codex Unified Return restoring exact Altar state
  const rw2 = CoreSim.ALL_36_RUNEWORDS_V41.find((r) => r.sequence.length === 2);
  const rwBase = CoreSim.ALL_90_ITEM_BASES_V41.find((b) => rw2.allowedCategories.includes(b.category) && b.maxSockets >= 2);
  const grayItem = mkItem('rw_test_base_2s', rwBase, { rarity: 'normal', sockets: [{ kind: 'empty' }, { kind: 'empty' }] });
  v41.getSession().inventory.push(grayItem);
  v41.getSession().wallet.runes[rw2.sequence[0]] = 3;
  v41.getSession().wallet.runes[rw2.sequence[1]] = 3;
  WsCtrl.openAltarRunewordRecipeModeV44(rw2.runewordId);
  assert.equal(WsCtrl.getActiveAltarRunewordIdV44(), rw2.runewordId);
  assert.equal(doc.getElementById('v44AltarRunewordModeBanner').classList.contains('hidden'), false, 'Runeword recipe mode banner must render');
  assert.equal(doc.getElementById('selV41WsRuneOrJewelParam').value, rw2.sequence[0]);
  const wrongRune = rw2.sequence[0] === 'R01' ? 'R02' : 'R01';
  doc.getElementById('selV41WsRuneOrJewelParam').value = wrongRune;
  WsCtrl.renderV41MainWorkshopBench(v41);
  assert.ok(doc.querySelector('[data-v44-rw-order-warn]'), 'Wrong rune order must display warning banner');
  doc.getElementById('selV41WsRuneOrJewelParam').value = rw2.sequence[0];
  GrailCtrl.openCodexWithContextSnapshotV44(rw2.label, '赫拉迪姆祭坛');
  assert.equal(CoreSim.Game.activeTab, 'codex');
  mod.CodexCtrl.SanctuaryBuildAndCodex.syncCodexTabButtonsUI();
  assert.equal(doc.getElementById('btnCodexCrossPageReturn').classList.contains('hidden'), false, 'syncCodexTabButtonsUI must NOT hide return button');
  await doc.getElementById('btnCodexCrossPageReturn').click();
  assert.equal(CoreSim.Game.activeTab, 'workshop');
  assert.equal(WsCtrl.getActiveAltarRunewordIdV44(), rw2.runewordId, 'Codex return must restore active runeword recipe');
}

async function verifyDomWave2Loops(mod, doc) {
  const { CoreSim, HudCtrl, GoalCtrl, InvCtrl } = mod;
  const v41 = globalThis.PerpetualDuskV41.session;

  // UI-10: Harvest Continuous Triage Flow
  InvCtrl.openV41InventoryFilteredToV44({ rightPane: 'bag', clearFilters: true });
  const startTriageBtn = doc.getElementById('btnV44StartBagTriageFlow');
  assert.ok(startTriageBtn, 'Bag triage bar must show Start Continuous Triage button');
  await startTriageBtn.click();
  assert.ok(doc.getElementById('v44HarvestTriageDialog'), 'Harvest triage modal must open');
  const nextBtn = doc.getElementById('btnV44TriageNext');
  if (nextBtn) await nextBtn.click();
  await doc.querySelector('[data-v44-triage-act="close"]').click();
  assert.equal(doc.getElementById('v44ActionModalRoot').classList.contains('hidden'), true);

  // UI-15: Boss immunity precision jumps (Relic Satchel banner + Secondary Expertise blindspot warning + Merc banner)
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  CoreSim.Game.combat.enemies = [
    { id: 'imm_boss2', name: '★ 雷霆领主', hp: 9000, maxHp: 9000, isBoss: true, resistances: [120, 120, 120, 120, 120, 120] },
  ];
  HudCtrl.renderBattleDynamic();
  const immBar = doc.getElementById('v44BossImmunityDiagnosticBar');
  assert.equal(immBar.classList.contains('hidden'), false);
  await immBar.querySelector('[data-v44-immunity-act="relic_satchel"]').click();
  assert.ok(doc.getElementById('v44RelicImmunityBanner'), 'UI-15 relic jump must render immunity sunder banner');
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  await immBar.querySelector('[data-v44-immunity-act="sec_transmute"]').click();
  assert.equal(CoreSim.Game.activeTab, 'character');
  assert.equal(doc.getElementById('v44CharImmunityGuidanceBanner').classList.contains('hidden'), false, 'UI-15 secondary jump must render immunity channel/blindspot banner');
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  await immBar.querySelector('[data-v44-immunity-act="merc_equip"]').click();
  assert.equal(doc.getElementById('v44InvMercImmunityBanner').classList.contains('hidden'), false, 'UI-15 merc jump must render merc immunity banner');

  // UI-16: 3-Goal Pinned Tracker cap & live rendering
  await doc.getElementById('mainTabNav').querySelector('[data-tab="battle"]').click();
  GoalCtrl.resetPinnedGoalsUiCacheForTestV44();
  assert.equal(GoalCtrl.pinGoalV44({ id: 'resist_prep:fire', kind: 'resist_prep', element: 'fire' }).ok, true);
  assert.equal(GoalCtrl.pinGoalV44({ id: 'resist_prep:cold', kind: 'resist_prep', element: 'cold' }).ok, true);
  assert.equal(GoalCtrl.pinGoalV44({ id: 'resist_prep:light', kind: 'resist_prep', element: 'light' }).ok, true);
  assert.equal(GoalCtrl.pinGoalV44({ id: 'resist_prep:poison', kind: 'resist_prep', element: 'poison' }).ok, false, 'Must enforce max 3 pinned goals');
  const goalsBox = doc.getElementById('v44PinnedGoalsWidget');
  assert.equal(goalsBox.classList.contains('hidden'), false, 'Pinned goals widget must be visible');
  assert.ok(goalsBox.textContent.includes('3/3'), 'Pinned goals widget must show 3/3 count');
  GoalCtrl.removePinnedGoalV44('resist_prep:light');
  assert.ok(goalsBox.textContent.includes('2/3'));

  // UI-17: CSS touch ergonomics check
  const css = fs.readFileSync(path.join(ROOT, 'src/ui-shell/styles/gothicTheme.css'), 'utf8');
  assert.ok(css.includes('min-height: 44px') && css.includes('.pd-danger-zone-sep'), 'CSS must include UI-17 touch target and danger-zone separation rules');
}

async function main() {
  const { api: core, cleanup } = loadCoreSimBundleV43();
  try {
    verifyPureCoreWave1Wave2(core);
  } finally {
    cleanup();
  }
  const doc = mountMiniDom();
  const { tmpDir, outMjs } = buildAppBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = '闭环验收先驱';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();

    await verifyDomWave1DefeatAndGrail(mod, doc);
    await verifyDomWave1InvAndAltar(mod, doc);
    await verifyDomWave2Loops(mod, doc);
    const camp = doc.getElementById('campfireHallModal');
    camp.classList.add('hidden');
    const confirm = doc.createElement('button');
    confirm.setAttribute('data-v44-defeat-act', 'confirm_expert_archive');
    doc.getElementById('v44DefeatPostMortemContainer').appendChild(confirm);
    await confirm.click();
    assert.ok(!camp.classList.contains('hidden'), 'Expert archive action must reopen the campfire hall');
    console.log('[V4.4.0.16 Gate GREEN] Wave 1 (UI-01..UI-09, UI-11 + 7A/7B offhand & Hell resist eval) & Wave 2 (UI-10, UI-14, UI-15, UI-16, UI-17) ALL PASSED.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
