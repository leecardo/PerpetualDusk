// WAVE-01/02: compare each interrupted publication with a complete cold S0 or S1.
import assert from 'node:assert/strict';
import { api, createPairedFixture } from '../v42/material_economy_fixture.mjs';

async function setup(mode, matrix) {
  const full = mode === 'capacity';
  const f = await createPairedFixture({ prepareSession(session) {
    if (!matrix) return;
    let rng = session.runtime.rng;
    for (let i = 0; i < 6; i++) rng = api.drawUint32V4(rng, 'lootAndForge').streams;
    session.runtime = { ...session.runtime, rng };
    if (!full) return;
    const drop = api.planIntentV41(session, { kind: 'settle_wave_loot_v41', expectedRev: session.rev,
      claimId: 1, areaLevel: 60, goldGain: 0, rollEquipmentDrop: true }, api.FORMAL_CATALOG_V41);
    const [item] = drop.candidateSession.inventory;
    const copies = (length, prefix) => Array.from({ length }, (_, i) => ({ ...item, itemUid: `${prefix}_${i}` }));
    session.inventory = copies(48, 'bag');
    session.stash = copies(499, 'stash');
  } });
  const { cr, adapter, coord } = f;
  const sl = cr.slots[0];
  const fallback = mode.startsWith('fallback');
  Object.assign(sl, { xp: 0, battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_pit', waypointWaveNumber: 2, waypointCycleIndex: 1 });
  if (mode === 'ambiguous') cr.slots.push({ ...sl, slotId: 'slot_sc_2' });
  const core = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: sl.slotId };
  cr.lastCrc32 = api.crc32HexV4(JSON.stringify(core));
  f.banks.A = JSON.stringify({ ...core, checksumCrc32: cr.lastCrc32, bufferTag: 'A', savedAt: 100, schemaVersion: 4 });
  let epoch = 1;
  api.bindShellLeaseHooksV4({ captureWriteValidityCheck() {
    const owner = epoch;
    return () => epoch === owner;
  } });
  cr.syncDagToLegacyMapNodes = () => {};
  let flush;
  cr.getActiveSlot = () => sl;
  cr.getActiveRealmObj = () => cr.realms[f.realmKey];
  cr.captureLiveGameIntoActiveSlot = () => {};
  cr.syncLedgerScopesAndSave = () => { flush = api.runSerializedHostFlushV4(cr); };
  if (mode === 'fallback-no-host') f.io.writeRollingBankV4 = async () => false;
  const v41 = new api.V41LiveSession({ initialSession: f.session, catalog: api.FORMAL_CATALOG_V41, gateway: {
    loadEnvelope: () => adapter.loadSlot(coord),
    commitEnvelopeCas: (draft, expectedRev) => mode === 'fallback-no-role'
      ? { status: 'CRASH_ABORTED', errorCode: 'PROBE_CAS_ABORT' }
      : adapter.commitSlotCas(coord, draft, { expectedRev }),
  } });
  await v41.reloadFromGateway();
  api.clearV41SettlementFailureV4();
  api.clearLastHostFlushErrorV4();
  api.registerActiveV41SessionForHostV4(v41);
  api.registerActiveV41StorageAdapterForHostV4(fallback ? null : adapter);
  const world = { rng: v41.getSession().runtime.rng };
  return { f, v41, sl, core, world, epoch: () => epoch, transfer: () => epoch++, flush: () => flush };
}

function inject(mode, ctx) {
  const { f, sl, world } = ctx;
  const { cr, adapter } = f;
  const ids = new Set();
  const read = adapter.readReceipt.bind(adapter);
  adapter.readReceipt = id => { ids.add(id); return read(id); };
  const apply = adapter.applyIntent.bind(adapter);
  let firstCut, receipt;
  const switching = mode === 'switch' || mode === 'transfer';
  const mkDeferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };
  const blocked = mkDeferred();
  const resume = mkDeferred();
  let injecting = true;
  const save = f.host.saveRollingBuffer.bind(f.host);
  const load = f.host.loadRollingBufferDetailed.bind(f.host);
  f.host.saveRollingBuffer = async (...args) => {
    const ok = await save(...args);
    if (injecting && mode === 'staged' && ok) throw new Error('CUT_AFTER_STAGE');
    return ok;
  };
  f.host.loadRollingBufferDetailed = async tag => {
    if (injecting && (mode === 'unrestored' || (mode === 'readback' && tag === 'B' && f.banks.B))) return { status: 'READ_ERROR' };
    return load(tag);
  };
  adapter.applyIntent = async (intent, publish, valid) => {
    if (publish && mode === 'publish-conflict' && ids.size === 1) throw new Error('目标角色或版本已变化');
    const result = await apply(intent, publish, valid);
    if (!publish && injecting && mode === 'prepared') throw new Error('CUT_AFTER_PENDING');
    if (!publish && injecting && switching) {
      blocked.resolve();
      await resume.promise;
    }
    if (publish) {
      receipt = result;
      if (mode === 'burst' && !firstCut) firstCut = await reopenTwice();
      if (mode === 'lost-ack') throw new Error('PROBE_LOST_ACK');
    }
    return result;
  };
  async function reopenTwice() {
    const a = await f.coldSnapshot();
    assert.deepEqual(await f.coldSnapshot(), a);
    return a;
  }
  // Reproduce the driver's non-level-up waypoint branch at the dispatch boundary, without rendering or spawning.
  function clear() {
    const before = api.captureWaveProgressV45(sl);
    const draw = api.drawUint32V4(world.rng, 'lootAndForge');
    world.rng = draw.streams;
    const plan = api.planSingleWaveSettlementV42({ sourceKind: 'waypoint', waypointId: sl.activeWaypointId,
      difficulty: 'hell', tormentTier: 3, heroLevel: sl.level, zoneLevel: 85, dropLevel: 85, isTz: false,
      waveNumber: sl.waypointWaveNumber, cycleIndex: sl.waypointCycleIndex, isFinalWave: false, isBossWave: false,
      playersCount: 1, killedEliteCount: 2, killedBossCount: 0, killedBossId: null, rollByte: draw.value % 100 });
    assert.ok(plan.xpGain > 0);
    assert.equal(api.creditWaveXpV4(sl, plan.xpGain), false);
    sl.waypointWaveNumber = plan.nextWaypointWaveNumber;
    sl.waypointCycleIndex = plan.nextWaypointCycleIndex;
    sl.waveTicks = 120;
    api.dispatchOnlineWaveSettlementV42(cr, { getLiveWorld: () => world }, sl, plan, undefined, true, before);
    return plan;
  }
  return { ids, read, switching, blocked, resume, clear, reopenTwice, restore() {
    injecting = false;
    return { firstCut, receipt };
  } };
}

