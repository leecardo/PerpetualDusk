/**
 * PerpetualDusk V4.1 / V4.3 · Full-Envelope Canonical SHA-256 & Dual-Bank Atomic CAS Engine
 * Covers every persisted economic, socket, relic, cooldown, vault pointer & 4-stream RNG field.
 */

import type { ChronicleSaveEnvelopeV41 } from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import { validateEnvelopeStructureV41 } from './envelopeValidatorV41.js';
import {
  V41_ENVELOPE_MAGIC,
  V41_SCHEMA_VERSION,
  type ChronicleEnvelopeDraftV41,
  type DualBankSlotRecordV41,
  type StorageBankIdV41,
  type V41CasCommitOptions,
  type V41CasCommitResult,
  type V41LoadSlotResult,
  type V41SlotCoordinate,
} from './typesV41.js';

const SEALED_ENVELOPE_WEAK_SET = new WeakSet<object>();
const VERIFIED_BANK_JSON_CACHE = new Map<string, ChronicleSaveEnvelopeV41>();
const MAX_VERIFIED_BANK_CACHE = 24;

function cacheVerifiedBankJson(rawJson: string, env: ChronicleSaveEnvelopeV41): void {
  if (VERIFIED_BANK_JSON_CACHE.has(rawJson)) return;
  if (VERIFIED_BANK_JSON_CACHE.size >= MAX_VERIFIED_BANK_CACHE) {
    const oldest = VERIFIED_BANK_JSON_CACHE.keys().next().value;
    if (oldest !== undefined) VERIFIED_BANK_JSON_CACHE.delete(oldest);
  }
  VERIFIED_BANK_JSON_CACHE.set(rawJson, env);
}

export function extractHashablePayloadV41(draft: ChronicleEnvelopeDraftV41): ChronicleEnvelopeDraftV41 {
  return {
    magic: draft.magic,
    schemaVersion: draft.schemaVersion,
    accountId: draft.accountId,
    domain: draft.domain,
    slotId: draft.slotId,
    rev: draft.rev,
    difficulty: draft.difficulty,
    inExpedition: Boolean(draft.inExpedition),
    heroMeta: draft.heroMeta,
    build: draft.build,
    runtime: draft.runtime,
    wallet: draft.wallet,
    inventory: draft.inventory,
    ...(draft.stash !== undefined ? { stash: draft.stash } : {}),
    ...(draft.vaultSha256 !== undefined ? { vaultSha256: draft.vaultSha256 } : {}),
    equippedBySlot: draft.equippedBySlot,
    mercEquippedBySlot: draft.mercEquippedBySlot,
    relicSatchel: draft.relicSatchel,
    progression: draft.progression,
    grail: draft.grail,
    lootProgress: draft.lootProgress,
    itemSequence: draft.itemSequence,
    equipmentCooldownEndFrames: draft.equipmentCooldownEndFrames,
    expertPermadeathFrozen: Boolean(draft.expertPermadeathFrozen),
    claimWatermark: draft.claimWatermark,
    ...(draft.offlinePlan && { offlinePlan: draft.offlinePlan }),
  };
}

export function computeEnvelopeHashV41(draft: ChronicleEnvelopeDraftV41): string {
  return sha256CanonicalV4(extractHashablePayloadV41(draft));
}

export function sealEnvelopeV41(draft: ChronicleEnvelopeDraftV41): ChronicleSaveEnvelopeV41 {
  if (SEALED_ENVELOPE_WEAK_SET.has(draft as object)) {
    return draft as ChronicleSaveEnvelopeV41;
  }
  const normalized = extractHashablePayloadV41(draft);
  const sealed = Object.freeze({
    ...normalized,
    payloadSha256: computeEnvelopeHashV41(normalized),
  });
  SEALED_ENVELOPE_WEAK_SET.add(sealed);
  return sealed;
}

