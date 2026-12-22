/**
 * PerpetualDusk V4.4 · Single-Slot Unique Replacement, 7 Cross-Class T-Slot Dual-Source Specs & Town Respec Conservation
 * Enforces conflict rejection (incl. 2A sacrifice vs inherited T-slot mutual exclusion) and zero soft-point double-dipping.
 */

import type {
  BaseKindV4,
  CharacterBuildSpecV4,
  ElementV4,
  EntityCategoryV4,
  MasteryDefinitionV4,
  MasteryIdV4,
  PersistentTerminationReasonV4,
  PrimarySlotIdV4,
  SimRuntimeStateV4,
  SkillSlotSpecV4,
  SlotReplacementSpecV4,
  TimeDomainV4,
} from '../contracts/index.js';
import {
  computeReplacementFinalCooldownFramesV44,
  computeTacticalReplacementHardCdrV44,
  computeTacticalReplacementHardMultV44,
  evaluateSkillPoolsV4,
  skillLevelGrowthMultiplierV4,
  type SoftSkillBonusesV4,
} from './skillPools.js';

export interface InheritedTSlotCanonicalMetaV44 {
  readonly choiceId: string;
  readonly sourceMasteryId: MasteryIdV4;
  readonly label: string;
  readonly baseKind: BaseKindV4;
  readonly nativeElement: ElementV4;
  readonly timeDomain: TimeDomainV4;
  readonly baseFrames: number;
  readonly baseCooldownFrames: number;
  readonly manaCost: number;
  readonly tags: readonly string[];
}

function makeInheritedTSlotSpec(meta: InheritedTSlotCanonicalMetaV44): SlotReplacementSpecV4 {
  return {
    replacementId: meta.choiceId,
    targetSlot: 'T',
    sourceId: meta.sourceMasteryId,
    replacedSkill: {
      skillId: meta.choiceId,
      slot: 'T',
      label: meta.label,
      timeDomain: meta.timeDomain,
      baseFrames: meta.baseFrames,
      baseCooldownFrames: meta.baseCooldownFrames,
      manaCost: meta.manaCost,
      payMode: 'startup',
      interruptibleFrames: true,
      allowMidSequenceRetarget: false,
      components: [
        {
          componentId: `${meta.choiceId}_main`,
          baseKind: meta.baseKind,
          nativeElement: meta.nativeElement,
          routeMultiplier: 1.22,
          effectiveness: 1.0,
          segmentWeight: 1.0,
          tags: meta.tags,
        },
      ],
    },
  };
}

export const INHERITED_T_SLOT_METAS_V44: Readonly<Record<string, InheritedTSlotCanonicalMetaV44>> = Object.freeze({
  '1b_inh_bipolar': {
    choiceId: '1b_inh_bipolar', sourceMasteryId: '1B', label: '双极调和',
    baseKind: 'S', nativeElement: 'cold', timeDomain: 'cast_fcr', baseFrames: 12, baseCooldownFrames: 125, manaCost: 12,
    tags: ['inherited_tactic', 'spell', 'aoe'],
  },
  '2b_inh_toxin_extract': {
    choiceId: '2b_inh_toxin_extract', sourceMasteryId: '2B', label: '毒素萃取',
    baseKind: 'S', nativeElement: 'poison', timeDomain: 'cast_fcr', baseFrames: 13, baseCooldownFrames: 125, manaCost: 12,
    tags: ['inherited_tactic', 'spell', 'aoe'],
  },
  '3b_inh_gravity': {
    choiceId: '3b_inh_gravity', sourceMasteryId: '3B', label: '引力牵制',
    baseKind: 'S', nativeElement: 'magic', timeDomain: 'cast_fcr', baseFrames: 12, baseCooldownFrames: 140, manaCost: 12,
    tags: ['inherited_tactic', 'spell', 'aoe'],
  },
  '5b_inh_shield_art': {
    choiceId: '5b_inh_shield_art', sourceMasteryId: '5B', label: '盾牌战技',
    baseKind: 'B', nativeElement: 'phys', timeDomain: 'attack_ias', baseFrames: 11, baseCooldownFrames: 125, manaCost: 10,
    tags: ['inherited_tactic', 'shield_attack', 'melee'],
  },
  '6b_inh_boot_art': {
    choiceId: '6b_inh_boot_art', sourceMasteryId: '6B', label: '靴术战技',
    baseKind: 'K', nativeElement: 'phys', timeDomain: 'attack_ias', baseFrames: 10, baseCooldownFrames: 110, manaCost: 8,
    tags: ['inherited_tactic', 'kick', 'martial'],
  },
  '7a_inh_skirmish_step': {
    choiceId: '7a_inh_skirmish_step', sourceMasteryId: '7A', label: '游击步法',
    baseKind: 'W', nativeElement: 'phys', timeDomain: 'attack_ias', baseFrames: 10, baseCooldownFrames: 100, manaCost: 8,
    tags: ['inherited_tactic', 'attack'],
  },
  '7b_inh_throw_skill': {
    choiceId: '7b_inh_throw_skill', sourceMasteryId: '7B', label: '有限投掷战技',
    baseKind: 'W', nativeElement: 'phys', timeDomain: 'attack_ias', baseFrames: 11, baseCooldownFrames: 100, manaCost: 8,
    tags: ['inherited_tactic', 'attack'],
  },
});

