/**
 * PerpetualDusk V4.6 (M02) · Aggregated V4.6 Anti-DoT Defense & Tri-Mastery (`2C` / `5C` / `6C`)
 * Loadout Stats Helper (Pure Zero-DOM).
 * Keeps `loadoutAggregatorV41.ts` and `v41BridgeCombatProjectionV4.ts` concise and well under 24 KB.
 */

import type { EquipmentStatPayloadV41, Vec6 } from '../contracts/index.js';
import type { DotKindV42 } from '../hostSession/monsterEcologyAndResistV42.js';

export interface CompiledV46LoadoutStats {
  readonly gearDotMitigationRatio: number;
  readonly dotDurationRedRatio: number;
  readonly dotDurationRedByKind: Readonly<Record<DotKindV42, number>>;
  readonly frostbiteSlowRedRatio: number;
  readonly frostbiteManaRedRatio: number;
  readonly curseResistRatio: number;
  readonly overcapRegenPer4Pts: number;
  readonly overcapRegenApplied: number;
  readonly fourElemOvercapPoints: number;
  readonly chillImmune: boolean;
  readonly maxBleedStacksDelta: number;
  readonly burnArmorMeltMult: number;
  readonly potionPoisonPenaltyMult: number;
  readonly blockGrazeStatusMult: number;
  readonly splashAndGrazeStatusMult: number;
  readonly bleedActionAmpImmuneOnFade: boolean;
  readonly extraWaveCleanseHeroAndMerc: number;
  readonly onHitAutoCleanseDotChance: number;
  readonly allyDefenseAuraAuthorized: boolean;
  readonly cursePotencyPct: number;
  readonly curseDurationPct: number;
  readonly hexBossEffectivenessBonus: number;
  readonly hexDualBrandWeave: boolean;
  readonly hexTransferenceCdRedPct: number;
  readonly hexTransferenceShieldMult: number;
  readonly hexPerCurseAilmentIncPct: number;
  readonly hexWeakenExtraEnemyDotRedPct: number;
  readonly hexQCostRedPct: number;
  readonly auraEffectPct: number;
  readonly hymnTExtraManaRestorePct: number;
  readonly hymnPerAuraFlatLightFire: number;
  readonly shadowCloneDamageInc: number;
  readonly fadeConversionAffixPct: number;
  readonly fadePhysDrCapBonusPct: number;
  readonly crimsonArteryAutoPoisonOnBleed: boolean;
}

export interface MutableV46Accum {
  dotMitPctPts: number;
  dotDurRedPctPts: number;
  poisonDurRedPctPts: number;
  bleedDurRedPctPts: number;
  burnDurRedPctPts: number;
  frostbiteDurRedPctPts: number;
  frostbiteSlowRedPctPts: number;
  frostbiteManaRedPctPts: number;
  curseResPctPts: number;
  overcapRegenPer4Pts: number;
  chillImmune: boolean;
  maxBleedStacksDelta: number;
  burnArmorMeltMult: number;
  potionPoisonPenaltyMult: number;
  blockGrazeStatusMult: number;
  splashAndGrazeStatusMult: number;
  bleedActionAmpImmuneOnFade: boolean;
  extraWaveCleanseHeroAndMerc: number;
  onHitAutoCleanseDotChance: number;
  allyDefenseAuraAuthorized: boolean;
  cursePotencyPct: number;
  curseDurationPct: number;
  hexBossEffectivenessBonus: number;
  hexDualBrandWeave: boolean;
  hexTransferenceCdRedPct: number;
  hexTransferenceShieldMult: number;
  hexPerCurseAilmentIncPct: number;
  hexWeakenExtraEnemyDotRedPct: number;
  hexQCostRedPct: number;
  auraEffectPct: number;
  hymnTExtraManaRestorePct: number;
  hymnPerAuraFlatLightFire: number;
  shadowCloneDamageInc: number;
  fadeConversionAffixPct: number;
  fadePhysDrCapBonusPct: number;
  crimsonArteryAutoPoisonOnBleed: boolean;
}

