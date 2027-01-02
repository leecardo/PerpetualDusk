#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.2 (M00 & M01) · Deterministic Rare Jewel Survival Pool Baseline & Full-Chain Gate
 * Covers M00 6-pool baseline (0/10,000 rare defense, 7/21 unique facet catalog), M01 7th survival pool
 * probabilities (normal 5/14 & forced-3 3/7 within +-2pp), 3-band conservative calibration, wave/realm/reforge
 * drops, Jewel Box & Workshop defense/resist filtering, host-agnostic socket/unsocket stat parity, and legacy saves.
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

function buildFullDomBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v492-m01-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export * as Storage from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/index.ts'))};`,
    `export * as RealmWaves from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/realmEncounterWavesV42.ts'))};`,
    `export * as JFmt from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/inventory/jewelFormatAndSearchV49.ts'))};`,
    `export * as JProj from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/inventory/jewelBoxProjectionV49.ts'))};`,
  ].join('\n'));
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
    entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
    `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
    `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
    '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
  ], { cwd: ROOT, stdio: 'pipe' });
  return { tmpDir, out };
}

function mountMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._v492Patched) {
    proto._v492Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = function () { globalThis.document.activeElement = this; };
    proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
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
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V492Audit' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement; globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, { devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame, getComputedStyle: () => ({ getPropertyValue: () => '' }) });
  return ctx.document;
}

function rollLegacySixPoolRareJewel(CoreSim, rngStreams, jewelUid, itemLevel) {
  let rng = rngStreams;
  const pull = () => { const d = CoreSim.drawFloat01V4(rng, 'lootAndForge'); rng = d.streams; return d.value; };
  const affixCount = 2 + Math.floor(pull() * 2);
  const available = ['inc_all', 'speed_all', 'single_res', 'cmd_perm', 'claw_scale', 'req_red'];
  let payload = {};
  for (let i = 0; i < affixCount; i++) {
    const key = available.splice(Math.floor(pull() * available.length), 1)[0];
    if (key === 'inc_all') {
      const inc = Math.round((0.12 + pull() * 0.12) * 10000) / 10000;
      payload = { ...payload, globalIncByElement: [inc, inc, inc, inc, inc, inc] };
    } else if (key === 'speed_all') {
      const spd = Math.round((6 + pull() * 4) * 100) / 100;
      payload = { ...payload, globalIasPct: spd, globalFcrPct: spd, deploySpeedPct: spd };
    } else if (key === 'single_res') {
      const res = [0, 0, 0, 0, 0, 0];
      res[1 + Math.floor(pull() * 5)] = 10 + Math.floor(pull() * 9);
      payload = { ...payload, resistances: res };
    } else if (key === 'cmd_perm') payload = { ...payload, commandPerm: 8 + Math.floor(pull() * 9) };
    else if (key === 'claw_scale') payload = { ...payload, clawBodyScale: Math.round((0.12 + pull() * 0.10) * 10000) / 10000 };
    else payload = { ...payload, hostReqReductionPct: 0.15 };
  }
  return { nextRng: rng, jewel: { jewelUid, label: '赫拉迪姆亮金宝珠', rarity: 'rare', reqLevel: Math.min(48, Math.max(24, Math.floor(itemLevel * 0.6))), payload } };
}

