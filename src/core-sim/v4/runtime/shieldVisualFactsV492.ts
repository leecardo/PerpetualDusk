/**
 * PerpetualDusk V4.9.2 (M02) · Zero-DOM Out-of-Band Shield Visual Facts & Authoritative Snapshot Projector
 * Preserves 100% combat determinism: never mutates RNG streams, eventSeq/rootSeq, CombatEventV4[],
 * resourceLedger, cooldowns, action frame timings, or unit HP/MP/Shield values.
 */

import type { MitigationChainOutcomeV4 } from '../math/defenseMitigation.js';
import type { SimBattleWorldV4 } from './battleWorld.js';

export type ShieldBeneficiaryUnitIdV492 = 'hero' | 'merc';
export type ShieldLayerKindV492 = 'numeric' | 'mana';
export type ShieldVisualFactKindV492 = 'grant' | 'absorb' | 'break' | 'expire';

export interface ShieldVisualFactV492 {
  readonly frame: number;
  readonly unitId: ShieldBeneficiaryUnitIdV492;
  readonly kind: ShieldVisualFactKindV492;
  readonly layer: ShieldLayerKindV492;
  readonly amount?: number;
}

export interface AuthoritativeUnitShieldSnapshotV492 {
  readonly unitId: ShieldBeneficiaryUnitIdV492;
  readonly alive: boolean;
  readonly numericAmount: number;
  readonly maxHp: number;
  readonly numericActive: boolean;
  readonly manaRatio: number;
  readonly usableShieldMana: number;
  readonly manaActive: boolean;
  readonly tintHex: string;
}

export interface AuthoritativeStageShieldSnapshotsV492 {
  readonly frame: number;
  readonly hero: AuthoritativeUnitShieldSnapshotV492;
  readonly merc: AuthoritativeUnitShieldSnapshotV492;
}

export interface PreStepShieldBaselineV492 {
  readonly heroShield: number;
  readonly mercShield: number;
  readonly manaShieldRatio: number;
}

const MAX_WORLD_SHIELD_FACTS_V492 = 32;
const _worldShieldFactsV492 = new WeakMap<SimBattleWorldV4, ShieldVisualFactV492[]>();

export function recordWorldShieldFactV492(
  world: SimBattleWorldV4 | null | undefined,
  fact: ShieldVisualFactV492,
): void {
  if (!world) return;
  let buf = _worldShieldFactsV492.get(world);
  if (!buf) {
    buf = [];
    _worldShieldFactsV492.set(world, buf);
  }
  buf.push(fact);
  if (buf.length > MAX_WORLD_SHIELD_FACTS_V492) {
    buf.splice(0, buf.length - MAX_WORLD_SHIELD_FACTS_V492);
  }
}

export function drainWorldShieldFactsV492(
  world: SimBattleWorldV4 | null | undefined,
): readonly ShieldVisualFactV492[] {
  if (!world) return [];
  const buf = _worldShieldFactsV492.get(world);
  if (!buf || buf.length === 0) return [];
  return buf.splice(0, buf.length);
}

export function peekWorldShieldFactsV492(
  world: SimBattleWorldV4 | null | undefined,
): readonly ShieldVisualFactV492[] {
  if (!world) return [];
  const buf = _worldShieldFactsV492.get(world);
  return buf ? [...buf] : [];
}

export function clearWorldShieldFactsV492(world: SimBattleWorldV4 | null | undefined): void {
  if (!world) return;
  const buf = _worldShieldFactsV492.get(world);
  if (buf) buf.length = 0;
}

export function expireHeroTimedShieldsV492(w: SimBattleWorldV4): void {
  if ((w.hero.tacticalShieldExpireFrame ?? 0) > 0 && w.frame >= w.hero.tacticalShieldExpireFrame!) {
    const remBonus = Math.max(0, w.hero.tacticalShieldBonus ?? 0);
    const prev = w.hero.shield;
    if (remBonus > 0) w.hero.shield = Math.max(0, w.hero.shield - remBonus);
    w.hero.tacticalShieldBonus = 0;
    w.hero.tacticalShieldExpireFrame = 0;
    if (prev > 0 && remBonus > 0 && w.hero.shield <= 0) {
      recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'expire', layer: 'numeric' });
    }
  }
  if ((w.hero.frostShieldEndFrameV48 ?? 0) > 0 && w.frame >= w.hero.frostShieldEndFrameV48!) {
    const remFrost = Math.max(0, w.hero.frostShieldAmountV48 ?? 0);
    const prev = w.hero.shield;
    if (remFrost > 0) w.hero.shield = Math.max(0, w.hero.shield - remFrost);
    w.hero.frostShieldAmountV48 = 0;
    w.hero.frostShieldEndFrameV48 = 0;
    w.hero.frostShieldSourceTriggerIdV48 = undefined;
    if (prev > 0 && remFrost > 0 && w.hero.shield <= 0) {
      recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'expire', layer: 'numeric' });
    }
  }
}

