import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import { tryRestoreRollingBuffersV4 } from '../../core-sim/v4/hostSession/shellArchiveCodecV4.js';
import type { IStorageAdapter, RollingBufferBundle } from '../types.js';
import type { IV41StorageAdapter } from './typesV41.js';
import type { TabLeaseWriteContextV41 } from './tabLeaseWriteGuardV41.js';
import { commitCrossStoreV42 } from './crossStoreV42.js';
import { archiveHostCrcV42, archiveHostV42, decodeBundleArchiveV42, encodeBundleArchiveV42,
  type ArchiveHostV42, type BundleArchiveV42 } from './bundleArchiveCodecV42.js';

async function readConsistentArchiveV42(host: IStorageAdapter, adapter: IV41StorageAdapter, valid: () => boolean) {
  if (!valid() || !adapter.readArchiveSnapshot) throw new Error('无有效租约或平台不支持整档快照');
  const before = await tryRestoreRollingBuffersV4(host);
  if (!before.restored) throw new Error('宿主存档不可用');
  const snapshot = await adapter.readArchiveSnapshot();
  const after = await tryRestoreRollingBuffersV4(host);
  const checked = await adapter.readArchiveSnapshot();
  if (!valid() || !after.restored || sha256CanonicalV4(before.bundle) !== sha256CanonicalV4(after.bundle) ||
      snapshot.hash !== checked.hash) throw new Error('整档版本已变化，请重试');
  const code = encodeBundleArchiveV42(archiveHostV42(before.bundle), snapshot.envelopes, snapshot.vaults);
  return { bundle: before.bundle, snapshot, code };
}

export async function exportBundleArchiveV42(host: IStorageAdapter, adapter: IV41StorageAdapter, valid: () => boolean): Promise<string> {
  return (await readConsistentArchiveV42(host, adapter, valid)).code;
}

function rejectUnsafeReplacementV42(local: BundleArchiveV42, incoming: BundleArchiveV42): void {
  if (!local.host.slots.length && !local.envelopes.length && !(local.vaults?.length) && !Object.keys(local.host.realms).length &&
      !Object.keys(local.host.itemsLedger).length && !Object.keys(local.host.offlineAck).length && !local.host.unclaimedOfflineSeconds) return;
  if (local.sha256 !== incoming.sha256) throw new Error('本地已有不同记录，不能安全合并支付、领取、离线水位或专家死亡；原档未改动');
}

export async function importBundleArchiveV42(host: IStorageAdapter, adapter: IV41StorageAdapter, code: string,
  valid: () => boolean, confirm: (message: string) => boolean, writeContext?: TabLeaseWriteContextV41): Promise<RollingBufferBundle> {
  const incoming = decodeBundleArchiveV42(code);
  const local = await readConsistentArchiveV42(host, adapter, valid);
  rejectUnsafeReplacementV42(decodeBundleArchiveV42(local.code), incoming);
  if (!valid() || !confirm(`确认恢复完整存档备份：共 ${incoming.host.slots.length} 位先驱，包含普通与专家模式进度、装备、地图、待领奖励与上次保存的离线进度？`)) {
    throw new Error('已取消导入');
  }
  const checked = await readConsistentArchiveV42(host, adapter, valid);
  if (checked.code !== local.code || checked.snapshot.hash !== local.snapshot.hash ||
      checked.bundle.savedAt !== local.bundle.savedAt) throw new Error('确认后整档版本已变化');
  const next = incoming.envelopes[0] ?? null;
  const bundle = { ...incoming.host, v44CleanRosterMigrated: true, schemaVersion: 4,
    bufferTag: local.bundle.bufferTag === 'A' ? 'B' as const : 'A' as const,
    savedAt: local.bundle.savedAt + 1, checksumCrc32: archiveHostCrcV42(incoming.host) };
  const transactionId = sha256CanonicalV4(['bundle-import', incoming.sha256, local.bundle.savedAt, local.snapshot.hash]);
  await commitCrossStoreV42(host, adapter, bundle, next, null, {
    transactionId, characterId: 'whole-archive', runOrBatchId: incoming.sha256, phase: 'bundle-import',
    sequence: bundle.savedAt, hostRevision: local.bundle.savedAt,
  }, valid, {
    expectedHash: local.snapshot.hash,
    envelopes: incoming.envelopes,
    ...(incoming.vaults ? { vaults: incoming.vaults } : {}),
  }, writeContext);
  if (!valid()) throw new Error('整档已提交但租约已转移，请重新加载');
  return bundle;
}

export function publishArchiveToRuntimeV42(cr: ArchiveHostV42 & { activeBufferTag: 'A' | 'B'; lastCrc32: string }, bundle: RollingBufferBundle): void {
  (cr as typeof cr & { _archiveGenerationV42?: number })._archiveGenerationV42 = ((cr as typeof cr & { _archiveGenerationV42?: number })._archiveGenerationV42 ?? 0) + 1;
  Object.assign(cr, archiveHostV42(bundle), { lastCrc32: bundle.checksumCrc32,
    activeBufferTag: bundle.bufferTag === 'A' ? 'B' : 'A' });
}
