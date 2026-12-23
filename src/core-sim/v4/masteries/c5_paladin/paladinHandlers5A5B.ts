/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Class 5 Paladin Handlers: 5A 神圣祝锤 & 5B 圣盾裁决
 * - Mutual-exclusion single active aura reservation (<= 1 active aura; re-activating same aura does not double-deduct)
 * - 5A: T ('5a_sanctum_shift') locked on 0 hammers in auto-tactics; emits single combined Holy Ring pulse,
 *   ◆5 +30F hammer lifetime (1x, capped), ◆10 -25F CD & free next P, ◆15 next 3 hammer pulses 12F -> 10F.
 * - 5B: Strictly uses isolated Shield base 'B'; T ('5b_bastion_guard') L +18%+1%/lv armor vs R Active Thorns splash,
 *   ◆5 +1 Verdict, ◆10 L next Q +16% / R -25F CD, ◆15 2.5s 12% maxLife Holy Shield & +8% all elem res.
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeBoundedLiveArmorHitBonusV4 } from '../../compiler/transmutationDag.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import {
  detonatePersistentObjectLossyV4,
  extendPersistentObjectLifetimeOnceV44,
  repositionPersistentObjectV4,
  spawnOrMaintainPersistentObjectV4,
} from '../../runtime/persistentObjects.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import { on5ATempestPilgrimHammerActionV44 } from '../secondaryAndKeystone/expertiseAndPriorityPairsV44.js';
import { matchesPersistentKindForResonanceV44 } from '../secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateWorldSecondaryPassivesV43 } from '../secondaryAndKeystone/secondaryRuntimeBridge.js';
import {
  compute5ASanctumPulseRatioV44,
  compute5BLeftArmorBonusPctV44,
  grantTimedTacticalShieldV44,
  resolveEffectiveHeroLiveArmorV44,
} from '../tacticalSlotMilestonesV44.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

function ensureBaselineAuraReserved(world: SimBattleWorldV4, auraId: string): void {
  const eff = Math.max(0, Math.min(0.60, world.hero.manaReservationEfficiency ?? 0));
  const reserve = Math.floor(world.hero.maxMana * 0.20 * (1 - eff));
  if (world.hero.activeAuraId === auraId) {
    world.hero.reservedMana = reserve;
    world.hero.mana = Math.min(world.hero.mana, Math.max(0, world.hero.maxMana - reserve));
    return;
  }
  world.hero.activeAuraId = auraId;
  world.hero.reservedMana = reserve;
  world.hero.mana = Math.min(world.hero.mana, Math.max(0, world.hero.maxMana - reserve));
}

