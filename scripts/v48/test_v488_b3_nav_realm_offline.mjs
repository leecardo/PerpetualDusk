#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
    contents: `
      export * as CoreSim from './src/core-sim/index.ts';
      export * as StorageLayer from './src/storage-adapter/index.ts';
      export * as MemIdbV41 from './src/storage-adapter/v41/memoryAndIdbV41Adapter.ts';
      export * as CasV41 from './src/storage-adapter/v41/casProtocolV41.ts';
      export * as ZoneXp from './src/core-sim/v4/hostSession/shellZoneXpInfoV42.ts';
      export * as BridgeV41 from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
      export * as ForgeV41 from './src/core-sim/v4/itemization/workshopForgeAndSocketsV41.ts';
      export * as AltarQuote from './src/core-sim/v4/itemization/altarStaticQuoteV44.ts';
      export * as WaveProg from './src/core-sim/v4/hostSession/onlineWaveProgressV45.ts';
      export * as CampHelper from './src/core-sim/v4/hostSession/liveDefenseTacticalHelpersV46.ts';
      export * as StatusCkpt from './src/core-sim/v4/hostSession/enemyStatusCheckpointV42.ts';
      export * as StatsMod from './src/core-sim/formulas/statsAndPierce.ts';
      export * as RealmLive from './src/core-sim/v4/hostSession/realmLiveRuntimeV42.ts';
      export * as RealmState from './src/core-sim/v4/hostSession/realmEncounterStateV42.ts';
      export * as ChronicleSync from './src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts';
      export * as OfflineCoord from './src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts';
      export * as OfflinePlan from './src/core-sim/v4/hostSession/offlinePlanV42.ts';
      export * as LeaseHooks from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts';
    `,
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const { CoreSim, StorageLayer, MemIdbV41, CasV41, ZoneXp, BridgeV41, ForgeV41, AltarQuote, WaveProg, CampHelper, StatusCkpt, StatsMod, RealmLive, ChronicleSync, OfflineCoord, OfflinePlan, LeaseHooks } = mod;

function makeLiveV41(slotId = 'v41_normal_slot_1', level = 20, difficulty = 'hell') {
  const pm = CoreSim.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  const build = {
    level, normalMilestonesCleared: 0, primaryClassId: pm.classId, primaryMasteryId: pm.masteryId,
    primaryPoints: { P: 1, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
  };
  const adapter = new MemIdbV41.MemoryV41StorageAdapter();
  const base = CoreSim.createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain: 'normal', slotId, heroName: 'B3Hero', build, createdLogicalMs: 1000 });
  const initialSession = { ...base, difficulty, progression: { nightmareCleared: true, hellCleared: true, tormentCleared: false } };
  const live = new CoreSim.V41LiveSession({
    initialSession,
    catalog: CoreSim.FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: 'memory',
      loadEnvelope: (accountId, domain, sId) => adapter.loadSlot({ accountId, domain, slotId: sId }),
      commitEnvelopeCas: (draft, expectedRev, writeContext) => adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev, writeContext }),
    },
  });
  return { live, adapter, initialSession };
}

