/**
 * PerpetualDusk V4 · Class 4 Bloodsworn Handlers: 4A 双刃狂舞 & 4B 沸血狂战
 * - 4A: Alternates main/off hand W strictly isolated; T blade parry merges non-destructively with gear parry (<= 50%)
 * - 4B: Real non-lethal life payment (cannotPayToDeath) + bleed application & lossy bleed rend
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { consumeAilmentRemainingBaseV4 } from '../../math/ailments.js';
import { commitActiveResourceSpendV4 } from '../../math/resourceLedger.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export function computeMerged4AParryChanceV43(world: SimBattleWorldV4, effT: number): number {
  const gearParry = world.hero.gearParryChance ?? 0;
  const merged = Math.min(0.50, Math.max(gearParry, 0.25 + effT * 0.015) + gearParry * 0.5);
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
    if (world.hero.weaponParryChance + 1e-6 < targetParry && isReady('T')) {
      return { forcedSlot: 'T', reason: '4a_enable_blade_parry_T' };
    }
    if (world.hero.secondaryResource >= 4 && isReady('Q')) {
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
      world.hero.weaponParryChance = computeMerged4AParryChanceV43(world, pools.effectiveSlotLevels.T);
      return 'handled_instant';
    }
    const currentHand = world.hero.activeHandToggle;
    world.hero.activeHandToggle = currentHand === 'main' ? 'off' : 'main';

    if (slot === 'Q') {
      world.hero.secondaryResource = Math.max(0, world.hero.secondaryResource - 4);
      const isProcR = pools.activeBranch === 'R';
      return {
        ...draft,
        baseKind: 'W',
        activeHand: currentHand,
        totalSegments: isProcR ? 4 : 2,
        segmentIntervalFrames: 3,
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
    if (action.slot === 'P') {
      if (isPrimaryHit) {
        const heal = Math.round((pools.activeBranch === 'L' ? 22 : 14) * (1 + pools.effectiveSlotLevels.U * 0.03));
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + heal);
      }
      const wepPhysFlat = world.hero.weaponMainPhys * (1 + (world.hero.weaponMainLocalEd ?? 0)) * 0.18;
      target.ailments.push({
        instanceId: `bleed_${world.frame}_${world.nextEventSeq++}`,
        element: 'phys',
        unamplifiedBasePerSec: (22 + 2.0 * world.build.level + pools.effectiveSlotLevels.P * 2.0 + wepPhysFlat) * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.slotCrossSynergyMultipliers.P,
        remainingFrames: 125,
        dotMultiplier: 1.25,
      });
    } else if (action.slot === 'Q' && action.tags.includes('life_paid_ok')) {
      const eff = pools.awakeningUnlocked ? 0.95 : 0.75;
      const nextAils = [];
      for (const ail of target.ailments) {
        if (ail.element === 'phys') {
          const rend = consumeAilmentRemainingBaseV4(ail, { consumeFractionEta: 0.6, extractionEfficiency: eff, consumerIncSum: 0.35 + pools.effectiveSlotLevels.U * 0.03 });
          const rendMult = pools.slotCrossSynergyMultipliers.Q * (1 + evaluateWorldSecondaryPassivesV43(world).resonanceDetail.ailmentConsumeInc);
          applySecondaryDamageV4(world, target, rend.directConsumptionDamage * rendMult, 'phys', world.hero.sourcePenetration);
          if (rend.nextInstance) nextAils.push(rend.nextInstance);
        } else {
          nextAils.push(ail);
        }
      }
      target.ailments = nextAils;
    }
  },
};
