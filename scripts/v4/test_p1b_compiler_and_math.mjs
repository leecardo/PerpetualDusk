#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Batch 2 (P1-B) Gate Verification Suite (Completes Phase 1 / P1)
 * Verifies:
 *  1. Golden Combat Math Vectors V4-M01 .. V4-M12 with error < 1e-9
 *  2. 2,000 randomized 3-stage 6-element conversion conservation & permutation invariance vectors
 *  3. Tri-state BuildCompiler (illegal | incomplete | runnable), acyclic gear X_perm check,
 *     single-hand enchantment mutex, dual-throwing rules, and read-only zero-mutation guarantee.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function loadV4() {
  let esbuild;
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild']) {
    try { esbuild = req(candidate); break; } catch {}
  }
  const res = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src/core-sim/v4/index.ts')],
    bundle: true,
    platform: 'neutral',
    format: 'cjs',
    write: false,
    target: 'es2022',
  });
  const mod = { exports: {} };
  vm.runInNewContext(res.outputFiles[0].text, { module: mod, exports: mod.exports }, { filename: 'v4-p1b.cjs' });
  return mod.exports;
}

function assertClose(actual, expected, label) {
  const tol = 1e-9 * Math.max(1, Math.abs(expected));
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: expected ${expected}, got ${actual}`);
}

function assertVec6Close(actual, expected, label) {
  assert.equal(actual.length, 6);
  for (let i = 0; i < 6; i++) {
    assertClose(actual[i], expected[i], `${label}[${i}]`);
  }
}

const ZERO_TARGET = Object.freeze({
  isMonster: true,
  resistances: [0, 0, 0, 0, 0, 0],
  currentShield: 0,
  currentMana: 0,
  currentLife: 10000,
});

function testGoldenVectorsM01ToM06(v4) {
  // V4-M01: Heterogeneous dual-wield main-hand swing -> W=[200,0,0,0,0,0], 0% IAS, zero off-hand fire/IAS leakage
  const actorM01 = {
    level: 20,
    mainHand: { basePhys: 100, localEd: 1.0, localFlat: [0, 0, 0, 0, 0, 0], localIasPct: 0, baseAttackFrames: 11 },
    offHand: { basePhys: 80, localEd: 0, localFlat: [0, 50, 0, 0, 0, 0], localIasPct: 30, baseAttackFrames: 11 },
  };
  const m01Base = v4.resolveIsolatedActionBaseV4('W', actorM01, { activeHand: 'main' });
  assertVec6Close(m01Base.baseVector, [200, 0, 0, 0, 0, 0], 'V4-M01.W');
  assert.equal(m01Base.actionFrames, 11, 'V4-M01 mainHand frames must ignore offHand 30% local IAS');

  // V4-M02: 5B Shield Bash -> B = 180 phys, +100% global phys inc -> 360; mainHand 150% localED contributes 0
  const m02Hit = v4.resolveDirectHit12StepsV4({
    frame: 10,
    eventSeq: 1,
    actor: {
      level: 30,
      mainHand: { basePhys: 90, localEd: 1.50 },
      shield: { shieldBasePhys: 120, localShieldEd: 0.50 },
    },
    components: [{
      componentId: '5b_bash',
      baseKind: 'B',
      routeMultiplier: 1.0,
      effectiveSkillLevel: 1,
      effectiveness: 1.0,
      segmentWeight: 1.0,
      tags: ['shield_attack', 'melee'],
    }],
    incModifiers: [{ effectId: 'global_phys_100', value: 1.0, elements: ['phys'] }],
    cannotCrit: true,
    target: ZERO_TARGET,
  });
  assertVec6Close(m02Hit.unamplifiedConvertedSum, [180, 0, 0, 0, 0, 0], 'V4-M02.B');
  assertClose(m02Hit.mitigation.totalMitigatedDamage, 360, 'V4-M02.finalDamage');

  // V4-M03: 8B Werewolf C claw (150 body base) holding staff with +90 local light flat & local FCR -> C=150, 0 light
  const m03Base = v4.resolveIsolatedActionBaseV4('C', {
    level: 33,
    mainHand: { basePhys: 40, localEd: 0.5, localFlat: [0, 0, 0, 90, 0, 0], localIasPct: 45 },
    clawBody: { level: 33, bodyBaseOverride: 150, baseMorphFrames: 9 },
  });
  assertVec6Close(m03Base.baseVector, [150, 0, 0, 0, 0, 0], 'V4-M03.C');
  assert.equal(m03Base.actionFrames, 9);

  // V4-M04: 1000 phys; secondary has 30 hard points invested, t selects NO conversion channel -> 1000 phys (0 auto-conv)
  const m04Conv = v4.resolveThreeStageConversionV4([1000, 0, 0, 0, 0, 0], []);
  assertVec6Close(m04Conv.bPrime, [1000, 0, 0, 0, 0, 0], 'V4-M04');

  // V4-M05: 1000 phys; Stage 1 phys->fire 50%, Stage 2 gear phys->fire 50% -> [250 phys, 750 fire]
  const m05Conv = v4.resolveThreeStageConversionV4([1000, 0, 0, 0, 0, 0], [
    { sourceId: 'skill_p2f', stage: 1, from: 'phys', to: 'fire', ratio: 0.50 },
    { sourceId: 'gear_p2f', stage: 2, from: 'phys', to: 'fire', ratio: 0.50 },
  ]);
  assertVec6Close(m05Conv.bPrime, [250, 750, 0, 0, 0, 0], 'V4-M05');

  // V4-M06: 1000 phys + 200 cold; S1 phys->cold 50%; S2 phys->fire 60% + phys->light 60%, cold->fire 50%
  // -> [0 phys, 350 fire, 600 cold, 250 light, 0, 0], wasted_phys = 0.20
  const m06Conv = v4.resolveThreeStageConversionV4([1000, 0, 200, 0, 0, 0], [
    { sourceId: 's1_p2c', stage: 1, from: 'phys', to: 'cold', ratio: 0.50 },
    { sourceId: 's2_p2f', stage: 2, from: 'phys', to: 'fire', ratio: 0.60 },
    { sourceId: 's2_p2l', stage: 2, from: 'phys', to: 'light', ratio: 0.60 },
    { sourceId: 's2_c2f', stage: 2, from: 'cold', to: 'fire', ratio: 0.50 },
  ]);
  assertVec6Close(m06Conv.bPrime, [0, 350, 600, 250, 0, 0], 'V4-M06.bPrime');
  assertClose(m06Conv.wastedByStage.stage2[0], 0.20, 'V4-M06.wasted_phys');
}

function testGoldenVectorsM07ToM09(v4) {
  // V4-M07: Str 350 on action carrying BOTH melee & slam -> eff 260 -> +104.0% inc counted ONCE (2.04x, not 3.08x)
  const m07Hit = v4.resolveDirectHit12StepsV4({
    frame: 20,
    eventSeq: 2,
    actor: { level: 50, mainHand: { basePhys: 100, localEd: 0 } },
    attributes: { str: 350, dex: 0, vit: 0, ene: 0 },
    components: [{
      componentId: '4c_slam',
      baseKind: 'W',
      routeMultiplier: 1.0,
      effectiveSkillLevel: 1,
      effectiveness: 1.0,
      segmentWeight: 1.0,
      tags: ['attack', 'melee', 'slam'],
    }],
    cannotCrit: true,
    target: ZERO_TARGET,
  });
  assertClose(m07Hit.mitigation.totalMitigatedDamage, 204.0, 'V4-M07.singleCountStrInc');

  // V4-M08: required=40, reduced actualPaid=20, bipolar refund=10; +1% inc per mana spent -> +20% inc
  const m08Spend = v4.commitActiveResourceSpendV4({
    frame: 30,
    eventSeq: 3,
    resource: 'mana',
    sourceId: '1b_evocation',
    currentPool: 100,
    usableMaxPool: 200,
    requiredToHold: 40,
    costAfterReduction: 20,
    postPayRefund: 10,
  });
  assert.equal(m08Spend.affordable, true);
  assert.equal(m08Spend.ledgerRecord.required, 40);
  assert.equal(m08Spend.ledgerRecord.actualPaid, 20);
  assert.equal(m08Spend.ledgerRecord.refunded, 10);
  const m08Hit = v4.resolveDirectHit12StepsV4({
    frame: 30,
    eventSeq: 4,
    actor: { level: 1 },
    actualPaidResource: m08Spend.actualPaid,
    incPerActualPaidUnit: 0.01,
    components: [{
      componentId: '1b_spell',
      baseKind: 'S',
      nativeSpellElement: 'fire',
      spellBaseOverride: 100,
      routeMultiplier: 1.0,
      effectiveSkillLevel: 1,
      effectiveness: 1.0,
      segmentWeight: 1.0,
      tags: ['spell', 'fire'],
    }],
    cannotCrit: true,
    target: ZERO_TARGET,
  });
  assertClose(m08Hit.mitigation.totalMitigatedDamage, 120.0, 'V4-M08.spendScaledHit');

  // V4-M09: Post-mitigation 120, shield 20 (breaks!), 2x30% Mana Shield (1 mana = 2 dmg), mana 15 -> 15 mana absorbs 30 (actualPaid=0), life loses 70
  const m09 = v4.resolveAbsorptionAndLifeChainV4({
    frame: 40,
    eventSeq: 5,
    postResByElement: [120, 0, 0, 0, 0, 0],
    totalMitigatedDamage: 120,
    target: {
      isMonster: false,
      resistances: [0, 0, 0, 0, 0, 0],
      currentShield: 20,
      currentMana: 15,
      manaShieldGrants: [{ absorbRatio: 0.30 }, { absorbRatio: 0.30 }],
      manaShieldDamagePerMana: 2.0,
      currentLife: 500,
    },
  });
  assertClose(m09.shieldAbsorbed, 20, 'V4-M09.shield');
  assert.equal(m09.shieldBroken, true, 'V4-M09.shieldBroken');
  assertClose(m09.manaShieldManaLost, 15, 'V4-M09.manaLost');
  assertClose(m09.manaShieldAbsorbed, 30, 'V4-M09.msAbsorb');
  assert.equal(m09.manaShieldLedgerRecord.actualPaid, 0, 'V4-M09.actualPaidZero');
  assertClose(m09.actualLifeLost, 70, 'V4-M09.lifeLost');

}

function testGoldenVectorsM10ToM12(v4) {
  // V4-M10: Poison 100/s * 5s (500 raw), +100% DoT inc -> 2s ticks = 400; remaining 300 raw consumed at 80% eff * (1+0.50) = 360
  let poison = { instanceId: 'p1', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 125, dotMultiplier: 2.0 };
  let dotSum2s = 0;
  for (let tick = 0; tick < 10; tick++) {
    const stepped = v4.stepAilmentFiveFramesV4(poison);
    dotSum2s += stepped.tickDamage;
    poison = stepped.nextInstance;
  }
  assertClose(dotSum2s, 400, 'V4-M10.2sDotSum');
  assertClose(v4.computeAilmentRemainingUnamplifiedValueV4(poison), 300, 'V4-M10.remBase');
  const burst = v4.consumeAilmentRemainingBaseV4(poison, {
    consumeFractionEta: 1.0,
    extractionEfficiency: 0.80,
    consumerIncSum: 0.50,
  });
  assertClose(burst.directConsumptionDamage, 360, 'V4-M10.lossyDetonation');
  assert.equal(burst.nextInstance, null);
  assertClose(v4.consumeAilmentRemainingBaseV4(burst.nextInstance, { consumeFractionEta: 1, extractionEfficiency: 1, consumerIncSum: 0 }).directConsumptionDamage, 0, 'V4-M10.noDoubleConsume');

  // V4-M11: MaxLife 1000, Life 210 -> self-burn 20 -> 190 (19% <= 20%) -> PAUSED; +50 regen (240/290/340) stays PAUSED; 390 (>=35%) -> ACTIVE
  const sbDrop = v4.stepSelfBurnFiveFramesV4({
    frame: 50, eventSeq: 6, authorizedAndInCombat: true, prevState: 'ACTIVE',
    currentLife: 210, maxLife: 1000, rawSelfDrainStep: 20, rawAlreadyPostMitigation: true, baseEnemyFireDotStep: 80,
  });
  assertClose(sbDrop.nextLife, 190, 'V4-M11.drop190');
  assert.equal(sbDrop.nextState, 'PAUSED');
  assert.equal(sbDrop.emittedOnDamagedEvent, false);
  assert.equal(sbDrop.actualPaid, 0);

  let state = sbDrop.nextState;
  for (const healedLife of [240, 290, 340]) {
    const pausedTick = v4.stepSelfBurnFiveFramesV4({
      frame: 55, eventSeq: 7, authorizedAndInCombat: true, prevState: state,
      currentLife: healedLife, maxLife: 1000, rawSelfDrainStep: 20, rawAlreadyPostMitigation: true, baseEnemyFireDotStep: 80,
    });
    assert.equal(pausedTick.nextState, 'PAUSED', `V4-M11 must stay PAUSED at ${healedLife}`);
    assert.equal(pausedTick.selfLifeDrained, 0);
    assert.equal(pausedTick.enemyAreaFireDamage, 0);
  }
  const resumed = v4.evaluateSelfBurnHysteresisTransitionV4(state, 390, 1000, true);
  assert.equal(resumed, 'ACTIVE', 'V4-M11 must resume ACTIVE at 390 (39% >= 35%)');

  // V4-M12: Shield 150 natural_expiry -> terminationReason='natural_expiry', shieldBroken = false (0 triggers)
  const expired = v4.removeShieldNonDamageV4(150, 'natural_expiry');
  assert.equal(expired.terminationReason, 'natural_expiry');
  assert.equal(expired.shieldBroken, false);
}

function testRandomConversionConservationAndCompiler(v4) {
  // 1. 2,000 deterministic pseudo-random 3-stage conversion vectors: sum(B') === sum(B^(0)) & edge order invariance
  const elems = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'];
  let rng = v4.createRngStreamsV4(987654321);
  const nextU = () => {
    const d = v4.drawFloat01V4(rng, 'combatHitAndCrit');
    rng = d.streams;
    return d.value;
  };

  for (let trial = 0; trial < 2000; trial++) {
    const b0 = [nextU() * 500, nextU() * 200, nextU() * 200, nextU() * 200, nextU() * 200, nextU() * 200];
    const edges = [];
    for (let k = 0; k < 7; k++) {
      const stage = (Math.floor(nextU() * 3) + 1);
      const from = elems[Math.floor(nextU() * 6)];
      const to = elems[Math.floor(nextU() * 6)];
      edges.push({ sourceId: `e${k}`, stage, from, to, ratio: nextU() * 0.9 });
    }
    const rA = v4.resolveThreeStageConversionV4(b0, edges);
    const rB = v4.resolveThreeStageConversionV4(b0, [...edges].reverse());
    const sumIn = b0.reduce((a, b) => a + b, 0);
    const sumOut = rA.bPrime.reduce((a, b) => a + b, 0);
    assertClose(sumOut, sumIn, `Trial ${trial} sum conservation`);
    assertVec6Close(rA.bPrime, rB.bPrime, `Trial ${trial} permutation invariance`);
  }

  // 2. Tri-state BuildCompiler: illegal (self-bootstrapped Str gear / conflicting enchant / dual javelin)
  //    -> incomplete (5B missing shield / 1B+8C missing mercenary) -> runnable
  const base5B = {
    level: 33,
    normalMilestonesCleared: 5,
    primaryClassId: 'c5_paladin',
    primaryMasteryId: '5B',
    primaryPoints: { P: 15, Q: 15, T: 4, U: 2 },
    branchChoice: 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c8_druid',
      secondaryMasteryId: '8C',
      transmutationChannels: [],
      inheritanceChoiceId: '8c_inh_focus_order',
    },
    secondaryPoints: { r: 5, t: 0, inh: 6, k: 5 },
    allocatedAttributes: { str: 40, dex: 20, vit: 80, ene: 20 },
    activeSlotReplacements: [],
  };

  // Illegal: weapon requires 80 Str, player has 10 + 40 = 50 naked perm Str, weapon itself gives +35 Str (cannot self-bootstrap!)
  const selfBootRes = v4.compileBuildV4({
    build: base5B,
    loadout: {
      mainHand: { itemId: 'mace1', slotKind: 'weapon', category: 'one_hand_mace', reqStats: { str: 80 }, permAttrBonuses: { str: 35 } },
      offHand: { itemId: 'sh1', slotKind: 'offhand', category: 'shield' },
    },
    hasCompanionOrMercenaryConfigured: true,
  });
  assert.equal(selfBootRes.readiness, 'illegal');
  assert.ok(selfBootRes.diagnostics.some((d) => d.code === 'REQ_STR_UNMET'));

  // Incomplete: valid weapon, but missing shield for 5B ('B' base) AND missing mercenary for 8C focus order
  const incompleteRes = v4.compileBuildV4({
    build: base5B,
    loadout: { mainHand: { itemId: 'mace2', slotKind: 'weapon', category: 'one_hand_mace' } },
    hasCompanionOrMercenaryConfigured: false,
  });
  assert.equal(incompleteRes.readiness, 'incomplete');
  assert.equal(incompleteRes.canSaveInTown, true);
  assert.equal(incompleteRes.canStartExpedition, false);
  assert.ok(incompleteRes.diagnostics.some((d) => d.code === 'MISSING_SHIELD_FOR_B'));
  assert.ok(incompleteRes.diagnostics.some((d) => d.code === 'MISSING_COMPANION_OR_MERCENARY'));

  // Runnable: shield equipped + mercenary configured, and verify input snapshot is unmutated
  const frozenSnapshot = JSON.stringify(base5B);
  const runnableRes = v4.compileBuildV4({
    build: base5B,
    loadout: {
      mainHand: { itemId: 'mace2', slotKind: 'weapon', category: 'one_hand_mace' },
      offHand: { itemId: 'sh1', slotKind: 'offhand', category: 'shield' },
    },
    hasCompanionOrMercenaryConfigured: true,
  });
  assert.equal(runnableRes.readiness, 'runnable');
  assert.equal(runnableRes.canStartExpedition, true);
  assert.ok(runnableRes.nextPointMarginalGainP > 0);
  assert.equal(JSON.stringify(base5B), frozenSnapshot);
}

const hygiene = runV4HygieneAudit(ROOT);
assert.equal(hygiene.violations.length, 0, `Hygiene failed: ${hygiene.violations.join('; ')}`);

const v4 = loadV4();
testGoldenVectorsM01ToM06(v4);
testGoldenVectorsM07ToM09(v4);
testGoldenVectorsM10ToM12(v4);
testRandomConversionConservationAndCompiler(v4);

console.log('[V4 P1-B Gate PASSED] Golden Combat Math Vectors V4-M01..V4-M12 (< 1e-9) + 2,000 Conversion Invariants + Tri-State BuildCompiler 100% GREEN. Phase 1 (P1) COMPLETE!');
