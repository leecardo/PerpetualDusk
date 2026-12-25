#!/usr/bin/env node
// Phase entry: reuse targeted-loot vectors and prove the online cross-store path in Chromium.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
if (!process.argv.includes('--browser-only')) {
  for (const script of ['test_v42_07_targeted_loot.mjs', 'test_v42_08_material_economy_and_payment.mjs']) {
    execFileSync(process.execPath, [`scripts/v42/${script}`], { cwd: root, stdio: 'inherit' });
  }
}

const server = await startStaticDistServer(`${root}dist`);
let browser;
try {
  browser = await launchChromiumBrowser();
  const { cdp } = await browser.openTab(server.origin);
  await cdp.waitFor('window.PerpetualDuskV41?.tabLeaseCoordinator?.hasVerifiedActiveLease() && window.ChronicleRuntime?.initialized');
  await cdp.evalAsync(`document.getElementById('btnV41CreateFreshHero').click();`);
  await cdp.waitFor('Boolean(ChronicleRuntime.getActiveSlot()?._v41CreatedLogicalMs) && PerpetualDuskV41.session.getSession().rev >= 1');
  await cdp.evalAsync(`
    Game.paused = true;
    const cr = ChronicleRuntime, sl = cr.getActiveSlot();
    // Calibrate only the fixture's progression; combat and loot run through production entry points.
    sl.level = 68; sl.difficulty = 'hell';
    sl.charBuild = { ...(sl.charBuild || {}), allocationVersion: 1, priSkills: [15, 15, 10, 5, 0, 0], secSkills: [0, 0, 0, 0], str: 80, dex: 40, vit: 180, ene: 35 };
    sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    sl.clearedDifficulties = ['normal', 'nightmare'];
    sl.unlockedActsByDiff = { normal: [1], nightmare: [1], hell: [1] };
    await syncV41HeroProgressionFromHostSlotV4(sl);
    await cr.flushToIdb(true);
    await cr.waitForPendingHostSaves();
    document.querySelector('[data-tab="battle"]')?.click();
    document.getElementById('btnTrackModeWaypoint').click();
    document.querySelector('[data-wp-preview="wp_a1_crypt"]').click();
    document.querySelector('[data-wp-request-go="wp_a1_crypt"]').click();
    document.querySelector('[data-wp-confirm-go="wp_a1_crypt"]').click();
    await cr.waitForPendingHostSaves();
  `);
  const result = await cdp.evalAsync(`
    const cr = ChronicleRuntime;
    const before = PerpetualDuskV41.session.getSession();
    const waves = [];
    let ticks = 0;
    Game.paused = false;
    for (; ticks < 30000 && cr.getActiveSlot().waypointCycleIndex === 1; ticks++) {
      const previous = cr.getActiveSlot().waypointWaveNumber;
      Game.combat.hero.hp = Game.combat.hero.maxHp;
      stepSingleTick();
      if (cr.getActiveSlot().waypointWaveNumber !== previous) {
        await waitForV41SettlementDrainV4();
        await cr.waitForPendingHostSaves();
        const sl = cr.getActiveSlot(), env = PerpetualDuskV41.session.getSession();
        waves.push({ wave: previous, next: sl.waypointWaveNumber, cycle: sl.waypointCycleIndex,
          claims: env.claimWatermark - before.claimWatermark, pity: env.lootProgress.miMissCounts });
      }
    }
    Game.paused = true;
    await waitForV41SettlementDrainV4();
    await cr.waitForPendingHostSaves();
    const env = PerpetualDuskV41.session.getSession(), sl = cr.getActiveSlot();
    return { ticks, waves, failure: getV41SettlementFailureV4(),
      goldGain: env.wallet.gold - before.wallet.gold, xp: sl.xp,
      slotId: sl._v41SlotId, characterId: sl._v41CreatedLogicalMs,
      watermark: env.claimWatermark, wallet: env.wallet, pity: env.lootProgress,
      rng: env.runtime.rng, cycle: sl.waypointCycleIndex, wave: sl.waypointWaveNumber,
      worldEventPct: cr.getActiveRealmObj().pandemonium.worldEventPct };
  `);
  assert.equal(result.failure, null);
  assert.ok(result.ticks < 30000, 'Five actual combat waves must finish');
  assert.deepEqual(result.waves.map(w => [w.wave, w.next, w.cycle, w.claims]),
    [[1, 2, 1, 1], [2, 3, 1, 2], [3, 4, 1, 3], [4, 5, 1, 4], [5, 1, 2, 5]]);
  for (const wave of result.waves.slice(0, 4)) {
    assert.deepEqual(wave.pity ?? {}, {}, 'Ordinary waves must not touch named-MI pity');
  }
  assert.ok(Object.keys(result.waves[4].pity).length > 0, 'Wave 5 must evaluate eligible named MI');
  assert.ok(result.goldGain > 0 && result.xp > 0, 'Wallet and host XP must actually advance');
  assert.ok(result.worldEventPct >= 10, 'Five Hell waypoint waves must persist material progress');
  assert.deepEqual(cdp.getPageErrors(), []);

  await cdp.send('Page.reload');
  await cdp.waitFor('window.PerpetualDuskV41?.tabLeaseCoordinator?.hasVerifiedActiveLease() && window.ChronicleRuntime?.initialized && Boolean(ChronicleRuntime.getActiveSlot()?._v41SlotId)');
  await cdp.waitFor(`PerpetualDuskV41.session.getSession().slotId === ${JSON.stringify(result.slotId)}`);
  const cold = await cdp.evalAsync(`
    Game.paused = true;
    const env = PerpetualDuskV41.session.getSession(), sl = ChronicleRuntime.getActiveSlot();
    return { slotId: sl._v41SlotId, characterId: sl._v41CreatedLogicalMs,
      watermark: env.claimWatermark, wallet: env.wallet, pity: env.lootProgress,
      rng: env.runtime.rng, cycle: sl.waypointCycleIndex, wave: sl.waypointWaveNumber,
      worldEventPct: ChronicleRuntime.getActiveRealmObj().pandemonium.worldEventPct };
  `);
  for (const key of Object.keys(cold)) assert.deepEqual(cold[key], result[key], `Cold reload: ${key}`);
  assert.deepEqual(cdp.getPageErrors(), []);
  const continued = await cdp.evalAsync(`
    const start = PerpetualDuskV41.session.getSession().claimWatermark;
    Game.paused = false;
    for (let tick = 0; tick < 15000; tick++) {
      const previous = ChronicleRuntime.getActiveSlot().waypointWaveNumber;
      Game.combat.hero.hp = Game.combat.hero.maxHp;
      stepSingleTick();
      if (ChronicleRuntime.getActiveSlot().waypointWaveNumber !== previous) {
        Game.paused = true;
        await waitForV41SettlementDrainV4();
        await ChronicleRuntime.waitForPendingHostSaves();
        return { claims: PerpetualDuskV41.session.getSession().claimWatermark - start, failure: getV41SettlementFailureV4() };
      }
    }
    throw new Error('Post-reload combat failed to finish a wave');
  `);
  assert.deepEqual(continued, { claims: 1, failure: null }, 'Reload must allow earning the next wave, not replay an old receipt');
  const town = await cdp.evalAsync(`
    ChronicleRuntime.triggerEmergencyTownPortal();
    const sl = ChronicleRuntime.getActiveSlot();
    return { mode: sl.battleTrackMode, node: ChronicleRuntime.getCurrentDagNode().nodeId, hold: sl._manualCampHold, enemies: Game.combat.enemies.length };
  `);
  assert.deepEqual(town, { mode: 'expedition', node: 'd0_camp', hold: true, enemies: 0 });
  const defeatTown = await cdp.evalAsync(`
    const cr = ChronicleRuntime, sl = cr.getActiveSlot();
    sl.battleTrackMode = 'waypoint'; sl._manualCampHold = false;
    cr.settleDefeat('regression fixture');
    return { mode: sl.battleTrackMode, node: cr.getCurrentDagNode().nodeId, hold: sl._manualCampHold, hp: Game.combat.hero.hp };
  `);
  assert.equal(defeatTown.mode, 'expedition');
  assert.equal(defeatTown.node, 'd0_camp');
  assert.equal(defeatTown.hold, true);
  assert.ok(defeatTown.hp > 0);
  console.log(`[V4.2 P3 GREEN] Targeted loot/material vectors + real five-wave cross-store settlement, cold reload, next-wave continuation & camp return (${result.ticks} ticks).`);
} finally {
  await browser?.shutdown();
  await server.close();
}
