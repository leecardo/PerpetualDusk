/**
 * PerpetualDusk V4.8 · M04 Representative 24-Item Upgrade Manifest,
 * Legacy Save Memory Patch / Zero-Double-Registration Deduplicator &
 * Single-Shot Offline Qualification Rule-Upgrade Reverify Predicate (§2.3 / §4.3 / §5.4 / §7)
 */

import type {
  BaseKindV4,
  ChronicleSaveEnvelopeV41,
  ElementV4,
  EquipmentInstanceV41,
  EquipmentStatPayloadV41,
} from '../contracts/index.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';

export const V48_RULE_REVERIFY_SCHEMA_TAG = 'v4.8.0' as const;

export type V48LegacyUpgradeScope =
  | 'scope_A_memory_patch'
  | 'scope_B_catalog_upgrade'
  | 'scope_C_new_drop_only';

export type V48RepresentativeCategory = 'unique' | 'set' | 'runeword' | 'monster_infrequent';
export type V48GrantedTriggerSpec = NonNullable<EquipmentStatPayloadV41['grantedTrigger']>;
export type V48TriggerOriginKind =
  | 'catalog_mechanism'
  | 'set_3pc_bonus'
  | 'runeword_payload'
  | 'fixed_affix_memory_patch';

export interface V48CatalogUpgradeEntry {
  readonly id: string;
  readonly labelZh: string;
  readonly category: V48RepresentativeCategory;
  readonly legacyScope: 'scope_A_memory_patch' | 'scope_B_catalog_upgrade';
  readonly triggerOrigin: V48TriggerOriginKind;
  readonly effectId: string;
  readonly stageVfxKey: string;
  readonly beneficiaryRoutes: readonly string[];
  readonly countsInGrail187: boolean;
  readonly grantedTrigger: V48GrantedTriggerSpec;
}

function mkTrig(
  effectId: string,
  hook: V48GrantedTriggerSpec['hook'],
  allowedBases: readonly BaseKindV4[],
  personalIcdFrames: number,
  independentManaCost: number,
  baseChance: number,
  damageScalar: number,
  element: ElementV4,
  extra?: { readonly hooks?: V48GrantedTriggerSpec['hooks']; readonly groupIcdId?: string; readonly groupIcdFrames?: number },
): V48GrantedTriggerSpec {
  return Object.freeze({
    effectId, hook,
    ...(extra?.hooks ? { hooks: Object.freeze([...extra.hooks]) } : {}),
    allowedBases: Object.freeze([...allowedBases]),
    personalIcdFrames,
    ...(extra?.groupIcdId ? { groupIcdId: extra.groupIcdId, groupIcdFrames: extra.groupIcdFrames ?? personalIcdFrames } : {}),
    independentManaCost, baseChance, damageScalar, element,
  });
}

function mkEntry(
  id: string, labelZh: string, category: V48RepresentativeCategory,
  legacyScope: 'scope_A_memory_patch' | 'scope_B_catalog_upgrade',
  triggerOrigin: V48TriggerOriginKind, stageVfxKey: string,
  beneficiaryRoutes: readonly string[], grantedTrigger: V48GrantedTriggerSpec,
): V48CatalogUpgradeEntry {
  return Object.freeze({
    id, labelZh, category, legacyScope, triggerOrigin,
    effectId: grantedTrigger.effectId, stageVfxKey,
    beneficiaryRoutes: Object.freeze([...beneficiaryRoutes]),
    countsInGrail187: category !== 'runeword',
    grantedTrigger,
  });
}

