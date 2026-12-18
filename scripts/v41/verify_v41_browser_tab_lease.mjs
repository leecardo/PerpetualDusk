#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Work Package 18-C (R05): Real Chromium Multi-Tab Lease, BFCache, Crash & file:// Acceptance
 * Drives real headless Chromium against `vite preview` (`dist/`) and `file://` (`dist-singlefile/index.html`).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getFreePort, launchChromiumCdp, startAwayOriginServer, startVitePreviewServer } from './cdp_browser_helper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

async function waitLeasePhase(tab, expectedPhase, timeoutMs = 15000) {
  return tab.waitFor(
    `(() => { const s = window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.(); return s && s.phase === ${JSON.stringify(expectedPhase)} ? s : null; })()`,
    timeoutMs,
  );
}

async function waitStandbyReady(tab, timeoutMs = 15000) {
  return tab.waitFor(
    `(() => { const s = window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.(); return s && s.phase === 'STANDBY' && s.subState === 'standby' && s.knownOwnerId ? s : null; })()`,
    timeoutMs,
  );
}

async function testMultiTabAndTakeover(browser, url) {
  const tab1 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
  const snap1 = await waitLeasePhase(tab1, 'ACTIVE');
  assert.equal(snap1.capabilityMode, 'full', 'Web preview must run in full WebLocks+BroadcastChannel mode');

  await tab1.evalJs(`(() => {
    document.getElementById('inpV41HeroName').value = '真机单活先驱';
    document.getElementById('selV41MasteryId').value = '1A';
    document.getElementById('btnV41CreateFreshHero').click();
  })()`);
  await tab1.waitFor(`window.PerpetualDuskV41.session.getSession().heroMeta.heroName === '真机单活先驱'`);
  const created = await tab1.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    window.Game.paused = true;
    const sl = cr.getActiveSlot();
    const v41 = window.PerpetualDuskV41.session;
    const w = await v41.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: v41.getSession().rev, claimId: v41.getSession().claimWatermark + 1,
      areaLevel: 12, goldGain: 1234, dustGain: 10, rollEquipmentDrop: true, rollMaterialDrop: true,
    });
    window.Game.drawer.materials.gold = v41.getSession().wallet.gold;
    await cr.flushToIdb(true);
    return { ok: Boolean(sl && w.ok), heroName: sl?.heroName, v41Rev: v41.getSession().rev, gold: v41.getSession().wallet.gold, itemCount: v41.getSession().inventory.length + (v41.getSession().stash?.length ?? 0) };
  })()`);
  assert.equal(created.ok, true);

  const tab2 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
  const snap2Standby = await waitStandbyReady(tab2);
  assert.equal(snap2Standby.canRequestTakeover, true);
  const pre = await tab2.evalJs(`({
    initialized: Boolean(window.ChronicleRuntime?.initialized),
    hasTakeoverBtn: Boolean(document.getElementById('btnTabLeaseTakeover')),
    overlayVisible: !document.getElementById('v41TabLeaseOverlay')?.classList.contains('hidden'),
  })`);
  assert.deepEqual(pre, { initialized: false, hasTakeoverBtn: true, overlayVisible: true });

  await tab2.evalJs(`document.getElementById('btnTabLeaseTakeover').click()`);
  assert.equal((await waitLeasePhase(tab1, 'SUSPENDED')).subState, 'suspended');
  assert.equal((await waitLeasePhase(tab2, 'ACTIVE')).subState, 'active');

  const tab1After = await tab1.evalJs(`({ timerId: window.Game.timerId, paused: window.Game.paused, hasSwitchBack: Boolean(document.getElementById('btnTabLeaseSwitchBack')) })`);
  assert.deepEqual(tab1After, { timerId: null, paused: true, hasSwitchBack: true });

  const tab2After = await tab2.evalJs(`(() => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    const v41 = window.PerpetualDuskV41.session.getSession();
    return { heroName: sl?.heroName, v41Rev: v41.rev, gold: v41.wallet.gold, itemCount: v41.inventory.length + (v41.stash?.length ?? 0), overlayHidden: document.getElementById('v41TabLeaseOverlay')?.classList.contains('hidden') };
  })()`);
  assert.deepEqual(tab2After, { heroName: created.heroName, v41Rev: created.v41Rev, gold: created.gold, itemCount: created.itemCount, overlayHidden: true });
  await tab1.close();
  return { tab2, created, tab2After };
}

async function testBackgroundOfflineResumeAndHandoff(browser, url, tab2) {
  await tab2.bringToFront();
  const start = await tab2.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    window.Game.paused = true;
    window.AutoCruiseCore.cruiseMode = 'manual';
    cr.advanceToDagNode(cr.getActiveSlot().dagNodes.find(n => n.depth === 1).nodeId);
    // Measure one actual online wave; a fresh character no longer earns unsampled offline rewards.
    for (let i = 0; i < 30000 && !cr.getActiveSlot().waveSample; i++) {
      window.stepSingleTick();
      await window.waitForV41SettlementDrainV4();
    }
    if (!cr.getActiveSlot().waveSample) throw new Error('ONLINE_SAMPLE_NOT_READY');
    await cr.flushToIdb(true);
    window.Game.paused = false;
    window.__events = [];
    for (const name of ['freeze','resume','visibilitychange']) document.addEventListener(name, () => window.__events.push(name));
    return window.PerpetualDuskV41.session.getSession().claimWatermark;
  })()`);
  await new Promise(r => setTimeout(r, 6100));
  assert.equal(await tab2.evalJs(`(async () => { await window.ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now()); return !document.hidden && window.ChronicleRuntime.getUnclaimedOfflineSeconds() === 0; })()`), true);
  const cover = await browser.openTab('about:blank');
  await cover.bringToFront();
  await tab2.lifecycle('frozen');
  await new Promise(r => setTimeout(r, 13100));
  await tab2.lifecycle('active');
  await tab2.bringToFront();
  await cover.close();
  await tab2.bringToFront();
  const before = await tab2.waitFor(`(() => {
    const s = window.PerpetualDuskV41.session.getSession();
    return s.claimWatermark === ${start + 1} && !window.ChronicleRuntime.unclaimedOfflineSeconds && {
      events: window.__events, accrued: s.offlinePlan?.seconds, unclaimedAfter: window.ChronicleRuntime.unclaimedOfflineSeconds, v41Rev: s.rev, gold: s.wallet.gold };
  })()`, 15000).catch(async error => { throw new Error(error.message + '\n' + JSON.stringify(await tab2.evalJs(`({ hidden: document.hidden, phase: window.PerpetualDuskV41.tabLeaseCoordinator.getSnapshot().phase, inFlight: window.isOfflineClaimInFlightV4(), failure: window.getV41SettlementFailureV4(), plan: window.PerpetualDuskV41.session.getSession().offlinePlan })`))); });
  assert.ok(before.events.includes('freeze') && before.events.includes('resume'));
  assert.ok(before.accrued >= 12 && before.accrued < 20);
  assert.equal(before.unclaimedAfter, 0);

  await tab2.evalJs(`window.Game.paused = true`);
  const tab3 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
  await waitStandbyReady(tab3);
  await tab3.evalJs(`document.getElementById('btnTabLeaseTakeover').click()`);
  await waitLeasePhase(tab2, 'SUSPENDED');
  await waitLeasePhase(tab3, 'ACTIVE');

  const after = await tab3.evalJs(`(() => {
    const cr = window.ChronicleRuntime;
    const v41 = window.PerpetualDuskV41.session.getSession();
    return { unclaimedAfter: cr.unclaimedOfflineSeconds, v41Rev: v41.rev, gold: v41.wallet.gold };
  })()`);
  assert.deepEqual(after, { unclaimedAfter: 0, v41Rev: before.v41Rev, gold: before.gold });
  await tab2.close();
  return { tab3, before, after };
}

