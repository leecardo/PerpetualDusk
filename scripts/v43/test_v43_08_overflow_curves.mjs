#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 3 Batch B Shard v4.3.0.8 Verification Gate (`V-02`, `V-03`, `V-04`, `V-05`, `V4.3-M10` Part 2)
 * Verifies:
 *  1. V-02 Stage-2 Physical -> Elemental Conversion Convergence (`[15%..50%] -> [10%..28%]`):
 *     - All 5 `v41_aff_conv_s2_phys_*` random affixes use `[0.10..0.28]` (T1 `[0.10, 0.13]` .. T5 `[0.26, 0.28]`);
 *     - 3x T5 pieces (`84%`) suffer 0 evaporation while `conversionStages.ts` strictly conserves total damage at `>100%`;
 *     - Historical persisted items with legacy `0.48` payloads retain exact payload, `payloadSha256`, and `offlineBuildFingerprintV42`.
 *  2. V-03 Soft Skill Level Cap (`35 -> 40`), Three-Slope `skillLevelGrowthMultiplierV4` & Inheritance `Lv.40` Unlock:
 *     - `Lv.1..26` `+5.5%/lv` (`2.375`), `Lv.27..35` `+3.0%/lv` (`2.645`), `Lv.36..40` `+1.8%/lv` (`2.735`), capped at `40`;
 *     - `inheritanceContinuousFactorV4` and live `2a_inh_undead` summons scale strictly monotonically from `Lv.21` through `Lv.40`.
 *  3. V-04 `commandPerm > 120` Soft-Curve Tail Scaling (`120 -> 200 -> 300 -> 450`):
 *     - Discrete `summonCap` caps at `12`, while `computeSoftCommandPointsV4` & live `2A` summon HP/Atk grow smoothly across all 4 tiers.
 *  4. V-05 High-End `FCR` (`215/280`, `4F` floor) & `Deploy` (`195`, `5F` floor) Breakpoints, `1A-U`/`4A-T` Non-Overwrite & Overflow Telemetry.
 */

import assert from 'node:assert/strict';
import {
  loadCoreSimBundleV43,
  makeDefaultDummyPackV43,
  wireRealCompiledLoadoutToWorldV43,
} from './_auditHelpersV43.mjs';

const FIVE_STAGE2_CONV_IDS = [
  'v41_aff_conv_s2_phys_fire',
  'v41_aff_conv_s2_phys_cold',
  'v41_aff_conv_s2_phys_light',
  'v41_aff_conv_s2_phys_poison',
  'v41_aff_conv_s2_phys_magic',
];

function findBase(api, category, tier = 'elite') {
  const b = api.ALL_90_ITEM_BASES_V41.find((x) => x.category === category && x.tier === tier);
  assert.ok(b, `Missing base ${category}/${tier}`);
  return b;
}

function mkItem(api, uid, category, payload) {
  const base = findBase(api, category);
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 85,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 20, maxInitialFp: 24, corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: payload ? [{ affixId: 'v43_test', scope: 'global_character', tier: 5, reqLevel: 1, payload }] : [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 3,
  };
}

function mkBuild(classId, masteryId, extra = {}) {
  return {
    version: '4.0.0', level: 85, normalMilestonesCleared: 5,
    primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 25, Q: 15, T: 6, U: 6 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 110, dex: 110, vit: 90, ene: 90 },
    activeSlotReplacements: [],
    ...extra,
  };
}

