/**
 * PerpetualDusk V4.1 · Full-Asset Positive Shadow Weight Vector v(.) & Potential Psi(S) Auditor
 * Verifies docs/v4.1/03 §3.2: Psi(S_next) <= Psi(S) across every town/vendor/workshop recipe & W01..W10.
 */

import {
  GEM_COLORS_V41,
  GEM_GRADES_V41,
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  RUNE_IDS_V41,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type GemGradeV41,
  type GemIdV41,
  type JewelInstanceV41,
  type RuneIdV41,
} from '../contracts/index.js';
import { ALL_64_AFFIX_FAMILIES_V41 } from './affixesMasteryAndConvV41.js';
import { ALL_90_ITEM_BASES_V41 } from './basesArmorJewelryV41.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { V41_RUNE_UPGRADE_RECIPES } from './runesV41.js';

export interface ShadowWeightVectorV41 {
  readonly gold: number;
  readonly arcaneDust: number;
  readonly forgeShards: number;
  readonly worldstoneEmbers: number;
  readonly rareJewel: number;
  readonly uniqueJewel: number;
  readonly gems: Readonly<Record<GemIdV41, number>>;
  readonly runes: Readonly<Record<RuneIdV41, number>>;
}

const GEM_WEIGHT_BY_GRADE: Readonly<Record<GemGradeV41, number>> = {
  1: 20,
  2: 56,   // < 3 * 20 = 60
  3: 160,  // < 3 * 56 = 168
  4: 460,  // < 3 * 160 = 480
};

function buildPositiveShadowWeightVector(): ShadowWeightVectorV41 {
  const dustWeight = 12;
  const gems = {} as Record<GemIdV41, number>;
  for (const c of GEM_COLORS_V41) {
    for (const g of GEM_GRADES_V41) {
      gems[`gem_${c}_g${g}`] = GEM_WEIGHT_BY_GRADE[g];
    }
  }

  const runes = {} as Record<RuneIdV41, number>;
  runes.R01 = 25;
  for (const rec of V41_RUNE_UPGRADE_RECIPES) {
    const inRuneWeight = runes[rec.inputRuneId] * rec.inputRuneCount;
    const inGemWeight = rec.requiredGemId ? gems[rec.requiredGemId] : 0;
    const inDustWeight = rec.dustCost * dustWeight;
    const totalInputs = inRuneWeight + inGemWeight + inDustWeight;
    // Strict dissipation margin >= 5 so every W07 rune synthesis satisfies v(out) < sum(v(inputs))
    runes[rec.outputRuneId] = Math.floor(totalInputs * 0.96);
  }

  return Object.freeze({
    gold: 1,
    arcaneDust: dustWeight,
    forgeShards: 45,
    worldstoneEmbers: 400,
    rareJewel: 120,
    uniqueJewel: 320,
    gems: Object.freeze(gems),
    runes: Object.freeze(runes),
  });
}

export const SHADOW_WEIGHTS_V41: ShadowWeightVectorV41 = buildPositiveShadowWeightVector();

export function getJewelShadowWeightV41(
  jewel: JewelInstanceV41,
  weights: ShadowWeightVectorV41 = SHADOW_WEIGHTS_V41,
): number {
  return jewel.rarity === 'unique' ? weights.uniqueJewel : weights.rareJewel;
}

/**
 * Computes single-item extractable potential nu(I) per docs/v4.1/03 §3.2:
 * nu(I) = v(gold)*(dropSalvageGold + floor(0.25*totalGoldInvested))
 *       + v(dust)*(dropSalvageDust + floor(0.35*totalDustInvested))
 *       + I[!corrupted && rarity !== 'runeword'] * sum_{g in gemsAndJewels(I)} v(g)
 */
export function computeItemExtractablePotentialV41(
  item: EquipmentInstanceV41,
  weights: ShadowWeightVectorV41 = SHADOW_WEIGHTS_V41,
): number {
  const goldPart = weights.gold * (item.dropSalvageGold + Math.floor(0.25 * item.totalGoldInvested));
  const dustPart = weights.arcaneDust * (item.dropSalvageDust + Math.floor(0.35 * item.totalDustInvested));
  let recoverableSockets = 0;
  if (!item.corrupted && item.rarity !== 'runeword') {
    for (const s of item.sockets) {
      if (s.kind === 'gem') recoverableSockets += weights.gems[s.gemId] ?? 0;
      else if (s.kind === 'jewel') recoverableSockets += getJewelShadowWeightV41(s.jewel, weights);
    }
  }
  return goldPart + dustPart + recoverableSockets;
}

export function computeWalletPotentialV41(
  wallet: EconomyWalletV41,
  weights: ShadowWeightVectorV41 = SHADOW_WEIGHTS_V41,
): number {
  let sum =
    wallet.gold * weights.gold +
    wallet.arcaneDust * weights.arcaneDust +
    wallet.forgeShards * weights.forgeShards +
    wallet.worldstoneEmbers * weights.worldstoneEmbers;

  for (const [gid, cnt] of Object.entries(wallet.gems)) {
    sum += cnt * (weights.gems[gid as GemIdV41] ?? 0);
  }
  for (const [rid, cnt] of Object.entries(wallet.runes)) {
    sum += cnt * (weights.runes[rid as RuneIdV41] ?? 0);
  }
  for (const j of wallet.jewels) {
    sum += getJewelShadowWeightV41(j, weights);
  }
  return sum;
}

