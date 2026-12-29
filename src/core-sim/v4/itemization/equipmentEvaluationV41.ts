/** Read-only, build-aware equipment comparison using shared V4.6 wear, P<->Q synergy, 87 resonances, anti-DoT & tri-mastery math. */
import type { BaseKindV4, CharacterBuildSpecV4, EquipmentInstanceV41, HeroEquipSlotV41, Vec6 } from '../contracts/index.js';
import { compileBuildV4 } from '../compiler/buildCompiler.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import type { PrimarySlotIdV4 } from '../contracts/index.js';
import { computeHighLevelPeakFactorV48 } from '../foundation/v48BalanceSwitches.js';
import { evaluateEffectiveClawBodyPhysV43, UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
import {
  computeReplacedTacticalCooldownFramesV44,
  INHERITED_T_REPLACEMENT_METAS_V44,
} from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { extractPermGearFromFinalStatsV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { resolveIsolatedActionBaseV4, type ActorSourceContextV4 } from '../math/actionBases.js';
import { resolveDirectHit12StepsV4 } from '../math/damagePipeline.js';
import { computeReplacedTacticalSlotModifiersV44, evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import {
  type ComparisonReasonV48,
  type EvalLoadoutOptionsV48,
  combatEffectSkillRateV48,
  compute8BBearBranchAdjustV48,
  doesBuildHaveRealSummonsV48,
  evaluateExpectedTriggerDpsV48,
  explainEquipmentComparisonV48,
  isAlternatingDualWieldSlotV48,
  isDualClawOrDaggerSnapshotV48,
  measureLoadoutEffectiveLifeV48,
  mitigatePreMitWithImmuneSliceV48,
  resolveSlotHandFramesV48,
  resolveSnapshotManaTacticalFloorV48,
} from './equipmentEvalParityV48.js';
import {
  computeMasteryWeightedCompositeGainPctV48,
  computeTriMasteryOffenseMultV46,
  estimateHolyAuraCountForEvalV46,
} from './equipmentEvalV46Helpers.js';
import { canClassEquipBaseInHeroSlotV43, shouldSmartUnloadCounterpartHandV43 } from './handOccupancyRulesV43.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import {
  filterComparisonCapWarningsV43,
  type CapOverflowWarningV43,
} from './overflowCapWarningsV43.js';
import { validateLoadoutHardConstraintsV41 } from './wearFixedPointV41.js';

export interface LoadoutBenefitV41 {
  readonly damagePerSecond: number;
  readonly effectiveLife: number;
}
export interface EquipmentEvaluationV41 {
  readonly wearable: boolean;
  readonly upgrade: boolean;
  readonly collectible: boolean;
  readonly bestSlot: HeroEquipSlotV41 | null;
  readonly gain: number;
  readonly damageGainPct: number;
  readonly survivalGainPct: number;
  readonly capWarnings?: readonly CapOverflowWarningV43[];
  readonly reasonsV48?: readonly ComparisonReasonV48[];
}

export function simulateEquipmentSwapV41(
  equipped: V41SessionState['equippedBySlot'], item: EquipmentInstanceV41, slot: HeroEquipSlotV41,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
  build?: Pick<CharacterBuildSpecV4, 'primaryClassId' | 'primaryMasteryId'>,
): { nextEquipped: Partial<Record<HeroEquipSlotV41, EquipmentInstanceV41>>; displacedExtraSlot: HeroEquipSlotV41 | null } {
  const nextEquipped = { ...equipped, [slot]: item };
  let displacedExtraSlot: HeroEquipSlotV41 | null = null;
  if (slot === 'mainHand' || slot === 'offHand') {
    const mh = nextEquipped.mainHand && catalog.getBaseById(nextEquipped.mainHand.baseId);
    const oh = nextEquipped.offHand && catalog.getBaseById(nextEquipped.offHand.baseId);
    if (shouldSmartUnloadCounterpartHandV43({ targetSlot: slot, mhBase: mh, ohBase: oh, build })) {
      displacedExtraSlot = slot === 'offHand' ? 'mainHand' : 'offHand';
      delete nextEquipped[displacedExtraSlot];
    }
  }
  return { nextEquipped, displacedExtraSlot };
}



export interface AnalyticalSlotCycleV48 {
  readonly slot: PrimarySlotIdV4;
  readonly alternatesHands: boolean;
  readonly fMain: number;
  readonly fOff: number;
  readonly eMain: number;
  readonly eOff: number;
  readonly cycleDps: number;
  readonly slotDps: number;
}

function buildEvalContextV48(session: V41SessionState, snap: CompiledLoadoutSnapshotV41, options?: EvalLoadoutOptionsV48) {
  const build = session.build, mId = build.primaryMasteryId, isSummoner = mId === '2A' || mId === '8C';
  const permGear = extractPermGearFromFinalStatsV43(snap.heroWear.finalPermStats, build.allocatedAttributes);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(build, snap.commandPerm, Math.max(snap.liveArmor, 360 + Math.max(0, build.level - 1) * 14), {
    permGear, fcr: snap.globalFcrPct, ias: snap.globalIasPct, deploySpeed: snap.deploySpeedPct, weaponMass: snap.mainHandCarrier?.basePhys,
    permGearManaReservationEfficiency: snap.manaReservationEfficiency, permGearDodgeChance: snap.dodgeChance, permGearWeaponParryChance: snap.weaponParryChance,
  });
  const plan = compileBuildV4({ build, loadout: snap.compilerLoadout, permGear, liveArmor: snap.liveArmor, fcr: snap.globalFcrPct,
    ias: snap.globalIasPct, deploySpeed: snap.deploySpeedPct, softSkills: snap.softSkills, stage1And2Conversions: snap.stage2Conversions,
    commandPerm: snap.commandPerm, hasCompanionOrMercenaryConfigured: true });
  const pools = evaluateSkillPoolsV4(build, snap.softSkills);
  const hasRealSummons = doesBuildHaveRealSummonsV48(build, pools);
  const lf = estimateHolyAuraCountForEvalV46(build, pools) * snap.v46Stats.hymnPerAuraFlatLightFire + passives.transmutedHolyFlatEach;
  const addLf = (v: Vec6): Vec6 => lf > 0 ? [v[0], v[1] + lf, v[2], v[3] + lf, v[4], v[5]] : v;
  const effSpellFlat = addLf(snap.spellAddedFlat);
  const hand = (h: CompiledLoadoutSnapshotV41['mainHandCarrier']) => h?.actionBaseKind === 'W'
    ? { basePhys: h.basePhys, localEd: h.localEd, localFlat: addLf(h.localFlat), localIasPct: h.localIasPct, localCritChance: 0.05 + h.localCritChance } : undefined;
  const totalFcr = snap.globalFcrPct + passives.resonanceFcrPct, totalIas = snap.globalIasPct + passives.resonanceIasPct, totalDeploy = snap.deploySpeedPct + passives.resonanceDeployPct;
  const actor: ActorSourceContextV4 = {
    level: build.level, mainHand: hand(snap.mainHandCarrier), offHand: hand(snap.offHandCarrier),
    shield: snap.offHandCarrier?.actionBaseKind === 'B' ? { shieldBasePhys: snap.offHandCarrier.basePhys, localShieldEd: snap.offHandCarrier.localEd, shieldFlat: addLf(snap.offHandCarrier.localFlat) } : undefined,
    boots: snap.bootCarrier ? { bootBasePhys: snap.bootCarrier.baseKickPhys, localBootEd: snap.bootCarrier.localBootEd, bootFlat: snap.bootCarrier.localBootFlat } : undefined,
    clawBody: { level: build.level, bodyBaseOverride: evaluateEffectiveClawBodyPhysV43(build.level, snap.clawBodyScale, 0), bodyFlat: snap.clawBodyFlat },
    globalIasPct: totalIas, globalFcrPct: totalFcr,
  };
  const resistance = session.difficulty === 'normal' ? 8 : session.difficulty === 'nightmare' ? 22 : 45;
  const targetRes: Vec6 = options?.targetResOverride ?? [resistance, resistance, resistance, resistance, resistance, resistance];
  const includeImmuneSlice = options?.includeImmuneEncounterSlice ?? !options?.targetResOverride;
  const pAdd = passives.transmutedAllElemPenPct;
  const effPen: Vec6 = pAdd > 0 ? [snap.sourcePenetration[0], snap.sourcePenetration[1] + pAdd, snap.sourcePenetration[2] + pAdd, snap.sourcePenetration[3] + pAdd, snap.sourcePenetration[4] + pAdd, snap.sourcePenetration[5] + pAdd] : snap.sourcePenetration;
  const effIncVec: Vec6 = [
    snap.globalIncByElement[0] + passives.resonanceIncByElement[0], snap.globalIncByElement[1] + passives.resonanceIncByElement[1],
    snap.globalIncByElement[2] + passives.resonanceIncByElement[2], snap.globalIncByElement[3] + passives.resonanceIncByElement[3],
    snap.globalIncByElement[4] + passives.resonanceIncByElement[4], snap.globalIncByElement[5] + passives.resonanceIncByElement[5],
  ];
  const summonOffMult = hasRealSummons
    ? (isSummoner ? pools.pqCrossSynergyMult.Q : 1) * passives.resonanceUnitDamageMult * (1 + (snap.summonDamageInc + (snap.summonIasPct + passives.resonanceUnitIasPct) / 100 * 0.65) * (isSummoner ? 1 : 0.35)) : 1;
  const triOffMult = computeTriMasteryOffenseMultV46(build, pools, snap, options?.shadowCloneCountOverride);
  const passiveCdr = Math.min(0.28, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus));
  const heavyResv = mId === '5C' || mId === '5A' || mId === '5B' || (build.secondary.kind === 'dual_class' && (build.secondary.inheritanceChoiceId === '5c_inh_wrath_aura' || build.secondary.inheritanceChoiceId === '5a_inh_blessing'));
  const resEff = Math.min(0.60, snap.manaReservationEfficiency + passives.resonanceAuraReserveBonus);
  const dualClawOrDagger = isDualClawOrDaggerSnapshotV48(snap);
  return { build, mId, isSummoner, hasRealSummons, passives, plan, pools, effSpellFlat, totalFcr, totalIas, totalDeploy, actor, targetRes, includeImmuneSlice, effPen, effIncVec, summonOffMult, triOffMult, passiveCdr, heavyResv, resEff, dualClawOrDagger };
}

function evaluateSlotCycleInternalV48(ctx: ReturnType<typeof buildEvalContextV48>, snap: CompiledLoadoutSnapshotV41, slot: PrimarySlotIdV4): AnalyticalSlotCycleV48 | null {
  const resolved = ctx.plan.resolvedSlots?.[slot];
  if (!resolved || !ctx.pools.slotUnlocked[slot]) return null;
  const skill = resolved.skill;
  // Instant veil/clone casts and passive beast form have no direct carrier cycle.
  if (skill.skillId === '6c_mind_veil_step' || skill.skillId === '6c_shadow_master' || skill.skillId === '8b_beast_heart') return null;
  if (skill.components.some(c => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, snap.compilerLoadout))) return null;
  const isInheritedT = slot === 'T' && Boolean(resolved.isReplaced && INHERITED_T_REPLACEMENT_METAS_V44[resolved.replacementId ?? '']);
  const effLv = isInheritedT ? ctx.pools.effectiveInheritanceLevel : ctx.pools.effectiveSlotLevels[slot];
  const slotMult = (slot === 'P' || slot === 'Q') ? ctx.pools.pqCrossSynergyMult[slot] : (isInheritedT ? computeReplacedTacticalSlotModifiersV44(ctx.build.primaryPoints.T).tacticalHardMult : 1);
  const kind = (skill.components[0]?.baseKind ?? 'S') as BaseKindV4;
  const hasDualW = snap.mainHandCarrier?.actionBaseKind === 'W' && snap.offHandCarrier?.actionBaseKind === 'W';
  const is8BQ = ctx.mId === '8B' && slot === 'Q';
  const effLiveArmor = Math.round(snap.liveArmor * (1 + ctx.passives.resonanceArmorPct));
  const bearAdj = (is8BQ && ctx.pools.activeBranch === 'R') ? compute8BBearBranchAdjustV48(ctx.build, ctx.pools, effLiveArmor, ctx.effIncVec[0]) : null;
  const is8BWolfQ = is8BQ && ctx.pools.activeBranch !== 'R';
  let routeBranchMult = 1;
  if (ctx.mId === '8B' && !isInheritedT) {
    const peak = (ctx.actor.mainHand?.basePhys ?? 0) >= 220
      ? computeHighLevelPeakFactorV48(ctx.build.level, ctx.pools.activeBranch === 'R' ? 0.24 : 0.14) : 1;
    routeBranchMult = (1 + ctx.pools.effectiveSlotLevels.U * 0.028) * peak * (is8BQ ? peak : 1) * (bearAdj?.routeScale ?? 1);
  } else if (skill.skillId === '6c_venom_lacerate') {
    // A single ordinary target, without pre-existing marks or ailments.
    const subGrad = (ctx.actor.mainHand?.basePhys ?? 0) < 180 || !snap.v46Stats.bleedActionAmpImmuneOnFade;
    routeBranchMult = 0.78 * (!hasDualW ? 1.06 : subGrad ? 0.96 : 1);
  } else if (skill.skillId === '6c_phantom_assault') {
    routeBranchMult = 1.18 / 1.45;
  }
  const baseSegWeight = is8BWolfQ ? (4 * 0.42) : 1.0;
  const components = skill.components.map((c) => ({ ...c, nativeSpellElement: c.nativeElement, routeMultiplier: c.routeMultiplier * slotMult * routeBranchMult * (1 + ctx.passives.resonanceIncDamage), effectiveSkillLevel: effLv, segmentWeight: c.segmentWeight * baseSegWeight, addedFlatDamage: c.baseKind === 'S' ? ctx.effSpellFlat : undefined, conversionEdges: ctx.plan.conversionEdges }));
  const incModifiers = ctx.effIncVec.map((value, i) => ({ effectId: `element:${i}`, value, elements: [(['phys', 'fire', 'cold', 'light', 'poison', 'magic'] as const)[i]] }));
  const critDmgBonus = snap.globalCritMultiBonus + ctx.passives.resonanceCritMultiBonus;
  const quakeMit = bearAdj ? mitigatePreMitWithImmuneSliceV48([bearAdj.extraQuakePreMitPhys, 0, 0, 0, 0, 0], ctx.build.level, snap.sunderAuthorizedMask, ctx.effPen, ctx.targetRes, ctx.includeImmuneSlice) : 0;

  const expectedHandHit = (activeHand: 'main' | 'off', extraSeg = 1.0): number => {
    const baseCrit = resolveIsolatedActionBaseV4(kind, ctx.actor, { activeHand }).baseCritChance;
    const cChance = Math.min(UNIFIED_CRIT_CHANCE_CAP_V43, Math.max(0, baseCrit + snap.globalCritChance + ctx.passives.resonanceCritChanceBonus));
    const hitMit = (crit: boolean) => {
      const pre = resolveDirectHit12StepsV4({
        frame: 0, eventSeq: 1, actor: ctx.actor, attributes: snap.heroWear.finalPermStats,
        components: components.map(c => ({ ...c, activeHand, segmentWeight: c.segmentWeight * extraSeg })),
        forceCritRoll: crit, critDamageBonus: critDmgBonus, incModifiers, sourcePenetration: ctx.effPen, sunderAuthorized: snap.sunderAuthorizedMask,
        target: { isMonster: true, resistances: [0, 0, 0, 0, 0, 0], currentLife: 1e12, currentMana: 0, currentShield: 0 },
      }).preMitigationByElement;
      return mitigatePreMitWithImmuneSliceV48(pre, ctx.build.level, snap.sunderAuthorizedMask, ctx.effPen, ctx.targetRes, ctx.includeImmuneSlice);
    };
    return hitMit(false) * (1 - cChance) + hitMit(true) * cChance + quakeMit;
  };

  const cdFrames = isInheritedT ? computeReplacedTacticalCooldownFramesV44(skill.baseCooldownFrames, ctx.passiveCdr, ctx.build.primaryPoints.T, resolved.replacementId) : (skill.baseCooldownFrames > 0 ? Math.max(4, Math.round(skill.baseCooldownFrames * (1 - ctx.passiveCdr))) : 0);
  const cycleOf = (activeHand: 'main' | 'off') => Math.max(resolveSlotHandFramesV48({ build: ctx.build, snap, skill, slot, kind, activeHand, totalFcr: ctx.totalFcr, totalIas: ctx.totalIas, totalDeploy: ctx.totalDeploy, dualClawOrDagger: ctx.dualClawOrDagger }), cdFrames, 1);
  const alternatesHands = isAlternatingDualWieldSlotV48(ctx.mId, slot, kind, hasDualW, isInheritedT);
  const fMain = cycleOf('main');
  const fOff = alternatesHands ? cycleOf('off') : fMain;
  const eMain = expectedHandHit('main', 1.0);
  const eOff = alternatesHands ? expectedHandHit('off', 1.0) : (skill.skillId === '6c_phantom_assault' && hasDualW ? expectedHandHit('off', 0.65) : 0);
  const cycleDps = alternatesHands ? (25 * (eMain + eOff) / (fMain + fOff)) : (25 * (eMain + eOff) / fMain);
  const avgCycle = alternatesHands ? (fMain + fOff) * 0.5 : fMain;
  const dualClawKickMult = (hasDualW && ctx.mId === '6B' && kind === 'K')
    ? (1 + Math.min(0.18, (snap.offHandCarrier?.localIasPct ?? 0) * 0.003 + Math.max(0, snap.offHandCarrier?.localEd ?? 0) * 0.08 + 0.06)) : 1;
  const manaRecover = (snap.manaRegenPerSec + ctx.passives.resonanceManaRegenFlat + snap.maxMana / 20) * (1 + ctx.resEff * (ctx.heavyResv ? 0.55 : 0.25)) + (kind !== 'S' ? snap.manaLeechPct * 0.45 : 0);
  const effCost = slot === 'Q' && ctx.mId === '2C' ? skill.manaCost * (1 - Math.min(0.50, snap.v46Stats.hexQCostRedPct)) : skill.manaCost;
  const sustain = effCost > 0 ? Math.min(1, manaRecover / (effCost * 25 / avgCycle)) : 1;
  const rateMult = 1 + ctx.resEff * (ctx.mId === '5C' ? 0.26 : ctx.heavyResv ? 0.14 : 0.08)
    + combatEffectSkillRateV48(ctx.build, skill, snap, ctx.passives.resonanceProjectileSpeedPct, (ctx.passives.resonanceAilmentMult - 1) * 100 + ctx.passives.transmutedPoisonBleedMagPct);
  const slotDps = cycleDps * dualClawKickMult * ctx.summonOffMult * ctx.triOffMult * rateMult * sustain;
  return { slot, alternatesHands, fMain, fOff, eMain, eOff, cycleDps, slotDps };
}

