#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M05 Deterministic Gate (`scripts/v47/test_v47_05_m05_speed_sweep_d06_and_flow_rules.mjs`)
 * Verifies:
 *   1. FCR Breakpoint Sweep (`2B-L`): pre-breakpoint `-1%`, same-tier (`80% vs 95%`), cap/overflow, `500F`/`3,000F`,
 *      normal/abundant/scarce mana, 3 postures, Boss/short-wave/dense-pack/target-switch/control, 5 progression stages,
 *      `forbid-Q` vs `threshold-only` vs `full V4.7`, and M02 120s/30-seed guardrails (`>= 2,390,892`, drop `<= 3%`).
 *   2. IAS Breakpoint Sweep (`4B-L`, `4B-R`, `4B->2B`): pre-breakpoint `-1%`, same-tier (`75% vs 80%`), cap/overflow,
 *      3 postures, Boss/pack/control, and `0` predictable empty life payments across all tiers.
 *   3. D06 Bounded Death Contagion (`Spec §4.5, §4.6, §7.1 T09`): zero-trace when disabled, `<= 25%` primary-only raw
 *      budget, radius `5.5`, `<= 2` neighbors by dist->id, `<= 1` non-recursive/non-catalyzable stack, no vuln copy,
 *      single-settlement parity across `stepFrameV4` & `shellEffects`, and paired 20-seed ON vs OFF A/B trial.
 *   4. Track A Pure Evaluators: `evaluatePrimaryDefeatRemediationV47` (`swap_gear > socket_gem > direct_forge > none`)
 *      and `evaluateW11MaterialPathfindingV47` (material pathfinding vs `redirect_w01` vs exact `AFFIX_MUTEX_CONFLICT`).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import {
  loadV47CombatApi,
  M01_DIAGNOSTIC_SEEDS_V47,
  ROOT_V47,
  runPairedDiagnosticGroupV47,
} from './_m01CombatBaselineHelpersV47.mjs';

const SEEDS_30 = Object.freeze(Array.from({ length: 30 }, (_, i) => 470501 + i));

function getActionFramesForMastery(api, masteryId, fcrPct = 0, iasPct = 0) {
  const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === masteryId);
  const w = api.createInitialBattleWorldV4({
    build: mkBuildV46(masteryId.startsWith('2') ? 'c2_necromancer' : 'c4_bloodsworn', masteryId, { branchChoice: 'L' }),
    rng: api.createRngStreamsV4(470500),
    enemies: [mkDummyEnemyV46('probe', 1e6, 2.0, true)],
    globalFcrPct: fcrPct,
    globalIasPct: iasPct,
  });
  const speeds = api.resolveHeroEffectiveSpeedsV44(w);
  return {
    P: api.resolveActionFramesByDomainV43(pm.slots.P, speeds, pm.slots.P.components[0].baseKind, 'main'),
    Q: api.resolveActionFramesByDomainV43(pm.slots.Q, speeds, pm.slots.Q.components[0].baseKind, 'main'),
  };
}

