/**
 * PerpetualDusk V4.6 · 21 Secondary Masteries & 8 Class Expertises Inheritance Runtime (1/5/10/15)
 */

import { applyOffenseDamageV48, settleOffenseV48, setHeroLifeV48 } from '../../runtime/settledEffectsV48.js';
import { ELEMENT_INDEX_V4, type CombatEventV4, type ElementV4, type Vec6 } from '../../contracts/index.js';
import type { EvaluatedSkillPoolsV4 } from '../../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../../runtime/battleWorld.js';
import { isResourceLockedInFrameV4, tryAcquireFrameResourceV4, type FrameResourceLockTableV4 } from '../../runtime/contentionLock.js';
import { resolveSubEntityDamageAgainstEnemyV4 } from '../../runtime/frameCombatResolution.js';
import { spawnOrMaintainPersistentObjectV4 } from '../../runtime/persistentObjects.js';
import { buildHeroSummonUnitV43 } from '../../runtime/summonSyncV43.js';
import { computeUsedSummonCapacityV4, DEFAULT_MERC_REVIVE_FRAMES_V4, spawnBattlefieldCorpseV4 } from '../../runtime/unitsAndCorpses.js';
import { recomputeHeroManaReservationV46 } from '../triMasteryStatusHelpersV46.js';
import { CASTER_T_SLOT_INHERITANCE_IDS_V43, resolveAdaptiveCasterEnchantSpellDeltaV43 } from './casterSecondaryEnhancementsV43.js';
import { attachClassExpertiseInheritanceOnInitV44, HANDLED_EXPERTISE_INHERITANCE_IDS_V44, stepClassExpertiseInheritanceCadenceV44 } from './expertiseAndPriorityPairsV44.js';
import { evaluateSecondaryResonanceAndTransmuteV4 } from './secondaryResonanceAndTransmute.js';
import { attachTriMasteryInheritanceOnInitV46, stepTriMasteryInheritanceCadenceV46, TRI_MASTERY_INHERITANCE_IDS_V46 } from './triMasterySecondaryV46.js';

const ZERO_VEC6: Vec6 = [0, 0, 0, 0, 0, 0];
const GRANTS_SECOND_RESOURCE_IDS_V43 = new Set([
  '2a_inh_bone_salvage', '3a_inh_thermal_loop', '3b_inh_heat_dump',
  '4a_inh_rage_art', '6b_inh_qi_charge', '7a_inh_aim_art', '8b_inh_ferocity',
]);
const NATIVE_SECONDARY_RESOURCE_MASTERIES_V43 = new Set(['2A', '3A', '3B', '4A', '4C', '5B', '5C', '6B', '7A', '7B', '8B']);

interface AppliedInhGearSnapshotV43 {
  mainFlatRef?: Vec6; offFlatRef?: Vec6; shieldFlatRef?: Vec6; bootFlatRef?: Vec6; bodyFlatRef?: Vec6;
  spellFlatRef?: Vec6; incRef?: Vec6;
  mainFlatDelta: Vec6; offFlatDelta: Vec6; shieldFlatDelta: Vec6; bootFlatDelta: Vec6; bodyFlatDelta: Vec6;
  spellFlatDelta: Vec6; incDelta: Vec6; mainLightScalarDelta: number; offFireScalarDelta: number;
}
const APPLIED_INH_GEAR_DELTAS_V43 = new WeakMap<SimBattleWorldV4['hero'], AppliedInhGearSnapshotV43>();

function addVec6Delta(base: Vec6 | undefined, prevRef: Vec6 | undefined, prevDelta: Vec6, nextDelta: Vec6): Vec6 {
  const c: Vec6 = base
    ? (base === prevRef ? [base[0] - prevDelta[0], base[1] - prevDelta[1], base[2] - prevDelta[2], base[3] - prevDelta[3], base[4] - prevDelta[4], base[5] - prevDelta[5]] : base)
    : ZERO_VEC6;
  return [Math.max(0, c[0] + nextDelta[0]), Math.max(0, c[1] + nextDelta[1]), Math.max(0, c[2] + nextDelta[2]), Math.max(0, c[3] + nextDelta[3]), Math.max(0, c[4] + nextDelta[4]), Math.max(0, c[5] + nextDelta[5])];
}

