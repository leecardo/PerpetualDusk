#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M03 Deterministic Gate (`scripts/v47/test_v47_03_m03_mastery_ui_and_dot_loops.mjs`)
 * Verifies:
 *   1. D01 (`2B-L` & `2B-R`): Non-consuming catalysis (`0` ailment_consumed), 4 primary / 3 neighbor stack caps
 *      without evicting external poisons, once-per-root-action catalysis + 55% splash (max 2 neighbors <= 5.5),
 *      `2B-R` corpse detonation preservation, and 10-seed 120s/20s/infinite-mana/FCR guardrails.
 *   2. D02 (`4B` & `4B->2B`): 3-stack `bleed_` cap, pre-commit hit-frame bleed check & strict `>` post-pay safety floor
 *      across L/R & 3 postures (`0` predictable empty life payments), and `4B->2B` 2-stack `septic_poison_` catalysis.
 *   3. D03 (`2b_inh_toxin_extract` & Tactics Sync): All-6-permutation invariance (`80F ignite`, `5F weak`, `115F full`),
 *      short-strong vs long-weak remaining-base selection, non-consuming read before new poison, and kernel/online sync.
 *   4. SK-01 / 5C Rules: Single-channel expertise invariant and 5C 200-mana R-branch 60%-eff cap (`reserved=28`).
 */

import assert from 'node:assert/strict';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import { loadV47CombatApi, runPairedDiagnosticGroupV47 } from './_m01CombatBaselineHelpersV47.mjs';

function makePlagueWorld(api, branchChoice = 'L', enemies = [mkDummyEnemyV46('e_pri', 1e7, 2.0, true)]) {
  const build = mkBuildV46('c2_necromancer', '2B', {
    branchChoice,
    primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
  });
  const w = api.createInitialBattleWorldV4({
    build,
    rng: api.createRngStreamsV4(470301),
    enemies,
    globalFcrPct: 95,
  });
  w.hero.globalIncByElement = [1.0, 0, 0, 0, 1.2, 0];
  w.hero.combatEffects = { ...(w.hero.combatEffects || {}), ailmentMagnitudePct: 40 };
  return w;
}