function testM00BaselineAndDropWeightInvariants(mod) {
  const { CoreSim, JFmt } = mod;
  let rng = CoreSim.createRngStreamsV4(492);
  let legacyDefenseHits = 0;
  for (let i = 0; i < 10000; i++) {
    const rolled = rollLegacySixPoolRareJewel(CoreSim, rng, `m00_${i}`, 99);
    rng = rolled.nextRng;
    if (JFmt.classifyJewelStatTagsV48(rolled.jewel).includes('defense')) legacyDefenseHits += 1;
  }
  assert.equal(legacyDefenseHits, 0, 'M00 baseline: legacy 6-pool rare generator hits 0/10,000 defense');

  const catalogAudit = CoreSim.auditGemsAndJewelsCatalogV41();
  assert.equal(catalogAudit.ok, true);
  assert.equal(CoreSim.ALL_18_UNIQUE_FACET_JEWELS_V41.length, 21);
  const uniqueDefenseCount = CoreSim.ALL_18_UNIQUE_FACET_JEWELS_V41.filter((def, idx) =>
    JFmt.classifyJewelStatTagsV48(CoreSim.instantiateUniqueFacetJewelV41(def.facetDefId, `uf_${idx}`)).includes('defense'),
  ).length;
  assert.equal(uniqueDefenseCount, 7, 'M00 baseline: unique facet catalog keeps exact 7/21 defense ratio');

  const wLow = CoreSim.computeNormalizedMaterialWeightsV42({ difficulty: 'normal', areaLevel: 23 });
  const wNorm = CoreSim.computeNormalizedMaterialWeightsV42({ difficulty: 'normal', areaLevel: 30 });
  const wHell53 = CoreSim.computeNormalizedMaterialWeightsV42({ difficulty: 'hell', areaLevel: 53 });
  const wHell85 = CoreSim.computeNormalizedMaterialWeightsV42({ difficulty: 'hell', areaLevel: 85 });
  assert.equal(wLow.rareJewel, 0);
  assert.ok(Math.abs(wNorm.rareJewel - 0.05 / 0.98) < 1e-12 && wNorm.uniqueFacet === 0);
  assert.equal(wHell53.uniqueFacet, 0);
  assert.ok(Math.abs(wHell85.rareJewel - 0.05) < 1e-12 && Math.abs(wHell85.uniqueFacet - 0.02) < 1e-12);
}

function assertSingleRareJewelInvariants(JFmt, band, jewel, forcedThree) {
  const p = jewel.payload;
  const poolCount = JFmt.countRareJewelAffixPoolsV49(p);
  assert.ok(forcedThree ? poolCount === 3 : poolCount === 2 || poolCount === 3, `Unexpected pool count ${poolCount}`);
  const survKeys = ['flatMaxLife', 'flatArmor', 'lifeRegenPerSec'].filter((k) => p[k] !== undefined);
  assert.ok(survKeys.length <= 1, 'At most 1 survival attribute per rare jewel');
  const tags = JFmt.classifyJewelStatTagsV48(jewel);
  if (survKeys.length === 1) {
    assert.equal(tags.includes('defense'), true);
    if (p.flatMaxLife !== undefined) {
      assert.ok(Number.isInteger(p.flatMaxLife) && p.flatMaxLife >= band.flatMaxLifeRange[0] && p.flatMaxLife <= band.flatMaxLifeRange[1]);
    }
    if (p.flatArmor !== undefined) {
      assert.ok(Number.isInteger(p.flatArmor) && p.flatArmor >= band.flatArmorRange[0] && p.flatArmor <= band.flatArmorRange[1]);
    }
    if (p.lifeRegenPerSec !== undefined) {
      assert.ok(p.lifeRegenPerSec >= band.lifeRegenPerSecRange[0] && p.lifeRegenPerSec <= band.lifeRegenPerSecRange[1]);
      assert.equal(Math.round(p.lifeRegenPerSec * 100) / 100, p.lifeRegenPerSec);
    }
  } else {
    assert.equal(tags.includes('defense'), false);
    if (p.resistances) assert.equal(tags.includes('resist'), true, 'Single-res without survival must classify strictly as resist');
  }
}

