import { setHeroLifeV48, type EffectsV48 } from './settledEffectsV48.js';
import type { CombatEventV4 } from '../contracts/index.js';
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
  accumulateChill,
  applySecondaryDamageV4,
  computeHardControlFramesWithFhrV43,
  resolveSubEntityDamageAgainstEnemyV4,
  stepEnemyAilmentsV4,
} from './frameCombatResolution.js';
import { cleanupExpiredPersistentObjectsV4 } from './persistentObjects.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';
import { stepDownedRevivalsAndCorpsesV4 } from './unitsAndCorpses.js';

export function releaseFinishedTriggerRootsV48(world: SimBattleWorldV4): void {
  const counts = world.triggerBook.rootExecCount;
  for (const key of Object.keys(counts)) {
    const root = key.slice(key.indexOf('::') + 2);
    if (world.activeAction?.rootId !== root && !world.projectiles.some(p => p.rootId === root)) delete counts[key];
  }
}

function stepFiveFrameHeatAndSelfBurnV46(w: SimBattleWorldV4, effects?: EffectsV48): void {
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
  setHeroLifeV48(w, sb.nextLife, 'self_burn', { eventSeq: sb.ledgerRecord?.eventSeq });
  w.hero.selfBurnState = sb.nextState;
  if (sb.ledgerRecord) w.resourceLedger.push(sb.ledgerRecord);
  if (sb.enemyAreaFireDamage > 0) {
    for (const e of w.enemies) {
      if (e.life <= 0) continue;
      const damage = applySecondaryDamageV4(w, e, sb.enemyAreaFireDamage, 'fire');
      effects?.hits.push({ targetId: e.id, source: 'dot', damage, result: 'dot', sourceId: 'self_burn', element: 'fire', subtype: 'burn', eventSeq: sb.ledgerRecord?.eventSeq });
    }
  }
}

function runPhase1And2ContinuousAndExpiry(w: SimBattleWorldV4, events: CombatEventV4[], effects?: EffectsV48): void {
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
  if (w.hero.shadowClonesV46 && w.frame >= w.hero.shadowClonesV46.endFrame) {
    w.hero.shadowClonesV46 = null;
    const hasInhClone = w.build.secondary.kind === 'dual_class' && w.build.secondary.inheritanceChoiceId === '6c_inh_shadow_clone' && w.build.secondaryPoints.inh >= 1;
    w.hero.shadowCloneSplashTakenMultV46 = hasInhClone ? 0.85 : 1.0;
  }
  if (w.hero.frostShieldExpireFrameV48 !== undefined && w.frame >= w.hero.frostShieldExpireFrameV48) {
    w.hero.shield = Math.max(0, w.hero.shield - (w.hero.frostShieldV48 ?? 0));
    w.hero.frostShieldV48 = 0;
    w.hero.frostShieldExpireFrameV48 = undefined;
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

function stepPersistentObjectPulsesV43(
  w: SimBattleWorldV4,
  triggerQueue: TriggerEventCandidateV4[],
  effects?: EffectsV48,
): void {
  if (w.persistentObjects.length === 0) return;
  let inheritanceQueued = false;
  let passives: ReturnType<typeof evaluateWorldSecondaryPassivesV43> | null = null;
  let active8AWind: typeof w.persistentObjects | null = null;
  let active8AFire: typeof w.persistentObjects | null = null;
  const singleEnemy = w.enemies.filter((e) => e.life > 0).length === 1;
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
    let pulsed = false;
    let offeredHit = false;
    for (const e of w.enemies) {
      if (e.life > 0 && Math.hypot(e.x - obj.pos.x, e.y - obj.pos.y) <= obj.radius) {
        const bonus = obj.ownerId === 'hero' ? (w.hero.combatEffects?.fieldAndConstructInc ?? 0) : 0;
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
        effects?.hits.push({ targetId: e.id, source: 'pulse', sourceId: obj.uid, ownerId: obj.ownerId, element: obj.element,
          kind: obj.maxCountGroup?.startsWith('sec_') ? 'inheritance' : 'resident', damage: Math.min(e.life, effDmg) });
        e.life = Math.max(0, e.life - effDmg);
        if (!offeredHit && obj.ownerId === 'hero' && effDmg > 0) {
          offeredHit = true;
          inheritanceQueued = enqueueHeroPulseTriggerOnceV43(w, obj, e, triggerQueue, inheritanceQueued);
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

function stepCompanionAttacksPhase8V44(world: SimBattleWorldV4, effects?: EffectsV48): void {
  if (world.companions.length === 0) return;
  let cached8CPools: ReturnType<typeof evaluateSkillPoolsV4> | null = null;
  const is2C8CActive =
    world.build.primaryMasteryId === '2C' &&
    world.build.secondary.kind === 'dual_class' &&
    world.build.secondary.secondaryMasteryId === '8C' &&
    world.keystoneConfig !== null;
  for (const unit of world.companions) {
    if (effects && unit.category === 'Mercenary') continue;
    if (unit.state !== 'ACTIVE' || world.frame < unit.nextActionFrame) continue;
    const tgt = world.enemies.find((e) => e.life > 0);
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
    const rawUnitDmg = unit.attackScalar * (world.hero.unitDamageMult || 1) * markBonus;
    const unitPen = unit.category === 'Mercenary' ? unit.sourcePenetration : (unit.sourcePenetration ?? world.hero.sourcePenetration);
    const effUnitDmg = resolveSubEntityDamageAgainstEnemyV4(
      world, tgt, rawUnitDmg, unit.attackElement ?? 'phys', unitPen, unit.category !== 'Mercenary',
    );
    effects?.hits.push({ targetId: tgt.id, source: 'companion', sourceId: unit.uid, kind: unit.category === 'Mercenary' ? 'merc' : 'summon',
      element: unit.attackElement ?? 'phys', damage: Math.min(tgt.life, effUnitDmg) });
    tgt.life = Math.max(0, tgt.life - effUnitDmg);
  }
}

function needsCorpseV4(w: SimBattleWorldV4, tags: readonly string[], pools: ReturnType<typeof evaluateSkillPoolsV4>) {
  return tags.includes('corpse_consume') && !(w.build.primaryMasteryId === '2B' && pools.activeBranch === 'L');
}

function availableCorpseV4(w: SimBattleWorldV4, locks: ReturnType<typeof createFrameResourceLockTableV4>) {
  return w.corpses.find((c) => c.consumedByEventSeq === null && w.frame < c.expireFrame && !isResourceLockedInFrameV4(locks, c.corpseUid));
}

export {
  availableCorpseV4,
  needsCorpseV4,
  pickPreferredTargetEnemyIdV44,
  runPhase1And2ContinuousAndExpiry,
  stepCompanionAttacksPhase8V44,
  stepPersistentObjectPulsesV43,
};
