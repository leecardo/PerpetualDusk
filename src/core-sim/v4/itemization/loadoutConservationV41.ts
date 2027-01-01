/**
 * PerpetualDusk V4.1 / V4.6 · Town Conservation & SimBattleWorldV4 Loadout Application Helper
 */

import { evaluateEffectiveClawBodyPhysV43 } from '../foundation/softCurves.js';
import { computeSkill1AManaShieldTargetV43 } from '../masteries/c1_elementalist/thunderArcana1A.js';
import { inheritanceContinuousFactorV4, refreshInheritanceGearBonusesV4 } from '../masteries/secondaryAndKeystone/secondaryInheritanceRuntime.js';
import {
  applyResonancePassivesToWorldHeroV44,
  evaluateWorldSecondaryPassivesV43,
} from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { recomputeHeroManaReservationV46 } from '../masteries/triMasteryStatusHelpersV46.js';
import { evaluateSkillPoolsV4 } from '../progression/skillPools.js';
import { parryWithGear4AV48 } from '../masteries/tacticalSlotMartialRangedV44.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { syncActiveCompanionStatsOnLoadoutChangeV43 } from '../runtime/summonSyncV43.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { extractCarrierLocalSpeedsV43 } from './loadoutCapsAndCarriersV43.js';
import { tacticalFloorV41 } from './combatEffectsV41.js';

export function syncNonDestructiveAvoidanceV43(world: SimBattleWorldV4, snap: CompiledLoadoutSnapshotV41,
  pools = evaluateSkillPoolsV4(world.build, snap.softSkills)): void {
  const h = world.hero;
  h.dodgeChance = snap.dodgeChance;
  syncLoadoutAvoidanceV48(world, snap, pools.effectiveSlotLevels);
  const hadSkillMs = world.build.primaryMasteryId === '1A' && (h.skillManaFloor ?? 0) >= 8;
  const hasInhMs =
    world.build.secondary.kind !== 'none' &&
    world.build.secondary.inheritanceChoiceId === '1a_inh_mana_shield' &&
    pools.inheritanceMilestoneTier > 0;
  h.gearManaShieldRatio = snap.manaShieldRatio;
  if (hadSkillMs) {
    h.manaShieldRatio = computeSkill1AManaShieldTargetV43(snap.manaShieldRatio, pools.effectiveSlotLevels.U);
  } else if (hasInhMs) {
    const factor = inheritanceContinuousFactorV4(pools.inheritanceMilestoneTier, pools.effectiveInheritanceLevel);
    h.manaShieldRatio = Math.min(0.75, snap.manaShieldRatio + 0.22 * Math.min(1.5, factor));
    h.skillManaFloor = Math.max(h.skillManaFloor ?? 0, 10);
  } else {
    h.manaShieldRatio = snap.manaShieldRatio;
    if (world.build.primaryMasteryId !== '1A' && (h.skillManaFloor ?? 0) > 0) h.skillManaFloor = 0;
  }
}
function syncLoadoutAvoidanceV48(world: SimBattleWorldV4, snap: CompiledLoadoutSnapshotV41, levels: { T: number; U: number }): void {
  world.equipmentLoadout = snap.compilerLoadout; // Resonance checks the incoming shield before effect sync.
  const h = world.hero;
  const shield = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : undefined;
  h.gearBlockChance = shield?.blockChance ?? 0;
  h.shieldBlockChance = shield && h.activeAuraId === '5b_aura_bastion_thorns'
    ? Math.min(0.75, Math.max(h.gearBlockChance, 0.35) + 0.08 + levels.U * 0.01)
    : h.gearBlockChance;
  h.gearParryChance = snap.weaponParryChance;
  // The timed window ends, but the stance persists. Resonance alone never activates it.
  h.weaponParryChance = world.build.primaryMasteryId === '4A' && (h.parry4AWindowEndFrame ?? 0) > 0
    ? parryWithGear4AV48(snap.weaponParryChance, levels.T) : snap.weaponParryChance;
}
export function syncEquipmentEffectsV41(world: SimBattleWorldV4, snapshot: CompiledLoadoutSnapshotV41): void {
  world.equipmentLoadout = snapshot.compilerLoadout;
  const h = world.hero;
  const secP = world.build?.secondary ? evaluateWorldSecondaryPassivesV43(world) : null;
  const ailAdd = secP ? (secP.resonanceAilmentMult - 1) * 100 + secP.transmutedPoisonBleedMagPct : 0;
  const projAdd = secP?.resonanceProjectileSpeedPct ?? 0;
  const dualAdd = secP?.resonanceDualAilmentReactionPct ?? 0;
  h.combatEffects = (ailAdd !== 0 || projAdd !== 0 || dualAdd !== 0)
    ? {
        ...snapshot.combatEffects,
        ailmentMagnitudePct: snapshot.combatEffects.ailmentMagnitudePct + ailAdd,
        projectileSpeedPct: snapshot.combatEffects.projectileSpeedPct + projAdd,
        dualAilmentReactionPct: snapshot.combatEffects.dualAilmentReactionPct + dualAdd,
      }
    : snapshot.combatEffects;
  h.manaTacticalFloor = Math.max(h.skillManaFloor ?? 0, tacticalFloorV41(Math.max(0, h.maxMana - h.reservedMana), h.combatEffects));
  h.selfBurnEnabled = snapshot.selfBurnGranted;
  if (!h.selfBurnEnabled) h.selfBurnState = 'INACTIVE';
  else if (h.selfBurnState === 'INACTIVE') h.selfBurnState = h.life <= h.maxLife * 0.20 ? 'PAUSED' : 'ACTIVE';
  const procBonus = secP ? Math.max(0, secP.transmutedProcChanceBonus) / 100 : 0;
  const scaledEqTriggers = procBonus > 0
    ? snapshot.equipmentTriggers.map((t) => t.baseChance >= 0.95 ? t : ({ ...t, baseChance: Math.min(0.95, t.baseChance + procBonus) }))
    : snapshot.equipmentTriggers;
  world.triggers = [...world.triggers.filter((t) => t.triggerId !== 'v4_starter_arc_proc' && !t.triggerId.startsWith('hero:')), ...scaledEqTriggers];
}

