/**
 * PerpetualDusk V4.4 (`v4.4.0.2` · V4.4-M02) · Pure Zero-DOM Metric Formatters &
 * Before/After Switch Differential Projections (`🔻 失去属性` vs `🔺 获得属性`) for Resonance, Transmutation & Inheritance.
 */

import {
  V4_ELEMENTS,
  expandStage3ChannelEdgesV43,
  type InheritanceOptionSpecV4,
  type TransmutationChannelSpecV4,
} from '../contracts/index.js';
import { evaluateSingleHopTransmutationsV4 } from '../compiler/transmutationDag.js';
import {
  evaluateDifferentiatedResonanceV44,
  type EvaluatedResonanceProfileV44,
} from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { inheritanceContinuousFactorV4 } from '../masteries/secondaryAndKeystone/secondaryInheritanceRuntime.js';
import { resonanceContinuousScaleV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { computeReplacedTacticalSlotModifiersV44 } from '../progression/skillPools.js';
import { ELEM_ZH_V44 } from './masteryGrowthAndStatusV44.js';

const PERM_INPUT_ZH_V44: Readonly<Record<string, string>> = Object.freeze({
  perm_str: '永久力量', perm_dex: '永久敏捷', perm_vit: '永久体力', perm_ene: '永久精力',
  perm_armor: '永久护甲', perm_max_life: '永久生命', perm_max_mana: '永久魔力',
  perm_fcr: '永久施法速度', perm_ias: '永久攻击速度', perm_deploy_speed: '永久部署速度',
  perm_command: '统御规模基数', perm_weapon_mass: '主手质量基数', perm_pierce_count: '穿透阶数基数',
  perm_aura_invest: '光环投入基数', perm_regen_invest: '恢复投入基数',
});

const OUTPUT_STAT_ZH_V44: Readonly<Record<string, string>> = Object.freeze({
  pressure_mitigation: '物理减伤折算', unit_life_survive: '召唤同伴生命增幅',
  proc_chance_elem: '元素触发概率补正', proc_chance_construct: '机关触发概率补正',
  limited_chain_bonus: '连锁弹射次数上限', cd_recovery: '技能主动冷却缩减',
  charge_retain_rate: '二阶资源保留率', field_period_speed: '持续场脉冲提速',
});

const pct1 = (v: number) => `${Number((v * 100).toFixed(1))}%`;

function pushResonanceOffenseLines(prof: EvaluatedResonanceProfileV44, lines: string[]): void {
  if (prof.resonanceIncDamage > 0) lines.push(`全动作基础增伤 +${pct1(prof.resonanceIncDamage)}`);
  for (let i = 0; i < V4_ELEMENTS.length; i++) {
    if (prof.resonanceIncByElement[i] > 0) lines.push(`${ELEM_ZH_V44[V4_ELEMENTS[i]]}伤害 +${pct1(prof.resonanceIncByElement[i])}`);
  }
  if (prof.resonanceFieldPulseMult > 1) lines.push(`匹配持续物/场域脉冲 ×${Number(prof.resonanceFieldPulseMult.toFixed(3))}`);
  if (prof.resonanceFieldPeriodBonus > 0) lines.push(`持续场脉冲频率 +${pct1(prof.resonanceFieldPeriodBonus)}`);
  if (prof.resonanceAilmentMult > 1) lines.push(`异常状态持续伤害 ×${Number(prof.resonanceAilmentMult.toFixed(3))}`);
  if (prof.resonanceDetonateMult > 1) lines.push(`异常提取/引爆倍率 ×${Number(prof.resonanceDetonateMult.toFixed(3))}`);
  if (prof.resonanceCorpseBlastMult > 1) lines.push(`遗骸爆破倍率 ×${Number(prof.resonanceCorpseBlastMult.toFixed(3))}`);
  if (prof.resonanceThornsMult > 1) lines.push(`荆棘反伤倍率 ×${Number(prof.resonanceThornsMult.toFixed(3))}`);
  if (prof.resonanceCritChanceBonus > 0) lines.push(`全局暴击率 +${pct1(prof.resonanceCritChanceBonus)}`);
  if (prof.resonanceCritMultiBonus > 0) lines.push(`全局暴击伤害 +${pct1(prof.resonanceCritMultiBonus)}`);
  if (prof.resonanceProjectileSpeedPct > 0) lines.push(`投射物弹速 +${Math.round(prof.resonanceProjectileSpeedPct)}%`);
  if (prof.resonancePierceBonus > 0) lines.push(`投射物穿透次数 +${prof.resonancePierceBonus}`);
  if (prof.resonanceChainBonus > 0) lines.push(`连锁弹射次数 +${prof.resonanceChainBonus}`);
  if (prof.resonanceProcChancePct > 0) lines.push(`已注册触发率补正 +${pct1(prof.resonanceProcChancePct)}`);
  if (prof.resonanceChargeRetainBonus > 0) lines.push(`聚气/二阶资源保留率 +${pct1(prof.resonanceChargeRetainBonus)}`);
}

function pushResonanceSpeedDefenseAndSummonLines(prof: EvaluatedResonanceProfileV44, lines: string[]): void {
  if (prof.resonanceUnitDamageMult > 1) lines.push(`召唤同伴伤害 ×${Number(prof.resonanceUnitDamageMult.toFixed(3))}`);
  if (prof.resonanceUnitLifeBonusPct > 0) lines.push(`召唤同伴生命 +${pct1(prof.resonanceUnitLifeBonusPct)}`);
  if (prof.resonanceUnitIasPct > 0) lines.push(`召唤同伴攻速 +${Math.round(prof.resonanceUnitIasPct)}%`);
  if (prof.resonanceFcrPct > 0) lines.push(`施法速度 FCR +${Math.round(prof.resonanceFcrPct)}%`);
  if (prof.resonanceIasPct > 0) lines.push(`全局攻速 IAS +${Math.round(prof.resonanceIasPct)}%`);
  if (prof.resonanceDeployPct > 0) lines.push(`机关部署速度 +${Math.round(prof.resonanceDeployPct)}%`);
  if (prof.resonanceCooldownRecoveryBonus > 0) lines.push(`主动技能冷却缩减 +${pct1(prof.resonanceCooldownRecoveryBonus)}`);
  if (prof.resonanceMaxLifePct > 0) lines.push(`最大生命 +${pct1(prof.resonanceMaxLifePct)}`);
  if (prof.resonanceArmorPct > 0) lines.push(`护甲加成 +${pct1(prof.resonanceArmorPct)}`);
  if (prof.resonanceBlockBonus > 0) lines.push(`格挡率 +${pct1(prof.resonanceBlockBonus)}`);
  if (prof.resonanceDodgeBonus > 0) lines.push(`闪避率 +${pct1(prof.resonanceDodgeBonus)}`);
  if (prof.resonancePhysDrBonus > 0) lines.push(`物理减伤 +${pct1(prof.resonancePhysDrBonus)}`);
  if (prof.resonanceManaShieldBonus > 0) lines.push(`魔力护盾分摊 +${pct1(prof.resonanceManaShieldBonus)}`);
  if (prof.resonanceAuraReserveBonus > 0) lines.push(`光环魔力保留效率 +${pct1(prof.resonanceAuraReserveBonus)}`);
  if (prof.resonanceShieldBonus > 0) lines.push(`开战固定护盾 +${prof.resonanceShieldBonus}`);
  if (prof.resonanceManaRegenFlat > 0) lines.push(`每秒魔力恢复 +${Number(prof.resonanceManaRegenFlat.toFixed(1))}`);
  if (prof.resonanceLifeRegenFlat > 0) lines.push(`每秒生命恢复 +${Number(prof.resonanceLifeRegenFlat.toFixed(1))}`);
  if (prof.resonanceLifeOnHitFlat > 0) lines.push(`命中生命回复 +${prof.resonanceLifeOnHitFlat}`);
  if (prof.resonanceLeechRateBonus > 0) lines.push(`生命汲取速率 +${pct1(prof.resonanceLeechRateBonus)}`);
}

export function describeResonanceMetricLinesV44(prof: EvaluatedResonanceProfileV44): string[] {
  const lines: string[] = [];
  pushResonanceOffenseLines(prof, lines);
  pushResonanceSpeedDefenseAndSummonLines(prof, lines);
  return lines;
}

export interface SwitchDiffViewV44 {
  readonly kind: 'resonance' | 'transmutation' | 'inheritance';
  readonly fromId: string | null;
  readonly toId: string;
  readonly preservedHardPoints: number;
  readonly previewAtPoints: number;
  readonly isZeroPointPreview: boolean;
  readonly lostLines: readonly string[];
  readonly gainedLines: readonly string[];
}

export function evaluateResonanceSwitchDiffV44(
  fromChoiceId: string | null | undefined,
  toChoiceId: string,
  investedR: number,
): SwitchDiffViewV44 {
  const pts = Math.max(0, Math.min(15, Math.floor(investedR)));
  const previewPts = pts > 0 ? pts : 5;
  const scale = resonanceContinuousScaleV4(previewPts);
  const fromLines = fromChoiceId ? describeResonanceMetricLinesV44(evaluateDifferentiatedResonanceV44(fromChoiceId, previewPts, scale)) : [];
  const toLines = describeResonanceMetricLinesV44(evaluateDifferentiatedResonanceV44(toChoiceId, previewPts, scale));
  const toSet = new Set(toLines);
  const fromSet = new Set(fromLines);
  return {
    kind: 'resonance', fromId: fromChoiceId ?? null, toId: toChoiceId,
    preservedHardPoints: pts, previewAtPoints: previewPts, isZeroPointPreview: pts === 0,
    lostLines: fromLines.filter((l) => !toSet.has(l)),
    gainedLines: toLines.filter((l) => !fromSet.has(l)),
  };
}

export function describeTransmutationChannelLineV44(
  ch: TransmutationChannelSpecV4,
  points: number,
  permMap: Readonly<Record<string, number>>,
): string {
  const pts = Math.max(1, Math.min(15, Math.floor(points || 1)));
  if (ch.kind === 'stage3_conversion') {
    const edges = expandStage3ChannelEdgesV43(ch, pts);
    const ratioSum = edges.length > 0
      ? edges.filter((e) => e.from === edges[0].from).reduce((a, b) => a + b.ratio, 0)
      : ((ch.maxConversionAt15 ?? 0.6) * pts) / 15;
    const fromZh = (ch.fromElements ?? []).map((e) => ELEM_ZH_V44[e]).join('/');
    const toZh = (ch.toElements ?? []).map((e) => ELEM_ZH_V44[e]).join('+');
    return `阶段3转伤：${fromZh} → ${toZh}（转化率 ${pct1(ratioSum)}，与阶段2同源合计上限 100%）`;
  }
  const dag = evaluateSingleHopTransmutationsV4([{ channel: ch, allocatedPoints: pts }], permMap);
  const inKey = ch.inputStat ?? '';
  const outKey = ch.outputStat ?? '';
  const xVal = Math.round(permMap[inKey] ?? 0);
  const rawOut = Number((dag.continuousOutputs[outKey] ?? 0).toFixed(2));
  const inZh = PERM_INPUT_ZH_V44[inKey] ?? inKey;
  const outZh = OUTPUT_STAT_ZH_V44[outKey] ?? '跨界动作增伤基数';
  const effNote = outKey.startsWith('flat_') || outKey.endsWith('_quality') || outKey === 'thorns_base'
    ? `（折算动作增伤 +${pct1(Math.min(0.45, rawOut / 250))}）`
    : outKey === 'limited_chain_bonus'
      ? `（连锁 +${Math.min(2, Math.floor(rawOut))} 次）`
      : `（有效转化 +${pct1(Math.min(0.35, rawOut / 100))}）`;
  return `跨界转化：${inZh} ${xVal} → ${outZh} ${rawOut}${effNote}`;
}

export function evaluateTransmutationSwitchDiffV44(
  fromCh: TransmutationChannelSpecV4 | undefined,
  toCh: TransmutationChannelSpecV4,
  channelPoints: number,
  permMap: Readonly<Record<string, number>>,
): SwitchDiffViewV44 {
  const pts = Math.max(0, Math.min(15, Math.floor(channelPoints)));
  const previewPts = pts > 0 ? pts : 5;
  const fromLine = fromCh ? describeTransmutationChannelLineV44(fromCh, previewPts, permMap) : null;
  const toLine = describeTransmutationChannelLineV44(toCh, previewPts, permMap);
  return {
    kind: 'transmutation', fromId: fromCh?.channelId ?? null, toId: toCh.channelId,
    preservedHardPoints: pts, previewAtPoints: previewPts, isZeroPointPreview: pts === 0,
    lostLines: fromLine && fromLine !== toLine ? [fromLine] : [],
    gainedLines: fromLine !== toLine ? [toLine] : [],
  };
}

export function classifyInheritanceFormLabelZhV44(spec: InheritanceOptionSpecV4): string {
  if (spec.replacesSlot === 'T') return '替换 [5] 槽主动技';
  if (spec.choiceId === '2a_inh_undead') return '召唤伙伴';
  if (spec.grantsSecondResource) return '常驻借用第二资源';
  const passiveIds = ['1a_inh_enchant', '1b_inh_enchant', '1a_inh_mana_shield', '5a_inh_blessing', '2a_inh_bone_ward', '3b_inh_entropy_shield', '5b_inh_bastion', '8b_inh_stout_hide', '4b_inh_last_stand', 'exp5_inh_bastion', 'exp4_inh_oath'];
  return passiveIds.includes(spec.choiceId) ? '常驻增益 / 护盾' : '战斗自动触发';
}

export function describeInheritanceEffectLineV44(
  spec: InheritanceOptionSpecV4,
  hardInh: number,
  inhSoft: number,
  hardT: number,
): string {
  const pts = Math.max(1, Math.min(15, Math.floor(hardInh || 1)));
  const tier = pts >= 15 ? 15 : pts >= 10 ? 10 : pts >= 5 ? 5 : 1;
  const effLv = Math.min(40, pts + Math.max(0, Math.floor(inhSoft)));
  const factor = Number(inheritanceContinuousFactorV4(tier, effLv).toFixed(3));
  const form = classifyInheritanceFormLabelZhV44(spec);
  if (spec.replacesSlot === 'T') {
    const mod = computeReplacedTacticalSlotModifiersV44(hardT);
    return `${form}：${spec.label}（实际 Lv.${effLv} · 阶梯 ◆${tier} · 系数 ${factor}× · 主系[5]硬点额外 ×${Number(mod.tacticalHardMult.toFixed(2))} / 冷却 -${Math.round(mod.tacticalCdr * 100)}%）`;
  }
  return `${form}：${spec.label}（实际 Lv.${effLv} · 阶梯 ◆${tier} · 强度系数 ${factor}×）`;
}

export function evaluateInheritanceSwitchDiffV44(
  fromSpec: InheritanceOptionSpecV4 | undefined,
  toSpec: InheritanceOptionSpecV4,
  hardInh: number,
  inhSoft: number,
  hardT: number,
): SwitchDiffViewV44 {
  const pts = Math.max(0, Math.min(15, Math.floor(hardInh)));
  const previewPts = pts > 0 ? pts : 5;
  const fromLine = fromSpec ? describeInheritanceEffectLineV44(fromSpec, previewPts, inhSoft, hardT) : null;
  const toLine = describeInheritanceEffectLineV44(toSpec, previewPts, inhSoft, hardT);
  const extraLost = fromSpec?.replacesSlot === 'T' && toSpec.replacesSlot !== 'T' ? ['解除对主系 [5] 战术槽的替换接管，恢复原主系战术技'] : [];
  const extraGain = toSpec.replacesSlot === 'T' && fromSpec?.replacesSlot !== 'T' ? ['接管主系 [5] 战术槽（原主系 [5] 技能效果将停用）'] : [];
  return {
    kind: 'inheritance', fromId: fromSpec?.choiceId ?? null, toId: toSpec.choiceId,
    preservedHardPoints: pts, previewAtPoints: previewPts, isZeroPointPreview: pts === 0,
    lostLines: [...(fromLine && fromLine !== toLine ? [fromLine] : []), ...extraLost],
    gainedLines: [...(fromLine !== toLine ? [toLine] : []), ...extraGain],
  };
}
