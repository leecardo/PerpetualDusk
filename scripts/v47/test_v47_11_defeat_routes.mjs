#!/usr/bin/env node
/**
 * PerpetualDusk V4.7fix · Suite 11: Defeat Net-Benefit Remediation & Per-Waypoint Material Pathfinding (FIX-16)
 */

import assert from 'node:assert/strict';
import { mkBuildV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import { loadV47CombatApi } from './_m01CombatBaselineHelpersV47.mjs';

function makeBaseHellSession(api) {
  const cat = api.FORMAL_CATALOG_V41;
  let sess = api.createFreshPioneerSessionV41({
    accountId: 'acc_fix16',
    slotId: 'slot_fix16',
    domain: 'normal',
    build: mkBuildV46('c5_paladin', '5A', {}),
    heroName: 'Fix16Probe',
    seed: 471116,
  });
  sess = {
    ...sess,
    difficulty: 'hell',
    build: { ...sess.build, level: 80, allocatedAttributes: { str: 150, dex: 130, vit: 160, ene: 100 } },
    wallet: { ...sess.wallet, gold: 80000, arcaneDust: 600, forgeShards: 40, miasmaEssence: 4, stygianSigil: 3 },
  };
  return { sess, cat };
}

function testUncapped30Of75NeverPrioritizesPureMaxRes(api) {
  const { sess, cat } = makeBaseHellSession(api);
  // Hell penalty = -100%. Give +130% raw fire res on belt -> effective Fire Res = 30% / 75% (uncapped, 0 overflow!)
  const beltBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'belt' && b.tier === 'normal');
  const armorBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'normal');
  const helmBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('helm') && b.tier === 'normal');

  const belt130 = {
    itemUid: 'eq_belt_30', baseId: beltBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 0, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [{ affixId: 'v41_aff_core_res_fire', scope: 'conversion_and_pen', tier: 5, reqLevel: 1, payload: { resistances: [0, 124, 0, 0, 0, 0] } }],
  };
  const bodyOpenW11 = {
    itemUid: 'eq_body_w11', baseId: armorBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 24, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [{ affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 3, reqLevel: 1, payload: { flatMaxLife: 80 } }],
  };
  // Put a pure +3% max fire res helm in bag (0 flat fire res -> keeps 30/75 -> 30/78, 0 net effective gain!)
  const pureMaxResHelm = {
    itemUid: 'bag_maxres_only', baseId: helmBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 18, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [{ affixId: 'v46_aff_max_elem_ward', scope: 'conversion_and_pen', tier: 5, reqLevel: 1, payload: { maxResBonus: [0, 3, 3, 3, 0, 0] } }],
  };

  const s30 = {
    ...sess,
    equippedBySlot: { belt: belt130, bodyArmor: bodyOpenW11 },
    inventory: [pureMaxResHelm],
  };
  const snap30 = api.compileLoadoutToBattleWorldV4({ ...s30, catalog: cat });
  const fireSt = api.computeEffectiveResistForDifficultyV44(snap30, 'hell', 'fire');
  assert.equal(fireSt.effectivePct, 30);
  assert.equal(fireSt.capPct, 75);

  const plan30 = api.evaluatePrimaryDefeatRemediationV47({
    session: s30, beforeSnap: snap30, dominantElement: 'fire', catalog: cat,
  });
  // Must NOT swap to pure +maxRes helm AND must NOT direct-forge pure +maxRes (`v46_aff_max_elem_ward`) or `v46_aff_overcap_regen`!
  assert.notEqual(plan30.targetItemUid, 'bag_maxres_only', '30/75 fire res must NOT swap to pure +maxRes helm');
  assert.notEqual(plan30.targetAffixId, 'v46_aff_max_elem_ward', '30/75 fire res must NOT prioritize +maxRes W11 affix');
  assert.notEqual(plan30.targetAffixId, 'v46_aff_overcap_regen', '30/75 fire res with 0 overcap must NOT recommend overcap regen');
  assert.equal(plan30.kind, 'direct_forge');
  assert.equal(plan30.targetAffixId, 'v46_aff_dot_mitigation');

  // When bodyArmor ALREADY has `v46_aff_dot_mitigation` (so only `v46_aff_max_elem_ward` remains compatible on bodyArmor)
  // and no other net-positive option exists -> MUST honestly return `none` instead of wasting miasma on +maxRes at 30/75!
  const bodyAlreadyDot = {
    ...bodyOpenW11,
    affixes: [
      ...bodyOpenW11.affixes,
      { affixId: 'v46_aff_dot_mitigation', scope: 'global_character', tier: 4, reqLevel: 1, payload: { dotMitigationPct: 16 } },
    ],
  };
  const sOnlyMaxLeft = { ...s30, equippedBySlot: { belt: belt130, bodyArmor: bodyAlreadyDot }, inventory: [] };
  const snapOnlyMax = api.compileLoadoutToBattleWorldV4({ ...sOnlyMaxLeft, catalog: cat });
  const planNone = api.evaluatePrimaryDefeatRemediationV47({
    session: sOnlyMaxLeft, beforeSnap: snapOnlyMax, dominantElement: 'fire', catalog: cat,
  });
  assert.equal(planNone.kind, 'none', 'When only zero-benefit +maxRes W11 remains at 30/75, must return honest none fallback');

  // Unaffordable W11 (miasmaEssence = 1 < 2 required) -> honest `none` fallback
  const sUnaffordable = { ...s30, inventory: [], wallet: { ...s30.wallet, miasmaEssence: 1 } };
  const planPoor = api.evaluatePrimaryDefeatRemediationV47({
    session: sUnaffordable, beforeSnap: snap30, dominantElement: 'fire', catalog: cat,
  });
  assert.equal(planPoor.kind, 'none', 'Insufficient miasmaEssence must NOT recommend unaffordable direct_forge');
}