export function computeInheritanceElemIncMultV43(world: SimBattleWorldV4, element: ElementV4): number {
  return 1 + Math.max(0, world.hero.globalIncByElement?.[ELEMENT_INDEX_V4[element]] ?? 0) * 0.65;
}

export function inheritanceContinuousFactorV4(milestoneTier: 0 | 1 | 5 | 10 | 15, effectiveInhLevel: number): number {
  if (milestoneTier === 0 || effectiveInhLevel <= 0) return 0;
  const tierBase = milestoneTier === 15 ? 1.45 : milestoneTier === 10 ? 1.15 : milestoneTier === 5 ? 0.85 : 0.60;
  return tierBase * (1 + Math.min(39, effectiveInhLevel - 1) * 0.03);
}

function resolveInheritanceElement(inhId: string): ElementV4 {
  if (inhId.startsWith('1a_') || inhId.startsWith('6a_') || inhId.startsWith('exp1_')) return 'light';
  if (inhId.startsWith('1b_') || inhId.startsWith('6b_')) return 'fire';
  if (inhId.startsWith('2b_') || inhId.startsWith('exp2_')) return 'poison';
  if (inhId.startsWith('3a_') || inhId.startsWith('3b_') || inhId.startsWith('5a_') || inhId.startsWith('exp3_') || inhId.startsWith('exp5_')) return 'magic';
  return 'phys';
}

function applyIdempotentElementalEnchantV43(world: SimBattleWorldV4, inhId: string, factor: number): void {
  const h = world.hero;
  const prev = APPLIED_INH_GEAR_DELTAS_V43.get(h) ?? {
    mainFlatDelta: ZERO_VEC6, offFlatDelta: ZERO_VEC6, shieldFlatDelta: ZERO_VEC6, bootFlatDelta: ZERO_VEC6, bodyFlatDelta: ZERO_VEC6,
    spellFlatDelta: ZERO_VEC6, incDelta: ZERO_VEC6, mainLightScalarDelta: 0, offFireScalarDelta: 0,
  };
  const flatAdd = Math.round((16 + world.build.level * 1.1) * factor);
  const isLight = inhId === '1a_inh_enchant';
  const split = Math.round(flatAdd * 0.55);
  const carrierDelta: Vec6 = isLight ? [0, 0, 0, flatAdd, 0, 0] : [0, split, split, 0, 0, 0];
  const offDelta: Vec6 = h.dualWieldWeapons ? carrierDelta : ZERO_VEC6;
  const { spellDelta, incDelta } = resolveAdaptiveCasterEnchantSpellDeltaV43(world, isLight, flatAdd, factor);

  const nextMain = addVec6Delta(h.weaponMainLocalFlat, prev.mainFlatRef, prev.mainFlatDelta, carrierDelta);
  const nextOff = (h.weaponOffLocalFlat || h.dualWieldWeapons) ? addVec6Delta(h.weaponOffLocalFlat, prev.offFlatRef, prev.offFlatDelta, offDelta) : undefined;
  const nextShield = addVec6Delta(h.shieldFlat, prev.shieldFlatRef, prev.shieldFlatDelta, carrierDelta);
  const nextBoot = addVec6Delta(h.bootFlat, prev.bootFlatRef, prev.bootFlatDelta, carrierDelta);
  const nextBody = addVec6Delta(h.bodyFlat, prev.bodyFlatRef, prev.bodyFlatDelta, carrierDelta);
  const nextSpell = addVec6Delta(h.spellAddedFlat, prev.spellFlatRef, prev.spellFlatDelta, spellDelta);
  const nextInc = addVec6Delta(h.globalIncByElement, prev.incRef, prev.incDelta, incDelta);

  h.weaponMainLocalFlat = nextMain;
  if (nextOff) h.weaponOffLocalFlat = nextOff;
  h.shieldFlat = nextShield; h.bootFlat = nextBoot; h.bodyFlat = nextBody;
  h.spellAddedFlat = nextSpell; h.globalIncByElement = nextInc;
  if (isLight) h.weaponMainLocalFlatLight = Math.max(0, h.weaponMainLocalFlatLight - prev.mainLightScalarDelta) + flatAdd;
  else h.weaponOffLocalFlatFire = Math.max(0, h.weaponOffLocalFlatFire - prev.offFireScalarDelta) + split;
  APPLIED_INH_GEAR_DELTAS_V43.set(h, {
    mainFlatRef: nextMain, offFlatRef: nextOff, shieldFlatRef: nextShield, bootFlatRef: nextBoot, bodyFlatRef: nextBody,
    spellFlatRef: nextSpell, incRef: nextInc,
    mainFlatDelta: carrierDelta, offFlatDelta: offDelta, shieldFlatDelta: carrierDelta, bootFlatDelta: carrierDelta, bodyFlatDelta: carrierDelta,
    spellFlatDelta: spellDelta, incDelta, mainLightScalarDelta: isLight ? flatAdd : 0, offFireScalarDelta: isLight ? 0 : split,
  });
}

