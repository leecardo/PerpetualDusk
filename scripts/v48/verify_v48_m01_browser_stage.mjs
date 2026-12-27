import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';
import { additions } from './atlasStage.mjs';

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

async function decode(rows, inline, poses) {
  const sb = window.StageBridge;
  await sb.preloadNanoBananaAssets();
  const errors = [];
  for (let i = 0; i < rows.length; i += 32) {
    await Promise.all(rows.slice(i, i + 32).map(async ([bank, key, w, h]) => {
      const entry = sb.nanoBananaRaw[bank][key];
      const img = new Image();
      img.src = entry.uri ?? entry;
      await img.decode();
      const pose = poses.find(p => p.bank === bank && (p.key === key || p.baseKey === key));
      if (pose) {
        const ctx = new OffscreenCanvas(w, h).getContext('2d');
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, w, h).data;
        // Ignore faint edge fringes (the original HD wolf has alpha 23 below its foot).
        const bottom = pixels.findLastIndex((v, i) => i % 4 === 3 && v >= 32);
        if (Math.floor(bottom / (4 * w)) !== pose.anchor.y) errors.push([bank, key, 'foot']);
      }
      if (img.naturalWidth !== w || img.naturalHeight !== h || img.src.startsWith('data:') !== inline) {
        errors.push([bank, key, img.naturalWidth, img.naturalHeight]);
      }
    }));
  }
  return errors;
}

// Controlled host inputs isolate 6F melee movement from encounter RNG and live AI.
function measure(speed) {
  const { Game: game, StageBridge: sb, ChronicleRuntime: cr } = window;
  const slot = cr.getActiveSlot();
  cr.v4Session.syncFromShellSlot(slot);
  cr.advanceToDagNode(slot.dagNodes.find(n => n.depth === 1).nodeId, false);
  game.paused = false;
  window.stepSingleTick();
  game.paused = true;
  game.speedMult = speed;
  const c = game.combat;
  cr.v4Session.getLiveWorld().activeAction = null;
  c.enemies = [{ ...c.enemies[0], uid: 'fixture', hp: 10000, elapsed: 0, _hitFlashFrames: 0, isBoss: false, isElite: false }];
  Object.assign(c.hero, { state: 'casting', fhrLeft: 0, totalF: 6, actionF: 3, skillKind: 'static_field' });
  const hero = sb.buildSnapshot(0)[0];
  if (hero.mastery !== 'zealot_penitent' || hero.doctrine !== 'A' || !hero.isMeleeAct) throw new Error('Expected 4A melee P');
  sb.smoothHeroX = null;
  sb.frameDtSec = 0.04;
  sb.pops = [];
  sb.lastDmgPopTick = -1;
  const x = [], cost = [];
  let created = 0, evicted = 0;
  for (let tick = 1; tick <= 300; tick++) {
    c.tick = tick;
    c.hero.elapsed = tick % 6;
    c.recentDmgWindow = [{ tick, dmg: tick }];
    const old = sb.pops.slice();
    sb.notifyTick();
    created += sb.pops.filter(p => !old.includes(p)).length;
    evicted += old.filter(p => !sb.pops.includes(p)).length;
    if (tick % speed) continue;
    const start = performance.now();
    sb.paintBattleCanvasNow(0.5);
    cost.push(performance.now() - start);
    x.push(sb.liveHeroPos.x);
  }
  const seconds = 12 / speed;
  const peaks = x.filter((v, i) => x[i - 1] < v && v >= x[i + 1]).length;
  return { speed, x, peaks, peaksPerSec: peaks / seconds, created, evicted, createdPerSec: created / seconds,
    evictedPerSec: evicted / seconds, paintP95Ms: cost.sort((a, b) => a - b)[Math.ceil(cost.length * 0.95) - 1] };
}

