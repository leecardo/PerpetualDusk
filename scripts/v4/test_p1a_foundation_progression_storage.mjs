#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Batch 1 (P1-A) Gate Verification & Fault-Injection Suite
 * Verifies:
 *  1. Foundation: 4-stream isolated xorshift32 replay, Zero-DOM SHA-256 parity vs node:crypto,
 *     all 10 speed/time domains (cross-domain isolation, reposition timer conservation,
 *     anti-slow-IAS charge arbitrage), and f_soft 5-band curve + melee/slam single-count (V4-M07).
 *  2. Progression: All 10 checkpoints (Lv 1/7/10/15/25/33/40/60/80/99) 65/35 point schedule,
 *     Normal milestone idempotency, decoupled mana regen & Command 3-panel model (temp buff cap immunity),
 *     hard vs soft skill point separation (slvl_eff <= 35, 7+8 single-wolf k>=5 gate),
 *     single-slot replacement conflict detection, and town respec state conservation (zero heal/refill/CD reset).
 *  3. Storage V4: All 4 CAS adapters (Memory, IndexedDB PerpetualDuskChronicleDB_v4, Tauri saves/v4/,
 *     MiniGame pd:v4:), Promise.all CAS contention, mid-write crash recovery, checksum tamper ->
 *     readonly_recovery + verified backup restore, expert permadeath freeze, cross-gen V2/V3 import
 *     rejection, claimWatermark regression rejection, and V2/V3 zero-byte-mutation proof.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild']) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not available');
}

function bundleModule(entryRel) {
  const esbuild = loadEsbuild();
  const res = esbuild.buildSync({
    entryPoints: [path.join(ROOT, entryRel)],
    bundle: true,
    platform: 'neutral',
    format: 'cjs',
    write: false,
    target: 'es2022',
  });
  const mod = { exports: {} };
  vm.runInNewContext(res.outputFiles[0].text, { module: mod, exports: mod.exports }, { filename: entryRel });
  return mod.exports;
}

const plain = (v) => JSON.parse(JSON.stringify(v));

