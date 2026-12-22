/** Read-only, build-aware equipment comparison using the shared wear and combat math (effective marginal scoring). */
import type { BaseKindV4, CharacterBuildSpecV4, EquipmentInstanceV41, HeroEquipSlotV41, Vec6 } from '../contracts/index.js';
import { compileBuildV4 } from '../compiler/buildCompiler.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { computeAttackFramesV4, computeCastFramesV4, computeDeployFramesV4 } from '../foundation/breakpoints.js';
import { evaluateEffectiveClawBodyPhysV43, UNIFIED_CRIT_CHANCE_CAP_V43 } from '../foundation/softCurves.js';
import { extractPermGearFromFinalStatsV43 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { resolveIsolatedActionBaseV4, type ActorSourceContextV4 } from '../math/actionBases.js';
import { resolveDirectHit12StepsV4 } from '../math/damagePipeline.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { FORMAL_CATALOG_V41 } from './basesArmorJewelryV41.js';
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
): number {
  const fx = snap.combatEffects;
  const hasProj = skill.components.some((c) => c.tags.includes('projectile')) || build.primaryMasteryId === '7A' || build.primaryMasteryId === '7B';
  const hasPoison = skill.components.some((c) => c.nativeElement === 'poison') || build.primaryMasteryId === '2B' || build.primaryMasteryId === '6A';
  const hasAil = hasPoison || skill.components.some((c) => c.nativeElement === 'fire')
    || build.primaryMasteryId === '4A' || build.primaryMasteryId === '4B' || build.primaryMasteryId === '1B';
  return (hasProj ? fx.projectileSpeedPct * 0.002 : 0) + (hasAil ? fx.ailmentMagnitudePct * 0.0025 : 0) + (hasPoison ? fx.poisonFasterTickPct * 0.0025 : 0);
}

