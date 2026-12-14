/**
 * V3 7-Step Single-Instance Damage Engine, 6-Source Conversion & Event Emitter (`src/core-sim/v3/combatMath.ts`)
 * Implements BUILD_V3_COMBAT.md §1–7 and COMBAT.md §1–7:
 *  - Float64 internal precision (no intermediate rounding; tolerance 1e-8 * max(1, inputTotal))
 *  - Step 1–2: Hand-isolated Weapon W = physBase*(1 + localEd) + localInnateNonPhys, S = 20+4*L, G = 1+0.055*(effSlvl-1),
 *    path-isolated added flat * effectiveness (not scaled by G), segmentWeight
 *  - Step 3: 6-row single-pass non-recursive conversion [phys, fire, cold, light, poison, magic]:
 *    gear first (normalized if sum > 1), sub-mastery alpha(h) on direct hero attack/spell remainder only,
 *    canonical source ordering (gear permutation invariant), self-conversion ignored with warning
 *  - Step 4–5: Per-component additive `inc` (deduped by effectId across tags + at-most-once attribute 0.4%/pt),
 *    grouped `more` (`Π(1 + maxInGroup)`), single crit roll per segment×target (zero-crit override & non-crit DoT/reaction/reflect)
 *  - Step 6: Per-element resistance & immunity (R>=100 -> 0 without matching sunder; 95 & 20% eff with sunder),
 *    same-name aura max / distinct-name sum, latest-curse override, personal pierce from actual actor only, -100% floor (2x max)
 *  - Step 7: Ailment base isolated at Step 3 `converted` (no double-dip), shield/mana-shield/life resolution, effective hit & structured Event
 */

import { calcArmorPhysicalMitigationV3 } from './breakpoints';
import { compareCodePointsV3 } from './cryptoSha256';
import {
  ConditionEvalContextV3,
  evaluateConditionTreeV3,
} from './definitions';
import { calcSecondaryConversionAlphaV3, calcSkillGrowthFactorGV3 } from './pointsAndPools';
import {
  ActionTagProfileV3,
  CombatEventKindV3,
  CombatEventV3,
  ELEMENT_INDEX_V3,
  ELEMENT_ORDER_V3,
  ElementV3,
  NormalizedEffectV3,
  ResourceKindV3,
  Vec6,
} from './types';

export function zeroVec6(): Vec6 {
  return [0, 0, 0, 0, 0, 0];
}

export function cloneVec6(v: readonly number[]): Vec6 {
  return [v[0] || 0, v[1] || 0, v[2] || 0, v[3] || 0, v[4] || 0, v[5] || 0];
}

export function sumVec6(v: readonly number[]): number {
  return (v[0] || 0) + (v[1] || 0) + (v[2] || 0) + (v[3] || 0) + (v[4] || 0) + (v[5] || 0);
}

export function vec6ApproxEqualV3(a: Vec6, b: Vec6, inputScaleHint = 1): boolean {
  const tol = 1e-8 * Math.max(1, inputScaleHint, Math.abs(sumVec6(a)), Math.abs(sumVec6(b)));
  for (let i = 0; i < 6; i++) {
    if (Math.abs(a[i] - b[i]) > tol) return false;
  }
  return true;
}

export interface WeaponHandStatsV3 {
  hand: 'main' | 'off';
  weaponUid: string | null;
  familyCode: string | null;
  physBase: number;
  /** Ratio (e.g. 2.00 for +200% local ED) — isolated strictly to this hand! */
  localEdRatio: number;
  /** Local innate non-physical vector on this weapon [0, fire, cold, light, poison, magic] */
  innateNonPhys: Vec6;
  baseFrames: number;
}

export function computeWeaponHandVectorWV3(handStats: WeaponHandStatsV3): Vec6 {
  if (!Number.isFinite(handStats.physBase) || handStats.physBase < 0) {
    throw new Error(`[V3 CombatMath] Negative or non-finite weapon physBase: ${String(handStats.physBase)}`);
  }
  if (!Number.isFinite(handStats.localEdRatio) || handStats.localEdRatio < -1) {
    throw new Error(`[V3 CombatMath] Invalid weapon localEdRatio: ${String(handStats.localEdRatio)}`);
  }
  const out = zeroVec6();
  out[0] = handStats.physBase * (1 + handStats.localEdRatio);
  for (let i = 1; i < 6; i++) {
    const v = handStats.innateNonPhys[i] || 0;
    if (!Number.isFinite(v) || v < 0) {
      throw new Error(`[V3 CombatMath] Invalid weapon innate elemental base at index ${i}: ${String(v)}`);
    }
    out[i] = v;
  }
  return out;
}

export interface ConversionSourceEntryV3 {
  effectId: string;
  sourceId: string;
  from: ElementV3;
  to: ElementV3;
  /** Ratio (e.g. 0.60 for 60%) */
  ratio: number;
}

export interface SubMasteryConversionConfigV3 {
  enabledForActor: boolean;
  authorized: boolean;
  targetElement: ElementV3 | null;
  secondaryHardPoints: number;
}

export interface ConversionStep3ResultV3 {
  raw: Vec6;
  converted: Vec6;
  remainderBeforeSub: Vec6;
  subConvertedAmountBySource: Vec6;
  subConversionAlpha: number;
  overflowBySource: Partial<Record<ElementV3, number>>;
  warnings: string[];
}

/**
 * Step 3: 6-Source Single-Pass Non-Recursive Conversion (`Q3`, `Q41`, COMBAT.md §4)
 * - Canonical sorting by `(sourceId, effectId)` ensures bit-for-bit equipment permutation invariance
 * - Self-conversion (`from === to`) ignored with warning
 * - Negative conversion rates strictly rejected
 * - Proportional normalization when `sum(r_{i->j}) > 1`
 * - Sub-mastery conversion `alpha(h)` applies ONLY to remaining un-converted `u_i` when eligible and `subElem !== i`
 * - Never reads output row to re-convert!
 */
