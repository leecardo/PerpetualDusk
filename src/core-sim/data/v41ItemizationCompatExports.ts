/**
 * PerpetualDusk V4.1 · Pure V4.1-Derived Itemization Compatibility Exports
 * Replaces the 5 retired legacy JSON files (`legacy-item-data`, `legacy-item-data`, `legacy-item-data`,
 * `legacy-item-data`, `legacy-item-data` — physically deleted) by deriving all legacy compatibility
 * views strictly from V4.1 formal TypeScript single-source catalogs (`src/core-sim/v4/itemization`).
 */

import type { ItemBaseCategoryV41 } from '../v4/contracts/index';
import { ALL_18_UNIQUE_FACET_JEWELS_V41 } from '../v4/itemization/gemsAndJewelsV41';
import { ALL_24_RUNES_V41 } from '../v4/itemization/runesV41';
import { ALL_36_RUNEWORDS_V41 } from '../v4/itemization/runewordsV41';
import { FORMAL_CATALOG_V41 } from '../v4/itemization/basesArmorJewelryV41';
import { ALL_18_THREE_PIECE_SETS_V41 } from '../v4/itemization/sets18ThreePieceV41';
import { ALL_18_MONSTER_INFREQUENTS_V41 } from '../v4/itemization/monsterInfrequents18V41';
import { V46_UNIQUES_15 } from '../v4/itemization/endgameCatalogV46';
import { V41_UNIQUES_C1_TO_C4_36 } from '../v4/itemization/uniquesC1ToC4V41';
import { V41_UNIQUES_C5_TO_C8_36 } from '../v4/itemization/uniquesC5ToC8V41';
import { V41_UNIQUES_WEAPON_LADDER_16 } from '../v4/itemization/uniquesWeaponLadder16V41';
const ALL_72_UNIQUES_V41 = [...V41_UNIQUES_C1_TO_C4_36, ...V41_UNIQUES_C5_TO_C8_36, ...V41_UNIQUES_WEAPON_LADDER_16, ...V46_UNIQUES_15];
const ALL_54_SET_PIECES_V41 = ALL_18_THREE_PIECE_SETS_V41.flatMap((s) => s.pieces.map((p) => ({
  catalogId: p.catalogId, label: p.label, setId: s.setId, setPieceId: p.setPieceId, baseId: p.baseId,
  minDifficulty: s.minDifficulty, minAreaLevel: FORMAL_CATALOG_V41.getBaseById(p.baseId)?.reqLevel ?? 38,
  initialSockets: p.initialSockets, mechanismLabel: `${s.setLabel}部件 · ${s.twoPieceBonusLabel}`,
})));

const CATEGORY_TO_COMPAT_BASE_ID: Readonly<Record<ItemBaseCategoryV41, string>> = {
  one_hand_sword: 'phase_blade',
  one_hand_axe: 'dimensional_blade',
  scepter: 'flail',
  claw: 'runic_talons',
  dagger: 'wrist_blade',
  two_hand_sword: 'colossus_blade',
  two_hand_mace: 'elder_feral_staff',
  polearm: 'primal_thunder_halberd',
  bow: 'hydra_bow',
  heavy_crossbow: 'repeater_xbow',
  hand_crossbow: 'inquisitor_hand_xbow',
  quiver: 'bladed_quiver',
  javelin: 'titan_matriarch_jav',
  throwing_knife: 'wrist_blade',
  throwing_axe: 'knout',
  wand: 'oaken_wand',
  staff: 'elder_feral_staff',
  caster_focus: 'dimensional_shard',
  light_shield: 'kite_shield',
  round_shield: 'round_shield',
  tower_shield: 'monarch',
  light_boot: 'battle_boots',
  iron_boot: 'myrmidon_greaves',
  heavy_helm: 'corona',
  spirit_crown: 'diadem',
  body_armor: 'archon_plate',
  gloves: 'vampirebone_gloves',
  belt: 'spiderweb_sash',
  amulet: 'amulet_base',
  ring: 'ring_base',
};

const CATEGORY_TO_COMPAT_SUBTYPE: Readonly<Record<ItemBaseCategoryV41, string>> = {
  one_hand_sword: 'sword',
  one_hand_axe: 'sword',
  scepter: 'mace',
  claw: 'claw',
  dagger: 'sword',
  two_hand_sword: 'sword',
  two_hand_mace: 'mace',
  polearm: 'polearm',
  bow: 'bow',
  heavy_crossbow: 'bow',
  hand_crossbow: 'bow',
  quiver: 'quiver',
  javelin: 'spear',
  throwing_knife: 'sword',
  throwing_axe: 'mace',
  wand: 'orb',
  staff: 'staff',
  caster_focus: 'orb',
  light_shield: 'shield',
  round_shield: 'shield',
  tower_shield: 'shield',
  light_boot: 'boots',
  iron_boot: 'boots',
  heavy_helm: 'helm',
  spirit_crown: 'circlet',
  body_armor: 'body_armor',
  gloves: 'gloves',
  belt: 'belt',
  amulet: 'amulet',
  ring: 'ring',
};

function resolveCompatBaseId(v41BaseId: string): string {
  const b = FORMAL_CATALOG_V41.getBaseById(v41BaseId);
  return b ? CATEGORY_TO_COMPAT_BASE_ID[b.category] ?? 'phase_blade' : 'phase_blade';
}

