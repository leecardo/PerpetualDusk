/**
 * PerpetualDusk V4 · Shared Dual-Bank CAS, Checksum Verification & Recovery Engine
 * Guarantees identical CAS, tamper detection, crash recovery & cross-gen rejection on all 4 platforms.
 */

import type { ChronicleSaveEnvelopeV4 } from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import type {
  DualBankSlotRecordV4,
  StorageBankIdV4,
  V4CasCommitOptions,
  V4CasCommitResult,
  V4LoadSlotResult,
  V4SlotCoordinate,
} from './types.js';

export function computeEnvelopeHashV4(draft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>): string {
  return sha256CanonicalV4({
    magic: draft.magic,
    schemaVersion: draft.schemaVersion,
    accountId: draft.accountId,
    domain: draft.domain,
    slotId: draft.slotId,
    rev: draft.rev,
    difficulty: draft.difficulty,
    build: draft.build,
    runtime: draft.runtime,
    expertPermadeathFrozen: Boolean(draft.expertPermadeathFrozen),
    claimWatermark: draft.claimWatermark ?? 0,
  });
}

export function sealEnvelopeV4(draft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>): ChronicleSaveEnvelopeV4 {
  return Object.freeze({
    ...draft,
    payloadSha256: computeEnvelopeHashV4(draft),
  });
}

export function parseAndVerifyBankJsonV4(
  rawJson: string | null,
  coord: V4SlotCoordinate,
): { readonly ok: boolean; readonly envelope?: ChronicleSaveEnvelopeV4; readonly errorCode?: string } {
  if (!rawJson) return { ok: false, errorCode: 'EMPTY_BANK' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorCode: 'CORRUPT_JSON' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, errorCode: 'INVALID_OBJECT' };
  }
  const env = parsed as Record<string, unknown>;
  if (env.magic !== 'PD_CHRONICLE_V4' || env.schemaVersion !== '4.0.0') {
    return { ok: false, errorCode: 'LEGACY_OR_FOREIGN_SCHEMA_REJECTED' };
  }
  if (env.accountId !== coord.accountId || env.domain !== coord.domain || env.slotId !== coord.slotId) {
    return { ok: false, errorCode: 'COORD_DOMAIN_MISMATCH' };
  }
  if (typeof env.rev !== 'number' || !Number.isInteger(env.rev) || env.rev < 1) {
    return { ok: false, errorCode: 'INVALID_REV' };
  }
  if (typeof env.payloadSha256 !== 'string') {
    return { ok: false, errorCode: 'MISSING_SHA256' };
  }
  const { payloadSha256, ...rest } = env as unknown as ChronicleSaveEnvelopeV4;
  const expectedHash = computeEnvelopeHashV4(rest);
  if (payloadSha256 !== expectedHash) {
    return { ok: false, errorCode: 'CHECKSUM_TAMPERED' };
  }
  return { ok: true, envelope: env as unknown as ChronicleSaveEnvelopeV4 };
}

export function evaluateDualBankLoadV4(
  record: DualBankSlotRecordV4 | null,
  coord: V4SlotCoordinate,
): V4LoadSlotResult {
  if (record == null || (record.activeBank === null && record.bankA === null && record.bankB === null)) {
    return { status: 'EMPTY', mode: 'healthy', envelope: null, recoverableBackupRev: null };
  }
  if (record.activeBank !== 'A' && record.activeBank !== 'B') {
    return { status: 'READONLY_RECOVERY', mode: 'readonly_recovery', envelope: null, recoverableBackupRev: null, errorCode: 'INVALID_BANK_POINTER' };
  }
  const activeRaw = record.activeBank === 'A' ? record.bankA : record.bankB;
  const backupRaw = record.activeBank === 'A' ? record.bankB : record.bankA;
  const activeCheck = parseAndVerifyBankJsonV4(activeRaw, coord);
  if (activeCheck.ok && activeCheck.envelope) {
    return { status: 'OK', mode: 'healthy', envelope: activeCheck.envelope, recoverableBackupRev: null };
  }
  const backupCheck = parseAndVerifyBankJsonV4(backupRaw, coord);
  return {
    status: 'READONLY_RECOVERY',
    mode: 'readonly_recovery',
    envelope: null,
    recoverableBackupRev: backupCheck.ok && backupCheck.envelope ? backupCheck.envelope.rev : null,
    errorCode: activeCheck.errorCode,
  };
}