export function convertDamageVector6V3(
  rawInput: Vec6,
  gearEntries: readonly ConversionSourceEntryV3[],
  subConfig?: SubMasteryConversionConfigV3
): ConversionStep3ResultV3 {
  const raw = zeroVec6();
  for (let i = 0; i < 6; i++) {
    const v = rawInput[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      throw new Error(`[V3 Conversion] Raw damage component [${ELEMENT_ORDER_V3[i]}] must be finite >= 0, got ${String(v)}`);
    }
    raw[i] = v;
  }

  // Canonical order so swapping gear array order yields bit-identical IEEE-754 sums
  const sortedEntries = [...gearEntries].sort((a, b) => {
    const sc = compareCodePointsV3(a.sourceId, b.sourceId);
    return sc !== 0 ? sc : compareCodePointsV3(a.effectId, b.effectId);
  });

  const warnings: string[] = [];
  const seenEffectIds = new Set<string>();
  // Matrix r[fromIdx][toIdx]
  const matrix: number[][] = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0, 0]);

  for (const entry of sortedEntries) {
    if (!entry.sourceId || !entry.effectId) {
      throw new Error('[V3 Conversion] Missing sourceId or effectId on conversion entry');
    }
    if (seenEffectIds.has(entry.effectId)) continue;
    seenEffectIds.add(entry.effectId);

    if (typeof entry.ratio !== 'number' || !Number.isFinite(entry.ratio) || entry.ratio < 0) {
      throw new Error(`[V3 Conversion] Negative or non-finite conversion ratio (${String(entry.ratio)}) on ${entry.effectId}`);
    }
    const fi = ELEMENT_INDEX_V3[entry.from];
    const ti = ELEMENT_INDEX_V3[entry.to];
    if (fi === undefined || ti === undefined) {
      throw new Error(`[V3 Conversion] Unknown conversion element on ${entry.effectId}`);
    }
    if (fi === ti) {
      warnings.push(`SELF_CONVERSION_IGNORED:${entry.sourceId}:${entry.effectId}:${entry.from}->${entry.to}`);
      continue;
    }
    matrix[fi][ti] += entry.ratio;
  }

  const converted = zeroVec6();
  const remainderBeforeSub = zeroVec6();
  const subConvertedAmountBySource = zeroVec6();
  const overflowBySource: Partial<Record<ElementV3, number>> = {};

  const alpha =
    subConfig && subConfig.enabledForActor && subConfig.authorized && subConfig.targetElement
      ? calcSecondaryConversionAlphaV3(subConfig.secondaryHardPoints)
      : 0;
  const subIdx =
    subConfig && subConfig.targetElement ? ELEMENT_INDEX_V3[subConfig.targetElement] : null;

  for (let i = 0; i < 6; i++) {
    const bi = raw[i];
    let sumR = 0;
    for (let j = 0; j < 6; j++) {
      if (j !== i) sumR += matrix[i][j];
    }
    if (sumR > 1 + 1e-12) {
      overflowBySource[ELEMENT_ORDER_V3[i]] = sumR - 1;
    }
    if (bi === 0) {
      continue;
    }
    const denom = Math.max(1, sumR);
    for (let j = 0; j < 6; j++) {
      if (j !== i && matrix[i][j] > 0) {
        converted[j] += (bi * matrix[i][j]) / denom;
      }
    }
    const u = bi * Math.max(0, 1 - sumR);
    remainderBeforeSub[i] = u;
    if (u > 0) {
      if (alpha > 0 && subIdx !== null && subIdx !== i) {
        const subPart = u * alpha;
        subConvertedAmountBySource[i] = subPart;
        converted[subIdx] += subPart;
        converted[i] += u - subPart;
      } else {
        converted[i] += u;
      }
    }
  }

  return {
    raw,
    converted,
    remainderBeforeSub,
    subConvertedAmountBySource,
    subConversionAlpha: alpha,
    overflowBySource,
    warnings,
  };
}

export interface EnemyAuraDebuffV3 {
  /** Aura family key: same name takes strongest (`max`), distinct names add */
  auraKey: string;
  sourceUnitId: string;
  lowerResPctPts: Partial<Record<ElementV3, number>>;
}

export interface EnemyCurseDebuffV3 {
  curseKey: string;
  appliedAtSeq: number;
  lowerResPctPts: Partial<Record<ElementV3, number>>;
}

export interface TargetDefenseProfileV3 {
  targetId: string;
  targetKind: 'monster' | 'player';
  level: number;
  isBoss?: boolean;
  isElite?: boolean;
  /** Monster or hostile player base resistances in percentage points (e.g. 120 = immune) */
  baseResPctPts: Vec6;
  /** For hostile players only: max resistance caps in percentage points (default 75..95) */
  playerResCapsPctPts?: Vec6;
  auras?: readonly EnemyAuraDebuffV3[];
  /** Default single-curse exclusivity: latest `appliedAtSeq` wins (`后施覆盖`) */
  curses?: readonly EnemyCurseDebuffV3[];
  maxCurseCount?: number;
  /** Poison corrosion stacks: -2 poison res per stack, boss max 6 pts */
  poisonCorrosionStacks?: number;
  /** Target vulnerability ratio (e.g. shock stacks: 0.03/stack, boss max 0.08) */
  vulnerabilityRatio?: number;
  /** Target generic/physical damage reduction ratio */
  damageReductionRatio?: number;
  physDrRatio?: number;
  armor?: number;
  dodgeRatio?: number;
  blockRatio?: number;
  hasShield?: boolean;
  currentWard?: number;
  currentMana?: number;
  manaShieldEnabled?: boolean;
  manaShieldAbsorbRatio?: number;
  currentLife: number;
  maxLife: number;
}

export interface ResistanceStep6ResultV3 {
  effectiveResPctPts: Vec6;
  isImmune: [boolean, boolean, boolean, boolean, boolean, boolean];
  sunderTriggered: [boolean, boolean, boolean, boolean, boolean, boolean];
  enemyLoweringPctPts: Vec6;
  personalPiercePctPts: Vec6;
  efficiencyApplied: Vec6;
  resMultiplier: Vec6;
  postMitigation: Vec6;
  immuneBlocked: Vec6;
}

/**
 * Step 6: Per-Element Immunity, Sunder, Aura/Curse Lowering & Source Personal Pierce (`Q57`, COMBAT.md §6)
 */
