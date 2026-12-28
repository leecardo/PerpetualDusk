import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const baseline = process.argv.includes('--baseline');
const source = baseline ? path.resolve(root, '../v48-m00-5a9543a') : root;
const atlas = JSON.parse(fs.readFileSync(path.join(source, 'public/assets/atlas-manifest.json')));
const rows = Object.entries(atlas.banks).flatMap(([bank, entries]) =>
  Object.entries(entries).map(([key, { w, h }]) => {
    // The original acts 1–5 declare the display canvas, not the encoded backdrop size.
    if (bank.endsWith('_stages') && /^[1-5]$/.test(key)) {
      return [bank, key, ...(bank === 'fc8_stages' ? [672, 268] : [864, 344])];
    }
    return [bank, key, w, h];
  }));

async function decode(rows, inline) {
  const sb = window.StageBridge;
  await sb.preloadNanoBananaAssets();
  const errors = [];
  for (let i = 0; i < rows.length; i += 32) {
    await Promise.all(rows.slice(i, i + 32).map(async ([bank, key, w, h]) => {
      const entry = sb.nanoBananaRaw[bank][key];
      const img = new Image();
      img.src = entry.uri ?? entry;
      await img.decode();
      if (img.naturalWidth !== w || img.naturalHeight !== h || img.src.startsWith('data:') !== inline) {
        errors.push([bank, key, img.naturalWidth, img.naturalHeight]);
      }
    }));
  }
  return errors;
}

// Controlled host inputs isolate 6F melee movement from encounter RNG and live AI.
function measure(speed, isBaseline) {
  const { Game: game, StageBridge: sb, ChronicleRuntime: cr } = window;
  const slot = cr.getActiveSlot();
  cr.v4Session.syncFromShellSlot(slot);
  cr.advanceToDagNode(slot.dagNodes.find(n => n.depth === 1).nodeId, false);
  game.paused = false;
  window.stepSingleTick();
  game.paused = true;
  game.speedMult = speed;
  const c = game.combat;
  const world = cr.v4Session.getLiveWorld();
  world.activeAction = null;
  c.enemies = [{ ...c.enemies[0], uid: 'fixture', id: 'fixture', hp: 100000, life: 100000, maxLife: 100000, elapsed: 0, _hitFlashFrames: 0, isBoss: false, isElite: false }];
  world.enemies = [{ ...(world.enemies[0] || {}), id: 'fixture', life: 100000, maxLife: 100000 }];
  Object.assign(c.hero, { state: 'casting', fhrLeft: 0, totalF: 6, actionF: 3, skillKind: 'static_field' });
  const hero = sb.buildSnapshot(0)[0];
  if (hero.mastery !== 'zealot_penitent' || hero.doctrine !== 'A' || !hero.isMeleeAct) throw new Error('Expected 4A melee P');
  sb.smoothHeroX = null;
  sb.frameDtSec = 0.04;
  sb.pops = [];
  sb.lastDmgPopTick = -1;
  let legacyBypassPops = 0;
  if (!isBaseline && sb.v48Stage) {
    sb.v48Stage.onBoundaryReset('stage_exit');
    c.tick = 1;
    c.recentDmgWindow = [{ tick: 1, dmg: 99 }];
    sb.notifyTick();
    legacyBypassPops = sb.pops.length;
  }
  const x = [], cost = [];
  let created = 0, evicted = 0, peakPops = 0;
  const baseNow = performance.now();
  for (let tick = 1; tick <= 300; tick++) {
    c.tick = tick;
    c.hero.elapsed = tick % 6;
    c.recentDmgWindow = [{ tick, dmg: tick }];
    const oldIds = new Set(sb.pops.map(p => p.popId ?? p));
    if (isBaseline) {
      sb.notifyTick();
    } else {
      world.frame = tick;
      if ((tick - 1) % 6 === 0) {
        world.activeAction = { actorId: 'hero', rootId: `m01_cand_${tick}`, slot: 'P', skillId: '4a_p_zeal', tags: ['melee'], startFrame: tick, endFrame: tick + 6, targetId: 'fixture' };
      }
      const simNow = baseNow + tick * (40 / speed);
      sb.lastTickTimeMs = simNow;
      sb.notifyTick({ world, stage: { events: [] }, effects: { hits: [{ targetId: 'fixture', damage: tick, element: 'phys', source: 'direct' }] } });
      sb.v48Stage.popAgg.advanceClock(simNow);
      sb.pops = [...sb.v48Stage.popAgg.getVisiblePops()];
    }
    const curIds = new Set(sb.pops.map(p => p.popId ?? p));
    for (const id of curIds) if (!oldIds.has(id)) created++;
    for (const id of oldIds) if (!curIds.has(id)) evicted++;
    peakPops = Math.max(peakPops, sb.pops.length);
    if (tick % speed) continue;
    if (!isBaseline) { sb._lastSnapWallMs = 0; game.paused = false; }
    const start = performance.now();
    sb.paintBattleCanvasNow(0.5);
    if (!isBaseline) game.paused = true;
    cost.push(performance.now() - start);
    x.push(sb.liveHeroPos.x);
  }
  const seconds = 12 / speed;
  const peaks = x.filter((v, i) => x[i - 1] < v && v >= x[i + 1]).length;
  const snap = sb.v48Stage?.heroSnap ?? null;
  const returnsToFormation = snap ? snap.retreatToFormationCount : -1;
  const cadenceMode = snap ? snap.mode : 'none';
  return { speed, x, peaks, peaksPerSec: peaks / seconds, cadenceMode, returnsToFormation, legacyBypassPops, peakPops,
    created, evicted, createdPerSec: created / seconds, evictedPerSec: evicted / seconds,
    paintP95Ms: cost.sort((a, b) => a - b)[Math.ceil(cost.length * 0.95) - 1] };
}