function verifyStage2ConversionConvergenceAndLegacySaves(api) {
  for (const id of FIVE_STAGE2_CONV_IDS) {
    const fam = api.getAffixFamilyByIdV41(id);
    assert.ok(fam, `Missing ${id}`);
    assert.deepEqual(fam.tierRanges, [
      [0.10, 0.13], [0.14, 0.17], [0.18, 0.21], [0.22, 0.25], [0.26, 0.28],
    ]);
  }

  const build = mkBuild('c4_bloodsworn', '4C');
  const satchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };
  const famFire = api.getAffixFamilyByIdV41('v41_aff_conv_s2_phys_fire');
  const threePieces = {
    mainHand: mkItem(api, 'mh_c', 'two_hand_sword', famFire.buildPayload(0.28)),
    gloves: mkItem(api, 'gl_c', 'gloves', famFire.buildPayload(0.28)),
    amulet: mkItem(api, 'am_c', 'amulet', famFire.buildPayload(0.28)),
  };
  const snap3 = api.compileLoadoutToBattleWorldV4({ build, equippedBySlot: threePieces, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41 });
  assert.ok(Math.abs(snap3.overflowTelemetry.stage2ConversionSumRatio - 0.84) < 1e-6);
  assert.equal(snap3.overflowTelemetry.stage2ConversionOverflowRatio, 0);

  // 4-slot dual-wield T5 max (4 * 0.28 = 1.12 -> 0.12 overflow, total damage strictly conserved)
  const build4A = mkBuild('c4_bloodsworn', '4A');
  const fourPieces = {
    mainHand: mkItem(api, 'mh_4', 'one_hand_sword', famFire.buildPayload(0.28)),
    offHand: mkItem(api, 'oh_4', 'one_hand_axe', famFire.buildPayload(0.28)),
    gloves: mkItem(api, 'gl_4', 'gloves', famFire.buildPayload(0.28)),
    amulet: mkItem(api, 'am_4', 'amulet', famFire.buildPayload(0.28)),
  };
  const snap4 = api.compileLoadoutToBattleWorldV4({ build: build4A, equippedBySlot: fourPieces, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41 });
  assert.ok(Math.abs(snap4.overflowTelemetry.stage2ConversionOverflowRatio - 0.12) < 1e-6);
  const convRes = api.resolveThreeStageConversionV4([1000, 0, 0, 0, 0, 0], snap4.stage2Conversions);
  const sumOut = convRes.bPrime.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumOut - 1000) < 1e-6, `Conversion sum conservation violated: ${sumOut}`);

  // Legacy persisted item with 0.48 ratio must remain 0.48 after save/load/bundle round-trip
  const legacyItem = mkItem(api, 'leg_conv48', 'gloves', famFire.buildPayload(0.48));
  const sess = {
    ...api.createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: '遗产铁卫', build }),
    equippedBySlot: { gloves: legacyItem },
  };
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(sess, 2));
  const fp = api.offlineBuildFingerprintV42(env, null);
  const parsed = api.parseAndVerifyBankJsonV41(JSON.stringify(env), { accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.envelope.equippedBySlot.gloves.affixes[0].payload.stage2Conversions[0].ratio, 0.48);
  assert.equal(api.offlineBuildFingerprintV42(parsed.envelope, null), fp);
}

