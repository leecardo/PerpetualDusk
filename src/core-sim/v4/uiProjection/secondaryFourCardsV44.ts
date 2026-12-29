/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Pure Zero-DOM 4-in-1 Secondary Capability Cards
 * covering all 56 Dual-Class Pairs & 8 Class-Expertise Routes (`S01`, `S04`, `S06~S07`, `S10`).
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  expandStage3ChannelEdgesV43,
  type ConversionEdgeSpecV4,
  type ElementV4,
  type InheritanceOptionSpecV4,
  type PrimarySlotIdV4,
  type ResonanceOptionSpecV4,
  type TransmutationChannelSpecV4,
} from '../contracts/index.js';
import { compileBuildV4, type CompileBuildInputV4 } from '../compiler/buildCompiler.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import {
  INHERITED_T_REPLACEMENT_METAS_V44,
  computeReplacedTacticalCooldownFramesV44,
  evaluateDifferentiatedResonanceV44,
  resolveActiveInheritedTSlotMetaV44,
} from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import {
  buildPermStatSnapshotV43,
  evaluateSecondaryResonanceAndTransmuteV4,
  resonanceContinuousScaleV4,
  type PermTransmuteContextV43,
} from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import {
  ACTIVATION_BADGES_V44,
  evaluateJointKeystoneDeficitV44,
  type JointKeystoneDeficitV44,
  type StatusBadgeDescriptorV44,
} from './masteryGrowthAndStatusV44.js';
import {
  classifyInheritanceFormLabelZhV44,
  describeInheritanceEffectLineV44,
  describeInheritancePlainMechanismZhV48,
  describeResonanceMetricLinesV44,
  describeTransmutationChannelLineV44,
} from './secondarySwitchDiffsV44.js';

export interface TransmuteChannelEvalV44 {
  readonly slotIndex: 1 | 2;
  readonly channel: TransmutationChannelSpecV4 | null;
  readonly allocatedPoints: number;
  readonly badge: StatusBadgeDescriptorV44;
  readonly summaryLineZh: string;
  readonly noSourceIntersection: boolean;
  readonly stage2Plus3OverflowPct: number;
}

export interface SecondaryFourCardsProjectionV44 {
  readonly secondaryUnlocked: boolean;
  readonly mode: 'none' | 'dual_class' | 'class_expertise';
  readonly containerTitleZh: string;
  readonly spentSecondaryHard: number;
  readonly resonanceCard: {
    readonly hardPoints: number;
    readonly selected: ResonanceOptionSpecV4 | null;
    readonly choices: readonly ResonanceOptionSpecV4[];
    readonly badge: StatusBadgeDescriptorV44;
    readonly ruleTagZh: string;
    readonly activeBenefitLines: readonly string[];
    readonly nextPointGainLines: readonly string[];
  };
  readonly transmutationCard: {
    readonly hardPoints: number;
    readonly dualUnlocked: boolean;
    readonly pointsSumValid: boolean;
    readonly badge: StatusBadgeDescriptorV44;
    readonly ruleTagZh: string;
    readonly choices: readonly TransmutationChannelSpecV4[];
    readonly channel1: TransmuteChannelEvalV44;
    readonly channel2: TransmuteChannelEvalV44 | null;
    readonly mainSlotElementSharesPct: Readonly<Record<ElementV4, number>>;
  };
  readonly inheritanceCard: {
    readonly hardPoints: number;
    readonly softBonus: number;
    readonly effectiveLevel: number;
    readonly selected: InheritanceOptionSpecV4 | null;
    readonly choices: readonly InheritanceOptionSpecV4[];
    readonly badge: StatusBadgeDescriptorV44;
    readonly ruleTagZh: string;
    readonly formLabelZh: string;
    readonly summaryLineZh: string;
    readonly milestoneLamps: readonly { readonly tier: 1 | 5 | 10 | 15; readonly lit: boolean }[];
    readonly pointsToNextTier: number | null;
    readonly replacedTCooldownFrames: number | null;
    readonly isZeroPointPreview: boolean;
    readonly previewCooldownSec: number | null;
    readonly milestoneGuideZh: string;
  };
  readonly keystoneCard: {
    readonly hardPoints: number;
    readonly titleZh: string;
    readonly effectSummaryZh: string;
    readonly badge: StatusBadgeDescriptorV44;
    readonly ruleTagZh: string;
    readonly deficit: JointKeystoneDeficitV44;
  };
}