function testFoundation(v4) {
  // 1. Pure Zero-DOM SHA-256 parity vs node:crypto across ASCII, UTF-8 Chinese, and multi-block payloads
  const samples = ['', 'PerpetualDusk-V4', '庇护所编年史·雷霆秘术⚡7+8单狼', 'x'.repeat(2049)];
  for (const s of samples) {
    const expected = crypto.createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
    assert.equal(v4.sha256HexV4(s), expected);
  }
  // Canonical JSON key-order invariance
  const h1 = v4.sha256CanonicalV4({ b: 2, a: [1, { z: true, m: -0 }] });
  const h2 = v4.sha256CanonicalV4({ a: [1, { m: 0, z: true, skip: undefined }], b: 2 });
  assert.equal(h1, h2);

  // 2. 4-stream isolated xorshift32 determinism & stream non-interference
  const s0 = v4.createRngStreamsV4(20261215);
  let a = s0;
  let b = s0;
  // Advance lootAndForge 50 times on 'b', then compare combatHitAndCrit draws between 'a' and 'b'
  for (let i = 0; i < 50; i++) b = v4.drawUint32V4(b, 'lootAndForge').streams;
  const hitA = v4.drawUint32V4(a, 'combatHitAndCrit');
  const hitB = v4.drawUint32V4(b, 'combatHitAndCrit');
  assert.equal(hitA.value, hitB.value, 'lootAndForge draws must never perturb combatHitAndCrit cursor');

  // 3. 10 speed domains & anti-slow-IAS charge arbitrage
  assert.equal(v4.msToFramesCeilV4(81), 3);
  assert.equal(v4.computeAttackFramesV4(10, 0), 10);
  assert.equal(v4.computeAttackFramesV4(10, 180), 4);
  assert.equal(v4.computeAttackFramesV4(6, 500), 4);
  assert.equal(v4.computeCastFramesV4(14, 160), 7);
  assert.equal(v4.computeDeployFramesV4(7, 500), 5);
  assert.equal(v4.computeSummonActionFramesV4(8, 500), 6);
  assert.equal(v4.computeFieldOrHammerPeriodFramesV4(15, 0), 15);
  const movedTimer = v4.repositionPeriodicObjectTimerV4(500, 320, { x: 12, y: -4 });
  assert.equal(movedTimer.endFrame, 500);
  assert.equal(movedTimer.nextTickFrame, 320);

  const fastPoison = v4.computeAilmentTickScheduleV4(125, 500, 0.25);
  assert.equal(fastPoison.conservedTotalUnamplifiedValue, 500);
  assert.equal(fastPoison.effectiveDurationFrames, 100);
  assert.ok(Math.abs(fastPoison.unamplifiedValuePerSecond - 125) < 1e-9);

  const normalCharge = v4.computeHeavyChargeTimingV4({
    baseChargeFrames: 20, baseReleaseSwingFrames: 14, chargeSpeed: 0, activeHandIasPct: 0, completedChargeStage: 3,
  });
  const slowedSwingCharge = v4.computeHeavyChargeTimingV4({
    baseChargeFrames: 20, baseReleaseSwingFrames: 14, chargeSpeed: 0, activeHandIasPct: -80, completedChargeStage: 3,
  });
  assert.ok(slowedSwingCharge.releaseSwingFrames > normalCharge.releaseSwingFrames);
  assert.equal(slowedSwingCharge.stageMultiplier, normalCharge.stageMultiplier, 'Negative IAS must not inflate charge multiplier');
  assert.equal(v4.computeFixedIcdFramesV4(5, { fcr: 200, ias: 200, cdr: 200 }), 5);
  assert.equal(v4.computeFixedIcdFramesV4(25, { fcr: 200 }), 25);

  // 4. f_soft & V4-M07 single-count preview (Str 350 -> 260 eff -> +104.0% inc, counted ONCE on melee+slam)
  assert.ok(Math.abs(v4.computeSoftOffensivePointsV4(350) - 260) < 1e-12);
  const m07 = v4.computeGenericAttributeIncV4({ str: 350, dex: 10, vit: 200, ene: 10 }, ['attack', 'melee', 'slam']);
  assert.ok(Math.abs(m07.totalAttributeInc - 1.04) < 1e-12, `Expected 1.04 (+104%), got ${m07.totalAttributeInc}`);
}

