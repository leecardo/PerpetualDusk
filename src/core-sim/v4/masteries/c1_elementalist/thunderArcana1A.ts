/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · Vertical Prototype 1: 1A 雷霆秘术 (Thunder Arcana)
 * - Continuous spellcasting + Mana / Merged Mana Shield contention (respects manaTacticalFloor & never overwrites higher gear MS)
 * - T ('1a_lightning_rod'): Direct lightning refraction scaling with G(effLv), shock duration `100F + 3F*(effLv-1)` (cap 175F);
 *   ◆5: 3 shock stacks per cast; ◆10: -25F CD & +12 mana refund; ◆15: +2 bounded single-target refraction hops on next Q vs lone target
 * - Branch L: Rapid Arc maintains shock vulnerability stacks (up to 5 -> +30% light vuln)
 * - Branch R: Focused Refraction grants bounded single-enemy unused-chain refraction & discharges shock stacks
 * - 30-pt Awakening: Shock discharge retains 1 residual shock stack & auto-guards P cast floor
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { recordWorldShieldFactV492 } from '../../runtime/shieldVisualFactsV492.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import {
  compute1AShockDurationFramesV44,
  grantTimedTacticalShieldV44,
  refundHeroManaWithLedgerV44,
} from '../tacticalSlotMilestonesV44.js';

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
    const targetMs = computeMerged1AManaShieldRatioV43(world, pools.effectiveSlotLevels.U);
    if (world.hero.manaShieldRatio + 1e-6 < targetMs && isReady('U')) {
      return { forcedSlot: 'U', reason: '1a_enable_mana_shield' };
    }
    const aliveEnemies = world.enemies.filter((e) => e.life > 0);
    const primaryTarget = aliveEnemies[0];
    const shockStacks = primaryTarget?.shockStacks ?? 0;
    const desiredShockFromT = pools.tacticalMilestoneTier >= 5 ? 3 : 2;
    const wantsLoneRefractT =
      pools.tacticalMilestoneTier >= 15 &&
      aliveEnemies.length === 1 &&
      (world.hero.pending1ASingleRefractQuota ?? 0) <= 0;

    if (primaryTarget && (shockStacks < desiredShockFromT || wantsLoneRefractT) && isReady('T')) {
      return { forcedSlot: 'T', reason: '1a_conductive_mark_T' };
    }
    const needPShock = getV48BalanceSwitches().r3Thunder1AChain82AndTargets && aliveEnemies.length >= 2 && pools.activeBranch === 'L' ? 1 : 2;
    if (shockStacks < needPShock && isReady('P')) {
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
      if (world.hero.mana > world.hero.manaTacticalFloor) {
        recordWorldShieldFactV492(world, { frame: world.frame, unitId: 'hero', kind: 'grant', layer: 'mana' });
      }
      return 'handled_instant';
    }
    if (slot === 'T') {
      const aliveEnemies = world.enemies.filter((e) => e.life > 0);
      const target = (draft.targetId ? aliveEnemies.find((e) => e.id === draft.targetId) : undefined) ?? aliveEnemies[0];
      const effT = Math.max(1, pools.effectiveSlotLevels.T);
      if (target) {
        const L = Math.max(1, Math.min(99, Math.floor(world.build.level)));
        const burnManaBonus = Math.max(0, world.hero.mana - world.hero.manaTacticalFloor) * ((world.hero.combatEffects?.manaPoolToSpellFlatPct ?? 0) / 100);
        const spellBase = 24 + 4.5 * (L - 1) + (world.hero.spellAddedFlat?.[3] ?? 0) + burnManaBonus;
        const lightInc = 1 + Math.max(0, world.hero.globalIncByElement?.[3] ?? 0);
        const sw1A = getV48BalanceSwitches();
        if (sw1A.r1MartialSkillFlatAndWards && world.hero.v41DefenseWired) {
          grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.12), 63);
        }
        const rawRefractHit = spellBase * lightInc * pools.slotGrowthMultipliers.T * uPowerMult * Math.max(0.1, draft.routeMultiplier);
        applyConvertedSecondaryDamageV43(world, target, rawRefractHit, 'light', world.hero.sourcePenetration);
        if (sw1A.r3Thunder1AChain82AndTargets && aliveEnemies.length >= 2) {
          const splashTargets = aliveEnemies
            .filter((e) => e.id !== target.id && Math.hypot(e.x - target.x, e.y - target.y) <= 5.8)
            .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
            .slice(0, 3);
          for (const secTgt of splashTargets) {
            applyConvertedSecondaryDamageV43(world, secTgt, rawRefractHit * 0.80, 'light', world.hero.sourcePenetration);
          }
        }
        const addStacks = pools.tacticalMilestoneTier >= 5 ? 3 : 2;
        target.shockStacks = Math.min(MAX_SHOCK_STACKS_1A, (target.shockStacks ?? 0) + addStacks);
        target.shockExpireFrame = world.frame + compute1AShockDurationFramesV44(effT);
      }
      if (pools.tacticalMilestoneTier >= 10) {
        const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
        const refundAmt = getV48BalanceSwitches().r3Thunder1AChain82AndTargets && Boolean(world.hero.v41DefenseWired)
          ? Math.max(12, Math.round(usableMax * 0.16))
          : 12;
        refundHeroManaWithLedgerV44(world, refundAmt, '1a_lightning_rod_refund');
      }
      if (pools.tacticalMilestoneTier >= 15 && aliveEnemies.length === 1) {
        world.hero.pending1ASingleRefractQuota = 2;
      }
      return 'handled_instant';
    }
    if (slot === 'Q') {
      const isFocusedR = pools.activeBranch === 'R';
      const isRapidL = pools.activeBranch === 'L';
      const extraHops = world.hero.pending1ASingleRefractQuota ?? 0;
      world.hero.pending1ASingleRefractQuota = 0;
      const sw1A = getV48BalanceSwitches();
      const multiEnemies = world.enemies.filter((e) => e.life > 0).length >= 2;
      const tunedChain = sw1A.r3Thunder1AChain82AndTargets && multiEnemies ? (isRapidL ? 4 : 3) : (isRapidL ? 3 : 2);
      const rapidWaveMult = sw1A.r3Thunder1AChain82AndTargets && multiEnemies ? (isRapidL ? 1.72 : 1.28) : 1;
      return {
        ...draft,
        totalActionFrames: isRapidL ? Math.max(6, draft.totalActionFrames - 1) : draft.totalActionFrames,
        routeMultiplier: (isFocusedR ? draft.routeMultiplier * 1.25 : draft.routeMultiplier) * uPowerMult * rapidWaveMult,
        spawnsProjectile: true,
        projectileConfig: {
          count: 1,
          pierce: 0,
          chain: tunedChain,
          ...(sw1A.r3Thunder1AChain82AndTargets && multiEnemies && isRapidL ? { allowBoundedExtraChain: true } : {}),
          ...(sw1A.r3Thunder1AChain82AndTargets ? { chainRetentionOverrideV48: 0.88 } : {}),
          split: 0,
          returnFlight: false,
          unusedChainSingleRefract: isFocusedR,
          ...(extraHops > 0 ? { extraSingleRefractHops: extraHops } : {}),
        },
      };
    }
    const pWaveMult = getV48BalanceSwitches().r3Thunder1AChain82AndTargets && world.enemies.filter((e) => e.life > 0).length >= 2 ? 1.38 : 1;
    return { ...draft, routeMultiplier: draft.routeMultiplier * uPowerMult * pWaveMult };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
    events: CombatEventV4[],
  ): void {
    const curShock = target.shockStacks ?? 0;
    const shockDur = compute1AShockDurationFramesV44(Math.max(1, pools.effectiveSlotLevels.T || 1));
    if (action.slot === 'P' || (action.slot === 'Q' && pools.activeBranch !== 'R')) {
      target.shockStacks = Math.min(MAX_SHOCK_STACKS_1A, curShock + 1);
      target.shockExpireFrame = Math.max(target.shockExpireFrame ?? 0, world.frame + shockDur);
      if (getV48BalanceSwitches().r3Thunder1AChain82AndTargets && world.hero.v41DefenseWired && pools.tacticalMilestoneTier >= 15) {
        const usableMax = Math.max(0, world.hero.maxMana - world.hero.reservedMana);
        refundHeroManaWithLedgerV44(world, Math.max(10, Math.round(usableMax * 0.08)), '1a_tier15_cycle_siphon_v48');
      }
      if (action.slot === 'P' && getV48BalanceSwitches().r3Thunder1AChain82AndTargets) {
        const lightInc = 1 + Math.max(0, world.hero.globalIncByElement?.[3] ?? 0);
        const arcRaw = (18 + 2.1 * world.build.level + pools.effectiveSlotLevels.P * 2.2) * lightInc * (1 + pools.effectiveSlotLevels.U * 0.025);
        const arcTargets = world.enemies
          .filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 5.8)
          .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
          .slice(0, 2);
        for (const nb of arcTargets) {
          applyConvertedSecondaryDamageV43(world, nb, arcRaw, 'light', world.hero.sourcePenetration);
          nb.shockStacks = Math.min(MAX_SHOCK_STACKS_1A, (nb.shockStacks ?? 0) + 1);
          nb.shockExpireFrame = Math.max(nb.shockExpireFrame ?? 0, world.frame + shockDur);
        }
      }
      return;
    }
    if (action.slot === 'Q' && pools.activeBranch === 'R' && curShock > 0) {
      const lightInc = 1 + Math.max(0, world.hero.globalIncByElement?.[3] ?? 0);
      const rawDischarge = curShock * (18 + 2.2 * world.build.level + pools.effectiveSlotLevels.Q * 1.8)
        * lightInc * (1 + pools.effectiveSlotLevels.U * 0.025) * pools.pqCrossSynergyMult.Q;
      const dischargeDmg = resolveSubEntityDamageAgainstEnemyV4(world, target, rawDischarge, 'light', world.hero.sourcePenetration, true);
      target.life = Math.max(0, target.life - dischargeDmg);
      if (pools.awakeningUnlocked) {
        target.shockStacks = 1;
        target.shockExpireFrame = Math.max(target.shockExpireFrame ?? 0, world.frame + shockDur);
      } else {
        target.shockStacks = 0;
        target.shockExpireFrame = undefined;
      }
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
