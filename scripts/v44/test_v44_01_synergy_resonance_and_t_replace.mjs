#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 / V4.6 · Shard 01 (`v4.4.0.1` / `V4.4-M01` + V4.6 87-Resonance & 9-Replaced-T Parity) Gate
 * Verifies:
 *  1. `P <-> Q` `5 / 10 / 15` hard-point cross-slot synergy (`+3% / +6% / +9%`, strictly hard points, zero soft points)
 *     across all V4 combat carriers + compiler & equipment evaluator.
 *  2. All 87 secondary & class-expertise resonance options (`21 x 3 + 8 x 3 = 87`):
 *     `r = 0` zero-effect invariant (`S01`), pairwise intra-group differentiation across all 29 groups (`S02~S03`),
 *     live in-field persistent object pulse matching, and zero stale stat residue on switch/respec (`S11~S12`).
 *  3. All 9 `replacesSlot: 'T'` inheritance skills ("Dual-Source · Zero Double-Soft" rule, `T09`, `S04`, `S08~S09`):
 *     base level & tier from `inh` (+ `inheritanceSpecificSoft` only), `+2%/pt` & `-8%/-15%/-20%` CDR (floor `40F`)
 *     from manual `hard.T`, host `T` complete deactivation, 4-carrier speed isolation, and `2A` sacrifice conflict block.
 */

import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

function makeBoss(hp = 2000000, x = 2.0) {
  return [{
    id: 'v44_boss', x, y: 0, life: hp, maxLife: hp, isEliteOrBoss: true,
    resistances: [15, 15, 15, 15, 15, 15], ailments: [],
    attackDamage: 20, attackIntervalFrames: 25, nextAttackFrame: 25, deathSettled: false,
  }];
}

