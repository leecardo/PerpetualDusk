#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.0 · M00/M10 Baseline & Candidate Performance Harness
 * Measures:
 *  1) Battle line: main-thread single-core CPU (CDP ThreadTime), Linux Chromium process-tree CPU (/proc),
 *     StageBridge.frameSeq (FPS), cumulative logic ticks/s, settled waves/min (claimWatermark),
 *     HUD vs hidden-drawer DOM mutations, script/style/layout durations, long tasks, JS heap & DOM nodes.
 *  2) Inventory/Jewel line: 230 & 1,000 fixed jewel samples across 1280x800 and 390x844 viewports
 *     (7-round fresh-session first-open, 7-round filter recovery, 10 passive refreshes, DOM descendants & stat width).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { getSafeGitHead, resolvePackageVersionMeta } from '../v41/release_version_meta.mjs';
import { setupPerfHeroesInPage } from '../v48/stagePerfBrowserProbe.mjs';
import {
  FIXED_BATTLE_SEEDS_V49,
  buildFixed1000DiscreteJewelsV49,
  buildFixed1000SameGroupJewelsV49,
  buildFixed230JewelsV49,
  buildHighPressure2AL8ASpecV49,
  installBattleProbeInPage,
  launchIsolatedPerfBrowserV49 as launchIsolatedBrowser,
  medianOf,
  readLinuxProcTreeCpuSeconds,
} from './m00_perf_fixtures.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');

function parseArgs(argv) {
  const map = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => {
    const eq = a.indexOf('=');
    return eq > 0 ? [a.slice(2, eq), a.slice(eq + 1)] : [a.slice(2), '1'];
  }));
  const smoke = map.mode === 'smoke';
  return {
    tag: map.tag || 'baseline',
    mode: map.mode || 'm00',
    suite: map.suite || 'all',
    out: map.out || `reports/v49/m00_${map.tag || 'baseline'}.json`,
    freezeDoc: map['freeze-doc'] || '',
    mainWarmSec: Number(map['warmup-sec'] ?? (smoke ? 2 : 30)),
    mainSampleSec: Number(map['sample-sec'] ?? (smoke ? 3 : 60)),
    mainRounds: Number(map.rounds ?? (smoke ? 1 : 3)),
    auxWarmSec: Number(map['aux-warmup-sec'] ?? (smoke ? 1 : 10)),
    auxSampleSec: Number(map['aux-sample-sec'] ?? (smoke ? 2 : 15)),
    auxRounds: Number(map['aux-rounds'] ?? (smoke ? 1 : 3)),
    invRounds: Number(map['inv-rounds'] ?? (smoke ? 2 : 7)),
  };
}

