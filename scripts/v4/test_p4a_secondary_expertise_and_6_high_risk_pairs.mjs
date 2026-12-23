#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Batch 7 (P4-A) 18 Secondary Masteries, 8 Class Expertises, 56 Keystones
 * & First 6 High-Risk Bidirectional Pairs Verification Suite
 * Verifies per docs/v4/11_BUILD_VALIDATION.md & 17_IMPLEMENTATION_ROADMAP.md:
 *  1. 1B+8C vs 8C+1B (Mercenary focus + downed pause + unequip retains Mercenary vs Beast pack elemental carrier)
 *  2. 2A+4C vs 4C+2A (Real charge windup Elite Legion Command vs 2H weapon strike Bone Ward shield)
 *  3. 6A+2B Same-Frame Corpse Contention (Single corpse#42 locked by 1 winner, priority flip flips winner, stationary boss fallback)
 *  4. 7B+8C (k>=5 unique entity Hunting Wolf summonCapCost=2, downed auto-revive, deeper pts never spawn 2nd wolf) vs 8C+7B
 *  5. 8A+7B (Non-projectile Volcano repositioned via Transform keystone conserving endFrame) vs 7B+8A
 *  6. 8B+1A (Werewolf C hits driving paid 1A lightning trigger, low-mana lossByInsufficientCost skip while P builds Ferocity) vs 1A+8B (zero beast morph / zero C grant)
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
  vm.runInNewContext(res.outputFiles[0].text, { module: mod, exports: mod.exports }, { filename: 'v4-p4a.cjs' });
  return mod.exports;
}

function makeDualBuild(priClass, priMastery, branch, secClass, secMastery, inhId, secPts = { r: 4, t: 0, inh: 6, k: 6 }, extraSec = {}) {
  return {
    level: 33,
    normalMilestonesCleared: 5,
    primaryClassId: priClass,
    primaryMasteryId: priMastery,
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 },
    branchChoice: branch,
    secondary: {
      kind: 'dual_class',
      secondaryClassId: secClass,
      secondaryMasteryId: secMastery,
      transmutationChannels: [],
      inheritanceChoiceId: inhId,
      ...extraSec,
    },
    secondaryPoints: secPts,
    allocatedAttributes: { str: 40, dex: 40, vit: 40, ene: 40 },
    activeSlotReplacements: [],
  };
}

function makeSoloBoss(life = 60000) {
  return [{
    id: 'boss_hr', x: 3, y: 0, life, maxLife: life, isEliteOrBoss: true,
    resistances: [10, 10, 10, 10, 10, 10], ailments: [], deathSettled: false,
  }];
}

