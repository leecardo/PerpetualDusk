/**
 * PerpetualDusk V4.6 (M03): 87 Resonance Profiles & 9 `replacesSlot: 'T'` Inheritance Specs.
 */

import {
  ELEMENT_INDEX_V4, V4_POINT_BUDGET, type BaseKindV4, type CharacterBuildSpecV4,
  type ElementV4, type SlotReplacementSpecV4, type TimeDomainV4, type Vec6,
} from '../../contracts/index.js';
import { computeReplacedTacticalSlotModifiersV44 } from '../../progression/skillPools.js';
import type { PersistentObjectKindV4 } from '../../runtime/persistentObjects.js';

export interface ResonanceProfileSpecV44 {
  readonly baseIncRatio: number;
  readonly elemIncRatios?: Partial<Record<ElementV4, number>>;
  readonly fieldPulseRatio?: number;
  readonly fieldTargetKinds?: readonly PersistentObjectKindV4[];
  readonly fieldPeriodRatio?: number;
  readonly ailmentRatio?: number;
  readonly detonateRatio?: number;
  readonly corpseBlastRatio?: number;
  readonly thornsRatio?: number;
  readonly cdrRatio?: number;
  readonly fcrScale?: number;
  readonly iasScale?: number;
  readonly deployScale?: number;
  readonly projSpeedScale?: number;
  readonly pierceAt5?: number;
  readonly pierceAt10?: number;
  readonly chainAt10?: number;
  readonly procScale?: number;
  readonly critChanceRatio?: number;
  readonly critMultiRatio?: number;
  readonly chargeRetainRatio?: number;
  readonly manaRegenPerPt?: number;
  readonly lifeRegenPerPt?: number;
  readonly shieldPerPt?: number;
  readonly maxLifeRatio?: number;
  readonly armorRatio?: number;
  readonly blockRatio?: number;
  readonly dodgeRatio?: number;
  readonly parryRatio?: number;
  readonly physDrRatio?: number;
  readonly manaShieldRatio?: number;
  readonly auraReserveRatio?: number;
  readonly leechRateRatio?: number;
  readonly lohPerPt?: number;
  readonly unitDmgRatio?: number;
  readonly unitLifeScale?: number;
  readonly unitIasScale?: number;
  readonly hexPenMultRatio?: number;
  readonly debuffedEnemyDmgRedRatio?: number;
  readonly curseDurRedRatio?: number;
  readonly fourElemResScale?: number;
  readonly maxResAt12?: number;
  readonly dotMitRatio?: number;
  readonly dualReactionScale?: number;
  readonly meleeThrowIncRatio?: number;
}

export interface EvaluatedResonanceProfileV44 {
  readonly resonanceIncDamage: number;
  readonly resonanceIncByElement: Vec6;
  readonly resonanceFieldPulseMult: number;
  readonly resonanceFieldTargetKinds: readonly PersistentObjectKindV4[];
  readonly resonanceFieldPeriodBonus: number;
  readonly resonanceAilmentMult: number;
  readonly resonanceDetonateMult: number;
  readonly resonanceCorpseBlastMult: number;
  readonly resonanceThornsMult: number;
  readonly resonanceCooldownRecoveryBonus: number;
  readonly resonanceFcrPct: number;
  readonly resonanceIasPct: number;
  readonly resonanceDeployPct: number;
  readonly resonanceProjectileSpeedPct: number;
  readonly resonancePierceBonus: number;
  readonly resonanceChainBonus: number;
  readonly resonanceProcChancePct: number;
  readonly resonanceCritChanceBonus: number;
  readonly resonanceCritMultiBonus: number;
  readonly resonanceChargeRetainBonus: number;
  readonly resonanceManaRegenFlat: number;
  readonly resonanceLifeRegenFlat: number;
  readonly resonanceShieldBonus: number;
  readonly resonanceMaxLifePct: number;
  readonly resonanceArmorPct: number;
  readonly resonanceBlockBonus: number;
  readonly resonanceDodgeBonus: number;
  readonly resonanceParryBonus: number;
  readonly resonancePhysDrBonus: number;
  readonly resonanceManaShieldBonus: number;
  readonly resonanceAuraReserveBonus: number;
  readonly resonanceLeechRateBonus: number;
  readonly resonanceLifeOnHitFlat: number;
  readonly resonanceUnitDamageMult: number;
  readonly resonanceUnitLifeBonusPct: number;
  readonly resonanceUnitIasPct: number;
  readonly resonanceHexPenMult: number;
  readonly resonanceDebuffedEnemyDmgRed: number;
  readonly resonanceCurseDurRedBonus: number;
  readonly resonanceFourElemRes: number;
  readonly resonanceMaxResBonus: number;
  readonly resonanceDotMitBonus: number;
  readonly resonanceDualAilmentReactionPct: number;
  readonly resonanceMeleeThrowInc: number;
}

