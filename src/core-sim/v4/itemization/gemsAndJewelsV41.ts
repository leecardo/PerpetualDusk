/**
 * PerpetualDusk V4.1 · 24 Gems x 5 Host Contexts (120 Frozen Static Entries),
 * Deterministic 3->1 Gem Synthesis, Rare Jewels & 18 Unique Facet Jewels (docs/v4.1/02 §2–3)
 */

import {
  GEM_COLORS_V41,
  GEM_GRADES_V41,
  SOCKET_HOST_CONTEXTS_V41,
  type EconomyWalletV41,
  type ElementV4,
  type EquipmentStatPayloadV41,
  type GemColorV41,
  type GemGradeV41,
  type GemIdV41,
  type JewelInstanceV41,
  type RngFourStreamsStateV4,
  type SocketHostContextV41,
  type Vec6,
} from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import type { GemHostTableEntryV41 } from './m0FixturesV41.js';

export const GEM_GRADE_RATIOS_V41: Readonly<Record<GemGradeV41, number>> = Object.freeze({
  1: 0.35,
  2: 0.60,
  3: 0.80,
  4: 1.00,
});

export const GEM_GRADE_REQ_LEVELS_V41: Readonly<Record<GemGradeV41, number>> = Object.freeze({
  1: 1,
  2: 6,
  3: 12,
  4: 18,
});

const GEM_COLOR_LABELS_ZH: Readonly<Record<GemColorV41, string>> = {
  ruby: '绯红宝石',
  sapphire: '苍蓝宝石',
  topaz: '煌黄宝石',
  emerald: '翠绿宝石',
  amethyst: '幽紫宝石',
  bonestone: '苍白骸骨石',
};

const GEM_GRADE_LABELS_ZH: Readonly<Record<GemGradeV41, string>> = {
  1: '碎裂',
  2: '标准',
  3: '无瑕',
  4: '完美',
};

export interface FormalGemDefinitionV41 extends GemHostTableEntryV41 {
  readonly color: GemColorV41;
  readonly grade: GemGradeV41;
  readonly label: string;
  readonly scaleRatio: number;
}

export function scaleGemFloorMin1V41(g4IntVal: number, ratio: number): number {
  if (g4IntVal <= 0) return 0;
  return Math.max(1, Math.floor(g4IntVal * ratio + 1e-9));
}

export function scaleGemPctPointsV41(g4PctPts: number, ratio: number): number {
  return Math.round(g4PctPts * ratio * 100) / 100;
}

export function scaleGemDecimalRatioV41(g4DecimalRatio: number, ratio: number): number {
  return Math.round(g4DecimalRatio * ratio * 10000) / 10000;
}

export function scaleGemPerSecV41(g4PerSec: number, ratio: number): number {
  return Math.round(g4PerSec * ratio * 100) / 100;
}

function buildVec6Single(idx: 0 | 1 | 2 | 3 | 4 | 5, val: number): Vec6 {
  const arr = [0, 0, 0, 0, 0, 0];
  arr[idx] = val;
  return Object.freeze(arr) as unknown as Vec6;
}

function buildVec6AllElem(val: number): Vec6 {
  return Object.freeze([0, val, val, val, val, val]) as unknown as Vec6;
}