function evalSingleTransmuteChannelV44(
  slotIndex: 1 | 2,
  ch: TransmutationChannelSpecV4 | undefined,
  pts: number,
  secUnlocked: boolean,
  permMap: Readonly<Record<string, number>>,
  mainPreStage3: readonly number[],
  stage2Edges: readonly ConversionEdgeSpecV4[],
): TransmuteChannelEvalV44 {
  if (!secUnlocked) {
    return { slotIndex, channel: ch ?? null, allocatedPoints: 0, badge: ACTIVATION_BADGES_V44.locked, summaryLineZh: '角色 Lv.10 开放副专精能力', noSourceIntersection: false, stage2Plus3OverflowPct: 0 };
  }
  if (!ch || pts <= 0) {
    const lbl = ch ? `已选「${ch.label}」· 暂未投点（投 1 点即获：${describeTransmutationChannelLineV44(ch, 1, permMap)}）` : '尚未选择转化通道';
    return { slotIndex, channel: ch ?? null, allocatedPoints: 0, badge: ACTIVATION_BADGES_V44.selected_uninvested, summaryLineZh: lbl, noSourceIntersection: false, stage2Plus3OverflowPct: 0 };
  }
  let noIntersection = false;
  let overflowPct = 0;
  if (ch.kind === 'stage3_conversion') {
    const froms = ch.fromElements ?? [];
    noIntersection = froms.length > 0 && froms.every((e) => (mainPreStage3[ELEMENT_INDEX_V4[e]] ?? 0) <= 1e-6);
    const s3Edges = expandStage3ChannelEdgesV43(ch, pts);
    for (const e of froms) {
      const s2Out = stage2Edges.filter((x) => x.from === e).reduce((a, b) => a + b.ratio, 0);
      const s3Out = s3Edges.filter((x) => x.from === e).reduce((a, b) => a + b.ratio, 0);
      if (s2Out + s3Out > 1.0001) overflowPct = Math.max(overflowPct, Math.round((s2Out + s3Out - 1) * 100));
    }
  }
  const badge = noIntersection ? ACTIVATION_BADGES_V44.condition_unmet : ACTIVATION_BADGES_V44.passive_active;
  const warnTail = noIntersection
    ? ' · ⚠ 当前主技能不含该源伤害类型，选此项暂不生效'
    : overflowPct > 0 ? ` · ⚠ 与装备转伤合计超出 +${overflowPct}%（自动按比例压缩至 100%）` : '';
  return {
    slotIndex, channel: ch, allocatedPoints: pts, badge,
    summaryLineZh: `${describeTransmutationChannelLineV44(ch, pts, permMap)}${warnTail}`,
    noSourceIntersection: noIntersection, stage2Plus3OverflowPct: overflowPct,
  };
}

