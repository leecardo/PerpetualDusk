/**
 * PerpetualDusk V4 · Desktop Tauri FS Dual-Bank Atomic Rename & Lease-Lock CAS Adapter
 * Isolated directory root: "saves/v4/<accountId>/<domain>/<slotId>/"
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
import { V4_TAURI_SAVE_ROOT } from './types.js';

export interface DesktopFsDriverV4 {
  readText(relPath: string): Promise<string | null>;
  writeTempAndAtomicRename(tmpPath: string, targetPath: string, content: string): Promise<void>;
  tryAcquireLease(lockPath: string): Promise<boolean>;
  releaseLease(lockPath: string): Promise<void>;
}

export function createInMemoryDesktopFsDriverV4(): DesktopFsDriverV4 & {
  readonly files: Map<string, string>;
  readonly locks: Set<string>;
} {
  const files = new Map<string, string>();
  const locks = new Set<string>();
  return {
    files,
    locks,
    async readText(relPath: string): Promise<string | null> {
      return files.get(relPath) ?? null;
    },
    async writeTempAndAtomicRename(tmpPath: string, targetPath: string, content: string): Promise<void> {
      files.set(tmpPath, content);
      const readBack = files.get(tmpPath)!;
      files.delete(tmpPath);
      files.set(targetPath, readBack);
    },
    async tryAcquireLease(lockPath: string): Promise<boolean> {
      if (locks.has(lockPath)) return false;
      locks.add(lockPath);
      return true;
    },
    async releaseLease(lockPath: string): Promise<void> {
      locks.delete(lockPath);
    },
  };
}

export class TauriFsV4StorageAdapter implements IV4StorageAdapter {
  public readonly adapterKind = 'tauri_fs' as const;
  private readonly fsDriver: DesktopFsDriverV4;

  public constructor(fsDriver?: DesktopFsDriverV4) {
    const g = globalThis as Record<string, unknown>;
    this.fsDriver = fsDriver ?? (g.__PERPETUAL_DUSK_V4_DESKTOP_FS__ as DesktopFsDriverV4) ?? createInMemoryDesktopFsDriverV4();
  }

  private slotDir(coord: V4SlotCoordinate): string {
    return `${V4_TAURI_SAVE_ROOT}/${coord.accountId}/${coord.domain}/${coord.slotId}`;
  }

  private rollingDir(accountId: string): string {
    return `${V4_TAURI_SAVE_ROOT}/${accountId}/chronicle_rolling`;
  }

  private async readRecord(coord: V4SlotCoordinate): Promise<DualBankSlotRecordV4> {
    const dir = this.slotDir(coord);
    const ptrRaw = await this.fsDriver.readText(`${dir}/pointer.json`);
    const bankA = await this.fsDriver.readText(`${dir}/bank_A.json`);
    const bankB = await this.fsDriver.readText(`${dir}/bank_B.json`);
    let activeBank: StorageBankIdV4 | null = null;
    if (ptrRaw) {
      try {
        const p = JSON.parse(ptrRaw) as { activeBank?: string };
        if (p.activeBank === 'A' || p.activeBank === 'B') activeBank = p.activeBank;
      } catch {
        activeBank = null;
      }
    }
    return { activeBank, bankA, bankB };
  }

  private async persistRecord(coord: V4SlotCoordinate, prev: DualBankSlotRecordV4, next: DualBankSlotRecordV4): Promise<void> {
    const dir = this.slotDir(coord);
    if (next.bankA !== null && next.bankA !== prev.bankA) {
      await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_A.tmp`, `${dir}/bank_A.json`, next.bankA);
    }
    if (next.bankB !== null && next.bankB !== prev.bankB) {
      await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_B.tmp`, `${dir}/bank_B.json`, next.bankB);
    }
    if (next.activeBank !== null && next.activeBank !== prev.activeBank) {
      await this.fsDriver.writeTempAndAtomicRename(
        `${dir}/pointer.tmp`,
        `${dir}/pointer.json`,
        JSON.stringify({ activeBank: next.activeBank }),
      );
    }
  }

  public async loadSlot(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    const rec = await this.readRecord(coord);
    return evaluateDualBankLoadV4(rec, coord);
  }

  public async commitSlotCas(
    coord: V4SlotCoordinate,
    nextDraft: Omit<ChronicleSaveEnvelopeV4, 'payloadSha256'>,
    options: V4CasCommitOptions,
  ): Promise<V4CasCommitResult> {
    const lockPath = `${this.slotDir(coord)}/.lease.lock`;
    const acquired = await this.fsDriver.tryAcquireLease(lockPath);
    if (!acquired) {
      return { status: 'LEASE_CONTENTION', errorCode: 'SINGLE_WRITER_LEASE_BUSY' };
    }
    try {
      const prev = await this.readRecord(coord);
      const { result, nextRecord } = evaluateDualBankCasCommitV4(prev, coord, nextDraft, options);
      if (nextRecord) {
        await this.persistRecord(coord, prev, nextRecord);
      }
      return result;
    } finally {
      await this.fsDriver.releaseLease(lockPath);
    }
  }

  public async restoreVerifiedBackup(coord: V4SlotCoordinate): Promise<V4LoadSlotResult> {
    const lockPath = `${this.slotDir(coord)}/.lease.lock`;
    const acquired = await this.fsDriver.tryAcquireLease(lockPath);
    if (!acquired) {
      return {
        status: 'READONLY_RECOVERY',
        mode: 'readonly_recovery',
        envelope: null,
        recoverableBackupRev: null,
        errorCode: 'SINGLE_WRITER_LEASE_BUSY',
      };
    }
    try {
      const prev = await this.readRecord(coord);
      const { loadResult, repairedRecord } = evaluateBackupRestoreV4(prev, coord);
      if (repairedRecord) {
        await this.persistRecord(coord, prev, repairedRecord);
      }
      return loadResult;
    } finally {
      await this.fsDriver.releaseLease(lockPath);
    }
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
    const dir = this.rollingDir(accountId);
    const raw = await this.fsDriver.readText(`${dir}/bank_${tag}.json`);
    return raw && raw.length > 0 ? raw : null;
  }

  public async writeRollingBankV4(accountId: string, tag: StorageBankIdV4, rawJson: string): Promise<boolean> {
    const dir = this.rollingDir(accountId);
    await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_${tag}.tmp`, `${dir}/bank_${tag}.json`, rawJson);
    await this.fsDriver.writeTempAndAtomicRename(`${dir}/pointer.tmp`, `${dir}/pointer.json`, JSON.stringify({ activeBank: tag }));
    return true;
  }

  public async wipeRollingBanksV4(accountId: string): Promise<boolean> {
    const dir = this.rollingDir(accountId);
    await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_A.tmp`, `${dir}/bank_A.json`, '');
    await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_B.tmp`, `${dir}/bank_B.json`, '');
    await this.fsDriver.writeTempAndAtomicRename(`${dir}/pointer.tmp`, `${dir}/pointer.json`, '');
    return true;
  }
}