async function testRealBfcacheSoloAndCompeted(browser, url, awayUrl, tab3) {
  // BFCache-A: Solo cross-origin round-trip -> genuine event.persisted === true!
  await tab3.evalJs(`(() => {
    window.__bfSolo = [];
    window.addEventListener('pagehide', (e) => window.__bfSolo.push(['hide', e.persisted]));
    window.addEventListener('pageshow', (e) => window.__bfSolo.push(['show', e.persisted]));
  })()`);
  await tab3.navigate(awayUrl);
  await tab3.waitFor(`document.querySelector('h1')?.textContent?.includes('Cross-Origin')`, 8000);
  await tab3.evalJs(`history.back()`);
  await new Promise((r) => setTimeout(r, 900));
  const solo = await tab3.evalJs(`({
    events: window.__bfSolo ?? null,
    phase: window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase ?? null,
    hasActiveLease: Boolean(window.PerpetualDuskV41?.tabLeaseCoordinator?.hasVerifiedActiveLease?.()),
  })`);
  assert.deepEqual(solo.events, [['hide', true], ['show', true]], 'Solo cross-origin round-trip must hit real BFCache (persisted === true)');
  assert.equal(solo.phase, 'ACTIVE');
  assert.equal(solo.hasActiveLease, true);

  // BFCache-B: Competing tab opens while Tab 3 is away -> Tab 4 triggers BroadcastChannel eviction, takes ACTIVE,
  // and Tab 3 returning via history.back() must re-check lease and enter STANDBY with zero combat clocks!
  await tab3.navigate(awayUrl);
  await tab3.waitFor(`document.querySelector('h1')?.textContent?.includes('Cross-Origin')`, 8000);
  const tab4 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
  await new Promise((r) => setTimeout(r, 900));
  const tab4Init = await tab4.evalJs(`window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()`);
  if (tab4Init?.phase === 'STANDBY') {
    await tab4.evalJs(`(document.getElementById('btnTabLeaseRetry') || document.getElementById('btnTabLeaseTakeover'))?.click()`);
  }
  await waitLeasePhase(tab4, 'ACTIVE', 10000);
  await tab3.evalJs(`history.back()`);
  const tab3ReturnSnap = await waitLeasePhase(tab3, 'STANDBY', 10000);
  const tab3Back = await tab3.evalJs(`({ phase: window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase ?? null, timerId: window.Game?.timerId ?? null, initialized: Boolean(window.ChronicleRuntime?.initialized) })`);
  assert.equal(tab3ReturnSnap.phase, 'STANDBY', 'Returning tab must enter STANDBY when new tab already holds lease');
  assert.equal(tab3Back.timerId, null, 'Returning standby tab must not start combat clock');
  assert.equal(tab3Back.initialized, false, 'Returning standby tab must not initialize game writes');
  const evictedReasons = tab3.bfcacheEvents.map((e) => e.notRestoredExplanations?.map((x) => `${x.type}:${x.reason}`) ?? [e.reason]);

  await tab3.close();
  return { activeTab: tab4, solo, competed: { tab4InitPhase: tab4Init?.phase ?? null, tab3Back, evictedReasons } };
}

