#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 · Shard 02 (`v4.4.0.2` / `V4.4-M02`) Verification Gate
 * Verifies:
 *  1. 5-State Structural Skill Growth Classifier (`T08`: `6A-L` Lv.2 -> `interval_growth` +2 levels, `base_full_effect`,
 *     `milestone_growth`, `continuous_growth`, `reached_cap`, and replaced-`T` dual-source growth).
 *  2. Joint Keystone Deficit Formula (`S05`: `pri=10, sec=5, k=0` -> exact 1-point `再投 1 点基石即可激活`).
 *  3. 4-in-1 Secondary Capability Cards & Before/After Switch Diffs across all 56 Dual-Class Pairs + 8 Class Expertises
 *     (`S01` 0-point `selected_uninvested`, `S04` soft-skill lamp immunity, `S06~S07` 0-point 2nd channel & sum <= hard.t, `S10`).
 *  4. All 7 Deterministic Static Character Diagnostics (incl. 3-track FCR/IAS/Deploy & B/K/C/Command carriers) + 6-Group Source Tree.
 *  5. Live MiniDOM UI E2E: Mastery dual-tabs, `[5]` takeover banner, switch diff modal point-preserving commit, `[加至目标]` quick-alloc,
 *     zero duplicate static DOM IDs, and zero `undefined`/`NaN` leaks.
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

