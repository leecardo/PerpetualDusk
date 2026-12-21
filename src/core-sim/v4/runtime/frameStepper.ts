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
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { decorateActionWithDirectedKeystoneV4, stepSecondaryFrameHooksV4 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { commitActiveResourceSpendV4 } from '../math/resourceLedger.js';
import { runPhase1And2ContinuousAndExpiry, needsCorpseV4, availableCorpseV4 } from './frameStepperHelpers.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import {
  advanceActionAfterSegmentV4,
  checkSegmentDueThisFrameV4,
  createCommittedActionV4,
  createInstantRecoveryActionV4,
  interruptActionIfControlledV4,
  type CreateActionParamsV4,
} from './actionLifecycle.js';
import {
  alignCustomizedActionFramesV43,
  commitInheritedTacticV43,
  isHeroSlotActionReadyV43,
  resolveActionFramesByDomainV43,
  resolveCarrierAttackIasPctV43,
  resolveFallbackStrikeFramesV43,
  resolveInheritedTSlotReplacementV43,
  resolveSkillCooldownFramesV43,
  settleDefaultSecondaryResourceSpendV43,
} from './actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { createFrameResourceLockTableV4, tryAcquireFrameResourceV4 } from './contentionLock.js';
import {
  type IndependentEffectsV4,
  accumulateChill,
  applyHeroHardControlV43,
  computeHardControlFramesWithFhrV43,
  drainTriggerQueueV4,
  executeActionHitsOnTargetsV4,
  resolveProjectileHitsV4,
  resolveSubEntityDamageAgainstEnemyV4,
  stepEnemyPressureAttacksV4,
} from './frameCombatResolution.js';
import { spawnOrMaintainPersistentObjectV4 } from './persistentObjects.js';
import { spawnProjectileBatchV4, stepProjectilesOneFrameV4 } from './projectiles.js';
import { decideHeroDefaultTacticsV4 } from './tacticsEngine.js';
import { exportTriggerTelemetryV4, type TriggerEventCandidateV4 } from './triggerEngine.js';
import { spawnBattlefieldCorpseV4 } from './unitsAndCorpses.js';

export * from './battleWorld.js';
export {
  resolveActionFramesByDomainV43,
  resolveCarrierAttackIasPctV43,
  resolveSkillCooldownFramesV43,
  applyHeroHardControlV43,
  computeHardControlFramesWithFhrV43,
};

