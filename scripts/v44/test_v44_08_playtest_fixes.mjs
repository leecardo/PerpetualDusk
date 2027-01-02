#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.8`) Playtest Hotfix Verification Gate:
 *  1. Issue 1: Equalized `+1~3` single-class skill affix drop rates across all 8 canonical classes
 *     (`max/min <= 1.30` on amulets from 30,000 Hell drops plus 10,000 targeted rolls) while keeping `allowedCategories` intact.
 *  2. Issue 2: Atomic 24-Rune Upward Cascade (`batch_combine_runes_v44`) — 100% `R01`-equivalence conservation,
 *     single `rev + 1` CAS commit (no `guard < 64` cap, automatic `STALE_REV` reload-and-retry under concurrent wave writes),
 *     explicit `▲ +N` card gain highlight badges, required G3/G4 gem labels on per-rune buttons, and missing-gem stop hints.
 *  3. Issue 3: Ranger `7A` (`7a_t_all_to_cold`, 凛风霜矢) pure-Cold bow conversion positioning & `7B` (`破甲猎矢`, all -> phys)
 *     distinction surfaced in Secondary Mastery `channelText` & `secondaryGuide` without breaking 56-channel contracts.
 *  4. Issue 4: Dual-Wield 1H weapons (and rings) expose explicit `[穿戴(主手)]` + `[穿戴(副手)]` (`[装主手]` + `[装副手]` in Stash)
 *     buttons directly on Bag & Stash list cards, auto-highlighting empty `offHand` once `mainHand` holds a compatible 1H weapon.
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

