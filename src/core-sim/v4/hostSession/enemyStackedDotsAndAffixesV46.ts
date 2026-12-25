/**
 * PerpetualDusk V4.6 (M01) · Bounded 4-Kind Stacked Cross-Wave DoTs, Shield/Action-State Mitigation
 * & Phased Threat Switches (Pure Zero-DOM).
 */

import {
  ELEMENT_INDEX_V4,
  V4_ELEMENTS,
  type DifficultyTierV4,
  type ElementV4,
  type Vec6,
} from '../contracts/index.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import {
  clampNumV42,
  type ActiveDotStateV42,
  type DotKindV42,
  type DotTickEventV42,
  type EnemyStatusRuntimeStateV42,
  type HeroStatusDefenseInputV42,
  type HeroStatusModifiersV42,
  type LethalStatusAttributionV46,
  type StackedDotEntryV46,
} from './monsterEcologyAndResistV42.js';

export interface ThreatPressureConfigV46 {
  readonly enableStackedDots: boolean;
  readonly enableReworkedAffixes: boolean;
  readonly enableFrontlineSplash: boolean;
  readonly enableAvoidanceGraze: boolean;
  readonly splashDirectRatio: number;
  readonly splashStatusCoeff: number;
  readonly grazeStatusCoeff: number;
  readonly grazeDurationScale: number;
  readonly useStressReferenceAtkCurve?: boolean;
}

export const DEFAULT_THREAT_PRESSURE_V46: ThreatPressureConfigV46 = Object.freeze({
  enableStackedDots: true,
  enableReworkedAffixes: true,
  enableFrontlineSplash: true,
  enableAvoidanceGraze: true,
  splashDirectRatio: 0.20,
  splashStatusCoeff: 0.50,
  grazeStatusCoeff: 0.25,
  grazeDurationScale: 0.50,
  useStressReferenceAtkCurve: false,
});

export const STRESS_REFERENCE_THREAT_PRESSURE_V46: ThreatPressureConfigV46 = Object.freeze({
  enableStackedDots: true,
  enableReworkedAffixes: true,
  enableFrontlineSplash: true,
  enableAvoidanceGraze: true,
  splashDirectRatio: 0.35,
  splashStatusCoeff: 0.50,
  grazeStatusCoeff: 0.45,
  grazeDurationScale: 0.50,
  useStressReferenceAtkCurve: true,
});

export function resolveThreatPressureForDifficultyV46(
  difficulty: Exclude<DifficultyTierV4, 'torment'>,
  override?: Partial<ThreatPressureConfigV46>,
): ThreatPressureConfigV46 {
  if (difficulty === 'normal' && !override) {
    return Object.freeze({
      ...DEFAULT_THREAT_PRESSURE_V46,
      enableStackedDots: false,
      enableReworkedAffixes: false,
      enableFrontlineSplash: false,
      enableAvoidanceGraze: false,
    });
  }
  return Object.freeze({ ...DEFAULT_THREAT_PRESSURE_V46, ...(override ?? {}) });
}

export function computeStressReferenceMonsterBaseAtkV46(
  mlvl: number,
  difficulty: Exclude<DifficultyTierV4, 'torment'>,
  tormentTier: 0 | 1 | 2 | 3,
  playersCount: number,
): number {
  const lv = Math.max(1, Math.floor(mlvl));
  const pp = Math.max(1, Math.floor(playersCount || 1));
  const diffMult = difficulty === 'hell' ? 2.15 : difficulty === 'nightmare' ? 1.45 : 1.0;
  const wtMult = difficulty === 'hell' ? ([1.0, 1.22, 1.48, 1.78][tormentTier] ?? 1.0) : 1.0;
  return Math.max(2, (2 + 1.25 * lv + 0.42 * Math.pow(lv, 1.28)) * diffMult * wtMult * (1 + (pp - 1) * 0.06));
}

export interface DotSpecV46 {
  readonly kind: DotKindV42;
  readonly element: ElementV4;
  readonly maxStacks: number;
  readonly intervalFrames: number;
  readonly baseDurationFrames: number;
  readonly damageCoeff: number;
  readonly priorityRank: number;
}