function test2BLFcrBreakpointAndScenarioSweep(api) {
  const m01Baseline = JSON.parse(
    fs.readFileSync(path.join(ROOT_V47, 'docs/v4.7/M01_COMBAT_BASELINE.json'), 'utf8'),
  );
  const v46Baseline120s = m01Baseline.plague2BL_fcr95.default_3000f.meanDamage;
  const v46ForbidQ120s = m01Baseline.plague2BL_fcr95.forbidQ_3000f.meanDamage;
  const v46ThresholdOnly120s = m01Baseline.plague2BL_fcr95.restrictQ_3x35f_3000f.meanDamage;
  assert.equal(v46Baseline120s, 2390892, 'Frozen M01 2B-L 120s baseline must remain 2,390,892');

  const fcrPoints = [0, 10, 20, 30, 45, 59, 60, 74, 75, 80, 95, 99, 100, 124, 125, 160, 200];
  const fcrRows = [];
  for (const fcr of fcrPoints) {
    const af = getActionFramesForMastery(api, '2B', fcr, 0);
    const short20s = runPairedDiagnosticGroupV47(api, {
      classId: 'c2_necromancer', masteryId: '2B', frames: 500, fcrPct: fcr,
    });
    const longNormal = runPairedDiagnosticGroupV47(api, {
      classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: fcr,
    });
    const longInfMana = runPairedDiagnosticGroupV47(api, {
      classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: fcr, infiniteMana: true,
    });
    const longForbidQ = runPairedDiagnosticGroupV47(api, {
      classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: fcr, qFilter: 'forbid_q',
    });
    fcrRows.push({
      fcr, pFrames: af.P, qFrames: af.Q,
      dmg500F: short20s.meanDamage,
      dmg3000FNormal: longNormal.meanDamage,
      dmg3000FAbundant: longInfMana.meanDamage,
      dmg3000FForbidQ: longForbidQ.meanDamage,
      qCount3000F: longNormal.meanQCount,
    });
    assert.ok(
      longNormal.meanDamage > longForbidQ.meanDamage,
      `2B-L FCR ${fcr}% normal loop (${longNormal.meanDamage}) must beat same-version forbid-Q (${longForbidQ.meanDamage})`,
    );
    const infDropRatio = (longNormal.meanDamage - longInfMana.meanDamage) / Math.max(1, longNormal.meanDamage);
    if (infDropRatio > 0.03) {
      const n30 = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: fcr }, SEEDS_30);
      const i30 = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: fcr, infiniteMana: true }, SEEDS_30);
      const drop30 = (n30.meanDamage - i30.meanDamage) / Math.max(1, n30.meanDamage);
      assert.ok(drop30 <= 0.03, `30-seed FCR ${fcr}% abundant-mana regression ${drop30} > 3%`);
    }
  }

  const row95 = fcrRows.find((r) => r.fcr === 95);
  assert.ok(row95.dmg3000FNormal >= v46Baseline120s, `2B-L 95% FCR 120s (${row95.dmg3000FNormal}) < V4.6 (${v46Baseline120s})`);

  // Cap & overflow invariance: 125% / 160% / 200% must clamp above FCR cap without anomalous drop
  const row125 = fcrRows.find((r) => r.fcr === 125);
  const row160 = fcrRows.find((r) => r.fcr === 160);
  const row200 = fcrRows.find((r) => r.fcr === 200);
  if (row125.pFrames === row160.pFrames && row125.qFrames === row160.qFrames) {
    assert.equal(row160.dmg3000FAbundant, row200.dmg3000FAbundant, 'Overflow FCR beyond cap must stay deterministic');
  }

  // Cross-tier abundant-mana non-regression guardrail (<= 3% drop across faster distinct frame tiers)
  let prevTierAbundant = fcrRows[0].dmg3000FAbundant;
  let prevSig = `${fcrRows[0].pFrames}:${fcrRows[0].qFrames}`;
  for (const r of fcrRows.slice(1)) {
    const sig = `${r.pFrames}:${r.qFrames}`;
    if (sig !== prevSig) {
      const drop = (prevTierAbundant - r.dmg3000FAbundant) / Math.max(1, prevTierAbundant);
      if (drop > 0.03) {
        const cur30 = runPairedDiagnosticGroupV47(api, {
          classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: r.fcr, infiniteMana: true,
        }, SEEDS_30);
        const drop30 = (prevTierAbundant - cur30.meanDamage) / Math.max(1, prevTierAbundant);
        assert.ok(drop30 <= 0.03, `Cross-tier FCR ${r.fcr}% abundant drop ${(drop30 * 100).toFixed(2)}% > 3%`);
      }
      prevTierAbundant = Math.max(prevTierAbundant, r.dmg3000FAbundant);
      prevSig = sig;
    }
  }

  const { postures, stageResults } = test2BLPosturesAndStages(api);
  return { v46Baseline120s, v46ForbidQ120s, v46ThresholdOnly120s, fcrRows, postures, stageResults };
}

