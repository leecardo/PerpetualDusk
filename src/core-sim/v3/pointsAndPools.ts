/**
 * V3 Point Pools, Hard vs. Soft Skill Ranks & Secondary 35-Point Transmutation (`src/core-sim/v3/pointsAndPools.ts`)
 * Implements Q5, Q10, Q11, Q40, Q41, Q113 across ROUTES.md, PAIRS.md, and COMBAT.md:
 *  - Finite Lv 1..99 point budget: floor(100 * (L - 1) / 98), 65% ceil primary / remainder secondary, +5 attr/lvl
 *  - Base vitals: Life = 80 + 8*L + 4*Vit, Mana = 40 + 3*L + 2*Ene, Spell Base S = 20 + 4*L (initial Str/Dex/Vit/Ene = 10)
 *  - P innate 1 free rank; Q/T/U unlock 1 free rank at total primary hard points 2/4/6 (free ranks & soft ranks NEVER count as hard points and NEVER unlock slots!)
 *  - Hard caps P<=20, Q<=20, T<=15, U<=10; effective slvl = min(30, 1 + hard + applicableSoft); G = 1 + 0.055 * (effSlvl - 1)
 *  - Mutex L/R node requires priTotalHard >= 10; Awakening requires priTotalHard >= 30 (T CD -10F); every 5 hard P gives Q +4% inc & vice versa
 *  - Soft points never unlock nodes, never steal quantity breakpoints, and never alter secondary conversion `alpha(h)`
 *  - Secondary 35-pt pool: r<=15, t<=10, k<=10, h=r+t+k; alpha(h) = h<6 ? 0 : 0.25 + 0.05 * min(18, h-6)/18; non-recursive transmutation
 */

import {
  ElementV3,
  MasteryIdV3,
  MutexNodeChoiceV3,
  RouteBranchV3,
  SkillSlotKeyV3,
} from './types';

export const MAX_HERO_LEVEL_V3 = 99 as const;
export const BASE_INITIAL_ATTR_V3 = 10 as const;

export const PRIMARY_SLOT_HARD_CAPS_V3: Readonly<Record<SkillSlotKeyV3, number>> = {
  P: 20,
  Q: 20,
  T: 15,
  U: 10,
};

export const PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3: Readonly<Record<SkillSlotKeyV3, number>> = {
  P: 0,
  Q: 2,
  T: 4,
  U: 6,
};

export interface LevelPointBudgetV3 {
  level: number;
  totalSkillPoints: number;
  primaryPoolMax: number;
  secondaryPoolMax: number;
  attributePointsMax: number;
}

export function calcLevelPointBudgetV3(level: number): LevelPointBudgetV3 {
  if (!Number.isInteger(level) || level < 1 || level > MAX_HERO_LEVEL_V3) {
    throw new Error(`[V3 Points] Hero level must be integer in 1..${MAX_HERO_LEVEL_V3}, got ${String(level)}`);
  }
  const totalSkillPoints = Math.floor((100 * (level - 1)) / 98);
  const primaryPoolMax = Math.ceil(totalSkillPoints * 0.65);
  const secondaryPoolMax = totalSkillPoints - primaryPoolMax;
  const attributePointsMax = (level - 1) * 5;
  return {
    level,
    totalSkillPoints,
    primaryPoolMax,
    secondaryPoolMax,
    attributePointsMax,
  };
}

export interface BaseVitalsAndSpellScaleV3 {
  totalStr: number;
  totalDex: number;
  totalVit: number;
  totalEne: number;
  baseLife: number;
  baseMana: number;
  spellScaleS: number;
  meleeOrSlamAttrIncRatio: number;
  rangedOrMartialAttrIncRatio: number;
  spellAttrIncRatio: number;
}

