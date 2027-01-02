#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 (M08) · Real-Chromium Browser Verification for Belt Supply Countdown HUD,
 * Power-Save 1 Hz Passive Refresh, Character Switch & Reload Belt Persistence, Expedition Boss
 * Repeat-Decay / Hell D15 Finale Destination Badges, Tiered Waypoint Qualification & Legacy Save Migration.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { launchIsolatedPerfBrowserV49 } from './m00_perf_fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

async function seedHeroAndVerifyHudAndPowerSave(br, origin) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const snap = await p.evalJs(`(async () => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (fn()) return;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw new Error('M08 seed timeout');
    };
    await wait(() => Boolean(document.getElementById('btnV41CreateFreshHero')));
    document.getElementById('inpV41HeroName').value = '补给巡检一号';
    document.getElementById('selV41Domain').value = 'normal';
    document.getElementById('selV41MasteryId').value = '1A';
    document.getElementById('btnV41CreateFreshHero').click();
    await wait(() => PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === '补给巡检一号');
    Game.paused = true;
    const sl = ChronicleRuntime.getActiveSlot();
    const campBtnTxt = document.getElementById('btnRefillBelt')?.textContent?.trim() ?? '';

    // Move to D1 battle node and inspect countdown in Normal (N=3)
    const d1 = sl.dagNodes.find((n) => n.depth === 1) || sl.dagNodes[1];
    sl.currentNodeId = d1.nodeId;
    sl.battleTrackMode = 'expedition';
    sl.beltState = { heal: 2, mana: 3, rejuv: 1 };
    sl.beltSupplyWaveProgress = { remainder: 1, interval: 3 };
    Game.combat.belt = { heal: 2, mana: 3, rejuv: 1 };
    Game.combat.enemies = [{ id: 'e1', name: '沉沦魔', hp: 100, maxHp: 100, isBoss: false }];
    renderAll();
    const normalRem2Txt = document.getElementById('btnRefillBelt')?.textContent?.trim() ?? '';
    const drawerRem2Txt = document.getElementById('btnDrawerRefill')?.textContent?.trim() ?? '';
    const remAttr2 = document.getElementById('btnRefillBelt')?.getAttribute('data-belt-supply-rem') ?? '';

    // Enable Power-Save mode and verify ~1 Hz passive coalescing updates HUD countdown
    document.getElementById('btnTogglePowerSave').click();
    const psAttrOn = document.documentElement.getAttribute('data-power-save');
    sl.beltSupplyWaveProgress = { remainder: 2, interval: 3 };
    Game.paused = false;
    await new Promise((r) => setTimeout(r, 1250));
    Game.paused = true;
    renderAll();
    const psRem1Txt = document.getElementById('btnRefillBelt')?.textContent?.trim() ?? '';
    const psRem1Attr = document.getElementById('btnRefillBelt')?.getAttribute('data-belt-supply-rem') ?? '';
    document.getElementById('btnTogglePowerSave').click();
    const psAttrOff = document.documentElement.getAttribute('data-power-save');

    Game.combat.enemies = [];
    renderAll();
    const outOfCampPausedTxt = document.getElementById('btnRefillBelt')?.textContent?.trim() ?? '';
    await PerpetualDuskV41.session?.waitForPendingWrites?.();
    await ChronicleRuntime.flushToIdb(true);
    return {
      slotIdA: sl.slotId,
      campBtnTxt,
      normalRem2Txt,
      drawerRem2Txt,
      remAttr2,
      psAttrOn,
      psAttrOff,
      psRem1Txt,
      psRem1Attr,
      outOfCampPausedTxt,
    };
  })()`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();

  assert.equal(snap.campBtnTxt, '已补满');
  assert.equal(snap.normalRem2Txt, '再清 2 波：红+1 蓝+1');
  assert.equal(snap.drawerRem2Txt, '再清 2 波：红+1 蓝+1');
  assert.equal(snap.remAttr2, '2');
  assert.equal(snap.psAttrOn, '1');
  assert.equal(snap.psAttrOff, '0');
  assert.equal(snap.psRem1Txt, '再清 1 波：红+1 蓝+1');
  assert.equal(snap.psRem1Attr, '1');
  assert.equal(snap.outOfCampPausedTxt, '再清 1 波：红+1 蓝+1（回营补满）');
  return snap.slotIdA;
}