async function prepareBattleHeroPage(page, cfg, highPressureSpec) {
  await page.evalJs(`(${installBattleProbeInPage.toString()})()`);
  if (cfg.route === '2A-L+8A') {
    const has75 = await page.evalJs(`Boolean(ChronicleRuntime.hasActiveCharacter() && ChronicleRuntime.getActiveSlot()?.level === 75)`);
    if (!has75) {
      const meta = await page.evalJs(`(${setupPerfHeroesInPage.toString()})(${JSON.stringify([highPressureSpec])})`);
      const slotId = meta.slotIds['2A-L+8A'];
      await page.evalJs(`(async () => {
        ChronicleRuntime.loadSlotIntoLiveGame(${JSON.stringify(slotId)}, true);
        await PerpetualDuskV41.switchOrSyncActiveHostSlot?.();
        await waitForV41SettlementDrainV4?.();
      })()`);
    }
  } else {
    await page.evalJs(`(async () => {
      if (!ChronicleRuntime.hasActiveCharacter()) {
        const inp = document.getElementById('inpV41HeroName');
        const sel = document.getElementById('selV41MasteryId');
        const btn = document.getElementById('btnV41CreateFreshHero');
        if (inp) inp.value = 'M00基线先驱';
        if (sel) { sel.value = '1A'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        btn?.click();
      }
      const end = Date.now() + 12000;
      while (Date.now() < end) {
        if (ChronicleRuntime.hasActiveCharacter() && PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === 'M00基线先驱') break;
        await new Promise(r => setTimeout(r, 40));
      }
      Game.paused = true;
      await waitForV41SettlementDrainV4?.();
    })()`);
  }
  await page.evalJs(`(async (cfg, seeds) => {
    SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    await StageBridge.preloadNanoBananaAssets();
    StageBridge.setLowFxMode(false, false);
    StageBridge.applyThemeToDom(cfg.tier || 'hd2d_diorama', false);
    const pBtn = document.getElementById('btnTogglePowerSave');
    if (pBtn && Boolean(StageBridge.powerSaveMode) !== Boolean(cfg.powerSave)) pBtn.click();
    const cr = ChronicleRuntime;
    if (!cr.setBattleTrackMode('waypoint')) {
      const node = cr.getActiveSlot()?.dagNodes?.find((n) => n.depth === 1);
      if (node) cr.advanceToDagNode(node.nodeId, false);
    }
    const sl = cr.getActiveSlot();
    cr.v4Session.syncFromShellSlot(sl);
    cr.v4Session.syncLoadoutToLiveWorld();
    if (Game.combat) Game.combat.enemies = [];
    StageBridge.resetStageFeedbackOnBoundaryV47('wave_change');
    document.querySelector('[data-tab="' + (cfg.activeTab || 'battle') + '"]')?.click();
    Game.speedMult = cfg.speed || 5;
    window.restartLoopTimer?.();
    Game.paused = Boolean(cfg.paused);
    if (!Game.paused) {
      stepSingleTick();
      const w = cr.v4Session.getLiveWorld();
      w.rng = { ...seeds };
    }
  })(${JSON.stringify(cfg)}, ${JSON.stringify(FIXED_BATTLE_SEEDS_V49)})`);
}

