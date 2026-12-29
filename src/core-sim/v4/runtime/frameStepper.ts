/** PerpetualDusk V4 · Deterministic 8-Phase Single-Frame Scheduler (stepFrameV4, 25 FPS) */

import {
  ELEMENT_INDEX_V4,
  type CombatEventV4,
  type HudProjectionV4,
  type PrimarySlotIdV4,
  type SkillSlotSpecV4,
  type StageProjectionV4,
  type TelemetryProjectionV4,
} from '../contracts/index.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { tryTriggerExp22CTShortenV46 } from '../masteries/c2_necromancer/curseHex2C.js';
import { getInheritedTSlotReplacementSpecV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import {
  evaluateWorldSecondaryPassivesV43,
  stepSecondaryFrameHooksV4,
} from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  can3ABreakOverheatWithTacticV44,
  resolveNativeSlotManaCostV44,
  resolveNativeTSlotBaseCooldownFramesV44,
  transfer7APreyMarkOnDeathV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { commitActiveResourceSpendV4 } from '../math/resourceLedger.js';
import {
  availableCorpseV4,
  needsCorpseV4,
  pickPreferredTargetEnemyIdV44,
  runPhase1And2ContinuousAndExpiry,
  stepCompanionAttacksPhase8V44,
  stepPersistentObjectPulsesV43,
} from './frameStepperHelpers.js';
import {
  evaluateSkillPoolsV4,
  resolveSlotCrossSynergyMultV44,
} from '../progression/skillPools.js';
import {
  advanceActionAfterSegmentV4,
  checkSegmentDueThisFrameV4,
  createCommittedActionV4,
  interruptActionIfControlledV4,
  type CreateActionParamsV4,
} from './actionLifecycle.js';
import {
  commitCustomizedHeroSlotActionV43,
  commitInheritedTacticV43,
  isHeroSlotActionReadyV43,
  resolveActionFramesByDomainV43,
  resolveCarrierAttackIasPctV43,
  resolveFallbackStrikeFramesV43,
  resolveHeroEffectiveSpeedsV44,
  resolveInheritedTSlotReplacementV43,
  resolveReplacedTSlotCooldownFramesV44,
  resolveSkillCooldownFramesV43,
} from './actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { decisionObserversV48 } from './decisionProbeV48.js';
import { tryExecute2BLDeathContagionOnceV47 } from './dotTacticsAndCatalysisV47.js';
import { createFrameResourceLockTableV4, tryAcquireFrameResourceV4 } from './contentionLock.js';
import {
  type IndependentEffectsV4,
  applyHeroHardControlV43,
  computeHardControlFramesWithFhrV43,
  drainTriggerQueueV4,
  executeActionHitsOnTargetsV4,
  resolveDefenseReactionV4,
  resolveProjectileHitsV4,
  resolveSubEntityDamageAgainstEnemyV4,
  stepEnemyPressureAttacksV4,
} from './frameCombatResolution.js';
import { spawnOrMaintainPersistentObjectV4 } from './persistentObjects.js';
import { computeTriggerCarrierBaseSumV48 } from './triggerEffectsV48.js';
import { spawnProjectileBatchV4, stepProjectilesOneFrameV4 } from './projectiles.js';
import { decideHeroDefaultTacticsV4 } from './tacticsEngine.js';
import { captureEnemyOpeningLifeV48, settleFrameAllyContribV48 } from './triggerContributionWindowV48.js';
import { exportTriggerTelemetryV4, releaseCompletedTriggerRootsV48, type TriggerEventCandidateV4 } from './triggerEngine.js';
import { spawnBattlefieldCorpseV4 } from './unitsAndCorpses.js';

export * from './battleWorld.js';
export {
  resolveActionFramesByDomainV43,
  resolveCarrierAttackIasPctV43,
  resolveReplacedTSlotCooldownFramesV44,
  resolveSkillCooldownFramesV43,
  applyHeroHardControlV43,
  computeHardControlFramesWithFhrV43,
  resolveDefenseReactionV4,
  resolveHeroEffectiveSpeedsV44,
  resolveSubEntityDamageAgainstEnemyV4,
};

function settleProjectileBatches(w: SimBattleWorldV4): void {
  // Bank catches before retiring a batch; a split or returning projectile may still share it.
  for (const id in w.projectileBatches) {
    const batch = w.projectileBatches[id];
    if (batch.caughtReturningAxes > 0) {
      w.hero.pending7BCaughtAxeBonus = (w.hero.pending7BCaughtAxeBonus ?? 0) + batch.caughtReturningAxes;
      batch.caughtReturningAxes = 0;
    }
    if (!w.projectiles.some(p => p.batchId === id)) delete w.projectileBatches[id];
  }
}

function runPhase3And4ActionsAndProjectiles(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  events: CombatEventV4[],
  effects?: IndependentEffectsV4,
): void {
  if (!effects) stepEnemyPressureAttacksV4(w, events);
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
        const pierceBonus = evaluateWorldSecondaryPassivesV43(w).resonancePierceBonus;
        const batchId = `${act.rootId}_b${act.currentSegment}`;
        const pc = act.projectileConfig;
        const projSpdPct = (w.hero.combatEffects?.projectileSpeedPct ?? 0) + (pc?.speedBonusPct ?? 0);
        const spawned = spawnProjectileBatchV4({
          batchId, rootId: act.rootId, ownerId: act.ownerId,
          origin: w.hero.pos, targetPos: { x: target.x, y: target.y },
          speedPerFrame: 2.5 * (1 + projSpdPct / 100), count: pc?.count ?? 1, routeMultiplier: act.routeMultiplier,
          pierce: (pc?.pierce ?? 0) + pierceBonus, chain: (pc?.chain ?? 0) + (act.limitedChainBonus ?? 0),
          allowBoundedExtraChain: pc?.allowBoundedExtraChain, split: pc?.split, returnFlight: pc?.returnFlight,
          isThrowingAxe: pc?.isThrowingAxe, allowScatterFocusExtraHit: pc?.allowScatterFocusExtraHit,
          chainRetentionOverrideV48: pc?.chainRetentionOverrideV48, scatterExtraHitScaleV48: pc?.scatterExtraHitScaleV48,
          pierceFalloffMultV48: pc?.pierceFalloffMultV48, unusedChainSingleRefract: pc?.unusedChainSingleRefract,
          extraSingleRefractHops: pc?.extraSingleRefractHops, splitReturnRetentionBonus: pc?.splitReturnRetentionBonus,
          bonusCritChanceOnMarkedTarget: act.bonusCritChanceOnMarkedTarget,
          bonusElementPenetration: act.bonusElementPenetration,
          bonusPenetrationElement: act.bonusPenetrationElement,
          executeUnder35Mult: act.executeUnder35Mult,
          skillId: act.skillId,
          slot: (act.slot === 'P' || act.slot === 'Q' || act.slot === 'T' || act.slot === 'U') ? act.slot : 'Q',
          baseKind: act.baseKind, activeHand: act.activeHand, nativeElement: act.nativeElement, tags: act.tags,
          effectiveSkillLevel: act.effectiveSkillLevel, committedStartupPaid: act.committedStartupPaid,
          effectiveness: act.effectiveness, segmentWeight: act.segmentWeight,
        });
        if (effects) spawned.tracker.heroActionBatch = true;
        w.projectileBatches[batchId] = spawned.tracker;
        w.projectiles.push(...spawned.projectiles);
        effHit = true;
      } else if (act.spawnsPersistentKind && target) {
        const elemIdx = ELEMENT_INDEX_V4[act.nativeElement];
        const elemInc = 1 + Math.max(0, w.hero.globalIncByElement?.[elemIdx] ?? 0);
        spawnOrMaintainPersistentObjectV4(w.persistentObjects, {
          uid: `obj_${act.rootId}_${act.currentSegment}`, kind: act.spawnsPersistentKind, ownerId: act.ownerId,
          carrierId: null, pos: { x: target.x, y: target.y }, spawnFrame: w.frame, endFrame: w.frame + 125,
          periodFrames: 15, nextTickFrame: w.frame + 15, maxCountGroup: act.spawnsPersistentKind, maxGroupInstances: 3,
          element: act.nativeElement, basePulseScalar: 32 * Math.max(0.1, act.routeMultiplier) * elemInc,
          radius: 4, remainingCharges: null, terminationReason: null,
          carrierBaseSumSnapshotV48: computeTriggerCarrierBaseSumV48(w, 'S'),
          sourcePenetration: w.hero.sourcePenetration,
        }, act.spawnsPersistentKind === 'sentry', w.terminationsLog);
        effHit = true;
      } else if (target) {
        effHit = executeActionHitsOnTargetsV4(w, act, target, triggerQueue, events, effects);
      }
      advanceActionAfterSegmentV4(act, w.frame, effHit);
    }
    if (act.phase === 'terminate') {
      if (w.hero.feral8BUninterruptibleRootId === act.rootId) w.hero.feral8BUninterruptibleRootId = null;
      w.activeAction = null;
    }
  }

  stepPersistentObjectPulsesV43(w, triggerQueue, effects);

  if (w.projectiles.length > 0) {
    const projStep = stepProjectilesOneFrameV4({
      projectiles: w.projectiles, trackers: w.projectileBatches,
      enemies: w.enemies.filter((e) => e.life > 0), ownerPos: w.hero.pos,
    });
    w.projectiles = projStep.activeProjectiles;
    settleProjectileBatches(w);
    if (projStep.hits.length > 0) {
      resolveProjectileHitsV4(w, projStep.hits, triggerQueue, events, effects);
    }
  }
}

