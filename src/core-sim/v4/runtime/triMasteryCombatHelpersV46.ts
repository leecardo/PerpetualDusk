/**
 * PerpetualDusk V4.6 (M03) · Explicit `Raw` Direct-Hit Resolution Helpers for `2c_doom_rupture` & `5c_hymn_crescendo`
 * Guarantees zero double-amplification of `B_S`, `G(slvl)`, `Syn_Q`, `spellAddedFlat`, or `globalIncByElement` (Spec §1.5).
 */

import { ELEMENT_INDEX_V4, V4_ELEMENTS, type BaseKindV4, type ElementV4, type Vec6 } from '../contracts/index.js';
import { resolveIsolatedActionBaseV4 } from '../math/actionBases.js';
import type { IncModifierV4, MoreModifierV4 } from '../math/damagePipeline.js';
import { resolveThreeStageConversionV4 } from '../compiler/conversionStages.js';
import { computeBoundedLiveArmorHitBonusV4 } from '../compiler/transmutationDag.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { record2CDoomTargetSnapshotV46 } from '../masteries/c2_necromancer/curseHex2C.js';
import { evaluate5CTrinityAuraSnapshotV46, read5CHymnQParamsV46 } from '../masteries/c5_paladin/hymnAura5C.js';
import {
  resolveEffectiveHeroLiveArmorV44,
  resolveEnemyVulnerabilityVecV48,
  resolveEnemyTargetResDebuffVecV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import {
  compute5COvercapHolyMultV46,
  resolveActiveHolyAuraBonusFlatV46,
  resolveEnemyHexBrandCapV46,
  resolveEnemyHexSummaryV46,
  trimEnemyHexBrandsToCapV46,
} from '../masteries/triMasteryStatusHelpersV46.js';
import { resolveAbsorptionAndLifeChainV4, resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';

export interface ExplicitRawHitOutcomeV46 {
  readonly isCrit: boolean;
  readonly isEffectiveHit: boolean;
  readonly preMitByElement: Vec6;
  readonly postResByElement: Vec6;
  readonly totalMitigatedDamage: number;
  readonly actualLifeLost: number;
  readonly nextEnemyLife: number;
}

function rollExplicitSpellCritV46(w: SimBattleWorldV4): { readonly isCrit: boolean; readonly critMult: number } {
  const chance = Math.min(0.80, Math.max(0, 0.05 + (w.hero.globalCritChance ?? 0)));
  const r = rollChanceV4(w.rng, 'combatHitAndCrit', chance);
  w.rng = r.streams;
  const critMult = r.hit ? Math.max(1.0, 1.5 + (w.hero.globalCritMultiBonus ?? 0)) : 1.0;
  return { isCrit: r.hit, critMult };
}

function resolvePreMitVecToMitigationV46(
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  preMit: Vec6,
  isCrit: boolean,
): ExplicitRawHitOutcomeV46 {
  const target = {
    isMonster: true,
    resistances: enemy.resistances,
    vulnerabilityByElement: resolveEnemyVulnerabilityVecV48(w.frame, enemy, 'hero'),
    currentShield: 0,
    currentMana: 0,
    currentLife: enemy.life,
  };
  const resArmor = resolveResistancesAndArmorV4({
    preMitByElement: preMit,
    attackerLevel: w.build.level,
    sunderAuthorized: w.hero.sunderAuthorized,
    sourcePenetration: w.hero.sourcePenetration,
    targetResDebuff: resolveEnemyTargetResDebuffVecV44(w.frame, enemy),
    target,
  });
  const absorb = resolveAbsorptionAndLifeChainV4({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    postResByElement: resArmor.postResByElement,
    totalMitigatedDamage: resArmor.totalMitigatedDamage,
    target,
  });
  return {
    isCrit,
    isEffectiveHit: absorb.actualLifeLost > 0,
    preMitByElement: preMit,
    postResByElement: resArmor.postResByElement,
    totalMitigatedDamage: resArmor.totalMitigatedDamage,
    actualLifeLost: absorb.actualLifeLost,
    nextEnemyLife: absorb.nextLife,
  };
}

export function resolveExplicit2CDoomRuptureHitV46(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  enemy: SimEnemyEntityV4,
  segmentWeightScale: number,
): ExplicitRawHitOutcomeV46 {
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const cMax = resolveEnemyHexBrandCapV46(w, pools, enemy);
  const activeBrands = trimEnemyHexBrandsToCapV46(w, enemy, cMax);
  const hex = resolveEnemyHexSummaryV46(w.frame, enemy);
  const fullCharged = hex.count >= cMax && hex.chargeSum >= cMax - 1e-6;
  record2CDoomTargetSnapshotV46(act.rootId, enemy.id, {
    count: hex.count,
    chargeSum: hex.chargeSum,
    fullBrandsAndFullCharge: fullCharged,
  });

  const retainCap = pools.activeBranch === 'R' ? 0.25 : 0.55;
  for (const b of activeBrands) {
    b.charge = Math.min(b.charge, retainCap);
  }

  const slvlQ = Math.max(1, act.effectiveSkillLevel);
  const uLv = pools.slotUnlocked.U ? pools.effectiveSlotLevels.U : 0;
  const magicFlat = w.hero.spellAddedFlat?.[5] ?? 0;
  const magicInc = Math.max(0, w.hero.globalIncByElement?.[5] ?? 0);
  const cursePotMult = 1 + (w.hero.v46Stats?.cursePotencyPct ?? 0);
  const expMult = w.keystoneConfig?.adaptationId === 'exp_2_2C' ? 1.16 : 1.0;
  const awkMult = pools.awakeningUnlocked && hex.count > 0 ? 1 + 0.08 * hex.count : 1.0;
  const baseDefaultQ = 1.45 * pools.pqCrossSynergyMult.Q;
  const passiveAndHostScale = baseDefaultQ > 0 ? Math.max(0.25, act.routeMultiplier / baseDefaultQ) : 1.0;

  const rawMagic =
    (42 + 4.1 * w.build.level + 5.2 * slvlQ + 0.85 * magicFlat) *
    (1 + magicInc) *
    (1 + 0.32 * hex.chargeSum) *
    pools.pqCrossSynergyMult.Q *
    (1 + 0.025 * uLv) *
    cursePotMult *
    expMult *
    awkMult *
    passiveAndHostScale *
    act.segmentWeight *
    segmentWeightScale;

  const edges = [...(w.hero.stage2Conversions ?? []), ...(w.hero.stage3Conversions ?? [])];
  const convVec = edges.length > 0
    ? resolveThreeStageConversionV4([0, 0, 0, 0, 0, rawMagic], edges).bPrime
    : ([0, 0, 0, 0, 0, rawMagic] as Vec6);
  const { isCrit, critMult } = rollExplicitSpellCritV46(w);
  const preMit: Vec6 = [
    convVec[0] * critMult,
    convVec[1] * critMult,
    convVec[2] * critMult,
    convVec[3] * critMult,
    convVec[4] * critMult,
    convVec[5] * critMult,
  ];
  return resolvePreMitVecToMitigationV46(w, enemy, preMit, isCrit);
}

export function resolveExplicit5CHymnCrescendoHitV46(
  w: SimBattleWorldV4,
  act: ActiveActionInstanceV4,
  enemy: SimEnemyEntityV4,
  segmentWeightScale: number,
): ExplicitRawHitOutcomeV46 {
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const qParams = read5CHymnQParamsV46(act.rootId);
  const fbSnap = evaluate5CTrinityAuraSnapshotV46(w, pools);
  const k = qParams?.syllablesConsumed ?? 1;
  const aCnt = qParams?.activeAuraCount ?? fbSnap.auraCount;
  const mAura = qParams?.mAura ?? fbSnap.mAura;
  const nextQ118 = qParams?.nextQ118Mult ?? 1.0;

  const slvlQ = Math.max(1, act.effectiveSkillLevel);
  const perAuraBonus = resolveActiveHolyAuraBonusFlatV46(w, pools);
  const spellFlatFL = (w.hero.spellAddedFlat?.[1] ?? 0) + (w.hero.spellAddedFlat?.[3] ?? 0) + 2 * perAuraBonus;
  const exp5ArmorBonus =
    w.keystoneConfig?.adaptationId === 'exp_5_5C' && aCnt >= 2
      ? computeBoundedLiveArmorHitBonusV4(resolveEffectiveHeroLiveArmorV44(w), 0.16, 160)
      : 0;
  const overMult = compute5COvercapHolyMultV46(w, pools.awakeningUnlocked);
  const baseDefaultQ = 1.45 * pools.pqCrossSynergyMult.Q;
  const passiveAndHostScale = baseDefaultQ > 0 ? Math.max(0.25, act.routeMultiplier / baseDefaultQ) : 1.0;

  const loneFocusMult = w.enemies.filter((e) => e.life > 0).length === 1 ? 1.70 : 0.78;
  const rawHymnTotal =
    loneFocusMult *
    (46 + 4.2 * w.build.level + 5.8 * slvlQ + 0.80 * spellFlatFL + exp5ArmorBonus) *
    (1 + 0.22 * k) *
    (1 + 0.18 * aCnt) *
    pools.pqCrossSynergyMult.Q *
    mAura *
    nextQ118 *
    overMult *
    passiveAndHostScale *
    act.segmentWeight *
    segmentWeightScale;

  const half = rawHymnTotal * 0.5;
  const firePart = half * (1 + Math.max(0, w.hero.globalIncByElement?.[1] ?? 0));
  const lightPart = half * (1 + Math.max(0, w.hero.globalIncByElement?.[3] ?? 0));
  const edges = [...(w.hero.stage2Conversions ?? []), ...(w.hero.stage3Conversions ?? [])];
  const convVec = edges.length > 0
    ? resolveThreeStageConversionV4([0, firePart, 0, lightPart, 0, 0], edges).bPrime
    : ([0, firePart, 0, lightPart, 0, 0] as Vec6);
  const { isCrit, critMult } = rollExplicitSpellCritV46(w);
  const preMit: Vec6 = [
    convVec[0] * critMult,
    convVec[1] * critMult,
    convVec[2] * critMult,
    convVec[3] * critMult,
    convVec[4] * critMult,
    convVec[5] * critMult,
  ];
  return resolvePreMitVecToMitigationV46(w, enemy, preMit, isCrit);
}

export function buildDirectHitModsForWorldV4(w: SimBattleWorldV4) {
  const conversionEdges = [
    ...(w.hero.stage2Conversions ?? []),
    ...(w.hero.stage3Conversions ?? []),
  ];
  const incModifiers: IncModifierV4[] = [];
  if (w.hero.globalIncByElement) {
    for (let i = 0; i < 6; i++) {
      const val = w.hero.globalIncByElement[i] ?? 0;
      if (val !== 0) incModifiers.push({ effectId: `hero_inc_${V4_ELEMENTS[i]}`, value: val, elements: [V4_ELEMENTS[i]] });
    }
  }
  const moreModifiers: MoreModifierV4[] = (w.hero.moreMultipliers ?? [])
    .filter((v) => v !== 0)
    .map((value, idx) => ({ effectId: `hero_more_${idx}`, moreGroup: `hero_grp_${idx}`, value }));
  const fallbackAttrs = w.hero.v41DefenseWired
    ? {
        str: 10 + w.build.allocatedAttributes.str,
        dex: 10 + w.build.allocatedAttributes.dex,
        vit: 10 + w.build.allocatedAttributes.vit,
        ene: 10 + w.build.allocatedAttributes.ene,
      }
    : undefined;
  return {
    conversionEdges: conversionEdges.length > 0 ? conversionEdges : undefined,
    incModifiers: incModifiers.length > 0 ? incModifiers : undefined,
    moreModifiers: moreModifiers.length > 0 ? moreModifiers : undefined,
    attributes: w.hero.finalPermStats ?? fallbackAttrs,
  };
}

export function hitPenetration(
  w: SimBattleWorldV4,
  _enemy: SimEnemyEntityV4,
  bonusPen?: number,
  bonusElem?: ElementV4,
): Vec6 | undefined {
  const pen = w.hero.sourcePenetration;
  const bPen = bonusPen && bonusPen > 0 && bonusElem ? bonusPen : 0;
  if (!bPen) return pen;
  const bIdx = bonusElem ? ELEMENT_INDEX_V4[bonusElem] : -1;
  const add = (i: number) => (pen?.[i] ?? 0) + (i === bIdx ? bPen : 0);
  return [add(0), add(1), add(2), add(3), add(4), add(5)];
}

export function resolveSpellAddedFlatWithManaBurnV44(
  w: SimBattleWorldV4,
  baseKind: BaseKindV4,
  nativeElement: ElementV4,
): Vec6 | undefined {
  if (baseKind !== 'S') return undefined;
  const pct = w.hero.combatEffects?.manaPoolToSpellFlatPct ?? 0;
  const auraFlat = resolveActiveHolyAuraBonusFlatV46(w);
  const rawBase = w.hero.spellAddedFlat;
  const base: Vec6 | undefined = auraFlat > 0
    ? [rawBase?.[0] ?? 0, (rawBase?.[1] ?? 0) + auraFlat, rawBase?.[2] ?? 0, (rawBase?.[3] ?? 0) + auraFlat, rawBase?.[4] ?? 0, rawBase?.[5] ?? 0]
    : rawBase;
  if (pct <= 0 || (w.build.primaryMasteryId !== '1A' && nativeElement !== 'light' && nativeElement !== 'magic')) {
    return base;
  }
  const burnable = Math.max(0, w.hero.mana - w.hero.manaTacticalFloor);
  if (burnable <= 0) return base;
  const bonus = burnable * (pct / 100);
  const idx = ELEMENT_INDEX_V4[nativeElement];
  const cur = base ?? [0, 0, 0, 0, 0, 0];
  return [
    cur[0] + (idx === 0 ? bonus : 0),
    cur[1] + (idx === 1 ? bonus : 0),
    cur[2] + (idx === 2 ? bonus : 0),
    cur[3] + (idx === 3 ? bonus : 0),
    cur[4] + (idx === 4 ? bonus : 0),
    cur[5] + (idx === 5 ? bonus : 0),
  ];
}

export function resolveHandPhysV46(w: SimBattleWorldV4, hand: 'main' | 'off' | undefined): number {
  const h = w.hero;
  return hand === 'off'
    ? h.weaponOffPhys * (1 + Math.max(0, h.weaponOffLocalEd ?? 0)) + (h.weaponOffLocalFlat?.[0] ?? 0)
    : h.weaponMainPhys * (1 + Math.max(0, h.weaponMainLocalEd ?? 0)) + (h.weaponMainLocalFlat?.[0] ?? 0);
}

export function resolveTriggerCarrierBaseV48(
  w: SimBattleWorldV4,
  baseKind: BaseKindV4,
  nativeElement: ElementV4,
  activeHand?: 'main' | 'off',
): number {
  const actor = baseKind === 'S' ? { level: w.build.level } : buildActorContextV4(w);
  const { baseVector } = resolveIsolatedActionBaseV4(baseKind, actor, { activeHand, nativeSpellElement: nativeElement });
  const added = resolveSpellAddedFlatWithManaBurnV44(w, baseKind, nativeElement);
  return baseVector.reduce((sum, n, i) => sum + Math.max(0, n + (added?.[i] ?? 0)), 0);
}

export function buildActorContextV4(w: SimBattleWorldV4) {
  const af = resolveActiveHolyAuraBonusFlatV46(w);
  const addLf = (v?: Vec6): Vec6 | undefined => af > 0
    ? [v?.[0] ?? 0, (v?.[1] ?? 0) + af, v?.[2] ?? 0, (v?.[3] ?? 0) + af, v?.[4] ?? 0, v?.[5] ?? 0]
    : v;
  const mhRaw = w.hero.weaponMainLocalFlat ?? ([0, 0, 0, w.hero.weaponMainLocalFlatLight, 0, 0] as Vec6);
  const ohRaw = w.hero.weaponOffLocalFlat ?? ([0, w.hero.weaponOffLocalFlatFire, 0, 0, 0, 0] as Vec6);
  return {
    level: w.build.level,
    mainHand: { localCritChance: w.hero.weaponMainCrit, basePhys: w.hero.weaponMainPhys, localEd: w.hero.weaponMainLocalEd ?? 0, localFlat: addLf(mhRaw) },
    offHand: { localCritChance: w.hero.weaponOffCrit, basePhys: w.hero.weaponOffPhys, localEd: w.hero.weaponOffLocalEd ?? 0, localFlat: addLf(ohRaw) },
    shield: { shieldFlat: addLf(w.hero.shieldFlat), shieldBasePhys: w.hero.equippedShieldPhys, localShieldEd: w.hero.equippedShieldLocalEd ?? 0 },
    boots: { bootFlat: w.hero.bootFlat, bootBasePhys: w.hero.equippedBootPhys, localBootEd: w.hero.equippedBootLocalEd ?? 0 },
    clawBody: { level: w.build.level, bodyFlat: w.hero.bodyFlat, bodyBaseOverride: w.hero.clawBodyOverride },
  };
}
