/**
 * PerpetualDusk V4.1 · 24 Refined Runes (R01..R24) x 5 Host Contexts &
 * Product-Segmented Zero-RNG Deterministic Rune Synthesis Table (docs/v4.1/03 §1)
 */

import {
  RUNE_IDS_V41,
  SOCKET_HOST_CONTEXTS_V41,
  type EconomyWalletV41,
  type EquipmentStatPayloadV41,
  type GemIdV41,
  type RuneIdV41,
  type SocketHostContextV41,
} from '../contracts/index.js';
import type { RuneHostTableEntryV41 } from './m0FixturesV41.js';

export type RuneTierBandV41 = 'low' | 'mid' | 'high';

export interface FormalRuneDefinitionV41 extends RuneHostTableEntryV41 {
  readonly label: string;
  readonly tierBand: RuneTierBandV41;
}

export interface RuneUpgradeRecipeV41 {
  readonly outputRuneId: RuneIdV41;
  readonly inputRuneId: RuneIdV41;
  readonly inputRuneCount: 2 | 3;
  readonly requiredGemId: GemIdV41 | null;
  readonly dustCost: number;
}

function mkRune(
  runeId: RuneIdV41,
  label: string,
  tierBand: RuneTierBandV41,
  reqLevel: number,
  byHost: Readonly<Record<SocketHostContextV41, EquipmentStatPayloadV41>>,
): FormalRuneDefinitionV41 {
  return Object.freeze({
    runeId,
    label,
    tierBand,
    reqLevel,
    byHost: Object.freeze({
      W_weapon: Object.freeze(byHost.W_weapon),
      S_caster: Object.freeze(byHost.S_caster),
      B_shield: Object.freeze(byHost.B_shield),
      K_boot: Object.freeze(byHost.K_boot),
      A_armor_jewelry: Object.freeze(byHost.A_armor_jewelry),
    }),
  });
}

