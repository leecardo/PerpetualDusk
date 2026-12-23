/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · 4C 破军巨武 (Sundering Colossus)
 * - 2H Weapon 'W': P builds +1 Rage per action effective hit
 * - Branch L: Fast sweeping non-charged Q (2 Rage)
 * - Branch R: Separated heavy_charge Q (computeHeavyChargeTimingV4 stage 3) + single bounded aftershock
 * - T ('4c_battle_leap'): Continuous G(effLv) + 6%..18% shockwave slow; ◆5 +2 Rage on hit;
 *   ◆10 R charge frames max(4, ceil(frames*0.72)) / L next 2 sweeps +18% AoE radius; ◆15 leap + 30F +25% armor & FHR immune.
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeAttackFramesV4, computeHeavyChargeTimingV4 } from '../../foundation/breakpoints.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveHeroEffectiveSpeedsV44 } from '../../runtime/actionTimingRouterV43.js';
import { resolveCarrierAttackIasPctV43, type SimBattleWorldV4, type SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { compute4CShockwaveSlowPctV44 } from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const SUNDERING_COLOSSUS_4C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '4C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const needRage = pools.activeBranch === 'R' ? 3 : 2;
    if (world.hero.secondaryResource >= needRage && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '4c_charged_or_sweep_slam_Q' };
    }
    if (isReady('T')) {
      return { forcedSlot: 'T', reason: '4c_battle_leap_T' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '4c_cleave_build_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.028;
    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      if (tier >= 10) {
        if (pools.activeBranch === 'R') world.hero.pending4CRightChargeShorten = 1;
        else world.hero.pending4CLeftSweepRadiusQuota = 2;
      }
      if (tier >= 15) {
        world.hero.leap4CArmorAndImmuneEndFrame = world.frame + draft.totalActionFrames + 30;
        return { ...draft, baseKind: 'W', interruptibleFrames: false, routeMultiplier: draft.routeMultiplier * uBoost };
      }
      return { ...draft, baseKind: 'W', routeMultiplier: draft.routeMultiplier * uBoost };
    }
    const consumeSweepRadius = (): { readonly aoeRadiusOverride?: number; readonly tags: readonly string[] } => {
      if (pools.activeBranch === 'R' || (world.hero.pending4CLeftSweepRadiusQuota ?? 0) <= 0) {
        return { tags: draft.tags };
      }
      world.hero.pending4CLeftSweepRadiusQuota = Math.max(0, world.hero.pending4CLeftSweepRadiusQuota! - 1);
      const tags = draft.tags.includes('aoe') ? draft.tags : [...draft.tags, 'aoe'];
      return { aoeRadiusOverride: Number((4.5 * 1.18).toFixed(2)), tags };
    };
    if (slot === 'Q') {
      if (pools.activeBranch === 'R') {
        world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 3);
        const timing = computeHeavyChargeTimingV4({
          baseChargeFrames: 14, baseReleaseSwingFrames: 12,
          chargeSpeed: 0.15 + pools.effectiveSlotLevels.U * 0.01,
          activeHandIasPct: resolveCarrierAttackIasPctV43(resolveHeroEffectiveSpeedsV44(world), 'W', 'main'), completedChargeStage: 3,
        });
        let chargeFrames = timing.chargeFrames;
        if ((world.hero.pending4CRightChargeShorten ?? 0) > 0) {
          world.hero.pending4CRightChargeShorten = 0;
          chargeFrames = Math.max(4, Math.ceil(chargeFrames * 0.72));
        }
        return {
          ...draft,
          baseKind: 'W',
          windupFrames: chargeFrames,
          totalActionFrames: chargeFrames + timing.releaseSwingFrames,
          routeMultiplier: draft.routeMultiplier * timing.stageMultiplier * uBoost,
        };
      }
      world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 2);
      const sweep = consumeSweepRadius();
      const effIas = resolveCarrierAttackIasPctV43(resolveHeroEffectiveSpeedsV44(world), 'W', 'main');
      const totalF = computeAttackFramesV4(11, effIas);
      return {
        ...draft,
        baseKind: 'W',
        tags: sweep.tags,
        aoeRadiusOverride: sweep.aoeRadiusOverride,
        windupFrames: Math.max(2, Math.floor(totalF * 0.45)),
        totalActionFrames: totalF,
        routeMultiplier: draft.routeMultiplier * 1.25 * uBoost,
      };
    }
    const sweep = slot === 'P' ? consumeSweepRadius() : { tags: draft.tags, aoeRadiusOverride: undefined };
    return {
      ...draft,
      baseKind: 'W',
      tags: sweep.tags,
      aoeRadiusOverride: sweep.aoeRadiusOverride,
      routeMultiplier: draft.routeMultiplier * uBoost,
    };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
  ): void {
    const isPrimaryHit = !action.targetId || action.targetId === target.id;
    if (action.slot === 'T') {
      if (isPrimaryHit) {
        world.hero.pos = { x: target.x, y: target.y };
        if (pools.tacticalMilestoneTier >= 5) {
          world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 2);
        }
        if (pools.tacticalMilestoneTier >= 15) {
          world.hero.leap4CArmorAndImmuneEndFrame = Math.max(world.hero.leap4CArmorAndImmuneEndFrame ?? 0, world.frame + 30);
        }
      }
      const slowPct = compute4CShockwaveSlowPctV44(pools.effectiveSlotLevels.T);
      for (const e of world.enemies) {
        if (e.life <= 0 || Math.hypot(e.x - target.x, e.y - target.y) > 4.5) continue;
        e.leapSlowPct = slowPct;
        e.leapSlowEndFrame = world.frame + 63;
      }
      return;
    }
    if (action.slot === 'P' && isPrimaryHit) {
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
    } else if (action.slot === 'Q' && (pools.activeBranch === 'R' || pools.awakeningUnlocked)) {
      target.sunderedArmor = true;
      if (isPrimaryHit) {
        const physInc = 1 + Math.max(0, world.hero.globalIncByElement?.[0] ?? 0);
        const effMainPhys = (world.hero.weaponMainPhys + (world.hero.weaponMainLocalFlat?.[0] ?? 0)) * (1 + Math.max(0, world.hero.weaponMainLocalEd ?? 0));
        const rawAftershock = (24 + effMainPhys * 0.52 + pools.effectiveSlotLevels.Q * 5 + 2.2 * world.build.level)
          * physInc * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.pqCrossSynergyMult.Q;
        applyConvertedSecondaryDamageV43(world, target, rawAftershock, 'phys', world.hero.sourcePenetration);
      }
    }
  },
};