const ALL_FIELDS: readonly PersistentObjectKindV4[] = ['field_hit', 'field_dot', 'delayed_sigil'];
const CONSTRUCTS: readonly PersistentObjectKindV4[] = ['sentry', 'mine', 'trap'];

export const RESONANCE_PROFILES_BY_ID_V44: Readonly<Record<string, ResonanceProfileSpecV44>> = Object.freeze({
  '1a_r_light': { baseIncRatio: 0.35, elemIncRatios: { light: 1.05 }, manaRegenPerPt: 0.22 },
  '1a_r_shock': { baseIncRatio: 0.30, elemIncRatios: { light: 0.45 }, ailmentRatio: 0.85, procScale: 28 },
  '1a_r_mana_guard': { baseIncRatio: 0.28, manaShieldRatio: 0.35, manaRegenPerPt: 0.38, shieldPerPt: 9, lifeRegenPerPt: 0.30 },
  '1b_r_cold': { baseIncRatio: 0.32, elemIncRatios: { cold: 1.10 }, ailmentRatio: 0.35 },
  '1b_r_fire': { baseIncRatio: 0.32, elemIncRatios: { fire: 1.10 }, ailmentRatio: 0.50 },
  '1b_r_alt': { baseIncRatio: 0.36, elemIncRatios: { cold: 0.62, fire: 0.62 }, fcrScale: 25, manaRegenPerPt: 0.20 },
  'exp1_r_cast': { baseIncRatio: 0.44, elemIncRatios: { fire: 0.45, cold: 0.45, light: 0.45 }, fcrScale: 38, manaRegenPerPt: 0.25 },
  'exp1_r_ward': { baseIncRatio: 0.28, manaShieldRatio: 0.40, shieldPerPt: 10, manaRegenPerPt: 0.42, lifeRegenPerPt: 0.35 },
  'exp1_r_state': { baseIncRatio: 0.32, elemIncRatios: { fire: 0.30, cold: 0.30, light: 0.30 }, ailmentRatio: 0.95, procScale: 32 },
  '2a_r_off': { baseIncRatio: 0.35, unitDmgRatio: 1.05 },
  '2a_r_guard': { baseIncRatio: 0.28, unitDmgRatio: 0.40, unitLifeScale: 115, shieldPerPt: 8, lifeRegenPerPt: 0.45 },
  '2a_r_sync': { baseIncRatio: 0.52, elemIncRatios: { phys: 0.45, cold: 0.45 }, unitDmgRatio: 0.72, unitIasScale: 75 },
  '2b_r_dot': { baseIncRatio: 0.30, elemIncRatios: { poison: 0.95 }, ailmentRatio: 1.00 },
  '2b_r_consume': { baseIncRatio: 0.36, elemIncRatios: { poison: 0.55 }, detonateRatio: 0.95, cdrRatio: 0.25 },
  '2b_r_ce': { baseIncRatio: 0.38, elemIncRatios: { poison: 0.50, fire: 0.50 }, corpseBlastRatio: 1.05 },
  '2c_r_hex': { baseIncRatio: 0.30, detonateRatio: 0.75, hexPenMultRatio: 0.75, ailmentRatio: 0.45 },
  '2c_r_enfeeble': { baseIncRatio: 0.24, debuffedEnemyDmgRedRatio: 0.45, curseDurRedRatio: 0.80 },
  '2c_r_affliction': { baseIncRatio: 0.32, elemIncRatios: { magic: 0.85, poison: 0.85 } },
  'exp2_r_survive': { baseIncRatio: 0.30, unitDmgRatio: 0.65, unitLifeScale: 120, shieldPerPt: 8, lifeRegenPerPt: 0.40 },
  'exp2_r_toxin': { baseIncRatio: 0.34, elemIncRatios: { poison: 1.05 }, ailmentRatio: 0.85 },
  'exp2_r_salvage': { baseIncRatio: 0.40, elemIncRatios: { phys: 0.45, poison: 0.45 }, corpseBlastRatio: 0.80, manaRegenPerPt: 0.26, lifeRegenPerPt: 0.40 },
  '3a_r_cadence': { baseIncRatio: 0.35, elemIncRatios: { magic: 0.35 }, cdrRatio: 0.42, fcrScale: 25 },
  '3a_r_orbit': { baseIncRatio: 0.32, elemIncRatios: { magic: 0.55 }, fieldPulseRatio: 0.92, fieldTargetKinds: ['orbit'] },
  '3a_r_steady': { baseIncRatio: 0.48, elemIncRatios: { magic: 0.75 }, manaRegenPerPt: 0.32, shieldPerPt: 6 },
  '3b_r_focus': { baseIncRatio: 0.44, elemIncRatios: { magic: 1.10 }, critMultiRatio: 0.45 },
  '3b_r_pull': { baseIncRatio: 0.36, elemIncRatios: { magic: 0.58, phys: 0.58 }, cdrRatio: 0.30, fieldPulseRatio: 0.45, fieldTargetKinds: ALL_FIELDS },
  '3b_r_entropy': { baseIncRatio: 0.28, elemIncRatios: { magic: 0.30 }, shieldPerPt: 11, physDrRatio: 0.22, lifeRegenPerPt: 0.48 },
  'exp3_r_cover': { baseIncRatio: 0.34, elemIncRatios: { magic: 0.50 }, fieldPulseRatio: 0.94, fieldTargetKinds: ['orbit', ...ALL_FIELDS], fcrScale: 20 },
  'exp3_r_focus': { baseIncRatio: 0.46, elemIncRatios: { magic: 1.12 }, critChanceRatio: 0.18 },
  'exp3_r_entropy': { baseIncRatio: 0.30, shieldPerPt: 12, manaRegenPerPt: 0.28, physDrRatio: 0.24, lifeRegenPerPt: 0.45 },
  '4a_r_combo': { baseIncRatio: 0.42, elemIncRatios: { phys: 0.72 }, iasScale: 42 },
  '4a_r_onhit': { baseIncRatio: 0.36, elemIncRatios: { phys: 0.42 }, procScale: 38, ailmentRatio: 0.45, lohPerPt: 1.2 },
  '4a_r_sustain': { baseIncRatio: 0.30, elemIncRatios: { phys: 0.35 }, leechRateRatio: 0.08, lifeRegenPerPt: 0.70, lohPerPt: 1.8 },
  '4b_r_bulk': { baseIncRatio: 0.28, elemIncRatios: { phys: 0.35 }, maxLifeRatio: 0.45, shieldPerPt: 9, lifeRegenPerPt: 0.45 },
  '4b_r_regen': { baseIncRatio: 0.32, leechRateRatio: 0.10, lifeRegenPerPt: 0.95, ailmentRatio: 0.40 },
  '4b_r_lowlife': { baseIncRatio: 0.46, elemIncRatios: { phys: 0.88 }, physDrRatio: 0.28, critMultiRatio: 0.35 },
  '4c_r_heavy': { baseIncRatio: 0.48, elemIncRatios: { phys: 1.15 } },
  '4c_r_breach': { baseIncRatio: 0.38, elemIncRatios: { phys: 0.72 }, armorRatio: 0.35, cdrRatio: 0.25 },
  '4c_r_charge': { baseIncRatio: 0.42, elemIncRatios: { phys: 0.55 }, critChanceRatio: 0.20, critMultiRatio: 0.65 },
  'exp4_r_weapon': { baseIncRatio: 0.44, elemIncRatios: { phys: 0.85 }, iasScale: 35 },
  'exp4_r_sustain': { baseIncRatio: 0.30, leechRateRatio: 0.10, lifeRegenPerPt: 0.85, maxLifeRatio: 0.25 },
  'exp4_r_might': { baseIncRatio: 0.46, elemIncRatios: { phys: 1.12 }, critMultiRatio: 0.50, ailmentRatio: 0.40 },
  '5a_r_hammer': { baseIncRatio: 0.35, elemIncRatios: { magic: 0.60 }, fieldPulseRatio: 0.95, fieldTargetKinds: ['hammer'] },
  '5a_r_sanctum': { baseIncRatio: 0.38, elemIncRatios: { magic: 0.65, fire: 0.65 }, fieldPulseRatio: 0.50, fieldTargetKinds: ['hammer', ...ALL_FIELDS], fcrScale: 22 },
  '5a_r_aura': { baseIncRatio: 0.34, elemIncRatios: { magic: 0.42, phys: 0.42 }, auraReserveRatio: 0.38, cdrRatio: 0.28, manaRegenPerPt: 0.30 },
  '5b_r_bastion': { baseIncRatio: 0.28, armorRatio: 0.55, blockRatio: 0.32, shieldPerPt: 7, lifeRegenPerPt: 0.45 },
  '5b_r_counter': { baseIncRatio: 0.40, elemIncRatios: { phys: 0.58, magic: 0.58 }, thornsRatio: 0.95, armorRatio: 0.25 },
  '5b_r_aegis': { baseIncRatio: 0.26, physDrRatio: 0.28, shieldPerPt: 10, lifeRegenPerPt: 0.60 },
  '5c_r_reserve': { baseIncRatio: 0.28, auraReserveRatio: 0.50, fieldPulseRatio: 0.50, fieldTargetKinds: ['hammer', ...ALL_FIELDS] },
  '5c_r_ward': { baseIncRatio: 0.24, fourElemResScale: 50, maxResAt12: 2 },
  '5c_r_pulse': { baseIncRatio: 0.32, elemIncRatios: { light: 0.80, fire: 0.80 }, fieldPeriodRatio: 0.40 },
  'exp5_r_aura': { baseIncRatio: 0.36, elemIncRatios: { magic: 0.50, phys: 0.50 }, auraReserveRatio: 0.42, manaRegenPerPt: 0.32 },
  'exp5_r_aegis': { baseIncRatio: 0.28, blockRatio: 0.35, armorRatio: 0.50, shieldPerPt: 9, lifeRegenPerPt: 0.50 },
  'exp5_r_holy': { baseIncRatio: 0.44, elemIncRatios: { magic: 1.05 }, fieldPulseRatio: 0.65, fieldTargetKinds: ['hammer'], thornsRatio: 0.45 },
  '6a_r_output': { baseIncRatio: 0.36, elemIncRatios: { light: 0.58, fire: 0.58 }, fieldPulseRatio: 0.95, fieldTargetKinds: CONSTRUCTS },
  '6a_r_deploy': { baseIncRatio: 0.32, elemIncRatios: { light: 0.35, fire: 0.35 }, deployScale: 50, cdrRatio: 0.28 },
  '6a_r_proc': { baseIncRatio: 0.34, elemIncRatios: { poison: 0.42, light: 0.42, fire: 0.42 }, procScale: 40, ailmentRatio: 0.45 },
  '6b_r_martial': { baseIncRatio: 0.42, elemIncRatios: { phys: 0.78 }, iasScale: 40, chargeRetainRatio: 0.22 },
  '6b_r_elem': { baseIncRatio: 0.40, elemIncRatios: { fire: 0.82, cold: 0.82, light: 0.82 }, ailmentRatio: 0.35 },
  '6b_r_evade': { baseIncRatio: 0.28, dodgeRatio: 0.34, shieldPerPt: 7, lifeRegenPerPt: 0.50 },
  '6c_r_fade': { baseIncRatio: 0.24, dotMitRatio: 0.55, physDrRatio: 0.25 },
  '6c_r_dual_dot': { baseIncRatio: 0.28, dualReactionScale: 75, ailmentRatio: 0.40 },
  '6c_r_clone': { baseIncRatio: 0.24, meleeThrowIncRatio: 0.65, parryRatio: 0.25 },
  'exp6_r_construct': { baseIncRatio: 0.35, elemIncRatios: { light: 0.50, fire: 0.50 }, fieldPulseRatio: 0.90, fieldTargetKinds: CONSTRUCTS, deployScale: 32 },
  'exp6_r_martial': { baseIncRatio: 0.42, elemIncRatios: { phys: 0.55, fire: 0.55, light: 0.55 }, iasScale: 38, chargeRetainRatio: 0.20 },
  'exp6_r_shadow': { baseIncRatio: 0.30, dodgeRatio: 0.36, critChanceRatio: 0.16, shieldPerPt: 6, lifeRegenPerPt: 0.40 },
  '7a_r_precision': { baseIncRatio: 0.40, elemIncRatios: { phys: 0.45, cold: 0.45 }, critChanceRatio: 0.25, critMultiRatio: 0.65 },
  '7a_r_cover': { baseIncRatio: 0.38, elemIncRatios: { phys: 0.62, cold: 0.62, fire: 0.62 }, projSpeedScale: 60, pierceAt10: 1 },
  '7a_r_mobility': { baseIncRatio: 0.32, iasScale: 36, dodgeRatio: 0.22, cdrRatio: 0.24 },
  '7b_r_pierce': { baseIncRatio: 0.40, elemIncRatios: { phys: 0.78, light: 0.78 }, pierceAt5: 1, pierceAt10: 2 },
  '7b_r_split': { baseIncRatio: 0.38, elemIncRatios: { light: 0.65, phys: 0.65 }, chainAt10: 1, procScale: 24 },
  '7b_r_return': { baseIncRatio: 0.42, elemIncRatios: { phys: 0.70 }, projSpeedScale: 75, iasScale: 28 },
  'exp7_r_aim': { baseIncRatio: 0.42, elemIncRatios: { phys: 0.50 }, critChanceRatio: 0.26, critMultiRatio: 0.68 },
  'exp7_r_path': { baseIncRatio: 0.38, elemIncRatios: { phys: 0.58, light: 0.58 }, projSpeedScale: 55, pierceAt5: 1, chainAt10: 1 },
  'exp7_r_hunt': { baseIncRatio: 0.36, elemIncRatios: { phys: 0.55, cold: 0.55 }, iasScale: 34, cdrRatio: 0.25 },
  '8a_r_hit': { baseIncRatio: 0.44, elemIncRatios: { phys: 0.88, fire: 0.88, cold: 0.88 }, fcrScale: 24 },
  '8a_r_field': { baseIncRatio: 0.32, elemIncRatios: { phys: 0.45, fire: 0.45 }, fieldPulseRatio: 0.96, fieldTargetKinds: ALL_FIELDS, fieldPeriodRatio: 0.32 },
  '8a_r_area': { baseIncRatio: 0.38, elemIncRatios: { fire: 0.68, phys: 0.68 }, detonateRatio: 0.70, cdrRatio: 0.25 },
  '8b_r_chase': { baseIncRatio: 0.44, elemIncRatios: { phys: 0.80, poison: 0.80 }, iasScale: 40 },
  '8b_r_body': { baseIncRatio: 0.28, maxLifeRatio: 0.42, armorRatio: 0.50, physDrRatio: 0.20, shieldPerPt: 8, lifeRegenPerPt: 0.45 },
  '8b_r_regen': { baseIncRatio: 0.30, elemIncRatios: { phys: 0.32 }, leechRateRatio: 0.10, lifeRegenPerPt: 0.92, lohPerPt: 1.6 },
  '8c_r_off': { baseIncRatio: 0.35, unitDmgRatio: 1.05 },
  '8c_r_guard': { baseIncRatio: 0.28, unitDmgRatio: 0.42, unitLifeScale: 118, shieldPerPt: 8, lifeRegenPerPt: 0.48 },
  '8c_r_cmd': { baseIncRatio: 0.52, elemIncRatios: { phys: 0.45 }, unitDmgRatio: 0.74, unitIasScale: 75, cdrRatio: 0.25 },
  'exp8_r_nature': { baseIncRatio: 0.36, elemIncRatios: { fire: 0.52, cold: 0.52, phys: 0.52 }, fieldPulseRatio: 0.92, fieldTargetKinds: ALL_FIELDS, fieldPeriodRatio: 0.28 },
  'exp8_r_feral': { baseIncRatio: 0.40, elemIncRatios: { phys: 0.75 }, iasScale: 35, maxLifeRatio: 0.30, armorRatio: 0.35 },
  'exp8_r_pack': { baseIncRatio: 0.44, unitDmgRatio: 0.85, unitLifeScale: 70, unitIasScale: 60 },
});

