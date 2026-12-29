/**
 * PerpetualDusk V4.4 / V4.6 · Pure Zero-DOM UI Build Preview, 3-Stage Conversion Ledger,
 * 4-Counter Trigger Telemetry, +1 Point Marginal Gain (All 21 Masteries `P/Q/T/U`) & Grail/Codex Jump Model
 */

import type {
  BaseKindV4,
  BuildReadinessV4,
  CharacterBuildSpecV4,
  ElementV4,
  PrimarySlotIdV4,
  TriggerTelemetryCountersV4,
} from '../contracts/index.js';
import { V4_ELEMENTS, V4_POINT_BUDGET } from '../contracts/index.js';
import { compileBuildV4, type BuildCompilerDiagnosticV4, type CompileBuildInputV4 } from '../compiler/buildCompiler.js';
import { queryCodexBidirectionalV4, queryGrailCompletionV4, type GrailDomainLedgerV4 } from '../economy/grailAndCodex.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { resolveActiveInheritedTSlotMetaV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import {
  compute1BPhasePenetrationPctV44,
  compute2ABoneRecastHealV44,
  compute2BBlightCatalystBonusV44,
  compute5CVowHealRatioV46,
  compute3AThermalTrimBaseV44,
  compute3BPullRadiusV44,
  compute4AParryChanceV44,
  compute4AParryOverflowCounterBonusV44,
  compute5ASanctumPulseRatioV44,
  compute5BLeftArmorBonusPctV44,
  compute6AMinePenetrationPctV44,
  compute6ASentryVolleyBonusV44,
  compute6BDodgeBonusV44,
  compute7APreyMarkResDebuffPctV44,
  compute7BTetherRetentionBonusV44,
  compute8AStormPulseBonusV44,
  compute8CHealInjuredRatioV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { computeSkillPointBudgetsV4 } from '../progression/pointSchedule.js';
import {
  computeHunterMarkFocusMultV44,
  computeReplacedTacticalSlotModifiersV44,
  evaluateSkillPoolsV4,
  resolveSlotCrossSynergyMultV44,
  skillLevelGrowthMultiplierV4,
  type SoftSkillBonusesV4,
} from '../progression/skillPools.js';

export interface ReadinessBadgeViewV4 {
  readonly status: BuildReadinessV4;
  readonly tone: 'crimson' | 'amber' | 'emerald';
  readonly labelZh: string;
  readonly canSaveInTown: boolean;
  readonly canStartExpedition: boolean;
}

export interface ElementConversionRowViewV4 {
  readonly element: ElementV4;
  readonly b0: number;
  readonly r1: number;
  readonly r2: number;
  readonly r3: number;
  readonly convertedIn: number;
  readonly extraAdded: number;
  readonly finalBase: number;
  readonly wastedTotal: number;
}

export interface TriggerCounterRowViewV4 {
  readonly triggerId: string;
  readonly firedCount: number;
  readonly missedCooldownCount: number;
  readonly missedManaCount: number;
  readonly missedTargetCount: number;
  readonly totalAttempts: number;
  readonly lossRatePct: number;
}

export interface PlusOneMarginalRowViewV4 {
  readonly targetKey: string;
  readonly labelZh: string;
  readonly currentPoints: number;
  readonly canAllocateNext: boolean;
  readonly metricNameZh: string;
  readonly beforeValue: number;
  readonly afterValue: number;
  readonly deltaValue: number;
}

export interface TownRespecModalModelV4 {
  readonly allowedInCurrentZone: boolean;
  readonly currentRev: number;
  readonly refundedPrimaryPoints: number;
  readonly refundedSecondaryPoints: number;
  readonly refundedAttributePoints: number;
  readonly summaryZh: string;
}

export interface GrailCodexJumpTargetsV4 {
  readonly primaryMasteryId: string;
  readonly activeBaseKind: BaseKindV4;
  readonly grailDiscoveredCount: number;
  readonly grailTotalCount: number;
  readonly recommendedCatalogIds: readonly string[];
  readonly matchingBaseIds: readonly string[];
  readonly normalAcquisitionNodeIds: readonly string[];
}

