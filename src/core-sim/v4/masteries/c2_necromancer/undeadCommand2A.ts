/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · Vertical Prototype 3: 2A 亡灵统御 (Undead Command)
 * - Cold restart from 0 Bone Stock + 0 Undead + 0 Mana via master zero-cost P ('2a_bone_craft')
 * - Dual-mode Q ('2a_legion_command'): replenishes missing roster first, switches to Command Order at full cap
 * - Branch L ('2a_L_legion'): Warrior(1) / Guard(2) / Mage(2) mixed legion up to summonCap
 * - Branch R ('2a_R_lone_golem'): Strictly 1 Golem (cost 6, zero skeletons); excess summonCap > 6 converts to bounded quality
 * - T ('2a_recast_or_sac' / 'rep_2a_active_sacrifice'):
 *   - Heal `79 + 14*(effLv-1) + 2*Lv`; Sacrifice usable at `hard.T >= 0` for skeletons, blast scaled by `1 + 0.025*(effLv-1)`
 *   - ◆5: Recast grants Undead 2.5s (63F) 18% DR; Sacrifice refunds +1 extra Bone Stock (+2 -> +3)
 *   - ◆10: Unlocks sacrificing Golem (also unlocked by 30-pt Awakening)
 *   - ◆15: Branch L next 1 Q recruit within 2.5s (63F) costs 0 Bone Stock; Branch R Golem sacrifice refunds 50% Q mana + 3s (75F) 14% maxLife Bone Shield
 */

import type { CombatEventV4, PrimarySlotIdV4 } from '../../contracts/index.js';
import { getV48BalanceSwitches } from '../../foundation/v48BalanceSwitches.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import { buildHeroSummonUnitV43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4 } from '../../runtime/unitsAndCorpses.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';
import { on2ALegionCommanderTacticalReforgeV44 } from '../secondaryAndKeystone/expertiseAndPriorityPairsV44.js';
import { resolveActiveInheritedTSlotMetaV44 } from '../secondaryAndKeystone/resonanceProfilesV44.js';
import {
  compute2ABoneRecastHealV44,
  compute2ASacrificeBlastScaleV44,
  grantTimedTacticalShieldV44,
  refundHeroManaWithLedgerV44,
} from '../tacticalSlotMilestonesV44.js';

export const ACTIVE_SACRIFICE_REPLACEMENT_ID_2A = 'rep_2a_active_sacrifice';

function desiredCapFor2A(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, summonCap: number): number {
  if (pools.activeBranch === 'R') return 6;
  if (world.hero.v41DefenseWired) return summonCap;
  return Math.min(summonCap, Math.max(4, world.hero.desiredSummonCapUsed || 6));
}

