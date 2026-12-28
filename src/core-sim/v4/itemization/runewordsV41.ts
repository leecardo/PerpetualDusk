/**
 * PerpetualDusk V4.1 · 36 All-Carrier Runeword Matrix & Atomic Activation Matcher (docs/v4.1/03 §2)
 * Groups A(7) + B(5) + C(4) + D(6) + E(5) + F(4) + G(5) = 36 Runewords aligned strictly to 01 socket caps.
 */

import type {
  BaseKindV4,
  EquipmentStatPayloadV41,
  ItemBaseCategoryV41,
  ItemBaseDefinitionV41,
  RuneIdV41,
  SocketHostContextV41,
} from '../contracts/index.js';
import { ALL_90_ITEM_BASES_V41 } from './basesArmorJewelryV41.js';
import { getFormalRuneByIdV41 } from './runesV41.js';

export type RunewordGroupV41 =
  | 'A_melee_W'
  | 'B_bow_xbow_W'
  | 'C_throwing_W'
  | 'D_caster_S'
  | 'E_shield_B'
  | 'F_boot_K'
  | 'G_armor_crown_C';

export interface RunewordDefinitionV41 {
  readonly runewordId: string;
  readonly label: string;
  readonly group: RunewordGroupV41;
  readonly allowedCategories: readonly ItemBaseCategoryV41[];
  readonly sequence: readonly RuneIdV41[];
  readonly reqLevel: number;
  readonly rollableRange: {
    readonly min: number;
    readonly max: number;
    readonly precisionDecimals: 0 | 2 | 4;
  };
  buildPayload(rolledScalar: number): EquipmentStatPayloadV41;
}

const CATS_MELEE_ALL: readonly ItemBaseCategoryV41[] = [
  'one_hand_sword', 'one_hand_axe', 'scepter', 'claw', 'dagger',
  'two_hand_sword', 'two_hand_mace', 'polearm',
];
const CATS_MELEE_3SOC: readonly ItemBaseCategoryV41[] = [
  'one_hand_sword', 'one_hand_axe', 'scepter', 'claw', 'two_hand_sword', 'two_hand_mace', 'polearm',
];
const CATS_MELEE_2H_4SOC: readonly ItemBaseCategoryV41[] = ['two_hand_sword', 'two_hand_mace', 'polearm'];
const CATS_RANGED_ALL: readonly ItemBaseCategoryV41[] = ['bow', 'heavy_crossbow', 'hand_crossbow'];
const CATS_BOW_HVYXBOW: readonly ItemBaseCategoryV41[] = ['bow', 'heavy_crossbow'];
const CATS_THROW_ALL: readonly ItemBaseCategoryV41[] = ['javelin', 'throwing_knife', 'throwing_axe'];
const CATS_CASTER_ALL: readonly ItemBaseCategoryV41[] = ['wand', 'staff', 'caster_focus'];
const CATS_WAND_STAFF: readonly ItemBaseCategoryV41[] = ['wand', 'staff'];
const CATS_SHIELD_ALL: readonly ItemBaseCategoryV41[] = ['light_shield', 'round_shield', 'tower_shield'];
const CATS_BOOT_ALL: readonly ItemBaseCategoryV41[] = ['light_boot', 'iron_boot'];
const CATS_ARMOR_HELM: readonly ItemBaseCategoryV41[] = ['body_armor', 'heavy_helm', 'spirit_crown'];

function mkRw(
  runewordId: string,
  label: string,
  group: RunewordGroupV41,
  allowedCategories: readonly ItemBaseCategoryV41[],
  sequence: readonly RuneIdV41[],
  rollMin: number,
  rollMax: number,
  precisionDecimals: 0 | 2 | 4,
  buildPayload: (v: number) => EquipmentStatPayloadV41,
): RunewordDefinitionV41 {
  const maxRuneReq = sequence.reduce((mx, rid) => Math.max(mx, getFormalRuneByIdV41(rid)?.reqLevel ?? 1), 1);
  return Object.freeze({
    runewordId,
    label,
    group,
    allowedCategories: Object.freeze([...allowedCategories]),
    sequence: Object.freeze([...sequence]),
    reqLevel: maxRuneReq,
    rollableRange: Object.freeze({ min: rollMin, max: rollMax, precisionDecimals }),
    buildPayload,
  });
}

