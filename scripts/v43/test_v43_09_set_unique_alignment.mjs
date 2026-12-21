#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 3 Batch B Shard v4.3.0.9 Verification Gate (`V4.3-M05` Part 2, `II-01`, `V-01`)
 * Verifies:
 *  1. `8A 自然灾变` Set (`《苍林雷暴三件套》`) & Unique (`《世界树风雷长杖》`) Cold+Fire Alignment (`V4.3-M05`):
 *     - Full dual `[0, 0.22, 0.22, 0, 0, 0]` `%inc`, dual fire+cold `spellAddedFlat`, dual fire+cold `sourcePenetration`,
 *       zero dead lightning stats, and `+54%` `chillBuildUpPct` activating `accumulateChill` on `8A-P` cold pulses;
 *     - Against a Hell `105%` Cold-Immune boss without Cold Sunder, `8A-P` cold damage is strictly `0`;
 *       with Cold Sunder (`v41_relic_sunder_cold`), `8A-P` deals full cold damage and `8A` kills the boss cleanly;
 *     - `V4.2-M04` 20-waypoint Hell `noImmuneElements` & 18-MI source lookup contract remains 100% GREEN.
 *  2. `3B 引力坍缩` Set (`《星轨阵列三件套》`), Uniques & MI (`v41_mi_3B_orrery_crown`) Zero-Dead-Construct Alignment:
 *     - 3pc bonus equals `{ spellAddedFlat: [0, 0, 0, 0, 0, 32], globalIncByElement: [0, 0, 0, 0, 0, 0.24], sourcePenetration: [0, 0, 0, 0, 0, 8] }`;
 *     - Zero dead `deploySpeedPct` / `constructCapBonus` / `fieldAndConstructInc` on `3B` set, MI, and uniques;
 *     - Live `3B` singularity battle damage increases by `> +65%` vs plain bases against a `60%` magic-res boss.
 *  3. Full 160-Item (`18 Sets` × `88 Uniques` × `18 MIs`) Mastery-Carrier Audit, Negative Injection & Legacy Save Invariance.
 */

import assert from 'node:assert/strict';
import {
  loadCoreSimBundleV43,
  makeDefaultDummyPackV43,
  wireRealCompiledLoadoutToWorldV43,
} from './_auditHelpersV43.mjs';

function makeCatalogInstance(api, uid, catalogId) {
  const entry = api.ALL_160_ENDGAME_CATALOG_ITEMS_V41.find((x) => x.catalogId === catalogId);
  assert.ok(entry, `Missing catalog entry ${catalogId}`);
  const base = api.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  assert.ok(base, `Missing base ${entry.baseId}`);
  const affixes = entry.fixedAffixIds.map((aid) => {
    const fam = api.getAffixFamilyByIdV41(aid);
    const [lo, hi] = fam.tierRanges[3];
    return {
      affixId: aid, scope: fam.scope, tier: 4,
      reqLevel: fam.tierReqLevels[3], payload: fam.buildPayload((lo + hi) / 2),
    };
  });
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier,
    rarity: entry.rarity === 'monster_infrequent' ? 'rare' : entry.rarity,
    itemLevel: 82, maxSockets: base.maxSockets, sockets: entry.initialSockets ? [{ kind: 'empty' }] : [],
    activeRunewordId: null, remainingFp: 28, maxInitialFp: 34,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 45, dropSalvageDust: 6,
    catalogRefId: entry.catalogId, setId: entry.setId, setPieceId: entry.setPieceId,
  };
}

function makePlainBaseInstance(api, uid, baseId) {
  const base = api.FORMAL_CATALOG_V41.getBaseById(baseId);
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'normal', itemLevel: 82,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 0, maxInitialFp: 0, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false, affixes: [], totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 10, dropSalvageDust: 0,
  };
}

function make8ABuildAndGear(api) {
  const build8A = {
    level: 85, normalMilestonesCleared: 5, primaryClassId: 'c8_druid', primaryMasteryId: '8A',
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 160, dex: 120, vit: 160, ene: 180 }, activeSlotReplacements: [],
  };
  const eq8A = {
    mainHand: makeCatalogInstance(api, 'u_wt_staff', 'v41_uniq_c8_worldtree_staff'),
    helm: makeCatalogInstance(api, 's_8a_helm', 'v41_set_8A_helm'),
    bodyArmor: makeCatalogInstance(api, 's_8a_armor', 'v41_set_8A_armor'),
    amulet: makeCatalogInstance(api, 's_8a_amu', 'v41_set_8A_amulet'),
  };
  const plain8A = {
    mainHand: makePlainBaseInstance(api, 'p_staff', 'v41_base_17_staff_exc'),
    helm: makePlainBaseInstance(api, 'p_helm', 'v41_base_25_spirit_crown_eli'),
    bodyArmor: makePlainBaseInstance(api, 'p_armor', 'v41_base_26_body_armor_exc'),
    amulet: makePlainBaseInstance(api, 'p_amu', 'v41_base_29_amulet_exc'),
  };
  return { build8A, eq8A, plain8A };
}

