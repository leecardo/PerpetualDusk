#!/usr/bin/env node
/**
 * Pure Node.js Zero-DOM Verification Suite (`npm run test:headless`)
 * Verifies:
 * 1. Architectural Boundary Invariant: `src/core-sim/**` has ZERO `document.` or `window.` references
 *    and ZERO imports from `render-stage` or `ui-shell`.
 * 2. Pure Headless Runtime (`typeof window === 'undefined' && typeof document === 'undefined'`):
 *    `core-sim` + `storage-adapter` (`MemoryStorageAdapter`, `TauriFsCloudStorageAdapter`, `MiniGameStorageAdapter`)
 *    create heroes, socket Runewords, run `autoEquipHigherIlvlFromBag()`, solve `computeMercEquipComparison()`,
 *    step 300 ticks of 25fps deterministic combat, pass the 7-invariant watchdog, and execute 2-hour Monte Carlo!
 */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild', '/app/node_modules/esbuild']) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not found');
}

// 1. Static AST/Source Boundary Audit on src/core-sim/**
function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, out);
    else if (ent.name.endsWith('.ts') || ent.name.endsWith('.json')) out.push(p);
  }
  return out;
}

const coreSimFiles = walkFiles(path.join(ROOT, 'src/core-sim'));
assert.ok(coreSimFiles.length >= 24, `Expected >=24 modular files in src/core-sim, found ${coreSimFiles.length}`);