export function quantizeRunewordRollV41(sample01: number, rw: RunewordDefinitionV41): number {
  const { min, max, precisionDecimals } = rw.rollableRange;
  const raw = min + Math.max(0, Math.min(1, sample01)) * (max - min);
  if (precisionDecimals === 0) return Math.round(raw);
  const f = precisionDecimals === 2 ? 100 : 10000;
  return Math.round(raw * f) / f;
}

const BASE_36_RUNEWORDS_V41: readonly RunewordDefinitionV41[] = Object.freeze([
  // === Group A: Melee 1H/2H Weapons W (7 runewords) ===
  mkRw('v41_rw_a1_oath_edge', '誓约锋芒', 'A_melee_W', CATS_MELEE_ALL, ['R01', 'R05'], 0.42, 0.56, 4,
    (v) => ({ localEd: v, localFlat: [5, 0, 0, 0, 0, 0], localIasPct: 15, lifeRegenPerSec: 7 })),
  mkRw('v41_rw_a2_steel_tempo', '钢铁节拍', 'A_melee_W', CATS_MELEE_ALL, ['R03', 'R02'], 0.35, 0.50, 4,
    (v) => ({ localEd: v, localIasPct: 18, weaponParryChance: 0.06 })),
  mkRw('v41_rw_a3_venom_fang', '蚀骨毒牙', 'A_melee_W', ['dagger', 'claw', 'one_hand_sword'], ['R06', 'R11'], 0.48, 0.65, 4,
    (v) => ({ localEd: v, localFlat: [0, 0, 0, 0, 32, 0], stage2Conversions: [{ sourceId: 'rw_a3', from: 'phys', to: 'poison', ratio: 0.30 }] })),
  mkRw('v41_rw_a4_blood_echo', '血誓残响', 'A_melee_W', CATS_MELEE_3SOC, ['R04', 'R10', 'R14'], 0.72, 0.95, 4,
    (v) => ({
      localEd: v, localIasPct: 16, flatMaxLife: 65, ailmentMagnitudePct: 18,
      grantedTrigger: {
        effectId: 'proc_kill_soul_feast', hook: 'on_kill', allowedBases: ['W'],
        personalIcdFrames: 25, groupIcdId: 'grp_kill_soul_feast', groupIcdFrames: 25,
        independentManaCost: 0, baseChance: 0.50, damageScalar: 95, element: 'magic',
      },
    })),
  mkRw('v41_rw_a5_sanctum_zeal', '圣堂热忱', 'A_melee_W', ['scepter', 'one_hand_sword', 'two_hand_sword'], ['R07', 'R12', 'R16'], 0.70, 0.90, 4,
    (v) => ({ localEd: v, manaReservationEfficiency: 0.08, classPrimarySkills: { c5_paladin: 1 } })),
  mkRw('v41_rw_a6_phoenix_talon', '涅槃裂爪', 'A_melee_W', ['claw'], ['R10', 'R17', 'R21'], 0.85, 1.10, 4,
    (v) => ({ localEd: v, localCritChance: 0.025, classPrimarySkills: { c6_assassin: 2 } })),
  mkRw('v41_rw_a7_earthshatter_era', '崩山纪元', 'A_melee_W', CATS_MELEE_2H_4SOC, ['R11', 'R16', 'R22', 'R24'], 1.10, 1.40, 4,
    (v) => ({ localEd: v, allPrimarySkills: 2, physDrPct: 0.08, flatArmor: 160 })),

  // === Group B: Bow / Heavy Crossbow / Dual Hand Crossbow W (5 runewords) ===
  mkRw('v41_rw_b1_twin_gale', '双子追风', 'B_bow_xbow_W', CATS_RANGED_ALL, ['R03', 'R07'], 0.30, 0.42, 4,
    (v) => ({ localEd: v, localIasPct: 25, stage2Conversions: [{ sourceId: 'rw_b1', from: 'phys', to: 'cold', ratio: 0.35 }] })),
  mkRw('v41_rw_b2_ratchet_spark', '棘轮电光', 'B_bow_xbow_W', ['hand_crossbow'], ['R08', 'R10'], 0.45, 0.62, 4,
    (v) => ({ localEd: v, localIasPct: 20, localFlat: [0, 0, 0, 28, 0, 0] })),
  mkRw('v41_rw_b3_frost_chord', '凛弦猎曲', 'B_bow_xbow_W', CATS_BOW_HVYXBOW, ['R09', 'R13', 'R15'], 0.68, 0.88, 4,
    (v) => ({ localEd: v, projectileSpeedPct: 18, chillBuildUpPct: 20 })),
  mkRw('v41_rw_b4_gemini_star', '双子星陨', 'B_bow_xbow_W', ['hand_crossbow'], ['R13', 'R19', 'R23'], 0.82, 1.05, 4,
    (v) => ({ localEd: v, localCritChance: 0.03, classPrimarySkills: { c7_ranger: 1 } })),
  mkRw('v41_rw_b5_skyfeather_verdict', '天羽裁决', 'B_bow_xbow_W', CATS_BOW_HVYXBOW, ['R10', 'R14', 'R20', 'R23'], 1.05, 1.32, 4,
    (v) => ({ localEd: v, localIasPct: 24, sourcePenetration: [8, 0, 0, 0, 0, 0], allPrimarySkills: 2 })),

  // === Group C: Javelin / Throwing Knife / Throwing Axe W (4 runewords, incl. V4.1-M18 R04+R09) ===
  mkRw('v41_rw_c1_swift_pinion', '疾羽初鸣', 'C_throwing_W', CATS_THROW_ALL, ['R02', 'R06'], 0.30, 0.42, 4,
    (v) => ({ localEd: v, localIasPct: 16, projectileSpeedPct: 12 })),
  mkRw('v41_rw_c2_gale_return', '朔风回锋', 'C_throwing_W', CATS_THROW_ALL, ['R04', 'R09'], 0.45, 0.65, 4,
    (v) => ({ localEd: v, localIasPct: 18, localFlat: [14, 0, 0, 0, 0, 0] })),
  mkRw('v41_rw_c3_shadow_volley', '寒鸦齐射', 'C_throwing_W', ['throwing_knife', 'throwing_axe'], ['R10', 'R15'], 0.58, 0.76, 4,
    (v) => ({ localEd: v, localCritChance: 0.02, dodgeChance: 0.05 })),
  mkRw('v41_rw_c4_thunder_sky', '雷裂长空', 'C_throwing_W', CATS_THROW_ALL, ['R14', 'R18', 'R23'], 0.85, 1.12, 4,
    (v) => ({
      localEd: v, classPrimarySkills: { c7_ranger: 2 },
      stage2Conversions: [{ sourceId: 'rw_c4', from: 'phys', to: 'light', ratio: 0.50 }],
      grantedTrigger: {
        effectId: 'rw_thunder_sky_arc', hook: 'on_effective_hit', allowedBases: ['W'],
        personalIcdFrames: 12, independentManaCost: 3, baseChance: 0.45, damageScalar: 115, element: 'light',
      },
    })),

  // === Group D: Wand / Staff / Offhand Caster Focus S (6 runewords; focus 2-soc unlocks at Exceptional+) ===
  mkRw('v41_rw_d1_starlight_novice', '学徒星火', 'D_caster_S', CATS_CASTER_ALL, ['R02', 'R08'], 12, 18, 2,
    (v) => ({ globalFcrPct: v, manaRegenPerSec: 2.2, flatMaxMana: 35 })),
  mkRw('v41_rw_d2_bone_covenant', '白骨圣约', 'D_caster_S', CATS_CASTER_ALL, ['R06', 'R10'], 30, 40, 0,
    (v) => ({ commandPerm: v, classPrimarySkills: { c2_necromancer: 1 }, manaRegenPerSec: 2.0 })),
  mkRw('v41_rw_d3_prism_conduit', '棱镜导流', 'D_caster_S', CATS_CASTER_ALL, ['R12', 'R15'], 0.08, 0.12, 4,
    (v) => ({ manaShieldRatio: v, globalFcrPct: 16, resistances: [0, 10, 10, 10, 10, 10] })),
  mkRw('v41_rw_d4_tempest_spire', '雷暴尖塔', 'D_caster_S', CATS_WAND_STAFF, ['R08', 'R12', 'R17'], 18, 25, 2,
    (v) => ({ globalFcrPct: v, allPrimarySkills: 1, sourcePenetration: [0, 0, 0, 5, 0, 0] })),
  mkRw('v41_rw_d5_verdant_choir', '万灵圣咏', 'D_caster_S', ['staff'], ['R09', 'R14', 'R16', 'R19'], 36, 48, 0,
    (v) => ({
      commandPerm: v, allPrimarySkills: 2, flatMaxLife: 85, spellAddedFlat: [24, 0, 0, 0, 0, 0],
      sourcePenetration: [6, 0, 0, 0, 0, 0],
      stage2Conversions: (['fire', 'cold', 'light', 'poison', 'magic'] as const).map((from) => ({ sourceId: `rw_d5_${from}`, from, to: 'phys', ratio: 0.25 })),
    })),
  mkRw('v41_rw_d6_event_horizon', '事件视界', 'D_caster_S', ['staff'], ['R12', 'R18', 'R21', 'R24'], 28, 35, 2,
    (v) => ({ globalFcrPct: v, allPrimarySkills: 3, heatDissipationPct: 20, manaRegenPerSec: 4.0 })),

  // === Group E: Shield Bash & Defense Shields B (5 runewords) ===
  mkRw('v41_rw_e1_rhythm_bulwark', '韵律圣障', 'E_shield_B', CATS_SHIELD_ALL, ['R04', 'R07'], 18, 24, 0,
    (v) => ({ resistances: [0, v, v, v, v, v], localEd: 0.30, localBlockBonus: 0.06 })),
  mkRw('v41_rw_e2_splendor_crest', '辉耀纹章', 'E_shield_B', CATS_SHIELD_ALL, ['R05', 'R12'], 16, 24, 0,
    (v) => ({ commandPerm: v, globalFcrPct: 12, allPrimarySkills: 1 })),
  mkRw('v41_rw_e3_bastion_quake', '圣垒震击', 'E_shield_B', CATS_SHIELD_ALL, ['R09', 'R11', 'R16'], 0.95, 1.15, 4,
    (v) => ({ localEd: v, localIasPct: 20, localFlat: [22, 0, 0, 0, 0, 0], localBlockBonus: 0.08 })),
  mkRw('v41_rw_e4_sanctuary_ward', '庇护圣盾', 'E_shield_B', CATS_SHIELD_ALL, ['R13', 'R15', 'R17'], 24, 32, 0,
    (v) => ({ resistances: [0, v, v, v, v, v], flatMaxLife: 70, maxResBonus: [0, 2, 2, 2, 0, 0] })),
  mkRw('v41_rw_e5_exile_aegis', '流亡圣盾', 'E_shield_B', CATS_SHIELD_ALL, ['R16', 'R21', 'R22'], 1.10, 1.35, 4,
    (v) => ({ localEd: v, physDrPct: 0.06, maxResBonus: [0, 3, 3, 0, 0, 0], classPrimarySkills: { c5_paladin: 2 } })),

  // === Group F: Martial Kick & Mobility Boots K (4 runewords; 3-soc unlocks strictly at Elite) ===
  mkRw('v41_rw_f1_gale_stride', '掠影踏风', 'F_boot_K', CATS_BOOT_ALL, ['R01', 'R06'], 0.28, 0.40, 4,
    (v) => ({ localEd: v, moveSpeedPct: 25, localFlat: [12, 0, 0, 0, 0, 0], manaRegenPerSec: 1.5 })),
  mkRw('v41_rw_f2_iron_breaker', '碎岩重踏', 'F_boot_K', CATS_BOOT_ALL, ['R04', 'R11'], 0.52, 0.70, 4,
    (v) => ({ localEd: v, localIasPct: 14, flatArmor: 70 })),
  mkRw('v41_rw_f3_phoenix_greaves', '涅槃火胫', 'F_boot_K', CATS_BOOT_ALL, ['R10', 'R16', 'R21'], 1.00, 1.20, 4,
    (v) => ({ localEd: v, localIasPct: 20, localFlat: [0, 28, 0, 28, 0, 0], moveSpeedPct: 20 })),
  mkRw('v41_rw_f4_void_dancer', '踏虚幻影', 'F_boot_K', CATS_BOOT_ALL, ['R13', 'R18', 'R23'], 0.85, 1.05, 4,
    (v) => ({
      localEd: v, dodgeChance: 0.08, moveSpeedPct: 28, resistances: [0, 15, 15, 15, 15, 15],
      grantedTrigger: {
        effectId: 'proc_dodge_shadow_dart', hook: 'on_dodge', allowedBases: ['W', 'K', 'C'],
        personalIcdFrames: 20, groupIcdId: 'grp_dodge_shadow_dart', groupIcdFrames: 20,
        independentManaCost: 2, baseChance: 0.65, damageScalar: 115, element: 'poison',
      },
    })),

  // === Group G: Body Armor & Helm / Spirit Crown (5 runewords) ===
  mkRw('v41_rw_g1_stealth_ember', '隐秘余烬', 'G_armor_crown_C', CATS_ARMOR_HELM, ['R03', 'R08'], 12, 16, 2,
    (v) => ({ globalFcrPct: v, deploySpeedPct: v, manaRegenPerSec: 2.0, moveSpeedPct: 12 })),
  mkRw('v41_rw_g2_lore_coronet', '灵识花冠', 'G_armor_crown_C', ['heavy_helm', 'spirit_crown'], ['R04', 'R08'], 20, 30, 0,
    (v) => ({ flatMaxMana: v, allPrimarySkills: 1, resistances: [0, 0, 0, 18, 0, 0] })),
  mkRw('v41_rw_g3_wild_beastheart', '荒野兽心', 'G_armor_crown_C', ['body_armor', 'spirit_crown'], ['R09', 'R14', 'R22'], 0.68, 0.85, 4,
    (v) => ({ clawBodyScale: v, clawBodyFlat: [28, 0, 0, 0, 0, 0], flatMaxLife: 80, commandPerm: 20 })),
  mkRw('v41_rw_g4_fortitude_bastion', '刚毅壁垒', 'G_armor_crown_C', ['body_armor', 'heavy_helm'], ['R11', 'R16', 'R18'], 140, 200, 0,
    (v) => ({ flatArmor: v, flatMaxLife: 95, resistances: [0, 18, 18, 18, 18, 18], physDrPct: 0.05 })),
  mkRw('v41_rw_g5_cinder_penance', '薪火苦修', 'G_armor_crown_C', ['body_armor'], ['R15', 'R18', 'R21', 'R24'], 95, 130, 0,
    (v) => ({ grantedSelfBurn: true, flatMaxLife: v, maxResBonus: [0, 4, 0, 0, 0, 0], allPrimarySkills: 2 })),
]);

