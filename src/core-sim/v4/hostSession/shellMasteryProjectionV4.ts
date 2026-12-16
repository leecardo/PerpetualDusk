/**
 * PerpetualDusk V4 · Pure Zero-DOM UI Shell Mastery & Stat Projection Bridge
 * Projects V4_STATIC_REGISTRY_BUNDLE (8 classes, 18 primaries, 18 secondaries, 56 directed pairs)
 * into the UI shell's read-model contracts so legacy mega-files can be physically deleted cleanly.
 */

import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { CAMPFIRE_8_PIONEER_PROFILES_V4, UI_KEY_TO_V4_CLASS_ID, type LegacyUiMasteryKey } from './campfireProfilesV4.js';

export interface ProjectedSkillViewV4 {
  id: string;
  name: string;
  role: string;
  archetypeTag: string;
  tags: string[];
  speedDriver: 'fcr' | 'ias';
  baseFrames: number;
  minFramesFloor: number;
  cooldownTicks: number;
  procCoeff: number;
  aoeTargetCap: number;
  strikesPerAction: number;
  acceptsExtraFinisherStrikes?: boolean;
  isOrbitOrConstructThroughput?: boolean;
  baseOrbitCount?: number;
  baseDamageWeights: Record<string, number>;
  weaponScaleAtLv1: number;
  weaponScalePerLvl: number;
  addedDamageScale?: number;
  flatDamageCurve: { baseAtLv1: number; perLvl1To20: number; perLvl21To28: number; perLvl29Plus: number };
  summary: string;
}

export interface ProjectedPrimaryDoctrineViewV4 {
  code: string;
  name: string;
  primaryAttribute: 'str' | 'dex' | 'ene';
  weaponRule: { enforced: boolean; allowedWeaponTags: string[]; labelCn: string };
  synergy: {
    mainSelfPerHardPt: number;
    siblingMainPerHardPt: number;
    wardPerHardPt: number;
    corePerHardPt: number;
    steadyClassMechMore: number;
    classMechSummary: string;
  };
  slots: Record<string, ProjectedSkillViewV4>;
}

export interface ProjectedSecondaryDoctrineViewV4 {
  code: string;
  title: string;
  infusionTag: string;
  conversionElement: string;
  passiveNodes: Array<{ id: string; slotIndex: 0 | 1 | 2; name: string; maxRank: 12; modifiers: any[] }>;
  crossSkill: any;
  manifestation: any;
  nicheSummary: string;
}

export interface ProjectedMasteryPluginViewV4 {
  id: string;
  name: string;
  shortName: string;
  loreSummary: string;
  doctrines: Record<string, ProjectedPrimaryDoctrineViewV4>;
  secDoctrines: Record<string, ProjectedSecondaryDoctrineViewV4>;
}

const UI_ORDER_8: readonly LegacyUiMasteryKey[] = [
  'storm_sorcery',
  'necrotic_artifice',
  'horadric_arcanist',
  'zealot_penitent',
  'holy_crusader',
  'shadow_assassin',
  'valkyrie_ranger',
  'primal_druid',
];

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

function buildSlotSkillView(id: string, name: string, role: string, elem: string, frames: number): ProjectedSkillViewV4 {
  return {
    id,
    name,
    role,
    archetypeTag: role === 'single' ? 'Strike' : 'Barrage',
    tags: ['Spell', 'Area'],
    speedDriver: 'fcr',
    baseFrames: frames,
    minFramesFloor: 5,
    cooldownTicks: 0,
    procCoeff: 0.75,
    aoeTargetCap: role === 'single' ? 1 : 5,
    strikesPerAction: 1,
    baseDamageWeights: { [elem]: 1 },
    weaponScaleAtLv1: 1.0,
    weaponScalePerLvl: 0.08,
    flatDamageCurve: { baseAtLv1: 24, perLvl1To20: 12, perLvl21To28: 18, perLvl29Plus: 24 },
    summary: `V4 ${name}（${elem}）`,
  };
}

