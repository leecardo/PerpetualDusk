/**
 * PerpetualDusk V4 · 12-Step Direct Hit Resolution Pipeline
 * Multi-component non-merging, deduplicated inc, grouped more, separated attack/spell crit.
 */

import type { BaseKindV4, ConversionEdgeSpecV4, ElementV4, Vec6 } from '../contracts/index.js';
import { ZERO_VEC6 } from '../contracts/index.js';
import { resolveThreeStageConversionV4, type ExtraAddedEdgeSpecV4 } from '../compiler/conversionStages.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { computeGenericAttributeIncV4 } from '../foundation/softCurves.js';
import type { RngFourStreamsStateV4 } from '../contracts/index.js';
import { skillLevelGrowthMultiplierV4 } from '../progression/skillPools.js';
import { resolveIsolatedActionBaseV4, type ActorSourceContextV4 } from './actionBases.js';
import {
  resolveAbsorptionAndLifeChainV4,
  resolveResistancesAndArmorV4,
  type MitigationChainOutcomeV4,
  type TargetDefenseProfileV4,
} from './defenseMitigation.js';

export interface IncModifierV4 {
  readonly effectId: string;
  readonly value: number;
  readonly elements?: readonly ElementV4[];
  readonly requiredTags?: readonly string[];
}

export interface MoreModifierV4 {
  readonly effectId: string;
  readonly moreGroup: string;
  readonly value: number;
  readonly elements?: readonly ElementV4[];
}

export interface DirectHitComponentInputV4 {
  readonly componentId: string;
  readonly baseKind: BaseKindV4;
  readonly activeHand?: 'main' | 'off';
  readonly nativeSpellElement?: ElementV4;
  readonly spellBaseOverride?: number;
  readonly routeMultiplier: number;
  readonly effectiveSkillLevel: number;
  readonly effectiveness: number;
  readonly segmentWeight: number;
  readonly tags: readonly string[];
  readonly addedFlatDamage?: Vec6;
  readonly authorizedPaidFlatDamage?: Vec6;
  readonly conversionEdges?: readonly ConversionEdgeSpecV4[];
  readonly extraAddedEdges?: readonly ExtraAddedEdgeSpecV4[];
}

export interface DirectHit12StepInputV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly actor: ActorSourceContextV4;
  readonly attributes?: Readonly<{ str: number; dex: number; vit: number; ene: number }>;
  readonly actualPaidResource?: number;
  readonly incPerActualPaidUnit?: number;
  readonly components: readonly DirectHitComponentInputV4[];
  readonly incModifiers?: readonly IncModifierV4[];
  readonly moreModifiers?: readonly MoreModifierV4[];
  readonly critChanceBonus?: number;
  readonly critDamageBonus?: number;
  readonly cannotCrit?: boolean;
  readonly forceCritRoll?: boolean;
  readonly rngStreams?: RngFourStreamsStateV4;
  readonly sunderAuthorized?: readonly boolean[];
  readonly sourcePenetration?: Vec6;
  readonly targetResDebuff?: Vec6;
  readonly targetEvasion?: Readonly<{
    readonly dodgeChance?: number;
    readonly shieldBlockChance?: number;
    readonly hasEquippedShield?: boolean;
    readonly weaponParryChance?: number;
    readonly spellDodgeAuthorized?: boolean;
    readonly spellBlockAuthorized?: boolean;
  }>;
  readonly attackLeechRate?: number;
  readonly lifeOnHitFlat?: number;
  readonly target: TargetDefenseProfileV4;
}

export interface DirectHit12StepOutcomeV4 {
  readonly evadedBy: 'none' | 'on_dodge' | 'on_parry' | 'on_block';
  readonly isCrit: boolean;
  readonly isEffectiveHit: boolean;
  readonly unamplifiedConvertedSum: Vec6;
  readonly preMitigationByElement: Vec6;
  readonly mitigation: MitigationChainOutcomeV4 | null;
  readonly lifeRecoveredByLeechAndLoh: number;
  readonly derivedEvents: readonly string[];
  readonly nextRngStreams?: RngFourStreamsStateV4;
}

const ELEMS: readonly ElementV4[] = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'];