export interface V4BuildPreviewPanelModel {
  readonly readinessBadge: ReadinessBadgeViewV4;
  readonly conflictRemediationHints: readonly BuildCompilerDiagnosticV4[];
  readonly activePreviewSlot: PrimarySlotIdV4;
  readonly conversionLedgerRows: readonly ElementConversionRowViewV4[];
  readonly triggerLossRows: readonly TriggerCounterRowViewV4[];
  readonly plusOneMarginalRows: readonly PlusOneMarginalRowViewV4[];
  readonly townRespecModal: TownRespecModalModelV4;
  readonly grailCodexLinks: GrailCodexJumpTargetsV4;
}

function mapReadinessBadge(readiness: BuildReadinessV4, canSave: boolean, canExp: boolean): ReadinessBadgeViewV4 {
  if (readiness === 'illegal') {
    return { status: 'illegal', tone: 'crimson', labelZh: '非法阻断 (Illegal)', canSaveInTown: canSave, canStartExpedition: canExp };
  }
  if (readiness === 'incomplete') {
    return { status: 'incomplete', tone: 'amber', labelZh: '待补齐底材/伙伴 (Incomplete)', canSaveInTown: canSave, canStartExpedition: canExp };
  }
  return { status: 'runnable', tone: 'emerald', labelZh: '可出征就绪 (Runnable)', canSaveInTown: canSave, canStartExpedition: canExp };
}

function buildConversionRowsForSlot(
  compiled: ReturnType<typeof compileBuildV4>,
  slot: PrimarySlotIdV4,
): readonly ElementConversionRowViewV4[] {
  const ledger = compiled.conversionPreviewBySlot?.[slot];
  if (!ledger) {
    return V4_ELEMENTS.map((element) => ({
      element, b0: 0, r1: 0, r2: 0, r3: 0, convertedIn: 0, extraAdded: 0, finalBase: 0, wastedTotal: 0,
    }));
  }
  return V4_ELEMENTS.map((element, idx) => ({
    element,
    b0: Number(ledger.b0[idx].toFixed(2)),
    r1: Number(ledger.r1[idx].toFixed(2)),
    r2: Number(ledger.r2[idx].toFixed(2)),
    r3: Number(ledger.r3[idx].toFixed(2)),
    convertedIn: Number(ledger.convertedIn[idx].toFixed(2)),
    extraAdded: Number(ledger.extraAdded[idx].toFixed(2)),
    finalBase: Number(ledger.bPrime[idx].toFixed(2)),
    wastedTotal: Number((
      ledger.wastedByStage.stage1[idx] +
      ledger.wastedByStage.stage2[idx] +
      ledger.wastedByStage.stage3[idx]
    ).toFixed(3)),
  }));
}

function buildTriggerLossRows(counters: readonly TriggerTelemetryCountersV4[]): readonly TriggerCounterRowViewV4[] {
  return counters.map((c) => {
    const misses = c.lossByCooldown + c.lossByBudget + c.lossByInsufficientCost + c.lossByReentrancyOrInvalidTarget;
    const total = c.actualExecuted + misses;
    const lossRatePct = total > 0 ? Number(((misses / total) * 100).toFixed(1)) : 0;
    return {
      triggerId: c.sourceId,
      firedCount: c.actualExecuted,
      missedCooldownCount: c.lossByCooldown + c.lossByBudget,
      missedManaCount: c.lossByInsufficientCost,
      missedTargetCount: c.lossByReentrancyOrInvalidTarget,
      totalAttempts: total,
      lossRatePct,
    };
  });
}

