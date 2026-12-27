import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildCanonicalHeroBuild, buildShellSlotForMastery, buildTierLoadoutForMastery } from '../v41/balance_loadout_presets.mjs';
import { loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { findChromiumBinary, removeBrowserProfile } from '../v41/cdp_browser_helper.mjs';
import { startChromiumProcess, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { MinimalLoopbackWebSocket } from '../v41/cdp_minimal_ws.mjs';
import { installAudioHooksInPage, installStagePerfHooksInPage, setupPerfHeroesInPage, switchAndMeasureRouteInPage } from './stagePerfBrowserProbe.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const outDir = path.join(root, 'reports/v48/m01');
const phase = (process.argv.find(a => a.startsWith('--phase=')) ?? '--phase=smoke').split('=')[1];

const ROUTES = [
  { label: '4A-L', masteryId: '4A', branch: 'L' },
  { label: '6C-L', masteryId: '6C', branch: 'L' },
  { label: '7A-L', masteryId: '7A', branch: 'L' },
  { label: '2B-L', masteryId: '2B', branch: 'L' },
  { label: '5C-L', masteryId: '5C', branch: 'L' },
  { label: '2A-L+8A', masteryId: '2A', branch: 'L', mixed8A: true },
];

function buildRouteSpecs(m) {
  return ROUTES.map((r) => {
    const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === r.masteryId);
    const extra = r.mixed8A ? {
      secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8A', inheritanceChoiceId: '8a_inh_cataclysm', transmutationChannels: [] },
      secondaryPoints: { r: 10, t: 0, inh: 12, k: 0 },
    } : {};
    const build = buildCanonicalHeroBuild(m, pm, r.branch, 75, extra);
    const loadout = buildTierLoadoutForMastery(m, pm, 'graduation', build, { includeSunder: true });
    const slot = buildShellSlotForMastery(m, pm, r.branch, 75, 'nightmare');
    const charBuild = {
      ...slot.charBuild,
      secMode: 'dual_class',
      secDoctrine: 'A',
      secSkills: r.mixed8A ? [10, 0, 12, 0] : [0, 0, 0, 0],
      ...(r.mixed8A ? { secInhChoiceId: '8a_inh_cataclysm' } : {}),
    };
    return {
      label: r.label,
      masteryId: r.masteryId,
      secondaryMastery: r.mixed8A ? 'primal_druid' : '',
      charBuild,
      priRanks: slot.charBuildV2?.priRanks ?? null,
      equippedBySlot: Object.fromEntries(m.HERO_EQUIP_SLOTS_V41.filter(s => loadout.equippedBySlot[s]).map(s => [s, loadout.equippedBySlot[s]])),
    };
  });
}

async function openPerfBrowser(url) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-perf-'));
  const extraFlags = ['--no-proxy-server', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'];
  const { proc, wsUrl } = await startChromiumProcess(findChromiumBinary(), profile, extraFlags);
  const ws = typeof globalThis.WebSocket === 'function' ? new globalThis.WebSocket(wsUrl) : new MinimalLoopbackWebSocket(wsUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  let seq = 0;
  const pending = new Map();
  const pageErrors = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params?.exceptionDetails?.text ?? 'exception');
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    const timer = setTimeout(() => { if (pending.delete(id)) rej(new Error(`CDP timeout: ${method}`)); }, 45000);
    pending.set(id, { res: v => { clearTimeout(timer); res(v); }, rej: e => { clearTimeout(timer); rej(e); } });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
  const version = await send('Browser.getVersion');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Performance.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send('Page.navigate', { url }, sessionId);
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await evalJs('Boolean(window.ChronicleRuntime?.initialized && window.StageBridge && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === "ACTIVE")').catch(() => false)) break;
    await new Promise(r => setTimeout(r, 100));
  }
  const cdpMetrics = async () => Object.fromEntries(((await send('Performance.getMetrics', {}, sessionId)).metrics ?? []).map(x => [x.name, x.value]));
  const close = async () => {
    try { ws.close(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    removeBrowserProfile(profile);
  };
  return { version, evalJs, cdpMetrics, pageErrors, close };
}

function aggregateSegments(segments) {
  const paints = segments.flatMap(s => s.rawPaints).sort((a, b) => a - b);
  const pct = q => paints.length ? paints[Math.min(paints.length - 1, Math.max(0, Math.ceil(paints.length * q) - 1))] : 0;
  const elapsedSec = segments.reduce((a, s) => a + s.elapsedSec, 0);
  const createdTotal = segments.reduce((a, s) => a + s.createdTotal, 0);
  const evictedTotal = segments.reduce((a, s) => a + s.evictedTotal, 0);
  return {
    elapsedSec: Number(elapsedSec.toFixed(3)),
    paintFrames: paints.length,
    logicTicks: segments.reduce((a, s) => a + s.logicTicks, 0),
    paintP50Ms: Number(pct(0.50).toFixed(3)),
    paintP95Ms: Number(pct(0.95).toFixed(3)),
    paintP99Ms: Number(pct(0.99).toFixed(3)),
    paintMeanMs: Number((paints.length ? paints.reduce((a, b) => a + b, 0) / paints.length : 0).toFixed(3)),
    paintMaxMs: Number((paints.at(-1) ?? 0).toFixed(3)),
    longFramesOver16_7Ms: paints.filter(v => v > 16.67).length,
    longFramesOver33_3Ms: paints.filter(v => v > 33.33).length,
    longFramesOver50Ms: paints.filter(v => v > 50).length,
    peakConcurrentVfx: Math.max(...segments.map(s => s.peakConcurrentVfx)),
    peakConcurrentVfxObjects: Math.max(...segments.map(s => s.peakConcurrentVfxObjects)),
    peakVfxDrawsPerFrame: Math.max(...segments.map(s => s.peakVfxDrawsPerFrame)),
    createdTotal,
    evictedTotal,
    createdPerSec: Number((createdTotal / elapsedSec).toFixed(2)),
    evictedPerSec: Number((evictedTotal / elapsedSec).toFixed(2)),
    peakQueueDepth: Math.max(...segments.map(s => s.peakQueueDepth)),
    peakPops: Math.max(...segments.map(s => s.peakPops)),
    peakPendingDotBuckets: Math.max(...segments.map(s => s.peakPendingDotBuckets)),
    heapUsedStartBytes: segments[0]?.heapUsedStartBytes ?? null,
    heapUsedEndBytes: segments.at(-1)?.heapUsedEndBytes ?? null,
    heapUsedPeakBytes: Math.max(...segments.map(s => s.heapUsedPeakBytes ?? 0)) || null,
    heapTotalPeakBytes: Math.max(...segments.map(s => s.heapTotalPeakBytes ?? 0)) || null,
    audioActivePeak: Math.max(...segments.map(s => s.audioActivePeak)),
    audioActiveEnd: segments.at(-1)?.audioActiveEnd ?? 0,
    audioCreated: segments.reduce((a, s) => a + s.audioCreated, 0),
    audioReleased: segments.reduce((a, s) => a + s.audioReleased, 0),
    peakCompanions: Math.max(...segments.map(s => s.peakCompanions)),
    peakPersistentFields: Math.max(...segments.map(s => s.peakPersistentFields)),
  };
}

const stripRaw = ({ rawPaints: _r, ...rest }) => rest;
const median3 = vals => [...vals].sort((a, b) => a - b)[1];

async function runLiveCollection() {
  const m = await loadBalanceCoreModule();
  const specs = buildRouteSpecs(m);
  const srv = await startStaticDistServer(path.join(root, 'dist'));
  const br = await openPerfBrowser(`${srv.origin}/`);
  try {
    await br.evalJs(`(${installAudioHooksInPage.toString()})()`);
    await br.evalJs(`(${installStagePerfHooksInPage.toString()})()`);
    const envMeta = await br.evalJs(`(${setupPerfHeroesInPage.toString()})(${JSON.stringify(specs)})`);
    const env = {
      platform: os.platform(), arch: os.arch(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model ?? 'unknown',
      node: process.version, browser: br.version.product, userAgent: br.version.userAgent,
      viewport: '1280x800', dpr: envMeta.dpr, speedMult: 5, theme: 'hd2d_diorama',
      hasMemoryApi: envMeta.hasMemoryApi, audioContextState: envMeta.audioContextState,
      seeds: { combatHitAndCrit: '0x20261219', triggerAndProc: '0x20261220', lootAndForge: '0x20261221', encounterSpawn: '0x48010001' },
    };
    fs.mkdirSync(outDir, { recursive: true });
    if (phase === 'smoke' || phase === 'rounds') {
      const warmMs = phase === 'smoke' ? 1000 : 5000;
      const segMs = phase === 'smoke' ? 1000 : 10000;
      const roundCount = phase === 'smoke' ? 1 : 3;
      for (let i = 0; i < ROUTES.length; i++) {
        await br.evalJs(`(${switchAndMeasureRouteInPage.toString()})(${JSON.stringify(envMeta.slotIds[ROUTES[i].label])}, ${i * 97}, ${warmMs}, false)`);
        if (phase !== 'smoke') console.log(`[perf:${phase}] warmup ${i + 1}/${ROUTES.length} (${ROUTES[i].label})`);
      }
      console.log(`[perf:${phase}] warmup ${ROUTES.length * warmMs / 1000}s done`);
      const rounds = [];
      const byRoute = Object.fromEntries(ROUTES.map(r => [r.label, []]));
      for (let rd = 1; rd <= roundCount; rd++) {
        const segs = [];
        for (let i = 0; i < ROUTES.length; i++) {
          const label = ROUTES[i].label;
          const seg = await br.evalJs(`(${switchAndMeasureRouteInPage.toString()})(${JSON.stringify(envMeta.slotIds[label])}, ${rd * 1000 + i * 97}, ${segMs}, true)`);
          const cdp = await br.cdpMetrics();
          seg.cdpAudioHandlers = cdp.AudioHandlers ?? null;
          seg.cdpJsHeapUsedBytes = cdp.JSHeapUsedSize ?? null;
          assert.ok(seg.createdTotal > 0, `Expected active stage creations for ${label}`);
          segs.push({ route: label, ...seg });
          byRoute[label].push(stripRaw(seg));
          console.log(`[perf:${phase}] R${rd} ${label} frames=${seg.paintFrames} ticks=${seg.logicTicks} p95=${seg.paintP95Ms}ms vfx=${seg.peakConcurrentVfx} cr=${seg.createdPerSec}/s ev=${seg.evictedPerSec}/s q=${seg.peakQueueDepth} comp=${seg.peakCompanions} fld=${seg.peakPersistentFields} aud=${seg.audioActivePeak} heap=${Math.round((seg.heapUsedEndBytes ?? 0) / 1048576)}MB`);
        }
        rounds.push({ round: rd, summary: aggregateSegments(segs), routes: segs.map(stripRaw) });
      }
      assert.deepEqual(br.pageErrors, []);
      const payload = { phase, env, warmupSec: ROUTES.length * warmMs / 1000, rounds, byRoute };
      if (phase === 'rounds') {
        payload.medians = {
          paintP50Ms: median3(rounds.map(r => r.summary.paintP50Ms)),
          paintP95Ms: median3(rounds.map(r => r.summary.paintP95Ms)),
          paintP99Ms: median3(rounds.map(r => r.summary.paintP99Ms)),
          byRoute: Object.fromEntries(ROUTES.map(r => [r.label, {
            paintP50Ms: median3(byRoute[r.label].map(x => x.paintP50Ms)),
            paintP95Ms: median3(byRoute[r.label].map(x => x.paintP95Ms)),
            paintP99Ms: median3(byRoute[r.label].map(x => x.paintP99Ms)),
          }])),
        };
        fs.writeFileSync(path.join(outDir, 'stage-perf-rounds.json'), JSON.stringify(payload, null, 2) + '\n');
      }
      return;
    }
    if (phase === 'soak10m') await runSoak10m(br, envMeta, env);
  } finally {
    await br.close();
    await srv.close();
  }
}

async function runSoak10m(br, envMeta, env) {
  const minutes = [];
  const allSegs = [];
  for (let min = 1; min <= 10; min++) {
    const minSegs = [];
    for (let i = 0; i < ROUTES.length; i++) {
      const label = ROUTES[i].label;
      const seg = await br.evalJs(`(${switchAndMeasureRouteInPage.toString()})(${JSON.stringify(envMeta.slotIds[label])}, ${10000 + min * 1000 + i * 97}, 10000, true)`);
      const cdp = await br.cdpMetrics();
      seg.cdpAudioHandlers = cdp.AudioHandlers ?? null;
      seg.cdpJsHeapUsedBytes = cdp.JSHeapUsedSize ?? null;
      assert.ok(seg.createdTotal > 0, `Expected active stage creations for ${label}`);
      minSegs.push({ route: label, ...seg });
      allSegs.push(seg);
      console.log(`[perf:soak10m] M${min}/10 ${label} p95=${seg.paintP95Ms}ms cr=${seg.createdPerSec}/s q=${seg.peakQueueDepth}`);
    }
    const minSummary = aggregateSegments(minSegs);
    const cdpEnd = await br.cdpMetrics();
    minutes.push({ minute: min, ...minSummary, cdpAudioHandlers: cdpEnd.AudioHandlers ?? null, cdpJsHeapUsedBytes: cdpEnd.JSHeapUsedSize ?? null });
    console.log(`[perf:soak10m] M${min}/10 DONE frames=${minSummary.paintFrames} ticks=${minSummary.logicTicks} p95=${minSummary.paintP95Ms}ms p99=${minSummary.paintP99Ms}ms vfx=${minSummary.peakConcurrentVfx} queue=${minSummary.peakQueueDepth} audio=${minSummary.audioActiveEnd}/${minSummary.audioActivePeak} heap=${Math.round((minSummary.heapUsedEndBytes ?? 0) / 1048576)}MB`);
    fs.writeFileSync(path.join(outDir, 'stage-perf-soak10m.json'), JSON.stringify({ phase, env, completedMinutes: min, overall: aggregateSegments(allSegs), minutes }, null, 2) + '\n');
  }
  assert.deepEqual(br.pageErrors, []);
}

function freezePerfBaseline() {
  const roundsRaw = fs.readFileSync(path.join(outDir, 'stage-perf-rounds.json'), 'utf8');
  const soakRaw = fs.readFileSync(path.join(outDir, 'stage-perf-soak10m.json'), 'utf8');
  const roundsData = JSON.parse(roundsRaw);
  const soakData = JSON.parse(soakRaw);
  assert.equal(roundsData.warmupSec, 30);
  assert.equal(roundsData.rounds.length, 3);
  assert.equal(soakData.completedMinutes, 10);
  assert.ok(soakData.overall.elapsedSec >= 595);
  const frozen = {
    stage: 'M01',
    specRef: 'docs/v4.8/v48_roadmap_and_technical_spec.md#6.4',
    env: roundsData.env,
    artifacts: {
      'reports/v48/m01/stage-perf-rounds.json': { sha256: createHash('sha256').update(roundsRaw).digest('hex'), rounds: 3, warmupSec: 30 },
      'reports/v48/m01/stage-perf-soak10m.json': { sha256: createHash('sha256').update(soakRaw).digest('hex'), minutes: 10, elapsedSec: soakData.overall.elapsedSec },
    },
    medians60s: roundsData.medians,
    rounds60s: roundsData.rounds.map(r => ({ round: r.round, ...r.summary })),
    byRoute10s: roundsData.byRoute,
    soak10m: { overall: soakData.overall, minutes: soakData.minutes },
  };
  fs.writeFileSync(path.join(root, 'docs/v4.8/M01_STAGE_PERF_BASELINE.json'), JSON.stringify(frozen, null, 2) + '\n');
  console.log('[perf:freeze] docs/v4.8/M01_STAGE_PERF_BASELINE.json written');
}

if (phase === 'freeze') freezePerfBaseline();
else await runLiveCollection();
