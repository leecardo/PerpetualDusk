/**
 * PerpetualDusk V4.6 (M05) · Build-Aware Smart Equipment Evaluation Helpers
 * Calibrates anti-DoT mitigation/duration/cleanse countermeasures, mana reservation efficiency,
 * curse potency (2C), hymn aura potency & per-aura holy flat (5C), and shadow clone / fade conversion (6C).
 */

import type { CharacterBuildSpecV4 } from '../contracts/index.js';
import type { EvaluatedSecondaryPassiveBonusesV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import type { EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type { V41SessionState } from './intentPlannerV41.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';

export const OFFENSE_WEIGHTED_EVAL_MASTERIES_V48: ReadonlySet<string> = new Set(['4A', '6B', '6C', '7A', '7B']);
const DUAL_WIELD_SHIELD_DAMPED_MASTERIES_V48: ReadonlySet<string> = new Set(['4A', '6B', '6C', '7A', '7B']);
const CASTER_SHIELD_DAMPED_MASTERIES_V48: ReadonlySet<string> = new Set(['1A', '1B', '2B', '2C', '3A', '3B', '8A']);

export function computeMasteryWeightedCompositeGainPctV48(
  primaryMasteryId: string, beforeDps: number, afterDps: number, beforeEhp: number, afterEhp: number, offHandShield = false,
): number {
  const dRatio = Math.max(1, afterDps) / Math.max(1, beforeDps);
  const eRatio = Math.max(1, afterEhp) / Math.max(1, beforeEhp);
  const [wOff, wDef] = offHandShield && DUAL_WIELD_SHIELD_DAMPED_MASTERIES_V48.has(primaryMasteryId)
    ? [0.82, 0.18]
    : offHandShield && CASTER_SHIELD_DAMPED_MASTERIES_V48.has(primaryMasteryId)
      ? [0.72, 0.28]
      : OFFENSE_WEIGHTED_EVAL_MASTERIES_V48.has(primaryMasteryId) ? [0.68, 0.32] : [0.5, 0.5];
  return (Math.pow(dRatio, wOff) * Math.pow(eRatio, wDef) - 1) * 100;
}

export function estimateHolyAuraCountForEvalV46(
  build: CharacterBuildSpecV4,
  pools: EvaluatedSkillPoolsV4,
): number {
  let cnt = 0;
  if (build.primaryMasteryId === '5C' && pools.slotUnlocked.U) {
    cnt += pools.effectiveSlotLevels.U >= 8 ? 3 : 2;
  } else if ((build.primaryMasteryId === '5A' || build.primaryMasteryId === '5B') && pools.slotUnlocked.U) {
    cnt += 1;
  }
  if (build.secondary.kind === 'dual_class' && pools.inheritanceMilestoneTier >= 1) {
    const inh = build.secondary.inheritanceChoiceId;
    if (inh === '5c_inh_wrath_aura' || inh === '5a_inh_blessing') cnt += 1;
  }
  return Math.min(4, cnt);
}

export function computeTriMasteryOffenseMultV46(
  build: CharacterBuildSpecV4,
  pools: EvaluatedSkillPoolsV4,
  snap: CompiledLoadoutSnapshotV41,
  shadowCloneCountOverride?: number,
): number {
  const v = snap.v46Stats;
  const mId = build.primaryMasteryId;
  const secId = build.secondary.kind === 'dual_class' ? build.secondary.secondaryMasteryId : null;
  const is2C = mId === '2C';
  const has2C = is2C || secId === '2C';
  const is5C = mId === '5C';
  const has5C = is5C || secId === '5C';
  const is6C = mId === '6C';
  const has6C = is6C || secId === '6C';
  let mult = 1;
  if (has2C) {
    mult *= 1
      + v.cursePotencyPct * (is2C ? 0.85 : 0.30)
      + v.curseDurationPct * (is2C ? 0.22 : 0.10)
      + v.hexBossEffectivenessBonus * (is2C ? 0.45 : 0.15)
      + v.hexPerCurseAilmentIncPct * (is2C ? 0.75 : 0.25)
      + (is2C && v.hexDualBrandWeave ? 0.14 : 0);
  }
  if (has5C) {
    mult *= 1
      + v.auraEffectPct * (is5C ? 0.85 : 0.25)
      + v.hymnTExtraManaRestorePct * (is5C ? 0.30 : 0.08);
  }
  if (has6C) {
    const hasInhClone = build.secondary.kind === 'dual_class'
      && build.secondary.inheritanceChoiceId === '6c_inh_shadow_clone'
      && pools.inheritanceMilestoneTier >= 1;
    const left = pools.activeBranch === 'L';
    const count = is6C && pools.slotUnlocked.U ? Math.max(0, Math.min(left ? 2 : 1, shadowCloneCountOverride ?? 2)) : 0;
    const uLv = Math.max(1, pools.effectiveSlotLevels.U);
    const kappa = left ? 0.42 + 0.006 * uLv : 0.55 + 0.008 * uLv;
    const cloneBonus = is6C ? count * kappa * (1 + Math.max(0, v.shadowCloneDamageInc))
      : (hasInhClone ? 0.22 * v.shadowCloneDamageInc : 0);
    mult *= 1 + cloneBonus + (v.crimsonArteryAutoPoisonOnBleed ? 0.10 : 0);
  } else if (v.crimsonArteryAutoPoisonOnBleed && (mId === '4A' || mId === '2B' || mId === '6A')) {
    mult *= 1.07;
  }
  return mult;
}

export function computeAntiDotAndMasteryDefenseMultV46(
  session: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
  passives: EvaluatedSecondaryPassiveBonusesV4,
  dodge: number,
  parry: number,
  block: number,
): number {
  const v = snap.v46Stats;
  const mId = session.build.primaryMasteryId;
  const threatWeight = session.difficulty === 'normal' ? 0.45 : session.difficulty === 'nightmare' ? 0.80 : 1.0;
  const dByK = v.dotDurationRedByKind;
  const avgDurRed = (dByK.poison + dByK.bleed + dByK.burn + dByK.frostbite) * 0.25;
  let dotMit = Math.min(0.65, v.gearDotMitigationRatio + passives.transmutedDotMitBonus);
  if (mId === '6C') {
    const fScale = 0.22 + v.fadeConversionAffixPct;
    const fCap = 0.28 + v.fadePhysDrCapBonusPct;
    dotMit = Math.min(0.65, dotMit + Math.min(fCap, (dodge + parry) * fScale) * 0.75);
  }
  const dotEhpMult = 1 / Math.max(0.40, 1 - (dotMit * 0.48 + avgDurRed * 0.28 + v.curseResistRatio * 0.18) * threatWeight);
  const blockOrParry = block > 0 || parry > 0;
  let counterBonus = 1
    + (v.chillImmune ? 0.045 : v.frostbiteSlowRedRatio * 0.03)
    + v.frostbiteManaRedRatio * 0.025
    + Math.max(0, -v.maxBleedStacksDelta) * 0.04
    + (1 - Math.min(1, v.burnArmorMeltMult)) * 0.07
    + (1 - Math.min(1, v.potionPoisonPenaltyMult)) * 0.07
    + (blockOrParry ? (1 - Math.min(1, v.blockGrazeStatusMult)) * 0.08 : (1 - Math.min(1, v.splashAndGrazeStatusMult)) * 0.04)
    + v.onHitAutoCleanseDotChance * 0.24
    + Math.min(2, v.extraWaveCleanseHeroAndMerc) * 0.035
    + (v.allyDefenseAuraAuthorized ? 0.045 : 0);
  if (mId === '2C') {
    counterBonus += v.hexTransferenceCdRedPct * 0.16
      + Math.max(0, v.hexTransferenceShieldMult - 1) * 0.045
      + v.hexWeakenExtraEnemyDotRedPct * 0.18;
  } else if (mId === '5C') {
    counterBonus += v.auraEffectPct * 0.22;
  } else if (mId === '6C' && v.bleedActionAmpImmuneOnFade) {
    counterBonus += 0.04;
  }
  return dotEhpMult * counterBonus;
}
