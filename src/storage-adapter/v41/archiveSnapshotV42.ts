import type { ChronicleSaveEnvelopeV41 } from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import { evaluateDualBankLoadV41, parseAndVerifyBankJsonV41 } from './casProtocolV41.js';
import { formatSlotStorageKeyV41, type DualBankSlotRecordV41 } from './typesV41.js';

export interface ArchiveSnapshotV42 {
  readonly hash: string;
  readonly envelopes: readonly ChronicleSaveEnvelopeV41[];
}

export interface ArchiveReplacementV42 {
  readonly expectedHash: string;
  readonly envelopes: readonly ChronicleSaveEnvelopeV41[];
}

export function readArchiveSnapshotV42(records: ReadonlyMap<string, DualBankSlotRecordV41>): ArchiveSnapshotV42 {
  const rows = [...records].filter(([key]) => key.startsWith('pd:v41:')).sort(([a], [b]) => a.localeCompare(b));
  const envelopes = rows.map(([key, record]) => {
    const raw = record.activeBank === 'A' ? record.bankA : record.bankB;
    const checked = parseAndVerifyBankJsonV41(raw);
    if (!checked.ok || !checked.envelope || formatSlotStorageKeyV41(checked.envelope) !== key) {
      throw new Error('整档包含损坏或坐标冲突的角色档');
    }
    return checked.envelope;
  });
  return { hash: sha256CanonicalV4(rows), envelopes };
}

// Build the complete replacement before mutating the map; the adapter publishes it in one transaction.
export function prepareArchiveReplacementV42(records: ReadonlyMap<string, DualBankSlotRecordV41>, archive: ArchiveReplacementV42) {
  if (readArchiveSnapshotV42(records).hash !== archive.expectedHash) throw new Error('整档版本已变化');
  const next = new Map<string, DualBankSlotRecordV41>();
  for (const env of archive.envelopes) {
    const key = formatSlotStorageKeyV41(env);
    const verified = parseAndVerifyBankJsonV41(JSON.stringify(env), env);
    if (!verified.ok || next.has(key) || env.accountId !== 'local_pioneer') throw new Error('整档角色校验失败');
    const current = evaluateDualBankLoadV41(records.get(key) ?? null, env).envelope;
    if (current && current.payloadSha256 !== env.payloadSha256) throw new Error('不能覆盖本地角色记录');
    next.set(key, { activeBank: 'A', bankA: JSON.stringify(env), bankB: null });
  }
  for (const env of readArchiveSnapshotV42(records).envelopes) {
    if (!next.has(formatSlotStorageKeyV41(env))) throw new Error('不能删除本地角色记录');
  }
  return next;
}
