#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.15` · Phase 3) Deterministic Regression Gate:
 *  1. Locked boundaries: 18 primary masteries (6C/2C/5C reserved), single-channel `class_expertise`.
 *  2. Second Batch of 6 Directed Cross-Class Loops (`4B->2B`, `2A->4C`, `5A->8A`, `6B->1B`, `8B->4B`, `1B->3B`).
 *  3. Full Carrier Gear Derivation (`4C/4B/4A/5B` localEd/localFlat, `6A/8B-T` attr scaling, `6B` dual-claw alternation,
 *     `1A-R/1B/5A/8A-R` %inc & fieldAndConstructInc, difficulty resist `-40/-100/-120` parity, scaled self-burn,
 *     `4A/6B/7A/7B` dual-wield eval/overflow, `v41_inheritance_soft` & leech parity).
 *  4. Set & Unique Playstyle Identity Deepening (`manaPoolToSpellFlatPct`, `shapeshiftStanceCyclePct`,
 *     gear-gated `dualAilmentReactionPct`, `5A/6A` 3pc lift, and 160-item catalog parity).
 */

import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundled = await build({
  stdin: {
    contents: `
      export * from './src/core-sim/index.ts';
      export { applyV41FullOverlayToHeroStatsV4 } from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts';
      export { readCombatEffectsV41 } from './src/core-sim/v4/itemization/combatEffectsV41.ts';
      export { resolveCarrierIasForBaseKindV43 } from './src/core-sim/v4/itemization/overflowCapWarningsV43.ts';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', target: 'es2022',
});

function createEnv() {
  const module = { exports: {} };
  vm.runInNewContext(bundled.outputFiles[0].text, { module, exports: module.exports, console, performance });
  return module.exports;
}

function makeBuild(overrides = {}) {
  return {
    level: 80, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 15, Q: 15, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 140, dex: 140, vit: 110, ene: 110 }, activeSlotReplacements: [],
    ...overrides,
  };
}

function mkItem(m, uid, baseId, affixPairs) {
  const base = m.ALL_90_ITEM_BASES_V41.find((b) => b.baseId === baseId) ?? m.ALL_90_ITEM_BASES_V41.find((b) => b.category === baseId && b.tier === 'elite');
  assert.ok(base, `Missing base ${baseId}`);
  return {
    itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 80,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: affixPairs.map(([id, val]) => {
      const fam = m.getAffixFamilyByIdV41(id);
      return { affixId: id, scope: fam.scope, tier: 4, reqLevel: 1, payload: fam.buildPayload(val) };
    }),
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 3, dropSalvageDust: 1, isTestFixture: false,
  };
}

function makeEnemies(count = 3, dist = 2.2, isBossOnly = false) {
  return Array.from({ length: count }, (_, i) => ({
    id: `e_${i}`, x: dist + i * 0.8, y: 0, life: 1e8, maxLife: 1e8,
    isEliteOrBoss: isBossOnly ? true : i === 0,
    resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false, attackIntervalFrames: 999999,
  }));
}

function dualSec(secondaryClassId, secondaryMasteryId) {
  return {
    secondary: { kind: 'dual_class', secondaryClassId, secondaryMasteryId, transmutationChannels: [] },
    secondaryPoints: { r: 5, t: 0, inh: 5, k: 15 },
  };
}

function verifySecondaryLoopsPartA(m) {
  assert.equal(m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.length, 21, 'Strictly 21 primary masteries (V4.6 2C/5C/6C expanded)');
  for (const ce of m.V4_STATIC_REGISTRY_BUNDLE.classExpertises) {
    assert.equal(ce.transmutationChannels.length, 1, `${ce.classId} must keep 1 transmutation channel`);
  }

  // 1) 4B -> 2B (败血狂徒)
  const w4B2B = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4B', ...dualSec('c2_necromancer', '2B') }),
    rng: m.createRngStreamsV4(441501), enemies: makeEnemies(1), hasMercenaryRecruited: false,
  });
  for (let f = 0; f < 30; f++) m.stepFrameV4(w4B2B, { choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
  const tgt4B = w4B2B.enemies[0];
  assert.ok(tgt4B.ailments.some((a) => a.element === 'phys') && tgt4B.ailments.some((a) => a.element === 'poison'), '4B->2B P must seed bleed + poison');
  assert.ok((tgt4B.septicDualAilmentEndFrame ?? 0) > w4B2B.frame, '4B->2B dual ailment window must activate');
  const poisonRemBefore = tgt4B.ailments.filter((a) => a.element === 'poison').reduce((s, a) => s + a.remainingFrames, 0);
  let saw4B2B = false;
  for (let f = 0; f < 25; f++) {
    const out = m.stepFrameV4(w4B2B, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
    if (out.stage.events.some((e) => e.detail === 'keystone_4b_2b_septic_catalysis_hit')) saw4B2B = true;
  }
  const poisonRemAfter = tgt4B.ailments.filter((a) => a.element === 'poison').reduce((s, a) => s + a.remainingFrames, 0);
  assert.ok(saw4B2B && poisonRemAfter >= poisonRemBefore - 55, '4B->2B Q must trigger non-consuming septic catalysis without draining 55% poison pool');

  // 2) 2A -> 4C (冥军统帅)
  const w2A4C = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c2_necromancer', primaryMasteryId: '2A', ...dualSec('c4_bloodsworn', '4C') }),
    rng: m.createRngStreamsV4(441502), enemies: makeEnemies(1), commandPerm: 80, desiredSummonCapUsed: 6, hasMercenaryRecruited: false,
  });
  m.stepFrameV4(w2A4C, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(w2A4C.hero.pending2ALegionChargeMult, 1.28, '2A->4C T must prime 1.28x legion charge');
  assert.ok(w2A4C.companions.some((u) => u.uid.startsWith('legion_vanguard_')), '2A->4C T must reinforce under-cap legion with vanguard');
  w2A4C.hero.desiredSummonCapUsed = 1;
  let saw2A4C = false;
  for (let f = 0; f < 25; f++) {
    const out = m.stepFrameV4(w2A4C, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
    if (out.stage.events.some((e) => e.detail === 'keystone_2a_4c_legion_commander')) saw2A4C = true;
  }
  assert.ok(saw2A4C && w2A4C.enemies[0].sunderedArmor === true, '2A->4C Q must slam and apply sunderedArmor');

  // 3) 5A -> 8A (天灾巡礼者): single storm ring + T reposition conserves endFrame & nextTickFrame
  const w5A8A = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c5_paladin', primaryMasteryId: '5A', ...dualSec('c8_druid', '8A') }),
    rng: m.createRngStreamsV4(441503), enemies: makeEnemies(1, 1.5), hasMercenaryRecruited: false,
  });
  for (let f = 0; f < 30; f++) m.stepFrameV4(w5A8A, { choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
  while (w5A8A.activeAction) m.stepFrameV4(w5A8A, { choose: () => null });
  const rings = w5A8A.persistentObjects.filter((o) => o.maxCountGroup === '5a_8a_tempest_ring' && o.terminationReason === null);
  const hammers = w5A8A.persistentObjects.filter((o) => o.kind === 'hammer' && o.terminationReason === null);
  assert.ok(hammers.length >= 2 && rings.length === 1, '5A->8A must keep strictly 1 storm ring regardless of hammer count');
  if (rings[0].nextTickFrame === w5A8A.frame + 1) m.stepFrameV4(w5A8A, { choose: () => null });
  const endBefore = rings[0].endFrame;
  const tickBefore = rings[0].nextTickFrame;
  w5A8A.enemies[0].x = 5.2;
  m.stepFrameV4(w5A8A, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(rings[0].pos.x, 5.2, '5A->8A T must reposition storm ring');
  assert.equal(rings[0].endFrame, endBefore, '5A->8A T reposition must NOT extend storm ring endFrame');
  assert.equal(rings[0].nextTickFrame, tickBefore, '5A->8A T reposition must NOT reset storm ring nextTickFrame');
}

function verifySecondaryLoopsPartB(m) {
  // 4) 6B -> 1B (霜火武僧)
  const w6B1B = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c6_assassin', primaryMasteryId: '6B', ...dualSec('c1_elementalist', '1B') }),
    rng: m.createRngStreamsV4(441504), enemies: makeEnemies(1), hasMercenaryRecruited: false,
  });
  const pols = new Set();
  for (let f = 0; f < 30; f++) {
    m.stepFrameV4(w6B1B, { choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
    if (w6B1B.hero.frostfire6BPolarity) pols.add(w6B1B.hero.frostfire6BPolarity);
  }
  assert.ok(pols.has('cold') && pols.has('fire'), '6B->1B P must alternate cold & fire Qi polarity');
  let saw6B1B = false;
  for (let f = 0; f < 25; f++) {
    const out = m.stepFrameV4(w6B1B, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
    if (out.stage.events.some((e) => e.detail === 'keystone_6b_1b_frostfire_monk')) saw6B1B = true;
  }
  assert.ok(saw6B1B && (w6B1B.enemies[0].inhResistStripPct ?? 0) >= 10, '6B->1B Q must trigger Thermal Impact & -10% strip');

  // 5) 8B -> 4B (嗜血兽王)
  const w8B4B = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c8_druid', primaryMasteryId: '8B', branchChoice: 'R', ...dualSec('c4_bloodsworn', '4B') }),
    rng: m.createRngStreamsV4(441505), enemies: makeEnemies(1), hasMercenaryRecruited: false,
  });
  w8B4B.hero.secondaryResource = 4;
  const highLifeBefore = w8B4B.hero.life;
  for (let f = 0; f < 20; f++) m.stepFrameV4(w8B4B, { choose: (r) => (r('Q') && w8B4B.hero.secondaryResource >= 4 ? { slot: 'Q', multiplier: 1 } : null) });
  assert.ok(w8B4B.hero.life < highLifeBefore && w8B4B.enemies[0].ailments.some((a) => a.element === 'phys'), '8B->4B >=45% HP Q must pay 6% life & apply feral bleed');
  while (w8B4B.activeAction) m.stepFrameV4(w8B4B, { choose: () => null });
  w8B4B.hero.life = Math.floor(w8B4B.hero.maxLife * 0.30);
  w8B4B.hero.secondaryResource = 4;
  const lowLifeBefore = w8B4B.hero.life;
  m.stepFrameV4(w8B4B, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.ok(w8B4B.hero.life > lowLifeBefore && w8B4B.hero.shield > 0, '8B->4B <45% HP Q must heal 10% maxLife & grant 12% shield');

  // 6) 1B -> 3B (极寒黑洞): multi-target pull vs lone boss Cryo Collapse
  const w1B3BMob = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c1_elementalist', primaryMasteryId: '1B', ...dualSec('c3_astromancer', '3B') }),
    rng: m.createRngStreamsV4(441506), enemies: makeEnemies(3, 2.0, false), hasMercenaryRecruited: false,
  });
  w1B3BMob.enemies[2].x = 6.0;
  for (let f = 0; f < 40; f++) m.stepFrameV4(w1B3BMob, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  assert.ok(w1B3BMob.enemies[2].x < 5.5, '1B->3B must pull non-boss enemies within 6.5m');

  const w1B3BBoss = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c1_elementalist', primaryMasteryId: '1B', ...dualSec('c3_astromancer', '3B') }),
    rng: m.createRngStreamsV4(441507), enemies: makeEnemies(1, 2.4, true), hasMercenaryRecruited: false,
  });
  for (let f = 0; f < 40; f++) m.stepFrameV4(w1B3BBoss, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  assert.ok((w1B3BBoss.enemies[0].arcaneVulnPct ?? 0) >= 0.14 && ((w1B3BBoss.enemies[0].chillProgress ?? 0) > 0 || (w1B3BBoss.enemies[0].chilledUntil ?? 0) > 0), '1B->3B lone boss must trigger Cryo Collapse');
}

function verifyCarrierGearDerivationsAndPanelParity(m) {
  // 4C aftershock localEd + localFlat[0]
  const run4CQ = (localEd, flatPhys) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({ primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4C', branchChoice: 'R' }),
      rng: m.createRngStreamsV4(441510), enemies: makeEnemies(1), weaponMainPhys: 100, hasMercenaryRecruited: false,
    });
    w.hero.weaponMainLocalEd = localEd;
    w.hero.weaponMainLocalFlat = [flatPhys, 0, 0, 0, 0, 0];
    w.hero.secondaryResource = 3;
    for (let f = 0; f < 35; f++) m.stepFrameV4(w, { choose: (r) => (r('Q') && w.hero.secondaryResource >= 3 ? { slot: 'Q', multiplier: 1 } : null) });
    return 1e8 - w.enemies[0].life;
  };
  assert.ok(run4CQ(1.2, 60) > run4CQ(0, 0) * 1.6, '4C Q + aftershock must scale with weaponMainLocalEd & localFlat[0]');

  // 5B block thorns shieldLocalEd + shieldFlat[0] + physInc
  const mk5BBlock = (shEd, shFlat, physInc) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({ primaryClassId: 'c5_paladin', primaryMasteryId: '5B' }),
      rng: m.createRngStreamsV4(441511), enemies: makeEnemies(1), equippedShieldPhys: 120, hasMercenaryRecruited: false,
    });
    w.hero.equippedShieldLocalEd = shEd;
    w.hero.shieldFlat = [shFlat, 0, 0, 0, 0, 0];
    w.hero.globalIncByElement = [physInc, 0, 0, 0, 0, 0];
    m.resolveDefenseReactionV4(w, w.enemies[0], 'on_block', []);
    return 1e8 - w.enemies[0].life;
  };
  assert.ok(mk5BBlock(1.0, 50, 0.5) > mk5BBlock(0, 0, 0) * 1.8, '5B block thorns must scale with shieldLocalEd, shieldFlat[0] & physInc');

  // 6A construct Dex/Ene scaling & 8B T melee Str scaling
  const run6ASentry = (dexEne) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({ primaryClassId: 'c6_assassin', primaryMasteryId: '6A', branchChoice: 'L' }),
      rng: m.createRngStreamsV4(441512), enemies: makeEnemies(1), hasMercenaryRecruited: false,
    });
    w.hero.finalPermStats = { str: 20, dex: dexEne, vit: 50, ene: dexEne };
    m.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    return w.persistentObjects[0].basePulseScalar;
  };
  assert.ok(run6ASentry(260) > run6ASentry(20) * 1.35, '6A sentries must scale with Dexterity & Energy');
  const m8B = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '8B');
  assert.ok(m8B.slots.T.components[0].tags.includes('melee'), '8B T must carry melee tag for Strength scaling');

  // 6B dual-wield hand alternation
  const w6BDual = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c6_assassin', primaryMasteryId: '6B' }),
    rng: m.createRngStreamsV4(441513), enemies: makeEnemies(1), dualWieldWeapons: true, hasMercenaryRecruited: false,
  });
  m.stepFrameV4(w6BDual, { choose: () => ({ slot: 'P', multiplier: 1 }) });
  const hand1 = w6BDual.activeAction.activeHand;
  while (w6BDual.activeAction) m.stepFrameV4(w6BDual, { choose: () => null });
  m.stepFrameV4(w6BDual, { choose: () => ({ slot: 'P', multiplier: 1 }) });
  assert.notEqual(hand1, w6BDual.activeAction.activeHand, '6B dual-wield P must alternate main & off hand');

  // Difficulty resist penalty parity, inheritance soft & leech parity, and 6B dual-wield IAS
  const bRes = makeBuild();
  const baseSess = m.createFreshPioneerSessionV41({ accountId: 't15', domain: 'normal', slotId: 's15', heroName: 'M', build: bRes });
  const emptySatchel = baseSess.relicSatchel;
  const resGear = { bodyArmor: mkItem(m, 'arm_res', 'v41_base_26_body_armor_eli', [['v41_aff_core_res_all_elem', 130]]) };
  const snapNorm = m.compileLoadoutToBattleWorldV4({ build: bRes, equippedBySlot: resGear, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41, difficulty: 'normal' });
  const snapHell = m.compileLoadoutToBattleWorldV4({ build: bRes, equippedBySlot: resGear, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41, difficulty: 'hell' });
  const snapTor = m.compileLoadoutToBattleWorldV4({ build: bRes, equippedBySlot: resGear, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41, difficulty: 'torment' });
  assert.equal(snapNorm.effectiveResistances[1], 75);
  assert.equal(snapHell.effectiveResistances[1], 42);
  assert.equal(snapTor.effectiveResistances[1], 22);
  assert.equal(snapHell.uncappedResistances[1], 142, 'uncappedResistances must stay raw to prevent double penalty');

  const dualBuild = makeBuild({ ...dualSec('c2_necromancer', '2B') });
  const gearWithLeech = {
    ...resGear,
    mainHand: mkItem(m, 'wep_ll', 'one_hand_sword', [['v41_aff_sustain_life_leech', 6], ['v41_aff_soft_caster_triad', 3]]),
  };
  const snapDual = m.compileLoadoutToBattleWorldV4({ build: dualBuild, equippedBySlot: gearWithLeech, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41, difficulty: 'hell' });
  const sessHell = { ...baseSess, build: dualBuild, difficulty: 'hell', equippedBySlot: gearWithLeech };
  const stHell = { life_leech_pct: 9 };
  m.applyV41FullOverlayToHeroStatsV4(stHell, sessHell, snapDual);
  assert.equal(stHell.fire_resist, snapDual.effectiveResistances[1], 'Panel & kernel Hell fire resist must match 1:1');
  assert.equal(stHell.v41_inheritance_soft, 0, 'v41_inheritance_soft must NOT inflate with secClassBonus');
  assert.equal(stHell.life_leech_pct, 6, 'V4.1 gear leech must NOT stack phantom V2 base leech');

  const b6B = makeBuild({ primaryClassId: 'c6_assassin', primaryMasteryId: '6B' });
  const dwClaws = {
    mainHand: mkItem(m, 'c_mh', 'v41_base_05_dagger_eli', [['v41_aff_local_wep_ias', 30]]),
    offHand: mkItem(m, 'c_oh', 'v41_base_05_dagger_eli', [['v41_aff_local_wep_ias', 10]]),
  };
  const snap6BDw = m.compileLoadoutToBattleWorldV4({ build: b6B, equippedBySlot: dwClaws, relicSatchel: emptySatchel, catalog: m.FORMAL_CATALOG_V41 });
  const expectedAvgIas = snap6BDw.globalIasPct + (snap6BDw.mainHandCarrier.localIasPct + snap6BDw.offHandCarrier.localIasPct) * 0.5;
  assert.equal(m.resolveCarrierIasForBaseKindV43('W', b6B, snap6BDw, 'avg'), expectedAvgIas, '6B dual-wield IAS must average both hands');
}

function verifySetAndUniquePlaystyleMechanisms(m) {
  const parity = m.auditEndgameCatalogAndSameBudgetParityV41();
  assert.equal(parity.ok, true, `Catalog parity failed: ${parity.errors.join('; ')}`);

  // 1) manaPoolToSpellFlatPct: high mana vs drained mana near floor
  const run1AManaBurn = (currentMana) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({ primaryClassId: 'c1_elementalist', primaryMasteryId: '1A' }),
      rng: m.createRngStreamsV4(441520), enemies: makeEnemies(1), manaTacticalFloor: 80, hasMercenaryRecruited: false,
    });
    w.hero.maxMana = 900;
    w.hero.mana = currentMana;
    w.hero.combatEffects = m.readCombatEffectsV41({ manaPoolToSpellFlatPct: 8 });
    m.stepFrameV4(w, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    return 1e8 - w.enemies[0].life;
  };
  assert.ok(run1AManaBurn(880) > run1AManaBurn(90) * 1.15, 'manaPoolToSpellFlatPct must boost 1A damage proportional to mana above floor');

  // 2) shapeshiftStanceCyclePct: 8B P stacks momentum -> Q cashes out + grants 50F +6% DR
  const w8BCycle = m.createInitialBattleWorldV4({
    build: makeBuild({ primaryClassId: 'c8_druid', primaryMasteryId: '8B', branchChoice: 'R' }),
    rng: m.createRngStreamsV4(441521), enemies: makeEnemies(1), hasMercenaryRecruited: false,
  });
  w8BCycle.hero.combatEffects = m.readCombatEffectsV41({ shapeshiftStanceCyclePct: 12 });
  for (let f = 0; f < 40; f++) m.stepFrameV4(w8BCycle, { choose: (r) => (r('P') && (w8BCycle.hero.feralStanceMomentum ?? 0) < 3 ? { slot: 'P', multiplier: 1 } : null) });
  while (w8BCycle.activeAction) m.stepFrameV4(w8BCycle, { choose: () => null });
  assert.equal(w8BCycle.hero.feralStanceMomentum, 3, '8B P must stack up to 3 feralStanceMomentum');
  w8BCycle.hero.secondaryResource = 4;
  m.stepFrameV4(w8BCycle, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.equal(w8BCycle.hero.feralStanceMomentum, 0, '8B Q must cash out feralStanceMomentum');
  assert.ok((w8BCycle.hero.feralStanceTransitionDrEndFrame ?? 0) > w8BCycle.frame, '8B stance cashout must grant 50F transition DR');

  // 3) dualAilmentReactionPct: strictly gear-gated (0 reactions when unequipped, fires with 25F ICD when equipped)
  const runDualAilment = (pct) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({ primaryClassId: 'c2_necromancer', primaryMasteryId: '2B' }),
      rng: m.createRngStreamsV4(441522), enemies: makeEnemies(1), hasMercenaryRecruited: false,
    });
    w.hero.combatEffects = m.readCombatEffectsV41({ dualAilmentReactionPct: pct });
    w.enemies[0].ailments.push(
      { instanceId: 'b1', element: 'phys', unamplifiedBasePerSec: 80, remainingFrames: 100, dotMultiplier: 1 },
      { instanceId: 'p1', element: 'poison', unamplifiedBasePerSec: 80, remainingFrames: 100, dotMultiplier: 1 },
    );
    let rxCount = 0;
    for (let f = 0; f < 22; f++) {
      const out = m.stepFrameV4(w, { choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
      rxCount += out.stage.events.filter((e) => String(e.detail || '').startsWith('gear_dual_ailment_')).length;
    }
    return { rxCount, dotAmp: (w.enemies[0].gearDualDotAmpEndFrame ?? 0) > 0 };
  };
  assert.equal(runDualAilment(0).rxCount, 0, 'dualAilmentReactionPct must NEVER fire globally without gear');
  const withGearRx = runDualAilment(24);
  assert.equal(withGearRx.rxCount, 1, 'dualAilmentReactionPct must fire once within 25F ICD window');
  assert.equal(withGearRx.dotAmp, true, 'Bleed+Poison gear reaction must activate +18% DoT amp window');
}

const env = createEnv();
verifySecondaryLoopsPartA(env);
verifySecondaryLoopsPartB(env);
verifyCarrierGearDerivationsAndPanelParity(env);
verifySetAndUniquePlaystyleMechanisms(env);
console.log('[V4.4.0.15 Gate GREEN] 6 Secondary Cross-Class Loops + Full Carrier Gear/Difficulty/Dual-Wield Derivations + Set/Unique Playstyle Identity Deepening ALL PASSED.');
