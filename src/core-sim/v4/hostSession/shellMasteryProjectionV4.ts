/**
 * PerpetualDusk V4 / V4.6 · Pure Zero-DOM UI Shell Mastery & Stat Projection Bridge
 * Projects V4_STATIC_REGISTRY_BUNDLE (8 classes, 21 primaries, 21 secondaries, 56 directed pairs)
 * into the UI shell's read-model contracts so all views display finalized V4.6 names, routes, and skills.
 */

import type { MasteryDefinitionV4, SecondaryMasteryDefinitionV4, SkillSlotSpecV4 } from '../contracts/index.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { CAMPFIRE_8_PIONEER_PROFILES_V4, UI_KEY_TO_V4_CLASS_ID, type LegacyUiMasteryKey } from './campfireProfilesV4.js';

export {
  ROUTE_CODE_NAME_ONLY_ZH,
  sanitizeRouteCodesForPlayerZh,
  KEYSTONE_MATRIX_16_V2,
  resolveKeystoneForTagsV2,
  createEmptyAggregatedStatsV2,
  evalNodeModifierAtRank,
  accumulateSecondaryNodeStatsV2,
  calcSubMasteryConversionAlpha,
  calcSubMasteryMoreMultiplier,
  formatSecondaryNodeLiveTextV2,
  auditSecondaryDoctrineBudgetV2,
  classifyEquippedElemPierceAndIncV2,
  syncSlotCharBuildV2,
  listRegisteredOskillsV2,
  extractOskillSourcesFromEquippedMapV2,
  resolveAvailableOskillMountsV2,
  selectMountedFifthSlotOskillV2,
  createCombatStateV2,
  activeOskillEffectsV2,
  evaluateFifthSlotGambitTickV2,
} from './shellSecondaryFormatV43.js';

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
  '2C': { tags: ['wand', 'dagger', 'caster_focus'], labelCn: '厄咒骨杖 / 魂匣' },
  '3A': { tags: ['staff', 'caster_focus'], labelCn: '星杖 / 秘典' },
  '3B': { tags: ['staff', 'caster_focus'], labelCn: '星杖 / 秘典' },
  '4A': { tags: ['one_hand_sword', 'one_hand_axe'], labelCn: '主副双持单手兵刃' },
  '4B': { tags: ['one_hand_axe', 'two_hand_sword', 'two_hand_mace'], labelCn: '战斧 / 重剑 / 重锤' },
  '4C': { tags: ['two_hand_sword', 'two_hand_mace', 'polearm'], labelCn: '双手巨剑 / 重锤 / 长柄' },
  '5A': { tags: ['scepter', 'light_shield', 'tower_shield'], labelCn: '权杖 + 圣盾' },
  '5B': { tags: ['scepter', 'round_shield', 'tower_shield'], labelCn: '单手兵刃 + 圣盾' },
  '5C': { tags: ['scepter', 'wand', 'light_shield', 'tower_shield'], labelCn: '圣律权杖 + 圣盾' },
  '6A': { tags: ['claw', 'dagger', 'caster_focus'], labelCn: '腕刃 / 短刃 / 秘器' },
  '6B': { tags: ['claw', 'iron_boot', 'light_boot'], labelCn: '聚气腕爪 + 武道战靴' },
  '6C': { tags: ['claw', 'dagger'], labelCn: '双持腕刃 / 影毒短刃' },
  '7A': { tags: ['bow', 'heavy_crossbow', 'hand_crossbow'], labelCn: '长弓 / 重弩 / 双持手弩' },
  '7B': { tags: ['javelin', 'throwing_knife', 'throwing_axe'], labelCn: '投枪 / 飞刀 / 飞斧' },
  '8A': { tags: ['staff', 'wand', 'spirit_crown'], labelCn: '自然长杖 / 灵冠' },
  '8B': { tags: ['two_hand_mace', 'polearm', 'spirit_crown'], labelCn: '变形重兵 / 灵冠' },
  '8C': { tags: ['staff', 'bow', 'spirit_crown'], labelCn: '灵冠 / 猎弓 / 图腾杖' },
};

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
    strikesPerAction: (comp?.tags ?? []).includes('dual_wield') || (comp?.tags ?? []).includes('charge_spend') || (comp?.tags ?? []).includes('shadow_exec') ? 2 : 1,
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
  const priAttr: 'str' | 'dex' | 'ene' =
    pm.masteryId === '5A' || pm.masteryId === '5C' ? 'ene'
      : classId === 'c4_bloodsworn' || classId === 'c5_paladin' ? 'str'
        : classId === 'c6_assassin' || classId === 'c7_ranger' ? 'dex' : 'ene';
  return {
    code,
    masteryCodeV4: pm.masteryId,
    name: pm.label,
    primaryAttribute: priAttr,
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
  const explicitElem = sm.transmutationChannels.find((c) => c.toElements?.length)?.toElements?.[0];
  if (explicitElem) return explicitElem;
  for (const r of sm.resonanceChoices) {
    for (const t of r.focusTags) {
      if (t === 'fire' || t === 'cold' || t === 'light' || t === 'poison' || t === 'magic' || t === 'phys') return t;
    }
  }
  if (sm.classId === 'c4_bloodsworn' || sm.classId === 'c7_ranger') return 'phys';
  if (sm.classId === 'c1_elementalist' || sm.masteryId === '6A' || sm.masteryId === '5C') return 'light';
  if (sm.masteryId === '2B' || sm.masteryId === '2C' || sm.masteryId === '6C') return 'poison';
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
      desc: x.replacesSlot ? '会替换原有技能，请留意技能栏变化。' : x.requiresCompanionOrMercenary ? '需要随从或召唤物一起作战。' : '在传承栏投入第 1 点解锁。',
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