function stepPersistentObjectPulsesV43(w: SimBattleWorldV4, effects?: IndependentEffectsV4): void {
  const active8ACold = w.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null && o.element === 'cold');
  const active8AFire = w.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null && o.element === 'fire');
  const singleEnemy = w.enemies.filter((e) => e.life > 0).length === 1;
  for (const obj of w.persistentObjects) {
    if (obj.terminationReason !== null || w.frame < obj.nextTickFrame) continue;
    if (obj.remainingCharges !== null && obj.remainingCharges <= 0) continue;
    obj.nextTickFrame += obj.periodFrames;
    let pulsed = false;
    for (const e of w.enemies) {
      if (e.life > 0 && Math.hypot(e.x - obj.pos.x, e.y - obj.pos.y) <= obj.radius) {
        const bonus = obj.ownerId === 'hero' && obj.kind !== 'hammer' ? w.hero.combatEffects?.fieldAndConstructInc ?? 0 : 0;
        let overlapMult = 1.0;
        if (obj.maxCountGroup === '8a_cataclysm_fields') {
          const inCold = active8ACold.some((c) => Math.hypot(e.x - c.pos.x, e.y - c.pos.y) <= c.radius);
          const inFire = active8AFire.some((f) => Math.hypot(e.x - f.pos.x, e.y - f.pos.y) <= f.radius);
          if ((inCold && inFire) || (singleEnemy && (e.chilledUntil ?? 0) > w.frame)) overlapMult = 1.18;
        }
        const effDmg = resolveSubEntityDamageAgainstEnemyV4(w, e, obj.basePulseScalar * (1 + bonus) * overlapMult, obj.element, obj.sourcePenetration, obj.ownerId === 'hero');
        if (obj.ownerId === 'hero' && obj.element === 'cold' && effDmg > 0) accumulateChill(w, e, effDmg);
        effects?.hits.push({ targetId: e.id, source: 'pulse', damage: Math.min(e.life, effDmg) });
        e.life = Math.max(0, e.life - effDmg);
        pulsed = true;
      }
    }
    if (pulsed && obj.remainingCharges !== null) obj.remainingCharges = Math.max(0, obj.remainingCharges - 1);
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
        const batchId = `${act.rootId}_b${act.currentSegment}`;
        const spawned = spawnProjectileBatchV4({
          batchId, rootId: act.rootId, ownerId: act.ownerId,
          origin: w.hero.pos, targetPos: { x: target.x, y: target.y },
          speedPerFrame: 2.5 * (1 + (w.hero.combatEffects?.projectileSpeedPct ?? 0) / 100),
          count: act.projectileConfig?.count ?? 1,
          routeMultiplier: act.routeMultiplier,
          pierce: act.projectileConfig?.pierce, chain: (act.projectileConfig?.chain ?? 0) + (act.limitedChainBonus ?? 0),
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
        if (effects) spawned.tracker.heroActionBatch = true;
        w.projectileBatches[batchId] = spawned.tracker;
        w.projectiles.push(...spawned.projectiles);
        effHit = true;
      } else if (act.spawnsPersistentKind && target) {
        spawnOrMaintainPersistentObjectV4(w.persistentObjects, {
          uid: `obj_${act.rootId}_${act.currentSegment}`, kind: act.spawnsPersistentKind, ownerId: act.ownerId,
          carrierId: null, pos: { x: target.x, y: target.y }, spawnFrame: w.frame, endFrame: w.frame + 125,
          periodFrames: 15, nextTickFrame: w.frame + 15, maxCountGroup: act.spawnsPersistentKind, maxGroupInstances: 3,
          element: act.nativeElement, basePulseScalar: 32, radius: 4, remainingCharges: null, terminationReason: null,
          sourcePenetration: w.hero.sourcePenetration,
        }, act.spawnsPersistentKind === 'sentry', w.terminationsLog);
        effHit = true;
      } else if (target) {
        effHit = executeActionHitsOnTargetsV4(w, act, target, triggerQueue, events, effects);
      }
      advanceActionAfterSegmentV4(act, w.frame, effHit);
    }
    if (act.phase === 'terminate') w.activeAction = null;
  }

  stepPersistentObjectPulsesV43(w, effects);

  const projStep = stepProjectilesOneFrameV4({
    projectiles: w.projectiles, trackers: w.projectileBatches,
    enemies: w.enemies.filter((e) => e.life > 0), ownerPos: w.hero.pos,
  });
  w.projectiles = projStep.activeProjectiles;
  resolveProjectileHitsV4(w, projStep.hits, triggerQueue, events, effects);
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
  const sk = pm.slots[chosenSlot];

  const replacement = chosenSlot === 'T' ? resolveInheritedTSlotReplacementV43(w) : undefined;
  const tags = replacement ? ['inherited_tactic'] : sk.components[0].tags;
  if (w.equipmentLoadout && !replacement && sk.components.some((c) => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, w.equipmentLoadout!))) return;
  let resolvedCorpseUid = targetCorpseUid;
  if (!resolvedCorpseUid && needsCorpseV4(w, tags, pools)) {
    resolvedCorpseUid = availableCorpseV4(w, lockTable)?.corpseUid ?? null;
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
  if (sk.baseCooldownFrames > 0) w.cooldownEndFrames[sk.skillId] = w.frame + resolveSkillCooldownFramesV43(w, sk.baseCooldownFrames);

  const previewHand = w.hero.activeHandToggle;
  const scaledFrames = resolveActionFramesByDomainV43(sk, w.hero, sk.components[0].baseKind, previewHand);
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

  if (replacement) return commitInheritedTacticV43(w, replacement.choiceId, baseDraft, events, hostMultiplier, sk.baseFrames);
  const keystoneDecorated = decorateActionWithDirectedKeystoneV4(w, baseDraft, events);
  const secBeforeCustomize = w.hero.secondaryResource;
  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const rawCustomized = handler?.customizeActionCreate
    ? handler.customizeActionCreate(w, pools, chosenSlot, keystoneDecorated, events)
    : keystoneDecorated;
  if (tags.some((t) => t.endsWith('_spend'))) settleDefaultSecondaryResourceSpendV43(w, secBeforeCustomize);
  const support = hostMultiplier !== undefined && (chosenSlot === 'U' || tags.includes('support'));
  if (rawCustomized !== 'handled_instant' && !support) {
    const customized = alignCustomizedActionFramesV43(sk, w.hero, baseDraft, rawCustomized, previewHand);
    w.activeAction = createCommittedActionV4(hostMultiplier === undefined ? customized : {
      ...customized,
      routeMultiplier: customized.routeMultiplier * hostMultiplier,
      effectiveness: customized.effectiveness ?? sk.components[0].effectiveness,
      segmentWeight: customized.segmentWeight ?? sk.components[0].segmentWeight / (customized.totalSegments ?? 1),
    });
  } else {
    const recoveryFrames = sk.baseCooldownFrames > 0
      ? Math.max(3, Math.floor(baseDraft.totalActionFrames * 0.45))
      : Math.max(4, baseDraft.totalActionFrames);
    w.activeAction = createInstantRecoveryActionV4(baseDraft, recoveryFrames);
  }
  events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId, parentEventId: null, kind: 'action_committed', actorId: 'hero', targetId: targetEnemyId ?? undefined });
}