export function parseAndVerifyBankJsonV41(
  rawJson: string | null,
  coord?: V41SlotCoordinate,
): {
  readonly ok: boolean;
  readonly isUnsupportedSchema?: boolean;
  readonly envelope?: ChronicleSaveEnvelopeV41;
  readonly errorCode?: string;
} {
  if (!rawJson) return { ok: false, errorCode: 'EMPTY_BANK' };
  const cached = VERIFIED_BANK_JSON_CACHE.get(rawJson);
  if (cached) {
    if (coord && (cached.accountId !== coord.accountId || cached.domain !== coord.domain || cached.slotId !== coord.slotId)) {
      const check = validateEnvelopeStructureV41(cached, coord);
      return { ok: false, isUnsupportedSchema: check.isUnsupportedSchema, errorCode: check.errorCode };
    }
    return { ok: true, envelope: structuredClone(cached) };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorCode: 'CORRUPT_JSON' };
  }
  const structCheck = validateEnvelopeStructureV41(parsed, coord);
  if (!structCheck.ok) {
    return {
      ok: false,
      isUnsupportedSchema: structCheck.isUnsupportedSchema,
      errorCode: structCheck.errorCode,
    };
  }
  const env = parsed as ChronicleSaveEnvelopeV41;
  if (typeof env.payloadSha256 !== 'string' || env.payloadSha256.length !== 64) {
    return { ok: false, errorCode: 'MISSING_SHA256' };
  }
  const expectedHash = computeEnvelopeHashV41(env);
  if (env.payloadSha256 !== expectedHash) {
    return { ok: false, errorCode: 'CHECKSUM_TAMPERED' };
  }
  cacheVerifiedBankJson(rawJson, structuredClone(env));
  return { ok: true, envelope: env };
}

export function evaluateDualBankLoadV41(
  record: DualBankSlotRecordV41 | null,
  coord: V41SlotCoordinate,
): V41LoadSlotResult {
  if (record == null || (record.activeBank === null && record.bankA === null && record.bankB === null)) {
    return { status: 'EMPTY', mode: 'healthy', envelope: null, recoverableBackupRev: null };
  }
  if (record.activeBank !== 'A' && record.activeBank !== 'B') {
    return { status: 'READONLY_RECOVERY', mode: 'readonly_recovery', envelope: null, recoverableBackupRev: null, errorCode: 'INVALID_BANK_POINTER' };
  }
  const activeRaw = record.activeBank === 'A' ? record.bankA : record.bankB;
  const backupRaw = record.activeBank === 'A' ? record.bankB : record.bankA;
  const activeCheck = parseAndVerifyBankJsonV41(activeRaw, coord);
  if (activeCheck.ok && activeCheck.envelope) {
    return { status: 'OK', mode: 'healthy', envelope: activeCheck.envelope, recoverableBackupRev: null };
  }
  const backupCheck = parseAndVerifyBankJsonV41(backupRaw, coord);
  return {
    status: 'READONLY_RECOVERY',
    mode: 'readonly_recovery',
    envelope: null,
    recoverableBackupRev: backupCheck.ok && backupCheck.envelope ? backupCheck.envelope.rev : null,
    errorCode: activeCheck.errorCode,
  };
}