export const V46_RUNEWORDS_6: readonly RunewordDefinitionV41[] = Object.freeze([
  mkRw('v46_rw_plague_ward', '净疫', 'D_caster_S', ['wand', 'staff', 'claw'], ['R15', 'R18', 'R20'], 1, 2, 0,
    (v) => ({ allPrimarySkills: v, sourcePenetration: [0, 0, 0, 0, 12, 0] as const, onHitAutoCleanseDotChance: 0.20 })),
  mkRw('v46_rw_sanctuary_aegis', '净域圣盾', 'E_shield_B', CATS_SHIELD_ALL, ['R14', 'R17', 'R19'], 30, 40, 0,
    (v) => ({ resistances: [0, v, v, v, v, v] as const, dotMitigationPct: 15, splashAndGrazeStatusMult: 0.50 })),
  mkRw('v46_rw_exile_vow', '圣誓壁垒', 'E_shield_B', ['round_shield'], ['R16', 'R20', 'R21', 'R22'], 220, 300, 0,
    (v) => ({
      flatArmor: v, maxResBonus: [0, 4, 4, 0, 0, 0] as const, onBlockHealFlat: 40, allyDefenseAuraAuthorized: true,
      grantedTrigger: {
        effectId: 'proc_holy_pulse', hook: 'on_block', allowedBases: ['B', 'W'],
        personalIcdFrames: 15, independentManaCost: 0, baseChance: 0.75, damageScalar: 135, element: 'magic',
      },
    })),
  mkRw('v46_rw_shadow_chaos', '暮影混沌', 'A_melee_W', ['claw'], ['R14', 'R22', 'R17'], 0.80, 1.05, 4,
    (v) => ({ localEd: v, localFlat: [0, 0, 0, 0, 0, 45] as const, shadowCloneDamageInc: 0.20, weaponParryChance: 0.10 })),
  mkRw('v46_rw_hymn_flicker', '摇曳圣焰', 'G_armor_crown_C', ['heavy_helm', 'spirit_crown'], ['R07', 'R16', 'R21'], 25, 35, 0,
    (v) => ({ resistances: [0, v, 0, 0, 0, 0] as const, maxResBonus: [0, 3, 0, 0, 0, 0] as const, burnDurationRedPct: 25, manaReservationEfficiency: 0.10 })),
  mkRw('v46_rw_malediction_chains', '宿命锁链', 'G_armor_crown_C', ['body_armor'], ['R11', 'R17', 'R20', 'R24'], 25, 35, 0,
    (v) => ({ allPrimarySkills: 2, resistances: [0, v, v, v, v, v] as const, hexBossEffectivenessBonus: 0.18, physDrPct: 0.06 })),
]);
export const ALL_36_RUNEWORDS_V41: readonly RunewordDefinitionV41[] = Object.freeze([
  ...BASE_36_RUNEWORDS_V41,
  ...V46_RUNEWORDS_6,
]);
export const ALL_42_RUNEWORDS_V46 = ALL_36_RUNEWORDS_V41;

