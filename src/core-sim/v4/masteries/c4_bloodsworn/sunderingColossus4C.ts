/**
 * PerpetualDusk V4 · 4C 破军巨武 (Sundering Colossus)
 * - 2H Weapon 'W': P builds +1 Rage per action effective hit
 * - Branch L: Fast sweeping non-charged Q (2 Rage)
 * - Branch R: Separated heavy_charge Q (computeHeavyChargeTimingV4 stage 3, anti-slow-IAS) + single bounded aftershock
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeHeavyChargeTimingV4 } from '../../foundation/breakpoints.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { resolveCarrierAttackIasPctV43, type SimBattleWorldV4, type SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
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
    if (slot === 'Q') {
      if (pools.activeBranch === 'R') {
        world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 3);
        const timing = computeHeavyChargeTimingV4({
          baseChargeFrames: 14, baseReleaseSwingFrames: 12,
          chargeSpeed: 0.15 + pools.effectiveSlotLevels.U * 0.01,
          activeHandIasPct: resolveCarrierAttackIasPctV43(world.hero, 'W', 'main'), completedChargeStage: 3,
        });
        return {
          ...draft,
          baseKind: 'W',
          windupFrames: timing.chargeFrames,
          totalActionFrames: timing.chargeFrames + timing.releaseSwingFrames,
          routeMultiplier: draft.routeMultiplier * timing.stageMultiplier * uBoost,
        };
      }
      world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 2);
      return { ...draft, baseKind: 'W', windupFrames: 5, totalActionFrames: 11, routeMultiplier: draft.routeMultiplier * 1.25 * uBoost };
    }
    return { ...draft, baseKind: 'W', routeMultiplier: draft.routeMultiplier * uBoost };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
  ): void {
    const isPrimaryHit = !action.targetId || action.targetId === target.id;
    if (action.slot === 'T' && isPrimaryHit) world.hero.pos = { x: target.x, y: target.y };
    if (action.slot === 'P' && isPrimaryHit) {
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
    } else if (action.slot === 'Q' && (pools.activeBranch === 'R' || pools.awakeningUnlocked)) {
      target.sunderedArmor = true;
      if (isPrimaryHit) {
        const physInc = 1 + Math.max(0, world.hero.globalIncByElement?.[0] ?? 0);
        const rawAftershock = (24 + world.hero.weaponMainPhys * 0.52 + pools.effectiveSlotLevels.Q * 5 + 2.2 * world.build.level)
          * physInc * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.pqCrossSynergyMult.Q;
        applyConvertedSecondaryDamageV43(world, target, rawAftershock, 'phys', world.hero.sourcePenetration);
      }
    }
  },
};
