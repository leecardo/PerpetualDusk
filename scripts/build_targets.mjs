#!/usr/bin/env node
/**
 * Standalone Dual-Target Compiler (`scripts/build_targets.mjs`)
 * Compiles the 4-layer TypeScript + Preact TSX source (`src/main.ts` + `src/ui-shell/components/*.tsx`):
 *   --target=web         -> Standard multi-file `dist/` with split JS/CSS + dynamic `spriteAtlasMeta.json` `.webp` files (0 Base64 bloat!)
 *   --target=singlefile  -> Single standalone `dist-singlefile/d2_roguelike_idle.html` (with SSR `<AppShell />` + inlined WebP)
 *   --target=all         -> Builds BOTH targets!
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);
function countAtlasWebpEntries() {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/render-stage/assets/spriteAtlasMeta.json'), 'utf8'));
  return Object.values(meta).reduce((sum, bank) => sum + Object.keys(bank || {}).length, 0);
}

async function compileTailwind(css, from) {
  return (await postcss([tailwindcss(path.join(ROOT, 'tailwind.config.cjs'))]).process(css, { from })).css;
}

function loadEsbuild() {
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild', '/app/node_modules/esbuild']) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not found. Run `npm install` first.');
}

const esbuild = loadEsbuild();

function resolveReleaseVersion() {
  const envVersion = (process.env.APP_VERSION || process.env.VITE_APP_VERSION || '').trim();
  if (envVersion) return envVersion;
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  return String(pkg.version || '0.0.0').trim();
}

const RELEASE_DEFINE = {
  __APP_RELEASE_VERSION__: JSON.stringify(resolveReleaseVersion()),
};

function makeSpritePlugin(inlineWebp) {
  return {
    name: 'perpetual-dusk-sprites',
    setup(build) {
      build.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({
        path: 'virtual:perpetual-dusk-inline-sprites',
        namespace: 'pd-sprites',
      }));
      build.onLoad({ filter: /.*/, namespace: 'pd-sprites' }, () => {
        if (!inlineWebp) {
          return { contents: 'export default null;', loader: 'js' };
        }
        const meta = JSON.parse(
          fs.readFileSync(path.join(ROOT, 'src/render-stage/assets/spriteAtlasMeta.json'), 'utf8')
        );
        const inlineMap = {};
        for (const [bank, entries] of Object.entries(meta)) {
          inlineMap[bank] = {};
          for (const [key, info] of Object.entries(entries)) {
            const bin = fs.readFileSync(path.join(ROOT, 'public', info.relPath));
            inlineMap[bank][key] = `data:image/webp;base64,${bin.toString('base64')}`;
          }
        }
        return { contents: `export default ${JSON.stringify(inlineMap)};`, loader: 'js' };
      });
    },
  };
}

async function renderSsrAppShellHtml() {
  const ssrBuild = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/ui-shell/components/AppShell.tsx')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsxFactory: 'h',
    jsxFragment: 'Fragment',
    define: RELEASE_DEFINE,
  });
  const ssrJsxRuntime = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/ui-shell/jsx-runtime.ts')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
  });
  const modApp = { exports: {} };
  const modJsx = { exports: {} };
  vm.runInNewContext(ssrJsxRuntime.outputFiles[0].text, { module: modJsx, exports: modJsx.exports });
  vm.runInNewContext(ssrBuild.outputFiles[0].text, { module: modApp, exports: modApp.exports });
  const { h, renderToString } = modJsx.exports;
  const { AppShell } = modApp.exports;
  return renderToString(h(AppShell, {}));
}