async function verifyReloadSwitchAndCampMuster(br, origin, slotIdA) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const afterReload = await p.evalJs(`(async (slotIdA) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (fn()) return;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw new Error('M08 reload wait timeout');
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && ChronicleRuntime.getActiveSlot()?.slotId === slotIdA));
    Game.paused = true;
    renderAll();
    const reloadCounts = {
      heal: document.getElementById('potCountHeal')?.textContent?.trim(),
      mana: document.getElementById('potCountMana')?.textContent?.trim(),
      rejuv: document.getElementById('potCountRejuv')?.textContent?.trim(),
      rem: ChronicleRuntime.getActiveSlot().beltSupplyWaveProgress?.remainder,
      btnAttr: document.getElementById('btnRefillBelt')?.getAttribute('data-belt-supply-rem'),
    };

    // Create Hero B and switch back to Hero A: Hero A must NOT receive free 4/4/4 potions
    SanctuaryBuildAndCodex?.openCampfireHall?.();
    document.getElementById('inpV41HeroName').value = '补给巡检二号';
    document.getElementById('selV41Domain').value = 'normal';
    document.getElementById('selV41MasteryId').value = '2A';
    document.getElementById('btnV41CreateFreshHero').click();
    await wait(() => PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === '补给巡检二号');
    Game.paused = true;
    renderAll();
    const heroBBelt = { ...Game.combat.belt };

    ChronicleRuntime.renderExpeditionAndSlotsUI();
    document.querySelector('[data-switch-slot="' + slotIdA + '"]').click();
    await wait(() => ChronicleRuntime.getActiveSlot()?.slotId === slotIdA && PerpetualDuskV41.session?.getSession?.()?.heroMeta?.heroName === '补给巡检一号');
    Game.paused = true;
    renderAll();
    const afterSwitchBack = {
      belt: { ...Game.combat.belt },
      rem: ChronicleRuntime.getActiveSlot().beltSupplyWaveProgress?.remainder,
    };

    // Return Hero A to d0_camp and click free refill button -> 4/4/4 and remainder=0
    const slA = ChronicleRuntime.getActiveSlot();
    slA.battleTrackMode = 'expedition';
    slA.currentNodeId = 'd0_camp';
    Game.combat.enemies = [];
    renderAll();
    const campNeedRefillTxt = document.getElementById('btnRefillBelt')?.textContent?.trim() ?? '';
    document.getElementById('btnRefillBelt').click();
    renderAll();
    const afterCampMuster = {
      belt: { ...Game.combat.belt },
      slotBelt: { ...slA.beltState },
      rem: slA.beltSupplyWaveProgress?.remainder,
      btnTxt: document.getElementById('btnRefillBelt')?.textContent?.trim() ?? '',
    };
    await ChronicleRuntime.flushToIdb(true);
    return { reloadCounts, heroBBelt, afterSwitchBack, campNeedRefillTxt, afterCampMuster };
  })(${JSON.stringify(slotIdA)})`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();

  assert.deepEqual(afterReload.reloadCounts, { heal: '2/4', mana: '3/4', rejuv: '1/4', rem: 2, btnAttr: '1' });
  assert.deepEqual(afterReload.heroBBelt, { rejuv: 4, heal: 4, mana: 4 });
  assert.deepEqual(afterReload.afterSwitchBack, { belt: { rejuv: 1, heal: 2, mana: 3 }, rem: 2 });
  assert.equal(afterReload.campNeedRefillTxt, '免费补满');
  assert.deepEqual(afterReload.afterCampMuster, {
    belt: { rejuv: 4, heal: 4, mana: 4 },
    slotBelt: { rejuv: 4, heal: 4, mana: 4 },
    rem: 0,
    btnTxt: '已补满',
  });
}

