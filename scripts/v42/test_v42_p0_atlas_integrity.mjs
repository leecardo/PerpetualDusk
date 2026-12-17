import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const banks = json('src/render-stage/assets/spriteAtlasMeta.json');
const manifest = json('public/assets/atlas-manifest.json');
assert.deepEqual(manifest.banks, banks);
assert.equal(manifest.engineVersion, 'v4.2.0-assets');
assert.equal(Object.keys(banks).length, 8);
const rows = [];
for (const [bank, entries] of Object.entries(banks)) {
  for (const [key, info] of Object.entries(entries)) {
    assert.equal(info.relPath, `assets/sprites/${bank}/${key}.webp`);
    rows.push(info);
  }
}
rows.sort((a, b) => a.relPath < b.relPath ? -1 : 1);
assert.equal(rows.length, 564);
assert.equal(manifest.totalSprites, rows.length);
assert.equal(manifest.totalBinaryBytes, 2977980);

for (const dir of ['public', 'dist', 'dist-singlefile', 'prototype']) {
  const base = join(root, dir);
  if (dir !== 'public' && !existsSync(base)) continue;
  const files = readdirSync(base, { recursive: true }).map(p => p.split(sep).join('/'));
  assert.deepEqual(files.filter(p => /(^|\/)preview_.*\.png$/i.test(p)), [], dir);
  if (dir !== 'public' && dir !== 'dist') continue;
  assert.deepEqual(files.filter(p => /\.webp$/i.test(p)).sort(), rows.map(r => r.relPath));
  const hash = createHash('sha256');
  let total = 0;
  for (const { relPath, w, h, bytes, isStage } of rows) {
    const image = readFileSync(join(base, relPath));
    assert.equal(image.length, bytes, relPath);
    total += image.length;
    hash.update(JSON.stringify([relPath, w, h, bytes, isStage])).update(image);
  }
  assert.equal(total, manifest.totalBinaryBytes);
  // a491025: 500 unchanged entries from ad7c04d plus the 64 approved WebPs.
  assert.equal(hash.digest('hex'), '2072a33a081b75cf574aa2c32786bf1b4f7d6359ca8cd968b1f30057a2d29b4f', dir);
  console.log(`M01 ${dir}: ${rows.length} WebP, ${total} B`);
}