function evaluateAvoidanceStep2(
  isSpell: boolean,
  ev: DirectHit12StepInputV4['targetEvasion'],
  rng: RngFourStreamsStateV4 | undefined,
): { readonly evadedBy: 'none' | 'on_dodge' | 'on_parry' | 'on_block'; readonly rng?: RngFourStreamsStateV4 } {
  if (!ev || !rng) return { evadedBy: 'none', rng };
  let curRng = rng;

  const dodgeCap = Math.min(0.6, Math.max(0, ev.dodgeChance ?? 0));
  if (dodgeCap > 0 && (!isSpell || ev.spellDodgeAuthorized)) {
    const r = rollChanceV4(curRng, 'combatHitAndCrit', dodgeCap);
    curRng = r.streams;
    if (r.hit) return { evadedBy: 'on_dodge', rng: curRng };
  }
  const blockCap = ev.hasEquippedShield ? Math.min(0.75, Math.max(0, ev.shieldBlockChance ?? 0)) : 0;
  if (blockCap > 0 && (!isSpell || ev.spellBlockAuthorized)) {
    const r = rollChanceV4(curRng, 'combatHitAndCrit', blockCap);
    curRng = r.streams;
    if (r.hit) return { evadedBy: 'on_block', rng: curRng };
  }
  const parryCap = !isSpell ? Math.min(0.5, Math.max(0, ev.weaponParryChance ?? 0)) : 0;
  if (parryCap > 0) {
    const r = rollChanceV4(curRng, 'combatHitAndCrit', parryCap);
    curRng = r.streams;
    if (r.hit) return { evadedBy: 'on_parry', rng: curRng };
  }
  return { evadedBy: 'none', rng: curRng };
}

function computeComponentPreCritVec(
  comp: DirectHitComponentInputV4,
  input: DirectHit12StepInputV4,
): { readonly bPrime: Vec6; readonly preCrit: Vec6; readonly baseCrit: number } {
  const baseRes = resolveIsolatedActionBaseV4(comp.baseKind, input.actor, {
    activeHand: comp.activeHand,
    nativeSpellElement: comp.nativeSpellElement,
    spellBaseOverride: comp.spellBaseOverride,
  });
  const growth = skillLevelGrowthMultiplierV4(comp.effectiveSkillLevel);
  const added = comp.addedFlatDamage ?? ZERO_VEC6;
  const paidFlat = comp.authorizedPaidFlatDamage ?? ZERO_VEC6;

  const b0Arr = [0, 0, 0, 0, 0, 0];
  for (let e = 0; e < 6; e++) {
    const scaledSkill = (comp.routeMultiplier * baseRes.baseVector[e] + paidFlat[e]) * growth;
    const flatPart = added[e] * comp.effectiveness;
    b0Arr[e] = Math.max(0, (scaledSkill + flatPart) * comp.segmentWeight);
  }

  const conv = resolveThreeStageConversionV4(
    Object.freeze(b0Arr) as Vec6,
    comp.conversionEdges ?? [],
    comp.extraAddedEdges ?? [],
  );

  const attrInc = input.attributes
    ? computeGenericAttributeIncV4(input.attributes, comp.tags).totalAttributeInc
    : 0;
  const paidInc = Math.max(0, input.actualPaidResource ?? 0) * Math.max(0, input.incPerActualPaidUnit ?? 0);

  const preCrit = [0, 0, 0, 0, 0, 0];
  for (let e = 0; e < 6; e++) {
    if (conv.bPrime[e] <= 0) continue;
    const elemName = ELEMS[e];
    const seenEffects = new Set<string>();
    let sumInc = attrInc + paidInc;

    for (const mod of input.incModifiers ?? []) {
      if (seenEffects.has(mod.effectId)) continue;
      if (mod.elements && !mod.elements.includes(elemName)) continue;
      if (mod.requiredTags && !mod.requiredTags.every((t) => comp.tags.includes(t))) continue;
      seenEffects.add(mod.effectId);
      sumInc += mod.value;
    }
    const incMult = Math.max(0, 1 + sumInc);

    const groupMax = new Map<string, number>();
    for (const m of input.moreModifiers ?? []) {
      if (m.elements && !m.elements.includes(elemName)) continue;
      const prev = groupMax.get(m.moreGroup);
      if (prev === undefined || m.value > prev) groupMax.set(m.moreGroup, m.value);
    }
    let moreMult = 1;
    for (const v of groupMax.values()) moreMult *= Math.max(0, 1 + v);

    preCrit[e] = conv.bPrime[e] * incMult * moreMult;
  }

  return { bPrime: conv.bPrime, preCrit: Object.freeze(preCrit) as Vec6, baseCrit: baseRes.baseCritChance };
}

