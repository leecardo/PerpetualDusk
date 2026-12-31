/**
 * PerpetualDusk V4.1 · Unified Sprite & Icon Resolver for 90 Bases, 160 Grail Uniques/Sets/MIs,
 * 24 Runes (R01..R24), 24 Six-Color Four-Grade Gems, Jewels, 24 Relics/Sunders/Skillers, and 4 Currencies.
 * Automatically honors `StageBridge.tier` (`hd2d_diorama` vs `fc_8bit`) via `StageBridge.nanoBananaRaw`.
 */

import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';

export const V41_BASE_EXACT_ICON_MAP: Readonly<Record<string, string>> = Object.freeze({
  // 01 Broadsword (one_hand_sword)
  v41_base_01_broadsword_norm: 'eq_crystal_sword',
  v41_base_01_broadsword_exc: 'eq_dimensional_blade',
  v41_base_01_broadsword_eli: 'eq_sword_blade',
  // 02 Waraxe (one_hand_axe) — NEW Nano Banana sprites
  v41_base_02_waraxe_norm: 'eq_war_axe_1h',
  v41_base_02_waraxe_exc: 'eq_war_axe_1h',
  v41_base_02_waraxe_eli: 'eq_cleaver_axe_eli',
  // 03 Scepter (scepter) — NEW Nano Banana sprite
  v41_base_03_scepter_norm: 'eq_holy_scepter',
  v41_base_03_scepter_exc: 'eq_holy_scepter',
  v41_base_03_scepter_eli: 'eq_holy_scepter',
  // 04 Claw (claw)
  v41_base_04_claw_norm: 'eq_wrist_blade',
  v41_base_04_claw_exc: 'eq_greater_talons',
  v41_base_04_claw_eli: 'eq_phoenix_talon',
  // 05 Dagger (dagger) — NEW Nano Banana sprites
  v41_base_05_dagger_norm: 'eq_venom_dagger',
  v41_base_05_dagger_exc: 'eq_venom_dagger',
  v41_base_05_dagger_eli: 'eq_void_kris',
  // 06 Greatsword (two_hand_sword)
  v41_base_06_greatsword_norm: 'eq_chainblade',
  v41_base_06_greatsword_exc: 'eq_greatsword_chain',
  v41_base_06_greatsword_eli: 'eq_greatsword_chain',
  // 07 Maul (two_hand_mace) — NEW Nano Banana sprite
  v41_base_07_maul_norm: 'eq_feral_maul_staff',
  v41_base_07_maul_exc: 'eq_titan_maul',
  v41_base_07_maul_eli: 'eq_titan_maul',
  // 08 Halberd (polearm)
  v41_base_08_halberd_norm: 'eq_voulge_pole',
  v41_base_08_halberd_exc: 'eq_bec_halberd',
  v41_base_08_halberd_eli: 'eq_thunder_halberd',
  // 09 Bow (bow)
  v41_base_09_bow_norm: 'eq_hunter_bow',
  v41_base_09_bow_exc: 'eq_razor_bow',
  v41_base_09_bow_eli: 'eq_hydra_bow',
  // 10 Arbalest (heavy_crossbow) — NEW Nano Banana elite siege arbalest
  v41_base_10_arbalest_norm: 'eq_crossbow',
  v41_base_10_arbalest_exc: 'eq_crossbow',
  v41_base_10_arbalest_eli: 'eq_siege_arbalest',
  // 11 Hand Crossbow (hand_crossbow)
  v41_base_11_hand_xbow_norm: 'eq_hand_xbow',
  v41_base_11_hand_xbow_exc: 'eq_hand_xbow',
  v41_base_11_hand_xbow_eli: 'eq_twin_repeater',
  // 12 Quiver (quiver)
  v41_base_12_quiver_norm: 'eq_hunting_quiver',
  v41_base_12_quiver_exc: 'eq_quiver_arrows',
  v41_base_12_quiver_eli: 'eq_bladed_quiver',
  // 13 Javelin (javelin)
  v41_base_13_javelin_norm: 'eq_lance_spear',
  v41_base_13_javelin_exc: 'eq_stygian_pike',
  v41_base_13_javelin_eli: 'eq_javelin_spear',
  // 14 Throwing Knife (throwing_knife) — NEW Nano Banana sprite
  v41_base_14_throw_knife_norm: 'eq_throwing_knives',
  v41_base_14_throw_knife_exc: 'eq_throwing_knives',
  v41_base_14_throw_knife_eli: 'eq_throwing_knives',
  // 15 Throwing Axe (throwing_axe) — NEW Nano Banana sprite
  v41_base_15_throw_axe_norm: 'eq_throwing_axes',
  v41_base_15_throw_axe_exc: 'eq_throwing_axes',
  v41_base_15_throw_axe_eli: 'eq_throwing_axes',
  // 16 Wand (wand)
  v41_base_16_wand_norm: 'eq_necro_wand',
  v41_base_16_wand_exc: 'eq_jared_stone',
  v41_base_16_wand_eli: 'eq_dimensional_shard',
  // 17 Staff (staff) — NEW Nano Banana 2H astral grand staff
  v41_base_17_staff_norm: 'eq_astral_grand_staff',
  v41_base_17_staff_exc: 'eq_astral_grand_staff',
  v41_base_17_staff_eli: 'eq_astral_grand_staff',
  // 18 Caster Focus (caster_focus) — Orb -> NEW Star Tome -> NEW Horadric Prism
  v41_base_18_focus_norm: 'eq_orb_staff',
  v41_base_18_focus_exc: 'eq_star_tome',
  v41_base_18_focus_eli: 'eq_horadric_prism',
  // 19 Light Shield (light_shield)
  v41_base_19_shield_light_norm: 'eq_kite_shield',
  v41_base_19_shield_light_exc: 'eq_royal_shield',
  v41_base_19_shield_light_eli: 'eq_zakarum_shield',
  // 20 Round Shield (round_shield)
  v41_base_20_shield_round_norm: 'eq_round_shield',
  v41_base_20_shield_round_exc: 'eq_bone_shield',
  v41_base_20_shield_round_eli: 'eq_bone_grim_shield',
  // 21 Tower Shield (tower_shield)
  v41_base_21_shield_tower_norm: 'eq_shield_totem',
  v41_base_21_shield_tower_exc: 'eq_monarch_shield',
  v41_base_21_shield_tower_eli: 'eq_monarch_shield',
  // 22 Light Boot (light_boot) — NEW Nano Banana winged martial light boots
  v41_base_22_boot_light_norm: 'eq_wind_light_boots',
  v41_base_22_boot_light_exc: 'eq_wind_light_boots',
  v41_base_22_boot_light_eli: 'eq_boots',
  // 23 Iron Boot (iron_boot)
  v41_base_23_boot_iron_norm: 'eq_heavy_boots',
  v41_base_23_boot_iron_exc: 'eq_myrmidon_greaves',
  v41_base_23_boot_iron_eli: 'eq_myrmidon_greaves',
  // 24 Heavy Helm (heavy_helm)
  v41_base_24_helm_heavy_norm: 'eq_skull_cap',
  v41_base_24_helm_heavy_exc: 'eq_full_helm',
  v41_base_24_helm_heavy_eli: 'eq_royal_crown',
  // 25 Spirit Crown (spirit_crown)
  v41_base_25_spirit_crown_norm: 'eq_wolf_head',
  v41_base_25_spirit_crown_exc: 'eq_antler_crown',
  v41_base_25_spirit_crown_eli: 'eq_circlet_diadem',
  // 26 Body Armor (body_armor)
  v41_base_26_body_armor_norm: 'eq_quilted_armor',
  v41_base_26_body_armor_exc: 'eq_mage_plate',
  v41_base_26_body_armor_eli: 'eq_sacred_armor',
  // 27 Gloves (gloves)
  v41_base_27_gloves_norm: 'eq_light_gauntlets',
  v41_base_27_gloves_exc: 'eq_sharkskin_gloves',
  v41_base_27_gloves_eli: 'eq_gloves',
  // 28 Belt (belt)
  v41_base_28_belt_norm: 'eq_plated_belt',
  v41_base_28_belt_exc: 'eq_spiderweb_sash',
  v41_base_28_belt_eli: 'eq_belt',
  // 29 Amulet (amulet)
  v41_base_29_amulet_norm: 'eq_amulet',
  v41_base_29_amulet_exc: 'eq_amulet',
  v41_base_29_amulet_eli: 'eq_pentagram_amulet',
  // 30 Ring (ring)
  v41_base_30_ring_norm: 'eq_ring',
  v41_base_30_ring_exc: 'eq_obsidian_ring',
  v41_base_30_ring_eli: 'eq_unique_band',
  v41_base_31_hex_skull_norm: 'eq_hex_skull_norm',
  v41_base_31_hex_skull_exc: 'eq_hex_skull_exc',
  v41_base_31_hex_skull_eli: 'eq_hex_skull_eli',
  v41_base_32_herald_shield_norm: 'eq_herald_shield',
  v41_base_32_herald_shield_exc: 'eq_herald_shield',
  v41_base_32_herald_shield_eli: 'eq_herald_shield',
  v41_base_33_shadow_claw_norm: 'eq_shadow_claw',
  v41_base_33_shadow_claw_exc: 'eq_shadow_claw',
  v41_base_33_shadow_claw_eli: 'eq_shadow_claw',
});

