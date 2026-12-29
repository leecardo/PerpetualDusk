import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Dual-Mode Sprite Asset Plugin:
 * - Default (`npm run dev` / `npm run build` for Web, PWA, Steam Tauri 2.0, iOS/Android Capacitor):
 *   Returns `null` so `assetProvider.ts` loads native binary `./assets/sprites/<bank>/<key>.webp` files directly!
 * - Single-file (`BUILD_TARGET=singlefile` / `npm run build:singlefile`):
 *   Reads `public/assets/sprites/<bank>/<key>.webp` at build time and emits inline `data:image/webp;base64,...`
 *   so `vite-plugin-singlefile` produces a 100% standalone offline `.html` file for Canvas or single-file sharing.
 */
function perpetualDuskSpritePlugin(inlineWebp: boolean): Plugin {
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
      if (!inlineWebp) {
        return 'export default null;';
      }
      const metaPath = path.resolve(__dirname, 'src/render-stage/assets/spriteAtlasMeta.json');
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      const inlineMap: Record<string, Record<string, string>> = {};
      for (const [bank, entries] of Object.entries<any>(meta)) {
        inlineMap[bank] = {};
        for (const [key, info] of Object.entries<any>(entries)) {
          const binPath = path.resolve(__dirname, 'public', info.relPath);
          const b64 = fs.readFileSync(binPath).toString('base64');
          inlineMap[bank][key] = `data:image/webp;base64,${b64}`;
        }
      }
      return `export default ${JSON.stringify(inlineMap)};`;
    },
  };
}

function resolveReleaseVersion(): string {
  const envVersion = (process.env.APP_VERSION || process.env.VITE_APP_VERSION || '').trim();
  if (envVersion) return envVersion;
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'));
  return String(pkg.version || '0.0.0').trim();
}

export default defineConfig((): import('vite').UserConfig => {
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
        '@core-sim': path.resolve(__dirname, 'src/core-sim'),
        '@render-stage': path.resolve(__dirname, 'src/render-stage'),
        '@storage-adapter': path.resolve(__dirname, 'src/storage-adapter'),
        '@ui-shell': path.resolve(__dirname, 'src/ui-shell'),
      },
    },
    publicDir: isSingleFile ? false : 'public',
    plugins: [
      perpetualDuskSpritePlugin(isSingleFile),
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
                  './src/ui-shell/controllers/masteryNumbers.ts',
                  './src/ui-shell/controllers/skillGuide.ts',
                  './src/ui-shell/controllers/skillPointBreakdownV43.ts',
                ],
              },
            },
          },
    },
  };
});
