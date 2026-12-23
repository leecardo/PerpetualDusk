/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · Hard vs Soft Skill Points, Effective Cap 40, Three-Slope Growth G(slvl_eff),
 * P <-> Q 5/10/15 Cross-Slot Hard-Point Synergy, Native T-Slot 5/10/15 Hard-Point Milestones (`T01~T07`, `T09`),
 * 8C-P Hunter Mark Continuous Scaling (`18%..30%`), and Replaced T-Slot Dual-Source Modifiers.
 * 100% hard-point gating for unlocks, branches, awakenings, cross-slot synergy, T milestones, inheritance tiers, and keystone gates.
 */

import type { CharacterBuildSpecV4, PrimarySlotIdV4 } from '../contracts/index.js';
import { V4_POINT_BUDGET } from '../contracts/index.js';

export interface SoftSkillBonusesV4 {
  readonly allSkills?: number;
  readonly classSkills?: Readonly<Record<string, number>>;
  readonly primarySlotSoft?: Partial<Record<PrimarySlotIdV4, number>>;
  readonly inheritanceSpecificSoft?: number;
}

export interface EvaluatedSkillPoolsV4 {
  readonly totalPrimaryHard: number;
  readonly totalSecondaryHard: number;
  readonly slotUnlocked: Readonly<Record<PrimarySlotIdV4, boolean>>;
  readonly effectiveSlotLevels: Readonly<Record<PrimarySlotIdV4, number>>;
  readonly slotGrowthMultipliers: Readonly<Record<PrimarySlotIdV4, number>>;
  /** V4.4-M01: P <-> Q 5/10/15 hard-point cross-synergy multiplier (+3%/+6%/+9%, strictly hard points) */
  readonly pqCrossSynergyMult: Readonly<{ P: number; Q: number }>;
  /** V4.4-M05: Native T-slot 5/10/15 hard-point milestone tier (0 when locked or replaced by cross-class inheritance `T09`) */
  readonly tacticalMilestoneTier: 0 | 5 | 10 | 15;
  readonly branchUnlocked: boolean;
  readonly activeBranch: 'none' | 'L' | 'R';
  readonly awakeningUnlocked: boolean;
  readonly secondaryIdentityUnlocked: boolean;
  readonly dualTransmuteUnlocked: boolean;
  readonly inheritanceMilestoneTier: 0 | 1 | 5 | 10 | 15;
  readonly effectiveInheritanceLevel: number;
  /** r, t, k strictly equal hard points (zero soft-point amplification) */
  readonly effectiveSecondaryColumns: Readonly<{ r: number; t: number; k: number }>;
  readonly keystoneActive: boolean;
  readonly singleWolfEntityActive: boolean;
}

const INHERITED_T_REPLACEMENT_SOURCE_BY_ID_V44: Readonly<Record<string, string>> = Object.freeze({
  '1b_inh_bipolar': '1B',
  '2b_inh_toxin_extract': '2B',
  '3b_inh_gravity': '3B',
  '5b_inh_shield_art': '5B',
  '6b_inh_boot_art': '6B',
  '7a_inh_skirmish_step': '7A',
  '7b_inh_throw_skill': '7B',
});

export function isNativeTSlotReplacedByInheritanceV44(build: CharacterBuildSpecV4): boolean {
  if ((build.activeSlotReplacements ?? []).includes('rep_2a_active_sacrifice')) return false;
  if (build.level < V4_POINT_BUDGET.secondaryUnlockLevel || build.secondary.kind !== 'dual_class') return false;
  if (Math.floor(build.secondaryPoints.inh) < 1) return false;
  const srcMastery = INHERITED_T_REPLACEMENT_SOURCE_BY_ID_V44[build.secondary.inheritanceChoiceId ?? ''];
  return Boolean(srcMastery && srcMastery === build.secondary.secondaryMasteryId);
}

export function resolveTacticalMilestoneTierFromHardPointsV44(hardT: number): 0 | 5 | 10 | 15 {
  const h = Math.max(0, Math.floor(hardT));
  if (h >= 15) return 15;
  if (h >= 10) return 10;
  if (h >= 5) return 5;
  return 0;
}

export function computeHunterMarkFocusMultV44(effectiveLevelP: number): number {
  if (!Number.isFinite(effectiveLevelP) || effectiveLevelP <= 0) return 1;
  const slvl = Math.min(V4_POINT_BUDGET.maxEffectiveSkillLevel, Math.max(1, Math.floor(effectiveLevelP)));
  const bonus = Math.min(0.30, 0.18 + 0.005 * (slvl - 1));
  return Math.round((1 + bonus) * 10000) / 10000;
}

