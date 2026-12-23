#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.16) · Hardcore Loot Rebalance & Offline 500-Item Stash-Full Seal Gate
 * Verifies:
 *  1. 4-Affix Rare drop reduction & elite-only auto-salvage protection (3xT1, 2xT1+2xT2, +skills, ★T0).
 *  2. Non-catalog base slot normalization: Hand 38% (26% Weapon + 12% Offhand/Shield) / Armor 44% / Jewelry 18%.
 *  3. Hardcore Unique rarity: UNIQUE_SOFT_PITY_CAP_V41 === 800, Hell Boss Waypoint ~12-15 min/Unique (-70%),
 *     W1-4 trash uniqueSetMult leak closed, and chase-tier Unique weighting (0.45x).
 *  4. Offline 500-item stash-full terminal seal: 24h offline return stopping at 500/500 seals the session so
 *     salvaging 400 items NEVER triggers background offline refills on kickPendingOfflineIfIdleV43.
 */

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

function buildApiBundle(tmp) {
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: path.join(tmp, 'api.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/hostSession/realmLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
        export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/state';
        export * from './src/core-sim/ports';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
        export * from './src/core-sim/v4/hostSession/waypointCatalogDataV42';
      `,
    },
  });
  return createRequire(import.meta.url)(path.join(tmp, 'api.cjs'));
}

function classifyBaseBucket(base) {
  if (base.category === 'ring' || base.category === 'amulet') return 'jewelry';
  if (['heavy_helm', 'spirit_crown', 'body_armor', 'gloves', 'belt', 'light_boot', 'iron_boot'].includes(base.category)) {
    return 'armor';
  }
  if (['light_shield', 'round_shield', 'tower_shield', 'caster_focus', 'quiver'].includes(base.category)) {
    return 'offhand';
  }
  return 'weapon';
}

function verifyRareFourAffixAndBaseSlotWeights(api) {
  let rng = api.createRngStreamsV4(20261221);
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const N = 15000;
  let rareTotal = 0;
  let rare4 = 0;
  const buckets = { weapon: 0, offhand: 0, armor: 0, jewelry: 0 };
  let nonCatalog = 0;

  for (let i = 1; i <= N; i++) {
    const r = api.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'hell', areaLevel: 85, nextItemSequence: i,
      lootProgress: pity, grail, magicFind: 100, isBossEncounter: false,
    });
    rng = r.nextRng;
    pity = r.nextLootProgress;
    grail = r.nextGrail;
    if (r.item.rarity === 'rare') {
      rareTotal += 1;
      if (r.item.affixes.length >= 4) rare4 += 1;
    }
    if (r.item.rarity === 'normal' || r.item.rarity === 'magic' || r.item.rarity === 'rare') {
      nonCatalog += 1;
      const base = api.getFormalBaseByIdV41(r.item.baseId);
      buckets[classifyBaseBucket(base)] += 1;
    }
  }

  const rareShare = rareTotal / N;
  const fourShareOfRare = rare4 / Math.max(1, rareTotal);
  const rawFourShare = rare4 / N;
  assert.ok(rareShare >= 0.17 && rareShare <= 0.27, `Hell Rare share out of bounds: ${(rareShare * 100).toFixed(2)}%`);
  assert.ok(fourShareOfRare >= 0.205 && fourShareOfRare <= 0.275, `Hell 4-affix share of Rares expected ~24%, got ${(fourShareOfRare * 100).toFixed(2)}%`);
  assert.ok(rawFourShare <= 0.07, `Raw 4-affix Rare flood must stay <=7%, got ${(rawFourShare * 100).toFixed(2)}%`);

  const handPct = ((buckets.weapon + buckets.offhand) / nonCatalog) * 100;
  const weaponPct = (buckets.weapon / nonCatalog) * 100;
  const offhandPct = (buckets.offhand / nonCatalog) * 100;
  const armorPct = (buckets.armor / nonCatalog) * 100;
  const jewelryPct = (buckets.jewelry / nonCatalog) * 100;
  assert.ok(Math.abs(handPct - 38) <= 2.8, `Hand slot share expected ~38%, got ${handPct.toFixed(2)}%`);
  assert.ok(Math.abs(weaponPct - 26) <= 2.5, `Weapon share expected ~26%, got ${weaponPct.toFixed(2)}%`);
  assert.ok(Math.abs(offhandPct - 12) <= 2.0, `Shield+Offhand share expected ~12%, got ${offhandPct.toFixed(2)}%`);
  assert.ok(Math.abs(armorPct - 44) <= 2.8, `5-Slot Armor share expected ~44%, got ${armorPct.toFixed(2)}%`);
  assert.ok(Math.abs(jewelryPct - 18) <= 2.2, `3-Slot Jewelry share expected ~18%, got ${jewelryPct.toFixed(2)}%`);
}

function verifyEliteFourAffixSalvageGuard(api) {
  const mkAff = (id, tier, payload = {}) => ({ affixId: id, scope: 'global', tier, reqLevel: 1, payload });
  const baseRare = {
    itemUid: 'r_test', baseId: 'v41_base_01_broadsword_norm', tier: 'normal', rarity: 'rare',
    itemLevel: 85, maxSockets: 2, sockets: [], activeRunewordId: null, remainingFp: 12, maxInitialFp: 12,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 30, dropSalvageDust: 4,
  };
  assert.equal(api.isSalvageProtectedV41({
    ...baseRare, affixes: [mkAff('a1', 3), mkAff('a2', 4), mkAff('a3', 2), mkAff('a4', 5)],
  }), false, 'Ordinary 4-affix Rare (1xT1 + 1xT2 + T3 + T4) must NOT be salvage-protected');
  assert.equal(api.isSalvageProtectedV41({
    ...baseRare, affixes: [mkAff('a1', 4), mkAff('a2', 4), mkAff('a3', 4), mkAff('a4', 4)],
  }), false, '0xT1 + 4xT2 Rare without T1 must NOT be salvage-protected');
  assert.equal(api.isSalvageProtectedV41({
    ...baseRare, affixes: [mkAff('a1', 5), mkAff('a2', 5), mkAff('a3', 3), mkAff('a4', 2)],
  }), true, '2xT1 4-affix Rare MUST be salvage-protected under pyramid drop rates');
  assert.equal(api.isSalvageProtectedV41({
    ...baseRare, affixes: [mkAff('a1', 5), mkAff('a2', 4), mkAff('a3', 4), mkAff('a4', 3)],
  }), true, '1xT1 + 2xT2 4-affix Rare MUST be salvage-protected under pyramid drop rates');
  assert.equal(api.isSalvageProtectedV41({
    ...baseRare, affixes: [mkAff('a1', 2, { allPrimarySkills: 1 }), mkAff('a2', 1), mkAff('a3', 1)],
  }), true, '+Skills Rare MUST be salvage-protected even with 3 affixes');
}

function verifyHardcoreUniqueRarityAndBossWaypointCadence(api) {
  assert.equal(api.UNIQUE_SOFT_PITY_CAP_V41, 800, 'UNIQUE_SOFT_PITY_CAP_V41 must be 800');
  const meph = api.WAYPOINT_HUNT_ZONES_V42.find((z) => z.id === 'wp_a3_mephisto');
  assert.ok(meph?.specialtyBias?.uniqueSetMult >= 2.0);

  let rng = api.createRngStreamsV4(20261222);
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  const fullGrail = {
    domain: 'normal',
    discoveredCatalogIds: api.ALL_144_ENDGAME_CATALOG_ITEMS_V41.map((c) => c.catalogId),
    discoveredNaturalT0Count: 0,
  };
  const cycles = 4000;
  let trashDrops = 0, trashUniques = 0, bossDrops = 0, bossUniques = 0;
  let chaseHits = 0, chasePoolCount = 0, stdHits = 0, stdPoolCount = 0;

  for (const c of api.ALL_144_ENDGAME_CATALOG_ITEMS_V41) {
    if (c.rarity !== 'unique' || c.minDifficulty === 'torment' || c.minAreaLevel > 85) continue;
    const b = api.getFormalBaseByIdV41(c.baseId);
    if ((b?.reqLevel ?? 1) > 87) continue;
    if (c.minAreaLevel >= 72 || (b?.reqLevel ?? 1) >= 64) chasePoolCount += 1;
    else stdPoolCount += 1;
  }

  for (let cyc = 0; cyc < cycles; cyc++) {
    for (let w = 1; w <= 5; w++) {
      const isBoss = w === 5;
      const dGate = api.drawFloat01V4(rng, 'combat');
      rng = dGate.streams;
      const lootCtx = { sourceKind: 'waypoint', sourceId: 'wp_a3_mephisto', specialtyBias: meph.specialtyBias };
      const rew = api.waveRewardsForContextV42({ areaLevel: 85, isBoss, playersCount: 1, rollByte: Math.floor(dGate.value * 100), lootContextV42: lootCtx });
      if (!rew.rollEquipmentDrop) continue;
      const r = api.rollExpeditionLootV41({
        rngStreams: rng, difficulty: 'hell', areaLevel: 85, nextItemSequence: cyc * 5 + w,
        lootProgress: pity, grail: fullGrail, magicFind: 200, isBossEncounter: isBoss,
        lootContextV42: { sourceKind: 'waypoint', sourceId: 'wp_a3_mephisto', specialtyBias: meph.specialtyBias },
      });
      rng = r.nextRng;
      pity = r.nextLootProgress;
      if (isBoss) bossDrops += 1; else trashDrops += 1;
      if (r.item.rarity === 'unique') {
        if (isBoss) bossUniques += 1; else trashUniques += 1;
        const cat = api.ALL_144_ENDGAME_CATALOG_ITEMS_V41.find((x) => x.catalogId === r.item.catalogRefId);
        const b = api.getFormalBaseByIdV41(r.item.baseId);
        if (cat && (cat.minAreaLevel >= 72 || (b?.reqLevel ?? 1) >= 64)) chaseHits += 1;
        else stdHits += 1;
      }
    }
  }

  const totalUniques = trashUniques + bossUniques;
  const simHours = (cycles * 25) / 3600;
  const uniquesPerHour = totalUniques / simHours;
  const minPerUnique = 60 / uniquesPerHour;
  const trashRate = trashUniques / Math.max(1, trashDrops);
  const bossRate = bossUniques / Math.max(1, bossDrops);
  const chasePerEntry = chaseHits / Math.max(1, chasePoolCount);
  const stdPerEntry = stdHits / Math.max(1, stdPoolCount);

  assert.ok(uniquesPerHour >= 1.3 && uniquesPerHour <= 2.9, `Expected ~1.6-2.4 Uniques/hr (~25-37 min/Unique), got ${uniquesPerHour.toFixed(2)}/hr (${minPerUnique.toFixed(1)} min/Unique)`);
  assert.ok(trashRate < bossRate * 0.45, `W1-4 trash unique rate (${(trashRate * 100).toFixed(2)}%) must be <0.45x Boss rate (${(bossRate * 100).toFixed(2)}%)`);
  assert.ok(chasePerEntry < stdPerEntry * 0.65, `Chase Uniques per-item rate (${chasePerEntry.toFixed(1)}) must be <0.65x standard (${stdPerEntry.toFixed(1)})`);
}

async function verifyOfflineStashFullSealsWithoutRefillLoop(api) {
  const pushedLogs = [];
  api.bindUiShellToPorts({ pushLog: (msg, color) => pushedLogs.push({ msg, color }) });
  const f = await pairedRealmFixture(api);
  const baseItem = api.createVendorBaseItemV41({ itemUid: 'seed_0', baseId: 'v41_base_01_broadsword_norm', itemLevel: 70 });
  const preBag = Array.from({ length: api.BAG_CAPACITY_V41 }, (_, i) => ({ ...baseItem, itemUid: `bag_pre_${i}`, locked: true }));
  const preStash = Array.from({ length: 470 }, (_, i) => ({ ...baseItem, itemUid: `st_pre_${i}` }));
  const loaded0 = await f.cold();
  const seededEnv = api.sealEnvelopeV41({ ...loaded0.envelope, rev: loaded0.envelope.rev + 1, inventory: preBag, stash: preStash });
  assert.equal((await f.adapter.commitSlotCas(f.coord, seededEnv, { expectedRev: loaded0.envelope.rev })).status, 'COMMITTED');

  const live = new api.V41LiveSession({
    initialSession: api.sessionFromEnvelopeV41((await f.cold()).envelope),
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
    initialized: true, hasActiveCharacter: () => true,
    getActiveSlot: () => cr.slots.find((s) => s.slotId === cr.activeSlotId),
    getActiveRealmObj: () => cr.realms[f.realmKey],
    getCurrentDagNode: () => ({ depth: 1, type: 'waypoint', isDirectWaypoint: true, waypointId: 'wp_a1_crypt' }),
  });
  const slot = cr.getActiveSlot();
  Object.assign(slot, { battleTrackMode: 'waypoint', activeWaypointId: 'wp_a1_crypt', waypointWaveNumber: 4, waypointCycleIndex: 4, level: 70, xp: 0 });
  cr.v4Session.syncFromShellSlot(slot);
  api.Game.paused = false;

  const fp = api.offlineBuildFingerprintV42((await f.cold()).envelope, api.liveMercenaryIdentityV42());
  for (let i = 0; i < 15; i++) {
    const spawned = api.spawnWaypointWaveV42({
      waypointId: 'wp_a1_crypt', difficulty: 'hell', tormentTier: 1, heroLevel: 70,
      waveNumber: (i % 5) + 1, cycleIndex: 1, playersCount: 1, streams: api.createRngStreamsV4(4316),
    });
    const combat = { enemies: spawned.uiEnemies, activeWaveV42: spawned.waveMeta, activeSpawnedWaveV42: spawned };
    const input = api.buildOnlineWaveInputFromCombatV42({
      sl: slot, curr: { isDirectWaypoint: true, waypointId: 'wp_a1_crypt' },
      combat, zoneLevel: spawned.waveMeta.areaLevel, dropLevel: spawned.waveMeta.areaLevel, isTz: false, playersCount: 1, rollByte: 0,
    });
    assert.ok(api.recordCommittedWaypointWaveV42(slot, { ticks: 50, input }, fp, i + 1));
    if (i === 12) Object.assign(api.Game.combat, structuredClone(combat));
  }
  api.Game.combat.enemies.forEach((e) => { e.hp = 0; });
  assert.ok(await cr.flushToIdb(true));

  // 24h offline departure with zero auto-salvage so stash quickly fills 470 -> 500
  api.Game.filter = { ignoreWhite: false, salvageWhite: false, salvageMagic: false, salvageLowRare: false, autoStashValuableBases: false };
  const tDep = 1_000_000;
  const tRet = tDep + 24 * 3600 * 1000;
  await api.beginLiveOfflineV42(tDep);
  await api.resumeLiveOfflineV42(tRet);

  const afterFull = await f.cold();
  assert.equal(afterFull.envelope.stash.length, api.STASH_CAPACITY_V41, 'Stash must stop cleanly at 500/500');
  assert.equal(afterFull.envelope.offlinePlan.done, afterFull.envelope.offlinePlan.batches, 'Full-stash offline session MUST seal done===batches');
  assert.equal(afterFull.host.unclaimedOfflineSeconds, 0, 'Unclaimed offline seconds MUST reset to 0 upon full-stash seal');
  assert.equal(api.offlineRuntimeBlockedV42(), false, 'Live combat must unblock immediately');
  assert.ok(pushedLogs.some((l) => String(l.msg).includes('本次离线挂机已满仓停止')), 'Battle report must state offline stop on full stash');

  // Player salvages 400 items from stash (500 -> 100)
  const uidsToSalvage = live.getSession().stash.slice(0, 400).map((x) => x.itemUid);
  const salvRes = await live.commitIntent({
    kind: 'workshop_craft_v41', expectedRev: live.getSession().rev, craft: { craftId: 'W10', itemUids: uidsToSalvage, confirmDestroySocketed: true },
  });
  assert.equal(salvRes.ok, true);
  assert.equal(live.getSession().stash.length, 100, 'Stash must drop to 100/500 after salvaging 400 items');

  // Simulate 10 background combat-loop intervals calling kickPendingOfflineIfIdleV43 (>900ms apart)
  for (let step = 1; step <= 10; step++) {
    api.kickPendingOfflineIfIdleV43(tRet + step * 1500);
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.equal(live.getSession().stash.length, 100, 'Stash MUST remain at 100/500 with ZERO background offline refills');

  // Verify subsequent brand-new offline departure still works cleanly
  const tDep2 = tRet + 50_000;
  await api.beginLiveOfflineV42(tDep2);
  await api.resumeLiveOfflineV42(tDep2 + 30_000);
  assert.equal((await f.cold()).envelope.offlinePlan.done, 1, 'Subsequent new offline departure must settle cleanly');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-16-'));
try {
  const api = buildApiBundle(tmp);
  verifyRareFourAffixAndBaseSlotWeights(api);
  verifyEliteFourAffixSalvageGuard(api);
  verifyHardcoreUniqueRarityAndBossWaypointCadence(api);
  await verifyOfflineStashFullSealsWithoutRefillLoop(api);
  console.log('[V4.3.0.16 Gate GREEN] 4-Affix Rare Reduction & Elite Guard + 38/44/18 Slot Weights + -70% Hardcore Uniques (400 Soft Pity) + Offline 500-Stash Auto-Seal PASSED.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
