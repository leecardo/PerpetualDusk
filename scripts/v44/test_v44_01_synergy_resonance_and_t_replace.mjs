#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 · Shard 01 (`v4.4.0.1` / `V4.4-M01`) Verification Gate
 * Verifies:
 *  1. P <-> Q 5/10/15 Hard-Point Cross-Synergy Across All Combat Carriers (`T03-T05`, `T10`):
 *     - Direct hits, multi-segment strikes, projectiles, persistent field pulses (`5A/8A`),
 *       construct sentries/mines (`6A`), corpse/ailment detonations (`2B/4B`), and summon orders (`2A/8C`)
 *       scale by exact +0% / +3% / +6% / +9% at opposite manual hard points 4 -> 5 / 9 -> 10 / 14 -> 15 (capped at 15).
 *     - Soft skills (`+10 allSkills`) never trigger cross-slot synergy when opposite hard points = 0.
 *  2. 78 Secondary & Class-Expertise Resonances Authentic Differentiation (`S01-S03`, `S10-S12`):
 *     - `r = 0` with preselected `resonanceChoiceId` grants zero stats (`activeResonanceId === null`, `selectedResonanceId` preserved).
 *     - All 26 groups (18 secondary + 8 expertise = 78 choices) produce pairwise-distinct compiled vectors within every group.
 *     - Persistent field pulses scale with matching field/element resonances; switching resonance or town respec leaves zero residual.
 *  3. 7 Cross-Class `replacesSlot: 'T'` Inherited Tactics Dual-Source Law & 2A Sacrifice Mutual Exclusion (`T09`, `S04`, `S08-S09`):
 *     - Base level & `1/5/10/15` tiers read secondary `inh` (`inhSoft` boosts level up to 40 without unlocking tiers).
 *     - Primary `T` reads ONLY manual `hard.T` for `1 + 0.02 * hard.T` multiplier & `-8% / -15% / -20%` CDR (floor `>= 40F`),
 *       never double-dipping primary soft skills; strictly mutually exclusive with `2A` `rep_2a_active_sacrifice`.
 */