export function skillLevelGrowthMultiplierV4(effectiveLevel: number): number {
  if (!Number.isFinite(effectiveLevel) || effectiveLevel <= 0) return 0;
  const slvl = Math.min(V4_POINT_BUDGET.maxEffectiveSkillLevel, Math.floor(effectiveLevel));
  if (slvl <= 26) {
    return Math.round((1 + 0.055 * (slvl - 1)) * 10000) / 10000;
  }
  if (slvl <= 35) {
    return Math.round((2.375 + 0.03 * (slvl - 26)) * 10000) / 10000;
  }
  return Math.round((2.645 + 0.018 * (slvl - 35)) * 10000) / 10000;
}

export function computeLimitedPQCrossSynergyIncV4(oppositeSlotHardPoints: number): number {
  const capped = Math.min(15, Math.max(0, Math.floor(oppositeSlotHardPoints)));
  return Math.floor(capped / 5) * 0.03;
}

export function resolveSlotCrossSynergyMultV44(
  build: Pick<CharacterBuildSpecV4, 'primaryPoints'>,
  slot: PrimarySlotIdV4,
): number {
  if (slot === 'Q') return Math.round((1 + computeLimitedPQCrossSynergyIncV4(build.primaryPoints.P)) * 10000) / 10000;
  if (slot === 'P') return Math.round((1 + computeLimitedPQCrossSynergyIncV4(build.primaryPoints.Q)) * 10000) / 10000;
  return 1;
}

export function computeReplacedTacticalSlotModifiersV44(hardPointsT: number): {
  readonly tacticalHardMult: number;
  readonly tacticalCdr: number;
} {
  const hT = Math.max(0, Math.min(V4_POINT_BUDGET.slotCaps.T, Math.floor(hardPointsT)));
  const tacticalHardMult = Math.round((1 + 0.02 * hT) * 10000) / 10000;
  const tacticalCdr = hT >= 15 ? 0.20 : hT >= 10 ? 0.15 : hT >= 5 ? 0.08 : 0;
  return { tacticalHardMult, tacticalCdr };
}

function resolveInheritanceTierFromHardPoints(hardInh: number): 0 | 1 | 5 | 10 | 15 {
  if (hardInh >= 15) return 15;
  if (hardInh >= 10) return 10;
  if (hardInh >= 5) return 5;
  if (hardInh >= 1) return 1;
  return 0;
}

function computePrimarySlotPools(
  build: CharacterBuildSpecV4,
  soft: SoftSkillBonusesV4,
): {
  readonly totalPrimaryHard: number;
  readonly slotUnlocked: Readonly<Record<PrimarySlotIdV4, boolean>>;
  readonly effectiveSlotLevels: Readonly<Record<PrimarySlotIdV4, number>>;
  readonly slotGrowthMultipliers: Readonly<Record<PrimarySlotIdV4, number>>;
} {
  const hP = Math.max(0, Math.floor(build.primaryPoints.P));
  const hQ = Math.max(0, Math.floor(build.primaryPoints.Q));
  const hT = Math.max(0, Math.floor(build.primaryPoints.T));
  const hU = Math.max(0, Math.floor(build.primaryPoints.U));
  const totalPrimaryHard = hP + hQ + hT + hU;

  const slotUnlocked: Record<PrimarySlotIdV4, boolean> = {
    P: totalPrimaryHard >= V4_POINT_BUDGET.slotUnlockHardPoints.P,
    Q: totalPrimaryHard >= V4_POINT_BUDGET.slotUnlockHardPoints.Q,
    T: totalPrimaryHard >= V4_POINT_BUDGET.slotUnlockHardPoints.T,
    U: totalPrimaryHard >= V4_POINT_BUDGET.slotUnlockHardPoints.U,
  };

  const genericSoft = Math.max(0, Math.floor(soft.allSkills || 0)) +
    Math.max(0, Math.floor(soft.classSkills?.[build.primaryClassId] || 0));
  const hardBySlot: Record<PrimarySlotIdV4, number> = { P: hP, Q: hQ, T: hT, U: hU };
  const effectiveSlotLevels = {} as Record<PrimarySlotIdV4, number>;
  const slotGrowthMultipliers = {} as Record<PrimarySlotIdV4, number>;

  for (const s of ['P', 'Q', 'T', 'U'] as const) {
    if (!slotUnlocked[s]) {
      effectiveSlotLevels[s] = 0;
      slotGrowthMultipliers[s] = 0;
    } else {
      const slotSoft = Math.max(0, Math.floor(soft.primarySlotSoft?.[s] || 0));
      const eff = Math.min(V4_POINT_BUDGET.maxEffectiveSkillLevel, 1 + hardBySlot[s] + genericSoft + slotSoft);
      effectiveSlotLevels[s] = eff;
      slotGrowthMultipliers[s] = skillLevelGrowthMultiplierV4(eff);
    }
  }
  return { totalPrimaryHard, slotUnlocked, effectiveSlotLevels, slotGrowthMultipliers };
}

