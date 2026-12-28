#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.21) · Comprehensive Item Conservation & Multi-Store Concurrency Regression Gate
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildTestBundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-21-'));
  try {
    const outfile = path.join(tmp, 'v43_21_bundle.cjs');
    fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node',
      bundle: true,
      outfile,
      alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: ROOT,
        contents: `
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
          export * from './src/core-sim/v4/hostSession/offlineTransactionV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
          export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/index';
          export * from './src/storage-adapter/v41/crossStoreV42';
          export * from './src/storage-adapter/v41/bundleArchiveV42';
          export * from './src/releaseVersion';
        `,
      },
    });
    return createRequire(import.meta.url)(outfile);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function makeGatewayForAdapter(adapter) {
  return {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (accountId, domain, slotId) => adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft, expectedRev) =>
      adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
  };
}

function mkWarriorBuild(level = 85) {
  return {
    level, normalMilestonesCleared: 15, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
    primaryPoints: { P: 15, Q: 10, T: 10, U: 5 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 140, dex: 120, vit: 100, ene: 40 }, activeSlotReplacements: [],
  };
}

function mkPlainItem(api, uid, baseId) {
  const b = api.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(b, `Missing baseId ${baseId}`);
  return {
    itemUid: uid, baseId: b.baseId, tier: b.tier, rarity: 'normal', itemLevel: Math.max(1, b.reqLevel),
    maxSockets: b.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: b.initialFpMin, maxInitialFp: b.initialFpMin, corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 10, dropSalvageDust: 1,
  };
}

function collectOwnedEquipmentUids(session) {
  const out = [];
  for (const it of Object.values(session.equippedBySlot)) if (it) out.push(it.itemUid);
  for (const it of Object.values(session.mercEquippedBySlot)) if (it) out.push(it.itemUid);
  for (const it of session.inventory) out.push(it.itemUid);
  for (const it of session.stash ?? []) out.push(it.itemUid);
  return out;
}

function makeWavePlan(api, rollByte = 85) {
  return api.planSingleWaveSettlementV42({
    sourceKind: 'waypoint', waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 1,
    heroLevel: 85, zoneLevel: 85, dropLevel: 85, isTz: false, waveNumber: 1, cycleIndex: 1,
    isFinalWave: false, isBossWave: false, playersCount: 1, killedEliteCount: 1,
    killedBossCount: 0, killedBossId: null, rollByte,
  });
}

function makeHostSlotFixture(slotId, heroName, v41SlotId, createdLogicalMs) {
  return {
    slotId, heroName, realm: 'softcore', seasonId: 'standard', primaryMastery: 'zealot_penitent',
    level: 85, difficulty: 'hell', hellTormentTier: 1, clearedDifficulties: ['normal', 'nightmare', 'hell'],
    battleTrackMode: 'waypoint', currentNodeId: 'wp_a1_pit', waveTicks: 90,
    _v41SlotId: v41SlotId, _v41CreatedLogicalMs: createdLogicalMs,
  };
}

