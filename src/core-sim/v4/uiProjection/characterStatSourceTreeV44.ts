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
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import {
  evaluateSecondaryResonanceAndTransmuteV4,
  type EvaluatedSecondaryPassiveBonusesV4,
  type PermTransmuteContextV43,
} from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { recomputeHeroManaReservationV46 } from '../masteries/triMasteryStatusHelpersV46.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import { assassinConstructCapV48 } from '../masteries/c6_assassin/assassinHandlers6A6B.js';
import {
  evaluatePrimarySpeedTrackV44,
  type SpeedTrackDiagnosticSummaryV44,
} from './characterStaticDiagnosticsV44.js';
import { projectFinalizedCombatCopyV47 } from './allPagesAndOfflineSummaryV47.js';
import { ELEM_ZH_V44 } from './masteryGrowthAndStatusV44.js';
import { formatFieldTargetKindsZhV49 } from './secondarySwitchDiffsV44.js';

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
  W: '武器',
  S: '法术',
  B: '盾击',
  K: '踢击',
  C: '兽爪',
});

function resolvePermContextForSourceTreeV49(
  compileInput: CompileBuildInputV4,
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
): { readonly commandPerm: number; readonly armorPerm: number; readonly permSpeeds?: Readonly<PermTransmuteContextV43> } {
  const { build } = compileInput;
  const commandPerm = compileInput.commandPerm ?? snap?.commandPerm ?? 0;
  const armorPerm = compileInput.liveArmor ?? snap?.liveArmor ?? 360;
  const hasPermInputs = Boolean(
    snap || compileInput.permGear || compileInput.fcr !== undefined || compileInput.ias !== undefined || compileInput.deploySpeed !== undefined,
  );
  if (!hasPermInputs) return { commandPerm, armorPerm };
  const permGear = compileInput.permGear ?? (snap ? {
    str: Math.max(0, snap.heroWear.finalPermStats.str - (10 + build.allocatedAttributes.str)),
    dex: Math.max(0, snap.heroWear.finalPermStats.dex - (10 + build.allocatedAttributes.dex)),
    vit: Math.max(0, snap.heroWear.finalPermStats.vit - (10 + build.allocatedAttributes.vit)),
    ene: Math.max(0, snap.heroWear.finalPermStats.ene - (10 + build.allocatedAttributes.ene)),
  } : undefined);
  const localMhIas = snap?.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localIasPct : 0;
  const baseIas = compileInput.ias !== undefined || snap
    ? Math.max(0, compileInput.ias ?? snap?.globalIasPct ?? 0) + localMhIas
    : undefined;
  return {
    commandPerm,
    armorPerm,
    permSpeeds: {
      permGear,
      fcr: compileInput.fcr ?? snap?.globalFcrPct,
      ias: baseIas,
      deploySpeed: compileInput.deploySpeed ?? snap?.deploySpeedPct,
      weaponMass: snap?.mainHandCarrier?.effectivePhys,
      permGearManaReservationEfficiency: snap?.manaReservationEfficiency,
      permGearDodgeChance: snap?.dodgeChance,
      permGearWeaponParryChance: snap?.weaponParryChance,
    },
  };
}

function fmtNonZeroBonusPctV49(ratio: number): string {
  const pct = Math.max(0, ratio) * 100;
  const r1 = Math.round(pct * 10) / 10;
  if (r1 >= 0.1) return `${Number.isInteger(r1) ? r1 : r1.toFixed(1)}%`;
  const r2 = Math.round(pct * 100) / 100;
  if (r2 >= 0.01) return `${Number(r2.toFixed(2))}%`;
  return '<0.01%';
}