function testProgression(v4) {
  // 1. All 10 exact checkpoints from 14_PROGRESSION_SPEC.md
  const checkpoints = [
    [1, 0, 0, 0, 0],
    [7, 0, 6, 2, 30],
    [10, 1, 11, 4, 45],
    [15, 2, 18, 6, 70],
    [25, 3, 28, 11, 120],
    [33, 5, 36, 16, 160],
    [40, 5, 39, 18, 195],
    [60, 5, 48, 24, 295],
    [80, 5, 57, 30, 395],
    [99, 5, 65, 35, 490],
  ];
  for (const [L, M, expPri, expSec, expAttr] of checkpoints) {
    const snap = v4.computeSkillPointBudgetsV4(L, M);
    assert.equal(snap.maxPrimaryPoints, expPri, `Lv ${L} M ${M} primary mismatch`);
    assert.equal(snap.maxSecondaryPoints, expSec, `Lv ${L} M ${M} secondary mismatch`);
    assert.equal(snap.freeAttributePoints, expAttr, `Lv ${L} free attr mismatch`);
  }

  // Milestone idempotency & Nightmare non-grant
  let ms = [];
  const c1 = v4.claimNormalMilestoneV4(ms, 'normal', 'N-M1');
  assert.equal(c1.newlyClaimed, true);
  ms = c1.claimedMilestones;
  assert.equal(v4.claimNormalMilestoneV4(ms, 'normal', 'N-M1').newlyClaimed, false);
  assert.equal(v4.claimNormalMilestoneV4(ms, 'nightmare', 'N-M2').newlyClaimed, false);

  // 2. Attributes & Command temp-buff immunity
  const cmd = v4.deriveCommandModelV4({ commandPerm: 39, commandTempBuff: 45, authorizedCapBonus: 0 });
  assert.equal(cmd.summonCap, 7, 'Temp warcry Command buff must NOT expand discrete summonCap');
  assert.equal(cmd.transmuteInputPerm, 39);

  // 3. Hard vs soft skill point gates + 7+8 single-wolf k>=5 gate
  const rangerBuild = {
    level: 18,
    normalMilestonesCleared: 2,
    primaryClassId: 'c7_ranger',
    primaryMasteryId: '7B',
    primaryPoints: { P: 3, Q: 0, T: 0, U: 0 }, // totalPrimaryHard = 3 (T at 4 & U at 6 remain LOCKED!)
    branchChoice: 'R',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c8_druid',
      secondaryMasteryId: '8C',
      transmutationChannels: [],
      inheritanceChoiceId: '8c_inh_focus_order',
      enableSingleWolfPath: true,
    },
    secondaryPoints: { r: 0, t: 0, inh: 4, k: 5 },
    allocatedAttributes: { str: 20, dex: 65, vit: 0, ene: 0 },
    activeSlotReplacements: [],
  };
  const lowPriPools = v4.evaluateSkillPoolsV4(rangerBuild, {
    allSkills: 8,
    classSkills: { c7_ranger: 4 },
    inheritanceSpecificSoft: 10,
  });
  assert.equal(lowPriPools.slotUnlocked.Q, true);
  assert.equal(lowPriPools.slotUnlocked.T, false, '+12 soft skills must NOT unlock T slot when hard points = 3 < 4');
  assert.equal(lowPriPools.effectiveSlotLevels.T, 0);
  assert.equal(lowPriPools.effectiveSlotLevels.U, 0);
  assert.equal(lowPriPools.activeBranch, 'none', 'Branch requires >= 10 hard points');
  assert.equal(lowPriPools.inheritanceMilestoneTier, 1, '+10 inh soft points must NOT cross tier 5 milestone');
  assert.equal(lowPriPools.effectiveSecondaryColumns.k, 0, 'Keystone inactive when H_pri = 3 < 10');
  assert.equal(lowPriPools.singleWolfEntityActive, false);

  const wolfReadyBuild = { ...rangerBuild, primaryPoints: { P: 6, Q: 4, T: 0, U: 0 } }; // H_pri = 10, H_sec = 9, k = 5
  const wolfPools = v4.evaluateSkillPoolsV4(wolfReadyBuild, { allSkills: 40 });
  assert.equal(wolfPools.effectiveSlotLevels.P, 40, 'slvl_eff must cap strictly at 40');
  assert.equal(wolfPools.keystoneActive, true);
  assert.equal(wolfPools.singleWolfEntityActive, true);

  return wolfReadyBuild;
}

