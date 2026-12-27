/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Class 7 Ranger Handlers: 7A 穿云箭术 & 7B 裂变投掷
 * - 7A: T ('7a_prey_mark') 6s (150F) -8%..-20% Phys & Elem res mark (NEVER sunders immunity, 50% on Boss <= -10%);
 *   ◆5 +1 Aim; ◆10 death transfer within 6m preserving remaining frames & recalculating 50% Boss factor; ◆15 next 2 Q +8% crit vs marked.
 * - 7B: T ('7b_tether_guide') empowers next 3 throws (+25% speed & +0.6%/lv split/return retention <= 100%);
 *   ◆5 +1 Momentum; ◆10 L next Q +1 chain / R immediate caught-axe bonus + 8 mana refund; ◆15 -20F CD & single-target Q +16% focus.
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeHighLevelPeakFactorV48, getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import {
  apply7APreyMarkToEnemyV44,
  compute7BTetherRetentionBonusV44,
  grantTimedTacticalShieldV44,
  refundHeroManaWithLedgerV44,
} from '../tacticalSlotMilestonesV44.js';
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
    const markActive = Boolean(target?.markedPrey) && (target?.preyMarkEndFrame === undefined || target.preyMarkEndFrame > world.frame);
    if (target && !markActive && isReady('T')) {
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
      const tier = pools.tacticalMilestoneTier;
      if (target) apply7APreyMarkToEnemyV44(target, world.frame, pools.effectiveSlotLevels.T, tier);
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.19), 63);
      }
      if (pools.awakeningUnlocked || tier >= 5) {
        world.hero.secondaryResource = Math.min(3, world.hero.secondaryResource + 1);
      }
      if (tier >= 15) {
        world.hero.pending7AMarkedQCritQuota = 2;
      }
      return 'handled_instant';
    }
    if (slot === 'U') world.hero.secondaryResource = Math.min(3, world.hero.secondaryResource + 1);
    const activeHand = pickRangerActiveHandV43(world);
    const sw7A = getV48BalanceSwitches();
    const highGrad7AL = pools.activeBranch !== 'R' && sw7A.r3HighPeakModeration8B4AFastWaves &&
      world.build.level > 52 && (world.hero.weaponMainPhys ?? 0) >= 195;
    const peakMod7AL = highGrad7AL ? computeHighLevelPeakFactorV48(world.build.level, 0.33) : 1;
    if (slot === 'P') {
      world.hero.secondaryResource = Math.min(3, world.hero.secondaryResource + 1);
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * uBoost * peakMod7AL,
        spawnsProjectile: true,
        projectileConfig: { count: 1, pierce: 2, ...(highGrad7AL ? { pierceFalloffMultV48: 0.45 } : {}), chain: 0, split: 0, returnFlight: false },
      };
    }
    if (slot === 'Q') {
      const aim = world.hero.secondaryResource;
      world.hero.secondaryResource = 0;
      let bonusCrit = 0;
      if ((world.hero.pending7AMarkedQCritQuota ?? 0) > 0) {
        bonusCrit = 0.08;
        world.hero.pending7AMarkedQCritQuota = Math.max(0, world.hero.pending7AMarkedQCritQuota! - 1);
      }
      const critPatch = bonusCrit > 0 ? { bonusCritChanceOnMarkedTarget: bonusCrit } : {};
      if (pools.activeBranch === 'R') {
        return {
          ...draft,
          ...critPatch,
          activeHand,
          routeMultiplier: draft.routeMultiplier * (1.35 + aim * 0.25) * uBoost,
          spawnsProjectile: true,
          projectileConfig: { count: 1, pierce: 3, chain: 0, split: 0, returnFlight: false },
        };
      }
      const highGradWave7AL = highGrad7AL && world.enemies.filter((e) => e.life > 0).length >= 2;
      return {
        ...draft,
        ...critPatch,
        activeHand,
        routeMultiplier: draft.routeMultiplier * (1 + aim * 0.14) * uBoost * peakMod7AL,
        spawnsProjectile: true,
        projectileConfig: {
          count: 5,
          pierce: 1,
          ...(highGradWave7AL ? { pierceFalloffMultV48: 0.38 } : {}),
          ...(sw7A.r3SkyPiercer7ALExtraSameTarget55Pct ? { scatterExtraHitScaleV48: 0.32 } : {}),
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
    if ((world.hero.pending7BTetherActionsQuota ?? 0) === 0 && isReady('T')) {
      return { forcedSlot: 'T', reason: '7b_tether_guide_T' };
    }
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
  ): CreateActionParamsV4 | 'handled_instant' {
    const isReturnR = pools.activeBranch === 'R';
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.028;
    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      world.hero.pending7BTetherActionsQuota = 3;
      world.hero.pending7BTetherRetentionBonus = compute7BTetherRetentionBonusV44(pools.effectiveSlotLevels.T);
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.24), 80);
      }
      if (tier >= 5) {
        world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
      }
      if (tier >= 10) {
        if (isReturnR) {
          world.hero.pending7BCaughtAxeBonus = (world.hero.pending7BCaughtAxeBonus ?? 0) + 1;
          world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
          refundHeroManaWithLedgerV44(world, 8, '7b_tether_guide');
        } else {
          world.hero.pending7BLeftQExtraChain = 1;
        }
      }
      if (tier >= 15) {
        world.hero.pending7BSingleFocusQQuota = 1;
      }
      return 'handled_instant';
    }
    let caughtAxesBonus = 0;
    if (isReturnR) {
      if ((world.hero.pending7BCaughtAxeBonus ?? 0) > 0 && (slot === 'P' || slot === 'Q')) {
        caughtAxesBonus += world.hero.pending7BCaughtAxeBonus!;
        world.hero.pending7BCaughtAxeBonus = 0;
      }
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
    const consumeTetherPatch = () => {
      if ((world.hero.pending7BTetherActionsQuota ?? 0) <= 0) return {};
      const bonus = world.hero.pending7BTetherRetentionBonus ?? 0;
      world.hero.pending7BTetherActionsQuota = Math.max(0, world.hero.pending7BTetherActionsQuota! - 1);
      if (world.hero.pending7BTetherActionsQuota === 0) world.hero.pending7BTetherRetentionBonus = 0;
      return { speedBonusPct: 25, splitReturnRetentionBonus: bonus };
    };
    const highGradWave7B = getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves && world.build.level > 52 &&
      (world.hero.weaponMainPhys ?? 0) >= 140 && world.enemies.filter((e) => e.life > 0).length >= 2;
    const waveMod7B = highGradWave7B ? computeHighLevelPeakFactorV48(world.build.level, isReturnR ? 0.50 : 0.28) : 1;
    if (slot === 'P') {
      world.hero.secondaryResource = Math.min(4, world.hero.secondaryResource + 1);
      const tether = consumeTetherPatch();
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * uBoost * catchMult * waveMod7B,
        spawnsProjectile: true,
        projectileConfig: isReturnR
          ? { count: 1, pierce: 0, chain: 0, split: 0, returnFlight: true, isThrowingAxe: true, ...tether }
          : { count: 1, pierce: 1, ...(highGradWave7B ? { pierceFalloffMultV48: 0.50 } : {}), chain: 2, split: 2, returnFlight: false, ...tether },
      };
    }
    if (slot === 'Q') {
      const mom = world.hero.secondaryResource;
      world.hero.secondaryResource = pools.awakeningUnlocked ? 1 : 0;
      const tether = consumeTetherPatch();
      const extraChain = !isReturnR && (world.hero.pending7BLeftQExtraChain ?? 0) > 0 ? 1 : 0;
      world.hero.pending7BLeftQExtraChain = 0;
      if (getV48BalanceSwitches().r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.09), 50);
      }
      let singleFocusMult = 1;
      if ((world.hero.pending7BSingleFocusQQuota ?? 0) > 0) {
        world.hero.pending7BSingleFocusQQuota = 0;
        if (world.enemies.filter((e) => e.life > 0).length === 1) singleFocusMult = 1.16;
      }
      return {
        ...draft,
        activeHand,
        routeMultiplier: draft.routeMultiplier * (1 + mom * 0.2) * uBoost * catchMult * singleFocusMult * waveMod7B,
        spawnsProjectile: true,
        projectileConfig: isReturnR
          ? { count: 2, pierce: 0, chain: 0, split: 0, returnFlight: true, isThrowingAxe: true, allowScatterFocusExtraHit: true, ...tether }
          : { count: 1, pierce: 1, ...(highGradWave7B ? { pierceFalloffMultV48: 0.50 } : {}), chain: 3 + extraChain, allowBoundedExtraChain: extraChain > 0, split: 3, returnFlight: false, ...tether },
      };
    }
    return { ...draft, activeHand, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};
