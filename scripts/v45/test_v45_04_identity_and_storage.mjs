import assert from 'node:assert/strict';
import { api, MASTERY, createPairedFixture } from '../v42/material_economy_fixture.mjs';

function makeFreshSession(domain, slotId, heroName, seed, createdLogicalMs) {
  const base = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer', domain, slotId, heroName, seed, createdLogicalMs,
    build: {
      level: 90, normalMilestonesCleared: 15, primaryClassId: MASTERY.classId, primaryMasteryId: '4A',
      primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 50, dex: 30, vit: 80, ene: 20 }, activeSlotReplacements: [],
    },
  });
  return { ...base, difficulty: 'hell', wallet: { ...base.wallet, gold: 50000, arcaneDust: 400, worldstoneEmbers: 10 } };
}

function makeLiveSession(adapter, env) {
  return new api.V41LiveSession({
    initialSession: api.sessionFromEnvelopeV41(env),
    catalog: api.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: adapter.adapterKind,
      loadEnvelope: (accountId, domain, slotId) => adapter.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) => adapter.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev },
      ),
    },
  });
}

async function seedHeroOnAdapter(adapter, domain, slotId, heroName, seed, createdLogicalMs) {
  const coord = { accountId: 'local_pioneer', domain, slotId };
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(makeFreshSession(domain, slotId, heroName, seed, createdLogicalMs), 1));
  const res = await adapter.commitSlotCas(coord, env, { expectedRev: 0 });
  assert.equal(res.status, 'COMMITTED', res.errorCode);
  return { coord, env };
}

async function rollUntilInventoryHas(live, targetCount) {
  let guard = 0;
  while (live.getSession().inventory.length < targetCount && guard < 40) {
    guard += 1;
    const s = live.getSession();
    const res = await live.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: s.rev, claimId: s.claimWatermark + 1,
      areaLevel: 65, goldGain: 120, dustGain: 4, rollEquipmentDrop: true, rollMaterialDrop: false,
    });
    assert.equal(res.ok, true, res.errorCode);
  }
  assert.ok(live.getSession().inventory.length >= targetCount, `expected >=${targetCount} dropped items`);
}

function collectEnvelopeOwnedUids(env) {
  const out = [];
  for (const it of env.inventory ?? []) out.push(it.itemUid);
  for (const it of Object.values(env.equippedBySlot ?? {})) if (it) out.push(it.itemUid);
  for (const it of Object.values(env.mercEquippedBySlot ?? {})) if (it) out.push(it.itemUid);
  return out;
}

async function readRawIdbRecords(db) {
  const backend = db.createBackend();
  const raw = new Map();
  await backend.runRead(api.V41_IDB_STORE_NAME, (map) => {
    for (const [k, v] of map.entries()) raw.set(k, v);
  });
  return raw;
}

function activeBankJson(rec) {
  if (!rec || (rec.activeBank !== 'A' && rec.activeBank !== 'B')) return null;
  return rec.activeBank === 'A' ? rec.bankA : rec.bankB;
}