function buildTransmutationCardV44(
  params: { compileInput: CompileBuildInputV4; commandPerm?: number; armorPerm?: number; permSpeeds?: Readonly<PermTransmuteContextV43> },
  pools: EvaluatedSkillPoolsV4,
  unlocked: boolean,
  chList: readonly TransmutationChannelSpecV4[],
): SecondaryFourCardsProjectionV44['transmutationCard'] {
  const { build } = params.compileInput;
  const sp = build.secondaryPoints;
  const compiled = compileBuildV4(params.compileInput);
  const permMap = buildPermStatSnapshotV43(build, params.commandPerm ?? 0, params.armorPerm ?? 360, params.permSpeeds);
  const mainSlot: PrimarySlotIdV4 = pools.slotUnlocked.Q ? 'Q' : 'P';
  const ledger = compiled.conversionPreviewBySlot?.[mainSlot];
  const preS3 = ledger ? V4_ELEMENTS.map((_, i) => (ledger.b0[i] ?? 0) + (ledger.r2[i] ?? 0) + (ledger.convertedIn[i] ?? 0)) : [1, 0, 0, 0, 0, 0];
  const stage2Edges = (params.compileInput.stage1And2Conversions ?? []).filter((e) => e.stage === 2);
  const allocs = build.secondary.transmutationChannels;
  const ch1Obj = allocs[0] ? chList.find((c) => c.channelId === allocs[0].channelId) : chList[0];
  const ch2Obj = allocs[1] ? chList.find((c) => c.channelId === allocs[1].channelId) : undefined;
  const pts1 = sp.t > 0 ? Math.max(0, Math.min(sp.t, Math.floor(allocs[0]?.points ?? sp.t))) : 0;
  const pts2 = pools.dualTransmuteUnlocked && sp.t > 0 ? Math.max(0, Math.min(sp.t - pts1, Math.floor(allocs[1]?.points ?? 0))) : 0;
  const c1Eval = evalSingleTransmuteChannelV44(1, ch1Obj, pts1, unlocked, permMap, preS3, stage2Edges);
  const c2Eval = pools.dualTransmuteUnlocked ? evalSingleTransmuteChannelV44(2, ch2Obj, pts2, unlocked, permMap, preS3, stage2Edges) : null;
  const shares: Record<ElementV4, number> = { phys: 0, fire: 0, cold: 0, light: 0, poison: 0, magic: 0 };
  if (ledger) {
    const sumFinal = ledger.bPrime.reduce((a, b) => a + Math.max(0, b), 0);
    for (let i = 0; i < V4_ELEMENTS.length; i++) {
      shares[V4_ELEMENTS[i]] = sumFinal > 0 ? Math.round((Math.max(0, ledger.bPrime[i]) / sumFinal) * 100) : 0;
    }
  }
  const tBadge = !unlocked
    ? ACTIVATION_BADGES_V44.locked
    : sp.t <= 0
      ? ACTIVATION_BADGES_V44.selected_uninvested
      : c1Eval.noSourceIntersection && (!c2Eval || c2Eval.allocatedPoints === 0 || c2Eval.noSourceIntersection)
        ? ACTIVATION_BADGES_V44.condition_unmet
        : ACTIVATION_BADGES_V44.passive_active;
  return {
    hardPoints: sp.t,
    dualUnlocked: pools.dualTransmuteUnlocked,
    pointsSumValid: (allocs[0]?.points ?? 0) + (allocs[1]?.points ?? 0) <= sp.t || sp.t === 0,
    badge: tBadge,
    ruleTagZh: '仅计亲手投入点数（不受装备 +技能影响）',
    choices: chList,
    channel1: c1Eval,
    channel2: c2Eval,
    mainSlotElementSharesPct: shares,
  };
}