function buildGemHostsForColorAndRatio(
  color: GemColorV41,
  r: number,
): Readonly<Record<SocketHostContextV41, EquipmentStatPayloadV41>> {
  const fl = (v: number) => scaleGemFloorMin1V41(v, r);
  const pp = (v: number) => scaleGemPctPointsV41(v, r);
  const dr = (v: number) => scaleGemDecimalRatioV41(v, r);
  const ps = (v: number) => scaleGemPerSecV41(v, r);

  if (color === 'ruby') {
    return Object.freeze({
      W_weapon: Object.freeze({ localFlat: buildVec6Single(1, fl(22)) }),
      S_caster: Object.freeze({ spellAddedFlat: buildVec6Single(1, fl(18)), heatGenEfficiencyPct: pp(8) }),
      B_shield: Object.freeze({ localFlat: buildVec6Single(1, fl(20)), onBlockHealFlat: fl(24) }),
      K_boot: Object.freeze({ localFlat: buildVec6Single(1, fl(20)), ailmentMagnitudePct: pp(12) }),
      A_armor_jewelry: Object.freeze({ flatMaxLife: fl(65), resistances: buildVec6Single(1, pp(16)) }),
    });
  }
  if (color === 'sapphire') {
    return Object.freeze({
      W_weapon: Object.freeze({ localFlat: buildVec6Single(2, fl(22)) }),
      S_caster: Object.freeze({ flatMaxMana: fl(55), manaRegenPerSec: ps(2.4) }),
      B_shield: Object.freeze({ localFlat: buildVec6Single(2, fl(20)), maxResBonus: buildVec6Single(2, pp(3)) }),
      K_boot: Object.freeze({ localFlat: buildVec6Single(2, fl(20)), chillBuildUpPct: pp(15) }),
      A_armor_jewelry: Object.freeze({ flatMaxMana: fl(50), resistances: buildVec6Single(2, pp(16)) }),
    });
  }
  if (color === 'topaz') {
    return Object.freeze({
      W_weapon: Object.freeze({ localFlat: buildVec6Single(3, fl(24)) }),
      S_caster: Object.freeze({ globalFcrPct: pp(10), triggerManaCostReductionPct: pp(10) }),
      B_shield: Object.freeze({ localFlat: buildVec6Single(3, fl(22)), maxResBonus: buildVec6Single(3, pp(3)) }),
      K_boot: Object.freeze({ localFlat: buildVec6Single(3, fl(22)), dodgeRecoveryPct: pp(8) }),
      A_armor_jewelry: Object.freeze({ resistances: buildVec6Single(3, pp(16)), magicFindPct: pp(18) }),
    });
  }
  if (color === 'emerald') {
    return Object.freeze({
      W_weapon: Object.freeze({ localFlat: buildVec6Single(4, fl(20)), localIasPct: pp(10) }),
      S_caster: Object.freeze({ poisonFasterTickPct: pp(16), projectileSpeedPct: pp(8) }),
      B_shield: Object.freeze({ localBlockBonus: dr(0.06), localIasPct: pp(10) }),
      K_boot: Object.freeze({ localIasPct: pp(12), moveSpeedPct: pp(8) }),
      A_armor_jewelry: Object.freeze({ permStats: Object.freeze({ dex: fl(14) }), resistances: buildVec6Single(4, pp(16)) }),
    });
  }
  if (color === 'amethyst') {
    return Object.freeze({
      W_weapon: Object.freeze({ localEd: dr(0.28) }),
      S_caster: Object.freeze({ spellAddedFlat: buildVec6Single(5, fl(16)), heatDissipationPct: pp(10) }),
      B_shield: Object.freeze({ localEd: dr(0.30) }),
      K_boot: Object.freeze({ localEd: dr(0.30) }),
      A_armor_jewelry: Object.freeze({ permStats: Object.freeze({ str: fl(14) }), commandPerm: fl(12) }),
    });
  }
  return Object.freeze({
    W_weapon: Object.freeze({ localFlat: buildVec6Single(0, fl(16)), weaponParryChance: dr(0.06) }),
    S_caster: Object.freeze({ fieldAndConstructInc: dr(0.14), permStats: Object.freeze({ ene: fl(10) }) }),
    B_shield: Object.freeze({ resistances: buildVec6AllElem(pp(14)) }),
    K_boot: Object.freeze({ localFlat: buildVec6Single(0, fl(18)), ailmentMagnitudePct: pp(12) }),
    A_armor_jewelry: Object.freeze({ resistances: buildVec6AllElem(pp(9)), flatArmor: fl(75) }),
  });
}

function buildAll24FormalGems(): readonly FormalGemDefinitionV41[] {
  const list: FormalGemDefinitionV41[] = [];
  for (const color of GEM_COLORS_V41) {
    for (const grade of GEM_GRADES_V41) {
      const gemId: GemIdV41 = `gem_${color}_g${grade}`;
      const ratio = GEM_GRADE_RATIOS_V41[grade];
      list.push(
        Object.freeze({
          gemId,
          color,
          grade,
          label: `${GEM_GRADE_LABELS_ZH[grade]}${GEM_COLOR_LABELS_ZH[color]}`,
          reqLevel: GEM_GRADE_REQ_LEVELS_V41[grade],
          scaleRatio: ratio,
          byHost: buildGemHostsForColorAndRatio(color, ratio),
        }),
      );
    }
  }
  return Object.freeze(list);
}

export const ALL_24_GEMS_V41: readonly FormalGemDefinitionV41[] = buildAll24FormalGems();

const FORMAL_GEM_MAP_V41 = new Map<GemIdV41, FormalGemDefinitionV41>(
  ALL_24_GEMS_V41.map((g) => [g.gemId, g]),
);

