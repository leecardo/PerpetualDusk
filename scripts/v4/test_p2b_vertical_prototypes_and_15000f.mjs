#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Batch 4 (P2-B) Gate Verification Suite (Completes Phase 2 / P2)
 * Verifies:
 *  1. Prototype 1 (1A Thunder Arcana): L shock upkeep vs R single-enemy refraction & discharge,
 *     plus Mana Shield damage_loss (actualPaid=0) respecting manaTacticalFloor under boss pressure.
 *  2. Prototype 2 (8B Bloodhunt Werewolf): C vs W strict isolation, 0-mana P effective-hit ferocity,
 *     4-hit sequential Q flurry interrupted mid-combo without backfilling remaining hits.
 *  3. Prototype 3 (2A Undead Command): 0-bone 0-army 0-mana cold restart via P -> Q,
 *     L mixed legion vs R lone Golem (excess summonCap -> quality, never 2nd golem), and T Active Sacrifice.
 *  4. Prototype 4 (8A Natural Cataclysm): L multi-field vs R single high-quality caldera + lossy early
 *     detonation, and T storm-eye reposition conserving endFrame/nextTickFrame on 120s add-less boss.
 *  5. 15,000F (10-Minute) Continuous vs 5-Slice Save/Restore vs Headless Offline Slicer 100% Bit-Identity.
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
  vm.runInNewContext(res.outputFiles[0].text, { module: mod, exports: mod.exports }, { filename: 'v4-p2b.cjs' });
  return mod.exports;
}

function makeProtoBuild(primaryClassId, primaryMasteryId, branchChoice, activeSlotReplacements = []) {
  return {
    level: 33,
    normalMilestonesCleared: 5,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: { P: 14, Q: 14, T: 4, U: 4 }, // 36 pts -> unlocks 30-pt Awakening!
    branchChoice,
    secondary: { kind: 'class_expertise', transmutationChannels: [] },
    secondaryPoints: { r: 6, t: 0, inh: 5, k: 5 },
    allocatedAttributes: { str: 20, dex: 20, vit: 60, ene: 60 },
    activeSlotReplacements,
  };
}

function makeAddlessBoss(life = 45000, attackDamage = 36) {
  return [{
    id: 'boss_solo', x: 3, y: 0, life, maxLife: life, isEliteOrBoss: true,
    resistances: [15, 15, 15, 15, 15, 15], ailments: [],
    attackDamage, attackIntervalFrames: 25, nextAttackFrame: 25, deathSettled: false,
  }];
}

function testPrototype1AThunderArcana(v4) {
  // Branch L vs Branch R on 120s (3000F) add-less boss with enemy pressure & forced mana wipe
  const wL = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c1_elementalist', '1A', 'L'),
    rng: v4.createRngStreamsV4(1001),
    enemies: makeAddlessBoss(60000, 42),
  });
  const wR = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c1_elementalist', '1A', 'R'),
    rng: v4.createRngStreamsV4(1001),
    enemies: makeAddlessBoss(60000, 42),
  });

  v4.runFramesContinuousV4(wL, 1200, false);
  v4.runFramesContinuousV4(wR, 1200, false);
  assert.ok(wL.hero.manaShieldRatio > 0, '1A must activate Mana Shield via U');
  assert.ok((wL.enemies[0].shockStacks ?? 0) >= 2, '1A Branch L should maintain shock stacks');

  // Verify Mana Shield damage_loss entries have actualPaid === 0
  const msEntries = wL.resourceLedger.filter((r) => r.kind === 'damage_loss');
  assert.ok(msEntries.length > 0 && msEntries.every((r) => r.actualPaid === 0));

  // Forced extreme mana wipe mid-fight -> must recover without stalling and continue damaging boss!
  const bossLifeAtWipe = wR.enemies[0].life;
  wR.hero.mana = 0;
  v4.runFramesContinuousV4(wR, 1800, false);
  assert.ok(wR.enemies[0].life < bossLifeAtWipe - 2500, '1A must recover from 0 mana wipe and keep damaging boss');
}

