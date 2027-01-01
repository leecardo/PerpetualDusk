/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Pure Zero-DOM Character Overview Active Build Card
 * & 7 Deterministic Static Shortfall Diagnostics (§5.3.1–5.3.2).
 */

import {
  V4_ELEMENTS,
  type BaseKindV4,
  type CharacterBuildSpecV4,
  type PrimarySlotIdV4,
  type TimeDomainV4,
} from '../contracts/index.js';
import {
  ATTACK_IAS_BREAKPOINTS_V4,
  CAST_FCR_BREAKPOINTS_V4,
  DEPLOY_SPEED_BREAKPOINTS_V4,
  computeAttackFramesV4,
  computeCastFramesV4,
  computeDeployFramesV4,
} from '../foundation/breakpoints.js';
import { evaluateEffectiveClawBodyPhysV43 } from '../foundation/softCurves.js';
import type { CompileBuildInputV4 } from '../compiler/buildCompiler.js';
import { isDualClawOrDaggerSnapshotV48, resolveSlotHandFramesV48 } from '../itemization/equipmentEvalParityV48.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { resolveActiveInheritedTSlotMetaV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { computeSkillPointBudgetsV4 } from '../progression/pointSchedule.js';
import { computeReplacedTacticalSlotModifiersV44, evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { ELEM_ZH_V44, type StatusBadgeDescriptorV44 } from './masteryGrowthAndStatusV44.js';
import { evaluateSecondaryFourCardsV44, type SecondaryFourCardsProjectionV44 } from './secondaryFourCardsV44.js';

export type StaticDiagnosticIdV44 =
  | 'res_cap_deficit'
  | 'equip_attr_deficit'
  | 'speed_track_breakpoint'
  | 'special_carrier_lag'
  | 'skill_level_overflow'
  | 'secondary_idle_or_keystone_gap'
  | 'stage3_transmute_mismatch_or_overflow'
  | 'live_resource_starvation';

export interface StaticDiagnosticEntryV44 {
  readonly id: StaticDiagnosticIdV44;
  readonly severity: 'ok' | 'info' | 'warn' | 'critical';
  readonly titleZh: string;
  readonly detailZh: string;
  readonly actionHintZh: string;
  readonly quickAllocAttr?: { readonly attr: 'str' | 'dex'; readonly missingPoints: number; readonly targetTotal: number };
  readonly worstResistElement?: 'fire' | 'cold' | 'light' | 'poison';
}

export interface SpeedTrackDiagnosticSummaryV44 {
  readonly primarySlot: PrimarySlotIdV4;
  readonly timeDomain: TimeDomainV4;
  readonly baseKind: BaseKindV4;
  readonly trackLabelZh: string;
  readonly currentSpeedPct: number;
  readonly currentFrames: number;
  readonly nextBreakpointPct: number | null;
  readonly deltaToNextPct: number | null;
  readonly mismatchedHighTrackWarningZh: string | null;
}

export interface ActiveMasteryOverviewCardV44 {
  readonly primaryMasteryId: string;
  readonly primaryMasteryTitleZh: string;
  readonly branchLabelZh: string;
  readonly awakened: boolean;
  readonly spentPrimary: number;
  readonly maxPrimary: number;
  readonly spentSecondary: number;
  readonly maxSecondary: number;
  readonly pqCrossSynergySummaryZh: string;
  readonly replacedTSlotBannerZh: string | null;
  readonly secondaryModeLabelZh: string;
  readonly secondaryColumns: readonly {
    readonly key: 'r' | 't' | 'inh' | 'k';
    readonly titleZh: string;
    readonly points: number;
    readonly badge: StatusBadgeDescriptorV44;
    readonly summaryZh: string;
  }[];
}

export interface TargetGearAttrRequirementV44 {
  readonly itemNameZh: string;
  readonly reqStr: number;
  readonly reqDex: number;
}

function findNextSpeedStepV44(curPct: number, table: readonly number[], curFrames: number, floorFrames: number): number | null {
  if (curFrames <= floorFrames) return null;
  for (const step of table) {
    if (step > curPct) return step;
  }
  return null;
}

export function evaluatePrimarySpeedTrackV44(
  build: CharacterBuildSpecV4,
  snap?: CompiledLoadoutSnapshotV41 | null,
): SpeedTrackDiagnosticSummaryV44 {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === build.primaryMasteryId)
    ?? V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  const preferP = build.primaryMasteryId === '6A' || build.primaryMasteryId === '5A';
  const slot: PrimarySlotIdV4 = preferP || !evaluateSkillPoolsV4(build, snap?.softSkills).slotUnlocked.Q ? 'P' : 'Q';
  const sk = pm.slots[slot];
  const baseKind = sk.components[0]?.baseKind ?? 'W';
  const passives = evaluateSecondaryResonanceAndTransmuteV4(build);
  const fcr = Math.round((snap?.globalFcrPct ?? 0) + passives.resonanceFcrPct);
  const globalIas = (snap?.globalIasPct ?? 0) + passives.resonanceIasPct;
  const deploy = Math.round((snap?.deploySpeedPct ?? 0) + passives.resonanceDeployPct);
  const mhIas = snap?.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localIasPct : 0;
  const shIas = snap?.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.localIasPct : 0;
  const btIas = snap?.bootCarrier?.localBootIasPct ?? 0;

  if (sk.timeDomain === 'construct_deploy') {
    const curFrames = computeDeployFramesV4(sk.baseFrames, deploy);
    const next = findNextSpeedStepV44(deploy, DEPLOY_SPEED_BREAKPOINTS_V4, curFrames, 5);
    const mismatch = mhIas + fcr >= 35 && deploy < 15
      ? `当前机关技能仅读取「机关部署速度」（武器攻速 +${Math.round(mhIas)}% / 施法速度 +${fcr}% 不缩短布设动作帧）`
      : null;
    return {
      primarySlot: slot, timeDomain: sk.timeDomain, baseKind, trackLabelZh: '机关部署速度轨',
      currentSpeedPct: deploy, currentFrames: curFrames, nextBreakpointPct: next,
      deltaToNextPct: next !== null ? next - deploy : null, mismatchedHighTrackWarningZh: mismatch,
    };
  }
  if (sk.timeDomain === 'cast_fcr') {
    const adjBase = build.primaryMasteryId === '1A' && build.branchChoice === 'L' && slot === 'Q'
      ? Math.max(6, sk.baseFrames - 1)
      : sk.baseFrames;
    const curFrames = computeCastFramesV4(adjBase, fcr);
    const next = findNextSpeedStepV44(fcr, CAST_FCR_BREAKPOINTS_V4, curFrames, 4);
    const mismatch = globalIas + mhIas >= 35 && fcr < 10
      ? `当前法术技能仅读取「施法速度」（攻速 +${Math.round(globalIas + mhIas)}% 不缩短施法帧）`
      : null;
    return {
      primarySlot: slot, timeDomain: sk.timeDomain, baseKind, trackLabelZh: '施法速度轨',
      currentSpeedPct: fcr, currentFrames: curFrames, nextBreakpointPct: next,
      deltaToNextPct: next !== null ? next - fcr : null, mismatchedHighTrackWarningZh: mismatch,
    };
  }
  const effIas = baseKind === 'B' ? globalIas + shIas : baseKind === 'K' ? globalIas + btIas : baseKind === 'C' ? globalIas : globalIas + mhIas;
  const curFrames = snap ? resolveSlotHandFramesV48({
    build, snap, skill: sk, slot, kind: baseKind, activeHand: 'main', totalIas: globalIas, totalFcr: fcr, totalDeploy: deploy,
    dualClawOrDagger: isDualClawOrDaggerSnapshotV48(snap),
  }) : computeAttackFramesV4(sk.baseFrames, effIas);
  const next = findNextSpeedStepV44(effIas, ATTACK_IAS_BREAKPOINTS_V4, curFrames, 4);
  const trackLbl = baseKind === 'B' ? '圣盾攻击速度轨（全局+盾牌局部攻速）'
    : baseKind === 'K' ? '战靴踢击攻速轨（全局+战靴局部攻速）'
      : baseKind === 'C' ? '变形兽爪攻速轨（仅读全局攻速）'
        : '武器攻击速度轨（全局+主手局部攻速）';
  let mismatch: string | null = null;
  if (baseKind === 'B' && mhIas >= 20) mismatch = `圣盾裁决不读取主手武器局部攻速（+${Math.round(mhIas)}% 武器局部攻速不生效）`;
  else if (baseKind === 'K' && mhIas >= 20 && slot === 'Q') mismatch = `战靴主攻踢击仅读取全局与战靴局部攻速（主手武器局部攻速 +${Math.round(mhIas)}% 不加速踢击）`;
  else if (baseKind === 'C' && mhIas >= 20) mismatch = `野性变形兽爪仅读取全局攻速（武器局部攻速 +${Math.round(mhIas)}% 不加速变身爪击）`;
  return {
    primarySlot: slot, timeDomain: sk.timeDomain, baseKind, trackLabelZh: trackLbl,
    currentSpeedPct: effIas, currentFrames: curFrames, nextBreakpointPct: next,
    deltaToNextPct: next !== null ? Number((next - effIas).toFixed(6)) : null, mismatchedHighTrackWarningZh: mismatch,
  };
}

