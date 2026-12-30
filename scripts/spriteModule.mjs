import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Both builders use the same per-file cache keys. Keep relative paths in the atlas only.
export function spriteModule(root, inline) {
  const atlas = JSON.parse(readFileSync(join(root, 'src/render-stage/assets/spriteAtlasMeta.json'), 'utf8'));
  const sources = {};
  for (const [bank, entries] of Object.entries(atlas)) {
    sources[bank] = {};
    for (const [key, { relPath }] of Object.entries(entries)) {
      const bytes = readFileSync(join(root, 'public', relPath));
      sources[bank][key] = inline
        ? `data:image/webp;base64,${bytes.toString('base64')}`
        : `?v=${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}`;
    }
  }
  return `export default ${JSON.stringify(sources)};`;
}
