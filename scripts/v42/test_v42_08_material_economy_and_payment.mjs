import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

// Run from the repository root: node scripts/v42/test_v42_08_material_economy_and_payment.mjs
const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-08-'));
function compile() {
  const outfile = join(tmp, 'v4208.cjs');
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node', bundle: true, outfile,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/v4/itemization/intentPlannerV41';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/paymentQuotesAndEmbersV42';
        export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
        export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/itemization/sessionV41';
        export { FORMAL_CATALOG_V41 } from './src/core-sim/v4/itemization/basesArmorJewelryV41';
        export * from './src/storage-adapter/v41/crossStoreV42';
      `,
    },
  });
  return createRequire(import.meta.url)(outfile);
}
const api = (() => { try { return compile(); } finally { rmSync(tmp, { recursive: true }); } })();
const MASTERY = { classId: 'c4_bloodsworn', priKey: 'zealot_penitent' };

async function createPairedFixture(opts = {}) {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const domain = opts.domain ?? 'normal';
  const slotId = `v41_${domain}_slot_1`;
  const baseSession = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain, slotId, heroName: '荒原行者', seed: 4208, createdLogicalMs: 8800,
    build: {
      level: opts.level ?? 90, normalMilestonesCleared: 15, primaryClassId: MASTERY.classId, primaryMasteryId: '4A',
      primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 50, dex: 30, vit: 80, ene: 20 }, activeSlotReplacements: [],
    },
  });
  const session = {
    ...baseSession, difficulty: opts.difficulty ?? 'hell',
    wallet: {
      ...baseSession.wallet, gold: opts.gold ?? 50000,
      arcaneDust: opts.arcaneDust ?? 400, worldstoneEmbers: opts.worldstoneEmbers ?? 10,
    },
  };
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(session, 1));
  const realmKey = `${domain === 'expert' ? 'hardcore' : 'softcore'}:standard`;
  const hostSlot = {
    slotId: 'slot_sc_1', heroName: '荒原行者', realm: domain === 'expert' ? 'hardcore' : 'softcore',
    seasonId: 'standard', primaryMastery: MASTERY.priKey, level: opts.level ?? 90,
    difficulty: opts.difficulty ?? 'hell', hellTormentTier: opts.tormentTier ?? 3,
    clearedDifficulties: opts.clearedDifficulties ?? ['normal', 'nightmare', 'hell'],
    _v41SlotId: slotId, _v41CreatedLogicalMs: 8800,
  };
  const core = {
    slots: [hostSlot], realms: { [realmKey]: { pandemonium: api.normalizePandemoniumLedgerV42(opts.pandemonium) } },
    itemsLedger: {}, activeSlotId: hostSlot.slotId,
  };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 100, checksumCrc32, schemaVersion: 4 }) };
  const io = {
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; },
  };
  const makeHost = (receipts) => api.createV4BackedPlatformStorageAdapter(io, { receipts });
  const host = makeHost(adapter);
  const coord = { accountId: 'local_pioneer', domain, slotId };
  await adapter.commitSlotCas(coord, env, { expectedRev: 0 });
  const cr = {
    ...core, lastCrc32: checksumCrc32, activeBufferTag: 'B',
    offlineAck: {}, unclaimedOfflineSeconds: 0, getStorageAdapter: () => host,
  };
  async function coldSnapshot() {
    const receipts = new api.IndexedDbV41StorageAdapter(db.createBackend());
    const restored = await api.tryRestoreRollingBuffersV4(makeHost(receipts));
    assert.ok(restored.restored, restored.errorCode);
    const loaded = await receipts.loadSlot(coord);
    assert.ok(loaded.envelope, 'V4.1 envelope must exist on cold restart');
    return {
      savedAt: restored.bundle.savedAt, rev: loaded.envelope.rev,
      wallet: loaded.envelope.wallet, rng: loaded.envelope.runtime.rng,
      ledger: api.normalizePandemoniumLedgerV42(restored.bundle.realms[realmKey]?.pandemonium),
    };
  }
  return { cr, adapter, coord, host, banks, io, realmKey, coldSnapshot, session };
}

// 1. Host Material Ledger, M18 Legacy Compatibility & Mini-Uber Organ Tie-Break
{
  const legacy = api.normalizePandemoniumLedgerV42(undefined);
  assert.deepEqual(legacy, api.createEmptyPandemoniumLedgerV42());
  const clamped = api.normalizePandemoniumLedgerV42({ keys: { terror: -5, hate: 2.9 }, despairSigils: NaN, worldEventPct: 240 });
  assert.deepEqual([clamped.keys.terror, clamped.keys.hate, clamped.despairSigils, clamped.worldEventPct], [0, 2, 0, 100]);
  assert.equal(api.applyPandemoniumLedgerDeltaV42(legacy, { despairSigils: -1 }).errorCode, 'INSUFFICIENT_DESPAIR_SIGILS');
  assert.equal(api.selectMissingMiniUberOrganV42({ horn: 0, eye: 0, brain: 0 }).organ, 'horn');
  assert.equal(api.selectMissingMiniUberOrganV42({ horn: 1, eye: 0, brain: 0 }).organ, 'eye');
  assert.equal(api.selectMissingMiniUberOrganV42({ horn: 1, eye: 1, brain: 0 }).organ, 'brain');
  assert.equal(api.selectMissingMiniUberOrganV42({ horn: 2, eye: 1, brain: 2 }).organ, 'eye');
  assert.equal(api.selectMissingMiniUberOrganV42({ horn: 2, eye: 2, brain: 2 }).organ, 'horn');
  console.log('1. Ledger normalization, negative guard & mini-uber organ tie-break OK');
}

// 2. M16 Despair Sigil Level Boundaries (84/85/TZ 90/TZ 99) & Source Isolation
{
  const baseRng = api.createRngStreamsV4(9901);
  const empty = api.createEmptyPandemoniumLedgerV42();
  const lvl84 = api.resolveWaypointLevelsV42({ waypointId: 'wp_a3_mephisto', difficulty: 'hell', tormentTier: 3, heroLevel: 90, tzUnlocked: false });
  assert.equal(lvl84.effectiveLevel, 84);
  const res84 = api.resolveWaveHostMaterialsV42({
    sourceKind: 'waypoint', waypointId: 'wp_a3_mephisto', difficulty: 'hell', tormentTier: 3,
    effectiveAreaLevel: lvl84.effectiveLevel, isBossWave: true, isFinalWave: true,
    killedEliteCount: 2, killedBossCount: 1, ledger: empty, streams: baseRng,
  });
  assert.deepEqual([res84.sigilEligible, res84.sigilChecksPerformed, res84.despairSigilsGained, res84.rngDraws], [false, 0, 0, 0]);
  assert.deepEqual(res84.nextStreams, baseRng);

  const lvl85 = api.resolveWaypointLevelsV42({ waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 3, heroLevel: 90, tzUnlocked: false });
  const tz90 = api.resolveWaypointLevelsV42({ waypointId: 'wp_a3_mephisto', difficulty: 'hell', tormentTier: 3, heroLevel: 88, tzUnlocked: true, activeTerrorAct: 3 });
  const tz99 = api.resolveWaypointLevelsV42({ waypointId: 'wp_a3_mephisto', difficulty: 'hell', tormentTier: 3, heroLevel: 99, tzUnlocked: true, activeTerrorAct: 3 });
  assert.deepEqual([lvl85.effectiveLevel, tz90.effectiveLevel, tz99.effectiveLevel], [85, 90, 99]);

  for (const eff of [85, 90, 99]) {
    let streams = api.createRngStreamsV4(5500 + eff);
    let sigils = 0;
    for (let i = 0; i < 4000; i++) {
      const r = api.resolveWaveHostMaterialsV42({
        sourceKind: 'waypoint', waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 3,
        effectiveAreaLevel: eff, isBossWave: false, isFinalWave: false,
        killedEliteCount: 1, killedBossCount: 0, ledger: empty, streams,
      });
      assert.equal(r.sigilEligible, true);
      assert.equal(r.rngDraws, 1);
      assert.deepEqual(
        [r.nextStreams.combatHitAndCrit, r.nextStreams.triggerAndProc, r.nextStreams.encounterSpawn],
        [streams.combatHitAndCrit, streams.triggerAndProc, streams.encounterSpawn],
      );
      sigils += r.despairSigilsGained;
      streams = r.nextStreams;
    }
    const rate = sigils / 4000;
    assert.ok(rate > 0.175 && rate < 0.225, `WT3 sigil rate at alvl ${eff} expected ~0.20, got ${rate}`);
  }

  for (const tier of [0, 1, 2]) {
    assert.equal(api.isDespairSigilEligibleV42({ sourceKind: 'waypoint', difficulty: 'hell', tormentTier: tier, effectiveAreaLevel: 96 }), false);
  }
  assert.equal(api.isDespairSigilEligibleV42({ sourceKind: 'expedition', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 99 }), false);
  for (const realmKind of ['secret_cow', 'mini_uber', 'uber_tristram', 'wt3_pinnacle', 'world_dclone']) {
    const r = api.resolveWaveHostMaterialsV42({
      sourceKind: 'realm', realmKind, difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 92,
      isBossWave: true, isFinalWave: true, killedEliteCount: 2, killedBossCount: 1, ledger: empty, streams: baseRng,
    });
    assert.deepEqual([r.despairSigilsGained, r.worldEventPctGain, r.rngDraws], [0, 0, 0]);
    assert.deepEqual(r.nextStreams, baseRng);
  }
  console.log('2. M16 Despair Sigil boundaries (84/85/TZ90/TZ99), WT3 20% & realm zero-drop OK');
}

// 3. M16 Keys, Essences & Targeted Single-Key Craft Quotes
{
  const baseRng = api.createRngStreamsV4(7701);
  const empty = api.createEmptyPandemoniumLedgerV42();
  assert.ok(Math.abs(api.calcKeyDropChanceV42(0.12, 0.2, 1) - 0.12) < 1e-9);
  assert.ok(Math.abs(api.calcKeyDropChanceV42(0.12, 0.2, 8) - 0.2) < 1e-9);
  assert.ok(Math.abs(api.calcKeyDropChanceV42(0.14, 0.22, 8) - 0.22) < 1e-9);

  const nmCountess = api.resolveWaveHostMaterialsV42({
    sourceKind: 'waypoint', waypointId: 'wp_a1_countess', difficulty: 'nightmare',
    effectiveAreaLevel: 37, isBossWave: true, isFinalWave: true, ledger: empty, streams: baseRng,
  });
  assert.equal(nmCountess.rngDraws, 0);
  const w4Countess = api.resolveWaveHostMaterialsV42({
    sourceKind: 'waypoint', waypointId: 'wp_a1_countess', difficulty: 'hell',
    effectiveAreaLevel: 72, isBossWave: false, isFinalWave: false, ledger: empty, streams: baseRng,
  });
  assert.deepEqual([w4Countess.rngDraws, w4Countess.worldEventPctGain], [0, 2]);

  let sKey = api.createRngStreamsV4(8801), keyHits = 0;
  let sEss = api.createRngStreamsV4(8802), essHits = 0;
  for (let i = 0; i < 4000; i++) {
    const rk = api.resolveWaveHostMaterialsV42({
      sourceKind: 'waypoint', waypointId: 'wp_a1_countess', difficulty: 'hell', tormentTier: 0,
      effectiveAreaLevel: 72, isBossWave: true, isFinalWave: true, playersCount: 8, ledger: empty, streams: sKey,
    });
    keyHits += rk.keyDrops.terror ?? 0; sKey = rk.nextStreams;
    const re = api.resolveWaveHostMaterialsV42({
      sourceKind: 'waypoint', waypointId: 'wp_a1_andariel', difficulty: 'hell', tormentTier: 0,
      effectiveAreaLevel: 75, isBossWave: true, isFinalWave: true, ledger: empty, streams: sEss,
    });
    essHits += re.essenceDrops.twisted ?? 0; sEss = re.nextStreams;
  }
  assert.ok(keyHits / 4000 > 0.175 && keyHits / 4000 < 0.225);
  assert.ok(essHits / 4000 > 0.225 && essHits / 4000 < 0.275);

  assert.equal(api.quoteSingleKeyCraftV42({ keyId: 'all_three', difficulty: 'hell', wallet: { arcaneDust: 999 }, ledger: empty }).errorCode, 'INVALID_KEY_ID');
  const lowDust = api.quoteSingleKeyCraftV42({ keyId: 'hate', difficulty: 'hell', wallet: { arcaneDust: 40 }, ledger: empty });
  assert.equal(lowDust.errorCode, 'INSUFFICIENT_ARCANE_DUST');
  assert.equal(lowDust.deficitDust, api.DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.singleKeyDustCost - 40);
  assert.ok(api.DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.singleKeyDustCost >= 120);
  console.log('3. Keys, Essences & targeted single-key craft quotes OK');
}

// 4. M16 Ember Source Rules & Actual Wallet Deltas (Baal +1, Pinnacle +5/-6, Uber/DClone +3, Cow/Mini 0)
{
  for (const [diff, alvl, ws] of [['normal', 34, 1], ['nightmare', 59, 1], ['hell', 85, 1], ['hell', 85, 2]]) {
    const res = api.resolveEmberSettlementV42({
      sourceKind: 'waypoint', waypointId: 'wp_a5_baal', areaLevel: alvl, isBossWave: true, isFinalClear: true, wsBonusMult: ws,
    });
    assert.equal(res.totalEmberGain, 1, `Baal ${diff} alvl ${alvl} ws ${ws} must be +1`);
    assert.equal(res.mergedBaalBaseAndFixed, alvl >= 45);
  }
  assert.equal(api.resolveEmberSettlementV42({ sourceKind: 'waypoint', waypointId: 'wp_a1_andariel', areaLevel: 38, isBossWave: true }).totalEmberGain, 0);
  assert.equal(api.resolveEmberSettlementV42({ sourceKind: 'waypoint', waypointId: 'wp_a1_andariel', areaLevel: 75, isBossWave: true }).totalEmberGain, 1);

  for (const realmKind of ['secret_cow', 'mini_uber', 'uber_tristram', 'wt3_pinnacle', 'world_dclone']) {
    const mid = api.resolveEmberSettlementV42({
      sourceKind: 'realm', realmKind, paymentKind: 'sigils', areaLevel: 92, isBossWave: true, isFinalClear: false, wsBonusMult: 2, randomEmberRoll: 3,
    });
    assert.deepEqual([mid.totalEmberGain, mid.suppressedByRealm], [0, true]);
  }

  // WT3 Pinnacle strict payment rule: sigils >= 3 forbids embers alt-pay; sigils < 3 never auto-switches
  assert.equal(api.quoteRealmPaymentV42({
    realmKind: 'wt3_pinnacle', difficulty: 'hell', tormentTier: 3, requestedPaymentKind: 'embers',
    wallet: { gold: 0, arcaneDust: 0, worldstoneEmbers: 20 }, ledger: api.normalizePandemoniumLedgerV42({ despairSigils: 3 }),
  }).errorCode, 'SIGILS_SUFFICIENT_NO_ALT_PAY');
  const shortDef = api.quoteRealmPaymentV42({
    realmKind: 'wt3_pinnacle', difficulty: 'hell', tormentTier: 3,
    wallet: { gold: 0, arcaneDust: 0, worldstoneEmbers: 20 }, ledger: api.normalizePandemoniumLedgerV42({ despairSigils: 2 }),
  });
  assert.deepEqual([shortDef.eligible, shortDef.paymentKind, shortDef.altPaymentAvailable], [false, 'sigils', true]);

  // 4A. Pinnacle sigils (+5 embers, -3 sigils) & embers alt-pay (-6 embers, 0 sigils)
  const fSig = await createPairedFixture({ worldstoneEmbers: 10, pandemonium: { despairSigils: 4 } });
  await api.commitRealmEntryPaymentV42({ cr: fSig.cr, adapter: fSig.adapter, coord: fSig.coord, realmKind: 'wt3_pinnacle', requestedPaymentKind: 'sigils', runOrBatchId: 'pin-s', sequence: 1, valid: () => true });
  await api.commitWaveMaterialAndEmberSettlementV42({
    cr: fSig.cr, adapter: fSig.adapter, coord: fSig.coord, runOrBatchId: 'pin-s', sequence: 2, valid: () => true,
    wave: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 92, isBossWave: true, killedEliteCount: 2 },
    ember: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'sigils', areaLevel: 92, isBossWave: true, isFinalClear: false, wsBonusMult: 2, randomEmberRoll: 2 },
  });
  await api.commitWaveMaterialAndEmberSettlementV42({
    cr: fSig.cr, adapter: fSig.adapter, coord: fSig.coord, runOrBatchId: 'pin-s', sequence: 3, valid: () => true,
    wave: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 92, isBossWave: true, isFinalWave: true, killedBossCount: 1 },
    ember: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'sigils', areaLevel: 92, isBossWave: true, isFinalClear: true, wsBonusMult: 2, randomEmberRoll: 2 },
  });
  const afterSig = await fSig.coldSnapshot();
  assert.deepEqual([afterSig.wallet.worldstoneEmbers - 10, afterSig.ledger.despairSigils - 4], [5, -3]);

  const fEmb = await createPairedFixture({ worldstoneEmbers: 10, pandemonium: { despairSigils: 2 } });
  await api.commitRealmEntryPaymentV42({ cr: fEmb.cr, adapter: fEmb.adapter, coord: fEmb.coord, realmKind: 'wt3_pinnacle', requestedPaymentKind: 'embers', runOrBatchId: 'pin-e', sequence: 1, valid: () => true });
  await api.commitWaveMaterialAndEmberSettlementV42({
    cr: fEmb.cr, adapter: fEmb.adapter, coord: fEmb.coord, runOrBatchId: 'pin-e', sequence: 2, valid: () => true,
    wave: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 92, isBossWave: true, isFinalWave: true },
    ember: { sourceKind: 'realm', realmKind: 'wt3_pinnacle', paymentKind: 'embers', areaLevel: 92, isBossWave: true, isFinalClear: true, wsBonusMult: 2, randomEmberRoll: 2 },
  });
  const afterEmb = await fEmb.coldSnapshot();
  assert.deepEqual([afterEmb.wallet.worldstoneEmbers - 10, afterEmb.ledger.despairSigils - 2], [-6, 0]);

  // 4B. Mini-Uber (0 embers, locks horn), Uber Tristram (+3), Secret Cow (-15k gold, 0 embers), Baal WT3 (+1 fixed)
  const fAll = await createPairedFixture({
    worldstoneEmbers: 5, gold: 20000,
    pandemonium: { keys: { terror: 1, hate: 1, destruction: 1 }, organs: { horn: 1, eye: 1, brain: 1 } },
  });
  const miniRes = await api.commitRealmEntryPaymentV42({ cr: fAll.cr, adapter: fAll.adapter, coord: fAll.coord, realmKind: 'mini_uber', runOrBatchId: 'mini-1', sequence: 1, valid: () => true });
  assert.equal(miniRes.quote.targetOrganBoss.organ, 'horn');
  await api.commitRealmEntryPaymentV42({ cr: fAll.cr, adapter: fAll.adapter, coord: fAll.coord, realmKind: 'uber_tristram', runOrBatchId: 'uber-1', sequence: 1, valid: () => true });
  await api.commitWaveMaterialAndEmberSettlementV42({
    cr: fAll.cr, adapter: fAll.adapter, coord: fAll.coord, runOrBatchId: 'uber-1', sequence: 2, valid: () => true,
    wave: { sourceKind: 'realm', realmKind: 'uber_tristram', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 88, isBossWave: true, isFinalWave: true },
    ember: { sourceKind: 'realm', realmKind: 'uber_tristram', paymentKind: 'organs', areaLevel: 88, isBossWave: true, isFinalClear: true, wsBonusMult: 2 },
  });
  await api.commitRealmEntryPaymentV42({ cr: fAll.cr, adapter: fAll.adapter, coord: fAll.coord, realmKind: 'secret_cow', runOrBatchId: 'cow-1', sequence: 1, valid: () => true });
  await api.commitWaveMaterialAndEmberSettlementV42({
    cr: fAll.cr, adapter: fAll.adapter, coord: fAll.coord, runOrBatchId: 'cow-1', sequence: 2, valid: () => true,
    wave: { sourceKind: 'realm', realmKind: 'secret_cow', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 84, isBossWave: true, isFinalWave: true },
    ember: { sourceKind: 'realm', realmKind: 'secret_cow', paymentKind: 'gold', areaLevel: 84, isBossWave: true, isFinalClear: true, wsBonusMult: 2 },
  });
  await api.commitWaveMaterialAndEmberSettlementV42({
    cr: fAll.cr, adapter: fAll.adapter, coord: fAll.coord, runOrBatchId: 'baal-1', sequence: 5, valid: () => true,
    wave: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 85, isBossWave: true, isFinalWave: true, killedBossCount: 1 },
    ember: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', areaLevel: 85, isBossWave: true, isFinalClear: true, wsBonusMult: 2 },
  });
  const afterAll = await fAll.coldSnapshot();
  assert.equal(afterAll.wallet.gold, 5000);
  assert.equal(afterAll.wallet.worldstoneEmbers, 9, '5 + 3 (Uber) + 0 (Cow) + 1 (Baal fixed) = 9');
  assert.deepEqual(afterAll.ledger.keys, { terror: 0, hate: 0, destruction: 0 });
  assert.deepEqual(afterAll.ledger.organs, { horn: 0, eye: 0, brain: 0 });
  console.log('4. M16 Ember source rules & real wallet deltas (+5/-6/+3/+1/0) OK');
}

// 5. M12 World Event Progress, Cap, Offline Gate, Lock Competition & Idempotent Victory
{
  const bossRes = api.resolveWaveHostMaterialsV42({
    sourceKind: 'waypoint', waypointId: 'wp_a3_mephisto', difficulty: 'hell', tormentTier: 0,
    effectiveAreaLevel: 84, isBossWave: true, isFinalWave: true,
    ledger: api.normalizePandemoniumLedgerV42({ worldEventPct: 96 }), streams: api.createRngStreamsV4(1212),
  });
  assert.deepEqual([bossRes.worldEventPctGain, bossRes.nextLedger.worldEventPct, bossRes.worldEventReady], [4, 100, true]);

  const offChk = api.evaluateWorldEventTriggerV42({ difficulty: 'hell', worldEventPct: 100, isOffline: true, atSafeWaveBoundary: true });
  assert.deepEqual([offChk.canTrigger, offChk.pendingOnReturn, offChk.reasonCode], [false, true, 'OFFLINE_ACCUMULATE_ONLY']);
  assert.equal(api.evaluateWorldEventTriggerV42({ difficulty: 'hell', worldEventPct: 100, hasActiveSpecialEncounter: true }).reasonCode, 'ACTIVE_ENCOUNTER_LOCKED');
  assert.equal(api.evaluateWorldEventTriggerV42({ difficulty: 'hell', worldEventPct: 100, hasPendingSettlement: true }).reasonCode, 'PENDING_SETTLEMENT_LOCKED');
  assert.equal(api.evaluateWorldEventTriggerV42({ difficulty: 'hell', worldEventPct: 100, atSafeWaveBoundary: false }).reasonCode, 'NOT_AT_SAFE_BOUNDARY');

  const forceQuote = api.quoteRealmPaymentV42({
    realmKind: 'world_dclone', difficulty: 'hell', forceSummon: true,
    wallet: { gold: 0, arcaneDust: 0, worldstoneEmbers: 2 }, ledger: api.normalizePandemoniumLedgerV42({ worldEventPct: 40 }),
  });
  assert.equal(forceQuote.errorCode, 'INSUFFICIENT_WORLDSTONE_EMBERS');
  assert.ok((forceQuote.v41Debit.worldstoneEmbers ?? 0) > forceQuote.clearEmbers);

  let encounterActive = false;
  assert.equal(api.quoteRealmPaymentV42({
    realmKind: 'world_dclone', difficulty: 'hell', atSafeWaveBoundary: true, hasActiveSpecialEncounter: encounterActive,
    wallet: { gold: 0, arcaneDust: 0, worldstoneEmbers: 10 }, ledger: api.normalizePandemoniumLedgerV42({ worldEventPct: 100 }),
  }).eligible, true);
  encounterActive = true;
  assert.equal(api.quoteRealmPaymentV42({
    realmKind: 'world_dclone', difficulty: 'hell', forceSummon: true, hasActiveSpecialEncounter: encounterActive,
    wallet: { gold: 0, arcaneDust: 0, worldstoneEmbers: 10 }, ledger: api.normalizePandemoniumLedgerV42({ worldEventPct: 100 }),
  }).errorCode, 'ACTIVE_ENCOUNTER_IN_PROGRESS');

  assert.equal(api.resolveWorldEventOutcomeV42(api.normalizePandemoniumLedgerV42({ worldEventPct: 100 }), 'defeat').worldEventPctAfter, 50);

  const fWe = await createPairedFixture({ worldstoneEmbers: 4, pandemonium: { worldEventPct: 100 } });
  const win1 = await api.commitWorldEventClearV42({ cr: fWe.cr, adapter: fWe.adapter, coord: fWe.coord, runOrBatchId: 'dclone-1', sequence: 1, outcome: 'victory', valid: () => true });
  const win2 = await api.commitWorldEventClearV42({ cr: fWe.cr, adapter: fWe.adapter, coord: fWe.coord, runOrBatchId: 'dclone-1', sequence: 1, outcome: 'victory', valid: () => true });
  assert.deepEqual([win1.idempotentReplay, win2.idempotentReplay], [false, true]);
  const afterWe = await fWe.coldSnapshot();
  assert.deepEqual([afterWe.ledger.worldEventPct, afterWe.wallet.worldstoneEmbers], [0, 7]);
  console.log('5. M12 World Event cap, offline gate, lock competition, defeat retention & idempotent victory OK');
}

// 6. M11 Cross-Store Fault Injection (6 Cuts), Wave/Payment Atomicity, Conflict & Stale Quote
{
  for (const cut of ['prepare', 'host', 'corrupt', 'lease', 'publish', 'ack']) {
    const f = await createPairedFixture({ arcaneDust: 300 });
    const origApply = f.adapter.applyIntent.bind(f.adapter);
    const origWrite = f.io.writeRollingBankV4;
    let leaseValid = true;
    f.adapter.applyIntent = async (intent, publish, check) => {
      if (cut === (publish ? 'publish' : 'prepare')) throw new Error(cut);
      const res = await origApply(intent, publish, check);
      if (publish && cut === 'ack') throw new Error(cut);
      return res;
    };
    f.io.writeRollingBankV4 = async (...args) => {
      if (cut === 'host') return false;
      if (cut === 'lease') leaseValid = false;
      if (cut === 'corrupt') { f.banks[args[1]] = '{bad'; return true; }
      return origWrite(...args);
    };
    const runCraft = (keyId = 'terror', validFn = () => leaseValid) => api.commitSingleKeyCraftV42({
      cr: f.cr, adapter: f.adapter, coord: f.coord, keyId, runOrBatchId: 'craft-1', sequence: 1, valid: validFn,
    });
    if (cut === 'ack') assert.equal((await runCraft('terror')).receipt.status, 'committed');
    else await assert.rejects(runCraft('terror'));

    for (let i = 0; i < 2; i++) {
      const snap = await f.coldSnapshot();
      assert.deepEqual([snap.wallet.arcaneDust, snap.ledger.keys.terror], cut === 'ack' ? [150, 1] : [300, 0]);
    }
    f.adapter.applyIntent = origApply; f.io.writeRollingBankV4 = origWrite; leaseValid = true;
    const retry = await runCraft('terror', () => true);
    assert.equal(retry.idempotentReplay, cut === 'ack');
    await assert.rejects(runCraft('hate', () => true), /载荷冲突/);
    assert.equal((await runCraft('terror', () => true)).idempotentReplay, true);
    const fin = await f.coldSnapshot();
    assert.deepEqual([fin.wallet.arcaneDust, fin.ledger.keys.terror], [150, 1]);
  }

  // Wave settlement publish/ack fault cut keeps host materials + V4.1 embers + RNG atomic
  for (const cut of ['publish', 'ack']) {
    const fw = await createPairedFixture({ worldstoneEmbers: 10, pandemonium: { worldEventPct: 10 } });
    const origApply = fw.adapter.applyIntent.bind(fw.adapter);
    const rng0 = (await fw.coldSnapshot()).rng;
    fw.adapter.applyIntent = async (intent, publish, check) => {
      if (publish && cut === 'publish') throw new Error('publish');
      const res = await origApply(intent, publish, check);
      if (publish && cut === 'ack') throw new Error('ack');
      return res;
    };
    const runWave = () => api.commitWaveMaterialAndEmberSettlementV42({
      cr: fw.cr, adapter: fw.adapter, coord: fw.coord, runOrBatchId: 'w-1', sequence: 5, valid: () => true,
      wave: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 85, isBossWave: true, isFinalWave: true, killedBossCount: 1 },
      ember: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', areaLevel: 85, isBossWave: true, isFinalClear: true, wsBonusMult: 2 },
    });
    if (cut === 'ack') await runWave();
    else await assert.rejects(runWave());
    const snap = await fw.coldSnapshot();
    assert.equal(snap.wallet.worldstoneEmbers, cut === 'ack' ? 11 : 10);
    assert.equal(snap.ledger.worldEventPct, cut === 'ack' ? 15 : 10);
    assert.equal(snap.rng.lootAndForge === rng0.lootAndForge, cut !== 'ack');
  }

  // Stale quote fingerprint rejection + zero RNG consumption on preflight failure
  const fStale = await createPairedFixture({ worldstoneEmbers: 10, pandemonium: { despairSigils: 3 } });
  const before = await fStale.coldSnapshot();
  await assert.rejects(api.commitRealmEntryPaymentV42({
    cr: fStale.cr, adapter: fStale.adapter, coord: fStale.coord, realmKind: 'wt3_pinnacle',
    requestedPaymentKind: 'sigils', expectedQuoteFingerprint: 'stale-fp',
    runOrBatchId: 'pin-stale', sequence: 1, valid: () => true,
  }), /QUOTE_STALE_REFRESH_REQUIRED/);
  const after = await fStale.coldSnapshot();
  assert.deepEqual([after.wallet, after.ledger, after.rng], [before.wallet, before.ledger, before.rng]);
  console.log('6. M11 Cross-store fault injection (6 cuts + wave cuts), idempotency, conflict & stale quote OK');
}

// The full read/validate/commit operation must serialize, not only its final write.
{
  const run = async (parallel) => {
    const f = await createPairedFixture({ arcaneDust: 450, worldstoneEmbers: 10, pandemonium: { worldEventPct: 80 } });
    const ctx = { cr: f.cr, adapter: f.adapter, coord: f.coord, valid: () => true, sequence: 1 };
    const operations = [
      () => api.commitSingleKeyCraftV42({ ...ctx, runOrBatchId: 'concurrent-craft', keyId: 'terror' }),
      () => api.commitRealmEntryPaymentV42({ ...ctx, runOrBatchId: 'concurrent-entry', realmKind: 'secret_cow' }),
      () => api.commitWaveMaterialAndEmberSettlementV42({ ...ctx, runOrBatchId: 'concurrent-wave',
        wave: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', difficulty: 'hell', tormentTier: 3, effectiveAreaLevel: 85, isBossWave: true, isFinalWave: true, killedBossCount: 1 },
        ember: { sourceKind: 'waypoint', waypointId: 'wp_a5_baal', areaLevel: 85, isBossWave: true, isFinalClear: true, wsBonusMult: 2 } }),
      () => api.commitWorldEventClearV42({ ...ctx, runOrBatchId: 'concurrent-clear', outcome: 'victory' }),
    ];
    if (parallel) {
      const results = await Promise.allSettled(operations.map(op => op()));
      assert.deepEqual(results.map(r => r.status), operations.map(() => 'fulfilled'),
        `Concurrent operations must read the previous commit: ${results.map(r => r.reason?.message).join('; ')}`);
    } else for (const op of operations) await op();
    return f.coldSnapshot();
  };
  assert.deepEqual(await run(true), await run(false), 'Concurrent four-operation batch must equal serial execution');

  const f = await createPairedFixture({ arcaneDust: 300 });
  const craft = (id, keyId = 'terror') => api.commitSingleKeyCraftV42({ cr: f.cr, adapter: f.adapter, coord: f.coord,
    runOrBatchId: id, sequence: 1, valid: () => true, keyId });
  const repeated = await Promise.all([craft('same'), craft('same')]);
  assert.deepEqual(repeated.map(r => r.idempotentReplay), [false, true]);
  await assert.rejects(craft('same', 'hate'), /载荷冲突/);
  await assert.rejects(craft('bad-key', 'invalid'));
  await craft('after-failure', 'hate');
  const final = await f.coldSnapshot();
  assert.equal(final.wallet.arcaneDust, 0, 'Queue must recover after rejection without double debit');
  assert.deepEqual(final.ledger.keys, { terror: 1, hate: 1, destruction: 0 });
  console.log('8. Four-operation concurrency, duplicate receipt, conflict and queue recovery OK');
}
// Online dispatch: persistent claims, live host state, async navigation and isolated RNG publication.
{
  const f = await createPairedFixture();
  const v41 = new api.V41LiveSession({ initialSession: f.session, catalog: api.FORMAL_CATALOG_V41,
    gateway: { loadEnvelope: () => f.adapter.loadSlot(f.coord) } });
  await v41.reloadFromGateway();
  api.registerActiveV41SessionForHostV4(v41);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);
  const sl = f.cr.slots[0];
  sl.dagNodes = [{ nodeId: 'n1', cleared: true }];
  sl.battleTrackMode = 'waypoint';
  sl.currentNodeId = 'n1';
  f.cr.getActiveSlot = () => sl;
  f.cr.syncDagToLegacyMapNodes = () => {};
  f.cr.syncLedgerScopesAndSave = () => {};
  const world = { rng: api.createRngStreamsV4(123) };
  const runtime = { getLiveWorld: () => world };
  const plan = api.planSingleWaveSettlementV42({ sourceKind: 'waypoint', waypointId: 'wp_a1_pit',
    difficulty: 'hell', tormentTier: 3, heroLevel: 90, zoneLevel: 85, dropLevel: 85, isTz: false,
    waveNumber: 4, cycleIndex: 1, isFinalWave: false, isBossWave: false, playersCount: 1,
    killedEliteCount: 2, killedBossCount: 0, killedBossId: null, rollByte: 50 });
  const originalWrite = f.io.writeRollingBankV4;
  f.io.writeRollingBankV4 = async (...args) => {
    // UI changes after the host snapshot was prepared must survive publication.
    sl.battleTrackMode = 'expedition'; sl.currentNodeId = 'd0_camp'; sl._manualCampHold = true;
    world.rng = api.drawUint32V4(world.rng, 'encounterSpawn').streams;
    return originalWrite(...args);
  };
  const oldReceipt = await api.commitOnlineWaveCrossStoreV42({ cr: f.cr, v41, adapter: f.adapter, plan,
    runOrBatchId: `online:${sl.slotId}`, sequence: 2, valid: () => true });
  assert.equal(oldReceipt.ok, true, 'Seed a legacy receipt whose sequence collides with the next claim');
  const initialClaims = v41.getSession().claimWatermark;
  for (let i = 0; i < 2; i++) {
    api.dispatchOnlineWaveSettlementV42(f.cr, runtime, sl, plan);
    assert.equal(api.hasPendingOnlineWaveSettlementsV42(), true);
  }
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.getV41SettlementFailureV4(), null);
  assert.equal(v41.getSession().claimWatermark, initialClaims + 2, 'Queued waves allocate distinct persistent claims');
  assert.equal(f.cr.slots[0], sl, 'Slot references remain valid');
  assert.equal(sl.dagNodes[0].cleared, true);
  assert.equal(sl.currentNodeId, 'd0_camp');
  assert.equal(sl.battleTrackMode, 'expedition');
  assert.equal(sl._manualCampHold, true);
  let expectedSpawn = api.createRngStreamsV4(123);
  for (let i = 0; i < 3; i++) expectedSpawn = api.drawUint32V4(expectedSpawn, 'encounterSpawn').streams;
  assert.equal(world.rng.encounterSpawn, expectedSpawn.encounterSpawn, 'Settlement must not rewind map spawn RNG');
  assert.equal(world.rng.lootAndForge, v41.getSession().runtime.rng.lootAndForge);
  const cold = await api.tryRestoreRollingBuffersV4(f.host);
  assert.equal(cold.bundle.slots[0].dagNodes[0].cleared, true, 'DAG progression reaches storage');
  const reloaded = new api.V41LiveSession({ initialSession: f.session, catalog: api.FORMAL_CATALOG_V41,
    gateway: { loadEnvelope: () => f.adapter.loadSlot(f.coord) } });
  await reloaded.reloadFromGateway();
  api.registerActiveV41SessionForHostV4(reloaded);
  api.dispatchOnlineWaveSettlementV42(f.cr, runtime, sl, plan);
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.getV41SettlementFailureV4(), null);
  assert.equal(reloaded.getSession().claimWatermark, initialClaims + 3, 'Reloaded session continues with next claim');
  sl.battleTrackMode = 'waypoint'; sl.currentNodeId = 'n1'; sl._manualCampHold = false;
  const full = new api.V41LiveSession({ initialSession: { ...reloaded.getSession(), stash: new Array(500) }, catalog: api.FORMAL_CATALOG_V41 });
  api.registerActiveV41SessionForHostV4(full);
  api.dispatchOnlineWaveSettlementV42(f.cr, runtime, sl, plan);
  await api.waitForV41SettlementDrainV4();
  assert.equal(sl.currentNodeId, 'd0_camp');
  assert.equal(sl._manualCampHold, true);
  assert.equal(sl.battleTrackMode, 'expedition');
  assert.equal(api.hasPendingOnlineWaveSettlementsV42(), false);
  assert.equal(api.getV41SettlementFailureV4(), null, 'Full stash is a normal pause, not a failed settlement');
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  console.log('7. Online queued claims, cold continuation, DAG/reference preservation, async camp, full stash & RNG isolation OK');
}

console.log('ALL v4.2.0.8 MATERIAL ECONOMY & PAYMENT TESTS PASSED.');