export function resolveTargetResistanceStep6V3(
  preMitigation: Vec6,
  target: TargetDefenseProfileV3,
  sourcePersonalPiercePctPts: Vec6,
  activeSunders: Readonly<Partial<Record<ElementV3, boolean>>> = {},
  attackerLevel = 1
): ResistanceStep6ResultV3 {
  const effectiveResPctPts = zeroVec6();
  const isImmune: [boolean, boolean, boolean, boolean, boolean, boolean] = [false, false, false, false, false, false];
  const sunderTriggered: [boolean, boolean, boolean, boolean, boolean, boolean] = [false, false, false, false, false, false];
  const enemyLoweringPctPts = zeroVec6();
  const personalPiercePctPts = cloneVec6(sourcePersonalPiercePctPts);
  const efficiencyApplied = zeroVec6();
  const resMultiplier = zeroVec6();
  const postMitigation = zeroVec6();
  const immuneBlocked = zeroVec6();

  // Aggregate auras: same auraKey takes max, distinct auraKeys sum
  const auraMaxByKey = new Map<string, Vec6>();
  for (const aura of target.auras || []) {
    const cur = auraMaxByKey.get(aura.auraKey) ?? zeroVec6();
    for (let i = 0; i < 6; i++) {
      const el = ELEMENT_ORDER_V3[i];
      const v = Math.max(0, aura.lowerResPctPts[el] ?? 0);
      if (v > cur[i]) cur[i] = v;
    }
    auraMaxByKey.set(aura.auraKey, cur);
  }
  for (const vec of auraMaxByKey.values()) {
    for (let i = 0; i < 6; i++) {
      enemyLoweringPctPts[i] += vec[i];
    }
  }

  // Aggregate curses: default max 1 curse, latest appliedAtSeq wins ("诅咒默认一项后施覆盖")
  const maxCurses = Math.max(1, target.maxCurseCount ?? 1);
  if (target.curses && target.curses.length > 0) {
    const sortedCurses = [...target.curses].sort((a, b) => b.appliedAtSeq - a.appliedAtSeq);
    const activeCurses = sortedCurses.slice(0, maxCurses);
    // Same curseKey does not stack even when multi-curse is unlocked
    const seenCurseKeys = new Set<string>();
    for (const c of activeCurses) {
      if (seenCurseKeys.has(c.curseKey)) continue;
      seenCurseKeys.add(c.curseKey);
      for (let i = 0; i < 6; i++) {
        const el = ELEMENT_ORDER_V3[i];
        enemyLoweringPctPts[i] += Math.max(0, c.lowerResPctPts[el] ?? 0);
      }
    }
  }

  // Poison corrosion (-2 poison res per stack, boss capped at 6 pts per COMBAT.md §异常)
  if ((target.poisonCorrosionStacks ?? 0) > 0) {
    const rawCorr = Math.max(0, target.poisonCorrosionStacks || 0) * 2;
    const cappedCorr = target.isBoss ? Math.min(6, rawCorr) : Math.min(12, rawCorr);
    enemyLoweringPctPts[ELEMENT_INDEX_V3.poison] += cappedCorr;
  }

  const vulnMult = Math.max(0, 1 + (target.vulnerabilityRatio ?? 0));
  const genericDrMult = Math.max(0, 1 - Math.min(1, Math.max(0, target.damageReductionRatio ?? 0)));
  const physDrMult = Math.max(0, 1 - Math.min(0.50, Math.max(0, target.physDrRatio ?? 0)));
  const armorMit =
    (target.armor ?? 0) > 0
      ? calcArmorPhysicalMitigationV3(target.armor || 0, Math.max(1, attackerLevel)).effectiveMitigationRatio
      : 0;

  for (let i = 0; i < 6; i++) {
    const el = ELEMENT_ORDER_V3[i];
    const pre = preMitigation[i];
    const rawR = target.baseResPctPts[i];
    const pierce = Math.max(0, personalPiercePctPts[i]);

    if (target.targetKind === 'player') {
      const cap = target.playerResCapsPctPts ? Math.min(95, Math.max(75, target.playerResCapsPctPts[i])) : 75;
      const r0 = Math.min(cap, rawR);
      efficiencyApplied[i] = 1.0;
      const rPrime = Math.max(-100, Math.min(cap, r0 - (enemyLoweringPctPts[i] + pierce)));
      effectiveResPctPts[i] = rPrime;
      resMultiplier[i] = 1 - rPrime / 100;
    } else {
      // Monster resistance & immunity logic (COMBAT.md §6)
      if (rawR >= 100) {
        if (!activeSunders[el]) {
          isImmune[i] = true;
          effectiveResPctPts[i] = rawR;
          efficiencyApplied[i] = 0;
          resMultiplier[i] = 0;
          immuneBlocked[i] = pre;
          postMitigation[i] = 0;
          continue;
        }
        sunderTriggered[i] = true;
        efficiencyApplied[i] = 0.20;
        const rPrime = Math.max(-100, 95 - 0.20 * (enemyLoweringPctPts[i] + pierce));
        effectiveResPctPts[i] = rPrime;
        resMultiplier[i] = 1 - rPrime / 100;
      } else {
        efficiencyApplied[i] = 1.0;
        const rPrime = Math.max(-100, rawR - 1.0 * (enemyLoweringPctPts[i] + pierce));
        effectiveResPctPts[i] = rPrime;
        resMultiplier[i] = 1 - rPrime / 100;
      }
    }

    const physExtra = i === 0 ? (1 - armorMit) * physDrMult : 1;
    postMitigation[i] = pre * resMultiplier[i] * vulnMult * genericDrMult * physExtra;
  }

  return {
    effectiveResPctPts,
    isImmune,
    sunderTriggered,
    enemyLoweringPctPts,
    personalPiercePctPts,
    efficiencyApplied,
    resMultiplier,
    postMitigation,
    immuneBlocked,
  };
}

export interface EventSequenceCounterV3 {
  nextSeq: number;
}

export function createCombatEventV3(
  counter: EventSequenceCounterV3,
  params: {
    frame: number;
    root?: number;
    parent?: number | null;
    depth?: number;
    actor: string;
    owner: string;
    target: string | null;
    action: string;
    kind: CombatEventKindV3;
    tags: readonly string[];
    sourceIds: readonly string[];
    raw?: Vec6;
    converted?: Vec6;
    effective?: Vec6;
    paid?: Partial<Record<ResourceKindV3, number>>;
    flags?: readonly string[];
  }
): CombatEventV3 {
  const seq = counter.nextSeq++;
  const parent = params.parent ?? null;
  const depth = parent === null ? 0 : (params.depth ?? 1);
  const root = parent === null ? seq : (params.root ?? seq);
  const isDamageEvent =
    params.kind === 'hit' ||
    params.kind === 'dot_tick' ||
    params.kind === 'reaction' ||
    params.kind === 'reflect';

  const ev: CombatEventV3 = {
    seq,
    frame: params.frame,
    root,
    parent,
    depth,
    actor: params.actor,
    owner: params.owner,
    target: params.target,
    action: params.action,
    kind: params.kind,
    tags: [...params.tags],
    sourceIds: [...params.sourceIds],
    paid: params.paid ? { ...params.paid } : {},
    flags: params.flags ? [...params.flags] : [],
  };

  if (isDamageEvent && params.raw && params.converted && params.effective) {
    ev.raw = cloneVec6(params.raw);
    ev.converted = cloneVec6(params.converted);
    ev.effective = cloneVec6(params.effective);
  }

  return ev;
}

export interface SingleDamageInstanceInputV3 {
  frame: number;
  seqCounter?: EventSequenceCounterV3;
  parentEvent?: { root: number; parent: number; depth: number } | null;
  actorId: string;
  ownerId: string;
  actorLevel: number;
  isHeroDirectActor?: boolean;
  actionId: string;
  tagProfile: ActionTagProfileV3;
  baseSource:
    | { kind: 'weapon'; handStats: WeaponHandStatsV3; routeCoeff: number }
    | { kind: 'spell'; spellScaleS?: number; element: ElementV3; routeCoeff: number }
    | { kind: 'explicit_vec6'; baseVec: Vec6; routeCoeff?: number };
  effectiveSlvl: number;
  /** Explicit resource-driven base term (multiplied by G per COMBAT.md §3) */
  paidResourceBaseVec?: Vec6;
  paidResources?: Partial<Record<ResourceKindV3, number>>;
  addedDamageEffectiveness: number;
  segmentWeight?: number;
  /** Compiled global + active-hand effects */
  effects: readonly NormalizedEffectV3[];
  /** Optional raw character attributes (Str/Dex/Ene; pass 0/omit for pure unit vectors like D01 with no unlisted bonuses) */
  attributes?: { str?: number; dex?: number; ene?: number };
  subConversion?: SubMasteryConversionConfigV3;
  activeSunders?: Partial<Record<ElementV3, boolean>>;
  /** Actor's personal pierce percentage points [phys, fire, cold, light, poison, magic] */
  actorPersonalPiercePctPts?: Vec6;
  target: TargetDefenseProfileV3;
  conditionContext?: Partial<ConditionEvalContextV3>;
  /** Deterministic roll overrides or RNG callback */
  rolls?: {
    dodgeRoll?: number;
    blockRoll?: number;
    critRoll?: number;
    forceCrit?: boolean;
  };
  /** Explicit base crit chance override (defaults to 0.05 = 5%) */
  baseCritChanceRatio?: number;
  cannotMissOrBlock?: boolean;
}

