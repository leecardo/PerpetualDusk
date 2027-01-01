/**
 * PerpetualDusk V4.8 · M04 (W07) Single-Source Equipment Trigger Player Copy & Restriction Evaluator
 * Spec §4.2 / §5.1 / §5.4 / W07:
 * - Pure zero-DOM source of truth shared by Item Inspection Card (「装备特效」独立框),
 *   Hover Comparison, Battle Details (「最近 30 秒（750 逻辑帧）」), Grail, Codex, and Search Aliases.
 * - Zero raw internal field names or carrier/hook enum tokens exposed to players.
 */

import {
  ELEMENT_INDEX_V4,
  type BaseKindV4,
  type CharacterBuildSpecV4,
  type ElementV4,
  type EquipmentStatPayloadV41,
} from '../contracts/index.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import type { TriggerContributionInstanceRowV48 } from '../runtime/triggerContributionWindowV48.js';
import {
  computeDodgeCarrierAvgV48,
  computeMainHandOrClawPhysAvgV48,
  computeTriggerCarrierBaseSumV48,
} from '../runtime/triggerSpatialAndCarrierV48.js';
import { formatFramesToPlayerSecondsV47 } from './terminologyAndRulesV47.js';

export type GrantedTriggerSpecV48 = NonNullable<EquipmentStatPayloadV41['grantedTrigger']>;

export interface TriggerEffectMetaZhV48 {
  readonly effectId: string;
  readonly titleZh: string;
  readonly shortBadgeZh: string;
  readonly elementZh: string;
  readonly maxTargetsZh: string;
  readonly riderEffectZh: string;
  readonly staticScalingHintZh: string;
  readonly groupCooldownNoteZh?: string;
}

const ELEMENT_ZH: Readonly<Record<ElementV4, string>> = Object.freeze({
  phys: '物理',
  fire: '火焰',
  cold: '冰霜',
  light: '闪电',
  poison: '剧毒',
  magic: '秘法',
});

const CARRIER_BASE_ZH: Readonly<Record<BaseKindV4, string>> = Object.freeze({
  W: '兵刃攻击',
  S: '法术施放',
  B: '盾牌打击/持盾',
  K: '战靴踢击',
  C: '野性兽爪变形',
});

const HOOK_CONDITION_ZH: Readonly<Record<string, string>> = Object.freeze({
  on_effective_hit: '有效命中敌人时（白名单驻场首次脉冲按 35% 效率折算）',
  on_crit: '暴击命中敌人时',
  on_block: '成功格挡攻击时',
  on_shield_broken: '护盾破碎时',
  'on_shield_broken+on_block': '护盾破碎或成功格挡时',
  on_parry: '成功招架攻击时',
  on_dodge: '成功闪避攻击时',
  on_kill: '先驱直接击杀敌人时（召唤物、分身与持续伤害跳死不触发）',
  on_ailment_catalysis: '先驱原生催化或裂斩成功结算异常时',
});