export function resolveHeroSlotCostV48(
  w: SimBattleWorldV4, sk: SkillSlotSpecV4, pools: ReturnType<typeof evaluateSkillPoolsV4>,
) {
  const replacement = sk.slot === 'T' ? resolveInheritedTSlotReplacementV43(w) : undefined;
  if (replacement) return {
    replacement, manaCost: replacement.manaCost,
    cooldownFrames: resolveReplacedTSlotCooldownFramesV44(w, replacement.baseCooldownFrames, replacement.choiceId),
  };
  const baseCd = sk.slot === 'T'
    ? resolveNativeTSlotBaseCooldownFramesV44(w, sk, pools, can3ABreakOverheatWithTacticV44(w, pools))
    : sk.baseCooldownFrames;
  return {
    replacement, manaCost: resolveNativeSlotManaCostV44(w, sk.slot, sk, pools),
    cooldownFrames: resolveSkillCooldownFramesV43(w, baseCd),
  };
}

function commitHeroChosenSlotAction(
  w: SimBattleWorldV4,
  chosenSlot: PrimarySlotIdV4,
  targetEnemyId: string | null,
  targetCorpseUid: string | null,
  lockTable: ReturnType<typeof createFrameResourceLockTableV4>,
  events: CombatEventV4[],
  hostMultiplier?: number,
): void {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId)!;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const native = pm.slots[chosenSlot];
  const { replacement, manaCost, cooldownFrames } = resolveHeroSlotCostV48(w, native, pools);
  const sk = replacement ? getInheritedTSlotReplacementSpecV44(replacement.choiceId)!.replacedSkill : native;
  const tags = sk.components[0].tags;
  if (w.equipmentLoadout && sk.components.some((c) => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, w.equipmentLoadout!))) return;
  const needsCorpse = needsCorpseV4(w, tags, pools);
  const corpse = needsCorpse ? availableCorpseV4(w, lockTable, targetCorpseUid) : undefined;
  if (needsCorpse && !corpse) return;
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  w.totalManaDemanded += manaCost;
  const spend = commitActiveResourceSpendV4({
    frame: w.frame, eventSeq: w.nextEventSeq++, resource: 'mana', sourceId: sk.skillId,
    currentPool: w.hero.mana, usableMaxPool: usableMaxMana, requiredToHold: manaCost, costAfterReduction: manaCost,
  });
  if (!spend.affordable) {
    if (w.firstLowManaFrame === null) w.firstLowManaFrame = w.frame;
    return;
  }
  if (corpse) {
    if (!tryAcquireFrameResourceV4(lockTable, corpse.corpseUid, `hero:${sk.skillId}`, w.nextEventSeq).acquired) return;
    corpse.consumedByEventSeq = w.nextEventSeq++;
  }
  if (!replacement && chosenSlot === 'P' && w.build.primaryMasteryId === '5A' && (w.hero.pending5AFreeForgeCount ?? 0) > 0) {
    w.hero.pending5AFreeForgeCount = Math.max(0, w.hero.pending5AFreeForgeCount! - 1);
  }

  w.hero.mana = spend.nextPool;
  if (spend.ledgerRecord) w.resourceLedger.push(spend.ledgerRecord);
  if (cooldownFrames > 0) w.cooldownEndFrames[native.skillId] = w.frame + cooldownFrames;

  const previewHand = replacement ? 'main' : w.hero.activeHandToggle;
  const heroSpeeds = resolveHeroEffectiveSpeedsV44(w);
  const scaledFrames = resolveActionFramesByDomainV43(sk, heroSpeeds, sk.components[0].baseKind, previewHand);
  const crossMult = resolveSlotCrossSynergyMultV44(w.build, chosenSlot);
  const rootId = `root_${w.nextRootSeq++}`;
  if (corpse) tryTriggerExp22CTShortenV46(w, rootId);
  const baseDraft: CreateActionParamsV4 = {
    rootId, actorId: 'hero', skillId: sk.skillId, slot: chosenSlot, baseKind: sk.components[0].baseKind,
    nativeElement: sk.components[0].nativeElement, tags, targetId: targetEnemyId, frame: w.frame,
    windupFrames: Math.max(2, Math.floor(scaledFrames / 2)), totalActionFrames: scaledFrames,
    totalSegments: tags.includes('multi_segment') ? 4 : 1,
    payMode: sk.payMode, interruptibleFrames: sk.interruptibleFrames, allowMidSequenceRetarget: sk.allowMidSequenceRetarget,
    committedStartupPaid: spend.actualPaid, routeMultiplier: sk.components[0].routeMultiplier * crossMult,
    effectiveSkillLevel: pools.effectiveSlotLevels[chosenSlot],
    spawnsPersistentKind: tags.includes('persistent_field') ? 'field_hit' : undefined,
  };

  if (replacement) return commitInheritedTacticV43(w, replacement.choiceId, baseDraft, events, hostMultiplier);
  commitCustomizedHeroSlotActionV43({ w, pools, sk, chosenSlot, tags, baseDraft, previewHand, events, hostMultiplier });
  events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'action_committed', actorId: 'hero', targetId: targetEnemyId ?? undefined });
}

