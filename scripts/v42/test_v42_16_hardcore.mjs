#!/usr/bin/env node
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { reportPath } from '../v41/release_version_meta.mjs';

// Serve an immutable copy of dist/ so concurrent esbuild checks never disturb the 5-minute hardcore soak.
const dir = mkdtempSync(join(tmpdir(), 'pd-hardcore-'));
let server, browser;
try {
  cpSync(resolve('dist'), dir, { recursive: true });
  server = await startStaticDistServer(dir);
  browser = await launchChromiumBrowser();
  const { cdp } = await browser.openTab('about:blank', { width: 1280, height: 844 });
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.navigate', { url: server.origin });
  await cdp.waitFor('window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.tabLeaseCoordinator?.hasVerifiedActiveLease()');
  await cdp.evalAsync(`
    document.querySelector('#inpV41HeroName').value = '硬核回归';
    document.querySelector('#selV41Domain').value = 'expert';
    document.querySelector('#selV41MasteryId').value = '1A';
    document.querySelector('#btnV41CreateFreshHero').click();
  `);
  await cdp.waitFor('PerpetualDuskV41.session.getSession().domain === "expert" && ChronicleRuntime.getActiveSlot().realm === "hardcore"');
  await cdp.evalAsync(`
    document.querySelector('[data-tab="battle"]').click();
    AutoCruiseCore.cruiseMode = 'full_auto';
    Game.paused = false;
    const cr = ChronicleRuntime, start = performance.now(), sl = cr.getActiveSlot();
    cr.advanceToDagNode(sl.dagNodes.find(n => n.depth === 1).nodeId);
    window.frames = [];
    window.firstDeath = null;
    window.pollBattle = setInterval(() => {
      const b = Game.combat, s = PerpetualDuskV41.session.getSession();
      const row = { ms: Math.round(performance.now() - start), frame: cr.v4Session.getLiveWorld().frame,
        node: sl.currentNodeId, level: sl.level, hp: b.hero.hp, maxHp: b.hero.maxHp,
        belt: { ...b.belt }, claim: s.claimWatermark, hold: Boolean(sl._manualCampHold),
        fallen: Boolean(sl.isFallenHardcore || s.expertPermadeathFrozen),
        foes: b.enemies.map(x => [x.name, x.hp, x.elapsed, x.totalF]) };
      if (frames.at(-1)?.frame !== row.frame || row.fallen !== frames.at(-1)?.fallen) frames.push(row);
      if (row.fallen && !firstDeath) window.firstDeath = frames.slice(-150);
      if (frames.length > 150) frames.shift();
      window.latest = row;
    }, 20);
  `);
  let last, reentries = 0;
  const history = [];
  do {
    await new Promise(resolve => setTimeout(resolve, 5000));
    last = await cdp.evalAsync('return latest;');
    history.push(last);
    if (last.hold && !last.fallen && last.node === 'd0_camp') {
      await cdp.evalAsync(`
        const cr = ChronicleRuntime, sl = cr.getActiveSlot();
        if (!sl.isFallenHardcore && sl._manualCampHold) cr.advanceToDagNode(sl.dagNodes.find(n => n.depth === 1).nodeId);
      `);
      reentries++;
    }
    if (history.length === 1 || history.length % 12 === 0) {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(reportPath('hardcore-' + history.length + '.png'), Buffer.from(shot.data, 'base64'));
      console.log('Hardcore', last.ms, 'ms', last.frame, 'frames', last.claim, 'claims');
    }
  } while (last.ms < 300000);
  const trace = await cdp.evalAsync('clearInterval(pollBattle); return { firstDeath, frames };');
  const responses = cdp.events.filter(e => e.method === 'Network.responseReceived').map(e => e.params.response);
  const httpErrors = responses.filter(r => r.status >= 400).map(r => [r.status, r.url]);
  const pageErrors = cdp.getPageErrors();
  const consoleErrors = cdp.events.filter(e => (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') ||
    (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'));
  writeFileSync(reportPath('HARDCORE.json'), JSON.stringify({ browser: browser.browserVersion, history, reentries, ...trace,
    responses: responses.length, httpErrors, pageErrors, consoleErrors }, null, 2));
  assert.deepEqual(httpErrors, []);
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.ok(last.frame > 0 && last.claim > 0, 'Hardcore did not progress');
  assert.equal(trace.firstDeath, null, 'Inspect HARDCORE.json before accepting a death');
} finally {
  await browser?.shutdown();
  await server?.close();
  rmSync(dir, { recursive: true, force: true });
}