export const V48_TRIGGER_EFFECT_META_ZH: Readonly<Record<string, TriggerEffectMetaZhV48>> = Object.freeze({
  proc_arc_bolt: {
    effectId: 'proc_arc_bolt', titleZh: '跳跃电弧', shortBadgeZh: '电弧', elementZh: '闪电',
    maxTargetsZh: '最多 3 名敌人（首跳 6.5 米，跳距 4.5 米，每跳递减 20%）',
    riderEffectZh: '实际造成伤害时有 15% 概率施加 3 秒感电（受到伤害提高 10%）',
    staticScalingHintZh: '随当前攻击方式基础伤害的 35% 与闪电伤害加成（85% 继承）成长',
  },
  proc_frost_nova: {
    effectId: 'proc_frost_nova', titleZh: '寒霜新星', shortBadgeZh: '霜环', elementZh: '冰霜',
    maxTargetsZh: '命中点半径 4.5 米内最多 4 名敌人',
    riderEffectZh: '实际造成伤害时累积 45 点冰缓进度，满值施加冰缓减速',
    staticScalingHintZh: '随当前攻击方式基础伤害的 40% 与冰霜伤害加成（85% 继承）成长',
  },
  proc_holy_pulse: {
    effectId: 'proc_holy_pulse', titleZh: '圣光脉冲', shortBadgeZh: '圣光', elementZh: '秘法',
    maxTargetsZh: '前方 90° 扇形 3.8 米内最多 3 名敌人',
    riderEffectZh: '为先驱恢复 2.5% 最大生命并净除 1 层最弱负面异常（无敌人时自益仍生效）',
    staticScalingHintZh: '随当前护甲折算值与秘法伤害加成（85% 继承）成长',
  },
  rw_thunder_sky_arc: {
    effectId: 'rw_thunder_sky_arc', titleZh: '雷穹裂弧', shortBadgeZh: '雷穹', elementZh: '闪电',
    maxTargetsZh: '最多 4 名敌人（首目标 125%，后续跳跃依次为 80% / 64% / 51.2%）',
    riderEffectZh: '实际造成伤害时使目标闪电抗性降低 12 点，持续 3 秒',
    staticScalingHintZh: '随主手武器基础伤害的 50% 与闪电伤害加成（90% 继承）成长',
  },
  uniq_c1_shield_frost: {
    effectId: 'uniq_c1_shield_frost', titleZh: '凛霜护盾新星', shortBadgeZh: '霜盾', elementZh: '冰霜',
    maxTargetsZh: '周身 8 米内最多 5 名敌人',
    riderEffectZh: '实际造成伤害时施加 2 秒冰缓，并授予 12% 最大生命的寒冰护盾（持续 5 秒，同源刷新不叠加）',
    staticScalingHintZh: '随最大魔力的 30% 与冰霜伤害加成（85% 继承）成长',
    groupCooldownNoteZh: '双触发条件与同类霜盾共享 5 秒冷却',
  },
  proc_parry_riposte: {
    effectId: 'proc_parry_riposte', titleZh: '招架反击斩', shortBadgeZh: '反击斩', elementZh: '物理',
    maxTargetsZh: '前方 50° 扇形 3.6 米内最多 2 名敌人',
    riderEffectZh: '实际造成伤害时施加 1 层持续 4 秒的物理流血（总流血量为当次目标减伤前预计伤害的 50%）',
    staticScalingHintZh: '随主手兵刃或变形兽爪物理均值的 65% 与物理伤害加成（85% 继承）成长',
    groupCooldownNoteZh: '同类招架反击共享 0.6 秒冷却',
  },
  proc_dodge_shadow_dart: {
    effectId: 'proc_dodge_shadow_dart', titleZh: '影遁双毒镖', shortBadgeZh: '影毒镖', elementZh: '剧毒',
    maxTargetsZh: '最多 2 名不同敌人（各射 1 枚毒镖，不重复命中同一目标）',
    riderEffectZh: '使主动机动剩余冷却缩短 1 秒（最低降至 0 秒，不预存）',
    staticScalingHintZh: '随主手兵刃、战靴或变形兽爪底伤均值的 45% 与剧毒伤害加成（85% 继承）成长',
    groupCooldownNoteZh: '同类影毒镖共享 0.8 秒冷却',
  },
  proc_kill_soul_feast: {
    effectId: 'proc_kill_soul_feast', titleZh: '噬魂盛宴', shortBadgeZh: '噬魂', elementZh: '秘法',
    maxTargetsZh: '倒下敌人周围 3.2 米内最多 3 名邻近敌人',
    riderEffectZh: '恢复 4% 最大生命与 6% 可用最大魔力（末击无邻敌时恢复仍生效）',
    staticScalingHintZh: '附加死者最大生命的 4%（按普通/精英/首领分段封顶）并受秘法伤害加成（80% 继承）',
    groupCooldownNoteZh: '同类噬魂盛宴共享 1 秒冷却',
  },
  proc_catalysis_spore_bloom: {
    effectId: 'proc_catalysis_spore_bloom', titleZh: '双色催化孢爆', shortBadgeZh: '孢爆', elementZh: '剧毒/物理',
    maxTargetsZh: '主目标周围 3.5 米内最多 3 名敌人（主目标与至多 2 名邻敌）',
    riderEffectZh: '使命中目标在途的主异常延长 0.6 秒（每层异常仅延长 1 次，已耗尽层不复活）',
    staticScalingHintZh: '自动取剧毒或物理伤害加成较高一系（85% 继承，平局取剧毒）结算',
    groupCooldownNoteZh: '同类催化孢爆共享 1.2 秒冷却',
  },
  facet_nova_phys: { effectId: 'facet_nova_phys', titleZh: '裂钢刻面脉冲', shortBadgeZh: '裂钢刻面', elementZh: '物理', maxTargetsZh: '当前命中的 1 名目标', riderEffectZh: '无额外伴生状态', staticScalingHintZh: '受物理伤害加成（85% 继承）放大' },
  facet_nova_fire: { effectId: 'facet_nova_fire', titleZh: '焚星刻面新星', shortBadgeZh: '焚星刻面', elementZh: '火焰', maxTargetsZh: '当前命中的 1 名目标', riderEffectZh: '无额外伴生状态', staticScalingHintZh: '受火焰伤害加成（85% 继承）放大' },
  facet_nova_cold: { effectId: 'facet_nova_cold', titleZh: '凛冬刻面寒潮', shortBadgeZh: '凛冬刻面', elementZh: '冰霜', maxTargetsZh: '当前命中的 1 名目标', riderEffectZh: '无额外伴生状态', staticScalingHintZh: '受冰霜伤害加成（85% 继承）放大' },
  facet_nova_light: { effectId: 'facet_nova_light', titleZh: '雷穹刻面电涌', shortBadgeZh: '雷穹刻面', elementZh: '闪电', maxTargetsZh: '当前命中的 1 名目标', riderEffectZh: '无额外伴生状态', staticScalingHintZh: '受闪电伤害加成（85% 继承）放大' },
  facet_nova_poison: { effectId: 'facet_nova_poison', titleZh: '蚀骨刻面毒雾', shortBadgeZh: '蚀骨刻面', elementZh: '剧毒', maxTargetsZh: '当前命中的 1 名目标', riderEffectZh: '无额外伴生状态', staticScalingHintZh: '受剧毒伤害加成（85% 继承）放大' },
  facet_nova_magic: { effectId: 'facet_nova_magic', titleZh: '秘界刻面星爆', shortBadgeZh: '秘界刻面', elementZh: '秘法', maxTargetsZh: '当前命中的 1 名目标', riderEffectZh: '无额外伴生状态', staticScalingHintZh: '受秘法伤害加成（85% 继承）放大' },
});