async function testConflictWritesAndLeaseGuard() {
  const fx = await createPairedFixture({ arcaneDust: 400 });
  const gate = new api.TabLeaseWriteGateV41();
  const owner1 = new api.TabLeaseOwnerScopeV41({ ownerId: 'own_1', tabId: 'tab_1' });
  owner1.setPhase('ACTIVE');
  gate.bindOwnerScope(owner1);
  const guardedV41 = api.createGuardedV41StorageAdapter(fx.adapter, gate);
  const guardedHostIo = api.createGuardedV4StorageAdapter(fx.io, gate);

  const loaded1 = await guardedV41.loadSlot(fx.coord);
  const live = makeLiveSession(guardedV41, loaded1.envelope);
  const first = await live.commitIntent({
    kind: 'settle_wave_loot_v41', expectedRev: 1, claimId: 1, areaLevel: 12, goldGain: 250, rollEquipmentDrop: false, rollMaterialDrop: false,
  });
  assert.equal(first.ok, true);
  const snapAfter1 = await fx.coldSnapshot();
  assert.equal(snapAfter1.rev, 2);
  assert.deepEqual(await fx.coldSnapshot(), snapAfter1);

  // Stale expectedRev CAS conflict write must be rejected with STALE_REV.
  const staleDraft = api.toEnvelopeDraftV41({ ...live.getSession(), wallet: { ...live.getSession().wallet, gold: 999999 } }, 2);
  const staleCas = await guardedV41.commitSlotCas(fx.coord, staleDraft, { expectedRev: 1 });
  assert.equal(staleCas.status, 'STALE_REV');
  assert.equal(staleCas.currentRev, 2);
  assert.deepEqual(await fx.coldSnapshot(), snapAfter1);

  // Revoked lease conflict write must block both V4.1 CAS and host rolling bank writes.
  owner1.revoke();
  const revokedCas = await guardedV41.commitSlotCas(fx.coord, api.toEnvelopeDraftV41(live.getSession(), 3), { expectedRev: 2 });
  assert.equal(revokedCas.status, 'LEASE_CONTENTION');
  assert.equal(await guardedHostIo.writeRollingBankV4('local_pioneer', 'B', fx.banks.A), false);
  assert.deepEqual(await fx.coldSnapshot(), snapAfter1);

  // New active owner takes over; stale hostRevision / expectedHash cross-store writes must fail, valid commit succeeds.
  const owner2 = new api.TabLeaseOwnerScopeV41({ ownerId: 'own_2', tabId: 'tab_2' });
  owner2.setPhase('ACTIVE');
  gate.bindOwnerScope(owner2);
  const curEnv = (await fx.adapter.loadSlot(fx.coord)).envelope;
  const badNext = api.sealEnvelopeV41(api.toEnvelopeDraftV41(api.sessionFromEnvelopeV41(curEnv), curEnv.rev + 1));
  const core = { slots: fx.cr.slots, realms: fx.cr.realms, itemsLedger: fx.cr.itemsLedger, activeSlotId: fx.cr.activeSlotId };
  const candHost = { ...core, bufferTag: 'B', savedAt: 101, checksumCrc32: api.crc32HexV4(JSON.stringify(core)), schemaVersion: 4 };
  await assert.rejects(
    api.commitCrossStoreV42(fx.host, guardedV41, candHost, badNext, curEnv.payloadSha256,
      { transactionId: 'tx_bad_host', characterId: `${fx.coord.slotId}:8800`, runOrBatchId: 'm0202', phase: 'conflict', sequence: 1, hostRevision: 99 },
      () => owner2.isValid()),
    /宿主版本已变化/,
  );
  await assert.rejects(
    api.commitCrossStoreV42(fx.host, guardedV41, candHost, badNext, '0'.repeat(64),
      { transactionId: 'tx_bad_hash', characterId: `${fx.coord.slotId}:8800`, runOrBatchId: 'm0202', phase: 'conflict', sequence: 2, hostRevision: 100 },
      () => owner2.isValid()),
    /目标角色或版本已变化/,
  );
  assert.deepEqual(await fx.coldSnapshot(), snapAfter1);

  const okTx = await api.commitSingleKeyCraftV42({
    cr: fx.cr, adapter: guardedV41, coord: fx.coord, keyId: 'terror', runOrBatchId: 'm0202-ok', sequence: 1, valid: () => owner2.isValid(),
  });
  assert.equal(okTx.receipt.status, 'committed');
  const snapAfter2 = await fx.coldSnapshot();
  assert.equal(snapAfter2.rev, 3);
  assert.equal(snapAfter2.ledger.keys.terror, 1);
  assert.deepEqual(await fx.coldSnapshot(), snapAfter2);
}