async function createTwoSlotCrossStoreWorld(api) {
  const db = api.createSimulatedIdbHostV41();
  const adapter = new api.IndexedDbV41StorageAdapter(db.createBackend());
  const coordA = { accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const coordB = { accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_2' };
  const jewel0 = { jewelUid: 'v43_21_jewel_1', rarity: 'rare', label: '绯红星辰宝珠', reqLevel: 12, payload: { flatMaxLife: 24 } };
  const relic0 = api.instantiateSunderRelicV41('fire', 'v43_21_relic_fire');

  const baseA = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: coordA.slotId,
    heroName: '血誓先驱甲', seed: 432101, createdLogicalMs: 92101, build: mkWarriorBuild(),
  });
  const sessA = {
    ...baseA, difficulty: 'hell', progression: { nightmareCleared: true, hellCleared: true, tormentCleared: false },
    relicSatchel: { ...baseA.relicSatchel, unlockedCapacity: 9 },
    wallet: {
      gold: 250000, arcaneDust: 8000, forgeShards: 400, worldstoneEmbers: 40,
      runes: { R01: 4, R02: 4, R08: 3 }, gems: { gem_ruby_g1: 5, gem_ruby_g4: 3 }, jewels: [jewel0], relics: [relic0],
    },
  };
  const baseB = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain: 'normal', slotId: coordB.slotId,
    heroName: '血誓先驱乙', seed: 432102, createdLogicalMs: 92102, build: mkWarriorBuild(),
  });
  const sessB = {
    ...baseB, difficulty: 'hell', progression: { nightmareCleared: true, hellCleared: true, tormentCleared: false },
    wallet: { gold: 120000, arcaneDust: 2000, forgeShards: 100, worldstoneEmbers: 10, runes: {}, gems: {}, jewels: [] },
  };
  await adapter.commitSlotCas(coordA, api.toEnvelopeDraftV41(sessA, 1), { expectedRev: 0 });
  await adapter.commitSlotCas(coordB, api.toEnvelopeDraftV41(sessB, 1), { expectedRev: 0 });

  const slotA = makeHostSlotFixture('slot_sc_a', '血誓先驱甲', coordA.slotId, 92101);
  const slotB = makeHostSlotFixture('slot_sc_b', '血誓先驱乙', coordB.slotId, 92102);
  const core = {
    slots: [slotA, slotB],
    realms: { 'softcore:standard': { pandemonium: api.normalizePandemoniumLedgerV42(undefined) } },
    itemsLedger: {}, activeSlotId: slotA.slotId,
  };
  const checksumCrc32 = api.crc32HexV4(JSON.stringify(core));
  const banks = {
    A: JSON.stringify({ ...core, v44CleanRosterMigrated: true, bufferTag: 'A', savedAt: 300, checksumCrc32, schemaVersion: 4, offlineAck: {}, unclaimedOfflineSeconds: 0 }),
  };
  const host = api.createV4BackedPlatformStorageAdapter({
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => banks[tag],
    writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; },
  }, { receipts: adapter });
  const cr = {
    ...JSON.parse(JSON.stringify(core)), lastCrc32: checksumCrc32, activeBufferTag: 'B', offlineAck: {}, unclaimedOfflineSeconds: 0,
    getStorageAdapter: () => host, getActiveSlot: () => cr.slots.find((s) => s.slotId === cr.activeSlotId),
    syncDagToLegacyMapNodes: () => {}, syncLedgerScopesAndSave: () => {},
  };
  const makeLive = async (coord) => {
    const loaded = await adapter.loadSlot(coord);
    assert.equal(loaded.status, 'OK');
    return new api.V41LiveSession({
      initialSession: api.sessionFromEnvelopeV41(loaded.envelope),
      catalog: api.FORMAL_CATALOG_V41, gateway: makeGatewayForAdapter(adapter),
    });
  };
  return { adapter, host, cr, coordA, coordB, slotA, slotB, makeLive, jewel0, relic0 };
}