export function calcBaseVitalsAndSpellScaleV3(
  level: number,
  allocatedAttrs: { str: number; dex: number; vit: number; ene: number },
  flatGearAttrs: { str?: number; dex?: number; vit?: number; ene?: number } = {},
  includeInitialBase10 = true
): BaseVitalsAndSpellScaleV3 {
  const budget = calcLevelPointBudgetV3(level);
  const aStr = allocatedAttrs.str || 0;
  const aDex = allocatedAttrs.dex || 0;
  const aVit = allocatedAttrs.vit || 0;
  const aEne = allocatedAttrs.ene || 0;
  if (
    !Number.isInteger(aStr) || aStr < 0 ||
    !Number.isInteger(aDex) || aDex < 0 ||
    !Number.isInteger(aVit) || aVit < 0 ||
    !Number.isInteger(aEne) || aEne < 0
  ) {
    throw new Error('[V3 Points] Allocated attributes must be non-negative integers');
  }
  const spent = aStr + aDex + aVit + aEne;
  if (spent > budget.attributePointsMax) {
    throw new Error(
      `[V3 Points] Attribute points spent (${spent}) exceed level ${level} cap (${budget.attributePointsMax})`
    );
  }
  const baseInit = includeInitialBase10 ? BASE_INITIAL_ATTR_V3 : 0;
  const totalStr = Math.max(0, baseInit + aStr + (flatGearAttrs.str || 0));
  const totalDex = Math.max(0, baseInit + aDex + (flatGearAttrs.dex || 0));
  const totalVit = Math.max(0, baseInit + aVit + (flatGearAttrs.vit || 0));
  const totalEne = Math.max(0, baseInit + aEne + (flatGearAttrs.ene || 0));

  return {
    totalStr,
    totalDex,
    totalVit,
    totalEne,
    baseLife: 80 + 8 * level + 4 * totalVit,
    baseMana: 40 + 3 * level + 2 * totalEne,
    spellScaleS: 20 + 4 * level,
    meleeOrSlamAttrIncRatio: totalStr * 0.004,
    rangedOrMartialAttrIncRatio: totalDex * 0.004,
    spellAttrIncRatio: totalEne * 0.004,
  };
}

export function calcSkillGrowthFactorGV3(effectiveSlvl: number): number {
  if (!Number.isFinite(effectiveSlvl) || effectiveSlvl < 1) return 1;
  const clamped = Math.min(30, Math.max(1, Math.floor(effectiveSlvl)));
  return 1 + 0.055 * (clamped - 1);
}

export interface PrimarySlotResolvedV3 {
  slot: SkillSlotKeyV3;
  unlocked: boolean;
  freeRank: 0 | 1;
  hardPoints: number;
  softPointsApplied: number;
  softPointsOverflow: number;
  effectiveSlvl: number;
  growthG: number;
}

export interface ResolvedPrimarySkillTreeV3 {
  totalHardPoints: number;
  primaryPoolMax: number;
  remainingPrimaryPoints: number;
  slots: Record<SkillSlotKeyV3, PrimarySlotResolvedV3>;
  mutexNodeUnlocked: boolean;
  activeMutexNode: MutexNodeChoiceV3;
  awakening30Unlocked: boolean;
  tacticAwakeningCdDeltaFrames: number;
  tacticLevelCdDeltaFrames: number;
  sustainLevelDurationBonusFrames: number;
  pFromQHardIncRatio: number;
  qFromPHardIncRatio: number;
}

