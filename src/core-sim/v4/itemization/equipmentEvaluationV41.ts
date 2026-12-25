/** Read-only, build-aware equipment comparison using shared V4.6 wear, P<->Q synergy, 87 resonances, anti-DoT & tri-mastery math. */
import type { BaseKindV4, CharacterBuildSpecV4, EquipmentInstanceV41, HeroEquipSlotV41, Vec6 } from '../contracts/index.js';
import { compileBuildV4 } from '../compiler/buildCompiler.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { computeAttackFramesV4, computeCastFramesV4, computeDeployFramesV4 } from '../foundation/breakpoints.js';
import { evaluateEffectiveClawBodyPhysV43, UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
import {
  computeReplacedTacticalCooldownFramesV44,
  INHERITED_T_REPLACEMENT_METAS_V44,
} from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import {
  evaluateSecondaryResonanceAndTransmuteV4,
  type EvaluatedSecondaryPassiveBonusesV4,
} from '../masteries/secondaryAndKeystone/secondaryResonanceAndTransmute.js';
import { extractPermGearFromFinalStatsV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { resolveIsolatedActionBaseV4, type ActorSourceContextV4 } from '../math/actionBases.js';
import { resolveDirectHit12StepsV4 } from '../math/damagePipeline.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { computeReplacedTacticalSlotModifiersV44, evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
import {
  computeAntiDotAndMasteryDefenseMultV46,
  computeTriMasteryOffenseMultV46,
  estimateHolyAuraCountForEvalV46,
} from './equipmentEvalV46Helpers.js';
import { canClassEquipBaseInHeroSlotV43, shouldSmartUnloadCounterpartHandV43 } from './handOccupancyRulesV43.js';
import type { V41SessionState } from './intentPlannerV41.js';
import { compileLoadoutToBattleWorldV4, type CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import type { ItemCatalogLookupV41 } from './m0FixturesV41.js';
import {
  computeMasterySpeedCapProfileV43,
  filterComparisonCapWarningsV43,
  resolveCarrierIasForBaseKindV43,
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

function combatEffectSkillRateV43(
  build: CharacterBuildSpecV4,
  skill: { readonly components: readonly { readonly tags: readonly string[]; readonly nativeElement: string }[] },
  snap: CompiledLoadoutSnapshotV41,
  extraProjSpeedPct = 0,
  extraAilMagPct = 0,
): number {
  const fx = snap.combatEffects;
  const mId = build.primaryMasteryId;
  const hasProj = skill.components.some((c) => c.tags.includes('projectile')) || mId === '7A' || mId === '7B';
  const hasPoison = skill.components.some((c) => c.nativeElement === 'poison') || mId === '2B' || mId === '2C' || mId === '6A' || mId === '6C';
  const hasAil = hasPoison || skill.components.some((c) => c.nativeElement === 'fire') || mId === '4A' || mId === '4B' || mId === '1B';
  const dualAilBonus = (mId === '2B' || mId === '2C' || mId === '6C' || mId === '1B') ? fx.dualAilmentReactionPct * 0.002 : 0;
  return (hasProj ? (fx.projectileSpeedPct + extraProjSpeedPct) * 0.002 : 0)
    + (hasAil ? (fx.ailmentMagnitudePct + extraAilMagPct) * 0.0025 : 0)
    + (hasPoison ? fx.poisonFasterTickPct * 0.0025 : 0) + dualAilBonus;
}

function measureLoadoutEffectiveLifeV44(
  session: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
  passives: EvaluatedSecondaryPassiveBonusesV4,
  damagePerSecond: number,
  isSummoner: boolean,
): number {
  const penalty = session.difficulty === 'torment' ? 120 : session.difficulty === 'hell' ? 100 : session.difficulty === 'nightmare' ? 40 : 0;
  const incoming: Vec6 = [40, 14, 14, 14, 14, 4];
  const maxLife = Math.round(snap.maxLife * (1 + passives.resonanceMaxLifePct));
  const armor = Math.round(snap.liveArmor * (1 + passives.resonanceArmorPct));
  const dodge = Math.min(0.6, snap.dodgeChance + passives.resonanceDodgeBonus);
  const parry = Math.min(0.5, snap.weaponParryChance);
  const block = Math.min(0.75, (snap.offHandCarrier?.blockChance ?? 0) + passives.resonanceBlockBonus);
  const fadePhysBonus = session.build.primaryMasteryId === '6C' ? Math.min(0.16, (dodge + parry) * 0.18) * 0.75 : 0;
  const physDr = Math.min(0.50, snap.physDrPct + passives.pressureMitigationBonus + fadePhysBonus);
  const r4 = passives.transmutedFourElemRes;
  const mitigated = resolveResistancesAndArmorV4({
    preMitByElement: incoming,
    attackerLevel: session.build.level,
    target: {
      isMonster: false,
      resistances: [
        snap.uncappedResistances[0], snap.uncappedResistances[1] + r4 - penalty,
        snap.uncappedResistances[2] + r4 - penalty, snap.uncappedResistances[3] + r4 - penalty,
        snap.uncappedResistances[4] + r4 - penalty, snap.uncappedResistances[5] - penalty,
      ],
      playerMaxResCaps: snap.maxResCaps, armor, physDr,
      currentLife: maxLife, currentMana: snap.maxMana, currentShield: passives.resonanceShieldBonus,
    },
  }).totalMitigatedDamage;
  const avoidance = (1 - dodge) * (1 - parry) * (1 - block);
  const sustainPool = (snap.lifeOnHit + passives.resonanceLifeOnHitFlat) * 3.2
    + damagePerSecond * ((snap.lifeLeechPct / 100) * 0.12 + passives.resonanceLeechRateBonus * 0.35)
    + (isSummoner ? maxLife * (snap.summonLifeInc + passives.unitLifeSurvivalBonus / 100) * 0.2 : 0)
    + snap.combatEffects.onBlockHealFlat * block * 3.5;
  const fhrFactor = 1 + Math.min(0.25, snap.globalFhrPct * 0.004) + Math.min(0.10, snap.combatEffects.dodgeRecoveryPct * 0.002 * dodge);
  const msRatio = Math.min(0.75, snap.manaShieldRatio + passives.resonanceManaShieldBonus);
  const pool = maxLife + passives.resonanceShieldBonus + Math.min(maxLife * msRatio, snap.maxMana)
    + (snap.lifeRegenPerSec + passives.resonanceLifeRegenFlat) * 5 + sustainPool;
  const antiDotMult = computeAntiDotAndMasteryDefenseMultV46(session, snap, passives, dodge, parry, block);
  return pool * fhrFactor * antiDotMult * 100 / Math.max(1, mitigated * avoidance);
}

export function measureLoadoutBenefitV41(session: V41SessionState, snap: CompiledLoadoutSnapshotV41): LoadoutBenefitV41 {
  const build = session.build;
  const mId = build.primaryMasteryId;
  const isSummoner = mId === '2A' || mId === '8C';
  const permGear = extractPermGearFromFinalStatsV43(snap.heroWear.finalPermStats, build.allocatedAttributes);
  const passives = evaluateSecondaryResonanceAndTransmuteV4(build, snap.commandPerm, Math.max(snap.liveArmor, 360 + Math.max(0, build.level - 1) * 14), {
    permGear, fcr: snap.globalFcrPct, ias: snap.globalIasPct, deploySpeed: snap.deploySpeedPct, weaponMass: snap.mainHandCarrier?.basePhys,
    permGearManaReservationEfficiency: snap.manaReservationEfficiency, permGearDodgeChance: snap.dodgeChance, permGearWeaponParryChance: snap.weaponParryChance,
  });
  const plan = compileBuildV4({ build, loadout: snap.compilerLoadout, permGear, liveArmor: snap.liveArmor, fcr: snap.globalFcrPct,
    ias: snap.globalIasPct, deploySpeed: snap.deploySpeedPct, softSkills: snap.softSkills, stage1And2Conversions: snap.stage2Conversions,
    commandPerm: snap.commandPerm, hasCompanionOrMercenaryConfigured: true });
  const pools = evaluateSkillPoolsV4(build, snap.softSkills);
  const speedProf = computeMasterySpeedCapProfileV43(build, snap);
  const lf = estimateHolyAuraCountForEvalV46(build, pools) * snap.v46Stats.hymnPerAuraFlatLightFire + passives.transmutedHolyFlatEach;
  const addLf = (v: Vec6): Vec6 => lf > 0 ? [v[0], v[1] + lf, v[2], v[3] + lf, v[4], v[5]] : v;
  const effSpellFlat = addLf(snap.spellAddedFlat);
  const hand = (h: CompiledLoadoutSnapshotV41['mainHandCarrier']) => h?.actionBaseKind === 'W'
    ? { basePhys: h.basePhys, localEd: h.localEd, localFlat: addLf(h.localFlat), localIasPct: h.localIasPct, localCritChance: 0.05 + h.localCritChance } : undefined;
  const totalFcr = snap.globalFcrPct + passives.resonanceFcrPct;
  const totalIas = snap.globalIasPct + passives.resonanceIasPct;
  const totalDeploy = snap.deploySpeedPct + passives.resonanceDeployPct;
  const actor: ActorSourceContextV4 = {
    level: build.level, mainHand: hand(snap.mainHandCarrier), offHand: hand(snap.offHandCarrier),
    shield: snap.offHandCarrier?.actionBaseKind === 'B' ? { shieldBasePhys: snap.offHandCarrier.basePhys, localShieldEd: snap.offHandCarrier.localEd, shieldFlat: addLf(snap.offHandCarrier.localFlat) } : undefined,
    boots: snap.bootCarrier ? { bootBasePhys: snap.bootCarrier.baseKickPhys, localBootEd: snap.bootCarrier.localBootEd, bootFlat: snap.bootCarrier.localBootFlat } : undefined,
    clawBody: { level: build.level, bodyBaseOverride: evaluateEffectiveClawBodyPhysV43(build.level, snap.clawBodyScale, 0), bodyFlat: snap.clawBodyFlat },
    globalIasPct: totalIas, globalFcrPct: totalFcr,
  };
  const resistance = session.difficulty === 'normal' ? 8 : session.difficulty === 'nightmare' ? 22 : 45;
  const targetRes: Vec6 = [resistance, resistance, resistance, resistance, resistance, resistance];
  const pAdd = passives.transmutedAllElemPenPct;
  const effPen: Vec6 = pAdd > 0 ? [snap.sourcePenetration[0], snap.sourcePenetration[1] + pAdd, snap.sourcePenetration[2] + pAdd, snap.sourcePenetration[3] + pAdd, snap.sourcePenetration[4] + pAdd, snap.sourcePenetration[5] + pAdd] : snap.sourcePenetration;
  const summonOffMult = (isSummoner || snap.commandPerm > 0)
    ? (isSummoner ? pools.pqCrossSynergyMult.Q : 1) * passives.resonanceUnitDamageMult * (1 + (snap.summonDamageInc + (snap.summonIasPct + passives.resonanceUnitIasPct) / 100 * 0.65) * (isSummoner ? 1 : 0.35)) : 1;
  const triOffMult = computeTriMasteryOffenseMultV46(build, pools, snap);
  const passiveCdr = Math.min(0.28, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus));
  const heavyResv = mId === '5C' || mId === '5A' || mId === '5B' || (build.secondary.kind === 'dual_class' && (build.secondary.inheritanceChoiceId === '5c_inh_wrath_aura' || build.secondary.inheritanceChoiceId === '5a_inh_blessing'));
  let damagePerSecond = 0;
  for (const slot of ['P', 'Q', 'T', 'U'] as const) {
    const resolved = plan.resolvedSlots?.[slot];
    if (!resolved || !pools.slotUnlocked[slot]) continue;
    const skill = resolved.skill;
    if (skill.components.some(c => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, snap.compilerLoadout))) continue;
    const isInheritedT = slot === 'T' && Boolean(resolved.isReplaced && INHERITED_T_REPLACEMENT_METAS_V44[resolved.replacementId ?? '']);
    const effLv = isInheritedT ? pools.effectiveInheritanceLevel : pools.effectiveSlotLevels[slot];
    const slotMult = (slot === 'P' || slot === 'Q') ? pools.pqCrossSynergyMult[slot] : (isInheritedT ? computeReplacedTacticalSlotModifiersV44(build.primaryPoints.T).tacticalHardMult : 1);
    const kind = (skill.components[0]?.baseKind ?? 'S') as BaseKindV4;
    const components = skill.components.map((c) => ({ ...c, nativeSpellElement: c.nativeElement, routeMultiplier: c.routeMultiplier * slotMult * (1 + passives.resonanceIncDamage), effectiveSkillLevel: effLv, addedFlatDamage: c.baseKind === 'S' ? effSpellFlat : undefined, conversionEdges: plan.conversionEdges }));
    const hasDualW = snap.mainHandCarrier?.actionBaseKind === 'W' && snap.offHandCarrier?.actionBaseKind === 'W';
    const hands: readonly ('main' | 'off')[] = (mId === '4A' || (hasDualW && (mId === '6B' || mId === '6C' || mId === '7A' || mId === '7B'))) && !isInheritedT && kind === 'W' ? ['main', 'off'] : ['main'];
    const dualSynergyMult = hasDualW && ((mId === '6B' && kind === 'K') || ((mId === '6C' || mId === '7A' || mId === '7B') && kind === 'W'))
      ? (1 + Math.min(0.18, (snap.offHandCarrier?.localIasPct ?? 0) * 0.003 + Math.max(0, snap.offHandCarrier?.localEd ?? 0) * 0.08 + 0.06)) : 1;
    const hit = (crit: boolean) => hands.reduce((sum, activeHand) => sum + (resolveDirectHit12StepsV4({ frame: 0, eventSeq: 1, actor, attributes: snap.heroWear.finalPermStats, components: components.map(c => ({ ...c, activeHand })), forceCritRoll: crit,
      incModifiers: snap.globalIncByElement.map((value, i) => ({ effectId: `element:${i}`, value: value + passives.resonanceIncByElement[i], elements: [(['phys', 'fire', 'cold', 'light', 'poison', 'magic'] as const)[i]] })),
      sourcePenetration: effPen, sunderAuthorized: snap.sunderAuthorizedMask, target: { isMonster: true, resistances: targetRes, currentLife: 1e12, currentMana: 0, currentShield: 0 },
    }).mitigation?.totalMitigatedDamage ?? 0), 0) / hands.length;
    const critChance = Math.min(UNIFIED_CRIT_CHANCE_CAP_V43, Math.max(0, resolveIsolatedActionBaseV4(kind, actor).baseCritChance + snap.globalCritChance + passives.resonanceCritChanceBonus));
    const critHit = hit(true) * (1 + (snap.globalCritMultiBonus + passives.resonanceCritMultiBonus) * 0.65);
    const carrierIas = resolveCarrierIasForBaseKindV43(kind, build, snap, 'avg') + passives.resonanceIasPct;
    const frames = skill.timeDomain === 'construct_deploy' ? computeDeployFramesV4(skill.baseFrames, totalDeploy) : kind === 'S' ? computeCastFramesV4(skill.baseFrames, totalFcr) : computeAttackFramesV4(skill.baseFrames, carrierIas);
    const cdFrames = isInheritedT ? computeReplacedTacticalCooldownFramesV44(skill.baseCooldownFrames, passiveCdr, build.primaryPoints.T) : (skill.baseCooldownFrames > 0 ? Math.max(4, Math.round(skill.baseCooldownFrames * (1 - passiveCdr))) : 0);
    const cycle = Math.max(frames, cdFrames, 1);
    const resEff = Math.min(0.60, snap.manaReservationEfficiency + passives.resonanceAuraReserveBonus);
    const manaRecover = (snap.manaRegenPerSec + passives.resonanceManaRegenFlat + snap.maxMana / 20) * (1 + resEff * (heavyResv ? 0.55 : 0.25)) + (kind !== 'S' ? snap.manaLeechPct * 0.45 : 0);
    const effCost = slot === 'Q' && mId === '2C' ? skill.manaCost * (1 - Math.min(0.50, snap.v46Stats.hexQCostRedPct)) : skill.manaCost;
    const sustain = effCost > 0 ? Math.min(1, manaRecover / (effCost * 25 / cycle)) : 1;
    const subBpRate = 1 + Math.min(Math.max(0, totalFcr), speedProf.slotFcrCapBySlot[slot]) * 0.002 + Math.min(Math.max(0, carrierIas), speedProf.slotIasCapBySlot[slot]) * 0.002 + Math.min(Math.max(0, totalDeploy), speedProf.slotDeployCapBySlot[slot]) * 0.0025
      + resEff * (mId === '5C' ? 0.26 : heavyResv ? 0.14 : 0.08) + combatEffectSkillRateV43(build, skill, snap, passives.resonanceProjectileSpeedPct, (passives.resonanceAilmentMult - 1) * 100 + passives.transmutedPoisonBleedMagPct);
    damagePerSecond += (hit(false) * (1 - critChance) + critHit * critChance) * dualSynergyMult * summonOffMult * triOffMult * subBpRate * 25 / cycle * sustain;
  }
  return { damagePerSecond, effectiveLife: measureLoadoutEffectiveLifeV44(session, snap, passives, damagePerSecond, isSummoner) };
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
      const rawGain = (Math.sqrt(Math.max(1, after.damagePerSecond) / Math.max(1, before.damagePerSecond)
        * after.effectiveLife / Math.max(1, before.effectiveLife)) - 1) * 100;
      const isEmptySlotFill = !session.equippedBySlot[slot] && !displacedExtraSlot
        && rawGain >= -0.01 && damageGainPct >= -0.01 && survivalGainPct >= -0.01;
      const gain = isEmptySlotFill ? Math.max(0.6, rawGain + 0.6) : rawGain;
      const permGear = extractPermGearFromFinalStatsV43(snap.heroWear.finalPermStats, session.build.allocatedAttributes);
      const legalBuild = compileBuildV4({ build: session.build, loadout: snap.compilerLoadout, permGear, softSkills: snap.softSkills,
        hasCompanionOrMercenaryConfigured: true }).readiness !== 'illegal';
      if (gain > bestCore.gain) {
        const capWarnings = filterComparisonCapWarningsV43({ beforeSnap, afterSnap: snap, item, build: session.build, catalog });
        bestCore = { wearable: true, bestSlot: slot, gain, damageGainPct, survivalGainPct, capWarnings,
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
