#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M06 Deterministic Core Gate (`scripts/v47/test_v47_06_m06_stage_aggregator_offline_and_pages.mjs`)
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import { ROOT_V47 } from './_m01CombatBaselineHelpersV47.mjs';

function loadM06Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v47-m06-'));
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  const out = join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT_V47,
      contents: `
        export * from './src/core-sim/v4/index';
        export { stepEnemyAilmentsV4 } from './src/core-sim/v4/runtime/frameAilmentAndDefenseV43';
        export * from './src/render-stage/skillVisuals';
        export * from './src/render-stage/v47StageFeedbackAggregator';
      `,
    },
  });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function testAll21MasterySummariesAndArchiveStates(api) {
  const all21 = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.map((m) => m.masteryId);
  assert.equal(all21.length, 21, 'Must have 21 primary masteries');

  const seenSentences = new Set();
  for (const mId of all21) {
    const info = api.getSingleMasteryPlaystyleOneLinerV47(mId);
    assert.ok(info.oneLinePlaystyleZh.length >= 16 && info.oneLinePlaystyleZh.length <= 64, `${mId} summary length`);
    assert.ok(!/\b(FCR|IAS|safeFloor)\b/.test(info.oneLinePlaystyleZh), `${mId} must not leak raw symbols`);
    seenSentences.add(info.oneLinePlaystyleZh);
  }
  assert.equal(seenSentences.size, 21, 'All 21 masteries must have distinct 1-sentence summaries');

  const classKeys = Object.keys(api.HOST_CLASS_ROUTE_TO_MASTERY_V47);
  assert.equal(classKeys.length, 8);
  const coveredFromCampfire = classKeys.flatMap((ck) =>
    api.getClassMasteriesPlaystyleRowsV47(ck, 'A').map((r) => r.masteryId),
  );
  assert.deepEqual([...coveredFromCampfire].sort(), [...all21].sort(), 'Campfire 8 classes must cover all 21 masteries');

  assert.ok(api.ARCHIVE_DOMAIN_BOUNDARY_HEADLINE_ZH_V47.includes('完全隔离'));
  const kinds = api.ARCHIVE_LIFECYCLE_STATES_V47.map((s) => s.kind);
  assert.deepEqual(kinds, ['import_overwrite', 'lease_readonly', 'crash_recovery', 'slot_delete', 'expert_permadeath']);
}

function testOfflineFourReasonSplit(api) {
  const base = {
    qualificationStatus: 'locked', completedRounds: 1, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, isHeroFallenExpert: false, isDefeatHold: false,
    hasActiveRealmEncounter: false, isStorageFull: false, hasWriteLease: true,
    lastSettledWaves: 0, lastRareOrUniqueDrops: 0,
  };
  const unqual = api.evaluateOfflineFourReasonDiagnosisV47(base);
  assert.equal(unqual.primaryCategory, 'unqualified');
  assert.equal(unqual.cards.length, 4);
  assert.ok(unqual.cards[0].detailZh.includes('45 波') && unqual.cards[0].detailZh.includes('最近完整 5 波'));
  const unqualNm = api.evaluateOfflineFourReasonDiagnosisV47({ ...base, difficulty: 'nightmare' });
  assert.ok(unqualNm.cards[0].detailZh.includes('15 波') && unqualNm.cards[0].detailZh.includes('最近完整 5 波'));

  const frozen = api.evaluateOfflineFourReasonDiagnosisV47({
    ...base, qualificationStatus: 'unlocked', completedRounds: 3, isStorageFull: true, lastSettledWaves: 10,
  });
  assert.equal(frozen.primaryCategory, 'frozen');
  assert.equal(frozen.cards.find((c) => c.category === 'frozen').active, true);

  const nonProd = api.evaluateOfflineFourReasonDiagnosisV47({
    ...base, qualificationStatus: 'unlocked', completedRounds: 3, difficulty: 'normal', lastSettledWaves: 8,
  });
  assert.equal(nonProd.primaryCategory, 'source_non_producing');

  const rngZero = api.evaluateOfflineFourReasonDiagnosisV47({
    ...base, qualificationStatus: 'unlocked', completedRounds: 3, lastSettledWaves: 12,
  });
  assert.equal(rngZero.primaryCategory, 'rng_zero_drop');
}

