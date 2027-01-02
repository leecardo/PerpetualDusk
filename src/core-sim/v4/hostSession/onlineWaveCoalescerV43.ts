/**
 * PerpetualDusk V4.3 (v4.3.0.19) · Pure Zero-DOM Same-Frame Online Wave Persistence Coalescer
 * Coalesces multi-tick wave clears occurring within the same animation frame / synchronous tick burst
 * via an injected microtask scheduler (zero lingering wall-clock timers that could race user UI commits),
 * while flushing immediately on Boss/final waves, Worldstone Ember drops, near-full stash/bag,
 * tab/pause transitions, or any `waitForV41SettlementDrainV4()` barrier. Zero browser/timer globals in `core-sim/v4`.
 */

import { STASH_CAPACITY_V41 } from '../itemization/index.js';
import type { SingleWaveSettlementPlanV42 } from './onlineWaveSettlementV42.js';
import { registerPendingPreDrainCheckV43, registerPreDrainFlushHookV43 } from './shellLeaseRuntimeHooksV4.js';

export type WaveFlushCancelFnV43 = () => void;
export type WaveFlushSchedulerFnV43 = (flushNow: () => void, delayMs: number) => WaveFlushCancelFnV43;

const MAX_COALESCED_TRASH_WAVES_V43 = 3;
const COALESCE_MICROTASK_DELAY_MS_V43 = 0;

let _scheduler: WaveFlushSchedulerFnV43 | null = null;
let _cancelScheduledFlush: WaveFlushCancelFnV43 | null = null;
const _queuedFlushes: Array<() => void> = [];

function hasQueuedWaveFlushesV43(): boolean {
  return _queuedFlushes.length > 0;
}

export function bindOnlineWaveFlushSchedulerV43(scheduler: WaveFlushSchedulerFnV43 | null): void {
  if (_cancelScheduledFlush) {
    _cancelScheduledFlush();
    _cancelScheduledFlush = null;
  }
  _scheduler = scheduler;
  if (!scheduler && _queuedFlushes.length > 0) {
    flushCoalescedOnlineWavesNowV43();
  }
}

export function flushCoalescedOnlineWavesNowV43(): void {
  if (_cancelScheduledFlush) {
    _cancelScheduledFlush();
    _cancelScheduledFlush = null;
  }
  if (_queuedFlushes.length === 0) return;
  const batch = _queuedFlushes.splice(0, _queuedFlushes.length);
  for (const run of batch) {
    try { run(); } catch {}
  }
}

export function getQueuedOnlineWaveFlushCountV43(): number {
  return _queuedFlushes.length;
}

export function shouldFlushWaveImmediatelyV43(
  plan: SingleWaveSettlementPlanV42,
  currentStashLen: number,
  currentBagLen: number,
  forceSupplyFlush = false,
): boolean {
  if (!_scheduler || forceSupplyFlush) return true;
  if (plan.input.isBossWave || plan.input.isFinalWave || plan.completedWaypointCycle) return true;
  if (currentStashLen >= STASH_CAPACITY_V41 - 4 || currentBagLen >= 28) return true;
  const r = plan.v41Rewards;
  if (r.emberGain > 0 || plan.emberSettlement.guaranteedEmber > 0) return true;
  return false;
}

export function scheduleOrFlushOnlineWaveTaskV43(
  immediate: boolean,
  enqueueNow: () => void,
): void {
  if (immediate || !_scheduler) {
    flushCoalescedOnlineWavesNowV43();
    enqueueNow();
    return;
  }
  registerPreDrainFlushHookV43(flushCoalescedOnlineWavesNowV43);
  registerPendingPreDrainCheckV43(hasQueuedWaveFlushesV43);
  _queuedFlushes.push(enqueueNow);
  if (_queuedFlushes.length >= MAX_COALESCED_TRASH_WAVES_V43) {
    flushCoalescedOnlineWavesNowV43();
    return;
  }
  if (!_cancelScheduledFlush) {
    _cancelScheduledFlush = _scheduler(() => {
      _cancelScheduledFlush = null;
      flushCoalescedOnlineWavesNowV43();
    }, COALESCE_MICROTASK_DELAY_MS_V43);
  }
}
