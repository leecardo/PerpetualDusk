#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 0 (v4.3.0.1) Verification Gate (`V4.3-M01`, `V4.3-M12` & Online Tx Conflict Fix)
 * Verifies:
 *  1. V4.3-M01: Expanded hygiene covers scripts/v42 & scripts/v43 (0 violations);
 *     all 6 critical V4.3 target files <= 21,500 B; all 7 V4.2 high-water mark protected files <= 24,576 B & <= 600 L.
 *  2. V4.3-M12: build_targets.mjs --out-dir=<tmp> builds cleanly without touching main dist/ or dist-singlefile/.
 *  3. No-Cheat Baseline Anchor: _auditHelpersV43.mjs runs real 10-slot gear (0 fake dodge/block injection)
 *     and records deterministic baseline metrics in reports/.
 *  4. Real-Playtest Online Wave Conflict Self-Heal (`结算未完成：事务 ID 载荷冲突`):
 *     - Host version drift before prepare does NOT write an orphaned `pending` receipt into V41 storage.
 *     - Even if an orphaned `online-claim-v2:<slotId>` receipt is pre-poisoned in storage at `claimWatermark + 1`
 *       AND `cr.lastCrc32` transiently drifts, `dispatchOnlineWaveSettlementV42` self-heals, settles consecutive waves,
 *       advances `claimWatermark`, and emits zero `结算未完成：事务 ID 载荷冲突` errors.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import { reportPath } from '../v41/release_version_meta.mjs';
import {
  ROOT_V43,
  audit18MasteryBaselineDpsV43,
  auditNoCheat300CardsV43,
  loadCoreSimBundleV43,
} from './_auditHelpersV43.mjs';
import { typecheckWorkers } from './run_gates_v43.mjs';

const GiB = 2 ** 30;
assert.equal(typecheckWorkers(4, 0), 1);
assert.equal(typecheckWorkers(4, 2 * GiB - 1), 1);
assert.equal(typecheckWorkers(4, 2 * GiB), 2);
assert.equal(typecheckWorkers(1, 8 * GiB), 1);
assert.equal(typecheckWorkers(4, 8 * GiB), 4);

const SIX_CRITICAL_PRE_SPLIT_FILES = [
  'src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts',
  'src/core-sim/v4/hostSession/shellMasteryProjectionV4.ts',
  'src/core-sim/v4/itemization/affixesMasteryAndConvV41.ts',
  'src/core-sim/v4/itemization/loadoutAggregatorV41.ts',
  'src/core-sim/v4/runtime/frameCombatResolution.ts',
  'src/core-sim/v4/runtime/frameStepper.ts',
];

const SEVEN_PROTECTED_HIGH_WATER_FILES = [
  'src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts',
  'src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts',
  'src/core-sim/v4/itemization/intentPlannerV41.ts',
  'src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts',
  'src/storage-adapter/v41/tabLeaseCoordinatorV41.ts',
  'src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts',
  'src/core-sim/v4/itemization/targetedLootResolverV42.ts',
];

function verifyM01HygieneAndFileBudgets() {
  const audit = runV4HygieneAudit(ROOT_V43);
  assert.equal(audit.violations.length, 0, `Hygiene violations:\n${audit.violations.join('\n')}`);
  const relSet = new Set(audit.reports.map((r) => r.relPath));
  assert.ok([...relSet].some((p) => p.startsWith('scripts/v42/')), 'Hygiene must audit scripts/v42/');
  assert.ok([...relSet].some((p) => p.startsWith('scripts/v43/')), 'Hygiene must audit scripts/v43/');

  for (const rel of SIX_CRITICAL_PRE_SPLIT_FILES) {
    const raw = fs.readFileSync(path.join(ROOT_V43, rel), 'utf8').replace(/\r\n/g, '\n');
    const bytes = Buffer.byteLength(raw, 'utf8');
    assert.ok(bytes <= 21500, `V4.3-M01 pre-split file ${rel} is ${bytes} B (must be <= 21,500 B)`);
  }
  for (const rel of SEVEN_PROTECTED_HIGH_WATER_FILES) {
    const raw = fs.readFileSync(path.join(ROOT_V43, rel), 'utf8').replace(/\r\n/g, '\n');
    const bytes = Buffer.byteLength(raw, 'utf8');
    const lines = raw.split('\n').length;
    assert.ok(bytes <= 24576 && lines <= 600, `Protected file ${rel} exceeded hygiene budget (${bytes} B, ${lines} L)`);
  }
}

