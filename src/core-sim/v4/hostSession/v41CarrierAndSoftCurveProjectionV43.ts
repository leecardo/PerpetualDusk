/**
 * PerpetualDusk V4.3 / V4.6 · Shared 5-Carrier Vector, Local Speed/ED, Soft-Curve Claw Body,
 * and Attribute/Resistance Projection Helpers (Pure Zero-DOM).
 */

import { ELEMENT_INDEX_V4, type ActionComponentSpecV4 } from '../contracts/index.js';
import {
  compressClawBodyScaleV43,
  evaluateEffectiveClawBodyPhysV43,
  UNIFIED_CRIT_CHANCE_CAP_V43,
} from '../foundation/softCurves.js';
import type { CompiledLoadoutSnapshotV41, V41SessionState } from '../itemization/index.js';

export { compressClawBodyScaleV43, evaluateEffectiveClawBodyPhysV43 } from '../foundation/softCurves.js';

export type MutableVec6V43 = [number, number, number, number, number, number];

export interface ProjectedHeroStats extends Record<string, unknown> {
  max_fire_resist_cap?: number;
  max_cold_resist_cap?: number;
  max_lightning_resist_cap?: number;
  max_poison_resist_cap?: number;
  max_magic_resist_cap?: number;
  all_skills?: number;
  pierce_by_elem?: Record<string, number>;
  inc_dmg_by_elem?: Record<string, number>;
  totalDefense?: number;
  v41_weapon_parry_pct?: number;
}

export function sumVecSliceV43(v: readonly number[] | undefined, fromIdx = 0, toIdx = 5): number {
  if (!v) return 0;
  let total = 0;
  for (let i = fromIdx; i <= toIdx; i++) total += v[i] ?? 0;
  return total;
}

export function computeKernelEffectiveCritChanceV43(
  snap: CompiledLoadoutSnapshotV41,
  masteryId: string,
  activeHand?: 'main' | 'off',
): number {
  const isNonWeaponPrimary =
    masteryId === '5B' || masteryId === '8B' || (masteryId === '6B' && !activeHand) ||
    masteryId === '1A' || masteryId === '1B' ||
    masteryId === '2A' || masteryId === '2B' || masteryId === '2C' ||
    masteryId === '3A' || masteryId === '3B' ||
    masteryId === '5A' || masteryId === '5C' || masteryId === '6A' ||
    masteryId === '8A' || masteryId === '8C';
  let localCrit = 0;
  if (!isNonWeaponPrimary) {
    const carrier = activeHand === 'off' ? snap.offHandCarrier : snap.mainHandCarrier;
    if (carrier?.actionBaseKind === 'W') localCrit = carrier.localCritChance;
  }
  return Math.min(UNIFIED_CRIT_CHANCE_CAP_V43, Math.max(0, 0.05 + localCrit + snap.globalCritChance));
}

export function resolveEffectiveLocalIasV41(snap: CompiledLoadoutSnapshotV41, masteryId: string): number {
  if (masteryId === '5B' || masteryId === '8B') return 0;
  if (masteryId === '6B') return snap.bootCarrier?.localBootIasPct ?? 0;
  return snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localIasPct : 0;
}

export function resolveEffectiveLocalEdV41(snap: CompiledLoadoutSnapshotV41, masteryId: string): number {
  if (masteryId === '5B') {
    return snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier.localEd : 0;
  }
  if (masteryId === '8B') return compressClawBodyScaleV43(snap.clawBodyScale);
  if (masteryId === '6B') return snap.bootCarrier?.localBootEd ?? 0;
  return snap.mainHandCarrier?.actionBaseKind === 'W' ? snap.mainHandCarrier.localEd : 0;
}

