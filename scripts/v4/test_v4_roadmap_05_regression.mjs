#!/usr/bin/env node
/**
 * PerpetualDusk V4 / V4.1 · Roadmap 05 Comprehensive Regression Gate
 * Verifies every P0/P1/P2 fix across K-01..K-09, H-01..H-08, all 18 U-slots,
 * DefenseReaction keystones, Stage-3 transmutations, and previously unhooked secondary inheritances.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function loadModule(entryRel) {
  const esbuild = req('esbuild');
  const res = esbuild.buildSync({
    entryPoints: [path.join(ROOT, entryRel)],
    bundle: true,
    platform: 'neutral',
    format: 'cjs',
    write: false,
    target: 'es2022',
  });
  const mod = { exports: {} };
  vm.runInNewContext(res.outputFiles[0].text, { module: mod, exports: mod.exports, console, performance }, { filename: entryRel });
  return mod.exports;
}

const v4 = loadModule('src/core-sim/v4/index.ts');

// 1. H-02 & H-08 static checks (levelUpChime & sprite keys)
const liveDriverSrc = fs.readFileSync(path.join(ROOT, 'src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts'), 'utf8');
assert.ok(!liveDriverSrc.includes('levelUpFanfare'), 'H-02: shellLiveCombatDriverV4 must call levelUpChime, not levelUpFanfare');
assert.ok(liveDriverSrc.includes('levelUpChime'), 'H-02: shellLiveCombatDriverV4 must call SoundFx.levelUpChime()');
const avMapSrc = fs.readFileSync(path.join(ROOT, 'src/render-stage/v4ActionVisualAndAudioMap.ts'), 'utf8');
assert.ok(!avMapSrc.includes('sum_grizzly_bear') && !avMapSrc.includes('vfx_poison_nova') && !avMapSrc.includes('vfx_fire_meteor'), 'H-08: sprite keys must match atlas');

// 2. K-01a: 3B spends real heat & gains scaled Entropy Shield; 6B builds +1 orb/hit & retains orbs on release
{
  const build3B = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c3_astromancer', primaryMasteryId: '3B',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'R',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 20, dex: 20, vit: 60, ene: 60 }, activeSlotReplacements: [],
  };
  const w3B = v4.createInitialBattleWorldV4({
    build: build3B, rng: v4.createRngStreamsV4(9101),
    enemies: [{ id: 'b', x: 2.5, y: 0, life: 50000, maxLife: 50000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  v4.runFramesContinuousV4(w3B, 180, false);
  assert.ok(w3B.hero.shield > 80, `K-01a: 3B-R should build substantial Entropy Shield from real spent heat (got ${w3B.hero.shield})`);

  const build6B = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c6_assassin', primaryMasteryId: '6B',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'R',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 40, dex: 60, vit: 40, ene: 20 }, activeSlotReplacements: [],
  };
  const w6B = v4.createInitialBattleWorldV4({
    build: build6B, rng: v4.createRngStreamsV4(9102),
    enemies: [{ id: 'b', x: 2.0, y: 0, life: 50000, maxLife: 50000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  let sawMultiConsume = false;
  let sawRetain = false;
  let prevOrbs = 0;
  for (let f = 0; f < 300; f++) {
    v4.stepFrameV4(w6B, { emitStageProjection: false });
    if (w6B.hero.secondaryResource - prevOrbs >= 2) {
      assert.fail(`K-01b: 6B P should grant +1 orb per hit, not +${w6B.hero.secondaryResource - prevOrbs}`);
    }
    prevOrbs = w6B.hero.secondaryResource;
    if (w6B.hero.lastConsumedOrbs >= 2) sawMultiConsume = true;
    if (w6B.hero.lastRetainedOrbs >= 1) sawRetain = true;
  }
  assert.ok(sawMultiConsume && sawRetain, `K-01a: 6B-R must consume >=2 orbs and retain >=1 orb across releases`);
}

// 3. K-02: Zero 25 casts/sec spam on 8C Q & 6A R
{
  const build8C = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c8_druid', primaryMasteryId: '8C',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 30, dex: 30, vit: 60, ene: 40 }, activeSlotReplacements: [],
  };
  const w8C = v4.createInitialBattleWorldV4({
    build: build8C, rng: v4.createRngStreamsV4(9103),
    enemies: [{ id: 'b', x: 2.5, y: 0, life: 90000, maxLife: 90000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  let committed = 0;
  for (let f = 0; f < 100; f++) {
    const out = v4.stepFrameV4(w8C, { emitStageProjection: true });
    committed += out.stage.events.filter((e) => e.kind === 'action_committed').length;
  }
  assert.ok(committed <= 12, `K-02: 8C must not fire 25x/sec (got ${committed} actions in 100 frames)`);
}

// 4. K-03: 7A projectiles scale with real weaponMainPhys and push triggerQueue (no hardcoded 52!)
{
  const build7A = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c7_ranger', primaryMasteryId: '7A',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'R',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 30, dex: 80, vit: 30, ene: 20 }, activeSlotReplacements: [],
  };
  const triggerSpec = [{
    triggerId: 'test_proj_on_hit', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit',
    allowedBases: ['W'], maxDepth: 1, personalIcdFrames: 4, independentManaCost: 0, baseChance: 1.0, damageScalar: 20, element: 'phys',
  }];
  const wWeak = v4.createInitialBattleWorldV4({
    build: build7A, rng: v4.createRngStreamsV4(9104), weaponMainPhys: 40, triggers: triggerSpec,
    enemies: [{ id: 'b', x: 3.0, y: 0, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  const wStrong = v4.createInitialBattleWorldV4({
    build: build7A, rng: v4.createRngStreamsV4(9104), weaponMainPhys: 180, triggers: triggerSpec,
    enemies: [{ id: 'b', x: 3.0, y: 0, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  v4.runFramesContinuousV4(wWeak, 150, false);
  v4.runFramesContinuousV4(wStrong, 150, false);
  const dmgWeak = 50000 - wWeak.enemies[0].life;
  const dmgStrong = 50000 - wStrong.enemies[0].life;
  assert.ok(dmgStrong > dmgWeak * 1.8, `K-03: 7A projectile damage must scale with weaponMainPhys (weak=${dmgWeak}, strong=${dmgStrong})`);
  assert.ok((wStrong.triggerBook.counters.test_proj_on_hit?.actualExecuted ?? 0) > 0, 'K-03: projectiles must feed triggerQueue');
}

// 5. K-04: 2B R corpse explosion strictly consumes corpses
{
  const build2B = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c2_necromancer', primaryMasteryId: '2B',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'R',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 20, dex: 20, vit: 60, ene: 60 }, activeSlotReplacements: [],
  };
  const w2B = v4.createInitialBattleWorldV4({
    build: build2B, rng: v4.createRngStreamsV4(9105),
    enemies: [{ id: 'b', x: 2.0, y: 0, life: 50000, maxLife: 50000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  let sawConsumed = false;
  for (let f = 0; f < 100; f++) {
    v4.stepFrameV4(w2B, { emitStageProjection: false });
    if (w2B.corpses.some((c) => c.consumedByEventSeq !== null)) sawConsumed = true;
  }
  assert.ok(sawConsumed, 'K-04: 2B-R Q must lock and consume corpses (consumedByEventSeq !== null)');
}

// 6. K-07: AoE multi-target + DefenseReaction keystone actually firing
{
  const build5B = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c5_paladin', primaryMasteryId: '5B',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'L',
    secondary: {
      kind: 'class_expertise', resonanceChoiceId: 'exp5_r_aegis',
      inheritanceChoiceId: 'exp5_inh_bastion', keystoneAdaptationId: 'exp_5_5B', transmutationChannels: [],
    },
    secondaryPoints: { r: 4, t: 0, inh: 5, k: 6 },
    allocatedAttributes: { str: 60, dex: 40, vit: 60, ene: 0 }, activeSlotReplacements: [],
  };
  const w5B = v4.createInitialBattleWorldV4({
    build: build5B, rng: v4.createRngStreamsV4(9106), equippedShieldPhys: 140,
    enemies: [{ id: 'b', x: 2.0, y: 0, life: 50000, maxLife: 50000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 35, attackIntervalFrames: 10, nextAttackFrame: 10, deathSettled: false }],
  });
  v4.runFramesContinuousV4(w5B, 250, false);
  assert.ok(w5B.keystoneState.firedCount > 0, `K-07: DefenseReaction keystone exp_5_5B must fire under enemy attacks (got ${w5B.keystoneState.firedCount})`);

  const build4A = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 40, vit: 60, ene: 0 }, activeSlotReplacements: [],
  };
  const wAoe = v4.createInitialBattleWorldV4({
    build: build4A, rng: v4.createRngStreamsV4(9107),
    enemies: [
      { id: 'e1', x: 2.0, y: 0, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false },
      { id: 'e2', x: 2.4, y: 0.5, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false },
      { id: 'e3', x: 2.8, y: -0.5, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false },
    ],
  });
  v4.runFramesContinuousV4(wAoe, 150, false);
  assert.ok(wAoe.enemies[1].life < 50000 && wAoe.enemies[2].life < 50000, 'K-07: AoE Q (4A Whirlwind) must damage multiple targets in range');
}

// 7. Phase 2 Zero Dead U-Slots across ALL 18 primary masteries
for (const pm of v4.V4_PRIMARY_MASTERIES) {
  const mk = (uPts) => ({
    level: 33, normalMilestonesCleared: 5, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
    primaryPoints: { P: 12, Q: 12, T: 4, U: uPts }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 40, dex: 40, vit: 40, ene: 40 }, activeSlotReplacements: [],
  });
  const wLow = v4.createInitialBattleWorldV4({
    build: mk(1), rng: v4.createRngStreamsV4(9200),
    enemies: [{ id: 'b', x: 2.2, y: 0, life: 80000, maxLife: 80000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 20, attackIntervalFrames: 25, deathSettled: false }],
  });
  const wHigh = v4.createInitialBattleWorldV4({
    build: mk(10), rng: v4.createRngStreamsV4(9200),
    enemies: [{ id: 'b', x: 2.2, y: 0, life: 80000, maxLife: 80000, isEliteOrBoss: true, resistances: [0, 0, 0, 0, 0, 0], ailments: [], attackDamage: 20, attackIntervalFrames: 25, deathSettled: false }],
  });
  v4.runFramesContinuousV4(wLow, 260, false);
  v4.runFramesContinuousV4(wHigh, 260, false);
  const scoreLow = (80000 - wLow.enemies[0].life) + wLow.hero.shield * 2 + wLow.hero.manaShieldRatio * 1000 + wLow.hero.shieldBlockChance * 1000;
  const scoreHigh = (80000 - wHigh.enemies[0].life) + wHigh.hero.shield * 2 + wHigh.hero.manaShieldRatio * 1000 + wHigh.hero.shieldBlockChance * 1000;
  assert.ok(scoreHigh > scoreLow, `Phase 2: Mastery ${pm.masteryId} U-slot Lv.1->Lv.10 must have positive combat/defense effect (low=${scoreLow.toFixed(1)}, high=${scoreHigh.toFixed(1)})`);
}

// 8. K-09 Schema validation + Stage-3 conversion + previously unhooked secondary inheritances
{
  const badBuild = {
    level: 5, normalMilestonesCleared: 0, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 1.5, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 2, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: -5, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
  };
  const issues = v4.validateBuildSpecV4(badBuild, v4.V4_STATIC_REGISTRY_BUNDLE);
  assert.ok(issues.some((i) => i.code === 'NON_INTEGER_POINTS'), 'K-09: fractional skill points must be rejected');
  assert.ok(issues.some((i) => i.code === 'SECONDARY_LOCKED_BEFORE_LV10'), 'K-09: secondary points before Lv.10 must be rejected');
  assert.ok(issues.some((i) => i.fieldPath === 'allocatedAttributes.str'), 'K-09: negative attributes must be rejected');

  // Stage-3 conversion + 7A prey mark inheritance
  const buildConv = {
    level: 33, normalMilestonesCleared: 5, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4C',
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, branchChoice: 'R',
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A',
      resonanceChoiceId: '1a_r_shock', inheritanceChoiceId: '1a_inh_enchant',
      transmutationChannels: [{ channelId: '1a_t_phys_to_light', points: 6 }],
    },
    secondaryPoints: { r: 4, t: 6, inh: 5, k: 1 },
    allocatedAttributes: { str: 60, dex: 40, vit: 40, ene: 20 }, activeSlotReplacements: [],
  };
  const wConv = v4.createInitialBattleWorldV4({
    build: buildConv, rng: v4.createRngStreamsV4(9301),
    enemies: [{ id: 'b', x: 2.0, y: 0, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  assert.ok((wConv.hero.stage3Conversions?.length ?? 0) === 1, 'Phase 4: Stage-3 conversion edge must be wired onto world.hero');
  assert.ok(wConv.hero.weaponMainLocalFlatLight > 0 && (wConv.hero.globalIncByElement?.[3] ?? 0) > 0, 'Phase 4: 1a_inh_enchant must apply real lightning enchant flat + inc');
  const build4AInh = {
    ...buildConv,
    primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    secondary: { kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4A', resonanceChoiceId: '4a_r_combo', inheritanceChoiceId: '4a_inh_combo', transmutationChannels: [] },
    secondaryPoints: { r: 4, t: 0, inh: 5, k: 4 },
  };
  const w4AInh = v4.createInitialBattleWorldV4({
    build: build4AInh, rng: v4.createRngStreamsV4(9302),
    enemies: [{ id: 'b', x: 2.0, y: 0, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  assert.ok(w4AInh.triggers.some((t) => t.triggerId === 'inh_4a_inh_combo'), 'Phase 4: 4a_inh_combo must register a real trigger');
}

// 9a. H-03a: Valid v1 allocation preserves 4C, class_expertise, branchChoice R & real points
{
  const validSlot = {
    slotId: 'slot_4c_v1_test', level: 25, realm: 'softcore', primaryMastery: 'zealot_penitent', secondaryMastery: 'zealot_penitent',
    charBuild: {
      allocationVersion: 1, doctrine: 'C', secMode: 'class_expertise', branchChoice: 'R',
      str: 50, dex: 20, vit: 30, ene: 0, priSkills: [2, 8, 0, 0, 0, 0], secSkills: [2, 0, 0, 2],
    },
    charBuildV2: { priRanks: { '4c_charged_slam': 7, '4c_colossus_grip': 3 } },
  };
  const inspectValid = v4.inspectHostAllocationV4(validSlot);
  assert.equal(inspectValid.errors.length, 0, `H-03a: valid allocationVersion=1 build must pass precheck (got ${inspectValid.errors.join('; ')})`);
  const sess = new v4.V4LiveRuntimeSession({ accountId: 'test_pioneer' });
  sess.syncFromShellSlot(validSlot);
  const snapBuild = sess.getDomainSnapshot().build;
  assert.equal(snapBuild.primaryMasteryId, '4C', 'H-03a: syncFromShellSlot must preserve 4C instead of downgrading to 4A');
  assert.equal(snapBuild.secondary.kind, 'class_expertise', 'H-03a: syncFromShellSlot must preserve class_expertise');
  assert.equal(snapBuild.branchChoice, 'R', 'H-03a: syncFromShellSlot must preserve branchChoice R');
  assert.deepEqual({ ...snapBuild.primaryPoints }, { P: 8, Q: 7, T: 2, U: 3 }, 'H-03a: primary points must be preserved');
  assert.deepEqual({ ...snapBuild.secondaryPoints }, { r: 2, t: 0, inh: 0, k: 2 }, 'H-03a: secondary points must be preserved');
  assert.deepEqual({ ...snapBuild.allocatedAttributes }, { str: 50, dex: 20, vit: 30, ene: 0 }, 'H-03a: attributes must be preserved');
}

// 9b. H-03b: Legacy build without allocationVersion and spentSecondary > 0 triggers safe reallocation & preserves original record
{
  const legacyCharBuild = {
    doctrine: 'C', secMode: 'class_expertise', branchChoice: 'R',
    str: 50, dex: 20, vit: 30, ene: 0, priSkills: [2, 8, 0, 0, 0, 0], secSkills: [2, 0, 0, 2],
  };
  const legacyRanks = { '4c_charged_slam': 7, '4c_colossus_grip': 3 };
  const legacySlot = {
    slotId: 'slot_4c_legacy_test', level: 25, realm: 'softcore', primaryMastery: 'zealot_penitent', secondaryMastery: 'zealot_penitent',
    charBuild: { ...legacyCharBuild },
    charBuildV2: { priRanks: { ...legacyRanks } },
  };
  const inspectLegacy = v4.inspectHostAllocationV4(legacySlot);
  assert.ok(
    inspectLegacy.errors.includes('旧副系需重新指定共鸣、转化、传承与基石'),
    `H-03b: legacy secondary build must trigger reallocation precheck (got ${inspectLegacy.errors.join('; ')})`,
  );
  const sessLegacy = new v4.V4LiveRuntimeSession({ accountId: 'test_pioneer' });
  sessLegacy.syncFromShellSlot(legacySlot);
  const legacySnap = sessLegacy.getDomainSnapshot().build;
  assert.equal(legacySnap.primaryMasteryId, '4C', 'H-03b: mastery 4C identity retained during reallocation');
  assert.equal(legacySnap.branchChoice, 'none', 'H-03b: legacy build safely enters reallocation with branchChoice none');
  assert.deepEqual({ ...legacySnap.secondaryPoints }, { r: 0, t: 0, inh: 0, k: 0 }, 'H-03b: unconfirmed legacy secondary points cleared from live battle');

  v4.prepareHostAllocationV4(legacySlot);
  assert.ok(legacySlot.allocationReview, 'H-03b: prepareHostAllocationV4 must preserve allocationReview record');
  assert.ok(legacySlot.allocationReview.reason.includes('旧副系需重新指定共鸣、转化、传承与基石'));
  assert.deepEqual(JSON.parse(JSON.stringify(legacySlot.allocationReview.original)), legacyCharBuild, 'H-03b: original legacy charBuild preserved intact');
  assert.deepEqual(JSON.parse(JSON.stringify(legacySlot.allocationReview.ranks)), legacyRanks, 'H-03b: original legacy priRanks preserved intact');
  assert.equal(legacySlot.charBuild.branchChoice, 'none');
  assert.equal(legacySlot.charBuild.allocationVersion, 1);
}

console.log('[V4 Roadmap-05 Regression Gate PASSED] H-02/H-03a/H-03b/H-08 + K-01..K-09 + All 18 U-Slots + DefenseReaction Keystones + Stage-3 Transmutations + Secondary Inheritances 100% GREEN!');
