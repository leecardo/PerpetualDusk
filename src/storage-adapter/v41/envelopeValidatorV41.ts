/**
 * PerpetualDusk V4.1 · Structural Envelope Validator (UID Uniqueness, Safe Integers,
 * Socket Bounds, Per-Holder Unique Facets, Satchel Capacity, Stash & Strict Schema Gate)
 */

import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type ChronicleSaveEnvelopeV41,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type RelicSatchelV41,
  type SocketSlotStateV41,
} from '../../core-sim/v4/contracts/index.js';
import { V41_ENVELOPE_MAGIC, V41_SCHEMA_VERSION, type ChronicleEnvelopeDraftV41, type V41SlotCoordinate } from './typesV41.js';

export interface EnvelopeValidationOutcomeV41 {
  readonly ok: boolean;
  readonly isUnsupportedSchema?: boolean;
  readonly errorCode?: string;
}

function isNonNegSafeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function isFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function registerUidOnce(uid: unknown, seen: Set<string>): boolean {
  if (typeof uid !== 'string' || uid.trim().length === 0) return false;
  if (seen.has(uid)) return false;
  seen.add(uid);
  return true;
}

function validateSocketsAndFacets(
  sockets: readonly SocketSlotStateV41[],
  maxSockets: number,
  seenUids: Set<string>,
  holderFacets: Set<string> | null,
): string | null {
  if (!Array.isArray(sockets) || sockets.length > maxSockets) return 'SOCKET_BOUNDS_EXCEEDED';
  for (const s of sockets) {
    if (!isPlainObj(s) || typeof s.kind !== 'string') return 'INVALID_SOCKET_ENTRY';
    if (s.kind === 'jewel') {
      if (!isPlainObj(s.jewel) || !registerUidOnce(s.jewel.jewelUid, seenUids)) return 'DUPLICATE_OR_INVALID_JEWEL_UID';
      const fam = s.jewel.uniqueJewelFamilyId;
      if (typeof fam === 'string' && fam.length > 0 && holderFacets) {
        if (holderFacets.has(fam)) return 'DUPLICATE_UNIQUE_FACET_FAMILY';
        holderFacets.add(fam);
      }
    } else if (s.kind === 'gem' && typeof s.gemId !== 'string') {
      return 'INVALID_GEM_SOCKET';
    } else if (s.kind === 'rune' && typeof s.runeId !== 'string') {
      return 'INVALID_RUNE_SOCKET';
    } else if (s.kind !== 'empty' && s.kind !== 'gem' && s.kind !== 'rune') {
      return 'UNKNOWN_SOCKET_KIND';
    }
  }
  return null;
}

function validateSingleEquipment(
  item: EquipmentInstanceV41,
  seenUids: Set<string>,
  holderFacets: Set<string> | null,
): string | null {
  if (!isPlainObj(item)) return 'INVALID_ITEM_OBJECT';
  if (!registerUidOnce(item.itemUid, seenUids)) return 'DUPLICATE_OR_INVALID_ITEM_UID';
  if (typeof item.baseId !== 'string' || !item.baseId) return 'MISSING_BASE_ID';
  if (!isNonNegSafeInt(item.maxSockets) || item.maxSockets > 4) return 'INVALID_MAX_SOCKETS';
  if (!isNonNegSafeInt(item.remainingFp) || !isNonNegSafeInt(item.maxInitialFp)) return 'INVALID_FP_INTEGER';
  if (item.remainingFp > item.maxInitialFp) return 'REMAINING_FP_EXCEEDS_MAX';
  if (item.corrupted && item.remainingFp !== 0) return 'CORRUPTED_ITEM_NONZERO_FP';
  if (
    !isNonNegSafeInt(item.totalGoldInvested) ||
    !isNonNegSafeInt(item.totalDustInvested) ||
    !isNonNegSafeInt(item.dropSalvageGold) ||
    !isNonNegSafeInt(item.dropSalvageDust)
  ) {
    return 'INVALID_ITEM_ECONOMY_LEDGER';
  }
  return validateSocketsAndFacets(item.sockets, item.maxSockets, seenUids, holderFacets);
}