async function testHardCrashRecovery(browser, url, activeTab) {
  const preCrash = await activeTab.evalJs(`(async () => {
    const v41 = window.PerpetualDuskV41.session;
    const r = await v41.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: v41.getSession().rev, claimId: v41.getSession().claimWatermark + 1,
      areaLevel: 15, goldGain: 555, rollEquipmentDrop: false, rollMaterialDrop: false,
    });
    await window.ChronicleRuntime.flushToIdb(true);
    return { ok: r.ok, rev: v41.getSession().rev, gold: v41.getSession().wallet.gold };
  })()`);
  assert.equal(preCrash.ok, true);
  await activeTab.evalJs(`(async () => {
    const cr = window.ChronicleRuntime, live = window.PerpetualDuskV41.session;
    cr.unclaimedOfflineSeconds = 7200;
    if (!await cr.flushToIdb(true)) throw Error('seed failed');
    const commit = live.commitIntent.bind(live);
    live.commitIntent = intent => {
      if (intent.offlinePlan?.done !== 4) return commit(intent);
      window.__blocked = true;
      return new Promise(() => {});
    };
    void window.claimRealOfflineRewardsUnifiedV4({ chronicle: cr });
  })()`);
  await activeTab.waitFor('window.__blocked');
  const partial = await activeTab.evalJs(`window.PerpetualDuskV41.session.getSession()`);
  assert.equal(partial.offlinePlan.done, 3);
  await activeTab.crash();
  await new Promise((r) => setTimeout(r, 400));

  const tab5 = await browser.openTab(url, { width: 1280, height: 800, mobile: false });
  assert.equal((await waitLeasePhase(tab5, 'ACTIVE')).subState, 'active');
  const postCrash = await tab5.evalJs(`(() => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    const v41 = window.PerpetualDuskV41.session.getSession();
    return { heroName: sl?.heroName, rev: v41.rev, gold: v41.wallet.gold };
  })()`);
  assert.deepEqual(postCrash, { heroName: '真机单活先驱', rev: partial.rev, gold: partial.wallet.gold });
  const retry = await tab5.evalJs(`window.claimRealOfflineRewardsUnifiedV4({ chronicle: window.ChronicleRuntime })`);
  assert.equal(retry.settledBatches, 3);
  assert.equal(retry.remainingSec, 0);
  assert.equal(await tab5.evalJs('window.PerpetualDuskV41.session.getSession().claimWatermark'), partial.claimWatermark + 3);
  await activeTab.close();
  return { tab5, preCrash, postCrash };
}

