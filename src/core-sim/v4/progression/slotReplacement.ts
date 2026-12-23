/**
 * PerpetualDusk V4.4 (`v4.4.0.1`) · Single-Slot Unique Replacement & Town Respec State Conservation
 * Enforces conflict rejection (never silent overwrite), P<->Q cross-synergy projection,
 * dual-source zero-double-soft replaced T-slot multipliers, and zero-exploit town respec invariants.
 */

import type {
  CharacterBuildSpecV4,
  EntityCategoryV4,
  MasteryDefinitionV4,
  PersistentTerminationReasonV4,
  PrimarySlotIdV4,
  SimRuntimeStateV4,
  SkillSlotSpecV4,
  SlotReplacementSpecV4,
} from '../contracts/index.js';
import { INHERITED_T_REPLACEMENT_METAS_V44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import {
  computeReplacedTacticalSlotModifiersV44,
  evaluateSkillPoolsV4,
  skillLevelGrowthMultiplierV4,
} from './skillPools.js';

export interface SlotReplacementConflictV4 {
  readonly slot: PrimarySlotIdV4;
  readonly conflictingReplacementIds: readonly string[];
  readonly remediationHint: string;
}

export interface ResolvedSlotActionV4 {
  readonly slot: PrimarySlotIdV4;
  readonly isReplaced: boolean;
  readonly replacementId?: string;
  readonly skill: SkillSlotSpecV4;
  readonly primaryNumericalMultiplier: number;
  readonly inheritanceMechanismTier: 0 | 1 | 5 | 10 | 15;
  readonly deactivatedLegacyNotes: readonly string[];
}

export interface SlotReplacementResolutionResultV4 {
  readonly ok: boolean;
  readonly conflicts: readonly SlotReplacementConflictV4[];
  readonly resolvedSlots?: Readonly<Record<PrimarySlotIdV4, ResolvedSlotActionV4>>;
}

export function resolveSlotReplacementsV4(
  mastery: MasteryDefinitionV4,
  requestedReplacements: readonly SlotReplacementSpecV4[],
  build: CharacterBuildSpecV4,
): SlotReplacementResolutionResultV4 {
  const bySlot = new Map<PrimarySlotIdV4, SlotReplacementSpecV4[]>();
  for (const rep of requestedReplacements) {
    const list = bySlot.get(rep.targetSlot) ?? [];
    list.push(rep);
    bySlot.set(rep.targetSlot, list);
  }

  const conflicts: SlotReplacementConflictV4[] = [];
  for (const [slot, list] of bySlot.entries()) {
    if (list.length > 1) {
      const ids = list.map((r) => r.replacementId);
      conflicts.push({
        slot,
        conflictingReplacementIds: ids,
        remediationHint: `槽位 ${slot} 同时启用了多项动作替换（${ids.join(', ')}），请先取消冲突的替换项`,
      });
    }
  }
  if (conflicts.length > 0) {
    return { ok: false, conflicts };
  }

  const pools = evaluateSkillPoolsV4(build);
  const resolvedSlots = {} as Record<PrimarySlotIdV4, ResolvedSlotActionV4>;

  for (const slot of ['P', 'Q', 'T', 'U'] as const) {
    const rep = bySlot.get(slot)?.[0];
    if (!rep) {
      const crossSynergy = slot === 'P' || slot === 'Q' ? pools.pqCrossSynergyMult[slot] : 1;
      resolvedSlots[slot] = {
        slot,
        isReplaced: false,
        skill: mastery.slots[slot],
        primaryNumericalMultiplier: Math.round(pools.slotGrowthMultipliers[slot] * crossSynergy * 10000) / 10000,
        inheritanceMechanismTier: 0,
        deactivatedLegacyNotes: [],
      };
    } else {
      const isInheritedTactic = Boolean(INHERITED_T_REPLACEMENT_METAS_V44[rep.replacementId]);
      const effLvl = pools.slotUnlocked[slot] ? 1 + Math.max(0, Math.floor(build.primaryPoints[slot])) : 0;
      const primaryMult = isInheritedTactic
        ? (pools.slotUnlocked[slot] ? computeReplacedTacticalSlotModifiersV44(build.primaryPoints[slot]).tacticalHardMult : 0)
        : skillLevelGrowthMultiplierV4(effLvl);
      resolvedSlots[slot] = {
        slot,
        isReplaced: true,
        replacementId: rep.replacementId,
        skill: rep.replacedSkill,
        primaryNumericalMultiplier: primaryMult,
        inheritanceMechanismTier: isInheritedTactic ? pools.inheritanceMilestoneTier : 0,
        deactivatedLegacyNotes: [
          `原槽位 ${slot} 动作 [${mastery.slots[slot].skillId}] 及其专属旧分支/不兼容觉醒修饰已停用，不与替换动作叠加`,
        ],
      };
    }
  }

  return { ok: true, conflicts: [], resolvedSlots };
}

export interface ActiveFieldUnitSummaryV4 {
  readonly entityUid: string;
  readonly category: EntityCategoryV4;
  readonly sourceTag: 'primary_summon' | 'secondary_inheritance' | 'keystone_single_wolf' | 'mercenary' | 'construct';
  readonly capacityCost: number;
}

export interface DismissedEntityRecordV4 {
  readonly entityUid: string;
  readonly terminationReason: PersistentTerminationReasonV4;
  readonly deathRewardGranted: false;
}

export interface TownRespecOutcomeV4 {
  readonly ok: boolean;
  readonly errorCode?: 'OUT_OF_TOWN_LOCKED' | 'PRIMARY_CLASS_IMMUTABLE';
  readonly nextBuild?: CharacterBuildSpecV4;
  readonly nextRuntime?: SimRuntimeStateV4;
  readonly retainedEntities?: readonly ActiveFieldUnitSummaryV4[];
  readonly dismissedEntities?: readonly DismissedEntityRecordV4[];
}

export function applyTownRespecConservationV4(params: {
  readonly prevBuild: CharacterBuildSpecV4;
  readonly nextBuild: CharacterBuildSpecV4;
  readonly prevRuntime: SimRuntimeStateV4;
  readonly nextMaxLife: number;
  readonly nextMaxMana: number;
  readonly nextReservedMana: number;
  readonly nextSummonCap: number;
  readonly activeUnits: readonly ActiveFieldUnitSummaryV4[];
  readonly inExpedition: boolean;
}): TownRespecOutcomeV4 {
  if (params.inExpedition) {
    return { ok: false, errorCode: 'OUT_OF_TOWN_LOCKED' };
  }
  if (params.prevBuild.primaryClassId !== params.nextBuild.primaryClassId) {
    return { ok: false, errorCode: 'PRIMARY_CLASS_IMMUTABLE' };
  }

  const prevPools = evaluateSkillPoolsV4(params.prevBuild);
  const nextPools = evaluateSkillPoolsV4(params.nextBuild);
  const primaryIdentityChanged =
    params.prevBuild.primaryMasteryId !== params.nextBuild.primaryMasteryId ||
    params.prevBuild.branchChoice !== params.nextBuild.branchChoice;
  const secondaryIdentityChanged =
    params.prevBuild.secondary.kind !== params.nextBuild.secondary.kind ||
    params.prevBuild.secondary.secondaryMasteryId !== params.nextBuild.secondary.secondaryMasteryId ||
    params.prevBuild.secondary.inheritanceChoiceId !== params.nextBuild.secondary.inheritanceChoiceId;

  const retained: ActiveFieldUnitSummaryV4[] = [];
  const dismissed: DismissedEntityRecordV4[] = [];
  let usedSummonCap = 0;

  for (const unit of params.activeUnits) {
    if (unit.category === 'Mercenary') {
      retained.push(unit);
      continue;
    }
    const revokedPrimary = primaryIdentityChanged && unit.sourceTag !== 'keystone_single_wolf' && unit.sourceTag !== 'secondary_inheritance';
    const revokedWolf = unit.sourceTag === 'keystone_single_wolf' &&
      (prevPools.singleWolfEntityActive && !nextPools.singleWolfEntityActive);
    const revokedSecInh = unit.sourceTag === 'secondary_inheritance' &&
      (secondaryIdentityChanged || nextPools.inheritanceMilestoneTier === 0);

    if (revokedPrimary || revokedWolf || revokedSecInh) {
      dismissed.push({ entityUid: unit.entityUid, terminationReason: 'system_cleanup', deathRewardGranted: false });
      continue;
    }
    if (unit.category === 'Beast' || unit.category === 'Undead') {
      if (usedSummonCap + unit.capacityCost > params.nextSummonCap) {
        dismissed.push({ entityUid: unit.entityUid, terminationReason: 'cap_eviction', deathRewardGranted: false });
        continue;
      }
      usedSummonCap += unit.capacityCost;
    }
    retained.push(unit);
  }

  const clampedMaxLife = Math.max(1, params.nextMaxLife);
  const clampedMaxMana = Math.max(0, params.nextMaxMana);
  const clampedReserved = Math.min(clampedMaxMana, Math.max(0, params.nextReservedMana));
  const usableMaxMana = Math.max(0, clampedMaxMana - clampedReserved);

  const nextRuntime: SimRuntimeStateV4 = {
    ...params.prevRuntime,
    maxLife: clampedMaxLife,
    life: Math.min(params.prevRuntime.life, clampedMaxLife),
    maxMana: clampedMaxMana,
    reservedMana: clampedReserved,
    mana: Math.min(params.prevRuntime.mana, usableMaxMana),
    skillCooldownEndFrames: { ...params.prevRuntime.skillCooldownEndFrames },
    triggerIcdEndFrames: { ...params.prevRuntime.triggerIcdEndFrames },
    triggerWindowFrames: [...params.prevRuntime.triggerWindowFrames],
    ...(params.prevRuntime.potionCooldownEndFrames
      ? { potionCooldownEndFrames: { ...params.prevRuntime.potionCooldownEndFrames } }
      : {}),
    ...(params.prevRuntime.downedEntityReviveEndFrames
      ? { downedEntityReviveEndFrames: { ...params.prevRuntime.downedEntityReviveEndFrames } }
      : {}),
  };

  return {
    ok: true,
    nextBuild: params.nextBuild,
    nextRuntime,
    retainedEntities: retained,
    dismissedEntities: dismissed,
  };
}