export interface SingleDamageInstanceResultV3 {
  avoided: 'none' | 'dodge' | 'block';
  baseVecBeforeG: Vec6;
  growthG: number;
  addedFlatMatched: Vec6;
  raw: Vec6;
  conversionStep: ConversionStep3ResultV3;
  converted: Vec6;
  /** Step 3 base exposed to ailments (0 for immune or 0-damage elements; never includes inc/more/crit/res!) */
  ailmentBase: Vec6;
  incSumByElem: Vec6;
  moreMultByElem: Vec6;
  isCrit: boolean;
  critChanceUsed: number;
  critMultiplierUsed: number;
  preMitigation: Vec6;
  resistanceStep: ResistanceStep6ResultV3;
  effective: Vec6;
  effectiveTotal: number;
  actualDealtToTarget: number;
  wardAbsorbed: number;
  lifeDealt: number;
  overkillTotal: number;
  overkillByElem: Vec6;
  immuneBlockedTotal: number;
  isEffectiveHit: boolean;
  targetKilled: boolean;
  usedEffectIds: string[];
  sourceIds: string[];
  events: CombatEventV3[];
}

function effectMatchesDamageComponent(
  eff: NormalizedEffectV3,
  elem: ElementV3,
  profile: ActionTagProfileV3,
  allTagSet: ReadonlySet<string>
): boolean {
  // Check explicit matchTags filter if specified on effect
  for (const mt of eff.matchTags) {
    if (!allTagSet.has(mt) && mt !== elem) return false;
  }

  switch (eff.key) {
    case 'dmg_all':
      return true;
    case 'dmg_phys':
      return elem === 'phys';
    case 'dmg_fire':
      return elem === 'fire';
    case 'dmg_cold':
      return elem === 'cold';
    case 'dmg_light':
      return elem === 'light';
    case 'dmg_poison':
      return elem === 'poison';
    case 'dmg_magic':
      return elem === 'magic';
    case 'dmg_attack':
      return profile.mode === 'attack' || profile.mode === 'counter';
    case 'dmg_spell':
      return profile.mode === 'spell';
    case 'dmg_summon':
      return profile.mode === 'summon';
    case 'dmg_trap':
      return profile.mode === 'trap';
    case 'dmg_construct':
      return profile.mode === 'summon' || profile.mode === 'trap' || allTagSet.has('construct');
    case 'dmg_melee':
      return allTagSet.has('melee');
    case 'dmg_ranged':
      return allTagSet.has('ranged');
    case 'dmg_projectile':
      return allTagSet.has('projectile');
    case 'dmg_aoe':
      return allTagSet.has('aoe');
    case 'dmg_slam':
      return allTagSet.has('slam');
    case 'dmg_whirlwind':
      return allTagSet.has('whirlwind');
    case 'dmg_shield_bash':
      return allTagSet.has('shield_bash');
    case 'dmg_martial':
      return allTagSet.has('martial');
    case 'dmg_shapeshift':
      return allTagSet.has('shapeshift');
    case 'dmg_split':
      return allTagSet.has('split');
    case 'dmg_return':
      return allTagSet.has('return');
    case 'dmg_dot':
      return profile.nature === 'dot';
    case 'dmg_reaction':
      return profile.mode === 'reaction';
    case 'dmg_triggered_spell':
      return allTagSet.has('triggered_spell');
    case 'dmg_low_life':
    case 'dmg_conditional':
      return true;
    default:
      return false;
  }
}