export const BLESSED_HAMMER_5A_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '5A',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (!world.hero.activeAuraId && isReady('U')) {
      return { forcedSlot: 'U', reason: '5a_lock_blessed_aura_U' };
    }
    const hammers = world.persistentObjects.filter((o) => o.kind === 'hammer' && o.terminationReason === null);
    const cap = pools.activeBranch === 'R' ? 5 : 3;
    const target = world.enemies.find((e) => e.life > 0);
    const drifted = Boolean(target && hammers.length > 0 && Math.hypot(hammers[0].pos.x - target.x, hammers[0].pos.y - target.y) > 3.5);
    const wantExtendOrPulse = hammers.length >= 2 && (
      (pools.tacticalMilestoneTier >= 5 && hammers.some((h) => !h.extendedOnce && h.endFrame - world.frame <= 80)) ||
      (pools.tacticalMilestoneTier >= 10 && (world.hero.pending5AFreeForgeCount ?? 0) === 0)
    );
    if (target && hammers.length > 0 && (drifted || wantExtendOrPulse) && isReady('T')) {
      return { forcedSlot: 'T', reason: '5a_sanctum_shift_T' };
    }
    if (hammers.length < cap && isReady('P')) {
      return { forcedSlot: 'P', reason: '5a_forge_hammer_P' };
    }
    if (pools.activeBranch !== 'R' && hammers.length >= 2 && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '5a_swift_recall_hammers_Q' };
    }
    if (isReady('Q')) return { forcedSlot: 'Q', reason: '5a_sanctum_pulse_Q' };
    return isReady('P') ? { forcedSlot: 'P', reason: '5a_forge_hammer_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    if (slot === 'U') {
      ensureBaselineAuraReserved(world, '5a_aura_concentration');
      return 'handled_instant';
    }
    const target = world.enemies.find((e) => e.life > 0);
    if (!target) return draft;
    const hammers = world.persistentObjects.filter((o) => o.kind === 'hammer' && o.terminationReason === null);

    const auraMult = world.hero.activeAuraId === '5a_aura_concentration'
      ? (1.14 + pools.effectiveSlotLevels.U * 0.025)
      : 1.0;
    const awkMult = pools.awakeningUnlocked ? 1.22 : 1.0;
    const initLife = pools.activeBranch === 'R' ? 200 : 125;

    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      if (tier >= 10) world.hero.pending5AFreeForgeCount = 1;
      for (const h of hammers) {
        repositionPersistentObjectV4(h, { x: target.x, y: target.y }, world.frame, world.terminationsLog);
        if (tier >= 5) extendPersistentObjectLifetimeOnceV44(h, world.frame, 30, initLife);
        if (tier >= 15) {
          h.fastPeriodPulsesRemaining = 3;
          h.fastPeriodFrames = 10;
        }
      }
      if (hammers.length > 0) {
        const singlePulse = hammers[0].basePulseScalar;
        const ringRatio = compute5ASanctumPulseRatioV44(pools.effectiveSlotLevels.T, hammers.length);
        const passives = evaluateWorldSecondaryPassivesV43(world);
        const hammerResMult = matchesPersistentKindForResonanceV44(passives.activeResonanceId, 'hammer')
          ? passives.resonanceFieldPulseMult
          : 1;
        const fieldInc = 1 + (world.hero.combatEffects?.fieldAndConstructInc ?? 0);
        const rawRing = singlePulse * ringRatio * hammerResMult * fieldInc;
        for (const e of world.enemies) {
          if (e.life <= 0 || Math.hypot(e.x - target.x, e.y - target.y) > 4.5) continue;
          applyConvertedSecondaryDamageV43(world, e, rawRing, 'magic', world.hero.sourcePenetration);
        }
      }
      on5ATempestPilgrimHammerActionV44(world, pools, 'T', target, hammers[0]?.basePulseScalar ?? 40);
      return 'handled_instant';
    }
    if (slot === 'P') {
      const cap = pools.activeBranch === 'R' ? 5 : 3;
      const magicInc = 1 + (world.hero.globalIncByElement?.[5] ?? 0);
      const magicFlat = world.hero.spellAddedFlat?.[5] ?? 0;
      const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.0) / 1.0);
      const hammerBase = (40 + 2.55 * world.build.level + pools.effectiveSlotLevels.P * 6.5 + magicFlat * 1.0) * magicInc * routeScale * auraMult * awkMult;
      spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
        uid: `hammer_f${world.frame}`, kind: 'hammer', ownerId: 'hero', carrierId: null,
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + initLife,
        initialLifetimeFrames: initLife, periodFrames: 12, nextTickFrame: world.frame + 12,
        maxCountGroup: '5a_hammers', maxGroupInstances: cap,
        element: 'magic', basePulseScalar: hammerBase, radius: 4, remainingCharges: null, terminationReason: null,
        sourcePenetration: world.hero.sourcePenetration,
      }, false, world.terminationsLog);
      on5ATempestPilgrimHammerActionV44(world, pools, 'P', target, hammerBase);
      return 'handled_instant';
    }
    if (slot === 'Q' && pools.activeBranch !== 'R' && hammers.length > 0) {
      let recallSum = 0;
      for (const h of hammers) {
        recallSum += detonatePersistentObjectLossyV4(h, world.frame, true, pools.awakeningUnlocked ? 0.85 : 0.75, world.terminationsLog);
      }
      const passives = evaluateWorldSecondaryPassivesV43(world);
      const hammerResMult = matchesPersistentKindForResonanceV44(passives.activeResonanceId, 'hammer')
        ? passives.resonanceFieldPulseMult
        : 1;
      const fieldInc = 1 + (world.hero.combatEffects?.fieldAndConstructInc ?? 0);
      const scaledRecall = recallSum * fieldInc * pools.pqCrossSynergyMult.Q * hammerResMult * passives.resonanceDetonateMult;
      applyConvertedSecondaryDamageV43(world, target, scaledRecall, 'magic', world.hero.sourcePenetration);
    }
    return { ...draft, routeMultiplier: draft.routeMultiplier * auraMult * awkMult };
  },
};

