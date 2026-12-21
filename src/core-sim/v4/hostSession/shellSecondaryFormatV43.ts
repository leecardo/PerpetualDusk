/**
 * PerpetualDusk V4.3 · Secondary Mastery Formatting, Keystone Tag Resolution,
 * Node Evaluation, and Legacy Oskill Stubs (Pure Zero-DOM).
 * Extracted in Phase 0 (v4.3.0.1) to keep shellMasteryProjectionV4 <= 21.5 KB.
 */

import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { UI_KEY_TO_V4_CLASS_ID, type LegacyUiMasteryKey } from './campfireProfilesV4.js';

export const ROUTE_CODE_NAME_ONLY_ZH: Readonly<Record<string, string>> = {
  '1A': '雷霆秘术', '1B': '冰火塑能',
  '2A': '亡灵统御', '2B': '瘟疫遗骸',
  '3A': '星轨运转', '3B': '引力坍缩',
  '4A': '双刃狂舞', '4B': '沸血狂战', '4C': '破军巨武',
  '5A': '神圣祝锤', '5B': '圣盾裁决',
  '6A': '机关诡术', '6B': '凤凰武学',
  '7A': '穿云箭术', '7B': '裂变投掷',
  '8A': '自然灾变', '8B': '野性变形', '8C': '野兽统御',
};

export function sanitizeRouteCodesForPlayerZh(raw: string): string {
  return String(raw || '').replace(/\b([1-8][ABC])\b\s*/g, (_m, code: string, offset: number, full: string) => {
    const zh = ROUTE_CODE_NAME_ONLY_ZH[code] ?? '';
    const rest = full.slice(offset + _m.length);
    return zh && rest.startsWith(zh) ? '' : zh;
  });
}

const ZERO_STATS_TEMPLATE: Readonly<Record<string, number>> = Object.freeze({
  pierce_phys: 0, pierce_fire: 0, pierce_cold: 0, pierce_light: 0, pierce_magic: 0, pierce_poison: 0, pierce_all_elem: 0,
  inc_dmg_all: 0, inc_dmg_phys: 0, inc_dmg_fire: 0, inc_dmg_cold: 0, inc_dmg_light: 0, inc_dmg_magic: 0, inc_dmg_poison: 0,
  inc_minion_construct_pct: 0, inc_melee_lowlife_pct: 0, fcr_pct: 0, ias_pct: 0, frw_pct: 0, fhr_pct: 0,
  crit_pct: 0, crit_mult_bonus_pct: 0, cb_pct: 0, open_wounds_pct: 0, projectile_pierce_pct: 0,
  phys_dr_pct: 0, dodge_pct: 0, pack_intercept_pct: 0, life_more_aura_pct: 0,
  flat_life: 0, flat_mana: 0, flat_shield_ward: 0, mana_regen_pct: 0, mana_shield_absorb_pct: 0,
  life_leech_pct: 0, enhanced_defense_pct: 0, shield_block_post_pct: 0,
  all_res_pct: 0, fire_res_pct: 0, cold_res_pct: 0, light_res_pct: 0, poison_res_pct: 0, max_all_res_pct: 0,
  enemy_dmg_weaken_pct: 0, orbit_capacity_bonus: 0, construct_tick_haste_pct: 0, finisher_extra_strikes: 0,
  corpse_blast_amp_pct: 0, cross_skill_cdr_pct: 0, keystone_synergy_pct: 0, ks_elem_overload: 0,
  all_skills: 0, flat_added_damage: 0, magic_find_pct: 0,
});

export const KEYSTONE_MATRIX_16_V2: Readonly<Record<string, any>> = Object.freeze(
  Object.fromEntries(
    ['Strike', 'Barrage', 'Field', 'Command'].flatMap((d) =>
      ['Tempest', 'Cataclysm', 'Slaughter', 'Bastion'].map((inf) => [
        `${d}×${inf}`,
        {
          id: `v4_ks_${d}_${inf}`,
          deliveryTag: d,
          infusionTag: inf,
          defaultTitle: '双职协同契印',
          mechanicSummary: '主攻连续施放或命中时周期触发双职契印爆发脉冲',
          budgetBp: 20,
          normalizedThroughputBonusPct: 18,
          normalizedProcBasePower: 48,
          normalizedDefenseWardPct: 10,
        },
      ]),
    ),
  ),
);

export function resolveKeystoneForTagsV2(priMastery: string, secMastery: string, dTag = 'Barrage', iTag = 'Tempest', secPts = 0): any {
  const priClass = UI_KEY_TO_V4_CLASS_ID[priMastery as LegacyUiMasteryKey] ?? 'c1_elementalist';
  const secClass = UI_KEY_TO_V4_CLASS_ID[secMastery as LegacyUiMasteryKey] ?? 'c3_astromancer';
  const pair = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find((p) => p.primaryClassId === priClass && p.secondaryClassId === secClass);
  const matrixKey = `${dTag}×${iTag}`;
  const cell = KEYSTONE_MATRIX_16_V2[matrixKey] ?? Object.values(KEYSTONE_MATRIX_16_V2)[0];
  const ksTitle = pair?.title ?? cell.defaultTitle;
  const ksSummary = pair?.variants.map((v) => `【${sanitizeRouteCodesForPlayerZh(v.driverSummary)}】`).join(' ｜ ') ?? cell.mechanicSummary;
  return {
    ...cell,
    mechanicSummary: ksSummary,
    spec: { ...cell, mechanicSummary: ksSummary },
    matrixKey,
    displayTitle: ksTitle,
    unlocked: secPts >= 6,
    loreLine: pair ? `双职协同契印 · ${pair.title}` : cell.mechanicSummary,
  };
}

export function createEmptyAggregatedStatsV2(): Record<string, number> {
  return { ...ZERO_STATS_TEMPLATE };
}

