#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · M07 Real-Chromium Release Evidence, Stage Multi-Speed Replay & Singlefile Cold-Reopen Gate
 * (`scripts/v47/verify_v47_m07_browser_release_evidence.mjs`)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  getFreePort,
  launchChromiumCdp,
  removeBrowserProfile,
  startVitePreviewServer,
} from '../v41/cdp_browser_helper.mjs';
import { reportPath } from '../v41/release_version_meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EVIDENCE_DIR = path.join(ROOT, 'reports', 'v47_m07_evidence');

const READY_EXPR = `Boolean(
  window.ChronicleRuntime?.initialized &&
  window.PerpetualDuskV41?.session &&
  window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'ACTIVE'
)`;

async function createHeroInTab(tab, heroName, masteryId) {
  await tab.evalJs(`(() => {
    const inp = document.getElementById('inpV41HeroName');
    const sel = document.getElementById('selV41MasteryId');
    if (inp) inp.value = ${JSON.stringify(heroName)};
    if (sel) {
      sel.value = ${JSON.stringify(masteryId)};
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    document.getElementById('btnV41CreateFreshHero')?.click();
  })()`);
  await tab.waitFor(
    `window.ChronicleRuntime?.hasActiveCharacter?.() && window.PerpetualDuskV41?.session?.getSession?.().heroMeta?.heroName === ${JSON.stringify(heroName)}`,
    15000,
  );
}

async function savePng(tab, filename) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const b64 = await tab.screenshot();
  const out = path.join(EVIDENCE_DIR, filename);
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  assert.ok(fs.statSync(out).size > 4096, `Screenshot ${filename} must be non-empty PNG`);
}

async function runStageReplayInDesktopTab(tab) {
  const replayMetrics = await tab.evalJs(`(async () => {
    document.getElementById('btnV41CloseArchiveOverlay')?.click();
    document.querySelector('[data-tab="battle"]')?.click();
    const sb = window.StageBridge;
    await sb.preloadNanoBananaAssets();
    const sl = window.ChronicleRuntime.getActiveSlot();
    const d1 = sl.dagNodes.find(n => n.depth === 1);
    if (d1) window.ChronicleRuntime.advanceToDagNode(d1.nodeId, false);
    window.Game.paused = false;
    window.stepSingleTick();
    const liveW = window.ChronicleRuntime.v4Session?.getLiveWorld?.();
    for (const e of window.Game.combat.enemies) { e.hp = 12000; e.maxHp = 12000; }
    for (const we of (liveW?.enemies || [])) { we.life = 12000; we.maxLife = 12000; }

    let peakPops = 0;
    let peakRings = 0;
    for (const speedMult of [1, 5]) {
      window.Game.speedMult = speedMult;
      for (let i = 0; i < 60; i++) {
        window.stepSingleTick();
        if (i % 10 === 0) {
          sb.applyThemeToDom(speedMult === 1 ? 'hd2d_diorama' : 'fc_8bit', false);
          sb.paintBattleCanvasNow?.(0.5);
        }
        peakPops = Math.max(peakPops, sb.pops.length);
        peakRings = Math.max(peakRings, sb.v47Feedback.catalysisRingsByTarget.size);
      }
    }
    window.Game.speedMult = 1;
    window.Game.combat.enemyStatusV42 = {
      ...(window.Game.combat.enemyStatusV42 || {}),
      pendingDeathEventsV46: [{ kind: 'fire_enchanted_burst', remainingFrames: 18, dueFrame: (window.Game.combat.tick || 0) + 18 }],
    };
    sb.applyThemeToDom('hd2d_diorama', false);
    sb.paintBattleCanvasNow?.(0.5);
    return {
      peakPops,
      peakRings,
      enemyCount: window.Game.combat.enemies.length,
      emberDrawn: sb._lastEmberRingTelemetryV46?.drawnCount || 0,
    };
  })()`);
  await savePng(tab, '05_stage_hd2d_plague_catalysis_1280x800.png');
  await tab.evalJs(`(() => {
    const sb = window.StageBridge;
    sb.applyThemeToDom('fc_8bit', false);
    sb.setLowFxMode(true, false);
    sb.paintBattleCanvasNow?.(0.5);
  })()`);
  await savePng(tab, '06_stage_fc8_lowfx_and_ember_1280x800.png');
  assert.ok(replayMetrics.peakPops <= 18, `Peak pops ${replayMetrics.peakPops} exceeded cap 18`);
  assert.ok(replayMetrics.peakRings <= Math.max(1, replayMetrics.enemyCount), 'Catalysis rings exceeded 1 per target');
  assert.ok(replayMetrics.emberDrawn >= 1, '1.0s ember warning ring must draw on top layer');
  return replayMetrics;
}

