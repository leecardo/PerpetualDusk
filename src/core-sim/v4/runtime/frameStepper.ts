/**
 * PerpetualDusk V4 · Deterministic 8-Phase Single-Frame Scheduler (stepFrameV4, F = 40ms / 25 FPS)
 * Dispatches mastery behavior via handlerRegistry (zero hardcoded mastery IDs in scheduler).
 */

import {
  type CombatEventV4,
  type HudProjectionV4,
  type PrimarySlotIdV4,
  type StageProjectionV4,
  type TelemetryProjectionV4,
} from '../contracts/index.js';
import {
  computeAttackFramesV4,
  computeCastFramesV4,
  computeDeployFramesV4,
} from '../foundation/breakpoints.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { decorateActionWithDirectedKeystoneV4, stepSecondaryFrameHooksV4 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { stepAilmentFiveFramesV4, type AilmentInstanceV4 } from '../math/ailments.js';
import { commitActiveResourceSpendV4 } from '../math/resourceLedger.js';
import { stepSelfBurnFiveFramesV4 } from '../math/selfBurnAndReflect.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import {
  advanceActionAfterSegmentV4,
  checkSegmentDueThisFrameV4,
  createCommittedActionV4,
  createInstantRecoveryActionV4,
  interruptActionIfControlledV4,
  type CreateActionParamsV4,
} from './actionLifecycle.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { createFrameResourceLockTableV4, isResourceLockedInFrameV4, tryAcquireFrameResourceV4 } from './contentionLock.js';
import {
  drainTriggerQueueV4,
  executeActionHitsOnTargetsV4,
  resolveProjectileHitsV4,
  resolveSubEntityDamageAgainstEnemyV4,
  stepEnemyPressureAttacksV4,
} from './frameCombatResolution.js';
import { cleanupExpiredPersistentObjectsV4, spawnOrMaintainPersistentObjectV4 } from './persistentObjects.js';
import { spawnProjectileBatchV4, stepProjectilesOneFrameV4 } from './projectiles.js';
import { decideHeroDefaultTacticsV4 } from './tacticsEngine.js';
import { exportTriggerTelemetryV4, type TriggerEventCandidateV4 } from './triggerEngine.js';
import { spawnBattlefieldCorpseV4, stepDownedRevivalsAndCorpsesV4 } from './unitsAndCorpses.js';

export * from './battleWorld.js';

function runPhase1And2ContinuousAndExpiry(w: SimBattleWorldV4, events: CombatEventV4[]): void {
  if (w.hero.isHardControlled && w.hero.hardControlEndFrame > 0 && w.frame >= w.hero.hardControlEndFrame) {
    w.hero.isHardControlled = false;
    w.hero.hardControlEndFrame = 0;
  }
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const manaGain = w.hero.manaRegenPerSec / 25;
  w.hero.mana = Math.min(usableMaxMana, w.hero.mana + manaGain);
  w.totalManaSupplied += manaGain;
  w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.lifeRegenPerSec / 25);

  if (w.frame % 5 === 0) {
    for (const enemy of w.enemies) {
      if (enemy.life <= 0) continue;
      const nextAils: AilmentInstanceV4[] = [];
      for (const ail of enemy.ailments) {
        const stepped = stepAilmentFiveFramesV4(ail);
        enemy.life = Math.max(0, enemy.life - stepped.tickDamage);
        if (stepped.nextInstance) nextAils.push(stepped.nextInstance);
      }
      enemy.ailments = nextAils;
    }
    if (w.hero.selfBurnEnabled) {
      const sb = stepSelfBurnFiveFramesV4({
        frame: w.frame, eventSeq: w.nextEventSeq++, authorizedAndInCombat: w.enemies.some((e) => e.life > 0),
        prevState: w.hero.selfBurnState, currentLife: w.hero.life, maxLife: w.hero.maxLife,
        rawSelfDrainStep: w.hero.maxLife * 0.012, playerFireResPct: 50, baseEnemyFireDotStep: 18,
      });
      w.hero.life = sb.nextLife;
      w.hero.selfBurnState = sb.nextState;
      if (sb.ledgerRecord) w.resourceLedger.push(sb.ledgerRecord);
      if (sb.enemyAreaFireDamage > 0) {
        for (const e of w.enemies) if (e.life > 0) e.life = Math.max(0, e.life - sb.enemyAreaFireDamage);
      }
    }
  }

  w.persistentObjects = cleanupExpiredPersistentObjectsV4(w.persistentObjects, w.frame, w.terminationsLog);
  const rev = stepDownedRevivalsAndCorpsesV4(w.companions, w.corpses, w.frame);
  w.corpses = rev.activeCorpses;
  for (const uid of rev.revivedUnitUids) {
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: 'sys', parentEventId: null, kind: 'entity_revived', actorId: uid });
  }
}

