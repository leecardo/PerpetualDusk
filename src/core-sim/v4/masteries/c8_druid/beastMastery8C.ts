/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · 8C 野兽统御 (Beast Mastery)
 * - Branch L ('8c_L_same_species_pack'): Same-species Wolf Pack (3+ wolves)
 * - Branch R ('8c_R_multi_species_symbiosis'): Multi-species Wolf(2) + Bear(3) + Raven(1) (+ Vine(1)) symbiosis
 * - P ('8c_hunter_mark'): Scaled focus multiplier `1 + min(0.30, 0.18 + 0.005 * (effLv - 1))` (`18%..30%`) + P <-> Q 5/10/15 synergy
 * - T ('8c_nature_revive'): 4-Tier AI (① downed -> revive at 85%..100%; ② injured <60% -> heal 20%+0.7%/lv; ③ ◆15 Boss Pack Frenzy; ④ 0 beasts -> lock);
 *   ◆5 2.5s 22% DR & control immune; ◆10 -25F CD & up to 2 beasts; ◆15 2.5s +12% active beast attack speed.
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeHighLevelPeakFactorV48, getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import { computeHunterMarkFocusMultV44, type EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from '../../runtime/frameStepper.js';
import { ensure8CPackRosterV43 } from '../../runtime/summonSyncV43.js';
import type { CompanionEntityV4 } from '../../runtime/unitsAndCorpses.js';
import {
  compute8CHealInjuredRatioV44,
  compute8CReviveLifeRatioV44,
} from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

function apply8CBeastWardBuffV44(unit: CompanionEntityV4, frame: number): void {
  unit.damageReductionRatio = 0.22;
  unit.damageReductionEndFrame = frame + 63;
  unit.controlImmuneEndFrame = frame + 63;
}

export const BEAST_MASTERY_8C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '8C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (world.hero.summonCap >= 2) ensure8CPackRosterV43(world, pools);
    const beasts = world.companions.filter((u) => u.category === 'Beast');
    if (beasts.length > 0 && isReady('T')) {
      if (beasts.some((u) => u.state === 'DOWNED_IN_PLACE')) {
        return { forcedSlot: 'T', reason: '8c_accelerate_beast_revive_T' };
      }
      if (beasts.some((u) => u.state === 'ACTIVE' && u.life < u.maxLife * 0.60)) {
        return { forcedSlot: 'T', reason: '8c_heal_injured_beast_T' };
      }
      const hasEliteOrBoss = world.enemies.some((e) => e.life > 0 && e.isEliteOrBoss);
      const needsPackFrenzy = beasts.some((u) => u.state === 'ACTIVE' && (u.frenzyIasEndFrame ?? 0) <= world.frame);
      if (pools.tacticalMilestoneTier >= 15 && hasEliteOrBoss && needsPackFrenzy) {
        return { forcedSlot: 'T', reason: '8c_boss_pack_frenzy_T' };
      }
    }
    const prefId = world.hero.retargeted6ATargetId;
    const target = (prefId ? world.enemies.find((e) => e.id === prefId && e.life > 0) : undefined)
      ?? world.enemies.find((e) => e.life > 0);
    if (target && !target.markedPrey && isReady('P')) {
      return { forcedSlot: 'P', reason: '8c_hunter_mark_P' };
    }
    if (isReady('Q') && beasts.some((u) => u.state === 'ACTIVE')) {
      return { forcedSlot: 'Q', reason: '8c_pack_stampede_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '8c_refresh_mark_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    if (world.hero.summonCap >= 2) ensure8CPackRosterV43(world, pools);
    const target = (draft.targetId ? world.enemies.find((e) => e.id === draft.targetId && e.life > 0) : undefined)
      ?? world.enemies.find((e) => e.life > 0);

    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      const effT = pools.effectiveSlotLevels.T;
      const maxTargets = tier >= 10 ? 2 : 1;
      const reviveRatio = compute8CReviveLifeRatioV44(effT);
      const healRatio = compute8CHealInjuredRatioV44(effT);
      const touched: CompanionEntityV4[] = [];

      for (const u of world.companions) {
        if (touched.length >= maxTargets) break;
        if (u.category === 'Beast' && u.state === 'DOWNED_IN_PLACE') {
          u.state = 'ACTIVE';
          u.life = Math.round(u.maxLife * reviveRatio);
          u.reviveEndFrame = null;
          u.nextActionFrame = world.frame + 3;
          touched.push(u);
        }
      }
      if (touched.length < maxTargets) {
        const injured = world.companions
          .filter((u) => u.category === 'Beast' && u.state === 'ACTIVE' && !touched.includes(u) && u.life < u.maxLife)
          .sort((a, b) => (a.life / Math.max(1, a.maxLife)) - (b.life / Math.max(1, b.maxLife)));
        for (const u of injured) {
          if (touched.length >= maxTargets) break;
          u.life = Math.min(u.maxLife, u.life + Math.round(u.maxLife * healRatio));
          touched.push(u);
        }
      }
      if (tier >= 5) {
        const wardTargets = touched.length > 0
          ? touched
          : world.companions.filter((u) => u.category === 'Beast' && u.state === 'ACTIVE').slice(0, maxTargets);
        for (const u of wardTargets) apply8CBeastWardBuffV44(u, world.frame);
      }
      if (tier >= 15) {
        for (const u of world.companions) {
          if (u.category === 'Beast' && u.state === 'ACTIVE') {
            u.frenzyIasPct = 12;
            u.frenzyIasEndFrame = world.frame + 63;
          }
        }
      }
      return 'handled_instant';
    }

    if (slot === 'P') {
      if (target) {
        target.markedPrey = true;
        target.hunterMarkMult = computeHunterMarkFocusMultV44(pools.effectiveSlotLevels.P);
      }
      return draft;
    }

    if (slot === 'Q' && target) {
      const activeBeasts = world.companions.filter((u) => u.category === 'Beast' && u.state === 'ACTIVE' && u.life > 0);
      const distinctSpecies = new Set(activeBeasts.map((b) => b.role)).size;
      const symbiosisMult = (pools.activeBranch === 'R' && distinctSpecies >= 3) ? 1.35 : 1.0;
      const packPeakMod = pools.activeBranch === 'L' ? computeHighLevelPeakFactorV48(world.build.level, 0.12) : 1;
      const packMult = ((pools.activeBranch === 'L' && activeBeasts.filter((b) => b.role === 'wolf').length >= 3) ? 1.30 : 1.0) * packPeakMod;
      const awkMult = pools.awakeningUnlocked ? 1.20 : 1.0;
      const uBoost = 1 + pools.effectiveSlotLevels.U * 0.03;
      const unitMult = world.hero.unitDamageMult || 1;
      const baseRoute = 1.35 * pools.pqCrossSynergyMult.Q;
      const routeScale = Math.max(0.1, (draft.routeMultiplier || baseRoute) / baseRoute);
      const markMult = target.markedPrey
        ? (target.hunterMarkMult ?? computeHunterMarkFocusMultV44(pools.effectiveSlotLevels.P))
        : 1.0;

      if (pools.activeBranch === 'R' && distinctSpecies >= 3) {
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + Math.round(18 * uBoost));
      }
      let stampedeSum = 0;
      for (const b of activeBeasts) {
        stampedeSum += b.attackScalar * unitMult * routeScale * symbiosisMult * packMult * awkMult * uBoost * markMult;
        b.nextActionFrame = Math.min(b.nextActionFrame, world.frame + 3);
      }
      applySecondaryDamageV4(world, target, stampedeSum, 'phys', world.hero.sourcePenetration);
      if (getV48BalanceSwitches().r3HighPeakModeration8B4AFastWaves) {
        const splashNbs = world.enemies
          .filter((e) => e.id !== target.id && e.life > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 4.8)
          .sort((a, b) => (Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)) || (a.id < b.id ? -1 : 1))
          .slice(0, 2);
        for (const nb of splashNbs) {
          applySecondaryDamageV4(world, nb, stampedeSum * 0.58, 'phys', world.hero.sourcePenetration);
        }
      }
      return 'handled_instant';
    }
    return draft;
  },

  onEffectiveSegmentHit(
    _world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target: SimEnemyEntityV4,
  ): void {
    if (action.slot === 'P') {
      target.markedPrey = true;
      target.hunterMarkMult = computeHunterMarkFocusMultV44(pools.effectiveSlotLevels.P);
    }
  },
};
