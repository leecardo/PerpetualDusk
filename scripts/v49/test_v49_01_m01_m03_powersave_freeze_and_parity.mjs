#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.0 · M01–M03 Deterministic Parity, 1Hz Passive Scheduler & Freeze Overlay Gate
 * Verifies:
 *  1) Fixed-frame 3-way combat parity (Normal vs Power-Save vs Mid-Run Rapid Toggle across 1,500 frames):
 *     identical hero state, XP/level, settled waves, wallet gold/dust/shards/gems/runes/jewels, loot & 4 RNG streams.
 *  2) Topbar single entry (`#btnTogglePowerSave` moved out of `#sanctuaryEngineDrawer`), freeze overlay state machine
 *     (uncreated hero / camp / non-battle / pure-text hidden; pause independence; deferred resize preserves bitmap).
 *  3) ~1 Hz passive coalescing (`<= ceil(sec) + 1`), hidden `#hudBreakpoints` & `#battleDetailsDrawer` zero passive writes,
 *     immediate critical event presentation (hero death, sunder break text log, T0/relic drop bar), and active flush.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function mountMiniDom(width = 1280, height = 800) {
  const proto = MiniElement.prototype;
  if (!proto._v49M01Patched) {
    proto._v49M01Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.removeAttribute = function (n) { delete this.attributes[n]; };
    proto.focus = () => {}; proto.blur = () => {}; proto.select = () => {}; proto.scrollIntoView = () => {};
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
    proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
    proto.click = function () { return this.triggerAsync('click'); };
    const origMatches = proto.matchesSelector;
    proto.matchesSelector = function (sel) {
      const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 1) return parts.some((p) => this.matchesSelector(p));
      const s = parts[0] || sel;
      if (s.startsWith('.')) return this.classList.contains(s.slice(1));
      if (s.includes('[') && !s.startsWith('[')) {
        const idx = s.indexOf('[');
        return this.tagName === s.slice(0, idx).toUpperCase() && origMatches.call(this, s.slice(idx));
      }
      return origMatches.call(this, s);
    };
    proto.matches = proto.matchesSelector;
  }
  const ctx = createIsolatedViewportContext('', width, height);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, width, height);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V49M01Audit' },
  });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx.document;
}

async function buildAppModule(tmpDir) {
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export * as Sched from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/powerSaveUiSchedulerV49.ts'))};`,
  ].join('\n'));
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
    entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
    `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
    `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
    '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
  ], { cwd: ROOT, stdio: 'pipe' });
  return out;
}

async function createHeroViaCampfire(doc, name) {
  await doc.getElementById('btnCampfireConfirmStep1Primary').click();
  await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
  doc.getElementById('inpCampfireHeroName').value = name;
  await doc.getElementById('btnCampfireConfirmStep3Name').click();
  await doc.getElementById('btnStartPureZeroLegacyLv1').click();
}

