// M01-04 diagnostic, not a green gate: report inconsistent cold reads without blessing them as expected behavior.
import assert from 'node:assert/strict';
import { api, createPairedFixture } from '../v42/material_economy_fixture.mjs';

async function run(mode) {
  const f = await createPairedFixture();
  const { cr, adapter, coord } = f;
  const sl = cr.slots[0];
  const fallback = mode.startsWith('fallback');
  Object.assign(sl, { xp: 0, battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_pit', waypointWaveNumber: 2, waypointCycleIndex: 1 });
  if (mode === 'ambiguous') cr.slots.push({ ...sl, slotId: 'slot_sc_2' });
  const core = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: sl.slotId };
  cr.lastCrc32 = api.crc32HexV4(JSON.stringify(core));
  f.banks.A = JSON.stringify({ ...core, checksumCrc32: cr.lastCrc32, bufferTag: 'A', savedAt: 100, schemaVersion: 4 });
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
  const ids = new Set();
  const read = adapter.readReceipt.bind(adapter);
  adapter.readReceipt = id => { ids.add(id); return read(id); };
  const apply = adapter.applyIntent.bind(adapter);
  let firstCut, receipt;
  adapter.applyIntent = async (intent, publish, valid) => {
    if (publish && mode === 'publish-conflict' && ids.size === 1) throw new Error('目标角色或版本已变化');
    const result = await apply(intent, publish, valid);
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
    api.dispatchOnlineWaveSettlementV42(cr, { getLiveWorld: () => world }, sl, plan, undefined, true);
    return plan;
  }
  const initial = await reopenTwice();
  if (mode === 'stale-crc') cr.lastCrc32 = 'stale';
  const plan = clear();
  if (mode === 'burst') clear();
  await api.waitForV41SettlementDrainV4();
  assert.equal(api.getV41SettlementFailureV4(), mode === 'fallback-no-role' ? 'PROBE_CAS_ABORT' : null);
  if (fallback || mode === 'ambiguous') assert.equal(await flush, mode !== 'fallback-no-host', api.getLastHostFlushErrorV4() ?? 'flush');
  const end = await reopenTwice();
  if (mode === 'lost-ack') {
    const replay = await api.commitOnlineWaveCrossStoreV42({ cr, adapter, v41, plan, valid: () => true,
      rollFromEnvelopeRng: true, runOrBatchId: receipt.runOrBatchId, sequence: receipt.sequence });
    assert.ok(replay.ok && replay.idempotentReplay);
    assert.deepEqual(await reopenTwice(), end);
  }
  const receipts = await Promise.all([...ids].map(async id => [id, (await read(id))?.status ?? 'absent']));
  const brief = s => [s.savedAt, s.xp, s.wave, s.rev, s.claim, s.wallet.gold];
  console.log(mode, JSON.stringify({ initial: brief(initial), cut: firstCut && brief(firstCut), end: brief(end), receipts }));
  const expected = { 'stale-crc': ['absent', 'committed'], 'publish-conflict': ['pending', 'committed'],
    burst: ['committed', 'committed'], ambiguous: [] };
  assert.deepEqual(receipts.map(([, status]) => status), fallback ? [] : expected[mode] ?? ['committed']);
  return { initial, end, firstCut };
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
const ok = await run('fallback');
assert.equal(ok.end.claim, once.claim);
assert.equal(ok.end.wave, once.wave);
const ambiguous = await run('ambiguous');
console.log('ambiguous mapping claim delta', ambiguous.end.claim - initial.claim);
const noHost = await run('fallback-no-host');
const noRole = await run('fallback-no-role');
assert.deepEqual(role(noHost.end), role(ok.end));
assert.deepEqual(role(noRole.end), role(initial));
for (const [label, state] of [['burst cut', firstCut], ['host rejected', noHost.end], ['role rejected', noRole.end]]) {
  const aligned = state.wave - initial.wave === state.claim - initial.claim && state.xp === once.xp * (state.claim - initial.claim);
  console.log(label, aligned ? 'ALIGNED' : 'DIVERGED');
}