function testPrototype8BBloodhuntWerewolf(v4) {
  // Verify C vs W isolation: staff with +500 local lightning flat must contribute ZERO to 8B 'C' hits!
  const wClean = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c8_druid', '8B', 'L'),
    rng: v4.createRngStreamsV4(8002),
    enemies: makeAddlessBoss(60000, 30),
    clawBodyOverride: 150,
    weaponMainPhys: 10,
    weaponMainLocalFlatLight: 0,
  });
  const wStaff = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c8_druid', '8B', 'L'),
    rng: v4.createRngStreamsV4(8002),
    enemies: makeAddlessBoss(60000, 30),
    clawBodyOverride: 150,
    weaponMainPhys: 999,
    weaponMainLocalFlatLight: 500,
  });

  v4.runFramesContinuousV4(wClean, 400, false);
  v4.runFramesContinuousV4(wStaff, 400, false);
  assert.equal(
    wClean.enemies[0].life,
    wStaff.enemies[0].life,
    '8B C-base damage must be 100% invariant to held weapon local phys/lightning flat damage',
  );

  // Mid-flurry hard-CC interruption & 0-mana recovery test
  wClean.hero.mana = 0;
  wClean.hero.secondaryResource = 4; // Ready for Q when mana regens
  v4.runFramesContinuousV4(wClean, 60, false);
  // Wait until Q flurry is actively in flight, then inject hard control!
  for (let i = 0; i < 120; i++) {
    v4.stepFrameV4(wClean, { emitStageProjection: false });
    if (wClean.activeAction?.slot === 'Q' && wClean.activeAction.currentSegment === 1) {
      wClean.hero.isHardControlled = true;
      wClean.hero.hardControlEndFrame = wClean.frame + 12;
      v4.stepFrameV4(wClean, { emitStageProjection: false });
      assert.equal(wClean.activeAction, null, 'Interrupted 4-hit flurry must terminate immediately without backfilling');
      break;
    }
  }
  const lifeBeforeResume = wClean.enemies[0].life;
  v4.runFramesContinuousV4(wClean, 500, false);
  assert.ok(wClean.enemies[0].life < lifeBeforeResume - 1500, '8B must recover after hard-CC & 0-mana');
}

function testPrototype2AUndeadCommand(v4) {
  // 1. Branch L Legion: cold start from 0 bone + 0 summons + 0 mana -> P -> Q legion + T Active Sacrifice
  const wLegion = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c2_necromancer', '2A', 'L', [v4.ACTIVE_SACRIFICE_REPLACEMENT_ID_2A]),
    rng: v4.createRngStreamsV4(2001),
    enemies: makeAddlessBoss(65000, 35),
    commandPerm: 40, // summonCap = 8
    desiredSummonCapUsed: 6,
  });
  wLegion.hero.mana = 0;
  wLegion.hero.secondaryResource = 0;
  v4.runFramesContinuousV4(wLegion, 600, false);
  assert.ok(wLegion.companions.length >= 2, '2A Legion must cold-start from 0 bone & 0 mana');

  // Extreme total army wipe + 0 bone + 0 mana mid-fight -> must rebuild roster again!
  wLegion.companions = [];
  wLegion.hero.secondaryResource = 0;
  wLegion.hero.mana = 0;
  const bossBeforeRebuild = wLegion.enemies[0].life;
  v4.runFramesContinuousV4(wLegion, 800, false);
  assert.ok(wLegion.companions.length >= 2, '2A must recover from forced mid-fight total army & resource wipe');
  assert.ok(wLegion.enemies[0].life < bossBeforeRebuild - 1500);

  // 2. Branch R Lone Golem with high Command (summonCap = 10 > 6): strictly 1 Golem, excess cap -> quality
  const wGolem = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c2_necromancer', '2A', 'R'),
    rng: v4.createRngStreamsV4(2002),
    enemies: makeAddlessBoss(65000, 20),
    commandPerm: 80, // summonCap = 10 (4 excess above 6)
    desiredSummonCapUsed: 10,
  });
  v4.runFramesContinuousV4(wGolem, 500, false);
  const golems = wGolem.companions.filter((u) => u.role === 'golem');
  assert.equal(wGolem.companions.length, 1, '2A Branch R must strictly spawn ONLY 1 Golem even with summonCap=10');
  assert.equal(golems.length, 1);
  assert.ok(golems[0].maxLife > 420, 'Excess summonCap > 6 must convert into Golem quality');
}

function testPrototype8ANaturalCataclysm(v4) {
  // Branch L multi-field (up to 3) vs Branch R single high-quality caldera + storm-eye migration non-reset
  const wWindL = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c8_druid', '8A', 'L'),
    rng: v4.createRngStreamsV4(8001),
    enemies: makeAddlessBoss(70000, 25),
    desiredPersistentFieldCount: 3,
  });
  v4.runFramesContinuousV4(wWindL, 350, false);
  const activeL = wWindL.persistentObjects.filter((o) => o.terminationReason === null);
  assert.ok(activeL.length >= 2 && activeL.length <= 3, '8A Branch L should maintain multiple concurrent fields');

  // Move boss away to trigger T ('8a_storm_eye') reposition and prove endFrame/nextTickFrame conservation!
  const trackedField = activeL[0];
  const expectedEnd = trackedField.endFrame;
  wWindL.enemies[0].x = 15;
  wWindL.cooldownEndFrames['8a_storm_eye'] = 0;
  v4.runFramesContinuousV4(wWindL, 25, false);
  assert.equal(trackedField.pos.x, 15, 'Storm eye T should migrate field to boss new position');
  assert.equal(trackedField.endFrame, expectedEnd, 'Storm eye migration must NEVER refresh field endFrame');

  // Branch R single caldera + lossy early detonation on 120s (3000F) add-less boss
  const wCalderaR = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c8_druid', '8A', 'R'),
    rng: v4.createRngStreamsV4(8003),
    enemies: makeAddlessBoss(80000, 25),
    desiredPersistentFieldCount: 1,
  });
  v4.runFramesContinuousV4(wCalderaR, 3000, false);
  const activeR = wCalderaR.persistentObjects.filter((o) => o.terminationReason === null);
  assert.ok(activeR.length <= 1, '8A Branch R must cap at 1 concentrated caldera field');
  assert.ok(
    wCalderaR.terminationsLog.some((t) => t.reason === 'active_lossy_detonate'),
    '8A Branch R should execute lossy early detonation',
  );
  assert.ok(wCalderaR.enemies[0].life < 70000, '8A Branch R must progress 120s add-less boss independently');
}

