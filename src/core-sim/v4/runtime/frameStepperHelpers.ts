import type { CombatEventV4 } from '../contracts/index.js';
import { getV48BalanceSwitches } from '../foundation/v48BalanceSwitches.js';
import { step5CTrinityAurasFrameV46 } from '../masteries/c5_paladin/hymnAura5C.js';
import { resolveConvertedPersistentPulseDamageV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { matchesPersistentKindForResonanceV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { resolveEffectiveHeroResistancesV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import {
  resolveEnemyHexBrandCapV46,
  trimEnemyHexBrandsToCapV46,
} from '../masteries/triMasteryStatusHelpersV46.js';
import { stepSelfBurnFiveFramesV4 } from '../math/selfBurnAndReflect.js';
import { computeHunterMarkFocusMultV44, evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { enqueueHeroPulseTriggerOnceV43 } from './actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { type createFrameResourceLockTableV4, isResourceLockedInFrameV4 } from './contentionLock.js';
import {
  type IndependentEffectsV4,
  accumulateChill,
  applySecondaryDamageV4,
  computeHardControlFramesWithFhrV43,
  resolveSubEntityDamageAgainstEnemyV4,
  stepEnemyAilmentsV4,
} from './frameCombatResolution.js';
import { cleanupExpiredPersistentObjectsV4 } from './persistentObjects.js';
import { spawnProjectileBatchV4 } from './projectiles.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';
import { stepDownedRevivalsAndCorpsesV4 } from './unitsAndCorpses.js';

function stepFiveFrameHeatAndSelfBurnV46(w: SimBattleWorldV4, effects?: IndependentEffectsV4): void {
  if (w.frame % 5 !== 0) return;
  if (w.build.primaryMasteryId === '3A' || w.build.primaryMasteryId === '3B') {
    w.hero.secondaryResource = Math.max(0, w.hero.secondaryResource - (w.hero.combatEffects?.heatDissipationPct ?? 0) / 100);
  }
  if (!w.hero.selfBurnEnabled) return;
  const effHeroRes = resolveEffectiveHeroResistancesV44(w);
  const sb = stepSelfBurnFiveFramesV4({
    frame: w.frame, eventSeq: w.nextEventSeq++, authorizedAndInCombat: w.enemies.some((e) => e.life > 0),
    prevState: w.hero.selfBurnState, currentLife: w.hero.life, maxLife: w.hero.maxLife,
    rawSelfDrainStep: w.hero.maxLife * 0.012 * Math.max(0, 1 - (w.hero.combatEffects?.selfBurnDrainReductionPct ?? 0) / 100),
    playerFireResPct: w.hero.effectiveResistances ? effHeroRes[1] : 50,
    baseEnemyFireDotStep: (18 + Math.max(0, w.build.level - 1) * 1.15) * (1 + Math.max(0, w.hero.globalIncByElement?.[1] ?? 0)) * (1 + (w.hero.combatEffects?.ailmentMagnitudePct ?? 0) / 100),
  });
  w.hero.life = sb.nextLife;
  w.hero.selfBurnState = sb.nextState;
  if (sb.ledgerRecord) w.resourceLedger.push(sb.ledgerRecord);
  if (sb.enemyAreaFireDamage > 0) {
    for (const e of w.enemies) {
      if (e.life <= 0) continue;
      const damage = applySecondaryDamageV4(w, e, sb.enemyAreaFireDamage, 'fire');
      effects?.hits.push({ targetId: e.id, source: 'dot', damage });
    }
  }
}

function runPhase1And2ContinuousAndExpiry(w: SimBattleWorldV4, events: CombatEventV4[], effects?: IndependentEffectsV4): void {
  if (w.hero.isHardControlled && w.hero.hardControlEndFrame > 0) {
    const fhr = w.hero.globalFhrPct ?? 0;
    if (fhr > 0 && w.hero.lastFhrScaledControlEndFrame !== w.hero.hardControlEndFrame && w.hero.hardControlEndFrame > w.frame - 1) {
      const baseFrame = w.frame - 1;
      const scaledEnd = baseFrame + computeHardControlFramesWithFhrV43(w.hero.hardControlEndFrame - baseFrame, fhr);
      w.hero.hardControlEndFrame = scaledEnd;
      w.hero.lastFhrScaledControlEndFrame = scaledEnd;
    }
    if (w.frame >= w.hero.hardControlEndFrame) {
      w.hero.isHardControlled = false;
      w.hero.hardControlEndFrame = 0;
      w.hero.lastFhrScaledControlEndFrame = undefined;
    }
  }
  if ((w.hero.blightCatalystEndFrame ?? 0) > 0 && w.frame >= w.hero.blightCatalystEndFrame!) {
    w.hero.blightCatalystMult = 0;
    w.hero.blightCatalystEndFrame = 0;
  }
  if ((w.hero.tacticalShieldExpireFrame ?? 0) > 0 && w.frame >= w.hero.tacticalShieldExpireFrame!) {
    const remBonus = Math.max(0, w.hero.tacticalShieldBonus ?? 0);
    if (remBonus > 0) w.hero.shield = Math.max(0, w.hero.shield - remBonus);
    w.hero.tacticalShieldBonus = 0;
    w.hero.tacticalShieldExpireFrame = 0;
  }
  if ((w.hero.frostShieldEndFrameV48 ?? 0) > 0 && w.frame >= w.hero.frostShieldEndFrameV48!) {
    const remFrost = Math.max(0, w.hero.frostShieldAmountV48 ?? 0);
    if (remFrost > 0) w.hero.shield = Math.max(0, w.hero.shield - remFrost);
    w.hero.frostShieldAmountV48 = 0;
    w.hero.frostShieldEndFrameV48 = 0;
    w.hero.frostShieldSourceTriggerIdV48 = undefined;
  }
  if (w.hero.shadowClonesV46 && w.frame >= w.hero.shadowClonesV46.endFrame) {
    w.hero.shadowClonesV46 = null;
    const hasInhClone = w.build.secondary.kind === 'dual_class' && w.build.secondary.inheritanceChoiceId === '6c_inh_shadow_clone' && w.build.secondaryPoints.inh >= 1;
    w.hero.shadowCloneSplashTakenMultV46 = hasInhClone ? 0.85 : 1.0;
  }
  w.hero.bleedActionAmpImmune = w.hero.shield > 0;

  if (w.persistentObjects.length > 0) {
    w.persistentObjects = cleanupExpiredPersistentObjectsV4(w.persistentObjects, w.frame, w.terminationsLog);
  }
  const pools2C = w.build.primaryMasteryId === '2C' ? evaluateSkillPoolsV4(w.build, w.hero.softSkills) : null;
  for (const e of w.enemies) {
    if (e.shockExpireFrame !== undefined && w.frame >= e.shockExpireFrame) {
      e.shockStacks = 0; e.shockExpireFrame = undefined;
    }
    if (e.preyMarkEndFrame !== undefined && w.frame >= e.preyMarkEndFrame) {
      e.markedPrey = false; e.preyMarkEndFrame = undefined; e.preyMarkResDebuffPct = undefined; e.preyMarkTransferOnDeath = false;
    }
    if (e.inhResistStripEndFrame !== undefined && w.frame >= e.inhResistStripEndFrame) {
      e.inhResistStripPct = 0; e.inhResistStripEndFrame = undefined;
    }
    if (e.wildHunterVulnEndFrame !== undefined && w.frame >= e.wildHunterVulnEndFrame) {
      e.wildHunterVulnPct = 0; e.wildHunterVulnEndFrame = undefined;
    }
    if (e.procLightResDebuffEndFrameV48 !== undefined && w.frame >= e.procLightResDebuffEndFrameV48) {
      e.procLightResDebuffPtsV48 = 0; e.procLightResDebuffEndFrameV48 = undefined;
    }
    if (e.procArcShockEndFrameV48 !== undefined && w.frame >= e.procArcShockEndFrameV48) {
      e.procArcShockVulnPctV48 = 0; e.procArcShockEndFrameV48 = undefined;
    }
    if (e.hexBrandsV46 && e.hexBrandsV46.length > 0) {
      trimEnemyHexBrandsToCapV46(w, e, pools2C ? resolveEnemyHexBrandCapV46(w, pools2C, e) : 1);
    }
  }

  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const manaGain = effects ? 0 : (w.hero.manaRegenPerSec * (w.hero.statusManaRegenMult ?? 1)) / 25;
  w.hero.mana = Math.min(usableMaxMana, w.hero.mana + manaGain);
  w.totalManaSupplied += manaGain;
  if (!effects) w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.lifeRegenPerSec / 25);

  step5CTrinityAurasFrameV46(w, effects);
  stepEnemyAilmentsV4(w, effects);
  stepFiveFrameHeatAndSelfBurnV46(w, effects);

  if (w.companions.length > 0 || w.corpses.length > 0) {
    const rev = stepDownedRevivalsAndCorpsesV4(w.companions, w.corpses, w.frame);
    w.corpses = rev.activeCorpses;
    for (const uid of rev.revivedUnitUids) {
      events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: 'sys', parentEventId: null, kind: 'entity_revived', actorId: uid });
    }
  }
}

function computePersistentPulseBalanceMultV48(
  w: SimBattleWorldV4,
  obj: SimBattleWorldV4['persistentObjects'][number],
  e: SimBattleWorldV4['enemies'][number],
  aliveCount: number,
  inRangeCount: number,
  resonated8ATargets: Set<string>,
): number {
  const sw = getV48BalanceSwitches();
  const singleBoss = aliveCount === 1 && Boolean(e.isEliteOrBoss);
  if (obj.kind === 'hammer' && obj.ownerId === 'hero' && sw.r3BlessedHammer5ASoloBoss24Pct) {
    if (singleBoss) {
      const inRangeHammers = w.build.primaryMasteryId === '5A' && w.build.branchChoice === 'R'
        ? w.persistentObjects.filter((h) => h.kind === 'hammer' && h.terminationReason === null && Math.hypot(e.x - h.pos.x, e.y - h.pos.y) <= h.radius).length
        : 0;
      return 2.08 * (1 + Math.min(0.20, inRangeHammers * 0.04));
    }
    if (aliveCount >= 2 && w.build.level > 52) return w.build.branchChoice === 'R' ? 0.54 : 0.64;
  }
  if (obj.kind === 'sentry' && obj.ownerId === 'hero' && sw.r3Mechanist6ASoloSentry22AndMineRadius) {
    if (inRangeCount === 1 && singleBoss) return 1.22;
    if (aliveCount >= 2 && w.build.level > 52) return 0.23;
  }
  if (obj.maxCountGroup === '8a_cataclysm_fields') {
    const wind = w.persistentObjects.some((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null && o.element === 'phys' && Math.hypot(e.x - o.pos.x, e.y - o.pos.y) <= o.radius);
    const fire = w.persistentObjects.some((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null && o.element === 'fire' && Math.hypot(e.x - o.pos.x, e.y - o.pos.y) <= o.radius);
    if (wind && fire && singleBoss && sw.r3Cataclysm8ALSoloBossResonance && w.build.primaryMasteryId === '8A' && w.build.branchChoice === 'L' && !resonated8ATargets.has(e.id)) {
      resonated8ATargets.add(e.id);
      return 1.46;
    }
    if ((wind && fire) || (aliveCount === 1 && w.build.primaryMasteryId === '8A' && w.build.level >= 30)) return 1.18;
  }
  return 1.0;
}

function stepPersistentObjectPulsesV43(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  effects?: IndependentEffectsV4,
): void {
  if (w.persistentObjects.length === 0) return;
  let passives: ReturnType<typeof evaluateWorldSecondaryPassivesV43> | null = null;
  const resonated8ATargets = new Set<string>();
  const aliveCount = w.enemies.filter((e) => e.life > 0).length;
  for (const obj of w.persistentObjects) {
    if (obj.terminationReason !== null || w.frame < obj.nextTickFrame || obj.basePulseScalar <= 0) continue;
    if (obj.remainingCharges !== null && obj.remainingCharges <= 0) continue;
    const useFast = (obj.fastPeriodPulsesRemaining ?? 0) > 0 && (obj.fastPeriodFrames ?? 0) > 0;
    obj.nextTickFrame += useFast ? obj.fastPeriodFrames! : obj.periodFrames;
    if (useFast) {
      obj.fastPeriodPulsesRemaining = Math.max(0, obj.fastPeriodPulsesRemaining! - 1);
      if (obj.fastPeriodPulsesRemaining === 0) obj.fastPeriodFrames = undefined;
    }
    passives ??= evaluateWorldSecondaryPassivesV43(w);
    const resPulseMult = obj.ownerId === 'hero' && matchesPersistentKindForResonanceV44(passives.activeResonanceId, obj.kind)
      ? passives.resonanceFieldPulseMult
      : 1;
    const pulseBoost = (obj.boostedPulsesRemaining ?? 0) > 0 ? (obj.boostedPulseMult ?? 1) : 1;
    const inRangeCount = w.enemies.filter((x) => x.life > 0 && Math.hypot(x.x - obj.pos.x, x.y - obj.pos.y) <= obj.radius).length;
    let pulsed = false;
    let pulseTrigQueued = false;
    for (const e of w.enemies) {
      if (e.life > 0 && Math.hypot(e.x - obj.pos.x, e.y - obj.pos.y) <= obj.radius) {
        const bonus = obj.ownerId === 'hero' ? (w.hero.combatEffects?.fieldAndConstructInc ?? 0) : 0;
        const overlapMult = computePersistentPulseBalanceMultV48(w, obj, e, aliveCount, inRangeCount, resonated8ATargets);
        const effDmg = resolveConvertedPersistentPulseDamageV43(
          w, e, obj.basePulseScalar * (1 + bonus) * overlapMult * resPulseMult * pulseBoost, obj.element, obj.sourcePenetration, obj.ownerId === 'hero',
        );
        if (obj.ownerId === 'hero' && obj.element === 'cold' && effDmg > 0) accumulateChill(w, e, effDmg);
        effects?.hits.push({ targetId: e.id, source: 'pulse', damage: Math.min(e.life, effDmg) });
        e.life = Math.max(0, e.life - effDmg);
        if (!pulseTrigQueued && obj.ownerId === 'hero' && effDmg > 0) {
          pulseTrigQueued = enqueueHeroPulseTriggerOnceV43(w, obj, e, triggerQueue);
        }
        pulsed = true;
      }
    }
    if (pulsed && obj.remainingCharges !== null) obj.remainingCharges = Math.max(0, obj.remainingCharges - 1);
    if (pulsed && (obj.boostedPulsesRemaining ?? 0) > 0) {
      obj.boostedPulsesRemaining = Math.max(0, obj.boostedPulsesRemaining! - 1);
      if (obj.boostedPulsesRemaining === 0) obj.boostedPulseMult = undefined;
    }
  }
}

function pickPreferredTargetEnemyIdV44(w: SimBattleWorldV4): string | null {
  if (w.hero.retargeted6ATargetId) {
    const focused = w.enemies.find((e) => e.id === w.hero.retargeted6ATargetId && e.life > 0);
    if (focused) return focused.id;
  }
  return w.enemies.find((e) => e.life > 0)?.id ?? null;
}

function stepCompanionAttacksPhase8V44(world: SimBattleWorldV4, effects?: IndependentEffectsV4): void {
  if (world.companions.length === 0) return;
  let cached8CPools: ReturnType<typeof evaluateSkillPoolsV4> | null = null;
  const is2C8CActive =
    world.build.primaryMasteryId === '2C' &&
    world.build.secondary.kind === 'dual_class' &&
    world.build.secondary.secondaryMasteryId === '8C' &&
    world.keystoneConfig !== null;
  for (const unit of world.companions) {
    if (effects && unit.category === 'Mercenary') continue;
    if (unit.state !== 'ACTIVE' || unit.life <= 0 || world.frame < unit.nextActionFrame) continue;
    const prefId = pickPreferredTargetEnemyIdV44(world);
    const tgt = (unit.category === 'Beast'
      ? world.enemies.find((e) => e.life > 0 && e.markedPrey && (e.preyMarkEndFrame === undefined || e.preyMarkEndFrame > world.frame))
      : undefined)
      ?? (prefId ? world.enemies.find((e) => e.id === prefId && e.life > 0) : undefined)
      ?? world.enemies.find((e) => e.life > 0);
    if (!tgt) continue;
    const frenzyIas = (unit.frenzyIasEndFrame ?? 0) > world.frame ? (unit.frenzyIasPct ?? 0) : 0;
    const effUnitInterval = frenzyIas > 0
      ? Math.max(4, Math.round(unit.actionIntervalFrames / (1 + frenzyIas / 100)))
      : unit.actionIntervalFrames;
    unit.nextActionFrame = world.frame + effUnitInterval;
    let markBonus = 1.0;
    if (unit.category === 'Beast' && tgt.markedPrey) {
      if (world.build.primaryMasteryId === '7A') {
        tgt.wildHunterVulnPct = Math.max(tgt.wildHunterVulnPct ?? 0, 0.16);
        tgt.wildHunterVulnEndFrame = world.frame + 100;
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
      }
      if (tgt.hunterMarkMult !== undefined) {
        markBonus = tgt.hunterMarkMult;
      } else if (world.build.primaryMasteryId === '8C') {
        cached8CPools ??= evaluateSkillPoolsV4(world.build, world.hero.softSkills);
        markBonus = computeHunterMarkFocusMultV44(cached8CPools.effectiveSlotLevels.P);
      } else {
        markBonus = 1.18;
      }
    }
    if (is2C8CActive && unit.attackElement === 'poison' && tgt.hexBrandsV46) {
      const nHex = tgt.hexBrandsV46.filter((b) => b.endFrame > world.frame).length;
      if (nHex > 0) markBonus *= 1 + 0.14 * nHex;
    }
    const loneBoss2ACmd = getV48BalanceSwitches().r3Undead2ALSoloBossCommand28Pct &&
      unit.category === 'Undead' && unit.role !== 'golem' &&
      world.build.primaryMasteryId === '2A' && world.build.branchChoice === 'L' &&
      (world.hero.undead2ACommandWindowEndFrameV48 ?? 0) > world.frame &&
      Boolean(tgt.isEliteOrBoss) && world.enemies.filter((x) => x.life > 0).length === 1;
    const rawUnitDmg = unit.attackScalar * (world.hero.unitDamageMult || 1) * markBonus * (loneBoss2ACmd ? 1.28 : 1);
    const unitPen = unit.category === 'Mercenary' ? unit.sourcePenetration : (unit.sourcePenetration ?? world.hero.sourcePenetration);
    const effUnitDmg = resolveSubEntityDamageAgainstEnemyV4(
      world, tgt, rawUnitDmg, unit.attackElement ?? 'phys', unitPen, unit.category !== 'Mercenary',
    );
    effects?.hits.push({ targetId: tgt.id, source: 'companion', damage: Math.min(tgt.life, effUnitDmg) });
    tgt.life = Math.max(0, tgt.life - effUnitDmg);
  }
}

function needsCorpseV4(w: SimBattleWorldV4, tags: readonly string[], pools: ReturnType<typeof evaluateSkillPoolsV4>) {
  return tags.includes('corpse_consume') && !(w.build.primaryMasteryId === '2B' && pools.activeBranch === 'L');
}

function availableCorpseV4(w: SimBattleWorldV4, locks: ReturnType<typeof createFrameResourceLockTableV4>, uid?: string | null) {
  return w.corpses.find((c) => (!uid || c.corpseUid === uid) && c.consumedByEventSeq === null
    && w.frame < c.expireFrame && !isResourceLockedInFrameV4(locks, c.corpseUid));
}

function settleProjectileBatchesV4(w: SimBattleWorldV4): void {
  for (const id in w.projectileBatches) {
    const batch = w.projectileBatches[id];
    if (batch.caughtReturningAxes > 0) {
      w.hero.pending7BCaughtAxeBonus = (w.hero.pending7BCaughtAxeBonus ?? 0) + batch.caughtReturningAxes;
      batch.caughtReturningAxes = 0;
    }
    if (!w.projectiles.some((p) => p.batchId === id)) delete w.projectileBatches[id];
  }
}

function spawnActionProjectilesV4(
  w: SimBattleWorldV4,
  act: NonNullable<SimBattleWorldV4['activeAction']>,
  target: SimBattleWorldV4['enemies'][number],
  effects?: IndependentEffectsV4,
): void {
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
}

export {
  availableCorpseV4,
  needsCorpseV4,
  pickPreferredTargetEnemyIdV44,
  runPhase1And2ContinuousAndExpiry,
  settleProjectileBatchesV4,
  spawnActionProjectilesV4,
  stepCompanionAttacksPhase8V44,
  stepPersistentObjectPulsesV43,
};