import assert from 'node:assert/strict';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import { ROOT_V43, loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

function makeDummyBoss(hp = 600000, res = [0, 0, 0, 0, 0, 0]) {
  return [{
    id: 'v44_m01_boss', x: 2.2, y: 0, life: hp, maxLife: hp, isEliteOrBoss: true,
    resistances: res, ailments: [], attackDamage: 20, attackIntervalFrames: 25, nextAttackFrame: 25, deathSettled: false,
  }];
}

function makePrimaryBuild(cls, masteryId, primaryPoints, branch = 'L', extra = {}) {
  return {
    level: 75,
    normalMilestonesCleared: 5,
    primaryClassId: cls,
    primaryMasteryId: masteryId,
    primaryPoints,
    branchChoice: branch,
    secondary: extra.secondary ?? { kind: 'none', transmutationChannels: [] },
    secondaryPoints: extra.secondaryPoints ?? { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: extra.allocatedAttributes ?? { str: 80, dex: 80, vit: 90, ene: 90 },
    activeSlotReplacements: extra.activeSlotReplacements ?? [],
  };
}

function verifyPQCrossSynergyThresholdsAndSoftIsolation(api) {
  for (const [hP, expectedMult] of [[0, 1.0], [4, 1.0], [5, 1.03], [9, 1.03], [10, 1.06], [14, 1.06], [15, 1.09], [25, 1.09]]) {
    const b = makePrimaryBuild('c1_elementalist', '1A', { P: hP, Q: 10, T: 0, U: 0 });
    const pools = api.evaluateSkillPoolsV4(b, { allSkills: 10, primarySlotSoft: { P: 5, Q: 5 } });
    assert.equal(pools.slotCrossSynergyMultipliers.Q, expectedMult, `hard.P=${hP} -> Q cross-synergy mult mismatch`);
  }

  // Direct/projectile Q single-cast comparison across hard.P = 4 -> 5 -> 10 -> 15 (fixed Q effective level via soft offset)
  const measureSingleQCast = (cls, mastery, branch, hP) => {
    const b = makePrimaryBuild(cls, mastery, { P: hP, Q: 10, T: 0, U: 4 }, branch);
    const w = api.createInitialBattleWorldV4({ build: b, rng: api.createRngStreamsV4(440101), enemies: makeDummyBoss() });
    w.hero.globalCritChance = -1;
    w.hero.weaponMainCrit = 0;
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    for (let f = 0; f < 24; f++) api.stepFrameV4(w, { choose: () => null });
    return 600000 - w.enemies[0].life;
  };

  for (const [cls, mastery, branch] of [
    ['c1_elementalist', '1A', 'L'],
    ['c4_bloodsworn', '4C', 'L'],
    ['c7_ranger', '7A', 'R'],
    ['c8_druid', '8B', 'L'],
  ]) {
    const d4 = measureSingleQCast(cls, mastery, branch, 4);
    const d5 = measureSingleQCast(cls, mastery, branch, 5);
    const d10 = measureSingleQCast(cls, mastery, branch, 10);
    const d15 = measureSingleQCast(cls, mastery, branch, 15);
    assert.ok(Math.abs(d5 / d4 - 1.03) < 0.002, `${mastery} P=4->5 Q damage ratio expected 1.03, got ${(d5 / d4).toFixed(5)}`);
    assert.ok(Math.abs(d10 / d4 - 1.06) < 0.002, `${mastery} P=4->10 Q damage ratio expected 1.06, got ${(d10 / d4).toFixed(5)}`);
    assert.ok(Math.abs(d15 / d4 - 1.09) < 0.002, `${mastery} P=4->15 Q damage ratio expected 1.09, got ${(d15 / d4).toFixed(5)}`);
  }
}

function verifyPQCrossSynergyFieldsConstructsDetonationsAndSummons(api) {
  // 1) 5A Hammer P pulse & 6A Sentry P pulse scale with hard.Q (4 -> 15 => +9%), and 8A Volcano Q pulse scales with hard.P (4 -> 15 => +9%)
  const measureFieldPulse = (cls, mastery, castSlot, hP, hQ) => {
    const b = makePrimaryBuild(cls, mastery, { P: hP, Q: hQ, T: 0, U: 4 }, 'L');
    const w = api.createInitialBattleWorldV4({ build: b, rng: api.createRngStreamsV4(440102), enemies: makeDummyBoss() });
    api.stepFrameV4(w, { choose: () => ({ slot: castSlot, multiplier: 1 }) });
    for (let f = 0; f < 30; f++) api.stepFrameV4(w, { choose: () => null });
    return 600000 - w.enemies[0].life;
  };
  const h5aBase = measureFieldPulse('c5_paladin', '5A', 'P', 10, 4);
  const h5aSyn = measureFieldPulse('c5_paladin', '5A', 'P', 10, 15);
  assert.ok(Math.abs(h5aSyn / h5aBase - 1.09) < 0.002, `5A hammer pulse Q=4->15 expected 1.09, got ${(h5aSyn / h5aBase).toFixed(5)}`);

  const s6aBase = measureFieldPulse('c6_assassin', '6A', 'P', 10, 4);
  const s6aSyn = measureFieldPulse('c6_assassin', '6A', 'P', 10, 15);
  assert.ok(Math.abs(s6aSyn / s6aBase - 1.09) < 0.002, `6A sentry pulse Q=4->15 expected 1.09, got ${(s6aSyn / s6aBase).toFixed(5)}`);

  const v8aBase = measureFieldPulse('c8_druid', '8A', 'Q', 4, 10);
  const v8aSyn = measureFieldPulse('c8_druid', '8A', 'Q', 15, 10);
  assert.ok(Math.abs(v8aSyn / v8aBase - 1.09) < 0.002, `8A volcano pulse P=4->15 expected 1.09, got ${(v8aSyn / v8aBase).toFixed(5)}`);

  // 2) 2B-R Corpse Detonation Q & 8C-Q Pack Stampede scale by exact 1.09 when hard.P moves 4 -> 15
  const measure2BCe = (hP) => {
    const b = makePrimaryBuild('c2_necromancer', '2B', { P: hP, Q: 10, T: 0, U: 4 }, 'R');
    const w = api.createInitialBattleWorldV4({ build: b, rng: api.createRngStreamsV4(440103), enemies: makeDummyBoss() });
    w.hero.globalCritChance = -1;
    api.spawnBattlefieldCorpseV4(w.corpses, 'test_corpse_0', 'artificial', 0, { x: 2.2, y: 0 });
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    for (let f = 0; f < 18; f++) api.stepFrameV4(w, { choose: () => null });
    return 600000 - w.enemies[0].life;
  };
  assert.ok(Math.abs(measure2BCe(15) / measure2BCe(4) - 1.09) < 0.002, '2B corpse detonation Q must scale 1.09x at P=15');

  const measure8CStampede = (hP) => {
    const b = makePrimaryBuild('c8_druid', '8C', { P: hP, Q: 10, T: 0, U: 4 }, 'L');
    const w = api.createInitialBattleWorldV4({ build: b, rng: api.createRngStreamsV4(440104), enemies: makeDummyBoss(), hasMercenaryRecruited: false });
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    for (let f = 0; f < 20; f++) api.stepFrameV4(w, { choose: () => null });
    return 600000 - w.enemies[0].life;
  };
  assert.ok(Math.abs(measure8CStampede(15) / measure8CStampede(4) - 1.09) < 0.005, '8C beast pack & stampede must scale 1.09x at P=15');
}

function verifyAll78ResonancesDifferentiationAndZeroResidual(api) {
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  const groups = [
    ...reg.secondaryMasteries.map((sm) => ({
      kind: 'dual_class',
      host: reg.primaryMasteries.find((pm) => pm.classId !== sm.classId),
      secClassId: sm.classId,
      secMasteryId: sm.masteryId,
      choices: sm.resonanceChoices,
    })),
    ...reg.classExpertises.map((ce) => ({
      kind: 'class_expertise',
      host: reg.primaryMasteries.find((pm) => pm.classId === ce.classId),
      secClassId: ce.classId,
      secMasteryId: undefined,
      choices: ce.resonanceChoices,
    })),
  ];
  assert.equal(groups.length, 26, 'Must have 18 secondary + 8 expertise = 26 resonance groups');
  let totalChoices = 0;

  for (const g of groups) {
    assert.equal(g.choices.length, 3);
    const sigs = new Set();
    for (const c of g.choices) {
      totalChoices += 1;
      const secSpec = g.kind === 'dual_class'
        ? { kind: 'dual_class', secondaryClassId: g.secClassId, secondaryMasteryId: g.secMasteryId, resonanceChoiceId: c.choiceId, transmutationChannels: [] }
        : { kind: 'class_expertise', resonanceChoiceId: c.choiceId, transmutationChannels: [] };

      // S01: r = 0 preselected -> zero effect, identical to unselected
      const bZero = makePrimaryBuild(g.host.classId, g.host.masteryId, { P: 12, Q: 12, T: 4, U: 4 }, 'L', {
        secondary: secSpec, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      });
      const pZero = api.evaluateSecondaryResonanceAndTransmuteV4(bZero);
      assert.equal(pZero.selectedResonanceId, c.choiceId);
      assert.equal(pZero.activeResonanceId, null, `${c.choiceId} at r=0 must keep activeResonanceId=null`);
      assert.equal(pZero.resonanceIncDamage, 0, `${c.choiceId} at r=0 must grant 0 resonanceIncDamage`);

      // S02-S03: r = 10 -> unique profile signature within group
      const bTen = { ...bZero, secondaryPoints: { r: 10, t: 0, inh: 0, k: 0 } };
      const pTen = api.evaluateSecondaryResonanceAndTransmuteV4(bTen);
      assert.equal(pTen.activeResonanceId, c.choiceId);
      assert.ok(pTen.resonanceIncDamage > 0);
      const { activeChoiceId: _ignore, ...vectorOnly } = pTen.resonanceDetail;
      sigs.add(JSON.stringify(vectorOnly));
    }
    assert.equal(sigs.size, 3, `Group ${g.secMasteryId ?? g.secClassId} has homogenized resonance options!`);
  }
  assert.equal(totalChoices, 78, 'Must verify all 78 resonance choices');

  // Persistent field pulse benefits from matching resonance (`8a_r_field`) & switching to `8a_r_area` or `r=0` leaves 0 residual (`S11-S12`)
  const mk8ASec = (choiceId, rPts) => makePrimaryBuild('c3_astromancer', '3A', { P: 12, Q: 12, T: 4, U: 6 }, 'L', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8A', resonanceChoiceId: choiceId, transmutationChannels: [] },
    secondaryPoints: { r: rPts, t: 0, inh: 0, k: 0 },
  });
  const wField = api.createInitialBattleWorldV4({ build: mk8ASec('8a_r_field', 15), rng: api.createRngStreamsV4(440105), enemies: makeDummyBoss() });
  const wZero = api.createInitialBattleWorldV4({ build: mk8ASec('8a_r_field', 0), rng: api.createRngStreamsV4(440105), enemies: makeDummyBoss() });
  const baseIncSnapshot = [...(wZero.hero.globalIncByElement ?? [0, 0, 0, 0, 0, 0])];
  api.stepFrameV4(wField, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  api.stepFrameV4(wZero, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  for (let f = 0; f < 35; f++) {
    api.stepFrameV4(wField, { choose: () => null });
    api.stepFrameV4(wZero, { choose: () => null });
  }
  assert.ok((600000 - wField.enemies[0].life) > (600000 - wZero.enemies[0].life) * 1.25, '8a_r_field must boost 3A orbital persistent pulse');

  // Switch resonance to 1b_r_cold -> cold inc rises; then respec to secondary=none -> cold inc & shield return cleanly to baseline
  wField.build = makePrimaryBuild('c3_astromancer', '3A', { P: 12, Q: 12, T: 4, U: 6 }, 'L', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1B', resonanceChoiceId: '1b_r_cold', transmutationChannels: [] },
    secondaryPoints: { r: 15, t: 0, inh: 0, k: 0 },
  });
  api.refreshWorldSecondaryStateV44(wField);
  assert.ok((wField.hero.globalIncByElement?.[2] ?? 0) > 0.30, 'Switching to 1b_r_cold must apply cold inc');
  wField.build = makePrimaryBuild('c3_astromancer', '3A', { P: 12, Q: 12, T: 4, U: 6 }, 'L');
  api.refreshWorldSecondaryStateV44(wField);
  assert.deepEqual(wField.hero.globalIncByElement, baseIncSnapshot, 'Respeccing secondary to none must leave 0 resonance inc residual');
  assert.equal(wField.hero.shield, 0, 'Respeccing secondary to none must clear passive resonance shield');
}

function verifySevenInheritedTSlotDualSourceAnd2AMutex(api) {
  const sevenT = [
    ['c1_elementalist', '1B', '1b_inh_bipolar', 'S', 125],
    ['c2_necromancer', '2B', '2b_inh_toxin_extract', 'S', 125],
    ['c3_astromancer', '3B', '3b_inh_gravity', 'S', 140],
    ['c5_paladin', '5B', '5b_inh_shield_art', 'B', 125],
    ['c6_assassin', '6B', '6b_inh_boot_art', 'K', 110],
    ['c7_ranger', '7A', '7a_inh_skirmish_step', 'W', 100],
    ['c7_ranger', '7B', '7b_inh_throw_skill', 'W', 100],
  ];

  for (const [secCls, secMid, inhId, expBase, expCd] of sevenT) {
    const hostCls = secCls === 'c1_elementalist' ? 'c3_astromancer' : 'c1_elementalist';
    const hostMid = hostCls === 'c3_astromancer' ? '3A' : '1A';
    const mk = (hardT, inhPts = 6) => makePrimaryBuild(hostCls, hostMid, { P: 10, Q: 10, T: hardT, U: 4 }, 'L', {
      secondary: { kind: 'dual_class', secondaryClassId: secCls, secondaryMasteryId: secMid, inheritanceChoiceId: inhId, transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: inhPts, k: 0 },
    });

    const w0 = api.createInitialBattleWorldV4({ build: mk(0), rng: api.createRngStreamsV4(440106), enemies: makeDummyBoss() });
    const w15Soft = api.createInitialBattleWorldV4({ build: mk(0), rng: api.createRngStreamsV4(440106), enemies: makeDummyBoss() });
    w15Soft.hero.softSkills = { allSkills: 10, primarySlotSoft: { T: 5 }, inheritanceSpecificSoft: 4 };
    const w15Hard = api.createInitialBattleWorldV4({ build: mk(15), rng: api.createRngStreamsV4(440106), enemies: makeDummyBoss() });

    api.stepFrameV4(w0, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    api.stepFrameV4(w15Soft, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    api.stepFrameV4(w15Hard, { choose: () => ({ slot: 'T', multiplier: 1 }) });

    assert.equal(w0.activeAction?.skillId, inhId, `${inhId} must take over T slot`);
    assert.equal(w0.activeAction?.baseKind, expBase, `${inhId} carrier mismatch`);
    assert.equal(w0.enemies[0].shockStacks ?? 0, 0, `${inhId} must deactivate original 1A-T shock effect`);

    // Cooldown: hardT=0 -> expCd; primary softSkills=+15 with hardT=0 -> still expCd (zero soft double-dip); hardT=15 -> -20% CDR >= 40F
    assert.equal(w0.cooldownEndFrames[inhId] - w0.frame, expCd, `${inhId} base cooldown mismatch at hardT=0`);
    assert.equal(w15Soft.cooldownEndFrames[inhId] - w15Soft.frame, expCd, `${inhId} must NOT gain tactical CDR from primary softSkills`);
    assert.equal(w15Soft.activeAction?.effectiveSkillLevel, 10, `${inhId} must add inheritanceSpecificSoft (+4) to inh=6 -> Lv.10`);
    assert.equal(api.evaluateSkillPoolsV4(w15Soft.build, w15Soft.hero.softSkills).inheritanceMilestoneTier, 5, 'inhSoft must NOT unlock tier 10');

    const expectedHard15Cd = Math.max(40, Math.round(expCd * 0.80));
    assert.equal(w15Hard.cooldownEndFrames[inhId] - w15Hard.frame, expectedHard15Cd, `${inhId} hardT=15 (-20% CDR) mismatch`);
    assert.ok((w15Hard.activeAction?.routeMultiplier ?? 0) / (w0.activeAction?.routeMultiplier ?? 1) > 1.299, `${inhId} hardT=15 must apply 1.30x tacticalHardMult`);
  }

  // S09: Strict mutual exclusion between 2A rep_2a_active_sacrifice and inherited T replacement
  const conflict2ABuild = makePrimaryBuild('c2_necromancer', '2A', { P: 12, Q: 12, T: 12, U: 4 }, 'L', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', inheritanceChoiceId: '5b_inh_shield_art', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 5, k: 0 },
    activeSlotReplacements: ['rep_2a_active_sacrifice'],
  });
  const plan = api.compileBuildV4({ build: conflict2ABuild });
  assert.equal(plan.readiness, 'illegal', 'Simultaneous 2A active sacrifice + inherited T replacement must be rejected as illegal');
  assert.ok(plan.diagnostics.some((d) => d.code === 'SLOT_REPLACEMENT_CONFLICT'));
}

const hygiene = runV4HygieneAudit(ROOT_V43);
assert.equal(hygiene.violations.length, 0, `Hygiene violations:
${hygiene.violations.join('
')}`);
assert.ok(hygiene.reports.some((r) => r.relPath.startsWith('scripts/v44/')), 'Hygiene audit must cover scripts/v44/');

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyPQCrossSynergyThresholdsAndSoftIsolation(api);
  verifyPQCrossSynergyFieldsConstructsDetonationsAndSummons(api);
  verifyAll78ResonancesDifferentiationAndZeroResidual(api);
  verifySevenInheritedTSlotDualSourceAnd2AMutex(api);
  console.log('[V4.4.0.1 Gate GREEN] V4.4-M01 (P<->Q 5/10/15 All-Carrier Cross-Synergy + 78 Differentiated Resonances w/ Zero Residual + 7 Dual-Source T-Slot Replacements & 2A Sacrifice Mutex) ALL PASSED.');
} finally {
  cleanup();
}