export const V41_RELIC_ICON_MAP: Readonly<Record<string, string>> = Object.freeze({
  v41_relic_sunder_phys: 'relic_sunder_phys',
  v41_relic_sunder_fire: 'relic_sunder_fire',
  v41_relic_sunder_cold: 'relic_sunder_cold',
  v41_relic_sunder_light: 'relic_sunder_light',
  v41_relic_sunder_poison: 'relic_sunder_poison',
  v41_relic_sunder_magic: 'relic_sunder_magic',
  v41_relic_grand_skiller_arcane: 'relic_skiller_arcane',
  v41_relic_grand_skiller_martial: 'relic_skiller_martial',
  v41_relic_grand_skiller_wild: 'relic_skiller_wild',
  v41_relic_grand_summon_pack: 'relic_grand_summon',
  v41_relic_grand_construct_clock: 'relic_grand_construct',
  v41_relic_grand_titan: 'eq_grand_charm',
  v41_relic_grand_stalker: 'eq_large_charm',
  v41_relic_grand_command: 'eq_charm_torch',
  v41_relic_grand_prismatic: 'eq_anni_soulstone',
  v41_relic_small_vitality: 'relic_small_vitality',
  v41_relic_small_ward: 'relic_small_ward_talisman',
  v41_relic_small_stride: 'relic_small_stride_fetish',
  v41_relic_small_meditation: 'relic_small_meditation',
  v41_relic_small_fortune_mf: 'relic_small_fortune_coin',
  v41_relic_small_tri_elem: 'relic_small_tri_elem',
  v41_relic_small_venom_arcane: 'relic_small_venom_arcane',
  v41_relic_small_dual_haste: 'relic_small_haste_gear',
  v41_relic_small_crimson_edge: 'relic_small_crimson_fang',
});

