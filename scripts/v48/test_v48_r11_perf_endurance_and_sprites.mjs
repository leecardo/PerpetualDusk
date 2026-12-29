import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

async function startSingleFileServer(cwd, port) {
  const html = readFileSync(join(cwd, 'dist-singlefile/index.html'));
  const srv = createServer((_req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${port}/`, close: () => new Promise((r) => srv.close(r)) };
}

function runLongIdleKernelEndurance() {
  const { api: m, cleanup } = loadCoreSimBundleV43();
  try {
    const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === '6A');
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: pm.classId, primaryMasteryId: '6A',
      primaryPoints: { P: 20, Q: 20, T: 15, U: 15 }, branchChoice: 'R',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 120, dex: 180, vit: 180, ene: 120 }, activeSlotReplacements: [],
    };
    const mkWorld = (seed) => m.createInitialBattleWorldV4({
      build, rng: m.createRngStreamsV4(seed),
      enemies: Array.from({ length: 4 }, (_, i) => ({
        id: `e_${i}`, name: `Mob${i}`, level: 85, x: 4 + i * 1.4, y: 0,
        life: 6000, maxLife: 6000, resistances: [20, 20, 20, 20, 20, 20],
        isElite: i === 0, isBoss: false, ailments: [], deathSettled: false,
      })),
    });
    const w = mkWorld(481101);
    let maxLedger = 0, maxContention = 0, maxProj = 0, maxBatches = 0, maxPersist = 0;
    const t0 = performance.now();
    for (let wave = 0; wave < 360; wave++) {
      for (const e of w.enemies) { e.life = e.maxLife; e.ailments = []; }
      w.hero.life = w.hero.maxLife;
      w.hero.mana = w.hero.maxMana;
      for (let f = 0; f < 200; f++) m.stepFrameV4(w, { emitStageProjection: false });
      maxLedger = Math.max(maxLedger, w.resourceLedger.length);
      maxContention = Math.max(maxContention, w.contentionHistory.length);
      maxProj = Math.max(maxProj, w.projectiles.length);
      maxBatches = Math.max(maxBatches, Object.keys(w.projectileBatches).length);
      maxPersist = Math.max(maxPersist, w.persistentObjects.length);
    }
    const ms = Math.round(performance.now() - t0);
    assert.ok(maxLedger <= 64 && maxContention <= 128 && maxBatches <= 64 && maxPersist <= 32);
    const d1 = mkWorld(481102), d2 = mkWorld(481102);
    for (let f = 0; f < 300; f++) {
      m.stepFrameV4(d1, { emitStageProjection: false });
      m.stepFrameV4(d2, { emitStageProjection: false });
    }
    assert.equal(m.hashBattleWorldStateV4(d1), m.hashBattleWorldStateV4(d2));
    return { waves: 360, frames: 72000, ms, maxLedger, maxContention, maxProj, maxBatches, maxPersist };
  } finally { cleanup(); }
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
    const mapStableOnInv = !mapEl || mapEl.firstElementChild === mapBefore;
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
        [kOffline]: { uri: realMeta.uri + '?r11offline=1', w: realMeta.w, h: realMeta.h },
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
      return {
        transientRecovered, transientAttempts: counts.ok, missingFailed,
        missingAttemptsBeforeOnline, missingAttemptsAfterOnline: counts.missing, offlineFailedBefore, offlineRecovered,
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

const endurance = runLongIdleKernelEndurance();
const webSrv = await startVitePreviewServer(process.cwd(), await getFreePort());
const sfSrv = await startSingleFileServer(process.cwd(), await getFreePort());
try {
  const web = await runWebPerfAndSpriteRecovery(webSrv.url);
  const singlefile = await runSingleFileBootCheck(sfSrv.url);
  console.log('PASS: test_v48_r11_perf_endurance_and_sprites', JSON.stringify({ endurance, web, singlefile }));
} finally {
  await webSrv.close();
  await sfSrv.close();
}
