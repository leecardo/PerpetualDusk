import type { CombatEventV4 } from '../contracts/index.js';
import { resolveConvertedPersistentPulseDamageV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { matchesPersistentKindForResonanceV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateWorldSecondaryPassivesV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { resolveEffectiveHeroResistancesV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { stepSelfBurnFiveFramesV4 } from '../math/selfBurnAndReflect.js';
import type { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { enqueueHeroPulseTriggerOnceV43 } from './actionTimingRouterV43.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import { type createFrameResourceLockTableV4, isResourceLockedInFrameV4 } from './contentionLock.js';
import {
  type IndependentEffectsV4,
  accumulateChill,
  applySecondaryDamageV4,
  computeHardControlFramesWithFhrV43,
  stepEnemyAilmentsV4,
} from './frameCombatResolution.js';
import { cleanupExpiredPersistentObjectsV4 } from './persistentObjects.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';
import { stepDownedRevivalsAndCorpsesV4 } from './unitsAndCorpses.js';

function runPhase1And2ContinuousAndExpiry(w: SimBattleWorldV4, events: CombatEventV4[], effects?: IndependentEffectsV4): void {
  if (w.hero.isHardControlled && w.hero.hardControlEndFrame > 0) {
    const fhr = w.hero.globalFhrPct ?? 0;
    if (fhr > 0 && w.hero.lastFhrScaledControlEndFrame !== w.hero.hardControlEndFrame && w.hero.hardControlEndFrame > w.frame - 1) {
      const baseFrame = w.frame - 1;
      const rawRem = w.hero.hardControlEndFrame - baseFrame;
      const scaledEnd = baseFrame + computeHardControlFramesWithFhrV43(rawRem, fhr);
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
  for (const e of w.enemies) {
    if (e.shockExpireFrame !== undefined && w.frame >= e.shockExpireFrame) {
      e.shockStacks = 0;
      e.shockExpireFrame = undefined;
    }
  }
  const usableMaxMana = Math.max(0, w.hero.maxMana - w.hero.reservedMana);
  const manaGain = effects ? 0 : w.hero.manaRegenPerSec / 25;
  w.hero.mana = Math.min(usableMaxMana, w.hero.mana + manaGain);
  w.totalManaSupplied += manaGain;
  if (!effects) w.hero.life = Math.min(w.hero.maxLife, w.hero.life + w.hero.lifeRegenPerSec / 25);

  stepEnemyAilmentsV4(w, effects);
  if (w.frame % 5 === 0) {
    if (w.build.primaryMasteryId === '3A' || w.build.primaryMasteryId === '3B') {
      w.hero.secondaryResource = Math.max(0, w.hero.secondaryResource - (w.hero.combatEffects?.heatDissipationPct ?? 0) / 100);
    }
    if (w.hero.selfBurnEnabled) {
      const effHeroRes = resolveEffectiveHeroResistancesV44(w);
      const sb = stepSelfBurnFiveFramesV4({
        frame: w.frame, eventSeq: w.nextEventSeq++, authorizedAndInCombat: w.enemies.some((e) => e.life > 0),
        prevState: w.hero.selfBurnState, currentLife: w.hero.life, maxLife: w.hero.maxLife,
        rawSelfDrainStep: w.hero.maxLife * 0.012 * Math.max(0, 1 - (w.hero.combatEffects?.selfBurnDrainReductionPct ?? 0) / 100),
        playerFireResPct: w.hero.effectiveResistances ? effHeroRes[1] : 50, baseEnemyFireDotStep: 18,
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
  }

  w.persistentObjects = cleanupExpiredPersistentObjectsV4(w.persistentObjects, w.frame, w.terminationsLog);
  const rev = stepDownedRevivalsAndCorpsesV4(w.companions, w.corpses, w.frame);
  w.corpses = rev.activeCorpses;
  for (const uid of rev.revivedUnitUids) {
    events.push({ frame: w.frame, eventSeq: w.nextEventSeq++, rootId: 'sys', parentEventId: null, kind: 'entity_revived', actorId: uid });
  }
}

function stepPersistentObjectPulsesV43(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  effects?: IndependentEffectsV4,
): void {
  if (w.persistentObjects.length === 0) return;
  let pulseTrigQueued = false;
  let passives: ReturnType<typeof evaluateWorldSecondaryPassivesV43> | null = null;
  let active8AWind: typeof w.persistentObjects | null = null;
  let active8AFire: typeof w.persistentObjects | null = null;
  const singleEnemy = w.enemies.filter((e) => e.life > 0).length === 1;
  for (const obj of w.persistentObjects) {
    if (obj.terminationReason !== null || w.frame < obj.nextTickFrame) continue;
    if (obj.remainingCharges !== null && obj.remainingCharges <= 0) continue;
    obj.nextTickFrame += obj.periodFrames;
    passives ??= evaluateWorldSecondaryPassivesV43(w);
    const resPulseMult = obj.ownerId === 'hero' && matchesPersistentKindForResonanceV44(passives.activeResonanceId, obj.kind)
      ? passives.resonanceFieldPulseMult
      : 1;
    const pulseBoost = (obj.boostedPulsesRemaining ?? 0) > 0 ? (obj.boostedPulseMult ?? 1) : 1;
    let pulsed = false;
    for (const e of w.enemies) {
      if (e.life > 0 && Math.hypot(e.x - obj.pos.x, e.y - obj.pos.y) <= obj.radius) {
        const bonus = obj.ownerId === 'hero' && obj.kind !== 'hammer' ? w.hero.combatEffects?.fieldAndConstructInc ?? 0 : 0;
        let overlapMult = 1.0;
        if (obj.maxCountGroup === '8a_cataclysm_fields') {
          active8AWind ??= w.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null && o.element === 'phys');
          active8AFire ??= w.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null && o.element === 'fire');
          const inWind = active8AWind.some((c) => Math.hypot(e.x - c.pos.x, e.y - c.pos.y) <= c.radius);
          const inFire = active8AFire.some((f) => Math.hypot(e.x - f.pos.x, e.y - f.pos.y) <= f.radius);
          if ((inWind && inFire) || (singleEnemy && w.build.primaryMasteryId === '8A' && w.build.level >= 30)) overlapMult = 1.18;
        }
        const effDmg = resolveConvertedPersistentPulseDamageV43(
          w, e, obj.basePulseScalar * (1 + bonus) * overlapMult * resPulseMult * pulseBoost, obj.element, obj.sourcePenetration, obj.ownerId === 'hero',
        );
        if (obj.ownerId === 'hero' && obj.element === 'cold' && effDmg > 0) accumulateChill(w, e, effDmg);
        effects?.hits.push({ targetId: e.id, source: 'pulse', damage: Math.min(e.life, effDmg) });
        e.life = Math.max(0, e.life - effDmg);
        if (!pulseTrigQueued && obj.ownerId === 'hero' && effDmg > 0) {
          pulseTrigQueued = enqueueHeroPulseTriggerOnceV43(w, obj.uid, e, triggerQueue);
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

function needsCorpseV4(w: SimBattleWorldV4, tags: readonly string[], pools: ReturnType<typeof evaluateSkillPoolsV4>) {
  return tags.includes('corpse_consume') && !(w.build.primaryMasteryId === '2B' && pools.activeBranch === 'L');
}

function availableCorpseV4(w: SimBattleWorldV4, locks: ReturnType<typeof createFrameResourceLockTableV4>) {
  return w.corpses.find(c => c.consumedByEventSeq === null && w.frame < c.expireFrame && !isResourceLockedInFrameV4(locks, c.corpseUid));
}

export { runPhase1And2ContinuousAndExpiry, stepPersistentObjectPulsesV43, needsCorpseV4, availableCorpseV4 };
