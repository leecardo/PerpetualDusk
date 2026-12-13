/**
 * Core-Sim v2 4-Bucket Damage Firewall & 6-Element Conversion/Pierce Engine (`src/core-sim/v2/damageEngine.ts`)
 * Enforces:
 *  - Bucket 1: Normalized skill level 3-segment curve + weapon damage scaling
 *  - Bucket 2: Purely additive Inc% pool (equalized Str/Dex/Ene + weighted final-element Inc% with zero conversion double-dip)
 *  - Bucket 3: Strictly 3 independent More slots (priTree * priMech * subMastery[capped 1.30x]) * Crit/Overload[1.32x mutex]
 *  - Bucket 4: 6-pt 25%->30% conversion vector + 6 independent pierces (floor -75%) + procCoeff & 6x-capped Crushing Blow
 */

import {
  AggregatedStatsV2,
  ALL_ELEMENTS_V2,
  AuraAndCurseStripV2,
  ElementId,
  ElementVector6,
  EnemyTargetV2,
  EnemyTierV2,
  PrimarySynergyProfileV2,
  SkillLevelCurveV2,
  SkillSpecV2,
} from './types';

export function createZeroElementVector6(): ElementVector6 {
  return { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 };
}

/**
 * 6-point Keystone Awakening unlocks 25.0% main->secondary element conversion,
 * scaling smoothly to 30.0% at 24 secondary points. Strictly 0% below 6 points.
 */
export function calcSubMasteryConversionAlpha(secAllocatedPts: number): number {
  const p = Math.max(0, Math.min(24, Math.floor(secAllocatedPts || 0)));
  if (p < 6) return 0;
  return Number((0.25 + ((p - 6) / 18) * 0.05).toFixed(6));
}

/**
 * Unique Sub-Mastery More Multiplier Slot:
 * M_sub(p) = 1 + 0.0075*p + 0.06*I(p>=6) + 0.06*I(p>=18), strictly capped at 1.300x at p=24.
 * Completely isolated from `keystone_synergy_pct` so main skills never suffer exponential double-dipping.
 */
export function calcSubMasteryMoreMultiplier(secAllocatedPts: number): number {
  const p = Math.max(0, Math.min(24, Math.floor(secAllocatedPts || 0)));
  const linear = 0.0075 * p;
  const awaken = p >= 6 ? 0.06 : 0;
  const manifest = p >= 18 ? 0.06 : 0;
  return Number((1 + linear + awaken + manifest).toFixed(4));
}

/**
 * `keystone_synergy_pct` exclusively scales 6-pt Keystone Transmuter procs,
 * 4th-slot Cross-Active Support Skills, and 18-pt Battlefield Manifestation entities.
 */
export function calcKeystoneSynergyAuxMultiplier(keystoneSynergyPct: number): number {
  const ks = Math.max(0, keystoneSynergyPct || 0);
  return Number((1 + ks / 100).toFixed(4));
}

/**
 * Synthesizes final normalized 6-element weight vector `w_e` (`sum === 1.0`).
 * If primary and secondary elements match, weights seamlessly coalesce to 100% single-element purity.
 */
export function composeConvertedElementWeights(
  baseWeights: Partial<Record<ElementId, number>>,
  secConversionElem: ElementId | null,
  secAllocatedPts: number
): ElementVector6 {
  const normBase = createZeroElementVector6();
  let rawSum = 0;
  for (const el of ALL_ELEMENTS_V2) {
    const v = Math.max(0, baseWeights[el] || 0);
    normBase[el] = v;
    rawSum += v;
  }
  if (rawSum <= 0) {
    normBase.phys = 1;
    rawSum = 1;
  }
  for (const el of ALL_ELEMENTS_V2) {
    normBase[el] = normBase[el] / rawSum;
  }

  convertBaseDamage(normBase, 1, secConversionElem, secAllocatedPts);
  return normBase;
}

function convertBaseDamage(base: ElementVector6, total: number, element: ElementId | null, points: number) {
  const alpha = calcSubMasteryConversionAlpha(points);
  if (!element || !alpha) return;
  for (const el of ALL_ELEMENTS_V2) base[el] *= 1 - alpha;
  base[element] += total * alpha;
}