function testOfflineClaimHonesty(api) {
  const fullStashBanner = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'stash_full', settledBatches: 0, totalBatches: 6, settledSec: 0,
    remainingSec: 7200, wavesSettled: 0, xpGained: 0, lootChecks: 0,
  });
  assert.equal(fullStashBanner.kind, 'pending_full_stash');
  assert.ok(fullStashBanner.toastMessageZh.includes('满仓待领'));
  assert.ok(!fullStashBanner.toastMessageZh.includes('已领取'));
  assert.ok(!fullStashBanner.reportHtmlZh.includes('已完整核销'));

  const failBanner = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'lease_revoked', settledBatches: 1, totalBatches: 6, settledSec: 1200,
    remainingSec: 6000, wavesSettled: 30, xpGained: 100, lootChecks: 1,
  });
  assert.equal(failBanner.kind, 'claim_failed');
  assert.ok(!failBanner.toastMessageZh.includes('已领取'));
}

function testFinalizedSingleSourceCombatCopy(api) {
  const b2BL = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L' });
  const speed2BL = api.evaluatePrimarySpeedTrackV44(b2BL, null);
  const copy2BL = api.projectFinalizedCombatCopyV47({ build: b2BL, speed: speed2BL });
  assert.equal(copy2BL.speedVsDotRuleZh, '施法速度提高施毒和催化频率，不加快毒素跳伤。');
  assert.ok(copy2BL.masteryMechanismNoteZh.includes('2.4 秒'));
  assert.ok(!copy2BL.masteryMechanismNoteZh.includes('有损毒爆'));
  assert.ok(!copy2BL.masteryMechanismNoteZh.includes('余毒传染'));
  assert.ok(!/\b(FCR|IAS|safeFloor)\b/.test(copy2BL.masteryMechanismNoteZh));
  assert.ok(copy2BL.technicalFramesDetailZh.includes('帧'));

  const b2BR = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'R' });
  const copy2BR = api.projectFinalizedCombatCopyV47({ build: b2BR, speed: api.evaluatePrimarySpeedTrackV44(b2BR, null) });
  assert.ok(copy2BR.masteryMechanismNoteZh.includes('无需先铺'));

  const b4B2B = mkBuildV46('c4_bloodsworn', '4B', {
    branchChoice: 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c2_necromancer',
      secondaryMasteryId: '2B',
      resonanceChoiceId: '2b_r_dot',
      transmutationChannels: [{ channelId: '2b_t_all_to_poison', weight: 1 }],
      inheritanceChoiceId: '2b_inh_venom',
      keystoneId: 'ks_4B_2B',
    },
    secondaryPoints: { r: 5, t: 5, inh: 5, k: 1 },
  });
  const copy4B = api.projectFinalizedCombatCopyV47({ build: b4B2B, speed: api.evaluatePrimarySpeedTrackV44(b4B2B, null) });
  assert.equal(copy4B.speedVsDotRuleZh, '攻击速度提高渴血猛攻和舍身裂斩频率，不加快流血跳伤。');
  assert.ok(copy4B.masteryMechanismNoteZh.includes('0.75 秒'));
  assert.ok(!/\b(FCR|IAS|safeFloor)\b/.test(copy4B.masteryMechanismNoteZh));

  const w = api.createInitialBattleWorldV4({
    build: b2BL,
    rng: api.createRngStreamsV4(470601),
    enemies: [mkDummyEnemyV46('e_dot', 50000, 2.0, true)],
  });
  w.enemies[0].ailments.push({
    instanceId: 'plague_1_1', element: 'poison', unamplifiedBasePerSec: 100,
    remainingFrames: 75, dotMultiplier: 1.5, tickProgress: 2,
  });
  const liveDot = api.projectLiveEnemyDotBreakdownV47(w, 'e_dot');
  assert.ok(liveDot && liveDot.plagueStacks === 1 && liveDot.totalRemainingDamageEst > 0);
  assert.equal(liveDot.nextTickSec, 0.12);
  // Two frames of tick progress already elapsed: the kernel exhausts 75F of budget in 73F.
  const start = w.frame;
  while (w.enemies[0].ailments.length && w.frame - start < 75) {
    w.frame++;
    api.stepEnemyAilmentsV4(w);
  }
  assert.equal(w.frame - start, 73);
  assert.equal(liveDot.estimatedEndSec, Number(((w.frame - start) / api.LOGIC_FPS_V4).toFixed(1)));
}

