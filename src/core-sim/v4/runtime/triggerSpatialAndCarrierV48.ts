/**
 * PerpetualDusk V4.8 · M03 Zero-DOM Trigger Carrier Base Math & Spatial Target Selection (§5.1 / §5.2)
 */

import type { BaseKindV4, CombatEventV4, ElementV4, Vec6 } from '../contracts/index.js';
import type { ActiveActionInstanceV4 } from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import type { PersistentObjectInstanceV4 } from './persistentObjects.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';

export const CKILL_CAP_NORMAL_V48 = 4000;
export const CKILL_CAP_ELITE_V48 = 10000;
export const CKILL_CAP_BOSS_V48 = 20000;

export const TRIGGER_STAGE_VFX_KEY_BY_EFFECT_V48: Readonly<Record<string, string>> = Object.freeze({
  proc_arc_bolt: 'vfx_lightning_arc',
  proc_frost_nova: 'vfx_frost_nova_ring',
  proc_holy_pulse: 'vfx_holy_pulse_wave',
  rw_thunder_sky_arc: 'vfx_lightning_arc',
  uniq_c1_shield_frost: 'vfx_frost_nova_ring',
  proc_parry_riposte: 'vfx_parry_counter_flash',
  proc_dodge_shadow_dart: 'vfx_splitting_knives',
  proc_kill_soul_feast: 'vfx_necrotic_curse',
  proc_catalysis_spore_bloom: 'vfx_plague_catalysis',
});

export type SubEntityMitigatorFnV48 = (
  w: SimBattleWorldV4,
  enemy: SimEnemyEntityV4,
  rawDamage: number,
  element: ElementV4,
  ownPen: Vec6 | undefined,
  inheritsHeroSunder: boolean,
) => number;

const WHITELISTED_PERSISTENT_GROUPS_V48 = new Set([
  '5a_hammers', 'blessed_hammer', '6a_sentry', 'sentry_construct',
  '8a_cataclysm_fields', 'cyclone_field', 'volcano_fissure', '3b_singularities', 'gravity_singularity',
]);

export function isWhitelistedPersistentPulseObjectV48(
  obj: Partial<Pick<PersistentObjectInstanceV4, 'kind' | 'maxCountGroup' | 'uid' | 'ownerId'>>,
): boolean {
  if (obj.ownerId !== 'hero' || obj.kind === 'mine' || obj.kind === 'orbit') return false;
  const grp = obj.maxCountGroup ?? '';
  const uid = obj.uid ?? '';
  if (grp && WHITELISTED_PERSISTENT_GROUPS_V48.has(grp)) return true;
  return (obj.kind === 'hammer' && uid.startsWith('hammer_')) || uid.startsWith('singularity_');
}

export function hasValidCarrierForBaseKindV48(
  w: SimBattleWorldV4,
  baseKind: BaseKindV4 | undefined,
  activeHand: 'main' | 'off' = 'main',
): boolean {
  if (!baseKind || baseKind === 'S') return true;
  const eq = w.equipmentLoadout;
  if (baseKind === 'W') {
    if (activeHand === 'off') {
      return eq ? eq.offHand?.slotKind === 'weapon' : Boolean(w.hero.dualWieldWeapons && w.hero.weaponOffPhys > 0);
    }
    return eq ? eq.mainHand?.slotKind === 'weapon' : w.hero.weaponMainPhys > 0;
  }
  if (baseKind === 'B') return eq ? eq.offHand?.category === 'shield' : w.hero.equippedShieldPhys > 0;
  if (baseKind === 'K') return eq ? Boolean(eq.boots) : w.hero.equippedBootPhys > 0;
  return w.build.primaryMasteryId === '8B' || w.hero.clawBodyOverride !== undefined;
}

function sumNonNegativeVec6(phys: number, flat?: Vec6): number {
  let s = Math.max(0, phys) + Math.max(0, flat?.[0] ?? 0);
  for (let i = 1; i < 6; i++) s += Math.max(0, flat?.[i] ?? 0);
  return s;
}