async function sampleBattleWindow(br, page, warmupSec, sampleSec, cfg) {
  if (warmupSec > 0) await sleep(warmupSec * 1000);
  await page.evalJs(`(() => {
    if ((PerpetualDuskV41.session?.getSession?.()?.inventory?.length ?? 0) >= 24) {
      void window.depositAllUnlockedToV41StashFromHostV4?.();
    }
    const p = window.__v49M00Probe;
    Object.assign(p, {
      active: true, logicTicks: 0, hudMutations: 0, hiddenDrawerMutations: 0,
      longTasksCount: 0, longTasksTotalMs: 0, longPaintFramesOver16_7Ms: 0, longPaintFramesOver50Ms: 0,
      peakSettleQueue: 0, settleBlockedMs: 0, lastRafWallMs: 0, peakVfxQueue: 0,
    });
  })()`);
  const beforePage = await page.evalJs(`({ now: performance.now(), frames: StageBridge.frameSeq, rev: PerpetualDuskV41.session.getSession().rev, watermark: PerpetualDuskV41.session.getSession().claimWatermark ?? 0 })`);
  const m0 = await page.getMetrics();
  const proc0 = readLinuxProcTreeCpuSeconds(br.pid);
  if (cfg.hideMidway) {
    await page.sendCdp('Emulation.setFocusEmulationEnabled', { enabled: false }).catch(() => {});
    await page.sendCdp('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {});
    await page.evalJs(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));`);
    await sleep(Math.round(sampleSec * 500));
    await page.evalJs(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));`);
    await page.sendCdp('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    await sleep(Math.max(500, sampleSec * 1000 - Math.round(sampleSec * 500)));
  } else {
    await sleep(sampleSec * 1000);
  }
  const proc1 = readLinuxProcTreeCpuSeconds(br.pid);
  const m1 = await page.getMetrics();
  const afterPage = await page.evalJs(`(() => {
    const p = window.__v49M00Probe;
    p.active = false;
    return {
      now: performance.now(),
      frames: StageBridge.frameSeq,
      rev: PerpetualDuskV41.session.getSession().rev,
      watermark: PerpetualDuskV41.session.getSession().claimWatermark ?? 0,
      logicTicks: p.logicTicks,
      hudMutations: p.hudMutations,
      hiddenDrawerMutations: p.hiddenDrawerMutations,
      longTasksCount: p.longTasksCount,
      longTasksTotalMs: Number(p.longTasksTotalMs.toFixed(2)),
      longPaintFramesOver16_7Ms: p.longPaintFramesOver16_7Ms,
      longPaintFramesOver50Ms: p.longPaintFramesOver50Ms,
      peakSettleQueue: p.peakSettleQueue,
      settleBlockedMs: Number(p.settleBlockedMs.toFixed(2)),
      peakVfxQueue: p.peakVfxQueue,
      domElements: document.getElementsByTagName('*').length,
      powerSaveAttr: document.documentElement.getAttribute('data-power-save'),
    };
  })()`);
  assert.deepEqual(page.pageErrors, []);
  const wallSec = (afterPage.now - beforePage.now) / 1000;
  const dThread = (m1.ThreadTime ?? 0) - (m0.ThreadTime ?? 0);
  const dProc = proc0.totalCpuSec != null && proc1.totalCpuSec != null ? proc1.totalCpuSec - proc0.totalCpuSec : null;
  return {
    wallSec: Number(wallSec.toFixed(3)),
    mainThreadCpuPct: Number(((100 * dThread) / wallSec).toFixed(2)),
    processTreeCpuPctSingleCoreEq: dProc != null ? Number(((100 * dProc) / wallSec).toFixed(2)) : null,
    processCount: proc1.procCount,
    battleFps: Number(((afterPage.frames - beforePage.frames) / wallSec).toFixed(2)),
    frameSeqDelta: afterPage.frames - beforePage.frames,
    logicTicks: afterPage.logicTicks,
    ticksPerSec: Number((afterPage.logicTicks / wallSec).toFixed(2)),
    wavesSettled: afterPage.watermark - beforePage.watermark,
    wavesPerMin: Number((((afterPage.watermark - beforePage.watermark) * 60) / wallSec).toFixed(2)),
    revDelta: afterPage.rev - beforePage.rev,
    hudMutations: afterPage.hudMutations,
    hudMutationsPerSec: Number((afterPage.hudMutations / wallSec).toFixed(2)),
    hiddenDrawerMutations: afterPage.hiddenDrawerMutations,
    scriptMs: Number((((m1.ScriptDuration ?? 0) - (m0.ScriptDuration ?? 0)) * 1000).toFixed(1)),
    styleMs: Number((((m1.RecalcStyleDuration ?? 0) - (m0.RecalcStyleDuration ?? 0)) * 1000).toFixed(1)),
    layoutMs: Number((((m1.LayoutDuration ?? 0) - (m0.LayoutDuration ?? 0)) * 1000).toFixed(1)),
    longTasksCount: afterPage.longTasksCount,
    longTasksTotalMs: afterPage.longTasksTotalMs,
    longPaintFramesOver16_7Ms: afterPage.longPaintFramesOver16_7Ms,
    longPaintFramesOver50Ms: afterPage.longPaintFramesOver50Ms,
    peakSettleQueue: afterPage.peakSettleQueue,
    settleBlockedMs: afterPage.settleBlockedMs,
    peakVfxQueue: afterPage.peakVfxQueue,
    jsHeapMiB: Number(((m1.JSHeapUsedSize ?? 0) / 1048576).toFixed(2)),
    cdpNodes: m1.Nodes ?? null,
    domElements: afterPage.domElements,
  };
}

