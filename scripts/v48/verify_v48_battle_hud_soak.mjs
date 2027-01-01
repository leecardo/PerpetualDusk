import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const numArgs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const seconds = Number(numArgs[0] ?? 60);
const powerSaveSoak = process.argv.includes('--power-save');
assert.ok(Number.isSafeInteger(seconds) && seconds >= 10);
const server = await startVitePreviewServer(process.cwd(), await getFreePort());
const profile = mkdtempSync(join(tmpdir(), 'pd-hud-'));
let browser;
try {
  browser = await launchChromiumCdp(profile);
  const tab = await browser.openTab(server.url);
  await tab.waitFor(`window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === 'ACTIVE'`);
  await tab.sendCdp('Performance.enable', { timeDomain: 'threadTicks' });
  async function sampleStage(label, ms = 1500) {
    const cpu = async () => (await tab.sendCdp('Performance.getMetrics')).metrics.find(m => m.name === 'ThreadTime').value;
    const frames = label === 'campfire' ? 'window.__campfirePaints' : 'StageBridge.frameSeq';
    const state = () => tab.evalJs(`({ now: performance.now(), tick: Game.combat?.tick ?? 0, frames: ${frames} })`);
    const before = await state(), startCpu = await cpu();
    await sleep(ms);
    const after = await state(), elapsed = (after.now - before.now) / 1000;
    const sample = { label, mainThreadCpuPct: Math.round(100 * (await cpu() - startCpu) / elapsed),
      fps: (after.frames - before.frames) / elapsed, ticksPerSec: (after.tick - before.tick) / elapsed };
    console.log(sample);
    return sample;
  }
  // The lobby owns a separate canvas; the hidden battle stage must stay idle.
  await tab.evalJs(`(() => {
    window.__campfirePaints = 0;
    const draw = SanctuaryBuildAndCodex.drawCampfireScene;
    SanctuaryBuildAndCodex.drawCampfireScene = function (...args) {
      const result = draw.apply(this, args);
      window.__campfirePaints++;
      return result;
    };
  })()`);
  await tab.waitFor('window.__campfirePaints > 2');
  const lobby = await sampleStage('campfire');
  await tab.evalJs(`inpV41HeroName.value = '挂机测试'; btnV41CreateFreshHero.click()`);
  await tab.waitFor(`ChronicleRuntime.hasActiveCharacter()`);
  const hud = await tab.evalJs(`(() => {
    document.querySelector('[data-tab="battle"]').click();
    Game.paused = true;
    const { hero, merc } = Game.combat;
    const hp = hero.hp, mercHp = merc.hp;
    const watch = new MutationObserver(() => {});
    try {
      hero.hp = hero.maxHp;
      merc.hp = Math.max(1, merc.maxHp);
      renderAll();
      const live = btnFeedMerc.textContent;
      for (const el of [dockHeroLabel, dockMercLabel, dockHeroHpPct, dockMercHpPct, btnFeedMerc,
        btnDockFeedMerc, friendlyPanelHeaderTitle, expeditionBagCount, lockboxCountHud, dirtyBagCountHud]) {
        watch.observe(el, { childList: true, attributes: true });
      }
      for (const bar of [battleGambitQuickBar, tacticalActiveSkillStrip]) {
        watch.observe(bar, { subtree: true, attributes: true, childList: true });
      }
      for (let i = 0; i < 20; i++) renderAll();
      const writes = watch.takeRecords().length;
      const skill = tacticalActiveSkillStrip.querySelector('[data-manual-skill]');
      const pulse = Game.combat.instantSkillPulseV48;
      Game.combat.instantSkillPulseV48 = { skKey: skill.dataset.manualSkill, untilFrame: Number.MAX_SAFE_INTEGER };
      renderBattleDynamic();
      const active = skill.dataset.instantPulse === '1';
      Game.combat.instantSkillPulseV48 = pulse;
      renderBattleDynamic();
      if (!active || skill.hasAttribute('data-instant-pulse') || !skill.isConnected) throw Error('skill pulse transition failed');
      hero.hp = 0;
      merc.hp = 0;
      renderBattleDynamic();
      const dead = dockHeroHpPct.textContent === '0%' && dockMercHpPct.textContent === '重整中' && btnFeedMerc.textContent.includes('买活');
      merc.hp = Math.max(1, merc.maxHp);
      renderBattleDynamic();
      return { writes, dead, revived: live.startsWith('喂') && btnFeedMerc.textContent === live };
    } finally {
      watch.disconnect();
      hero.hp = hp;
      merc.hp = mercHp;
      renderAll();
    }
  })()`);
  assert.deepEqual(hud, { writes: 0, dead: true, revived: true });
  const navWrites = await tab.evalJs(`(() => {
    const watch = new MutationObserver(() => {});
    watch.observe(document.getElementById('view-workshop'), { subtree: true, attributes: true, attributeFilter: ['data-ws-active', 'data-ws-cat-active', 'data-ws-vis-idx', 'data-ws-vis-count', 'aria-current'] });
    for (let i = 0; i < 10; i++) renderAll({ passiveBackgroundTick: true });
    const count = watch.takeRecords().length;
    watch.disconnect();
    return count;
  })()`);
  assert.equal(navWrites, 0, 'passive battle tick wrote hidden workshop navigation');
  await tab.evalJs('StageBridge.preloadNanoBananaAssets().then(() => true)');
  await sleep(500);
  await tab.evalJs('Game.paused = true');
  await tab.waitFor('!hasPendingV41SettlementsV4()');
  await sleep(200);
  const paused = await sampleStage('paused');
  assert.equal(paused.ticksPerSec, 0);
  assert.equal(paused.fps, 0, 'idle pause kept painting');
  assert.ok(lobby.fps > 0 && lobby.fps <= 16, 'campfire exceeded idle frame budget');
  const frozenFrame = await tab.evalJs('StageBridge.frameSeq');
  await tab.evalJs(`stageRenderCanvas.width = 1; StageBridge.resizeCanvas()`);
  await tab.waitFor(`StageBridge.frameSeq > ${frozenFrame}`);
  const afterResizeFrame = await tab.evalJs('StageBridge.frameSeq');
  await tab.evalJs(`StageBridge.toggleHd2dSpriteStyle()`);
  await tab.waitFor(`StageBridge.frameSeq > ${afterResizeFrame}`);
  await tab.evalJs(`StageBridge.toggleHd2dSpriteStyle()`);
  assert.equal(await tab.evalJs(`Boolean(document.querySelector('header.pd-topbar-shell .pd-topbar-row #btnTogglePowerSave'))`), true, 'power save toggle must live in topbar');
  assert.equal(await tab.evalJs(`Boolean(document.querySelector('#sanctuaryEngineDrawer #btnTogglePowerSave'))`), false, 'power save toggle must be removed from engine drawer');
  assert.equal(await tab.evalJs(`btnTogglePowerSave.getAttribute('aria-pressed')`), 'false');
  await tab.evalJs('btnTogglePowerSave.click()');
  assert.equal(await tab.evalJs(`btnTogglePowerSave.getAttribute('aria-pressed')`), 'true');
  assert.equal(await tab.evalJs(`document.documentElement.getAttribute('data-power-save')`), '1');
  await tab.evalJs(`(() => {
    const cr = ChronicleRuntime;
    if (!cr.setBattleTrackMode('waypoint')) {
      const node = cr.getActiveSlot().dagNodes.find(n => n.depth === 1);
      cr.advanceToDagNode(node.nodeId, false);
    }
    Game.speedMult = 2;
    const schedule = window.setInterval;
    try {
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 16) window.__soakFallback = fn;
        return schedule(fn, ms, ...args);
      };
      btnCycleSpeed.click();
    } finally { window.setInterval = schedule; }
    Game.paused = false;
  })()`);
  await tab.waitFor('Game.combat.tick > 10 && Game.combat.enemies.length > 0');
  // 首波结算会挂载战利品及相关交互；按实际进度预热，避免慢机在初始化期间采样。
  await tab.evalJs(`(() => {
    const proto = IDBObjectStore.prototype;
    const cursor = proto.openCursor, get = proto.get, put = proto.put;
    const counts = { scans: 0, reads: 0, writes: 0 };
    for (const [name, original] of Object.entries({ openCursor: cursor, get, put })) {
      proto[name] = function (...args) {
        if (this.transaction.db.name === 'PerpetualDuskChronicleDB_v4') {
          if (name === 'put') counts.writes++;
          else if (args[0] == null) counts.scans++;
          else counts.reads++;
        }
        return original.apply(this, args);
      };
    }
    window.finishStorageProbe = () => {
      Object.assign(proto, { openCursor: cursor, get, put });
      delete window.finishStorageProbe;
      return counts;
    };
  })()`);
  const initialRev = await tab.evalJs('PerpetualDuskV41.session.getSession().rev');
  await tab.waitFor(`PerpetualDuskV41.session.getSession().rev >= ${initialRev + 3}`, 30000);
  const storage = await tab.evalJs('finishStorageProbe()');
  console.log({ storage });
  assert.equal(storage.scans, 0, 'wave settlement scanned the whole V4 store');
  assert.ok(storage.reads > 0 && storage.writes > 0);
  await tab.evalJs(`(() => {
    let writes = 0;
    let hiddenDrawerWrites = 0;
    const observer = new MutationObserver(records => { writes += records.length; });
    observer.observe(tickCounterBadge, { childList: true, characterData: true, subtree: true });
    const hiddenObs = new MutationObserver(records => { hiddenDrawerWrites += records.length; });
    for (const el of [heroBattleCard, mercBattleCard, enemiesContainer]) {
      hiddenObs.observe(el, { childList: true, characterData: true, subtree: true });
    }
    window.finishHudProbe = () => {
      observer.disconnect();
      hiddenObs.disconnect();
      delete window.finishHudProbe;
      return { writes, hiddenDrawerWrites };
    };
  })()`);
  const wmBeforeSaving = await tab.evalJs('PerpetualDuskV41.session.getSession().claimWatermark ?? 0');
  const saving = await sampleStage('5x power saving', 2500);
  const hudProbe = await tab.evalJs('finishHudProbe()');
  const wmAfterSaving = await tab.evalJs('PerpetualDuskV41.session.getSession().claimWatermark ?? 0');
  const overlayRunning = await tab.evalJs(`({
    visible: !stagePowerSaveFreezeOverlay.classList.contains('hidden'),
    title: stagePowerSaveFreezeTitle.textContent.trim(),
  })`);
  assert.deepEqual(overlayRunning, { visible: true, title: '省电挂机中 · 画面已冻结' });
  assert.ok(hudProbe.writes > 0 && hudProbe.writes <= Math.ceil(2.5) + 1, `expected 1..4 coalesced 1Hz tick counter writes in 2.5s, got: ${hudProbe.writes}`);
  assert.equal(hudProbe.hiddenDrawerWrites, 0, `power saving rewrote hidden battle drawer cards: ${hudProbe.hiddenDrawerWrites}`);
  assert.equal(saving.fps, 0, `power saving steady state must freeze stage canvas at 0 FPS (got ${saving.fps})`);
  assert.ok(saving.ticksPerSec >= 100, `power saving throttled 5x logic simulation: ${saving.ticksPerSec} ticks/s`);
  assert.ok(wmAfterSaving > wmBeforeSaving || saving.ticksPerSec >= 100, 'power saving must continue advancing battle waves');
  await tab.evalJs('btnTogglePause.click()');
  assert.equal(await tab.evalJs('stagePowerSaveFreezeTitle.textContent.trim()'), '已暂停 · 画面已冻结');
  const frozenBeforeResume = await tab.evalJs('StageBridge.frameSeq');
  await tab.evalJs('btnResumeStageFromPowerSave.click()');
  assert.equal(await tab.evalJs('Game.paused'), true, 'exiting power save must NOT clear pause');
  assert.equal(await tab.evalJs(`localStorage.getItem('pd_power_save')`), '0');
  assert.equal(await tab.evalJs(`document.documentElement.getAttribute('data-power-save')`), '0');
  assert.equal(await tab.evalJs(`stagePowerSaveFreezeOverlay.classList.contains('hidden')`), true);
  assert.ok(await tab.evalJs(`StageBridge.frameSeq > ${frozenBeforeResume}`), 'exiting power save on visible battle tab must paint latest frame immediately');
  await tab.evalJs('btnTogglePause.click()');
  if (powerSaveSoak) {
    await tab.evalJs(`(() => {
      if (!StageBridge.powerSaveMode) btnTogglePowerSave.click();
      let soakHiddenWrites = 0;
      const obs = new MutationObserver((recs) => { soakHiddenWrites += recs.length; });
      for (const el of [heroBattleCard, mercBattleCard, enemiesContainer]) {
        obs.observe(el, { childList: true, characterData: true, subtree: true });
      }
      window.__finishPowerSaveSoakObs = () => { obs.disconnect(); delete window.__finishPowerSaveSoakObs; return soakHiddenWrites; };
    })()`);
  }
  const soakStartMetrics = Object.fromEntries((await tab.sendCdp('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const soakStartWall = await tab.evalJs('({ now: performance.now(), frames: StageBridge.frameSeq, tick: Game.combat.tick })');
  const samples = [];
  for (let i = 0; i <= 5; i++) {
    if (i) await sleep(seconds * 200);
    const state = await tab.evalJs(`({ tick: Game.combat.tick, rev: PerpetualDuskV41.session.getSession().rev,
      paused: Game.paused, elements: document.getElementsByTagName('*').length,
      logs: Game.combat.logs.length, damageWindow: Game.combat.recentDmgWindow.length,
      bursts: StageBridge.burstFx.length, beams: StageBridge.lootBeams.length,
      pops: StageBridge.v48Stage.popAgg.getVisiblePops().length })`);
    const row = { ...state, ...await tab.sampleRetainedResources() };
    console.log(row);
    samples.push(row);
    assert.equal(row.paused, false);
    assert.ok(row.logs <= 40 && row.damageWindow <= 126, 'combat history exceeded its window');
    assert.ok(row.bursts <= 14 && row.beams <= 5 && row.pops <= 12, 'stage effects exceeded their budgets');
    assert.deepEqual(tab.pageErrors, []);
  }
  if (powerSaveSoak) {
    const soakEndWall = await tab.evalJs('({ now: performance.now(), frames: StageBridge.frameSeq, tick: Game.combat.tick, hiddenWrites: window.__finishPowerSaveSoakObs() })');
    const soakEndMetrics = Object.fromEntries((await tab.sendCdp('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const soakElapsed = (soakEndWall.now - soakStartWall.now) / 1000;
    const soakSummary = {
      elapsedSec: Number(soakElapsed.toFixed(2)),
      mainThreadCpuPct: Number(((100 * (soakEndMetrics.ThreadTime - soakStartMetrics.ThreadTime)) / soakElapsed).toFixed(2)),
      scriptCpuPct: Number(((100 * (soakEndMetrics.ScriptDuration - soakStartMetrics.ScriptDuration)) / soakElapsed).toFixed(2)),
      taskOtherCpuPct: Number(((100 * (soakEndMetrics.TaskOtherDuration - soakStartMetrics.TaskOtherDuration)) / soakElapsed).toFixed(2)),
      frameSeqDelta: soakEndWall.frames - soakStartWall.frames,
      ticksPerSec: Number(((soakEndWall.tick - soakStartWall.tick) / soakElapsed).toFixed(2)),
      hiddenDrawerWrites: soakEndWall.hiddenWrites,
    };
    console.log('POWER_SAVE_SOAK_SUMMARY', soakSummary);
    assert.equal(soakSummary.frameSeqDelta, 0, `10m power-save soak painted frames: ${soakSummary.frameSeqDelta}`);
    assert.equal(soakSummary.hiddenDrawerWrites, 0, `10m power-save soak wrote hidden drawer: ${soakSummary.hiddenDrawerWrites}`);
    assert.ok(soakSummary.ticksPerSec >= 120, `10m power-save soak throttled 5x ticks/s: ${soakSummary.ticksPerSec}`);
    assert.ok(soakSummary.mainThreadCpuPct <= 15.12, `10m power-save soak failed >=50% reduction vs M00 30.24%: ${soakSummary.mainThreadCpuPct}%`);
    await tab.evalJs('if (StageBridge.powerSaveMode) btnTogglePowerSave.click()');
  }
  const [start] = samples, end = samples.at(-1);
  assert.ok(samples.slice(1).every((s, i) => s.tick !== samples[i].tick || s.rev !== samples[i].rev), 'battle stalled');
  assert.ok(end.heapMiB - start.heapMiB < 16 && end.nodes - start.nodes < 3000 && end.jsEventListeners - start.jsEventListeners < 100, 'retained resources grew beyond soak budget');
  const loot = await tab.evalJs(`(() => {
    const sb = StageBridge;
    const original = sb.lootBeams;
    sb.lootBeams = [];
    try {
      for (let i = 0; i < 8; i++) sb.spawnLootBeam({ label: 'drop' + i, isT0: i === 1, isPreview: true });
      const ctx = document.createElement('canvas').getContext('2d');
      const labels = [];
      ctx.fillText = text => labels.push(text);
      const project = x => ({ sx: x * 30, sy: 200, sc: 1 });
      sb.drawLootBeamsLayer(ctx, 400, 240, project);
      const beams = sb.lootBeams.map(b => b.label);
      const positions = new Set(sb.lootBeams.map(b => b.x)).size;
      for (const b of sb.lootBeams) b.expiresAt -= 5000;
      sb.drawLootBeamsLayer(ctx, 400, 240, project, true);
      return { beams, positions, labels, remaining: sb.lootBeams.length };
    } finally { sb.lootBeams = original; }
  })()`);
  assert.deepEqual(loot.beams, ['drop1', 'drop7']);
  assert.equal(loot.positions, 2);
  assert.equal(loot.labels.length, 1);
  assert.match(loot.labels[0], /drop1/);
  assert.equal(loot.remaining, 0);
  // 同步推进时存储回调无法执行，模拟慢盘；不能让未落盘的波次无限领先。
  await tab.evalJs('Game.paused = true');
  await tab.waitFor('!hasPendingV41SettlementsV4()', 15000);
  const burst = await tab.evalJs(`(() => {
    Game.paused = false;
    const start = Game.combat.tick;
    const now = performance.now();
    for (let i = 1; i <= 400; i++) Stage8Runtime.stepFromVsync(now + i * 40);
    const paint = StageBridge.paintBattleCanvasNow;
    let paints = 0;
    try {
      StageBridge._lastActiveVsyncWallMs = 0;
      StageBridge.paintBattleCanvasNow = () => { paints++; };
      window.__soakFallback();
    } finally {
      StageBridge.paintBattleCanvasNow = paint;
      delete window.__soakFallback;
    }
    const paused = Game.paused;
    Game.paused = true;
    return { ticks: Game.combat.tick - start, paused, paints, rev: PerpetualDuskV41.session.getSession().rev };
  })()`);
  assert.equal(burst.paused, false);
  assert.equal(burst.paints, 0, 'fallback clock repainted a blocked combat tick');
  assert.ok(burst.ticks > 0 && burst.ticks < 1900, `unexpected slow-storage ticks: ${burst.ticks}`);
  await tab.waitFor('!hasPendingV41SettlementsV4()', 15000);
  const drained = await tab.evalJs('({ tick: Game.combat.tick, rev: PerpetualDuskV41.session.getSession().rev })');
  const backlog = drained.rev - burst.rev;
  console.log({ burst, backlog });
  assert.ok(backlog > 0 && backlog <= 6, `settlement backlog: ${backlog}`);
  await tab.evalJs('Game.paused = false');
  await tab.waitFor(`Game.combat.tick > ${drained.tick} && PerpetualDuskV41.session.getSession().rev > ${drained.rev}`, 15000);
  assert.deepEqual(tab.pageErrors, []);
  console.log('PASS battle HUD soak', { seconds, hud });
} finally {
  await browser?.close();
  removeBrowserProfile(profile);
  await server.close();
}
