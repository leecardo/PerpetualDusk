/**
 * PerpetualDusk V4.1 · Town Conservation & SimBattleWorldV4 Loadout Application Helper
 * Extracted from `loadoutAggregatorV41.ts` to keep module size comfortably under V4 hygiene caps.
 */

import { evaluateEffectiveClawBodyPhysV43 } from '../foundation/softCurves.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { syncActiveCompanionStatsOnLoadoutChangeV43 } from '../runtime/summonSyncV43.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
import { extractCarrierLocalSpeedsV43 } from './loadoutCapsAndCarriersV43.js';
import { tacticalFloorV41 } from './combatEffectsV41.js';

export function syncEquipmentEffectsV41(world: SimBattleWorldV4, snapshot: CompiledLoadoutSnapshotV41): void {
  world.equipmentLoadout = snapshot.compilerLoadout;
  const h = world.hero;
  h.combatEffects = snapshot.combatEffects;
  h.manaTacticalFloor = Math.max(h.skillManaFloor ?? 0, tacticalFloorV41(Math.max(0, h.maxMana - h.reservedMana), h.combatEffects));
  h.selfBurnEnabled = snapshot.selfBurnGranted;
  if (!h.selfBurnEnabled) h.selfBurnState = 'INACTIVE';
  else if (h.selfBurnState === 'INACTIVE') h.selfBurnState = h.life <= h.maxLife * 0.20 ? 'PAUSED' : 'ACTIVE';
  world.triggers = [...world.triggers.filter(t => t.triggerId !== 'v4_starter_arc_proc' && !t.triggerId.startsWith('hero:')), ...snapshot.equipmentTriggers];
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

export function applyCompiledLoadoutWithConservationV41(
  world: SimBattleWorldV4,
  snapshot: CompiledLoadoutSnapshotV41,
  persistedEquipCooldowns: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const h = world.hero;
  const speeds = extractCarrierLocalSpeedsV43(snapshot.mainHandCarrier, snapshot.offHandCarrier, snapshot.bootCarrier);
  h.maxLife = snapshot.maxLife;
  h.life = Math.min(h.life, snapshot.maxLife);
  h.maxMana = snapshot.maxMana;
  h.manaReservationEfficiency = Math.max(0, Math.min(0.60, snapshot.manaReservationEfficiency ?? 0));
  if (h.activeAuraId) {
    const baseRatio = h.activeAuraId === 'sec_5a_blessing' ? 0.15 : 0.20;
    h.reservedMana = Math.floor(h.maxMana * baseRatio * (1 - h.manaReservationEfficiency));
  }
  h.mana = Math.min(h.mana, Math.max(0, snapshot.maxMana - h.reservedMana));
  h.manaRegenPerSec = snapshot.manaRegenPerSec;
  h.lifeRegenPerSec = snapshot.lifeRegenPerSec;
  h.liveArmor = snapshot.liveArmor;
  h.shieldBlockChance = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.blockChance : 0;
  h.weaponParryChance = snapshot.weaponParryChance;
  h.manaShieldRatio = snapshot.manaShieldRatio;
  h.dodgeChance = snapshot.dodgeChance;
  h.commandPerm = snapshot.commandPerm;
  h.summonCap = snapshot.summonCap;
  h.summonDamageInc = snapshot.summonDamageInc;
  h.summonIasPct = snapshot.summonIasPct;
  h.summonLifeInc = snapshot.summonLifeInc;
  h.constructCap = snapshot.constructCap;
  h.globalIasPct = snapshot.globalIasPct;
  h.mainHandLocalIasPct = speeds.mainHandLocalIasPct;
  h.offHandLocalIasPct = speeds.offHandLocalIasPct;
  h.shieldLocalIasPct = speeds.shieldLocalIasPct;
  h.bootLocalIasPct = speeds.bootLocalIasPct;
  h.deploySpeedPct = snapshot.deploySpeedPct;
  h.globalFcrPct = snapshot.globalFcrPct;
  h.globalFhrPct = snapshot.globalFhrPct;
  h.weaponMainPhys = snapshot.mainHandCarrier?.actionBaseKind === 'W' ? snapshot.mainHandCarrier.effectivePhys : 0;
  h.weaponMainLocalEd = snapshot.mainHandCarrier?.localEd ?? 0;
  h.weaponMainLocalFlat = snapshot.mainHandCarrier?.localFlat;
  h.weaponMainLocalFlatLight = snapshot.mainHandCarrier?.localFlat[3] ?? 0;
  h.weaponOffPhys = snapshot.offHandCarrier?.actionBaseKind === 'W' ? snapshot.offHandCarrier.effectivePhys : 0;
  h.weaponOffLocalEd = snapshot.offHandCarrier?.localEd ?? 0;
  h.weaponOffLocalFlat = snapshot.offHandCarrier?.localFlat;
  h.weaponOffLocalFlatFire = snapshot.offHandCarrier?.localFlat[1] ?? 0;
  h.equippedShieldPhys = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.effectivePhys : 0;
  h.equippedShieldLocalEd = snapshot.offHandCarrier?.localEd ?? 0;
  h.shieldFlat = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.localFlat : undefined;
  h.equippedBootPhys = snapshot.bootCarrier ? snapshot.bootCarrier.effectiveKickPhys : 0;
  h.equippedBootLocalEd = snapshot.bootCarrier?.localBootEd ?? 0;
  h.bootFlat = snapshot.bootCarrier?.localBootFlat;
  h.clawBodyOverride = evaluateEffectiveClawBodyPhysV43(world.build.level, snapshot.clawBodyScale, 0);
  h.bodyFlat = snapshot.clawBodyFlat;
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
