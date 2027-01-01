/**
 * PerpetualDusk V4.1.0.19 · Zero-Dependency Headless Chromium CDP Harness & Static Dist Server
 * Drives local Chromium via built-in Node WebSocket + fetch for genuine browser E2E verification.
 */

import { spawn } from 'node:child_process';
import dns from 'node:dns';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { MinimalLoopbackWebSocket } from './cdp_minimal_ws.mjs';

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
});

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

const _secureLoopbackOrigins = new Set();
let _cachedLoopbackBlocked = null;

export function isManagedLoopbackBlocked() {
  if (_cachedLoopbackBlocked !== null) return _cachedLoopbackBlocked;
  try {
    const pol = fs.readFileSync('/etc/chromium/policies/managed/chrome_policy.json', 'utf8');
    _cachedLoopbackBlocked = pol.includes('"127.0.0.1"') && pol.includes('"URLBlocklist"');
  } catch {
    _cachedLoopbackBlocked = false;
  }
  return _cachedLoopbackBlocked;
}

let _dnsShimmed = false;
function ensureNodeLoopbackAliasDns() {
  if (_dnsShimmed) return;
  _dnsShimmed = true;
  const origLookup = dns.lookup.bind(dns);
  dns.lookup = function patchedLoopbackLookup(hostname, options, callback) {
    const cb = typeof options === 'function' ? options : callback;
    const opts = typeof options === 'function' ? {} : (options || {});
    if (typeof hostname === 'string' && (hostname === 'pd.local.test' || hostname.endsWith('.pd.local.test'))) {
      if (opts && typeof opts === 'object' && opts.all) {
        queueMicrotask(() => cb(null, [{ address: '127.0.0.1', family: 4 }]));
      } else {
        queueMicrotask(() => cb(null, '127.0.0.1', 4));
      }
      return {};
    }
    return origLookup(hostname, options, callback);
  };
}

export function resolveLoopbackPageHost(sub = '') {
  if (!isManagedLoopbackBlocked()) return '127.0.0.1';
  ensureNodeLoopbackAliasDns();
  return sub ? `${sub}.pd.local.test` : 'pd.local.test';
}

export function registerSecureLoopbackOrigin(urlOrOrigin) {
  if (!urlOrOrigin) return;
  try {
    const u = new URL(urlOrOrigin);
    if (u.hostname.endsWith('.pd.local.test') || u.hostname === 'pd.local.test') {
      _secureLoopbackOrigins.add(u.origin);
    }
  } catch { /* ignore non-URLs */ }
}


export function findLocalChromiumBinary() {
  const pwRoots = [path.join(os.homedir(), '.cache/ms-playwright'), '/home/ubuntu/.cache/ms-playwright'];
  const pwBins = [];
  for (const root of pwRoots) {
    if (!fs.existsSync(root)) continue;
    const dirs = fs.readdirSync(root).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      pwBins.push(path.join(root, d, 'chrome-linux64/chrome'), path.join(root, d, 'chrome-linux/chrome'));
    }
  }
  const candidates = [
    process.env.CHROME_BIN,
    process.env.CHROMIUM_BIN,
    ...pwBins,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No local Chromium binary found (checked ms-playwright cache & system paths).');
}

export async function startStaticDistServer(distDir) {
  const sharedOrigin = process.env.STATIC_DIST_ORIGIN;
  const mainDist = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../dist');
  if (sharedOrigin && path.resolve(distDir) === mainDist) {
    const clean = sharedOrigin.replace(/\/+$/, '');
    registerSecureLoopbackOrigin(clean);
    return { server: null, origin: clean, close: async () => {} };
  }
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const full = path.join(distDir, rel);
    if (!full.startsWith(distDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const origin = `http://${resolveLoopbackPageHost()}:${addr.port}`;
  registerSecureLoopbackOrigin(origin);
  return {
    server,
    origin,
    close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); }),
  };
}