export function evaluateSingleDamageInstanceV3(
  input: SingleDamageInstanceInputV3
): SingleDamageInstanceResultV3 {
  const counter = input.seqCounter ?? { nextSeq: 1 };
  const segWeight = input.segmentWeight ?? 1;
  if (!Number.isFinite(segWeight) || segWeight < 0) {
    throw new Error(`[V3 CombatMath] Invalid segmentWeight: ${String(segWeight)}`);
  }
  if (!Number.isFinite(input.addedDamageEffectiveness) || input.addedDamageEffectiveness < 0) {
    throw new Error(`[V3 CombatMath] Invalid addedDamageEffectiveness: ${String(input.addedDamageEffectiveness)}`);
  }

  const allTagList: string[] = [
    input.tagProfile.mode,
    input.tagProfile.nature,
    ...input.tagProfile.forms,
    ...(input.tagProfile.extraTags || []),
  ];
  const allTagSet = new Set<string>(allTagList);

  const activeHand =
    input.baseSource.kind === 'weapon' ? input.baseSource.handStats.hand : 'main';
  const activeFamily =
    input.baseSource.kind === 'weapon' ? input.baseSource.handStats.familyCode : null;

  const condCtx: ConditionEvalContextV3 = {
    tags: allTagSet,
    hpRatio: input.conditionContext?.hpRatio ?? 1,
    resources: input.conditionContext?.resources ?? {},
    enemyCount: input.conditionContext?.enemyCount ?? 1,
    targetStates: input.conditionContext?.targetStates ?? {},
    isBoss: Boolean(input.target.isBoss),
    isElite: Boolean(input.target.isElite),
    activeHand,
    activeWeaponFamily: activeFamily,
    routeKey: input.conditionContext?.routeKey ?? '',
    mutexNode: input.conditionContext?.mutexNode ?? 'none',
  };

  // Canonical sort of effects by (sourceId, id) to guarantee order independence
  const sortedEffects = [...input.effects].sort((a, b) => {
    const sc = compareCodePointsV3(a.sourceId, b.sourceId);
    return sc !== 0 ? sc : compareCodePointsV3(a.id, b.id);
  });

  // Step 0/2: Attack dodge & block check (spells default cannot miss/block unless tagged)
  const canAvoid =
    !input.cannotMissOrBlock &&
    (input.tagProfile.mode === 'attack' || input.tagProfile.mode === 'counter') &&
    !allTagSet.has('unavoidable');

  if (canAvoid) {
    const effDodge = Math.min(0.60, Math.max(0, input.target.dodgeRatio ?? 0));
    const dodgeRoll = input.rolls?.dodgeRoll ?? 0.999;
    if (effDodge > 0 && dodgeRoll < effDodge) {
      const ev = createCombatEventV3(counter, {
        frame: input.frame,
        root: input.parentEvent?.root,
        parent: input.parentEvent?.parent ?? null,
        depth: input.parentEvent?.depth,
        actor: input.actorId,
        owner: input.ownerId,
        target: input.target.targetId,
        action: input.actionId,
        kind: 'dodge',
        tags: allTagList,
        sourceIds: [],
        paid: input.paidResources,
        flags: ['avoided_by_dodge'],
      });
      const z = zeroVec6();
      return {
        avoided: 'dodge',
        baseVecBeforeG: z,
        growthG: calcSkillGrowthFactorGV3(input.effectiveSlvl),
        addedFlatMatched: z,
        raw: z,
        conversionStep: convertDamageVector6V3(z, []),
        converted: z,
        ailmentBase: z,
        incSumByElem: z,
        moreMultByElem: [1, 1, 1, 1, 1, 1],
        isCrit: false,
        critChanceUsed: 0,
        critMultiplierUsed: 1,
        preMitigation: z,
        resistanceStep: resolveTargetResistanceStep6V3(z, input.target, z),
        effective: z,
        effectiveTotal: 0,
        actualDealtToTarget: 0,
        wardAbsorbed: 0,
        lifeDealt: 0,
        overkillTotal: 0,
        overkillByElem: z,
        immuneBlockedTotal: 0,
        isEffectiveHit: false,
        targetKilled: false,
        usedEffectIds: [],
        sourceIds: [],
        events: [ev],
      };
    }

    const effBlock =
      input.target.hasShield !== false ? Math.min(0.75, Math.max(0, input.target.blockRatio ?? 0)) : 0;
    const blockRoll = input.rolls?.blockRoll ?? 0.999;
    if (effBlock > 0 && blockRoll < effBlock) {
      const ev = createCombatEventV3(counter, {
        frame: input.frame,
        root: input.parentEvent?.root,
        parent: input.parentEvent?.parent ?? null,
        depth: input.parentEvent?.depth,
        actor: input.actorId,
        owner: input.ownerId,
        target: input.target.targetId,
        action: input.actionId,
        kind: 'block',
        tags: allTagList,
        sourceIds: [],
        paid: input.paidResources,
        flags: ['avoided_by_block'],
      });
      const z = zeroVec6();
      return {
        avoided: 'block',
        baseVecBeforeG: z,
        growthG: calcSkillGrowthFactorGV3(input.effectiveSlvl),
        addedFlatMatched: z,
        raw: z,
        conversionStep: convertDamageVector6V3(z, []),
        converted: z,
        ailmentBase: z,
        incSumByElem: z,
        moreMultByElem: [1, 1, 1, 1, 1, 1],
        isCrit: false,
        critChanceUsed: 0,
        critMultiplierUsed: 1,
        preMitigation: z,
        resistanceStep: resolveTargetResistanceStep6V3(z, input.target, z),
        effective: z,
        effectiveTotal: 0,
        actualDealtToTarget: 0,
        wardAbsorbed: 0,
        lifeDealt: 0,
        overkillTotal: 0,
        overkillByElem: z,
        immuneBlockedTotal: 0,
        isEffectiveHit: false,
        targetKilled: false,
        usedEffectIds: [],
        sourceIds: [],
        events: [ev],
      };
    }
  }

  // Step 1 & 2: Base vector * routeCoeff + paidResource * G + matching added flat * effectiveness
  const baseVecBeforeG = zeroVec6();
  if (input.baseSource.kind === 'weapon') {
    const rc = input.baseSource.routeCoeff;
    if (!Number.isFinite(rc) || rc < 0) throw new Error('[V3 CombatMath] Invalid weapon routeCoeff');
    const wVec = computeWeaponHandVectorWV3(input.baseSource.handStats);
    for (let i = 0; i < 6; i++) baseVecBeforeG[i] = wVec[i] * rc;
  } else if (input.baseSource.kind === 'spell') {
    const rc = input.baseSource.routeCoeff;
    if (!Number.isFinite(rc) || rc < 0) throw new Error('[V3 CombatMath] Invalid spell routeCoeff');
    const S = input.baseSource.spellScaleS ?? (20 + 4 * input.actorLevel);
    if (!Number.isFinite(S) || S < 0) throw new Error('[V3 CombatMath] Invalid spell base S');
    baseVecBeforeG[ELEMENT_INDEX_V3[input.baseSource.element]] = S * rc;
  } else {
    const rc = input.baseSource.routeCoeff ?? 1;
    if (!Number.isFinite(rc) || rc < 0) throw new Error('[V3 CombatMath] Invalid explicit routeCoeff');
    for (let i = 0; i < 6; i++) {
      const v = input.baseSource.baseVec[i];
      if (!Number.isFinite(v) || v < 0) throw new Error('[V3 CombatMath] Negative explicit base damage forbidden');
      baseVecBeforeG[i] = v * rc;
    }
  }

  const paidBase = input.paidResourceBaseVec ?? zeroVec6();
  const growthG = calcSkillGrowthFactorGV3(input.effectiveSlvl);

  const usedEffectSet = new Set<string>();
  const usedSourceSet = new Set<string>();
  if (input.baseSource.kind === 'weapon' && input.baseSource.handStats.weaponUid) {
    usedSourceSet.add(input.baseSource.handStats.weaponUid);
  }

  // Path-isolated added flat damage (COMBAT.md §3: 攻击、法术、召唤、机关的专属点伤只入对应路径，通用只入一次)
  const addedFlatMatched = zeroVec6();
  const seenFlatIds = new Set<string>();
  const pathPrefix =
    input.tagProfile.mode === 'attack' || input.tagProfile.mode === 'counter'
      ? 'flat_attack_'
      : input.tagProfile.mode === 'spell'
        ? 'flat_spell_'
        : input.tagProfile.mode === 'summon'
          ? 'flat_summon_'
          : input.tagProfile.mode === 'trap'
            ? 'flat_trap_'
            : null;

  const actorMode = input.tagProfile.mode;
  const activeEffects: NormalizedEffectV3[] = [];
  for (const eff of sortedEffects) {
    // Filter unit-scoped effects so summon/trap/mercenary effects on hero items never leak into hero's direct actions (Q50, BUILDS #21/#28)
    if (actorMode === 'summon') {
      if (eff.scope !== 'summon' && eff.scope !== 'construct' && eff.scope !== 'aura_team' && eff.scope !== 'self') continue;
    } else if (actorMode === 'trap') {
      if (eff.scope !== 'trap' && eff.scope !== 'construct' && eff.scope !== 'aura_team' && eff.scope !== 'self') continue;
    } else if (input.isHeroDirectActor !== false) {
      if (eff.scope !== 'self' && eff.scope !== 'local_weapon' && eff.scope !== 'aura_team') continue;
    }
    // Filter hand-local effects if they came from the non-active hand
    if (eff.scope === 'local_weapon' && eff.originHand && eff.originHand !== 'global' && eff.originHand !== activeHand) {
      continue;
    }
    if (eff.key === 'dmg_low_life' && !(condCtx.hpRatio <= 0.35 + 1e-12)) {
      continue;
    }
    if (!evaluateConditionTreeV3(eff.condition, condCtx)) {
      continue;
    }
    activeEffects.push(eff);
  }

  for (const eff of activeEffects) {
    if (eff.op !== 'flat') continue;
    if (seenFlatIds.has(eff.id)) continue;
    for (let i = 0; i < 6; i++) {
      const el = ELEMENT_ORDER_V3[i];
      const isMatchingPath = pathPrefix !== null && eff.key === `${pathPrefix}${el}`;
      const isGeneric = pathPrefix !== null && input.tagProfile.nature === 'direct' && eff.key === `flat_generic_${el}`;
      if (isMatchingPath || isGeneric) {
        seenFlatIds.add(eff.id);
        usedEffectSet.add(eff.id);
        usedSourceSet.add(eff.sourceId);
        addedFlatMatched[i] += eff.normalizedValue;
      }
    }
  }

  let addedEffMultInc = 0;
  const seenEffMultIds = new Set<string>();
  for (const eff of activeEffects) {
    if (eff.key === 'added_dmg_eff_mult' && eff.op === 'inc' && !seenEffMultIds.has(eff.id)) {
      seenEffMultIds.add(eff.id);
      addedEffMultInc += eff.normalizedValue;
      usedEffectSet.add(eff.id);
      usedSourceSet.add(eff.sourceId);
    }
  }
  const effectiveAddedDamageEff = input.addedDamageEffectiveness * Math.max(0, 1 + addedEffMultInc);

  const raw = zeroVec6();
  for (let i = 0; i < 6; i++) {
    raw[i] =
      ((baseVecBeforeG[i] + (paidBase[i] || 0)) * growthG +
        addedFlatMatched[i] * effectiveAddedDamageEff) *
      segWeight;
  }

  // Step 3: 6-Source Single-Pass Conversion
  const conversionEntries: ConversionSourceEntryV3[] = [];
  for (const eff of activeEffects) {
    if (eff.op === 'convert' && eff.fromElement && eff.toElement) {
      conversionEntries.push({
        effectId: eff.id,
        sourceId: eff.sourceId,
        from: eff.fromElement,
        to: eff.toElement,
        ratio: eff.normalizedValue,
      });
      usedEffectSet.add(eff.id);
      usedSourceSet.add(eff.sourceId);
    }
  }

  const isHeroDirect =
    (input.isHeroDirectActor ?? true) &&
    (input.tagProfile.mode === 'attack' ||
      input.tagProfile.mode === 'counter' ||
      input.tagProfile.mode === 'spell');

  const conversionStep = convertDamageVector6V3(raw, conversionEntries, {
    enabledForActor: isHeroDirect && Boolean(input.subConversion?.enabledForActor ?? true),
    authorized: Boolean(input.subConversion?.authorized),
    targetElement: input.subConversion?.targetElement ?? null,
    secondaryHardPoints: input.subConversion?.secondaryHardPoints ?? 0,
  });

  const converted = conversionStep.converted;

  // Step 4 & 5: Per-component `inc`, grouped `more`, and Crit
  const incSumByElem = zeroVec6();
  const moreMultByElem: Vec6 = [1, 1, 1, 1, 1, 1];

  // Attribute inc: counted at most ONCE per hit on each attribute axis (COMBAT.md §5)
  const attrStr = input.attributes?.str ?? 0;
  const attrDex = input.attributes?.dex ?? 0;
  const attrEne = input.attributes?.ene ?? 0;
  const attrIncBonus =
    ((allTagSet.has('melee') || allTagSet.has('slam')) ? attrStr * 0.004 : 0) +
    ((allTagSet.has('ranged') || allTagSet.has('martial')) ? attrDex * 0.004 : 0) +
    (input.tagProfile.mode === 'spell' ? attrEne * 0.004 : 0);

  for (let i = 0; i < 6; i++) {
    const el = ELEMENT_ORDER_V3[i];
    if (converted[i] <= 0) {
      incSumByElem[i] = 0;
      moreMultByElem[i] = 1;
      continue;
    }
    const seenIncIds = new Set<string>();
    let sumInc = attrIncBonus;
    const moreGroupMax = new Map<string, number>();

    for (const eff of activeEffects) {
      if (eff.op !== 'inc' && eff.op !== 'more') continue;
      if (!effectMatchesDamageComponent(eff, el, input.tagProfile, allTagSet)) continue;
      if (eff.op === 'inc') {
        // Dedup by effectId even if multiple tags matched (COMBAT.md §3: 标签匹配多个仍只取一次同一 effectId)
        if (seenIncIds.has(eff.id)) continue;
        seenIncIds.add(eff.id);
        sumInc += eff.normalizedValue;
        usedEffectSet.add(eff.id);
        usedSourceSet.add(eff.sourceId);
      } else if (eff.op === 'more') {
        const curMax = moreGroupMax.get(eff.group);
        if (curMax === undefined || eff.normalizedValue > curMax) {
          moreGroupMax.set(eff.group, eff.normalizedValue);
        }
        usedEffectSet.add(eff.id);
        usedSourceSet.add(eff.sourceId);
      }
    }

    incSumByElem[i] = sumInc;
    let prodMore = 1;
    for (const gMax of moreGroupMax.values()) {
      prodMore *= Math.max(0, 1 + gMax);
    }
    moreMultByElem[i] = prodMore;
  }

  // Crit resolution (COMBAT.md §2, §5; BUILD_V3_COMBAT.md §5)
  const canCritByRule =
    input.tagProfile.nature === 'direct' &&
    input.tagProfile.mode !== 'reaction' &&
    input.tagProfile.mode !== 'reflect';

  let zeroCrit = false;
  let bonusCritChance = 0;
  let explicitCritCap = 0.75;
  let bonusCritDmg = 0;
  const seenCritIds = new Set<string>();

  for (const eff of activeEffects) {
    if (seenCritIds.has(eff.id)) continue;
    if (eff.key === 'zero_crit' && eff.op === 'grant' && eff.normalizedValue > 0) {
      zeroCrit = true;
      seenCritIds.add(eff.id);
      usedEffectSet.add(eff.id);
      usedSourceSet.add(eff.sourceId);
    } else if (eff.key === 'crit_chance') {
      if (eff.op === 'cap') {
        seenCritIds.add(eff.id);
        explicitCritCap = Math.min(1.0, Math.max(explicitCritCap, eff.normalizedValue));
      } else if (eff.op === 'flat' || eff.op === 'inc') {
        seenCritIds.add(eff.id);
        bonusCritChance += eff.normalizedValue;
      } else {
        continue;
      }
      usedEffectSet.add(eff.id);
      usedSourceSet.add(eff.sourceId);
    } else if (eff.key === 'crit_damage' && (eff.op === 'flat' || eff.op === 'inc')) {
      seenCritIds.add(eff.id);
      bonusCritDmg += eff.normalizedValue;
      usedEffectSet.add(eff.id);
      usedSourceSet.add(eff.sourceId);
    }
  }

  const baseCrit = input.baseCritChanceRatio ?? 0.05;
  const critChanceUsed =
    !canCritByRule || zeroCrit
      ? 0
      : Math.min(explicitCritCap, Math.max(0, baseCrit + bonusCritChance));

  let isCrit = false;
  if (input.rolls?.forceCrit !== undefined) {
    isCrit = canCritByRule && !zeroCrit && Boolean(input.rolls.forceCrit);
  } else {
    const critRoll = input.rolls?.critRoll ?? 0.999;
    isCrit = critChanceUsed > 0 && critRoll < critChanceUsed;
  }
  const critMultiplierUsed = isCrit ? Math.max(1.0, 1.5 + bonusCritDmg) : 1.0;

  const preMitigation = zeroVec6();
  for (let i = 0; i < 6; i++) {
    preMitigation[i] =
      converted[i] * Math.max(0, 1 + incSumByElem[i]) * moreMultByElem[i] * critMultiplierUsed;
  }

  // Collect actor's personal pierce & sunders from effects if not explicitly provided
  const personalPierce = input.actorPersonalPiercePctPts
    ? cloneVec6(input.actorPersonalPiercePctPts)
    : zeroVec6();
  const activeSunders: Partial<Record<ElementV3, boolean>> = { ...(input.activeSunders || {}) };

  const needPierceFromEffects = !input.actorPersonalPiercePctPts;
  const needSunderFromEffects = input.activeSunders === undefined;
  {
    const seenPierceIds = new Set<string>();
    const seenSunderIds = new Set<string>();
    for (const eff of activeEffects) {
      const isDynamicHitCondition = eff.condition.kind !== 'always' && eff.condition.kind !== 'route_is';
      for (let i = 0; i < 6; i++) {
        const el = ELEMENT_ORDER_V3[i];
        if (
          (needPierceFromEffects || isDynamicHitCondition) &&
          eff.key === `pierce_${el}` &&
          eff.op === 'flat' &&
          !seenPierceIds.has(eff.id)
        ) {
          seenPierceIds.add(eff.id);
          personalPierce[i] += eff.unit === 'pct_point' || eff.unit === 'ratio' ? eff.normalizedValue * 100 : eff.rawValue;
          usedEffectSet.add(eff.id);
          usedSourceSet.add(eff.sourceId);
        } else if (
          needSunderFromEffects &&
          eff.key === `sunder_${el}` &&
          eff.op === 'grant' &&
          eff.normalizedValue > 0 &&
          !seenSunderIds.has(eff.id)
        ) {
          seenSunderIds.add(eff.id);
          activeSunders[el] = true;
          usedEffectSet.add(eff.id);
          usedSourceSet.add(eff.sourceId);
        }
      }
    }
  }

  // Step 6: Resistance, Immunity, Sunder, Strip & Pierce
  const resistanceStep = resolveTargetResistanceStep6V3(
    preMitigation,
    input.target,
    personalPierce,
    activeSunders,
    input.actorLevel
  );

  const effective = resistanceStep.postMitigation;
  const effectiveTotal = sumVec6(effective);
  const immuneBlockedTotal = sumVec6(resistanceStep.immuneBlocked);

  // Step 7: Ailment base from Step 3 `converted` (non-immune positive-damage elements only! COMBAT.md §异常)
  const ailmentBase = zeroVec6();
  for (let i = 0; i < 6; i++) {
    if (!resistanceStep.isImmune[i] && effective[i] > 0) {
      ailmentBase[i] = converted[i];
    }
  }

  // Target ward + life deduction & overkill proportional split (COMBAT.md §2, §7)
  const targetWard = Math.max(0, input.target.currentWard ?? 0);
  const targetLife = Math.max(0, input.target.currentLife);
  const totalCapacity = targetWard + targetLife;
  const actualDealtToTarget = Math.min(totalCapacity, effectiveTotal);
  const wardAbsorbed = Math.min(targetWard, effectiveTotal);
  const lifeDealt = Math.max(0, actualDealtToTarget - wardAbsorbed);
  const overkillTotal = Math.max(0, effectiveTotal - actualDealtToTarget);
  const overkillByElem = zeroVec6();
  if (overkillTotal > 0 && effectiveTotal > 0) {
    for (let i = 0; i < 6; i++) {
      overkillByElem[i] = overkillTotal * (effective[i] / effectiveTotal);
    }
  }

  const isEffectiveHit = input.tagProfile.nature === 'direct' && actualDealtToTarget > 0;
  const targetKilled = targetLife > 0 && lifeDealt >= targetLife - 1e-12;

  const usedEffectIds = Array.from(usedEffectSet).sort(compareCodePointsV3);
  const sourceIds = Array.from(usedSourceSet).sort(compareCodePointsV3);

  const hitFlags: string[] = [];
  if (isEffectiveHit) hitFlags.push('effective_hit');
  if (isCrit) hitFlags.push('crit');
  if (immuneBlockedTotal > 0 && effectiveTotal === 0) hitFlags.push('fully_immune');
  if (targetKilled) hitFlags.push('lethal');

  const events: CombatEventV3[] = [];
  const hitEvent = createCombatEventV3(counter, {
    frame: input.frame,
    root: input.parentEvent?.root,
    parent: input.parentEvent?.parent ?? null,
    depth: input.parentEvent?.depth,
    actor: input.actorId,
    owner: input.ownerId,
    target: input.target.targetId,
    action: input.actionId,
    kind: input.tagProfile.nature === 'dot' ? 'dot_tick' : (
      input.tagProfile.mode === 'reaction' ? 'reaction' : (
        input.tagProfile.mode === 'reflect' ? 'reflect' : 'hit'
      )
    ),
    tags: allTagList,
    sourceIds,
    raw,
    converted,
    effective,
    paid: input.paidResources,
    flags: hitFlags,
  });
  events.push(hitEvent);

  if (isCrit && isEffectiveHit) {
    events.push(
      createCombatEventV3(counter, {
        frame: input.frame,
        root: hitEvent.root,
        parent: hitEvent.seq,
        depth: hitEvent.depth + 1,
        actor: input.actorId,
        owner: input.ownerId,
        target: input.target.targetId,
        action: input.actionId,
        kind: 'crit',
        tags: allTagList,
        sourceIds,
        flags: ['crit_confirmed'],
      })
    );
  }

  if (targetKilled) {
    events.push(
      createCombatEventV3(counter, {
        frame: input.frame,
        root: hitEvent.root,
        parent: hitEvent.seq,
        depth: hitEvent.depth + 1,
        actor: input.target.targetId,
        owner: input.ownerId,
        target: input.target.targetId,
        action: input.actionId,
        kind: 'death',
        tags: ['lethal_settlement'],
        sourceIds,
        flags: ['first_death_reward_eligible'],
      })
    );
  }

  return {
    avoided: 'none',
    baseVecBeforeG,
    growthG,
    addedFlatMatched,
    raw,
    conversionStep,
    converted,
    ailmentBase,
    incSumByElem,
    moreMultByElem,
    isCrit,
    critChanceUsed,
    critMultiplierUsed,
    preMitigation,
    resistanceStep,
    effective,
    effectiveTotal,
    actualDealtToTarget,
    wardAbsorbed,
    lifeDealt,
    overkillTotal,
    overkillByElem,
    immuneBlockedTotal,
    isEffectiveHit,
    targetKilled,
    usedEffectIds,
    sourceIds,
    events,
  };
}