export const DOT_ORDER_V46: readonly DotKindV42[] = Object.freeze(['poison', 'bleed', 'burn', 'frostbite']);

export const DOT_SPECS_V46: Readonly<Record<DotKindV42, DotSpecV46>> = Object.freeze({
  poison: Object.freeze({ kind: 'poison', element: 'poison', maxStacks: 5, intervalFrames: 20, baseDurationFrames: 150, damageCoeff: 0.22, priorityRank: 0 }),
  bleed: Object.freeze({ kind: 'bleed', element: 'phys', maxStacks: 4, intervalFrames: 15, baseDurationFrames: 100, damageCoeff: 0.11, priorityRank: 1 }),
  burn: Object.freeze({ kind: 'burn', element: 'fire', maxStacks: 5, intervalFrames: 12, baseDurationFrames: 100, damageCoeff: 0.13, priorityRank: 2 }),
  frostbite: Object.freeze({ kind: 'frostbite', element: 'cold', maxStacks: 3, intervalFrames: 25, baseDurationFrames: 125, damageCoeff: 0.24, priorityRank: 3 }),
});

export const THREAT_CONSTANTS_V46 = Object.freeze({
  heterogeneousSecondaryStackScale: 0.55,
  globalDotMitigationCap: 0.65,
  dotDurationRedCap: 0.75,
  curseResistCap: 0.70,
  poisonHealPenaltyPerStack: 0.07,
  burnArmorMeltPerStack: 0.07,
  burnShieldDrainMultDefault: 1.25,
  bleedActionStateAmpMult: 1.20,
  frostbiteSlowPerStack: 0.06,
  frostbiteManaPenaltyPerStack: 0.08,
  combinedActionSlowCap: 0.32,
  crossWaveHalfLifeRatio: 0.50,
  crossWaveMinRemainingFrames: 15,
  leBoltDamageCoeff: 0.28,
  leBoltRangedMult: 0.65,
  leBoltIcdFrames: 15,
  leBoltMaxPerFrame: 2,
  feHitBonusFireCoeff: 0.20,
  feDeathDelayFrames: 25,
  feDeathFireCoeff: 0.85,
  feDeathHeroLifeCapRatio: 0.90,
  ceHitBonusColdCoeff: 0.15,
  ceDeathColdCoeff: 0.55,
  ceDeathHeroLifeCapRatio: 0.65,
  teleportHealRatio: 0.12,
  teleportAmbushDmgMult: 1.15,
  teleportIcdFrames: 150,
} as const);

export function countActiveDotsByKindV46(stacks: readonly StackedDotEntryV46[] | undefined): Readonly<Record<DotKindV42, number>> {
  const counts: Record<DotKindV42, number> = { poison: 0, bleed: 0, burn: 0, frostbite: 0 };
  for (const s of stacks ?? []) if (s.remainingFrames > 0) counts[s.kind] += 1;
  return Object.freeze(counts);
}

export function projectSummaryDotsFromStacksV46(
  stacks: readonly StackedDotEntryV46[] | undefined,
): Readonly<Partial<Record<DotKindV42, ActiveDotStateV42>>> {
  const summary: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  if (!stacks?.length) return Object.freeze(summary);
  for (const kind of DOT_ORDER_V46) {
    const active = stacks.filter((s) => s.kind === kind && s.remainingFrames > 0);
    if (!active.length) continue;
    let best = active[0];
    let maxRem = active[0].remainingFrames;
    let minNext = active[0].nextTickInFrames;
    for (const s of active) {
      if (s.rawTickDamage > best.rawTickDamage || (s.rawTickDamage === best.rawTickDamage && s.mountSeq < best.mountSeq)) best = s;
      if (s.remainingFrames > maxRem) maxRem = s.remainingFrames;
      if (s.nextTickInFrames < minNext) minNext = s.nextTickInFrames;
    }
    summary[kind] = Object.freeze({
      kind, remainingFrames: maxRem, nextTickInFrames: minNext,
      rawTickDamage: best.rawTickDamage, attackerLevel: best.attackerLevel, sourceEnemyId: best.sourceEnemyId,
    });
  }
  return Object.freeze(summary);
}