async function runAlternatingPair(origin, pair, warmSec, sampleSec, rounds, highSpec) {
  const results = { [pair[0].id]: [], [pair[1].id]: [] };
  for (let r = 0; r < rounds; r++) {
    const order = r % 2 === 0 ? [pair[0], pair[1]] : [pair[1], pair[0]];
    for (const arm of order) {
      const br = await launchIsolatedBrowser({ width: 1280, height: 800, dpr: 1, mobile: false });
      try {
        const page = await br.openPage(`${origin}/`);
        await prepareBattleHeroPage(page, arm, highSpec);
        const row = await sampleBattleWindow(br, page, warmSec, sampleSec, arm);
        results[arm.id].push({ round: r + 1, ...row });
        console.log(`[M00:battle] ${arm.id} R${r + 1}/${rounds} cpu=${row.mainThreadCpuPct}% proc=${row.processTreeCpuPctSingleCoreEq}% fps=${row.battleFps} tps=${row.ticksPerSec} waves/m=${row.wavesPerMin} hudMut/s=${row.hudMutationsPerSec} blk=${row.settleBlockedMs}ms`);
      } finally {
        await br.close();
      }
    }
  }
  return Object.fromEntries(pair.map((arm) => {
    const rows = results[arm.id];
    return [arm.id, {
      config: arm,
      warmupSec: warmSec,
      sampleSec,
      rounds: rows,
      medians: {
        mainThreadCpuPct: medianOf(rows.map((x) => x.mainThreadCpuPct)),
        processTreeCpuPctSingleCoreEq: medianOf(rows.filter((x) => x.processTreeCpuPctSingleCoreEq != null).map((x) => x.processTreeCpuPctSingleCoreEq)),
        battleFps: medianOf(rows.map((x) => x.battleFps)),
        ticksPerSec: medianOf(rows.map((x) => x.ticksPerSec)),
        wavesPerMin: medianOf(rows.map((x) => x.wavesPerMin)),
        hudMutationsPerSec: medianOf(rows.map((x) => x.hudMutationsPerSec)),
        jsHeapMiB: medianOf(rows.map((x) => x.jsHeapMiB)),
      },
    }];
  }));
}

async function seedPersistedJewelHeroOnBrowser(br, origin, vp, jewels) {
  const seedPage = await br.openPage(`${origin}/`, vp);
  await seedPage.evalJs(`(async (jewels) => {
    const inp = document.getElementById('inpV41HeroName');
    if (inp) inp.value = '宝珠基线员';
    document.getElementById('btnV41CreateFreshHero')?.click();
    const end = Date.now() + 12000;
    while (Date.now() < end) {
      if (ChronicleRuntime.hasActiveCharacter() && PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === '宝珠基线员') break;
      await new Promise(r => setTimeout(r, 40));
    }
    Game.paused = true;
    await waitForV41SettlementDrainV4?.();
    const live = PerpetualDuskV41.session;
    const cur = live.getSession();
    live.session = { ...cur, wallet: { ...cur.wallet, gold: 50000, arcaneDust: 5000, jewels } };
    const res = await live.commitIntent({ kind: 'set_jewel_locks_v48', expectedRev: cur.rev, jewelUids: [jewels[0].jewelUid], locked: false });
    if (!res.ok) throw new Error('Seed jewels commit failed: ' + res.errorCode);
    await live.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb?.(true);
  })(${JSON.stringify(jewels)})`);
  await seedPage.closeTab();
}