async function testMultiCharEmptyVaultAndOverflowConservation(api) {
  const ctx = await createTwoSlotCrossStoreWorld(api);
  const liveA = await ctx.makeLive(ctx.coordA);
  await liveA.commitIntent({ kind: 'claim_starter_provision', expectedRev: liveA.getSession().rev });
  const movedUid = liveA.getSession().inventory[0].itemUid;

  const dep = await liveA.commitIntent({ kind: 'deposit_stash_v41', expectedRev: liveA.getSession().rev, itemUids: [movedUid] });
  assert.equal(dep.ok, true);
  assert.equal((liveA.getSession().stash ?? []).length, 1);

  const liveB = await ctx.makeLive(ctx.coordB);
  assert.equal((liveB.getSession().stash ?? []).length, 1);
  const wd = await liveB.commitIntent({ kind: 'withdraw_stash_v41', expectedRev: liveB.getSession().rev, itemUid: movedUid });
  assert.equal(wd.ok, true);
  assert.equal((liveB.getSession().stash ?? []).length, 0);

  await api.commitOfflineInvalidationV42(
    { cr: ctx.cr, adapter: ctx.adapter, coord: ctx.coordA, runOrBatchId: 'inv-stale-vault', sequence: 1, valid: () => true },
    'respec',
  );
  const keyRes = await api.commitSingleKeyCraftV42({
    cr: ctx.cr, adapter: ctx.adapter, coord: ctx.coordA,
    keyId: 'terror', runOrBatchId: 'craft-key-stale-vault', sequence: 2, valid: () => true,
  });
  assert.equal(keyRes.quote.eligible, true);
  assert.equal(ctx.cr.realms['softcore:standard'].pandemonium.keys.terror, 1);

  await liveA.reloadFromGateway();
  assert.equal((liveA.getSession().stash ?? []).length, 0);
  assert.equal(liveA.getSession().inventory.some((x) => x.itemUid === movedUid), false);

  const buyB = await liveB.commitIntent({
    kind: 'buy_vendor_base_v41', expectedRev: liveB.getSession().rev,
    baseId: 'v41_base_01_broadsword_norm', guaranteedOpenSockets: 2,
  });
  assert.equal(buyB.ok, true);
  const bNewUid = liveB.getSession().inventory.at(-1).itemUid;
  assert.notEqual(bNewUid, liveA.getSession().inventory[0]?.itemUid, 'Multi-character minted UIDs must be disjoint');
  assert.equal((await liveB.commitIntent({
    kind: 'deposit_stash_v41', expectedRev: liveB.getSession().rev, itemUids: [movedUid, bNewUid],
  })).ok, true);

  await liveA.reloadFromGateway();
  assert.equal((liveA.getSession().stash ?? []).length, 2);
  while (liveA.getSession().inventory.length < api.BAG_CAPACITY_V41) {
    const r = await liveA.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: liveA.getSession().rev,
      baseId: 'v41_base_22_boot_light_norm', guaranteedOpenSockets: 0,
    });
    assert.equal(r.ok, true);
  }
  const noSalvageFilter = { salvageWhite: false, salvageMagic: false, salvageRare: false, autoStashValuableBases: true, autoSortStash: true };
  const waveRes = await api.commitOnlineWaveCrossStoreV42({
    cr: ctx.cr, v41: liveA, adapter: ctx.adapter,
    plan: makeWavePlan(api, 0), rollFromEnvelopeRng: false, lootFilter: noSalvageFilter,
    sampleTicks: 90, mercenary: null, runOrBatchId: 'overflow-wave-1',
    sequence: liveA.getSession().claimWatermark + 1, valid: () => true,
  });
  assert.equal(waveRes.ok, true);
  const stashAfterWave = liveA.getSession().stash ?? [];
  assert.ok(stashAfterWave.length >= 3);
  assert.ok(stashAfterWave.some((x) => x.itemUid === movedUid) && stashAfterWave.some((x) => x.itemUid === bNewUid));

  await liveB.reloadFromGateway();
  assert.deepEqual((liveB.getSession().stash ?? []).map((x) => x.itemUid), stashAfterWave.map((x) => x.itemUid));
}

async function testConcurrentWaveDrainLockAndSalvageSafety(api) {
  const ctx = await createTwoSlotCrossStoreWorld(api);
  const liveA = await ctx.makeLive(ctx.coordA);
  api.registerActiveV41SessionForHostV4(liveA);
  api.registerActiveV41StorageAdapterForHostV4(ctx.adapter);

  await liveA.commitIntent({ kind: 'claim_starter_provision', expectedRev: liveA.getSession().rev });
  const preciousUid = liveA.getSession().inventory[0].itemUid;
  const fodderUid = liveA.getSession().inventory[1].itemUid;

  api.bindOnlineWaveFlushSchedulerV43((flush) => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) flush(); });
    return () => { cancelled = true; };
  });
  try {
    const fakeV4Sess = { getLiveWorld: () => ({ rng: liveA.getSession().runtime.rng }) };
    api.dispatchOnlineWaveSettlementV42(ctx.cr, fakeV4Sess, ctx.slotA, makeWavePlan(api, 85));
    assert.equal(api.hasPendingV41SettlementsV4(), true);

    if (api.hasPendingV41SettlementsV4()) await api.waitForV41SettlementDrainV4();
    const lockRes = await liveA.commitIntent({
      kind: 'toggle_lock_v41', expectedRev: liveA.getSession().rev, itemUid: preciousUid,
    });
    assert.equal(lockRes.ok, true);
    assert.equal(liveA.getSession().inventory.find((x) => x.itemUid === preciousUid)?.locked, true);

    const unlockedUids = liveA.getSession().inventory
      .filter((x) => !x.locked && x.sockets.every((s) => s.kind === 'empty'))
      .map((x) => x.itemUid);
    assert.ok(!unlockedUids.includes(preciousUid) && unlockedUids.includes(fodderUid));
    assert.equal((await liveA.commitIntent({
      kind: 'workshop_craft_v41', expectedRev: liveA.getSession().rev,
      craft: { craftId: 'W10', itemUids: unlockedUids, confirmDestroySocketed: false },
    })).ok, true);
    assert.ok(liveA.getSession().inventory.some((x) => x.itemUid === preciousUid));
  } finally {
    api.bindOnlineWaveFlushSchedulerV43(null);
  }
}

