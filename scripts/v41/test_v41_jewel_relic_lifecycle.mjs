#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Work Package 18-B (R04): L03 Jewel/Facet/Relic Full Lifecycle & E01/E02 Cross-Process Persistence
 */

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { runE01E02CrossProcessPersistenceTest } from './e01_cross_process_persistence_helper.mjs';
import { auditProgression } from './browser_progression.mjs';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from './src/core-sim/index.ts';
      export * from './src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts';
      export * from './src/core-sim/v4/itemization/combatEffectsV41.ts';
      export * from './src/core-sim/v4/itemization/loadoutConservationV41.ts';
      export * from './src/core-sim/v4/runtime/frameCombatResolution.ts';
      export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts';
      export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
      export * from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts';
      export * from './src/core-sim/v4/hostSession/v4LiveSession.ts';
      export * from './src/storage-adapter/index.ts';
    `,
  },
  bundle: true, platform: 'node', format: 'cjs', write: false,
});
const mod = {};
new Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url));
const m = mod.exports;

const LV1_BUILD = {
  level: 1, normalMilestonesCleared: 0, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
  primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
  secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
};
const LV90_BUILD = {
  level: 90, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
  primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
  secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  allocatedAttributes: { str: 100, dex: 100, vit: 100, ene: 100 }, activeSlotReplacements: [],
};

function makeGateway(adapter, opts = {}) {
  return {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (accountId, domain, slotId) => adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: async (draft, expectedRev) => {
      if (opts.shouldThrow?.()) throw new Error('INJECTED_IDB_WRITE_FAILURE');
      if (opts.shouldAbort?.()) return { status: 'CRASH_ABORTED', errorCode: 'INJECTED_TX_ABORT' };
      return adapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev });
    },
  };
}

function countAllJewelsAndRelics(sess) {
  let socketedJewels = 0;
  const allGear = [...sess.inventory, ...(sess.stash ?? []), ...Object.values(sess.equippedBySlot), ...Object.values(sess.mercEquippedBySlot)];
  for (const it of allGear) {
    if (!it) continue;
    for (const s of it.sockets) {
      if (s.kind === 'jewel') socketedJewels += 1;
    }
  }
  return {
    totalJewels: sess.wallet.jewels.length + socketedJewels,
    totalRelics: (sess.wallet.relics ?? []).length + sess.relicSatchel.equippedRelics.length,
  };
}

function stepWaves(state, count, areaLevel) {
  let cur = state;
  for (let i = 0; i < count; i++) {
    const res = m.applyStashOrCombatIntentV41(cur, {
      kind: 'settle_wave_loot_v41', expectedRev: cur.rev, claimId: cur.claimWatermark + 1,
      areaLevel, goldGain: 250, dustGain: 2, rollEquipmentDrop: false, rollMaterialDrop: true,
    }, 50);
    assert.ok(res.next, `wave ${cur.claimWatermark + 1} failed: ${res.errorCode}`);
    cur = res.next;
  }
  return cur;
}

function testDropPoolsByDifficulty() {
  let st = m.createFreshPioneerSessionV41({
    accountId: 'l03_natural', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: '新档零起旅人', build: LV1_BUILD, rngSeed: 20261218,
  });
  assert.equal(st.wallet.jewels.length, 0);
  assert.equal((st.wallet.relics ?? []).length, 0);

  st = stepWaves(st, 200, 4);
  assert.equal(st.wallet.jewels.length, 0, 'alvl 4 yields 0 jewels');
  assert.equal((st.wallet.relics ?? []).length, 0, 'alvl 4 yields 0 relics');

  st = stepWaves(st, 500, 12);
  assert.ok((st.wallet.relics ?? []).length > 0, 'normal alvl >= 5 yields regular relics');
  assert.equal(st.wallet.jewels.length, 0, 'alvl < 24 yields 0 jewels');
  assert.equal((st.wallet.relics ?? []).filter((r) => r.isSunderRelic).length, 0, 'normal yields 0 sunders');

  st = stepWaves(st, 800, 30);
  assert.ok(st.wallet.jewels.some((j) => j.rarity === 'rare'), 'normal alvl >= 24 yields rare jewels');
  assert.equal(st.wallet.jewels.filter((j) => j.rarity === 'unique').length, 0, 'normal yields 0 unique facets');
  assert.equal((st.wallet.relics ?? []).filter((r) => r.isSunderRelic).length, 0, 'normal yields 0 sunders');

  st = { ...st, difficulty: 'nightmare', build: { ...LV90_BUILD, level: 65 } };
  st = stepWaves(st, 800, 65);
  assert.equal(st.wallet.jewels.filter((j) => j.rarity === 'unique').length, 0, 'nightmare yields 0 unique facets');
  assert.equal((st.wallet.relics ?? []).filter((r) => r.isSunderRelic).length, 0, 'nightmare yields 0 sunders');

  st = { ...st, difficulty: 'hell', build: LV90_BUILD };
  st = stepWaves(st, 12000, 85);
  const facets = st.wallet.jewels.filter((j) => j.rarity === 'unique');
  const sunders = (st.wallet.relics ?? []).filter((r) => r.isSunderRelic);
  assert.equal(new Set(facets.map((f) => f.label)).size, 21, 'hell alvl >= 55 reaches all 21 unique facets');
  assert.equal(new Set(sunders.map((r) => r.payload?.sunderElement)).size, 6, 'hell reaches all 6 sunder relics');
  assert.equal(new Set((st.wallet.relics ?? []).map((r) => r.relicDefId)).size, 28, 'hell reaches all 28 relic defs');
  const allUids = [...st.wallet.jewels.map((j) => j.jewelUid), ...(st.wallet.relics ?? []).map((r) => r.relicUid)];
  assert.equal(new Set(allUids).size, allUids.length, 'all dropped jewel/relic UIDs unique');
  return st;
}

function measureLiveLightDamage(sess, targetLightRes) {
  m.registerActiveV41SessionForHostV4(sess);
  m.bindV41SessionAccessorForLiveWorldV4(() => sess);
  m.projectV41LoadoutToHostGameV4(sess);
  const runtime = new m.V4LiveRuntimeSession({ accountId: 'l03_combat' });
  const slot = { difficulty: 'hell', level: 90, primaryMastery: 'storm_sorcery', battleTrackMode: 'expedition', gambitPreset: 'balanced' };
  const node = { act: 1, depth: 2, lvl: 90, type: 'combat', name: '地狱回廊' };
  const chronicle = { initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot, getCurrentDagNode: () => node, syncDagToLegacyMapNodes() {}, syncLedgerScopesAndSave() {} };
  m.Game.gambits = [];
  m.Game.combat = {
    tick: 0, hero: { hp: 5000, maxHp: 5000, mana: 500, maxMana: 500, mp: 500, maxMp: 500, state: 'idle', skillName: '', elapsed: 0, totalF: 10 },
    merc: { hp: 0, maxHp: 500, reviveTicks: 9999 }, belt: { rejuv: 0, heal: 0, mana: 0 }, enemies: [], recentDmgWindow: [],
  };
  m.spawnZoneWaveV4(chronicle, runtime);
  const uiE = m.Game.combat.enemies[0];
  const simE = runtime.getLiveWorld().enemies[0];
  uiE.hp = uiE.maxHp = simE.life = simE.maxLife = 80000;
  uiE.resistances = simE.resistances = [40, 40, 40, targetLightRes, 40, 40];
  uiE.rawLightRes = targetLightRes;
  uiE.resProfile = { phys: 40, fire: 40, cold: 40, light: targetLightRes, poison: 40, magic: 40 };
  uiE.atkDmg = simE.attackDamage = 0;
  m.Game.combat.enemies = [uiE];
  runtime.getLiveWorld().enemies = [simE];
  for (let f = 0; f < 30; f++) m.stepLiveCombatTickV4(chronicle, runtime);
  return 80000 - uiE.hp;
}

async function coldReloadSlot(idbHost, slotId = 'v41_normal_slot_1') {
  const fresh = new m.V41LiveSession({
    initialSession: m.createFreshPioneerSessionV41({ accountId: 'l03_natural', domain: 'normal', slotId, heroName: 'placeholder', build: LV1_BUILD }),
    catalog: m.FORMAL_CATALOG_V41,
    gateway: makeGateway(new m.IndexedDbV41StorageAdapter(idbHost.createBackend())),
  });
  assert.equal((await fresh.reloadFromGateway()).ok, true);
  return fresh;
}

async function testJewelFacetLifecycleWithColdReload(hellState) {
  const idbHost = m.createSimulatedIdbHostV41();
  const sess1 = new m.V41LiveSession({
    initialSession: JSON.parse(JSON.stringify(hellState)),
    catalog: m.FORMAL_CATALOG_V41,
    gateway: makeGateway(new m.IndexedDbV41StorageAdapter(idbHost.createBackend())),
  });
  const initCounts = countAllJewelsAndRelics(sess1.getSession());
  assert.equal((await sess1.commitIntent({
    kind: 'buy_vendor_base_v41', expectedRev: sess1.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 3,
  })).ok, true);
  const hostItemUid = sess1.getSession().inventory.at(-1).itemUid;
  assert.equal((await sess1.commitIntent({
    kind: 'equip_hero_item', expectedRev: sess1.getSession().rev, itemUid: hostItemUid, targetSlot: 'bodyArmor', smartSwap: true,
  })).ok, true);

  const rareJewel = sess1.getSession().wallet.jewels.find((j) => j.rarity === 'rare');
  const lightFacet = sess1.getSession().wallet.jewels.find((j) => j.rarity === 'unique' && (j.payload?.sourcePenetration?.[3] ?? 0) > 0);
  assert.ok(rareJewel && lightFacet);
  const baseDmg = measureLiveLightDamage(sess1, 50);
  assert.ok(baseDmg > 0);

  for (const j of [rareJewel, lightFacet]) {
    assert.equal((await sess1.commitIntent({
      kind: 'socket_item_v41', expectedRev: sess1.getSession().rev, itemUid: hostItemUid, insert: { kind: 'jewel', jewelUid: j.jewelUid },
    })).ok, true);
  }
  assert.equal(sess1.getSession().wallet.jewels.some((j) => j.jewelUid === rareJewel.jewelUid || j.jewelUid === lightFacet.jewelUid), false);
  assert.deepEqual(countAllJewelsAndRelics(sess1.getSession()), initCounts);
  const boostedDmg = measureLiveLightDamage(sess1, 50);
  assert.ok(boostedDmg > baseDmg, `facet+jewel boost ${boostedDmg} > ${baseDmg}`);

  const sess2 = await coldReloadSlot(idbHost);
  assert.deepEqual(countAllJewelsAndRelics(sess2.getSession()), initCounts);
  assert.equal(sess2.getSession().equippedBySlot.bodyArmor.sockets[0].jewel.jewelUid, rareJewel.jewelUid);
  assert.equal(sess2.getSession().equippedBySlot.bodyArmor.sockets[1].jewel.jewelUid, lightFacet.jewelUid);
  assert.equal(measureLiveLightDamage(sess2, 50), boostedDmg);

  assert.equal((await sess2.commitIntent({ kind: 'unsocket_clean_v41', expectedRev: sess2.getSession().rev, itemUid: hostItemUid, goldCost: 500 })).ok, true);
  assert.ok(sess2.getSession().wallet.jewels.some((j) => j.jewelUid === rareJewel.jewelUid));
  assert.ok(sess2.getSession().wallet.jewels.some((j) => j.jewelUid === lightFacet.jewelUid));
  assert.equal(measureLiveLightDamage(sess2, 50), baseDmg);
  return { idbHost, sess: sess2, initCounts };
}

async function testRelicLifecycleWithColdReload(idbHost, sess2, initCounts) {
  assert.equal((await sess2.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: sess2.getSession().rev, clearedDifficulty: 'nightmare' })).ok, true);
  const lightSunder = sess2.getSession().wallet.relics.find((r) => r.isSunderRelic && r.payload?.sunderElement === 'light');
  assert.ok(lightSunder);
  assert.equal(measureLiveLightDamage(sess2, 115), 0);
  assert.equal((await sess2.commitIntent({ kind: 'equip_relic', expectedRev: sess2.getSession().rev, relicUid: lightSunder.relicUid })).ok, true);
  assert.equal(sess2.getSession().wallet.relics.some((r) => r.relicUid === lightSunder.relicUid), false);
  const sunderedDmg = measureLiveLightDamage(sess2, 115);
  assert.ok(sunderedDmg > 0);

  const sess3 = await coldReloadSlot(idbHost);
  assert.deepEqual(countAllJewelsAndRelics(sess3.getSession()), initCounts);
  assert.equal(measureLiveLightDamage(sess3, 115), sunderedDmg);
  assert.equal((await sess3.commitIntent({ kind: 'unequip_relic', expectedRev: sess3.getSession().rev, relicUid: lightSunder.relicUid })).ok, true);
  assert.equal(measureLiveLightDamage(sess3, 115), 0);

  const sess4 = await coldReloadSlot(idbHost);
  assert.deepEqual(countAllJewelsAndRelics(sess4.getSession()), initCounts);
  assert.ok(sess4.getSession().wallet.relics.some((r) => r.relicUid === lightSunder.relicUid));
  assert.equal(sess4.getSession().relicSatchel.equippedRelics.length, 0);
}

async function testFailureInjectionConservation(hellState) {
  const idbHost = m.createSimulatedIdbHostV41();
  const adapter = new m.IndexedDbV41StorageAdapter(idbHost.createBackend());
  const flags = { throwErr: false, abortTx: false, leaseAlive: true };
  const sess = new m.V41LiveSession({
    initialSession: JSON.parse(JSON.stringify(hellState)), catalog: m.FORMAL_CATALOG_V41,
    gateway: makeGateway(adapter, { shouldThrow: () => flags.throwErr, shouldAbort: () => flags.abortTx }),
    captureWriteToken: () => (flags.leaseAlive ? () => flags.leaseAlive : null),
  });
  await sess.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: sess.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 2 });
  await sess.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: sess.getSession().rev, clearedDifficulty: 'nightmare' });
  const armorUid = sess.getSession().inventory.at(-1).itemUid;
  const jewel = sess.getSession().wallet.jewels[0];
  const relic = sess.getSession().wallet.relics[0];
  const baselineCounts = countAllJewelsAndRelics(sess.getSession());

  assert.equal((await sess.commitIntent({ kind: 'equip_relic', expectedRev: sess.getSession().rev, relicUid: 'forged_uid_999' })).errorCode, 'RELIC_NOT_OWNED');
  assert.equal((await sess.commitIntent({ kind: 'equip_relic', expectedRev: sess.getSession().rev, relicUid: relic.relicUid })).ok, true);
  assert.equal((await sess.commitIntent({ kind: 'equip_relic', expectedRev: sess.getSession().rev, relicUid: relic.relicUid })).errorCode, 'RELIC_NOT_OWNED');

  const ops = [
    () => ({ kind: 'socket_item_v41', expectedRev: sess.getSession().rev, itemUid: armorUid, insert: { kind: 'jewel', jewelUid: jewel.jewelUid } }),
    () => ({ kind: 'unequip_relic', expectedRev: sess.getSession().rev, relicUid: relic.relicUid }),
  ];
  for (const makeOp of ops) {
    const rev0 = sess.getSession().rev;
    assert.equal((await sess.commitIntent({ ...makeOp(), expectedRev: rev0 - 1 })).errorCode, 'STALE_REV');
    flags.throwErr = true;
    assert.equal((await sess.commitIntent(makeOp())).ok, false);
    flags.throwErr = false;
    flags.abortTx = true;
    assert.equal((await sess.commitIntent(makeOp())).ok, false);
    flags.abortTx = false;
    flags.leaseAlive = false;
    assert.equal((await sess.commitIntent(makeOp())).status, 'LEASE_CONTENTION');
    flags.leaseAlive = true;
    assert.equal(sess.getSession().rev, rev0);
    assert.deepEqual(countAllJewelsAndRelics(sess.getSession()), baselineCounts);
  }
  return { adapter, sess, flags };
}

async function testMultiSlotIsolationAndOfflineRetryDedup(adapter, sess, flags) {
  const slotNormB = new m.V41LiveSession({
    initialSession: m.createFreshPioneerSessionV41({ accountId: 'l03_natural', domain: 'normal', slotId: 'v41_normal_slot_2', heroName: '软核二号', build: LV90_BUILD, rngSeed: 111 }),
    catalog: m.FORMAL_CATALOG_V41, gateway: makeGateway(adapter),
  });
  const slotExp = new m.V41LiveSession({
    initialSession: m.createFreshPioneerSessionV41({ accountId: 'l03_natural', domain: 'expert', slotId: 'v41_expert_slot_1', heroName: '专家独行', build: LV90_BUILD, rngSeed: 222 }),
    catalog: m.FORMAL_CATALOG_V41, gateway: makeGateway(adapter),
  });
  assert.equal((await slotNormB.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: 0, claimId: 1, areaLevel: 30, goldGain: 777, rollEquipmentDrop: false, rollMaterialDrop: true })).ok, true);
  assert.equal((await slotExp.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: 0, claimId: 1, areaLevel: 30, goldGain: 999, rollEquipmentDrop: false, rollMaterialDrop: true })).ok, true);
  const loadedA = await adapter.loadSlot({ accountId: 'l03_natural', domain: 'normal', slotId: 'v41_normal_slot_1' });
  const loadedB = await adapter.loadSlot({ accountId: 'l03_natural', domain: 'normal', slotId: 'v41_normal_slot_2' });
  const loadedE = await adapter.loadSlot({ accountId: 'l03_natural', domain: 'expert', slotId: 'v41_expert_slot_1' });
  assert.equal(loadedB.envelope.wallet.gold, 300 + 777);
  assert.equal(loadedE.envelope.wallet.gold, 300 + 999);
  assert.equal(loadedE.envelope.domain, 'expert');
  assert.notEqual(loadedA.envelope.wallet.jewels.length, loadedB.envelope.wallet.jewels.length);
  assert.equal(loadedE.envelope.wallet.jewels.length, 0);

  const startWm = sess.getSession().claimWatermark;
  for (let b = 1; b <= 5; b++) {
    if (b === 3) flags.abortTx = true;
    const r = await sess.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: sess.getSession().rev, claimId: startWm + b,
      areaLevel: 85, goldGain: 100, rollEquipmentDrop: false, rollMaterialDrop: true,
    });
    flags.abortTx = false;
    if (b === 3) {
      assert.equal(r.ok, false);
      const replay = await sess.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: sess.getSession().rev, claimId: startWm + 2,
        areaLevel: 85, goldGain: 100, rollEquipmentDrop: false, rollMaterialDrop: true,
      });
      assert.equal(replay.errorCode, 'DUPLICATE_OR_STALE_CLAIM_WATERMARK');
      assert.equal((await sess.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: sess.getSession().rev, claimId: startWm + 3,
        areaLevel: 85, goldGain: 100, rollEquipmentDrop: false, rollMaterialDrop: true,
      })).ok, true);
    } else {
      assert.equal(r.ok, true);
    }
  }
  const allDropUids = [
    ...sess.getSession().wallet.jewels.map((j) => j.jewelUid),
    ...(sess.getSession().wallet.relics ?? []).map((r) => r.relicUid),
    ...sess.getSession().relicSatchel.equippedRelics.map((r) => r.relicUid),
  ];
  assert.equal(new Set(allDropUids).size, allDropUids.length);
}

console.log('Chromium Lv1 → Hell:', await auditProgression());
const hellState = testDropPoolsByDifficulty();
const { idbHost, sess: sessAfterJewel, initCounts } = await testJewelFacetLifecycleWithColdReload(hellState);
await testRelicLifecycleWithColdReload(idbHost, sessAfterJewel, initCounts);
const { adapter, sess: faultSess, flags } = await testFailureInjectionConservation(hellState);
await testMultiSlotIsolationAndOfflineRetryDedup(adapter, faultSess, flags);
const e01Summary = await runE01E02CrossProcessPersistenceTest(m);
console.log(
  `[V4.1 Jewel/Relic/E01 Lifecycle GREEN] Chromium progression + isolated drop pools (21 facets, 6 sunders, 28 relics), cold-reload socket/relic combat proofs, fault/CAS/lease conservation, multi-slot/domain isolation, offline retry dedup & E01/E02 cross-process persistence (${e01Summary.verifiedSignatureUniques} sig uniques + set ${e01Summary.verifiedSetId}, poison ${e01Summary.poisonBaselineFrames}f/${e01Summary.poisonBaselineDmg} -> ${e01Summary.poisonEquippedFrames}f/${e01Summary.poisonEquippedDmg}) ALL PASSED.`,
);