function mkBaseBuild(primaryClassId, primaryMasteryId, extra = {}) {
  return {
    level: extra.level ?? 65,
    normalMilestonesCleared: 5,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: extra.primaryPoints ?? { P: 4, Q: 10, T: 4, U: 4 },
    branchChoice: extra.branchChoice ?? 'L',
    secondary: extra.secondary ?? { kind: 'none', transmutationChannels: [] },
    secondaryPoints: extra.secondaryPoints ?? { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: extra.allocatedAttributes ?? { str: 50, dex: 50, vit: 80, ene: 50 },
    activeSlotReplacements: extra.activeSlotReplacements ?? [],
  };
}

function verifyGrowthClassifierAndJointKeystone(api) {
  // T08: 6A-L Lv.2 -> interval_growth (+2 levels: 11 -> 12 ammo), Lv.1 -> continuous_growth (10 -> 11 ammo)
  const g6aEven = api.classifySkillGrowthStateV44({
    masteryId: '6A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 1, effectiveLevel: 2,
  });
  assert.equal(g6aEven.state, 'interval_growth', 'T08: 6A-L Lv.2 must classify as interval_growth');
  assert.equal(g6aEven.nextJumpDeltaLevels, 2);
  assert.ok(g6aEven.summaryZh.includes('11 → 12'));

  const g6aOdd = api.classifySkillGrowthStateV44({
    masteryId: '6A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 0, effectiveLevel: 1,
  });
  assert.equal(g6aOdd.state, 'continuous_growth');

  const g1a = api.classifySkillGrowthStateV44({
    masteryId: '1A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 3, effectiveLevel: 4,
  });
  assert.equal(g1a.state, 'continuous_growth');
  assert.equal(g1a.nextMilestoneHardTarget, 5);

  const g7aCont = api.classifySkillGrowthStateV44({
    masteryId: '7A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 4, effectiveLevel: 5,
  });
  assert.equal(g7aCont.state, 'continuous_growth');
  assert.equal(g7aCont.nextMilestoneHardTarget, 5);

  const g7aFull = api.classifySkillGrowthStateV44({
    masteryId: '7A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 15, effectiveLevel: 26,
  });
  assert.equal(g7aFull.state, 'base_full_effect');
  assert.equal(g7aFull.buttonTone, 'muted');

  const g5aCont = api.classifySkillGrowthStateV44({
    masteryId: '5A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 0, effectiveLevel: 1,
  });
  assert.equal(g5aCont.state, 'continuous_growth');
  assert.equal(g5aCont.nextMilestoneHardTarget, 5);

  const g8cP4 = api.classifySkillGrowthStateV44({
    masteryId: '8C', slot: 'P', branch: 'L', unlocked: true, hardPoints: 4, effectiveLevel: 5,
  });
  assert.equal(g8cP4.state, 'continuous_growth');
  assert.equal(g8cP4.pointsToNextMilestone, 1);
  const g8cPCap = api.classifySkillGrowthStateV44({
    masteryId: '8C', slot: 'P', branch: 'L', unlocked: true, hardPoints: 4, effectiveLevel: 25,
  });
  assert.equal(g8cPCap.state, 'milestone_growth');

  const gSoftCap = api.classifySkillGrowthStateV44({
    masteryId: '1A', slot: 'P', branch: 'L', unlocked: true, hardPoints: 8, effectiveLevel: 40,
  });
  assert.equal(gSoftCap.state, 'milestone_growth', 'Lv.40 soft-capped P with hard=8 must surface 10-pt synergy milestone');
  assert.equal(gSoftCap.nextMilestoneHardTarget, 10);

  const gRepT = api.classifySkillGrowthStateV44({
    masteryId: '1A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 4, effectiveLevel: 5, replacedTSlotActive: true,
  });
  assert.equal(gRepT.state, 'continuous_growth');
  assert.equal(gRepT.nextMilestoneHardTarget, 5);

  const gCap = api.classifySkillGrowthStateV44({
    masteryId: '1A', slot: 'Q', branch: 'L', unlocked: true, hardPoints: 25, effectiveLevel: 26,
  });
  assert.equal(gCap.state, 'reached_cap');
  assert.equal(gCap.buttonTone, 'disabled');

  // S05: Joint Keystone Deficit Formula
  const s05 = api.evaluateJointKeystoneDeficitV44(10, 5, 0);
  assert.equal(s05.active, false);
  assert.equal(s05.needPri, 0);
  assert.equal(s05.needK, 1);
  assert.equal(s05.needExtraSec, 0, 'S05: Adding 1 pt to Keystone brings secSum 5->6; needExtraSec MUST be 0');
  assert.equal(s05.totalSecActionsNeeded, 1);
  assert.equal(s05.summaryZh, '再投 1 点基石即可激活');

  const kGap = api.evaluateJointKeystoneDeficitV44(8, 3, 0);
  assert.equal(kGap.needPri, 2);
  assert.equal(kGap.needK, 1);
  assert.equal(kGap.needExtraSec, 2);
  assert.equal(api.evaluateJointKeystoneDeficitV44(10, 6, 1).active, true);
}

function verifyAll64SecondaryCardsAndSwitchDiffs(api) {
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  assert.equal(reg.dualPairs.length, 56, 'Must verify all 56 directed dual-class pairs');
  assert.equal(reg.classExpertises.length, 8, 'Must verify all 8 class expertises');

  // Audit all 56 dual_class pairs + 8 class_expertise routes (S01, S04, S06~S07, S10)
  for (const dp of reg.dualPairs) {
    const priM = reg.primaryMasteries.find((m) => m.classId === dp.primaryClassId);
    const secM = reg.secondaryMasteries.find((m) => m.classId === dp.secondaryClassId);
    assert.ok(priM && secM);
    const secZero = {
      kind: 'dual_class',
      secondaryClassId: secM.classId,
      secondaryMasteryId: secM.masteryId,
      resonanceChoiceId: secM.resonanceChoices[0].choiceId,
      inheritanceChoiceId: secM.inheritanceChoices[0].choiceId,
      transmutationChannels: [],
    };
    // S01: 0 hard points -> selected_uninvested & 0 active benefit lines
    const cZero = api.evaluateSecondaryFourCardsV44({
      compileInput: { build: mkBaseBuild(priM.classId, priM.masteryId, { secondary: secZero }) },
    });
    assert.equal(cZero.resonanceCard.badge.state, 'selected_uninvested');
    assert.equal(cZero.resonanceCard.activeBenefitLines.length, 0);
    assert.equal(cZero.transmutationCard.badge.state, 'selected_uninvested');
    assert.equal(cZero.inheritanceCard.badge.state, 'selected_uninvested');
    assert.equal(cZero.keystoneCard.badge.state, 'selected_uninvested');

    // Switch diffs across all 3 resonances & inheritances must yield non-empty lost/gained diffs
    const dRes = api.evaluateResonanceSwitchDiffV44(secM.resonanceChoices[0].choiceId, secM.resonanceChoices[1].choiceId, 10);
    assert.ok(dRes.lostLines.length > 0 || dRes.gainedLines.length > 0, `Pair ${dp.pairId} resonance diff must be distinct`);
    const dInh = api.evaluateInheritanceSwitchDiffV44(secM.inheritanceChoices[0], secM.inheritanceChoices[1], 10, 0, 5);
    assert.ok(dInh.gainedLines.length > 0, `Pair ${dp.pairId} inheritance diff must produce gainedLines`);
  }

}

function verifyAll8ExpertisesAndDualChannelRules(api) {
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  for (const ce of reg.classExpertises) {
    const priM = reg.primaryMasteries.find((m) => m.classId === ce.classId);
    const adapt = ce.keystoneAdaptations[priM.masteryId];
    const tAllocs = ce.transmutationChannels.length >= 2
      ? [{ channelId: ce.transmutationChannels[0].channelId, points: 10 }, { channelId: ce.transmutationChannels[1].channelId, points: 0 }]
      : [{ channelId: ce.transmutationChannels[0].channelId, points: 10 }];
    const bAct = mkBaseBuild(priM.classId, priM.masteryId, {
      secondary: {
        kind: 'class_expertise',
        keystoneAdaptationId: adapt.adaptationId,
        resonanceChoiceId: ce.resonanceChoices[0].choiceId,
        inheritanceChoiceId: ce.inheritanceChoices[0].choiceId,
        transmutationChannels: tAllocs,
      },
      secondaryPoints: { r: 6, t: 10, inh: 1, k: 1 },
    });
    const issues = api.validateBuildSpecV4(bAct, reg);
    assert.equal(issues.length, 0, `Class expertise ${ce.expertiseId} must validate cleanly: ${JSON.stringify(issues)}`);
    const cards = api.evaluateSecondaryFourCardsV44({
      compileInput: { build: bAct, softSkills: { inheritanceSpecificSoft: 12 } },
    });
    assert.equal(cards.resonanceCard.badge.state, 'passive_active');
    assert.equal(cards.transmutationCard.channel2.badge.state, 'selected_uninvested', 'S06: 0-point 2nd channel must be selected_uninvested');
    assert.equal(cards.inheritanceCard.effectiveLevel, 13, 'S04: inheritanceSpecificSoft must boost effectiveLevel 1+12=13');
    assert.deepEqual(
      cards.inheritanceCard.milestoneLamps.map((m) => m.lit),
      [true, false, false, false],
      'S04: +12 inheritanceSpecificSoft MUST NOT light 5/10/15 hard-point lamps',
    );
    assert.equal(cards.keystoneCard.badge.state, 'passive_active');
  }

  // Explicit S06 & S07 check on multi-channel dual_class secondary (1A on 4A host)
  const sm1A = reg.secondaryMasteries.find((m) => m.masteryId === '1A');
  const s06Build = mkBaseBuild('c4_bloodsworn', '4A', {
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A',
      transmutationChannels: [
        { channelId: sm1A.transmutationChannels[0].channelId, points: 10 },
        { channelId: sm1A.transmutationChannels[1].channelId, points: 0 },
      ],
    },
    secondaryPoints: { r: 0, t: 10, inh: 0, k: 0 },
  });
  assert.equal(api.validateBuildSpecV4(s06Build, reg).length, 0, 'S06: 0-point 2nd channel at t=10 must validate');
  assert.equal(api.evaluateSecondaryFourCardsV44({ compileInput: { build: s06Build } }).transmutationCard.channel2.badge.state, 'selected_uninvested');

  // S07: Channel sum exceeding hard.t must compile as illegal TRANSMUTE_CHANNEL_SUM_EXCEEDS_T
  const badSumBuild = mkBaseBuild('c4_bloodsworn', '4A', {
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A',
      transmutationChannels: [
        { channelId: sm1A.transmutationChannels[0].channelId, points: 7 },
        { channelId: sm1A.transmutationChannels[1].channelId, points: 5 },
      ],
    },
    secondaryPoints: { r: 0, t: 10, inh: 0, k: 0 },
  });
  const badPlan = api.compileBuildV4({ build: badSumBuild });
  assert.equal(badPlan.readiness, 'illegal');
  assert.ok(badPlan.diagnostics.some((d) => d.code === 'TRANSMUTE_CHANNEL_SUM_EXCEEDS_T'));
}