const SPECIAL_HANDLED_INH_IDS_V4 = new Set([
  '1a_inh_lightning_proc', '1b_inh_evocation', '1a_inh_mana_shield', '2a_inh_undead',
  '2b_inh_corpse_explosion', '2b_inh_venom', '4b_inh_combat_leech', '5a_inh_blessing',
  '5b_inh_thorns_active', '3a_inh_orbit_body', '5a_inh_hammers', '5a_inh_sanctum',
  '6a_inh_sentry', '6a_inh_ambush_mine', '6a_inh_blade_trap', '8a_inh_cataclysm',
  '8a_inh_carrier_field', '8b_inh_feral_chase', '8c_inh_focus_order', '8c_inh_pack_mend',
  '8c_inh_master_sync', '5b_inh_shield_art', '6b_inh_boot_art', '7a_inh_prey_mark',
  '7a_inh_skirmish_step', '7b_inh_throw_skill',
]);

function attachReusablePrimitiveInheritancesV4(world: SimBattleWorldV4, inhId: string, tier: 0 | 1 | 5 | 10 | 15, factor: number, refreshGear = false): void {
  if (!inhId || factor <= 0 || TRI_MASTERY_INHERITANCE_IDS_V46.has(inhId)) return;
  if (
    inhId === '2a_inh_bone_ward' || inhId === '3b_inh_entropy_shield' || inhId === '5b_inh_bastion' ||
    inhId === '8b_inh_stout_hide' || inhId === '4b_inh_last_stand' || inhId === '5b_inh_shield_art' ||
    inhId === 'exp4_inh_bloodline' || inhId === 'exp5_inh_vow'
  ) {
    if (!refreshGear) world.hero.shield = Math.min(world.hero.maxLife * 0.5, world.hero.shield + Math.round((65 + world.build.level * 2.0) * factor));
    if (inhId === '5b_inh_shield_art' || inhId === '5b_inh_bastion' || inhId === 'exp5_inh_vow') {
      const baseBlock = world.hero.gearBlockChance ?? world.hero.shieldBlockChance ?? 0;
      world.hero.shieldBlockChance = Math.min(0.75, Math.max(world.hero.shieldBlockChance, baseBlock + 0.08 * Math.min(1.5, factor)));
    }
    return;
  }
  if (inhId === '1a_inh_enchant' || inhId === '1b_inh_enchant') { applyIdempotentElementalEnchantV43(world, inhId, factor); return; }
  if (inhId === '6b_inh_boot_art' || inhId === '7a_inh_skirmish_step' || inhId === '8b_inh_feral_chase' || inhId === 'exp6_inh_evade') {
    world.hero.dodgeChance = Math.min(0.60, (world.hero.dodgeChance ?? 0) + 0.08 * Math.min(1.5, factor));
  }
  if (attachClassExpertiseInheritanceOnInitV44(world, inhId, tier, factor, refreshGear) || refreshGear) return;
  if (
    CASTER_T_SLOT_INHERITANCE_IDS_V43.has(inhId) ||
    HANDLED_EXPERTISE_INHERITANCE_IDS_V44.has(inhId) ||
    GRANTS_SECOND_RESOURCE_IDS_V43.has(inhId) ||
    SPECIAL_HANDLED_INH_IDS_V4.has(inhId)
  ) return;

  world.triggers.push({
    triggerId: `inh_${inhId}`, ownerId: 'hero', sourceSlotOrder: 3, hook: 'on_effective_hit',
    allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: tier >= 10 ? 10 : 15,
    independentManaCost: 0, baseChance: tier >= 10 ? 0.65 : 0.45,
    damageScalar: Math.round((24 + world.build.level * 1.4) * factor), element: resolveInheritanceElement(inhId),
  });
}