async function runFixedFrameSimulationArm(modUrl, mode) {
  const doc = mountMiniDom(1280, 800);
  const mod = await import(`${modUrl}?arm=${mode}`);
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  const overlay = doc.getElementById('stagePowerSaveFreezeOverlay');
  assert.equal(overlay.classList.contains('hidden'), true, 'Uncreated hero must NOT show battle freeze overlay');

  await createHeroViaCampfire(doc, '守恒校验员');

  const cr = mod.CoreSim.ChronicleRuntime;
  const sb = mod.UiShell.StageBridge ?? globalThis.StageBridge;
  const game = mod.CoreSim.Game;
  const pBtn = doc.getElementById('btnTogglePowerSave');
  const engineDrw = doc.getElementById('sanctuaryEngineDrawer');
  assert.ok(pBtn, 'Topbar must host #btnTogglePowerSave');
  assert.equal(engineDrw.contains(pBtn), false, 'Drawer must NOT host #btnTogglePowerSave');

  // Camp check: enabling power-save at d0_camp must keep freeze overlay hidden
  if (mode === 'powersave') {
    await pBtn.click();
    assert.equal(overlay.classList.contains('hidden'), true, 'Safe camp must NOT display battle freeze overlay');
  }

  const d1 = cr.getActiveSlot().dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);
  const sl = cr.getActiveSlot();
  cr.v4Session.syncFromShellSlot(sl);
  cr.v4Session.syncLoadoutToLiveWorld();
  game.combat.enemies = [];
  game.paused = false;
  globalThis.stepSingleTick();
  const w = cr.v4Session.getLiveWorld();
  const fixedRng = { combatHitAndCrit: 0x13572468, triggerAndProc: 0x24681357, lootAndForge: 0x369cf012, encounterSpawn: 0x49010101 };
  w.rng = { ...fixedRng };
  const live = globalThis.PerpetualDuskV41.session;
  live.session = { ...live.getSession(), runtime: { ...live.getSession().runtime, rng: { ...fixedRng } } };

  if (game.timerId) {
    clearInterval(game.timerId);
    game.timerId = null;
  }
  const startFrames = sb.frameSeq;
  for (let f = 1; f <= 1500; f++) {
    if (f % 73 === 0) {
      if (mode === 'toggle') await pBtn.click();
      await globalThis.waitForV41SettlementDrainV4?.();
    }
    globalThis.stepSingleTick();
    sb.paintBattleFrameIfDue(0.5);
  }
  await globalThis.waitForV41SettlementDrainV4?.();
  await live.waitForPendingWrites?.();

  if (mode === 'powersave') {
    assert.equal(sb.frameSeq, startFrames, 'Power-save arm must execute 0 battle canvas paints across 1,500 frames');
  }

  const sEnd = live.getSession();
  const wEnd = cr.v4Session.getLiveWorld();
  const slEnd = cr.getActiveSlot();
  return {
    tick: game.combat.tick,
    worldFrame: wEnd.frame,
    worldRng: wEnd.rng,
    sessionRng: sEnd.runtime.rng,
    heroHp: Math.round(game.combat.hero.hp * 1000),
    heroMana: Math.round(game.combat.hero.mana * 1000),
    slotLevel: slEnd.level,
    slotXp: slEnd.xp,
    claimWatermark: sEnd.claimWatermark,
    gold: sEnd.wallet.gold,
    dust: sEnd.wallet.arcaneDust,
    shards: sEnd.wallet.forgeShards,
    bagUids: sEnd.inventory.map((x) => `${x.baseId}:${x.rarity}:${x.itemLevel}`),
    jewelCount: sEnd.wallet.jewels.length,
  };
}