export const EMPTY_EVALUATED_RESONANCE_V44: EvaluatedResonanceProfileV44 = Object.freeze({
  resonanceIncDamage: 0, resonanceIncByElement: [0, 0, 0, 0, 0, 0] as Vec6,
  resonanceFieldPulseMult: 1, resonanceFieldTargetKinds: [], resonanceFieldPeriodBonus: 0,
  resonanceAilmentMult: 1, resonanceDetonateMult: 1, resonanceCorpseBlastMult: 1, resonanceThornsMult: 1,
  resonanceCooldownRecoveryBonus: 0, resonanceFcrPct: 0, resonanceIasPct: 0, resonanceDeployPct: 0,
  resonanceProjectileSpeedPct: 0, resonancePierceBonus: 0, resonanceChainBonus: 0, resonanceProcChancePct: 0,
  resonanceCritChanceBonus: 0, resonanceCritMultiBonus: 0, resonanceChargeRetainBonus: 0,
  resonanceManaRegenFlat: 0, resonanceLifeRegenFlat: 0, resonanceShieldBonus: 0, resonanceMaxLifePct: 0,
  resonanceArmorPct: 0, resonanceBlockBonus: 0, resonanceDodgeBonus: 0, resonanceParryBonus: 0,
  resonancePhysDrBonus: 0, resonanceManaShieldBonus: 0, resonanceAuraReserveBonus: 0,
  resonanceLeechRateBonus: 0, resonanceLifeOnHitFlat: 0,
  resonanceUnitDamageMult: 1, resonanceUnitLifeBonusPct: 0, resonanceUnitIasPct: 0,
  resonanceHexPenMult: 1, resonanceDebuffedEnemyDmgRed: 0, resonanceCurseDurRedBonus: 0,
  resonanceFourElemRes: 0, resonanceMaxResBonus: 0, resonanceDotMitBonus: 0,
  resonanceDualAilmentReactionPct: 0, resonanceMeleeThrowInc: 0,
});

