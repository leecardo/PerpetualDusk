/**
 * PerpetualDusk V4 · Class 3 Astromancer Handlers: 3A 星轨运转 & 3B 引力坍缩
 * - Astral Heat [0..100]: 3A-L steady window [35..75] + T trim vs 3A-R intentional 100-heat overclock + 35F real lockout
 * - 3B-L frequent 30-heat micro-singularities vs 3B-R 90-heat full collapse + real-spend Entropy Shield
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { repositionPersistentObjectV4, spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const ASTRAL_ORBIT_3A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '3A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const orbits = world.persistentObjects.filter((o) => o.kind === 'orbit' && o.terminationReason === null);
    if (orbits.length < 2 && isReady('U')) {
      return { forcedSlot: 'U', reason: '3a_deploy_astral_orbit_U' };
    }
    // Branch L keeps heat in safe steady phase [35..75] via T thermal trim
    if (pools.activeBranch !== 'R' && world.hero.secondaryResource >= 76 && isReady('T')) {
      return { forcedSlot: 'T', reason: '3a_steady_thermal_trim_T' };
    }
    if (pools.activeBranch === 'R' && world.hero.secondaryResource >= 85 && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '3a_overclock_surge_Q' };
    }
    if (world.hero.secondaryResource >= 40 && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '3a_steady_orbit_release_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '3a_heat_rise_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const target = world.enemies.find((e) => e.life > 0);
    const heat = world.hero.secondaryResource;
    const generation = 1 + (world.hero.combatEffects?.heatGenEfficiencyPct ?? 0) / 100;
    const magicInc = 1 + (world.hero.globalIncByElement?.[5] ?? 0);
    const magicFlat = world.hero.spellAddedFlat?.[5] ?? 0;

    if (slot === 'U' && target) {
      const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.0) / 1.0);
      const orbitBase = (24 + world.build.level * 1.15 + pools.effectiveSlotLevels.U * 4.5 + magicFlat * 0.55) * magicInc * routeScale;
      spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
        uid: `orbit_f${world.frame}`, kind: 'orbit', ownerId: 'hero', carrierId: 'hero',
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + 175,
        periodFrames: 15, nextTickFrame: world.frame + 15, maxCountGroup: '3a_orbits', maxGroupInstances: 3,
        element: 'magic', basePulseScalar: orbitBase, radius: 4.5, remainingCharges: null, terminationReason: null,
        sourcePenetration: world.hero.sourcePenetration,
      }, false, world.terminationsLog);
      return 'handled_instant';
    }

    if (slot === 'T') {
      world.hero.secondaryResource = Math.max(0, heat - 30 * (1 + (world.hero.combatEffects?.heatDissipationPct ?? 0) / 100));
      const activeOrbits = world.persistentObjects.filter((o) => o.kind === 'orbit' && o.terminationReason === null);
      if (target && activeOrbits.length > 0) {
        repositionPersistentObjectV4(activeOrbits[0], { x: target.x, y: target.y }, world.frame, world.terminationsLog);
        if (pools.awakeningUnlocked && world.hero.secondaryResource >= 35 && world.hero.secondaryResource <= 75) {
          applySecondaryDamageV4(world, target, (42 + 2.0 * world.build.level + magicFlat * 0.5) * magicInc, 'magic', world.hero.sourcePenetration);
        }
      }
      return 'handled_instant';
    }

    if (slot === 'P') {
      world.hero.secondaryResource = Math.min(100, heat + 22 * generation);
      return draft;
    }

    // Slot Q
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.02;
    const inSteady = heat >= 35 && heat <= 75;
    if (pools.activeBranch === 'R' && heat >= 85) {
      // Overclock Surge: high burst + real 35F thermal lockout; 30-pt awakening empowers overclock surge too
      world.hero.secondaryResource = 20;
      world.hero.overheatLockoutEndFrame = world.frame + 35;
      const awkOverclock = pools.awakeningUnlocked ? 1.22 : 1.0;
      return { ...draft, routeMultiplier: draft.routeMultiplier * 2.35 * awkOverclock * uBoost };
    }
    world.hero.secondaryResource = Math.min(95, heat + 12 * generation);
    return {
      ...draft,
      windupFrames: inSteady ? Math.max(2, draft.windupFrames - 2) : draft.windupFrames,
      totalActionFrames: inSteady ? Math.max(6, draft.totalActionFrames - 2) : draft.totalActionFrames,
      routeMultiplier: (inSteady ? draft.routeMultiplier * 1.28 : draft.routeMultiplier) * uBoost,
    };
  },
};

export const GRAVITY_COLLAPSE_3B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '3B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const threshold = pools.activeBranch === 'R' ? 80 : 30;
    if (world.hero.secondaryResource >= threshold && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '3b_singularity_spend_Q' };
    }
    if (isReady('T') && world.enemies.some((e) => e.life > 0)) {
      return { forcedSlot: 'T', reason: '3b_gravity_well_T' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '3b_grav_charge_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (slot === 'P' || slot === 'T') {
      world.hero.secondaryResource = Math.min(100, world.hero.secondaryResource + (slot === 'P' ? 28 : 15) * (1 + (world.hero.combatEffects?.heatGenEfficiencyPct ?? 0) / 100));
      return { ...draft, routeMultiplier: draft.routeMultiplier * uBoost };
    }
    if (slot === 'Q') {
      const isFullR = pools.activeBranch === 'R';
      const spentHeat = isFullR ? world.hero.secondaryResource : Math.min(world.hero.secondaryResource, 30);
      world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - spentHeat);
      // Entropy shield scales strictly from real spent heat + actualPaid mana (never free) + U mastery
      const shieldGain = Math.round((spentHeat * 1.4 + draft.committedStartupPaid * 1.2) * (1 + pools.effectiveSlotLevels.U * 0.04));
      world.hero.shield = Math.min(world.hero.maxLife, world.hero.shield + shieldGain);
      const tgt = world.enemies.find((e) => e.id === draft.targetId && e.life > 0) ?? world.enemies.find((e) => e.life > 0);
      const horizonMult = (pools.awakeningUnlocked && tgt?.isEliteOrBoss) ? 1.25 : 1.0;
      const heatScale = 1 + (spentHeat / 100) * (isFullR ? 1.45 : 0.75);
      return { ...draft, routeMultiplier: draft.routeMultiplier * heatScale * horizonMult * uBoost };
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};
