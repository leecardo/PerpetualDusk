import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { additions, atlasStage } from '../v48/atlasStage.mjs';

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
assert.equal(rows.length, atlasStage.totalSprites);
assert.equal(manifest.totalSprites, rows.length);
assert.equal(manifest.totalBinaryBytes, atlasStage.totalBinaryBytes);
const added = new Set(additions.map(row => row.relPath));

for (const dir of ['public', 'dist', 'dist-singlefile', 'prototype']) {
  const base = join(root, dir);
  if (dir !== 'public' && !existsSync(base)) continue;
  const files = readdirSync(base, { recursive: true }).map(p => p.split(sep).join('/'));
  assert.deepEqual(files.filter(p => /(^|\/)preview_.*\.png$/i.test(p)), [], dir);
  if (dir !== 'public' && dir !== 'dist') continue;
  assert.deepEqual(files.filter(p => /\.webp$/i.test(p)).sort(), rows.map(r => r.relPath));
  const hash = createHash('sha256');
  const legacy = createHash('sha256');
  let total = 0;
  for (const { relPath, w, h, bytes, isStage } of rows) {
    const image = readFileSync(join(base, relPath));
    assert.equal(image.length, bytes, relPath);
    total += image.length;
    const descriptor = JSON.stringify([relPath, w, h, bytes, isStage]);
    hash.update(descriptor).update(image);
    if (!added.has(relPath)) legacy.update(descriptor).update(image);
  }
  assert.equal(total, manifest.totalBinaryBytes);
  assert.equal(legacy.digest('hex'), 'd7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5', dir);
  assert.equal(hash.digest('hex'), atlasStage.atlasIntegritySha256, dir);
  console.log(`M01 ${dir}: ${rows.length} WebP, ${total} B`);
}