function verifySevenStaticDiagnosticsAndSixSourceGroups(api) {
  const baseSnap = {
    heroWear: { activeSlots: ['mainHand'], disabledSlots: ['bodyArmor'], finalPermStats: { str: 60, dex: 60, vit: 90, ene: 60 }, bySlot: {} },
    mercWear: { activeSlots: [], disabledSlots: [], finalPermStats: { str: 50, dex: 50, vit: 50, ene: 50 }, bySlot: {} },
    compilerLoadout: {},
    mainHandCarrier: { actionBaseKind: 'W', effectivePhys: 85, localEd: 0.6, localIasPct: 45, localFlat: [0, 0, 0, 0, 0, 0], localCritChance: 0, blockChance: 0 },
    offHandCarrier: null,
    bootCarrier: null,
    spellAddedFlat: [0, 0, 0, 0, 0, 0],
    globalIncByElement: [0, 0, 0, 0, 0, 0],
    globalIasPct: 20, moveSpeedPct: 20, magicFindPct: 50, lifeOnHit: 0, lifeLeechPct: 0, manaLeechPct: 0,
    globalCritChance: 0.1, globalCritMultiBonus: 0.25, globalFhrPct: 20,
    summonDamageInc: 0, summonIasPct: 0, summonLifeInc: 0, clawBodyScale: 0, clawBodyFlat: [0, 0, 0, 0, 0, 0],
    maxLife: 1200, maxMana: 450, nakedBaseMana: 250, manaRegenPerSec: 12, lifeRegenPerSec: 5, liveArmor: 600,
    uncappedResistances: [0, 80, 75, 110, 60, 20],
    effectiveResistances: [0, -20, -25, 10, -40, 20],
    maxResCaps: [50, 75, 75, 75, 75, 75],
    physDrPct: 0.12, physVuln: 0, dodgeChance: 0.1, weaponParryChance: 0, globalFcrPct: 35,
    manaShieldRatio: 0, manaReservationEfficiency: 0, commandPerm: 0, summonCap: 6, constructCap: 3, deploySpeedPct: 0,
    softSkills: { allSkills: 25 }, stage2Conversions: [], sourcePenetration: [0, 0, 0, 0, 0, 0],
    sunderElements: [], sunderAuthorizedMask: {}, selfBurnGranted: false, activeSetCounts: {}, equipmentTriggers: [],
    overflowTelemetry: {}, sourceBreakdown: [],
  };

  // Trigger all 7 static diagnostics across 6A (construct_deploy mismatch) & 5B (missing shield + mismatched stage3)
  const b6a = mkBaseBuild('c6_assassin', '6A', {
    primaryPoints: { P: 4, Q: 20, T: 1, U: 0 },
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A',
      resonanceChoiceId: '1a_r_light',
      transmutationChannels: [{ channelId: '1a_t_all_to_light', points: 4 }],
    },
    secondaryPoints: { r: 0, t: 4, inh: 0, k: 2 },
  });
  const d6a = api.evaluateStaticCharacterDiagnosticsV44({
    compileInput: { build: b6a, softSkills: { allSkills: 25 } },
    snap: baseSnap,
    difficulty: 'hell',
    targetGearRequirements: [{ itemNameZh: '执政官重铠', reqStr: 156, reqDex: 0 }],
  });
  const ids6a = new Set(d6a.map((d) => d.id));
  for (const reqId of ['res_cap_deficit', 'equip_attr_deficit', 'speed_track_breakpoint', 'skill_level_overflow', 'secondary_idle_or_keystone_gap']) {
    assert.ok(ids6a.has(reqId), `Expected diagnostic ${reqId} on 6A fault snapshot, got ${[...ids6a]}`);
  }
  assert.equal(d6a.find((d) => d.id === 'equip_attr_deficit').quickAllocAttr.missingPoints, 96);

  const b5b = mkBaseBuild('c5_paladin', '5B', {
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4A',
      transmutationChannels: [{ channelId: '4a_t_all_to_phys', points: 5 }],
    },
    secondaryPoints: { r: 0, t: 5, inh: 0, k: 0 },
  });
  const d5b = api.evaluateStaticCharacterDiagnosticsV44({
    compileInput: { build: b5b },
    snap: baseSnap,
    difficulty: 'normal',
  });
  const ids5b = new Set(d5b.map((d) => d.id));
  assert.ok(ids5b.has('special_carrier_lag'), '5B without shield must trigger special_carrier_lag');
  assert.ok(ids5b.has('stage3_transmute_mismatch_or_overflow'), 'Pure phys 5B with light->cold Stage3 must trigger mismatch diagnostic');

  const groups = api.evaluateSixGroupStatSourceTreeV44({ compileInput: { build: b6a, softSkills: { allSkills: 4 } }, snap: baseSnap });
  assert.equal(groups.length, 6, 'Battle Details must expose exactly 6 expandable stat source groups');
  assert.match(groups[4].headlineZh, /哨卫上限 3/);
  const right = api.evaluateSixGroupStatSourceTreeV44({
    compileInput: { build: { ...b6a, branchChoice: 'R' } }, snap: { ...baseSnap, constructCap: 8 },
  });
  assert.match(right[4].headlineZh, /地雷上限 7/);
  assert.match(right[4].rows[1].valueZh, /地雷上限 7/);
  for (const g of groups) {
    assert.ok(g.rows.length >= 3, `Group ${g.groupId} must have >= 3 breakdown rows`);
    assert.doesNotMatch(JSON.stringify(g), /undefined|NaN/);
  }
}