export function evaluateDualBankCasCommitV4(
  currentRecord: DualBankSlotRecordV4 | null,
  coord: V4SlotCoordinate,
  nextDraft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
  options: V4CasCommitOptions,
): { readonly result: V4CasCommitResult; readonly nextRecord: DualBankSlotRecordV4 | null } {
  const loaded = evaluateDualBankLoadV4(currentRecord, coord);
  if (loaded.mode === 'readonly_recovery') {
    return {
      result: { status: 'READONLY_RECOVERY_BLOCKED', errorCode: loaded.errorCode },
      nextRecord: null,
    };
  }
  const currentRev = loaded.envelope?.rev ?? 0;
  if (loaded.envelope?.domain === 'expert' && loaded.envelope.expertPermadeathFrozen) {
    return {
      result: { status: 'EXPERT_PERMADEATH_FROZEN', currentRev },
      nextRecord: null,
    };
  }
  if (options.expectedRev !== currentRev) {
    return {
      result: { status: 'STALE_REV', currentRev },
      nextRecord: null,
    };
  }
  if (
    nextDraft.magic !== 'PD_CHRONICLE_V4' ||
    nextDraft.schemaVersion !== '4.0.0' ||
    nextDraft.accountId !== coord.accountId ||
    nextDraft.domain !== coord.domain ||
    nextDraft.slotId !== coord.slotId ||
    nextDraft.rev < currentRev + 1
  ) {
    return {
      result: { status: 'INVALID_ENVELOPE', currentRev, errorCode: 'ENVELOPE_INVARIANT_VIOLATION' },
      nextRecord: null,
    };
  }

  const prevWatermark = loaded.envelope?.claimWatermark ?? 0;
  const nextWatermark = nextDraft.claimWatermark ?? prevWatermark;
  if (nextWatermark < prevWatermark) {
    return {
      result: { status: 'INVALID_ENVELOPE', currentRev, errorCode: 'CLAIM_WATERMARK_REGRESSION' },
      nextRecord: null,
    };
  }

  const sealed = sealEnvelopeV4({ ...nextDraft, claimWatermark: nextWatermark });
  const serialized = JSON.stringify(sealed);
  const base: DualBankSlotRecordV4 = currentRecord ?? { activeBank: null, bankA: null, bankB: null };
  const targetBank: StorageBankIdV4 = base.activeBank === 'A' ? 'B' : 'A';
  const writtenPayload = options.faultTruncateWrittenBank ? serialized.slice(0, 18) : serialized;

  if (options.faultAbortBeforePointerFlip) {
    const partialRecord: DualBankSlotRecordV4 = {
      activeBank: base.activeBank,
      bankA: targetBank === 'A' ? writtenPayload : base.bankA,
      bankB: targetBank === 'B' ? writtenPayload : base.bankB,
    };
    return {
      result: { status: 'CRASH_ABORTED', currentRev, errorCode: 'POWER_LOSS_BEFORE_POINTER_FLIP' },
      nextRecord: partialRecord,
    };
  }

  const verifyBack = parseAndVerifyBankJsonV4(writtenPayload, coord);
  if (!verifyBack.ok) {
    return {
      result: { status: 'CRASH_ABORTED', currentRev, errorCode: verifyBack.errorCode },
      nextRecord: null,
    };
  }

  const nextRecord: DualBankSlotRecordV4 = {
    activeBank: targetBank,
    bankA: targetBank === 'A' ? writtenPayload : base.bankA,
    bankB: targetBank === 'B' ? writtenPayload : base.bankB,
  };
  return {
    result: { status: 'COMMITTED', committedRev: sealed.rev, currentRev: sealed.rev },
    nextRecord,
  };
}

export function evaluateBackupRestoreV4(
  currentRecord: DualBankSlotRecordV4 | null,
  coord: V4SlotCoordinate,
): { readonly loadResult: V4LoadSlotResult; readonly repairedRecord: DualBankSlotRecordV4 | null } {
  if (!currentRecord || (currentRecord.activeBank !== 'A' && currentRecord.activeBank !== 'B')) {
    return { loadResult: evaluateDualBankLoadV4(currentRecord, coord), repairedRecord: null };
  }
  const backupBank: StorageBankIdV4 = currentRecord.activeBank === 'A' ? 'B' : 'A';
  const backupRaw = backupBank === 'A' ? currentRecord.bankA : currentRecord.bankB;
  const check = parseAndVerifyBankJsonV4(backupRaw, coord);
  if (!check.ok || !check.envelope) {
    return {
      loadResult: {
        status: 'READONLY_RECOVERY',
        mode: 'readonly_recovery',
        envelope: null,
        recoverableBackupRev: null,
        errorCode: 'NO_VALID_BACKUP_AVAILABLE',
      },
      repairedRecord: null,
    };
  }
  const repairedRecord: DualBankSlotRecordV4 = {
    activeBank: backupBank,
    bankA: backupRaw,
    bankB: backupRaw,
  };
  return {
    loadResult: { status: 'OK', mode: 'healthy', envelope: check.envelope, recoverableBackupRev: null },
    repairedRecord,
  };
}
