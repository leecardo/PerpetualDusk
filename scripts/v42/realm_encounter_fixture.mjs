import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

export function compileRealmApi() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-11-'));
  try {
    const outfile = join(tmp, 'realm.cjs');
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({ platform: 'node', bundle: true, outfile,
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: { resolveDir: process.cwd(), contents: `
        export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterWavesV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterStageBridgeV42';
        export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4';
        export * from './src/core-sim/v4/itemization/intentPlannerV41';
        export * from './src/core-sim/v4/itemization/sessionV41';
        export * from './src/core-sim/v4/itemization/realmRewardsV42';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export * from './src/storage-adapter/v41/tabLeaseWriteGuardV41';
      ` } });
    return createRequire(import.meta.url)(outfile);
  } finally { rmSync(tmp, { recursive: true }); }
}

export async function pairedRealmFixture(api, opts = {}) {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const domain = opts.domain ?? 'normal';
  const coord = { accountId: 'local_pioneer', domain, slotId: `v41_${domain}_slot_1` };
  const base = api.createFreshPioneerSessionV41({ ...coord, heroName: '秘境测试', seed: 4211, createdLogicalMs: 8800,
    build: { level: 90, normalMilestonesCleared: 15, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
      primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 50, dex: 30, vit: 80, ene: 20 }, activeSlotReplacements: [] } });
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41({ ...base, difficulty: opts.difficulty ?? 'hell',
    ...opts.session, wallet: { ...base.wallet, gold: 50000, worldstoneEmbers: 20, ...opts.wallet } }, 1));
  await adapter.commitSlotCas(coord, env, { expectedRev: 0 });
  const realmKey = `${domain === 'expert' ? 'hardcore' : 'softcore'}:standard`;
  const characterId = `${coord.slotId}:8800`;
  const hostSlot = { slotId: 'host_1', realm: domain === 'expert' ? 'hardcore' : 'softcore', seasonId: 'standard',
    difficulty: opts.difficulty ?? 'hell', hellTormentTier: opts.tier ?? 3, clearedDifficulties: ['normal', 'nightmare', 'hell'],
    _v41SlotId: coord.slotId, _v41CreatedLogicalMs: 8800 };
  const core = { slots: [hostSlot], realms: { [realmKey]: { pandemonium: api.normalizePandemoniumLedgerV42({
    keys: { terror: 10, hate: 10, destruction: 10 }, organs: { horn: 10, eye: 10, brain: 10 },
    despairSigils: 3, worldEventPct: 100, ...opts.ledger }) } }, itemsLedger: {}, activeSlotId: 'host_1' };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = { A: JSON.stringify({ ...core, bufferTag: 'A', savedAt: 100, checksumCrc32, schemaVersion: 4 }) };
  const io = { adapterKind: 'indexeddb', readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; } };
  const makeHost = (receipts) => api.createV4BackedPlatformStorageAdapter(io, { receipts });
  const host = makeHost(adapter);
  const cr = { ...core, lastCrc32: checksumCrc32, activeBufferTag: 'B', offlineAck: {}, unclaimedOfflineSeconds: 0,
    getStorageAdapter: () => host };
  async function cold() {
    const freshAdapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
    const restored = await api.tryRestoreRollingBuffersV4(makeHost(freshAdapter));
    assert.ok(restored.restored, restored.errorCode);
    const loaded = await freshAdapter.loadSlot(coord);
    assert.ok(loaded.envelope);
    return { envelope: loaded.envelope, host: restored.bundle,
      state: api.readRealmCharacterStateV42(restored.bundle.realms[realmKey], characterId),
      ledger: api.normalizePandemoniumLedgerV42(restored.bundle.realms[realmKey].pandemonium) };
  }
  async function restart() {
    const loaded = await cold();
    Object.assign(cr, { slots: loaded.host.slots, realms: loaded.host.realms, itemsLedger: loaded.host.itemsLedger,
      activeSlotId: loaded.host.activeSlotId, lastCrc32: loaded.host.checksumCrc32,
      activeBufferTag: loaded.host.bufferTag === 'A' ? 'B' : 'A' });
    return loaded;
  }
  const live = new api.V41LiveSession({ initialSession: api.sessionFromEnvelopeV41(env) });
  const world = live.getLiveWorld();
  const checkpoint = api.captureRealmCheckpointV42(world, { hero: { hp: world.hero.life, mana: world.hero.mana }, enemies: [] });
  const context = (runOrBatchId, sequence = 0) => ({ cr, adapter, coord, valid: () => true, runOrBatchId, sequence });
  const request = (realmKind, extra = {}) => ({ realmKind, atSafeWaveBoundary: true, hasPendingSettlement: false,
    checkpoint, playersCount: 1, ...extra });
  return { cr, adapter, coord, banks, host, io, realmKey, characterId, cold, restart, context, request };
}

export function killedCheckpoint(api, encounter) {
  const cp = api.cloneRealmDataV42(encounter.checkpoint);
  cp.world.frame += 25;
  cp.world.enemies.forEach((e) => { e.life = 0; e.deathSettled = true; });
  cp.combat.enemies.forEach((e) => { e.hp = 0; });
  return cp;
}

export async function winRealmWave(api, f, run, sequence) {
  const current = await f.cold();
  const e = current.state.encounter;
  await api.prepareRealmWaveClearV42(f.context(run, sequence), killedCheckpoint(api, e), e.checkpointNumber);
  return api.commitRealmWaveClearV42(f.context(run, sequence + 1));
}
