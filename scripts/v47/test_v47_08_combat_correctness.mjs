#!/usr/bin/env node
/**
 * PerpetualDusk V4.7fix · Suite 08: Combat Kernel, Catalysis, Safety Floor & Hammer Range Correctness (FIX-06..10)
 */

import assert from 'node:assert/strict';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import { loadV47CombatApi } from './_m01CombatBaselineHelpersV47.mjs';

function testFix06CatalysisSingleVulnerabilityAndActualDeduct(api) {
  // Construct exact sample where preMitCatalysisDamage === 448.2528 on zero-res target with +10% plagueVuln:
  // base=100, dotMult=1, no inc/mag -> D=100; 1 layer (>=35F), tau=2.40 -> 240.
  // At Q level 16: qScale_132 = 1.32 + 16*0.034 = 1.864 (or test ratio against 0% vuln baseline so K-independent!)
  const b2BL = mkBuildV46('c2_necromancer', '2B', {
    branchChoice: 'L',
    primaryPoints: { P: 1, Q: 12, T: 10, U: 8 },
  });

  const runSample = (vulnPct, isBoss, startLife = 100000) => {
    const w = api.createInitialBattleWorldV4({
      build: b2BL,
      rng: api.createRngStreamsV4(470806),
      enemies: [
        { ...mkDummyEnemyV46('e_main', startLife, 2.0, isBoss), x: 3.0, y: 0 },
        { ...mkDummyEnemyV46('e_nb', startLife, 2.5, false), x: 5.0, y: 0 },
      ],
    });
    const main = w.enemies[0];
    const nb = w.enemies[1];
    main.ailments.push({
      instanceId: 'plague_seed_1', element: 'poison',
      unamplifiedBasePerSec: 100, remainingFrames: 80, dotMultiplier: 1.0, tickProgress: 0,
    });
    if (vulnPct > 0) {
      main.plagueVulnPct = vulnPct;
      main.plagueVulnEndFrame = w.frame + 50;
    }
    // Neighbor has 0% plagueVuln and 50% poison resist
    nb.resistances = [0, 0, 0, 0, 50, 0];
    const pools = api.evaluateSkillPoolsV4(w.build, w.hero.softSkills);
    const events = [];
    const act = {
      rootId: 'act_cat_1', skillId: '2b_miasma_corpse_blast', slot: 'Q',
      startFrame: w.frame, totalFrames: 15, targetId: 'e_main', tags: [],
    };
    api.execute2BLCatalysisOnPrimaryHitV47(w, pools, act, main, events);
    // Calling a second time with same rootId on neighbor must NEVER re-trigger splash/catalysis
    api.execute2BLCatalysisOnPrimaryHitV47(w, pools, act, nb, events);
    return { mainLost: startLife - main.life, nbLost: startLife - nb.life, events };
  };

  const base0 = runSample(0, false);
  const vuln10 = runSample(0.10, false);
  const vuln5Boss = runSample(0.05, true);

  // Exact single-application vulnerability ratios: 1.10x (normal) and 1.05x (boss), NOT 1.21x / 1.1025x!
  assert.ok(Math.abs(vuln10.mainLost / base0.mainLost - 1.10) < 1e-9, `Expected 1.10x vuln ratio, got ${vuln10.mainLost / base0.mainLost}`);
  assert.ok(Math.abs(vuln5Boss.mainLost / base0.mainLost - 1.05) < 1e-9, `Expected 1.05x boss vuln ratio, got ${vuln5Boss.mainLost / base0.mainLost}`);
  // Main target's 10% plagueVuln must NEVER leak to splash neighbor, and neighbor 50% poison res halves splash
  assert.ok(Math.abs(vuln10.nbLost - base0.nbLost) < 1e-9, 'Target plagueVuln leaked to neighbor');
  assert.ok(Math.abs(base0.nbLost - base0.mainLost * 0.55 * 0.50) < 1e-9, 'Neighbor independent 50% poison mitigation');
  assert.equal(vuln10.events.length, 1, 'Single rootId must emit exactly 1 catalysis event');

  // Fixed 448.2528 benchmark via direct secondary damage kernel check: 448.2528 * 1.10 = 493.07808 (not 542.385888)
  const wFixed = api.createInitialBattleWorldV4({
    build: b2BL, rng: api.createRngStreamsV4(1),
    enemies: [mkDummyEnemyV46('e_fix', 10000, 2.0, false)],
  });
  wFixed.enemies[0].plagueVulnPct = 0.10;
  wFixed.enemies[0].plagueVulnEndFrame = wFixed.frame + 50;
  const dealt493 = api.applySecondaryDamageV4(wFixed, wFixed.enemies[0], 448.2528, 'poison');
  assert.ok(Math.abs(dealt493 - 493.07808) < 1e-9, `Expected 493.07808, got ${dealt493}`);

  // 1 HP clamping: both primary and neighbor at 1 HP must deduct and log 1, not overkill raw value
  const oneHp = runSample(0.10, false, 1);
  assert.equal(oneHp.mainLost, 1);
  assert.equal(oneHp.nbLost, 1);
  assert.equal(oneHp.events[0].amount, 1, 'Catalysis event amount must record actual HP deducted (1)');
  assert.equal(oneHp.events[0].splashTargets[0].amount, 1, 'Splash event amount must record actual HP deducted (1)');
}