export function computeSameKindStackScaleMapV46(stacks: readonly StackedDotEntryV46[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const kind of DOT_ORDER_V46) {
    const group = stacks.filter((s) => s.kind === kind && s.remainingFrames > 0);
    if (!group.length) continue;
    let strongest = group[0];
    for (let i = 1; i < group.length; i++) {
      const c = group[i];
      if (c.rawTickDamage > strongest.rawTickDamage || (c.rawTickDamage === strongest.rawTickDamage && c.mountSeq < strongest.mountSeq)) {
        strongest = c;
      }
    }
    for (const s of group) {
      map.set(s.mountSeq, s.mountSeq === strongest.mountSeq ? 1.0 : THREAT_CONSTANTS_V46.heterogeneousSecondaryStackScale);
    }
  }
  return map;
}

export function resolveEffectiveDotMitigationV46(defense: HeroStatusDefenseInputV42): number {
  const cap = THREAT_CONSTANTS_V46.globalDotMitigationCap;
  const sum =
    clampNumV42(defense.dotMitigationPct ?? 0, 0, cap) +
    clampNumV42(defense.gearDotMitigationPct ?? 0, 0, cap) +
    clampNumV42(defense.masteryDotMitigationPct ?? 0, 0, cap) +
    clampNumV42(defense.buffDotMitigationPct ?? 0, 0, cap);
  return clampNumV42(sum, 0, cap);
}

export function mountStackedDotEntryV46(params: {
  readonly stacks: readonly StackedDotEntryV46[];
  readonly nextMountSeq: number;
  readonly kind: DotKindV42;
  readonly enemyAtkDmg: number;
  readonly attackerLevel?: number;
  readonly sourceEnemyId: string;
  readonly sourceName?: string;
  readonly durationFramesOverride?: number;
  readonly durationScale?: number;
  readonly rawTickDamageOverride?: number;
  readonly defense?: HeroStatusDefenseInputV42;
}): { readonly stacks: readonly StackedDotEntryV46[]; readonly nextMountSeq: number; readonly mounted: boolean } {
  const spec = DOT_SPECS_V46[params.kind];
  const def = params.defense;
  const durRed = clampNumV42(def?.dotDurationRedByKind?.[params.kind] ?? def?.dotDurationRedPct ?? 0, 0, THREAT_CONSTANTS_V46.dotDurationRedCap);
  const dur = Math.max(1, Math.floor((params.durationFramesOverride ?? spec.baseDurationFrames) * clampNumV42(params.durationScale ?? 1, 0.05, 4) * (1 - durRed)));
  const rawTickDamage = Math.max(0, params.rawTickDamageOverride ?? params.enemyAtkDmg * spec.damageCoeff);
  const maxStacks = Math.max(1, spec.maxStacks + (params.kind === 'bleed' ? Math.floor(def?.maxBleedStacksDelta ?? 0) : 0));
  const active = params.stacks.filter((s) => s.remainingFrames > 0);
  const sameKind = active.filter((s) => s.kind === params.kind);
  const mountSeq = Math.max(1, Math.floor(params.nextMountSeq));
  const mkEntry = (nextTickInFrames: number): StackedDotEntryV46 => Object.freeze({
    kind: params.kind, sourceEnemyId: params.sourceEnemyId, sourceName: params.sourceName ?? params.sourceEnemyId,
    attackerLevel: Math.max(1, Math.floor(params.attackerLevel ?? 1)), mountSeq, rawTickDamage,
    remainingFrames: dur, nextTickInFrames: Math.max(1, Math.floor(nextTickInFrames)),
  });

  if (sameKind.length < maxStacks) {
    return { stacks: Object.freeze([...active, mkEntry(spec.intervalFrames)]), nextMountSeq: mountSeq + 1, mounted: true };
  }
  let weakest = sameKind[0];
  for (let i = 1; i < sameKind.length; i++) {
    const c = sameKind[i];
    const weaker = c.rawTickDamage < weakest.rawTickDamage ||
      (c.rawTickDamage === weakest.rawTickDamage && (c.remainingFrames < weakest.remainingFrames ||
        (c.remainingFrames === weakest.remainingFrames && c.mountSeq < weakest.mountSeq)));
    if (weaker) weakest = c;
  }
  if (rawTickDamage < weakest.rawTickDamage || (rawTickDamage === weakest.rawTickDamage && dur <= weakest.remainingFrames)) {
    return { stacks: Object.freeze(active), nextMountSeq: mountSeq, mounted: false };
  }
  const phase = Math.max(1, Math.min(weakest.nextTickInFrames, spec.intervalFrames));
  return {
    stacks: Object.freeze(active.map((s) => (s.mountSeq === weakest.mountSeq ? mkEntry(phase) : s))),
    nextMountSeq: mountSeq + 1,
    mounted: true,
  };
}

