/**
 * PerpetualDusk V4.3 (v4.3.0.19) · Isolated Domain Shared Vault (`vault43:${accountId}:${domain}:shared`)
 * Splits the 500-item shared stash out of per-character `pd:v41:` banks into a single domain-scoped
 * Dual-Bank CAS vault with SHA-256 verification and reference-preserving deserialization cache.
 */

import type {
  ChronicleSaveEnvelopeV41,
  EquipmentInstanceV41,
  SaveDomainV4,
} from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import { evaluateBackupRestoreV41, evaluateDualBankCasCommitV41, evaluateDualBankLoadV41 } from './casProtocolV41.js';
import { validateStashItemsListV43 } from './envelopeValidatorV41.js';
import {
  type ChronicleEnvelopeDraftV41,
  type DualBankSlotRecordV41,
  type StorageBankIdV41,
  type V41CasCommitOptions,
  type V41CasCommitResult,
  type V41LoadSlotResult,
  type V41SlotCoordinate,
} from './typesV41.js';

export const V43_DOMAIN_VAULT_MAGIC = 'PD_DOMAIN_VAULT_V43' as const;
export const V43_DOMAIN_VAULT_SCHEMA = '4.3.0' as const;

export interface DomainVaultEnvelopeV43 {
  readonly magic: typeof V43_DOMAIN_VAULT_MAGIC;
  readonly schemaVersion: typeof V43_DOMAIN_VAULT_SCHEMA;
  readonly accountId: string;
  readonly domain: SaveDomainV4;
  readonly vaultRev: number;
  readonly itemsSha256: string;
  readonly stash: readonly EquipmentInstanceV41[];
  readonly payloadSha256: string;
}

export type DomainVaultDraftV43 = Omit<DomainVaultEnvelopeV43, 'payloadSha256'>;

export const EMPTY_STASH_V43: readonly EquipmentInstanceV41[] = Object.freeze([]);
let _emptyStashSha256: string | undefined;
function getEmptyStashSha256(): string {
  _emptyStashSha256 ??= sha256CanonicalV4(EMPTY_STASH_V43);
  return _emptyStashSha256;
}
const STASH_DIGEST_WEAK_CACHE = new WeakMap<readonly EquipmentInstanceV41[], string>();
const VERIFIED_VAULT_JSON_CACHE = new Map<string, DomainVaultEnvelopeV43>();
const MAX_VERIFIED_VAULT_CACHE = 8;

const HYDRATED_STASH_WEAK_MAP = new WeakMap<object, readonly EquipmentInstanceV41[]>();

export function formatDomainVaultKeyV43(coord: Pick<V41SlotCoordinate, 'accountId' | 'domain'>): string {
  return `vault43:${coord.accountId}:${coord.domain}:shared`;
}

export function computeCachedStashSha256V43(stash: readonly EquipmentInstanceV41[] | undefined): string {
  if (!stash || stash.length === 0) return getEmptyStashSha256();
  const cached = STASH_DIGEST_WEAK_CACHE.get(stash);
  if (cached) return cached;
  const digest = sha256CanonicalV4(stash);
  STASH_DIGEST_WEAK_CACHE.set(stash, digest);
  return digest;
}

function cacheVerifiedVaultJson(rawJson: string, env: DomainVaultEnvelopeV43): void {
  if (VERIFIED_VAULT_JSON_CACHE.has(rawJson)) return;
  if (VERIFIED_VAULT_JSON_CACHE.size >= MAX_VERIFIED_VAULT_CACHE) {
    const oldest = VERIFIED_VAULT_JSON_CACHE.keys().next().value;
    if (oldest !== undefined) VERIFIED_VAULT_JSON_CACHE.delete(oldest);
  }
  STASH_DIGEST_WEAK_CACHE.set(env.stash, env.itemsSha256);
  VERIFIED_VAULT_JSON_CACHE.set(rawJson, env);
}

export function computeDomainVaultHashV43(draft: DomainVaultDraftV43): string {
  return sha256CanonicalV4({
    magic: draft.magic,
    schemaVersion: draft.schemaVersion,
    accountId: draft.accountId,
    domain: draft.domain,
    vaultRev: draft.vaultRev,
    itemsSha256: draft.itemsSha256,
    stash: draft.stash,
  });
}