export function resolvePrimarySkillTreeV3(
  level: number,
  hardRanks: Record<SkillSlotKeyV3, number>,
  softBonuses: Partial<Record<SkillSlotKeyV3 | 'all', number>> = {},
  requestedMutexNode: MutexNodeChoiceV3 = 'none'
): ResolvedPrimarySkillTreeV3 {
  const budget = calcLevelPointBudgetV3(level);
  const slotsOrder: SkillSlotKeyV3[] = ['P', 'Q', 'T', 'U'];
  let totalHard = 0;

  for (const sk of slotsOrder) {
    const h = hardRanks[sk] ?? 0;
    if (!Number.isInteger(h) || h < 0 || h > PRIMARY_SLOT_HARD_CAPS_V3[sk]) {
      throw new Error(
        `[V3 PrimaryPool] Illegal hard points on slot ${sk}: ${String(h)} (cap ${PRIMARY_SLOT_HARD_CAPS_V3[sk]})`
      );
    }
    totalHard += h;
  }

  if (totalHard > budget.primaryPoolMax) {
    throw new Error(
      `[V3 PrimaryPool] Total primary hard points (${totalHard}) exceed level ${level} primary budget (${budget.primaryPoolMax})`
    );
  }

  // Sequential unlock reachability validation:
  // To invest hard points in Q (threshold 2), total hard points in already-unlocked slots + earlier investments must reach threshold!
  // Specifically: P unlocks at 0; Q unlocks when hard(P) >= 2;
  // T unlocks when hard(P) + hard(Q) >= 4; U unlocks when hard(P) + hard(Q) + hard(T) >= 6!
  let cumulativeUnlockedHard = 0;
  for (const sk of slotsOrder) {
    const req = PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3[sk];
    const h = hardRanks[sk] ?? 0;
    if (h > 0 && cumulativeUnlockedHard < req) {
      throw new Error(
        `[V3 PrimaryPool] Cannot invest ${h} hard point(s) in locked slot ${sk}: requires >=${req} prior primary hard points (have ${cumulativeUnlockedHard})`
      );
    }
    cumulativeUnlockedHard += h;
  }

  const mutexNodeUnlocked = totalHard >= 10;
  if (requestedMutexNode !== 'none' && !mutexNodeUnlocked) {
    throw new Error(
      `[V3 PrimaryPool] Cannot activate mutex node "${requestedMutexNode}" with only ${totalHard} primary hard points (requires >=10 hard points; soft points cannot unlock nodes)`
    );
  }

  const allSoft = Math.max(0, Math.floor(softBonuses.all || 0));
  const resolvedSlots = {} as Record<SkillSlotKeyV3, PrimarySlotResolvedV3>;

  for (const sk of slotsOrder) {
    const req = PRIMARY_SLOT_UNLOCK_HARD_THRESHOLD_V3[sk];
    const unlocked = totalHard >= req;
    const h = hardRanks[sk] ?? 0;
    const rawSoft = Math.max(0, Math.floor(softBonuses[sk] || 0)) + allSoft;
    if (!unlocked) {
      // Soft points NEVER unlock an unopened slot!
      resolvedSlots[sk] = {
        slot: sk,
        unlocked: false,
        freeRank: 0,
        hardPoints: 0,
        softPointsApplied: 0,
        softPointsOverflow: rawSoft,
        effectiveSlvl: 0,
        growthG: 0,
      };
    } else {
      const unclamped = 1 + h + rawSoft;
      const effectiveSlvl = Math.min(30, unclamped);
      const overflow = Math.max(0, unclamped - 30);
      resolvedSlots[sk] = {
        slot: sk,
        unlocked: true,
        freeRank: 1,
        hardPoints: h,
        softPointsApplied: rawSoft - overflow,
        softPointsOverflow: overflow,
        effectiveSlvl,
        growthG: calcSkillGrowthFactorGV3(effectiveSlvl),
      };
    }
  }

  const awakening30Unlocked = totalHard >= 30;
  const tacticEff = resolvedSlots.T.effectiveSlvl;
  const sustainEff = resolvedSlots.U.effectiveSlvl;

  return {
    totalHardPoints: totalHard,
    primaryPoolMax: budget.primaryPoolMax,
    remainingPrimaryPoints: budget.primaryPoolMax - totalHard,
    slots: resolvedSlots,
    mutexNodeUnlocked,
    activeMutexNode: mutexNodeUnlocked ? requestedMutexNode : 'none',
    awakening30Unlocked,
    tacticAwakeningCdDeltaFrames: awakening30Unlocked ? -10 : 0,
    tacticLevelCdDeltaFrames: tacticEff > 1 ? -(tacticEff - 1) : 0,
    sustainLevelDurationBonusFrames: sustainEff > 1 ? (sustainEff - 1) * 5 : 0,
    pFromQHardIncRatio: Math.floor((hardRanks.Q || 0) / 5) * 0.04,
    qFromPHardIncRatio: Math.floor((hardRanks.P || 0) / 5) * 0.04,
  };
}

/**
 * Secondary hard-point conversion curve per COMBAT.md §4 & BUILD_V3_COMBAT.md §3:
 * a = h < 6 ? 0 : 0.25 + 0.05 * min(18, h - 6) / 18
 */
export function calcSecondaryConversionAlphaV3(secTotalHardPoints: number): number {
  if (!Number.isFinite(secTotalHardPoints) || secTotalHardPoints < 6) return 0;
  const h = Math.floor(secTotalHardPoints);
  if (h < 6) return 0;
  return 0.25 + (0.05 * Math.min(18, h - 6)) / 18;
}

export interface SecondaryTransmutationSpecV3 {
  mastery: MasteryIdV3;
  branch: RouteBranchV3;
  element: ElementV3;
  inputStatKey:
    | 'fcr_pct'
    | 'max_mana'
    | 'command'
    | 'ene'
    | 'max_life'
    | 'aura_effect_pct'
    | 'armor'
    | 'deploy_speed_pct'
    | 'ias_pct'
    | 'pierce_chance_pct';
  factor: number;
  capBeforeScale: number;
  outputKey: string;
  discreteFloor: boolean;
}