function verifyEqualizedEightClassSkillAffixDrops(api) {
  const caster = api.getAffixFamilyByIdV41('v41_aff_soft_caster_triad');
  const martial = api.getAffixFamilyByIdV41('v41_aff_soft_martial_triad');
  const wild = api.getAffixFamilyByIdV41('v41_aff_soft_wild_duad');
  assert.equal(caster.spawnWeight, 55);
  assert.equal(martial.spawnWeight, 55);
  assert.equal(wild.spawnWeight, 55);
  const amulet = new Map([caster, martial, wild].map((a) => [a.affixId, 0]));
  assert.ok(martial.allowedCategories.includes('gloves') && martial.allowedCategories.includes('light_shield'));
  assert.ok(wild.allowedCategories.includes('gloves') && caster.allowedCategories.includes('gloves'));

  // Old vs New contrast (V4.4/V4.8 -> V4.9.2 M03):
  // Old rule: omitted heroClassId on v41_base_25_spirit_crown_norm fell back to 2.2x wild-only (0 / 50.82 / 0, W=50.82),
  //   while exceptional/elite spirit_crown had neutral 2-group (0 / 23.1 / 23.1, W=46.2).
  // New M03 rule: normal spirit_crown ID fallback no longer assigns wild tendency (neutral 1:1:1), while strictly conserving
  //   exact per-base legacy W (normCrown W=50.82 -> 16.94 each; excCrown W=46.2 -> 15.4 each),
  //   and non-skill claw_body_special retains legacy 2.2x weight via isDruidBeastHelmBaseV48.
  const normCrown = api.FORMAL_CATALOG_V41.getBaseById('v41_base_25_spirit_crown_norm');
  const excCrown = api.FORMAL_CATALOG_V41.getBaseById('v41_base_25_spirit_crown_exc');
  const legacyNormCrownWildOnlyW = 55 * 0.42 * 2.2;
  assert.equal(Number(legacyNormCrownWildOnlyW.toFixed(2)), 50.82);
  const m03NormCrownW = [martial, wild, caster].map((f) =>
    Number(api.resolveDynamicAffixSpawnWeightV44(f.affixId, f.spawnWeight, 'hell', normCrown, undefined).toFixed(6)),
  );
  assert.deepEqual(m03NormCrownW, [16.94, 16.94, 16.94]);
  assert.equal(Number((m03NormCrownW[0] + m03NormCrownW[1] + m03NormCrownW[2]).toFixed(6)), 50.82);
  const m03ExcCrownW = [martial, wild, caster].map((f) =>
    Number(api.resolveDynamicAffixSpawnWeightV44(f.affixId, f.spawnWeight, 'hell', excCrown, undefined).toFixed(6)),
  );
  assert.deepEqual(m03ExcCrownW, [15.4, 15.4, 15.4]);
  assert.equal(Number((m03ExcCrownW[0] + m03ExcCrownW[1] + m03ExcCrownW[2]).toFixed(6)), 46.2);
  assert.equal(api.resolveDynamicAffixSpawnWeightV44('v41_aff_body_claw_scale', 80, 'hell', normCrown, undefined), 80 * 2.2);

  const counts = {
    c1_elementalist: 0, c2_necromancer: 0, c3_astromancer: 0, c4_bloodsworn: 0,
    c5_paladin: 0, c6_assassin: 0, c7_ranger: 0, c8_druid: 0,
  };
  let rng = api.createRngStreamsV4(481802);
  let seq = 1;
  let lootProgress = { normalUniqueMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [] };

  for (let i = 0; i < 30000; i++) {
    const out = api.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'hell', areaLevel: 76, nextItemSequence: seq,
      lootProgress, grail, magicFind: 120, isBossEncounter: false,
    });
    rng = out.nextRng;
    seq = out.nextItemSequence;
    lootProgress = out.nextLootProgress;
    grail = out.nextGrail;
    if (out.item.catalogRefId) continue;
    let itemTriads = 0;
    for (const aff of out.item.affixes) {
      if (amulet.has(aff.affixId)) itemTriads += 1;
      if (out.item.baseId.includes('_amulet_') && amulet.has(aff.affixId)) {
        amulet.set(aff.affixId, amulet.get(aff.affixId) + 1);
      }
      const clsMap = aff.payload?.classPrimarySkills;
      if (!clsMap) continue;
      for (const [cid, val] of Object.entries(clsMap)) {
        if (val > 0 && cid in counts) counts[cid] += 1;
      }
    }
    assert.ok(itemTriads <= 1, 'mtx_soft_class_pri must remain strictly mutually exclusive');
  }

  const vals = Object.values(counts);
  const minCount = Math.min(...vals);
  assert.ok(minCount >= 25, `Expected meaningful sample per class, got ${JSON.stringify(counts)}`);
  const amuletBase = api.FORMAL_CATALOG_V41.getBaseById('v41_base_29_amulet_eli');
  for (let i = 0; i < 10000; i++) {
    const rolled = api.rollScopedAffixesV41({ base: amuletBase, alvl: 82, maxPrefixes: 2, maxSuffixes: 2, targetTotal: 4, difficulty: 'hell', pull: () => { const d = api.drawFloat01V4(rng, 'lootAndForge'); rng = d.streams; return d.value; } });
    for (const aff of rolled) if (amulet.has(aff.affixId)) amulet.set(aff.affixId, amulet.get(aff.affixId) + 1);
  }
  const ratio = Math.max(...amulet.values()) / Math.min(...amulet.values());
  assert.ok(ratio <= 1.30, `Amulet skill skew: ${JSON.stringify(Object.fromEntries(amulet))}`);
}

