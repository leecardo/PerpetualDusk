import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';

const server = await startStaticDistServer(resolve('dist'));
let browser;
try {
  browser = await launchChromiumBrowser();
  const { cdp } = await browser.openTab(server.origin, { width: 390, height: 844, mobile: true });
  await cdp.waitFor('window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.tabLeaseCoordinator?.hasVerifiedActiveLease()');
  await cdp.evalAsync(`
    document.querySelector('#selV41MasteryId').value = '1A';
    document.querySelector('#btnV41CreateFreshHero').click();
  `);
  await cdp.waitFor('Boolean(ChronicleRuntime.getActiveSlot()?._v41CreatedLogicalMs) && PerpetualDuskV41.session.getSession().rev >= 1');
  const samples = await cdp.evalAsync(`
    Game.paused = true;
    const cr = ChronicleRuntime, sl = cr.getActiveSlot(), live = PerpetualDuskV41.session;
    Object.assign(sl, { level: 90, xp: 0, unlockedActsByDiff: { normal: [1] }, clearedDifficulties: ['normal'] });
    sl.charBuild = { allocationVersion: 1, doctrine: 'A', branchChoice: 'L', secDoctrine: 'A',
      secMode: 'dual_class', priSkills: [15, 15, 10, 5, 0, 0], secSkills: [0, 0, 0, 0],
      str: 40, dex: 40, vit: 260, ene: 105 };
    await syncV41HeroProgressionFromHostSlotV4(sl);
    cr.v4Session.syncFromShellSlot(sl);
    await cr.flushToIdb(true);
    if (!cr.selectDirectWaypoint('wp_a1_countess')) throw new Error('Waypoint unavailable');
    await cr.waitForPendingHostSaves();
    const results = [], first = live.getSession().claimWatermark;
    for (let t = 0; t < 30000 && results.length < 15; t++) {
      const wave = sl.waypointWaveNumber;
      stepSingleTick();
      if (sl.waypointWaveNumber === wave) continue;
      await waitForV41SettlementDrainV4();
      await cr.waitForPendingHostSaves();
      const q = sl.waypointOfflineQualByKey[sl.offlineActiveKeyV42];
      results.push([wave, q.status, q.completedRounds, live.getSession().claimWatermark - first]);
      // Keep this eligibility fixture on the uninterrupted path: defeat resets all pending rounds.
      Game.combat.hero.hp = Game.combat.hero.maxHp;
    }
    return results;
  `);
  assert.equal(samples.length, 15);
  assert.deepEqual(samples[13], [4, 'verifying', 2, 14]);
  assert.deepEqual(samples[14], [5, 'unlocked', 3, 15]);

  const receipts = await cdp.evalAsync(`
    const cr = ChronicleRuntime, live = PerpetualDuskV41.session;
    const sl = cr.getActiveSlot(), q = sl.waypointOfflineQualByKey[sl.offlineActiveKeyV42];
    const seconds = Math.ceil(q.effectiveSamples.reduce((n, x) => n + x.ticks, 0) / 25);
    const out = [];
    for (const start of [100000, 500000]) {
      const before = live.getSession().claimWatermark;
      Game.paused = false;
      const departure = cr.beginOfflineInterval(start);
      Game.paused = true;
      await departure;
      const plan = live.getSession().offlinePlan;
      if (!plan?.snapshotV42?.durationPending) throw new Error('Departure missing');
      await cr.accrueOfflineSecondsFromClockGap(start + seconds * 1000);
      await cr.accrueOfflineSecondsFromClockGap(start + seconds * 2000);
      const paid = live.getSession().offlinePlan;
      out.push({ batch: paid.snapshotV42.batchId, done: paid.done, waves: paid.waves,
        claims: live.getSession().claimWatermark - before, remaining: cr.getUnclaimedOfflineSeconds() });
    }
    return out;
  `);
  assert.notEqual(receipts[0].batch, receipts[1].batch);
  for (const { done, waves, claims, remaining } of receipts) {
    assert.deepEqual({ done, waves, claims, remaining }, { done: 1, waves: 5, claims: 5, remaining: 0 });
  }
  assert.deepEqual(cdp.getPageErrors(), []);
  console.log('M10/M15: real 14/15 eligibility, two distinct five-wave intervals, duplicate resumes ignored');
} finally {
  await browser?.shutdown();
  await server.close();
}
