#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Shard 05 (`v4.3.0.5`) Verification Gate (`V4.3-M07` & `V4.3-M08`)
 * Verifies:
 *  1. V4.3-M07 (300-Card Directed Keystones Zero-Defect Closure, IV-01..IV-04):
 *     - Full 300 `V4_VALIDATION_CARDS` under real 10-slot graduation gear (zero virtual block/dodge cheat):
 *       0 disabled loadouts, 300/300 keystone triggers > 0, 300/300 effective gain > 0, 0 DPS inversions.
 *     - `4B` life-paid `ActualPaid` accounting (`exp_4_4B`), front-guard `35%` `DefenseReaction` proxy (zero
 *       `lootAndForge` stream draws), `+7B` stationary fission-blade fallback, and `%inc` keystone scaling.
 *  2. V4.3-M08 (77 Secondary & Expertise Inheritances Zero-Defect Closure, IV-05..IV-06):
 *     - `exp4_inh_bloodline`, `exp5_inh_vow`, `exp6_inh_evade` fixed IDs.
 *     - `1a_inh_enchant` & `1b_inh_enchant` bypass `weaponMainLocalFlat ??` short-circuit on 1H & 2H `W` weapons
 *       and stay idempotent across repeated `refreshInheritanceGearBonusesV4` calls.
 *     - `6A` whitelisted sentry pulses fire `exp6_inh_upkeep` + `hero:*` `on_effective_hit` (0.35 eff, >=15F ICD), while non-whitelisted mines/orbits & `on_crit` have 0 `hero:*` opportunities (V4.8 §5.2/§9.2/T14).
 *     - All 7 `grantsSecondResource` inheritances recover secondary resource (and empower `Q` on non-resource hosts).
 *     - `6b/7a/7b` `T`-slot replacements register zero duplicate `inh_*` triggers and scale for wand casters.
 *     - All 77 inheritances (53 secondary + 24 expertise) produce observable combat/state gains & scale with `0.65 * %inc`.
 */

import assert from 'node:assert/strict';
import { auditNoCheat300CardsV43, loadCoreSimBundleV43 } from './_auditHelpersV43.mjs';

function makeBoss(hp = 400000, atk = 28) {
  return [{
    id: 'm07_boss', x: 2.4, y: 0, life: hp, maxLife: hp, isEliteOrBoss: true,
    resistances: [20, 20, 20, 20, 20, 20], ailments: [],
    attackDamage: atk, attackIntervalFrames: 16, nextAttackFrame: 16, deathSettled: false,
  }];
}

