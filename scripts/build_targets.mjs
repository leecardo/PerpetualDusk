#!/usr/bin/env node
/**
 * Standalone Dual-Target Compiler (`scripts/build_targets.mjs`)
 * Compiles the 4-layer TypeScript + Preact TSX source (`src/main.ts` + `src/ui-shell/components/*.tsx`):
 *   --target=web         -> Standard multi-file `dist/` with split JS/CSS + 190 native binary `.webp` files (0 Base64 bloat!)
 *   --target=singlefile  -> Single standalone `dist-singlefile/d2_roguelike_idle.html` (with SSR `<AppShell />` + inlined WebP)
 *   --target=all         -> Builds BOTH targets!
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild', '/app/node_modules/esbuild']) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not found. Run `npm install` first.');
}

const esbuild = loadEsbuild();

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

async function buildStandardWebTarget() {
  const distDir = path.join(ROOT, 'dist');
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });

  // Copy public/ (manifest + 190 native binary .webp assets)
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
    plugins: [makeSpritePlugin(false)],
  });

  const webIndexHtml = `<!DOCTYPE html>
<html lang="zh-CN" data-ui-theme="hd2d_diorama">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>庇护所编年史：哥特奇幻肉鸽放置纪元</title>
  <link rel="manifest" href="./manifest.webmanifest" />
  <script src="https://cdn.tailwindcss.com/3.4.17"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Cormorant+Garamond:wght@600;700&family=JetBrains+Mono:wght@400;600;700&family=LXGW+WenKai:wght@400;700&family=Noto+Sans+Mono+CJK+SC:wght@400;700&family=Noto+Serif+SC:wght@600;700;900&family=Press+Start+2P&display=swap" rel="stylesheet" />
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
  console.log(`[Build:Web] Built multi-file dist/ -> assets/app.js (${jsSizeKb} KB, 0 Base64!) + assets/app.css (${cssSizeKb} KB) + 190 binary .webp files`);
}

async function buildSingleFileTarget() {
  const outDir = path.join(ROOT, 'dist-singlefile');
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
  <title>庇护所编年史：哥特奇幻肉鸽放置纪元</title>
  <script src="https://cdn.tailwindcss.com/3.4.17"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Cormorant+Garamond:wght@600;700&family=JetBrains+Mono:wght@400;600;700&family=LXGW+WenKai:wght@400;700&family=Noto+Sans+Mono+CJK+SC:wght@400;700&family=Noto+Serif+SC:wght@600;700;900&family=Press+Start+2P&display=swap" rel="stylesheet" />
  <style>
${cssFile ? cssFile.text : ''}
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
  fs.mkdirSync(path.join(ROOT, 'prototype'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'prototype/d2_roguelike_idle.html'), singleHtml, 'utf8');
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