export const V48_REPRESENTATIVE_CATALOG_MANIFEST: readonly V48CatalogUpgradeEntry[] = Object.freeze([
  // 1..14 Uniques (3 scope_A + 11 scope_B)
  mkEntry('v41_uniq_c1_frostfire_mantle', '霜烬交织秘铠', 'unique', 'scope_A_memory_patch', 'catalog_mechanism',
    'vfx_frost_nova_ring', ['1B', '5B'],
    mkTrig('uniq_c1_shield_frost', 'on_shield_broken', ['S', 'W', 'B'], 125, 0, 1.0, 120, 'cold',
      { hooks: ['on_shield_broken', 'on_block'], groupIcdId: 'grp_shield_frost', groupIcdFrames: 125 })),
  mkEntry('v41_uniq_c1_surge_gloves', '感电脉搏护手', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_lightning_arc', ['1A'],
    mkTrig('proc_arc_bolt', 'on_effective_hit', ['S', 'W'], 12, 3, 0.35, 90, 'light')),
  mkEntry('v41_uniq_c2_plague_fang', '腐疫凋零骨匕', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_plague_catalysis', ['2B'],
    mkTrig('proc_catalysis_spore_bloom', 'on_ailment_catalysis', ['W', 'S'], 30, 3, 0.70, 135, 'poison',
      { groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30 })),
  mkEntry('v41_uniq_c2_shroud_of_ash', '裹尸布冥铠', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_necrotic_curse', ['2B', '2C'],
    mkTrig('proc_kill_soul_feast', 'on_kill', ['W', 'S', 'B', 'K', 'C'], 25, 0, 0.50, 120, 'magic',
      { groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25 })),
  mkEntry('v41_uniq_c3_nebula_band', '星云坍缩指环', 'unique', 'scope_A_memory_patch', 'fixed_affix_memory_patch',
    'vfx_lightning_arc', ['3B', '3A'],
    mkTrig('proc_arc_bolt', 'on_effective_hit', ['W', 'S', 'B', 'K', 'C'], 12, 3, 0.35, 83, 'light')),
  mkEntry('v41_uniq_c4_ragnarok_blade', '血誓诸神巨剑', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_parry_counter_flash', ['4A', '4C'],
    mkTrig('proc_parry_riposte', 'on_parry', ['W', 'C'], 15, 0, 0.60, 130, 'phys',
      { groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15 })),
  mkEntry('v41_uniq_c4_crimson_gauntlets', '沸血断筋战手', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_plague_catalysis', ['4A', '4B'],
    mkTrig('proc_catalysis_spore_bloom', 'on_ailment_catalysis', ['W', 'S', 'C'], 30, 3, 0.70, 95, 'poison',
      { groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30 })),
  mkEntry('v41_uniq_c5_zakarum_herald', '撒卡兰姆圣垒盾', 'unique', 'scope_A_memory_patch', 'fixed_affix_memory_patch',
    'vfx_holy_pulse_wave', ['5B'],
    mkTrig('proc_holy_pulse', 'on_block', ['W', 'S', 'B', 'K', 'C'], 15, 0, 0.75, 110, 'magic')),
  mkEntry('v41_uniq_c6_bartuc_talon', '幽影裂魂凤爪', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_parry_counter_flash', ['6C', '6B', '6A'],
    mkTrig('proc_parry_riposte', 'on_parry', ['W', 'C'], 15, 0, 0.60, 115, 'phys',
      { groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15 })),
  mkEntry('v41_uniq_c6_shadowveil_garb', '夜幕无影轻铠', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_splitting_knives', ['6B', '6C', '7A', '7B'],
    mkTrig('proc_dodge_shadow_dart', 'on_dodge', ['W', 'K', 'C'], 20, 2, 0.65, 85, 'poison',
      { groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20 })),
  mkEntry('v41_uniq_c7_windrunner_boots', '踏风巡林轻靴', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_splitting_knives', ['7A', '7B', '6B'],
    mkTrig('proc_dodge_shadow_dart', 'on_dodge', ['W', 'K', 'C'], 20, 2, 0.65, 55, 'poison',
      { groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20 })),
  mkEntry('v46_uni_6C_claw_crimson_artery', '绯红裂脉爪', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_plague_catalysis', ['6C'],
    mkTrig('proc_catalysis_spore_bloom', 'on_ailment_catalysis', ['W', 'C'], 30, 3, 0.70, 160, 'poison',
      { groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30 })),
  mkEntry('v46_uni_6C_claw_jade_shadow', '翠影噬魂爪', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_necrotic_curse', ['6C'],
    mkTrig('proc_kill_soul_feast', 'on_kill', ['W', 'S', 'B', 'K', 'C'], 25, 0, 0.50, 140, 'magic',
      { groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25 })),
  mkEntry('v41_uniq_c8_alpha_pelt', '荒原狼王图腾铠', 'unique', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_splitting_knives', ['8B'],
    mkTrig('proc_dodge_shadow_dart', 'on_dodge', ['W', 'K', 'C'], 20, 2, 0.65, 110, 'poison',
      { groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20 })),
  // 15..18 Three-piece Sets (3 scope_B + 1 scope_A)
  mkEntry('v41_set_2B_venom_ossuary', '腐骨凋零三件套', 'set', 'scope_B_catalog_upgrade', 'set_3pc_bonus',
    'vfx_plague_catalysis', ['2B'],
    mkTrig('proc_catalysis_spore_bloom', 'on_ailment_catalysis', ['W', 'S'], 30, 3, 0.70, 150, 'poison',
      { groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30 })),
  mkEntry('v41_set_4A_bloodreaver', '赤潮断脉三件套', 'set', 'scope_B_catalog_upgrade', 'set_3pc_bonus',
    'vfx_parry_counter_flash', ['4A'],
    mkTrig('proc_parry_riposte', 'on_parry', ['W', 'C'], 15, 0, 0.60, 90, 'phys',
      { groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15 })),
  mkEntry('v41_set_6B_phoenix_stride', '涅槃武道三件套', 'set', 'scope_B_catalog_upgrade', 'set_3pc_bonus',
    'vfx_splitting_knives', ['6B'],
    mkTrig('proc_dodge_shadow_dart', 'on_dodge', ['W', 'K', 'C'], 20, 2, 0.65, 105, 'poison',
      { groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20 })),
  mkEntry('v41_set_cathedral', '圣垒大教堂三件套', 'set', 'scope_A_memory_patch', 'fixed_affix_memory_patch',
    'vfx_holy_pulse_wave', ['5B'],
    mkTrig('proc_holy_pulse', 'on_block', ['W', 'S', 'B', 'K', 'C'], 15, 0, 0.75, 81, 'magic')),
  // 19..22 Runewords (1 scope_A + 3 scope_B; excluded from Grail 187)
  mkEntry('v41_rw_c4_thunder_sky', '雷裂长空', 'runeword', 'scope_A_memory_patch', 'runeword_payload',
    'vfx_lightning_arc', ['7B'],
    mkTrig('rw_thunder_sky_arc', 'on_effective_hit', ['W'], 12, 3, 0.45, 115, 'light')),
  mkEntry('v41_rw_a4_blood_echo', '血誓残响', 'runeword', 'scope_B_catalog_upgrade', 'runeword_payload',
    'vfx_necrotic_curse', ['4A', '4B', '4C', '5B', '6C'],
    mkTrig('proc_kill_soul_feast', 'on_kill', ['W'], 25, 0, 0.50, 95, 'magic',
      { groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25 })),
  mkEntry('v41_rw_f4_void_dancer', '踏虚幻影', 'runeword', 'scope_B_catalog_upgrade', 'runeword_payload',
    'vfx_splitting_knives', ['6B', '6C', '7A', '7B'],
    mkTrig('proc_dodge_shadow_dart', 'on_dodge', ['W', 'K', 'C'], 20, 2, 0.65, 115, 'poison',
      { groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20 })),
  mkEntry('v46_rw_exile_vow', '圣誓壁垒', 'runeword', 'scope_B_catalog_upgrade', 'runeword_payload',
    'vfx_holy_pulse_wave', ['5B', '5C', '4B'],
    mkTrig('proc_holy_pulse', 'on_block', ['B', 'W'], 15, 0, 0.75, 135, 'magic')),
  // 23..24 Monster Infrequents (2 scope_B)
  mkEntry('v41_mi_crimson_cleaver', '特绿·渴血断界斧', 'monster_infrequent', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_parry_counter_flash', ['4A'],
    mkTrig('proc_parry_riposte', 'on_parry', ['W'], 15, 0, 0.60, 65, 'phys',
      { groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15 })),
  mkEntry('v46_mi_2C_oblivion_fetish', '特绿·遗忘骑士厄咒骨颅', 'monster_infrequent', 'scope_B_catalog_upgrade', 'catalog_mechanism',
    'vfx_necrotic_curse', ['2C'],
    mkTrig('proc_kill_soul_feast', 'on_kill', ['S', 'W'], 25, 0, 0.50, 85, 'magic',
      { groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25 })),
]);