function computeSpecializedNativeTMarginalV44(
  build: CharacterBuildSpecV4,
  activeBranch: 'none' | 'L' | 'R',
  curEff: number,
  nextEff: number,
): { readonly metricNameZh: string; readonly beforeValue: number; readonly afterValue: number } | null {
  const mId = build.primaryMasteryId;
  const evalPair = (metricNameZh: string, fn: (lv: number) => number) => ({
    metricNameZh,
    beforeValue: curEff > 0 ? Number(fn(curEff).toFixed(4)) : 0,
    afterValue: nextEff > 0 ? Number(fn(nextEff).toFixed(4)) : 0,
  });
  if (mId === '1B') return evalPair('调相异色元素穿透(%)', compute1BPhasePenetrationPctV44);
  if (mId === '2A') return evalPair('白骨重铸治疗量', (lv) => compute2ABoneRecastHealV44(lv, build.level));
  if (mId === '2B') return evalPair('疫源催化增幅(%)', (lv) => compute2BBlightCatalystBonusV44(lv) * 100);
  if (mId === '2C') return evalPair('灾厄转嫁逆咒每秒毒底伤', (lv) => 26 + 2.4 * build.level + 3.4 * lv);
  if (mId === '3A') return evalPair('基础校温散热量', compute3AThermalTrimBaseV44);
  if (mId === '3B') return evalPair('引力聚拢半径(m)', compute3BPullRadiusV44);
  if (mId === '4A') {
    return curEff >= 16
      ? evalPair('超额招架反击直伤增幅(%)', (lv) => compute4AParryOverflowCounterBonusV44(lv) * 100)
      : evalPair('武器招架率(%)', (lv) => compute4AParryChanceV44(lv) * 100);
  }
  if (mId === '5A') return evalPair('圣环合一脉冲倍率(%)', (lv) => compute5ASanctumPulseRatioV44(lv, 1) * 100);
  if (mId === '5B') {
    return activeBranch === 'R'
      ? evalPair('荆棘盾反基础点伤', (lv) => 45 + 6 * lv)
      : evalPair('举盾姿态护甲加成(%)', (lv) => compute5BLeftArmorBonusPctV44(lv) * 100);
  }
  if (mId === '5C') return evalPair('净世誓言恢复最大生命(%)', (lv) => compute5CVowHealRatioV46(lv) * 100);
  if (mId === '6A') {
    return activeBranch === 'R'
      ? evalPair('诡雷引爆火穿(%)', compute6AMinePenetrationPctV44)
      : evalPair('重装哨卫齐射增幅(%)', (lv) => compute6ASentryVolleyBonusV44(lv) * 100);
  }
  if (mId === '6B') return evalPair('凝神步法闪避增益(%)', (lv) => compute6BDodgeBonusV44(lv) * 100);
  if (mId === '6C') return evalPair('心智迷雾震爆秘法底伤', (lv) => 32 + 3.0 * build.level + 4.2 * lv);
  if (mId === '7A') return evalPair('猎物印记降抗幅度(%)', (lv) => compute7APreyMarkResDebuffPctV44(lv, false));
  if (mId === '7B') return evalPair('引索分裂/回程保持率增幅(%)', (lv) => compute7BTetherRetentionBonusV44(lv) * 100);
  if (mId === '8A') return evalPair('风眼迁移脉冲增幅(%)', (lv) => compute8AStormPulseBonusV44(lv) * 100);
  if (mId === '8C') return evalPair('伤兽自然治疗比例(%)', (lv) => compute8CHealInjuredRatioV44(lv) * 100);
  return null;
}