export function getFormalGemByIdV41(gemId: GemIdV41): FormalGemDefinitionV41 | undefined {
  return FORMAL_GEM_MAP_V41.get(gemId);
}

export function combineThreeGemsDeterministicV41(
  wallet: EconomyWalletV41,
  gemId: GemIdV41,
): { readonly ok: boolean; readonly errorCode?: string; readonly outputGemId?: GemIdV41; readonly nextWallet: EconomyWalletV41 } {
  const def = FORMAL_GEM_MAP_V41.get(gemId);
  if (!def) return { ok: false, errorCode: 'UNKNOWN_GEM_ID', nextWallet: wallet };
  if (def.grade >= 4) return { ok: false, errorCode: 'GEM_ALREADY_MAX_GRADE', nextWallet: wallet };
  const have = wallet.gems[gemId] ?? 0;
  if (!Number.isSafeInteger(have) || have < 3) {
    return { ok: false, errorCode: 'INSUFFICIENT_GEMS', nextWallet: wallet };
  }
  const nextGrade = (def.grade + 1) as GemGradeV41;
  const outputGemId: GemIdV41 = `gem_${def.color}_g${nextGrade}`;
  const nextGems: Record<string, number> = { ...wallet.gems };
  nextGems[gemId] = have - 3;
  nextGems[outputGemId] = (nextGems[outputGemId] ?? 0) + 1;
  return {
    ok: true,
    outputGemId,
    nextWallet: { ...wallet, gems: nextGems },
  };
}

export interface UniqueFacetCatalogDefV41 {
  readonly facetDefId: string;
  readonly uniqueJewelFamilyId: string;
  readonly label: string;
  readonly reqLevel: number;
  readonly series: 'prismatic' | 'chrono_loop';
  readonly payload: EquipmentStatPayloadV41;
}

function mkPrismaticFacet(
  elemIdx: 0 | 1 | 2 | 3 | 4 | 5,
  element: ElementV4,
  nameZh: string,
  hook: 'on_effective_hit' | 'on_crit' | 'on_block',
): UniqueFacetCatalogDefV41 {
  return Object.freeze({
    facetDefId: `v41_facet_prism_${element}`,
    uniqueJewelFamilyId: `facet_prism_${element}`,
    label: `棱光刻面·${nameZh}`,
    reqLevel: 55,
    series: 'prismatic',
    payload: Object.freeze({
      sourcePenetration: buildVec6Single(elemIdx, 5),
      globalIncByElement: buildVec6Single(elemIdx, 0.14),
      grantedTrigger: Object.freeze({
        effectId: `facet_nova_${element}`,
        hook,
        allowedBases: ['W', 'S', 'B', 'K', 'C'] as const,
        personalIcdFrames: 25,
        independentManaCost: 0,
        baseChance: 0.50,
        damageScalar: 110,
        element,
      }),
    }),
  });
}