async function captureDesktopAndStageEvidence(webUrl) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m07-desk-'));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, { width: 1280, height: 800, mobile: false });
    await tab.waitFor(READY_EXPR, 20000);
    await tab.evalJs(`(() => {
      const sel = document.getElementById('selV41MasteryId');
      if (sel) { sel.value = '2B'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    })()`);
    await savePng(tab, '01_campfire_21_masteries_1280x800.png');

    await createHeroInTab(tab, '封版疫毒师', '2B');
    await tab.evalJs(`(async () => {
      const sl = window.ChronicleRuntime.getActiveSlot();
      sl.level = 20;
      await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
      document.querySelector('[data-tab="character"]')?.click();
      document.querySelector('[data-char-subtab="skills"]')?.click();
      window.renderAll?.();
      for (let i = 0; i < 6; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
      for (let i = 0; i < 4; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
      document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]')?.click();
      await window.waitForV41SettlementDrainV4?.();
      document.getElementById('btnHudOpenV41Panel')?.click();
    })()`);
    await savePng(tab, '04_offline_4reasons_and_archive_1280x800.png');

    const replayMetrics = await runStageReplayInDesktopTab(tab);
    assert.equal(tab.pageErrors.length, 0);
    await tab.close();
    return replayMetrics;
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function captureNarrowMobileEvidence(webUrl) {
  const profile390 = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m07-mob390-'));
  let b390 = null;
  try {
    b390 = await launchChromiumCdp(profile390);
    const tab390 = await b390.openTab(webUrl, { width: 390, height: 844, mobile: true });
    await tab390.waitFor(READY_EXPR, 20000);
    await createHeroInTab(tab390, '圣环骑士', '5C');
    await tab390.evalJs(`(async () => {
      const sl = window.ChronicleRuntime.getActiveSlot();
      sl.level = 12;
      await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
      document.querySelector('[data-tab="character"]')?.click();
      document.querySelector('[data-char-subtab="skills"]')?.click();
      window.renderAll?.();
      for (let i = 0; i < 6; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
      for (let i = 0; i < 3; i++) document.querySelector('[data-v44-pri-slot-card="U"] button[data-alloc-amt="1"]')?.click();
    })()`);
    await savePng(tab390, '02_character_5c_compact_cards_390x844.png');
    assert.equal(await tab390.evalJs(`Math.max(0, document.documentElement.scrollWidth - window.innerWidth)`), 0);
    assert.equal(tab390.pageErrors.length, 0);
    await tab390.close();
  } finally {
    if (b390) await b390.close();
    removeBrowserProfile(profile390);
  }

  const profile360 = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m07-mob360-'));
  let b360 = null;
  try {
    b360 = await launchChromiumCdp(profile360);
    const tab360 = await b360.openTab(webUrl, { width: 360, height: 800, mobile: true });
    await tab360.waitFor(READY_EXPR, 20000);
    await createHeroInTab(tab360, '直铸铁匠', '4B');
    await tab360.evalJs(`(() => {
      document.querySelector('[data-tab="workshop"]')?.click();
      document.getElementById('wsNavBtn_fp')?.click();
      document.querySelector('[data-ws-submode="W11_DEFENSE"]')?.click();
      window.renderAll?.();
    })()`);
    await savePng(tab360, '03_altar_w11_single_pool_360x800.png');
    const w11PoolBtns = await tab360.evalJs(`document.querySelectorAll('[data-ws-submode^="W11_"]').length`);
    assert.equal(w11PoolBtns, 2, '360x800 W11 pool buttons must stay deduplicated at 2');
    assert.equal(await tab360.evalJs(`Math.max(0, document.documentElement.scrollWidth - window.innerWidth)`), 0);
    assert.equal(tab360.pageErrors.length, 0);
    await tab360.close();
  } finally {
    if (b360) await b360.close();
    removeBrowserProfile(profile360);
  }
}

