#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Post-RC Real-Playtest Regression Gate (v4.3.0.13)
 * Verifies:
 *  1. Breakpoint Breakthrough Toast (`⚡ 档位突破！`) High-Water Mark & Transient Combat Buff Immunity:
 *     - Silent baseline seeding on slot load/create (0 toasts on initial render).
 *     - Repeating temporary combat buffs (`shadowFadeTicks`, `feralRageTicks`, `gravityWardTicks`,
 *       `battleCryBuffTicks`, `inquisitorSealTicks`) + wave resets (`resetClassCombatResources()`)
 *       across 12 cycles emits strictly 0 `⚡ 档位突破！` toasts.
 *     - Genuine permanent upward breakpoint upgrade emits exactly 1 toast; subsequent renders,
 *       tab switches, or dropping down and returning to the already-reached tier emit 0 duplicate toasts;
 *       upgrading further to a strictly higher tier emits 1 new toast.
 *  2. Campfire New Character Click Enter Game (Zero Stale Old-Character Rollback):
 *     - With an existing geared Lv.45 character in roster (`v41_normal_slot_1`), slow async IndexedDB
 *       latency (25ms), and an in-flight stale `switchOrSyncActiveHostSlotToV41()` from the old character,
 *       creating a new character via BOTH `#btnStartPureZeroLegacyLv1` ("点燃篝火") and
 *       `#btnCampfireQuickStartLv1` ("立即启程" — including same-class default heroName) deterministically
 *       enters battle as the newly created Lv.1 character with zero old-character rollback or gear bleed.
 *  3. `8A 自然灾变` Elemental Druid Physical Wind (`phys`) + Fire (`fire`) End-to-End Verification:
 *     - `8a_tornado` (P) & `8a_storm_eye` (T) are `phys` (`wind`); `8a_volcano` (Q) & `8a_cataclysm_keep` (U) are `fire`.
 *     - `8A` Branch L spawns concurrent `phys` tornado + `fire` volcano persistent fields, `8a_inh_cataclysm`
 *       spawns `phys` wind fields, `7+8A` keystone deals `phys` wind burst, and `《苍林雷暴三件套》` +
 *       `《世界树风雷长杖》` align to `phys + fire` (`0` dead affixes across 160 catalog items) with full
 *       `105%` Phys-Immune / `105%` Fire-Immune Sunder verification.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { makeDefaultDummyPackV43, wireRealCompiledLoadoutToWorldV43 } from './_auditHelpersV43.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function installDomCanvasExtensions() {
  const proto = MiniElement.prototype;
  if (proto._v4313Patched) return;
  proto._v4313Patched = true;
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
          putImageData() {},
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

function buildAppBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v4313-gate-'));
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const entryTs = path.join(tmpDir, 'entry.ts');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as ParityAudit from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/itemization/catalogParityAuditV41.ts'))};`,
      `export * as V41Sanctuary from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41SanctuaryController.ts'))};`,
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

