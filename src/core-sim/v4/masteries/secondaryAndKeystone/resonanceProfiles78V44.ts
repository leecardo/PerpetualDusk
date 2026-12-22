/**
 * PerpetualDusk V4.4 (`V4.4-M01`) · 78 Differentiated Secondary & Class-Expertise Resonance Profiles
 * Replaces uniform `resonanceIncDamage` bucketing with 78 pairwise-distinct element, carrier, pulse,
 * construct, ballistic, ailment, cooldown, summon, and defense vectors (strictly hard-point `r` 0..15).
 */

import { ELEMENT_INDEX_V4, ZERO_VEC6, type BaseKindV4, type ElementV4, type Vec6 } from '../../contracts/index.js';

export interface ResonanceProfileSpecV44 {
  readonly choiceId: string;
  readonly elemInc?: Partial<Record<ElementV4, number>>;
  readonly elemPen?: Partial<Record<ElementV4, number>>;
  readonly orbitAndFieldPulseInc?: number;
  readonly hammerPulseInc?: number;
  readonly constructDamageInc?: number;
  readonly deploySpeedPct?: number;
  readonly ailmentDotInc?: number;
  readonly ailmentConsumeInc?: number;
  readonly corpseDetonateInc?: number;
  readonly spellTagInc?: number;
  readonly meleeTagInc?: number;
  readonly aoeTagInc?: number;
  readonly slamAndChargeInc?: number;
  readonly martialAndKickInc?: number;
  readonly projectileTagInc?: number;
  readonly chainAndSplitInc?: number;
  readonly returnAndThrowInc?: number;
  readonly shieldAndThornsInc?: number;
  readonly markedTargetInc?: number;
  readonly lowLifeAndExecInc?: number;
  readonly cooldownRecovery?: number;
  readonly fieldPeriodSpeedBonus?: number;
  readonly chargeRetainBonus?: number;
  readonly pierceCountAt8?: number;
  readonly limitedChainAt8?: number;
  readonly iasPct?: number;
  readonly fcrPct?: number;
  readonly fhrPct?: number;
  readonly critChanceBonus?: number;
  readonly critMultiBonus?: number;
  readonly armorPctBonus?: number;
  readonly blockChanceBonus?: number;
  readonly dodgeChanceBonus?: number;
  readonly manaShieldBonus?: number;
  readonly physDrBonus?: number;
  readonly shieldBonusFlat?: number;
  readonly manaRegenFlat?: number;
  readonly lifeRegenFlat?: number;
  readonly attackLeechBonus?: number;
  readonly lifeOnHitBonus?: number;
  readonly manaReservationEffBonus?: number;
  readonly procChancePct?: number;
  readonly chillBuildUpPct?: number;
  readonly poisonFasterTickPct?: number;
  readonly dodgeRecoveryPct?: number;
  readonly onBlockHealFlat?: number;
  readonly projectileSpeedPct?: number;
  readonly triggerManaCostRedPct?: number;
  readonly heatDissipationPct?: number;
  readonly unitDamageMultBonus?: number;
  readonly unitLifeBonus?: number;
  readonly summonIasPct?: number;
}