async function resumeAfterFull(ctx, clear, reopenTwice, end) {
  const { f, sl, v41 } = ctx;
  assert.equal(end.stash.length, 500);
  clear();
  await api.waitForV41SettlementDrainV4();
  assert.equal(await ctx.flush(), true);
  assert.equal(sl.currentNodeId, 'd0_camp');
  assert.equal(sl._manualCampHold, true);
  const camp = await reopenTwice();
  assert.deepEqual({ ...camp, savedAt: end.savedAt }, end);
  // Simulate one deliberate removal by CAS; inventory management itself is not under test.
  const current = v41.getSession();
  const stash = current.stash.filter(item => item.itemUid !== 'stash_0');
  const draft = api.toEnvelopeDraftV41({ ...current, stash }, current.rev + 1);
  const result = await f.adapter.commitSlotCas(f.coord, api.sealEnvelopeV41(draft), { expectedRev: current.rev });
  assert.equal(result.status, 'COMMITTED');
  await v41.reloadFromGateway();
  assert.equal(v41.getSession().stash.length, 499);
  Object.assign(sl, { battleTrackMode: 'waypoint', _manualCampHold: false });
  clear();
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.hasPendingOnlineWaveSettlementsV42(), false);
  assert.equal(api.getV41SettlementFailureV4(), null);
  const retry = await reopenTwice();
  assert.equal(retry.claim, end.claim + 1);
  assert.equal(retry.rev, end.rev + 2);
  assert.equal(retry.wave, end.wave + 1);
  const ids = new Set([...retry.inventory, ...retry.stash].map(item => item.itemUid));
  assert.equal(ids.size, retry.inventory.length + retry.stash.length);
  assert.ok(stash.every(item => ids.has(item.itemUid)) && !ids.has('stash_0'));
  return retry;
}