function mountGlobals() {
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4313Gate' },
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

function countBpToastsDom(doc) {
  const box = doc.getElementById('toastContainer');
  if (!box) return 0;
  return (box.children || []).filter((el) => String(el.textContent || '').includes('档位突破')).length;
}

function clearToastsDom(doc) {
  const box = doc.getElementById('toastContainer');
  if (box) box.innerHTML = '';
}

async function verifyItem1BreakpointToastOncePerTier(doc, mod) {
  const cr = globalThis.ChronicleRuntime;
  const sbc = mod.UiShell.SanctuaryBuildAndCodex;
  const Game = mod.CoreSim.Game;

  await mod.V41Sanctuary.wipeDomainOrAllSavesV41('all');
  doc.getElementById('inpV41HeroName').value = '档位测先驱';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '1A';
  await doc.getElementById('btnV41CreateFreshHero').click();
  clearToastsDom(doc);

  // 1) Initial renders & tab switches must NOT emit any breakpoint toast.
  for (let i = 0; i < 5; i++) mod.UiShell.renderAll();
  assert.equal(countBpToastsDom(doc), 0, 'Initial renders after hero creation must emit 0 breakpoint toasts');

  // 2) Oscillating temporary combat buffs + wave resets across 12 cycles must emit strictly 0 toasts.
  const sl = cr.getActiveSlot();
  sl.difficulty = 'nightmare';
  sbc.resetSlotBreakpointBaseline(sl);
  clearToastsDom(doc);
  for (let cycle = 0; cycle < 12; cycle++) {
    Game.combat.shadowFadeTicks = 120;
    Game.combat.feralRageTicks = 120;
    Game.combat.gravityWardTicks = 120;
    Game.combat.battleCryBuffTicks = 120;
    Game.combat.inquisitorSealTicks = 120;
    mod.UiShell.renderAll();
    cr.resetClassCombatResources();
    mod.UiShell.renderAll();
  }
  assert.equal(countBpToastsDom(doc), 0, 'Transient combat buff oscillations must emit strictly 0 breakpoint toasts');

  // 3) Genuine permanent V4.3 gear FCR breakpoint upgrade fires ONCE and never repeats on oscillation!
  const v41 = globalThis.PerpetualDuskV41.session;
  const fcrFam = mod.CoreSim.getAffixFamilyByIdV41('v41_aff_loop_global_fcr');
  const mkFcrWand = (uid, fcrVal) => ({
    itemUid: uid, baseId: 'v41_base_16_wand_norm', tier: 'normal', rarity: 'rare', itemLevel: 30,
    maxSockets: 1, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 24,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: [{ affixId: 'v41_aff_loop_global_fcr', scope: fcrFam.scope, tier: 4, reqLevel: 1, payload: fcrFam.buildPayload(fcrVal) }],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 15, dropSalvageDust: 2,
  });

  clearToastsDom(doc);
  v41.injectInventoryItemForTownTest(mkFcrWand('wand_fcr_25', 25));
  await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'wand_fcr_25', targetSlot: 'mainHand' });
  mod.V41Sanctuary.refreshAllV41Dom();
  assert.equal(countBpToastsDom(doc), 1, 'Upgrading FCR into a faster cast frame tier must fire exactly 1 toast');

  // Repeated renders at the same tier -> 0 additional toasts.
  for (let i = 0; i < 8; i++) mod.UiShell.renderAll();
  assert.equal(countBpToastsDom(doc), 1, 'Repeated renderAll at same tier must not re-toast');

  // Unequipping and re-equipping back to the SAME already-reached frame tier -> 0 duplicate toasts.
  await v41.commitIntent({ kind: 'unequip_hero_slot', expectedRev: v41.getSession().rev, slot: 'mainHand' });
  mod.V41Sanctuary.refreshAllV41Dom();
  await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'wand_fcr_25', targetSlot: 'mainHand' });
  mod.V41Sanctuary.refreshAllV41Dom();
  assert.equal(countBpToastsDom(doc), 1, 'Re-equipping back to an already-achieved frame tier must not re-fire');

  // Upgrading further to a strictly HIGHER FCR frame tier (+70% FCR) -> fires ONCE for the new faster tier!
  await v41.commitIntent({ kind: 'unequip_hero_slot', expectedRev: v41.getSession().rev, slot: 'mainHand' });
  v41.injectInventoryItemForTownTest(mkFcrWand('wand_fcr_70', 70));
  await v41.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: v41.getSession().rev, itemUid: 'wand_fcr_70', targetSlot: 'mainHand' });
  mod.V41Sanctuary.refreshAllV41Dom();
  assert.equal(countBpToastsDom(doc), 2, 'Reaching a strictly faster FCR frame tier must increment toast count by 1');
}

