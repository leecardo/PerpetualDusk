/**
 * PerpetualDusk V4.7 (`v4.7.0` · M04 D04) · Persistent Objects (Fields, Orbits, Hammers, Constructs, Delayed Sigils)
 * Strictly records 5 termination reasons: natural_expiry | active_lossy_detonate |
 * reposition | cap_eviction | system_cleanup.
 * Supports bounded next-N boosted pulses (`boostedPulsesRemaining`), single lifetime extension (`extendedOnce`),
 * temporary fast pulse intervals (`fastPeriodPulsesRemaining`), read-only scheduled-pulse lossy conversion,
 * and mutually exclusive fixed-blast termination (`terminatePersistentObjectFixedDetonateV47`).
 */

import type { ElementV4, PersistentTerminationReasonV4, Vec6 } from '../contracts/index.js';
import { repositionPeriodicObjectTimerV4 } from '../foundation/breakpoints.js';
import { estimateRemainingScheduledPulsesV47 } from '../math/dotAndPersistentContractsV47.js';

export type PersistentObjectKindV4 =
  | 'field_hit'
  | 'field_dot'
  | 'orbit'
  | 'hammer'
  | 'sentry'
  | 'trap'
  | 'mine'
  | 'delayed_sigil';

export interface PersistentObjectInstanceV4 {
  readonly uid: string;
  readonly kind: PersistentObjectKindV4;
  readonly ownerId: string;
  carrierId: string | null;
  pos: { x: number; y: number };
  readonly spawnFrame: number;
  endFrame: number;
  readonly initialLifetimeFrames?: number;
  extendedOnce?: boolean;
  readonly periodFrames: number;
  nextTickFrame: number;
  fastPeriodPulsesRemaining?: number;
  fastPeriodFrames?: number;
  readonly maxCountGroup: string;
  readonly maxGroupInstances: number;
  readonly element: ElementV4;
  readonly basePulseScalar: number;
  /** Only native, registered deployments snapshot a gear carrier. */
  readonly gearPulseCarrierBase?: number;
  sourcePenetration?: Vec6;
  bonusDetonatePenetrationPct?: number;
  readonly radius: number;
  remainingCharges: number | null;
  boostedPulsesRemaining?: number;
  boostedPulseMult?: number;
  terminationReason: PersistentTerminationReasonV4 | null;
}

export interface PersistentTerminationRecordV4 {
  readonly uid: string;
  readonly kind: PersistentObjectKindV4;
  readonly frame: number;
  readonly reason: PersistentTerminationReasonV4;
  readonly lossyDetonationDamage: number;
  readonly triggeredDeathBlast: false;
}

export function extendPersistentObjectLifetimeOnceV44(
  obj: PersistentObjectInstanceV4,
  frame: number,
  bonusFrames: number,
  defaultInitialLifetime: number,
): boolean {
  if (obj.terminationReason !== null || obj.extendedOnce || bonusFrames <= 0) return false;
  const maxRem = Math.max(1, obj.initialLifetimeFrames ?? Math.max(defaultInitialLifetime, obj.endFrame - obj.spawnFrame));
  obj.endFrame = Math.min(frame + maxRem, obj.endFrame + bonusFrames);
  obj.extendedOnce = true;
  return true;
}

export function spawnOrMaintainPersistentObjectV4(
  list: PersistentObjectInstanceV4[],
  incoming: PersistentObjectInstanceV4,
  preferMaintainOverEvict: boolean,
  terminations: PersistentTerminationRecordV4[],
): boolean {
  const sameGroup = list.filter((o) => o.maxCountGroup === incoming.maxCountGroup && o.terminationReason === null);
  if (sameGroup.length >= incoming.maxGroupInstances) {
    if (preferMaintainOverEvict) {
      const oldest = sameGroup[0];
      oldest.endFrame = Math.max(oldest.endFrame, incoming.endFrame);
      if (oldest.remainingCharges !== null && incoming.remainingCharges !== null) {
        oldest.remainingCharges = incoming.remainingCharges;
      }
      return false; // Maintained in place (reload/upkeep != new deploy event)
    }
    const evicted = sameGroup[0];
    evicted.terminationReason = 'cap_eviction';
    terminations.push({
      uid: evicted.uid,
      kind: evicted.kind,
      frame: incoming.spawnFrame,
      reason: 'cap_eviction',
      lossyDetonationDamage: 0,
      triggeredDeathBlast: false,
    });
  }
  list.push(incoming);
  return true;
}