function validateWalletV41(wallet: EconomyWalletV41, seenUids: Set<string>): string | null {
  if (!isPlainObj(wallet)) return 'MISSING_WALLET';
  if (
    !isNonNegSafeInt(wallet.gold) ||
    !isNonNegSafeInt(wallet.arcaneDust) ||
    !isNonNegSafeInt(wallet.forgeShards) ||
    !isNonNegSafeInt(wallet.worldstoneEmbers)
  ) {
    return 'INVALID_WALLET_CURRENCY';
  }
  if (!isPlainObj(wallet.runes) || !isPlainObj(wallet.gems) || !Array.isArray(wallet.jewels)) {
    return 'INVALID_WALLET_CONTAINERS';
  }
  for (const cnt of Object.values(wallet.runes)) {
    if (!isNonNegSafeInt(cnt)) return 'NEGATIVE_OR_UNSAFE_RUNE_COUNT';
  }
  for (const cnt of Object.values(wallet.gems)) {
    if (!isNonNegSafeInt(cnt)) return 'NEGATIVE_OR_UNSAFE_GEM_COUNT';
  }
  if (wallet.relics !== undefined && !Array.isArray(wallet.relics)) return 'INVALID_WALLET_RELICS';
  for (const r of wallet.relics ?? []) {
    if (!isPlainObj(r) || !registerUidOnce(r.relicUid, seenUids)) return 'DUPLICATE_RELIC_UID';
    if (!isPlainObj(r.payload) || !isNonNegSafeInt(r.reqLevel) || (r.size !== 1 && r.size !== 2) ||
        typeof r.relicDefId !== 'string' || !r.relicDefId || typeof r.relicFamilyId !== 'string' || !r.relicFamilyId ||
        !isNonNegSafeInt(r.maxEquippedPerFamily)) return 'INVALID_WALLET_RELIC';
  }
  for (const j of wallet.jewels) {
    if (!isPlainObj(j) || !registerUidOnce(j.jewelUid, seenUids)) return 'DUPLICATE_WALLET_JEWEL_UID';
  }
  return null;
}

function validateSatchelV41(satchel: RelicSatchelV41, seenUids: Set<string>): string | null {
  if (!isPlainObj(satchel) || satchel.capacity !== 9) return 'INVALID_SATCHEL_CAPACITY';
  if (satchel.unlockedCapacity !== 3 && satchel.unlockedCapacity !== 6 && satchel.unlockedCapacity !== 9) {
    return 'INVALID_UNLOCKED_SATCHEL_CAPACITY';
  }
  if (!Array.isArray(satchel.equippedRelics)) return 'INVALID_SATCHEL_LIST';
  let usedSize = 0;
  let sunderCount = 0;
  const sunderElems = new Set<string>();
  const familyCounts = new Map<string, number>();
  for (const r of satchel.equippedRelics) {
    if (!isPlainObj(r) || !registerUidOnce(r.relicUid, seenUids)) return 'DUPLICATE_RELIC_UID';
    if (r.size !== 1 && r.size !== 2) return 'INVALID_RELIC_SIZE';
    usedSize += r.size;
    if (typeof r.relicFamilyId !== 'string' || !r.relicFamilyId) return 'INVALID_RELIC_FAMILY';
    const nextFam = (familyCounts.get(r.relicFamilyId) ?? 0) + 1;
    if (!isNonNegSafeInt(r.maxEquippedPerFamily) || nextFam > r.maxEquippedPerFamily) {
      return 'RELIC_FAMILY_CAP_EXCEEDED';
    }
    familyCounts.set(r.relicFamilyId, nextFam);
    if (r.isSunderRelic) {
      sunderCount += 1;
      const pObj = isPlainObj(r.payload) ? r.payload : {};
      const elem = typeof pObj.sunderElement === 'string' ? pObj.sunderElement : r.relicFamilyId;
      if (sunderCount > 2 || sunderElems.has(elem)) return 'SUNDER_RELIC_LIMIT_EXCEEDED';
      sunderElems.add(elem);
    }
  }
  return usedSize <= satchel.unlockedCapacity ? null : 'SATCHEL_USED_SIZE_EXCEEDS_UNLOCKED';
}

