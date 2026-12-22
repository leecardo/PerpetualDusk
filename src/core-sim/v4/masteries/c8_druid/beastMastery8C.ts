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
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { ensure8CPackRosterV43 } from '../../runtime/summonSyncV43.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

export const BEAST_MASTERY_8C_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '8C',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    ensure8CPackRosterV43(world, pools);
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
    ensure8CPackRosterV43(world, pools);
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
      const unitMult = world.hero.unitDamageMult || 1;

      if (pools.activeBranch === 'R' && distinctSpecies >= 3) {
        world.hero.life = Math.min(world.hero.maxLife, world.hero.life + Math.round(18 * uBoost));
      }
      let stampedeSum = 0;
      const markResBonus = target.markedPrey ? (1 + evaluateWorldSecondaryPassivesV43(world).resonanceDetail.markedTargetInc) : 1.0;
      for (const b of activeBeasts) {
        const synQ = b.uid !== 'keystone_single_wolf_78' ? pools.slotCrossSynergyMultipliers.Q : 1.0;
        stampedeSum += b.attackScalar * unitMult * symbiosisMult * packMult * awkMult * uBoost * synQ * (target.markedPrey ? 1.18 : 1.0) * markResBonus;
        b.nextActionFrame = Math.min(b.nextActionFrame, world.frame + 3);
      }
      applySecondaryDamageV4(world, target, stampedeSum, 'phys', world.hero.sourcePenetration);
      return 'handled_instant';
    }
    return draft;
  },
};
