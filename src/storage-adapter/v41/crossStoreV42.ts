import type { TransactionReceiptV42, ChronicleSaveEnvelopeV41, EquipmentInstanceV41 } from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import type { IStorageAdapter, RollingBufferBundle } from '../types.js';
import { evaluateDualBankCasCommitV41, evaluateDualBankLoadV41, sealEnvelopeV41 } from './casProtocolV41.js';
import {
  computeCachedStashSha256V43,
  EMPTY_STASH_V43,
  evaluateDomainVaultLoadV43,
  extractTargetStashFromDraftV43,
  formatDomainVaultKeyV43,
  hasNonEnumerableStashHintV43,
  isPreSlimmedVaultPointerDraftV43,
  planDomainVaultDualBankUpdateV43,
  stripInlineStashToSlimDraftV43,
} from './domainVaultV43.js';
import { formatSlotStorageKeyV41, type DualBankSlotRecordV41, type IV41StorageAdapter } from './typesV41.js';
import { prepareArchiveReplacementV42, type ArchiveReplacementV42 } from './archiveSnapshotV42.js';

export interface CrossIntentV42 {
  receipt: TransactionReceiptV42;
  expectedHash: string | null;
  next: ChronicleSaveEnvelopeV41 | null;
  /** Present only when the domain shared stash changed in this transaction; omitted on 99% of combat waves. */
  vaultStash?: readonly EquipmentInstanceV41[];
  // The host bank and every role become visible through one committed receipt.
  archive?: ArchiveReplacementV42;
}

export type StagedHostV42 = RollingBufferBundle & { pendingV42?: CrossIntentV42 };

function receiptKey(id: string) { return `txn42:${id}`; }

export function readReceiptV42(records: ReadonlyMap<string, DualBankSlotRecordV41>, id: string): TransactionReceiptV42 | null {
  const row = records.get(receiptKey(id));
  if (!row) return null;
  if (!row.bankA) throw new Error('损坏的事务回执');
  const receipt = JSON.parse(row.bankA);
  if (receipt.transactionId !== id || !['pending', 'committed'].includes(receipt.status)) throw new Error('无效的事务回执');
  return receipt;
}

function normalizeIntentNextForVaultV43(next: ChronicleSaveEnvelopeV41, explicitVaultStash?: readonly EquipmentInstanceV41[]): {
  readonly slimNext: ChronicleSaveEnvelopeV41;
  readonly targetStash: readonly EquipmentInstanceV41[] | null;
  readonly itemsSha256: string | null;
} {
  if (next.stash === undefined && explicitVaultStash === undefined) {
    return { slimNext: next, targetStash: null, itemsSha256: next.vaultSha256 ?? null };
  }
  const { slimDraft, targetStash, itemsSha256 } = stripInlineStashToSlimDraftV43(next, explicitVaultStash);
  return { slimNext: sealEnvelopeV41(slimDraft), targetStash, itemsSha256 };
}

