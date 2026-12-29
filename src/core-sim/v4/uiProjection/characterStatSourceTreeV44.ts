/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Pure Zero-DOM 6-Group Expandable Stat Source Tree (§5.3.3).
 */

import {
  V4_ELEMENTS,
  type BaseKindV4,
  type CharacterBuildSpecV4,
  type PrimarySlotIdV4,
} from '../contracts/index.js';
import { compressClawBodyScaleV43, evaluateEffectiveClawBodyPhysV43 } from '../foundation/softCurves.js';
import { compileBuildV4, type CompileBuildInputV4 } from '../compiler/buildCompiler.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { assassinConstructCapV48 } from '../masteries/c6_assassin/assassinHandlers6A6B.js';
import {
  evaluatePrimarySpeedTrackV44,
  type SpeedTrackDiagnosticSummaryV44,
} from './characterStaticDiagnosticsV44.js';
import { projectFinalizedCombatCopyV47 } from './allPagesAndOfflineSummaryV47.js';
import { ELEM_ZH_V44 } from './masteryGrowthAndStatusV44.js';

export interface StatSourceTreeGroupV44 {
  readonly groupId:
    | 'carrier_offense'
    | 'five_layer_defense'
    | 'resource_sustain'
    | 'conversion_pipeline'
    | 'summon_and_fields'
    | 'mastery_and_synergy';
  readonly titleZh: string;
  readonly headlineZh: string;
  readonly rows: readonly { readonly labelZh: string; readonly valueZh: string; readonly sourceZh: string; readonly technicalDetailZh?: string }[];
}

const CARRIER_LABELS_ZH_V44: Readonly<Record<BaseKindV4, string>> = Object.freeze({
  W: '武器载体 (W)',
  S: '法术基准 (S)',
  B: '圣盾载体 (B)',
  K: '战靴踢击载体 (K)',
  C: '变形兽爪载体 (C)',
});