export function evaluateDifferentiatedResonanceV44(choiceId: string | null | undefined, hardPoints: number, rScale: number): EvaluatedResonanceProfileV44 {
  const pts = Math.max(0, Math.min(15, Math.floor(hardPoints)));
  const s = choiceId && pts > 0 && rScale > 0 ? RESONANCE_PROFILES_BY_ID_V44[choiceId] : undefined;
  if (!s) return EMPTY_EVALUATED_RESONANCE_V44;
  const incVec: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  if (s.elemIncRatios) {
    for (const [elem, ratio] of Object.entries(s.elemIncRatios)) {
      const idx = ELEMENT_INDEX_V4[elem as ElementV4];
      if (idx !== undefined && ratio) incVec[idx] = rScale * ratio;
    }
  }
  return {
    resonanceIncDamage: rScale * s.baseIncRatio, resonanceIncByElement: incVec,
    resonanceFieldPulseMult: 1 + rScale * (s.fieldPulseRatio ?? 0), resonanceFieldTargetKinds: s.fieldTargetKinds ?? [],
    resonanceFieldPeriodBonus: rScale * (s.fieldPeriodRatio ?? 0), resonanceAilmentMult: 1 + rScale * (s.ailmentRatio ?? 0),
    resonanceDetonateMult: 1 + rScale * (s.detonateRatio ?? 0), resonanceCorpseBlastMult: 1 + rScale * (s.corpseBlastRatio ?? 0),
    resonanceThornsMult: 1 + rScale * (s.thornsRatio ?? 0), resonanceCooldownRecoveryBonus: rScale * (s.cdrRatio ?? 0),
    resonanceFcrPct: rScale * (s.fcrScale ?? 0), resonanceIasPct: rScale * (s.iasScale ?? 0),
    resonanceDeployPct: rScale * (s.deployScale ?? 0), resonanceProjectileSpeedPct: rScale * (s.projSpeedScale ?? 0),
    resonancePierceBonus: pts >= 10 && s.pierceAt10 ? s.pierceAt10 : (pts >= 5 && s.pierceAt5 ? s.pierceAt5 : 0),
    resonanceChainBonus: pts >= 10 && s.chainAt10 ? s.chainAt10 : 0, resonanceProcChancePct: rScale * (s.procScale ?? 0),
    resonanceCritChanceBonus: rScale * (s.critChanceRatio ?? 0), resonanceCritMultiBonus: rScale * (s.critMultiRatio ?? 0),
    resonanceChargeRetainBonus: rScale * (s.chargeRetainRatio ?? 0),
    resonanceManaRegenFlat: pts * (s.manaRegenPerPt ?? 0), resonanceLifeRegenFlat: pts * (s.lifeRegenPerPt ?? 0),
    resonanceShieldBonus: pts * (s.shieldPerPt ?? 0), resonanceMaxLifePct: rScale * (s.maxLifeRatio ?? 0),
    resonanceArmorPct: rScale * (s.armorRatio ?? 0), resonanceBlockBonus: rScale * (s.blockRatio ?? 0),
    resonanceDodgeBonus: rScale * (s.dodgeRatio ?? 0), resonanceParryBonus: rScale * (s.parryRatio ?? 0),
    resonancePhysDrBonus: rScale * (s.physDrRatio ?? 0), resonanceManaShieldBonus: rScale * (s.manaShieldRatio ?? 0),
    resonanceAuraReserveBonus: rScale * (s.auraReserveRatio ?? 0), resonanceLeechRateBonus: rScale * (s.leechRateRatio ?? 0),
    resonanceLifeOnHitFlat: pts * (s.lohPerPt ?? 0), resonanceUnitDamageMult: 1 + rScale * (s.unitDmgRatio ?? 0),
    resonanceUnitLifeBonusPct: rScale * (s.unitLifeScale ?? 0), resonanceUnitIasPct: rScale * (s.unitIasScale ?? 0),
    resonanceHexPenMult: 1 + rScale * (s.hexPenMultRatio ?? 0),
    resonanceDebuffedEnemyDmgRed: rScale * (s.debuffedEnemyDmgRedRatio ?? 0),
    resonanceCurseDurRedBonus: rScale * (s.curseDurRedRatio ?? 0),
    resonanceFourElemRes: s.fourElemResScale ? Math.round(s.fourElemResScale * rScale) : 0,
    resonanceMaxResBonus: pts >= 12 && s.maxResAt12 ? s.maxResAt12 : 0,
    resonanceDotMitBonus: rScale * (s.dotMitRatio ?? 0),
    resonanceDualAilmentReactionPct: s.dualReactionScale ? Math.round(s.dualReactionScale * rScale) : 0,
    resonanceMeleeThrowInc: rScale * (s.meleeThrowIncRatio ?? 0),
  };
}