// Both passes run inside the V4.1 read/write transaction. Only the second flips visibility.
export function applyIntentV42(records: Map<string, DualBankSlotRecordV41>, intent: CrossIntentV42,
  publish: boolean, valid: () => boolean): TransactionReceiptV42 {
  const { receipt, next, expectedHash } = intent;
  const prior = readReceiptV42(records, receipt.transactionId);
  if (prior && prior.payloadHash !== receipt.payloadHash) throw new Error('事务 ID 载荷冲突');
  if (prior?.status === 'committed') return prior;
  if (publish && !prior) throw new Error('缺少预提交回执');
  if (intent.archive) {
    const replacement = prepareArchiveReplacementV42(records, intent.archive);
    if (!valid()) throw new Error('租约失效或宿主版本已变化');
    const result: TransactionReceiptV42 = { ...receipt, status: publish ? 'committed' : 'pending' };
    if (publish) {
      for (const key of [...records.keys()]) {
        if (key.startsWith('pd:v41:') || key.startsWith('vault43:')) records.delete(key);
      }
      for (const [key, value] of replacement) records.set(key, value);
    }
    records.set(receiptKey(receipt.transactionId), { activeBank: 'A', bankA: JSON.stringify(result), bankB: null });
    return result;
  }
  if (!next) throw new Error('缺少角色提交载荷');
  const norm = normalizeIntentNextForVaultV43(next, intent.vaultStash);
  const key = formatSlotStorageKeyV41(receipt);
  const record = records.get(key) ?? null;
  const current = evaluateDualBankLoadV41(record, receipt);
  if ((current.envelope?.payloadSha256 ?? null) !== expectedHash) throw new Error('目标角色或版本已变化');
  const cas = evaluateDualBankCasCommitV41(record, receipt, norm.slimNext, { expectedRev: receipt.v41Revision });
  if (!cas.nextRecord || cas.result.status !== 'COMMITTED') throw new Error(cas.result.errorCode ?? cas.result.status);
  const vKey = formatDomainVaultKeyV43(receipt);
  let vaultNextRec: DualBankSlotRecordV41 | null = null;
  let vaultChanged = false;
  if (norm.targetStash !== null && norm.itemsSha256 !== null) {
    const vPlan = planDomainVaultDualBankUpdateV43(records.get(vKey) ?? null, receipt, norm.targetStash, norm.itemsSha256);
    if (!vPlan.ok) throw new Error(vPlan.errorCode ?? '共享仓库状态异常');
    vaultChanged = vPlan.vaultChanged;
    vaultNextRec = vPlan.nextVaultRecord;
  } else if (norm.itemsSha256 !== null) {
    const curVault = evaluateDomainVaultLoadV43(records.get(vKey) ?? null, receipt);
    if (curVault.status !== 'OK' || !curVault.vault || curVault.vault.itemsSha256 !== norm.itemsSha256) {
      throw new Error('共享仓库指针已变化或损坏');
    }
  }
  if (!valid()) throw new Error('租约失效或宿主版本已变化');
  const result: TransactionReceiptV42 = { ...receipt, status: publish ? 'committed' : 'pending' };
  if (publish) {
    records.set(key, cas.nextRecord);
    if (vaultChanged && vaultNextRec) records.set(vKey, vaultNextRec);
  }
  records.set(receiptKey(receipt.transactionId), { activeBank: 'A', bankA: JSON.stringify(result), bankB: null });
  return result;
}

function hashIntent(host: RollingBufferBundle, intent: CrossIntentV42) {
  // slimNext.vaultSha256 already cryptographically commits to every item in vaultStash (Merkle pointer),
  // so hashIntent omits duplicating the 500-item vaultStash payload inside the SHA-256 preimage.
  const { vaultStash: _omittedMerkleLeaves, ...slimIntent } = intent;
  return sha256CanonicalV4({ host, ...slimIntent, receipt: { ...intent.receipt, payloadHash: '' } });
}

// An interrupted prepare is invisible: the previous rolling bank remains authoritative.
export async function resolveHostV42(staged: StagedHostV42, adapter?: IV41StorageAdapter) {
  const { pendingV42, ...host } = staged;
  if (!pendingV42) return staged;
  if (!adapter?.readReceipt) throw new Error('无法核对跨库回执');
  const { receipt } = pendingV42;
  const saved = await adapter.readReceipt(receipt.transactionId);
  if (!saved || saved.payloadHash !== receipt.payloadHash || receipt.payloadHash !== hashIntent(host, pendingV42)) {
    throw new Error('跨库回执不匹配');
  }
  if (pendingV42.vaultStash && pendingV42.next?.vaultSha256) {
    if (computeCachedStashSha256V43(pendingV42.vaultStash) !== pendingV42.next.vaultSha256) {
      throw new Error('跨库共享仓库哈希不匹配');
    }
  }
  return saved.status === 'committed' ? host : null;
}

import type { TabLeaseWriteContextV41 } from './tabLeaseWriteGuardV41.js';