export function refreshInheritanceGearBonusesV4(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4): void {
  attachTriMasteryInheritanceOnInitV46(world, pools, true);
  if (!pools.inheritanceMilestoneTier) return;
  const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
  attachReusablePrimitiveInheritancesV4(world, world.build.secondary.inheritanceChoiceId ?? '', pools.inheritanceMilestoneTier, factor, true);
}

export function attachSecondaryInheritanceOnInitV4(world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, hasMercenaryRecruited = true): void {
  if (!pools.secondaryIdentityUnlocked || pools.inheritanceMilestoneTier === 0) return;
  const inhId = world.build.secondary.inheritanceChoiceId ?? '';
  const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
  attachTriMasteryInheritanceOnInitV46(world, pools, false);

  if (inhId === '1a_inh_lightning_proc' || inhId === '1b_inh_evocation') {
    world.triggers.push({
      triggerId: inhId, ownerId: 'hero', sourceSlotOrder: 2, hook: 'on_effective_hit',
      allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: pools.inheritanceMilestoneTier >= 10 ? 6 : 10,
      independentManaCost: 4, baseChance: pools.inheritanceMilestoneTier >= 10 ? 0.75 : 0.55,
      damageScalar: Math.round((32 + world.build.level * 1.2) * factor), element: inhId === '1a_inh_lightning_proc' ? 'light' : 'fire',
    });
  }
  if (inhId === '1a_inh_mana_shield') {
    world.hero.manaShieldRatio = Math.min(0.75, world.hero.manaShieldRatio + 0.22 * Math.min(1.5, factor));
    world.hero.skillManaFloor = Math.max(world.hero.skillManaFloor ?? 0, 10);
    world.hero.manaTacticalFloor = Math.max(world.hero.manaTacticalFloor, world.hero.skillManaFloor);
  }
  if (inhId === '2a_inh_undead' && world.companions.filter((u) => u.category === 'Undead').length === 0) {
    const want = pools.inheritanceMilestoneTier >= 10 ? 2 : 1;
    const lvlScale = 0.65 + (world.build.level - 1) * 0.025;
    for (let i = 0; i < want; i++) {
      if (computeUsedSummonCapacityV4(world.companions) + 1 > world.hero.summonCap) break;
      world.companions.push(buildHeroSummonUnitV43(world, {
        uid: `sec_undead_${i + 1}`, category: 'Undead', role: 'skeleton_warrior', summonCapCost: 1,
        unscaledMaxLife: Math.round(115 * factor * lvlScale), unscaledAttackScalar: Math.round(19 * factor * lvlScale),
        baseActionIntervalFrames: 16, nextActionDelayFrames: 8, pos: { x: 1.2, y: 0.4 * i },
      }));
    }
  }
  if (inhId === '5a_inh_blessing' && !world.hero.activeAuraId) {
    world.hero.activeAuraId = 'sec_5a_blessing';
    recomputeHeroManaReservationV46(world, 0);
    world.hero.moreMultipliers = [...(world.hero.moreMultipliers ?? []), Math.min(0.22, 0.10 * factor)];
  }
  attachReusablePrimitiveInheritancesV4(world, inhId, pools.inheritanceMilestoneTier, factor);

  const needsUnitMerc = world.build.secondary.secondaryMasteryId === '8C' ||
    (world.keystoneConfig?.template === 'Unit' && world.companions.length === 0 && world.build.primaryMasteryId !== '2A' && world.build.primaryMasteryId !== '8C');
  if (hasMercenaryRecruited && needsUnitMerc && !world.companions.some((u) => u.category === 'Mercenary')) {
    const mLife = 260 + world.build.level * 14;
    world.companions.push({
      uid: 'merc#1', category: 'Mercenary', role: 'mercenary', summonCapCost: 0, constructCapCost: 0, state: 'ACTIVE',
      life: mLife, maxLife: mLife, attackScalar: 22 + Math.round(world.build.level * 1.5),
      actionIntervalFrames: 15, nextActionFrame: 6, reviveEndFrame: null, pos: { x: 1.5, y: -0.5 },
    });
  }
}