function checkSpecialCarrierLagV44(
  build: CharacterBuildSpecV4,
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
): StaticDiagnosticEntryV44 | null {
  if (!snap) return null;
  const lv = build.level;
  const mId = build.primaryMasteryId;
  if (mId === '5B') {
    const sh = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : null;
    const shPhys = sh?.effectivePhys ?? 0;
    const expectedFloor = 14 + lv * 1.1;
    if (!sh) {
      return { id: 'special_carrier_lag', severity: 'critical', titleZh: '未装备盾牌，盾击缺少基础伤害', detailZh: '圣盾裁决所有技能均按副手盾牌计算基础伤害，当前未装备盾牌。', actionHintZh: '前往行囊装备高基础伤害盾牌' };
    }
    if (shPhys < expectedFloor) {
      return { id: 'special_carrier_lag', severity: 'warn', titleZh: '盾牌基础伤害偏低', detailZh: `当前盾击基础伤害 ${Math.round(shPhys)}（Lv.${lv} 建议 >= ${Math.round(expectedFloor)}），主手武器物理伤害不会提高圣盾裁决。`, actionHintZh: '在祭坛升级盾牌底材阶位或更换高阶盾牌' };
    }
  }
  if (mId === '6B') {
    const kickPhys = snap.bootCarrier?.effectiveKickPhys ?? 0;
    const expectedFloor = 14 + lv * 1.15;
    if (!snap.bootCarrier || kickPhys < expectedFloor) {
      return { id: 'special_carrier_lag', severity: !snap.bootCarrier ? 'critical' : 'warn', titleZh: !snap.bootCarrier ? '未装备战靴，踢击缺少基础伤害' : '战靴踢击基础伤害偏低', detailZh: `当前战靴踢击基础伤害 ${Math.round(kickPhys)}（Lv.${lv} 建议 >= ${Math.round(expectedFloor)}），凤凰武学主攻 [7] 完全按战靴计算基础伤害。`, actionHintZh: '更换或升级高踢击伤害重靴' };
    }
  }
  if (mId === '8B' && lv >= 18) {
    const clawPhys = evaluateEffectiveClawBodyPhysV43(lv, snap.clawBodyScale, snap.clawBodyFlat[0]);
    const wepEd = snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localEd : 0;
    if (wepEd >= 0.4 && snap.clawBodyScale <= 0.05 && snap.clawBodyFlat[0] <= 0) {
      return { id: 'special_carrier_lag', severity: 'warn', titleZh: '变形兽爪缺少对应伤害词缀', detailZh: `当前变形兽爪基础物理伤害 ${Math.round(clawPhys)}；主手武器的局部物理伤害加成 (+${Math.round(wepEd * 100)}%) 不会提高变身兽爪基础伤害。`, actionHintZh: '优先选择「变形兽爪伤害 / 全局元素附加伤害 / +技能等级」装备' };
    }
  }
  if ((mId === '2A' || mId === '8C') && lv >= 20 && snap.summonDamageInc <= 0.01 && snap.commandPerm <= 0) {
    return { id: 'special_carrier_lag', severity: 'info', titleZh: '尚未补充统御与召唤词缀', detailZh: '当前装备提供的召唤伤害加成 +0%、永久统御 +0（召唤伙伴不继承主手武器基础伤害）。', actionHintZh: '优先佩戴「+统御 / +召唤物伤害与攻击速度 / +技能等级」词缀' };
  }
  return null;
}

