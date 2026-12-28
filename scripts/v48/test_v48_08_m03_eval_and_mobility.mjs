#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M03 Deterministic Gate 08: BUG-05 Single-Source Evaluation Parity, 3 moveSpeedPct Entries & Live Catalysis
 * Covers T04, T05 (Layers 1 & 2, relative error <= 1e-6, zero session mutation), and T19 core mobility/maneuver contracts.
 */
import assert from 'node:assert/strict';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

function assertNear(actual, expected, relTol = 1e-6, msg = '') {
  const diff = Math.abs(actual - expected);
  const scale = Math.max(1, Math.abs(expected));
  assert.ok(diff <= scale * relTol, `${msg} expected=${expected}, actual=${actual}, diff=${diff}`);
}

function pmOf(m, id) {
  return m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
}

function mkAffix(m, affixId, tier = 5, ratio = 1) {
  const fam = m.getAffixFamilyByIdV41(affixId);
  const idx = Math.max(0, Math.min(fam.tierRanges.length - 1, tier - 1));
  const [lo, hi] = fam.tierRanges[idx];
  const scalar = m.quantizeAffixScalarV41(lo + (hi - lo) * ratio, fam);
  return { affixId: fam.affixId, scope: fam.scope, tier: idx + 1, reqLevel: fam.tierReqLevels[idx], payload: fam.buildPayload(scalar) };
}

function mkWhite(m, baseId, uid) {
  const b = m.FORMAL_CATALOG_V41.getBaseById(baseId);
  return {
    itemUid: uid, baseId: b.baseId, tier: b.tier, rarity: 'normal', itemLevel: Math.max(1, b.reqLevel),
    maxSockets: b.maxSockets, sockets: [], activeRunewordId: null, remainingFp: b.initialFpMin,
    maxInitialFp: b.initialFpMin, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
    locked: false, affixes: [], totalGoldInvested: b.vendorBuyGold, totalDustInvested: 0,
    dropSalvageGold: 0, dropSalvageDust: 0,
  };
}

function mkCatalog(m, catalogId, uid, affixTier = 3) {
  const entry = m.getEndgameCatalogEntryByIdV41(catalogId);
  const base = m.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  return {
    ...mkWhite(m, entry.baseId, uid),
    catalogRefId: entry.catalogId, rarity: entry.rarity, setId: entry.setId, setPieceId: entry.setPieceId,
    itemLevel: Math.max(entry.minAreaLevel, base.reqLevel),
    affixes: entry.fixedAffixIds.map(id => mkAffix(m, id, affixTier, 0.8)),
  };
}

