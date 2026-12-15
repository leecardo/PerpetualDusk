/**
 * PerpetualDusk V4 · Build Readiness, Class/Mastery Registries & 300-Card Validation Meta
 */

import type {
  KeystoneTemplateKindV4,
  SkillSlotSpecV4,
  SlotReplacementSpecV4,
} from './actions.js';
import type { TransmutationChannelSpecV4 } from './elements.js';
import type {
  BranchChoiceV4,
  ClassIdV4,
  MasteryIdV4,
  PrimarySlotIdV4,
  ValidationEvidenceStatusV4,
} from './ids.js';

export type BuildReadinessV4 = 'illegal' | 'incomplete' | 'runnable';

export interface SecondaryTransmuteAllocationV4 {
  readonly channelId: string;
  readonly points: number;
}

export interface SecondaryIdentitySpecV4 {
  readonly kind: 'none' | 'dual_class' | 'class_expertise';
  readonly secondaryClassId?: ClassIdV4;
  readonly secondaryMasteryId?: MasteryIdV4;
  readonly resonanceChoiceId?: string;
  readonly transmutationChannels: readonly SecondaryTransmuteAllocationV4[];
  readonly inheritanceChoiceId?: string;
  readonly keystoneAdaptationId?: string;
  readonly enableSingleWolfPath?: boolean;
}

export interface CharacterBuildSpecV4 {
  readonly level: number;
  readonly normalMilestonesCleared: number;
  readonly primaryClassId: ClassIdV4;
  readonly primaryMasteryId: MasteryIdV4;
  readonly primaryPoints: Readonly<Record<PrimarySlotIdV4, number>>;
  readonly branchChoice: BranchChoiceV4;
  readonly secondary: SecondaryIdentitySpecV4;
  readonly secondaryPoints: Readonly<{
    r: number;
    t: number;
    inh: number;
    k: number;
  }>;
  readonly allocatedAttributes: Readonly<{
    str: number;
    dex: number;
    vit: number;
    ene: number;
  }>;
  readonly activeSlotReplacements: readonly string[];
}

export interface MasteryBranchSpecV4 {
  readonly branch: 'L' | 'R';
  readonly branchId: string;
  readonly label: string;
  readonly summary: string;
}

export interface AwakeningSpecV4 {
  readonly awakeningId: string;
  readonly label: string;
  readonly summary: string;
}

export interface MasteryDefinitionV4 {
  readonly masteryId: MasteryIdV4;
  readonly classId: ClassIdV4;
  readonly label: string;
  readonly slots: Readonly<Record<PrimarySlotIdV4, SkillSlotSpecV4>>;
  readonly branches: readonly [MasteryBranchSpecV4, MasteryBranchSpecV4];
  readonly awakening: AwakeningSpecV4;
  readonly optionalSlotReplacements?: readonly SlotReplacementSpecV4[];
}

export interface ResonanceOptionSpecV4 {
  readonly choiceId: string;
  readonly label: string;
  readonly focusTags: readonly string[];
}

export interface InheritanceOptionSpecV4 {
  readonly choiceId: string;
  readonly label: string;
  readonly milestones: readonly [1, 5, 10, 15];
  readonly grantsSecondResource?: string;
  readonly replacesSlot?: PrimarySlotIdV4;
  readonly requiresCompanionOrMercenary?: boolean;
}

export interface SecondaryMasteryDefinitionV4 {
  readonly masteryId: MasteryIdV4;
  readonly classId: ClassIdV4;
  readonly label: string;
  readonly resonanceChoices: readonly ResonanceOptionSpecV4[];
  readonly transmutationChannels: readonly TransmutationChannelSpecV4[];
  readonly inheritanceChoices: readonly InheritanceOptionSpecV4[];
}

export interface ClassExpertiseDefinitionV4 {
  readonly expertiseId: string;
  readonly classId: ClassIdV4;
  readonly label: string;
  readonly resonanceChoices: readonly ResonanceOptionSpecV4[];
  readonly transmutationChannels: readonly TransmutationChannelSpecV4[];
  readonly inheritanceChoices: readonly InheritanceOptionSpecV4[];
  readonly keystoneAdaptations: Readonly<Record<MasteryIdV4, {
    readonly adaptationId: string;
    readonly template: KeystoneTemplateKindV4;
    readonly summary: string;
  }>>;
}

export interface DualPairMasteryVariantV4 {
  readonly secondaryMasteryId: MasteryIdV4;
  readonly template: KeystoneTemplateKindV4;
  readonly driverSummary: string;
  readonly singleTargetFallback: string;
  readonly supportsSingleWolfEntity?: boolean;
}

export interface DualPairAdaptationV4 {
  readonly pairId: string;
  readonly primaryClassId: ClassIdV4;
  readonly secondaryClassId: ClassIdV4;
  readonly title: string;
  readonly variants: readonly DualPairMasteryVariantV4[];
}

export interface ClassDefinitionV4 {
  readonly classId: ClassIdV4;
  readonly classIndex: number;
  readonly label: string;
  /** Extensible array: not capped at 2 masteries per class */
  readonly masteryIds: readonly MasteryIdV4[];
}

export interface NormalAcquisitionNodeV4 {
  readonly nodeId: string;
  readonly act: 1 | 2 | 3 | 4 | 5;
  readonly category: 'milestone_points' | 'weapon_or_offhand' | 'shield_or_boot' | 'summon_or_construct' | 'mercenary' | 'ailment_or_corpse';
  readonly label: string;
  readonly guaranteedSource: 'first_clear_reward' | 'town_vendor' | 'fp_deterministic_recipe' | 'town_contract';
  readonly grantsMilestonePoints?: boolean;
}

export interface ValidationCardMetaV4 {
  readonly cardId: string;
  readonly kind: 'dual_class' | 'class_expertise';
  readonly primaryClassId: ClassIdV4;
  readonly primaryMasteryId: MasteryIdV4;
  readonly secondaryClassId: ClassIdV4;
  readonly secondaryMasteryId?: MasteryIdV4;
  readonly pairIdOrExpertiseId: string;
  readonly normalEntryNodeIds: readonly string[];
  readonly status: ValidationEvidenceStatusV4;
}
