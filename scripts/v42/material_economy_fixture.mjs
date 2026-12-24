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
        export { creditWaveXpV4 } from './src/core-sim/v4/hostSession/waveProgressionV4';
        export { captureWaveProgressV45 } from './src/core-sim/v4/hostSession/onlineWaveProgressV45';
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
  opts.prepareSession?.(session);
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
  const seeded = await adapter.commitSlotCas(coord, env, { expectedRev: 0 });
  assert.equal(seeded.status, 'COMMITTED', seeded.errorCode);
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
      xp: restored.bundle.slots[0].xp, wave: restored.bundle.slots[0].waypointWaveNumber,
      claim: loaded.envelope.claimWatermark, inventory: loaded.envelope.inventory,
      stash: loaded.envelope.stash ?? [], cycle: restored.bundle.slots[0].waypointCycleIndex,
      ledger: api.normalizePandemoniumLedgerV42(restored.bundle.realms[realmKey]?.pandemonium),
    };
  }
  return { cr, adapter, coord, host, banks, io, realmKey, coldSnapshot, session };
}

export { api, MASTERY, createPairedFixture };