function buildAuraReservationRowV49(
  build: CharacterBuildSpecV4,
  pools: EvaluatedSkillPoolsV4,
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
  passives: EvaluatedSecondaryPassiveBonusesV4,
  maxMana: number,
  resEffPct: number,
): { readonly labelZh: string; readonly valueZh: string; readonly sourceZh: string } {
  const findPriU = (mid: string) => V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === mid)?.slots.U.label ?? mid;
  const findInh = (mid: string, cid: string, fb: string) =>
    V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === mid)?.inheritanceChoices.find((c) => c.choiceId === cid)?.label ?? fb;
  const activeNames: string[] = [];
  let activeAuraId: string | undefined;
  let hymnActive = false;
  if (build.primaryMasteryId === '5A' && pools.slotUnlocked.U) {
    activeAuraId = '5a_aura_concentration';
    activeNames.push(findPriU('5A'));
  } else if (build.primaryMasteryId === '5B' && pools.slotUnlocked.U) {
    activeAuraId = '5b_aura_bastion_thorns';
    activeNames.push(findPriU('5B'));
  } else if (build.primaryMasteryId === '5C' && pools.slotUnlocked.U) {
    hymnActive = true;
    activeNames.push(findPriU('5C'));
  }
  if (build.secondary.kind === 'dual_class' && pools.inheritanceMilestoneTier >= 1) {
    if (build.secondary.inheritanceChoiceId === '5a_inh_blessing' && !activeAuraId && !hymnActive) {
      activeAuraId = 'sec_5a_blessing';
      activeNames.push(findInh('5A', '5a_inh_blessing', '祝福光环'));
    }
    if (build.secondary.inheritanceChoiceId === '5c_inh_wrath_aura') {
      activeNames.push(findInh('5C', '5c_inh_wrath_aura', '冲击光环'));
    }
  }
  const simHero: any = {
    maxMana,
    mana: maxMana,
    reservedMana: 0,
    activeAuraId,
    hymnTrinityActiveV46: hymnActive,
    manaReservationEfficiency: Math.min(0.60, (snap?.manaReservationEfficiency ?? 0) + passives.resonanceAuraReserveBonus),
    softSkills: snap?.softSkills,
  };
  const resv = recomputeHeroManaReservationV46({ build, hero: simHero }, 0);
  if (activeNames.length > 0) {
    return {
      labelZh: '光环魔力保留',
      valueZh: `保留效率 +${resEffPct}% · 保留 ${resv.reservedMana} 魔力 · 剩余可用 ${resv.usableMaxMana} 魔力`,
      sourceZh: `当前开启「${activeNames.join('、')}」，保留效率降低光环占用的魔力`,
    };
  }
  const allAuras = [findPriU('5A'), findPriU('5B'), findPriU('5C'), findInh('5A', '5a_inh_blessing', '祝福光环'), findInh('5C', '5c_inh_wrath_aura', '冲击光环')];
  return {
    labelZh: '光环魔力保留',
    valueZh: `保留效率 +${resEffPct}% · 当前保留 0 魔力 · 剩余可用 ${maxMana} 魔力`,
    sourceZh: `开启${allAuras.join('、')}时，降低光环保留量并增加剩余可用魔力`,
  };
}