function testFix07BoilingBloodPostureAndSafetyFloors(api) {
  // Exact floor boundaries for 4B-L (36 / 42 / 50%) and 4B-R (24 / 28 / 28%)
  // 450/1000: cost=36, post=414 (41.4%) -> speed (>36%) ALLOWED, balanced (<=42%) REJECTED
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 450, maxLife: 1000, branch: 'L', posture: 'speed' }).allowed, true);
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 450, maxLife: 1000, branch: 'L', posture: 'balanced' }).allowed, false);
  // 500/1000: cost=40, post=460 (46.0%) -> survival (<=50%) REJECTED, balanced (>42%) ALLOWED
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 500, maxLife: 1000, branch: 'L', posture: 'survival' }).allowed, false);
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 500, maxLife: 1000, branch: 'L', posture: 'balanced' }).allowed, true);
  // 456/1000: cost=floor(36.48)=36, post=420 (42.0% === 42.0%) -> balanced EQUALITY REJECTED!
  const eqBal = api.evaluate4BLifePaymentSafetyV47({ currentLife: 456, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(eqBal.postPayLife, 420);
  assert.equal(eqBal.allowed, false, '456 -> 420/1000 equality on balanced 42% floor MUST reject');
  // 4B-R floors: 24% / 28% / 28% (304 -> cost 24 -> post 280 === 28% rejected; 305 -> cost 24 -> post 281 > 28% allowed)
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 304, maxLife: 1000, branch: 'R', posture: 'balanced' }).allowed, false);
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 305, maxLife: 1000, branch: 'R', posture: 'survival' }).allowed, true);
  assert.equal(api.evaluate4BLifePaymentSafetyV47({ currentLife: 262, maxLife: 1000, branch: 'R', posture: 'speed' }).allowed, true);

  // Real stepFrameV4 verification across gambitPreset switching, default posture, and forced manual/callback Q rejection
  const b4BL = mkBuildV46('c4_bloodsworn', '4B', { branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } });
  const make4BWorld = (life, preset) => {
    const w = api.createInitialBattleWorldV4({
      build: b4BL, rng: api.createRngStreamsV4(470807),
      enemies: [mkDummyEnemyV46('e_bleed', 200000, 1.5, true)],
    });
    w.hero.maxLife = 1000;
    w.hero.life = life;
    w.hero.lifeRegenPerSec = 0;
    w.hero.mana = w.hero.maxMana;
    const pm4B = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '4B');
    w.cooldownEndFrames[pm4B.slots.T.skillId] = 100;
    w.cooldownEndFrames[pm4B.slots.U.skillId] = 100;
    if (preset) w.gambitPreset = preset;
    // Two qualified bleed layers (remaining 90F >= 40F)
    w.enemies[0].ailments.push(
      { instanceId: 'bleed_1', element: 'phys', unamplifiedBasePerSec: 120, remainingFrames: 90, dotMultiplier: 1.2 },
      { instanceId: 'bleed_2', element: 'phys', unamplifiedBasePerSec: 120, remainingFrames: 90, dotMultiplier: 1.2 },
    );
    return w;
  };

  // 1) 450/1000 with gambitPreset='speed' -> Q IS allowed and pays 36 life -> 414
  const wSpeed = make4BWorld(450, 'speed');
  api.stepFrameV4(wSpeed);
  assert.equal(wSpeed.activeAction?.slot, 'Q', '450/1000 in speed posture must allow Q');
  assert.equal(wSpeed.hero.life, 414);

  // 2) 500/1000 with gambitPreset='survival' -> Q REJECTED (even if manually forced via chooseAction!), 0 life deducted!
  const wSurvManual = make4BWorld(500, 'survival');
  api.stepFrameV4(wSurvManual, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.notEqual(wSurvManual.activeAction?.slot, 'Q', '500/1000 in survival posture must reject forced Q');
  assert.equal(wSurvManual.hero.life, 500, 'Rejected Q must deduct ZERO life');

  // 3) 456/1000 with default (unset gambitPreset -> balanced 42%) -> equality 420/1000 REJECTED, auto falls back to P (0 life paid)
  const wDefEq = make4BWorld(456, undefined);
  api.stepFrameV4(wDefEq);
  assert.notEqual(wDefEq.activeAction?.slot, 'Q', '456/1000 default balanced equality must reject Q');
  assert.equal(wDefEq.hero.life, 456, 'Rejected equality Q must deduct ZERO life');
}

