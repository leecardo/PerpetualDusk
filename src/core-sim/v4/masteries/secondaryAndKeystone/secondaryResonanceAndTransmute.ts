/**
 * PerpetualDusk V4.4 · Secondary Resonance (r: 0..15) & Single-Hop / Stage-3 Transmutation (t: 0..15)
 * Strictly reads manual hard points for r & t (zero soft-skill inflation) and binds all 78 resonances
 * to differentiated element/mechanism vectors (`resonanceProfiles78V44.ts`) with zero `r=0` free-riding.
 */

import {
  ZERO_VEC6,
  expandStage3ChannelEdgesV43,
  type CharacterBuildSpecV4,
  type ConversionEdgeSpecV4,
  type Vec6,
} from '../../contracts/index.js';
import { evaluateSingleHopTransmutationsV4 } from '../../compiler/transmutationDag.js';
import {
  deriveAttributesAndPoolsV4,
  deriveCommandModelV4,
  type FourAttributesV4,
} from '../../progression/attributesAndCommand.js';
import { evaluateSkillPoolsV4 } from '../../progression/skillPools.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../registry.js';
import { applyDualCasterPermStatFallbacksV43 } from './casterSecondaryEnhancementsV43.js';
import {
  EMPTY_RESONANCE_DETAIL_V44,
  evaluateResonanceProfileAtPointsV44,
  type EvaluatedResonanceDetailV44,
} from './resonanceProfiles78V44.js';

export interface EvaluatedSecondaryPassiveBonusesV4 {
  readonly selectedResonanceId: string | null;
  readonly activeResonanceId: string | null;
  readonly resonanceDetail: EvaluatedResonanceDetailV44;
  readonly resonanceElemInc: Vec6;
  readonly resonanceElemPen: Vec6;
  readonly resonanceCooldownRecovery: number;
  readonly resonanceIncDamage: number;
  readonly resonanceManaRegenFlat: number;
  readonly resonanceLifeRegenFlat: number;
  readonly resonanceShieldBonus: number;
  readonly resonanceUnitDamageMult: number;
  readonly transmutedFlatDamageScalar: number;
  readonly transmutedProcChanceBonus: number;
  readonly transmutedCooldownRecovery: number;
  readonly unitLifeSurvivalBonus: number;
  readonly pressureMitigationBonus: number;
  readonly chargeRetainBonus: number;
  readonly limitedChainBonus: number;
  readonly fieldPeriodSpeedBonus: number;
  readonly stage3ConversionEdges: readonly ConversionEdgeSpecV4[];
}

export interface PermTransmuteContextV43 {
  readonly fcr?: number;
  readonly ias?: number;
  readonly deploySpeed?: number;
  readonly weaponMass?: number;
  readonly permGear?: Partial<FourAttributesV4>;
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
  const weaponMassPerm = Math.max(20, permSpeeds?.weaponMass ?? (45 + build.level * 1.8));
  return applyDualCasterPermStatFallbacksV43(build, {
    perm_str: derived.perm.str,
    perm_dex: derived.perm.dex,
    perm_vit: derived.perm.vit,
    perm_ene: derived.perm.ene,
    perm_max_life: derived.nakedPermLife,
    perm_max_mana: derived.baseMana,
    perm_armor: Math.max(0, armorPerm),
    perm_command: calibratedCommandInput,
    perm_fcr: fcrPerm,
    perm_ias: iasPerm,
    perm_deploy_speed: deployDualSource,
    perm_pierce_count: Math.min(6, Math.max(1, Math.floor(build.primaryPoints.P / 5))),
    perm_aura_invest: build.primaryPoints.U * 5,
    perm_weapon_mass: weaponMassPerm,
    perm_regen_invest: Math.round(derived.totalManaRegenPerSec * 2 + derived.perm.vit * 0.25),
  });
}

