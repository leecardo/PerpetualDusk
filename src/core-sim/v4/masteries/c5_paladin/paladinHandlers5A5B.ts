/**
 * PerpetualDusk V4 · Class 5 Paladin Handlers: 5A 神圣祝锤 & 5B 圣盾裁决
 * - 5A: Aura mana reservation (U, scaled by manaReservationEfficiency [0..0.60]), discrete orbiting Blessed Hammers
 * - 5B: Strictly isolated Shield base 'B' (ignores mainHand ED/flat/IAS), L live-armor smite vs R active thorns exit
 */

import type { PrimarySlotIdV4 } from '../../contracts/index.js';
import { computeBoundedLiveArmorHitBonusV4 } from '../../compiler/transmutationDag.js';
import { createNonPaymentResourceRecordV4 } from '../../math/resourceLedger.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import { applySecondaryDamageV4 } from '../../runtime/frameCombatResolution.js';
import type { ActiveActionInstanceV4, CreateActionParamsV4 } from '../../runtime/actionLifecycle.js';
import type { SimBattleWorldV4 } from '../../runtime/frameStepper.js';
import {
  detonatePersistentObjectLossyV4,
  repositionPersistentObjectV4,
  spawnOrMaintainPersistentObjectV4,
} from '../../runtime/persistentObjects.js';
import { applyConvertedSecondaryDamageV43 } from '../secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import type { MasteryTacticsHintV4, PrimaryMasteryRuntimeHandlerV4 } from '../runtimeHandlerTypes.js';

function ensureBaselineAuraReserved(world: SimBattleWorldV4, auraId: string): void {
  if (world.hero.activeAuraId) return;
  const eff = Math.max(0, Math.min(0.60, world.hero.manaReservationEfficiency ?? 0));
  const reserve = Math.floor(world.hero.maxMana * 0.20 * (1 - eff));
  const before = world.hero.mana;
  world.hero.activeAuraId = auraId;
  world.hero.reservedMana = reserve;
  world.hero.mana = Math.min(world.hero.mana, Math.max(0, world.hero.maxMana - reserve));
  world.resourceLedger.push(createNonPaymentResourceRecordV4({
    frame: world.frame, eventSeq: world.nextEventSeq++, resource: 'mana',
    sourceId: auraId, kind: 'reserve_lock', before, after: world.hero.mana, reserved: reserve,
  }));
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
    if (target && hammers.length > 0 && Math.hypot(hammers[0].pos.x - target.x, hammers[0].pos.y - target.y) > 3.5 && isReady('T')) {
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
    if (slot === 'T') {
      for (const h of hammers) {
        repositionPersistentObjectV4(h, { x: target.x, y: target.y }, world.frame, world.terminationsLog);
      }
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
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + (pools.activeBranch === 'R' ? 200 : 125),
        periodFrames: 12, nextTickFrame: world.frame + 12, maxCountGroup: '5a_hammers', maxGroupInstances: cap,
        element: 'magic', basePulseScalar: hammerBase, radius: 4, remainingCharges: null, terminationReason: null,
        sourcePenetration: world.hero.sourcePenetration,
      }, false, world.terminationsLog);
      return 'handled_instant';
    }
    if (slot === 'Q' && pools.activeBranch !== 'R' && hammers.length > 0) {
      let recallSum = 0;
      for (const h of hammers) {
        recallSum += detonatePersistentObjectLossyV4(h, world.frame, true, pools.awakeningUnlocked ? 0.85 : 0.75, world.terminationsLog);
      }
      applyConvertedSecondaryDamageV43(world, target, recallSum, 'magic', world.hero.sourcePenetration);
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
    if (pools.activeBranch === 'R' && isReady('T')) {
      return { forcedSlot: 'T', reason: '5b_active_thorns_outlet_T' };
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
    // Strictly enforce isolated Shield base 'B' on all 5B attacks
    if (slot === 'T' && pools.activeBranch === 'R') {
      // Active Thorns outlet against low-attack-frequency bosses (never fabricates on_damaged!)
      const thornsActiveBonus = computeBoundedLiveArmorHitBonusV4(world.hero.liveArmor, 0.22, 180);
      const tgt = world.enemies.find((e) => e.life > 0);
      if (tgt) applySecondaryDamageV4(world, tgt, Math.round((45 + thornsActiveBonus + pools.effectiveSlotLevels.T * 6) * auraMult), 'phys', world.hero.sourcePenetration);
      if (pools.awakeningUnlocked) world.hero.shield = Math.min(world.hero.maxLife * 0.4, world.hero.shield + 60);
      return 'handled_instant';
    }
    if (slot === 'Q') {
      const stacks = world.hero.secondaryResource;
      world.hero.secondaryResource = 0;
      const armorBonusRatio = computeBoundedLiveArmorHitBonusV4(world.hero.liveArmor, 0.15, 140) / 200;
      const awkBoost = (pools.awakeningUnlocked && pools.activeBranch !== 'R') ? 1.22 : 1.0;
      if (pools.awakeningUnlocked && pools.activeBranch !== 'R') {
        world.hero.shield = Math.min(world.hero.maxLife * 0.4, world.hero.shield + Math.round(32 + world.hero.liveArmor * 0.04));
      }
      return {
        ...draft,
        baseKind: 'B',
        routeMultiplier: draft.routeMultiplier * (1 + 0.18 * stacks + armorBonusRatio) * auraMult * awkBoost,
      };
    }
    return { ...draft, baseKind: 'B', routeMultiplier: draft.routeMultiplier * auraMult };
  },

  onEffectiveSegmentHit(
    world: SimBattleWorldV4,
    _pools: EvaluatedSkillPoolsV4,
    action: ActiveActionInstanceV4,
  ): void {
    if (action.slot === 'P') {
      world.hero.secondaryResource = Math.min(world.hero.secondaryResourceMax, world.hero.secondaryResource + 1);
    }
  },
};
