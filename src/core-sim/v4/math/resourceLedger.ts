/**
 * PerpetualDusk V4 · 8-Field Resource Transaction Ledger
 * Distinguishes required holding threshold vs actualPaid expenditure vs post-cast refund (V4-M08),
 * and enforces actualPaid === 0 on free procs, Mana Shield damage_loss, self-burn & reservations.
 */

import type { ResourceDeltaKindV4, ResourceDeltaRecordV4 } from '../contracts/index.js';

export interface ActiveSpendRequestV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly resource: string;
  readonly sourceId: string;
  readonly currentPool: number;
  readonly usableMaxPool: number;
  readonly requiredToHold: number;
  readonly costAfterReduction: number;
  readonly postPayRefund?: number;
  readonly isFreeCast?: boolean;
  /** Life payments (e.g. 4B Reckless) must leave >= 1 life when cannotPayToDeath is true */
  readonly cannotPayToDeath?: boolean;
}

export interface ActiveSpendOutcomeV4 {
  readonly affordable: boolean;
  readonly nextPool: number;
  readonly actualPaid: number;
  readonly refunded: number;
  readonly overflow: number;
  readonly ledgerRecord: ResourceDeltaRecordV4 | null;
}

export function commitActiveResourceSpendV4(req: ActiveSpendRequestV4): ActiveSpendOutcomeV4 {
  const before = Math.max(0, req.currentPool);
  const required = req.isFreeCast ? 0 : Math.max(0, req.requiredToHold);
  const actualCost = req.isFreeCast ? 0 : Math.max(0, req.costAfterReduction);

  if (before < required || before < actualCost) {
    return { affordable: false, nextPool: before, actualPaid: 0, refunded: 0, overflow: 0, ledgerRecord: null };
  }
  if (req.cannotPayToDeath && actualCost > 0 && before - actualCost < 1) {
    return { affordable: false, nextPool: before, actualPaid: 0, refunded: 0, overflow: 0, ledgerRecord: null };
  }

  const afterDeduction = before - actualCost;
  const rawRefund = Math.max(0, req.postPayRefund ?? 0);
  const cap = Math.max(before, req.usableMaxPool);
  const afterRefund = Math.min(cap, afterDeduction + rawRefund);
  const refunded = afterRefund - afterDeduction;
  const overflow = Math.max(0, afterDeduction + rawRefund - cap);

  const ledgerRecord: ResourceDeltaRecordV4 = {
    frame: req.frame,
    eventSeq: req.eventSeq,
    resource: req.resource,
    sourceId: req.sourceId,
    kind: 'active_pay',
    before,
    required,
    actualPaid: actualCost,
    reserved: 0,
    refunded,
    overflow,
    after: afterRefund,
  };

  return {
    affordable: true,
    nextPool: afterRefund,
    actualPaid: actualCost,
    refunded,
    overflow,
    ledgerRecord,
  };
}

export function createNonPaymentResourceRecordV4(params: {
  readonly frame: number;
  readonly eventSeq: number;
  readonly resource: string;
  readonly sourceId: string;
  readonly kind: Exclude<ResourceDeltaKindV4, 'active_pay'>;
  readonly before: number;
  readonly after: number;
  readonly reserved?: number;
  readonly overflow?: number;
}): ResourceDeltaRecordV4 {
  return {
    frame: params.frame,
    eventSeq: params.eventSeq,
    resource: params.resource,
    sourceId: params.sourceId,
    kind: params.kind,
    before: params.before,
    required: 0,
    actualPaid: 0,
    reserved: params.reserved ?? 0,
    refunded: 0,
    overflow: params.overflow ?? 0,
    after: params.after,
  };
}