function testSlotReplacementAndRespec(v4, wolfReadyBuild) {
  // 4. Single-slot unique replacement conflict detection & Town respec state conservation
  const necro2A = v4.V4_PRIMARY_MASTERIES.find((m) => m.masteryId === '2A');
  const repA = { replacementId: 'rep_necro_sacrifice', targetSlot: 'T', sourceId: '2A', replacedSkill: necro2A.slots.T };
  const repB = { replacementId: 'rep_inh_shield_art', targetSlot: 'T', sourceId: '5B', replacedSkill: necro2A.slots.T };
  const conflictRes = v4.resolveSlotReplacementsV4(necro2A, [repA, repB], wolfReadyBuild);
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.conflicts[0].slot, 'T');

  // Town respec conservation: zero heal, zero mana refill, cooldowns/revive timers preserved, single-wolf dismissed without deleting Mercenary
  const prevRt = {
    schemaVersion: '4.0.0',
    frame: 900,
    rng: v4.createRngStreamsV4(7),
    life: 180,
    maxLife: 400,
    mana: 45,
    maxMana: 200,
    reservedMana: 50,
    shield: 0,
    selfBurnState: 'INACTIVE',
    skillCooldownEndFrames: { '7b_tether_guide': 1020 },
    triggerIcdEndFrames: { 'pair_7_8': 925 },
    triggerWindowFrames: [890, 895],
    potionCooldownEndFrames: { life_flask: 980 },
    downedEntityReviveEndFrames: { 'merc#1': 960 },
  };
  const expBlocked = v4.applyTownRespecConservationV4({
    prevBuild: wolfReadyBuild,
    nextBuild: { ...wolfReadyBuild, secondaryPoints: { r: 5, t: 0, inh: 4, k: 0 } },
    prevRuntime: prevRt,
    nextMaxLife: 500,
    nextMaxMana: 260,
    nextReservedMana: 20,
    nextSummonCap: 6,
    activeUnits: [
      { entityUid: 'wolf#78', category: 'Beast', sourceTag: 'keystone_single_wolf', capacityCost: 2 },
      { entityUid: 'merc#1', category: 'Mercenary', sourceTag: 'mercenary', capacityCost: 0 },
    ],
    inExpedition: true,
  });
  assert.equal(expBlocked.ok, false);
  assert.equal(expBlocked.errorCode, 'OUT_OF_TOWN_LOCKED');

  const townOk = v4.applyTownRespecConservationV4({
    prevBuild: wolfReadyBuild,
    nextBuild: { ...wolfReadyBuild, secondaryPoints: { r: 5, t: 0, inh: 4, k: 0 } },
    prevRuntime: prevRt,
    nextMaxLife: 500,
    nextMaxMana: 260,
    nextReservedMana: 20,
    nextSummonCap: 6,
    activeUnits: [
      { entityUid: 'wolf#78', category: 'Beast', sourceTag: 'keystone_single_wolf', capacityCost: 2 },
      { entityUid: 'merc#1', category: 'Mercenary', sourceTag: 'mercenary', capacityCost: 0 },
    ],
    inExpedition: false,
  });
  assert.equal(townOk.ok, true);
  assert.equal(townOk.nextRuntime.life, 180, 'Respec raising MaxLife 400->500 must NOT heal current life 180');
  assert.equal(townOk.nextRuntime.mana, 45, 'Respec releasing reserved mana must NOT refill current mana 45');
  assert.equal(townOk.nextRuntime.skillCooldownEndFrames['7b_tether_guide'], 1020);
  assert.equal(townOk.nextRuntime.downedEntityReviveEndFrames['merc#1'], 960);
  assert.deepEqual(plain(townOk.dismissedEntities), [
    { entityUid: 'wolf#78', terminationReason: 'system_cleanup', deathRewardGranted: false },
  ]);
  assert.deepEqual(plain(townOk.retainedEntities.map((u) => u.entityUid)), ['merc#1']);
}