function run10kBatchStats(mod, seed, itemLevel, minAffixes) {
  const { CoreSim, JFmt } = mod;
  const band = CoreSim.resolveRareJewelSurvivalBandV492(itemLevel);
  const initRng = CoreSim.createRngStreamsV4(seed);
  let rng = initRng;
  const counts = { defense: 0, life: 0, armor: 0, regen: 0, inc: 0, spd: 0, res: 0, cmd: 0, claw: 0, req: 0 };
  const sampleFirst10 = [];
  for (let i = 0; i < 10000; i++) {
    const r = CoreSim.rollRareJewelV41({ rngStreams: rng, jewelUid: `b_${i}`, itemLevel, minAffixes });
    rng = r.nextRng;
    if (i < 10) sampleFirst10.push(r.jewel);
    assertSingleRareJewelInvariants(JFmt, band, r.jewel, minAffixes === 3);
    const p = r.jewel.payload;
    if (JFmt.classifyJewelStatTagsV48(r.jewel).includes('defense')) counts.defense += 1;
    if (p.flatMaxLife) counts.life += 1;
    if (p.flatArmor) counts.armor += 1;
    if (p.lifeRegenPerSec) counts.regen += 1;
    if (p.globalIncByElement) counts.inc += 1;
    if (p.globalIasPct) counts.spd += 1;
    if (p.resistances) counts.res += 1;
    if (p.commandPerm) counts.cmd += 1;
    if (p.clawBodyScale) counts.claw += 1;
    if (p.hostReqReductionPct) counts.req += 1;
  }
  assert.equal(rng.combatHitAndCrit, initRng.combatHitAndCrit);
  assert.equal(rng.triggerAndProc, initRng.triggerAndProc);
  assert.equal(rng.encounterSpawn, initRng.encounterSpawn);
  assert.notEqual(rng.lootAndForge, initRng.lootAndForge);
  return { counts, finalRng: rng, sampleFirst10 };
}

function testM01ProbabilitiesTiersAndConservatism(mod) {
  const { CoreSim, JFmt } = mod;
  assert.deepEqual(CoreSim.RARE_JEWEL_POOLS_V41, [
    'inc_all', 'speed_all', 'single_res', 'cmd_perm', 'claw_scale', 'req_red', 'survival',
  ]);

  const normalA = run10kBatchStats(mod, 492, 99, undefined);
  const normalB = run10kBatchStats(mod, 492, 99, undefined);
  assert.deepEqual(normalA.finalRng, normalB.finalRng, 'Same seed must produce identical nextRng');
  assert.deepEqual(normalA.sampleFirst10, normalB.sampleFirst10, 'Same seed must reproduce identical rare jewels');
  assert.ok(Math.abs(normalA.counts.defense / 10000 - 5 / 14) <= 0.02, `Normal defense rate ${normalA.counts.defense / 10000} outside 5/14 +- 0.02`);
  for (const sub of ['life', 'armor', 'regen']) assert.ok(normalA.counts[sub] >= 900, `Expected all 3 survival sub-stats, ${sub}=${normalA.counts[sub]}`);
  for (const orig of ['inc', 'spd', 'res', 'cmd', 'claw', 'req']) {
    assert.ok(Math.abs(normalA.counts[orig] / 10000 - 2.5 / 7) <= 0.02, `Original pool ${orig} rate ${normalA.counts[orig] / 10000} outside 2.5/7 +- 0.02`);
  }

  const forced3 = run10kBatchStats(mod, 492, 99, 3);
  assert.ok(Math.abs(forced3.counts.defense / 10000 - 3 / 7) <= 0.02, `Forced-3 defense rate ${forced3.counts.defense / 10000} outside 3/7 +- 0.02`);
  for (const sub of ['life', 'armor', 'regen']) assert.ok(forced3.counts[sub] >= 1100, `Forced-3 missing ${sub}`);

  const gLife = [2, 3, 4].map((g) => CoreSim.getFormalGemByIdV41(`gem_ruby_g${g}`).byHost.A_armor_jewelry.flatMaxLife);
  const gArm = [2, 3, 4].map((g) => CoreSim.getFormalGemByIdV41(`gem_bonestone_g${g}`).byHost.A_armor_jewelry.flatArmor);
  const r11DolRegen = CoreSim.getFormalRuneByIdV41('R11').byHost.A_armor_jewelry.lifeRegenPerSec;
  const { low: bLow, mid: bMid, high: bHigh } = CoreSim.RARE_JEWEL_SURVIVAL_BANDS_V492;
  assert.ok(bLow.flatMaxLifeRange[1] < gLife[0] && bMid.flatMaxLifeRange[1] < gLife[1] && bHigh.flatMaxLifeRange[1] < gLife[2]);
  assert.ok(bLow.flatArmorRange[1] < gArm[0] && bMid.flatArmorRange[1] < gArm[1] && bHigh.flatArmorRange[1] < gArm[2]);
  assert.ok(bHigh.lifeRegenPerSecRange[1] <= r11DolRegen && bHigh.lifeRegenPerSecRange[1] < 10);

  for (const [ilvl, expReq] of [[30, 24], [60, 36], [99, 48]]) {
    const band = CoreSim.resolveRareJewelSurvivalBandV492(ilvl);
    let r = CoreSim.createRngStreamsV4(49200 + ilvl);
    const seenSub = new Set();
    for (let i = 0; i < 400; i++) {
      const out = CoreSim.rollRareJewelV41({ rngStreams: r, jewelUid: `t_${ilvl}_${i}`, itemLevel: ilvl });
      r = out.nextRng;
      assert.equal(out.jewel.reqLevel, expReq);
      assertSingleRareJewelInvariants(JFmt, band, out.jewel, false);
      if (out.jewel.payload.flatMaxLife) seenSub.add('life');
      if (out.jewel.payload.flatArmor) seenSub.add('armor');
      if (out.jewel.payload.lifeRegenPerSec) seenSub.add('regen');
    }
    assert.equal(seenSub.size, 3, `All 3 survival sub-stats must roll at ilvl=${ilvl}`);
  }
}

