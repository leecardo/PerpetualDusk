/**
 * PerpetualDusk V4 · Lv 1..99 Front-Loaded + Normal 5-Act Milestone Point Schedule
 * Strictly locks lifetime pools at 65 Primary / 35 Secondary (non-transferable).
 */

import type { DifficultyTierV4 } from '../contracts/index.js';
import { V4_POINT_BUDGET } from '../contracts/index.js';

export const V4_NORMAL_MILESTONE_IDS = ['N-M1', 'N-M2', 'N-M3', 'N-M4', 'N-M5'] as const;
export type NormalMilestoneIdV4 = (typeof V4_NORMAL_MILESTONE_IDS)[number];

export interface SkillPointBudgetSnapshotV4 {
  readonly level: number;
  readonly normalMilestonesCleared: number;
  readonly levelPrimaryPoints: number;
  readonly levelSecondaryPoints: number;
  readonly milestonePrimaryPoints: number;
  readonly milestoneSecondaryPoints: number;
  readonly maxPrimaryPoints: number;
  readonly maxSecondaryPoints: number;
  readonly totalSkillPoints: number;
  readonly freeAttributePoints: number;
}

function clampInt(val: number, lo: number, hi: number): number {
  if (!Number.isFinite(val)) return lo;
  return Math.max(lo, Math.min(hi, Math.floor(val)));
}

export function computeFreeAttributeBudgetV4(level: number): number {
  const L = clampInt(level, 1, V4_POINT_BUDGET.maxCharacterLevel);
  return (L - 1) * 5;
}

export function computeLevelPrimaryPointsV4(level: number): number {
  const L = clampInt(level, 1, V4_POINT_BUDGET.maxCharacterLevel);
  if (L <= 1) return 0;
  if (L <= 21) return L - 1;
  if (L <= 51) return 20 + Math.floor((L - 21) / 2);
  return 35 + Math.floor((20 * (L - 51)) / 48);
}

export function computeLevelSecondaryPointsV4(level: number): number {
  const L = clampInt(level, 1, V4_POINT_BUDGET.maxCharacterLevel);
  if (L <= 1) return 0;
  if (L <= 35) return Math.floor((12 * (L - 1)) / 34);
  if (L <= 67) return 12 + Math.floor((10 * (L - 35)) / 32);
  return 22 + Math.floor((8 * (L - 67)) / 32);
}

export function computeSkillPointBudgetsV4(
  level: number,
  normalMilestonesCleared: number,
): SkillPointBudgetSnapshotV4 {
  const L = clampInt(level, 1, V4_POINT_BUDGET.maxCharacterLevel);
  const M = clampInt(normalMilestonesCleared, 0, V4_POINT_BUDGET.maxNormalMilestones);
  const levelPrimaryPoints = computeLevelPrimaryPointsV4(L);
  const levelSecondaryPoints = computeLevelSecondaryPointsV4(L);
  const milestonePrimaryPoints = 2 * M;
  const milestoneSecondaryPoints = M;
  const maxPrimaryPoints = Math.min(
    V4_POINT_BUDGET.maxPrimaryHardPoints,
    levelPrimaryPoints + milestonePrimaryPoints,
  );
  const maxSecondaryPoints = Math.min(
    V4_POINT_BUDGET.maxSecondaryHardPoints,
    levelSecondaryPoints + milestoneSecondaryPoints,
  );

  return {
    level: L,
    normalMilestonesCleared: M,
    levelPrimaryPoints,
    levelSecondaryPoints,
    milestonePrimaryPoints,
    milestoneSecondaryPoints,
    maxPrimaryPoints,
    maxSecondaryPoints,
    totalSkillPoints: maxPrimaryPoints + maxSecondaryPoints,
    freeAttributePoints: computeFreeAttributeBudgetV4(L),
  };
}

export function claimNormalMilestoneV4(
  claimedMilestones: readonly NormalMilestoneIdV4[],
  difficulty: DifficultyTierV4,
  milestoneId: NormalMilestoneIdV4,
): {
  readonly claimedMilestones: readonly NormalMilestoneIdV4[];
  readonly newlyClaimed: boolean;
  readonly milestonesCount: number;
} {
  const validSet = new Set<string>(V4_NORMAL_MILESTONE_IDS);
  const existing = claimedMilestones.filter((id) => validSet.has(id));
  if (difficulty !== 'normal' || !validSet.has(milestoneId) || existing.includes(milestoneId)) {
    return {
      claimedMilestones: Object.freeze([...existing]),
      newlyClaimed: false,
      milestonesCount: existing.length,
    };
  }
  const updated = [...existing, milestoneId].sort();
  return {
    claimedMilestones: Object.freeze(updated),
    newlyClaimed: true,
    milestonesCount: updated.length,
  };
}
