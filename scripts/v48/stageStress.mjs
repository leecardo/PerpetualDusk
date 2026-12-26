import assert from 'node:assert/strict';
import fs from 'node:fs';

// Fixed host replay, not a live combat or GPU completion timer.
async function replay(route, seconds) {
  const { Game: game, StageBridge: sb, ChronicleRuntime: cr } = window;
  const slot = cr.getActiveSlot();
  if (!window.replayReady) {
    cr.v4Session.syncFromShellSlot(slot);
    cr.advanceToDagNode(slot.dagNodes.find(n => n.depth === 1).nodeId, false);
    game.paused = false;
    window.stepSingleTick();
    game.paused = true;
    game.speedMult = 5;
    window.replayReady = true;
  }
  const world = cr.v4Session.getLiveWorld(), c = game.combat;
  world.activeAction = null;
  if (route === '2B-L') Object.assign(slot.charBuild, { priSkills: [10, 15, 0, 0, 10, 10], branchChoice: 'L' });
  if (route === '8A-mixed') {
    world.companions = ['wolf', 'bear', 'raven', 'vine'].map(role => ({ uid: role, role, state: 'ACTIVE', life: 100, maxLife: 100, nextActionFrame: world.frame + 1 }));
    world.persistentObjects = ['trap', 'mine', 'sentry', 'blade'].map(kind => ({ uid: kind, kind, endFrame: world.frame + 100000, terminationReason: null }));
  }
  c.enemies = Array.from({ length: 6 }, (_, uid) => ({ ...c.enemies[0], uid, hp: 10000, maxHp: 10000, elapsed: 0, isBoss: false, isElite: false }));
  Object.assign(c.hero, { state: 'casting', fhrLeft: 0, totalF: 6, actionF: 3, skillKind: 'static_field' });
  const units = sb.buildSnapshot(0), hero = units[0];
  const summons = units.filter(u => u.isSummon).length;
  if (hero.doctrine !== route[1] || (route === '2B-L' && hero.branchChoice !== 'L') || (route === '8A-mixed' && summons !== 8)) throw new Error(route + ':' + JSON.stringify(hero));
  let tick = 0, created = 0, peak = 0, queue = 0, long = 0;
  const costs = [], heap = [], start = performance.now();
  let last = start;
  const initial = sb.burstFx.length;
  do {
    await new Promise(resolve => requestAnimationFrame(resolve));
    const now = performance.now();
    if (now - last > 50) long++;
    last = now;
    if (heap.length * 10000 <= now - start) heap.push(performance.memory?.usedJSHeapSize ?? null);
    while (tick < Math.min(seconds * 125, Math.floor((now - start) / 8))) {
      c.tick = ++tick;
      c.hero.elapsed = tick % 6;
      c.recentDmgWindow = [{ tick, dmg: tick }];
      sb.notifyTick();
      if (tick % 3 === 0) {
        sb.pushBurstFx('vfx_lightning_arc', 7 + tick % 4, (tick / 3) % 3, { exactCoord: true });
        created++;
      }
      peak = Math.max(peak, sb.burstFx.length);
      queue = Math.max(queue, sb.pops.length);
    }
    const before = performance.now();
    sb.paintBattleCanvasNow(0.5);
    costs.push(performance.now() - before);
  } while (tick < seconds * 125);
  const elapsed = (performance.now() - start) / 1000;
  costs.sort((a, b) => a - b);
  const p = n => costs[Math.ceil(n * costs.length / 100) - 1];
  return { route, mastery: hero.mastery, summons, seconds, elapsed, paints: costs.length, p50: p(50), p95: p(95), p99: p(99), long, peak, queue,
    createdPerSec: created / elapsed, recycledPerSec: (initial + created - sb.burstFx.length) / elapsed, heap, dpr: devicePixelRatio, browser: navigator.userAgent };
}

export async function runStress(tab, route, source) {
  const smoke = process.argv.includes('--smoke');
  const path = `${source}/reports/v48/m01-${smoke ? 'smoke' : 'stress'}.jsonl`;
  fs.mkdirSync(`${source}/reports/v48`, { recursive: true });
  if (route === '4A') fs.writeFileSync(path, '', { flag: smoke ? 'w' : 'wx' });
  const runs = smoke ? [2] : [30, 60, 60, 60];
  if (!smoke && route === '8A-mixed') runs.push(600);
  for (const seconds of runs) {
    const row = await tab.evalJs(`(${replay})('${route}', ${seconds})`);
    assert.ok(row.paints && row.peak && row.queue, JSON.stringify(row));
    fs.appendFileSync(path, JSON.stringify(row) + '\n');
    console.log(route, seconds, row.mastery, row.paints, row.p95);
  }
}
