/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Vertical Prototype 2: 8B 野性变形 (Feral Shapeshift)
 * - Permanent beast form using isolated Claw base 'C' (zero 'U' upkeep cost, zero weapon 'W' leakage)
 * - Zero-mana P ('8b_feral_claw') builds +1 Ferocity strictly on effective hit (max 4)
 * - Branch L ('8b_L_bloodhunt_wolf'): 4-segment sequential Q flurry; Branch R ('8b_R_earthshaker_bear'): Heavy armor slam
 * - T ('8b_predator_pounce'): Claw C pounce + 5%..14% enemy attack debuff; ◆5 +1 Ferocity & 4% maxLife heal on hit;
 *   ◆10 Wolf 2.5s +14% Claw IAS / Bear 2.5s 16% armor Earthshaker Shield (<= 15% maxLife); ◆15 next full-Ferocity Q uninterruptible & FHR immune.
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeBoundedLiveArmorHitBonusV4 } from '../../compiler/transmutationDag.js';
import { computeAttackFramesV4 } from '../../foundation/breakpoints.js';
import { computeHighLevelPeakFactorV48 } from '../../foundation/v48BalanceSwitches.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveHeroEffectiveSpeedsV44 } from '../../runtime/actionTimingRouterV43.js';
import { resolveCarrierAttackIasPctV43, type SimBattleWorldV4, type SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { customize8BBloodclawAlphaQV44 } from '../secondaryAndKeystone/expertiseAndPriorityPairsV44.js';
import {
  compute8BRoarAttackDebuffRatioV44,
  grantTimedTacticalShieldV44,
  resolveEffectiveHeroLiveArmorV44,
} from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const FERAL_SHAPESHIFT_8B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '8B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (world.hero.secondaryResource >= world.hero.secondaryResourceMax && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '8b_full_ferocity_release_Q' };
    }
    const wantBuff10 = pools.tacticalMilestoneTier >= 10 &&
      (pools.activeBranch === 'R' ? world.hero.shield <= 0 : (world.hero.temp8BWolfClawIasEndFrame ?? 0) <= world.frame);
    if ((world.hero.life / Math.max(1, world.hero.maxLife) < 0.75 || wantBuff10) && isReady('T')) {
      return { forcedSlot: 'T', reason: '8b_predator_pounce_tactical_T' };
    }
    if (isReady('P')) {
      return { forcedSlot: 'P', reason: '8b_zero_mana_feral_claw_P' };
    }
    return null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 {
    const peakMod8B = (world.hero.weaponMainPhys ?? 0) >= 220
      ? computeHighLevelPeakFactorV48(world.build.level, pools.activeBranch === 'R' ? 0.24 : 0.14)
      : 1;
    const uBoost = (1 + pools.effectiveSlotLevels.U * 0.028) * peakMod8B;
    const isBearR = pools.activeBranch === 'R';
    const cyclePct = world.hero.combatEffects?.shapeshiftStanceCyclePct ?? 0;
    const consumeStanceCycle = (): number => {
      const stacks = world.hero.feralStanceMomentum ?? 0;
      if (cyclePct <= 0 || stacks <= 0) return 1;
      world.hero.feralStanceMomentum = 0;
      world.hero.feralStanceTransitionDrEndFrame = world.frame + 50;
      return 1 + stacks * (cyclePct / 100);
    };
    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      if (tier >= 10) {
        if (isBearR) {
          const effArmor = resolveEffectiveHeroLiveArmorV44(world);
          const bearShield = Math.min(Math.round(world.hero.maxLife * 0.15), Math.round(effArmor * 0.16));
          grantTimedTacticalShieldV44(world, bearShield, 63);
        } else {
          world.hero.temp8BWolfClawIasBonusPct = 14;
          world.hero.temp8BWolfClawIasEndFrame = world.frame + 63;
        }
      }
      if (tier >= 15) {
        world.hero.pending8BUninterruptibleFullQ = 1;
      }
      return {
        ...draft,
        baseKind: 'C',
        totalSegments: 1,
        segmentWeight: 1.0,
        routeMultiplier: draft.routeMultiplier * uBoost * consumeStanceCycle(),
      };
    }
    if (slot === 'Q') {
      const stanceCycleMult = consumeStanceCycle();
      const heldFerocity = world.hero.secondaryResource;
      const isFullFerocity = heldFerocity >= world.hero.secondaryResourceMax;
      world.hero.secondaryResource = 0;
      const consumeFullSuperArmor = isFullFerocity && (world.hero.pending8BUninterruptibleFullQ ?? 0) > 0;
      if (consumeFullSuperArmor) {
        world.hero.pending8BUninterruptibleFullQ = 0;
        world.hero.feral8BUninterruptibleRootId = draft.rootId;
      }
      if (isBearR) {
        const bearArmorScale = computeBoundedLiveArmorHitBonusV4(resolveEffectiveHeroLiveArmorV44(world), 0.16, 150) / 180;
        return customize8BBloodclawAlphaQV44(world, pools, {
          ...draft,
          baseKind: 'C',
          totalSegments: 1,
          segmentWeight: 1.0,
          routeMultiplier: draft.routeMultiplier * (1.58 + bearArmorScale) * uBoost * stanceCycleMult * peakMod8B,
          interruptibleFrames: false,
        });
      }
      const clawIas = resolveCarrierAttackIasPctV43(resolveHeroEffectiveSpeedsV44(world), 'C', 'main');
      const totalF = Math.max(6, computeAttackFramesV4(15, clawIas));
      const segInt = Math.max(1, Math.floor((totalF - 3) / 3));
      const windupF = Math.max(1, totalF - segInt * 3 - 3);
      return customize8BBloodclawAlphaQV44(world, pools, {
        ...draft,
        baseKind: 'C',
        totalSegments: 4,
        segmentIntervalFrames: segInt,
        totalActionFrames: totalF,
        windupFrames: windupF,
        segmentWeight: 0.42,
        routeMultiplier: draft.routeMultiplier * uBoost * stanceCycleMult * peakMod8B,
        payMode: 'startup',
        interruptibleFrames: !consumeFullSuperArmor,
        allowMidSequenceRetarget: true,
      });
    }
    return {
      ...draft,
      baseKind: 'C',
      totalSegments: 1,
      segmentWeight: 1.0,
      routeMultiplier: draft.routeMultiplier * uBoost,
      manaCost: slot === 'P' ? 0 : undefined,
    } as CreateActionParamsV4;
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    _events: CombatEventV4[],
  ): void {
    const isPrimaryHit = !action.targetId || action.targetId === target.id;
    if (action.slot === 'T') {
      const debuff = compute8BRoarAttackDebuffRatioV44(pools.effectiveSlotLevels.T);
      for (const e of world.enemies) {
        if (e.life <= 0 || Math.hypot(e.x - target.x, e.y - target.y) > 4.5) continue;
        e.roarAttackDebuffRatio = debuff;
        e.roarAttackDebuffEndFrame = world.frame + 63;
      }
      if (isPrimaryHit && pools.tacticalMilestoneTier >= 5) {
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
        const healEff = Math.max(0, world.hero.healEfficiencyMult ?? 1);
        const heal = Math.round(world.hero.maxLife * 0.04 * healEff);
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + heal);
      }
      return;
    }
    if (action.slot === 'P') {
      if (isPrimaryHit) {
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
        if ((world.hero.combatEffects?.shapeshiftStanceCyclePct ?? 0) > 0) {
          world.hero.feralStanceMomentum = Math.min(3, (world.hero.feralStanceMomentum ?? 0) + 1);
        }
      }
    } else if (action.slot === 'Q') {
      if (isPrimaryHit) {
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + 6 + Math.floor(pools.effectiveSlotLevels.U * 1.2));
      }
      if (pools.activeBranch === 'R' && target) {
        target.sunderedArmor = true;
        if (isPrimaryHit) {
          const physInc = 1 + Math.max(0, world.hero.globalIncByElement?.[0] ?? 0);
          const quakeRaw = (20 + world.build.level * 1.85 + pools.effectiveSlotLevels.Q * 3.2 + computeBoundedLiveArmorHitBonusV4(resolveEffectiveHeroLiveArmorV44(world), 0.14, 120))
            * physInc * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.pqCrossSynergyMult.Q * computeHighLevelPeakFactorV48(world.build.level, 0.22);
          applyConvertedSecondaryDamageV43(world, target, quakeRaw, 'phys', world.hero.sourcePenetration);
        }
      }
      if (isPrimaryHit && pools.awakeningUnlocked && action.currentSegment === action.totalSegments - 1) {
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
        const curCd = world.cooldownEndFrames['8b_predator_pounce'] ?? 0;
        if (curCd > world.frame) {
          world.cooldownEndFrames['8b_predator_pounce'] = Math.max(world.frame, curCd - 25);
        }
      }
    }
  },
};