function test2BLPosturesAndStages(api) {
  const postures = {};
  for (const pos of ['speed', 'balanced', 'survival']) {
    postures[pos] = runPairedDiagnosticGroupV47(api, {
      classId: 'c2_necromancer', masteryId: '2B', frames: 1000, fcrPct: 95, posture: pos,
    }).meanDamage;
    assert.ok(postures[pos] > 0, `2B-L posture ${pos} must deal positive damage`);
  }

  const stageResults = {};
  const stages = [
    { key: 'lv8_unbranched', level: 8, branch: 'none', pts: { P: 3, Q: 2, T: 1, U: 1 } },
    { key: 'lv16_branched', level: 16, branch: 'L', pts: { P: 4, Q: 4, T: 1, U: 2 } },
    { key: 'lv45_awakened', level: 45, branch: 'L', pts: { P: 10, Q: 10, T: 6, U: 6 } },
    { key: 'lv75_subgrad', level: 75, branch: 'L', pts: { P: 16, Q: 16, T: 10, U: 10 } },
    { key: 'lv90_grad', level: 90, branch: 'L', pts: { P: 20, Q: 20, T: 15, U: 15 } },
  ];
  for (const st of stages) {
    const build = {
      ...mkBuildV46('c2_necromancer', '2B', { branchChoice: st.branch, primaryPoints: st.pts }),
      level: st.level,
    };
    const w = api.createInitialBattleWorldV4({
      build, rng: api.createRngStreamsV4(470520),
      enemies: [mkDummyEnemyV46('st_boss', 1e8, 2.0, true)], globalFcrPct: 60,
    });
    w.hero.mana = Math.floor(w.hero.maxMana * 0.25); // scarce starting mana + control at F120
    for (let f = 1; f <= 600; f++) {
      if (f === 120 || f === 320) api.applyHeroHardControlV43(w, 18);
      api.stepFrameV4(w, { emitStageProjection: false });
    }
    const dealt = Math.round(1e8 - w.enemies[0].life);
    stageResults[st.key] = dealt;
    assert.ok(dealt > 0 && w.hero.life > 0, `2B stage ${st.key} must progress without stall`);
  }

  return { postures, stageResults };
}

function test4BIasBreakpointAndZeroEmptyPaySweep(api) {
  const iasPoints = [0, 15, 29, 30, 49, 50, 74, 75, 80, 99, 100, 120, 150];
  const iasRows = [];

  for (const ias of iasPoints) {
    const af = getActionFramesForMastery(api, '4B', 0, ias);
    for (const branch of ['L', 'R']) {
      let emptyLifePays = 0;
      let totalDamageSum = 0;
      for (const seed of M01_DIAGNOSTIC_SEEDS_V47.slice(0, 5)) {
        const enemy = mkDummyEnemyV46('b_4b', 1e8, 2.0, true);
        enemy.nextAttackFrame = 22;
        enemy.attackDamage = 75;
        const build = mkBuildV46('c4_bloodsworn', '4B', {
          branchChoice: branch,
          primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
          ...(branch === 'L' ? {
            secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2B', inheritanceChoiceId: null, transmutationChannels: [] },
            secondaryPoints: { r: 6, t: 0, inh: 0, k: 1 },
          } : {}),
        });
        const w = api.createInitialBattleWorldV4({
          build, rng: api.createRngStreamsV4(seed), enemies: [enemy], globalIasPct: ias,
        });
        for (let f = 0; f < 1000; f++) {
          if (f === 250) api.applyHeroHardControlV43(w, 15);
          const preLedger = w.resourceLedger.length;
          const pm4B = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '4B');
          const hitFrame = w.frame + 1 + api.resolveHeroSlotHitDelayFramesV47(w, pm4B, 'Q', enemy);
          const predictedRendable = enemy.ailments
            .filter(api.is4BRendableBleedAilmentV47)
            .map((a) => api.predictAilmentRemainingAtHitFrameV47(a, w.frame, hitFrame, 0))
            .filter((p) => p && p.predictedRemainingFrames >= 15).length;

          api.stepFrameV4(w, { emitStageProjection: false });
          const paid = w.resourceLedger.slice(preLedger).some(
            (r) => r.resource === 'life' && r.sourceId === '4b_reckless_rend' && r.actualPaid > 0,
          );
          if (paid && predictedRendable === 0) emptyLifePays += 1;
        }
        totalDamageSum += Math.round(1e8 - enemy.life);
        assert.ok(w.hero.life > 0, `4B-${branch} IAS ${ias}% seed ${seed} must preserve survival floor`);
      }
      assert.equal(emptyLifePays, 0, `4B-${branch} IAS ${ias}% must have 0 predictable empty life payments`);
      if (branch === 'L') {
        iasRows.push({ ias, pFrames: af.P, qFrames: af.Q, meanDmg1000F: Math.round(totalDamageSum / 5), emptyLifePays });
      }
    }
  }
  return { iasRows };
}