function testStageVisualSplitAndAggregatorT10(api) {
  assert.equal(api.skillVisual('necrotic_artifice', 'B', 'P', 'L').key, 'vfx_plague_seed');
  assert.equal(api.skillVisual('necrotic_artifice', 'B', 'Q', 'L').key, 'vfx_plague_catalysis');
  assert.equal(api.skillVisual('necrotic_artifice', 'B', 'U', 'L').key, 'vfx_plague_mist');
  assert.equal(api.skillVisual('necrotic_artifice', 'B', 'Q', 'R').key, 'vfx_poison_corpse_blast');
  assert.equal(api.skillVisual('zealot_penitent', 'B', 'Q', 'L').key, 'vfx_bleed_rend');
  assert.equal(api.inheritedTactics['2b_inh_toxin_extract'].key, 'vfx_plague_catalysis');

  const agg = new api.StageFeedbackAggregatorV47();
  const coord = () => ({ x: 7.5, lane: 1 });

  agg.recordNaturalDotTick(10, 'e1', 'plague_primary', 'poison', 12.4);
  agg.recordNaturalDotTick(12, 'e1', 'plague_primary', 'poison', 12.4);
  agg.recordNaturalDotTick(14, 'e1', 'plague_primary', 'poison', 12.4);
  assert.equal(agg.flushDueDotBuckets(14, coord).length, 0);
  const due = agg.flushDueDotBuckets(15, coord);
  assert.equal(due.length, 1);
  assert.equal(due[0].roundedAmount, 37, 'Must sum raw float before display rounding');

  const cat1 = agg.triggerCatalysisRing('act_1', 'e1', { amount: 220 }, coord);
  assert.ok(cat1 && cat1.kind === 'catalysis');
  assert.equal(agg.triggerCatalysisRing('act_1', 'e1', { amount: 220 }, coord), null);
  agg.triggerCatalysisRing('act_2', 'e1', { amount: 240 }, coord);
  assert.equal(agg.catalysisRingsByTarget.size, 1, 'At most 1 catalysis ring per target');

  agg.recordNaturalDotTick(20, 'e_dead', 'plague_primary', 'poison', 55.6);
  const deathFlushed = agg.flushTargetOnDeath('e_dead', coord);
  assert.equal(deathFlushed.length, 1);
  assert.equal(deathFlushed[0].roundedAmount, 56);
  assert.equal(agg.flushDueDotBuckets(30, coord).length, 0);

  agg.resetOnBoundary('wave_change');
  const payPop = agg.triggerSelfLifePay('act_4b_int', 64, { x: 5.8, lane: 1 });
  assert.ok(payPop && payPop.kind === 'life_pay');
  agg.resetOnBoundary('hard_control');
  assert.equal(agg.selfLifePayCues.length, 1);
  assert.equal(agg.bleedRendSlashes.length, 0);

  const mkWorld = () =>
    api.createInitialBattleWorldV4({
      build: mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L' }),
      rng: api.createRngStreamsV4(470699),
      enemies: [mkDummyEnemyV46('boss_0', 350000, 2.0, true), mkDummyEnemyV46('add_1', 120000, 3.2, false)],
      globalFcrPct: 75,
    });
  const wVisualOff = mkWorld();
  const wVisualOn = mkWorld();
  const liveAgg = new api.StageFeedbackAggregatorV47();
  const pops = [];

  for (let f = 0; f < 450; f++) {
    api.stepFrameV4(wVisualOff, { emitStageProjection: false, shellEffects: { hits: [] } });
    const effects = { hits: [], dotTicksV47: [] };
    const stepped = api.stepFrameV4(wVisualOn, { emitStageProjection: true, shellEffects: effects });
    const emitted = liveAgg.ingestWorldStep({
      world: wVisualOn, events: stepped.stage?.events, effects,
      heroCoord: { x: 2.3, lane: 1 }, resolveTargetCoord: coord,
    });
    api.appendPopsBoundedV47(pops, emitted);
    assert.ok(pops.length <= api.MAX_ACTIVE_POPS_V47);
  }

  assert.deepEqual(wVisualOff.enemies.map((e) => e.life), wVisualOn.enemies.map((e) => e.life));
  assert.equal(wVisualOff.hero.life, wVisualOn.hero.life);
  assert.equal(wVisualOff.hero.mana, wVisualOn.hero.mana);
  assert.deepEqual(wVisualOff.rng, wVisualOn.rng);
}

const api = loadM06Api();
testAll21MasterySummariesAndArchiveStates(api);
testOfflineFourReasonSplit(api);
testOfflineClaimHonesty(api);
testFinalizedSingleSourceCombatCopy(api);
testStageVisualSplitAndAggregatorT10(api);
console.log('[V4.7 M06 Core Gate GREEN] 21-mastery summaries, archive boundaries, offline 4-reason split, T10 200ms DoT aggregator & zero-coupling verified.');