function evictOverflowSummonsLifo(world: SimBattleWorldV4, nextCap: number): void {
  let usedCap = world.companions.filter((c) => c.summonCapCost > 0).reduce((sum, c) => sum + c.summonCapCost, 0);
  while (usedCap > nextCap) {
    let removeIdx = -1;
    for (let i = world.companions.length - 1; i >= 0; i--) {
      if (world.companions[i].summonCapCost > 0) {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx < 0) break;
    usedCap -= world.companions[removeIdx].summonCapCost;
    world.companions.splice(removeIdx, 1);
  }
}

function assignRawCarriersAndSpeedsV44(world: SimBattleWorldV4, snapshot: CompiledLoadoutSnapshotV41): void {
  const h = world.hero;
  const lvl = Math.max(1, world.build.level);
  const speeds = extractCarrierLocalSpeedsV43(snapshot.mainHandCarrier, snapshot.offHandCarrier, snapshot.bootCarrier);
  const main = snapshot.mainHandCarrier?.actionBaseKind === 'W' ? snapshot.mainHandCarrier : undefined;
  const off = snapshot.offHandCarrier?.actionBaseKind === 'W' ? snapshot.offHandCarrier : undefined;
  const shield = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier : undefined;
  h.globalIasPct = snapshot.globalIasPct;
  h.mainHandLocalIasPct = speeds.mainHandLocalIasPct;
  h.offHandLocalIasPct = speeds.offHandLocalIasPct;
  h.shieldLocalIasPct = speeds.shieldLocalIasPct;
  h.bootLocalIasPct = speeds.bootLocalIasPct;
  h.deploySpeedPct = snapshot.deploySpeedPct;
  h.globalFcrPct = snapshot.globalFcrPct;
  h.globalFhrPct = snapshot.globalFhrPct;
  h.dualWieldWeapons = Boolean((main && off) || (!snapshot.mainHandCarrier && !snapshot.offHandCarrier && snapshot.compilerLoadout?.mainHand?.slotKind === 'weapon' && snapshot.compilerLoadout?.offHand?.slotKind === 'weapon'));
  h.globalCritChance = snapshot.globalCritChance;
  h.globalCritMultiBonus = snapshot.globalCritMultiBonus;
  h.weaponMainCrit = 0.05 + (main?.localCritChance ?? 0);
  h.weaponOffCrit = 0.05 + (off?.localCritChance ?? 0);
  h.weaponMainPhys = main?.basePhys ?? 0;
  h.weaponMainLocalEd = main?.localEd ?? 0;
  h.weaponMainLocalFlat = main?.localFlat;
  h.weaponMainLocalFlatLight = main?.localFlat[3] ?? 0;
  h.weaponOffPhys = off?.basePhys ?? 0;
  h.weaponOffLocalEd = off?.localEd ?? 0;
  h.weaponOffLocalFlat = off?.localFlat;
  h.weaponOffLocalFlatFire = off?.localFlat[1] ?? 0;
  h.equippedShieldPhys = shield?.basePhys ?? 0;
  h.equippedShieldLocalEd = shield?.localEd ?? 0;
  h.shieldFlat = shield?.localFlat;
  h.equippedBootPhys = snapshot.bootCarrier?.baseKickPhys ?? 0;
  h.equippedBootLocalEd = snapshot.bootCarrier?.localBootEd ?? 0;
  h.bootFlat = snapshot.bootCarrier?.localBootFlat;
  h.clawBodyOverride = evaluateEffectiveClawBodyPhysV43(lvl, snapshot.clawBodyScale, 0);
  h.clawBodyScale = snapshot.clawBodyScale;
  h.bodyFlat = snapshot.clawBodyFlat;
  h.moveSpeedPct = snapshot.moveSpeedPct;
}

export function applyCompiledLoadoutWithConservationV41(
  world: SimBattleWorldV4,
  snapshot: CompiledLoadoutSnapshotV41,
  persistedEquipCooldowns: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const h = world.hero;
  const pools = evaluateSkillPoolsV4(world.build, snapshot.softSkills);
  h.maxLife = snapshot.maxLife;
  h.life = Math.min(h.life, snapshot.maxLife);
  h.maxMana = snapshot.maxMana;
  h.manaReservationEfficiency = Math.max(0, Math.min(0.60, snapshot.manaReservationEfficiency ?? 0));
  h.v46Stats = snapshot.v46Stats;
  h.chillImmune = Boolean(snapshot.v46Stats?.chillImmune);
  h.permGearManaReservationEfficiency = snapshot.manaReservationEfficiency;
  h.permGearDodgeChance = snapshot.dodgeChance;
  h.permGearWeaponParryChance = snapshot.weaponParryChance;
  h.manaRegenPerSec = snapshot.manaRegenPerSec;
  h.lifeRegenPerSec = snapshot.lifeRegenPerSec;
  h.liveArmor = snapshot.liveArmor;
  syncNonDestructiveAvoidanceV43(world, snapshot, pools);
  h.commandPerm = snapshot.commandPerm;
  h.summonCap = snapshot.summonCap;
  h.summonDamageInc = snapshot.summonDamageInc;
  h.summonIasPct = snapshot.summonIasPct;
  h.summonLifeInc = snapshot.summonLifeInc;
  h.constructCap = snapshot.constructCap;
  assignRawCarriersAndSpeedsV44(world, snapshot);
  h.softSkills = snapshot.softSkills;
  h.sunderAuthorized = snapshot.sunderAuthorizedMask;
  h.sourcePenetration = snapshot.sourcePenetration;
  h.spellAddedFlat = snapshot.spellAddedFlat;
  h.globalIncByElement = snapshot.globalIncByElement;
  h.stage2Conversions = snapshot.stage2Conversions;
  h.physDrPct = snapshot.physDrPct;
  h.physVuln = snapshot.physVuln;
  h.effectiveResistances = snapshot.effectiveResistances;
  h.maxResCaps = snapshot.maxResCaps;
  h.finalPermStats = snapshot.heroWear.finalPermStats;
  h.attackLeechRate = (Math.max(0, snapshot.lifeLeechPct) / 100) * 0.35;
  h.manaLeechRate = (Math.max(0, snapshot.manaLeechPct) / 100) * 0.22;
  h.lifeOnHitFlat = Math.max(0, snapshot.lifeOnHit);
  h.v41DefenseWired = true;

  h.masteryDotMitigationPct = h.curseResistPct = h.debuffedEnemyDmgRedRatioV46 = 0;
  h.combatEffects = snapshot.combatEffects;
  applyResonancePassivesToWorldHeroV44(world, true);
  refreshInheritanceGearBonusesV4(world, pools);
  const managedResv = world.build.primaryMasteryId === '5C' || Boolean(h.activeAuraId) ||
    (world.build.secondary.kind === 'dual_class' && (world.build.secondary.inheritanceChoiceId === '5c_inh_wrath_aura' || world.build.secondary.inheritanceChoiceId === '5a_inh_blessing'));
  if (managedResv) recomputeHeroManaReservationV46(world);
  else {
    h.reservedMana = Math.max(0, Math.min(h.maxMana, h.reservedMana ?? 0));
    h.mana = Math.min(h.mana, Math.max(0, h.maxMana - h.reservedMana));
  }
  syncEquipmentEffectsV41(world, snapshot);
  evictOverflowSummonsLifo(world, snapshot.summonCap);
  syncActiveCompanionStatsOnLoadoutChangeV43(world);

  const mergedIcds: Record<string, number> = {};
  for (const [k, endF] of Object.entries(persistedEquipCooldowns)) {
    if (endF > world.frame) mergedIcds[k] = endF;
  }
  for (const [k, endF] of Object.entries(world.triggerBook.personalIcdEnd)) {
    if (endF > world.frame) mergedIcds[k] = Math.max(mergedIcds[k] ?? 0, endF);
  }
  Object.assign(world.triggerBook.personalIcdEnd, mergedIcds);
  return mergedIcds;
}
