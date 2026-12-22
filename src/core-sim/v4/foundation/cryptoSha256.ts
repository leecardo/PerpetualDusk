/**
 * PerpetualDusk V4 · Pure Zero-DOM SHA-256 & Canonical JSON Hasher
 * No node:crypto, WebCrypto, or TextEncoder dependencies; identical across all runtimes.
 */

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SCRATCH_W = new Uint32Array(64);
const KEY_COLON_CACHE = new Map<string, string>();
const MAX_KEY_COLON_CACHE = 2048;

function rotr(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

export function encodeUtf8BytesV4(text: string): Uint8Array {
  const len = text.length;
  const buf = new Uint8Array(len * 3);
  let pos = 0;
  for (let i = 0; i < len; i++) {
    let cp = text.charCodeAt(i);
    if (cp < 0x80) {
      buf[pos++] = cp;
      continue;
    }
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < len) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00);
        i++;
      }
    }
    if (cp < 0x800) {
      buf[pos++] = 0xc0 | (cp >> 6);
      buf[pos++] = 0x80 | (cp & 0x3f);
    } else if (cp < 0x10000) {
      buf[pos++] = 0xe0 | (cp >> 12);
      buf[pos++] = 0x80 | ((cp >> 6) & 0x3f);
      buf[pos++] = 0x80 | (cp & 0x3f);
    } else {
      buf[pos++] = 0xf0 | (cp >> 18);
      buf[pos++] = 0x80 | ((cp >> 12) & 0x3f);
      buf[pos++] = 0x80 | ((cp >> 6) & 0x3f);
      buf[pos++] = 0x80 | (cp & 0x3f);
    }
  }
  return buf.subarray(0, pos);
}

function padSha256Blocks(msg: Uint8Array): Uint8Array {
  const bitLenLow = (msg.length << 3) >>> 0;
  const bitLenHigh = Math.floor(msg.length / 0x20000000) >>> 0;
  const totalLen = ((msg.length + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(totalLen);
  padded.set(msg, 0);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 8, bitLenHigh, false);
  view.setUint32(totalLen - 4, bitLenLow, false);
  return padded;
}

export function sha256BytesV4(msg: Uint8Array): string {
  const padded = padSha256Blocks(msg);
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const W = SCRATCH_W;

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = view.getUint32(offset + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const w15 = W[t - 15];
      const w2 = W[t - 2];
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3;
    let e = h4, f = h5, g = h6, h = h7;

    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = ((e & f) ^ ((~e) & g)) >>> 0;
      const temp1 = (h + S1 + ch + K256[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e;
      e = (d + temp1) >>> 0;
      d = c; c = b; b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return (
    h0.toString(16).padStart(8, '0') +
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0') +
    h4.toString(16).padStart(8, '0') +
    h5.toString(16).padStart(8, '0') +
    h6.toString(16).padStart(8, '0') +
    h7.toString(16).padStart(8, '0')
  );
}

export function sha256HexV4(text: string): string {
  return sha256BytesV4(encodeUtf8BytesV4(text));
}

function compareCodePointKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function fastQuoteJsonString(str: string): string {
  const len = str.length;
  for (let i = 0; i < len; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x20 || c === 0x22 || c === 0x5c || (c >= 0xd800 && c <= 0xdfff)) {
      return JSON.stringify(str);
    }
  }
  return `"${str}"`;
}

function getQuotedKeyColon(key: string): string {
  const hit = KEY_COLON_CACHE.get(key);
  if (hit !== undefined) return hit;
  const encoded = `${fastQuoteJsonString(key)}:`;
  if (KEY_COLON_CACHE.size < MAX_KEY_COLON_CACHE) {
    KEY_COLON_CACHE.set(key, encoded);
  }
  return encoded;
}

function sortObjectKeysInPlace(keys: string[]): void {
  const n = keys.length;
  if (n <= 1) return;
  if (n <= 18) {
    for (let i = 1; i < n; i++) {
      const cur = keys[i];
      let j = i - 1;
      while (j >= 0 && keys[j] > cur) {
        keys[j + 1] = keys[j];
        j--;
      }
      keys[j + 1] = cur;
    }
    return;
  }
  keys.sort(compareCodePointKeys);
}

export function canonicalJsonV4(value: unknown): string {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'string') return fastQuoteJsonString(value as string);
  if (t === 'number') {
    if (!Number.isFinite(value as number)) {
      throw new Error('canonicalJsonV4 rejects non-finite number (NaN/Infinity)');
    }
    const normalized = Object.is(value, -0) ? 0 : (value as number);
    return String(normalized);
  }
  if (Array.isArray(value)) {
    const len = value.length;
    if (len === 0) return '[]';
    let out = '[';
    for (let i = 0; i < len; i++) {
      if (i > 0) out += ',';
      const item = value[i];
      out += item === undefined ? 'null' : canonicalJsonV4(item);
    }
    return out + ']';
  }
  if (t === 'object') {
    const rec = value as Record<string, unknown>;
    const rawKeys = Object.keys(rec);
    sortObjectKeysInPlace(rawKeys);
    let out = '{';
    let first = true;
    for (let i = 0; i < rawKeys.length; i++) {
      const k = rawKeys[i];
      const v = rec[k];
      if (v === undefined) continue;
      if (!first) out += ',';
      first = false;
      out += getQuotedKeyColon(k) + canonicalJsonV4(v);
    }
    return out + '}';
  }
  throw new Error(`canonicalJsonV4 rejects unsupported type: ${t}`);
}

export function sha256CanonicalV4(value: unknown): string {
  return sha256HexV4(canonicalJsonV4(value));
}