export function matchesPersistentKindForResonanceV44(activeResonanceId: string | null | undefined, kind: PersistentObjectKindV4): boolean {
  return Boolean(activeResonanceId && RESONANCE_PROFILES_BY_ID_V44[activeResonanceId]?.fieldTargetKinds?.includes(kind));
}

export interface InheritedTacticMetaV44 {
  readonly choiceId: string; readonly sourceMasteryId: string; readonly label: string;
  readonly baseKind: BaseKindV4; readonly timeDomain: TimeDomainV4; readonly nativeElement: ElementV4;
  readonly baseFrames: number; readonly baseCooldownFrames: number; readonly manaCost: number; readonly tags: readonly string[];
}

export const INHERITED_T_REPLACEMENT_METAS_V44: Readonly<Record<string, InheritedTacticMetaV44>> = Object.freeze({
  '1b_inh_bipolar': { choiceId: '1b_inh_bipolar', sourceMasteryId: '1B', label: '双极调和', baseKind: 'S', timeDomain: 'cast_fcr', nativeElement: 'cold', baseFrames: 12, baseCooldownFrames: 125, manaCost: 12, tags: ['inherited_tactic', 'spell', 'aoe'] },
  '2b_inh_toxin_extract': { choiceId: '2b_inh_toxin_extract', sourceMasteryId: '2B', label: '毒素萃取', baseKind: 'S', timeDomain: 'cast_fcr', nativeElement: 'poison', baseFrames: 12, baseCooldownFrames: 125, manaCost: 12, tags: ['inherited_tactic', 'spell', 'aoe'] },
  '2c_inh_hex_transfer': { choiceId: '2c_inh_hex_transfer', sourceMasteryId: '2C', label: '灾厄转嫁', baseKind: 'S', timeDomain: 'cast_fcr', nativeElement: 'poison', baseFrames: 12, baseCooldownFrames: 125, manaCost: 10, tags: ['inherited_tactic', 'spell', 'curse', 'cleanse'] },
  '3b_inh_gravity': { choiceId: '3b_inh_gravity', sourceMasteryId: '3B', label: '引力牵制', baseKind: 'S', timeDomain: 'cast_fcr', nativeElement: 'magic', baseFrames: 13, baseCooldownFrames: 140, manaCost: 14, tags: ['inherited_tactic', 'spell', 'aoe', 'pull'] },
  '5b_inh_shield_art': { choiceId: '5b_inh_shield_art', sourceMasteryId: '5B', label: '盾牌战技', baseKind: 'B', timeDomain: 'attack_ias', nativeElement: 'phys', baseFrames: 13, baseCooldownFrames: 125, manaCost: 10, tags: ['inherited_tactic', 'melee', 'shield'] },
  '5c_inh_sanctuary_vow': { choiceId: '5c_inh_sanctuary_vow', sourceMasteryId: '5C', label: '圣域誓言', baseKind: 'S', timeDomain: 'cast_fcr', nativeElement: 'magic', baseFrames: 10, baseCooldownFrames: 115, manaCost: 8, tags: ['inherited_tactic', 'spell', 'holy', 'cleanse'] },
  '6b_inh_boot_art': { choiceId: '6b_inh_boot_art', sourceMasteryId: '6B', label: '靴术战技', baseKind: 'K', timeDomain: 'attack_ias', nativeElement: 'phys', baseFrames: 11, baseCooldownFrames: 110, manaCost: 10, tags: ['inherited_tactic', 'melee', 'martial'] },
  '7a_inh_skirmish_step': { choiceId: '7a_inh_skirmish_step', sourceMasteryId: '7A', label: '游击步法', baseKind: 'W', timeDomain: 'attack_ias', nativeElement: 'phys', baseFrames: 11, baseCooldownFrames: 100, manaCost: 10, tags: ['inherited_tactic', 'movement'] },
  '7b_inh_throw_skill': { choiceId: '7b_inh_throw_skill', sourceMasteryId: '7B', label: '有限投掷战技', baseKind: 'W', timeDomain: 'attack_ias', nativeElement: 'phys', baseFrames: 11, baseCooldownFrames: 100, manaCost: 10, tags: ['inherited_tactic', 'projectile'] },
});