export interface TriggerEvalContextV48 {
  readonly actor?: 'hero' | 'merc';
  readonly location?: 'bag' | 'stash' | 'hero' | 'merc';
  readonly slotDisabledUnmetReq?: boolean;
  readonly slotUnmetReasonZh?: string;
  readonly allyAuraAuthorized?: boolean;
  readonly allyDefenseAuraAuthorized?: boolean;
  readonly isSetThreePieceBonus?: boolean;
  readonly activeSetCount?: number;
  readonly itemGrantsShieldBlock?: boolean;
  readonly itemGrantsWeaponParry?: boolean;
  readonly build?: CharacterBuildSpecV4;
  readonly compiledLoadout?: CompiledLoadoutSnapshotV41 | null;
  readonly liveWorld?: SimBattleWorldV4 | null;
}

export interface GrantedTriggerPlayerCardModelV48 {
  readonly effectId: string;
  readonly effectTitleZh: string;
  readonly shortBadgeZh: string;
  readonly elementZh: string;
  readonly triggerConditionZh: string;
  readonly allowedCarriersZh: string;
  readonly damageRangeZh: string;
  readonly maxTargetsZh: string;
  readonly riderEffectZh: string;
  readonly chanceZh: string;
  readonly manaCostZh: string;
  readonly icdSecondsZh: string;
  readonly invalidReasonsZh: readonly string[];
  readonly summaryLineZh: string;
}