const EMPTY_SECONDARY_PASSIVES_V4: EvaluatedSecondaryPassiveBonusesV4 = Object.freeze({
  selectedResonanceId: null,
  activeResonanceId: null,
  resonanceDetail: EMPTY_RESONANCE_DETAIL_V44,
  resonanceElemInc: ZERO_VEC6,
  resonanceElemPen: ZERO_VEC6,
  resonanceCooldownRecovery: 0,
  resonanceIncDamage: 0,
  resonanceManaRegenFlat: 0,
  resonanceLifeRegenFlat: 0,
  resonanceShieldBonus: 0,
  resonanceUnitDamageMult: 1,
  transmutedFlatDamageScalar: 0,
  transmutedProcChanceBonus: 0,
  transmutedCooldownRecovery: 0,
  unitLifeSurvivalBonus: 0,
  pressureMitigationBonus: 0,
  chargeRetainBonus: 0,
  limitedChainBonus: 0,
  fieldPeriodSpeedBonus: 0,
  stage3ConversionEdges: [],
});

export function evaluateSecondaryResonanceAndTransmuteV4(
  build: CharacterBuildSpecV4,
  commandPerm = 0,
  armorPerm = 360,
  permSpeeds?: Readonly<PermTransmuteContextV43>,
): EvaluatedSecondaryPassiveBonusesV4 {
  const pools = evaluateSkillPoolsV4(build);
  if (!pools.secondaryIdentityUnlocked) return EMPTY_SECONDARY_PASSIVES_V4;

  const secContainer = build.secondary.kind === 'dual_class'
    ? V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === build.secondary.secondaryMasteryId)
    : V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === build.primaryClassId);

  const hR = pools.effectiveSecondaryColumns.r;
  const explicitChoice = secContainer?.resonanceChoices.find((c) => c.choiceId === build.secondary.resonanceChoiceId);
  const effectiveChoice = explicitChoice ?? (!build.secondary.resonanceChoiceId && hR > 0 ? secContainer?.resonanceChoices[0] : undefined);
  const resDetail = evaluateResonanceProfileAtPointsV44(effectiveChoice?.choiceId, hR);

  const permMap = buildPermStatSnapshotV43(build, commandPerm, armorPerm, permSpeeds);
  const chMap = new Map((secContainer?.transmutationChannels ?? []).map((c) => [c.channelId, c]));
  const attrReqs = [];
  const stage3ConversionEdges: ConversionEdgeSpecV4[] = [];
  let remainingBudgetT = pools.effectiveSecondaryColumns.t;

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
  let flatSum = 0;
  for (const [k, v] of Object.entries(out)) {
    if (k.startsWith('flat_') || k.endsWith('_quality') || k === 'thorns_base') {
      flatSum += v;
    }
  }

  return {
    selectedResonanceId: explicitChoice?.choiceId ?? null,
    activeResonanceId: resDetail.activeChoiceId,
    resonanceDetail: resDetail,
    resonanceElemInc: resDetail.elemInc,
    resonanceElemPen: resDetail.elemPen,
    resonanceCooldownRecovery: resDetail.cooldownRecovery,
    resonanceIncDamage: resDetail.headlineEffectiveScale,
    resonanceManaRegenFlat: resDetail.manaRegenFlat,
    resonanceLifeRegenFlat: resDetail.lifeRegenFlat,
    resonanceShieldBonus: resDetail.shieldBonusFlat,
    resonanceUnitDamageMult: resDetail.unitDamageMult,
    transmutedFlatDamageScalar: flatSum,
    transmutedProcChanceBonus: (out.proc_chance_elem ?? 0) + (out.proc_chance_construct ?? 0),
    transmutedCooldownRecovery: Math.min(0.20, (out.cd_recovery ?? 0) / 100),
    unitLifeSurvivalBonus: out.unit_life_survive ?? 0,
    pressureMitigationBonus: Math.min(0.18, (out.pressure_mitigation ?? 0) / 100),
    chargeRetainBonus: Math.min(0.15, (out.charge_retain_rate ?? 0) / 100),
    limitedChainBonus: Math.min(2, dag.discreteOutputs.limited_chain_bonus ?? 0),
    fieldPeriodSpeedBonus: Math.min(0.25, (out.field_period_speed ?? 0) / 100),
    stage3ConversionEdges,
  };
}
