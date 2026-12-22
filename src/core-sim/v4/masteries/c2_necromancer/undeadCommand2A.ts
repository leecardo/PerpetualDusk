/**
 * PerpetualDusk V4 · Vertical Prototype 3: 2A 亡灵统御 (Undead Command)
 * - Cold restart from 0 Bone Stock + 0 Undead + 0 Mana via master zero-cost P ('2a_bone_craft')
 * - Dual-mode Q ('2a_legion_command'): replenishes missing roster first, switches to Command Order at full cap
 * - Branch L ('2a_L_legion'): Warrior(1) / Guard(2) / Mage(2) mixed legion up to summonCap
 * - Branch R ('2a_R_lone_golem'): Strictly 1 Golem (cost 6); excess summonCap > 6 converts to bounded quality
 * - T Replacement ('rep_2a_active_sacrifice'): Deterministic active sacrifice (distinct from passive_death)
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { resolveInheritedTSlotReplacementV43 } from '../../runtime/actionTimingRouterV43.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { buildHeroSummonUnitV43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4 } from '../../runtime/unitsAndCorpses.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const ACTIVE_SACRIFICE_REPLACEMENT_ID_2A = 'rep_2a_active_sacrifice';

function desiredCapFor2A(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, summonCap: number): number {
  if (pools.activeBranch === 'R') return 6; // Lone Golem takes exactly 6 cap
  if (world.hero.v41DefenseWired) return summonCap;
  return Math.min(summonCap, Math.max(4, world.hero.desiredSummonCapUsed || 6));
}

export const UNDEAD_COMMAND_2A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '2A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    const undeadUnits = world.companions.filter((u) => u.category === 'Undead');
    const usedCap = computeUsedSummonCapacityV4(world.companions);
    const targetCap = desiredCapFor2A(world, pools, world.hero.summonCap);
    const isLoneGolem = pools.activeBranch === 'R';
    const needsRecruit = isLoneGolem ? undeadUnits.length === 0 : usedCap < targetCap;

    // 1. Zero-bone & missing roster -> zero-cost P bone craft restart!
    if (needsRecruit) {
      if (world.hero.secondaryResource < 1) {
        return isReady('P') ? { forcedSlot: 'P', reason: '2a_zero_bone_restart_P' } : null;
      }
      if (isReady('Q')) {
        return { forcedSlot: 'Q', reason: '2a_recruit_undead_Q' };
      }
      return isReady('P') ? { forcedSlot: 'P', reason: '2a_low_mana_bone_P' } : null;
    }

    // 2. Active Sacrifice replacement on T (when enabled and legal sacrifice candidate exists)
    const hasSacrificeRep = world.build.activeSlotReplacements.includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A) && !resolveInheritedTSlotReplacementV43(world);
    if (hasSacrificeRep && isReady('T') && undeadUnits.length > 0) {
      const canSacGolem = pools.awakeningUnlocked || world.build.primaryPoints.T >= 12;
      const candidate = undeadUnits.find((u) => u.role !== 'golem' || canSacGolem);
      if (candidate) {
        return { forcedSlot: 'T', reason: '2a_active_sacrifice_T' };
      }
    }

    // 2b. Default Bone Recast mend when any undead drops below 65% HP
    if (!hasSacrificeRep && isReady('T') && undeadUnits.some((u) => u.life < u.maxLife * 0.65)) {
      return { forcedSlot: 'T', reason: '2a_bone_recast_mend_T' };
    }

    // 3. Keep 1 emergency bone stock in reserve before issuing full-roster Command Order Q
    if (world.hero.secondaryResource < 1 && isReady('P')) {
      return { forcedSlot: 'P', reason: '2a_stock_emergency_bone_P' };
    }
    if (isReady('Q')) {
      return { forcedSlot: 'Q', reason: '2a_full_roster_command_order_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '2a_filler_bone_craft_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
    events: CombatEventV4[],
  ): CreateActionParamsV4 | 'handled_instant' {
    const undeadUnits = world.companions.filter((u) => u.category === 'Undead');
    const usedCap = computeUsedSummonCapacityV4(world.companions);
    const summonCap = world.hero.summonCap;
    const isLoneGolem = pools.activeBranch === 'R';

    const lvlScale = 0.55 + (world.build.level - 1) * 0.032;
    const skillScale = 1 + pools.effectiveSlotLevels.Q * 0.045 + pools.effectiveSlotLevels.U * 0.035;
    const unitScale = Math.max(0.65, lvlScale * skillScale);

    if (slot === 'Q') {
      if (isLoneGolem) {
        if (undeadUnits.length === 0 && world.hero.secondaryResource >= 1) {
          world.hero.secondaryResource -= 1;
          // Excess capacity > 6 converts into bounded golem quality, NEVER spawning a 2nd golem
          const excessCap = Math.max(0, summonCap - 6);
          const qualityScale = (1 + Math.min(0.72, excessCap * 0.12)) * unitScale;
          world.companions.push(
            buildHeroSummonUnitV43(world, {
              uid: `golem_f${world.frame}`,
              category: 'Undead',
              role: 'golem',
              summonCapCost: 6,
              unscaledMaxLife: Math.round(320 * qualityScale),
              unscaledAttackScalar: Math.round(50 * qualityScale),
              baseActionIntervalFrames: 16,
              nextActionDelayFrames: 6,
              pos: { x: 1.5, y: 0 },
            }),
          );
          return 'handled_instant';
        }
      } else {
        const targetCap = desiredCapFor2A(world, pools, summonCap);
        if (usedCap < targetCap && world.hero.secondaryResource >= 1) {
          world.hero.secondaryResource -= 1;
          const remCap = targetCap - usedCap;
          const hasGuard = undeadUnits.some((u) => u.role === 'skeleton_guard');
          const hasMage = undeadUnits.some((u) => u.role === 'skeleton_mage');
          const role = (!hasGuard && remCap >= 2) ? 'skeleton_guard'
            : (!hasMage && remCap >= 2) ? 'skeleton_mage'
            : 'skeleton_warrior';
          const cost = role === 'skeleton_warrior' ? 1 : 2;
          const baseHp = role === 'skeleton_guard' ? 190 : 105;
          const baseAtk = role === 'skeleton_mage' ? 38 : 27;
          const spawnCount = role === 'skeleton_warrior' && remCap >= 2 ? 2 : 1;
          for (let sIdx = 0; sIdx < spawnCount; sIdx++) {
            world.companions.push(
              buildHeroSummonUnitV43(world, {
                uid: sIdx === 0 ? `${role}_f${world.frame}` : `${role}_b_f${world.frame}`,
                category: 'Undead',
                role,
                summonCapCost: cost,
                unscaledMaxLife: Math.round(baseHp * unitScale),
                unscaledAttackScalar: Math.round(baseAtk * unitScale),
                attackElement: role === 'skeleton_mage' ? 'cold' : 'phys',
                baseActionIntervalFrames: 12,
                nextActionDelayFrames: 6,
                pos: { x: 1, y: 0.5 + sIdx * 0.25 },
              }),
            );
          }
          return 'handled_instant';
        }
      }
      // Full roster -> Command Order empowers active undead next swing & deals focus command pulse
      for (const u of undeadUnits) {
        u.nextActionFrame = Math.min(u.nextActionFrame, world.frame + 2);
      }
      return { ...draft, routeMultiplier: draft.routeMultiplier * (pools.awakeningUnlocked ? 1.55 : 1.25) * (1 + pools.effectiveSlotLevels.U * 0.025) };
    }

    if (slot === 'T') {
      const hasSacrificeRep = world.build.activeSlotReplacements.includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A) && !resolveInheritedTSlotReplacementV43(world);
      if (hasSacrificeRep && undeadUnits.length > 0) {
        const canSacGolem = pools.awakeningUnlocked || world.build.primaryPoints.T >= 12;
        const idx = world.companions.findIndex((u) => u.category === 'Undead' && (u.role !== 'golem' || canSacGolem));
        if (idx >= 0) {
          const [sacrificed] = world.companions.splice(idx, 1);
          world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 2);
          const tgt = world.enemies.find((e) => e.life > 0);
          if (tgt) {
            const sacDmg = Math.round((sacrificed.role === 'golem' ? 220 : 110) * unitScale * (world.hero.unitDamageMult || 1));
            applySecondaryDamageV4(world, tgt, sacDmg, 'phys', world.hero.sourcePenetration);
          }
          events.push({
            frame: world.frame,
            eventSeq: world.nextEventSeq++,
            rootId: draft.rootId,
            parentEventId: null,
            kind: 'entity_destroyed',
            actorId: sacrificed.uid,
            detail: 'active_sacrifice',
          });
          return 'handled_instant';
        }
      } else {
        // Default Bone Recast: mend active undead scaling with T level
        const healAmt = Math.round(65 + pools.effectiveSlotLevels.T * 14 + world.build.level * 2);
        for (const u of undeadUnits) u.life = Math.min(u.maxLife, u.life + healAmt);
        return 'handled_instant';
      }
    }
    if (slot === 'P' && world.hero.v41DefenseWired && !pools.slotUnlocked.Q && undeadUnits.length < 2 && world.hero.secondaryResource >= 1) {
      world.hero.secondaryResource -= 1;
      world.companions.push(
        buildHeroSummonUnitV43(world, {
          uid: `skeleton_warrior_f${world.frame}`,
          category: 'Undead',
          role: 'skeleton_warrior',
          summonCapCost: 1,
          unscaledMaxLife: Math.round(105 * unitScale),
          unscaledAttackScalar: Math.round(27 * unitScale),
          attackElement: 'phys',
          baseActionIntervalFrames: 12,
          nextActionDelayFrames: 6,
          pos: { x: 1, y: 0.5 + undeadUnits.length * 0.25 },
        }),
      );
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * (1 + pools.effectiveSlotLevels.U * 0.02) };
  },
};