async function testSwitchStaleReturnAndRebuiltSlotIdentity() {
  const fx = await createPairedFixture({ arcaneDust: 400 });
  const slotB = {
    ...fx.cr.slots[0], slotId: 'slot_sc_2', heroName: '切角新先驱',
    _v41SlotId: 'v41_normal_slot_2', _v41CreatedLogicalMs: 9900,
  };
  fx.cr.slots = [...fx.cr.slots, slotB];
  const core2 = { slots: fx.cr.slots, realms: fx.cr.realms, itemsLedger: fx.cr.itemsLedger, activeSlotId: 'slot_sc_1' };
  fx.cr.lastCrc32 = api.crc32HexV4(JSON.stringify(core2));
  fx.banks.A = JSON.stringify({ ...core2, bufferTag: 'A', savedAt: 100, checksumCrc32: fx.cr.lastCrc32, schemaVersion: 4 });
  const { coord: coordB, env: envB } = await seedHeroOnAdapter(fx.adapter, 'normal', 'v41_normal_slot_2', '切角新先驱', 5309, 9900);
  const envA = (await fx.adapter.loadSlot(fx.coord)).envelope;

  let releaseStaleA;
  const staleGate = new Promise((r) => { releaseStaleA = r; });
  const origCas = fx.adapter.commitSlotCas.bind(fx.adapter);
  const delayedAdapter = {
    ...fx.adapter,
    adapterKind: fx.adapter.adapterKind,
    loadSlot: (c) => fx.adapter.loadSlot(c),
    async commitSlotCas(c, draft, opts) {
      if (c.slotId === fx.coord.slotId) await staleGate;
      return origCas(c, draft, opts);
    },
  };
  const liveA = makeLiveSession(delayedAdapter, envA);
  const liveB = makeLiveSession(fx.adapter, envB);
  api.registerActiveV41SessionForHostV4(liveA);
  api.registerActiveV41StorageAdapterForHostV4(fx.adapter);

  // Start async write on Hero A, switch active host & V41 session to Hero B before A finishes.
  const pendingA = liveA.commitIntent({
    kind: 'settle_wave_loot_v41', expectedRev: 1, claimId: 1, areaLevel: 12, goldGain: 777, rollEquipmentDrop: false, rollMaterialDrop: false,
  });
  fx.cr.activeSlotId = 'slot_sc_2';
  api.registerActiveV41SessionForHostV4(liveB);
  const txB = await api.commitSingleKeyCraftV42({
    cr: fx.cr, adapter: fx.adapter, coord: coordB, keyId: 'hate', runOrBatchId: 'm0202-b', sequence: 1, valid: () => true,
  });
  assert.equal(txB.receipt.status, 'committed');
  releaseStaleA();
  await pendingA;

  // Hero B must remain active (both in memory and on disk) and completely unaffected by Hero A's late return.
  assert.equal(api.getRegisteredV41SessionForHostV4(), liveB);
  assert.equal(fx.cr.activeSlotId, 'slot_sc_2');
  const hostAfterSwitch1 = await api.tryRestoreRollingBuffersV4(fx.host);
  const hostAfterSwitch2 = await api.tryRestoreRollingBuffersV4(fx.host);
  assert.equal(hostAfterSwitch1.restored, true);
  assert.equal(hostAfterSwitch1.bundle.activeSlotId, 'slot_sc_2');
  assert.deepEqual(hostAfterSwitch1.bundle, hostAfterSwitch2.bundle);
  const coldB1 = await fx.adapter.loadSlot(coordB);
  const coldB2 = await fx.adapter.loadSlot(coordB);
  assert.deepEqual(coldB1.envelope, coldB2.envelope);
  assert.equal(coldB1.envelope.rev, 2);
  assert.equal(coldB1.envelope.wallet.arcaneDust, 250);
  assert.equal(coldB1.envelope.wallet.gold, 50000);

  // Delete & rebuild same slot with new createdLogicalMs: stale host createdLogicalMs must be rejected.
  await fx.adapter.deleteSlot(fx.coord);
  await seedHeroOnAdapter(fx.adapter, 'normal', fx.coord.slotId, '同槽重建先驱', 7777, 12000);
  await assert.rejects(
    api.commitSingleKeyCraftV42({
      cr: fx.cr, adapter: fx.adapter, coord: fx.coord, keyId: 'destruction', runOrBatchId: 'm0202-stale-ms', sequence: 1, valid: () => true,
    }),
    /角色身份标记不匹配/,
  );
  const rebuiltCheck = await fx.adapter.loadSlot(fx.coord);
  assert.equal(rebuiltCheck.envelope.rev, 1);
  assert.equal(rebuiltCheck.envelope.heroMeta.createdLogicalMs, 12000);
}

