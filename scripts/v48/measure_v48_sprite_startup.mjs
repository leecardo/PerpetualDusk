// Run after npm run build. Fresh Chromium profile per viewport, no network or CPU throttling.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';
import { captureCoverage, coveredBytes, metrics, startMetrics } from './startupCoverage.mjs';

// npm run measure:v48-sprite-startup -- --coverage runs a separate, instrumented cold start.
const range = (startOffset, endOffset, count) => ({ startOffset, endOffset, count });
assert.equal(coveredBytes('中🙂AB文', [
  { ranges: [range(1, 3, 1)] },
  { ranges: [range(0, 6, 1), range(1, 4, 0), range(4, 5, 0)] },
]), Buffer.byteLength('中🙂文'));
assert.equal(coveredBytes('中🙂AB文', [
  { ranges: [range(1, 4, 1)] },
  { ranges: [range(0, 6, 1), range(1, 4, 0)] },
]), Buffer.byteLength('中🙂AB文'));

async function* measureStartup() {
  const transfers = () => {
    const resources = performance.getEntriesByType('resource');
    const sum = entries => ({
      count: entries.length,
      transferBytes: entries.reduce((n, e) => n + e.transferSize, 0),
      encodedBytes: entries.reduce((n, e) => n + e.encodedBodySize, 0),
      decodedBytes: entries.reduce((n, e) => n + e.decodedBodySize, 0),
    });
    const match = pattern => resources.filter(e => pattern.test(new URL(e.name).pathname));
    const fonts = match(/\.woff2$/);
    return {
      js: sum(match(/\.js$/)), sprites: sum(match(/\/assets\/sprites\//)), fonts: sum(fonts),
      fontFiles: fonts.map(e => new URL(e.name).pathname.split('/').pop()),
    };
  };
  const now = () => Math.round(performance.now());
  const until = async (check, label) => {
    while (!check()) {
      if (now() > 30000) throw new Error(`Timeout: ${label}`);
      await new Promise(requestAnimationFrame);
    }
    return now();
  };
  await until(() => window.StageBridge?.assetLoad, 'preload start');
  const s = StageBridge, cache = s.imgCache;
  const full = s.assetLoad.then(now);
  const cast = [...CAMPFIRE_8_ARC_ORDER_V4, 'campfire_prop'];
  const sceneReady = bank => cache[`${bank}_stages`][1] && cast.every(key => cache[`${bank}_units`][key]?.img);
  const actors = until(() => sceneReady('hd2d'), 'first cast').then(ms => ({ ms, attempts: s.v48Stage.textureDecodeRequests }));
  const selected = () => document.querySelector('[data-camp-pri][aria-checked="true"]')?.dataset.campPri;
  const interactiveMs = await until(() => {
    if (window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase !== 'ACTIVE') return false;
    const before = selected();
    if (!before) return false;
    const button = [...document.querySelectorAll('[data-camp-pri][aria-checked="false"]')].find(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    if (!button) return false;
    button.click();
    return selected() === button.dataset.campPri && selected() !== before;
  }, 'pioneer selection');
  // Completed requests only. Take the snapshot before switching themes.
  yield { interactiveMs, interactiveTransfers: transfers() };
  const first = await actors;
  const start = now();
  s.applyThemeToDom('fc_8bit');
  const switchMs = await until(() => s.tier === 'fc_8bit' && sceneReady('fc8'), '8-bit cast') - start;
  const fullMs = await Promise.race([full, new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Timeout: full preload')), 30000);
  })]);
  await document.fonts.ready;
  const entries = performance.getEntriesByType('resource');
  const sprites = entries.filter(e => e.name.includes('/assets/sprites/'));
  const sceneUrls = sprites.filter(e => !e.name.includes('_icons/')).map(e => e.name);
  const lastRequest = bank => {
    const units = s.nanoBananaRaw[`${bank}_units`];
    const urls = [cache[`${bank}_stages`][1].src, ...cast.map(key => new URL(units[key].uri, document.baseURI).href)];
    const ranks = urls.map(url => sceneUrls.indexOf(url) + 1);
    if (ranks.includes(0)) throw new Error(`Missing ${bank} scene request`);
    return Math.max(...ranks);
  };
  // RGBA8 surface estimate only; excludes browser eviction, GPU copies and non-cache UI images.
  const images = Object.values(cache).flatMap(group => Object.values(group).map(item => item.img || item));
  const rgbaBytes = images.reduce((sum, img) => sum + (img.naturalWidth || img.width) * (img.naturalHeight || img.height) * 4, 0);
  return { first, switchMs, fullMs, hdLast: lastRequest('hd2d'), fcLast: lastRequest('fc8'),
    fullTransfers: transfers(),
    resources: entries.length, sprites: sprites.length, attempts: s.v48Stage.textureDecodeRequests,
    cached: images.length, rgbaMiB: +(rgbaBytes / 1048576).toFixed(2), failures: [...s.v48Stage.failedSpriteKeys] };
}

const server = await startVitePreviewServer(process.cwd(), await getFreePort());
try {
  for (const viewport of [{ width: 1280, height: 800, mobile: false }, { width: 390, height: 844, mobile: true }]) {
    const profile = mkdtempSync(join(tmpdir(), 'pd-startup-'));
    let browser;
    try {
      browser = await launchChromiumCdp(profile);
      const tab = await browser.openTab('about:blank', viewport);
      const profileOnly = process.argv.includes('--coverage');
      await tab.sendCdp('Page.addScriptToEvaluateOnNewDocument', {
        source: 'performance.setResourceTimingBufferSize(3000)',
      });
      const baseline = await startMetrics(tab, profileOnly);
      await tab.navigate(server.url);
      const { value: result } = await tab.evalJs(`window.startupProbe = (${measureStartup})(); startupProbe.next()`);
      const [end, chunks] = await Promise.all([metrics(tab), profileOnly && captureCoverage(tab, server.url)]);
      result.scriptMs = Math.round((end.ScriptDuration - baseline.ScriptDuration) * 1000);
      result.heapUsedBytes = end.JSHeapUsedSize;
      assert.ok(result.scriptMs > 0 && result.heapUsedBytes > 0);
      assert.ok(result.interactiveTransfers.fontFiles.every(f => !f.startsWith('serif-rest-')),
        `Unexpected rest serif font during cold start: ${result.interactiveTransfers.fontFiles.join(', ')}`);
      if (profileOnly) {
        assert.deepEqual(tab.pageErrors, []);
        assert.equal(chunks.reduce((n, c) => n + c.bytes, 0), result.interactiveTransfers.js.decodedBytes);
        console.log(JSON.stringify({ chromium: browser.version.product, viewport, ...result, chunks }));
        continue;
      }
      Object.assign(result, (await tab.evalJs('startupProbe.next()')).value);
      console.log(JSON.stringify({ chromium: browser.version.product, viewport, ...result }));
      assert.deepEqual(tab.pageErrors, []);
      assert.deepEqual(result.failures, []);
      assert.ok(result.fullTransfers.fontFiles.some(f => f.startsWith('serif-camp-')),
        `Expected camp serif font in: ${result.fullTransfers.fontFiles.join(', ')}`);
      assert.ok(result.fullTransfers.fontFiles.every(f => !f.startsWith('serif-rest-')),
        `Unexpected rest serif font on camp screen: ${result.fullTransfers.fontFiles.join(', ')}`);
      assert.equal(result.attempts, result.cached);
      assert.equal(result.hdLast, 10, 'first batch: Act 1, fire and eight pioneers');
      assert.ok(result.fcLast <= result.hdLast + 12, '8-bit camp must fit in the first background batch');
      assert.ok(result.rgbaMiB > 0);
      await tab.evalJs(`StageBridge.applyThemeToDom('hd2d_diorama'); inpV41HeroName.value = '重载测试'; btnV41CreateFreshHero.click()`);
      await tab.waitFor('ChronicleRuntime.hasActiveCharacter()');
      const rev = await tab.evalJs('PerpetualDuskV41.session.getSession().rev');
      await tab.waitFor(`PerpetualDuskV41.session.getSession().rev > ${rev}`, 30000);
      await tab.evalJs('window.beforeReload = true');
      await tab.hardReload();
      await tab.waitFor('!window.beforeReload && window.ChronicleRuntime?.hasActiveCharacter() && !!window.StageBridge?.assetLoad', 20000);
      const order = await tab.evalJs(`(async () => {
        await StageBridge.assetLoad;
        const urls = performance.getEntriesByType('resource').map(e => e.name);
        const rank = meta => urls.indexOf(new URL(meta.uri, document.baseURI).href);
        const raw = StageBridge.nanoBananaRaw;
        const active = [...Object.values(raw.hd2d_units), ...Object.values(raw.hd2d_vfx)].map(rank);
        return { missing: active.includes(-1), last: Math.max(...active), alternate: rank(raw.fc8_units.campfire_prop) };
      })()`);
      assert.ok(!order.missing && order.last < order.alternate, `battle reload order: ${JSON.stringify(order)}`);
      assert.deepEqual(tab.pageErrors, []);
    } finally {
      await browser?.close();
      removeBrowserProfile(profile);
    }
  }
} finally {
  await server.close();
}