async function check(url, width, height, speed) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url, { width, height, mobile: width < 500 });
    await tab.waitFor('window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE"', 20000);
    const failures = await tab.evalJs(`(${decode})(${JSON.stringify(rows)}, ${url.startsWith('file:')})`);
    assert.equal(failures.length, 0, `decode failures: ${failures.length} ${JSON.stringify(failures.slice(0, 3))}`);
    if (!speed) return;
    await tab.evalJs(`(() => {
      document.getElementById('inpV41HeroName').value = '舞台对照';
      const sel = document.getElementById('selV41MasteryId');
      sel.value = '4A';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('btnV41CreateFreshHero').click();
    })()`);
    await tab.waitFor('window.ChronicleRuntime.hasActiveCharacter() && window.PerpetualDuskV41.session.getSession().heroMeta.heroName === "舞台对照"', 15000);
    await tab.evalJs(`(() => {
      window.SanctuaryBuildAndCodex.closeCampfireHall(true);
      document.getElementById('campfireHallModal').classList.add('hidden');
      document.querySelector('[data-tab="battle"]').click();
    })()`);
    const result = await tab.evalJs(`(${measure})(${speed}, ${baseline})`);
    assert.equal(result.x.length, 300 / speed);
    if (baseline) {
      assert.ok(result.peaks > 0 && result.created === 300, JSON.stringify(result).slice(-250));
    } else {
      const popCap = width < 768 ? 8 : 12;
      assert.equal(result.legacyBypassPops, 0, 'recentDmgWindow legacy diff path must be retired');
      assert.ok(result.cadenceMode !== 'Idle' && result.cadenceMode !== 'none', `Expected active cadence mode: ${result.cadenceMode}`);
      assert.equal(result.returnsToFormation, 0, `6F melee must hold engagement without returning to formation: ${JSON.stringify(result).slice(-250)}`);
      assert.ok(result.created > 0 && result.created < 300 && result.peakPops <= popCap, JSON.stringify(result).slice(-250));
    }
    assert.deepEqual(tab.pageErrors, []);
    return { width, height, ...result };
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

const origin = !baseline && process.env.STATIC_DIST_ORIGIN;
const preview = origin ? null : await startVitePreviewServer(source, await getFreePort());
try {
  const results = [];
  for (const [width, height] of [[1280, 800], [360, 800], [390, 844]]) {
    for (const speed of [1, 2, 5]) results.push(await check(origin || preview.url, width, height, speed));
  }
  await check(pathToFileURL(path.join(source, 'dist-singlefile/index.html')).href, 1280, 800);
  const dir = path.join(source, 'reports/v48');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'm01-stage.json'), JSON.stringify(results, null, 2));
  console.table(results.map(({ x: _x, ...summary }) => summary));
  console.log(`${rows.length} WebP decoded on both targets`);
} finally { await preview?.close(); }