function computePrimaryPlusOneRows(build: CharacterBuildSpecV4, softSkills?: SoftSkillBonusesV4): PlusOneMarginalRowViewV4[] {
  const budget = computeSkillPointBudgetsV4(build.level, build.normalMilestonesCleared);
  const priUsed = build.primaryPoints.P + build.primaryPoints.Q + build.primaryPoints.T + build.primaryPoints.U;
  const pools = evaluateSkillPoolsV4(build, softSkills);
  const hasInheritedT =
    Boolean(resolveActiveInheritedTSlotMetaV44(build)) &&
    !(build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A);
  const slotLabels: Readonly<Record<PrimarySlotIdV4, string>> = {
    P: '主槽 P (+1 投入点数)',
    Q: '主槽 Q (+1 投入点数)',
    T: '战术 T (+1 投入点数)',
    U: '终极 U (+1 投入点数)',
  };

  return (['P', 'Q', 'T', 'U'] as const).map((slot) => {
    const curPts = build.primaryPoints[slot];
    const curEff = pools.effectiveSlotLevels[slot];
    const canAlloc = priUsed < budget.maxPrimaryPoints && curPts < V4_POINT_BUDGET.slotCaps[slot];
    const nextPools = canAlloc
      ? evaluateSkillPoolsV4({ ...build, primaryPoints: { ...build.primaryPoints, [slot]: curPts + 1 } }, softSkills)
      : pools;
    const nextEff = nextPools.effectiveSlotLevels[slot];

    if (slot === 'T' && hasInheritedT) {
      const beforeMult = pools.slotUnlocked.T ? computeReplacedTacticalSlotModifiersV44(curPts).tacticalHardMult : 0;
      const afterMult = canAlloc ? computeReplacedTacticalSlotModifiersV44(curPts + 1).tacticalHardMult : beforeMult;
      return {
        targetKey: 'primary:T', labelZh: slotLabels.T, currentPoints: curPts, canAllocateNext: canAlloc,
        metricNameZh: '替换战术投入点数倍率',
        beforeValue: Number(beforeMult.toFixed(4)), afterValue: Number(afterMult.toFixed(4)),
        deltaValue: Number((afterMult - beforeMult).toFixed(4)),
      };
    }
    if (slot === 'P' && build.primaryMasteryId === '8C') {
      const beforeMark = curEff > 0 ? computeHunterMarkFocusMultV44(curEff) * resolveSlotCrossSynergyMultV44(build, 'Q') : 0;
      const afterBuild = canAlloc ? { ...build, primaryPoints: { ...build.primaryPoints, P: curPts + 1 } } : build;
      const afterMark = nextEff > 0 ? computeHunterMarkFocusMultV44(nextEff) * resolveSlotCrossSynergyMultV44(afterBuild, 'Q') : beforeMark;
      return {
        targetKey: 'primary:P', labelZh: slotLabels.P, currentPoints: curPts, canAllocateNext: canAlloc,
        metricNameZh: '猎手印记与主攻协同倍率',
        beforeValue: Number(beforeMark.toFixed(4)), afterValue: Number(afterMark.toFixed(4)),
        deltaValue: Number((afterMark - beforeMark).toFixed(4)),
      };
    }
    if (slot === 'T') {
      const specT = computeSpecializedNativeTMarginalV44(build, pools.activeBranch, curEff, nextEff);
      if (specT) {
        return {
          targetKey: 'primary:T', labelZh: slotLabels.T, currentPoints: curPts, canAllocateNext: canAlloc,
          metricNameZh: specT.metricNameZh,
          beforeValue: specT.beforeValue, afterValue: specT.afterValue,
          deltaValue: Number((specT.afterValue - specT.beforeValue).toFixed(4)),
        };
      }
    }
    const crossBefore = slot === 'P' || slot === 'Q' ? pools.pqCrossSynergyMult[slot] : 1;
    const beforeMult = curEff > 0 ? skillLevelGrowthMultiplierV4(curEff) * crossBefore : 0;
    const afterMult = canAlloc
      ? skillLevelGrowthMultiplierV4(Math.min(V4_POINT_BUDGET.maxEffectiveSkillLevel, nextEff)) * crossBefore
      : beforeMult;
    return {
      targetKey: `primary:${slot}`,
      labelZh: slotLabels[slot],
      currentPoints: curPts,
      canAllocateNext: canAlloc,
      metricNameZh: '技能等级成长倍率',
      beforeValue: Number(beforeMult.toFixed(4)),
      afterValue: Number(afterMult.toFixed(4)),
      deltaValue: Number((afterMult - beforeMult).toFixed(4)),
    };
  });
}