export function measureLoadoutBenefitV41(session: V41SessionState, snap: CompiledLoadoutSnapshotV41): LoadoutBenefitV41 {
  const build = session.build;
  const isSummoner = build.primaryMasteryId === '2A' || build.primaryMasteryId === '8C';
  const permGear = extractPermGearFromFinalStatsV43(snap.heroWear.finalPermStats, build.allocatedAttributes);
  const plan = compileBuildV4({ build, loadout: snap.compilerLoadout, permGear, liveArmor: snap.liveArmor,
    fcr: snap.globalFcrPct, ias: snap.globalIasPct, deploySpeed: snap.deploySpeedPct, softSkills: snap.softSkills,
    stage1And2Conversions: snap.stage2Conversions, commandPerm: snap.commandPerm, hasCompanionOrMercenaryConfigured: true });
  const pools = evaluateSkillPoolsV4(build, snap.softSkills);
  const speedProf = computeMasterySpeedCapProfileV43(build, snap);
  const hand = (h: CompiledLoadoutSnapshotV41['mainHandCarrier']) => h?.actionBaseKind === 'W'
    ? { basePhys: h.basePhys, localEd: h.localEd, localFlat: h.localFlat, localIasPct: h.localIasPct,
      localCritChance: 0.05 + h.localCritChance } : undefined;
  const actor: ActorSourceContextV4 = {
    level: build.level, mainHand: hand(snap.mainHandCarrier), offHand: hand(snap.offHandCarrier),
    shield: snap.offHandCarrier?.actionBaseKind === 'B' ? { shieldBasePhys: snap.offHandCarrier.basePhys,
      localShieldEd: snap.offHandCarrier.localEd, shieldFlat: snap.offHandCarrier.localFlat } : undefined,
    boots: snap.bootCarrier ? { bootBasePhys: snap.bootCarrier.baseKickPhys,
      localBootEd: snap.bootCarrier.localBootEd, bootFlat: snap.bootCarrier.localBootFlat } : undefined,
    clawBody: { level: build.level, bodyBaseOverride: evaluateEffectiveClawBodyPhysV43(build.level, snap.clawBodyScale, 0), bodyFlat: snap.clawBodyFlat },
    globalIasPct: snap.globalIasPct, globalFcrPct: snap.globalFcrPct,
  };
  const resistance = session.difficulty === 'normal' ? 8 : session.difficulty === 'nightmare' ? 22 : 45;
  const targetRes: Vec6 = [resistance, resistance, resistance, resistance, resistance, resistance];
  const summonOffMult = (isSummoner || snap.commandPerm > 0)
    ? 1 + (snap.summonDamageInc + snap.summonIasPct / 100 * 0.65) * (isSummoner ? 1 : 0.35) : 1;
  let damagePerSecond = 0;
  for (const slot of ['P', 'Q', 'T', 'U'] as const) {
    const resolved = plan.resolvedSlots?.[slot];
    if (!resolved || !pools.slotUnlocked[slot]) continue;
    const skill = resolved.skill;
    if (skill.components.some(c => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, snap.compilerLoadout))) continue;
    const components = skill.components.map((c) => ({ ...c, nativeSpellElement: c.nativeElement,
      effectiveSkillLevel: pools.effectiveSlotLevels[slot],
      addedFlatDamage: c.baseKind === 'S' ? snap.spellAddedFlat : undefined,
      conversionEdges: plan.conversionEdges,
    }));
    const hands: readonly ('main' | 'off')[] = build.primaryMasteryId === '4A' ? ['main', 'off'] : ['main'];
    const hit = (crit: boolean) => hands.reduce((sum, activeHand) => sum + (resolveDirectHit12StepsV4({ frame: 0, eventSeq: 1, actor,
      attributes: snap.heroWear.finalPermStats, components: components.map(c => ({ ...c, activeHand })), forceCritRoll: crit,
      incModifiers: snap.globalIncByElement.map((value, i) => ({ effectId: `element:${i}`, value,
        elements: [(['phys', 'fire', 'cold', 'light', 'poison', 'magic'] as const)[i]] })),
      sourcePenetration: snap.sourcePenetration, sunderAuthorized: snap.sunderAuthorizedMask,
      target: { isMonster: true, resistances: targetRes, currentLife: 1e12, currentMana: 0, currentShield: 0 },
    }).mitigation?.totalMitigatedDamage ?? 0), 0) / hands.length;
    const kind = (components[0]?.baseKind ?? 'S') as BaseKindV4;
    const action = resolveIsolatedActionBaseV4(kind, actor);
    const critChance = Math.min(UNIFIED_CRIT_CHANCE_CAP_V43, Math.max(0, action.baseCritChance + snap.globalCritChance));
    const critHit = hit(true) * (1 + snap.globalCritMultiBonus * 0.65);
    const carrierIas = resolveCarrierIasForBaseKindV43(kind, build, snap, 'avg');
    const frames = skill.timeDomain === 'construct_deploy'
      ? computeDeployFramesV4(skill.baseFrames, snap.deploySpeedPct)
      : kind === 'S'
        ? computeCastFramesV4(skill.baseFrames, snap.globalFcrPct)
        : computeAttackFramesV4(skill.baseFrames, carrierIas);
    const cycle = Math.max(frames, skill.baseCooldownFrames, 1);
    const manaDemand = skill.manaCost * 25 / cycle;
    const manaRecover = (snap.manaRegenPerSec + snap.maxMana / 20) * (1 + snap.manaReservationEfficiency * 0.25)
      + (kind !== 'S' ? snap.manaLeechPct * 0.45 : 0);
    const sustain = manaDemand > 0 ? Math.min(1, manaRecover / manaDemand) : 1;
    const effFcr = Math.min(Math.max(0, snap.globalFcrPct), speedProf.slotFcrCapBySlot[slot]);
    const effIas = Math.min(Math.max(0, carrierIas), speedProf.slotIasCapBySlot[slot]);
    const effDep = Math.min(Math.max(0, snap.deploySpeedPct), speedProf.slotDeployCapBySlot[slot]);
    const subBpRate = 1 + effFcr * 0.002 + effIas * 0.002 + effDep * 0.0025
      + snap.manaReservationEfficiency * 0.08 + combatEffectSkillRateV43(build, skill, snap);
    damagePerSecond += (hit(false) * (1 - critChance) + critHit * critChance) * summonOffMult * subBpRate * 25 / cycle * sustain;
  }
  const penalty = session.difficulty === 'torment' ? 120 : session.difficulty === 'hell' ? 100 : session.difficulty === 'nightmare' ? 40 : 0;
  const incoming: Vec6 = [40, 14, 14, 14, 14, 4];
  const mitigated = resolveResistancesAndArmorV4({ preMitByElement: incoming, attackerLevel: build.level,
    target: { isMonster: false, resistances: [snap.uncappedResistances[0], snap.uncappedResistances[1] - penalty,
      snap.uncappedResistances[2] - penalty, snap.uncappedResistances[3] - penalty,
      snap.uncappedResistances[4] - penalty, snap.uncappedResistances[5] - penalty],
      playerMaxResCaps: snap.maxResCaps, armor: snap.liveArmor, physDr: snap.physDrPct,
      currentLife: snap.maxLife, currentMana: snap.maxMana, currentShield: 0 },
  }).totalMitigatedDamage;
  const avoidance = (1 - Math.min(0.6, snap.dodgeChance)) * (1 - Math.min(0.5, snap.weaponParryChance))
    * (1 - (snap.offHandCarrier?.blockChance ?? 0));
  const sustainPool = snap.lifeOnHit * 3.2 + damagePerSecond * (snap.lifeLeechPct / 100) * 0.12
    + (isSummoner ? snap.maxLife * snap.summonLifeInc * 0.2 : 0);
  const fhrFactor = 1 + Math.min(0.25, snap.globalFhrPct * 0.004);
  const effectiveLife = (snap.maxLife + Math.min(snap.maxLife * snap.manaShieldRatio, snap.maxMana) + snap.lifeRegenPerSec * 5 + sustainPool)
    * fhrFactor * 100 / Math.max(1, mitigated * avoidance);
  return { damagePerSecond, effectiveLife };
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