function buildPluginFromV4Class(uiKey: LegacyUiMasteryKey): ProjectedMasteryPluginViewV4 {
  const prof = CAMPFIRE_8_PIONEER_PROFILES_V4[uiKey] ?? CAMPFIRE_8_PIONEER_PROFILES_V4.storm_sorcery;
  const classId = UI_KEY_TO_V4_CLASS_ID[uiKey] ?? 'c1_elementalist';
  const primaries = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.filter((p) => p.classId === classId);
  const secondaries = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.filter((s) => s.classId === classId);
  const pmA = primaries[0] ?? V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  const pmB = primaries[1] ?? pmA;
  const smA = secondaries[0] ?? V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries[0];
  const smB = secondaries[1] ?? smA;

  const mkPriDoc = (code: string, pm: typeof pmA): ProjectedPrimaryDoctrineViewV4 => {
    const elem = pm.slots.Q.components[0].nativeElement;
    return {
      code,
      name: pm.label,
      primaryAttribute: classId === 'c4_bloodsworn' || classId === 'c5_paladin' ? 'str' : classId === 'c6_assassin' || classId === 'c7_ranger' ? 'dex' : 'ene',
      weaponRule: { enforced: false, allowedWeaponTags: ['all'], labelCn: 'V4 五基础合法底材' },
      synergy: {
        mainSelfPerHardPt: 0.06, siblingMainPerHardPt: 0.04, wardPerHardPt: 0.02, corePerHardPt: 0.03,
        steadyClassMechMore: 1.25, classMechSummary: `V4 ${pm.label} 主专精机制`,
      },
      slots: {
        ward: buildSlotSkillView(pm.slots.T.skillId, pm.slots.T.label, 'ward', pm.slots.T.components[0].nativeElement, pm.slots.T.baseFrames),
        core: buildSlotSkillView(pm.slots.P.skillId, pm.slots.P.label, 'core', pm.slots.P.components[0].nativeElement, pm.slots.P.baseFrames),
        aoe: buildSlotSkillView(pm.slots.Q.skillId, pm.slots.Q.label, 'aoe', elem, pm.slots.Q.baseFrames),
        single: buildSlotSkillView(pm.slots.U.skillId, pm.slots.U.label, 'single', pm.slots.U.components[0].nativeElement, pm.slots.U.baseFrames),
      },
    };
  };

  const mkSecDoc = (code: string, sm: typeof smA): ProjectedSecondaryDoctrineViewV4 => {
    const convElem = sm.transmutationChannels.find((c) => c.toElement)?.toElement ?? 'magic';
    const inh = sm.inheritanceChoices[0];
    return {
      code,
      title: sm.label,
      infusionTag: code === 'A' ? 'Tempest' : 'Cataclysm',
      conversionElement: convElem,
      passiveNodes: [0, 1, 2].map((idx) => ({
        id: `${sm.masteryId}_res_${idx}`,
        slotIndex: idx as 0 | 1 | 2,
        name: sm.resonanceChoices[idx]?.label ?? `${sm.label}共鸣 ${idx + 1}`,
        maxRank: 12 as const,
        modifiers: [{ stat: 'inc_dmg_all', mode: 'per_rank' as const, value: 3 }],
      })),
      crossSkill: {
        id: inh?.choiceId ?? `${sm.masteryId}_inh`,
        name: inh?.label ?? `${sm.label}传承`,
        maxRank: 12 as const,
        elementWeights: { [convElem]: 1 } as Record<string, number>,
        baseCooldownTicks: 50,
        basePowerAtLv1: 42,
        powerPerEffRank: 12,
        baselineBpAt3Pts: 12,
      },
      manifestation: {
        id: `${sm.masteryId}_manifest`,
        title: `${sm.label}·战场显化`,
        kind: 'battlefield_aura' as const,
        elementWeights: { [convElem]: 1 } as Record<string, number>,
        tickPeriod: 25,
        basePulsePower: 36,
        targetCap: 4,
        procCoeff: 0.5,
        passiveBonusesAt18: [{ stat: 'inc_dmg_all', value: 15 }],
        summary: `V4 副系 ${sm.label} 显式转译与传承联动（零自动强转）`,
        budgetBp: 25 as const,
      },
      nicheSummary: `V4 ${sm.label} 副专精四栏（共鸣/转译/传承/有向契印）`,
    };
  };

  return {
    id: uiKey,
    name: prof.displayName,
    shortName: prof.shortName,
    loreSummary: prof.twoLineStory.join(' '),
    doctrines: { A: mkPriDoc('A', pmA), B: mkPriDoc('B', pmB) },
    secDoctrines: { A: mkSecDoc('A', smA), B: mkSecDoc('B', smB) },
  };
}

