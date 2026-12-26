#!/usr/bin/env node
/** PerpetualDusk V4.7fix · Suite 09: Archive, Offline Settlement & Irreversible Action Safety (FIX-01..05) */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildOfflineSafetyApi(tmp) {
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: path.join(tmp, 'api.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/realmLiveRuntimeV42';
        export { deleteSingleHeroEverywhereV41, resetDomainVaultCacheV41 } from './src/ui-shell/controllers/v41SanctuaryController';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
        export * from './src/core-sim/v4/hostSession/offlinePlanV42';
        export * from './src/core-sim/v4/hostSession/offlineClaimV42';
        export * from './src/core-sim/v4/hostSession/offlineTransactionV42';
        export * from './src/core-sim/v4/hostSession/offlineReportLogV43';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
        export * from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4';
        export * from './src/core-sim/v4/hostSession/shellChronicleStateSyncV4';
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
        export * from './src/core-sim/v4/hostSession/waypointCatalogDataV42';
        export * from './src/core-sim/state';
        export * from './src/core-sim/ports';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export { renderOfflineFourReasonSplitHtmlV47, renderArchiveBoundaryAndFiveStatesHtmlV47 } from './src/ui-shell/controllers/v47AllPagesAndStageUi';
      `,
    },
  });
  return createRequire(import.meta.url)(path.join(tmp, 'api.cjs'));
}

async function setupLiveSlotFixture(api, waypointId = 'wp_a3_mephisto', waveCount = 15) {
  const toasts = [];
  const logs = [];
  api.bindUiShellToPorts({
    pushLog: (msg, color) => logs.push({ msg, color }),
    showToast: (msg, tone) => toasts.push({ msg, tone }),
    renderAll: () => {},
  });
  const f = await pairedRealmFixture(api);
  const initCold = await f.cold();
  const live = new api.V41LiveSession({
    initialSession: api.sessionFromEnvelopeV41(initCold.envelope),
    catalog: api.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: 'indexeddb',
      loadEnvelope: (accountId, domain, slotId) => f.adapter.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) => f.adapter.commitSlotCas(f.coord, draft, { expectedRev }),
    },
  });
  api.registerActiveV41SessionForHostV4(live);
  api.registerActiveV41StorageAdapterForHostV4(f.adapter);

  const cr = api.ChronicleRuntime;
  Object.assign(cr, f.cr, {
    initialized: true,
    hasActiveCharacter: () => Boolean(cr.activeSlotId && cr.slots.some((s) => s && s.slotId === cr.activeSlotId)),
    getActiveSlot: () => cr.slots.find((s) => s.slotId === cr.activeSlotId),
    getActiveRealmObj: () => cr.realms[f.realmKey],
    getCurrentDagNode: () => ({ depth: 1, type: 'waypoint', isDirectWaypoint: true, waypointId }),
    getUnclaimedOfflineSeconds: () => cr.unclaimedOfflineSeconds ?? 0,
  });
  api.bindRealmLiveRuntimeV42(cr);
  api.bindOfflineLiveRuntimeV42(cr);
  api.bindOfflineClaimHostBridgeV4({ getChronicle: () => cr, getStage8: () => api.Stage8Runtime });

  api.Game.mercType = 'act2_desert';
  api.Game.mercAura = 'might';
  api.Game.sunderEnabled = true;
  api.Game.playersCount = 1;
  api.Game.paused = false;
  api.Game.combat.hero = { hp: 1000, maxHp: 1000 };

  const slot = cr.getActiveSlot();
  Object.assign(slot, {
    difficulty: 'hell',
    hellTormentTier: 1,
    battleTrackMode: 'waypoint',
    activeWaypointId: waypointId,
    waypointWaveNumber: 1,
    waypointCycleIndex: 1,
    level: 80,
    xp: 0,
    mercType: 'act2_desert',
  });
  cr.v4Session.syncFromShellSlot(slot);

  const fp = api.offlineBuildFingerprintV42((await f.cold()).envelope, api.liveMercenaryIdentityV42());
  for (let i = 0; i < waveCount; i++) {
    const waveNum = (i % 5) + 1;
    const cycIdx = Math.floor(i / 5) + 1;
    slot.waypointWaveNumber = waveNum;
    slot.waypointCycleIndex = cycIdx;
    const spawned = api.spawnWaypointWaveV42({
      waypointId, difficulty: 'hell', tormentTier: 1, heroLevel: 80,
      waveNumber: waveNum, cycleIndex: cycIdx, playersCount: 1, streams: api.createRngStreamsV4(9000 + i),
    });
    const combat = { enemies: spawned.uiEnemies, activeWaveV42: spawned.waveMeta, activeSpawnedWaveV42: spawned };
    const input = api.buildOnlineWaveInputFromCombatV42({
      sl: slot, curr: { isDirectWaypoint: true, waypointId },
      combat, zoneLevel: spawned.waveMeta.areaLevel, dropLevel: spawned.waveMeta.areaLevel,
      isTz: false, playersCount: 1, rollByte: 0,
    });
    assert.ok(api.recordCommittedWaypointWaveV42(slot, { ticks: 50, input }, fp, i + 1));
    Object.assign(api.Game.combat, structuredClone(combat));
  }
  slot.waypointWaveNumber = (waveCount % 5) + 1;
  slot.waypointCycleIndex = Math.floor(waveCount / 5) + 1;
  api.Game.combat.enemies.forEach((e) => { e.hp = 0; });
  assert.ok(await cr.flushToIdb(true));
  return { f, live, cr, slot, fp, toasts, logs };
}

async function verifyFix01ReadOnlyModalQualification(api) {
  // Case A: 10 waves -> `verifying`, `completedRounds === 2`, next wave = 1 (or mid-round wave 3)
  const ctx10 = await setupLiveSlotFixture(api, 'wp_a1_crypt', 10);
  ctx10.slot.waypointWaveNumber = 3;
  const before10 = JSON.stringify(ctx10.slot.waypointOfflineQualByKey);
  const q10Init = Object.values(ctx10.slot.waypointOfflineQualByKey)[0];
  assert.equal(q10Init.status, 'verifying');
  assert.equal(q10Init.completedRounds, 2);

  // Repeated modal renders MUST NOT mutate slot qualification or reset verifying/2 -> locked/0
  for (let k = 0; k < 4; k++) {
    const html = api.renderOfflineFourReasonSplitHtmlV47();
    assert.ok(html.includes('2/3 轮'), `10-wave render #${k + 1} must display 2/3 rounds`);
  }
  assert.equal(JSON.stringify(ctx10.slot.waypointOfflineQualByKey), before10, '10-wave qualification mutated by modal render');

  // Case B: 15 waves -> `unlocked`, `completedRounds === 3` with full mercenary identity
  const ctx15 = await setupLiveSlotFixture(api, 'wp_a3_mephisto', 15);
  const before15 = JSON.stringify(ctx15.slot.waypointOfflineQualByKey);
  const q15Init = Object.values(ctx15.slot.waypointOfflineQualByKey)[0];
  assert.equal(q15Init.status, 'unlocked');
  assert.equal(q15Init.completedRounds, 3);

  for (let k = 0; k < 4; k++) {
    const html = api.renderOfflineFourReasonSplitHtmlV47();
    assert.ok(html.includes('已达标（15波已验）'), `15-wave render #${k + 1} must keep unlocked badge`);
    assert.ok(!html.includes('构筑或装备已变更'), '15-wave render must NOT false-trigger build-changed reverify');
  }
  assert.equal(JSON.stringify(ctx15.slot.waypointOfflineQualByKey), before15, '15-wave qualification mutated by modal render');

  // Case C: Real equipment change MUST trigger `reverify_build_changed`
  const buy = await ctx15.live.commitIntent({
    kind: 'buy_vendor_base_v41', expectedRev: ctx15.live.getSession().rev,
    baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0,
  });
  assert.equal(buy.ok, true);
  const armorUid = ctx15.live.getSession().inventory.at(-1).itemUid;
  const eq = await ctx15.live.commitIntent({
    kind: 'equip_hero_item', expectedRev: ctx15.live.getSession().rev, itemUid: armorUid, targetSlot: 'bodyArmor',
  });
  assert.equal(eq.ok, true);
  const htmlAfterSwap = api.renderOfflineFourReasonSplitHtmlV47();
  assert.ok(htmlAfterSwap.includes('构筑或装备已变更'), 'Real gear change must show reverify_build_changed in diagnosis');
}