export function repositionPersistentObjectV4(
  obj: PersistentObjectInstanceV4,
  newPos: { x: number; y: number },
  frame: number,
  terminations: PersistentTerminationRecordV4[],
): void {
  const conserved = repositionPeriodicObjectTimerV4(obj.endFrame, obj.nextTickFrame, newPos);
  obj.pos = { x: conserved.pos.x, y: conserved.pos.y };
  obj.endFrame = conserved.endFrame;
  obj.nextTickFrame = conserved.nextTickFrame;
  terminations.push({
    uid: obj.uid,
    kind: obj.kind,
    frame,
    reason: 'reposition',
    lossyDetonationDamage: 0,
    triggeredDeathBlast: false,
  });
}

/**
 * Terminates a persistent object for a fixed-budget replacement blast (e.g. `1A/3B -> 6A` Resonance Mine)
 * WITHOUT converting or double-counting remaining scheduled pulses (`lossyDetonationDamage = 0`).
 */
export function terminatePersistentObjectFixedDetonateV47(
  obj: PersistentObjectInstanceV4,
  frame: number,
  terminations: PersistentTerminationRecordV4[],
): boolean {
  if (obj.terminationReason !== null) return false;
  obj.terminationReason = 'active_lossy_detonate';
  obj.endFrame = frame;
  terminations.push({
    uid: obj.uid,
    kind: obj.kind,
    frame,
    reason: 'active_lossy_detonate',
    lossyDetonationDamage: 0,
    triggeredDeathBlast: false,
  });
  return true;
}

/**
 * Evaluates remaining scheduled pulses read-only BEFORE mutating `endFrame`, respecting `nextTickFrame`,
 * `fastPeriodPulsesRemaining`, `periodFrames`, and `remainingCharges` (`Spec §4.4` / `T05`: `85` vs `255`).
 */
export function detonatePersistentObjectLossyV4(
  obj: PersistentObjectInstanceV4,
  frame: number,
  hasTargetInRadius: boolean,
  lossyEfficiency = 0.65,
  terminations: PersistentTerminationRecordV4[],
): number {
  if (obj.terminationReason !== null) return 0;
  const remPulses = estimateRemainingScheduledPulsesV47(obj, frame);
  const dmg = hasTargetInRadius && remPulses > 0
    ? remPulses * obj.basePulseScalar * Math.max(0, lossyEfficiency)
    : 0;
  obj.terminationReason = 'active_lossy_detonate';
  obj.endFrame = frame;
  terminations.push({
    uid: obj.uid,
    kind: obj.kind,
    frame,
    reason: 'active_lossy_detonate',
    lossyDetonationDamage: dmg,
    triggeredDeathBlast: false,
  });
  return dmg;
}

export function cleanupExpiredPersistentObjectsV4(
  list: PersistentObjectInstanceV4[],
  frame: number,
  terminations: PersistentTerminationRecordV4[],
  forceSystemCleanup = false,
): PersistentObjectInstanceV4[] {
  const survivors: PersistentObjectInstanceV4[] = [];
  for (const obj of list) {
    if (obj.terminationReason !== null) continue;
    if (forceSystemCleanup) {
      obj.terminationReason = 'system_cleanup';
      terminations.push({ uid: obj.uid, kind: obj.kind, frame, reason: 'system_cleanup', lossyDetonationDamage: 0, triggeredDeathBlast: false });
      continue;
    }
    const outOfCharges = obj.remainingCharges !== null && obj.remainingCharges <= 0;
    if (frame >= obj.endFrame || outOfCharges) {
      obj.terminationReason = 'natural_expiry';
      terminations.push({ uid: obj.uid, kind: obj.kind, frame, reason: 'natural_expiry', lossyDetonationDamage: 0, triggeredDeathBlast: false });
      continue;
    }
    survivors.push(obj);
  }
  return survivors;
}
