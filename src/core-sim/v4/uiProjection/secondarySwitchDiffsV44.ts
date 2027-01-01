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
  limited_chain_bonus: '连锁弹射次数上限', cd_recovery: '主动技能冷却恢复速度',
  charge_retain_rate: '二阶资源保留率', field_period_speed: '自然领域触发间隔缩短',
});

const pct1 = (v: number) => `${Number((v * 100).toFixed(1))}%`;

export function formatFieldTargetKindsZhV49(kinds: readonly string[]): string {
  const set = new Set(kinds);
  const parts: string[] = [];
  if (set.has('orbit')) parts.push('星轨');
  if (set.has('hammer')) parts.push('祝锤');
  if (set.has('sentry') && set.has('mine')) parts.push('哨卫与地雷');
  else {
    if (set.has('sentry')) parts.push('哨卫');
    if (set.has('mine')) parts.push('地雷');
    if (set.has('trap')) parts.push('陷阱');
  }
  if (set.has('field_hit') || set.has('field_dot') || set.has('delayed_sigil')) parts.push('领域');
  if (parts.length === 0) return '持续技能';
  return parts.length === 2 && !parts[0].includes('与') && !parts[1].includes('与')
    ? `${parts[0]}与${parts[1]}`
    : parts.join('、');
}