function measureResonanceHeadlinePctV44(build: CharacterBuildSpecV4): number {
  const p = evaluateSecondaryResonanceAndTransmuteV4(build);
  const maxElem = Math.max(...p.resonanceIncByElement, p.resonanceMeleeThrowInc);
  const maxMult = Math.max(
    p.resonanceFieldPulseMult - 1,
    p.resonanceAilmentMult - 1,
    p.resonanceDetonateMult - 1,
    p.resonanceCorpseBlastMult - 1,
    p.resonanceThornsMult - 1,
    p.resonanceUnitDamageMult - 1,
    p.resonanceHexPenMult - 1,
  );
  const defSum =
    p.resonanceMaxLifePct + p.resonanceArmorPct + p.resonanceBlockBonus +
    p.resonanceDodgeBonus + p.resonanceParryBonus + p.resonancePhysDrBonus +
    p.resonanceManaShieldBonus + p.resonanceDotMitBonus + p.resonanceAuraReserveBonus +
    p.resonanceFourElemRes / 100;
  return (p.resonanceIncDamage + Math.max(maxElem, maxMult, defSum)) * 100;
}

function computeSecondaryPlusOneRows(build: CharacterBuildSpecV4, softSkills?: SoftSkillBonusesV4): PlusOneMarginalRowViewV4[] {
  const budget = computeSkillPointBudgetsV4(build.level, build.normalMilestonesCleared);
  const secUsed = build.secondaryPoints.r + build.secondaryPoints.t + build.secondaryPoints.inh + build.secondaryPoints.k;
  const canSec = secUsed < budget.maxSecondaryPoints && build.secondary.kind !== 'none';
  const sp = build.secondaryPoints;
  const pools = evaluateSkillPoolsV4(build, softSkills);

  const rBefore = sp.r > 0 ? measureResonanceHeadlinePctV44(build) : 0;
  const rAfter = canSec && sp.r < 15
    ? measureResonanceHeadlinePctV44({ ...build, secondaryPoints: { ...sp, r: sp.r + 1 } })
    : rBefore;
  const tBefore = (Math.min(15, sp.t) / 15) * 60;
  const tAfter = canSec && sp.t < 15 ? (Math.min(15, sp.t + 1) / 15) * 60 : tBefore;
  const curEffInh = sp.inh > 0 ? pools.effectiveInheritanceLevel : 0;
  const nextPools = canSec && sp.inh < 15
    ? evaluateSkillPoolsV4({ ...build, secondaryPoints: { ...sp, inh: sp.inh + 1 } }, softSkills)
    : pools;
  const inhBefore = curEffInh > 0 ? skillLevelGrowthMultiplierV4(curEffInh) : 0;
  const inhAfter = canSec && sp.inh < 15 ? skillLevelGrowthMultiplierV4(nextPools.effectiveInheritanceLevel) : inhBefore;
  const kBefore = pools.effectiveSecondaryColumns.k * 6.0;
  const kAfter = canSec && sp.k < 10 ? (pools.effectiveSecondaryColumns.k + 1) * 6.0 : kBefore;

  return [
    {
      targetKey: 'secondary:r', labelZh: '副系共鸣 r (+1 投入点数)', currentPoints: sp.r,
      canAllocateNext: canSec && sp.r < 15, metricNameZh: '共鸣核心增益(%)',
      beforeValue: Number(rBefore.toFixed(2)), afterValue: Number(rAfter.toFixed(2)), deltaValue: Number((rAfter - rBefore).toFixed(2)),
    },
    {
      targetKey: 'secondary:t', labelZh: '副系转译 t (+1 投入点数)', currentPoints: sp.t,
      canAllocateNext: canSec && sp.t < 15, metricNameZh: '三阶转伤/转译比例(%)',
      beforeValue: Number(tBefore.toFixed(2)), afterValue: Number(tAfter.toFixed(2)), deltaValue: Number((tAfter - tBefore).toFixed(2)),
    },
    {
      targetKey: 'secondary:inh', labelZh: '副系传承 inh (+1 投入点数)', currentPoints: sp.inh,
      canAllocateNext: canSec && sp.inh < 15, metricNameZh: '传承技能成长倍率',
      beforeValue: Number(inhBefore.toFixed(4)), afterValue: Number(inhAfter.toFixed(4)), deltaValue: Number((inhAfter - inhBefore).toFixed(4)),
    },
    {
      targetKey: 'secondary:k', labelZh: '有向契印 k (+1 投入点数)', currentPoints: sp.k,
      canAllocateNext: canSec && sp.k < 10, metricNameZh: '契印脉冲效能指数',
      beforeValue: Number(kBefore.toFixed(2)), afterValue: Number(kAfter.toFixed(2)), deltaValue: Number((kAfter - kBefore).toFixed(2)),
    },
  ];
}