function buildOffenseAndDefenseTreeGroupsV44(
  build: CharacterBuildSpecV4,
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
  speed: SpeedTrackDiagnosticSummaryV44,
): readonly [StatSourceTreeGroupV44, StatSourceTreeGroupV44] {
  const passives = evaluateSecondaryResonanceAndTransmuteV4(build);
  const carrierScalar = speed.baseKind === 'B'
    ? Math.round(snap?.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.effectivePhys : 18)
    : speed.baseKind === 'K'
      ? Math.round(snap?.bootCarrier?.effectiveKickPhys ?? 18)
      : speed.baseKind === 'C'
        ? Math.round(evaluateEffectiveClawBodyPhysV43(build.level, snap?.clawBodyScale ?? 0, snap?.clawBodyFlat[0] ?? 0))
        : speed.baseKind === 'S'
          ? Math.round(24 + 4.5 * (build.level - 1) + (snap ? snap.spellAddedFlat.reduce((a, b) => a + b, 0) : 0))
          : Math.round(snap?.mainHandCarrier?.effectivePhys ?? (8 + build.level * 2.2));
  const critPct = Math.min(75, Math.round((0.05 + (snap?.globalCritChance ?? 0) + passives.resonanceCritChanceBonus) * 1000) / 10);
  const critMultPct = Math.round((1.5 + (snap?.globalCritMultiBonus ?? 0) + passives.resonanceCritMultiBonus) * 100);

  const v47Copy = projectFinalizedCombatCopyV47({ build, speed });
  const castPct = Math.round((snap?.globalFcrPct ?? 0) + passives.resonanceFcrPct);
  const atkPct = Math.round((snap?.globalIasPct ?? 0) + passives.resonanceIasPct);
  const depPct = Math.round((snap?.deploySpeedPct ?? 0) + passives.resonanceDeployPct);
  const g1Rows: { readonly labelZh: string; readonly valueZh: string; readonly sourceZh: string; readonly technicalDetailZh?: string }[] = [
    { labelZh: '当前主攻载体', valueZh: `${CARRIER_LABELS_ZH_V44[speed.baseKind]}（基数 ${carrierScalar}）`, sourceZh: speed.baseKind === 'C' ? `等级曲线 + 兽爪缩放 ${Math.round(compressClawBodyScaleV43(snap?.clawBodyScale ?? 0) * 100)}%` : '装备对应载体独立结算（五载体严格隔离）' },
    { labelZh: '单次出手耗时与下一档', valueZh: `当前 ${v47Copy.actionDurationSecZh}`, sourceZh: `${v47Copy.nextTierDeltaSecZh}｜${v47Copy.speedVsDotRuleZh}`, technicalDetailZh: v47Copy.technicalFramesDetailZh },
    { labelZh: '三类速度加成面板', valueZh: `施法速度 +${castPct}% / 攻击速度 +${atkPct}% / 机关部署速度 +${depPct}%`, sourceZh: `装备词缀 + 副系共鸣加成（+${Math.round(passives.resonanceFcrPct)}%/+${Math.round(passives.resonanceIasPct)}%/+${Math.round(passives.resonanceDeployPct)}%）` },
    { labelZh: '暴击与破免穿抗', valueZh: `暴击率 ${critPct}%（上限75%）· 暴伤 ${critMultPct}%`, sourceZh: `破免契石：${(snap?.sunderElements.length ?? 0) > 0 ? snap!.sunderElements.map((e) => ELEM_ZH_V44[e]).join('、') : '未佩'} · 穿抗 ${snap ? snap.sourcePenetration.map((p) => Math.round(p * 100)).filter((p) => p > 0).join('/') || '0' : '0'}%` },
  ];
  if (v47Copy.masteryMechanismNoteZh) {
    g1Rows.push({ labelZh: '持续伤害与兑现机制', valueZh: '终版生效', sourceZh: v47Copy.masteryMechanismNoteZh });
  }
  const g1: StatSourceTreeGroupV44 = {
    groupId: 'carrier_offense',
    titleZh: '1. 攻击载体与三轨隔离速度',
    headlineZh: `${CARRIER_LABELS_ZH_V44[speed.baseKind]} 基数 ${carrierScalar} · ${v47Copy.actionDurationSecZh} · 暴击 ${critPct}%`,
    rows: g1Rows,
  };

  const armor = Math.round((snap?.liveArmor ?? 360) * (1 + passives.resonanceArmorPct));
  const physDr = Math.min(50, Math.round(((snap?.physDrPct ?? 0) + passives.pressureMitigationBonus) * 100));
  const blockPct = snap?.offHandCarrier?.actionBaseKind === 'B'
    ? Math.min(75, Math.round((snap.offHandCarrier.blockChance + passives.resonanceBlockBonus) * 100)) : 0;
  const dodgePct = Math.min(60, Math.round(((snap?.dodgeChance ?? 0) + passives.resonanceDodgeBonus) * 100));
  const parryPct = Math.min(50, Math.round(((snap?.weaponParryChance ?? 0) + passives.resonanceParryBonus) * 100));
  const msPct = Math.min(75, Math.round(((snap?.manaShieldRatio ?? 0) + passives.resonanceManaShieldBonus) * 100));
  const g2: StatSourceTreeGroupV44 = {
    groupId: 'five_layer_defense',
    titleZh: '2. 五层防御与减伤体系',
    headlineZh: `护甲 ${armor} · 物免 ${physDr}% · 格挡/闪避/招架 ${blockPct}/${dodgePct}/${parryPct}%`,
    rows: [
      { labelZh: '护甲与物理减免', valueZh: `护甲 ${armor} · 物理减伤 ${physDr}%（上限50%）`, sourceZh: `装备护甲 ${snap?.liveArmor ?? 360} + 共鸣护甲 +${Math.round(passives.resonanceArmorPct * 100)}% + 转化/共鸣物免 +${Math.round(passives.pressureMitigationBonus * 100)}%` },
      { labelZh: '格挡 / 闪避 / 武器招架', valueZh: `格挡 ${blockPct}% / 闪避 ${dodgePct}% / 招架 ${parryPct}%`, sourceZh: '硬上限分别为 75% / 60% / 50%（独立逐层判定）' },
      { labelZh: '四系与秘法抗性', valueZh: snap ? [1, 2, 3, 4, 5].map((i) => `${ELEM_ZH_V44[V4_ELEMENTS[i]]}${Math.round(snap.effectiveResistances[i])}%`).join(' · ') : '默认 0%', sourceZh: `未截断储备：${snap ? [1, 2, 3, 4].map((i) => `${Math.round(snap.uncappedResistances[i])}%`).join('/') : '0%'}` },
      { labelZh: '法力护盾与开战护盾', valueZh: `法盾分摊 ${msPct}%（上限75%）· 开战固盾 +${passives.resonanceShieldBonus}`, sourceZh: '主系 [8] 魔力护盾 + 装备词缀 + 副系共鸣/传承护盾' },
    ],
  };
  return [g1, g2];
}