async function runInventoryBenchForViewport(origin, vp, rounds) {
  const jewels230 = buildFixed230JewelsV49();
  const br = await launchIsolatedBrowser(vp);
  try {
    await seedPersistedJewelHeroOnBrowser(br, origin, vp, jewels230);

    const firstOpenSyncMs = [];
    const firstOpenFrameMs = [];
    let layoutMetrics = null;
    for (let r = 0; r < rounds; r++) {
      const p = await br.openPage(`${origin}/`, vp);
      const m = await p.evalJs(`(async () => {
        const end = Date.now() + 10000;
        while (Date.now() < end && (PerpetualDuskV41.session?.getSession?.()?.wallet?.jewels?.length ?? 0) !== 230) {
          await new Promise(r => setTimeout(r, 40));
        }
        if ((PerpetualDuskV41.session?.getSession?.()?.wallet?.jewels?.length ?? 0) !== 230) {
          throw new Error('Expected 230 persisted jewels on cold open, got ' + (PerpetualDuskV41.session?.getSession?.()?.wallet?.jewels?.length ?? -1));
        }
        SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
        document.getElementById('campfireHallModal')?.classList.add('hidden');
        Game.paused = true;
        await StageBridge.preloadNanoBananaAssets();
        const t0 = performance.now();
        document.querySelector('[data-tab="inventory"]').click();
        document.getElementById('btnShowMaterialsTab').click();
        document.querySelector('[data-mat-subtab="jewels"]').click();
        const grid = document.querySelector('[data-v48-jewel-grid]') || document.getElementById('jewelDrawerStrip');
        const h = grid ? grid.offsetHeight : 0;
        const syncMs = performance.now() - t0;
        await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
        const frameMs = performance.now() - t0;
        const gemGrid = document.querySelector('[data-v48-gem-grid]');
        const jSummary = document.querySelector('[data-v48-jewel-summary]') || grid;
        const gemTopToJewelPx = gemGrid && jSummary && gemGrid.offsetParent
          ? Math.round(jSummary.getBoundingClientRect().top - gemGrid.getBoundingClientRect().top)
          : 0;
        const firstStatEl = grid?.querySelector('[data-v49-jewel-stats]')
          || Array.from(grid?.querySelectorAll('div') ?? []).find((el) => el.children.length === 0 && el.textContent?.includes('火焰抗性'));
        const statWidthPx = firstStatEl ? Math.round(firstStatEl.getBoundingClientRect().width) : null;
        return {
          syncMs: Number(syncMs.toFixed(2)),
          frameMs: Number(frameMs.toFixed(2)),
          layoutHeight: h,
          gridDescendants: grid ? grid.querySelectorAll('*').length : 0,
          stripDescendants: document.getElementById('jewelDrawerStrip')?.querySelectorAll('*').length ?? 0,
          gemTopToJewelPx,
          statWidthPx,
        };
      })()`);
      firstOpenSyncMs.push(m.syncMs);
      firstOpenFrameMs.push(m.frameMs);
      layoutMetrics = m;
      if (r < rounds - 1) await p.closeTab();
      else {
        const rec = await measureFilterAndPassiveOnPage(p, rounds);
        const stress1k = await measure1000StressOnPage(p);
        assert.deepEqual(p.pageErrors, []);
        await p.closeTab();
        return {
          viewport: `${vp.width}x${vp.height}`,
          dpr: vp.dpr ?? (vp.mobile ? 3 : 1),
          firstOpenSyncMs: { raw: firstOpenSyncMs, median: medianOf(firstOpenSyncMs), max: Math.max(...firstOpenSyncMs) },
          firstOpenFrameMs: { raw: firstOpenFrameMs, median: medianOf(firstOpenFrameMs), max: Math.max(...firstOpenFrameMs) },
          filterRecoverySyncMs: rec.sync,
          filterRecoveryFrameMs: rec.frame,
          passive10Refreshes: rec.passive10,
          domAndLayout: {
            gridDescendants: layoutMetrics.gridDescendants,
            stripDescendants: layoutMetrics.stripDescendants,
            gemTopToJewelPx: layoutMetrics.gemTopToJewelPx,
            statWidthPx: layoutMetrics.statWidthPx,
          },
          stress1000: stress1k,
        };
      }
    }
  } finally {
    await br.close();
  }
  return null;
}