export function expire5CHymnShieldsV492(w: SimBattleWorldV4): void {
  if ((w.hero.hymnHeroShieldExpireFrameV46 ?? 0) > 0 && w.frame >= w.hero.hymnHeroShieldExpireFrameV46!) {
    const rem = Math.max(0, w.hero.hymnHeroShieldBonusV46 ?? 0);
    const prev = w.hero.shield;
    if (rem > 0) w.hero.shield = Math.max(0, w.hero.shield - rem);
    w.hero.hymnHeroShieldBonusV46 = 0;
    w.hero.hymnHeroShieldExpireFrameV46 = 0;
    if (prev > 0 && rem > 0 && w.hero.shield <= 0) {
      recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'expire', layer: 'numeric' });
    }
  }
  if ((w.hero.mercShieldExpireFrameV46 ?? 0) > 0 && w.frame >= w.hero.mercShieldExpireFrameV46!) {
    const prevMerc = Math.max(0, w.hero.mercShieldV46 ?? 0);
    w.hero.mercShieldV46 = 0;
    w.hero.mercShieldExpireFrameV46 = 0;
    if (prevMerc > 0) {
      recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'merc', kind: 'expire', layer: 'numeric' });
    }
  }
}

export function capturePreStepShieldBaselineV492(w: SimBattleWorldV4): PreStepShieldBaselineV492 {
  return {
    heroShield: Math.max(0, w.hero.shield || 0),
    mercShield: Math.max(0, w.hero.mercShieldV46 ?? 0),
    manaShieldRatio: Math.max(0, w.hero.manaShieldRatio || 0),
  };
}

export function recordPostStepShieldGrantsV492(
  w: SimBattleWorldV4,
  baseline: PreStepShieldBaselineV492,
): void {
  if (w.hero.shield > baseline.heroShield + 1e-6) {
    recordWorldShieldFactV492(w, {
      frame: w.frame, unitId: 'hero', kind: 'grant', layer: 'numeric',
      amount: w.hero.shield - baseline.heroShield,
    });
  }
  if ((w.hero.mercShieldV46 ?? 0) > baseline.mercShield + 1e-6) {
    recordWorldShieldFactV492(w, {
      frame: w.frame, unitId: 'merc', kind: 'grant', layer: 'numeric',
      amount: (w.hero.mercShieldV46 ?? 0) - baseline.mercShield,
    });
  }
  if (w.hero.manaShieldRatio > baseline.manaShieldRatio + 1e-6 && w.hero.mana > w.hero.manaTacticalFloor) {
    recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'grant', layer: 'mana' });
  }
}

export function recordKernelAbsorptionShieldFactsV492(
  w: SimBattleWorldV4,
  prevShield: number,
  prevMana: number,
  absorb: MitigationChainOutcomeV4,
): void {
  if (prevShield > 0 && absorb.shieldAbsorbed > 0 && absorb.nextShield <= 0) {
    recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'break', layer: 'numeric' });
  }
  if (absorb.manaShieldAbsorbed > 0) {
    recordWorldShieldFactV492(w, {
      frame: w.frame, unitId: 'hero', kind: 'absorb', layer: 'mana',
      amount: absorb.manaShieldAbsorbed,
    });
    const floor = Math.max(0, w.hero.manaTacticalFloor || 0);
    if (prevMana > floor && absorb.nextMana <= floor + 1e-6) {
      recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'break', layer: 'mana' });
    }
  }
}

export function recordHostManaShieldAbsorbV492(
  w: SimBattleWorldV4 | null | undefined,
  manaAbsorbed: number,
  nextMana: number,
  manaFloor = 0,
): void {
  if (!w || !(manaAbsorbed > 0)) return;
  recordWorldShieldFactV492(w, {
    frame: w.frame, unitId: 'hero', kind: 'absorb', layer: 'mana', amount: manaAbsorbed,
  });
  if (Math.floor(Math.max(0, nextMana) - Math.max(0, manaFloor)) <= 0) {
    recordWorldShieldFactV492(w, { frame: w.frame, unitId: 'hero', kind: 'break', layer: 'mana' });
  }
}