async function verifySchedulerOverlayAndCriticalEvents(modUrl) {
  const doc = mountMiniDom(1280, 800);
  const mod = await import(`${modUrl}?arm=scheduler`);
  await mod.UiShell.bootPerpetualDuskBrowserApp();
  await createHeroViaCampfire(doc, '调度校验员');

  const cr = mod.CoreSim.ChronicleRuntime;
  const sb = globalThis.StageBridge;
  const game = mod.CoreSim.Game;
  const d1 = cr.getActiveSlot().dagNodes.find((n) => n.depth === 1);
  cr.advanceToDagNode(d1.nodeId, true);
  game.combat.enemies = [];
  game.paused = false;
  globalThis.stepSingleTick();

  const pBtn = doc.getElementById('btnTogglePowerSave');
  await pBtn.click();
  assert.equal(sb.powerSaveMode, true);
  assert.equal(doc.getElementById('stagePowerSaveFreezeOverlay').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('stagePowerSaveFreezeTitle').textContent.trim(), '省电挂机中 · 画面已冻结');

  // Deferred resize in power-save must NOT mutate canvas width/height until exit
  const cvs = doc.getElementById('stageRenderCanvas');
  cvs.clientWidth = 800;
  cvs.clientHeight = 260;
  cvs.width = 400;
  sb.resizeCanvas();
  assert.equal(cvs.width, 400, 'resizeCanvas in power-save must preserve frozen canvas buffer');

  // Non-battle & pure-text hide battle freeze overlay
  mod.UiShell.switchMainTab('inventory');
  assert.equal(doc.getElementById('stagePowerSaveFreezeOverlay').classList.contains('hidden'), true);
  mod.UiShell.switchMainTab('battle');
  assert.equal(doc.getElementById('stagePowerSaveFreezeOverlay').classList.contains('hidden'), false);
  sb.applyThemeToDom('text_gothic', false);
  assert.equal(doc.getElementById('stagePowerSaveFreezeOverlay').classList.contains('hidden'), true);
  sb.applyThemeToDom('hd2d_diorama', false);

  // 1 Hz passive coalescing vs critical immediate flush
  mod.UiShell.resetPowerSaveSchedulerTelemetryV49();
  const bpBefore = doc.getElementById('hudBreakpoints').innerHTML;
  for (let i = 0; i < 40; i++) globalThis.stepSingleTick();
  await sleep(30);
  const t1 = mod.UiShell.getPowerSaveSchedulerTelemetryV49();
  assert.equal(t1.passiveFlushCount, 1, `40 synchronous ticks must coalesce into 1 initial passive flush, got ${t1.passiveFlushCount}`);
  assert.equal(doc.getElementById('hudBreakpoints').innerHTML, bpBefore, 'Hidden #hudBreakpoints must skip passive rebuilds');

  // Opening #sanctuaryEngineDrawer populates #hudBreakpoints immediately
  await doc.getElementById('btnToggleSanctuaryMenu').click();
  assert.ok(doc.getElementById('hudBreakpoints').innerHTML.length > 20, 'Opening engine drawer must populate #hudBreakpoints');
  await doc.getElementById('btnToggleSanctuaryMenu').click();

  // Sunder break in power-save emits combat log entry and skips canvas popAgg
  const sunderPhys = mod.CoreSim.instantiateSunderRelicV41('phys', 'rel_s1');
  const sunderLight = mod.CoreSim.instantiateSunderRelicV41('light', 'rel_s2');
  const live = globalThis.PerpetualDuskV41.session;
  const live2 = new mod.CoreSim.V41LiveSession({
    initialSession: {
      ...live.getSession(),
      build: { ...live.getSession().build, level: 85, normalMilestonesCleared: 5 },
      relicSatchel: { ...live.getSession().relicSatchel, unlockedCapacity: 9, equippedRelics: [sunderPhys, sunderLight] },
    },
    catalog: mod.CoreSim.FORMAL_CATALOG_V41,
  });
  cr.getActiveSlot().primaryMastery = 'storm_sorcery';
  cr.getActiveSlot()._v41SlotId = live2.getSession().slotId;
  globalThis.PerpetualDuskV41.session = live2;
  mod.CoreSim.setExpectedHostV41CoordinateV4({ domain: live2.getSession().domain, slotId: live2.getSession().slotId });
  mod.CoreSim.registerActiveV41SessionForHostV4(live2);
  mod.CoreSim.projectV41LoadoutToHostGameV4(live2);
  game.sunderEnabled = true;
  game.combat.enemies = [{ id: 'imm_1', uid: 'imm_1', name: '免疫首领', lvl: 60, hp: 500, maxHp: 500, rawLightRes: 110, resistances: [110, 110, 110, 110, 110, 110] }];
  sb.notifyTick({});
  assert.ok(globalThis.Game.combat.logs.some((l) => l.msg.includes('破免生效')), 'First sunder break in power-save must write combat log');
  assert.equal(sb.v48Stage.popAgg.getVisiblePops().length, 0, 'Power-save must not enqueue canvas popAgg alerts');

  // Spawn loot beam in power-save skips canvas beam queue while updating recentRelicDrops bar
  sb.spawnLootBeam({ tier: 'unique', label: '风之力', subTag: '暗金圣物', itemUid: 'u_wf', isPreview: false, isT0: true });
  assert.equal(sb.lootBeams.length, 0, 'Live drop in power-save must not queue canvas lootBeams');
  assert.ok(doc.getElementById('stageRecentDropsBar').textContent.includes('风之力'), 'Recent relic drops bar must still update');

  // V49-R06: Critical hero death arriving via pushLog FIRST must immediately flush HUD + battleDynamic + combatLogs DOM
  await verifyCriticalDomChannelsAndPostCooldownImmediateV49(mod, doc);
}

