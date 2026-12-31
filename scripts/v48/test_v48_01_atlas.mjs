import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { additions, atlasStage, poseAdditionsB, stageManifestV48 } from './atlasStage.mjs';
import banks from '../../src/render-stage/assets/spriteAtlasMeta.json' with { type: 'json' };

function decodeWebpHeader(buf, label, requirePureVp8l = true) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', label);
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', label);
  const chunk = buf.toString('ascii', 12, 16);
  if (requirePureVp8l || chunk === 'VP8L') {
    assert.equal(chunk, 'VP8L', label);
    assert.equal(buf[20], 0x2f, label);
    const bits = buf.readUInt32LE(21);
    return {
      w: (bits & 0x3fff) + 1,
      h: ((bits >> 14) & 0x3fff) + 1,
      hasAlpha: Boolean(bits & (1 << 28)),
    };
  }
  assert.equal(chunk, 'VP8X', label);
  return {
    w: buf.readUIntLE(24, 3) + 1,
    h: buf.readUIntLE(27, 3) + 1,
    hasAlpha: Boolean(buf[20] & 0x10),
  };
}

assert.equal(atlasStage.totalSprites, 772);
assert.equal(atlasStage.totalBinaryBytes, 3804050);
assert.equal(atlasStage.estimatedSinglefileInlineDeltaBytes, 146972);
const m02 = stageManifestV48.m02_732;
assert.ok(m02.estimatedSinglefileInlineDeltaBytes <= m02.singlefileBudgetCapBytes);
assert.equal(additions.filter(r => r.stage === 'V4.8.3').reduce((n, r) => n + 23 + 4 * Math.ceil(r.bytes / 3), 0), atlasStage.estimatedSinglefileInlineDeltaBytes);

const paths = new Set(additions.map(row => row.relPath));
assert.equal(paths.size, additions.length);
assert.equal(paths.size + 680, atlasStage.totalSprites);
assert.equal(additions.filter(row => row.category === 'A').length, 8);
assert.equal(poseAdditionsB.length, 38);
assert.equal(additions.filter(row => row.category === 'UI_P1').length, 26);
assert.equal(additions.filter(row => row.category === 'C').length, 20);

const addedByBankKey = new Map(additions.map(row => [`${row.bank}/${row.key}`, row]));
const baseFootAnchors = new Map();

let total = 3499976;
for (const row of additions) {
  const { bank, key, relPath, w, h, bytes, sha256, margins, category, anchor, baseKey, footOffsetPx, fallback } = row;
  assert.equal(relPath, `assets/sprites/${bank}/${key}.webp`);
  const peer = bank.startsWith('hd2d_') ? bank.replace('hd2d_', 'fc8_') : bank.replace('fc8_', 'hd2d_');
  assert.ok(paths.has(`assets/sprites/${peer}/${key}.webp`), relPath);
  assert.deepEqual(banks[bank][key], { relPath, w, h, bytes, isStage: false });
  const image = readFileSync(new URL(`../../public/${relPath}`, import.meta.url));
  assert.equal(image.length, bytes, relPath);
  assert.equal(createHash('sha256').update(image).digest('hex'), sha256, relPath);
  const hdr = decodeWebpHeader(image, relPath, true);
  assert.equal(hdr.w, w, relPath);
  assert.equal(hdr.h, h, relPath);
  assert.ok(hdr.hasAlpha, `Expected transparency: ${relPath}`);
  if (category === 'A' || category === 'B') {
    assert.equal(anchor?.kind, 'foot', relPath);
    assert.ok(Number.isInteger(anchor.x) && anchor.x >= 0 && anchor.x < w, relPath);
    assert.ok(Number.isInteger(anchor.y) && anchor.y >= 0 && anchor.y < h, relPath);
    assert.deepEqual(footOffsetPx, { dx: 0, dy: 0 }, relPath);
  }
  if (category === 'B') {
    assert.ok(bank === 'hd2d_units' || bank === 'fc8_units', relPath);
    assert.ok(typeof baseKey === 'string' && baseKey.length > 0, relPath);
    assert.equal(fallback, baseKey, relPath);
    const baseMeta = banks[bank][baseKey];
    assert.ok(baseMeta, `Missing baseKey ${bank}/${baseKey} for ${relPath}`);
    assert.equal(w, baseMeta.w, `Canvas width mismatch vs base ${baseKey}: ${relPath}`);
    assert.equal(h, baseMeta.h, `Canvas height mismatch vs base ${baseKey}: ${relPath}`);
    const baseImg = readFileSync(new URL(`../../public/${baseMeta.relPath}`, import.meta.url));
    const baseHdr = decodeWebpHeader(baseImg, baseMeta.relPath, false);
    assert.equal(baseHdr.w, w, baseMeta.relPath);
    assert.equal(baseHdr.h, h, baseMeta.relPath);
    const addedBase = addedByBankKey.get(`${bank}/${baseKey}`);
    if (addedBase) {
      assert.deepEqual(anchor, addedBase.anchor, `Foot anchor drift vs Class A base ${bank}/${baseKey}`);
    }
    const sharedKey = `${bank}/${baseKey}`;
    if (baseFootAnchors.has(sharedKey)) {
      assert.deepEqual(anchor, baseFootAnchors.get(sharedKey), `Shared baseKey foot anchor drift on ${sharedKey}`);
    } else {
      baseFootAnchors.set(sharedKey, anchor);
    }
  }
  if (category === 'UI_P1') {
    assert.ok(bank === 'hd2d_icons' || bank === 'fc8_icons');
    assert.equal(w, bank === 'hd2d_icons' ? 72 : 56);
    assert.equal(h, w);
  }
  if (category === 'C') {
    assert.equal(w, bank === 'hd2d_vfx' ? 104 : 72);
    assert.equal(h, w);
    assert.ok(Math.min(...Object.values(margins)) >= w * 0.05, relPath);
  }
  total += image.length;
}
assert.equal(total, atlasStage.totalBinaryBytes);
console.log(`[T12] ${additions.length} paired additions (A=8, B=38, C=20, UI_P1=26), 0px foot-anchor verified, ${total} B total`);