function verifyMoveSpeedThreeEntriesAndLiveCatalysis(m) {
  assertNear(m.computeEffectiveMoveSpeedPctV48(40), 80 / 3, 1e-9, 'e(40)=26.67');
  assert.equal(m.computeEffectiveMoveSpeedPctV48(150), 45);
  for (const [mv, expCamp, expMan, expD0, expD20, expD24] of [
    [0, 8, 150, 10, 9, 9],
    [18, 7, 136, 10, 8, 8],
    [31, 7, 129, 9, 8, 8],
    [40, 7, 125, 9, 8, 8],
    [58, 6, 120, 9, 8, 8],
    [99, 6, 113, 9, 8, 7],
    [103, 6, 113, 9, 8, 7],
  ]) {
    assert.equal(m.computeCampDepartureFramesV48(8, mv), expCamp, `camp(${mv})`);
    assert.equal(m.computeTacticalManeuverCooldownFramesV48(mv), expMan, `maneuver(${mv})`);
    assert.equal(m.computeDodgeRecoveryFramesV48(0, mv), expD0, `dodge0(${mv})`);
    assert.equal(m.computeDodgeRecoveryFramesV48(20, mv), expD20, `dodge20(${mv})`);
    assert.equal(m.computeDodgeRecoveryFramesV48(24, mv), expD24, `dodge24(${mv})`);
  }

  // Entry 1 & 2 live hostSession integration (anti-double-count frw & dynamic tactical maneuver cooldown log)
  const pm4A = pmOf(m, '4A');
  const fix = createScenarioFixture(m, { pm: pm4A, branch: 'L', tier: 'naked', mode: 'waves', seed: 1 });
  const st = { faster_run_walk: 15 };
  const s4A = fix.v41.getSession();
  const boots40 = { ...mkWhite(m, 'v41_base_22_boot_light_norm', 'bt40'), rarity: 'magic', affixes: [{ affixId: 'mv40', scope: 'global', tier: 1, reqLevel: 1, payload: { moveSpeedPct: 40 } }] };
  const snap40 = m.compileLoadoutToBattleWorldV4({ ...s4A, equippedBySlot: { ...s4A.equippedBySlot, boots: boots40 }, catalog: m.FORMAL_CATALOG_V41 });
  m.applyV41FullOverlayToHeroStatsV4(st, s4A, snap40);
  assert.equal(st.v41_move_speed_pct, 40);
  assert.equal(st.faster_run_walk, 55, 'Host faster_run_walk includes 15 inherent + 40 equip');
  const nonEquipFrw = Math.max(0, st.faster_run_walk - st.v41_move_speed_pct);
  assert.equal(nonEquipFrw, 15, 'Stripping equip moveSpeedPct prevents double-counting');
  assert.equal(m.computeCampDepartureFramesV48(Math.max(4, 8 - Math.floor(nonEquipFrw / 20)), st.v41_move_speed_pct_raw), 7);

  fix.w.hero.moveSpeedPct = 40;
  m.Game.combat.tacticalManeuverCd = 0;
  m.Game.combat.hero.hp = 500; m.Game.combat.hero.maxHp = 1000;
  assert.equal(m.triggerTacticalManeuver(), true);
  assert.equal(m.Game.combat.tacticalManeuverCd, 125, 'm=40 -> 125F (5.00s) maneuver cooldown');
  assert.equal(fix.w.hero.tacticalManeuverCdFramesV48, 125);
  assert.equal(m.Game.combat.tacticalManeuverBuffTicks, 50);
  assert.equal(m.Game.combat.hero.hp, 560);

  // Live 4B.Q on_ailment_catalysis: mere life_paid_ok with 0 bleed -> 0 candidates; with real bleed -> 1 candidate
  const w4B = m.createInitialBattleWorldV4({
    build: { level: 60, normalMilestonesCleared: 5, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4B', primaryPoints: { P: 15, Q: 12, T: 6, U: 6 }, branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 100, dex: 80, vit: 100, ene: 60 }, activeSlotReplacements: [] },
    rng: m.createRngStreamsV4(11),
    enemies: [{ id: 'e4b', x: 2.2, y: 0, life: 50000, maxLife: 50000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  w4B.hero.weaponMainPhys = 180; w4B.hero.maxLife = 3000; w4B.hero.life = 3000;
  w4B.triggers = [{ triggerId: 'hero:eq:p0:proc_catalysis_spore_bloom', effectId: 'proc_catalysis_spore_bloom', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_ailment_catalysis', allowedBases: ['W', 'S', 'C'], maxDepth: 1, personalIcdFrames: 30, independentManaCost: 0, baseChance: 1.0, damageScalar: 150, element: 'phys' }];
  m.stepFrameV4(w4B, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  for (let i = 0; i < 20 && w4B.activeAction; i++) m.stepFrameV4(w4B, { choose: () => null });
  assert.equal(w4B.triggerBook.counters['hero:eq:p0:proc_catalysis_spore_bloom'], undefined, 'Mere life_paid_ok without rendable bleed must emit 0 catalysis opportunities');
  m.stepFrameV4(w4B, { choose: () => ({ slot: 'P', multiplier: 1 }) });
  for (let i = 0; i < 20 && w4B.activeAction; i++) m.stepFrameV4(w4B, { choose: () => null });
  assert.ok(w4B.enemies[0].ailments.length > 0, '4B.P applied rendable bleed');
  m.stepFrameV4(w4B, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  for (let i = 0; i < 20 && w4B.activeAction; i++) m.stepFrameV4(w4B, { choose: () => null });
  assert.equal(w4B.triggerBook.counters['hero:eq:p0:proc_catalysis_spore_bloom']?.actualExecuted, 1, 'Real 4B.Q bleed rend fires proc_catalysis_spore_bloom once');
}

function verifyBug05DualWieldAndShadowCloneParity(m) {
  // BUG-05a: Dual-wield per-hand crit & two-hit cycle 25 * (E_main + E_off) / (F_main + F_off)
  const pm4A = pmOf(m, '4A');
  const eqBase = { mainHand: mkWhite(m, 'v41_base_01_broadsword_norm', 'mh0'), offHand: mkWhite(m, 'v41_base_02_waraxe_norm', 'oh0') };
  const sess4A = createScenarioFixture(m, { pm: pm4A, branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eqBase }).v41.getSession();
  const beforeHash = m.computeNormalizedSessionHashV41(sess4A);
  const beforeJson = JSON.stringify(sess4A);
  const ohCrit = { ...mkWhite(m, 'v41_base_02_waraxe_norm', 'oh_crit'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_local_wep_crit', 5, 1)] };
  const snapBase = m.compileLoadoutToBattleWorldV4({ ...sess4A, catalog: m.FORMAL_CATALOG_V41 });
  const snapCrit = m.compileLoadoutToBattleWorldV4({ ...sess4A, equippedBySlot: { ...eqBase, offHand: ohCrit }, catalog: m.FORMAL_CATALOG_V41 });
  const dpsBase = m.measureLoadoutBenefitV41(sess4A, snapBase).damagePerSecond;
  const dpsCrit = m.measureLoadoutBenefitV41({ ...sess4A, equippedBySlot: { ...eqBase, offHand: ohCrit } }, snapCrit).damagePerSecond;
  assert.ok(dpsCrit > dpsBase, 'Off-hand localCritChance must increase alternating dual-wield DPS');
  const cycBase = m.measureAnalyticalSlotCycleV48(sess4A, snapBase, 'P', { targetResOverride: [0, 0, 0, 0, 0, 0] });
  const cycCrit = m.measureAnalyticalSlotCycleV48({ ...sess4A, equippedBySlot: { ...eqBase, offHand: ohCrit } }, snapCrit, 'P', { targetResOverride: [0, 0, 0, 0, 0, 0] });
  assertNear(cycCrit.eMain, cycBase.eMain, 1e-9, 'Off-hand localCritChance must NOT leak into mainHand hit');
  assert.ok(cycCrit.eOff > cycBase.eOff, 'Off-hand localCritChance boosts offHand hit');

  const ohFast = { ...mkWhite(m, 'v41_base_02_waraxe_norm', 'oh_ias'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_local_wep_ias', 3, 1)] };
  const sessFast = { ...sess4A, equippedBySlot: { ...eqBase, offHand: ohFast } };
  const snapFast = m.compileLoadoutToBattleWorldV4({ ...sessFast, catalog: m.FORMAL_CATALOG_V41 });
  const cycFast = m.measureAnalyticalSlotCycleV48(sessFast, snapFast, 'P', { targetResOverride: [0, 0, 0, 0, 0, 0] });
  const liveFast = createScenarioFixture(m, { pm: pm4A, branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: { ...eqBase, offHand: ohFast } });
  let liveMainF = 0, liveOffF = 0;
  for (let t = 0; t < 40 && (!liveMainF || !liveOffF); t++) {
    m.stepFrameV4(liveFast.w, { choose: (r) => (!liveFast.w.activeAction && r('P') ? { slot: 'P', multiplier: 1 } : null) });
    const act = liveFast.w.activeAction;
    if (act && act.slot === 'P' && act.startFrame === liveFast.w.frame) {
      if (act.activeHand === 'main' && !liveMainF) liveMainF = act.endFrame - act.startFrame;
      if (act.activeHand === 'off' && !liveOffF) liveOffF = act.endFrame - act.startFrame;
    }
  }
  assert.equal(cycFast.fMain, liveMainF, 'Layer-1 integer frame parity (mainHand, 0 error)');
  assert.equal(cycFast.fOff, liveOffF, 'Layer-1 integer frame parity (offHand, 0 error)');
  assert.ok(cycFast.fOff < cycFast.fMain, 'Faster offHand has strictly fewer frames than mainHand');
  assertNear(cycFast.cycleDps, (25 * (cycFast.eMain + cycFast.eOff)) / (cycFast.fMain + cycFast.fOff), 1e-9, 'Exact two-hit cycle 25*(E_m+E_o)/(F_m+F_o)');

  const evalRes = m.createEquipmentEvaluatorV41(sess4A, m.FORMAL_CATALOG_V41)(ohCrit);
  assert.equal(evalRes.upgrade, true);
  assert.equal(JSON.stringify(sess4A), beforeJson, 'Zero session mutation after evaluator');
  assert.equal(m.computeNormalizedSessionHashV41(sess4A), beforeHash, 'Zero normalized hash drift');

  // 6C.Q action frame duration ignores offHand local IAS & surfaces mainhand-only reason
  const pm6C = pmOf(m, '6C');
  const s6C = createScenarioFixture(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 }).v41.getSession();
  const ohClawIas = structuredClone(s6C.equippedBySlot.offHand);
  ohClawIas.affixes = [...ohClawIas.affixes.filter(a => a.affixId !== 'v41_aff_local_wep_ias'), { affixId: 'v41_aff_local_wep_ias', scope: 'local', tier: 5, reqLevel: 1, payload: { localIasPct: 45 } }];
  const qBefore = m.measureAnalyticalSlotCycleV48(s6C, m.compileLoadoutToBattleWorldV4({ ...s6C, catalog: m.FORMAL_CATALOG_V41 }), 'Q');
  const s6CFastOh = { ...s6C, equippedBySlot: { ...s6C.equippedBySlot, offHand: ohClawIas } };
  const qAfter = m.measureAnalyticalSlotCycleV48(s6CFastOh, m.compileLoadoutToBattleWorldV4({ ...s6CFastOh, catalog: m.FORMAL_CATALOG_V41 }), 'Q');
  assert.equal(qAfter.fMain, qBefore.fMain, '6C.Q mainhand-timed skill must NOT read offHand local IAS');
  const s6CSym = { ...s6C, equippedBySlot: { ...s6C.equippedBySlot, offHand: { ...structuredClone(s6C.equippedBySlot.mainHand), itemUid: 'sym_6c_oh' } } };
  const symClawIas = { ...structuredClone(s6CSym.equippedBySlot.offHand), itemUid: 'sym_6c_ias' };
  symClawIas.affixes = [...symClawIas.affixes.filter(a => a.affixId !== 'v41_aff_local_wep_ias'), { affixId: 'v41_aff_local_wep_ias', scope: 'local', tier: 5, reqLevel: 1, payload: { localIasPct: 45 } }];
  const ohEval6C = m.createEquipmentEvaluatorV41(s6CSym, m.FORMAL_CATALOG_V41)(symClawIas);
  assert.equal(ohEval6C.bestSlot, 'mainHand', 'Evaluator prefers mainHand for +45% local IAS claw because 6C.Q ignores offHand IAS');
  const ohReasons = m.explainEquipmentComparisonV48({
    session: s6C,
    beforeSnap: m.compileLoadoutToBattleWorldV4({ ...s6C, catalog: m.FORMAL_CATALOG_V41 }),
    afterSnap: m.compileLoadoutToBattleWorldV4({ ...s6CFastOh, catalog: m.FORMAL_CATALOG_V41 }),
    targetSlot: 'offHand', displacedExtraSlot: null, unpayableTriggerIds: [], frameChanged: true, speedStatChanged: false,
  });
  assert.ok(ohReasons.some(r => r.code === 'offhand_ignored_by_mainhand_skill'));

  // BUG-05b: 6C shadow clone ignores summonDamageInc even when commandPerm > 0, and gates shadowCloneDamageInc on U unlock
  const sClone0 = structuredClone(s6C);
  sClone0.equippedBySlot.amulet.affixes.push(mkAffix(m, 'v41_aff_sum_command_perm', 5, 1));
  sClone0.equippedBySlot.ringLeft = mkWhite(m, 'v41_base_30_ring_norm', 'r_plain');
  const ringSum = { ...mkWhite(m, 'v41_base_30_ring_norm', 'r_sum'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_sum_minion_ferocity', 5, 1)] };
  const sCloneSum = { ...sClone0, equippedBySlot: { ...sClone0.equippedBySlot, ringLeft: ringSum } };
  const snapC0 = m.compileLoadoutToBattleWorldV4({ ...sClone0, catalog: m.FORMAL_CATALOG_V41 });
  const snapCSum = m.compileLoadoutToBattleWorldV4({ ...sCloneSum, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(snapC0.commandPerm > 0 && snapCSum.summonDamageInc > snapC0.summonDamageInc);
  assertNear(m.measureLoadoutBenefitV41(sCloneSum, snapCSum).damagePerSecond, m.measureLoadoutBenefitV41(sClone0, snapC0).damagePerSecond, 1e-9, '6C must get 0 DPS from summonDamageInc');
  const sumEval = m.createEquipmentEvaluatorV41(sClone0, m.FORMAL_CATALOG_V41)(ringSum);
  assert.ok(sumEval.reasonsV48?.some(r => r.code === 'shadow_clone_ignores_summon_stats'));

  const lowBuild = { ...s6C.build, level: 16, branchChoice: 'none', primaryPoints: { P: 2, Q: 1, T: 0, U: 0 }, allocatedAttributes: { str: 20, dex: 35, vit: 20, ene: 0 } };
  const eqLow0 = { mainHand: mkWhite(m, 'v41_base_04_claw_norm', 'cmh'), offHand: mkWhite(m, 'v41_base_04_claw_norm', 'coh'), gloves: mkWhite(m, 'v41_base_27_gloves_norm', 'g0') };
  const glClone = { ...mkWhite(m, 'v41_base_27_gloves_norm', 'g1'), rarity: 'magic', affixes: [mkAffix(m, 'v46_aff_shadow_clone_inc', 1, 1)] };
  const sLow0 = { ...s6C, build: lowBuild, difficulty: 'normal', equippedBySlot: eqLow0, mercEquippedBySlot: {}, relicSatchel: { unlockedCapacity: 8, equippedRelics: [], bagRelics: [] } };
  const sLow1 = { ...sLow0, equippedBySlot: { ...eqLow0, gloves: glClone } };
  assertNear(
    m.measureLoadoutBenefitV41(sLow1, m.compileLoadoutToBattleWorldV4({ ...sLow1, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond,
    m.measureLoadoutBenefitV41(sLow0, m.compileLoadoutToBattleWorldV4({ ...sLow0, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond,
    1e-9, '6C with locked U (Lv.16) must get 0 DPS from shadowCloneDamageInc',
  );
  assert.ok(m.createEquipmentEvaluatorV41(sLow0, m.FORMAL_CATALOG_V41)(glClone).reasonsV48?.some(r => r.code === 'shadow_clone_locked_u'));
}

function verifyBug05FeralAndCrossSlotThresholds(m) {
  // BUG-05c: 8B-L wolf vs 8B-R bear live-armor scaling & 3->2 set downgrade
  const pm8B = pmOf(m, '8B');
  const s8BL = createScenarioFixture(m, { pm: pm8B, branch: 'L', tier: 'naked', mode: 'waves', seed: 1 }).v41.getSession();
  const maul = mkCatalog(m, 'v41_uniq_c8_bonesnap_maul', 'c8_maul');
  const helm = mkCatalog(m, 'v41_set_8B_helm', 'c8_h');
  const gloves = mkCatalog(m, 'v41_set_8B_gloves', 'c8_g');
  const belt = mkCatalog(m, 'v41_set_8B_belt', 'c8_b');
  const eq3 = { mainHand: maul, helm, gloves, belt };
  const sWolf = { ...s8BL, equippedBySlot: eq3 };
  const sBear = { ...s8BL, build: { ...s8BL.build, branchChoice: 'R' }, equippedBySlot: eq3 };
  const dpsWolf = m.measureLoadoutBenefitV41(sWolf, m.compileLoadoutToBattleWorldV4({ ...sWolf, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  const dpsBear = m.measureLoadoutBenefitV41(sBear, m.compileLoadoutToBattleWorldV4({ ...sBear, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  assert.notEqual(dpsWolf, dpsBear, '8B-L wolf and 8B-R bear must not evaluate to identical DPS');

  const armorChest = { ...mkWhite(m, 'v41_base_26_body_armor_eli', 'c8_arm'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_core_flat_armor', 5, 1)] };
  const sBearArmor = { ...sBear, equippedBySlot: { ...eq3, bodyArmor: armorChest } };
  const sWolfArmor = { ...sWolf, equippedBySlot: { ...eq3, bodyArmor: armorChest } };
  const dpsBearArmor = m.measureLoadoutBenefitV41(sBearArmor, m.compileLoadoutToBattleWorldV4({ ...sBearArmor, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  const dpsWolfArmor = m.measureLoadoutBenefitV41(sWolfArmor, m.compileLoadoutToBattleWorldV4({ ...sWolfArmor, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  assert.ok(dpsBearArmor > dpsBear, '8B-R bear heavy slam scales with liveArmor');
  assertNear(dpsWolfArmor, dpsWolf, 1e-9, '8B-L wolf DPS does not gain from flat armor');

  const plainBelt = mkWhite(m, 'v41_base_28_belt_norm', 'plain_belt');
  const beltDropEval = m.createEquipmentEvaluatorV41(sBear, m.FORMAL_CATALOG_V41)(plainBelt);
  assert.ok(beltDropEval.reasonsV48?.some(r => r.code === 'set_3_to_2_downgrade'));

  // BUG-05d: Zero fake subBpRate on +1% IAS, Gate 9 payable vs unpayable trigger DPS, Sunder relic & 10-slot note
  const pm4A = pmOf(m, '4A');
  const s4A = structuredClone(createScenarioFixture(m, { pm: pm4A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 }).v41.getSession());
  const snap0 = m.compileLoadoutToBattleWorldV4({ ...s4A, catalog: m.FORMAL_CATALOG_V41 });
  const sIas = structuredClone(s4A);
  sIas.equippedBySlot.amulet.affixes.push({ affixId: 'v41_aff_loop_global_ias', scope: 'global', tier: 1, reqLevel: 1, payload: { globalIasPct: 1 } });
  const snapIas = m.compileLoadoutToBattleWorldV4({ ...sIas, catalog: m.FORMAL_CATALOG_V41 });
  assert.equal(m.computeAttackFramesV4(6, snap0.globalIasPct), m.computeAttackFramesV4(6, snapIas.globalIasPct));
  const dps0 = m.measureLoadoutBenefitV41(s4A, snap0).damagePerSecond;
  const dpsIas = m.measureLoadoutBenefitV41(sIas, snapIas).damagePerSecond;
  assertNear(dpsIas, dps0, 1e-9, 'Sub-breakpoint +1% IAS with 0F delta must yield 0.000% DPS delta');
  assert.ok(m.createEquipmentEvaluatorV41(s4A, m.FORMAL_CATALOG_V41)(sIas.equippedBySlot.amulet).reasonsV48?.some(r => r.code === 'sub_breakpoint_zero_frame_delta'));

  const sProc = structuredClone(s4A);
  sProc.equippedBySlot.mainHand.affixes.push(mkAffix(m, 'v41_aff_grant_onhit_arc', 3, 0.5));
  const snapProc = m.compileLoadoutToBattleWorldV4({ ...sProc, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(m.measureLoadoutBenefitV41(sProc, snapProc).damagePerSecond > dps0, 'Payable proc_arc_bolt increases expected DPS');
  assertNear(
    m.measureLoadoutBenefitV41(sProc, snapProc, { currentManaOverride: 10, manaTacticalFloorOverride: 8 }).damagePerSecond,
    dps0, 1e-9, 'Unpayable Gate 9 trigger (10 - 3 < 8) contributes 0 DPS',
  );

  const pm1A = pmOf(m, '1A');
  const sunDef = m.ALL_6_SUNDER_RELICS_V41.find(r => r.payload.sunderElement === 'light');
  const sunSatchel = { unlockedCapacity: 8, equippedRelics: [{ ...sunDef, relicUid: 'sunder_light' }], bagRelics: [] };
  const emptySatchel = { unlockedCapacity: 8, equippedRelics: [], bagRelics: [] };
  const s1A = createScenarioFixture(m, { pm: pm1A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideRelics: sunSatchel }).v41.getSession();
  const snapSun = m.compileLoadoutToBattleWorldV4({ ...s1A, relicSatchel: sunSatchel, catalog: m.FORMAL_CATALOG_V41 });
  const snapNoSun = m.compileLoadoutToBattleWorldV4({ ...s1A, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(m.measureLoadoutBenefitV41(s1A, snapSun).damagePerSecond > m.measureLoadoutBenefitV41(s1A, snapNoSun).damagePerSecond, 'Sunder relic increases expected DPS');
  assertNear(m.measureLoadoutBenefitV41(s1A, snapNoSun, { targetResOverride: [100, 100, 100, 100, 100, 100] }).damagePerSecond, 0, 1e-9, '0 DPS against 100% immune target without sunder');
  assert.ok(m.measureLoadoutBenefitV41(s1A, snapSun, { targetResOverride: [100, 100, 100, 100, 100, 100] }).damagePerSecond > 0, 'Positive DPS against 100% immune target with sunder');
  assert.equal(m.doesHeroAffixCatalogContainSunderV48(), false);
}

const m = await loadBalanceCoreModule();
verifyMoveSpeedThreeEntriesAndLiveCatalysis(m);
verifyBug05DualWieldAndShadowCloneParity(m);
verifyBug05FeralAndCrossSlotThresholds(m);
console.log('[V4.8-M03 Gate 08 GREEN] T04/T19-core 3 moveSpeedPct entries + T05 BUG-05a/b/c/d single-source parity + Live 4B Catalysis ALL PASSED.');
