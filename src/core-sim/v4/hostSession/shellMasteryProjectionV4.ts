/**
 * PerpetualDusk V4 · Pure Zero-DOM UI Shell Mastery & Stat Projection Bridge
 * Projects V4_STATIC_REGISTRY_BUNDLE (8 classes, 18 primaries incl. 4C/8C, 18 secondaries, 56 directed pairs)
 * into the UI shell's read-model contracts so all views display finalized V4 names, routes, and skills.
 */

import type { MasteryDefinitionV4, SecondaryMasteryDefinitionV4, SkillSlotSpecV4 } from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { CAMPFIRE_8_PIONEER_PROFILES_V4, UI_KEY_TO_V4_CLASS_ID, type LegacyUiMasteryKey } from './campfireProfilesV4.js';

export interface ProjectedSkillViewV4 {
  id: string;
  name: string;
  slotKeyV4: 'P' | 'Q' | 'T' | 'U';
  baseKindV4: 'W' | 'S' | 'B' | 'K' | 'C';
  role: string;
  archetypeTag: string;
  tags: string[];
  speedDriver: 'fcr' | 'ias';
  baseFrames: number;
  minFramesFloor: number;
  cooldownTicks: number;
  manaCost: number;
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
  masteryCodeV4: string;
  name: string;
  primaryAttribute: 'str' | 'dex' | 'ene';
  weaponRule: { enforced: boolean; allowedWeaponTags: string[]; labelCn: string };
  branchesSummary: string;
  awakeningLabel: string;
  awakeningSummary: string;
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
  masteryCodeV4: string;
  title: string;
  infusionTag: string;
  conversionElement: string;
  transmutationSummary: string;
  inheritanceChoices?: Array<{ id: string; label: string; desc: string }>;
  passiveNodes: Array<{ id: string; slotIndex: 0 | 1 | 2; name: string; desc: string; maxRank: 12; modifiers: any[] }>;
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

const ROUTE_CODES = ['A', 'B', 'C'] as const;


const ROUTE_CODE_NAME_ONLY_ZH: Readonly<Record<string, string>> = {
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

const ELEM_ZH: Readonly<Record<string, string>> = {
  phys: '物理', fire: '火焰', cold: '冰冷', light: '闪电', poison: '毒素', magic: '秘法',
};

const BASE_KIND_ZH: Readonly<Record<string, string>> = {
  W: '兵刃战技', S: '法术施放', B: '圣盾猛击', K: '武道踢击', C: '变形兽爪',
};

const WEAPON_RULE_BY_MASTERY: Readonly<Record<string, { readonly tags: string[]; readonly labelCn: string }>> = {
  '1A': { tags: ['wand', 'staff', 'caster_focus'], labelCn: '法杖 / 法球' },
  '1B': { tags: ['wand', 'staff', 'caster_focus'], labelCn: '法杖 / 法球' },
  '2A': { tags: ['wand', 'staff', 'caster_focus'], labelCn: '骨杖 / 魂匣' },
  '2B': { tags: ['wand', 'dagger', 'caster_focus'], labelCn: '骨杖 / 毒匕' },
  '3A': { tags: ['staff', 'caster_focus'], labelCn: '星杖 / 秘典' },
  '3B': { tags: ['staff', 'caster_focus'], labelCn: '星杖 / 秘典' },
  '4A': { tags: ['one_hand_sword', 'one_hand_axe'], labelCn: '主副双持单手兵刃' },
  '4B': { tags: ['one_hand_axe', 'two_hand_sword', 'two_hand_mace'], labelCn: '战斧 / 重剑 / 重锤' },
  '4C': { tags: ['two_hand_sword', 'two_hand_mace', 'polearm'], labelCn: '双手巨剑 / 重锤 / 长柄' },
  '5A': { tags: ['scepter', 'light_shield', 'tower_shield'], labelCn: '权杖 + 圣盾' },
  '5B': { tags: ['scepter', 'round_shield', 'tower_shield'], labelCn: '单手兵刃 + 圣盾' },
  '6A': { tags: ['claw', 'dagger', 'caster_focus'], labelCn: '腕刃 / 短刃 / 秘器' },
  '6B': { tags: ['claw', 'iron_boot', 'light_boot'], labelCn: '聚气腕爪 + 武道战靴' },
  '7A': { tags: ['bow', 'heavy_crossbow', 'hand_crossbow'], labelCn: '长弓 / 重弩 / 双持手弩' },
  '7B': { tags: ['javelin', 'throwing_knife', 'throwing_axe'], labelCn: '投枪 / 飞刀 / 飞斧' },
  '8A': { tags: ['staff', 'wand', 'spirit_crown'], labelCn: '自然长杖 / 灵冠' },
  '8B': { tags: ['two_hand_mace', 'polearm', 'spirit_crown'], labelCn: '变形重兵 / 灵冠' },
  '8C': { tags: ['staff', 'bow', 'spirit_crown'], labelCn: '灵冠 / 猎弓 / 图腾杖' },
};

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

function resolveArchetypeTag(slot: SkillSlotSpecV4): 'Strike' | 'Barrage' | 'Field' | 'Command' {
  const tags = slot.components[0]?.tags ?? [];
  if (tags.includes('minion') || tags.includes('construct') || tags.includes('pack')) return 'Command';
  if (tags.includes('field') || tags.includes('channel') || tags.includes('dot') || tags.includes('slam')) return 'Field';
  if (tags.includes('projectile') || tags.includes('chain') || tags.includes('aoe')) return 'Barrage';
  return 'Strike';
}

function buildSlotSkillView(slot: SkillSlotSpecV4, uiRole: string, pmLabel: string): ProjectedSkillViewV4 {
  const comp = slot.components[0];
  const elem = comp?.nativeElement ?? 'phys';
  const baseKind = comp?.baseKind ?? 'W';
  const driver: 'fcr' | 'ias' = slot.timeDomain === 'cast_fcr' || baseKind === 'S' ? 'fcr' : 'ias';
  const arch = resolveArchetypeTag(slot);
  const roleDesc =
    slot.slot === 'P' ? '建势主技' :
    slot.slot === 'Q' ? '核心主攻' :
    slot.slot === 'T' ? '战术机动' : '终极奥义';
  const cdSec = slot.baseCooldownFrames > 0 ? ` · 冷却${(slot.baseCooldownFrames / 25).toFixed(1)}s` : '';
  return {
    id: slot.skillId,
    name: slot.label,
    slotKeyV4: slot.slot,
    baseKindV4: baseKind,
    role: uiRole,
    archetypeTag: arch,
    tags: [...(comp?.tags ?? [])],
    speedDriver: driver,
    baseFrames: slot.baseFrames,
    minFramesFloor: Math.max(5, Math.floor(slot.baseFrames * 0.45)),
    cooldownTicks: slot.baseCooldownFrames,
    manaCost: slot.manaCost,
    procCoeff: slot.slot === 'Q' ? 0.8 : 0.65,
    aoeTargetCap: uiRole === 'aoe' ? 5 : uiRole === 'core' ? 3 : 2,
    strikesPerAction: (comp?.tags ?? []).includes('dual_wield') || (comp?.tags ?? []).includes('charge_spend') ? 2 : 1,
    acceptsExtraFinisherStrikes: (comp?.tags ?? []).includes('charge_spend'),
    isOrbitOrConstructThroughput: (comp?.tags ?? []).includes('construct') || (comp?.tags ?? []).includes('orbit'),
    baseDamageWeights: { [elem]: 1 },
    weaponScaleAtLv1: 1.05,
    weaponScalePerLvl: 0.085,
    flatDamageCurve: { baseAtLv1: 26, perLvl1To20: 13, perLvl21To28: 19, perLvl29Plus: 25 },
    summary: `【${pmLabel}·${roleDesc}】${BASE_KIND_ZH[baseKind] || baseKind} · ${ELEM_ZH[elem] || elem}伤害 · 基础${slot.baseFrames}帧${cdSec}`,
  };
}

function buildPrimaryDoctrineView(code: string, pm: MasteryDefinitionV4): ProjectedPrimaryDoctrineViewV4 {
  const classId = pm.classId;
  const wRule = WEAPON_RULE_BY_MASTERY[pm.masteryId] ?? { tags: ['all'], labelCn: 'V4 五基础合法底材' };
  const branchText = pm.branches.map((b) => `【${b.label}】${b.summary}`).join(' ｜ ');
  return {
    code,
    masteryCodeV4: pm.masteryId,
    name: pm.label,
    primaryAttribute: classId === 'c4_bloodsworn' || classId === 'c5_paladin' ? 'str' : classId === 'c6_assassin' || classId === 'c7_ranger' ? 'dex' : 'ene',
    weaponRule: { enforced: false, allowedWeaponTags: [...wRule.tags], labelCn: wRule.labelCn },
    branchesSummary: branchText,
    awakeningLabel: pm.awakening.label,
    awakeningSummary: pm.awakening.summary,
    synergy: {
      mainSelfPerHardPt: 0.06,
      siblingMainPerHardPt: 0.04,
      wardPerHardPt: 0.02,
      corePerHardPt: 0.03,
      steadyClassMechMore: 1.28,
      classMechSummary: `${pm.awakening.label}：${pm.awakening.summary}`,
    },
    slots: {
      ward: buildSlotSkillView(pm.slots.T, 'ward', pm.label),
      core: buildSlotSkillView(pm.slots.P, 'core', pm.label),
      aoe: buildSlotSkillView(pm.slots.Q, 'aoe', pm.label),
      single: buildSlotSkillView(pm.slots.U, 'single', pm.label),
    },
  };
}

function inferSecondaryElement(sm: SecondaryMasteryDefinitionV4): string {
  const explicitElem = sm.transmutationChannels.find((c) => c.toElement)?.toElement;
  if (explicitElem) return explicitElem;
  for (const r of sm.resonanceChoices) {
    for (const t of r.focusTags) {
      if (t === 'fire' || t === 'cold' || t === 'light' || t === 'poison' || t === 'magic' || t === 'phys') return t;
    }
  }
  if (sm.classId === 'c4_bloodsworn' || sm.classId === 'c7_ranger') return 'phys';
  if (sm.classId === 'c1_elementalist' || sm.masteryId === '6A') return 'light';
  if (sm.masteryId === '2B') return 'poison';
  if (sm.masteryId === '6B' || sm.masteryId === '5B') return 'fire';
  return 'magic';
}

function buildSecondaryDoctrineView(code: string, sm: SecondaryMasteryDefinitionV4): ProjectedSecondaryDoctrineViewV4 {
  const convElem = inferSecondaryElement(sm);
  const inhList = sm.inheritanceChoices;
  const leadInh = inhList[0];
  const transSummary = sm.transmutationChannels.map((c) => c.label).join(' ＋ ');
  const inhSummary = inhList.map((x) => x.label).join(' / ');
  const infTag = code === 'A' ? 'Tempest' : code === 'B' ? 'Cataclysm' : 'Slaughter';
  return {
    code,
    masteryCodeV4: sm.masteryId,
    title: sm.label.replace(/^副专精·/, ''),
    infusionTag: infTag,
    conversionElement: convElem,
    transmutationSummary: transSummary,
    inheritanceChoices: inhList.map((x) => ({
      id: x.choiceId,
      label: x.label,
      desc: x.replacesSlot ? `替代并重塑 [${x.replacesSlot}] 槽战术技能` : x.requiresCompanionOrMercenary ? '与随从/召唤物协同触发战阵支援' : '副修满 6 点觉醒，随主攻周期触发跨职秘技',
    })),
    passiveNodes: [0, 1, 2].map((idx) => {
      const rc = sm.resonanceChoices[idx];
      const ch = sm.transmutationChannels[idx % sm.transmutationChannels.length];
      const label = rc?.label ?? `${sm.label}共鸣 ${idx + 1}`;
      return {
        id: `${sm.masteryId}_res_${idx}`,
        slotIndex: idx as 0 | 1 | 2,
        name: `共鸣·${label}`,
        desc: `强化【${label}】战斗加成，并协同提升【${ch?.label ?? transSummary}】伤害转化`,
        maxRank: 12 as const,
        modifiers: [{ stat: 'inc_dmg_all', mode: 'per_rank' as const, value: 3 }],
      };
    }),
    crossSkill: {
      id: leadInh?.choiceId ?? `${sm.masteryId}_inh`,
      name: `传承·${leadInh?.label ?? sm.label}`,
      maxRank: 12 as const,
      elementWeights: { [convElem]: 1 } as Record<string, number>,
      baseCooldownTicks: 50,
      basePowerAtLv1: 44,
      powerPerEffRank: 13,
      baselineBpAt3Pts: 12,
    },
    manifestation: {
      id: `${sm.masteryId}_manifest`,
      title: `${sm.label.replace(/^副专精·/, '')}·副系觉醒显化`,
      kind: 'battlefield_aura' as const,
      elementWeights: { [convElem]: 1 } as Record<string, number>,
      tickPeriod: 25,
      basePulsePower: 38,
      targetCap: 4,
      procCoeff: 0.5,
      passiveBonusesAt18: [{ stat: 'inc_dmg_all', value: 15 }],
      summary: `元素转化【${transSummary}】 · 传承秘技【${inhSummary}】`,
      budgetBp: 25 as const,
    },
    nicheSummary: `元素转化【${transSummary}】 · 传承秘技【${inhSummary}】`,
  };
}

function buildPluginFromV4Class(uiKey: LegacyUiMasteryKey): ProjectedMasteryPluginViewV4 {
  const prof = CAMPFIRE_8_PIONEER_PROFILES_V4[uiKey] ?? CAMPFIRE_8_PIONEER_PROFILES_V4.storm_sorcery;
  const classId = UI_KEY_TO_V4_CLASS_ID[uiKey] ?? 'c1_elementalist';
  const primaries = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.filter((p) => p.classId === classId);
  const secondaries = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.filter((s) => s.classId === classId);

  const doctrines: Record<string, ProjectedPrimaryDoctrineViewV4> = {};
  primaries.forEach((pm, idx) => {
    const code = ROUTE_CODES[idx] ?? String.fromCharCode(65 + idx);
    doctrines[code] = buildPrimaryDoctrineView(code, pm);
  });

  const secDoctrines: Record<string, ProjectedSecondaryDoctrineViewV4> = {};
  secondaries.forEach((sm, idx) => {
    const code = ROUTE_CODES[idx] ?? String.fromCharCode(65 + idx);
    secDoctrines[code] = buildSecondaryDoctrineView(code, sm);
  });

  return {
    id: uiKey,
    name: prof.displayName,
    shortName: prof.shortName,
    loreSummary: prof.twoLineStory.join(' '),
    doctrines,
    secDoctrines,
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

export function getSecondaryDoctrineV2(masteryId: string, code = 'A', selectedInhId?: string | null): ProjectedSecondaryDoctrineViewV4 {
  const plug = getMasteryPluginV2(masteryId);
  const base = plug.secDoctrines[code] ?? plug.secDoctrines.A;
  if (!selectedInhId || !base.inheritanceChoices?.length) return base;
  const pick = base.inheritanceChoices.find((x) => x.id === selectedInhId);
  if (!pick || pick.id === base.crossSkill.id) return base;
  return { ...base, crossSkill: { ...base.crossSkill, id: pick.id, name: `传承·${pick.label}` } };
}

export function getDualClassTitleV4(priMastery: string, secMastery: string): string {
  const priPlug = getMasteryPluginV2(priMastery);
  if (!priMastery || !secMastery || priMastery === secMastery) return `${priPlug.name}·本职精研`;
  const priClass = UI_KEY_TO_V4_CLASS_ID[priMastery as LegacyUiMasteryKey];
  const secClass = UI_KEY_TO_V4_CLASS_ID[secMastery as LegacyUiMasteryKey];
  const pair = V4_STATIC_REGISTRY_BUNDLE.dualPairs.find(
    (p) => p.primaryClassId === priClass && p.secondaryClassId === secClass,
  );
  if (pair) return pair.title;
  const secPlug = getMasteryPluginV2(secMastery);
  return `${priPlug.shortName}·${secPlug.shortName}行者`;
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