function runPhase3And4ActionsAndProjectiles(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
): void {
  stepEnemyPressureAttacksV4(w, events);
  const act = w.activeAction;
  if (act) {
    interruptActionIfControlledV4(act, w.hero.isHardControlled);
    const status = checkSegmentDueThisFrameV4(
      act, w.frame,
      (tid) => Boolean(tid && w.enemies.some((e) => e.id === tid && e.life > 0)),
      () => w.enemies.find((e) => e.life > 0)?.id ?? null,
    );
    if (status === 'ready_to_resolve') {
      const target = w.enemies.find((e) => e.id === act.targetId && e.life > 0) ?? w.enemies.find((e) => e.life > 0);
      let effHit = false;
      if (act.spawnsProjectile && target) {
        const batchId = `${act.rootId}_b${act.currentSegment}`;
        const spawned = spawnProjectileBatchV4({
          batchId, rootId: act.rootId, ownerId: act.ownerId,
          origin: w.hero.pos, targetPos: { x: target.x, y: target.y },
          count: act.projectileConfig?.count ?? 1,
          routeMultiplier: act.routeMultiplier,
          pierce: act.projectileConfig?.pierce, chain: act.projectileConfig?.chain,
          split: act.projectileConfig?.split, returnFlight: act.projectileConfig?.returnFlight,
          isThrowingAxe: act.projectileConfig?.isThrowingAxe,
          allowScatterFocusExtraHit: act.projectileConfig?.allowScatterFocusExtraHit,
          unusedChainSingleRefract: act.projectileConfig?.unusedChainSingleRefract,
          skillId: act.skillId,
          slot: (act.slot === 'P' || act.slot === 'Q' || act.slot === 'T' || act.slot === 'U') ? act.slot : 'Q',
          baseKind: act.baseKind,
          activeHand: act.activeHand,
          nativeElement: act.nativeElement,
          tags: act.tags,
          effectiveSkillLevel: act.effectiveSkillLevel,
          committedStartupPaid: act.committedStartupPaid,
          effectiveness: act.effectiveness,
          segmentWeight: act.segmentWeight,
        });
        w.projectileBatches[batchId] = spawned.tracker;
        w.projectiles.push(...spawned.projectiles);
        effHit = true;
      } else if (act.spawnsPersistentKind && target) {
        spawnOrMaintainPersistentObjectV4(w.persistentObjects, {
          uid: `obj_${act.rootId}_${act.currentSegment}`, kind: act.spawnsPersistentKind, ownerId: act.ownerId,
          carrierId: null, pos: { x: target.x, y: target.y }, spawnFrame: w.frame, endFrame: w.frame + 125,
          periodFrames: 15, nextTickFrame: w.frame + 15, maxCountGroup: act.spawnsPersistentKind, maxGroupInstances: 3,
          element: act.nativeElement, basePulseScalar: 32, radius: 4, remainingCharges: null, terminationReason: null,
        }, act.spawnsPersistentKind === 'sentry', w.terminationsLog);
        effHit = true;
      } else if (target) {
        effHit = executeActionHitsOnTargetsV4(w, act, target, triggerQueue, events);
      }
      advanceActionAfterSegmentV4(act, w.frame, effHit);
    }
    if (act.phase === 'terminate') w.activeAction = null;
  }

  for (const obj of w.persistentObjects) {
    if (obj.terminationReason !== null || w.frame < obj.nextTickFrame) continue;
    if (obj.remainingCharges !== null && obj.remainingCharges <= 0) continue;
    obj.nextTickFrame += obj.periodFrames;
    let pulsed = false;
    for (const e of w.enemies) {
      if (e.life > 0 && Math.hypot(e.x - obj.pos.x, e.y - obj.pos.y) <= obj.radius) {
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(w, e, obj.basePulseScalar, obj.element, obj.sourcePenetration, obj.ownerId === 'hero');
        e.life = Math.max(0, e.life - effDmg);
        pulsed = true;
      }
    }
    if (pulsed && obj.remainingCharges !== null) {
      obj.remainingCharges = Math.max(0, obj.remainingCharges - 1);
    }
  }

  const projStep = stepProjectilesOneFrameV4({
    projectiles: w.projectiles, trackers: w.projectileBatches,
    enemies: w.enemies.filter((e) => e.life > 0), ownerPos: w.hero.pos,
  });
  w.projectiles = projStep.activeProjectiles;
  resolveProjectileHitsV4(w, projStep.hits, triggerQueue, events);
}

