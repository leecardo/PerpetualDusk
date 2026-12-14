/**
 * PerpetualDusk V3 · S4 Bases Metadata, 132 Independent Affix Groups, 6 Blue-Exclusive Affixes & Row-22 Procs
 * (`src/core-sim/v3/itemAffixPool.ts`)
 *
 * Implements S0.5 (`docs/v3/ITEMS.md`), `BUILD_V3_ITEMIZATION.md` (Q6, Q13–Q23, Q67–Q75, Q135), and `ECONOMY.md`:
 *  - 48 Base Families × 3 Tiers = 144 Bases (`b01.1` .. `b48.3`), `minIlvl = 1 / 32 / 64`, innate `90–110%` bounds,
 *    normal durability `100` / ethereal `50`, superior `+15%` weapon local ED or armor inc, ethereal `×1.5` base
 *  - 7 Affix Pools (`common:100`, `slot:80`, `family:65`, `element:60`, `mechanic:40`, `ailment:35`, `special:12`)
 *  - `a01`–`a22`: exactly 132 independent mutex affix groups (`a03` and `a21` have 7 cols, `a08` has 4 cols, others 6)
 *  - `a23`: 6 magic-only (`仅蓝`) T1-only extreme affixes sharing mutex group keys with their corresponding ordinary groups
 *  - Row 22 (`a22.1`–`a22.6`): 6 triggered spell procs (`0.7S` single / `0.4S` AoE starburst, eff `0.5`, `G=1`, `ICD 10F` group `a22_proc`)
 *  - Exact `alvl = min(99, ilvl + 2*(baseTier - 1))`, T7–T1 gates/weights/bounds (empty tiers skipped, quiver conversion `M=60`,
 *    discrete `count` only `T3=1` at `alvl>=50`, natural `★T0` `[M+1, ceil(1.2*M)]` in Hell `ilvl>=80`)
 *
 * Zero-DOM pure TypeScript module.
 */

import { CombatActionSpecV3 } from './combatLoop';
import { BASE_FAMILY_SPECS_V3 } from './masteryRoutes';
import {
  ConditionNodeV3,
  DefinitionV3,
  EffectOpV3,
  EffectScopeV3,
  EffectSpecV3,
  EffectUnitV3,
  ElementV3,
} from './types';

export const BASE_TIER_MIN_ILVL_V3: Readonly<Record<1 | 2 | 3, number>> = {
  1: 1,
  2: 32,
  3: 64,
};

export const NORMAL_MAX_DURABILITY_V3 = 100 as const;
export const ETHEREAL_MAX_DURABILITY_V3 = 50 as const;
export const SUPERIOR_BONUS_PCT_PTS_V3 = 15 as const;
export const ETHEREAL_BASE_MULTIPLIER_V3 = 1.5 as const;
export const DURABILITY_USES_PER_LOSS_V3 = 100 as const;

export type ArmorWeightClassV3 = 'light' | 'medium_heavy' | 'robe_circlet' | 'non_armor';

const LIGHT_ARMOR_FAMILIES = new Set(['b25', 'b29', 'b43', 'b45']);
const MEDIUM_HEAVY_ARMOR_FAMILIES = new Set(['b26', 'b27', 'b30', 'b44', 'b46', 'b48']);
const ROBE_CIRCLET_FAMILIES = new Set(['b28', 'b31']);

export function getBaseArmorWeightClassV3(familyCode: string): ArmorWeightClassV3 {
  if (LIGHT_ARMOR_FAMILIES.has(familyCode)) return 'light';
  if (MEDIUM_HEAVY_ARMOR_FAMILIES.has(familyCode)) return 'medium_heavy';
  if (ROBE_CIRCLET_FAMILIES.has(familyCode)) return 'robe_circlet';
  return 'non_armor';
}

export function calcBaseInnateRollRangeV3(
  familyCode: string,
  tier: 1 | 2 | 3
): { nominal: number; minVal: number; maxVal: number; key: string | null } {
  const fam = BASE_FAMILY_SPECS_V3[familyCode];
  if (!fam || !fam.innatePerTier) {
    return { nominal: 0, minVal: 0, maxVal: 0, key: null };
  }
  const nominal = fam.innatePerTier.value * tier;
  // ITEMS.md §48家族: "固有变量在总值90–110%间均匀整数，最小向上最大向下，非数值固定"
  const minVal = Math.ceil(nominal * 0.9 - 1e-9);
  const maxVal = Math.floor(nominal * 1.1 + 1e-9);
  return {
    nominal,
    minVal: Math.min(nominal, minVal),
    maxVal: Math.max(nominal, maxVal),
    key: fam.innatePerTier.key,
  };
}

export function calcAffixLevelV3(ilvl: number, baseTier: 1 | 2 | 3): number {
  const clampedIlvl = Math.max(1, Math.min(99, Math.floor(ilvl)));
  return Math.min(99, clampedIlvl + 2 * (baseTier - 1));
}

export type AffixPoolKindV3 =
  | 'common' // 通 100
  | 'slot' // 位 80
  | 'family' // 族 65
  | 'element' // 系 60
  | 'mechanic' // 机 40 (alvl >= 10)
  | 'ailment' // 异 35 (alvl >= 10)
  | 'special'; // 特 12 (alvl >= 35; discrete count T3 alvl >= 50; blue extreme T1 alvl >= 80)

export const AFFIX_POOL_WEIGHTS_V3: Readonly<Record<AffixPoolKindV3, number>> = {
  common: 100,
  slot: 80,
  family: 65,
  element: 60,
  mechanic: 40,
  ailment: 35,
  special: 12,
};

export const AFFIX_POOL_MIN_ALVL_V3: Readonly<Record<AffixPoolKindV3, number>> = {
  common: 1,
  slot: 1,
  family: 1,
  element: 1,
  mechanic: 10,
  ailment: 10,
  special: 35,
};

export type EssenceMaterialKeyV3 =
  | 'essence_martial' // 武力: a05, a09, a10, a13, a14
  | 'essence_elemental' // 元素: a04, a06, a07, a08
  | 'essence_guardian' // 守护: a01, a03, a11, a12
  | 'essence_soul' // 灵魂: a15, a17, a18, a20
  | 'essence_arcane' // 秘术: a02, a19
  | 'essence_ingenuity'; // 机巧: a16, a21, a22, a23

export function getEssenceKeyForAffixRowV3(rowNumber: number): EssenceMaterialKeyV3 {
  if ([5, 9, 10, 13, 14].includes(rowNumber)) return 'essence_martial';
  if ([4, 6, 7, 8].includes(rowNumber)) return 'essence_elemental';
  if ([1, 3, 11, 12].includes(rowNumber)) return 'essence_guardian';
  if ([15, 17, 18, 20].includes(rowNumber)) return 'essence_soul';
  if ([2, 19].includes(rowNumber)) return 'essence_arcane';
  return 'essence_ingenuity';
}

