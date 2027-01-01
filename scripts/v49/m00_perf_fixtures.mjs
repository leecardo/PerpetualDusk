/**
 * PerpetualDusk V4.9.0 · M00/M10 Deterministic Performance Fixtures & In-Page Probes
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildCanonicalHeroBuild, buildShellSlotForMastery, buildTierLoadoutForMastery } from '../v41/balance_loadout_presets.mjs';
import { loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { findChromiumBinary, removeBrowserProfile } from '../v41/cdp_browser_helper.mjs';
import { startChromiumProcess } from '../v41/cdp_browser_harness.mjs';
import { MinimalLoopbackWebSocket } from '../v41/cdp_minimal_ws.mjs';

export const FIXED_BATTLE_SEEDS_V49 = Object.freeze({
  combatHitAndCrit: 0x20270101,
  triggerAndProc: 0x20270102,
  lootAndForge: 0x20270103,
  encounterSpawn: 0x49000001,
});

export function buildFixed230JewelsV49() {
  const out = [{
    jewelUid: 'm00_facet_fire_0',
    rarity: 'unique',
    uniqueJewelFamilyId: 'facet_prism_fire',
    label: '棱光刻面·焚星',
    reqLevel: 55,
    payload: { sourcePenetration: [0, 5, 0, 0, 0, 0], globalIncByElement: [0, 0.14, 0, 0, 0, 0] },
  }];
  for (let i = 0; i < 229; i++) {
    const spd = Number((6 + Math.max(0, i - 2) / 100).toFixed(2));
    out.push({
      jewelUid: `m00_rare_230_${String(i).padStart(3, '0')}`,
      rarity: 'rare',
      label: '赫拉迪姆亮金宝珠',
      reqLevel: 48,
      payload: {
        globalIasPct: spd,
        globalFcrPct: spd,
        deploySpeedPct: spd,
        resistances: [0, 15, 0, 0, 0, 0],
      },
    });
  }
  return out;
}

export function buildFixed1000DiscreteJewelsV49() {
  const facets = [
    ['facet_prism_fire', '棱光刻面·焚星', 1],
    ['facet_prism_cold', '棱光刻面·凛冬', 2],
    ['facet_prism_light', '棱光刻面·雷穹', 3],
    ['facet_prism_poison', '棱光刻面·蚀骨', 4],
  ].map(([fam, label, idx], i) => {
    const pen = [0, 0, 0, 0, 0, 0];
    const inc = [0, 0, 0, 0, 0, 0];
    pen[idx] = 5;
    inc[idx] = 0.14;
    return {
      jewelUid: `m00_1k_u_${i}`,
      rarity: 'unique',
      uniqueJewelFamilyId: fam,
      label,
      reqLevel: 55,
      payload: { sourcePenetration: pen, globalIncByElement: inc },
    };
  });
  const rares = [];
  for (let i = 0; i < 996; i++) {
    const spd = Number((6 + (i % 400) / 100).toFixed(2));
    const resVal = 10 + (Math.floor(i / 400) % 9);
    const elemIdx = 1 + (Math.floor(i / 200) % 5);
    const resistances = [0, 0, 0, 0, 0, 0];
    resistances[elemIdx] = resVal;
    rares.push({
      jewelUid: `m00_1k_r_${String(i).padStart(4, '0')}`,
      rarity: 'rare',
      label: '赫拉迪姆亮金宝珠',
      reqLevel: 48 - (i % 5),
      locked: i % 17 === 0 ? true : undefined,
      payload: { globalIasPct: spd, globalFcrPct: spd, deploySpeedPct: spd, resistances },
    });
  }
  return [...facets, ...rares];
}

export function buildFixed1000SameGroupJewelsV49() {
  return Array.from({ length: 1000 }, (_, i) => ({
    jewelUid: `m00_same_${String(i).padStart(4, '0')}`,
    rarity: 'rare',
    label: '赫拉迪姆亮金宝珠',
    reqLevel: 48,
    locked: i < 5 ? true : undefined,
    payload: { globalIasPct: 6, globalFcrPct: 6, deploySpeedPct: 6, resistances: [0, 15, 0, 0, 0, 0] },
  }));
}

export async function buildHighPressure2AL8ASpecV49() {
  const m = await loadBalanceCoreModule();
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '2A');
  const extra = {
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c8_druid',
      secondaryMasteryId: '8A',
      inheritanceChoiceId: '8a_inh_cataclysm',
      transmutationChannels: [],
    },
    secondaryPoints: { r: 10, t: 0, inh: 12, k: 0 },
  };
  const build = buildCanonicalHeroBuild(m, pm, 'L', 75, extra);
  const loadout = buildTierLoadoutForMastery(m, pm, 'graduation', build, { includeSunder: true });
  const slot = buildShellSlotForMastery(m, pm, 'L', 75, 'nightmare');
  const equippedBySlot = Object.fromEntries(
    m.HERO_EQUIP_SLOTS_V41.filter((s) => loadout.equippedBySlot[s]).map((s) => [s, loadout.equippedBySlot[s]]),
  );
  return {
    label: '2A-L+8A',
    masteryId: '2A',
    secondaryMastery: 'primal_druid',
    charBuild: { ...slot.charBuild, secMode: 'dual_class', secDoctrine: 'A', secSkills: [10, 0, 12, 0], secInhChoiceId: '8a_inh_cataclysm' },
    priRanks: slot.charBuildV2?.priRanks ?? null,
    equippedBySlot,
  };
}

export function readLinuxProcTreeCpuSeconds(rootPid, clkTck = 100) {
  if (process.platform !== 'linux' || !rootPid) return { totalCpuSec: null, procCount: 0 };
  const childrenByPpid = new Map();
  const ticksByPid = new Map();
  for (const name of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const raw = fs.readFileSync(`/proc/${name}/stat`, 'utf8');
      const rParen = raw.lastIndexOf(')');
      if (rParen < 0) continue;
      const fields = raw.slice(rParen + 2).trim().split(/\s+/);
      const pid = Number(name);
      const ppid = Number(fields[1]);
      const utime = Number(fields[11]);
      const stime = Number(fields[12]);
      ticksByPid.set(pid, (utime + stime) / clkTck);
      const arr = childrenByPpid.get(ppid) ?? [];
      arr.push(pid);
      childrenByPpid.set(ppid, arr);
    } catch {
      // Process exited during scan.
    }
  }
  let total = 0;
  let count = 0;
  const queue = [rootPid];
  const seen = new Set();
  while (queue.length > 0) {
    const pid = queue.shift();
    if (seen.has(pid)) continue;
    seen.add(pid);
    if (ticksByPid.has(pid)) {
      total += ticksByPid.get(pid);
      count += 1;
    }
    for (const ch of childrenByPpid.get(pid) ?? []) queue.push(ch);
  }
  return { totalCpuSec: Number(total.toFixed(4)), procCount: count };
}

export function installBattleProbeInPage() {
  if (window.__v49M00Probe) return true;
  const sb = window.StageBridge;
  const state = {
    active: false,
    logicTicks: 0,
    hudMutations: 0,
    hiddenDrawerMutations: 0,
    longTasksCount: 0,
    longTasksTotalMs: 0,
    longPaintFramesOver16_7Ms: 0,
    longPaintFramesOver50Ms: 0,
    peakSettleQueue: 0,
    settleBlockedMs: 0,
    lastRafWallMs: 0,
    peakVfxQueue: 0,
  };
  const origNotify = sb.notifyTick.bind(sb);
  sb.notifyTick = (...args) => {
    if (state.active) {
      state.logicTicks += 1;
      const q = (sb.pops?.length ?? 0) + (sb.vfxParticles?.length ?? 0) + (sb.burstFx?.length ?? 0) + (sb.lootBeams?.length ?? 0);
      if (q > state.peakVfxQueue) state.peakVfxQueue = q;
      const sq = (window.PerpetualDuskV41?.session?.pendingWriteCount ?? 0) + (window.hasPendingV41SettlementsV4?.() ? 1 : 0);
      if (sq > state.peakSettleQueue) state.peakSettleQueue = sq;
    }
    return origNotify(...args);
  };
  const origPaint = sb.paintBattleCanvasNow.bind(sb);
  sb.paintBattleCanvasNow = (...args) => {
    const t0 = performance.now();
    const res = origPaint(...args);
    if (state.active) {
      const dt = performance.now() - t0;
      if (dt > 16.67) state.longPaintFramesOver16_7Ms += 1;
      if (dt > 50) state.longPaintFramesOver50Ms += 1;
    }
    return res;
  };
  const origLoop = sb.renderLoop.bind(sb);
  sb.renderLoop = (ts) => {
    const now = performance.now();
    if (state.active && state.lastRafWallMs > 0 && window.hasPendingV41SettlementsV4?.()) {
      state.settleBlockedMs += Math.max(0, Math.min(100, now - state.lastRafWallMs));
      const sq = (window.PerpetualDuskV41?.session?.pendingWriteCount ?? 0) + 1;
      if (sq > state.peakSettleQueue) state.peakSettleQueue = sq;
    }
    state.lastRafWallMs = now;
    return origLoop(ts);
  };
  const visObs = new MutationObserver((recs) => { if (state.active) state.hudMutations += recs.length; });
  const hidObs = new MutationObserver((recs) => { if (state.active) state.hiddenDrawerMutations += recs.length; });
  const topHeader = document.querySelector('header.pd-topbar-shell');
  const battleSec = document.getElementById('view-battle');
  if (topHeader) visObs.observe(topHeader, { subtree: true, childList: true, characterData: true, attributes: true });
  if (battleSec) visObs.observe(battleSec, { subtree: true, childList: true, characterData: true, attributes: true });
  for (const id of ['heroBattleCard', 'mercBattleCard', 'enemiesContainer']) {
    const el = document.getElementById(id);
    if (el) hidObs.observe(el, { subtree: true, childList: true, characterData: true });
  }
  if (typeof PerformanceObserver === 'function') {
    try {
      const po = new PerformanceObserver((list) => {
        if (!state.active) return;
        for (const e of list.getEntries()) {
          state.longTasksCount += 1;
          state.longTasksTotalMs += e.duration;
        }
      });
      po.observe({ entryTypes: ['longtask'] });
    } catch { /* unsupported */ }
  }
  window.__v49M00Probe = state;
  return true;
}