function buildOffenseAndDefenseTreeGroupsV44(
  build: CharacterBuildSpecV4,
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
  speed: SpeedTrackDiagnosticSummaryV44,
  passives: EvaluatedSecondaryPassiveBonusesV4,
): readonly [StatSourceTreeGroupV44, StatSourceTreeGroupV44] {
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
    { labelZh: '当前攻击方式', valueZh: `${CARRIER_LABELS_ZH_V44[speed.baseKind]}（基础伤害 ${carrierScalar}）`, sourceZh: speed.baseKind === 'C' ? `随角色等级与兽爪加成提升（+${Math.round(compressClawBodyScaleV43(snap?.clawBodyScale ?? 0) * 100)}%），不计主手武器基础伤害` : '仅按当前攻击方式对应部位计算基础伤害，与其他攻击方式互不混算' },
    { labelZh: '出手耗时与下一档差值', valueZh: `当前 ${v47Copy.actionDurationSecZh}`, sourceZh: `${v47Copy.nextTierDeltaSecZh}｜${v47Copy.speedVsDotRuleZh}`, technicalDetailZh: v47Copy.technicalFramesDetailZh },
    { labelZh: '三类速度加成', valueZh: `施法速度 +${castPct}% / 攻击速度 +${atkPct}% / 机关部署速度 +${depPct}%`, sourceZh: `装备词缀 + 副专精共鸣加成（+${Math.round(passives.resonanceFcrPct)}%/+${Math.round(passives.resonanceIasPct)}%/+${Math.round(passives.resonanceDeployPct)}%）` },
    { labelZh: '暴击与破免穿抗', valueZh: `暴击率 ${critPct}%（上限75%）· 暴伤 ${critMultPct}%`, sourceZh: `破免契石：${(snap?.sunderElements.length ?? 0) > 0 ? snap!.sunderElements.map((e) => ELEM_ZH_V44[e]).join('、') : '未佩'} · 穿抗 ${snap ? snap.sourcePenetration.map((p) => Math.round(p * 100)).filter((p) => p > 0).join('/') || '0' : '0'}%` },
  ];
  if (v47Copy.masteryMechanismNoteZh) {
    g1Rows.push({ labelZh: '持续伤害生效规则', valueZh: '按持续伤害与层数实时结算', sourceZh: v47Copy.masteryMechanismNoteZh });
  }
  const g1: StatSourceTreeGroupV44 = {
    groupId: 'carrier_offense',
    titleZh: '1. 攻击方式与出手速度',
    headlineZh: `${CARRIER_LABELS_ZH_V44[speed.baseKind]} 基础伤害 ${carrierScalar} · ${v47Copy.actionDurationSecZh} · 暴击 ${critPct}%`,
    rows: g1Rows,
  };

  const armor = Math.round((snap?.liveArmor ?? 360) * (1 + passives.resonanceArmorPct));
  const physDr = Math.min(50, Math.round(((snap?.physDrPct ?? 0) + passives.pressureMitigationBonus) * 100));
  const blockPct = snap?.offHandCarrier?.actionBaseKind === 'B'
    ? Math.min(75, Math.round((snap.offHandCarrier.blockChance + passives.resonanceBlockBonus) * 100)) : 0;
  const dodgePct = Math.min(60, Math.round(((snap?.dodgeChance ?? 0) + passives.resonanceDodgeBonus) * 100));
  const parryPct = Math.min(50, Math.round(((snap?.weaponParryChance ?? 0) + passives.resonanceParryBonus) * 100));
  const msPct = Math.min(75, Math.round(((snap?.manaShieldRatio ?? 0) + passives.resonanceManaShieldBonus) * 100));
  const effResText = snap
    ? [1, 2, 3, 4, 5].map((i) => `${ELEM_ZH_V44[V4_ELEMENTS[i]]} ${Math.round(snap.effectiveResistances[i])}%`).join(' · ')
    : '火焰 0% · 冰冷 0% · 闪电 0% · 毒素 0% · 秘法 0%';
  const uncappedResText = snap
    ? [1, 2, 3, 4, 5].map((i) => `${ELEM_ZH_V44[V4_ELEMENTS[i]]} ${Math.round(snap.uncappedResistances[i])}%`).join(' · ')
    : '火焰 0% · 冰冷 0% · 闪电 0% · 毒素 0% · 秘法 0%';
  const g2: StatSourceTreeGroupV44 = {
    groupId: 'five_layer_defense',
    titleZh: '2. 防御、减伤与抗性',
    headlineZh: `护甲 ${armor} · 物理减伤 ${physDr}% · 格挡/闪避/招架 ${blockPct}/${dodgePct}/${parryPct}%`,
    rows: [
      { labelZh: '护甲与物理减伤', valueZh: `护甲 ${armor} · 物理减伤 ${physDr}%（上限50%）`, sourceZh: `装备护甲 ${snap?.liveArmor ?? 360} + 副专精护甲 +${Math.round(passives.resonanceArmorPct * 100)}% + 副专精物理减伤 +${Math.round(passives.pressureMitigationBonus * 100)}%（按比例减轻物理伤害，不代表物理免疫）` },
      { labelZh: '格挡 / 闪避 / 武器招架', valueZh: `格挡 ${blockPct}% / 闪避 ${dodgePct}% / 招架 ${parryPct}%`, sourceZh: '上限分别为 75% / 60% / 50%（独立逐层判定）' },
      { labelZh: '四系与秘法抗性', valueZh: effResText, sourceZh: `上限前抗性：${uncappedResText}（超出上限部分可抵消高难度减抗，抗性减伤不同于免疫）` },
      { labelZh: '魔力护盾与开战护盾', valueZh: `魔力分摊 ${msPct}%（上限75%）· 开战护盾 +${passives.resonanceShieldBonus}`, sourceZh: '终极强化 [8] 魔力护盾 + 装备词缀 + 副专精共鸣/传承护盾' },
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
  const permCtx = resolvePermContextForSourceTreeV49(params.compileInput, snap);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(
    build,
    permCtx.commandPerm,
    permCtx.armorPerm,
    permCtx.permSpeeds,
  );
  const compiled = compileBuildV4(params.compileInput);
  const speed = evaluatePrimarySpeedTrackV44(build, snap);
  const [g1, g2] = buildOffenseAndDefenseTreeGroupsV44(build, snap, speed, passives);

  const maxLife = Math.round((snap?.maxLife ?? (120 + build.level * 12)) * (1 + passives.resonanceMaxLifePct));
  const maxMana = Math.round(snap?.maxMana ?? (60 + build.level * 6));
  const resEff = Math.round(((snap?.manaReservationEfficiency ?? 0) + passives.resonanceAuraReserveBonus) * 100);
  const auraRow = buildAuraReservationRowV49(build, pools, snap, passives, maxMana, resEff);
  const g3: StatSourceTreeGroupV44 = {
    groupId: 'resource_sustain',
    titleZh: '3. 生命、魔力与光环保留',
    headlineZh: `生命 ${maxLife} · 魔力 ${maxMana} · 保留效率 +${resEff}%`,
    rows: [
      { labelZh: '最大生命与每秒恢复', valueZh: `${maxLife} 生命 · 每秒恢复 ${(Number((snap?.lifeRegenPerSec ?? 0) + passives.resonanceLifeRegenFlat)).toFixed(1)}`, sourceZh: `体力基础 + 装备生命 + 副专精生命 +${Math.round(passives.resonanceMaxLifePct * 100)}%` },
      { labelZh: '生命偷取与击中回复', valueZh: `物理偷取 ${Math.round((snap?.lifeLeechPct ?? 0) * 100)}% · 击中回复 +${Math.round((snap?.lifeOnHit ?? 0) + passives.resonanceLifeOnHitFlat)}`, sourceZh: '装备词缀 + 副专精共鸣恢复' },
      { labelZh: '最大魔力与每秒恢复', valueZh: `${maxMana} 魔力 · 每秒恢复 ${(Number((snap?.manaRegenPerSec ?? 4) + passives.resonanceManaRegenFlat)).toFixed(1)}`, sourceZh: `精力基础 + 装备魔力 · 魔力偷取 ${Math.round((snap?.manaLeechPct ?? 0) * 100)}%` },
      auraRow,
    ],
  };

  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === build.primaryMasteryId);
  const mainSlot: PrimarySlotIdV4 = pools.slotUnlocked.Q ? 'Q' : 'P';
  const mainSlotLabelZh = mainSlot === 'Q'
    ? `主攻 [7]${pm ? `「${pm.slots.Q.label}」` : ''}`
    : `起手 [6]${pm ? `「${pm.slots.P.label}」` : ''}`;
  const ledger = compiled.conversionPreviewBySlot?.[mainSlot];
  const compStr = ledger
    ? V4_ELEMENTS.map((e, i) => (ledger.bPrime[i] > 0.005 ? `${ELEM_ZH_V44[e]} ${Number((ledger.bPrime[i] * 100).toFixed(1))}%` : '')).filter(Boolean).join(' + ') || '物理 100%'
    : '物理 100%';
  const g4: StatSourceTreeGroupV44 = {
    groupId: 'conversion_pipeline',
    titleZh: '4. 伤害转化与属性加成',
    headlineZh: `${mainSlotLabelZh}最终构成：${compStr}`,
    rows: [
      { labelZh: '最终伤害构成', valueZh: compStr, sourceZh: '按 技能原始伤害 → 装备转化 → 副专精转化 单向结算，不会循环转化' },
      { labelZh: '装备伤害转化', valueZh: (snap?.stage2Conversions.length ?? 0) > 0 ? `${snap!.stage2Conversions.length} 项生效` : '当前无装备转化', sourceZh: (snap?.stage2Conversions ?? []).map((c) => `${ELEM_ZH_V44[c.from]}→${ELEM_ZH_V44[c.to]} ${Math.round(c.ratio * 100)}%`).join('、') || '未穿戴带伤害转化词缀的装备' },
      { labelZh: '副专精伤害转化', valueZh: passives.stage3ConversionEdges.length > 0 ? `${passives.stage3ConversionEdges.length} 项生效` : '当前无副专精转化', sourceZh: passives.stage3ConversionEdges.map((c) => `${ELEM_ZH_V44[c.from]}→${ELEM_ZH_V44[c.to]} ${Math.round(c.ratio * 100)}%`).join('、') || '副专精未投入元素转化通道' },
      { labelZh: '属性加成与冷却恢复', valueZh: `技能伤害加成 +${Math.round(Math.min(0.45, passives.transmutedFlatDamageScalar / 250) * 100)}% · 主动技能冷却恢复速度 +${Math.round((passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus) * 100)}%`, sourceZh: '根据永久属性计算，不重复折算' },
    ],
  };
  const [g5, g6] = buildSummonAndMasteryTreeGroupsV49(build, softSkills, snap, pools, passives, pm);
  return [g1, g2, g3, g4, g5, g6];
}