async function measureFilterAndPassiveOnPage(page, rounds) {
  return page.evalJs(`(async (rounds) => {
    const med = (arr) => { const s = [...arr].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Number(((s[m - 1] + s[m]) / 2).toFixed(2)); };
    const rareBtn = document.querySelector('[data-v48-jewel-rarity="rare"]');
    if (rareBtn) rareBtn.click();
    const getInp = () => document.getElementById('inpInvJewelSearch');
    const setKw = (val) => {
      const inp = getInp();
      inp.value = val;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const syncRaw = [];
    const frameRaw = [];
    for (let i = 0; i <= rounds; i++) {
      setKw('zz_no_match_m00');
      const grid0 = document.querySelector('[data-v48-jewel-grid]') || document.getElementById('jewelDrawerStrip');
      void grid0?.offsetHeight;
      const t0 = performance.now();
      setKw('');
      const grid1 = document.querySelector('[data-v48-jewel-grid]') || document.getElementById('jewelDrawerStrip');
      void grid1?.offsetHeight;
      const tSync = Number((performance.now() - t0).toFixed(2));
      await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
      const tFrame = Number((performance.now() - t0).toFixed(2));
      if (i > 0) { syncRaw.push(tSync); frameRaw.push(tFrame); }
    }
    const grid = document.querySelector('[data-v48-jewel-grid]') || document.getElementById('jewelDrawerStrip');
    let mutations = 0;
    const obs = new MutationObserver((r) => { mutations += r.length; });
    if (grid) obs.observe(grid, { subtree: true, childList: true, characterData: true, attributes: true });
    const p0 = performance.now();
    for (let i = 0; i < 10; i++) renderAll({ passiveBackgroundTick: true });
    const totalMs = Number((performance.now() - p0).toFixed(2));
    obs.disconnect();
    return {
      sync: { raw: syncRaw, median: med(syncRaw), max: Math.max(...syncRaw) },
      frame: { raw: frameRaw, median: med(frameRaw), max: Math.max(...frameRaw) },
      passive10: { totalMs, domMutations: mutations },
    };
  })(${rounds})`);
}

