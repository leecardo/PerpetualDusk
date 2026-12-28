/**
 * PerpetualDusk V4.8 (M05 · W08) · Pure Zero-DOM Grouped Balance & Gear Separation Switches
 * Supports §3.4 four-way paired experiments (`control`, `skill_only`, `gear_only`, `both`)
 * plus single-variable causal probes and documented withdrawn trial knobs (`withdrawn*`).
 */

export interface V48BalanceSwitchState {
  readonly gearV48: boolean;
  readonly skillV48: boolean;
  // Round 1: Naked survival, 1..12+ monotonic martial flat floor & 4C-R flanking aftershock
  readonly r1MartialSkillFlatAndWards: boolean;
  readonly r1Colossus4CRFlankAftershock: boolean;
  // Round 2: 3A-R overheat/tactics & withdrawn resource hypotheses
  readonly r2Astral3AROverheatAndTactics: boolean;
  readonly withdrawn3ARHeatGen25Pct: boolean;
  readonly withdrawn3ARHighHeatManaRefund22Pct: boolean;
  readonly withdrawn4AManaCostReduction: boolean;
  // Round 3: Graduation waves & solo_boss extremes + cross-class/expertise parity
  readonly r3Undead2ALSoloBossCommand28Pct: boolean;
  readonly withdrawn2ALSkeletonInterval11F: boolean;
  readonly r3BlessedHammer5ASoloBoss24Pct: boolean;
  readonly r3Mechanist6ASoloSentry22AndMineRadius: boolean;
  readonly r3Cataclysm8ALSoloBossResonance: boolean;
  readonly r3Thunder1AChain82AndTargets: boolean;
  readonly r3Plague2BLNeighborSeed92Pct: boolean;
  readonly withdrawn2BLSplashShare65Pct: boolean;
  readonly r3SkyPiercer7ALExtraSameTarget55Pct: boolean;
  readonly r3HighPeakModeration8B4AFastWaves: boolean;
}

export type V48ExperimentGroupMode = 'control' | 'skill_only' | 'gear_only' | 'both';

export function buildV48SwitchPreset(mode: V48ExperimentGroupMode): V48BalanceSwitchState {
  const gear = mode === 'gear_only' || mode === 'both';
  const skill = mode === 'skill_only' || mode === 'both';
  return Object.freeze({
    gearV48: gear,
    skillV48: skill,
    r1MartialSkillFlatAndWards: skill,
    r1Colossus4CRFlankAftershock: skill,
    r2Astral3AROverheatAndTactics: skill,
    withdrawn3ARHeatGen25Pct: false,
    withdrawn3ARHighHeatManaRefund22Pct: false,
    withdrawn4AManaCostReduction: false,
    r3Undead2ALSoloBossCommand28Pct: skill,
    withdrawn2ALSkeletonInterval11F: false,
    r3BlessedHammer5ASoloBoss24Pct: skill,
    r3Mechanist6ASoloSentry22AndMineRadius: skill,
    r3Cataclysm8ALSoloBossResonance: skill,
    r3Thunder1AChain82AndTargets: skill,
    r3Plague2BLNeighborSeed92Pct: skill,
    withdrawn2BLSplashShare65Pct: false,
    r3SkyPiercer7ALExtraSameTarget55Pct: skill,
    r3HighPeakModeration8B4AFastWaves: skill,
  });
}

let _activeSwitches: V48BalanceSwitchState = buildV48SwitchPreset('both');

export function getV48BalanceSwitches(): V48BalanceSwitchState {
  return _activeSwitches;
}

export function isV48GearEffectsEnabled(): boolean {
  return _activeSwitches.gearV48;
}

export function isV48SkillTuningEnabled(): boolean {
  return _activeSwitches.skillV48;
}

export function setV48BalanceSwitches(next: V48BalanceSwitchState): void {
  _activeSwitches = Object.freeze({ ...next });
}

export function withV48BalanceSwitches<T>(
  overrides: Partial<V48BalanceSwitchState> | V48ExperimentGroupMode,
  fn: () => T,
): T {
  const prev = _activeSwitches;
  const nextBase = typeof overrides === 'string'
    ? buildV48SwitchPreset(overrides)
    : {
        ...(overrides.gearV48 !== undefined || overrides.skillV48 !== undefined
          ? buildV48SwitchPreset(
              (overrides.gearV48 ?? prev.gearV48)
                ? ((overrides.skillV48 ?? prev.skillV48) ? 'both' : 'gear_only')
                : ((overrides.skillV48 ?? prev.skillV48) ? 'skill_only' : 'control'),
            )
          : prev),
        ...overrides,
      };
  _activeSwitches = Object.freeze(nextBase);
  try {
    return fn();
  } finally {
    _activeSwitches = prev;
  }
}

/**
 * Monotonically non-decreasing physical skill flat bonus across levels 1..40.
 * Guarantees slvl 13 >= slvl 12 strictly (zero 12->13 inversion) while lifting
 * early-progression (Matrix C) and under-gearedLv.75 naked martial carriers.
 */
export function computeMonotonicSkillFlatPhysV48(
  effectiveLevel: number,
  perLevel1To12: number,
  perLevel13Plus = 0.5,
): number {
  if (!_activeSwitches.r1MartialSkillFlatAndWards) return 0;
  const lv = Math.max(1, Math.min(40, Math.floor(effectiveLevel || 1)));
  const early = Math.min(12, lv) * perLevel1To12;
  const late = Math.max(0, lv - 12) * Math.max(0, perLevel13Plus);
  return Math.round((early + late) * 10000) / 10000;
}

/**
 * Smooth high-level (> Lv.52) graduation peak moderation factor in (1 - maxReduction .. 1].
 * Leaves Matrix C checkpoints (Lv.1/5/10/20/35/50) 100% untouched (factor === 1.0).
 */
export function computeHighLevelPeakFactorV48(heroLevel: number, maxReduction: number): number {
  if (!_activeSwitches.r3HighPeakModeration8B4AFastWaves || heroLevel <= 52 || maxReduction <= 0) return 1;
  const progress = Math.min(1, Math.max(0, (heroLevel - 52) / 23));
  return Math.round((1 - maxReduction * progress) * 10000) / 10000;
}
