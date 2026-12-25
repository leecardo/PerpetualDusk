/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · Read-Only Tri-State Build Compiler (illegal | incomplete | runnable)
 * Zero RNG draws, zero storage writes; supports solo-hero `Unit` fallback for `2C` & `5C` (`2C->8C`, `5C->2A`, `5C->8C`),
 * 9 `replacesSlot: 'T'` inheritance specs, and `perm_reserve_invest` / `perm_evasion_invest` DAG evaluation.
 */

import type {
  BuildReadinessV4,
  CharacterBuildSpecV4,
  ConversionEdgeSpecV4,
  MasteryDefinitionV4,
  PrimarySlotIdV4,
  SlotReplacementSpecV4,
  StaticRegistryBundleV4,
} from '../contracts/index.js';
import { expandStage3ChannelEdgesV43, validateBuildSpecV4 } from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import {
  getInheritedTSlotReplacementSpecV44,
  resolveActiveInheritedTSlotMetaV44,
} from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { buildPermStatSnapshotV43 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { deriveAttributesAndPoolsV4, deriveCommandModelV4, type FourAttributesV4 } from '../progression/attributesAndCommand.js';
import { computeSkillPointBudgetsV4 } from '../progression/pointSchedule.js';
import { evaluateSkillPoolsV4, skillLevelGrowthMultiplierV4, type SoftSkillBonusesV4 } from '../progression/skillPools.js';
import { resolveSlotReplacementsV4, type ResolvedSlotActionV4 } from '../progression/slotReplacement.js';
import { resolveThreeStageConversionV4, type ThreeStageConversionLedgerV4 } from './conversionStages.js';
import { resolvePrimaryEnchantmentsV4, type PrimaryEnchantmentRequestV4 } from './enchantmentSlots.js';
import {
  checkActionBaseLoadoutReadyV4,
  validateLoadoutOccupancyV4,
  type EquipmentLoadoutV4,
} from './equipmentEligibility.js';
import { evaluateSingleHopTransmutationsV4, type TransmutationEvaluationResultV4 } from './transmutationDag.js';

export interface BuildCompilerDiagnosticV4 {
  readonly severity: 'illegal' | 'incomplete' | 'warning';
  readonly slotOrField: string;
  readonly code: string;
  readonly remediation: string;
  readonly normalAcquisitionNodeIds?: readonly string[];
}

export interface CompiledBuildPlanV4 {
  readonly readiness: BuildReadinessV4;
  readonly canSaveInTown: boolean;
  readonly canStartExpedition: boolean;
  readonly diagnostics: readonly BuildCompilerDiagnosticV4[];
  readonly resolvedSlots: Readonly<Record<PrimarySlotIdV4, ResolvedSlotActionV4>> | null;
  readonly conversionPreviewBySlot: Readonly<Record<PrimarySlotIdV4, ThreeStageConversionLedgerV4>> | null;
  readonly conversionEdges: readonly ConversionEdgeSpecV4[];
  readonly transmutationSummary: TransmutationEvaluationResultV4;
  readonly summonCap: number;
  readonly nextPointMarginalGainP: number;
}

export interface CompileBuildInputV4 {
  readonly build: CharacterBuildSpecV4;
  readonly loadout?: EquipmentLoadoutV4;
  readonly permGear?: Partial<FourAttributesV4>;
  readonly liveArmor?: number;
  readonly fcr?: number;
  readonly ias?: number;
  readonly deploySpeed?: number;
  readonly permGearManaReservationEfficiency?: number;
  readonly permGearDodgeChance?: number;
  readonly permGearWeaponParryChance?: number;
  readonly softSkills?: SoftSkillBonusesV4;
  readonly requestedReplacements?: readonly SlotReplacementSpecV4[];
  readonly requestedEnchantments?: readonly PrimaryEnchantmentRequestV4[];
  readonly stage1And2Conversions?: readonly ConversionEdgeSpecV4[];
  readonly commandPerm?: number;
  readonly hasCompanionOrMercenaryConfigured?: boolean;
  readonly registry?: StaticRegistryBundleV4;
}

function collectMergedSlotReplacementsV44(
  pm: MasteryDefinitionV4 | undefined,
  build: CharacterBuildSpecV4,
  explicit: readonly SlotReplacementSpecV4[] | undefined,
): SlotReplacementSpecV4[] {
  const merged: SlotReplacementSpecV4[] = [];
  const seen = new Set<string>();
  const pushUnique = (spec: SlotReplacementSpecV4 | undefined) => {
    if (!spec || seen.has(spec.replacementId)) return;
    seen.add(spec.replacementId);
    merged.push(spec);
  };
  for (const r of explicit ?? []) pushUnique(r);
  const activeIds = build.activeSlotReplacements ?? [];
  for (const opt of pm?.optionalSlotReplacements ?? []) {
    if (activeIds.includes(opt.replacementId)) pushUnique(opt);
  }
  pushUnique(getInheritedTSlotReplacementSpecV44(resolveActiveInheritedTSlotMetaV44(build)?.choiceId));
  return merged;
}

function collectBudgetAndSchemaDiagnostics(
  build: CharacterBuildSpecV4,
  registry: StaticRegistryBundleV4,
  diagnostics: BuildCompilerDiagnosticV4[],
): void {
  for (const issue of validateBuildSpecV4(build, registry)) {
    diagnostics.push({
      severity: 'illegal',
      slotOrField: issue.fieldPath,
      code: issue.code,
      remediation: issue.message,
    });
  }
  const budget = computeSkillPointBudgetsV4(build.level, build.normalMilestonesCleared);
  const priUsed = build.primaryPoints.P + build.primaryPoints.Q + build.primaryPoints.T + build.primaryPoints.U;
  const secUsed = build.secondaryPoints.r + build.secondaryPoints.t + build.secondaryPoints.inh + build.secondaryPoints.k;
  const attrUsed = build.allocatedAttributes.str + build.allocatedAttributes.dex + build.allocatedAttributes.vit + build.allocatedAttributes.ene;

  if (priUsed > budget.maxPrimaryPoints) {
    diagnostics.push({
      severity: 'illegal',
      slotOrField: 'primaryPoints',
      code: 'PRIMARY_EXCEEDS_CURRENT_LEVEL_BUDGET',
      remediation: `当前等级/里程碑可用主专精点上限为 ${budget.maxPrimaryPoints}（已分配 ${priUsed}）`,
    });
  }
  if (secUsed > budget.maxSecondaryPoints) {
    diagnostics.push({
      severity: 'illegal',
      slotOrField: 'secondaryPoints',
      code: 'SECONDARY_EXCEEDS_CURRENT_LEVEL_BUDGET',
      remediation: `当前等级/里程碑可用副系点上限为 ${budget.maxSecondaryPoints}（已分配 ${secUsed}）`,
    });
  }
  if (attrUsed > budget.freeAttributePoints) {
    diagnostics.push({
      severity: 'illegal',
      slotOrField: 'allocatedAttributes',
      code: 'ATTR_EXCEEDS_LEVEL_BUDGET',
      remediation: `当前等级可用自由属性点为 ${budget.freeAttributePoints}（已分配 ${attrUsed}）`,
    });
  }
}

function collectSecondaryTransmuteAndInh(
  input: CompileBuildInputV4,
  registry: StaticRegistryBundleV4,
  permStatsRecord: Readonly<Record<string, number>>,
  diagnostics: BuildCompilerDiagnosticV4[],
): {
  readonly transmutationSummary: TransmutationEvaluationResultV4;
  readonly stage3Edges: readonly ConversionEdgeSpecV4[];
} {
  const { build } = input;
  const secDef = build.secondary.kind === 'dual_class'
    ? registry.secondaryMasteries.find((m) => m.masteryId === build.secondary.secondaryMasteryId)
    : build.secondary.kind === 'class_expertise'
    ? registry.classExpertises.find((e) => e.classId === build.primaryClassId)
    : undefined;

  const channelMap = new Map((secDef?.transmutationChannels ?? []).map((c) => [c.channelId, c]));
  const activeReqs = [];
  const stage3Edges: ConversionEdgeSpecV4[] = [];
  let sumChannelPts = 0;

  for (const alloc of build.secondary.transmutationChannels) {
    sumChannelPts += alloc.points;
    const ch = channelMap.get(alloc.channelId);
    if (!ch) {
      diagnostics.push({
        severity: 'illegal',
        slotOrField: 'secondary.transmutationChannels',
        code: 'UNKNOWN_TRANSMUTE_CHANNEL',
        remediation: `未找到副系转译通道 ${alloc.channelId}`,
      });
      continue;
    }
    if (ch.kind === 'attribute_transmute' && alloc.points > 0) {
      activeReqs.push({ channel: ch, allocatedPoints: alloc.points });
    } else if (ch.kind === 'stage3_conversion' && alloc.points > 0) {
      stage3Edges.push(...expandStage3ChannelEdgesV43(ch, alloc.points));
    }
  }

  if (sumChannelPts > build.secondaryPoints.t) {
    diagnostics.push({
      severity: 'illegal',
      slotOrField: 'secondary.transmutationChannels',
      code: 'TRANSMUTE_CHANNEL_SUM_EXCEEDS_T',
      remediation: `转译通道点数之和（${sumChannelPts}）超出转译栏已投硬点 t（${build.secondaryPoints.t}）`,
    });
  }

  if (secDef && build.secondary.inheritanceChoiceId && build.secondaryPoints.inh > 0) {
    const inh = secDef.inheritanceChoices.find((c) => c.choiceId === build.secondary.inheritanceChoiceId);
    if (inh?.requiresCompanionOrMercenary && !input.hasCompanionOrMercenaryConfigured) {
      diagnostics.push({
        severity: 'incomplete',
        slotOrField: 'secondary.inheritanceChoiceId',
        code: 'MISSING_COMPANION_OR_MERCENARY',
        remediation: `传承 [${inh.label}] 需要至少一名合法在场伙伴或已招募佣兵协同`,
        normalAcquisitionNodeIds: ['N-ACQ-MERCENARY', 'N-ACQ-BEAST-PACK'],
      });
    }
  }
  if (!input.hasCompanionOrMercenaryConfigured && build.secondaryPoints.k >= 5 &&
      build.primaryMasteryId !== '2A' && build.primaryMasteryId !== '2C' &&
      build.primaryMasteryId !== '5C' && build.primaryMasteryId !== '8C' &&
      !(build.secondaryPoints.inh > 0 && build.secondary.inheritanceChoiceId === '2a_inh_undead')) {
    const isUnitKs = build.secondary.kind === 'dual_class'
      ? V4_STATIC_REGISTRY_BUNDLE.dualPairs
          .find((p) => p.primaryClassId === build.primaryClassId && p.secondaryClassId === build.secondary.secondaryClassId)
          ?.variants.find((v) => v.secondaryMasteryId === build.secondary.secondaryMasteryId)?.template === 'Unit'
      : V4_STATIC_REGISTRY_BUNDLE.classExpertises
          .find((e) => e.classId === build.primaryClassId)?.keystoneAdaptations[build.primaryMasteryId]?.template === 'Unit';
    if (isUnitKs && !diagnostics.some((d) => d.code === 'MISSING_COMPANION_OR_MERCENARY')) {
      diagnostics.push({
        severity: 'incomplete',
        slotOrField: 'secondaryPoints.k',
        code: 'MISSING_COMPANION_OR_MERCENARY',
        remediation: '伙伴协同契印（Unit 模板）需要至少一名在场召唤物或已招募佣兵协同',
        normalAcquisitionNodeIds: ['N-ACQ-MERCENARY', 'N-ACQ-BEAST-PACK'],
      });
    }
  }

  const transmutationSummary = evaluateSingleHopTransmutationsV4(activeReqs, permStatsRecord);
  if (!transmutationSummary.ok) {
    for (const err of transmutationSummary.cycleOrMultiHopErrors) {
      diagnostics.push({ severity: 'illegal', slotOrField: 'secondary.transmutationChannels', code: 'ILLEGAL_TRANSMUTE_DAG', remediation: err });
    }
  }
  return { transmutationSummary, stage3Edges };
}

function buildSlotConversionPreviews(
  resolvedSlots: Readonly<Record<PrimarySlotIdV4, ResolvedSlotActionV4>> | undefined,
  unlocked: Readonly<Record<PrimarySlotIdV4, boolean>>,
  loadout: EquipmentLoadoutV4,
  allEdges: readonly ConversionEdgeSpecV4[],
  diagnostics: BuildCompilerDiagnosticV4[],
): Readonly<Record<PrimarySlotIdV4, ThreeStageConversionLedgerV4>> | null {
  if (!resolvedSlots) return null;
  const out = {} as Record<PrimarySlotIdV4, ThreeStageConversionLedgerV4>;
  for (const s of ['P', 'Q', 'T', 'U'] as const) {
    const comp = resolvedSlots[s].skill.components[0];
    if (unlocked[s]) {
      for (const component of resolvedSlots[s].skill.components) {
        const baseIssue = checkActionBaseLoadoutReadyV4(component.baseKind, component.tags, loadout);
        if (baseIssue) diagnostics.push({ severity: baseIssue.severity, slotOrField: s, code: baseIssue.code, remediation: baseIssue.remediation });
      }
    }
    const previewVec: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    const elemIdx = { phys: 0, fire: 1, cold: 2, light: 3, poison: 4, magic: 5 }[comp.nativeElement];
    previewVec[elemIdx] = 100;
    const ledger = resolveThreeStageConversionV4(previewVec, allEdges);
    out[s] = ledger;
    if (
      ledger.wastedByStage.stage1.some((w) => w > 0) ||
      ledger.wastedByStage.stage2.some((w) => w > 0) ||
      ledger.wastedByStage.stage3.some((w) => w > 0)
    ) {
      diagnostics.push({
        severity: 'warning',
        slotOrField: `conversion.${s}`,
        code: 'CONVERSION_RATIO_OVER_100_SCALED',
        remediation: `槽位 ${s} 同源转伤总和超过 100%，已按阶段比例截断并存在溢出浪费额度`,
      });
    }
  }
  return out;
}

function deriveBuildPermGear(loadout: EquipmentLoadoutV4, explicitPermGear?: Partial<FourAttributesV4>): FourAttributesV4 {
  if (explicitPermGear) {
    return {
      str: Math.max(0, explicitPermGear.str ?? 0),
      dex: Math.max(0, explicitPermGear.dex ?? 0),
      vit: Math.max(0, explicitPermGear.vit ?? 0),
      ene: Math.max(0, explicitPermGear.ene ?? 0),
    };
  }
  return {
    str: (loadout.mainHand?.permAttrBonuses?.str ?? 0) + (loadout.offHand?.permAttrBonuses?.str ?? 0),
    dex: (loadout.mainHand?.permAttrBonuses?.dex ?? 0) + (loadout.offHand?.permAttrBonuses?.dex ?? 0),
    vit: (loadout.mainHand?.permAttrBonuses?.vit ?? 0) + (loadout.offHand?.permAttrBonuses?.vit ?? 0),
    ene: (loadout.mainHand?.permAttrBonuses?.ene ?? 0) + (loadout.offHand?.permAttrBonuses?.ene ?? 0),
  };
}

export function compileBuildV4(input: CompileBuildInputV4): CompiledBuildPlanV4 {
  const registry = input.registry ?? V4_STATIC_REGISTRY_BUNDLE;
  const diagnostics: BuildCompilerDiagnosticV4[] = [];
  const { build } = input;
  const rawLoadout: EquipmentLoadoutV4 = input.loadout ?? {
    allowShapeshiftClawBody: build.primaryMasteryId === '8B',
    allowDualCrossbows: build.primaryMasteryId === '7A',
    allowUnarmedMainWithShield: build.primaryMasteryId === '5B',
  };
  const loadout = rawLoadout.primaryClassId ? rawLoadout : { ...rawLoadout, primaryClassId: build.primaryClassId };

  collectBudgetAndSchemaDiagnostics(build, registry, diagnostics);
  const permGear = deriveBuildPermGear(loadout, input.permGear);
  const derivedAttrs = deriveAttributesAndPoolsV4({ level: build.level, allocated: build.allocatedAttributes, permGear });

  for (const eqIssue of validateLoadoutOccupancyV4(loadout, build.level, derivedAttrs.perm)) {
    diagnostics.push({ severity: eqIssue.severity, slotOrField: eqIssue.slot, code: eqIssue.code, remediation: eqIssue.remediation });
  }
  const hasDualWield = Boolean(loadout.mainHand?.slotKind === 'weapon' && loadout.offHand?.slotKind === 'weapon');
  for (const c of resolvePrimaryEnchantmentsV4(input.requestedEnchantments ?? [], hasDualWield).conflicts) {
    diagnostics.push({ severity: 'illegal', slotOrField: `enchantment.${c.hand}`, code: 'PRIMARY_ENCHANT_CONFLICT', remediation: c.remediation });
  }

  const pm = registry.primaryMasteries.find((m) => m.masteryId === build.primaryMasteryId);
  const slotRes = pm ? resolveSlotReplacementsV4(pm, collectMergedSlotReplacementsV44(pm, build, input.requestedReplacements), build) : null;
  if (slotRes && !slotRes.ok) {
    for (const c of slotRes.conflicts) {
      diagnostics.push({ severity: 'illegal', slotOrField: `slots.${c.slot}`, code: 'SLOT_REPLACEMENT_CONFLICT', remediation: c.remediationHint });
    }
  }

  const commandModel = deriveCommandModelV4({ commandPerm: input.commandPerm ?? 0 });
  const permArmor = Math.max(input.liveArmor ?? 0, 360 + Math.max(0, build.level - 1) * 14);
  const permRecord = buildPermStatSnapshotV43(build, commandModel.commandPerm, permArmor, {
    permGear,
    fcr: input.fcr,
    ias: input.ias,
    deploySpeed: input.deploySpeed,
    weaponMass: loadout.mainHand?.basePhys,
    permGearManaReservationEfficiency: input.permGearManaReservationEfficiency,
    permGearDodgeChance: input.permGearDodgeChance,
    permGearWeaponParryChance: input.permGearWeaponParryChance,
  });
  const { transmutationSummary, stage3Edges } = collectSecondaryTransmuteAndInh(input, registry, permRecord, diagnostics);

  const pools = evaluateSkillPoolsV4(build, input.softSkills);
  if (build.secondaryPoints.k > 0 && !pools.keystoneActive) {
    diagnostics.push({
      severity: 'warning', slotOrField: 'secondaryPoints.k', code: 'KEYSTONE_INACTIVE_BELOW_GATE',
      remediation: '契印已投点但尚未满足激活总门槛（主硬点>=10 且 副硬点>=6 且 k>=1），当前为 0 生效',
    });
  }

  const allConvEdges = [...(input.stage1And2Conversions ?? []), ...stage3Edges];
  const conversionPreviewBySlot = buildSlotConversionPreviews(
    slotRes?.ok ? slotRes.resolvedSlots : undefined, pools.slotUnlocked, loadout, allConvEdges, diagnostics,
  );
  const readiness: BuildReadinessV4 = diagnostics.some((d) => d.severity === 'illegal')
    ? 'illegal'
    : diagnostics.some((d) => d.severity === 'incomplete') ? 'incomplete' : 'runnable';
  const curEffP = pools.effectiveSlotLevels.P;
  const nextPointMarginalGainP = build.primaryPoints.P < 25 && curEffP < 35
    ? skillLevelGrowthMultiplierV4(curEffP + 1) - skillLevelGrowthMultiplierV4(curEffP)
    : 0;

  return {
    readiness,
    canSaveInTown: readiness !== 'illegal',
    canStartExpedition: readiness === 'runnable',
    diagnostics,
    resolvedSlots: slotRes?.resolvedSlots ?? null,
    conversionPreviewBySlot,
    conversionEdges: allConvEdges,
    transmutationSummary,
    summonCap: commandModel.summonCap,
    nextPointMarginalGainP,
  };
}