export function evalSkillLevelCurveV2(curve: SkillLevelCurveV2, effectiveSlvl: number): number {
  const lv = Math.max(1, Math.floor(effectiveSlvl || 1));
  if (lv <= 1) return curve.baseAtLv1;
  const seg1 = Math.min(19, lv - 1) * curve.perLvl1To20;
  const seg2 = Math.max(0, Math.min(8, lv - 20)) * curve.perLvl21To28;
  const seg3 = Math.max(0, lv - 28) * curve.perLvl29Plus;
  return curve.baseAtLv1 + seg1 + seg2 + seg3;
}

export function calcPrimaryTreeMoreMultiplier(
  synergy: PrimarySynergyProfileV2,
  hardRanks: { mainSelf: number; siblingMain: number; ward: number; core: number }
): number {
  const selfR = Math.max(0, Math.min(25, Math.floor(hardRanks.mainSelf || 0)));
  const sibR = Math.max(0, Math.min(25, Math.floor(hardRanks.siblingMain || 0)));
  const wardR = Math.max(0, Math.min(25, Math.floor(hardRanks.ward || 0)));
  const coreR = Math.max(0, Math.min(25, Math.floor(hardRanks.core || 0)));
  const bonus =
    selfR * synergy.mainSelfPerHardPt +
    sibR * synergy.siblingMainPerHardPt +
    wardR * synergy.wardPerHardPt +
    coreR * synergy.corePerHardPt;
  return Number((1 + bonus).toFixed(4));
}

export function calcEffectiveActionFramesV2(skill: SkillSpecV2, stats: AggregatedStatsV2): number {
  const rawSpeed = skill.speedDriver === 'fcr' ? (stats.fcr_pct || 0) : (stats.ias_pct || 0);
  // Diminishing EIAS/EFCR hyperbolic curve modeled on authentic D2 frame pacing
  const effSpeedRatio = rawSpeed > 0 ? (rawSpeed * 110) / (rawSpeed + 110) / 100 : 0;
  const frames = Math.round(skill.baseFrames / (1 + effSpeedRatio * 0.85));
  return Math.max(skill.minFramesFloor, frames);
}

export interface ElementResistanceResolutionV2 {
  element: ElementId;
  rawRes: number;
  immune: boolean;
  sunderApplied: boolean;
  brokenByAuraCurse: boolean;
  personalPierceApplied: number;
  effectiveRes: number;
  mitigationMult: number;
}

const PIERCE_STAT_BY_ELEM: Record<ElementId, keyof AggregatedStatsV2> = {
  phys: 'pierce_phys',
  fire: 'pierce_fire',
  cold: 'pierce_cold',
  light: 'pierce_light',
  magic: 'pierce_magic',
  poison: 'pierce_poison',
};

const INC_STAT_BY_ELEM: Record<ElementId, keyof AggregatedStatsV2> = {
  phys: 'inc_dmg_phys',
  fire: 'inc_dmg_fire',
  cold: 'inc_dmg_cold',
  light: 'inc_dmg_light',
  magic: 'inc_dmg_magic',
  poison: 'inc_dmg_poison',
};

export function resolveEnemyEffectiveResV2(
  enemy: EnemyTargetV2,
  elem: ElementId,
  stats: AggregatedStatsV2,
  auraCurse?: AuraAndCurseStripV2
): ElementResistanceResolutionV2 {
  const rawRes = enemy.resistances[elem] ?? 0;
  let working = rawRes;
  let sunderApplied = false;
  let brokenByAuraCurse = false;

  const sunderCovers = Boolean(auraCurse?.sunderElements?.includes(elem));
  const strip = Math.max(0, auraCurse?.stripByElem?.[elem] || 0);

  if (rawRes >= 100) {
    if (sunderCovers) {
      working = 95;
      sunderApplied = true;
    }
    working -= Math.floor(strip / 5);
    if (working >= 100) {
      return {
        element: elem,
        rawRes,
        immune: true,
        sunderApplied: false,
        brokenByAuraCurse: false,
        personalPierceApplied: 0,
        effectiveRes: working,
        mitigationMult: 0,
      };
    }
    brokenByAuraCurse = !sunderApplied;
  } else {
    working -= strip;
  }

  // Personal per-element pierce NEVER breaks immunity; applies at 100% once working < 100
  const isTriElem = elem === 'fire' || elem === 'cold' || elem === 'light';
  const personalPierce =
    Math.max(0, stats[PIERCE_STAT_BY_ELEM[elem]] || 0) +
    (isTriElem ? Math.max(0, stats.pierce_all_elem || 0) : 0);

  working -= personalPierce;
  const effectiveRes = Math.max(-75, working);
  const mitigationMult = (100 - effectiveRes) / 100;

  return {
    element: elem,
    rawRes,
    immune: false,
    sunderApplied,
    brokenByAuraCurse,
    personalPierceApplied: personalPierce,
    effectiveRes,
    mitigationMult,
  };
}