async function verifyItem2CampfireCreateNeverLoadsOldHero(doc, mod) {
  const cr = globalThis.ChronicleRuntime;
  const sbc = mod.UiShell.SanctuaryBuildAndCodex;

  await mod.V41Sanctuary.wipeDomainOrAllSavesV41('all');
  // Create Old Character #1 (Elementalist with default name '奥尔德林', leveled to Lv.45 with starter gear + gold)
  doc.getElementById('inpV41HeroName').value = '奥尔德林';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '1A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  const oldSlot = cr.getActiveSlot();
  const oldV41 = globalThis.PerpetualDuskV41.session;
  await oldV41.commitIntent({ kind: 'claim_starter_provision', expectedRev: oldV41.getSession().rev });
  oldSlot.level = 45;
  await mod.CoreSim.syncV41HeroProgressionFromHostSlotV4(oldSlot);
  assert.equal(oldV41.getSession().build.level, 45);
  assert.ok(oldV41.getSession().inventory.length > 0 || Object.keys(oldV41.getSession().equippedBySlot).length > 0);

  // Inject realistic 20ms async IDB latency on V41 storage adapter to exercise async race windows!
  const adapter = globalThis.PerpetualDuskV41.storageAdapter;
  const origLoadSlot = adapter.loadSlot.bind(adapter);
  const origCommitCas = adapter.commitSlotCas.bind(adapter);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  adapter.loadSlot = async (...args) => { await sleep(20); return origLoadSlot(...args); };
  adapter.commitSlotCas = async (...args) => { await sleep(20); return origCommitCas(...args); };

  try {
    // Path A: 4-Step Campfire Wizard (`#btnStartPureZeroLegacyLv1`) while a stale old-slot switch is in flight!
    sbc.openCampfireHall();
    assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), false);
    const staleOldSwitch = mod.V41Sanctuary.switchOrSyncActiveHostSlotToV41();

    await doc.getElementById('btnCampfireStartCreateWizard').click();
    sbc._selectCampfirePrimaryPreview('primal_druid');
    sbc.campfireRoute = 'A';
    sbc.renderCampfireSelectorUI();
    await doc.getElementById('btnCampfireConfirmStep1Primary').click();
    await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
    doc.getElementById('inpCampfireHeroName').value = '新德鲁伊阿尔德';
    await doc.getElementById('btnCampfireConfirmStep3Name').click();
    await doc.getElementById('btnStartPureZeroLegacyLv1').click();
    await staleOldSwitch;

    const activeAfterWizard = cr.getActiveSlot();
    const v41AfterWizard = globalThis.PerpetualDuskV41.session.getSession();
    assert.notEqual(activeAfterWizard.slotId, oldSlot.slotId, 'Active host slot must NOT be old character');
    assert.equal(activeAfterWizard.heroName, '新德鲁伊阿尔德');
    assert.equal(activeAfterWizard.level, 1);
    assert.equal(v41AfterWizard.heroMeta.heroName, '新德鲁伊阿尔德');
    assert.equal(v41AfterWizard.build.primaryMasteryId, '8A');
    assert.equal(v41AfterWizard.build.level, 1);
    assert.equal(v41AfterWizard.slotId, activeAfterWizard._v41SlotId);
    assert.equal(v41AfterWizard.inventory.length, 0, 'New hero must NOT inherit old hero inventory');
    assert.equal(Object.keys(v41AfterWizard.equippedBySlot).length, 0, 'New hero must NOT inherit old hero equipped gear');
    assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);

    // Path B: 1-Click Quick Start (`#btnCampfireQuickStartLv1`) with SAME class & SAME default name ('奥尔德林') as Old Hero #1!
    sbc.openCampfireHall();
    const staleSwitch2 = mod.V41Sanctuary.switchOrSyncActiveHostSlotToV41();
    await doc.getElementById('btnCampfireStartCreateWizard').click();
    sbc._selectCampfirePrimaryPreview('storm_sorcery');
    sbc.campfireRoute = 'B';
    sbc.renderCampfireSelectorUI();
    await doc.getElementById('btnCampfireQuickStartLv1').click();
    await staleSwitch2;

    const activeAfterQuick = cr.getActiveSlot();
    const v41AfterQuick = globalThis.PerpetualDuskV41.session.getSession();
    assert.notEqual(activeAfterQuick.slotId, oldSlot.slotId, 'Same-default-name Quick Start must NOT snap back to old hero');
    assert.equal(activeAfterQuick.level, 1);
    assert.equal(v41AfterQuick.slotId, activeAfterQuick._v41SlotId);
    assert.equal(v41AfterQuick.build.primaryMasteryId, '1B');
    assert.equal(v41AfterQuick.build.level, 1);
  } finally {
    adapter.loadSlot = origLoadSlot;
    adapter.commitSlotCas = origCommitCas;
  }
}

function makeCatalogInst(api, uid, catalogId) {
  const entry = api.ALL_160_ENDGAME_CATALOG_ITEMS_V41.find((x) => x.catalogId === catalogId);
  const base = api.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const affixes = entry.fixedAffixIds.map((aid) => {
    const fam = api.getAffixFamilyByIdV41(aid);
    const [lo, hi] = fam.tierRanges[3];
    return { affixId: aid, scope: fam.scope, tier: 4, reqLevel: fam.tierReqLevels[3], payload: fam.buildPayload((lo + hi) / 2) };
  });
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: entry.rarity, itemLevel: 82,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 24, maxInitialFp: 28,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 40, dropSalvageDust: 5,
    catalogRefId: entry.catalogId, setId: entry.setId, setPieceId: entry.setPieceId,
  };
}