export const RESONANCE_PROFILES_78_V44: Readonly<Record<string, ResonanceProfileSpecV44>> = Object.freeze({
  // C1 Elementalist (1A, 1B, exp1)
  '1a_r_light': { choiceId: '1a_r_light', elemInc: { light: 0.34 }, elemPen: { light: 8 } },
  '1a_r_shock': { choiceId: '1a_r_shock', elemInc: { light: 0.16 }, ailmentConsumeInc: 0.28, procChancePct: 12 },
  '1a_r_mana_guard': { choiceId: '1a_r_mana_guard', manaShieldBonus: 0.14, manaRegenFlat: 4.2, elemInc: { light: 0.10, magic: 0.10 } },
  '1b_r_cold': { choiceId: '1b_r_cold', elemInc: { cold: 0.34 }, elemPen: { cold: 8 }, chillBuildUpPct: 36 },
  '1b_r_fire': { choiceId: '1b_r_fire', elemInc: { fire: 0.30 }, elemPen: { fire: 6 }, ailmentDotInc: 0.26 },
  '1b_r_alt': { choiceId: '1b_r_alt', elemInc: { fire: 0.20, cold: 0.20 }, manaRegenFlat: 3.2, cooldownRecovery: 0.08 },
  'exp1_r_cast': { choiceId: 'exp1_r_cast', spellTagInc: 0.26, fcrPct: 15, elemInc: { fire: 0.10, cold: 0.10, light: 0.10 } },
  'exp1_r_ward': { choiceId: 'exp1_r_ward', manaShieldBonus: 0.16, shieldBonusFlat: 135, manaRegenFlat: 4.8 },
  'exp1_r_state': { choiceId: 'exp1_r_state', ailmentDotInc: 0.24, ailmentConsumeInc: 0.24, chillBuildUpPct: 30, elemPen: { fire: 6, cold: 6, light: 6 } },

  // C2 Necromancer (2A, 2B, exp2)
  '2a_r_off': { choiceId: '2a_r_off', unitDamageMultBonus: 0.34, summonIasPct: 18 },
  '2a_r_guard': { choiceId: '2a_r_guard', unitLifeBonus: 0.42, shieldBonusFlat: 125, physDrBonus: 0.06 },
  '2a_r_sync': { choiceId: '2a_r_sync', unitDamageMultBonus: 0.18, unitLifeBonus: 0.18, elemInc: { phys: 0.18, magic: 0.18 } },
  '2b_r_dot': { choiceId: '2b_r_dot', elemInc: { poison: 0.32 }, ailmentDotInc: 0.24, poisonFasterTickPct: 22 },
  '2b_r_consume': { choiceId: '2b_r_consume', ailmentConsumeInc: 0.34, elemPen: { poison: 9 }, elemInc: { poison: 0.14 } },
  '2b_r_ce': { choiceId: '2b_r_ce', corpseDetonateInc: 0.36, elemInc: { phys: 0.18, fire: 0.18 } },
  'exp2_r_survive': { choiceId: 'exp2_r_survive', unitLifeBonus: 0.38, unitDamageMultBonus: 0.22, lifeRegenFlat: 8.5 },
  'exp2_r_toxin': { choiceId: 'exp2_r_toxin', elemInc: { poison: 0.34 }, elemPen: { poison: 8 }, poisonFasterTickPct: 18 },
  'exp2_r_salvage': { choiceId: 'exp2_r_salvage', corpseDetonateInc: 0.28, shieldBonusFlat: 130, manaRegenFlat: 3.4, elemInc: { phys: 0.16 } },

  // C3 Astromancer (3A, 3B, exp3)
  '3a_r_cadence': { choiceId: '3a_r_cadence', cooldownRecovery: 0.14, fcrPct: 14, manaRegenFlat: 3.2 },
  '3a_r_orbit': { choiceId: '3a_r_orbit', orbitAndFieldPulseInc: 0.32, elemInc: { magic: 0.20 } },
  '3a_r_steady': { choiceId: '3a_r_steady', heatDissipationPct: 24, elemInc: { magic: 0.16 }, shieldBonusFlat: 105, manaRegenFlat: 2.6 },
  '3b_r_focus': { choiceId: '3b_r_focus', elemInc: { magic: 0.34 }, elemPen: { magic: 8 } },
  '3b_r_pull': { choiceId: '3b_r_pull', aoeTagInc: 0.26, cooldownRecovery: 0.10, elemInc: { magic: 0.14 } },
  '3b_r_entropy': { choiceId: '3b_r_entropy', shieldBonusFlat: 165, physDrBonus: 0.07, lifeRegenFlat: 6.5 },
  'exp3_r_cover': { choiceId: 'exp3_r_cover', orbitAndFieldPulseInc: 0.34, fieldPeriodSpeedBonus: 0.10, elemInc: { magic: 0.14 } },
  'exp3_r_focus': { choiceId: 'exp3_r_focus', aoeTagInc: 0.24, elemInc: { magic: 0.24 }, elemPen: { magic: 8 } },
  'exp3_r_entropy': { choiceId: 'exp3_r_entropy', shieldBonusFlat: 180, manaRegenFlat: 4.0, heatDissipationPct: 20 },

  // C4 Bloodsworn (4A, 4B, 4C, exp4)
  '4a_r_combo': { choiceId: '4a_r_combo', meleeTagInc: 0.26, iasPct: 16, elemInc: { phys: 0.12 } },
  '4a_r_onhit': { choiceId: '4a_r_onhit', procChancePct: 16, critChanceBonus: 0.07, elemInc: { phys: 0.14 } },
  '4a_r_sustain': { choiceId: '4a_r_sustain', attackLeechBonus: 0.035, lifeOnHitBonus: 18, lifeRegenFlat: 8.0 },
  '4b_r_bulk': { choiceId: '4b_r_bulk', armorPctBonus: 0.22, shieldBonusFlat: 145, physDrBonus: 0.07 },
  '4b_r_regen': { choiceId: '4b_r_regen', lifeRegenFlat: 13.5, attackLeechBonus: 0.04, ailmentDotInc: 0.16 },
  '4b_r_lowlife': { choiceId: '4b_r_lowlife', lowLifeAndExecInc: 0.32, physDrBonus: 0.09, elemInc: { phys: 0.16 } },
  '4c_r_heavy': { choiceId: '4c_r_heavy', elemInc: { phys: 0.34 }, elemPen: { phys: 8 } },
  '4c_r_breach': { choiceId: '4c_r_breach', aoeTagInc: 0.26, elemInc: { phys: 0.16 }, critMultiBonus: 0.22 },
  '4c_r_charge': { choiceId: '4c_r_charge', slamAndChargeInc: 0.32, fhrPct: 28, physDrBonus: 0.06 },
  'exp4_r_weapon': { choiceId: 'exp4_r_weapon', elemInc: { phys: 0.28 }, iasPct: 14, critChanceBonus: 0.06 },
  'exp4_r_sustain': { choiceId: 'exp4_r_sustain', attackLeechBonus: 0.045, lifeOnHitBonus: 22, lifeRegenFlat: 10.5 },
  'exp4_r_might': { choiceId: 'exp4_r_might', slamAndChargeInc: 0.30, elemPen: { phys: 9 }, critMultiBonus: 0.24 },

  // C5 Paladin (5A, 5B, exp5)
  '5a_r_hammer': { choiceId: '5a_r_hammer', hammerPulseInc: 0.34, elemInc: { magic: 0.18 } },
  '5a_r_sanctum': { choiceId: '5a_r_sanctum', orbitAndFieldPulseInc: 0.24, aoeTagInc: 0.20, lifeRegenFlat: 7.5 },
  '5a_r_aura': { choiceId: '5a_r_aura', manaReservationEffBonus: 0.14, manaRegenFlat: 3.6, elemInc: { magic: 0.16, phys: 0.12 } },
  '5b_r_bastion': { choiceId: '5b_r_bastion', armorPctBonus: 0.28, blockChanceBonus: 0.10 },
  '5b_r_counter': { choiceId: '5b_r_counter', shieldAndThornsInc: 0.34, onBlockHealFlat: 24, elemInc: { phys: 0.16 } },
  '5b_r_aegis': { choiceId: '5b_r_aegis', shieldBonusFlat: 155, physDrBonus: 0.08, lifeRegenFlat: 8.0 },
  'exp5_r_aura': { choiceId: 'exp5_r_aura', manaReservationEffBonus: 0.16, hammerPulseInc: 0.22, elemInc: { magic: 0.16, phys: 0.16 } },
  'exp5_r_aegis': { choiceId: 'exp5_r_aegis', blockChanceBonus: 0.12, armorPctBonus: 0.25, onBlockHealFlat: 28 },
  'exp5_r_holy': { choiceId: 'exp5_r_holy', elemInc: { magic: 0.26, phys: 0.22 }, elemPen: { magic: 7, phys: 7 } },

  // C6 Assassin (6A, 6B, exp6)
  '6a_r_output': { choiceId: '6a_r_output', constructDamageInc: 0.34, elemInc: { light: 0.16, fire: 0.16 } },
  '6a_r_deploy': { choiceId: '6a_r_deploy', deploySpeedPct: 26, cooldownRecovery: 0.10, constructDamageInc: 0.14 },
  '6a_r_proc': { choiceId: '6a_r_proc', procChancePct: 18, triggerManaCostRedPct: 25, elemPen: { light: 6, fire: 6 } },
  '6b_r_martial': { choiceId: '6b_r_martial', martialAndKickInc: 0.30, iasPct: 16, elemInc: { phys: 0.14 } },
  '6b_r_elem': { choiceId: '6b_r_elem', elemInc: { fire: 0.24, cold: 0.20, light: 0.20 }, elemPen: { fire: 5, cold: 5, light: 5 } },
  '6b_r_evade': { choiceId: '6b_r_evade', dodgeChanceBonus: 0.11, dodgeRecoveryPct: 30, lifeRegenFlat: 7.0 },
  'exp6_r_construct': { choiceId: 'exp6_r_construct', constructDamageInc: 0.32, deploySpeedPct: 20, elemPen: { light: 6, fire: 6 } },
  'exp6_r_martial': { choiceId: 'exp6_r_martial', martialAndKickInc: 0.28, chargeRetainBonus: 0.08, elemInc: { fire: 0.18, phys: 0.14 } },
  'exp6_r_shadow': { choiceId: 'exp6_r_shadow', dodgeChanceBonus: 0.10, critChanceBonus: 0.08, critMultiBonus: 0.22 },

  // C7 Ranger (7A, 7B, exp7)
  '7a_r_precision': { choiceId: '7a_r_precision', critChanceBonus: 0.10, critMultiBonus: 0.26, elemInc: { phys: 0.14 } },
  '7a_r_cover': { choiceId: '7a_r_cover', projectileTagInc: 0.30, projectileSpeedPct: 28 },
  '7a_r_mobility': { choiceId: '7a_r_mobility', dodgeChanceBonus: 0.08, iasPct: 15, cooldownRecovery: 0.09 },
  '7b_r_pierce': { choiceId: '7b_r_pierce', pierceCountAt8: 1, elemPen: { phys: 9 }, projectileTagInc: 0.20 },
  '7b_r_split': { choiceId: '7b_r_split', chainAndSplitInc: 0.30, limitedChainAt8: 1, projectileTagInc: 0.14 },
  '7b_r_return': { choiceId: '7b_r_return', returnAndThrowInc: 0.32, projectileSpeedPct: 25, manaRegenFlat: 2.8 },
  'exp7_r_aim': { choiceId: 'exp7_r_aim', critChanceBonus: 0.09, critMultiBonus: 0.24, projectileTagInc: 0.18 },
  'exp7_r_path': { choiceId: 'exp7_r_path', projectileTagInc: 0.26, pierceCountAt8: 1, projectileSpeedPct: 24 },
  'exp7_r_hunt': { choiceId: 'exp7_r_hunt', markedTargetInc: 0.28, elemPen: { phys: 7, cold: 7 }, iasPct: 12 },

  // C8 Druid (8A, 8B, 8C, exp8)
  '8a_r_hit': { choiceId: '8a_r_hit', elemInc: { phys: 0.24, fire: 0.24 }, elemPen: { phys: 6, fire: 6 } },
  '8a_r_field': { choiceId: '8a_r_field', orbitAndFieldPulseInc: 0.34, fieldPeriodSpeedBonus: 0.12 },
  '8a_r_area': { choiceId: '8a_r_area', aoeTagInc: 0.26, cooldownRecovery: 0.10, shieldBonusFlat: 95 },
  '8b_r_chase': { choiceId: '8b_r_chase', meleeTagInc: 0.26, iasPct: 16, attackLeechBonus: 0.025 },
  '8b_r_body': { choiceId: '8b_r_body', armorPctBonus: 0.26, physDrBonus: 0.08, fhrPct: 25 },
  '8b_r_regen': { choiceId: '8b_r_regen', lifeRegenFlat: 14.0, lifeOnHitBonus: 20, shieldBonusFlat: 90 },
  '8c_r_off': { choiceId: '8c_r_off', unitDamageMultBonus: 0.34, summonIasPct: 20 },
  '8c_r_guard': { choiceId: '8c_r_guard', unitLifeBonus: 0.44, lifeRegenFlat: 9.0, physDrBonus: 0.05 },
  '8c_r_cmd': { choiceId: '8c_r_cmd', unitDamageMultBonus: 0.20, markedTargetInc: 0.22, cooldownRecovery: 0.10 },
  'exp8_r_nature': { choiceId: 'exp8_r_nature', orbitAndFieldPulseInc: 0.28, elemInc: { phys: 0.20, fire: 0.20 }, fieldPeriodSpeedBonus: 0.08 },
  'exp8_r_feral': { choiceId: 'exp8_r_feral', meleeTagInc: 0.26, armorPctBonus: 0.20, iasPct: 14, lifeOnHitBonus: 16 },
  'exp8_r_pack': { choiceId: 'exp8_r_pack', unitDamageMultBonus: 0.28, unitLifeBonus: 0.28, markedTargetInc: 0.18 },
});