async function verifyBossBadgesInBrowser(br, origin, slotIdA) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const ui = await p.evalJs(`(async (slotIdA) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('M08 boss UI wait timeout');
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && ChronicleRuntime.getActiveSlot()?.slotId === slotIdA));
    Game.paused = true;
    const sl = ChronicleRuntime.getActiveSlot();
    sl.level = 82;
    sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    sl.clearedDifficulties = ['normal', 'nightmare', 'hell'];
    sl.unlockedHellTormentTier = 3;
    sl.maxHellTormentUnlocked = 3;
    sl.unlockedActsByDiff = { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1, 2, 3, 4, 5] };
    sl.difficulty = 'hell';
    sl.hellTormentTier = 0;
    sl.battleTrackMode = 'expedition';
    const d3Boss = sl.dagNodes.find((n) => n.depth === 3 && n.type === 'boss') || { nodeId: 'd3_boss', depth: 3, act: 1, type: 'boss', name: '安达利尔', lvl: 80 };
    if (!sl.dagNodes.includes(d3Boss)) sl.dagNodes.push(d3Boss);
    sl.currentNodeId = d3Boss.nodeId;
    sl.expeditionRunIdV491 = 'exp491:test_m08_run';
    sl.expeditionBossClearsInRunV491 = {};
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const firstAttr = document.querySelector('#dagDepthStepper [data-v491-boss-reward]')?.getAttribute('data-v491-boss-reward') ?? '';
    const firstHud = document.getElementById('deliriumMetricsHud')?.textContent ?? '';

    sl.expeditionBossClearsInRunV491['exp491:test_m08_run:hell:wt0:boss_act1_andariel'] = 1;
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const repeatAttr = document.querySelector('#dagDepthStepper [data-v491-boss-reward]')?.getAttribute('data-v491-boss-reward') ?? '';
    const repeatHud = document.getElementById('deliriumMetricsHud')?.textContent ?? '';

    const d15Boss = sl.dagNodes.find((n) => n.depth === 15 && n.type === 'boss') || { nodeId: 'd15_boss', depth: 15, act: 5, type: 'boss', name: '巴尔', lvl: 85 };
    if (!sl.dagNodes.includes(d15Boss)) sl.dagNodes.push(d15Boss);
    sl.currentNodeId = d15Boss.nodeId;
    AutoCruiseCore.enabled = true;
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const d15AutoAttr = document.querySelector('#dagDepthStepper [data-v491-d15-dest]')?.getAttribute('data-v491-d15-dest') ?? '';
    const d15AutoHud = document.getElementById('deliriumMetricsHud')?.textContent ?? '';

    AutoCruiseCore.enabled = false;
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const d15ManualAttr = document.querySelector('#dagDepthStepper [data-v491-d15-dest]')?.getAttribute('data-v491-d15-dest') ?? '';
    const d15ManualHud = document.getElementById('deliriumMetricsHud')?.textContent ?? '';
    await ChronicleRuntime.flushToIdb(true);
    return { firstAttr, firstHud, repeatAttr, repeatHud, d15AutoAttr, d15AutoHud, d15ManualAttr, d15ManualHud };
  })(${JSON.stringify(slotIdA)})`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
  assert.equal(ui.firstAttr, 'first_100');
  assert.match(ui.firstHud, /100% 完整奖励/);
  assert.equal(ui.repeatAttr, 'repeat_50');
  assert.match(ui.repeatHud, /掉装率 50%/);
  assert.equal(ui.d15AutoAttr, 'camp_restart_d1');
  assert.match(ui.d15AutoHud, /返营重开 D1/);
  assert.equal(ui.d15ManualAttr, 'camp_standby_wp_baal');
  assert.match(ui.d15ManualHud, /返营待命/);
}

async function verifyWaypointQualAndMephistoBiasInBrowser(br, origin, slotIdA) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const ui = await p.evalJs(`(async (slotIdA) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('M08 WP UI wait timeout');
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && ChronicleRuntime.getActiveSlot()?.slotId === slotIdA));
    Game.paused = true;
    const sl = ChronicleRuntime.getActiveSlot();
    sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    sl.clearedDifficulties = ['normal', 'nightmare', 'hell'];
    sl.unlockedHellTormentTier = 3;
    sl.maxHellTormentUnlocked = 3;
    sl.unlockedActsByDiff = { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1, 2, 3, 4, 5] };
    sl.battleTrackMode = 'waypoint';
    sl.activeWaypointId = 'wp_a3_mephisto';
    sl.difficulty = 'nightmare';
    sl.waypointOfflineQualByKey = {};
    document.getElementById('btnTrackModeWaypoint')?.click();
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    document.querySelector('[data-wp-act-tab="3"]')?.click();
    document.querySelector('[data-wp-preview="wp_a3_mephisto"]')?.click();
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const nmWpHtml = document.getElementById('waypointDirectPanel')?.textContent ?? '';

    sl.difficulty = 'hell';
    sl.hellTormentTier = 0;
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const hellWt0InitTxt = document.getElementById('waypointDirectPanel')?.textContent ?? '';

    sl.waypointOfflineQualByKey['wp_a3_mephisto:hell:wt0'] = {
      status: 'reverify_build_changed', reverifyReason: 'build_changed',
      completedRounds: 9, reverifyCompletedWaves: 4, fingerprint: 'fp_old',
      nextWave: 5, samples: [],
    };
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const hellWt0BuildChangeTxt = document.getElementById('waypointDirectPanel')?.textContent ?? '';

    sl.hellTormentTier = 1;
    ChronicleRuntime.renderExpeditionAndSlotsUI();
    const hellWt1Txt = document.getElementById('waypointDirectPanel')?.textContent ?? '';
    return { nmWpHtml, hellWt0InitTxt, hellWt0BuildChangeTxt, hellWt1Txt };
  })(${JSON.stringify(slotIdA)})`);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
  assert.match(ui.nmWpHtml, /0\/3\s*轮|15\s*波/);
  assert.match(ui.hellWt0InitTxt, /0\/9\s*轮|45\s*波/);
  assert.match(ui.hellWt0InitTxt, /×1\.6/);
  assert.match(ui.hellWt0BuildChangeTxt, /4\/15\s*波|15\s*波/);
  assert.match(ui.hellWt1Txt, /×2\.1/);
}