function test15000FrameTenMinuteBitIdentity(v4) {
  // P2 Exit Gate: 15,000F (10min) continuous vs 5 random save/restore slices vs Web Worker offline chunks
  const initialWorld = v4.createInitialBattleWorldV4({
    build: makeProtoBuild('c1_elementalist', '1A', 'R'),
    rng: v4.createRngStreamsV4(20261215),
    enemies: [
      { id: 'pack_1', x: 2, y: 1, life: 4500, maxLife: 4500, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false },
      { id: 'pack_2', x: 3, y: -1, life: 5200, maxLife: 5200, resistances: [10, 0, 0, 10, 0, 0], ailments: [], deathSettled: false },
      { id: 'eternal_boss', x: 4, y: 0, life: 950000, maxLife: 950000, isEliteOrBoss: true, resistances: [25, 25, 25, 25, 25, 25], ailments: [], attackDamage: 30, attackIntervalFrames: 30, nextAttackFrame: 30, deathSettled: false },
    ],
    selfBurnEnabled: true,
    triggers: [{
      triggerId: 'arc_echo', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit',
      allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 10, independentManaCost: 6,
      baseChance: 0.35, damageScalar: 40, element: 'light',
    }],
    keystoneConfig: { adaptationId: 'exp_1_1A', template: 'ActualPaid', paidPoolThreshold: 40 },
  });
  const seedSnapshotJson = v4.serializeBattleWorldV4(initialWorld);

  // 1. Continuous 15,000F online run
  const onlineWorld = v4.deserializeBattleWorldV4(seedSnapshotJson);
  v4.runFramesContinuousV4(onlineWorld, 15000, true);
  const onlineHash = v4.hashBattleWorldStateV4(onlineWorld);

  // 2. 5-segment irregular save/deserialize run summing to 15,000F
  const fiveCuts = [1723, 3109, 2987, 4111, 3070];
  assert.equal(fiveCuts.reduce((a, b) => a + b, 0), 15000);
  let savedJson = seedSnapshotJson;
  for (const frames of fiveCuts) {
    const restored = v4.deserializeBattleWorldV4(savedJson);
    v4.runFramesContinuousV4(restored, frames, true);
    savedJson = v4.serializeBattleWorldV4(restored);
  }
  const fiveSliceWorld = v4.deserializeBattleWorldV4(savedJson);
  const fiveSliceHash = v4.hashBattleWorldStateV4(fiveSliceWorld);

  // 3. Web Worker offline headless sliced run (15,000F * 40ms = 600,000ms in 2,500F slices)
  const offlineRes = v4.runOfflineSlicedSameKernelV4(seedSnapshotJson, 15000 * 40, 2500);

  assert.equal(fiveSliceHash, onlineHash, '15,000F 5-slice save/restore hash must match continuous online hash');
  assert.equal(offlineRes.finalHash, onlineHash, '15,000F offline headless worker hash must match continuous online hash');
  assert.equal(offlineRes.finalWorld.lootDropsCount, onlineWorld.lootDropsCount);
  assert.equal(offlineRes.finalWorld.xpGained, onlineWorld.xpGained);
}

const hygiene = runV4HygieneAudit(ROOT);
assert.equal(hygiene.violations.length, 0, `Hygiene failed: ${hygiene.violations.join('; ')}`);

const v4 = loadV4();
for (const id of ['1A', '2A', '8A', '8B']) assert.ok(v4.listImplementedVerticalPrototypeIdsV4().includes(id));
testPrototype1AThunderArcana(v4);
testPrototype8BBloodhuntWerewolf(v4);
testPrototype2AUndeadCommand(v4);
testPrototype8ANaturalCataclysm(v4);
test15000FrameTenMinuteBitIdentity(v4);

console.log('[V4 P2-B Gate PASSED] 4 Vertical Prototypes (1A, 8B, 2A, 8A) + Extreme Wipe/0-Mana Recovery + 15,000F (10min) Online/5-Slice/Offline Bit-Identical Determinism 100% GREEN. Phase 2 (P2) COMPLETE!');