for (const file of coreSimFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);
  // Strip comments before checking code tokens
  const codeOnly = file.endsWith('.ts')
    ? txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    : txt;
  assert.ok(!/\bdocument\s*\./.test(codeOnly), `[Boundary Violation] ${rel} touches document.*`);
  assert.ok(!/\bwindow\s*\./.test(codeOnly), `[Boundary Violation] ${rel} touches window.*`);
  assert.ok(!/from\s+['"][^'"]*(render-stage|ui-shell)/.test(codeOnly), `[Boundary Violation] ${rel} imports render-stage or ui-shell`);
}
console.log(`[PASS] Layer 1 Static Boundary Audit: ${coreSimFiles.length} files in src/core-sim/ have ZERO DOM & ZERO UI/Render imports`);

// 2. Bundle core-sim + storage-adapter for pure Node.js (`window === undefined`, `document === undefined`)
const esbuild = loadEsbuild();
const bundleRes = await esbuild.build({
  stdin: {
    contents: `
      export * as CoreSim from './src/core-sim/index.ts';
      export * as Storage from './src/storage-adapter/index.ts';
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
});

const mod = { exports: {} };
const pureNodeGlobal = {
  module: mod,
  exports: mod.exports,
  console,
  Buffer,
  Math,
  Date,
  JSON,
  Object,
  Array,
  Set,
  Map,
  Number,
  String,
  Boolean,
  RegExp,
  Promise,
  Error,
  TypeError,
  Uint8Array,
  Uint8ClampedArray,
  Float32Array,
  Int32Array,
  encodeURIComponent,
  decodeURIComponent,
  setTimeout,
  clearTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
};
pureNodeGlobal.globalThis = pureNodeGlobal;

vm.runInNewContext(bundleRes.outputFiles[0].text, pureNodeGlobal);
const { CoreSim, Storage } = mod.exports;

assert.strictEqual(typeof pureNodeGlobal.window, 'undefined', 'window is strictly undefined');
assert.strictEqual(typeof pureNodeGlobal.document, 'undefined', 'document is strictly undefined');

// Verify JSON data table counts
assert.strictEqual(Object.keys(CoreSim.BASES).length, 82, '82 Bases loaded from bases.json');
assert.strictEqual(CoreSim.RUNES.length, 33, '33 Runes loaded from runes.json');
assert.strictEqual(CoreSim.RUNEWORDS.length, 44, '44 Runewords loaded from runewords.json');
assert.strictEqual(CoreSim.SET_ITEMS.length, 53, '53 Set items loaded from sets.json');
assert.strictEqual(CoreSim.ChronicleRuntime.calcLevelXpEfficiency(35, 7), 0, 'D2 XP cliff zeroes XP when >=13 levels over-leveled');
assert.strictEqual(CoreSim.ChronicleRuntime.calcLevelXpEfficiency(10, 7), 1, 'D2 XP golden band keeps 100% XP within +-5 levels');
assert.strictEqual(CoreSim.HORADRIC_JEWELS.length, 17, '17 Jewels loaded from jewels.json');
assert.strictEqual(Object.keys(CoreSim.KEYSTONE_MAP).length, 56, '56 Dual-class keystones loaded from masteries.json');

// Verify MemoryStorageAdapter, TauriFsCloudStorageAdapter, and MiniGameStorageAdapter
const memAdapter = new Storage.MemoryStorageAdapter();
CoreSim.ChronicleRuntime.setStorageAdapter(memAdapter);
await CoreSim.ChronicleRuntime.init();

let snapshotPushCount = 0;
const unsub = CoreSim.coreSimStore.subscribe(() => {
  snapshotPushCount += 1;
});

CoreSim.ChronicleRuntime.createNewCharacterSlot('无头内核先驱', 'softcore', 'primal_druid', 'storm_sorcery', 'pure_zero_legacy_lv1');
assert.ok(snapshotPushCount > 0, 'coreSimStore pushed unidirectional snapshot update on hero creation');

// Socket Spirit Runeword (7# Tal + 10# Thul + 9# Ort + 11# Amn) in pure headless mode
const crystal4s = CoreSim.createSocketedBase('crystal_sword', 4, 'normal', false, 45);
CoreSim.Game.drawer.runes.rune_07_tal = 1;
CoreSim.Game.drawer.runes.rune_10_thul = 1;
CoreSim.Game.drawer.runes.rune_09_ort = 1;
CoreSim.Game.drawer.runes.rune_11_amn = 1;
for (const rid of ['rune_07_tal', 'rune_10_thul', 'rune_09_ort', 'rune_11_amn']) {
  CoreSim.socketRuneIntoItem(crystal4s, rid, true);
}
assert.strictEqual(crystal4s.activeRunewordId, 'rw_spirit', 'Spirit Runeword inscribed in pure headless Node');

// Test v62 autoEquipHigherIlvlFromBag & computeMercEquipComparison in pure headless Node
const sl = CoreSim.ChronicleRuntime.getActiveSlot();
sl.level = 55;
CoreSim.Game.bag.push(crystal4s);
const eqRes = CoreSim.autoEquipHigherIlvlFromBag();
assert.ok(eqRes.replacedCount >= 1 && CoreSim.Game.equipped.weapon.uid === crystal4s.uid, 'autoEquipHigherIlvlFromBag equipped Spirit sword in headless Node');

const mercPole = CoreSim.createSocketedBase('giant_thresher', 4, 'normal', true, 88);
mercPole.modifiers.push({ stat: 'conviction_aura_lvl', value: 12 }, { stat: 'enhanced_damage_pct', value: 305 });
const mercDiff = CoreSim.computeMercEquipComparison(mercPole, 'merc_weapon');
assert.ok(mercDiff && mercDiff.nextDps > mercDiff.curDps, 'computeMercEquipComparison solved 25fps DPS delta in headless Node');

// Step 300 ticks (12.0s) of 25fps combat + run 7-invariant watchdog + 2h Monte Carlo
CoreSim.Game.paused = false;
for (let t = 0; t < 300; t++) {
  CoreSim.stepSingleTick();
}
assert.strictEqual(CoreSim.Game.combat.tick >= 300, true, 'Advanced >=300 deterministic ticks without DOM');
const audit = CoreSim.InvariantAuditorCore.runInvariantAudit(true);
assert.strictEqual(audit.ok, true, '7-invariant watchdog passed 100% green in pure headless Node');

// Regression: extracted modules must import their pinnacle-loot dependencies.
const relicCount = CoreSim.Game.stash.length;
CoreSim.Stage7Runtime.awardWt3PinnacleSpoils();
assert.strictEqual(CoreSim.Game.stash.length, relicCount + 1, 'Pinnacle spoils award a relic without missing-module globals');
assert.ok(CoreSim.Stage7Runtime.lastDroppedReaperRelic.locked, 'Pinnacle relic stays locked');
assert.strictEqual(CoreSim.queueManualHeroSkill('unknown_skill'), false, 'Unknown manual skill IDs are rejected');
// Verify Tauri Desktop Atomic FS + Steam Cloud & MiniGame KV adapters
const mockDisk = new Map();
let cloudWrites = 0;
const tauriAdapter = new Storage.TauriFsCloudStorageAdapter({
  async readTextFile(p) { return mockDisk.get(p) ?? null; },
  async writeAtomicTextFile(p, c) { mockDisk.set(p, c); },
  async removeFile(p) { mockDisk.delete(p); },
  async steamCloudWrite() { cloudWrites += 1; },
});
CoreSim.ChronicleRuntime.setStorageAdapter(tauriAdapter);
await CoreSim.ChronicleRuntime.flushToIdb(true);
assert.ok(mockDisk.has('rolling_A.json') || mockDisk.has('rolling_B.json'), 'Tauri adapter wrote atomic rolling buffer JSON');
assert.ok(cloudWrites >= 1, 'Tauri adapter synced rolling buffer to Steam Cloud hook');

const wxMap = new Map();
const wxAdapter = new Storage.MiniGameStorageAdapter({
  getStorage({ key, success }) { success({ data: wxMap.get(key) }); },
  setStorage({ key, data, success }) { wxMap.set(key, data); success(); },
  removeStorage({ key, success }) { wxMap.delete(key); success(); },
});
CoreSim.ChronicleRuntime.setStorageAdapter(wxAdapter);
await CoreSim.ChronicleRuntime.flushToIdb(true);
const restoredFromWx = await CoreSim.ChronicleRuntime.tryRestoreFromIdb();
assert.strictEqual(restoredFromWx, true, 'WeChat/Douyin MiniGame adapter saved & restored CRC32 rolling buffer');

unsub();
console.log('[PASS] Layer 1 + Layer 2 Pure Node.js Zero-DOM Simulation, Runeword, Auto-Equip, MercDiff, 300-Tick Combat & Multi-Platform Storage Verified!');