export type AffixSlotSideV3 = 'prefix' | 'suffix';

export type AffixEquipRangeTokenV3 =
  | 'all' // 全: b01..b48
  | 'weapon' // 武: b01..b24, b32
  | 'caster' // 法: b17..b22, b37..b39
  | 'defense' // 防: b25..b31, b33..b35, b43..b48
  | 'jewelry' // 饰: b40..b42
  | 'ranged_quiver' // 射: b10..b15, b24, b36
  | 'melee' // 近: b01..b09, b16, b23, b32
  | 'gloves'; // 手: b43..b44

const ALL_48_FAMILIES: readonly string[] = Object.keys(BASE_FAMILY_SPECS_V3).sort();

const WEAPON_FAMILIES = new Set([
  'b01', 'b02', 'b03', 'b04', 'b05', 'b06', 'b07', 'b08', 'b09',
  'b10', 'b11', 'b12', 'b13', 'b14', 'b15', 'b16', 'b17', 'b18',
  'b19', 'b20', 'b21', 'b22', 'b23', 'b24', 'b32',
]);
const CASTER_FAMILIES = new Set(['b17', 'b18', 'b19', 'b20', 'b21', 'b22', 'b37', 'b38', 'b39']);
const DEFENSE_FAMILIES = new Set([
  'b25', 'b26', 'b27', 'b28', 'b29', 'b30', 'b31',
  'b33', 'b34', 'b35',
  'b43', 'b44', 'b45', 'b46', 'b47', 'b48',
]);
const JEWELRY_FAMILIES = new Set(['b40', 'b41', 'b42']);
const RANGED_AND_QUIVER_FAMILIES = new Set(['b10', 'b11', 'b12', 'b13', 'b14', 'b15', 'b24', 'b36']);
const MELEE_FAMILIES = new Set(['b01', 'b02', 'b03', 'b04', 'b05', 'b06', 'b07', 'b08', 'b09', 'b16', 'b23', 'b32']);
const GLOVE_FAMILIES = new Set(['b43', 'b44']);

export function expandAllowedBaseFamiliesV3(tokens: readonly AffixEquipRangeTokenV3[]): string[] {
  const set = new Set<string>();
  for (const tk of tokens) {
    switch (tk) {
      case 'all':
        ALL_48_FAMILIES.forEach(f => set.add(f));
        break;
      case 'weapon':
        WEAPON_FAMILIES.forEach(f => set.add(f));
        break;
      case 'caster':
        CASTER_FAMILIES.forEach(f => set.add(f));
        break;
      case 'defense':
        DEFENSE_FAMILIES.forEach(f => set.add(f));
        break;
      case 'jewelry':
        JEWELRY_FAMILIES.forEach(f => set.add(f));
        break;
      case 'ranged_quiver':
        RANGED_AND_QUIVER_FAMILIES.forEach(f => set.add(f));
        break;
      case 'melee':
        MELEE_FAMILIES.forEach(f => set.add(f));
        break;
      case 'gloves':
        GLOVE_FAMILIES.forEach(f => set.add(f));
        break;
    }
  }
  return Array.from(set).sort();
}

export interface AffixTierBandV3 {
  /** `0` = natural transcendence ★T0, `1` = highest regular T1 .. `7` = lowest T7 */
  tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  minAlvl: number;
  weight: number;
  minVal: number;
  maxVal: number;
}

const REGULAR_TIER_NUMBERS: readonly (7 | 6 | 5 | 4 | 3 | 2 | 1)[] = [7, 6, 5, 4, 3, 2, 1];
const REGULAR_TIER_MIN_ALVLS: readonly number[] = [1, 10, 22, 35, 50, 65, 80];
const REGULAR_TIER_WEIGHTS: readonly number[] = [40, 30, 20, 12, 7, 3, 1];
const REGULAR_TIER_UPPER_RATIOS: readonly number[] = [0.15, 0.25, 0.38, 0.52, 0.68, 0.84, 1.0];

export interface AffixEntrySpecV3 {
  /** Canonical stable ID (`a01.1` .. `a23.6`) */
  id: string;
  row: number;
  col: number;
  /** Shared mutex group ID: `a01.1`..`a22.6` (row 23 maps onto its corresponding ordinary mutex group!) */
  mutexGroup: string;
  label: string;
  side: AffixSlotSideV3;
  pool: AffixPoolKindV3;
  weight: number;
  rangeTokens: readonly AffixEquipRangeTokenV3[];
  allowedFamilies: readonly string[];
  canTranscendT0: boolean;
  magicOnlyExtreme: boolean;
  isDiscreteCount: boolean;
  /** Base T1 upper bound `M` (for `a08` physical conversions, quiver `b36` uses `quiverOverrideMaxM = 60`) */
  maxM: number;
  quiverOverrideMaxM?: number;
  /** For `a23` blue-exclusive extreme affixes, lower bound is `ordinaryMaxM + 1` */
  extremeLowerBound?: number;
  essenceKey: EssenceMaterialKeyV3;
  effectKey: string;
  scope: EffectScopeV3;
  op: EffectOpV3;
  unit: EffectUnitV3;
  condition?: ConditionNodeV3;
  group?: string;
  refId?: string;
  fromElement?: ElementV3;
  toElement?: ElementV3;
  matchTags?: readonly string[];
  icdFrames?: number;
}

export function getEffectiveAffixMaxMV3(spec: AffixEntrySpecV3, familyCode?: string | null): number {
  if (familyCode === 'b36' && spec.quiverOverrideMaxM !== undefined) {
    return spec.quiverOverrideMaxM;
  }
  return spec.maxM;
}

/**
 * Computes exact non-empty regular tier bands (`T7..T1`, or discrete `T3=1`, or blue-extreme `T1`)
 * for an affix on a given base family per `ITEMS.md §生成顺序与档位`.
 */
export function computeAffixRegularTierBandsV3(
  spec: AffixEntrySpecV3,
  familyCode?: string | null
): AffixTierBandV3[] {
  if (spec.magicOnlyExtreme) {
    const minVal = spec.extremeLowerBound ?? spec.maxM;
    return [
      {
        tier: 1,
        minAlvl: 80,
        weight: 1,
        minVal,
        maxVal: spec.maxM,
      },
    ];
  }

  if (spec.isDiscreteCount) {
    // ITEMS.md §生成顺序与档位: "次数仅T3=1、门槛50"
    return [
      {
        tier: 3,
        minAlvl: 50,
        weight: 7,
        minVal: 1,
        maxVal: 1,
      },
    ];
  }

  const M = getEffectiveAffixMaxMV3(spec, familyCode);
  const poolMinAlvl = AFFIX_POOL_MIN_ALVL_V3[spec.pool];
  const bands: AffixTierBandV3[] = [];
  let prevUpper = 0;

  for (let idx = 0; idx < 7; idx++) {
    const upper = Math.ceil(M * REGULAR_TIER_UPPER_RATIOS[idx] - 1e-12);
    const lower = idx === 0 ? 1 : prevUpper + 1;
    if (lower > upper) {
      // Empty tier skipped ("空档跳过")
      continue;
    }
    prevUpper = upper;
    bands.push({
      tier: REGULAR_TIER_NUMBERS[idx],
      minAlvl: Math.max(poolMinAlvl, REGULAR_TIER_MIN_ALVLS[idx]),
      weight: REGULAR_TIER_WEIGHTS[idx],
      minVal: lower,
      maxVal: upper,
    });
  }

  return bands;
}