/** 8x2 = 16 secondary transmutation table per PAIRS.md §35点副池 */
export const SECONDARY_TRANSMUTATION_TABLE_V3: Readonly<Record<`${MasteryIdV3}:${RouteBranchV3}`, SecondaryTransmutationSpecV3>> = {
  'storm_sorcery:A': {
    mastery: 'storm_sorcery',
    branch: 'A',
    element: 'light',
    inputStatKey: 'fcr_pct',
    factor: 0.2,
    capBeforeScale: 12,
    outputKey: 'elem_trigger_chance_pct_pts',
    discreteFloor: false,
  },
  'storm_sorcery:B': {
    mastery: 'storm_sorcery',
    branch: 'B',
    element: 'cold',
    inputStatKey: 'max_mana',
    factor: 0.03,
    capBeforeScale: 30,
    outputKey: 'flat_cold_and_fire_each',
    discreteFloor: false,
  },
  'necrotic_artifice:A': {
    mastery: 'necrotic_artifice',
    branch: 'A',
    element: 'phys',
    inputStatKey: 'command',
    factor: 0.4,
    capBeforeScale: 25,
    outputKey: 'summon_ias_pct_pts',
    discreteFloor: false,
  },
  'necrotic_artifice:B': {
    mastery: 'necrotic_artifice',
    branch: 'B',
    element: 'poison',
    inputStatKey: 'command',
    factor: 0.3,
    capBeforeScale: 25,
    outputKey: 'poison_chance_pct_pts',
    discreteFloor: false,
  },
  'horadric_arcanist:A': {
    mastery: 'horadric_arcanist',
    branch: 'A',
    element: 'cold',
    inputStatKey: 'fcr_pct',
    factor: 0.15,
    capBeforeScale: 20,
    outputKey: 'cd_recovery_pct_pts',
    discreteFloor: false,
  },
  'horadric_arcanist:B': {
    mastery: 'horadric_arcanist',
    branch: 'B',
    element: 'magic',
    inputStatKey: 'ene',
    factor: 0.15,
    capBeforeScale: 30,
    outputKey: 'ward_on_paid_flat',
    discreteFloor: false,
  },
  'zealot_penitent:A': {
    mastery: 'zealot_penitent',
    branch: 'A',
    element: 'phys',
    inputStatKey: 'max_life',
    factor: 0.01,
    capBeforeScale: 45,
    outputKey: 'melee_flat_phys',
    discreteFloor: false,
  },
  'zealot_penitent:B': {
    mastery: 'zealot_penitent',
    branch: 'B',
    element: 'fire',
    inputStatKey: 'max_life',
    factor: 0.025,
    capBeforeScale: 100,
    outputKey: 'slam_flat_fire',
    discreteFloor: false,
  },
  'holy_crusader:A': {
    mastery: 'holy_crusader',
    branch: 'A',
    element: 'magic',
    inputStatKey: 'aura_effect_pct',
    factor: 0.6,
    capBeforeScale: 40,
    outputKey: 'spell_flat_magic',
    discreteFloor: false,
  },
  'holy_crusader:B': {
    mastery: 'holy_crusader',
    branch: 'B',
    element: 'phys',
    inputStatKey: 'armor',
    factor: 0.005,
    capBeforeScale: 100,
    outputKey: 'reflect_flat_phys',
    discreteFloor: false,
  },
  'shadow_assassin:A': {
    mastery: 'shadow_assassin',
    branch: 'A',
    element: 'light',
    inputStatKey: 'deploy_speed_pct',
    factor: 0.3,
    capBeforeScale: 15,
    outputKey: 'hit_trigger_chance_pct_pts',
    discreteFloor: false,
  },
  'shadow_assassin:B': {
    mastery: 'shadow_assassin',
    branch: 'B',
    element: 'fire',
    inputStatKey: 'ias_pct',
    factor: 0.2,
    capBeforeScale: 12,
    outputKey: 'charge_retention_pct_pts',
    discreteFloor: false,
  },
  'valkyrie_ranger:A': {
    mastery: 'valkyrie_ranger',
    branch: 'A',
    element: 'phys',
    inputStatKey: 'pierce_chance_pct',
    factor: 1 / 50,
    capBeforeScale: 2,
    outputKey: 'projectile_chain_count',
    discreteFloor: true,
  },
  'valkyrie_ranger:B': {
    mastery: 'valkyrie_ranger',
    branch: 'B',
    element: 'light',
    inputStatKey: 'pierce_chance_pct',
    factor: 0.25,
    capBeforeScale: 25,
    outputKey: 'split_proj_inc_pct_pts',
    discreteFloor: false,
  },
  'primal_druid:A': {
    mastery: 'primal_druid',
    branch: 'A',
    element: 'fire',
    inputStatKey: 'command',
    factor: 0.3,
    capBeforeScale: 20,
    outputKey: 'field_period_speed_pct_pts',
    discreteFloor: false,
  },
  'primal_druid:B': {
    mastery: 'primal_druid',
    branch: 'B',
    element: 'phys',
    inputStatKey: 'command',
    factor: 0.5,
    capBeforeScale: 30,
    outputKey: 'pack_assist_inc_pct_pts',
    discreteFloor: false,
  },
};

