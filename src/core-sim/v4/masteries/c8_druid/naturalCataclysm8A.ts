/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Vertical Prototype 4: 8A 自然灾变 (Natural Cataclysm)
 * - Branch L ('8a_L_gale_roam'): Multi-field wind(phys)/volcano(fire) limit (up to 3 concurrent fields with wind+fire overlap)
 * - Branch R ('8a_R_caldera_focus'): Single high-quality caldera field (max 1, 2.25x scalar) + lossy early detonation
 * - T ('8a_storm_eye'): Micro-pulls nearby non-boss enemies, boosts next 2 field pulses by `+min(18%, 0.7%*effLv)` without resetting nextTickFrame;
 *   ◆5 +25F lifetime once per field (capped at 150F); ◆10 -20F CD & free 3s complementary breeze/ember field on L; ◆15 14% DR inside own field.
 */

import { settleOffenseV48 } from '../../runtime/settledEffectsV48.js';
import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import {
  detonatePersistentObjectLossyV4,
  extendPersistentObjectLifetimeOnceV44,
  repositionPersistentObjectV4,
  spawnOrMaintainPersistentObjectV4,
} from '../../runtime/persistentObjects.js';
import { resolveTriggerCarrierBaseV48 } from '../../runtime/triMasteryCombatHelpersV46.js';
import { resolveConvertedPersistentPulseDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { matchesPersistentKindForResonanceV44 } from '../secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import { compute8AStormPulseBonusV44 } from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

function applyCalderaDetonationSplash(world: SimBattleWorldV4, origin: { x: number; y: number }, rawDmg: number, sourceId: string): void {
  if (rawDmg <= 0) return;
  for (const e of world.enemies) {
    if (e.life <= 0 || Math.hypot(e.x - origin.x, e.y - origin.y) > 4.5) continue;
    const eff = resolveConvertedPersistentPulseDamageV43(world, e, rawDmg, 'fire', world.hero.sourcePenetration, true);
    settleOffenseV48(world, e, eff, 'fire', { kind: 'resident', sourceId, result: 'burst', subtype: 'detonate' });
  }
}

export const NATURAL_CATACLYSM_8A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '8A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const activeFields = world.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null);
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return null;

    const maxFields = pools.activeBranch === 'R' ? 1 : 3;

    const driftedField = activeFields.find((f) => Math.hypot(f.pos.x - target.x, f.pos.y - target.y) > f.radius * 0.8);
    const hasPhysWind = activeFields.some((f) => f.element === 'phys');
    const hasFireVolcano = activeFields.some((f) => f.element === 'fire');
    const singleElemNeedOverlap = pools.activeBranch !== 'R' && pools.tacticalMilestoneTier >= 10 && activeFields.length > 0 && hasPhysWind !== hasFireVolcano;
    const wantStormBoost = activeFields.length > 0 && pools.tacticalMilestoneTier >= 5 && activeFields.some((f) => !f.extendedOnce && f.endFrame - world.frame <= 95);
    if ((driftedField || singleElemNeedOverlap || wantStormBoost) && isReady('T')) {
      return { forcedSlot: 'T', reason: '8a_storm_eye_reposition_T' };
    }

    if (pools.activeBranch === 'R' && activeFields.length === 1) {
      const caldera = activeFields[0];
      const rem = caldera.endFrame - world.frame;
      if (rem > 0 && rem <= 45 && isReady('Q')) {
        return { forcedSlot: 'Q', reason: '8a_caldera_lossy_detonate_and_rebuild_Q' };
      }
    }

    if (pools.activeBranch !== 'R') {
      if (!hasPhysWind && isReady('P')) return { forcedSlot: 'P', reason: '8a_spawn_tornado_P' };
      if (!hasFireVolcano && isReady('Q')) return { forcedSlot: 'Q', reason: '8a_spawn_volcano_Q' };
    }

    if (activeFields.length < maxFields) {
      if (isReady('Q')) return { forcedSlot: 'Q', reason: '8a_spawn_volcano_Q' };
      if (isReady('P')) return { forcedSlot: 'P', reason: '8a_spawn_tornado_P' };
    }

    if (isReady('P')) return { forcedSlot: 'P', reason: '8a_sustained_tornado_pulse_P' };
    return null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
    events: CombatEventV4[],
  ): CreateActionParamsV4 | 'handled_instant' {
    const target = world.enemies.find((e) => e.id === draft.targetId && e.life > 0) ?? world.enemies.find((e) => e.life > 0);
    if (!target) return draft;
    const activeFields = world.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null);
    const isCalderaR = pools.activeBranch === 'R';
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.03;

    if (slot === 'T' && activeFields.length > 0) {
      const tier = pools.tacticalMilestoneTier;
      const pulseMult = 1 + compute8AStormPulseBonusV44(pools.effectiveSlotLevels.T);
      for (const f of activeFields) {
        repositionPersistentObjectV4(f, { x: target.x, y: target.y }, world.frame, world.terminationsLog);
        f.boostedPulsesRemaining = 2;
        f.boostedPulseMult = pulseMult;
        if (tier >= 5) extendPersistentObjectLifetimeOnceV44(f, world.frame, 25, 150);
      }
      for (const e of world.enemies) {
        if (e.life <= 0 || e.isEliteOrBoss) continue;
        const d = Math.hypot(e.x - target.x, e.y - target.y);
        if (d > 0 && d <= 3.6) {
          e.x += (target.x - e.x) * 0.45;
          e.y += (target.y - e.y) * 0.45;
        }
      }
      if (tier >= 10 && !isCalderaR) {
        const hasWind = activeFields.some((f) => f.element === 'phys');
        const hasFire = activeFields.some((f) => f.element === 'fire');
        if (hasWind !== hasFire) {
          const compElem = hasWind ? 'fire' : 'phys';
          const elemIdx = compElem === 'fire' ? 1 : 0;
          const elemInc = 1 + (world.hero.globalIncByElement?.[elemIdx] ?? 0);
          const elemFlat = world.hero.spellAddedFlat?.[elemIdx] ?? 0;
          const slotLvl = compElem === 'fire' ? pools.effectiveSlotLevels.Q : pools.effectiveSlotLevels.P;
          const baseScalar = (22 + world.build.level * 0.9 + slotLvl * 2.5 + elemFlat * 0.65)
            * elemInc * (pools.awakeningUnlocked ? 1.25 : 1.0) * uBoost;
          const periodHaste = Math.min(0.25, Math.max(0, evaluateWorldSecondaryPassivesV43(world).fieldPeriodSpeedBonus));
          const fieldPeriod = Math.max(8, Math.round(15 * (1 - periodHaste)));
          spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
            uid: `cataclysm_comp_${compElem}_f${world.frame}`,
            kind: compElem === 'fire' ? 'field_hit' : 'field_dot',
            ownerId: 'hero', carrierId: null, pos: { x: target.x, y: target.y },
            spawnFrame: world.frame, endFrame: world.frame + 75, initialLifetimeFrames: 75,
            periodFrames: fieldPeriod, nextTickFrame: world.frame + fieldPeriod,
            maxCountGroup: '8a_cataclysm_fields', maxGroupInstances: 3,
            gearPulseCarrierBase: resolveTriggerCarrierBaseV48(world, 'S', compElem),
            element: compElem, basePulseScalar: baseScalar, radius: 4.5,
            remainingCharges: null, boostedPulsesRemaining: 2, boostedPulseMult: pulseMult,
            terminationReason: null, sourcePenetration: world.hero.sourcePenetration,
          }, false, world.terminationsLog);
        }
      }
      if (tier >= 15) {
        world.hero.storm8AFieldDrEndFrame = world.frame + 150;
      }
      events.push({
        frame: world.frame,
        eventSeq: world.nextEventSeq++,
        rootId: draft.rootId,
        parentEventId: null,
        kind: 'object_repositioned',
        actorId: activeFields[0].uid,
        detail: 'reposition_timer_conserved',
      });
      return 'handled_instant';
    }

    const needsWindReseed = !isCalderaR && !activeFields.some((f) => f.element === 'phys');
    if (slot === 'Q' || (slot === 'P' && (activeFields.length < (isCalderaR ? 1 : 3) || needsWindReseed))) {
      const baseSlotRoute = slot === 'Q' ? 1.45 : 1.0;
      const routeScale = Math.max(0.1, (draft.routeMultiplier || baseSlotRoute) / baseSlotRoute);
      const passives = evaluateWorldSecondaryPassivesV43(world);
      if (isCalderaR && slot === 'Q' && activeFields.length === 1) {
        const fieldResMult = matchesPersistentKindForResonanceV44(passives.activeResonanceId, 'field_hit')
          ? passives.resonanceFieldPulseMult
          : 1;
        const fieldInc = 1 + (world.hero.combatEffects?.fieldAndConstructInc ?? 0);
        const detDmg = detonatePersistentObjectLossyV4(activeFields[0], world.frame, true, 0.70, world.terminationsLog)
          * fieldInc * uBoost * routeScale * fieldResMult * passives.resonanceDetonateMult;
        applyCalderaDetonationSplash(world, target, detDmg, activeFields[0].uid);
      }
      const maxGroup = isCalderaR ? 1 : 3;
      const elem = slot === 'Q' ? 'fire' : 'phys';
      const elemIdx = slot === 'Q' ? 1 : 0;
      const elemInc = 1 + (world.hero.globalIncByElement?.[elemIdx] ?? 0);
      const elemFlat = world.hero.spellAddedFlat?.[elemIdx] ?? 0;
      const slotLvl = slot === 'Q' ? pools.effectiveSlotLevels.Q : pools.effectiveSlotLevels.P;
      const scaledCore = isCalderaR ? (42 + world.build.level * 1.6 + slotLvl * 4.2) : (22 + world.build.level * 0.9 + slotLvl * 2.5);
      const baseScalar = (scaledCore + elemFlat * 0.65) * elemInc * routeScale * (pools.awakeningUnlocked ? 1.25 : 1.0) * uBoost;
      const periodHaste = Math.min(0.25, Math.max(0, passives.fieldPeriodSpeedBonus));
      const fieldPeriod = Math.max(8, Math.round(15 * (1 - periodHaste)));
      spawnOrMaintainPersistentObjectV4(
        world.persistentObjects,
        {
          uid: `cataclysm_${slot}_f${world.frame}`,
          kind: slot === 'Q' ? 'field_hit' : 'field_dot',
          ownerId: 'hero',
          carrierId: null,
          pos: { x: target.x, y: target.y },
          spawnFrame: world.frame,
          endFrame: world.frame + 150,
          initialLifetimeFrames: 150,
          periodFrames: fieldPeriod,
          nextTickFrame: world.frame + fieldPeriod,
          maxCountGroup: '8a_cataclysm_fields',
          maxGroupInstances: maxGroup,
          gearPulseCarrierBase: resolveTriggerCarrierBaseV48(world, 'S', elem),
          element: elem,
          basePulseScalar: baseScalar,
          radius: 4.5,
          remainingCharges: null,
          terminationReason: null,
          sourcePenetration: world.hero.sourcePenetration,
        },
        false,
        world.terminationsLog,
      );
      return 'handled_instant';
    }

    return { ...draft, spawnsPersistentKind: undefined, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};
