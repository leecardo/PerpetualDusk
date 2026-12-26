import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { additions, atlasStage } from './atlasStage.mjs';
import banks from '../../src/render-stage/assets/spriteAtlasMeta.json' with { type: 'json' };

const paths = new Set(additions.map(row => row.relPath));
assert.equal(paths.size, additions.length);
assert.equal(paths.size + 680, atlasStage.totalSprites);
assert.equal(additions.filter(row => row.category === 'A').length, 8);
assert.equal(additions.filter(row => row.category === 'C').length, 20);
assert.equal(additions.filter(row => row.category === 'B').length, 24);
let total = 3499976;
for (const row of additions) {
  const { bank, key, relPath, w, h, bytes, sha256, margins, category } = row;
  assert.equal(relPath, `assets/sprites/${bank}/${key}.webp`);
  const peer = bank.startsWith('hd2d_') ? bank.replace('hd2d_', 'fc8_') : bank.replace('fc8_', 'hd2d_');
  assert.ok(paths.has(`assets/sprites/${peer}/${key}.webp`), relPath);
  assert.deepEqual(banks[bank][key], { relPath, w, h, bytes, isStage: false });
  const image = readFileSync(new URL(`../../public/${relPath}`, import.meta.url));
  assert.equal(image.length, bytes);
  assert.equal(createHash('sha256').update(image).digest('hex'), sha256, relPath);
  assert.equal(image.toString('ascii', 12, 16), 'VP8L');
  assert.ok(image.readUInt32LE(21) & (1 << 28), `Expected transparency: ${relPath}`);
  if (category === 'B') {
    const base = banks[bank][row.baseKey];
    assert.deepEqual([w, h], [base.w, base.h], relPath);
    assert.equal(row.fallback, row.baseKey);
    assert.deepEqual(row.footOffsetPx, { dx: 0, dy: 0 });
    assert.equal(row.anchor.y, h - 1 - margins.bottom);
  }
  if (category === 'C') {
    assert.equal(w, bank === 'hd2d_vfx' ? 104 : 72);
    assert.equal(h, w);
    assert.ok(Math.min(...Object.values(margins)) >= w * 0.05, relPath);
  }
  total += image.length;
}
assert.equal(total, atlasStage.totalBinaryBytes);
console.log(`[T12] ${additions.length} paired additions, ${total} B total`);