function copyDirRecursive(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, entry.name);
    const d = path.join(dstDir, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

const customOutDirArg = process.argv.find((a) => a.startsWith('--out-dir='));
const CUSTOM_OUT_DIR = customOutDirArg ? path.resolve(ROOT, customOutDirArg.slice('--out-dir='.length)) : null;

async function buildStandardWebTarget() {
  const distDir = CUSTOM_OUT_DIR ?? path.join(ROOT, 'dist');
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });

  // Copy public/ (manifest + native binary .webp assets)
  copyDirRecursive(path.join(ROOT, 'public'), distDir);

  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/main.ts')],
    bundle: true,
    outdir: path.join(distDir, 'assets'),
    entryNames: 'app',
    format: 'esm',
    target: 'es2022',
    jsxFactory: 'h',
    jsxFragment: 'Fragment',
    define: RELEASE_DEFINE,
    loader: { '.woff2': 'file' },
    plugins: [makeSpritePlugin(false)],
  });

  const cssPath = path.join(distDir, 'assets/app.css');
  fs.writeFileSync(cssPath, await compileTailwind(fs.readFileSync(cssPath, 'utf8'), cssPath));
  const webIndexHtml = `<!DOCTYPE html>
<html lang="zh-CN" data-ui-theme="hd2d_diorama">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>永暮（PerpetualDusk）：哥特奇幻肉鸽放置纪元</title>
  <link rel="icon" type="image/x-icon" href="data:image/x-icon;base64,AAABAAEAEBAAAAEAIABoBAAAFgAAACgAAAAQAAAAIAAAAAEAIAAAAAAAQAQAAAAAAAAAAAAAAAAAAAAAAAAOERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/wZ32f8Gd9n/BnfZ/xQYHv8UGB7/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/yS/+/8kv/v/BnfZ/wZ32f8Gd9n/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8Gd9n/BnfZ/yS/+/8kv/v/JL/7/yS/+/8Gd9n/BnfZ/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8Gd9n/BnfZ/yS/+/8kv/v/JL/7/yS/+/8kv/v/JL/7/wZ32f8Gd9n/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/BnfZ/wZ32f8kv/v/JL/7/yS/+/8kv/v/JL/7/yS/+/8Gd9n/BnfZ/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8Gd9n/BnfZ/yS/+/8kv/v/JL/7/yS/+/8Gd9n/BnfZ/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8UGB7/BnfZ/wZ32f8Gd9n/JL/7/yS/+/8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/FBge/xQYHv8Gd9n/BnfZ/wZ32f8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8UGB7/FBge/xQYHv8Gd9n/BnfZ/wZ32f8Gd9n/FBge/xQYHv8UGB7/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="./assets/app.css" />
</head>
<body class="min-h-screen flex flex-col selection:bg-amber-900/60 selection:text-amber-100">
  <div id="app" class="min-h-screen flex flex-col"></div>
  <script type="module" src="./assets/app.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(distDir, 'index.html'), webIndexHtml, 'utf8');
  const jsSizeKb = (fs.statSync(path.join(distDir, 'assets/app.js')).size / 1024).toFixed(1);
  const cssSizeKb = (fs.statSync(path.join(distDir, 'assets/app.css')).size / 1024).toFixed(1);
  const webpCount = countAtlasWebpEntries();
  console.log(`[Build:Web] Built multi-file dist/ -> assets/app.js (${jsSizeKb} KB, 0 Base64!) + assets/app.css (${cssSizeKb} KB) + ${webpCount} binary .webp files`);
}

async function buildSingleFileTarget() {
  const outDir = CUSTOM_OUT_DIR ?? path.join(ROOT, 'dist-singlefile');
  fs.mkdirSync(outDir, { recursive: true });

  const ssrBodyHtml = await renderSsrAppShellHtml();
  const res = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/main.ts')],
    bundle: true,
    write: false,
    outdir: outDir,
    entryNames: 'bundle',
    format: 'iife',
    target: 'es2022',
    jsxFactory: 'h',
    jsxFragment: 'Fragment',
    define: RELEASE_DEFINE,
    loader: { '.woff2': 'dataurl' },
    plugins: [makeSpritePlugin(true)],
  });

  const jsFile = res.outputFiles.find(f => f.path.endsWith('.js'));
  const cssFile = res.outputFiles.find(f => f.path.endsWith('.css'));
  // Protect "</script>" if any inside string literals
  const safeJs = jsFile.text.replace(/<\/script>/gi, '<\\/script>');

  const singleHtml = `<!DOCTYPE html>
<html lang="zh-CN" data-ui-theme="hd2d_diorama">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>永暮（PerpetualDusk）：哥特奇幻肉鸽放置纪元</title>
  <link rel="icon" type="image/x-icon" href="data:image/x-icon;base64,AAABAAEAEBAAAAEAIABoBAAAFgAAACgAAAAQAAAAIAAAAAEAIAAAAAAAQAQAAAAAAAAAAAAAAAAAAAAAAAAOERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/wZ32f8Gd9n/BnfZ/xQYHv8UGB7/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/yS/+/8kv/v/BnfZ/wZ32f8Gd9n/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8Gd9n/BnfZ/yS/+/8kv/v/JL/7/yS/+/8Gd9n/BnfZ/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8Gd9n/BnfZ/yS/+/8kv/v/JL/7/yS/+/8kv/v/JL/7/wZ32f8Gd9n/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/BnfZ/wZ32f8kv/v/JL/7/yS/+/8kv/v/JL/7/yS/+/8Gd9n/BnfZ/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8Gd9n/BnfZ/yS/+/8kv/v/JL/7/yS/+/8Gd9n/BnfZ/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8UGB7/BnfZ/wZ32f8Gd9n/JL/7/yS/+/8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/FBge/xQYHv8Gd9n/BnfZ/wZ32f8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/BnfZ/wZ32f8UGB7/FBge/xQYHv8UGB7/FBge/w4RFP8OERT/FBge/xQYHv8UGB7/FBge/xQYHv8Gd9n/BnfZ/wZ32f8Gd9n/FBge/xQYHv8UGB7/FBge/xQYHv8OERT/DhEU/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/wZ32f8Gd9n/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/DhEU/w4RFP8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/xQYHv8UGB7/FBge/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/DhEU/w4RFP8OERT/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==" />
  <style>
${cssFile ? await compileTailwind(cssFile.text, path.join(ROOT, 'src/ui-shell/styles/gothicTheme.css')) : ''}
  </style>
</head>
<body class="min-h-screen flex flex-col selection:bg-amber-900/60 selection:text-amber-100">
  <div id="app" class="min-h-screen flex flex-col">
${ssrBodyHtml}
  </div>
  <script>
${safeJs}
  </script>
</body>
</html>
`;

  const outPath = path.join(outDir, 'd2_roguelike_idle.html');
  fs.writeFileSync(outPath, singleHtml, 'utf8');
  fs.writeFileSync(path.join(outDir, 'index.html'), singleHtml, 'utf8');
  if (!CUSTOM_OUT_DIR) {
    fs.mkdirSync(path.join(ROOT, 'prototype'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'prototype/d2_roguelike_idle.html'), singleHtml, 'utf8');
  }
  console.log(`[Build:SingleFile] Built standalone HTML -> ${outPath} (${(singleHtml.length / (1024 * 1024)).toFixed(2)} MB)`);
}

const arg = process.argv.find(a => a.startsWith('--target=')) || '--target=all';
const target = arg.split('=')[1];

if (target === 'web' || target === 'all') {
  await buildStandardWebTarget();
}
if (target === 'singlefile' || target === 'all') {
  await buildSingleFileTarget();
}