export function formatAllowedCarriersZhV48(bases: readonly BaseKindV4[]): string {
  if (!bases || bases.length === 0 || bases.length >= 5) return '所有攻击方式通用';
  return `仅限${bases.map((b) => CARRIER_BASE_ZH[b] ?? b).join('、')}`;
}

export function formatTriggerConditionZhV48(spec: GrantedTriggerSpecV48): string {
  const hs = spec.hooks && spec.hooks.length > 1 ? spec.hooks : [spec.hook];
  const key = hs.includes('on_shield_broken') && hs.includes('on_block')
    ? 'on_shield_broken+on_block'
    : hs[0];
  return HOOK_CONDITION_ZH[key] ?? '满足指定战斗动作条件时';
}

function fmtInt(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

function resolvePrimarySkillBaseKinds(build?: CharacterBuildSpecV4): readonly BaseKindV4[] {
  if (!build) return [];
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === build.primaryMasteryId);
  if (!pm) return [];
  const set = new Set<BaseKindV4>();
  for (const s of ['P', 'Q'] as const) {
    for (const comp of pm.slots[s]?.components ?? []) {
      if (comp.baseKind) set.add(comp.baseKind);
    }
  }
  return [...set];
}

function computeLiveCarrierB(w: SimBattleWorldV4, allowed: readonly BaseKindV4[], build?: CharacterBuildSpecV4): number {
  const priBases = resolvePrimarySkillBaseKinds(build ?? w.build).filter((b) => allowed.length === 0 || allowed.includes(b));
  const pickBase = priBases[0] ?? allowed[0] ?? 'W';
  const bMain = computeTriggerCarrierBaseSumV48(w, pickBase, 'main');
  if (pickBase === 'W' && w.hero.dualWieldWeapons) {
    const bOff = computeTriggerCarrierBaseSumV48(w, 'W', 'off');
    return bOff > 0 ? (bMain + bOff) * 0.5 : bMain;
  }
  return bMain;
}