async function verifySingleAdapterFaults(adapter, storeV4, baseBuild, baseRt) {
  const coord = { accountId: 'acct_01', domain: 'normal', slotId: 'hero_1' };
  const makeDraft = (rev, claimWatermark = 10) => ({
    magic: 'PD_CHRONICLE_V4',
    schemaVersion: '4.0.0',
    accountId: coord.accountId,
    domain: coord.domain,
    slotId: coord.slotId,
    rev,
    difficulty: 'normal',
    build: baseBuild,
    runtime: { ...baseRt, frame: 1500 + rev },
    claimWatermark,
  });

  for (let r = 1; r <= 7; r++) {
    const c = await adapter.commitSlotCas(coord, makeDraft(r, 10 + r), { expectedRev: r - 1 });
    assert.equal(c.status, 'COMMITTED', `${adapter.adapterKind} rev ${r} commit failed`);
  }

  const [w1, w2] = await Promise.all([
    adapter.commitSlotCas(coord, makeDraft(8, 20), { expectedRev: 7 }),
    adapter.commitSlotCas(coord, makeDraft(8, 20), { expectedRev: 7 }),
  ]);
  const statuses = [w1.status, w2.status].sort();
  assert.ok(
    (statuses[0] === 'COMMITTED' && statuses[1] === 'STALE_REV') ||
    (statuses[0] === 'COMMITTED' && statuses[1] === 'LEASE_CONTENTION'),
    `${adapter.adapterKind} unexpected CAS race result: ${statuses.join(',')}`,
  );

  const crash = await adapter.commitSlotCas(coord, makeDraft(9, 25), {
    expectedRev: 8,
    faultAbortBeforePointerFlip: true,
    faultTruncateWrittenBank: true,
  });
  assert.equal(crash.status, 'CRASH_ABORTED');
  const afterCrash = await adapter.loadSlot(coord);
  assert.equal(afterCrash.status, 'OK');
  assert.equal(afterCrash.envelope.rev, 8, `${adapter.adapterKind} must preserve rev 8 after mid-write crash`);

  assert.equal((await adapter.commitSlotCas(coord, makeDraft(9, 25), { expectedRev: 8 })).status, 'COMMITTED');
  assert.equal((await adapter.commitSlotCas(coord, makeDraft(10, 30), { expectedRev: 9 })).status, 'COMMITTED');

  const legacyImport = await adapter.importWholeSaveJson(
    coord,
    JSON.stringify({ magic: 'PD_CHRONICLE_V3', schemaVersion: '3.0.0', rev: 99 }),
  );
  assert.equal(legacyImport.status, 'INVALID_ENVELOPE');
  assert.equal(legacyImport.errorCode, 'LEGACY_OR_FOREIGN_SCHEMA_REJECTED');

  const regressedSealed = storeV4.sealEnvelopeV4(makeDraft(11, 5));
  const regImport = await adapter.importWholeSaveJson(coord, JSON.stringify(regressedSealed));
  assert.equal(regImport.status, 'INVALID_ENVELOPE');
  assert.equal(regImport.errorCode, 'CLAIM_WATERMARK_REGRESSION');

  const expCoord = { accountId: 'acct_01', domain: 'expert', slotId: 'hc_1' };
  const expDraft1 = { ...makeDraft(1, 1), domain: 'expert', slotId: 'hc_1' };
  assert.equal((await adapter.commitSlotCas(expCoord, expDraft1, { expectedRev: 0 })).status, 'COMMITTED');
  assert.equal((await adapter.freezeExpertPermadeath(expCoord, 1)).status, 'COMMITTED');
  const postDeathWrite = await adapter.commitSlotCas(expCoord, { ...expDraft1, rev: 3 }, { expectedRev: 2 });
  assert.equal(postDeathWrite.status, 'EXPERT_PERMADEATH_FROZEN');
}

async function testFourPlatformCasStorage(v4, storeV4) {
  const idbHost = storeV4.createSimulatedIdbHostV4();
  // Seed simulated legacy V2 & V3 databases to prove zero-byte-mutation!
  const legacyV2 = idbHost.createBackend('PerpetualDuskChronicleDB_v2');
  const legacyV3 = idbHost.createBackend('PerpetualDuskChronicleDB_v3');
  await legacyV2.runReadWrite('s', (m) => m.set('legacy_hero', { activeBank: 'A', bankA: '{"v":2}', bankB: null }));
  await legacyV3.runReadWrite('s', (m) => m.set('legacy_hero', { activeBank: 'A', bankA: '{"v":3}', bankB: null }));
  const beforeLegacySnapshot = JSON.stringify({
    v2: await legacyV2.runRead('s', (m) => Array.from(m.entries())),
    v3: await legacyV3.runRead('s', (m) => Array.from(m.entries())),
  });

  const desktopFs = storeV4.createInMemoryDesktopFsDriverV4();
  const miniKv = storeV4.createInMemoryMiniGameKvDriverV4();

  const adapters = [
    new storeV4.MemoryV4StorageAdapter(),
    new storeV4.IndexedDbV4StorageAdapter(idbHost.createBackend(storeV4.V4_IDB_DATABASE_NAME)),
    new storeV4.TauriFsV4StorageAdapter(desktopFs),
    new storeV4.MiniGameV4StorageAdapter(miniKv),
  ];

  const baseBuild = {
    level: 33,
    normalMilestonesCleared: 5,
    primaryClassId: 'c1_elementalist',
    primaryMasteryId: '1A',
    primaryPoints: { P: 15, Q: 15, T: 4, U: 2 },
    branchChoice: 'L',
    secondary: { kind: 'class_expertise', transmutationChannels: [] },
    secondaryPoints: { r: 6, t: 0, inh: 5, k: 5 },
    allocatedAttributes: { str: 10, dex: 10, vit: 60, ene: 80 },
    activeSlotReplacements: [],
  };
  const baseRt = {
    schemaVersion: '4.0.0',
    frame: 1500,
    rng: v4.createRngStreamsV4(42),
    life: 620,
    maxLife: 620,
    mana: 380,
    maxMana: 380,
    reservedMana: 0,
    shield: 40,
    selfBurnState: 'INACTIVE',
    skillCooldownEndFrames: {},
    triggerIcdEndFrames: {},
    triggerWindowFrames: [],
  };

  for (const adapter of adapters) {
    await verifySingleAdapterFaults(adapter, storeV4, baseBuild, baseRt);
  }

  return { adapters, desktopFs, miniKv, legacyV2, legacyV3, beforeLegacySnapshot };
}