/**
 * Computes natural transcendence `★T0` range `[M + 1, ceil(1.2 * M)]` (`ITEMS.md` line 69 & `ECONOMY.md` line 18).
 */
export function computeAffixTranscendT0BandV3(
  spec: AffixEntrySpecV3,
  familyCode?: string | null
): AffixTierBandV3 | null {
  if (!spec.canTranscendT0 || spec.magicOnlyExtreme || spec.isDiscreteCount) {
    return null;
  }
  const M = getEffectiveAffixMaxMV3(spec, familyCode);
  const minVal = M + 1;
  const maxVal = Math.max(minVal, Math.ceil(M * 1.2 - 1e-12));
  return {
    tier: 0,
    minAlvl: 80,
    weight: 0,
    minVal,
    maxVal,
  };
}

// ==================== Row 22 Triggered Proc Definitions (`proc.a22_*`) ====================

export interface Row22ProcBlueprintV3 {
  procId: string;
  displayName: string;
  element: ElementV3;
  spellScaleCoeff: number;
  addedEffectiveness: number;
  isAoe: boolean;
  aoeRadiusGrids?: number;
  aoeMaxTargets?: number;
  castBySummon?: boolean;
  description: string;
}

export const ROW22_PROC_BLUEPRINTS_V3: readonly Row22ProcBlueprintV3[] = [
  {
    procId: 'proc.a22_lightning_bolt',
    displayName: '落雷',
    element: 'light',
    spellScaleCoeff: 0.7,
    addedEffectiveness: 0.5,
    isAoe: false,
    description: '本体直接命中触发单体0.7S电系法术（效用0.5，G=1，同组ICD 10F）',
  },
  {
    procId: 'proc.a22_frost_spike',
    displayName: '霜刺',
    element: 'cold',
    spellScaleCoeff: 0.7,
    addedEffectiveness: 0.5,
    isAoe: false,
    description: '本体直接命中（或裂镜授权下由落雷命中深2触发）单体0.7S冰系法术（效用0.5，G=1，同组ICD 10F）',
  },
  {
    procId: 'proc.a22_holy_fire',
    displayName: '圣火',
    element: 'fire',
    spellScaleCoeff: 0.7,
    addedEffectiveness: 0.5,
    isAoe: false,
    description: '成功格挡触发单体0.7S火系法术（效用0.5，G=1，同组ICD 10F）',
  },
  {
    procId: 'proc.a22_starburst',
    displayName: '星爆',
    element: 'magic',
    spellScaleCoeff: 0.4,
    addedEffectiveness: 0.5,
    isAoe: true,
    aoeRadiusGrids: 3,
    aoeMaxTargets: 5,
    description: '实付资源触发范围每敌0.4S魔系法术（效用0.5，G=1，同组ICD 10F）',
  },
  {
    procId: 'proc.a22_summon_poison_dart',
    displayName: '毒针',
    element: 'poison',
    spellScaleCoeff: 0.7,
    addedEffectiveness: 0.5,
    isAoe: false,
    castBySummon: true,
    description: '召唤物命中由该召唤物施放单体0.7S毒系法术（效用0.5，G=1，同组ICD 10F）',
  },
  {
    procId: 'proc.a22_wind_blade',
    displayName: '风刃',
    element: 'phys',
    spellScaleCoeff: 0.7,
    addedEffectiveness: 0.5,
    isAoe: false,
    description: '成功闪避触发单体0.7S物理法术（效用0.5，G=1，同组ICD 10F）',
  },
];

/**
 * Default item-triggered action catalog seeded into `createRouteCombatSimulationV3` so all
 * `a22.1..6` and `U06` (`proc.u06_decrep_phys_15`) procs execute with real combat events!
 */
export function buildDefaultItemTriggeredActionCatalogV3(): Record<string, CombatActionSpecV3> {
  const catalog: Record<string, CombatActionSpecV3> = {};
  for (const bp of ROW22_PROC_BLUEPRINTS_V3) {
    catalog[bp.procId] = {
      actionId: bp.procId,
      kind: 'direct_hit',
      tagProfile: {
        mode: bp.castBySummon ? 'summon' : 'spell',
        forms: bp.isAoe ? ['aoe', 'triggered_spell'] : ['triggered_spell'],
        nativeElements: [bp.element],
        nature: 'direct',
        extraTags: [bp.procId.replace('.', '_')],
      },
      baseSourceKind: 'spell',
      spellElement: bp.element,
      routeCoeff: bp.spellScaleCoeff,
      addedDamageEffectiveness: bp.addedEffectiveness,
      effectiveSlvl: 1,
      aoeRadiusGrids: bp.aoeRadiusGrids,
      aoeMaxTargets: bp.aoeMaxTargets,
    };
  }
  // U06 (`uniq_reapers`): 命中30%敌物抗−15持续75F
  catalog['proc.u06_decrep_phys_15'] = {
    actionId: 'proc.u06_decrep_phys_15',
    kind: 'buff_or_mark',
    tagProfile: {
      mode: 'spell',
      forms: ['triggered_spell'],
      nativeElements: ['phys'],
      nature: 'direct',
    },
    baseSourceKind: 'spell',
    spellElement: 'phys',
    routeCoeff: 0,
    addedDamageEffectiveness: 0,
    effectiveSlvl: 1,
    routeCustomMeta: {
      kind: 'apply_enemy_curse',
      curseKey: 'u06_decrepify_phys',
      lowerResElement: 'phys',
      lowerResPctPts: 15,
      durationFrames: 75,
    },
  };
  return catalog;
}

// ==================== All 23 Rows (`132` Independent Groups + `6` Blue-Exclusive) ====================

interface RawAffixColInput {
  label: string;
  maxM: number;
  quiverOverrideMaxM?: number;
  extremeLowerBound?: number;
  mutexGroupOverride?: string;
  effectKey: string;
  scope?: EffectScopeV3;
  op: EffectOpV3;
  unit: EffectUnitV3;
  isDiscreteCount?: boolean;
  condition?: ConditionNodeV3;
  group?: string;
  refId?: string;
  fromElement?: ElementV3;
  toElement?: ElementV3;
  matchTags?: readonly string[];
  icdFrames?: number;
}