const BASE_18_UNIQUE_FACET_JEWELS_V41: readonly UniqueFacetCatalogDefV41[] = Object.freeze([
  mkPrismaticFacet(0, 'phys', '裂钢', 'on_effective_hit'),
  mkPrismaticFacet(1, 'fire', '焚星', 'on_crit'),
  mkPrismaticFacet(2, 'cold', '凛冬', 'on_crit'),
  mkPrismaticFacet(3, 'light', '雷穹', 'on_crit'),
  mkPrismaticFacet(4, 'poison', '蚀骨', 'on_effective_hit'),
  mkPrismaticFacet(5, 'magic', '秘界', 'on_block'),
  {
    facetDefId: 'v41_facet_loop_mana_floor', uniqueJewelFamilyId: 'facet_loop_mana_floor',
    label: '时序刻面·法盾战术保底', reqLevel: 52, series: 'chrono_loop',
    payload: { manaShieldRatio: 0.08, manaTacticalFloorPct: 15, manaRegenPerSec: 2.2 },
  },
  {
    facetDefId: 'v41_facet_loop_ashen_burden', uniqueJewelFamilyId: 'facet_loop_ashen_burden',
    label: '时序刻面·苦修余烬减负', reqLevel: 52, series: 'chrono_loop',
    payload: { selfBurnDrainReductionPct: 20, maxResBonus: [0, 2, 0, 0, 0, 0], lifeRegenPerSec: 10 },
  },
  {
    facetDefId: 'v41_facet_loop_return_focus', uniqueJewelFamilyId: 'facet_loop_return_focus',
    label: '时序刻面·朔风回锋集中', reqLevel: 52, series: 'chrono_loop',
    payload: { globalIasPct: 8, projectileSpeedPct: 12 },
  },
  {
    facetDefId: 'v41_facet_loop_sentry_volley', uniqueJewelFamilyId: 'facet_loop_sentry_volley',
    label: '时序刻面·哨卫超载齐鸣', reqLevel: 54, series: 'chrono_loop',
    payload: { deploySpeedPct: 12, fieldAndConstructInc: 0.15 },
  },
  {
    facetDefId: 'v41_facet_loop_beast_revival', uniqueJewelFamilyId: 'facet_loop_beast_revival',
    label: '时序刻面·荒野复苏灵契', reqLevel: 52, series: 'chrono_loop',
    payload: { commandPerm: 16, flatMaxLife: 55 },
  },
  {
    facetDefId: 'v41_facet_loop_corpse_ember', uniqueJewelFamilyId: 'facet_loop_corpse_ember',
    label: '时序刻面·尸爆余烬回流', reqLevel: 52, series: 'chrono_loop',
    payload: { globalFcrPct: 10, manaRegenPerSec: 2.0 },
  },
  {
    facetDefId: 'v41_facet_loop_heat_vent', uniqueJewelFamilyId: 'facet_loop_heat_vent',
    label: '时序刻面·星轨满热散逸', reqLevel: 54, series: 'chrono_loop',
    payload: { heatDissipationPct: 15, globalFcrPct: 8 },
  },
  {
    facetDefId: 'v41_facet_loop_orb_retain', uniqueJewelFamilyId: 'facet_loop_orb_retain',
    label: '时序刻面·武道聚气凝珠', reqLevel: 54, series: 'chrono_loop',
    payload: { dodgeChance: 0.05, globalIasPct: 8 },
  },
  {
    facetDefId: 'v41_facet_loop_aura_oath', uniqueJewelFamilyId: 'facet_loop_aura_oath',
    label: '时序刻面·圣咏保留誓约', reqLevel: 54, series: 'chrono_loop',
    payload: { manaReservationEfficiency: 0.06, resistances: [0, 8, 8, 8, 8, 8] },
  },
  {
    facetDefId: 'v41_facet_loop_blood_ward', uniqueJewelFamilyId: 'facet_loop_blood_ward',
    label: '时序刻面·渴血低血坚壁', reqLevel: 54, series: 'chrono_loop',
    payload: { physDrPct: 0.05, flatMaxLife: 70 },
  },
  {
    facetDefId: 'v41_facet_loop_claw_fervor', uniqueJewelFamilyId: 'facet_loop_claw_fervor',
    label: '时序刻面·兽心裂爪狂潮', reqLevel: 54, series: 'chrono_loop',
    payload: { clawBodyScale: 0.22, clawBodyFlat: [16, 0, 0, 0, 0, 0] },
  },
  {
    facetDefId: 'v41_facet_loop_crossbow_reload', uniqueJewelFamilyId: 'facet_loop_crossbow_reload',
    label: '时序刻面·重弩棘轮速装', reqLevel: 54, series: 'chrono_loop',
    payload: { globalIasPct: 9, sourcePenetration: [4, 0, 0, 0, 0, 0] },
  },
]);

export const V46_UNIQUE_FACETS_3: readonly UniqueFacetCatalogDefV41[] = Object.freeze([
  Object.freeze({
    facetDefId: 'v46_facet_abyss_hex', uniqueJewelFamilyId: 'facet_v46_abyss_hex',
    label: '深渊咒刻宝珠', reqLevel: 54, series: 'chrono_loop',
    payload: Object.freeze({ sourcePenetration: [0, 0, 0, 0, 4, 4] as const, cursePotencyPct: 0.10 }),
  }),
  Object.freeze({
    facetDefId: 'v46_facet_seraph_hymn', uniqueJewelFamilyId: 'facet_v46_seraph_hymn',
    label: '圣咏辉刻宝珠', reqLevel: 54, series: 'chrono_loop',
    payload: Object.freeze({ globalIncByElement: [0, 0.12, 0, 0.12, 0, 0] as const, manaReservationEfficiency: 0.05 }),
  }),
  Object.freeze({
    facetDefId: 'v46_facet_umbral_rend', uniqueJewelFamilyId: 'facet_v46_umbral_rend',
    label: '影蚀裂刻宝珠', reqLevel: 54, series: 'chrono_loop',
    payload: Object.freeze({ ailmentMagnitudePct: 12, dotMitigationPct: 6 }),
  }),
]);
export const ALL_18_UNIQUE_FACET_JEWELS_V41: readonly UniqueFacetCatalogDefV41[] = Object.freeze([
  ...BASE_18_UNIQUE_FACET_JEWELS_V41,
  ...V46_UNIQUE_FACETS_3,
]);
export const ALL_21_UNIQUE_FACET_JEWELS_V46 = ALL_18_UNIQUE_FACET_JEWELS_V41;