function buildSummonAndMasteryTreeGroupsV49(
  build: CharacterBuildSpecV4,
  softSkills: CompileBuildInputV4['softSkills'],
  snap: CompiledLoadoutSnapshotV41 | null | undefined,
  pools: EvaluatedSkillPoolsV4,
  passives: EvaluatedSecondaryPassiveBonusesV4,
  pm: (typeof V4_STATIC_REGISTRY_BUNDLE.primaryMasteries)[number] | undefined,
): readonly [StatSourceTreeGroupV44, StatSourceTreeGroupV44] {
  const mine = pools.activeBranch === 'R';
  const constructLabel = build.primaryMasteryId === '6A'
    ? `${mine ? '地雷' : '哨卫'}上限 ${assassinConstructCapV48(snap?.constructCap, mine)}`
    : `机关上限 ${snap?.constructCap ?? 3}`;
  const pulseDeltaRaw = passives.resonanceFieldPulseMult - 1;
  const periodBonusRaw = passives.fieldPeriodSpeedBonus;
  const hasPulseBonus = pulseDeltaRaw > 1e-9;
  const hasPeriodBonus = periodBonusRaw > 1e-9;
  const fieldParts: string[] = [];
  if (hasPulseBonus) {
    fieldParts.push(`${formatFieldTargetKindsZhV49(passives.resonanceFieldTargetKinds)}伤害 +${fmtNonZeroBonusPctV49(pulseDeltaRaw)}`);
  }
  if (hasPeriodBonus) {
    fieldParts.push(`自然领域触发间隔缩短 ${fmtNonZeroBonusPctV49(periodBonusRaw)}`);
  }
  const fromResonance = hasPulseBonus || passives.resonanceFieldPeriodBonus > 1e-9;
  const fromTransmute = periodBonusRaw > passives.resonanceFieldPeriodBonus + 1e-9;
  const fieldSources = [fromResonance ? '副专精共鸣' : '', fromTransmute ? '副专精转化' : ''].filter(Boolean).join('、');
  const g5Headline = fieldParts.length > 0
    ? `统御容量 ${snap?.summonCap ?? 6} · ${constructLabel} · ${fieldParts.join(' · ')}`
    : `统御容量 ${snap?.summonCap ?? 6} · ${constructLabel}`;
  const g5: StatSourceTreeGroupV44 = {
    groupId: 'summon_and_fields',
    titleZh: '5. 召唤统御与持续技能/机关',
    headlineZh: g5Headline,
    rows: [
      { labelZh: '召唤统御与编制', valueZh: `永久统御 ${snap?.commandPerm ?? 0} · 编制容量 ${snap?.summonCap ?? 6}`, sourceZh: `同伴伤害 ×${Number((passives.resonanceUnitDamageMult * (1 + (snap?.summonDamageInc ?? 0))).toFixed(2))} · 生命 +${Math.round(((snap?.summonLifeInc ?? 0) + passives.unitLifeSurvivalBonus) * 100)}%` },
      { labelZh: '机关阵列与部署', valueZh: `${constructLabel} · 部署速度 +${Math.round((snap?.deploySpeedPct ?? 0) + passives.resonanceDeployPct)}%`, sourceZh: '机关诡术的布设速度不受武器攻击速度和施法速度影响' },
      { labelZh: '持续技能与机关', valueZh: fieldParts.length > 0 ? fieldParts.join(' · ') : '暂无加成', sourceZh: fieldParts.length > 0 ? fieldSources : '' },
    ],
  };

  const pName = pm?.slots.P.label ?? '起手';
  const qName = pm?.slots.Q.label ?? '主攻';
  const tName = pm?.slots.T.label ?? '战术';
  const uName = pm?.slots.U.label ?? '终极强化';
  const pBoostQ = Math.round((pools.pqCrossSynergyMult.Q - 1) * 100);
  const qBoostP = Math.round((pools.pqCrossSynergyMult.P - 1) * 100);
  const g6: StatSourceTreeGroupV44 = {
    groupId: 'mastery_and_synergy',
    titleZh: '6. 技能等级、协同加成与副专精',
    headlineZh: `起手[6] Lv.${pools.effectiveSlotLevels.P} · 主攻[7] Lv.${pools.effectiveSlotLevels.Q} · 战术[5] Lv.${pools.effectiveSlotLevels.T} · 终极强化[8] Lv.${pools.effectiveSlotLevels.U}`,
    rows: [
      { labelZh: '主专精四项技能等级', valueZh: `起手 [6] ${pName} Lv.${pools.effectiveSlotLevels.P} · 主攻 [7] ${qName} Lv.${pools.effectiveSlotLevels.Q} · 战术 [5] ${tName} Lv.${pools.effectiveSlotLevels.T} · 终极强化 [8] ${uName} Lv.${pools.effectiveSlotLevels.U}`, sourceZh: `已投入点数 ${build.primaryPoints.P}/${build.primaryPoints.Q}/${build.primaryPoints.T}/${build.primaryPoints.U} · 装备额外全技能 +${softSkills?.allSkills ?? 0}` },
      { labelZh: '起手与主攻互相加成', valueZh: `投入「${pName}」[6] 使「${qName}」[7] 伤害独立提高 ${pBoostQ}% · 投入「${qName}」[7] 使「${pName}」[6] 伤害独立提高 ${qBoostP}%`, sourceZh: '仅按已投入点数计算（不含装备额外等级）：满 5 / 10 / 15 点时，对应总加成分别为 3% / 6% / 9%' },
      { labelZh: '副专精投入与传承等级', valueZh: `共鸣 ${build.secondaryPoints.r} 点 / 转化 ${build.secondaryPoints.t} 点 / 传承 ${build.secondaryPoints.inh} 点（装备额外 +${softSkills?.inheritanceSpecificSoft ?? 0} 级） / 基石 ${build.secondaryPoints.k} 点`, sourceZh: `传承技能有效等级 Lv.${build.secondaryPoints.inh > 0 ? pools.effectiveInheritanceLevel : 0}（已达 ${pools.inheritanceMilestoneTier} 点阶段）` },
    ],
  };

  return [g5, g6];
}
