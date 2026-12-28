/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · 1B 冰火塑能 (Ice-Fire Evocation)
 * - Branch L: Bipolar cross-element alternation (cold <-> fire) refunds mana & triggers Thermal Shock
 * - Branch R: Mono-element polarization (+38% concentrated fire/ignite or cold/shatter, zero bipolar refund)
 * - T ('1b_phase_shift'): Flips polarity & grants next 1 opposite-element spell `+0.45% * effLv` penetration (cap +14%);
 *   ◆5: 0 mana cost + 8% usableMaxMana refund; ◆10: next 1 Q Thermal Shock / Shatter / Ignite sub-segment +45%;
 *   ◆15: -25F CD + 2s (50F) +8% Fire & Cold resistance (subject to maxResCaps)
 * - 30-pt Awakening: Thermal Prism bonus against elite/control-protected bosses
 */

import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4, type PrimarySlotIdV4, type Vec6 } from '../../contracts/index.js';
import { computeHighLevelPeakFactorV48, getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import { createNonPaymentResourceRecordV4 } from '../../math/resourceLedger.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import {
  compute1BPhasePenetrationPctV44,
  refundHeroManaWithLedgerV44,
} from '../tacticalSlotMilestonesV44.js';

function resolve1BMonoElement(world: SimBattleWorldV4): ElementV4 {
  return world.build.primaryPoints.P > world.build.primaryPoints.Q + 2 ? 'cold' : 'fire';
}

function addSingleElemPenV44(basePen: Vec6 | undefined, bonusPen: number | undefined, elem: ElementV4 | undefined): Vec6 | undefined {
  if (!bonusPen || bonusPen <= 0 || !elem) return basePen;
  const idx = ELEMENT_INDEX_V4[elem];
  const p = basePen ?? [0, 0, 0, 0, 0, 0];
  return [
    p[0] + (idx === 0 ? bonusPen : 0),
    p[1] + (idx === 1 ? bonusPen : 0),
    p[2] + (idx === 2 ? bonusPen : 0),
    p[3] + (idx === 3 ? bonusPen : 0),
    p[4] + (idx === 4 ? bonusPen : 0),
    p[5] + (idx === 5 ? bonusPen : 0),
  ];
}