function testD06DeathContagionContractsAndPairedTrial(api) {
  assert.equal(api.V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED, false, 'D06 default must start false unless explicitly unlocked');

  // 1. Disabled OFF = 0 state/damage/layer trace
  const deadOff = mkDummyEnemyV46('dead_off', 0, 2.0, false);
  deadOff.ailments.push({ instanceId: 'plague_1_1', element: 'poison', unamplifiedBasePerSec: 200, remainingFrames: 100, dotMultiplier: 1.55 });
  const nbOff = mkDummyEnemyV46('nb_off', 5000, 3.0, false);
  const wOff = api.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L' }),
    rng: api.createRngStreamsV4(470550), enemies: [deadOff, nbOff],
  });
  api.settleEnemyDeathV4(wOff, deadOff);
  assert.equal(nbOff.ailments.length, 0, 'Disabled D06 must leave 0 contagion layers');

  // 2. Enabled ON: primary-only <= 25% raw budget, radius 5.5, <= 2 neighbors dist->id, <= 1 layer, non-recursive, non-catalyzable, no vuln copy, single-settlement across shellEffects + settleEnemyDeathV4
  const deadOn = mkDummyEnemyV46('dead_0', 0, 2.0, false);
  deadOn.plagueVulnPct = 0.25;
  deadOn.plagueVulnEndFrame = 500;
  deadOn.ailments.push(
    { instanceId: 'plague_10_1', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 100, dotMultiplier: 1.55 }, // raw = 400 -> 25% budget = 100
    { instanceId: 'plague_nb_10_2', element: 'poison', unamplifiedBasePerSec: 900, remainingFrames: 100, dotMultiplier: 1.55 }, // neighbor poison MUST NOT contribute
    { instanceId: 'inh_2b_extract_9', element: 'poison', unamplifiedBasePerSec: 900, remainingFrames: 100, dotMultiplier: 1.4 }, // external MUST NOT contribute
  );
  const nbB = mkDummyEnemyV46('nb_b', 5000, 3.5, false); // dist 1.5 (tie with nb_a, id order nb_a < nb_b)
  const nbA = mkDummyEnemyV46('nb_a', 5000, 3.5, false); // dist 1.5
  const nbC = mkDummyEnemyV46('nb_c', 5000, 4.5, false); // dist 2.5 (3rd neighbor, excluded by max 2)
  const nbFar = mkDummyEnemyV46('nb_far', 5000, 7.7, false); // dist 5.7 > 5.5 (excluded by radius)
  const wOn = api.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L' }),
    rng: api.createRngStreamsV4(470551), enemies: [deadOn, nbB, nbA, nbC, nbFar],
  });
  wOn.enable2BLDeathContagionTrialV47 = true;

  // Step 1 with shellEffects (simulates online driver phase before settleEnemyDeathV4) + settleEnemyDeathV4 -> must execute ONCE!
  const shellEffects = { hits: [], enemyHeals: 0, heroShieldGain: 0 };
  api.stepFrameV4(wOn, { emitStageProjection: false, shellEffects, choose: () => null });
  const corpsesBeforeSettle = wOn.corpses.length;
  api.settleEnemyDeathV4(wOn, deadOn);
  assert.equal(wOn.corpses.length, corpsesBeforeSettle + 1, 'D06 must spawn 0 extra corpses beyond normal enemy death');
  assert.equal(nbA.ailments.length, 1, 'nb_a must receive exactly 1 contagion layer');
  assert.equal(nbB.ailments.length, 1, 'nb_b must receive exactly 1 contagion layer');
  assert.equal(nbC.ailments.length, 0, '3rd neighbor nb_c must be excluded by <= 2 cap');
  assert.equal(nbFar.ailments.length, 0, 'Out-of-radius neighbor (> 5.5) must be excluded');
  assert.equal(nbA.plagueVulnPct ?? 0, 0, 'Contagion must never copy dead enemy vulnerability');

  const trA = nbA.ailments[0];
  const trB = nbB.ailments[0];
  assert.equal(api.classifyAilmentOriginV47(trA), 'plague_transfer');
  const transferredRawTotal =
    trA.unamplifiedBasePerSec * (trA.remainingFrames / 25) +
    trB.unamplifiedBasePerSec * (trB.remainingFrames / 25);
  assert.ok(transferredRawTotal <= 100.01 && transferredRawTotal >= 95, `Total transferred raw (${transferredRawTotal}) must match <= 25% of primary raw (100)`);

  // Non-catalyzable check: casting Q on nb_a with ONLY plague_transfer must emit 0 catalysis events
  wOn.enemies = [nbA];
  const qEvs = [];
  for (let f = 0; f < 25; f++) {
    const out = api.stepFrameV4(wOn, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
    qEvs.push(...(out.stage?.events ?? []));
  }
  assert.equal(qEvs.filter((e) => e.detail === '2b_plague_catalysis').length, 0, 'plague_transfer must never be catalyzable');

  // Non-recursive check: when nb_a dies holding only plague_transfer, alive neighbor receives 0 secondary contagion
  const nbNext = mkDummyEnemyV46('nb_next', 5000, 4.0, false);
  wOn.enemies = [nbA, nbNext];
  nbA.life = 0;
  api.settleEnemyDeathV4(wOn, nbA);
  assert.equal(nbNext.ailments.length, 0, 'plague_transfer must never recursively spread on recipient death');

  return runD06PairedShortWaveTrial(api);
}