function collectDropsFromWavesAndRealm(mod, baseSession) {
  const { CoreSim, RealmWaves, JFmt } = mod;
  let waveSt = { ...baseSession, difficulty: 'hell', runtime: { ...baseSession.runtime, rng: CoreSim.createRngStreamsV4(492101) } };
  let waveSurvival = null;
  let singleResOnly = null;
  const wpCtx = CoreSim.buildWaypointLootContextBaseV42({
    waypointId: 'wp_a3_kurast', difficulty: 'hell', effectiveAreaLevel: 83, isFinalWave: false, tormentTier: 0,
  });
  for (let i = 0; i < 600 && (!waveSurvival || !singleResOnly); i++) {
    const prevLen = waveSt.wallet.jewels.length;
    const res = CoreSim.applyStashOrCombatIntentV41(waveSt, {
      kind: 'settle_wave_loot_v41', expectedRev: waveSt.rev, claimId: waveSt.claimWatermark + 1,
      areaLevel: 83, goldGain: 100, dustGain: 1, rollEquipmentDrop: false, rollMaterialDrop: true, lootContextV42: wpCtx,
    }, 50);
    waveSt = res.next;
    for (const j of waveSt.wallet.jewels.slice(prevLen)) {
      if (j.rarity !== 'rare') continue;
      const tags = JFmt.classifyJewelStatTagsV48(j);
      if (!waveSurvival && tags.includes('defense')) waveSurvival = j;
      if (!singleResOnly && tags.includes('resist') && !tags.includes('defense')) singleResOnly = j;
    }
  }
  assert.ok(waveSurvival && singleResOnly, 'Must obtain rare survival and single-res-only jewels from waypoint waves');

  let realmSt = { ...baseSession, difficulty: 'hell', runtime: { ...baseSession.runtime, rng: CoreSim.createRngStreamsV4(492202) } };
  let realmSurvival = null;
  const realmCtx = RealmWaves.buildRealmLootContextV42({
    realmKind: 'secret_cow', difficulty: 'hell', tormentTier: 0, waveNumber: 1, playersCount: 1, paymentKind: 'gold', streams: realmSt.runtime.rng,
  });
  for (let i = 0; i < 600 && !realmSurvival; i++) {
    const prevLen = realmSt.wallet.jewels.length;
    const res = CoreSim.applyStashOrCombatIntentV41(realmSt, {
      kind: 'settle_wave_loot_v41', expectedRev: realmSt.rev, claimId: realmSt.claimWatermark + 1,
      areaLevel: 84, goldGain: 120, dustGain: 2, rollEquipmentDrop: false, rollMaterialDrop: true, lootContextV42: realmCtx,
    }, 50);
    realmSt = res.next;
    realmSurvival = realmSt.wallet.jewels.slice(prevLen).find((j) => j.rarity === 'rare' && JFmt.classifyJewelStatTagsV48(j).includes('defense')) ?? null;
  }
  assert.ok(realmSurvival, 'Must obtain rare survival jewel from realm settlement');

  let defRng = CoreSim.createRngStreamsV4(492303);
  let defaultSurvival = null;
  for (let i = 0; i < 600 && !defaultSurvival; i++) {
    const d = CoreSim.resolveDefaultV41MaterialDrop({
      rngStreams: defRng, difficulty: 'hell', areaLevel: 85, uid: `def_${i}`,
      lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 }, runes: {}, gems: {}, jewels: [], relics: [],
    });
    defRng = d.nextRng;
    defaultSurvival = d.nextJewels.find((j) => j.rarity === 'rare' && JFmt.classifyJewelStatTagsV48(j).includes('defense')) ?? null;
  }
  assert.ok(defaultSurvival, 'Must obtain rare survival jewel from default V41 material drop');
  return { waveSurvival, realmSurvival, defaultSurvival, singleResOnly };
}