interface RawAffixRowInput {
  row: number;
  side: AffixSlotSideV3;
  pool: AffixPoolKindV3;
  rangeTokens: readonly AffixEquipRangeTokenV3[];
  canTranscendT0: boolean;
  magicOnlyExtreme?: boolean;
  cols: readonly RawAffixColInput[];
}

const RAW_23_AFFIX_ROWS_V3: readonly RawAffixRowInput[] = [
  // 01 | 前通全★ | 生命:120点,法力:100点,护甲:180点,护盾上限:90点,反伤:100点,命中击回:12点
  {
    row: 1,
    side: 'prefix',
    pool: 'common',
    rangeTokens: ['all'],
    canTranscendT0: true,
    cols: [
      { label: '生命', maxM: 120, effectKey: 'life', op: 'flat', unit: 'point' },
      { label: '法力', maxM: 100, effectKey: 'mana', op: 'flat', unit: 'point' },
      { label: '护甲', maxM: 180, effectKey: 'armor', op: 'flat', unit: 'point' },
      { label: '护盾上限', maxM: 90, effectKey: 'ward_cap', op: 'flat', unit: 'point' },
      { label: '反伤', maxM: 100, effectKey: 'reflect_phys', op: 'flat', unit: 'point' },
      { label: '命中击回', maxM: 12, effectKey: 'life_on_hit', op: 'flat', unit: 'point' },
    ],
  },
  // 02 | 后通全★ | 力量:30点,敏捷:30点,体力:30点,能量:30点,统御:30点,寻魔:35
  {
    row: 2,
    side: 'suffix',
    pool: 'common',
    rangeTokens: ['all'],
    canTranscendT0: true,
    cols: [
      { label: '力量', maxM: 30, effectKey: 'str', op: 'flat', unit: 'point' },
      { label: '敏捷', maxM: 30, effectKey: 'dex', op: 'flat', unit: 'point' },
      { label: '体力', maxM: 30, effectKey: 'vit', op: 'flat', unit: 'point' },
      { label: '能量', maxM: 30, effectKey: 'ene', op: 'flat', unit: 'point' },
      { label: '统御', maxM: 30, effectKey: 'command', op: 'flat', unit: 'point' },
      { label: '寻魔', maxM: 35, effectKey: 'magic_find', op: 'flat', unit: 'pct_point' },
    ],
  },
  // 03 | 后位防饰★ | 物抗:18,火抗:40,冰抗:40,电抗:40,毒抗:40,魔抗:40,全抗:18 (7 cols!)
  {
    row: 3,
    side: 'suffix',
    pool: 'slot',
    rangeTokens: ['defense', 'jewelry'],
    canTranscendT0: true,
    cols: [
      { label: '物抗', maxM: 18, effectKey: 'res_phys', op: 'flat', unit: 'pct_point' },
      { label: '火抗', maxM: 40, effectKey: 'res_fire', op: 'flat', unit: 'pct_point' },
      { label: '冰抗', maxM: 40, effectKey: 'res_cold', op: 'flat', unit: 'pct_point' },
      { label: '电抗', maxM: 40, effectKey: 'res_light', op: 'flat', unit: 'pct_point' },
      { label: '毒抗', maxM: 40, effectKey: 'res_poison', op: 'flat', unit: 'pct_point' },
      { label: '魔抗', maxM: 40, effectKey: 'res_magic', op: 'flat', unit: 'pct_point' },
      { label: '全抗', maxM: 18, effectKey: 'res_all', op: 'flat', unit: 'pct_point' },
    ],
  },
  // 04 | 前系武手饰★ | 物伤:60,火伤:60,冰伤:60,电伤:60,毒伤:60,魔伤:60
  {
    row: 4,
    side: 'prefix',
    pool: 'element',
    rangeTokens: ['weapon', 'gloves', 'jewelry'],
    canTranscendT0: true,
    cols: [
      { label: '物伤', maxM: 60, effectKey: 'dmg_phys', op: 'inc', unit: 'pct_point' },
      { label: '火伤', maxM: 60, effectKey: 'dmg_fire', op: 'inc', unit: 'pct_point' },
      { label: '冰伤', maxM: 60, effectKey: 'dmg_cold', op: 'inc', unit: 'pct_point' },
      { label: '电伤', maxM: 60, effectKey: 'dmg_light', op: 'inc', unit: 'pct_point' },
      { label: '毒伤', maxM: 60, effectKey: 'dmg_poison', op: 'inc', unit: 'pct_point' },
      { label: '魔伤', maxM: 60, effectKey: 'dmg_magic', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 05 | 前系武手射★ | 攻击物点:45点,攻击火点:55点,攻击冰点:50点,攻击电点:65点,攻击毒点:50点,攻击魔点:40点
  {
    row: 5,
    side: 'prefix',
    pool: 'element',
    rangeTokens: ['weapon', 'gloves', 'ranged_quiver'],
    canTranscendT0: true,
    cols: [
      { label: '攻击物点', maxM: 45, effectKey: 'flat_attack_phys', op: 'flat', unit: 'point' },
      { label: '攻击火点', maxM: 55, effectKey: 'flat_attack_fire', op: 'flat', unit: 'point' },
      { label: '攻击冰点', maxM: 50, effectKey: 'flat_attack_cold', op: 'flat', unit: 'point' },
      { label: '攻击电点', maxM: 65, effectKey: 'flat_attack_light', op: 'flat', unit: 'point' },
      { label: '攻击毒点', maxM: 50, effectKey: 'flat_attack_poison', op: 'flat', unit: 'point' },
      { label: '攻击魔点', maxM: 40, effectKey: 'flat_attack_magic', op: 'flat', unit: 'point' },
    ],
  },
  // 06 | 前系法饰★ | 法术物点:40点,法术火点:45点,法术冰点:40点,法术电点:55点,法术毒点:45点,法术魔点:40点
  {
    row: 6,
    side: 'prefix',
    pool: 'element',
    rangeTokens: ['caster', 'jewelry'],
    canTranscendT0: true,
    cols: [
      { label: '法术物点', maxM: 40, effectKey: 'flat_spell_phys', op: 'flat', unit: 'point' },
      { label: '法术火点', maxM: 45, effectKey: 'flat_spell_fire', op: 'flat', unit: 'point' },
      { label: '法术冰点', maxM: 40, effectKey: 'flat_spell_cold', op: 'flat', unit: 'point' },
      { label: '法术电点', maxM: 55, effectKey: 'flat_spell_light', op: 'flat', unit: 'point' },
      { label: '法术毒点', maxM: 45, effectKey: 'flat_spell_poison', op: 'flat', unit: 'point' },
      { label: '法术魔点', maxM: 40, effectKey: 'flat_spell_magic', op: 'flat', unit: 'point' },
    ],
  },
  // 07 | 后系武饰 | 物穿:12,火穿:12,冰穿:12,电穿:12,毒穿:12,魔穿:12
  {
    row: 7,
    side: 'suffix',
    pool: 'element',
    rangeTokens: ['weapon', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '物穿', maxM: 12, effectKey: 'pierce_phys', op: 'flat', unit: 'pct_point' },
      { label: '火穿', maxM: 12, effectKey: 'pierce_fire', op: 'flat', unit: 'pct_point' },
      { label: '冰穿', maxM: 12, effectKey: 'pierce_cold', op: 'flat', unit: 'pct_point' },
      { label: '电穿', maxM: 12, effectKey: 'pierce_light', op: 'flat', unit: 'pct_point' },
      { label: '毒穿', maxM: 12, effectKey: 'pierce_poison', op: 'flat', unit: 'pct_point' },
      { label: '魔穿', maxM: 12, effectKey: 'pierce_magic', op: 'flat', unit: 'pct_point' },
    ],
  },
  // 08 | 前机武手射 | 物转火:40,物转冰:40,物转电:40,物转毒:40 (4 cols! Quiver M=60)
  {
    row: 8,
    side: 'prefix',
    pool: 'mechanic',
    rangeTokens: ['weapon', 'gloves', 'ranged_quiver'],
    canTranscendT0: false,
    cols: [
      { label: '物转火', maxM: 40, quiverOverrideMaxM: 60, effectKey: 'convert_element', op: 'convert', unit: 'pct_point', fromElement: 'phys', toElement: 'fire' },
      { label: '物转冰', maxM: 40, quiverOverrideMaxM: 60, effectKey: 'convert_element', op: 'convert', unit: 'pct_point', fromElement: 'phys', toElement: 'cold' },
      { label: '物转电', maxM: 40, quiverOverrideMaxM: 60, effectKey: 'convert_element', op: 'convert', unit: 'pct_point', fromElement: 'phys', toElement: 'light' },
      { label: '物转毒', maxM: 40, quiverOverrideMaxM: 60, effectKey: 'convert_element', op: 'convert', unit: 'pct_point', fromElement: 'phys', toElement: 'poison' },
    ],
  },
  // 09 | 前位武★ | 本地ED:180,攻击伤:50,法术伤:50,暴伤:45,重击伤:60,范围伤:45
  {
    row: 9,
    side: 'prefix',
    pool: 'slot',
    rangeTokens: ['weapon'],
    canTranscendT0: true,
    cols: [
      { label: '本地ED', maxM: 180, effectKey: 'local_ed', scope: 'local_weapon', op: 'inc', unit: 'pct_point' },
      { label: '攻击伤', maxM: 50, effectKey: 'dmg_attack', op: 'inc', unit: 'pct_point' },
      { label: '法术伤', maxM: 50, effectKey: 'dmg_spell', op: 'inc', unit: 'pct_point' },
      { label: '暴伤', maxM: 45, effectKey: 'crit_damage', op: 'flat', unit: 'pct_point' },
      { label: '重击伤', maxM: 60, effectKey: 'dmg_slam', op: 'inc', unit: 'pct_point' },
      { label: '范围伤', maxM: 45, effectKey: 'dmg_aoe', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 10 | 后位武手饰 | IAS:30,FCR:30,暴率:12,攻吸:6,法吸:5,冷却恢复:18
  {
    row: 10,
    side: 'suffix',
    pool: 'slot',
    rangeTokens: ['weapon', 'gloves', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: 'IAS', maxM: 30, effectKey: 'ias', op: 'flat', unit: 'pct_point' },
      { label: 'FCR', maxM: 30, effectKey: 'fcr', op: 'flat', unit: 'pct_point' },
      { label: '暴率', maxM: 12, effectKey: 'crit_chance', op: 'flat', unit: 'pct_point' },
      { label: '攻吸', maxM: 6, effectKey: 'attack_leech', op: 'flat', unit: 'pct_point' },
      { label: '法吸', maxM: 5, effectKey: 'spell_leech', op: 'flat', unit: 'pct_point' },
      { label: '冷却恢复', maxM: 18, effectKey: 'cd_recovery', op: 'flat', unit: 'pct_point' },
    ],
  },
  // 11 | 后位防 | FHR:35,FBR:35,FRW:30,格挡:10,闪避:8,物减:7
  {
    row: 11,
    side: 'suffix',
    pool: 'slot',
    rangeTokens: ['defense'],
    canTranscendT0: false,
    cols: [
      { label: 'FHR', maxM: 35, effectKey: 'fhr', op: 'flat', unit: 'pct_point' },
      { label: 'FBR', maxM: 35, effectKey: 'fbr', op: 'flat', unit: 'pct_point' },
      { label: 'FRW', maxM: 30, effectKey: 'frw', op: 'flat', unit: 'pct_point' },
      { label: '格挡', maxM: 10, effectKey: 'block', op: 'flat', unit: 'pct_point' },
      { label: '闪避', maxM: 8, effectKey: 'dodge', op: 'flat', unit: 'pct_point' },
      { label: '物减', maxM: 7, effectKey: 'phys_dr', op: 'flat', unit: 'pct_point' },
    ],
  },
  // 12 | 前机防饰 | 生命百分比:15,法力百分比:20,护甲百分比:50,每秒回血:20点,每秒回蓝:8点,减耗:12
  {
    row: 12,
    side: 'prefix',
    pool: 'mechanic',
    rangeTokens: ['defense', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '生命百分比', maxM: 15, effectKey: 'life', op: 'inc', unit: 'pct_point' },
      { label: '法力百分比', maxM: 20, effectKey: 'mana', op: 'inc', unit: 'pct_point' },
      { label: '护甲百分比', maxM: 50, effectKey: 'armor', op: 'inc', unit: 'pct_point' },
      { label: '每秒回血', maxM: 20, effectKey: 'life_regen_per_sec', op: 'flat', unit: 'point' },
      { label: '每秒回蓝', maxM: 8, effectKey: 'mana_regen_per_sec', op: 'flat', unit: 'point' },
      { label: '减耗', maxM: 12, effectKey: 'cost_reduction', op: 'flat', unit: 'pct_point' },
    ],
  },
  // 13 | 后族射 | 穿刺:45,投射伤:50,分裂伤:60,折返伤:60,远程伤:45,标记时长:40
  {
    row: 13,
    side: 'suffix',
    pool: 'family',
    rangeTokens: ['ranged_quiver'],
    canTranscendT0: false,
    cols: [
      { label: '穿刺', maxM: 45, effectKey: 'pierce_chance', op: 'flat', unit: 'pct_point' },
      { label: '投射伤', maxM: 50, effectKey: 'dmg_projectile', op: 'inc', unit: 'pct_point' },
      { label: '分裂伤', maxM: 60, effectKey: 'dmg_split', op: 'inc', unit: 'pct_point' },
      { label: '折返伤', maxM: 60, effectKey: 'dmg_return', op: 'inc', unit: 'pct_point' },
      { label: '远程伤', maxM: 45, effectKey: 'dmg_ranged', op: 'inc', unit: 'pct_point' },
      { label: '标记时长', maxM: 40, effectKey: 'mark_duration', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 14 | 前族近手 | 近战伤:55,旋风伤:70,盾击伤:70,武学伤:70,变形伤:65,怒气获取:35
  {
    row: 14,
    side: 'prefix',
    pool: 'family',
    rangeTokens: ['melee', 'gloves'],
    canTranscendT0: false,
    cols: [
      { label: '近战伤', maxM: 55, effectKey: 'dmg_melee', op: 'inc', unit: 'pct_point' },
      { label: '旋风伤', maxM: 70, effectKey: 'dmg_whirlwind', op: 'inc', unit: 'pct_point' },
      { label: '盾击伤', maxM: 70, effectKey: 'dmg_shield_bash', op: 'inc', unit: 'pct_point' },
      { label: '武学伤', maxM: 70, effectKey: 'dmg_martial', op: 'inc', unit: 'pct_point' },
      { label: '变形伤', maxM: 65, effectKey: 'dmg_shapeshift', op: 'inc', unit: 'pct_point' },
      { label: '怒气获取', maxM: 35, effectKey: 'fury_gain', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 15 | 后机法饰 | 召唤伤:65,召唤攻速:25,召唤生命:45,召唤全抗:30,召唤暴率:10,召唤物点:55点
  {
    row: 15,
    side: 'suffix',
    pool: 'mechanic',
    rangeTokens: ['caster', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '召唤伤', maxM: 65, effectKey: 'dmg_summon', scope: 'summon', op: 'inc', unit: 'pct_point' },
      { label: '召唤攻速', maxM: 25, effectKey: 'summon_ias', scope: 'summon', op: 'flat', unit: 'pct_point' },
      { label: '召唤生命', maxM: 45, effectKey: 'summon_life', scope: 'summon', op: 'inc', unit: 'pct_point' },
      { label: '召唤全抗', maxM: 30, effectKey: 'summon_res_all', scope: 'summon', op: 'flat', unit: 'pct_point' },
      { label: '召唤暴率', maxM: 10, effectKey: 'summon_crit_chance', scope: 'summon', op: 'flat', unit: 'pct_point' },
      { label: '召唤物点', maxM: 55, effectKey: 'flat_summon_phys', scope: 'summon', op: 'flat', unit: 'point' },
    ],
  },
  // 16 | 前机武饰 | 机关伤:65,部署速:30,机关攻速:25,机关电点:55点,构装伤:45,机关时长:40
  {
    row: 16,
    side: 'prefix',
    pool: 'mechanic',
    rangeTokens: ['weapon', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '机关伤', maxM: 65, effectKey: 'dmg_trap', scope: 'trap', op: 'inc', unit: 'pct_point' },
      { label: '部署速', maxM: 30, effectKey: 'deploy_speed', scope: 'self', op: 'flat', unit: 'pct_point' },
      { label: '机关攻速', maxM: 25, effectKey: 'trap_ias', scope: 'trap', op: 'flat', unit: 'pct_point' },
      { label: '机关电点', maxM: 55, effectKey: 'flat_trap_light', scope: 'trap', op: 'flat', unit: 'point' },
      { label: '构装伤', maxM: 45, effectKey: 'dmg_construct', scope: 'construct', op: 'inc', unit: 'pct_point' },
      { label: '机关时长', maxM: 40, effectKey: 'trap_duration', scope: 'trap', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 17 | 后异全 | 流血率:40,点燃率:40,寒量获取:30,感电时长:50,施毒率:45,印记时长:50
  {
    row: 17,
    side: 'suffix',
    pool: 'ailment',
    rangeTokens: ['all'],
    canTranscendT0: false,
    cols: [
      { label: '流血率', maxM: 40, effectKey: 'bleed_chance', op: 'flat', unit: 'pct_point' },
      { label: '点燃率', maxM: 40, effectKey: 'ignite_chance', op: 'flat', unit: 'pct_point' },
      { label: '寒量获取', maxM: 30, effectKey: 'chill_gain', op: 'inc', unit: 'pct_point' },
      { label: '感电时长', maxM: 50, effectKey: 'shock_duration', op: 'inc', unit: 'pct_point' },
      { label: '施毒率', maxM: 45, effectKey: 'poison_chance', op: 'flat', unit: 'pct_point' },
      { label: '印记时长', maxM: 50, effectKey: 'arcane_mark_duration', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 18 | 前异武饰★ | 流血伤:60,点燃伤:60,毒持续伤:60,持续伤:45,反应伤:55,异常时长:40
  {
    row: 18,
    side: 'prefix',
    pool: 'ailment',
    rangeTokens: ['weapon', 'jewelry'],
    canTranscendT0: true,
    cols: [
      { label: '流血伤', maxM: 60, effectKey: 'dmg_bleed', op: 'inc', unit: 'pct_point' },
      { label: '点燃伤', maxM: 60, effectKey: 'dmg_ignite', op: 'inc', unit: 'pct_point' },
      { label: '毒持续伤', maxM: 60, effectKey: 'dmg_poison_dot', op: 'inc', unit: 'pct_point' },
      { label: '持续伤', maxM: 45, effectKey: 'dmg_dot', op: 'inc', unit: 'pct_point' },
      { label: '反应伤', maxM: 55, effectKey: 'dmg_reaction', op: 'inc', unit: 'pct_point' },
      { label: '异常时长', maxM: 40, effectKey: 'ailment_duration', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 19 | 后机武饰 | 光环效果:25,场时长:35,场周期速:20,保球率:18,热量获取:20,触发法术伤:50
  {
    row: 19,
    side: 'suffix',
    pool: 'mechanic',
    rangeTokens: ['weapon', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '光环效果', maxM: 25, effectKey: 'aura_effect', op: 'inc', unit: 'pct_point' },
      { label: '场时长', maxM: 35, effectKey: 'field_duration', op: 'inc', unit: 'pct_point' },
      { label: '场周期速', maxM: 20, effectKey: 'period_speed', op: 'flat', unit: 'pct_point' },
      { label: '保球率', maxM: 18, effectKey: 'charge_retention', op: 'flat', unit: 'pct_point' },
      { label: '热量获取', maxM: 20, effectKey: 'heat_gain', op: 'inc', unit: 'pct_point' },
      { label: '触发法术伤', maxM: 50, effectKey: 'dmg_triggered_spell', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 20 | 前机防饰 | 佣兵伤:60,佣兵攻速:25,佣兵全抗:25,佣兵生命:45,低血伤:65,护盾恢复:40
  {
    row: 20,
    side: 'prefix',
    pool: 'mechanic',
    rangeTokens: ['defense', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '佣兵伤', maxM: 60, effectKey: 'dmg_mercenary', scope: 'mercenary', op: 'inc', unit: 'pct_point' },
      { label: '佣兵攻速', maxM: 25, effectKey: 'mercenary_ias', scope: 'mercenary', op: 'flat', unit: 'pct_point' },
      { label: '佣兵全抗', maxM: 25, effectKey: 'mercenary_res_all', scope: 'mercenary', op: 'flat', unit: 'pct_point' },
      { label: '佣兵生命', maxM: 45, effectKey: 'mercenary_life', scope: 'mercenary', op: 'inc', unit: 'pct_point' },
      { label: '低血伤', maxM: 65, effectKey: 'dmg_low_life', scope: 'self', op: 'inc', unit: 'pct_point', condition: { kind: 'hp_ratio_lte', threshold: 0.35 } },
      { label: '护盾恢复', maxM: 40, effectKey: 'ward_regen', scope: 'self', op: 'inc', unit: 'pct_point' },
    ],
  },
  // 21 | 后特武射法 | 连锁:1次,分裂:1次,初弹:1次,召唤容量:1次,塔上限:1次,P软级:1次,Q软级:1次 (7 cols!)
  {
    row: 21,
    side: 'suffix',
    pool: 'special',
    rangeTokens: ['weapon', 'ranged_quiver', 'caster'],
    canTranscendT0: false,
    cols: [
      { label: '连锁', maxM: 1, effectKey: 'chain_count', op: 'flat', unit: 'count', isDiscreteCount: true },
      { label: '分裂', maxM: 1, effectKey: 'split_count', op: 'flat', unit: 'count', isDiscreteCount: true },
      { label: '初弹', maxM: 1, effectKey: 'projectile_count', op: 'flat', unit: 'count', isDiscreteCount: true },
      { label: '召唤容量', maxM: 1, effectKey: 'summon_cap', op: 'flat', unit: 'count', isDiscreteCount: true },
      { label: '塔上限', maxM: 1, effectKey: 'sentry_cap', op: 'flat', unit: 'count', isDiscreteCount: true },
      { label: 'P软级', maxM: 1, effectKey: 'soft_rank_P', op: 'flat', unit: 'count', isDiscreteCount: true },
      { label: 'Q软级', maxM: 1, effectKey: 'soft_rank_Q', op: 'flat', unit: 'count', isDiscreteCount: true },
    ],
  },
  // 22 | 前特武饰 | 命中落雷:15,命中霜刺:15,格挡圣火:25,实付星爆:12,召唤命中毒针:12,闪避风刃:25
  {
    row: 22,
    side: 'prefix',
    pool: 'special',
    rangeTokens: ['weapon', 'jewelry'],
    canTranscendT0: false,
    cols: [
      { label: '命中落雷', maxM: 15, effectKey: 'trigger_on_hit', op: 'trigger', unit: 'pct_point', refId: 'proc.a22_lightning_bolt', group: 'a22_proc', icdFrames: 10, matchTags: ['direct'] },
      { label: '命中霜刺', maxM: 15, effectKey: 'trigger_on_hit', op: 'trigger', unit: 'pct_point', refId: 'proc.a22_frost_spike', group: 'a22_proc', icdFrames: 10, matchTags: ['direct'] },
      { label: '格挡圣火', maxM: 25, effectKey: 'trigger_on_block', op: 'trigger', unit: 'pct_point', refId: 'proc.a22_holy_fire', group: 'a22_proc', icdFrames: 10 },
      { label: '实付星爆', maxM: 12, effectKey: 'trigger_on_paid', op: 'trigger', unit: 'pct_point', refId: 'proc.a22_starburst', group: 'a22_proc', icdFrames: 10 },
      { label: '召唤命中毒针', maxM: 12, effectKey: 'trigger_on_summon_hit', op: 'trigger', unit: 'pct_point', refId: 'proc.a22_summon_poison_dart', group: 'a22_proc', icdFrames: 10 },
      { label: '闪避风刃', maxM: 25, effectKey: 'trigger_on_dodge', op: 'trigger', unit: 'pct_point', refId: 'proc.a22_wind_blade', group: 'a22_proc', icdFrames: 10 },
    ],
  },
  // 23 | 后特全仅蓝 | 极限IAS:45,极限FCR:45,极限全抗:28,极限统御:48点,极限暴伤:80,极限寻魔:65
  {
    row: 23,
    side: 'suffix',
    pool: 'special',
    rangeTokens: ['all'],
    canTranscendT0: false,
    magicOnlyExtreme: true,
    cols: [
      { label: '极限IAS', maxM: 45, extremeLowerBound: 31, mutexGroupOverride: 'a10.1', effectKey: 'ias', op: 'flat', unit: 'pct_point' },
      { label: '极限FCR', maxM: 45, extremeLowerBound: 31, mutexGroupOverride: 'a10.2', effectKey: 'fcr', op: 'flat', unit: 'pct_point' },
      { label: '极限全抗', maxM: 28, extremeLowerBound: 19, mutexGroupOverride: 'a03.7', effectKey: 'res_all', op: 'flat', unit: 'pct_point' },
      { label: '极限统御', maxM: 48, extremeLowerBound: 31, mutexGroupOverride: 'a02.5', effectKey: 'command', op: 'flat', unit: 'point' },
      { label: '极限暴伤', maxM: 80, extremeLowerBound: 46, mutexGroupOverride: 'a09.4', effectKey: 'crit_damage', op: 'flat', unit: 'pct_point' },
      { label: '极限寻魔', maxM: 65, extremeLowerBound: 36, mutexGroupOverride: 'a02.6', effectKey: 'magic_find', op: 'flat', unit: 'pct_point' },
    ],
  },
];

export const ALL_AFFIX_ENTRIES_V3: readonly AffixEntrySpecV3[] = (() => {
  const out: AffixEntrySpecV3[] = [];
  for (const rowSpec of RAW_23_AFFIX_ROWS_V3) {
    const rowCode = `a${String(rowSpec.row).padStart(2, '0')}`;
    const allowedFamilies = expandAllowedBaseFamiliesV3(rowSpec.rangeTokens);
    const essenceKey = getEssenceKeyForAffixRowV3(rowSpec.row);
    const weight = AFFIX_POOL_WEIGHTS_V3[rowSpec.pool];

    rowSpec.cols.forEach((colSpec, idx) => {
      const col = idx + 1;
      const id = `${rowCode}.${col}`;
      const mutexGroup = colSpec.mutexGroupOverride ?? id;
      out.push({
        id,
        row: rowSpec.row,
        col,
        mutexGroup,
        label: colSpec.label,
        side: rowSpec.side,
        pool: rowSpec.pool,
        weight,
        rangeTokens: rowSpec.rangeTokens,
        allowedFamilies,
        canTranscendT0: rowSpec.canTranscendT0,
        magicOnlyExtreme: Boolean(rowSpec.magicOnlyExtreme),
        isDiscreteCount: Boolean(colSpec.isDiscreteCount),
        maxM: colSpec.maxM,
        quiverOverrideMaxM: colSpec.quiverOverrideMaxM,
        extremeLowerBound: colSpec.extremeLowerBound,
        essenceKey,
        effectKey: colSpec.effectKey,
        scope: colSpec.scope ?? 'self',
        op: colSpec.op,
        unit: colSpec.unit,
        condition: colSpec.condition,
        group: colSpec.group,
        refId: colSpec.refId,
        fromElement: colSpec.fromElement,
        toElement: colSpec.toElement,
        matchTags: colSpec.matchTags,
        icdFrames: colSpec.icdFrames,
      });
    });
  }
  return out;
})();

export const AFFIX_BY_ID_V3: Readonly<Record<string, AffixEntrySpecV3>> = (() => {
  const map: Record<string, AffixEntrySpecV3> = {};
  const byLabel: Record<string, AffixEntrySpecV3> = {};
  for (const a of ALL_AFFIX_ENTRIES_V3) {
    map[a.id] = a;
    byLabel[a.label] = a;
  }
  return map;
})();

export const AFFIX_BY_LABEL_V3: Readonly<Record<string, AffixEntrySpecV3>> = (() => {
  const map: Record<string, AffixEntrySpecV3> = {};
  for (const a of ALL_AFFIX_ENTRIES_V3) {
    map[a.label] = a;
  }
  // Common BUILDS.md label aliases (e.g. `ED` -> `本地ED`)
  map['ED'] = map['本地ED'];
  return map;
})();

/** Exact 132 independent random mutex groups (`a01`–`a22`, excluding row 23 blue-exclusive variants per ITEMS.md line 60) */
export const INDEPENDENT_132_AFFIX_GROUPS_V3: readonly AffixEntrySpecV3[] = ALL_AFFIX_ENTRIES_V3.filter(
  a => !a.magicOnlyExtreme
);

/** Exact 6 blue-exclusive (`仅蓝`) extreme affixes (`a23.1`–`a23.6`) */
export const BLUE_EXCLUSIVE_6_AFFIXES_V3: readonly AffixEntrySpecV3[] = ALL_AFFIX_ENTRIES_V3.filter(
  a => a.magicOnlyExtreme
);

/**
 * Exports all 138 affix definitions (`132` independent + `6` blue-exclusive) + `6` row-22 proc skill definitions
 * + `1` `U06` decrepify proc definition + `48` base-innate variable override definitions (`innate.b01`..`innate.b48`)
 * as strict `DefinitionV3[]` validated by `DefinitionRegistryV3`.
 */
export function buildS4AffixAndProcDefinitionsV3(): DefinitionV3[] {
  const defs: DefinitionV3[] = [];

  // 1. Row-22 & U06 proc target skill definitions (must exist for refId validation)
  for (const proc of ROW22_PROC_BLUEPRINTS_V3) {
    defs.push({
      id: proc.procId,
      revision: 1,
      category: 'skill',
      displayName: proc.displayName,
      description: proc.description,
      tags: ['v3_item_proc', 'a22_proc', proc.element, ...(proc.isAoe ? ['aoe'] : ['single'])],
      effects: [],
      sourceKeys: ['items_table:row_22'],
    });
  }
  defs.push({
    id: 'proc.u06_decrep_phys_15',
    revision: 1,
    category: 'skill',
    displayName: '衰老破甲',
    description: '敌方物理抗性−15点，持续75F',
    tags: ['v3_item_proc', 'curse', 'phys'],
    effects: [
      {
        id: 'proc.u06_decrep_phys_15_eff',
        key: 'enemy_lower_res_phys',
        scope: 'enemy',
        op: 'flat',
        value: 15,
        unit: 'pct_point',
        sourceId: 'proc.u06_decrep_phys_15',
      },
    ],
    sourceKeys: ['catalog:U06'],
  });

  // 2. Base innate variable override definitions (`innate.b01` .. `innate.b48`) for 90-110% implicit rolls
  for (const fKey of ALL_48_FAMILIES) {
    const fam = BASE_FAMILY_SPECS_V3[fKey];
    if (!fam.innatePerTier) continue;
    const defId = `innate.${fKey}`;
    defs.push({
      id: defId,
      revision: 1,
      category: 'affix',
      displayName: `${fam.familyName}固有属性`,
      description: `${fam.familyName}底材固有特色（90%–110%变量）`,
      tags: ['v3_base_innate', fKey],
      effects: [
        {
          id: `${defId}_eff`,
          key: fam.innatePerTier.key,
          scope: fam.innatePerTier.scope,
          op: fam.innatePerTier.op,
          value: fam.innatePerTier.value,
          unit: fam.innatePerTier.unit,
          sourceId: defId,
        },
      ],
      sourceKeys: [`items_table:innate_${fKey}`],
    });
  }

  // 3. All 138 (`a01.1` .. `a23.6`) affix definitions
  for (const afx of ALL_AFFIX_ENTRIES_V3) {
    const eff: EffectSpecV3 = {
      id: `${afx.id}_eff`,
      key: afx.effectKey,
      scope: afx.scope,
      op: afx.op,
      value: afx.maxM,
      unit: afx.unit,
      sourceId: afx.id,
      ...(afx.condition ? { condition: afx.condition } : {}),
      ...(afx.group ? { group: afx.group } : {}),
      ...(afx.refId ? { refId: afx.refId } : {}),
      ...(afx.fromElement ? { fromElement: afx.fromElement } : {}),
      ...(afx.toElement ? { toElement: afx.toElement } : {}),
      ...(afx.matchTags ? { matchTags: afx.matchTags } : {}),
      ...(afx.icdFrames !== undefined ? { icdFrames: afx.icdFrames } : {}),
    };

    defs.push({
      id: afx.id,
      revision: 1,
      category: 'affix',
      displayName: afx.label,
      description: `${afx.side === 'prefix' ? '前缀' : '后缀'} · ${afx.label}（T1上界 ${afx.maxM}${afx.quiverOverrideMaxM ? ` / 箭袋${afx.quiverOverrideMaxM}` : ''}）`,
      tags: [
        'v3_random_affix',
        afx.side,
        `pool_${afx.pool}`,
        `mutex_${afx.mutexGroup}`,
        afx.essenceKey,
        ...(afx.canTranscendT0 ? ['can_t0'] : []),
        ...(afx.magicOnlyExtreme ? ['magic_only_extreme'] : []),
        ...(afx.isDiscreteCount ? ['discrete_count'] : []),
      ],
      effects: [eff],
      sourceKeys: [`items_table:${afx.id}`],
    });
  }

  return defs;
}