export async function commitCrossStoreV42(host: IStorageAdapter, adapter: IV41StorageAdapter,
  bundle: RollingBufferBundle, next: ChronicleSaveEnvelopeV41 | null, expectedHash: string | null,
  operation: Pick<TransactionReceiptV42, 'transactionId' | 'characterId' | 'runOrBatchId' | 'phase' | 'sequence' | 'hostRevision'>,
  valid: () => boolean, archive?: ArchiveReplacementV42, writeContext?: TabLeaseWriteContextV41) {
  if (!host.loadRollingBufferDetailed || !adapter.applyIntent || !adapter.readReceipt || !valid()) throw new Error('无有效租约或存储不支持跨库提交');
  if (!next && !archive) throw new Error('缺少角色提交载荷');
  let slimNext = next;
  let vaultStash: readonly EquipmentInstanceV41[] | undefined;
  if (next && !archive) {
    if (hasNonEnumerableStashHintV43(next) || next.stash !== undefined) {
      const targetStash = extractTargetStashFromDraftV43(next);
      const split = stripInlineStashToSlimDraftV43(next, targetStash);
      slimNext = sealEnvelopeV41(split.slimDraft);
      vaultStash = targetStash;
    } else if (isPreSlimmedVaultPointerDraftV43(next)) {
      // Pre-slimmed fast-path envelope (e.g. non-stash combat wave): keep vaultSha256 intact and omit vaultStash!
      slimNext = sealEnvelopeV41(next);
      vaultStash = undefined;
    } else {
      slimNext = sealEnvelopeV41(next);
      vaultStash = EMPTY_STASH_V43;
    }
  }
  const { accountId, domain, slotId } = slimNext ?? { accountId: 'local_pioneer', domain: 'normal' as const, slotId: 'v41_normal_slot_1' };
  const intent: CrossIntentV42 = {
    expectedHash,
    next: slimNext,
    ...(vaultStash !== undefined ? { vaultStash } : {}),
    receipt: { ...operation, accountId, domain, slotId, v41Revision: (slimNext?.rev ?? 1) - 1, status: 'pending', payloadHash: '' },
  };
  if (archive) intent.archive = archive;
  intent.receipt = { ...intent.receipt, payloadHash: hashIntent(bundle, intent) };
  // Check committed replay and host rolling buffer BEFORE persisting a pending receipt so host-version aborts never orphan pending receipts.
  const prior = await adapter.readReceipt(operation.transactionId);
  if (prior) {
    if (prior.payloadHash !== intent.receipt.payloadHash) throw new Error('事务 ID 载荷冲突');
    if (prior.status === 'committed') return prior;
  }
  const previousRes = await host.loadRollingBufferDetailed(bundle.bufferTag === 'A' ? 'B' : 'A');
  const inactiveRes = await host.loadRollingBufferDetailed(bundle.bufferTag);
  if (previousRes.status !== 'OK' || inactiveRes.status === 'READ_ERROR' ||
      previousRes.bundle.savedAt !== operation.hostRevision ||
      (inactiveRes.status === 'OK' && inactiveRes.bundle.savedAt >= previousRes.bundle.savedAt)) {
    throw new Error('宿主版本已变化');
  }
  const prepared = await adapter.applyIntent(intent, false, valid, writeContext);
  if (prepared.status === 'committed') return prepared;
  const previous = previousRes.bundle;
  const staged: StagedHostV42 = { ...bundle, pendingV42: intent };
  if (!valid() || !await host.saveRollingBuffer(bundle.bufferTag, staged, undefined, writeContext)) throw new Error('宿主暂存失败');
  const saved = await host.loadRollingBufferDetailed(bundle.bufferTag);
  if (saved.status !== 'EMPTY' || saved.pendingHash !== intent.receipt.payloadHash) throw new Error('宿主暂存校验失败');
  const check = await host.loadRollingBuffer(previous.bufferTag);
  if (!valid() || check?.savedAt !== previous.savedAt || check.checksumCrc32 !== previous.checksumCrc32) {
    throw new Error('租约失效或宿主版本已变化');
  }
  try {
    return await adapter.applyIntent(intent, true, valid, writeContext);
  } catch (error) {
    const receipt = await adapter.readReceipt(operation.transactionId);
    if (receipt?.status === 'committed' && receipt.payloadHash === intent.receipt.payloadHash) return receipt;
    throw error;
  }
}
