/**
 * PerpetualDusk V4.1 · Minimal Zero-Dependency Chrome DevTools Protocol (CDP) Harness
 * Launches real Chromium (`--headless=new`), manages multi-tab targets on a shared profile,
 * supports `Page.crash`, BFCache event capture, mobile viewport emulation, and `vite preview`.
 */

import { spawn } from 'node:child_process';
import { isManagedLoopbackBlocked, registerSecureLoopbackOrigin, removeBrowserProfile, resolveLoopbackPageHost, startChromiumProcess, startStaticDistServer } from './cdp_browser_harness.mjs';
import { MinimalLoopbackWebSocket } from './cdp_minimal_ws.mjs';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

async function createCdpWebSocket(wsUrl) {
  try {
    const wsMod = await import('ws');
    const WsCtor = wsMod.WebSocket || wsMod.default;
    if (typeof WsCtor === 'function') return new WsCtor(wsUrl, { maxPayload: 128 * 1024 * 1024 });
  } catch {
    // Fall back to built-in global WebSocket when external `ws` is not installed.
  }
  if (typeof globalThis.WebSocket === 'function') return new globalThis.WebSocket(wsUrl);
  return new MinimalLoopbackWebSocket(wsUrl);
}

export function findChromiumBinary() {
  for (const envBin of [process.env.CHROMIUM_BIN, process.env.CHROME_BIN]) {
    if (envBin && fs.existsSync(envBin)) return envBin;
  }
  const cacheRoot = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    const dirs = fs.readdirSync(cacheRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      for (const rel of ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const candidate = path.join(cacheRoot, d, rel);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  for (const bin of [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ]) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('CHROMIUM_BINARY_NOT_FOUND');
}

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

export async function startVitePreviewServer(cwd, port) {
  const sharedOrigin = process.env.STATIC_DIST_ORIGIN;
  const mainRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
  if (sharedOrigin && path.resolve(cwd) === mainRoot) {
    const clean = `${sharedOrigin.replace(/\/+$/, '')}/`;
    registerSecureLoopbackOrigin(clean);
    return { url: clean, close: () => {} };
  }
  if (isManagedLoopbackBlocked()) {
    const s = await startStaticDistServer(path.join(cwd, 'dist'));
    return { url: `${s.origin}/`, close: () => { s.close(); } };
  }
  const viteBin = path.join(cwd, 'node_modules', '.bin', 'vite');
  const child = spawn(viteBin, ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return { url, close: () => { child.kill('SIGTERM'); } };
    } catch {
      // Wait for vite preview to bind.
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  child.kill('SIGKILL');
  throw new Error(`VITE_PREVIEW_TIMEOUT:${url}`);
}

export async function startAwayOriginServer() {
  const port = await getFreePort();
  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-transform' });
    res.end('<!doctype html><html><body><h1>Cross-Origin Away Page</h1></body></html>');
  });
  await new Promise((resolve) => srv.listen(port, '127.0.0.1', resolve));
  const url = `http://${resolveLoopbackPageHost('away')}:${port}/away`;
  registerSecureLoopbackOrigin(url);
  return { url, close: () => srv.close() };
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closedReason = null;
    const rejectAllPending = (reason) => {
      this.closedReason = this.closedReason || reason;
      for (const { reject } of this.pending.values()) reject(new Error(this.closedReason));
      this.pending.clear();
    };
    ws.addEventListener('message', (ev) => {
      const raw = typeof ev.data === 'string' ? ev.data : Buffer.isBuffer(ev.data) ? ev.data.toString('utf8') : String(ev.data);
      this.handleMessage(raw);
    });
    ws.addEventListener('close', (ev) => rejectAllPending(`CDP_WS_CLOSED:${ev?.code ?? 'unknown'}`));
    ws.addEventListener('error', (ev) => rejectAllPending(`CDP_WS_ERROR:${ev?.message || 'socket_error'}`));
  }

  handleMessage(raw) {
    const msg = JSON.parse(raw);
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
      else resolve(msg.result);
      return;
    }
    if (msg.method) {
      const key = `${msg.sessionId ?? ''}:${msg.method}`;
      for (const fn of this.listeners.get(key) ?? []) fn(msg.params);
    }
  }

  send(method, params = {}, sessionId = undefined) {
    if (this.closedReason) return Promise.reject(new Error(this.closedReason));
    const id = this.nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (err) {
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  on(sessionId, method, fn) {
    const key = `${sessionId ?? ''}:${method}`;
    const list = this.listeners.get(key) ?? [];
    list.push(fn);
    this.listeners.set(key, list);
  }
}

async function openCdpTab(cdp, url, viewport = { width: 1280, height: 800, mobile: false }) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  if (viewport) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width, height: viewport.height,
      deviceScaleFactor: viewport.mobile ? 3 : 1, mobile: Boolean(viewport.mobile),
    }, sessionId);
  }
  const bfcacheEvents = [];
  const pageErrors = [];
  cdp.on(sessionId, 'Page.backForwardCacheNotUsed', (p) => bfcacheEvents.push(p));
  cdp.on(sessionId, 'Runtime.exceptionThrown', (p) => pageErrors.push(p.exceptionDetails?.text ?? 'exception'));
  await cdp.send('Page.navigate', { url }, sessionId);

  const evalJs = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) {
      throw new Error(`EVAL_ERR: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    }
    return r.result?.value;
  };
  const waitFor = async (expression, timeoutMs = 15000) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      try {
        const val = await evalJs(expression);
        if (val) return val;
      } catch {
        // Page navigating or context rebuilding.
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error(`WAIT_FOR_TIMEOUT(${timeoutMs}ms): ${expression}`);
  };
  return {
    targetId, sessionId, bfcacheEvents, pageErrors, evalJs, waitFor,
    lifecycle: (state) => cdp.send('Page.setWebLifecycleState', { state }, sessionId),
    bringToFront: () => cdp.send('Page.bringToFront', {}, sessionId),
    screenshot: async (opts = {}) => (await cdp.send('Page.captureScreenshot', { format: 'png', ...opts }, sessionId)).data,
    navigate: (nextUrl) => cdp.send('Page.navigate', { url: nextUrl }, sessionId),
    hardReload: () => cdp.send('Page.reload', { ignoreCache: true }, sessionId),
    async sampleRetainedResources() {
      await cdp.send('HeapProfiler.collectGarbage', {}, sessionId);
      const { usedSize } = await cdp.send('Runtime.getHeapUsage', {}, sessionId);
      const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters', {}, sessionId);
      return { heapMiB: +(usedSize / 1048576).toFixed(2), nodes, jsEventListeners };
    },
    crash: () => Promise.race([
      cdp.send('Page.crash', {}, sessionId).catch(() => {}),
      new Promise((r) => setTimeout(r, 600)),
    ]),
    close: () => Promise.race([
      cdp.send('Target.closeTarget', { targetId }).catch(() => {}),
      new Promise((r) => setTimeout(r, 1500)),
    ]),
  };
}

export { removeBrowserProfile };

export async function launchChromiumCdp(userDataDir) {
  const { proc, wsUrl } = await startChromiumProcess(findChromiumBinary(), userDataDir, ['--no-proxy-server']);

  const ws = await createCdpWebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const cdp = new CdpClient(ws);
  const version = await cdp.send('Browser.getVersion');

  return {
    version,
    openTab: (url, viewport) => openCdpTab(cdp, url, viewport),
    async close() {
      try { await Promise.race([cdp.send('Browser.close'), new Promise((r) => setTimeout(r, 1200))]); } catch { /* ignore */ }
      try { ws.close(); } catch { /* ignore */ }
      if (proc.exitCode !== null || proc.signalCode !== null) return;
      try { proc.kill('SIGTERM'); } catch { /* ignore */ }
      const timer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* ignore */ } }, 2500);
      timer.unref?.();
      await new Promise(resolve => proc.once('exit', resolve));
      clearTimeout(timer);
    },
  };
}