function resolveSecondaryNatureFieldPeriodV43(world: SimBattleWorldV4, basePeriod: number): number {
  const cmdPerm = world.hero.commandPerm ?? Math.max(0, (world.hero.summonCap - 6) * 20);
  const permArmor = Math.max(world.hero.liveArmor || 0, 360 + Math.max(0, world.build.level - 1) * 14);
  const haste = Math.min(0.25, Math.max(0, evaluateSecondaryResonanceAndTransmuteV4(world.build, cmdPerm, permArmor).fieldPeriodSpeedBonus));
  return haste > 0 ? Math.max(8, Math.round(basePeriod * (1 - haste))) : basePeriod;
}

function stepGrantsSecondResourceInheritanceV43(world: SimBattleWorldV4, inhId: string, factor: number): void {
  if (!GRANTS_SECOND_RESOURCE_IDS_V43.has(inhId)) return;
  const h = world.hero;
  const mid = world.build.primaryMasteryId;
  if (mid === '3A' || mid === '3B') {
    const heatDelta = Math.round(12 * Math.max(1, factor));
    h.secondaryResource = (mid === '3A' && h.secondaryResource > 74)
      ? Math.max(40, h.secondaryResource - 10)
      : Math.min(mid === '3A' ? 76 : 100, h.secondaryResource + heatDelta);
    return;
  }
  h.secondaryResource = Math.min(Math.max(1, h.secondaryResourceMax), h.secondaryResource + 1);
  if (!NATIVE_SECONDARY_RESOURCE_MASTERIES_V43.has(mid) || h.secondaryResourceMax <= 0) {
    h.pendingBorrowedResourceQBoost = Math.min(0.42, (h.pendingBorrowedResourceQBoost ?? 0) + 0.11 * factor);
  }
}