async function testMobileViewportAndSinglefile(browser, url, activeDesktopTab) {
  const mobTab = await browser.openTab(url, { width: 390, height: 844, mobile: true });
  await waitStandbyReady(mobTab);
  const mobMetrics = await mobTab.evalJs(`(() => {
    const btn = document.getElementById('btnTabLeaseTakeover');
    const r = btn?.getBoundingClientRect();
    return { innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, btnVisible: Boolean(r && r.width > 40 && r.right <= window.innerWidth + 1) };
  })()`);
  assert.equal(mobMetrics.btnVisible, true);
  assert.ok(mobMetrics.scrollWidth <= mobMetrics.innerWidth + 1, 'No horizontal overflow on 390px mobile viewport');
  await mobTab.evalJs(`document.getElementById('btnTabLeaseTakeover').click()`);
  await waitLeasePhase(activeDesktopTab, 'SUSPENDED');
  await waitLeasePhase(mobTab, 'ACTIVE');
  await activeDesktopTab.close();
  await mobTab.close();

  const singlefilePath = path.join(ROOT, 'dist-singlefile', 'index.html');
  assert.ok(fs.existsSync(singlefilePath), 'dist-singlefile/index.html must exist');
  const fileUrl = pathToFileURL(singlefilePath).href;
  const f1 = await browser.openTab(fileUrl, { width: 1280, height: 800, mobile: false });
  const f1Snap = await waitLeasePhase(f1, 'ACTIVE');
  const f1Play = await f1.evalJs(`(async () => {
    const cr = window.ChronicleRuntime;
    const sl = cr.createNewCharacterSlot('单文件旅人', 'softcore', 'storm_sorcery', 'shadow_assassin', 'pure_zero_legacy_lv1');
    const v41 = window.PerpetualDuskV41.session;
    const c = await v41.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: v41.getSession().rev, claimId: v41.getSession().claimWatermark + 1,
      areaLevel: 10, goldGain: 500, rollEquipmentDrop: true, rollMaterialDrop: true,
    });
    await cr.flushToIdb(true);
    const ad = window.PerpetualDuskV41.storageAdapter;
    const s = v41.getSession();
    const code = await ad.exportArchiveCode({ accountId: s.accountId, domain: s.domain, slotId: s.slotId });
    const imp = await ad.importArchiveCode({ accountId: s.accountId, domain: s.domain, slotId: s.slotId }, code);
    return {
      protocol: location.protocol, adapterKind: cr.getStorageAdapter()?.kind, isPersistent: cr.getStorageAdapter()?.isPersistentBackend,
      created: Boolean(sl), commitOk: c.ok, codePrefix: code?.slice(0, 17), codeLen: code?.length, importStatus: imp.status,
    };
  })()`);
  assert.equal(f1Play.created, true);
  assert.equal(f1Play.commitOk, true);
  assert.equal(f1Play.codePrefix, 'PD-CHRONICLE-V41-');
  assert.equal(f1Play.importStatus, 'COMMITTED');
  assert.equal(f1.pageErrors.length, 0);

  const f2 = await browser.openTab(fileUrl, { width: 1280, height: 800, mobile: false });
  const f2Snap = await waitStandbyReady(f2);
  await f1.close();
  await f2.close();
  return { mobMetrics, singlefile: { capabilityMode: f1Snap.capabilityMode, ...f1Play, secondTabPhase: f2Snap.phase, secondTabCanTakeover: f2Snap.canRequestTakeover, pageErrors: f1.pageErrors } };
}

const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-chrome-'));
const previewPort = await getFreePort();
const preview = await startVitePreviewServer(ROOT, previewPort);
const away = await startAwayOriginServer();
const browser = await launchChromiumCdp(tmpProfile);

try {
  const { tab2, created, tab2After } = await testMultiTabAndTakeover(browser, preview.url);
  const { tab3, before: offBefore, after: offAfter } = await testBackgroundOfflineResumeAndHandoff(browser, preview.url, tab2);
  const { activeTab, solo: bfSolo, competed: bfCompeted } = await testRealBfcacheSoloAndCompeted(browser, preview.url, away.url, tab3);
  const { tab5, preCrash, postCrash } = await testHardCrashRecovery(browser, preview.url, activeTab);
  const { mobMetrics, singlefile } = await testMobileViewportAndSinglefile(browser, preview.url, tab5);

  const summary = {
    browser: browser.version.product,
    previewUrl: preview.url,
    multiTab: { created, tab2After },
    offlineHandoff: { offBefore, offAfter },
    bfcache: { solo: bfSolo, competed: bfCompeted },
    crashRecovery: { preCrash, postCrash },
    mobile390: mobMetrics,
    singlefile,
  };
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`[V4.1 Real Chromium Acceptance GREEN] ${summary.browser} — multi-tab takeover, offline single-claim handoff, real BFCache (persisted=true + competed eviction), Page.crash auto-unlock recovery, 390x844 mobile & file:// singlefile ALL PASSED.`);
  }
} finally {
  await browser.close();
  preview.close();
  away.close();
  fs.rmSync(tmpProfile, { recursive: true, force: true, maxRetries: 5 });
}