export function instantiateUniqueFacetJewelV41(
  facetDefId: string,
  jewelUid: string,
): JewelInstanceV41 {
  const def = ALL_18_UNIQUE_FACET_JEWELS_V41.find((f) => f.facetDefId === facetDefId);
  if (!def) throw new Error(`UNKNOWN_FACET_DEF_V41: ${facetDefId}`);
  return Object.freeze({
    jewelUid,
    label: def.label,
    rarity: 'unique',
    reqLevel: def.reqLevel,
    uniqueJewelFamilyId: def.uniqueJewelFamilyId,
    payload: def.payload,
  });
}

export type RareJewelPoolKeyV41 =
  | 'inc_all'
  | 'speed_all'
  | 'single_res'
  | 'cmd_perm'
  | 'claw_scale'
  | 'req_red'
  | 'survival';

export const RARE_JEWEL_POOLS_V41: readonly RareJewelPoolKeyV41[] = Object.freeze([
  'inc_all', 'speed_all', 'single_res', 'cmd_perm', 'claw_scale', 'req_red', 'survival',
]);

export type RareJewelSurvivalTierIdV492 = 'low' | 'mid' | 'high';

export interface RareJewelSurvivalBandSpecV492 {
  readonly tierId: RareJewelSurvivalTierIdV492;
  readonly minItemLevel: number;
  readonly maxItemLevel: number;
  readonly flatMaxLifeRange: readonly [number, number];
  readonly flatArmorRange: readonly [number, number];
  readonly lifeRegenPerSecRange: readonly [number, number];
}

export const RARE_JEWEL_SURVIVAL_BANDS_V492: Readonly<
  Record<RareJewelSurvivalTierIdV492, RareJewelSurvivalBandSpecV492>
> = Object.freeze({
  low: Object.freeze({
    tierId: 'low',
    minItemLevel: 24,
    maxItemLevel: 51,
    flatMaxLifeRange: Object.freeze([20, 32] as const),
    flatArmorRange: Object.freeze([24, 36] as const),
    lifeRegenPerSecRange: Object.freeze([2.5, 4.5] as const),
  }),
  mid: Object.freeze({
    tierId: 'mid',
    minItemLevel: 52,
    maxItemLevel: 79,
    flatMaxLifeRange: Object.freeze([30, 44] as const),
    flatArmorRange: Object.freeze([35, 50] as const),
    lifeRegenPerSecRange: Object.freeze([4.0, 6.5] as const),
  }),
  high: Object.freeze({
    tierId: 'high',
    minItemLevel: 80,
    maxItemLevel: 99,
    flatMaxLifeRange: Object.freeze([40, 56] as const),
    flatArmorRange: Object.freeze([45, 65] as const),
    lifeRegenPerSecRange: Object.freeze([5.0, 8.0] as const),
  }),
});

export function resolveRareJewelSurvivalBandV492(itemLevel: number): RareJewelSurvivalBandSpecV492 {
  const ilvl = Number.isFinite(itemLevel) ? Math.floor(itemLevel) : 24;
  if (ilvl >= 80) return RARE_JEWEL_SURVIVAL_BANDS_V492.high;
  if (ilvl >= 52) return RARE_JEWEL_SURVIVAL_BANDS_V492.mid;
  return RARE_JEWEL_SURVIVAL_BANDS_V492.low;
}

function rollRareJewelSurvivalPayloadV492(
  itemLevel: number,
  pull: () => number,
): EquipmentStatPayloadV41 {
  const band = resolveRareJewelSurvivalBandV492(itemLevel);
  const subPick = Math.floor(pull() * 3);
  if (subPick === 0) {
    const [lo, hi] = band.flatMaxLifeRange;
    return { flatMaxLife: lo + Math.floor(pull() * (hi - lo + 1)) };
  }
  if (subPick === 1) {
    const [lo, hi] = band.flatArmorRange;
    return { flatArmor: lo + Math.floor(pull() * (hi - lo + 1)) };
  }
  const [lo, hi] = band.lifeRegenPerSecRange;
  return { lifeRegenPerSec: Math.round((lo + pull() * (hi - lo)) * 100) / 100 };
}