export function createEmptyV46Accum(): MutableV46Accum {
  return {
    dotMitPctPts: 0,
    dotDurRedPctPts: 0,
    poisonDurRedPctPts: 0,
    bleedDurRedPctPts: 0,
    burnDurRedPctPts: 0,
    frostbiteDurRedPctPts: 0,
    frostbiteSlowRedPctPts: 0,
    frostbiteManaRedPctPts: 0,
    curseResPctPts: 0,
    overcapRegenPer4Pts: 0,
    chillImmune: false,
    maxBleedStacksDelta: 0,
    burnArmorMeltMult: 1.0,
    potionPoisonPenaltyMult: 1.0,
    blockGrazeStatusMult: 1.0,
    splashAndGrazeStatusMult: 1.0,
    bleedActionAmpImmuneOnFade: false,
    extraWaveCleanseHeroAndMerc: 0,
    onHitAutoCleanseDotChance: 0,
    allyDefenseAuraAuthorized: false,
    cursePotencyPct: 0,
    curseDurationPct: 0,
    hexBossEffectivenessBonus: 0,
    hexDualBrandWeave: false,
    hexTransferenceCdRedPct: 0,
    hexTransferenceShieldMult: 1.0,
    hexPerCurseAilmentIncPct: 0,
    hexWeakenExtraEnemyDotRedPct: 0,
    hexQCostRedPct: 0,
    auraEffectPct: 0,
    hymnTExtraManaRestorePct: 0,
    hymnPerAuraFlatLightFire: 0,
    shadowCloneDamageInc: 0,
    fadeConversionAffixPct: 0,
    fadePhysDrCapBonusPct: 0,
    crimsonArteryAutoPoisonOnBleed: false,
  };
}

function toPctPts(v: number | undefined): number {
  if (!v) return 0;
  return v > 0 && v < 1 ? v * 100 : v;
}