function stepPeriodicSecondaryObjectsAnd8C(world: SimBattleWorldV4, inhId: string, factor: number, target: SimBattleWorldV4['enemies'][number]): void {
  if (factor <= 0) return;
  if (world.frame % 25 === 15) stepGrantsSecondResourceInheritanceV43(world, inhId, factor);
  if (world.frame % 50 === 10) {
    const isSecObj =
      inhId === '3a_inh_orbit_body' || inhId === '5a_inh_hammers' || inhId === '5a_inh_sanctum' ||
      inhId === '6a_inh_sentry' || inhId === '6a_inh_ambush_mine' || inhId === '6a_inh_blade_trap' ||
      inhId === '8a_inh_cataclysm' || inhId === '8a_inh_carrier_field';
    if (isSecObj) {
      const resPassives = evaluateSecondaryResonanceAndTransmuteV4(world.build);
      const kind = inhId === '3a_inh_orbit_body' ? 'orbit'
        : inhId === '5a_inh_hammers' ? 'hammer'
        : inhId === '6a_inh_ambush_mine' ? 'mine'
        : (inhId === '6a_inh_sentry' || inhId === '6a_inh_blade_trap') ? 'sentry' : 'field_dot';
      if (inhId === '5a_inh_sanctum') world.hero.shield = Math.min(Math.round(world.hero.maxLife * 0.45), world.hero.shield + Math.round(12 * factor));
      const carrier = inhId === '8a_inh_carrier_field' ? (world.companions.find((u) => u.state === 'ACTIVE')?.uid ?? 'hero') : null;
      const period = (inhId === '8a_inh_cataclysm' || inhId === '8a_inh_carrier_field')
        ? resolveSecondaryNatureFieldPeriodV43(world, 20)
        : inhId === '6a_inh_blade_trap' ? 12 : inhId === '5a_inh_hammers' ? 18 : 22;
      const elem: ElementV4 = inhId === '6a_inh_blade_trap' ? 'phys' : inhId === '6a_inh_ambush_mine' ? 'fire' : resolveInheritanceElement(inhId);
      const modeScale = inhId === '6a_inh_ambush_mine' ? 1.25 * resPassives.resonanceDetonateMult
        : inhId === '5a_inh_hammers' ? 1.12 : inhId === '6a_inh_blade_trap' ? 0.78 : inhId === '5a_inh_sanctum' ? 0.88 : 1.0;
      const pulseScalar = Math.round((18 + world.build.level * 0.9) * modeScale * factor * computeInheritanceElemIncMultV43(world, elem));
      spawnOrMaintainPersistentObjectV4(world.persistentObjects, {
        uid: `sec_${kind}_f${world.frame}`, kind, ownerId: 'hero', carrierId: carrier,
        pos: { x: target.x, y: target.y }, spawnFrame: world.frame, endFrame: world.frame + 120,
        periodFrames: period, nextTickFrame: world.frame + period, maxCountGroup: `sec_${inhId}`, maxGroupInstances: 1,
        element: elem, basePulseScalar: pulseScalar, radius: 4, remainingCharges: null, terminationReason: null,
        sourcePenetration: world.hero.sourcePenetration,
      }, true, world.terminationsLog);
    }
  }
  if (world.frame % 35 === 15) {
    if (inhId === '7a_inh_prey_mark') {
      target.markedPrey = true;
      target.preyMarkEndFrame = Math.max(target.preyMarkEndFrame ?? 0, world.frame + 100);
      const rawMark = Math.round((16 + world.build.level * 0.85) * factor * computeInheritanceElemIncMultV43(world, 'phys'));
      settleOffenseV48(world, target, resolveSubEntityDamageAgainstEnemyV4(world, target, rawMark, 'phys', world.hero.sourcePenetration, true), 'phys', { kind: 'inheritance', sourceId: inhId });
    }
    if (inhId === '2b_inh_venom') {
      const ailMult = evaluateSecondaryResonanceAndTransmuteV4(world.build).resonanceAilmentMult;
      target.ailments.push({ instanceId: `sec_ven_${world.frame}_${world.nextEventSeq++}`, sourceKind: 'inheritance', element: 'poison', unamplifiedBasePerSec: (15 + world.build.level * 1.15) * factor * ailMult, remainingFrames: 80, dotMultiplier: 1.12 });
    }
    if (inhId === '5b_inh_thorns_active') {
      const pSec = evaluateSecondaryResonanceAndTransmuteV4(world.build, 0, Math.max(360, world.hero.liveArmor || 360));
      const raw = (24 + pSec.transmutedThornsBaseFlat + world.hero.liveArmor * 0.08) * pSec.resonanceThornsMult * factor * computeInheritanceElemIncMultV43(world, 'phys');
      settleOffenseV48(world, target, resolveSubEntityDamageAgainstEnemyV4(world, target, raw, 'phys', world.hero.sourcePenetration, true), 'phys', { kind: 'inheritance', sourceId: inhId });
    }
    if (inhId === '4b_inh_combat_leech' || inhId === '2a_inh_bone_salvage') {
      setHeroLifeV48(world, Math.min(world.hero.maxLife, world.hero.life + Math.round(16 * factor)), inhId, { kind: 'inheritance' });
      if (inhId === '4b_inh_combat_leech') {
        const rawLeech = Math.round((18 + world.build.level * 0.9) * factor * computeInheritanceElemIncMultV43(world, 'phys'));
        settleOffenseV48(world, target, resolveSubEntityDamageAgainstEnemyV4(world, target, rawLeech, 'phys', world.hero.sourcePenetration, true), 'phys', { kind: 'inheritance', sourceId: inhId });
      }
    }
  }
  if ((inhId === '8c_inh_focus_order' || inhId === '8c_inh_pack_mend' || inhId === '8c_inh_master_sync') && world.frame % 25 === 0) {
    const activeAllies = world.companions.filter((u) => u.state === 'ACTIVE' && (u.category === 'Beast' || u.category === 'Undead' || u.category === 'Mercenary'));
    if (activeAllies.length > 0) {
      if (inhId === '8c_inh_pack_mend') {
        for (const a of activeAllies) a.life = Math.min(a.maxLife, a.life + Math.round(18 * factor));
      } else {
        const raw = Math.round((20 + world.build.level * 0.8) * factor * computeInheritanceElemIncMultV43(world, 'phys'));
        settleOffenseV48(world, target, resolveSubEntityDamageAgainstEnemyV4(world, target, raw, 'phys', world.hero.sourcePenetration, true), 'phys', { kind: 'inheritance', sourceId: inhId });
      }
    }
  }
}