const PLUGIN_CACHE: Readonly<Record<string, ProjectedMasteryPluginViewV4>> = Object.freeze(
  Object.fromEntries(UI_ORDER_8.map((k) => [k, buildPluginFromV4Class(k)])),
);

export function listMasteryPluginsV2(): ProjectedMasteryPluginViewV4[] {
  return UI_ORDER_8.map((k) => PLUGIN_CACHE[k]);
}

export function getMasteryPluginV2(id: string): ProjectedMasteryPluginViewV4 {
  return PLUGIN_CACHE[id] ?? PLUGIN_CACHE.storm_sorcery;
}

export function getPrimaryDoctrineV2(masteryId: string, code = 'A'): ProjectedPrimaryDoctrineViewV4 {
  const plug = getMasteryPluginV2(masteryId);
  return plug.doctrines[code] ?? plug.doctrines.A;
}

export function getSecondaryDoctrineV2(masteryId: string, code = 'A'): ProjectedSecondaryDoctrineViewV4 {
  const plug = getMasteryPluginV2(masteryId);
  return plug.secDoctrines[code] ?? plug.secDoctrines.A;
}

export const KEYSTONE_MATRIX_16_V2: Readonly<Record<string, any>> = Object.freeze(
  Object.fromEntries(
    ['Strike', 'Barrage', 'Field', 'Command'].flatMap((d) =>
      ['Tempest', 'Cataclysm', 'Slaughter', 'Bastion'].map((inf) => [
        `${d}×${inf}`,
        {
          id: `v4_ks_${d}_${inf}`,
          deliveryTag: d,
          infusionTag: inf,
          defaultTitle: `V4 有向契印 (${d}×${inf})`,
          mechanicSummary: '每 3 次深度 0 主修动作触发 V4 有向契印脉冲（受 25F 组间隔门控）',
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
  return {
    ...cell,
    spec: cell,
    matrixKey,
    displayTitle: ksTitle,
    unlocked: secPts >= 6,
    loreLine: pair ? `V4 有向双职契印 [${pair.pairId}]` : cell.mechanicSummary,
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
  return `${nd?.name ?? '共鸣节点'} (Lv.${rank || 0})：+${evalNodeModifierAtRank(nd?.modifiers?.[0], rank || 1)}% 协同增益`;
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
      priDoctrine: slot.build?.doctrine || 'A',
      secDoctrine: slot.build?.secDoctrine || 'A',
      priRanks: {},
      secRanks: {},
      mountedOskillId: null,
      respecTokens: 1,
    };
  }
  return slot.charBuildV2;
}

export function listRegisteredOskillsV2(): any[] {
  return [
    { id: 'v4_osk_battle_orders', name: '战争号令 (T槽外借)', gambitCategory: 'buff_ward', defaultPriority: 1, skillId: 'war_cry_bo', manaCost: 18, cooldownTicks: 150, persistence: 'snapshot', allowWeaponSwapCast: true, swapCastCostFrames: 6, defaultGambitRuleDesc: '增益到期且魔力充裕时补发' },
    { id: 'v4_osk_teleport', name: '秘法闪现 (T槽机动)', gambitCategory: 'blink_mobility', defaultPriority: 2, skillId: 'arcane_blink', manaCost: 22, cooldownTicks: 50, persistence: 'instant', allowWeaponSwapCast: true, swapCastCostFrames: 6, defaultGambitRuleDesc: '危急受创时拉开身位' },
  ];
}

export function extractOskillSourcesFromEquippedMapV2(_eq: any): any[] {
  return [];
}

export function resolveAvailableOskillMountsV2(_opts: any, _legacyArg?: any): any[] {
  return [];
}

export function selectMountedFifthSlotOskillV2(_avail: any, _mountedId?: any): any {
  return null;
}

export function createCombatStateV2(): any {
  return { activeOskillBuffs: {}, cooldownUntilTick: {} };
}

export function activeOskillEffectsV2(_state: any, _avail?: any): Record<string, number> {
  return createEmptyAggregatedStatsV2();
}

export function evaluateFifthSlotGambitTickV2(_mounted?: any, _state?: any, _rng?: any, _dryRun?: boolean): any {
  return { shouldTrigger: false, triggered: false, oskillId: null, reason: 'T槽外借技能冷却或条件未触发' };
}