function run8ASim(api, build8A, equipped, hp, resistances, relics = [], pOnly = false, maxFrames = 180) {
  const comp = api.compileLoadoutToBattleWorldV4({
    build: build8A, equippedBySlot: equipped,
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: relics },
    catalog: api.FORMAL_CATALOG_V41,
  });
  const enemies = makeDefaultDummyPackV43(hp, resistances);
  const world = api.createInitialBattleWorldV4({
    build: build8A, rng: api.createRngStreamsV4(202609), enemies,
    hasMercenaryRecruited: false, desiredPersistentFieldCount: 3,
  });
  wireRealCompiledLoadoutToWorldV43(api, world, comp);
  const stepOpts = pOnly
    ? { emitStageProjection: true, choose: () => (!world.activeAction ? { slot: 'P', multiplier: 1 } : null) }
    : { emitStageProjection: true };
  let sawCold = false;
  let sawFire = false;
  let sawChill = false;
  let coldDamage = 0;
  for (let f = 0; f < maxFrames && enemies[0].life > 0; f += 1) {
    const fieldsBefore = world.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null);
    for (const cf of fieldsBefore) {
      if (cf.element === 'cold' && world.frame + 1 >= cf.nextTickFrame && enemies[0].life > 0) {
        const bonus = world.hero.combatEffects?.fieldAndConstructInc ?? 0;
        coldDamage += api.resolveSubEntityDamageAgainstEnemyV4(world, enemies[0], cf.basePulseScalar * (1 + bonus), 'cold', cf.sourcePenetration, true);
      }
    }
    const out = api.stepFrameV4(world, stepOpts);
    for (const ev of out.stage?.events ?? []) {
      if (ev.kind === 'hit_resolved' && ev.damageByElement) coldDamage += ev.damageByElement[2] ?? 0;
    }
    const fields = world.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && o.terminationReason === null);
    if (fields.some((o) => o.element === 'cold')) sawCold = true;
    if (fields.some((o) => o.element === 'fire')) sawFire = true;
    if ((enemies[0].chilledUntil ?? 0) > world.frame || (enemies[0].chillProgress ?? 0) > 0) sawChill = true;
  }
  return { boss: enemies[0], dealt: hp - enemies[0].life, coldDamage, comp, world, sawCold, sawFire, sawChill };
}

function verify8ATempestGrovePulses(api) {
  const { build8A, eq8A, plain8A } = make8ABuildAndGear(api);
  const fullRes55 = run8ASim(api, build8A, eq8A, 350000, [35, 55, 55, 35, 35, 35], [], false, 200);
  const plainRes55 = run8ASim(api, build8A, plain8A, 350000, [35, 55, 55, 35, 35, 35], [], false, 200);
  const snap = fullRes55.comp;

  assert.equal(snap.activeSetCounts.v41_set_8A_tempest_grove, 3);
  assert.ok(Math.abs(snap.globalIncByElement[1] - 0.44) < 1e-9, `Expected +44% fire inc, got ${snap.globalIncByElement[1]}`);
  assert.ok(Math.abs(snap.globalIncByElement[2] - 0.44) < 1e-9, `Expected +44% cold inc, got ${snap.globalIncByElement[2]}`);
  assert.equal(snap.globalIncByElement[3], 0, '8A set + staff must have 0 dead lightning %inc');
  assert.deepEqual([snap.spellAddedFlat[1], snap.spellAddedFlat[2]], [38, 38]);
  assert.equal(snap.sourcePenetration[1], 14);
  assert.ok(snap.sourcePenetration[2] >= 22);
  assert.equal(snap.sourcePenetration[3], 0);
  assert.equal(snap.combatEffects.chillBuildUpPct, 54);

  assert.ok(fullRes55.sawCold && fullRes55.sawFire, '8A must spawn both P(cold) and Q(fire) persistent fields');
  assert.ok(fullRes55.sawChill, '8A-P cold wind pulses must activate accumulateChill');
  assert.ok(fullRes55.dealt > plainRes55.dealt * 2.1, `8A set+staff must boost pulse damage >2.1x (${fullRes55.dealt} vs ${plainRes55.dealt})`);
}

