/** V4.2.0.12 / V4.3.0.0 · Resume only persisted origins; adaptive batching drains full 72h cap without deadlocking live combat. */
import type { V41LiveSession } from '../itemization/sessionV41.js';
import type { IV41StorageAdapter } from '../../../storage-adapter/v41/typesV41.js';
import {
  commitOfflineAbortSealV43,
  commitOfflineResyncRngV43,
  commitOfflineWaveBatchV42,
  commitOfflineWaveV42,
} from './offlineTransactionV42.js';
import type { EconomyHostHandleV42 } from './materialCrossStoreTxV42.js';
import type { OfflineSettlementReceiptV41 } from './v41OfflineClaimCoordinatorV4.js';

export interface ResumeOfflineClaimOptionsV43 {
  readonly adaptiveFullDrain?: boolean;
}

const TRANSIENT_TX_CONFLICT_RE = /HOST_VERSION_MISMATCH|目标角色或版本已变化|宿主版本已变化|宿主存档版本不一致|EXPECTED_REV_MISMATCH|STALE_REV/;

export async function resumeOfflineClaimV42(
  cr: EconomyHostHandleV42,
  v41: V41LiveSession,
  adapter: IV41StorageAdapter,
  valid: () => boolean,
  opts?: ResumeOfflineClaimOptionsV43,
): Promise<OfflineSettlementReceiptV41> {
  await v41.reloadFromGateway();
  const start = v41.getSession().offlinePlan;
  if (!start?.snapshotV42) throw new Error('FROZEN_OFFLINE_PLAN_REQUIRED');
  const requestedSec = Math.max(0, start.seconds - (start.elapsed ?? 0));
  const fullDrain = Boolean(opts?.adaptiveFullDrain);
  const maxSteps = fullDrain ? 2400 : 128;
  let settledSec = 0;
  let settledBatches = 0;
  let transientRetries = 0;
  let rngResynced = false;
  let stopReason: OfflineSettlementReceiptV41['stopReason'] = 'batch_limit';
  let errorCode: string | undefined;

  for (let i = 0; i < maxSteps; i++) {
    const state = v41.getSession();
    const plan = state.offlinePlan;
    if (!plan?.snapshotV42 || plan.done >= plan.batches) { stopReason = 'completed'; break; }
    if (!valid()) { stopReason = 'lease_revoked'; errorCode = 'LEASE_REVOKED_MID_OFFLINE'; break; }
    if (fullDrain && i > 0 && i % 6 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (!valid()) { stopReason = 'lease_revoked'; errorCode = 'LEASE_REVOKED_MID_OFFLINE'; break; }
    }
    const remPlanSec = Math.max(0, plan.seconds - (plan.elapsed ?? 0));
    const useChunk = fullDrain && (plan.waves ?? 0) >= 4 && remPlanSec > 30;
    const txCtx = {
      cr, adapter,
      coord: { accountId: state.accountId, domain: state.domain, slotId: state.slotId },
      valid, runOrBatchId: plan.snapshotV42.batchId, sequence: plan.waves ?? 0,
    };
    try {
      if (useChunk) await commitOfflineWaveBatchV42(txCtx, 256);
      else await commitOfflineWaveV42(txCtx);
      await v41.reloadFromGateway();
      transientRetries = 0;
      const next = v41.getSession().offlinePlan!;
      settledSec += Math.max(0, (next.elapsed ?? 0) - (plan.elapsed ?? 0));
      settledBatches += Math.max(0, (next.waves ?? 0) - (plan.waves ?? 0));
      if (next.done >= next.batches) { stopReason = 'completed'; break; }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (fullDrain && TRANSIENT_TX_CONFLICT_RE.test(msg) && transientRetries < 6 && valid()) {
        transientRetries += 1;
        await new Promise<void>((resolve) => setTimeout(resolve, 8));
        await v41.reloadFromGateway();
        i -= 1;
        continue;
      }
      if (fullDrain && msg === 'OFFLINE_RNG_PREFIX_CONFLICT' && !rngResynced && valid()) {
        rngResynced = true;
        try {
          await commitOfflineResyncRngV43({ ...txCtx, sequence: (plan.waves ?? 0) + 1000000 });
          await v41.reloadFromGateway();
          i -= 1;
          continue;
        } catch {
          // Fall through to recovery classification below
        }
      }
      errorCode = msg;
      stopReason = msg === 'STASH_CAPACITY_FULL' ? 'stash_full' :
        /LEASE|租约/.test(msg) ? 'lease_revoked' : 'storage_error';
      if (fullDrain && stopReason === 'storage_error' && /INVALID_OFFLINE|OFFLINE_PREFIX_CONFLICT|OFFLINE_RNG_PREFIX_CONFLICT|CHARACTER_IDENTITY|两库槽位/.test(msg) && valid()) {
        try {
          await commitOfflineAbortSealV43({ ...txCtx, sequence: (plan.waves ?? 0) + 2000000 }, msg);
          await v41.reloadFromGateway();
          stopReason = 'completed';
          errorCode = undefined;
        } catch {
          // Keep storage_error if seal cannot run
        }
      }
      break;
    }
  }
  if (stopReason === 'batch_limit') errorCode = 'OFFLINE_CONTINUATION_REQUIRED';
  return { ok: stopReason === 'completed', requestedSec, settledSec, settledBatches,
    totalBatches: settledBatches, stopReason, errorCode };
}