export function computeTriggerCarrierBaseSumV48(
  w: SimBattleWorldV4,
  baseKind: BaseKindV4 | undefined,
  activeHand: 'main' | 'off' = 'main',
  snapshotOverride?: number,
): number {
  if (snapshotOverride !== undefined && Number.isFinite(snapshotOverride) && snapshotOverride >= 0) {
    return snapshotOverride;
  }
  const h = w.hero;
  const lvl = Math.max(1, Math.min(99, Math.floor(w.build.level)));
  if (!baseKind || baseKind === 'S') {
    return sumNonNegativeVec6(24 + 4.5 * (lvl - 1), h.spellAddedFlat);
  }
  if (!hasValidCarrierForBaseKindV48(w, baseKind, activeHand)) return 0;
  if (baseKind === 'W') {
    if (activeHand === 'off') {
      const phys = Math.max(0, h.weaponOffPhys) * (1 + Math.max(0, h.weaponOffLocalEd ?? 0));
      const flat = h.weaponOffLocalFlat ?? [0, h.weaponOffLocalFlatFire ?? 0, 0, 0, 0, 0];
      return sumNonNegativeVec6(phys, flat as Vec6);
    }
    const phys = Math.max(0, h.weaponMainPhys) * (1 + Math.max(0, h.weaponMainLocalEd ?? 0));
    const flat = h.weaponMainLocalFlat ?? [0, 0, 0, h.weaponMainLocalFlatLight ?? 0, 0, 0];
    return sumNonNegativeVec6(phys, flat as Vec6);
  }
  if (baseKind === 'B') {
    const phys = Math.max(0, h.equippedShieldPhys) * (1 + Math.max(0, h.equippedShieldLocalEd ?? 0));
    return sumNonNegativeVec6(phys, h.shieldFlat);
  }
  if (baseKind === 'K') {
    const phys = Math.max(0, h.equippedBootPhys) * (1 + Math.max(0, h.equippedBootLocalEd ?? 0));
    return sumNonNegativeVec6(phys, h.bootFlat);
  }
  const clawBase = h.clawBodyOverride !== undefined
    ? Math.max(0, h.clawBodyOverride)
    : Math.max(0, 20 + 4.2 * (lvl - 1)) * (1 + Math.max(0, h.clawBodyScale ?? 0));
  return sumNonNegativeVec6(clawBase, h.bodyFlat);
}

export function computeMainHandOrClawPhysAvgV48(w: SimBattleWorldV4): number {
  const h = w.hero;
  if (w.build.primaryMasteryId === '8B') {
    const lvl = Math.max(1, Math.min(99, Math.floor(w.build.level)));
    const clawBase = h.clawBodyOverride !== undefined
      ? Math.max(0, h.clawBodyOverride)
      : Math.max(0, 20 + 4.2 * (lvl - 1)) * (1 + Math.max(0, h.clawBodyScale ?? 0));
    return clawBase + Math.max(0, h.bodyFlat?.[0] ?? 0);
  }
  if (!hasValidCarrierForBaseKindV48(w, 'W', 'main')) return 0;
  return Math.max(0, h.weaponMainPhys) * (1 + Math.max(0, h.weaponMainLocalEd ?? 0)) + Math.max(0, h.weaponMainLocalFlat?.[0] ?? 0);
}

export function computeDodgeCarrierAvgV48(w: SimBattleWorldV4): number {
  if (w.build.primaryMasteryId === '8B') return computeTriggerCarrierBaseSumV48(w, 'C');
  if (hasValidCarrierForBaseKindV48(w, 'W', 'main')) return computeTriggerCarrierBaseSumV48(w, 'W', 'main');
  if (hasValidCarrierForBaseKindV48(w, 'K', 'main')) return computeTriggerCarrierBaseSumV48(w, 'K', 'main');
  return 0;
}