export function sealDomainVaultV43(draft: DomainVaultDraftV43): DomainVaultEnvelopeV43 {
  const frozenStash = Object.isFrozen(draft.stash) ? draft.stash : Object.freeze([...draft.stash]);
  STASH_DIGEST_WEAK_CACHE.set(frozenStash, draft.itemsSha256);
  const normalized: DomainVaultDraftV43 = {
    magic: draft.magic,
    schemaVersion: draft.schemaVersion,
    accountId: draft.accountId,
    domain: draft.domain,
    vaultRev: draft.vaultRev,
    itemsSha256: draft.itemsSha256,
    stash: frozenStash,
  };
  return Object.freeze({
    ...normalized,
    payloadSha256: computeDomainVaultHashV43(normalized),
  });
}

export function parseAndVerifyDomainVaultJsonV43(
  rawJson: string | null,
  coord?: Pick<V41SlotCoordinate, 'accountId' | 'domain'>,
): { readonly ok: boolean; readonly vault?: DomainVaultEnvelopeV43; readonly errorCode?: string } {
  if (!rawJson) return { ok: false, errorCode: 'EMPTY_VAULT_BANK' };
  const cached = VERIFIED_VAULT_JSON_CACHE.get(rawJson);
  if (cached) {
    if (coord && (cached.accountId !== coord.accountId || cached.domain !== coord.domain)) {
      return { ok: false, errorCode: 'VAULT_COORD_MISMATCH' };
    }
    return { ok: true, vault: cached };
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { ok: false, errorCode: 'CORRUPT_VAULT_JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errorCode: 'INVALID_VAULT_OBJECT' };
  }
  if (parsed.magic !== V43_DOMAIN_VAULT_MAGIC || parsed.schemaVersion !== V43_DOMAIN_VAULT_SCHEMA) {
    return { ok: false, errorCode: 'UNSUPPORTED_VAULT_SCHEMA' };
  }
  if (coord && (parsed.accountId !== coord.accountId || parsed.domain !== coord.domain)) {
    return { ok: false, errorCode: 'VAULT_COORD_MISMATCH' };
  }
  if (
    typeof parsed.accountId !== 'string' ||
    !parsed.accountId ||
    (parsed.domain !== 'normal' && parsed.domain !== 'expert') ||
    typeof parsed.vaultRev !== 'number' ||
    !Number.isSafeInteger(parsed.vaultRev) ||
    parsed.vaultRev < 1 ||
    typeof parsed.itemsSha256 !== 'string' ||
    parsed.itemsSha256.length !== 64 ||
    typeof parsed.payloadSha256 !== 'string' ||
    parsed.payloadSha256.length !== 64 ||
    !Array.isArray(parsed.stash)
  ) {
    return { ok: false, errorCode: 'INVALID_VAULT_FIELDS' };
  }
  const itemsErr = validateStashItemsListV43(parsed.stash as EquipmentInstanceV41[]);
  if (itemsErr) return { ok: false, errorCode: itemsErr };
  const itemsSha = computeCachedStashSha256V43(parsed.stash as EquipmentInstanceV41[]);
  if (itemsSha !== parsed.itemsSha256) return { ok: false, errorCode: 'VAULT_ITEMS_HASH_TAMPERED' };
  const expected = computeDomainVaultHashV43(parsed as unknown as DomainVaultDraftV43);
  if (expected !== parsed.payloadSha256) return { ok: false, errorCode: 'VAULT_CHECKSUM_TAMPERED' };
  const frozenStash = Object.freeze([...(parsed.stash as EquipmentInstanceV41[])]);
  const verified = Object.freeze({
    ...(parsed as unknown as DomainVaultEnvelopeV43),
    stash: frozenStash,
  });
  cacheVerifiedVaultJson(rawJson, verified);
  return { ok: true, vault: verified };
}

export function evaluateDomainVaultLoadV43(
  record: DualBankSlotRecordV41 | null | undefined,
  coord: Pick<V41SlotCoordinate, 'accountId' | 'domain'>,
): {
  readonly status: 'EMPTY' | 'OK' | 'READONLY_RECOVERY';
  readonly vault: DomainVaultEnvelopeV43 | null;
  readonly errorCode?: string;
} {
  if (record == null || (record.activeBank === null && record.bankA === null && record.bankB === null)) {
    return { status: 'EMPTY', vault: null };
  }
  if (record.activeBank !== 'A' && record.activeBank !== 'B') {
    return { status: 'READONLY_RECOVERY', vault: null, errorCode: 'INVALID_VAULT_POINTER' };
  }
  const activeRaw = record.activeBank === 'A' ? record.bankA : record.bankB;
  const activeCheck = parseAndVerifyDomainVaultJsonV43(activeRaw, coord);
  if (activeCheck.ok && activeCheck.vault) {
    return { status: 'OK', vault: activeCheck.vault };
  }
  return { status: 'READONLY_RECOVERY', vault: null, errorCode: activeCheck.errorCode };
}

export function hasNonEnumerableStashHintV43(env: object): boolean {
  return HYDRATED_STASH_WEAK_MAP.has(env);
}

export function isPreSlimmedVaultPointerDraftV43(
  draft: ChronicleEnvelopeDraftV41 | ChronicleSaveEnvelopeV41,
): boolean {
  return (
    !HYDRATED_STASH_WEAK_MAP.has(draft) &&
    draft.stash === undefined &&
    typeof draft.vaultSha256 === 'string' &&
    draft.vaultSha256.length === 64
  );
}

export function extractTargetStashFromDraftV43(
  draft: ChronicleEnvelopeDraftV41 | ChronicleSaveEnvelopeV41,
): readonly EquipmentInstanceV41[] {
  const hidden = HYDRATED_STASH_WEAK_MAP.get(draft);
  if (hidden) return hidden;
  return draft.stash ?? EMPTY_STASH_V43;
}

export function stripInlineStashToSlimDraftV43(
  draft: ChronicleEnvelopeDraftV41,
  stashOverride?: readonly EquipmentInstanceV41[],
): {
  readonly slimDraft: ChronicleEnvelopeDraftV41;
  readonly targetStash: readonly EquipmentInstanceV41[];
  readonly itemsSha256: string;
} {
  const targetStash = stashOverride ?? extractTargetStashFromDraftV43(draft);
  const itemsSha256 = computeCachedStashSha256V43(targetStash);
  const { stash: _omitted, vaultSha256: _prevVault, ...rest } = draft;
  const slimDraft: ChronicleEnvelopeDraftV41 = {
    ...rest,
    ...(targetStash.length > 0 ? { vaultSha256: itemsSha256 } : {}),
  };
  HYDRATED_STASH_WEAK_MAP.set(slimDraft, targetStash);
  return { slimDraft, targetStash, itemsSha256 };
}

export function attachNonEnumerableStashHintV43<T extends object>(
  env: T,
  stash: readonly EquipmentInstanceV41[],
): T {
  HYDRATED_STASH_WEAK_MAP.set(env, stash);
  return env;
}

export function planDomainVaultDualBankUpdateV43(
  currentVaultRecord: DualBankSlotRecordV41 | null | undefined,
  coord: Pick<V41SlotCoordinate, 'accountId' | 'domain'>,
  targetStash: readonly EquipmentInstanceV41[],
  itemsSha256: string,
  forceRepairCorruptedVault = false,
): {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly vaultChanged: boolean;
  readonly nextVaultRecord: DualBankSlotRecordV41 | null;
  readonly nextVaultEnv: DomainVaultEnvelopeV43 | null;
} {
  const cur = evaluateDomainVaultLoadV43(currentVaultRecord, coord);
  if (cur.status === 'READONLY_RECOVERY' && !forceRepairCorruptedVault) {
    return { ok: false, errorCode: cur.errorCode ?? 'VAULT_READONLY_RECOVERY', vaultChanged: false, nextVaultRecord: null, nextVaultEnv: null };
  }
  if (!cur.vault && targetStash.length === 0) {
    return { ok: true, vaultChanged: false, nextVaultRecord: null, nextVaultEnv: null };
  }
  if (cur.vault && cur.vault.itemsSha256 === itemsSha256) {
    return { ok: true, vaultChanged: false, nextVaultRecord: currentVaultRecord ?? null, nextVaultEnv: cur.vault };
  }
  const nextRev = (cur.vault?.vaultRev ?? 0) + 1;
  const sealed = sealDomainVaultV43({
    magic: V43_DOMAIN_VAULT_MAGIC,
    schemaVersion: V43_DOMAIN_VAULT_SCHEMA,
    accountId: coord.accountId,
    domain: coord.domain,
    vaultRev: nextRev,
    itemsSha256,
    stash: targetStash,
  });
  const serialized = JSON.stringify(sealed);
  const parsedVault = JSON.parse(serialized) as DomainVaultEnvelopeV43;
  cacheVerifiedVaultJson(serialized, Object.freeze({ ...parsedVault, stash: Object.freeze(parsedVault.stash) }));
  if (cur.status === 'READONLY_RECOVERY' && forceRepairCorruptedVault) {
    const repaired: DualBankSlotRecordV41 = { activeBank: 'A', bankA: serialized, bankB: serialized };
    return { ok: true, vaultChanged: true, nextVaultRecord: repaired, nextVaultEnv: sealed };
  }
  const base: DualBankSlotRecordV41 = currentVaultRecord ?? { activeBank: null, bankA: null, bankB: null };
  const targetBank: StorageBankIdV41 = base.activeBank === 'A' ? 'B' : 'A';
  const nextVaultRecord: DualBankSlotRecordV41 = {
    activeBank: targetBank,
    bankA: targetBank === 'A' ? serialized : base.bankA,
    bankB: targetBank === 'B' ? serialized : base.bankB,
  };
  return { ok: true, vaultChanged: true, nextVaultRecord, nextVaultEnv: sealed };
}

function filterOutHeroOwnedUids(
  stash: readonly EquipmentInstanceV41[],
  env: ChronicleSaveEnvelopeV41,
): readonly EquipmentInstanceV41[] {
  if (stash.length === 0) return EMPTY_STASH_V43;
  const owned = new Set<string>();
  for (const it of env.inventory) owned.add(it.itemUid);
  for (const it of Object.values(env.equippedBySlot)) if (it) owned.add(it.itemUid);
  for (const it of Object.values(env.mercEquippedBySlot)) if (it) owned.add(it.itemUid);
  if (owned.size === 0) return stash;
  let hasOverlap = false;
  for (let i = 0; i < stash.length; i++) {
    if (owned.has(stash[i].itemUid)) {
      hasOverlap = true;
      break;
    }
  }
  return hasOverlap ? Object.freeze(stash.filter((it) => !owned.has(it.itemUid))) : stash;
}

export function hydrateSlotLoadWithDomainVaultV43(
  slotLoad: V41LoadSlotResult,
  vaultRecord: DualBankSlotRecordV41 | null | undefined,
  coord: V41SlotCoordinate,
): V41LoadSlotResult {
  if (slotLoad.status !== 'OK' || !slotLoad.envelope) return slotLoad;
  const vaultLoad = evaluateDomainVaultLoadV43(vaultRecord, coord);
  if (vaultLoad.status === 'READONLY_RECOVERY') {
    return {
      status: 'READONLY_RECOVERY',
      mode: 'readonly_recovery',
      envelope: null,
      recoverableBackupRev: null,
      rawSlotRev: slotLoad.envelope.rev,
      errorCode: vaultLoad.errorCode ?? 'VAULT_CORRUPTED',
    };
  }
  const rawStash = vaultLoad.vault
    ? filterOutHeroOwnedUids(vaultLoad.vault.stash, slotLoad.envelope)
    : (slotLoad.envelope.stash ?? EMPTY_STASH_V43);
  if (rawStash.length === 0) {
    if (slotLoad.envelope.stash === undefined && slotLoad.envelope.vaultSha256 === undefined) return slotLoad;
    const { stash: _drop, vaultSha256: _staleVaultSha, ...slim } = slotLoad.envelope;
    return { ...slotLoad, envelope: slim as ChronicleSaveEnvelopeV41 };
  }
  const hydrated: ChronicleSaveEnvelopeV41 = {
    ...slotLoad.envelope,
    stash: rawStash,
  };
  return { ...slotLoad, envelope: hydrated };
}

export function stripVaultPointerForStandaloneExportV43(
  envelope: ChronicleSaveEnvelopeV41,
): ChronicleEnvelopeDraftV41 {
  const { payloadSha256: _sha, vaultSha256: _vsha, ...draft } = envelope;
  return draft;
}

export function makeVaultRecoveryBlockedCommitResultV43(errorCode?: string): V41CasCommitResult {
  return { status: 'READONLY_RECOVERY_BLOCKED', errorCode: errorCode ?? 'VAULT_READONLY_RECOVERY' };
}

export function evaluateVaultAwareCasCommitOnRecordsV43(
  slotRecord: DualBankSlotRecordV41 | null,
  vaultRecord: DualBankSlotRecordV41 | null,
  coord: V41SlotCoordinate,
  nextDraft: ChronicleEnvelopeDraftV41,
  options: V41CasCommitOptions,
): {
  readonly result: V41CasCommitResult;
  readonly nextSlotRecord: DualBankSlotRecordV41 | null;
  readonly nextVaultRecord: DualBankSlotRecordV41 | null;
  readonly vaultChanged: boolean;
} {
  const isFreshSlotCreate =
    !options.forceRepairCorruptedVaultOnImport &&
    options.expectedRev === 0 &&
    evaluateDualBankLoadV41(slotRecord, coord).status === 'EMPTY' &&
    (!nextDraft.stash || nextDraft.stash.length === 0) &&
    nextDraft.vaultSha256 === undefined;
  const existingForFresh = isFreshSlotCreate ? evaluateDomainVaultLoadV43(vaultRecord, coord) : null;
  const effectiveDraft =
    existingForFresh?.status === 'OK' && existingForFresh.vault && existingForFresh.vault.stash.length > 0
      ? { ...nextDraft, stash: existingForFresh.vault.stash }
      : nextDraft;
  let preSlimStashOverride: readonly EquipmentInstanceV41[] | undefined;
  const hasVaultPointerWithoutStash = !hasNonEnumerableStashHintV43(effectiveDraft)
    && effectiveDraft.stash === undefined
    && effectiveDraft.vaultSha256 !== undefined;
  if (isPreSlimmedVaultPointerDraftV43(effectiveDraft) || hasVaultPointerWithoutStash) {
    if (!isPreSlimmedVaultPointerDraftV43(effectiveDraft)) {
      return {
        result: { status: 'INVALID_ENVELOPE', errorCode: 'VAULT_POINTER_MISMATCH' },
        nextSlotRecord: null,
        nextVaultRecord: null,
        vaultChanged: false,
      };
    }
    const curV = evaluateDomainVaultLoadV43(vaultRecord, coord);
    if (curV.status === 'READONLY_RECOVERY' && !options.forceRepairCorruptedVaultOnImport) {
      return {
        result: makeVaultRecoveryBlockedCommitResultV43(curV.errorCode),
        nextSlotRecord: null,
        nextVaultRecord: null,
        vaultChanged: false,
      };
    }
    if (curV.status !== 'OK' || !curV.vault || curV.vault.itemsSha256 !== effectiveDraft.vaultSha256) {
      return {
        result: { status: 'INVALID_ENVELOPE', errorCode: 'VAULT_POINTER_MISMATCH' },
        nextSlotRecord: null,
        nextVaultRecord: null,
        vaultChanged: false,
      };
    }
    preSlimStashOverride = curV.vault.stash;
  }
  const { slimDraft, targetStash, itemsSha256 } = stripInlineStashToSlimDraftV43(effectiveDraft, preSlimStashOverride);
  const vaultPlan = planDomainVaultDualBankUpdateV43(
    vaultRecord,
    coord,
    targetStash,
    itemsSha256,
    Boolean(options.forceRepairCorruptedVaultOnImport),
  );
  if (!vaultPlan.ok) {
    return {
      result: makeVaultRecoveryBlockedCommitResultV43(vaultPlan.errorCode),
      nextSlotRecord: null,
      nextVaultRecord: null,
      vaultChanged: false,
    };
  }
  const { result, nextRecord } = evaluateDualBankCasCommitV41(slotRecord, coord, slimDraft, options);
  const commitVault = result.status === 'COMMITTED' && vaultPlan.vaultChanged;
  return {
    result,
    nextSlotRecord: nextRecord,
    nextVaultRecord: commitVault ? vaultPlan.nextVaultRecord : null,
    vaultChanged: commitVault,
  };
}

export function evaluateVaultAwareBackupRestoreV43(
  slotRecord: DualBankSlotRecordV41 | null,
  vaultRecord: DualBankSlotRecordV41 | null,
  coord: V41SlotCoordinate,
): {
  readonly loadResult: V41LoadSlotResult;
  readonly repairedSlotRecord: DualBankSlotRecordV41 | null;
  readonly repairedVaultRecord: DualBankSlotRecordV41 | null;
} {
  let effectiveSlotRecord = slotRecord;
  let repairedSlotRecord: DualBankSlotRecordV41 | null = null;
  const curSlot = evaluateDualBankLoadV41(slotRecord, coord);
  if (curSlot.status === 'READONLY_RECOVERY') {
    const slotRestore = evaluateBackupRestoreV41(slotRecord, coord);
    if (slotRestore.loadResult.status !== 'OK' || !slotRestore.repairedRecord) {
      return { loadResult: slotRestore.loadResult, repairedSlotRecord: null, repairedVaultRecord: null };
    }
    effectiveSlotRecord = slotRestore.repairedRecord;
    repairedSlotRecord = slotRestore.repairedRecord;
  }
  let effectiveVaultRecord = vaultRecord;
  let repairedVaultRecord: DualBankSlotRecordV41 | null = null;
  const curVault = evaluateDomainVaultLoadV43(vaultRecord, coord);
  if (curVault.status === 'READONLY_RECOVERY') {
    if (!vaultRecord || (vaultRecord.activeBank !== 'A' && vaultRecord.activeBank !== 'B')) {
      return {
        loadResult: { status: 'READONLY_RECOVERY', mode: 'readonly_recovery', envelope: null, recoverableBackupRev: null, errorCode: 'NO_VALID_VAULT_BACKUP' },
        repairedSlotRecord: null,
        repairedVaultRecord: null,
      };
    }
    const backupBank: StorageBankIdV41 = vaultRecord.activeBank === 'A' ? 'B' : 'A';
    const backupRaw = backupBank === 'A' ? vaultRecord.bankA : vaultRecord.bankB;
    const vCheck = parseAndVerifyDomainVaultJsonV43(backupRaw, coord);
    if (!vCheck.ok) {
      return {
        loadResult: { status: 'READONLY_RECOVERY', mode: 'readonly_recovery', envelope: null, recoverableBackupRev: null, errorCode: 'NO_VALID_VAULT_BACKUP' },
        repairedSlotRecord: null,
        repairedVaultRecord: null,
      };
    }
    repairedVaultRecord = { activeBank: backupBank, bankA: backupRaw, bankB: backupRaw };
    effectiveVaultRecord = repairedVaultRecord;
  }
  if (!repairedSlotRecord && !repairedVaultRecord) {
    const forcedSlot = evaluateBackupRestoreV41(slotRecord, coord);
    if (forcedSlot.loadResult.status !== 'OK') {
      return { loadResult: forcedSlot.loadResult, repairedSlotRecord: null, repairedVaultRecord: null };
    }
    effectiveSlotRecord = forcedSlot.repairedRecord;
    repairedSlotRecord = forcedSlot.repairedRecord;
  }
  const finalSlotLoad = evaluateDualBankLoadV41(effectiveSlotRecord, coord);
  return {
    loadResult: hydrateSlotLoadWithDomainVaultV43(finalSlotLoad, effectiveVaultRecord, coord),
    repairedSlotRecord,
    repairedVaultRecord,
  };
}
