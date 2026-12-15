/**
 * PerpetualDusk V4 · In-Memory Dual-Bank CAS Storage Adapter
 */

import type { ChronicleSaveEnvelopeV4 } from '../../core-sim/v4/contracts/index.js';
import {
  evaluateBackupRestoreV4,
  evaluateDualBankCasCommitV4,
  evaluateDualBankLoadV4,
  parseAndVerifyBankJsonV4,
  sealEnvelopeV4,
} from './casProtocol.js';
import type {
  DualBankSlotRecordV4,
  IV4StorageAdapter,
  V4CasCommitOptions,
  V4CasCommitResult,
  V4LoadSlotResult,
  V4SlotCoordinate,
} from './types.js';
import { formatSlotStorageKeyV4 } from './types.js';

export class MemoryV4StorageAdapter implements IV4StorageAdapter {
  public readonly adapterKind = 'memory' as const;
  private readonly store = new Map<string, DualBankSlotRecordV4>();

  public inspectRawRecord(coord: V4SlotCoordinate): DualBankSlotRecordV4 | undefined {
    return this.store.get(formatSlotStorageKeyV4(coord));
  }

  public tamperRawBankForTest(coord: V4SlotCoordinate, bank: 'A' | 'B', rawPayload: string): void {
    const key = formatSlotStorageKeyV4(coord);
    const cur = this.store.get(key) ?? { activeBank: bank, bankA: null, bankB: null };
    this.store.set(key, {
      ...cur,
      bankA: bank === 'A' ? rawPayload : cur.bankA,
      bankB: bank === 'B' ? rawPayload : cur.bankB,
    });
  }

  public async loadSlot(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    const rec = this.store.get(formatSlotStorageKeyV4(coord)) ?? null;
    return evaluateDualBankLoadV4(rec, coord);
  }

  public async commitSlotCas(
    coord: V4SlotCoordinate,
    nextDraft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
    options: V4CasCommitOptions,
  ): Promise<V4CasCommitResult> {
    const key = formatSlotStorageKeyV4(coord);
    const rec = this.store.get(key) ?? null;
    const { result, nextRecord } = evaluateDualBankCasCommitV4(rec, coord, nextDraft, options);
    if (nextRecord) {
      this.store.set(key, nextRecord);
    }
    return result;
  }

  public async restoreVerifiedBackup(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    const key = formatSlotStorageKeyV4(coord);
    const rec = this.store.get(key) ?? null;
    const { loadResult, repairedRecord } = evaluateBackupRestoreV4(rec, coord);
    if (repairedRecord) {
      this.store.set(key, repairedRecord);
    }
    return loadResult;
  }

  public async freezeExpertPermadeath(coord: V4SlotCoordinate, expectedRev: number): Promise<V4CasCommitResult> {
    if (coord.domain !== 'expert') {
      return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    }
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) {
      return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    }
    const { payloadSha256: _oldHash, ...rest } = loaded.envelope;
    return this.commitSlotCas(
      coord,
      { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true },
      { expectedRev },
    );
  }

  public async exportWholeSaveJson(coord: V4SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return null;
    return JSON.stringify(sealEnvelopeV4(loaded.envelope));
  }

  public async importWholeSaveJson(coord: V4SlotCoordinate, rawJson: string): Promise<V4CasCommitResult> {
    const verified = parseAndVerifyBankJsonV4(rawJson, coord);
    if (!verified.ok || !verified.envelope) {
      return { status: 'INVALID_ENVELOPE', errorCode: verified.errorCode };
    }
    const loaded = await this.loadSlot(coord);
    const currentRev = loaded.envelope?.rev ?? 0;
    if (verified.envelope.rev < currentRev + 1) {
      return { status: 'STALE_REV', currentRev, errorCode: 'IMPORT_REV_NOT_NEWER' };
    }
    const { payloadSha256: _h, ...draft } = verified.envelope;
    return this.commitSlotCas(coord, draft, { expectedRev: currentRev });
  }
}
