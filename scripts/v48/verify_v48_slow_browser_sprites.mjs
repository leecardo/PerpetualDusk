import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const server = await startVitePreviewServer(process.cwd(), await getFreePort());
const profile = mkdtempSync(join(tmpdir(), 'pd-images-'));
let browser;
try {
  browser = await launchChromiumCdp(profile);
  const tab = await browser.openTab(server.url);
  await tab.waitFor('window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === "ACTIVE"');
  const result = await tab.evalJs(`(async () => {
    const s = StageBridge, Native = window.Image;
    await s.preloadNanoBananaAssets();
    const raw = s.nanoBananaRaw, key = 'shadow_assassin';
    const unit = { kind: 'sorc', mastery: key, doctrine: 'C' };
    const saved = { nanoBananaRaw: raw, tier: s.tier, imgCache: s.imgCache, assetLoad: s.assetLoad,
      assetsPreloaded: s.assetsPreloaded, _failedAssetTasks: s._failedAssetTasks, _spriteRetryWorkers: s._spriteRetryWorkers };
    const failures = new Set(s.v48Stage.failedSpriteKeys);
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const until = async (check, ms, label) => {
      const end = performance.now() + ms;
      while (!check()) {
        if (performance.now() > end) throw new Error(label);
        await wait(40);
      }
    };
    const reset = (background = false) => {
      s.nanoBananaRaw = { hd2d_units: { [key]: raw.hd2d_units[key] } };
      if (background) s.nanoBananaRaw.fc8_units = { [key]: raw.fc8_units[key] };
      s.imgCache = { ...saved.imgCache, hd2d_units: {}, fc8_units: {} };
      s.tier = 'hd2d_diorama';
      s.assetsPreloaded = false;
    };
    const ready = () => !!s.imgCache.hd2d_units[key]?.img.naturalWidth;
    const checkReleased = im => {
      if (im.onload || im.onerror) throw new Error('settled sprite retains load handlers');
    };
    const failedImages = [];
    const fail = im => queueMicrotask(() => {
      failedImages.push(im);
      im.onerror(new Event('error'));
    });
    let releaseBackground, releaseOld;
    try {
      reset(true);
      const variant = 'assassin_shadow_6c';
      s.nanoBananaRaw.hd2d_units = { [variant]: raw.hd2d_units[variant] };
      s.nanoBananaRaw.fc8_units = { [variant]: raw.fc8_units[variant] };
      const requests = [];
      window.Image = class extends Native {
        set src(uri) { requests.push(uri); setTimeout(() => { super.src = uri; }, 320); }
      };
      const p = s.preloadNanoBananaAssets();
      const same = p === s.preloadNanoBananaAssets();
      s.getUnitSprite(unit, false);
      const failed = s.v48Stage.failedSpriteKeys.has('hd2d_units:' + variant);
      await p;
      checkReleased(s.imgCache.hd2d_units[variant].img);
      const slow = { same, failed, ready: !!s.imgCache.hd2d_units[variant], recovered: !!s.getUnitSprite(unit, false), requests: requests.length };

      reset(true);
      let attempts = 0, backgroundAt, done = false;
      window.Image = class extends Native {
        set src(uri) {
          if (uri.includes('fc8_units')) {
            backgroundAt = attempts;
            releaseBackground = () => { super.src = uri; };
          } else if (++attempts <= 4) fail(this);
          else super.src = uri;
        }
      };
      const loading = s.preloadNanoBananaAssets().then(() => { done = true; });
      await until(ready, 10500, 'foreground recovery blocked by pending background image');
      if (done || backgroundAt !== 3 || attempts !== 5) throw new Error('incorrect foreground/background ordering');
      releaseBackground(); releaseBackground = null;
      await loading;

      reset();
      let permanent = 0;
      window.Image = class extends Native { set src(uri) { permanent++; fail(this); } };
      await s.preloadNanoBananaAssets();
      await until(() => permanent === 6, 20000, 'missing bounded recovery rounds');
      if (s._spriteRetryTimer != null || !s._failedAssetTasks.size) throw new Error('permanent failure must wait for an event');
      window.Image = class extends Native { set src(uri) { permanent++; super.src = uri; } };
      window.dispatchEvent(new Event('online'));
      await until(ready, 2000, 'online did not recover exhausted sprite');
      failedImages.forEach(checkReleased);
      checkReleased(s.imgCache.hd2d_units[key].img);

      reset();
      let race = 0;
      window.Image = class extends Native {
        set src(uri) {
          if (++race <= 3) fail(this);
          else releaseOld = () => new Promise(resolve => {
            this.addEventListener('load', resolve, { once: true });
            super.src = uri;
          });
        }
      };
      await s.preloadNanoBananaAssets();
      if (s._spriteRetryTimer == null) throw new Error('missing recovery timer');
      s.applyThemeToDom('text_gothic');
      window.dispatchEvent(new Event('online'));
      if (s._spriteRetryTimer != null || race !== 3) throw new Error('text mode did not suspend recovery');
      s.applyThemeToDom('fc_8bit');
      window.dispatchEvent(new Event('online'));
      s.applyThemeToDom('hd2d_diorama');
      if (race !== 4 || s._spriteRetryTimer != null) throw new Error('duplicate or uncancelled recovery');
      reset();
      window.Image = Native;
      await s.preloadNanoBananaAssets();
      const current = s.imgCache.hd2d_units[key];
      await releaseOld(); releaseOld = null;
      if (!current || current !== s.imgCache.hd2d_units[key]) throw new Error('stale load replaced current sprite');

      reset();
      window.Image = class extends Native { set src(uri) { fail(this); } };
      await s.preloadNanoBananaAssets();
      if (s._spriteRetryTimer == null) throw new Error('expected scheduled retry before reset');
      reset(true);
      s.tier = 'fc_8bit';
      const order = [];
      window.Image = class extends Native { set src(uri) { order.push(uri); super.src = uri; } };
      await s.preloadNanoBananaAssets();
      if (s._spriteRetryTimer != null || s._failedAssetTasks.size || order.length !== 2 || !order[0].includes('fc8_units')) {
        throw new Error('reset did not clear retries or prioritize 8-bit');
      }
      return { slow, attempts, permanent, race };
    } finally {
      window.Image = Native;
      releaseBackground?.(); releaseOld?.().catch(() => {});
      s._cancelSpriteRetry();
      Object.assign(s, saved);
      s.v48Stage.failedSpriteKeys.clear();
      for (const id of failures) s.v48Stage.failedSpriteKeys.add(id);
    }
  })()`);
  console.log(result);
  assert.deepEqual(result, {
    slow: { same: true, failed: false, ready: true, recovered: true, requests: 2 },
    attempts: 5, permanent: 7, race: 4,
  });
  const warnings = await tab.evalJs(`(() => {
    const orig = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
      StageBridge.setLowFxMode(true, true);
      StageBridge.applyThemeToDom('fc_8bit', true);
      return document.getElementById('toastContainer').textContent;
    } finally { Storage.prototype.setItem = orig; }
  })()`);
  assert.match(warnings, /已精简特效.*无法保存/);
  assert.match(warnings, /画面已切换.*无法保存/);
  assert.deepEqual(tab.pageErrors, []);
} finally {
  await browser?.close();
  removeBrowserProfile(profile);
  await server.close();
}