test('#6 leaving Hell clears hellTormentTier and non-Hell never maps to torment', async () => {
  const { live, adapter, initialSession } = makeLiveV41('v41_normal_slot_6', 75, 'torment');
  await adapter.commitSlotCas({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_6' }, CoreSim.toEnvelopeDraftV41(initialSession, 1), { expectedRev: 0 });
  await live.reloadFromGateway();
  BridgeV41.registerActiveV41SessionForHostV4(live);
  const sl = {
    slotId: 'slot_6', _v41SlotId: 'v41_normal_slot_6', _v41CreatedLogicalMs: 1000,
    heroName: 'B3Hero', realm: 'softcore', level: 75, difficulty: 'hell', hellTormentTier: 2,
    unlockedDifficulties: ['normal', 'nightmare', 'hell'], clearedDifficulties: ['normal', 'nightmare', 'hell'],
    battleTrackMode: 'expedition', currentNodeId: 'd0_camp', dagNodes: [{ nodeId: 'd0_camp', depth: 0, type: 'camp', cleared: true }],
  };
  const cr = {
    initialized: true, slots: [sl], activeSlotId: 'slot_6', realms: { 'softcore:standard': {} }, itemsLedger: {},
    getActiveSlot: () => sl, hasActiveCharacter: () => true, getCurrentDagNode: () => sl.dagNodes[0],
    syncDagToLegacyMapNodes() {}, syncLedgerScopesAndSave() {}, getActiveRealmObj: () => ({}),
  };
  CoreSim.ChronicleRuntime.getActiveSlot = () => sl;
  CoreSim.ChronicleRuntime.hasActiveCharacter = () => true;
  assert.equal(ZoneXp.executeSwitchSlotDifficultyV43(cr, 'nightmare', false), true);
  assert.equal(sl.hellTormentTier, 0);
  await LeaseHooks.waitForV41SettlementDrainV4();
  assert.equal(live.getSession().difficulty, 'nightmare');
  sl.difficulty = 'normal';
  sl.hellTormentTier = 3;
  StatsMod.ensureSlotDifficultyFields(sl);
  assert.equal(sl.hellTormentTier, 0);
  sl.hellTormentTier = 3;
  await BridgeV41.syncV41HeroProgressionFromHostSlotV4(sl);
  await LeaseHooks.waitForV41SettlementDrainV4();
  assert.equal(live.getSession().difficulty, 'normal');
});

test('#8 W02 reroll values skips non-standard W03 fixed affix when targetAffixId is omitted', () => {
  const { initialSession } = makeLiveV41('v41_normal_slot_8', 50, 'normal');
  const stdFam = CoreSim.ALL_64_AFFIX_FAMILIES_V41[0];
  const item = {
    itemUid: 'w03_crafted_1', baseId: 'm0_fix_sword_norm', tier: 'normal', rarity: 'crafted', itemLevel: 50,
    maxSockets: 0, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 22, corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: [
      { affixId: 'v41_w03_fixed_ruby', pool: 'prefix', tier: 1, isNaturalT0: false, payload: { flatMaxLife: 75, lifeRegenPerSec: 12 } },
      { affixId: stdFam.affixId, pool: stdFam.pool, tier: 2, isNaturalT0: false, payload: stdFam.buildPayload(stdFam.tierRanges[1][0]) },
    ],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 3,
  };
  const sessWithItem = { ...initialSession, wallet: { ...initialSession.wallet, gold: 5000, arcaneDust: 500 }, inventory: [item] };
  const out = ForgeV41.applyCraftW02RerollValuesV41(sessWithItem, 'w03_crafted_1', undefined, { getBaseById: (id) => ({ baseId: id }) }, () => undefined);
  assert.equal(out.errorCode, undefined);
  assert.ok(out.next);
  assert.equal(out.next.inventory[0].remainingFp, 16);
  const badQuote = AltarQuote.evaluateStaticAltarQuoteV44({ session: sessWithItem, craftMode: 'W02', itemUid: 'w03_crafted_1', affixId: 'v41_w03_fixed_ruby', catalog: { getBaseById: (id) => ({ baseId: id }) } });
  assert.equal(badQuote.ok, false);
  assert.equal(badQuote.errorCode, 'NO_REROLLABLE_VALUE');
});

test('#10 in-flight wave progress does not overwrite later navigation or new difficulty DAG', () => {
  const sl = {
    slotId: 'slot_10', level: 30, xp: 100, battleTrackMode: 'expedition', activeWaypointId: 'wp_a1_crypt',
    waypointWaveNumber: 3, waypointCycleIndex: 2, expeditionStreak: 4, currentNodeId: 'd3_combat',
    waveStatusV46: { marker: 'old' },
    dagNodes: [{ nodeId: 'd0_camp', cleared: true }, { nodeId: 'd3_combat', cleared: false }],
  };
  const before = WaveProg.captureWaveProgressV45(sl);
  sl.xp = 250;
  sl.level = 31;
  sl.dagNodes[1].cleared = true;
  const wave = WaveProg.queueWaveProgressV45(sl, before);

  sl.currentNodeId = 'd0_camp';
  sl.battleTrackMode = 'waypoint';
  sl.activeWaypointId = 'wp_a2_oasis';
  sl.waypointWaveNumber = 1;
  sl.waveStatusV46 = null;
  sl.dagNodes = [{ nodeId: 'new_d0', cleared: true }, { nodeId: 'new_d1', cleared: false }, { nodeId: 'new_d2', cleared: false }];
  if (typeof WaveProg.bumpSlotNavEpochV48 === 'function') WaveProg.bumpSlotNavEpochV48(sl);
  else sl.navEpochV48 = 1;

  const clonedAfterNav = JSON.parse(JSON.stringify(sl));
  clonedAfterNav.xp = 100;
  clonedAfterNav.level = 30;
  wave.after(clonedAfterNav);
  assert.equal(clonedAfterNav.level, 31);
  assert.equal(clonedAfterNav.xp, 250);
  assert.equal(clonedAfterNav.currentNodeId, 'd0_camp');
  assert.equal(clonedAfterNav.battleTrackMode, 'waypoint');
  assert.equal(clonedAfterNav.activeWaypointId, 'wp_a2_oasis');
  assert.equal(clonedAfterNav.dagNodes.length, 3);
  assert.equal(clonedAfterNav.dagNodes[1].cleared, false);

  wave.abort();
  assert.equal(sl.currentNodeId, 'd0_camp');
  assert.equal(sl.activeWaypointId, 'wp_a2_oasis');
  assert.equal(sl.dagNodes.length, 3);

  // stepTacticalEscapeV46 must bump navEpochV48 so queued waves cannot yank hero back out of camp
  const epBefore = Number(sl.navEpochV48 || 0);
  CoreSim.Game.gambits = [{ kind: 'evacuate', enabled: true, threshold: 30 }];
  const escCombat = { tick: 5, hero: { hp: 10, maxHp: 100, mana: 10, maxMana: 100 }, belt: { heal: 0, rejuv: 0, mana: 0 }, enemies: [{ hp: 50 }] };
  assert.equal(CampHelper.stepTacticalEscapeV46(escCombat, { invalidateOfflineQualification() {}, syncDagToLegacyMapNodes() {} }, sl), true);
  assert.equal(sl.navEpochV48, epBefore + 1);
});

test('#12 deleting hero in realm clears domain activeEncounterTxV42 and liveRealmQuoteV42 respects domain lock', () => {
  const { live, adapter, initialSession } = makeLiveV41('v41_normal_slot_b', 85, 'hell');
  BridgeV41.registerActiveV41SessionForHostV4(live);
  BridgeV41.registerActiveV41StorageAdapterForHostV4(adapter);
  const slotA = { slotId: 'slot_a', _v41SlotId: 'v41_normal_slot_a', _v41CreatedLogicalMs: 111, realm: 'softcore', seasonId: 'standard', difficulty: 'hell', hellTormentTier: 1, clearedDifficulties: ['normal', 'nightmare', 'hell'] };
  const slotB = { slotId: 'slot_b', _v41SlotId: 'v41_normal_slot_b', _v41CreatedLogicalMs: 1000, realm: 'softcore', seasonId: 'standard', difficulty: 'hell', hellTormentTier: 1, clearedDifficulties: ['normal', 'nightmare', 'hell'] };
  const realmObj = {
    pandemonium: { worldEventPct: 100, keys: { terror: 3, hate: 3, destruction: 3 }, organs: { eye: 0, brain: 0, horn: 0 }, essences: { suffering: 0, hatred: 0, terror: 0, destruction: 0 }, absolutionTokens: 0, despairSigils: 0 },
    activeEncounterTxV42: { characterId: 'v41_normal_slot_a:111', runId: 'run_a', phase: 'active', kind: 'mini_uber', transactionId: 'tx_a' },
    realmCharactersV42: { 'v41_normal_slot_a:111': { encounter: { runId: 'run_a', phase: 'active', realmKind: 'mini_uber' }, victories: {}, sunderEntitlement: null } },
  };
  const cr = {
    initialized: true, armedDeleteSlotId: 'slot_a', slots: [slotA, slotB], activeSlotId: 'slot_b',
    realms: { 'softcore:standard': realmObj }, itemsLedger: {},
    getActiveSlot: () => cr.slots.find(s => s.slotId === cr.activeSlotId),
    getActiveRealmObj: () => realmObj,
    getCurrentDagNode: () => ({ depth: 0, type: 'camp' }),
    captureLiveGameIntoActiveSlot() {}, loadSlotIntoLiveGame() {}, flushToIdb: async () => true,
  };
  CoreSim.Game.combat = { hero: { hp: 100 }, enemies: [] };
  RealmLive.bindRealmLiveRuntimeV42(cr);
  const quoteBlocked = RealmLive.liveRealmQuoteV42('world_dclone');
  assert.equal(quoteBlocked.eligible, false);

  CoreSim.bindUiShellToPorts({ deleteSingleHeroEverywhere: undefined });
  ChronicleSync.executeSafeDeleteSlotOnChronicleV4(cr, 'slot_a');
  assert.equal(realmObj.activeEncounterTxV42, null);
  assert.equal(realmObj.realmCharactersV42['v41_normal_slot_a:111'], undefined);
  void initialSession;
});

test('#13 V4.2 offline level-up syncs v41.build.level and #21 realm abandon clears residual combat state without restoredScope', async () => {
  const { live, adapter, initialSession } = makeLiveV41('v41_normal_slot_21', 5, 'hell');
  const banks = {};
  const io = { adapterKind: 'indexeddb', readRollingBankV4: async (_, tag) => banks[tag] ?? null, writeRollingBankV4: async (_, tag, raw) => { banks[tag] = raw; return true; } };
  const host = StorageLayer.createV4BackedPlatformStorageAdapter(io, { receipts: adapter });
  await host.init();
  const sl = {
    slotId: 'slot_21', _v41SlotId: 'v41_normal_slot_21', _v41CreatedLogicalMs: 1000, heroName: 'B3Hero',
    realm: 'softcore', seasonId: 'standard', level: 35, xp: 0, difficulty: 'hell', hellTormentTier: 0,
    unlockedDifficulties: ['normal', 'nightmare', 'hell'], clearedDifficulties: ['normal', 'nightmare', 'hell'],
    battleTrackMode: 'expedition', currentNodeId: 'd2_combat', dagNodes: [{ nodeId: 'd0_camp', depth: 0, type: 'camp', cleared: true }, { nodeId: 'd2_combat', depth: 2, type: 'combat', cleared: false }],
  };
  const encounter = {
    runId: 'run_21', realmKind: 'world_dclone', phase: 'active', checkpointNumber: 1,
    returnLocation: { currentNodeId: 'd0_camp', battleTrackMode: 'expedition' },
    checkpoint: { world: new CoreSim.V4LiveRuntimeSession({ accountId: 'local_pioneer', port: null }).getLiveWorld(), combat: { enemies: [{ id: 'dc', hp: 500 }], activeWaveV42: { lootContextV42: { sourceKind: 'realm' } }, activeDisplayV42: { stageKey: 'dclone' } } },
  };
  const realmObj = {
    pandemonium: { worldEventPct: 0, keys: { terror: 0, hate: 0, destruction: 0 }, organs: { eye: 0, brain: 0, horn: 0 }, essences: { suffering: 0, hatred: 0, terror: 0, destruction: 0 }, absolutionTokens: 0, despairSigils: 0 },
    activeEncounterTxV42: { characterId: 'v41_normal_slot_21:1000', runId: 'run_21', phase: 'active', kind: 'world_dclone', transactionId: 'tx_open' },
    realmCharactersV42: { 'v41_normal_slot_21:1000': { encounter, victories: {}, sunderEntitlement: null } },
  };
  const payload = { slots: [sl], realms: { 'softcore:standard': realmObj }, itemsLedger: {}, activeSlotId: 'slot_21' };
  const crc = CoreSim.crc32HexV4(JSON.stringify(payload));
  await host.saveRollingBuffer('A', { ...payload, v44CleanRosterMigrated: true, bufferTag: 'A', checksumCrc32: crc, savedAt: 100, schemaVersion: 4 });
  await adapter.commitSlotCas({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_21' }, CoreSim.toEnvelopeDraftV41(initialSession, 1), { expectedRev: 0 });
  await live.reloadFromGateway();
  BridgeV41.registerActiveV41SessionForHostV4(live);
  BridgeV41.registerActiveV41StorageAdapterForHostV4(adapter);
  const orderCalls = [];
  const cr = {
    initialized: true, slots: [sl], activeSlotId: 'slot_21', realms: { 'softcore:standard': realmObj }, itemsLedger: {},
    lastCrc32: crc, activeBufferTag: 'B', unclaimedOfflineSeconds: 0, offlineAck: {},
    v4Session: {
      getLiveWorld: () => new CoreSim.V4LiveRuntimeSession({ accountId: 'local_pioneer', port: null }).getLiveWorld(),
      advanceLiveLevel() { orderCalls.push('advance'); },
      refreshShellBuild() { orderCalls.push('refresh'); },
      syncLoadoutToLiveWorld() { orderCalls.push('sync'); },
    },
    getStorageAdapter: () => host, getActiveSlot: () => cr.slots.find(s => s.slotId === cr.activeSlotId), hasActiveCharacter: () => true,
    getActiveRealmObj: () => cr.realms['softcore:standard'], getCurrentDagNode: () => cr.getActiveSlot().dagNodes[0],
    getUnclaimedOfflineSeconds: () => 0, syncDagToLegacyMapNodes() {}, projectPandemoniumLedger() {},
  };
  CoreSim.ChronicleRuntime.getActiveSlot = () => cr.getActiveSlot();
  CoreSim.ChronicleRuntime.hasActiveCharacter = () => true;
  CoreSim.Game.combat = {
    tick: 10, hero: { hp: 20, maxHp: 200, mana: 10, maxMana: 100 }, belt: { rejuv: 0, heal: 0, mana: 0 },
    enemies: [{ id: 'dc', hp: 500 }],
    realmElapsedFramesV42: 125,
    activeWaveV42: { lootContextV42: { sourceKind: 'realm' } },
    activeDisplayV42: { stageKey: 'dclone' },
    activeSpawnedWaveV42: { waveId: 'realm_w1' },
    enemyStatusV42: { curses: { amp: { remainingFrames: 50 } }, dots: {}, dotStacksV46: [], pendingDeathEventsV46: [] },
  };
  RealmLive.bindRealmLiveRuntimeV42(cr);
  assert.equal(await RealmLive.abandonLiveRealmV42('run_21', 'abandon'), true);
  assert.equal(CoreSim.Game.combat.activeWaveV42, null);
  assert.equal(CoreSim.Game.combat.realmElapsedFramesV42, 0);
  assert.equal(CoreSim.Game.combat.activeDisplayV42, null);
  assert.equal(CoreSim.Game.combat.activeSpawnedWaveV42, null);
  assert.deepEqual(CoreSim.Game.combat.enemyStatusV42.curses, { amplify: 0, blood_mana: 0, decrepify: 0, lower_resist: 0 });
  assert.equal(cr.getActiveSlot().currentNodeId, 'd0_camp');
  assert.equal(CoreSim.Game.combat.hero.hp, 200);

  const curSl = cr.getActiveSlot();
  curSl.level = 5;
  curSl.xp = 0;
  curSl.waveSample = { difficulty: 'hell', area: 6, zone: 6, boss: false, players: 1, waves: 1, ticks: 25 };
  const payload2 = { slots: cr.slots, realms: cr.realms, itemsLedger: {}, activeSlotId: 'slot_21' };
  const crc2 = CoreSim.crc32HexV4(JSON.stringify(payload2));
  const saveTag = cr.activeBufferTag;
  await host.saveRollingBuffer(saveTag, { ...payload2, v44CleanRosterMigrated: true, bufferTag: saveTag, checksumCrc32: crc2, savedAt: 200, schemaVersion: 4 });
  cr.lastCrc32 = crc2;
  cr.activeBufferTag = saveTag === 'A' ? 'B' : 'A';
  const curSess = live.getSession();
  const input = { sourceKind: 'expedition', difficulty: 'hell', tormentTier: 0, heroLevel: 5, zoneLevel: 6, dropLevel: 6, isTz: false, waveNumber: 1, isFinalWave: false, isBossWave: false, playersCount: 1, killedEliteCount: 0, killedBossCount: 0, killedBossId: null, rollByte: 10 };
  const sealedCur = CasV41.sealEnvelopeV41(CoreSim.toEnvelopeDraftV41(curSess, curSess.rev));
  const frozenPlan = OfflinePlan.freezeOfflinePlanV42(sealedCur, curSl, input, { batchId: 'b_13', seconds: 60 });
  await adapter.commitSlotCas({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_21' }, CoreSim.toEnvelopeDraftV41({ ...curSess, offlinePlan: frozenPlan }, curSess.rev + 1), { expectedRev: curSess.rev });
  await live.reloadFromGateway();
  cr.getUnclaimedOfflineSeconds = () => 60;
  const claimOut = await OfflineCoord.claimRealOfflineRewardsUnifiedV4({ chronicle: cr, source: 'button' });
  assert.equal(claimOut.ok, true);
  await LeaseHooks.waitForV41SettlementDrainV4();
  const afterSlot = (await CoreSim.tryRestoreRollingBuffersV4(host)).bundle.slots[0];
  assert.ok(afterSlot.level > 5);
  assert.equal(live.getSession().build.level, afterSlot.level);
  assert.equal(orderCalls.indexOf('refresh') < orderCalls.indexOf('advance'), true, 'refreshShellBuild must run before advanceLiveLevel');
});

test('#21 camp cleanup preserves numeric curses shape so decay never yields NaN', () => {
  const campCombat = {
    tick: 10, hero: { hp: 50, maxHp: 100, mana: 50, maxMana: 100 }, belt: { rejuv: 4, heal: 4, mana: 4 },
    enemies: [], recentDmgWindow: [], liveTotalDps: 0, liveHeroDps: 0, liveMercDps: 0,
    activeWaveV42: { lootContextV42: { sourceKind: 'realm' } },
    enemyStatusV42: StatusCkpt.createEnemyStatusRuntimeStateV42(10, { stackedModeV46: true }),
  };
  CampHelper.stepSafeCampTickHelperV46({
    c: campCombat, chronicle: {}, sess: { getLiveWorld: () => ({ hero: {} }) }, sl: { _manualCampHold: true }, curr: { nextNodeIds: [] }, campMusterTicks: 0,
    syncLiveHeroStats: () => ({}), syncVitalsCaps() {}, syncHeroVitals() {}, spawnZoneWave() {},
  });
  const decayed = StatusCkpt.decayEnemyStatusTimersV46(campCombat.enemyStatusV42);
  assert.deepEqual(decayed.curses, { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 });
  assert.equal(Number.isNaN(decayed.curses.amplify), false);
});
