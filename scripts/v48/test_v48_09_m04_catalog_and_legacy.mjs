#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M04 (W06) Deterministic Gate 09:
 *  1. 24-item representative upgrade manifest 1-to-1 bidirectional parity & zero non-manifest drift (§5.4 / §7)
 *  2. Legacy scope_A memory patch, scope_B catalog/runeword injection, instance-priority zero-double-registration & unknown ID conservation (§2.3 / §4.3 / T13)
 *  3. Equip -> Trigger Fire -> Unequip / 3->2 Set Drop -> Repeated Compile idempotency (W06 / T20)
 *  4. Single-shot needsV48RuleUpgradeReverify & applyV48RuleUpgradeReverifyOnce preserving unclaimed offline rewards (T13 / T19)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { buildSync } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '../..');

function loadM04Bundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m04-'));
  const out = path.join(tmp, 'm04.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
      `,
    },
  });
  return { mod: createRequire(import.meta.url)(out), cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

function mkBuild(primaryClassId = 'c1_elementalist', primaryMasteryId = '1A', level = 85) {
  return {
    level, normalMilestonesCleared: 5, primaryClassId, primaryMasteryId,
    primaryPoints: { P: 20, Q: 20, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 200, dex: 200, vit: 200, ene: 200 },
    activeSlotReplacements: [],
  };
}

function mkCatalogInstance(m, uid, catalogId, extraAffixes = []) {
  const entry = m.getEndgameCatalogEntryByIdV41(catalogId);
  assert.ok(entry, `Missing catalog entry ${catalogId}`);
  const base = m.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const fixed = entry.fixedAffixIds.map((aid) => {
    const fam = m.getAffixFamilyByIdV41(aid);
    const [lo, hi] = fam.tierRanges[3];
    return { affixId: aid, scope: fam.scope, tier: 4, reqLevel: fam.tierReqLevels[3], payload: fam.buildPayload(Math.round((lo + hi) / 2)) };
  });
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: entry.rarity, itemLevel: 80,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 24, maxInitialFp: 32, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: true, affixes: [...fixed, ...extraAffixes],
    totalGoldInvested: 120, totalDustInvested: 15, dropSalvageGold: 40, dropSalvageDust: 5,
    catalogRefId: entry.catalogId, setId: entry.setId, setPieceId: entry.setPieceId,
  };
}

function assertTriggerSpecEqual(actual, expected, label) {
  assert.ok(actual, `${label}: missing grantedTrigger`);
  assert.equal(actual.effectId, expected.effectId, `${label}: effectId`);
  assert.equal(actual.hook, expected.hook, `${label}: hook`);
  assert.deepEqual([...(actual.hooks ?? [])], [...(expected.hooks ?? [])], `${label}: hooks`);
  assert.deepEqual([...actual.allowedBases], [...expected.allowedBases], `${label}: allowedBases`);
  assert.equal(actual.personalIcdFrames, expected.personalIcdFrames, `${label}: personalIcdFrames`);
  assert.equal(actual.groupIcdId ?? undefined, expected.groupIcdId ?? undefined, `${label}: groupIcdId`);
  assert.equal(actual.groupIcdFrames ?? undefined, expected.groupIcdFrames ?? undefined, `${label}: groupIcdFrames`);
  assert.equal(actual.independentManaCost, expected.independentManaCost, `${label}: independentManaCost`);
  assert.equal(actual.baseChance, expected.baseChance, `${label}: baseChance`);
  assert.equal(actual.damageScalar, expected.damageScalar, `${label}: damageScalar`);
  assert.equal(actual.element, expected.element, `${label}: element`);
}

function verify24ManifestBidirectionalParity(m) {
  assert.equal(m.V48_REPRESENTATIVE_CATALOG_MANIFEST.length, 24);
  assert.equal(m.V48_REPRESENTATIVE_24_IDS.length, 24);
  assert.equal(m.V48_SCOPE_A_IDS.size, 5);
  assert.equal(m.V48_SCOPE_B_IDS.size, 19);
  assert.equal(m.ALL_103_UNIQUES_V46.length, 103);
  assert.equal(m.ALL_21_THREE_PIECE_SETS_V46.length, 21);
  assert.equal(m.ALL_42_RUNEWORDS_V46.length, 42);
  assert.equal(m.ALL_187_ENDGAME_CATALOG_ITEMS_V46.length, 187);
  assert.equal(m.computeGrailProgressSummaryV41({ domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 }).totalCatalogCount, 187);

  const manifestIdSet = new Set(m.V48_REPRESENTATIVE_24_IDS);
  for (const entry of m.V48_REPRESENTATIVE_CATALOG_MANIFEST) {
    assert.equal(entry.countsInGrail187, entry.category !== 'runeword', `${entry.id} grail inclusion`);
    if (entry.triggerOrigin === 'catalog_mechanism') {
      const live = m.getEndgameCatalogEntryByIdV41(entry.id);
      assertTriggerSpecEqual(live?.mechanismPayload.grantedTrigger, entry.grantedTrigger, entry.id);
    } else if (entry.triggerOrigin === 'set_3pc_bonus') {
      const setDef = m.getThreePieceSetByIdV41(entry.id);
      assert.equal(setDef?.twoPieceBonus.grantedTrigger, undefined, `${entry.id} 2pc must stay unchanged`);
      assertTriggerSpecEqual(setDef?.threePieceBonus.grantedTrigger, entry.grantedTrigger, `${entry.id}:3pc`);
    } else if (entry.triggerOrigin === 'runeword_payload') {
      const rw = m.getRunewordByIdV41(entry.id);
      const sample = rw?.buildPayload(rw.rollableRange.min);
      assertTriggerSpecEqual(sample?.grantedTrigger, entry.grantedTrigger, `${entry.id}:rw`);
    } else {
      const targetId = entry.id === 'v41_set_cathedral' ? 'v41_set_cathedral_shield' : entry.id;
      const live = m.getEndgameCatalogEntryByIdV41(targetId);
      assert.equal(live?.mechanismPayload.grantedTrigger, undefined, `${targetId} fixed-affix scope_A must not duplicate in mechanismPayload`);
      const hasFixedGrant = live?.fixedAffixIds.some((aid) => Boolean(m.getAffixFamilyByIdV41(aid)?.buildPayload(100).grantedTrigger));
      assert.equal(hasFixedGrant, true, `${targetId} must carry fixed trigger affix`);
    }
  }
  for (const u of m.ALL_103_UNIQUES_V46) {
    if (!manifestIdSet.has(u.catalogId)) {
      assert.equal(u.mechanismPayload.grantedTrigger, undefined, `Non-manifest unique ${u.catalogId} must have 0 implicit trigger edit`);
    }
  }
  for (const s of m.ALL_21_THREE_PIECE_SETS_V46) {
    if (!manifestIdSet.has(s.setId)) {
      assert.equal(s.twoPieceBonus.grantedTrigger, undefined, `Non-manifest set ${s.setId} 2pc`);
      assert.equal(s.threePieceBonus.grantedTrigger, undefined, `Non-manifest set ${s.setId} 3pc`);
    }
  }
  for (const rw of m.ALL_42_RUNEWORDS_V46) {
    if (!manifestIdSet.has(rw.runewordId)) {
      assert.equal(rw.buildPayload(rw.rollableRange.min).grantedTrigger, undefined, `Non-manifest runeword ${rw.runewordId}`);
    }
  }
}

function verifyLegacyPatchDedupAndUnknownConservation(m) {
  const cat = m.FORMAL_CATALOG_V41;
  const satchel = { capacity: 9, unlockedCapacity: 9, equippedRelics: [] };
  const b = mkBuild('c1_elementalist', '1B', 85);

  // 1) scope_A_memory_patch: legacy persisted uniq_c1_shield_frost preserves rolled D=108 & upgrades hooks/ICD/bases in memory only
  const legacyFrost = mkCatalogInstance(m, 'u_frost_old', 'v41_uniq_c1_frostfire_mantle', [{
    affixId: 'legacy_persisted_frost', scope: 'granted_mechanism', tier: 4, reqLevel: 40,
    payload: {
      grantedTrigger: {
        effectId: 'uniq_c1_shield_frost', hook: 'on_shield_broken', allowedBases: ['S', 'W'],
        personalIcdFrames: 50, independentManaCost: 0, baseChance: 1.0, damageScalar: 108, element: 'cold',
      },
    },
  }]);
  const jsonBefore = JSON.stringify(legacyFrost);
  const snapFrost = m.compileLoadoutToBattleWorldV4({ build: b, equippedBySlot: { bodyArmor: legacyFrost }, relicSatchel: satchel, catalog: cat });
  assert.equal(JSON.stringify(legacyFrost), jsonBefore, 'scope_A compile must NEVER mutate persisted item JSON');
  assert.equal(snapFrost.equipmentTriggers.length, 1, 'Catalog + persisted uniq_c1_shield_frost must deduplicate to 1');
  assert.equal(snapFrost.equipmentTriggers[0].damageScalar, 108, 'Instance damageScalar D=108 must take priority over catalog D=120');
  assert.deepEqual([...(snapFrost.equipmentTriggers[0].hooks ?? [])], ['on_shield_broken', 'on_block']);
  assert.equal(snapFrost.equipmentTriggers[0].personalIcdFrames, 125);
  assert.equal(snapFrost.equipmentTriggers[0].groupIcdId, 'grp_shield_frost');
  assert.deepEqual([...snapFrost.equipmentTriggers[0].allowedBases], ['S', 'W', 'B']);

  // 2) scope_B_catalog_upgrade: surge gloves with pre-existing proc_arc_bolt affix (D=112) deduplicates with instance priority
  const surgeClean = mkCatalogInstance(m, 'u_surge_1', 'v41_uniq_c1_surge_gloves');
  const snapSurgeClean = m.compileLoadoutToBattleWorldV4({ build: b, equippedBySlot: { gloves: surgeClean }, relicSatchel: satchel, catalog: cat });
  assert.equal(snapSurgeClean.equipmentTriggers.length, 1);
  assert.equal(snapSurgeClean.equipmentTriggers[0].damageScalar, 90);

  const surgeWithRoll = mkCatalogInstance(m, 'u_surge_2', 'v41_uniq_c1_surge_gloves', [{
    affixId: 'v41_aff_grant_onhit_arc', scope: 'granted_mechanism', tier: 5, reqLevel: 60,
    payload: m.getAffixFamilyByIdV41('v41_aff_grant_onhit_arc').buildPayload(112),
  }]);
  const snapSurgeRoll = m.compileLoadoutToBattleWorldV4({ build: b, equippedBySlot: { gloves: surgeWithRoll }, relicSatchel: satchel, catalog: cat });
  assert.equal(snapSurgeRoll.equipmentTriggers.length, 1, 'Catalog + instance proc_arc_bolt must NEVER double-register');
  assert.equal(snapSurgeRoll.equipmentTriggers[0].damageScalar, 112, 'Instance D=112 wins over catalog D=90');

  // 3) Cathedral shield single registration & legacy V4.7 persisted runewords vs fresh V4.8 runewords
  const cathShield = mkCatalogInstance(m, 'u_cath_sh', 'v41_set_cathedral_shield');
  const snapCath = m.compileLoadoutToBattleWorldV4({ build: mkBuild('c5_paladin', '5B', 85), equippedBySlot: { offHand: cathShield }, relicSatchel: satchel, catalog: cat });
  assert.equal(snapCath.equipmentTriggers.length, 1, 'Cathedral shield registers strictly 1 proc_holy_pulse');

  const shieldBase = m.ALL_90_ITEM_BASES_V41.find((x) => x.category === 'round_shield' && x.maxSockets >= 4);
  const rwExile = m.getRunewordByIdV41('v46_rw_exile_vow');
  const legacyExile = {
    itemUid: 'rw_exile_v47', baseId: shieldBase.baseId, tier: shieldBase.tier, rarity: 'normal', itemLevel: 85,
    maxSockets: 4, sockets: rwExile.sequence.map((runeId) => ({ kind: 'rune', runeId })),
    activeRunewordId: 'v46_rw_exile_vow', runewordReqLevel: rwExile.reqLevel,
    runewordPayload: { flatArmor: 277, maxResBonus: [0, 4, 4, 0, 0, 0], onBlockHealFlat: 40, allyDefenseAuraAuthorized: true },
    remainingFp: 0, maxInitialFp: 0, corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: true, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
  const legacyExileBefore = JSON.stringify(legacyExile);
  const freshExile = { ...legacyExile, itemUid: 'rw_exile_v48', runewordPayload: rwExile.buildPayload(277) };
  const bPal = mkBuild('c5_paladin', '5B', 85);
  const snapLegacyHero = m.compileLoadoutToBattleWorldV4({ build: bPal, equippedBySlot: { offHand: legacyExile }, relicSatchel: satchel, catalog: cat });
  const snapFreshHero = m.compileLoadoutToBattleWorldV4({ build: bPal, equippedBySlot: { offHand: freshExile }, relicSatchel: satchel, catalog: cat });
  const snapLegacyMerc = m.compileLoadoutToBattleWorldV4({ build: bPal, equippedBySlot: {}, mercEquippedBySlot: { mercOffHand: legacyExile }, relicSatchel: satchel, catalog: cat });
  assert.equal(JSON.stringify(legacyExile), legacyExileBefore, 'Legacy runeword JSON must stay untouched');
  assert.equal(snapLegacyHero.equipmentTriggers.length, 1);
  assert.equal(snapFreshHero.equipmentTriggers.length, 1, 'Fresh V4.8 runeword must not double-register');
  assert.equal(snapLegacyHero.liveArmor, snapFreshHero.liveArmor, 'Rolled flatArmor=277 preserved');
  assert.equal(snapLegacyMerc.equipmentTriggers.length, 0, 'Merc wearing allyDefenseAuraAuthorized-only Exile Vow registers 0 hero triggers');

  // 4) Crafted MI keeps crafted affixes & FP + Unknown ID conservation
  const craftedMi = mkCatalogInstance(m, 'mi_cleaver_1', 'v41_mi_crimson_cleaver', [{
    affixId: 'v41_aff_local_wep_flat_phys', scope: 'local_carrier', tier: 4, reqLevel: 35,
    payload: m.getAffixFamilyByIdV41('v41_aff_local_wep_flat_phys').buildPayload(26),
  }]);
  const snapMi = m.compileLoadoutToBattleWorldV4({ build: mkBuild('c4_bloodsworn', '4A', 85), equippedBySlot: { mainHand: craftedMi }, relicSatchel: satchel, catalog: cat });
  assert.equal(snapMi.equipmentTriggers.length, 1);
  assert.equal(snapMi.equipmentTriggers[0].effectId, 'proc_parry_riposte');
  assert.ok(snapMi.mainHandCarrier.localFlat[0] >= 26, 'Crafted MI local flat phys preserved');

  const unkCat = m.inspectUnknownItemReferenceV48({ ...surgeClean, catalogRefId: 'v99_unknown_unique' }, cat);
  assert.equal(unkCat.unavailable, true);
  assert.ok(unkCat.noticeZh?.includes('目录项暂不可用'));
}

function verifyEquipUnequipSetDropAndRepeatedCompile(m) {
  const cat = m.FORMAL_CATALOG_V41;
  const satchel = { capacity: 9, unlockedCapacity: 9, equippedRelics: [] };
  const b4A = mkBuild('c4_bloodsworn', '4A', 85);
  const p1 = mkCatalogInstance(m, 's4a_1', 'v41_set_4A_helm');
  const p2 = mkCatalogInstance(m, 's4a_2', 'v41_set_4A_gloves');
  const p3 = mkCatalogInstance(m, 's4a_3', 'v41_set_4A_belt');
  const snap3A = m.compileLoadoutToBattleWorldV4({ build: b4A, equippedBySlot: { helm: p1, gloves: p2, belt: p3 }, relicSatchel: satchel, catalog: cat });
  const snap3B = m.compileLoadoutToBattleWorldV4({ build: b4A, equippedBySlot: { helm: p1, gloves: p2, belt: p3 }, relicSatchel: satchel, catalog: cat });
  assert.equal(snap3A.equipmentTriggers.length, 1);
  assert.equal(snap3B.equipmentTriggers.length, 1, 'Repeated compile must not add duplicate instances');
  assert.equal(snap3A.equipmentTriggers[0].effectId, 'proc_parry_riposte');

  const snap2 = m.compileLoadoutToBattleWorldV4({ build: b4A, equippedBySlot: { helm: p1, gloves: p2 }, relicSatchel: satchel, catalog: cat });
  assert.equal(snap2.equipmentTriggers.length, 0, '3->2 piece drop must immediately deregister 3pc trigger');
  assert.ok(snap2.weaponParryChance >= 0.08, '2pc +8% parry retained after 3->2 drop');
}

function verifyRuleUpgradeReverifyAndOfflineConservation(m) {
  const baseSess = m.createFreshPioneerSessionV41({
    accountId: 'acc', domain: 'normal', slotId: 'slot_1', heroName: '测试先驱',
    build: mkBuild('c1_elementalist', '1A', 60), seed: 480409, createdLogicalMs: 1000,
  });
  const mkEnv = (patch) => ({ ...m.toEnvelopeDraftV41({ ...baseSess, ...patch }, 3), payloadSha256: 'sha_stub' });
  const mkUnlockedSlot = () => ({
    slotId: 'slot_1',
    waypointOfflineQualByKey: {
      'wp_a1_moor:normal:wt0': { status: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 5, fingerprint: 'fp0', nextWave: 1, samples: [], effectiveSamples: [{ ticks: 40, input: {} }] },
    },
  });

  // Pure unaffected legacy build -> stays unlocked, marks schema 'v4.8.0'
  const slotPure = mkUnlockedSlot();
  const resPure = m.applyV48RuleUpgradeReverifyOnce(slotPure, mkEnv({ equippedBySlot: {} }));
  assert.equal(resPure.affected, false);
  assert.equal(slotPure.waypointOfflineQualByKey['wp_a1_moor:normal:wt0'].status, 'unlocked');
  assert.equal(slotPure.v48RuleReverifyAppliedSchema, 'v4.8.0');

  // Affected legacy build (scope_B + active trigger) with unclaimed offlinePlan -> downgrades ONCE, preserves offlinePlan & samples
  const frozenPlan = { firstClaimId: 10, seconds: 3600, batches: 1, done: 0, areaLevel: 45, frames: 90000, waves: 0 };
  const envAffected = mkEnv({
    equippedBySlot: { gloves: mkCatalogInstance(m, 'g_surge', 'v41_uniq_c1_surge_gloves') },
    offlinePlan: frozenPlan,
  });
  const slotAff = mkUnlockedSlot();
  const resAff1 = m.applyV48RuleUpgradeReverifyOnce(slotAff, envAffected);
  assert.equal(resAff1.applied, true);
  assert.equal(resAff1.affected, true);
  assert.ok(resAff1.matchedReasons.includes('active_trigger') && resAff1.matchedReasons.includes('scope_b_catalog_item'));
  assert.equal(slotAff.waypointOfflineQualByKey['wp_a1_moor:normal:wt0'].status, 'reverify_build_changed');
  assert.equal(slotAff.waypointOfflineQualByKey['wp_a1_moor:normal:wt0'].effectiveSamples.length, 1, 'Pre-upgrade effectiveSamples preserved');
  assert.deepEqual(envAffected.offlinePlan, frozenPlan, 'Unclaimed pre-upgrade offlinePlan 100% preserved');

  // Re-unlock under V4.8 then cold-reopen -> idempotent no-op
  slotAff.waypointOfflineQualByKey['wp_a1_moor:normal:wt0'].status = 'unlocked';
  const resAff2 = m.applyV48RuleUpgradeReverifyOnce(slotAff, envAffected);
  assert.equal(resAff2.alreadyApplied, true);
  assert.equal(slotAff.waypointOfflineQualByKey['wp_a1_moor:normal:wt0'].status, 'unlocked');

  // 6C vanguard & moveSpeed+dodge checks
  assert.equal(m.needsV48RuleUpgradeReverify({ envelope: mkEnv({ build: mkBuild('c6_assassin', '6C', 60) }) }).affected, true);
}

const { mod, cleanup } = loadM04Bundle();
try {
  verify24ManifestBidirectionalParity(mod);
  verifyLegacyPatchDedupAndUnknownConservation(mod);
  verifyEquipUnequipSetDropAndRepeatedCompile(mod);
  verifyRuleUpgradeReverifyAndOfflineConservation(mod);
  console.log('[V4.8-M04 Gate 09 GREEN] 24/24 Representative Catalog Parity, Legacy scope_A/B Zero-Dup & Conservation, 3->2 Set Deregister & Single-Shot Rule-Upgrade Offline Reverify ALL PASSED.');
} finally {
  cleanup();
}