export function evalNodeModifierAtRank(mod: any, rank: number): number {
  const r = Math.max(0, Math.floor(rank || 0));
  if (!mod || r <= 0) return 0;
  if (mod.mode === 'milestone') return r >= (mod.unlockAtRank || 1) ? mod.value : 0;
  if (mod.mode === 'step_every') return Math.floor(r / Math.max(1, mod.stepRanks || 1)) * mod.value;
  return Math.round(r * (mod.value || 0));
}

export function accumulateSecondaryNodeStatsV2(nodeOrDoc: any, rankOrMap: any, outStats?: any, _hasShield?: boolean): Record<string, number> {
  const target = outStats ?? createEmptyAggregatedStatsV2();
  if (!nodeOrDoc) return target;
  if (Array.isArray(nodeOrDoc.modifiers)) {
    const rk = Number(rankOrMap || 0);
    for (const mod of nodeOrDoc.modifiers) {
      target[mod.stat] = (target[mod.stat] || 0) + evalNodeModifierAtRank(mod, rk);
    }
    return target;
  }
  for (const nd of nodeOrDoc.passiveNodes || []) {
    const rk = Number(rankOrMap?.[nd.id] ?? 0);
    for (const mod of nd.modifiers || []) {
      target[mod.stat] = (target[mod.stat] || 0) + evalNodeModifierAtRank(mod, rk);
    }
  }
  return target;
}

export function calcSubMasteryConversionAlpha(transmuteChannelPts: number): number {
  const explicitPts = Math.max(0, Math.min(15, Math.floor(transmuteChannelPts || 0)));
  return Number(((explicitPts / 15) * 0.5).toFixed(4));
}

export function calcSubMasteryMoreMultiplier(secTotal: number): number {
  const pts = Math.max(0, Math.min(35, Math.floor(secTotal || 0)));
  return Number((1 + pts * 0.012).toFixed(4));
}

export function formatSecondaryNodeLiveTextV2(nd: any, rank: number): string {
  return `${nd?.name ?? '共鸣节点'} (Lv.${rank || 0})：+${evalNodeModifierAtRank(nd?.modifiers?.[0], rank || 1)}% 专精共鸣与元素转化增益`;
}

export function auditSecondaryDoctrineBudgetV2(_masteryId: string, secDoc?: any): any {
  return {
    valid: true,
    totalBpAt24: 75,
    min24: { estimatedBp: 72 },
    max24: { estimatedBp: 78 },
    manifestationBp: secDoc?.manifestation?.budgetBp ?? 25,
    warnings: [] as string[],
  };
}

export function classifyEquippedElemPierceAndIncV2(_equippedMap: any, _primaryElem?: string): any {
  const zero6 = { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 };
  return {
    gearPierceByElem: { ...zero6 },
    gearPierceAllElem: 0,
    gearIncByElem: { ...zero6 },
  };
}

export function syncSlotCharBuildV2(slot: any): any {
  if (!slot) return null;
  if (!slot.charBuildV2) {
    slot.charBuildV2 = {
      schemaVersion: 2,
      primaryMastery: slot.primaryMastery || 'storm_sorcery',
      secondaryMastery: slot.secondaryMastery || 'horadric_arcanist',
      level: slot.level || 1,
      stats: { str: 0, dex: 0, vit: 0, ene: 0 },
      priDoctrine: slot.charBuild?.doctrine || slot.build?.doctrine || 'A',
      secDoctrine: slot.charBuild?.secDoctrine || slot.build?.secDoctrine || 'A',
      priRanks: {},
      secRanks: {},
      mountedOskillId: null,
      respecTokens: 1,
    };
  } else {
    slot.charBuildV2.priDoctrine = slot.charBuild?.doctrine || slot.build?.doctrine || slot.charBuildV2.priDoctrine || 'A';
    slot.charBuildV2.secDoctrine = slot.charBuild?.secDoctrine || slot.build?.secDoctrine || slot.charBuildV2.secDoctrine || 'A';
  }
  return slot.charBuildV2;
}

export function listRegisteredOskillsV2(): any[] {
  return [
    { id: 'v4_osk_battle_orders', name: '战争号令 (T槽外借)', gambitCategory: 'buff_ward', defaultPriority: 1, skillId: 'war_cry_bo', manaCost: 18, cooldownTicks: 150, persistence: 'snapshot', allowWeaponSwapCast: true, swapCastCostFrames: 6, defaultGambitRuleDesc: '增益到期且魔力充裕时补发' },
    { id: 'v4_osk_teleport', name: '秘法闪现 (T槽机动)', gambitCategory: 'blink_mobility', defaultPriority: 2, skillId: 'arcane_blink', manaCost: 22, cooldownTicks: 50, persistence: 'instant', allowWeaponSwapCast: true, swapCastCostFrames: 6, defaultGambitRuleDesc: '危急受创时拉开身位' },
  ];
}

export function extractOskillSourcesFromEquippedMapV2(_eq: any): any[] { return []; }
export function resolveAvailableOskillMountsV2(_opts: any, _legacyArg?: any): any[] { return []; }
export function selectMountedFifthSlotOskillV2(_avail: any, _mountedId?: any): any { return null; }
export function createCombatStateV2(): any { return { activeOskillBuffs: {}, cooldownUntilTick: {} }; }
export function activeOskillEffectsV2(_state: any, _avail?: any): Record<string, number> { return createEmptyAggregatedStatsV2(); }
export function evaluateFifthSlotGambitTickV2(_mounted?: any, _state?: any, _rng?: any, _dryRun?: boolean): any {
  return { shouldTrigger: false, triggered: false, oskillId: null, reason: 'T槽外借技能冷却或条件未触发' };
}