export interface SummonShareUnitV3 {
  unitId: string;
  currentLife: number;
  shareRatio: number;
}

export interface IncomingPlayerDamageResultV3 {
  incomingPostResArmor: number;
  sharedToSummons: number;
  summonLifeAfter: Record<string, number>;
  wardAbsorbed: number;
  manaShieldAbsorbed: number;
  manaConsumed: number;
  lifeLost: number;
  remainingWard: number;
  remainingMana: number;
  remainingLife: number;
  playerDied: boolean;
  /** Taking damage or Mana Shield absorption is NOT a `resource_paid` event! (COMBAT.md §速度 & D11) */
  resourcePaidEventsEmitted: 0;
}

/**
 * Player incoming post-mitigation damage distribution per COMBAT.md §速度、资源和生存 & D11:
 * Order: Res/Armor (already applied) -> Summon Sharing (total <= 30%, alive units down to 1 HP, excess returned)
 *        -> Ward/Shield -> Mana Shield (default 40% of remaining, 1 mana : 1 dmg, shortfall penetrates) -> Life.
 * Never triggers `resource_paid` events!
 */
export function resolveIncomingPlayerDamageV3(params: {
  postMitigationDamage: number;
  currentLife: number;
  currentWard: number;
  currentMana: number;
  manaShieldEnabled: boolean;
  manaShieldRatio?: number;
  summonShares?: readonly SummonShareUnitV3[];
}): IncomingPlayerDamageResultV3 {
  if (!Number.isFinite(params.postMitigationDamage) || params.postMitigationDamage < 0) {
    throw new Error('[V3 PlayerDefense] Invalid postMitigationDamage');
  }
  let rem = params.postMitigationDamage;
  let sharedToSummons = 0;
  const summonLifeAfter: Record<string, number> = {};

  if (params.summonShares && params.summonShares.length > 0 && rem > 0) {
    const aliveUnits = params.summonShares.filter(u => u.currentLife > 1 && u.shareRatio > 0);
    for (const u of params.summonShares) {
      summonLifeAfter[u.unitId] = u.currentLife;
    }
    const rawShareSum = aliveUnits.reduce((s, u) => s + u.shareRatio, 0);
    if (rawShareSum > 0) {
      const cappedShareTotal = Math.min(0.30, rawShareSum);
      const scale = cappedShareTotal / rawShareSum;
      for (const u of aliveUnits) {
        const wanted = params.postMitigationDamage * u.shareRatio * scale;
        const maxCanTake = Math.max(0, u.currentLife - 1);
        const taken = Math.min(wanted, maxCanTake);
        summonLifeAfter[u.unitId] = u.currentLife - taken;
        sharedToSummons += taken;
      }
      rem = Math.max(0, rem - sharedToSummons);
    }
  }

  // Ward / Shield
  const curWard = Math.max(0, params.currentWard);
  const wardAbsorbed = Math.min(curWard, rem);
  const remainingWard = curWard - wardAbsorbed;
  rem -= wardAbsorbed;

  // Mana Shield (default 40% of remaining, 1 mana = 1 damage, shortfall penetrates to life)
  const curMana = Math.max(0, params.currentMana);
  let manaShieldAbsorbed = 0;
  if (params.manaShieldEnabled && rem > 0 && curMana > 0) {
    const ratio = Math.min(1, Math.max(0, params.manaShieldRatio ?? 0.40));
    const wantedManaAbsorb = rem * ratio;
    manaShieldAbsorbed = Math.min(curMana, wantedManaAbsorb);
    rem -= manaShieldAbsorbed;
  }
  const remainingMana = curMana - manaShieldAbsorbed;

  // Life
  const lifeLost = rem;
  const remainingLife = params.currentLife - lifeLost;
  const playerDied = remainingLife <= 0;

  return {
    incomingPostResArmor: params.postMitigationDamage,
    sharedToSummons,
    summonLifeAfter,
    wardAbsorbed,
    manaShieldAbsorbed,
    manaConsumed: manaShieldAbsorbed,
    lifeLost,
    remainingWard,
    remainingMana,
    remainingLife: Math.max(0, remainingLife),
    playerDied,
    resourcePaidEventsEmitted: 0,
  };
}