function pushResonanceOffenseLines(prof: EvaluatedResonanceProfileV44, lines: string[]): void {
  if (prof.resonanceIncDamage > 0) lines.push(`全技能基础增伤 +${pct1(prof.resonanceIncDamage)}`);
  for (let i = 0; i < V4_ELEMENTS.length; i++) {
    if (prof.resonanceIncByElement[i] > 0) lines.push(`${ELEM_ZH_V44[V4_ELEMENTS[i]]}伤害 +${pct1(prof.resonanceIncByElement[i])}`);
  }
  if (prof.resonanceFieldPulseMult > 1) {
    lines.push(`${formatFieldTargetKindsZhV49(prof.resonanceFieldTargetKinds)}伤害 +${pct1(prof.resonanceFieldPulseMult - 1)}`);
  }
  if (prof.resonanceFieldPeriodBonus > 0) lines.push(`自然领域触发间隔缩短 ${pct1(prof.resonanceFieldPeriodBonus)}`);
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
  if (prof.resonanceUnitIasPct > 0) lines.push(`召唤同伴攻击速度 +${Math.round(prof.resonanceUnitIasPct)}%`);
  if (prof.resonanceFcrPct > 0) lines.push(`施法速度 +${Math.round(prof.resonanceFcrPct)}%`);
  if (prof.resonanceIasPct > 0) lines.push(`攻击速度 +${Math.round(prof.resonanceIasPct)}%`);
  if (prof.resonanceDeployPct > 0) lines.push(`机关部署速度 +${Math.round(prof.resonanceDeployPct)}%`);
  if (prof.resonanceCooldownRecoveryBonus > 0) lines.push(`主动技能冷却恢复速度 +${pct1(prof.resonanceCooldownRecoveryBonus)}`);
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

import { INHERITED_T_REPLACEMENT_METAS_V44, computeReplacedTacticalCooldownFramesV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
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
    return `伤害转元素：${fromZh} → ${toZh}（转化率 ${pct1(ratioSum)}，与装备转伤合计上限 100%）`;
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
  return `属性折算：${inZh} ${xVal} → ${outZh} ${rawOut}${effNote}`;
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
  if (spec.replacesSlot === 'T') return '主动·替换 [5] 号技能';
  if (spec.choiceId === '2a_inh_undead') return '常驻·自动召唤伙伴';
  if (spec.grantsSecondResource) return '常驻·自动蓄能增伤';
  const passiveIds = ['1a_inh_enchant', '1b_inh_enchant', '1a_inh_mana_shield', '5a_inh_blessing', '2a_inh_bone_ward', '3b_inh_entropy_shield', '5b_inh_bastion', '8b_inh_stout_hide', '4b_inh_last_stand', 'exp5_inh_bastion', 'exp4_inh_oath'];
  return passiveIds.includes(spec.choiceId) || ['5c_inh_cleansing_aura', '5c_inh_wrath_aura', '6c_inh_fade_ward'].includes(spec.choiceId)
    ? '常驻·自动维持' : '被动·攻击自动触发';
}

const inheritanceActionsZh: Readonly<Record<string, string>> = {
  '1b_inh_bipolar': '切换冰火极性', '2b_inh_toxin_extract': '提取毒素造成爆发伤害',
  '2c_inh_hex_transfer': '转移诅咒', '3b_inh_gravity': '用引力聚拢敌人',
  '5b_inh_shield_art': '发动盾击', '5c_inh_sanctuary_vow': '展开守护圣域',
  '6b_inh_boot_art': '踢击敌人', '7a_inh_skirmish_step': '发动游击步法', '7b_inh_throw_skill': '投掷武器攻击敌人',
  '1a_inh_mana_shield': '受击时消耗魔力，抵消部分伤害',
  '2a_inh_undead': '自动召唤亡灵伙伴，协助你攻击敌人',
  '5b_inh_bastion': '开战时获得护盾并提高格挡率',
  '5c_inh_cleansing_aura': '自动维持净世光环，持续保护队伍',
  '5c_inh_wrath_aura': '自动维持冲击光环，周期性伤害周围敌人',
  '6c_inh_fade_ward': '自动维持影散护体，减轻受到的伤害',
  '6c_inh_shadow_clone': '影分身模仿你的直接命中，追加一次攻击',
  '2b_inh_corpse_explosion': '自动引爆遗骸，对周围敌人造成伤害',
  '2b_inh_venom': '定期给敌人施毒，持续造成伤害',
  '2c_inh_auto_hex': '定期对敌人施加诅咒', '7a_inh_prey_mark': '定期标记猎物，强化后续攻击',
  '8c_inh_pack_mend': '定期为兽群恢复生命', '8c_inh_focus_order': '定期指挥伙伴集中攻击同一目标',
};

export function describeInheritancePlainMechanismZhV48(
  spec: InheritanceOptionSpecV4, effLv = 1, tier: 1 | 5 | 10 | 15 = 1, hardT = 0, cdFramesOverride?: number | null,
): string {
  const id = spec.choiceId;
  const action = inheritanceActionsZh[id];
  const meta = spec.replacesSlot === 'T' ? INHERITED_T_REPLACEMENT_METAS_V44[id] : undefined;
  if (meta) {
    const seconds = ((cdFramesOverride ?? computeReplacedTacticalCooldownFramesV44(meta.baseCooldownFrames, 0, hardT, id)) / 25).toFixed(1);
    const bonus = computeReplacedTacticalSlotModifiersV44(hardT).tacticalHardMult;
    return `按 [5] ${action ?? spec.label}，消耗 ${meta.manaCost} 点魔力，冷却 ${seconds} 秒${bonus > 1 ? `，原技能投入使威力提高 ${pct1(bonus - 1)}` : ''}`;
  }
  if (spec.grantsSecondResource) return '借用副职业的资源，每秒自动蓄能，最多额外造成 42% 伤害';
  if (action) return action;
  if (id.endsWith('_enchant')) return `自动为武器或法术附加${id.startsWith('1a') ? '雷电' : '元素'}伤害`;
  if (classifyInheritanceFormLabelZhV44(spec) === '常驻·自动维持') return `开战时自动获得「${spec.label}」的护盾保护`;
  if (['3a_inh_orbit_body', '5a_inh_hammers', '5a_inh_sanctum', '6a_inh_sentry', '6a_inh_ambush_mine', '6a_inh_blade_trap', '8a_inh_cataclysm', '8a_inh_carrier_field', 'exp5_inh_array', 'exp8_inh_storm'].includes(id)) {
    return `自动维持「${spec.label}」，持续攻击范围内的敌人`;
  }
  return `攻击命中时自动触发「${spec.label}」，按 ${effLv} 级、${tier} 点档位追加打击`;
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
  const plainMech = describeInheritancePlainMechanismZhV48(spec, effLv, tier, hardT);
  return `${form}：${spec.label} · ${plainMech}（当前 ${effLv} 级 · ${tier}点档位 · 强度 ${factor}×）`;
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
  const extraLost = fromSpec?.replacesSlot === 'T' && toSpec.replacesSlot !== 'T' ? ['恢复原来的 [5] 号技能'] : [];
  const extraGain = toSpec.replacesSlot === 'T' && fromSpec?.replacesSlot !== 'T' ? ['替换 [5] 号技能，原技能暂时停用'] : [];
  return {
    kind: 'inheritance', fromId: fromSpec?.choiceId ?? null, toId: toSpec.choiceId,
    preservedHardPoints: pts, previewAtPoints: previewPts, isZeroPointPreview: pts === 0,
    lostLines: [...(fromLine && fromLine !== toLine ? [fromLine] : []), ...extraLost],
    gainedLines: [...(fromLine !== toLine ? [toLine] : []), ...extraGain],
  };
}