export function computeGrantedTriggerPreMitRangeZhV48(
  spec: GrantedTriggerSpecV48,
  ctx?: TriggerEvalContextV48,
): string {
  const meta = V48_TRIGGER_EFFECT_META_ZH[spec.effectId];
  const elZh = meta?.elementZh ?? ELEMENT_ZH[spec.element] ?? '元素';
  const D = Math.max(0, spec.damageScalar);
  const w = ctx?.liveWorld;
  if (!w) {
    return `目标减伤前的预计${elZh}基础伤害 ${fmtInt(D)}（${meta?.staticScalingHintZh ?? '随属性加成成长'}）`;
  }
  const incOf = (el: ElementV4) => Math.max(0, w.hero.globalIncByElement?.[ELEMENT_INDEX_V4[el]] ?? 0);
  const B = computeLiveCarrierB(w, spec.allowedBases, ctx?.build);
  const eid = spec.effectId;
  if (eid === 'proc_arc_bolt') {
    const first = (D + 0.35 * B) * (1 + 0.85 * incOf('light'));
    return `目标减伤前的预计闪电伤害 ${fmtInt(first * 0.64)}～${fmtInt(first)}（首目标 ${fmtInt(first)}，第 3 跳 ${fmtInt(first * 0.64)}）`;
  }
  if (eid === 'rw_thunder_sky_arc') {
    const base = (D + 0.50 * B) * (1 + 0.90 * incOf('light'));
    return `目标减伤前的预计闪电伤害 ${fmtInt(base * 0.512)}～${fmtInt(base * 1.25)}（首目标 ${fmtInt(base * 1.25)}，第 4 跳 ${fmtInt(base * 0.512)}）`;
  }
  if (eid === 'proc_frost_nova') {
    const hit = (D + 0.40 * B) * (1 + 0.85 * incOf('cold'));
    return `目标减伤前的预计冰霜伤害 ${fmtInt(hit)} / 目标（基础 ${fmtInt(D)} + 攻击方式加成）`;
  }
  if (eid === 'proc_holy_pulse') {
    const armor = Math.min(50000, Math.max(0, ctx?.compiledLoadout?.liveArmor ?? w.hero.liveArmor));
    const hit = (D + 0.25 * Math.pow(armor, 0.65)) * (1 + 0.85 * incOf('magic'));
    return `目标减伤前的预计秘法伤害 ${fmtInt(hit)} / 目标（基础 ${fmtInt(D)} + 护甲折算）`;
  }
  if (eid === 'uniq_c1_shield_frost') {
    const maxMp = Math.min(20000, Math.max(0, w.hero.maxMana));
    const hit = (D + 0.30 * maxMp) * (1 + 0.85 * incOf('cold'));
    return `目标减伤前的预计冰霜伤害 ${fmtInt(hit)} / 目标（基础 ${fmtInt(D)} + 最大魔力折算）`;
  }
  if (eid === 'proc_parry_riposte') {
    const physAvg = Math.min(1200, computeMainHandOrClawPhysAvgV48(w));
    const hit = (Math.min(200, D) + 0.65 * physAvg) * (1 + 0.85 * incOf('phys'));
    return `目标减伤前的预计物理伤害 ${fmtInt(hit)} / 目标（附带 4 秒预计物理流血 ${fmtInt(Math.min(2500, hit * 0.5))}）`;
  }
  if (eid === 'proc_dodge_shadow_dart') {
    const cAvg = computeDodgeCarrierAvgV48(w);
    const hit = (Math.min(180, D) + 0.45 * cAvg) * (1 + 0.85 * incOf('poison'));
    return `目标减伤前的预计剧毒伤害 ${fmtInt(hit)} / 枚（双镖至多 2 名目标）`;
  }
  if (eid === 'proc_kill_soul_feast') {
    const mInc = 1 + 0.80 * incOf('magic');
    const lo = (Math.min(220, D) + 0.04 * 4000) * mInc;
    const hi = (Math.min(220, D) + 0.04 * 20000) * mInc;
    return `目标减伤前的预计秘法伤害 ${fmtInt(lo)}～${fmtInt(hi)} / 目标（按普通至首领生命上限封顶折算）`;
  }
  if (eid === 'proc_catalysis_spore_bloom') {
    const iPois = incOf('poison');
    const iPhys = incOf('phys');
    const elemWord = iPhys > iPois ? '物理' : '剧毒';
    const hit = Math.min(260, D) * (1 + 0.85 * Math.max(iPois, iPhys));
    return `目标减伤前的预计${elemWord}伤害 ${fmtInt(hit)} / 目标（当前按较高增伤走${elemWord}系）`;
  }
  const generic = D * (1 + 0.85 * incOf(spec.element));
  return `目标减伤前的预计${elZh}伤害 ${fmtInt(generic)} / 目标`;
}