export function evaluateSecondaryFourCardsV44(params: {
  readonly compileInput: CompileBuildInputV4;
  readonly commandPerm?: number;
  readonly armorPerm?: number;
  readonly permSpeeds?: Readonly<PermTransmuteContextV43>;
  readonly keystoneTitleZh?: string;
  readonly keystoneEffectZh?: string;
}): SecondaryFourCardsProjectionV44 {
  const { build, softSkills } = params.compileInput;
  const pools = evaluateSkillPoolsV4(build, softSkills);
  const sp = build.secondaryPoints;
  const priSum = build.primaryPoints.P + build.primaryPoints.Q + build.primaryPoints.T + build.primaryPoints.U;
  const secSum = sp.r + sp.t + sp.inh + sp.k;
  const unlocked = pools.secondaryIdentityUnlocked && build.secondary.kind !== 'none';
  const secContainer = build.secondary.kind === 'dual_class'
    ? V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === build.secondary.secondaryMasteryId)
    : build.secondary.kind === 'class_expertise'
      ? V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === build.primaryClassId)
      : undefined;

  const resChoices = secContainer?.resonanceChoices ?? [];
  const selRes = build.secondary.resonanceChoiceId ? resChoices.find((c) => c.choiceId === build.secondary.resonanceChoiceId) ?? null : null;
  const resBadge = !unlocked ? ACTIVATION_BADGES_V44.locked : sp.r <= 0 || !selRes ? ACTIVATION_BADGES_V44.selected_uninvested : ACTIVATION_BADGES_V44.passive_active;
  const curResLines = unlocked && sp.r > 0 && selRes
    ? describeResonanceMetricLinesV44(evaluateDifferentiatedResonanceV44(selRes.choiceId, sp.r, resonanceContinuousScaleV4(sp.r)))
    : [];
  const nextResPts = Math.min(15, sp.r + 1);
  const nextResLines = selRes && sp.r < 15
    ? describeResonanceMetricLinesV44(evaluateDifferentiatedResonanceV44(selRes.choiceId, nextResPts, resonanceContinuousScaleV4(nextResPts)))
    : [];

  const inhChoices = secContainer?.inheritanceChoices ?? [];
  const selInh = (build.secondary.inheritanceChoiceId ? inhChoices.find((c) => c.choiceId === build.secondary.inheritanceChoiceId) : undefined) ?? inhChoices[0] ?? null;
  const inhSoft = Math.max(0, Math.floor(softSkills?.inheritanceSpecificSoft ?? 0));
  const sacConflict = selInh?.replacesSlot === 'T' && (build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A);
  const inhBadge = !unlocked ? ACTIVATION_BADGES_V44.locked : sp.inh <= 0 || !selInh ? ACTIVATION_BADGES_V44.selected_uninvested
    : sacConflict ? ACTIVATION_BADGES_V44.condition_unmet
    : selInh.replacesSlot === 'T' || classifyInheritanceFormLabelZhV44(selInh) === '被动·攻击自动触发' ? ACTIVATION_BADGES_V44.equipped_ready : ACTIVATION_BADGES_V44.passive_active;
  const nextInhTier = ([1, 5, 10, 15] as const).find((tier) => sp.inh < tier) ?? null;
  const repMeta = resolveActiveInheritedTSlotMetaV44(build);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(build, params.commandPerm ?? 0, params.armorPerm ?? 360, params.permSpeeds);
  const passiveCdr = Math.min(0.28, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus));
  const repCdFrames = repMeta && !sacConflict ? computeReplacedTacticalCooldownFramesV44(repMeta.baseCooldownFrames, passiveCdr, build.primaryPoints.T, repMeta.choiceId) : null;
  const tMeta = selInh?.replacesSlot === 'T' ? INHERITED_T_REPLACEMENT_METAS_V44[selInh.choiceId] : undefined;
  const previewCdF = tMeta && !sacConflict ? computeReplacedTacticalCooldownFramesV44(tMeta.baseCooldownFrames, passiveCdr, build.primaryPoints.T, tMeta.choiceId) : null;

  const deficit = evaluateJointKeystoneDeficitV44(priSum, secSum, sp.k);
  const kBadge = !unlocked ? ACTIVATION_BADGES_V44.locked : sp.k <= 0 ? ACTIVATION_BADGES_V44.selected_uninvested : !deficit.active ? ACTIVATION_BADGES_V44.condition_unmet : ACTIVATION_BADGES_V44.passive_active;

  return {
    secondaryUnlocked: unlocked,
    mode: build.secondary.kind,
    containerTitleZh: secContainer?.label ?? '未选择副专精',
    spentSecondaryHard: secSum,
    resonanceCard: {
      hardPoints: sp.r, selected: selRes, choices: resChoices, badge: resBadge,
      ruleTagZh: '仅计亲手投入点数（不受装备 +技能影响）', activeBenefitLines: curResLines, nextPointGainLines: nextResLines,
    },
    transmutationCard: buildTransmutationCardV44(params, pools, unlocked, secContainer?.transmutationChannels ?? []),
    inheritanceCard: {
      hardPoints: sp.inh, softBonus: sp.inh > 0 ? inhSoft : 0,
      effectiveLevel: sp.inh > 0 ? pools.effectiveInheritanceLevel : 0,
      selected: selInh, choices: inhChoices, badge: inhBadge,
      ruleTagZh: '投 1 点激活后吃装备 +传承等级放大；1/5/10/15 四档仅计亲手投入点数',
      isZeroPointPreview: sp.inh <= 0,
      previewCooldownSec: previewCdF !== null ? Number((previewCdF / 25).toFixed(1)) : null,
      milestoneGuideZh: '投满 1 / 5 / 10 / 15 点分四档跃升效果（0.60×→0.85×→1.15×→1.45×）；装备 +传承等级可额外放大数值',
      formLabelZh: selInh ? classifyInheritanceFormLabelZhV44(selInh) : '未选择',
      summaryLineZh: selInh && sp.inh > 0
        ? describeInheritanceEffectLineV44(selInh, sp.inh, inhSoft, build.primaryPoints.T)
        : selInh ? `投 1 点即享 1 级效果：${describeInheritancePlainMechanismZhV48(selInh, 1, 1, build.primaryPoints.T, previewCdF)}` : '尚未选择传承能力',
      milestoneLamps: ([1, 5, 10, 15] as const).map((tier) => ({ tier, lit: sp.inh >= tier })),
      pointsToNextTier: nextInhTier !== null ? nextInhTier - sp.inh : null,
      replacedTCooldownFrames: repCdFrames,
    },
    keystoneCard: {
      hardPoints: sp.k,
      titleZh: params.keystoneTitleZh ?? '专精组合基石',
      effectSummaryZh: params.keystoneEffectZh ?? '满足主副专精联合门槛后触发职业组合特效',
      badge: kBadge,
      ruleTagZh: '仅计亲手投入点数（不受装备 +技能影响）',
      deficit,
    },
  };
}
