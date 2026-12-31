import assert from 'node:assert/strict';
import { launchChromiumBrowser, startStaticDistServer } from './cdp_browser_harness.mjs';

export async function auditProgression() {
  const server = await startStaticDistServer('dist');
  let browser;
  try {
    browser = await launchChromiumBrowser();
    const { cdp } = await browser.openTab(server.origin);
    await cdp.waitFor('window.ChronicleRuntime?.initialized');
    await cdp.evalAsync(`
      const created = ChronicleRuntime.createNewCharacterSlot('先驱','softcore','storm_sorcery','shadow_assassin','pure_zero_legacy_lv1');
      if (created && window.PerpetualDuskV41?.syncV41FromHostHero) {
        await window.PerpetualDuskV41.syncV41FromHostHero(created.heroName, created.realm, created.primaryMastery, created.charBuild?.doctrine || 'A', created.slotId);
      }
    `);
    return await runProgression(cdp);
  } finally {
    await browser?.shutdown();
    await server.close();
  }
}

export async function runProgression(cdp) {
  const result = await cdp.evalAsync(`
    const cr = window.ChronicleRuntime, gear = window.PerpetualDuskV41.session;
    const sl = cr.getActiveSlot();
    if (sl.level !== 1 || sl.unlockedDifficulties.length !== 1) throw Error('not a fresh slot');
    window.AutoCruiseCore.cruiseMode = 'full_auto';
    window.Game.paused = false;
    const stages = [];
    for (const [origin, next, tickLimit] of [['normal', 'nightmare', 120000], ['nightmare', 'hell', 360000]]) {
      sl._manualCampHold = false;
      // Level-gap XP attenuation can leave a fresh auto-cruiser midway through Nightmare after 80 minutes.
      for (let tick = 0; tick < tickLimit && sl.difficulty === origin; tick++) {
        window.stepSingleTick();
        if (window.Game.combat?._awaitingWaveClearSettle || window.hasPendingV41SettlementsV4?.()) {
          await window.waitForV41SettlementDrainV4();
          document.getElementById('btnBattleQuickAutoEquip')?.click();
          await gear.waitForPendingWrites();
          await window.waitForV41SettlementDrainV4();
        }
        if (sl.difficulty === origin && tick % 100 === 0) await window.syncV41HeroProgressionFromHostSlotV4(sl);
      }
      await window.waitForV41SettlementDrainV4();
      await gear.waitForPendingWrites();
      if (sl.difficulty !== next || gear.getSession().difficulty !== next) {
        throw Error('Auto-promotion mismatch: ' + JSON.stringify({ origin, next, host: sl.difficulty, gear: gear.getSession().difficulty }));
      }
      stages.push([origin, sl.difficulty, sl.level, sl.currentNodeId, sl.clearedDifficulties.slice(), gear.getSession().difficulty, gear.getSession().claimWatermark, sl._manualCampHold]);
      if (!sl.unlockedDifficulties.includes(next) || !sl.clearedDifficulties.includes(origin)) throw Error(JSON.stringify(stages));
    }
    return { stages, level: sl.level, difficulty: sl.difficulty, buildLevel: gear.getSession().build.level, v41Difficulty: gear.getSession().difficulty };
  `);
  assert.equal(result.difficulty, 'hell', JSON.stringify(result));
  assert.equal(result.v41Difficulty, 'hell', JSON.stringify(result));
  assert.ok(result.level > 1 && result.level === result.buildLevel, JSON.stringify(result));
  return JSON.stringify(result);
}