function validateEquipmentContainers(draft: ChronicleEnvelopeDraftV41, seenUids: Set<string>): string | null {
  if (!Array.isArray(draft.inventory) || !isPlainObj(draft.equippedBySlot) || !isPlainObj(draft.mercEquippedBySlot)) {
    return 'INVALID_EQUIPMENT_CONTAINERS';
  }
  for (const it of draft.inventory) {
    const err = validateSingleEquipment(it, seenUids, null);
    if (err) return err;
  }
  if (draft.stash !== undefined) {
    if (!Array.isArray(draft.stash)) return 'INVALID_STASH_CONTAINER';
    for (const it of draft.stash) {
      const err = validateSingleEquipment(it, seenUids, null);
      if (err) return err;
    }
  }
  const heroAllowed = new Set<string>(HERO_EQUIP_SLOTS_V41);
  const heroFacets = new Set<string>();
  for (const [slot, it] of Object.entries(draft.equippedBySlot)) {
    if (!heroAllowed.has(slot)) return 'UNKNOWN_HERO_EQUIP_SLOT';
    if (it) {
      const err = validateSingleEquipment(it, seenUids, heroFacets);
      if (err) return err;
    }
  }
  const mercAllowed = new Set<string>(MERC_EQUIP_SLOTS_V41);
  const mercFacets = new Set<string>();
  for (const [slot, it] of Object.entries(draft.mercEquippedBySlot)) {
    if (!mercAllowed.has(slot)) return 'UNKNOWN_MERC_EQUIP_SLOT';
    if (it) {
      const err = validateSingleEquipment(it, seenUids, mercFacets);
      if (err) return err;
    }
  }
  return null;
}

export function validateEnvelopeStructureV41(
  rawObj: unknown,
  coord: V41SlotCoordinate,
): EnvelopeValidationOutcomeV41 {
  if (!isPlainObj(rawObj)) return { ok: false, errorCode: 'INVALID_OBJECT' };
  if (rawObj.magic !== V41_ENVELOPE_MAGIC || rawObj.schemaVersion !== V41_SCHEMA_VERSION) {
    return { ok: false, isUnsupportedSchema: true, errorCode: 'UNSUPPORTED_SAVE_SCHEMA' };
  }
  // SAFETY: Only narrow the schema here; validate containers and UID ownership below before accepting the envelope.
  const d = rawObj as unknown as ChronicleSaveEnvelopeV41;
  if (d.accountId !== coord.accountId || d.domain !== coord.domain || d.slotId !== coord.slotId) {
    return { ok: false, errorCode: 'COORD_DOMAIN_MISMATCH' };
  }
  if (!isNonNegSafeInt(d.rev) || d.rev < 1) return { ok: false, errorCode: 'INVALID_REV' };
  if (!isNonNegSafeInt(d.itemSequence) || !isNonNegSafeInt(d.claimWatermark)) {
    return { ok: false, errorCode: 'INVALID_SEQUENCE_OR_WATERMARK' };
  }
  if (!isPlainObj(d.runtime) || d.runtime.schemaVersion !== V41_SCHEMA_VERSION) {
    return { ok: false, isUnsupportedSchema: true, errorCode: 'UNSUPPORTED_SAVE_SCHEMA' };
  }
  if (!isFiniteNonNeg(d.runtime.life) || !isFiniteNonNeg(d.runtime.maxLife) || !isFiniteNonNeg(d.runtime.mana)) {
    return { ok: false, errorCode: 'NON_FINITE_RUNTIME_VITALS' };
  }

  const seenUids = new Set<string>();
  const walletErr = validateWalletV41(d.wallet, seenUids);
  if (walletErr) return { ok: false, errorCode: walletErr };
  const satchelErr = validateSatchelV41(d.relicSatchel, seenUids);
  if (satchelErr) return { ok: false, errorCode: satchelErr };
  const eqErr = validateEquipmentContainers(d, seenUids);
  if (eqErr) return { ok: false, errorCode: eqErr };

  return { ok: true };
}