export interface EvaluatedResonanceDetailV44 {
  readonly activeChoiceId: string | null;
  readonly elemInc: Vec6;
  readonly elemPen: Vec6;
  readonly orbitAndFieldPulseInc: number;
  readonly hammerPulseInc: number;
  readonly constructDamageInc: number;
  readonly deploySpeedPct: number;
  readonly ailmentDotInc: number;
  readonly ailmentConsumeInc: number;
  readonly corpseDetonateInc: number;
  readonly spellTagInc: number;
  readonly meleeTagInc: number;
  readonly aoeTagInc: number;
  readonly slamAndChargeInc: number;
  readonly martialAndKickInc: number;
  readonly projectileTagInc: number;
  readonly chainAndSplitInc: number;
  readonly returnAndThrowInc: number;
  readonly shieldAndThornsInc: number;
  readonly markedTargetInc: number;
  readonly lowLifeAndExecInc: number;
  readonly cooldownRecovery: number;
  readonly fieldPeriodSpeedBonus: number;
  readonly chargeRetainBonus: number;
  readonly pierceCountBonus: number;
  readonly limitedChainBonus: number;
  readonly iasPct: number;
  readonly fcrPct: number;
  readonly fhrPct: number;
  readonly critChanceBonus: number;
  readonly critMultiBonus: number;
  readonly armorPctBonus: number;
  readonly blockChanceBonus: number;
  readonly dodgeChanceBonus: number;
  readonly manaShieldBonus: number;
  readonly physDrBonus: number;
  readonly shieldBonusFlat: number;
  readonly manaRegenFlat: number;
  readonly lifeRegenFlat: number;
  readonly attackLeechBonus: number;
  readonly lifeOnHitBonus: number;
  readonly manaReservationEffBonus: number;
  readonly procChancePct: number;
  readonly chillBuildUpPct: number;
  readonly poisonFasterTickPct: number;
  readonly dodgeRecoveryPct: number;
  readonly onBlockHealFlat: number;
  readonly projectileSpeedPct: number;
  readonly triggerManaCostRedPct: number;
  readonly heatDissipationPct: number;
  readonly unitDamageMult: number;
  readonly unitLifeBonus: number;
  readonly summonIasPct: number;
  readonly headlineEffectiveScale: number;
}

