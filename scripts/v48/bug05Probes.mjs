import assert from 'node:assert/strict';
import { createScenarioFixture } from '../v41/balance_sim_core.mjs';

function pmOf(m, id) {
  return m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
}

function mkAffix(m, affixId, tier = 5, ratio = 1) {
  const fam = m.getAffixFamilyByIdV41(affixId);
  assert.ok(fam, `Missing formal affix: ${affixId}`);
  const idx = Math.max(0, Math.min(fam.tierRanges.length - 1, tier - 1));
  const [lo, hi] = fam.tierRanges[idx];
  const scalar = m.quantizeAffixScalarV41(lo + (hi - lo) * ratio, fam);
  return { affixId: fam.affixId, scope: fam.scope, tier: idx + 1, reqLevel: fam.tierReqLevels[idx], payload: fam.buildPayload(scalar) };
}

function mkWhite(m, baseId, uid) {
  const b = m.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(b, `Missing formal base: ${baseId}`);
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
  assert.ok(entry, `Missing catalog entry: ${catalogId}`);
  const base = m.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  return {
    ...mkWhite(m, entry.baseId, uid),
    catalogRefId: entry.catalogId, rarity: entry.rarity, setId: entry.setId, setPieceId: entry.setPieceId,
    itemLevel: Math.max(entry.minAreaLevel, base.reqLevel),
    affixes: entry.fixedAffixIds.map(id => mkAffix(m, id, affixTier, 0.8)),
  };
}

function recordTicks(m, cfg, ticks = 300) {
  const { chronicle, runtime, w } = createScenarioFixture(m, cfg);
  const trace = [];
  for (let t = 1; t <= ticks; t++) {
    m.stepLiveCombatTickV4(chronicle, runtime);
    trace.push(JSON.stringify([
      w.activeAction?.slot ?? null,
      w.activeAction?.totalActionFrames ?? 0,
      w.activeAction?.activeHand ?? null,
      Number(w.hero.life.toFixed(4)),
      Number(w.hero.mana.toFixed(4)),
      w.enemies.map(e => Number(e.life.toFixed(4))),
    ]));
  }
  return trace;
}

function firstDivergence(traceA, traceB) {
  for (let i = 0; i < traceA.length; i++) {
    if (traceA[i] !== traceB[i]) return i + 1;
  }
  return null;
}

