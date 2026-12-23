/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Class 4 Bloodsworn Handlers: 4A 双刃狂舞 & 4B 沸血狂战
 * - 4A: Alternates main/off hand W strictly isolated; T blade parry merges non-destructively with gear parry (<= 50%),
 *   converts effLv > 16 overflow into +1.2%/lv counter damage (<= +24%), and unlocks ◆5 (+2 Rage/+20F), ◆10 (1x +20F extend), ◆15 (FHR immune & -1 Q Rage).
 * - 4B: Real non-lethal life payment + bleed rend; T restores 4%..14% missing life, ◆5 +45F bleed extend, ◆10 15% DR, ◆15 <35% +18% execute & 50% Q life refund.
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeAttackFramesV4 } from '../../foundation/breakpoints.js';
import { consumeAilmentRemainingBaseV4 } from '../../math/ailments.js';
import { commitActiveResourceSpendV4, createNonPaymentResourceRecordV4 } from '../../math/resourceLedger.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveHeroEffectiveSpeedsV44 } from '../../runtime/actionTimingRouterV43.js';
import { resolveCarrierAttackIasPctV43, type SimBattleWorldV4, type SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  compute4AParryChanceV44,
  compute4BMissingLifeHealRatioV44,
} from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export function computeMerged4AParryChanceV43(world: SimBattleWorldV4, effT: number): number {
  const gearParry = world.hero.gearParryChance ?? 0;
  const skillParry = compute4AParryChanceV44(effT);
  const merged = Math.min(0.50, Math.max(gearParry, skillParry) + gearParry * 0.5);
  return Math.min(0.50, Math.max(world.hero.weaponParryChance, merged));
}

export const TWIN_BLADE_FURY_4A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '4A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const targetParry = computeMerged4AParryChanceV43(world, pools.effectiveSlotLevels.T);
    const lowHpRefresh = world.hero.life < world.hero.maxLife * 0.65 && (world.hero.parry4AWindowEndFrame ?? 0) <= world.frame;
    if ((world.hero.weaponParryChance + 1e-6 < targetParry || lowHpRefresh) && isReady('T')) {
      return { forcedSlot: 'T', reason: '4a_enable_blade_parry_T' };
    }
    const qRageNeed = (world.hero.whirlwind4ARageDiscountEndFrame ?? 0) > world.frame ? 3 : 4;
    if (world.hero.secondaryResource >= qRageNeed && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '4a_whirlwind_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '4a_twin_clash_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      world.hero.weaponParryChance = computeMerged4AParryChanceV43(world, pools.effectiveSlotLevels.T);
      world.hero.parry4AWindowEndFrame = world.frame + (tier >= 5 ? 50 : 30);
      world.hero.parry4AExtendedOnce = false;
      world.hero.parry4ACanExtendOnce = tier >= 10;
      world.hero.parry4AHardControlImmune = tier >= 15;
      if (tier >= 5) {
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 2);
      }
      if (tier >= 15) {
        world.hero.whirlwind4ARageDiscountEndFrame = world.frame + 50;
      }
      return 'handled_instant';
    }
    const currentHand = world.hero.dualWieldWeapons ? world.hero.activeHandToggle : 'main';
    world.hero.activeHandToggle = world.hero.dualWieldWeapons ? (currentHand === 'main' ? 'off' : 'main') : 'main';

    if (slot === 'Q') {
      const qCost = (world.hero.whirlwind4ARageDiscountEndFrame ?? 0) > world.frame ? 3 : 4;
      world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - qCost);
      const isProcR = pools.activeBranch === 'R';
      const segs = isProcR ? 4 : 2;
      const handIas = resolveCarrierAttackIasPctV43(resolveHeroEffectiveSpeedsV44(world), 'W', currentHand);
      const totalF = Math.max(segs + 1, computeAttackFramesV4(isProcR ? 14 : 10, handIas));
      const segInt = Math.max(1, Math.floor((totalF - 2) / Math.max(1, segs - 1)));
      const windupF = Math.max(1, totalF - segInt * (segs - 1) - 1);
      return {
        ...draft,
        baseKind: 'W',
        activeHand: currentHand,
        totalSegments: segs,
        segmentIntervalFrames: Math.min(3, segInt),
        totalActionFrames: totalF,
        windupFrames: windupF,
        segmentWeight: isProcR ? 0.34 : 0.68,
        routeMultiplier: (pools.activeBranch === 'L' ? draft.routeMultiplier * 1.28 : draft.routeMultiplier) * uBoost,
      };
    }
    return {
      ...draft,
      baseKind: 'W',
      activeHand: currentHand,
      routeMultiplier: (pools.activeBranch === 'L' ? draft.routeMultiplier * 1.20 : draft.routeMultiplier) * uBoost,
    };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
  ): void {
    const isPrimaryHit = !action.targetId || action.targetId === target.id;
    if (!isPrimaryHit) return;
    if (action.slot === 'P') {
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 2);
    } else if (action.slot === 'Q' && pools.awakeningUnlocked && action.currentSegment === 0) {
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
    }
  },
};

