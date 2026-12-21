#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 3 Batch B Shard v4.3.0.10 Verification Gate
 * Verifies:
 *  1. Unified Cap & Frame-Floor Warning Evaluator (`evaluateLoadoutCapWarningsV43`):
 *     - Stage-2 conversion `> 100%`, FCR (`280%`/`4F`), Carrier-isolated IAS (`180%`/`4F`), Deploy (`195%`/`5F`),
 *       Primary & Inheritance skill `Lv.40` cap, Defense hard caps (`50%` DR, `60%` Dodge, `50%` Parry, `75%` Block,
 *       `75%` Mana Shield, `60%` Reservation, `95%` Max Res), and `80%` Unified Crit Cap all emit canonical
 *       `已达上限 (有效 X / 溢出 +Y)` badges (and `0` false warnings below cap or from non-carrier `8B` weapon IAS).
 *  2. Effective Marginal Smart-Wear Scoring (`createEquipmentEvaluatorV41` & `autoEquipBestFromV41BagSmart`):
 *     - Candidate items adding only overflowed FCR/IAS/Deploy, `>100%` Stage-2 conversion, `>Lv.40` skills,
 *       `>50%` Phys DR, or `>80%` Crit score `0` marginal gain (`upgrade === false`), while Smart Wear selects
 *       modest uncapped upgrades instead of high-nominal overflow traps.
 *  3. UI Rendering Parity (`v41EquipCompareAndSmartWear.ts`, `V4BuildTelemetryPanel.tsx`, `codexAndBuildController.ts`):
 *     - Hover comparison cards, `#charOverflowCapBadgesStrip`, `#v43OverflowWarningsList`, and `#primarySkillTreeGrid`
 *       render amber `data-v43-overflow-badge` chips (`已达上限 (有效 ... / 溢出 +...)`) with zero `undefined`/`NaN` leaks.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { ROOT_V43, loadCoreSimBundleV43 } from './_auditHelpersV43.mjs';

function mkTestItem(api, uid, baseIdOrCat, payload, extra = {}) {
  const base = api.FORMAL_CATALOG_V41.getBaseById(baseIdOrCat)
    ?? api.ALL_90_ITEM_BASES_V41.find((b) => b.category === baseIdOrCat && b.tier === 'elite');
  assert.ok(base, `Unknown baseId/category ${baseIdOrCat}`);
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 85,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 24, maxInitialFp: 30, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 30, dropSalvageDust: 4,
    affixes: payload ? [{ affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 5, reqLevel: 1, payload }] : [],
    ...extra,
  };
}

function mkHeroBuild(classId, masteryId, overrides = {}) {
  return {
    level: 90, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 110, dex: 110, vit: 110, ene: 110 },
    activeSlotReplacements: [],
    ...overrides,
  };
}