function testD01PlagueCatalysisAndRightBranch(api) {
  // 1. 0 layers -> Q deals direct mist hit only, 0 catalysis events, 0 ailment_consumed
  const wZero = makePlagueWorld(api, 'L');
  const zeroEvs = [];
  for (let f = 0; f < 25; f++) {
    const out = api.stepFrameV4(wZero, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
    zeroEvs.push(...(out.stage?.events ?? []));
  }
  assert.equal(zeroEvs.filter((e) => e.kind === 'ailment_consumed').length, 0, '2B-L must never consume ailments');
  assert.equal(
    zeroEvs.filter((e) => e.detail === '2b_plague_catalysis').length,
    0,
    '0 poison layers must produce 0 catalysis hits',
  );

  // 2. Cap own primary at 4 without evicting external poison; catalysis preserves layer fields & splashes <= 2 neighbors
  const e0 = mkDummyEnemyV46('e0', 1e7, 2.0, true);
  const e1 = mkDummyEnemyV46('e1', 1e7, 3.2, false);
  const e2 = mkDummyEnemyV46('e2', 1e7, 4.8, false);
  const eFar = mkDummyEnemyV46('eFar', 1e7, 8.5, false);
  const wCap = makePlagueWorld(api, 'L', [e0, e1, e2, eFar]);
  e0.ailments.push({
    instanceId: 'inh_2b_extract_poison_ext',
    element: 'poison',
    unamplifiedBasePerSec: 99,
    remainingFrames: 140,
    dotMultiplier: 1.3,
    tickProgress: 0.4,
  });
  for (let f = 0; f < 65; f++) {
    api.stepFrameV4(wCap, { emitStageProjection: false, choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
  }
  while (wCap.activeAction) {
    api.stepFrameV4(wCap, { emitStageProjection: false, choose: () => null });
  }
  const ownPri = e0.ailments.filter((a) => api.classifyAilmentOriginV47(a) === 'plague_primary');
  assert.equal(ownPri.length, 4, 'Primary plague stacks must cap at 4');
  assert.equal(
    e0.ailments.some((a) => a.instanceId === 'inh_2b_extract_poison_ext'),
    true,
    'External toxin-extract poison must never be evicted by primary plague cap',
  );
  wCap.hero.mana = wCap.hero.maxMana;
  const e1HpPreQ = e1.life;
  const e2HpPreQ = e2.life;
  const eFarHpPreQ = eFar.life;
  const snapIdsBeforeQ = ownPri.map((a) => a.instanceId).sort();
  let catTriggerCount = 0;
  let consumedCount = 0;
  for (let f = 0; f < 30; f++) {
    const preRem = new Map(e0.ailments.map((a) => [a.instanceId, a.remainingFrames]));
    const out = api.stepFrameV4(wCap, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
    const evs = out.stage?.events ?? [];
    consumedCount += evs.filter((e) => e.kind === 'ailment_consumed').length;
    const catEvs = evs.filter((e) => e.detail === '2b_plague_catalysis');
    if (catEvs.length > 0) {
      catTriggerCount += catEvs.length;
      assert.equal(catEvs.length, 1, 'Single root Q must emit 1 catalysis trigger on primary target');
      assert.ok(e1.life < e1HpPreQ && e2.life < e2HpPreQ, '2 in-range neighbors (<= 5.5) must receive catalysis splash');
      assert.equal(eFar.life, eFarHpPreQ, 'Out-of-range enemy (> 5.5) must receive 0 splash');
      for (const id of snapIdsBeforeQ) {
        const after = e0.ailments.find((a) => a.instanceId === id);
        assert.ok(after, `Poison layer ${id} must remain intact after catalysis`);
        assert.ok(after.remainingFrames >= preRem.get(id) - 1, 'Catalysis must not drain remainingFrames beyond 1 natural frame');
      }
      break;
    }
  }
  assert.equal(catTriggerCount, 1, 'Q catalysis must trigger once on primary + splash 2 neighbors');
  assert.equal(consumedCount, 0, 'Zero ailment_consumed events in 2B-L');

  // 3. 2B-R right branch preserves corpse detonation without requiring poison stacks (T spawns artificial corpse -> Q detonates)
  const wRight = makePlagueWorld(api, 'R');
  api.stepFrameV4(wRight, { emitStageProjection: false, choose: (r) => (r('T') ? { slot: 'T', multiplier: 1 } : null) });
  assert.ok(wRight.corpses.length >= 1, '2B-R T must spawn artificial corpse');
  const hpR0 = wRight.enemies[0].life;
  let sawCorpseConsumed = false;
  for (let f = 0; f < 25; f++) {
    api.stepFrameV4(wRight, { emitStageProjection: false });
    if (wRight.corpses.some((c) => c.consumedByEventSeq !== null)) sawCorpseConsumed = true;
  }
  assert.equal(sawCorpseConsumed, true, '2B-R must detonate corpse without requiring poison stacks');
  assert.ok(hpR0 - wRight.enemies[0].life > 500, '2B-R corpse detonation must deal substantial burst damage');
}

function testD01PairedLongFightGuardrails(api) {
  const b3000Def = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: 95 });
  const b3000NoQ = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: 95, qFilter: 'forbid_q' });
  const b3000Inf = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: 95, infiniteMana: true });
  assert.ok(b3000Def.meanDamage > b3000NoQ.meanDamage, `2B-L 3000F (${b3000Def.meanDamage}) must beat forbid-Q (${b3000NoQ.meanDamage})`);
  assert.ok(b3000Def.meanDamage >= 2390892, `2B-L 3000F (${b3000Def.meanDamage}) must not drop below V4.6 baseline 2,390,892`);
  assert.ok(b3000Inf.meanDamage > b3000Def.meanDamage, `Infinite mana (${b3000Inf.meanDamage}) must exceed normal mana (${b3000Def.meanDamage})`);

  const fcr0 = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 500, fcrPct: 0 }).meanDamage;
  const fcr95 = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 500, fcrPct: 95 }).meanDamage;
  const fcr160 = runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 500, fcrPct: 160 }).meanDamage;
  assert.ok(fcr0 < fcr95 && fcr95 < fcr160, `2B-L FCR sweep must be monotonic (${fcr0} < ${fcr95} < ${fcr160})`);
}

