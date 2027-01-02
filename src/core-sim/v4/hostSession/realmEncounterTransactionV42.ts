/** V4.2.0.11 · One serialized load/validate/plan/commit boundary for realm operations. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import {
  buildEconomyTransactionIdV42, buildPreparedTxV42, checkExistingReceiptV42,
  commitPreparedEconomyTxLockedV42, loadAndVerifyStoresV42,
  type EconomyTxBaseContextV42, type VerifiedStoresSnapshotV42,
} from './materialCrossStoreTxV42.js';
import type { PandemoniumLedgerV42 } from './materialLedgerAndDropsV42.js';
import { runExclusiveHostSaveV42 } from './shellLeaseRuntimeHooksV4.js';
import { readRealmCharacterStateV42, type RealmCharacterStateV42 } from './realmEncounterStateV42.js';
import { crc32HexV4 } from './shellArchiveCodecV4.js';
import {
  cloneBeltStateV491,
  ensureSlotBeltStateV491,
  isAtD0CampMusterV491,
  isValidBeltCountsV491,
  musterSlotBeltAtCampV491,
} from './beltPersistenceV491.js';
import { invalidateOfflineQualificationV42 } from './offlineQualificationV42.js';

export interface RealmMutationV42 {
  readonly state: RealmCharacterStateV42;
  readonly envelope?: ChronicleSaveEnvelopeV41;
  readonly ledger?: PandemoniumLedgerV42;
}

export function commitRealmMutationV42(ctx: EconomyTxBaseContextV42, phase: string, request: unknown,
  plan: (snap: VerifiedStoresSnapshotV42, state: RealmCharacterStateV42) => RealmMutationV42) {
  return runExclusiveHostSaveV42(async () => {
    const snap = await loadAndVerifyStoresV42(ctx, true);
    const phaseTag = `${phase}:${sha256CanonicalV4(request)}`;
    const transactionId = buildEconomyTransactionIdV42({ ...ctx.coord, characterId: snap.characterId,
      runOrBatchId: ctx.runOrBatchId, phase, sequence: ctx.sequence });
    const replay = await checkExistingReceiptV42(ctx, snap, transactionId, phaseTag);
    if (replay) return { ...replay, state: readRealmCharacterStateV42(ctx.cr.realms[snap.realmKey], snap.characterId) };
    if (snap.oldBundle.checksumCrc32 !== ctx.cr.lastCrc32 || snap.oldBundle.bufferTag === ctx.cr.activeBufferTag) {
      throw new Error('HOST_VERSION_MISMATCH');
    }
    const realm = snap.oldBundle.realms[snap.realmKey];
    const state = readRealmCharacterStateV42(realm, snap.characterId);
    const next = plan(snap, state);
    let env = next.envelope ?? snap.envelope;
    const prepared = buildPreparedTxV42({ cr: ctx.cr, snap, runOrBatchId: ctx.runOrBatchId,
      phase, phaseTag, sequence: ctx.sequence, nextLedger: next.ledger ?? snap.ledger, nextWallet: env.wallet,
      mutateRealm: (target) => {
        target.realmCharactersV42 = { ...(target.realmCharactersV42 ?? {}), [snap.characterId]: next.state };
        if (next.state.encounter) {
          target.activeEncounterTxV42 = { characterId: snap.characterId, runId: next.state.encounter.runId,
            phase: next.state.encounter.phase, kind: next.state.encounter.realmKind, transactionId };
        } else if (target.activeEncounterTxV42?.characterId === snap.characterId) {
          target.activeEncounterTxV42 = null;
        }
      },
    });
    if (state.encounter && !next.state.encounter && next.state.lastTerminal) {
      const slot = prepared.hostBundle.slots.find((s: any) => s.slotId === snap.hostSlot.slotId)!;
      const liveSlot = ctx.cr.slots?.find((s: any) => s && s.slotId === slot.slotId && s._v41CreatedLogicalMs === slot._v41CreatedLogicalMs);
      if (liveSlot && isValidBeltCountsV491(liveSlot.beltState)) {
        ensureSlotBeltStateV491(slot);
        slot.beltState = cloneBeltStateV491(liveSlot.beltState);
      }
      Object.assign(slot, next.state.lastTerminal.returnLocation, { waveTicks: 0 });
      if (next.state.lastTerminal.outcome === 'defeat') {
        invalidateOfflineQualificationV42(slot, 'defeat');
        slot.isFallenHardcore = env.domain === 'expert';
        if (slot.isFallenHardcore) env = { ...env, expertPermadeathFrozen: true, runtime: { ...env.runtime, life: 0 } };
        else Object.assign(slot, { currentNodeId: 'd0_camp', battleTrackMode: 'expedition', _manualCampHold: true });
      }
      if (!slot.isFallenHardcore && isAtD0CampMusterV491(slot)) musterSlotBeltAtCampV491(slot);
      const { slots, realms, itemsLedger, activeSlotId } = prepared.hostBundle;
      Object.assign(prepared.hostBundle, { checksumCrc32: crc32HexV4(JSON.stringify({ slots, realms, itemsLedger, activeSlotId })) });
    }
    const { payloadSha256: _old, ...draft } = env;
    const committed = await commitPreparedEconomyTxLockedV42(ctx, {
      ...prepared, nextEnvelope: sealEnvelopeV41({ ...draft, rev: snap.envelope.rev + 1 }),
    });
    return { ...committed, state: next.state };
  });
}