async function testTamperAndNamespaceIsolation(storeV4, ctx) {
  const { adapters, desktopFs, miniKv, legacyV2, legacyV3, beforeLegacySnapshot } = ctx;
  // Fault 5: Checksum tamper -> READONLY_RECOVERY (blocks silent overwrite) + verified backup restore
  const mem = adapters[0];
  const normalCoord = { accountId: 'acct_01', domain: 'normal', slotId: 'hero_1' };
  const rawRec = mem.inspectRawRecord(normalCoord);
  const tamperedJson = rawRec.bankB.replace('"frame":1510', '"frame":999999');
  mem.tamperRawBankForTest(normalCoord, rawRec.activeBank, tamperedJson);

  const tamperedLoad = await mem.loadSlot(normalCoord);
  assert.equal(tamperedLoad.status, 'READONLY_RECOVERY');
  assert.equal(tamperedLoad.mode, 'readonly_recovery');
  assert.equal(tamperedLoad.recoverableBackupRev, 9);

  const blockedCommit = await mem.commitSlotCas(
    normalCoord,
    { ...JSON.parse(rawRec.bankA), rev: 11 },
    { expectedRev: 10 },
  );
  assert.equal(blockedCommit.status, 'READONLY_RECOVERY_BLOCKED');

  const restored = await mem.restoreVerifiedBackup(normalCoord);
  assert.equal(restored.status, 'OK');
  assert.equal(restored.mode, 'healthy');
  assert.equal(restored.envelope.rev, 9);

  // Verify Tauri & MiniGame isolated namespace keys & V2/V3 zero-byte-mutation
  assert.ok(Array.from(desktopFs.files.keys()).every((k) => k.startsWith('saves/v4/')));
  assert.ok(Array.from(miniKv.kv.keys()).every((k) => k.startsWith('pd:v4:')));
  const afterLegacySnapshot = JSON.stringify({
    v2: await legacyV2.runRead('s', (m) => Array.from(m.entries())),
    v3: await legacyV3.runRead('s', (m) => Array.from(m.entries())),
  });
  assert.equal(afterLegacySnapshot, beforeLegacySnapshot, 'Legacy V2/V3 databases must suffer ZERO byte mutation');
}

const hygiene = runV4HygieneAudit(ROOT);
assert.equal(hygiene.violations.length, 0, `Hygiene failed: ${hygiene.violations.join('; ')}`);

const v4 = bundleModule('src/core-sim/v4/index.ts');
const storeV4 = bundleModule('src/storage-adapter/v4/index.ts');

testFoundation(v4);
const wolfReadyBuild = testProgression(v4);
testSlotReplacementAndRespec(v4, wolfReadyBuild);
const storageCtx = await testFourPlatformCasStorage(v4, storeV4);
await testTamperAndNamespaceIsolation(storeV4, storageCtx);

console.log('[V4 P1-A Gate PASSED] Foundation (4-Stream RNG, SHA-256, 10 Time Domains, f_soft) + Progression (65/35 Checkpoints, Hard/Soft Isolation, Respec Conservation) + 4-Platform CAS Storage Fault-Injection 100% GREEN.');
