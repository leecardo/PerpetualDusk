/**
 * PerpetualDusk V4.1 / V4.3 · Desktop Tauri FS (saves/v41) & MiniGame KV (pd:v41) CAS Adapters
 * Integrates Domain Shared Vault (`__domain_vault_v43` / `vault43:`) Dual-Bank split.
 */

import { encodeEnvelopeToArchiveCodeV41 } from './archiveCodecV41.js';
import {
  evaluateDualBankLoadV41,
  sealEnvelopeV41,
} from './casProtocolV41.js';
import {
  evaluateVaultAwareBackupRestoreV43,
  evaluateVaultAwareCasCommitOnRecordsV43,
  formatDomainVaultKeyV43,
  hydrateSlotLoadWithDomainVaultV43,
  stripVaultPointerForStandaloneExportV43,
} from './domainVaultV43.js';
import {
  runImportArchiveCodeOnAdapterV41,
  runImportJsonOnAdapterV41,
} from './memoryAndIdbV41Adapter.js';
import {
  formatSlotStorageKeyV41,
  V41_TAURI_SAVE_ROOT,
  type ChronicleEnvelopeDraftV41,
  type DualBankSlotRecordV41,
  type IV41StorageAdapter,
  type StorageBankIdV41,
  type V41CasCommitOptions,
  type V41CasCommitResult,
  type V41LoadSlotResult,
  type V41SlotCoordinate,
} from './typesV41.js';

export interface DesktopFsDriverV41 {
  readText(relPath: string): Promise<string | null>;
  writeTempAndAtomicRename(tmpPath: string, targetPath: string, content: string): Promise<void>;
  tryAcquireLease(lockPath: string): Promise<boolean>;
  releaseLease(lockPath: string): Promise<void>;
}

