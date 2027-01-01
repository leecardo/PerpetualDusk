/** V4.2.0.12 / V4.3.0.16 · Resume only persisted origins; adaptive batching drains full 72h cap without deadlocking live combat. */
import type { V41LiveSession } from '../itemization/sessionV41.js';
import type { IV41StorageAdapter } from '../../../storage-adapter/v41/typesV41.js';
import {
  commitOfflineAbortSealV43,
  commitOfflineResyncRngV43,
  commitOfflineWaveBatchV42,
  commitOfflineWaveV42,
} from './offlineTransactionV42.js';
import type { EconomyHostHandleV42, EconomyTxBaseContextV42 } from './materialCrossStoreTxV42.js';
import type { OfflineSettlementReceiptV41 } from './v41OfflineClaimCoordinatorV4.js';

export interface ResumeOfflineClaimOptionsV43 {
  readonly adaptiveFullDrain?: boolean;
  readonly sealOnStashFull?: boolean;
  readonly writeContext?: EconomyTxBaseContextV42['writeContext'];
}

const TRANSIENT_TX_CONFLICT_RE = /HOST_VERSION_MISMATCH|目标角色或版本已变化|宿主版本已变化|宿主存档版本不一致|EXPECTED_REV_MISMATCH|STALE_REV/;
const UNRECOVERABLE_OFFLINE_PLAN_RE = /INVALID_OFFLINE|OFFLINE_PREFIX_CONFLICT|OFFLINE_RNG_PREFIX_CONFLICT|CHARACTER_IDENTITY|两库槽位/;

async function maybeSealTerminalOfflineStopV43(params: {
  readonly txCtx: EconomyTxBaseContextV42;
  readonly v41: V41LiveSession;
  readonly waves: number;
  readonly msg: string;
  readonly stopReason: OfflineSettlementReceiptV41['stopReason'];
  readonly fullDrain: boolean;
  readonly sealOnStashFull: boolean;
  readonly valid: () => boolean;
}): Promise<{ readonly stopReason: OfflineSettlementReceiptV41['stopReason']; readonly errorCode?: string }> {
  const { txCtx, v41, waves, msg, stopReason, fullDrain, sealOnStashFull, valid } = params;
  if (stopReason === 'stash_full' && sealOnStashFull && valid()) {
    try {
      await commitOfflineAbortSealV43({ ...txCtx, sequence: waves + 3000000 }, 'STASH_CAPACITY_FULL');
      await v41.reloadFromGateway();
    } catch {
      // Fallback seal in offlineLiveRuntimeV42 handles transient contention
    }
    return { stopReason: 'stash_full', errorCode: msg };
  }
  if (fullDrain && stopReason === 'storage_error' && UNRECOVERABLE_OFFLINE_PLAN_RE.test(msg) && valid()) {
    try {
      await commitOfflineAbortSealV43({ ...txCtx, sequence: waves + 2000000 }, msg);
      await v41.reloadFromGateway();
      return { stopReason: 'storage_error', errorCode: msg };
    } catch {
      // Keep storage_error if seal cannot run
    }
  }
  return { stopReason, errorCode: msg };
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
    const txCtx: EconomyTxBaseContextV42 = {
      cr, adapter,
      coord: { accountId: state.accountId, domain: state.domain, slotId: state.slotId },
      valid, runOrBatchId: plan.snapshotV42.batchId, sequence: plan.waves ?? 0,
      writeContext: opts?.writeContext,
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
        } catch { /* fall through */ }
      }
      const rawStop: OfflineSettlementReceiptV41['stopReason'] =
        msg === 'STASH_CAPACITY_FULL' ? 'stash_full' : /LEASE|租约/.test(msg) ? 'lease_revoked' : 'storage_error';
      const resolved = await maybeSealTerminalOfflineStopV43({
        txCtx, v41, waves: plan.waves ?? 0, msg, stopReason: rawStop,
        fullDrain, sealOnStashFull: Boolean(opts?.sealOnStashFull), valid,
      });
      stopReason = resolved.stopReason;
      errorCode = resolved.errorCode;
      break;
    }
  }
  if (stopReason === 'batch_limit') errorCode = 'OFFLINE_CONTINUATION_REQUIRED';
  return { ok: stopReason === 'completed', requestedSec, settledSec, settledBatches,
    totalBatches: settledBatches, stopReason, errorCode };
}