import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import { getEndgameCatalogEntryByIdV41, getThreePieceSetByIdV41 } from './catalogUniquesAndSetsV41.js';
import { compileLoadoutToBattleWorldV4 } from './loadoutAggregatorV41.js';
import { collectItemPayloadsV43 } from './loadoutCapsAndCarriersV43.js';
import { getRunewordByIdV41 } from './runewordsV41.js';

export const V48_REPRESENTATIVE_24_IDS: readonly string[] = Object.freeze(
  V48_REPRESENTATIVE_CATALOG_MANIFEST.map((e) => e.id),
);

const MANIFEST_BY_ID_V48 = new Map<string, V48CatalogUpgradeEntry>(
  V48_REPRESENTATIVE_CATALOG_MANIFEST.map((e) => [e.id, e]),
);

export const V48_SCOPE_A_IDS: ReadonlySet<string> = new Set(
  V48_REPRESENTATIVE_CATALOG_MANIFEST.filter((e) => e.legacyScope === 'scope_A_memory_patch').map((e) => e.id),
);

export const V48_SCOPE_B_IDS: ReadonlySet<string> = new Set(
  V48_REPRESENTATIVE_CATALOG_MANIFEST.filter((e) => e.legacyScope === 'scope_B_catalog_upgrade').map((e) => e.id),
);