function testCappedWithOverflowUnlocksMaxResUpgrade(api) {
  const { sess, cat } = makeBaseHellSession(api);
  const beltBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'belt' && b.tier === 'normal');
  const armorBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'normal');
  const helmBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.allowedHeroSlots.includes('helm') && b.tier === 'normal');

  // +195% raw fire res in Hell (-100%) -> 95% penalized uncapped, capped at 75% (+20% overflow!)
  const belt195 = {
    itemUid: 'eq_belt_195', baseId: beltBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 0, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [{ affixId: 'v41_aff_core_res_fire', scope: 'conversion_and_pen', tier: 5, reqLevel: 1, payload: { resistances: [0, 195, 0, 0, 0, 0] } }],
  };
  const bodyOpenW11 = {
    itemUid: 'eq_body_cap', baseId: armorBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 24, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [{ affixId: 'v41_aff_core_max_life', scope: 'global_character', tier: 3, reqLevel: 1, payload: { flatMaxLife: 80 } }],
  };
  const pureMaxResHelm = {
    itemUid: 'bag_maxres_3', baseId: helmBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 0, totalGoldInvested: 0, totalDustInvested: 0,
    sockets: [], affixes: [{ affixId: 'v46_aff_max_elem_ward', scope: 'conversion_and_pen', tier: 5, reqLevel: 1, payload: { maxResBonus: [0, 3, 3, 3, 0, 0] } }],
  };

  // 1) With pure +3% max fire res helm in bag at 75/75 (+20% overflow) -> swap_gear unlocks 75% -> 78% (+3% net effective)!
  const sOverSwap = { ...sess, equippedBySlot: { belt: belt195, bodyArmor: bodyOpenW11 }, inventory: [pureMaxResHelm] };
  const snapOverSwap = api.compileLoadoutToBattleWorldV4({ ...sOverSwap, catalog: cat });
  const pSwap = api.evaluatePrimaryDefeatRemediationV47({
    session: sOverSwap, beforeSnap: snapOverSwap, dominantElement: 'fire', catalog: cat,
  });
  assert.equal(pSwap.kind, 'swap_gear', 'At 75/75 with +20% overflow, +3% maxRes swap item yields +3% net effective res');
  assert.equal(pSwap.targetItemUid, 'bag_maxres_3');
  assert.equal(pSwap.executableSwap.effectiveResistGainPct, 3);

  // 2) Without bag swap, W11 direct_forge recommends `v46_aff_max_elem_ward` when 75/75 with overflow!
  const sOverForge = { ...sOverSwap, inventory: [] };
  const snapOverForge = api.compileLoadoutToBattleWorldV4({ ...sOverForge, catalog: cat });
  const pForge = api.evaluatePrimaryDefeatRemediationV47({
    session: sOverForge, beforeSnap: snapOverForge, dominantElement: 'fire', catalog: cat,
  });
  assert.equal(pForge.kind, 'direct_forge');
  assert.equal(pForge.targetAffixId, 'v46_aff_max_elem_ward', 'At 75/75 with +20% overflow, +maxRes W11 unlocks real effective mitigation');
}