export type DifficultyTierLeechV3 = 'normal' | 'nightmare' | 'hell' | 'torment';

export function getDifficultyLeechFactorV3(diff: DifficultyTierLeechV3): number {
  if (diff === 'normal') return 1.0;
  if (diff === 'nightmare') return 0.5;
  return 0.25;
}

/**
 * Leech & Life-on-Hit recovery per BUILD_V3_COMBAT.md §Q54 & COMBAT.md §速度 & D07:
 * - Conversion does NOT change attack leech attribution! (Cold-converted bow attack uses attackLeechRatio, NEVER spellLeechRatio!)
 * - Scales by actual life damage dealt * ratio * difficulty factor (1 / 0.5 / 0.25)
 * - 25F sliding window capped at 20% of maxLife; bleed anti-heal multiplies final by 0.7
 */
export function resolveHitLeechAndRecoveryV3(params: {
  mode: ActionTagProfileV3['mode'];
  nature: ActionTagProfileV3['nature'];
  actualLifeDamageDealt: number;
  /** Whether the direct hit dealt positive life OR ward damage (defaults to actualLifeDamageDealt > 0) */
  isEffectiveHit?: boolean;
  attackLeechRatio: number;
  spellLeechRatio: number;
  lifeOnHitFlat?: number;
  addedEffectiveness?: number;
  segmentWeight?: number;
  dotLeechAuthorized?: boolean;
  summonLinkAuthorized?: boolean;
  leechToWardAuthorized?: boolean;
  difficulty: DifficultyTierLeechV3;
  maxLife: number;
  alreadyRecoveredIn25FWindow?: number;
  antiHealActive?: boolean;
}): {
  rawRecovery: number;
  cappedTotalRecovery: number;
  lifeRecovered: number;
  wardRecovered: number;
} {
  const effectiveHit = params.isEffectiveHit ?? params.actualLifeDamageDealt > 0;
  if (params.actualLifeDamageDealt <= 0 && (!effectiveHit || (params.lifeOnHitFlat ?? 0) <= 0)) {
    return { rawRecovery: 0, cappedTotalRecovery: 0, lifeRecovered: 0, wardRecovered: 0 };
  }
  const diffMult = getDifficultyLeechFactorV3(params.difficulty);
  let rawLeech = 0;

  if (params.nature === 'direct') {
    if (params.mode === 'attack' || params.mode === 'counter') {
      rawLeech += params.actualLifeDamageDealt * Math.max(0, params.attackLeechRatio) * diffMult;
    } else if (params.mode === 'spell') {
      rawLeech += params.actualLifeDamageDealt * Math.max(0, params.spellLeechRatio) * diffMult;
    } else if (params.mode === 'summon' && params.summonLinkAuthorized) {
      rawLeech += params.actualLifeDamageDealt * 0.02;
    }
    if (effectiveHit && (params.lifeOnHitFlat ?? 0) > 0) {
      const eff = Math.min(1, Math.max(0, (params.addedEffectiveness ?? 1) * (params.segmentWeight ?? 1)));
      rawLeech += (params.lifeOnHitFlat || 0) * eff;
    }
  } else if (params.nature === 'dot' && params.dotLeechAuthorized) {
    rawLeech += params.actualLifeDamageDealt * 0.02;
  }

  const windowCap = Math.max(0, params.maxLife * 0.20);
  const usedWindow = Math.max(0, params.alreadyRecoveredIn25FWindow ?? 0);
  const remainingWindow = Math.max(0, windowCap - usedWindow);
  let allowed = Math.min(rawLeech, remainingWindow);
  if (params.antiHealActive) {
    allowed *= 0.7;
  }

  if (params.leechToWardAuthorized) {
    const half = allowed * 0.5;
    return {
      rawRecovery: rawLeech,
      cappedTotalRecovery: allowed,
      lifeRecovered: half,
      wardRecovered: half,
    };
  }

  return {
    rawRecovery: rawLeech,
    cappedTotalRecovery: allowed,
    lifeRecovered: allowed,
    wardRecovered: 0,
  };
}