async function testSameDomainVaultCrossDomainIsolationAndUidUniqueness() {
  const db = api.createSimulatedIdbHostV41();
  const makeAdapter = () => new api.IndexedDbV41StorageAdapter(db.createBackend());
  const ad1 = makeAdapter();
  const { coord: coordA, env: envA } = await seedHeroOnAdapter(ad1, 'normal', 'v41_normal_slot_1', '普通先驱甲', 4208, 8800);
  const { coord: coordB } = await seedHeroOnAdapter(ad1, 'normal', 'v41_normal_slot_2', '普通先驱乙', 5309, 9900);
  const { coord: coordE, env: envE } = await seedHeroOnAdapter(ad1, 'expert', 'v41_expert_slot_1', '专家先驱丙', 6410, 10100);

  const liveA = makeLiveSession(ad1, envA);
  await rollUntilInventoryHas(liveA, 2);
  const [uidA1, uidA2] = liveA.getSession().inventory.map((x) => x.itemUid);
  assert.notEqual(uidA1, uidA2);
  assert.equal((await liveA.commitIntent({ kind: 'deposit_stash_v41', expectedRev: liveA.getSession().rev, itemUids: [uidA1] })).ok, true);

  const liveE = makeLiveSession(ad1, envE);
  await rollUntilInventoryHas(liveE, 1);
  const [uidE1] = liveE.getSession().inventory.map((x) => x.itemUid);
  assert.equal((await liveE.commitIntent({ kind: 'deposit_stash_v41', expectedRev: liveE.getSession().rev, itemUids: [uidE1] })).ok, true);

  // Two cold reads: verify raw vault keys + raw slot slimming + hydrated views.
  const raw1 = await readRawIdbRecords(db);
  const normVault1 = api.parseAndVerifyDomainVaultJsonV43(activeBankJson(raw1.get(api.formatDomainVaultKeyV43(coordA))), coordA);
  const expVault1 = api.parseAndVerifyDomainVaultJsonV43(activeBankJson(raw1.get(api.formatDomainVaultKeyV43(coordE))), coordE);
  assert.equal(normVault1.ok, true);
  assert.equal(expVault1.ok, true);
  assert.deepEqual(normVault1.vault.stash.map((x) => x.itemUid), [uidA1]);
  assert.deepEqual(expVault1.vault.stash.map((x) => x.itemUid), [uidE1]);
  const rawSlotA = JSON.parse(activeBankJson(raw1.get(api.formatSlotStorageKeyV41(coordA))));
  assert.equal(rawSlotA.stash, undefined, 'raw slot record must store vault pointer instead of inline stash');
  assert.equal(rawSlotA.vaultSha256, normVault1.vault.itemsSha256);

  const ad2 = makeAdapter();
  const coldB = await ad2.loadSlot(coordB);
  assert.deepEqual((coldB.envelope.stash ?? []).map((x) => x.itemUid), [uidA1]);
  assert.deepEqual((await makeAdapter().loadSlot(coordE)).envelope.stash.map((x) => x.itemUid), [uidE1]);

  // Hero B withdraws uidA1, rolls uidB1, cold-reopens & rolls uidB2; Hero A cold-reopens & rolls uidA3.
  const liveB = makeLiveSession(ad2, coldB.envelope);
  assert.equal((await liveB.commitIntent({ kind: 'withdraw_stash_v41', expectedRev: liveB.getSession().rev, itemUid: uidA1 })).ok, true);
  await rollUntilInventoryHas(liveB, 2);
  const seqB1 = liveB.getSession().itemSequence;
  const liveBReopen = makeLiveSession(makeAdapter(), (await makeAdapter().loadSlot(coordB)).envelope);
  assert.ok(liveBReopen.getSession().itemSequence >= seqB1);
  await rollUntilInventoryHas(liveBReopen, 3);
  const [b0, b1] = liveBReopen.getSession().inventory.map((x) => x.itemUid);
  assert.equal((await liveBReopen.commitIntent({ kind: 'deposit_stash_v41', expectedRev: liveBReopen.getSession().rev, itemUids: [b0, b1] })).ok, true);

  const liveAReopen = makeLiveSession(makeAdapter(), (await makeAdapter().loadSlot(coordA)).envelope);
  assert.deepEqual(liveAReopen.getSession().inventory.map((x) => x.itemUid), [uidA2]);
  await rollUntilInventoryHas(liveAReopen, 2);

  // Two cold reads: verify global UID uniqueness across raw records AND hydrated views.
  const rawFinal = await readRawIdbRecords(db);
  const rawEnvs = [coordA, coordB, coordE].map((c) => JSON.parse(activeBankJson(rawFinal.get(api.formatSlotStorageKeyV41(c)))));
  const rawNormV = api.parseAndVerifyDomainVaultJsonV43(activeBankJson(rawFinal.get(api.formatDomainVaultKeyV43(coordA))), coordA).vault;
  const rawExpV = api.parseAndVerifyDomainVaultJsonV43(activeBankJson(rawFinal.get(api.formatDomainVaultKeyV43(coordE))), coordE).vault;
  const allRawUids = [
    ...rawEnvs.flatMap(collectEnvelopeOwnedUids),
    ...rawNormV.stash.map((x) => x.itemUid),
    ...rawExpV.stash.map((x) => x.itemUid),
  ];
  assert.equal(allRawUids.length, 6, `expected 6 distinct items across slots+vaults, got ${JSON.stringify(allRawUids)}`);
  assert.equal(new Set(allRawUids).size, allRawUids.length, `duplicate raw UID detected: ${JSON.stringify(allRawUids)}`);

  for (const c of [coordA, coordB, coordE]) {
    const r1 = (await makeAdapter().loadSlot(c)).envelope;
    const r2 = (await makeAdapter().loadSlot(c)).envelope;
    assert.deepEqual(r1, r2);
    const viewUids = [...collectEnvelopeOwnedUids(r1), ...(r1.stash ?? []).map((x) => x.itemUid)];
    assert.equal(new Set(viewUids).size, viewUids.length, `duplicate hydrated UID on ${c.slotId}`);
  }
  assert.deepEqual((await makeAdapter().loadSlot(coordE)).envelope.stash.map((x) => x.itemUid), [uidE1]);
}

