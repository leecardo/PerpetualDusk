/**
 * PerpetualDusk V4.1 · UI Archive String Codec (PD-CHRONICLE-V41- + UTF-8 Base64 + CRC32 + SHA-256)
 * Strictly rejects any legacy or foreign archive prefix with UNSUPPORTED_SAVE_SCHEMA.
 */

import type { ChronicleSaveEnvelopeV41 } from '../../core-sim/v4/contracts/index.js';
import {
  crc32HexV4,
  decodeBase64Utf8V4,
  encodeBase64Utf8V4,
} from '../../core-sim/v4/hostSession/shellArchiveCodecV4.js';
import { parseAndVerifyBankJsonV41, sealEnvelopeV41 } from './casProtocolV41.js';
import { V41_ARCHIVE_CODE_PREFIX, V41_SCHEMA_VERSION, type V41SlotCoordinate } from './typesV41.js';

export interface ArchiveDecodeResultV41 {
  readonly ok: boolean;
  readonly isUnsupportedSchema?: boolean;
  readonly errorCode?: string;
  readonly envelope?: ChronicleSaveEnvelopeV41;
  readonly crc?: string;
}

export function encodeEnvelopeToArchiveCodeV41(envelope: ChronicleSaveEnvelopeV41): string {
  const sealed = sealEnvelopeV41(envelope);
  const envelopeJson = JSON.stringify(sealed);
  const crc = crc32HexV4(envelopeJson);
  const wrapper = JSON.stringify({
    v: 41,
    schemaVersion: V41_SCHEMA_VERSION,
    envelopeJson,
    crc,
  });
  return V41_ARCHIVE_CODE_PREFIX + encodeBase64Utf8V4(wrapper);
}

export function decodeArchiveCodeToEnvelopeV41(
  rawCode: string,
  coord?: V41SlotCoordinate,
): ArchiveDecodeResultV41 {
  const clean = (rawCode || '').trim();
  if (!clean.startsWith(V41_ARCHIVE_CODE_PREFIX)) {
    return {
      ok: false,
      isUnsupportedSchema: true,
      errorCode: 'UNSUPPORTED_SAVE_SCHEMA',
    };
  }
  let parsedWrapper: unknown;
  try {
    const jsonText = decodeBase64Utf8V4(clean.slice(V41_ARCHIVE_CODE_PREFIX.length));
    parsedWrapper = JSON.parse(jsonText);
  } catch {
    return { ok: false, errorCode: 'CORRUPT_ARCHIVE_BASE64_OR_JSON' };
  }
  if (!parsedWrapper || typeof parsedWrapper !== 'object' || Array.isArray(parsedWrapper)) {
    return { ok: false, errorCode: 'INVALID_ARCHIVE_WRAPPER' };
  }
  const w = parsedWrapper as Record<string, unknown>;
  if (w.v !== 41 || w.schemaVersion !== V41_SCHEMA_VERSION) {
    return { ok: false, isUnsupportedSchema: true, errorCode: 'UNSUPPORTED_SAVE_SCHEMA' };
  }
  if (typeof w.envelopeJson !== 'string' || typeof w.crc !== 'string') {
    return { ok: false, errorCode: 'MISSING_ARCHIVE_FIELDS' };
  }
  const computedCrc = crc32HexV4(w.envelopeJson);
  if (computedCrc !== w.crc) {
    return { ok: false, errorCode: 'ARCHIVE_CRC32_MISMATCH' };
  }
  const check = parseAndVerifyBankJsonV41(w.envelopeJson, coord);
  if (!check.ok || !check.envelope) {
    return {
      ok: false,
      isUnsupportedSchema: check.isUnsupportedSchema,
      errorCode: check.errorCode,
    };
  }
  return { ok: true, envelope: check.envelope, crc: computedCrc };
}