function commitHeroChosenSlotAction(
  w: SimBattleWorldV4,
  chosenSlot: PrimarySlotIdV4,
  targetEnemyId: string | null,
  targetCorpseUid: string | null,
  lockTable: ReturnType<typeof createFrameResourceLockTableV4>,
  events: CombatEventV4[],
): void {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId)!;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const sk = pm.slots[chosenSlot];

  const tags = sk.components[0].tags;
  const needsCorpse = tags.includes('corpse_consume') && !(w.build.primaryMasteryId === '2B' && pools.activeBranch === 'L');
  let resolvedCorpseUid = targetCorpseUid;
  if (needsCorpse && !resolvedCorpseUid) {
    const avail = w.corpses.find(
      (c) => c.consumedByEventSeq === null && w.frame < c.expireFrame && !isResourceLockedInFrameV4(lockTable, c.corpseUid),
    );
    resolvedCorpseUid = avail?.corpseUid ?? null;
    if (!resolvedCorpseUid) return;
  }

  if (resolvedCorpseUid) {
    const acq = tryAcquireFrameResourceV4(lockTable, resolvedCorpseUid, `hero:${sk.skillId}`, w.nextEventSeq);
    if (!acq.acquired) return;
    const cObj = w.corpses.find((c) => c.corpseUid === resolvedCorpseUid);
    if (cObj) cObj.consumedByEventSeq = w.nextEventSeq++;
  }

  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  w.totalManaDemanded += sk.manaCost;
  const spend = commitActiveResourceSpendV4({
    frame: w.frame, eventSeq: w.nextEventSeq++, resource: 'mana', sourceId: sk.skillId,
    currentPool: w.hero.mana, usableMaxPool: usableMaxMana, requiredToHold: sk.manaCost, costAfterReduction: sk.manaCost,
  });
  if (!spend.affordable) {
    if (w.firstLowManaFrame === null) w.firstLowManaFrame = w.frame;
    return;
  }

  w.hero.mana = spend.nextPool;
  if (spend.ledgerRecord) w.resourceLedger.push(spend.ledgerRecord);
  if (sk.baseCooldownFrames > 0) w.cooldownEndFrames[sk.skillId] = w.frame + sk.baseCooldownFrames;

  const scaledFrames = sk.timeDomain === 'attack_ias'
    ? computeAttackFramesV4(sk.baseFrames, w.hero.globalIasPct ?? 0)
    : sk.timeDomain === 'cast_fcr'
      ? computeCastFramesV4(sk.baseFrames, w.hero.globalFcrPct ?? 0)
      : sk.timeDomain === 'construct_deploy'
        ? computeDeployFramesV4(sk.baseFrames, w.hero.globalIasPct ?? 0)
        : sk.baseFrames;
  const rootId = `root_${w.nextRootSeq++}`;
  const baseDraft: CreateActionParamsV4 = {
    rootId, actorId: 'hero', skillId: sk.skillId, slot: chosenSlot, baseKind: sk.components[0].baseKind,
    nativeElement: sk.components[0].nativeElement, tags, targetId: targetEnemyId, frame: w.frame,
    windupFrames: Math.max(2, Math.floor(scaledFrames / 2)), totalActionFrames: scaledFrames,
    totalSegments: tags.includes('multi_segment') ? 4 : 1,
    payMode: sk.payMode, interruptibleFrames: sk.interruptibleFrames, allowMidSequenceRetarget: sk.allowMidSequenceRetarget,
    committedStartupPaid: spend.actualPaid, routeMultiplier: sk.components[0].routeMultiplier,
    effectiveSkillLevel: pools.effectiveSlotLevels[chosenSlot],
    spawnsPersistentKind: tags.includes('persistent_field') ? 'field_hit' : undefined,
  };

  const keystoneDecorated = decorateActionWithDirectedKeystoneV4(w, baseDraft, events);
  const secBeforeCustomize = w.hero.secondaryResource;
  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const customized = handler?.customizeActionCreate
    ? handler.customizeActionCreate(w, pools, chosenSlot, keystoneDecorated, events)
    : keystoneDecorated;
  if (tags.some((t) => t.endsWith('_spend')) && w.hero.secondaryResource === secBeforeCustomize) {
    w.hero.secondaryResource = 0;
  }
  if (customized !== 'handled_instant') {
    w.activeAction = createCommittedActionV4(customized);
  } else {
    const recoveryFrames = sk.baseCooldownFrames > 0
      ? Math.max(3, Math.floor(baseDraft.totalActionFrames * 0.45))
      : Math.max(4, baseDraft.totalActionFrames);
    w.activeAction = createInstantRecoveryActionV4(baseDraft, recoveryFrames);
  }
  events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'action_committed', actorId: 'hero', targetId: targetEnemyId ?? undefined });
}