const CB_TIER_DIVISOR: Record<EnemyTierV2, number> = {
  normal: 10,
  elite: 16,
  boss: 24,
  uber: 36,
};

export function isLowLifeV2(hpRatio = 1): boolean {
  return hpRatio > 0 && hpRatio <= 0.35;
}

export interface FourBucketEvalInputV2 {
  heroHpRatio?: number;
  skill: SkillSpecV2;
  effectiveSlvl: number;
  primaryAttribute: 'str' | 'dex' | 'ene';
  attributeValues: { str: number; dex: number; vit: number; ene: number };
  avgWeaponDamage: number;
  /** Weapon panel already includes local ED. Scalar fallback is physical. */
  weaponDamage?: Partial<ElementVector6>;
  addedDamage?: Partial<ElementVector6>;
  source?: 'direct' | 'trigger' | 'minion' | 'dot';
  stats: AggregatedStatsV2;
  synergy: PrimarySynergyProfileV2;
  hardRanks: { mainSelf: number; siblingMain: number; ward: number; core: number };
  secConversionElem: ElementId | null;
  secAllocatedPts: number;
  enemy: EnemyTargetV2;
  auraCurse?: AuraAndCurseStripV2;
  /** Optional 6-pt Keystone throughput multiplier bonus from keystoneMatrix */
  keystoneThroughputBonusPct?: number;
  rollMode?: 'expected' | 'stochastic';
  rng?: () => number;
}

export interface PerElementHitDetailV2 {
  element: ElementId;
  weight: number;
  additiveIncMult: number;
  critOrOverloadMult: number;
  resInfo: ElementResistanceResolutionV2;
  weightedContributionMult: number;
}

export interface FourBucketResolutionV2 {
  bucket1BaseRawPerStrike: number;
  baseByElement: ElementVector6;
  criticalStrikes: number | null;
  effectiveStrikesPerAction: number;
  throughputFactor: number;
  bucket2GenericIncPct: number;
  bucket3PriTreeMore: number;
  bucket3PriMechMore: number;
  bucket3SubMasteryMore: number;
  bucket3TotalMore: number;
  critOrOverloadMult: number;
  elementWeights: ElementVector6;
  perElementDetails: PerElementHitDetailV2[];
  weightedIncAndMitigationFactor: number;
  directDamagePerAction: number;
  cbChancePerAction: number;
  cbDamagePerAction: number;
  totalDamagePerAction: number;
  actionFrames: number;
  actionsPerSecond: number;
  expectedSingleTargetDps: number;
}