async function verifyFix02StashFullSealAndPendingBanner(api) {
  // Sealed full-stash (`remainingSec === 0`) must NEVER promise continuation
  const sealedBanner = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'stash_full', settledBatches: 4, totalBatches: 12,
    settledSec: 1200, remainingSec: 0, wavesSettled: 20, xpGained: 5000, lootChecks: 20,
  });
  assert.equal(sealedBanner.kind, 'sealed_full_stash');
  assert.ok(sealedBanner.reportHtmlZh.includes('不再补发'));
  assert.ok(!sealedBanner.reportHtmlZh.includes('继续领取'));

  // Genuine remaining ledger (`remainingSec > 0`) shows `pending_full_stash`
  const pendingBanner = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'stash_full', settledBatches: 2, totalBatches: 6,
    settledSec: 600, remainingSec: 1800, wavesSettled: 10, xpGained: 2500, lootChecks: 10,
  });
  assert.equal(pendingBanner.kind, 'pending_full_stash');
  assert.ok(pendingBanner.reportHtmlZh.includes('1800 秒'));

  // End-to-end full-stash seal -> clear stash -> cold reload -> re-claim yields nothing_to_claim
  const ctx = await setupLiveSlotFixture(api, 'wp_a1_crypt', 15);
  const baseItem = api.createVendorBaseItemV41({ itemUid: 'seed_f02', baseId: 'v41_base_01_broadsword_norm', itemLevel: 70 });
  const preBag = Array.from({ length: api.BAG_CAPACITY_V41 }, (_, i) => ({ ...baseItem, itemUid: `b02_${i}`, locked: true }));
  const preStash = Array.from({ length: 496 }, (_, i) => ({ ...baseItem, itemUid: `s02_${i}` }));
  const cold0 = await ctx.f.cold();
  const seeded = api.sealEnvelopeV41({ ...cold0.envelope, rev: cold0.envelope.rev + 1, inventory: preBag, stash: preStash });
  assert.equal((await ctx.f.adapter.commitSlotCas(ctx.f.coord, seeded, { expectedRev: cold0.envelope.rev })).status, 'COMMITTED');
  await ctx.live.reloadFromGateway();

  api.Game.filter = { ignoreWhite: false, salvageWhite: false, salvageMagic: false, salvageLowRare: false, autoStashValuableBases: false };
  await api.beginLiveOfflineV42(2_000_000);
  await api.resumeLiveOfflineV42(2_000_000 + 8 * 3600 * 1000);

  const afterFull = await ctx.f.cold();
  assert.equal(afterFull.host.unclaimedOfflineSeconds, 0);
  assert.equal(afterFull.envelope.offlinePlan.done, afterFull.envelope.offlinePlan.batches);
  assert.ok(api.Stage8Runtime.lastReportHtml.includes('sealed_full_stash'), 'Stage8 report must record sealed_full_stash');

  const salvageUids = ctx.live.getSession().stash.slice(0, 200).map((x) => x.itemUid);
  assert.equal((await ctx.live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: ctx.live.getSession().rev,
    craft: { craftId: 'W10', itemUids: salvageUids, confirmDestroySocketed: true },
  })).ok, true);
  const reclaim = await api.claimRealOfflineRewardsUnifiedV4({ chronicle: ctx.cr, stage8: api.Stage8Runtime, source: 'button' });
  assert.equal(reclaim.stopReason, 'nothing_to_claim');
  assert.equal(ctx.cr.getUnclaimedOfflineSeconds(), 0);
}