function verifySkillCap40ThreeSlopeAndInheritanceUnlock(api) {
  assert.equal(api.V4_POINT_BUDGET.maxEffectiveSkillLevel, 40);
  assert.equal(api.skillLevelGrowthMultiplierV4(1), 1.0);
  assert.equal(api.skillLevelGrowthMultiplierV4(26), 2.375);
  assert.equal(api.skillLevelGrowthMultiplierV4(27), 2.405);
  assert.equal(api.skillLevelGrowthMultiplierV4(35), 2.645);
  assert.equal(api.skillLevelGrowthMultiplierV4(36), 2.663);
  assert.equal(api.skillLevelGrowthMultiplierV4(40), 2.735);
  assert.equal(api.skillLevelGrowthMultiplierV4(55), 2.735);

  for (let lv = 1; lv < 40; lv++) {
    assert.ok(api.skillLevelGrowthMultiplierV4(lv + 1) > api.skillLevelGrowthMultiplierV4(lv), `Primary growth stalled at Lv.${lv}`);
    const fCur = api.inheritanceContinuousFactorV4(15, lv);
    const fNext = api.inheritanceContinuousFactorV4(15, lv + 1);
    assert.ok(fNext > fCur, `Inheritance factor prematurely locked at Lv.${lv} (${fCur} -> ${fNext})`);
  }
  assert.ok(Math.abs(api.inheritanceContinuousFactorV4(15, 40) - 1.45 * (1 + 39 * 0.03)) < 1e-9);

  // Live 2a_inh_undead summon stats must scale higher at effectiveInheritanceLevel 34 than at 21
  const sec2A = api.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === '2A');
  const pair12 = api.V4_STATIC_REGISTRY_BUNDLE.dualPairs.find((p) => p.primaryClassId === 'c1_elementalist' && p.secondaryClassId === 'c2_necromancer');
  const bDual = mkBuild('c1_elementalist', '1A', {
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2A',
      resonanceChoiceId: sec2A.resonanceChoices[0].choiceId, transmutationChannels: [],
      inheritanceChoiceId: '2a_inh_undead', keystoneAdaptationId: pair12.pairId,
    },
    secondaryPoints: { r: 5, t: 0, inh: 15, k: 2 },
  });
  const satchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };
  const wand = mkItem(api, 'w_inh', 'wand', null);
  const amuLv21 = mkItem(api, 'am_21', 'amulet', { inheritanceSkillBonus: 6 }); // 15 + 6 = 21
  const amuLv34 = mkItem(api, 'am_34', 'amulet', { inheritanceSkillBonus: 19, allPrimarySkills: 18 }); // inh=34, P=26+18=44->40 (overflow 4)
  const snap21 = api.compileLoadoutToBattleWorldV4({ build: bDual, equippedBySlot: { mainHand: wand, amulet: amuLv21 }, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41 });
  const snap34 = api.compileLoadoutToBattleWorldV4({ build: bDual, equippedBySlot: { mainHand: wand, amulet: amuLv34 }, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41 });
  assert.ok(snap34.overflowTelemetry.skillLevelOverflowBySlot.P >= 4);

  const runSecUndead = (snap) => {
    const w = api.createInitialBattleWorldV4({ build: bDual, rng: api.createRngStreamsV4(43081), equipmentLoadout: snap.compilerLoadout, enemies: makeDefaultDummyPackV43(200000, [0, 0, 0, 0, 0, 0]) });
    wireRealCompiledLoadoutToWorldV43(api, w, snap);
    for (let f = 0; f < 5; f++) api.stepFrameV4(w);
    const u = w.companions.find((c) => String(c.uid).startsWith('sec_undead_'));
    assert.ok(u, 'Expected sec_undead companion');
    return u;
  };
  const u21 = runSecUndead(snap21);
  const u34 = runSecUndead(snap34);
  assert.ok(u34.maxLife > u21.maxLife * 1.2 && u34.attackScalar > u21.attackScalar * 1.2, `Expected Lv.34 inheritance undead > Lv.21 (${u21.maxLife}/${u21.attackScalar} -> ${u34.maxLife}/${u34.attackScalar})`);
}