export function createInMemoryDesktopFsDriverV41(): DesktopFsDriverV41 & {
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
      const written = files.get(tmpPath)!;
      files.delete(tmpPath);
      files.set(targetPath, written);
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

export class TauriFsV41StorageAdapter implements IV41StorageAdapter {
  public readonly adapterKind = 'tauri_fs' as const;
  private readonly fsDriver: DesktopFsDriverV41;

  public constructor(fsDriver?: DesktopFsDriverV41) {
    const g = globalThis as Record<string, unknown>;
    this.fsDriver = fsDriver ?? (g.__PERPETUAL_DUSK_V41_DESKTOP_FS__ as DesktopFsDriverV41) ?? createInMemoryDesktopFsDriverV41();
  }

  private slotDir(coord: V41SlotCoordinate): string {
    return `${V41_TAURI_SAVE_ROOT}/${coord.accountId}/${coord.domain}/${coord.slotId}`;
  }

  private vaultDir(coord: Pick<V41SlotCoordinate, 'accountId' | 'domain'>): string {
    return `${V41_TAURI_SAVE_ROOT}/${coord.accountId}/${coord.domain}/__domain_vault_v43`;
  }

  private async readDirRecord(dir: string): Promise<DualBankSlotRecordV41> {
    const ptrRaw = await this.fsDriver.readText(`${dir}/pointer.json`);
    const bankA = await this.fsDriver.readText(`${dir}/bank_A.json`);
    const bankB = await this.fsDriver.readText(`${dir}/bank_B.json`);
    let activeBank: StorageBankIdV41 | null = null;
    if (ptrRaw) {
      try {
        const p = JSON.parse(ptrRaw) as { activeBank?: string };
        if (p.activeBank === 'A' || p.activeBank === 'B') activeBank = p.activeBank;
      } catch {
        activeBank = 'A';
      }
    }
    return { activeBank, bankA, bankB };
  }

  private async persistDirRecord(dir: string, prev: DualBankSlotRecordV41, next: DualBankSlotRecordV41): Promise<void> {
    if (next.bankA !== null && next.bankA !== prev.bankA) {
      await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_A.tmp`, `${dir}/bank_A.json`, next.bankA);
    }
    if (next.bankB !== null && next.bankB !== prev.bankB) {
      await this.fsDriver.writeTempAndAtomicRename(`${dir}/bank_B.tmp`, `${dir}/bank_B.json`, next.bankB);
    }
    if (next.activeBank !== null && next.activeBank !== prev.activeBank) {
      await this.fsDriver.writeTempAndAtomicRename(`${dir}/pointer.tmp`, `${dir}/pointer.json`, JSON.stringify({ activeBank: next.activeBank }));
    }
  }

  public async loadSlot(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    const slotRec = await this.readDirRecord(this.slotDir(coord));
    const vaultRec = await this.readDirRecord(this.vaultDir(coord));
    return hydrateSlotLoadWithDomainVaultV43(evaluateDualBankLoadV41(slotRec, coord), vaultRec, coord);
  }

  public async commitSlotCas(
    coord: V41SlotCoordinate,
    nextDraft: ChronicleEnvelopeDraftV41,
    options: V41CasCommitOptions,
  ): Promise<V41CasCommitResult> {
    const sDir = this.slotDir(coord);
    const vDir = this.vaultDir(coord);
    const lockPath = `${sDir}/.lease.lock`;
    if (!(await this.fsDriver.tryAcquireLease(lockPath))) {
      return { status: 'LEASE_CONTENTION', errorCode: 'SINGLE_WRITER_LEASE_BUSY' };
    }
    try {
      const prevSlot = await this.readDirRecord(sDir);
      const prevVault = await this.readDirRecord(vDir);
      const { result, nextSlotRecord, nextVaultRecord, vaultChanged } = evaluateVaultAwareCasCommitOnRecordsV43(
        prevSlot,
        prevVault,
        coord,
        nextDraft,
        options,
      );
      if (vaultChanged && nextVaultRecord) await this.persistDirRecord(vDir, prevVault, nextVaultRecord);
      if (nextSlotRecord) await this.persistDirRecord(sDir, prevSlot, nextSlotRecord);
      return result;
    } finally {
      await this.fsDriver.releaseLease(lockPath);
    }
  }

  public async restoreVerifiedBackup(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    const sDir = this.slotDir(coord);
    const vDir = this.vaultDir(coord);
    const prevSlot = await this.readDirRecord(sDir);
    const prevVault = await this.readDirRecord(vDir);
    const { loadResult, repairedSlotRecord, repairedVaultRecord } = evaluateVaultAwareBackupRestoreV43(
      prevSlot,
      prevVault,
      coord,
    );
    if (repairedVaultRecord) await this.persistDirRecord(vDir, prevVault, repairedVaultRecord);
    if (repairedSlotRecord) await this.persistDirRecord(sDir, prevSlot, repairedSlotRecord);
    return loadResult;
  }

  public async freezeExpertPermadeath(coord: V41SlotCoordinate, expectedRev: number): Promise<V41CasCommitResult> {
    if (coord.domain !== 'expert') return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    const { payloadSha256: _h, ...rest } = loaded.envelope;
    return this.commitSlotCas(coord, { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true, runtime: { ...loaded.envelope.runtime, life: 0 } }, { expectedRev });
  }

  public async exportWholeSaveJson(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? JSON.stringify(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importWholeSaveJson(coord: V41SlotCoordinate, rawJson: string): Promise<V41CasCommitResult> {
    return runImportJsonOnAdapterV41(this, coord, rawJson);
  }

  public async exportArchiveCode(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? encodeEnvelopeToArchiveCodeV41(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importArchiveCode(coord: V41SlotCoordinate, rawCode: string): Promise<V41CasCommitResult> {
    return runImportArchiveCodeOnAdapterV41(this, coord, rawCode);
  }
}

export interface MiniGameKvDriverV41 {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export function createInMemoryMiniGameKvDriverV41(): MiniGameKvDriverV41 & { readonly kv: Map<string, string> } {
  const kv = new Map<string, string>();
  return {
    kv,
    async getItem(key: string): Promise<string | null> { return kv.get(key) ?? null; },
    async setItem(key: string, value: string): Promise<void> { kv.set(key, value); },
  };
}

export class MiniGameV41StorageAdapter implements IV41StorageAdapter {
  public readonly adapterKind = 'minigame_kv' as const;
  private readonly kvDriver: MiniGameKvDriverV41;
  private mutex: Promise<void> = Promise.resolve();

  public constructor(kvDriver?: MiniGameKvDriverV41) {
    this.kvDriver = kvDriver ?? createInMemoryMiniGameKvDriverV41();
  }

  private async withMutex<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.mutex;
    let release!: () => void;
    this.mutex = new Promise((r) => { release = r; });
    await prev;
    try { return await fn(); } finally { release(); }
  }

  private async readPrefixRecord(prefix: string): Promise<DualBankSlotRecordV41> {
    const ptr = await this.kvDriver.getItem(`${prefix}:ptr`);
    const bankA = await this.kvDriver.getItem(`${prefix}:bankA`);
    const bankB = await this.kvDriver.getItem(`${prefix}:bankB`);
    return { activeBank: ptr === 'A' || ptr === 'B' ? ptr : null, bankA, bankB };
  }

  private async writePrefixRecord(prefix: string, prev: DualBankSlotRecordV41, next: DualBankSlotRecordV41): Promise<void> {
    if (next.bankA !== null && next.bankA !== prev.bankA) await this.kvDriver.setItem(`${prefix}:bankA`, next.bankA);
    if (next.bankB !== null && next.bankB !== prev.bankB) await this.kvDriver.setItem(`${prefix}:bankB`, next.bankB);
    if (next.activeBank !== null && next.activeBank !== prev.activeBank) await this.kvDriver.setItem(`${prefix}:ptr`, next.activeBank);
  }

  public async loadSlot(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    return this.withMutex(async () => {
      const slotRec = await this.readPrefixRecord(formatSlotStorageKeyV41(coord));
      const vaultRec = await this.readPrefixRecord(formatDomainVaultKeyV43(coord));
      return hydrateSlotLoadWithDomainVaultV43(evaluateDualBankLoadV41(slotRec, coord), vaultRec, coord);
    });
  }

  public async commitSlotCas(
    coord: V41SlotCoordinate,
    nextDraft: ChronicleEnvelopeDraftV41,
    options: V41CasCommitOptions,
  ): Promise<V41CasCommitResult> {
    return this.withMutex(async () => {
      const sPrefix = formatSlotStorageKeyV41(coord);
      const vPrefix = formatDomainVaultKeyV43(coord);
      const prevSlot = await this.readPrefixRecord(sPrefix);
      const prevVault = await this.readPrefixRecord(vPrefix);
      const { result, nextSlotRecord, nextVaultRecord, vaultChanged } = evaluateVaultAwareCasCommitOnRecordsV43(
        prevSlot,
        prevVault,
        coord,
        nextDraft,
        options,
      );
      if (vaultChanged && nextVaultRecord) await this.writePrefixRecord(vPrefix, prevVault, nextVaultRecord);
      if (nextSlotRecord) await this.writePrefixRecord(sPrefix, prevSlot, nextSlotRecord);
      return result;
    });
  }

  public async restoreVerifiedBackup(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
    return this.withMutex(async () => {
      const sPrefix = formatSlotStorageKeyV41(coord);
      const vPrefix = formatDomainVaultKeyV43(coord);
      const prevSlot = await this.readPrefixRecord(sPrefix);
      const prevVault = await this.readPrefixRecord(vPrefix);
      const { loadResult, repairedSlotRecord, repairedVaultRecord } = evaluateVaultAwareBackupRestoreV43(
        prevSlot,
        prevVault,
        coord,
      );
      if (repairedVaultRecord) await this.writePrefixRecord(vPrefix, prevVault, repairedVaultRecord);
      if (repairedSlotRecord) await this.writePrefixRecord(sPrefix, prevSlot, repairedSlotRecord);
      return loadResult;
    });
  }

  public async freezeExpertPermadeath(coord: V41SlotCoordinate, expectedRev: number): Promise<V41CasCommitResult> {
    if (coord.domain !== 'expert') return { status: 'INVALID_ENVELOPE', errorCode: 'PERMADEATH_ONLY_IN_EXPERT_DOMAIN' };
    const loaded = await this.loadSlot(coord);
    if (!loaded.envelope) return { status: 'INVALID_ENVELOPE', errorCode: 'SLOT_EMPTY' };
    const { payloadSha256: _h, ...rest } = loaded.envelope;
    return this.commitSlotCas(coord, { ...rest, rev: loaded.envelope.rev + 1, expertPermadeathFrozen: true, runtime: { ...loaded.envelope.runtime, life: 0 } }, { expectedRev });
  }

  public async exportWholeSaveJson(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? JSON.stringify(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importWholeSaveJson(coord: V41SlotCoordinate, rawJson: string): Promise<V41CasCommitResult> {
    return runImportJsonOnAdapterV41(this, coord, rawJson);
  }

  public async exportArchiveCode(coord: V41SlotCoordinate): Promise<string | null> {
    const loaded = await this.loadSlot(coord);
    return loaded.envelope ? encodeEnvelopeToArchiveCodeV41(sealEnvelopeV41(stripVaultPointerForStandaloneExportV43(loaded.envelope))) : null;
  }

  public async importArchiveCode(coord: V41SlotCoordinate, rawCode: string): Promise<V41CasCommitResult> {
    return runImportArchiveCodeOnAdapterV41(this, coord, rawCode);
  }
}