export function resolveFourBucketSkillHitV2(input: FourBucketEvalInputV2): FourBucketResolutionV2 {
  const {
    skill,
    effectiveSlvl,
    primaryAttribute,
    attributeValues,
    avgWeaponDamage,
    stats,
    synergy,
    hardRanks,
    secConversionElem,
    secAllocatedPts,
    enemy,
    auraCurse,
    keystoneThroughputBonusPct = 0,
    rollMode = 'expected',
    rng = Math.random,
  } = input;

  // ==================== BUCKET 1: BASE RAW DAMAGE ====================
  const skillCurveFlat = evalSkillLevelCurveV2(skill.flatDamageCurve, effectiveSlvl);
  const weaponScale = skill.weaponScaleAtLv1 + Math.max(0, effectiveSlvl - 1) * skill.weaponScalePerLvl;
  const weapon = input.weaponDamage ?? { phys: avgWeaponDamage };
  const addedScale = Math.max(0, skill.addedDamageScale ?? 1);
  const referenceHits = Math.max(1, skill.referenceHits ?? skill.strikesPerAction);
  const referenceTargets = Math.max(1, skill.referenceTargets ?? 1);
  const skillBase = weaponScale > 0 ? skillCurveFlat
    : skillCurveFlat * skill.baseFrames / (16 * referenceHits * referenceTargets);
  const skillWeights = composeConvertedElementWeights(skill.baseDamageWeights, null, 0);
  const baseByElement = createZeroElementVector6();
  let bucket1BaseRawPerStrike = 0;
  for (const el of ALL_ELEMENTS_V2) {
    const added = (input.addedDamage?.[el] ?? 0) + (el === 'phys' ? stats.flat_added_damage || 0 : 0);
    baseByElement[el] = skillBase * skillWeights[el] + Math.max(0, weapon[el] ?? 0) * weaponScale
      + Math.max(0, added) * addedScale;
    bucket1BaseRawPerStrike += baseByElement[el];
  }
  convertBaseDamage(baseByElement, bucket1BaseRawPerStrike, secConversionElem, secAllocatedPts);
  const elementWeights = composeConvertedElementWeights(baseByElement, null, 0);

  const extraStrikes = skill.acceptsExtraFinisherStrikes
    ? Math.max(0, Math.floor(stats.finisher_extra_strikes || 0))
    : 0;
  const effectiveStrikesPerAction = Math.max(1, skill.strikesPerAction + extraStrikes);

  // Universal orbit / construct throughput scaling (replaces hardcoded Crusader+Arcanist 7-hammer 8-tick hack!)
  let throughputFactor = 1 + Math.max(0, keystoneThroughputBonusPct) / 100;
  if (skill.isOrbitOrConstructThroughput) {
    // Diminishing multi-orbit hitbox overlap saturation (+9% per extra orbit, +0.6% per 1% tick haste)
    // Prevents orbit capacity from becoming a runaway uncapped 4th More multiplier while keeping orbit builds top-tier
    const bonusOrbits = Math.max(0, Math.min(4, Math.floor(stats.orbit_capacity_bonus || 0)));
    const capRatio = 1 + bonusOrbits * 0.09;
    const hasteRatio = 1 + Math.min(0.28, Math.max(0, stats.construct_tick_haste_pct || 0) * 0.006);
    throughputFactor *= capRatio * hasteRatio;
  }

  // ==================== BUCKET 2: ADDITIVE INC% POOL ====================
  // Equalized attribute scaling (no more 1.85x independent caster Energy More loophole!)
  const bonusStr = Math.max(0, (attributeValues.str || 25) - 25);
  const bonusDex = Math.max(0, (attributeValues.dex || 25) - 25);
  const bonusEne = Math.max(0, (attributeValues.ene || 25) - 25);
  const attrIncPct =
    primaryAttribute === 'str'
      ? bonusStr * 0.9
      : primaryAttribute === 'dex'
      ? bonusDex * 1.0
      : bonusEne * 1.0;

  let tagIncPct = 0;
  if (skill.tags.includes('Minion') || skill.tags.includes('Construct')) {
    tagIncPct += Math.max(0, stats.inc_minion_construct_pct || 0);
  }
  if (skill.tags.includes('Melee') && isLowLifeV2(input.heroHpRatio)) {
    tagIncPct += Math.max(0, stats.inc_melee_lowlife_pct || 0);
  }
  if (skill.tags.includes('Corpse')) {
    tagIncPct += Math.max(0, stats.corpse_blast_amp_pct || 0);
  }

  const bucket2GenericIncPct = Math.max(0, (stats.inc_dmg_all || 0) + attrIncPct + tagIncPct);

  // ==================== BUCKET 3: 3-SLOT MORE FIREWALL & CRIT/OVERLOAD ====================
  const bucket3PriTreeMore = calcPrimaryTreeMoreMultiplier(synergy, hardRanks);
  const bucket3PriMechMore = Math.max(1.0, synergy.steadyClassMechMore || 1.0);
  const bucket3SubMasteryMore = calcSubMasteryMoreMultiplier(secAllocatedPts);
  const bucket3TotalMore = Number(
    (bucket3PriTreeMore * bucket3PriMechMore * bucket3SubMasteryMore).toFixed(4)
  );

  const direct = (input.source ?? 'direct') === 'direct' && !skill.tags.includes('Minion');
  const hasOverload = (stats.ks_elem_overload || 0) > 0;
  const critChance = direct && !hasOverload ? Math.min(0.85, Math.max(0, (stats.crit_pct || 0) / 100)) : 0;
  const critMult = Math.min(1.75, 1.50 + Math.max(0, (stats.crit_mult_bonus_pct || 0) / 100));
  let criticalStrikes: number | null = null;
  if (rollMode === 'stochastic') {
    criticalStrikes = 0;
    for (let i = 0; critChance > 0 && i < effectiveStrikesPerAction; i++) {
      if (rng() < critChance) criticalStrikes++;
    }
  }
  const critRate = criticalStrikes === null ? critChance : criticalStrikes / effectiveStrikesPerAction;
  const critFactor = 1 + critRate * (critMult - 1);

  // Apply overload inside the elemental sum, after conversion.
  let directFactor = 0;
  let preResistanceFactor = 0;
  const perElementDetails: PerElementHitDetailV2[] = [];
  let weightedIncAndMitigationFactor = 0;

  for (const el of ALL_ELEMENTS_V2) {
    const w = elementWeights[el];
    if (w <= 0) continue;
    const elemIncPct = Math.max(0, stats[INC_STAT_BY_ELEM[el]] || 0);
    const additiveIncMult = 1 + (bucket2GenericIncPct + elemIncPct) / 100;
    const resInfo = resolveEnemyEffectiveResV2(enemy, el, stats, auraCurse);
    const weightedContributionMult = w * additiveIncMult * resInfo.mitigationMult;
    weightedIncAndMitigationFactor += weightedContributionMult;
    const elementCrit = direct && hasOverload && el !== 'phys' ? 1.32 : critFactor;
    directFactor += weightedContributionMult * elementCrit;
    preResistanceFactor += w * additiveIncMult;
    perElementDetails.push({
      element: el,
      weight: Number(w.toFixed(4)),
      additiveIncMult: Number(additiveIncMult.toFixed(4)),
      critOrOverloadMult: elementCrit,
      resInfo,
      weightedContributionMult: Number(weightedContributionMult.toFixed(4)),
    });
  }

  const strikeBase = bucket1BaseRawPerStrike * bucket3TotalMore * throughputFactor;
  const directDamagePerAction = strikeBase * directFactor * effectiveStrikesPerAction;
  const critOrOverloadMult = weightedIncAndMitigationFactor > 0 ? directFactor / weightedIncAndMitigationFactor : 1;

  // One secondary event on the primary target per action; snapshot HP before the hit.
  const phys = resolveEnemyEffectiveResV2(enemy, 'phys', stats, auraCurse);
  const coeff = Math.max(0, Math.min(1, skill.procCoeff || 0));
  const cbChancePerAction = direct && !phys.immune && directDamagePerAction > 0
    ? Math.min(0.85, Math.max(0, (stats.cb_pct || 0) / 100)) * coeff : 0;
  const cbBase = Math.min(Math.max(0, enemy.curHp) / CB_TIER_DIVISOR[enemy.tier], 6 * strikeBase * preResistanceFactor);
  const cbWeight = rollMode === 'expected' ? cbChancePerAction : Number(cbChancePerAction > 0 && rng() < cbChancePerAction);
  const cbDamagePerAction = cbBase * phys.mitigationMult * cbWeight;

  const totalDamagePerAction = directDamagePerAction + cbDamagePerAction;
  const actionFrames = calcEffectiveActionFramesV2(skill, stats);
  const effectiveCycleTicks = Math.max(actionFrames, skill.cooldownTicks || 0);
  const actionsPerSecond = Number((25 / effectiveCycleTicks).toFixed(4));
  const expectedDirect = critChance > 0
    ? strikeBase * weightedIncAndMitigationFactor * effectiveStrikesPerAction * (1 + critChance * (critMult - 1))
    : directDamagePerAction;
  const expectedCb = cbBase * phys.mitigationMult * cbChancePerAction;
  const expectedSingleTargetDps = Number(((expectedDirect + expectedCb) * actionsPerSecond).toFixed(2));

  return {
    bucket1BaseRawPerStrike: Number(bucket1BaseRawPerStrike.toFixed(2)),
    baseByElement,
    criticalStrikes,
    effectiveStrikesPerAction,
    throughputFactor: Number(throughputFactor.toFixed(4)),
    bucket2GenericIncPct: Number(bucket2GenericIncPct.toFixed(2)),
    bucket3PriTreeMore,
    bucket3PriMechMore,
    bucket3SubMasteryMore,
    bucket3TotalMore,
    critOrOverloadMult: Number(critOrOverloadMult.toFixed(4)),
    elementWeights,
    perElementDetails,
    weightedIncAndMitigationFactor: Number(weightedIncAndMitigationFactor.toFixed(4)),
    directDamagePerAction: Number(directDamagePerAction.toFixed(2)),
    cbChancePerAction,
    cbDamagePerAction: Number(cbDamagePerAction.toFixed(2)),
    totalDamagePerAction: Number(totalDamagePerAction.toFixed(2)),
    actionFrames,
    actionsPerSecond,
    expectedSingleTargetDps,
  };
}