export function cleanseStackedDotsByKindV46(
  stacks: readonly StackedDotEntryV46[],
  kind: DotKindV42,
  count: number,
): { readonly stacks: readonly StackedDotEntryV46[]; readonly removed: readonly StackedDotEntryV46[] } {
  const limit = Math.max(0, Math.floor(count));
  if (limit <= 0 || !stacks.length) return { stacks, removed: Object.freeze([]) };
  const cands = stacks.filter((s) => s.kind === kind && s.remainingFrames > 0)
    .sort((a, b) => (b.rawTickDamage !== a.rawTickDamage ? b.rawTickDamage - a.rawTickDamage : a.mountSeq - b.mountSeq));
  const picked = cands.slice(0, limit);
  if (!picked.length) return { stacks, removed: Object.freeze([]) };
  const seqs = new Set(picked.map((s) => s.mountSeq));
  return { stacks: Object.freeze(stacks.filter((s) => s.remainingFrames > 0 && !seqs.has(s.mountSeq))), removed: Object.freeze(picked) };
}

export function cleanseUniversalMostDangerousDotsV46(
  stacks: readonly StackedDotEntryV46[],
  count: number,
): { readonly stacks: readonly StackedDotEntryV46[]; readonly removed: readonly StackedDotEntryV46[] } {
  const limit = Math.max(0, Math.floor(count));
  let cur = stacks.filter((s) => s.remainingFrames > 0);
  const removed: StackedDotEntryV46[] = [];
  for (let step = 0; step < limit && cur.length > 0; step++) {
    const scaleMap = computeSameKindStackScaleMapV46(cur);
    let best = cur[0];
    let bestDps = -1;
    for (const s of cur) {
      const spec = DOT_SPECS_V46[s.kind];
      const dps = (s.rawTickDamage * (scaleMap.get(s.mountSeq) ?? 0.55) * 25) / spec.intervalFrames;
      if (bestDps < 0 || dps - bestDps > 1e-9) { best = s; bestDps = dps; continue; }
      if (Math.abs(dps - bestDps) <= 1e-9) {
        const rA = spec.priorityRank;
        const rB = DOT_SPECS_V46[best.kind].priorityRank;
        if (rA < rB || (rA === rB && s.mountSeq < best.mountSeq)) { best = s; bestDps = dps; }
      }
    }
    removed.push(best);
    cur = cur.filter((s) => s.mountSeq !== best.mountSeq);
  }
  return { stacks: Object.freeze(cur), removed: Object.freeze(removed) };
}