async function verifyFix03ClaimFailureStatesAndSlotSwitch(api) {
  // 1. Complete banner requires stopReason === 'completed' && !errorCode && remainingSec === 0
  const fakeCompleteWithErr = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'completed', settledBatches: 2, totalBatches: 2, settledSec: 600, remainingSec: 0,
    wavesSettled: 10, xpGained: 1000, lootChecks: 5, errorCode: 'HOST_FLUSH_FAILED',
  });
  assert.equal(fakeCompleteWithErr.kind, 'claim_failed');
  assert.ok(fakeCompleteWithErr.reportHtmlZh.includes('保存失败'));

  const partialComplete = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'completed', settledBatches: 1, totalBatches: 2, settledSec: 300, remainingSec: 300,
    wavesSettled: 5, xpGained: 500, lootChecks: 2,
  });
  assert.equal(partialComplete.kind, 'claim_failed');

  const sealedInvalid = api.formatOfflineClaimOutcomeBannerV47({
    stopReason: 'storage_error', settledBatches: 0, totalBatches: 1, settledSec: 0, remainingSec: 0,
    wavesSettled: 0, xpGained: 0, lootChecks: 0, errorCode: 'INVALID_OFFLINE_PLAN', sealed: true,
  });
  assert.equal(sealedInvalid.kind, 'claim_failed');
  assert.ok(sealedInvalid.reportHtmlZh.includes('异常离线计划已封存'));

  // 2. Invalid snapshotV42 plan sealed via resumeOfflineClaimV42 MUST return stopReason === 'storage_error' (NOT 'completed')
  const ctxBad = await setupLiveSlotFixture(api, 'wp_a1_crypt', 15);
  await api.beginLiveOfflineV42(3_000_000);
  const coldDep = await ctxBad.f.cold();
  // Corrupt characterId inside snapshotV42 while sealing durationPending=false to trigger INVALID_OFFLINE_PLAN seal
  const corruptedPlan = {
    ...coldDep.envelope.offlinePlan,
    seconds: 120,
    snapshotV42: { ...coldDep.envelope.offlinePlan.snapshotV42, durationPending: false, characterId: 'corrupt_slot:0' },
  };
  const badEnv = { ...coldDep.envelope, rev: coldDep.envelope.rev + 1, offlinePlan: corruptedPlan };
  // Bypass client validator by writing directly to underlying slot map or testing resumeOfflineClaimV42 via mock load
  const origLoad = ctxBad.f.adapter.loadSlot.bind(ctxBad.f.adapter);
  let injectOnce = true;
  ctxBad.f.adapter.loadSlot = async (coord) => {
    const r = await origLoad(coord);
    if (injectOnce && r.envelope) {
      return { ...r, envelope: { ...r.envelope, offlinePlan: corruptedPlan } };
    }
    return r;
  };
  const origCommit = ctxBad.f.adapter.commitSlotCas.bind(ctxBad.f.adapter);
  const origRaw = ctxBad.cr;
  void origCommit;
  const badReceipt = await api.resumeOfflineClaimV42(
    origRaw, ctxBad.live, ctxBad.f.adapter, () => { injectOnce = false; return true; },
    { adaptiveFullDrain: true, sealOnStashFull: true },
  );
  ctxBad.f.adapter.loadSlot = origLoad;
  await api.resumeLiveOfflineV42(3_001_000);
  assert.equal(badReceipt.ok, false, 'Sealed invalid offline plan must NOT report ok: true');
  assert.equal(badReceipt.stopReason, 'storage_error', 'Sealed invalid offline plan must preserve storage_error');

  // 3. Wallet CAS succeeds + Host flushToIdb fails -> HOST_FLUSH_FAILED, never green claimed_complete
  const ctxHostFail = await setupLiveSlotFixture(api, 'wp_a1_crypt', 0);
  ctxHostFail.slot.battleTrackMode = 'expedition';
  ctxHostFail.cr.unclaimedOfflineSeconds = 1200;
  const origFlush = ctxHostFail.cr.flushToIdb;
  ctxHostFail.cr.flushToIdb = async () => false;
  const hfRes = await api.claimRealOfflineRewardsUnifiedV4({
    chronicle: ctxHostFail.cr, stage8: api.Stage8Runtime, source: 'button',
  });
  ctxHostFail.cr.flushToIdb = origFlush;
  assert.equal(hfRes.ok, false);
  assert.equal(hfRes.hostSaved, false);
  assert.equal(hfRes.errorCode, 'HOST_FLUSH_FAILED');
  assert.ok(api.Stage8Runtime.lastReportHtml.includes('claim_failed'), 'HOST_FLUSH_FAILED must render claim_failed banner');
  assert.ok(!api.Stage8Runtime.lastReportHtml.includes('claimed_complete'));

  // 4. Switching character clears Stage8Runtime.lastReportHtml
  assert.ok(api.Stage8Runtime.lastReportHtml.length > 0);
  try {
    ctxHostFail.cr.loadSlotIntoLiveGame('non_existent_slot_switch', true);
  } catch { /* host DOM stub */ }
  assert.equal(api.Stage8Runtime.lastReportHtml, '', 'Switching character slot must clear stale Stage8Runtime.lastReportHtml');
}

