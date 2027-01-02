/**
 * PerpetualDusk V4 · Pure Zero-DOM Archive & Dual-Buffer Rolling Codec
 * Provides IEEE 802.3 CRC32, UTF-8 Base64 encoding/decoding, archive string validation,
 * and A/B rolling buffer persistence without any browser/DOM globals.
 */

import type { IStorageAdapter, RollingBufferBundle } from '../../../storage-adapter/types.js';
import { isValidSlotBeltFieldsV491 } from './beltPersistenceV491.js';
import { syncSlotCharBuildV2 } from './shellMasteryProjectionV4.js';

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const CRC32_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function utf8ToBytesV4(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const low = str.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

export function bytesToUtf8V4(bytes: Uint8Array): string {
  const chars: string[] = [];
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      chars.push(String.fromCharCode(b0));
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const cp = ((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f);
      chars.push(String.fromCharCode(cp));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const cp = ((b0 & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
      chars.push(String.fromCharCode(cp));
    } else if (i + 2 < bytes.length) {
      const cp =
        ((b0 & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
      const adj = cp - 0x10000;
      chars.push(String.fromCharCode(0xd800 + (adj >> 10), 0xdc00 + (adj & 0x3ff)));
    }
  }
  return chars.join('');
}

export function crc32HexV4(input: string): string {
  const bytes = utf8ToBytesV4(input);
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  const finalU32 = (crc ^ 0xffffffff) >>> 0;
  return finalU32.toString(16).padStart(8, '0');
}

export function encodeBase64Utf8V4(input: string): string {
  const bytes = utf8ToBytesV4(input);
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out.push(B64_ALPHABET[(n >> 18) & 63]);
    out.push(B64_ALPHABET[(n >> 12) & 63]);
    out.push(hasB1 ? B64_ALPHABET[(n >> 6) & 63] : '=');
    out.push(hasB2 ? B64_ALPHABET[n & 63] : '=');
  }
  return out.join('');
}

export function decodeBase64Utf8V4(b64: string): string {
  const clean = b64.replace(/[\r\n\s]/g, '');
  if (clean.length % 4 !== 0) {
    throw new Error('Base64 长度非法');
  }
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_ALPHABET.indexOf(clean[i]);
    const c1 = B64_ALPHABET.indexOf(clean[i + 1]);
    const pad2 = clean[i + 2] === '=';
    const pad3 = clean[i + 3] === '=';
    const c2 = pad2 ? 0 : B64_ALPHABET.indexOf(clean[i + 2]);
    const c3 = pad3 ? 0 : B64_ALPHABET.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error('Base64 包含非法字符');
    }
    const n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    bytes.push((n >> 16) & 0xff);
    if (!pad2) bytes.push((n >> 8) & 0xff);
    if (!pad3) bytes.push(n & 0xff);
  }
  return bytesToUtf8V4(new Uint8Array(bytes));
}

export interface ChronicleArchivePayloadV4 {
  readonly slots: any[];
  readonly realms: Record<string, unknown>;
  readonly itemsLedger: Record<string, unknown>;
  readonly activeSlotId: string;
  readonly crc: string;
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function encodeChronicleArchiveStringV4(state: {
  readonly slots: any[];
  readonly realms: Record<string, unknown>;
  readonly itemsLedger: Record<string, unknown>;
  readonly activeSlotId: string;
}): { readonly code: string; readonly crc: string } {
  const coreObj = {
    slots: state.slots,
    realms: state.realms,
    itemsLedger: state.itemsLedger,
    activeSlotId: state.activeSlotId,
  };
  const crc = crc32HexV4(JSON.stringify(coreObj));
  const payload = { v: 40, ...coreObj, crc };
  return {
    code: 'PD-CHRONICLE-V4-' + encodeBase64Utf8V4(JSON.stringify(payload)),
    crc,
  };
}

const ARCHIVE_PREFIX = 'PD-CHRONICLE-V4-';

export function decodeAndValidateChronicleArchiveV4(
  rawStr: string,
): { readonly ok: true; readonly data: ChronicleArchivePayloadV4 } | { readonly ok: false; readonly reason: string } {
  const clean = (rawStr || '').trim();
  if (!clean.startsWith(ARCHIVE_PREFIX)) {
    return { ok: false, reason: '无效的编年史存档码前缀（需以 PD-CHRONICLE-V4- 开头）' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeBase64Utf8V4(clean.slice(ARCHIVE_PREFIX.length)));
  } catch (err: any) {
    return { ok: false, reason: '存档码编码损坏：' + (err?.message || '无法解析 JSON') };
  }
  if (!isPlainRecord(parsed) || !Array.isArray(parsed.slots) || !isPlainRecord(parsed.realms) || !isPlainRecord(parsed.itemsLedger)) {
    return { ok: false, reason: '存档码核心结构缺失（slots / realms / itemsLedger）' };
  }
  for (let i = 0; i < parsed.slots.length; i++) {
    const s = parsed.slots[i];
    if (!isPlainRecord(s) || typeof s.slotId !== 'string' || !s.slotId.trim() || typeof s.realm !== 'string' || !s.realm.trim()) {
      return { ok: false, reason: `角色槽 #${i + 1} 结构不合法` };
    }
    if (!isValidSlotBeltFieldsV491(s)) {
      return { ok: false, reason: `角色槽 #${i + 1} 腰带存档字段损坏` };
    }
  }
  for (const [rk, rv] of Object.entries(parsed.realms)) {
    if (!rk || !isPlainRecord(rv)) return { ok: false, reason: `领域档案异常: ${rk}` };
  }
  for (const [ik, iv] of Object.entries(parsed.itemsLedger)) {
    if (!isPlainRecord(iv) || typeof iv.ownerScope !== 'string' || !iv.ownerScope.trim() || typeof iv.uid !== 'string' || !iv.uid.trim()) {
      return { ok: false, reason: `物品账本条目异常: ${ik}` };
    }
  }
  const coreRaw = JSON.stringify({
    slots: parsed.slots,
    realms: parsed.realms,
    itemsLedger: parsed.itemsLedger,
    activeSlotId: typeof parsed.activeSlotId === 'string' ? parsed.activeSlotId : '',
  });
  const computedCrc = crc32HexV4(coreRaw);
  if (parsed.crc !== computedCrc) {
    return { ok: false, reason: `CRC32 校验和不匹配（期望 ${parsed.crc}，实算 ${computedCrc}）` };
  }
  const clonedSlots = JSON.parse(JSON.stringify(parsed.slots)) as any[];
  for (const sl of clonedSlots) syncSlotCharBuildV2(sl);
  const candidateActiveId =
    typeof parsed.activeSlotId === 'string' && clonedSlots.some((s) => s.slotId === parsed.activeSlotId)
      ? parsed.activeSlotId
      : (clonedSlots[0]?.slotId ?? '');
  return {
    ok: true,
    data: {
      slots: clonedSlots,
      realms: JSON.parse(JSON.stringify(parsed.realms)),
      itemsLedger: JSON.parse(JSON.stringify(parsed.itemsLedger)),
      activeSlotId: candidateActiveId,
      crc: computedCrc,
    },
  };
}

export type RollingRestoreResultV4 =
  | { readonly restored: true; readonly status: 'RESTORED'; readonly bundle: RollingBufferBundle }
  | { readonly restored: false; readonly status: 'CONFIRMED_EMPTY' | 'READ_ERROR' | 'CORRUPT'; readonly errorCode?: string };

export async function tryRestoreRollingBuffersV4(
  adapter: IStorageAdapter,
): Promise<RollingRestoreResultV4> {
  const loadOne = async (tag: 'A' | 'B') => {
    if (typeof adapter.loadRollingBufferDetailed === 'function') {
      return adapter.loadRollingBufferDetailed(tag);
    }
    try {
      const b = await adapter.loadRollingBuffer(tag);
      return b ? ({ status: 'OK', bundle: b } as const) : ({ status: 'EMPTY' } as const);
    } catch (err) {
      return { status: 'READ_ERROR', errorCode: err instanceof Error ? err.message : 'ROLLING_READ_ERROR' } as const;
    }
  };

  const rA = await loadOne('A');
  const rB = await loadOne('B');
  for (const bank of [rA, rB]) {
    // Falling back would make the next flush overwrite a bank from another format.
    if (bank.status === 'OK' && bank.bundle?.schemaVersion !== undefined && bank.bundle.schemaVersion !== 4) {
      return { restored: false, status: 'CORRUPT', errorCode: 'UNSUPPORTED_ROLLING_SCHEMA' };
    }
    if (bank.status === 'READ_ERROR' && bank.errorCode === 'CROSS_STORE_RECOVERY_FAILED') {
      return { restored: false, status: 'READ_ERROR', errorCode: bank.errorCode };
    }
  }
  const verify = (res: Awaited<ReturnType<typeof loadOne>>): RollingBufferBundle | null => {
    if (res.status !== 'OK') return null;
    const b = res.bundle;
    if (!b || b.schemaVersion !== 4 || !Array.isArray(b.slots) || !isPlainRecord(b.realms) || !isPlainRecord(b.itemsLedger)) return null;
    if (!b.slots.every(isValidSlotBeltFieldsV491)) return null;
    const raw = JSON.stringify({
      slots: b.slots,
      realms: b.realms,
      itemsLedger: b.itemsLedger,
      activeSlotId: b.activeSlotId,
    });
    return crc32HexV4(raw) === b.checksumCrc32 ? b : null;
  };
  const okA = verify(rA);
  const okB = verify(rB);
  const chosen = okA && okB ? (okA.savedAt >= okB.savedAt ? okA : okB) : okA ? okA : okB ? okB : null;
  if (chosen) return { restored: true, status: 'RESTORED', bundle: chosen };
  if (rA.status === 'READ_ERROR' || rB.status === 'READ_ERROR') {
    const errCode = rA.status === 'READ_ERROR' ? rA.errorCode : (rB as { readonly errorCode: string }).errorCode;
    return { restored: false, status: 'READ_ERROR', errorCode: errCode };
  }
  if (rA.status !== 'EMPTY' || rB.status !== 'EMPTY') {
    return { restored: false, status: 'CORRUPT', errorCode: 'ROLLING_BUFFER_CRC_OR_JSON_CORRUPT' };
  }
  return { restored: false, status: 'CONFIRMED_EMPTY' };
}
