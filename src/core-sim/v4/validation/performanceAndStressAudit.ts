/**
 * PerpetualDusk V4 · Extreme Concurrent Object Stress Soak & Deterministic Bounds Auditor (Phase 5)
 * Tests 12 summons + 12 constructs + 9x4 split projectiles + 4 persistent fields concurrently
 * across multi-thousand-frame combat with zero OOB, zero NaN, and bounded ledger/object pools.
 */

import { createRngStreamsV4 } from '../foundation/rng.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { createInitialBattleWorldV4, stepFrameV4, type SimBattleWorldV4, type SimEnemyEntityV4 } from '../runtime/frameStepper.js';
import { spawnOrMaintainPersistentObjectV4 } from '../runtime/persistentObjects.js';
import { spawnProjectileBatchV4 } from '../runtime/projectiles.js';
import { constructCanonicalBuildForCardV4 } from './cardMatrixValidator.js';

export interface ExtremeConcurrencySoakReportV4 {
  readonly framesSimulated: number;
  readonly peakCompanions: number;
  readonly peakConstructs: number;
  readonly peakProjectiles: number;
  readonly peakFields: number;
  readonly maxResourceLedgerLen: number;
  readonly oobOrNanViolations: number;
  readonly passed: boolean;
}

function makeDenseEnemyWave(waveSeq: number): SimEnemyEntityV4[] {
  const list: SimEnemyEntityV4[] = [];
  for (let i = 0; i < 8; i++) {
    list.push({
      id: `soak_w${waveSeq}_e${i}`,
      x: 2.5 + (i % 4) * 1.4,
      y: (i % 3) - 1,
      life: i === 0 ? 18000 : 3800,
      maxLife: i === 0 ? 18000 : 3800,
      isEliteOrBoss: i === 0,
      resistances: [20, 20, 20, 20, 20, 20],
      ailments: [],
      attackDamage: 18,
      attackIntervalFrames: 22,
      deathSettled: false,
    });
  }
  return list;
}

function populateTwelveSummons(world: SimBattleWorldV4): void {
  world.hero.summonCap = 12;
  world.hero.constructCap = 12;
  world.companions = [];
  const roles = ['skeleton_guard', 'wolf', 'bear', 'raven', 'vine', 'golem'] as const;
  for (let i = 0; i < 12; i++) {
    const role = roles[i % roles.length];
    world.companions.push({
      uid: `soak_sum_${i}`,
      role,
      category: role === 'skeleton_guard' || role === 'golem' ? 'Undead' : 'Beast',
      summonCapCost: 1,
      constructCapCost: 0,
      state: 'ACTIVE',
      life: 620,
      maxLife: 620,
      reviveEndFrame: null,
      attackScalar: 22,
      actionIntervalFrames: 18 + (i % 5),
      nextActionFrame: 5 + i,
      pos: { x: 1.4 + (i % 3) * 0.4, y: (i % 3) - 1 },
    });
  }
}

function maintainTwelveConstructsAndFourFields(world: SimBattleWorldV4): void {
  for (let c = 0; c < 12; c++) {
    spawnOrMaintainPersistentObjectV4(
      world.persistentObjects,
      {
        uid: `soak_construct_${c}`,
        kind: 'sentry',
        ownerId: 'hero',
        carrierId: null,
        pos: { x: 1.5 + (c % 4) * 0.8, y: (c % 3) - 1 },
        spawnFrame: world.frame,
        endFrame: world.frame + 180,
        periodFrames: 15,
        nextTickFrame: world.frame + 5 + (c % 10),
        maxCountGroup: 'soak_construct_pool',
        maxGroupInstances: 12,
        element: 'light',
        basePulseScalar: 24,
        radius: 5,
        remainingCharges: null,
        terminationReason: null,
      },
      true,
      world.terminationsLog,
    );
  }
  const fieldElements = ['cold', 'fire', 'phys', 'magic'] as const;
  for (let f = 0; f < 4; f++) {
    spawnOrMaintainPersistentObjectV4(
      world.persistentObjects,
      {
        uid: `soak_field_${f}`,
        kind: 'field_hit',
        ownerId: 'hero',
        carrierId: null,
        pos: { x: 3.2 + f * 0.9, y: (f % 3) - 1 },
        spawnFrame: world.frame,
        endFrame: world.frame + 160,
        periodFrames: 12,
        nextTickFrame: world.frame + 4 + f * 2,
        maxCountGroup: `soak_field_grp_${f}`,
        maxGroupInstances: 2,
        element: fieldElements[f],
        basePulseScalar: 28,
        radius: 4.5,
        remainingCharges: null,
        terminationReason: null,
      },
      true,
      world.terminationsLog,
    );
  }
}