export const ICE_FIRE_EVOCATION_1B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '1B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (pools.activeBranch === 'L') {
      if (world.hero.lastCastElement === 'fire' && isReady('T')) {
        return { forcedSlot: 'T', reason: '1b_phase_shift_T' };
      }
      if (world.hero.lastCastElement !== 'cold' && isReady('P')) {
        return { forcedSlot: 'P', reason: '1b_bipolar_cold_phase_P' };
      }
      if (isReady('Q')) {
        return { forcedSlot: 'Q', reason: '1b_bipolar_fire_phase_Q' };
      }
    } else {
      if ((world.hero.pending1BPhasePenetration ?? 0) <= 0 && isReady('T')) {
        return { forcedSlot: 'T', reason: '1b_phase_shift_T' };
      }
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
  ): CreateActionParamsV4 | 'handled_instant' {
    const isPolarizedR = pools.activeBranch === 'R';
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;

    if (slot === 'T') {
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      if (isPolarizedR) {
        const monoElem = resolve1BMonoElement(world);
        world.hero.lastCastElement = monoElem === 'fire' ? 'cold' : 'fire';
        world.hero.pending1BPhaseTargetElem = monoElem;
      } else if (world.hero.lastCastElement === 'cold') {
        world.hero.lastCastElement = 'fire';
        world.hero.pending1BPhaseTargetElem = 'cold';
      } else {
        world.hero.lastCastElement = 'cold';
        world.hero.pending1BPhaseTargetElem = 'fire';
      }
      world.hero.pending1BPhasePenetration = compute1BPhasePenetrationPctV44(effT);

      if (pools.tacticalMilestoneTier >= 5) {
        const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
        refundHeroManaWithLedgerV44(world, usableMax * 0.08, '1b_phase_shift_refund');
      }
      if (pools.tacticalMilestoneTier >= 10) {
        world.hero.pending1BSubSegmentBoost = 0.45;
      }
      if (pools.tacticalMilestoneTier >= 15) {
        world.hero.temp1BFireColdResEndFrame = world.frame + 50;
      }
      return 'handled_instant';
    }

    const castElem: ElementV4 = isPolarizedR ? resolve1BMonoElement(world) : (slot === 'P' ? 'cold' : 'fire');
    const alternated = world.hero.lastCastElement !== null && world.hero.lastCastElement !== castElem;
    world.hero.lastCastElement = castElem;

    let bonusPen: number | undefined;
    if (
      (slot === 'P' || slot === 'Q') &&
      (world.hero.pending1BPhasePenetration ?? 0) > 0 &&
      world.hero.pending1BPhaseTargetElem === castElem
    ) {
      bonusPen = world.hero.pending1BPhasePenetration;
      world.hero.pending1BPhasePenetration = 0;
      world.hero.pending1BPhaseTargetElem = undefined;
    }

    let subSegmentBoostMult: number | undefined;
    if (slot === 'Q' && (world.hero.pending1BSubSegmentBoost ?? 0) > 0) {
      subSegmentBoostMult = 1 + world.hero.pending1BSubSegmentBoost!;
      world.hero.pending1BSubSegmentBoost = 0;
    }

    if (pools.activeBranch === 'L' && alternated && draft.committedStartupPaid > 0) {
      const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
      const refundRate = Math.min(0.40, 0.25 + pools.effectiveSlotLevels.U * 0.01);
      const refund = Math.min(usableMax - world.hero.mana, draft.committedStartupPaid * refundRate);
      if (refund > 0) {
        const before = world.hero.mana;
        world.hero.mana += refund;
        world.totalManaSupplied += refund;
        world.resourceLedger.push(createNonPaymentResourceRecordV4({
          frame: world.frame, eventSeq: world.nextEventSeq++, resource: 'mana',
          sourceId: '1b_bipolar_reflux', kind: 'refund', before, after: world.hero.mana,
        }));
      }
    }

    const highWave1BR = isPolarizedR && getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves &&
      world.build.level > 52 && world.enemies.filter((e) => e.life > 0).length >= 2;
    const waveMod1BR = highWave1BR ? computeHighLevelPeakFactorV48(world.build.level, 0.24) : 1;
    return {
      ...draft,
      nativeElement: castElem,
      ...(highWave1BR ? { aoeSplashWeightOverride: 0.34 } : {}),
      routeMultiplier: draft.routeMultiplier * (isPolarizedR ? 1.38 : 1.0) * uBoost * waveMod1BR,
      ...(bonusPen ? { bonusElementPenetration: bonusPen, bonusPenetrationElement: castElem } : {}),
      ...(subSegmentBoostMult ? { subSegmentBoostMult } : {}),
    };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    const prismScale = (pools.awakeningUnlocked && target.isEliteOrBoss) ? 1.30 : 1.0;
    const qSynergy = pools.pqCrossSynergyMult.Q;
    const subMult = action.subSegmentBoostMult ?? 1.0;
    const effPen = addSingleElemPenV44(world.hero.sourcePenetration, action.bonusElementPenetration, action.bonusPenetrationElement);
    const fireSpellFlat = (world.hero.spellAddedFlat?.[1] ?? 0) * 0.45;
    const coldSpellFlat = (world.hero.spellAddedFlat?.[2] ?? 0) * 0.45;
    if (pools.activeBranch === 'R' && action.slot === 'Q') {
      const isCold = action.nativeElement === 'cold';
      if (isCold) {
        const coldInc = 1 + Math.max(0, world.hero.globalIncByElement?.[2] ?? 0);
        const shatterDmg = (28 + 2.2 * world.build.level + pools.effectiveSlotLevels.Q * 2.4 + coldSpellFlat)
          * coldInc * prismScale * uBoost * qSynergy * subMult;
        applyConvertedSecondaryDamageV43(world, target, shatterDmg, 'cold', effPen);
      } else {
        target.ailments.push({
          instanceId: `ignite_${world.frame}_${world.nextEventSeq++}`,
          element: 'fire',
          unamplifiedBasePerSec: (22 + 1.8 * world.build.level + pools.effectiveSlotLevels.Q * 1.6 + fireSpellFlat)
            * prismScale * uBoost * qSynergy * subMult,
          remainingFrames: 100,
          dotMultiplier: 1.35,
        });
      }
    } else if (pools.activeBranch === 'L' && action.slot === 'Q') {
      const fireInc = 1 + Math.max(0, world.hero.globalIncByElement?.[1] ?? 0);
      const thermalShock = (26 + 2.0 * world.build.level + pools.effectiveSlotLevels.Q * 1.8 + fireSpellFlat)
        * fireInc * prismScale * uBoost * qSynergy * subMult;
      applyConvertedSecondaryDamageV43(world, target, thermalShock, 'fire', effPen);
      events.push({
        frame: world.frame, eventSeq: world.nextEventSeq++, rootId: action.rootId,
        parentEventId: null, kind: 'hit_resolved', actorId: 'hero', targetId: target.id, detail: '1b_thermal_shock',
      });
    }
  },
};