export const V41_CURRENCY_ICON_MAP: Readonly<Record<string, string>> = Object.freeze({
  gold: 'cur_gold_coins',
  arcaneDust: 'cur_arcane_dust',
  forgeShards: 'cur_forge_shards',
  worldstoneEmbers: 'cur_worldstone_ember',
  miasmaEssence: 'cur_miasma_essence',
  stygianSigil: 'cur_stygian_sigil',
});

export function isV41PixelIconMode(): boolean {
  return typeof StageBridge !== 'undefined' && StageBridge.tier === 'fc_8bit';
}

export function getV41SpriteIconUriByKey(iconKey: string): string {
  if (!iconKey || typeof StageBridge === 'undefined' || !StageBridge.nanoBananaRaw) return '';
  const bank = StageBridge.tier === 'fc_8bit'
    ? (StageBridge.nanoBananaRaw.fc8_icons || {})
    : (StageBridge.nanoBananaRaw.hd2d_icons || {});
  const entry = bank[iconKey];
  return typeof entry === 'string' ? entry : (entry && entry.uri ? entry.uri : '');
}

export function resolveV41EquipmentIconKey(baseId: string, rarity = 'normal'): string {
  if ((rarity === 'unique' || rarity === 'set' || rarity === 'crafted') && baseId.startsWith('v41_base_29_amulet')) {
    return 'eq_pentagram_amulet';
  }
  if ((rarity === 'unique' || rarity === 'set') && baseId.startsWith('v41_base_30_ring')) {
    return 'eq_unique_band';
  }
  return V41_BASE_EXACT_ICON_MAP[baseId] || 'eq_sword_blade';
}