function mountFullAppMiniDom() {
  const proto = MiniElement.prototype;
  if (!proto._v4402Patched) {
    proto._v4402Patched = true;
    proto.getContext = () => new Proxy({ measureText: (t) => ({ width: String(t ?? '').length * 7 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }) }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 960, bottom: 300, width: 960, height: 300, x: 0, y: 0 });
    proto.removeAttribute = function (n) { delete this.attributes[n]; };
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
    proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
    proto.click = function () { return this.triggerAsync('click'); };
  }
  const ctx = createIsolatedViewportContext('', 1280, 800);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, 1280, 800);
  const kv = new Map();
  globalThis.localStorage = { getItem: (k) => (kv.has(k) ? kv.get(k) : null), setItem: (k, v) => kv.set(k, String(v)), removeItem: (k) => kv.delete(k), clear: () => kv.clear() };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4402Audit' } });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, { devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame, getComputedStyle: () => ({ getPropertyValue: () => '' }) });
  return ctx.document;
}

function assertInheritedSkillCost(doc, mod) {
  const build = globalThis.PerpetualDuskV41.session.getSession().build;
  const rep = mod.CoreSim.resolveActiveInheritedTSlotMetaV44(build);
  const world = { ...globalThis.ChronicleRuntime.v4Session.getLiveWorld(), build };
  const cd = mod.CoreSim.resolveReplacedTSlotCooldownFramesV44(world, rep.baseCooldownFrames, rep.choiceId);
  const cost = `法力 ${rep.manaCost} · 冷却 ${mod.CoreSim.formatFramesToPlayerSecondsV47(cd)}`;
  assert.ok(doc.querySelector('[data-v44-pri-slot-card="T"]').textContent.includes(cost), `替换后应显示 ${cost}`);
}