async function testHandSwapAndWorkshopSocketConservation(api) {
  const ctx = await createTwoSlotCrossStoreWorld(api);
  const live = await ctx.makeLive(ctx.coordA);
  const base2h = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'two_hand_sword' && b.tier === 'normal').baseId;
  const sword1h = mkPlainItem(api, 'v43_21_1h_sword', 'v41_base_01_broadsword_norm');
  const shield = mkPlainItem(api, 'v43_21_shield', 'v41_base_19_shield_light_norm');
  const sword2h = mkPlainItem(api, 'v43_21_2h_sword', base2h);
  const fillers = Array.from({ length: 46 }, (_, i) => mkPlainItem(api, `v43_21_fill_${i}`, 'v41_base_22_boot_light_norm'));

  live.injectInventoryItemForTownTest(sword1h);
  live.injectInventoryItemForTownTest(shield);
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: live.getSession().rev, itemUid: sword1h.itemUid, targetSlot: 'mainHand' })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: live.getSession().rev, itemUid: shield.itemUid, targetSlot: 'offHand' })).ok, true);

  for (const f of fillers) live.injectInventoryItemForTownTest(f);
  live.injectInventoryItemForTownTest(sword2h);
  const beforeUids = new Set(collectOwnedEquipmentUids(live.getSession()));
  const swap2h = await live.commitIntent({
    kind: 'equip_hero_item', smartSwap: true, expectedRev: live.getSession().rev, itemUid: sword2h.itemUid, targetSlot: 'mainHand',
  });
  assert.equal(swap2h.ok, true);
  assert.equal(live.getSession().inventory.length, 48);
  assert.equal(live.getSession().equippedBySlot.offHand, undefined);
  const afterUids = collectOwnedEquipmentUids(live.getSession());
  assert.equal(afterUids.length, beforeUids.size);
  assert.deepEqual(new Set(afterUids), beforeUids);

  const fullUnequip = await live.commitIntent({ kind: 'unequip_hero_slot', expectedRev: live.getSession().rev, slot: 'mainHand' });
  assert.equal(fullUnequip.ok, false);
  assert.equal(fullUnequip.errorCode, 'BAG_CAPACITY_FULL');
  assert.equal(live.getSession().equippedBySlot.mainHand?.itemUid, sword2h.itemUid);

  assert.equal((await live.commitIntent({ kind: 'deposit_stash_v41', expectedRev: live.getSession().rev, itemUids: fillers.slice(0, 10).map((x) => x.itemUid) })).ok, true);
  const gemsBefore = live.getSession().wallet.gems.gem_ruby_g4;
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: live.getSession().rev,
    craft: { craftId: 'W04', itemUid: sword2h.itemUid, mode: 'deterministic_target', targetSockets: 2 },
  })).ok, true);
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: live.getSession().rev,
    craft: { craftId: 'W05', itemUid: sword2h.itemUid, insert: { kind: 'gem', gemId: 'gem_ruby_g4' } },
  })).ok, true);
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: live.getSession().rev,
    craft: { craftId: 'W05', itemUid: sword2h.itemUid, insert: { kind: 'jewel', jewelUid: ctx.jewel0.jewelUid } },
  })).ok, true);
  assert.equal((await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: live.getSession().rev, craft: { craftId: 'W06', itemUid: sword2h.itemUid },
  })).ok, true);
  assert.equal(live.getSession().wallet.gems.gem_ruby_g4, gemsBefore);
  assert.equal(live.getSession().wallet.jewels.some((j) => j.jewelUid === ctx.jewel0.jewelUid), true);
  return { ctx, live };
}