export const EMPTY_RESONANCE_DETAIL_V44: EvaluatedResonanceDetailV44 = Object.freeze({
  activeChoiceId: null,
  elemInc: ZERO_VEC6,
  elemPen: ZERO_VEC6,
  orbitAndFieldPulseInc: 0,
  hammerPulseInc: 0,
  constructDamageInc: 0,
  deploySpeedPct: 0,
  ailmentDotInc: 0,
  ailmentConsumeInc: 0,
  corpseDetonateInc: 0,
  spellTagInc: 0,
  meleeTagInc: 0,
  aoeTagInc: 0,
  slamAndChargeInc: 0,
  martialAndKickInc: 0,
  projectileTagInc: 0,
  chainAndSplitInc: 0,
  returnAndThrowInc: 0,
  shieldAndThornsInc: 0,
  markedTargetInc: 0,
  lowLifeAndExecInc: 0,
  cooldownRecovery: 0,
  fieldPeriodSpeedBonus: 0,
  chargeRetainBonus: 0,
  pierceCountBonus: 0,
  limitedChainBonus: 0,
  iasPct: 0,
  fcrPct: 0,
  fhrPct: 0,
  critChanceBonus: 0,
  critMultiBonus: 0,
  armorPctBonus: 0,
  blockChanceBonus: 0,
  dodgeChanceBonus: 0,
  manaShieldBonus: 0,
  physDrBonus: 0,
  shieldBonusFlat: 0,
  manaRegenFlat: 0,
  lifeRegenFlat: 0,
  attackLeechBonus: 0,
  lifeOnHitBonus: 0,
  manaReservationEffBonus: 0,
  procChancePct: 0,
  chillBuildUpPct: 0,
  poisonFasterTickPct: 0,
  dodgeRecoveryPct: 0,
  onBlockHealFlat: 0,
  projectileSpeedPct: 0,
  triggerManaCostRedPct: 0,
  heatDissipationPct: 0,
  unitDamageMult: 1,
  unitLifeBonus: 0,
  summonIasPct: 0,
  headlineEffectiveScale: 0,
});