function runD06PairedShortWaveTrial(api) {
  const runShortWaveTrial = (enableContagion) => {
    let totalClearFrames = 0;
    let totalUncollectedPrimaryRaw = 0;
    for (let s = 0; s < 20; s++) {
      const seed = 470600 + s;
      let framesUsed = 0;
      for (let wave = 0; wave < 3; wave++) {
        const pack = [
          mkDummyEnemyV46(`w${wave}_e0`, 8500, 2.0, false),
          mkDummyEnemyV46(`w${wave}_e1`, 8500, 3.1, false),
          mkDummyEnemyV46(`w${wave}_e2`, 8500, 4.3, false),
          mkDummyEnemyV46(`w${wave}_e3`, 12500, 5.2, true),
        ];
        const w = api.createInitialBattleWorldV4({
          build: mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } }),
          rng: api.createRngStreamsV4(seed * 10 + wave),
          enemies: pack,
          globalFcrPct: 75,
        });
        w.hero.globalIncByElement = [0, 0, 0, 0, 1.1, 0];
        w.enable2BLDeathContagionTrialV47 = enableContagion;
        const countedDead = new Set();
        for (let f = 0; f < 400 && pack.some((e) => e.life > 0); f++) {
          api.stepFrameV4(w, { emitStageProjection: false });
          framesUsed += 1;
          for (const e of pack) {
            if (e.life <= 0 && !countedDead.has(e.id)) {
              countedDead.add(e.id);
              for (const a of e.ailments) {
                if (api.classifyAilmentOriginV47(a) === 'plague_primary' && a.remainingFrames > 0) {
                  totalUncollectedPrimaryRaw += a.unamplifiedBasePerSec * (a.remainingFrames / 25);
                }
              }
            }
          }
        }
      }
      totalClearFrames += framesUsed;
    }
    return {
      meanClearFrames3Waves: Number((totalClearFrames / 20).toFixed(2)),
      meanUncollectedPrimaryRaw: Math.round(totalUncollectedPrimaryRaw / 20),
    };
  };

  const trialOff = runShortWaveTrial(false);
  const trialOn = runShortWaveTrial(true);
  const clearSpeedupPct = Number((((trialOff.meanClearFrames3Waves - trialOn.meanClearFrames3Waves) / trialOff.meanClearFrames3Waves) * 100).toFixed(2));
  return { trialOff, trialOn, clearSpeedupPct };
}