function testFix08SepticPactSingleGrowthScale(api) {
  // Isolate the kScale growth term at K=10, R=8 (kScale = 1 + 10*0.025 + 8*0.012 = 1.346, NOT 1.346^2 = 1.811716)
  const b = mkBuildV46('c4_bloodsworn', '4B', {
    branchChoice: 'L',
    primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2B',
      resonanceChoiceId: '2b_r_dot',
      transmutationChannels: [{ channelId: '2b_t_all_to_poison', points: 5 }],
      inheritanceChoiceId: '2b_inh_venom', keystoneId: 'ks_4B_2B',
    },
    secondaryPoints: { r: 8, t: 5, inh: 5, k: 10 },
  });

  const evalWithGrowth = (applyGrowth) => {
    const w = api.createInitialBattleWorldV4({
      build: b, rng: api.createRngStreamsV4(470808),
      enemies: [mkDummyEnemyV46('e_sep', 500000, 1.5, true)],
    });
    const pools = api.evaluateSkillPoolsV4(w.build, w.hero.softSkills);
    const kScale = applyGrowth
      ? (1 + pools.effectiveSecondaryColumns.k * 0.025 + pools.effectiveSecondaryColumns.r * 0.012)
      : 1.0;
    const enemy = w.enemies[0];
    enemy.ailments.push(
      { instanceId: 'bleed_1', element: 'phys', unamplifiedBasePerSec: 150, remainingFrames: 90, dotMultiplier: 1.2 },
      { instanceId: 'septic_poison_1', element: 'poison', unamplifiedBasePerSec: 100 * kScale, remainingFrames: 90, dotMultiplier: 1.2 },
      { instanceId: 'ext_poison_other', element: 'poison', unamplifiedBasePerSec: 9999, remainingFrames: 90, dotMultiplier: 2.0 },
    );
    enemy.plagueVulnPct = 0.10;
    enemy.plagueVulnEndFrame = w.frame + 60;
    const events = [];
    const act = { rootId: 'act_sep_q', skillId: '4b_reckless_rend', slot: 'Q', startFrame: w.frame, totalFrames: 12, targetId: 'e_sep', tags: ['life_paid_ok'] };
    api.execute4BBleedRendOnPrimaryHitV47(w, pools, act, enemy, events);
    api.execute4B2BSepticCatalysisHitV47(w, pools, act, enemy, kScale, events);
    const sepEv = events.find((e) => e.detail === 'keystone_4b_2b_septic_catalysis_hit');
    assert.ok(sepEv, 'Septic catalysis event must fire');
    return { amount: sepEv.amount, kScale };
  };

  const noGrowth = evalWithGrowth(false);
  const fullGrowth = evalWithGrowth(true);
  assert.ok(Math.abs(fullGrowth.kScale - 1.346) < 1e-9, `Expected kScale 1.346, got ${fullGrowth.kScale}`);
  const ratio = fullGrowth.amount / noGrowth.amount;
  assert.ok(Math.abs(ratio - 1.346) < 1e-9, `Septic growth term ratio must be 1.346 (not 1.811716), got ${ratio}`);
}