async function measure1000StressOnPage(page) {
  const discrete = buildFixed1000DiscreteJewelsV49();
  const sameGroup = buildFixed1000SameGroupJewelsV49();
  const runCase = (label, list) => page.evalJs(`(async (label, jewels) => {
    const live = PerpetualDuskV41.session;
    const cur = live.getSession();
    live.session = { ...cur, wallet: { ...cur.wallet, jewels } };
    const t0 = performance.now();
    renderAll();
    const grid = document.querySelector('[data-v48-jewel-grid]') || document.getElementById('jewelDrawerStrip');
    void grid?.offsetHeight;
    const renderSyncMs = Number((performance.now() - t0).toFixed(2));
    const gridDescendants = grid ? grid.querySelectorAll('*').length : 0;
    const inp = document.getElementById('inpInvJewelSearch');
    const s0 = performance.now();
    if (inp) { inp.value = '15'; inp.dispatchEvent(new Event('input', { bubbles: true })); void grid?.offsetHeight; }
    const searchSyncMs = Number((performance.now() - s0).toFixed(2));
    if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    return { label, jewelCount: jewels.length, renderSyncMs, searchSyncMs, gridDescendants, heapMiB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null };
  })(${JSON.stringify(label)}, ${JSON.stringify(list)})`);
  return {
    discrete1000: await runCase('1000_high_discrete', discrete),
    sameGroup1000: await runCase('1000_same_group', sameGroup),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const srv = await startStaticDistServer(path.join(ROOT, 'dist'));
  const vMeta = resolvePackageVersionMeta(ROOT);
  const gitHead = getSafeGitHead(ROOT);
  const report = {
    tag: opts.tag,
    mode: opts.mode,
    generatedAt: new Date().toISOString(),
    gitHead,
    packageVersion: vMeta.rawVersion,
    hostEnv: {
      platform: os.platform(), arch: os.arch(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model ?? 'unknown', node: process.version,
      processCpuNormalization: 'Linux /proc/<pid>/stat utime+stime summed over Chromium process tree, 100% = 1 logical CPU core (separate from CDP ThreadTime mainThreadCpuPct)',
      hardwareAcceleratedPlayerDevice: 'UNMEASURED_ON_HEADLESS_LINUX_SERVER',
    },
    battle: {},
    inventory: {},
  };
  const saveNow = () => {
    const outAbs = path.resolve(ROOT, opts.out);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, JSON.stringify(report, null, 2) + '\n', 'utf8');
    if (opts.freezeDoc) {
      const docAbs = path.resolve(ROOT, opts.freezeDoc);
      fs.mkdirSync(path.dirname(docAbs), { recursive: true });
      fs.writeFileSync(docAbs, JSON.stringify(report, null, 2) + '\n', 'utf8');
    }
    return outAbs;
  };
  try {
    const probeBr = await launchIsolatedBrowser();
    report.hostEnv.browser = probeBr.version.product;
    report.hostEnv.userAgent = probeBr.version.userAgent;
    await probeBr.close();

    if (opts.suite === 'all' || opts.suite === 'inventory') {
      console.log(`[M00] Running inventory benchmarks (${opts.invRounds} rounds x 2 viewports)...`);
      report.inventory.desktop_1280x800 = await runInventoryBenchForViewport(srv.origin, { width: 1280, height: 800, dpr: 1, mobile: false }, opts.invRounds);
      report.inventory.mobile_390x844 = await runInventoryBenchForViewport(srv.origin, { width: 390, height: 844, dpr: 3, mobile: true }, opts.invRounds);
      saveNow();
      console.log('[M00:inventory] desktop:', report.inventory.desktop_1280x800.firstOpenSyncMs, report.inventory.desktop_1280x800.filterRecoverySyncMs, report.inventory.desktop_1280x800.domAndLayout);
      console.log('[M00:inventory] mobile:', report.inventory.mobile_390x844.firstOpenSyncMs, report.inventory.mobile_390x844.filterRecoverySyncMs, report.inventory.mobile_390x844.domAndLayout);
    }

    if (opts.suite === 'all' || opts.suite === 'battle') {
      const highSpec = await buildHighPressure2AL8ASpecV49();
      const mainPairs = [
        [{ id: 'hd2d_5x_normal', tier: 'hd2d_diorama', speed: 5, powerSave: false }, { id: 'hd2d_5x_powersave', tier: 'hd2d_diorama', speed: 5, powerSave: true }],
        [{ id: 'hd2d_2x_normal', tier: 'hd2d_diorama', speed: 2, powerSave: false }, { id: 'hd2d_2x_powersave', tier: 'hd2d_diorama', speed: 2, powerSave: true }],
        [{ id: 'hd2d_1x_normal', tier: 'hd2d_diorama', speed: 1, powerSave: false }, { id: 'hd2d_1x_powersave', tier: 'hd2d_diorama', speed: 1, powerSave: true }],
      ];
      for (const pair of mainPairs) {
        Object.assign(report.battle, await runAlternatingPair(srv.origin, pair, opts.mainWarmSec, opts.mainSampleSec, opts.mainRounds, highSpec));
        saveNow();
      }
      const auxPairs = [
        [{ id: 'route_2AL8A_5x_normal', route: '2A-L+8A', tier: 'hd2d_diorama', speed: 5, powerSave: false }, { id: 'route_2AL8A_5x_powersave', route: '2A-L+8A', tier: 'hd2d_diorama', speed: 5, powerSave: true }],
        [{ id: 'fc8bit_5x_powersave', tier: 'fc_8bit', speed: 5, powerSave: true }, { id: 'text_5x_powersave', tier: 'text_gothic', speed: 5, powerSave: true }],
        [{ id: 'inventory_tab_5x_powersave', tier: 'hd2d_diorama', speed: 5, powerSave: true, activeTab: 'inventory' }, { id: 'paused_powersave', tier: 'hd2d_diorama', speed: 5, powerSave: true, paused: true }],
        [{ id: 'visibility_hide_resume_normal', tier: 'hd2d_diorama', speed: 5, powerSave: false, hideMidway: true }, { id: 'visibility_hide_resume_powersave', tier: 'hd2d_diorama', speed: 5, powerSave: true, hideMidway: true }],
      ];
      for (const pair of auxPairs) {
        Object.assign(report.battle, await runAlternatingPair(srv.origin, pair, opts.auxWarmSec, opts.auxSampleSec, opts.auxRounds, highSpec));
        saveNow();
      }
    }
  } finally {
    await srv.close();
  }
  const outAbs = saveNow();
  console.log(`[M00 GREEN] Saved ${opts.tag} report -> ${path.relative(ROOT, outAbs)}`);
}

await main();