function buildScaledVec6(map: Partial<Record<ElementV4, number>> | undefined, ratio: number): Vec6 {
  if (!map || ratio <= 0) return ZERO_VEC6;
  const arr = [0, 0, 0, 0, 0, 0];
  for (const [el, val] of Object.entries(map)) {
    const idx = ELEMENT_INDEX_V4[el as ElementV4];
    if (idx !== undefined && val) {
      arr[idx] = Number((val * ratio).toFixed(6));
    }
  }
  return Object.freeze(arr) as Vec6;
}

export function evaluateResonanceProfileAtPointsV44(
  choiceId: string | undefined,
  hardResonancePoints: number,
): EvaluatedResonanceDetailV44 {
  const pts = Math.max(0, Math.min(15, Math.floor(hardResonancePoints || 0)));
  if (pts <= 0 || !choiceId) return EMPTY_RESONANCE_DETAIL_V44;
  const spec = RESONANCE_PROFILES_78_V44[choiceId];
  if (!spec) return EMPTY_RESONANCE_DETAIL_V44;

  const ratio = (0.04 + ((pts - 1) / 14) * 0.28) / 0.32;
  const s = (v?: number) => (v ? Number((v * ratio).toFixed(6)) : 0);
  const elemInc = buildScaledVec6(spec.elemInc, ratio);
  const elemPen = buildScaledVec6(spec.elemPen, ratio);
  const maxElem = Math.max(...elemInc);
  const headline = Math.max(
    0.16 * ratio,
    maxElem,
    s(spec.orbitAndFieldPulseInc),
    s(spec.hammerPulseInc),
    s(spec.constructDamageInc),
    s(spec.spellTagInc),
    s(spec.meleeTagInc),
    s(spec.projectileTagInc),
    s(spec.unitDamageMultBonus),
  );

  return {
    activeChoiceId: spec.choiceId,
    elemInc,
    elemPen,
    orbitAndFieldPulseInc: s(spec.orbitAndFieldPulseInc),
    hammerPulseInc: s(spec.hammerPulseInc),
    constructDamageInc: s(spec.constructDamageInc),
    deploySpeedPct: s(spec.deploySpeedPct),
    ailmentDotInc: s(spec.ailmentDotInc),
    ailmentConsumeInc: s(spec.ailmentConsumeInc),
    corpseDetonateInc: s(spec.corpseDetonateInc),
    spellTagInc: s(spec.spellTagInc),
    meleeTagInc: s(spec.meleeTagInc),
    aoeTagInc: s(spec.aoeTagInc),
    slamAndChargeInc: s(spec.slamAndChargeInc),
    martialAndKickInc: s(spec.martialAndKickInc),
    projectileTagInc: s(spec.projectileTagInc),
    chainAndSplitInc: s(spec.chainAndSplitInc),
    returnAndThrowInc: s(spec.returnAndThrowInc),
    shieldAndThornsInc: s(spec.shieldAndThornsInc),
    markedTargetInc: s(spec.markedTargetInc),
    lowLifeAndExecInc: s(spec.lowLifeAndExecInc),
    cooldownRecovery: s(spec.cooldownRecovery),
    fieldPeriodSpeedBonus: s(spec.fieldPeriodSpeedBonus),
    chargeRetainBonus: s(spec.chargeRetainBonus),
    pierceCountBonus: spec.pierceCountAt8 && pts >= 8 ? spec.pierceCountAt8 : 0,
    limitedChainBonus: spec.limitedChainAt8 && pts >= 8 ? spec.limitedChainAt8 : 0,
    iasPct: s(spec.iasPct),
    fcrPct: s(spec.fcrPct),
    fhrPct: s(spec.fhrPct),
    critChanceBonus: s(spec.critChanceBonus),
    critMultiBonus: s(spec.critMultiBonus),
    armorPctBonus: s(spec.armorPctBonus),
    blockChanceBonus: s(spec.blockChanceBonus),
    dodgeChanceBonus: s(spec.dodgeChanceBonus),
    manaShieldBonus: s(spec.manaShieldBonus),
    physDrBonus: s(spec.physDrBonus),
    shieldBonusFlat: Math.round(s(spec.shieldBonusFlat)),
    manaRegenFlat: Number(s(spec.manaRegenFlat).toFixed(3)),
    lifeRegenFlat: Number(s(spec.lifeRegenFlat).toFixed(3)),
    attackLeechBonus: s(spec.attackLeechBonus),
    lifeOnHitBonus: Math.round(s(spec.lifeOnHitBonus)),
    manaReservationEffBonus: s(spec.manaReservationEffBonus),
    procChancePct: s(spec.procChancePct),
    chillBuildUpPct: s(spec.chillBuildUpPct),
    poisonFasterTickPct: s(spec.poisonFasterTickPct),
    dodgeRecoveryPct: s(spec.dodgeRecoveryPct),
    onBlockHealFlat: Math.round(s(spec.onBlockHealFlat)),
    projectileSpeedPct: s(spec.projectileSpeedPct),
    triggerManaCostRedPct: s(spec.triggerManaCostRedPct),
    heatDissipationPct: s(spec.heatDissipationPct),
    unitDamageMult: Number((1 + s(spec.unitDamageMultBonus)).toFixed(6)),
    unitLifeBonus: s(spec.unitLifeBonus),
    summonIasPct: s(spec.summonIasPct),
    headlineEffectiveScale: Number(headline.toFixed(6)),
  };
}

