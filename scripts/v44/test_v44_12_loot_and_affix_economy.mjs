#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.12`) Loot Economy & Affix Distribution Rebalance Regression Gate:
 *  1. Targeted MI channel tightening: `NAMED_MI_BASE_POOL_CHANCE_V42 === 0.015`, `MI_SOFT_PITY_MAX_MULT_V42 === 2.8`,
 *     undiscovered Grail soft pity active, discovered repeat disables soft pity (`1.0x`) and applies `0.65x` dampener,
 *     while keeping MI default salvage protection (`isSalvageProtectedV41(mi) === true`).
 *  2. Torment Natural ★T0 scarcity gradient: WT1 `1%` / WT2 `2%` / WT3 `3%`, strictly `rare` & `monster_infrequent`
 *     (`magic` blue items `0%`), and `buildVerifiedWaveLootContextV42` propagates `tormentTier` end-to-end.
 *  3. 18 Three-Piece Class Set affinity weighting: `×3.0` active mastery, `×1.5` same-class other mastery, `×1.0` off-class
 *     (capped `<= 7.5` combined with Grail `×3.0`) without changing global Set drop frequency.
 *  4. Symmetric `P / Q / T / U` skill slot affix availability (`Q` expanded to ring/quiver/shields, weights `64/32/30/50`)
 *     + Hell/Torment `-15%` (`0.85x`) basic attribute & flat-mana spawn weight dampening.
 *  5. Normal speed-farm economy convergence & endgame-only (`hell` / `torment`) `800` unique soft pity (zero Normal/NM pity priming;
 *     low-tier non-catalog `dropSalvageDust` capped at `1`, auto-salvage rare `+1` Forge Shard gated on `itemLevel >= 45`,
 *     and 1-wave repeat Expedition Boss scaled to `22%` equip / `50%` 1 dust / `20%` 1 shard).
 *  6. Act 5 Baal high-tier chase unique preference (`0.45 -> 0.90`) & Named-Elite wave high-tier affix pyramid (`isBossTierBias`).
 */