function collectDiagnosticResAndAttrV44(
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
  difficulty: 'normal' | 'nightmare' | 'hell' | 'torment',
  targetGear: readonly TargetGearAttrRequirementV44[],
  out: StaticDiagnosticEntryV44[],
): void {
  if (!snap) return;
  const diffPen = difficulty === 'torment' ? -120 : difficulty === 'hell' ? -100 : difficulty === 'nightmare' ? -40 : 0;
  const deficits: string[] = [];
  let worstEl: 'fire' | 'cold' | 'light' | 'poison' | undefined;
  let worstGap = 0;
  for (const idx of [1, 2, 3, 4] as const) {
    const cap = Math.round(snap.maxResCaps[idx]);
    const net = Math.max(-100, Math.min(cap, Math.round(snap.uncappedResistances[idx] + diffPen)));
    if (net < cap) {
      const gap = cap - net;
      if (gap > worstGap) {
        worstGap = gap;
        worstEl = V4_ELEMENTS[idx] as 'fire' | 'cold' | 'light' | 'poison';
      }
      deficits.push(`${ELEM_ZH_V44[V4_ELEMENTS[idx]]} ${net}%/${cap}% (缺 ${gap}%)`);
    }
  }
  if (deficits.length > 0 && difficulty !== 'normal') {
    const hasNeg = [1, 2, 3, 4].some((i) => Math.round(snap.uncappedResistances[i] + diffPen) < 0);
    out.push({ id: 'res_cap_deficit', severity: hasNeg ? 'critical' : 'warn', titleZh: '四系元素抗性上限缺口', detailZh: deficits.join(' · '), actionHintZh: '镶嵌对应抗性宝石或补充全抗装备', worstResistElement: worstEl });
  }
  const perm = snap.heroWear.finalPermStats;
  let maxReqStr = 0;
  let maxReqDex = 0;
  let itemLbl = '';
  for (const g of targetGear) {
    if (g.reqStr > perm.str && g.reqStr > maxReqStr) { maxReqStr = g.reqStr; itemLbl = g.itemNameZh; }
    if (g.reqDex > perm.dex && g.reqDex > maxReqDex) { maxReqDex = g.reqDex; itemLbl ||= g.itemNameZh; }
  }
  if (maxReqStr > perm.str) {
    const miss = maxReqStr - perm.str;
    out.push({ id: 'equip_attr_deficit', severity: snap.heroWear.disabledSlots.length > 0 ? 'critical' : 'warn', titleZh: `目标装备力量不足（差 ${miss} 点）`, detailZh: `「${itemLbl || '已装备/锁定装备'}」需力量 ${maxReqStr}（当前永久力量 ${perm.str}）`, actionHintZh: '可使用一键补足力量至装备需求', quickAllocAttr: { attr: 'str', missingPoints: miss, targetTotal: maxReqStr } });
  } else if (maxReqDex > perm.dex) {
    const miss = maxReqDex - perm.dex;
    out.push({ id: 'equip_attr_deficit', severity: snap.heroWear.disabledSlots.length > 0 ? 'critical' : 'warn', titleZh: `目标装备敏捷不足（差 ${miss} 点）`, detailZh: `「${itemLbl || '已装备/锁定装备'}」需敏捷 ${maxReqDex}（当前永久敏捷 ${perm.dex}）`, actionHintZh: '可使用一键补足敏捷至装备需求', quickAllocAttr: { attr: 'dex', missingPoints: miss, targetTotal: maxReqDex } });
  }
}

