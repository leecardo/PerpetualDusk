/**
 * PerpetualDusk V4.6 · Complete 21-Mastery Runtime Handler Lookup Table
 * Covers all 8 classes, 21 primary masteries, 42 L/R branches, and 21 bespoke 30-pt awakenings.
 */

import { ICE_FIRE_EVOCATION_1B_HANDLER } from './c1_elementalist/iceFireEvocation1B.js';
import { THUNDER_ARCANA_1A_HANDLER } from './c1_elementalist/thunderArcana1A.js';
import { CURSE_HEX_2C_HANDLER } from './c2_necromancer/curseHex2C.js';
import { PLAGUE_REMAINS_2B_HANDLER } from './c2_necromancer/plagueRemains2B.js';
import { UNDEAD_COMMAND_2A_HANDLER } from './c2_necromancer/undeadCommand2A.js';
import { ASTRAL_ORBIT_3A_HANDLER, GRAVITY_COLLAPSE_3B_HANDLER } from './c3_astromancer/astralHandlers3A3B.js';
import { SUNDERING_COLOSSUS_4C_HANDLER } from './c4_bloodsworn/sunderingColossus4C.js';
import { BOILING_BLOOD_4B_HANDLER, TWIN_BLADE_FURY_4A_HANDLER } from './c4_bloodsworn/twinAndBlood4A4B.js';
import { HYMN_AURA_5C_HANDLER } from './c5_paladin/hymnAura5C.js';
import { AEGIS_VERDICT_5B_HANDLER, BLESSED_HAMMER_5A_HANDLER } from './c5_paladin/paladinHandlers5A5B.js';
import { MECHANIST_TRAPS_6A_HANDLER, PHOENIX_MARTIAL_6B_HANDLER } from './c6_assassin/assassinHandlers6A6B.js';
import { SHADOW_ARTS_6C_HANDLER } from './c6_assassin/shadowArts6C.js';
import { FISSION_THROWING_7B_HANDLER, SKY_PIERCER_7A_HANDLER } from './c7_ranger/rangerHandlers7A7B.js';
import { BEAST_MASTERY_8C_HANDLER } from './c8_druid/beastMastery8C.js';
import { FERAL_SHAPESHIFT_8B_HANDLER } from './c8_druid/feralShapeshift8B.js';
import { NATURAL_CATACLYSM_8A_HANDLER } from './c8_druid/naturalCataclysm8A.js';
import type { PrimaryMasteryRuntimeHandlerV4 } from './runtimeHandlerTypes.js';

let _handlerMap: Readonly<Record<string, PrimaryMasteryRuntimeHandlerV4>> | null = null;

function getHandlerMap(): Readonly<Record<string, PrimaryMasteryRuntimeHandlerV4>> {
  if (!_handlerMap) {
    _handlerMap = Object.freeze({
      '1A': THUNDER_ARCANA_1A_HANDLER,
      '1B': ICE_FIRE_EVOCATION_1B_HANDLER,
      '2A': UNDEAD_COMMAND_2A_HANDLER,
      '2B': PLAGUE_REMAINS_2B_HANDLER,
      '2C': CURSE_HEX_2C_HANDLER,
      '3A': ASTRAL_ORBIT_3A_HANDLER,
      '3B': GRAVITY_COLLAPSE_3B_HANDLER,
      '4A': TWIN_BLADE_FURY_4A_HANDLER,
      '4B': BOILING_BLOOD_4B_HANDLER,
      '4C': SUNDERING_COLOSSUS_4C_HANDLER,
      '5A': BLESSED_HAMMER_5A_HANDLER,
      '5B': AEGIS_VERDICT_5B_HANDLER,
      '5C': HYMN_AURA_5C_HANDLER,
      '6A': MECHANIST_TRAPS_6A_HANDLER,
      '6B': PHOENIX_MARTIAL_6B_HANDLER,
      '6C': SHADOW_ARTS_6C_HANDLER,
      '7A': SKY_PIERCER_7A_HANDLER,
      '7B': FISSION_THROWING_7B_HANDLER,
      '8A': NATURAL_CATACLYSM_8A_HANDLER,
      '8B': FERAL_SHAPESHIFT_8B_HANDLER,
      '8C': BEAST_MASTERY_8C_HANDLER,
    });
  }
  return _handlerMap;
}

export function getPrimaryMasteryHandlerV4(masteryId: string): PrimaryMasteryRuntimeHandlerV4 | undefined {
  return getHandlerMap()[masteryId];
}

export function listImplementedPrimaryMasteryIdsV4(): readonly string[] {
  return Object.keys(getHandlerMap());
}

export const listImplementedVerticalPrototypeIdsV4 = listImplementedPrimaryMasteryIdsV4;