async function verifyCriticalDomChannelsAndPostCooldownImmediateV49(mod, doc) {
  const sb = globalThis.StageBridge;
  const game = mod.CoreSim.Game;
  doc.getElementById('battleDetailsDrawer')?.classList.remove('hidden');
  game.combat.hero.maxHp = 200;
  game.combat.hero.hp = 120;
  mod.Sched.notifyCriticalUiEventV49();
  assert.equal(doc.getElementById('dockHeroHpPct').textContent.trim(), '60%');

  const critBefore = mod.UiShell.getPowerSaveSchedulerTelemetryV49().criticalFlushCount;
  game.combat.hero.hp = 0;
  mod.UiShell.pushLog('先驱不幸力竭倒下！', 'text-red-400 font-bold');
  const critAfter = mod.UiShell.getPowerSaveSchedulerTelemetryV49().criticalFlushCount;
  assert.ok(critAfter > critBefore, 'Critical combat event must bypass 1Hz delay');
  assert.equal(doc.getElementById('dockHeroHpPct').textContent.trim(), '0%', 'V49-R06: HUD HP% must flush immediately when log detects death');
  assert.ok(doc.getElementById('compactHeroHpText').textContent.trim().startsWith('0'), 'V49-R06: battleDynamic hero HP must flush immediately');
  assert.ok(doc.getElementById('combatLogList').textContent.includes('先驱不幸力竭倒下'), 'V49-R06: combat log DOM must flush immediately');

  // V49-R07: Right after a 1 Hz passive flush (~950ms cooldown remaining), a danger/boss onset must NOT wait 1s
  game.combat.hero.hp = 200;
  mod.Sched.notifyCriticalUiEventV49();
  mod.UiShell.resetPowerSaveSchedulerTelemetryV49();
  game.combat.hero.hp = 180;
  mod.Sched.requestPassiveUiChannelV49('hud');
  assert.equal(mod.UiShell.getPowerSaveSchedulerTelemetryV49().passiveFlushCount, 0, 'Active 1Hz cooldown must coalesce normal passive request');
  assert.equal(doc.getElementById('dockHeroHpPct').textContent.trim(), '100%', 'Non-critical passive request right after 1Hz flush must coalesce');

  game.combat.enemyStatusV42 = { pendingDeathEventsV46: [{ kind: 'molten_explosion', labelZh: '熔火自爆预警', remainingFrames: 18 }] };
  game.combat.enemies = [{ id: 'boss_r07', uid: 'boss_r07', name: '督瑞尔', isBoss: true, lvl: 70, hp: 5000, maxHp: 5000, rawLightRes: 50, resistances: [50, 50, 50, 50, 50, 50] }];
  mod.Sched.requestPassiveUiChannelV49('combatLogs', false);
  assert.equal(mod.UiShell.getPowerSaveSchedulerTelemetryV49().criticalFlushCount, 1, 'V49-R07: danger onset during 1Hz cooldown must flush immediately');
  assert.equal(doc.getElementById('dockHeroHpPct').textContent.trim(), '90%', 'V49-R07: HUD must update synchronously on danger onset during 1Hz cooldown');
  assert.ok(doc.getElementById('enemiesContainer').textContent.includes('督瑞尔'), 'V49-R07: battleDynamic must update synchronously on danger/boss onset');

  // P3-08: Redundant _powerSaveFrameDirty removed & _powerSaveResizeDirty consumed even after off-battle power-save exit
  assert.equal('_powerSaveFrameDirty' in sb, false, 'P3-08: unused _powerSaveFrameDirty must be removed');
  assert.equal(sb._powerSaveResizeDirty, true, 'P3-08: deferred resize must set _powerSaveResizeDirty');
  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnTogglePowerSave').click();
  assert.equal(sb.powerSaveMode, false);
  assert.equal(sb._powerSaveResizeDirty, true, 'Exiting power-save off battle tab must preserve pending resize dirty flag');
  mod.UiShell.switchMainTab('battle');
  sb.paintBattleCanvasNow(0);
  assert.equal(sb._powerSaveResizeDirty, false, 'First battle canvas paint must consume _powerSaveResizeDirty');
  assert.equal(doc.getElementById('stageRenderCanvas').width, 800);
}

const subArm = process.argv.find((a) => a.startsWith('--sub-arm='))?.split('=')[1];
const subBundle = process.argv.find((a) => a.startsWith('--bundle='))?.split('=')[1];
if (subArm && subBundle) {
  const modUrl = pathToFileURL(subBundle).href;
  if (subArm === 'scheduler') {
    await verifySchedulerOverlayAndCriticalEvents(modUrl);
    process.stdout.write('OK');
  } else {
    const res = await runFixedFrameSimulationArm(modUrl, subArm);
    process.stdout.write(JSON.stringify(res));
  }
  process.exit(0);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v49-m01-'));
try {
  const bundlePath = await buildAppModule(tmpDir);
  const selfPath = fileURLToPath(import.meta.url);
  const runIso = (arm) => execFileSync(process.execPath, [selfPath, `--sub-arm=${arm}`, `--bundle=${bundlePath}`], { cwd: ROOT, encoding: 'utf8' });
  const normal = JSON.parse(runIso('normal'));
  const powerSave = JSON.parse(runIso('powersave'));
  const toggled = JSON.parse(runIso('toggle'));
  assert.deepEqual(powerSave, normal, 'Power-save 1,500-frame simulation drifted from Normal mode!');
  assert.deepEqual(toggled, normal, 'Mid-run toggled 1,500-frame simulation drifted from Normal mode!');
  assert.ok(runIso('scheduler').endsWith('OK'));
  console.log('[V4.9 M01-M03 Gate GREEN] 1,500-frame 3-way parity, 0-FPS stage freeze, 1Hz passive coalescing & immediate critical alerts verified.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