function testFix09BlessedHammerPerHammerRange(api) {
  const b5AL = mkBuildV46('c5_paladin', '5A', { branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } });
  const runHammerRecall = (hammerXs) => {
    const w = api.createInitialBattleWorldV4({
      build: b5AL, rng: api.createRngStreamsV4(470809),
      enemies: [{ ...mkDummyEnemyV46('e_far', 200000, 10.0, true), x: 10.0, y: 0 }],
    });
    w.hero.mana = w.hero.maxMana;
    w.hero.activeAuraId = '5a_aura_concentration';
    const pm5A = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '5A');
    w.cooldownEndFrames[pm5A.slots.T.skillId] = 100;
    hammerXs.forEach((hx, idx) => {
      api.spawnOrMaintainPersistentObjectV4(w.persistentObjects, {
        uid: `ham_test_${idx}`, kind: 'hammer', ownerId: 'hero', carrierId: null,
        pos: { x: hx, y: 0 }, spawnFrame: 0, endFrame: 120, initialLifetimeFrames: 120,
        periodFrames: 12, nextTickFrame: 12, maxCountGroup: '5a_hammers', maxGroupInstances: 4,
        element: 'magic', basePulseScalar: 200, radius: 4.0, remainingCharges: null, terminationReason: null,
        sourcePenetration: w.hero.sourcePenetration,
      }, false, w.terminationsLog);
    });
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    return { lost: 200000 - w.enemies[0].life, log: w.terminationsLog };
  };

  // Out of range: dist 10 > radius 4 -> 0 recall detonation; just outside boundary dist 4.01 -> 0
  assert.equal(runHammerRecall([0.0]).lost, 0, 'Hammer at dist 10 (> radius 4) must deal 0 recall damage');
  assert.equal(runHammerRecall([5.99]).lost, 0, 'Hammer at dist 4.01 (> radius 4) must deal 0 recall damage');
  // Boundary dist 4.0 (x=6.0, enemy x=10.0) -> inRange=true -> positive recall detonation
  const exactBoundary = runHammerRecall([6.0]);
  assert.ok(exactBoundary.lost > 500, `Hammer at exact radius boundary dist 4.0 must deal recall damage, got ${exactBoundary.lost}`);
  // Multi-hammer: one in range (x=6.0) + one out of range (x=0.0) must deal identical recall damage to single in-range hammer
  const multiMixed = runHammerRecall([6.0, 0.0]);
  assert.ok(Math.abs(multiMixed.lost - exactBoundary.lost) < 1e-9, 'Out-of-range second hammer must contribute 0 extra damage');
}