function verifyFix04DeleteAndPermadeathCopyConsistency(api) {
  const archiveHtml = api.renderArchiveBoundaryAndFiveStatesHtmlV47();
  assert.ok(archiveHtml.includes('不会自动入库'), 'Archive lifecycle must explicitly state gear is NOT auto-banked on delete');
  assert.ok(archiveHtml.includes('删除同域最后一个角色会清空该域仓库与圣杯'));
  assert.ok(archiveHtml.includes('角色钱包中的金币、材料、符文与宝石不共享'));

  // Static scan across src/ for prohibited misleading claims
  const filesToScan = [
    'src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts',
    'src/core-sim/v4/uiProjection/allPagesAndOfflineSummaryV47.ts',
    'src/ui-shell/components/CampfireLobbyModal.tsx',
    'src/ui-shell/controllers/ceremonyAndStageUiController.ts',
    'src/ui-shell/controllers/codexAndBuildController.ts',
    'src/ui-shell/controllers/v41MainCodexController.ts',
    'src/ui-shell/controllers/v44BattleTelemetryAndDefeatUi.ts',
  ];
  const forbidden = [/装备自动归还/, /装备自动退回/, /共享公共仓库、金币/, /双方各自拥有独立的公共仓库（各 500 件）、金币/];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const pat of forbidden) {
      assert.ok(!pat.test(content), `Forbidden misleading asset/delete copy ${pat} found in ${rel}`);
    }
  }

  // Cancel delete (single click arming without second confirmation) leaves slots untouched
  const toasts = [];
  api.bindUiShellToPorts({ showToast: (m, t) => toasts.push({ m, t }), renderAll: () => {} });
  const mockCr = {
    slots: [{ slotId: 's1', heroName: 'A' }, { slotId: 's2', heroName: 'B' }],
    activeSlotId: 's1',
    armedDeleteSlotId: null,
    armedDeleteExpireAt: 0,
  };
  api.executeSafeDeleteSlotOnChronicleV4(mockCr, 's2');
  assert.equal(mockCr.slots.length, 2, 'First click only arms delete without removing slot');
  assert.equal(mockCr.armedDeleteSlotId, 's2');
  assert.ok(toasts.some((t) => t.m.includes('手动存放')), 'Armed toast must warn player to stash gear manually');
}