export function resolveRunewordHostContextsV46(
  rw: Pick<RunewordDefinitionV41, 'allowedCategories' | 'sequence'>,
  bases: readonly ItemBaseDefinitionV41[] = ALL_90_ITEM_BASES_V41,
): readonly SocketHostContextV41[] {
  const out: SocketHostContextV41[] = [];
  for (const cat of rw.allowedCategories) {
    for (const b of bases) {
      if (b.category === cat && b.maxSockets >= rw.sequence.length && !out.includes(b.socketHostContext)) {
        out.push(b.socketHostContext);
      }
    }
  }
  return Object.freeze(out);
}

export function resolveRunewordActionBaseKindsV46(
  rw: Pick<RunewordDefinitionV41, 'group' | 'allowedCategories' | 'sequence'>,
  bases: readonly ItemBaseDefinitionV41[] = ALL_90_ITEM_BASES_V41,
): readonly (BaseKindV4 | 'armor')[] {
  const out: (BaseKindV4 | 'armor')[] = [];
  if (rw.group.endsWith('_C')) out.push('C');
  for (const cat of rw.allowedCategories) {
    for (const b of bases) {
      if (b.category === cat && b.maxSockets >= rw.sequence.length && !out.includes(b.actionBaseKind)) {
        out.push(b.actionBaseKind);
      }
    }
  }
  return out.length > 0 ? Object.freeze(out) : Object.freeze(['W']);
}