export function computePersistentObjectResonancePulseMultV44(
  res: EvaluatedResonanceDetailV44,
  kind: 'field_hit' | 'field_dot' | 'orbit' | 'hammer' | 'sentry' | 'trap' | 'mine' | 'delayed_sigil',
): number {
  if (!res.activeChoiceId) return 1;
  if (kind === 'hammer') return 1 + res.hammerPulseInc + res.orbitAndFieldPulseInc * 0.5;
  if (kind === 'sentry' || kind === 'trap' || kind === 'mine') return 1 + res.constructDamageInc;
  return 1 + res.orbitAndFieldPulseInc;
}

export function computeActionMatchedResonanceIncV44(params: {
  readonly res: EvaluatedResonanceDetailV44;
  readonly baseKind: BaseKindV4;
  readonly tags: readonly string[];
  readonly targetMarkedPrey?: boolean;
  readonly heroLowLife?: boolean;
  readonly targetExecRange?: boolean;
}): number {
  const { res, baseKind, tags } = params;
  if (!res.activeChoiceId) return 0;
  let inc = 0;
  if (baseKind === 'S' || tags.includes('spell')) inc += res.spellTagInc;
  if (baseKind === 'C' || tags.includes('melee')) inc += res.meleeTagInc;
  if (tags.includes('aoe') || tags.includes('pull')) inc += res.aoeTagInc;
  if (tags.includes('slam') || tags.includes('heavy_charge')) inc += res.slamAndChargeInc;
  if (baseKind === 'K' || tags.includes('martial')) inc += res.martialAndKickInc;
  if (tags.includes('projectile') || tags.includes('ranged')) inc += res.projectileTagInc;
  if (tags.includes('chain') || tags.includes('throwing')) inc += res.chainAndSplitInc;
  if (tags.includes('throwing')) inc += res.returnAndThrowInc;
  if (baseKind === 'B' || tags.includes('thorns')) inc += res.shieldAndThornsInc;
  if (params.targetMarkedPrey) inc += res.markedTargetInc;
  if (params.heroLowLife || params.targetExecRange) inc += res.lowLifeAndExecInc;
  return inc;
}