function verifyCommandSoftCurveAndHighSpeedBreakpoints(api) {
  // V-04: commandPerm 120 -> 200 -> 300 -> 450 keeps discrete summonCap=12 while continuously boosting summon quality
  const b2A = mkBuild('c2_necromancer', '2A');
  const satchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };
  const wand = mkItem(api, 'w_2a', 'wand', null);
  const statsAtCmd = [120, 200, 300, 450].map((cmd) => {
    const amu = mkItem(api, `am_cmd_${cmd}`, 'amulet', { commandPerm: cmd });
    const snap = api.compileLoadoutToBattleWorldV4({ build: b2A, equippedBySlot: { mainHand: wand, amulet: amu }, relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41 });
    assert.equal(snap.summonCap, 12);
    const w = api.createInitialBattleWorldV4({ build: b2A, rng: api.createRngStreamsV4(43082), equipmentLoadout: snap.compilerLoadout, enemies: makeDefaultDummyPackV43(300000, [0, 0, 0, 0, 0, 0]) });
    wireRealCompiledLoadoutToWorldV43(api, w, snap);
    for (let f = 0; f < 30; f++) api.stepFrameV4(w);
    const sk = w.companions.find((c) => c.category === 'Undead');
    assert.ok(sk, `Missing 2A summon at cmd=${cmd}`);
    const dealt = w.enemies.reduce((s, e) => s + (e.maxLife - e.life), 0);
    return { cmd, soft: snap.overflowTelemetry.effectiveSoftCommandPoints, hp: sk.maxLife, dmgMult: w.hero.unitDamageMult, dealt };
  });
  for (let i = 0; i < statsAtCmd.length - 1; i++) {
    assert.ok(statsAtCmd[i + 1].soft > statsAtCmd[i].soft);
    assert.ok(statsAtCmd[i + 1].hp > statsAtCmd[i].hp && statsAtCmd[i + 1].dmgMult > statsAtCmd[i].dmgMult && statsAtCmd[i + 1].dealt > statsAtCmd[i].dealt,
      `Summon stats failed to scale from cmd ${statsAtCmd[i].cmd} to ${statsAtCmd[i + 1].cmd}`);
  }

  // V-05: High-end FCR [0..280] (4F floor) & Deploy [0..195] (5F floor)
  assert.deepEqual([...api.CAST_FCR_BREAKPOINTS_V4], [0, 10, 20, 35, 55, 80, 115, 160, 215, 280]);
  assert.deepEqual([...api.DEPLOY_SPEED_BREAKPOINTS_V4], [0, 15, 35, 60, 95, 140, 195]);
  assert.equal(api.computeCastFramesV4(14, 160), 7);
  assert.equal(api.computeCastFramesV4(14, 215), 6);
  assert.equal(api.computeCastFramesV4(14, 280), 5);
  assert.equal(api.computeCastFramesV4(11, 500), 4);
  assert.equal(api.computeDeployFramesV4(12, 140), 7);
  assert.equal(api.computeDeployFramesV4(12, 195), 6);
  assert.equal(api.computeDeployFramesV4(7, 500), 5);

  // V4.3-M10 final clause: 1A-U never overwrites higher gear manaShieldRatio; 4A-T never overwrites higher gear weaponParryChance
  const b1A = mkBuild('c1_elementalist', '1A', { primaryPoints: { P: 10, Q: 10, T: 4, U: 1 } });
  const snap1A = api.compileLoadoutToBattleWorldV4({
    build: b1A,
    equippedBySlot: { mainHand: wand, bodyArmor: mkItem(api, 'ar_ms', 'body_armor', { manaShieldRatio: 0.75, globalFcrPct: 310 }) },
    relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(snap1A.overflowTelemetry.fcrOverflowPct, 45);
  const w1A = api.createInitialBattleWorldV4({ build: b1A, rng: api.createRngStreamsV4(43083), equipmentLoadout: snap1A.compilerLoadout, enemies: makeDefaultDummyPackV43(200000, [0, 0, 0, 0, 0, 0]) });
  wireRealCompiledLoadoutToWorldV43(api, w1A, snap1A);
  api.stepFrameV4(w1A, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  for (let f = 0; f < 15; f++) api.stepFrameV4(w1A);
  assert.equal(w1A.hero.manaShieldRatio, 0.75, '1A-U must never downgrade 75% gear manaShieldRatio');

  const b4A = mkBuild('c4_bloodsworn', '4A', { primaryPoints: { P: 10, Q: 10, T: 1, U: 4 } });
  const snap4A = api.compileLoadoutToBattleWorldV4({
    build: b4A,
    equippedBySlot: {
      mainHand: mkItem(api, 'mh_p', 'one_hand_sword', { weaponParryChance: 0.50 }),
      offHand: mkItem(api, 'oh_p', 'one_hand_axe', null),
    },
    relicSatchel: satchel, catalog: api.FORMAL_CATALOG_V41,
  });
  const w4A = api.createInitialBattleWorldV4({ build: b4A, rng: api.createRngStreamsV4(43084), equipmentLoadout: snap4A.compilerLoadout, enemies: makeDefaultDummyPackV43(200000, [0, 0, 0, 0, 0, 0]) });
  wireRealCompiledLoadoutToWorldV43(api, w4A, snap4A);
  api.stepFrameV4(w4A, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  for (let f = 0; f < 15; f++) api.stepFrameV4(w4A);
  assert.equal(w4A.hero.weaponParryChance, 0.50, '4A-T must never downgrade 50% gear weaponParryChance');
}

function main() {
  const { api, cleanup } = loadCoreSimBundleV43(`
    export { offlineBuildFingerprintV42 } from './src/core-sim/v4/hostSession/offlineQualificationV42';
    export { resolveThreeStageConversionV4 } from './src/core-sim/v4/compiler/conversionStages';
    export { inheritanceContinuousFactorV4 } from './src/core-sim/v4/masteries/secondaryAndKeystone/secondaryInheritanceRuntime';
  `);
  try {
    verifyStage2ConversionConvergenceAndLegacySaves(api);
    verifySkillCap40ThreeSlopeAndInheritanceUnlock(api);
    verifyCommandSoftCurveAndHighSpeedBreakpoints(api);
    console.log(
      '[V4.3.0.8 Gate GREEN] Stage-2 Conv [10%..28%] & Legacy Payload Safety + Lv.40 Three-Slope & Inheritance Unlock + Command >120 Soft Tail + FCR(280)/Deploy(195) Breakpoints + 1A-U/4A-T Non-Overwrite + Overflow Telemetry ALL PASSED!',
    );
  } finally {
    cleanup();
  }
}

main();