export const V48_UPGRADE_TRIGGER_BY_ID: Readonly<Record<string, V48GrantedTriggerSpec>> = Object.freeze(
  Object.fromEntries(V48_REPRESENTATIVE_CATALOG_MANIFEST.map((e) => [e.id, e.grantedTrigger])),
);

export function getV48CatalogUpgradeEntry(id?: string | null): V48CatalogUpgradeEntry | undefined {
  return id ? MANIFEST_BY_ID_V48.get(id) : undefined;
}

const DEFAULT_GROUP_ICD_BY_EFFECT_V48: Readonly<Record<string, { readonly groupIcdId: string; readonly groupIcdFrames: number }>> = Object.freeze({
  uniq_c1_shield_frost: { groupIcdId: 'grp_shield_frost', groupIcdFrames: 125 },
  proc_parry_riposte: { groupIcdId: 'grp_parry_riposte', groupIcdFrames: 15 },
  proc_dodge_shadow_dart: { groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20 },
  proc_kill_soul_feast: { groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25 },
  proc_catalysis_spore_bloom: { groupIcdId: 'grp_catalysis_spore_bloom', groupIcdFrames: 30 },
});

export function normalizeLegacyGrantedTriggerV48(gt: V48GrantedTriggerSpec): V48GrantedTriggerSpec {
  if (gt.effectId === 'uniq_c1_shield_frost') {
    if (gt.hooks?.length === 2 && gt.personalIcdFrames === 125 && gt.groupIcdId === 'grp_shield_frost' && gt.allowedBases.includes('B')) {
      return gt;
    }
    return Object.freeze({
      effectId: 'uniq_c1_shield_frost',
      hook: 'on_shield_broken',
      hooks: Object.freeze(['on_shield_broken', 'on_block'] as const),
      allowedBases: Object.freeze(['S', 'W', 'B'] as const),
      personalIcdFrames: 125,
      groupIcdId: 'grp_shield_frost',
      groupIcdFrames: 125,
      independentManaCost: 0,
      baseChance: 1.0,
      damageScalar: gt.damageScalar,
      element: 'cold',
    });
  }
  const grp = DEFAULT_GROUP_ICD_BY_EFFECT_V48[gt.effectId];
  if (grp && (!gt.groupIcdId || !gt.groupIcdFrames)) {
    return Object.freeze({ ...gt, groupIcdId: grp.groupIcdId, groupIcdFrames: grp.groupIcdFrames });
  }
  return gt;
}