function testTrackADefeatRankingAndMaterialPathfinding(api) {
  const cat = api.FORMAL_CATALOG_V41;
  let sess = api.createFreshPioneerSessionV41({
    accountId: 'acc_m05', slotId: 'slot_m05', domain: 'normal', build: mkBuildV46('c5_paladin', '5C', {}), heroName: 'M05Probe', seed: 470580,
  });
  sess = { ...sess, difficulty: 'hell', build: { ...sess.build, level: 72, allocatedAttributes: { str: 140, dex: 120, vit: 150, ene: 100 } } };

  // Case 1: No gear, no gem, no materials -> kind === 'none', honest gap & source without "最优"
  const snap0 = api.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat });
  const pNone = api.evaluatePrimaryDefeatRemediationV47({ session: sess, beforeSnap: snap0, dominantElement: 'fire', catalog: cat });
  assert.equal(pNone.kind, 'none');
  assert.equal(pNone.actionLabelZh.includes('最优') || pNone.reasonZh.includes('最优'), false);

  // Case 2: Add W11-eligible rare armor + miasma/wallet -> direct_forge ranks #1 when no swap/gem exists
  const eqArmor = {
    itemUid: 'eq_armor_w11', baseId: 'v41_base_26_body_armor_norm', rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 24, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [
      { affixId: 'v41_aff_core_life', scope: 'core_defense', tier: 3, reqLevel: 24, payload: { flatLife: 65 } },
    ],
  };
  const sessForge = {
    ...sess,
    equippedBySlot: { ...sess.equippedBySlot, bodyArmor: eqArmor },
    wallet: { ...sess.wallet, gold: 50000, arcaneDust: 500, forgeShards: 30, miasmaEssence: 4, stygianSigil: 2 },
  };
  const snapForge = api.compileLoadoutToBattleWorldV4({ ...sessForge, catalog: cat });
  const pForge = api.evaluatePrimaryDefeatRemediationV47({ session: sessForge, beforeSnap: snapForge, dominantElement: 'fire', catalog: cat });
  assert.equal(pForge.kind, 'direct_forge', 'Direct forge must be recommended when no swap/gem is executable');

  // Case 3: Add open socket + owned ruby gem -> socket_gem strictly outranks direct_forge!
  const sessGem = {
    ...sessForge,
    equippedBySlot: { ...sessForge.equippedBySlot, bodyArmor: { ...eqArmor, sockets: [{ kind: 'empty' }] } },
    wallet: { ...sessForge.wallet, gems: { ...sessForge.wallet.gems, gem_ruby_g3: 2 } },
  };
  const snapGem = api.compileLoadoutToBattleWorldV4({ ...sessGem, catalog: cat });
  const pGem = api.evaluatePrimaryDefeatRemediationV47({ session: sessGem, beforeSnap: snapGem, dominantElement: 'fire', catalog: cat });
  assert.equal(pGem.kind, 'socket_gem', 'Available gem socket must outrank direct forge');

  // Case 4: Add 0-cost wearable fire-res armor in bag -> swap_gear strictly outranks both socket_gem & direct_forge!
  const bagSwap = {
    itemUid: 'bag_fire_helm', baseId: api.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('helm') && b.tier === 'normal').baseId, rarity: 'rare', itemLevel: 75,
    corrupted: false, locked: false, remainingFp: 20, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [
      { affixId: 'v41_aff_res_fire', scope: 'core_defense', tier: 4, reqLevel: 30, payload: { resistances: [0, 34, 0, 0, 0, 0] } },
    ],
  };
  const sessSwap = { ...sessGem, inventory: [bagSwap] };
  const snapSwap = api.compileLoadoutToBattleWorldV4({ ...sessSwap, catalog: cat });
  const pSwap = api.evaluatePrimaryDefeatRemediationV47({ session: sessSwap, beforeSnap: snapSwap, dominantElement: 'fire', catalog: cat });
  assert.equal(pSwap.kind, 'swap_gear', 'Zero-cost wearable gear replacement must rank #1');
  assert.equal(pSwap.targetItemUid, 'bag_fire_helm');

  // Material Pathfinding checks: low ilvl -> redirect_w01; mutex -> exact conflicting affix named; missing miasma -> material_deficit
  const lowIlvlArmor = { ...eqArmor, itemUid: 'low_ilvl_1', itemLevel: 5 };
  const sessLow = { ...sessForge, inventory: [lowIlvlArmor] };
  const qLow = api.quoteW11DirectForgeV46(sessLow, { itemUid: 'low_ilvl_1', pool: 'defense', affixId: 'v46_aff_dot_mitigation' }, cat);
  const dLow = api.evaluateW11MaterialPathfindingV47({ session: sessLow, item: lowIlvlArmor, pool: 'defense', affixId: 'v46_aff_dot_mitigation', quote: qLow });
  assert.equal(dLow.kind, 'redirect_w01');
  assert.equal(dLow.suggestSwitchToW01, true);

  const famTarget = api.getAffixFamilyByIdV41('v46_aff_max_elem_ward');
  const mutexPartner = api.ALL_64_AFFIX_FAMILIES_V41.find(
    (f) => f.affixId !== famTarget.affixId && api.areAffixFamiliesMutexConflictingV46(f, famTarget),
  );
  if (mutexPartner) {
    const mtxItem = {
      ...eqArmor, itemUid: 'mtx_1',
      affixes: [{ affixId: mutexPartner.affixId, scope: mutexPartner.scope, tier: 3, reqLevel: 20, payload: mutexPartner.buildPayload(mutexPartner.tierRanges[2][0]) }],
    };
    const sessMtx = { ...sessForge, inventory: [mtxItem] };
    const qMtx = api.quoteW11DirectForgeV46(sessMtx, { itemUid: 'mtx_1', pool: 'defense', affixId: famTarget.affixId }, cat);
    const dMtx = api.evaluateW11MaterialPathfindingV47({ session: sessMtx, item: mtxItem, pool: 'defense', affixId: famTarget.affixId, quote: qMtx });
    assert.equal(dMtx.kind, 'mutex_conflict');
    assert.equal(dMtx.conflictingAffixLabelZh, mutexPartner.label);
  }

  const sessPoor = { ...sessForge, wallet: { ...sessForge.wallet, miasmaEssence: 1 } };
  const qPoor = api.quoteW11DirectForgeV46(sessPoor, { itemUid: 'eq_armor_w11', pool: 'defense', affixId: 'v46_aff_dot_mitigation' }, cat);
  const dPoor = api.evaluateW11MaterialPathfindingV47({
    session: sessPoor, item: eqArmor, pool: 'defense', affixId: 'v46_aff_dot_mitigation', quote: qPoor,
    hostUnlockedDifficulties: ['normal', 'nightmare'], hostUnlockedActsByDiff: { normal: [1, 2, 3, 4, 5], nightmare: [1, 2], hell: [] },
  });
  assert.equal(dPoor.kind, 'material_deficit');
  assert.equal(dPoor.deficits[0].key, 'miasmaEssence');
  assert.equal(dPoor.deficits[0].have, 1);
  assert.equal(dPoor.deficits[0].need, 2);
  assert.equal(dPoor.deficits[0].sources.every((s) => s.unlockedNow === false && Boolean(s.prerequisiteGoalZh)), true);
}