export interface ResolvedSecondaryPoolV3 {
  r: number;
  t: number;
  k: number;
  totalHardH: number;
  secondaryPoolMax: number;
  remainingSecondaryPoints: number;
  secondaryElement: ElementV3 | null;
  conversionAlpha: number;
  resonanceBaseElemIncRatio: number;
  resonanceMatchingNativeExtraIncRatio: number;
  resonanceNonNativeAilmentBonusPctPts: number;
  transmutationOutputKey: string | null;
  transmutationValue: number;
  keystoneUnlocked: boolean;
  keystoneSpellScaleX: number;
}

export function resolveSecondaryPoolV3(
  level: number,
  primaryMastery: MasteryIdV3,
  secondaryMastery: MasteryIdV3 | null,
  secBranch: RouteBranchV3,
  secHardRanks: { r: number; t: number; k: number },
  priTotalHardPoints: number,
  permanentNonBuffTransmuteInputs: Partial<Record<SecondaryTransmutationSpecV3['inputStatKey'], number>> = {}
): ResolvedSecondaryPoolV3 {
  const budget = calcLevelPointBudgetV3(level);
  const { r, t, k } = secHardRanks;
  if (
    !Number.isInteger(r) || r < 0 || r > 15 ||
    !Number.isInteger(t) || t < 0 || t > 10 ||
    !Number.isInteger(k) || k < 0 || k > 10
  ) {
    throw new Error(`[V3 SecondaryPool] Illegal r/t/k allocation (${r}/${t}/${k}); caps are 15/10/10`);
  }
  const h = r + t + k;
  if (h > budget.secondaryPoolMax) {
    throw new Error(
      `[V3 SecondaryPool] Secondary hard points (${h}) exceed level ${level} secondary budget (${budget.secondaryPoolMax})`
    );
  }
  if (secondaryMastery !== null && level < 10) {
    throw new Error('[V3 SecondaryPool] Secondary mastery unlocks at level 10 (pre-L10 points stay banked)');
  }
  if (secondaryMastery === null && h > 0) {
    throw new Error('[V3 SecondaryPool] Cannot invest secondary hard points before selecting a secondary mastery');
  }
  if (secondaryMastery === primaryMastery) {
    throw new Error(`[V3 SecondaryPool] Secondary mastery cannot equal primary mastery ("${primaryMastery}")`);
  }

  if (!secondaryMastery) {
    return {
      r,
      t,
      k,
      totalHardH: h,
      secondaryPoolMax: budget.secondaryPoolMax,
      remainingSecondaryPoints: budget.secondaryPoolMax - h,
      secondaryElement: null,
      conversionAlpha: 0,
      resonanceBaseElemIncRatio: 0,
      resonanceMatchingNativeExtraIncRatio: 0,
      resonanceNonNativeAilmentBonusPctPts: 0,
      transmutationOutputKey: null,
      transmutationValue: 0,
      keystoneUnlocked: false,
      keystoneSpellScaleX: 0,
    };
  }

  const spec = SECONDARY_TRANSMUTATION_TABLE_V3[`${secondaryMastery}:${secBranch}`];
  // Non-recursive permanent stat read: clamp non-negative first, cap at table ceiling, then scale by t / 10
  const rawInput = Math.max(0, permanentNonBuffTransmuteInputs[spec.inputStatKey] ?? 0);
  const cappedPreScale = Math.min(spec.capBeforeScale, rawInput * spec.factor);
  const scaled = cappedPreScale * (t / 10);
  const transmutationValue = spec.discreteFloor ? Math.floor(scaled + 1e-12) : scaled;

  const keystoneUnlocked = priTotalHardPoints >= 10 && h >= 6 && k >= 1;

  return {
    r,
    t,
    k,
    totalHardH: h,
    secondaryPoolMax: budget.secondaryPoolMax,
    remainingSecondaryPoints: budget.secondaryPoolMax - h,
    secondaryElement: spec.element,
    conversionAlpha: calcSecondaryConversionAlphaV3(h),
    resonanceBaseElemIncRatio: r * 0.01,
    resonanceMatchingNativeExtraIncRatio: r * 0.005,
    resonanceNonNativeAilmentBonusPctPts: Math.floor(r / 5) * 1,
    transmutationOutputKey: spec.outputKey,
    transmutationValue,
    keystoneUnlocked,
    keystoneSpellScaleX: keystoneUnlocked ? 0.30 + 0.025 * k : 0,
  };
}