export function absorbV46PayloadIntoAccum(acc: MutableV46Accum, p: EquipmentStatPayloadV41): void {
  acc.dotMitPctPts += toPctPts(p.dotMitigationPct);
  acc.dotDurRedPctPts += toPctPts(p.dotDurationRedPct);
  acc.poisonDurRedPctPts += toPctPts(p.poisonDurationRedPct);
  acc.bleedDurRedPctPts += toPctPts(p.bleedDurationRedPct);
  acc.burnDurRedPctPts += toPctPts(p.burnDurationRedPct);
  acc.frostbiteDurRedPctPts += toPctPts(p.frostbiteDurationRedPct);
  acc.frostbiteSlowRedPctPts += toPctPts(p.frostbiteSlowRedPct);
  acc.frostbiteManaRedPctPts += toPctPts(p.frostbiteManaRedPct);
  acc.curseResPctPts += toPctPts(p.curseResistPct);
  acc.overcapRegenPer4Pts += p.overcapRegenPer4Pts ?? 0;
  if (p.chillImmune) acc.chillImmune = true;
  acc.maxBleedStacksDelta += p.maxBleedStacksDelta ?? 0;
  if (p.burnArmorMeltMult !== undefined) acc.burnArmorMeltMult = Math.min(acc.burnArmorMeltMult, p.burnArmorMeltMult);
  if (p.potionPoisonPenaltyMult !== undefined) {
    acc.potionPoisonPenaltyMult = Math.min(acc.potionPoisonPenaltyMult, p.potionPoisonPenaltyMult);
  }
  if (p.blockGrazeStatusMult !== undefined) acc.blockGrazeStatusMult *= p.blockGrazeStatusMult;
  if (p.splashAndGrazeStatusMult !== undefined) acc.splashAndGrazeStatusMult *= p.splashAndGrazeStatusMult;
  if (p.bleedActionAmpImmuneOnFade) acc.bleedActionAmpImmuneOnFade = true;
  acc.extraWaveCleanseHeroAndMerc += p.extraWaveCleanseHeroAndMerc ?? 0;
  acc.onHitAutoCleanseDotChance = Math.max(acc.onHitAutoCleanseDotChance, p.onHitAutoCleanseDotChance ?? 0);
  if (p.allyDefenseAuraAuthorized) acc.allyDefenseAuraAuthorized = true;

  acc.cursePotencyPct += p.cursePotencyPct ?? 0;
  acc.curseDurationPct += p.curseDurationPct ?? 0;
  acc.hexBossEffectivenessBonus += p.hexBossEffectivenessBonus ?? 0;
  if (p.hexDualBrandWeave) acc.hexDualBrandWeave = true;
  acc.hexTransferenceCdRedPct += p.hexTransferenceCdRedPct ?? 0;
  if (p.hexTransferenceShieldMult !== undefined) {
    acc.hexTransferenceShieldMult = Math.max(acc.hexTransferenceShieldMult, p.hexTransferenceShieldMult);
  }
  acc.hexPerCurseAilmentIncPct += p.hexPerCurseAilmentIncPct ?? 0;
  acc.hexWeakenExtraEnemyDotRedPct += p.hexWeakenExtraEnemyDotRedPct ?? 0;
  acc.hexQCostRedPct += p.hexQCostRedPct ?? 0;
  acc.auraEffectPct += p.auraEffectPct ?? 0;
  acc.hymnTExtraManaRestorePct += p.hymnTExtraManaRestorePct ?? 0;
  acc.hymnPerAuraFlatLightFire += p.hymnPerAuraFlatLightFire ?? 0;
  acc.shadowCloneDamageInc += p.shadowCloneDamageInc ?? 0;
  acc.fadeConversionAffixPct += p.fadeConversionAffixPct ?? 0;
  acc.fadePhysDrCapBonusPct += p.fadePhysDrCapBonusPct ?? 0;
  if (p.crimsonArteryAutoPoisonOnBleed) acc.crimsonArteryAutoPoisonOnBleed = true;
}