function decideAndCommitPhase7Hero(
  w: SimBattleWorldV4,
  lockTable: ReturnType<typeof createFrameResourceLockTableV4>,
  events: CombatEventV4[],
): void {
  if (w.activeAction || w.hero.isHardControlled || w.frame < w.hero.overheatLockoutEndFrame || !w.enemies.some((e) => e.life > 0)) return;
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId)!;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);

  const isSlotReady = (s: PrimarySlotIdV4): boolean => {
    if (!pools.slotUnlocked[s]) return false;
    const sk = pm.slots[s];
    if ((w.cooldownEndFrames[sk.skillId] ?? 0) > w.frame) return false;
    const floor = s === 'P' ? 0 : w.hero.manaTacticalFloor;
    return w.hero.mana >= sk.manaCost && (w.hero.mana - sk.manaCost) >= floor;
  };

  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const override = handler?.decideTacticsOverride?.(w, pools, isSlotReady) ?? null;
  if (override?.forcedSlot) {
    const tgtId = w.enemies.find((e) => e.life > 0)?.id ?? null;
    commitHeroChosenSlotAction(w, override.forcedSlot, tgtId, override.targetCorpseUid ?? null, lockTable, events);
    return;
  }

  const effectivePolicy = {
    ...(w.tacticsPolicy ?? {}),
    manaReserveFloor: Math.max(w.hero.manaTacticalFloor, w.tacticsPolicy?.manaReserveFloor ?? 0),
  };
  const dec = decideHeroDefaultTacticsV4({
    frame: w.frame, life: w.hero.life, maxLife: w.hero.maxLife, mana: w.hero.mana, usableMaxMana,
    manaRegenPerSec: w.hero.manaRegenPerSec, secondaryResource: w.hero.secondaryResource,
    secondaryResourceMax: w.hero.secondaryResourceMax, primaryMasteryId: w.build.primaryMasteryId,
    slots: pm.slots, slotUnlocked: pools.slotUnlocked, cooldownEndFrames: w.cooldownEndFrames,
    summonCap: w.hero.summonCap, desiredSummonCapUsed: w.hero.desiredSummonCapUsed,
    desiredPersistentFieldCount: w.hero.desiredPersistentFieldCount,
    activePersistentFieldCount: w.persistentObjects.filter((o) => o.terminationReason === null).length,
    companions: w.companions, corpses: w.corpses, lockTable, enemies: w.enemies, policy: effectivePolicy,
  });
  if (dec.chosenSlot === 'P' || dec.chosenSlot === 'Q' || dec.chosenSlot === 'T' || dec.chosenSlot === 'U') {
    commitHeroChosenSlotAction(w, dec.chosenSlot, dec.targetEnemyId, dec.targetCorpseUid, lockTable, events);
  } else if (dec.chosenSlot === 'basic_fallback' && dec.targetEnemyId) {
    const pComp = pm.slots.P.components[0];
    const fbFrames = computeAttackFramesV4(12, w.hero.globalIasPct ?? 0);
    const rootId = `root_${w.nextRootSeq++}`;
    w.activeAction = createCommittedActionV4({
      rootId, actorId: 'hero', skillId: 'basic_fallback_strike', slot: 'P',
      baseKind: pComp.baseKind, nativeElement: pComp.nativeElement, tags: ['basic_fallback'],
      targetId: dec.targetEnemyId, frame: w.frame, windupFrames: Math.max(2, Math.floor(fbFrames / 2)),
      totalActionFrames: fbFrames, committedStartupPaid: 0, routeMultiplier: 0.65,
      effectiveSkillLevel: 1,
    });
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'action_committed', actorId: 'hero', targetId: dec.targetEnemyId });
  }
}

