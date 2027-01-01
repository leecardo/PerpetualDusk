import type { ChronicleSaveEnvelopeV41 } from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import { evaluateDualBankLoadV41, parseAndVerifyBankJsonV41 } from './casProtocolV41.js';
import {
  formatDomainVaultKeyV43,
  parseAndVerifyDomainVaultJsonV43,
  type DomainVaultEnvelopeV43,
} from './domainVaultV43.js';
import { formatSlotStorageKeyV41, type DualBankSlotRecordV41 } from './typesV41.js';

export interface ArchiveSnapshotV42 {
  readonly hash: string;
  readonly envelopes: readonly ChronicleSaveEnvelopeV41[];
  readonly vaults?: readonly DomainVaultEnvelopeV43[];
}

export interface ArchiveReplacementV42 {
  readonly expectedHash: string;
  readonly envelopes: readonly ChronicleSaveEnvelopeV41[];
  readonly vaults?: readonly DomainVaultEnvelopeV43[];
}

export function readArchiveSnapshotV42(records: ReadonlyMap<string, DualBankSlotRecordV41>): ArchiveSnapshotV42 {
  const slotRows = [...records].filter(([key]) => key.startsWith('pd:v41:')).sort(([a], [b]) => a.localeCompare(b));
  const vaultRows = [...records].filter(([key]) => key.startsWith('vault43:')).sort(([a], [b]) => a.localeCompare(b));
  const envelopes = slotRows.map(([key, record]) => {
    if (record.activeBank !== 'A' && record.activeBank !== 'B') throw new Error('整档包含指针损坏的角色档');
    const raw = record.activeBank === 'A' ? record.bankA : record.bankB;
    const checked = parseAndVerifyBankJsonV41(raw);
    if (!checked.ok || !checked.envelope || formatSlotStorageKeyV41(checked.envelope) !== key) {
      throw new Error('整档包含损坏或坐标冲突的角色档');
    }
    return checked.envelope;
  });
  const vaults = vaultRows.map(([key, record]) => {
    if (record.activeBank !== 'A' && record.activeBank !== 'B') throw new Error('整档包含指针损坏的共享仓库档');
    const raw = record.activeBank === 'A' ? record.bankA : record.bankB;
    const checked = parseAndVerifyDomainVaultJsonV43(raw);
    if (!checked.ok || !checked.vault || formatDomainVaultKeyV43(checked.vault) !== key) {
      throw new Error('整档包含损坏或坐标冲突的共享仓库档');
    }
    return checked.vault;
  });
  return {
    hash: sha256CanonicalV4(vaultRows.length > 0 ? { slotRows, vaultRows } : slotRows),
    envelopes,
    ...(vaults.length > 0 ? { vaults } : {}),
  };
}

// Build the complete replacement before mutating the map; the adapter publishes it in one transaction.
export function prepareArchiveReplacementV42(records: ReadonlyMap<string, DualBankSlotRecordV41>, archive: ArchiveReplacementV42) {
  const curSnap = readArchiveSnapshotV42(records);
  if (curSnap.hash !== archive.expectedHash) throw new Error('整档版本已变化');
  const next = new Map<string, DualBankSlotRecordV41>();
  for (const env of archive.envelopes) {
    const key = formatSlotStorageKeyV41(env);
    const verified = parseAndVerifyBankJsonV41(JSON.stringify(env), env);
    if (!verified.ok || next.has(key) || env.accountId !== 'local_pioneer') throw new Error('整档角色校验失败');
    const current = evaluateDualBankLoadV41(records.get(key) ?? null, env).envelope;
    if (current && current.payloadSha256 !== env.payloadSha256) throw new Error('不能覆盖本地角色记录');
    next.set(key, { activeBank: 'A', bankA: JSON.stringify(env), bankB: null });
  }
  for (const vault of archive.vaults ?? []) {
    const vKey = formatDomainVaultKeyV43(vault);
    const verified = parseAndVerifyDomainVaultJsonV43(JSON.stringify(vault), vault);
    if (!verified.ok || next.has(vKey) || vault.accountId !== 'local_pioneer') throw new Error('整档共享仓库校验失败');
    next.set(vKey, { activeBank: 'A', bankA: JSON.stringify(vault), bankB: null });
  }
  for (const env of curSnap.envelopes) {
    if (!next.has(formatSlotStorageKeyV41(env))) throw new Error('不能删除本地角色记录');
  }
  return next;
}