export function measureAnalyticalSlotCycleV48(
  session: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
  slot: PrimarySlotIdV4,
  options?: EvalLoadoutOptionsV48,
): AnalyticalSlotCycleV48 | null {
  return evaluateSlotCycleInternalV48(buildEvalContextV48(session, snap, options), snap, slot);
}

export function measureLoadoutBenefitV41(
  session: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
  options?: EvalLoadoutOptionsV48,
): LoadoutBenefitV41 {
  const ctx = buildEvalContextV48(session, snap, options);
  let damagePerSecond = 0;
  let hitRatePerSec = 0;
  for (const slot of ['P', 'Q', 'T', 'U'] as const) {
    const sc = evaluateSlotCycleInternalV48(ctx, snap, slot);
    if (!sc) continue;
    damagePerSecond += sc.slotDps;
    const avgF = sc.alternatesHands ? (sc.fMain + sc.fOff) * 0.5 : sc.fMain;
    hitRatePerSec += (25 / Math.max(1, avgF)) * (slot === 'P' ? 0.65 : slot === 'Q' ? 0.35 : 0.15);
  }
  const estReserved = ctx.heavyResv ? snap.maxMana * 0.35 * (1 - ctx.resEff) : 0;
  const availMana = options?.currentManaOverride ?? Math.max(0, snap.maxMana - estReserved);
  const manaTacticalFloor = resolveSnapshotManaTacticalFloorV48(ctx.build, snap, options?.manaTacticalFloorOverride);
  const trigEval = evaluateExpectedTriggerDpsV48({
    build: ctx.build, snap, actor: ctx.actor, effIncByElement: ctx.effIncVec, effPen: ctx.effPen,
    standardRes: ctx.targetRes, includeImmuneSlice: ctx.includeImmuneSlice, hitRatePerSec, availMana, manaTacticalFloor,
  });
  damagePerSecond += trigEval.triggerDps;
  return { damagePerSecond, effectiveLife: measureLoadoutEffectiveLifeV48(session, snap, ctx.passives, damagePerSecond, ctx.hasRealSummons) };
}