export function stepSecondaryInheritanceCadenceV4(
  world: SimBattleWorldV4, pools: EvaluatedSkillPoolsV4, lockTable: FrameResourceLockTableV4,
  events: CombatEventV4[], corpsePriorityOrder: 'hero_first' | 'construct_first' = 'hero_first',
): void {
  stepTriMasteryInheritanceCadenceV46(world, pools);
  const target = world.enemies.find((e) => e.life > 0);
  if (!target) return;
  const inhId = pools.secondaryIdentityUnlocked ? (world.build.secondary.inheritanceChoiceId ?? '') : '';
  const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
  const deathSentries = world.persistentObjects.filter((o) => o.kind === 'sentry' && o.terminationReason === null);
  const heroWantsCorpse = inhId === '2b_inh_corpse_explosion' && (world.cooldownEndFrames['sec_2b_ce'] ?? 0) <= world.frame && world.hero.mana >= 10;
  const sentryWantsCorpse = world.build.primaryMasteryId === '6A' && deathSentries.length > 0 && world.frame % 15 === 0;
  const findCorpse = () =>
    world.corpses.find((c) => c.consumedByEventSeq === null && world.frame < c.expireFrame && !isResourceLockedInFrameV4(lockTable, c.corpseUid))
    ?? world.corpses.find((c) => world.frame < c.expireFrame && isResourceLockedInFrameV4(lockTable, c.corpseUid));

  const tryHeroCe = () => {
    if (!heroWantsCorpse) return;
    const freeCorpse = findCorpse();
    if (!freeCorpse) {
      if ((world.cooldownEndFrames['sec_2b_art_corpse'] ?? 0) <= world.frame) {
        world.cooldownEndFrames['sec_2b_art_corpse'] = world.frame + 75;
        spawnBattlefieldCorpseV4(world.corpses, `sec_art_f${world.frame}`, 'artificial', world.frame, { x: target.x, y: target.y });
      }
      return;
    }
    if (!tryAcquireFrameResourceV4(lockTable, freeCorpse.corpseUid, 'hero:corpse_explosion', world.nextEventSeq, '无尸回退主循环').acquired) return;
    freeCorpse.consumedByEventSeq = world.nextEventSeq++;
    world.hero.mana = Math.max(0, world.hero.mana - 10);
    world.cooldownEndFrames['sec_2b_ce'] = world.frame + 25;
    const cbMult = evaluateSecondaryResonanceAndTransmuteV4(world.build).resonanceCorpseBlastMult;
    const rawCe = Math.round((56 + world.build.level * 1.6) * cbMult * Math.max(0.8, factor) * computeInheritanceElemIncMultV43(world, 'poison'));
    settleOffenseV48(world, target, resolveSubEntityDamageAgainstEnemyV4(world, target, rawCe, 'poison', world.hero.sourcePenetration, true), 'poison', { kind: 'inheritance', sourceId: inhId, rootId: 'sec_2b_ce', eventSeq: world.nextEventSeq });
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: 'sec_2b_ce', parentEventId: null, kind: 'corpse_locked', actorId: 'hero:corpse_explosion', detail: freeCorpse.corpseUid });
  };

  const trySentryCe = () => {
    if (!sentryWantsCorpse) return;
    const freeCorpse = findCorpse();
    if (!freeCorpse) return;
    const sentryId = `${deathSentries[0].uid}:death_sentry`;
    if (!tryAcquireFrameResourceV4(lockTable, freeCorpse.corpseUid, sentryId, world.nextEventSeq, '基础雷火射击').acquired) {
      applyOffenseDamageV48(world, target, 24 * computeInheritanceElemIncMultV43(world, 'light'), 'light', deathSentries[0].sourcePenetration, { kind: 'resident', sourceId: deathSentries[0].uid });
      return;
    }
    freeCorpse.consumedByEventSeq = world.nextEventSeq++;
    const cbMult = evaluateSecondaryResonanceAndTransmuteV4(world.build).resonanceCorpseBlastMult;
    const rawSentryCe = (54 + world.build.level * 1.4) * cbMult * computeInheritanceElemIncMultV43(world, 'fire');
    settleOffenseV48(world, target, resolveSubEntityDamageAgainstEnemyV4(world, target, rawSentryCe, 'fire', world.hero.sourcePenetration, true), 'fire', { kind: 'resident', sourceId: deathSentries[0].uid, rootId: 'sentry_ce', eventSeq: world.nextEventSeq });
    events.push({ frame: world.frame, eventSeq: world.nextEventSeq++, rootId: 'sentry_ce', parentEventId: null, kind: 'corpse_locked', actorId: sentryId, detail: freeCorpse.corpseUid });
  };

  if (corpsePriorityOrder === 'hero_first') { tryHeroCe(); trySentryCe(); }
  else { trySentryCe(); tryHeroCe(); }
  stepPeriodicSecondaryObjectsAnd8C(world, inhId, factor, target);
  stepClassExpertiseInheritanceCadenceV44(world, inhId, factor, target);
}

export function ensureMercenaryTimedReviveV4(world: SimBattleWorldV4): void {
  for (const u of world.companions) {
    if (u.category === 'Mercenary' && u.life <= 0 && u.state !== 'DOWNED_IN_PLACE') {
      u.state = 'DOWNED_IN_PLACE';
      u.reviveEndFrame = world.frame + DEFAULT_MERC_REVIVE_FRAMES_V4;
    }
  }
}