function makeBaseBuild(primaryClassId, primaryMasteryId, extra = {}) {
  return {
    level: 80,
    normalMilestonesCleared: 6,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: extra.primaryPoints ?? { P: 4, Q: 12, T: 4, U: 4 },
    branchChoice: extra.branchChoice ?? 'L',
    secondary: extra.secondary ?? { kind: 'none', transmutationChannels: [] },
    secondaryPoints: extra.secondaryPoints ?? { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: extra.allocatedAttributes ?? { str: 100, dex: 100, vit: 100, ene: 100 },
    activeSlotReplacements: extra.activeSlotReplacements ?? [],
  };
}

function runFixedSlotDealt(api, build, slot, frames, worldExtra = {}, preHook = null) {
  const w = api.createInitialBattleWorldV4({
    build,
    rng: api.createRngStreamsV4(44011),
    enemies: makeBoss(),
    ...worldExtra,
  });
  w.hero.maxMana = 50000;
  w.hero.mana = 50000;
  w.hero.manaRegenPerSec = 5000;
  if (preHook) preHook(w);
  const startHp = w.enemies[0].life;
  let committedEffLv = 0;
  for (let f = 0; f < frames; f++) {
    api.stepFrameV4(w, {
      emitStageProjection: false,
      choose: slot ? (ready) => (ready(slot) ? { slot, multiplier: 1 } : null) : undefined,
    });
    if (committedEffLv === 0 && w.activeAction) {
      committedEffLv = w.activeAction.effectiveSkillLevel;
    }
  }
  return { dealt: startHp - w.enemies[0].life, world: w, committedEffLv };
}

function buildPQSynergyCarrierCases(api) {
  return [
    { label: 'direct_and_thermal_1B', cls: 'c1_elementalist', mId: '1B', branch: 'L', slot: 'Q', frames: 30, pre: (w) => { w.hero.lastCastElement = 'cold'; } },
    { label: 'multi_segment_4A', cls: 'c4_bloodsworn', mId: '4A', branch: 'R', slot: 'Q', frames: 30, pre: (w) => { w.hero.secondaryResource = 10; } },
    { label: 'projectile_7A', cls: 'c7_ranger', mId: '7A', branch: 'L', slot: 'Q', frames: 35, pre: (w) => { w.hero.secondaryResource = 3; } },
    { label: 'field_and_detonate_8A', cls: 'c8_druid', mId: '8A', branch: 'R', slot: 'Q', frames: 75 },
    {
      label: 'hammer_recall_5A', cls: 'c5_paladin', mId: '5A', branch: 'L', slot: 'Q', frames: 30,
      pre: (w) => {
        w.persistentObjects.push({
          uid: 'seed_hammer', kind: 'hammer', ownerId: 'hero', carrierId: null,
          pos: { x: 2.0, y: 0 }, spawnFrame: 0, endFrame: 120, periodFrames: 12, nextTickFrame: 12,
          maxCountGroup: '5a_hammers', maxGroupInstances: 3, element: 'magic', basePulseScalar: 240,
          radius: 4, remainingCharges: null, terminationReason: null,
        });
      },
    },
    {
      label: 'ailment_consume_2B_L', cls: 'c2_necromancer', mId: '2B', branch: 'L', slot: 'Q', frames: 25,
      pre: (w) => {
        w.enemies[0].ailments.push({
          instanceId: 'seed_poison', element: 'poison', unamplifiedBasePerSec: 180,
          remainingFrames: 125, dotMultiplier: 1.5,
        });
      },
    },
    {
      label: 'corpse_blast_2B_R', cls: 'c2_necromancer', mId: '2B', branch: 'R', slot: 'Q', frames: 25,
      pre: (w) => { api.spawnBattlefieldCorpseV4(w.corpses, 'seed_corpse_1', 'artificial', 0, { x: 2.0, y: 0 }); },
    },
    { label: 'summon_undead_2A', cls: 'c2_necromancer', mId: '2A', branch: 'R', slot: null, frames: 90, pre: (w) => { w.hero.secondaryResource = 2; } },
    { label: 'summon_pack_stampede_8C', cls: 'c8_druid', mId: '8C', branch: 'L', slot: 'Q', frames: 45 },
  ];
}

function verifyPQCrossSynergyAllCarriers(api) {
  const expected = [[0, 1], [4, 1], [5, 1.03], [9, 1.03], [10, 1.06], [14, 1.06], [15, 1.09], [25, 1.09]];
  for (const [pts, mult] of expected) {
    const b = makeBaseBuild('c1_elementalist', '1A', { primaryPoints: { P: pts, Q: pts, T: 0, U: 0 } });
    const pools = api.evaluateSkillPoolsV4(b, { allSkills: 12, classSkills: { c1_elementalist: 6 }, primarySlotSoft: { P: 6, Q: 6 } });
    assert.equal(pools.pqCrossSynergyMult.Q, mult, `P=${pts} -> Q cross synergy must be ${mult}`);
    assert.equal(pools.pqCrossSynergyMult.P, mult, `Q=${pts} -> P cross synergy must be ${mult}`);
  }

  for (const c of buildPQSynergyCarrierCases(api)) {
    const dmgAt = (pPts) => runFixedSlotDealt(
      api,
      makeBaseBuild(c.cls, c.mId, { branchChoice: c.branch, primaryPoints: { P: pPts, Q: 12, T: 4, U: 4 } }),
      c.slot,
      c.frames,
      {},
      c.pre,
    ).dealt;
    const [d4, d5, d10, d15, d20] = [dmgAt(4), dmgAt(5), dmgAt(10), dmgAt(15), dmgAt(20)];
    assert.ok(d4 > 0 && d5 > d4 && d10 > d5 && d15 > d10, `${c.label} must scale across P=4->5->10->15: ${d4},${d5},${d10},${d15}`);
    if (c.slot === 'Q') {
      assert.ok(Math.abs(d20 - d15) < 1e-6, `${c.label} P->Q synergy must cap at P=15 (d15=${d15}, d20=${d20})`);
    }
  }

  for (const [cls, mId] of [['c6_assassin', '6A'], ['c2_necromancer', '2B']]) {
    const pDmg = (qPts) => runFixedSlotDealt(
      api,
      makeBaseBuild(cls, mId, { branchChoice: 'L', primaryPoints: { P: 12, Q: qPts, T: 4, U: 4 } }),
      'P',
      55,
    ).dealt;
    assert.ok(pDmg(5) > pDmg(4) && pDmg(10) > pDmg(5) && pDmg(15) > pDmg(10), `${mId} Q->P synergy must scale 4->5->10->15`);
    assert.ok(Math.abs(pDmg(20) - pDmg(15)) < 1e-6, `${mId} Q->P synergy must cap at Q=15`);
  }
}

function verifyAll87ResonanceVectors(api) {
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  const groups = [
    ...reg.secondaryMasteries.map((sm) => ({
      kind: 'dual_class',
      host: reg.primaryMasteries.find((pm) => pm.classId !== sm.classId) ?? reg.primaryMasteries[0],
      secClassId: sm.classId,
      secMasteryId: sm.masteryId,
      choices: sm.resonanceChoices,
    })),
    ...reg.classExpertises.map((ce) => ({
      kind: 'class_expertise',
      host: reg.primaryMasteries.find((pm) => pm.classId === ce.classId) ?? reg.primaryMasteries[0],
      secClassId: ce.classId,
      secMasteryId: undefined,
      choices: ce.resonanceChoices,
    })),
  ];
  assert.equal(groups.length, 29, 'Must have 21 secondary masteries + 8 class expertises = 29 groups');
  assert.equal(groups.flatMap((g) => g.choices).length, 87, 'Must audit all 87 resonance options');

  for (const g of groups) {
    assert.equal(g.choices.length, 3, `Group ${g.secMasteryId ?? g.secClassId} must have 3 resonance choices`);
    const sigs = new Set();
    for (const ch of g.choices) {
      assert.ok(api.RESONANCE_PROFILES_BY_ID_V44[ch.choiceId], `Missing V4.4 resonance profile for ${ch.choiceId}`);
      const secSpec = g.kind === 'dual_class'
        ? { kind: 'dual_class', secondaryClassId: g.secClassId, secondaryMasteryId: g.secMasteryId, resonanceChoiceId: ch.choiceId, transmutationChannels: [] }
        : { kind: 'class_expertise', resonanceChoiceId: ch.choiceId, transmutationChannels: [] };
      const bZero = makeBaseBuild(g.host.classId, g.host.masteryId, { secondary: secSpec, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 } });
      const pZero = api.evaluateSecondaryResonanceAndTransmuteV4(bZero);
      assert.equal(pZero.activeResonanceId, null, `S01 violated on ${ch.choiceId}: r=0 must keep activeResonanceId null`);
      assert.equal(pZero.resonanceIncDamage, 0, `S01 violated on ${ch.choiceId}: r=0 must produce 0 incDamage`);

      const pTen = api.evaluateSecondaryResonanceAndTransmuteV4({ ...bZero, secondaryPoints: { r: 10, t: 0, inh: 0, k: 0 } });
      assert.equal(pTen.activeResonanceId, ch.choiceId);
      assert.ok(pTen.resonanceIncDamage > 0, `${ch.choiceId} must keep positive base resonanceIncDamage`);
      const { activeResonanceId: _ignoreId, ...numericVector } = pTen;
      sigs.add(JSON.stringify(numericVector));
    }
    assert.equal(sigs.size, 3, `Group ${g.secMasteryId ?? g.secClassId} 3 resonances must have pairwise distinct vectors`);
  }
}