export const RUNES: any[] = ALL_24_RUNES_V41.map((r, idx) => {
  const order = idx + 1;
  return {
    id: r.runeId,
    order,
    reqLevel: r.reqLevel,
    dropWeight: Math.max(4, 120 - order * 4),
    name: `${order}# ${r.label}`,
    eff: {
      weapon: ['enhanced_damage_pct', 12 + order * 2],
      armor: ['flat_defense', 14 + order * 3],
      shield: ['all_resistances', Math.min(20, 5 + Math.floor(order / 2))],
    },
  };
});

export const RUNE_MAP: Record<string, any> = Object.fromEntries(RUNES.map((r) => [r.id, r]));

export const RUNEWORDS: any[] = ALL_36_RUNEWORDS_V41.map((rw) => {
  const allowedSubTypes = Array.from(
    new Set(rw.allowedCategories.map((c) => CATEGORY_TO_COMPAT_SUBTYPE[c]).filter(Boolean)),
  );
  const formula = rw.sequence.map((rid) => RUNE_MAP[rid]?.name ?? rid).join(' + ');
  return {
    id: rw.runewordId,
    name: rw.label,
    desc: `${rw.sequence.length}孔载体：${formula} (需Lv.${rw.reqLevel})`,
    allowedSubTypes,
    seq: [...rw.sequence],
    reqLevel: rw.reqLevel,
    mods: [
      ['enhanced_damage_pct', 35, 65],
      ['all_resistances', 10, 20],
    ],
  };
});

export const UNIQUES: any[] = [
  ...ALL_72_UNIQUES_V41.map((u) => ({
    id: u.catalogId,
    name: u.label,
    baseId: resolveCompatBaseId(u.baseId),
    v41BaseId: u.baseId,
    qlvl: FORMAL_CATALOG_V41.getBaseById(u.baseId)?.reqLevel ?? 20,
    fixedSockets: u.initialSockets,
    isMonsterInfrequent: false,
    mods: [
      ['all_skills', 1, 1],
      ['max_life', 45, 75],
    ],
  })),
  ...ALL_18_MONSTER_INFREQUENTS_V41.map((m) => ({
    id: m.catalogId,
    name: m.label,
    baseId: resolveCompatBaseId(m.baseId),
    v41BaseId: m.baseId,
    qlvl: FORMAL_CATALOG_V41.getBaseById(m.baseId)?.reqLevel ?? 20,
    fixedSockets: m.initialSockets,
    isMonsterInfrequent: true,
    mods: [
      ['enhanced_damage_pct', 30, 55],
      ['max_life', 35, 65],
    ],
  })),
];

export const SET_ITEMS: any[] = ALL_54_SET_PIECES_V41.map((p) => ({
  id: p.catalogId,
  setId: p.setId ?? 'v41_set',
  name: p.label,
  baseId: resolveCompatBaseId(p.baseId),
  v41BaseId: p.baseId,
  qlvl: p.minAreaLevel,
  fixedSockets: p.initialSockets,
  mods: [
    ['max_life', 40, 60],
    ['all_resistances', 8, 15],
  ],
  partialMods: [],
}));

export const TAL_RASHA_GLOBAL_TIERS: any[] = [];

export const SET_FAMILIES: Record<string, any> = Object.fromEntries(
  ALL_18_THREE_PIECE_SETS_V41.map((s) => [
    s.setId,
    {
      id: s.setId,
      name: s.setLabel,
      fullPieces: 3,
      pieces: s.pieces.map((p) => p.catalogId),
      tiers: [
        { count: 2, label: s.twoPieceBonusLabel, mods: [['max_life', 60]] },
        { count: 3, label: s.threePieceBonusLabel, mods: [['all_skills', 2]] },
      ],
    },
  ]),
);

export const HORADRIC_JEWELS: any[] = ALL_18_UNIQUE_FACET_JEWELS_V41.map((f) => ({
  id: f.facetDefId,
  name: f.label,
  short: `❖${f.label.replace(/^.*?·/, '')}`,
  tier: 'unique',
  cls: 'q-unique',
  desc: `${f.label}（Lv.${f.reqLevel} 同名同系唯一刻面宝珠）`,
  mods: [
    ['enemy_light_res_pierce', 5],
    ['keystone_synergy_pct', 5],
  ],
}));

export const JEWEL_MAP: Record<string, any> = Object.fromEntries(HORADRIC_JEWELS.map((j) => [j.id, j]));

export const RARE_JEWEL_PREFIXES: string[] = ['绯红', '星辉', '雷鸣', '霜魄', '蚀骨', '秘银'];
export const RARE_JEWEL_SUFFIXES: string[] = ['狂热之珠', '破界之珠', '圣佑之珠', '迅捷之珠'];
export const RARE_JEWEL_AFFIX_POOL: any[] = [
  { stat: 'enhanced_damage_pct', min: 18, max: 36, tag: (v: number) => `+${v}%ED` },
  { stat: 'increased_attack_speed', min: 7, max: 15, tag: (v: number) => `+${v}%IAS` },
  { stat: 'faster_cast_rate', min: 6, max: 12, tag: (v: number) => `+${v}%FCR` },
  { stat: 'all_resistances', min: 6, max: 12, tag: (v: number) => `+${v}%全抗` },
  { stat: 'max_life', min: 20, max: 45, tag: (v: number) => `+${v}生命` },
];