export function rollRareJewelV41(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly jewelUid: string;
  readonly itemLevel: number;
  readonly minAffixes?: 2 | 3;
}): { readonly jewel: JewelInstanceV41; readonly nextRng: RngFourStreamsStateV4 } {
  let rng = params.rngStreams;
  const pull = (): number => {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };
  const affixCount = params.minAffixes === 3 ? 3 : 2 + Math.floor(pull() * 2);
  const available = [...RARE_JEWEL_POOLS_V41];
  let payload: EquipmentStatPayloadV41 = {};

  for (let i = 0; i < affixCount && available.length > 0; i++) {
    const pickIdx = Math.floor(pull() * available.length);
    const key = available.splice(pickIdx, 1)[0];
    if (key === 'inc_all') {
      const inc = Math.round((0.12 + pull() * 0.12) * 10000) / 10000;
      payload = { ...payload, globalIncByElement: [inc, inc, inc, inc, inc, inc] };
    } else if (key === 'speed_all') {
      const spd = Math.round((6 + pull() * 4) * 100) / 100;
      payload = { ...payload, globalIasPct: spd, globalFcrPct: spd, deploySpeedPct: spd };
    } else if (key === 'single_res') {
      const elemIdx = (1 + Math.floor(pull() * 5)) as 1 | 2 | 3 | 4 | 5;
      const resVal = 10 + Math.floor(pull() * 9);
      payload = { ...payload, resistances: buildVec6Single(elemIdx, resVal) };
    } else if (key === 'cmd_perm') {
      payload = { ...payload, commandPerm: 8 + Math.floor(pull() * 9) };
    } else if (key === 'claw_scale') {
      const cs = Math.round((0.12 + pull() * 0.10) * 10000) / 10000;
      payload = { ...payload, clawBodyScale: cs };
    } else if (key === 'survival') {
      payload = { ...payload, ...rollRareJewelSurvivalPayloadV492(params.itemLevel, pull) };
    } else {
      payload = { ...payload, hostReqReductionPct: 0.15 };
    }
  }

  return {
    nextRng: rng,
    jewel: Object.freeze({
      jewelUid: params.jewelUid,
      label: '赫拉迪姆亮金宝珠',
      rarity: 'rare',
      reqLevel: Math.min(48, Math.max(24, Math.floor(params.itemLevel * 0.6))),
      payload: Object.freeze(payload),
    }),
  };
}

export function auditGemsAndJewelsCatalogV41(): {
  readonly ok: boolean;
  readonly gemCount: number;
  readonly hostCellCount: number;
  readonly uniqueFacetCount: number;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  if (ALL_24_GEMS_V41.length !== 24) errors.push(`Expected 24 gems, got ${ALL_24_GEMS_V41.length}`);
  let hostCellCount = 0;
  for (const g of ALL_24_GEMS_V41) {
    if (g.isTestFixture) errors.push(`Gem ${g.gemId} flagged as test fixture`);
    for (const ctx of SOCKET_HOST_CONTEXTS_V41) {
      const cell = g.byHost[ctx];
      if (!cell || Object.keys(cell).length === 0) errors.push(`Empty gem payload: ${g.gemId}@${ctx}`);
      hostCellCount += 1;
    }
  }
  if (hostCellCount !== 120) errors.push(`Expected 120 gem-host cells, got ${hostCellCount}`);
  if (ALL_18_UNIQUE_FACET_JEWELS_V41.length !== 21) {
    errors.push(`Expected 21 unique facets, got ${ALL_18_UNIQUE_FACET_JEWELS_V41.length}`);
  }
  const famIds = new Set(ALL_18_UNIQUE_FACET_JEWELS_V41.map((f) => f.uniqueJewelFamilyId));
  if (famIds.size !== 21) errors.push(`Duplicate uniqueJewelFamilyId (${famIds.size}/21)`);
  return {
    ok: errors.length === 0,
    gemCount: ALL_24_GEMS_V41.length,
    hostCellCount,
    uniqueFacetCount: ALL_18_UNIQUE_FACET_JEWELS_V41.length,
    errors,
  };
}