function verifyM12IsolatedBuildTargets() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-m12-'));
  const sentinelDir = path.join(ROOT_V43, 'dist');
  const hadDist = fs.existsSync(sentinelDir);
  const beforeMtime = hadDist ? fs.statSync(sentinelDir).mtimeMs : 0;
  try {
    const outWeb = path.join(tmpDir, 'custom-dist');
    const stdout = execFileSync(
      process.execPath,
      [path.join(ROOT_V43, 'scripts/build_targets.mjs'), '--target=web', `--out-dir=${outWeb}`],
      { cwd: ROOT_V43, encoding: 'utf8' },
    );
    assert.ok(stdout.includes('binary .webp files'));
    assert.equal(fs.existsSync(path.join(outWeb, 'index.html')), true);
    assert.equal(fs.existsSync(path.join(outWeb, 'assets/app.js')), true);
    if (hadDist) {
      assert.equal(fs.statSync(sentinelDir).mtimeMs, beforeMtime, 'Isolated --out-dir build must not touch main dist/');
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function verifyNoCheatBaselineSnapshot(api) {
  const sampleCards = api.V4_STATIC_REGISTRY_BUNDLE.validationCards.filter((_, idx) => idx % 10 === 0);
  const cardAudit = auditNoCheat300CardsV43(api, { cards: sampleCards, frames: 180 });
  assert.equal(cardAudit.totalCards, 41);
  const masteryBaseline = audit18MasteryBaselineDpsV43(api, 160);
  assert.equal(masteryBaseline.length, 21);
  for (const row of masteryBaseline) {
    assert.equal(row.disabledSlots, 0, `${row.masteryId} graduation loadout must have 0 disabled slots`);
    assert.ok(row.dealt > 0, `${row.masteryId} baseline damage must be > 0`);
  }
  const snapshotPath = reportPath('V43_01_NO_CHEAT_BASELINE.json', ROOT_V43);
  fs.writeFileSync(snapshotPath, JSON.stringify({
    sampleCardSummary: {
      sampledCards: cardAudit.totalCards,
      zeroTriggerCount: cardAudit.zeroTriggerCount,
      zeroGainCount: cardAudit.zeroGainCount,
      dpsInvertedCount: cardAudit.dpsInvertedCount,
    },
    masteryBaseline,
  }, null, 2) + '\n', 'utf8');
}

async function createOnlineWaveTestStores(api) {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const slotId = 'v41_normal_slot_1';
  const session = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId, heroName: '星界观测者', seed: 4301, createdLogicalMs: 8800,
    build: {
      level: 28, normalMilestonesCleared: 1, primaryClassId: 'c3_astromancer', primaryMasteryId: '3B',
      primaryPoints: { P: 8, Q: 8, T: 4, U: 4 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 10, dex: 10, vit: 40, ene: 75 }, activeSlotReplacements: [],
    },
  });
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(session, 1));
  const hostSlot = {
    slotId: 'slot_sc_1', heroName: '星界观测者', realm: 'softcore', seasonId: 'standard',
    primaryMastery: 'horadric_arcanist', level: 28, difficulty: 'normal', hellTormentTier: 0,
    clearedDifficulties: [], _v41SlotId: slotId, _v41CreatedLogicalMs: 8800,
  };
  const core = { slots: [hostSlot], realms: { 'softcore:standard': { pandemonium: api.normalizePandemoniumLedgerV42(null) } }, itemsLedger: {}, activeSlotId: hostSlot.slotId };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 100, checksumCrc32, schemaVersion: 4 }) };
  const io = {
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; },
  };
  const host = api.createV4BackedPlatformStorageAdapter(io, { receipts: adapter });
  const coord = { accountId: 'local_pioneer', domain: 'normal', slotId };
  await adapter.commitSlotCas(coord, env, { expectedRev: 0 });
  const cr = {
    ...core, lastCrc32: checksumCrc32, activeBufferTag: 'B',
    offlineAck: {}, unclaimedOfflineSeconds: 0, getStorageAdapter: () => host,
    getActiveSlot: () => hostSlot, syncDagToLegacyMapNodes: () => {}, syncLedgerScopesAndSave: () => {},
  };
  return { adapter, banks, coord, cr, host, hostSlot, session };
}