export function finalizeV46LoadoutStats(params: {
  readonly acc: MutableV46Accum;
  readonly rawRes: Vec6;
  readonly diffPen: number;
  readonly maxResCaps: Vec6;
}): CompiledV46LoadoutStats {
  const { acc, rawRes, diffPen, maxResCaps } = params;
  // Four-element effective uncapped resistance overcap sum (fire, cold, light, poison: indices 1..4)
  let fourElemOvercapPoints = 0;
  for (let i = 1; i <= 4; i++) {
    const uncappedEff = rawRes[i] + diffPen;
    if (uncappedEff > maxResCaps[i]) fourElemOvercapPoints += uncappedEff - maxResCaps[i];
  }
  const overcapRegenApplied = acc.overcapRegenPer4Pts > 0
    ? Math.min(36, Number((Math.floor(fourElemOvercapPoints / 4) * acc.overcapRegenPer4Pts).toFixed(2)))
    : 0;
  const baseDur = Math.min(0.75, Math.max(0, acc.dotDurRedPctPts / 100));
  const dotDurationRedByKind: Readonly<Record<DotKindV42, number>> = Object.freeze({
    poison: Math.min(0.75, baseDur + acc.poisonDurRedPctPts / 100),
    bleed: Math.min(0.75, baseDur + acc.bleedDurRedPctPts / 100),
    burn: Math.min(0.75, baseDur + acc.burnDurRedPctPts / 100),
    frostbite: Math.min(0.75, baseDur + acc.frostbiteDurRedPctPts / 100),
  });

  return Object.freeze({
    gearDotMitigationRatio: Math.min(0.65, Math.max(0, acc.dotMitPctPts / 100)),
    dotDurationRedRatio: baseDur,
    dotDurationRedByKind,
    frostbiteSlowRedRatio: Math.min(1, Math.max(0, acc.frostbiteSlowRedPctPts / 100)),
    frostbiteManaRedRatio: Math.min(1, Math.max(0, acc.frostbiteManaRedPctPts / 100)),
    curseResistRatio: Math.min(0.70, Math.max(0, acc.curseResPctPts / 100 + baseDur)),
    overcapRegenPer4Pts: acc.overcapRegenPer4Pts,
    overcapRegenApplied,
    fourElemOvercapPoints,
    chillImmune: acc.chillImmune,
    maxBleedStacksDelta: acc.maxBleedStacksDelta,
    burnArmorMeltMult: acc.burnArmorMeltMult,
    potionPoisonPenaltyMult: acc.potionPoisonPenaltyMult,
    blockGrazeStatusMult: acc.blockGrazeStatusMult * acc.splashAndGrazeStatusMult,
    splashAndGrazeStatusMult: acc.splashAndGrazeStatusMult,
    bleedActionAmpImmuneOnFade: acc.bleedActionAmpImmuneOnFade,
    extraWaveCleanseHeroAndMerc: acc.extraWaveCleanseHeroAndMerc,
    onHitAutoCleanseDotChance: acc.onHitAutoCleanseDotChance,
    allyDefenseAuraAuthorized: acc.allyDefenseAuraAuthorized,
    cursePotencyPct: acc.cursePotencyPct,
    curseDurationPct: acc.curseDurationPct,
    hexBossEffectivenessBonus: acc.hexBossEffectivenessBonus,
    hexDualBrandWeave: acc.hexDualBrandWeave,
    hexTransferenceCdRedPct: acc.hexTransferenceCdRedPct,
    hexTransferenceShieldMult: acc.hexTransferenceShieldMult,
    hexPerCurseAilmentIncPct: acc.hexPerCurseAilmentIncPct,
    hexWeakenExtraEnemyDotRedPct: acc.hexWeakenExtraEnemyDotRedPct,
    hexQCostRedPct: acc.hexQCostRedPct,
    auraEffectPct: acc.auraEffectPct,
    hymnTExtraManaRestorePct: acc.hymnTExtraManaRestorePct,
    hymnPerAuraFlatLightFire: acc.hymnPerAuraFlatLightFire,
    shadowCloneDamageInc: acc.shadowCloneDamageInc,
    fadeConversionAffixPct: acc.fadeConversionAffixPct,
    fadePhysDrCapBonusPct: acc.fadePhysDrCapBonusPct,
    crimsonArteryAutoPoisonOnBleed: acc.crimsonArteryAutoPoisonOnBleed,
  });
}

export function projectV46StatsOntoHeroStats(st: Record<string, any>, v46: CompiledV46LoadoutStats): void {
  st.v46_gear_dot_mitigation = v46.gearDotMitigationRatio;
  st.v46_dot_duration_red = v46.dotDurationRedRatio;
  st.v46_dot_duration_red_by_kind = v46.dotDurationRedByKind;
  st.v46_frostbite_slow_red = v46.frostbiteSlowRedRatio;
  st.v46_frostbite_mana_red = v46.frostbiteManaRedRatio;
  st.v46_curse_resist = v46.curseResistRatio;
  st.v46_chill_immune = v46.chillImmune;
  st.v46_max_bleed_stacks_delta = v46.maxBleedStacksDelta;
  st.v46_burn_armor_melt_mult = v46.burnArmorMeltMult;
  st.v46_potion_poison_penalty_mult = v46.potionPoisonPenaltyMult;
  st.v46_block_graze_status_mult = v46.blockGrazeStatusMult;
  st.v46_splash_graze_status_mult = v46.splashAndGrazeStatusMult;
  st.v46_overcap_regen_applied = v46.overcapRegenApplied;
  st.v46_curse_potency_pct = v46.cursePotencyPct;
  st.v46_curse_duration_pct = v46.curseDurationPct;
  st.v46_aura_effect_pct = v46.auraEffectPct;
  st.v46_shadow_clone_dmg_inc = v46.shadowCloneDamageInc;
  st.v46_fade_conv_affix_pct = v46.fadeConversionAffixPct;
  st.v46_on_hit_cleanse_chance = v46.onHitAutoCleanseDotChance;
  st.v46_extra_wave_cleanse = v46.extraWaveCleanseHeroAndMerc;
  st.v46_bleed_amp_immune_on_fade = v46.bleedActionAmpImmuneOnFade;
  st.v46_ally_defense_aura = v46.allyDefenseAuraAuthorized;
}