function execute2ATacticalSlotV44(
  world: SimBattleWorldV4,
  pools: EvaluatedSkillPoolsV4,
  draft: CreateActionParamsV4,
  events: CombatEventV4[],
  unitScale: number,
  isLoneGolem: boolean,
): 'handled_instant' {
  const undeadUnits = world.companions.filter((u) => u.category === 'Undead');
  const effT = Math.max(1, pools.effectiveSlotLevels.T);
  const tier = pools.tacticalMilestoneTier;
  const hasSacrificeRep =
    world.build.activeSlotReplacements.includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A) &&
    !resolveActiveInheritedTSlotMetaV44(world.build);

  if (hasSacrificeRep && undeadUnits.length > 0) {
    const canSacGolem = pools.awakeningUnlocked || tier >= 10;
    const idx = world.companions.findIndex((u) => u.category === 'Undead' && (u.role !== 'golem' || canSacGolem));
    if (idx >= 0) {
      const [sacrificed] = world.companions.splice(idx, 1);
      const boneRefund = tier >= 5 ? 3 : 2;
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + boneRefund);
      const tgt = world.enemies.find((e) => e.life > 0);
      if (tgt) {
        const sacScale = compute2ASacrificeBlastScaleV44(effT);
        const sacDmg = Math.round((sacrificed.role === 'golem' ? 220 : 110) * unitScale * (world.hero.unitDamageMult || 1) * sacScale);
        applySecondaryDamageV4(world, tgt, sacDmg, 'phys', world.hero.sourcePenetration);
      }
      if (tier >= 15 && isLoneGolem && sacrificed.role === 'golem') {
        refundHeroManaWithLedgerV44(world, 8, '2a_lone_golem_sac_refund');
        grantTimedTacticalShieldV44(world, Math.round(world.hero.maxLife * 0.14), 75);
      } else if (tier >= 15 && !isLoneGolem) {
        world.hero.free2ARecruitBoneUntilFrame = world.frame + 63;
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
  }

  if (getV48BalanceSwitches().r3Undead2ALSoloBossCommand28Pct) {
    world.hero.undead2ACommandWindowEndFrameV48 = world.frame + 125;
  }
  on2ALegionCommanderTacticalReforgeV44(world, pools, unitScale, isLoneGolem);
  const healAmt = compute2ABoneRecastHealV44(effT, world.build.level);
  for (const u of undeadUnits) {
    u.life = Math.min(u.maxLife, u.life + healAmt);
    if (tier >= 5) {
      u.damageReductionRatio = 0.18;
      u.damageReductionEndFrame = world.frame + 63;
    }
  }
  return 'handled_instant';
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
    const freeLegionRecruit = !isLoneGolem && (world.hero.free2ARecruitBoneUntilFrame ?? 0) > world.frame;

    if (needsRecruit) {
      if (!freeLegionRecruit && world.hero.secondaryResource < 1) {
        return isReady('P') ? { forcedSlot: 'P', reason: '2a_zero_bone_restart_P' } : null;
      }
      if (isReady('Q')) {
        return { forcedSlot: 'Q', reason: '2a_recruit_undead_Q' };
      }
      return isReady('P') ? { forcedSlot: 'P', reason: '2a_low_mana_bone_P' } : null;
    }

    const hasSacrificeRep =
      world.build.activeSlotReplacements.includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A) &&
      !resolveActiveInheritedTSlotMetaV44(world.build);
    if (hasSacrificeRep && isReady('T') && undeadUnits.length > 0) {
      const canSacGolem = pools.awakeningUnlocked || pools.tacticalMilestoneTier >= 10;
      const candidate = undeadUnits.find((u) => u.role !== 'golem' || canSacGolem);
      if (candidate) {
        return { forcedSlot: 'T', reason: '2a_active_sacrifice_T' };
      }
    }

    const wantLegionChargeT = !hasSacrificeRep && world.build.secondary.kind === 'dual_class'
      && world.build.secondary.secondaryMasteryId === '4C' && pools.keystoneActive
      && (world.hero.pending2ALegionChargeMult ?? 1) <= 1;
    if (!hasSacrificeRep && isReady('T') && (wantLegionChargeT || undeadUnits.some((u) => u.life < u.maxLife * 0.65))) {
      return { forcedSlot: 'T', reason: '2a_bone_recast_mend_T' };
    }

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
        const freeRecruit = (world.hero.free2ARecruitBoneUntilFrame ?? 0) > world.frame;
        if (usedCap < targetCap && (freeRecruit || world.hero.secondaryResource >= 1)) {
          if (freeRecruit) world.hero.free2ARecruitBoneUntilFrame = 0;
          else world.hero.secondaryResource -= 1;
          const remCap = targetCap - usedCap;
          const hasGuard = undeadUnits.some((u) => u.role === 'skeleton_guard');
          const hasMage = undeadUnits.some((u) => u.role === 'skeleton_mage');
          const loneBossFastRecruit = getV48BalanceSwitches().r3Undead2ALSoloBossCommand28Pct && Boolean(world.hero.v41DefenseWired) &&
            world.enemies.filter((e) => e.life > 0).length === 1 && Boolean(world.enemies.find((e) => e.life > 0)?.isEliteOrBoss);
          const plan: Array<'skeleton_guard' | 'skeleton_mage' | 'skeleton_warrior'> = [];
          let leftCap = remCap;
          if (loneBossFastRecruit) {
            if (!hasGuard && leftCap >= 2) { plan.push('skeleton_guard'); leftCap -= 2; }
            if (!hasMage && leftCap >= 2) { plan.push('skeleton_mage'); leftCap -= 2; }
            while (leftCap >= 1 && plan.length < 4) { plan.push('skeleton_warrior'); leftCap -= 1; }
            world.hero.undead2ACommandWindowEndFrameV48 = world.frame + 125;
          } else {
            const r0 = (!hasGuard && leftCap >= 2) ? 'skeleton_guard' : (!hasMage && leftCap >= 2) ? 'skeleton_mage' : 'skeleton_warrior';
            plan.push(r0);
            if (r0 === 'skeleton_warrior' && leftCap >= 2) plan.push('skeleton_warrior');
          }
          for (let sIdx = 0; sIdx < plan.length; sIdx++) {
            const role = plan[sIdx];
            const cost = role === 'skeleton_warrior' ? 1 : 2;
            const baseHp = role === 'skeleton_guard' ? 190 : 105;
            const baseAtk = role === 'skeleton_mage' ? 38 : 27;
            world.companions.push(
              buildHeroSummonUnitV43(world, {
                uid: sIdx === 0 ? `${role}_f${world.frame}` : `${role}_${sIdx}_f${world.frame}`,
                category: 'Undead',
                role,
                summonCapCost: cost,
                unscaledMaxLife: Math.round(baseHp * unitScale),
                unscaledAttackScalar: Math.round(baseAtk * unitScale),
                attackElement: role === 'skeleton_mage' ? 'cold' : 'phys',
                baseActionIntervalFrames: getV48BalanceSwitches().withdrawn2ALSkeletonInterval11F ? 11 : 12,
                nextActionDelayFrames: loneBossFastRecruit ? 3 : 6,
                pos: { x: 1, y: 0.5 + sIdx * 0.25 },
              }),
            );
          }
          return 'handled_instant';
        }
      }
      const sw2ABoss = getV48BalanceSwitches().r3Undead2ALSoloBossCommand28Pct && Boolean(world.hero.v41DefenseWired) &&
        !isLoneGolem && world.enemies.filter((e) => e.life > 0).length === 1 && Boolean(world.enemies.find((e) => e.life > 0)?.isEliteOrBoss);
      if (getV48BalanceSwitches().r3Undead2ALSoloBossCommand28Pct) {
        world.hero.undead2ACommandWindowEndFrameV48 = world.frame + 125;
      }
      for (const u of undeadUnits) {
        u.nextActionFrame = Math.min(u.nextActionFrame, world.frame + (sw2ABoss ? 1 : 2));
      }
      return { ...draft, routeMultiplier: draft.routeMultiplier * (pools.awakeningUnlocked ? 1.55 : 1.25) * (1 + pools.effectiveSlotLevels.U * 0.025) * (sw2ABoss ? 1.38 : 1) };
    }

    if (slot === 'T') {
      return execute2ATacticalSlotV44(world, pools, draft, events, unitScale, isLoneGolem);
    }

    if (slot === 'P' && !isLoneGolem && world.hero.v41DefenseWired && !pools.slotUnlocked.Q && undeadUnits.length < 2 && world.hero.secondaryResource >= 1) {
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
