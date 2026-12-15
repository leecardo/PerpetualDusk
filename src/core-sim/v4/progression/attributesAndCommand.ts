/**
 * PerpetualDusk V4 · Four Base Attributes, Decoupled Mana Regen & Command 3-Panel Model
 * Separates X_perm (for gear requirements, summon cap & transmutation) from combat temp buffs.
 */

import { computeSoftCommandPointsV4 } from '../foundation/softCurves.js';

export interface FourAttributesV4 {
  readonly str: number;
  readonly dex: number;
  readonly vit: number;
  readonly ene: number;
}

export interface AttributeDerivationInputV4 {
  readonly level: number;
  readonly allocated: FourAttributesV4;
  readonly permGear?: Partial<FourAttributesV4>;
  readonly tempBuff?: Partial<FourAttributesV4>;
  readonly flatMaxLife?: number;
  readonly incMaxLife?: number;
  readonly flatMaxMana?: number;
  readonly incMaxMana?: number;
  readonly flatManaRegenPerSec?: number;
  readonly incManaRegen?: number;
}

export interface DerivedAttributesAndPoolsV4 {
  readonly perm: FourAttributesV4;
  readonly total: FourAttributesV4;
  /** Master naked permanent life (90 + 10*(L-1) + 5*Vit_perm) used by summon base scaling */
  readonly nakedPermLife: number;
  readonly baseLife: number;
  readonly maxLife: number;
  readonly baseMana: number;
  readonly maxMana: number;
  readonly baseManaRegenPerSec: number;
  readonly totalManaRegenPerSec: number;
}

const BASE_ATTR_V4 = 10;

export function deriveAttributesAndPoolsV4(input: AttributeDerivationInputV4): DerivedAttributesAndPoolsV4 {
  const L = Math.max(1, Math.min(99, Math.floor(input.level)));
  const perm: FourAttributesV4 = {
    str: Math.max(0, BASE_ATTR_V4 + (input.allocated.str || 0) + (input.permGear?.str || 0)),
    dex: Math.max(0, BASE_ATTR_V4 + (input.allocated.dex || 0) + (input.permGear?.dex || 0)),
    vit: Math.max(0, BASE_ATTR_V4 + (input.allocated.vit || 0) + (input.permGear?.vit || 0)),
    ene: Math.max(0, BASE_ATTR_V4 + (input.allocated.ene || 0) + (input.permGear?.ene || 0)),
  };
  const total: FourAttributesV4 = {
    str: Math.max(0, perm.str + (input.tempBuff?.str || 0)),
    dex: Math.max(0, perm.dex + (input.tempBuff?.dex || 0)),
    vit: Math.max(0, perm.vit + (input.tempBuff?.vit || 0)),
    ene: Math.max(0, perm.ene + (input.tempBuff?.ene || 0)),
  };

  const nakedPermLife = 90 + 10 * (L - 1) + 5 * perm.vit;
  const baseLife = 90 + 10 * (L - 1) + 5 * total.vit;
  const maxLife = Math.max(1, (baseLife + (input.flatMaxLife || 0)) * Math.max(0, 1 + (input.incMaxLife || 0)));

  const baseMana = 50 + 3 * (L - 1) + 3 * total.ene;
  const maxMana = Math.max(0, (baseMana + (input.flatMaxMana || 0)) * Math.max(0, 1 + (input.incMaxMana || 0)));

  const baseManaRegenPerSec = 3.5 + 0.04 * L + 0.035 * total.ene + 0.012 * maxMana;
  const totalManaRegenPerSec = Math.max(
    0,
    (baseManaRegenPerSec + (input.flatManaRegenPerSec || 0)) * Math.max(0, 1 + (input.incManaRegen || 0)),
  );

  return {
    perm,
    total,
    nakedPermLife,
    baseLife,
    maxLife,
    baseMana,
    maxMana,
    baseManaRegenPerSec,
    totalManaRegenPerSec,
  };
}

export interface CommandPanelModelV4 {
  readonly commandPerm: number;
  readonly commandTotal: number;
  readonly incUnitDamage: number;
  readonly incUnitLife: number;
  readonly summonCap: number;
  readonly transmuteInputPerm: number;
}

export function deriveCommandModelV4(params: {
  readonly commandPerm: number;
  readonly commandTempBuff?: number;
  readonly authorizedCapBonus?: number;
}): CommandPanelModelV4 {
  const commandPerm = Math.max(0, Number.isFinite(params.commandPerm) ? params.commandPerm : 0);
  const commandTotal = Math.max(0, commandPerm + (params.commandTempBuff || 0));
  const softCmd = computeSoftCommandPointsV4(commandTotal);
  const capBonus = Math.max(0, Math.floor(params.authorizedCapBonus || 0));
  const summonCap = Math.min(12, 6 + Math.floor(commandPerm / 20) + capBonus);

  return {
    commandPerm,
    commandTotal,
    incUnitDamage: 0.01 * softCmd,
    incUnitLife: 0.008 * softCmd,
    summonCap,
    transmuteInputPerm: commandPerm,
  };
}
