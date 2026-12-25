/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · Secondary Resonance (r: 1..15) & Single-Hop / Stage-3 Transmutation (t: 1..15)
 * Strictly reads hard points for r & t (zero soft-skill inflation) and calibrated X_perm (`perm_reserve_invest`, `perm_evasion_invest`)
 * for transmutations. Differentiates all 87 resonance choices (21 × 3 dual-class + 8 × 3 class expertise).
 */

import { expandStage3ChannelEdgesV43, type CharacterBuildSpecV4, type ConversionEdgeSpecV4 } from '../../contracts/index.js';
import { evaluateSingleHopTransmutationsV4 } from '../../compiler/transmutationDag.js';
import {
  deriveAttributesAndPoolsV4,
  deriveCommandModelV4,
  type FourAttributesV4,
} from '../../progression/attributesAndCommand.js';
import { evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../registry.js';
import {
  EMPTY_EVALUATED_RESONANCE_V44,
  evaluateDifferentiatedResonanceV44,
  type EvaluatedResonanceProfileV44,
} from './resonanceProfilesV44.js';

export const CASTER_PRIMARY_MASTERIES_V43: ReadonlySet<string> = new Set([
  '1A', '1B', '2A', '2B', '2C', '3A', '3B', '5A', '5C', '6A', '8A', '8C',
]);

export function applyDualCasterPermStatFallbacksV43(
  build: CharacterBuildSpecV4,
  baseSnap: Record<string, number>,
): Record<string, number> {
  if (build.secondary.kind !== 'dual_class' || !CASTER_PRIMARY_MASTERIES_V43.has(build.primaryMasteryId)) {
    return baseSnap;
  }
  const eneFallback = Math.round((baseSnap.perm_ene ?? 10) * 0.78);
  const fcr = baseSnap.perm_fcr ?? 0;
  return {
    ...baseSnap,
    perm_str: Math.max(baseSnap.perm_str ?? 10, eneFallback),
    perm_dex: Math.max(baseSnap.perm_dex ?? 10, eneFallback),
    perm_ias: Math.max(baseSnap.perm_ias ?? 0, Math.round(fcr * 0.75)),
    perm_weapon_mass: Math.max(baseSnap.perm_weapon_mass ?? 20, Math.round(45 + build.level * 1.35 + fcr * 0.65)),
    perm_pierce_count: Math.max(baseSnap.perm_pierce_count ?? 1, Math.min(6, Math.max(1, Math.floor(build.primaryPoints.Q / 6)))),
  };
}

export interface EvaluatedSecondaryPassiveBonusesV4 extends EvaluatedResonanceProfileV44 {
  readonly activeResonanceId: string | null;
  readonly transmutedFlatDamageScalar: number;
  readonly transmutedHeroActionScalar: number;
  readonly transmutedUnitIasBonusPct: number;
  readonly transmutedPackAssistBonus: number;
  readonly transmutedThornsBaseFlat: number;
  readonly transmutedPostPayShieldFlat: number;
  readonly transmutedProcChanceBonus: number;
  readonly transmutedCooldownRecovery: number;
  readonly unitLifeSurvivalBonus: number;
  readonly pressureMitigationBonus: number;
  readonly chargeRetainBonus: number;
  readonly limitedChainBonus: number;
  readonly fieldPeriodSpeedBonus: number;
  readonly transmutedAllElemPenPct: number;
  readonly transmutedDotMitBonus: number;
  readonly transmutedFourElemRes: number;
  readonly transmutedHolyFlatEach: number;
  readonly transmutedPoisonBleedMagPct: number;
  readonly stage3ConversionEdges: readonly ConversionEdgeSpecV4[];
}

export interface PermTransmuteContextV43 {
  readonly fcr?: number;
  readonly ias?: number;
  readonly deploySpeed?: number;
  readonly weaponMass?: number;
  readonly permGear?: Partial<FourAttributesV4>;
  readonly permGearManaReservationEfficiency?: number;
  readonly permGearDodgeChance?: number;
  readonly permGearWeaponParryChance?: number;
}

export function resonanceContinuousScaleV4(hardResonancePoints: number): number {
  const pts = Math.max(0, Math.min(15, Math.floor(hardResonancePoints)));
  if (pts <= 0) return 0;
  return 0.04 + ((pts - 1) / 14) * 0.28;
}

export function buildPermStatSnapshotV43(
  build: CharacterBuildSpecV4,
  commandPerm = 0,
  armorPerm = 360,
  permSpeeds?: Readonly<PermTransmuteContextV43>,
): Record<string, number> {
  const derived = deriveAttributesAndPoolsV4({
    level: build.level,
    allocated: build.allocatedAttributes,
    permGear: permSpeeds?.permGear,
  });
  const cmd = deriveCommandModelV4({ commandPerm });
  const calibratedCommandInput = 40 + build.primaryPoints.U * 3 + cmd.commandPerm;
  const fcrPerm = Math.max(0, permSpeeds?.fcr ?? Math.floor(derived.perm.ene * 0.25));
  const iasPerm = Math.max(0, permSpeeds?.ias ?? Math.floor(derived.perm.dex * 0.25));
  const deployPerm = Math.max(0, permSpeeds?.deploySpeed ?? 0);
  const deployDualSource = Math.max(deployPerm + iasPerm, Math.round(fcrPerm * 0.6));
  const rawMass = permSpeeds?.weaponMass && permSpeeds.weaponMass > 20 ? permSpeeds.weaponMass : (45 + build.level * 1.8);
  const weaponMassPerm = Math.max(20, rawMass);
  const isNonSummonExpCmd =
    build.secondary.kind === 'class_expertise' &&
    (build.primaryMasteryId === '2B' || build.primaryMasteryId === '2C' || build.primaryMasteryId === '8A' || build.primaryMasteryId === '8B');
  const expCmdFallback = isNonSummonExpCmd ? Math.min(260, Math.round(derived.perm.ene * 0.52 + derived.perm.str * 0.32)) : 0;
  const pierceFloor = build.primaryPoints.P + build.primaryPoints.Q >= 6 ? 2 : 1;
  const auraInvest = Math.min(
    145,
    build.primaryPoints.U * 5 + (build.primaryPoints.P + build.primaryPoints.Q >= 10 ? 35 : 0) + Math.floor(build.level * 0.25),
  );
  const permReserveInvest = Math.min(
    180,
    auraInvest + Math.round(Math.max(0, permSpeeds?.permGearManaReservationEfficiency ?? 0) * 250),
  );
  const permEvasionInvest = Math.min(
    160,
    Math.round(
      (Math.max(0, permSpeeds?.permGearDodgeChance ?? 0) + Math.max(0, permSpeeds?.permGearWeaponParryChance ?? 0)) * 200 +
      derived.perm.dex * 0.22,
    ),
  );
  return applyDualCasterPermStatFallbacksV43(build, {
    perm_str: derived.perm.str,
    perm_dex: derived.perm.dex,
    perm_vit: derived.perm.vit,
    perm_ene: derived.perm.ene,
    perm_max_life: derived.nakedPermLife,
    perm_max_mana: derived.baseMana,
    perm_armor: Math.max(0, armorPerm),
    perm_command: Math.max(calibratedCommandInput, expCmdFallback),
    perm_fcr: fcrPerm,
    perm_ias: iasPerm,
    perm_deploy_speed: deployDualSource,
    perm_pierce_count: Math.min(6, Math.max(pierceFloor, Math.floor(build.primaryPoints.P / 5))),
    perm_aura_invest: auraInvest,
    perm_reserve_invest: permReserveInvest,
    perm_evasion_invest: permEvasionInvest,
    perm_weapon_mass: weaponMassPerm,
    perm_regen_invest: Math.round(derived.totalManaRegenPerSec * 2 + derived.perm.vit * 0.25),
  });
}

export const EMPTY_SECONDARY_PASSIVES_V4: EvaluatedSecondaryPassiveBonusesV4 = Object.freeze({
  ...EMPTY_EVALUATED_RESONANCE_V44,
  activeResonanceId: null,
  transmutedFlatDamageScalar: 0,
  transmutedHeroActionScalar: 0,
  transmutedUnitIasBonusPct: 0,
  transmutedPackAssistBonus: 0,
  transmutedThornsBaseFlat: 0,
  transmutedPostPayShieldFlat: 0,
  transmutedProcChanceBonus: 0,
  transmutedCooldownRecovery: 0,
  unitLifeSurvivalBonus: 0,
  pressureMitigationBonus: 0,
  chargeRetainBonus: 0,
  limitedChainBonus: 0,
  fieldPeriodSpeedBonus: 0,
  transmutedAllElemPenPct: 0,
  transmutedDotMitBonus: 0,
  transmutedFourElemRes: 0,
  transmutedHolyFlatEach: 0,
  transmutedPoisonBleedMagPct: 0,
  stage3ConversionEdges: [],
});

function routeTransmutedScalarsV44(build: CharacterBuildSpecV4, out: Readonly<Record<string, number>>): { flatSum: number; heroActionSum: number } {
  let flatSum = 0;
  let heroActionSum = 0;
  const isSummonHost = build.primaryMasteryId === '2A' || build.primaryMasteryId === '8C';
  for (const [k, v] of Object.entries(out)) {
    if (k === 'flat_holy_elem') {
      flatSum += v;
      continue;
    }
    if (!k.startsWith('flat_') && !k.endsWith('_quality') && k !== 'thorns_base') continue;
    flatSum += v;
    if (k === 'thorns_base' || k === 'post_pay_shield_quality') continue;
    if (k === 'unit_ias_quality') {
      if (!isSummonHost && build.secondary.kind === 'class_expertise') heroActionSum += v;
      continue;
    }
    heroActionSum += k === 'pack_assist_quality' ? (isSummonHost ? v * 0.35 : v * 0.75) : v;
  }
  return { flatSum, heroActionSum };
}

export function evaluateSecondaryResonanceAndTransmuteV4(
  build: CharacterBuildSpecV4,
  commandPerm = 0,
  armorPerm = 360,
  permSpeeds?: Readonly<PermTransmuteContextV43>,
): EvaluatedSecondaryPassiveBonusesV4 {
  const pools = evaluateSkillPoolsV4(build);
  if (!pools.secondaryIdentityUnlocked) return EMPTY_SECONDARY_PASSIVES_V4;

  const hR = pools.effectiveSecondaryColumns.r;
  const hT = pools.effectiveSecondaryColumns.t;
  if (hR <= 0 && hT <= 0) return EMPTY_SECONDARY_PASSIVES_V4;

  const secContainer = build.secondary.kind === 'dual_class'
    ? V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === build.secondary.secondaryMasteryId)
    : V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === build.primaryClassId);

  const rScale = resonanceContinuousScaleV4(hR);
  const chosenRes = hR > 0 && build.secondary.resonanceChoiceId
    ? secContainer?.resonanceChoices.find((c) => c.choiceId === build.secondary.resonanceChoiceId)
    : undefined;
  const resProf = evaluateDifferentiatedResonanceV44(chosenRes?.choiceId, hR, rScale);
  if (hT <= 0) {
    return {
      ...EMPTY_SECONDARY_PASSIVES_V4,
      ...resProf,
      activeResonanceId: chosenRes?.choiceId ?? null,
      transmutedProcChanceBonus: resProf.resonanceProcChancePct,
      unitLifeSurvivalBonus: resProf.resonanceUnitLifeBonusPct,
      pressureMitigationBonus: Math.min(0.22, resProf.resonancePhysDrBonus),
      chargeRetainBonus: Math.min(0.20, resProf.resonanceChargeRetainBonus),
      limitedChainBonus: Math.min(2, resProf.resonanceChainBonus),
      fieldPeriodSpeedBonus: Math.min(0.25, resProf.resonanceFieldPeriodBonus),
    };
  }

  const permMap = buildPermStatSnapshotV43(build, commandPerm, armorPerm, permSpeeds);
  const chMap = new Map((secContainer?.transmutationChannels ?? []).map((c) => [c.channelId, c]));
  const attrReqs = [];
  const stage3ConversionEdges: ConversionEdgeSpecV4[] = [];
  let remainingBudgetT = hT;

  for (const alloc of build.secondary.transmutationChannels.slice(0, pools.dualTransmuteUnlocked ? 2 : 1)) {
    const pts = Math.max(0, Math.min(remainingBudgetT, Math.floor(alloc.points)));
    if (pts <= 0) continue;
    remainingBudgetT -= pts;
    const ch = chMap.get(alloc.channelId);
    if (!ch) continue;
    if (ch.kind === 'attribute_transmute') {
      attrReqs.push({ channel: ch, allocatedPoints: pts });
    } else if (ch.kind === 'stage3_conversion') {
      stage3ConversionEdges.push(...expandStage3ChannelEdgesV43(ch, pts));
    }
  }

  const dag = evaluateSingleHopTransmutationsV4(attrReqs, permMap);
  const out = dag.continuousOutputs;
  const { flatSum, heroActionSum } = routeTransmutedScalarsV44(build, out);
  const hexPenY = out.hex_pen_quality ?? 0;
  const dotPresY = out.dot_pressure_mitigation ?? 0;
  const holyFlatY = out.flat_holy_elem ?? 0;
  const fadeMitY = out.fade_dot_and_phys_mit ?? 0;
  const dualQualY = out.dual_ailment_quality ?? 0;

  return {
    ...resProf,
    activeResonanceId: chosenRes?.choiceId ?? null,
    transmutedFlatDamageScalar: flatSum,
    transmutedHeroActionScalar: heroActionSum,
    transmutedUnitIasBonusPct: (out.unit_ias_quality ?? 0) * 0.45,
    transmutedPackAssistBonus: Math.min(0.40, ((out.pack_assist_quality ?? 0) + (out.unit_ias_quality ?? 0) * 0.35) / 250),
    transmutedThornsBaseFlat: out.thorns_base ?? 0,
    transmutedPostPayShieldFlat: out.post_pay_shield_quality ?? 0,
    transmutedProcChanceBonus: (out.proc_chance_elem ?? 0) + (out.proc_chance_construct ?? 0) + resProf.resonanceProcChancePct,
    transmutedCooldownRecovery: Math.min(0.20, (out.cd_recovery ?? 0) / 100),
    unitLifeSurvivalBonus: (out.unit_life_survive ?? 0) + resProf.resonanceUnitLifeBonusPct,
    pressureMitigationBonus: Math.min(0.22, (out.pressure_mitigation ?? 0) / 100) + (fadeMitY * 0.5) / 100 + resProf.resonancePhysDrBonus,
    chargeRetainBonus: Math.min(0.20, (out.charge_retain_rate ?? 0) / 100 + resProf.resonanceChargeRetainBonus),
    limitedChainBonus: Math.min(2, (dag.discreteOutputs.limited_chain_bonus ?? 0) + resProf.resonanceChainBonus),
    fieldPeriodSpeedBonus: Math.min(0.25, (out.field_period_speed ?? 0) / 100 + resProf.resonanceFieldPeriodBonus),
    transmutedAllElemPenPct: hexPenY > 0 ? Math.min(12, Math.round((hexPenY * resProf.resonanceHexPenMult) / 10)) : 0,
    transmutedDotMitBonus: Math.min(0.22, dotPresY / 100) + fadeMitY / 100,
    transmutedFourElemRes: dotPresY > 0 ? Math.min(16, Math.round(0.8 * dotPresY)) : 0,
    transmutedHolyFlatEach: holyFlatY > 0 ? holyFlatY * 0.5 : 0,
    transmutedPoisonBleedMagPct: dualQualY > 0 ? 0.2 * dualQualY : 0,
    stage3ConversionEdges,
  };
}