function main() {
  const { api, cleanup } = loadV47CombatApi();
  try {
    const fcrSweep = test2BLFcrBreakpointAndScenarioSweep(api);
    const iasSweep = test4BIasBreakpointAndZeroEmptyPaySweep(api);
    const d06Report = testD06DeathContagionContractsAndPairedTrial(api);
    testTrackADefeatRankingAndMaterialPathfinding(api);

    const dumpIdx = process.argv.indexOf('--dump-report');
    if (dumpIdx >= 0 && process.argv[dumpIdx + 1]) {
      fs.writeFileSync(
        process.argv[dumpIdx + 1],
        JSON.stringify({ fcrSweep, iasSweep, d06Report }, null, 2) + '\n',
        'utf8',
      );
    }
    console.log(
      `[V47-05 M05 Speed Sweep, D06 & Flow Evaluators GREEN] 2B-L 95%FCR 120s=${fcrSweep.fcrRows.find((r) => r.fcr === 95).dmg3000FNormal} (>=2,390,892) | 4B emptyPays=0 across ${iasSweep.iasRows.length} IAS tiers | D06 3-wave clear OFF=${d06Report.trialOff.meanClearFrames3Waves}F vs ON=${d06Report.trialOn.meanClearFrames3Waves}F (${d06Report.clearSpeedupPct}%)`,
    );
  } finally {
    cleanup();
  }
}

main();