async function verifyAtomicRuneCascadeAndConcurrency(api) {
  const initSess = api.createFreshPioneerSessionV41({
    accountId: 'test_acc', domain: 'normal', slotId: 'slot_rune_v4408', heroName: '符文守恒先驱',
    seed: 440802, createdLogicalMs: 1000,
    build: {
      level: 60, normalMilestonesCleared: 0, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      primaryPoints: { P: 10, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 60, dex: 60, vit: 80, ene: 50 }, activeSlotReplacements: [],
    },
  });
  // 750 R01 runes -> 249 steps on R01->R02 alone (exceeding legacy guard < 64!), cascading up to R08 and pausing at missing gem_ruby_g3
  const seeded = {
    ...initSess,
    wallet: {
      ...initSess.wallet,
      arcaneDust: 500,
      gems: { ...initSess.wallet.gems, gem_ruby_g3: 0 },
      runes: { ...initSess.wallet.runes, R01: 750, R07: 11, R08: 11, R09: 4 },
    },
  };
  const eqBefore = api.computeRuneR01EquivalenceV44(seeded.wallet.runes);
  const preview = api.evaluateBatchCombineRunesV44(seeded.wallet, 2);
  assert.equal(preview.ok, true);
  assert.ok(preview.totalCombines > 250, `Must not stop at legacy 64-step guard, got ${preview.totalCombines}`);
  assert.equal(preview.equivalenceR01Before, eqBefore);
  assert.equal(preview.equivalenceR01After, eqBefore, '100% R01-equivalence conservation required');
  assert.ok((preview.nextWallet.runes.R08 ?? 0) > 11, 'R08 must gain cascaded runes');
  assert.equal(preview.nextWallet.runes.R09, 4, 'R09 unchanged when gem_ruby_g3 is 0');
  const r08Block = preview.blockedSurplusHints.find((h) => h.inputRuneId === 'R08');
  assert.ok(r08Block && r08Block.missingGemId === 'gem_ruby_g3', 'Must explicitly flag missing Flawless Ruby for R08->R09');

  // Verify single rev + 1 CAS commit & concurrent wave STALE_REV auto-reload retry on real simulated IDB
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const coord = { accountId: seeded.accountId, domain: seeded.domain, slotId: seeded.slotId };
  const gateway = {
    adapterKind: 'idb_cas',
    loadEnvelope: () => adapter.loadSlot(coord),
    commitEnvelopeCas: async (draft, expectedRev) => {
      const res = await adapter.commitSlotCas(coord, api.sealEnvelopeV41(draft), { expectedRev });
      return res.status === 'COMMITTED'
        ? { status: 'COMMITTED', committedRev: res.committedRev }
        : { status: 'CONFLICT', currentRev: res.currentRev };
    },
  };
  const persistedSeeded = { ...seeded, rev: 1 };
  const bootCommit = await adapter.commitSlotCas(coord, api.sealEnvelopeV41(api.toEnvelopeDraftV41(persistedSeeded, 1)), { expectedRev: 0 });
  assert.equal(bootCommit.status, 'COMMITTED');

  const uiSession = new api.V41LiveSession({
    initialSession: persistedSeeded, catalog: api.FORMAL_CATALOG_V41, gateway,
  });
  // Simulate concurrent online wave settling +3 R01 runes & +777 gold into IDB while uiSession still holds rev=1
  const bumpedSess = {
    ...persistedSeeded,
    rev: 2,
    wallet: {
      ...persistedSeeded.wallet,
      gold: persistedSeeded.wallet.gold + 777,
      runes: { ...persistedSeeded.wallet.runes, R01: (persistedSeeded.wallet.runes.R01 ?? 0) + 3 },
    },
  };
  const waveCommit = await adapter.commitSlotCas(coord, api.sealEnvelopeV41(api.toEnvelopeDraftV41(bumpedSess, 2)), { expectedRev: 1 });
  assert.equal(waveCommit.status, 'COMMITTED');

  const staleTry = await uiSession.commitIntent({
    kind: 'batch_combine_runes_v44', expectedRev: uiSession.getSession().rev, reserveEach: 2,
  });
  assert.equal(staleTry.ok, false);
  const reloadRes = await uiSession.reloadFromGateway();
  assert.equal(reloadRes.ok, true);
  const eqAfterWave = api.computeRuneR01EquivalenceV44(uiSession.getSession().wallet.runes);
  assert.equal(eqAfterWave, eqBefore + 3);
  const retryCommit = await uiSession.commitIntent({
    kind: 'batch_combine_runes_v44', expectedRev: uiSession.getSession().rev, reserveEach: 2,
  });
  assert.equal(retryCommit.ok, true);
  assert.equal(uiSession.getSession().rev, 3, 'Wave +1 (rev=2) and atomic rune cascade +1 (rev=3)');
  assert.equal(uiSession.getSession().wallet.gold, persistedSeeded.wallet.gold + 777);
  assert.equal(api.computeRuneR01EquivalenceV44(uiSession.getSession().wallet.runes), eqAfterWave);
}

function mountFullAppMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._v4408Patched) {
    proto._v4408Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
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
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4408Audit' },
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

function mk1HWeaponItem(uid, base, affixes = []) {
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 60,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 20,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes,
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 35, dropSalvageDust: 4,
  };
}

function mkMemCasGateway(initRev = 0) {
  let rev = initRev;
  return {
    adapterKind: 'memory_cas',
    loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (_draft, expectedRev) => {
      if (expectedRev !== rev) return { status: 'CONFLICT', currentRev: rev };
      rev += 1;
      return { status: 'COMMITTED', committedRev: rev };
    },
  };
}

async function exerciseUiDualWieldRuneBadgesAnd7ACopy(mod, doc) {
  // Issue 3 UI Copy check: 7A pure-Cold bow positioning vs 7B physical conversion
  const sm7A = mod.CoreSim.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((s) => s.masteryId === '7A');
  const ch7ACold = sm7A.transmutationChannels.find((c) => c.channelId === '7a_t_all_to_cold');
  const txt7A = mod.MasteryCopy.channelText(ch7ACold, 15);
  assert.ok(txt7A.includes('转为冰冷伤害') && txt7A.includes('寒冰箭纯冰定位') && txt7A.includes('裂变投掷[破甲猎矢]'), txt7A);
  assert.ok(mod.SkillGuide.secondaryGuide['7A'].includes('纯冰转化') && mod.SkillGuide.secondaryGuide['7B'].includes('破甲猎矢'));

  // Create Dual-Wield Bloodsworn Warrior (4A)
  doc.getElementById('inpV41HeroName').value = '双持血誓先驱';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '4A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const swordBase = mod.CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'one_hand_sword' && b.tier === 'normal');
  const axeBase = mod.CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'one_hand_axe' && b.tier === 'normal');
  const maceBase = mod.CoreSim.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'dagger' && b.tier === 'normal');
  const swordA = mk1HWeaponItem('dw_sword_a', swordBase);
  const axeB = mk1HWeaponItem('dw_axe_b', axeBase);
  const stashMaceC = mk1HWeaponItem('dw_stash_mace_c', maceBase);

  const seeded = {
    ...cur,
    build: { ...cur.build, level: 60, allocatedAttributes: { str: 90, dex: 80, vit: 85, ene: 40 } },
    equippedBySlot: {},
    inventory: [swordA, axeB],
    stash: [stashMaceC],
    wallet: {
      ...cur.wallet,
      arcaneDust: 200,
      gems: { ...cur.wallet.gems, gem_ruby_g3: 0 },
      runes: { ...cur.wallet.runes, R01: 34, R07: 6, R08: 11, R09: 4 },
    },
  };
  const live = new mod.CoreSim.V41LiveSession({
    initialSession: seeded, catalog: mod.CoreSim.FORMAL_CATALOG_V41, gateway: mkMemCasGateway(seeded.rev),
  });
  globalThis.PerpetualDuskV41.session = live;
  mod.CoreSim.registerActiveV41SessionForHostV4(live);

  // Issue 4: Equip 1st 1H weapon to mainHand, then 2nd 1H weapon directly to offHand from Bag list without opening detail!
  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowBagTab').click();
  const findEquipBtn = (uid, slot) =>
    doc.getElementById('inventoryItemsGrid').querySelectorAll(`[data-v41-equip-hero="${uid}"]`)
      .find((b) => b.getAttribute('data-v41-slot') === slot);
  const mhBtnA = findEquipBtn('dw_sword_a', 'mainHand');
  const ohBtnA = findEquipBtn('dw_sword_a', 'offHand');
  assert.ok(mhBtnA && ohBtnA, 'Dual-wield 1H weapon card in Bag must expose both 穿戴(主手) and 穿戴(副手) buttons');
  await mhBtnA.click();
  assert.equal(live.getSession().equippedBySlot.mainHand?.itemUid, 'dw_sword_a');

  const ohBtnB = findEquipBtn('dw_axe_b', 'offHand');
  assert.ok(ohBtnB && ohBtnB.className.includes('ruin-btn-ember'), 'Empty offHand button must auto-highlight as smart preferred target');
  await ohBtnB.click();
  assert.equal(live.getSession().equippedBySlot.mainHand?.itemUid, 'dw_sword_a', 'Main-hand weapon must stay equipped');
  assert.equal(live.getSession().equippedBySlot.offHand?.itemUid, 'dw_axe_b', 'Second 1H weapon must equip directly to offHand');

  // Verify Stash list card also exposes explicit 装主手 / 装副手 buttons
  await doc.getElementById('btnShowStashTab').click();
  const stashOhBtn = findEquipBtn('dw_stash_mace_c', 'offHand');
  assert.ok(stashOhBtn && stashOhBtn.textContent.includes('装副手'));
  await stashOhBtn.click();
  assert.equal(live.getSession().equippedBySlot.offHand?.itemUid, 'dw_stash_mace_c');

  // Issue 2 UI: Materials -> Runes one-click atomic combine, ▲ +N badge, rule blocker banner & gem requirement button label
  await doc.getElementById('btnShowMaterialsTab').click();
  const r09UpBtn = doc.getElementById('currencyDrawerGrid').querySelector('[data-v41-up-rune="R09"]');
  assert.ok(r09UpBtn && r09UpBtn.textContent.includes('无瑕绯红宝石(持0)'), `Expected required gem on R08->R09 button, got: ${r09UpBtn?.textContent}`);
  const revBeforeCombine = live.getSession().rev;
  await doc.getElementById('btnBulkCombineRunes').click();
  assert.equal(live.getSession().rev, revBeforeCombine + 1, 'Rune batch combine must commit in 1 atomic rev + 1 step');
  const gainBadgeR08 = doc.getElementById('currencyDrawerGrid').querySelector('[data-v44-rune-gain="R08"]');
  assert.ok(gainBadgeR08 && gainBadgeR08.textContent.includes('▲ +'), 'Newly gained rune tier must display ▲ +N badge');
  const bannerTxt = doc.getElementById('invRuneCombineRuleBanner').textContent;
  assert.ok(bannerTxt.includes('R08') && bannerTxt.includes('缺无瑕绯红宝石'), `Expected missing G3 gem hint in banner, got: ${bannerTxt}`);

  // Also verify Altar State B W07 atomic rune batch button renders cleanly
  mod.UiShell.switchMainTab('workshop');
  const clearTargetBtn = doc.querySelector('[data-v44-clear-ws-target]');
  if (clearTargetBtn) await clearTargetBtn.click();
  assert.ok(doc.getElementById('btnAltarBatchCombineRunes'), 'Altar State B W07 card must expose #btnAltarBatchCombineRunes');
}

async function verifyFullAppPlaytestFixesDom() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-08-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export * as MasteryCopy from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/masteryCopy.ts'))};`,
    `export * as SkillGuide from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/skillGuide.ts'))};`,
  ].join('\n'));
  try {
    execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
      '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
    ], { cwd: ROOT, stdio: 'pipe' });

    const doc = mountFullAppMiniDom(1280, 800);
    const mod = await import(pathToFileURL(out).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await exerciseUiDualWieldRuneBadgesAnd7ACopy(mod, doc);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyEqualizedEightClassSkillAffixDrops(api);
  await verifyAtomicRuneCascadeAndConcurrency(api);
} finally {
  cleanup();
}
await verifyFullAppPlaytestFixesDom();
console.log('[V4.4.0.8 Gate GREEN] All 4 Playtest Fixes (8-Class +Skill Drop Parity + Atomic 24-Rune Cascade & Blocker Hints + 7A/7B Conversion Positioning + Dual-Wield Bag/Stash Direct Off-Hand Equip) ALL PASSED.');
process.exit(0);