function verify8AHellColdImmunityAndSunder(api) {
  const { build8A, eq8A } = make8ABuildAndGear(api);
  const noSunderP = run8ASim(api, build8A, eq8A, 18000, [35, 35, 105, 35, 35, 35], [], true, 120);
  assert.ok(noSunderP.sawCold, '8A-P cold tornado field must be active on battlefield');
  assert.equal(noSunderP.coldDamage, 0, 'Without Cold Sunder, 8A-P cold damage against 105% Cold-Immune boss must be strictly 0');
  assert.equal(noSunderP.sawChill, false, 'Unsundered 105% Cold-Immune boss must take 0 chill buildup from 0-damage cold hits');

  const coldSunderDef = api.ALL_6_SUNDER_RELICS_V41.find((r) => r.relicDefId === 'v41_relic_sunder_cold');
  const coldSunderInst = {
    relicUid: 'relic_sunder_cold_1', relicDefId: coldSunderDef.relicDefId,
    relicFamilyId: coldSunderDef.relicFamilyId, label: coldSunderDef.label,
    size: coldSunderDef.size, reqLevel: coldSunderDef.reqLevel, payload: coldSunderDef.payload,
  };
  const sunderedPOnly = run8ASim(api, build8A, eq8A, 18000, [35, 35, 105, 35, 35, 35], [coldSunderInst], true, 120);
  assert.ok(sunderedPOnly.coldDamage > 800, `With Cold Sunder, 8A-P must break 105%->95% and pierce with cold pen (${sunderedPOnly.coldDamage})`);
  assert.equal(sunderedPOnly.sawChill, true, 'Sundered 8A-P cold pulses must chill the formerly cold-immune boss');

  const sunderedKill = run8ASim(api, build8A, eq8A, 18000, [35, 35, 105, 35, 35, 35], [coldSunderInst], false, 600);
  assert.equal(sunderedKill.boss.life, 0, 'With Cold Sunder equipped, 8A wearing Tempest Grove + Worldtree Staff must kill the Hell boss');

  assert.equal(api.WAYPOINT_HUNT_ZONES_V42.length, 20);
  for (const wp of api.WAYPOINT_HUNT_ZONES_V42) {
    assert.ok(Array.isArray(wp.noImmuneElements) && wp.noImmuneElements.length >= 1, `Waypoint ${wp.id} missing noImmuneElements`);
  }
  for (const mi of api.ALL_18_MONSTER_INFREQUENTS_V41) {
    assert.ok(api.findWaypointSourcesByMiCatalogIdV42(mi.catalogId).length >= 1, `Missing waypoint source for ${mi.catalogId}`);
  }
}

function verify3BZeroDeadConstructAndDpsGain(api) {
  const set3B = api.ALL_18_THREE_PIECE_SETS_V41.find((s) => s.setId === 'v41_set_3B_astrolabe');
  assert.ok(set3B, 'Missing v41_set_3B_astrolabe');
  assert.deepEqual(set3B.threePieceBonus.spellAddedFlat, [0, 0, 0, 0, 0, 32]);
  assert.deepEqual(set3B.threePieceBonus.globalIncByElement, [0, 0, 0, 0, 0, 0.24]);
  assert.deepEqual(set3B.threePieceBonus.sourcePenetration, [0, 0, 0, 0, 0, 8]);
  assert.equal(set3B.threePieceBonus.constructCapBonus ?? 0, 0);
  assert.equal(set3B.threePieceBonus.fieldAndConstructInc ?? 0, 0);

  const ids3BPure = [
    'v41_set_3B_helm', 'v41_set_3B_gloves', 'v41_set_3B_amulet',
    'v41_mi_3B_orrery_crown', 'v41_uniq_c3_pulsar_wand',
    'v41_uniq_c3_constellation_gloves', 'v41_uniq_c3_starlance_javelin',
  ];
  for (const cid of ids3BPure) {
    const entry = api.ALL_160_ENDGAME_CATALOG_ITEMS_V41.find((x) => x.catalogId === cid);
    assert.ok(entry, `Missing ${cid}`);
    assert.equal(entry.mechanismPayload.deploySpeedPct ?? 0, 0, `${cid} must have 0 deploySpeedPct`);
    assert.equal(entry.mechanismPayload.constructCapBonus ?? 0, 0, `${cid} must have 0 constructCapBonus`);
    assert.equal(entry.mechanismPayload.fieldAndConstructInc ?? 0, 0, `${cid} must have 0 fieldAndConstructInc`);
    assert.ok(!entry.fixedAffixIds.includes('v41_aff_con_deploy_speed'));
    assert.ok(!entry.fixedAffixIds.includes('v41_aff_con_cap_bonus'));
  }

  const build3B = {
    level: 85, normalMilestonesCleared: 5, primaryClassId: 'c3_astromancer', primaryMasteryId: '3B',
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'R',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 140, dex: 120, vit: 160, ene: 200 }, activeSlotReplacements: [],
  };
  const eq3B = {
    mainHand: makeCatalogInstance(api, 'u_3b_wand', 'v41_uniq_c3_pulsar_wand'),
    helm: makeCatalogInstance(api, 's_3b_helm', 'v41_set_3B_helm'),
    gloves: makeCatalogInstance(api, 's_3b_gloves', 'v41_set_3B_gloves'),
    amulet: makeCatalogInstance(api, 's_3b_amu', 'v41_set_3B_amulet'),
  };
  const plain3B = {
    mainHand: makePlainBaseInstance(api, 'p_3b_wand', 'v41_base_16_wand_norm'),
    helm: makePlainBaseInstance(api, 'p_3b_helm', 'v41_base_25_spirit_crown_exc'),
    gloves: makePlainBaseInstance(api, 'p_3b_gloves', 'v41_base_27_gloves_exc'),
    amulet: makePlainBaseInstance(api, 'p_3b_amu', 'v41_base_29_amulet_exc'),
  };
  const sim3BDamage = (equipped) => {
    const comp = api.compileLoadoutToBattleWorldV4({
      build: build3B, equippedBySlot: equipped,
      relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] }, catalog: api.FORMAL_CATALOG_V41,
    });
    const enemies = makeDefaultDummyPackV43(250000, [30, 30, 30, 30, 30, 60]);
    const world = api.createInitialBattleWorldV4({
      build: build3B, rng: api.createRngStreamsV4(30309), enemies, hasMercenaryRecruited: false,
    });
    wireRealCompiledLoadoutToWorldV43(api, world, comp);
    for (let f = 0; f < 250; f += 1) api.stepFrameV4(world, { emitStageProjection: false });
    return 250000 - enemies[0].life;
  };
  assert.ok(sim3BDamage(eq3B) > sim3BDamage(plain3B) * 1.65);
}

