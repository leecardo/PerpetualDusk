/**
 * PerpetualDusk V4 · 1B 冰火塑能 (Ice-Fire Evocation)
 * - Branch L: Bipolar cross-element alternation (cold <-> fire) refunds mana & triggers Thermal Shock
 * - Branch R: Mono-element polarization (+38% concentrated fire/ignite or cold/shatter, zero bipolar refund)
 * - 30-pt Awakening: Thermal Prism bonus against elite/control-protected bosses
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { createNonPaymentResourceRecordV4 } from '../../math/resourceLedger.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const ICE_FIRE_EVOCATION_1B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '1B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (pools.activeBranch === 'L') {
      // Alternate real cold (P) and fire (Q) casts
      if (world.hero.lastCastElement !== 'cold' && isReady('P')) {
        return { forcedSlot: 'P', reason: '1b_bipolar_cold_phase_P' };
      }
      if (isReady('Q')) {
        return { forcedSlot: 'Q', reason: '1b_bipolar_fire_phase_Q' };
      }
    } else {
      if (isReady('Q')) return { forcedSlot: 'Q', reason: '1b_polarized_evocation_Q' };
    }
    if (isReady('P')) return { forcedSlot: 'P', reason: '1b_seed_cast_P' };
    return null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 {
    const isPolarizedR = pools.activeBranch === 'R';
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (isPolarizedR) {
      // Polarized R supports mono-cold shatter (when P/T cold invested > Q fire) or mono-fire ignite
      const preferCold = world.build.primaryPoints.P > world.build.primaryPoints.Q + 2;
      const elem = preferCold ? 'cold' : 'fire';
      return {
        ...draft,
        nativeElement: elem,
        routeMultiplier: draft.routeMultiplier * 1.38 * uBoost,
      };
    }
    const castElem = slot === 'P' ? 'cold' : 'fire';
    const alternated = world.hero.lastCastElement !== null && world.hero.lastCastElement !== castElem;
    world.hero.lastCastElement = castElem;

    if (pools.activeBranch === 'L' && alternated && draft.committedStartupPaid > 0) {
      const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
      const refundRate = Math.min(0.40, 0.25 + pools.effectiveSlotLevels.U * 0.01);
      const refund = Math.min(usableMax - world.hero.mana, draft.committedStartupPaid * refundRate);
      if (refund > 0) {
        const before = world.hero.mana;
        world.hero.mana += refund;
        world.resourceLedger.push(createNonPaymentResourceRecordV4({
          frame: world.frame, eventSeq: world.nextEventSeq++, resource: 'mana',
          sourceId: '1b_bipolar_reflux', kind: 'refund', before, after: world.hero.mana,
        }));
      }
    }
    return { ...draft, nativeElement: castElem, routeMultiplier: draft.routeMultiplier * uBoost };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    const prismScale = ((pools.awakeningUnlocked && target.isEliteOrBoss) ? 1.30 : 1.0) * pools.slotCrossSynergyMultipliers.Q;
    const fireSpellFlat = (world.hero.spellAddedFlat?.[1] ?? 0) * 0.45;
    const coldSpellFlat = (world.hero.spellAddedFlat?.[2] ?? 0) * 0.45;
    if (pools.activeBranch === 'R' && action.slot === 'Q') {
      const isCold = action.nativeElement === 'cold';
      if (isCold) {
        const shatterDmg = (28 + 2.2 * world.build.level + pools.effectiveSlotLevels.Q * 2.4 + coldSpellFlat) * prismScale * uBoost;
        applyConvertedSecondaryDamageV43(world, target, shatterDmg, 'cold', world.hero.sourcePenetration);
      } else {
        target.ailments.push({
          instanceId: `ignite_${world.frame}_${world.nextEventSeq++}`,
          element: 'fire',
          unamplifiedBasePerSec: (22 + 1.8 * world.build.level + pools.effectiveSlotLevels.Q * 1.6 + fireSpellFlat) * prismScale * uBoost,
          remainingFrames: 100,
          dotMultiplier: 1.35,
        });
      }
    } else if (pools.activeBranch === 'L' && action.slot === 'Q') {
      const thermalShock = (26 + 2.0 * world.build.level + pools.effectiveSlotLevels.Q * 1.8 + fireSpellFlat) * prismScale * uBoost;
      applyConvertedSecondaryDamageV43(world, target, thermalShock, 'fire', world.hero.sourcePenetration);
      events.push({
        frame: world.frame, eventSeq: world.nextEventSeq++, rootId: action.rootId,
        parentEventId: null, kind: 'hit_resolved', actorId: 'hero', targetId: target.id, detail: '1b_thermal_shock',
      });
    }
  },
};
