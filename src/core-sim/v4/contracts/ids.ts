/**
 * PerpetualDusk V4 · Stable ASCII Identifiers & Evidence States
 * Display labels live separately so renaming never alters save/replay hashes.
 */

export const V4_CLASS_IDS = [
  'c1_elementalist',
  'c2_necromancer',
  'c3_astromancer',
  'c4_bloodsworn',
  'c5_paladin',
  'c6_assassin',
  'c7_ranger',
  'c8_druid',
] as const;

export type ClassIdV4 = (typeof V4_CLASS_IDS)[number];

/**
 * MasteryIdV4 uses an extensible string brand (not locked to 2 per class;
 * e.g. c2, c4, c5, c6, and c8 have 3 masteries each, and future
 * classes/masteries remain open without altering core contracts).
 */
export type MasteryIdV4 = string;

export const V4_CANONICAL_MASTERY_IDS = [
  '1A', '1B',
  '2A', '2B', '2C',
  '3A', '3B',
  '4A', '4B', '4C',
  '5A', '5B', '5C',
  '6A', '6B', '6C',
  '7A', '7B',
  '8A', '8B', '8C',
] as const;

export type PrimarySlotIdV4 = 'P' | 'Q' | 'T' | 'U';
export type BranchChoiceV4 = 'none' | 'L' | 'R';
export type SecondaryColumnIdV4 = 'r' | 't' | 'inh' | 'k';
export type SaveDomainV4 = 'normal' | 'expert';
export type DifficultyTierV4 = 'normal' | 'nightmare' | 'hell' | 'torment';

export type ValidationEvidenceStatusV4 =
  | 'unmapped'
  | 'unimplemented'
  | 'untested'
  | 'failed'
  | 'passed';

export const V4_POINT_BUDGET = Object.freeze({
  maxCharacterLevel: 99,
  maxNormalMilestones: 5,
  maxPrimaryHardPoints: 65,
  maxSecondaryHardPoints: 35,
  primaryTotalCapacity: 85,
  secondaryTotalCapacity: 60,
  slotCaps: Object.freeze({ P: 25, Q: 25, T: 20, U: 15 }),
  slotUnlockHardPoints: Object.freeze({ P: 0, Q: 2, T: 4, U: 6 }),
  branchUnlockHardPoints: 10,
  awakeningUnlockHardPoints: 30,
  secondaryUnlockLevel: 10,
  secondaryColumnCap: 15,
  dualTransmuteUnlockPoints: 10,
  keystoneMinPrimaryPoints: 10,
  keystoneMinSecondaryPoints: 6,
  keystoneMinColumnPoints: 1,
  singleWolfMinKeystonePoints: 5,
  maxEffectiveSkillLevel: 40,
});
