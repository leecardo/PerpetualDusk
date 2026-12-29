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
    const s = StageBridge;
    await s.preloadNanoBananaAssets();
    const key = 'assassin_shadow_6c';
    const unit = { kind: 'sorc', mastery: 'shadow_assassin', doctrine: 'C' };
    const raw = s.nanoBananaRaw;
    s.nanoBananaRaw = { hd2d_units: { [key]: raw.hd2d_units[key] }, fc8_units: { [key]: raw.fc8_units[key] } };
    s.tier = 'hd2d_diorama';
    delete s.imgCache.hd2d_units[key];
    delete s.imgCache.fc8_units[key];
    s.assetsPreloaded = false;
    s.v48Stage.failedSpriteKeys.clear();
    const Native = Image;
    const requests = [];
    window.Image = class extends Native {
      set src(uri) { requests.push(uri); setTimeout(() => { super.src = uri; }, 320); }
    };
    const p = s.preloadNanoBananaAssets();
    const same = p === s.preloadNanoBananaAssets();
    s.getUnitSprite(unit, false);
    const failed = s.v48Stage.failedSpriteKeys.has('hd2d_units:' + key);
    await p;
    const ready = !!s.imgCache.hd2d_units[key];
    await new Promise(resolve => setTimeout(resolve, 400));
    return { same, failed, ready, recovered: !!s.getUnitSprite(unit, false), requests: requests.length };
  })()`);
  console.log(result);
  assert.deepEqual(result, { same: true, failed: false, ready: true, recovered: true, requests: 2 });
  assert.deepEqual(tab.pageErrors, []);
} finally {
  await browser?.close();
  removeBrowserProfile(profile);
  await server.close();
}