export function evaluateStaticCharacterDiagnosticsV44(params: {
  readonly compileInput: CompileBuildInputV4;
  readonly snap?: CompiledLoadoutSnapshotV41 | null;
  readonly difficulty?: 'normal' | 'nightmare' | 'hell' | 'torment';
  readonly targetGearRequirements?: readonly TargetGearAttrRequirementV44[];
}): readonly StaticDiagnosticEntryV44[] {
  const { build, softSkills } = params.compileInput;
  const pools = evaluateSkillPoolsV4(build, softSkills);
  const cards = evaluateSecondaryFourCardsV44({ compileInput: params.compileInput });
  const out: StaticDiagnosticEntryV44[] = [];

  collectDiagnosticResAndAttrV44(params.snap, params.difficulty ?? 'normal', params.targetGearRequirements ?? [], out);

  const speed = evaluatePrimarySpeedTrackV44(build, params.snap);
  if (speed.mismatchedHighTrackWarningZh || (speed.deltaToNextPct !== null && speed.deltaToNextPct <= 15)) {
    const curSec = Number((speed.currentFrames / 25).toFixed(2));
    const nxtSec = Number((Math.max(1, speed.currentFrames - 1) / 25).toFixed(2));
    const detail = speed.mismatchedHighTrackWarningZh
      ?? `${speed.trackLabelZh}当前 +${Math.round(speed.currentSpeedPct)}%（单次耗时 ${curSec} 秒），再提升 +${Math.ceil(speed.deltaToNextPct ?? 0)}% 可缩短至 ${nxtSec} 秒。`;
    out.push({ id: 'speed_track_breakpoint', severity: speed.mismatchedHighTrackWarningZh ? 'warn' : 'info', titleZh: '出手速度与下一档差值', detailZh: detail, actionHintZh: `补充与「${speed.trackLabelZh}」匹配的速度属性` });
  }

  const carrierLag = checkSpecialCarrierLagV44(build, params.snap);
  if (carrierLag) out.push(carrierLag);

  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === build.primaryMasteryId);
  const slotRoleZh: Readonly<Record<PrimarySlotIdV4, string>> = { P: '起手 [6]', Q: '主攻 [7]', T: '战术 [5]', U: '终极强化 [8]' };
  const clsSoft = softSkills?.classSkills?.[build.primaryClassId] ?? 0;
  const allSoft = softSkills?.allSkills ?? 0;
  const overflows: string[] = [];
  for (const s of ['P', 'Q', 'T', 'U'] as const) {
    if (!pools.slotUnlocked[s]) continue;
    const raw = 1 + build.primaryPoints[s] + allSoft + clsSoft + (softSkills?.primarySlotSoft?.[s] ?? 0);
    if (raw > 40) overflows.push(`${slotRoleZh[s]}${pm ? `「${pm.slots[s].label}」` : ''}超出 +${raw - 40} 级`);
  }
  if (build.secondaryPoints.inh > 0) {
    const rawInh = build.secondaryPoints.inh + (softSkills?.inheritanceSpecificSoft ?? 0);
    if (rawInh > 40) overflows.push(`副专精传承超出 +${rawInh - 40} 级`);
  }
  if (overflows.length > 0) {
    out.push({ id: 'skill_level_overflow', severity: 'warn', titleZh: '技能有效等级已超出 40 级上限', detailZh: `${overflows.join('、')}（有效等级上限为 Lv.40，超出部分的已投入点数与装备额外等级不再提高技能等级数值）。`, actionHintZh: '可将超出上限技能的已投入点数改投其他技能' });
  }

  const budget = computeSkillPointBudgetsV4(build.level, build.normalMilestonesCleared);
  const sp = build.secondaryPoints;
  const secSum = sp.r + sp.t + sp.inh + sp.k;
  if (pools.secondaryIdentityUnlocked) {
    if (sp.k > 0 && !cards.keystoneCard.deficit.active) {
      out.push({ id: 'secondary_idle_or_keystone_gap', severity: 'warn', titleZh: '专精基石已投点但启用条件未满足', detailZh: cards.keystoneCard.deficit.summaryZh, actionHintZh: '按提示补足主专精与副专精的已投入点数' });
    } else if (sp.r > 0 && !cards.resonanceCard.selected) {
      out.push({ id: 'secondary_idle_or_keystone_gap', severity: 'warn', titleZh: '共鸣栏已投点但尚未选择具体效果', detailZh: `共鸣栏已投入 ${sp.r} 点，尚未选定生效条目。`, actionHintZh: '前往专精技能 → 副专精能力选定共鸣项' });
    } else if (secSum < budget.maxSecondaryPoints && (sp.r === 0 || sp.t === 0 || sp.inh === 0)) {
      out.push({ id: 'secondary_idle_or_keystone_gap', severity: 'info', titleZh: '副专精还有未分配点数或未投点能力', detailZh: `副专精剩余 ${budget.maxSecondaryPoints - secSum} 点可分配；未投入点数的候选能力不会在战斗中生效。`, actionHintZh: '前往副专精能力页签分配剩余点数' });
    }
  }

  const c1 = cards.transmutationCard.channel1;
  const c2 = cards.transmutationCard.channel2;
  if ((c1.allocatedPoints > 0 && (c1.noSourceIntersection || c1.stage2Plus3OverflowPct > 0)) || (c2 && c2.allocatedPoints > 0 && (c2.noSourceIntersection || c2.stage2Plus3OverflowPct > 0))) {
    const bad = c1.noSourceIntersection || c1.stage2Plus3OverflowPct > 0 ? c1 : c2!;
    out.push({ id: 'stage3_transmute_mismatch_or_overflow', severity: 'warn', titleZh: bad.noSourceIntersection ? '副专精元素转化与当前主攻伤害类型不匹配' : '装备与副专精同源伤害转化合计超过 100%', detailZh: bad.summaryLineZh, actionHintZh: '前往副专精转化卡更换匹配的转化通道或调整比例' });
  }
  return out;
}