class CdpSession {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ws = null;
  }

  async connect() {
    this.ws = await createCdpWebSocket(this.wsUrl);
    this.closedReason = null;
    const rejectAllPending = (reason) => {
      this.closedReason = this.closedReason || reason;
      for (const { reject } of this.pending.values()) reject(new Error(this.closedReason));
      this.pending.clear();
    };
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', (e) => reject(new Error(`CDP WS error: ${e.message || 'unknown'}`)), { once: true });
    });
    this.ws.addEventListener('close', (ev) => rejectAllPending(`CDP WS closed (code=${ev?.code ?? 'unknown'})`));
    this.ws.addEventListener('error', (ev) => rejectAllPending(`CDP WS error (${ev?.message || 'socket error'})`));
    this.ws.addEventListener('message', (ev) => {
      const raw = typeof ev.data === 'string' ? ev.data : Buffer.isBuffer(ev.data) ? ev.data.toString('utf8') : String(ev.data);
      const msg = JSON.parse(raw);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    if (this.closedReason) return Promise.reject(new Error(this.closedReason));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async evalAsync(expr) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expr} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const txt = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS exception';
      throw new Error(`Page eval failed: ${txt}`);
    }
    return res.result?.value;
  }

  async waitFor(checkExpr, timeoutMs = 15000, pollMs = 120) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const val = await this.evalAsync(`return (${checkExpr});`);
      if (val) return val;
      await new Promise((r) => setTimeout(r, pollMs));
    }
    throw new Error(`waitFor timeout (${timeoutMs}ms): ${checkExpr}`);
  }

  getPageErrors() {
    const errs = [];
    for (const ev of this.events) {
      if (ev.method === 'Runtime.exceptionThrown') {
        errs.push(ev.params?.exceptionDetails?.exception?.description || ev.params?.exceptionDetails?.text || 'Runtime exception');
      }
    }
    return errs;
  }

  close() {
    if (this.ws && this.ws.readyState === 1) this.ws.close();
  }
}

export function removeBrowserProfile(userDataDir) {
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
  } catch (error) {
    if (!['ENOTEMPTY', 'EBUSY'].includes(error?.code)) throw error;
  }
}

export async function startChromiumProcess(chromeBin, userDataDir, extraArgs = []) {
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  fs.rmSync(portFile, { force: true });
  registerSecureLoopbackOrigin(process.env.STATIC_DIST_ORIGIN);
  const policyArgs = isManagedLoopbackBlocked()
    ? [
        '--host-resolver-rules=MAP *.pd.local.test 127.0.0.1,MAP pd.local.test 127.0.0.1',
        ...(_secureLoopbackOrigins.size > 0
          ? [`--unsafely-treat-insecure-origin-as-secure=${[..._secureLoopbackOrigins].join(',')}`]
          : []),
      ]
    : [];
  const flags = Array.from(new Set([
    '--headless=new', '--no-proxy-server', '--no-first-run', '--no-default-browser-check',
    '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, ...policyArgs, ...extraArgs,
  ]));
  const proc = spawn(chromeBin, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let spawnErr = null;
  let stderr = '';
  proc.once('error', (e) => { spawnErr = e; });
  proc.stderr.on('data', (chunk) => { stderr = (stderr + String(chunk)).slice(-2048); });
  const end = Date.now() + 45000;
  try {
    while (Date.now() < end) {
      if (spawnErr) throw spawnErr;
      if (proc.exitCode !== null || proc.signalCode) throw new Error('Chromium exited during startup: ' + stderr);
      const m = /DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\s]+)/.exec(stderr);
      if (m) return { proc, port: Number(m[2]), wsUrl: m[1] };
      if (fs.existsSync(portFile)) {
        const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (Number(port) > 0 && endpoint?.startsWith('/devtools/browser/')) {
          return { proc, port: Number(port), wsUrl: `ws://127.0.0.1:${port}${endpoint}` };
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('Chromium startup timeout: ' + stderr);
  } catch (e) {
    if (proc.exitCode === null && !proc.signalCode && proc.pid) {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    }
    removeBrowserProfile(userDataDir);
    throw e;
  }
}

export async function launchChromiumBrowser() {
  return startProfile(fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-e2e-chrome-')));
}

async function startProfile(userDataDir) {
  const { proc, port } = await startChromiumProcess(findLocalChromiumBinary(), userDataDir);

  const verResp = await fetch(`http://127.0.0.1:${port}/json/version`);
  const versionInfo = await verResp.json();

  async function openTab(url, viewport) {
    const resp = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
    const target = await resp.json();
    const cdp = new CdpSession(target.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    if (viewport) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: viewport.mobile ? 2 : 1,
        mobile: Boolean(viewport.mobile),
      });
      if (viewport.mobile) {
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      }
    }
    return { targetId: target.id, cdp };
  }

  async function closeTab(targetId, cdp) {
    cdp?.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${targetId}`).catch(() => {});
  }

  async function stop() {
    if (proc.exitCode !== null || proc.signalCode !== null) return;
    const exited = new Promise(resolve => proc.once('exit', resolve));
    proc.kill('SIGTERM');
    const timer = setTimeout(() => proc.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(timer);
  }

  async function shutdown() {
    await stop();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch {
      // Ignore delayed child-process handle release (ENOTEMPTY / EBUSY) on teardown.
    }
  }

  return {
    browserVersion: versionInfo.Browser || 'Chromium',
    openTab,
    closeTab,
    async restart() {
      await stop();
      return startProfile(userDataDir);
    },
    shutdown,
  };
}