function testFix10EligibleLayerThresholdsAndNonMutation(api) {
  const b2BL = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } });
  const w = api.createInitialBattleWorldV4({
    build: b2BL, rng: api.createRngStreamsV4(470810),
    enemies: [mkDummyEnemyV46('e_layers', 500000, 2.0, true)],
  });
  const pools = api.evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const enemy = w.enemies[0];

  // 1) Boundary 34F (<35F) + external poison (90F) -> 0 eligible layers -> ZERO catalysis
  enemy.ailments = [
    { instanceId: 'plague_exp_34', element: 'poison', unamplifiedBasePerSec: 200, remainingFrames: 34, dotMultiplier: 1.5, tickProgress: 3 },
    { instanceId: 'inh_2b_extract_90', element: 'poison', unamplifiedBasePerSec: 500, remainingFrames: 90, dotMultiplier: 1.5, tickProgress: 1 },
  ];
  const snapBefore34 = JSON.stringify(enemy.ailments);
  const evs34 = [];
  api.execute2BLCatalysisOnPrimaryHitV47(w, pools, { rootId: 'r_34', skillId: '2b_q', slot: 'Q', startFrame: w.frame, totalFrames: 12, targetId: 'e_layers', tags: [] }, enemy, evs34);
  assert.equal(evs34.length, 0, '34F plague (<35F) and external poison must NOT catalyze');
  assert.equal(JSON.stringify(enemy.ailments), snapBefore34, 'Ailments must remain completely unmutated');

  // 2) Boundary 35F (===35F) + 36F -> 2 eligible layers (< 3 selection threshold, e.g. 1 layer dropped before hit) -> catalyzes 2 layers without mutating ID/base/progress!
  enemy.ailments = [
    { instanceId: 'plague_ok_35', element: 'poison', unamplifiedBasePerSec: 150, remainingFrames: 35, dotMultiplier: 1.5, tickProgress: 2 },
    { instanceId: 'plague_nb_ok_36', element: 'poison', unamplifiedBasePerSec: 120, remainingFrames: 36, dotMultiplier: 1.3, tickProgress: 4 },
    { instanceId: 'plague_exp_20', element: 'poison', unamplifiedBasePerSec: 900, remainingFrames: 20, dotMultiplier: 1.5, tickProgress: 1 },
  ];
  const snapBefore35 = JSON.stringify(enemy.ailments);
  const evs35 = [];
  api.execute2BLCatalysisOnPrimaryHitV47(w, pools, { rootId: 'r_35', skillId: '2b_q', slot: 'Q', startFrame: w.frame, totalFrames: 12, targetId: 'e_layers', tags: [] }, enemy, evs35);
  assert.equal(evs35.length, 1, '35F + 36F eligible layers must catalyze even when <3 selection stacks at hit');
  assert.equal(JSON.stringify(enemy.ailments), snapBefore35, 'Non-consuming catalysis must preserve exact ID/base/remainingFrames/tickProgress');

  // 3) 4B×2B septic poison 39F vs 40F threshold
  const b4B2B = mkBuildV46('c4_bloodsworn', '4B', {
    branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2B',
      resonanceChoiceId: '2b_r_dot', transmutationChannels: [{ channelId: '2b_t_all_to_poison', points: 5 }],
      inheritanceChoiceId: '2b_inh_venom', keystoneId: 'ks_4B_2B',
    },
    secondaryPoints: { r: 5, t: 5, inh: 5, k: 5 },
  });
  const wSep = api.createInitialBattleWorldV4({
    build: b4B2B, rng: api.createRngStreamsV4(470811),
    enemies: [mkDummyEnemyV46('e_s40', 500000, 1.5, true)],
  });
  const pSep = api.evaluateSkillPoolsV4(wSep.build, wSep.hero.softSkills);
  wSep.hero.last4BRendSuccessRootIdV47 = 'r_sep_39';
  wSep.enemies[0].ailments = [{ instanceId: 'septic_poison_39', element: 'poison', unamplifiedBasePerSec: 200, remainingFrames: 39, dotMultiplier: 1.2 }];
  const evSep39 = [];
  api.execute4B2BSepticCatalysisHitV47(wSep, pSep, { rootId: 'r_sep_39', slot: 'Q', targetId: 'e_s40', tags: ['life_paid_ok'] }, wSep.enemies[0], 1.2, evSep39);
  assert.equal(evSep39.length, 0, '39F septic poison (<40F) must NOT catalyze');

  wSep.hero.last4BRendSuccessRootIdV47 = 'r_sep_40';
  wSep.enemies[0].ailments = [{ instanceId: 'septic_poison_40', element: 'poison', unamplifiedBasePerSec: 200, remainingFrames: 40, dotMultiplier: 1.2 }];
  const evSep40 = [];
  api.execute4B2BSepticCatalysisHitV47(wSep, pSep, { rootId: 'r_sep_40', slot: 'Q', targetId: 'e_s40', tags: ['life_paid_ok'] }, wSep.enemies[0], 1.2, evSep40);
  assert.equal(evSep40.length, 1, '40F septic poison (>=40F) MUST catalyze');
}

const { api, cleanup } = loadV47CombatApi();
try {
  testFix06CatalysisSingleVulnerabilityAndActualDeduct(api);
  testFix07BoilingBloodPostureAndSafetyFloors(api);
  testFix08SepticPactSingleGrowthScale(api);
  testFix09BlessedHammerPerHammerRange(api);
  testFix10EligibleLayerThresholdsAndNonMutation(api);
  console.log('[V47-08 Combat Correctness GREEN] FIX-06..FIX-10 all passed.');
} finally {
  cleanup();
}
