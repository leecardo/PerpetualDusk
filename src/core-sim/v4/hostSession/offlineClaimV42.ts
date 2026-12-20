/** V4.2.0.12 / V4.3.0.0 · Resume only persisted origins; adaptive batching drains full 72h cap without deadlocking live combat. */
import type { V41LiveSession } from '../itemization/sessionV41.js';
import type { IV41StorageAdapter } from '../../../storage-adapter/v41/typesV41.js';
import { commitOfflineWaveBatchV42, commitOfflineWaveV42 } from './offlineTransactionV42.js';
import type { EconomyHostHandleV42 } from './materialCrossStoreTxV42.js';
import type { OfflineSettlementReceiptV41 } from './v41OfflineClaimCoordinatorV4.js';

export interface ResumeOfflineClaimOptionsV43 {
  readonly adaptiveFullDrain?: boolean;
}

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
  const requestedSec = start.seconds - (start.elapsed ?? 0);
  const fullDrain = Boolean(opts?.adaptiveFullDrain);
  const maxSteps = fullDrain ? 4200 : 128;
  let settledSec = 0;
  let settledBatches = 0;
  let stopReason: OfflineSettlementReceiptV41['stopReason'] = 'batch_limit';
  let errorCode: string | undefined;
  // Direct unit tests use default 128 single-wave bounded claim; live/UI coordinator uses adaptive full drain (first 16 waves 1-by-1 for crash hooks, then 64-wave chunks).
  for (let i = 0; i < maxSteps; i++) {
    const state = v41.getSession();
    const plan = state.offlinePlan!;
    if (plan.done === plan.batches) { stopReason = 'completed'; break; }
    if (!valid()) { stopReason = 'lease_revoked'; errorCode = 'LEASE_REVOKED_MID_OFFLINE'; break; }
    if (fullDrain && i > 0 && i % 8 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (!valid()) { stopReason = 'lease_revoked'; errorCode = 'LEASE_REVOKED_MID_OFFLINE'; break; }
    }
    const useChunk = fullDrain && settledBatches >= 16 && (plan.seconds - (plan.elapsed ?? 0)) > 60;
    const txCtx = {
      cr, adapter,
      coord: { accountId: state.accountId, domain: state.domain, slotId: state.slotId },
      valid, runOrBatchId: plan.snapshotV42!.batchId, sequence: plan.waves ?? 0,
    };
    try {
      if (useChunk) await commitOfflineWaveBatchV42(txCtx, 64);
      else await commitOfflineWaveV42(txCtx);
      await v41.reloadFromGateway();
      const next = v41.getSession().offlinePlan!;
      settledSec += (next.elapsed ?? 0) - (plan.elapsed ?? 0);
      settledBatches += (next.waves ?? 0) - (plan.waves ?? 0);
      if (next.done === next.batches) { stopReason = 'completed'; break; }
    } catch (error) {
      errorCode = error instanceof Error ? error.message : String(error);
      stopReason = errorCode === 'STASH_CAPACITY_FULL' ? 'stash_full' :
        /LEASE|租约/.test(errorCode) ? 'lease_revoked' : 'storage_error';
      break;
    }
  }
  if (stopReason === 'batch_limit') errorCode = 'OFFLINE_CONTINUATION_REQUIRED';
  return { ok: stopReason === 'completed', requestedSec, settledSec, settledBatches,
    totalBatches: settledBatches, stopReason, errorCode };
}