export const INHERITED_T_REPLACEMENT_SPECS_V44: Readonly<Record<string, SlotReplacementSpecV4>> = Object.freeze(
  Object.fromEntries(Object.entries(INHERITED_T_SLOT_METAS_V44).map(([k, v]) => [k, makeInheritedTSlotSpec(v)])),
);

export function getInheritedTReplacementSlotSpecV44(choiceId: string | undefined): SlotReplacementSpecV4 | undefined {
  return choiceId ? INHERITED_T_REPLACEMENT_SPECS_V44[choiceId] : undefined;
}

export function collectEffectiveSlotReplacementsV44(
  mastery: MasteryDefinitionV4,
  build: CharacterBuildSpecV4,
  explicitRequests?: readonly SlotReplacementSpecV4[],
): readonly SlotReplacementSpecV4[] {
  const merged: SlotReplacementSpecV4[] = [];
  const seen = new Set<string>();
  const pushUnique = (rep: SlotReplacementSpecV4 | undefined) => {
    if (!rep || seen.has(rep.replacementId)) return;
    seen.add(rep.replacementId);
    merged.push(rep);
  };
  for (const rep of explicitRequests ?? []) pushUnique(rep);
  const activeIds = build.activeSlotReplacements ?? [];
  for (const opt of mastery.optionalSlotReplacements ?? []) {
    if (activeIds.includes(opt.replacementId)) pushUnique(opt);
  }
  const pools = evaluateSkillPoolsV4(build);
  if (pools.secondaryIdentityUnlocked && build.secondary.kind === 'dual_class' && build.secondaryPoints.inh >= 1) {
    const inhId = build.secondary.inheritanceChoiceId;
    const meta = inhId ? INHERITED_T_SLOT_METAS_V44[inhId] : undefined;
    if (meta && meta.sourceMasteryId === build.secondary.secondaryMasteryId) {
      pushUnique(INHERITED_T_REPLACEMENT_SPECS_V44[meta.choiceId]);
    }
  }
  return merged;
}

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
  readonly effectiveSkillLevel?: number;
  readonly tacticalHardMult?: number;
  readonly tacticalCdr?: number;
  readonly finalCooldownFrames?: number;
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
  softSkills: SoftSkillBonusesV4 = {},
  secondaryCdr = 0,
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

  const pools = evaluateSkillPoolsV4(build, softSkills);
  const resolvedSlots = {} as Record<PrimarySlotIdV4, ResolvedSlotActionV4>;

  for (const slot of ['P', 'Q', 'T', 'U'] as const) {
    const rep = bySlot.get(slot)?.[0];
    if (!rep) {
      resolvedSlots[slot] = {
        slot,
        isReplaced: false,
        skill: mastery.slots[slot],
        primaryNumericalMultiplier: pools.slotGrowthMultipliers[slot],
        inheritanceMechanismTier: 0,
        effectiveSkillLevel: pools.effectiveSlotLevels[slot],
        deactivatedLegacyNotes: [],
      };
      continue;
    }
    const isInheritedT = slot === 'T' && Boolean(INHERITED_T_SLOT_METAS_V44[rep.replacementId]);
    if (isInheritedT) {
      const effLvl = pools.slotUnlocked.T ? pools.effectiveInheritanceLevel : 0;
      const tacMult = computeTacticalReplacementHardMultV44(build.primaryPoints.T);
      const tacCdr = computeTacticalReplacementHardCdrV44(build.primaryPoints.T);
      const cdFrames = computeReplacementFinalCooldownFramesV44(
        rep.replacedSkill.baseCooldownFrames,
        secondaryCdr,
        build.primaryPoints.T,
      );
      resolvedSlots[slot] = {
        slot,
        isReplaced: true,
        replacementId: rep.replacementId,
        skill: rep.replacedSkill,
        primaryNumericalMultiplier: Number((skillLevelGrowthMultiplierV4(effLvl) * tacMult).toFixed(4)),
        inheritanceMechanismTier: pools.inheritanceMilestoneTier,
        effectiveSkillLevel: effLvl,
        tacticalHardMult: tacMult,
        tacticalCdr: tacCdr,
        finalCooldownFrames: cdFrames,
        deactivatedLegacyNotes: [
          `原槽位 T 动作 [${mastery.slots.T.skillId}]、原分支修饰与原职业 5/10/15 里程碑已停用；等级读副系 inh（Lv.${effLvl}），主系 T 硬点提供 ×${tacMult.toFixed(2)} 倍率与 -${Math.round(tacCdr * 100)}% 冷却`,
        ],
      };
    } else {
      const effLvl = pools.slotUnlocked[slot] ? pools.effectiveSlotLevels[slot] : 0;
      resolvedSlots[slot] = {
        slot,
        isReplaced: true,
        replacementId: rep.replacementId,
        skill: rep.replacedSkill,
        primaryNumericalMultiplier: skillLevelGrowthMultiplierV4(effLvl),
        inheritanceMechanismTier: pools.inheritanceMilestoneTier,
        effectiveSkillLevel: effLvl,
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
    const revokedWolf = unit.sourceTag === 'keystone_single_wolf' &&
      (prevPools.singleWolfEntityActive && !nextPools.singleWolfEntityActive);
    const revokedSecInh = unit.sourceTag === 'secondary_inheritance' &&
      (secondaryIdentityChanged || nextPools.inheritanceMilestoneTier === 0);

    if (revokedWolf || revokedSecInh) {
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