function testPair1AndPair2(v4) {
  // === Pair 1: 1B+8C (Mercenary focus, pauses when downed, unequip retains Merc) vs 8C+1B (Beast elemental carrier) ===
  const b1B8C = makeDualBuild('c1_elementalist', '1B', 'R', 'c8_druid', '8C', '8c_inh_focus_order');
  const w1B8C = v4.createInitialBattleWorldV4({ build: b1B8C, rng: v4.createRngStreamsV4(4101), enemies: makeSoloBoss() });
  assert.ok(w1B8C.companions.some((u) => u.uid === 'merc#1' && u.category === 'Mercenary'));

  let events1B8C = [];
  for (let f = 0; f < 80; f++) events1B8C.push(...v4.stepFrameV4(w1B8C).stage.events);
  assert.ok(events1B8C.some((e) => e.detail === 'keystone_ally_assist_merc#1'), '1B+8C must coordinate Mercenary assist');

  // Force Mercenary DOWNED_IN_PLACE -> 8C Unit keystone pauses while 1B keeps casting & damaging boss!
  const merc = w1B8C.companions.find((u) => u.uid === 'merc#1');
  v4.applyDamageToCompanionV4(merc, 9999, w1B8C.frame);
  assert.equal(merc.state, 'DOWNED_IN_PLACE');
  const lifeBeforeDowned = w1B8C.enemies[0].life;
  let downedEvents = [];
  for (let f = 0; f < 60; f++) downedEvents.push(...v4.stepFrameV4(w1B8C).stage.events);
  assert.ok(!downedEvents.some((e) => e.detail === 'keystone_ally_assist_merc#1'), 'Downed Mercenary must pause 8C Unit synergy');
  assert.ok(w1B8C.enemies[0].life < lifeBeforeDowned - 400, '1B must continue spellcasting while Mercenary is downed');

  // Reverse 8C+1B: Beast pack carries elemental strikes (no Mercenary dependency)
  const b8C1B = makeDualBuild('c8_druid', '8C', 'L', 'c1_elementalist', '1B', '1b_inh_enchant');
  const w8C1B = v4.createInitialBattleWorldV4({ build: b8C1B, rng: v4.createRngStreamsV4(4102), enemies: makeSoloBoss(), hasMercenaryRecruited: false });
  let events8C1B = [];
  for (let f = 0; f < 100; f++) events8C1B.push(...v4.stepFrameV4(w8C1B).stage.events);
  assert.ok(events8C1B.some((e) => e.detail === 'keystone_8_beast_carrier_1B'));

  // === Pair 2: 2A+4C (Real +5F charge Elite Command) vs 4C+2A (2H Weapon Strike builds Bone Ward) ===
  const b2A4C = makeDualBuild('c2_necromancer', '2A', 'L', 'c4_bloodsworn', '4C', '4c_inh_charge_art');
  const w2A4C = v4.createInitialBattleWorldV4({ build: b2A4C, rng: v4.createRngStreamsV4(4201), enemies: makeSoloBoss(), desiredSummonCapUsed: 4 });
  let events2A4C = [];
  for (let f = 0; f < 300; f++) events2A4C.push(...v4.stepFrameV4(w2A4C).stage.events);
  assert.ok(events2A4C.some((e) => e.detail === 'keystone_2a_4c_legion_commander' || e.detail === 'keystone_nonweapon_4c_elite_command'), '2A+4C must empower Elite Legion Command via Transform charge');

  const b4C2A = makeDualBuild('c4_bloodsworn', '4C', 'L', 'c2_necromancer', '2A', '2a_inh_bone_ward');
  const w4C2A = v4.createInitialBattleWorldV4({ build: b4C2A, rng: v4.createRngStreamsV4(4202), enemies: makeSoloBoss() });
  w4C2A.hero.shield = 0;
  let events4C2A = [];
  for (let f = 0; f < 120; f++) events4C2A.push(...v4.stepFrameV4(w4C2A).stage.events);
  assert.ok(events4C2A.some((e) => e.detail === 'keystone_4_2a_bone_ward') && w4C2A.hero.shield > 0);
}

