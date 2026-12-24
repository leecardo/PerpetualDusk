/**
 * Isolated paired host + V4.1 cross-store test adapter for `auditLiveVsOfflineEconomy`.
 * Ensures all live online waves commit through the real atomic `commitOnlineWaveCrossStoreV42` path.
 */
export async function bindCrossStoreFixtureForLiveAudit(m, live) {
  const raw = live.v41.getSession();
  const eq = {};
  for (const [k, it] of Object.entries(raw.equippedBySlot)) {
    if (!it || k === 'ringL' || k === 'ringR') continue;
    eq[k] = Number.isFinite(it.itemLevel) ? it : { ...it, itemLevel: 55 };
  }
  const s0 = { ...raw, equippedBySlot: eq };
  const coord = { accountId: s0.accountId, domain: s0.domain, slotId: s0.slotId };
  const banks = { A: null, B: null };
  const v4Inner = {
    adapterKind: 'indexeddb',
    async loadSlot() { return { status: 'NOT_FOUND', mode: 'empty_init', envelope: null, recoverableBackupRev: null }; },
    async commitSlotCas() { return { status: 'CONFLICT' }; },
    async restoreVerifiedBackup() { return { status: 'NOT_FOUND', mode: 'empty_init', envelope: null, recoverableBackupRev: null }; },
    async freezeExpertPermadeath() { return { status: 'CONFLICT' }; },
    async exportWholeSaveJson() { return ''; },
    async importWholeSaveJson() { return { status: 'CONFLICT' }; },
    async readRollingBankV4(_a, tag) { return banks[tag]; },
    async writeRollingBankV4(_a, tag, rawJson) { banks[tag] = rawJson; return true; },
    async wipeRollingBanksV4() { banks.A = null; banks.B = null; return true; },
  };
  const v41Ad = new m.MemoryV41StorageAdapter();
  const hostAd = m.createV4BackedPlatformStorageAdapter(v4Inner, { accountId: s0.accountId, receipts: v41Ad });
  const cas = await v41Ad.commitSlotCas(coord, m.toEnvelopeDraftV41(s0, Math.max(1, s0.rev)), { expectedRev: 0 });
  if (cas.status !== 'COMMITTED') throw new Error(`Audit seed CAS failed: ${cas.status} (${cas.errorCode ?? ''})`);
  live.slot._v41SlotId = s0.slotId;
  live.slot._v41CreatedLogicalMs = s0.heroMeta.createdLogicalMs;
  live.slot.realm = s0.domain === 'expert' ? 'hardcore' : 'softcore';
  live.slot.seasonId = 'standard';
  const realms = { [`${live.slot.realm}:standard`]: { pandemonium: {} } };
  const payload = { slots: [structuredClone(live.slot)], realms, itemsLedger: {}, activeSlotId: live.slot.slotId };
  const checksumCrc32 = m.crc32HexV4(JSON.stringify(payload));
  await hostAd.saveRollingBuffer('A', { ...payload, bufferTag: 'A', checksumCrc32, savedAt: 100, schemaVersion: 4 });
  Object.assign(live.chronicle, {
    slots: [live.slot], realms, itemsLedger: {}, activeSlotId: live.slot.slotId,
    activeBufferTag: 'B', lastCrc32: checksumCrc32,
    getStorageAdapter: () => hostAd,
    captureLiveGameIntoActiveSlot() {},
    getActiveRealmObj() { return realms[`${live.slot.realm}:standard`]; },
  });
  const loaded = await v41Ad.loadSlot(coord);
  const boundV41 = new m.V41LiveSession({
    initialSession: m.sessionFromEnvelopeV41(loaded.envelope),
    catalog: m.FORMAL_CATALOG_V41,
    gateway: {
      loadEnvelope: (a, d, s) => v41Ad.loadSlot({ accountId: a, domain: d, slotId: s }),
      commitEnvelopeCas: (dr, exp) => v41Ad.commitSlotCas({ accountId: dr.accountId, domain: dr.domain, slotId: dr.slotId }, dr, { expectedRev: exp }),
    },
  });
  m.registerActiveV41StorageAdapterForHostV4(v41Ad);
  m.registerActiveV41SessionForHostV4(boundV41);
  m.bindV41SessionAccessorForLiveWorldV4(() => boundV41);
  live.v41 = boundV41;
  return () => {
    m.registerActiveV41StorageAdapterForHostV4(null);
  };
}
