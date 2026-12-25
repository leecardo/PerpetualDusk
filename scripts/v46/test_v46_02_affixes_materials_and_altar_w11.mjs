#!/usr/bin/env node
/**
 * PerpetualDusk V4.6-M02 Gate · 99 Bases (Prototype-Split Drop Weight), 109 Affix Pool
 * (`incompatibleMutexGroups` & Single-Scalar Derived Stats), 2 Special Materials
 * (`miasmaEssence` / `stygianSigil` Online/Offline/Realm Gating) & Altar `W11` Direct Forge
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { killedCheckpoint, pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';
import { liveFor } from '../v42/offline_fixture.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

function near(actual, expected, msg, eps = 1e-5) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

function loadApi() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v46-02-'));
  try {
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    const out = join(tmp, 'bundle.cjs');
    buildSync({
      platform: 'node',
      bundle: true,
      outfile: out,
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: root,
        contents: `
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/itemization/affixesPhysicalAndAilmentV43';
          export * from './src/core-sim/v4/itemization/realmRewardsV42';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/offlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterWavesV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterRewardsV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
          export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4';
          export * from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4';
          export * from './src/ui-shell/controllers/v41ItemFormatterZh';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
          export * from './src/storage-adapter/v41/envelopeValidatorV41';
        `,
      },
    });
    return createRequire(import.meta.url)(out);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function test99BasesAndPrototypeSplitDropWeights(api) {
  const audit = api.auditM1CatalogSchemaV41();
  assert.equal(audit.ok, true, audit.errors.join('; '));
  assert.equal(audit.baseCount, 99);
  assert.equal(audit.prototypeCount, 33);
  assert.equal(audit.affixFamilyCount, 109);

  // Verify base_31, base_32, base_33 exact specs (§4.1)
  const b31Eli = api.getFormalBaseByIdV41('v41_base_31_hex_skull_eli');
  assert.ok(b31Eli && b31Eli.category === 'caster_focus' && b31Eli.maxSockets === 2);
  assert.equal(b31Eli.implicitPayload.ailmentMagnitudePct, 22);
  assert.equal(b31Eli.implicitPayload.resistances[4], 25);

  const b32Norm = api.getFormalBaseByIdV41('v41_base_32_herald_shield_norm');
  const b32Exc = api.getFormalBaseByIdV41('v41_base_32_herald_shield_exc');
  const b32Eli = api.getFormalBaseByIdV41('v41_base_32_herald_shield_eli');
  assert.deepEqual([b32Norm.maxSockets, b32Exc.maxSockets, b32Eli.maxSockets], [2, 3, 4], 'base_32 sockets [2,3,4]');
  near(b32Eli.baseBlockChance, 0.30, 'base_32 30% block');
  assert.ok((b32Norm.reqStats.str ?? 0) === 14 && (b32Norm.reqStats.ene ?? 0) === 12, 'base_32 dual STR/ENE req');
  assert.deepEqual(b32Eli.implicitPayload.resistances, [0, 22, 22, 22, 22, 0]);

  const b33Eli = api.getFormalBaseByIdV41('v41_base_33_shadow_claw_eli');
  assert.ok(b33Eli && b33Eli.category === 'claw' && b33Eli.maxSockets === 3);
  near(b33Eli.implicitPayload.weaponParryChance, 0.12, 'base_33 12% parry');
  assert.equal(b33Eli.implicitPayload.dualAilmentReactionPct, 16);

  // Verify prototype-split drop weights: claw, caster_focus & round_shield do NOT double vs single-proto siblings!
  let rng = api.createRngStreamsV4(460201);
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const byCat = {};
  const byProto = {};
  const N = 2400;
  for (let i = 1; i <= N; i++) {
    const r = api.rollExpeditionLootV41({
      rngStreams: rng, magicFind: 0, difficulty: 'hell', areaLevel: 84,
      nextItemSequence: i, lootProgress: pity, grail,
    });
    rng = r.nextRng; pity = r.nextLootProgress; grail = r.nextGrail;
    if (r.item.rarity === 'unique' || r.item.rarity === 'set' || r.item.rarity === 'monster_infrequent') continue;
    const b = api.getFormalBaseByIdV41(r.item.baseId);
    byCat[b.category] = (byCat[b.category] ?? 0) + 1;
    byProto[b.prototypeId] = (byProto[b.prototypeId] ?? 0) + 1;
  }
  assert.ok(byProto.proto_04_claw > 5 && byProto.proto_33_shadow_claw > 5, 'Both claw prototypes must drop');
  assert.ok(byProto.proto_18_focus > 8 && byProto.proto_31_hex_skull > 8, 'Both focus prototypes must drop');
  assert.ok(byProto.proto_20_shield_round > 8 && byProto.proto_32_herald_shield > 8, 'Both round_shield prototypes must drop');
  // Claw total share should match one_hand_sword (~1x, never 2x)
  const clawToSword = byCat.claw / Math.max(1, byCat.one_hand_sword);
  assert.ok(clawToSword > 0.60 && clawToSword < 1.50, `Claw category share must stay ~1x one_hand_sword, got ${clawToSword.toFixed(2)}`);
  const roundToLightShield = byCat.round_shield / Math.max(1, byCat.light_shield);
  assert.ok(roundToLightShield > 0.60 && roundToLightShield < 1.50, `round_shield share must stay ~1x light_shield, got ${roundToLightShield.toFixed(2)}`);
}

function test109AffixesMutexAndDerivedLoadout(api) {
  assert.equal(api.auditAllRecipesLocalNonArbitrageV41().ok, true);
  // 1. Bidirectional incompatibleMutexGroups on 103 (v46_aff_max_elem_ward)
  const f103 = api.getAffixFamilyByIdV41('v46_aff_max_elem_ward');
  const fFire = api.getAffixFamilyByIdV41('v41_aff_max_fire_res');
  const fCold = api.getAffixFamilyByIdV41('v41_aff_max_cold_res');
  const fLight = api.getAffixFamilyByIdV41('v41_aff_max_light_res');
  const fPois = api.getAffixFamilyByIdV41('v41_aff_max_poison_res');
  const fMag = api.getAffixFamilyByIdV41('v43_aff_max_magic_res');
  assert.equal(f103.isCoreNaturalT0Eligible, false);
  assert.equal(api.areAffixFamiliesMutexConflictingV46(f103, fFire), true);
  assert.equal(api.areAffixFamiliesMutexConflictingV46(fFire, f103), true);
  assert.equal(api.areAffixFamiliesMutexConflictingV46(f103, fCold), true);
  assert.equal(api.areAffixFamiliesMutexConflictingV46(f103, fLight), true);
  assert.equal(api.areAffixFamiliesMutexConflictingV46(fFire, fCold), false, 'Two single-elem max-res affixes must still coexist');
  assert.equal(api.areAffixFamiliesMutexConflictingV46(f103, fPois), false, '103 coexists with poison max res');
  assert.equal(api.areAffixFamiliesMutexConflictingV46(f103, fMag), false, '103 coexists with magic max res');

  // 2. Single-scalar derived secondary stats & overcap regen (+36/s hard cap)
  const p100 = api.getAffixFamilyByIdV41('v46_aff_bleed_poison_short').buildPayload(34);
  assert.equal(p100.bleedDurationRedPct, 34);
  assert.equal(p100.poisonDurationRedPct, 34);
  assert.equal(p100.lifeRegenPerSec, 17);
  const p101 = api.getAffixFamilyByIdV41('v46_aff_frostbite_ward').buildPayload(46);
  assert.equal(p101.frostbiteSlowRedPct, 46);
  assert.equal(p101.frostbiteManaRedPct, 46);
  const p108 = api.getAffixFamilyByIdV41('v46_aff_shadow_clone_inc').buildPayload(26);
  near(p108.shadowCloneDamageInc, 0.26, 'shadowCloneDamageInc');
  near(p108.weaponParryChance, 0.05, 'round(26/5)/100 = 0.05 parry');
  const p109 = api.getAffixFamilyByIdV41('v46_aff_fade_conversion').buildPayload(0.16);
  near(p109.fadeConversionAffixPct, 0.16, 'fadeConversionAffixPct');
  assert.equal(p109.dodgeRecoveryPct, 13, 'round(16 * 0.8) = 13 dodgeRecoveryPct');

  // Compile loadout with 104 overcap regen in Hell (-100 pen, raw 235 each on 4 elems => 60 overcap/elem => 240 overcap => 60*1.20=72 capped at +36/s!)
  const sess = api.createFreshPioneerSessionV41({
    accountId: 'acc', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: 'M02Test',
    build: {
      level: 85, normalMilestonesCleared: 15, primaryClassId: 'c5_paladin', primaryMasteryId: '5A',
      primaryPoints: { P: 10, Q: 10, T: 10, U: 10 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 80, dex: 40, vit: 120, ene: 40 }, activeSlotReplacements: [],
    },
  });
  const armorItem = {
    itemUid: 'v41_item_1', baseId: 'v41_base_26_body_armor_eli', tier: 'elite', rarity: 'rare', itemLevel: 85,
    maxSockets: 4, sockets: [], activeRunewordId: null, remainingFp: 20, maxInitialFp: 30, corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false, totalGoldInvested: 0, totalDustInvested: 0,
    dropSalvageGold: 50, dropSalvageDust: 3,
    affixes: [
      { affixId: 'v46_aff_overcap_regen', scope: 'global_character', tier: 5, reqLevel: 76, payload: { overcapRegenPer4Pts: 1.20, resistances: [0, 230, 230, 230, 230, 0] } },
      { affixId: 'v46_aff_dot_mitigation', scope: 'global_character', tier: 5, reqLevel: 72, payload: { dotMitigationPct: 20 } },
    ],
  };
  const snap = api.compileLoadoutToBattleWorldV4({
    build: sess.build, equippedBySlot: { bodyArmor: armorItem }, relicSatchel: sess.relicSatchel,
    catalog: api.FORMAL_CATALOG_V41, difficulty: 'hell',
  });
  assert.equal(snap.v46Stats.overcapRegenApplied, 36, 'Overcap regen must hard-cap at +36/s');
  near(snap.v46Stats.gearDotMitigationRatio, 0.20, 'Gear DoT mitigation ratio');
}

async function testSpecialMaterialsOnlineOfflineDedupeAndRealmResume(api) {
  // 1. NM Baal: fixed +1 miasmaEssence online & waypoint-offline, 0 on expedition offline!
  const rng0 = api.createRngStreamsV4(9001);
  const nmWpOff = api.planSingleWaveSettlementV42({
    sourceKind: 'waypoint', waypointId: 'wp_a5_baal', difficulty: 'nightmare', heroLevel: 58,
    zoneLevel: 58, dropLevel: 58, isTz: false, waveNumber: 5, isFinalWave: true, isBossWave: true,
    playersCount: 1, killedEliteCount: 0, killedBossCount: 1, killedBossId: 'boss_act5_baal',
    isOnline: false, rollByte: 50,
  });
  const rNmWp = api.resolveV46SpecialMaterialsV46({ difficulty: 'nightmare', lootContextV42: nmWpOff.lootContextV42, rngStreams: rng0 });
  assert.equal(rNmWp.miasmaGain, 1, 'NM Baal waypoint offline must drop 1 miasmaEssence (not blocked by Hell gate)');
  assert.deepEqual(rNmWp.nextRng, rng0, 'Fixed 1 drop must consume 0 RNG draws');

  const nmExpOff = api.planSingleWaveSettlementV42({
    sourceKind: 'expedition', difficulty: 'nightmare', heroLevel: 58, zoneLevel: 58, dropLevel: 58,
    isTz: false, waveNumber: 1, isFinalWave: true, isBossWave: true, playersCount: 1,
    killedEliteCount: 0, killedBossCount: 1, killedBossId: 'boss_act5_baal', isOnline: false, rollByte: 50,
  });
  assert.equal(api.resolveV46SpecialMaterialsV46({ difficulty: 'nightmare', lootContextV42: nmExpOff.lootContextV42, rngStreams: rng0 }).miasmaGain, 0,
    'Expedition Act Boss offline must yield 0 miasmaEssence');

  // 2. Online gating for Elite packs & TZ, plus deduplication (Act Boss > Elite Pack / TZ)
  let eliteOnlineHits = 0, tzOnlineHits = 0;
  let rng = api.createRngStreamsV4(777);
  for (let i = 0; i < 600; i++) {
    const pEliteOff = api.planSingleWaveSettlementV42({
      sourceKind: 'waypoint', waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 3, heroLevel: 85,
      zoneLevel: 85, dropLevel: 85, isTz: true, waveNumber: 2, isFinalWave: false, isBossWave: false,
      playersCount: 1, killedEliteCount: 3, killedBossCount: 0, killedBossId: null,
      isOnline: false, hasDotOrElemEnchantedElitePack: true, rollByte: 10,
    });
    const rOff = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: pEliteOff.lootContextV42, rngStreams: rng });
    assert.equal(rOff.miasmaGain, 0, 'Offline elite pack must NEVER drop miasmaEssence');
    assert.equal(rOff.sigilGain, 0, 'Offline frozen isTz must NEVER drop stygianSigil');

    const pOn = api.planSingleWaveSettlementV42({ ...pEliteOff.input, isOnline: true });
    const rOn = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: pOn.lootContextV42, rngStreams: rng });
    rng = rOn.nextRng;
    eliteOnlineHits += rOn.miasmaGain;
    tzOnlineHits += rOn.sigilGain;
  }
  assert.ok(eliteOnlineHits >= 45 && eliteOnlineHits <= 105, `WT3 12% elite pack miasma expected ~72/600, got ${eliteOnlineHits}`);
  assert.ok(tzOnlineHits >= 6 && tzOnlineHits <= 38, `Online TZ 3% sigil expected ~18/600, got ${tzOnlineHits}`);

  // Dedupe: Hell Mephisto + isTzOnline consumes ONLY 1 draw (no 3% TZ fallback when 25% boss roll misses!)
  const mephTz = api.planSingleWaveSettlementV42({
    sourceKind: 'waypoint', waypointId: 'wp_a3_mephisto', difficulty: 'hell', tormentTier: 0, heroLevel: 85,
    zoneLevel: 85, dropLevel: 85, isTz: true, waveNumber: 5, isFinalWave: true, isBossWave: true,
    playersCount: 1, killedEliteCount: 1, killedBossCount: 1, killedBossId: 'boss_act3_mephisto',
    isOnline: true, hasDotOrElemEnchantedElitePack: false, rollByte: 10,
  });
  const oneDraw = api.drawFloat01V4(rng0, 'lootAndForge').streams;
  const mephOut = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: mephTz.lootContextV42, rngStreams: rng0 });
  assert.deepEqual(mephOut.nextRng, oneDraw, 'Act Boss + TZ same material must deduplicate to a single RNG draw');

  // 3. Envelope validation & Uber Tristram full-stash deferred +1 stygianSigil resume
  const fx = await pairedRealmFixture(api, { domain: 'normal' });
  const badEnv = { ...(await fx.cold()).envelope, wallet: { ...(await fx.cold()).envelope.wallet, miasmaEssence: -1 } };
  assert.equal(api.validateEnvelopeStructureV41(badEnv).ok, false, 'Negative miasmaEssence must fail validation');

  await api.openRealmEncounterV42(fx.context('uber-m02', 0), fx.request('uber_tristram'));
  // Fill bag (48) + stash (500) AFTER entry so delivery blocks on STASH_CAPACITY_FULL
  const curCold = await fx.cold();
  const sampleItem = api.createVendorBaseItemV41({ itemUid: 'fill_0', baseId: 'v41_base_30_ring_norm', itemLevel: 1 });
  const fullEnv = api.sealEnvelopeV41({
    ...curCold.envelope, rev: curCold.envelope.rev + 1,
    inventory: Array.from({ length: 48 }, (_, i) => ({ ...sampleItem, itemUid: `bag_fill_${i}` })),
    stash: Array.from({ length: 500 }, (_, i) => ({ ...sampleItem, itemUid: `stash_fill_${i}` })),
  });
  assert.equal((await fx.adapter.commitSlotCas(fx.coord, fullEnv, { expectedRev: curCold.envelope.rev })).status, 'COMMITTED');

  const encActive = (await fx.cold()).state.encounter;
  const kcp = killedCheckpoint(api, encActive);
  while (api.drawUint32V4(kcp.world.rng, 'lootAndForge').value % 100 >= 40) {
    kcp.world.rng = api.drawUint32V4(kcp.world.rng, 'lootAndForge').streams;
  }
  await api.prepareRealmWaveClearV42(fx.context('uber-m02', 1), kcp, encActive.checkpointNumber);
  const frozenCold = await fx.cold();
  assert.equal(frozenCold.envelope.wallet.stygianSigil ?? 0, 0, 'stygianSigil must NOT credit prematurely while stash is full');
  await assert.rejects(() => api.commitRealmWaveClearV42(fx.context('uber-m02', 2)), /STASH_CAPACITY_FULL/);

  // Free bag space and resume delivery -> stygianSigil increases by EXACTLY +1!
  const freedEnv = api.sealEnvelopeV41({ ...frozenCold.envelope, rev: frozenCold.envelope.rev + 1, inventory: [] });
  assert.equal((await fx.adapter.commitSlotCas(fx.coord, freedEnv, { expectedRev: frozenCold.envelope.rev })).status, 'COMMITTED');
  await api.commitRealmWaveClearV42(fx.context('uber-m02', 3));
  const deliveredCold = await fx.cold();
  assert.equal(deliveredCold.envelope.wallet.stygianSigil, 1, 'Uber Tristram resume must credit exactly +1 stygianSigil');
}

async function testAltarW11DirectForgeAndTxSafety(api) {
  const f = await pairedRealmFixture(api, {
    domain: 'normal',
    wallet: { gold: 50000, arcaneDust: 2000, forgeShards: 100, miasmaEssence: 40, stygianSigil: 20 },
  });
  const mkMagic = (uid, baseId, ilvl, fp, affixes = [], extra = {}) => ({
    itemUid: uid, baseId, tier: 'exceptional', rarity: 'magic', itemLevel: ilvl, maxSockets: 2, sockets: [],
    activeRunewordId: null, remainingFp: fp, maxInitialFp: Math.max(fp, 24), corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes,
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 30, dropSalvageDust: 2, ...extra,
  });

  const env0 = (await f.cold()).envelope;
  const lockedBelt = mkMagic('locked_belt', 'v41_base_28_belt_exc', 58, 10, [
    { affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 3, reqLevel: 36, payload: { flatMaxLife: 60 } },
    { affixId: 'v41_aff_core_armor_flat', scope: 'global_character', tier: 3, reqLevel: 36, payload: { flatArmor: 80 } },
  ], { locked: true });
  const fp9Belt = mkMagic('fp9_belt', 'v41_base_28_belt_exc', 80, 9);
  const lowIlvlBelt = mkMagic('low_belt', 'v41_base_28_belt_norm', 30, 20);
  const corruptedBelt = mkMagic('corr_belt', 'v41_base_28_belt_exc', 80, 0, [], { corrupted: true });
  const stashShield = mkMagic('stash_herald', 'v41_base_32_herald_shield_eli', 84, 30, [
    { affixId: 'v41_aff_max_fire_res', scope: 'conversion_and_pen', tier: 3, reqLevel: 56, payload: { maxResBonus: [0, 2, 0, 0, 0, 0] } },
  ]);
  const seeded = api.sealEnvelopeV41({
    ...env0, rev: env0.rev + 1,
    inventory: [lockedBelt, fp9Belt, lowIlvlBelt, corruptedBelt],
    stash: [stashShield],
  });
  assert.equal((await f.adapter.commitSlotCas(f.coord, seeded, { expectedRev: env0.rev })).status, 'COMMITTED');
  const live = await liveFor(api, f);
  // 1. Admission, whitelist & mutex rules
  assert.equal(api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'fp9_belt', pool: 'defense', affixId: 'v46_aff_dot_mitigation' }).errorCode, 'INSUFFICIENT_FP');
  assert.equal(api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'low_belt', pool: 'defense', affixId: 'v46_aff_dot_mitigation' }).errorCode, 'ITEM_LEVEL_TOO_LOW_FOR_W11_USE_W01');
  assert.equal(api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'corr_belt', pool: 'defense', affixId: 'v46_aff_dot_mitigation' }).errorCode, 'ITEM_CORRUPTED_LOCKED');
  assert.equal(api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'locked_belt', pool: 'mastery', affixId: 'v41_aff_soft_all_primary' }).errorCode, 'AFFIX_NOT_IN_W11_POOL');
  assert.equal(api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'stash_herald', pool: 'defense', affixId: 'v46_aff_max_elem_ward' }).errorCode, 'AFFIX_MUTEX_CONFLICT',
    'stash_herald has max_fire_res -> must block 103 via incompatibleMutexGroups');
  // 2. Locked item (`item.locked === true`) with exact 10 FP at NM A5 ilvl 58: guaranteed T3, 180g/12d/2sh/10fp + 2 miasma, promotes magic->rare!
  const rngBeforePreview = live.getSession().runtime.rng;
  const qLocked = api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'locked_belt', pool: 'defense', affixId: 'v46_aff_dot_mitigation' });
  assert.equal(qLocked.ok, true, 'item.locked must NOT block W11');
  assert.equal(qLocked.guaranteedT3, true, 'ilvl 58 on 24/36/48/60/72 must guarantee T3 (100%)');
  assert.equal(qLocked.willPromoteMagicToRare, true);
  assert.deepEqual([qLocked.goldCost, qLocked.dustCost, qLocked.shardCost, qLocked.fpCost, qLocked.miasmaCost], [180, 12, 2, 10, 2]);
  assert.deepEqual(live.getSession().runtime.rng, rngBeforePreview, 'Preview must consume 0 RNG');
  // Reject when lease is revoked or character misaligned (0 memory/wallet/RNG mutation!)
  const leaseFail = await api.commitW11DirectForgeTxV46({
    v41: live, adapter: f.adapter, hostActiveSlot: f.cr.slots[0], itemUid: 'locked_belt', pool: 'defense',
    affixId: 'v46_aff_dot_mitigation', previewToken: qLocked.previewToken, transactionId: 'w11-lease-fail', valid: () => false,
  });
  assert.equal(leaseFail.ok, false);
  assert.equal(leaseFail.errorCode, 'LEASE_REQUIRED');
  const misalignFail = await api.commitW11DirectForgeTxV46({
    v41: live, adapter: f.adapter, hostActiveSlot: { ...f.cr.slots[0], _v41CreatedLogicalMs: 999999 },
    itemUid: 'locked_belt', pool: 'defense', affixId: 'v46_aff_dot_mitigation', previewToken: qLocked.previewToken,
    transactionId: 'w11-misalign-fail', valid: () => true,
  });
  assert.equal(misalignFail.errorCode, 'CHARACTER_OR_DOMAIN_NOT_ALIGNED');

  // Offline fingerprint BEFORE bag W11 craft vs AFTER bag W11 craft: must be IDENTICAL (wallet + unequipped bag item don't invalidate offline qual!)
  const fpBeforeW11 = api.offlineBuildFingerprintV42((await f.cold()).envelope);
  const committed = await api.commitW11DirectForgeTxV46({
    v41: live, adapter: f.adapter, hostActiveSlot: f.cr.slots[0], itemUid: 'locked_belt', pool: 'defense',
    affixId: 'v46_aff_dot_mitigation', previewToken: qLocked.previewToken, transactionId: 'w11-tx-1', valid: () => true,
  });
  assert.equal(committed.ok, true, committed.errorCode);
  assert.equal(committed.idempotentReplay, false);
  const afterEnv = (await f.cold()).envelope;
  assert.equal(api.offlineBuildFingerprintV42(afterEnv), fpBeforeW11, 'Wallet & unequipped bag W11 craft must not invalidate offline fingerprint');
  const forgedBelt = afterEnv.inventory.find((x) => x.itemUid === 'locked_belt');
  assert.equal(forgedBelt.rarity, 'rare');
  assert.equal(forgedBelt.remainingFp, 0);
  assert.equal(forgedBelt.locked, true);
  assert.equal(forgedBelt.totalGoldInvested, 180);
  assert.equal(forgedBelt.totalDustInvested, 12);
  assert.equal(forgedBelt.affixes[2].tier, 3);
  assert.equal(afterEnv.wallet.miasmaEssence, 38);

  // Duplicate / lost-ack replay of same transactionId -> idempotentReplay: true, zero re-roll or double-charge!
  const replayed = await api.commitW11DirectForgeTxV46({
    v41: live, adapter: f.adapter, hostActiveSlot: f.cr.slots[0], itemUid: 'locked_belt', pool: 'defense',
    affixId: 'v46_aff_dot_mitigation', previewToken: qLocked.previewToken, transactionId: 'w11-tx-1', valid: () => true,
  });
  assert.equal(replayed.ok, true);
  assert.equal(replayed.idempotentReplay, true);
  assert.equal((await f.cold()).envelope.wallet.miasmaEssence, 38);
  await testAltarW11CrossStashAndDistributionV46(api, f, live, mkMagic);
}

async function testAltarW11CrossStashAndDistributionV46(api, f, live, mkMagic) {
  // Cross-stash W11 craft + failure rollback + retry on stash_herald (`v46_aff_aura_potency` from mastery pool, 1 stygianSigil)
  const qStash = api.quoteW11DirectForgeV46(live.getSession(), { itemUid: 'stash_herald', pool: 'mastery', affixId: 'v46_aff_aura_potency' });
  assert.equal(qStash.ok, true);
  assert.equal(qStash.eligibleTiers.length, 3, 'ilvl 84 opens T3/T4/T5 (55/35/10)');
  near(qStash.eligibleTiers[0].probability, 0.55, 'T3 55%');
  near(qStash.eligibleTiers[1].probability, 0.35, 'T4 35%');
  near(qStash.eligibleTiers[2].probability, 0.10, 'T5 10%');

  const origApply = f.adapter.applyIntent.bind(f.adapter);
  f.adapter.applyIntent = async (intent, publish, valid) => {
    if (publish) throw new Error('STASH_PUBLISH_ABORT');
    return origApply(intent, publish, valid);
  };
  const stashAborted = await api.commitW11DirectForgeTxV46({
    v41: live, adapter: f.adapter, hostActiveSlot: f.cr.slots[0], itemUid: 'stash_herald', pool: 'mastery',
    affixId: 'v46_aff_aura_potency', previewToken: qStash.previewToken, transactionId: 'w11-stash-abort', valid: () => true,
  });
  assert.equal(stashAborted.ok, false);
  f.adapter.applyIntent = origApply;
  assert.equal((await f.cold()).envelope.wallet.stygianSigil, 20, 'Aborted cross-stash publish must leave sigils untouched');

  const stashOk = await api.commitW11DirectForgeTxV46({
    v41: live, adapter: f.adapter, hostActiveSlot: f.cr.slots[0], itemUid: 'stash_herald', pool: 'mastery',
    affixId: 'v46_aff_aura_potency', previewToken: qStash.previewToken, transactionId: 'w11-stash-ok', valid: () => true,
  });
  assert.equal(stashOk.ok, true);
  const coldStash = (await f.cold()).envelope;
  assert.equal(coldStash.wallet.stygianSigil, 19);
  assert.equal(coldStash.stash[0].affixes.some((a) => a.affixId === 'v46_aff_aura_potency'), true);

  // Statistical T3/T4/T5 distribution check across 500 W11 rolls (~3.55 mean tier)
  let sRoll = live.getSession();
  const baseRing = mkMagic('stat_ring', 'v41_base_30_ring_eli', 85, 25);
  const counts = { 3: 0, 4: 0, 5: 0 };
  for (let i = 0; i < 500; i++) {
    const tempSess = {
      ...sRoll,
      wallet: { ...sRoll.wallet, gold: 999999, arcaneDust: 99999, forgeShards: 9999, stygianSigil: 9999 },
      inventory: [baseRing],
    };
    const r = api.applyCraftW11DirectForgeV46(tempSess, { itemUid: 'stat_ring', pool: 'mastery', affixId: 'v46_aff_hex_linger' });
    assert.ok(r.next);
    sRoll = { ...sRoll, runtime: r.next.runtime };
    const t = r.next.inventory[0].affixes[0].tier;
    counts[t] += 1;
    assert.equal(r.next.inventory[0].isNaturalT0, false, 'W11 must never roll ★T0');
  }
  const meanTier = (counts[3] * 3 + counts[4] * 4 + counts[5] * 5) / 500;
  assert.ok(meanTier > 3.42 && meanTier < 3.68, `W11 55/35/10 mean tier expected ~3.55, got ${meanTier.toFixed(3)}`);
}

async function main() {
  const api = loadApi();
  test99BasesAndPrototypeSplitDropWeights(api);
  console.log('[V46-M02.1] 99 bases (base_31..33) & prototype-split drop weights OK');
  test109AffixesMutexAndDerivedLoadout(api);
  console.log('[V46-M02.2] 109 affixes, 103 bidirectional incompatibleMutexGroups, derived secondary stats & +36/s overcap regen OK');
  await testSpecialMaterialsOnlineOfflineDedupeAndRealmResume(api);
  console.log('[V46-M02.3] miasmaEssence & stygianSigil online/offline/NM-Baal/dedupe/Uber-Tristram-resume OK');
  await testAltarW11DirectForgeAndTxSafety(api);
  console.log('[V46-M02.4] Altar W11 dual-pool direct forge (55/35/10, locked-OK, previewToken, lease/CAS/stash-retry/replay) OK');
  console.log('[V4.6-M02 GREEN] Bases 99, Affixes 109, Special Materials & Altar W11 gate PASSED.');
}

main().catch((err) => {
  console.error('[V4.6-M02 FAILED]', err);
  process.exit(1);
});