export function evaluateSixGroupStatSourceTreeV44(params: {
  readonly compileInput: CompileBuildInputV4;
  readonly snap?: CompiledLoadoutSnapshotV41 | null;
}): readonly StatSourceTreeGroupV44[] {
  const { build, softSkills } = params.compileInput;
  const snap = params.snap;
  const pools = evaluateSkillPoolsV4(build, softSkills);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(build);
  const compiled = compileBuildV4(params.compileInput);
  const speed = evaluatePrimarySpeedTrackV44(build, snap);
  const [g1, g2] = buildOffenseAndDefenseTreeGroupsV44(build, snap, speed);

  const maxLife = Math.round((snap?.maxLife ?? (120 + build.level * 12)) * (1 + passives.resonanceMaxLifePct));
  const maxMana = Math.round(snap?.maxMana ?? (60 + build.level * 6));
  const resEff = Math.round(((snap?.manaReservationEfficiency ?? 0) + passives.resonanceAuraReserveBonus) * 100);
  const g3: StatSourceTreeGroupV44 = {
    groupId: 'resource_sustain',
    titleZh: '3. 资源池、光环保留与恢复',
    headlineZh: `生命 ${maxLife} · 魔力 ${maxMana} · 保留效率 +${resEff}%`,
    rows: [
      { labelZh: '最大生命与秒回', valueZh: `${maxLife} 生命 · 秒回 ${(Number((snap?.lifeRegenPerSec ?? 0) + passives.resonanceLifeRegenFlat)).toFixed(1)}/s`, sourceZh: `体力底值 + 装备生命 + 共鸣生命 +${Math.round(passives.resonanceMaxLifePct * 100)}%` },
      { labelZh: '生命偷取与击回', valueZh: `物吸 ${Math.round((snap?.lifeLeechPct ?? 0) * 100)}% · 击回 +${Math.round((snap?.lifeOnHit ?? 0) + passives.resonanceLifeOnHitFlat)}`, sourceZh: '装备词缀 + 副系共鸣恢复' },
      { labelZh: '最大魔力与秒回', valueZh: `${maxMana} 魔力 · 秒回 ${(Number((snap?.manaRegenPerSec ?? 4) + passives.resonanceManaRegenFlat)).toFixed(1)}/s`, sourceZh: `精力底值 + 装备魔力 + 蓝吸 ${Math.round((snap?.manaLeechPct ?? 0) * 100)}%` },
      { labelZh: '光环保留效率', valueZh: `+${resEff}% 保留缩减`, sourceZh: '影响 5A/5B 祝福光环与 5a_inh_blessing 可用魔力上限' },
    ],
  };

  const mainSlot: PrimarySlotIdV4 = pools.slotUnlocked.Q ? 'Q' : 'P';
  const ledger = compiled.conversionPreviewBySlot?.[mainSlot];
  const compStr = ledger
    ? V4_ELEMENTS.map((e, i) => (ledger.bPrime[i] > 0.005 ? `${ELEM_ZH_V44[e]} ${Number((ledger.bPrime[i] * 100).toFixed(1))}%` : '')).filter(Boolean).join(' + ') || '物理 100%'
    : '物理 100%';
  const g4: StatSourceTreeGroupV44 = {
    groupId: 'conversion_pipeline',
    titleZh: '4. 三阶段伤害转化与跨界属性流水',
    headlineZh: `[${mainSlot}槽] 最终构成：${compStr}`,
    rows: [
      { labelZh: '三阶段转化链', valueZh: compStr, sourceZh: '严格单向顺序：阶段1(技能原生) → 阶段2(装备转伤) → 阶段3(副系转化)，绝不回环' },
      { labelZh: '装备阶段2转伤边', valueZh: `${snap?.stage2Conversions.length ?? 0} 条生效`, sourceZh: (snap?.stage2Conversions ?? []).map((c) => `${ELEM_ZH_V44[c.from]}→${ELEM_ZH_V44[c.to]} ${Math.round(c.ratio * 100)}%`).join('、') || '无装备转伤词缀' },
      { labelZh: '副系阶段3转伤边', valueZh: `${passives.stage3ConversionEdges.length} 条生效`, sourceZh: passives.stage3ConversionEdges.map((c) => `${ELEM_ZH_V44[c.from]}→${ELEM_ZH_V44[c.to]} ${Math.round(c.ratio * 100)}%`).join('、') || '无副系阶段3转伤' },
      { labelZh: '跨界属性折算加成', valueZh: `动作增伤基数 +${Math.round(Math.min(0.45, passives.transmutedFlatDamageScalar / 250) * 100)}% · 主动CDR +${Math.round((passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus) * 100)}%`, sourceZh: '读取永久输入 X_perm 单跳折算（零循环放大）' },
    ],
  };

  const mine = pools.activeBranch === 'R';
  const constructLabel = build.primaryMasteryId === '6A'
    ? `${mine ? '地雷' : '哨卫'}上限 ${assassinConstructCapV48(snap?.constructCap, mine)}`
    : `机关上限 ${snap?.constructCap ?? 3}`;
  const g5: StatSourceTreeGroupV44 = {
    groupId: 'summon_and_fields',
    titleZh: '5. 召唤统御与持续场/机关',
    headlineZh: `统御容量 ${snap?.summonCap ?? 6} · ${constructLabel} · 场脉冲 ×${Number(passives.resonanceFieldPulseMult.toFixed(2))}`,
    rows: [
      { labelZh: '召唤统御与编制', valueZh: `永久统御 ${snap?.commandPerm ?? 0} · 编制容量 ${snap?.summonCap ?? 6}`, sourceZh: `同伴伤害 ×${Number((passives.resonanceUnitDamageMult * (1 + (snap?.summonDamageInc ?? 0))).toFixed(2))} · 生命 +${Math.round(((snap?.summonLifeInc ?? 0) + passives.unitLifeSurvivalBonus) * 100)}%` },
      { labelZh: '机关阵列与部署', valueZh: `${constructLabel} · 部署速度 +${Math.round((snap?.deploySpeedPct ?? 0) + passives.resonanceDeployPct)}%`, sourceZh: '机关诡术的布设速度不受武器攻速和施法速度影响' },
      { labelZh: '持续场与轨道脉冲', valueZh: `场脉冲倍率 ×${Number(passives.resonanceFieldPulseMult.toFixed(3))} · 周期提速 +${Math.round(passives.fieldPeriodSpeedBonus * 100)}%`, sourceZh: '3A 星轨 / 5A 祝锤 / 6A 哨卫诡雷 / 8A 风火领域在场实时联动' },
    ],
  };

  const g6: StatSourceTreeGroupV44 = {
    groupId: 'mastery_and_synergy',
    titleZh: '6. 专精等级、跨槽协同与副系来源',
    headlineZh: `P/Q/T/U 实际 Lv.${pools.effectiveSlotLevels.P}/${pools.effectiveSlotLevels.Q}/${pools.effectiveSlotLevels.T}/${pools.effectiveSlotLevels.U}`,
    rows: [
      { labelZh: '主系四槽实际等级', valueZh: `[6] Lv.${pools.effectiveSlotLevels.P} · [7] Lv.${pools.effectiveSlotLevels.Q} · [5] Lv.${pools.effectiveSlotLevels.T} · [8] Lv.${pools.effectiveSlotLevels.U}`, sourceZh: `手动投入 ${build.primaryPoints.P}/${build.primaryPoints.Q}/${build.primaryPoints.T}/${build.primaryPoints.U} + 装备全技能 +${softSkills?.allSkills ?? 0}` },
      { labelZh: 'P ↔ Q 投入点数跨槽协同', valueZh: `[6]→[7] ×${pools.pqCrossSynergyMult.Q.toFixed(2)} · [7]→[6] ×${pools.pqCrossSynergyMult.P.toFixed(2)}`, sourceZh: '每满 5 / 10 / 15 实际投入点数提供 +3% / +6% / +9% 全载体独立乘区' },
      { labelZh: '副专精四栏投入与传承加成', valueZh: `共鸣 ${build.secondaryPoints.r} / 转化 ${build.secondaryPoints.t} / 传承 ${build.secondaryPoints.inh}(装备+${softSkills?.inheritanceSpecificSoft ?? 0}) / 基石 ${build.secondaryPoints.k}`, sourceZh: `传承实际等级 Lv.${build.secondaryPoints.inh > 0 ? pools.effectiveInheritanceLevel : 0}（阶梯 ◆${pools.inheritanceMilestoneTier}）` },
    ],
  };

  return [g1, g2, g3, g4, g5, g6];
}