export function evaluateDualBankCasCommitV41(
  currentRecord: DualBankSlotRecordV41 | null,
  coord: V41SlotCoordinate,
  nextDraft: ChronicleEnvelopeDraftV41,
  options: V41CasCommitOptions,
): { readonly result: V41CasCommitResult; readonly nextRecord: DualBankSlotRecordV41 | null } {
  const loaded = evaluateDualBankLoadV41(currentRecord, coord);
  if (loaded.mode === 'readonly_recovery') {
    return { result: { status: 'READONLY_RECOVERY_BLOCKED', errorCode: loaded.errorCode }, nextRecord: null };
  }
  const currentRev = loaded.envelope?.rev ?? 0;
  if (loaded.envelope?.domain === 'expert' && loaded.envelope.expertPermadeathFrozen) {
    return { result: { status: 'EXPERT_PERMADEATH_FROZEN', currentRev }, nextRecord: null };
  }
  if (options.expectedRev !== currentRev) {
    return { result: { status: 'STALE_REV', currentRev, errorCode: 'EXPECTED_REV_MISMATCH' }, nextRecord: null };
  }
  if (nextDraft.magic !== V41_ENVELOPE_MAGIC || nextDraft.schemaVersion !== V41_SCHEMA_VERSION) {
    return { result: { status: 'UNSUPPORTED_SAVE_SCHEMA', currentRev, errorCode: 'UNSUPPORTED_SAVE_SCHEMA' }, nextRecord: null };
  }
  if (nextDraft.rev !== currentRev + 1) {
    return { result: { status: 'INVALID_ENVELOPE', currentRev, errorCode: 'NON_SEQUENTIAL_REV' }, nextRecord: null };
  }
  const prevWatermark = loaded.envelope?.claimWatermark ?? 0;
  if (nextDraft.claimWatermark < prevWatermark) {
    return { result: { status: 'INVALID_ENVELOPE', currentRev, errorCode: 'CLAIM_WATERMARK_REGRESSION' }, nextRecord: null };
  }
  if (options.faultQuotaExceeded) {
    return { result: { status: 'QUOTA_EXCEEDED', currentRev, errorCode: 'STORAGE_QUOTA_EXCEEDED' }, nextRecord: null };
  }

  const structCheck = validateEnvelopeStructureV41(nextDraft, coord);
  if (!structCheck.ok) {
    return {
      result: {
        status: structCheck.isUnsupportedSchema ? 'UNSUPPORTED_SAVE_SCHEMA' : 'INVALID_ENVELOPE',
        currentRev,
        errorCode: structCheck.errorCode,
      },
      nextRecord: null,
    };
  }

  const sealed = sealEnvelopeV41(nextDraft);
  const serialized = JSON.stringify(sealed);
  const base: DualBankSlotRecordV41 = currentRecord ?? { activeBank: null, bankA: null, bankB: null };
  const targetBank: StorageBankIdV41 = base.activeBank === 'A' ? 'B' : 'A';
  const writtenPayload = options.faultTruncateWrittenBank ? serialized.slice(0, 24) : serialized;

  if (options.faultAbortBeforePointerFlip) {
    const partialRecord: DualBankSlotRecordV41 = {
      activeBank: base.activeBank,
      bankA: targetBank === 'A' ? writtenPayload : base.bankA,
      bankB: targetBank === 'B' ? writtenPayload : base.bankB,
    };
    return {
      result: { status: 'CRASH_ABORTED', currentRev, errorCode: 'POWER_LOSS_BEFORE_POINTER_FLIP' },
      nextRecord: partialRecord,
    };
  }

  if (options.faultTruncateWrittenBank) {
    const verifyBack = parseAndVerifyBankJsonV41(writtenPayload, coord);
    if (!verifyBack.ok) {
      return { result: { status: 'CRASH_ABORTED', currentRev, errorCode: verifyBack.errorCode }, nextRecord: null };
    }
  } else {
    // 只淘汰即将被覆盖的旧副本；若事务回滚，下次读取仍会重新校验。
    const replaced = targetBank === 'A' ? base.bankA : base.bankB;
    if (replaced) VERIFIED_BANK_JSON_CACHE.delete(replaced);
    cacheVerifiedBankJson(writtenPayload, JSON.parse(writtenPayload) as ChronicleSaveEnvelopeV41);
  }

  const nextRecord: DualBankSlotRecordV41 = {
    activeBank: targetBank,
    bankA: targetBank === 'A' ? writtenPayload : base.bankA,
    bankB: targetBank === 'B' ? writtenPayload : base.bankB,
  };
  return {
    result: { status: 'COMMITTED', committedRev: sealed.rev, currentRev: sealed.rev },
    nextRecord,
  };
}

export function evaluateBackupRestoreV41(
  currentRecord: DualBankSlotRecordV41 | null,
  coord: V41SlotCoordinate,
): { readonly loadResult: V41LoadSlotResult; readonly repairedRecord: DualBankSlotRecordV41 | null } {
  if (!currentRecord || (currentRecord.activeBank !== 'A' && currentRecord.activeBank !== 'B')) {
    return { loadResult: evaluateDualBankLoadV41(currentRecord, coord), repairedRecord: null };
  }
  const backupBank: StorageBankIdV41 = currentRecord.activeBank === 'A' ? 'B' : 'A';
  const backupRaw = backupBank === 'A' ? currentRecord.bankA : currentRecord.bankB;
  const check = parseAndVerifyBankJsonV41(backupRaw, coord);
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
  return {
    loadResult: { status: 'OK', mode: 'healthy', envelope: check.envelope, recoverableBackupRev: null },
    repairedRecord: { activeBank: backupBank, bankA: backupRaw, bankB: backupRaw },
  };
}