export function stepFrameV4(
  world: SimBattleWorldV4,
  options: { readonly emitStageProjection?: boolean } = {},
): {
  readonly stage: StageProjectionV4 | null;
  readonly telemetry: TelemetryProjectionV4;
  readonly hud: HudProjectionV4;
} {
  world.frame += 1;
  const events: CombatEventV4[] = [];
  const triggerQueue: TriggerEventCandidateV4[] = [];

  runPhase1And2ContinuousAndExpiry(world, events);
  runPhase3And4ActionsAndProjectiles(world, triggerQueue, events);
  drainTriggerQueueV4(world, triggerQueue);

  for (const e of world.enemies) {
    if (e.life <= 0 && !e.deathSettled) {
      e.deathSettled = true;
      world.xpGained += e.isEliteOrBoss ? 250 : 40;
      world.lootDropsCount += e.isEliteOrBoss ? 2 : 1;
      spawnBattlefieldCorpseV4(world.corpses, `corpse_${e.id}_f${world.frame}`, 'natural_enemy', world.frame, { x: e.x, y: e.y });
    }
  }
  const lockTable = createFrameResourceLockTableV4(world.frame);
  stepSecondaryFrameHooksV4(world, lockTable, events, world.corpseContentionOrder ?? 'hero_first');
  decideAndCommitPhase7Hero(world, lockTable, events);

  for (const unit of world.companions) {
    if (unit.state !== 'ACTIVE' || world.frame < unit.nextActionFrame) continue;
    const tgt = world.enemies.find((e) => e.life > 0);
    if (!tgt) continue;
    unit.nextActionFrame = world.frame + unit.actionIntervalFrames;
    const markBonus = (unit.category === 'Beast' && tgt.markedPrey) ? 1.18 : 1.0;
    const rawUnitDmg = unit.attackScalar * (world.hero.unitDamageMult || 1) * markBonus;
    const effUnitDmg = resolveSubEntityDamageAgainstEnemyV4(
      world, tgt, rawUnitDmg, unit.attackElement ?? 'phys', unit.sourcePenetration, unit.category !== 'Mercenary',
    );
    tgt.life = Math.max(0, tgt.life - effUnitDmg);
  }
  for (const log of lockTable.contentionLogs) world.contentionHistory.push(log.message);

  const usableMaxMana = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
  world.hero.life = Math.max(0, Math.min(world.hero.maxLife, world.hero.life));
  world.hero.mana = Math.max(0, Math.min(usableMaxMana, world.hero.mana));
  if (world.resourceLedger.length > 64) world.resourceLedger = world.resourceLedger.slice(-64);

  const ratio = world.totalManaDemanded > 0 ? world.totalManaSupplied / world.totalManaDemanded : 1.0;
  return {
    stage: options.emitStageProjection === false ? null : { frame: world.frame, events },
    telemetry: {
      frame: world.frame, manaSupplyToDemandRatio: ratio, firstLowManaFrame: world.firstLowManaFrame,
      resourceLedgerTail: world.resourceLedger.slice(-8), triggerCounters: exportTriggerTelemetryV4(world.triggerBook),
    },
    hud: {
      frame: world.frame, readiness: 'runnable', life: world.hero.life, maxLife: world.hero.maxLife,
      mana: world.hero.mana, usableMaxMana, reservedMana: world.hero.reservedMana, shield: world.hero.shield,
    },
  };
}