export const ALL_24_RUNES_V41: readonly FormalRuneDefinitionV41[] = Object.freeze([
  // === Low Runes: R01..R08 (Normal Acts 1..5, Lv 4..22) ===
  mkRune('R01', '艾尔 (R01)', 'low', 4, {
    W_weapon: { localIasPct: 7 }, S_caster: { globalFcrPct: 6 },
    B_shield: { flatArmor: 30 }, K_boot: { moveSpeedPct: 6 }, A_armor_jewelry: { flatArmor: 35 },
  }),
  mkRune('R02', '提尔 (R02)', 'low', 6, {
    W_weapon: { localFlat: [6, 0, 0, 0, 0, 0] }, S_caster: { manaRegenPerSec: 1.4 },
    B_shield: { manaRegenPerSec: 1.2 }, K_boot: { manaRegenPerSec: 1.2 }, A_armor_jewelry: { flatMaxMana: 24 },
  }),
  mkRune('R03', '奈夫 (R03)', 'low', 9, {
    W_weapon: { localFlat: [0, 10, 0, 0, 0, 0] }, S_caster: { spellAddedFlat: [0, 9, 0, 0, 0, 0] },
    B_shield: { resistances: [0, 12, 0, 0, 0, 0] }, K_boot: { localFlat: [0, 10, 0, 0, 0, 0] },
    A_armor_jewelry: { flatMaxLife: 32 },
  }),
  mkRune('R04', '伊司 (R04)', 'low', 12, {
    W_weapon: { localEd: 0.16 }, S_caster: { manaRegenPerSec: 1.8 },
    B_shield: { localBlockBonus: 0.04 }, K_boot: { localEd: 0.16 }, A_armor_jewelry: { lifeRegenPerSec: 4 },
  }),
  mkRune('R05', '海尔 (R05)', 'low', 14, {
    W_weapon: { hostReqReductionPct: 0.15 }, S_caster: { hostReqReductionPct: 0.15 },
    B_shield: { hostReqReductionPct: 0.15 }, K_boot: { hostReqReductionPct: 0.15 },
    A_armor_jewelry: { hostReqReductionPct: 0.15 },
  }),
  mkRune('R06', '塔尔 (R06)', 'low', 17, {
    W_weapon: { localFlat: [0, 0, 0, 0, 16, 0] }, S_caster: { poisonFasterTickPct: 10 },
    B_shield: { resistances: [0, 0, 0, 0, 18, 0] }, K_boot: { localIasPct: 8 },
    A_armor_jewelry: { resistances: [0, 0, 0, 0, 16, 0] },
  }),
  mkRune('R07', '拉尔 (R07)', 'low', 19, {
    W_weapon: { localFlat: [0, 16, 0, 0, 0, 0] }, S_caster: { heatGenEfficiencyPct: 8 },
    B_shield: { resistances: [0, 18, 0, 0, 0, 0] }, K_boot: { moveSpeedPct: 8 },
    A_armor_jewelry: { resistances: [0, 16, 0, 0, 0, 0] },
  }),
  mkRune('R08', '奥特 (R08)', 'low', 22, {
    W_weapon: { localFlat: [0, 0, 0, 18, 0, 0] }, S_caster: { globalFcrPct: 8 },
    B_shield: { resistances: [0, 0, 0, 18, 0, 0] }, K_boot: { dodgeRecoveryPct: 8 },
    A_armor_jewelry: { resistances: [0, 0, 0, 16, 0, 0] },
  }),

  // === Mid Runes: R09..R16 (Nightmare, Lv 27..50) ===
  mkRune('R09', '索尔 (R09)', 'mid', 27, {
    W_weapon: { localFlat: [12, 0, 0, 0, 0, 0] }, S_caster: { spellAddedFlat: [0, 0, 12, 0, 0, 0] },
    B_shield: { localFlat: [12, 0, 0, 0, 0, 0] }, K_boot: { localFlat: [12, 0, 0, 0, 0, 0] },
    A_armor_jewelry: { resistances: [0, 0, 18, 0, 0, 0] },
  }),
  mkRune('R10', '夏 (R10)', 'mid', 30, {
    W_weapon: { localIasPct: 13 }, S_caster: { globalFcrPct: 10 },
    B_shield: { localBlockBonus: 0.06, localIasPct: 10 }, K_boot: { localIasPct: 13 },
    A_armor_jewelry: { deploySpeedPct: 10 },
  }),
  mkRune('R11', '多尔 (R11)', 'mid', 33, {
    W_weapon: { localEd: 0.24 }, S_caster: { heatDissipationPct: 12, spellAddedFlat: [18, 0, 0, 0, 0, 0] },
    B_shield: { localEd: 0.26 }, K_boot: { localEd: 0.26 }, A_armor_jewelry: { lifeRegenPerSec: 8 },
  }),
  mkRune('R12', '卢姆 (R12)', 'mid', 36, {
    W_weapon: { stage2Conversions: [{ sourceId: 'rune_r12_w', from: 'phys', to: 'fire', ratio: 0.20 }] },
    S_caster: { permStats: { ene: 12 }, manaRegenPerSec: 2.2 },
    B_shield: { commandPerm: 14 }, K_boot: { dodgeChance: 0.04 },
    A_armor_jewelry: { permStats: { ene: 12 }, flatMaxMana: 40 },
  }),
  mkRune('R13', '科 (R13)', 'mid', 40, {
    W_weapon: { stage2Conversions: [{ sourceId: 'rune_r13_w', from: 'phys', to: 'cold', ratio: 0.20 }] },
    S_caster: { projectileSpeedPct: 12 },
    B_shield: { permStats: { dex: 12 } }, K_boot: { permStats: { dex: 12 }, moveSpeedPct: 8 },
    A_armor_jewelry: { permStats: { dex: 12 } },
  }),
  mkRune('R14', '法尔 (R14)', 'mid', 43, {
    W_weapon: { stage2Conversions: [{ sourceId: 'rune_r14_w', from: 'phys', to: 'light', ratio: 0.20 }] },
    S_caster: { fieldAndConstructInc: 0.14 },
    B_shield: { permStats: { str: 12 } }, K_boot: { permStats: { str: 12 } },
    A_armor_jewelry: { permStats: { str: 12 }, commandPerm: 12 },
  }),
  mkRune('R15', '莱姆 (R15)', 'mid', 47, {
    W_weapon: { localEd: 0.30 }, S_caster: { manaShieldRatio: 0.06 },
    B_shield: { resistances: [0, 10, 10, 10, 10, 10] }, K_boot: { moveSpeedPct: 10, magicFindPct: 15 },
    A_armor_jewelry: { magicFindPct: 22, flatMaxLife: 45 },
  }),
  mkRune('R16', '普尔 (R16)', 'mid', 50, {
    W_weapon: { localEd: 0.34 }, S_caster: { manaReservationEfficiency: 0.05, stage2Conversions: (['fire', 'cold', 'light', 'poison', 'magic'] as const).map((from) => ({ sourceId: `rune_r16_s_${from}`, from, to: 'phys', ratio: 0.20 })) },
    B_shield: { flatArmor: 85, localEd: 0.30 }, K_boot: { flatArmor: 65, localEd: 0.30 },
    A_armor_jewelry: { flatArmor: 95, commandPerm: 16 },
  }),

  // === High Runes: R17..R24 (Hell & Torment, Lv 55..74) ===
  mkRune('R17', '乌姆 (R17)', 'high', 55, {
    W_weapon: { localCritChance: 0.02 }, S_caster: { resistances: [0, 12, 12, 12, 12, 12] },
    B_shield: { resistances: [0, 16, 16, 16, 16, 16] }, K_boot: { resistances: [0, 12, 12, 12, 12, 12] },
    A_armor_jewelry: { resistances: [0, 12, 12, 12, 12, 12] },
  }),
  mkRune('R18', '马尔 (R18)', 'high', 58, {
    W_weapon: { sourcePenetration: [5, 0, 0, 0, 0, 0] }, S_caster: { sourcePenetration: [0, 0, 0, 0, 0, 5] },
    B_shield: { maxResBonus: [0, 0, 0, 0, 0, 3] }, K_boot: { physDrPct: 0.04 },
    A_armor_jewelry: { physDrPct: 0.04, resistances: [0, 0, 0, 0, 0, 14] },
  }),
  mkRune('R19', '伊司特 (R19)', 'high', 61, {
    W_weapon: { localIasPct: 16, magicFindPct: 15 }, S_caster: { globalFcrPct: 12, magicFindPct: 15 },
    B_shield: { maxResBonus: [0, 0, 0, 0, 3, 0] }, K_boot: { dodgeChance: 0.05, magicFindPct: 15 },
    A_armor_jewelry: { magicFindPct: 25, manaRegenPerSec: 2.5 },
  }),
  mkRune('R20', '古尔 (R20)', 'high', 64, {
    W_weapon: { sourcePenetration: [0, 0, 0, 0, 5, 0], localCritChance: 0.02 },
    S_caster: { sourcePenetration: [0, 0, 0, 0, 5, 0] },
    B_shield: { maxResBonus: [0, 0, 0, 0, 3, 0], localBlockBonus: 0.05 },
    K_boot: { localIasPct: 15 }, A_armor_jewelry: { maxResBonus: [0, 0, 0, 0, 3, 0] },
  }),
  mkRune('R21', '伐克斯 (R21)', 'high', 67, {
    W_weapon: { sourcePenetration: [0, 5, 0, 0, 0, 0] }, S_caster: { sourcePenetration: [0, 5, 0, 0, 0, 0] },
    B_shield: { maxResBonus: [0, 3, 0, 0, 0, 0] }, K_boot: { maxResBonus: [0, 3, 0, 0, 0, 0] },
    A_armor_jewelry: { maxResBonus: [0, 3, 0, 0, 0, 0], manaRegenPerSec: 3.0 },
  }),
  mkRune('R22', '欧姆 (R22)', 'high', 70, {
    W_weapon: { localEd: 0.45 }, S_caster: { sourcePenetration: [0, 0, 5, 0, 0, 0] },
    B_shield: { maxResBonus: [0, 0, 3, 0, 0, 0], localEd: 0.40 }, K_boot: { localEd: 0.42 },
    A_armor_jewelry: { maxResBonus: [0, 0, 3, 0, 0, 0], clawBodyScale: 0.20 },
  }),
  mkRune('R23', '罗 (R23)', 'high', 72, {
    W_weapon: { localCritChance: 0.03, sourcePenetration: [0, 0, 0, 5, 0, 0] },
    S_caster: { sourcePenetration: [0, 0, 0, 5, 0, 0], globalFcrPct: 12 },
    B_shield: { maxResBonus: [0, 0, 0, 3, 0, 0] }, K_boot: { maxResBonus: [0, 0, 0, 3, 0, 0], moveSpeedPct: 12 },
    A_armor_jewelry: { maxResBonus: [0, 0, 0, 3, 0, 0], flatMaxLife: 75 },
  }),
  mkRune('R24', '贝/乔·终焉 (R24)', 'high', 74, {
    W_weapon: { localEd: 0.42, localIasPct: 18 },
    S_caster: { allPrimarySkills: 1, globalFcrPct: 12 },
    B_shield: { physDrPct: 0.06, localBlockBonus: 0.06 },
    K_boot: { physDrPct: 0.06, localEd: 0.40 },
    A_armor_jewelry: { physDrPct: 0.06, allPrimarySkills: 1 },
  }),
]);

