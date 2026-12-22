/**
 * PerpetualDusk V4 · Vertical Prototype 1: 1A 雷霆秘术 (Thunder Arcana)
 * - Continuous spellcasting + Mana / Merged Mana Shield contention (respects manaTacticalFloor & never overwrites higher gear MS)
 * - Branch L: Rapid Arc maintains shock vulnerability stacks (up to 5 -> +30% light vuln)
 * - Branch R: Focused Refraction grants bounded single-enemy unused-chain refraction (never on air-miss)
 *   and discharges shock stacks for a lightning reaction burst
 * - 30-pt Awakening: Shock discharge retains 1 residual shock stack & auto-guards P cast floor
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const MAX_SHOCK_STACKS_1A = 5;
export const SHOCK_VULN_PER_STACK_1A = 0.06;

export function computeSkill1AManaShieldTargetV43(gearMs: number, effU: number): number {
  return Math.min(0.75, Math.max(gearMs, 0.38 + effU * 0.015) + Math.min(0.20, gearMs * 0.5));
}

export function computeMerged1AManaShieldRatioV43(world: SimBattleWorldV4, effU: number): number {
  const merged = computeSkill1AManaShieldTargetV43(world.hero.gearManaShieldRatio ?? 0, effU);
  return Math.min(0.75, Math.max(world.hero.manaShieldRatio, merged));
}

export const THUNDER_ARCANA_1A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '1A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    // Maintain Mana Shield buff via U whenever merged skill+gear ratio exceeds current ratio
    const targetMs = computeMerged1AManaShieldRatioV43(world, pools.effectiveSlotLevels.U);
    if (world.hero.manaShieldRatio + 1e-6 < targetMs && isReady('U')) {
      return { forcedSlot: 'U', reason: '1a_enable_mana_shield' };
    }
    const primaryTarget = world.enemies.find((e) => e.life > 0);
    const shockStacks = primaryTarget?.shockStacks ?? 0;

    if (primaryTarget && shockStacks < 2 && isReady('T')) {
      return { forcedSlot: 'T', reason: '1a_conductive_mark_T' };
    }
    // Build shock/refraction stacks with cheap P before spending Q, or when mana is near tactical floor
    if (shockStacks < 2 && isReady('P')) {
      return { forcedSlot: 'P', reason: '1a_build_shock_stacks_P' };
    }
    if (pools.activeBranch === 'R' && shockStacks >= 3 && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '1a_focused_discharge_Q' };
    }
    if (isReady('Q') && world.hero.mana >= world.hero.manaTacticalFloor + 22) {
      return { forcedSlot: 'Q', reason: '1a_sustained_chain_arc_Q' };
    }
    if (isReady('P')) {
      return { forcedSlot: 'P', reason: '1a_low_cost_arc_P' };
    }
    return null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    const effU = pools.effectiveSlotLevels.U;
    const uPowerMult = 1 + effU * 0.025;
    if (slot === 'U') {
      world.hero.manaShieldRatio = computeMerged1AManaShieldRatioV43(world, effU);
      world.hero.skillManaFloor = Math.max(world.hero.skillManaFloor ?? 0, pools.awakeningUnlocked ? 12 : 8);
      world.hero.manaTacticalFloor = Math.max(world.hero.manaTacticalFloor, world.hero.skillManaFloor);
      return 'handled_instant';
    }
    if (slot === 'T') {
      const target = world.enemies.find((e) => e.life > 0);
      if (target) {
        const addStacks = 2 + (pools.effectiveSlotLevels.T >= 6 ? 1 : 0);
        target.shockStacks = Math.min(MAX_SHOCK_STACKS_1A, (target.shockStacks ?? 0) + addStacks);
      }
      return 'handled_instant';
    }
    if (slot === 'Q') {
      const isFocusedR = pools.activeBranch === 'R';
      const isRapidL = pools.activeBranch === 'L';
      return {
        ...draft,
        totalActionFrames: isRapidL ? Math.max(6, draft.totalActionFrames - 1) : draft.totalActionFrames,
        routeMultiplier: (isFocusedR ? draft.routeMultiplier * 1.25 : draft.routeMultiplier) * uPowerMult,
        spawnsProjectile: true,
        projectileConfig: {
          count: 1,
          pierce: 0,
          chain: isRapidL ? 3 : 2,
          split: 0,
          returnFlight: false,
          unusedChainSingleRefract: isFocusedR,
        },
      };
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * uPowerMult };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    const curShock = target.shockStacks ?? 0;
    if (action.slot === 'P' || (action.slot === 'Q' && pools.activeBranch !== 'R')) {
      target.shockStacks = Math.min(MAX_SHOCK_STACKS_1A, curShock + 1);
      return;
    }
    // Branch R on Q hit: discharge shock stacks for non-rootable elemental reaction damage
    if (action.slot === 'Q' && pools.activeBranch === 'R' && curShock > 0) {
      const shockResMult = 1 + evaluateWorldSecondaryPassivesV43(world).resonanceDetail.ailmentConsumeInc;
      const rawDischarge = curShock * (18 + 2.2 * world.build.level + pools.effectiveSlotLevels.Q * 1.8) * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.slotCrossSynergyMultipliers.Q * shockResMult;
      const dischargeDmg = resolveSubEntityDamageAgainstEnemyV4(world, target, rawDischarge, 'light', world.hero.sourcePenetration, true);
      target.life = Math.max(0, target.life - dischargeDmg);
      target.shockStacks = pools.awakeningUnlocked ? 1 : 0;
      events.push({
        frame: world.frame,
        eventSeq: world.nextEventSeq++,
        rootId: action.rootId,
        parentEventId: null,
        kind: 'ailment_consumed',
        actorId: 'hero',
        targetId: target.id,
        detail: `1a_shock_discharge:${curShock}`,
      });
    }
  },
};