function collectReforgedSurvivalAndThreeSubStats(mod, baseSession) {
  const { CoreSim, JFmt } = mod;
  const seedJewel = (uid) => ({ jewelUid: uid, rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 48, payload: { hostReqReductionPct: 0.15, commandPerm: 10 } });
  let st = {
    ...baseSession,
    build: { ...baseSession.build, level: 85 },
    runtime: { ...baseSession.runtime, rng: CoreSim.createRngStreamsV4(492404) },
    wallet: { ...baseSession.wallet, gold: 50000, arcaneDust: 5000, jewels: [seedJewel('rf_single')] },
  };
  let rerollSurvival = null;
  const bySub = { life: null, armor: null, regen: null };
  for (let i = 0; i < 80 && (!rerollSurvival || !bySub.life || !bySub.armor || !bySub.regen); i++) {
    st = CoreSim.applyReforgeJewelIntentV48(st, 'reroll_rare', ['rf_single']).next;
    const j = { ...st.wallet.jewels[0], jewelUid: `rf_pick_${i}` };
    if (JFmt.classifyJewelStatTagsV48(j).includes('defense')) {
      if (!rerollSurvival) rerollSurvival = j;
      if (j.payload.flatMaxLife && !bySub.life) bySub.life = j;
      if (j.payload.flatArmor && !bySub.armor) bySub.armor = j;
      if (j.payload.lifeRegenPerSec && !bySub.regen) bySub.regen = j;
    }
  }
  let fuseSurvival = null;
  for (let i = 0; i < 40 && !fuseSurvival; i++) {
    const uids = [`fu_${i}_a`, `fu_${i}_b`, `fu_${i}_c`];
    const with3 = { ...st, wallet: { ...st.wallet, jewels: uids.map(seedJewel) } };
    st = CoreSim.applyReforgeJewelIntentV48(with3, 'fuse_3_rare', uids).next;
    const out = st.wallet.jewels[0];
    if (JFmt.classifyJewelStatTagsV48(out).includes('defense')) {
      assert.equal(JFmt.countRareJewelAffixPoolsV49(out.payload), 3);
      fuseSurvival = out;
    }
  }
  assert.ok(rerollSurvival && fuseSurvival && bySub.life && bySub.armor && bySub.regen);
  return { rerollSurvival, fuseSurvival, bySub };
}

