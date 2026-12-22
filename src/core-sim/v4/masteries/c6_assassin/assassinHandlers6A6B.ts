/**
 * PerpetualDusk V4 · Class 6 Assassin Handlers: 6A 机关诡术 & 6B 凤凰武学
 * - 6A: L Hive Sentry Upkeep (maintains/reloads without cap_eviction death blast) vs R Synchronized Mine Detonation;
 *   `constructCapBonus` unlocks sentry cap (3 + bonus, max 9) and mine cap (5 + bonus, max 9)
 * - 6B: P Claw/Weapon 'W' builds up to 6 Phoenix Orbs; Q strictly uses Boot base 'K' with per-orb retention
 *   (<= 85% cap incl. `6b_t_ias_retain`, STRICTLY guaranteeing >= 1 orb actually consumed every release!)
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { rollChanceV4 } from '../../foundation/rng.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { detonatePersistentObjectLossyV4, repositionPersistentObjectV4, spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { evaluateWorldPersistentResonanceMultV44, evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export function resolveAssassinConstructCapLimitV43(world: SimBattleWorldV4, isMineR: boolean): number {
  const baseLimit = isMineR ? 5 : 3;
  const rawCap = world.hero.constructCap ?? 6;
  if (rawCap < 6) return Math.max(1, Math.min(rawCap, baseLimit));
  const capBonus = Math.max(0, rawCap - 6);
  return Math.min(9, baseLimit + capBonus);
}

export const MECHANIST_TRAPS_6A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '6A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const isMineBlastR = pools.activeBranch === 'R';
    const capLimit = resolveAssassinConstructCapLimitV43(world, isMineBlastR);
    if (isMineBlastR) {
      const capBonus = Math.max(0, (world.hero.constructCap ?? 6) - 6);
      const blastThreshold = Math.min(capLimit, 3 + capBonus);
      const mines = world.persistentObjects.filter((o) => o.kind === 'mine' && o.terminationReason === null);
      if (mines.length >= blastThreshold && isReady('Q')) {
        return { forcedSlot: 'Q', reason: '6a_synchronized_mine_blast_Q' };
      }
      return isReady('P') ? { forcedSlot: 'P', reason: '6a_lay_mine_P' } : null;
    }

    const sentries = world.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
    if (sentries.length < capLimit && isReady('P')) {
      return { forcedSlot: 'P', reason: '6a_deploy_sentry_P' };
    }
    if (isReady('T') && sentries.some((s) => s.endFrame - world.frame < 40)) {
      return { forcedSlot: 'T', reason: '6a_recalibrate_reload_sentries_T' };
    }
    if (isReady('Q')) return { forcedSlot: 'Q', reason: '6a_overload_sentries_Q' };
    return isReady('P') ? { forcedSlot: 'P', reason: '6a_maintain_sentry_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return draft;
    const isMineR = pools.activeBranch === 'R';
    const awkMult = pools.awakeningUnlocked ? 1.25 : 1.0;
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.03;
    const capLimit = resolveAssassinConstructCapLimitV43(world, isMineR);

    if (slot === 'P') {
      const kind = isMineR ? 'mine' : 'sentry';
      const elemIdx = isMineR ? 1 : 3;
      const elemInc = 1 + (world.hero.globalIncByElement?.[elemIdx] ?? 0);
      const elemFlat = world.hero.spellAddedFlat?.[elemIdx] ?? 0;
      const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.0) / 1.0);
      const baseScalar = (30 + world.build.level * 1.75 + pools.effectiveSlotLevels.P * 5.0 + (isMineR ? 10 : 0) + elemFlat * 0.72) * elemInc * routeScale * awkMult * uBoost * pools.slotCrossSynergyMultipliers.P;
      spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
        uid: `${kind}_f${world.frame}`, kind, ownerId: 'hero', carrierId: null,
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + (isMineR ? 160 : 180),
        periodFrames: isMineR ? 20 : 12, nextTickFrame: world.frame + 12,
        maxCountGroup: `6a_${kind}`, maxGroupInstances: capLimit,
        element: isMineR ? 'fire' : 'light', basePulseScalar: baseScalar,
        radius: 5, remainingCharges: isMineR ? 4 : 10, terminationReason: null,
        sourcePenetration: world.hero.sourcePenetration,
      }, !isMineR, world.terminationsLog); // Sentries maintain in-place without cap_eviction!
      return 'handled_instant';
    }

    if (slot === 'T') {
      // Reload active sentries (reload != new deployment)
      const bonusCharges = 10 + Math.floor(pools.effectiveSlotLevels.T / 2);
      for (const s of world.persistentObjects) {
        if (isMineR && s.kind === 'mine' && !s.terminationReason) {
          repositionPersistentObjectV4(s, { x: target.x, y: target.y }, world.frame, world.terminationsLog);
        }
        if (s.kind === 'sentry' && s.terminationReason === null) {
          s.endFrame = Math.max(s.endFrame, world.frame + 150);
          s.remainingCharges = bonusCharges;
        }
      }
      return 'handled_instant';
    }

    if (slot === 'Q' && isMineR) {
      // Synchronized blast in deterministic spawn order (supports stationary add-less bosses!)
      const mines = world.persistentObjects.filter((o) => o.kind === 'mine' && o.terminationReason === null);
      let blastTotal = 0;
      const qScale = 1 + pools.effectiveSlotLevels.Q * 0.04;
      const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.45) / 1.45);
      for (const m of mines) {
        blastTotal += detonatePersistentObjectLossyV4(m, world.frame, true, 0.85, world.terminationsLog) * qScale * routeScale;
      }
      const mineBlastMult = pools.slotCrossSynergyMultipliers.Q * evaluateWorldPersistentResonanceMultV44(world, 'mine') * (1 + (world.hero.combatEffects?.fieldAndConstructInc ?? 0));
      applyConvertedSecondaryDamageV43(world, target, blastTotal * mineBlastMult, 'fire', world.hero.sourcePenetration);
      return 'handled_instant';
    }
    if (slot === 'Q' && !isMineR) {
      // Branch L Sentry Overload: accelerate all active sentries' next volley + empower pulse
      const sentries = world.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
      for (const s of sentries) {
        s.nextTickFrame = Math.min(s.nextTickFrame, world.frame + 1);
      }
      return { ...draft, routeMultiplier: draft.routeMultiplier * (1 + sentries.length * 0.12) * uBoost };
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * uBoost };
  },
};

export const PHOENIX_MARTIAL_6B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '6B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const needOrbs = pools.activeBranch === 'R' ? 6 : 2;
    if (world.hero.secondaryResource >= needOrbs && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '6b_phoenix_kick_release_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '6b_gather_qi_claw_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 {
    const uBoost = 1 + pools.effectiveSlotLevels.U * 0.025;
    if (slot === 'Q') {
      const heldOrbs = world.hero.secondaryResource;
      const secP6 = evaluateWorldSecondaryPassivesV43(world);
      const retainBonus = Math.max(0, secP6.chargeRetainBonus + secP6.resonanceDetail.chargeRetainBonus);
      const retainProb = Math.min(
        0.85,
        (pools.awakeningUnlocked ? 0.65 : 0.35) + pools.effectiveSlotLevels.U * 0.012 + retainBonus,
      );
      let retained = 0;
      let rng = world.rng;
      for (let i = 0; i < heldOrbs; i++) {
        const r = rollChanceV4(rng, 'triggerAndProc', retainProb);
        rng = r.streams;
        if (r.hit) retained += 1;
      }
      world.rng = rng;
      // HARD INVARIANT: At least 1 orb MUST actually be consumed every release!
      if (retained >= heldOrbs) retained = heldOrbs - 1;
      const actualConsumed = heldOrbs - retained;
      world.hero.secondaryResource = retained;
      world.hero.lastConsumedOrbs = actualConsumed;
      world.hero.lastRetainedOrbs = retained;

      // Finisher strictly uses isolated Boot base 'K' and scales by actualConsumed orbs
      const consumedScale = (1 + actualConsumed * (pools.awakeningUnlocked ? 0.28 : 0.20)) * uBoost;
      return {
        ...draft,
        baseKind: 'K',
        committedStartupPaid: draft.committedStartupPaid + actualConsumed * 8,
        routeMultiplier: draft.routeMultiplier * consumedScale,
      };
    }
    return { ...draft, baseKind: 'W', routeMultiplier: draft.routeMultiplier * uBoost };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    _pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
  ): void {
    if (action.slot === 'P') {
      world.hero.secondaryResource = Math.min(6, world.hero.secondaryResource + 1);
    }
  },
};