export function diagnoseGrantedTriggerInvalidReasonsZhV48(
  spec: GrantedTriggerSpecV48,
  ctx?: TriggerEvalContextV48,
): readonly string[] {
  if (!ctx) return [];
  const reasons: string[] = [];
  const isMerc = ctx.actor === 'merc' || ctx.location === 'merc';
  if (isMerc) {
    if (ctx.allyDefenseAuraAuthorized && !ctx.allyAuraAuthorized) {
      reasons.push('随从穿戴仅向先驱共享防御光环，不授予此装备触发特效');
    } else if (!ctx.allyAuraAuthorized) {
      reasons.push('随从穿戴未获协同光环授权，此装备触发特效不会对先驱生效');
    }
    return reasons;
  }
  if (ctx.slotDisabledUnmetReq) {
    reasons.push(ctx.slotUnmetReasonZh || '当前装备因等级或属性未达标处于失活状态，特效暂不生效');
  }
  if (ctx.isSetThreePieceBonus && (ctx.activeSetCount ?? 0) < 3) {
    reasons.push(`需穿戴并激活全部 3 件套装部件后生效（当前已生效 ${ctx.activeSetCount ?? 0}/3 件）`);
  }
  const build = ctx.build ?? ctx.liveWorld?.build;
  const priBases = resolvePrimarySkillBaseKinds(build);
  const hs = spec.hooks && spec.hooks.length > 0 ? spec.hooks : [spec.hook];
  const isOffenseHook = hs.some((h) => h === 'on_effective_hit' || h === 'on_crit' || h === 'on_kill' || h === 'on_ailment_catalysis');
  if (isOffenseHook && priBases.length > 0 && spec.allowedBases.length > 0 && spec.allowedBases.length < 5) {
    const anyMatch = priBases.some((b) => spec.allowedBases.includes(b));
    if (!anyMatch) {
      reasons.push(`当前专精主攻技能的攻击方式不匹配（此特效${formatAllowedCarriersZhV48(spec.allowedBases)}）`);
    }
  }
  const snap = ctx.compiledLoadout;
  const w = ctx.liveWorld;
  if (hs.length === 1 && hs[0] === 'on_block') {
    const blk = Math.max(snap?.offHandCarrier?.blockChance ?? 0, w?.hero.shieldBlockChance ?? 0);
    if (blk <= 0 && !ctx.itemGrantsShieldBlock) {
      reasons.push('当前未装备格挡护盾（格挡率 0%），无法触发格挡特效');
    }
  }
  if (hs.includes('on_parry')) {
    const par = Math.max(snap?.weaponParryChance ?? 0, w?.hero.weaponParryChance ?? 0);
    if (par <= 0 && !ctx.itemGrantsWeaponParry) {
      reasons.push('当前武器招架率为 0%，需搭配招架兵刃或招架专精才能触发');
    }
  }
  if (hs.includes('on_dodge') && snap && snap.dodgeChance <= 0 && (w?.hero.dodgeChance ?? 0) <= 0) {
    reasons.push('当前闪避率为 0%，无法触发闪避特效');
  }
  if (w && spec.independentManaCost > 0) {
    const redPct = w.hero.combatEffects?.triggerManaCostReductionPct ?? 0;
    const effCost = spec.independentManaCost * Math.max(0, 1 - redPct / 100);
    if (w.hero.mana - effCost < (w.hero.manaTacticalFloor ?? 0)) {
      reasons.push('当前可用魔力低于战术保留线，实战中将暂缓支付并跳过触发');
    }
  }
  return reasons;
}