export function projectAttributesAndResistancesV41(
  st: ProjectedHeroStats,
  sess: V41SessionState,
  snap: CompiledLoadoutSnapshotV41,
): void {
  const alloc = sess.build.allocatedAttributes;
  const perm = snap.heroWear.finalPermStats;
  const gearStr = Math.max(0, perm.str - (10 + alloc.str));
  const gearDex = Math.max(0, perm.dex - (10 + alloc.dex));
  const gearVit = Math.max(0, perm.vit - (10 + alloc.vit));
  const gearEne = Math.max(0, perm.ene - (10 + alloc.ene));

  st.v41_attr_base = 10;
  st.v41_alloc_attrs = { ...alloc };
  st.v41_gear_attrs = { str: gearStr, dex: gearDex, vit: gearVit, ene: gearEne };
  st.total_strength = perm.str;
  st.total_dexterity = perm.dex;
  st.total_vitality = perm.vit;
  st.total_energy = perm.ene;
  st.monarch_156_unlocked = false;
  st.dex_136_unlocked = false;
  st.ene_120_unlocked = false;

  const diffPen =
    sess.difficulty === 'torment' ? -120 :
    sess.difficulty === 'hell' ? -100 :
    sess.difficulty === 'nightmare' ? -40 : 0;

  const caps = snap.maxResCaps;
  st.max_fire_resist_cap = Math.round(caps[1]);
  st.max_cold_resist_cap = Math.round(caps[2]);
  st.max_lightning_resist_cap = Math.round(caps[3]);
  st.max_poison_resist_cap = Math.round(caps[4]);
  st.max_magic_resist_cap = Math.round(caps[5]);
  st.max_resist_cap = Math.max(caps[1], caps[2], caps[3], caps[4]);

  const uncapF = Math.round(snap.uncappedResistances[1] + diffPen);
  const uncapC = Math.round(snap.uncappedResistances[2] + diffPen);
  const uncapL = Math.round(snap.uncappedResistances[3] + diffPen);
  const uncapP = Math.round(snap.uncappedResistances[4] + diffPen);
  const uncapM = Math.round(snap.uncappedResistances[5] + diffPen);

  st.uncapped_fire_resist = uncapF;
  st.uncapped_cold_resist = uncapC;
  st.uncapped_lightning_resist = uncapL;
  st.uncapped_poison_resist = uncapP;
  st.uncapped_magic_resist = uncapM;
  st.fire_resist = Math.max(-100, Math.min(st.max_fire_resist_cap, uncapF));
  st.cold_resist = Math.max(-100, Math.min(st.max_cold_resist_cap, uncapC));
  st.lightning_resist = Math.max(-100, Math.min(st.max_lightning_resist_cap, uncapL));
  st.poison_resist = Math.max(-100, Math.min(st.max_poison_resist_cap, uncapP));
  st.magic_resist = Math.max(-100, Math.min(st.max_magic_resist_cap, uncapM));
  st.v41Res = [snap.effectiveResistances[0], st.fire_resist, st.cold_resist, st.lightning_resist, st.poison_resist, st.magic_resist];
}

export function buildIsolatedCarrierVectorV41(
  snap: CompiledLoadoutSnapshotV41,
  { baseKind, nativeElement }: ActionComponentSpecV4,
  lvl: number,
  activeHand: 'main' | 'off' = 'main',
): MutableVec6V43 {
  if (baseKind === 'B') {
    const sh = snap.offHandCarrier?.actionBaseKind === 'B' ? snap.offHandCarrier : null;
    const armorBonus = Math.min(180, Math.sqrt(Math.max(0, snap.liveArmor)) * 2.1);
    const phys = (sh ? sh.effectivePhys : 10 + lvl * 1.6) + armorBonus;
    const f = sh?.localFlat ?? [0, 0, 0, 0, 0, 0];
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (baseKind === 'K') {
    const bt = snap.bootCarrier;
    const phys = bt ? bt.effectiveKickPhys : 12 + lvl * 2.0;
    const f = bt?.localBootFlat ?? [0, 0, 0, 0, 0, 0];
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (baseKind === 'C') {
    const phys = evaluateEffectiveClawBodyPhysV43(lvl, snap.clawBodyScale, snap.clawBodyFlat[0]);
    const f = snap.clawBodyFlat;
    return [phys, f[1], f[2], f[3], f[4], f[5]];
  }
  if (baseKind === 'S') {
    const out: MutableVec6V43 = [0, 0, 0, 0, 0, 0];
    out[ELEMENT_INDEX_V4[nativeElement]] = 24 + 4.5 * (lvl - 1);
    return out;
  }
  const carrier = activeHand === 'off' ? snap.offHandCarrier : snap.mainHandCarrier;
  if (carrier?.actionBaseKind !== 'W') return [0, 0, 0, 0, 0, 0];
  const f = carrier.localFlat;
  return [carrier.effectivePhys, f[1], f[2], f[3], f[4], f[5]];
}