async function testVaultAndSlotCorruptionAndBackupRecovery() {
  const db = api.createSimulatedIdbHostV41();
  const makeAdapter = () => new api.IndexedDbV41StorageAdapter(db.createBackend());
  const ad = makeAdapter();
  const { coord, env } = await seedHeroOnAdapter(ad, 'normal', 'v41_normal_slot_1', '恢复验证先驱', 4208, 8800);
  const live = makeLiveSession(ad, env);
  await rollUntilInventoryHas(live, 2);
  const [u1, u2] = live.getSession().inventory.map((x) => x.itemUid);
  assert.equal((await live.commitIntent({ kind: 'deposit_stash_v41', expectedRev: live.getSession().rev, itemUids: [u1] })).ok, true);
  assert.equal((await live.commitIntent({ kind: 'deposit_stash_v41', expectedRev: live.getSession().rev, itemUids: [u2] })).ok, true);
  const prevSlotRev = live.getSession().rev - 1;

  // Tamper active bank of slot -> READONLY_RECOVERY & CAS blocked -> restoreVerifiedBackup recovers previous bank.
  const slotKey = api.formatSlotStorageKeyV41(coord);
  await db.createBackend().runReadWrite(api.V41_IDB_STORE_NAME, (map) => {
    const rec = map.get(slotKey);
    map.set(slotKey, { ...rec, [rec.activeBank === 'A' ? 'bankA' : 'bankB']: '{"broken":true' });
  });
  assert.equal((await makeAdapter().loadSlot(coord)).status, 'READONLY_RECOVERY');
  const blockedSlotCas = await makeAdapter().commitSlotCas(coord, api.toEnvelopeDraftV41(live.getSession(), live.getSession().rev + 1), { expectedRev: live.getSession().rev });
  assert.equal(blockedSlotCas.status, 'READONLY_RECOVERY_BLOCKED');
  const slotRestored = await makeAdapter().restoreVerifiedBackup(coord);
  assert.equal(slotRestored.status, 'OK');
  assert.equal(slotRestored.envelope.rev, prevSlotRev);
  const slotCold1 = await makeAdapter().loadSlot(coord);
  assert.deepEqual(slotCold1.envelope, (await makeAdapter().loadSlot(coord)).envelope);

  // Tamper active bank of shared domain vault -> VAULT_ITEMS_HASH_TAMPERED & CAS blocked -> restoreVerifiedBackup recovers vault backup.
  const vaultKey = api.formatDomainVaultKeyV43(coord);
  await db.createBackend().runReadWrite(api.V41_IDB_STORE_NAME, (map) => {
    const rec = map.get(vaultKey);
    const field = rec.activeBank === 'A' ? 'bankA' : 'bankB';
    const parsed = JSON.parse(rec[field]);
    parsed.stash = [{ ...parsed.stash[0], itemLevel: 999 }];
    map.set(vaultKey, { ...rec, [field]: JSON.stringify(parsed) });
  });
  const tamperedLoad = await makeAdapter().loadSlot(coord);
  assert.equal(tamperedLoad.status, 'READONLY_RECOVERY');
  assert.equal(tamperedLoad.errorCode, 'VAULT_ITEMS_HASH_TAMPERED');
  const blockedVaultCas = await makeAdapter().commitSlotCas(coord, api.toEnvelopeDraftV41(api.sessionFromEnvelopeV41(slotRestored.envelope), prevSlotRev + 1), { expectedRev: prevSlotRev });
  assert.equal(blockedVaultCas.status, 'READONLY_RECOVERY_BLOCKED');
  const vaultRestored = await makeAdapter().restoreVerifiedBackup(coord);
  assert.equal(vaultRestored.status, 'OK');
  assert.deepEqual((vaultRestored.envelope.stash ?? []).map((x) => x.itemUid), [u1]);
  const vCold1 = (await makeAdapter().loadSlot(coord)).envelope;
  assert.deepEqual(vCold1, (await makeAdapter().loadSlot(coord)).envelope);
  assert.deepEqual((vCold1.stash ?? []).map((x) => x.itemUid), [u1]);
}