function verifyResonanceLivePulsesAndZeroResidue(api) {
  const fieldCases = [
    ['c1_elementalist', '1A', 'c3_astromancer', '3A', 'orbit', '3a_r_orbit', '3a_r_cadence'],
    ['c1_elementalist', '1A', 'c5_paladin', '5A', 'hammer', '5a_r_hammer', '5a_r_aura'],
    ['c1_elementalist', '1A', 'c6_assassin', '6A', 'sentry', '6a_r_output', '6a_r_deploy'],
    ['c1_elementalist', '1A', 'c8_druid', '8A', 'field_hit', '8a_r_field', '8a_r_area'],
  ];
  for (const [hCls, hMid, sCls, sMid, kind, matchRes, otherRes] of fieldCases) {
    const measurePulse = (resId, rPts) => {
      const b = makeBaseBuild(hCls, hMid, {
        secondary: { kind: 'dual_class', secondaryClassId: sCls, secondaryMasteryId: sMid, resonanceChoiceId: resId, transmutationChannels: [] },
        secondaryPoints: { r: rPts, t: 0, inh: 0, k: 0 },
      });
      const w = api.createInitialBattleWorldV4({ build: b, rng: api.createRngStreamsV4(44012), enemies: makeBoss() });
      w.persistentObjects.push({
        uid: `live_${kind}`, kind, ownerId: 'hero', carrierId: null,
        pos: { x: 2.0, y: 0 }, spawnFrame: 0, endFrame: 60, periodFrames: 5, nextTickFrame: 1,
        maxCountGroup: `test_${kind}`, maxGroupInstances: 3, element: 'magic', basePulseScalar: 200,
        radius: 5, remainingCharges: null, terminationReason: null,
      });
      const hp0 = w.enemies[0].life;
      api.stepFrameV4(w, { emitStageProjection: false, choose: () => null });
      return hp0 - w.enemies[0].life;
    };
    assert.ok(
      measurePulse(matchRes, 12) > measurePulse(otherRes, 12) && measurePulse(matchRes, 12) > measurePulse(matchRes, 0),
      `Live in-field ${kind} pulse must gain matching ${matchRes} multiplier`,
    );
  }

  const cleanBuild = makeBaseBuild('c4_bloodsworn', '4A');
  const wClean = api.createInitialBattleWorldV4({ build: cleanBuild, rng: api.createRngStreamsV4(44013), enemies: makeBoss() });
  const snapHero = (h) => JSON.stringify([
    h.maxLife, h.manaRegenPerSec, h.lifeRegenPerSec, h.liveArmor, h.physDrPct ?? 0,
    h.shieldBlockChance ?? 0, h.dodgeChance ?? 0, h.manaShieldRatio ?? 0, h.globalFcrPct ?? 0, h.globalIasPct ?? 0,
    h.deploySpeedPct ?? 0, h.globalCritChance ?? 0, h.globalCritMultiBonus ?? 0, h.shield, h.globalIncByElement ?? [0, 0, 0, 0, 0, 0],
  ]);
  const cleanSnap = snapHero(wClean.hero);

  wClean.build = {
    ...cleanBuild,
    secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A', resonanceChoiceId: '1a_r_mana_guard', transmutationChannels: [] },
    secondaryPoints: { r: 15, t: 0, inh: 0, k: 0 },
  };
  api.applyResonancePassivesToWorldHeroV44(wClean, false);
  assert.ok(wClean.hero.manaShieldRatio > 0 && wClean.hero.shield > 0, '1a_r_mana_guard must grant mana shield & ward');

  wClean.build = {
    ...wClean.build,
    secondary: { ...wClean.build.secondary, secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', resonanceChoiceId: '5b_r_bastion' },
  };
  api.applyResonancePassivesToWorldHeroV44(wClean, false);
  assert.equal(wClean.hero.manaShieldRatio, 0, 'Switching away from 1a_r_mana_guard must clear resonance manaShieldRatio');
  assert.ok(wClean.hero.shieldBlockChance > 0 && wClean.hero.liveArmor > 360, '5b_r_bastion must grant block & armor');

  wClean.build = { ...wClean.build, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 } };
  api.applyResonancePassivesToWorldHeroV44(wClean, false);
  assert.equal(snapHero(wClean.hero), cleanSnap, 'S11~S12: Setting r=0 must restore exact pre-resonance hero baseline');
}

