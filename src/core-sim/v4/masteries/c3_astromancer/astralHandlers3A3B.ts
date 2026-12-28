/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · Class 3 Astromancer Handlers: 3A 星轨运转 & 3B 引力坍缩
 * - 3A T ('3a_thermal_trim'): Base dissipation `min(58, 30 + 1.1*(effLv-1))` (`Lv.1 = 30`);
 *   ◆5: refunds 10% usableMaxMana; ◆10: landing in [35..75] boosts active orbits' next 3 pulses by +16% without resetting nextTickFrame;
 *   ◆15: permitted during overheat lockout, immediately clears overheat (`T12`) with +35F base CD penalty
 * - 3B T ('3b_gravity_well'): Pull radius `min(4.4, 3.2 + 0.04*(effLv-1))`; base heat +15 (+0.5*(effLv-1) safe heat only when pre-heat <= 75, capped <= 98);
 *   ◆5: 2.5s (63F) slow & 8% Magic vuln (4% on Elite/Boss); ◆10: -25F CD & hitting Boss safely adds +10 heat (cap 98);
 *   ◆15: 2.5s (63F) front-loaded Entropy Shield up to 14% maxLife scaled by current heat ratio
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeHighLevelPeakFactorV48, getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { repositionPersistentObjectV4, spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import {
  compute3AThermalTrimBaseV44,
  compute3BPullRadiusV44,
  grantTimedTacticalShieldV44,
  refundHeroManaWithLedgerV44,
} from '../tacticalSlotMilestonesV44.js';

export const ASTRAL_ORBIT_3A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '3A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (world.frame < world.hero.overheatLockoutEndFrame) {
      const canBreak = pools.tacticalMilestoneTier >= 15 || (getV48BalanceSwitches().r2Astral3AROverheatAndTactics && pools.activeBranch === 'R' && Boolean(world.hero.v41DefenseWired));
      return (canBreak && isReady('T'))
        ? { forcedSlot: 'T', reason: '3a_emergency_overheat_break_T' }
        : null;
    }
    const orbits = world.persistentObjects.filter((o) => o.kind === 'orbit' && o.terminationReason === null);
    if (orbits.length < 2 && isReady('U')) {
      return { forcedSlot: 'U', reason: '3a_deploy_astral_orbit_U' };
    }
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
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      const tier = pools.tacticalMilestoneTier;
      const sw = getV48BalanceSwitches();
      if ((tier >= 15 || (sw.r2Astral3AROverheatAndTactics && pools.activeBranch === 'R' && Boolean(world.hero.v41DefenseWired))) && world.frame < world.hero.overheatLockoutEndFrame) {
        world.hero.overheatLockoutEndFrame = world.frame;
      }
      if (sw.r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.18), 75);
      }
      const baseDiss = compute3AThermalTrimBaseV44(effT);
      world.hero.secondaryResource = Math.max(
        0,
        heat - baseDiss * (1 + (world.hero.combatEffects?.heatDissipationPct ?? 0) / 100),
      );
      if (tier >= 5) {
        const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
        refundHeroManaWithLedgerV44(world, usableMax * 0.10, '3a_thermal_trim_refund');
      }
      const activeOrbits = world.persistentObjects.filter((o) => o.kind === 'orbit' && o.terminationReason === null);
      const landedSteady = world.hero.secondaryResource >= 35 && world.hero.secondaryResource <= 75;
      if (target && activeOrbits.length > 0) {
        repositionPersistentObjectV4(activeOrbits[0], { x: target.x, y: target.y }, world.frame, world.terminationsLog);
        if (pools.awakeningUnlocked && landedSteady) {
          applySecondaryDamageV4(world, target, (42 + 2.0 * world.build.level + magicFlat * 0.5) * magicInc, 'magic', world.hero.sourcePenetration);
        }
      }
      if (tier >= 10 && landedSteady) {
        for (const orb of activeOrbits) {
          orb.boostedPulsesRemaining = 3;
          orb.boostedPulseMult = 1.16;
        }
      }
      return 'handled_instant';
    }

    if (slot === 'P') {
      const pHeat = 22 * generation * (getV48BalanceSwitches().withdrawn3ARHeatGen25Pct && pools.activeBranch === 'R' ? 1.25 : 1);
      world.hero.secondaryResource = Math.min(100, heat + pHeat);
      return draft;
    }

    // Slot Q
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.02;
    const inSteady = heat >= 35 && heat <= 75;
    if (pools.activeBranch === 'R' && heat >= 85) {
      const sw = getV48BalanceSwitches();
      world.hero.secondaryResource = 20;
      world.hero.overheatLockoutEndFrame = world.frame + (sw.r2Astral3AROverheatAndTactics ? (world.hero.v41DefenseWired ? draft.totalActionFrames + 1 : 18) : 35);
      if (sw.r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.16), 63);
      }
      if (sw.withdrawn3ARHighHeatManaRefund22Pct && draft.committedStartupPaid > 0) {
        refundHeroManaWithLedgerV44(world, draft.committedStartupPaid * 0.22, '3a_overclock_refund_trial');
      }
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
    const genMult = 1 + (world.hero.combatEffects?.heatGenEfficiencyPct ?? 0) / 100;

    if (slot === 'P') {
      world.hero.secondaryResource = Math.min(100, world.hero.secondaryResource + 28 * genMult);
      return { ...draft, routeMultiplier: draft.routeMultiplier * uBoost };
    }

    if (slot === 'T') {
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      const tier = pools.tacticalMilestoneTier;
      const pullRadius = compute3BPullRadiusV44(effT);
      const preHeat = world.hero.secondaryResource;
      let nextHeat = Math.min(100, preHeat + 15 * genMult);
      if (preHeat <= 75 && effT > 1 && nextHeat < 98) {
        nextHeat = Math.min(98, nextHeat + 0.5 * (effT - 1) * genMult);
      }
      world.hero.secondaryResource = nextHeat;

      const tgt = world.enemies.find((e) => e.id === draft.targetId && e.life > 0) ?? world.enemies.find((e) => e.life > 0);
      let hitBoss = false;
      if (tgt) {
        for (const e of world.enemies) {
          if (e.life <= 0) continue;
          const dist = Math.hypot(e.x - tgt.x, e.y - tgt.y);
          if (dist > pullRadius) continue;
          if (e.isEliteOrBoss) {
            hitBoss = true;
          } else if (e.id !== tgt.id) {
            e.x = tgt.x + (e.x - tgt.x) * 0.35;
            e.y = tgt.y + (e.y - tgt.y) * 0.35;
          }
          if (tier >= 5) {
            e.chilledUntil = Math.max(e.chilledUntil ?? 0, world.frame + 63);
            e.arcaneVulnPct = e.isEliteOrBoss ? 0.04 : 0.08;
            e.arcaneVulnEndFrame = world.frame + 63;
          }
        }
      }
      if (tier >= 10 && hitBoss && world.hero.secondaryResource < 98) {
        world.hero.secondaryResource = Math.min(98, world.hero.secondaryResource + 10);
      }
      if (tier >= 15) {
        const heatRatio = Math.min(1, Math.max(0, world.hero.secondaryResource / 100));
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.14 * heatRatio), 63);
      }
      return { ...draft, routeMultiplier: draft.routeMultiplier * uBoost };
    }

    if (slot === 'Q') {
      const isFullR = pools.activeBranch === 'R';
      const spentHeat = isFullR ? world.hero.secondaryResource : Math.min(world.hero.secondaryResource, 30);
      world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - spentHeat);
      const shieldGain = Math.round((spentHeat * 1.4 + draft.committedStartupPaid * 1.2) * (1 + pools.effectiveSlotLevels.U * 0.04));
      world.hero.shield = Math.min(world.hero.maxLife, world.hero.shield + shieldGain);
      const tgt = world.enemies.find((e) => e.id === draft.targetId && e.life > 0) ?? world.enemies.find((e) => e.life > 0);
      const horizonMult = (pools.awakeningUnlocked && tgt?.isEliteOrBoss) ? 1.25 : 1.0;
      const multiWave3BL = !isFullR && getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves && world.build.level > 52 && world.enemies.filter((e) => e.life > 0).length >= 2;
      const waveMod = multiWave3BL ? computeHighLevelPeakFactorV48(world.build.level, 0.20) : 1;
      const heatScale = 1 + (spentHeat / 100) * (isFullR ? 1.45 : 0.75);
      return {
        ...draft,
        ...(multiWave3BL ? { aoeSplashWeightOverride: 0.38 } : {}),
        routeMultiplier: draft.routeMultiplier * heatScale * horizonMult * uBoost * waveMod,
      };
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};
