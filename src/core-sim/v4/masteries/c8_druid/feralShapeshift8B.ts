/**
 * PerpetualDusk V4 · Vertical Prototype 2: 8B 野性变形·猎血狼人 (Feral Shapeshift)
 * - Permanent beast form using isolated Claw base 'C' (zero 'U' upkeep cost, zero weapon 'W' leakage)
 * - Zero-mana P ('8b_feral_claw') builds +1 Ferocity strictly on effective hit (max 4)
 * - Branch L ('8b_L_bloodhunt_wolf'): Q ('8b_rabid_flurry') consumes Ferocity & pays startup mana for
 *   4 genuine sequential segments (interruptible, non-backfilling if interrupted or target dies)
 * - Branch R ('8b_R_earthshaker_bear'): Heavy single-hit armor-assisted slam
 * - 30-pt Awakening: Completing 4th flurry hit refunds 1 Ferocity & trims T cooldown by 25F
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeBoundedLiveArmorHitBonusV4 } from '../../compiler/transmutationDag.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const FERAL_SHAPESHIFT_8B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '8B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    _pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (world.hero.secondaryResource >= world.hero.secondaryResourceMax && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '8b_full_ferocity_release_Q' };
    }
    if (world.hero.life / Math.max(1, world.hero.maxLife) < 0.75 && isReady('T')) {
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
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.028;
    if (slot === 'Q') {
      world.hero.secondaryResource = 0;
      const isBearR = pools.activeBranch === 'R';
      if (isBearR) {
        const bearArmorScale = computeBoundedLiveArmorHitBonusV4(world.hero.liveArmor, 0.16, 150) / 180;
        return {
          ...draft,
          baseKind: 'C',
          totalSegments: 1,
          segmentWeight: 1.0,
          routeMultiplier: draft.routeMultiplier * (1.58 + bearArmorScale) * uBoost,
          interruptibleFrames: false,
        };
      }
      return {
        ...draft,
        baseKind: 'C',
        totalSegments: 4,
        segmentIntervalFrames: 3,
        totalActionFrames: 15,
        windupFrames: 3,
        segmentWeight: 0.42,
        routeMultiplier: draft.routeMultiplier * uBoost,
        payMode: 'startup',
        interruptibleFrames: true,
        allowMidSequenceRetarget: true,
      };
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
    if (action.slot === 'P') {
      if (isPrimaryHit) {
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
      }
    } else if (action.slot === 'Q') {
      if (isPrimaryHit) {
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + 6 + Math.floor(pools.effectiveSlotLevels.U * 1.2));
      }
      if (pools.activeBranch === 'R' && target) {
        target.sunderedArmor = true;
        if (isPrimaryHit) {
          const physInc = 1 + Math.max(0, world.hero.globalIncByElement?.[0] ?? 0);
          const quakeRaw = (20 + world.build.level * 1.85 + pools.effectiveSlotLevels.Q * 3.2 + computeBoundedLiveArmorHitBonusV4(world.hero.liveArmor, 0.14, 120))
            * physInc * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.pqCrossSynergyMult.Q;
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