export function getInheritedTSlotReplacementSpecV44(choiceId: string | null | undefined): SlotReplacementSpecV4 | undefined {
  const m = choiceId ? INHERITED_T_REPLACEMENT_METAS_V44[choiceId] : undefined;
  if (!m) return undefined;
  const segW = m.choiceId === '7b_inh_throw_skill' ? 0.55 : (m.choiceId === '1b_inh_bipolar' ? 0.62 : 1);
  return {
    replacementId: m.choiceId, targetSlot: 'T', sourceId: m.sourceMasteryId,
    replacedSkill: {
      skillId: m.choiceId, slot: 'T', label: m.label, timeDomain: m.timeDomain,
      baseFrames: m.baseFrames, baseCooldownFrames: m.baseCooldownFrames, manaCost: m.manaCost,
      payMode: 'startup', interruptibleFrames: true, allowMidSequenceRetarget: true,
      components: [{ componentId: `${m.choiceId}_main`, baseKind: m.baseKind, nativeElement: m.nativeElement, routeMultiplier: 1.25, effectiveness: 1, segmentWeight: segW, tags: m.tags }],
    },
  };
}

export function resolveActiveInheritedTSlotMetaV44(build: CharacterBuildSpecV4): InheritedTacticMetaV44 | undefined {
  if (build.level < V4_POINT_BUDGET.secondaryUnlockLevel || build.secondary.kind !== 'dual_class' || build.secondaryPoints.inh < 1) return undefined;
  const meta = INHERITED_T_REPLACEMENT_METAS_V44[build.secondary.inheritanceChoiceId ?? ''];
  return meta && meta.sourceMasteryId === build.secondary.secondaryMasteryId ? meta : undefined;
}

export function computeReplacedTacticalCooldownFramesV44(replacementBaseCooldownFrames: number, passiveCdr: number, hardPointsT: number, choiceId?: string | boolean): number {
  if (replacementBaseCooldownFrames <= 0) return 0;
  const { tacticalCdr } = computeReplacedTacticalSlotModifiersV44(hardPointsT);
  const raw = replacementBaseCooldownFrames * (1 - Math.min(0.28, Math.max(0, passiveCdr))) * (1 - tacticalCdr);
  const useCeil = choiceId === true || choiceId === '2c_inh_hex_transfer' || choiceId === '5c_inh_sanctuary_vow';
  return Math.max(40, useCeil ? Math.ceil(raw - 1e-9) : Math.round(raw));
}