async function verifyFix04IsolatedDeleteLifecycle(api) {
  const el = () => new Proxy({ textContent: '', innerHTML: '', value: '', options: [], children: [], querySelectorAll: () => [], style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } }, { get: (t, k) => (k in t ? t[k] : () => null) });
  globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};
  globalThis.document = { getElementById: el, createElement: el, createDocumentFragment: el, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, activeElement: null };
  const fNorm = await pairedRealmFixture(api);
  const baseEnv = (await fNorm.cold()).envelope;
  const adapter = fNorm.adapter;
  const mkItem = (uid) => api.createVendorBaseItemV41({ itemUid: uid, baseId: 'v41_base_01_broadsword_norm', itemLevel: 50 });

  // Seed normal slot 1 (with equipped sword + 5000 gold + shared stash + grail), normal slot 2, and expert slot 1
  const envN1 = api.sealEnvelopeV41({
    ...baseEnv, slotId: 'v41_normal_slot_1', rev: baseEnv.rev + 1,
    wallet: { ...baseEnv.wallet, gold: 5000 },
    equippedBySlot: { mainHand: mkItem('eq_n1') },
    stash: [mkItem('shared_n_stash')],
    grail: { domain: 'normal', discoveredCatalogIds: ['v41_set_1A_helm'], discoveredNaturalT0Count: 0 },
  });
  const envN2 = api.sealEnvelopeV41({
    ...envN1, slotId: 'v41_normal_slot_2', rev: 1,
    heroMeta: { ...baseEnv.heroMeta, heroName: 'Norm2', createdLogicalMs: 1765800000010 },
    wallet: { ...baseEnv.wallet, gold: 300 }, equippedBySlot: {},
  });
  const envH1 = api.sealEnvelopeV41({
    ...baseEnv, domain: 'expert', slotId: 'v41_expert_slot_1', rev: 1,
    heroMeta: { ...baseEnv.heroMeta, heroName: 'HC1', createdLogicalMs: 1765800000020 },
    wallet: { ...baseEnv.wallet, gold: 8800 },
    stash: [mkItem('shared_hc_stash')],
    grail: { domain: 'expert', discoveredCatalogIds: ['v41_set_1A_gloves'], discoveredNaturalT0Count: 0 },
  });
  await adapter.commitSlotCas({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' }, envN1, { expectedRev: baseEnv.rev });
  await adapter.commitSlotCas({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_2' }, envN2, { expectedRev: 0 });
  await adapter.commitSlotCas({ accountId: 'local_pioneer', domain: 'expert', slotId: 'v41_expert_slot_1' }, envH1, { expectedRev: 0 });

  globalThis.PerpetualDuskV41 = { storageAdapter: adapter, session: null };
  api.resetDomainVaultCacheV41();
  const cr = api.ChronicleRuntime;
  cr.slots = [
    { slotId: 'slot_1', _v41SlotId: 'v41_normal_slot_1', heroName: 'Norm1', realm: 'softcore', items: [] },
    { slotId: 'slot_2', _v41SlotId: 'v41_normal_slot_2', heroName: 'Norm2', realm: 'softcore', items: [] },
    { slotId: 'slot_hc_1', _v41SlotId: 'v41_expert_slot_1', heroName: 'HC1', realm: 'hardcore', items: [] },
  ];
  cr.activeSlotId = 'slot_1';
  cr.itemsLedger = { eq_n1: { ownerScope: 'char:slot_1:eq' }, eq_hc1: { ownerScope: 'char:slot_hc_1:eq' } };
  cr.realms = {
    'softcore:standard': { _v41LatestSlotId: 'v41_normal_slot_1', _v41LatestRev: envN1.rev },
    'hardcore:standard': { _v41LatestSlotId: 'v41_expert_slot_1', _v41LatestRev: 1 },
  };
  cr.loadSlotIntoLiveGame = (id) => { cr.activeSlotId = id; };
  cr.flushToIdb = async () => true;
  let wipedAll = false;
  cr.wipeAllChronicleData = async () => { wipedAll = true; cr.slots = []; };

  // 1. Delete Norm1 while Norm2 exists -> Norm1 deleted (eq_n1 NOT auto-stashed), Norm2 & HC1 survive
  assert.equal(await api.deleteSingleHeroEverywhereV41('slot_1', 0), true);
  assert.equal((await adapter.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' })).envelope, null);
  const n2After = (await adapter.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_2' })).envelope;
  assert.ok(n2After && !n2After.stash.some((x) => x.itemUid === 'eq_n1'), 'Deleted hero equipped gear must NOT auto-enter stash');
  assert.equal(n2After.wallet.gold, 300, 'Deleted hero personal wallet must NOT transfer');
  assert.deepEqual(n2After.grail.discoveredCatalogIds, ['v41_set_1A_helm'], 'Same-domain grail remains shared while sibling exists');

  // 2. Delete Norm2 (last normal hero) -> wipes normal domain, preserves expert domain HC1!
  assert.equal(await api.deleteSingleHeroEverywhereV41('slot_2', 0), true);
  assert.equal((await adapter.loadSlot({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_2' })).envelope, null);
  const hcAfter = (await adapter.loadSlot({ accountId: 'local_pioneer', domain: 'expert', slotId: 'v41_expert_slot_1' })).envelope;
  assert.ok(hcAfter && hcAfter.wallet.gold === 8800 && hcAfter.stash.some((x) => x.itemUid === 'shared_hc_stash'), 'Other domain must stay untouched');
  assert.equal(wipedAll, false);

  // 3. Delete HC1 (last hero in entire archive) -> triggers wipeAllChronicleData
  assert.equal(await api.deleteSingleHeroEverywhereV41('slot_hc_1', 0), true);
  assert.equal(wipedAll, true, 'Deleting final hero across all domains must reset full archive');
  delete globalThis.PerpetualDuskV41; delete globalThis.document; delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame;
}

async function verifyFix05DiagnosisCases(api) {
  const diagUnknown = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a3_mephisto', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 10, lastRareOrUniqueDrops: null,
  });
  assert.notEqual(diagUnknown.primaryCategory, 'rng_zero_drop');
  assert.equal(diagUnknown.cards[3].statusTagZh, '掉落未知');

  const diagRealZero = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a3_mephisto', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 5, lastRareOrUniqueDrops: 0,
  });
  assert.equal(diagRealZero.primaryCategory, 'rng_zero_drop');
  assert.equal(diagRealZero.cards[3].active, true);

  const diagPositive = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a1_andariel', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 5, lastRareOrUniqueDrops: 2,
  });
  assert.equal(diagPositive.primaryCategory, 'none');
  assert.ok(diagPositive.cards[3].detailZh.includes('净增 2'));

  const diagNonBossWp = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a1_crypt', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 5, lastRareOrUniqueDrops: 0,
  });
  assert.equal(diagNonBossWp.primaryCategory, 'source_non_producing');

  const diagNoFinalWave = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a3_mephisto', includesFinalWave: false,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 2, lastRareOrUniqueDrops: 0,
  });
  assert.equal(diagNoFinalWave.primaryCategory, 'source_non_producing');
}