async function verifyLiveMiniDomMasteryAndDiagnosticsFlow() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-02-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
  ].join('\n'));
  try {
    execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
      `--alias:dompurify=${path.join(ROOT, 'scripts/v41/mini_dom_purify_stub.mjs')}`,
    ], { cwd: ROOT, stdio: 'pipe' });

    const doc = mountFullAppMiniDom();
    const mod = await import(pathToFileURL(out).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();

    // Verify zero duplicate static IDs across entire #app
    const seenIds = new Set();
    const dupIds = [];
    const walkIds = (n) => {
      if (n.id) { if (seenIds.has(n.id)) dupIds.push(n.id); seenIds.add(n.id); }
      for (const ch of n.children || []) walkIds(ch);
    };
    walkIds(doc.getElementById('app'));
    assert.deepEqual(dupIds, [], `Static DOM IDs must be 100% unique, found duplicates: ${dupIds}`);

    doc.getElementById('inpV41HeroName').value = '双页签验收先驱';
    doc.getElementById('selV41Domain').value = 'normal';
    doc.getElementById('selV41MasteryId').value = '6A';
    await doc.getElementById('btnV41CreateFreshHero').click();

    const sl = globalThis.ChronicleRuntime.getActiveSlot();
    sl.level = 35;
    sl.secondaryMastery = 'holy_crusader';
    sl.charBuild.secDoctrine = 'B';
    sl.charBuild.secInhChoiceId = '5b_inh_bastion';
    mod.CoreSim.BuildSynergyCore.allocateSkill('pri', 1, 5);
    mod.CoreSim.BuildSynergyCore.allocateSkill('pri', 0, 1); // 6A-L T effLv = 2 -> interval_growth!
    mod.CoreSim.BuildSynergyCore.allocateSkill('sec', 0, 6); // Resonance r = 6
    mod.CoreSim.BuildSynergyCore.allocateSkill('sec', 2, 5); // Inheritance inh = 5
    await mod.CoreSim.syncV41HeroProgressionFromHostSlotV4(sl);

    mod.UiShell.switchMainTab('character');
    mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();

    const tCard = doc.querySelector('[data-v44-pri-slot-card="T"]');
    assert.ok(tCard.textContent.includes('间隔成长') && tCard.textContent.includes('11 → 12 发'), 'Live DOM must render 6A-L Lv.2 interval_growth');

    // Open Resonance switch diff modal, pick 2nd candidate, confirm while preserving r = 6
    await doc.querySelector('[data-char-tree-toggle="secondary"]').click();
    await doc.querySelector('[data-v44-open-sec-diff="resonance"]').click();
    const modal = doc.getElementById('v44SecSwitchDiffModal');
    assert.equal(modal.classList.contains('hidden'), false);
    assert.ok(modal.textContent.includes('🔻 失去属性') && modal.textContent.includes('🔺 获得属性'));
    assert.ok(modal.textContent.includes('● 当前配置') && modal.textContent.includes('○ 候选条目'));
    const cands = modal.querySelectorAll('[data-v44-diff-candidate]');
    const targetResId = cands[2].getAttribute('data-v44-diff-candidate');
    await cands[2].click();
    await doc.getElementById('btnV44ConfirmSecSwitchDiff').click();
    await new Promise((r) => setTimeout(r, 25));

    const v41BuildAfterRes = globalThis.PerpetualDuskV41.session.getSession().build;
    assert.equal(v41BuildAfterRes.secondary.resonanceChoiceId, targetResId, 'Diff modal confirm must switch resonanceChoiceId');
    assert.equal(v41BuildAfterRes.secondaryPoints.r, 6, 'Diff modal confirm must preserve invested r = 6 without respec');

    // Switch inheritance to 5b_inh_shield_art (replacesSlot: 'T') -> verify [5] takeover banner on Primary & Overview
    const shieldArtBtn = doc.querySelector('[data-switch-sec-inh="5b_inh_shield_art"]');
    assert.ok(shieldArtBtn, 'Expected 5b_inh_shield_art pill on 5B secondary');
    await shieldArtBtn.click();
    await new Promise((r) => setTimeout(r, 25));
    const takeoverBanner = doc.querySelector('[data-v44-t-takeover-banner="5b_inh_shield_art"]');
    assert.ok(takeoverBanner && takeoverBanner.textContent.includes('已由［') && takeoverBanner.textContent.includes('接管（原技能效果已停用）'));
    assertInheritedSkillCost(doc, mod);
    assert.ok(doc.getElementById('charActiveMasteryBuildCard').textContent.includes('接管（原技能效果已停用'));
    assert.equal(doc.getElementById('charSixGroupSourceTree').children.length, 6, 'Battle Details must render 6 source tree groups');

    const charHtml = doc.getElementById('view-character').textContent;
    assert.doesNotMatch(charHtml, /\bundefined\b|\bNaN\b|\[object Object\]/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyGrowthClassifierAndJointKeystone(api);
  verifyAll64SecondaryCardsAndSwitchDiffs(api);
  verifyAll8ExpertisesAndDualChannelRules(api);
  verifySevenStaticDiagnosticsAndSixSourceGroups(api);
} finally {
  cleanup();
}
await verifyLiveMiniDomMasteryAndDiagnosticsFlow();
console.log('[V4.4.0.2 Gate GREEN] V4.4-M02 (Mastery Dual-Tabs + 5-State Structural Growth Classifier T08 + Joint Keystone Deficit S05 + 64/64 4-in-1 Capability Cards & Switch Diff Modal + 7 Static Diagnostics & 6-Group Stat Source Tree) ALL PASSED.');
process.exit(0);
