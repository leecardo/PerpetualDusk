// Run with PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/test_fonts.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findLocalChromiumBinary } from './v41/cdp_browser_harness.mjs';

let chromium;
if (process.env.PLAYWRIGHT_MODULE && process.env.PLAYWRIGHT_MODULE.trim().length > 0) {
  ({ chromium } = await import(pathToFileURL(path.resolve(process.env.PLAYWRIGHT_MODULE.trim())).href));
} else {
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error('Playwright runtime not found. Usage: PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/test_fonts.mjs');
    process.exit(1);
  }
}
const root = path.resolve('dist');
const server = http.createServer((req, res) => {
  const target = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0]));
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target)) {
    res.writeHead(404).end();
    return;
  }
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
  res.setHeader('Content-Type', mime[path.extname(target)] || 'application/octet-stream');
  fs.createReadStream(target).pipe(res);
});
async function expectLoaded(page, specification, text) {
  const loaded = await page.evaluate(async ({ specification, text }) => {
    const faces = await document.fonts.load(specification, text);
    return faces.length > 0 && faces.every(face => face.status === 'loaded');
  }, { specification, text });
  assert(loaded, `Font failed to load: ${specification}`);
}
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  const executablePath = process.env.CHROME_BIN || process.env.CHROMIUM_BIN ||
    (fs.existsSync(chromium.executablePath()) ? undefined : findLocalChromiumBinary());
  browser = await chromium.launch({ headless: true, executablePath, args: ['--no-proxy-server'] });
} catch (error) {
  server.close();
  throw error;
}
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto(origin);
  await page.waitForSelector('[data-camp-pri][aria-checked="true"]');
  await page.evaluate(async () => {
    for (const { dataset } of document.querySelectorAll('[data-camp-pri]')) {
      document.querySelector(`[data-camp-pri="${dataset.campPri}"]`).click();
      await new Promise(requestAnimationFrame);
    }
    await document.fonts.ready;
  });
  const serifRequests = () => page.evaluate(() => performance.getEntriesByType('resource')
    .filter(e => e.name.includes('/serif-')).map(e => new URL(e.name).pathname));
  const camp = await serifRequests();
  assert.equal(camp.length, 1, camp.join('\n'));
  assert.match(camp[0], /\/serif-camp-/);
  await expectLoaded(page, '700 16px "PD Serif SC"', '永暮装备');
  assert.ok((await serifRequests()).some(name => name.includes('/serif-rest-')));
  // Isolate typography from gameplay so each theme always exercises all three roles.
  await page.evaluate(() => {
    document.body.innerHTML = '<div class="gothic-title">永暮 Perpetual Dusk</div><div>生命 魔力 Attack</div><div class="mono-num">12345 +48.75%</div>';
    document.documentElement.dataset.uiTheme = 'hd2d_diorama';
  });
  await page.evaluate(() => document.fonts.ready);
  await expectLoaded(page, '700 16px "PD Serif SC"', '永暮');
  const initial = await page.evaluate(() => performance.getEntriesByType('resource').filter(x => x.name.includes('.woff2')).map(x => x.name));
  assert(initial.length > 0);
  assert(!initial.some(x => /pixel|press-start/.test(x)), initial.join('\n'));
  for (const theme of ['text_gothic', 'fc_8bit']) {
    await page.evaluate(theme => { document.documentElement.dataset.uiTheme = theme; }, theme);
    await page.evaluate(() => document.fonts.ready);
  }
  await expectLoaded(page, '12px "PD Pixel SC"', '永暮');
  await expectLoaded(page, '12px "PD Pixel Mono SC"', '12345');
  assert.deepEqual(errors, []);
  const files = process.argv.length > 2 ? process.argv.slice(2) : ['index.html'];
  if (process.argv.length === 2 && fs.existsSync('dist-singlefile/d2_roguelike_idle.html') &&
      !fs.readFileSync('dist-singlefile/index.html', 'utf8').includes('<script type="module"')) {
    files.push('d2_roguelike_idle.html');
  }
  for (const filename of files) {
    const html = fs.readFileSync(path.resolve('dist-singlefile', filename), 'utf8');
    assert(html.includes('data:font/woff2') || html.includes('data:application/font-woff2'));
    assert(html.includes('OPEN FONT LICENSE'), `${filename}: embedded license missing`);
    assert.ok(html.includes(fs.readFileSync('src/ui-shell/assets/fonts/serif-sc.woff2', 'base64')),
      `${filename}: expected the original unsplit Serif SC`);
    const offline = await browser.newPage();
    await offline.route('http://**/*', route => route.abort());
    await offline.route('https://**/*', route => route.abort());
    await offline.goto(pathToFileURL(path.resolve('dist-singlefile', filename)).href);
    await offline.evaluate(() => {
      document.documentElement.dataset.uiTheme = 'fc_8bit';
      document.body.innerHTML = '<div class="gothic-title">永暮 ABC</div><div>装备</div><div class="mono-num">123</div>';
    });
    await offline.evaluate(() => document.fonts.ready);
    await expectLoaded(offline, '12px "PD Pixel SC"', '装备');
    await expectLoaded(offline, '700 16px "PD Serif SC"', '永暮装备');
    await offline.close();
  }
  console.log('PASS: local fonts, lazy pixel loading, theme switch, offline single-file fonts and licenses');
} finally {
  await browser.close();
  server.close();
}
