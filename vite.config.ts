import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { spriteModule } from './scripts/spriteModule.mjs';

/**
 * Dual-Mode Sprite Asset Plugin:
 * - Default (`npm run dev` / `npm run build` for Web, PWA, Steam Tauri 2.0, iOS/Android Capacitor):
 *   Production builds add a content-derived query string to each external WebP.
 * - Single-file (`BUILD_TARGET=singlefile` / `npm run build:singlefile`):
 *   Reads `public/assets/sprites/<bank>/<key>.webp` at build time and emits inline `data:image/webp;base64,...`
 *   so `vite-plugin-singlefile` produces a 100% standalone offline `.html` file for Canvas or single-file sharing.
 */
function perpetualDuskSpritePlugin(inlineWebp: boolean, dev: boolean): Plugin {
  const virtualId = 'virtual:perpetual-dusk-inline-sprites';
  const resolvedId = '\0' + virtualId;

  return {
    name: 'perpetual-dusk-sprite-mode',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id !== resolvedId) return null;
      if (dev && !inlineWebp) return 'export default null;';
      return spriteModule(__dirname, inlineWebp);
    },
  };
}

function resolveReleaseVersion(): string {
  const envVersion = (process.env.APP_VERSION || process.env.VITE_APP_VERSION || '').trim();
  if (envVersion) return envVersion;
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'));
  return String(pkg.version || '0.0.0').trim();
}

export default defineConfig(({ command }): import('vite').UserConfig => {
  const isSingleFile = process.env.BUILD_TARGET === 'singlefile';
  const releaseVersion = resolveReleaseVersion();

  return {
    base: './',
    define: {
      __APP_RELEASE_VERSION__: JSON.stringify(releaseVersion),
    },
    esbuild: {
      jsxFactory: 'h',
      jsxFragment: 'Fragment',
      minifyIdentifiers: false,
    },
    resolve: {
      alias: {
        ...(isSingleFile ? { './serif-web.css': path.resolve(__dirname, 'src/ui-shell/styles/serif-offline.css') } : {}),
        '@core-sim': path.resolve(__dirname, 'src/core-sim'),
        '@render-stage': path.resolve(__dirname, 'src/render-stage'),
        '@storage-adapter': path.resolve(__dirname, 'src/storage-adapter'),
        '@ui-shell': path.resolve(__dirname, 'src/ui-shell'),
      },
    },
    publicDir: isSingleFile ? false : 'public',
    plugins: [
      perpetualDuskSpritePlugin(isSingleFile, command === 'serve'),
      ...(isSingleFile ? [viteSingleFile()] : []),
    ],
    build: {
      target: 'es2022',
      outDir: isSingleFile ? 'dist-singlefile' : 'dist',
      assetsInlineLimit: isSingleFile ? 100_000_000 : 0,
      cssCodeSplit: !isSingleFile,
      rollupOptions: isSingleFile
        ? {}
        : {
            output: {
              manualChunks: {
                'core-sim-data': ['./src/core-sim/data/index.ts'],
                'core-sim-engine': ['./src/core-sim/index.ts'],
                'render-stage': ['./src/render-stage/index.ts'],
                'storage-adapter': ['./src/storage-adapter/index.ts'],
                'ui-codex-reference': [
                  './src/ui-shell/controllers/v43CodexCombatAndMasteryWiki.ts',
                  './src/ui-shell/controllers/v41MainCodexController.ts',
                  './src/ui-shell/controllers/playerCatalog.ts',
                  './src/ui-shell/controllers/masteryCopy.ts',
                  './src/ui-shell/controllers/masteryNumbers.ts',
                  './src/ui-shell/controllers/skillGuide.ts',
                  './src/ui-shell/controllers/skillPointBreakdownV43.ts',
                ],
                'ui-inventory-jewels': [
                  './src/ui-shell/controllers/inventory/jewelFormatAndSearchV49.ts',
                  './src/ui-shell/controllers/inventory/jewelBoxProjectionV49.ts',
                  './src/ui-shell/controllers/inventory/listState.ts',
                ],
              },
            },
          },
    },
  };
});