async function verifySinglefileCreateSaveAndColdReopen(singlefileUrl) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m07-sf-cold-'));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab1 = await browser.openTab(singlefileUrl, { width: 1280, height: 800, mobile: false });
    await tab1.waitFor(READY_EXPR, 20000);
    await createHeroInTab(tab1, '单文件冷开验证者', '4B');
    const before = await tab1.evalJs(`(async () => {
      window.Game.paused = true;
      const v41 = window.PerpetualDuskV41.session;
      await v41.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: v41.getSession().rev, claimId: v41.getSession().claimWatermark + 1,
        areaLevel: 10, goldGain: 777, dustGain: 5, rollEquipmentDrop: false, rollMaterialDrop: false,
      });
      await window.waitForV41SettlementDrainV4?.();
      await window.ChronicleRuntime.flushToIdb(true);
      const s = v41.getSession();
      return { heroName: s.heroMeta.heroName, rev: s.rev, gold: s.wallet.gold };
    })()`);
    assert.equal(tab1.pageErrors.length, 0);

    const holdTab = await browser.openTab('about:blank', { width: 1280, height: 800, mobile: false });
    await tab1.close();
    const tab2 = await browser.openTab(singlefileUrl, { width: 1280, height: 800, mobile: false });
    await holdTab.close();
    await tab2.waitFor(READY_EXPR, 20000);

    const after = await tab2.evalJs(`(async () => {
      const sb = window.StageBridge;
      await sb.preloadNanoBananaAssets();
      const s = window.PerpetualDuskV41.session.getSession();
      const spritesOk = ['vfx_plague_seed', 'vfx_plague_mist', 'vfx_plague_catalysis', 'vfx_bleed_rend'].every(
        k => sb.imgCache.hd2d_vfx[k]?.img?.naturalWidth > 0 && sb.imgCache.fc8_vfx[k]?.img?.naturalWidth > 0
      ) && ['status_plague_stack', 'status_bleed_stack'].every(
        k => sb.imgCache.hd2d_icons[k]?.naturalWidth > 0 && sb.imgCache.fc8_icons[k]?.naturalWidth > 0
      );
      return { heroName: s.heroMeta.heroName, rev: s.rev, gold: s.wallet.gold, spritesOk };
    })()`);
    assert.equal(after.heroName, '单文件冷开验证者');
    assert.equal(after.rev, before.rev);
    assert.equal(after.gold, before.gold);
    assert.equal(after.spritesOk, true, 'Singlefile cold reopen must decode all 12 V4.7 inline WebP sprites');
    assert.equal(tab2.pageErrors.length, 0);
    await tab2.close();
    return { before, after };
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

async function main() {
  const singlefilePath = path.join(ROOT, 'dist-singlefile', 'index.html');
  assert.ok(fs.existsSync(singlefilePath), 'dist-singlefile/index.html must exist before M07 browser gate');
  const externalOrigin = process.env.STATIC_DIST_ORIGIN || '';
  let previewWeb = null;
  let webUrl = externalOrigin ? `${externalOrigin}/` : '';
  if (!webUrl) {
    const port = await getFreePort();
    previewWeb = await startVitePreviewServer(ROOT, port);
    webUrl = previewWeb.url;
  }
  try {
    const replayMetrics = await captureDesktopAndStageEvidence(webUrl);
    await captureNarrowMobileEvidence(webUrl);
    const singlefileCold = await verifySinglefileCreateSaveAndColdReopen(pathToFileURL(singlefilePath).href);
    const outJson = reportPath('V47_STAGE_REPLAY_TELEMETRY.json', ROOT);
    fs.writeFileSync(outJson, JSON.stringify({
      generatedAt: new Date().toISOString(),
      evidenceScreenshots: fs.readdirSync(EVIDENCE_DIR).sort(),
      replayMetrics,
      singlefileCold,
    }, null, 2) + '\n', 'utf8');
    console.log('[V4.7 M07 Browser Release Evidence GREEN] 6 screenshots, 1x/5x stage replay & dist-singlefile cold-reopen verified.');
  } finally {
    if (previewWeb) await previewWeb.close();
  }
}

main().catch((err) => {
  console.error('[V4.7 M07 Browser Release Evidence FAILED]', err);
  process.exit(1);
});
