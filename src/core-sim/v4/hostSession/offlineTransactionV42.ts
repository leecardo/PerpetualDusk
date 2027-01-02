/** V4.2.0.12 / V4.3.0.0 · Offline origin, wallet, host materials, XP and time advance under one receipt. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import { isEquipmentStorageFullV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { sessionFromEnvelopeV41 } from '../itemization/intentPlannerV41.js';
import { buildEconomyTransactionIdV42, buildPreparedTxV42, checkExistingReceiptV42,
  commitPreparedEconomyTxLockedV42, loadAndVerifyStoresV42,
  type EconomyTxBaseContextV42, type VerifiedStoresSnapshotV42 } from './materialCrossStoreTxV42.js';
import type { PandemoniumLedgerV42 } from './materialLedgerAndDropsV42.js';
import { runExclusiveHostSaveV42 } from './shellLeaseRuntimeHooksV4.js';
import { crc32HexV4 } from './shellArchiveCodecV4.js';
import {
  applyClearedWavesToSlotBeltV491,
  cloneBeltStateV491,
  ensureSlotBeltStateV491,
  isValidBeltCountsV491,
} from './beltPersistenceV491.js';
import { freezeOfflinePlanV42 } from './offlinePlanV42.js';
import { planOfflineWaveV42 } from './offlineWaveSettlementV42.js';
import {
  applyV491OfflineQualificationMigrationOnce,
  offlineBuildFingerprintV42,
  recordCommittedWaypointWaveV42,
  invalidateOfflineQualificationV42,
  type WaypointWaveSampleV42,
} from './offlineQualificationV42.js';
import { markExpeditionBossClearedInRunV491 } from './expeditionBossAndRepeatV491.js';
import type { SingleWaveSettlementInputV42 } from './onlineWaveSettlementV42.js';
import { creditWaveXpV4 as creditOfflineXpV42 } from './waveProgressionV4.js';

type Mutation = { envelope: ChronicleSaveEnvelopeV41; ledger?: PandemoniumLedgerV42; slot: any; consumedSec?: number; grantedSec?: number };

function mutateOfflineV42(ctx: EconomyTxBaseContextV42, phase: string, request: unknown,
  mutate: (snap: VerifiedStoresSnapshotV42, slot: any) => Mutation) {
  return runExclusiveHostSaveV42(async () => {
    const snap = await loadAndVerifyStoresV42(ctx, true);
    const phaseTag = `${phase}:${sha256CanonicalV4(request)}`;
    const transactionId = buildEconomyTransactionIdV42({ ...ctx.coord, characterId: snap.characterId,
      runOrBatchId: ctx.runOrBatchId, phase, sequence: ctx.sequence });
    const replay = await checkExistingReceiptV42(ctx, snap, transactionId, phaseTag);
    if (replay) {
      ctx.cr.unclaimedOfflineSeconds = snap.oldBundle.unclaimedOfflineSeconds ?? 0;
      return replay;
    }
    if (snap.oldBundle.checksumCrc32 !== ctx.cr.lastCrc32 || snap.oldBundle.bufferTag === ctx.cr.activeBufferTag) {
      throw new Error('HOST_VERSION_MISMATCH');
    }
    const next = mutate(snap, JSON.parse(JSON.stringify(snap.hostSlot)));
    const prepared = buildPreparedTxV42({ cr: ctx.cr, snap, runOrBatchId: ctx.runOrBatchId, phase, phaseTag,
      sequence: ctx.sequence, nextWallet: next.envelope.wallet, nextLedger: next.ledger ?? snap.ledger });
    const slots = prepared.hostBundle.slots.map((s: any) => s.slotId === next.slot.slotId ? next.slot : s);
    const core = { slots, realms: prepared.hostBundle.realms, itemsLedger: prepared.hostBundle.itemsLedger,
      activeSlotId: prepared.hostBundle.activeSlotId };
    const remaining = Math.max(0, (snap.oldBundle.unclaimedOfflineSeconds ?? ctx.cr.unclaimedOfflineSeconds) + (next.grantedSec ?? 0) - (next.consumedSec ?? 0));
    const { payloadSha256: _hash, ...draft } = next.envelope;
    const result = await commitPreparedEconomyTxLockedV42(ctx, { ...prepared,
      nextEnvelope: sealEnvelopeV41({ ...draft, rev: snap.envelope.rev + 1 }),
      hostBundle: { ...prepared.hostBundle, ...core, checksumCrc32: crc32HexV4(JSON.stringify(core)),
        unclaimedOfflineSeconds: remaining } });
    ctx.cr.unclaimedOfflineSeconds = remaining;
    return result;
  });
}

export function commitOfflineQualificationSampleV42(ctx: EconomyTxBaseContextV42, sample: WaypointWaveSampleV42,
  committedWatermark: number, mercenary: unknown = null) {
  return mutateOfflineV42(ctx, 'offline_sample', { sample, committedWatermark, mercenary }, (snap, slot) => {
    const plan = snap.envelope.offlinePlan;
    const isOfflineWave = plan?.snapshotV42 && committedWatermark >= plan.firstClaimId &&
      committedWatermark < plan.firstClaimId + (plan.waves ?? 0);
    if (snap.oldBundle.realms[snap.realmKey]?.activeEncounterTxV42 ||
        committedWatermark !== snap.envelope.claimWatermark || isOfflineWave) {
      throw new Error('UNCOMMITTED_OR_SPECIAL_WAVE');
    }
    if (!recordCommittedWaypointWaveV42(slot, sample, offlineBuildFingerprintV42(snap.envelope, mercenary), committedWatermark)) {
      throw new Error('INVALID_OR_DUPLICATE_SAMPLE');
    }
    return { envelope: snap.envelope, slot };
  });
}

export function commitOfflineInvalidationV42(ctx: EconomyTxBaseContextV42,
  reason: Parameters<typeof invalidateOfflineQualificationV42>[1]) {
  return mutateOfflineV42(ctx, 'offline_invalidate', { reason }, (snap, slot) => {
    invalidateOfflineQualificationV42(slot, reason);
    return { envelope: snap.envelope, slot };
  });
}

export function commitOfflinePlanV42(ctx: EconomyTxBaseContextV42, input: SingleWaveSettlementInputV42,
  options: Omit<Parameters<typeof freezeOfflinePlanV42>[3], 'batchId'> & { departureAtMs?: number }) {
  return mutateOfflineV42(ctx, 'offline_freeze', { input, options }, (snap, slot) => {
    const liveSlot = ctx.cr.slots?.find((s: any) => s && s.slotId === slot.slotId && s._v41CreatedLogicalMs === slot._v41CreatedLogicalMs);
    if (liveSlot && isValidBeltCountsV491(liveSlot.beltState)
        && Number(liveSlot.beltMusterEpochV491 || 0) >= Number(slot.beltMusterEpochV491 || 0)) {
      ensureSlotBeltStateV491(slot);
      slot.beltState = cloneBeltStateV491(liveSlot.beltState);
    }
    const active = snap.oldBundle.realms[snap.realmKey]?.activeEncounterTxV42;
    const plan = freezeOfflinePlanV42(snap.envelope, slot, input, { ...options,
      batchId: ctx.runOrBatchId, specialEncounterActive: Boolean(active) || options.specialEncounterActive });
    if (options.departureAtMs !== undefined) {
      if (!Number.isSafeInteger(options.departureAtMs) || options.departureAtMs < 0) throw new Error('INVALID_OFFLINE_DEPARTURE');
      slot.offlineDepartureV42 = { batchId: ctx.runOrBatchId, atMs: options.departureAtMs };
    }
    return { envelope: { ...snap.envelope, offlinePlan: plan }, slot };
  });
}
export function sealOfflineDurationV42(ctx: EconomyTxBaseContextV42, seconds: number) {
  return mutateOfflineV42(ctx, 'offline_duration', { seconds }, (snap, slot) => {
    const plan = snap.envelope.offlinePlan;
    if (!plan?.snapshotV42?.durationPending || plan.snapshotV42.batchId !== ctx.runOrBatchId ||
        !Number.isSafeInteger(seconds) || seconds < 1 || seconds > 259200 || (plan.waves ?? 0) !== 0) {
      throw new Error('INVALID_OFFLINE_DURATION');
    }
    return { envelope: { ...snap.envelope, offlinePlan: { ...plan, seconds, frames: seconds * 25,
      snapshotV42: { ...plan.snapshotV42, durationPending: false } } }, slot, grantedSec: seconds };
  });
}

export function commitOfflineWaveV42(ctx: EconomyTxBaseContextV42) {
  return mutateOfflineV42(ctx, 'offline_wave', { wave: ctx.sequence }, (snap, slot) => {
    const plan = snap.envelope.offlinePlan;
    if (!plan?.snapshotV42 || plan.snapshotV42.batchId !== ctx.runOrBatchId || ctx.sequence !== (plan.waves ?? 0)) {
      throw new Error('OFFLINE_PREFIX_CONFLICT');
    }
    const next = planOfflineWaveV42(snap.envelope, snap.ledger);
    const before = plan.snapshotV42;
    const after = next.envelope.offlinePlan!.snapshotV42!;
    // Upgrade from the historical level without overwriting XP earned after the origin was frozen.
    const gain = after.xpGained - before.xpGained;
    if (next.wave) slot.waypointOfflineCursorV42 = { batchId: ctx.runOrBatchId,
      waypointId: next.wave.input.waypointId, nextWaveNumber: after.nextIndex + 1 };
    slot.level ??= before.heroLevel;
    slot.xp ??= before.heroXp;
    creditOfflineXpV42(slot, gain);
    if (next.wave) {
      applyClearedWavesToSlotBeltV491(slot, [next.wave.input], 1);
      if (before.expeditionBossNodeKeyV491 && next.wave.input.sourceKind === 'expedition' && next.wave.input.isBossWave) {
        markExpeditionBossClearedInRunV491(slot, {
          runId: before.expeditionRunIdV491, difficulty: next.wave.input.difficulty,
          tormentTier: next.wave.input.tormentTier, killedBossId: next.wave.input.killedBossId,
          nodeId: next.wave.input.expeditionNodeIdV491 ?? slot.currentNodeId,
        });
      }
    }
    const envOut = slot.level > next.envelope.build.level
      ? { ...next.envelope, build: { ...next.envelope.build, level: slot.level } }
      : next.envelope;
    if ((envOut.offlinePlan?.done ?? 0) >= (envOut.offlinePlan?.batches ?? 1)) {
      applyV491OfflineQualificationMigrationOnce(slot, envOut);
    }
    return { envelope: envOut, slot, ledger: next.ledger, consumedSec: next.consumedSec };
  });
}

export function commitOfflineWaveBatchV42(ctx: EconomyTxBaseContextV42, maxWaves = 64) {
  const cap = Math.max(1, Math.min(256, Math.floor(maxWaves)));
  return mutateOfflineV42(ctx, 'offline_wave_batch', { wave: ctx.sequence, cap }, (snap, slot) => {
    const plan0 = snap.envelope.offlinePlan;
    if (!plan0?.snapshotV42 || plan0.snapshotV42.batchId !== ctx.runOrBatchId || ctx.sequence !== (plan0.waves ?? 0)) {
      throw new Error('OFFLINE_PREFIX_CONFLICT');
    }
    let curEnv = snap.envelope;
    let curLedger = snap.ledger;
    let consumedSec = 0;
    for (let step = 0; step < cap; step++) {
      if (step > 0 && isEquipmentStorageFullV41(sessionFromEnvelopeV41(curEnv))) break;
      const before = curEnv.offlinePlan!.snapshotV42!;
      let next: ReturnType<typeof planOfflineWaveV42>;
      try {
        next = planOfflineWaveV42(curEnv, curLedger);
      } catch (err) {
        if (step > 0 && err instanceof Error && err.message === 'STASH_CAPACITY_FULL') break;
        throw err;
      }
      const after = next.envelope.offlinePlan!.snapshotV42!;
      const gain = after.xpGained - before.xpGained;
      if (next.wave) {
        slot.waypointOfflineCursorV42 = {
          batchId: ctx.runOrBatchId,
          waypointId: next.wave.input.waypointId,
          nextWaveNumber: after.nextIndex + 1,
        };
      }
      slot.level ??= before.heroLevel;
      slot.xp ??= before.heroXp;
      creditOfflineXpV42(slot, gain);
      if (next.wave) {
        applyClearedWavesToSlotBeltV491(slot, [next.wave.input], 1);
        if (before.expeditionBossNodeKeyV491 && next.wave.input.sourceKind === 'expedition' && next.wave.input.isBossWave) {
          markExpeditionBossClearedInRunV491(slot, {
            runId: before.expeditionRunIdV491, difficulty: next.wave.input.difficulty,
            tormentTier: next.wave.input.tormentTier, killedBossId: next.wave.input.killedBossId,
            nodeId: next.wave.input.expeditionNodeIdV491 ?? slot.currentNodeId,
          });
        }
      }
      curEnv = next.envelope;
      curLedger = next.ledger;
      consumedSec += next.consumedSec;
      if (next.completed || next.envelope.offlinePlan!.done === next.envelope.offlinePlan!.batches) break;
    }
    const envOut = slot.level > curEnv.build.level
      ? { ...curEnv, build: { ...curEnv.build, level: slot.level } }
      : curEnv;
    if ((envOut.offlinePlan?.done ?? 0) >= (envOut.offlinePlan?.batches ?? 1)) {
      applyV491OfflineQualificationMigrationOnce(slot, envOut);
    }
    return { envelope: envOut, slot, ledger: curLedger, consumedSec };
  });
}

export function commitOfflineResyncRngV43(ctx: EconomyTxBaseContextV42) {
  return mutateOfflineV42(ctx, 'offline_rng_resync', { wave: ctx.sequence }, (snap, slot) => {
    const plan = snap.envelope.offlinePlan;
    if (!plan?.snapshotV42 || plan.snapshotV42.batchId !== ctx.runOrBatchId) {
      throw new Error('OFFLINE_PREFIX_CONFLICT');
    }
    const syncedPlan = {
      ...plan,
      snapshotV42: { ...plan.snapshotV42, nextRng: { ...snap.envelope.runtime.rng } },
    };
    return { envelope: { ...snap.envelope, offlinePlan: syncedPlan }, slot };
  });
}

export function commitOfflineAbortSealV43(ctx: EconomyTxBaseContextV42, reason: string) {
  return mutateOfflineV42(ctx, 'offline_abort_seal', { wave: ctx.sequence, reason }, (snap, slot) => {
    const plan = snap.envelope.offlinePlan;
    const rem = snap.oldBundle.unclaimedOfflineSeconds ?? ctx.cr.unclaimedOfflineSeconds ?? 0;
    if (!plan) return { envelope: snap.envelope, slot, consumedSec: rem };
    const sealedPlan = {
      ...plan,
      done: plan.batches,
      elapsed: plan.seconds,
      ...(plan.snapshotV42 ? { snapshotV42: { ...plan.snapshotV42, durationPending: false, nextRng: { ...snap.envelope.runtime.rng } } } : {}),
    };
    return { envelope: { ...snap.envelope, offlinePlan: sealedPlan }, slot, consumedSec: rem };
  });
}
