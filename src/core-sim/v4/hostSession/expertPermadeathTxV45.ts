/**
 * PerpetualDusk V4.5 (M03-01) · Atomic Cross-Store Expert Permadeath Archival
 * Commits host `isFallenHardcore` + `epitaph` and V4.1 `expertPermadeathFrozen` + `runtime.life = 0`
 * under one `commitCrossStoreV42` receipt so no crash or write failure can split-brain the two stores.
 */

import type { RollingBufferBundle } from '../../../storage-adapter/types.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import { commitCrossStoreV42 } from '../../../storage-adapter/v41/crossStoreV42.js';
import type { V41SlotCoordinate } from '../../../storage-adapter/v41/typesV41.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { buildEconomyTransactionIdV42 } from './materialCrossStoreTxV42.js';
import { invalidateOfflineQualificationV42 } from './offlineQualificationV42.js';
import { crc32HexV4, tryRestoreRollingBuffersV4 } from './shellArchiveCodecV4.js';
import { nextLogicalClockMsV4 } from './shellDagAndSlotsV4.js';
import { enqueueTrackedSettlementV4, getShellLeaseHooksV4, runExclusiveHostSaveV42 } from './shellLeaseRuntimeHooksV4.js';
import { getRegisteredV41SessionForHostV4, getRegisteredV41StorageAdapterForHostV4 } from './v41SingleSourceBridgeV4.js';

export function dispatchExpertPermadeathCrossStoreV45(cr: any, sl: any): boolean {
  const v41 = getRegisteredV41SessionForHostV4();
  const adapter = getRegisteredV41StorageAdapterForHostV4();
  const host = cr?.getStorageAdapter?.();
  if (!v41 || !adapter?.applyIntent || !adapter?.readReceipt || !host?.loadRollingBufferDetailed) {
    return false;
  }
  const init = v41.getSession();
  if (init.domain !== 'expert') return false;
  if (sl._v41SlotId && sl._v41SlotId !== init.slotId) return false;
  const createdMs = init.heroMeta.createdLogicalMs;
  if (sl._v41CreatedLogicalMs !== undefined && sl._v41CreatedLogicalMs !== createdMs) return false;
  const coord: V41SlotCoordinate = { accountId: init.accountId, domain: init.domain, slotId: init.slotId };
  const epitaph = String(sl.epitaph || '');
  const captured = getShellLeaseHooksV4()?.captureWriteValidityCheck?.() ?? (() => true);
  const valid = () =>
    Boolean(captured()) && v41 === getRegisteredV41SessionForHostV4() && adapter === getRegisteredV41StorageAdapterForHostV4();

  void enqueueTrackedSettlementV4('expert_permadeath_freeze', (writeContext) =>
    runExclusiveHostSaveV42(async () => {
      await v41.waitForPendingWrites();
      if (!valid()) return;
      const restored = await tryRestoreRollingBuffersV4(host);
      if (restored.restored === false) throw new Error(restored.errorCode ?? 'HOST_RESTORE_FAILED');
      const loaded = await adapter.loadSlot(coord);
      if (loaded.status !== 'OK' || !loaded.envelope) throw new Error('V41_SLOT_UNAVAILABLE');
      const env = loaded.envelope;
      if (env.domain !== 'expert' || env.heroMeta.createdLogicalMs !== createdMs) return;
      const cloned = JSON.parse(JSON.stringify({
        slots: restored.bundle.slots,
        realms: restored.bundle.realms,
        itemsLedger: restored.bundle.itemsLedger,
        activeSlotId: restored.bundle.activeSlotId,
      }));
      const targetSlot = cloned.slots.find(
        (s: any) => s && s.realm === 'hardcore' && s._v41SlotId === coord.slotId && s._v41CreatedLogicalMs === createdMs,
      );
      if (!targetSlot) throw new Error('EXPERT_HOST_SLOT_NOT_FOUND');
      if (targetSlot.isFallenHardcore && env.expertPermadeathFrozen && env.runtime.life <= 0) {
        await v41.reloadFromGateway();
        return;
      }
      targetSlot.isFallenHardcore = true;
      if (epitaph) targetSlot.epitaph = epitaph;
      invalidateOfflineQualificationV42(targetSlot, 'defeat');
      const targetTag: 'A' | 'B' = restored.bundle.bufferTag === 'A' ? 'B' : 'A';
      const hostBundle: RollingBufferBundle = {
        ...restored.bundle,
        ...cloned,
        bufferTag: targetTag,
        savedAt: restored.bundle.savedAt + 1,
        checksumCrc32: crc32HexV4(JSON.stringify(cloned)),
      };
      const { payloadSha256: _oldSha, ...envDraft } = env;
      const nextEnvelope = sealEnvelopeV41({
        ...envDraft,
        rev: env.rev + 1,
        expertPermadeathFrozen: true,
        runtime: { ...env.runtime, life: 0 },
      });
      const characterId = `${coord.slotId}:${createdMs}`;
      const runOrBatchId = `expert-defeat:${createdMs}`;
      const phaseTag = `expert_permadeath:${sha256CanonicalV4({ epitaph })}`;
      const transactionId = buildEconomyTransactionIdV42({
        ...coord, characterId, runOrBatchId, phase: 'expert_permadeath', sequence: env.rev,
      });
      await commitCrossStoreV42(
        host, adapter, hostBundle, nextEnvelope, env.payloadSha256,
        { transactionId, characterId, runOrBatchId, phase: phaseTag, sequence: env.rev, hostRevision: restored.bundle.savedAt },
        valid, undefined, writeContext,
      );
      nextLogicalClockMsV4(hostBundle.savedAt);
      cr.lastCrc32 = hostBundle.checksumCrc32;
      cr.activeBufferTag = hostBundle.bufferTag === 'A' ? 'B' : 'A';
      await v41.reloadFromGateway();
    }),
  );
  return true;
}