export function evaluateV4BuildPreviewPanel(params: {
  readonly compileInput: CompileBuildInputV4;
  readonly previewSlot?: PrimarySlotIdV4;
  readonly triggerCounters?: readonly TriggerTelemetryCountersV4[];
  readonly inExpedition?: boolean;
  readonly currentRev?: number;
  readonly grailLedger?: GrailDomainLedgerV4;
}): V4BuildPreviewPanelModel {
  const compiled = compileBuildV4(params.compileInput);
  const slot = params.previewSlot ?? 'P';
  const build = params.compileInput.build;
  const softSkills = params.compileInput.softSkills;
  const resolvedSlot = compiled.resolvedSlots?.[slot];
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === build.primaryMasteryId);
  const activeBaseKind: BaseKindV4 = resolvedSlot
    ? resolvedSlot.skill.components[0].baseKind
    : (pm ? pm.slots[slot].components[0].baseKind : 'W');

  const priRefund = build.primaryPoints.P + build.primaryPoints.Q + build.primaryPoints.T + build.primaryPoints.U;
  const secRefund = build.secondaryPoints.r + build.secondaryPoints.t + build.secondaryPoints.inh + build.secondaryPoints.k;
  const attrRefund = build.allocatedAttributes.str + build.allocatedAttributes.dex + build.allocatedAttributes.vit + build.allocatedAttributes.ene;
  const inTown = !params.inExpedition;

  const codex = queryCodexBidirectionalV4({ masteryId: build.primaryMasteryId, actionBaseKind: activeBaseKind });
  const grailComp = params.grailLedger
    ? queryGrailCompletionV4(params.grailLedger)
    : { discoveredCount: 0, totalCatalogCount: codex.matchingCatalogItems.length };

  return {
    readinessBadge: mapReadinessBadge(compiled.readiness, compiled.canSaveInTown, compiled.canStartExpedition),
    conflictRemediationHints: compiled.diagnostics,
    activePreviewSlot: slot,
    conversionLedgerRows: buildConversionRowsForSlot(compiled, slot),
    triggerLossRows: buildTriggerLossRows(params.triggerCounters ?? []),
    plusOneMarginalRows: [...computePrimaryPlusOneRows(build, softSkills), ...computeSecondaryPlusOneRows(build, softSkills)],
    townRespecModal: {
      allowedInCurrentZone: inTown,
      currentRev: params.currentRev ?? 0,
      refundedPrimaryPoints: priRefund,
      refundedSecondaryPoints: secRefund,
      refundedAttributePoints: attrRefund,
      summaryZh: inTown
        ? `城镇安全区重配确认：将返还主专精 ${priRefund} 点、副系 ${secRefund} 点、属性 ${attrRefund} 点并按比例守恒当前生命/魔力。`
        : '远征战斗进行中禁止重配，请先撤离返回城镇营地。',
    },
    grailCodexLinks: {
      primaryMasteryId: build.primaryMasteryId,
      activeBaseKind,
      grailDiscoveredCount: grailComp.discoveredCount,
      grailTotalCount: grailComp.totalCatalogCount,
      recommendedCatalogIds: codex.matchingCatalogItems.map((c) => c.catalogId),
      matchingBaseIds: codex.matchingBases.map((b) => b.baseId),
      normalAcquisitionNodeIds: codex.deterministicNormalNodes.map((n) => n.nodeId),
    },
  };
}