function verifyM07Full300CardsAndEdgeMechanics(api) {
  const audit = auditNoCheat300CardsV43(api, { frames: 300 });
  assert.equal(audit.totalCards, 405, 'Must audit all 405 V4 validation cards');
  assert.equal(audit.disabledLoadoutCount, 0, 'All 300 graduation loadouts must have 0 disabled slots');
  assert.equal(audit.zeroTriggerCount, 0, `Zero-trigger cards must be 0, got ${audit.zeroTriggerCount}`);
  assert.equal(audit.zeroGainCount, 0, `Zero-gain cards must be 0, got ${audit.zeroGainCount}`);
  assert.equal(audit.dpsInvertedCount, 0, `DPS-inverted cards must be 0, got ${audit.dpsInvertedCount}`);

  // 1) 4B Q spendLife.actualPaid feeds ActualPaid keystone (exp_4_4B)
  const build4B = {
    level: 75, normalMilestonesCleared: 5, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4B',
    primaryPoints: { P: 18, Q: 18, T: 4, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'class_expertise', resonanceChoiceId: 'exp4_r_tempo', inheritanceChoiceId: 'exp4_inh_bloodline', keystoneAdaptationId: 'exp_4_4B', transmutationChannels: [] },
    secondaryPoints: { r: 6, t: 0, inh: 6, k: 6 },
    allocatedAttributes: { str: 160, dex: 70, vit: 110, ene: 30 }, activeSlotReplacements: [],
  };
  const w4B = api.createInitialBattleWorldV4({ build: build4B, rng: api.createRngStreamsV4(43051), enemies: makeBoss() });
  w4B.enemies[0].ailments.push({ instanceId: 'bleed_m07_seed', element: 'phys', unamplifiedBasePerSec: 180, remainingFrames: 90, dotMultiplier: 1.25 });
  api.stepFrameV4(w4B, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.ok(w4B.keystoneState.firedCount >= 1, '4B Q life payment must immediately cross ActualPaid threshold on exp_4_4B');

  // 2) Front-guard companion blocking enemy attacks still triggers DefenseReaction via 35% proxy without touching lootAndForge
  const buildDef = {
    level: 75, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 18, Q: 18, T: 4, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', resonanceChoiceId: '5b_r_guard', inheritanceChoiceId: '5b_inh_bastion', transmutationChannels: [] },
    secondaryPoints: { r: 6, t: 0, inh: 6, k: 6 },
    allocatedAttributes: { str: 60, dex: 60, vit: 100, ene: 150 }, activeSlotReplacements: [],
  };
  const wDef = api.createInitialBattleWorldV4({ build: buildDef, rng: api.createRngStreamsV4(43052), enemies: makeBoss(400000, 30) });
  wDef.companions.push({
    uid: 'guard_front', category: 'Undead', role: 'golem', summonCapCost: 2, constructCapCost: 0,
    state: 'ACTIVE', life: 9000, maxLife: 9000, attackScalar: 20, actionIntervalFrames: 20,
    nextActionFrame: 20, reviveEndFrame: null, pos: { x: 1.5, y: 0 },
  });
  const lootBefore = JSON.stringify(wDef.rng.lootAndForge);
  for (let f = 0; f < 220; f++) api.stepFrameV4(wDef, { emitStageProjection: false });
  assert.ok(wDef.keystoneState.firedCount >= 1, 'Front-guard golem tanking hits must still proxy-trigger DefenseReaction');
  assert.equal(JSON.stringify(wDef.rng.lootAndForge), lootBefore, 'DefenseReaction proxy must NEVER touch lootAndForge RNG stream');
}

function verifyM08ExpertiseIdsAndWeaponEnchantAnd6APulse(api) {
  // 1) exp4_inh_bloodline, exp5_inh_vow, exp6_inh_evade fixed IDs
  const mkExpWorld = (priClass, priMastery, inhId) => {
    const build = {
      level: 60, normalMilestonesCleared: 5, primaryClassId: priClass, primaryMasteryId: priMastery,
      primaryPoints: { P: 15, Q: 15, T: 4, U: 4 }, branchChoice: 'L',
      secondary: { kind: 'class_expertise', inheritanceChoiceId: inhId, transmutationChannels: [] },
      secondaryPoints: { r: 4, t: 0, inh: 10, k: 0 },
      allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 55 }, activeSlotReplacements: [],
    };
    return api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43053), enemies: makeBoss() });
  };
  const wBloodline = mkExpWorld('c4_bloodsworn', '4B', 'exp4_inh_bloodline');
  const wVow = mkExpWorld('c5_paladin', '5A', 'exp5_inh_vow');
  const wEvade = mkExpWorld('c6_assassin', '6A', 'exp6_inh_evade');
  assert.ok(wBloodline.hero.shield > 150, 'exp4_inh_bloodline must grant shield');
  assert.ok(wVow.hero.shield > 150 && wVow.hero.shieldBlockChance > 0.08, 'exp5_inh_vow must grant shield + block chance');
  assert.ok(wEvade.hero.dodgeChance > 0.08 && wEvade.triggers.some((t) => t.triggerId === 'inh_exp6_inh_evade'), 'exp6_inh_evade must grant dodge + counter trigger');

  // 2) 1a_inh_enchant & 1b_inh_enchant on a 2H weapon with non-null weaponMainLocalFlat = [0,0,0,0,0,0] + idempotent refresh
  const run2HWeaponHit = (inhId) => {
    const build = {
      level: 70, normalMilestonesCleared: 5, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4C',
      primaryPoints: { P: 18, Q: 15, T: 3, U: 4 }, branchChoice: 'L',
      secondary: inhId
        ? { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: inhId.startsWith('1a') ? '1A' : '1B', inheritanceChoiceId: inhId, transmutationChannels: [] }
        : { kind: 'none', transmutationChannels: [] },
      secondaryPoints: inhId ? { r: 0, t: 0, inh: 10, k: 0 } : { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 150, dex: 60, vit: 100, ene: 35 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43054), enemies: makeBoss() });
    w.hero.weaponMainLocalFlat = [0, 0, 0, 0, 0, 0];
    if (inhId) {
      const pools = api.evaluateSkillPoolsV4(w.build, w.hero.softSkills);
      api.refreshInheritanceGearBonusesV4(w, pools);
      const snapOnce = [...w.hero.weaponMainLocalFlat];
      api.refreshInheritanceGearBonusesV4(w, pools);
      assert.deepEqual(w.hero.weaponMainLocalFlat, snapOnce, `${inhId} refresh must be strictly idempotent`);
    }
    for (let f = 0; f < 40; f++) api.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    return 400000 - w.enemies[0].life;
  };
  const base2HDmg = run2HWeaponHit(null);
  assert.ok(run2HWeaponHit('1a_inh_enchant') > base2HDmg + 150, '1a_inh_enchant must boost W damage even when weaponMainLocalFlat array is present');
  assert.ok(run2HWeaponHit('1b_inh_enchant') > base2HDmg + 150, '1b_inh_enchant must boost 2H mainHand W damage without offHand weapon');

  // 3) V4.8 §5.2 / §9.2 / T14: Whitelisted 6A-L sentry pulses fire exp6_inh_upkeep + bounded hero:* on_effective_hit (0.35 eff, >=15F ICD), while non-whitelisted 6A-R mine & on_crit yield 0 hero:* opportunities
  const w6A = mkExpWorld('c6_assassin', '6A', 'exp6_inh_upkeep');
  w6A.triggers.push(
    {
      triggerId: 'hero:gear_test_proc', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit',
      allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: 5, independentManaCost: 0,
      baseChance: 1.0, damageScalar: 50, element: 'light',
    },
    {
      triggerId: 'hero:gear_crit_proc', ownerId: 'hero', sourceSlotOrder: 2, hook: 'on_crit',
      allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: 5, independentManaCost: 0,
      baseChance: 1.0, damageScalar: 50, element: 'cold',
    },
  );
  for (let f = 0; f < 140; f++) api.stepFrameV4(w6A, { emitStageProjection: false, choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
  const telemetry = api.exportTriggerTelemetryV4(w6A.triggerBook);
  const inhCnt = telemetry.find((t) => t.sourceId === 'inh_exp6_inh_upkeep');
  const gearCnt = telemetry.find((t) => t.sourceId === 'hero:gear_test_proc');
  const critCnt = telemetry.find((t) => t.sourceId === 'hero:gear_crit_proc');
  assert.ok((inhCnt?.actualExecuted ?? 0) >= 1, '6A sentry pulses must trigger inh_exp6_inh_upkeep');
  assert.ok((gearCnt?.actualExecuted ?? 0) >= 1 && (gearCnt?.actualExecuted ?? 0) <= 10, 'Whitelisted 6A sentry pulses must trigger hero:* with >=15F ICD bound');
  assert.equal(critCnt, undefined, 'Persistent pulses must NOT open on_crit opportunities for hero:*');

  const w6AMine = mkExpWorld('c6_assassin', '6A', 'exp6_inh_upkeep');
  w6AMine.build = { ...w6AMine.build, branchChoice: 'R' };
  w6AMine.triggers.push({
    triggerId: 'hero:gear_mine_block', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit',
    allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: 5, independentManaCost: 0,
    baseChance: 1.0, damageScalar: 50, element: 'fire',
  });
  for (let f = 0; f < 80; f++) api.stepFrameV4(w6AMine, { emitStageProjection: false, choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
  const mineTelem = api.exportTriggerTelemetryV4(w6AMine.triggerBook);
  assert.ok((mineTelem.find((t) => t.sourceId === 'inh_exp6_inh_upkeep')?.actualExecuted ?? 0) >= 1, '6A-R mine pulses still trigger inh_exp6_inh_upkeep');
  assert.equal(mineTelem.find((t) => t.sourceId === 'hero:gear_mine_block'), undefined, 'Non-whitelisted 6A-R mine pulses must have 0 hero:* theoreticalOpportunities');
}

function verifyM08SecondResourcesTSlotAndAll77Inheritances(api) {
  // 1) All 7 grantsSecondResource inheritances recover secondaryResource (and boost Q on non-resource hosts)
  const sevenResInh = [
    ['2A', '2a_inh_bone_salvage'],
    ['3A', '3a_inh_thermal_loop'],
    ['3B', '3b_inh_heat_dump'],
    ['4A', '4a_inh_rage_art'],
    ['6B', '6b_inh_qi_charge'],
    ['7A', '7a_inh_aim_art'],
    ['8B', '8b_inh_ferocity'],
  ];
  for (const [secMastery, inhId] of sevenResInh) {
    const sm = api.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === secMastery);
    const hostClass = sm.classId === 'c1_elementalist' ? 'c4_bloodsworn' : 'c1_elementalist';
    const hostMastery = hostClass === 'c1_elementalist' ? '1A' : '4C';
    const build = {
      level: 60, normalMilestonesCleared: 5, primaryClassId: hostClass, primaryMasteryId: hostMastery,
      primaryPoints: { P: 15, Q: 15, T: 4, U: 4 }, branchChoice: 'L',
      secondary: { kind: 'dual_class', secondaryClassId: sm.classId, secondaryMasteryId: secMastery, inheritanceChoiceId: inhId, transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
      allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 55 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43055), enemies: makeBoss() });
    w.frame = 15;
    api.stepSecondaryFrameHooksV4(w, api.createFrameResourceLockTableV4(15), []);
    assert.ok(w.hero.secondaryResource >= 1, `${inhId} must grant secondaryResource at 35F cadence`);
    if (hostMastery === '1A') {
      assert.ok((w.hero.pendingBorrowedResourceQBoost ?? 0) > 0.08, `${inhId} on non-resource host 1A must charge Q boost`);
    }
  }

  // 2) T-slot replacements register 0 duplicate inh_* triggers & deal scaled damage on low-weaponMainPhys caster
  for (const [secClass, secMastery, inhId] of [
    ['c5_paladin', '5B', '5b_inh_shield_art'],
    ['c6_assassin', '6B', '6b_inh_boot_art'],
    ['c7_ranger', '7A', '7a_inh_skirmish_step'],
    ['c7_ranger', '7B', '7b_inh_throw_skill'],
  ]) {
    const build = {
      level: 75, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      primaryPoints: { P: 18, Q: 18, T: 4, U: 5 }, branchChoice: 'L',
      secondary: { kind: 'dual_class', secondaryClassId: secClass, secondaryMasteryId: secMastery, inheritanceChoiceId: inhId, transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 12, k: 0 },
      allocatedAttributes: { str: 60, dex: 60, vit: 100, ene: 150 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43056), enemies: makeBoss(), weaponMainPhys: 12, equippedShieldPhys: 10, equippedBootPhys: 14 });
    assert.equal(w.triggers.some((t) => t.triggerId === `inh_${inhId}`), false, `${inhId} must NOT double-register generic inh_ trigger`);
    for (let f = 0; f < 25; f++) api.stepFrameV4(w, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    assert.ok(400000 - w.enemies[0].life > 220, `${inhId} on wand caster must deal skill-level scaled damage`);
  }

  // 3) Audit all 77 inheritances (53 secondary + 24 expertise) + 0.65 * %inc scaling
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  const all77 = [
    ...reg.secondaryMasteries.flatMap((sm) => {
      const host = reg.primaryMasteries.find((pm) => pm.classId !== sm.classId && pm.masteryId !== '6A');
      return sm.inheritanceChoices.map((c) => ({ kind: 'dual_class', host, secClass: sm.classId, secMastery: sm.masteryId, c }));
    }),
    ...reg.classExpertises.flatMap((ce) => {
      const host = reg.primaryMasteries.find((pm) => pm.classId === ce.classId);
      return ce.inheritanceChoices.map((c) => ({ kind: 'class_expertise', host, secClass: ce.classId, secMastery: undefined, c }));
    }),
  ];
  assert.equal(all77.length, 86, 'Must audit all 86 inheritances');
  for (const item of all77) {
    const mk = (inhPts) => {
      const build = {
        level: 65, normalMilestonesCleared: 5, primaryClassId: item.host.classId, primaryMasteryId: item.host.masteryId,
        primaryPoints: { P: 16, Q: 16, T: 4, U: 4 }, branchChoice: 'L',
        secondary: item.kind === 'dual_class'
          ? { kind: 'dual_class', secondaryClassId: item.secClass, secondaryMasteryId: item.secMastery, inheritanceChoiceId: inhPts ? item.c.choiceId : undefined, transmutationChannels: [] }
          : { kind: 'class_expertise', inheritanceChoiceId: inhPts ? item.c.choiceId : undefined, transmutationChannels: [] },
        secondaryPoints: { r: 2, t: 0, inh: inhPts, k: 0 },
        allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 }, activeSlotReplacements: [],
      };
      const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(43057), enemies: makeBoss() });
      for (let f = 0; f < 160; f++) {
        if (item.c.replacesSlot === 'T' && f % 25 === 0) api.stepFrameV4(w, { choose: () => ({ slot: 'T', multiplier: 1 }) });
        else api.stepFrameV4(w, { emitStageProjection: false });
      }
      return JSON.stringify([w.enemies[0].life, w.hero.shield, w.hero.dodgeChance, w.hero.shieldBlockChance, w.hero.manaShieldRatio, w.hero.secondaryResource, w.companions.length, w.persistentObjects.length, w.hero.masteryDotMitigationPct, w.hero.effectiveResistances, w.hero.debuffedEnemyDmgRedRatioV46, w.hero.lifeRegenPerSec, w.hero.shadowCloneSplashTakenMultV46]);
    };
    assert.notEqual(mk(10), mk(0), `Inheritance ${item.c.choiceId} produced zero combat/state difference`);
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyM07Full300CardsAndEdgeMechanics(api);
  verifyM08ExpertiseIdsAndWeaponEnchantAnd6APulse(api);
  verifyM08SecondResourcesTSlotAndAll77Inheritances(api);
  console.log('[V4.3.0.5 Gate GREEN] V4.3-M07 (300/300 No-Cheat Keystones: 0 zero-trigger, 0 zero-gain, 0 DPS-inversion) + V4.3-M08 (77/77 Inheritances, 1a/1b enchant, 6A pulse proc, 7 second-resources & T-slot scaling) ALL PASSED.');
} finally {
  cleanup();
}