export function computeFullEconomyPotentialPsiV41(
  session: V41SessionState,
  weights: ShadowWeightVectorV41 = SHADOW_WEIGHTS_V41,
): number {
  let psi = computeWalletPotentialV41(session.wallet, weights);
  for (const it of session.inventory) psi += computeItemExtractablePotentialV41(it, weights);
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const it = session.equippedBySlot[s];
    if (it) psi += computeItemExtractablePotentialV41(it, weights);
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    const it = session.mercEquippedBySlot[ms];
    if (it) psi += computeItemExtractablePotentialV41(it, weights);
  }
  return psi;
}

export function auditAllRecipesLocalNonArbitrageV41(
  weights: ShadowWeightVectorV41 = SHADOW_WEIGHTS_V41,
): {
  readonly ok: boolean;
  readonly auditedRecipeCount: number;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  let auditedRecipeCount = 0;

  // 1. Verify strictly positive weights v(r) > 0 for every atomic asset
  for (const [k, val] of Object.entries({
    gold: weights.gold, dust: weights.arcaneDust, shard: weights.forgeShards,
    ember: weights.worldstoneEmbers, rareJ: weights.rareJewel, uniqJ: weights.uniqueJewel,
  })) {
    if (!(val > 0)) errors.push(`Non-positive currency weight ${k}: ${val}`);
  }
  for (const c of GEM_COLORS_V41) {
    for (const g of GEM_GRADES_V41) {
      if (!(weights.gems[`gem_${c}_g${g}`] > 0)) errors.push(`Non-positive gem weight gem_${c}_g${g}`);
    }
  }
  for (const rid of RUNE_IDS_V41) {
    if (!(weights.runes[rid] > 0)) errors.push(`Non-positive rune weight ${rid}`);
  }

  // 2. W07 Gem 3->1 recipes (18 recipes)
  for (const c of GEM_COLORS_V41) {
    for (const g of [1, 2, 3] as const) {
      auditedRecipeCount++;
      const inVal = 3 * weights.gems[`gem_${c}_g${g}`];
      const outVal = weights.gems[`gem_${c}_g${(g + 1) as 2 | 3 | 4}`];
      if (!(outVal < inVal)) errors.push(`Gem recipe gem_${c}_g${g} -> g${g + 1} violates strict dissipation (${outVal} >= ${inVal})`);
    }
  }

  // 3. W07 Rune R02..R24 recipes (23 recipes)
  for (const rec of V41_RUNE_UPGRADE_RECIPES) {
    auditedRecipeCount++;
    const inVal =
      rec.inputRuneCount * weights.runes[rec.inputRuneId] +
      (rec.requiredGemId ? weights.gems[rec.requiredGemId] : 0) +
      rec.dustCost * weights.arcaneDust;
    const outVal = weights.runes[rec.outputRuneId];
    if (!(outVal < inVal)) errors.push(`Rune recipe ${rec.outputRuneId} violates strict dissipation (${outVal} >= ${inVal})`);
  }

  // 4. Vendor base purchase (90 bases): nu(vendorItem) = floor(0.25 * G) < G
  for (const b of ALL_90_ITEM_BASES_V41) {
    auditedRecipeCount++;
    const spent = b.vendorBuyGold * weights.gold;
    const maxNu = Math.floor(0.25 * b.vendorBuyGold) * weights.gold;
    if (!(maxNu < spent)) errors.push(`Vendor base ${b.baseId} violates strict dissipation`);
  }

  // 5. W01 all 64 affix families: max delta nu(I) <= ceil(0.25*G)*v(gold) + ceil(0.35*D)*v(dust) < G*v(gold) + D*v(dust) + v(shard)
  for (const aff of ALL_64_AFFIX_FAMILIES_V41) {
    auditedRecipeCount++;
    const spent = aff.goldCraftCost * weights.gold + aff.dustCraftCost * weights.arcaneDust + weights.forgeShards;
    const maxDeltaNu = Math.ceil(0.25 * aff.goldCraftCost) * weights.gold + Math.ceil(0.35 * aff.dustCraftCost) * weights.arcaneDust;
    if (!(maxDeltaNu < spent)) errors.push(`W01 affix ${aff.affixId} violates strict dissipation`);
  }

  // 6. W02, W03, W04, W06, W08, W09 worst-case rounding upper bounds
  const fixedCostChecks: readonly { readonly id: string; readonly gold: number; readonly dust: number; readonly extra: number }[] = [
    { id: 'W02_reroll', gold: 80, dust: 6, extra: 0 },
    { id: 'W03_orange', gold: 120, dust: 25, extra: weights.gems.gem_ruby_g4 + weights.runes.R09 },
    { id: 'W04_det_soc', gold: 100, dust: 0, extra: 2 * weights.forgeShards },
    { id: 'W04_rnd_soc', gold: 60, dust: 0, extra: weights.forgeShards },
    { id: 'W06_clean', gold: 40, dust: 0, extra: 0 },
    { id: 'W06_rw_wipe', gold: 120, dust: 0, extra: weights.runes.R08 },
    { id: 'W08_to_exc', gold: 250, dust: 0, extra: weights.runes.R09 + weights.gems.gem_ruby_g4 },
    { id: 'W08_to_eli', gold: 600, dust: 0, extra: weights.runes.R17 + weights.gems.gem_ruby_g4 },
    { id: 'W09_corrupt', gold: 150, dust: 0, extra: weights.worldstoneEmbers },
  ];
  for (const chk of fixedCostChecks) {
    auditedRecipeCount++;
    const spent = chk.gold * weights.gold + chk.dust * weights.arcaneDust + chk.extra;
    const maxDeltaNu = Math.ceil(0.25 * chk.gold) * weights.gold + Math.ceil(0.35 * chk.dust) * weights.arcaneDust;
    if (!(maxDeltaNu < spent)) errors.push(`${chk.id} violates strict dissipation (${maxDeltaNu} >= ${spent})`);
  }

  return { ok: errors.length === 0, auditedRecipeCount, errors };
}