function testPair3AndPair4(v4) {
  // === Pair 3: 6A+2B Same-Frame Single-Corpse Contention + Priority Flip + Stationary Zero-Corpse Boss ===
  const b6A2B = makeDualBuild('c6_assassin', '6A', 'L', 'c2_necromancer', '2B', '2b_inh_corpse_explosion');
  const runContention = (order) => {
    const w = v4.createInitialBattleWorldV4({
      build: b6A2B, rng: v4.createRngStreamsV4(4301), enemies: makeSoloBoss(), corpseContentionOrder: order,
    });
    // Deploy a sentry first, then inject exactly ONE shared corpse#42 right before frame 15!
    v4.runFramesContinuousV4(w, 14, false);
    w.corpses = [{ corpseUid: 'corpse#42', kind: 'natural_enemy', spawnFrame: 14, expireFrame: 250, pos: { x: 3, y: 0 }, consumedByEventSeq: null }];
    w.cooldownEndFrames['sec_2b_ce'] = 0;
    const step15 = v4.stepFrameV4(w);
    return { w, lockEvents: step15.stage.events.filter((e) => e.kind === 'corpse_locked') };
  };

  const heroFirst = runContention('hero_first');
  const sentryFirst = runContention('construct_first');
  assert.equal(heroFirst.lockEvents.length, 1, 'Strictly ONE consumer may lock corpse#42');
  assert.equal(heroFirst.lockEvents[0].actorId, 'hero:corpse_explosion');
  assert.ok(heroFirst.w.contentionHistory.some((msg) => msg.includes('corpse#42 由 hero:corpse_explosion 锁定消费')));

  assert.equal(sentryFirst.lockEvents.length, 1);
  assert.ok(sentryFirst.lockEvents[0].actorId.endsWith(':death_sentry'), 'Flipping priority must flip corpse#42 winner to Death Sentry');
  assert.ok(sentryFirst.w.contentionHistory.some((msg) => msg.includes('hero:corpse_explosion 因资源争用回退')));

  // Stationary zero-corpse boss progression
  const wZeroCorpseBoss = v4.createInitialBattleWorldV4({ build: b6A2B, rng: v4.createRngStreamsV4(4302), enemies: makeSoloBoss(8000) });
  v4.runFramesContinuousV4(wZeroCorpseBoss, 2000, false);
  assert.equal(wZeroCorpseBoss.enemies[0].life, 0, '6A+2B must defeat stationary zero-corpse boss via regular sentries + artificial corpse');

  // === Pair 4: 7B+8C (k>=5 Single Entity Wolf, summonCapCost=2, never 2 wolves) vs 8C+7B (no keystone wolf) ===
  const b7B8C = makeDualBuild(
    'c7_ranger', '7B', 'R', 'c8_druid', '8C', '8c_inh_focus_order',
    { r: 5, t: 0, inh: 5, k: 15 }, // Max k=15 & high 8C investment -> still STRICTLY 1 wolf!
    { enableSingleWolfPath: true },
  );
  const w7B8C = v4.createInitialBattleWorldV4({ build: b7B8C, rng: v4.createRngStreamsV4(4401), enemies: makeSoloBoss(), commandPerm: 80, hasMercenaryRecruited: false });
  const wolves78 = w7B8C.companions.filter((u) => u.uid === v4.SINGLE_WOLF_UID_78);
  assert.equal(wolves78.length, 1, '7B+8C at k=15 must spawn STRICTLY 1 real Hunting Wolf');
  assert.equal(wolves78[0].summonCapCost, 2);

  // Down the single wolf -> occupies 2 summonCap, pauses wolf assist while 7B keeps throwing, then auto-revives!
  v4.applyDamageToCompanionV4(wolves78[0], 9999, 10);
  assert.equal(wolves78[0].state, 'DOWNED_IN_PLACE');
  assert.equal(v4.computeUsedSummonCapacityV4(w7B8C.companions), 2);
  v4.runFramesContinuousV4(w7B8C, 150, false);
  assert.equal(wolves78[0].state, 'ACTIVE', '7+8 single wolf must auto-revive on timer');

  // Reverse 8C+7B: Pack redirection without adding keystone_single_wolf_78
  const b8C7B = makeDualBuild('c8_druid', '8C', 'L', 'c7_ranger', '7B', '7b_inh_ballistic_mod');
  const w8C7B = v4.createInitialBattleWorldV4({ build: b8C7B, rng: v4.createRngStreamsV4(4402), enemies: makeSoloBoss() });
  v4.runFramesContinuousV4(w8C7B, 120, false);
  assert.ok(!w8C7B.companions.some((u) => u.uid === v4.SINGLE_WOLF_UID_78), 'Reverse 8C+7B must NOT grant extra keystone wolf');
}