export function evaluateActiveMasteryOverviewV44(params: {
  readonly compileInput: CompileBuildInputV4;
  readonly primaryMasteryTitleZh: string;
  readonly branchLabelZh: string;
  readonly keystoneTitleZh?: string;
  readonly keystoneEffectZh?: string;
}): ActiveMasteryOverviewCardV44 {
  const { build, softSkills } = params.compileInput;
  const pools = evaluateSkillPoolsV4(build, softSkills);
  const budget = computeSkillPointBudgetsV4(build.level, build.normalMilestonesCleared);
  const cards: SecondaryFourCardsProjectionV44 = evaluateSecondaryFourCardsV44({
    compileInput: params.compileInput,
    keystoneTitleZh: params.keystoneTitleZh,
    keystoneEffectZh: params.keystoneEffectZh,
  });
  const priSum = build.primaryPoints.P + build.primaryPoints.Q + build.primaryPoints.T + build.primaryPoints.U;
  const pToQ = Math.round((pools.pqCrossSynergyMult.Q - 1) * 100);
  const qToP = Math.round((pools.pqCrossSynergyMult.P - 1) * 100);
  const repInh = resolveActiveInheritedTSlotMetaV44(build);
  const hasSac = (build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A);
  let repBanner: string | null = null;
  if (hasSac && build.primaryMasteryId === '2A') {
    repBanner = '当前战斗 [5] 槽已由［主动骸骨献祭］接管（原白骨重铸治疗效果已停用）';
  } else if (repInh) {
    const mod = computeReplacedTacticalSlotModifiersV44(build.primaryPoints.T);
    repBanner = `当前战斗 [5] 槽已由［${cards.inheritanceCard.selected?.label ?? repInh.choiceId}］接管（原技能效果已停用 · 实际 Lv.${cards.inheritanceCard.effectiveLevel} · 主[5]投入点数倍率 ×${Number(mod.tacticalHardMult.toFixed(2))} / 冷却 ${cards.inheritanceCard.replacedTCooldownFrames ?? repInh.baseCooldownFrames}F）`;
  }
  return {
    primaryMasteryId: build.primaryMasteryId,
    primaryMasteryTitleZh: params.primaryMasteryTitleZh,
    branchLabelZh: params.branchLabelZh,
    awakened: pools.awakeningUnlocked,
    spentPrimary: priSum,
    maxPrimary: budget.maxPrimaryPoints,
    spentSecondary: cards.spentSecondaryHard,
    maxSecondary: budget.maxSecondaryPoints,
    pqCrossSynergySummaryZh: `[6]→[7] 协同 +${pToQ}% · [7]→[6] 协同 +${qToP}%`,
    replacedTSlotBannerZh: repBanner,
    secondaryModeLabelZh: build.secondary.kind === 'class_expertise' ? '本职精研' : build.secondary.kind === 'dual_class' ? `跨职双修 · ${cards.containerTitleZh}` : '未选副专精',
    secondaryColumns: [
      { key: 'r', titleZh: '共鸣 · 被动强化', points: cards.resonanceCard.hardPoints, badge: cards.resonanceCard.badge, summaryZh: cards.resonanceCard.activeBenefitLines[0] ?? (cards.resonanceCard.selected ? `已选「${cards.resonanceCard.selected.label}」未投点` : '未选择') },
      { key: 't', titleZh: '转化 · 伤害与属性转换', points: cards.transmutationCard.hardPoints, badge: cards.transmutationCard.badge, summaryZh: cards.transmutationCard.channel1.summaryLineZh },
      { key: 'inh', titleZh: '传承 · 跨系额外能力', points: cards.inheritanceCard.hardPoints, badge: cards.inheritanceCard.badge, summaryZh: cards.inheritanceCard.summaryLineZh },
      { key: 'k', titleZh: '基石 · 专精组合特效', points: cards.keystoneCard.hardPoints, badge: cards.keystoneCard.badge, summaryZh: cards.keystoneCard.deficit.active ? cards.keystoneCard.effectSummaryZh : cards.keystoneCard.deficit.summaryZh },
    ],
  };
}