export const BOILING_BLOOD_4B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '4B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const target = world.enemies.find((e) => e.life > 0);
    const hasBleed = Boolean(target?.ailments.some((a) => a.element === 'phys'));
    const lifeRatio = world.hero.life / Math.max(1, world.hero.maxLife);
    const targetExecute = Boolean(target && pools.tacticalMilestoneTier >= 15 && target.life / Math.max(1, target.maxLife) < 0.35);
    if ((lifeRatio < 0.80 || targetExecute || (hasBleed && (world.hero.crimson4BDrEndFrame ?? 0) <= world.frame && pools.tacticalMilestoneTier >= 5)) && isReady('T')) {
      return { forcedSlot: 'T', reason: '4b_crimson_finisher_T' };
    }
    const safeFloor = pools.activeBranch === 'R' ? 0.28 : 0.42;
    if (hasBleed && lifeRatio > safeFloor && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '4b_reckless_life_pay_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '4b_blood_recovery_strike_P' } : null;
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
      if (tier >= 10) world.hero.crimson4BDrEndFrame = world.frame + 63;
      if (tier >= 15) world.hero.pending4BQLifeRefundRatio = 0.5;
      return {
        ...draft,
        baseKind: 'W',
        routeMultiplier: draft.routeMultiplier * uBoost,
        ...(tier >= 15 ? { executeUnder35Mult: 1.18 } : {}),
      };
    }
    if (slot === 'Q') {
      const lifeCost = Math.max(10, Math.floor(world.hero.life * 0.08));
      const spendLife = commitActiveResourceSpendV4({
        frame: world.frame, eventSeq: world.nextEventSeq++, resource: 'life', sourceId: '4b_reckless_rend',
        currentPool: world.hero.life, usableMaxPool: world.hero.maxLife,
        requiredToHold: lifeCost + 1, costAfterReduction: lifeCost, cannotPayToDeath: true,
      });
      if (spendLife.affordable) {
        world.hero.life = spendLife.nextPool;
        if (spendLife.ledgerRecord) world.resourceLedger.push(spendLife.ledgerRecord);
        const refundRatio = world.hero.pending4BQLifeRefundRatio ?? 0;
        if (refundRatio > 0) {
          world.hero.pending4BQLifeRefundRatio = 0;
          const refundAmt = Math.min(world.hero.maxLife - world.hero.life, Math.round(spendLife.actualPaid * refundRatio));
          if (refundAmt > 0) {
            const beforeLife = world.hero.life;
            world.hero.life += refundAmt;
            world.resourceLedger.push(createNonPaymentResourceRecordV4({
              frame: world.frame, eventSeq: world.nextEventSeq++, resource: 'life',
              sourceId: '4b_crimson_finisher', kind: 'refund', before: beforeLife, after: world.hero.life,
            }));
          }
        }
        if (pools.activeBranch === 'R' && world.hero.life / world.hero.maxLife < 0.45) {
          world.hero.shield = Math.min(world.hero.maxLife * 0.35, world.hero.shield + spendLife.actualPaid * (1.4 + pools.effectiveSlotLevels.U * 0.05));
        }
        const paidBonus = 1 + Math.min(0.65, spendLife.actualPaid / 120);
        return {
          ...draft,
          baseKind: 'W',
          tags: [...draft.tags, 'life_paid_ok'],
          committedStartupPaid: draft.committedStartupPaid + spendLife.actualPaid,
          routeMultiplier: draft.routeMultiplier * paidBonus * uBoost,
        };
      }
      return { ...draft, baseKind: 'W', routeMultiplier: draft.routeMultiplier * 0.7 * uBoost };
    }
    return { ...draft, baseKind: 'W', routeMultiplier: draft.routeMultiplier * uBoost };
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
      if (isPrimaryHit) {
        const ratio = compute4BMissingLifeHealRatioV44(pools.effectiveSlotLevels.T);
        const healEff = Math.max(0, world.hero.healEfficiencyMult ?? 1);
        const missingHeal = Math.round(Math.max(0, world.hero.maxLife - world.hero.life) * ratio * healEff);
        if (missingHeal > 0) world.hero.life = Math.min(world.hero.maxLife, world.hero.life + missingHeal);
      }
      if (pools.tacticalMilestoneTier >= 5) {
        target.ailments = target.ailments.map((ail) =>
          ail.element === 'phys' ? { ...ail, remainingFrames: Math.min(125, ail.remainingFrames + 45) } : ail,
        );
      }
      return;
    }
    if (action.slot === 'P') {
      if (isPrimaryHit) {
        const heal = Math.round((pools.activeBranch === 'L' ? 22 : 14) * (1 + pools.effectiveSlotLevels.U * 0.03));
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + heal);
      }
      const wepPhysFlat = (world.hero.weaponMainPhys + (world.hero.weaponMainLocalFlat?.[0] ?? 0)) * (1 + (world.hero.weaponMainLocalEd ?? 0)) * 0.18;
      target.ailments.push({
        instanceId: `bleed_${world.frame}_${world.nextEventSeq++}`,
        element: 'phys',
        unamplifiedBasePerSec: (22 + 2.0 * world.build.level + pools.effectiveSlotLevels.P * 2.0 + wepPhysFlat)
          * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.pqCrossSynergyMult.P,
        remainingFrames: 125,
        dotMultiplier: 1.25,
      });
    } else if (action.slot === 'Q' && action.tags.includes('life_paid_ok')) {
      const eff = pools.awakeningUnlocked ? 0.95 : 0.75;
      const detMult = pools.pqCrossSynergyMult.Q * evaluateWorldSecondaryPassivesV43(world).resonanceDetonateMult;
      const nextAils = [];
      for (const ail of target.ailments) {
        if (ail.element === 'phys') {
          const rend = consumeAilmentRemainingBaseV4(ail, { consumeFractionEta: 0.6, extractionEfficiency: eff, consumerIncSum: 0.35 + pools.effectiveSlotLevels.U * 0.03 });
          applySecondaryDamageV4(world, target, rend.directConsumptionDamage * detMult, 'phys', world.hero.sourcePenetration);
          if (rend.nextInstance) nextAils.push(rend.nextInstance);
        } else {
          nextAils.push(ail);
        }
      }
      target.ailments = nextAils;
    }
  },
};
