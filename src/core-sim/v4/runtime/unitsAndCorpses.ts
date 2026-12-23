/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Four Entity Categories (Beast, Undead, Mercenary, Construct) & Corpses
 * - Beast: DOWNED_IN_PLACE at 0 HP (occupies capacity, auto-revive timer, zero corpse, non-sacrificable)
 * - Undead: destroyed at 0 HP freeing capacity (passive_death vs active_sacrifice)
 * - Mercenary: independent 1-slot companion with auto-revive
 * - Construct: independent construct capacity (6/9/12, tower <= 4, <= 2 families)
 * - Corpses: capped at 12 active battlefield corpses (`MAX_BATTLEFIELD_CORPSES_V4 = 12`)
 */

import type { CorpseKindV4, ElementV4, EntityCategoryV4, Vec6 } from '../contracts/index.js';

export const MAX_BATTLEFIELD_CORPSES_V4 = 12;
export const CORPSE_LIFETIME_FRAMES_V4 = 250;
export const DEFAULT_BEAST_REVIVE_FRAMES_V4 = 125;
export const DEFAULT_MERC_REVIVE_FRAMES_V4 = 150;

export type CompanionSpeciesOrRoleV4 =
  | 'skeleton_warrior'
  | 'skeleton_guard'
  | 'skeleton_mage'
  | 'golem'
  | 'wolf'
  | 'bear'
  | 'raven'
  | 'vine'
  | 'mercenary'
  | 'sentry'
  | 'heavy_sentry'
  | 'trap'
  | 'mine'
  | 'blade';

export interface CompanionEntityV4 {
  readonly uid: string;
  readonly category: EntityCategoryV4;
  readonly role: CompanionSpeciesOrRoleV4;
  readonly summonCapCost: number;
  readonly constructCapCost: number;
  state: 'ACTIVE' | 'DOWNED_IN_PLACE';
  life: number;
  maxLife: number;
  attackScalar: number;
  readonly attackElement?: ElementV4;
  sourcePenetration?: Vec6;
  damageReductionRatio?: number;
  damageReductionEndFrame?: number;
  controlImmuneEndFrame?: number;
  frenzyIasPct?: number;
  frenzyIasEndFrame?: number;
  actionIntervalFrames: number;
  baseUnscaledMaxLife?: number;
  baseUnscaledAttackScalar?: number;
  baseActionIntervalFrames?: number;
  nextActionFrame: number;
  reviveEndFrame: number | null;
  pos: { x: number; y: number };
}

export interface BattlefieldCorpseV4 {
  readonly corpseUid: string;
  readonly kind: CorpseKindV4;
  readonly spawnFrame: number;
  readonly expireFrame: number;
  readonly pos: { x: number; y: number };
  consumedByEventSeq: number | null;
}

export function computeUsedSummonCapacityV4(units: readonly CompanionEntityV4[]): number {
  let used = 0;
  for (const u of units) {
    if (u.category === 'Beast' || u.category === 'Undead') {
      // Note: DOWNED_IN_PLACE Beasts strictly continue occupying summon capacity!
      used += u.summonCapCost;
    }
  }
  return used;
}

export function computeUsedConstructCapacityV4(units: readonly CompanionEntityV4[]): {
  readonly usedCap: number;
  readonly towerCount: number;
  readonly distinctFamilies: number;
} {
  let usedCap = 0;
  let towerCount = 0;
  const families = new Set<string>();
  for (const u of units) {
    if (u.category !== 'Construct') continue;
    usedCap += u.constructCapCost;
    if (u.role === 'sentry' || u.role === 'heavy_sentry') towerCount += 1;
    families.add(u.role === 'heavy_sentry' ? 'sentry' : u.role);
  }
  return { usedCap, towerCount, distinctFamilies: families.size };
}

export function applyDamageToCompanionV4(
  unit: CompanionEntityV4,
  damage: number,
  frame: number,
): 'unchanged' | 'beast_downed' | 'mercenary_downed' | 'undead_passive_death' {
  if (unit.category === 'Construct' || unit.state === 'DOWNED_IN_PLACE' || damage <= 0) {
    return 'unchanged';
  }
  const dr = (unit.damageReductionEndFrame ?? 0) > frame
    ? Math.max(0, Math.min(0.85, unit.damageReductionRatio ?? 0))
    : 0;
  const mitigatedDmg = damage * (1 - dr);
  unit.life = Math.max(0, unit.life - mitigatedDmg);
  if (unit.life > 0) return 'unchanged';

  if (unit.category === 'Beast') {
    unit.state = 'DOWNED_IN_PLACE';
    unit.reviveEndFrame = frame + DEFAULT_BEAST_REVIVE_FRAMES_V4;
    return 'beast_downed';
  }
  if (unit.category === 'Mercenary') {
    unit.state = 'DOWNED_IN_PLACE';
    unit.reviveEndFrame = frame + DEFAULT_MERC_REVIVE_FRAMES_V4;
    return 'mercenary_downed';
  }
  return 'undead_passive_death';
}

export function stepDownedRevivalsAndCorpsesV4(
  units: CompanionEntityV4[],
  corpses: BattlefieldCorpseV4[],
  frame: number,
): {
  readonly revivedUnitUids: readonly string[];
  readonly activeCorpses: BattlefieldCorpseV4[];
} {
  const revivedUnitUids: string[] = [];
  for (const u of units) {
    if (u.state === 'DOWNED_IN_PLACE' && u.reviveEndFrame !== null && frame >= u.reviveEndFrame) {
      u.state = 'ACTIVE';
      u.life = u.maxLife;
      u.reviveEndFrame = null;
      u.nextActionFrame = Math.max(u.nextActionFrame, frame + 4);
      revivedUnitUids.push(u.uid);
    }
  }
  const activeCorpses = corpses.filter((c) => c.consumedByEventSeq === null && frame < c.expireFrame);
  return { revivedUnitUids, activeCorpses };
}

export function spawnBattlefieldCorpseV4(
  corpses: BattlefieldCorpseV4[],
  corpseUid: string,
  kind: CorpseKindV4,
  frame: number,
  pos: { x: number; y: number },
): void {
  while (corpses.length >= MAX_BATTLEFIELD_CORPSES_V4) {
    corpses.shift();
  }
  corpses.push({
    corpseUid,
    kind,
    spawnFrame: frame,
    expireFrame: frame + CORPSE_LIFETIME_FRAMES_V4,
    pos: { x: pos.x, y: pos.y },
    consumedByEventSeq: null,
  });
}
