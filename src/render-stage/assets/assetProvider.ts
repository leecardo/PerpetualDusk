/**
 * Dual-Target Sprite Asset Provider (`src/render-stage/assets/assetProvider.ts`):
 * - In `npm run dev` / `npm run build` (Web / PWA / Tauri 2.0 / Capacitor): resolves directly to native binary
 *   `./assets/sprites/<bank>/<key>.webp` URLs (0 bytes of Base64 in JS bundle, async GPU texture decode!).
 * - In `npm run build:singlefile`: automatically uses compile-time `virtual:perpetual-dusk-inline-sprites`
 *   Base64 map so the single standalone `.html` works 100% offline in sandboxed Canvas / file://.
 */
import atlasMetaJson from './spriteAtlasMeta.json';
import inlineSprites from 'virtual:perpetual-dusk-inline-sprites';
import type { SpriteAtlasManifest } from '../types';

export const SPRITE_ATLAS_META = atlasMetaJson as SpriteAtlasManifest;

export function createRuntimeNanoBananaBank(assetBasePrefix = './'): Record<string, Record<string, any>> {
  const result: Record<string, Record<string, any>> = {};
  const inlineMap = (inlineSprites || null) as Record<string, Record<string, string>> | null;

  for (const [bank, entries] of Object.entries(SPRITE_ATLAS_META)) {
    result[bank] = {};
    for (const [key, meta] of Object.entries(entries)) {
      const uri = inlineMap?.[bank]?.[key] || `${assetBasePrefix}${meta.relPath}`;
      if (meta.isStage) {
        result[bank][key] = uri;
      } else {
        result[bank][key] = { uri, w: meta.w, h: meta.h };
      }
    }
  }
  return result;
}
