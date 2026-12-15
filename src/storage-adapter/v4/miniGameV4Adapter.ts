/**
 * PerpetualDusk V4 · MiniGame KV Dual-Slot Pointer CAS Adapter
 * Isolated key prefix: "pd:v4:<accountId>:<normal|expert>:<slotId>:bankA|bankB|ptr"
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
  StorageBankIdV4,
  V4CasCommitOptions,
  V4CasCommitResult,
  V4LoadSlotResult,
  V4SlotCoordinate,
} from './types.js';
import { formatRollingRosterKeyV4, formatSlotStorageKeyV4 } from './types.js';

export interface MiniGameKvDriverV4 {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export function createInMemoryMiniGameKvDriverV4(): MiniGameKvDriverV4 & {
  readonly kv: Map<string, string>;
} {
  const kv = new Map<string, string>();
  return {
    kv,
    async getItem(key: string): Promise<string | null> {
      return kv.get(key) ?? null;
    },
    async setItem(key: string, value: string): Promise<void> {
      kv.set(key, value);
    },
  };
}

export class MiniGameV4StorageAdapter implements IV4StorageAdapter {
  public readonly adapterKind = 'minigame_kv' as const;
  private readonly kvDriver: MiniGameKvDriverV4;
  private mutex: Promise<void> = Promise.resolve();

  public constructor(kvDriver?: MiniGameKvDriverV4) {
    this.kvDriver = kvDriver ?? createInMemoryMiniGameKvDriverV4();
  }

  private async withMutex<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.mutex;
    let release!: () => void;
    this.mutex = new Promise((r) => { release = r; });
    await prev;
    try { return await fn(); } finally { release(); }
  }

  private async readRecord(coord: V4SlotCoordinate): Promise<DualBankSlotRecordV4> {
    const prefix = formatSlotStorageKeyV4(coord);
    const ptr = await this.kvDriver.getItem(`${prefix}:ptr`);
    const bankA = await this.kvDriver.getItem(`${prefix}:bankA`);
    const bankB = await this.kvDriver.getItem(`${prefix}:bankB`);
    const activeBank: StorageBankIdV4 | null = ptr === 'A' || ptr === 'B' ? ptr : null;
    return { activeBank, bankA, bankB };
  }

  private async writeRecord(coord: V4SlotCoordinate, prev: DualBankSlotRecordV4, next: DualBankSlotRecordV4): Promise<void> {
    const prefix = formatSlotStorageKeyV4(coord);
    if (next.bankA !== null && next.bankA !== prev.bankA) {
      await this.kvDriver.setItem(`${prefix}:bankA`, next.bankA);
    }
    if (next.bankB !== null && next.bankB !== prev.bankB) {
      await this.kvDriver.setItem(`${prefix}:bankB`, next.bankB);
    }
    if (next.activeBank !== null && next.activeBank !== prev.activeBank) {
      await this.kvDriver.setItem(`${prefix}:ptr`, next.activeBank);
    }
  }

  public async loadSlot(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    return this.withMutex(async () => {
      const rec = await this.readRecord(coord);
      return evaluateDualBankLoadV4(rec, coord);
    });
  }

  public async commitSlotCas(
    coord: V4SlotCoordinate,
    nextDraft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
    options: V4CasCommitOptions,
  ): Promise<V4CasCommitResult> {
    return this.withMutex(async () => {
      const prev = await this.readRecord(coord);
      const { result, nextRecord } = evaluateDualBankCasCommitV4(prev, coord, nextDraft, options);
      if (nextRecord) await this.writeRecord(coord, prev, nextRecord);
      return result;
    });
  }

  public async restoreVerifiedBackup(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    return this.withMutex(async () => {
      const prev = await this.readRecord(coord);
      const { loadResult, repairedRecord } = evaluateBackupRestoreV4(prev, coord);
      if (repairedRecord) await this.writeRecord(coord, prev, repairedRecord);
      return loadResult;
    });
  }

  public async freezeExpertPermadeath(coord: V4SlotCoordinate, expectedRev: number): Promise<V4CasCommitResult> {
    if (coord.domain !== 'expert') {
      return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    }
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    const { payloadSha256: _h, ...rest } = loaded.envelope;
    return this.commitSlotCas(coord, { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true }, { expectedRev });
  }

  public async exportWholeSaveJson(coord: V4SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? JSON.stringify(sealEnvelopeV4(loaded.envelope)) : null;
  }

  public async importWholeSaveJson(coord: V4SlotCoordinate, rawJson: string): Promise<V4CasCommitResult> {
    const verified = parseAndVerifyBankJsonV4(rawJson, coord);
    if (!verified.ok || !verified.envelope) return { status: 'INVALID_ENVELOPE', errorCode: verified.errorCode };
    const loaded = await this.loadSlot(coord);
    const currentRev = loaded.envelope?.rev ?? 0;
    if (verified.envelope.rev < currentRev + 1) {
      return { status: 'STALE_REV', currentRev, errorCode: 'IMPORT_REV_NOT_NEWER' };
    }
    const { payloadSha256: _h, ...draft } = verified.envelope;
    return this.commitSlotCas(coord, draft, { expectedRev: currentRev });
  }

  public async readRollingBankV4(accountId: string, tag: StorageBankIdV4): Promise<string | null> {
    const prefix = formatRollingRosterKeyV4(accountId);
    const raw = await this.kvDriver.getItem(`${prefix}:bank${tag}`);
    return raw && raw.length > 0 ? raw : null;
  }

  public async writeRollingBankV4(accountId: string, tag: StorageBankIdV4, rawJson: string): Promise<boolean> {
    const prefix = formatRollingRosterKeyV4(accountId);
    await this.kvDriver.setItem(`${prefix}:bank${tag}`, rawJson);
    await this.kvDriver.setItem(`${prefix}:ptr`, tag);
    return true;
  }

  public async wipeRollingBanksV4(accountId: string): Promise<boolean> {
    const prefix = formatRollingRosterKeyV4(accountId);
    await this.kvDriver.setItem(`${prefix}:bankA`, '');
    await this.kvDriver.setItem(`${prefix}:bankB`, '');
    await this.kvDriver.setItem(`${prefix}:ptr`, '');
    return true;
  }
}