export function medianOf(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : Number(((s[mid - 1] + s[mid]) / 2).toFixed(3));
}

function resolveChromiumBinV49() {
  try { return findChromiumBinary(); } catch { /* check shared /home/ubuntu cache */ }
  const shared = '/home/ubuntu/.cache/ms-playwright/chromium-1223/chrome-linux/chrome';
  if (fs.existsSync(shared)) return shared;
  throw new Error('CHROMIUM_BINARY_NOT_FOUND');
}

export async function launchIsolatedPerfBrowserV49(viewport = { width: 1280, height: 800, mobile: false }, existingProfile = '') {
  const profile = existingProfile || fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v49-m00-'));
  const keepProfile = Boolean(existingProfile);
  const flags = ['--no-proxy-server', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'];
  const { proc, wsUrl } = await startChromiumProcess(resolveChromiumBinV49(), profile, flags);
  const ws = typeof globalThis.WebSocket === 'function' ? new globalThis.WebSocket(wsUrl) : new MinimalLoopbackWebSocket(wsUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  let seq = 0;
  const pending = new Map();
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    const timer = setTimeout(() => { if (pending.delete(id)) rej(new Error(`CDP timeout: ${method}`)); }, 45000);
    pending.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
    }
  });
  const version = await send('Browser.getVersion');
  const openPage = async (url, vp = viewport) => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const pageErrors = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.sessionId === sessionId && msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params?.exceptionDetails?.text ?? 'exception');
      }
    });
    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Performance.enable', { timeDomain: 'threadTicks' }, sessionId);
    await send('Emulation.setDeviceMetricsOverride', {
      width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr ?? (vp.mobile ? 3 : 1), mobile: Boolean(vp.mobile),
    }, sessionId);
    await send('Page.navigate', { url }, sessionId);
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result?.value;
    };
    let ready = false;
    const deadline = Date.now() + 25000;
    const phaseExpr = vp.allowStandby
      ? '["ACTIVE", "STANDBY"].includes(window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase)'
      : 'window.ChronicleRuntime?.initialized && document.getElementById("inpV41HeroName") && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.()?.phase === "ACTIVE"';
    while (Date.now() < deadline) {
      ready = await evalJs(`Boolean(window.StageBridge && (${phaseExpr}))`).catch(() => false);
      if (ready) break;
      await sleep(80);
    }
    if (!ready) throw new Error('M00_PAGE_BOOT_TIMEOUT');
    return {
      targetId, sessionId, pageErrors, evalJs,
      sendCdp: (m, p = {}) => send(m, p, sessionId),
      getMetrics: async () => Object.fromEntries(((await send('Performance.getMetrics', {}, sessionId)).metrics ?? []).map((x) => [x.name, x.value])),
      closeTab: () => send('Target.closeTarget', { targetId }).catch(() => {}),
    };
  };
  const close = async () => {
    try { ws.close(); } catch { /* ignore */ }
    try { proc.kill('SIGTERM'); } catch { /* ignore */ }
    await sleep(150);
    try { if (proc.exitCode === null) proc.kill('SIGKILL'); } catch { /* ignore */ }
    if (!keepProfile) removeBrowserProfile(profile);
  };
  return { pid: proc.pid, version, openPage, close };
}
