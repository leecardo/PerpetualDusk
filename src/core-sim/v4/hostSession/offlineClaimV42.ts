/** V4.2.0.12 · Resume only persisted origins; each yielding batch contains whole committed waves. */
import type { V41LiveSession } from '../itemization/sessionV41.js';
import type { IV41StorageAdapter } from '../../../storage-adapter/v41/typesV41.js';
import { commitOfflineWaveV42 } from './offlineTransactionV42.js';
import type { EconomyHostHandleV42 } from './materialCrossStoreTxV42.js';
import type { OfflineSettlementReceiptV41 } from './v41OfflineClaimCoordinatorV4.js';

export async function resumeOfflineClaimV42(cr: EconomyHostHandleV42, v41: V41LiveSession,
  adapter: IV41StorageAdapter, valid: () => boolean): Promise<OfflineSettlementReceiptV41> {
  await v41.reloadFromGateway();
  const start = v41.getSession().offlinePlan;
  if (!start?.snapshotV42) throw new Error('FROZEN_OFFLINE_PLAN_REQUIRED');
  const requestedSec = start.seconds - (start.elapsed ?? 0);
  let settledSec = 0;
  let settledBatches = 0;
  let stopReason: OfflineSettlementReceiptV41['stopReason'] = 'batch_limit';
  let errorCode: string | undefined;
  // Bound one UI claim; the persisted cursor makes the next click a continuation, not a new plan.
  for (let i = 0; i < 128; i++) {
    const state = v41.getSession();
    const plan = state.offlinePlan!;
    if (plan.done === plan.batches) { stopReason = 'completed'; break; }
    if (!valid()) { stopReason = 'lease_revoked'; errorCode = 'LEASE_REVOKED_MID_OFFLINE'; break; }
    try {
      await commitOfflineWaveV42({ cr, adapter, coord: { accountId: state.accountId, domain: state.domain, slotId: state.slotId },
        valid, runOrBatchId: plan.snapshotV42!.batchId, sequence: plan.waves ?? 0 });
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