export function absorbHeroDamageThroughShieldsV46(params: {
  readonly mitigatedDamage: number;
  readonly isBurn: boolean;
  readonly burnShieldDrainMult?: number;
  readonly heroHp: number;
  readonly heroShield: number;
  readonly heroMana: number;
  readonly manaShieldRatio?: number;
  readonly manaTacticalFloor?: number;
}) {
  let rem = Math.max(0, params.mitigatedDamage);
  const curHp = Math.max(0, params.heroHp);
  const curShield = Math.max(0, params.heroShield);
  const curMana = Math.max(0, params.heroMana);
  if (rem <= 0 || curHp <= 0) {
    return { nextHp: curHp, nextShield: curShield, nextMana: curMana, shieldAbsorbed: 0, manaAbsorbed: 0, lifeLost: 0 };
  }
  const shMult = params.isBurn ? Math.max(1, params.burnShieldDrainMult ?? THREAT_CONSTANTS_V46.burnShieldDrainMultDefault) : 1;
  const shieldAbsorbed = curShield > 0 ? Math.min(rem, curShield / shMult) : 0;
  const nextShield = Math.max(0, curShield - shieldAbsorbed * shMult);
  rem = Math.max(0, rem - shieldAbsorbed);
  const msRatio = clampNumV42(params.manaShieldRatio ?? 0, 0, 0.75);
  const availMana = Math.max(0, curMana - Math.max(0, params.manaTacticalFloor ?? 0));
  const manaAbsorbed = rem > 0 && msRatio > 0 && availMana > 0 ? Math.min(availMana, rem * msRatio) : 0;
  const nextMana = Math.max(0, curMana - manaAbsorbed);
  rem = Math.max(0, rem - manaAbsorbed);
  return { nextHp: Math.max(0, curHp - rem), nextShield, nextMana, shieldAbsorbed, manaAbsorbed, lifeLost: Math.min(curHp, rem) };
}

export function mitigateHeroHitOrDotElementV46(params: {
  readonly element: ElementV4;
  readonly rawDamage: number;
  readonly attackerLevel: number;
  readonly defense: HeroStatusDefenseInputV42;
  readonly mods: HeroStatusModifiersV42;
  readonly bypassArmor: boolean;
  readonly applyDotMitigation: boolean;
}): number {
  if (params.rawDamage <= 0) return 0;
  const preMit: number[] = [0, 0, 0, 0, 0, 0];
  preMit[ELEMENT_INDEX_V4[params.element]] = params.rawDamage;
  const realCaps = params.defense.maxResCaps ?? ([75, 75, 75, 75, 75, 75] as Vec6);
  const clampedCaps = V4_ELEMENTS.map((_, i) => clampNumV42(realCaps[i] ?? 75, -100, i === 0 ? 50 : 95)) as unknown as Vec6;
  const baseOut = resolveResistancesAndArmorV4({
    attackerLevel: Math.max(1, params.attackerLevel),
    preMitByElement: preMit as unknown as Vec6,
    target: {
      isMonster: false, resistances: params.mods.effectiveResistances, playerMaxResCaps: clampedCaps,
      armor: params.bypassArmor ? 0 : (params.mods.effectiveArmor ?? params.defense.armor ?? 0),
      physDr: params.mods.physDr, genericDr: params.defense.genericDr ?? 0,
      vulnerabilityByElement: [params.mods.physVulnerability, 0, 0, 0, 0, 0],
      currentLife: 0, currentShield: 0, currentMana: 0,
    },
  }).totalMitigatedDamage;
  return params.applyDotMitigation ? baseOut * (1 - (params.mods.effectiveDotMitigation ?? resolveEffectiveDotMitigationV46(params.defense))) : baseOut;
}