export function isEquipmentCollectibleV41(item: EquipmentInstanceV41): boolean {
  return Boolean(item.locked || item.catalogRefId || item.isNaturalT0 || item.activeRunewordId);
}

function buildEquipmentCombatStatKeyV43(item: EquipmentInstanceV41): string {
  return JSON.stringify([
    item.baseId, item.tier, item.itemLevel, item.rarity, item.catalogRefId ?? null,
    item.setId ?? null, item.setPieceId ?? null, item.activeRunewordId ?? null,
    item.runewordReqLevel ?? null, item.runewordPayload ?? null,
    item.corrupted, item.corruptionPayload ?? null, item.isNaturalT0, item.naturalT0AffixId,
    item.sockets, item.affixes.map((a) => [a.affixId, a.tier, a.reqLevel, a.payload]),
  ]);
}

export function createEquipmentEvaluatorV41(session: V41SessionState, catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41) {
  const beforeSnap = compileLoadoutToBattleWorldV4({ ...session, catalog });
  const before = measureLoadoutBenefitV41(session, beforeSnap);
  const refCache = new WeakMap<EquipmentInstanceV41, EquipmentEvaluationV41>();
  const statCache = new Map<string, Omit<EquipmentEvaluationV41, 'collectible'>>();
  return (item: EquipmentInstanceV41): EquipmentEvaluationV41 => {
    const cached = refCache.get(item);
    if (cached) return cached;
    const collectible = isEquipmentCollectibleV41(item);
    const statKey = buildEquipmentCombatStatKeyV43(item);
    const statHit = statCache.get(statKey);
    if (statHit) {
      const merged: EquipmentEvaluationV41 = { ...statHit, collectible };
      refCache.set(item, merged);
      return merged;
    }
    let bestCore: Omit<EquipmentEvaluationV41, 'collectible'> = {
      wearable: false, upgrade: false, bestSlot: null, gain: -Infinity, damageGainPct: 0, survivalGainPct: 0, capWarnings: [],
    };
    const base = catalog.getBaseById(item.baseId);
    for (const slot of base?.allowedHeroSlots ?? []) {
      if (base && !canClassEquipBaseInHeroSlotV43(base, slot, session.build)) continue;
      const { nextEquipped, displacedExtraSlot } = simulateEquipmentSwapV41(session.equippedBySlot, item, slot, catalog, session.build);
      const errors = validateLoadoutHardConstraintsV41({ heroLevel: session.build.level, equippedBySlot: nextEquipped,
        mercEquippedBySlot: session.mercEquippedBySlot, relicSatchel: session.relicSatchel, catalog,
        primaryClassId: session.build.primaryClassId,
        allowUnarmedShield: session.build.primaryMasteryId === '5B', allowDualCrossbows: session.build.primaryMasteryId === '7A' });
      if (errors.length) continue;
      const snap = compileLoadoutToBattleWorldV4({ ...session, equippedBySlot: nextEquipped, catalog });
      if (snap.heroWear.bySlot[slot]?.status !== 'active' || snap.heroWear.disabledSlots.some((s) => !beforeSnap.heroWear.disabledSlots.includes(s))) continue;
      const after = measureLoadoutBenefitV41(session, snap);
      const damageGainPct = (after.damagePerSecond - before.damagePerSecond) / Math.max(1, before.damagePerSecond) * 100;
      const survivalGainPct = (after.effectiveLife / Math.max(1, before.effectiveLife) - 1) * 100;
      const rawGain = computeMasteryWeightedCompositeGainPctV48(
        session.build.primaryMasteryId, before.damagePerSecond, after.damagePerSecond, before.effectiveLife, after.effectiveLife,
        slot === 'offHand' && snap.offHandCarrier?.actionBaseKind === 'B',
      );
      const isEmptySlotFill = !session.equippedBySlot[slot] && !displacedExtraSlot
        && rawGain >= -0.01 && damageGainPct >= -0.01 && survivalGainPct >= -0.01;
      const gain = isEmptySlotFill ? Math.max(0.6, rawGain + 0.6) : rawGain;
      const permGear = extractPermGearFromFinalStatsV43(snap.heroWear.finalPermStats, session.build.allocatedAttributes);
      const legalBuild = compileBuildV4({ build: session.build, loadout: snap.compilerLoadout, permGear, softSkills: snap.softSkills,
        hasCompanionOrMercenaryConfigured: true }).readiness !== 'illegal';
      if (gain > bestCore.gain) {
        const capWarnings = filterComparisonCapWarningsV43({ beforeSnap, afterSnap: snap, item, build: session.build, catalog });
        const afterSess = { ...session, equippedBySlot: nextEquipped };
        const frameChanged = (['P', 'Q', 'T', 'U'] as const).some((sl) => {
          const b = measureAnalyticalSlotCycleV48(session, beforeSnap, sl);
          const a = measureAnalyticalSlotCycleV48(afterSess, snap, sl);
          return Boolean(b && a && (b.fMain !== a.fMain || b.fOff !== a.fOff));
        });
        const speedStatChanged = snap.globalIasPct !== beforeSnap.globalIasPct || snap.globalFcrPct !== beforeSnap.globalFcrPct
          || snap.deploySpeedPct !== beforeSnap.deploySpeedPct
          || (snap.mainHandCarrier?.localIasPct ?? 0) !== (beforeSnap.mainHandCarrier?.localIasPct ?? 0)
          || (snap.offHandCarrier?.localIasPct ?? 0) !== (beforeSnap.offHandCarrier?.localIasPct ?? 0)
          || (snap.bootCarrier?.localBootIasPct ?? 0) !== (beforeSnap.bootCarrier?.localBootIasPct ?? 0);
        const floorAfter = resolveSnapshotManaTacticalFloorV48(session.build, snap);
        const unpayableTriggerIds = snap.equipmentTriggers.filter((t) => {
          const c = t.independentManaCost * Math.max(0, 1 - snap.combatEffects.triggerManaCostReductionPct / 100);
          return c > 0 && snap.maxMana - c < floorAfter;
        }).map((t) => t.triggerId);
        const reasonsV48 = explainEquipmentComparisonV48({
          session, beforeSnap, afterSnap: snap, targetSlot: slot, displacedExtraSlot,
          unpayableTriggerIds, frameChanged, speedStatChanged,
        });
        bestCore = { wearable: true, bestSlot: slot, gain, damageGainPct, survivalGainPct, capWarnings, reasonsV48,
          upgrade: gain > 0.5 && damageGainPct > -10 && survivalGainPct > -10 && legalBuild };
      }
    }
    if (statCache.size >= 2048) {
      const oldest = statCache.keys().next().value;
      if (oldest !== undefined) statCache.delete(oldest);
    }
    statCache.set(statKey, bestCore);
    const full: EquipmentEvaluationV41 = { ...bestCore, collectible };
    refCache.set(item, full);
    return full;
  };
}