const FORMAL_RUNE_MAP_V41 = new Map<RuneIdV41, FormalRuneDefinitionV41>(
  ALL_24_RUNES_V41.map((r) => [r.runeId, r]),
);

export function getFormalRuneByIdV41(runeId: RuneIdV41): FormalRuneDefinitionV41 | undefined {
  return FORMAL_RUNE_MAP_V41.get(runeId);
}

const RECIPE_GEM_CYCLE = ['ruby', 'sapphire', 'topaz', 'emerald', 'amethyst', 'bonestone'] as const;

function buildSegmentedRuneRecipes(): readonly RuneUpgradeRecipeV41[] {
  const out: RuneUpgradeRecipeV41[] = [];
  for (let num = 2; num <= 24; num++) {
    const outputRuneId = `R${String(num).padStart(2, '0')}` as RuneIdV41;
    const inputRuneId = `R${String(num - 1).padStart(2, '0')}` as RuneIdV41;
    if (num <= 8) {
      out.push(Object.freeze({ outputRuneId, inputRuneId, inputRuneCount: 3, requiredGemId: null, dustCost: 0 }));
    } else if (num <= 16) {
      const color = RECIPE_GEM_CYCLE[(num - 9) % RECIPE_GEM_CYCLE.length];
      out.push(Object.freeze({ outputRuneId, inputRuneId, inputRuneCount: 3, requiredGemId: `gem_${color}_g3`, dustCost: 0 }));
    } else {
      const color = RECIPE_GEM_CYCLE[(num - 17) % RECIPE_GEM_CYCLE.length];
      const dustCost = 10 + (num - 17) * 4;
      out.push(Object.freeze({ outputRuneId, inputRuneId, inputRuneCount: 2, requiredGemId: `gem_${color}_g4`, dustCost }));
    }
  }
  return Object.freeze(out);
}