function assertReplacedTCarrierIsolation(api, mkBuild, inhId, carrier) {
  const framesWith = (speeds) => {
    const w = api.createInitialBattleWorldV4({ build: mkBuild(5, 10), rng: api.createRngStreamsV4(44014), enemies: makeBoss(), ...speeds });
    api.stepFrameV4(w, { emitStageProjection: false, choose: () => ({ slot: 'T', multiplier: 1 }) });
    return w.activeAction.endFrame - w.activeAction.startFrame;
  };
  const baseF = framesWith({});
  if (carrier === 'S') {
    assert.ok(framesWith({ globalFcrPct: 80 }) < baseF, `${inhId} (S) must accelerate with FCR`);
    assert.equal(framesWith({ mainHandLocalIasPct: 90, shieldLocalIasPct: 90, bootLocalIasPct: 90 }), baseF);
  } else if (carrier === 'B') {
    assert.ok(framesWith({ shieldLocalIasPct: 80 }) < baseF, `${inhId} (B) must accelerate with Shield IAS`);
    assert.equal(framesWith({ mainHandLocalIasPct: 90, bootLocalIasPct: 90, globalFcrPct: 90 }), baseF);
  } else if (carrier === 'K') {
    assert.ok(framesWith({ bootLocalIasPct: 80 }) < baseF, `${inhId} (K) must accelerate with Boot IAS`);
    assert.equal(framesWith({ mainHandLocalIasPct: 90, shieldLocalIasPct: 90, globalFcrPct: 90 }), baseF);
  } else {
    assert.ok(framesWith({ mainHandLocalIasPct: 80 }) < baseF, `${inhId} (W) must accelerate with MainHand IAS`);
    assert.equal(framesWith({ shieldLocalIasPct: 90, bootLocalIasPct: 90, globalFcrPct: 90 }), baseF);
  }
}

