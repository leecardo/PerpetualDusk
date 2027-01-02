/**
 * PerpetualDusk V4.2 (v4.2.0.8) · Cross-Store Atomic Material & Payment Transactions
 * Built directly on v4.2.0.2's `commitCrossStoreV42`, `runExclusiveHostSaveV42`,
 * and `sealEnvelopeV41` for idempotent receipts, lease enforcement, and crash recovery (M11).
 */

import type {
  ChronicleSaveEnvelopeV41,
  EconomyWalletV41,
  RngFourStreamsStateV4,
  SaveDomainV4,
  TransactionReceiptV42,
} from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { isEquipmentStorageFullV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import { commitCrossStoreV42 } from '../../../storage-adapter/v41/crossStoreV42.js';
import type { IV41StorageAdapter, V41SlotCoordinate } from '../../../storage-adapter/v41/typesV41.js';
import type { IStorageAdapter, RollingBufferBundle } from '../../../storage-adapter/types.js';
import { crc32HexV4, tryRestoreRollingBuffersV4 } from './shellArchiveCodecV4.js';
import { rebindBeltSlotFromBundleV491 } from './beltPersistenceV491.js';
import { nextLogicalClockMsV4 } from './shellDagAndSlotsV4.js';
import { runExclusiveHostSaveV42 } from './shellLeaseRuntimeHooksV4.js';
import {
  applyPandemoniumLedgerDeltaV42,
  normalizePandemoniumLedgerV42,
  resolveWaveHostMaterialsV42,
  resolveWorldEventOutcomeV42,
  type MaterialEconomyConfigV42,
  type PandemoniumKeyIdV42,
  type PandemoniumLedgerDeltaV42,
  type PandemoniumLedgerV42,
  type WaveHostMaterialsInputV42,
  type WaveHostMaterialsResultV42,
} from './materialLedgerAndDropsV42.js';
import {
  quoteRealmPaymentV42,
  quoteSingleKeyCraftV42,
  resolveEmberSettlementV42,
  type EmberSettlementInputV42,
  type EmberSettlementResultV42,
  type RealmPaymentKindV42,
  type RealmPaymentQuoteV42,
  type SingleKeyCraftQuoteV42,
  type WalletDebitV42,
} from './paymentQuotesAndEmbersV42.js';
import type { TabLeaseWriteContextV41 } from '../../../storage-adapter/v41/tabLeaseWriteGuardV41.js';
import type { EndgameRealmKindV42 } from './waypointAndRealmCatalogV42.js';

export type EconomyHostHandleV42 = Pick<RollingBufferBundle, 'slots' | 'realms' | 'itemsLedger' | 'activeSlotId'> & {
  activeBufferTag: 'A' | 'B';
  lastCrc32: string;
  offlineAck: unknown;
  unclaimedOfflineSeconds: number;
  getStorageAdapter(): IStorageAdapter;
};

export interface EconomyTxIdentityV42 {
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly slotId: string;
  readonly characterId: string;
  readonly runOrBatchId: string;
  readonly phase: string;
  readonly sequence: number;
}

export interface PreparedEconomyCrossStoreTxV42 {
  readonly transactionId: string;
  readonly phaseTag: string;
  readonly operation: Pick<
    TransactionReceiptV42,
    'transactionId' | 'characterId' | 'runOrBatchId' | 'phase' | 'sequence' | 'hostRevision'
  >;
  readonly expectedHash: string;
  readonly hostBundle: RollingBufferBundle;
  readonly nextEnvelope: ChronicleSaveEnvelopeV41;
  readonly nextLedger: PandemoniumLedgerV42;
  readonly realmKey: string;
}

export interface CommittedEconomyTxResultV42 {
  readonly receipt: TransactionReceiptV42;
  readonly idempotentReplay: boolean;
  readonly nextEnvelope: ChronicleSaveEnvelopeV41;
  readonly nextLedger: PandemoniumLedgerV42;
  readonly prepared?: PreparedEconomyCrossStoreTxV42;
}

export interface EconomyTxBaseContextV42 {
  readonly cr: EconomyHostHandleV42;
  readonly adapter: IV41StorageAdapter;
  readonly coord: V41SlotCoordinate;
  readonly runOrBatchId: string;
  readonly sequence: number;
  readonly valid: () => boolean;
  readonly config?: Partial<MaterialEconomyConfigV42>;
  readonly writeContext?: TabLeaseWriteContextV41;
}

export interface VerifiedStoresSnapshotV42 {
  readonly host: IStorageAdapter;
  readonly oldBundle: RollingBufferBundle;
  readonly envelope: ChronicleSaveEnvelopeV41;
  readonly hostSlot: any;
  readonly realmKey: string;
  readonly ledger: PandemoniumLedgerV42;
  readonly characterId: string;
  readonly difficulty: string;
  readonly tormentTier: number;
  readonly clearedCurrentDifficulty: boolean;
}

export function buildEconomyTransactionIdV42(id: EconomyTxIdentityV42): string {
  return sha256CanonicalV4({
    v: 42,
    accountId: id.accountId,
    domain: id.domain,
    slotId: id.slotId,
    characterId: id.characterId,
    runOrBatchId: id.runOrBatchId,
    phase: id.phase,
    sequence: id.sequence,
  });
}

function resolveHostSlotAndRealmKey(
  slots: readonly any[],
  domain: SaveDomainV4,
  v41SlotId: string,
): { readonly slot: any; readonly realmKey: string } {
  const realm = domain === 'expert' ? 'hardcore' : 'softcore';
  const matches = slots.filter((s) => s && !s.isStandbyPreview && s.realm === realm && s._v41SlotId === v41SlotId);
  if (matches.length !== 1) throw new Error('两库槽位归属不明或冲突');
  const slot = matches[0];
  return { slot, realmKey: `${slot.realm}:${slot.seasonId || 'standard'}` };
}

export async function loadAndVerifyStoresV42(
  ctx: EconomyTxBaseContextV42,
  allowHostSyncMismatch = false,
): Promise<VerifiedStoresSnapshotV42> {
  if (!ctx.valid()) throw new Error('无有效写入租约');
  const host = ctx.cr.getStorageAdapter();
  const restored = await tryRestoreRollingBuffersV4(host);
  if (!restored.restored) {
    const errCode = 'errorCode' in restored ? restored.errorCode : undefined;
    throw new Error(errCode ?? '宿主存档读取失败');
  }
  if (!allowHostSyncMismatch && (
    restored.bundle.checksumCrc32 !== ctx.cr.lastCrc32 ||
    restored.bundle.bufferTag === ctx.cr.activeBufferTag
  )) {
    throw new Error('宿主存档版本不一致，请重新加载');
  }
  const loaded = await ctx.adapter.loadSlot(ctx.coord);
  if (loaded.status === 'READONLY_RECOVERY' || !loaded.envelope) {
    throw new Error('V4.1 角色存档不可用或损坏');
  }
  const env = loaded.envelope;
  const { slot, realmKey } = resolveHostSlotAndRealmKey(restored.bundle.slots, env.domain, env.slotId);
  if (slot._v41CreatedLogicalMs !== env.heroMeta.createdLogicalMs) {
    throw new Error('角色身份标记不匹配');
  }
  const isDead = Boolean(
    slot.isFallenHardcore || env.expertPermadeathFrozen || (env.domain === 'expert' && env.runtime.life <= 0),
  );
  if (isDead) throw new Error('已阵亡角色禁止执行资产事务');

  const realmObj = restored.bundle.realms[realmKey] ?? {};
  const ledger = normalizePandemoniumLedgerV42(realmObj.pandemonium);
  const difficulty = String(slot.difficulty || env.difficulty || 'normal');
  const clearedList: string[] = Array.isArray(slot.clearedDifficulties) ? slot.clearedDifficulties : [];
  return {
    host,
    oldBundle: restored.bundle,
    envelope: env,
    hostSlot: slot,
    realmKey,
    ledger,
    characterId: `${env.slotId}:${env.heroMeta.createdLogicalMs}`,
    difficulty,
    tormentTier: Number(slot.hellTormentTier || 0),
    clearedCurrentDifficulty: clearedList.includes(difficulty),
  };
}

function applyWalletChangesV42(
  wallet: EconomyWalletV41,
  debit?: WalletDebitV42,
  emberCredit = 0,
): EconomyWalletV41 {
  const gold = wallet.gold - Math.max(0, Math.floor(debit?.gold ?? 0));
  const arcaneDust = wallet.arcaneDust - Math.max(0, Math.floor(debit?.arcaneDust ?? 0));
  const worldstoneEmbers =
    wallet.worldstoneEmbers - Math.max(0, Math.floor(debit?.worldstoneEmbers ?? 0)) + Math.max(0, Math.floor(emberCredit));
  if (gold < 0 || arcaneDust < 0 || worldstoneEmbers < 0) {
    throw new Error('钱包余额不足，拒绝负余额写入');
  }
  return { ...wallet, gold, arcaneDust, worldstoneEmbers };
}

export function buildPreparedTxV42(params: {
  readonly cr: EconomyHostHandleV42;
  readonly snap: VerifiedStoresSnapshotV42;
  readonly runOrBatchId: string;
  readonly phase: string;
  readonly phaseTag: string;
  readonly sequence: number;
  readonly nextLedger: PandemoniumLedgerV42;
  readonly nextWallet: EconomyWalletV41;
  readonly nextRng?: RngFourStreamsStateV4;
  readonly mutateRealm?: (realmObj: RollingBufferBundle['realms'][string]) => void;
}): PreparedEconomyCrossStoreTxV42 {
  const { cr, snap, nextLedger, nextWallet } = params;
  const activeSlotId = cr.activeSlotId && snap.oldBundle.slots.some((s: any) => s?.slotId === cr.activeSlotId)
    ? cr.activeSlotId
    : snap.oldBundle.activeSlotId;
  const cloned = JSON.parse(JSON.stringify({
    slots: snap.oldBundle.slots,
    realms: snap.oldBundle.realms,
    itemsLedger: snap.oldBundle.itemsLedger,
    activeSlotId,
  }));
  cloned.realms[snap.realmKey] ??= {};
  cloned.realms[snap.realmKey].pandemonium = {
    keys: { ...nextLedger.keys },
    organs: { ...nextLedger.organs },
    essences: { ...nextLedger.essences },
    absolutionTokens: nextLedger.absolutionTokens,
    despairSigils: nextLedger.despairSigils,
    worldEventPct: nextLedger.worldEventPct,
  };
  if (params.mutateRealm) params.mutateRealm(cloned.realms[snap.realmKey]);

  const targetTag: 'A' | 'B' = snap.oldBundle.bufferTag === 'A' ? 'B' : 'A';
  const hostBundle: RollingBufferBundle = {
    ...snap.oldBundle,
    ...cloned,
    bufferTag: targetTag,
    savedAt: snap.oldBundle.savedAt + 1,
    checksumCrc32: crc32HexV4(JSON.stringify(cloned)),
    offlineAck: cr.offlineAck,
    unclaimedOfflineSeconds: cr.unclaimedOfflineSeconds,
  };

  const { payloadSha256: _oldSha, ...envDraft } = snap.envelope;
  const nextEnvelope = sealEnvelopeV41({
    ...envDraft,
    rev: snap.envelope.rev + 1,
    wallet: nextWallet,
    runtime: params.nextRng ? { ...snap.envelope.runtime, rng: params.nextRng } : snap.envelope.runtime,
  });

  const transactionId = buildEconomyTransactionIdV42({
    accountId: snap.envelope.accountId,
    domain: snap.envelope.domain,
    slotId: snap.envelope.slotId,
    characterId: snap.characterId,
    runOrBatchId: params.runOrBatchId,
    phase: params.phase,
    sequence: params.sequence,
  });

  return {
    transactionId,
    phaseTag: params.phaseTag,
    operation: {
      transactionId,
      characterId: snap.characterId,
      runOrBatchId: params.runOrBatchId,
      phase: params.phaseTag,
      sequence: params.sequence,
      hostRevision: snap.oldBundle.savedAt,
    },
    expectedHash: snap.envelope.payloadSha256,
    hostBundle,
    nextEnvelope,
    nextLedger,
    realmKey: snap.realmKey,
  };
}

function syncHostHandleFromBundleV42(cr: EconomyHostHandleV42, bundle: RollingBufferBundle): void {
  nextLogicalClockMsV4(bundle.savedAt);
  cr.slots = bundle.slots;
  cr.realms = bundle.realms;
  cr.itemsLedger = bundle.itemsLedger;
  cr.activeSlotId = bundle.activeSlotId;
  cr.lastCrc32 = bundle.checksumCrc32;
  cr.activeBufferTag = bundle.bufferTag === 'A' ? 'B' : 'A';
  rebindBeltSlotFromBundleV491(cr, bundle);
}

export async function checkExistingReceiptV42(
  ctx: EconomyTxBaseContextV42,
  snap: VerifiedStoresSnapshotV42,
  transactionId: string,
  expectedPhaseTag: string,
): Promise<CommittedEconomyTxResultV42 | null> {
  if (!ctx.adapter.readReceipt) return null;
  const prior = await ctx.adapter.readReceipt(transactionId);
  if (!prior) return null;
  if (prior.phase !== expectedPhaseTag) {
    throw new Error('事务 ID 载荷冲突');
  }
  if (prior.status !== 'committed') return null;
  syncHostHandleFromBundleV42(ctx.cr, snap.oldBundle);
  return {
    receipt: prior,
    idempotentReplay: true,
    nextEnvelope: snap.envelope,
    nextLedger: snap.ledger,
  };
}

export async function commitPreparedEconomyTxLockedV42(
  ctx: Pick<EconomyTxBaseContextV42, 'cr' | 'adapter' | 'valid' | 'writeContext'>,
  prepared: PreparedEconomyCrossStoreTxV42,
): Promise<CommittedEconomyTxResultV42> {
  if (!ctx.valid()) throw new Error('无有效写入租约');
  const host = ctx.cr.getStorageAdapter();
  const prior = ctx.adapter.readReceipt ? await ctx.adapter.readReceipt(prepared.transactionId) : null;
  const receipt = await commitCrossStoreV42(
    host,
    ctx.adapter,
    prepared.hostBundle,
    prepared.nextEnvelope,
    prepared.expectedHash,
    prepared.operation,
    ctx.valid,
    undefined,
    ctx.writeContext,
  );
  if (!ctx.valid()) throw new Error('提交后租约已转移，请重新加载');
  syncHostHandleFromBundleV42(ctx.cr, prepared.hostBundle);
  return {
    receipt,
    idempotentReplay: prior?.status === 'committed',
    nextEnvelope: prepared.nextEnvelope,
    nextLedger: prepared.nextLedger,
    prepared,
  };
}

export function commitPreparedEconomyTxV42(
  ctx: Pick<EconomyTxBaseContextV42, 'cr' | 'adapter' | 'valid' | 'writeContext'>,
  prepared: PreparedEconomyCrossStoreTxV42,
): Promise<CommittedEconomyTxResultV42> {
  return runExclusiveHostSaveV42(() => commitPreparedEconomyTxLockedV42(ctx, prepared));
}

export async function commitSingleKeyCraftV42(
  ctx: EconomyTxBaseContextV42 & {
    readonly keyId: PandemoniumKeyIdV42 | string;
    readonly expectedQuoteFingerprint?: string;
    readonly requireHell?: boolean;
  },
): Promise<CommittedEconomyTxResultV42 & { readonly quote: SingleKeyCraftQuoteV42 }> {
  return runExclusiveHostSaveV42(async () => {
    const snap = await loadAndVerifyStoresV42(ctx, true);
    const phase = 'key_craft';
    const quote = quoteSingleKeyCraftV42({
      keyId: ctx.keyId, difficulty: snap.difficulty, wallet: snap.envelope.wallet, ledger: snap.ledger,
      hasActiveLease: ctx.valid(), requireHell: ctx.requireHell, config: ctx.config,
    });
    const phaseTag = `${phase}:${String(ctx.keyId)}:${quote.dustCost}`;
    const txId = buildEconomyTransactionIdV42({
      accountId: snap.envelope.accountId, domain: snap.envelope.domain, slotId: snap.envelope.slotId,
      characterId: snap.characterId, runOrBatchId: ctx.runOrBatchId, phase, sequence: ctx.sequence,
    });
    const replayed = await checkExistingReceiptV42(ctx, snap, txId, phaseTag);
    if (replayed) return { ...replayed, quote };

    if (snap.oldBundle.checksumCrc32 !== ctx.cr.lastCrc32 || snap.oldBundle.bufferTag === ctx.cr.activeBufferTag) {
      throw new Error('宿主存档版本不一致，请重新加载');
    }
    if (!quote.eligible || !quote.keyId) throw new Error(quote.errorCode ?? quote.reason);
    if (ctx.expectedQuoteFingerprint && ctx.expectedQuoteFingerprint !== quote.quoteFingerprint) {
      throw new Error('QUOTE_STALE_REFRESH_REQUIRED');
    }

    const nextWallet = applyWalletChangesV42(snap.envelope.wallet, { arcaneDust: quote.dustCost }, 0);
    const ledgerRes = applyPandemoniumLedgerDeltaV42(snap.ledger, { keys: { [quote.keyId]: 1 } });
    if (!ledgerRes.ok) throw new Error(ledgerRes.errorCode ?? 'LEDGER_UPDATE_FAILED');

    const prepared = buildPreparedTxV42({
      cr: ctx.cr, snap, runOrBatchId: ctx.runOrBatchId, phase, phaseTag, sequence: ctx.sequence,
      nextLedger: ledgerRes.next, nextWallet,
    });
    const committed = await commitPreparedEconomyTxLockedV42(ctx, prepared);
    return { ...committed, quote };
  });
}

export async function commitRealmEntryPaymentV42(
  ctx: EconomyTxBaseContextV42 & {
    readonly realmKind: EndgameRealmKindV42;
    readonly requestedPaymentKind?: RealmPaymentKindV42;
    readonly forceSummon?: boolean;
    readonly expectedQuoteFingerprint?: string;
    readonly hasActiveSpecialEncounter?: boolean;
    readonly hasPendingSettlement?: boolean;
    readonly isOffline?: boolean;
    readonly atSafeWaveBoundary?: boolean;
    readonly encounterLockPayload?: Record<string, unknown>;
  },
): Promise<CommittedEconomyTxResultV42 & { readonly quote: RealmPaymentQuoteV42 }> {
  return runExclusiveHostSaveV42(async () => {
    const snap = await loadAndVerifyStoresV42(ctx, true);
    const quote = quoteRealmPaymentV42({
      stashFull: isEquipmentStorageFullV41(snap.envelope),
      realmKind: ctx.realmKind,
      difficulty: snap.difficulty,
      tormentTier: snap.tormentTier,
      clearedCurrentDifficulty: snap.clearedCurrentDifficulty,
      requestedPaymentKind: ctx.requestedPaymentKind,
      forceSummon: ctx.forceSummon,
      wallet: snap.envelope.wallet,
      ledger: snap.ledger,
      hasActiveSpecialEncounter: ctx.hasActiveSpecialEncounter,
      hasPendingSettlement: ctx.hasPendingSettlement,
      isOffline: ctx.isOffline,
      hasActiveLease: ctx.valid(),
      atSafeWaveBoundary: ctx.atSafeWaveBoundary,
      config: ctx.config,
    });
    const phase = 'realm_open';
    const debitTag = sha256CanonicalV4({ v41: quote.v41Debit, host: quote.hostDebit }).slice(0, 12);
    const phaseTag = `${phase}:${ctx.realmKind}:${quote.paymentKind}:${debitTag}`;
    const txId = buildEconomyTransactionIdV42({
      accountId: snap.envelope.accountId, domain: snap.envelope.domain, slotId: snap.envelope.slotId,
      characterId: snap.characterId, runOrBatchId: ctx.runOrBatchId, phase, sequence: ctx.sequence,
    });
    const replayed = await checkExistingReceiptV42(ctx, snap, txId, phaseTag);
    if (replayed) return { ...replayed, quote };

    if (snap.oldBundle.checksumCrc32 !== ctx.cr.lastCrc32 || snap.oldBundle.bufferTag === ctx.cr.activeBufferTag) {
      throw new Error('宿主存档版本不一致，请重新加载');
    }
    if (!quote.eligible) throw new Error(quote.errorCode ?? quote.reason);
    if (ctx.expectedQuoteFingerprint && ctx.expectedQuoteFingerprint !== quote.quoteFingerprint) {
      throw new Error('QUOTE_STALE_REFRESH_REQUIRED');
    }

    const nextWallet = applyWalletChangesV42(snap.envelope.wallet, quote.v41Debit, 0);
    const ledgerRes = applyPandemoniumLedgerDeltaV42(snap.ledger, quote.hostDebit);
    if (!ledgerRes.ok) throw new Error(ledgerRes.errorCode ?? 'LEDGER_UPDATE_FAILED');

    const prepared = buildPreparedTxV42({
      cr: ctx.cr, snap, runOrBatchId: ctx.runOrBatchId, phase, phaseTag, sequence: ctx.sequence,
      nextLedger: ledgerRes.next, nextWallet,
      mutateRealm: ctx.encounterLockPayload
        ? (realmObj) => { realmObj.activeEncounterTxV42 = { ...ctx.encounterLockPayload, transactionId: txId }; }
        : undefined,
    });
    const committed = await commitPreparedEconomyTxLockedV42(ctx, prepared);
    return { ...committed, quote };
  });
}

export async function commitWaveMaterialAndEmberSettlementV42(
  ctx: EconomyTxBaseContextV42 & {
    readonly wave: Omit<WaveHostMaterialsInputV42, 'ledger' | 'streams' | 'config'>;
    readonly ember: EmberSettlementInputV42;
    readonly extraHostLedgerDelta?: PandemoniumLedgerDeltaV42;
  },
): Promise<
  CommittedEconomyTxResultV42 & {
    readonly hostMaterials: WaveHostMaterialsResultV42;
    readonly emberSettlement: EmberSettlementResultV42;
  }
> {
  return runExclusiveHostSaveV42(async () => {
    const snap = await loadAndVerifyStoresV42(ctx, true);
    const phase = 'wave_material_settle';
    const phaseTag = `${phase}:${ctx.wave.sourceKind}:${ctx.wave.waypointId ?? ctx.wave.realmKind ?? 'exp'}`;
    const txId = buildEconomyTransactionIdV42({
      accountId: snap.envelope.accountId, domain: snap.envelope.domain, slotId: snap.envelope.slotId,
      characterId: snap.characterId, runOrBatchId: ctx.runOrBatchId, phase, sequence: ctx.sequence,
    });
    const emberSettlement = resolveEmberSettlementV42(ctx.ember);
    const replayed = await checkExistingReceiptV42(ctx, snap, txId, phaseTag);
    if (replayed) {
      return {
        ...replayed,
        hostMaterials: {
          nextLedger: snap.ledger, keyDrops: {}, essenceDrops: {}, despairSigilsGained: 0,
          worldEventPctGain: 0, worldEventReady: snap.ledger.worldEventPct >= 100,
          sigilEligible: false, sigilChecksPerformed: 0, rngDraws: 0, nextStreams: snap.envelope.runtime.rng,
        },
        emberSettlement,
      };
    }

    if (snap.oldBundle.checksumCrc32 !== ctx.cr.lastCrc32 || snap.oldBundle.bufferTag === ctx.cr.activeBufferTag) {
      throw new Error('宿主存档版本不一致，请重新加载');
    }
    const hostMaterials = resolveWaveHostMaterialsV42({
      ...ctx.wave,
      ledger: snap.ledger,
      streams: snap.envelope.runtime.rng,
      config: ctx.config,
    });
    let finalLedger = hostMaterials.nextLedger;
    if (ctx.extraHostLedgerDelta) {
      const extra = applyPandemoniumLedgerDeltaV42(finalLedger, ctx.extraHostLedgerDelta);
      if (!extra.ok) throw new Error(extra.errorCode ?? 'LEDGER_UPDATE_FAILED');
      finalLedger = extra.next;
    }
    const nextWallet = applyWalletChangesV42(snap.envelope.wallet, undefined, emberSettlement.totalEmberGain);
    const prepared = buildPreparedTxV42({
      cr: ctx.cr, snap, runOrBatchId: ctx.runOrBatchId, phase, phaseTag, sequence: ctx.sequence,
      nextLedger: finalLedger, nextWallet, nextRng: hostMaterials.nextStreams,
    });
    const committed = await commitPreparedEconomyTxLockedV42(ctx, prepared);
    return { ...committed, hostMaterials, emberSettlement };
  });
}

export async function commitWorldEventClearV42(
  ctx: EconomyTxBaseContextV42 & {
    readonly outcome: 'victory' | 'defeat' | 'abandon';
  },
): Promise<CommittedEconomyTxResultV42 & { readonly embersAwarded: number }> {
  return runExclusiveHostSaveV42(async () => {
    const snap = await loadAndVerifyStoresV42(ctx, true);
    const phase = 'world_event_clear';
    const outcomeRes = resolveWorldEventOutcomeV42(snap.ledger, ctx.outcome, { config: ctx.config });
    const phaseTag = `${phase}:${ctx.outcome}:${outcomeRes.embersAwarded}`;
    const txId = buildEconomyTransactionIdV42({
      accountId: snap.envelope.accountId, domain: snap.envelope.domain, slotId: snap.envelope.slotId,
      characterId: snap.characterId, runOrBatchId: ctx.runOrBatchId, phase, sequence: ctx.sequence,
    });
    const replayed = await checkExistingReceiptV42(ctx, snap, txId, phaseTag);
    if (replayed) return { ...replayed, embersAwarded: outcomeRes.embersAwarded };

    if (snap.oldBundle.checksumCrc32 !== ctx.cr.lastCrc32 || snap.oldBundle.bufferTag === ctx.cr.activeBufferTag) {
      throw new Error('宿主存档版本不一致，请重新加载');
    }
    const nextWallet = applyWalletChangesV42(snap.envelope.wallet, undefined, outcomeRes.embersAwarded);
    const prepared = buildPreparedTxV42({
      cr: ctx.cr, snap, runOrBatchId: ctx.runOrBatchId, phase, phaseTag, sequence: ctx.sequence,
      nextLedger: outcomeRes.nextLedger, nextWallet,
    });
    const committed = await commitPreparedEconomyTxLockedV42(ctx, prepared);
    return { ...committed, embersAwarded: outcomeRes.embersAwarded };
  });
}