async function check(url, width, height, speed, route = '4A') {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-'));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url, { width, height, mobile: width < 500 });
    await tab.waitFor('window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE"', 20000);
    const poses = baseline ? [] : additions.filter(p => p.category === 'B');
    const failures = await tab.evalJs(`(${decode})(${JSON.stringify(rows)}, ${url.startsWith('file:')}, ${JSON.stringify(poses)})`);
    assert.equal(failures.length, 0, `decode failures: ${failures.length} ${JSON.stringify(failures.slice(0, 3))}`);
    if (!baseline) {
      const gearResult = await tab.evalJs(`(() => {
        const sb = window.StageBridge;
        if (!sb.gearVisuals) throw new Error('M03 gear mapping missing');
        const keys = ['proc_arc_bolt','proc_frost_nova','proc_holy_pulse','rw_thunder_sky_arc','uniq_c1_shield_frost','proc_parry_riposte','proc_dodge_shadow_dart','proc_kill_soul_feast','proc_catalysis_spore_bloom'];
        const fx = sb.gearVisuals;
        const ctx = document.createElement('canvas').getContext('2d');
        let drawn = 0;
        for (const is8Bit of [false, true]) {
          fx.ingest(keys.map(effectId => ({ effectId, targetId: 'target', damage: 1 })), [{ uid: 'target', x: 5, lane: 1 }]);
          for (let i = 0; i < 10; i++) fx.draw(ctx, () => ({ sx: 100, sy: 100 }),
            (key, x, y, alpha) => { sb.drawVfxSprite(ctx, key, x, y, { is8Bit, size: 48, alpha }); drawn++; });
          if (fx.active.length) throw new Error('gear visuals leaked');
        }
        const formation = sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'C' });
        sb.setLowFxMode(true); sb.setLowFxMode(false);
        return { drawn, formation };
      })()`);
      assert.deepEqual(gearResult, { drawn: 180, formation: 5.82 });
    }
    if (!speed) return;
    await tab.evalJs(`(() => {
      document.getElementById('inpV41HeroName').value = '舞台对照';
      const sel = document.getElementById('selV41MasteryId');
      sel.value = '${route.slice(0, 2)}';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('btnV41CreateFreshHero').click();
    })()`);
    await tab.waitFor('window.ChronicleRuntime.hasActiveCharacter() && window.PerpetualDuskV41.session.getSession().heroMeta.heroName === "舞台对照"', 15000);
    await tab.evalJs(`(() => {
      window.SanctuaryBuildAndCodex.closeCampfireHall(true);
      document.getElementById('campfireHallModal').classList.add('hidden');
      document.querySelector('[data-tab="battle"]').click();
      if (${!baseline}) {
        window.Game.render?.();
        const button = document.querySelector('[data-tactical-dash="1"]');
        if (button && (!button.title.includes('恢复最大生命的 6%') || !button.title.includes('冷却'))) throw new Error('M03 maneuver tooltip missing');
        const overflow = document.documentElement.scrollWidth - innerWidth;
        if (overflow > 0) throw new Error('M03 horizontal overflow: ' + overflow);
      }
    })()`);
    if (stress) {
      const { runStress } = await import('./stageStress.mjs');
      await runStress(tab, route, source);
      assert.deepEqual(tab.pageErrors, []);
      return;
    }
    const result = await tab.evalJs(`(${measure})(${speed})`);
    assert.equal(result.x.length, 300 / speed);
    assert.ok(result.peaks > 0 && result.created === 300, JSON.stringify(result).slice(-250));
    assert.deepEqual(tab.pageErrors, []);
    return { width, height, ...result };
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

const stress = process.argv.includes('--stress') || process.argv.includes('--smoke');
const origin = !baseline && process.env.STATIC_DIST_ORIGIN;
const preview = origin ? null : await startVitePreviewServer(source, await getFreePort());
try {
  if (stress) {
    for (const route of ['4A', '6C', '7A', '2B-L', '5C', '8A-mixed']) await check(origin || preview.url, 1280, 800, 5, route);
  } else {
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
  }
} finally { await preview?.close(); }