function testPerBossWaypointPathfindingAndOfflineQualification(api) {
  const { sess, cat } = makeBaseHellSession(api);
  const armorBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.tier === 'normal');
  const weaponBase = api.ALL_90_ITEM_BASES_V41.find((b) => b.baseId === 'v41_base_01_broadsword_norm') || api.ALL_90_ITEM_BASES_V41[0];
  const eqArmor = {
    itemUid: 'path_armor', baseId: armorBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 24, totalGoldInvested: 0, totalDustInvested: 0, sockets: [], affixes: [],
  };
  const eqSword = {
    itemUid: 'path_sword', baseId: weaponBase.baseId, rarity: 'rare', itemLevel: 78,
    corrupted: false, locked: false, remainingFp: 24, totalGoldInvested: 0, totalDustInvested: 0, sockets: [], affixes: [],
  };
  const poorSess = {
    ...sess,
    equippedBySlot: { bodyArmor: eqArmor, mainHand: eqSword },
    wallet: { ...sess.wallet, miasmaEssence: 0, stygianSigil: 0 },
  };

  // 1) Only Hell Act 1 unlocked (`hell: [1]`): A1 Andariel reachable, A2 Duriel MUST NOT be marked unlockedNow!
  const qDef = api.quoteW11DirectForgeV46(poorSess, { itemUid: 'path_armor', pool: 'defense', affixId: 'v46_aff_dot_mitigation' }, cat);
  const diagHellA1 = api.evaluateW11MaterialPathfindingV47({
    session: poorSess, item: eqArmor, pool: 'defense', affixId: 'v46_aff_dot_mitigation', quote: qDef,
    hostUnlockedDifficulties: ['normal', 'nightmare', 'hell'],
    hostUnlockedActsByDiff: { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1] },
  });
  const miasmaSources = diagHellA1.deficits.find((d) => d.key === 'miasmaEssence').sources;
  const srcNmBaal = miasmaSources.find((s) => s.waypointId === 'wp_a5_baal' && s.difficultyZh === '噩梦');
  const srcHellA1 = miasmaSources.find((s) => s.waypointId === 'wp_a1_andariel');
  const srcHellA2 = miasmaSources.find((s) => s.waypointId === 'wp_a2_duriel');
  assert.ok(srcNmBaal && srcNmBaal.unlockedNow === true);
  assert.ok(srcHellA1 && srcHellA1.unlockedNow === true, 'Hell A1 Andariel must be unlocked when Hell Act 1 is open');
  assert.ok(srcHellA2 && srcHellA2.unlockedNow === false && Boolean(srcHellA2.prerequisiteGoalZh), 'Hell A2 Duriel MUST NOT be reachable when only Hell A1 is unlocked');
  assert.equal(srcHellA1.offlineQualifiedNow, false, 'Unlocked waypoint without 15-wave verification must report offlineQualifiedNow=false');
  for (const fingerprint of ['old', 'current']) {
    const result = api.evaluateW11MaterialPathfindingV47({
      session: poorSess, item: eqArmor, pool: 'defense', affixId: 'v46_aff_dot_mitigation', quote: qDef,
      hostUnlockedDifficulties: ['hell'], hostUnlockedActsByDiff: { hell: [1] }, hostBuildFingerprint: 'current',
      hostWaypointOfflineQualByKey: { 'wp_a1_andariel:hell:wt0': { fingerprint, status: 'unlocked', effectiveSamples: Array(5).fill({}) } },
    });
    const source = result.deficits.flatMap(d => d.sources).find(s => s.waypointId === 'wp_a1_andariel');
    assert.equal(source.offlineQualifiedNow, fingerprint === 'current');
  }

  // 2) Only up to Hell Act 3 unlocked (`hell: [1, 2, 3]`): A3 Mephisto reachable, A4 Diablo & A5 Baal & Pandemonium MUST be locked!
  const masAffix = api.listCompatibleW11PoolAffixesV46(weaponBase.category, 'mastery')[0];
  const qMas = api.quoteW11DirectForgeV46(poorSess, { itemUid: 'path_sword', pool: 'mastery', affixId: masAffix }, cat);
  const diagHellA3 = api.evaluateW11MaterialPathfindingV47({
    session: poorSess, item: eqSword, pool: 'mastery', affixId: masAffix, quote: qMas,
    hostUnlockedDifficulties: ['normal', 'nightmare', 'hell'],
    hostUnlockedActsByDiff: { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1, 2, 3] },
  });
  const sigilSources = diagHellA3.deficits.find((d) => d.key === 'stygianSigil').sources;
  const srcA3 = sigilSources.find((s) => s.waypointId === 'wp_a3_mephisto');
  const srcA4 = sigilSources.find((s) => s.waypointId === 'wp_a4_diablo');
  const srcA5 = sigilSources.find((s) => s.waypointId === 'wp_a5_baal');
  const srcRealm = sigilSources.find((s) => s.sourceId === 'hell_pandemonium_realm');
  assert.ok(srcA3 && srcA3.unlockedNow === true, 'Hell A3 Mephisto must be unlocked when Hell A1-A3 are open');
  assert.ok(srcA4 && srcA4.unlockedNow === false && Boolean(srcA4.prerequisiteGoalZh), 'Hell A4 Diablo MUST be locked when only Hell A1-A3 are open');
  assert.ok(srcA5 && srcA5.unlockedNow === false && Boolean(srcA5.prerequisiteGoalZh), 'Hell A5 Baal MUST be locked when only Hell A1-A3 are open');
  assert.ok(srcRealm && srcRealm.unlockedNow === false && Boolean(srcRealm.prerequisiteGoalZh), 'Pandemonium Realm MUST be locked before Hell A5 clear');
}

const { api, cleanup } = loadV47CombatApi();
try {
  testUncapped30Of75NeverPrioritizesPureMaxRes(api);
  testCappedWithOverflowUnlocksMaxResUpgrade(api);
  testPerBossWaypointPathfindingAndOfflineQualification(api);
  console.log('[V47-11 Defeat Net-Benefit & Waypoint Pathfinding GREEN] FIX-16 all passed.');
} finally {
  cleanup();
}