export function evaluateSkillPoolsV4(
  build: CharacterBuildSpecV4,
  soft: SoftSkillBonusesV4 = {},
): EvaluatedSkillPoolsV4 {
  const pri = computePrimarySlotPools(build, soft);
  const hR = Math.max(0, Math.floor(build.secondaryPoints.r));
  const hTsec = Math.max(0, Math.floor(build.secondaryPoints.t));
  const hInh = Math.max(0, Math.floor(build.secondaryPoints.inh));
  const hK = Math.max(0, Math.floor(build.secondaryPoints.k));
  const totalSecondaryHard = hR + hTsec + hInh + hK;

  const branchUnlocked = pri.totalPrimaryHard >= V4_POINT_BUDGET.branchUnlockHardPoints;
  const awakeningUnlocked = pri.totalPrimaryHard >= V4_POINT_BUDGET.awakeningUnlockHardPoints;
  const secondaryIdentityUnlocked = build.level >= V4_POINT_BUDGET.secondaryUnlockLevel && build.secondary.kind !== 'none';

  const inheritanceMilestoneTier = secondaryIdentityUnlocked ? resolveInheritanceTierFromHardPoints(hInh) : 0;
  const inhSoft = Math.max(0, Math.floor(soft.inheritanceSpecificSoft || 0));
  const effectiveInheritanceLevel = secondaryIdentityUnlocked && hInh >= 1
    ? Math.min(V4_POINT_BUDGET.maxEffectiveSkillLevel, hInh + inhSoft)
    : 0;

  const keystoneActive =
    secondaryIdentityUnlocked &&
    pri.totalPrimaryHard >= V4_POINT_BUDGET.keystoneMinPrimaryPoints &&
    totalSecondaryHard >= V4_POINT_BUDGET.keystoneMinSecondaryPoints &&
    hK >= V4_POINT_BUDGET.keystoneMinColumnPoints;

  const singleWolfEntityActive =
    keystoneActive &&
    build.secondary.kind === 'dual_class' &&
    build.primaryClassId === 'c7_ranger' &&
    build.secondary.secondaryClassId === 'c8_druid' &&
    hK >= V4_POINT_BUDGET.singleWolfMinKeystonePoints &&
    Boolean(build.secondary.enableSingleWolfPath);

  const tacticalMilestoneTier = pri.slotUnlocked.T && !isNativeTSlotReplacedByInheritanceV44(build)
    ? resolveTacticalMilestoneTierFromHardPointsV44(build.primaryPoints.T)
    : 0;

  return {
    totalPrimaryHard: pri.totalPrimaryHard,
    totalSecondaryHard,
    slotUnlocked: pri.slotUnlocked,
    effectiveSlotLevels: pri.effectiveSlotLevels,
    slotGrowthMultipliers: pri.slotGrowthMultipliers,
    pqCrossSynergyMult: {
      P: resolveSlotCrossSynergyMultV44(build, 'P'),
      Q: resolveSlotCrossSynergyMultV44(build, 'Q'),
    },
    tacticalMilestoneTier,
    branchUnlocked,
    activeBranch: branchUnlocked ? build.branchChoice : 'none',
    awakeningUnlocked,
    secondaryIdentityUnlocked,
    dualTransmuteUnlocked: secondaryIdentityUnlocked && hTsec >= V4_POINT_BUDGET.dualTransmuteUnlockPoints,
    inheritanceMilestoneTier,
    effectiveInheritanceLevel,
    effectiveSecondaryColumns: {
      r: secondaryIdentityUnlocked ? hR : 0,
      t: secondaryIdentityUnlocked ? hTsec : 0,
      k: keystoneActive ? hK : 0,
    },
    keystoneActive,
    singleWolfEntityActive,
  };
}