function verify160ItemCatalogAuditAndSaveInvariance(api) {
  const audit = api.auditEndgameCatalogAndSameBudgetParityV41();
  assert.equal(audit.ok, true, `160-item parity & carrier audit failed: ${audit.errors.join('; ')}`);
  assert.equal(audit.totalCatalogCount, 160);
  assert.equal(audit.setStrictlyDominatesScatter, false);

  const mutatedItems = api.ALL_160_ENDGAME_CATALOG_ITEMS_V41.map((e) =>
    e.catalogId === 'v41_mi_3B_orrery_crown'
      ? { ...e, mechanismPayload: { ...e.mechanismPayload, deploySpeedPct: 18 } }
      : e,
  );
  const negAudit = api.runEndgameCatalogParityAuditV41({
    allUniques: api.ALL_88_UNIQUES_V41,
    allSetPieces: api.ALL_54_SET_PIECES_V41,
    allCatalogItems: mutatedItems,
    catalogById: new Map(api.ALL_160_ENDGAME_CATALOG_ITEMS_V41.map((x) => [x.catalogId, x])),
  });
  assert.equal(negAudit.ok, false, 'Audit must reject dead deploySpeedPct injected onto 3B MI');
  assert.ok(negAudit.errors.some((msg) => msg.includes('v41_mi_3B_orrery_crown') && msg.includes('deploySpeedPct')));

  const { build8A, eq8A } = make8ABuildAndGear(api);
  const sess = api.createFreshPioneerSessionV41({
    accountId: 'acc_v43_09', domain: 'normal', slotId: 'slot_09', heroName: '苍林观星者', build: build8A,
  });
  sess.equippedBySlot = eq8A;
  sess.inventory = [makeCatalogInstance(api, 'bag_mi_3b', 'v41_mi_3B_orrery_crown')];
  const sealed = api.sealEnvelopeV41(api.toEnvelopeDraftV41(sess, 2));
  const code = api.encodeEnvelopeToArchiveCodeV41(sealed);
  const restored = api.decodeArchiveCodeToEnvelopeV41(code, { accountId: 'acc_v43_09', domain: 'normal', slotId: 'slot_09' });
  assert.equal(restored.ok, true);
  assert.equal(restored.envelope.inventory[0].catalogRefId, 'v41_mi_3B_orrery_crown');
}

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/itemization/catalogUniquesAndSetsV41';
  export * from './src/core-sim/v4/itemization/catalogParityAuditV41';
  export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
  export * from './src/core-sim/v4/runtime/frameAilmentAndDefenseV43';
  export * from './src/storage-adapter/v41/archiveCodecV41';
`);
try {
  verify8ATempestGrovePulses(api);
  verify8AHellColdImmunityAndSunder(api);
  verify3BZeroDeadConstructAndDpsGain(api);
  verify160ItemCatalogAuditAndSaveInvariance(api);
  console.log('[V4.3.0.9 Gate PASSED] 8A Cold+Fire Set/Staff + 105% Cold Immunity/Sunder (V4.3-M05) + 3B Zero-Dead-Construct Set/Uniques/MI + 160/160 Mastery-Carrier Audit 100% GREEN.');
} finally {
  cleanup();
}