export function describeGrantedTriggerForPlayerV48(
  spec: GrantedTriggerSpecV48,
  ctx?: TriggerEvalContextV48,
): GrantedTriggerPlayerCardModelV48 {
  const meta = V48_TRIGGER_EFFECT_META_ZH[spec.effectId];
  const elZh = meta?.elementZh ?? ELEMENT_ZH[spec.element] ?? '元素';
  const effectTitleZh = meta?.titleZh ?? `${elZh}触发脉冲`;
  const shortBadgeZh = meta?.shortBadgeZh ?? effectTitleZh;
  const triggerConditionZh = formatTriggerConditionZhV48(spec);
  const allowedCarriersZh = formatAllowedCarriersZhV48(spec.allowedBases);
  const damageRangeZh = computeGrantedTriggerPreMitRangeZhV48(spec, ctx);
  const maxTargetsZh = meta?.maxTargetsZh ?? '当前命中的 1 名目标';
  const riderEffectZh = meta?.riderEffectZh ?? '无额外伴生效果';
  const chancePct = Math.round(Math.min(1, Math.max(0, spec.baseChance)) * 100);
  const chanceZh = `${chancePct}%`;
  const redPct = ctx?.liveWorld?.hero.combatEffects?.triggerManaCostReductionPct ?? 0;
  const effCost = spec.independentManaCost * Math.max(0, 1 - redPct / 100);
  const manaCostZh = spec.independentManaCost <= 0
    ? '无魔力消耗'
    : redPct > 0
      ? `实际 ${Number(effCost.toFixed(1))} 点魔力（基础 ${spec.independentManaCost} 点）`
      : `${spec.independentManaCost} 点魔力`;
  const baseIcdSec = formatFramesToPlayerSecondsV47(spec.personalIcdFrames);
  const icdSecondsZh = meta?.groupCooldownNoteZh ? `${baseIcdSec}（${meta.groupCooldownNoteZh}）` : baseIcdSec;
  const invalidReasonsZh = diagnoseGrantedTriggerInvalidReasonsZhV48(spec, ctx);
  const carrierSuffix = spec.allowedBases.length > 0 && spec.allowedBases.length < 5 ? ` · ${allowedCarriersZh}` : '';
  const summaryLineZh = `装备特效【${effectTitleZh}】：${triggerConditionZh.replace(/（.*?）/g, '')}，${chanceZh} 概率释放（基础税前${elZh}伤害 ${fmtInt(spec.damageScalar)}，${maxTargetsZh.split('（')[0]}，${spec.independentManaCost > 0 ? `耗魔 ${spec.independentManaCost} 点` : '零耗魔'}，触发冷却 ${baseIcdSec}${carrierSuffix}）`;
  return {
    effectId: spec.effectId,
    effectTitleZh,
    shortBadgeZh,
    elementZh: elZh,
    triggerConditionZh,
    allowedCarriersZh,
    damageRangeZh,
    maxTargetsZh,
    riderEffectZh,
    chanceZh,
    manaCostZh,
    icdSecondsZh,
    invalidReasonsZh,
    summaryLineZh,
  };
}

export function formatGrantedTriggerSummaryLineZhV48(spec: GrantedTriggerSpecV48): string {
  return describeGrantedTriggerForPlayerV48(spec).summaryLineZh;
}

export function formatTriggerRateOrNoSampleZhV48(numerator: number, denominator: number | null | undefined): string {
  if (denominator === null || denominator === undefined || !(denominator > 0)) return '暂无样本';
  const pct = Math.min(100, Math.max(0, (numerator / denominator) * 100));
  return `${pct.toFixed(1)}%`;
}

export function resolveTriggerInstanceDisplayTitleZhV48(row: Pick<TriggerContributionInstanceRowV48, 'triggerId' | 'effectId' | 'currentlyEquipped' | 'labelSnapshot'>): string {
  const meta = V48_TRIGGER_EFFECT_META_ZH[row.effectId];
  const effName = meta?.titleZh ?? '装备触发特效';
  const srcName = row.labelSnapshot?.sourceNameZh;
  const slotHint = row.labelSnapshot?.slotOrOriginZh ? `（${row.labelSnapshot.slotOrOriginZh}）` : '';
  const baseTitle = srcName
    ? `《${srcName}》${slotHint} · 【${effName}】`
    : row.triggerId.startsWith('hero:set3:')
      ? `套装三件奖励 · 【${effName}】`
      : row.triggerId.startsWith('hero:satchel:')
        ? `圣物匣契物 · 【${effName}】`
        : row.triggerId.startsWith('hero:mercAura:')
          ? `随从协同光环 · 【${effName}】`
          : `在身装备 · 【${effName}】`;
  return row.currentlyEquipped ? baseTitle : `${baseTitle}（已卸下 · 窗口余留）`;
}