function testD02Blood4BAndSepticPair(api) {
  const build4B = mkBuildV46('c4_bloodsworn', '4B', {
    branchChoice: 'L',
    primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
  });
  const w4B = api.createInitialBattleWorldV4({
    build: build4B,
    rng: api.createRngStreamsV4(470302),
    enemies: [mkDummyEnemyV46('e_4b', 1e7, 1.8, true)],
    globalIasPct: 80,
  });
  w4B.enemies[0].ailments = [{
    instanceId: 'bleed_expiring', element: 'phys', unamplifiedBasePerSec: 180, remainingFrames: 2, dotMultiplier: 1.4, tickProgress: 0.2,
  }];
  const hpHero0 = w4B.hero.life;
  api.stepFrameV4(w4B, { emitStageProjection: false, choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  assert.equal(w4B.activeAction, null, '4B Q must be rejected pre-commit when only a 2F expiring bleed exists');
  assert.equal(w4B.hero.life, hpHero0, 'Rejected 4B Q must incur 0 life payment');
  assert.equal(w4B.resourceLedger.length, 0, 'Rejected 4B Q must write 0 ledger entries');

  const sEqBoundary = api.evaluate4BLifePaymentSafetyV47({ currentLife: 456, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(sEqBoundary.postPayLife, 420);
  assert.equal(sEqBoundary.allowed, false, 'postPayLife === safeFloor (42%) must be rejected by strict >');
  const sAboveBoundary = api.evaluate4BLifePaymentSafetyV47({ currentLife: 457, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(sAboveBoundary.allowed, true, 'postPayLife > safeFloor must be allowed');

  const g4B = runPairedDiagnosticGroupV47(api, { classId: 'c4_bloodsworn', masteryId: '4B', frames: 500, iasPct: 80 });
  assert.ok(g4B.meanDamage > 134366, `4B-L 500F (${g4B.meanDamage}) must beat V4.6 baseline (134,366)`);
  assert.ok(g4B.worstMinBleedRemFramesOnQPay >= 15, `Worst bleed rem on Q pay (${g4B.worstMinBleedRemFramesOnQPay}) must be >= 15F`);

  const b4B2B = mkBuildV46('c4_bloodsworn', '4B', {
    branchChoice: 'L',
    primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
    secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2B', resonanceChoiceId: '2b_res_plague', transmutationChannels: [] },
    secondaryPoints: { r: 8, t: 0, inh: 0, k: 10 },
  });
  const wPair = api.createInitialBattleWorldV4({
    build: b4B2B,
    rng: api.createRngStreamsV4(470303),
    enemies: [mkDummyEnemyV46('e_pair', 1e7, 1.8, true)],
    globalIasPct: 80,
  });
  let sawSepticCatalysis = false;
  for (let f = 0; f < 160; f++) {
    const out = api.stepFrameV4(wPair, {});
    if ((out.stage?.events ?? []).some((e) => e.detail === 'keystone_4b_2b_septic_catalysis_hit')) sawSepticCatalysis = true;
    const sep = wPair.enemies[0].ailments.filter((a) => a.instanceId.startsWith('septic_poison_'));
    assert.ok(sep.length <= 2, `septic_poison_ stacks (${sep.length}) must never exceed cap 2`);
  }
  assert.equal(sawSepticCatalysis, true, '4B->2B paid rend must emit keystone_4b_2b_septic_catalysis_hit');
}

function testD03ToxinExtractAndTacticsSync(api) {
  const buildExt = mkBuildV46('c1_elementalist', '1A', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2B', inheritanceChoiceId: '2b_inh_toxin_extract', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
  });
  const mkEntries = () => ({
    ig: { instanceId: 'ignite_80f', element: 'fire', unamplifiedBasePerSec: 600, remainingFrames: 80, dotMultiplier: 1.5 },
    wk: { instanceId: 'poison_5f', element: 'poison', unamplifiedBasePerSec: 240, remainingFrames: 5, dotMultiplier: 1.55 },
    fl: { instanceId: 'poison_115f', element: 'poison', unamplifiedBasePerSec: 240, remainingFrames: 115, dotMultiplier: 1.55 },
  });
  const perms = [
    ['ig', 'wk', 'fl'], ['ig', 'fl', 'wk'], ['wk', 'ig', 'fl'],
    ['wk', 'fl', 'ig'], ['fl', 'ig', 'wk'], ['fl', 'wk', 'ig'],
  ];
  const bursts = perms.map((ord) => {
    const w = api.createInitialBattleWorldV4({
      build: buildExt, rng: api.createRngStreamsV4(470306), enemies: [mkDummyEnemyV46('e_ext', 1e7, 2.0, true)],
    });
    const ent = mkEntries();
    w.enemies[0].ailments = ord.map((k) => ({ ...ent[k] }));
    const hp0 = w.enemies[0].life;
    api.stepFrameV4(w, { emitStageProjection: false, choose: (r) => (r('T') ? { slot: 'T', multiplier: 1 } : null) });
    assert.equal(w.enemies[0].ailments.some((a) => a.instanceId === 'poison_115f' && a.remainingFrames >= 114), true, 'Original poison must not be consumed');
    return Math.round(hp0 - w.enemies[0].life);
  });
  assert.equal(new Set(bursts).size, 1, `All 6 permutations must yield identical burst, got ${JSON.stringify(bursts)}`);
  assert.ok(bursts[0] >= 700, `Toxin Extract must pick 115F poison (got ${bursts[0]})`);

  const picked = api.selectBestToxinExtractLayerV47([
    { instanceId: 'long_weak', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 150, dotMultiplier: 1 },
    { instanceId: 'short_strong', element: 'poison', unamplifiedBasePerSec: 900, remainingFrames: 25, dotMultiplier: 1 },
  ]);
  assert.equal(picked?.selected?.instanceId, 'short_strong');

  const w2B = makePlagueWorld(api, 'L');
  const pools2B = api.evaluateSkillPoolsV4(w2B.build, w2B.hero.softSkills);
  const st2B = api.evaluate2BLTacticalStateV47(w2B, pools2B, 'balanced');
  const snap2B = api.captureLiveMasteryTacticalSnapV43(w2B, { gambitPreset: 'balanced', hero: {}, enemies: [{ hp: 1e7 }] }, {});
  assert.equal(st2B.readyForCatalysis, false);
  assert.equal(st2B.reasonZh, '正在补毒');
  assert.equal(snap2B.dotSnapV47?.plagueReady?.balanced, false);
  assert.equal(snap2B.dotSnapV47?.reasonByPosture?.balanced, '正在补毒');
}

function testSk01And5CReservationRules(api) {
  assert.equal(api.canRouteHaveSecondTransmuteChannelV47({ secondary: { kind: 'class_expertise', transmutationChannels: [] } }, 3), false);
  assert.equal(api.canRouteHaveSecondTransmuteChannelV47({ secondary: { kind: 'dual_class', transmutationChannels: [] } }, 1), false);
  assert.equal(api.canRouteHaveSecondTransmuteChannelV47({ secondary: { kind: 'dual_class', transmutationChannels: [] } }, 2), true);
  assert.equal(api.formatSecondaryModeLabelV47({ secondary: { kind: 'class_expertise', transmutationChannels: [] } }), '本职精研');
  assert.equal(api.formatSecondaryModeLabelV47({ secondary: { kind: 'dual_class', transmutationChannels: [] } }, '死灵法师'), '跨职双修 · 死灵法师');
  assert.equal(api.formatSecondaryModeLabelV47({ secondary: { kind: 'none', transmutationChannels: [] } }), '未选副专精');

  const res5C = api.preview5CAuraReservationV47({ maxMana: 200, nominalReserveRatio: 0.35, reservationEfficiency: 0.75 });
  assert.equal(res5C.effectiveEfficiency, 0.60);
  assert.equal(res5C.reservedMana, 28);
  assert.equal(res5C.usableMana, 172);
  assert.equal(res5C.nominalReserveRatio, 0.35);
}

function main() {
  const { api, cleanup } = loadV47CombatApi();
  try {
    testD01PlagueCatalysisAndRightBranch(api);
    testD01PairedLongFightGuardrails(api);
    testD02Blood4BAndSepticPair(api);
    testD03ToxinExtractAndTacticsSync(api);
    testSk01And5CReservationRules(api);
    console.log('[V4.7-M03 Gate GREEN] D01 non-consuming plague catalysis + D02 4B pre-commit safety/bleed prediction + D03 permutation-invariant toxin extract + SK-01/5C pure projections ALL PASSED.');
  } finally {
    cleanup();
  }
}

main();