function stepMercStackedDotsOnlyV46(
  mercStacks: readonly StackedDotEntryV46[],
  initHp: number,
  mercPhysDr?: number,
  mercResistances?: Vec6,
): { readonly nextMercStacks: readonly StackedDotEntryV46[]; readonly mercHp: number } {
  let mercHp = Math.max(0, initHp);
  const active = mercStacks.filter((s) => s.remainingFrames > 0);
  if (mercHp <= 0 || !active.length) return { nextMercStacks: Object.freeze([]), mercHp };
  const scales = computeSameKindStackScaleMapV46(active);
  const mRes = mercResistances ?? ([0, 50, 50, 50, 50, 50] as Vec6);
  const mPhysDr = clampNumV42(mercPhysDr ?? 0, 0, 0.5);
  const nextList: StackedDotEntryV46[] = [];
  for (const kind of DOT_ORDER_V46) {
    const spec = DOT_SPECS_V46[kind];
    for (const entry of active.filter((s) => s.kind === kind).sort((a, b) => a.mountSeq - b.mountSeq)) {
      if (mercHp <= 0) break;
      const remAfter = entry.remainingFrames - 1;
      let nextTickIn = entry.nextTickInFrames - 1;
      if (nextTickIn <= 0) {
        const sc = scales.get(entry.mountSeq) ?? 0.55;
        const elIdx = ELEMENT_INDEX_V4[spec.element];
        const resF = elIdx === 0 ? 1 - mPhysDr : 1 - clampNumV42(mRes[elIdx] ?? 0, -100, 90) / 100;
        mercHp = Math.max(0, mercHp - entry.rawTickDamage * sc * Math.max(0.05, resF));
        nextTickIn = spec.intervalFrames;
      }
      if (remAfter > 0 && mercHp > 0) nextList.push(Object.freeze({ ...entry, remainingFrames: remAfter, nextTickInFrames: nextTickIn }));
    }
  }
  return { nextMercStacks: Object.freeze(mercHp > 0 ? nextList : []), mercHp };
}

export function stepStackedHeroAndMercDotsV46(params: {
  readonly frame: number;
  readonly heroStacks: readonly StackedDotEntryV46[];
  readonly mercStacks: readonly StackedDotEntryV46[];
  readonly heroHp: number;
  readonly heroShield: number;
  readonly heroMana: number;
  readonly mercHp?: number;
  readonly mercPhysDr?: number;
  readonly mercResistances?: Vec6;
  readonly isHeroAttacking?: boolean;
  readonly heroDefense: HeroStatusDefenseInputV42;
  readonly mods: HeroStatusModifiersV42;
}) {
  let heroHp = Math.max(0, params.heroHp);
  let heroShield = Math.max(0, params.heroShield);
  let heroMana = Math.max(0, params.heroMana);
  const dotTicks: DotTickEventV42[] = [];
  let lethalAttribution: LethalStatusAttributionV46 | null = null;
  const activeHero = params.heroStacks.filter((s) => s.remainingFrames > 0);
  const scaleMap = computeSameKindStackScaleMapV46(activeHero);
  const nextHeroList: StackedDotEntryV46[] = [];

  for (const kind of DOT_ORDER_V46) {
    const spec = DOT_SPECS_V46[kind];
    for (const entry of activeHero.filter((s) => s.kind === kind).sort((a, b) => a.mountSeq - b.mountSeq)) {
      if (heroHp <= 0) break;
      const remAfter = entry.remainingFrames - 1;
      let nextTickIn = entry.nextTickInFrames - 1;
      if (nextTickIn <= 0) {
        const stackScale = scaleMap.get(entry.mountSeq) ?? 0.55;
        const amp = kind === 'bleed' && params.isHeroAttacking && heroShield <= 0 && !params.heroDefense.bleedActionAmpImmune
          ? THREAT_CONSTANTS_V46.bleedActionStateAmpMult : 1.0;
        const effRaw = entry.rawTickDamage * stackScale * amp;
        const mitigated = mitigateHeroHitOrDotElementV46({
          element: spec.element, rawDamage: effRaw, attackerLevel: entry.attackerLevel,
          defense: params.heroDefense, mods: params.mods, bypassArmor: true, applyDotMitigation: true,
        });
        const abs = absorbHeroDamageThroughShieldsV46({
          mitigatedDamage: mitigated, isBurn: kind === 'burn', burnShieldDrainMult: params.heroDefense.burnShieldDrainMult,
          heroHp, heroShield, heroMana, manaShieldRatio: params.heroDefense.manaShieldRatio, manaTacticalFloor: params.heroDefense.manaTacticalFloor,
        });
        heroHp = abs.nextHp; heroShield = abs.nextShield; heroMana = abs.nextMana;
        dotTicks.push(Object.freeze({
          frame: params.frame, kind, element: spec.element, rawDamage: effRaw, mitigatedDamage: mitigated,
          mountSeq: entry.mountSeq, sourceEnemyId: entry.sourceEnemyId, sourceName: entry.sourceName,
          stackScale, shieldAbsorbed: abs.shieldAbsorbed, manaAbsorbed: abs.manaAbsorbed, lifeLost: abs.lifeLost,
        }));
        if (heroHp <= 0) {
          lethalAttribution = Object.freeze({
            frame: params.frame, causeKind: 'dot_tick', dotKind: kind, element: spec.element,
            sourceEnemyId: entry.sourceEnemyId, sourceName: entry.sourceName, lifeLost: abs.lifeLost,
          });
          break;
        }
        nextTickIn = spec.intervalFrames;
      }
      if (remAfter > 0 && heroHp > 0) nextHeroList.push(Object.freeze({ ...entry, remainingFrames: remAfter, nextTickInFrames: nextTickIn }));
    }
    if (heroHp <= 0) break;
  }
  const mercOut = stepMercStackedDotsOnlyV46(params.mercStacks, params.mercHp ?? 0, params.mercPhysDr, params.mercResistances);
  return {
    nextHeroStacks: Object.freeze(heroHp > 0 ? nextHeroList : []), nextMercStacks: mercOut.nextMercStacks,
    heroHp, heroShield, heroMana, mercHp: mercOut.mercHp, dotTicks: Object.freeze(dotTicks), lethalAttribution,
  };
}