export function getV41EquipmentIconUri(baseId: string, rarity = 'normal'): string {
  return getV41SpriteIconUriByKey(resolveV41EquipmentIconKey(baseId, rarity));
}

export function resolveV41RuneIconKey(runeId: string): string {
  const m = /^R(\d{1,2})$/i.exec(String(runeId || '').trim());
  if (m) {
    const num = Math.max(1, Math.min(24, Number(m[1])));
    return `rune_r${String(num).padStart(2, '0')}`;
  }
  return 'rune_r01';
}

export function getV41RuneIconUri(runeId: string): string {
  return getV41SpriteIconUriByKey(resolveV41RuneIconKey(runeId));
}

export function resolveV41GemIconKey(gemId: string): string {
  const clean = String(gemId || '').trim();
  if (/^gem_(ruby|sapphire|topaz|emerald|amethyst|bonestone)_g[1-4]$/.test(clean)) {
    return clean;
  }
  return 'gem_ruby_g4';
}

export function getV41GemIconUri(gemId: string): string {
  return getV41SpriteIconUriByKey(resolveV41GemIconKey(gemId));
}

export function resolveV41JewelIconKey(rarityOrSeries: string, label = ''): string {
  if (rarityOrSeries === 'unique') {
    if (label.includes('时序刻面')) return 'eq_keystone_jewel';
    return 'eq_jewel_facet';
  }
  return 'eq_rare_jewel';
}

export function getV41JewelIconUri(rarityOrSeries: string, label = ''): string {
  return getV41SpriteIconUriByKey(resolveV41JewelIconKey(rarityOrSeries, label));
}

export function resolveV41RelicIconKey(relicDefId: string, isSunder = false, size = 1): string {
  if (V41_RELIC_ICON_MAP[relicDefId]) return V41_RELIC_ICON_MAP[relicDefId];
  if (isSunder) return 'relic_sunder_magic';
  return size >= 2 ? 'eq_grand_charm' : 'eq_small_charm';
}

export function getV41RelicIconUri(relicDefId: string, isSunder = false, size = 1): string {
  return getV41SpriteIconUriByKey(resolveV41RelicIconKey(relicDefId, isSunder, size));
}

export function getV41CurrencyIconUri(currencyKey: 'gold' | 'arcaneDust' | 'forgeShards' | 'worldstoneEmbers' | 'miasmaEssence' | 'stygianSigil'): string {
  return getV41SpriteIconUriByKey(V41_CURRENCY_ICON_MAP[currencyKey] || 'cur_gold_coins');
}

export function renderV41IconBoxHtml(
  uri: string,
  sizeCls = 'w-9 h-9',
  imgCls = 'w-7 h-7',
  borderCls = 'border-[#4a3c2a]',
  extraImgCls = '',
): string {
  if (!uri) return '';
  const pix = isV41PixelIconMode() ? 'image-rendering:pixelated;' : '';
  return `<span class="${sizeCls} rounded-md bg-black/80 border ${borderCls} inline-flex items-center justify-center shrink-0 overflow-hidden"><img src="${uri}" alt="" class="${imgCls} object-contain ${extraImgCls}" style="${pix}" /></span>`;
}

export function renderV41InlineMiniIconHtml(uri: string, imgCls = 'w-4 h-4'): string {
  if (!uri) return '';
  const pix = isV41PixelIconMode() ? 'image-rendering:pixelated;' : '';
  return `<img src="${uri}" alt="" class="${imgCls} inline-block align-middle object-contain shrink-0" style="${pix}" />`;
}

export function rarityBorderClassV41(rarity: string): string {
  if (rarity === 'unique' || rarity === 'runeword') return 'border-amber-500/80 shadow-[0_0_10px_rgba(245,158,11,0.22)]';
  if (rarity === 'set' || rarity === 'monster_infrequent') return 'border-emerald-500/75';
  if (rarity === 'crafted') return 'border-orange-500/75';
  if (rarity === 'rare') return 'border-yellow-500/70';
  if (rarity === 'magic') return 'border-sky-500/70';
  return 'border-stone-700/85';
}