async function testReceiptAnomalyAndCrossStoreRecovery() {
  const fx = await createPairedFixture({ arcaneDust: 400 });
  const s0 = await fx.coldSnapshot();
  const origApply = fx.adapter.applyIntent.bind(fx.adapter);
  let stagedTxId = null;
  fx.adapter.applyIntent = async (intent, publish, valid) => {
    if (publish) {
      stagedTxId = intent.receipt.transactionId;
      throw new Error('INJECTED_PUBLISH_FAILURE');
    }
    return origApply(intent, publish, valid);
  };
  await assert.rejects(
    api.commitSingleKeyCraftV42({
      cr: fx.cr, adapter: fx.adapter, coord: fx.coord, keyId: 'terror', runOrBatchId: 'm0202-rcpt', sequence: 1, valid: () => true,
    }),
    /INJECTED_PUBLISH_FAILURE/,
  );
  fx.adapter.applyIntent = origApply;
  assert.ok(stagedTxId && fx.banks.B, 'staged host buffer B and pending receipt must exist');

  // 1. Pending receipt: host restore ignores staged B and returns S0.
  assert.deepEqual(await fx.coldSnapshot(), s0);
  assert.deepEqual(await fx.coldSnapshot(), s0);

  // 2. Tampered receipt payloadHash & missing receipt: resolveHostV42 rejects, rolling restore fails closed (CROSS_STORE_RECOVERY_FAILED).
  const stagedObj = JSON.parse(fx.banks.B);
  const tamperedAdapter = {
    ...fx.adapter,
    readReceipt: async (id) => ({ ...(await fx.adapter.readReceipt(id)), payloadHash: 'f'.repeat(64) }),
  };
  await assert.rejects(api.resolveHostV42(stagedObj, tamperedAdapter), /跨库回执不匹配/);
  const blockedTampered = await api.tryRestoreRollingBuffersV4(
    api.createV4BackedPlatformStorageAdapter(fx.io, { receipts: tamperedAdapter }),
  );
  assert.deepEqual(blockedTampered, { restored: false, status: 'READ_ERROR', errorCode: 'CROSS_STORE_RECOVERY_FAILED' });

  const missingAdapter = { ...fx.adapter, readReceipt: async () => null };
  await assert.rejects(api.resolveHostV42(stagedObj, missingAdapter), /跨库回执不匹配/);
  const blockedMissing = await api.tryRestoreRollingBuffersV4(
    api.createV4BackedPlatformStorageAdapter(fx.io, { receipts: missingAdapter }),
  );
  assert.deepEqual(blockedMissing, { restored: false, status: 'READ_ERROR', errorCode: 'CROSS_STORE_RECOVERY_FAILED' });
  // Once receipt store is reachable and intact again, rolling restore cleanly recovers S0.
  assert.deepEqual(await fx.coldSnapshot(), s0);

  // 3. Valid recovery commit to S1, followed by same-transactionId different-payload conflict rejection.
  const ok = await api.commitSingleKeyCraftV42({
    cr: fx.cr, adapter: fx.adapter, coord: fx.coord, keyId: 'terror', runOrBatchId: 'm0202-rcpt', sequence: 2, valid: () => true,
  });
  assert.equal(ok.receipt.status, 'committed');
  const s1 = await fx.coldSnapshot();
  assert.equal(s1.rev, s0.rev + 1);
  assert.equal(s1.ledger.keys.terror, 1);
  await assert.rejects(
    api.commitSingleKeyCraftV42({
      cr: fx.cr, adapter: fx.adapter, coord: fx.coord, keyId: 'hate', runOrBatchId: 'm0202-rcpt', sequence: 2, valid: () => true,
    }),
    /事务 ID 载荷冲突/,
  );
  assert.deepEqual(await fx.coldSnapshot(), s1);
  assert.deepEqual(await fx.coldSnapshot(), s1);
}

await testConflictWritesAndLeaseGuard();
await testSwitchStaleReturnAndRebuiltSlotIdentity();
await testSameDomainVaultCrossDomainIsolationAndUidUniqueness();
await testVaultAndSlotCorruptionAndBackupRecovery();
await testReceiptAnomalyAndCrossStoreRecovery();
console.log('PASS M02-02 V45-04: conflict writes, switch isolation, domain vault sharing/isolation, raw+view UID uniqueness, corruption & receipt recovery');