export function transitionStatusAcrossContinuousWaveV46(
  state: EnemyStatusRuntimeStateV42,
  options: { readonly preserveHeroWard?: boolean; readonly extraHeroCleanseCount?: number; readonly extraMercCleanseCount?: number } = {},
): EnemyStatusRuntimeStateV42 {
  if (!state.stackedModeV46) {
    return Object.freeze({
      frame: state.frame, curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }), dots: Object.freeze({}),
      arcaneWardTicks: options.preserveHeroWard ? state.arcaneWardTicks : 0,
      wardCooldownTicks: options.preserveHeroWard ? state.wardCooldownTicks : 0,
      electricThornsIcdByEnemyId: Object.freeze({}),
    });
  }
  const heroCleansed = cleanseUniversalMostDangerousDotsV46(state.dotStacksV46 ?? [], 1 + Math.max(0, Math.floor(options.extraHeroCleanseCount ?? 0))).stacks;
  const mercExtra = Math.max(0, Math.floor(options.extraMercCleanseCount ?? 0));
  const mercCleansed = mercExtra > 0
    ? cleanseUniversalMostDangerousDotsV46(state.mercDotStacksV46 ?? [], mercExtra).stacks
    : (state.mercDotStacksV46 ?? []).filter((s) => s.remainingFrames > 0);
  const halve = (list: readonly StackedDotEntryV46[]) => Object.freeze(
    list.map((s) => ({ s, rem: Math.floor(s.remainingFrames * THREAT_CONSTANTS_V46.crossWaveHalfLifeRatio) }))
      .filter((x) => x.rem >= THREAT_CONSTANTS_V46.crossWaveMinRemainingFrames)
      .map((x) => Object.freeze({ ...x.s, remainingFrames: x.rem, nextTickInFrames: Math.max(1, x.s.nextTickInFrames) })),
  );
  const nextHeroStacks = halve(heroCleansed);
  return Object.freeze({
    ...state, curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }),
    dots: projectSummaryDotsFromStacksV46(nextHeroStacks), dotStacksV46: nextHeroStacks, mercDotStacksV46: halve(mercCleansed),
    pendingDeathEventsV46: Object.freeze([]),
    arcaneWardTicks: options.preserveHeroWard ? state.arcaneWardTicks : 0,
    wardCooldownTicks: options.preserveHeroWard ? state.wardCooldownTicks : 0,
    electricThornsIcdByEnemyId: Object.freeze({}), leBoltIcdByEnemyIdV46: Object.freeze({}), teleportStateByEnemyIdV46: Object.freeze({}),
  });
}