export function formatV46PayloadLinesZh(p?: EquipmentStatPayloadV41 | null): string[] {
  if (!p) return [];
  const out: string[] = [];
  const pct = (v: number) => Math.round(v > 0 && v < 1 ? v * 100 : v);
  if (p.dotMitigationPct) out.push(`持续伤害承受降低 -${pct(p.dotMitigationPct)}%`);
  if (p.dotDurationRedPct) out.push(`承受敌方诅咒与持续异常时间缩短 -${pct(p.dotDurationRedPct)}%`);
  if (p.bleedDurationRedPct && p.bleedDurationRedPct === p.poisonDurationRedPct) {
    out.push(`流血与剧毒持续时间缩短 -${pct(p.bleedDurationRedPct)}%`);
  } else {
    if (p.poisonDurationRedPct) out.push(`剧毒持续时间缩短 -${pct(p.poisonDurationRedPct)}%`);
    if (p.bleedDurationRedPct) out.push(`流血持续时间缩短 -${pct(p.bleedDurationRedPct)}%`);
  }
  if (p.burnDurationRedPct) out.push(`灼烧持续时间缩短 -${pct(p.burnDurationRedPct)}%`);
  if (p.frostbiteDurationRedPct) out.push(`霜蚀持续时间缩短 -${pct(p.frostbiteDurationRedPct)}%`);
  if (p.frostbiteSlowRedPct && p.frostbiteSlowRedPct === p.frostbiteManaRedPct) {
    out.push(`霜蚀减速与回蓝惩罚降低 -${pct(p.frostbiteSlowRedPct)}%`);
  } else {
    if (p.frostbiteSlowRedPct) out.push(`霜蚀动作减速降低 -${pct(p.frostbiteSlowRedPct)}%`);
    if (p.frostbiteManaRedPct) out.push(`霜蚀回蓝惩罚降低 -${pct(p.frostbiteManaRedPct)}%`);
  }
  if (p.curseResistPct) out.push(`敌方诅咒时长与减抗幅度降低 -${pct(p.curseResistPct)}%`);
  if (p.overcapRegenPer4Pts) out.push(`每 4 点四系溢出抗性提供 +${p.overcapRegenPer4Pts.toFixed(2)}/秒 生命回复（上限 +36/秒）`);
  if (p.chillImmune) out.push(`免疫霜蚀动作减速（不免冰伤与回蓝惩罚）`);
  if (p.maxBleedStacksDelta) out.push(`承受流血最大叠层上限 ${p.maxBleedStacksDelta > 0 ? '+' : ''}${p.maxBleedStacksDelta}`);
  if (p.burnArmorMeltMult !== undefined && p.burnArmorMeltMult < 1) out.push(`灼烧熔甲惩罚降低 -${Math.round((1 - p.burnArmorMeltMult) * 100)}%`);
  if (p.potionPoisonPenaltyMult !== undefined && p.potionPoisonPenaltyMult < 1) out.push(`腰带药水受剧毒减疗惩罚降低 -${Math.round((1 - p.potionPoisonPenaltyMult) * 100)}%`);
  if (p.blockGrazeStatusMult !== undefined && p.blockGrazeStatusMult < 1) out.push(`格挡擦伤挂载异常概率降低 -${Math.round((1 - p.blockGrazeStatusMult) * 100)}%`);
  if (p.splashAndGrazeStatusMult !== undefined && p.splashAndGrazeStatusMult < 1) out.push(`穿排与格挡擦伤异常挂载率降低 -${Math.round((1 - p.splashAndGrazeStatusMult) * 100)}%`);
  if (p.bleedActionAmpImmuneOnFade) out.push(`【影散】激活期间免疫流血攻击动作增幅`);
  if (p.extraWaveCleanseHeroAndMerc) out.push(`波次切换为英雄与佣兵各额外净化 ${p.extraWaveCleanseHeroAndMerc} 层最危险 DoT`);
  if (p.onHitAutoCleanseDotChance) out.push(`受击 ${Math.round(p.onHitAutoCleanseDotChance * 100)}% 概率自动净化 1 层最危险 DoT（独立 125 帧冷却）`);
  if (p.allyDefenseAuraAuthorized) out.push(`圣誓壁垒：向友军共享防御光环庇护`);
  if (p.cursePotencyPct) out.push(`厄咒效应与宿命崩解强度 +${Math.round(p.cursePotencyPct * 100)}%`);
  if (p.curseDurationPct) out.push(`厄咒持续时间 +${Math.round(p.curseDurationPct * 100)}%`);
  if (p.hexBossEffectivenessBonus) out.push(`精英与首领厄咒生效效率 +${Math.round(p.hexBossEffectivenessBonus * 100)}%`);
  if (p.hexDualBrandWeave) out.push(`厄咒编织一次同时施加 2 种印记`);
  if (p.hexTransferenceCdRedPct) out.push(`灾厄转嫁冷却时间缩短 -${Math.round(p.hexTransferenceCdRedPct * 100)}%`);
  if (p.hexTransferenceShieldMult && p.hexTransferenceShieldMult > 1) out.push(`灾厄转嫁护盾量 ×${p.hexTransferenceShieldMult.toFixed(1)}`);
  if (p.hexPerCurseAilmentIncPct) out.push(`目标每带 1 种厄咒，持续异常强度 +${Math.round(p.hexPerCurseAilmentIncPct * 100)}%`);
  if (p.hexWeakenExtraEnemyDotRedPct) out.push(`【衰弱印】额外降低敌方 DoT 跳伤 -${Math.round(p.hexWeakenExtraEnemyDotRedPct * 100)}%`);
  if (p.hexQCostRedPct) out.push(`宿命崩解魔力消耗 -${Math.round(p.hexQCostRedPct * 100)}%`);
  if (p.auraEffectPct) out.push(`圣歌光环效应与脉冲强度 +${Math.round(p.auraEffectPct * 100)}%`);
  if (p.hymnTExtraManaRestorePct) out.push(`净世誓言额外恢复 +${Math.round(p.hymnTExtraManaRestorePct * 100)}% 最大法力`);
  if (p.hymnPerAuraFlatLightFire) out.push(`每激活 1 个圣环附加 +${p.hymnPerAuraFlatLightFire} 闪电与 +${p.hymnPerAuraFlatLightFire} 火焰点伤`);
  if (p.shadowCloneDamageInc) out.push(`影分身协同伤害 +${Math.round(p.shadowCloneDamageInc * 100)}%`);
  if (p.fadeConversionAffixPct) out.push(`影散减伤转化系数 +${Math.round(p.fadeConversionAffixPct * 100)}%`);
  if (p.fadePhysDrCapBonusPct) out.push(`影散物理减免转化上限 +${Math.round(p.fadePhysDrCapBonusPct * 100)}%`);
  if (p.crimsonArteryAutoPoisonOnBleed) out.push(`主动作命中流血目标必定补挂 1 层剧毒`);
  return out;
}