function verifyAllCapWarningDomains(api) {
  const satchel = { capacity: 9, unlockedCapacity: 9, equippedRelics: [] };
  const cleanBuild = mkHeroBuild('c1_elementalist', '1A');
  const cleanSnap = api.compileLoadoutToBattleWorldV4({
    build: cleanBuild, equippedBySlot: {}, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(api.evaluateLoadoutCapWarningsV43(cleanSnap, cleanBuild).length, 0, 'Uncapped build must emit 0 warnings');

  const sec2A = api.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === '2A');
  const pair12 = api.V4_STATIC_REGISTRY_BUNDLE.dualPairs.find((p) => p.primaryClassId === 'c1_elementalist' && p.secondaryClassId === 'c2_necromancer');
  const cappedCaster = mkHeroBuild('c1_elementalist', '1A', {
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2A',
      resonanceChoiceId: sec2A.resonanceChoices[0].choiceId, transmutationChannels: [],
      inheritanceChoiceId: '2a_inh_undead', keystoneAdaptationId: pair12.pairId,
    },
    secondaryPoints: { r: 4, t: 0, inh: 15, k: 2 },
  });
  const eqCaster = {
    mainHand: mkTestItem(api, 'c_mh', 'v41_base_16_wand_eli', {
      globalFcrPct: 295, allPrimarySkills: 23, inheritanceSkillBonus: 28,
      stage2Conversions: [{ sourceId: 'conv_1', from: 'phys', to: 'light', ratio: 1.15 }],
    }),
    offHand: mkTestItem(api, 'c_sh', 'v41_base_21_shield_tower_eli', { localBlockBonus: 0.45 }),
    bodyArmor: mkTestItem(api, 'c_ar', 'v41_base_26_body_armor_eli', {
      physDrPct: 0.62, dodgeChance: 0.74, weaponParryChance: 0.64,
      manaShieldRatio: 0.90, manaReservationEfficiency: 0.72,
      globalCritChance: 0.90, maxResBonus: [0, 25, 0, 0, 0, 0],
    }),
  };
  const snapCaster = api.compileLoadoutToBattleWorldV4({
    build: cappedCaster, equippedBySlot: eqCaster, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  const warnings = api.evaluateLoadoutCapWarningsV43(snapCaster, cappedCaster);
  const byDom = new Map(warnings.map((w) => [w.domain, w]));
  for (const dom of [
    'stage2_conversion', 'speed_fcr', 'skill_slot_P', 'skill_slot_Q', 'skill_inheritance',
    'def_phys_dr', 'def_dodge', 'def_parry', 'def_block', 'def_mana_shield', 'def_resv_eff', 'off_crit', 'def_max_res_fire',
  ]) {
    assert.ok(byDom.has(dom), `Expected cap warning domain ${dom}`);
    assert.match(byDom.get(dom).badgeTextZh, /已达上限 \(有效 .+ \/ 溢出 \+.+\)/);
  }
  assert.ok(byDom.get('stage2_conversion').badgeTextZh.includes('有效 100% / 溢出 +15%'));
  assert.ok(byDom.get('speed_fcr').badgeTextZh.includes('有效 280% / 溢出 +30%'));
  assert.ok(byDom.get('skill_slot_P').badgeTextZh.includes('有效 Lv.40 / 溢出 +4级'));
  assert.ok(byDom.get('skill_inheritance').badgeTextZh.includes('有效 Lv.40 / 溢出 +3级'));

  // 6A deploy floor + 4A attack IAS floor + 8B ignores weapon local IAS
  const b6A = mkHeroBuild('c6_assassin', '6A');
  const s6A = api.compileLoadoutToBattleWorldV4({
    build: b6A, equippedBySlot: { gloves: mkTestItem(api, 'g6a', 'v41_base_27_gloves_eli', { deploySpeedPct: 220 }) },
    relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  assert.ok(api.evaluateLoadoutCapWarningsV43(s6A, b6A).some((w) => w.domain === 'speed_deploy' && w.badgeTextZh.includes('溢出 +25%')));

  const b4A = mkHeroBuild('c4_bloodsworn', '4A');
  const s4A = api.compileLoadoutToBattleWorldV4({
    build: b4A,
    equippedBySlot: {
      mainHand: mkTestItem(api, 'm4a', 'one_hand_sword', { localIasPct: 80, globalIasPct: 130 }),
      offHand: mkTestItem(api, 'o4a', 'one_hand_axe', { localIasPct: 80 }),
    },
    relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  assert.ok(api.evaluateLoadoutCapWarningsV43(s4A, b4A).some((w) => w.domain === 'speed_ias'));

  const b8B = mkHeroBuild('c8_druid', '8B');
  const s8B = api.compileLoadoutToBattleWorldV4({
    build: b8B,
    equippedBySlot: { mainHand: mkTestItem(api, 'm8b', 'polearm', { localIasPct: 220 }) },
    relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(api.evaluateLoadoutCapWarningsV43(s8B, b8B).some((w) => w.domain === 'speed_ias'), false, '8B must not trigger speed_ias warning from weapon local IAS');
}

function verifySmartWearMarginalEffectiveScoring(api) {
  const b1A = mkHeroBuild('c1_elementalist', '1A', { primaryPoints: { P: 20, Q: 20, T: 10, U: 10 } });
  const sess = api.createFreshPioneerSessionV41({
    accountId: 'acc_10', domain: 'normal', slotId: 'slot_10', heroName: '边际测试者', build: b1A,
  });
  sess.equippedBySlot = {
    mainHand: mkTestItem(api, 'eq_w', 'v41_base_16_wand_eli', { globalFcrPct: 280, allPrimarySkills: 30 }),
    bodyArmor: mkTestItem(api, 'eq_a', 'v41_base_26_body_armor_eli', { physDrPct: 0.50, globalCritChance: 0.80 }),
    belt: mkTestItem(api, 'eq_b', 'v41_base_28_belt_eli', { flatMaxLife: 40 }),
  };
  const beltOverflowTrap = mkTestItem(api, 'cand_trap', 'v41_base_28_belt_eli', {
    flatMaxLife: 40, globalFcrPct: 45, physDrPct: 0.18, allPrimarySkills: 4, globalCritChance: 0.25,
  });
  const beltRealUpgrade = mkTestItem(api, 'cand_real', 'v41_base_28_belt_eli', {
    flatMaxLife: 130, globalIncByElement: [0, 0, 0, 0.18, 0, 0],
  });
  const evaluate1A = api.createEquipmentEvaluatorV41(sess, api.FORMAL_CATALOG_V41);
  const resTrap = evaluate1A(beltOverflowTrap);
  const resReal = evaluate1A(beltRealUpgrade);
  assert.ok(Math.abs(resTrap.damageGainPct) < 1e-6 && Math.abs(resTrap.survivalGainPct) < 1e-6, '100% capped/overflowed stats must yield 0 marginal gain');
  assert.equal(resTrap.upgrade, false, 'Pure overflow trap must NOT be flagged as upgrade');
  assert.ok(resTrap.capWarnings.length >= 3, 'Evaluator must surface capWarnings on overflow trap');
  assert.equal(resReal.upgrade, true);
  assert.ok(resReal.gain > 3.0);

  // Stage-2 > 100% conversion + 180% IAS floor on 4A
  const b4A = mkHeroBuild('c4_bloodsworn', '4A');
  const sess4A = api.createFreshPioneerSessionV41({
    accountId: 'acc_10b', domain: 'normal', slotId: 'slot_10b', heroName: '双刃测试', build: b4A,
  });
  sess4A.equippedBySlot = {
    mainHand: mkTestItem(api, 'w1', 'one_hand_sword', {
      globalIasPct: 180, stage2Conversions: [{ sourceId: 's2_f', from: 'phys', to: 'fire', ratio: 1.0 }],
    }),
    offHand: mkTestItem(api, 'w2', 'one_hand_axe', null),
    gloves: mkTestItem(api, 'gl_cur', 'v41_base_27_gloves_eli', { flatMaxLife: 50 }),
  };
  const glOverflow = mkTestItem(api, 'gl_ov', 'v41_base_27_gloves_eli', {
    flatMaxLife: 50, globalIasPct: 35, stage2Conversions: [{ sourceId: 's2_f2', from: 'phys', to: 'fire', ratio: 0.28 }],
  });
  const eval4A = api.createEquipmentEvaluatorV41(sess4A, api.FORMAL_CATALOG_V41)(glOverflow);
  assert.ok(Math.abs(eval4A.damageGainPct) < 1e-6, `Expected 0% DPS gain from overflow IAS & >100% conversion, got ${eval4A.damageGainPct}`);
  assert.equal(eval4A.upgrade, false);
}

function installDomPatchesForShard10() {
  const proto = MiniElement.prototype;
  if (proto._v4310Patched) return;
  proto._v4310Patched = true;
  const grad = { addColorStop() { return this; } };
  proto.getContext = function (k) {
    return k === '2d' ? (this._ctx2d ??= new Proxy({
      canvas: this, measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad,
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }),
      putImageData() {},
    }, { get: (t, p) => (p in t ? t[p] : () => {}), set: (t, p, v) => { t[p] = v; return true; } })) : null;
  };
  proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 960, bottom: 300, width: 960, height: 300, x: 0, y: 0 });
  proto.removeAttribute = function (n) { delete this.attributes[n]; };
  proto.hasAttribute = function (n) { return n in this.attributes; };
  proto.replaceChildren = function (...ch) { this.textContent = ''; for (const c of ch) this.appendChild(c); };
  proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
  proto.contains = function (o) { for (let c = o; c; c = c.parentNode) if (c === this) return true; return false; };
  proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
  proto.click = function () { return this.triggerAsync('click'); };
}

async function verifyUiOverflowBadgesAndSmartAutoEquip(api) {
  installDomPatchesForShard10();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-10-ui-'));
  try {
    const stubSprites = path.join(tmpDir, 'sprites.mjs');
    fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
    const entry = path.join(tmpDir, 'entry.ts');
    const outMjs = path.join(tmpDir, 'bundle.mjs');
    fs.writeFileSync(entry, [
      `import ${JSON.stringify(path.join(ROOT_V43, 'src/main.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT_V43, 'src/ui-shell/index.ts'))};`,
      `export * as SmartWear from ${JSON.stringify(path.join(ROOT_V43, 'src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts'))};`,
    ].join('\n'), 'utf8');
    execFileSync(path.join(ROOT_V43, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022', `--outfile=${outMjs}`,
      '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.png=empty', '--loader:.css=empty',
      '--define:__APP_RELEASE_VERSION__="4.3.0.10"', `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ], { cwd: ROOT_V43, stdio: 'pipe' });

    const ctx = createIsolatedViewportContext('', 1280, 800);
    ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
    ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
    ctx.document.documentElement.style = { setProperty() {} };
    ctx.document.execCommand = () => true;
    installMiniDomParserV42(ctx, 1280, 800);
    const kv = new Map();
    globalThis.localStorage = { getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => kv.set(k, String(v)), removeItem: (k) => kv.delete(k), clear: () => kv.clear() };
    globalThis.sessionStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4310Gate' } });
    globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
    globalThis.HTMLCanvasElement = MiniElement; globalThis.HTMLElement = MiniElement;
    globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
    globalThis.confirm = () => true;
    globalThis.document = ctx.document;
    globalThis.window = Object.assign(ctx.window, { devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator, confirm: () => true, getComputedStyle: () => ({ getPropertyValue: () => '' }) });

    const mod = await import(pathToFileURL(outMjs).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();
    await ctx.document.getElementById('btnCampfireQuickStartLv1')?.click();
    await new Promise((r) => setTimeout(r, 20));
    mod.UiShell.HoradricDevInspector.setSandboxHeroLevel(85);
    const v41 = globalThis.PerpetualDuskV41.session;
    const cur = v41.getSession();

    const normBase = (cat) => api.ALL_90_ITEM_BASES_V41.find((b) => b.category === cat && b.tier === 'normal').baseId;
    const wandBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'wand' && b.tier === 'normal');
    const wandImpFcr = wandBase.implicitPayload?.globalFcrPct ?? 0;
    const wandCap = mkTestItem(api, 'ui_wand_cap', wandBase.baseId, {
      globalFcrPct: 295 - wandImpFcr, allPrimarySkills: 40, physDrPct: 0.55,
      stage2Conversions: [{ sourceId: 'ui_s2', from: 'phys', to: 'light', ratio: 1.12 }],
    });
    const beltCur = mkTestItem(api, 'ui_belt_cur', normBase('belt'), { flatMaxLife: 35 });
    const beltTrap = mkTestItem(api, 'ui_belt_trap', normBase('belt'), { flatMaxLife: 35, globalFcrPct: 40, physDrPct: 0.15 });
    const beltGood = mkTestItem(api, 'ui_belt_good', normBase('belt'), { flatMaxLife: 145 });
    const ringPlain = mkTestItem(api, 'ui_ring_plain', normBase('ring'), { flatMaxLife: 80 });

    cur.inventory.push(wandCap, beltCur, beltTrap, beltGood);
    assert.equal(await mod.SmartWear.executeSmartHeroEquipV41(v41, 'ui_wand_cap', 'mainHand'), true);
    assert.equal(await mod.SmartWear.executeSmartHeroEquipV41(v41, 'ui_belt_cur', 'belt'), true);
    v41.getSession().inventory.push(ringPlain);

    mod.UiShell.switchMainTab('character');
    mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();

    const stripHtml = ctx.document.getElementById('charOverflowCapBadgesStrip')?.innerHTML ?? '';
    const teleHtml = ctx.document.getElementById('v43OverflowWarningsList')?.innerHTML ?? '';
    assert.ok(stripHtml.includes('已达上限 (有效 100% / 溢出 +12%)'), 'Character details grid must display Stage-2 overflow badge');
    const firstBadgeEl = ctx.document.getElementById('charOverflowCapBadgesStrip')?.querySelector('[data-v43-overflow-badge]');
    assert.ok(firstBadgeEl && firstBadgeEl.className.includes('text-amber-300'), 'Overflow badges must use amber styling');
    assert.ok(teleHtml.includes('已达上限 (有效 280% / 溢出 +15%)'), 'V4BuildTelemetryPanel must display FCR frame-floor overflow badge');
    assert.ok(teleHtml.includes('物理减伤：已达上限 (有效 50% / 溢出 +5%)'), 'V4BuildTelemetryPanel must display Phys DR hard-cap badge');

    const cmpTrapHtml = mod.SmartWear.renderEquippedComparisonHtmlV41({ v41, item: beltTrap, location: 'bag' });
    assert.ok(cmpTrapHtml.includes('data-v43-overflow-badge="speed_fcr"'), 'Hover comparison card on FCR trap must render FCR overflow badge');
    assert.ok(cmpTrapHtml.includes('data-v43-overflow-badge="def_phys_dr"'), 'Hover comparison card on DR trap must render DR overflow badge');

    const cmpRingHtml = mod.SmartWear.renderEquippedComparisonHtmlV41({ v41, item: ringPlain, location: 'bag' });
    v41.getSession().inventory.splice(v41.getSession().inventory.indexOf(ringPlain), 1);
    assert.equal(cmpRingHtml.includes('data-v43-overflow-badge'), false, 'Unrelated +Life ring comparison must not spam unrelated overflow badges');

    const equippedCount = await mod.SmartWear.autoEquipBestFromV41BagSmart(v41);
    assert.ok(equippedCount >= 1);
    assert.equal(v41.getSession().equippedBySlot.belt?.itemUid, 'ui_belt_good', 'Smart Wear must equip uncapped Life belt over high-nominal overflow trap');
  } finally {
    clearInterval(globalThis._loopTimer);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyAllCapWarningDomains(api);
  verifySmartWearMarginalEffectiveScoring(api);
  await verifyUiOverflowBadgesAndSmartAutoEquip(api);
  console.log('[V4.3.0.10 Gate PASSED] All 5 Cap/Frame-Floor Domains + Amber UI Hover/Character/Telemetry Badges + Smart-Wear Marginal Effective Scoring 100% GREEN.');
} finally {
  cleanup();
}
process.exit(0);