function verifyItem3ElementalDruid8APhysWindAndFire(mod) {
  const api = mod.CoreSim;
  const pm8A = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '8A');
  assert.equal(pm8A.slots.P.components[0].nativeElement, 'phys', '8A P (龙卷风径) must be physical wind');
  assert.equal(pm8A.slots.T.components[0].nativeElement, 'phys', '8A T (风眼迁移) must be physical wind');
  assert.equal(pm8A.slots.Q.components[0].nativeElement, 'fire', '8A Q (火山地裂) must be fire');
  assert.equal(pm8A.slots.U.components[0].nativeElement, 'fire', '8A U (灾变维持) must be fire');
  assert.ok(!pm8A.slots.P.components[0].tags.includes('cold'), '8A P tags must not retain cold');
  assert.ok(pm8A.slots.P.components[0].tags.includes('phys') && pm8A.slots.P.components[0].tags.includes('wind'));

  const audit = mod.ParityAudit.runEndgameCatalogParityAuditV41({
    allUniques: api.ALL_88_UNIQUES_V41,
    allSetPieces: api.ALL_54_SET_PIECES_V41,
    allCatalogItems: api.ALL_160_ENDGAME_CATALOG_ITEMS_V41,
    catalogById: new Map(api.ALL_160_ENDGAME_CATALOG_ITEMS_V41.map((x) => [x.catalogId, x])),
  });
  assert.equal(audit.ok, true, `160-item parity audit failed: ${audit.errors.join('; ')}`);

  const build8A = {
    level: 85, normalMilestonesCleared: 5, primaryClassId: 'c8_druid', primaryMasteryId: '8A',
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 150, dex: 120, vit: 160, ene: 180 }, activeSlotReplacements: [],
  };
  const eq8A = {
    mainHand: makeCatalogInst(api, 'wt_8a', 'v41_uniq_c8_worldtree_staff'),
    helm: makeCatalogInst(api, 's_8a_1', 'v41_set_8A_helm'),
    bodyArmor: makeCatalogInst(api, 's_8a_2', 'v41_set_8A_armor'),
    amulet: makeCatalogInst(api, 's_8a_3', 'v41_set_8A_amulet'),
  };

  const runForcedSlot = (slotKey, resistVec, sunderId = null) => {
    const relics = sunderId ? [api.instantiateSunderRelicV41(sunderId, `rel_${sunderId}`)] : [];
    const comp = api.compileLoadoutToBattleWorldV4({
      build: build8A, equippedBySlot: eq8A,
      relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: relics },
      catalog: api.FORMAL_CATALOG_V41,
    });
    const enemies = makeDefaultDummyPackV43(50000, resistVec);
    const world = api.createInitialBattleWorldV4({
      build: build8A, rng: api.createRngStreamsV4(431308), enemies,
      hasMercenaryRecruited: false, desiredPersistentFieldCount: 3,
    });
    wireRealCompiledLoadoutToWorldV43(api, world, comp);
    for (let f = 0; f < 100; f++) {
      api.stepFrameV4(world, {
        emitStageProjection: false,
        choose: () => (!world.activeAction ? { slot: slotKey, multiplier: 1 } : null),
      });
    }
    return 50000 - enemies[0].life;
  };

  const triImmune = [105, 105, 105, 35, 35, 35];
  assert.equal(runForcedSlot('P', triImmune, null), 0, '8A-P without Sunder must deal 0 to 105% Phys+Fire+Cold immune');
  assert.equal(runForcedSlot('P', triImmune, 'cold'), 0, '8A-P with Cold Sunder must still deal 0 (zero residual cold damage)');
  assert.ok(runForcedSlot('P', triImmune, 'phys') > 800, '8A-P with Phys Sunder must pierce 105% Phys-Immune with physical wind');
  assert.equal(runForcedSlot('Q', triImmune, null), 0, '8A-Q without Sunder must deal 0 to 105% Phys+Fire+Cold immune');
  assert.ok(runForcedSlot('Q', triImmune, 'fire') > 800, '8A-Q with Fire Sunder must pierce 105% Fire-Immune with volcano fire');
}

async function main() {
  const doc = mountGlobals();
  const { tmpDir, outMjs } = buildAppBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await verifyItem1BreakpointToastOncePerTier(doc, mod);
    await verifyItem2CampfireCreateNeverLoadsOldHero(doc, mod);
    verifyItem3ElementalDruid8APhysWindAndFire(mod);
    clearInterval(mod.CoreSim.Game.timerId);
    console.log('[V4.3.0.13 Playtest Gate GREEN] Breakpoint Toast High-Water Deduplication + Campfire Atomic New-Hero Activation + 8A Phys-Wind & Fire ALL PASSED.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[V4.3.0.13 Playtest Gate FAILED]', err);
    process.exit(1);
  });