async function seedLegacyPreV491SlotInBrowser(br, origin, slotIdA) {
  const p = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const seeded = await p.evalJs(`(async (slotIdA) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('M08 legacy seed wait timeout');
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && ChronicleRuntime.getActiveSlot()?.slotId === slotIdA));
    const sl = ChronicleRuntime.getActiveSlot();
    sl.difficulty = 'hell';
    sl.hellTormentTier = 0;
    sl.battleTrackMode = 'waypoint';
    sl.activeWaypointId = 'wp_a3_travincal';
    sl.waypointOfflineQualByKey = {
      'wp_a3_travincal:hell:wt0': {
        status: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
        fingerprint: 'legacy_v490_fp', nextWave: 1, samples: [],
      },
    };
    await ChronicleRuntime.flushToIdb(true);
    const hostAdapter = ChronicleRuntime.getStorageAdapter();
    const det = await hostAdapter.loadRollingBufferDetailed('A');
    const b = JSON.parse(JSON.stringify(det.bundle));
    for (const s of b.slots || []) {
      delete s.beltState;
      delete s.beltSupplyWaveProgress;
      delete s.beltMusterEpochV491;
      delete s.v491OfflineQualSchema;
    }
    const coreJson = JSON.stringify({
      slots: b.slots, realms: b.realms, itemsLedger: b.itemsLedger, activeSlotId: b.activeSlotId,
    });
    const bytes = new TextEncoder().encode(coreJson);
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c ^= bytes[i];
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    b.checksumCrc32 = ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
    b.savedAt = (Number(b.savedAt) || Date.now()) + 1000;
    await hostAdapter.saveRollingBuffer('A', b);
    await hostAdapter.saveRollingBuffer('B', b);
    ChronicleRuntime.flushToIdb = async () => {};
    return { ok: true };
  })(${JSON.stringify(slotIdA)})`);
  assert.equal(seeded.ok, true);
  assert.deepEqual(p.pageErrors, []);
  await p.closeTab();
}

async function verifyLegacySaveMigrationInBrowser(br, origin, slotIdA) {
  await seedLegacyPreV491SlotInBrowser(br, origin, slotIdA);
  const p3 = await br.openPage(`${origin}/`, { width: 1280, height: 800 });
  const postReload = await p3.evalJs(`(async (slotIdA) => {
    const wait = async (fn, ms = 10000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error('M08 post-migration wait timeout');
    };
    await wait(() => Boolean(window.ChronicleRuntime?.initialized && ChronicleRuntime.getActiveSlot()?.slotId === slotIdA));
    Game.paused = true;
    renderAll();
    const sl = ChronicleRuntime.getActiveSlot();
    const rec = sl.waypointOfflineQualByKey?.['wp_a3_travincal:hell:wt0'];
    return {
      schema: sl.v491OfflineQualSchema,
      belt: { ...Game.combat.belt },
      progress: { ...sl.beltSupplyWaveProgress },
      qualStatus: rec?.status,
      qualReason: rec?.reverifyReason,
      qualRounds: rec?.completedRounds,
    };
  })(${JSON.stringify(slotIdA)})`);
  assert.deepEqual(p3.pageErrors, []);
  await p3.closeTab();
  assert.equal(postReload.schema, 'v4.9.1');
  assert.deepEqual(postReload.belt, { rejuv: 4, heal: 4, mana: 4 });
  assert.deepEqual(postReload.progress, { remainder: 0, interval: 5 });
  assert.equal(postReload.qualStatus, 'locked');
  assert.equal(postReload.qualReason, 'initial');
  assert.equal(postReload.qualRounds, 0);
}

const extOrigin = process.env.STATIC_DIST_ORIGIN;
const srv = extOrigin ? null : await startStaticDistServer(path.join(ROOT, 'dist'));
const origin = extOrigin || srv.origin;
try {
  const br = await launchIsolatedPerfBrowserV49();
  try {
    const slotIdA = await seedHeroAndVerifyHudAndPowerSave(br, origin);
    await verifyReloadSwitchAndCampMuster(br, origin, slotIdA);
    await verifyBossBadgesInBrowser(br, origin, slotIdA);
    await verifyWaypointQualAndMephistoBiasInBrowser(br, origin, slotIdA);
    await verifyLegacySaveMigrationInBrowser(br, origin, slotIdA);
  } finally {
    await br.close();
  }
  console.log('[V4.9.1 M08 Browser Balance HUD, Belt Persistence, Boss Badges & Qualification GREEN]');
} finally {
  await srv?.close();
}