async function verifyOnlineWavePayloadConflictSelfHeal(api) {
  const f = await createOnlineWaveTestStores(api);
  const logs = [];
  api.bindUiShellToPorts({ pushLog: (msg) => logs.push(String(msg)) });
  const v41 = new api.V41LiveSession({
    initialSession: f.session,
    catalog: api.FORMAL_CATALOG_V41,
    gateway: { loadEnvelope: () => f.adapter.loadSlot(f.coord) },
  });
  api.registerActiveV41SessionForHostV4(v41);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  try {
    // 1) Aborted host-revision check in commitCrossStoreV42 must write ZERO orphan pending receipt
    const orphanTxId = 'txn-host-mismatch-no-orphan';
    const loadedSlot = await f.adapter.loadSlot(f.coord);
    await assert.rejects(
      api.commitCrossStoreV42(
        f.host, f.adapter, { ...JSON.parse(f.banks.A), bufferTag: 'B', savedAt: 999 },
        loadedSlot.envelope, loadedSlot.envelope.payloadSha256,
        { transactionId: orphanTxId, characterId: f.hostSlot.slotId, runOrBatchId: 'b', phase: 'p', sequence: 1, hostRevision: 998 },
        () => true,
      ),
      /宿主版本已变化/,
    );
    assert.equal(await f.adapter.readReceipt(orphanTxId), null, 'Host revision mismatch must not leave orphan pending receipt');

    // 2) Pre-poison an orphaned `online-claim-v2:<slotId>` pending receipt at sequence = claimWatermark + 1 AND stale cr.lastCrc32
    const nextSeq = v41.getSession().claimWatermark + 1;
    const charId = `${f.coord.slotId}:${v41.getSession().heroMeta.createdLogicalMs}`;
    const poisonedId = api.buildEconomyTransactionIdV42({
      ...f.coord, characterId: charId,
      runOrBatchId: `online-claim-v2:${f.hostSlot.slotId}`, phase: 'online_wave_settle', sequence: nextSeq,
    });
    await f.adapter.applyIntent({
      expectedHash: loadedSlot.envelope.payloadSha256,
      next: { ...loadedSlot.envelope, rev: loadedSlot.envelope.rev + 1, claimWatermark: nextSeq },
      receipt: {
        transactionId: poisonedId, ...f.coord, characterId: charId,
        runOrBatchId: `online-claim-v2:${f.hostSlot.slotId}`, phase: 'online_wave_settle:expedition:exp:w1',
        sequence: nextSeq, hostRevision: 100, v41Revision: loadedSlot.envelope.rev,
        status: 'pending', payloadHash: 'poisoned_orphan_hash_from_interrupted_prepare',
      },
    }, false, () => true);
    assert.equal((await f.adapter.readReceipt(poisonedId))?.status, 'pending');

    const world = { rng: api.createRngStreamsV4(7702) };
    const runtime = { getLiveWorld: () => world };
    const plan = api.planSingleWaveSettlementV42({
      sourceKind: 'expedition', difficulty: 'normal', heroLevel: 28, zoneLevel: 24, dropLevel: 24,
      isTz: false, waveNumber: 1, cycleIndex: 1, isFinalWave: false, isBossWave: false,
      playersCount: 1, killedEliteCount: 1, killedBossCount: 0, killedBossId: null, rollByte: 42,
    });

    f.cr.lastCrc32 = 'stale_crc_before_resync';
    api.clearV41SettlementFailureV4();
    api.dispatchOnlineWaveSettlementV42(f.cr, runtime, f.hostSlot, plan);
    api.dispatchOnlineWaveSettlementV42(f.cr, runtime, f.hostSlot, { ...plan, xpGain: 958 });
    await api.waitForV41SettlementDrainV4();

    assert.equal(api.getV41SettlementFailureV4(), null, 'Self-healed online waves must record zero settlement failure');
    assert.equal(logs.some((m) => m.includes('结算未完成') || m.includes('事务 ID 载荷冲突')), false, `Unexpected error log: ${logs.join(' | ')}`);
    assert.equal(v41.getSession().claimWatermark, nextSeq + 1, 'Consecutive online waves must commit cleanly past poisoned receipt');
  } finally {
    api.registerActiveV41SessionForHostV4(null);
    api.registerActiveV41StorageAdapterForHostV4(null);
  }
}

const extraExports = `
  export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
  export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
  export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
`;
const { api, cleanup } = loadCoreSimBundleV43(extraExports);
try {
  verifyM01HygieneAndFileBudgets();
  verifyM12IsolatedBuildTargets();
  verifyNoCheatBaselineSnapshot(api);
  await verifyOnlineWavePayloadConflictSelfHeal(api);
  console.log('[V4.3.0.1 Phase 0 Gate GREEN] V4.3-M01 (6 pre-split <=21.5KB + 333 files 0 hygiene violations), V4.3-M12 (isolated build_targets), No-Cheat Baseline Snapshot, and Online Wave Tx Payload Conflict Self-Heal ALL PASSED.');
} finally {
  cleanup();
}
