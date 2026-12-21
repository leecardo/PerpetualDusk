/**
 * PerpetualDusk V4 · Class 7 Ranger Handlers: 7A 穿云箭术 & 7B 裂变投掷
 * - 7A: Aim stacks (0..3, retained on move/retarget); L 5-arrow volley sharing rootCollisions<=64
 *   + marked-boss scatter-focus extra hits vs R concentrated Hawkeye snipe; dual-wield hand crossbows alternate main/off hand
 * - 7B: Momentum (0..4); L Arc Fission (chain 3, split 2) vs R Returning Edge; dual-wield throwing weapons alternate main/off hand
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

function pickRangerActiveHandV43(world: SimBattleWorldV4): 'main' | 'off' {
  const isDual = world.hero.dualWieldWeapons ?? (world.equipmentLoadout?.offHand?.slotKind === 'weapon');
  if (!isDual) {
    world.hero.activeHandToggle = 'main';
    return 'main';
  }
  const current = world.hero.activeHandToggle;
  world.hero.activeHandToggle = current === 'main' ? 'off' : 'main';
  return current;
}

export const SKY_PIERCER_7A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '7A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const target = world.enemies.find((e) => e.life > 0);
    if (target && !target.markedPrey && isReady('T')) {
      return { forcedSlot: 'T', reason: '7a_apply_prey_mark_T' };
    }
    const aimNeeded = pools.activeBranch === 'R' ? 3 : 2;
    if (world.hero.secondaryResource >= aimNeeded && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '7a_skyfeather_release_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '7a_piercing_shot_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const target = world.enemies.find((e) => e.life > 0);
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.028;
    if (slot === 'T') {
      if (target) target.markedPrey = true;
      if (pools.awakeningUnlocked || pools.effectiveSlotLevels.T >= 5) {
        world.hero.secondaryResource = Math.min(3, world.hero.secondaryResource + 1);
      }
      return 'handled_instant';
    }
    if (slot === 'U') world.hero.secondaryResource = Math.min(3, world.hero.secondaryResource + 1);
    const activeHand = pickRangerActiveHandV43(world);
    if (slot === 'P') {
      world.hero.secondaryResource = Math.min(3, world.hero.secondaryResource + 1);
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * uBoost,
        spawnsProjectile: true,
        projectileConfig: { count: 1, pierce: 2, chain: 0, split: 0, returnFlight: false },
      };
    }
    if (slot === 'Q') {
      const aim = world.hero.secondaryResource;
      world.hero.secondaryResource = 0;
      if (pools.activeBranch === 'R') {
        return {
          ...draft,
          activeHand,
          routeMultiplier: draft.routeMultiplier * (1.35 + aim * 0.25) * uBoost,
          spawnsProjectile: true,
          projectileConfig: { count: 1, pierce: 3, chain: 0, split: 0, returnFlight: false },
        };
      }
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * uBoost,
        spawnsProjectile: true,
        projectileConfig: {
          count: 5,
          pierce: 1,
          chain: 0,
          split: 0,
          returnFlight: false,
          allowScatterFocusExtraHit: Boolean(target?.markedPrey || pools.awakeningUnlocked),
        },
      };
    }
    return { ...draft, activeHand, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};

export const FISSION_THROWING_7B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '7B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    _pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (world.hero.secondaryResource >= 3 && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '7b_fission_hurl_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '7b_rapid_throw_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 {
    const isReturnR = pools.activeBranch === 'R';
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.028;
    let caughtAxesBonus = 0;
    if (isReturnR) {
      for (const tr of Object.values(world.projectileBatches)) {
        if (tr.caughtReturningAxes > 0) {
          caughtAxesBonus += tr.caughtReturningAxes;
          tr.caughtReturningAxes = 0;
        }
      }
      if (caughtAxesBonus > 0) {
        world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + Math.min(2, caughtAxesBonus));
      }
    }
    const catchMult = 1 + Math.min(0.45, caughtAxesBonus * 0.15);
    if (slot === 'U') world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
    const activeHand = pickRangerActiveHandV43(world);
    if (slot === 'P') {
      world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * uBoost * catchMult,
        spawnsProjectile: true,
        projectileConfig: isReturnR
          ? { count: 1, pierce: 0, chain: 0, split: 0, returnFlight: true, isThrowingAxe: true }
          : { count: 1, pierce: 1, chain: 2, split: 2, returnFlight: false },
      };
    }
    if (slot === 'Q') {
      const mom = world.hero.secondaryResource;
      world.hero.secondaryResource = pools.awakeningUnlocked ? 1 : 0;
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * (1 + mom * 0.2) * uBoost * catchMult,
        spawnsProjectile: true,
        projectileConfig: isReturnR
          ? { count: 2, pierce: 0, chain: 0, split: 0, returnFlight: true, isThrowingAxe: true, allowScatterFocusExtraHit: true }
          : { count: 1, pierce: 1, chain: 3, split: 3, returnFlight: false },
      };
    }
    return { ...draft, activeHand, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};