export const AEGIS_VERDICT_5B_HANDLER: PrimaryMasteryRuntimeHandlerV4 = {
  masteryId: '5B',

  decideTacticsOverride(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    isReady: (slot: PrimarySlotIdV4) => boolean,
  ): MasteryTacticsHintV4 | null {
    if (!world.hero.activeAuraId && isReady('U')) {
      return { forcedSlot: 'U', reason: '5b_holy_thorns_aura_U' };
    }
    const wantBastionL = pools.activeBranch !== 'R' && (world.hero.bastion5BArmorEndFrame ?? 0) <= world.frame;
    if ((pools.activeBranch === 'R' || wantBastionL) && isReady('T')) {
      return { forcedSlot: 'T', reason: pools.activeBranch === 'R' ? '5b_active_thorns_outlet_T' : '5b_bastion_guard_T' };
    }
    if (world.hero.secondaryResource >= 2 && isReady('Q')) {
      return { forcedSlot: 'Q', reason: '5b_verdict_smite_Q' };
    }
    return isReady('P') ? { forcedSlot: 'P', reason: '5b_shield_bash_P' } : null;
  },

  customizeActionCreate(
    world: SimBattleWorldV4,
    pools: EvaluatedSkillPoolsV4,
    slot: PrimarySlotIdV4,
    draft: CreateActionParamsV4,
  ): CreateActionParamsV4 | 'handled_instant' {
    if (slot === 'U') {
      ensureBaselineAuraReserved(world, '5b_aura_bastion_thorns');
      world.hero.shieldBlockChance = Math.min(0.75, Math.max(world.hero.shieldBlockChance, 0.35) + 0.08 + pools.effectiveSlotLevels.U * 0.01);
      return 'handled_instant';
    }
    const auraMult = world.hero.activeAuraId === '5b_aura_bastion_thorns'
      ? (1.12 + pools.effectiveSlotLevels.U * 0.026)
      : 1.0;
    if (slot === 'T') {
      const tier = pools.tacticalMilestoneTier;
      if (tier >= 5) {
        world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
      }
      if (tier >= 15) {
        grantTimedTacticalShieldV44(world, world.hero.maxLife * 0.12, 63);
        world.hero.temp5BAllElemResEndFrame = world.frame + 63;
      }
      if (pools.activeBranch === 'R') {
        const effArmor = resolveEffectiveHeroLiveArmorV44(world);
        const thornsActiveBonus = computeBoundedLiveArmorHitBonusV4(effArmor, 0.22, 180);
        const secP = evaluateWorldSecondaryPassivesV43(world);
        const shieldCarrierPhys = (world.hero.equippedShieldPhys + (world.hero.shieldFlat?.[0] ?? 0))
          * (1 + Math.max(0, world.hero.equippedShieldLocalEd ?? 0)) * 0.85;
        const physInc = 1 + Math.max(0, world.hero.globalIncByElement?.[0] ?? 0);
        const routeScale = Math.max(0.1, (draft.routeMultiplier || 1.0) / 1.0);
        const rawThorns = (45 + secP.transmutedThornsBaseFlat + shieldCarrierPhys + thornsActiveBonus + pools.effectiveSlotLevels.T * 6)
          * physInc * auraMult * routeScale * secP.resonanceThornsMult;
        const tgt = world.enemies.find((e) => e.life > 0);
        if (tgt) {
          for (const e of world.enemies) {
            if (e.life <= 0 || Math.hypot(e.x - tgt.x, e.y - tgt.y) > 4.5) continue;
            const splash = e.id === tgt.id ? 1.0 : 0.75;
            applyConvertedSecondaryDamageV43(world, e, rawThorns * splash, 'phys', world.hero.sourcePenetration);
          }
        }
        if (pools.awakeningUnlocked) world.hero.shield = Math.min(world.hero.maxLife * 0.4, world.hero.shield + 60);
        return 'handled_instant';
      }
      world.hero.bastion5BArmorBonusPct = compute5BLeftArmorBonusPctV44(pools.effectiveSlotLevels.T);
      world.hero.bastion5BArmorEndFrame = world.frame + 75;
      if (tier >= 10) world.hero.pending5BLeftQArmorPierceMult = 1.16;
      return 'handled_instant';
    }
    if (slot === 'Q') {
      const stacks = world.hero.secondaryResource;
      world.hero.secondaryResource = 0;
      const effArmor = resolveEffectiveHeroLiveArmorV44(world);
      const armorBonusRatio = computeBoundedLiveArmorHitBonusV4(effArmor, 0.15, 140) / 200;
      const awkBoost = (pools.awakeningUnlocked && pools.activeBranch !== 'R') ? 1.22 : 1.0;
      const leftTacMult = pools.activeBranch !== 'R' && (world.hero.pending5BLeftQArmorPierceMult ?? 0) > 1
        ? world.hero.pending5BLeftQArmorPierceMult!
        : 1.0;
      world.hero.pending5BLeftQArmorPierceMult = 0;
      if (pools.awakeningUnlocked && pools.activeBranch !== 'R') {
        world.hero.shield = Math.min(world.hero.maxLife * 0.4, world.hero.shield + Math.round(32 + effArmor * 0.04));
      }
      return {
        ...draft,
        baseKind: 'B',
        routeMultiplier: draft.routeMultiplier * (1 + 0.18 * stacks + armorBonusRatio) * auraMult * awkBoost * leftTacMult,
      };
    }
    return { ...draft, baseKind: 'B', routeMultiplier: draft.routeMultiplier * auraMult };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    _pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
    target,
  ): void {
    const isPrimaryHit = !action.targetId || action.targetId === target.id;
    if (action.slot === 'P' && isPrimaryHit) {
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
    }
  },
};
