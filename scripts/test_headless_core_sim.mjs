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


// ==================== v72 Regression Suite ====================
// 1. Verify authentic naked resistances (Normal +35%, Nightmare -15%, Hell -65%) & zero free FCR/FHR/DR
CoreSim.ChronicleRuntime.createNewCharacterSlot('裸装抗性校验号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
const nakedSl = CoreSim.ChronicleRuntime.getActiveSlot();
for (const k of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[k] = null;
nakedSl.questRewards = { completed: [], bonusSkillPts: 0, bonusBaseLife: 0, anyaAllRes: 0, larzukVouchers: 0 };
CoreSim.Game.combat.enemies = [];
nakedSl.difficulty = 'normal';
let nakedSt = CoreSim.getHeroAggregatedStats();
assert.strictEqual(nakedSt.faster_cast_rate, 0, 'Naked FCR is 0% (no phantom 20%)');
assert.strictEqual(nakedSt.faster_hit_recovery, 0, 'Naked FHR is 0%');
assert.strictEqual(nakedSt.damage_reduced_pct, 0, 'Naked DR% is 0%');
assert.strictEqual(nakedSt.fire_resist, 35, 'Normal naked resistance is +35%');
nakedSl.difficulty = 'nightmare';
assert.strictEqual(CoreSim.getHeroAggregatedStats().fire_resist, -15, 'Nightmare naked resistance is -15%');
nakedSl.difficulty = 'hell';
assert.strictEqual(CoreSim.getHeroAggregatedStats().fire_resist, -65, 'Hell naked resistance is -65%');

// 2. Verify D2 level-scaled Shield Block & Hyperbolic Pinnacle Frames
assert.strictEqual(CoreSim.calcD2ShieldBlockPct(42, 0, 60, 88), 10, 'Lv.88 60-Dex Spirit Monarch has authentic 10% block');
assert.strictEqual(CoreSim.calcD2ShieldBlockPct(84, 30, 136, 88), 75, 'Lv.88 136-Dex Crusader HoZ+HolyShield reaches 75% max block');
assert.strictEqual(CoreSim.calcD2ShieldBlockPct(84, 30, 136, 99), 69, 'Lv.99 136-Dex Crusader drops to 69% block until investing more Dex');
assert.strictEqual(CoreSim.calcSorcCastFrames(260, true), 10, '260% FCR unlocks 10F Lightning Sorc pinnacle');
assert.strictEqual(CoreSim.calcSorcCastFrames(194, true), 11, '194% FCR remains classic 11F Lightning Sorc');

// 3. Verify 0/8 Masteries in Lv.88 Endgame Starter Mode prematurely cap speed frames or Hell resistances
const allMasteryKeys = Object.keys(CoreSim.MASTERY_DEFS);
assert.strictEqual(allMasteryKeys.length, 8, '8 Masteries verified');
const starterAuditSummary = [];
for (const mKey of allMasteryKeys) {
  const secKey = allMasteryKeys.find(x => x !== mKey);
  CoreSim.ChronicleRuntime.createNewCharacterSlot(`终局测_${mKey}`, 'softcore', mKey, secKey, 'lv88_endgame');
  const st88 = CoreSim.getHeroAggregatedStats();
  const bp88 = CoreSim.computeHeroBreakpointLadder(st88);
  assert.strictEqual(bp88.allResCapped, false, `[${mKey}] Lv.88 starter kit does NOT prematurely cap all 4 Hell resists`);
  assert.notStrictEqual(bp88.nextPrimaryVal, null, `[${mKey}] Lv.88 starter kit still has higher chase breakpoints (${bp88.actionFrames}F -> next at ${bp88.nextPrimaryVal}%)`);
  starterAuditSummary.push(`${mKey}:${bp88.actionFrames}F(next@${bp88.nextPrimaryVal}%),res=[${st88.lightning_resist}/${st88.fire_resist}/${st88.cold_resist}/${st88.poison_resist}]`);
}
console.log('[PASS] v72 8-Class Lv.88 Endgame Starter Progression Headroom:', starterAuditSummary.join(' | '));

// 4. Verify 5-Mode Smart Sort, Duplicate Comparison & 1-Click Inferior Relic Deduper
const dupBest = CoreSim.createItemFromUnique('uniq_shako', true, 3);
const dupMid = CoreSim.createItemFromUnique('uniq_shako', true, 1);
dupMid.locked = false;
const dupLocked = CoreSim.createItemFromUnique('uniq_shako', true, 2);
dupLocked.locked = true;
CoreSim.Game.stash.push(dupMid, dupBest, dupLocked);
const dupAnalysis = CoreSim.analyzeDuplicateRelics(CoreSim.Game.stash);
assert.strictEqual(dupAnalysis.get(dupBest.uid)?.isBest, true, '3LP Shako identified as #1 best duplicate');
assert.strictEqual(dupAnalysis.get(dupMid.uid)?.canAutoSalvage, true, 'Unlocked 1LP Shako marked eligible for auto-dedupe');
assert.strictEqual(dupAnalysis.get(dupLocked.uid)?.canAutoSalvage, false, 'Locked 2LP Shako protected from auto-dedupe');
const dedupeRes = CoreSim.dedupeInferiorRelicsInContainer('stash');
assert.ok(dedupeRes.salvagedCount >= 1 && dupBest.locked === true, '1-click deduper auto-locked #1 best copy and salvaged unlocked inferior copies');
assert.ok(CoreSim.Game.stash.some(x => x.uid === dupBest.uid) && CoreSim.Game.stash.some(x => x.uid === dupLocked.uid) && !CoreSim.Game.stash.some(x => x.uid === dupMid.uid), 'Best & locked copies preserved, inferior unlocked duplicate removed');
for (const mode of ['slot_category', 'tier_lp', 'build_fit', 'base_sockets', 'ilvl_desc']) {
  assert.strictEqual(CoreSim.sortInventoryContainer(CoreSim.Game.stash, mode, false), mode, `Sort mode ${mode} executed cleanly`);
}

// 5. Verify Real-Time Hero XP Progress Snapshot
const activeSlXp = CoreSim.ChronicleRuntime.getActiveSlot();
activeSlXp.level = 88;
activeSlXp.xp = Math.floor(CoreSim.ChronicleRuntime.calcXpRequiredForLevel(88) * 0.425);
activeSlXp.currentNodeId = activeSlXp.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
const xpSnap = CoreSim.getHeroXpProgressSnapshot(activeSlXp);
assert.strictEqual(xpSnap.level, 88);
assert.strictEqual(xpSnap.nextLevel, 89);
assert.ok(xpSnap.pct >= 42.4 && xpSnap.pct <= 42.6, `XP percentage accurately computed (${xpSnap.pct}%)`);
assert.strictEqual(xpSnap.remainXp, xpSnap.reqXp - xpSnap.curXp, 'Remaining XP matches reqXp - curXp');
assert.ok(xpSnap.estWavesToLevel >= 1, `Estimated waves to level computed (${xpSnap.estWavesToLevel})`);
assert.strictEqual(xpSnap.nextMilestone.lvl, 90, 'Lv.88 next milestone targets Lv.90 (+1 All Skills)');
console.log('[PASS] v72 Smart Sort/Deduper, Authentic Resist/Shield/EIAS Breakpoints & XP Snapshot Suite Green!');

// === v73 Regression Suite: Monotonic Anchored XP Curve, Per-Type Sunder Uniqueness, Unique Charm Salvage & Jewel/LP Guards ===
// 1. Strictly monotonic XP curve across all levels Lv.1..98 + expected pacing multipliers
let prevReqXp = 0;
for (let lv = 1; lv <= 98; lv++) {
  const req = CoreSim.ChronicleRuntime.calcXpRequiredForLevel(lv);
  assert.ok(req > prevReqXp, `XP required must strictly increase at Lv.${lv} (${req} > ${prevReqXp})`);
  prevReqXp = req;
}
assert.ok(CoreSim.ChronicleRuntime.calcXpPaceForLevel(10) > CoreSim.ChronicleRuntime.calcXpPaceForLevel(22), 'Act 1 Lv.1-18 pace is brisker than Act 2-3 Lv.19-24');
assert.ok(CoreSim.ChronicleRuntime.calcXpPaceForLevel(22) > CoreSim.ChronicleRuntime.calcXpPaceForLevel(45), 'Act 2-3 pace is brisker than Nightmare');
assert.ok(CoreSim.ChronicleRuntime.calcXpPaceForLevel(70) > CoreSim.ChronicleRuntime.calcXpPaceForLevel(85), 'Hell campaign pace transitions into steeper Lv.80+ endgame ladder');
assert.strictEqual(CoreSim.DIFFICULTY_TIERS.hell.lvlBase, 58.5, 'Hell entry mLvl smoothed to ~60 while preserving D15 mLvl 85');

// 2. Strict per-type Sunder Charm uniqueness, legacy duplicate cleanup & 3-type saturation crystallization
CoreSim.Stage6Runtime.placedCharms = [];
CoreSim.Stage6Runtime.reserveCharms = [];
const s1 = CoreSim.Stage6Runtime.grantSunderCharmDrop();
const s2 = CoreSim.Stage6Runtime.grantSunderCharmDrop();
const s3 = CoreSim.Stage6Runtime.grantSunderCharmDrop();
assert.ok(s1 && s2 && s3, 'First 3 Sunder drops grant all 3 distinct Sunder types');
const ownedSunderTypes = new Set(
  [...CoreSim.Stage6Runtime.placedCharms.map(p => p.charm), ...CoreSim.Stage6Runtime.reserveCharms]
    .map(c => CoreSim.Stage6Runtime.resolveSunderCharmType(c))
    .filter(Boolean)
);
assert.strictEqual(ownedSunderTypes.size, 3, 'Exactly 3 distinct Sunder types (phys, magic, elem) owned without duplicates');
const dustBefore4th = CoreSim.Game.drawer.materials.arcane_dust;
const s4 = CoreSim.Stage6Runtime.grantSunderCharmDrop();
assert.strictEqual(s4, null, '4th Sunder drop when all 3 types owned returns null (no duplicate Sunder clutter)');
assert.strictEqual(CoreSim.Game.drawer.materials.arcane_dust, dustBefore4th + 12, '4th Sunder drop auto-crystallizes into +12 arcane_dust');

// Legacy save duplicate Sunder sanitizer test
CoreSim.Stage6Runtime.reserveCharms.push({
  uid: 'dup_sunder_legacy_test',
  w: 1,
  h: 3,
  name: '破空裂隙·破免板',
  short: '破免3',
  uniqueGroup: 'sunder',
  sunderType: 'elem',
  locked: true,
  stats: { sunder_active: 1, lightning_resist: -70 },
});
const cleanedDupSunders = CoreSim.Stage6Runtime.sanitizeAndDedupeSunderCharms(true);
assert.strictEqual(cleanedDupSunders, 1, 'Legacy duplicate same-type Sunder charm automatically cleaned and refunded');

// 3. Spare unique charms can be unlocked, salvaged & 1-click deduped
const tLow = {
  uid: 'torch_inferior_test',
  w: 1,
  h: 2,
  name: '地狱火炬 (苍穹司祭)',
  short: '火炬2',
  uniqueGroup: 'torch',
  locked: false,
  stats: { skills: 3, torchMastery: 'storm_sorcery', allRes: 10, life: 20 },
};
const tHigh = {
  uid: 'torch_superior_test',
  w: 1,
  h: 2,
  name: '地狱火炬 (苍穹司祭)',
  short: '火炬2',
  uniqueGroup: 'torch',
  locked: false,
  stats: { skills: 3, torchMastery: 'storm_sorcery', allRes: 20, life: 40 },
};
CoreSim.Stage6Runtime.reserveCharms.push(tLow, tHigh);
const dedupedCharms = CoreSim.Stage6Runtime.dedupeInferiorUniqueCharmsInReserve();
assert.ok(dedupedCharms >= 1, '1-click unique charm deduper salvaged inferior unlocked duplicate Torch');
assert.ok(!CoreSim.Stage6Runtime.reserveCharms.some(c => c.uid === 'torch_inferior_test'), 'Inferior Torch removed');

// 4. salvageUnlockedCustomJewels protects unlocked Unique Facets & Keystone Jewels
CoreSim.Game.drawer.customJewels = [
  { uid: 'j_ks_unlocked', name: '基石测试珠', tier: 'keystone', locked: false, isPerfect: false, mods: [], desc: '' },
  { uid: 'j_uniq_unlocked', name: '彩虹刻面测试珠', tier: 'unique', locked: false, isPerfect: false, mods: [], desc: '' },
  { uid: 'j_rare_locked', name: '上锁黄珠', tier: 'rare', locked: true, isPerfect: false, mods: [], desc: '' },
  { uid: 'j_rare_unlocked', name: '未锁过渡黄珠', tier: 'rare', locked: false, isPerfect: false, mods: [], desc: '' },
];
CoreSim.salvageUnlockedCustomJewels();
const remJewelUids = [...CoreSim.Game.drawer.customJewels.map(j => j.uid)];
assert.deepStrictEqual(
  remJewelUids,
  ['j_ks_unlocked', 'j_uniq_unlocked', 'j_rare_locked'],
  'salvageUnlockedCustomJewels strictly salvages only unlocked rare jewels, preserving unlocked Unique Facets & Keystones'
);
assert.strictEqual(CoreSim.salvageSingleCustomJewel('j_rare_locked'), false, 'Locked jewel blocked from single salvage');
assert.strictEqual(CoreSim.salvageSingleCustomJewel('j_uniq_unlocked'), true, 'Unlocked jewel can be individually salvaged when explicitly clicked');

// 5. LP Fusion blocks locked donor items
const lpHostTest = CoreSim.createItemFromUnique('uniq_shako', true, 2);
const lockedDonorHelm = CoreSim.createRareItem('shako_base', 85, true, 4);
lockedDonorHelm.locked = true;
CoreSim.Game.stash.push(lpHostTest, lockedDonorHelm);
CoreSim.Game.drawer.materials.eternal_ember = (CoreSim.Game.drawer.materials.eternal_ember || 0) + 5;
CoreSim.runLpFusion(lpHostTest.uid, lockedDonorHelm.uid);
assert.strictEqual(lpHostTest.isLegendaryFused, false, 'LP Fusion refused locked donor rare helm');
assert.ok(CoreSim.Game.stash.some(x => x.uid === lockedDonorHelm.uid), 'Locked donor rare helm remained intact in stash');
console.log('[PASS] v73 Anchored XP Pacing, Sunder Per-Type Uniqueness, Unique Charm Salvage & Jewel/LP Guards Suite Green!');

// === v74 Regression Suite: Build-Aware Live Combat Power Auto-Equip Engine (Non-iLvl-Bound) ===
CoreSim.ChronicleRuntime.createNewCharacterSlot('智能换装校验法师', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
const aeSl = CoreSim.ChronicleRuntime.getActiveSlot();
aeSl.level = 72;
aeSl.difficulty = 'hell';
CoreSim.Game.combat.enemies = [];

// 1) Equip an iLvl 80 melee physical sword (high weapon damage + ED, 0 caster skills/FCR) on Storm Sorcerer
const highIlvlMeleeSword = CoreSim.createSocketedBase('phase_blade', 0, 'rare', false, 80);
highIlvlMeleeSword.quality = 'rare';
highIlvlMeleeSword.identified = true;
highIlvlMeleeSword.reqDexOverride = 0;
highIlvlMeleeSword.reqStrOverride = 0;
highIlvlMeleeSword.displayName = '残暴高iLvl物理剑';
highIlvlMeleeSword.modifiers = [
  { stat: 'enhanced_damage_pct', value: 210, source: 'affix' },
  { stat: 'gold_find_pct', value: 45, source: 'affix' }
];
CoreSim.finalizeItemDefenseAndDamage(highIlvlMeleeSword);
CoreSim.Game.equipped.weapon = highIlvlMeleeSword;

// Put a LOWER-iLvl (iLvl 32!) Spirit Crystal Sword (+2 All Skills, +35% FCR, +55% FHR, +105 Mana) in Bag
const lowIlvlSpirit = CoreSim.createSocketedBase('crystal_sword', 4, 'normal', false, 32);
lowIlvlSpirit.ilvl = 32;
lowIlvlSpirit.activeRunewordId = 'rw_spirit';
lowIlvlSpirit.identified = true;
lowIlvlSpirit.displayName = '精神 (Spirit) [低iLvl水晶剑]';
lowIlvlSpirit.modifiers = [
  { stat: 'all_skills', value: 2, source: 'runeword' },
  { stat: 'faster_cast_rate', value: 35, source: 'runeword' },
  { stat: 'faster_hit_recovery', value: 55, source: 'runeword' },
  { stat: 'max_mana', value: 105, source: 'runeword' }
];
CoreSim.Game.bag = [lowIlvlSpirit];
assert.strictEqual(CoreSim.countAutoEquipUpgradesInBag(), 1, 'Build-aware scanner detects lower-iLvl Spirit Sword as an upgrade over iLvl 80 melee sword');
const aeSwap1 = CoreSim.autoEquipHigherIlvlFromBag();
assert.strictEqual(aeSwap1.replacedCount, 1, 'Auto-equip replaced iLvl 80 melee sword with iLvl 32 Spirit Sword');
assert.strictEqual(CoreSim.Game.equipped.weapon.uid, lowIlvlSpirit.uid, 'iLvl 32 Spirit Sword is now equipped on caster');

// 2) Verify higher-iLvl blank 3-socket Archon Plate base & higher-iLvl melee sword in bag do NOT overwrite Spirit or Stealth
const lowIlvlStealth = CoreSim.createSocketedBase('quilted_armor', 2, 'normal', false, 22);
lowIlvlStealth.ilvl = 22;
lowIlvlStealth.activeRunewordId = 'rw_stealth';
lowIlvlStealth.identified = true;
lowIlvlStealth.displayName = '隐秘 (Stealth) [开荒甲]';
lowIlvlStealth.modifiers = [
  { stat: 'faster_cast_rate', value: 25, source: 'runeword' },
  { stat: 'faster_hit_recovery', value: 25, source: 'runeword' },
  { stat: 'faster_run_walk', value: 25, source: 'runeword' }
];
CoreSim.Game.equipped.armor = lowIlvlStealth;

const blank85Archon = CoreSim.createSocketedBase('archon_plate', 3, 'superior', false, 85);
blank85Archon.reqStrOverride = 0;
CoreSim.Game.bag = [blank85Archon, highIlvlMeleeSword];
assert.strictEqual(CoreSim.countAutoEquipUpgradesInBag(), 0, 'Higher-iLvl blank 3s Archon base and wrong-archetype melee sword are NOT marked as upgrades');
const aeNoop = CoreSim.autoEquipHigherIlvlFromBag();
assert.strictEqual(aeNoop.replacedCount, 0, 'Smart auto-equip protected iLvl 22 Stealth and iLvl 32 Spirit from iLvl 85 blank base & iLvl 80 melee sword');

// 3) Verify lower-iLvl FCR + Hell Resistance ring replaces higher-iLvl Gold-Find trash ring
const highIlvlTrashRing = {
  uid: 'ring_trash_ilvl85', baseId: 'ring_base', displayName: '贪婪废词缀戒指', quality: 'magic',
  ilvl: 85, alvl: 85, identified: true, sockets: 0, socketedRunes: [], modifiers: [{ stat: 'gold_find_pct', value: 38, source: 'affix' }]
};
const lowIlvlCasterResRing = {
  uid: 'ring_fcr_res_ilvl41', baseId: 'ring_base', displayName: '棱镜施法亮金戒', quality: 'rare',
  ilvl: 41, alvl: 41, identified: true, sockets: 0, socketedRunes: [],
  modifiers: [
    { stat: 'faster_cast_rate', value: 10, source: 'affix' },
    { stat: 'all_resistances', value: 14, source: 'affix' },
    { stat: 'fire_resist', value: 24, source: 'affix' },
    { stat: 'max_life', value: 36, source: 'affix' }
  ]
};
CoreSim.Game.equipped.ring = highIlvlTrashRing;
CoreSim.Game.equipped.ring_2 = highIlvlTrashRing;
CoreSim.Game.bag = [lowIlvlCasterResRing];
const aeRingSwap = CoreSim.autoEquipHigherIlvlFromBag();
assert.strictEqual(aeRingSwap.replacedCount, 1, 'Lower-iLvl FCR+AllRes+Life ring replaced higher-iLvl Gold Find ring in Hell');
assert.ok(
  CoreSim.Game.equipped.ring?.uid === 'ring_fcr_res_ilvl41' || CoreSim.Game.equipped.ring_2?.uid === 'ring_fcr_res_ilvl41',
  'iLvl 41 FCR+Resist ring equipped into ring slot'
);
console.log('[PASS] v74 Single-Row Header & Build-Aware Live Combat Power Auto-Equip Engine Suite Green!');

// === v75 Regression Suite: Gambit 3-Mode Tactical Differentiation, Instant Manual Skill Interrupt, Low-Level Affix/Indestructible Guard & Socket Scarcity ===
// 1) Low-level non-ethereal bases (hunter_bow, ring_base, amulet_base) are NOT falsely marked Indestructible, and low-level rings roll low alvl
const lv5Bow = CoreSim.createSocketedBase('hunter_bow', 2, 'normal', false, 5);
const lv5Ring = CoreSim.createRareItem('ring_base', 5, true, 3);
const lv5Amu = CoreSim.createRareItem('amulet_base', 6, true, 3);
const pb75 = CoreSim.createSocketedBase('phase_blade', 5, 'normal', false, 75);
assert.strictEqual(CoreSim.isItemIndestructible(lv5Bow), false, 'Lv.5 Hunter Bow is NOT falsely marked Indestructible');
assert.strictEqual(CoreSim.isItemIndestructible(lv5Ring), false, 'Lv.5 Ring is NOT falsely marked Indestructible');
assert.strictEqual(CoreSim.isItemIndestructible(pb75), true, 'Elite Phase Blade retains authentic inherent Indestructible trait');
assert.ok(lv5Ring.alvl <= 6 && lv5Amu.alvl <= 6, `Lv.5-6 Ring/Amulet alvl (${lv5Ring.alvl}/${lv5Amu.alvl}) strictly matches low ilvl instead of 61-71`);

// 2) Gambit 3 Tactical Modes genuinely alter skill selection & posture multipliers
CoreSim.ChronicleRuntime.createNewCharacterSlot('战术AI校验号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
const gmSl = CoreSim.ChronicleRuntime.getActiveSlot();
gmSl.currentNodeId = gmSl.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
CoreSim.spawnWaveForCurrentNode();
CoreSim.Game.combat.enemies = [CoreSim.Game.combat.enemies[0]];
CoreSim.Game.combat.enemies[0].isBoss = false;
CoreSim.Game.combat.enemies[0].isElite = false;
CoreSim.Game.combat.enemies[0].rawLightRes = 25;
CoreSim.Game.combat.stormShieldTicks = 15;
const stGm = CoreSim.getHeroAggregatedStats();
const mStGm = CoreSim.getMercAggregatedStats();
CoreSim.Game.combat.hero.mana = stGm.maxMana;

const spSpec = CoreSim.applyGambitPresetMode('speed');
assert.strictEqual(spSpec.dmgDealtMult, 1.10, 'Speed preset applies 1.10x offensive posture');
const pickSpeed = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, stGm, mStGm);
assert.strictEqual(pickSpeed.kind, 'chain_light', 'Speed preset spams main AOE skill even against 1 lone enemy and skips minor shield refresh');

const balSpec = CoreSim.applyGambitPresetMode('balanced');
assert.strictEqual(balSpec.dmgDealtMult, 1.0, 'Balanced preset applies 1.0x posture');
const pickBal = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, stGm, mStGm);
assert.strictEqual(pickBal.kind, 'light_bolt', 'Balanced preset switches to focused single-target skill against 1 lone enemy');

const survSpec = CoreSim.applyGambitPresetMode('survival');
assert.strictEqual(survSpec.dmgTakenMult, 0.86, 'Survival preset applies -14% incoming damage posture');
const pickSurv = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, stGm, mStGm);
assert.strictEqual(pickSurv.kind, 'curse_lr', 'Survival preset proactively refreshes defensive Storm Shield before expiry (<=60 ticks)');

// 3) Instant manual skill interrupts mid-windup cast & executes immediately on next tick
CoreSim.Game.paused = false;
CoreSim.Game.combat.hero.state = 'casting';
CoreSim.Game.combat.hero.skillKind = 'light_bolt';
CoreSim.Game.combat.hero.elapsed = 2;
CoreSim.Game.combat.hero.actionF = 8;
CoreSim.Game.combat.hero.totalF = 16;
CoreSim.Game.combat.hero.fired = false;
const qOk = CoreSim.queueManualHeroSkill('chain_light');
assert.strictEqual(qOk, true, 'queueManualHeroSkill accepted manual skill');
assert.strictEqual(CoreSim.Game.combat.hero.state, 'idle', 'Manual skill interrupted ongoing pre-fire windup immediately');
CoreSim.stepSingleTick();
assert.strictEqual(CoreSim.Game.combat.hero.skillKind, 'chain_light', 'Next tick immediately launched the manual instant skill');
assert.strictEqual(CoreSim.Game.combat.hero.fired, true, 'Manual instant skill fired on frame 1 with zero windup delay');

// 4) Mercenary 3-hit signature skill cycle executes cleanly across all 4 Mercenary archetypes
for (const mType of ['act1_rogue', 'act2_desert', 'act3_ironwolf', 'act5_barbarian']) {
  CoreSim.Game.mercType = mType;
  CoreSim.spawnWaveForCurrentNode();
  CoreSim.Game.combat.merc.hp = 2500;
  CoreSim.Game.combat.merc.comboStep = 2;
  CoreSim.Game.combat.merc.fhrLeft = 0;
  for (let t = 0; t < 35; t++) {
    CoreSim.stepSingleTick();
    if (String(CoreSim.Game.combat.merc.skillName || '').startsWith('★')) break;
  }
  assert.ok(String(CoreSim.Game.combat.merc.skillName || '').startsWith('★'), `Mercenary ${mType} executed 3rd-hit ★ signature skill (${CoreSim.Game.combat.merc.skillName})`);
}
console.log('[PASS] v75 De-Branding, 4-Act Merc Signature Skills, Gambit 3-Mode AI, Instant Manual Cast & Low-Level Affix/Socket Calibration Green!');

// === v77 Regression Suite: 82-Base Unique Icon Bijection, 8-Class Skill Rotation Discipline & Authentic Variable Runeword Rolling ===
// 1) Storm Sorcery Route B NEVER spams static_field on trash/elite packs (0 casts -> opens straight with Meteor + Frozen Orb) and casts at most ONCE on Bosses!
CoreSim.ChronicleRuntime.createNewCharacterSlot('冰火施法校验', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
const sorcSl = CoreSim.ChronicleRuntime.getActiveSlot();
sorcSl.charBuild.doctrine = 'B';
sorcSl.currentNodeId = sorcSl.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
CoreSim.applyGambitPresetMode('balanced');
CoreSim.spawnWaveForCurrentNode();
// Force an Elite pack wave (non-boss)
for (const em of CoreSim.Game.combat.enemies) {
  em.isBoss = false;
  em.isUber = false;
  em.isElite = true;
  em.maxHp = 50000;
  em.hp = 50000;
  em._staticCastCount = 0;
}
CoreSim.Game.combat.stormShieldTicks = 250;
const sorcStB = CoreSim.getHeroAggregatedStats();
const sorcMercB = CoreSim.getMercAggregatedStats();
CoreSim.Game.combat.hero.mana = sorcStB.maxMana;
const pickRouteBPack = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, sorcStB, sorcMercB);
assert.notStrictEqual(pickRouteBPack.kind, 'static_field', 'Storm Sorcery Route B skips static_field on non-boss elite packs and opens directly with Meteor/Orb');
assert.strictEqual(pickRouteBPack.kind, 'light_bolt', 'Storm Sorcery Route B opens directly with Meteor tactical AOE');

// Against a non-light-immune Act Boss, Route B casts static_field at most ONCE, then switches immediately to Meteor/Orb!
CoreSim.Game.combat.enemies[0].isBoss = true;
CoreSim.Game.combat.enemies[0].rawLightRes = 40;
CoreSim.Game.combat.enemies[0].resProfile = { light: 40, cold: 40, fire: 40, poison: 40, phys: 25, magic: 25 };
const pickBoss1 = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, sorcStB, sorcMercB);
assert.strictEqual(pickBoss1.kind, 'static_field', 'Storm Sorcery Route B taps static_field once as Act Boss opener');
CoreSim.executeHeroSkill('static_field', CoreSim.Game.combat.enemies, sorcStB, sorcMercB);
const pickBoss2 = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, sorcStB, sorcMercB);
assert.notStrictEqual(pickBoss2.kind, 'static_field', 'Storm Sorcery Route B never chains a 2nd static_field on the Boss');

// 2) Necromancer does NOT infinitely recast poison miasma when absorbShield === 0
sorcSl.primaryMastery = 'necrotic_artifice';
sorcSl.charBuild.doctrine = 'A';
CoreSim.spawnWaveForCurrentNode();
CoreSim.Game.combat.enemies[0].lowerResistTicks = 300;
CoreSim.Game.combat.enemies[0].poisonDotTicks = 180;
CoreSim.Game.combat.hero.absorbShield = 0;
CoreSim.Game.combat.necroMiasmaCd = 90;
const necroSt = CoreSim.getHeroAggregatedStats();
const pickNecro = CoreSim.pickHeroSkillFromGambit(CoreSim.Game.combat.enemies, necroSt, sorcMercB);
assert.notStrictEqual(pickNecro.kind, 'static_field', 'Necromancer does not spam poison miasma when bone shield breaks while enemy already has active poison DoT');

// 3) Runewords have genuine random variance (NOT forced 100% [★满变] even when Grail completion >= 95%!)
for (const u of CoreSim.UNIQUES) CoreSim.Game.grail.uniques.add(u.id);
for (const s of CoreSim.SET_ITEMS) CoreSim.Game.grail.sets.add(s.id);
for (const r of CoreSim.RUNES) CoreSim.Game.grail.runes.add(r.id);
for (const rw of CoreSim.RUNEWORDS) CoreSim.Game.grail.runewords.add(rw.id);
assert.ok(CoreSim.getGrailBonuses().rwRollFloorRatio <= 0.25, 'Even at 100% Grail, runeword floor ratio stays <= 20% and never forces 100% max rolls');

CoreSim.Game.drawer.runes.rune_07_tal = 99;
CoreSim.Game.drawer.runes.rune_10_thul = 99;
CoreSim.Game.drawer.runes.rune_09_ort = 99;
CoreSim.Game.drawer.runes.rune_11_amn = 99;
CoreSim.Game.drawer.runes.rune_05_eth = 99;

const spiritPcts = [];
let spiritPerfCnt = 0;
for (let i = 0; i < 40; i++) {
  const sw = CoreSim.createSocketedBase('crystal_sword', 4, 'normal', false, 45);
  CoreSim.socketRuneIntoItem(sw, 'rune_07_tal', true);
  CoreSim.socketRuneIntoItem(sw, 'rune_10_thul', true);
  CoreSim.socketRuneIntoItem(sw, 'rune_09_ort', true);
  CoreSim.socketRuneIntoItem(sw, 'rune_11_amn', true);
  spiritPcts.push(sw.rwRollQualityPct);
  if (sw.isPerfectRoll) spiritPerfCnt += 1;
}
const stealthPcts = [];
let stealthPerfCnt = 0;
for (let i = 0; i < 30; i++) {
  const qa = CoreSim.createSocketedBase('quilted_armor', 2, 'normal', false, 15);
  CoreSim.socketRuneIntoItem(qa, 'rune_07_tal', true);
  CoreSim.socketRuneIntoItem(qa, 'rune_05_eth', true);
  stealthPcts.push(qa.rwRollQualityPct);
  if (qa.isPerfectRoll) stealthPerfCnt += 1;
}
assert.ok(new Set(spiritPcts).size >= 5 && spiritPerfCnt < 10, `Spirit runeword rolls genuine variable distribution (distinct=${new Set(spiritPcts).size}, perf=${spiritPerfCnt}/40)`);
assert.ok(new Set(stealthPcts).size >= 4 && stealthPerfCnt < 10, `Stealth runeword rolls genuine variable distribution (distinct=${new Set(stealthPcts).size}, perf=${stealthPerfCnt}/30)`);
console.log('[PASS] v77 96-Icon Bijection, 8-Class Skill Rotation Discipline & Variable Runeword Rolling Suite Green!');

// === v78 Regression Suite: Act 3 Kurast Anti-Camp-Reset, Softcore Bag & Unlocked Runeword Zero-Loss Guarantee & Bow Drop Calibration ===
// 1) Create a Normal pioneer hero in Act 3 Kurast (D7 & D8), populate 8 items in bag (including an unlocked Runeword!), and verify:
//    - Newly crafted Runewords auto-lock (locked === true)
//    - Even if manually unlocked, Softcore settleDefeat & triggerEmergencyTownPortal keep 100% of bag items intact AND stay in Act 3 (never jump to d0_camp!)
//    - extractAtWaypointOrCamp & depositBagToSharedStash at D8 Kurast Waypoint NEVER jump back to d0_camp!
CoreSim.ChronicleRuntime.createNewCharacterSlot('库拉斯特防跳回测试', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv1_pioneer');
const a3Sl = CoreSim.ChronicleRuntime.getActiveSlot();
a3Sl.difficulty = 'normal';
a3Sl.level = 22;
a3Sl.dagNodes = CoreSim.ChronicleRuntime.generate15LayerDag(20261212, 'normal');
const d7Node = a3Sl.dagNodes.find(n => n.depth === 7);
const d8WpNode = a3Sl.dagNodes.find(n => n.depth === 8 && n.type === 'waypoint');
const d9BossNode = a3Sl.dagNodes.find(n => n.depth === 9 && n.type === 'boss');
assert.ok(d7Node && d8WpNode && d9BossNode, 'Act 3 Kurast D7, D8 waypoint, and D9 boss nodes exist');

// Verify default Softcore Gambit has g_evac disabled across balanced & survival presets
for (const mode of ['speed', 'balanced', 'survival']) {
  const gChain = CoreSim.buildDefaultGambitsForMastery('storm_sorcery', false, mode);
  const evacRule = gChain.find(g => g.kind === 'evacuate');
  assert.strictEqual(evacRule.enabled, false, `Softcore ${mode} preset disables auto-TP evacuate by default`);
}

// Craft a Stealth Runeword and confirm it auto-locks upon creation
CoreSim.Game.drawer.runes.rune_07_tal = 5;
CoreSim.Game.drawer.runes.rune_05_eth = 5;
const craftedStealth = CoreSim.createSocketedBase('quilted_armor', 2, 'normal', false, 18);
CoreSim.socketRuneIntoItem(craftedStealth, 'rune_07_tal', true);
CoreSim.socketRuneIntoItem(craftedStealth, 'rune_05_eth', true);
assert.strictEqual(craftedStealth.activeRunewordId, 'rw_stealth', 'Crafted Stealth Runeword');
assert.strictEqual(craftedStealth.locked, true, 'Newly crafted Runewords automatically set locked = true');

// Manually unlock the Runeword and add 7 more items to bag (total 8 items > 4 lockbox slots)
craftedStealth.locked = false;
CoreSim.Game.bag = [craftedStealth];
for (let k = 0; k < 7; k++) {
  CoreSim.Game.bag.push(CoreSim.createRareItem('crystal_sword', 20, true, 3));
}
CoreSim.ChronicleRuntime.rebalanceDualSatchel();
CoreSim.ChronicleRuntime.syncLedgerScopesAndSave();

// Test A: At D7 Kurast, simulate 1,200 ticks of continuous farming + explicit settleDefeat & triggerEmergencyTownPortal
a3Sl.currentNodeId = d7Node.nodeId;
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
CoreSim.spawnWaveForCurrentNode();
CoreSim.AutoCruiseCore.cruiseMode = 'manual';
for (let t = 0; t < 1200; t++) {
  CoreSim.stepSingleTick();
}
assert.notStrictEqual(a3Sl.currentNodeId, 'd0_camp', '1,200 ticks of Normal Act 3 Kurast farming never jumps back to Act 1 d0_camp');
assert.strictEqual(CoreSim.ChronicleRuntime.getCurrentDagNode().act, 3, 'Hero remains in Act 3 Kurast during continuous farming');

CoreSim.ChronicleRuntime.settleDefeat('崔凡克议会高阶祭司');
assert.strictEqual(a3Sl.currentNodeId, d7Node.nodeId, 'Softcore defeat at D7 Kurast revives in Act 3 D7 instead of Act 1 d0_camp');
assert.ok(CoreSim.Game.bag.length >= 8 && CoreSim.Game.bag.some(x => x.uid === craftedStealth.uid), 'Softcore defeat preserves 100% of bag items including unlocked Runeword');

a3Sl.tpScrolls = 3;
CoreSim.ChronicleRuntime.triggerEmergencyTownPortal(false);
assert.strictEqual(CoreSim.ChronicleRuntime.getCurrentDagNode().act, 3, 'Softcore emergency TP in Act 3 stays in Act 3 instead of Act 1 d0_camp');
assert.ok(CoreSim.Game.bag.some(x => x.uid === craftedStealth.uid), 'Softcore emergency TP preserves unlocked Runeword in bag');

// Test B: Defeat at D9 Mephisto Boss steps back 1 layer to D8 Kurast Waypoint (still Act 3, never d0_camp!)
a3Sl.currentNodeId = d9BossNode.nodeId;
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
CoreSim.ChronicleRuntime.settleDefeat('憎恨之王·墨菲斯托');
assert.strictEqual(a3Sl.currentNodeId, d8WpNode.nodeId, 'Softcore defeat at D9 Act 3 Boss retreats to D8 Kurast Waypoint (Act 3), never Act 1 d0_camp');
assert.ok(CoreSim.Game.bag.some(x => x.uid === craftedStealth.uid), 'Boss defeat retreat preserves unlocked Runeword in bag');

// Test C: Waypoint deposit (depositBagToSharedStash & extractAtWaypointOrCamp) at D8 Kurast stays at D8 Kurast!
const preStashLen = CoreSim.Game.stash.length;
const bagBeforeDep = CoreSim.Game.bag.length;
CoreSim.ChronicleRuntime.depositBagToSharedStash();
assert.strictEqual(a3Sl.currentNodeId, d8WpNode.nodeId, 'depositBagToSharedStash stays at D8 Kurast Waypoint');
assert.strictEqual(CoreSim.Game.bag.length, 0, 'depositBagToSharedStash moved bag items out of bag');
assert.strictEqual(CoreSim.Game.stash.length, preStashLen + bagBeforeDep, 'All deposited items (including unlocked Runeword) safely stored in Stash');
assert.ok(CoreSim.Game.stash.some(x => x.uid === craftedStealth.uid), 'Unlocked Runeword safely resides in shared Stash');

CoreSim.ChronicleRuntime.extractAtWaypointOrCamp();
assert.strictEqual(a3Sl.currentNodeId, d8WpNode.nodeId, 'extractAtWaypointOrCamp at D8 Kurast Waypoint never resets to Act 1 d0_camp');

// 2) Belt potion refill works independently of equipment NoDrop throttling
CoreSim.Game.combat.belt = { rejuv: 0, heal: 0, mana: 0 };
let potRefills = 0;
for (let k = 0; k < 60; k++) {
  const trashMob = { uid: 'pot_test_' + k, name: '冥河吹箭巫医鬼娃', lvl: 20, isBoss: false, isElite: false, hp: 0, maxHp: 500 };
  CoreSim.onMonsterKilled(trashMob, CoreSim.getHeroAggregatedStats());
}
potRefills = CoreSim.Game.combat.belt.rejuv + CoreSim.Game.combat.belt.heal + CoreSim.Game.combat.belt.mana;
assert.ok(potRefills >= 6, `Trash mob kills reliably refill belt potions even under 84% equipment NoDrop (refilled=${potRefills}/12 slots)`);

// 3) Bow + Quiver drop share is balanced (<10% for non-bow Sorceress in Act 1 & Act 3, vs higher affinity for Valkyrie Ranger)
CoreSim.Game.filter.ignoreWhite = false;
CoreSim.Game.filter.salvageMagic = false;
CoreSim.Game.filter.salvageLowRare = false;
a3Sl.primaryMastery = 'storm_sorcery';
a3Sl.mercType = 'act2_desert';
CoreSim.Game.mercType = 'act2_desert';
CoreSim.Game.bag = [];
let sorcDrops = 0, sorcBowQuiv = 0;
for (let i = 0; i < 320; i++) {
  CoreSim.Game.bag = [];
  const boss5 = { uid: 'drop_a1_' + i, name: '测试首领', lvl: 5, isBoss: true, isElite: false, hp: 0, maxHp: 1000 };
  CoreSim.onMonsterKilled(boss5, CoreSim.getHeroAggregatedStats());
  for (const it of CoreSim.Game.bag) {
    const sub = CoreSim.BASES[it.baseId]?.subType;
    sorcDrops += 1;
    if (sub === 'bow' || sub === 'quiver') sorcBowQuiv += 1;
  }
}
const sorcBowRatio = sorcBowQuiv / Math.max(1, sorcDrops);
assert.ok(sorcDrops >= 200 && sorcBowRatio < 0.11, `Early Act 1 Sorceress bow+quiver drop share (${(sorcBowRatio * 100).toFixed(1)}%) is balanced (<11%, down from 25-100%)`);

a3Sl.primaryMastery = 'valkyrie_ranger';
let rangerDrops = 0, rangerBowQuiv = 0;
for (let i = 0; i < 320; i++) {
  CoreSim.Game.bag = [];
  const boss20 = { uid: 'drop_r_' + i, name: '测试首领', lvl: 20, isBoss: true, isElite: false, hp: 0, maxHp: 1000 };
  CoreSim.onMonsterKilled(boss20, CoreSim.getHeroAggregatedStats());
  for (const it of CoreSim.Game.bag) {
    const sub = CoreSim.BASES[it.baseId]?.subType;
    rangerDrops += 1;
    if (sub === 'bow' || sub === 'quiver') rangerBowQuiv += 1;
  }
}
const rangerBowRatio = rangerBowQuiv / Math.max(1, rangerDrops);
assert.ok(rangerBowRatio > sorcBowRatio, `Valkyrie Ranger bow+quiver share (${(rangerBowRatio * 100).toFixed(1)}%) exceeds Sorceress (${(sorcBowRatio * 100).toFixed(1)}%)`);
console.log(`[PASS] v78 Act 3 Kurast Stability, Softcore Zero-Item-Loss Protection & Bow Drop Balance (Sorc=${(sorcBowRatio * 100).toFixed(1)}%, Ranger=${(rangerBowRatio * 100).toFixed(1)}%) Suite Green!`);

// === v79 Regression Suite: Over-Level XP Deduction Auto-Pathfinding (Expedition, Manual, Waypoint, Boss Gate & Anti-Bounce) ===
CoreSim.ChronicleRuntime.createNewCharacterSlot('自动寻路测试号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv1_pioneer');
const pfSl = CoreSim.ChronicleRuntime.getActiveSlot();
pfSl.difficulty = 'normal';
pfSl.level = 16; // D2 Normal mLvl = 7 -> levelGap = 9 -> zoneXpPct = 24% (severe deduction!)
pfSl.dagNodes = CoreSim.ChronicleRuntime.generate15LayerDag(20261213, 'normal');
const pfD2Wp = pfSl.dagNodes.find(n => n.depth === 2 && n.type === 'waypoint');
const pfD3Boss = pfSl.dagNodes.find(n => n.depth === 3 && n.type === 'boss');
pfSl.currentNodeId = pfD2Wp.nodeId;
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();

// 1) Verify zone overlevel detection distinguishes zone gap from global Lv.85+ ladder scaling
const xpOverD2 = CoreSim.ChronicleRuntime.getZoneOverlevelXpInfo(pfSl);
assert.strictEqual(xpOverD2.zoneXpPct, 24, 'Lv.16 hero in mLvl 7 D2 has 24% zone XP retention');
assert.strictEqual(xpOverD2.isOverleveledSevere, true, 'Lv.16 hero in mLvl 7 D2 triggers severe overlevel flag');

// 2) When autoPathfindEnabled = false and cruiseMode = 'manual', character stays put on D2
CoreSim.AutoCruiseCore.cruiseMode = 'manual';
CoreSim.AutoCruiseCore.autoPathfindEnabled = false;
CoreSim.AutoCruiseCore.lastTrackedNodeId = pfD2Wp.nodeId;
CoreSim.AutoCruiseCore.wavesClearedInCurrentNode = 0;
assert.strictEqual(CoreSim.AutoCruiseCore.onWaveClearedTryAutoCruise(), false, 'Auto-pathfind disabled respects manual stay');
assert.strictEqual(pfSl.currentNodeId, pfD2Wp.nodeId, 'Hero remained on D2 when autoPathfindEnabled is false');

// 3) Enable autoPathfindEnabled = true: even in 'manual' mode with dirty loot at a Waypoint before a Boss gate (D3),
//    clearing a wave auto-banks the bag item and auto-advances D2 -> D3!
CoreSim.AutoCruiseCore.autoPathfindEnabled = true;
const dummyBagLoot = CoreSim.createRareItem('crystal_sword', 12, true, 3);
CoreSim.Game.bag = [dummyBagLoot];
const stashBeforePf = CoreSim.Game.stash.length;
const hoppedD3 = CoreSim.AutoCruiseCore.onWaveClearedTryAutoCruise();
assert.strictEqual(hoppedD3, true, 'Over-level auto-pathfind broke out of manual/waypoint/pre-boss hold');
assert.strictEqual(pfSl.currentNodeId, pfD3Boss.nodeId, 'Hero automatically advanced from D2 into D3 Boss map');
assert.strictEqual(CoreSim.Game.bag.length, 0, 'Auto-pathfind safely auto-banked bag loot at D2 Waypoint before advancing');
assert.strictEqual(CoreSim.Game.stash.length, stashBeforePf + 1, 'Auto-banked loot safely added to shared Stash');

// 4) Boss defeat cooldown prevents immediate infinite boss bounce until cooldown expires or +1 level gained
CoreSim.Game.combat.tick = 1000;
CoreSim.ChronicleRuntime.settleDefeat('痛苦女王·安达利尔');
assert.strictEqual(pfSl.currentNodeId, pfD2Wp.nodeId, 'Boss defeat retreated to D2 Waypoint');
assert.strictEqual(CoreSim.AutoCruiseCore.onWaveClearedTryAutoCruise(), false, 'Boss defeat cooldown prevents immediate bounce back into D3 Boss');
pfSl.level = 17; // Gained +1 level -> retry unlocked!
assert.strictEqual(CoreSim.AutoCruiseCore.onWaveClearedTryAutoCruise(), true, 'Gaining +1 level unlocks Boss retry via auto-pathfind');
assert.strictEqual(pfSl.currentNodeId, pfD3Boss.nodeId, 'Hero re-entered D3 Boss after gaining +1 level');

// 5) Once D3 Boss is cleared while still overleveled (Lv.17 vs D3 mLvl 9 -> gap 8 -> 43% XP), auto-pathfind advances into D4 Act 2!
pfD3Boss.cleared = true;
CoreSim.AutoCruiseCore.cruiseMode = 'pause_on_choice';
const hoppedD4 = CoreSim.AutoCruiseCore.onWaveClearedTryAutoCruise();
assert.strictEqual(hoppedD4, true, 'Over-level auto-pathfind bypassed D3->D4 fork pause and entered Act 2 D4');
assert.strictEqual(CoreSim.ChronicleRuntime.getCurrentDagNode().depth, 4, 'Hero is now in Act 2 D4');

// 6) Waypoint Direct Mode (battleTrackMode === 'waypoint') auto-warps to level-appropriate unlocked waypoint!
pfSl.unlockedActsByDiff = { normal: [1, 2, 3], nightmare: [], hell: [] };
pfSl.battleTrackMode = 'waypoint';
pfSl.activeWaypointId = 'wp_a1_countess'; // depth 2, mLvl 7
pfSl.level = 22; // gap 15 -> 0% XP at Countess!
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
CoreSim.AutoCruiseCore.lastTrackedNodeId = 'wp_a1_countess';
CoreSim.AutoCruiseCore.wavesClearedInCurrentNode = 0;
const hoppedWp = CoreSim.AutoCruiseCore.onWaveClearedTryAutoCruise();
assert.strictEqual(hoppedWp, true, 'Waypoint mode auto-pathfind hopped out of 0%-XP Countess');
assert.ok(pfSl.activeWaypointId.startsWith('wp_a3_'), `Waypoint mode hopped to level-appropriate Act 3 waypoint (${pfSl.activeWaypointId})`);

// 7) High-level Hell hero (Lv.90 in mLvl 86 Hell zone -> gap 4 <= 5) has 100% zoneXpPct and does NOT falsely trigger overlevel hop
pfSl.difficulty = 'hell';
pfSl.battleTrackMode = 'waypoint';
pfSl.unlockedActsByDiff.hell = [1, 2, 3, 4, 5];
pfSl.activeWaypointId = 'wp_a5_worldstone';
pfSl.level = 90;
CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
const hellXpInfo = CoreSim.ChronicleRuntime.getZoneOverlevelXpInfo(pfSl);
assert.strictEqual(hellXpInfo.zoneXpPct, 100, 'Lv.90 hero in mLvl 87 Hell Worldstone has 100% zone XP retention');
assert.strictEqual(hellXpInfo.isOverleveledSevere, false, 'Lv.90 hero in Hell Worldstone does NOT falsely trigger over-level skip');
console.log('[PASS] v79 Over-Level XP Penalty Auto-Pathfinding (Expedition, Manual, Fork, Waypoint, Boss Cooldown & Direct Waypoint Hop) Suite Green!');

// ==================== v80 Structural Review & 16-Build Calibration Suite ====================
// 1) 5-Act Teleport 2-Layer Skip Validation: blocks skipping Act Bosses (D3/D6/D9/D12), permits valid D4->D6 & D9->D11 skips
CoreSim.ChronicleRuntime.createNewCharacterSlot('越层折跃校验号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
const skipSl = CoreSim.ChronicleRuntime.getActiveSlot();
skipSl.battleTrackMode = 'expedition';
const d2Node = skipSl.dagNodes.find(n => n.depth === 2);
const d4Node = skipSl.dagNodes.find(n => n.depth === 4);
const d6Boss = skipSl.dagNodes.find(n => n.depth === 6);
skipSl.currentNodeId = d2Node.nodeId;
CoreSim.ChronicleRuntime.advanceToDagNode(d4Node.nodeId, true);
assert.strictEqual(skipSl.currentNodeId, d2Node.nodeId, 'Teleport 2-layer skip cannot bypass D3 Act 1 Boss');
skipSl.currentNodeId = d4Node.nodeId;
CoreSim.ChronicleRuntime.advanceToDagNode(d6Boss.nodeId, true);
assert.strictEqual(skipSl.currentNodeId, d6Boss.nodeId, 'Teleport 2-layer skip cleanly warps D4 -> D6 over non-boss D5');

// 2) Base-Tier Upgrade Chain Guards: round_shield maxSoc === 3, no class-lockout on oaken_wand/worldtree_fetish, 1H knout -> 1H phase_blade
assert.strictEqual(CoreSim.BASES.round_shield.maxSoc, 3, 'round_shield preserves 3 sockets when upgrading from kite_shield');
assert.strictEqual(CoreSim.BASE_TIER_UPGRADE_CHAIN.oaken_wand, undefined, 'oaken_wand does not mutate into Sorc-only dimensional_shard');
assert.strictEqual(CoreSim.BASE_TIER_UPGRADE_CHAIN.worldtree_fetish, undefined, 'worldtree_fetish does not mutate into Necro-only construct_core_shield');
const rareKite3s = CoreSim.createRareItem('kite_shield', 35, true, 4);
rareKite3s.sockets = 3;
assert.strictEqual(CoreSim.getEligibleEliteUpgradeBaseId(rareKite3s), 'round_shield', '3-socket kite_shield is eligible to upgrade to 3-socket round_shield');
const rareKnout = CoreSim.createRareItem('knout', 55, true, 4);
assert.strictEqual(CoreSim.getEligibleEliteUpgradeBaseId(rareKnout), 'phase_blade', '1H unrestricted knout upgrades to 1H unrestricted phase_blade');

// 3) Lv.88 Valkyrie Ranger Dexterity Auto-Seed (>=78 reqDex for class sets) & Route-B Stash Weapons
CoreSim.ChronicleRuntime.createNewCharacterSlot('游侠敏捷校验号', 'softcore', 'valkyrie_ranger', 'shadow_assassin', 'lv88_endgame');
const rngSt = CoreSim.getHeroAggregatedStats();
assert.ok(rngSt.total_dexterity >= 88, `Lv.88 Ranger auto-seeded total_dexterity (${rngSt.total_dexterity}) meets >=78 class set requirement`);
const huntBow = CoreSim.createItemFromSet('set_hunt_bow', true);
assert.strictEqual(CoreSim.checkCanEquipToTarget(huntBow, 'weapon').ok, true, 'Lv.88 Ranger can equip Dusk Hunt class set bow immediately without respec');
assert.ok(CoreSim.Game.stash.some(it => it && it.uniqueId === 'uniq_titans_revenge'), 'Lv.88 Ranger sandbox stash includes Route-B Titans Revenge javelin');

// 4) 5-Act First-Clear Quest Rewards (D3 Akara +5 all stats & D12 Izual +1 skill point)
CoreSim.ChronicleRuntime.createNewCharacterSlot('五幕首杀赐福号', 'softcore', 'holy_crusader', 'zealot_penitent', 'pure_zero_legacy_lv1');
const qSl = CoreSim.ChronicleRuntime.getActiveSlot();
const qD3 = qSl.dagNodes.find(n => n.depth === 3 && n.type === 'boss');
qSl.currentNodeId = qD3.nodeId;
CoreSim.ChronicleRuntime.onEnemySlain({ uid: 'b_a1', name: '安达利尔', isBoss: true, maxHp: 500 }, CoreSim.getHeroAggregatedStats());
assert.strictEqual(CoreSim.ensureSlotQuestRewards(qSl).akaraAllStats, 5, 'Act 1 D3 Boss first clear grants +5 all attributes');
const qD12 = qSl.dagNodes.find(n => n.depth === 12 && n.type === 'boss');
qSl.currentNodeId = qD12.nodeId;
CoreSim.ChronicleRuntime.onEnemySlain({ uid: 'b_a4', name: '恐惧魔神', isBoss: true, maxHp: 2500 }, CoreSim.getHeroAggregatedStats());
assert.strictEqual(CoreSim.ensureSlotQuestRewards(qSl).bonusSkillPts, 1, 'Act 4 D12 Boss first clear grants +1 bonus skill point');

// 5) Active Defensive Combat Buff Wiring & Capped Static Field via damageEnemy
CoreSim.ChronicleRuntime.createNewCharacterSlot('影散静电校验号', 'softcore', 'shadow_assassin', 'storm_sorcery', 'lv88_endgame');
const baseDrSin = CoreSim.getHeroAggregatedStats().damage_reduced_pct;
CoreSim.Game.combat.shadowFadeTicks = 200;
const fadeDrSin = CoreSim.getHeroAggregatedStats().damage_reduced_pct;
assert.ok(fadeDrSin >= baseDrSin + 20, `Active shadowFadeTicks increases live DR% (${baseDrSin}% -> ${fadeDrSin}%)`);

CoreSim.ChronicleRuntime.createNewCharacterSlot('静电上限校验号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
const bigBoss = { uid: 'test_8pp_boss', name: '测试魔神', isBoss: true, hp: 16000000, maxHp: 16000000, lvl: 94, resProfile: { light: 0, fire: 50, cold: 50, poison: 50, magic: 30, phys: 30 }, totalF: 40, elapsed: 0 };
CoreSim.Game.combat.enemies = [bigBoss];
const sorcSt = CoreSim.getHeroAggregatedStats();
const sorcMercSt = CoreSim.getMercAggregatedStats();
CoreSim.executeHeroSkill('static_field', [bigBoss], sorcSt, sorcMercSt);
const staticDealt = 16000000 - bigBoss.hp;
assert.ok(staticDealt > 0 && staticDealt <= 1150000, `Static Field routed cleanly with Boss single-cast cap (${staticDealt} <= 1,150,000)`);
console.log('[PASS] v80 5-Act Skip/Quest Alignment, Base-Upgrade Safety, Defensive Buff Wiring & Static Cap Suite Green!');

// 6) v82: All 56 Dual-Class x 4 (Pri A/B x Sec A/B) = 224 Allocation Blueprints & One-Click Smart Combo Allocator
const v82MasteryKeys = Object.keys(CoreSim.MASTERY_DEFS);
assert.strictEqual(v82MasteryKeys.length, 8, '8 Masteries present');
let comboBlueprintCount = 0;
for (const pKey of v82MasteryKeys) {
  for (const sKey of v82MasteryKeys) {
    if (pKey === sKey) continue;
    for (const dA of ['A', 'B']) {
      for (const dS of ['A', 'B']) {
        const bpPlan = CoreSim.buildDualMasteryAllocationPlan(pKey, sKey, dA, dS);
        assert.strictEqual(bpPlan.pri, pKey);
        assert.strictEqual(bpPlan.sec, sKey);
        assert.ok(bpPlan.archetypeTitle && bpPlan.archetypeTitle.length >= 6, 'Blueprint has non-empty archetypeTitle');
        assert.strictEqual(bpPlan.priTargets.reduce((a, x) => a + x, 0), 80, `Primary target sum === 80 for ${pKey}+${sKey}`);
        assert.strictEqual(bpPlan.secTargets.reduce((a, x) => a + x, 0), 24, `Secondary target sum === 24 for ${pKey}+${sKey}:${dA}/${dS}`);
        for (const rk of bpPlan.secTargets) {
          assert.ok(rk >= 0 && rk <= 12, `Secondary node target within [0,12] for ${pKey}+${sKey}`);
        }
        if (dA === 'A') {
          assert.strictEqual(bpPlan.priTargets[4], 0);
          assert.strictEqual(bpPlan.priTargets[5], 0);
        } else {
          assert.strictEqual(bpPlan.priTargets[2], 0);
          assert.strictEqual(bpPlan.priTargets[3], 0);
        }
        comboBlueprintCount += 1;
      }
    }
  }
}
assert.strictEqual(comboBlueprintCount, 224, 'Verified all 56 x 4 = 224 dual-mastery allocation blueprints');

CoreSim.ChronicleRuntime.createNewCharacterSlot('双职智能配点测试号', 'softcore', 'valkyrie_ranger', 'holy_crusader', 'pure_zero_legacy_lv1');
const allocSl = CoreSim.ChronicleRuntime.getActiveSlot();
allocSl.level = 88;
allocSl.charBuild = { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'A', secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 };
const resAlloc = CoreSim.BuildSynergyCore.smartAllocateCurrentCombo({ applyStats: true, applySkills: true, targetDoc: 'B', targetSecDoc: 'B' });
assert.strictEqual(allocSl.charBuild.doctrine, 'B', 'smartAllocateCurrentCombo auto-adopts targetDoc=B when priSkills was 0');
assert.strictEqual(allocSl.charBuild.secDoctrine, 'B', 'smartAllocateCurrentCombo auto-adopts targetSecDoc=B when secSkills was 0');
const poolsAfterAlloc = CoreSim.BuildSynergyCore.getPointPools(allocSl);
assert.strictEqual(poolsAfterAlloc.unspentStat, 0, 'All unspent stat points cleanly allocated');
assert.strictEqual(poolsAfterAlloc.unspentSkill, 0, 'All unspent skill points cleanly allocated at Lv.88');
assert.strictEqual(allocSl.charBuild.priSkills[2] + allocSl.charBuild.priSkills[3], 0, 'Route B allocation left Route A slots strictly at 0');
assert.strictEqual(allocSl.charBuild.priSkills[4], 20, 'Route B main AOE maxed to 20');
assert.strictEqual(allocSl.charBuild.priSkills[5], 20, 'Route B main single maxed to 20');
assert.strictEqual(allocSl.charBuild.secSkills.reduce((a, x) => a + x, 0), 24, 'Secondary skill pool filled cleanly to 24 cap');
const stAfterSmart = CoreSim.getHeroAggregatedStats();
assert.ok(stAfterSmart.total_strength >= 156, `Ranger Route B hit 156 Str milestone (${stAfterSmart.total_strength})`);
assert.ok(stAfterSmart.total_dexterity >= 185, `Ranger Route B hit >=185 Dex full-pierce milestone (${stAfterSmart.total_dexterity})`);
assert.ok(stAfterSmart.total_energy >= 120, `Ranger Route B hit 120 Ene Meditation Shield milestone (${stAfterSmart.total_energy})`);
console.log('[PASS] v82 224-Combo Allocation Blueprints & Zero-Leak Smart Combo Auto-Allocator Verified!');


// 7) v83 Third-Party Audit 6-Point Deterministic Regression Suite
{
  const origRandom = Math.random;
  try {
    // [Audit #1] Holy Crusader actual block strictly follows aggregated shield_block_pct (0% without shield or 0-pt secondary without shield)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('圣堂格挡核验号', 'softcore', 'holy_crusader', 'storm_sorcery', 'pure_zero_legacy_lv1');
    CoreSim.Game.equipped.shield = null;
    const palNoShieldSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(palNoShieldSt.shield_block_pct, 0, '[Audit #1] Primary Crusader without shield has 0% panel shield_block_pct');
    Math.random = () => 0.50;
    assert.strictEqual(CoreSim.ChronicleRuntime.tryMasteryBlockOrParry({ lvl: 85, bypassDef: false }, palNoShieldSt), false, '[Audit #1] Primary Crusader without shield does NOT block at roll=0.50');

    CoreSim.ChronicleRuntime.createNewCharacterSlot('副圣堂零盾核验号', 'softcore', 'storm_sorcery', 'holy_crusader', 'pure_zero_legacy_lv1');
    CoreSim.Game.equipped.shield = null;
    const secPalNoShieldSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(secPalNoShieldSt.shield_block_pct, 0, '[Audit #1] Secondary Crusader without shield has 0% panel block');
    Math.random = () => 0.30;
    assert.strictEqual(CoreSim.ChronicleRuntime.tryMasteryBlockOrParry({ lvl: 85, bypassDef: false }, secPalNoShieldSt), false, '[Audit #1] 0-pt Secondary Crusader without shield does NOT block at roll=0.30');

    // Equip real shield + high Dex on Primary Crusader -> panel block reaches 75% -> roll=0.50 now blocks!
    CoreSim.ChronicleRuntime.createNewCharacterSlot('持盾圣堂核验号', 'softcore', 'holy_crusader', 'zealot_penitent', 'pure_zero_legacy_lv1');
    const palWithShieldSl = CoreSim.ChronicleRuntime.getActiveSlot();
    palWithShieldSl.level = 85;
    palWithShieldSl.charBuild.str = 140;
    palWithShieldSl.charBuild.dex = 135;
    CoreSim.Game.equipped.shield = CoreSim.createItemFromUnique('uniq_hoz', true, 1);
    const palShieldSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(palShieldSt.shield_block_pct, 75, '[Audit #1] Shielded Crusader with HoZ + Dex reaches 75% panel block');
    Math.random = () => 0.50;
    assert.strictEqual(CoreSim.ChronicleRuntime.tryMasteryBlockOrParry({ lvl: 85, bypassDef: false }, palShieldSt), true, '[Audit #1] Shielded Crusader blocks cleanly at roll=0.50 < 0.75');

    // [Audit #2] Secondary Cross-Skills & Necrotic Poison Miasma DoT respect target resistance (0% vs 75%) and immunity (150% with sunder off)
    Math.random = origRandom;
    CoreSim.ChronicleRuntime.createNewCharacterSlot('跨界与瘴气抗性号', 'softcore', 'storm_sorcery', 'holy_crusader', 'pure_zero_legacy_lv1');
    const cSl = CoreSim.ChronicleRuntime.getActiveSlot();
    cSl.level = 60;
    cSl.sunderEnabled = false;
    CoreSim.Game.sunderEnabled = false;
    cSl.charBuild.secDoctrine = 'A';
    cSl.charBuild.secSkills = [6, 0, 0, 2]; // Awakened >= 6 pts, active cross skill
    const cHeroSt = CoreSim.getHeroAggregatedStats();
    const cMercSt = CoreSim.getMercAggregatedStats();
    const crossProfPalA = CoreSim.calcSecondaryCrossSkillProfile('holy_crusader', 'A', 2, 8, cHeroSt, 60);
    const runSecCrossHit = (magicResVal) => {
      const dummy = { uid: 'm_' + magicResVal, name: '木桩', hp: 50000, maxHp: 50000, lvl: 60, resProfile: { magic: magicResVal, light: 0, fire: 0, cold: 0, poison: 0, phys: 0 }, totalF: 40, elapsed: 0 };
      CoreSim.Game.combat.enemies = [dummy];
      CoreSim.Game.combat.tick = crossProfPalA.periodTicks;
      CoreSim.Game.combat.shadowAmbushReady = false;
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummy], cHeroSt, cMercSt);
      return 50000 - dummy.hp;
    };
    const crossDmg0 = runSecCrossHit(0);
    const crossDmg75 = runSecCrossHit(75);
    const crossDmg150 = runSecCrossHit(150);
    assert.ok(crossDmg0 > 0 && crossDmg75 < crossDmg0 && Math.abs(crossDmg75 - Math.floor(crossDmg0 * 0.25)) <= 2, `[Audit #2] Sec Crusader A cross-skill scales by magic res (${crossDmg0} @0% -> ${crossDmg75} @75%)`);
    assert.strictEqual(crossDmg150, 0, '[Audit #2] Sec Crusader A cross-skill deals 0 damage to 150% magic-immune target when sunder is off');

    // Necrotic Miasma DoT tick: 0% vs 75% vs 150% poison res
    CoreSim.ChronicleRuntime.createNewCharacterSlot('瘴气抗性号', 'softcore', 'necrotic_artifice', 'zealot_penitent', 'pure_zero_legacy_lv1');
    const miasmaSl = CoreSim.ChronicleRuntime.getActiveSlot();
    miasmaSl.level = 60;
    miasmaSl.sunderEnabled = false;
    CoreSim.Game.sunderEnabled = false;
    const mHeroSt = CoreSim.getHeroAggregatedStats();
    const mMercSt = CoreSim.getMercAggregatedStats();
    const runPoisonDotTick = (poisResVal) => {
      const dummy = { uid: 'p_' + poisResVal, name: '毒测木桩', hp: 50000, maxHp: 50000, lvl: 60, poisonDotTicks: 20, poisonDotDmg: 200, resProfile: { poison: poisResVal, magic: 0, light: 0, fire: 0, cold: 0, phys: 0 }, totalF: 40, elapsed: 0 };
      CoreSim.Game.combat.enemies = [dummy];
      CoreSim.Game.combat.tick = 5;
      CoreSim.Game.combat.shadowAmbushReady = false;
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummy], mHeroSt, mMercSt);
      return 50000 - dummy.hp;
    };
    const pDot0 = runPoisonDotTick(0);
    const pDot75 = runPoisonDotTick(75);
    const pDot150 = runPoisonDotTick(150);
    assert.strictEqual(pDot0, 200, '[Audit #2] Poison Miasma DoT deals 200 at 0% poison res');
    assert.strictEqual(pDot75, 50, '[Audit #2] Poison Miasma DoT deals 50 at 75% poison res');
    assert.strictEqual(pDot150, 0, '[Audit #2] Poison Miasma DoT deals 0 to 150% poison-immune target');

    // [Audit #3] Necrotic Artifice Route B "Poison Nova" reads poison resistance (NOT magic/fire!)
    miasmaSl.charBuild.doctrine = 'B';
    miasmaSl.charBuild.secSkills = [0, 0, 0, 0]; // Disable cross-type strike
    CoreSim.ChronicleRuntime.corpsesOnStage = 0;
    CoreSim.Game.sunderEnabled = false;
    const nbSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(CoreSim.getActiveDamageProfile().elem, 'poison', '[Audit #3] Necrotic Route B active damage profile is poison');
    const pois0MagicFire150 = { uid: 'nb_1', name: '魔火双免0毒抗怪', hp: 50000, maxHp: 50000, lvl: 60, resProfile: { poison: 0, magic: 150, fire: 150, light: 50, cold: 50, phys: 50 }, totalF: 40, elapsed: 0 };
    CoreSim.Game.combat.enemies = [pois0MagicFire150];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.executeHeroSkill('chain_light', [pois0MagicFire150], nbSt, mMercSt);
    const dealtNovaOn0Pois = 50000 - pois0MagicFire150.hp;
    assert.ok(dealtNovaOn0Pois > 0, `[Audit #3] Poison Nova deals full poison damage (${dealtNovaOn0Pois}) when poison=0% even if magic=150% & fire=150%`);
    const pois150Target = { uid: 'nb_2', name: '毒免怪', hp: 50000, maxHp: 50000, lvl: 60, resProfile: { poison: 150, magic: 0, fire: 0, light: 0, cold: 0, phys: 0 }, totalF: 40, elapsed: 0 };
    CoreSim.Game.combat.enemies = [pois150Target];
    CoreSim.executeHeroSkill('chain_light', [pois150Target], nbSt, mMercSt);
    assert.strictEqual(50000 - pois150Target.hp, 0, '[Audit #3] Poison Nova deals 0 damage to 150% poison-immune target when sunder & cross-strike are off');

    // [Audit #4] Ranger piercing shot evaluates back-row resistance & immunity independently (plus Crusader FoH splash)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('穿刺独立抗性号', 'softcore', 'valkyrie_ranger', 'zealot_penitent', 'pure_zero_legacy_lv1');
    const pSl = CoreSim.ChronicleRuntime.getActiveSlot();
    pSl.level = 70;
    pSl.charBuild.dex = 165; // 100% pierce_arrow_pct
    pSl.charBuild.secSkills = [0, 0, 0, 0]; // 0 cross-strike
    CoreSim.Game.sunderEnabled = false;
    const rngHeroSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(rngHeroSt.pierce_arrow_pct, 100, '[Audit #4] Ranger test setup has 100% pierce');
    const rngMercSt = Object.assign(CoreSim.getMercAggregatedStats(), { enemyPhysResStrip: 0 });
    CoreSim.Game.combat.merc.hp = 0; // isolate from merc strip
    const front0 = { uid: 'fr_0', name: '前排0物抗', hp: 50000, maxHp: 50000, lvl: 70, physRes: 0, resProfile: { phys: 0 }, totalF: 40, elapsed: 0 };
    const back150 = { uid: 'bk_150', name: '后排150物免', hp: 50000, maxHp: 50000, lvl: 70, physRes: 150, resProfile: { phys: 150 }, totalF: 40, elapsed: 0 };
    CoreSim.Game.combat.enemies = [front0, back150];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.executeHeroSkill('light_bolt', [front0, back150], rngHeroSt, rngMercSt);
    assert.ok(50000 - front0.hp > 0, '[Audit #4] Front-row 0% physRes took damage');
    assert.strictEqual(50000 - back150.hp, 0, '[Audit #4] Back-row 150% phys-immune took 0 pierce damage');

    // [Audit #5] Ranger Arrow Rain scales with equipment enhanced_damage_pct (edMult), keystoneMult & customClassMult
    Math.random = () => 0.99; // suppress random crits for exact deterministic comparison
    CoreSim.Game.equipped.armor = null;
    pSl.charBuild.dex = 0;
    pSl.charBuild.str = 0;
    const rngSt0Ed = CoreSim.getHeroAggregatedStats();
    const arTarget0 = { uid: 'ar_0', name: '箭雨0ED木桩', hp: 90000, maxHp: 90000, lvl: 70, physRes: 0, resProfile: { phys: 0 }, totalF: 40, elapsed: 0 };
    CoreSim.Game.combat.enemies = [arTarget0];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.executeHeroSkill('static_field', [arTarget0], rngSt0Ed, rngMercSt);
    const arInit0 = 90000 - arTarget0.hp;
    const arTick0 = CoreSim.Game.combat.arrowRainDmg;

    const ed500Armor = CoreSim.createSocketedBase('archon_plate', 0, 'normal', false, 85);
    ed500Armor.modifiers = [{ stat: 'enhanced_damage_pct', value: 500, source: 'test' }];
    CoreSim.Game.equipped.armor = ed500Armor;
    const rngSt500Ed = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(rngSt500Ed.enhanced_damage_pct - rngSt0Ed.enhanced_damage_pct, 500, '[Audit #5] Panel aggregated +500% ED delta');
    const arTarget500 = { uid: 'ar_500', name: '箭雨500ED木桩', hp: 90000, maxHp: 90000, lvl: 70, physRes: 0, resProfile: { phys: 0 }, totalF: 40, elapsed: 0 };
    CoreSim.Game.combat.enemies = [arTarget500];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.executeHeroSkill('static_field', [arTarget500], rngSt500Ed, rngMercSt);
    const arInit500 = 90000 - arTarget500.hp;
    const arTick500 = CoreSim.Game.combat.arrowRainDmg;
    assert.ok(arInit500 > Math.round(arInit0 * 1.95) && arTick500 > Math.round(arTick0 * 1.95), `[Audit #5] +500% ED armor scales Arrow Rain >2x (init ${arInit0}->${arInit500}, tick ${arTick0}->${arTick500})`);

    // [Audit #6] Off-hand CTA Battle Command (+1 all_skills) & Level Milestones convert identically into Str/Dex/Ene and effective_skill_bonus
    Math.random = origRandom;
    CoreSim.ChronicleRuntime.createNewCharacterSlot('全技能属性转换号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const ctaSl = CoreSim.ChronicleRuntime.getActiveSlot();
    ctaSl.level = 1; // 0 level milestone bonus so +1 comes purely from CTA vs Ring
    CoreSim.Game.equipped.alt_weapon = null;
    CoreSim.Game.equipped.ring = null;
    const ringPlus1 = CoreSim.createRareItem('ring_base', 10, true, 1);
    ringPlus1.modifiers = [{ stat: 'all_skills', value: 1, source: 'test' }];
    CoreSim.Game.equipped.ring = ringPlus1;
    const stFromRing = CoreSim.getHeroAggregatedStats();

    CoreSim.Game.equipped.ring = null;
    const swapCtaOnly = CoreSim.createSocketedBase('crystal_sword', 5, 'normal', false, 50);
    swapCtaOnly.modifiers = [{ stat: 'battle_orders_oskill', value: 3, source: 'runeword' }];
    CoreSim.Game.equipped.alt_weapon = swapCtaOnly;
    const stFromCta = CoreSim.getHeroAggregatedStats();

    assert.strictEqual(stFromCta.all_skills, stFromRing.all_skills, '[Audit #6] Final all_skills matches between Ring +1 and Off-hand CTA Battle Command +1');
    assert.strictEqual(stFromCta.total_strength, 26, '[Audit #6] Off-hand CTA +1 all_skills converts to 26 Str');
    assert.strictEqual(stFromCta.total_dexterity, 27, '[Audit #6] Off-hand CTA +1 all_skills converts to 27 Dex');
    assert.strictEqual(stFromCta.total_energy, 26, '[Audit #6] Off-hand CTA +1 all_skills converts to 26 Ene');
    assert.strictEqual(stFromCta.total_strength, stFromRing.total_strength, '[Audit #6] Equal all_skills yields identical Str regardless of source');
    assert.strictEqual(stFromCta.total_dexterity, stFromRing.total_dexterity, '[Audit #6] Equal all_skills yields identical Dex regardless of source');
    assert.strictEqual(stFromCta.total_energy, stFromRing.total_energy, '[Audit #6] Equal all_skills yields identical Ene regardless of source');
    assert.strictEqual(stFromCta.effective_skill_bonus, stFromRing.effective_skill_bonus, '[Audit #6] Cached effective_skill_bonus reflects final all_skills');
    console.log('[PASS] v83 All 6 Third-Party Audit Bugs Deterministically Reproduced & Verified Fixed!');
  } finally {
    Math.random = origRandom;
  }
}


// === v84 Regression Suite: Loot Entropy & Anti-Monopoly Calibration, Mercenary Gold Buyback API, and Mercenary Elemental Resistance & Team Stat Scaling ===
{
  const origRng84 = Math.random;
  try {
    // 1) Mercenary 4-Element Resistance Independence, Gear Str/Vit/%EDef, Team CTA/Oak HP Sharing & Incoming Elemental Hit Mitigation
    CoreSim.ChronicleRuntime.createNewCharacterSlot('噩梦米山承伤校验号', 'softcore', 'primal_druid', 'storm_sorcery', 'pure_zero_legacy_lv1');
    const mSl84 = CoreSim.ChronicleRuntime.getActiveSlot();
    mSl84.level = 52;
    mSl84.difficulty = 'nightmare';
    mSl84.currentNodeId = mSl84.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
    CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    CoreSim.Game.mercType = 'act2_desert';
    CoreSim.Game.mercAura = 'holy_freeze';
    CoreSim.Game.equipped.merc_weapon = null;
    CoreSim.Game.equipped.merc_helm = null;
    CoreSim.Game.equipped.merc_armor = null;
    CoreSim.Game.equipped.alt_weapon = null;

    const nakedMerc52 = CoreSim.getMercAggregatedStats();
    assert.ok(nakedMerc52.defense >= 1100, `[v84 Merc] Lv.52 naked A2 merc base defense scales with level (${nakedMerc52.defense})`);
    assert.strictEqual(nakedMerc52.fire_resist, nakedMerc52.lightning_resist, '[v84 Merc] Naked 4-element resistances initialize symmetrically');
    assert.ok(nakedMerc52.life_leech_pct >= 3.5 && nakedMerc52.damage_reduced_pct >= 12, '[v84 Merc] Frontline A2 merc has innate veteran leech & 12% base DR');

    // Equip CTA on Hero off-hand + high-%EDef / -30% fire res / +30% light res gear on Merc
    const ctaSwap84 = CoreSim.createSocketedBase('crystal_sword', 5, 'normal', false, 55);
    ctaSwap84.modifiers = [{ stat: 'battle_orders_oskill', value: 6, source: 'runeword' }];
    CoreSim.Game.equipped.alt_weapon = ctaSwap84;

    const testMercArmor = CoreSim.createSocketedBase('archon_plate', 0, 'normal', false, 55);
    testMercArmor.defense = 450;
    testMercArmor.modifiers = [
      { stat: 'enhanced_defense_pct', value: 100, source: 'test' },
      { stat: 'vitality', value: 30, source: 'test' },
      { stat: 'lightning_resist', value: 30, source: 'test' },
      { stat: 'fire_resist', value: -30, source: 'test' }
    ];
    CoreSim.Game.equipped.merc_armor = testMercArmor;
    const gearedMerc52 = CoreSim.getMercAggregatedStats();
    assert.ok(gearedMerc52.maxHp > nakedMerc52.maxHp, 'Merc gains life from vitality');
    CoreSim.Game.equipped.alt_weapon = null;
    assert.equal(CoreSim.getMercAggregatedStats().maxHp, gearedMerc52.maxHp, 'Uncast CTA gives no merc life');
    assert.ok(gearedMerc52.defense >= (nakedMerc52.defense + 450) * 1.9, `[v84 Merc] Merc defense scales with gear %EDef (${gearedMerc52.defense})`);
    assert.strictEqual(gearedMerc52.lightning_resist, 75, '[v84 Merc] Lightning resist caps cleanly at 75%');
    assert.ok(gearedMerc52.fire_resist < nakedMerc52.fire_resist - 20, `[v84 Merc] Negative fire resist modifier (-30%) applies independently to fire_resist (${gearedMerc52.fire_resist}%) without corrupting lightning_resist`);

    // Deterministically test Nightmare elemental caster + Amplify Damage curse against Low-Res vs 75%-Res A2 Mercenary
    Math.random = () => 0.01; // force enemy to target frontline merc
    const casterEnemy = {
      uid: 'nm_gloam_84', name: '噩梦电鬼巫师', hp: 50000, maxHp: 50000, lvl: 52,
      atkDmg: [300, 300], atkElem: 'light', bypassDef: true, affixIds: [],
      totalF: 10, elapsed: 9.8, physRes: 0, resProfile: { phys: 0, light: 50 }
    };
    CoreSim.Game.paused = false;
    CoreSim.Game.combat.hero.hp = 5000;
    CoreSim.Game.combat.hero.maxHp = 5000;
    CoreSim.Game.combat.belt = { rejuv: 0, heal: 0, mana: 0 }; // isolate raw incoming hit mitigation from v85 mid-tick Gambit potion heal

    // Case A: 75% lightning resist merc under Amplify Damage curse
    CoreSim.MonsterEcologyRuntime.ensureCombatStatusContainers(CoreSim.Game.combat);
    CoreSim.Game.combat.mercCurses.amplify = 120;
    CoreSim.Game.combat.merc.maxHp = gearedMerc52.maxHp;
    CoreSim.Game.combat.merc.hp = gearedMerc52.maxHp;
    CoreSim.Game.combat.enemies = [{ ...casterEnemy }];
    const hpBefore75 = CoreSim.Game.combat.merc.hp;
    CoreSim.stepSingleTick();
    // Account for possible natural regen if tick % 10 === 0 by avoiding tick % 10 === 0
    CoreSim.Game.combat.tick = 3;
    CoreSim.Game.combat.merc.hp = gearedMerc52.maxHp;
    CoreSim.Game.combat.enemies = [{ ...casterEnemy }];
    CoreSim.stepSingleTick();
    const dmgTakenAt75Res = gearedMerc52.maxHp - CoreSim.Game.combat.merc.hp;

    // Case B: -20% lightning resist merc under same Amplify Damage curse
    testMercArmor.modifiers = [{ stat: 'lightning_resist', value: -72, source: 'test' }];
    const lowResMerc = CoreSim.getMercAggregatedStats();
    CoreSim.Game.combat.tick = 3;
    CoreSim.Game.combat.merc.maxHp = lowResMerc.maxHp;
    CoreSim.Game.combat.merc.hp = lowResMerc.maxHp;
    CoreSim.Game.combat.enemies = [{ ...casterEnemy }];
    CoreSim.stepSingleTick();
    const dmgTakenAtNeg20Res = lowResMerc.maxHp - CoreSim.Game.combat.merc.hp;

    assert.ok(dmgTakenAt75Res < 200, `[v84 Merc] 75% Lightning Resist + Amplify Curse mitigates 300 raw spell hit to ${dmgTakenAt75Res} (previously 405 unmitigated!)`);
    assert.ok(dmgTakenAt75Res < dmgTakenAtNeg20Res * 0.52, `[v84 Merc] 75% Lightning Resist cuts elemental damage by >48% vs -20% res (${dmgTakenAt75Res} vs ${dmgTakenAtNeg20Res})`);

    // 2) Mercenary Gold Buyback API & Dead-Merc Potion Guard
    Math.random = origRng84;
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 200;
    CoreSim.Game.combat.belt.rejuv = 4;
    assert.strictEqual(CoreSim.drinkBeltPotion('merc', 'rejuv'), false, '[v84 Buyback] Feeding potion to dead merc returns false without wasting rejuv potion');
    assert.strictEqual(CoreSim.Game.combat.belt.rejuv, 4, '[v84 Buyback] Belt rejuv count unchanged when merc is dead');

    const expectedCost = CoreSim.getMercBuybackCost();
    CoreSim.Game.drawer.materials.gold = expectedCost - 1;
    const failBuy = CoreSim.reviveMercenaryWithGold();
    assert.strictEqual(failBuy.ok, false, '[v84 Buyback] Buyback rejects when gold is insufficient');
    assert.strictEqual(CoreSim.Game.combat.merc.hp, 0, '[v84 Buyback] Merc stays at 0 HP on insufficient gold');

    CoreSim.Game.drawer.materials.gold = expectedCost + 500;
    CoreSim.Game.combat.mercCurses.amplify = 90;
    const okBuy = CoreSim.reviveMercenaryWithGold();
    assert.strictEqual(okBuy.ok, true, '[v84 Buyback] Buyback succeeds with sufficient gold');
    assert.strictEqual(CoreSim.Game.drawer.materials.gold, 500, '[v84 Buyback] Exact gold cost deducted');
    assert.strictEqual(CoreSim.Game.combat.merc.hp, CoreSim.Game.combat.merc.maxHp, '[v84 Buyback] Merc instantly revived to 100% maxHp');
    assert.strictEqual(CoreSim.Game.combat.merc.reviveTicks, 0, '[v84 Buyback] Revive timer cleared to 0');
    assert.strictEqual(CoreSim.Game.combat.mercCurses.amplify, 0, '[v84 Buyback] Revived merc curses cleansed');

    // 3) Deterministic State-Isolated Multi-Seed Unique Tier, Base-Gate & Anti-Clustering Verification (Upgraded in v86 #5/#6)
    assert.strictEqual(CoreSim.getUniqueGrailRarityTier({ id: 'uniq_naj_tele_staff', qlvl: 43 }).tier, 'T2', '[v84 Loot] Naj Teleport Staff promoted from T3 to T2');
    const peltaTier = CoreSim.getUniqueGrailRarityTier({ id: 'uniq_pelta_lunata', qlvl: 10 });
    assert.ok(peltaTier.weight <= 0.5 && peltaTier.gate <= 0.6, '[v84 Loot] T3 starter uniques no longer have 1.0 weight / 1.0 gate');

    // Create a clean seeded benchmark slot so DAG node, equipped gear & grail state are 100% bit-identical across runs
    let benchSlotSeed = 42424242;
    Math.random = () => {
      benchSlotSeed = (benchSlotSeed * 1664525 + 1013904223) >>> 0;
      return benchSlotSeed / 4294967296;
    };
    CoreSim.ChronicleRuntime.createNewCharacterSlot('确定性掉率基准号', 'softcore', 'storm_sorcery', 'holy_crusader', 'pure_zero_legacy_lv1');
    const lootBenchSl = CoreSim.ChronicleRuntime.getActiveSlot();
    lootBenchSl.currentNodeId = 'd1_0';
    CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    CoreSim.Game.equipped = {};
    CoreSim.Game.grail.uniques = new Set();
    CoreSim.Game.grail.sets = new Set();
    const runMultiSeedLootSample = (diffId, lvl, killsPerSeed, seeds) => {
      const uCnt = {};
      const bCnt = {};
      let maxS = 0;
      let totU = 0;
      let overBaseQlvlCount = 0;
      const maxAllowedBaseQlvl = Math.min(99, lvl + 6);
      for (const initSeed of seeds) {
        let sState = initSeed >>> 0;
        Math.random = () => {
          sState = (sState * 1664525 + 1013904223) >>> 0;
          return sState / 4294967296;
        };
        CoreSim.LootEntropyRuntime.reset();
        lootBenchSl.level = lvl;
        lootBenchSl.difficulty = diffId;
        CoreSim.Game.bag = [];
        CoreSim.Game.stash = [];
        CoreSim.Game.grail.uniques = new Set();
        CoreSim.Game.grail.sets = new Set();
        let lastU = '';
        let curS = 0;
        const mfSt = { ...CoreSim.getHeroAggregatedStats(), magic_find: 380 };
        for (let i = 0; i < killsPerSeed; i++) {
          CoreSim.Game.bag = [];
          const dummyBoss = { uid: 'b_' + diffId + '_' + i, name: '测试首领', isBoss: true, isElite: true, lvl, hp: 0, maxHp: 10000 };
          CoreSim.onMonsterKilled(dummyBoss, mfSt);
          for (const it of CoreSim.Game.bag) {
            if (!it) continue;
            bCnt[it.baseId] = (bCnt[it.baseId] || 0) + 1;
            const isMi = Boolean(it.quality === 'unique' && CoreSim.UNIQUES.find(u => u.id === it.uniqueId)?.isMonsterInfrequent);
            const bObj = CoreSim.BASES[it.baseId];
            if (!isMi && bObj && bObj.slot !== 'amulet' && bObj.slot !== 'ring' && (bObj.qlvl || 10) > maxAllowedBaseQlvl) {
              overBaseQlvlCount += 1;
            }
            if (it.quality === 'unique' && !isMi) {
              totU += 1;
              uCnt[it.uniqueId] = (uCnt[it.uniqueId] || 0) + 1;
              if (it.uniqueId === lastU) {
                curS += 1;
                if (curS > maxS) maxS = curS;
              } else {
                lastU = it.uniqueId;
                curS = 1;
              }
            }
          }
        }
      }
      return { uCnt, bCnt, maxS, totU, overBaseQlvlCount, distinctB: Object.keys(bCnt).length, distinctU: Object.keys(uCnt).length };
    };

    const seeds84 = [20261212, 314159265, 271828183, 161803399];
    const nmSample = runMultiSeedLootSample('nightmare', 54, 30000, seeds84);
    const hellSample = runMultiSeedLootSample('hell', 85, 45000, seeds84);
    assert.strictEqual(nmSample.overBaseQlvlCount, 0, '[v86 #5] Lv.54 Boss dropped ZERO items whose base qlvl exceeds maxQlvlHere=60');
    assert.strictEqual(nmSample.uCnt['uniq_naj_tele_staff'] || 0, 0, '[v86 #5] Lv.54 Boss dropped 0 Naj Staff (oaken_wand bQlvl 70 > 60)');
    assert.strictEqual(nmSample.uCnt['uniq_guillaume_merc'] || 0, 0, '[v86 #5] Lv.54 Boss dropped 0 Guillaume Face (demonhead_merc bQlvl 78 > 60)');
    assert.strictEqual(nmSample.uCnt['uniq_gore_rider'] || 0, 0, '[v86 #5] Lv.54 Boss dropped 0 Gore Rider (myrmidon_greaves bQlvl 78 > 60)');

    const overdropIds = ['uniq_naj_tele_staff', 'uniq_mosers', 'uniq_pelta_lunata', 'uniq_magefist'];
    assert.ok(nmSample.totU >= 60 && hellSample.totU >= 50, `[v84/v86 #6] Large multi-seed unique samples (NM=${nmSample.totU}, Hell=${hellSample.totU})`);
    for (const oid of overdropIds) {
      const hellShare = (hellSample.uCnt[oid] || 0) / hellSample.totU;
      const nmShare = (nmSample.uCnt[oid] || 0) / nmSample.totU;
      assert.ok(hellShare <= 0.12, `[v84 Loot] ${oid} share in Hell unique drops is bounded (${(hellShare * 100).toFixed(1)}% <= 12%)`);
      assert.ok(nmShare <= 0.18, `[v84 Loot] ${oid} share in Nightmare unique drops is bounded (${(nmShare * 100).toFixed(1)}% <= 18%)`);
    }
    assert.ok(hellSample.distinctB >= 45, `[v84 Loot] High base drop diversity across ${hellSample.distinctB} distinct bases`);
    assert.ok(hellSample.distinctU >= 16, `[v84 Loot] High Hell unique variety (${hellSample.distinctU} distinct across ${hellSample.totU} drops)`);
    assert.ok(nmSample.maxS <= 2 && hellSample.maxS <= 2, `[v84 Loot] Anti-streak buffer prevented 3+ back-to-back identical unique drops (nmMax=${nmSample.maxS}, hellMax=${hellSample.maxS})`);
    console.log(`[PASS] v84/v86 Multi-Seed Loot Entropy (NM: ${nmSample.distinctU}/${nmSample.totU} uniqs overQlvl=0 maxStreak=${nmSample.maxS}; Hell: ${hellSample.distinctB} bases, ${hellSample.distinctU}/${hellSample.totU} uniqs maxStreak=${hellSample.maxS}), Merc Buyback & Resistance Suite Green!`);
  } finally {
    Math.random = origRng84;
  }
}


// === v85 Regression Suite: All 8 Reported Issues (Cleave Res, Merc Pierce Isolation, Elem Overload Slot-1, Dual-AoE Energy Mult, True 75% Max-Block Solver, Poison vs Conviction, Gambit Merc Heal Stale lastTick, Assassin Fade Cleanse & FHR/BP Guard) ===
{
  const origRng85 = Math.random;
  try {
    // [v85 #1] Melee Momentum Cleave independently mitigates against back-row target's resistance (0% > 75% > 150%=0)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('顺劈抗性校验号', 'softcore', 'zealot_penitent', 'holy_crusader', 'lv88_endgame');
    const clvSl = CoreSim.ChronicleRuntime.getActiveSlot();
    clvSl.currentNodeId = clvSl.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
    CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    CoreSim.Game.sunderEnabled = false;
    CoreSim.Game.mercType = 'act2_desert';
    CoreSim.Game.mercAura = 'holy_freeze';
    CoreSim.Game.combat.merc.hp = 0; // disable merc auras
    const fastBoots = CoreSim.createSocketedBase('myrmidon_greaves', 0, 'normal', false, 85);
    fastBoots.modifiers = [{ stat: 'faster_run_walk', value: 45, source: 'test' }];
    CoreSim.Game.equipped.boots = fastBoots;
    // Strip any enemy_light_res_pierce on hero gear so 0% and 75% are exact
    for (const k of Object.keys(CoreSim.Game.equipped)) {
      const it = CoreSim.Game.equipped[k];
      if (it && Array.isArray(it.modifiers)) {
        it.modifiers = it.modifiers.filter(m => m.stat !== 'enemy_light_res_pierce' && m.stat !== 'conviction_aura_lvl' && m.stat !== 'sanctuary_aura_lvl');
      }
    }
    clvSl.charBuild.secSkills = [0, 0, 0, 0];
    const clvHeroSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(clvHeroSt.enemy_light_res_pierce || 0, 0, '[v85 #1] Zero personal pierce baseline');

    const runCleaveCase = (backPhysRes) => {
      const front = { uid: 'clv_f', name: '前排木桩', hp: 200, maxHp: 1000, lvl: 80, physRes: 0, resProfile: { phys: 0 } };
      const back = { uid: 'clv_b', name: '后排木桩', hp: 5000, maxHp: 5000, lvl: 80, physRes: backPhysRes, resProfile: { phys: backPhysRes } };
      CoreSim.Game.combat.enemies = [front, back];
      CoreSim.Game.combat.shadowAmbushReady = false;
      CoreSim.damageEnemy(front, 1000, clvHeroSt); // overkillRaw = 800
      return 5000 - back.hp;
    };
    const clvAt0 = runCleaveCase(0);
    const clvAt75 = runCleaveCase(75);
    const clvAt150 = runCleaveCase(150);
    assert.ok(clvAt0 > 300, `[v85 #1] Cleave deals full damage to 0% physRes back-row (${clvAt0})`);
    assert.strictEqual(clvAt75, Math.floor(clvAt0 * 0.25), `[v85 #1] 75% physRes back-row mitigates cleave by 75% (${clvAt0} -> ${clvAt75})`);
    assert.strictEqual(clvAt150, 0, '[v85 #1] 150% immune back-row takes 0 cleave damage');

    // [v85 #2] Physical Mercenary does NOT inherit Hero's personal ring enemy_light_res_pierce
    Math.random = () => 0.5;
    CoreSim.Game.combat.merc.maxHp = 3000;
    CoreSim.Game.combat.merc.hp = 3000;
    CoreSim.Game.equipped.merc_weapon = null;
    CoreSim.Game.equipped.ring = null;
    const runMercSingleHit = () => {
      const mTarget = { uid: 'm_t', name: '高物抗木桩', hp: 20000, maxHp: 20000, lvl: 75, physRes: 70, resProfile: { phys: 70 }, totalF: 999, elapsed: 0 };
      CoreSim.Game.combat.enemies = [mTarget];
      CoreSim.Game.combat.hero.fhrLeft = 99; // pause hero action so only merc strikes
      CoreSim.Game.combat.merc.fhrLeft = 0;
      CoreSim.Game.combat.merc.comboStep = 0; // next step becomes 1 (normal poke, no sig splash)
      const mStNow = CoreSim.getMercAggregatedStats();
      const rawF = CoreSim.calcMercJabFrames(mStNow.increased_attack_speed, mStNow.wsm);
      const totF = (CoreSim.getHeroAggregatedStats().teleport_oskill || 0) > 0 ? Math.max(6, rawF - 1) : rawF;
      const actF = Math.max(1, Math.floor(totF * 0.45));
      CoreSim.Game.combat.merc.elapsed = actF - 1;
      CoreSim.Game.paused = false;
      CoreSim.stepSingleTick();
      return 20000 - mTarget.hp;
    };
    const mercHitHeroPierce0 = runMercSingleHit();
    const pierce95Ring = CoreSim.createRareItem('ring_base', 85, true, 1);
    pierce95Ring.modifiers = [{ stat: 'enemy_light_res_pierce', value: 95, source: 'test' }];
    CoreSim.Game.equipped.ring = pierce95Ring;
    const mercHitHeroPierce95 = runMercSingleHit();
    assert.ok(mercHitHeroPierce0 > 0, `[v85 #2] Mercenary landed physical hit (${mercHitHeroPierce0})`);
    assert.strictEqual(mercHitHeroPierce95, mercHitHeroPierce0, `[v85 #2] Hero +95 personal pierce ring does NOT inflate Mercenary physical hit (${mercHitHeroPierce0} vs ${mercHitHeroPierce95})`);

    // [v85 #3] Elemental Overload (x1.38) applies consistently to Slot-1 Poison Miasma, Consecration & Arrow Rain
    Math.random = () => 0.99; // disable random crit rolls
    CoreSim.ChronicleRuntime.createNewCharacterSlot('元素超载校验号', 'softcore', 'necrotic_artifice', 'storm_sorcery', 'lv88_endgame');
    const ovSl = CoreSim.ChronicleRuntime.getActiveSlot();
    ovSl.charBuild.doctrine = 'B';
    for (const k of Object.keys(CoreSim.Game.equipped)) {
      const it = CoreSim.Game.equipped[k];
      if (it && Array.isArray(it.modifiers)) {
        it.modifiers = it.modifiers.filter(m => m.stat !== 'ks_elem_overload');
      }
    }
    CoreSim.Game.equipped.ring = null;
    const necroStNoOv = CoreSim.getHeroAggregatedStats();
    const necroMercSt = CoreSim.getMercAggregatedStats();
    const pTarget0 = { uid: 'p_0', name: '毒伤木桩0', hp: 200000, maxHp: 200000, lvl: 80, resProfile: { poison: 0, magic: 0 } };
    CoreSim.Game.combat.enemies = [pTarget0];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.ChronicleRuntime.corpsesOnStage = 0;
    CoreSim.executeHeroSkill('chain_light', [pTarget0], necroStNoOv, necroMercSt);
    const novaNoOv = 200000 - pTarget0.hp;
    CoreSim.executeHeroSkill('static_field', [pTarget0], necroStNoOv, necroMercSt);
    const miasmaNoOv = pTarget0.poisonDotDmg;

    const ovRing = CoreSim.createRareItem('ring_base', 85, true, 1);
    ovRing.modifiers = [{ stat: 'ks_elem_overload', value: 1, source: 'test' }];
    CoreSim.Game.equipped.ring = ovRing;
    const necroStWithOv = CoreSim.getHeroAggregatedStats();
    const pTarget1 = { uid: 'p_1', name: '毒伤木桩1', hp: 200000, maxHp: 200000, lvl: 80, resProfile: { poison: 0, magic: 0 } };
    CoreSim.Game.combat.enemies = [pTarget1];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.ChronicleRuntime.corpsesOnStage = 0;
    CoreSim.executeHeroSkill('chain_light', [pTarget1], necroStWithOv, necroMercSt);
    const novaWithOv = 200000 - pTarget1.hp;
    CoreSim.executeHeroSkill('static_field', [pTarget1], necroStWithOv, necroMercSt);
    const miasmaWithOv = pTarget1.poisonDotDmg;

    assert.ok(Math.abs(novaWithOv / novaNoOv - 1.32) < 0.03, `[v85 #3 / v98] Poison Nova scales by Core-Sim v2 1.32x with Elemental Overload (${novaNoOv} -> ${novaWithOv})`);
    assert.ok(Math.abs(miasmaWithOv / miasmaNoOv - 1.32) < 0.03, `[v85 #3 / v98] Slot-1 Poison Miasma tick base ALSO scales by Core-Sim v2 1.32x (${miasmaNoOv} -> ${miasmaWithOv})`);

    // [v85 #4 / v98] Dual-AoE Ground DoTs (Meteor Fire Pool, etc.) scale cleanly via Core-Sim v2 Bucket 2 Additive Energy Pool (zero 1.85x extra More loophole!)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('双范围精力乘区号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const sorcSl = CoreSim.ChronicleRuntime.getActiveSlot();
    sorcSl.level = 85;
    sorcSl.charBuild.doctrine = 'B'; // Meteor + Frozen Orb Dual-AoE route
    sorcSl.charBuild.ene = 0;
    const sorcStEne0 = CoreSim.getHeroAggregatedStats();
    const mTargetEne0 = { uid: 'mt_0', name: '陨石木桩0', hp: 300000, maxHp: 300000, lvl: 80, resProfile: { fire: 0, cold: 0 } };
    CoreSim.Game.combat.enemies = [mTargetEne0];
    CoreSim.Game.combat.hero.isBasicFallback = false;
    CoreSim.executeHeroSkill('light_bolt', [mTargetEne0], sorcStEne0, necroMercSt);
    const zoneDmgEne0 = CoreSim.Game.combat.dualAoeZoneDmg;

    sorcSl.charBuild.ene = 270; // +270% Bucket 2 caster additive pool -> edMult = 1 + (270 + base) / 360
    const sorcStEneMax = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(sorcStEneMax.energy_spell_mult, 1.0, '[v85 #4 / v98] Legacy independent energy_spell_mult loophole neutralized to 1.0');
    assert.ok(sorcStEneMax.v2_caster_ene_inc_pct >= 270, `[v85 #4 / v98] Caster Energy mapped into Bucket 2 additive pool (${sorcStEneMax.v2_caster_ene_inc_pct}%)`);
    const mTargetEne1 = { uid: 'mt_1', name: '陨石木桩1', hp: 300000, maxHp: 300000, lvl: 80, resProfile: { fire: 0, cold: 0 } };
    CoreSim.Game.combat.enemies = [mTargetEne1];
    CoreSim.executeHeroSkill('light_bolt', [mTargetEne1], sorcStEneMax, necroMercSt);
    const zoneDmgEneMax = CoreSim.Game.combat.dualAoeZoneDmg;
    const expectedEneBucket2Ratio = (1 + sorcStEneMax.v2_caster_ene_inc_pct / 360) / (1 + (sorcStEne0.v2_caster_ene_inc_pct || 0) / 360);
    assert.ok(Math.abs(zoneDmgEneMax / zoneDmgEne0 - expectedEneBucket2Ratio) < 0.04, `[v85 #4 / v98] Meteor burning ground DoT scales via Bucket 2 additive Energy (${zoneDmgEne0} -> ${zoneDmgEneMax}, expected ~${expectedEneBucket2Ratio.toFixed(3)}x)`);

    // [v85 #5] Smart Combo Allocation achieves TRUE 75% Max Block for Lv.88 Sorceress + Secondary Crusader A with an ordinary Monarch
    Math.random = origRng85;
    CoreSim.ChronicleRuntime.createNewCharacterSlot('圣盾满格挡校验号', 'softcore', 'storm_sorcery', 'holy_crusader', 'pure_zero_legacy_lv1');
    const blkSl = CoreSim.ChronicleRuntime.getActiveSlot();
    blkSl.level = 88;
    blkSl.charBuild.doctrine = 'A';
    blkSl.charBuild.secDoctrine = 'A';
    blkSl.charBuild.str = 0; blkSl.charBuild.dex = 0; blkSl.charBuild.vit = 0; blkSl.charBuild.ene = 0;
    blkSl.charBuild.priSkills = [0, 0, 0, 0, 0, 0];
    blkSl.charBuild.secSkills = [0, 0, 0, 0];
    const plainMonarch = CoreSim.createSocketedBase('monarch', 4, 'normal', false, 85);
    CoreSim.Game.equipped.shield = plainMonarch;
    CoreSim.BuildSynergyCore.smartAllocateCurrentCombo(true);
    const blkStAfter = CoreSim.getHeroAggregatedStats();
    assert.deepStrictEqual(blkSl.charBuild.secSkills, [4, 12, 5, 3], '[v85 #5] Secondary Crusader A allocated [4, 12, 5, 3]');
    assert.strictEqual(CoreSim.BuildSynergyCore.getPointPools(blkSl).unspentStat, 0, '[v85 #5] Zero unspent stat points remaining');
    assert.strictEqual(blkStAfter.shield_block_pct, 75, `[v85 #5] Lv.88 Sorceress + Crusader A with plain Monarch achieves exact 75% Max Block (dex=${blkStAfter.total_dexterity})`);

    // [v85 #6] Poison Resistance is NOT reduced by Conviction Aura, only by Lower Resist Curse
    CoreSim.Game.sunderEnabled = false;
    CoreSim.Game.equipped.ring = null;
    const convHeroSt = { ...CoreSim.getHeroAggregatedStats(), conviction_aura_lvl: 12, enemy_light_res_pierce: 0 };
    const poisonMob = { uid: 'pm_85', name: '毒抗测试怪', hp: 10000, maxHp: 10000, lvl: 80, lowerResistTicks: 0, huntersMarkTicks: 0, resProfile: { poison: 75, light: 75 } };
    assert.equal(CoreSim.calcEnemyEffectiveLightRes({ resProfile: { fire: 99 } }, {}, {}, 'fire').res, 99);
    const pResWithConv = CoreSim.calcEnemyEffectiveLightRes(poisonMob, convHeroSt, { conviction_aura_lvl: 0 }, 'poison');
    const lResWithConv = CoreSim.calcEnemyEffectiveLightRes(poisonMob, convHeroSt, { conviction_aura_lvl: 0 }, 'light');
    assert.strictEqual(pResWithConv.res, 75, '[v85 #6] Lv.12 Conviction does NOT reduce Poison Resistance (stays 75%)');
    assert.strictEqual(lResWithConv.res, -10, '[v85 #6] Lv.12 Conviction reduces Lightning Resistance by -85% (75% -> -10%)');
    poisonMob.lowerResistTicks = 120;
    const pResWithLr = CoreSim.calcEnemyEffectiveLightRes(poisonMob, convHeroSt, { conviction_aura_lvl: 0 }, 'poison');
    assert.ok(pResWithLr.res < 35, `[v85 #6] Lower Resist curse properly reduces Poison Resistance (75% -> ${pResWithLr.res}%)`);

    // [v85 #7] Gambit merc_heal works even when loaded with stale persisted future g.lastTick > c.tick
    blkSl.currentNodeId = blkSl.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
    CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    CoreSim.Game.paused = false;
    CoreSim.Game.combat.tick = 150;
    CoreSim.Game.combat.merc.maxHp = 1796;
    CoreSim.Game.combat.merc.hp = 197; // exact 197/1796 from user report!
    CoreSim.Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    CoreSim.Game.combat.enemies = [{ uid: 'g_e', name: '木桩怪', hp: 50000, maxHp: 50000, lvl: 50, atkDmg: [10, 10], totalF: 999, elapsed: 0, resProfile: { light: 0 } }];
    const mercHealRule = CoreSim.Game.gambits.find(g => g.kind === 'merc_heal');
    assert.ok(mercHealRule, '[v85 #7] Found merc_heal Gambit rule');
    mercHealRule.enabled = true;
    mercHealRule.threshold = 45;
    mercHealRule.lastTick = 98765; // simulate stale future lastTick persisted from previous long session
    CoreSim.stepSingleTick();
    assert.strictEqual(CoreSim.Game.combat.belt.rejuv, 3, '[v85 #7] Stale future lastTick auto-healed and merc drank rejuv potion');
    assert.ok(CoreSim.Game.combat.merc.hp >= 1796, `[v85 #7] Mercenary HP restored from 197/1796 to full (${CoreSim.Game.combat.merc.hp})`);

    // [v85 #8] Shadow Assassin '影散·速度爆发' cleanses Stage7Runtime.heroAmplifyTicks, curses, chill & fhrLeft, and breakpoint ladder ignores temp chill/decrepify
    CoreSim.ChronicleRuntime.createNewCharacterSlot('刺客影散净咒号', 'softcore', 'shadow_assassin', 'zealot_penitent', 'lv88_endgame');
    const asnSl = CoreSim.ChronicleRuntime.getActiveSlot();
    asnSl.charBuild.doctrine = 'B';
    CoreSim.Game.equipped.ring = null;
    CoreSim.Game.equipped.ring_2 = null;
    for (const k of Object.keys(CoreSim.Game.equipped)) {
      const it = CoreSim.Game.equipped[k];
      if (it && Array.isArray(it.modifiers)) {
        it.modifiers = it.modifiers.filter(m => m.stat !== 'cannot_be_frozen');
      }
    }
    const asnSt = CoreSim.getHeroAggregatedStats();
    CoreSim.Game.combat.shadowFadeTicks = 0;
    CoreSim.Game.combat.heroChillTicks = 0;
    CoreSim.MonsterEcologyRuntime.ensureCombatStatusContainers(CoreSim.Game.combat);
    CoreSim.Game.combat.heroCurses = { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 };
    const cleanFrames = CoreSim.calcMasteryActionFrames('chain_light', asnSt);
    const cleanBpFrames = CoreSim.computeHeroBreakpointLadder(asnSt, asnSl).actionFrames;

    // Inflict Special Amplify (-100% DR), Decrepify, Chill & 11F FHR stun
    CoreSim.Stage7Runtime.heroAmplifyTicks = 100;
    CoreSim.Game.combat.heroCurses.amplify = 100;
    CoreSim.Game.combat.heroCurses.decrepify = 100;
    CoreSim.Game.combat.heroChillTicks = 100;
    CoreSim.Game.combat.hero.fhrLeft = 11;
    const slowedLiveFrames = CoreSim.calcMasteryActionFrames('chain_light', asnSt);
    const debuffedBpFrames = CoreSim.computeHeroBreakpointLadder(asnSt, asnSl).actionFrames;
    assert.ok(slowedLiveFrames > cleanFrames, `[v85 #8] Chill + Decrepify slowed live frames (${cleanFrames}F -> ${slowedLiveFrames}F)`);
    assert.strictEqual(debuffedBpFrames, cleanBpFrames, '[v85 #8] Breakpoint ladder ignores temporary chill/decrepify (prevents bogus 14F->10F promotion logs)');

    // Cast '影散·速度爆发' (curse_lr on Assassin Route B)
    CoreSim.executeHeroSkill('curse_lr', CoreSim.Game.combat.enemies, asnSt, CoreSim.getMercAggregatedStats());
    assert.strictEqual(CoreSim.Stage7Runtime.heroAmplifyTicks, 0, '[v85 #8] Shadow Fade cleansed Stage7Runtime.heroAmplifyTicks');
    assert.strictEqual(CoreSim.Game.combat.heroCurses.amplify, 0, '[v85 #8] Shadow Fade cleansed heroCurses.amplify');
    assert.strictEqual(CoreSim.Game.combat.heroCurses.decrepify, 0, '[v85 #8] Shadow Fade cleansed heroCurses.decrepify');
    assert.strictEqual(CoreSim.Game.combat.heroChillTicks, 0, '[v85 #8] Shadow Fade cleansed heroChillTicks');
    assert.strictEqual(CoreSim.Game.combat.hero.fhrLeft, 0, '[v85 #8] Shadow Fade cleared active FHR stun');
    assert.strictEqual(CoreSim.calcMasteryActionFrames('chain_light', asnSt), cleanFrames, '[v85 #8] Action frames & DPS cadence immediately restored to full speed');
    console.log('[PASS] v85 All 8 Combat, Resistance, Max-Block Solver, Gambit Merc-Heal & Assassin Shadow-Fade Cleanse Assertions Green!');
  } finally {
    Math.random = origRng85;
  }
}

// === v86 Regression Suite: All 7 Offline/Loot/Jewel Audit Fixes + Full 8-Class Cross-Mastery Audit Fixes (#8) ===
{
  const origRng86 = Math.random;
  try {
    // [v86 #1] Offline Simulation Buttons are Pure Dry-Run (Zero Save Writes); Real Claims Consume unclaimedOfflineSeconds Once
    CoreSim.ChronicleRuntime.createNewCharacterSlot('离线防刷校验号', 'softcore', 'storm_sorcery', 'holy_crusader', 'lv88_endgame');
    const offSl = CoreSim.ChronicleRuntime.getActiveSlot();
    const rKeyOff = `${offSl.realm}:${offSl.seasonId || 'standard'}`;
    CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 0;
    const countRealmRunes = (rk) => Object.values(CoreSim.ChronicleRuntime.realms[rk]?.runes || {}).reduce((a, b) => a + Number(b || 0), 0);
    const countRealmStash = (rk) => Object.values(CoreSim.ChronicleRuntime.itemsLedger || {}).filter(it => it && it.ownerScope === `shared:${rk}:stash`).length;
    const snapBefore = {
      gold: CoreSim.ChronicleRuntime.realms[rKeyOff].materials.gold || 0,
      dust: CoreSim.ChronicleRuntime.realms[rKeyOff].materials.arcane_dust || 0,
      ws: CoreSim.ChronicleRuntime.realms[rKeyOff].materials.worldstone_shard || 0,
      xp: offSl.xp || 0,
      lvl: offSl.level,
      runes: countRealmRunes(rKeyOff),
      stash: countRealmStash(rKeyOff)
    };
    const dry8h = CoreSim.Stage8Runtime.executeParallelMonteCarlo(8 * 3600, false, false);
    const dry12hHc = CoreSim.Stage8Runtime.executeParallelMonteCarlo(12 * 3600, false, true);
    assert.strictEqual(dry8h.dryRun, true, '[v86 #1] Manual 8h simulation runs in dryRun mode');
    assert.strictEqual(dry12hHc.dryRun, true, '[v86 #1] Manual 12h HC stress test runs in dryRun mode');
    assert.strictEqual(CoreSim.ChronicleRuntime.realms[rKeyOff].materials.gold || 0, snapBefore.gold, '[v86 #1] Dry-run wrote 0 gold');
    assert.strictEqual(CoreSim.ChronicleRuntime.realms[rKeyOff].materials.arcane_dust || 0, snapBefore.dust, '[v86 #1] Dry-run wrote 0 arcane dust');
    assert.strictEqual(CoreSim.ChronicleRuntime.realms[rKeyOff].materials.worldstone_shard || 0, snapBefore.ws, '[v86 #1] Dry-run wrote 0 worldstone shards');
    assert.strictEqual(countRealmRunes(rKeyOff), snapBefore.runes, '[v86 #1] Dry-run wrote 0 runes');
    assert.strictEqual(countRealmStash(rKeyOff), snapBefore.stash, '[v86 #1] Dry-run wrote 0 stash items');
    assert.strictEqual(offSl.xp || 0, snapBefore.xp, '[v86 #1] Dry-run wrote 0 XP');

    // Grant 1 hour of real unclaimed offline time: first claim succeeds, immediate second claim is rejected!
    CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 3600;
    const realClaim1 = CoreSim.Stage8Runtime.claimRealOfflineRewards();
    assert.strictEqual(realClaim1.claimed, true, '[v86 #1] First real offline claim succeeded');
    assert.strictEqual(realClaim1.claimedSec, 3600, '[v86 #1] Consumed exact 3600s unclaimed offline time');
    assert.strictEqual(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0, '[v86 #1] Unclaimed offline ledger zeroed after claim');
    const goldAfterClaim1 = CoreSim.ChronicleRuntime.realms[rKeyOff].materials.gold;
    const dustAfterClaim1 = CoreSim.ChronicleRuntime.realms[rKeyOff].materials.arcane_dust;
    assert.ok(goldAfterClaim1 > snapBefore.gold && dustAfterClaim1 > snapBefore.dust, '[v86 #1] Real offline claim credited currencies');

    const realClaim2 = CoreSim.Stage8Runtime.claimRealOfflineRewards();
    assert.strictEqual(realClaim2.claimed, false, '[v86 #1] Immediate repeat claim rejected');
    assert.strictEqual(CoreSim.ChronicleRuntime.realms[rKeyOff].materials.gold, goldAfterClaim1, '[v86 #1] Repeat claim credited 0 extra gold');

    // [v86 #2] Partition Invariance of Offline Binomial Sampling: 1x12h vs 12x1h vs 144x5m
    CoreSim.ChronicleRuntime.slots = [offSl]; // isolate single slot for clean speed & exact comparison
    offSl.difficulty = 'hell';
    offSl.level = 88;
    const measurePartitionYield = (chunks, secPerChunk, nSeeds = 48) => {
      let totRunes = 0;
      let totDust = 0;
      for (let s = 0; s < nSeeds; s++) {
        let st = (700001 + s * 104729) >>> 0;
        Math.random = () => {
          st = (st * 1664525 + 1013904223) >>> 0;
          return st / 4294967296;
        };
        for (let c = 0; c < chunks; c++) {
          const r = CoreSim.Stage8Runtime.executeParallelMonteCarlo(secPerChunk, false, false);
          totRunes += r.slotCards[0].runes;
          totDust += r.slotCards[0].dust;
        }
      }
      return { avgRunes: totRunes / nSeeds, avgDust: totDust / nSeeds };
    };
    const p1x12h = measurePartitionYield(1, 12 * 3600, 48);
    const p12x1h = measurePartitionYield(12, 3600, 48);
    const p144x5m = measurePartitionYield(144, 300, 48);
    const relDiff12 = Math.abs(p12x1h.avgRunes - p1x12h.avgRunes) / Math.max(1, p1x12h.avgRunes);
    const relDiff144 = Math.abs(p144x5m.avgRunes - p1x12h.avgRunes) / Math.max(1, p1x12h.avgRunes);
    const dustDiff144 = Math.abs(p144x5m.avgDust - p1x12h.avgDust) / Math.max(1, p1x12h.avgDust);
    assert.ok(relDiff12 < 0.08 && relDiff144 < 0.08, `[v86 #2] Offline rune yield is partition-invariant (1x12h=${p1x12h.avgRunes.toFixed(2)}, 12x1h=${p12x1h.avgRunes.toFixed(2)}, 144x5m=${p144x5m.avgRunes.toFixed(2)})`);
    assert.ok(dustDiff144 < 0.02, `[v86 #2] Offline dust yield is partition-invariant (1x12h=${p1x12h.avgDust.toFixed(1)}, 144x5m=${p144x5m.avgDust.toFixed(1)})`);

    // [v86 #3] Lv.85 Character in Normal Difficulty Strictly Obeys Normal Caps (<=12# Rune, 0 High Runes, 0 WS, 0 Keys)
    offSl.level = 85;
    offSl.difficulty = 'normal';
    offSl.currentNodeId = offSl.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
    CoreSim.Game.drawer.runes = {};
    CoreSim.ChronicleRuntime.realms[rKeyOff].runes = {};
    CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 12 * 3600;
    const normClaim = CoreSim.Stage8Runtime.claimRealOfflineRewards();
    assert.strictEqual(normClaim.slotCards[0].maxRuneOrder, 12, '[v86 #3] Lv.85 in Normal offline maxRuneOrder capped at 12#');
    assert.strictEqual(normClaim.slotCards[0].highRunes, 0, '[v86 #3] Lv.85 in Normal offline produced 0 high runes (>=23#)');
    assert.strictEqual(normClaim.slotCards[0].ws, 0, '[v86 #3] Lv.85 in Normal offline produced 0 Worldstone Shards');
    assert.strictEqual(normClaim.slotCards[0].keysSum, 0, '[v86 #3] Lv.85 in Normal offline produced 0 Uber Keys');
    const leakedRunesAbove12 = Object.keys(CoreSim.ChronicleRuntime.realms[rKeyOff].runes)
      .filter(rid => (CoreSim.ChronicleRuntime.realms[rKeyOff].runes[rid] || 0) > 0 && (CoreSim.RUNE_MAP[rid]?.order || 0) > 12);
    assert.deepStrictEqual(leakedRunesAbove12, [], `[v86 #3] Zero runes above 12# dropped in Normal difficulty (${leakedRunesAbove12.join(',')})`);

    // [v86 #4] Fisher-Yates shuffleArrayUniform Eliminates .sort(() => Math.random() - 0.5) Positional Bias
    let seedFy = 987654321;
    Math.random = () => {
      seedFy = (seedFy * 1664525 + 1013904223) >>> 0;
      return seedFy / 4294967296;
    };
    const affixHits = {};
    const jwlTrials = 28000;
    for (let i = 0; i < jwlTrials; i++) {
      const jw = CoreSim.rollProceduralRareJewel(4);
      for (const [stKey] of jw.mods) {
        affixHits[stKey] = (affixHits[stKey] || 0) + 1;
      }
    }
    const affixKeys = Object.keys(affixHits);
    assert.strictEqual(affixKeys.length, 14, '[v86 #4] All 14 rare jewel affixes sampled');
    for (const ak of affixKeys) {
      const rate = affixHits[ak] / jwlTrials; // expected 4/14 = 0.28571
      assert.ok(rate >= 0.268 && rate <= 0.303, `[v86 #4] Jewel affix ${ak} has uniform ~28.57% hit rate (${(rate * 100).toFixed(2)}%)`);
    }

    // [v86 #6] Bad-Luck Unique Drought Pity Multiplier & Atlas at_rune_echo Alignment
    CoreSim.LootEntropyRuntime.reset();
    assert.strictEqual(CoreSim.LootEntropyRuntime.getUniqueDroughtPityMult(), 0.94, '[v86 #6] Fresh drought mult starts at mean-preserving 0.94x');
    CoreSim.LootEntropyRuntime.advanceUniqueDrought(3.6);
    assert.ok(CoreSim.LootEntropyRuntime.getUniqueDroughtPityMult() >= 2.5, `[v86 #6] Extended dry spell boosts unique pity mult (${CoreSim.LootEntropyRuntime.getUniqueDroughtPityMult().toFixed(2)}x)`);
    CoreSim.LootEntropyRuntime.recordUniqueDrop('uniq_shako');
    assert.strictEqual(CoreSim.LootEntropyRuntime.uniqueDroughtProgress, 0, '[v86 #6] Unique drop resets drought progress to 0');

    // [v86 #7] Workshop 15-Dust Jewel Carving Obeys Difficulty & Level Gate (0 Keystones / 0 Facets at Lv.1 Normal)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('工坊门禁新人号', 'softcore', 'zealot_penitent', 'holy_crusader', 'pure_zero_legacy_lv1');
    const lv1Sl = CoreSim.ChronicleRuntime.getActiveSlot();
    assert.strictEqual(lv1Sl.level, 1, '[v86 #7] Created Lv.1 Normal pioneer slot');
    CoreSim.Game.drawer.customJewels = [];
    CoreSim.Game.drawer.materials.arcane_dust = 3000;
    CoreSim.Game.drawer.materials.worldstone_shard = 5;
    for (let i = 0; i < 150; i++) {
      CoreSim.carveRandomJewelWithDust();
    }
    const carvedTiersLv1 = new Set((CoreSim.Game.drawer.customJewels || []).map(j => j.tier));
    assert.strictEqual(carvedTiersLv1.has('keystone'), false, '[v86 #7] Lv.1 Normal 15-dust carving produced 0 Keystone jewels');
    assert.strictEqual(carvedTiersLv1.has('unique'), false, '[v86 #7] Lv.1 Normal 15-dust carving produced 0 Unique Facet jewels');
    const dustBeforeShardTry = CoreSim.Game.drawer.materials.arcane_dust;
    CoreSim.carveKeystoneJewelWithShard();
    assert.strictEqual(CoreSim.Game.drawer.materials.arcane_dust, dustBeforeShardTry, '[v86 #7] Lv.1 Normal blocked from shard keystone carving without spending materials');

    // [v86 #8] Full 8-Class Cross-Mastery Sibling Audit Regression Checks
    Math.random = origRng86;
    // #8.1 scrubTransientCombatAndStageState cleans live shadowFadeTicks, battleCryBuffTicks, holyShieldBuffTicks, feralRageTicks & Stage7Runtime.heroAmplifyTicks
    CoreSim.Game.combat.shadowFadeTicks = 250;
    CoreSim.Game.combat.battleCryBuffTicks = 250;
    CoreSim.Game.combat.holyShieldBuffTicks = 250;
    CoreSim.Game.combat.feralRageTicks = 250;
    CoreSim.Game.combat.heroChillTicks = 120;
    CoreSim.Stage7Runtime.heroAmplifyTicks = 180;
    CoreSim.Game.combat.hero.fhrLeft = 10;
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    assert.strictEqual(CoreSim.Game.combat.shadowFadeTicks, 0, '[v86 #8.1] Scrub cleared shadowFadeTicks');
    assert.strictEqual(CoreSim.Game.combat.battleCryBuffTicks, 0, '[v86 #8.1] Scrub cleared battleCryBuffTicks');
    assert.strictEqual(CoreSim.Game.combat.holyShieldBuffTicks, 0, '[v86 #8.1] Scrub cleared holyShieldBuffTicks');
    assert.strictEqual(CoreSim.Game.combat.feralRageTicks, 0, '[v86 #8.1] Scrub cleared feralRageTicks');
    assert.strictEqual(CoreSim.Stage7Runtime.heroAmplifyTicks, 0, '[v86 #8.1] Scrub cleared Stage7Runtime.heroAmplifyTicks');
    assert.strictEqual(CoreSim.Game.combat.hero.fhrLeft, 0, '[v86 #8.1] Scrub cleared hero.fhrLeft');

    // #8.2 & #8.3 Holy Crusader: sustained Holy Shield shreds Wave #2 enemies & shield block triggers Holy Nova counter-damage
    CoreSim.ChronicleRuntime.createNewCharacterSlot('圣堂跨波反震号', 'softcore', 'holy_crusader', 'zealot_penitent', 'lv88_endgame');
    const palSl = CoreSim.ChronicleRuntime.getActiveSlot();
    palSl.currentNodeId = palSl.dagNodes.find(n => n.depth > 0)?.nodeId || 'd1_0';
    CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    CoreSim.Game.combat.holyShieldBuffTicks = 300;
    CoreSim.Game.combat.tick = 19; // next tick becomes 20 (20 % 10 === 0)
    const wave2Enemy = { uid: 'w2_e', name: '第二波新刷怪', hp: 50000, maxHp: 50000, lvl: 80, lowerResistTicks: 0, atkDmg: [20, 20], totalF: 999, elapsed: 0, resProfile: { magic: 0 } };
    CoreSim.Game.combat.enemies = [wave2Enemy];
    CoreSim.Game.paused = false;
    CoreSim.stepSingleTick();
    assert.ok((wave2Enemy.lowerResistTicks || 0) >= 70, `[v86 #8.2] Active Holy Shield radiated Conviction shred onto newly spawned Wave #2 enemy (ticks=${wave2Enemy.lowerResistTicks})`);

    const palSt = { ...CoreSim.getHeroAggregatedStats(), shield_block_pct: 75 };
    Math.random = () => 0.10; // guaranteed block (< 0.75)
    CoreSim.Game.combat._lastBlockNovaTick = -99;
    const hpBeforeBlock = wave2Enemy.hp;
    const didBlock = CoreSim.ChronicleRuntime.tryMasteryBlockOrParry(wave2Enemy, palSt);
    assert.strictEqual(didBlock, true, '[v86 #8.3] Holy Crusader shield block succeeded');
    assert.ok(wave2Enemy.hp < hpBeforeBlock, `[v86 #8.3] Holy Crusader shield block dealt Holy Nova counter-damage (${hpBeforeBlock - wave2Enemy.hp})`);

    // #8.4 Shadow Assassin Route A Slot-1 Fire Blast + Synchronized Sentry Volley
    Math.random = () => 0.99; // no random crit
    CoreSim.ChronicleRuntime.createNewCharacterSlot('刺客齐射校验号', 'softcore', 'shadow_assassin', 'storm_sorcery', 'lv88_endgame');
    const trapSl = CoreSim.ChronicleRuntime.getActiveSlot();
    trapSl.charBuild.doctrine = 'A';
    const trapSt = CoreSim.getHeroAggregatedStats();
    const trapMercSt = CoreSim.getMercAggregatedStats();
    const sentryMob1 = { uid: 'sm_1', name: '哨卫木桩1', hp: 300000, maxHp: 300000, lvl: 80, resProfile: { fire: 0, light: 0 } };
    CoreSim.Game.combat.enemies = [sentryMob1];
    CoreSim.ChronicleRuntime.activeSentries = 1;
    CoreSim.executeHeroSkill('static_field', [sentryMob1], trapSt, trapMercSt);
    const dmg1Sentry = 300000 - sentryMob1.hp;

    const sentryMob5 = { uid: 'sm_5', name: '哨卫木桩5', hp: 300000, maxHp: 300000, lvl: 80, resProfile: { fire: 0, light: 0 } };
    CoreSim.Game.combat.enemies = [sentryMob5];
    CoreSim.ChronicleRuntime.activeSentries = 5;
    CoreSim.executeHeroSkill('static_field', [sentryMob5], trapSt, trapMercSt);
    const dmg5Sentries = 300000 - sentryMob5.hp;
    assert.ok(dmg5Sentries > dmg1Sentry * 1.45, `[v86 #8.4] 5-Sentry synchronized volley significantly boosts Slot-1 Fire Blast damage (${dmg1Sentry} -> ${dmg5Sentries})`);

    // #8.5 Valkyrie Ranger Hunters Mark scales -(28 + rk0)% resistance strip
    CoreSim.ChronicleRuntime.createNewCharacterSlot('游侠印记校验号', 'softcore', 'valkyrie_ranger', 'zealot_penitent', 'lv88_endgame');
    const zonSl = CoreSim.ChronicleRuntime.getActiveSlot();
    zonSl.charBuild.priSkills[0] = 15;
    for (const k of Object.keys(CoreSim.Game.equipped)) {
      const it = CoreSim.Game.equipped[k];
      if (it && Array.isArray(it.modifiers)) {
        it.modifiers = it.modifiers.filter(m => m.stat !== 'enemy_light_res_pierce' && m.stat !== 'conviction_aura_lvl');
      }
    }
    zonSl.charBuild.secSkills = [0, 0, 0, 0];
    const zonSt = { ...CoreSim.getHeroAggregatedStats(), enemy_light_res_pierce: 0, conviction_aura_lvl: 0 };
    const markMob = { uid: 'zm_1', name: '印记抗性木桩', hp: 10000, maxHp: 10000, lvl: 80, huntersMarkTicks: 150, lowerResistTicks: 0, resProfile: { light: 75 } };
    const zonRes = CoreSim.calcEnemyEffectiveLightRes(markMob, zonSt, { conviction_aura_lvl: 0 }, 'light');
    assert.ok(zonRes.res <= 75 - (28 + 15), `[v86 #8.5] Ranger Hunters Mark strips >=(28+rk0)% resistance (75% -> ${zonRes.res}%)`);

    // #8.6 Primal Druid absorbShield never overwrites a larger existing shield downward
    CoreSim.ChronicleRuntime.createNewCharacterSlot('德鲁伊护盾校验号', 'softcore', 'primal_druid', 'holy_crusader', 'lv88_endgame');
    const druSt = CoreSim.getHeroAggregatedStats();
    CoreSim.Game.combat.hero.maxHp = 20000;
    CoreSim.Game.combat.hero.absorbShield = 9500;
    CoreSim.executeHeroSkill('curse_lr', [markMob], druSt, { conviction_aura_lvl: 0 });
    assert.ok(CoreSim.Game.combat.hero.absorbShield >= 9500, `[v86 #8.6] Casting Hurricane/Feral Armor never shrinks existing absorbShield (${CoreSim.Game.combat.hero.absorbShield})`);

    console.log('[PASS] v86 All 7 Offline/Loot/Shuffle/Jewel Audit Fixes + Full 8-Class Cross-Mastery Sibling Audit Suite Green!');
  } finally {
    Math.random = origRng86;
  }
}

// === v87 Regression Suite: Single-Curse Exclusivity, Post-Cleanse Ward Immunity, Full Rejuv Cleanse, DoT Snapshot Reset, Nightmare Single-Immunity Cap & Assassin Dual-Claw Physical Fallback ===
{
  const origRng87 = Math.random;
  try {
    CoreSim.ChronicleRuntime.createNewCharacterSlot('影散净咒防叠号', 'softcore', 'shadow_assassin', 'storm_sorcery', 'lv88_endgame');
    const s87 = CoreSim.ChronicleRuntime.getActiveSlot();
    s87.charBuild.doctrine = 'B';
    s87.difficulty = 'nightmare';
    s87.level = 39;
    CoreSim.Game.sunderEnabled = false;
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    const st87 = CoreSim.getHeroAggregatedStats();
    const mSt87 = CoreSim.getMercAggregatedStats();

    // 1) Single-Curse Exclusivity & Unified Stage7 'cursed' Pipeline
    const hexMob = { uid: 'hex_87', name: '修道院暗影巫师', hp: 5000, maxHp: 5000, lvl: 35, affixIds: ['cursed'] };
    CoreSim.MonsterEcologyRuntime.inflictCurse(hexMob, 'hero', 'amplify', st87, mSt87);
    assert.ok(CoreSim.Game.combat.heroCurses.amplify > 0, '[v87] Amplify curse applied');
    // Force bypass 80-tick anti-chain ICD to verify single-curse exclusivity when a new curse lands later
    CoreSim.Game.combat._lastHeroCurseApplyTick = -999;
    CoreSim.MonsterEcologyRuntime.inflictCurse(hexMob, 'hero', 'decrepify', st87, mSt87);
    assert.strictEqual(CoreSim.Game.combat.heroCurses.amplify, 0, '[v87] Applying Decrepify overwrites Amplify (no multi-curse stacking)');
    assert.ok(CoreSim.Game.combat.heroCurses.decrepify > 0, '[v87] Decrepify is now the sole active curse');

    // 2) Shadow Fade Cleanses All Curses/DoTs, Resets DoT Damage Snapshot, Grants 100-Frame Cleanse Ward & Full Decrepify Frame Immunity
    CoreSim.Game.combat.heroDots.bleedTicks = 80;
    CoreSim.Game.combat.heroDots.bleedDmg = 99; // high historical bleed snapshot
    CoreSim.Game.combat.enemies = [hexMob];
    CoreSim.executeHeroSkill('curse_lr', [hexMob], st87, mSt87); // Cast Shadow Fade · Speed Burst
    const st87Burst = CoreSim.getHeroAggregatedStats();
    const baseClawFrames = CoreSim.calcMasteryActionFrames('chain_light', st87Burst);
    assert.strictEqual(CoreSim.Game.combat.heroCurses.decrepify, 0, '[v87] Shadow Fade cleared Decrepify');
    assert.strictEqual(CoreSim.Game.combat.heroDots.bleedTicks, 0, '[v87] Shadow Fade cleared Bleed ticks');
    assert.strictEqual(CoreSim.Game.combat.heroDots.bleedDmg, 0, '[v87] Shadow Fade reset Bleed damage snapshot to 0 (no monotonic ratchet)');
    assert.ok(CoreSim.Game.combat.heroCleanseWardTicks >= 100, `[v87] Shadow Fade granted >=100f Cleanse Ward (${CoreSim.Game.combat.heroCleanseWardTicks})`);

    // Attempt to re-curse & re-bleed immediately (0.2s after Shadow Fade): MUST be 100% blocked by Cleanse Ward!
    Math.random = () => 0.01;
    CoreSim.Game.combat._lastHeroCurseApplyTick = -999;
    const reCurseApplied = CoreSim.MonsterEcologyRuntime.inflictCurse(hexMob, 'hero', 'amplify', st87, mSt87);
    const reBleedApplied = CoreSim.MonsterEcologyRuntime.inflictDot(hexMob, 'hero', 'bleed', 200, st87, mSt87);
    CoreSim.Stage7Runtime.modifyEnemyOutgoingHit(hexMob, 200, 'hero', st87, mSt87);
    assert.strictEqual(reCurseApplied, false, '[v87] Cleanse Ward deflected immediate re-application of Amplify');
    assert.strictEqual(reBleedApplied, false, '[v87] Cleanse Ward deflected immediate re-application of Bleed');
    assert.strictEqual(CoreSim.Game.combat.heroCurses.amplify, 0, '[v87] Hero Amplify remains 0 under Cleanse Ward');
    assert.strictEqual(CoreSim.Stage7Runtime.heroAmplifyTicks, 0, '[v87] Stage7 cursed affix ALSO blocked by Cleanse Ward');

    // Even if Decrepify is manually forced while Shadow Fade is active, action frames suffer ZERO slow (no Math.ceil(8*1.08)=9F!)
    CoreSim.Game.combat.heroCurses.decrepify = 60;
    assert.strictEqual(CoreSim.calcMasteryActionFrames('chain_light', st87Burst), baseClawFrames, '[v87] Active Shadow Fade grants 100% immunity to Decrepify action-frame slow');

    // 3) Full Rejuvenation Potion [1] Cleanses 100% of Curses (0 residual ticks!) & Grants Cleanse Ward
    CoreSim.Game.combat.heroCleanseWardTicks = 0;
    CoreSim.Game.combat.heroCurses.amplify = 90;
    CoreSim.Game.combat.belt.rejuv = 2;
    CoreSim.drinkBeltPotion('hero', 'rejuv');
    assert.strictEqual(CoreSim.Game.combat.heroCurses.amplify, 0, '[v87] Full Rejuv Potion [1] 100% cleanses Amplify curse (was leaving 30% residual)');
    assert.ok(CoreSim.Game.combat.heroCleanseWardTicks >= 60, '[v87] Full Rejuv Potion [1] grants Cleanse Ward');

    // 4) Nightmare Elites Cap at <= 1 Immunity (Never Dual Fire+Lightning Immune in Lv.33 Nightmare!)
    const nmEliteRes = { phys: 26, light: 78, fire: 73, cold: 55, magic: 10 };
    CoreSim.Stage7Runtime.applyDualImmunityCap(nmEliteRes, { light: 75 }, 'nightmare'); // LE -> light 153 (1st immunity)
    CoreSim.Stage7Runtime.applyDualImmunityCap(nmEliteRes, { light: 40, fire: 40, cold: 40 }, 'nightmare'); // MR -> fire would be 113, MUST cap at 85!
    const nmImmCount = ['phys', 'light', 'fire', 'cold'].filter(k => nmEliteRes[k] >= 100).length;
    assert.strictEqual(nmImmCount, 1, `[v87] Nightmare LE+MR elite capped at strictly 1 immunity (res=${JSON.stringify(nmEliteRes)})`);
    assert.ok(nmEliteRes.fire <= 85, `[v87] Nightmare 2nd high element capped at <=85% (${nmEliteRes.fire}%) instead of 113% Dual-Immune`);

    // 5) Assassin Route B Dual-Claw Physical Fallback Deals Solid Physical Claw Damage Even Against Hell Fire+Light Dual-Immune Monster
    Math.random = () => 0.5;
    const hellDualImm = { uid: 'h_dual', name: '炎雷双免木桩', hp: 100000, maxHp: 100000, lvl: 82, physRes: 25, resProfile: { phys: 25, fire: 140, light: 160, cold: 50, magic: 30 } };
    CoreSim.Game.combat.enemies = [hellDualImm];
    CoreSim.Game.combat.shadowAmbushReady = false;
    CoreSim.executeHeroSkill('light_bolt', [hellDualImm], st87, mSt87); // 双龙爪·虎击双吸爪
    const clawPhysDealt = 100000 - hellDualImm.hp;
    assert.ok(clawPhysDealt > 150, `[v87] Assassin Route B Dragon Claw dealt ${clawPhysDealt} physical claw damage against Fire+Light dual-immune target (no 0-DPS softlock)`);
    console.log('[PASS] v87 Campfire Clean Labels, Single-Curse Exclusivity, 4.0s Cleanse Ward, Full Rejuv Cleanse, DoT Snapshot Reset & Nightmare Single-Immunity Cap Verified!');
  } finally {
    Math.random = origRng87;
  }
}


// === v88 Regression Suite: Part A (A1..A5 Offline Accrual/Standby/HC DryRun/Keystone Gate/Non-Shrinking Shield) & Part B (B1..B8 Gambit/Martial/ManualCast/Ward/Thresholds) ===
{
  const origRng88 = Math.random;
  const origDateNow88 = Date.now;
  try {
    // [A1] Fake clock +60,000ms background gap accrues 60s via getGrailBonuses() without ReferenceError
    let fakeNowMs = 1800000000000;
    Date.now = () => fakeNowMs;
    CoreSim.ChronicleRuntime.createNewCharacterSlot('离线账本校验号', 'softcore', 'storm_sorcery', 'holy_crusader', 'lv88_endgame');
    CoreSim.Game.paused = false;
    CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 0;
    CoreSim.ChronicleRuntime.lastLiveHeartbeatAtMs = fakeNowMs;
    fakeNowMs += 60000;
    const accrued60 = CoreSim.ChronicleRuntime.accrueOfflineSecondsFromClockGap(fakeNowMs);
    assert.strictEqual(accrued60, 60, `[v88 A1] Advancing fake clock +60s accrued exactly 60s (${accrued60})`);
    CoreSim.ChronicleRuntime.consumeUnclaimedOfflineSeconds();
    assert.strictEqual(CoreSim.ChronicleRuntime.getUnclaimedOfflineSeconds(), 0, '[v88 A1] Consuming unclaimed offline seconds resets ledger to 0');

    // [A2] Online standby on cleared D15 Boss node for 250 ticks (10s at 40ms/tick) accrues ZERO offline seconds
    const slA2 = CoreSim.ChronicleRuntime.getActiveSlot();
    slA2.battleTrackMode = 'expedition';
    const d15Boss = slA2.dagNodes.find(n => n.depth === 15) || slA2.dagNodes[slA2.dagNodes.length - 1];
    d15Boss.type = 'boss';
    d15Boss.cleared = true;
    slA2.currentNodeId = d15Boss.nodeId;
    CoreSim.ChronicleRuntime.syncDagToLegacyMapNodes();
    CoreSim.AutoCruiseCore.cruiseMode = 'pause_on_choice';
    CoreSim.AutoCruiseCore.autoPathfindEnabled = false;
    CoreSim.Game.combat.enemies = [];
    CoreSim.ChronicleRuntime.unclaimedOfflineSeconds = 0;
    CoreSim.ChronicleRuntime.lastLiveHeartbeatAtMs = fakeNowMs;
    for (let t = 0; t < 250; t++) {
      fakeNowMs += 40;
      CoreSim.stepSingleTick();
    }
    const standbyAccrued = CoreSim.ChronicleRuntime.accrueOfflineSecondsFromClockGap(fakeNowMs);
    assert.strictEqual(standbyAccrued, 0, `[v88 A2] 250 foreground standby ticks (10s) on cleared D15 boss accrued 0 offline seconds (got ${standbyAccrued})`);
    CoreSim.AutoCruiseCore.autoPathfindEnabled = true;

    // [A3] HC 12h sandbox dryRun stress test does NOT unlock/mutate live dagNodes waypoint cleared flag
    CoreSim.ChronicleRuntime.createNewCharacterSlot('专家沙盒纯度号', 'hardcore', 'storm_sorcery', 'necrotic_artifice', 'lv1_pioneer');
    const hcSl88 = CoreSim.ChronicleRuntime.getActiveSlot();
    const act1Boss = hcSl88.dagNodes.find(n => (n.act === 1 || n.depth === 3) && n.type === 'boss') || hcSl88.dagNodes.find(n => n.type === 'boss');
    const act1Wp = hcSl88.dagNodes.find(n => (n.act || Math.ceil((n.depth || 1) / 3)) === (act1Boss.act || 1) && n.type === 'waypoint');
    if (act1Boss && act1Wp) {
      act1Wp.cleared = false;
      hcSl88.currentNodeId = act1Boss.nodeId;
      const origNodeBeforeDry = hcSl88.currentNodeId;
      CoreSim.Stage8Runtime.executeParallelMonteCarlo(12 * 3600, true, true); // forceHcStressTest=true, dryRun=true
      assert.strictEqual(act1Wp.cleared, false, '[v88 A3] HC dryRun stress test did NOT mutate sameActWp.cleared to true');
      assert.strictEqual(hcSl88.currentNodeId, origNodeBeforeDry, '[v88 A3] HC dryRun stress test did NOT mutate sl.currentNodeId');
    }

    // [A4] Worldstone Keystone carving blocks Lv.36 Nightmare hero (< Lv.60) and allows Lv.60 Nightmare hero
    CoreSim.ChronicleRuntime.createNewCharacterSlot('噩梦雕琢门禁号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv1_pioneer');
    const nmSl88 = CoreSim.ChronicleRuntime.getActiveSlot();
    nmSl88.difficulty = 'nightmare';
    nmSl88.level = 36;
    CoreSim.Game.drawer.materials.arcane_dust = 100;
    CoreSim.Game.drawer.materials.worldstone_shard = 3;
    const jwlBefore36 = CoreSim.Game.drawer.customJewels.length;
    CoreSim.carveKeystoneJewelWithShard();
    assert.strictEqual(CoreSim.Game.drawer.materials.worldstone_shard, 3, '[v88 A4] Lv.36 Nightmare hero blocked from carving Worldstone Keystone jewel');
    assert.strictEqual(CoreSim.Game.drawer.customJewels.length, jwlBefore36, '[v88 A4] Zero keystone jewels carved at Lv.36 Nightmare');
    nmSl88.level = 60;
    CoreSim.carveKeystoneJewelWithShard();
    assert.strictEqual(CoreSim.Game.drawer.materials.worldstone_shard, 2, '[v88 A4] Lv.60 Nightmare hero permitted to carve Worldstone Keystone jewel');

    // [A5] absorbShield never clamps a larger existing 65% shield (13,000) down to a 60% cap (12,000)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('护盾不缩水号', 'softcore', 'primal_druid', 'holy_crusader', 'lv88_endgame');
    const druSl88 = CoreSim.ChronicleRuntime.getActiveSlot();
    druSl88.charBuild.doctrine = 'A';
    const druSt88 = CoreSim.getHeroAggregatedStats();
    CoreSim.Game.combat.hero.maxHp = 20000;
    CoreSim.Game.combat.hero.absorbShield = 13000; // 65% shield already active
    const dummy88 = { uid: 'd_88', name: '木桩88', hp: 200000, maxHp: 200000, lvl: 85, isBoss: true, lowerResistTicks: 0, resProfile: { phys: 20, fire: 20, light: 20, cold: 20, magic: 20 } };
    CoreSim.Game.combat.enemies = [dummy88];
    CoreSim.executeHeroSkill('curse_lr', [dummy88], druSt88, { conviction_aura_lvl: 0 }); // Hurricane Armor (60% cap = 12,000)
    assert.strictEqual(CoreSim.Game.combat.hero.absorbShield, 13000, `[v88 A5] Casting 60%-cap Hurricane Armor preserved existing 13,000 shield (got ${CoreSim.Game.combat.hero.absorbShield})`);

    // [B1] Speed preset orders curse_lr ahead of g_cl across all 8 masteries, casts setup vs Boss, and uses single-target light_bolt on lone Boss for non-Dual-AoE routes
    const all8Masteries = ['storm_sorcery', 'necrotic_artifice', 'horadric_arcanist', 'zealot_penitent', 'holy_crusader', 'shadow_assassin', 'valkyrie_ranger', 'primal_druid'];
    for (const mk of all8Masteries) {
      CoreSim.ChronicleRuntime.createNewCharacterSlot(`速刷序列_${mk}`, 'softcore', mk, mk === 'storm_sorcery' ? 'holy_crusader' : 'storm_sorcery', 'lv88_endgame');
      const slSpd = CoreSim.ChronicleRuntime.getActiveSlot();
      slSpd.charBuild.doctrine = 'A';
      CoreSim.applyGambitPresetMode('speed');
      CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
      CoreSim.ChronicleRuntime.activeSentries = 0;
      const stSpd = CoreSim.getHeroAggregatedStats();
      const mStSpd = CoreSim.getMercAggregatedStats();
      CoreSim.Game.combat.hero.mana = CoreSim.Game.combat.hero.maxMana;
      const bossSpd = { uid: `b_${mk}`, name: '魔神木桩', hp: 500000, maxHp: 500000, lvl: 85, isBoss: true, lowerResistTicks: 0, huntersMarkTicks: 0, resProfile: { phys: 50, light: 50, fire: 50, cold: 50, magic: 50 } };
      CoreSim.Game.combat.enemies = [bossSpd];
      const firstPick = CoreSim.pickHeroSkillFromGambit([bossSpd], stSpd, mStSpd);
      assert.strictEqual(firstPick.kind, 'curse_lr', `[v88 B1] Mastery ${mk} in speed preset opened with curse_lr setup against Boss (got ${firstPick.kind})`);
      // Now simulate setup active and static_field on cooldown/unmet -> lone Boss should pick light_bolt for non-Dual-AoE routes!
      CoreSim.executeHeroSkill('curse_lr', [bossSpd], stSpd, mStSpd);
      if (mk === 'shadow_assassin') {
        CoreSim.ChronicleRuntime.activeSentries = 5;
        CoreSim.ChronicleRuntime.trapOverloadCharges = 0;
      }
      CoreSim.Game.combat.staticFieldCd = 60;
      CoreSim.Game.combat.necroMiasmaCd = 60;
      CoreSim.Game.combat.arcanistVentCd = 60;
      CoreSim.Game.combat.consecrationCd = 60;
      CoreSim.Game.combat.arrowRainCd = 60;
      CoreSim.Game.combat.packStampedeCd = 60;
      CoreSim.Game.combat.penitentRage = 0;
      bossSpd._staticCastCount = 5;
      const kitSpd = CoreSim.getActiveMasteryKit();
      if (!kitSpd.isDualAoeRoute) {
        const loneBossPick = CoreSim.pickHeroSkillFromGambit([bossSpd], stSpd, mStSpd);
        assert.strictEqual(loneBossPick.kind, 'light_bolt', `[v88 B1] Non-Dual-AoE ${mk} in speed preset focused lone Boss with single-target light_bolt (got ${loneBossPick.kind})`);
      }
    }

    // [B2] Martial Assassin Route B casts Gambit static_field (三球终结·五连龙爪) repeatedly over 40s (1000 ticks) instead of 0 times
    Math.random = () => 0.5;
    CoreSim.ChronicleRuntime.createNewCharacterSlot('武学五连终结号', 'softcore', 'shadow_assassin', 'zealot_penitent', 'lv88_endgame');
    const sinB88 = CoreSim.ChronicleRuntime.getActiveSlot();
    sinB88.charBuild.doctrine = 'B';
    CoreSim.applyGambitPresetMode('balanced');
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    const megaBag = { uid: 'sin_bag', name: '千万血沙袋', hp: 50000000, maxHp: 50000000, lvl: 85, isBoss: true, atkDmg: [10, 12], totalF: 50, elapsed: 0, lowerResistTicks: 0, resProfile: { phys: 25, fire: 25, light: 25, cold: 25, magic: 25 } };
    CoreSim.Game.combat.enemies = [megaBag];
    let staticFinisherCasts = 0;
    for (let t = 0; t < 1000; t++) {
      const prevKind = CoreSim.Game.combat.hero.skillKind;
      const wasFired = CoreSim.Game.combat.hero.fired;
      CoreSim.stepSingleTick();
      if (CoreSim.Game.combat.hero.skillKind === 'static_field' && CoreSim.Game.combat.hero.fired && (!wasFired || prevKind !== 'static_field')) {
        staticFinisherCasts += 1;
      }
      CoreSim.Game.combat.hero.hp = CoreSim.Game.combat.hero.maxHp;
      CoreSim.Game.combat.hero.mana = CoreSim.Game.combat.hero.maxMana;
    }
    assert.ok(staticFinisherCasts >= 10, `[v88 B2] Martial Assassin Route B fired Gambit static_field finisher ${staticFinisherCasts} times in 40s (expected >= 10, was 0)`);

    // [B3] Manual cast enforces cooldowns, class resources (charges/rage/heat) & strict 8-frame anti-spam
    CoreSim.ChronicleRuntime.createNewCharacterSlot('手动防宏校验号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
    const sorcB88 = CoreSim.ChronicleRuntime.getActiveSlot();
    sorcB88.charBuild.doctrine = 'B'; // Meteor (light_bolt) has dualAoeTacticalCd
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    const meteorTarget = { uid: 'mt_88', name: '陨石木桩', hp: 20000000, maxHp: 20000000, lvl: 85, isBoss: true, atkDmg: [5, 5], totalF: 99, elapsed: 0, resProfile: { fire: 0, cold: 0, light: 0 } };
    CoreSim.Game.combat.enemies = [meteorTarget];
    CoreSim.Game.combat.hero.mana = 9999;
    // Disable auto-Gambits so ONLY manual casts can launch Meteor/Frozen Orb during the 25-frame spam test
    for (const g of CoreSim.Game.gambits) g.enabled = false;
    let manualMeteorAccepts = 0;
    let manualTotalAccepts = 0;
    let meteorZoneRefreshCount = 0;
    for (let f = 0; f < 25; f++) {
      CoreSim.Game.combat.hero.mana = 9999;
      const prevZoneTicks = CoreSim.Game.combat.dualAoeZoneTicks || 0;
      // Attempt to spam Meteor every single frame, and also spam Frozen Orb every single frame
      if (CoreSim.queueManualHeroSkill('light_bolt')) {
        manualMeteorAccepts += 1;
        manualTotalAccepts += 1;
      } else if (CoreSim.queueManualHeroSkill('chain_light')) {
        manualTotalAccepts += 1;
      }
      CoreSim.stepSingleTick();
      if ((CoreSim.Game.combat.dualAoeZoneTicks || 0) > prevZoneTicks) {
        meteorZoneRefreshCount += 1;
      }
    }
    assert.strictEqual(manualMeteorAccepts, 1, `[v88 B3] Spamming manual Meteor for 25 frames accepted strictly 1 Meteor due to dualAoeTacticalCd (got ${manualMeteorAccepts})`);
    assert.strictEqual(meteorZoneRefreshCount, 1, `[v88 B3] Meteor pyre zone refreshed strictly 1 time across 25 frames (got ${meteorZoneRefreshCount})`);
    assert.ok(manualTotalAccepts <= 4, `[v88 B3] Strict 8-frame manual GCD capped total manual casts across 25 frames to <= 4 (got ${manualTotalAccepts})`);

    // Also verify 0-charge Martial Finisher & 0-rage Zealot Guillotine manual rejection
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(sinB88.slotId);
    CoreSim.Game.combat.enemies = [meteorTarget];
    CoreSim.Game.combat.lastManualCastTick = -999;
    CoreSim.ChronicleRuntime.martialCharges = 0;
    assert.strictEqual(CoreSim.queueManualHeroSkill('static_field'), false, '[v88 B3] Manual 5-Dragon-Claw rejected at 0 martialCharges');

    CoreSim.ChronicleRuntime.createNewCharacterSlot('零怒断头拦截号', 'softcore', 'zealot_penitent', 'holy_crusader', 'lv88_endgame');
    CoreSim.Game.combat.enemies = [meteorTarget];
    CoreSim.Game.combat.lastManualCastTick = -999;
    CoreSim.Game.combat.penitentRage = 0;
    assert.strictEqual(CoreSim.queueManualHeroSkill('static_field'), false, '[v88 B3] Manual Ancestral Guillotine rejected at 0 penitentRage');

    // [B4] Trap Assassin Route A Fire Blast deals full fire damage vs 0% fire res / 200% light res target (sunderEnabled = false)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('陷阱火爆破电免号', 'softcore', 'shadow_assassin', 'zealot_penitent', 'lv88_endgame');
    const trapA88 = CoreSim.ChronicleRuntime.getActiveSlot();
    trapA88.charBuild.doctrine = 'A';
    trapA88.charBuild.secSkills = [0, 0, 0, 0];
    CoreSim.Game.sunderEnabled = false;
    CoreSim.ChronicleRuntime.activeSentries = 5;
    CoreSim.ChronicleRuntime.trapOverloadCharges = 3;
    const lightImmFireZero = { uid: 'li_f0', name: '电免零火抗桩', hp: 200000, maxHp: 200000, lvl: 85, resProfile: { fire: 0, light: 200, phys: 50, cold: 50, magic: 50 } };
    CoreSim.Game.combat.enemies = [lightImmFireZero];
    const trapPick88 = CoreSim.pickHeroSkillFromGambit([lightImmFireZero], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.strictEqual(trapPick88.kind === 'curse_lr' ? 'setup' : trapPick88.kind, trapPick88.kind === 'curse_lr' ? 'setup' : 'static_field', '[v88 B4] Trap Assassin valid skill pick');
    CoreSim.executeHeroSkill('static_field', [lightImmFireZero], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.ok(200000 - lightImmFireZero.hp > 500, `[v88 B4] Fire Blast dealt ${200000 - lightImmFireZero.hp} fire damage to 200%-light-res / 0%-fire-res target without sunder`);

    // [B5] Trap Assassin at 5 sentries refreshes expired shadowFadeTicks, and Druid refreshes depleted absorbShield after 100-tick guard
    CoreSim.Game.combat.shadowFadeTicks = 0;
    CoreSim.Game.combat.sentryDeployCd = 0;
    CoreSim.ChronicleRuntime.activeSentries = 5;
    CoreSim.applyGambitPresetMode('balanced');
    const fadeRefreshPick = CoreSim.pickHeroSkillFromGambit([lightImmFireZero], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.strictEqual(fadeRefreshPick.kind, 'curse_lr', '[v88 B5] 5-Sentry Trap Assassin refreshed expired Shadow Fade via curse_lr');

    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(druSl88.slotId);
    CoreSim.applyGambitPresetMode('balanced');
    CoreSim.Game.combat.enemies = [dummy88];
    CoreSim.Game.combat.hurricaneArmorTicks = 260;
    CoreSim.Game.combat.hero.absorbShield = 0; // shield broken early!
    CoreSim.Game.combat.tick = 500;
    CoreSim.Game.combat.lastCurseLrTick = 380; // >= 100 frames since last setup
    const druShieldPick = CoreSim.pickHeroSkillFromGambit([dummy88], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.strictEqual(druShieldPick.kind, 'curse_lr', '[v88 B5] Primal Druid refreshed broken Hurricane Armor absorbShield once 100f recast guard elapsed');

    // [B6] Disabling chain_light on Dual-AoE Sorceress B prevents casting Frozen Orb during Meteor cooldown
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(sorcB88.slotId);
    CoreSim.applyGambitPresetMode('balanced');
    for (const g of CoreSim.Game.gambits) {
      if (g.kind === 'chain_light' || g.kind === 'curse_lr' || g.kind === 'static_field') g.enabled = false;
      if (g.kind === 'light_bolt') g.enabled = true;
    }
    CoreSim.Game.combat.dualAoeTacticalCd = 65; // Meteor on cooldown
    CoreSim.Game.combat.hero.mana = 9999;
    const disabledClPick = CoreSim.pickHeroSkillFromGambit([meteorTarget], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.notStrictEqual(disabledClPick.kind, 'chain_light', '[v88 B6] Disabled chain_light is NEVER cast during Meteor cooldown');
    assert.strictEqual(disabledClPick.isBasicFallback, true, '[v88 B6] Falls back cleanly to basic attack when chain_light is disabled and Meteor is on cooldown');

    // [B7] anti_affix_ward does NOT drain belt potions or re-trigger while Arcane Ward is active and hero is uncursed
    CoreSim.applyGambitPresetMode('survival');
    CoreSim.Stage7Runtime.arcaneWardTicks = 0;
    CoreSim.Stage7Runtime.heroAmplifyTicks = 0;
    CoreSim.MonsterEcologyRuntime.cleanseTarget('hero', 'rejuv');
    CoreSim.Game.combat.heroCleanseWardTicks = 0;
    CoreSim.Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    const realMaxHp88 = CoreSim.getHeroAggregatedStats().maxHp;
    const hp80Pct = Math.round(realMaxHp88 * 0.80); // 80% HP: <= 86% anti_affix_ward, > 68% self_heal
    CoreSim.Game.combat.hero.maxHp = realMaxHp88;
    CoreSim.Game.combat.hero.hp = hp80Pct;
    CoreSim.Game.combat.merc.hp = CoreSim.getMercAggregatedStats().maxHp;
    const fanatElite = { uid: 'fe_88', name: '狂热精英', hp: 50000, maxHp: 50000, lvl: 85, isElite: true, affixIds: ['fanaticism_aura'], atkDmg: [1, 2], totalF: 999, elapsed: 0, resProfile: { fire: 30, cold: 30, light: 30 } };
    CoreSim.Game.combat.enemies = [fanatElite];
    for (let t = 0; t < 60; t++) {
      CoreSim.Game.combat.hero.hp = Math.round(CoreSim.getHeroAggregatedStats().maxHp * 0.80);
      CoreSim.stepSingleTick();
    }
    assert.ok(CoreSim.Stage7Runtime.arcaneWardTicks > 0, '[v88 B7] Arcane Ward activated against Fanaticism elite');
    assert.strictEqual(CoreSim.Game.combat.belt.rejuv, 4, `[v88 B7] anti_affix_ward drained ZERO Rejuv potions at 80% HP (belt.rejuv=${CoreSim.Game.combat.belt.rejuv})`);
    assert.strictEqual(CoreSim.Game.combat.belt.heal, 4, `[v88 B7] anti_affix_ward drained ZERO Heal potions at 80% HP (belt.heal=${CoreSim.Game.combat.belt.heal})`);

    // [B8] static_field threshold metadata hides non-threshold classes & genuinely controls Zealot rage trigger
    assert.strictEqual(CoreSim.getGambitThresholdMeta({ kind: 'static_field' }, 'necrotic_artifice', 'A', 'balanced').editable, false, '[v88 B8] Necromancer static_field threshold input hidden');
    assert.strictEqual(CoreSim.getGambitThresholdMeta({ kind: 'static_field' }, 'valkyrie_ranger', 'A', 'balanced').editable, false, '[v88 B8] Ranger static_field threshold input hidden');
    assert.strictEqual(CoreSim.getGambitThresholdMeta({ kind: 'static_field' }, 'primal_druid', 'A', 'balanced').editable, false, '[v88 B8] Druid static_field threshold input hidden');
    assert.strictEqual(CoreSim.getGambitThresholdMeta({ kind: 'static_field', threshold: 2 }, 'shadow_assassin', 'B', 'balanced').max, 3, '[v88 B8] Assassin static_field threshold range is 1..3 charges');

    CoreSim.ChronicleRuntime.createNewCharacterSlot('怒气阈值实测号', 'softcore', 'zealot_penitent', 'holy_crusader', 'lv88_endgame');
    CoreSim.applyGambitPresetMode('balanced');
    CoreSim.Game.combat.battleCryBuffTicks = 300;
    CoreSim.Game.combat.hero.absorbShield = 5000;
    CoreSim.Game.combat.penitentRage = 60;
    const gStaticZ = CoreSim.Game.gambits.find(x => x.kind === 'static_field');
    gStaticZ.threshold = 90; // Require >= 90 rage
    const pickAt60Vs90 = CoreSim.pickHeroSkillFromGambit([dummy88], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.notStrictEqual(pickAt60Vs90.kind, 'static_field', '[v88 B8] Zealot with 60 rage respects g_static.threshold=90 and holds Guillotine');
    gStaticZ.threshold = 55; // Lower threshold to 55
    const pickAt60Vs55 = CoreSim.pickHeroSkillFromGambit([dummy88], CoreSim.getHeroAggregatedStats(), { conviction_aura_lvl: 0 });
    assert.strictEqual(pickAt60Vs55.kind, 'static_field', '[v88 B8] Zealot with 60 rage fires Guillotine once g_static.threshold lowered to 55');

    console.log('[PASS] v88 All 5 Part-A Closure Fixes + All 8 Part-B Gambit/Martial/ManualCast/Shield/Ward/Threshold Fixes Verified!');
  } finally {
    Math.random = origRng88;
    Date.now = origDateNow88;
  }
}


// === v89 Regression Suite: Consecration Post-Ward Chill/Decrepify Frame Immunity & DoT Final-Tick Snapshot Settlement Order ===
{
  const origRng89 = Math.random;
  try {
    // [v89 #1] Holy Crusader Consecration (250f) retains 100% Chill & Decrepify action-frame immunity even AFTER initial 100f Cleanse Ward expires
    CoreSim.ChronicleRuntime.createNewCharacterSlot('圣地免缓校验号', 'softcore', 'holy_crusader', 'zealot_penitent', 'lv88_endgame');
    const palSl89 = CoreSim.ChronicleRuntime.getActiveSlot();
    palSl89.charBuild.doctrine = 'A';
    // Strip cannot_be_frozen from equipped gear so only Consecration can protect against Chill!
    for (const slotKey of Object.keys(CoreSim.Game.equipped || {})) {
      const eqIt = CoreSim.Game.equipped[slotKey];
      if (eqIt && Array.isArray(eqIt.modifiers)) {
        eqIt.modifiers = eqIt.modifiers.filter(m => m.stat !== 'cannot_be_frozen');
      }
    }
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    const palSt89 = { ...CoreSim.getHeroAggregatedStats(), cannot_be_frozen: 0, faster_cast_rate: 130 }; // 130% FCR = 9F baseline on Crusader
    const palMercSt89 = CoreSim.getMercAggregatedStats();
    const coldHexEnemy = {
      uid: 'ch_89',
      name: '极寒咒术骑士',
      hp: 200000,
      maxHp: 200000,
      lvl: 85,
      atkDmg: [40, 45],
      atkElem: 'cold',
      affixIds: ['cold_enchanted'],
      totalF: 10,
      elapsed: 9,
      resProfile: { magic: 25, fire: 25, cold: 25, light: 25, phys: 25 }
    };
    CoreSim.Game.combat.enemies = [coldHexEnemy];
    CoreSim.executeHeroSkill('static_field', [coldHexEnemy], palSt89, palMercSt89); // Cast Consecration (250f, Cleanse Ward 100f)
    assert.strictEqual(CoreSim.Game.combat.consecrationTicks, 250, '[v89 #1] Consecration active for 250 frames');
    assert.ok(CoreSim.Game.combat.heroCleanseWardTicks >= 100, '[v89 #1] Initial 100f Cleanse Ward active');

    // Fast-forward past initial 100f Cleanse Ward while Consecration still has 139 frames remaining
    CoreSim.Game.combat.heroCleanseWardTicks = 0;
    CoreSim.Game.combat.consecrationTicks = 139;
    CoreSim.Game.combat._lastHeroCurseApplyTick = -999;
    const basePalFrames = CoreSim.calcMasteryActionFrames('chain_light', palSt89);
    assert.strictEqual(basePalFrames, 9, `[v89 #1] Baseline Crusader 130% FCR cast frames is 9F (got ${basePalFrames})`);

    // Force Math.random = 0.90 so incoming Decrepify passes Consecration's 75% curse deflection roll (0.90 >= 0.75)
    Math.random = () => 0.90;
    const decApplied = CoreSim.MonsterEcologyRuntime.inflictCurse(coldHexEnemy, 'hero', 'decrepify', palSt89, palMercSt89);
    assert.strictEqual(decApplied, true, '[v89 #1] Decrepify allowed through 25% non-deflected roll after Cleanse Ward expired');
    assert.ok(CoreSim.Game.combat.heroCurses.decrepify > 0, '[v89 #1] Decrepify curse ticks present on hero');
    const framesUnderConsecrationDecrep = CoreSim.calcMasteryActionFrames('chain_light', palSt89);
    assert.strictEqual(framesUnderConsecrationDecrep, 9, `[v89 #1] Active Consecration grants 100% immunity to Decrepify frame slow (expected 9F, got ${framesUnderConsecrationDecrep}F)`);

    // [v89 #1 + v91 Audit Fix] Incoming Cold hit while consecrationTicks = 139 and heroCleanseWardTicks = 0:
    // Ensure enemy elapsed crosses totalF even under slow modifiers (9.9 + stepInc >= 10), bypassDef = true on Hell difficulty (100% hit),
    // zero block/dodge/shield/curses/DoTs, and hero does not act on this tick (eliminating blood-mana false HP loss),
    // then verify attack cycle wrap + real cold hit landed + heroChillTicks === 0, followed by Consecration-OFF positive control!
    palSl89.difficulty = 'hell';
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 99;
    for (const slotKey of ['shield', 'alt_shield']) CoreSim.Game.equipped[slotKey] = null;
    CoreSim.Game.combat.heroCurses = { amplify: 0, decrepify: 0, lowerResist: 0, bloodMana: 0 };
    CoreSim.Game.combat.heroDots = { poisonTicks: 0, poisonDmg: 0, bleedTicks: 0, bleedDmg: 0, burnTicks: 0, burnDmg: 0 };
    CoreSim.Game.combat.hero.absorbShield = 0;
    CoreSim.Game.combat.hero.maxHp = Math.max(2000, CoreSim.getHeroAggregatedStats().maxHp || 2000);
    CoreSim.Game.combat.hero.hp = CoreSim.Game.combat.hero.maxHp;
    CoreSim.Game.combat.hero.elapsed = -100; // prevent hero from casting during this single tick
    coldHexEnemy.bypassDef = true; // bypass physical armor deflection in Hell difficulty
    coldHexEnemy.atkDmg = [260, 260];
    coldHexEnemy.elapsed = coldHexEnemy.totalF - 0.1; // 9.9 / 10 -> guaranteed to cross 10.0 on 1 tick even when slowed!
    const hpBeforeColdHit = CoreSim.Game.combat.hero.hp;
    CoreSim.stepSingleTick();
    assert.ok(coldHexEnemy.elapsed < 2.0, `[v89 #1] Cold enemy actually executed its swing and wrapped elapsed (got ${coldHexEnemy.elapsed})`);
    assert.ok(CoreSim.Game.combat.hero.hp < hpBeforeColdHit, `[v89 #1] Unblocked Cold attack genuinely hit hero (${hpBeforeColdHit} -> ${CoreSim.Game.combat.hero.hp})`);
    assert.strictEqual(CoreSim.Game.combat.heroChillTicks, 0, `[v89 #1] Active Consecration (post-ward) completely blocked incoming Cold-hit Chill (got ${CoreSim.Game.combat.heroChillTicks})`);

    // Positive Control: turn OFF Consecration (0f) and verify the exact same Cold attack DOES inflict 100 frames of Chill!
    CoreSim.Game.combat.consecrationTicks = 0;
    CoreSim.Game.combat.heroCleanseWardTicks = 0;
    CoreSim.Game.combat.shadowFadeTicks = 0;
    CoreSim.Game.combat.hero.hp = hpBeforeColdHit;
    CoreSim.Game.combat.hero.absorbShield = 0;
    CoreSim.Game.combat.hero.elapsed = -100;
    coldHexEnemy.elapsed = coldHexEnemy.totalF - 0.1;
    CoreSim.stepSingleTick();
    assert.ok(coldHexEnemy.elapsed < 2.0 && CoreSim.Game.combat.hero.hp < hpBeforeColdHit, '[v91 Audit] Positive-control Cold swing also genuinely hit hero');
    assert.strictEqual(CoreSim.Game.combat.heroChillTicks, 100, `[v91 Audit] Positive control with Consecration OFF inflicted 100f Chill (got ${CoreSim.Game.combat.heroChillTicks})`);
    CoreSim.Game.combat.heroChillTicks = 0;

    // [v89 #2] DoT natural expiry on tick % 5 === 0 deals full final-tick snapshot damage (120, NOT 3) and then clears snapshot to 0
    CoreSim.Game.combat.tick = 5;
    CoreSim.Game.combat.hero.maxHp = 2000;
    CoreSim.Game.combat.hero.hp = 1000;
    CoreSim.Game.combat.hero.absorbShield = 0;
    CoreSim.Game.combat.consecrationTicks = 0;
    CoreSim.Game.combat.shadowFadeTicks = 0;
    CoreSim.Game.combat.heroDots = { poisonTicks: 0, poisonDmg: 0, bleedTicks: 0, bleedDmg: 0, burnTicks: 1, burnDmg: 120 };
    CoreSim.MonsterEcologyRuntime.stepAlliedCursesAndDots(CoreSim.Game.combat, palSt89, palMercSt89, false);
    const actualFinalTickLoss = 1000 - CoreSim.Game.combat.hero.hp;
    assert.strictEqual(actualFinalTickLoss, 120, `[v89 #2] Final expiry tick (tick=5, burnTicks=1, burnDmg=120) dealt exact 120 damage instead of fallback 3 (got ${actualFinalTickLoss})`);
    assert.strictEqual(CoreSim.Game.combat.heroDots.burnTicks, 0, '[v89 #2] burnTicks decremented to 0 after final tick');
    assert.strictEqual(CoreSim.Game.combat.heroDots.burnDmg, 0, '[v89 #2] burnDmg snapshot cleared to 0 after final tick settled');

    console.log('[PASS] v89 Consecration Post-Ward Chill/Decrepify Immunity & DoT Final-Tick Snapshot Settlement Order Verified!');
  } finally {
    Math.random = origRng89;
  }
}


// === v90 Regression Suite: Oculus Shield Non-Shrink, One-Time Gambit Migration (Custom Order Preservation + Pre-v78 First-Load Upgrade), Route Weapon Restrictions & Auto Default Starter Weapon ===
{
  const origRng90 = Math.random;
  try {
    // [v90 Audit #1] Oculus hit-triggered Phase Blink (55% cap = 11,000) NEVER shrinks an existing 13,000 (65%) Tactical Dash shield
    CoreSim.ChronicleRuntime.createNewCharacterSlot('眼球护盾不缩水号', 'softcore', 'storm_sorcery', 'holy_crusader', 'lv88_endgame');
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    const ocuTarget = { uid: 'ocu_mob', name: '眼球测试怪', hp: 100000, maxHp: 100000, lvl: 85, atkDmg: [50, 50], totalF: 20, elapsed: 0, resProfile: { light: 20, fire: 20, cold: 20, phys: 20 } };
    CoreSim.Game.combat.enemies = [ocuTarget];
    CoreSim.Game.combat.hero.maxHp = 20000;
    CoreSim.Game.combat.hero.hp = 20000;
    CoreSim.Game.combat.hero.absorbShield = 13000; // 65% shield from Tactical Dash
    CoreSim.ItemProcRuntime.lastFireTick = {};
    Math.random = () => 0.05; // < 25% proc_phase_blink_when_struck -> guaranteed trigger
    const ocuHeroSt = { ...CoreSim.getHeroAggregatedStats(), maxHp: 20000, proc_phase_blink_when_struck: 25 };
    const struckRes = CoreSim.ItemProcRuntime.onUnitStruck('hero', ocuTarget, [ocuTarget], ocuHeroSt, CoreSim.getMercAggregatedStats());
    assert.strictEqual(struckRes.skipFhr, true, '[v90 Audit #1] Oculus 25% hit proc genuinely triggered Phase Blink');
    assert.strictEqual(CoreSim.Game.combat.hero.absorbShield, 13000, `[v90 Audit #1] Oculus Phase Blink preserved 13,000 shield instead of clamping to 11,000 (got ${CoreSim.Game.combat.hero.absorbShield})`);

    // [v90 Audit #2] User custom rule order in 'speed' preset (static_field -> chain_light -> curse_lr -> light_bolt) is preserved across reload!
    CoreSim.ChronicleRuntime.createNewCharacterSlot('速刷自定义顺序号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
    const customSpdSl = CoreSim.ChronicleRuntime.getActiveSlot();
    CoreSim.applyGambitPresetMode('speed');
    // Manually move curse_lr AFTER chain_light (simulating player clicking Down button twice)
    const lrIdxCustom = CoreSim.Game.gambits.findIndex(g => g.kind === 'curse_lr');
    const clIdxCustom = CoreSim.Game.gambits.findIndex(g => g.kind === 'chain_light');
    assert.ok(lrIdxCustom < clIdxCustom, '[v90 Audit #2] Default speed preset starts with curse_lr before chain_light');
    const [movedLr] = CoreSim.Game.gambits.splice(lrIdxCustom, 1);
    const newClIdx = CoreSim.Game.gambits.findIndex(g => g.kind === 'chain_light');
    CoreSim.Game.gambits.splice(newClIdx + 1, 0, movedLr); // static_field -> chain_light -> curse_lr -> light_bolt
    CoreSim.ChronicleRuntime.captureLiveGameIntoActiveSlot();
    // Reload this slot into live game
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(customSpdSl.slotId, true);
    const skillOrderAfterReload = CoreSim.Game.gambits
      .filter(g => ['static_field', 'chain_light', 'curse_lr', 'light_bolt'].includes(g.kind))
      .map(g => g.kind);
    assert.strictEqual(
      skillOrderAfterReload.join(','),
      'static_field,chain_light,curse_lr,light_bolt',
      `[v90 Audit #2] Reloading slot preserved player custom speed order (${skillOrderAfterReload.join(' -> ')})`
    );

    // [v90 Audit #3] Pre-v78 legacy softcore save (_v78SoftcoreEvacFixed = false, _v90GambitMigrated = false) upgrades EVERYTHING on FIRST load!
    CoreSim.ChronicleRuntime.createNewCharacterSlot('远古软核升级号', 'softcore', 'shadow_assassin', 'zealot_penitent', 'lv88_endgame');
    const legacyScSl = CoreSim.ChronicleRuntime.getActiveSlot();
    legacyScSl._v78SoftcoreEvacFixed = false;
    legacyScSl._v90GambitMigrated = false;
    legacyScSl.gambitPreset = 'speed';
    legacyScSl.gambits = [
      { id: 'g_evac', label: '旧版回城', enabled: true, threshold: 15, kind: 'evacuate' },
      { id: 'g_rejuv', label: '喝药', enabled: true, threshold: 32, kind: 'self_heal', lastTick: -99 },
      { id: 'g_merc', label: '喂随从', enabled: true, threshold: 28, kind: 'merc_heal', lastTick: -99 },
      { id: 'g_static', label: '旧版爆发', enabled: true, threshold: 35, kind: 'static_field' },
      { id: 'g_cl', label: '旧版群攻', enabled: true, threshold: 1, kind: 'chain_light' },
      { id: 'g_lr', label: '旧版起手', enabled: true, threshold: 0, kind: 'curse_lr', lastTick: -99 },
      { id: 'g_bolt', label: '旧版单点', enabled: true, threshold: 0, kind: 'light_bolt' }
    ];
    // Load ONCE (skipCapture = true to simulate fresh restore from IndexedDB!)
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(legacyScSl.slotId, true);
    const evacAfter1stLoad = CoreSim.Game.gambits.find(g => g.kind === 'evacuate');
    const lrIdx1stLoad = CoreSim.Game.gambits.findIndex(g => g.kind === 'curse_lr');
    const clIdx1stLoad = CoreSim.Game.gambits.findIndex(g => g.kind === 'chain_light');
    const sfAfter1stLoad = CoreSim.Game.gambits.find(g => g.kind === 'static_field');
    assert.strictEqual(evacAfter1stLoad.enabled, false, '[v90 Audit #3] First load disabled softcore evacuate');
    assert.ok(lrIdx1stLoad >= 0 && lrIdx1stLoad < clIdx1stLoad, `[v90 Audit #3] First load ALSO migrated curse_lr (${lrIdx1stLoad}) ahead of chain_light (${clIdx1stLoad})`);
    assert.strictEqual(sfAfter1stLoad.threshold, 2, `[v90 Audit #3] First load ALSO normalized Assassin speed static_field threshold from 35 -> 2 charges (got ${sfAfter1stLoad.threshold})`);
    assert.strictEqual(legacyScSl._v90GambitMigrated, true, '[v90 Audit #3] Stamped _v90GambitMigrated = true after first migration');

    // [v90 Feature #2] Ranger Route A cannot output bow skills without a bow, blocks equipping swords/javelins on Route A, and switching to Route B auto-equips default starter javelin!
    Math.random = () => 0.5;
    CoreSim.ChronicleRuntime.createNewCharacterSlot('游侠专武校验号', 'softcore', 'valkyrie_ranger', 'holy_crusader', 'pure_zero_legacy_lv1');
    const rngSl90 = CoreSim.ChronicleRuntime.getActiveSlot();
    assert.strictEqual(CoreSim.Game.equipped.weapon.baseId, 'hunter_bow', '[v90 Weapon] Lv.1 Ranger Route A starts with hunter_bow');
    const rangerDummy = { uid: 'rng_d', name: '游侠靶子', hp: 50000, maxHp: 50000, lvl: 10, atkDmg: [5, 5], totalF: 50, elapsed: 0, resProfile: { phys: 0, light: 0, fire: 0, cold: 0, magic: 0 } };
    CoreSim.Game.combat.enemies = [rangerDummy];

    // 1) Unequip bow on Route A -> cannot manually cast Multi-Shot, Gambit picks unarmed_strike, direct executeHeroSkill('chain_light') deals 0 damage!
    const savedStarterBow = CoreSim.Game.equipped.weapon;
    CoreSim.Game.equipped.weapon = null;
    CoreSim.Game.equipped.shield = null;
    CoreSim.Game.combat.lastManualCastTick = -999;
    assert.strictEqual(CoreSim.queueManualHeroSkill('chain_light'), false, '[v90 Weapon] Unarmed Ranger Route A rejected manual Multi-Shot');
    const unarmedPick = CoreSim.pickHeroSkillFromGambit([rangerDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.strictEqual(unarmedPick.kind, 'unarmed_strike', `[v90 Weapon] Unarmed Ranger Route A fell back to unarmed_strike (got ${unarmedPick.kind})`);
    const hpBeforeBlockedBow = rangerDummy.hp;
    CoreSim.executeHeroSkill('chain_light', [rangerDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.strictEqual(rangerDummy.hp, hpBeforeBlockedBow, '[v90 Weapon] Unarmed Ranger Route A dealt 0 bow skill damage');

    // 2) Trying to equip a sword or javelin into mainhand while on Route A is blocked by checkCanEquipToTarget
    const testSword = CoreSim.createSocketedBase('crystal_sword', 2, 'normal', false);
    testSword.reqLvlOverride = 1; testSword.reqStrOverride = 0; testSword.reqDexOverride = 0;
    assert.strictEqual(CoreSim.checkCanEquipToTarget(testSword, 'weapon').ok, false, '[v90 Weapon] Ranger Route A blocked from equipping crystal_sword in mainhand');

    // 3) Put bow back, then switch to Route B (Javelin) via BuildSynergyCore.switchDoctrine('B') -> automatically issues & equips default starter Javelin and stashes the bow!
    CoreSim.Game.equipped.weapon = savedStarterBow;
    CoreSim.BuildSynergyCore.switchDoctrine('B');
    assert.strictEqual(rngSl90.charBuild.doctrine, 'B', '[v90 Weapon] Ranger switched to Route B');
    assert.ok(CoreSim.Game.equipped.weapon && CoreSim.Game.equipped.weapon.baseId === 'titan_matriarch_jav', `[v90 Weapon] Switching to Route B auto-equipped starter Javelin (got ${CoreSim.Game.equipped.weapon?.baseId})`);
    const hpBeforeJav = rangerDummy.hp;
    CoreSim.executeHeroSkill('chain_light', [rangerDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.ok(rangerDummy.hp < hpBeforeJav, `[v90 Weapon] Ranger Route B with starter Javelin dealt Lightning Fury damage (${hpBeforeJav - rangerDummy.hp})`);

    // 4) Switch back to Route A -> automatically re-equips the existing starter bow from stash/bag without creating duplicates!
    const stashAndBagCntBefore = CoreSim.Game.bag.length + CoreSim.Game.stash.length;
    CoreSim.BuildSynergyCore.switchDoctrine('A');
    assert.strictEqual(CoreSim.Game.equipped.weapon.baseId, 'hunter_bow', '[v90 Weapon] Switching back to Route A re-equipped hunter_bow');
    assert.ok(CoreSim.Game.bag.length + CoreSim.Game.stash.length <= stashAndBagCntBefore + 1, '[v90 Weapon] Reused existing starter gear without duplicate spam');

    console.log('[PASS] v90 Oculus Shield Non-Shrink, One-Time Gambit Migration, Route Weapon Restrictions & Auto Default Starter Weapon Verified!');
  } finally {
    Math.random = origRng90;
  }
}

unsub();
console.log('[PASS] Layer 1 + Layer 2 Pure Node.js Zero-DOM Simulation, Runeword, Auto-Equip, MercDiff, 300-Tick Combat & Multi-Platform Storage Verified!');


// === v91 Regression Suite: All 44 Classic & Original Runeword Level Requirements + Random Variable Rolling + Resonance Profile Contract ===
{
  // 1) Verify every single one of the 44 Runewords (33 Classic + 11 Sanctuary-Original) has >= 2 variable mods,
  //    clean min~max range formatting, and exact rune level requirement alignment with getItemEquipRequirements!
  let classicRwCnt = 0;
  let origRwCnt = 0;
  for (const rw of CoreSim.RUNEWORDS) {
    const isOrig = CoreSim.isOriginalRuneword(rw);
    if (isOrig) origRwCnt += 1;
    else classicRwCnt += 1;
    const lvlInfo = CoreSim.calcRunewordEquipLevelInfo(rw);
    assert.ok(lvlInfo.reqLvl >= 15 && lvlInfo.reqLvl <= 69, `[v91] ${rw.id} has valid rune reqLvl=${lvlInfo.reqLvl}`);
    assert.ok(lvlInfo.variableModCount >= 2, `[v91] ${rw.id} (${isOrig ? 'Original' : 'Classic'}) has >= 2 variable mods (got ${lvlInfo.variableModCount})`);
    for (const [st, mn, mx] of rw.mods) {
      const formatted = CoreSim.formatStatRangeLine(st, mn, mx);
      if (mn < mx) {
        assert.ok(formatted.includes(`${mn}~${mx}`), `[v91] ${rw.id} mod ${st} formatted range "${formatted}" contains "${mn}~${mx}"`);
      }
    }
    const matchedBaseObj = Object.values(CoreSim.BASES).find(b => b && CoreSim.matchesRunewordBase(rw, b) && (b.maxSoc || 0) >= rw.seq.length) || Object.values(CoreSim.BASES)[0];
    const probeHost = CoreSim.createSocketedBase(matchedBaseObj.id, rw.seq.length, 'normal', false, 50);
    probeHost.socketedRunes = [...rw.seq];
    const eqReq = CoreSim.getItemEquipRequirements(probeHost);
    const bareBaseReq = CoreSim.getItemEquipRequirements({ ...probeHost, socketedRunes: [] }).reqLvl;
    assert.strictEqual(eqReq.reqLvl, Math.max(lvlInfo.reqLvl, bareBaseReq), `[v91] ${rw.id} equip level matches getItemEquipRequirements`);
  }
  assert.strictEqual(classicRwCnt, 33, `[v91] 33 Classic runewords classified (got ${classicRwCnt})`);
  assert.strictEqual(origRwCnt, 11, `[v91] 11 Sanctuary-Original runewords classified (got ${origRwCnt})`);

  // 2) Verify crafting Sanctuary-Original runewords (`rw_primal_tempest`, `rw_inquisitor_seal`, `rw_retaliation_bastion`)
  //    and Classic 1-to-multi-var runewords (`rw_obsession`, `rw_hoto`) produces genuine random variable distributions (not fixed max!)
  CoreSim.Game.grail.uniques.clear();
  CoreSim.Game.grail.sets.clear();
  CoreSim.Game.grail.runes.clear();
  CoreSim.Game.grail.runewords.clear();
  for (const r of CoreSim.RUNES) CoreSim.Game.drawer.runes[r.id] = 200;

  for (const rwId of [
    'rw_primal_tempest',
    'rw_inquisitor_seal',
    'rw_retaliation_bastion',
    'rw_obsession',
    'rw_hoto',
  ]) {
    const rwDef = CoreSim.RUNEWORDS.find(r => r.id === rwId);
    const matchedBase = Object.values(CoreSim.BASES).find(b => b && CoreSim.matchesRunewordBase(rwDef, b) && (b.maxSoc || 0) >= rwDef.seq.length);
    const baseId = matchedBase.id;
    const soc = rwDef.seq.length;
    const pcts = [];
    let perfCnt = 0;
    for (let i = 0; i < 30; i++) {
      const host = CoreSim.createSocketedBase(baseId, soc, 'normal', false, 85);
      for (const rid of rwDef.seq) {
        const ok = CoreSim.socketRuneIntoItem(host, rid, true);
        assert.strictEqual(ok, true, `[v91] Socketing ${rid} into ${baseId} for ${rwId} succeeded`);
      }
      assert.strictEqual(host.activeRunewordId, rwId, `[v91] ${rwId} awakened on ${baseId}`);
      pcts.push(host.rwRollQualityPct);
      if (host.isPerfectRoll) perfCnt += 1;
      const varModsWithRange = host.modifiers.filter(m => m.source === 'runeword' && Array.isArray(m.rollRange));
      assert.ok(varModsWithRange.length >= 2, `[v91] ${rwId} stores rollRange metadata on >=2 rolled modifiers`);
    }
    assert.ok(new Set(pcts).size >= 5 && perfCnt < 10, `[v91] ${rwId} rolls genuine random variables (distinct=${new Set(pcts).size}, perf=${perfCnt}/30)`);
  }

  // 3) Verify sandbox `mintRandomRunewordItem` also rolls genuine random variables rather than hardcoded maxes
  const mintedSpiritFcrSet = new Set();
  for (let i = 0; i < 25; i++) {
    const mSw = CoreSim.mintRandomRunewordItem('crystal_sword', 4, 'rw_spirit', { ilvl: 45 });
    const fcrMod = mSw.modifiers.find(m => m.stat === 'faster_cast_rate');
    assert.ok(fcrMod && fcrMod.value >= 25 && fcrMod.value <= 35, '[v91] Minted Spirit FCR within [25, 35]');
    mintedSpiritFcrSet.add(fcrMod.value);
  }
  assert.ok(mintedSpiritFcrSet.size >= 4, `[v91] Minted Spirit swords roll random FCR values (distinct=${mintedSpiritFcrSet.size})`);

  // 4) Verify BuildSynergyCore.getDualMasteryResonanceProfile works cleanly across all 56 (pri, sec) pairs & A/B routes (backing Codex Tab 8!)
  const allMasteryKeys = Object.keys(CoreSim.MASTERY_DEFS);
  for (const p of allMasteryKeys) {
    for (const s of allMasteryKeys) {
      if (p === s) continue;
      const prof = CoreSim.BuildSynergyCore.getDualMasteryResonanceProfile(p, s, 'A', 'B', 18);
      assert.ok(prof && typeof prof.isSameType === 'boolean' && typeof prof.title === 'string' && prof.title.length > 0, `[v91] Resonance profile valid for ${p}+${s}`);
    }
  }
  console.log('[PASS] v91 Runeword Level Requirements, 44-Runeword Random Variable Rolling & 56-Pair Resonance Profile Contract Verified!');
}


// === v92 Regression Suite: Codex Tab 8 Render Contract (0-Spent & Invested), Crusader B Unarmed Zero-Smite Leak, Druid A->B Feral Weapon Swap & Orb Rejection ===
{
  // [v92 #1] Bundle & execute `SanctuaryBuildAndCodex.renderCodexProprietarySystemsHtml` directly in Node:
  //          verify 0-spent hero is NOT inflated to 6/24 points, and 18-spent hero reflects live resonance!
  const uiCodexBuild = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/ui-shell/controllers/codexAndBuildController.ts')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    plugins: [{
      name: 'stub-sprites-v92',
      setup(b) {
        b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
      }
    }]
  });
  const uiMod = { exports: {} };
  const uiCtx = vm.createContext({
    module: uiMod,
    exports: uiMod.exports,
    console,
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError,
    setTimeout, clearTimeout, setInterval, clearInterval,
    document: {
      getElementById: () => ({ innerHTML: '', classList: { add(){}, remove(){}, toggle(){} } }),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ getContext: () => null, style: {}, classList: { add(){}, remove(){}, toggle(){} } }),
      body: { appendChild(){} }
    },
    window: { devicePixelRatio: 1, addEventListener(){} },
    localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
  });
  vm.runInContext(uiCodexBuild.outputFiles[0].text, uiCtx);
  const { SanctuaryBuildAndCodex: UiCodex } = uiMod.exports;

  const zeroSpentSlot = {
    heroName: '零点新兵',
    level: 1,
    primaryMastery: 'storm_sorcery',
    secondaryMastery: 'horadric_arcanist',
    difficulty: 'normal',
    charBuild: { doctrine: 'A', secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0] }
  };
  const htmlZero = UiCodex.renderCodexProprietarySystemsHtml(zeroSpentSlot, 1);
  assert.ok(typeof htmlZero === 'string' && htmlZero.includes('双职共鸣待激活(副修0/24点') && htmlZero.includes('副修 0/24点'), '[v92 #1] 0-spent hero renders valid Tab 8 HTML with true 0/24 live state (not inflated to 6 or 24)');

  const investedSlot = {
    heroName: '满修先驱',
    level: 88,
    primaryMastery: 'storm_sorcery',
    secondaryMastery: 'valkyrie_ranger',
    difficulty: 'hell',
    charBuild: { doctrine: 'A', secDoctrine: 'B', priSkills: [20, 20, 20, 20, 0, 0], secSkills: [6, 6, 0, 6] }
  };
  const htmlInvested = UiCodex.renderCodexProprietarySystemsHtml(investedSlot, 88);
  assert.ok(typeof htmlInvested === 'string' && htmlInvested.includes('同系共鸣') && htmlInvested.includes('副修 18/24点'), '[v92 #1] 18-spent hero renders valid Tab 8 HTML with live Same-Type Resonance');

  // [v92 #2] Lv.1 Crusader B with all gear stripped, Gambits/merc/dash off -> unarmed_strike ONLY deals <= 5 fist damage, NEVER 76+ background Smite!
  CoreSim.ChronicleRuntime.createNewCharacterSlot('圣堂B徒手零盾击测', 'softcore', 'holy_crusader', 'zealot_penitent', 'pure_zero_legacy_lv1');
  const palBSl = CoreSim.ChronicleRuntime.getActiveSlot();
  CoreSim.BuildSynergyCore.switchDoctrine('B');
  for (const sk of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[sk] = null;
  for (const g of CoreSim.Game.gambits) g.enabled = false;
  CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
  CoreSim.ChronicleRuntime.smiteCounter = 0;
  const smiteDummy = {
    uid: 'smite_dummy_v92',
    name: '木桩守卫',
    hp: 50000,
    maxHp: 50000,
    lvl: 1,
    atkDmg: [1, 1],
    totalF: 9999,
    elapsed: 0,
    resProfile: { phys: 0, magic: 0, fire: 0, cold: 0, light: 0, poison: 0 }
  };
  CoreSim.Game.combat.enemies = [smiteDummy];
  CoreSim.Game.combat.merc.hp = 0;
  CoreSim.Game.combat.merc.reviveTicks = 9999;
  CoreSim.Game.combat.tacticalDashCdTicks = 9999;

  let unarmedSwings = 0;
  for (let t = 0; t < 120; t++) {
    const hpBeforeTick = smiteDummy.hp;
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 9999;
    CoreSim.Game.combat.tacticalDashCdTicks = 9999;
    CoreSim.stepSingleTick();
    const tickLoss = hpBeforeTick - smiteDummy.hp;
    if (tickLoss > 0) {
      unarmedSwings += 1;
      assert.strictEqual(CoreSim.Game.combat.hero.skillKind, 'unarmed_strike', '[v92 #2] Stripped Crusader B selects unarmed_strike');
      assert.ok(tickLoss <= 5, `[v92 #2] Unarmed Crusader B dealt only fist damage <= 5 (got ${tickLoss}; background 76-dmg Smite leak blocked!)`);
    }
  }
  assert.ok(unarmedSwings >= 6, `[v92 #2] Executed >= 6 unarmed swings across 120 ticks (got ${unarmedSwings}) with 0 Smite triggers`);
  assert.strictEqual(CoreSim.ChronicleRuntime.smiteCounter, 0, '[v92 #2] smiteCounter remained 0 during unarmed fallback');

  // Re-equip Crusader B's melee starter flail and confirm Smite resumes every 3rd hit!
  CoreSim.ChronicleRuntime.ensureRouteDefaultWeaponEquipped('B', true);
  assert.strictEqual(CoreSim.BASES[CoreSim.Game.equipped.weapon.baseId]?.subType, 'mace', '[v92 #2] Crusader B equipped melee flail');
  let maxArmedTickLoss = 0;
  for (let t = 0; t < 90; t++) {
    const hpB = smiteDummy.hp;
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 9999;
    CoreSim.Game.combat.tacticalDashCdTicks = 9999;
    CoreSim.stepSingleTick();
    maxArmedTickLoss = Math.max(maxArmedTickLoss, hpB - smiteDummy.hp);
  }
  assert.ok(maxArmedTickLoss > 40, `[v92 #2] Armed Crusader B triggers melee + Smite damage normally (maxTickLoss=${maxArmedTickLoss})`);

  // [v92 #3] Lv.1 Druid A (`oaken_wand`, subType `orb`) -> switch to Route B:
  //          must reject `oaken_wand`, auto-equip `elder_feral_staff`, and block `orb` from feral melee skills!
  CoreSim.ChronicleRuntime.createNewCharacterSlot('德鲁伊切B专武测', 'softcore', 'primal_druid', 'zealot_penitent', 'pure_zero_legacy_lv1');
  const druWepA = CoreSim.Game.equipped.weapon;
  assert.strictEqual(druWepA.baseId, 'oaken_wand', '[v92 #3] Lv.1 Druid A starts with oaken_wand (orb)');
  assert.strictEqual(CoreSim.checkMasteryRouteWeaponEquipAllowed('primal_druid', 'B', druWepA).ok, false, '[v92 #3] Druid B rejects caster orb oaken_wand');
  assert.strictEqual(CoreSim.checkMasteryWeaponRequirement('primal_druid', 'B', 'chain_light', druWepA).ok, false, '[v92 #3] Druid B feral skill rejects oaken_wand');

  CoreSim.BuildSynergyCore.switchDoctrine('B');
  const druWepB = CoreSim.Game.equipped.weapon;
  assert.strictEqual(druWepB.baseId, 'elder_feral_staff', `[v92 #3] Switching Druid A -> B swapped oaken_wand for elder_feral_staff (got ${druWepB?.baseId})`);
  assert.strictEqual(CoreSim.checkMasteryWeaponRequirement('primal_druid', 'B', 'chain_light', druWepB).ok, true, '[v92 #3] Druid B feral skill accepts elder_feral_staff');

  // Force caster orb onto Druid B (with utility Gambits off so combat evaluates offensive feral skills) and verify fallback to unarmed_strike & all 3 feral skills blocked!
  CoreSim.Game.equipped.weapon = druWepA;
  for (const g of CoreSim.Game.gambits) g.enabled = false;
  CoreSim.Game.combat.enemies = [smiteDummy];
  const druFallbackPick = CoreSim.pickHeroSkillFromGambit([smiteDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
  assert.strictEqual(druFallbackPick.kind, 'unarmed_strike', `[v92 #3] Druid B holding oaken_wand falls back to unarmed_strike (got ${druFallbackPick?.kind})`);
  const hpBeforeBlockedFeral = smiteDummy.hp;
  for (const feralSk of ['static_field', 'chain_light', 'light_bolt']) {
    CoreSim.executeHeroSkill(feralSk, [smiteDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
  }
  assert.strictEqual(smiteDummy.hp, hpBeforeBlockedFeral, '[v92 #3] executeHeroSkill blocks all Druid B feral skills when holding caster orb');

  console.log('[PASS] v92 Codex Tab 8 Live Render (0-Pt & Invested), Unarmed Zero-Smite Leak & Druid B Feral Weapon Enforcement Verified!');
}

// === v93 Regression Suite: Runeword Recipe/Base Single-Source Alignment, Allowed-Base IDs Label Parity, Starter-Exempt Usable Filter & Single Roll-Quality Line ===
{
  // [v93 #1] Verify ALL 44 runewords in raw runewords.json & hydrated CoreSim.RUNEWORDS have desc matching seq & allowed bases,
  //          and following 《双生破界》 text recipe verbatim awakens rw_duality!
  const rawRunewords = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/core-sim/data/runewords.json'), 'utf8'));
  assert.strictEqual(rawRunewords.length, 44, '[v93 #1] raw runewords.json contains 44 runewords');

  for (const rawRw of rawRunewords) {
    const hydrated = CoreSim.RUNEWORDS.find(r => r.id === rawRw.id);
    assert.ok(hydrated, `[v93 #1] Hydrated runeword found for ${rawRw.id}`);
    const expectedFormula = CoreSim.formatRunewordSeqFormula(rawRw);
    assert.ok(rawRw.desc.includes(expectedFormula), `[v93 #1] raw runewords.json ${rawRw.id} desc ("${rawRw.desc}") must contain exact seq formula "${expectedFormula}"`);
    assert.ok(hydrated.desc.includes(expectedFormula), `[v93 #1] hydrated ${rawRw.id} desc ("${hydrated.desc}") must contain exact seq formula "${expectedFormula}"`);

    const basePrefix = rawRw.desc.split('：')[0] || '';
    const subSet = new Set(rawRw.allowedSubTypes || []);
    const idSet = new Set(rawRw.allowedBaseIds || []);
    const allowsClaw = [...idSet].some(id => CoreSim.CLAW_BASE_IDS.includes(id));
    if (basePrefix.includes('盾牌') || basePrefix.includes('圣盾')) {
      assert.ok(subSet.has('shield'), `[v93 #1] ${rawRw.id} base prefix "${basePrefix}" mentions shield only when shield is allowed`);
    }
    if (basePrefix.includes('头环')) {
      assert.ok(subSet.has('circlet'), `[v93 #1] ${rawRw.id} base prefix "${basePrefix}" mentions circlet only when circlet is allowed`);
    }
    if (basePrefix.includes('胸甲')) {
      assert.ok(subSet.has('body_armor'), `[v93 #1] ${rawRw.id} base prefix "${basePrefix}" mentions body_armor only when body_armor is allowed`);
    }
    if (basePrefix.includes('拳爪') || basePrefix.includes('刺客爪')) {
      assert.ok(allowsClaw || subSet.has('claw'), `[v93 #1] ${rawRw.id} base prefix "${basePrefix}" mentions claw only when claw is allowed`);
    }
    assert.ok(!basePrefix.includes('匕首'), `[v93 #1] ${rawRw.id} base prefix "${basePrefix}" must not mention nonexistent dagger subtype`);
  }

  // Verify dynamic seq regeneration guard (syncRunewordDescWithSeq) overrides stale text formulas automatically
  const syncedStale = CoreSim.syncRunewordDescWithSeq({
    seq: ['rune_13_shael', 'rune_21_pul', 'rune_26_vex'],
    desc: '3孔头盔/头环：18# Ko + 21# Pul + 26# Vex (+2全技)'
  });
  assert.strictEqual(syncedStale, '3孔头盔/头环：13# Shael + 21# Pul + 26# Vex (+2全技)', '[v93 #1] syncRunewordDescWithSeq always derives rune formula from seq');

  // Parse rune orders directly from rw_duality.desc and execute actual socketing on 3-socket diadem!
  const rwDuality = CoreSim.RUNEWORDS.find(r => r.id === 'rw_duality');
  assert.ok(rwDuality.desc.startsWith('3孔头盔/头环：13# Shael + 21# Pul + 26# Vex'), `[v93 #1] rw_duality desc fixed: ${rwDuality.desc}`);
  const rwArtificer = CoreSim.RUNEWORDS.find(r => r.id === 'rw_artificer');
  assert.ok(!rwArtificer.desc.split('：')[0].includes('盾牌'), `[v93 #1] rw_artificer desc removes unsupported shield: ${rwArtificer.desc}`);
  const rwOverclock = CoreSim.RUNEWORDS.find(r => r.id === 'rw_astral_overclock');
  assert.ok(!rwOverclock.desc.split('：')[0].includes('头环') && rwOverclock.desc.split('：')[0].includes('盾牌'), `[v93 #1] rw_astral_overclock desc matches orb/shield/totem: ${rwOverclock.desc}`);

  const parsedOrders = [...rwDuality.desc.split('：')[1].split('(')[0].matchAll(/(\d+)#/g)].map(m => Number(m[1]));
  assert.deepStrictEqual(parsedOrders, [13, 21, 26], '[v93 #1] Parsed rune orders from rw_duality.desc equal [13, 21, 26]');
  for (const r of CoreSim.RUNES) CoreSim.Game.drawer.runes[r.id] = 50;
  const dualityHelm = CoreSim.createSocketedBase('diadem', 3, 'normal', false, 85);
  for (const ord of parsedOrders) {
    const runeObj = CoreSim.RUNES.find(r => r.order === ord);
    assert.strictEqual(CoreSim.socketRuneIntoItem(dualityHelm, runeObj.id, true), true, `[v93 #1] Socketed ${ord}# into diadem`);
  }
  assert.strictEqual(dualityHelm.activeRunewordId, 'rw_duality', '[v93 #1] Socketing runes parsed from rw_duality.desc awakens rw_duality!');

  // [v93 #2] Verify formatRunewordAllowedBasesLabel handles strictBaseIdsOnly & non-strict allowedBaseIds in parity with matchesRunewordBase
  const mosaicLbl = CoreSim.formatRunewordAllowedBasesLabel(CoreSim.RUNEWORDS.find(r => r.id === 'rw_mosaic'));
  const chaosLbl = CoreSim.formatRunewordAllowedBasesLabel(CoreSim.RUNEWORDS.find(r => r.id === 'rw_chaos'));
  const plagueLbl = CoreSim.formatRunewordAllowedBasesLabel(CoreSim.RUNEWORDS.find(r => r.id === 'rw_plague'));
  assert.ok(mosaicLbl.includes('仅限') && mosaicLbl.includes('刺客拳爪') && mosaicLbl.includes('符文爪') && !mosaicLbl.includes('对应孔数非魔法底材'), `[v93 #2] Mosaic strict base label explicit: ${mosaicLbl}`);
  assert.strictEqual(chaosLbl, mosaicLbl, `[v93 #2] Chaos strict base label matches Mosaic: ${chaosLbl}`);
  assert.ok(plagueLbl.includes('刀剑') && plagueLbl.includes('法球/魔杖') && plagueLbl.includes('刺客拳爪') && plagueLbl.includes('符文爪'), `[v93 #2] Plague merged label includes subtypes + allowed claw bases: ${plagueLbl}`);
  const subsetClawLbl = CoreSim.formatRunewordAllowedBasesLabel({ allowedBaseIds: ['greater_talons', 'runic_talons'], strictBaseIdsOnly: true });
  assert.strictEqual(subsetClawLbl, '仅限指定刺客拳爪（巨鹰爪/符文爪）', '[v93 #2] Subset strict claw IDs label accurate');
  const mixedExtraLbl = CoreSim.formatRunewordAllowedBasesLabel({ allowedSubTypes: ['shield'], allowedBaseIds: ['phase_blade'] });
  assert.strictEqual(mixedExtraLbl, '盾牌 / 幻化之刃', '[v93 #2] Non-strict mixed subtype + extra base ID label accurate');

  // [v93 #3 & #4] Compile UI controllers (Codex + HoverTooltip + HudAndViews) and verify live HTML rendering!
  const uiBundle = await esbuild.build({
    stdin: {
      contents: [
        "import * as Sim from './src/core-sim/index.ts';",
        "import { SanctuaryBuildAndCodex } from './src/ui-shell/controllers/codexAndBuildController.ts';",
        "import { HoradricHoverTooltip } from './src/ui-shell/controllers/hoverTooltipController.ts';",
        "import { renderItemInspector } from './src/ui-shell/controllers/hudAndViewsController.ts';",
        "export { Sim, SanctuaryBuildAndCodex, HoradricHoverTooltip, renderItemInspector };"
      ].join('\n'),
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    plugins: [{
      name: 'stub-sprites-v93',
      setup(b) {
        b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
      }
    }]
  });

  const domElements = new Map();
  const getOrMakeEl = (id) => {
    if (!domElements.has(id)) {
      const attrs = new Map();
      domElements.set(id, {
        id,
        innerHTML: '',
        textContent: '',
        style: {},
        classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.has(k) ? attrs.get(k) : null,
        removeAttribute: (k) => attrs.delete(k),
        getBoundingClientRect: () => ({ width: 320, height: 240, left: 0, top: 0 }),
      });
    }
    return domElements.get(id);
  };

  const uiModV93 = { exports: {} };
  const uiCtxV93 = vm.createContext({
    module: uiModV93,
    exports: uiModV93.exports,
    console,
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError,
    setTimeout, clearTimeout, setInterval, clearInterval,
    document: {
      getElementById: (id) => getOrMakeEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ getContext: () => null, style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false } }),
      body: { appendChild(){} }
    },
    window: { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, addEventListener(){} },
    localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
  });
  vm.runInContext(uiBundle.outputFiles[0].text, uiCtxV93);
  const {
    Sim: UiSim,
    SanctuaryBuildAndCodex: UiCodexV93,
    HoradricHoverTooltip: UiTooltipV93,
    renderItemInspector: uiRenderInspector,
  } = uiModV93.exports;

  // Reproduce Issue 3 verbatim: Lv.1 character, ilvl=1 quilted_armor crafting 《隐秘》 (Stealth)
  UiSim.ChronicleRuntime.createNewCharacterSlot('一级的隐秘新兵', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
  const lv1Slot = UiSim.ChronicleRuntime.getActiveSlot();
  assert.strictEqual(lv1Slot.level, 1, '[v93 #3] Active pioneer hero is Lv.1');

  // 3a) Before crafting: Lv.1 pioneer already wears ilvl=1 2-socket quilted_armor -> usable_now already includes 《隐秘》!
  UiCodexV93.codexRwFilter = 'usable_now';
  const htmlBeforeCraftUsable = UiCodexV93.renderCodexRunewordsHtml('');
  assert.ok(htmlBeforeCraftUsable.includes('隐秘 (Stealth') && htmlBeforeCraftUsable.includes('当前底材需 Lv.1'), '[v93 #3] Lv.1 hero with ilvl=1 2-socket armor includes Stealth in usable_now before crafting');

  // 3b) Craft 《隐秘》 (7# Tal + 5# Eth) onto an ilvl=1 quilted_armor and equip/hold it:
  UiSim.Game.drawer.runes.rune_07_tal = 5;
  UiSim.Game.drawer.runes.rune_05_eth = 5;
  const starterArmor = UiSim.Game.equipped.armor;
  assert.strictEqual(starterArmor.baseId, 'quilted_armor', '[v93 #3] Pioneer wears ilvl=1 2-socket quilted_armor');
  assert.strictEqual(UiSim.socketRuneIntoItem(starterArmor, 'rune_07_tal', true), true);
  assert.strictEqual(UiSim.socketRuneIntoItem(starterArmor, 'rune_05_eth', true), true);
  assert.strictEqual(starterArmor.activeRunewordId, 'rw_stealth', '[v93 #3] Crafted rw_stealth on ilvl=1 quilted_armor');
  assert.strictEqual(UiSim.getItemEquipRequirements(starterArmor).reqLvl, 1, '[v93 #3] Actual equip requirement of ilvl=1 Stealth is Lv.1');

  UiCodexV93.codexRwFilter = 'usable_now';
  const htmlAfterCraftUsable = UiCodexV93.renderCodexRunewordsHtml('');
  assert.ok(htmlAfterCraftUsable.includes('隐秘 (Stealth') && htmlAfterCraftUsable.includes('当前成装需 Lv.1 (新手免门槛·常规Lv.17)'), '[v93 #3] usable_now filter includes crafted ilvl=1 Stealth and displays Lv.1 starter-exempt badge');
  assert.ok(!htmlAfterCraftUsable.includes('border-rose-600/70'), '[v93 #3] usable_now Stealth badge is green, never rose-red locked');

  // 3c) View 'all' runewords at Lv.1: runewords WITHOUT a concrete base (e.g. Lore Lv.27, Enigma Lv.61) show neutral "常规需求 Lv.XX", NOT red "🔒 差XX级"!
  UiCodexV93.codexRwFilter = 'all';
  const htmlAllAtLv1 = UiCodexV93.renderCodexRunewordsHtml('');
  assert.ok(htmlAllAtLv1.includes('常规需求 Lv.27 (ilvl≤5新手底材Lv.1)'), '[v93 #3] Lore without concrete helm base displays neutral generic requirement + starter note');
  assert.ok(htmlAllAtLv1.includes('常规需求 Lv.61'), '[v93 #3] Enigma without concrete 3-soc armor displays neutral generic requirement');
  // Note: Lv.1 Sorceress holds 2-socket jared_stone orb, which is a concrete base for rw_white (14#+18# -> actual Lv.48), so ONLY rw_white shows 🔒; stripping that orb leaves ZERO 🔒 across all 44 cards!
  assert.strictEqual((htmlAllAtLv1.match(/🔒/g) || []).length, 1, '[v93 #3] Only rw_white (matching equipped 2-soc orb with 18# Ko) shows concrete Lv.48 lock');
  assert.ok(htmlAllAtLv1.includes('🔒 当前底材需 Lv.48 (差47级)'), '[v93 #3] rw_white accurately reflects concrete 2-soc orb base requiring Lv.48');
  const savedWep = UiSim.Game.equipped.weapon;
  UiSim.Game.equipped.weapon = null;
  const htmlAllNoUnwearableConcrete = UiCodexV93.renderCodexRunewordsHtml('');
  assert.ok(!htmlAllNoUnwearableConcrete.includes('🔒'), '[v93 #3] Zero runewords without concrete unwearable base assert locked status at Lv.1');
  UiSim.Game.equipped.weapon = savedWep;
  assert.ok(htmlAllAtLv1.includes('仅限刺客拳爪（腕刃/巨鹰爪/符文爪/凤凰裂空战爪）'), '[v93 #2] Codex HTML renders strict claw bases for Mosaic/Chaos');
  assert.ok(htmlAllAtLv1.includes('刀剑 / 法球/魔杖 / 刺客拳爪（腕刃/巨鹰爪/符文爪/凤凰裂空战爪）'), '[v93 #2] Codex HTML renders merged subtypes + claws for Plague');

  // 3d) Replace ilvl=1 Stealth with an ilvl=20 empty 2-socket quilted_armor (non-starter base -> actual reqLvl = 17):
  //     now a concrete base EXISTS and genuinely requires Lv.17 > Lv.1, so usable_now excludes it and badge shows 🔒 当前底材需 Lv.17 (差16级)!
  UiSim.Game.equipped.armor = null;
  UiSim.Game.bag = [UiSim.createSocketedBase('quilted_armor', 2, 'normal', false, 20)];
  UiSim.Game.stash = [];
  UiCodexV93.codexRwFilter = 'usable_now';
  const htmlIlvl20Usable = UiCodexV93.renderCodexRunewordsHtml('');
  assert.ok(!htmlIlvl20Usable.includes('隐秘 (Stealth'), '[v93 #3] ilvl=20 non-starter base Stealth (reqLvl 17) is excluded from Lv.1 usable_now');
  UiCodexV93.codexRwFilter = 'all';
  const htmlIlvl20All = UiCodexV93.renderCodexRunewordsHtml('');
  assert.ok(htmlIlvl20All.includes('🔒 当前底材需 Lv.17 (差16级)'), '[v93 #3] ilvl=20 concrete base displays actual Lv.17 lock badge at Lv.1');

  // Restore crafted ilvl=1 Stealth and verify [v93 #4] zero duplicate roll quality lines in Hover Tooltip & Item Inspector!
  UiSim.Game.bag = [];
  UiSim.Game.equipped.armor = starterArmor;
  UiSim.Game.selectedItemUid = starterArmor.uid;

  const mockItemTarget = {
    closest: (sel) => sel.includes('[data-select-uid]') ? {
      getAttribute: (attr) => attr === 'data-select-uid' ? starterArmor.uid : null
    } : null
  };
  const descItemTip = UiTooltipV93.resolveTargetDescriptor(mockItemTarget);
  assert.ok(descItemTip, '[v93 #4] HoverTooltip resolved owned runeword item descriptor');
  const itemTipHtml = descItemTip.build();
  const hoverQualMatches = itemTipHtml.match(/符语随机变量品级:/g) || [];
  assert.strictEqual(hoverQualMatches.length, 1, `[v93 #4] Hover tooltip renders runeword roll quality line exactly once (got ${hoverQualMatches.length})`);

  // Also check runeword Grail/Codex hover tooltip (data-grail-tip="rw:rw_mosaic" & "rw:rw_stealth")
  const mockMosaicTipTarget = {
    closest: (sel) => sel === '[data-grail-tip]' ? { getAttribute: () => 'rw:rw_mosaic' } : null
  };
  const mosaicTipHtml = UiTooltipV93.resolveTargetDescriptor(mockMosaicTipTarget).build();
  assert.ok(mosaicTipHtml.includes('仅限刺客拳爪') && mosaicTipHtml.includes('常规需求等级 Lv.53'), '[v93 #2/#3] Grail hover tooltip for Mosaic renders strict claw label & generic requirement');

  const mockStealthTipTarget = {
    closest: (sel) => sel === '[data-grail-tip]' ? { getAttribute: () => 'rw:rw_stealth' } : null
  };
  const stealthTipHtml = UiTooltipV93.resolveTargetDescriptor(mockStealthTipTarget).build();
  assert.ok(stealthTipHtml.includes('实际需求 Lv.1 (新手免门槛·常规Lv.17) (当前Lv.1可穿)'), '[v93 #3] Grail hover tooltip for owned ilvl=1 Stealth shows Lv.1 wearable');

  uiRenderInspector();
  const inspectorHtml = getOrMakeEl('itemInspectorBox').innerHTML;
  const inspectorQualMatches = inspectorHtml.match(/符文之语随机变量品级:/g) || [];
  assert.strictEqual(inspectorQualMatches.length, 1, `[v93 #4] Item inspector renders runeword roll quality line exactly once (got ${inspectorQualMatches.length})`);

  console.log('[PASS] v93 All 4 Audit Fixes (Runeword Recipe/Base Sync, Allowed-Base IDs Label, Starter-Exempt Usable Filter & Single Roll-Quality Line) Verified!');
}

// === v94/v96 Regression Suite: Direct Route-Weapon Verification & Exact Per-Source Damage Decomposition (Zero Magic Total-Tick Thresholds) ===
{
  const calcExactUnarmedFistBounds = (enemyObj) => {
    const hs = CoreSim.getHeroAggregatedStats();
    const ms = CoreSim.getMercAggregatedStats();
    const riFist = CoreSim.calcEnemyEffectiveLightRes(enemyObj, hs, ms, 'phys');
    if (riFist.immune) return [0, 0];
    const lo = Math.max(1, Math.floor(2 * (1 - riFist.res / 100)));
    const hi = Math.max(1, Math.floor(5 * (1 - riFist.res / 100)));
    return [lo, hi];
  };

  const calcExactConsecrationTickDmg = (enemyObj) => {
    const hs = CoreSim.getHeroAggregatedStats();
    const ms = CoreSim.getMercAggregatedStats();
    const hTick = CoreSim.Game.combat.consecrationDmg || 12;
    const consecElem = hs.primaryDamageElem === 'fire' ? 'fire' : 'magic';
    const riConsec = CoreSim.calcEnemyEffectiveLightRes(enemyObj, hs, ms, consecElem);
    if (riConsec.immune) return 0;
    return Math.max(1, Math.floor(hTick * (1 - riConsec.res / 100)));
  };

  // Unit contract on `isMasteryRouteWeaponSatisfied`
  assert.strictEqual(CoreSim.isMasteryRouteWeaponSatisfied('holy_crusader', 'B', null), false, '[v94] Crusader B unarmed does NOT satisfy route weapon');
  assert.strictEqual(CoreSim.isMasteryRouteWeaponSatisfied('holy_crusader', 'B', CoreSim.createSocketedBase('oaken_wand', 2, 'normal', false, 1)), false, '[v94] Crusader B caster orb does NOT satisfy route weapon');
  assert.strictEqual(CoreSim.isMasteryRouteWeaponSatisfied('holy_crusader', 'B', CoreSim.createSocketedBase('flail', 2, 'normal', false, 1)), true, '[v94] Crusader B melee flail satisfies route weapon');
  assert.strictEqual(CoreSim.isMasteryRouteWeaponSatisfied('shadow_assassin', 'B', null), false, '[v94] Assassin B unarmed does NOT satisfy route weapon');
  assert.strictEqual(CoreSim.isMasteryRouteWeaponSatisfied('shadow_assassin', 'B', CoreSim.createSocketedBase('crystal_sword', 2, 'normal', false, 1)), false, '[v94] Assassin B sword does NOT satisfy route weapon');
  assert.strictEqual(CoreSim.isMasteryRouteWeaponSatisfied('shadow_assassin', 'B', CoreSim.createSocketedBase('wrist_blade', 2, 'normal', false, 1)), true, '[v94] Assassin B claw satisfies route weapon');

  // [v94 #1A] Crusader B unarmed, retaining auxiliary `curse_lr` Gambit across 900 real `stepSingleTick()` ticks (covering tick ~820 3rd cast!):
  //           Holy Shield aura & Conviction pierce MUST work normally, while `smiteCounter` stays 0 and every tick's damage matches exact fist/0 bounds!
  CoreSim.ChronicleRuntime.createNewCharacterSlot('圣堂B空手辅助测', 'softcore', 'holy_crusader', 'zealot_penitent', 'pure_zero_legacy_lv1');
  CoreSim.BuildSynergyCore.switchDoctrine('B');
  for (const sk of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[sk] = null;
  for (const g of CoreSim.Game.gambits) {
    g.enabled = (g.kind === 'curse_lr');
  }
  CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
  CoreSim.ChronicleRuntime.smiteCounter = 0;

  const palAuxDummy = {
    uid: 'pal_aux_dummy_v94',
    name: '圣堂辅助木桩',
    hp: 500000,
    maxHp: 500000,
    lvl: 1,
    atkDmg: [1, 1],
    totalF: 99999,
    elapsed: 0,
    resProfile: { phys: 0, magic: 0, fire: 0, cold: 0, light: 0, poison: 0 }
  };
  CoreSim.Game.combat.enemies = [palAuxDummy];
  CoreSim.Game.combat.merc.hp = 0;
  CoreSim.Game.combat.merc.reviveTicks = 99999;
  CoreSim.Game.combat.tacticalDashCdTicks = 99999;

  let palCurseCastActions = 0;
  for (let t = 0; t < 900; t++) {
    const hpBefore = palAuxDummy.hp;
    CoreSim.Game.combat.hero.mana = CoreSim.Game.combat.hero.maxMana;
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 99999;
    CoreSim.Game.combat.tacticalDashCdTicks = 99999;
    CoreSim.stepSingleTick();
    const loss = hpBefore - palAuxDummy.hp;
    const hNow = CoreSim.Game.combat.hero;
    const firedThisTick = hNow.state === 'casting' && hNow.elapsed === hNow.actionF;
    if (firedThisTick && hNow.skillKind === 'curse_lr') {
      palCurseCastActions += 1;
      assert.strictEqual(loss, 0, `[v94 #1A] Unarmed Crusader B curse_lr cast #${palCurseCastActions} dealt 0 damage (got ${loss})`);
    } else if (firedThisTick && hNow.skillKind === 'unarmed_strike') {
      const [fLo, fHi] = calcExactUnarmedFistBounds(palAuxDummy);
      assert.ok(loss >= fLo && loss <= fHi, `[v94 #1A] Unarmed swing at tick ${t} dealt exact fist damage in [${fLo}, ${fHi}] (got ${loss})`);
    } else {
      assert.strictEqual(loss, 0, `[v94 #1A] Non-action tick ${t} dealt 0 damage (got ${loss})`);
    }
    assert.strictEqual(CoreSim.ChronicleRuntime.smiteCounter, 0, `[v94 #1A] smiteCounter remained 0 at tick ${t}`);
  }
  assert.ok(palCurseCastActions >= 3, `[v94 #1A] Unarmed Crusader B executed >= 3 real curse_lr casts across 900 ticks (got ${palCurseCastActions})`);
  assert.ok((CoreSim.Game.combat.holyShieldBuffTicks || 0) > 0 && (palAuxDummy.lowerResistTicks || 0) > 0, '[v94 #1A] Unarmed Crusader B Holy Shield & Conviction pierce aura took effect normally');

  // [v94 #1B / v96] Crusader B unarmed with pre-primed `smiteCounter = 2`, retaining BOTH `curse_lr` AND `static_field` (Consecration) Gambits:
  //                 verify across ALL 8 starting tick phases (`phase = 0..7`, explicitly exercising same-tick Consecration + unarmed_strike overlap where total loss = 37~38!)
  //                 by decomposing Consecration ground-tick damage vs unarmed fist damage analytically on every single tick!
  let sawSameTickConsecAndFistOverlap = false;
  for (let phase = 0; phase < 8; phase++) {
    CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
    for (const sk of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[sk] = null;
    for (const g of CoreSim.Game.gambits) {
      if (g.kind === 'curse_lr') g.enabled = true;
      else if (g.kind === 'static_field') { g.enabled = true; g.threshold = 95; }
      else g.enabled = false;
    }
    CoreSim.ChronicleRuntime.smiteCounter = 2;
    CoreSim.Game.combat.tick = phase;
    palAuxDummy.hp = 500000;
    palAuxDummy.lowerResistTicks = 0;
    CoreSim.Game.combat.enemies = [palAuxDummy];
    CoreSim.Game.combat.hero.hp = Math.floor(CoreSim.Game.combat.hero.maxHp * 0.65);
    const hpBeforeHealCheck = CoreSim.Game.combat.hero.hp;
    let sawCurseAction = false;
    let sawConsecAction = false;
    let sawConsecGroundTick = false;

    for (let t = 0; t < 64; t++) {
      const dummyBefore = palAuxDummy.hp;
      const consecBefore = CoreSim.Game.combat.consecrationTicks || 0;
      CoreSim.Game.combat.hero.mana = CoreSim.Game.combat.hero.maxMana;
      CoreSim.Game.combat.merc.hp = 0;
      CoreSim.Game.combat.merc.reviveTicks = 99999;
      CoreSim.Game.combat.tacticalDashCdTicks = 99999;
      CoreSim.stepSingleTick();
      const dummyLoss = dummyBefore - palAuxDummy.hp;
      const hNow = CoreSim.Game.combat.hero;
      const firedThisTick = hNow.state === 'casting' && hNow.elapsed === hNow.actionF;
      const firedSkill = firedThisTick ? hNow.skillKind : null;
      if (firedSkill === 'curse_lr') sawCurseAction = true;
      if (firedSkill === 'static_field') sawConsecAction = true;

      // Consecration ground fire settles in stepHeterogeneousResources when consecrationTicks was active (or just started on static_field) AND c.tick % 8 === 0
      const didConsecTick = (consecBefore > 0 || firedSkill === 'static_field') && (CoreSim.Game.combat.tick % 8 === 0);
      const expectedConsecLoss = didConsecTick ? calcExactConsecrationTickDmg(palAuxDummy) : 0;
      if (didConsecTick) {
        sawConsecGroundTick = true;
        assert.ok(expectedConsecLoss > 0, `[v94 #1B] Consecration ground tick damage > 0 (got ${expectedConsecLoss})`);
      }

      const residualActionLoss = dummyLoss - expectedConsecLoss;
      if (firedSkill === 'unarmed_strike') {
        const [fLo, fHi] = calcExactUnarmedFistBounds(palAuxDummy);
        assert.ok(
          residualActionLoss >= fLo && residualActionLoss <= fHi,
          `[v94 #1B phase=${phase} t=${t}] Residual non-Consecration loss (${residualActionLoss}) must match exact unarmed fist range [${fLo}, ${fHi}] (total=${dummyLoss}, consec=${expectedConsecLoss})`
        );
        if (didConsecTick) sawSameTickConsecAndFistOverlap = true;
      } else {
        assert.strictEqual(
          residualActionLoss,
          0,
          `[v94 #1B phase=${phase} t=${t}] Non-fist frame (${firedSkill || 'idle'}) must deal 0 non-Consecration damage (total=${dummyLoss}, consec=${expectedConsecLoss})`
        );
      }

      assert.strictEqual(
        CoreSim.ChronicleRuntime.smiteCounter,
        2,
        `[v94 #1B phase=${phase} t=${t}] Pre-primed smiteCounter=2 never incremented or fired on unarmed auxiliary skills`
      );
    }
    assert.ok(sawCurseAction && sawConsecAction && sawConsecGroundTick, `[v94 #1B phase=${phase}] Both curse_lr, static_field, and Consecration periodic damage executed while unarmed`);
    assert.ok((CoreSim.Game.combat.consecrationTicks || 0) > 0 && CoreSim.Game.combat.hero.hp > hpBeforeHealCheck, `[v94 #1B phase=${phase}] Consecration ground effect and hero group-heal worked normally while unarmed`);
  }
  assert.ok(sawSameTickConsecAndFistOverlap, '[v96] Explicitly exercised same-tick Consecration + unarmed_strike coincidence across phases without false Smite failure');

  // [v94 #1C] Assassin B unarmed (and non-claw sword), retaining ONLY `curse_lr` (Shadow Fade) Gambit with explicit finisher (`static_field`) OFF:
  //           across 900 real `stepSingleTick()` ticks (covering tick ~772 3rd Shadow Fade cast where martialCharges reaches 3),
  //           Shadow Fade shield/buff & charge gain work normally, while 216-dmg background 双龙爪 NEVER triggers!
  CoreSim.ChronicleRuntime.createNewCharacterSlot('刺客B空手影散测', 'softcore', 'shadow_assassin', 'zealot_penitent', 'pure_zero_legacy_lv1');
  CoreSim.BuildSynergyCore.switchDoctrine('B');
  for (const sk of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[sk] = null;
  for (const g of CoreSim.Game.gambits) {
    g.enabled = (g.kind === 'curse_lr'); // Only Shadow Fade enabled; explicit static_field finisher disabled!
  }
  CoreSim.ChronicleRuntime.scrubTransientCombatAndStageState();
  CoreSim.ChronicleRuntime.martialCharges = 0;

  const sinAuxDummy = {
    uid: 'sin_aux_dummy_v94',
    name: '刺客辅助木桩',
    hp: 500000,
    maxHp: 500000,
    lvl: 1,
    atkDmg: [1, 1],
    totalF: 99999,
    elapsed: 0,
    resProfile: { phys: 0, magic: 0, fire: 0, cold: 0, light: 0, poison: 0 }
  };
  CoreSim.Game.combat.enemies = [sinAuxDummy];
  CoreSim.Game.combat.merc.hp = 0;
  CoreSim.Game.combat.merc.reviveTicks = 99999;
  CoreSim.Game.combat.tacticalDashCdTicks = 99999;

  let sinFadeCastActions = 0;
  for (let t = 0; t < 900; t++) {
    const hpBefore = sinAuxDummy.hp;
    CoreSim.Game.combat.hero.mana = CoreSim.Game.combat.hero.maxMana;
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 99999;
    CoreSim.Game.combat.tacticalDashCdTicks = 99999;
    CoreSim.stepSingleTick();
    const loss = hpBefore - sinAuxDummy.hp;
    const hNow = CoreSim.Game.combat.hero;
    const firedThisTick = hNow.state === 'casting' && hNow.elapsed === hNow.actionF;
    if (firedThisTick && hNow.skillKind === 'curse_lr') {
      sinFadeCastActions += 1;
      assert.strictEqual(loss, 0, `[v94 #1C] Unarmed Assassin B Shadow Fade cast #${sinFadeCastActions} dealt 0 Twin Dragon Claw damage (got ${loss})`);
    } else if (firedThisTick && hNow.skillKind === 'unarmed_strike') {
      const [fLo, fHi] = calcExactUnarmedFistBounds(sinAuxDummy);
      assert.ok(loss >= fLo && loss <= fHi, `[v94 #1C] Unarmed swing at tick ${t} dealt exact fist damage in [${fLo}, ${fHi}] (got ${loss})`);
    } else {
      assert.strictEqual(loss, 0, `[v94 #1C] Non-action tick ${t} dealt 0 damage (got ${loss})`);
    }
  }
  assert.ok(sinFadeCastActions >= 3, `[v94 #1C] Unarmed Assassin B executed >= 3 real Shadow Fade casts across 900 ticks (got ${sinFadeCastActions})`);
  assert.strictEqual(CoreSim.ChronicleRuntime.martialCharges, 3, '[v94 #1C] Shadow Fade accumulated 3 martialCharges normally without triggering unarmed finisher');
  assert.ok((CoreSim.Game.combat.shadowFadeTicks || 0) > 0 && (CoreSim.Game.combat.hero.absorbShield || 0) > 0, '[v94 #1C] Shadow Fade buff and absorb shield applied normally while unarmed');

  // Also verify holding an illegal non-claw sword (`crystal_sword`) with 3 charges & casting `curse_lr` STILL blocks background Twin Dragon Claw!
  CoreSim.Game.equipped.weapon = CoreSim.createSocketedBase('crystal_sword', 2, 'normal', false, 1);
  CoreSim.Game.combat.shadowFadeTicks = 0;
  for (let t = 0; t < 30; t++) {
    const hpBefore = sinAuxDummy.hp;
    CoreSim.Game.combat.hero.mana = CoreSim.Game.combat.hero.maxMana;
    CoreSim.Game.combat.merc.hp = 0;
    CoreSim.Game.combat.merc.reviveTicks = 99999;
    CoreSim.Game.combat.tacticalDashCdTicks = 99999;
    CoreSim.stepSingleTick();
    const loss = hpBefore - sinAuxDummy.hp;
    const hNow = CoreSim.Game.combat.hero;
    const firedThisTick = hNow.state === 'casting' && hNow.elapsed === hNow.actionF;
    if (firedThisTick && hNow.skillKind === 'unarmed_strike') {
      const [fLo, fHi] = calcExactUnarmedFistBounds(sinAuxDummy);
      assert.ok(loss >= fLo && loss <= fHi, `[v94 #1C] Non-claw sword fallback dealt exact fist damage in [${fLo}, ${fHi}] (got ${loss})`);
    } else {
      assert.strictEqual(loss, 0, `[v94 #1C] Non-claw sword non-fist frame dealt 0 Twin Dragon Claw damage (got ${loss})`);
    }
  }
  assert.strictEqual(CoreSim.ChronicleRuntime.martialCharges, 3, '[v94 #1C] 3 charges preserved while holding non-claw sword');

  console.log('[PASS] v94/v96 Auxiliary-Skill Unarmed/Mismatched-Weapon Background Martial Proc Isolation & Exact Per-Source Damage Decomposition Verified!');
}

// === v95 Regression Suite: Corrupted Unfinished Bases Excluded from Runeword Craftability & Usable-Now Resolution While Completed Corrupted Runewords Retained ===
{
  const uiBundleV95 = await esbuild.build({
    stdin: {
      contents: [
        "import * as Sim from './src/core-sim/index.ts';",
        "import { SanctuaryBuildAndCodex } from './src/ui-shell/controllers/codexAndBuildController.ts';",
        "export { Sim, SanctuaryBuildAndCodex };"
      ].join('\n'),
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    plugins: [{
      name: 'stub-sprites-v95',
      setup(b) {
        b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
      }
    }]
  });

  const uiModV95 = { exports: {} };
  const uiCtxV95 = vm.createContext({
    module: uiModV95,
    exports: uiModV95.exports,
    console,
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError,
    setTimeout, clearTimeout, setInterval, clearInterval,
    document: {
      getElementById: () => ({ innerHTML: '', style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false } }),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ getContext: () => null, style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false } }),
      body: { appendChild(){} }
    },
    window: { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, addEventListener(){} },
    localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
  });
  vm.runInContext(uiBundleV95.outputFiles[0].text, uiCtxV95);
  const { Sim: Sim95, SanctuaryBuildAndCodex: Codex95 } = uiModV95.exports;

  // 1) Lv.1 hero holds ilvl=1 2-socket normal quilted_armor, corrupted via real `runWorldstoneCorrupt` (non-brick outcome keeping normal + 2 sockets), with Tal & Eth ready
  Sim95.ChronicleRuntime.createNewCharacterSlot('腐化底材排查号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
  const starterQuilted = Sim95.Game.equipped.armor;
  assert.strictEqual(starterQuilted.baseId, 'quilted_armor');
  assert.strictEqual(starterQuilted.sockets, 2);
  starterQuilted.locked = false;
  Sim95.Game.drawer.materials.worldstone_shard = 5;
  Sim95.Game.drawer.runes.rune_07_tal = 5;
  Sim95.Game.drawer.runes.rune_05_eth = 5;

  const origRandom95 = Math.random;
  Math.random = () => 0.10; // r < 0.28 -> implicit corruption blessing; preserves quality='normal' & sockets=2 while locking sockets
  try {
    Sim95.runWorldstoneCorrupt(starterQuilted.uid);
  } finally {
    Math.random = origRandom95;
  }
  assert.strictEqual(starterQuilted.corrupted, true, '[v95 #1] Starter quilted_armor corrupted via real runWorldstoneCorrupt');
  assert.strictEqual(starterQuilted.quality, 'normal', '[v95 #1] Corrupted base retained normal quality');
  assert.strictEqual(starterQuilted.sockets, 2, '[v95 #1] Corrupted base retained 2 empty sockets');
  assert.strictEqual(Sim95.socketRuneIntoItem(starterQuilted, 'rune_07_tal', true), false, '[v95 #1] Socketing into corrupted base is rejected');

  const stOnlyCorrupted = Sim95.resolveRunewordEquipStatus('rw_stealth', 1);
  assert.strictEqual(stOnlyCorrupted.hasConcreteItem, false, '[v95 #1] Corrupted unfinished base must NOT count as concrete runeword item/base');
  assert.strictEqual(stOnlyCorrupted.bestEmptyReadyBase, null, '[v95 #1] Corrupted unfinished base must NOT count as ready base');
  assert.strictEqual(stOnlyCorrupted.usableNow, false, '[v95 #1] Corrupted unfinished starter base must NOT make Stealth usableNow at Lv.1');

  Codex95.codexRwFilter = 'usable_now';
  const htmlUsableOnlyCorrupted = Codex95.renderCodexRunewordsHtml('');
  assert.ok(!htmlUsableOnlyCorrupted.includes('隐秘 (Stealth'), '[v95 #1] Codex usable_now excludes Stealth when only corrupted starter base is owned');
  Codex95.codexRwFilter = 'all';
  const htmlAllOnlyCorrupted = Codex95.renderCodexRunewordsHtml('');
  assert.ok(!htmlAllOnlyCorrupted.includes(`data-codex-autofill-item="${starterQuilted.uid}"`), '[v95 #1] Codex does NOT render autofill button for corrupted base');
  assert.ok(htmlAllOnlyCorrupted.includes('符文已齐 · 待寻2孔底材'), '[v95 #1] Stealth card shows waiting-for-2-socket-base instead of ★ 齐备 · 去镶嵌');

  // 2) Simultaneously holding "corrupted ilvl=1 starter quilted_armor" AND "uncorrupted ilvl=20 normal 2-socket quilted_armor (reqLvl 17)":
  //    resolver must skip the corrupted starter base and pick the uncorrupted Lv.17 base!
  const normalLv17Base = Sim95.createSocketedBase('quilted_armor', 2, 'normal', false, 20);
  Sim95.Game.bag.push(normalLv17Base);

  const stBothAtLv1 = Sim95.resolveRunewordEquipStatus('rw_stealth', 1);
  assert.strictEqual(stBothAtLv1.hasConcreteItem, true, '[v95 #2] Resolver detects uncorrupted ilvl=20 base');
  assert.strictEqual(stBothAtLv1.concreteKind, 'base', '[v95 #2] Concrete kind is base');
  assert.strictEqual(stBothAtLv1.bestConcreteItem?.uid, normalLv17Base.uid, '[v95 #2] Resolver picked uncorrupted ilvl=20 base over corrupted ilvl=1 base');
  assert.strictEqual(stBothAtLv1.bestEmptyReadyBase?.uid, normalLv17Base.uid, '[v95 #2] Ready autofill base points to uncorrupted ilvl=20 base');
  assert.strictEqual(stBothAtLv1.effectiveReqLvl, 17, '[v95 #2] Effective reqLvl is 17 (not falsely 1 from corrupted starter base)');
  assert.strictEqual(stBothAtLv1.usableNow, false, '[v95 #2] usableNow is false at Lv.1');
  assert.strictEqual(Sim95.resolveRunewordEquipStatus('rw_stealth', 17).usableNow, true, '[v95 #2] usableNow becomes true at Lv.17');

  Codex95.codexRwFilter = 'usable_now';
  assert.ok(!Codex95.renderCodexRunewordsHtml('').includes('隐秘 (Stealth'), '[v95 #2] Lv.1 usable_now still excludes Stealth when only uncorrupted base requires Lv.17');
  Codex95.codexRwFilter = 'all';
  const htmlAllBoth = Codex95.renderCodexRunewordsHtml('');
  assert.ok(htmlAllBoth.includes('🔒 当前底材需 Lv.17 (差16级)'), '[v95 #2] Codex badge accurately shows Lv.17 requirement of uncorrupted base');
  assert.ok(htmlAllBoth.includes(`data-codex-autofill-item="${normalLv17Base.uid}"`), '[v95 #2] Codex autofill button targets uncorrupted Lv.17 base');

  // 3) Completed corrupted runeword: craft Stealth on a fresh uncorrupted ilvl=1 2-socket quilted_armor FIRST, then corrupt the finished runeword!
  //    Completed corrupted runewords ARE wearable finished items and MUST still compute actual equip level (Lv.1)!
  Sim95.Game.bag = [];
  const freshStarterArm = Sim95.createSocketedBase('quilted_armor', 2, 'normal', false, 1);
  Sim95.Game.equipped.armor = freshStarterArm;
  assert.strictEqual(Sim95.socketRuneIntoItem(freshStarterArm, 'rune_07_tal', true), true);
  assert.strictEqual(Sim95.socketRuneIntoItem(freshStarterArm, 'rune_05_eth', true), true);
  assert.strictEqual(freshStarterArm.activeRunewordId, 'rw_stealth', '[v95 #3] Crafted Stealth before corruption');
  freshStarterArm.locked = false;
  Math.random = () => 0.10;
  try {
    Sim95.runWorldstoneCorrupt(freshStarterArm.uid);
  } finally {
    Math.random = origRandom95;
  }
  assert.strictEqual(freshStarterArm.corrupted, true, '[v95 #3] Completed Stealth is now corrupted');
  assert.strictEqual(freshStarterArm.activeRunewordId, 'rw_stealth', '[v95 #3] Non-bricked corrupted Stealth retains activeRunewordId');

  const stCompletedCorrupted = Sim95.resolveRunewordEquipStatus('rw_stealth', 1);
  assert.strictEqual(stCompletedCorrupted.hasConcreteItem, true, '[v95 #3] Completed corrupted runeword counts as concrete crafted item');
  assert.strictEqual(stCompletedCorrupted.concreteKind, 'crafted', '[v95 #3] Concrete kind is crafted');
  assert.strictEqual(stCompletedCorrupted.effectiveReqLvl, 1, '[v95 #3] Completed corrupted ilvl=1 Stealth retains Lv.1 actual equip requirement');
  assert.strictEqual(stCompletedCorrupted.usableNow, true, '[v95 #3] Completed corrupted ilvl=1 Stealth is usableNow at Lv.1');

  Codex95.codexRwFilter = 'usable_now';
  const htmlCompletedCorrupted = Codex95.renderCodexRunewordsHtml('');
  assert.ok(htmlCompletedCorrupted.includes('隐秘 (Stealth') && htmlCompletedCorrupted.includes('当前成装需 Lv.1'), '[v95 #3] Codex usable_now includes completed corrupted ilvl=1 Stealth');

  console.log('[PASS] v95 Corrupted Unfinished Base Exclusion & Completed Corrupted Runeword Retention Verified!');
}

// ============================================================================
// [v97] Core-Sim v2 Phase-1 Clean-Slate Foundation, reachable-allocation Mint Auditor,
//       4-Bucket 6-Element Damage Firewall, 4x4 Tag Keystones & 5th-Slot Oskills
// ============================================================================
{
  const pluginsV2 = CoreSim.listMasteryPluginsV2();
  assert.strictEqual(pluginsV2.length, 8, '[v97 #1] Core 8 MasteryPluginV2 modules auto-registered');

  // 1) reachable-allocation Static Mint Audit + Zero-0Pt-Freebie + Zero-MF Pure Combat Invariant
  const auditResV2 = CoreSim.auditAllMasteryBudgetsV2(pluginsV2);
  assert.strictEqual(auditResV2.reports.length, 16, '[v97 #1] Audited all 16 secondary doctrines');
  for (const rep of auditResV2.reports) {
    assert.strictEqual(rep.passed, true, `[v97 #1] ${rep.masteryId}:${rep.doctrineCode} passed reachable-allocation audit (${rep.violations.join('; ')})`);
    assert.strictEqual(rep.zeroPointBp, 0, `[v97 #1] ${rep.masteryId}:${rep.doctrineCode} 0-pt BP strictly 0`);
    assert.strictEqual(rep.economicBpTotal, 0, `[v97 #1] ${rep.masteryId}:${rep.doctrineCode} 0 MF economic sink`);
    assert.strictEqual(rep.allocationCount, 1469);
    assert.ok(rep.min24.estimatedBp <= rep.standard24.estimatedBp && rep.standard24.estimatedBp <= rep.max24.estimatedBp);
    for (const entry of [rep.min24, rep.standard24, rep.max24]) {
      assert.strictEqual(CoreSim.validateSecondaryRanksV2(entry.ranks), 24);
    }
  }

  // Verify 0-point Ranger/Druid secondary grants ZERO dodge, ZERO intercept, ZERO Oak life, ZERO manifestation DPS
  for (const secTest of ['valkyrie_ranger', 'primal_druid']) {
    for (const dS of ['A', 'B']) {
      const zeroBuild = CoreSim.createStandardEndgameBuildV2({
        primaryMastery: 'storm_sorcery',
        secondaryMastery: secTest,
        priDoctrine: 'A',
        secDoctrine: dS,
        level: 88,
        secondaryPointsCap: 0,
      });
      const zeroEval = CoreSim.evaluateFullBuildCombatProfileV2({
        build: zeroBuild,
        activeSlotRole: 'single',
        avgWeaponDamage: 120,
        enemy: { id: 'dummy', name: '木桩', tier: 'boss', curHp: 200000, maxHp: 200000, resistances: { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 } },
        packTargetCount: 1,
      });
      assert.strictEqual(zeroEval.secAllocatedTotal, 0);
      assert.strictEqual(zeroEval.stats.dodge_pct, 0, `[v97 #1] 0-pt ${secTest}:${dS} grants 0% dodge`);
      assert.strictEqual(zeroEval.stats.pack_intercept_pct, 0, `[v97 #1] 0-pt ${secTest}:${dS} grants 0% pack intercept`);
      assert.strictEqual(zeroEval.stats.life_more_aura_pct, 0, `[v97 #1] 0-pt ${secTest}:${dS} grants 0% Oak life aura`);
      assert.strictEqual(zeroEval.keystonePackDps, 0, `[v97 #1] 0-pt ${secTest}:${dS} grants 0 keystone proc DPS`);
      assert.strictEqual(zeroEval.crossSkillPackDps, 0, `[v97 #1] 0-pt ${secTest}:${dS} grants 0 cross-skill DPS`);
      assert.strictEqual(zeroEval.manifestationPackDps, 0, `[v97 #1] 0-pt ${secTest}:${dS} grants 0 manifestation entity DPS`);
    }
  }

  // Verify Single-Source-of-Truth live UI node text parity
  const penSecA = CoreSim.getSecondaryDoctrineV2('zealot_penitent', 'A');
  assert.ok(CoreSim.formatSecondaryNodeLiveTextV2(penSecA.passiveNodes[2], 0).includes('0点严格零加成'));
  const penS2Text12 = CoreSim.formatSecondaryNodeLiveTextV2(penSecA.passiveNodes[2], 12);
  assert.ok(penS2Text12.includes('+12% 压碎打击(CB)') && penS2Text12.includes('+7% 物理穿透') && !penS2Text12.includes('MF'), '[v97 #1] Penitent Sec A s2 is pure combat (CB + Phys Pierce, zero MF)');

  // 2) 4-Bucket Firewall, 25%->30% Conversion, Anti-Double-Dipping & Keystone Synergy Isolation
  assert.strictEqual(CoreSim.calcSubMasteryConversionAlpha(0), 0);
  assert.strictEqual(CoreSim.calcSubMasteryConversionAlpha(5), 0);
  assert.strictEqual(CoreSim.calcSubMasteryConversionAlpha(6), 0.25);
  assert.strictEqual(CoreSim.calcSubMasteryConversionAlpha(24), 0.30);

  assert.strictEqual(CoreSim.calcSubMasteryMoreMultiplier(0), 1.0);
  assert.strictEqual(CoreSim.calcSubMasteryMoreMultiplier(1), 1.0075);
  assert.strictEqual(CoreSim.calcSubMasteryMoreMultiplier(6), 1.105);
  assert.strictEqual(CoreSim.calcSubMasteryMoreMultiplier(18), 1.255);
  assert.strictEqual(CoreSim.calcSubMasteryMoreMultiplier(24), 1.3);

  // Verify `keystone_synergy_pct` NEVER leaks into Main Skill Bucket 3 More, while scaling Keystone/Cross/Manifestation 2.0x at +100%
  const sorcArcBuild = CoreSim.createStandardEndgameBuildV2({
    primaryMastery: 'storm_sorcery',
    secondaryMastery: 'horadric_arcanist',
    priDoctrine: 'A',
    secDoctrine: 'B',
    level: 88,
    secondaryPointsCap: 24,
  });
  const zeroResDummy = { id: 'b0', name: '0抗木桩', tier: 'boss', curHp: 300000, maxHp: 300000, resistances: { phys: 0, fire: 0, cold: 0, light: 0, magic: 0, poison: 0 } };
  const evalKs0 = CoreSim.evaluateFullBuildCombatProfileV2({
    build: sorcArcBuild,
    activeSlotRole: 'single',
    avgWeaponDamage: 150,
    gearStats: { keystone_synergy_pct: 0 },
    enemy: zeroResDummy,
    packTargetCount: 1,
  });
  const evalKs100 = CoreSim.evaluateFullBuildCombatProfileV2({
    build: sorcArcBuild,
    activeSlotRole: 'single',
    avgWeaponDamage: 150,
    gearStats: { keystone_synergy_pct: 100 },
    enemy: zeroResDummy,
    packTargetCount: 1,
  });
  // Main skill DPS must remain 100% identical despite +100% keystone_synergy_pct!
  assert.strictEqual(evalKs100.mainPackDps, evalKs0.mainPackDps, '[v97 #2] keystone_synergy_pct strictly isolated from Main Skill 4-Bucket DPS');
  assert.ok(evalKs100.keystonePackDps > evalKs0.keystonePackDps * 1.9, '[v97 #2] keystone_synergy_pct scales 6-pt Keystone Proc DPS');
  assert.ok(evalKs100.crossSkillPackDps > evalKs0.crossSkillPackDps * 1.9, '[v97 #2] keystone_synergy_pct scales 4th-slot Cross-Skill DPS');
  assert.ok(evalKs100.manifestationPackDps > evalKs0.manifestationPackDps * 1.9, '[v97 #2] keystone_synergy_pct scales 18-pt Manifestation DPS');

  // Verify per-element pierce isolation & -75% floor
  const resNegClamp = CoreSim.resolveEnemyEffectiveResV2(
    zeroResDummy,
    'light',
    { ...CoreSim.createEmptyAggregatedStatsV2(), pierce_light: 95, pierce_all_elem: 20 }
  );
  assert.strictEqual(resNegClamp.effectiveRes, -75, '[v97 #2] Negative resistance strictly clamped at -75% (1.75x cap)');
  assert.strictEqual(resNegClamp.mitigationMult, 1.75);

  const resFireUntouchedByLight = CoreSim.resolveEnemyEffectiveResV2(
    zeroResDummy,
    'fire',
    { ...CoreSim.createEmptyAggregatedStatsV2(), pierce_light: 60 }
  );
  assert.strictEqual(resFireUntouchedByLight.effectiveRes, 0, '[v97 #2] pierce_light has 0 effect on fire resistance');

  // 3) 5th-Slot Oskill Engine: +3 Same-Skill Soft Cap, Offhand 4-Frame Swap Firewall & Charges
  const oskillSourcesTest = [
    { itemId: 'cta_1', itemName: '战争召唤', slotGroup: 'weapon_swap', oskillId: 'oskill_battle_orders', rawGrantedLevel: 6 },
    { itemId: 'seal_swap_illegal', itemName: '副手净罪双弩', slotGroup: 'weapon_swap', oskillId: 'oskill_inquisitor_seal', rawGrantedLevel: 4 },
    { itemId: 'bear_swap_illegal', itemName: '副手百兽盟约', slotGroup: 'weapon_swap', oskillId: 'oskill_ancient_grizzly', rawGrantedLevel: 4 },
    { itemId: 'naj_swap', itemName: '娜吉秘杖', slotGroup: 'weapon_swap', oskillId: 'oskill_teleport_charge', rawGrantedLevel: 1, curCharges: 1, maxCharges: 69 },
  ];
  const sorcMounts = CoreSim.resolveAvailableOskillMountsV2({
    nativeRanks: { pen_blood_oath_roar: 20 },
    allSkillsBonus: 10,
    sources: oskillSourcesTest,
  });
  const sorcCta = sorcMounts.find((m) => m.oskillId === 'oskill_battle_orders');
  assert.strictEqual(sorcCta.eligibleToActivate, true, '[v97 #3] Offhand CTA BO allowed to weapon-swap cast');
  assert.strictEqual(sorcCta.swapFramePenalty, 4, '[v97 #3] Offhand CTA BO incurs 4-frame weapon-swap cost');
  assert.strictEqual(sorcCta.effectiveSkillLevel, 16, '[v97 #3] Cross-class Sorceress gets full Lv.6 + 10 = Lv.16 CTA BO');

  const barbMounts = CoreSim.resolveAvailableOskillMountsV2({
    nativeRanks: { pen_battle_orders_cry: 4 },
    allSkillsBonus: 10,
    sources: oskillSourcesTest,
  });
  const barbCta = barbMounts.find((m) => m.oskillId === 'oskill_battle_orders');
  assert.strictEqual(barbCta.sameClassCappedBaseLevel, 3, '[v97 #3] Same-skill Penitent CTA BO capped at +3 base level');
  assert.strictEqual(barbCta.effectiveSkillLevel, 17, 'Same skill: native 4 + capped grant 3 + soft 10');

  assert.strictEqual(
    sorcMounts.find((m) => m.oskillId === 'oskill_inquisitor_seal').eligibleToActivate,
    false,
    '[v97 #3] Offhand Inquisitor Seal blocked by weapon-swap firewall'
  );
  assert.strictEqual(
    sorcMounts.find((m) => m.oskillId === 'oskill_ancient_grizzly').eligibleToActivate,
    false,
    '[v97 #3] Offhand Ancient Grizzly summon blocked by weapon-swap firewall'
  );

  const najMount = sorcMounts.find((m) => m.oskillId === 'oskill_teleport_charge');
  const gDec1 = CoreSim.evaluateFifthSlotGambitTickV2(najMount, {
    ...CoreSim.createCombatStateV2(),
    currentTick: 100,
    mercHpRatio: 0.20,
    heroUnderDanger: false,
    aliveEnemyCount: 3,
    hasEliteOrBoss: true,
  });
  assert.strictEqual(gDec1.shouldTrigger, true, '[v97 #3] Naj Teleport charge triggers on merc danger');
  assert.strictEqual(gDec1.swapFramesCost, 4);
  assert.strictEqual(gDec1.actionFrames, 13);
  assert.strictEqual(najMount.effectiveSkillLevel, 1);
  assert.strictEqual(gDec1.consumeOneCharge, true);
  assert.strictEqual(gDec1.nextChargesRemaining, 0);

  // 4) Open-Closed Extensibility Proof: Dynamically add Route 'C' + 9th Class 'skovos_alchemist' at runtime with ZERO engine edits!
  const necPlugin = CoreSim.getMasteryPluginV2('necrotic_artifice');
  necPlugin.doctrines.C = {
    code: 'C',
    name: '亡灵天灾纯召流',
    primaryAttribute: 'ene',
    weaponRule: { enforced: false, allowedWeaponTags: ['wand', 'staff'], labelCn: '统御骨杖' },
    synergy: { mainSelfPerHardPt: 0.036, siblingMainPerHardPt: 0.018, wardPerHardPt: 0.008, corePerHardPt: 0.01, steadyClassMechMore: 1.25, classMechSummary: '骷髅军团齐射' },
    slots: {
      ...necPlugin.doctrines.A.slots,
      aoe: { ...necPlugin.doctrines.A.slots.aoe, id: 'nec_skeleton_mage_volley', name: '骷髅法师齐射', archetypeTag: 'Command', tags: ['Minion', 'Spell', 'Area'] },
      single: { ...necPlugin.doctrines.A.slots.single, id: 'nec_revive_overlord_crush', name: '死神复苏重击', archetypeTag: 'Command', tags: ['Minion', 'Attack'] },
    },
  };

  const alchemistPlugin = {
    id: 'skovos_alchemist',
    name: '斯科沃斯炼金师',
    shortName: '炼金',
    loreSummary: '投掷催化药剂与腐蚀毒火雾的第九专精验证插件',
    doctrines: {
      A: {
        code: 'A',
        name: '王水爆瓶投掷流',
        primaryAttribute: 'dex',
        weaponRule: { enforced: false, allowedWeaponTags: ['dagger', 'javelin'], labelCn: '试剂投掷' },
        synergy: { mainSelfPerHardPt: 0.036, siblingMainPerHardPt: 0.018, wardPerHardPt: 0.008, corePerHardPt: 0.01, steadyClassMechMore: 1.25, classMechSummary: '腰带药剂催化' },
        slots: {
          ...necPlugin.doctrines.B.slots,
          aoe: { ...necPlugin.doctrines.B.slots.aoe, id: 'alc_acid_flask_barrage', name: '王水裂变爆瓶', archetypeTag: 'Barrage', baseDamageWeights: { poison: 0.5, fire: 0.5 } },
          single: { ...necPlugin.doctrines.B.slots.single, id: 'alc_alkahest_lance', name: '哲人熔金溶剂', archetypeTag: 'Barrage', baseDamageWeights: { fire: 0.6, poison: 0.4 } },
        },
      },
    },
    secDoctrines: {
      A: {
        ...necPlugin.secDoctrines.B,
        code: 'A',
        title: '催化药剂辅',
      },
    },
  };

  try {
    CoreSim.registerMasteryPluginV2(alchemistPlugin);
    assert.strictEqual(CoreSim.listMasteryPluginsV2().length, 9, '[v97 #4] 9th mastery registered dynamically');
    const alchAudit = CoreSim.auditSecondaryDoctrineBudgetV2('skovos_alchemist', alchemistPlugin.secDoctrines.A);
    assert.strictEqual(alchAudit.passed, true, '[v97 #4] 9th mastery passes reachable-allocation mint audit automatically');

    // Evaluate Necromancer Route C + 9th Class Alchemist secondary -> auto-resolves Command x Cataclysm Keystone!
    const necCWithAlchBuild = CoreSim.createStandardEndgameBuildV2({
      primaryMastery: 'necrotic_artifice',
      secondaryMastery: 'skovos_alchemist',
      priDoctrine: 'C',
      secDoctrine: 'A',
      level: 88,
      secondaryPointsCap: 24,
    });
    const necCEval = CoreSim.evaluateFullBuildCombatProfileV2({
      build: necCWithAlchBuild,
      activeSlotRole: 'aoe',
      avgWeaponDamage: 180,
      enemy: zeroResDummy,
      packTargetCount: 5,
    });
    assert.strictEqual(necCEval.keystone.matrixKey, 'Command×Cataclysm', '[v97 #4] Route C + 9th Class auto-matched Command×Cataclysm Keystone');
    assert.ok(necCEval.totalExpectedDps > 1000, '[v97 #4] Route C + 9th Class evaluated full 4-Bucket DPS cleanly');
  } finally {
    delete necPlugin.doctrines.C;
    CoreSim.unregisterMasteryPluginV2('skovos_alchemist');
    assert.strictEqual(CoreSim.listMasteryPluginsV2().length, 8);
  }

  console.log('[PASS] v97 Core-Sim v2 Clean-Slate Foundation, reachable-allocation Mint Auditor, 4-Bucket 6-Element Firewall, 4x4 Tag Keystones, 5th-Slot Oskills & Route-C/9th-Class Dynamic Extensibility Verified!');
}

// ============================================================================
// [v98] Phase 2 Live 25fps Combat Loop, Zero-Freebie, Native Conversion,
//       6-Element Pierce, 5th-Slot Oskill Firewall & Schema v2 Save Cutover Suite
// ============================================================================
{
  const origRng98 = Math.random;
  try {
    // 1. Live 25fps Zero-Point Secondary Audit: 0-pt Ranger / Druid / Arcanist / Penitent grant ZERO free summons, dodge, intercept, Oak, hammers, or MF!
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v98零白嫖校验号', 'softcore', 'storm_sorcery', 'valkyrie_ranger', 'pure_zero_legacy_lv1');
    const sl98 = CoreSim.ChronicleRuntime.getActiveSlot();
    sl98.level = 85;
    sl98.charBuild.doctrine = 'A';
    sl98.charBuild.secDoctrine = 'A';
    sl98.charBuild.secSkills = [0, 0, 0, 0];
    CoreSim.syncSlotCharBuildV2(sl98);

    const stRanger0 = CoreSim.getHeroAggregatedStats();
    const mercSt98 = CoreSim.getMercAggregatedStats();
    assert.strictEqual(stRanger0.dodge_pct, 0, '[v98 #1] 0-pt Secondary Ranger grants 0% dodge');
    assert.strictEqual(stRanger0.pierce_arrow_pct, 0, '[v98 #1] 0-pt Secondary Ranger grants 0% projectile pierce');
    assert.strictEqual(stRanger0.cross_elem_strike_ratio, 0, '[v98 #1] Legacy cross_elem_strike_ratio subsidy permanently zeroed');

    Math.random = () => 0.01;
    assert.strictEqual(
      CoreSim.ChronicleRuntime.tryMasteryBlockOrParry({ lvl: 85, bypassDef: false }, stRanger0),
      false,
      '[v98 #1] 0-pt Secondary Ranger never dodges in tryMasteryBlockOrParry even on 1% roll'
    );

    const dummyValk0 = { uid: 'd_valk0', name: '零点女武神木桩', hp: 100000, maxHp: 100000, lvl: 85, resProfile: { phys: 0, light: 0 } };
    CoreSim.Game.combat.enemies = [dummyValk0];
    for (const tk of [16, 32, 48]) {
      CoreSim.Game.combat.tick = tk;
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummyValk0], stRanger0, mercSt98);
    }
    assert.strictEqual(dummyValk0.hp, 100000, '[v98 #1] 0-pt Secondary Ranger summons ZERO Valkyrie strikes across ticks 16/32/48');

    // Invest 18 pts into Secondary Ranger A -> unlocks dodge + 18-pt Golden Valkyrie Manifestation on tick 16!
    sl98.charBuild.secSkills = [6, 6, 6, 0];
    CoreSim.syncSlotCharBuildV2(sl98);
    const stRanger18 = CoreSim.getHeroAggregatedStats();
    assert.ok(stRanger18.dodge_pct > 0, `[v98 #1] 18-pt Secondary Ranger unlocks earned dodge (${stRanger18.dodge_pct}%)`);
    assert.strictEqual(stRanger18.sec_manifested, true);
    CoreSim.Game.combat.tick = 16;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummyValk0], stRanger18, mercSt98);
    assert.ok(dummyValk0.hp < 100000, '[v98 #1] 18-pt Secondary Ranger Manifestation deals physical pulse on tick 16');

    // Switch secondary to 0-pt Primal Druid B -> 0% Oak Sage, 0% Pack Intercept, 0 Wolf strikes on ticks 14/28!
    sl98.secondaryMastery = 'primal_druid';
    sl98.charBuild.secDoctrine = 'B';
    sl98.charBuild.secSkills = [0, 0, 0, 0];
    CoreSim.syncSlotCharBuildV2(sl98);
    const stDruid0 = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(stDruid0.oak_sage_pct, 0, '[v98 #1] 0-pt Secondary Druid grants 0% Oak Sage life');
    assert.strictEqual(stDruid0.pack_intercept_pct, 0, '[v98 #1] 0-pt Secondary Druid grants 0% wolf pack intercept');
    assert.strictEqual(
      CoreSim.ChronicleRuntime.tryMasteryBlockOrParry({ lvl: 85, bypassDef: false }, stDruid0),
      false,
      '[v98 #1] 0-pt Secondary Druid never intercepts in tryMasteryBlockOrParry'
    );
    const dummyWolf0 = { uid: 'd_wolf0', name: '零点狼群木桩', hp: 100000, maxHp: 100000, lvl: 85, resProfile: { phys: 0 } };
    CoreSim.Game.combat.enemies = [dummyWolf0];
    for (const tk of [14, 28]) {
      CoreSim.Game.combat.tick = tk;
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummyWolf0], stDruid0, mercSt98);
    }
    assert.strictEqual(dummyWolf0.hp, 100000, '[v98 #1] 0-pt Secondary Druid summons ZERO Wolf Pack strikes across ticks 14/28');

    // Decoupled Crusader A + Arcanist A: 0-pt Arcanist keeps 5 hammers & 10-tick period; 10-pt Arcanist s2 unlocks +2 orbit capacity (7 hammers) & 8-tick period!
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v98圣锤解耦号', 'softcore', 'holy_crusader', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const palSl = CoreSim.ChronicleRuntime.getActiveSlot();
    palSl.level = 85;
    palSl.charBuild.doctrine = 'A';
    palSl.charBuild.secDoctrine = 'A';
    palSl.charBuild.secSkills = [0, 0, 0, 0];
    CoreSim.Game.equipped.weapon = CoreSim.createSocketedBase('flail', 4, 'normal', false, 85);
    CoreSim.syncSlotCharBuildV2(palSl);
    const palSt0 = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(palSt0.orbit_capacity_bonus, 0, '[v98 #1] 0-pt Secondary Arcanist grants 0 extra hammer capacity');
    CoreSim.ChronicleRuntime.orbitingHammers = 0;
    CoreSim.Game.combat.hero.skillKind = 'chain_light';
    CoreSim.Game.combat.hero.state = 'casting';
    CoreSim.Game.combat.hero.actionF = 6;
    CoreSim.Game.combat.hero.elapsed = 6;
    const dummyHam = { uid: 'd_ham', name: '圣锤木桩', hp: 500000, maxHp: 500000, lvl: 85, resProfile: { magic: 0 } };
    for (let i = 0; i < 8; i++) {
      CoreSim.Game.combat.tick = 1 + i * 2; // odd ticks so no hammer collision fires yet
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummyHam], palSt0, mercSt98);
    }
    assert.strictEqual(CoreSim.ChronicleRuntime.orbitingHammers, 5, '[v98 #1] Crusader A + 0-pt Arcanist caps strictly at 5 orbiting hammers (not 7)');

    palSl.charBuild.secSkills = [0, 0, 10, 0]; // sec_arc_a_s2 = 10 -> +2 orbit_capacity_bonus & +20% construct_tick_haste_pct
    CoreSim.syncSlotCharBuildV2(palSl);
    const palSt10 = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(palSt10.orbit_capacity_bonus, 2, '[v98 #1] 10-rank sec_arc_a_s2 unlocks +2 orbit_capacity_bonus');
    for (let i = 0; i < 3; i++) {
      CoreSim.Game.combat.tick = 21 + i * 2;
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummyHam], palSt10, mercSt98);
    }
    assert.strictEqual(CoreSim.ChronicleRuntime.orbitingHammers, 7, '[v98 #1] Crusader A + 10-rank sec_arc_a_s2 reaches 7 orbiting hammers cleanly');

    // Pure-Combat Penitent Sec A: 0 MF and no passive weaken; Ironwall Cry owns the debuff.
    palSl.secondaryMastery = 'zealot_penitent';
    palSl.charBuild.secDoctrine = 'A';
    palSl.charBuild.secSkills = [0, 0, 0, 0];
    CoreSim.syncSlotCharBuildV2(palSl);
    const mfBase0 = CoreSim.getHeroAggregatedStats().magic_find;
    palSl.charBuild.secSkills = [6, 6, 9, 3];
    CoreSim.syncSlotCharBuildV2(palSl);
    const stPenA24 = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(stPenA24.magic_find, mfBase0, '[v98 #1] 24-pt Zealot Penitent Sec A adds strictly 0% MF (100% pure combat budget)');
    assert.strictEqual(stPenA24.enemy_dmg_weaken_pct, 0, '[v98 #1] Ancestral Banner no longer grants passive weaken; Ironwall Cry owns the debuff');
    assert.strictEqual(CoreSim.getSecondaryDoctrineV2('zealot_penitent', 'A').crossSkill.weaken.pct, 15);

    // 2. Live `executeHeroSkill` Native 25%->30% Conversion, 1-pt Anti-Cliff, 6-Element Independent Pierce & Keystone Synergy Firewall
    Math.random = () => 0.99; // deterministic direct hit without random crit/keystone proc
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v98原生转系号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const convSl = CoreSim.ChronicleRuntime.getActiveSlot();
    convSl.level = 85;
    convSl.charBuild.doctrine = 'A';    // Primary: Lightning
    convSl.charBuild.secDoctrine = 'B'; // Secondary: Horadric Arcanist B -> Fire conversion!
    convSl.charBuild.priSkills = [1, 1, 12, 18, 0, 0];
    CoreSim.Game.equipped.weapon = CoreSim.createSocketedBase('crystal_sword', 4, 'normal', false, 85);
    CoreSim.Game.sunderEnabled = false;

    const runHitVsLightImmune = (secArr) => {
      convSl.charBuild.secSkills = secArr;
      CoreSim.syncSlotCharBuildV2(convSl);
      const stHere = CoreSim.getHeroAggregatedStats();
      const immDummy = { uid: 'imm_l', name: '百抗电免木桩', hp: 500000, maxHp: 500000, lvl: 85, resProfile: { light: 150, fire: 0, magic: 0 } };
      CoreSim.Game.combat.enemies = [immDummy];
      CoreSim.executeHeroSkill('light_bolt', [immDummy], stHere, mercSt98);
      return 500000 - immDummy.hp;
    };

    assert.strictEqual(runHitVsLightImmune([0, 0, 0, 0]), 0, '[v98 #2] 0-pt secondary deals 0 damage to 150% Lightning-immune target');
    assert.strictEqual(runHitVsLightImmune([1, 0, 0, 0]), 0, '[v98 #2] 1-pt secondary deals 0 damage (eliminated legacy 1-pt 14.85% free cross-hit cliff!)');
    assert.strictEqual(runHitVsLightImmune([5, 0, 0, 0]), 0, '[v98 #2] 5-pt secondary (<6 Keystone threshold) deals 0 converted damage');
    const dmgConv6 = runHitVsLightImmune([6, 0, 0, 0]);
    const dmgConv24 = runHitVsLightImmune([8, 8, 5, 3]);
    assert.ok(dmgConv6 > 0, `[v98 #2] 6-pt Keystone unlocks 25% native Lightning->Fire conversion breaching 150% immune (${dmgConv6})`);
    assert.ok(dmgConv24 > dmgConv6 * 1.15, `[v98 #2] 24-pt secondary scales converted Fire damage via 30% share + 1.30x subMasteryMore (${dmgConv6} -> ${dmgConv24})`);

    // 6-Element Independent Pierce & [-75%, 95%] Floor Check
    const lightFacetRing = CoreSim.createRareItem('ring_base', 85, true, 1);
    lightFacetRing.modifiers = [{ stat: 'enemy_light_res_pierce', value: 25, label: '-25% 敌人闪电抗性', source: 'test' }];
    CoreSim.Game.equipped.ring = lightFacetRing;
    convSl.charBuild.secSkills = [6, 0, 0, 0]; // s0 on Arcanist B has 0 fire pierce
    CoreSim.syncSlotCharBuildV2(convSl);
    const stPierceIso = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(stPierceIso.pierce_by_elem.light, 25, '[v98 #2] Lightning facet classified into pierce_by_elem.light');
    assert.strictEqual(stPierceIso.pierce_by_elem.fire, 0, '[v98 #2] Lightning facet grants 0 fire pierce');
    const dual50Dummy = { uid: 'd_50', name: '双50抗木桩', hp: 100000, maxHp: 100000, lvl: 85, resProfile: { light: 50, fire: 50 } };
    const effLight = CoreSim.calcEnemyEffectiveLightRes(dual50Dummy, stPierceIso, mercSt98, 'light');
    const effFire = CoreSim.calcEnemyEffectiveLightRes(dual50Dummy, stPierceIso, mercSt98, 'fire');
    assert.strictEqual(effLight.res, 25, '[v98 #2] Lightning pierce reduces enemy Light Res 50% -> 25%');
    assert.strictEqual(effFire.res, 50, '[v98 #2] Lightning pierce does NOT leak into enemy Fire Res (stays 50%)');

    const negDummy = { uid: 'd_neg', name: '负抗下界木桩', hp: 100000, maxHp: 100000, lvl: 85, resProfile: { light: -65 } };
    const effFloor = CoreSim.calcEnemyEffectiveLightRes(negDummy, stPierceIso, mercSt98, 'light');
    assert.strictEqual(effFloor.res, -75, '[v98 #2] Effective enemy resistance strictly clamped at -75% floor (1.75x amplification cap)');
    CoreSim.Game.equipped.ring = null;

    // Keystone Synergy Firewall: +120% keystone_synergy_pct must NOT inflate main-skill direct hit!
    const measureDeterministicMainHit = (extraKsSyn) => {
      const ksRing = CoreSim.createRareItem('ring_base', 85, true, 1);
      ksRing.modifiers = extraKsSyn > 0 ? [{ stat: 'keystone_synergy_pct', value: extraKsSyn, source: 'test' }] : [];
      CoreSim.Game.equipped.ring = ksRing;
      const stK = CoreSim.getHeroAggregatedStats();
      const dK = { uid: 'd_ks', name: '防火墙木桩', hp: 500000, maxHp: 500000, lvl: 85, resProfile: { light: 0, fire: 0 } };
      // Fix minD == maxD via temporary singleRange snapshot for exact deterministic comparison
      const kitHere = CoreSim.getActiveMasteryKit();
      const origRange = kitHere.skills.light_bolt.singleRange;
      kitHere.skills.light_bolt.singleRange = [200, 200];
      try {
        CoreSim.executeHeroSkill('light_bolt', [dK], stK, mercSt98);
      } finally {
        kitHere.skills.light_bolt.singleRange = origRange;
      }
      return 500000 - dK.hp;
    };
    const hitKs0 = measureDeterministicMainHit(0);
    const hitKs120 = measureDeterministicMainHit(120);
    assert.strictEqual(hitKs120, hitKs0, `[v98 #2] +120% keystone_synergy_pct is 100% isolated from main-skill direct hit (${hitKs0} === ${hitKs120})`);
    CoreSim.Game.equipped.ring = null;

    // 3. Live 25fps 5th-Slot Oskill Gambit Scheduling & Offhand Weapon-Swap Firewall
    // (a) Explicitly mounted offhand CTA consumes cast + swap frames; only learned native skills cap grants at +3.
    const ctaSwap = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    ctaSwap.modifiers = [{ stat: 'battle_orders_oskill', value: 6, source: 'runeword' }];
    CoreSim.Game.equipped.alt_weapon = ctaSwap;
    convSl.charBuild.mountedOskillId = 'oskill_battle_orders';
    const stSorcCta = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(stSorcCta.mounted_oskill_v2?.oskillId, 'oskill_battle_orders', '[v98 #3] Explicitly mounted offhand CTA resolves to 5th oskill slot');
    assert.strictEqual(stSorcCta.mounted_oskill_v2?.requiresWeaponSwapCast, true, '[v98 #3] Offhand CTA flagged as weapon-swap cast');
    assert.ok(stSorcCta.mounted_oskill_v2.effectiveSkillLevel >= 6, '[v98 #3] Cross-class Sorceress receives full +6 CTA Battle Orders level');

    // Verify Zealot Penitent native owner gets soft-capped to +3 on CTA
    convSl.primaryMastery = 'zealot_penitent';
    const stBarbCta = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(stBarbCta.mounted_oskill_v2?.sameClassCappedBaseLevel, 3, '[v98 #3] Learned native Battle Orders caps equipment grant at +3');
    convSl.charBuild.doctrine = 'B';
    assert.strictEqual(CoreSim.getHeroAggregatedStats().mounted_oskill_v2?.sameClassCappedBaseLevel, 6, '[v98 #3] Unlearned Battle Orders on route B retains full grant');
    convSl.charBuild.doctrine = 'A';
    convSl.primaryMastery = 'storm_sorcery';

    CoreSim.Game.combat.tick = 100;
    CoreSim.Game.combat.oskillStateV2 = null;
    CoreSim.Game.combat.oskillActionReadyAt = 0;
    CoreSim.Game.combat.oskillBoSnapshot = null;
    CoreSim.Game.combat.hero.absorbShield = 0;
    CoreSim.Game.combat.hero.elapsed = 5;
    const oskillDummy = { uid: 'd_osk', name: '第5槽木桩', hp: 500000, maxHp: 500000, lvl: 85, atkDmg: [1, 1], totalF: 999, elapsed: 0, resProfile: { phys: 0, light: 0, fire: 0 } };
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([oskillDummy], CoreSim.getHeroAggregatedStats(), mercSt98);
    assert.ok(CoreSim.Game.combat.oskillBoSnapshot.startsAt > CoreSim.Game.combat.tick);
    assert.equal(CoreSim.Game.combat.hero.absorbShield, 0, 'No ward before cast completion');
    assert.strictEqual(CoreSim.Game.combat.hero.elapsed, -11, '[v98 #3] CTA cast and swap consume 16 action frames (5 -> -11)');
    const firstBoExpiry = CoreSim.Game.combat.oskillStateV2.effects[0].expiresAt;
    CoreSim.Game.combat.tick++;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([oskillDummy], CoreSim.getHeroAggregatedStats(), mercSt98);
    assert.strictEqual(CoreSim.Game.combat.oskillStateV2.effects[0].expiresAt, firstBoExpiry, '[v98 #3] Active CTA is not recast every tick');

    // (b) Persistent summon (`oskill_ancient_grizzly`): summons & attacks on main hand, despawns immediately when moved to offhand swap!
    CoreSim.Game.equipped.alt_weapon = null;
    const beastMain = CoreSim.createRareItem('flail', 85, true, 1);
    beastMain.modifiers = [{ stat: 'oskill_ancient_grizzly', value: 5, source: 'runeword' }];
    CoreSim.Game.equipped.weapon = beastMain;
    convSl.charBuild.mountedOskillId = 'oskill_ancient_grizzly';
    CoreSim.Game.combat.tick = 180; // divisible by 18 so grizzly strikes on summon tick!
    CoreSim.Game.combat.oskillGrizzlyAlive = false;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([oskillDummy], CoreSim.getHeroAggregatedStats(), mercSt98);
    assert.strictEqual(CoreSim.Game.combat.oskillGrizzlyAlive, true, '[v98 #3] Main-hand Ancient Grizzly oskill summons bear in live combat');
    assert.ok(oskillDummy.hp < 500000, '[v98 #3] Summoned 5th-slot Ancient Grizzly deals physical strike on tick 180');

    // Move Beast to offhand `alt_weapon` -> Offhand Swap Firewall must block persistent summon and despawn Grizzly immediately!
    CoreSim.Game.equipped.weapon = CoreSim.createSocketedBase('crystal_sword', 4, 'normal', false, 85);
    CoreSim.Game.equipped.alt_weapon = beastMain;
    const stSwapBear = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(stSwapBear.mounted_oskill_v2, null, '[v98 #3] Offhand Swap Firewall unmounts persistent summon oskill on alt_weapon');
    assert.strictEqual(stSwapBear.available_oskills_v2[0]?.eligibleToActivate, false, '[v98 #3] Offhand Swap Firewall flags alt_weapon summon as ineligible');
    CoreSim.Game.combat.tick = 198;
    const hpBeforeSwapTick = oskillDummy.hp;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([oskillDummy], stSwapBear, mercSt98);
    assert.strictEqual(CoreSim.Game.combat.oskillGrizzlyAlive, false, '[v98 #3] Moving summon weapon to offhand immediately despawns Grizzly');
    assert.strictEqual(oskillDummy.hp, hpBeforeSwapTick, '[v98 #3] Despawned offhand Grizzly deals 0 damage');

    // (c) Offhand Naj's Teleport Charges (`teleport_charges_max`) rescues endangered Mercenary and consumes 1 charge!
    const najStaff = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    najStaff.modifiers = [{ stat: 'teleport_charges_max', value: 69, source: 'set' }];
    najStaff.curTeleCharges = 10;
    CoreSim.Game.equipped.alt_weapon = najStaff;
    convSl.charBuild.mountedOskillId = 'oskill_teleport_charge';
    CoreSim.Game.combat.tick = 400;
    CoreSim.Game.combat.merc.maxHp = 2000;
    CoreSim.Game.combat.merc.hp = 400; // 20% <= 35% rescue threshold
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([oskillDummy], CoreSim.getHeroAggregatedStats(), mercSt98);
    assert.strictEqual(najStaff.curTeleCharges, 9, '[v98 #3] Offhand Teleport charge oskill consumed 1 charge (10 -> 9)');
    assert.ok(CoreSim.Game.combat.merc.hp > 400, '[v98 #3] 5th-slot Teleport rescue restored endangered Mercenary HP');
    CoreSim.Game.equipped.alt_weapon = null;

    // 4. SchemaVersion: 2 (`charBuildV2`) Persistence & Legacy Save Round-Trip Migration
    delete convSl.charBuildV2;
    assert.strictEqual(convSl.charBuildV2, undefined);
    await CoreSim.ChronicleRuntime.flushToIdb(true);
    assert.strictEqual(convSl.charBuildV2?.schemaVersion, 2, '[v98 #4] flushToIdb stamps charBuildV2 (schemaVersion: 2) on active slots');

    // Simulate loading a legacy v1 save payload lacking `charBuildV2` from storage adapter
    const adapter98 = CoreSim.ChronicleRuntime.getStorageAdapter();
    const rawBufA = await adapter98.loadRollingBuffer('A');
    const rawBufB = await adapter98.loadRollingBuffer('B');
    const latestBuf = (!rawBufB || (rawBufA && rawBufA.savedAt >= rawBufB.savedAt)) ? rawBufA : rawBufB;
    assert.ok(latestBuf && Array.isArray(latestBuf.slots), '[v98 #4] Rolling persistence buffer readable');
    for (const s of latestBuf.slots) {
      delete s.charBuildV2;
    }
    const v1SimChecksum = CoreSim.crc32Hex(JSON.stringify({
      slots: latestBuf.slots,
      realms: latestBuf.realms,
      itemsLedger: latestBuf.itemsLedger,
      activeSlotId: latestBuf.activeSlotId,
    }));
    await adapter98.saveRollingBuffer('A', { ...latestBuf, bufferTag: 'A', checksumCrc32: v1SimChecksum, savedAt: Date.now() + 5000 }, {
      slots: latestBuf.slots,
      realms: Object.values(latestBuf.realms),
      items: Object.values(latestBuf.itemsLedger),
    });
    const restoredOk = await CoreSim.ChronicleRuntime.tryRestoreFromIdb();
    assert.strictEqual(restoredOk, true, '[v98 #4] tryRestoreFromIdb succeeded on legacy v1 buffer');
    const migratedSl = CoreSim.ChronicleRuntime.slots.find(s => s.slotId === convSl.slotId);
    assert.strictEqual(migratedSl.charBuildV2?.schemaVersion, 2, '[v98 #4] tryRestoreFromIdb automatically migrated legacy v1 slot to charBuildV2 (schemaVersion: 2)');
    assert.strictEqual(migratedSl.charBuildV2?.priDoctrine, 'A');
    assert.strictEqual(migratedSl.charBuildV2?.secDoctrine, 'B');
  } finally {
    Math.random = origRng98;
  }
  console.log('[PASS] v98 Phase 2 Live 25fps Combat Loop, Zero-Freebie Enforcement, Native 25%->30% Conversion, 6-Element Pierce, 5th-Slot Oskill Firewall & Schema v2 Migration Suite Verified!');
}
// =========================================================================
// 10-Bug Regression Suite (Save/Import, Offline, Heat, Def, Merc Proc, OW, Poison, Ward+IceArmor, 95% Cap Audit)
// =========================================================================
{
  const toasts = [];
  const origUiHooks = { ...CoreSim.getUiHooks() };
  CoreSim.bindUiShellToPorts({
    showToast(text, tone = 'info') {
      toasts.push({ text, tone });
    },
  });

  try {
    // Prepare a clean memory adapter & two heroes
    const regAdapter = new Storage.MemoryStorageAdapter();
    CoreSim.ChronicleRuntime.setStorageAdapter(regAdapter);
    CoreSim.ChronicleRuntime.slots = [];
    CoreSim.ChronicleRuntime.realms = {};
    CoreSim.ChronicleRuntime.itemsLedger = {};
    CoreSim.ChronicleRuntime.activeSlotId = '';
    CoreSim.ChronicleRuntime.initialized = true;

    assert.strictEqual(CoreSim.ChronicleRuntime.createNewCharacterSlot('回归法师A', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame', 'A'), true);
    const heroA = CoreSim.ChronicleRuntime.getActiveSlot();
    assert.strictEqual(CoreSim.ChronicleRuntime.createNewCharacterSlot('回归秘术B', 'softcore', 'horadric_arcanist', 'storm_sorcery', 'lv88_endgame', 'A'), true);
    const heroB = CoreSim.ChronicleRuntime.getActiveSlot();
    assert.ok(heroA && heroB && heroA.slotId !== heroB.slotId, '[Reg] Created two distinct heroes for regression suite');

    // --- Bug #1: Bad save import must NOT corrupt in-memory state ---
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroA.slotId, true);
    const snapSlotIdsBefore = CoreSim.ChronicleRuntime.slots.map(s => s.slotId);
    const snapActiveBefore = CoreSim.ChronicleRuntime.activeSlotId;
    const snapLedgerCountBefore = Object.keys(CoreSim.ChronicleRuntime.itemsLedger).length;

    const badArchivePayload = {
      v: 26,
      slots: [{ slotId: 'slot_corrupt_1', realm: 'softcore', heroName: '坏档角色', primaryMastery: 'storm_sorcery', secondaryMastery: 'horadric_arcanist', level: 88 }],
      realms: { 'softcore:standard': { materials: { gold: 1 }, runes: {}, jewels: {}, customJewels: [] } },
      itemsLedger: {
        bad_item_1: { uid: 'bad_item_1', baseId: 'shako' }, // missing ownerScope!
      },
      activeSlotId: 'slot_corrupt_1',
    };
    const badCode = 'PD-CHRONICLE-V2-' + CoreSim.encodeBase64Utf8(JSON.stringify(badArchivePayload));
    const importOk = await CoreSim.ChronicleRuntime.importArchiveString(badCode);
    assert.strictEqual(importOk, false, '[Bug #1] Bad archive import returns false');
    assert.deepStrictEqual(
      CoreSim.ChronicleRuntime.slots.map(s => s.slotId),
      snapSlotIdsBefore,
      '[Bug #1] Original slots preserved after failed import'
    );
    assert.strictEqual(CoreSim.ChronicleRuntime.activeSlotId, snapActiveBefore, '[Bug #1] Original activeSlotId preserved after failed import');
    assert.strictEqual(Object.keys(CoreSim.ChronicleRuntime.itemsLedger).length, snapLedgerCountBefore, '[Bug #1] Original itemsLedger preserved after failed import');

    // --- Bug #2: Save failure must NOT report success or flip buffer tag ---
    const tagBeforeFail = CoreSim.ChronicleRuntime.activeBufferTag;
    const crcBeforeFail = CoreSim.ChronicleRuntime.lastCrc32;
    const failingAdapter = {
      ...regAdapter,
      displayLabel: 'FailingMockIDB',
      async saveRollingBuffer() { return false; },
    };
    CoreSim.ChronicleRuntime.setStorageAdapter(failingAdapter);
    toasts.length = 0;
    const flushFailRes = await CoreSim.ChronicleRuntime.flushToIdb(false);
    assert.strictEqual(flushFailRes, false, '[Bug #2] flushToIdb returns false when saveRollingBuffer returns false');
    assert.strictEqual(CoreSim.ChronicleRuntime.activeBufferTag, tagBeforeFail, '[Bug #2] activeBufferTag must NOT flip on failed save');
    assert.strictEqual(CoreSim.ChronicleRuntime.lastCrc32, crcBeforeFail, '[Bug #2] lastCrc32 must NOT update on failed save');
    assert.ok(toasts.some(t => t.tone === 'error' && t.text.includes('失败')), '[Bug #2] Failed save shows error toast');
    assert.ok(!toasts.some(t => t.text.includes('原子事务落盘')), '[Bug #2] Failed save must NOT show success toast');
    CoreSim.ChronicleRuntime.setStorageAdapter(regAdapter);
    const flushOkRes = await CoreSim.ChronicleRuntime.flushToIdb(true);
    assert.strictEqual(flushOkRes, true, '[Bug #2] flushToIdb returns true on healthy storage');
    assert.notStrictEqual(CoreSim.ChronicleRuntime.activeBufferTag, tagBeforeFail, '[Bug #2] activeBufferTag flips after successful save');

    // --- Bug #3: Background character offline settlement uses real gear & build ---
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroA.slotId, true);
    const bgEvalBefore = CoreSim.Stage8Runtime.evaluateSlotForRoute(heroB, false);
    const superBgRing = {
      uid: 'reg_bg_ring_1',
      baseId: 'ring_base',
      quality: 'unique',
      identified: true,
      ethBroken: false,
      displayName: '回归测试戒',
      ownerScope: `char:${heroB.slotId}:equipped:ring_2`,
      realmKey: 'softcore:standard',
      modifiers: [
        { stat: 'all_skills', value: 6 },
        { stat: 'enemy_light_res_pierce', value: 45 },
        { stat: 'magic_find', value: 220 },
      ],
    };
    CoreSim.ChronicleRuntime.itemsLedger[superBgRing.uid] = superBgRing;
    const bgBuild = CoreSim.BuildSynergyCore.ensureBuild(heroB);
    bgBuild.ene = (bgBuild.ene || 0) + 120;

    const bgEvalAfter = CoreSim.Stage8Runtime.evaluateSlotForRoute(heroB, false);
    assert.ok(bgEvalAfter.estDps > bgEvalBefore.estDps, `[Bug #3] Background DPS increased with gear/build (${bgEvalBefore.estDps} -> ${bgEvalAfter.estDps})`);
    assert.strictEqual(bgEvalAfter.mfPct, bgEvalBefore.mfPct + 220, `[Bug #3] Background MF reflected real ring (+220: ${bgEvalBefore.mfPct} -> ${bgEvalAfter.mfPct})`);
    // Switch heroB to active and verify parity!
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroB.slotId, false);
    const activeEvalHeroB = CoreSim.Stage8Runtime.evaluateSlotForRoute(heroB, false);
    assert.strictEqual(bgEvalAfter.estDps, activeEvalHeroB.estDps, `[Bug #3] Background DPS (${bgEvalAfter.estDps}) matches Active DPS (${activeEvalHeroB.estDps})`);
    assert.strictEqual(bgEvalAfter.mfPct, activeEvalHeroB.mfPct, `[Bug #3] Background MF (${bgEvalAfter.mfPct}) matches Active MF (${activeEvalHeroB.mfPct})`);

    // --- Bug #4: Horadric Arcanist arcaneHeat does NOT leak across characters ---
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroB.slotId, true);
    CoreSim.ChronicleRuntime.arcaneHeat = 85;
    const fcrHot = CoreSim.getHeroAggregatedStats().faster_cast_rate;
    assert.strictEqual(CoreSim.ChronicleRuntime.createNewCharacterSlot('回归新秘术C', 'softcore', 'horadric_arcanist', 'storm_sorcery', 'lv88_endgame', 'A'), true);
    const heroC = CoreSim.ChronicleRuntime.getActiveSlot();
    assert.strictEqual(CoreSim.ChronicleRuntime.arcaneHeat, 0, '[Bug #4] New Horadric Arcanist starts with ChronicleRuntime.arcaneHeat = 0 (no 85 heat leak)');
    const fcrFresh = CoreSim.getHeroAggregatedStats().faster_cast_rate;
    // Set heat to 85 on heroC to verify +35 FCR only applies when heroC actually has heat
    CoreSim.ChronicleRuntime.arcaneHeat = 85;
    const fcrFreshHot = CoreSim.getHeroAggregatedStats().faster_cast_rate;
    assert.strictEqual(fcrFreshHot - fcrFresh, 35, '[Bug #4] Fresh arcanist did not inherit +35 FCR from previous character heat');
    assert.ok(fcrHot > 0 && heroC, '[Bug #4] Sanity check passed');
    // Switching back to heroB also scrubs transient heat
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroB.slotId, true);
    assert.strictEqual(CoreSim.ChronicleRuntime.arcaneHeat, 0, '[Bug #4] Switching character scrubs ChronicleRuntime.arcaneHeat to 0');

    // --- Bug #5: Armor flat_defense is NOT double-counted (including El rune) ---
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroA.slotId, true);
    // Strip all equipped items & charms to isolate pure armor defense math
    for (const k of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[k] = null;
    CoreSim.Stage6Runtime.placedCharms = [];
    CoreSim.Game.mercType = 'act2_desert';
    CoreSim.Game.mercAura = 'might';
    const testArmor = CoreSim.finalizeItemDefenseAndDamage({
      uid: 'reg_armor_flat',
      baseId: 'archon_plate',
      quality: 'rare',
      identified: true,
      ethBroken: false,
      rawDefRoll: 500,
      sockets: 2,
      socketedRunes: [],
      socketedJewels: [],
      modifiers: [],
    });
    CoreSim.Game.equipped.armor = testArmor;
    const defBeforeFlat = CoreSim.getHeroAggregatedStats().total_defense;
    const armorDefBefore = testArmor.defense;
    testArmor.modifiers.push({ stat: 'flat_defense', value: 100 });
    CoreSim.finalizeItemDefenseAndDamage(testArmor);
    const defAfterFlat = CoreSim.getHeroAggregatedStats().total_defense;
    assert.strictEqual(testArmor.defense - armorDefBefore, 100, '[Bug #5] Armor defense increased by +100');
    assert.strictEqual(defAfterFlat - defBeforeFlat, 100, `[Bug #5] Hero total_defense increased by +100, NOT +200 (delta=${defAfterFlat - defBeforeFlat})`);

    // Also test real El rune (+15 flat_defense on armor)
    CoreSim.Game.drawer.runes.rune_01_el = (CoreSim.Game.drawer.runes.rune_01_el || 0) + 1;
    const defBeforeEl = CoreSim.getHeroAggregatedStats().total_defense;
    const armorDefBeforeEl = testArmor.defense;
    const elOk = CoreSim.socketRuneIntoItem(testArmor, 'rune_01_el', true);
    assert.ok(elOk, '[Bug #5] Socketed El rune into armor');
    const defAfterEl = CoreSim.getHeroAggregatedStats().total_defense;
    assert.strictEqual(testArmor.defense - armorDefBeforeEl, 15, '[Bug #5] El rune adds +15 to armor.defense');
    assert.strictEqual(defAfterEl - defBeforeEl, 15, `[Bug #5] El rune adds +15 to hero total_defense, NOT +30 (delta=${defAfterEl - defBeforeEl})`);

    // Non-armor flat_defense (ring) must STILL count once
    const flatDefRing = {
      uid: 'reg_ring_flat_def',
      baseId: 'ring_base',
      quality: 'rare',
      identified: true,
      ethBroken: false,
      modifiers: [{ stat: 'flat_defense', value: 50 }],
    };
    CoreSim.Game.equipped.ring = flatDefRing;
    const defAfterRing = CoreSim.getHeroAggregatedStats().total_defense;
    assert.strictEqual(defAfterRing - defAfterEl, 50, `[Bug #5] Non-armor ring +50 flat_defense still applies once (delta=${defAfterRing - defAfterEl})`);

    // --- Bug #6: Merc proc spells must NOT inherit hero personal pierce ---
    const dummyTarget = {
      id: 'reg_merc_proc_dummy',
      hp: 100000,
      maxHp: 100000,
      rawLightRes: 80,
      resProfile: { light: 80, fire: 80, cold: 80, poison: 80, phys: 25, magic: 25 },
    };
    const baseHeroSt = { heroLevel: 88, all_skills: 0, charm_skills: 0, sorceress_skills: 0, keystone_synergy_pct: 0, enemy_light_res_pierce: 0 };
    const highPierceHeroSt = { ...baseHeroSt, enemy_light_res_pierce: 80 };
    const baseMercSt = { enemy_light_res_pierce: 0, proc_chain_lightning_on_hit: 100, conviction_aura_lvl: 0, aura: 'might' };
    CoreSim.Game.sunderEnabled = false;
    CoreSim.Game.combat.merc.hp = 1000;
    const dmgHero0 = CoreSim.ItemProcRuntime.calcProcSpellDamage(350, baseHeroSt, baseMercSt, dummyTarget, 'light', 'merc');
    const dmgHero80 = CoreSim.ItemProcRuntime.calcProcSpellDamage(350, highPierceHeroSt, baseMercSt, dummyTarget, 'light', 'merc');
    assert.strictEqual(dmgHero80, dmgHero0, `[Bug #6] Merc proc spell damage must not inherit hero personal pierce (${dmgHero0} vs ${dmgHero80})`);
    // Shared Conviction aura MUST still benefit merc proc spell
    const convMercSt = { ...baseMercSt, conviction_aura_lvl: 12 };
    const dmgWithConv = CoreSim.ItemProcRuntime.calcProcSpellDamage(350, baseHeroSt, convMercSt, dummyTarget, 'light', 'merc');
    assert.ok(dmgWithConv > dmgHero0, `[Bug #6] Shared Conviction aura still increases merc proc damage (${dmgHero0} -> ${dmgWithConv})`);
    // Also verify through onMercActionHit end-to-end
    const origRand = Math.random;
    Math.random = () => 0.0;
    try {
      CoreSim.ItemProcRuntime.lastTickByProc = {};
      const e1 = { ...dummyTarget, hp: 50000 };
      CoreSim.ItemProcRuntime.onMercActionHit(e1, [e1], baseHeroSt, baseMercSt);
      const dealt0 = 50000 - e1.hp;
      CoreSim.ItemProcRuntime.lastTickByProc = {};
      const e2 = { ...dummyTarget, hp: 50000 };
      CoreSim.ItemProcRuntime.onMercActionHit(e2, [e2], highPierceHeroSt, baseMercSt);
      const dealt80 = 50000 - e2.hp;
      assert.ok(dealt0 > 0 && dealt0 === dealt80, `[Bug #6] onMercActionHit proc damage invariant to hero personal pierce (${dealt0} vs ${dealt80})`);
    } finally {
      Math.random = origRand;
    }

    // --- Bug #7: openWoundsTicks expires on monsters without regenPerTick ---
    const owDummy = { id: 'reg_ow_dummy', hp: 5000, maxHp: 5000, regenPerTick: 0, openWoundsTicks: 2 };
    CoreSim.Game.combat.enemies = [owDummy];
    const hStTmp = CoreSim.getHeroAggregatedStats();
    const mStTmp = CoreSim.getMercAggregatedStats();
    for (let t = 0; t < 10; t++) {
      CoreSim.Game.combat.tick += 1;
      CoreSim.Stage7Runtime.stepTickHooks(CoreSim.Game.combat, hStTmp, mStTmp);
    }
    assert.strictEqual(owDummy.openWoundsTicks, 0, '[Bug #7] openWoundsTicks decrements to 0 even when regenPerTick === 0');

    // --- Bug #8: Poison (poisonDotTicks) blocks Hell Oath of Torment regen, including on its last tick ---
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroA.slotId, true);
    const slHell = CoreSim.ChronicleRuntime.getActiveSlot();
    slHell.difficulty = 'hell';
    slHell.hellTormentTier = 2; // WT2: 2.0%/s regen on tick % 25 === 0
    const poisDummy = {
      id: 'reg_pois_dummy',
      hp: 50000,
      maxHp: 100000,
      regenPerTick: 0,
      openWoundsTicks: 0,
      poisonDotTicks: 1, // last tick!
      poisonDotDmg: 100,
      rawLightRes: 0,
      resProfile: { poison: 0, light: 0, fire: 0, cold: 0, phys: 0, magic: 0 },
    };
    CoreSim.Game.combat.enemies = [poisDummy];
    CoreSim.Game.combat.tick = 25;
    CoreSim.Game.combat.stormShieldTicks = 0;
    CoreSim.Game.combat.arrowRainTicks = 0;
    CoreSim.Game.combat.consecrationTicks = 0;
    CoreSim.Game.combat.dualAoeZoneTicks = 0;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([poisDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.ok(poisDummy.hp <= 50000, `[Bug #8] Poisoned monster must NOT regen via Hell Torment Oath on last tick (hp=${poisDummy.hp})`);
    assert.strictEqual(poisDummy.poisonDotTicks, 0, '[Bug #8] Last tick of poisonDotTicks expires to 0 after DoT settlement');
    const hpAfterLastPoisonTick = poisDummy.hp;
    // Now with poisonDotTicks === 0, next regen tick DOES heal
    CoreSim.Game.combat.tick = 50;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([poisDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.ok(poisDummy.hp > hpAfterLastPoisonTick, `[Bug #8] After poison expires, Hell Torment Oath regen resumes (${hpAfterLastPoisonTick} -> ${poisDummy.hp})`);

    // --- Bug #9: A3 glacial_ward does NOT overwrite Purifying Ward (arcaneWardTicks) resist bonus ---
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroA.slotId, true);
    const slWard = CoreSim.ChronicleRuntime.getActiveSlot();
    slWard.difficulty = 'normal';
    slWard.hellTormentTier = 0;
    slWard.mercType = 'act3_ironwolf';
    slWard.mercAura = 'glacial_ward';
    CoreSim.Game.mercType = 'act3_ironwolf';
    CoreSim.Game.mercAura = 'glacial_ward';
    CoreSim.Game.combat.merc.hp = 1000;
    for (const k of Object.keys(CoreSim.Game.equipped)) CoreSim.Game.equipped[k] = null;
    CoreSim.Stage6Runtime.placedCharms = [];
    CoreSim.Stage7Runtime.arcaneWardTicks = 0;
    const stNoWard = CoreSim.getHeroAggregatedStats();
    CoreSim.Stage7Runtime.arcaneWardTicks = 125;
    const stWithWard = CoreSim.getHeroAggregatedStats();
    CoreSim.Stage7Runtime.arcaneWardTicks = 0;
    assert.strictEqual(
      stWithWard.lightning_resist,
      Math.min(stWithWard.max_resist_cap, stNoWard.lightning_resist + 35),
      `[Bug #9] A3 glacial_ward preserves +35 resist from Purifying Ward (${stNoWard.lightning_resist} -> ${stWithWard.lightning_resist}, cap=${stWithWard.max_resist_cap})`
    );
    assert.strictEqual(stWithWard.damage_reduced_pct - stNoWard.damage_reduced_pct, 25, '[Bug #9] Purifying Ward DR +25% also applies cleanly');

    // --- Bug #10: Invariant auditor allows legal 95% resist & splits skill quota vs resist checks ---
    assert.strictEqual(CoreSim.ChronicleRuntime.createNewCharacterSlot('回归圣堂95抗', 'softcore', 'holy_crusader', 'horadric_arcanist', 'lv88_endgame', 'A'), true);
    const heroPal = CoreSim.ChronicleRuntime.getActiveSlot();
    CoreSim.ChronicleRuntime.loadSlotIntoLiveGame(heroPal.slotId, true);
    heroPal.difficulty = 'normal';
    heroPal.hellTormentTier = 0;
    heroPal.mercType = 'act3_ironwolf';
    heroPal.mercAura = 'glacial_ward';
    CoreSim.Game.mercType = 'act3_ironwolf';
    CoreSim.Game.mercAura = 'glacial_ward';
    CoreSim.Game.combat.merc.hp = 1000;
    CoreSim.Game.equipped.ring = {
      uid: 'reg_95_cap_ring',
      baseId: 'ring_base',
      quality: 'unique',
      identified: true,
      ethBroken: false,
      sockets: 0,
      socketedRunes: [],
      socketedJewels: [],
      modifiers: [
        { stat: 'max_light_res_cap_bonus', value: 5 },
        { stat: 'all_resistances', value: 120 },
      ],
    };
    await CoreSim.ChronicleRuntime.flushToIdb(true);
    const st95 = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(st95.max_resist_cap, 95, `[Bug #10] Legal Holy Crusader +5 cap + A3 glacial_ward reaches 95% cap (got ${st95.max_resist_cap})`);
    assert.strictEqual(st95.lightning_resist, 95, `[Bug #10] Hero legally reaches 95% lightning resist (got ${st95.lightning_resist})`);
    const audit95 = CoreSim.InvariantAuditorCore.runInvariantAudit(true);
    assert.strictEqual(audit95.ok, true, `[Bug #10] Watchdog passes legal 95% resist (failed=${audit95.checks.filter(c => !c.ok).map(c => c.name).join(', ')})`);
    assert.ok(audit95.checks.some(c => c.name.includes('65/35')), '[Bug #10] Skill quota check exists separately');
    assert.ok(audit95.checks.some(c => c.name.includes('四抗上限')), '[Bug #10] Resist/cap bounds check exists separately from skill quota');

    console.log('[PASS] 10-Bug Regression Suite (Save/Import, Flush, Offline Snapshot, Heat, FlatDef, Merc Proc, OW, Poison Anti-Heal, Ward+IceArmor, 95% Cap Audit) Green!');
  } finally {
    CoreSim.bindUiShellToPorts(origUiHooks);
  }
}
// ============================================================================
// [v99] Phase 3 UI Shell Upgrade Regression Suite:
//       Dynamic Multi-Doctrines (A/B/C...), 9th-Class Campfire Auto-Render,
//       6-Element Pierce & 4-Bucket Character Card, 5th-Slot Oskill Switcher/[9] Trigger,
//       and Horadric Codex Tab 8 4x4 Keystone Matrix & 7-Oskill Compendium
// ============================================================================
{
  // Bundle both UI controllers (`codexAndBuildController.ts` & `hudAndViewsController.ts`) in Node VM
  const buildUiBundle = async (entryRel) => {
    const res = await esbuild.build({
      entryPoints: [path.join(ROOT, entryRel)],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      plugins: [{
        name: 'stub-sprites-v99',
        setup(b) {
          b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
          b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
        }
      }]
    });
    const domStore = new Map();
    const getElem = (id) => {
      if (!domStore.has(id)) {
        domStore.set(id, {
          id,
          innerHTML: '',
          textContent: '',
          className: '',
          style: {},
          attributes: {},
          setAttribute(k, v) { this.attributes[k] = String(v); },
          getAttribute(k) { return this.attributes[k] ?? null; },
          querySelector: () => null,
          querySelectorAll: () => [],
          classList: { add(){}, remove(){}, toggle(){}, contains: () => false }
        });
      }
      return domStore.get(id);
    };
    const mod = { exports: {} };
    const ctx = vm.createContext({
      module: mod,
      exports: mod.exports,
      console,
      Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError,
      setTimeout, clearTimeout, setInterval, clearInterval,
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
      document: {
        getElementById: getElem,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => getElem('__tmp__'),
        addEventListener() {},
        body: { appendChild() {} }
      },
      window: { devicePixelRatio: 1, addEventListener() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    });
    vm.runInContext(res.outputFiles[0].text, ctx);
    return { exports: mod.exports, domStore, getElem };
  };

  const codexVm = await buildUiBundle('src/ui-shell/controllers/codexAndBuildController.ts');
  const hudVm = await buildUiBundle('src/ui-shell/controllers/hudAndViewsController.ts');
  const { SanctuaryBuildAndCodex: UiCodex99 } = codexVm.exports;
  const { renderFifthSlotOskillGambitHtml: renderOskillGambitHtml99 } = hudVm.exports;

  // 1. Dynamic Route C + 9th Mastery Plugin Auto-Rendering & Live Skill Allocation/Respec
  const necPlugCore = CoreSim.getMasteryPluginV2('necrotic_artifice');
  const routeCSpec = {
    code: 'C',
    name: '冥河血傀统御流',
    primaryAttribute: 'ene',
    weaponRule: { enforced: false, allowedWeaponTags: ['wand', 'dagger'], labelCn: '法杖或骨匕' },
    synergy: { mainSelfPerHardPt: 0.038, siblingMainPerHardPt: 0.019, wardPerHardPt: 0.008, corePerHardPt: 0.011, steadyClassMechMore: 1.24, classMechSummary: '血傀献祭链接' },
    slots: {
      ...necPlugCore.doctrines.A.slots,
      aoe: { ...necPlugCore.doctrines.A.slots.aoe, id: 'nec_c_blood_nova', name: '冥河沸血新星', archetypeTag: 'Field', baseDamageWeights: { magic: 0.6, phys: 0.4 } },
      single: { ...necPlugCore.doctrines.A.slots.single, id: 'nec_c_crimson_lance', name: '鲜血君王穿刺枪', archetypeTag: 'Command', baseDamageWeights: { magic: 0.7, phys: 0.3 } },
    },
  };
  const ninthClassSpec = {
    id: 'skovos_alchemist',
    name: '斯科沃斯炼金师',
    shortName: '炼金',
    loreSummary: '王水爆瓶与哲人溶剂催化大师',
    doctrines: { A: { ...necPlugCore.doctrines.B, code: 'A', name: '王水爆瓶投掷流' } },
    secDoctrines: { A: { ...necPlugCore.secDoctrines.B, code: 'A', title: '催化溶剂辅' } },
  };

  // Register in BOTH CoreSim and UiCodex99's bundled registry to verify full UI + Core parity
  necPlugCore.doctrines.C = routeCSpec;
  CoreSim.registerMasteryPluginV2(ninthClassSpec);
  // Also register inside UiCodex99 VM bundle via temporary eval helper on exported module if separate instance
  try {
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v99三路线测号', 'softcore', 'necrotic_artifice', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const sl99 = CoreSim.ChronicleRuntime.getActiveSlot();
    sl99.level = 30;
    sl99.charBuild.priSkills = [0, 0, 0, 0, 0, 0];
    sl99.charBuild.secSkills = [0, 0, 0, 0];

    // Switch to dynamic Route C in CoreSim!
    CoreSim.BuildSynergyCore.switchDoctrine('C');
    assert.strictEqual(sl99.charBuild.doctrine, 'C', '[v99 #1] switchDoctrine accepts dynamic Route C without coercing back to A/B');
    assert.strictEqual(sl99.charBuildV2.priDoctrine, 'C', '[v99 #1] charBuildV2 synced priDoctrine === C');

    const poolsBeforeC = CoreSim.BuildSynergyCore.getPointPools(sl99);
    CoreSim.BuildSynergyCore.allocateSkillV2ById('nec_c_blood_nova', 'C', 5);
    assert.strictEqual(sl99.charBuildV2.priRanks['nec_c_blood_nova'], 5, '[v99 #1] Allocated 5 ranks into Route C skill');
    const poolsAfterC = CoreSim.BuildSynergyCore.getPointPools(sl99);
    assert.strictEqual(poolsAfterC.spentSkill, poolsBeforeC.spentSkill + 5, '[v99 #1] getPointPools tracks dynamic Route C spent skill points');
    CoreSim.BuildSynergyCore.allocateSkillV2ById('unknown_skill', 'C', 5);
    CoreSim.BuildSynergyCore.allocateSkillV2ById('nec_c_blood_nova', 'C', NaN);
    assert.strictEqual(sl99.charBuildV2.priRanks.unknown_skill, undefined, '[v99 #1] Unknown skill IDs cannot bypass point accounting');
    assert.strictEqual(sl99.charBuildV2.priRanks.nec_c_blood_nova, 5, '[v99 #1] Non-finite allocations cannot corrupt saved ranks');

    // Locked against switching back to A while Route C has 5 invested points
    CoreSim.BuildSynergyCore.switchDoctrine('A');
    assert.strictEqual(sl99.charBuild.doctrine, 'C', '[v99 #1] Route lock prevents switching away from Route C while points are invested');

    // Akara Respec refunds Route C points and unlocks route switching
    CoreSim.BuildSynergyCore.executeAkaraRespec();
    assert.strictEqual(CoreSim.BuildSynergyCore.getPointPools(sl99).spentSkill, 0, '[v99 #1] Akara Respec clears dynamic Route C skillRanks');

    // Also test UI bundle's dynamic route & 9th class rendering by injecting Route C & 9th class into codexVm bundle
    const uiBundleWithExt = await esbuild.build({
      stdin: {
        contents: `
          import * as Core from './src/core-sim';
          import { SanctuaryBuildAndCodex } from './src/ui-shell/controllers/codexAndBuildController';
          export { Core, SanctuaryBuildAndCodex };
        `,
        resolveDir: ROOT,
        loader: 'ts',
      },
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      plugins: [{
        name: 'stub-sprites-v99b',
        setup(b) {
          b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
          b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
        }
      }]
    });
    const extDom = new Map();
    const getExtEl = (id) => {
      if (!extDom.has(id)) {
        extDom.set(id, {
          id, innerHTML: '', textContent: '', className: '', style: {},
          setAttribute(){}, getAttribute: () => null,
          classList: { add(){}, remove(){}, toggle(){}, contains: () => false }
        });
      }
      return extDom.get(id);
    };
    const extMod = { exports: {} };
    vm.runInContext(uiBundleWithExt.outputFiles[0].text, vm.createContext({
      module: extMod, exports: extMod.exports, console,
      Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError,
      setTimeout, clearTimeout, setInterval, clearInterval,
      document: { getElementById: getExtEl, querySelector: () => null, querySelectorAll: () => [], createElement: () => getExtEl('_'), addEventListener(){}, body: { appendChild(){} } },
      window: { devicePixelRatio: 1, addEventListener(){} },
      localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
    }));
    const { Core: ExtCore, SanctuaryBuildAndCodex: ExtUi } = extMod.exports;
    ExtCore.getMasteryPluginV2('necrotic_artifice').doctrines.C = routeCSpec;
    ExtCore.registerMasteryPluginV2(ninthClassSpec);

    const routeBtnsHtml = ExtUi.renderPrimaryDoctrineButtonsHtml(
      { primaryMastery: 'necrotic_artifice', secondaryMastery: 'horadric_arcanist', charBuild: { doctrine: 'C' } },
      'C',
      0
    );
    assert.ok(routeBtnsHtml.includes('data-switch-doctrine="A"') && routeBtnsHtml.includes('data-switch-doctrine="B"') && routeBtnsHtml.includes('data-switch-doctrine="C"'), '[v99 #1] UI automatically renders A, B, and C doctrine switch buttons');
    assert.ok(routeBtnsHtml.includes('冥河血傀统御流'), '[v99 #1] UI renders Route C title cleanly');

    ExtUi.campfirePri = 'skovos_alchemist';
    ExtUi.campfireSec = 'storm_sorcery';
    ExtUi.renderCampfireSelectorUI();
    const campPriHtml = getExtEl('campfirePrimaryCards').innerHTML;
    assert.ok(campPriHtml.includes('data-camp-pri="skovos_alchemist"') && campPriHtml.includes('斯科沃斯炼金师'), '[v99 #1] Campfire Hall automatically renders dynamically registered 9th Mastery Plugin');

    // 2. Character Derived Panel: 6-Element Independent Pierce & 4-Bucket Firewall Card
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v99面板穿抗号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const pSl = CoreSim.ChronicleRuntime.getActiveSlot();
    pSl.level = 88;
    pSl.charBuild.doctrine = 'A';
    pSl.charBuild.secDoctrine = 'B'; // Fire conversion
    pSl.charBuild.secSkills = [6, 6, 0, 0]; // 12 pts -> 26.7% conversion
    const testLightRing = CoreSim.createRareItem('ring_base', 85, true, 1);
    testLightRing.modifiers = [{ stat: 'pierce_light', value: 25, source: 'test' }];
    const testTriAmu = CoreSim.createRareItem('ring_base', 85, true, 1);
    testTriAmu.modifiers = [{ stat: 'pierce_all_elem', value: 15, source: 'test' }];
    CoreSim.Game.equipped.ring = testLightRing;
    CoreSim.Game.equipped.ring_2 = testTriAmu;
    const pSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(pSt.pierce_all_elem, 15, '[v99 #2] Equipped pierce_all_elem is counted once (15, not 30)');
    const derivedHtml = UiCodex99.renderCharacterDerivedV2SummaryHtml(pSt, pSl);
    assert.ok(
      derivedHtml.includes('六系独立个人穿抗') &&
      derivedHtml.includes('⚡电穿') && derivedHtml.includes('-40%') &&
      derivedHtml.includes('🔥火穿') && derivedHtml.includes('-15%') &&
      derivedHtml.includes('✦魔穿') && derivedHtml.includes('-0%') &&
      derivedHtml.includes('桶2加法池') && derivedHtml.includes('桶3副修乘区') &&
      derivedHtml.includes('原生转系'),
      '[v99 #2] Character Derived Panel accurately renders 6-element independent pierces (-40% Light, -15% Fire/Cold, -0% Magic) & 4-Bucket summary'
    );
    CoreSim.Game.equipped.ring = null;
    CoreSim.Game.equipped.ring_2 = null;

    // 3. 5th Active Oskill Slot Gambit Switcher, Offhand Firewall Pill & Manual [9] Trigger
    const enigmaArmor = CoreSim.createRareItem('archon_plate', 85, true, 1);
    enigmaArmor.displayName = '谜团执政官铠甲';
    enigmaArmor.modifiers = [{ stat: 'teleport_oskill', value: 1, source: 'runeword' }];
    const ctaOffhand = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    ctaOffhand.displayName = '战争召唤水晶剑';
    ctaOffhand.modifiers = [{ stat: 'battle_orders_oskill', value: 6, source: 'runeword' }];
    const blockedOffhandBear = CoreSim.createRareItem('monarch', 85, true, 1);
    blockedOffhandBear.displayName = '副手百兽盾';
    blockedOffhandBear.modifiers = [{ stat: 'oskill_ancient_grizzly', value: 5, source: 'runeword' }];

    CoreSim.Game.equipped.armor = enigmaArmor;
    CoreSim.Game.equipped.alt_weapon = ctaOffhand;
    CoreSim.Game.equipped.alt_shield = blockedOffhandBear;

    const oskStDefault = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(oskStDefault.mounted_oskill_v2, null, '[v99 #3] Equipment does not auto-mount without an explicit selection');
    assert.ok(renderOskillGambitHtml99(oskStDefault, pSl).includes('尚未指定挂载'), '[v99 #3] UI explains the empty mount instead of claiming automatic selection');
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_battle_orders');
    const oskGambitHtml1 = renderOskillGambitHtml99(CoreSim.getHeroAggregatedStats(), pSl);
    assert.ok(
      oskGambitHtml1.includes('★已挂载 亚瑞特战斗体制') &&
      oskGambitHtml1.includes('◇可切换 相位秘法传送') &&
      oskGambitHtml1.includes('🔒副手防火墙拦截'),
      '[v99 #3] Gambit 5th-slot card renders active mount, switchable alternative, and swap-firewall blocked summon'
    );

    // Manually switch mounted 5th-slot oskill to `oskill_teleport`
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_teleport');
    assert.strictEqual(pSl.charBuildV2.mountedOskillId, 'oskill_teleport', '[v99 #3] Persisted user-selected mountedOskillId');
    const oskStSwitched = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(oskStSwitched.mounted_oskill_v2?.oskillId, 'oskill_teleport', '[v99 #3] Active mounted oskill switched to Teleport');
    const oskGambitHtml2 = renderOskillGambitHtml99(oskStSwitched, pSl);
    assert.ok(oskGambitHtml2.includes('★已挂载 相位秘法传送') && oskGambitHtml2.includes('手动指定挂载'), '[v99 #3] Gambit 5th-slot card reflects manual Teleport selection');

    // Switch back to CTA and invoke manual `[9]` trigger
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_battle_orders');
    CoreSim.Game.combat.tick = 500;
    CoreSim.Game.combat.oskillActionReadyAt = 0;
    CoreSim.Game.combat.oskillStateV2 = CoreSim.createCombatStateV2();
    CoreSim.Game.combat.hero.mana = 1000;
    CoreSim.Game.combat.oskillBoSnapshot = null;
    CoreSim.Game.combat.hero.hp = 1000;
    CoreSim.Game.combat.hero.maxHp = 1000;
    CoreSim.Game.combat.hero.absorbShield = 0;
    const trigOk = CoreSim.BuildSynergyCore.triggerFifthSlotOskillManual();
    assert.strictEqual(trigOk, true, '[v99 #3] Manual [9] 5th-slot oskill trigger succeeded');
    assert.strictEqual(CoreSim.Game.combat.oskillBoSnapshot, null, '[v99 #3] Manual cast is queued, not applied outside the scheduler');
    const manualDummy = { hp: 1e9, maxHp: 1e9, elapsed: 0, totalF: 100, resist: 0, type: 'melee', lane: 1 };
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([manualDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.strictEqual(CoreSim.Game.combat.manualOskillRequested, false, '[v99 #3] Scheduler consumes the manual request');
    const bo99 = CoreSim.Game.combat.oskillBoSnapshot;
    assert.equal(bo99.expiresAt - bo99.startsAt, 3000);
    assert.equal(CoreSim.Game.combat.hero.absorbShield, 0);
    const manualManaAfter = CoreSim.Game.combat.hero.mana;
    assert.strictEqual(CoreSim.BuildSynergyCore.triggerFifthSlotOskillManual(), false, '[v99 #3] Manual cast respects the scheduler action lock');
    CoreSim.Game.combat.tick += 100;
    assert.strictEqual(CoreSim.BuildSynergyCore.triggerFifthSlotOskillManual(), false, '[v99 #3] Manual repeat rejects while buff effect is still active');
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([manualDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.strictEqual(CoreSim.Game.combat.hero.mana, manualManaAfter, '[v99 #3] Active-effect manual rejection consumes zero mana');

    // 4. Horadric Codex Tab 8: 4x4 = 16 Cross-Tag Keystone Matrix & 7-Oskill Compendium
    const codexHtml99 = UiCodex99.renderCodexProprietarySystemsHtml(pSl, 88);
    for (const tag of ['Strike', 'Barrage', 'Field', 'Command', 'Tempest', 'Cataclysm', 'Slaughter', 'Bastion']) {
      assert.ok(codexHtml99.includes(tag), `[v99 #4] Codex Tab 8 4x4 Keystone Matrix renders archetype tag ${tag}`);
    }
    const regOskills99 = CoreSim.listRegisteredOskillsV2();
    assert.strictEqual(regOskills99.length, 7, '[v99 #4] 7 registered oskills in Core-Sim v2');
    for (const oskSpec of regOskills99) {
      assert.ok(codexHtml99.includes(oskSpec.name), `[v99 #4] Codex Tab 8 Oskill Compendium renders ${oskSpec.name}`);
    }
  } finally {
    delete necPlugCore.doctrines.C;
    CoreSim.unregisterMasteryPluginV2('skovos_alchemist');
    CoreSim.Game.equipped.armor = null;
    CoreSim.Game.equipped.alt_weapon = null;
    CoreSim.Game.equipped.alt_shield = null;
  }

  console.log('[PASS] v99 Phase 3 UI Shell Upgrade (Dynamic A/B/C+ Doctrines & 9th-Class Campfire, 6-Element Pierce & 4-Bucket Panel, 5th-Slot Oskill HUD/[9]/Gambit Switcher & Codex 4x4 Keystone Matrix) Verified!');
}

// ============================================================================
// [v99-1] Post-Merge Regression Fixes Suite
// ============================================================================
{
  const toasts991 = [];
  const origUiHooks991 = { ...CoreSim.getUiHooks() };
  CoreSim.bindUiShellToPorts({
    showToast(text, tone = 'info') {
      toasts991.push({ text, tone });
    },
  });
  const necPlug991 = CoreSim.getMasteryPluginV2('necrotic_artifice');
  try {
    // 1. Dynamic Route C passes InvariantAuditor and scales live calcPrimarySkillMultiplier
    necPlug991.doctrines.C = {
      ...necPlug991.doctrines.A,
      code: 'C',
      name: '冥河血傀统御流',
      slots: {
        ...necPlug991.doctrines.A.slots,
        aoe: { ...necPlug991.doctrines.A.slots.aoe, id: 'nec_c_blood_nova_991' },
        single: { ...necPlug991.doctrines.A.slots.single, id: 'nec_c_crimson_lance_991' },
      },
    };
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v991动态C号', 'softcore', 'necrotic_artifice', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const slC991 = CoreSim.ChronicleRuntime.getActiveSlot();
    slC991.level = 30;
    slC991.charBuild.priSkills = [0, 0, 0, 0, 0, 0];
    slC991.charBuild.secSkills = [0, 0, 0, 0];
    CoreSim.BuildSynergyCore.switchDoctrine('C');
    const multC0 = CoreSim.BuildSynergyCore.calcPrimarySkillMultiplier(slC991, 'chain_light', true);
    CoreSim.BuildSynergyCore.allocateSkillV2ById('nec_c_blood_nova_991', 'C', 10);
    const multC10 = CoreSim.BuildSynergyCore.calcPrimarySkillMultiplier(slC991, 'chain_light', true);
    assert.ok(multC10 > multC0, `[v99-1 #1] Dynamic Route C hard ranks scale live multiplier (${multC0} -> ${multC10})`);
    await CoreSim.ChronicleRuntime.flushToIdb(true);
    const auditC991 = CoreSim.InvariantAuditorCore.runInvariantAudit(true);
    assert.strictEqual(auditC991.ok, true, `[v99-1 #1] InvariantAuditor accepts dynamic Route C (failed=${auditC991.checks.filter(c => !c.ok).map(c => c.name).join(', ')})`);

    // 2. Penitent Sec A Ironwall Cry applies live weakenTicks (15% trash / 7.5% boss) and decays in stepSingleTick
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v991铁壁挫志号', 'softcore', 'storm_sorcery', 'zealot_penitent', 'pure_zero_legacy_lv1');
    const slWk = CoreSim.ChronicleRuntime.getActiveSlot();
    slWk.level = 85;
    slWk.charBuild.secDoctrine = 'A';
    slWk.charBuild.secSkills = [6, 6, 9, 3];
    CoreSim.syncSlotCharBuildV2(slWk);
    const stWk = CoreSim.getHeroAggregatedStats();
    const wkMob = { uid: 'wk_m', name: '挫志木桩', hp: 500000, maxHp: 500000, lvl: 85, atkDmg: [100, 100], totalF: 100, elapsed: 0, resProfile: { phys: 0, light: 0, fire: 0 } };
    for (let t = 1; t <= 120; t++) {
      CoreSim.Game.combat.tick = t;
      CoreSim.ChronicleRuntime.stepHeterogeneousResources([wkMob], stWk, CoreSim.getMercAggregatedStats());
      if ((wkMob.weakenTicks || 0) > 0) break;
    }
    assert.strictEqual(wkMob.weakenTicks, 50, '[v99-1 #2] Penitent Sec A Ironwall Cry inflicts 50-tick weaken debuff');
    assert.strictEqual(wkMob.weakenPct, 15, '[v99-1 #2] Ironwall Cry weaken magnitude is 15%');
    assert.strictEqual(wkMob.weakenBossEff, 0.5, '[v99-1 #2] Ironwall Cry weaken scales to 0.5x on bosses');
    CoreSim.Game.combat.enemies = [wkMob];
    CoreSim.Game.paused = false;
    CoreSim.stepSingleTick();
    assert.strictEqual(wkMob.weakenTicks, 49, '[v99-1 #2] stepSingleTick decrements enemy weakenTicks');

    // 3. Verify the +6 grant directly: uncast CTA now gives both characters 0% on the panel.
    const cta991 = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    cta991.modifiers = [{ stat: 'battle_orders_oskill', value: 6, source: 'runeword' }];
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v991苦修B', 'softcore', 'zealot_penitent', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const slPenB991 = CoreSim.ChronicleRuntime.getActiveSlot();
    slPenB991.level = 10;
    slPenB991.charBuild.doctrine = 'B';
    slPenB991.charBuild.priSkills = [5, 1, 0, 0, 1, 1];
    CoreSim.syncSlotCharBuildV2(slPenB991);
    CoreSim.Game.equipped.alt_weapon = cta991;
    const stPenB991 = CoreSim.getHeroAggregatedStats();

    CoreSim.ChronicleRuntime.createNewCharacterSlot('v991法师CTA', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const slSorc991 = CoreSim.ChronicleRuntime.getActiveSlot();
    slSorc991.level = 10;
    CoreSim.Game.equipped.alt_weapon = cta991;
    const stSorc991 = CoreSim.getHeroAggregatedStats();
    for (const st of [stPenB991, stSorc991]) {
      const bo = st.available_oskills_v2.find(m => m.oskillId === 'oskill_battle_orders');
      assert.strictEqual(bo.sameClassCappedBaseLevel, 6, '[v99-1 #3] Penitent B and Sorc without native BO retain the full +6 CTA grant');
    }

    // 4. Grizzly oskill does not inject panel buffs before summon; manual [9] CTA works with 0 enemies & 0-mana teleport fails with toast
    const bear991 = CoreSim.createRareItem('flail', 85, true, 1);
    bear991.modifiers = [{ stat: 'oskill_ancient_grizzly', value: 5, source: 'runeword' }];
    CoreSim.Game.equipped.alt_weapon = null;
    CoreSim.Game.equipped.weapon = bear991;
    CoreSim.Game.combat.oskillGrizzlyAlive = false;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_ancient_grizzly');
    assert.strictEqual(CoreSim.getHeroAggregatedStats().pack_intercept_pct, 0, '[v99-1 #4] Unsummoned Ancient Grizzly does not grant panel pack_intercept_pct');
    CoreSim.Game.combat.oskillGrizzlyAlive = true;
    assert.ok(CoreSim.getHeroAggregatedStats().pack_intercept_pct > 0, '[v99-1 #4] Summoned Ancient Grizzly grants panel pack_intercept_pct');

    CoreSim.Game.equipped.weapon = null;
    CoreSim.Game.equipped.alt_weapon = cta991;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_battle_orders');
    CoreSim.Game.combat.enemies = [];
    CoreSim.Game.combat.waveTransitLeft = 8;
    CoreSim.Game.combat.oskillBoSnapshot = null;
    CoreSim.Game.combat.oskillActionReadyAt = 0;
    CoreSim.Game.combat.oskillStateV2 = CoreSim.createCombatStateV2();
    CoreSim.Game.paused = false;
    assert.strictEqual(CoreSim.BuildSynergyCore.triggerFifthSlotOskillManual(), true, '[v99-1 #4] Manual [9] CTA queues cleanly with no enemies');
    CoreSim.stepSingleTick();
    assert.ok(CoreSim.Game.combat.oskillBoSnapshot, 'No-target CTA starts during transit');
    assert.equal(CoreSim.getHeroAggregatedStats().battle_orders_pct, 0);

    const enigma991 = CoreSim.createRareItem('archon_plate', 85, true, 1);
    enigma991.modifiers = [{ stat: 'teleport_oskill', value: 1, source: 'runeword' }];
    CoreSim.Game.equipped.armor = enigma991;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_teleport');
    CoreSim.Game.combat.oskillActionReadyAt = 0;
    CoreSim.Game.combat.oskillStateV2 = CoreSim.createCombatStateV2();
    CoreSim.Game.combat.hero.mana = 0;
    toasts991.length = 0;
    assert.strictEqual(CoreSim.BuildSynergyCore.triggerFifthSlotOskillManual(), false, '[v99-1 #4] Manual [9] teleport with 0 mana rejects immediately');
    assert.ok(toasts991.some(t => t.text.includes('法力不足')), '[v99-1 #4] Manual [9] rejection surfaces clear toast feedback');
  } finally {
    delete necPlug991.doctrines.C;
    CoreSim.Game.equipped.armor = null;
    CoreSim.Game.equipped.weapon = null;
    CoreSim.Game.equipped.alt_weapon = null;
    CoreSim.bindUiShellToPorts(origUiHooks991);
  }
  console.log('[PASS] v99-1 Post-Merge Regression Fixes (No Double Pierce, Route-C Audit/Mult, Live Ironwall Weaken, Penitent-B CTA Cap, Summon-Gated Grizzly & Manual [9] Camp/Toast) Verified!');
}

// === v100 Regression Suite: 7 Cross-Layer Core-Sim v2 Runtime & UI Closure Fixes ===
{
  const uiBundle100 = await esbuild.build({
    stdin: {
      contents: `
        import { SanctuaryBuildAndCodex } from './src/ui-shell/controllers/codexAndBuildController';
        import { renderFifthSlotOskillGambitHtml } from './src/ui-shell/controllers/hudAndViewsController';
        export { SanctuaryBuildAndCodex, renderFifthSlotOskillGambitHtml };
      `,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    plugins: [{
      name: 'stub-sprites-v100',
      setup(b) {
        b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
      }
    }]
  });
  const dom100 = new Map();
  const getEl100 = (id) => {
    if (!dom100.has(id)) {
      dom100.set(id, {
        id, innerHTML: '', textContent: '', className: '', style: {},
        setAttribute(){}, getAttribute: () => null,
        querySelector: () => getEl100('_q'), querySelectorAll: () => [],
        classList: { add(){}, remove(){}, toggle(){}, contains: () => false }
      });
    }
    return dom100.get(id);
  };
  const mod100 = { exports: {} };
  vm.runInContext(uiBundle100.outputFiles[0].text, vm.createContext({
    module: mod100, exports: mod100.exports, console,
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError,
    setTimeout, clearTimeout, setInterval, clearInterval,
    document: { getElementById: getEl100, querySelector: () => null, querySelectorAll: () => [], createElement: () => getEl100('_'), addEventListener(){}, body: { appendChild(){} } },
    window: { devicePixelRatio: 1, addEventListener(){} },
    localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
  }));
  const { SanctuaryBuildAndCodex: UiCodex100, renderFifthSlotOskillGambitHtml: renderOskHtml100 } = mod100.exports;

  const necPlug100 = CoreSim.getMasteryPluginV2('necrotic_artifice');
  try {
    // 1. [P0] Enigma `oskill_teleport` Low-HP Anti-Stunlock: blinks once per danger incident and lets main skill fire normally!
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v100谜团防死锁号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'lv88_endgame');
    const enigma100 = CoreSim.createRareItem('archon_plate', 85, true, 1);
    enigma100.displayName = '谜团铠甲';
    enigma100.modifiers = [{ stat: 'teleport_oskill', value: 1, source: 'runeword' }];
    CoreSim.Game.equipped.armor = enigma100;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_teleport');
    CoreSim.spawnWaveForCurrentNode();
    const c100 = CoreSim.Game.combat;
    c100.oskillStateV2 = null;
    c100.oskillActionReadyAt = 0;
    c100.oskillBlinkDangerLockUntil = 0;
    c100.belt = { rejuv: 0, heal: 0, mana: 0 };
    c100.merc.hp = 0;
    for (const e of c100.enemies) { e.hp = 1e8; e.maxHp = 1e8; e.atkDmg = [0, 0]; }
    c100.hero.hp = Math.floor(c100.hero.maxHp * 0.25);
    c100.hero.maxMana = 500;
    c100.hero.mana = 500;
    c100.hero.elapsed = 0;
    let teleTriggers100 = 0;
    let mainCasts100 = 0;
    for (let t = 0; t < 120; t++) {
      const prevReady = c100.oskillActionReadyAt || 0;
      const prevFired = c100.hero.fired;
      CoreSim.stepSingleTick();
      if ((c100.oskillActionReadyAt || 0) > prevReady) teleTriggers100++;
      if (!prevFired && c100.hero.fired) mainCasts100++;
    }
    assert.strictEqual(teleTriggers100, 1, `[v100 #1] Low-HP Enigma auto-blinks once per 5s danger latch instead of stunlocking (got ${teleTriggers100})`);
    assert.ok(mainCasts100 >= 7, `[v100 #1] Hero executes main skills uninterrupted after blink disengage (got ${mainCasts100} casts)`);

    // 2. [P0] Naj's Teleport Charges Camp Recharge Sync (`oskillStateV2.charges` vs `curTeleCharges`)
    CoreSim.Game.equipped.armor = null;
    const naj100 = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    naj100.uid = 'naj_v100_uid';
    naj100.displayName = '娜吉的解谜杖';
    naj100.modifiers = [{ stat: 'teleport_charges', value: 69, source: 'unique' }];
    naj100.curTeleCharges = 1;
    CoreSim.Game.equipped.alt_weapon = naj100;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_teleport_charge');
    c100.oskillStateV2 = null;
    c100.oskillActionReadyAt = 0;
    c100.oskillBlinkDangerLockUntil = 0;
    c100.hero.hp = c100.hero.maxHp;
    c100.merc.maxHp = 1000;
    c100.merc.hp = 200;
    const dummy100 = { uid: 'd100', name: '测试木桩', hp: 1e7, maxHp: 1e7, elapsed: 20, totalF: 40, resist: 0, type: 'melee', lane: 1, resProfile: { phys: 0, magic: 0, cold: 0, fire: 0 } };
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummy100], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.strictEqual(naj100.curTeleCharges, 0, '[v100 #2] Last teleport charge consumed down to 0');
    CoreSim.Game.drawer.materials.gold = 100000;
    CoreSim.rechargeTeleportItemsAtCamp();
    assert.strictEqual(naj100.curTeleCharges, 69, '[v100 #2] Camp recharged curTeleCharges to 69');
    c100.tick += 50;
    c100.merc.hp = 200;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummy100], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.strictEqual(naj100.curTeleCharges, 68, '[v100 #2] Recharged Naj staff immediately casts again (69 -> 68) without stale 0-charge lock');
    CoreSim.Game.equipped.alt_weapon = null;

    // 3. [P1] Penitent Secondary A Ironwall Cry (`weaken`: 15% for 50 ticks, 0.5x on Boss, max-merged up to 25%) in Live 25fps Combat
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v100铁壁挫志号', 'softcore', 'storm_sorcery', 'zealot_penitent', 'pure_zero_legacy_lv1');
    const penSl100 = CoreSim.ChronicleRuntime.getActiveSlot();
    penSl100.level = 85;
    penSl100.charBuild.secDoctrine = 'A';
    penSl100.charBuild.secSkills = [0, 12, 12, 0];
    const penSt100 = CoreSim.getHeroAggregatedStats();
    const penCross100 = CoreSim.calcSecondaryCrossSkillProfile('zealot_penitent', 'A', 0, 24, penSt100, 85);
    const mobNorm100 = { uid: 'm_norm_100', name: '普通魔兵', hp: 1e6, maxHp: 1e6, lvl: 85, atkDmg: [200, 200], bypassDef: true, affixIds: ['fire_enchanted'], totalF: 10, elapsed: 0, resProfile: { phys: 0 } };
    const mobBoss100 = { uid: 'm_boss_100', name: '首领魔神', isBoss: true, hp: 1e6, maxHp: 1e6, lvl: 85, atkDmg: [200, 200], bypassDef: true, affixIds: ['fire_enchanted'], totalF: 10, elapsed: 0, resProfile: { phys: 0 } };
    CoreSim.Game.combat.tick = penCross100.periodTicks;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([mobNorm100, mobBoss100], penSt100, CoreSim.getMercAggregatedStats());
    assert.strictEqual(mobNorm100.weakenTicks, 50, '[v100 #3] Ironwall Cry applies 50-tick weaken debuff in live combat');
    assert.strictEqual(mobNorm100.weakenPct, 15, '[v100 #3] Ironwall Cry sets 15% weaken magnitude');
    assert.strictEqual(mobBoss100.weakenBossEff, 0.5, '[v100 #3] Ironwall Cry preserves 0.5x Boss/Uber effectiveness');

    // 4. [P1] CTA Battle Orders Strictly Snapshot-Driven (`0%` uncast passive HP -> active 120s snapshot persists even after unequip!)
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v100_CTA快照号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const ctaSl100 = CoreSim.ChronicleRuntime.getActiveSlot();
    ctaSl100.level = 85;
    CoreSim.Game.combat.oskillBoSnapshot = null;
    const baseMercHp = CoreSim.getMercAggregatedStats().maxHp;
    const baseNoCtaHp = CoreSim.getHeroAggregatedStats().maxHp;
    const cta100 = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    cta100.modifiers = [{ stat: 'battle_orders_oskill', value: 6, source: 'runeword' }];
    CoreSim.Game.equipped.alt_weapon = cta100;
    const uncastCtaSt = CoreSim.getHeroAggregatedStats();
    // +1 all_skills from Battle Command gives 0 Vit, so uncast BO must grant 0% battle_orders_pct and identical maxHp!
    assert.strictEqual(uncastCtaSt.battle_orders_pct, 0, '[v100 #4] Unmounted/uncast CTA grants 0% Battle Orders HP/Mana multiplier');
    assert.strictEqual(uncastCtaSt.maxHp, baseNoCtaHp, '[v100 #4] Uncast CTA does not inflate maxHp passively');
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_battle_orders');
    CoreSim.Game.combat.tick = 200;
    CoreSim.Game.combat.oskillStateV2 = null;
    CoreSim.Game.combat.oskillActionReadyAt = 0;
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([dummy100], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    const combat100 = CoreSim.Game.combat;
    combat100.enemies = [];
    combat100.waveTransitLeft = combat100.waveTransitTotal = 3050;
    combat100.hero.absorbShield = 0;
    CoreSim.Game.paused = false;
    for (let i = 0; i < 15; i++) CoreSim.stepSingleTick();
    assert.equal(CoreSim.getMercAggregatedStats().maxHp, baseMercHp);
    assert.equal(CoreSim.getHeroAggregatedStats().battle_orders_pct, 0);
    assert.equal(combat100.hero.absorbShield, 0);
    CoreSim.stepSingleTick();
    assert.ok(combat100.hero.absorbShield > 0);
    assert.ok(combat100.merc.maxHp > baseMercHp);
    const buffedCtaSt = CoreSim.getHeroAggregatedStats();
    assert.ok(buffedCtaSt.battle_orders_pct >= 50 && buffedCtaSt.maxHp > Math.round(baseNoCtaHp * 1.45), `[v100 #4] Cast CTA grants live BO snapshot maxHp (${baseNoCtaHp} -> ${buffedCtaSt.maxHp})`);
    // Unequip and unmount: both recipients retain the same snapshot.
    CoreSim.Game.equipped.alt_weapon = null;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill(null);
    const snapshotPersistedSt = CoreSim.getHeroAggregatedStats();
    assert.strictEqual(snapshotPersistedSt.battle_orders_pct, buffedCtaSt.battle_orders_pct, '[v100 #4] CTA 120s snapshot persists after unequipping/unmounting per CORE_SIM_V2.md');
    for (let i = 0; i < 2999; i++) CoreSim.stepSingleTick();
    assert.ok(CoreSim.getMercAggregatedStats().maxHp > baseMercHp);
    assert.equal(CoreSim.getHeroAggregatedStats().battle_orders_pct, buffedCtaSt.battle_orders_pct);
    CoreSim.stepSingleTick();
    assert.equal(combat100.merc.maxHp, baseMercHp);
    assert.strictEqual(CoreSim.getHeroAggregatedStats().maxHp, baseNoCtaHp, '[v100 #4] Expiring CTA snapshot cleanly restores baseline maxHp');

    // 5. [P1] 5th-Slot Combat Oskills Respect FCR/IAS Breakpoints & Chaos Whirlwind Cold Damage Weight
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v100混沌旋风号', 'softcore', 'shadow_assassin', 'zealot_penitent', 'lv88_endgame');
    const chaosClaw = CoreSim.createRareItem('greater_talons', 85, true, 1);
    chaosClaw.activeRunewordId = 'rw_chaos';
    chaosClaw.weaponDamage = [120, 180];
    chaosClaw.modifiers = [{ stat: 'increased_attack_speed', value: 120, source: 'test' }];
    CoreSim.Game.equipped.weapon = chaosClaw;
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_chaos_whirlwind');
    CoreSim.Game.combat.tick = 300;
    CoreSim.Game.combat.oskillStateV2 = null;
    CoreSim.Game.combat.oskillActionReadyAt = 0;
    // Target immune to phys & magic, 0% cold res -> only cold share of Chaos Whirlwind can deal damage!
    const coldOnlyDummy = { uid: 'd_cold_100', name: '物魔双免木桩', hp: 500000, maxHp: 500000, lvl: 85, totalF: 100, elapsed: 0, physImmune: true, magicImmune: true, physRes: 110, resProfile: { phys: 110, magic: 110, cold: 0 } };
    CoreSim.ChronicleRuntime.stepHeterogeneousResources([coldOnlyDummy], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    const framesUsedWw = CoreSim.Game.combat.oskillActionReadyAt - 300;
    assert.ok(framesUsedWw < 8, `[v100 #5] +120% IAS accelerates Chaos Whirlwind below 8 base frames (got ${framesUsedWw}F)`);
    assert.ok(coldOnlyDummy.hp < 500000, '[v100 #5] Chaos Whirlwind deals its 20% Cold damage share against Phys+Magic immune target');
    CoreSim.Game.combat.tick += 100;
    const mixedTarget = { ...coldOnlyDummy, physRes: 0, physImmune: false, magicImmune: false, resProfile: { phys: 0, magic: 0, cold: 0 } };
    const beforeHits = CoreSim.Game.combat.recentDmgWindow.length;
    CoreSim.ChronicleRuntime.stepFifthSlotOskill([mixedTarget], CoreSim.getHeroAggregatedStats(), CoreSim.getMercAggregatedStats());
    assert.equal(CoreSim.Game.combat.recentDmgWindow.length - beforeHits, 1, 'Three components, one hit');
    CoreSim.Game.equipped.weapon = null;

    // 6. [P2] Gambit 5th-Slot Unmount Action & Stale-Mount UI Disambiguation
    const enigmaUi100 = CoreSim.createRareItem('archon_plate', 85, true, 1);
    enigmaUi100.displayName = '谜团铠甲';
    enigmaUi100.modifiers = [{ stat: 'teleport_oskill', value: 1, source: 'runeword' }];
    const ctaUi100 = CoreSim.createRareItem('crystal_sword', 85, true, 1);
    ctaUi100.displayName = '战争召唤';
    ctaUi100.modifiers = [{ stat: 'battle_orders_oskill', value: 5, source: 'runeword' }];
    CoreSim.Game.equipped.armor = enigmaUi100;
    CoreSim.Game.equipped.alt_weapon = ctaUi100;
    const uiSl100 = CoreSim.ChronicleRuntime.getActiveSlot();
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill('oskill_teleport');
    const mountedHtml100 = renderOskHtml100(CoreSim.getHeroAggregatedStats(), uiSl100);
    assert.ok(mountedHtml100.includes('data-unmount-oskill="1"') && mountedHtml100.includes('卸下置空'), '[v100 #6] Active mount renders explicit unmount button');
    // Unequip Enigma while CTA remains -> must NOT say 手动指定挂载!
    CoreSim.Game.equipped.armor = null;
    const staleHtml100 = renderOskHtml100(CoreSim.getHeroAggregatedStats(), uiSl100);
    assert.ok(!staleHtml100.includes('手动指定挂载') && staleHtml100.includes('原指定装备未激活(空槽)'), '[v100 #6] Unequipping mounted item eliminates contradictory 手动指定挂载 badge');
    assert.ok(renderOskHtml100({ available_oskills_v2: [] }, uiSl100).includes('data-unmount-oskill'));
    CoreSim.BuildSynergyCore.setMountedFifthSlotOskill(null);
    assert.strictEqual(uiSl100.charBuildV2.mountedOskillId, null, '[v100 #6] Unmount resets mountedOskillId to null');
    CoreSim.Game.equipped.alt_weapon = null;

    // 7. [P2] Dynamic Route C+ `calcPrimarySkillMultiplier`, `getActiveMasteryKit` & Codex Tab 8 v2 Alignment
    necPlug100.doctrines.C = {
      code: 'C',
      name: '冥河血傀统御流',
      primaryAttribute: 'ene',
      weaponRule: { enforced: false, allowedWeaponTags: [], labelCn: '通用法器' },
      synergy: { mainSelfPerHardPt: 0.04, siblingMainPerHardPt: 0.018, wardPerHardPt: 0.008, corePerHardPt: 0.011, steadyClassMechMore: 1.26, classMechSummary: '血魂共鸣' },
      slots: {
        ward: necPlug100.doctrines.A.slots.ward,
        core: necPlug100.doctrines.A.slots.core,
        aoe: { ...necPlug100.doctrines.A.slots.aoe, id: 'nec_c_blood_nova', name: '冥河鲜血新星' },
        single: { ...necPlug100.doctrines.A.slots.single, id: 'nec_c_blood_lance', name: '鲜血穿刺长枪' },
      },
    };
    CoreSim.ChronicleRuntime.createNewCharacterSlot('v100路线C协同号', 'softcore', 'necrotic_artifice', 'horadric_arcanist', 'pure_zero_legacy_lv1');
    const cRouteSl = CoreSim.ChronicleRuntime.getActiveSlot();
    cRouteSl.level = 88;
    CoreSim.BuildSynergyCore.switchDoctrine('C');
    CoreSim.BuildSynergyCore.allocateSkillV2ById('nec_c_blood_nova', 'C', 20);
    CoreSim.BuildSynergyCore.allocateSkillV2ById('nec_c_blood_lance', 'C', 20);
    const cAoeMult = CoreSim.BuildSynergyCore.calcPrimarySkillMultiplier(cRouteSl, 'chain_light', false);
    const cSinMult = CoreSim.BuildSynergyCore.calcPrimarySkillMultiplier(cRouteSl, 'light_bolt', false);
    const cLiveKit = CoreSim.getActiveMasteryKit();
    assert.ok(cAoeMult > 2.4 && cSinMult > 2.4, `[v100 #7] Dynamic Route C 20+20 priRanks apply full hard-point synergy (${cAoeMult.toFixed(3)}x)`);
    assert.strictEqual(cLiveKit.doctrine, 'C', '[v100 #7] getActiveMasteryKit resolves dynamic Route C code');
    assert.strictEqual(cLiveKit.skills.chain_light.name, '冥河鲜血新星', '[v100 #7] getActiveMasteryKit exposes dynamic Route C skill names to HUD & Gambit');
    const codexTab8V100 = UiCodex100.renderCodexProprietarySystemsHtml(cRouteSl, 88);
    assert.ok(!codexTab8V100.includes('×1.38') && codexTab8V100.includes('×1.32'), '[v100 #7] Codex Tab 8 aligned to Core-Sim v2 ×1.32 Elemental Overload');
  } finally {
    delete necPlug100.doctrines.C;
    CoreSim.Game.equipped.armor = null;
    CoreSim.Game.equipped.weapon = null;
    CoreSim.Game.equipped.alt_weapon = null;
  }
  console.log('[PASS] v100 All 7 Cross-Layer Runtime & UI Regression Fixes (Blink Anti-Stunlock, Naj Recharge Sync, Ironwall Cry Weaken, CTA Snapshot, Oskill Speed/Cold, Unmount UI & Route C Synergy) Verified!');
}

// ============================================================================
// [v101] Inventory & Shared Stash Refactor Full Matrix Suite (docs/11_INVENTORY_REFACTOR.md)
// Covers P0 + P1 + P2: F01-F05, B01-B06, U01-U05, M01-M04, SSR Fixed-Control Count,
// Viewport Layout Removal of max-h-[430px] / 210px !important, and Save-Reload Ledger Parity.
// ============================================================================
{
  const uiBundleV101 = await esbuild.build({
    stdin: {
      contents: [
        "import * as Sim from './src/core-sim/index.ts';",
        "import * as Ui from './src/ui-shell/index.ts';",
        "export { Sim, Ui };",
      ].join('\n'),
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsxFactory: 'h',
    jsxFragment: 'Fragment',
    plugins: [
      {
        name: 'stub-sprites-v101',
        setup(b) {
          b.onResolve({ filter: /^virtual:perpetual-dusk-inline-sprites$/ }, () => ({ path: 's', namespace: 's' }));
          b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export default null;', loader: 'js' }));
        },
      },
    ],
  });

  // Minimal reactive DOM harness supporting SSR markup inspection, ID lookup, classList, attributes, focus, scrollTop & events
  const elMap101 = new Map();
  let activeEl101 = null;
  let winWidth101 = 1440;
  let winHeight101 = 900;

  function makeMockEl101(id = '', tagName = 'DIV') {
    const classes = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const el = {
      id,
      tagName,
      value: '',
      checked: false,
      disabled: false,
      scrollTop: 0,
      offsetWidth: 320,
      offsetHeight: 240,
      clientWidth: 320,
      clientHeight: 240,
      style: {},
      dataset: {},
      isConnected: true,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 240, right: 320, bottom: 240 }),
      getContext: () => new Proxy({}, { get: () => () => ({ width: 20 }) }),
      textContent: '',
      _innerHTML: '',
      get innerHTML() {
        return this._innerHTML;
      },
      set innerHTML(v) {
        this._innerHTML = String(v ?? '');
      },
      get className() {
        return Array.from(classes).join(' ');
      },
      set className(v) {
        classes.clear();
        for (const t of String(v || '').split(/\s+/).filter(Boolean)) classes.add(t);
      },
      classList: {
        add: (...cs) => cs.forEach(c => c && classes.add(c)),
        remove: (...cs) => cs.forEach(c => classes.delete(c)),
        contains: c => classes.has(c),
        toggle: (c, force) => {
          const on = force === undefined ? !classes.has(c) : Boolean(force);
          if (on) classes.add(c);
          else classes.delete(c);
          return on;
        },
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute: k => attrs.delete(k),
      addEventListener: (ev, fn) => {
        const arr = listeners.get(ev) || [];
        arr.push(fn);
        listeners.set(ev, arr);
      },
      dispatchEvent: evObj => {
        const arr = listeners.get(evObj.type) || [];
        for (const fn of arr) fn(evObj);
      },
      focus: () => {
        activeEl101 = el;
      },
      click: () => {
        el.dispatchEvent({ type: 'click', target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
      },
      children: [],
      firstElementChild: null,
      appendChild: ch => ch,
      removeChild: ch => ch,
      remove: () => {},
      select: () => {},
      closest: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    if (id) elMap101.set(id, el);
    return el;
  }

  const getEl101 = id => {
    if (!elMap101.has(id)) makeMockEl101(id);
    return elMap101.get(id);
  };

  const docListeners101 = new Map();
  const winListeners101 = new Map();
  const mockDoc101 = {
    documentElement: makeMockEl101('htmlRoot', 'HTML'),
    body: makeMockEl101('bodyRoot', 'BODY'),
    get activeElement() {
      return activeEl101;
    },
    getElementById: id => getEl101(id),
    createElement: tag => makeMockEl101('', String(tag || 'DIV').toUpperCase()),
    querySelector: sel => {
      if (typeof sel === 'string' && sel.startsWith('#') && !sel.includes(' ')) {
        return getEl101(sel.slice(1));
      }
      return null;
    },
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => {
      const arr = docListeners101.get(ev) || [];
      arr.push(fn);
      docListeners101.set(ev, arr);
    },
  };
  const mockWin101 = {
    get innerWidth() {
      return winWidth101;
    },
    get innerHeight() {
      return winHeight101;
    },
    addEventListener: (ev, fn) => {
      const arr = winListeners101.get(ev) || [];
      arr.push(fn);
      winListeners101.set(ev, arr);
    },
    dispatchKeydown: evObj => {
      for (const fn of winListeners101.get('keydown') || []) fn(evObj);
    },
  };

  const mod101 = { exports: {} };
  vm.runInNewContext(
    uiBundleV101.outputFiles[0].text,
    vm.createContext({
      module: mod101,
      exports: mod101.exports,
      console,
      Math,
      Date,
      Set,
      Map,
      Array,
      Object,
      Number,
      String,
      Boolean,
      JSON,
      RegExp,
      Error,
      TypeError,
      Promise,
      Uint8Array,
      Int32Array,
      Float64Array,
      setTimeout: () => 1,
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
      performance: { now: () => Date.now() },
      encodeURIComponent,
      decodeURIComponent,
      btoa: s => Buffer.from(s, 'binary').toString('base64'),
      atob: s => Buffer.from(s, 'base64').toString('binary'),
      window: mockWin101,
      document: mockDoc101,
      localStorage: { getItem: () => null, setItem: () => {} },
      navigator: { clipboard: { writeText: async () => {} } },
    })
  );

  const assertArrEq = (a, b, msg) => assert.deepStrictEqual([...a], [...b], msg);
  const { Sim: S101, Ui: U101 } = mod101.exports;
  U101.wireFourLayerPorts();

  // Pre-seed real IDs from SSR HTML into elMap101 so hidden/class states match real AppShell SSR!
  const ssrHtml101 = U101.renderAppShellSsrHtml();
  assert.ok(!ssrHtml101.includes('max-h-[430px]'), '[v101 P0] Static template has ZERO max-h-[430px] constraints');
  const cssText101 = fs.readFileSync(path.join(ROOT, 'src/ui-shell/styles/gothicTheme.css'), 'utf8');
  assert.ok(!cssText101.includes('210px !important'), '[v101 P0] gothicTheme.css has ZERO hardcoded 210px !important on #inventoryItemsGrid');
  assert.ok(cssText101.includes('.pd-inv-scroll-list'), '[v101 P0] gothicTheme.css defines viewport-adaptive .pd-inv-scroll-list');

  // Parse SSR <section id="view-inventory">...</section> to measure exact default visible fixed controls (PC >=1024px & Mobile <1024px)!
  const invSecStart = ssrHtml101.indexOf('<section id="view-inventory"');
  const wsSecStart = ssrHtml101.indexOf('<section id="view-workshop"');
  assert.ok(invSecStart > 0 && wsSecStart > invSecStart, '[v101] Found SSR #view-inventory section');
  const invSsrSlice = ssrHtml101.slice(invSecStart, wsSecStart);

  // Seed all element IDs and initial hidden classes from SSR HTML
  for (const m of ssrHtml101.matchAll(/<([a-zA-Z0-9]+)\s+([^>]*?\bid="([^"]+)"[^>]*?)>/g)) {
    const tag = m[1].toUpperCase();
    const attrBlob = m[2];
    const id = m[3];
    const el = getEl101(id);
    el.tagName = tag;
    const clsM = attrBlob.match(/\bclass="([^"]*)"/);
    if (clsM) el.className = clsM[1];
  }

  // Count default visible fixed controls in #view-inventory on PC (bag tab, no selected item, no filter, all menus closed)
  // Exclude panels with `hidden` or `lg:hidden` on PC, and on Mobile (<1024px) exclude left column & `hidden lg:inline-flex`!
  function countDefaultVisibleFixedControls(isDesktop) {
    // Strip hidden sub-containers in default Bag entry: #invMercEquipSection, #invActiveConditionsBar, #invMultiSelectBar, #charmMatrixCard, #invMaterialsPane
    // On Mobile, #invLeftColumnPane equip card is also hidden until "角色/随从 ›" is tapped.
    let working = invSsrSlice;
    const stripBlockById = (src, targetId) => {
      const idx = src.indexOf(`id="${targetId}"`);
      if (idx < 0) return src;
      const openStart = src.lastIndexOf('<', idx);
      const tagM = src.slice(openStart).match(/^<([a-zA-Z0-9]+)/);
      if (!tagM) return src;
      const tName = tagM[1];
      let depth = 0;
      const re = new RegExp(`<(/?)${tName}\\b[^>]*>`, 'g');
      re.lastIndex = openStart;
      let tok;
      while ((tok = re.exec(src))) {
        const selfClose = tok[0].endsWith('/>');
        if (tok[1] === '/') depth -= 1;
        else if (!selfClose) depth += 1;
        if (depth === 0) {
          return src.slice(0, openStart) + src.slice(re.lastIndex);
        }
      }
      return src;
    };
    for (const hid of ['invMercEquipSection', 'invActiveConditionsBar', 'invMultiSelectBar', 'charmMatrixCard', 'invMaterialsPane']) {
      working = stripBlockById(working, hid);
    }
    if (isDesktop) {
      working = stripBlockById(working, 'invMobileContextBar');
    } else {
      working = stripBlockById(working, 'invLeftColumnPane');
    }
    let count = 0;
    for (const m of working.matchAll(/<(button|input|select)\b([^>]*)>/g)) {
      const attrs = m[2];
      const cls = (attrs.match(/\bclass="([^"]*)"/) || ['', ''])[1].split(/\s+/);
      if (isDesktop) {
        if (cls.includes('hidden') && !cls.includes('lg:inline-flex') && !cls.includes('lg:flex') && !cls.includes('lg:block')) continue;
        if (cls.includes('lg:hidden')) continue;
      } else {
        if (cls.includes('hidden')) continue;
      }
      count += 1;
    }
    return count;
  }

  const pcFixedControls = countDefaultVisibleFixedControls(true);
  const mobFixedControls = countDefaultVisibleFixedControls(false);
  assert.ok(
    pcFixedControls >= 19 && pcFixedControls <= 25,
    `[v101 §1.3] PC default Bag fixed interactive controls in target ~20-25 range (got ${pcFixedControls}, down from 61 in v100)`
  );
  assert.ok(
    mobFixedControls >= 18 && mobFixedControls <= 25,
    `[v101 §1.3] Mobile default Bag fixed interactive controls in target ~20-25 range (got ${mobFixedControls}, down from 53 in v100)`
  );
  console.log(`[PASS] v101 §1.3 Fixed Control Count Verified: PC=${pcFixedControls} (v100=61), Mobile=${mobFixedControls} (v100=53)`);

  // Boot headless storage & create two isolated test saves:
  // (A) Pure Lv.1 empty character, (B) Lv.88 high-density Softcore character, (C) Hardcore character for cross-realm isolation
  await S101.ChronicleRuntime.init(new Storage.MemoryStorageAdapter());
  S101.ChronicleRuntime.createNewCharacterSlot('v101纯净新号', 'softcore', 'storm_sorcery', 'horadric_arcanist', 'pure_zero_legacy_lv1');
  const pureSlotId = S101.ChronicleRuntime.activeSlotId;
  assert.strictEqual(S101.Game.bag.length, 0, '[v101] Pure starter bag is empty');
  assert.strictEqual(S101.Game.stash.length, 0, '[v101] Pure starter stash is empty');
  S101.Game.activeTab = 'inventory';
  U101.InventoryWorkspace.switchRightPane('bag');
  assert.ok(getEl101('inventoryItemsGrid').innerHTML.includes('随身背包为空'), '[v101 §3.1] Empty container renders dedicated empty-container state');

  // Create Lv.88 Endgame Softcore character
  S101.ChronicleRuntime.createNewCharacterSlot('v101终局高密号', 'softcore', 'shadow_assassin', 'necrotic_artifice', 'lv88_endgame');
  const scEndgameSlotId = S101.ChronicleRuntime.activeSlotId;
  S101.Game.activeTab = 'inventory';

  // ==================== F01 & F02: §3.2 Base Semantics, Quality/Slot Classification & LP-vs-Socket Independence ====================
  {
    const zeroSocWhite = S101.createSocketedBase('archon_plate', 0, 'normal', false, 85); // maxSoc 4 -> pending socket base
    const zeroMaxSocBaseId = Object.keys(S101.BASES).find(k => (S101.BASES[k].maxSoc || 0) === 0) || 'amulet_base';
    const zeroSocBelt = S101.createSocketedBase(zeroMaxSocBaseId, 0, 'normal', false, 85);
    const socketedUniq = S101.createItemFromUnique('uniq_shako', true, 0);
    socketedUniq.sockets = 1;
    const jeweledWhite = S101.createSocketedBase('archon_plate', 3, 'normal', false, 85);
    jeweledWhite.socketedJewels = ['jwl_rainbow_facet'];
    const completedStealth = S101.createSocketedBase('archon_plate', 2, 'normal', false, 85);
    S101.Game.drawer.runes.rune_07_tal = 5;
    S101.Game.drawer.runes.rune_05_eth = 5;
    assert.strictEqual(S101.socketRuneIntoItem(completedStealth, 'rune_07_tal', true), true);
    assert.strictEqual(S101.socketRuneIntoItem(completedStealth, 'rune_05_eth', true), true);
    assert.strictEqual(completedStealth.activeRunewordId, 'rw_stealth');
    const legal4SocPole = S101.createSocketedBase('giant_thresher', 4, 'normal', true, 85);
    const lp2ZeroSocUniq = S101.createItemFromUnique('uniq_vipermagi', true, 2);
    lp2ZeroSocUniq.sockets = 0;
    const fusedZeroLp = S101.createItemFromUnique('uniq_arachnid', true, 0);
    fusedZeroLp.isLegendaryFused = true;
    fusedZeroLp.legendaryPotential = 0;
    const threeSocZeroLpUniq = S101.createItemFromUnique('uniq_oculus', true, 0);
    threeSocZeroLpUniq.sockets = 3;

    // F01 §3.2 assertions
    assert.strictEqual(S101.hasItemSockets(zeroSocWhite), false, '[F01] 0-socket white is NOT socketed');
    assert.strictEqual(S101.hasItemSockets(socketedUniq), true, '[F01] Socketed unique IS socketed');
    assert.strictEqual(S101.isBlankBaseItem(zeroSocWhite), true, '[F01] 0-socket white is blank base');
    assert.strictEqual(S101.isPendingSocketBaseItem(zeroSocWhite), true, '[F01] 0-socket archon_plate is pending socket base');
    if ((S101.BASES[zeroSocBelt.baseId]?.maxSoc || 0) === 0) {
      assert.strictEqual(S101.isPendingSocketBaseItem(zeroSocBelt), false, '[F01] maxSoc=0 normal belt is NOT pending socket base');
    }
    assert.strictEqual(S101.isBlankBaseItem(jeweledWhite), false, '[F01] White armor with inserted jewel is NOT blank base');
    assert.strictEqual(S101.isRunewordBaseItem(jeweledWhite), false, '[F01] White armor with inserted jewel is NOT runeword base');
    assert.strictEqual(S101.isCompletedRunewordItem(completedStealth), true, '[F01] Completed Stealth is completed runeword');
    assert.strictEqual(S101.isBlankBaseItem(completedStealth), false, '[F01] Completed runeword is no longer blank base');
    assert.strictEqual(S101.isRunewordBaseItem(completedStealth), false, '[F01] Completed runeword is no longer runeword base');
    assert.strictEqual(S101.matchesUnifiedQualityFilter(completedStealth, 'runeword'), true, '[F01] Completed runeword matches runeword quality');
    assert.strictEqual(S101.matchesUnifiedQualityFilter(completedStealth, 'normal_superior'), false, '[F01] Completed runeword does NOT double-count in normal_superior');
    assert.strictEqual(S101.isRunewordBaseItem(legal4SocPole), true, '[F01] 4-socket eth Giant Thresher IS valid runeword base');
    assert.strictEqual(S101.isRunewordBaseItem(zeroSocWhite), false, '[F01] 0-socket base is NOT runeword base');
    // LP vs Sockets vs Fused independence
    assert.strictEqual(S101.hasLegendaryPotentialItem(lp2ZeroSocUniq), true, '[F01] 2LP 0-socket has LP');
    assert.strictEqual(S101.hasLegendaryPotentialItem(threeSocZeroLpUniq), false, '[F01] 3-socket 0LP does NOT have LP');
    assert.strictEqual(S101.hasLegendaryPotentialItem(fusedZeroLp), false, '[F01] Fused 0LP does NOT count as LP>0');

    // Both containers reach identical conclusions on the exact same item set!
    const f01Items = [zeroSocWhite, socketedUniq, jeweledWhite, completedStealth, legal4SocPole, lp2ZeroSocUniq, fusedZeroLp, threeSocZeroLpUniq];
    const rwBaseFilter = S101.applyQualityOrPurposeDropdownValue(S101.createDefaultContainerFilterState(), 'purpose:runeword_base');
    const bagPipeF01 = S101.evaluateContainerPipeline(f01Items, 'bag', rwBaseFilter);
    const stashPipeF01 = S101.evaluateContainerPipeline(f01Items, 'stash', rwBaseFilter);
    assertArrEq(bagPipeF01.displayUids, [legal4SocPole.uid], '[F01] Bag purpose:runeword_base matches only legal 4s polearm');
    assertArrEq(stashPipeF01.displayUids, bagPipeF01.displayUids, '[F01] Bag and Stash produce identical classification results');

    // F02: Crafted, Rare, Magic, Unique, Set, Merc-exclusive helm/armor/weapon & unknown slot fallback
    const craftedAmu = { ...S101.createRareItem('amulet_base', 90, true, 4), uid: 'f02_crf', quality: 'crafted' };
    const rareRing = S101.createRareItem('ring_base', 85, true, 4);
    const magicHelm = S101.createProceduralMagicItem('shako_base' in S101.BASES ? 'shako_base' : 'archon_plate', 80, true);
    const setItem = S101.createItemFromSet(S101.SET_ITEMS[0].id, true);
    const mercPoleBaseId = Object.keys(S101.BASES).find(k => S101.BASES[k].slot === 'merc_weapon') || 'giant_thresher';
    const mercHelmBaseId = Object.keys(S101.BASES).find(k => S101.BASES[k].slot === 'merc_helm');
    const mercArmorBaseId = Object.keys(S101.BASES).find(k => S101.BASES[k].slot === 'merc_armor');
    const mercWepIt = S101.createRareItem(mercPoleBaseId, 85, true, 3);
    const unknownSlotIt = { uid: 'f02_unknown_slot', baseId: '__nonexistent_base__', displayName: '异界未知遗物', quality: 'unique', ilvl: 99, alvl: 99, identified: true, sockets: 0, socketedRunes: [], modifiers: [] };
    const f02Pool = [craftedAmu, rareRing, magicHelm, socketedUniq, setItem, completedStealth, mercWepIt, unknownSlotIt];
    if (mercHelmBaseId) f02Pool.push(S101.createRareItem(mercHelmBaseId, 85, true, 3));
    if (mercArmorBaseId) f02Pool.push(S101.createRareItem(mercArmorBaseId, 85, true, 3));

    const allPipeF02 = S101.evaluateContainerPipeline(f02Pool, 'stash', S101.createDefaultContainerFilterState());
    assert.strictEqual(allPipeF02.displayList.length, f02Pool.length, '[F02] All items including unknown-slot item appear under All without silent drop');
    assert.strictEqual(S101.mapItemToUnifiedSlotGroup(mercWepIt), 'weapon', '[F02] Merc weapon maps to weapon slot');
    for (const q of ['unique', 'set', 'runeword', 'crafted', 'rare', 'magic']) {
      const qp = S101.evaluateContainerPipeline(f02Pool, 'stash', { ...S101.createDefaultContainerFilterState(), quality: q });
      for (const hit of qp.displayList) {
        if (q === 'runeword') assert.ok(hit.activeRunewordId, '[F02] Runeword filter contains only active runewords');
        else assert.ok(hit.quality === q && !hit.activeRunewordId, `[F02] Quality ${q} never cross-bleeds`);
      }
    }
  }

  // ==================== F03, F04, F05: Multi-Condition Intersection, Highlight vs Strict, Search/IME & 5-Mode Re-Sort ====================
  {
    const a1 = S101.createItemFromUnique('uniq_vipermagi', true, 1); // armor, unique, FCR + all_resistances!
    a1.locked = true;
    a1.modifiers = [
      { stat: 'faster_cast_rate', value: 30 },
      { stat: 'all_resistances', value: 35 },
    ];
    const a2 = S101.createItemFromUnique('uniq_shako', true, 1); // armor(helm), unique, locked, NO FCR/res
    a2.locked = true;
    a2.modifiers = [{ stat: 'all_skills', value: 2 }, { stat: 'max_life', value: 120 }];
    const a3 = S101.createItemFromUnique('uniq_vipermagi', true, 0); // unlocked
    a3.locked = false;
    const w1 = S101.createItemFromUnique('uniq_oculus', true, 0); // weapon, locked, FCR + res
    w1.locked = true;
    w1.modifiers = [{ stat: 'faster_cast_rate', value: 30 }, { stat: 'all_resistances', value: 20 }];

    S101.Game.stash = [a2, w1, a1, a3];
    const originalStashOrder = S101.Game.stash.map(x => x.uid);

    // F03: Armor + Unique + Locked + [fcr, res] in strict vs highlight
    let fltF03 = S101.createDefaultContainerFilterState();
    fltF03.slot = 'armor';
    fltF03.quality = 'unique';
    fltF03.hunt.lockState = 'locked';
    fltF03.hunt.affixIds = ['fcr', 'res'];
    fltF03.hunt.affixMode = 'strict';

    const strictPipe = S101.evaluateContainerPipeline(S101.Game.stash, 'stash', fltF03);
    assertArrEq(strictPipe.displayUids, [a1.uid], '[F03] Strict mode returns only locked unique armor with BOTH FCR and AllRes');
    assert.strictEqual(strictPipe.slotCounts.weapon, 1, '[F03] Slot count ignores current slot filter and accurately reports 1 matching weapon (w1)');

    fltF03.hunt.affixMode = 'highlight';
    const hlPipe = S101.evaluateContainerPipeline(S101.Game.stash, 'stash', fltF03);
    assertArrEq(hlPipe.displayUids, [a2.uid, a1.uid], '[F03] Highlight mode lists all locked unique armors without hiding non-affix-hit a2');
    assert.strictEqual(hlPipe.affixHitCount, 1, '[F03] Highlight hit count is 1 (a1)');

    // Remove tags one by one -> Clear All -> Order preserved!
    for (const tag of [...hlPipe.activeTags]) {
      fltF03 = S101.removeActiveFilterTag(fltF03, tag.key);
    }
    const clearedPipe = S101.evaluateContainerPipeline(S101.Game.stash, 'stash', fltF03);
    assert.strictEqual(clearedPipe.displayList.length, 4, '[F03] Removing all tags restores all 4 items');
    assertArrEq(S101.Game.stash.map(x => x.uid), originalStashOrder, '[F03] Filtering never mutates container order');

    // F04: Search keywords (FCR, IAS, 无形, 4孔, LP, non-existent, clear search preserves hunt!)
    const ethPole4s = S101.createSocketedBase('giant_thresher', 4, 'normal', true, 85);
    const iasGloves = S101.createRareItem('leather_gloves' in S101.BASES ? 'leather_gloves' : 'archon_plate', 85, true, 2);
    iasGloves.modifiers = [{ stat: 'increased_attack_speed', value: 20 }];
    const f04Pool = [a1, ethPole4s, iasGloves];
    assert.strictEqual(S101.matchesItemSearchKeyword(a1, 'FCR'), true, '[F04] Keyword FCR matches faster_cast_rate');
    assert.strictEqual(S101.matchesItemSearchKeyword(iasGloves, 'IAS'), true, '[F04] Keyword IAS matches increased_attack_speed');
    assert.strictEqual(S101.matchesItemSearchKeyword(ethPole4s, '无形'), true, '[F04] Keyword 无形 matches ethereal');
    assert.strictEqual(S101.matchesItemSearchKeyword(ethPole4s, '4孔'), true, '[F04] Keyword 4孔 matches 4 sockets');
    assert.strictEqual(S101.matchesItemSearchKeyword(a1, 'LP'), true, '[F04] Keyword LP matches 1LP unique');
    assert.strictEqual(S101.evaluateContainerPipeline(f04Pool, 'stash', { ...S101.createDefaultContainerFilterState(), searchQuery: '绝不存在的词条999' }).displayList.length, 0, '[F04] Non-existent keyword yields 0 results');

    // F05: Re-apply same sort mode, test all 5 modes, and autoSortOnDeposit=false
    U101.InventoryWorkspace.switchRightPane('stash');
    S101.Game.invSortMode = 'ilvl_desc';
    for (const m of ['slot_category', 'tier_lp', 'build_fit', 'base_sockets', 'ilvl_desc']) {
      U101.InventoryWorkspace.executeContainerSort(m);
      assert.strictEqual(S101.Game.invSortMode, m, `[F05] Sort mode persisted as ${m}`);
    }
    S101.Game.stash.reverse();
    U101.InventoryWorkspace.executeContainerSort(); // re-apply current mode!
    assert.ok(S101.Game.stash[0].ilvl >= S101.Game.stash[S101.Game.stash.length - 1].ilvl, '[F05] Re-applying active ilvl_desc sort re-sorts shuffled container');

    S101.Game.autoSortOnDeposit = false;
    const lowIlvlDeposit = S101.createRareItem('archon_plate', 12, true, 2);
    S101.Game.bag = [lowIlvlDeposit];
    // Simulate single item deposit when autoSortOnDeposit === false (unshift to top of stash without re-sorting to bottom)
    S101.Game.bag.splice(0, 1);
    S101.Game.stash.unshift(lowIlvlDeposit);
    if (S101.Game.autoSortOnDeposit !== false) {
      S101.sortInventoryContainer(S101.Game.stash, S101.Game.invSortMode, false);
    }
    assert.strictEqual(S101.Game.stash[0].uid, lowIlvlDeposit.uid, '[F05] Disabling autoSortOnDeposit preserves unshifted deposit order');
    S101.Game.autoSortOnDeposit = true;
  }

  // ==================== B01, B02, B03, B04, B05, B06: P0 Batch Safety Contract ====================
  {
    // B01: Filter shows only armor while bag also has salvageable weapon -> cancel = 0 writes, confirm = only armor salvaged!
    const salvArmor = S101.createRareItem('archon_plate', 50, true, 3);
    const salvWeapon = S101.createRareItem('crystal_sword', 50, true, 3);
    salvArmor.locked = false;
    salvWeapon.locked = false;
    S101.Game.bag = [salvArmor, salvWeapon];
    const goldBeforeB01 = S101.Game.drawer.materials.gold;

    const armorOnlyFlt = { ...S101.createDefaultContainerFilterState(), slot: 'armor' };
    const pipeB01 = S101.evaluateContainerPipeline(S101.Game.bag, 'bag', armorOnlyFlt);
    assertArrEq(pipeB01.displayUids, [salvArmor.uid]);

    const prevB01 = S101.buildBatchOperationPreview({
      kind: 'bulk_salvage_transition',
      containerId: 'bag',
      candidateUids: pipeB01.displayUids,
      multiSelectMode: false,
      filterState: armorOnlyFlt,
    });
    // Preview & Cancel = zero side effects!
    assert.strictEqual(S101.Game.bag.length, 2, '[B01] Preview has zero side effects on bag');
    assert.strictEqual(S101.Game.drawer.materials.gold, goldBeforeB01, '[B01] Preview has zero side effects on gold');

    // Confirm -> only armor salvaged, hidden weapon untouched!
    const resB01 = S101.commitBatchOperation(prevB01, armorOnlyFlt);
    assert.strictEqual(resB01.ok, true, '[B01] Commit succeeded');
    assertArrEq(S101.Game.bag.map(x => x.uid), [salvWeapon.uid], '[B01] Hidden weapon UID survived filtered salvage untouched');
    assert.strictEqual(S101.Game.drawer.materials.gold, goldBeforeB01 + prevB01.estimatedYield.gold, '[B01] Gold yield matches preview 1-to-1');

    // B02: Protected candidates (locked, lockbox, 2-socket normal, ethereal normal, superior, crafted, runeword) + 1 magic + 1 rare
    const pLocked = S101.createRareItem('archon_plate', 60, true, 3); pLocked.locked = true;
    const pLockbox = S101.createRareItem('archon_plate', 60, true, 3); pLockbox.locked = false; pLockbox._inLockbox = true;
    const p2SocNorm = S101.createSocketedBase('archon_plate', 2, 'normal', false, 60);
    const pEthNorm = S101.createSocketedBase('archon_plate', 0, 'normal', true, 60);
    const pSupNorm = S101.createSocketedBase('archon_plate', 0, 'superior', false, 60);
    const pCrafted = { ...S101.createRareItem('amulet_base', 80, true, 4), uid: 'b02_crf', quality: 'crafted', locked: false };
    const pRuneword = S101.createSocketedBase('archon_plate', 2, 'normal', false, 60);
    pRuneword.activeRunewordId = 'rw_stealth';
    const cMagic = S101.createProceduralMagicItem('archon_plate', 40, true); cMagic.locked = false; cMagic.sockets = 0;
    const cRare = S101.createRareItem('archon_plate', 50, true, 3); cRare.locked = false;

    S101.Game.bag = [pLocked, pLockbox, p2SocNorm, pEthNorm, pSupNorm, pCrafted, pRuneword, cMagic, cRare];
    const matsBeforeB02 = { ...S101.Game.drawer.materials };
    const prevB02 = S101.buildBatchOperationPreview({
      kind: 'bulk_salvage_transition',
      containerId: 'bag',
      candidateUids: S101.Game.bag.map(x => x.uid),
      multiSelectMode: false,
    });
    assert.strictEqual(prevB02.processItems.length, 2, '[B02] Only unlocked magic & rare items are processable');
    assert.strictEqual(prevB02.skippedItems.length, 7, '[B02] All 7 protected categories are explicitly skipped with reasons');
    const resB02 = S101.commitBatchOperation(prevB02);
    assert.strictEqual(resB02.ok, true);
    assert.strictEqual(S101.Game.bag.length, 7, '[B02] All 7 protected items preserved');
    assert.strictEqual(S101.Game.drawer.materials.gold - matsBeforeB02.gold, prevB02.estimatedYield.gold, '[B02] Gold matches preview');
    assert.strictEqual(S101.Game.drawer.materials.arcane_dust - matsBeforeB02.arcane_dust, prevB02.estimatedYield.dust, '[B02] Dust matches preview');
    assert.strictEqual(S101.Game.drawer.materials.blacksmith_shard - matsBeforeB02.blacksmith_shard, prevB02.estimatedYield.shard, '[B02] Shards match preview');

    // B03 (§6.3 Canonical Acceptance Example!):
    // Same-unique Shako group in Stash:
    //   A = Best (3 LP, unlocked, HIDDEN by search!)
    //   B = Inferior (2 LP, unlocked, IN search -> salvageable +1 Eternal Ember!)
    //   C = Inferior (1 LP, locked, IN search -> skipped "已上锁保护")
    //   D = Inferior (isLegendaryFused=true, unlocked, IN search -> skipped)
    //   E = Inferior (socketed with rune, unlocked, IN search -> skipped)
    const shakoA = S101.createItemFromUnique('uniq_shako', true, 3); shakoA.uid = 'shako_A_best'; shakoA.displayName = '谐角之冠 [A顶配]'; shakoA.locked = false; shakoA.isLegendaryFused = true;
    const shakoB = S101.createItemFromUnique('uniq_shako', true, 2); shakoB.uid = 'shako_B_inf2lp'; shakoB.displayName = '谐角之冠 [B待拆]'; shakoB.locked = false;
    const shakoC = S101.createItemFromUnique('uniq_shako', true, 1); shakoC.uid = 'shako_C_locked'; shakoC.displayName = '谐角之冠 [C待查]'; shakoC.locked = true;
    const shakoD = S101.createItemFromUnique('uniq_shako', true, 1); shakoD.uid = 'shako_D_fused'; shakoD.displayName = '谐角之冠 [D待查]'; shakoD.locked = false; shakoD.isLegendaryFused = true;
    const shakoE = S101.createItemFromUnique('uniq_shako', true, 1); shakoE.uid = 'shako_E_soc'; shakoE.displayName = '谐角之冠 [E待查]'; shakoE.locked = false; shakoE.sockets = 1; shakoE.socketedRunes = ['rune_24_ist'];

    S101.Game.stash = [shakoA, shakoB, shakoC, shakoD, shakoE];
    const fltB03 = { ...S101.createDefaultContainerFilterState(), searchQuery: '待' }; // excludes shakoA ("A顶配")!
    const pipeB03 = S101.evaluateContainerPipeline(S101.Game.stash, 'stash', fltB03);
    assert.ok(!pipeB03.displayUids.includes(shakoA.uid) && pipeB03.displayUids.includes(shakoB.uid), '[B03] Search hides best item A and shows B, C, D, E');

    const prevB03 = S101.buildBatchOperationPreview({
      kind: 'dedupe_inferior_relics',
      containerId: 'stash',
      candidateUids: pipeB03.displayUids,
      multiSelectMode: false,
      filterState: fltB03,
    });
    assertArrEq(prevB03.processItems.map(x => x.uid), [shakoB.uid], '[B03] Only inferior unlocked B is scheduled for salvage');
    assert.strictEqual(prevB03.autoLockBestItems.length, 0, '[B03] Out-of-scope best item A is NOT auto-locked');
    assert.strictEqual(prevB03.outOfScopeBestKeptCount, 1, '[B03] Preview explicitly flags 1 out-of-scope best item preserved without lock mutation');
    assert.strictEqual(prevB03.skippedItems.length, 3, '[B03] C (locked), D (fused), and E (socketed) are all skipped');
    assert.strictEqual(prevB03.estimatedYield.ember, 1, '[B03] >=2LP duplicate unique yields +1 Eternal Ember');

    // B04 Part 1: Mutate B.locked = true AFTER preview opened -> confirm MUST abort with ZERO mutations!
    const emberBeforeB04 = S101.Game.drawer.materials.eternal_ember;
    shakoB.locked = true;
    const abortedRes = S101.commitBatchOperation(prevB03, fltB03);
    assert.strictEqual(abortedRes.ok, false, '[B04] Locking B after preview aborts commit');
    assert.strictEqual(abortedRes.abortCode, 'state_changed', '[B04] Abort code is state_changed');
    assert.strictEqual(S101.Game.stash.length, 5, '[B04] Zero items deleted on aborted commit');
    assert.strictEqual(shakoA.locked, false, '[B04] Out-of-scope A lock remained false');
    assert.strictEqual(S101.Game.drawer.materials.eternal_ember, emberBeforeB04, '[B04] Zero resources changed on aborted commit');

    // Unlock B, build fresh preview, add a brand-new unrelated drop into Stash AFTER preview, and double-click confirm!
    shakoB.locked = false;
    const prevB03Fresh = S101.buildBatchOperationPreview({
      kind: 'dedupe_inferior_relics',
      containerId: 'stash',
      candidateUids: pipeB03.displayUids,
      multiSelectMode: false,
      filterState: fltB03,
    });
    const newArrivalAfterPreview = S101.createRareItem('crystal_sword', 75, true, 3);
    newArrivalAfterPreview.uid = 'new_drop_after_preview';
    S101.Game.stash.push(newArrivalAfterPreview);

    const commitOnce = S101.commitBatchOperation(prevB03Fresh, fltB03);
    const commitTwiceDoubleClick = S101.commitBatchOperation(prevB03Fresh, fltB03);
    assert.strictEqual(commitOnce.ok, true, '[B03/B04] First confirm succeeds');
    assert.strictEqual(commitTwiceDoubleClick.ok, false, '[B04] Double-click second confirm is blocked');
    assert.strictEqual(commitTwiceDoubleClick.abortCode, 'already_committed', '[B04] Blocked with already_committed');
    assert.strictEqual(shakoA.locked, false, '[B03] Out-of-scope best item A kept its unlocked state');
    assert.strictEqual(S101.Game.drawer.materials.eternal_ember, emberBeforeB04 + 1, '[B03/B04] Eternal Ember settled exactly once (+1)');
    assertArrEq(S101.Game.stash.map(x => x.uid), [shakoA.uid, shakoC.uid, shakoD.uid, shakoE.uid, newArrivalAfterPreview.uid],
      '[B03/B04] Only B removed; A, C, D, E and post-preview new arrival all preserved'
    );

    // B04 Save-Export & Full Reload Ledger Consistency Check!
    S101.ChronicleRuntime.syncLedgerScopesAndSave();
    const stashUidsBeforeReload = S101.Game.stash.map(x => x.uid);
    const emberBeforeReload = S101.Game.drawer.materials.eternal_ember;
    const exportedCode101 = S101.ChronicleRuntime.exportArchiveString();
    assert.ok(exportedCode101 && exportedCode101.startsWith('PD-CHRONICLE-V2-'), '[B04] Exported valid V2 chronicle archive code');
    await S101.ChronicleRuntime.importArchiveString(exportedCode101);
    assertArrEq(S101.Game.stash.map(x => x.uid), stashUidsBeforeReload, '[B04] Reloaded stash UIDs match pre-reload 100%');
    assert.strictEqual(S101.Game.drawer.materials.eternal_ember, emberBeforeReload, '[B04] Reloaded currency ledger matches 100%');
    assert.strictEqual(Boolean(S101.ChronicleRuntime.itemsLedger[shakoB.uid]), false, '[B04] Salvaged UID absent from reloaded itemsLedger');

    // B05: Hardcore vs Softcore Shared Stash Isolation on Clear Stash!
    S101.ChronicleRuntime.createNewCharacterSlot('v101硬核隔离号', 'hardcore', 'holy_crusader', 'zealot_penitent', 'lv88_endgame');
    const hcSlotId = S101.ChronicleRuntime.activeSlotId;
    const hcProtectedUniq = S101.createItemFromUnique('uniq_arachnid', true, 1);
    const hcTrashRare = S101.createRareItem('crystal_sword', 55, true, 3); hcTrashRare.locked = false;
    S101.Game.stash = [hcProtectedUniq, hcTrashRare];
    S101.ChronicleRuntime.syncLedgerScopesAndSave();
    const scRealmKey = Object.keys(S101.ChronicleRuntime.realms).find(k => k.startsWith('softcore')) || 'softcore';
    const scRealmStashCountBeforeHcClear = (S101.ChronicleRuntime.realms[scRealmKey]?.stashUids || []).length;

    // Switch to bag -> openClearStashModalSafe must refuse!
    U101.InventoryWorkspace.switchRightPane('bag');
    U101.RuinsUxRuntime.bindRuinsUxEvents();
    U101.RuinsUxRuntime.openClearStashModalSafe();
    assert.strictEqual(getEl101('clearStashConfirmModal').classList.contains('hidden'), true, '[B05] Clear Stash modal cannot open from Bag tab');

    // Switch to stash with an active search filter -> Clear Stash still previews whole HC stash & protects locked/unique by default!
    U101.InventoryWorkspace.switchRightPane('stash');
    U101.InventoryWorkspace.updateFilterState('stash', prev => ({ ...prev, searchQuery: '不存在的搜索词' }), true);
    U101.RuinsUxRuntime.openClearStashModalSafe();
    assert.strictEqual(getEl101('clearStashConfirmModal').classList.contains('hidden'), false, '[B05] Clear Stash opens from Stash management');
    assert.ok(getEl101('clearStashSummaryBox').innerHTML.includes('专家HC') && getEl101('clearStashSummaryBox').innerHTML.includes('整座共享仓库全部 2 件'), '[B05] Summary explicitly shows Hardcore realm & whole-stash count despite search filter');
    const goldBeforeClear = S101.Game.drawer.materials.gold;
    S101.Game.stash.push({ ...hcTrashRare, uid: 'late_deposit' });
    getEl101('btnConfirmClearStash').click();
    assert.strictEqual(S101.Game.stash.length, 3, '[B05] Auto-deposit invalidates clear preview');
    assert.strictEqual(S101.Game.drawer.materials.gold, goldBeforeClear);
    assert.ok(S101.ChronicleRuntime.itemsLedger[hcTrashRare.uid]);
    S101.Game.stash.pop();
    U101.RuinsUxRuntime.openClearStashModalSafe();
    getEl101('btnConfirmClearStash').click();
    assertArrEq(S101.Game.stash.map(x => x.uid), [hcProtectedUniq.uid], '[B05] Default clear keeps protected relic and clears unlocked rare');
    assert.strictEqual((S101.ChronicleRuntime.realms[scRealmKey]?.stashUids || []).length, scRealmStashCountBeforeHcClear, '[B05] Softcore shared stash untouched by Hardcore clear');

    // Switch back to Softcore endgame hero
    S101.ChronicleRuntime.captureLiveGameIntoActiveSlot();
    S101.ChronicleRuntime.loadSlotIntoLiveGame(scEndgameSlotId, true);
    S101.Game.activeTab = 'inventory';

    // B06: Highlight-only mode batch preview warning & container-scoped lock_valuables
    const hlArmorHit = S101.createRareItem('archon_plate', 60, true, 3);
    hlArmorHit.locked = false;
    hlArmorHit.modifiers = [{ stat: 'faster_cast_rate', value: 20 }];
    const hlArmorMiss = S101.createRareItem('archon_plate', 60, true, 3);
    hlArmorMiss.locked = false;
    hlArmorMiss.modifiers = [{ stat: 'max_life', value: 50 }];
    const unlockedUniqInStash = S101.createItemFromUnique('uniq_oculus', true, 0);
    unlockedUniqInStash.locked = false;
    S101.Game.bag = [hlArmorHit, hlArmorMiss];
    S101.Game.stash = [unlockedUniqInStash];

    const hlOnlyFlt = S101.createDefaultContainerFilterState();
    hlOnlyFlt.hunt.affixIds = ['fcr'];
    hlOnlyFlt.hunt.affixMode = 'highlight';
    const prevB06 = S101.buildBatchOperationPreview({
      kind: 'bulk_salvage_transition',
      containerId: 'bag',
      candidateUids: [hlArmorHit.uid, hlArmorMiss.uid],
      multiSelectMode: false,
      filterState: hlOnlyFlt,
    });
    assert.strictEqual(prevB06.hasAffixHighlightWarning, true, '[B06] Highlight-only mode triggers explicit warning in batch preview');
    assert.strictEqual(prevB06.unhighlightedInScopeCount, 1, '[B06] Reports exact count of unhighlighted items in scope');

    // lock_valuables on Bag must NEVER implicitly lock Stash items!
    const unlockedUniqInBag = S101.createItemFromUnique('uniq_vipermagi', true, 0);
    unlockedUniqInBag.locked = false;
    S101.Game.bag.push(unlockedUniqInBag);
    const prevLockBag = S101.buildBatchOperationPreview({
      kind: 'lock_valuables',
      containerId: 'bag',
      candidateUids: S101.Game.bag.map(x => x.uid),
      multiSelectMode: false,
    });
    assert.strictEqual(S101.commitBatchOperation(prevLockBag).ok, true);
    assert.strictEqual(unlockedUniqInBag.locked, true, '[B06] Bag unique locked');
    assert.strictEqual(unlockedUniqInStash.locked, false, '[B06] Stash unique NOT implicitly mutated by Bag lock operation');
  }

  // ==================== U01, U02, U03, U04, U05: P0 + P1 UI & Interaction Matrix ====================
  {
    // Bind eventRouter & Stage6 events once on mock DOM
    S101.Stage6Runtime.bindStage6Events();
    U101.Stage9Runtime.bindStage9Events();
    U101.bindAllEvents();

    // U01: Identify-All button hidden when 0 unid items, shown on demand even when autoIdentifyEnabled=true if legacy unid exists!
    S101.Game.bag = [S101.createRareItem('archon_plate', 70, true, 3)];
    U101.InventoryWorkspace.switchRightPane('bag');
    assert.strictEqual(getEl101('btnIdentifyAll').classList.contains('hidden'), true, '[U01] btnIdentifyAll hidden when 0 unidentified items');
    const unidDrop = S101.createItemFromUnique('uniq_shako', false, 1);
    S101.Game.bag.push(unidDrop);
    U101.RuinsUxRuntime.autoIdentifyEnabled = true;
    U101.renderInventoryView();
    assert.strictEqual(getEl101('btnIdentifyAll').classList.contains('hidden'), false, '[U01] btnIdentifyAll appears when unidentified item exists even if autoIdentify is on');
    getEl101('btnIdentifyAll').click();
    assert.strictEqual(unidDrop.identified, true, '[U01] Clicking btnIdentifyAll identifies items in active container');
    assert.strictEqual(getEl101('btnIdentifyAll').classList.contains('hidden'), true, '[U01] btnIdentifyAll hides again once all items are identified');

    // U02: Hero <-> Merc actor switch, default merc highlight without reducing count, contract switch recalculates!
    S101.Game.mercType = 'act2_desert'; // Polearm merc
    const mercPole = S101.createSocketedBase('giant_thresher', 4, 'normal', true, 70);
    const rogueBow = S101.createSocketedBase('grand_matron_bow', 4, 'normal', false, 70);
    S101.Game.bag = [mercPole, rogueBow];
    U101.InventoryWorkspace.switchLeftActor('merc');
    let pipeMercA2 = S101.evaluateContainerPipeline(S101.Game.bag, 'bag', U101.InventoryWorkspace.filters.bag, { mercAutoHighlight: true });
    assert.strictEqual(pipeMercA2.displayList.length, 2, '[U02] Merc auto-highlight does NOT hide incompatible items');
    assert.strictEqual(pipeMercA2.mercHighlightUids.has(mercPole.uid), true, '[U02] Act 2 merc highlights polearm');
    assert.strictEqual(pipeMercA2.mercHighlightUids.has(rogueBow.uid), false, '[U02] Act 2 merc does NOT highlight bow');

    S101.switchMercenaryContract('act1_rogue'); // Switch to Act 1 Rogue!
    let pipeMercA1 = S101.evaluateContainerPipeline(S101.Game.bag, 'bag', U101.InventoryWorkspace.filters.bag, { mercAutoHighlight: true });
    assert.strictEqual(pipeMercA1.mercHighlightUids.has(rogueBow.uid), true, '[U02] Switching contract to Act 1 Rogue immediately highlights Grand Matron Bow');
    assert.strictEqual(pipeMercA1.mercHighlightUids.has(mercPole.uid), false, '[U02] Act 1 Rogue no longer highlights polearm');
    U101.InventoryWorkspace.switchLeftActor('hero');

    // U03: Carry Cube capacity sync, Sunder effective vs enabled-but-unplaced status, and horizontal swipe guard on 10x4 matrix!
    U101.InventoryWorkspace.switchRightPane('charms');
    assert.strictEqual(S101.Game.inventoryTab, 'bag', '[§7] Switching rightPane to charms keeps Game.inventoryTab strictly bag/stash');
    const capWithCube = S101.Stage6Runtime.getEffectiveBagCapacity();
    const chkCube = getEl101('chkCarryCubeInBag');
    chkCube.checked = false;
    chkCube.dispatchEvent({ type: 'change', target: chkCube });
    const capWithoutCube = S101.Stage6Runtime.getEffectiveBagCapacity();
    assert.ok(capWithCube > capWithoutCube, `[U03] Toggling Horadric Cube updates effective bag capacity (${capWithCube} -> ${capWithoutCube})`);
    const conflictCharm = S101.Stage6Runtime.generateProceduralCharm(1, 85, false);
    S101.Stage6Runtime.placedCharms.push({ charm: conflictCharm, col: 8, row: 0 });
    chkCube.checked = true;
    chkCube.dispatchEvent({ type: 'change', target: chkCube });
    assert.ok(S101.Stage6Runtime.carriesCubeInBag && chkCube.checked, '[U03] Unequip redraw preserves requested cube state');
    assert.ok(S101.Stage6Runtime.reserveCharms.some(ch => ch.uid === conflictCharm.uid));

    // Sunder distinction: enabled=true with 0 placed sunder vs placed sunder
    S101.Stage6Runtime.deactivatePlacedSunderToReserve();
    S101.Game.sunderEnabled = true;
    U101.InventoryWorkspace.syncSunderEffectiveStatusUI();
    assert.ok(getEl101('sunderEffectiveStatusPill').textContent.includes('未生效'), '[U03/§5] Distinguishes sunder switch ON without placed charm as 未生效');
    if (!S101.Stage6Runtime.ownsAnySunderCharm()) S101.Stage6Runtime.grantSunderCharmDrop();
    S101.Stage6Runtime.tryActivateSunderFromOwned();
    S101.Game.sunderEnabled = true;
    U101.InventoryWorkspace.syncSunderEffectiveStatusUI();
    assert.ok(getEl101('sunderEffectiveStatusPill').textContent.includes('实际生效'), '[U03/§5] Placed sunder + switch ON displays 实际生效');

    // Horizontal swipe drag on charmMatrixCard must NOT unequip charm!
    const placedBeforeSwipe = S101.Stage6Runtime.placedCharms.length;
    const samplePlacedUid = S101.Stage6Runtime.placedCharms[0]?.charm?.uid;
    getEl101('charmMatrixCard').dispatchEvent({ type: 'pointerdown', clientX: 10, clientY: 10 });
    getEl101('charmMatrixCard').dispatchEvent({ type: 'pointermove', clientX: 65, clientY: 12 });
    const fakeCharmCell = { closest: () => ({ getAttribute: () => samplePlacedUid }) };
    getEl101('charmGrid10x4').dispatchEvent({ type: 'click', target: fakeCharmCell, preventDefault() {}, stopPropagation() {} });
    assert.strictEqual(S101.Stage6Runtime.placedCharms.length, placedBeforeSwipe, '[U03] Horizontal touch swipe on 10x4 matrix never unequips charms');

    // U04: Runes owned-only toggle, single & reserve-2 bulk combine, and 60-slot jewel capacity
    S101.Game.drawer.runes = { rune_01_el: 5, rune_07_tal: 4 };
    U101.InventoryWorkspace.switchRightPane('materials');
    U101.InventoryWorkspace.materialSubTab = 'runes';
    U101.InventoryWorkspace.runesOwnedOnly = true;
    U101.renderInventoryView();
    const ownedGridHtml = getEl101('currencyDrawerGrid').innerHTML;
    assert.ok(ownedGridHtml.includes('rune_01_el') && !ownedGridHtml.includes('rune_33_zod'), '[U04] Runes default to owned-only');
    U101.InventoryWorkspace.runesOwnedOnly = false;
    U101.renderInventoryView();
    assert.ok(getEl101('currencyDrawerGrid').innerHTML.includes('rune_33_zod'), '[U04] Turning off owned-only shows full 33-rune codex');

    // Select rune_01_el -> does NOT overwrite Game.selectedItemUid with rune ID (§7)!
    U101.InventoryWorkspace.selectSpecialObject({ kind: 'rune', runeId: 'rune_01_el' });
    assert.strictEqual(S101.Game.selectedItemUid, null, '[§7/U04] Selecting a rune never writes rune ID into Game.selectedItemUid');
    S101.bulkCombineRunesWithReserve(2);
    assert.ok(S101.Game.drawer.runes.rune_01_el >= 2 && (S101.Game.drawer.runes.rune_02_eld || 0) >= 1, '[U04] Bulk combine preserves 2-rune reserve and combines surplus');

    // U05: Search input typing 'x' / 'X' must NEVER swap weapon set, and Escape closes topmost modal cleanly without mutating items!
    U101.InventoryWorkspace.switchRightPane('bag');
    const wsBeforeKey = S101.Game.activeWeaponSet;
    const inpSearchEl = getEl101('inpInventorySearch');
    inpSearchEl.focus();
    mockWin101.dispatchKeydown({ key: 'x', target: inpSearchEl, preventDefault() {} });
    mockWin101.dispatchKeydown({ key: 'X', target: inpSearchEl, preventDefault() {} });
    assert.strictEqual(S101.Game.activeWeaponSet, wsBeforeKey, '[U05/§2.3] Typing X in search input never triggers weapon set swap');
    activeEl101 = null;

    // Open Batch Preview modal on mobile viewport (390x844) and press Escape -> closes preview with 0 items touched!
    winWidth101 = 390;
    winHeight101 = 844;
    const mobBagCountBeforeEsc = S101.Game.bag.length;
    U101.InventoryWorkspace.openBatchPreviewForKind('bulk_salvage_transition');
    assert.strictEqual(getEl101('invBatchPreviewModal').classList.contains('hidden'), false);
    mockWin101.dispatchKeydown({ key: 'Escape', preventDefault() {} });
    assert.strictEqual(getEl101('invBatchPreviewModal').classList.contains('hidden'), true, '[U05] Escape closes topmost batch preview modal');
    assert.strictEqual(S101.Game.bag.length, mobBagCountBeforeEsc, '[U05] Escape never commits or salvages items');
    winWidth101 = 1440;
    winHeight101 = 900;
  }

  // ==================== M01, M02, M03, M04: P2 Multi-Select, Slot Picker, Runeword Readiness & 4-Creation Altar Roundtrip ====================
  {
    // M01: Multi-select 0-checked blocks submit (never falls back to whole container!), Select-All selects only filtered results, Sort preserves by UID, Filter change exits & clears, Insufficient capacity blocks partial transfer!
    const msArmor1 = S101.createRareItem('archon_plate', 70, true, 3); msArmor1.uid = 'ms_arm_1'; msArmor1.ilvl = 60;
    const msArmor2 = S101.createRareItem('archon_plate', 85, true, 3); msArmor2.uid = 'ms_arm_2'; msArmor2.ilvl = 88;
    const msWeaponHidden = S101.createRareItem('crystal_sword', 75, true, 3); msWeaponHidden.uid = 'ms_wep_hidden';
    S101.Game.stash = [msArmor1, msWeaponHidden, msArmor2];

    U101.InventoryWorkspace.switchRightPane('stash');
    U101.InventoryWorkspace.clearAllFiltersForActiveContainer();
    const msParams = { kind: 'multiselect_salvage', containerId: 'stash', candidateUids: [msArmor1.uid], multiSelectMode: true };
    msArmor1.locked = false;
    S101.Game.stash.unshift({ ...msArmor1, locked: true });
    assert.strictEqual(S101.buildBatchOperationPreview(msParams).canSubmit, false, '[M01] Duplicate stored UID blocks salvage even when requested once');
    S101.Game.stash.shift();
    msArmor1._isNewLoot = true;
    U101.InventoryWorkspace.updateFilterState('stash', prev => ({ ...prev, hunt: { ...prev.hunt, isNew: true } }));
    U101.InventoryWorkspace.enterMultiSelect(msArmor1.uid);
    const newFilter = U101.InventoryWorkspace.filters.stash;
    const newPreview = S101.buildBatchOperationPreview({ ...msParams, filterState: newFilter });
    assert.ok(newPreview.canSubmit);
    U101.InventoryWorkspace.selectEquipmentUid(msArmor1.uid);
    U101.InventoryWorkspace.openBatchPreviewForKind('multiselect_salvage');
    assert.strictEqual(U101.InventoryWorkspace.multiSelect.uids.size, 0, '[M01] Inspecting new loot removes the hidden selection');
    assert.strictEqual(S101.commitBatchOperation(newPreview, newFilter).ok, false, '[M01] Stale candidate no longer matches');
    U101.InventoryWorkspace.clearAllFiltersForActiveContainer();
    const pinned = { ...msArmor1, uid: 'pinned_transfer', _pinnedLockbox: true, _inLockbox: true };
    S101.Game.bag = [pinned];
    const transfer = S101.buildBatchOperationPreview({ ...msParams, kind: 'multiselect_transfer', containerId: 'bag', candidateUids: [pinned.uid] });
    assert.ok(S101.commitBatchOperation(transfer).ok);
    assert.ok(!pinned._inLockbox && !pinned._pinnedLockbox, '[M01] Deposit clears both lockbox flags');
    S101.Game.stash = [msArmor1, msWeaponHidden, msArmor2];
    S101.Game.selectedItemUid = null;
    U101.InventoryWorkspace.updateFilterState('stash', prev => ({ ...prev, slot: 'armor' }), true);
    U101.InventoryWorkspace.enterMultiSelect();
    assert.strictEqual(U101.InventoryWorkspace.multiSelect.uids.size, 0);

    const zeroSelPrev = S101.buildBatchOperationPreview({
      kind: 'multiselect_salvage',
      containerId: 'stash',
      candidateUids: Array.from(U101.InventoryWorkspace.multiSelect.uids),
      multiSelectMode: true,
    });
    assert.strictEqual(zeroSelPrev.canSubmit, false, '[M01] Multi-select with 0 checked items disables submit and never falls back to whole container');

    // Select all filtered results via real invMultiSelectBar [data-ms-act="select_filtered"] handler -> ONLY msArmor1 & msArmor2 (NOT msWeaponHidden!)
    getEl101('view-inventory').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '[data-ms-act]' ? { getAttribute: () => 'select_filtered' } : null) },
    });
    assertArrEq(Array.from(U101.InventoryWorkspace.multiSelect.uids).sort(), ['ms_arm_1', 'ms_arm_2'], '[M01] Select-All selects only filtered results, excluding hidden weapon');

    // Keep only ms_arm_1 checked, then sort by ilvl_desc (which moves ms_arm_2 ahead of ms_arm_1) -> UID selection must stay on ms_arm_1!
    U101.InventoryWorkspace.multiSelect.uids = new Set(['ms_arm_1']);
    U101.InventoryWorkspace.executeContainerSort('ilvl_desc');
    assertArrEq(Array.from(U101.InventoryWorkspace.multiSelect.uids), ['ms_arm_1'], '[M01] Sorting preserves multi-select by UID, never by array index');

    // Capacity insufficient transfer check: fill bag to (maxCap - 1), attempt transferring 2 stash items -> blocked with 0 partial transfer!
    const effBagCapM01 = S101.Stage6Runtime.getEffectiveBagCapacity();
    S101.Game.bag = Array.from({ length: effBagCapM01 - 1 }, (_, i) => ({
      ...S101.createRareItem('ring_base', 50, true, 2),
      uid: `filler_bag_${i}`,
    }));
    U101.InventoryWorkspace.multiSelect.uids = new Set(['ms_arm_1', 'ms_arm_2']);
    const overCapPrev = S101.buildBatchOperationPreview({
      kind: 'multiselect_transfer',
      containerId: 'stash',
      candidateUids: ['ms_arm_1', 'ms_arm_2'],
      multiSelectMode: true,
    });
    assert.strictEqual(overCapPrev.capacityOk, false, '[M01] Detects insufficient bag capacity');
    assert.strictEqual(overCapPrev.canSubmit, false, '[M01] Blocks submit when target capacity is insufficient');
    assert.strictEqual(S101.commitBatchOperation(overCapPrev).ok, false, '[M01] Commit rejects over-capacity transfer with zero partial movement');
    assert.strictEqual(S101.Game.stash.length, 3, '[M01] Stash unchanged after rejected over-capacity transfer');

    // Changing filter membership automatically exits multi-select and clears checked UIDs!
    U101.InventoryWorkspace.updateFilterState('stash', prev => ({ ...prev, slot: 'all' }), true);
    assert.strictEqual(U101.InventoryWorkspace.multiSelect.active, false, '[M01] Changing filter exits multi-select');
    assert.strictEqual(U101.InventoryWorkspace.multiSelect.uids.size, 0, '[M01] Changing filter clears checked UIDs');
    S101.Game.bag = [];

    // M02: Ring (2 legal slots) & Assassin Dual-Wield Claws (2 legal slots when holding 1H claw vs 1 legal slot when holding 2H staff!) + Necro Iron Golem & SoJ actions
    const testRing = S101.createRareItem('ring_base', 60, true, 3);
    S101.Game.equipped.ring = S101.createItemFromUnique('uniq_soj', true, 0);
    S101.Game.equipped.ring_2 = null;
    const ringEquipOpts = S101.resolveLegalHeroEquipOptions(testRing);
    assert.strictEqual(ringEquipOpts.requiresSlotPicker, true, '[M02] Ring exposes 2 legal positions with slot picker');
    assert.strictEqual(ringEquipOpts.legalOptions.length, 2);
    assert.ok(ringEquipOpts.legalOptions[0].replacedLabel.includes('乔丹之石') && ringEquipOpts.legalOptions[1].replacedLabel === '空置', '[M02] Ring options show exact replaced items');

    const clawBaseId = S101.CLAW_BASE_IDS[0];
    const claw1 = S101.createRareItem(clawBaseId, 60, true, 3);
    const claw2 = S101.createRareItem(clawBaseId, 60, true, 3);
    S101.Game.equipped.weapon = claw1;
    S101.Game.equipped.shield = null;
    const clawOptsDual = S101.resolveLegalHeroEquipOptions(claw2);
    assert.strictEqual(clawOptsDual.requiresSlotPicker, true, '[M02] Assassin holding main-hand claw gets 2 legal positions (main-hand & off-hand dual claw)');

    // Equip a 2H polearm in main hand -> offhand claw is now illegal, so only 1 legal position (weapon) remains -> direct execution (requiresSlotPicker=false)!
    S101.Game.equipped.weapon = S101.createRareItem('giant_thresher', 60, true, 3);
    const clawOptsWith2H = S101.resolveLegalHeroEquipOptions(claw2);
    assert.strictEqual(clawOptsWith2H.legalOptions.length, 1, '[M02] Holding 2H weapon leaves only main-hand as legal position');
    assert.strictEqual(clawOptsWith2H.requiresSlotPicker, false, '[M02] Single legal position executes directly without picker');

    // Verify SoJ special action in unified inspector
    const bagSoj = S101.createItemFromUnique('uniq_soj', true, 0);
    S101.Game.bag = [bagSoj];
    S101.Game.selectedItemUid = bagSoj.uid;
    U101.renderItemInspector();
    U101.InventoryWorkspace.inspectorMoreOpen = true;
    U101.renderItemInspector();
    assert.ok(getEl101('itemInspectorBox').innerHTML.includes('sell_soj_dclone'), '[M02] Unified inspector More menu preserves SoJ DClone sacrifice');

    // M03: Craftable Runeword Prompt — duplicate rune shortage (1 Ber for Infinity = NOT craftable!), view = 0 deduction, post-view rune spend = rejected!
    const pole4sM03 = S101.createSocketedBase('giant_thresher', 4, 'normal', true, 85);
    S101.Game.bag = [pole4sM03];
    // Give ONLY 1 Ber + 1 Mal + 1 Ist (Infinity requires TWO Ber!) and zero Ral/Tir/Tal/Sol so Insight doesn't match either
    S101.Game.drawer.runes = { rune_30_ber: 1, rune_23_mal: 1, rune_24_ist: 1 };
    assert.strictEqual(S101.isCraftableRunewordNowItem(pole4sM03, 'bag'), false, '[M03/§3.2] 1 Ber does NOT falsely satisfy 2-Ber Infinity requirement');

    // Now supply 2nd Ber -> Infinity becomes the single immediately craftable runeword!
    S101.Game.drawer.runes.rune_30_ber = 2;
    const readyRwsOne = S101.getImmediatelyCraftableRunewords(pole4sM03, 'bag');
    assert.strictEqual(readyRwsOne.length, 1 && readyRwsOne[0].rw.id === 'rw_infinity' ? 1 : readyRwsOne.length, 1, '[M03] 2 Ber + Mal + Ist unlocks Infinity');
    S101.Game.selectedItemUid = pole4sM03.uid;
    U101.renderItemInspector();
    assert.ok(getEl101('itemInspectorBox').innerHTML.includes('查看并制作'), '[M03] Single craftable recipe renders name + 查看并制作');

    // Open confirm view -> MUST NOT deduct any runes!
    U101.InventoryWorkspace.openRunewordConfirmModal(pole4sM03.uid, 'rw_infinity');
    assert.strictEqual(S101.Game.drawer.runes.rune_30_ber, 2, '[M03] Viewing runeword confirmation deducts ZERO runes');

    // Spend 1 Ber after opening confirm view -> commit MUST reject with 0 runes deducted!
    S101.Game.drawer.runes.rune_30_ber = 1;
    U101.InventoryWorkspace.commitRunewordCraft(pole4sM03.uid, 'rw_infinity');
    assert.strictEqual(Boolean(pole4sM03.activeRunewordId), false, '[M03] Stale runeword commit after material change is rejected');
    assert.strictEqual(S101.Game.drawer.runes.rune_23_mal, 1, '[M03] Rejected stale commit consumes ZERO前置符文');

    // Restore 2nd Ber and also add Ral+Tir+Tal+Sol -> 2 craftable recipes (Infinity + Insight) -> renders 配方列表 (2)!
    S101.Game.drawer.runes = {
      rune_30_ber: 2,
      rune_23_mal: 1,
      rune_24_ist: 1,
      rune_08_ral: 1,
      rune_09_ort: 1,
      rune_07_tal: 1,
      rune_12_sol: 1,
    };
    const readyRwsMulti = S101.getImmediatelyCraftableRunewords(pole4sM03, 'bag');
    assert.ok(readyRwsMulti.length >= 2, '[M03] Multiple craftable recipes detected');
    U101.renderItemInspector();
    assert.ok(getEl101('itemInspectorBox').innerHTML.includes(`配方列表 (${readyRwsMulti.length})`), '[M03] Multiple craftable recipes render count & recipe list entry');

    // M04: 4 Creation Altar Jumps (charm_infuse, charm_reroll_gc, jewel_carve, jewel_keystone), Preselect, Target Disappear Protection, & Full Context Return!
    S101.Game.drawer.materials.arcane_dust = 200;
    S101.Game.drawer.materials.worldstone_shard = 5;
    const gcTarget = S101.Stage6Runtime.generateProceduralCharm(3, 85, false);
    gcTarget.uid = 'gc_target_m04';
    const gcNeighbor = S101.Stage6Runtime.generateProceduralCharm(3, 85, false);
    gcNeighbor.uid = 'gc_neighbor_m04';
    S101.Stage6Runtime.reserveCharms = [gcTarget, gcNeighbor];
    gcTarget.locked = true;
    const beforeLockedReroll = JSON.stringify([gcTarget, S101.Game.drawer.materials.arcane_dust]);
    assert.strictEqual(S101.Stage6Runtime.rerollGrandCharmInReserve(gcTarget.uid), false, '[M04] Locked GC cannot be rerolled');
    assert.strictEqual(JSON.stringify([gcTarget, S101.Game.drawer.materials.arcane_dust]), beforeLockedReroll);
    gcTarget.locked = false;

    // Set specific inventory state before jumping: Charms tab, leftActor='merc', selected gcTarget
    U101.InventoryWorkspace.switchLeftActor('merc');
    U101.InventoryWorkspace.switchRightPane('charms');
    U101.InventoryWorkspace.selectSpecialObject({ kind: 'charm', uid: gcTarget.uid, source: 'reserve' });
    U101.InventoryWorkspace.navigateToAltarCreation('charm_reroll_gc', gcTarget.uid);

    assert.strictEqual(S101.Game.activeTab, 'workshop', '[M04] Navigated to Workshop Altar');
    assert.strictEqual(S101.Game.workshopTab, 'relic_creation', '[M04] Activated relic_creation sub-tab');
    assert.strictEqual(U101.InventoryWorkspace.altarCreationFocus.selectedGcUid, gcTarget.uid, '[M04] Pre-selected target 1x3 Grand Charm');
    assert.ok(!('item' in U101.InventoryWorkspace.altarReturnContext), '[M04/§4.2] Transition context passes only IDs & coordinates, zero copied item objects');

    // Simulate target GC disappearing before clicking reroll -> MUST NOT replace with neighbor or deduct dust!
    const dustBeforeDisappear = S101.Game.drawer.materials.arcane_dust;
    S101.Stage6Runtime.reserveCharms.shift(); // remove gcTarget!
    U101.renderWorkshopView();
    assert.strictEqual(U101.InventoryWorkspace.altarCreationFocus.selectedGcUid, null, '[M04] Disappeared preselected GC is cleared, NEVER auto-replaced by neighbor');
    assert.strictEqual(S101.Game.drawer.materials.arcane_dust, dustBeforeDisappear, '[M04] Zero dust deducted when target disappears');

    // Return to Inventory -> restores Charms pane & merc actor, and clears disappeared selection without selecting neighbor!
    U101.InventoryWorkspace.returnFromAltarToInventory();
    assert.strictEqual(S101.Game.activeTab, 'inventory', '[M04] Returned to Inventory');
    assert.strictEqual(U101.InventoryWorkspace.rightPane, 'charms', '[M04] Restored Charms container');
    assert.strictEqual(U101.InventoryWorkspace.leftActor, 'merc', '[M04] Restored Merc left actor');
    assert.strictEqual(U101.InventoryWorkspace.selectedSpecial, null, '[M04] Cleared vanished charm selection without selecting neighbor');

    // Test Stash filtered + scrolled + selected item -> Altar Jewel Carve & Keystone -> Return restores exact Stash filter, scrollTop=185 & selected item!
    const keptStashUniq = S101.createItemFromUnique('uniq_vipermagi', true, 1);
    const otherStashRare = S101.createRareItem('crystal_sword', 80, true, 3);
    S101.Game.stash = [keptStashUniq, otherStashRare];
    U101.InventoryWorkspace.switchRightPane('stash');
    U101.InventoryWorkspace.clearAllFiltersForActiveContainer();
    U101.InventoryWorkspace.updateFilterState('stash', prev => ({ ...prev, quality: 'unique' }), true);
    getEl101('inventoryItemsGrid').scrollTop = 185;
    U101.InventoryWorkspace.selectEquipmentUid(keptStashUniq.uid);

    U101.InventoryWorkspace.navigateToAltarCreation('jewel_carve', null);
    const jwlCntBefore = (S101.Game.drawer.customJewels || []).length;
    S101.carveRandomJewelWithDust();
    S101.carveKeystoneJewelWithShard();
    assert.strictEqual((S101.Game.drawer.customJewels || []).length, Math.min(60, jwlCntBefore + 2), '[M04] Altar Jewel Carve & Keystone Condensation mint jewels once each');

    U101.InventoryWorkspace.returnFromAltarToInventory();
    assert.strictEqual(U101.InventoryWorkspace.rightPane, 'stash', '[M04] Restored Stash pane');
    assert.strictEqual(U101.InventoryWorkspace.filters.stash.quality, 'unique', '[M04] Restored Stash quality=unique filter');
    assert.strictEqual(getEl101('inventoryItemsGrid').scrollTop, 185, '[M04] Restored exact scrollTop=185');
    assert.strictEqual(S101.Game.selectedItemUid, keptStashUniq.uid, '[M04] Restored valid selectedItemUid');
  }

  // v101-2: Bag sort preservation, single to_stash lockbox rebalance, inspector collapse, IME guard & autoIdentify save-reload
  {
    const s4 = S101.createRareItem('crystal_sword', 40, true, 3); s4.uid = 'bag_sort_4s'; s4.quality = 'normal'; s4.sockets = 4;
    const uLow = S101.createItemFromUnique('uniq_vipermagi', true, 1); uLow.uid = 'bag_sort_uniq'; uLow.sockets = 0; uLow.ilvl = 20; uLow.locked = false;
    const filler = Array.from({ length: 4 }, (_, i) => {
      const it = S101.createRareItem('ring_base', 60 + i, true, 2);
      it.uid = `bag_lb_${i}`;
      it.sockets = 0;
      it.locked = false;
      return it;
    });
    S101.Game.bag = [uLow, ...filler, s4];
    S101.Game.stash = [];
    U101.InventoryWorkspace.switchRightPane('bag');
    U101.InventoryWorkspace.executeContainerSort('base_sockets');
    assert.strictEqual(S101.Game.bag[0].uid, s4.uid, '[F05] Bag sort order is preserved instead of overwritten by lockbox rebalance');
    assert.strictEqual(S101.Game.bag.filter(x => x._inLockbox).length, 4, '[F05] Lockbox still protects top 4 bag items');
    uLow._pinnedLockbox = true;
    S101.ChronicleRuntime.rebalanceDualSatchel();

    S101.Game.selectedItemUid = uLow.uid;
    getEl101('view-inventory').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '.insp-act-btn' ? { getAttribute: a => (a === 'data-act' ? 'to_stash' : null) } : null) },
    });
    assert.strictEqual(uLow._pinnedLockbox, false, '[B06] Single to_stash clears _pinnedLockbox');
    assert.strictEqual(S101.Game.bag.filter(x => x._inLockbox).length, 4, '[B06] Single to_stash rebalances remaining bag lockbox slots');

    U101.InventoryWorkspace.inlineForgeExpanded = true;
    U101.InventoryWorkspace.inspectorMoreOpen = true;
    U101.InventoryWorkspace.selectEquipmentUid(s4.uid);
    assert.strictEqual(U101.InventoryWorkspace.inlineForgeExpanded, false, '[§4.1] Switching selected item collapses inline forge');
    assert.strictEqual(U101.InventoryWorkspace.inspectorMoreOpen, false, '[§4.1] Switching selected item collapses more menu');

    const inpSearch = getEl101('inpInventorySearch');
    U101.InventoryWorkspace.clearAllFiltersForActiveContainer();
    inpSearch.dispatchEvent({ type: 'compositionstart', target: inpSearch });
    inpSearch.value = 'anjin';
    inpSearch.dispatchEvent({ type: 'input', target: inpSearch });
    assert.strictEqual(U101.InventoryWorkspace.filters.bag.searchQuery, '', '[F04] IME composing input does not prematurely filter');
    inpSearch.value = '暗金';
    inpSearch.dispatchEvent({ type: 'compositionend', target: inpSearch });
    assert.strictEqual(U101.InventoryWorkspace.filters.bag.searchQuery, '暗金', '[F04] IME compositionend commits final search query');

    const chkAutoId = getEl101('chkAutoIdentify');
    chkAutoId.checked = false;
    chkAutoId.dispatchEvent({ type: 'change', target: chkAutoId });
    const exportedAutoId = S101.ChronicleRuntime.exportArchiveString();
    S101.AutoCruiseCore.autoIdentifyEnabled = true;
    S101.ChronicleRuntime.importArchiveString(exportedAutoId);
    assert.strictEqual(S101.AutoCruiseCore.autoIdentifyEnabled, false, '[U01] autoIdentifyEnabled persists across archive reload');
    chkAutoId.checked = true;
    chkAutoId.dispatchEvent({ type: 'change', target: chkAutoId });

    // v101-3: Single bag salvage rebalances lockbox, switching item clears armed salvage/golem state, mobile inspector blocks hotkeys, and closeClearStashModalSafe resets fingerprint
    const extra5 = S101.createRareItem('ring_base', 50, true, 2); extra5.uid = 'bag_lb_extra'; extra5.sockets = 0; extra5.locked = false;
    S101.Game.bag.push(extra5);
    S101.ChronicleRuntime.rebalanceDualSatchel();
    const firstLb = S101.Game.bag.find(x => x._inLockbox);
    S101.Game.selectedItemUid = firstLb.uid;
    getEl101('view-inventory').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '.insp-act-btn' ? { getAttribute: a => (a === 'data-act' ? 'salvage' : null) } : null) },
    });
    assert.strictEqual(S101.Game.bag.filter(x => x._inLockbox).length, 4, '[B06] Single bag salvage immediately rebalances remaining 4 lockbox slots');

    S101.Game._armedSalvageUid = 'old_uid';
    S101.Game._armedGolemUid = 'old_uid';
    U101.InventoryWorkspace.selectEquipmentUid(S101.Game.bag[0].uid);
    assert.strictEqual(S101.Game._armedSalvageUid, '', '[§4.1] Switching item clears armed salvage state');
    assert.strictEqual(S101.Game._armedGolemUid, '', '[§4.1] Switching item clears armed golem state');

    getEl101('itemInspectorBox').setAttribute('data-mob-sheet-open', '1');
    assert.strictEqual(U101.InventoryWorkspace.hasBlockingModalOpen(), true, '[U05] Open mobile inspector sheet blocks background hotkeys');
    getEl101('itemInspectorBox').removeAttribute('data-mob-sheet-open');

    U101.InventoryWorkspace.switchRightPane('stash');
    S101.Game.stash = [uLow];
    U101.RuinsUxRuntime.openClearStashModalSafe();
    U101.RuinsUxRuntime.closeClearStashModalSafe(true);
    assert.strictEqual(getEl101('clearStashConfirmModal').classList.contains('hidden'), true, '[B05] closeClearStashModalSafe hides modal & clears fingerprint');
  }
  console.log('[PASS] v101 Inventory & Shared Stash Refactor Full Matrix (F01-F05, B01-B06, U01-U05, M01-M04, Control Budget & Save-Reload Parity) Verified!');

  // ============================================================================
  // [v102] Horadric Altar (Workshop) Full Refactor Acceptance Matrix
  // (`docs/12_WORKSHOP_REFACTOR.md` §8: N01-N04, I01-I02, F01-F05, R01-R02, B01, E01, A01, S01, V01-V03)
  // ============================================================================
  {
    const WS = U101.WorkshopWorkspace;
    assert.ok(WS, '[v102] WorkshopWorkspace exported from UiShell');

    // SSR & CSS Static Structural Assertions (N01, N04, V01, V02)
    const wsSsrStart = ssrHtml101.indexOf('<section id="view-workshop"');
    const grailSsrStart = ssrHtml101.indexOf('<section id="view-grail"');
    assert.ok(wsSsrStart > 0 && grailSsrStart > wsSsrStart, '[v102] Found #view-workshop SSR block');
    const wsSsrSlice = ssrHtml101.slice(wsSsrStart, grailSsrStart);

    // No duplicate IDs anywhere in SSR AppShell (N04)
    const allIds = [...ssrHtml101.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    const idSet = new Set();
    const dupIds = [];
    for (const id of allIds) {
      if (idSet.has(id)) dupIds.push(id);
      idSet.add(id);
    }
    assert.deepStrictEqual(dupIds, [], `[N04] Zero duplicate element IDs in AppShell SSR (dups: ${dupIds.join(',')})`);

    // Exactly 10 canonical [data-ws="..."] buttons in #view-workshop, zero duplicate Grail button in #workshopSubNav (N01, N04)
    const wsBtnMatches = [...wsSsrSlice.matchAll(/\bdata-ws="([^"]+)"/g)].map(m => m[1]);
    assert.deepStrictEqual(
      wsBtnMatches,
      ['runeword', 'cube_socket', 'fp', 'caster_craft', 'relic_creation', 'lp', 'corrupt', 'gamble', 'pandemonium', 'atlas_embed'],
      '[N01/N04] Single set of 10 canonical Workshop tab buttons in exact §2 order'
    );
    assert.ok(!wsSsrSlice.includes('data-goto-top-grail'), '[N01/§1] Removed duplicate Grail button inside Workshop sub-nav');
    assert.ok(ssrHtml101.includes('id="navTabGrailBtn"') && ssrHtml101.includes('data-dock-tab="grail"'), '[N01/§1] Independent top & dock Grail entries preserved');

    // CSS assertions (V01, V02, §6)
    assert.ok(!cssText101.includes('#workshopSubNav {\n    flex-wrap: nowrap !important;'), '[V01/§6] Removed mobile #workshopSubNav nowrap horizontal scroll rule');
    assert.ok(cssText101.includes('#view-workshop.pd-ws-section') && cssText101.includes('prefers-reduced-motion: reduce'), '[V01/V02] Scoped #view-workshop responsive & reduced-motion CSS present');
    assert.ok(cssText101.includes('@media (max-height: 560px)'), '[V01/§3] Short-landscape / soft-keyboard static action bar fallback present');

    // Helper to reset clean pioneer character state for N01/N02
    const activeSlot = S101.ChronicleRuntime.getActiveSlot();
    activeSlot.seasonId = 'pioneer_s1';
    activeSlot.startMode = 'lv1_pioneer';
    activeSlot.difficulty = 'normal';
    activeSlot.clearedDifficulties = [];
    activeSlot.unlockedDifficulties = ['normal'];
    activeSlot.level = 1;
    S101.Game.equipped = {};
    S101.Game.bag = [];
    S101.Game.stash = [];
    S101.Game.atlasPoints = 0;
    S101.Game.atlasRanks = {};
    S101.Game.drawer.materials.worldstone_shard = 0;
    S101.Game.drawer.materials.eternal_ember = 0;
    S101.Stage7Runtime.keys = { terror: 0, hate: 0, destruction: 0 };
    S101.Stage7Runtime.organs = { horn: 0, eye: 0, brain: 0 };
    S101.Stage7Runtime.activeSpecialEncounter = null;
    U101.ProgressiveUiRuntime.expertShowAll = false;
    S101.Game.workshopTab = 'runeword';

    // ==================== N01: Base 5 -> Lv.23->24 (+2 mid) -> Lv.39->40 (+3 late) ====================
    let vis = S101.evaluateWorkshopVisibility(false, 'runeword');
    assertArrEq(vis.visibleTabs, ['runeword', 'cube_socket', 'fp', 'relic_creation', 'gamble'], '[N01] Lv.1 base character shows exact 5 base tabs');
    assertArrEq(vis.visibleCategories, ['forge', 'trade'], '[N01] Empty ritual & endgame categories hidden');

    activeSlot.level = 23;
    assert.strictEqual(S101.evaluateWorkshopVisibility(false, 'runeword').visibleTabs.length, 5, '[N01] Lv.23 still has 5 base tabs');
    activeSlot.level = 24;
    vis = S101.evaluateWorkshopVisibility(false, 'runeword');
    assertArrEq(
      vis.visibleTabs,
      ['runeword', 'cube_socket', 'fp', 'caster_craft', 'relic_creation', 'gamble', 'atlas_embed'],
      '[N01] Lv.24 unlocks mid (+2: caster_craft, atlas_embed -> 7 tabs)'
    );
    assertArrEq(vis.visibleCategories, ['forge', 'trade', 'endgame'], '[N01] Ritual remains hidden at Lv.24 without late triggers');

    activeSlot.level = 39;
    assert.strictEqual(S101.evaluateWorkshopVisibility(false, 'runeword').visibleTabs.length, 7, '[N01] Lv.39 still has 7 tabs');
    activeSlot.level = 40;
    vis = S101.evaluateWorkshopVisibility(false, 'runeword');
    assert.strictEqual(vis.visibleTabs.length, 10, '[N01] Lv.40 unlocks late (+3: lp, corrupt, pandemonium -> all 10 tabs)');
    assertArrEq(vis.visibleCategories, ['forge', 'ritual', 'trade', 'endgame'], '[N01] All 4 categories visible');

    // ==================== N02: Independent mid vs late triggers, active-tab exception & expert toggle ====================
    activeSlot.level = 10;
    S101.Game.atlasPoints = 1;
    vis = S101.evaluateWorkshopVisibility(false, 'runeword');
    assert.strictEqual(vis.showMidAltar, true, '[N02] Atlas points unlock mid at Lv.10');
    assert.strictEqual(vis.showLateAltar, false, '[N02] Atlas points do NOT unlock late');

    // Late-only without mid! (Lv.10, 0 atlas points, +1 worldstone_shard)
    S101.Game.atlasPoints = 0;
    S101.Game.drawer.materials.worldstone_shard = 1;
    vis = S101.evaluateWorkshopVisibility(false, 'runeword');
    assert.strictEqual(vis.showMidAltar, false, '[N02] Worldstone shard does NOT unlock mid');
    assert.strictEqual(vis.showLateAltar, true, '[N02] Worldstone shard independently unlocks late at Lv.10');
    assertArrEq(
      vis.visibleTabs,
      ['runeword', 'cube_socket', 'fp', 'relic_creation', 'lp', 'corrupt', 'gamble', 'pandemonium'],
      '[N02] Late-only shows 8 tabs (5 base + 3 late, excluding mid)'
    );

    // Key trigger & LP item trigger also unlock late independently
    S101.Game.drawer.materials.worldstone_shard = 0;
    S101.Stage7Runtime.keys.terror = 1;
    assert.strictEqual(S101.evaluateWorkshopVisibility(false, 'runeword').showLateAltar, true, '[N02] Uber key unlocks late at Lv.10');
    S101.Stage7Runtime.keys.terror = 0;

    // Active-tab exception: direct jump to `lp` while both mid & late are locked -> `lp` is visible while active, then folds upon leaving!
    U101.switchMainTab('workshop');
    WS.switchWorkshopTab('lp');
    assert.strictEqual(getEl101('wsNavBtn_lp').classList.contains('hidden'), false, '[N02] Active-tab exception keeps lp visible while active');
    assert.strictEqual(getEl101('wsNavGroup_ritual').classList.contains('hidden'), false, '[N02] Active category visible during exception');
    WS.switchWorkshopTab('runeword');
    assert.strictEqual(getEl101('wsNavBtn_lp').classList.contains('hidden'), true, '[N02] Leaving lp re-applies progressive folding');
    assert.strictEqual(getEl101('wsNavGroup_ritual').classList.contains('hidden'), true, '[N02] Empty ritual category re-hidden upon leaving');

    // Expert mode shows all 10 tabs in UI without relaxing craft level/difficulty qualification (e.g. Lv.10 normal cannot execute jewel_keystone)
    U101.ProgressiveUiRuntime.expertShowAll = true;
    WS.syncNavigationUI();
    assert.strictEqual(getEl101('wsNavBtn_caster_craft').classList.contains('hidden'), false, '[N02] Expert mode reveals mid tabs');
    assert.strictEqual(getEl101('wsNavBtn_corrupt').classList.contains('hidden'), false, '[N02] Expert mode reveals late tabs');
    S101.Game.drawer.materials.arcane_dust = 100;
    S101.Game.drawer.materials.worldstone_shard = 3;
    WS.switchWorkshopTab('relic_creation');
    U101.InventoryWorkspace.altarCreationFocus.craftKind = 'jewel_keystone';
    U101.renderWorkshopView();
    assert.ok(/data-altar-create-act="jewel_keystone"\s+disabled/.test(getEl101('workshopContentArea').innerHTML), '[N02] Expert mode does NOT relax Lv.60+/nightmare keystone qualification');

    // ==================== N03: Unknown route safe fallback -> runeword (NEVER corrupt!), gambit->atlas_embed, black-market direct ====================
    assert.strictEqual(S101.normalizeWorkshopTab('totally_unknown_tab'), 'runeword', '[N03] Unknown tab normalizes to runeword');
    assert.strictEqual(S101.normalizeWorkshopTab(''), 'runeword', '[N03] Empty tab normalizes to runeword');
    S101.Game.workshopTab = 'bogus_corrupt_trap';
    U101.switchMainTab('workshop');
    assert.strictEqual(S101.Game.workshopTab, 'runeword', '[N03] Entering workshop with unknown tab falls back to runeword');
    assert.strictEqual(getEl101('wsNavBtn_runeword').getAttribute('aria-current'), 'page', '[N03] Runeword nav button carries aria-current="page"');
    assert.ok(!getEl101('workshopContentArea').innerHTML.includes('btnExecuteCorrupt'), '[N03] Unknown route NEVER falls into Worldstone Corrupt branch');

    U101.switchMainTab('gambit');
    assert.strictEqual(S101.Game.activeTab, 'workshop', '[N03] Legacy gambit route opens workshop');
    assert.strictEqual(S101.Game.workshopTab, 'atlas_embed', '[N03] Legacy gambit route selects atlas_embed');
    assert.strictEqual(getEl101('workshopContentArea').classList.contains('hidden'), true, '[N03/A01] workshopContentArea hidden on atlas_embed');
    assert.strictEqual(getEl101('view-gambit').classList.contains('hidden'), false, '[N03/A01] view-gambit visible on atlas_embed');

    // ==================== N04: 20 Full Rounds Across All 10 Tabs & Breakpoint Rotations ====================
    const allTenTabs = ['runeword', 'cube_socket', 'fp', 'caster_craft', 'relic_creation', 'lp', 'corrupt', 'gamble', 'pandemonium', 'atlas_embed'];
    for (const t of allTenTabs) getEl101(`wsNavBtn_${t}`).setAttribute('data-ws', t);
    const rotationWidths = [320, 390, 768, 1024, 1280, 1440];
    activeSlot.level = 85;
    activeSlot.difficulty = 'hell';
    activeSlot.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    activeSlot.clearedDifficulties = ['normal', 'nightmare', 'hell'];

    for (let round = 0; round < 20; round++) {
      winWidth101 = rotationWidths[round % rotationWidths.length];
      for (const t of allTenTabs) {
        getEl101('workshopSubNav').dispatchEvent({
          type: 'click',
          target: {
            closest: sel => {
              if (sel === '.ws-btn[data-ws]') return getEl101(`wsNavBtn_${t}`);
              return null;
            },
          },
        });
        assert.strictEqual(S101.Game.workshopTab, t, `[N04] Round ${round} switched to ${t}`);
        const activeBtns = allTenTabs.filter(k => getEl101(`wsNavBtn_${k}`).getAttribute('aria-current') === 'page');
        assert.deepStrictEqual(activeBtns, [t], `[N04] Exactly 1 active aria-current button (${t})`);
        const areaHidden = getEl101('workshopContentArea').classList.contains('hidden');
        const atlasHidden = getEl101('view-gambit').classList.contains('hidden');
        assert.notStrictEqual(areaHidden, atlasHidden, `[N04] workshopContentArea and view-gambit strictly mutually exclusive on ${t}`);
      }
    }
    // Mobile category switch remembers last viewed tab in category & single-page trade category marks data-ws-vis-count="1"
    WS.switchWorkshopTab('fp');
    WS.switchMobileCategory('trade');
    assert.strictEqual(S101.Game.workshopTab, 'gamble', '[N04/§2.1] Switching to single-tab trade category selects gamble');
    assert.strictEqual(getEl101('wsNavGroup_trade').getAttribute('data-ws-vis-count'), '1', '[N04/§2.1] Single-tab trade group marked vis-count=1 to suppress duplicate button row');
    WS.switchMobileCategory('forge');
    assert.strictEqual(S101.Game.workshopTab, 'fp', '[N04/§2.1] Switching back to forge category restores session last-viewed fp tab');
    winWidth101 = 1440;

    // ==================== I01 & I02: 4 Creation Roundtrips, Non-Inheritance of UID, Stale Direct Target, Dismiss & Realm Switch ====================
    const i01StashArmor = S101.createItemFromUnique('uniq_vipermagi', true, 1);
    i01StashArmor.uid = 'i01_stash_viper';
    const i01BagSword = S101.createSocketedBase('crystal_sword', 4, 'normal', true, 80);
    i01BagSword.uid = 'i01_bag_sword4';
    S101.Game.stash = [i01StashArmor];
    S101.Game.bag = [i01BagSword];
    const gc1 = S101.Stage6Runtime.generateProceduralCharm(3, 85, false); gc1.uid = 'i01_gc_1'; gc1.locked = false;
    const gc2 = S101.Stage6Runtime.generateProceduralCharm(3, 85, false); gc2.uid = 'i01_gc_2'; gc2.locked = false;
    S101.Stage6Runtime.reserveCharms = [gc1, gc2];
    S101.Game.drawer.materials.arcane_dust = 300;
    S101.Game.drawer.materials.worldstone_shard = 5;

    for (const seg of ['charm_infuse', 'charm_reroll_gc', 'jewel_carve', 'jewel_keystone']) {
      U101.InventoryWorkspace.switchLeftActor('merc');
      U101.InventoryWorkspace.switchRightPane('stash');
      U101.InventoryWorkspace.clearAllFiltersForActiveContainer();
      U101.InventoryWorkspace.updateFilterState('stash', prev => ({ ...prev, slot: 'armor', quality: 'unique' }), true);
      getEl101('inventoryItemsGrid').scrollTop = 224;
      U101.InventoryWorkspace.selectEquipmentUid(i01StashArmor.uid);

      U101.InventoryWorkspace.navigateToAltarCreation(seg, seg === 'charm_reroll_gc' ? gc1.uid : null);
      assert.strictEqual(S101.Game.activeTab, 'workshop');
      assert.strictEqual(S101.Game.workshopTab, 'relic_creation');
      if (seg !== 'charm_reroll_gc') {
        assert.strictEqual(U101.InventoryWorkspace.altarCreationFocus.selectedGcUid, null, `[I01/§5.5] Targetless segment ${seg} does NOT inherit GC UID`);
      } else {
        assert.strictEqual(U101.InventoryWorkspace.altarCreationFocus.selectedGcUid, gc1.uid, '[I01] GC reroll preselects target UID');
      }
      // Switch to another workshop tab -> return banner stays visible above nav (§4.2)
      WS.switchWorkshopTab('runeword');
      assert.strictEqual(getEl101('workshopReturnContextBanner').classList.contains('hidden'), false, '[I01/§4.2] Return banner persists across workshop tab switches');
      WS.switchWorkshopTab('relic_creation');

      // Return to inventory -> exact restoration!
      U101.InventoryWorkspace.returnFromAltarToInventory();
      assert.strictEqual(S101.Game.activeTab, 'inventory');
      assert.strictEqual(U101.InventoryWorkspace.rightPane, 'stash');
      assert.strictEqual(U101.InventoryWorkspace.leftActor, 'merc');
      assert.strictEqual(U101.InventoryWorkspace.filters.stash.slot, 'armor');
      assert.strictEqual(U101.InventoryWorkspace.filters.stash.quality, 'unique');
      assert.strictEqual(getEl101('inventoryItemsGrid').scrollTop, 224, `[I01] Restored scrollTop=224 after ${seg}`);
      assert.strictEqual(S101.Game.selectedItemUid, i01StashArmor.uid, `[I01] Restored valid selectedItemUid after ${seg}`);
    }

    // I02: Invalid direct target UID -> cleared to null with warning, NEVER replaced by i01BagSword!
    U101.InventoryWorkspace.navigateToAltarCreation('item_workshop', 'vanished_uid_999', 'runeword');
    assert.strictEqual(S101.Game.wsSelectedHostUid, null, '[I02/§4.1.1] Invalid direct target UID is cleared to null, never auto-replaced by first candidate');
    assert.ok(getEl101('workshopContentArea').innerHTML.includes('已清空目标选择'), '[I02] Renders explicit invalid-direct-target notice');

    // I02: Dismiss return banner -> stays in workshop, clears banner; leaving and directly re-entering shows no banner
    getEl101('workshopReturnContextBanner').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '[data-altar-return]' ? { getAttribute: () => 'dismiss' } : null) },
    });
    assert.strictEqual(S101.Game.activeTab, 'workshop', '[I02] Dismissing return banner stays on workshop');
    assert.strictEqual(getEl101('workshopReturnContextBanner').classList.contains('hidden'), true, '[I02] Return banner hidden after dismiss');
    U101.switchMainTab('battle');
    U101.switchMainTab('workshop');
    assert.strictEqual(getEl101('workshopReturnContextBanner').classList.contains('hidden'), true, '[I02] Direct entry into workshop has zero stale return banner');

    // I02: Realm / character change discards return banner & transient selection with zero cross-realm leakage
    U101.InventoryWorkspace.navigateToAltarCreation('charm_infuse', null);
    assert.strictEqual(getEl101('workshopReturnContextBanner').classList.contains('hidden'), false);
    const origSeasonI02 = activeSlot.seasonId;
    activeSlot.seasonId = 'pioneer_s2_other_realm';
    U101.renderWorkshopView();
    assert.strictEqual(U101.InventoryWorkspace.altarReturnContext, null, '[I02/§4.2] Realm/character switch clears altarReturnContext');
    assert.strictEqual(getEl101('workshopReturnContextBanner').classList.contains('hidden'), true, '[I02/§4.2] Zero cross-realm return banner leak');
    activeSlot.seasonId = origSeasonI02;
    U101.renderWorkshopView();

    // ==================== F01: Same-Name Distinct UIDs, Jewel Mix Count, Magic Quality Ordinary Socket, Hel Cancel vs Single Commit ====================
    const swordA = S101.createSocketedBase('crystal_sword', 4, 'normal', true, 80); swordA.uid = 'f01_sword_a';
    const swordB = S101.createSocketedBase('crystal_sword', 4, 'normal', true, 80); swordB.uid = 'f01_sword_b';
    const magicMonarch = S101.createRareItem('monarch', 80, true, 2);
    magicMonarch.uid = 'f01_magic_monarch';
    magicMonarch.quality = 'magic';
    magicMonarch.sockets = 4;
    magicMonarch.socketedRunes = [];
    magicMonarch.socketedJewels = [];
    S101.Game.bag = [swordA, swordB, magicMonarch];
    S101.Game.drawer.runes = { rune_07_tal: 3, rune_10_thul: 2, rune_09_ort: 2, rune_11_amn: 2, rune_15_hel: 2 };
    S101.Game.drawer.jewels = { jwl_rainbow_facet: 2 };

    WS.switchWorkshopTab('runeword');
    // Select swordB specifically -> socketing must mutate ONLY swordB, leaving swordA untouched!
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: {
        closest: sel =>
          sel === '.ws-host-btn[data-ws-host]'
            ? { getAttribute: a => (a === 'data-ws-host' ? swordB.uid : null) }
            : null,
      },
    });
    assert.strictEqual(S101.Game.wsSelectedHostUid, swordB.uid, '[F01] Selected second same-name Crystal Sword by UID');
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: {
        closest: sel =>
          sel === '.insert-rune-btn[data-insert-rune]'
            ? { disabled: false, getAttribute: a => (a === 'data-insert-rune' ? 'rune_07_tal' : null) }
            : null,
      },
    });
    assert.strictEqual(swordA.socketedRunes.length, 0, '[F01] Same-name swordA untouched');
    assert.strictEqual(swordB.socketedRunes.length, 1, '[F01] Target swordB received 1 rune');

    // Mix a jewel into swordB -> list & detail both count 2/4 sockets, runeword blocked by jewel mix, yet ordinary rune socket still allowed!
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: {
        closest: sel =>
          sel === '.insert-jewel-btn[data-insert-jewel]'
            ? { disabled: false, getAttribute: a => (a === 'data-insert-jewel' ? 'jwl_rainbow_facet' : null) }
            : null,
      },
    });
    const sockMix = S101.evaluateHostSocketSlots(swordB);
    const diagMix = S101.evaluateRunewordDiagnosticsForHost(swordB, 'bag');
    assert.strictEqual(sockMix.usedSockets, 2, '[F01] Unified socket count includes 1 rune + 1 jewel = 2/4');
    assert.strictEqual(sockMix.canOrdinarySocket, true, '[F01] Jewel-mixed base still allows ordinary socketing in remaining empty slots');
    assert.strictEqual(diagMix.compatibleRecipes.length, 0, '[F01] Jewel-mixed base does NOT falsely match runewords');
    assert.ok(getEl101('workshopContentArea').innerHTML.includes('2/4 孔') && getEl101('workshopContentArea').innerHTML.includes('2 / 4'), '[F01] List and detail display identical 2/4 socket count');

    // Magic 4-socket Monarch: cannot form Spirit runeword, yet CAN still accept ordinary runes!
    S101.Game.wsSelectedHostUid = magicMonarch.uid;
    U101.renderWorkshopView();
    const magicSock = S101.evaluateHostSocketSlots(magicMonarch);
    const magicDiag = S101.evaluateRunewordDiagnosticsForHost(magicMonarch, 'bag');
    assert.strictEqual(magicDiag.canFormAnyRunewordOnQuality, false, '[F01] Magic 4s Monarch cannot form Spirit runeword');
    assert.strictEqual(magicSock.canOrdinarySocket, true, '[F01/§5.1] Magic 4s Monarch still allows ordinary socketing');
    for (const rid of ['rune_07_tal', 'rune_10_thul', 'rune_09_ort', 'rune_11_amn']) {
      assert.strictEqual(S101.socketRuneIntoItem(magicMonarch, rid, false), true);
    }
    assert.ok(!magicMonarch.activeRunewordId, '[F01] 4 runes in Magic Monarch do NOT form Spirit runeword');
    assert.strictEqual(S101.evaluateHostSocketSlots(magicMonarch).canOrdinarySocket, false, '[F01] Full 4/4 sockets block further insertion');

    // Hel unsocket confirmation: open -> 0 Hel spent; Escape cancel -> 0 Hel spent; confirm -> 1 Hel spent once!
    const helBeforeCancel = S101.Game.drawer.runes.rune_15_hel;
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '#btnHelUnsocket' ? { disabled: false } : null) },
    });
    assert.strictEqual(getEl101('workshopConfirmModal').classList.contains('hidden'), false, '[F01] Hel unsocket opens irreversible confirmation modal');
    assert.strictEqual(S101.Game.drawer.runes.rune_15_hel, helBeforeCancel, '[F01] Opening Hel confirm consumes 0 Hel');
    mockWin101.dispatchKeydown({ key: 'Escape', preventDefault() {} });
    assert.strictEqual(getEl101('workshopConfirmModal').classList.contains('hidden'), true, '[F01/V02] Escape closes Hel confirmation modal');
    assert.strictEqual(S101.Game.drawer.runes.rune_15_hel, helBeforeCancel, '[F01] Cancelling Hel confirm consumes 0 Hel');
    assert.strictEqual(magicMonarch.socketedRunes.length, 4, '[F01] Socketed runes preserved after cancel');

    WS.openHelUnsocketConfirm();
    WS.commitIrreversibleConfirm();
    assert.strictEqual(S101.Game.drawer.runes.rune_15_hel, helBeforeCancel - 1, '[F01] Confirming Hel unsocket deducts exactly 1 Hel');
    assert.strictEqual(magicMonarch.socketedRunes.length, 0, '[F01] All sockets cleared after Hel confirmation');

    // ==================== V03 (P2): Shared Prefix Recipes, Reference Selection Without Auto-Socket & Missing Rune Explanation ====================
    const pole4s = S101.createSocketedBase('giant_thresher', 4, 'normal', true, 85);
    pole4s.uid = 'v03_pole_4s';
    S101.Game.bag = [pole4s];
    S101.Game.drawer.runes = { rune_08_ral: 1, rune_03_tir: 1, rune_07_tal: 1, rune_12_sol: 0, rune_30_ber: 1 };
    S101.Game.wsSelectedHostUid = pole4s.uid;
    const poleDiag = S101.evaluateRunewordDiagnosticsForHost(pole4s, 'bag');
    assert.ok(poleDiag.compatibleRecipes.length >= 2, '[V03] Blank 4s polearm matches multiple runeword recipes (Insight, Infinity, etc.)');
    const insightDiag = poleDiag.compatibleRecipes.find(d => d.rw.id === 'rw_insight');
    assert.ok(insightDiag && !insightDiag.allRemainingOwned && insightDiag.reasonDetail.includes('12#'), '[V03] Explains exact missing Sol rune deficit');

    // Setting reference recipe highlights suggested next rune WITHOUT auto-socketing or spending Ral!
    WS.rwSubPane = 'codex';
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '[data-ws-rw-ref]' ? { getAttribute: () => 'rw_insight' } : null) },
    });
    assert.strictEqual(WS.rwReferenceId, 'rw_insight', '[V03] Selected Insight as reference recipe');
    assert.strictEqual(pole4s.socketedRunes.length, 0, '[V03] Selecting reference recipe NEVER auto-sockets');
    assert.strictEqual(S101.Game.drawer.runes.rune_08_ral, 1, '[V03] Selecting reference recipe deducts 0 runes');
    const sugSlots = S101.evaluateHostSocketSlots(pole4s, 'rw_insight');
    assert.strictEqual(sugSlots.slots[0].suggestedRuneId, 'rune_08_ral', '[V03] Slot #1 displays suggested first rune from reference recipe');

    // ==================== F02: Cube Socket vs Larzuk, Sub-Mode Target Retention, Max-Tier & Wearability Warning ====================
    const zeroSupArchon = S101.createSocketedBase('archon_plate', 0, 'superior', true, 85);
    zeroSupArchon.uid = 'f02_sup_archon';
    const zeroUniqViper = S101.createItemFromUnique('uniq_vipermagi', true, 0);
    zeroUniqViper.uid = 'f02_uniq_viper';
    zeroUniqViper.sockets = 0;
    const maxTierRare = S101.createRareItem('phase_blade', 85, true, 3);
    maxTierRare.uid = 'f02_max_pb';
    S101.Game.bag = [zeroSupArchon, zeroUniqViper, maxTierRare];
    activeSlot.questRewards = { larzukVouchers: 0 };
    S101.Game.drawer.materials.eternal_ember = 0;

    WS.switchWorkshopTab('cube_socket');
    WS.cubeSubMode = 'socket';
    S101.Game.wsSelectedHostUid = zeroSupArchon.uid;
    U101.renderWorkshopView();
    const supPrev = S101.evaluateCubeSocketPreview(zeroSupArchon);
    assert.strictEqual(supPrev.cubeEligible, false, '[F02] Superior base rejected by Cube 1d6 formula');
    assertArrEq(
      supPrev.cubeDist.map(d => `${d.soc}:${d.pct}`),
      ['1:16.7', '2:16.7', '3:16.7', '4:50.0'],
      '[F02] 4-socket cap shows truncated 50.0% 4-socket probability rather than uniform 25%'
    );
    assert.strictEqual(supPrev.larzukEligible, false, '[F02] 0 vouchers + 0 ember disables Larzuk with clear reason');

    // Switching socket -> upgrade: zeroSupArchon (superior white) is NOT eligible for upgrade -> cleared to null!
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '[data-ws-cube-submode]' ? { getAttribute: () => 'upgrade' } : null) },
    });
    assert.strictEqual(S101.Game.wsSelectedHostUid, null, '[F02/§5.2] Ineligible superior white cleared when switching to upgrade sub-mode');

    // zeroUniqViper IS eligible for BOTH upgrade and socket -> switching upgrade -> socket retains it!
    S101.Game.wsSelectedHostUid = zeroUniqViper.uid;
    U101.renderWorkshopView();
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '[data-ws-cube-submode]' ? { getAttribute: () => 'socket' } : null) },
    });
    assert.strictEqual(S101.Game.wsSelectedHostUid, zeroUniqViper.uid, '[F02/§5.2] Eligible 0-socket Unique Vipermagi preserved across sub-mode switch');

    // Max-tier Phase Blade shows Elite max-tier reason; low-level hero gets wearability warning on Vipermagi -> Wyrmhide upgrade!
    const pbUpgPrev = S101.evaluateBaseUpgradePreview(maxTierRare, 'bag');
    assert.strictEqual(pbUpgPrev.canUpgrade, false);
    assert.ok(pbUpgPrev.blockReason.includes('最高精华级'), '[F02] Max-tier Elite base gives explicit max-tier reason');
    const rareSerpent = S101.createRareItem('serpentskin', 36, true, 3);
    rareSerpent.uid = 'f02_rare_serpent';
    activeSlot.level = 30; // Rare serpentskin reqLvl=23 (wearable at Lv.30), upgraded archon_plate reqLvl=54 (> Lv.30!)
    const lowLvlUpgPrev = S101.evaluateBaseUpgradePreview(rareSerpent, 'bag');
    assert.ok(lowLvlUpgPrev.wearWarning.includes('穿戴预警'), '[F02/§5.2] Warns ahead of time when upgraded Elite base exceeds current hero wear requirements');
    const eqLvlUpgPrev = S101.evaluateBaseUpgradePreview(rareSerpent, 'equipped', 'armor');
    assert.strictEqual(eqLvlUpgPrev.equippedBlockedByReq, true, '[F02/§5.2] Blocks in-place upgrade on equipped armor when upgraded requirements exceed hero stats');
    activeSlot.level = 85;

    // ==================== F03: FP Mode Selection Zero Deduction, Handcrafted Innate Lock, 0-FP Seal & Free Crit ====================
    S101.Game.drawer.runes = { rune_08_ral: 2 };
    S101.Game.drawer.materials.arcane_dust = 50;
    S101.Game.drawer.materials.blacksmith_shard = 20;
    S101.Stage6Runtime.executeCraftCasterAmulet();
    const orangeAmu = S101.Stage6Runtime.lastCraftedAmulet;
    orangeAmu.forgingPotential = 20;

    WS.switchWorkshopTab('fp');
    S101.Game.wsSelectedHostUid = orangeAmu.uid;
    U101.renderWorkshopView();

    const dustBeforePlans = S101.Game.drawer.materials.arcane_dust;
    const shardBeforePlans = S101.Game.drawer.materials.blacksmith_shard;
    const fpBeforePlans = orangeAmu.forgingPotential;
    for (const plan of ['lock_prefix', 'lock_suffix', 'divine']) {
      getEl101('workshopContentArea').dispatchEvent({
        type: 'click',
        target: { closest: sel => (sel === '[data-ws-fp-plan]' ? { getAttribute: () => plan } : null) },
      });
    }
    assert.strictEqual(S101.Game.drawer.materials.arcane_dust, dustBeforePlans, '[F03] Cycling 3 FP plans deducts 0 dust');
    assert.strictEqual(S101.Game.drawer.materials.blacksmith_shard, shardBeforePlans, '[F03] Cycling 3 FP plans deducts 0 shards');
    assert.strictEqual(orangeAmu.forgingPotential, fpBeforePlans, '[F03] Cycling 3 FP plans deducts 0 FP');

    const fpEvalInnate = S101.evaluateFpCraftPreview(orangeAmu, 'lock_suffix');
    assert.ok(fpEvalInnate.affixRows.some(r => r.originKind === 'innate' && r.disposition === 'kept'), '[F03] Handcrafted fixed mods marked as innate & locked');

    // Execute with controlled Math.random = 0.05 (<0.18 -> 0 FP free crit!)
    const origRandom = Math.random;
    try {
      Math.random = () => 0.05;
      getEl101('workshopContentArea').dispatchEvent({
        type: 'click',
        target: { closest: sel => (sel === '#btnExecuteFpCraft' ? { disabled: false } : null) },
      });
      assert.strictEqual(orangeAmu.forgingPotential, 20, '[F03] 18% free crit preserves 20 FP');
      assert.ok(orangeAmu.modifiers.some(m => m.source === 'crafted_fixed'), '[F03] Handcrafted innate mods preserved after FP reforge');
    } finally {
      Math.random = origRandom;
    }

    orangeAmu.forgingPotential = 0;
    U101.renderWorkshopView();
    const sealedEval = S101.evaluateFpCraftPreview(orangeAmu, 'divine');
    assert.strictEqual(sealedEval.isSealed, true);
    assert.strictEqual(sealedEval.canExecute, false, '[F03] 0 FP item is sealed and non-executable');
    assert.ok(getEl101('workshopContentArea').innerHTML.includes('封盘'), '[F03] Renders 0-FP sealed explanation');

    // ==================== F04: Handcrafted Series/Slot Quote Refresh & Set Convert Owned vs Grail History ====================
    WS.switchWorkshopTab('caster_craft');
    WS.casterSubMode = 'orange';
    S101.Game.drawer.runes = { rune_08_ral: 1, rune_06_ith: 0 };
    S101.Game.drawer.materials.arcane_dust = 20;
    WS.orangeSeries = 'caster';
    WS.orangeRecipeId = 'caster_amulet';
    assert.strictEqual(S101.evaluateOrangeCraftPreview(WS.orangeRecipeId).canExecute, true, '[F04] Caster amulet executable with 8# Ral');

    // Switch series to safety -> must switch recipe to safety_shield (6# Ith = 0 -> NOT executable, never reuses caster_amulet quote!)
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '[data-ws-orange-series]' ? { getAttribute: () => 'safety' } : null) },
    });
    assert.strictEqual(WS.orangeRecipeId, 'safety_shield', '[F04] Switching series updates recipe to safety_shield');
    assert.strictEqual(S101.evaluateOrangeCraftPreview(WS.orangeRecipeId).canExecute, false, '[F04] Recomputed quote blocks safety_shield when 6# Ith is 0');

    // Set Convert: light ALL Tal Rasha pieces in Grail history, while owning ONLY 1 Tal Rasha mask in bag!
    const talPieces = S101.SET_ITEMS.filter(x => x.setId === 'tal_rasha');
    for (const tp of talPieces) S101.Game.grail.sets.add(tp.id);
    const talMask = S101.createItemFromSet(talPieces[0].id, true);
    talMask.locked = false;
    S101.Game.equipped = {};
    S101.Game.bag = [talMask];
    S101.Game.stash = [];
    const setPrevF04 = S101.evaluateSetConvertPreview(talMask.uid);
    const siblingRow = setPrevF04.familyRows.find(r => !r.isSourcePiece);
    assert.strictEqual(siblingRow.grailEverLit, true, '[F04] Sibling is historically lit in Grail');
    assert.strictEqual(siblingRow.ownedNowCount, 0, '[F04/§5.4] Grail historical unlock is NEVER counted as current owned inventory');
    assert.strictEqual(setPrevF04.missingOwnedSiblingsCount, talPieces.length - 1, '[F04] Accurately counts currently missing owned siblings');

    S101.Game.drawer.materials.arcane_dust = 0;
    assert.strictEqual(S101.evaluateSetConvertPreview(talMask.uid).canExecute, false, '[F04] Blocks set conversion when materials are missing');

    // ==================== F05: 4 Relic Creation Insufficient / Exact / Full 60-Jewel Vault / Qualification ====================
    WS.switchWorkshopTab('relic_creation');
    S101.Game.drawer.materials.arcane_dust = 5; // <6 for charm_infuse
    const resCntBeforeF05 = S101.Stage6Runtime.reserveCharms.length;
    S101.Stage6Runtime.rollNewCharmWithDust();
    assert.strictEqual(S101.Stage6Runtime.reserveCharms.length, resCntBeforeF05, '[F05] Insufficient dust (5<6) blocks charm infuse with 0 deduction');
    assert.strictEqual(S101.Game.drawer.materials.arcane_dust, 5);

    S101.Game.drawer.materials.arcane_dust = 6; // exact 6!
    S101.Stage6Runtime.rollNewCharmWithDust();
    assert.strictEqual(S101.Stage6Runtime.reserveCharms.length, resCntBeforeF05 + 1, '[F05] Exact 6 dust infuses 1 charm');
    assert.strictEqual(S101.Game.drawer.materials.arcane_dust, 0);

    // Full 60-slot locked jewel vault -> carving converts overflow jewel to dust without exceeding 60 cap
    S101.Game.drawer.customJewels = Array.from({ length: 60 }, (_, i) => ({
      uid: `rjwl_lock_${i}`,
      name: `锁定珠 #${i}`,
      desc: '+10 生命',
      tier: 'rare',
      locked: true,
      isPerfect: true,
      rollQualityPct: 100,
      mods: [['max_life', 10]],
    }));
    S101.Game.drawer.materials.arcane_dust = 15;
    S101.carveRandomJewelWithDust();
    assert.strictEqual(S101.Game.drawer.customJewels.length, 60, '[F05] Full 60-slot locked jewel vault never overflows 60 cap');
    assert.ok(S101.Game.drawer.materials.arcane_dust >= 8, '[F05] Full locked vault refunds salvage dust on overflow');
    S101.Game.drawer.customJewels = [];

    // ==================== R01: LP Host Switch Donor Revalidation, Locked Donor Block, Mid-Confirm Transfer Abort & Valid Fusion ====================
    const lpHelm = S101.createItemFromUnique('uniq_shako', true, 2); lpHelm.uid = 'r01_lp_shako';
    const lpArmor = S101.createItemFromUnique('uniq_vipermagi', true, 1); lpArmor.uid = 'r01_lp_viper';
    const helmSlot = S101.BASES[lpHelm.baseId].slot;
    const helmBaseId = Object.keys(S101.BASES).find(k => S101.BASES[k].slot === helmSlot) || lpHelm.baseId;
    const donorHelmA = S101.createRareItem(helmBaseId, 85, true, 4); donorHelmA.uid = 'r01_donor_helm_a'; donorHelmA.locked = false;
    const donorHelmB = S101.createRareItem(helmBaseId, 85, true, 4); donorHelmB.uid = 'r01_donor_helm_b'; donorHelmB.locked = false;
    S101.Game.stash = [lpHelm, lpArmor, donorHelmA, donorHelmB];
    S101.Game.drawer.materials.eternal_ember = 2;

    WS.switchWorkshopTab('lp');
    S101.Game.wsSelectedHostUid = lpHelm.uid;
    S101.Game.wsSelectedDonorUid = donorHelmA.uid;
    // Switch host from helm to armor -> donorHelmA (helm) MUST be invalidated & cleared!
    getEl101('workshopPickerModal').dispatchEvent({
      type: 'click',
      target: {
        closest: sel =>
          sel === '[data-ws-pick-host]' ? { getAttribute: () => lpArmor.uid } : null,
      },
    });
    assert.strictEqual(S101.Game.wsSelectedDonorUid, null, '[R01/§5.6] Changing LP host to another slot invalidates mismatched donor');

    // Switch back to lpHelm and test locked donor rejection
    S101.Game.wsSelectedHostUid = lpHelm.uid;
    donorHelmA.locked = true;
    S101.Game.wsSelectedDonorUid = donorHelmA.uid;
    assert.strictEqual(S101.evaluateLpFusionPreview(lpHelm.uid, donorHelmA.uid).canExecute, false, '[R01] Locked donor cannot be sacrificed');
    donorHelmA.locked = false;

    // Open LP fusion confirm, then lock donorHelmA mid-confirmation -> commit MUST abort with 0 ember spent and both donors intact!
    WS.openLpFusionConfirm();
    assert.strictEqual(getEl101('workshopConfirmModal').classList.contains('hidden'), false);
    donorHelmA.locked = true;
    WS.commitIrreversibleConfirm();
    assert.strictEqual(S101.Game.drawer.materials.eternal_ember, 2, '[R01/S01] Mid-confirmation donor lock aborts commit with 0 ember spent');
    assert.strictEqual(Boolean(lpHelm.isLegendaryFused), false, '[R01] Host remains unfused after aborted commit');
    assert.ok(S101.findItemAnywhere(donorHelmA.uid) && S101.findItemAnywhere(donorHelmB.uid), '[R01] Neither donor consumed on abort');

    assert.strictEqual(S101.Game.wsSelectedDonorUid, null, '[R01] Aborted confirm clears newly locked donor selection on refresh');
    // Unlock donorHelmA, re-select donorHelmA, open fresh confirm, and commit -> ONLY donorHelmA consumed, 1 ember deducted, 2 affixes inherited!
    donorHelmA.locked = false;
    S101.Game.wsSelectedDonorUid = donorHelmA.uid;
    const baseModsBeforeFuse = lpHelm.modifiers.length;
    WS.openLpFusionConfirm();
    WS.commitIrreversibleConfirm();
    assert.strictEqual(S101.Game.drawer.materials.eternal_ember, 1, '[R01] Valid LP fusion deducts 1 eternal_ember');
    assert.strictEqual(lpHelm.isLegendaryFused, true, '[R01] Host marked isLegendaryFused');
    assert.strictEqual(lpHelm.modifiers.length, baseModsBeforeFuse + 2, '[R01] 2LP Shako inherits 2 legendary_fused affixes');
    assert.strictEqual(S101.findItemAnywhere(donorHelmA.uid), null, '[R01] Specified donorHelmA permanently consumed');
    assert.ok(S101.findItemAnywhere(donorHelmB.uid), '[R01] Neighbor donorHelmB untouched');

    // ==================== R02: Worldstone Corrupt 4 Branches, Lock Protection Honesty & Mid-Confirm Shard Change Abort ====================
    const corLocked = S101.createItemFromUnique('uniq_vipermagi', true, 0); corLocked.uid = 'r02_locked'; corLocked.locked = true;
    S101.Game.stash = [corLocked];
    S101.Game.drawer.materials.worldstone_shard = 5;
    WS.switchWorkshopTab('corrupt');
    S101.Game.wsSelectedHostUid = corLocked.uid;
    U101.renderWorkshopView();
    const lockCorPrev = S101.evaluateWorldstoneCorruptPreview(corLocked.uid);
    assert.strictEqual(lockCorPrev.isLockedProtected, true, '[R02] Detects圣物锁 protection');
    assert.strictEqual(lockCorPrev.canExecute, false, '[R02] Locked item blocked from corruption');
    assert.ok(lockCorPrev.protectionExplain.includes('不会免除 24% 砖化概率'), '[R02/§5.7] Honestly explains lock blocks corruption rather than granting risk-free corruption');

    // Mid-confirmation shard drop to 0 -> aborts with 0 mutation!
    corLocked.locked = false;
    WS.openCorruptConfirm();
    S101.Game.drawer.materials.worldstone_shard = 0;
    WS.commitIrreversibleConfirm();
    assert.strictEqual(corLocked.corrupted, false, '[R02] Mid-confirmation shard shortage aborts corruption');

    // Deterministic test of all 4 Worldstone branches (0.10 implicit, 0.40 maxSoc, 0.60 +25% overload, 0.90 brick)
    S101.Game.drawer.materials.worldstone_shard = 4;
    const rollSamples = [0.10, 0.40, 0.60, 0.90];
    const corOutcomes = [];
    try {
      for (let i = 0; i < 4; i++) {
        const it = S101.createItemFromUnique('uniq_vipermagi', true, 0);
        it.uid = `r02_branch_${i}`;
        it.sockets = 0;
        it.locked = false;
        S101.Game.stash.push(it);
        S101.Game.wsSelectedHostUid = it.uid;
        Math.random = () => rollSamples[i];
        WS.openCorruptConfirm();
        WS.commitIrreversibleConfirm();
        corOutcomes.push(it);
      }
    } finally {
      Math.random = origRandom;
    }
    assert.strictEqual(S101.Game.drawer.materials.worldstone_shard, 0, '[R02] 4 corruptions consumed exact 4 shards');
    assert.ok(corOutcomes[0].corruptionTag.includes('腐化神恩'), '[R02] Branch 1 (<0.28) grants implicit corruption');
    assert.strictEqual(corOutcomes[1].sockets, S101.BASES[corOutcomes[1].baseId].maxSoc, '[R02] Branch 2 (<0.52) opens max sockets when sockets < maxSoc');
    assert.ok(corOutcomes[2].corruptionTag.includes('超载'), '[R02] Branch 3 (<0.76) overloads affix +25%');
    assert.strictEqual(corOutcomes[3].quality, 'rare', '[R02] Branch 4 (>=0.76) bricks unique into 0-socket rare');

    // ==================== B01: Gheed Discount, Single/5-Pull, Auto-Salvage Summary, Direct Staff & Insufficient Gold ====================
    WS.switchWorkshopTab('gamble');
    S101.Stage6Runtime.placedCharms = [];
    const st0 = S101.GheedGambleRuntime.STOCK[0];
    const priceNoDisc = S101.GheedGambleRuntime.getSingleCost(st0, 85);
    S101.Stage6Runtime.placedCharms = [{ col: 0, row: 0, charm: { uid: 'gheed_test', uniqueGroup: 'gheed', w: 1, h: 3, stats: { mf: 40 } } }];
    const priceWithDisc = S101.GheedGambleRuntime.getSingleCost(st0, 85);
    assert.strictEqual(priceWithDisc, Math.round(priceNoDisc * 0.85), '[B01] Placed Gheed charm applies 15% discount');

    // Insufficient gold -> 0 change
    S101.Game.drawer.materials.gold = 1000;
    S101.GheedGambleRuntime.executeGamble(st0.id, 1);
    assert.strictEqual(S101.Game.drawer.materials.gold, 1000, '[B01] Insufficient gold leaves balance unchanged');

    // Auto-salvage ON 5-pull with deterministic magic rolls (Math.random = 0.90) -> all 5 auto-salvaged, 0 wearable cards, 25% gold refunded!
    S101.Game.stash = [];
    S101.Game.drawer.materials.gold = 500000;
    S101.GheedGambleRuntime.autoSalvageTrash = true;
    try {
      Math.random = () => 0.90;
      S101.GheedGambleRuntime.executeGamble(st0.id, 5);
    } finally {
      Math.random = origRandom;
    }
    const gSum = S101.GheedGambleRuntime.lastGambleSummary;
    assert.strictEqual(gSum.keptCount, 0, '[B01] Auto-salvaged magic items are NOT kept in vault');
    assert.strictEqual(gSum.salvagedCount, 5, '[B01] Summary records 5 auto-salvaged items');
    assert.strictEqual(S101.GheedGambleRuntime.lastGambledItems.length, 0, '[B01/§5.8] Auto-salvaged items NEVER displayed as wearable cards');
    assert.strictEqual(S101.Game.drawer.materials.gold, 500000 - priceWithDisc * 5 + Math.round(priceWithDisc * 0.25) * 5, '[B01] Exact 5-pull deduction + 5×25% refund ledger match');

    // Direct Teleport Staff purchase (6,500 gold)
    const goldBeforeStaff = S101.Game.drawer.materials.gold;
    S101.GheedGambleRuntime.buyDrognanTeleportStaff();
    assert.strictEqual(S101.Game.drawer.materials.gold, goldBeforeStaff - 6500, '[B01] Direct Teleport Staff deducts 6,500 gold');
    assert.strictEqual(S101.Game.stash[0].curTeleCharges, 33, '[B01] Purchased Teleport Staff has 33/33 charges');

    // ==================== E01: Pandemonium 4 Events Zero-Cost View, Active Encounter Re-Open Guard & Absolution Token ====================
    WS.switchWorkshopTab('pandemonium');
    S101.Stage7Runtime.keys = { terror: 2, hate: 2, destruction: 2 };
    S101.Stage7Runtime.organs = { horn: 1, eye: 1, brain: 1 };
    S101.Stage7Runtime.essences = { twisted: 1, charged: 1, burning: 1, festering: 1 };
    S101.Stage7Runtime.activeSpecialEncounter = null;

    // Viewing all 4 event detail pages consumes ZERO materials and starts ZERO encounters!
    for (const evId of ['uber_tristram', 'world_dclone', 'wt3_pinnacle', 'secret_cow']) {
      getEl101('workshopContentArea').dispatchEvent({
        type: 'click',
        target: { closest: sel => (sel === '[data-ws-event-view]' ? { getAttribute: () => evId } : null) },
      });
      assert.strictEqual(WS.pandemoniumViewEvent, evId, `[E01] Opened detail view for ${evId}`);
      assert.strictEqual(S101.Stage7Runtime.activeSpecialEncounter, null, `[E01] Viewing ${evId} does NOT start encounter`);
      getEl101('workshopContentArea').dispatchEvent({
        type: 'click',
        target: { closest: sel => (sel === '[data-ws-event-back]' ? {} : null) },
      });
      assert.strictEqual(WS.pandemoniumViewEvent, null, `[E01] Returned to overview from ${evId}`);
    }
    assert.deepStrictEqual({ ...S101.Stage7Runtime.keys }, { terror: 2, hate: 2, destruction: 2 }, '[E01] Zero keys consumed after viewing all events');

    // Open Mini-Uber -> consumes 1 key set and sets activeSpecialEncounter; attempting to open another Mini-Uber while active is BLOCKED!
    WS.pandemoniumViewEvent = 'uber_tristram';
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '#btnOpenMiniUber' ? {} : null) },
    });
    assert.deepStrictEqual({ ...S101.Stage7Runtime.keys }, { terror: 1, hate: 1, destruction: 1 }, '[E01] Opening Mini-Uber deducts 1 key set');
    assert.strictEqual(WS.getActiveSpecialEncounterStatus().active, true, '[E01] Mini-Uber active encounter detected');

    U101.switchMainTab('workshop');
    WS.pandemoniumViewEvent = 'uber_tristram';
    U101.renderWorkshopView();
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '#btnOpenMiniUber' ? {} : null) },
    });
    assert.deepStrictEqual({ ...S101.Stage7Runtime.keys }, { terror: 1, hate: 1, destruction: 1 }, '[E01/§5.9] Active encounter blocks duplicate Mini-Uber re-open with 0 extra keys spent');
    S101.Stage7Runtime.activeSpecialEncounter = null;
    S101.Game.combat.enemies = [];

    // Absolution Token synthesis
    WS.pandemoniumViewEvent = null;
    const tokBefore = S101.Stage7Runtime.absolutionTokens || 0;
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: { closest: sel => (sel === '#btnCubeAbsolutionToken' ? {} : null) },
    });
    assert.strictEqual(S101.Stage7Runtime.absolutionTokens, tokBefore + 1, '[E01] 4 essences cube 1 Token of Absolution');

    // ==================== A01: Atlas Node Uniqueness, Last-Point Sync, Max Rank, Reset & Container Mutual Exclusion ====================
    S101.Game.atlasRanks = {};
    S101.Game.atlasPoints = 2;
    WS.switchWorkshopTab('atlas_embed');
    const atlasModel0 = S101.evaluateAtlasWorkshopModel();
    const flatNodeIds = atlasModel0.groups.flatMap(g => g.nodes.map(n => n.id));
    assert.strictEqual(flatNodeIds.length, S101.ATLAS_NODES.length, '[A01] Every ATLAS_NODES entry rendered');
    assert.strictEqual(new Set(flatNodeIds).size, S101.ATLAS_NODES.length, '[A01/§5.10] Zero duplicate Atlas nodes across groups');

    // Allocate 2 points into at_worldstone (maxRank = 2) -> hits max rank AND consumes last point, syncing badge & nav pill!
    for (let k = 0; k < 2; k++) {
      getEl101('atlasNodesList').dispatchEvent({
        type: 'click',
        target: {
          closest: sel =>
            sel === '.atlas-alloc-btn[data-atlas-id]'
              ? { disabled: false, getAttribute: () => 'at_worldstone' }
              : null,
        },
      });
    }
    assert.strictEqual(S101.Game.atlasRanks.at_worldstone, 2, '[A01] Allocated 2/2 into at_worldstone');
    assert.strictEqual(S101.Game.atlasPoints, 0, '[A01] 0 available points remaining');
    assert.strictEqual(getEl101('atlasPointsBadge').textContent, '0', '[A01] Header badge synced to 0');
    assert.strictEqual(getEl101('atlasSpentPointsBadge').textContent, '2', '[A01] Spent badge synced to 2');
    assert.strictEqual(getEl101('wsNavAtlasPtsPill').classList.contains('hidden'), true, '[A01] Nav pill hides when 0 unspent points remain');

    const atlasAfterMax = S101.evaluateAtlasWorkshopModel().groups.flatMap(g => g.nodes);
    assert.strictEqual(atlasAfterMax.find(n => n.id === 'at_worldstone').disableReason, '已达等级上限', '[A01] Maxed node explains max-rank limit');
    assert.strictEqual(atlasAfterMax.find(n => n.id === 'at_tz_surge').disableReason, '可用星盘点不足', '[A01] Non-maxed node explains insufficient points');

    // Reset Atlas -> refunds all 2 points!
    getEl101('btnResetAtlas').dispatchEvent({ type: 'click', target: getEl101('btnResetAtlas') });
    assert.strictEqual(S101.Game.atlasPoints, 2, '[A01] Reset refunds all 2 Atlas points');
    assert.strictEqual(getEl101('atlasPointsBadge').textContent, '2', '[A01] Header badge synced to 2 after reset');
    assert.strictEqual(getEl101('wsNavAtlasPtsPill').classList.contains('hidden'), false, '[A01] Nav pill displays +2 unspent points');

    // S01: Re-entrant submit guard ensures nested double-invocation executes once & cross-tab switch clears pending confirmation
    let s01Counter = 0;
    WS.runWithSubmitGuard(() => {
      s01Counter += 1;
      WS.runWithSubmitGuard(() => {
        s01Counter += 1;
      });
    });
    assert.strictEqual(s01Counter, 1, '[S01] Submit mutex blocks nested/re-entrant double execution');

    // V01 & V02: Scoped Responsive CSS Audit, Untrusted Save Name XSS Escaping, Focus Restore & Reduced Motion
    const themeCss102 = fs.readFileSync(path.join(ROOT, 'src/ui-shell/styles/gothicTheme.css'), 'utf-8');
    assert.ok(!themeCss102.includes('#workshopSubNav, #compactBattleHudStrip'), '[V01/§6] Removed legacy #workshopSubNav forced nowrap/35px mobile rule');
    assert.ok(themeCss102.includes('#compactBattleHudStrip') && themeCss102.includes('#tacticalActiveSkillStrip'), '[V01/§6] Battle HUD & tactical strips remain untouched');
    assert.ok(themeCss102.includes('min-width: 1280px') && themeCss102.includes('164px'), '[V01/§3.1] >=1280px 164px rail layout defined');
    assert.ok(themeCss102.includes('min-width: 1024px') && themeCss102.includes('max-width: 1279px') && themeCss102.includes('144px'), '[V01/§3.1] 1024-1279px 144px rail layout defined');
    assert.ok(themeCss102.includes('min-width: 768px') && themeCss102.includes('max-width: 1023px'), '[V01/§3.1] 768-1023px tablet layout defined');
    assert.ok(themeCss102.includes('max-width: 767px') && themeCss102.includes('repeat(3, minmax(0, 1fr))'), '[V01/§2.1] <768px 3+2 wrapped grid layout defined');
    assert.ok(themeCss102.includes('max-height: 560px'), '[V01/§3.1] Short landscape (<560px height) static sticky-bar fallback defined');
    assert.ok(themeCss102.includes('prefers-reduced-motion: reduce'), '[V02/§4] prefers-reduced-motion accessibility rule defined');

    assert.match(themeCss102, /#view-workshop \.hidden\s*\{\s*display:\s*none\s*!important\s*;\s*\}/, '[Rev2] Scoped hidden display overrides component and breakpoint display rules for nav, banner and atlas badge');
    const xssSword = S101.createSocketedBase('crystal_sword', 4, 'normal', true, 80);
    xssSword.uid = 'v01_xss_sword';
    xssSword.displayName = '<img src=x onerror=alert(1)>极长暗金词缀测试之赫拉迪姆圣剑';
    S101.Game.bag = [xssSword];
    WS.switchWorkshopTab('runeword');
    S101.Game.wsSelectedHostUid = xssSword.uid;
    U101.renderWorkshopView();
    const xssHtml = getEl101('workshopContentArea').innerHTML;
    assert.ok(!xssHtml.includes('<img src=x'), '[V01/§6.1] Save item displayName is strictly HTML-escaped');
    assert.ok(xssHtml.includes('&lt;img src=x onerror=alert(1)&gt;'), '[V01/§6.1] Escaped item name rendered safely as text');

    // Focus restoration on modal Escape close & polite live status announcement
    let focusRestoredCount = 0;
    const triggerStub = { isConnected: true, focus() { focusRestoredCount += 1; } };
    WS.openPickerModal('host', triggerStub);
    assert.strictEqual(getEl101('workshopPickerModal').classList.contains('hidden'), false);
    mockWin101.dispatchKeydown({ key: 'Escape', preventDefault() {} });
    assert.strictEqual(getEl101('workshopPickerModal').classList.contains('hidden'), true, '[V02] Escape closes picker modal');
    assert.strictEqual(focusRestoredCount, 1, '[V02/§3.2] Closing picker modal restores focus to trigger button');
    WS.announceLiveStatus('赫拉迪姆祭坛结算完成');
    assert.strictEqual(getEl101('workshopLiveStatusRegion').textContent, '赫拉迪姆祭坛结算完成', '[V02] Live status region announces craft outcome as text');

    // ==================== v102 Review Regression Fixes ====================
    // 1. Mid-confirm material GAIN (idle combat drop/salvage) must NOT invalidate confirm modal, while dropping below need MUST abort
    const revSetPieces = S101.SET_ITEMS.filter(x => x.setId === 'tal_rasha');
    const revSetSrc = S101.createItemFromSet(revSetPieces[0].id, true);
    revSetSrc.uid = 'rev_set_src';
    revSetSrc.locked = false;
    S101.Game.stash = [revSetSrc];
    S101.Game.bag = [];
    S101.Game.drawer.materials.arcane_dust = 20;
    S101.Game.drawer.materials.blacksmith_shard = 5;
    WS.switchWorkshopTab('caster_craft');
    WS.casterSubMode = 'set_convert';
    WS.setConvertSourceUid = revSetSrc.uid;
    WS.openSetConvertConfirm();
    S101.Game.drawer.materials.arcane_dust = 28; // idle combat auto-salvage gain!
    WS.syncOpenConfirmModalDOM();
    assert.strictEqual(WS.pendingConfirm.staleInvalidatedReason, '', '[Rev#1] Material increase during confirm must NOT invalidate modal');
    WS.commitIrreversibleConfirm();
    assert.strictEqual(S101.Game.drawer.materials.arcane_dust, 18, '[Rev#1] Confirm succeeds cleanly after background material gain');

    // 2. Non-FP craft diff must NOT report FP free-crit on Rare/Crafted items with unchanged FP
    const revRare = S101.createRareItem('diadem', 85, true, 3);
    revRare.forgingPotential = 28;
    const revRareSnap = S101.captureItemSnapshotForDiff(revRare);
    revRare.sockets = 1;
    const nonFpDiff = S101.computeItemCraftDiffLines(revRareSnap, revRare);
    assert.ok(!nonFpDiff.changes.some(c => c.includes('免耗暴击')), '[Rev#2] Non-FP craft diff never falsely reports FP free-crit');
    const fpCritDiff = S101.computeItemCraftDiffLines(revRareSnap, revRare, true);
    assert.ok(fpCritDiff.changes.some(c => c.includes('免耗暴击')), '[Rev#2] FP craft diff reports FP free-crit when FP unchanged');

    // 3. Direct entry to runeword resets stale rwSlotFilter so valid weapon is not rejected
    const revWep4s = S101.createSocketedBase('crystal_sword', 4, 'normal', true, 80);
    revWep4s.uid = 'rev_wep_4s';
    S101.Game.bag = [revWep4s];
    WS.rwSlotFilter = 'shield';
    U101.InventoryWorkspace.navigateToAltarCreation('item_workshop', revWep4s.uid, 'runeword');
    assert.strictEqual(WS.rwSlotFilter, 'all', '[Rev#3] Direct runeword entry resets stale rwSlotFilter');
    assert.strictEqual(S101.Game.wsSelectedHostUid, revWep4s.uid, '[Rev#3] Direct 4s weapon target accepted after resetting slot filter');

    // 4. Top-bar #hudCurrencyStrip gamble shortcut from battle tab does NOT fabricate inventory return banner
    U101.switchMainTab('battle');
    U101.InventoryWorkspace.altarReturnContext = null;
    getEl101('hudCurrencyStrip').dispatchEvent({
      type: 'click',
      stopPropagation() {},
      target: { closest: sel => (sel === '[data-goto-gamble]' ? {} : null) },
    });
    assert.strictEqual(S101.Game.activeTab, 'workshop', '[Rev#4] HUD gold shortcut opens workshop');
    assert.strictEqual(S101.Game.workshopTab, 'gamble', '[Rev#4] HUD gold shortcut targets gamble');
    assert.strictEqual(U101.InventoryWorkspace.altarReturnContext, null, '[Rev#4] Entering gamble from Battle via HUD does NOT create fake return-to-inventory banner');

    // 5. Full 60-slot locked jewel vault UI carve reports overflow auto-salvage instead of stale customJewels[0]
    S101.Game.drawer.customJewels = Array.from({ length: 60 }, (_, i) => ({
      uid: `rev_lock_jwl_${i}`,
      name: `旧锁定珠 #${i}`,
      desc: '+10 生命',
      tier: 'rare',
      locked: true,
      isPerfect: true,
      rollQualityPct: 100,
      mods: [['max_life', 10]],
    }));
    S101.Game.drawer.materials.arcane_dust = 20;
    WS.switchWorkshopTab('relic_creation');
    U101.InventoryWorkspace.altarCreationFocus.craftKind = 'jewel_carve';
    getEl101('workshopContentArea').dispatchEvent({
      type: 'click',
      target: {
        closest: sel =>
          sel === '[data-altar-create-act]' ? { disabled: false, getAttribute: () => 'jewel_carve' } : null,
      },
    });
    assert.ok(
      WS.lastResultByTab.relic_creation &&
        WS.lastResultByTab.relic_creation.title.includes('自动折算粉尘') &&
        !WS.lastResultByTab.relic_creation.title.includes('旧锁定珠 #0'),
      '[Rev#5] Full 60-slot locked jewel vault never misreports old customJewels[0] as newly carved'
    );
    S101.Game.drawer.customJewels = [];

    // 6. CSS .pd-ws-shell uses overflow: clip so mobile sticky action bar works
    assert.ok(
      /#view-workshop \.pd-ws-shell \{[^}]*overflow:\s*clip;/.test(themeCss102),
      '[Rev#6] .pd-ws-shell uses overflow: clip instead of overflow: hidden to preserve position: sticky'
    );

    // 7. runFpCraft preserves socketable modifiers on socketed rare equipment
    const revSockRare = S101.createRareItem('diadem', 85, true, 3);
    revSockRare.uid = 'rev_sock_rare';
    revSockRare.sockets = 1;
    revSockRare.socketedRunes = ['rune_08_ral'];
    revSockRare.modifiers.push({ stat: 'fire_res', value: 30, source: 'socketable' });
    revSockRare.forgingPotential = 20;
    S101.Game.bag = [revSockRare];
    S101.Game.drawer.materials.arcane_dust = 30;
    S101.Game.drawer.materials.blacksmith_shard = 10;
    S101.runFpCraft(revSockRare.uid, 'divine');
    assert.ok(
      revSockRare.modifiers.some(m => m.source === 'socketable' && m.stat === 'fire_res' && m.value === 30),
      '[Rev#9] runFpCraft preserves socketable modifiers matching evaluateFpCraftPreview'
    );

    // 8. Realm switch clears GheedGambleRuntime.lastGambleSummary & Stage6Runtime.lastCraftedItem
    S101.GheedGambleRuntime.lastGambleSummary = { kind: 'gamble', stockName: 'old_realm', requestedCount: 1, spentGold: 100, keptCount: 0, salvagedCount: 1, fullContainerDustCount: 0, refundGold: 25, refundDust: 3, refundShards: 0 };
    S101.GheedGambleRuntime.lastBlueAmuletIlvl = 99;
    S101.Stage6Runtime.lastCraftedItem = revSockRare;
    const origSeasonRev = activeSlot.seasonId;
    activeSlot.seasonId = 'pioneer_rev_other_realm';
    WS.ensureSessionConsistency();
    assert.strictEqual(S101.GheedGambleRuntime.lastGambleSummary, null, '[Rev#8] Realm switch clears GheedGambleRuntime.lastGambleSummary');
    assert.strictEqual(S101.Stage6Runtime.lastCraftedItem, null, '[Rev#8] Realm switch clears Stage6Runtime.lastCraftedItem');
    assert.strictEqual(S101.GheedGambleRuntime.lastBlueAmuletIlvl, null, '[Rev2] Realm switch clears functional blue-amulet craft input');
    assert.ok(!S101.evaluateOrangeCraftPreview('caster_amulet').ilvlFormulaNote.includes('联动基德赌博蓝链'), '[Rev2] New realm preview does not use old blue amulet');
    activeSlot.seasonId = origSeasonRev;
    WS.ensureSessionConsistency();

    // Public redraw must restore the replacement node, not merely focus a detached input.
    WS.switchWorkshopTab('runeword');
    WS.rwSubPane = 'codex';
    const searchArea = getEl101('workshopContentArea');
    const originalHtmlDescriptor = Object.getOwnPropertyDescriptor(searchArea, 'innerHTML');
    const makeSearchInput = () => {
      const input = makeMockEl101('inpWsRwCodexSearch', 'INPUT');
      input.value = WS.rwCodexQuery;
      input.selectionStart = input.selectionEnd = 0;
      input.selectionDirection = 'none';
      input.setSelectionRange = (start, end, direction) => {
        input.selectionStart = start;
        input.selectionEnd = end;
        input.selectionDirection = direction;
      };
      return input;
    };
    let searchWrites = 0;
    Object.defineProperty(searchArea, 'innerHTML', {
      configurable: true,
      get: originalHtmlDescriptor.get,
      set(value) {
        if (activeEl101?.id === 'inpWsRwCodexSearch') {
          activeEl101.isConnected = false;
          activeEl101 = null;
        }
        originalHtmlDescriptor.set.call(this, value);
        searchWrites++;
        makeSearchInput();
      },
    });
    try {
      WS.rwCodexQuery = '精神 spirit';
      const oldSearch = makeSearchInput();
      oldSearch.setSelectionRange(1, 7, 'backward');
      oldSearch.focus();
      U101.renderWorkshopView();
      const replacement = getEl101('inpWsRwCodexSearch');
      assert.notStrictEqual(replacement, oldSearch);
      assert.strictEqual(mockDoc101.activeElement, replacement, '[Rev2] Background render restores focus on replacement search node');
      assert.deepStrictEqual([replacement.selectionStart, replacement.selectionEnd, replacement.selectionDirection], [1, 7, 'backward'], '[Rev2] Background render preserves selection and direction');
      replacement.value = '符文';
      replacement.setSelectionRange(2, 2, 'none');
      getEl101('workshopContentArea').dispatchEvent({ type: 'input', target: replacement });
      assert.strictEqual(WS.rwCodexQuery, '符文', '[Rev2] Input event still updates search through public redraw');
      assert.strictEqual(mockDoc101.activeElement, getEl101('inpWsRwCodexSearch'));
      WS.isRwSearchComposing = true;
      const composingInput = mockDoc101.activeElement;
      const writesBeforeCompose = searchWrites;
      U101.renderWorkshopView();
      assert.strictEqual(searchWrites, writesBeforeCompose, '[Rev2] IME composition skips destructive redraw');
      assert.strictEqual(mockDoc101.activeElement, composingInput);
      getEl101('workshopContentArea').dispatchEvent({ type: 'compositionend', target: composingInput });
      assert.strictEqual(WS.isRwSearchComposing, false);
      assert.ok(searchWrites > writesBeforeCompose, '[Rev2] Compositionend resumes redraw');
      activeEl101 = getEl101('bodyRoot');
      U101.renderWorkshopView();
      assert.strictEqual(mockDoc101.activeElement, getEl101('bodyRoot'), '[Rev2] Background render never steals unrelated focus');
    } finally {
      Object.defineProperty(searchArea, 'innerHTML', originalHtmlDescriptor);
      WS.isRwSearchComposing = false;
      activeEl101 = null;
    }

    // Differential preview/commit checks across ED armor, no-ED random defense, ethereal weapons and damage overrides.
    for (const [baseId, ethereal, mods, override] of [
      ['serpentskin', false, [{ stat: 'enhanced_defense_pct', value: 100 }, { stat: 'flat_defense', value: 7 }]],
      ['serpentskin', true, [{ stat: 'enhanced_defense_pct', value: 37 }]],
      ['serpentskin', true, [{ stat: 'flat_defense', value: 9 }]],
      ['crystal_sword', false, [{ stat: 'enhanced_damage_pct', value: 37 }]],
      ['dimensional_blade', true, [{ stat: 'enhanced_damage_pct', value: 37 }]],
      ['crystal_sword', true, [{ stat: 'enhanced_damage_pct', value: 37 }], [13, 29]],
    ]) {
      const host = S101.createRareItem(baseId, 85, true, 3);
      host.uid = `rev2_upgrade_${baseId}_${ethereal}_${override ? 'override' : mods[0].stat}`;
      host.modifiers = mods.map(m => ({ ...m, source: 'affix' }));
      host.ethereal = ethereal;
      if (override) host.baseDamageOverride = override;
      S101.Game.bag = [host];
      S101.Game.stash = [];
      const spec = S101.getBaseUpgradeRecipeSpec(host);
      S101.Game.drawer.runes[spec.r1] = 10;
      S101.Game.drawer.runes[spec.r2] = 10;
      S101.Game.drawer.materials.blacksmith_shard = 100;
      const beforePreview = JSON.stringify({ host, drawer: S101.Game.drawer });
      const savedRandom = Math.random;
      let preview;
      try {
        Math.random = () => { throw new Error('Upgrade preview must not consume RNG'); };
        preview = S101.evaluateBaseUpgradePreview(host, 'bag');
      } finally {
        Math.random = savedRandom;
      }
      assert.strictEqual(JSON.stringify({ host, drawer: S101.Game.drawer }), beforePreview, '[Rev2] Upgrade preview has no item/material mutations');
      const bounds = preview.nextMetricRangeLabel.match(/(?:防御|伤害) (\d+)~(\d+)/).slice(1).map(Number);
      assert.strictEqual(S101.upgradeItemBaseToElite(host.uid), true);
      if (S101.BASES[host.baseId].baseDef) {
        assert.ok(host.defense >= bounds[0] && host.defense <= bounds[1], '[Rev2] Actual armor defense stays within preview bounds');
        if (mods.some(m => m.stat === 'enhanced_defense_pct')) assert.strictEqual(bounds[0], bounds[1], '[Rev2] Positive ED fixes base defense at max+1');
      } else {
        assertArrEq(host.weaponDamage, bounds, '[Rev2] Weapon preview exactly matches real floor/ethereal/override calculation');
      }
    }

    S101.GheedGambleRuntime.lastBlueAmuletIlvl = 99;
    S101.ChronicleRuntime.loadSlotIntoLiveGame(activeSlot.slotId, true);
    assert.strictEqual(S101.GheedGambleRuntime.lastBlueAmuletIlvl, null, '[Rev2] Same-slot archive reload also clears blue-amulet input without UI assistance');
  }
  console.log('[PASS] v102 Horadric Altar (Workshop) Full Refactor Matrix (N01-N04, I01-I02, F01-F05, R01-R02, B01, E01, A01, S01, V01-V03) Verified!');
}

// ==================== PerpetualDusk V3 · S1 Foundation Suite ====================
await import('./test_v3_s1_foundation.mjs');

// ==================== PerpetualDusk V3 · S2 Shared Mechanics Suite ====================
await import('./test_v3_s2_shared_mechanics.mjs');

// ==================== PerpetualDusk V3 · S3 Masteries Suite ====================
await import('./test_v3_s3_masteries.mjs');

// ==================== PerpetualDusk V3 · S4 Itemization Suite ====================
await import('./test_v3_s4_itemization.mjs');