export const V41_RUNE_UPGRADE_RECIPES: readonly RuneUpgradeRecipeV41[] = buildSegmentedRuneRecipes();

export function getRuneUpgradeRecipeByOutputV41(outputRuneId: RuneIdV41): RuneUpgradeRecipeV41 | undefined {
  return V41_RUNE_UPGRADE_RECIPES.find((r) => r.outputRuneId === outputRuneId);
}

export function upgradeRuneDeterministicV41(
  wallet: EconomyWalletV41,
  outputRuneId: RuneIdV41,
): { readonly ok: boolean; readonly errorCode?: string; readonly nextWallet: EconomyWalletV41 } {
  if (!RUNE_IDS_V41.includes(outputRuneId)) return { ok: false, errorCode: 'UNKNOWN_RUNE_ID', nextWallet: wallet };
  if (outputRuneId === 'R01') return { ok: false, errorCode: 'RUNE_DOWNGRADE_FORBIDDEN', nextWallet: wallet };
  const recipe = getRuneUpgradeRecipeByOutputV41(outputRuneId);
  if (!recipe) return { ok: false, errorCode: 'RUNE_ALREADY_MAX_GRADE', nextWallet: wallet };

  const haveRunes = wallet.runes[recipe.inputRuneId] ?? 0;
  if (!Number.isSafeInteger(haveRunes) || haveRunes < recipe.inputRuneCount) {
    return { ok: false, errorCode: 'INSUFFICIENT_RUNES', nextWallet: wallet };
  }
  if (recipe.requiredGemId) {
    const haveGems = wallet.gems[recipe.requiredGemId] ?? 0;
    if (!Number.isSafeInteger(haveGems) || haveGems < 1) {
      return { ok: false, errorCode: 'INSUFFICIENT_GEMS', nextWallet: wallet };
    }
  }
  if (wallet.arcaneDust < recipe.dustCost) {
    return { ok: false, errorCode: 'INSUFFICIENT_WALLET', nextWallet: wallet };
  }

  const nextRunes: Record<string, number> = {
    ...wallet.runes,
    [recipe.inputRuneId]: haveRunes - recipe.inputRuneCount,
    [outputRuneId]: (wallet.runes[outputRuneId] ?? 0) + 1,
  };
  const nextGems: Record<string, number> = { ...wallet.gems };
  if (recipe.requiredGemId) {
    nextGems[recipe.requiredGemId] = (nextGems[recipe.requiredGemId] ?? 1) - 1;
  }

  return {
    ok: true,
    nextWallet: {
      ...wallet,
      arcaneDust: wallet.arcaneDust - recipe.dustCost,
      runes: nextRunes,
      gems: nextGems,
    },
  };
}
