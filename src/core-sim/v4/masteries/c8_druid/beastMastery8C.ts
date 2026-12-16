/**
 * PerpetualDusk V4 · 8C 野兽统御 (Beast Mastery)
 * - Cannot go lone-druid; requires zero melee/morph from master
 * - Branch L ('8c_L_same_species_pack'): Same-species Wolf Pack (3+ wolves, species cap 6/3/3/2)
 * - Branch R ('8c_R_multi_species_symbiosis'): Multi-species Wolf(2) + Bear(3) + Raven(1) (+ Vine(1)) symbiosis
 * - Downed beasts stay DOWNED_IN_PLACE occupying summonCap; T ('8c_nature_revive') accelerates revival
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { computeUsedSummonCapacityV4 } from '../../runtime/unitsAndCorpses.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

function ensure8CPackInitialized(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4): void {
  const beasts = world.companions.filter((u) => u.category === 'Beast');
  if (beasts.length > 0) return;
  const cap = world.hero.summonCap;
  const lvlScale = 0.55 + (world.build.level - 1) * 0.032;
  const skillScale = 1 + pools.effectiveSlotLevels.Q * 0.045 + pools.effectiveSlotLevels.U * 0.035;
  const unitScale = Math.max(0.65, lvlScale * skillScale);

  if (pools.activeBranch === 'R') {
    // Multi-species symbiosis: Wolf(2) + Guard Bear(3) + Raven(1) = 6 (+ Vine(1) if cap >= 7)
    const roster: Array<[string, 'wolf' | 'bear' | 'raven' | 'vine', number, number, number]> = [
      ['wolf_sym_1', 'wolf', 2, Math.round(145 * unitScale), Math.round(25 * unitScale)],
      ['bear_sym_1', 'bear', 3, Math.round(310 * unitScale), Math.round(32 * unitScale)],
      ['raven_sym_1', 'raven', 1, Math.round(78 * unitScale), Math.round(16 * unitScale)],
      ['vine_sym_1', 'vine', 1, Math.round(92 * unitScale), Math.round(13 * unitScale)],
    ];
    for (const [uid, role, cost, hp, atk] of roster) {
      if (computeUsedSummonCapacityV4(world.companions) + cost > cap) break;
      world.companions.push({
        uid, category: 'Beast', role, summonCapCost: cost, constructCapCost: 0,
        state: 'ACTIVE', life: hp, maxLife: hp, attackScalar: atk, actionIntervalFrames: 14,
        nextActionFrame: world.frame + 5, reviveEndFrame: null, pos: { x: 1.5, y: 0 },
      });
    }
    return;
  }

  // Branch L (or default): Same-species Hunting Wolf Pack (scales from 1 wolf at Lv.1 0-pt up to species cap 6)
  const maxWolvesByInvest = world.build.level < 10 && pools.effectiveSlotLevels.Q < 3
    ? Math.max(1, 1 + Math.floor(pools.effectiveSlotLevels.Q / 2))
    : 6;
  let wolfIdx = 1;
  while (computeUsedSummonCapacityV4(world.companions) + 2 <= cap && wolfIdx <= maxWolvesByInvest) {
    const hp = Math.round(155 * unitScale);
    const atk = Math.round(27 * unitScale);
    world.companions.push({
      uid: `wolf_pack_${wolfIdx++}`, category: 'Beast', role: 'wolf', summonCapCost: 2, constructCapCost: 0,
      state: 'ACTIVE', life: hp, maxLife: hp, attackScalar: atk, actionIntervalFrames: 13,
      nextActionFrame: world.frame + 4, reviveEndFrame: null, pos: { x: 1.5, y: 0.5 },
    });
  }
}

export const BEAST_MASTERY_8C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '8C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    ensure8CPackInitialized(world, pools);
    const hasDownedBeast = world.companions.some((u) => u.category === 'Beast' && u.state === 'DOWNED_IN_PLACE');
    if (hasDownedBeast && isReady('T')) {
      return { forcedSlot: 'T', reason: '8c_accelerate_beast_revive_T' };
    }
    const target = world.enemies.find((e) => e.life > 0);
    if (target && !target.markedPrey && isReady('P')) {
      return { forcedSlot: 'P', reason: '8c_hunter_mark_P' };
    }
    if (isReady('Q')) {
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
    ensure8CPackInitialized(world, pools);
    const target = world.enemies.find((e) => e.life > 0);

    if (slot === 'T') {
      for (const u of world.companions) {
        if (u.category === 'Beast' && u.state === 'DOWNED_IN_PLACE') {
          u.state = 'ACTIVE';
          u.life = Math.round(u.maxLife * 0.85);
          u.reviveEndFrame = null;
          u.nextActionFrame = world.frame + 3;
          break;
        }
      }
      return 'handled_instant';
    }

    if (slot === 'P') {
      if (target) target.markedPrey = true;
      return draft;
    }

    if (slot === 'Q' && target) {
      const activeBeasts = world.companions.filter((u) => u.category === 'Beast' && u.state === 'ACTIVE');
      const distinctSpecies = new Set(activeBeasts.map((b) => b.role)).size;
      const symbiosisMult = (pools.activeBranch === 'R' && distinctSpecies >= 3) ? 1.35 : 1.0;
      const packMult = (pools.activeBranch === 'L' && activeBeasts.filter((b) => b.role === 'wolf').length >= 3) ? 1.30 : 1.0;
      const awkMult = pools.awakeningUnlocked ? 1.20 : 1.0;
      const uBoost = 1 + pools.effectiveSlotLevels.U * 0.03;

      if (pools.activeBranch === 'R' && distinctSpecies >= 3) {
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + Math.round(18 * uBoost));
      }
      let stampedeSum = 0;
      for (const b of activeBeasts) {
        stampedeSum += b.attackScalar * symbiosisMult * packMult * awkMult * uBoost * (target.markedPrey ? 1.18 : 1.0);
        b.nextActionFrame = Math.min(b.nextActionFrame, world.frame + 3);
      }
      applySecondaryDamageV4(world, target, stampedeSum, 'phys', [0, 0, 0, 0, 0, 0]);
      return 'handled_instant';
    }
    return draft;
  },
};
