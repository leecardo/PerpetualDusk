#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · Milestone M02 Deterministic Gate
 * (`scripts/v47/test_v47_02_m02_terminology_and_combat_contracts.mjs`)
 * Verifies frozen M02 terminology, single-source registry skill names, legacy search aliases,
 * single-channel expertise rule, wallet deficit diagnosis, and independent math worked examples
 * (373.24 DoT DPS, hit-frame tickProgress prediction, 450/460 life-payment safety, D03 permutation, D04 85 vs 255).
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

function near(actual, expected, msg, eps = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

function loadM02Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v47-m02-'));
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  const out = join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/index';
      `,
    },
  });
  const req = createRequire(import.meta.url);
  return { api: req(out), cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

function verifyTerminologyAndRegistryRules(api) {
  // 1) TXT-03 authoritative skill names directly from registry
  assert.equal(api.resolveCanonicalMasterySlotNameV47('2C', 'Q'), '宿命崩解');
  assert.equal(api.resolveCanonicalMasterySlotNameV47('5C', 'U'), '三重圣环');
  assert.equal(api.resolveCanonicalMasterySlotNameV47('6C', 'Q'), '幽影绝杀');

  // 2) Legacy aliases resolve cleanly to canonical names
  assert.ok(api.resolveSearchAliasTermsV47('厄运爆发').includes('宿命崩解'));
  assert.ok(api.resolveSearchAliasTermsV47('三重圣歌').includes('三重圣环'));
  assert.ok(api.resolveSearchAliasTermsV47('幻影突袭').includes('幽影绝杀'));
  assert.ok(api.resolveSearchAliasTermsV47('单职宗师深化').includes('本职精研'));
  assert.ok(api.resolveSearchAliasTermsV47('本职专精深造').includes('本职精研'));

  // 3) SK-01 mode labels & single-channel class_expertise invariant
  const expBuild = mkBuildV46('c5_paladin', '5C', { secondary: { kind: 'class_expertise', transmutationChannels: [] } });
  const dualBuild = mkBuildV46('c5_paladin', '5C', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2C', transmutationChannels: [] },
  });
  assert.equal(api.formatSecondaryModeLabelV47(expBuild), '本职精研');
  assert.equal(api.formatSecondaryModeLabelV47(dualBuild, '厄咒巫仪'), '跨职双修 · 厄咒巫仪');
  assert.equal(api.canRouteHaveSecondTransmuteChannelV47(expBuild, 3), false, 'class_expertise must NEVER allow/preview 2nd channel');
  assert.equal(api.canRouteHaveSecondTransmuteChannelV47(dualBuild, 1), false, 'dual_class with 1 candidate cannot unlock 2nd channel');
  assert.equal(api.canRouteHaveSecondTransmuteChannelV47(dualBuild, 2), true, 'dual_class with >=2 candidates can unlock 2nd channel');

  // 4) Frame-to-second conversion & wallet deficit diagnosis
  assert.equal(api.formatFramesToPlayerSecondsV47(25), '1 秒');
  assert.equal(api.formatFramesToPlayerSecondsV47(25, { includeExactFramesInParens: true }), '1 秒（25 帧）');
  const goldOnlyDef = api.diagnoseDirectForgeWalletDeficitV47(
    { pool: 'defense', goldCost: 5000, dustCost: 100, shardCost: 2, specialCost: 2 },
    { gold: 1200, dust: 300, forgeShards: 10, miasmaEssence: 4, stygianSigil: 0 },
  );
  assert.equal(goldOnlyDef.affordable, false);
  assert.deepEqual(goldOnlyDef.deficits.map((d) => d.key), ['gold'], 'Must report gold shortage without blaming miasmaEssence');
  assert.ok(goldOnlyDef.summaryZh.includes('3800 金币') && !goldOnlyDef.summaryZh.includes('渊瘴凝粹'));
}

function verifyCombatMathAndPredictionContracts(api) {
  // 1) Prefix order: plague_nb_ before plague_
  assert.equal(api.classifyAilmentOriginV47({ instanceId: 'plague_nb_10_2', element: 'poison' }), 'plague_neighbor');
  assert.equal(api.classifyAilmentOriginV47({ instanceId: 'plague_10_1', element: 'poison' }), 'plague_primary');
  assert.equal(api.classifyAilmentOriginV47({ instanceId: 'septic_poison_12_3', element: 'poison' }), 'septic_pact_poison');
  assert.equal(api.classifyAilmentOriginV47({ instanceId: 'bleed_8_1', element: 'phys' }), 'bloodsworn_bleed');
  assert.equal(api.classifyAilmentOriginV47({ instanceId: 'gear_venom_1', element: 'poison' }), 'external_or_other');

  // 2) Spec §3.2 independent worked example: D = 100 * 1.55 * (1 + 1.2*0.6) * 1.4 = 373.24
  const sampleLayer = {
    instanceId: 'plague_1_1', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 80, dotMultiplier: 1.55, tickProgress: 2,
  };
  const dps = api.computeAilmentEffectiveStandardDpsV47(sampleLayer, {
    globalIncByElement: [0, 0, 0, 0, 1.2, 0],
    ailmentMagnitudePct: 40,
  });
  near(dps, 373.24, 'Spec §3.2 worked example D');

  // Non-consuming catalysis leaves source layer 100% unchanged
  const beforeClone = JSON.stringify(sampleLayer);
  const cat = api.computeNonConsumingCatalysisPreMitV47({
    candidates: [sampleLayer],
    dpsContext: { globalIncByElement: [0, 0, 0, 0, 1.2, 0], ailmentMagnitudePct: 40 },
    maxLayers: 4,
    tauEquivalentSec: 0.8,
    skillCatalysisMultK: 1.25,
  });
  near(cat.preMitCatalysisDamage, 373.24, '373.24 * 0.8 * 1.25 = 373.24');
  assert.equal(JSON.stringify(sampleLayer), beforeClone, 'Catalysis must not mutate source ailment fields');

  // 3) Hit-frame predictor matches real stepFrameV4 natural tick progression
  const w = api.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2B'),
    rng: api.createRngStreamsV4(470201),
    enemies: [mkDummyEnemyV46('e_pred', 1e7, 2.0, true)],
  });
  w.hero.combatEffects = { poisonFasterTickPct: 35 };
  w.enemies[0].ailments = [{ instanceId: 'plague_0_1', element: 'poison', unamplifiedBasePerSec: 120, remainingFrames: 23, dotMultiplier: 1.55 }];
  api.stepFrameV4(w, { emitStageProjection: false, choose: () => null }); // frame 1 Phase 1/2 done
  const liveAtF1 = { ...w.enemies[0].ailments[0] };
  const predictedAtF9 = api.predictAilmentRemainingAtHitFrameV47(liveAtF1, 1, 9, 0.35);
  for (let f = 2; f <= 9; f++) api.stepFrameV4(w, { emitStageProjection: false, choose: () => null });
  const actualAtF9 = w.enemies[0].ailments[0];
  assert.equal(predictedAtF9?.predictedRemainingFrames, actualAtF9.remainingFrames, 'Predictor remainingFrames must match real stepFrameV4');
  near(predictedAtF9?.predictedTickProgress ?? -1, actualAtF9.tickProgress ?? -1, 'Predictor tickProgress must match real stepFrameV4');

  // 4) Spec §4.2 worked example: 4B-L balanced (safeFloor 0.42) 450/1000 rejected, 460/1000 allowed, exact 42% rejected
  const pay450 = api.evaluate4BLifePaymentSafetyV47({ currentLife: 450, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(pay450.lifeCost, 36);
  assert.equal(pay450.postPayLife, 414);
  assert.equal(pay450.allowed, false, '450/1000 -> 414/1000 (41.4% <= 42%) must be rejected');
  const pay460 = api.evaluate4BLifePaymentSafetyV47({ currentLife: 460, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(pay460.lifeCost, 36);
  assert.equal(pay460.postPayLife, 424);
  assert.equal(pay460.allowed, true, '460/1000 -> 424/1000 (42.4% > 42%) must be allowed');
  const payExact42 = api.evaluate4BLifePaymentSafetyV47({ currentLife: 456, maxLife: 1000, branch: 'L', posture: 'balanced' });
  assert.equal(payExact42.postPayLife, 420);
  assert.equal(payExact42.allowed, false, 'Exact 420/1000 (42.0% === safeFloor) must also be rejected');

  // 5) Spec §4.3 & §7.1 T06 Toxin Extract permutation invariance + ignores burn
  const burn80 = { instanceId: 'b_80', element: 'fire', unamplifiedBasePerSec: 999, remainingFrames: 80, dotMultiplier: 1.4 };
  const resPoison5 = { instanceId: 'p_5', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 5, dotMultiplier: 1.5 };
  const fullPoison115 = { instanceId: 'p_115', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 115, dotMultiplier: 1.5 };
  for (const perm of [
    [burn80, resPoison5, fullPoison115],
    [resPoison5, burn80, fullPoison115],
    [fullPoison115, burn80, resPoison5],
  ]) {
    const picked = api.selectBestToxinExtractLayerV47(perm);
    assert.equal(picked.selected?.instanceId, 'p_115');
    near(picked.remainingUnamplifiedBase, 460, '100 * 115 / 25 = 460');
  }

  // 6) Spec §7.1 T05 Persistent remaining scheduled pulse estimator: 85 rather than 255
  const pulses = api.estimateRemainingScheduledPulsesV47({
    endFrame: 90, nextTickFrame: 45, periodFrames: 15, remainingCharges: 1, terminationReason: null,
  }, 35);
  assert.equal(pulses, 1);
  assert.equal(pulses * 100 * 0.85, 85, 'T05 worked example must estimate 85 instead of 255');
  const unlimitedPulses = api.estimateRemainingScheduledPulsesV47({
    endFrame: 90, nextTickFrame: 45, periodFrames: 15, remainingCharges: null, terminationReason: null,
  }, 35);
  assert.equal(unlimitedPulses, 3, '45, 60, 75 (< 90) => 3 scheduled pulses when charges unlimited');
}

const { api, cleanup } = loadM02Api();
try {
  verifyTerminologyAndRegistryRules(api);
  verifyCombatMathAndPredictionContracts(api);
  console.log('[V4.7-M02 Gate GREEN] Frozen terminology, single-source skill names, 373.24 DoT math, hit-frame tickProgress predictor, 4B safety floor, D03 & D04 T05 (85 vs 255) contracts ALL PASSED.');
} finally {
  cleanup();
}