async function testRelicArchiveAndVaultBackupRecovery(api, ctx, live) {
  assert.equal((await live.commitIntent({ kind: 'equip_relic', expectedRev: live.getSession().rev, relicUid: ctx.relic0.relicUid })).ok, true);
  assert.equal(live.getSession().relicSatchel.equippedRelics.length, 1);
  assert.equal((await live.commitIntent({ kind: 'unequip_relic', expectedRev: live.getSession().rev, relicUid: ctx.relic0.relicUid })).ok, true);
  assert.equal(live.getSession().wallet.relics?.[0]?.relicUid, ctx.relic0.relicUid);

  const expectedAllUids = new Set(collectOwnedEquipmentUids(live.getSession()));
  const archiveCode = await api.exportBundleArchiveV42(ctx.host, ctx.adapter, () => true);
  const cleanAdapter = new api.MemoryV41StorageAdapter();
  const emptyCore = { slots: [], realms: {}, itemsLedger: {}, activeSlotId: '' };
  const cleanBanks = {
    A: JSON.stringify({ ...emptyCore, v44CleanRosterMigrated: true, bufferTag: 'A', savedAt: 1, checksumCrc32: api.crc32HexV4(JSON.stringify(emptyCore)), schemaVersion: 4, offlineAck: {}, unclaimedOfflineSeconds: 0 }),
  };
  const cleanHost = api.createV4BackedPlatformStorageAdapter({
    adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => cleanBanks[tag],
    writeRollingBankV4: async (_, tag, raw) => { cleanBanks[tag] = raw; return true; },
  }, { receipts: cleanAdapter });
  await api.importBundleArchiveV42(cleanHost, cleanAdapter, archiveCode, () => true, () => true);
  const restoredA = await cleanAdapter.loadSlot(ctx.coordA);
  assert.equal(restoredA.status, 'OK');
  assert.deepEqual(new Set(collectOwnedEquipmentUids(api.sessionFromEnvelopeV41(restoredA.envelope))), expectedAllUids);

  const liveClean = new api.V41LiveSession({
    initialSession: api.sessionFromEnvelopeV41(restoredA.envelope),
    catalog: api.FORMAL_CATALOG_V41, gateway: makeGatewayForAdapter(cleanAdapter),
  });
  const extraDepUid = liveClean.getSession().inventory[0].itemUid;
  assert.equal((await liveClean.commitIntent({ kind: 'deposit_stash_v41', expectedRev: liveClean.getSession().rev, itemUids: [extraDepUid] })).ok, true);
  const activeVaultBank = cleanAdapter.inspectDomainVaultRecord(ctx.coordA).activeBank;
  cleanAdapter.tamperVaultBankForTest(ctx.coordA, activeVaultBank, '{"corrupted":true}');
  assert.equal((await cleanAdapter.loadSlot(ctx.coordA)).status, 'READONLY_RECOVERY');
  const recovered = await cleanAdapter.restoreVerifiedBackup(ctx.coordA);
  assert.equal(recovered.status, 'OK');
  assert.equal((recovered.envelope.stash ?? []).length, 10);
}

function testUiDrainGuardsPresent(api) {
  assert.match(api.APP_VERSION_RAW, /^4\.(3|4|5|6|7|8)\.0(\.\d+)?$/);
  const checks = [
    ['src/ui-shell/controllers/v41SanctuaryController.ts', 'drainActiveSessionAndWavesV43'],
    ['src/ui-shell/controllers/v41SanctuaryController.ts', 'origReload = live.reloadFromGateway.bind(live)'],
    ['src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts', 'waitForV41SettlementDrainV4'],
    ['src/ui-shell/controllers/v41MainWorkshopController.ts', 'waitForV41SettlementDrainV4'],
    ['src/ui-shell/controllers/v41InventoryP2Overlays.ts', 'waitForV41SettlementDrainV4'],
    ['src/storage-adapter/v41/domainVaultV43.ts', 'vaultSha256: _staleVaultSha'],
  ];
  for (const [rel, needle] of checks) {
    assert.ok(fs.readFileSync(path.join(ROOT, rel), 'utf8').includes(needle), `Expected ${rel} -> ${needle}`);
  }
}

const api = buildTestBundle();
await testMultiCharEmptyVaultAndOverflowConservation(api);
await testConcurrentWaveDrainLockAndSalvageSafety(api);
const { ctx, live } = await testHandSwapAndWorkshopSocketConservation(api);
await testRelicArchiveAndVaultBackupRecovery(api, ctx, live);
testUiDrainGuardsPresent(api);
console.log('[V4.3.0.21 Item Conservation & Multi-Store Concurrency Regression GREEN]');
