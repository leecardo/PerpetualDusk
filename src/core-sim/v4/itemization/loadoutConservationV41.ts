/**
 * PerpetualDusk V4.1 · Town Conservation & SimBattleWorldV4 Loadout Application Helper
 * Extracted from `loadoutAggregatorV41.ts` to keep module size comfortably under V4 hygiene caps.
 */

import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import type { CompiledLoadoutSnapshotV41 } from './loadoutAggregatorV41.js';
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
  h.maxLife = snapshot.maxLife;
  h.life = Math.min(h.life, snapshot.maxLife);
  h.maxMana = snapshot.maxMana;
  h.mana = Math.min(h.mana, Math.max(0, snapshot.maxMana - h.reservedMana));
  h.manaRegenPerSec = snapshot.manaRegenPerSec;
  h.lifeRegenPerSec = snapshot.lifeRegenPerSec;
  h.liveArmor = snapshot.liveArmor;
  h.shieldBlockChance = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.blockChance : 0;
  h.weaponParryChance = snapshot.weaponParryChance;
  h.manaShieldRatio = snapshot.manaShieldRatio;
  h.summonCap = snapshot.summonCap;
  h.constructCap = snapshot.constructCap;
  h.weaponMainPhys = snapshot.mainHandCarrier?.actionBaseKind === 'W' ? snapshot.mainHandCarrier.effectivePhys : 0;
  h.weaponMainLocalFlatLight = snapshot.mainHandCarrier?.localFlat[3] ?? 0;
  h.weaponOffPhys = snapshot.offHandCarrier?.actionBaseKind === 'W' ? snapshot.offHandCarrier.effectivePhys : 0;
  h.weaponOffLocalFlatFire = snapshot.offHandCarrier?.localFlat[1] ?? 0;
  h.equippedShieldPhys = snapshot.offHandCarrier?.actionBaseKind === 'B' ? snapshot.offHandCarrier.effectivePhys : 0;
  h.equippedBootPhys = snapshot.bootCarrier ? snapshot.bootCarrier.effectiveKickPhys : 0;
  h.clawBodyOverride = (20 + 4.2 * (world.build.level - 1)) * (1 + snapshot.clawBodyScale) + snapshot.clawBodyFlat[0];
  h.softSkills = snapshot.softSkills;
  h.sunderAuthorized = snapshot.sunderAuthorizedMask;
  h.sourcePenetration = snapshot.sourcePenetration;
  h.spellAddedFlat = snapshot.spellAddedFlat;
  h.physDrPct = snapshot.physDrPct;
  h.physVuln = snapshot.physVuln;
  h.effectiveResistances = snapshot.effectiveResistances;
  h.maxResCaps = snapshot.maxResCaps;
  h.v41DefenseWired = true;

  syncEquipmentEffectsV41(world, snapshot);
  evictOverflowSummonsLifo(world, snapshot.summonCap);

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