export async function run(mode, matrix = false) {
  const ctx = await setup(mode, matrix);
  const { f, v41, sl, core, world } = ctx;
  const { cr, adapter, coord } = f;
  const { switching, blocked, resume, ids, read, clear, reopenTwice, restore } = inject(mode, ctx);
  const fallback = mode.startsWith('fallback');
  const initial = await reopenTwice();
  if (mode === 'stale-crc') cr.lastCrc32 = 'stale';
  const plan = clear();
  if (mode === 'burst') clear();
  if (switching) {
    api.runPreDrainFlushHooksV43();
    await blocked.promise;
    clear();
    const other = await createPairedFixture({ domain: 'expert' });
    const untouched = await other.coldSnapshot();
    if (mode === 'switch') {
      cr.getActiveSlot = () => other.cr.slots[0];
      api.registerActiveV41SessionForHostV4(new api.V41LiveSession({ initialSession: other.session, catalog: api.FORMAL_CATALOG_V41 }));
      api.registerActiveV41StorageAdapterForHostV4(other.adapter);
    } else ctx.transfer();
    resume.resolve();
    await api.waitForV41SettlementDrainV4();
    assert.deepEqual(await other.coldSnapshot(), untouched);
    assert.deepEqual(await other.coldSnapshot(), untouched);
  }
  await api.waitForV41SettlementDrainV4();
  const errors = { ambiguous: 'HOST_SLOT_MAPPING_AMBIGUOUS', unrestored: 'HOST_NOT_RESTORED',
    prepared: 'CUT_AFTER_PENDING', staged: 'CUT_AFTER_STAGE', readback: '宿主暂存校验失败', switch: '宿主暂存失败', transfer: '宿主暂存失败' };
  assert.equal(api.getV41SettlementFailureV4(), errors[mode] ?? null);
  assert.equal(ctx.flush(), undefined, 'No independent host save');
  assert.equal(api.hasPendingOnlineWaveSettlementsV42(), false);
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
  const end = await reopenTwice();
  const { receipt, firstCut } = restore();
  const epoch = ctx.epoch();
  api.registerActiveV41SessionForHostV4(v41);
  api.registerActiveV41StorageAdapterForHostV4(adapter);
  cr.getActiveSlot = () => sl;
  let retry;
  if (mode === 'capacity') retry = await resumeAfterFull(ctx, clear, reopenTwice, end);
  if (matrix && (switching || mode === 'unrestored' || mode === 'ambiguous')) {
    assert.deepEqual(end, initial);
    assert.equal(sl.xp, initial.xp);
    if (mode === 'ambiguous') {
      cr.slots.pop();
      cr.lastCrc32 = api.crc32HexV4(JSON.stringify(core));
      f.banks.A = JSON.stringify({ ...core, checksumCrc32: cr.lastCrc32, bufferTag: 'A', savedAt: 100, schemaVersion: 4 });
    }
    api.clearV41SettlementFailureV4();
    await v41.reloadFromGateway();
    world.rng = v41.getSession().runtime.rng;
    clear();
    await api.waitForV41SettlementDrainV4();
    assert.equal(api.getV41SettlementFailureV4(), null);
    retry = await reopenTwice();
  }
  if (mode === 'lost-ack') {
    const reopened = new api.V41LiveSession({ initialSession: f.session, catalog: api.FORMAL_CATALOG_V41,
      gateway: { loadEnvelope: () => adapter.loadSlot(coord), commitEnvelopeCas: () => assert.fail('replay wrote role') } });
    await reopened.reloadFromGateway();
    const replay = await api.commitOnlineWaveCrossStoreV42({ cr, adapter, v41: reopened, plan, valid: () => true,
      rollFromEnvelopeRng: true, runOrBatchId: receipt.runOrBatchId, sequence: receipt.sequence });
    assert.ok(replay.ok && replay.idempotentReplay);
    assert.deepEqual(await reopenTwice(), end);
  }
  const receipts = await Promise.all([...ids].map(async id => [id, (await read(id))?.status ?? 'absent']));
  const brief = s => [s.savedAt, s.xp, s.wave, s.rev, s.claim, s.wallet.gold];
  console.log(mode, JSON.stringify({ seed: 4208, slot: coord.slotId, epoch, initial: brief(initial), cut: firstCut && brief(firstCut), end: brief(end), retry: retry && brief(retry), receipts }));
  const expected = { 'stale-crc': ['absent', 'committed'], 'publish-conflict': ['pending', 'committed'],
    capacity: ['committed', 'absent', 'committed'], burst: ['committed', 'committed'], ambiguous: retry ? ['committed'] : [], prepared: ['pending'], staged: ['pending'], readback: ['pending'] };
  assert.deepEqual(receipts.map(([, status]) => status), switching ? ['pending', 'committed'] : fallback ? [] : expected[mode] ?? ['committed']);
  api.bindShellLeaseHooksV4(null);
  return { initial, end, firstCut, retry };
}

const { initial, end: once } = await run('normal');
assert.equal(once.claim, initial.claim + 1);
assert.equal(once.wave, initial.wave + 1);
assert.ok(once.wallet.gold > initial.wallet.gold && once.xp > 0);
for (const mode of ['stale-crc', 'publish-conflict', 'lost-ack']) {
  const result = await run(mode);
  assert.deepEqual(result.end, once);
}
const { firstCut, end: twice } = await run('burst');
assert.equal(twice.claim, initial.claim + 2);
assert.equal(twice.wave, initial.wave + 2);
const role = ({ rev, claim, wallet, rng, inventory }) => ({ rev, claim, wallet, rng, inventory });
assert.deepEqual(role(firstCut), role(once));
assert.deepEqual(firstCut, once);
for (const mode of ['fallback', 'ambiguous', 'fallback-no-host', 'fallback-no-role']) {
  const result = await run(mode);
  assert.deepEqual(result.end, result.initial);
}
