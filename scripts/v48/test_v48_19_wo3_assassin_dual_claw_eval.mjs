#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · WO-3 Regression Gate: Assassin Dual-Claw Evaluation Weighting, 6C Early Dual-Wield & Comparison Copy
 */
import assert from 'node:assert/strict';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const m = await loadBalanceCoreModule();
const pmOf = (id) => m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === id);
const mkWhite = (baseId, uid) => m.createVendorBaseItemV41({ itemUid: uid, baseId, itemLevel: 26 });
const mkAff = (affixId, tier = 3) => {
  const fam = m.getAffixFamilyByIdV41(affixId);
  const [lo, hi] = fam.tierRanges[tier - 1];
  return { affixId, scope: fam.scope, tier, reqLevel: fam.tierReqLevels[tier - 1], payload: fam.buildPayload(m.quantizeAffixScalarV41((lo + hi) / 2, fam)) };
};

// 1. 6C early/mid-game (Lv.26, sub-graduation weaponMainPhys < 180): Rare off-hand claw beats white & magic shields
for (const mId of ['6C', '6B']) {
  const baseSess = createScenarioFixture(m, { pm: pmOf(mId), branch: 'L', tier: 'rare', mode: 'waves', seed: 1, level: 28 }).v41.getSession();
  const mhClaw = { ...mkWhite('v41_base_33_shadow_claw_norm', `mh_${mId}`), rarity: 'rare', affixes: [mkAff('v41_aff_local_wep_ed', 2), mkAff('v41_aff_local_wep_ias', 2)] };
  const { offHand: _dropOh, ...eqWithoutOff } = baseSess.equippedBySlot;
  const sess1H = {
    ...baseSess,
    difficulty: 'normal',
    build: { ...baseSess.build, level: 28, normalMilestonesCleared: 2, primaryPoints: { P: 8, Q: 8, T: 4, U: 4 }, secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 30, dex: 45, vit: 40, ene: 10 } },
    equippedBySlot: { mainHand: mhClaw, boots: mkWhite('v41_base_22_boot_light_norm', `bt_${mId}`), bodyArmor: mkWhite('v41_base_26_body_armor_norm', `ba_${mId}`) },
  };
  const rareOffClaw = {
    ...mkWhite('v41_base_33_shadow_claw_norm', `oh_claw_${mId}`),
    rarity: 'rare',
    affixes: [mkAff('v41_aff_local_wep_ed', 2), mkAff('v41_aff_local_wep_ias', 2), mkAff('v41_aff_core_perm_dex', 2)],
  };
  const whiteShield = mkWhite('v41_base_20_shield_round_norm', `sh_white_${mId}`);
  const blueShield = { ...mkWhite('v41_base_20_shield_round_norm', `sh_blue_${mId}`), rarity: 'magic', affixes: [mkAff('v41_aff_core_flat_armor', 2)] };

  const evaluator = m.createEquipmentEvaluatorV41(sess1H, m.FORMAL_CATALOG_V41);
  const evClaw = evaluator(rareOffClaw);
  const evWhiteSh = evaluator(whiteShield);
  const evBlueSh = evaluator(blueShield);
  assert.equal(evClaw.bestSlot, 'offHand');
  assert.equal(evClaw.upgrade, true);
  assert.ok(evClaw.gain > evWhiteSh.gain, `${mId}: rare off-hand claw gain (${evClaw.gain.toFixed(2)}%) must beat white shield (${evWhiteSh.gain.toFixed(2)}%)`);
  assert.ok(evClaw.gain > evBlueSh.gain, `${mId}: rare off-hand claw gain (${evClaw.gain.toFixed(2)}%) must beat basic blue shield (${evBlueSh.gain.toFixed(2)}%)`);

  const beforeSnap = m.compileLoadoutToBattleWorldV4({ ...sess1H, catalog: m.FORMAL_CATALOG_V41 });
  const l3Claw = m.evaluateInventoryItemL3V44({ session: sess1H, compilationKey: `k_${mId}`, beforeSnap, item: rareOffClaw });
  const l3BlueSh = m.evaluateInventoryItemL3V44({ session: sess1H, compilationKey: `k_${mId}`, beforeSnap, item: blueShield });
  assert.ok(l3Claw.marginalEstimate.compositeGainPct > l3BlueSh.marginalEstimate.compositeGainPct, `${mId} L3 claw > blue shield`);

  // Once dual-wielding claws, a plain white/blue shield must NOT be recommended as an upgrade
  const sessDual = { ...sess1H, equippedBySlot: { ...sess1H.equippedBySlot, offHand: rareOffClaw } };
  const evShOnDual = m.createEquipmentEvaluatorV41(sessDual, m.FORMAL_CATALOG_V41)(blueShield);
  assert.equal(evShOnDual.upgrade, false, `${mId}: blue shield must not be recommended over dual rare claws`);

  if (mId === '6C') {
    const msg = evClaw.reasonsV48?.find((r) => r.code === 'offhand_ignored_by_mainhand_skill')?.messageZh ?? '';
    assert.ok(msg.includes('-1F') && msg.includes('65%'), `Expected -1F & 65% in 6C comparison reason, got: ${msg}`);
  }
}

// 2. 6A Trap Assassin (caster construct 'S') still values shield/focus defense & caster stats
const s6A = createScenarioFixture(m, { pm: pmOf('6A'), branch: 'L', tier: 'rare', mode: 'waves', seed: 1, level: 28 }).v41.getSession();
const { offHand: _oh6a, ...eq6aNoOff } = s6A.equippedBySlot;
const s6A1H = { ...s6A, difficulty: 'normal', build: { ...s6A.build, level: 28, normalMilestonesCleared: 2, primaryPoints: { P: 8, Q: 8, T: 4, U: 4 }, secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 30, dex: 45, vit: 40, ene: 10 } }, equippedBySlot: { mainHand: mkWhite('v41_base_04_claw_norm', 'mh_6a') } };
const resShield = { ...mkWhite('v41_base_20_shield_round_norm', 'sh_6a'), rarity: 'magic', affixes: [mkAff('v41_aff_core_max_life', 2)] };
const ev6ASh = m.createEquipmentEvaluatorV41(s6A1H, m.FORMAL_CATALOG_V41)(resShield);
assert.equal(ev6ASh.upgrade, true, '6A construct mastery must still accept defensive shield in empty offHand');

console.log('[PASS] test_v48_19 6B/6C offense-weighted dual-claw preference, 6A shield compatibility & -1F/65% copy verified');