export type HostSkillChoiceV4 = (ready: (slot: PrimarySlotIdV4) => boolean) => { slot: PrimarySlotIdV4; multiplier: number } | null;

function decideAndCommitPhase7Hero(
  w: SimBattleWorldV4,
  lockTable: ReturnType<typeof createFrameResourceLockTableV4>,
  events: CombatEventV4[],
  choose?: HostSkillChoiceV4,
): void {
  const observe = decisionObserversV48.get(w);
  observe?.('phase7');
  if (w.activeAction || w.hero.isHardControlled || !w.enemies.some((e) => e.life > 0)) return;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const overheated = w.frame < w.hero.overheatLockoutEndFrame;
  if (overheated && !can3ABreakOverheatWithTacticV44(w, pools)) {
    observe?.('overheatLocked');
    return;
  }

  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId)!;
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const isSlotReady = (slot: PrimarySlotIdV4): boolean =>
    (!overheated || slot === 'T') &&
    isHeroSlotActionReadyV43({ w, pm, pools, slot, lockTable, hasHostChooser: Boolean(choose) });

  if (choose) {
    const choice = choose(isSlotReady);
    if (choice && isSlotReady(choice.slot)) {
      commitHeroChosenSlotAction(w, choice.slot, pickPreferredTargetEnemyIdV44(w)!, null, lockTable, events, choice.multiplier);
    }
    return;
  }

  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const override = handler?.decideTacticsOverride?.(w, pools, isSlotReady) ?? null;
  const inheritedT = resolveInheritedTSlotReplacementV43(w);
  if (!overheated && inheritedT && isSlotReady('T') && override?.forcedSlot !== 'U') {
    commitHeroChosenSlotAction(w, 'T', pickPreferredTargetEnemyIdV44(w), null, lockTable, events);
    return;
  }
  if (override?.holdForMana) {
    if (w.firstLowManaFrame === null) w.firstLowManaFrame = w.frame;
    return;
  }
  if (override?.forcedSlot) {
    commitHeroChosenSlotAction(w, override.forcedSlot, pickPreferredTargetEnemyIdV44(w), override.targetCorpseUid ?? null, lockTable, events);
    return;
  }
  if (overheated) return;

  const effectivePolicy = {
    ...(w.tacticsPolicy ?? {}),
    manaReserveFloor: Math.max(w.hero.manaTacticalFloor, w.tacticsPolicy?.manaReserveFloor ?? 0),
  };
  const dec = decideHeroDefaultTacticsV4({
    frame: w.frame, life: w.hero.life, maxLife: w.hero.maxLife, mana: w.hero.mana, usableMaxMana,
    manaRegenPerSec: w.hero.manaRegenPerSec, secondaryResource: w.hero.secondaryResource,
    secondaryResourceMax: w.hero.secondaryResourceMax, primaryMasteryId: w.build.primaryMasteryId,
    slots: pm.slots, slotUnlocked: pools.slotUnlocked, cooldownEndFrames: w.cooldownEndFrames,
    // Inherited T was already checked above. Never retry it using the native cost and tags.
    nativeTReady: !inheritedT && isSlotReady('T'),
    qNeedsCorpse: needsCorpseV4(w, pm.slots.Q.components[0].tags, pools),
    summonCap: w.hero.summonCap, desiredSummonCapUsed: w.hero.desiredSummonCapUsed,
    desiredPersistentFieldCount: w.hero.desiredPersistentFieldCount,
    activePersistentFieldCount: w.persistentObjects.filter((o) => o.terminationReason === null).length,
    companions: w.companions, corpses: w.corpses, lockTable, enemies: w.enemies, policy: effectivePolicy,
  });
  if (dec.chosenSlot === 'P' || dec.chosenSlot === 'Q' || dec.chosenSlot === 'T' || dec.chosenSlot === 'U') {
    if (pm.masteryId === '4B' && dec.chosenSlot === 'Q' && !isSlotReady('Q')) return;
    commitHeroChosenSlotAction(w, dec.chosenSlot, dec.targetEnemyId, dec.targetCorpseUid, lockTable, events);
  } else if (dec.chosenSlot === 'basic_fallback' && dec.targetEnemyId) {
    const pComp = pm.slots.P.components[0];
    if (w.equipmentLoadout && checkActionBaseLoadoutReadyV4(pComp.baseKind, pComp.tags, w.equipmentLoadout)) return;
    const fbFrames = resolveFallbackStrikeFramesV43(resolveHeroEffectiveSpeedsV44(w), pComp.baseKind, w.hero.activeHandToggle);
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

export function settleEnemyDeathV4(world: SimBattleWorldV4, enemy: SimBattleWorldV4['enemies'][number]): void {
  if (!(enemy.life <= 0) || enemy.deathSettled) return;
  enemy.deathSettled = true;
  transfer7APreyMarkOnDeathV44(world, enemy);
  tryExecute2BLDeathContagionOnceV47(world, enemy);
  world.xpGained += enemy.isEliteOrBoss ? 250 : 40;
  world.lootDropsCount += enemy.isEliteOrBoss ? 2 : 1;
  spawnBattlefieldCorpseV4(world.corpses, `corpse_${enemy.id}_f${world.frame}`, 'natural_enemy', world.frame, { x: enemy.x, y: enemy.y });
}

export function stepFrameV4(
  world: SimBattleWorldV4,
  options: { readonly emitStageProjection?: boolean; readonly shellEffects?: IndependentEffectsV4; readonly choose?: HostSkillChoiceV4 } = {},
): {
  readonly stage: StageProjectionV4 | null;
  readonly telemetry: TelemetryProjectionV4;
  readonly hud: HudProjectionV4;
} {
  world.frame += 1;
  const events: CombatEventV4[] = [];
  const triggerQueue: TriggerEventCandidateV4[] = [];

  const effects = options.shellEffects;
  const openLife = captureEnemyOpeningLifeV48(world.enemies);
  const openingLife = effects && new Map(world.enemies.map((e) => [e.id, e.life]));
  runPhase1And2ContinuousAndExpiry(world, events, effects);
  runPhase3And4ActionsAndProjectiles(world, triggerQueue, events, options.shellEffects);
  if (triggerQueue.length > 0) drainTriggerQueueV4(world, triggerQueue, options.shellEffects);

  if (!options.shellEffects) {
    for (const enemy of world.enemies) settleEnemyDeathV4(world, enemy);
  } else {
    for (const enemy of world.enemies) {
      if (enemy.life <= 0 && enemy.markedPrey && enemy.preyMarkTransferOnDeath) {
        transfer7APreyMarkOnDeathV44(world, enemy);
      }
      if (enemy.life <= 0 && !enemy.deathSettled) {
        tryExecute2BLDeathContagionOnceV47(world, enemy);
      }
    }
  }
  const lockTable = createFrameResourceLockTableV4(world.frame);
  if (world.build.secondary.kind !== 'none') {
    stepSecondaryFrameHooksV4(world, lockTable, events, world.corpseContentionOrder ?? 'hero_first');
  }
  if (effects && openingLife) {
    for (const hit of effects.hits) openingLife.set(hit.targetId, (openingLife.get(hit.targetId) ?? 0) - hit.damage);
    for (const e of world.enemies) {
      const damage = (openingLife.get(e.id) ?? e.life) - e.life;
      if (damage > 1e-8) effects.hits.push({ targetId: e.id, source: 'secondary', damage });
    }
  }
  const beforeCommit = options.shellEffects && !world.activeAction ? world.enemies.map((e) => e.life) : null;
  decideAndCommitPhase7Hero(world, lockTable, events, options.choose);
  if (beforeCommit && world.activeAction) {
    world.enemies.forEach((e, i) => {
      const damage = beforeCommit[i] - e.life;
      if (damage > 0) options.shellEffects?.hits.push({ targetId: e.id, source: 'instant', damage });
    });
  }

  stepCompanionAttacksPhase8V44(world, options.shellEffects);
  settleFrameAllyContribV48(world.triggerContribWindowV48, world.frame, openLife, world.enemies);
  for (const log of lockTable.contentionLogs) world.contentionHistory.push(log.message);

  const usableMaxMana = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
  world.hero.life = Math.max(0, Math.min(world.hero.maxLife, world.hero.life));
  world.hero.mana = Math.max(0, Math.min(usableMaxMana, world.hero.mana));
  if (world.resourceLedger.length > 64) world.resourceLedger = world.resourceLedger.slice(-64);
  // Live play needs only recent diagnostics; offline audits count all terminations.
  if (effects) {
    if (world.terminationsLog.length > 128) world.terminationsLog = world.terminationsLog.slice(-64);
    if (world.contentionHistory.length > 128) world.contentionHistory = world.contentionHistory.slice(-64);
  }
  releaseCompletedTriggerRootsV48(world);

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