export function normalizeAndDeduplicateItemPayloadsV48(
  item: EquipmentInstanceV41,
  rawList: readonly { readonly sourceTag: string; readonly payload: EquipmentStatPayloadV41 }[],
): readonly { readonly sourceTag: string; readonly payload: EquipmentStatPayloadV41 }[] {
  const list = [...rawList];
  const rwEntry = item.activeRunewordId ? MANIFEST_BY_ID_V48.get(item.activeRunewordId) : undefined;
  const rwTag = `${item.itemUid}:runeword`;
  let injectedCatalogRwEffectId: string | null = null;
  if (rwEntry && rwEntry.category === 'runeword') {
    const rwIdx = list.findIndex((e) => e.sourceTag === rwTag);
    if (rwIdx >= 0 && !list[rwIdx].payload.grantedTrigger) {
      list[rwIdx] = { sourceTag: rwTag, payload: { ...list[rwIdx].payload, grantedTrigger: rwEntry.grantedTrigger } };
      injectedCatalogRwEffectId = rwEntry.effectId;
    } else if (rwIdx < 0) {
      list.push({ sourceTag: rwTag, payload: { grantedTrigger: rwEntry.grantedTrigger } });
      injectedCatalogRwEffectId = rwEntry.effectId;
    }
  }
  const instanceEffectIds = new Set<string>();
  for (const entry of list) {
    const gt = entry.payload.grantedTrigger;
    if (!gt) continue;
    const isCatalogOrigin = entry.sourceTag.includes(':catalog:') || (entry.sourceTag === rwTag && injectedCatalogRwEffectId === gt.effectId);
    if (!isCatalogOrigin) instanceEffectIds.add(gt.effectId);
  }
  return list.map((entry) => {
    const gt = entry.payload.grantedTrigger;
    if (!gt) return entry;
    const isCatalogOrigin = entry.sourceTag.includes(':catalog:') || (entry.sourceTag === rwTag && injectedCatalogRwEffectId === gt.effectId);
    if (isCatalogOrigin && instanceEffectIds.has(gt.effectId)) {
      const { grantedTrigger: _omittedDup, ...rest } = entry.payload;
      return { sourceTag: entry.sourceTag, payload: rest };
    }
    const patched = normalizeLegacyGrantedTriggerV48(gt);
    return patched === gt ? entry : { sourceTag: entry.sourceTag, payload: { ...entry.payload, grantedTrigger: patched } };
  });
}

export interface UnknownItemRefInspectionV48 {
  readonly unavailable: boolean;
  readonly unknownKind: 'base' | 'catalog' | 'set' | 'runeword' | null;
  readonly unknownId: string | null;
  readonly noticeZh: string | null;
}

export function inspectUnknownItemReferenceV48(
  item: EquipmentInstanceV41,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): UnknownItemRefInspectionV48 {
  if (!catalog.getBaseById(item.baseId)) {
    return { unavailable: true, unknownKind: 'base', unknownId: item.baseId, noticeZh: '目录项暂不可用（底材未登记，已原样保留存档物品）' };
  }
  if (item.catalogRefId && !getEndgameCatalogEntryByIdV41(item.catalogRefId)) {
    return { unavailable: true, unknownKind: 'catalog', unknownId: item.catalogRefId, noticeZh: '目录项暂不可用（装备目录未登记，已原样保留存档物品）' };
  }
  if (item.setId && !getThreePieceSetByIdV41(item.setId)) {
    return { unavailable: true, unknownKind: 'set', unknownId: item.setId, noticeZh: '目录项暂不可用（套装未登记，已原样保留存档物品）' };
  }
  if (item.activeRunewordId && !getRunewordByIdV41(item.activeRunewordId)) {
    return { unavailable: true, unknownKind: 'runeword', unknownId: item.activeRunewordId, noticeZh: '目录项暂不可用（符语未登记，已原样保留存档物品）' };
  }
  return { unavailable: false, unknownKind: null, unknownId: null, noticeZh: null };
}

export type V48RuleUpgradeReverifyReason =
  | 'active_trigger'
  | 'scope_b_catalog_item'
  | 'merc_authorized_aura'
  | 'vanguard_6c_or_mobility_dodge';

export interface V48RuleUpgradeReverifyCheckResult {
  readonly affected: boolean;
  readonly matchedReasons: readonly V48RuleUpgradeReverifyReason[];
}