function mountMemoryLiveSession(mod, cur, overrides) {
  let rev = cur.rev, storedEnvelope = null;
  const gateway = {
    adapterKind: 'memory_cas',
    loadEnvelope: async () => (storedEnvelope ? { status: 'OK', envelope: storedEnvelope } : { status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (draft, expectedRev) => expectedRev !== rev
      ? { status: 'CONFLICT', currentRev: rev }
      : (storedEnvelope = { ...draft, rev: ++rev }, { status: 'COMMITTED', committedRev: rev }),
  };
  const live = new mod.CoreSim.V41LiveSession({ initialSession: { ...cur, ...overrides }, catalog: mod.CoreSim.FORMAL_CATALOG_V41, gateway });
  globalThis.PerpetualDuskV41.session = live;
  mod.CoreSim.registerActiveV41SessionForHostV4(live);
  return live;
}

async function testUiFilterAndSocketParity(mod, doc) {
  const { CoreSim, UiShell, JFmt, JProj } = mod;
  await UiShell.bootPerpetualDuskBrowserApp();
  doc.getElementById('inpV41HeroName').value = '生存宝珠验收官';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '1A';
  await doc.getElementById('btnV41CreateFreshHero').click();
  const base = globalThis.PerpetualDuskV41.session.getSession();
  const drops = collectDropsFromWavesAndRealm(mod, base);
  const reforged = collectReforgedSurvivalAndThreeSubStats(mod, base);
  const survivalSamples = [
    ['src_wave_surv', drops.waveSurvival], ['src_realm_surv', drops.realmSurvival], ['src_fuse_surv', reforged.fuseSurvival],
    ['sub_life_surv', reforged.bySub.life], ['sub_armor_surv', reforged.bySub.armor], ['sub_regen_surv', reforged.bySub.regen],
  ].map(([jewelUid, j]) => ({ ...j, jewelUid }));
  const resOnly = { ...drops.singleResOnly, jewelUid: 'src_res_only' };
  const armorItem = { ...CoreSim.createVendorBaseItemV41({ itemUid: 'm01_eq_armor', baseId: 'v41_base_26_body_armor_norm', itemLevel: 80, guaranteedOpenSockets: 2 }), rarity: 'rare' };
  const wandItem = { ...CoreSim.createVendorBaseItemV41({ itemUid: 'm01_eq_wand', baseId: 'v41_base_16_wand_norm', itemLevel: 80, guaranteedOpenSockets: 1 }), rarity: 'rare' };
  const walletJewels = [...survivalSamples, resOnly];
  const live = mountMemoryLiveSession(mod, base, {
    build: { ...base.build, level: 85 },
    equippedBySlot: { bodyArmor: armorItem, mainHand: wandItem },
    wallet: { ...base.wallet, gold: 5000, arcaneDust: 500, jewels: walletJewels },
  });

  const fltDef = { rarity: 'rare', statTag: 'defense', onlyLocked: false, keyword: '', sortMode: 'default', page: 0 };
  for (const sc of ['inv', 'ws']) {
    const pDef = JProj.projectJewelBoxCachedV49(sc, 'm01_s', walletJewels, fltDef);
    assert.equal(pDef.matchedJewels, survivalSamples.length);
    assert.equal(pDef.matchedUidSet.has('src_res_only'), false);
  }
  for (const [kw, uid] of [['生命恢复', 'sub_regen_surv'], ['血量', 'sub_life_surv'], ['护甲', 'sub_armor_surv']]) {
    assert.ok(JProj.projectJewelBoxCachedV49('inv', 'm01_s', walletJewels, { ...fltDef, keyword: kw }).matchedUidSet.has(uid));
  }

  UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowMaterialsTab').click();
  await doc.querySelector('[data-mat-subtab="jewels"]').click();
  const strip = doc.getElementById('jewelDrawerStrip');
  await strip.querySelector('[data-v48-jewel-rarity="rare"]').click();
  await strip.querySelector('[data-v48-jewel-stat="defense"]').click();
  assert.equal(strip.querySelector('[data-v49-jewel-match-readout]').textContent, `匹配 ${survivalSamples.length} 枚`);
  const resistExpected = walletJewels.filter((j) => JFmt.classifyJewelStatTagsV48(j).includes('resist')).length;
  await strip.querySelector('[data-v48-jewel-stat="resist"]').click();
  assert.equal(strip.querySelector('[data-v49-jewel-match-readout]').textContent, `匹配 ${resistExpected} 枚`);

  UiShell.switchMainTab('workshop');
  const tSel = doc.getElementById('selV41WsTargetItem');
  tSel.value = 'm01_eq_armor';
  await tSel.triggerAsync('change');
  const craftSel = doc.getElementById('selV41WsCraftId');
  craftSel.value = 'W05_JEWEL';
  await craftSel.triggerAsync('change');
  await doc.querySelector('[data-v48-ws-jewel-rarity="rare"]').click();
  await doc.querySelector('[data-v49-ws-jewel-stat="defense"]').click();
  const wsHtml = doc.getElementById('v41WsDynamicSubBench').innerHTML;
  assert.equal(wsHtml.includes('src_res_only'), false);
  assert.equal(wsHtml.includes('赫拉迪姆亮金宝珠'), true);
  await verifySocketAndUnsocketLoadoutDelta(live);
}

async function verifySocketAndUnsocketLoadoutDelta(live) {
  const snap0 = live.getCompiledLoadout();
  const threeToSocket = [
    ['m01_eq_armor', 'sub_life_surv'],
    ['m01_eq_armor', 'sub_armor_surv'],
    ['m01_eq_wand', 'sub_regen_surv'],
  ];
  let expLife = 0, expArmor = 0, expRegen = 0;
  for (const [itemUid, jewelUid] of threeToSocket) {
    const j = live.getSession().wallet.jewels.find((x) => x.jewelUid === jewelUid);
    expLife += j.payload.flatMaxLife ?? 0;
    expArmor += j.payload.flatArmor ?? 0;
    expRegen += j.payload.lifeRegenPerSec ?? 0;
    const res = await live.commitIntent({
      kind: 'socket_item_v41', expectedRev: live.getSession().rev, itemUid, insert: { kind: 'jewel', jewelUid },
    });
    assert.equal(res.ok, true);
  }
  const snapSocketed = live.getCompiledLoadout();
  assert.equal(snapSocketed.maxLife, snap0.maxLife + expLife, 'Socketed flatMaxLife must apply to compiled maxLife');
  assert.equal(snapSocketed.liveArmor, snap0.liveArmor + expArmor, 'Socketed flatArmor must apply to compiled liveArmor');
  assert.equal(snapSocketed.lifeRegenPerSec, Number((snap0.lifeRegenPerSec + expRegen).toFixed(2)), 'Socketed lifeRegenPerSec must apply in weapon host');

  for (const itemUid of ['m01_eq_armor', 'm01_eq_wand']) {
    const res = await live.commitIntent({ kind: 'unsocket_clean_v41', expectedRev: live.getSession().rev, itemUid, goldCost: 25 });
    assert.equal(res.ok, true);
  }
  const snapRestored = live.getCompiledLoadout();
  assert.equal(snapRestored.maxLife, snap0.maxLife);
  assert.equal(snapRestored.liveArmor, snap0.liveArmor);
  assert.equal(snapRestored.lifeRegenPerSec, snap0.lifeRegenPerSec);
}

async function testLegacyJewelColdReloadNoReroll(mod) {
  const { CoreSim, Storage } = mod;
  const legacyLocked = Object.freeze({
    jewelUid: 'legacy_v491_locked', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 42, locked: true,
    payload: Object.freeze({ globalIncByElement: [0.18, 0.18, 0.18, 0.18, 0.18, 0.18], hostReqReductionPct: 0.15 }),
  });
  const legacyUnlocked = Object.freeze({
    jewelUid: 'legacy_v491_unlocked', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 38,
    payload: Object.freeze({ clawBodyScale: 0.17, resistances: [0, 0, 14, 0, 0, 0] }),
  });
  const legacySocketed = Object.freeze({
    jewelUid: 'legacy_v491_in_helm', rarity: 'rare', label: '赫拉迪姆亮金宝珠', reqLevel: 36,
    payload: Object.freeze({ globalIasPct: 8, globalFcrPct: 8, deploySpeedPct: 8, commandPerm: 12 }),
  });
  const build = {
    level: 80, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 50, dex: 50, vit: 80, ene: 60 }, activeSlotReplacements: [],
  };
  const init = CoreSim.createFreshPioneerSessionV41({
    accountId: 'm01_compat', domain: 'normal', slotId: 'm01_legacy_slot', heroName: '旧档旅人', build, seed: 492999,
  });
  const helmWithLegacy = {
    ...CoreSim.createVendorBaseItemV41({ itemUid: 'm01_legacy_helm', baseId: 'v41_base_24_helm_heavy_norm', itemLevel: 70, guaranteedOpenSockets: 1 }),
    rarity: 'rare', sockets: [{ kind: 'jewel', jewel: legacySocketed }],
  };
  const idbHost = Storage.createSimulatedIdbHostV41();
  const idbAdapter = new Storage.IndexedDbV41StorageAdapter(idbHost.createBackend());
  const gateway = {
    adapterKind: idbAdapter.adapterKind,
    loadEnvelope: (a, d, s) => idbAdapter.loadSlot({ accountId: a, domain: d, slotId: s }),
    commitEnvelopeCas: (draft, expectedRev) => idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };
  const writer = new CoreSim.V41LiveSession({
    initialSession: { ...init, equippedBySlot: { helm: helmWithLegacy }, wallet: { ...init.wallet, gold: 2000, jewels: [legacyLocked, legacyUnlocked] } },
    catalog: CoreSim.FORMAL_CATALOG_V41, gateway,
  });
  assert.equal((await writer.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: 0, jewelUids: ['legacy_v491_locked'], locked: true })).ok, true);
  const rngSnap = JSON.stringify(writer.getSession().runtime.rng);

  const reader = new CoreSim.V41LiveSession({ initialSession: init, catalog: CoreSim.FORMAL_CATALOG_V41, gateway });
  assert.equal((await reader.reloadFromGateway()).ok, true);
  const sReload = reader.getSession();
  assert.equal(JSON.stringify(sReload.runtime.rng), rngSnap, 'Cold reload must not advance RNG');
  assert.deepEqual(sReload.wallet.jewels, [legacyLocked, legacyUnlocked], 'Legacy wallet jewels must reload without re-rolling');
  assert.deepEqual(sReload.equippedBySlot.helm.sockets[0].jewel, legacySocketed, 'Legacy socketed jewel must reload without re-rolling');
}

const { tmpDir, out } = buildFullDomBundle();
try {
  const doc = mountMiniDom(1280, 800);
  const mod = await import(pathToFileURL(out).href);
  testM00BaselineAndDropWeightInvariants(mod);
  testM01ProbabilitiesTiersAndConservatism(mod);
  await testUiFilterAndSocketParity(mod, doc);
  await testLegacyJewelColdReloadNoReroll(mod);
  mod.UiShell.stopAllGameClocksForLease?.();
  console.log('[V4.9.2 M00+M01 Gate GREEN] Baseline 0/10k & 7/21, 7th survival pool 10k stats, 3-band calibration, wave/realm/reforge drops, UI filtering, socket/unsocket parity & legacy reload verified.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
process.exit(0);