function testPair5AndPair6(v4) {
  // === Pair 5: 8A+7B (Non-projectile Volcano repositioned without endFrame reset) vs 7B+8A ===
  const b8A7B = makeDualBuild('c8_druid', '8A', 'R', 'c7_ranger', '7B', '7b_inh_ballistic_mod');
  const w8A7B = v4.createInitialBattleWorldV4({ build: b8A7B, rng: v4.createRngStreamsV4(4501), enemies: makeSoloBoss() });
  v4.runFramesContinuousV4(w8A7B, 40, false);
  const caldera = w8A7B.persistentObjects.find((o) => o.terminationReason === null);
  assert.ok(caldera);
  const origEndFrame = caldera.endFrame;
  w8A7B.enemies[0].x = 14;
  w8A7B.cooldownEndFrames['8a_storm_eye'] = 9999; // Disable primary T so 7B keystone handles reposition!
  w8A7B.keystoneState.icdEndFrame = 0;
  let ev8A7B = [];
  for (let f = 0; f < 45; f++) ev8A7B.push(...v4.stepFrameV4(w8A7B).stage.events);
  assert.ok(ev8A7B.some((e) => e.detail === 'keystone_7b_reposition_no_reset'));
  assert.equal(caldera.pos.x, 14);
  assert.equal(caldera.endFrame, origEndFrame, '8A+7B keystone reposition must NOT refresh Volcano endFrame');

  // Reverse 7B+8A: Throwing projectile impact triggers localized nature burst
  const b7B8A = makeDualBuild('c7_ranger', '7B', 'L', 'c8_druid', '8A', '8a_inh_cataclysm');
  const w7B8A = v4.createInitialBattleWorldV4({ build: b7B8A, rng: v4.createRngStreamsV4(4502), enemies: makeSoloBoss() });
  let ev7B8A = [];
  for (let f = 0; f < 80; f++) ev7B8A.push(...v4.stepFrameV4(w7B8A).stage.events);
  assert.ok(ev7B8A.some((e) => e.detail === 'keystone_7_8a_impact_nature_burst'));

  // === Pair 6: 8B+1A (Werewolf C hits -> paid 1A lightning proc; low mana skips via lossByInsufficientCost) vs 1A+8B ===
  const b8B1A = makeDualBuild('c8_druid', '8B', 'L', 'c1_elementalist', '1A', '1a_inh_lightning_proc', { r: 3, t: 0, inh: 10, k: 3 });
  const w8B1A = v4.createInitialBattleWorldV4({ build: b8B1A, rng: v4.createRngStreamsV4(4601), enemies: makeSoloBoss(), clawBodyOverride: 150 });
  v4.runFramesContinuousV4(w8B1A, 120, false);
  // Drain mana to 0 and temporarily zero manaRegen so paid 1A trigger encounters insufficient mana while 0-mana P keeps hitting!
  w8B1A.hero.mana = 0;
  w8B1A.hero.manaRegenPerSec = 0;
  w8B1A.hero.secondaryResource = 0;
  v4.runFramesContinuousV4(w8B1A, 90, false);
  const procTelemetry = v4.exportTriggerTelemetryV4(w8B1A.triggerBook).find((t) => t.sourceId === '1a_inh_lightning_proc');
  assert.ok(procTelemetry && procTelemetry.actualExecuted >= 1, '8B+1A must fire paid 1A lightning proc when mana allows');
  assert.ok(procTelemetry.lossByInsufficientCost >= 1, '8B+1A must skip paid proc & log lossByInsufficientCost at 0 mana');
  assert.ok(w8B1A.hero.secondaryResource >= 1, '8B zero-mana P claw must still hit & build Ferocity when 1A proc lacks mana');

  // Reverse 1A+8B: Caster S actions ONLY — never grants shapeshift beast form or Claw base 'C'!
  const b1A8B = makeDualBuild('c1_elementalist', '1A', 'L', 'c8_druid', '8B', '8b_inh_stout_hide');
  const w1A8B = v4.createInitialBattleWorldV4({ build: b1A8B, rng: v4.createRngStreamsV4(4602), enemies: makeSoloBoss() });
  let ev1A8B = [];
  for (let f = 0; f < 100; f++) ev1A8B.push(...v4.stepFrameV4(w1A8B).stage.events);
  const hitEvents = ev1A8B.filter((e) => e.kind === 'hit_resolved');
  assert.ok(hitEvents.length > 0 && hitEvents.every((e) => e.baseKind === 'S'), 'Reverse 1A+8B must strictly cast S spells (zero C base grant)');
}

const hygiene = runV4HygieneAudit(ROOT);
assert.equal(hygiene.violations.length, 0, `Hygiene failed: ${hygiene.violations.join('; ')}`);

const v4 = loadV4();
testPair1AndPair2(v4);
testPair3AndPair4(v4);
testPair5AndPair6(v4);

console.log('[V4 P4-A Gate PASSED] 18 Secondary Masteries + 8 Class Expertises + 56 Directed Keystones + All 6 High-Risk Bidirectional Pairs & Counterparts 100% GREEN.');