import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const { api: m, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/itemization/lootBalancePolicyV44';
  export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
  export * from './src/core-sim/v4/hostSession/zoneEcologyTypesV42';
`);

try {
  // 1. Targeted MI channel tightening & salvage protection
  assert.equal(m.NAMED_MI_BASE_POOL_CHANCE_V42, 0.015);
  assert.equal(m.MI_SOFT_PITY_MAX_MULT_V42, 2.8);
  assert.equal(m.MI_DISCOVERED_REPEAT_DAMPENER_V42, 0.65);

  const undiscChance = m.computeMiPoolEntryChanceV42(30, 1.0, 0.015, false);
  const discChance = m.computeMiPoolEntryChanceV42(30, 1.0, 0.015, true);
  assert.ok(Math.abs(undiscChance - 0.015 * 2.8) < 1e-9, `undiscovered 20-miss MI chance=${undiscChance}`);
  assert.ok(Math.abs(discChance - 0.015 * 0.65) < 1e-9, `discovered 20-miss MI chance=${discChance}`);

  let rngMi = m.createRngStreamsV4(441201);
  let seqMi = 0;
  let progMi = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grailMi = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  let hellOutpostTargeted = 0;
  // 10 hours of Hell Kurast Outpost (144 * 10 = 1,440 final waves)
  for (let i = 0; i < 1440; i++) {
    const r = m.rollTargetedNamedMiDropsV42({
      rngStreams: rngMi,
      difficulty: 'hell',
      areaLevel: 85,
      nextItemSequence: seqMi,
      lootProgress: progMi,
      grail: grailMi,
      namedMiCatalogIds: ['v41_mi_6A_nightblade_claw'],
      miDropMult: 1.0,
    });
    rngMi = r.nextRng;
    seqMi = r.nextItemSequence;
    progMi = r.nextLootProgress;
    grailMi = r.nextGrail;
    for (const it of r.items) {
      assert.equal(m.isSalvageProtectedV41(it), true, 'MI items must retain salvage protection');
      if (it.catalogRefId === 'v41_mi_6A_nightblade_claw') hellOutpostTargeted++;
    }
  }
  const hellMiPerHr = hellOutpostTargeted / 10;
  assert.ok(hellMiPerHr >= 0.6 && hellMiPerHr <= 2.6, `Expected Hell single-target MI ~1.2/hr, got ${hellMiPerHr}/hr`);

  // 2. Torment WT1/WT2/WT3 Natural ★T0 gradient & zero Magic blue ★T0
  assert.equal(m.resolveTormentNaturalT0ChanceV44({ difficulty: 'hell', rarity: 'rare', lootContextV42: { tormentTier: 3 } }), 0);
  assert.equal(m.resolveTormentNaturalT0ChanceV44({ difficulty: 'torment', rarity: 'magic', lootContextV42: { tormentTier: 3 } }), 0);
  assert.equal(m.resolveTormentNaturalT0ChanceV44({ difficulty: 'torment', rarity: 'rare', lootContextV42: { tormentTier: 1 } }), 0.01);
  assert.equal(m.resolveTormentNaturalT0ChanceV44({ difficulty: 'torment', rarity: 'rare', lootContextV42: { tormentTier: 2 } }), 0.02);
  assert.equal(m.resolveTormentNaturalT0ChanceV44({ difficulty: 'torment', rarity: 'rare', lootContextV42: { tormentTier: 3 } }), 0.03);
  assert.equal(m.resolveTormentNaturalT0ChanceV44({ difficulty: 'torment', rarity: 'monster_infrequent', lootContextV42: { tormentTier: 3 } }), 0.03);

  const verifiedCtxWt3 = m.buildVerifiedWaveLootContextV42({
    sourceKind: 'waypoint',
    waypointId: 'wp_a3_mephisto',
    difficulty: 'hell',
    tormentTier: 3,
    heroLevel: 90,
    zoneLevel: 93,
    dropLevel: 93,
    isTz: false,
    waveNumber: 5,
    isFinalWave: true,
    isBossWave: true,
    playersCount: 1,
    killedEliteCount: 0,
    killedBossCount: 1,
    killedBossId: 'boss_act3_mephisto',
    rollByte: 10,
  });
  assert.equal(verifiedCtxWt3.tormentTier, 3);

  let rngT0 = m.createRngStreamsV4(441202);
  const t0ByTier = { 1: 0, 2: 0, 3: 0 };
  for (const tier of [1, 2, 3]) {
    let g = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
    let p = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
    for (let i = 1; i <= 5000; i++) {
      const r = m.rollExpeditionLootV41({
        rngStreams: rngT0,
        difficulty: 'torment',
        areaLevel: 90,
        nextItemSequence: i,
        lootProgress: p,
        grail: g,
        magicFind: 200,
        isBossEncounter: true,
        lootContextV42: { sourceKind: 'waypoint', waypointId: 'wp_a3_mephisto', tormentTier: tier },
      });
      rngT0 = r.nextRng;
      p = r.nextLootProgress;
      g = r.nextGrail;
      if (r.item.isNaturalT0) {
        assert.notEqual(r.item.rarity, 'magic', 'Magic blue items must NEVER roll Natural ★T0');
        assert.ok(r.item.rarity === 'rare' || r.item.rarity === 'monster_infrequent');
        t0ByTier[tier]++;
      }
    }
  }
  assert.ok(t0ByTier[1] > 0 && t0ByTier[3] > t0ByTier[1], `Expected WT3 ★T0 > WT1 ★T0, got ${JSON.stringify(t0ByTier)}`);

  // 3. 18 Three-Piece Class Set affinity weighting
  const sampleSet4A = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.find((c) => c.rarity === 'set' && c.targetMasteries.includes('4A'));
  assert.ok(sampleSet4A, 'Must locate 4A set piece');
  const base4A = m.getFormalBaseByIdV41(sampleSet4A.baseId);
  assert.equal(
    m.computeCatalogSelectionBaseWeightV44({
      entry: sampleSet4A, baseDef: base4A, isDiscovered: true, heroClassId: 'c4_bloodsworn', heroPrimaryMasteryId: '4A',
    }),
    3.0,
  );
  assert.equal(
    m.computeCatalogSelectionBaseWeightV44({
      entry: sampleSet4A, baseDef: base4A, isDiscovered: true, heroClassId: 'c4_bloodsworn', heroPrimaryMasteryId: '4B',
    }),
    1.5,
  );
  assert.equal(
    m.computeCatalogSelectionBaseWeightV44({
      entry: sampleSet4A, baseDef: base4A, isDiscovered: true, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A',
    }),
    1.0,
  );
  assert.equal(
    m.computeCatalogSelectionBaseWeightV44({
      entry: sampleSet4A, baseDef: base4A, isDiscovered: false, heroClassId: 'c4_bloodsworn', heroPrimaryMasteryId: '4A',
    }),
    7.5,
  );

  // 4. Symmetric P/Q/T/U skill slot affixes & Hell/Torment -15% basic attribute dampening
  const qFam = m.getAffixFamilyByIdV41('v41_aff_loop_slot_q_focus');
  for (const cat of ['gloves', 'amulet', 'caster_focus', 'ring', 'quiver', 'light_shield', 'round_shield', 'tower_shield']) {
    assert.ok(qFam.allowedCategories.includes(cat), `Q slot affix must include ${cat}`);
  }
  assert.equal(m.getAffixFamilyByIdV41('v41_aff_loop_slot_p_focus').spawnWeight, 64);
  assert.equal(qFam.spawnWeight, 32);
  assert.equal(m.getAffixFamilyByIdV41('v43_aff_loop_slot_t_focus').spawnWeight, 30);
  assert.equal(m.getAffixFamilyByIdV41('v43_aff_loop_slot_u_focus').spawnWeight, 50);

  assert.equal(m.resolveDynamicAffixSpawnWeightV44('v41_aff_core_perm_str', 100, 'normal'), 100);
  assert.equal(m.resolveDynamicAffixSpawnWeightV44('v41_aff_core_perm_str', 100, 'hell'), 85);
  assert.equal(m.resolveDynamicAffixSpawnWeightV44('v41_aff_core_max_mana', 100, 'torment'), 85);
  for (const id of ['v41_aff_soft_all_primary', 'v41_aff_soft_inheritance', 'v41_aff_loop_slot_p_focus', 'v41_aff_loop_slot_q_focus', 'v43_aff_loop_slot_t_focus', 'v43_aff_loop_slot_u_focus']) {
    assert.deepEqual(['normal', 'nightmare', 'hell', 'torment'].map(d => m.resolveDynamicAffixSpawnWeightV44(id, 100, d)), [18, 32, 42, 42], id);
  }

  // Random damage-conversion affix weight scaling & drop-rate caps (Normal M<=1%, Normal R<=2%, NM R<=4%, Hell/Torment R<=6%)
  const convAffixIds = m.ALL_AFFIX_FAMILIES_V43
    .filter((f) => (f.buildPayload(f.tierRanges[0][0]).stage2Conversions?.length ?? 0) > 0)
    .map((f) => f.affixId);
  assert.equal(convAffixIds.length, 6, `Unexpected conversion affix count: ${JSON.stringify(convAffixIds)}`);
  const convAffixSet = new Set(convAffixIds);
  for (const id of convAffixIds) {
    assert.deepEqual(
      ['normal', 'nightmare', 'hell', 'torment'].map((d) => Number(m.resolveDynamicAffixSpawnWeightV44(id, 100, d).toFixed(6))),
      [7, 14, 21, 21],
      `conversion weight mismatch for ${id}`,
    );
  }

  let rngConv = m.createRngStreamsV4(48501);
  const pullConv = () => {
    const d = m.drawFloat01V4(rngConv, 'lootAndForge');
    rngConv = d.streams;
    return d.value;
  };
  const hasConv = (item) => item.affixes.some((af) => convAffixSet.has(af.affixId));
  for (const [diff, alvl, maxMagicPct, maxRarePct] of [
    ['normal', 28, 1.0, 2.0],
    ['nightmare', 58, 2.5, 4.0],
    ['hell', 84, 3.5, 6.0],
    ['torment', 92, 3.5, 6.0],
  ]) {
    let mTot = 0, mConv = 0, rTot = 0, rConv = 0;
    for (let i = 1; i <= 25000; i++) {
      const r = m.rollExpeditionLootV41({
        rngStreams: rngConv,
        difficulty: diff,
        areaLevel: alvl,
        nextItemSequence: i,
        lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
        grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
        magicFind: 0,
      });
      rngConv = r.nextRng;
      if (r.item.rarity === 'magic') { mTot++; if (hasConv(r.item)) mConv++; }
      else if (r.item.rarity === 'rare') { rTot++; if (hasConv(r.item)) rConv++; }
    }
    const actMPct = (mConv / mTot) * 100;
    const actRPct = (rConv / rTot) * 100;
    assert.ok(actMPct > 0 && actMPct <= maxMagicPct, `${diff} actual magic conv=${actMPct.toFixed(2)}% (cap ${maxMagicPct}%)`);
    assert.ok(actRPct > 0 && actRPct <= maxRarePct, `${diff} actual rare conv=${actRPct.toFixed(2)}% (cap ${maxRarePct}%)`);

    const bases = m.selectEligibleBasesV41(diff, alvl);
    let uMConv = 0, uRConv = 0;
    for (let i = 1; i <= 10000; i++) {
      const bM = bases[Math.floor(pullConv() * bases.length)];
      if (hasConv(m.instantiateEquipmentDropV41({ difficulty: diff, alvl, seq: i, rarity: 'magic', base: bM, pull: pullConv }))) uMConv++;
      const bR = bases[Math.floor(pullConv() * bases.length)];
      if (hasConv(m.instantiateEquipmentDropV41({ difficulty: diff, alvl, seq: i, rarity: 'rare', base: bR, pull: pullConv }))) uRConv++;
    }
    const uMPct = (uMConv / 10000) * 100;
    const uRPct = (uRConv / 10000) * 100;
    assert.ok(uMPct > 0 && uMPct <= maxMagicPct, `${diff} uniform magic conv=${uMPct.toFixed(2)}% (cap ${maxMagicPct}%)`);
    assert.ok(uRPct > 0 && uRPct <= maxRarePct, `${diff} uniform rare conv=${uRPct.toFixed(2)}% (cap ${maxRarePct}%)`);
  }
  // Fixed catalog conversion affixes (e.g. Unique/Set/MI) must remain unaffected by random weight scaling
  const fixedConvEntry = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.find((c) => c.fixedAffixIds.some((id) => convAffixSet.has(id)));
  assert.ok(fixedConvEntry, 'Must find catalog item with fixed conversion affix');
  const fixedConvItem = m.instantiateEquipmentDropV41({
    difficulty: 'normal', alvl: 85, seq: 99999, rarity: fixedConvEntry.rarity,
    base: m.getFormalBaseByIdV41(fixedConvEntry.baseId), catalogEntry: fixedConvEntry, pull: pullConv,
  });
  assert.equal(hasConv(fixedConvItem), true, 'Fixed catalog conversion affix must remain intact');

  let rngPqtu = m.createRngStreamsV4(441204);
  let rareCnt = 0;
  const hitSlot = { P: 0, Q: 0, T: 0, U: 0 };
  for (let i = 1; i <= 36000; i++) {
    const r = m.rollExpeditionLootV41({
      rngStreams: rngPqtu,
      difficulty: 'hell',
      areaLevel: 84,
      nextItemSequence: i,
      lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
      grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
      magicFind: 200,
      isBossEncounter: i % 5 === 0,
      lootContextV42: { sourceKind: 'waypoint', waypointId: 'wp_a3_mephisto', specialtyBias: { uniqueSetMult: 2.1 } },
    });
    rngPqtu = r.nextRng;
    if (r.item.rarity === 'rare') {
      rareCnt++;
      for (const af of r.item.affixes) {
        if (af.affixId === 'v41_aff_loop_slot_p_focus') hitSlot.P++;
        if (af.affixId === 'v41_aff_loop_slot_q_focus') hitSlot.Q++;
        if (af.affixId === 'v43_aff_loop_slot_t_focus') hitSlot.T++;
        if (af.affixId === 'v43_aff_loop_slot_u_focus') hitSlot.U++;
      }
    }
  }
  const pPct = (hitSlot.P / rareCnt) * 100;
  const qPct = (hitSlot.Q / rareCnt) * 100;
  const tPct = (hitSlot.T / rareCnt) * 100;
  const uPct = (hitSlot.U / rareCnt) * 100;
  assert.ok(pPct >= 0.65 && pPct <= 1.5, `P rate=${pPct.toFixed(2)}%`);
  assert.ok(qPct >= 0.5 && qPct <= 1.2, `Q rate=${qPct.toFixed(2)}%`);
  assert.ok(tPct >= 0.65 && tPct <= 1.5, `T rate=${tPct.toFixed(2)}%`);
  assert.ok(uPct >= 0.5 && uPct <= 1.2, `U rate=${uPct.toFixed(2)}%`);

  // 5. Normal speed-farm economy convergence & endgame-only 800 unique soft pity
  for (const diff of ['normal', 'nightmare']) {
    const rLow = m.rollExpeditionLootV41({
      rngStreams: m.createRngStreamsV4(441205),
      difficulty: diff,
      areaLevel: diff === 'normal' ? 34 : 52,
      nextItemSequence: 1,
      lootProgress: { normalUniqueMissCount: 799, highRuneMissCount: 0 },
      grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
      magicFind: 0,
    });
    assert.equal(rLow.nextLootProgress.normalUniqueMissCount, 799, `${diff} must not prime or cash out 800 soft pity`);
  }
  const rHellPity = m.rollExpeditionLootV41({
    rngStreams: m.createRngStreamsV4(441205),
    difficulty: 'hell',
    areaLevel: 84,
    nextItemSequence: 2,
    lootProgress: { normalUniqueMissCount: 799, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
    magicFind: 0,
  });
  assert.equal(rHellPity.item.rarity, 'unique');
  assert.equal(rHellPity.nextLootProgress.normalUniqueMissCount, 0);

  const expBossRw = m.waveRewardsForContextV42({
    areaLevel: 34, isBoss: true, playersCount: 1, rollByte: 25, lootContextV42: { sourceKind: 'expedition' },
  });
  assert.equal(expBossRw.rollEquipmentDrop, false, 'rollByte=25 >= 22 must not drop equipment on 1-wave Expedition Boss');
  assert.equal(expBossRw.dustGain, 0);
  assert.equal(expBossRw.shardGain, 1);
  assert.equal(m.computeDroppedItemSalvageDustV44('normal', 34, 'rare', 4), 1);

  // Auto-salvage rare below Lv.45 must not award +1 Forge Shard
  const sessNorm = m.createFreshPioneerSessionV41({
    accountId: 'v4412_norm',
    slotId: 'slot_norm',
    domain: 'normal',
    heroName: '普通速刷校验',
    build: {
      level: 34,
      primaryClassId: 'c4_bloodsworn',
      primaryMasteryId: '4A',
      allocatedPrimarySlots: { P: 10, Q: 10, T: 5, U: 5 },
      secondaryExpertise: null,
      allocatedAttributes: { strength: 40, dexterity: 30, vitality: 60, energy: 0 },
    },
    rngSeed: 441206,
  });
  let curNorm = sessNorm;
  for (let cid = 1; cid <= 30; cid++) {
    const out = m.applyStashOrCombatIntentV41(curNorm, {
      kind: 'settle_wave_loot_v41',
      expectedRev: curNorm.rev,
      claimId: cid,
      areaLevel: 34,
      goldGain: 0,
      dustGain: 0,
      shardGain: 0,
      rollEquipmentDrop: true,
      rollMaterialDrop: false,
      isBossEncounter: true,
      lootFilter: { salvageWhite: true, salvageOneSocketWhite: true, salvageMagic: true, salvageRare: true },
    }, 90);
    assert.ok(out.next);
    curNorm = out.next;
  }
  assert.equal(curNorm.wallet.forgeShards, 0, 'Auto-salvaging alvl 34 rares must award 0 bonus Forge Shards');

  // 6. Act 5 Baal high-tier chase unique preference (0.90 vs 0.45) & Named-Elite high-tier affix bias
  const wpBaal = m.getWaypointByIdV42('wp_a5_baal');
  assert.equal(wpBaal.specialtyBias.preferChaseUniques, true);
  const chaseEntry = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.find(
    (c) => c.rarity === 'unique' && c.minDifficulty !== 'torment' && c.minAreaLevel >= 72,
  );
  assert.ok(chaseEntry);
  const chaseBase = m.getFormalBaseByIdV41(chaseEntry.baseId);
  const wMeph = m.computeCatalogSelectionBaseWeightV44({ entry: chaseEntry, baseDef: chaseBase, isDiscovered: true, preferChaseUniques: false });
  const wBaal = m.computeCatalogSelectionBaseWeightV44({ entry: chaseEntry, baseDef: chaseBase, isDiscovered: true, preferChaseUniques: true });
  assert.equal(wMeph, 0.45);
  assert.equal(wBaal, 0.90);

  console.log('[V4.4.0.12 Gate GREEN] MI Tightening & Repeat Dampener + WT1..3 Rare/MI-Only ★T0 + 3-Piece Set Affinity + Symmetric P/Q/T/U & -15% Hell Attr + Endgame-Only 800 Pity & Normal Salvage Convergence + Baal Chase Uniques ALL PASSED.');
} finally {
  cleanup();
}
process.exit(0);