export function matchRunewordV41(
  category: ItemBaseCategoryV41,
  runeSequence: readonly RuneIdV41[],
): RunewordDefinitionV41 | undefined {
  return ALL_36_RUNEWORDS_V41.find(
    (rw) =>
      rw.sequence.length === runeSequence.length &&
      rw.allowedCategories.includes(category) &&
      rw.sequence.every((rid, idx) => rid === runeSequence[idx]),
  );
}

export function getRunewordByIdV41(runewordId: string): RunewordDefinitionV41 | undefined {
  return ALL_36_RUNEWORDS_V41.find((rw) => rw.runewordId === runewordId);
}

export function auditRunewordsMatrixV41(): {
  readonly ok: boolean;
  readonly runewordCount: number;
  readonly normalStarterRunewordCount: number;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  if (ALL_36_RUNEWORDS_V41.length !== 42) {
    errors.push(`Expected 42 runewords, got ${ALL_36_RUNEWORDS_V41.length}`);
  }
  const rwIds = new Set<string>();
  const catSeqPairs = new Set<string>();

  for (const rw of ALL_36_RUNEWORDS_V41) {
    if (rwIds.has(rw.runewordId)) errors.push(`Duplicate runewordId: ${rw.runewordId}`);
    rwIds.add(rw.runewordId);

    const matchingBases = ALL_90_ITEM_BASES_V41.filter(
      (b) => rw.allowedCategories.includes(b.category) && b.maxSockets >= rw.sequence.length,
    );
    if (matchingBases.length === 0) {
      errors.push(`Dead runeword ${rw.runewordId}: 0 legal bases with maxSockets >= ${rw.sequence.length}`);
    }
    for (const cat of rw.allowedCategories) {
      const catBases = ALL_90_ITEM_BASES_V41.filter((b) => b.category === cat && b.maxSockets >= rw.sequence.length);
      if (catBases.length === 0) {
        errors.push(`Runeword ${rw.runewordId} category ${cat} cannot reach ${rw.sequence.length} sockets in any tier`);
      }
      const key = `${cat}::${rw.sequence.join('-')}`;
      if (catSeqPairs.has(key)) errors.push(`Ambiguous (category, sequence) collision: ${key}`);
      catSeqPairs.add(key);
    }
  }

  const lowSet = new Set<RuneIdV41>(['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08']);
  const normalStarterRws = ALL_36_RUNEWORDS_V41.filter(
    (rw) =>
      rw.sequence.length === 2 &&
      rw.sequence.every((r) => lowSet.has(r)) &&
      ALL_90_ITEM_BASES_V41.some((b) => b.tier === 'normal' && rw.allowedCategories.includes(b.category) && b.maxSockets >= 2),
  );
  const requiredGroups: readonly RunewordGroupV41[] = [
    'A_melee_W', 'B_bow_xbow_W', 'C_throwing_W', 'D_caster_S', 'E_shield_B', 'F_boot_K', 'G_armor_crown_C',
  ];
  for (const grp of requiredGroups) {
    if (!normalStarterRws.some((rw) => rw.group === grp)) {
      errors.push(`Missing 2-socket R01..R08 Normal starter runeword for group ${grp}`);
    }
  }

  return {
    ok: errors.length === 0,
    runewordCount: ALL_36_RUNEWORDS_V41.length,
    normalStarterRunewordCount: normalStarterRws.length,
    errors,
  };
}