export function extractAuthoritativeShieldSnapshotsV492(params: {
  readonly world?: SimBattleWorldV4 | null;
  readonly combat?: {
    readonly tick?: number;
    readonly stormShieldTicks?: number;
    readonly stormShieldRatio?: number;
    readonly hero?: { readonly hp?: number; readonly maxHp?: number; readonly mana?: number; readonly absorbShield?: number };
    readonly merc?: { readonly hp?: number; readonly maxHp?: number };
  } | null;
  readonly heroStats?: Record<string, unknown> | null;
  readonly heroTint?: string;
  readonly mercTint?: string;
}): AuthoritativeStageShieldSnapshotsV492 {
  const { world, combat, heroStats } = params;
  const useHost = Boolean(combat?.hero);
  const frame = Math.max(Number(combat?.tick ?? 0), Number(world?.frame ?? 0));
  const heroHp = useHost ? Number(combat!.hero!.hp ?? 0) : Number(world?.hero?.life ?? 0);
  const heroAlive = heroHp > 0;
  const heroMaxHp = Math.max(1, useHost ? Number(combat!.hero!.maxHp ?? world?.hero?.maxLife ?? 1) : Number(world?.hero?.maxLife ?? 1));
  const heroShield = heroAlive
    ? Math.max(0, useHost ? Number(combat!.hero!.absorbShield ?? world?.hero?.shield ?? 0) : Number(world?.hero?.shield ?? 0))
    : 0;
  const stormRatio = (combat?.stormShieldTicks ?? 0) > 0 ? Number(combat?.stormShieldRatio ?? 0) : 0;
  const statRatio = Number(heroStats?.v41_mana_shield_ratio ?? heroStats?.meditation_es_ratio ?? 0);
  const manaRatio = heroAlive
    ? Math.min(0.75, Math.max(0, Number(world?.hero?.manaShieldRatio ?? 0), stormRatio, statRatio))
    : 0;
  const curMana = Math.max(0, useHost ? Number(combat!.hero!.mana ?? world?.hero?.mana ?? 0) : Number(world?.hero?.mana ?? 0));
  const manaFloor = Math.max(0, Number(world?.hero?.manaTacticalFloor ?? 0));
  const usableMana = useHost ? Math.max(0, Math.floor(curMana - manaFloor)) : Math.max(0, curMana - manaFloor);
  const manaActive = heroAlive && manaRatio > 0 && usableMana > (useHost ? 0 : 1e-6);

  const mercCompanion = world?.companions?.find((u) => u.category === 'Mercenary' && u.state === 'ACTIVE' && u.life > 0);
  const mercAlive = combat?.merc ? Number(combat.merc.hp ?? 0) > 0 : Boolean(mercCompanion);
  const mercMaxHp = Math.max(1, Number(combat?.merc?.maxHp ?? mercCompanion?.maxLife ?? 1));
  const mercValid = Boolean(world && (world.hero.mercShieldExpireFrameV46 ?? 0) > world.frame && (world.hero.mercShieldV46 ?? 0) > 0);
  const mercShield = mercAlive && mercValid ? Math.max(0, Number(world!.hero.mercShieldV46 ?? 0)) : 0;

  return {
    frame,
    hero: {
      unitId: 'hero', alive: heroAlive, numericAmount: heroShield, maxHp: heroMaxHp,
      numericActive: heroAlive && heroShield > 0, manaRatio, usableShieldMana: usableMana,
      manaActive, tintHex: params.heroTint || '#7dd3fc',
    },
    merc: {
      unitId: 'merc', alive: mercAlive, numericAmount: mercShield, maxHp: mercMaxHp,
      numericActive: mercAlive && mercShield > 0, manaRatio: 0, usableShieldMana: 0,
      manaActive: false, tintHex: params.mercTint || '#fde047',
    },
  };
}

export function formatStaticShieldStatusLabelV492(
  snaps: AuthoritativeStageShieldSnapshotsV492,
): string {
  const parts: string[] = [];
  if (snaps.hero.numericActive) {
    parts.push(`护盾 ${Math.max(1, Math.round(snaps.hero.numericAmount))}`);
  }
  if (snaps.hero.manaActive) {
    parts.push(`法盾生效 ${Math.round(snaps.hero.manaRatio * 100)}%`);
  }
  if (snaps.merc.numericActive) {
    parts.push(`随从盾 ${Math.max(1, Math.round(snaps.merc.numericAmount))}`);
  }
  return parts.join(' · ');
}
