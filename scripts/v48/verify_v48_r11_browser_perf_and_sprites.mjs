import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

async function startSingleFileServer(cwd, port) {
  const html = readFileSync(join(cwd, 'dist-singlefile/index.html'));
  const srv = createServer((_req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${port}/`, close: () => new Promise((r) => srv.close(r)) };
}

async function measureWebPerfAndThemeCycle(tab) {
  await tab.evalJs(`inpV41HeroName.value = 'R11Perf'; btnV41CreateFreshHero.click()`);
  await tab.waitFor(`PerpetualDuskV41.session.getSession()?.heroMeta?.heroName === 'R11Perf'`);
  const perf = await tab.evalJs(`(async () => {
    Game.paused = true;
    await waitForV41SettlementDrainV4();
    await StageBridge.preloadNanoBananaAssets();
    const v41 = PerpetualDuskV41.session, s0 = v41.getSession();
    await v41.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: s0.claimWatermark + 1,
      areaLevel: 65, goldGain: 25000, dustGain: 80, shardGain: 10, emberGain: 0, rollEquipmentDrop: false });
    await v41.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: v41.getSession().rev, baseId: 'v41_base_27_gloves_norm', guaranteedOpenSockets: 0 });
    const s = v41.getSession();
    const baseItem = s.inventory[0] || Object.values(s.equippedBySlot).find(Boolean);
    s.stash = Array.from({ length: 500 }, (_, i) => ({ ...baseItem, itemUid: 'r11_item_' + i, locked: i < 5 }));
    document.querySelector('[data-tab="inventory"]')?.click();
    renderAll();
    await new Promise((r) => setTimeout(r, 80));
    const mapEl = document.getElementById('roguelikeMapGrid'), mapBefore = mapEl ? mapEl.firstElementChild : null;
    const samples = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      renderAll({ passiveBackgroundTick: true });
      samples.push(performance.now() - t0);
    }
    const satchel = document.getElementById('dualSatchelPreview');
    const mutations = new MutationObserver(() => {});
    mutations.observe(satchel, { childList: true, subtree: true });
    dagKeystoneBadge.textContent = currentZoneMod.textContent = 'stale';
    renderAll();
    const mapStableOnInv = !!mapEl && mapEl.firstElementChild === mapBefore && !mutations.takeRecords().length
      && dagKeystoneBadge.textContent !== 'stale' && currentZoneMod.textContent !== 'stale';
    mutations.disconnect();
    const domBefore = document.getElementsByTagName('*').length;
    for (let i = 0; i < 5; i++) {
      StageBridge.applyThemeToDom('hd2d_diorama', false);
      StageBridge.playNarrativeScroll('R11', '这是一段测试打字机定时器清理的剧情文本');
      StageBridge.applyThemeToDom('fc_8bit', false);
      StageBridge.applyThemeToDom('text_gothic', false);
    }
    const timerLeaked = Boolean(StageBridge.narrativeTimerId);
    const domAfter = document.getElementsByTagName('*').length;
    StageBridge.applyThemeToDom('hd2d_diorama', false);
    samples.sort((a, b) => a - b);
    return {
      p50: Number(samples[Math.floor(samples.length * 0.5)].toFixed(2)),
      p95: Number(samples[Math.floor(samples.length * 0.95)].toFixed(2)),
      longFramesOver50ms: samples.filter((x) => x > 50).length,
      mapStableOnInv, timerLeaked, domDelta: domAfter - domBefore,
    };
  })()`);
  assert.equal(perf.mapStableOnInv, true);
  assert.equal(perf.timerLeaked, false);
  assert.ok(Math.abs(perf.domDelta) <= 20);
  assert.ok(perf.p95 < 50);
  return perf;
}

async function verifySpriteFaultRecovery(tab) {
  const spriteRes = await tab.evalJs(`(async () => {
    const s = StageBridge, raw = s.nanoBananaRaw;
    const kOk = 'assassin_shadow_6c', kMissing = 'r11_missing_unit', kOffline = 'r11_offline_unit';
    const realMeta = raw.hd2d_units[kOk];
    s.nanoBananaRaw = {
      hd2d_stages: { '1': raw.hd2d_stages['1'] },
      hd2d_units: {
        [kOk]: realMeta,
        [kMissing]: { uri: './assets/sprites/hd2d_units/__nonexistent_r11__.webp', w: 64, h: 64 },
        [kOffline]: { uri: realMeta.uri + '&r11offline=1', w: realMeta.w, h: realMeta.h },
      },
    };
    s.tier = 'hd2d_diorama';
    delete s.imgCache.hd2d_units[kOk]; delete s.imgCache.hd2d_units[kMissing]; delete s.imgCache.hd2d_units[kOffline];
    s.assetsPreloaded = false;
    const Native = Image, counts = { ok: 0, missing: 0, offline: 0 };
    let networkOnline = false;
    window.Image = class extends Native {
      set src(uri) {
        if (String(uri).includes('__nonexistent_r11__')) { counts.missing++; setTimeout(() => this.onerror?.(new Event('error')), 10); }
        else if (String(uri).includes('r11offline=1')) {
          counts.offline++;
          if (!networkOnline) setTimeout(() => this.onerror?.(new Event('error')), 10); else super.src = realMeta.uri;
        } else if (String(uri).includes(kOk)) {
          counts.ok++;
          if (counts.ok === 1) setTimeout(() => this.onerror?.(new Event('error')), 10); else super.src = uri;
        } else super.src = uri;
      }
    };
    try {
      await s.preloadNanoBananaAssets();
      const transientRecovered = Boolean(s.imgCache.hd2d_units[kOk]);
      const missingFailed = s.v48Stage.failedSpriteKeys.has('hd2d_units:' + kMissing);
      const missingAttemptsBeforeOnline = counts.missing;
      const offlineFailedBefore = s.v48Stage.failedSpriteKeys.has('hd2d_units:' + kOffline);
      networkOnline = true;
      window.dispatchEvent(new Event('online'));
      await new Promise((r) => setTimeout(r, 250));
      const offlineRecovered = Boolean(s.imgCache.hd2d_units[kOffline]) && !s.v48Stage.failedSpriteKeys.has('hd2d_units:' + kOffline);
      const attempts = counts.missing;
      s.applyThemeToDom('text_gothic', false);
      s.applyThemeToDom('fc_8bit', false);
      await new Promise(r => setTimeout(r, 100));
      if (counts.missing !== attempts + 1) throw new Error('theme switch did not retry failed sprite');
      return {
        transientRecovered, transientAttempts: counts.ok, missingFailed,
        missingAttemptsBeforeOnline, missingAttemptsAfterOnline: attempts, offlineFailedBefore, offlineRecovered,
      };
    } finally { window.Image = Native; }
  })()`);
  assert.equal(spriteRes.transientRecovered, true);
  assert.equal(spriteRes.transientAttempts, 2);
  assert.equal(spriteRes.missingFailed, true);
  assert.equal(spriteRes.missingAttemptsBeforeOnline, 3);
  assert.equal(spriteRes.missingAttemptsAfterOnline, 4);
  assert.equal(spriteRes.offlineFailedBefore, true);
  assert.equal(spriteRes.offlineRecovered, true);
  return spriteRes;
}

async function runWebPerfAndSpriteRecovery(url) {
  const profile = mkdtempSync(join(tmpdir(), 'pd-r11-web-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url);
    await tab.waitFor('window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === "ACTIVE"');
    const ready = `window.StageBridge && StageBridge.imgCache.hd2d_stages['1'] &&
      Object.keys(StageBridge.imgCache.hd2d_units).length === Object.keys(StageBridge.nanoBananaRaw.hd2d_units).length`;
    await tab.waitFor(ready);
    const urls = await tab.evalJs(`Object.values(StageBridge.nanoBananaRaw).flatMap(bank => Object.values(bank).map(item => item.uri || item))`);
    const atlas = JSON.parse(readFileSync('src/render-stage/assets/spriteAtlasMeta.json', 'utf8'));
    const expected = Object.values(atlas).flatMap(bank => Object.values(bank).map(({ relPath }) => {
      const hash = createHash('sha256').update(readFileSync(join('dist', relPath))).digest('hex').slice(0, 16);
      return `./${relPath}?v=${hash}`;
    }));
    assert.deepEqual(urls.sort(), expected.sort());
    const before = await tab.evalJs('performance.timeOrigin');
    await tab.hardReload();
    await tab.waitFor(`performance.timeOrigin !== ${before} && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === 'ACTIVE' && ${ready}`);
    const perf = await measureWebPerfAndThemeCycle(tab);
    const spriteRes = await verifySpriteFaultRecovery(tab);
    assert.deepEqual(tab.pageErrors, []);
    return { perf, spriteRes };
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

async function runSingleFileBootCheck(url) {
  const profile = mkdtempSync(join(tmpdir(), 'pd-r11-sf-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url);
    await tab.waitFor('window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === "ACTIVE"');
    const sf = await tab.evalJs(`(async () => {
      await StageBridge.preloadNanoBananaAssets();
      return {
        failedCount: StageBridge.v48Stage.failedSpriteKeys.size,
        stage1Ready: Boolean(StageBridge.imgCache.hd2d_stages['1']),
        unitCount: Object.keys(StageBridge.imgCache.hd2d_units).length,
      };
    })()`);
    assert.equal(sf.failedCount, 0);
    assert.equal(sf.stage1Ready, true);
    assert.ok(sf.unitCount >= 10);
    assert.deepEqual(tab.pageErrors, []);
    return sf;
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

const webSrv = await startVitePreviewServer(process.cwd(), await getFreePort());
const sfSrv = await startSingleFileServer(process.cwd(), await getFreePort());
try {
  const web = await runWebPerfAndSpriteRecovery(webSrv.url);
  const singlefile = await runSingleFileBootCheck(sfSrv.url);
  console.log('PASS: R11 browser performance and sprites', JSON.stringify({ web, singlefile }));
} finally {
  await webSrv.close();
  await sfSrv.close();
}
