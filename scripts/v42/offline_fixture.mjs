import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pairedRealmFixture } from './realm_encounter_fixture.mjs';

export function compileOfflineApi() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-12-'));
  try {
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({ platform: 'node', bundle: true, outfile: join(tmp, 'api.cjs'),
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: { resolveDir: process.cwd(), contents: `
        export * from './src/core-sim/v4/hostSession/offlineTransactionV42';
        export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
        export * from './src/core-sim/v4/hostSession/offlinePlanV42';
        export * from './src/core-sim/v4/hostSession/offlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/offlineClaimV42';
        export * from './src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
        export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/contracts/offlineV42';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
      ` } });
    return createRequire(import.meta.url)(join(tmp, 'api.cjs'));
  } finally { rmSync(tmp, { recursive: true }); }
}

export function sampleInput(api, waypointId = api.WAYPOINT_HUNT_ZONES_V42[0].waypointId, waveNumber = 1, extra = {}) {
  const diff = extra.difficulty ?? 'hell';
  const tier = diff === 'hell' ? (extra.tormentTier ?? 3) : 0;
  const spawned = api.spawnWaypointWaveV42({ waypointId, waveNumber, difficulty: diff, tormentTier: tier,
    heroLevel: 90, tzUnlocked: true, activeTerrorAct: api.getWaypointByIdV42(waypointId).act,
    playersCount: 1, streams: api.createRngStreamsV4(4212) });
  const enemies = spawned.uiEnemies;
  return { sourceKind: 'waypoint', waypointId, difficulty: diff, tormentTier: tier, heroLevel: 90,
    zoneLevel: spawned.waveMeta.areaLevel, dropLevel: spawned.waveMeta.areaLevel, isTz: true,
    waveNumber, cycleIndex: 1, isFinalWave: waveNumber === 5, isBossWave: enemies.some(e => e.isBoss),
    playersCount: 1, killedEliteCount: enemies.filter(e => e.isElite && !e.isBoss).length,
    killedBossCount: enemies.filter(e => e.isBoss).length, killedBossId: enemies.find(e => e.isBoss)?.bossId ?? null,
    killedNamedMiCatalogIds: enemies.map(e => e.namedMiCatalogId).filter(Boolean), rollByte: 0, ...extra };
}

export async function qualifiedFixture(api, opts = {}) {
  const f = await pairedRealmFixture(api, { ...opts, ledger: { worldEventPct: 0, ...opts.ledger } });
  let env = (await f.cold()).envelope;
  const slot = f.cr.slots[0];
  Object.assign(slot, { level: 90, xp: 0, battleTrackMode: 'waypoint' });
  const fingerprint = api.offlineBuildFingerprintV42(env);
  const reqWaves = (opts.input?.difficulty ?? 'hell') === 'hell' ? 45 : 15;
  for (let i = 0; i < reqWaves; i++) {
    api.recordCommittedWaypointWaveV42(slot, { ticks: (i % 5 + 1) * 25,
      input: sampleInput(api, opts.waypointId, i % 5 + 1, opts.input) }, fingerprint, i + 1);
  }
  // Fixture setup is not a production sample write: start from an already qualified persisted character.
  env = api.sealEnvelopeV41({ ...env, rev: 2, claimWatermark: reqWaves });
  assert.equal((await f.adapter.commitSlotCas(f.coord, env, { expectedRev: 1 })).status, 'COMMITTED');
  const core = { slots: f.cr.slots, realms: f.cr.realms, itemsLedger: f.cr.itemsLedger, activeSlotId: f.cr.activeSlotId };
  const hash = api.crc32HexV4(JSON.stringify(core));
  f.banks.A = JSON.stringify({ ...core, bufferTag: 'A', savedAt: 101, checksumCrc32: hash, schemaVersion: 4,
    unclaimedOfflineSeconds: opts.seconds ?? 15 });
  Object.assign(f.cr, { lastCrc32: hash, activeBufferTag: 'B', unclaimedOfflineSeconds: opts.seconds ?? 15 });
  return f;
}

export async function freezeFixture(api, f, extra = {}) {
  return api.commitOfflinePlanV42(f.context('offline'), sampleInput(api, extra.waypointId, 4, extra.input),
    { seconds: extra.seconds ?? 15 });
}

export async function runAll(api, f) {
  let env = (await f.cold()).envelope;
  while (env.offlinePlan.done < env.offlinePlan.batches) {
    await api.commitOfflineWaveV42(f.context('offline', env.offlinePlan.waves ?? 0));
    env = (await f.cold()).envelope;
  }
  return f.cold();
}

export async function liveFor(api, f) {
  const env = (await f.cold()).envelope;
  return new api.V41LiveSession({ initialSession: api.sessionFromEnvelopeV41(env), gateway: {
    adapterKind: 'indexeddb', loadEnvelope: (accountId, domain, slotId) => f.adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) => f.adapter.commitSlotCas(f.coord, draft, { expectedRev }),
  } });
}