async function verifyFix05LiveEvidenceAndExpeditionSample(api) {
  const ctxExp = await setupLiveSlotFixture(api, 'wp_a1_crypt', 0);
  ctxExp.slot.battleTrackMode = 'expedition';
  ctxExp.slot.difficulty = 'hell';
  ctxExp.slot.waveSample = { difficulty: 'normal', area: 5, zone: 5, boss: false, players: 1, waves: 8, ticks: 400 };
  const expHtml = api.renderOfflineFourReasonSplitHtmlV47();
  assert.ok(expHtml.includes('待在线验证'));

  // Hell Andariel (`wp_a1_andariel`) guarantees 1-2 miasmaEssence on final boss wave 5
  const ctxAndy = await setupLiveSlotFixture(api, 'wp_a1_andariel', 15);
  await api.beginLiveOfflineV42(5_000_000);
  await api.resumeLiveOfflineV42(5_000_000 + 30_000);
  const drops = api.readOfflineClaimDropsV47(ctxAndy.live.getSession().offlinePlan);
  assert.ok(drops && drops.waves >= 5 && drops.includesFinalWave === true && drops.count >= 1, `Expected Andariel miasma >=1, got ${JSON.stringify(drops)}`);
  const andyHtml = api.renderOfflineFourReasonSplitHtmlV47();
  assert.ok(andyHtml.includes('实测增量') && andyHtml.includes('尾波可产出渊瘴凝粹'));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-09-'));
try {
  const api = buildOfflineSafetyApi(tmp);
  await verifyFix01ReadOnlyModalQualification(api);
  await verifyFix02StashFullSealAndPendingBanner(api);
  await verifyFix03ClaimFailureStatesAndSlotSwitch(api);
  verifyFix04DeleteAndPermadeathCopyConsistency(api);
  await verifyFix05DiagnosisCases(api);
  await verifyFix05LiveEvidenceAndExpeditionSample(api);
  await verifyFix04IsolatedDeleteLifecycle(api);
  console.log('[V47-09 Offline & Archive Safety GREEN] FIX-01..FIX-05 all passed.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