function verifyReplacedTSlotDualSourceAndConflict(api) {
  const cases = [
    ['c4_bloodsworn', '4A', 'c1_elementalist', '1B', '1b_inh_bipolar', 'S', 125, false],
    ['c4_bloodsworn', '4A', 'c2_necromancer', '2B', '2b_inh_toxin_extract', 'S', 125, false],
    ['c1_elementalist', '1A', 'c3_astromancer', '3B', '3b_inh_gravity', 'S', 140, false],
    ['c4_bloodsworn', '4A', 'c5_paladin', '5B', '5b_inh_shield_art', 'B', 125, false],
    ['c1_elementalist', '1A', 'c6_assassin', '6B', '6b_inh_boot_art', 'K', 110, false],
    ['c1_elementalist', '1A', 'c7_ranger', '7A', '7a_inh_skirmish_step', 'W', 100, false],
    ['c1_elementalist', '1A', 'c7_ranger', '7B', '7b_inh_throw_skill', 'W', 100, false],
    ['c4_bloodsworn', '4A', 'c2_necromancer', '2C', '2c_inh_hex_transfer', 'S', 125, true],
    ['c4_bloodsworn', '4A', 'c5_paladin', '5C', '5c_inh_sanctuary_vow', 'S', 115, true],
  ];

  for (const [hCls, hMid, sCls, sMid, inhId, carrier, repBaseCd, useCeil] of cases) {
    const mkBuild = (hardT, inhPts = 10) => makeBaseBuild(hCls, hMid, {
      primaryPoints: { P: 12, Q: 12, T: hardT, U: 4 },
      secondary: { kind: 'dual_class', secondaryClassId: sCls, secondaryMasteryId: sMid, inheritanceChoiceId: inhId, transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: inhPts, k: 0 },
    });
    const isPureHeal = inhId === '5c_inh_sanctuary_vow';
    const simFrames = inhId === '2c_inh_hex_transfer' ? 35 : 25;
    const preInit = (extraFn) => (w) => {
      if (isPureHeal) {
        w.hero.life = Math.floor(w.hero.maxLife * 0.4);
        w.hero.lifeRegenPerSec = 0;
        w.enemies[0].attackDamage = 0;
      }
      if (extraFn) extraFn(w);
    };

    const rNoSoft = runFixedSlotDealt(api, mkBuild(5, 8), 'T', simFrames, {}, preInit());
    const rGenSoft = runFixedSlotDealt(api, mkBuild(5, 8), 'T', simFrames, {}, preInit((w) => {
      w.hero.softSkills = { allSkills: 10, classSkills: { [hCls]: 5 }, primarySlotSoft: { T: 6 } };
    }));
    assert.equal(rGenSoft.dealt, rNoSoft.dealt, `${inhId}: generic/primary soft skills must NOT double-dip on replaced T`);
    assert.equal(rGenSoft.world.hero.shield, rNoSoft.world.hero.shield);
    assert.equal(rGenSoft.committedEffLv, rNoSoft.committedEffLv);
    if (isPureHeal) assert.equal(rGenSoft.world.hero.life, rNoSoft.world.hero.life);

    const rInhSoft = runFixedSlotDealt(api, mkBuild(5, 8), 'T', simFrames, {}, preInit((w) => {
      w.hero.softSkills = { inheritanceSpecificSoft: 5 };
    }));
    assert.ok(
      rInhSoft.dealt > rNoSoft.dealt ||
      rInhSoft.world.hero.shield > rNoSoft.world.hero.shield ||
      rInhSoft.committedEffLv > rNoSoft.committedEffLv,
      `${inhId}: inheritanceSpecificSoft must raise replaced-T effective level or output`,
    );

    const [rT0, rT5, rT10, rT15, rT20] = [0, 5, 10, 15, 20].map((t) =>
      runFixedSlotDealt(api, mkBuild(t, 10), 'T', simFrames, {}, preInit()),
    );
    const metric = (r) => (isPureHeal ? r.world.hero.life : r.dealt);
    assert.ok(
      metric(rT5) > metric(rT0) && metric(rT10) > metric(rT5) && metric(rT15) > metric(rT10) && metric(rT20) > metric(rT15),
      `${inhId}: hard.T tacticalHardMult must scale output strictly across 0->5->10->15->20`,
    );

    const hostTId = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === hMid).slots.T.skillId;
    const roundFn = useCeil ? Math.ceil : Math.round;
    assert.equal(rT0.world.cooldownEndFrames[hostTId] - 1, repBaseCd);
    assert.equal(rT5.world.cooldownEndFrames[hostTId] - 1, Math.max(40, roundFn(repBaseCd * 0.92)));
    assert.equal(rT10.world.cooldownEndFrames[hostTId] - 1, Math.max(40, roundFn(repBaseCd * 0.85)));
    const preview = api.evaluateSecondaryFourCardsV44({ compileInput: { build: mkBuild(10) } });
    assert.equal(preview.inheritanceCard.replacedTCooldownFrames, rT10.world.cooldownEndFrames[hostTId] - 1, inhId);
    assert.equal(rT15.world.cooldownEndFrames[hostTId] - 1, Math.max(40, roundFn(repBaseCd * 0.80)));
    assert.equal(api.computeReplacedTacticalCooldownFramesV44(45, 0.28, 20), 40);

    if (hMid === '1A' && inhId === '3b_inh_gravity') assert.equal(rT5.world.enemies[0].shockStacks ?? 0, 0);
    if (hMid === '4A' && inhId === '5b_inh_shield_art') assert.equal(rT5.world.hero.weaponParryChance, 0);
    assertReplacedTCarrierIsolation(api, mkBuild, inhId, carrier);
  }

  const conflict2A = makeBaseBuild('c2_necromancer', '2A', {
    primaryPoints: { P: 12, Q: 12, T: 12, U: 4 },
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', inheritanceChoiceId: '5b_inh_shield_art', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 5, k: 0 },
    activeSlotReplacements: ['rep_2a_active_sacrifice'],
  });
  const compiledConflict = api.compileBuildV4({ build: conflict2A, hasCompanionOrMercenaryConfigured: true });
  assert.equal(compiledConflict.readiness, 'illegal', 'S09: 2A sacrifice + replacesSlot T must compile as illegal');
  assert.ok(compiledConflict.diagnostics.some((d) => d.code === 'SLOT_REPLACEMENT_CONFLICT' && d.slotOrField === 'slots.T'));
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyPQCrossSynergyAllCarriers(api);
  verifyAll87ResonanceVectors(api);
  verifyResonanceLivePulsesAndZeroResidue(api);
  verifyReplacedTSlotDualSourceAndConflict(api);
  console.log('[V4.4.0.1 Gate GREEN] V4.4-M01 + V4.6 Parity (P<->Q 5/10/15 Cross-Synergy + 87 Differentiated Resonances & Live Field Pulses + 9 Replaced-T Dual-Source Zero-Double-Soft & 2A Conflict Guard) ALL PASSED.');
} finally {
  cleanup();
}