export function needsV48RuleUpgradeReverify(params: {
  readonly envelope: ChronicleSaveEnvelopeV41;
  readonly compiledSnapshot?: CompiledLoadoutSnapshotV41;
  readonly catalog?: ItemCatalogLookupV41;
  readonly effectiveDodgeChance?: number;
}): V48RuleUpgradeReverifyCheckResult {
  const cat = params.catalog ?? FORMAL_CATALOG_V41;
  const { envelope } = params;
  const snap = params.compiledSnapshot ?? compileLoadoutToBattleWorldV4({
    build: envelope.build, equippedBySlot: envelope.equippedBySlot,
    relicSatchel: envelope.relicSatchel, mercEquippedBySlot: envelope.mercEquippedBySlot,
    catalog: cat, difficulty: envelope.difficulty,
  });
  const reasons: V48RuleUpgradeReverifyReason[] = [];
  if (snap.equipmentTriggers.length > 0) reasons.push('active_trigger');
  const hasHeroScopeB = snap.heroWear.activeSlots.some((slot) => {
    const it = envelope.equippedBySlot[slot];
    return Boolean((it?.catalogRefId && V48_SCOPE_B_IDS.has(it.catalogRefId)) || (it?.activeRunewordId && V48_SCOPE_B_IDS.has(it.activeRunewordId)));
  });
  const hasSet3ScopeB = Object.entries(snap.activeSetCounts).some(([sid, cnt]) => cnt >= 3 && V48_SCOPE_B_IDS.has(sid));
  const hasMercScopeB = snap.mercWear.activeSlots.some((mSlot) => {
    const it = envelope.mercEquippedBySlot?.[mSlot];
    return Boolean((it?.catalogRefId && V48_SCOPE_B_IDS.has(it.catalogRefId)) || (it?.activeRunewordId && V48_SCOPE_B_IDS.has(it.activeRunewordId)));
  });
  if (hasHeroScopeB || hasSet3ScopeB || hasMercScopeB) reasons.push('scope_b_catalog_item');
  const hasMercAura = snap.mercWear.activeSlots.some((mSlot) => {
    const mItem = envelope.mercEquippedBySlot?.[mSlot];
    return mItem ? collectItemPayloadsV43(mItem, cat).some((e) => e.payload.allyAuraAuthorized === true || e.payload.allyDefenseAuraAuthorized === true) : false;
  });
  if (hasMercAura) reasons.push('merc_authorized_aura');
  const effDodge = Math.max(snap.dodgeChance, params.effectiveDodgeChance ?? 0);
  if (envelope.build.primaryMasteryId === '6C' || (snap.moveSpeedPct > 0 && effDodge > 0)) {
    reasons.push('vanguard_6c_or_mobility_dodge');
  }
  return Object.freeze({ affected: reasons.length > 0, matchedReasons: Object.freeze(reasons) });
}

export interface V48RuleUpgradeReverifyApplyResult {
  readonly applied: boolean;
  readonly alreadyApplied: boolean;
  readonly affected: boolean;
  readonly downgradedWaypointKeys: readonly string[];
  readonly matchedReasons: readonly V48RuleUpgradeReverifyReason[];
}

export function applyV48RuleUpgradeReverifyOnce(
  slot: Record<string, any> | null | undefined,
  envelope: ChronicleSaveEnvelopeV41,
  options?: {
    readonly compiledSnapshot?: CompiledLoadoutSnapshotV41;
    readonly catalog?: ItemCatalogLookupV41;
    readonly effectiveDodgeChance?: number;
  },
): V48RuleUpgradeReverifyApplyResult {
  if (!slot || typeof slot !== 'object') {
    return { applied: false, alreadyApplied: false, affected: false, downgradedWaypointKeys: [], matchedReasons: [] };
  }
  if (slot.v48RuleReverifyAppliedSchema === V48_RULE_REVERIFY_SCHEMA_TAG) {
    return { applied: false, alreadyApplied: true, affected: false, downgradedWaypointKeys: [], matchedReasons: [] };
  }
  const qualMap = (slot.waypointOfflineQualByKey ?? {}) as Record<string, any>;
  const unlockedKeys = Object.keys(qualMap).filter((k) => qualMap[k]?.status === 'unlocked');
  const check = needsV48RuleUpgradeReverify({ envelope, ...options });
  const downgraded: string[] = [];
  if (unlockedKeys.length > 0 && check.affected) {
    for (const k of unlockedKeys) {
      const q = qualMap[k];
      q.status = 'reverify_build_changed';
      q.nextWave = 1;
      q.samples = [];
      q.reverifyCompletedWaves = 0;
      downgraded.push(k);
    }
  }
  slot.v48RuleReverifyAppliedSchema = V48_RULE_REVERIFY_SCHEMA_TAG;
  return {
    applied: true,
    alreadyApplied: false,
    affected: check.affected,
    downgradedWaypointKeys: downgraded,
    matchedReasons: check.matchedReasons,
  };
}