function probeDualWield(m) {
  const pm4A = pmOf(m, '4A');
  const eqBase = { mainHand: mkWhite(m, 'v41_base_01_broadsword_norm', 'mh_base'), offHand: mkWhite(m, 'v41_base_02_waraxe_norm', 'oh_base') };
  const base4A = createScenarioFixture(m, { pm: pm4A, branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eqBase });
  const sess = base4A.v41.getSession();
  const beforeJson = JSON.stringify(sess);
  const eval4A = m.createEquipmentEvaluatorV41(sess, m.FORMAL_CATALOG_V41);
  const ohCrit = { ...mkWhite(m, 'v41_base_02_waraxe_norm', 'probe_oh_crit'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_local_wep_crit', 5, 1)] };
  const eqCrit = { ...eqBase, offHand: ohCrit };
  const snapBefore = m.compileLoadoutToBattleWorldV4({ ...sess, catalog: m.FORMAL_CATALOG_V41 });
  const snapCrit = m.compileLoadoutToBattleWorldV4({ ...sess, equippedBySlot: eqCrit, catalog: m.FORMAL_CATALOG_V41 });
  assert.equal(snapCrit.mainHandCarrier.localCritChance, snapBefore.mainHandCarrier.localCritChance);
  assert.ok(snapCrit.offHandCarrier.localCritChance > snapBefore.offHandCarrier.localCritChance);
  const benefitBefore = m.measureLoadoutBenefitV41(sess, snapBefore);
  const benefitCrit = m.measureLoadoutBenefitV41(sess, snapCrit);
  assert.equal(benefitCrit.damagePerSecond, benefitBefore.damagePerSecond);
  eval4A(ohCrit);
  assert.equal(JSON.stringify(sess), beforeJson);
  const divCrit = firstDivergence(
    recordTicks(m, { pm: pm4A, branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eqBase }, 600),
    recordTicks(m, { pm: pm4A, branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eqCrit }, 600),
  );
  assert.ok(divCrit !== null);

  const pm6C = pmOf(m, '6C');
  const base6C = createScenarioFixture(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 });
  const s6C = base6C.v41.getSession();
  const ohEd = structuredClone(s6C.equippedBySlot.offHand);
  ohEd.affixes = [...ohEd.affixes.filter(a => a.affixId !== 'v41_aff_local_wep_ed'), mkAffix(m, 'v41_aff_local_wep_ed', 5, 1)];
  const eq6CEd = { ...s6C.equippedBySlot, offHand: ohEd };
  const b6C0 = m.measureLoadoutBenefitV41(s6C, m.compileLoadoutToBattleWorldV4({ ...s6C, catalog: m.FORMAL_CATALOG_V41 }));
  const b6C1 = m.measureLoadoutBenefitV41(s6C, m.compileLoadoutToBattleWorldV4({ ...s6C, equippedBySlot: eq6CEd, catalog: m.FORMAL_CATALOG_V41 }));
  assert.ok(b6C1.damagePerSecond > b6C0.damagePerSecond);
  const ohFast = { ...mkWhite(m, 'v41_base_02_waraxe_norm', 'oh_fast'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_local_wep_ias', 1, 1)] };
  const snapFast = m.compileLoadoutToBattleWorldV4({ ...sess, equippedBySlot: { ...eqBase, offHand: ohFast }, catalog: m.FORMAL_CATALOG_V41 });
  const twoHitCycleF = m.computeAttackFramesV4(6, snapFast.globalIasPct) + m.computeAttackFramesV4(6, snapFast.globalIasPct + snapFast.offHandCarrier.localIasPct);
  const avgPreviewTwoHitF = 2 * m.computeAttackFramesV4(6, m.resolveCarrierIasForBaseKindV43('W', sess.build, snapFast, 'avg'));
  assert.notEqual(twoHitCycleF, avgPreviewTwoHitF);
  const div6COh = firstDivergence(
    recordTicks(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 }),
    recordTicks(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideEquipped: eq6CEd }),
  );
  assert.ok(div6COh !== null);
  return { offHandCritPreviewDeltaDps: 0, offHandCritFirstDivFrame: divCrit, twoHitCycleF, avgPreviewTwoHitF, c6OffHandEdFirstDivFrame: div6COh };
}

function probeShadowClone(m) {
  const pm6C = pmOf(m, '6C');
  const base = createScenarioFixture(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 });
  const s0 = structuredClone(base.v41.getSession());
  s0.equippedBySlot.amulet.affixes.push(mkAffix(m, 'v41_aff_sum_command_perm', 5, 1));
  s0.equippedBySlot.ringLeft = mkWhite(m, 'v41_base_30_ring_norm', 'r_base');
  const sSum = structuredClone(s0);
  sSum.equippedBySlot.ringLeft = { ...mkWhite(m, 'v41_base_30_ring_norm', 'r_sum'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_sum_minion_ferocity', 5, 1)] };
  const snap0 = m.compileLoadoutToBattleWorldV4({ ...s0, catalog: m.FORMAL_CATALOG_V41 });
  const snapSum = m.compileLoadoutToBattleWorldV4({ ...sSum, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(snap0.commandPerm > 0 && snapSum.summonDamageInc > snap0.summonDamageInc);
  const dps0 = m.measureLoadoutBenefitV41(s0, snap0).damagePerSecond;
  const dpsSum = m.measureLoadoutBenefitV41(sSum, snapSum).damagePerSecond;
  const fakeGainPct = Number(((dpsSum / dps0 - 1) * 100).toFixed(2));
  assert.ok(fakeGainPct > 0);
  const divSum = firstDivergence(
    recordTicks(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideEquipped: s0.equippedBySlot }),
    recordTicks(m, { pm: pm6C, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideEquipped: sSum.equippedBySlot }),
  );
  assert.equal(divSum, null);
  const lowBuild = { ...s0.build, level: 16, branchChoice: 'none', primaryPoints: { P: 2, Q: 1, T: 0, U: 0 }, allocatedAttributes: { str: 20, dex: 35, vit: 20, ene: 0 } };
  assert.equal(m.evaluateSkillPoolsV4(lowBuild, {}).slotUnlocked.U, false);
  const eqLow0 = { mainHand: mkWhite(m, 'v41_base_04_claw_norm', 'c_mh'), offHand: mkWhite(m, 'v41_base_04_claw_norm', 'c_oh'), gloves: mkWhite(m, 'v41_base_27_gloves_norm', 'g0') };
  const eqLow1 = { ...eqLow0, gloves: { ...mkWhite(m, 'v41_base_27_gloves_norm', 'g1'), rarity: 'magic', affixes: [mkAffix(m, 'v46_aff_shadow_clone_inc', 1, 1)] } };
  const sLow0 = { ...s0, build: lowBuild, difficulty: 'normal', equippedBySlot: eqLow0, mercEquippedBySlot: {}, relicSatchel: { unlockedCapacity: 8, equippedRelics: [], bagRelics: [] } };
  const lowDps0 = m.measureLoadoutBenefitV41(sLow0, m.compileLoadoutToBattleWorldV4({ ...sLow0, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  const lowDps1 = m.measureLoadoutBenefitV41(sLow0, m.compileLoadoutToBattleWorldV4({ ...sLow0, equippedBySlot: eqLow1, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  const lockedUFakeGainPct = Number(((lowDps1 / lowDps0 - 1) * 100).toFixed(2));
  assert.ok(lockedUFakeGainPct > 0);
  return { summonIncFakePreviewGainPct: fakeGainPct, summonIncCombatDivFrame: divSum, lockedUFakeGainPct };
}

function probeFeralShapeshift(m) {
  const pm8B = pmOf(m, '8B');
  const baseL = createScenarioFixture(m, { pm: pm8B, branch: 'L', tier: 'naked', mode: 'waves', seed: 1 });
  const s = structuredClone(baseL.v41.getSession());
  const compileEq = eq => m.compileLoadoutToBattleWorldV4({ ...s, equippedBySlot: eq, catalog: m.FORMAL_CATALOG_V41 });
  const noneSnap = compileEq({});
  assert.equal(noneSnap.clawBodyScale, 0);
  const maul = mkCatalog(m, 'v41_uniq_c8_bonesnap_maul', 'c8_maul');
  const singleSnap = compileEq({ mainHand: maul });
  const helm = mkCatalog(m, 'v41_set_8B_helm', 'c8_set_h');
  const gloves = mkCatalog(m, 'v41_set_8B_gloves', 'c8_set_g');
  const belt = mkCatalog(m, 'v41_set_8B_belt', 'c8_set_b');
  const dualSnap = compileEq({ mainHand: maul, helm });
  const set3Snap = compileEq({ mainHand: maul, helm, gloves, belt });
  const set2Snap = compileEq({ mainHand: maul, helm, gloves });
  assert.ok(singleSnap.clawBodyScale > 0 && dualSnap.clawBodyScale > singleSnap.clawBodyScale);
  assert.equal(set3Snap.activeSetCounts.v41_set_8B_bloodmoon_claw, 3);
  assert.equal(set2Snap.activeSetCounts.v41_set_8B_bloodmoon_claw, 2);
  assert.equal(set3Snap.clawBodyFlat[1] - set2Snap.clawBodyFlat[1], 28);

  const eq3 = { mainHand: maul, helm, gloves, belt };
  const sR = { ...s, build: { ...s.build, branchChoice: 'R' } };
  const dpsWolf = m.measureLoadoutBenefitV41({ ...s, equippedBySlot: eq3 }, set3Snap).damagePerSecond;
  const dpsBear = m.measureLoadoutBenefitV41({ ...sR, equippedBySlot: eq3 }, m.compileLoadoutToBattleWorldV4({ ...sR, equippedBySlot: eq3, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  assert.equal(dpsWolf, dpsBear);
  const divWolfBear = firstDivergence(
    recordTicks(m, { pm: pm8B, branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eq3 }),
    recordTicks(m, { pm: pm8B, branch: 'R', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eq3 }),
  );
  assert.ok(divWolfBear !== null);
  const armorChest = { ...mkWhite(m, 'v41_base_26_body_armor_eli', 'c8_arm'), rarity: 'magic', affixes: [mkAffix(m, 'v41_aff_core_flat_armor', 5, 1)] };
  const eq3Armor = { ...eq3, bodyArmor: armorChest };
  const dpsBearArmor = m.measureLoadoutBenefitV41({ ...sR, equippedBySlot: eq3Armor }, m.compileLoadoutToBattleWorldV4({ ...sR, equippedBySlot: eq3Armor, catalog: m.FORMAL_CATALOG_V41 })).damagePerSecond;
  assert.equal(dpsBearArmor, dpsBear);
  const divBearArmor = firstDivergence(
    recordTicks(m, { pm: pm8B, branch: 'R', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eq3 }),
    recordTicks(m, { pm: pm8B, branch: 'R', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: eq3Armor }),
  );
  assert.ok(divBearArmor !== null);
  return { set3DropFireFlatDelta: 28, wolfBearPreviewDpsDelta: dpsWolf - dpsBear, wolfBearCombatFirstDivFrame: divWolfBear, bearArmorPreviewDpsDelta: 0, bearArmorCombatFirstDivFrame: divBearArmor };
}

function probeCrossSlotAndThresholds(m) {
  const pm4A = pmOf(m, '4A');
  const base = createScenarioFixture(m, { pm: pm4A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 });
  const s = structuredClone(base.v41.getSession());
  const twoHand = mkWhite(m, 'v41_base_07_maul_eli', 'swap_2h');
  const swap = m.simulateEquipmentSwapV41(s.equippedBySlot, twoHand, 'mainHand', m.FORMAL_CATALOG_V41, s.build);
  assert.equal(swap.displacedExtraSlot, 'offHand');

  const heavyArmor = mkWhite(m, 'v41_base_26_body_armor_exc', 'heavy_chest');
  const reqStr = m.FORMAL_CATALOG_V41.getBaseById(heavyArmor.baseId).reqStats.str;
  const lowStrBuild = { ...s.build, allocatedAttributes: { str: reqStr - 20, dex: 100, vit: 100, ene: 100 } };
  const strAmulet = mkWhite(m, 'v41_base_29_amulet_eli', 'a_str');
  const chainSess = { ...s, build: lowStrBuild, equippedBySlot: { amulet: strAmulet, bodyArmor: heavyArmor }, relicSatchel: { ...s.relicSatchel, equippedRelics: [] } };
  const chainBefore = m.compileLoadoutToBattleWorldV4({ ...chainSess, catalog: m.FORMAL_CATALOG_V41 });
  assert.deepEqual(chainBefore.heroWear.disabledSlots, []);
  const plainAmulet = mkWhite(m, 'v41_base_29_amulet_norm', 'a_plain');
  const chainAfter = m.compileLoadoutToBattleWorldV4({ ...chainSess, equippedBySlot: { amulet: plainAmulet, bodyArmor: heavyArmor }, catalog: m.FORMAL_CATALOG_V41 });
  assert.deepEqual(chainAfter.heroWear.disabledSlots, ['bodyArmor']);
  assert.equal(m.createEquipmentEvaluatorV41(chainSess, m.FORMAL_CATALOG_V41)(plainAmulet).wearable, false);

  const snap0 = m.compileLoadoutToBattleWorldV4({ ...s, catalog: m.FORMAL_CATALOG_V41 });
  const sIas = structuredClone(s);
  sIas.equippedBySlot.amulet.affixes.push({ affixId: 'v41_aff_loop_global_ias', scope: 'global', tier: 1, reqLevel: 1, payload: { globalIasPct: 1 } });
  const snapIas = m.compileLoadoutToBattleWorldV4({ ...sIas, catalog: m.FORMAL_CATALOG_V41 });
  assert.equal(m.computeAttackFramesV4(6, snap0.globalIasPct), m.computeAttackFramesV4(6, snapIas.globalIasPct));
  assert.equal(m.computeAttackFramesV4(10, snap0.globalIasPct), m.computeAttackFramesV4(10, snapIas.globalIasPct));
  const dps0 = m.measureLoadoutBenefitV41(s, snap0).damagePerSecond;
  const dpsIas = m.measureLoadoutBenefitV41(sIas, snapIas).damagePerSecond;
  const subBpFakeGainPct = Number(((dpsIas / dps0 - 1) * 100).toFixed(3));
  assert.ok(subBpFakeGainPct > 0);
  const divSubBp = firstDivergence(
    recordTicks(m, { pm: pm4A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideEquipped: s.equippedBySlot }),
    recordTicks(m, { pm: pm4A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideEquipped: sIas.equippedBySlot }),
  );
  assert.equal(divSubBp, null);

  const sProc = structuredClone(s);
  sProc.equippedBySlot.mainHand.affixes.push(mkAffix(m, 'v41_aff_grant_onhit_arc', 3, 0.5));
  const snapProc = m.compileLoadoutToBattleWorldV4({ ...sProc, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(snapProc.equipmentTriggers.some(t => t.independentManaCost === 3));
  assert.equal(m.measureLoadoutBenefitV41(sProc, snapProc).damagePerSecond, dps0);
  const book = m.createTriggerBookkeepingV4();
  const step = m.evaluateTriggerQueueStepV4({
    candidateEvent: { frame: 10, eventSeq: 1, rootId: 'r1', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'W', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'e1' },
    triggers: snapProc.equipmentTriggers, book, currentMana: 10, usableMaxMana: 10, manaFloor: 8,
    rngStreams: m.createRngStreamsV4(1), nextEventSeq: () => 2,
  });
  assert.equal(step.fired.length, 0);
  const loss = Object.values(book.counters)[0].lossByInsufficientCost;
  assert.equal(loss, 1);

  const pm1A = pmOf(m, '1A');
  const sunDef = m.ALL_6_SUNDER_RELICS_V41.find(r => r.payload.sunderElement === 'light');
  const sunSatchel = { unlockedCapacity: 8, equippedRelics: [{ ...sunDef, relicUid: 'sunder_light' }], bagRelics: [] };
  const emptySatchel = { unlockedCapacity: 8, equippedRelics: [], bagRelics: [] };
  const s1A = createScenarioFixture(m, { pm: pm1A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideRelics: sunSatchel }).v41.getSession();
  const snapSun = m.compileLoadoutToBattleWorldV4({ ...s1A, relicSatchel: sunSatchel, catalog: m.FORMAL_CATALOG_V41 });
  const snapNoSun = m.compileLoadoutToBattleWorldV4({ ...s1A, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(snapSun.sunderElements.includes('light') && snapNoSun.sunderElements.length === 0);
  assert.equal(m.measureLoadoutBenefitV41(s1A, snapSun).damagePerSecond, m.measureLoadoutBenefitV41(s1A, snapNoSun).damagePerSecond);
  const divSunder = firstDivergence(
    recordTicks(m, { pm: pm1A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideRelics: sunSatchel, customResistances: [0, 0, 0, 100, 0, 0] }),
    recordTicks(m, { pm: pm1A, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, overrideRelics: emptySatchel, customResistances: [0, 0, 0, 100, 0, 0] }),
  );
  assert.ok(divSunder !== null);
  const heroAffixHasSunder = m.ALL_AFFIX_FAMILIES_V41.some(f => Boolean(f.buildPayload(f.tierRanges[0][0]).sunderElement));
  assert.equal(heroAffixHasSunder, false);
  return { subBpFakeGainPct, subBpCombatDivFrame: divSubBp, unpayableTriggerLoss: loss, sunderImmuneFirstDivFrame: divSunder, heroAffixHasSunder };
}

export function runBug05Probes(m) {
  return {
    dualWield: probeDualWield(m),
    shadowClone: probeShadowClone(m),
    feralShapeshift: probeFeralShapeshift(m),
    crossSlotAndThresholds: probeCrossSlotAndThresholds(m),
  };
}