export function distSqV48(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function compareByDistThenId(ox: number, oy: number, a: SimEnemyEntityV4, b: SimEnemyEntityV4): number {
  const d = distSqV48(ox, oy, a.x, a.y) - distSqV48(ox, oy, b.x, b.y);
  if (Math.abs(d) > 1e-12) return d;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function selectChainTargetsV48(
  w: SimBattleWorldV4,
  anchor: SimEnemyEntityV4 | undefined,
  maxTargets: number,
  hopRangeM: number,
  firstRangeFromHeroM?: number,
): SimEnemyEntityV4[] {
  if (!anchor || anchor.life <= 0 || maxTargets <= 0) return [];
  if (firstRangeFromHeroM !== undefined) {
    if (distSqV48(w.hero.pos.x, w.hero.pos.y, anchor.x, anchor.y) > firstRangeFromHeroM * firstRangeFromHeroM + 1e-9) return [];
  }
  const out: SimEnemyEntityV4[] = [anchor];
  const visited = new Set<string>([anchor.id]);
  const hopSq = hopRangeM * hopRangeM + 1e-9;
  let cur = anchor;
  while (out.length < maxTargets) {
    const candidates = w.enemies
      .filter(e => e.life > 0 && !visited.has(e.id) && distSqV48(cur.x, cur.y, e.x, e.y) <= hopSq)
      .sort((a, b) => compareByDistThenId(cur.x, cur.y, a, b));
    if (candidates.length === 0) break;
    cur = candidates[0];
    visited.add(cur.id);
    out.push(cur);
  }
  return out;
}

export function selectNovaTargetsV48(
  w: SimBattleWorldV4,
  cx: number,
  cy: number,
  radiusM: number,
  maxTargets: number,
  excludeId?: string | null,
): SimEnemyEntityV4[] {
  const rSq = radiusM * radiusM + 1e-9;
  return w.enemies
    .filter(e => e.life > 0 && e.id !== excludeId && distSqV48(cx, cy, e.x, e.y) <= rSq)
    .sort((a, b) => compareByDistThenId(cx, cy, a, b))
    .slice(0, maxTargets);
}

export function selectFrontSectorTargetsV48(
  w: SimBattleWorldV4,
  anchor: SimEnemyEntityV4 | undefined,
  totalAngleDeg: number,
  rangeM: number,
  maxTargets: number,
): SimEnemyEntityV4[] {
  const ox = w.hero.pos.x;
  const oy = w.hero.pos.y;
  let ax = 1;
  let ay = 0;
  if (anchor) {
    const vx = anchor.x - ox;
    const vy = anchor.y - oy;
    const len = Math.hypot(vx, vy);
    if (len > 1e-9) { ax = vx / len; ay = vy / len; }
  }
  const cosHalf = Math.cos(((Math.min(120, Math.max(0, totalAngleDeg)) * 0.5) * Math.PI) / 180) - 1e-9;
  const rSq = rangeM * rangeM + 1e-9;
  return w.enemies
    .filter(e => {
      if (e.life <= 0) return false;
      const dSq = distSqV48(ox, oy, e.x, e.y);
      if (dSq > rSq) return false;
      if (dSq <= 1e-12) return true;
      const inv = 1 / Math.sqrt(dSq);
      return ((e.x - ox) * ax + (e.y - oy) * ay) * inv >= cosHalf;
    })
    .sort((a, b) => compareByDistThenId(ox, oy, a, b))
    .slice(0, maxTargets);
}

export function hasParryRiposteSectorTargetV48(w: SimBattleWorldV4, anchor?: SimEnemyEntityV4): boolean {
  return selectFrontSectorTargetsV48(w, anchor && anchor.life > 0 ? anchor : undefined, 50, 3.6, 1).length > 0;
}

export function hasDodgeDartTargetV48(w: SimBattleWorldV4, anchor?: SimEnemyEntityV4): boolean {
  if (anchor && anchor.life > 0 && distSqV48(w.hero.pos.x, w.hero.pos.y, anchor.x, anchor.y) <= 6.5 * 6.5 + 1e-9) return true;
  return selectNovaTargetsV48(w, w.hero.pos.x, w.hero.pos.y, 6.5, 1).length > 0;
}

// Earlier effects in the same queue can kill the anchor before the next cost check.
export function recheckGearTargetV48(w: SimBattleWorldV4, ev: TriggerEventCandidateV4, effectId?: string): TriggerEventCandidateV4 {
  if (!ev.hasValidTarget) return ev;
  const anchor = w.enemies.find(e => e.id === ev.targetId);
  let valid: boolean;
  switch (effectId) {
    case 'proc_arc_bolt':
    case 'rw_thunder_sky_arc': {
      const range = effectId === 'proc_arc_bolt' ? 6.5 : 7;
      valid = !!anchor && anchor.life > 0 && distSqV48(w.hero.pos.x, w.hero.pos.y, anchor.x, anchor.y) <= range * range + 1e-9;
      break;
    }
    case 'proc_frost_nova':
      valid = !!anchor && w.enemies.some(e => e.life > 0 && distSqV48(anchor.x, anchor.y, e.x, e.y) <= 4.5 ** 2 + 1e-9);
      break;
    case 'proc_parry_riposte': valid = hasParryRiposteSectorTargetV48(w, anchor); break;
    case 'proc_dodge_shadow_dart': valid = hasDodgeDartTargetV48(w, anchor); break;
    default: return ev;
  }
  return valid ? ev : { ...ev, hasValidTarget: false };
}

export function enqueueHitTriggersV48(
  w: SimBattleWorldV4,
  act: Pick<ActiveActionInstanceV4, 'rootId' | 'baseKind' | 'activeHand' | 'tags' | 'effectiveness' | 'segmentWeight'>,
  originKind: 'direct_action' | 'projectile',
  enemy: SimEnemyEntityV4,
  isCrit: boolean,
  prevEnemyLife: number,
  events: readonly CombatEventV4[],
  eventsStartIdx: number,
  triggerQueue: TriggerEventCandidateV4[],
): void {
  const activeHand = act.activeHand ?? 'main';
  const carrierValid = hasValidCarrierForBaseKindV48(w, act.baseKind, activeHand);
  const targetAlive = enemy.life > 0;
  const hasValidTarget = targetAlive || w.enemies.some((e) => e.life > 0);
  const hasNeighborIn4m5 = targetAlive ? true : w.enemies.some((e) => e.life > 0 && Math.hypot(e.x - enemy.x, e.y - enemy.y) <= 4.5 + 1e-6);
  triggerQueue.push({
    frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
    hook: 'on_effective_hit', originKind,
    baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
    effectiveness: act.effectiveness, segmentWeight: act.segmentWeight,
    hasValidTarget, targetId: enemy.id, activeHandV48: activeHand,
    carrierValidV48: carrierValid, targetAliveV48: targetAlive, hasNeighborIn4m5V48: hasNeighborIn4m5,
  });
  if (isCrit) {
    triggerQueue.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
      hook: 'on_crit', originKind,
      baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
      effectiveness: act.effectiveness, segmentWeight: act.segmentWeight,
      hasValidTarget, targetId: enemy.id, activeHandV48: activeHand,
      carrierValidV48: carrierValid, targetAliveV48: targetAlive, hasNeighborIn4m5V48: hasNeighborIn4m5,
    });
  }
  let hasCatalysis = false;
  for (let i = eventsStartIdx; i < events.length; i++) {
    const ev = events[i];
    if (ev.rootId === act.rootId && ev.targetId === enemy.id &&
        (ev.detail === '2b_plague_catalysis' || ev.detail === '4b_bleed_rend' || ev.detail === '6c_phantom_catalyst')) {
      hasCatalysis = true;
      break;
    }
  }
  if (hasCatalysis && w.hero.lastCatalysisTriggerRootIdV48 !== act.rootId) {
    w.hero.lastCatalysisTriggerRootIdV48 = act.rootId;
    const hasBloomTarget = enemy.life > 0 || w.enemies.some((e) => e.life > 0 && Math.hypot(e.x - enemy.x, e.y - enemy.y) <= 3.5 + 1e-6);
    triggerQueue.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
      hook: 'on_ailment_catalysis', originKind,
      baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
      effectiveness: 1, segmentWeight: 1,
      hasValidTarget: hasBloomTarget, targetId: enemy.id, activeHandV48: activeHand, carrierValidV48: carrierValid,
    });
  }
  if (prevEnemyLife > 0 && enemy.life <= 0 && !enemy.heroKillHookFiredV48) {
    enemy.heroKillHookFiredV48 = true;
    const tier: 'normal' | 'elite' | 'boss' = enemy.isBoss ? 'boss' : (enemy.isElite || enemy.isEliteOrBoss) ? 'elite' : 'normal';
    triggerQueue.push({
      frame: w.frame, eventSeq: w.nextEventSeq++, rootId: act.rootId,
      hook: 'on_kill', originKind,
      baseKind: act.baseKind, tags: act.tags, depth: 0, ancestorEffectIds: [],
      effectiveness: 1, segmentWeight: 1,
      hasValidTarget: true, targetId: enemy.id, activeHandV48: activeHand, carrierValidV48: carrierValid,
      killSnapshotV48: { deadId: enemy.id, x: enemy.x, y: enemy.y, maxLife: enemy.maxLife, tier },
    });
  }
}