function injectNineByFourSplitProjectiles(world: SimBattleWorldV4, batchSeq: number): void {
  const batchId = `soak_9x4_${batchSeq}`;
  const primary = spawnProjectileBatchV4({
    batchId,
    rootId: `root_soak_${batchSeq}`,
    ownerId: 'hero',
    origin: { x: 0, y: 0 },
    targetPos: { x: 4.2, y: 0 },
    count: 9,
    routeMultiplier: 1.0,
    split: 4,
  });
  world.projectileBatches[batchId] = primary.tracker;
  world.projectiles.push(...primary.projectiles);

  const childBatchId = `soak_children_${batchSeq}`;
  const children = spawnProjectileBatchV4({
    batchId: childBatchId,
    rootId: `root_soak_${batchSeq}`,
    ownerId: 'hero',
    origin: { x: 2.0, y: 0 },
    targetPos: { x: 5.5, y: 0.4 },
    count: 36,
    routeMultiplier: 0.65,
  });
  world.projectileBatches[childBatchId] = children.tracker;
  world.projectiles.push(...children.projectiles);
}

function checkWorldInvariants(world: SimBattleWorldV4): number {
  let violations = 0;
  if (!Number.isFinite(world.hero.life) || world.hero.life < 0 || world.hero.life > world.hero.maxLife + 1e-6) violations++;
  if (!Number.isFinite(world.hero.mana) || world.hero.mana < -1e-6 || world.hero.mana > world.hero.maxMana + 1e-6) violations++;
  if (world.companions.length > 12) violations++;
  for (const p of world.projectiles) {
    if (!Number.isFinite(p.pos.x) || !Number.isFinite(p.pos.y)) violations++;
  }
  for (const e of world.enemies) {
    if (!Number.isFinite(e.life) || e.life < 0) violations++;
  }
  return violations;
}

export function runExtremeObjectConcurrencySoakV4(frames = 2500): ExtremeConcurrencySoakReportV4 {
  const card = V4_STATIC_REGISTRY_BUNDLE.validationCards[0];
  const build = constructCanonicalBuildForCardV4(card);
  let waveSeq = 1;
  const world = createInitialBattleWorldV4({
    build,
    rng: createRngStreamsV4(0x50a42026),
    enemies: makeDenseEnemyWave(waveSeq),
    commandPerm: 120,
    constructCap: 12,
  });

  populateTwelveSummons(world);
  maintainTwelveConstructsAndFourFields(world);
  injectNineByFourSplitProjectiles(world, 1);

  let peakCompanions = world.companions.length;
  let peakConstructs = 0;
  let peakProjectiles = world.projectiles.length;
  let peakFields = 0;
  let maxResourceLedgerLen = 0;
  let oobOrNanViolations = 0;

  for (let f = 0; f < frames; f++) {
    if (!world.enemies.some((e) => e.life > 0)) {
      waveSeq += 1;
      world.enemies = makeDenseEnemyWave(waveSeq);
    }
    if (f % 90 === 0) {
      maintainTwelveConstructsAndFourFields(world);
      injectNineByFourSplitProjectiles(world, f + 2);
      if (world.terminationsLog.length > 128) {
        world.terminationsLog = world.terminationsLog.slice(-64);
      }
      const batchKeys = Object.keys(world.projectileBatches);
      if (batchKeys.length > 32) {
        for (const k of batchKeys.slice(0, batchKeys.length - 16)) {
          delete world.projectileBatches[k];
        }
      }
    }

    const activeConstructs = world.persistentObjects.filter((o) => o.terminationReason === null && o.kind === 'sentry').length;
    const activeFields = world.persistentObjects.filter((o) => o.terminationReason === null && o.kind === 'field_hit').length;
    if (world.companions.length > peakCompanions) peakCompanions = world.companions.length;
    if (activeConstructs > peakConstructs) peakConstructs = activeConstructs;
    if (world.projectiles.length > peakProjectiles) peakProjectiles = world.projectiles.length;
    if (activeFields > peakFields) peakFields = activeFields;

    stepFrameV4(world, { emitStageProjection: false });
    if (world.resourceLedger.length > maxResourceLedgerLen) maxResourceLedgerLen = world.resourceLedger.length;
    oobOrNanViolations += checkWorldInvariants(world);
  }

  return {
    framesSimulated: frames,
    peakCompanions,
    peakConstructs,
    peakProjectiles,
    peakFields,
    maxResourceLedgerLen,
    oobOrNanViolations,
    passed:
      oobOrNanViolations === 0 &&
      peakCompanions === 12 &&
      peakConstructs === 12 &&
      peakProjectiles >= 36 &&
      peakFields >= 4 &&
      maxResourceLedgerLen <= 64,
  };
}