export type HostSkillChoiceV4 = (ready: (slot: PrimarySlotIdV4) => boolean) => { slot: PrimarySlotIdV4; multiplier: number } | null;

function decideAndCommitPhase7Hero(
  w: SimBattleWorldV4,
  lockTable: ReturnType<typeof createFrameResourceLockTableV4>,
  events: CombatEventV4[],
  choose?: HostSkillChoiceV4,
): void {
  if (w.activeAction || w.hero.isHardControlled || w.frame < w.hero.overheatLockoutEndFrame || !w.enemies.some((e) => e.life > 0)) return;
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId)!;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);

  const isSlotReady = (slot: PrimarySlotIdV4): boolean =>
    isHeroSlotActionReadyV43({ w, pm, pools, slot, lockTable, hasHostChooser: Boolean(choose) });

  if (choose) {
    const choice = choose(isSlotReady);
    if (choice && isSlotReady(choice.slot)) {
      const target = w.enemies.find((e) => e.life > 0)!;
      commitHeroChosenSlotAction(w, choice.slot, target.id, null, lockTable, events, choice.multiplier);
    }
    return;
  }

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
    if (w.equipmentLoadout && checkActionBaseLoadoutReadyV4(pComp.baseKind, pComp.tags, w.equipmentLoadout)) return;
    const fbFrames = resolveFallbackStrikeFramesV43(w.hero, pComp.baseKind, w.hero.activeHandToggle);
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
  const openingLife = effects && new Map(world.enemies.map((e) => [e.id, e.life]));
  runPhase1And2ContinuousAndExpiry(world, events, effects);
  runPhase3And4ActionsAndProjectiles(world, triggerQueue, events, options.shellEffects);
  drainTriggerQueueV4(world, triggerQueue, options.shellEffects);

  if (!options.shellEffects) {
    for (const enemy of world.enemies) settleEnemyDeathV4(world, enemy);
  }
  const lockTable = createFrameResourceLockTableV4(world.frame);
  stepSecondaryFrameHooksV4(world, lockTable, events, world.corpseContentionOrder ?? 'hero_first');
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

  for (const unit of world.companions) {
    if (options.shellEffects && unit.category === 'Mercenary') continue;
    if (unit.state !== 'ACTIVE' || world.frame < unit.nextActionFrame) continue;
    const tgt = world.enemies.find((e) => e.life > 0);
    if (!tgt) continue;
    unit.nextActionFrame = world.frame + unit.actionIntervalFrames;
    const markBonus = (unit.category === 'Beast' && tgt.markedPrey) ? 1.18 : 1.0;
    const rawUnitDmg = unit.attackScalar * (world.hero.unitDamageMult || 1) * markBonus;
    const unitPen = unit.category === 'Mercenary' ? unit.sourcePenetration : (unit.sourcePenetration ?? world.hero.sourcePenetration);
    const effUnitDmg = resolveSubEntityDamageAgainstEnemyV4(
      world, tgt, rawUnitDmg, unit.attackElement ?? 'phys', unitPen, unit.category !== 'Mercenary',
    );
    options.shellEffects?.hits.push({ targetId: tgt.id, source: 'companion', damage: Math.min(tgt.life, effUnitDmg) });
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