function buildPostMitigationEvents(
  input: DirectHit12StepInputV4,
  mitigation: MitigationChainOutcomeV4,
  isSpell: boolean,
  isCrit: boolean,
): { readonly isEffectiveHit: boolean; readonly lifeRecovered: number; readonly derivedEvents: readonly string[] } {
  const isEffectiveHit = (mitigation.shieldAbsorbed + mitigation.manaShieldAbsorbed + mitigation.actualLifeLost) > 0;
  const firstComp = input.components[0];
  let lifeRecovered = 0;
  if (isEffectiveHit && !isSpell) {
    const leech = mitigation.actualLifeLost * Math.max(0, input.attackLeechRate ?? 0);
    const lohEff = Math.min(1.0, firstComp ? firstComp.effectiveness * firstComp.segmentWeight : 1.0);
    lifeRecovered = leech + Math.max(0, input.lifeOnHitFlat ?? 0) * lohEff;
  } else if (isEffectiveHit && isSpell && mitigation.postResByElement[0] > 0 && mitigation.totalMitigatedDamage > 0) {
    const physShare = Math.min(1, mitigation.postResByElement[0] / mitigation.totalMitigatedDamage);
    const spellScale = physShare * 0.55;
    const leech = mitigation.actualLifeLost * Math.max(0, input.attackLeechRate ?? 0) * spellScale;
    const lohEff = Math.min(1.0, firstComp ? firstComp.effectiveness * firstComp.segmentWeight : 1.0);
    lifeRecovered = leech + Math.max(0, input.lifeOnHitFlat ?? 0) * lohEff * spellScale;
  }
  const derivedEvents: string[] = [];
  if (isEffectiveHit) {
    derivedEvents.push('on_damaged', 'on_effective_hit');
    if (isCrit) derivedEvents.push('on_crit');
    if (mitigation.shieldBroken) derivedEvents.push('on_shield_broken');
    if (mitigation.nextLife <= 0 && input.target.currentLife > 0) derivedEvents.push('on_lethal_kill');
  }
  return { isEffectiveHit, lifeRecovered, derivedEvents };
}

export function resolveDirectHit12StepsV4(input: DirectHit12StepInputV4): DirectHit12StepOutcomeV4 {
  const firstComp = input.components[0];
  const isSpell = firstComp ? firstComp.baseKind === 'S' || firstComp.tags.includes('spell') : false;

  // Step 2: Dodge / Block / Parry
  const avoid = evaluateAvoidanceStep2(isSpell, input.targetEvasion, input.rngStreams);
  if (avoid.evadedBy !== 'none') {
    return {
      evadedBy: avoid.evadedBy,
      isCrit: false,
      isEffectiveHit: false,
      unamplifiedConvertedSum: ZERO_VEC6,
      preMitigationByElement: ZERO_VEC6,
      mitigation: null,
      lifeRecoveredByLeechAndLoh: 0,
      derivedEvents: [avoid.evadedBy],
      nextRngStreams: avoid.rng,
    };
  }

  // Steps 3–6 across isolated components without merging bases
  const sumBPrime = [0, 0, 0, 0, 0, 0];
  const sumPreCrit = [0, 0, 0, 0, 0, 0];
  let primaryBaseCrit = 0.05;

  input.components.forEach((comp, idx) => {
    const res = computeComponentPreCritVec(comp, input);
    if (idx === 0) primaryBaseCrit = res.baseCrit;
    for (let e = 0; e < 6; e++) {
      sumBPrime[e] += res.bPrime[e];
      sumPreCrit[e] += res.preCrit[e];
    }
  });

  // Step 7: Single Crit Roll per segment x target (Unified V4.3 80% Crit Cap)
  let curRng = avoid.rng;
  let isCrit = false;
  if (!input.cannotCrit) {
    if (input.forceCritRoll !== undefined) {
      isCrit = input.forceCritRoll;
    } else if (curRng) {
      const critCap = Math.min(0.80, Math.max(0, primaryBaseCrit + (input.critChanceBonus ?? 0)));
      const r = rollChanceV4(curRng, 'combatHitAndCrit', critCap);
      curRng = r.streams;
      isCrit = r.hit;
    }
  }
  const critMult = isCrit ? Math.max(1.0, 1.5 + (input.critDamageBonus ?? 0)) : 1.0;
  const preMit = Object.freeze(sumPreCrit.map((v) => v * critMult)) as Vec6;

  // Steps 8–10: Resistances, Armor, Guard, Shield, Mana Shield, Life
  const resArmor = resolveResistancesAndArmorV4({
    preMitByElement: preMit,
    attackerLevel: input.actor.level,
    sunderAuthorized: input.sunderAuthorized,
    sourcePenetration: input.sourcePenetration,
    targetResDebuff: input.targetResDebuff,
    target: input.target,
  });
  const mitigation = resolveAbsorptionAndLifeChainV4({
    frame: input.frame,
    eventSeq: input.eventSeq,
    postResByElement: resArmor.postResByElement,
    totalMitigatedDamage: resArmor.totalMitigatedDamage,
    target: input.target,
  });

  const { isEffectiveHit, lifeRecovered, derivedEvents } = buildPostMitigationEvents(input, mitigation, isSpell, isCrit);

  return {
    evadedBy: 'none',
    isCrit,
    isEffectiveHit,
    unamplifiedConvertedSum: Object.freeze(sumBPrime) as Vec6,
    preMitigationByElement: preMit,
    mitigation,
    lifeRecoveredByLeechAndLoh: lifeRecovered,
    derivedEvents,
    nextRngStreams: curRng,
  };
}
