/**
 * PerpetualDusk V4.6-M03 Gate Helper · Secondary Transmutations (§5.1–§5.2), 9 Resonances (§5.3),
 * 9 Inheritances (§5.4), 3 Class-Expertise Keystones (`exp_2_2C` / `exp_5_5C` / `exp_6_6C`), and Live Host Session Smoke
 */

import assert from 'node:assert/strict';

function near(actual, expected, msg, eps = 1e-4) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

export function mkBuildV46(primaryClassId, primaryMasteryId, extra = {}) {
  return {
    level: extra.level ?? 80,
    normalMilestonesCleared: 6,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: extra.primaryPoints ?? { P: 12, Q: 12, T: 10, U: 8 },
    branchChoice: extra.branchChoice ?? 'L',
    secondary: extra.secondary ?? { kind: 'none', transmutationChannels: [] },
    secondaryPoints: extra.secondaryPoints ?? { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: extra.allocatedAttributes ?? { str: 60, dex: 60, vit: 80, ene: 60 },
    activeSlotReplacements: extra.activeSlotReplacements ?? [],
  };
}

export function mkDummyEnemyV46(id = 'e1', hp = 5000000, x = 2.0, isEliteOrBoss = true) {
  return {
    id,
    x,
    y: 0,
    life: hp,
    maxLife: hp,
    isEliteOrBoss,
    resistances: [0, 0, 0, 0, 0, 0],
    ailments: [],
    attackDamage: 50,
    attackIntervalFrames: 25,
    nextAttackFrame: 25,
    deathSettled: false,
  };
}

export function verifySpec5TransmutationsAndResonancesV46(api) {
  // §5.1 Permanent snapshot inputs: perm_reserve_invest & perm_evasion_invest ignore transient combat buffs
  const baseB = mkBuildV46('c4_bloodsworn', '4A', {
    level: 80,
    primaryPoints: { P: 10, Q: 10, T: 5, U: 4 }, // auraInvest = 4*5 + 35 + 20 = 75
    allocatedAttributes: { str: 40, dex: 80, vit: 40, ene: 40 },
  });
  const snap = api.buildPermStatSnapshotV43(baseB, 0, 360, {
    permGearManaReservationEfficiency: 0.20, // +50 -> 125
    permGearDodgeChance: 0.15,
    permGearWeaponParryChance: 0.10, // (0.25)*200 = 50 + dex*0.22
  });
  assert.equal(snap.perm_aura_invest, 75);
  assert.equal(snap.perm_reserve_invest, 125, '0.20 reservation efficiency must map to +50 perm_reserve_invest');

  // §5.2 Exact Table Anchors (t = 10 & t = 15)
  // 1) 2c_t_ene_hex_pen: [10, 520], slope 0.0190
  const mkDual = (hCls, hMid, sCls, sMid, chId, pts, alloc = {}) =>
    mkBuildV46(hCls, hMid, {
      allocatedAttributes: { str: 20, dex: 20, vit: 20, ene: 20, ...alloc },
      secondary: { kind: 'dual_class', secondaryClassId: sCls, secondaryMasteryId: sMid, transmutationChannels: [{ channelId: chId, points: pts }] },
      secondaryPoints: { r: 0, t: pts, inh: 0, k: 0 },
    });

  // Base naked ene at Lv.80 for c4_bloodsworn: deriveAttributesAndPoolsV4 gives base 10 + allocated
  const b2cEne10 = mkDual('c4_bloodsworn', '4A', 'c2_necromancer', '2C', '2c_t_ene_hex_pen', 10, { ene: 150 });
  const p2cEne10 = api.evaluateSecondaryResonanceAndTransmuteV4(b2cEne10);
  near(p2cEne10.transmutedHeroActionScalar, 28.5, '2c_t_ene_hex_pen t=10 ene=160 Y=28.5');
  assert.equal(p2cEne10.transmutedAllElemPenPct, 3, '2c_t_ene_hex_pen t=10 ene=160 -> +3% pen');

  const b2cEne15 = mkDual('c4_bloodsworn', '4A', 'c2_necromancer', '2C', '2c_t_ene_hex_pen', 15, { ene: 350 });
  const p2cEne15 = api.evaluateSecondaryResonanceAndTransmuteV4(b2cEne15);
  near(p2cEne15.transmutedHeroActionScalar, 99.75, '2c_t_ene_hex_pen t=15 ene=360 Y=99.75');
  assert.equal(p2cEne15.transmutedAllElemPenPct, 10, '2c_t_ene_hex_pen t=15 ene=360 -> +10% pen');

  // 2) 2c_t_cmd_curse_mit: [40, 310], slope 0.0048 (calibratedCommandInput = 40 + U*3 + commandPerm; U=8 -> 64 + commandPerm)
  const b2cCmd10 = mkDual('c4_bloodsworn', '4A', 'c2_necromancer', '2C', '2c_t_cmd_curse_mit', 10);
  near(api.evaluateSecondaryResonanceAndTransmuteV4(b2cCmd10, 86).pressureMitigationBonus, 0.0528, '2c_t_cmd_curse_mit t=10 cmd=150');
  const b2cCmd15 = mkDual('c4_bloodsworn', '4A', 'c2_necromancer', '2C', '2c_t_cmd_curse_mit', 15);
  near(api.evaluateSecondaryResonanceAndTransmuteV4(b2cCmd15, 196).pressureMitigationBonus, 0.1584, '2c_t_cmd_curse_mit t=15 cmd=260');

  // 3) 5c_t_reserve_dot_mit: [0, 180], slope 0.0075 (with U=8, P+Q=24, Lv80 -> auraInvest = 40+35+20 = 95)
  const b5cRes10 = mkDual('c4_bloodsworn', '4A', 'c5_paladin', '5C', '5c_t_reserve_dot_mit', 10);
  const p5cRes10 = api.evaluateSecondaryResonanceAndTransmuteV4(b5cRes10, 0, 360, { permGearManaReservationEfficiency: 0 });
  near(p5cRes10.transmutedDotMitBonus, 0.07125, '5c_t_reserve_dot_mit t=10 inv=95 -> 7.125%');
  assert.equal(p5cRes10.transmutedFourElemRes, 6, '5c_t_reserve_dot_mit t=10 inv=95 -> +6 res');

  const b5cRes15 = mkDual('c4_bloodsworn', '4A', 'c5_paladin', '5C', '5c_t_reserve_dot_mit', 15);
  const p5cRes15 = api.evaluateSecondaryResonanceAndTransmuteV4(b5cRes15, 0, 360, { permGearManaReservationEfficiency: 0.24 }); // 95 + 60 = 155
  near(p5cRes15.transmutedDotMitBonus, 0.174375, '5c_t_reserve_dot_mit t=15 inv=155 -> 17.4375%');
  assert.equal(p5cRes15.transmutedFourElemRes, 14, '5c_t_reserve_dot_mit t=15 inv=155 -> +14 res');

  // 4) 5c_t_aura_holy_flat: [0, 145], slope 0.0580 (zero double-add to heroActionSum!)
  const b5cFlat15 = mkBuildV46('c4_bloodsworn', '4A', {
    primaryPoints: { P: 12, Q: 12, T: 6, U: 15 }, // auraInvest = min(145, 75+35+20) = 130; Lv100 or U=15 -> check exact
    level: 100,
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5C', transmutationChannels: [{ channelId: '5c_t_aura_holy_flat', points: 15 }] },
    secondaryPoints: { r: 0, t: 15, inh: 0, k: 0 },
  });
  // U=15 -> 75 + 35 + 25 = 135; wait: let's check U=18 or level=140? Max primary U=15, level=140 -> 75+35+35 = 145!
  const p5cFlat15 = api.evaluateSecondaryResonanceAndTransmuteV4({ ...b5cFlat15, level: 140 });
  near(p5cFlat15.transmutedFlatDamageScalar, 126.15, '5c_t_aura_holy_flat t=15 inv=145 -> 126.15');
  near(p5cFlat15.transmutedHolyFlatEach, 63.075, '5c_t_aura_holy_flat split 63.075 each light/fire');
  assert.equal(p5cFlat15.transmutedHeroActionScalar, 0, 'flat_holy_elem must NOT double-add into transmutedHeroActionScalar');

  // 5) 6c_t_evade_fade_mit & 6c_t_dex_bleed_poison & 3 stage3 conversions (60% at t=15)
  const b6cDex15 = mkDual('c4_bloodsworn', '4A', 'c6_assassin', '6C', '6c_t_dex_bleed_poison', 15, { dex: 350 }); // base 10 + 350 = 360
  const p6cDex15 = api.evaluateSecondaryResonanceAndTransmuteV4(b6cDex15);
  near(p6cDex15.transmutedHeroActionScalar, 105.0, '6c_t_dex_bleed_poison t=15 dex=360 -> 105.0');
  near(p6cDex15.transmutedPoisonBleedMagPct, 21.0, '6c_t_dex_bleed_poison t=15 dex=360 -> +21.0%');
  verifySpec5ConversionsAndResonancesV46(api, mkDual);
}

function verifySpec5ConversionsAndResonancesV46(api, mkDual) {
  for (const [sCls, sMid, chId, toElem] of [
    ['c2_necromancer', '2C', '2c_t_all_to_magic', 'magic'],
    ['c5_paladin', '5C', '5c_t_all_to_light', 'light'],
    ['c6_assassin', '6C', '6c_t_all_to_poison', 'poison'],
  ]) {
    const pConv = api.evaluateSecondaryResonanceAndTransmuteV4(mkDual('c4_bloodsworn', '4A', sCls, sMid, chId, 15));
    assert.equal(pConv.stage3ConversionEdges.length, 4);
    for (const edge of pConv.stage3ConversionEdges) {
      assert.equal(edge.to, toElem);
      near(edge.ratio, 0.60, `${chId} at t=15 must convert 60%`);
    }
  }

  // §5.3 Key new resonance checks at r=15 (r_s = 0.32)
  const evalRes = (sCls, sMid, resId, rPts = 15) =>
    api.evaluateSecondaryResonanceAndTransmuteV4(
      mkBuildV46('c4_bloodsworn', '4A', {
        secondary: { kind: 'dual_class', secondaryClassId: sCls, secondaryMasteryId: sMid, resonanceChoiceId: resId, transmutationChannels: [] },
        secondaryPoints: { r: rPts, t: 0, inh: 0, k: 0 },
      }),
    );
  near(evalRes('c5_paladin', '5C', '5c_r_reserve', 15).resonanceAuraReserveBonus, 0.16, '5c_r_reserve +16% eff');
  assert.equal(evalRes('c5_paladin', '5C', '5c_r_ward', 12).resonanceMaxResBonus, 2, '5c_r_ward >=12 grants +2% maxRes');
  assert.equal(evalRes('c5_paladin', '5C', '5c_r_ward', 11).resonanceMaxResBonus, 0, '5c_r_ward <12 grants 0 maxRes');
  near(evalRes('c6_assassin', '6C', '6c_r_fade', 15).resonanceDotMitBonus, 0.176, '6c_r_fade -17.6% DoT');
  assert.equal(evalRes('c6_assassin', '6C', '6c_r_dual_dot', 15).resonanceDualAilmentReactionPct, 24, '6c_r_dual_dot +24% reaction');
}

export function verifyInheritancesAndExpertisesV46(api, GameClass) {
  // 1) All 8 Class Expertises keep transmutationChannels.length === 1
  for (const ce of api.V4_STATIC_REGISTRY_BUNDLE.classExpertises) {
    assert.equal(ce.transmutationChannels.length, 1, `${ce.classId} expertise must keep exactly 1 transmutation channel`);
  }

  // 2) Inheritances: 2c_inh_auto_hex, 2c_inh_doom_pulse, 5c_inh_wrath_aura, 5c_inh_cleansing_aura, 6c_inh_fade_ward, 6c_inh_shadow_clone, 6c_inh_artery_cut
  const wWrath = api.createInitialBattleWorldV4({
    build: mkBuildV46('c1_elementalist', '1A', {
      secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5C', inheritanceChoiceId: '5c_inh_wrath_aura', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
    }),
    rng: api.createRngStreamsV4(46031),
    enemies: [mkDummyEnemyV46()],
  });
  assert.ok(wWrath.hero.reservedMana > 0, '5c_inh_wrath_aura must reserve 12% nominal mana via V4.6 ledger');
  assert.ok((wWrath.hero.spellAddedFlat?.[3] ?? 0) >= 8 + 1.8 * 10, '5c_inh_wrath_aura must add light flat');
  const hpBefore30 = wWrath.enemies[0].life;
  for (let f = 0; f < 31; f++) api.stepFrameV4(wWrath, { emitStageProjection: false, choose: () => null });
  assert.ok(wWrath.enemies[0].life < hpBefore30, '5c_inh_wrath_aura must pulse light damage at frame 30');

  const wCloneInh = api.createInitialBattleWorldV4({
    build: mkBuildV46('c4_bloodsworn', '4A', {
      secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6C', inheritanceChoiceId: '6c_inh_shadow_clone', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
    }),
    rng: api.createRngStreamsV4(46032),
    enemies: [mkDummyEnemyV46()],
  });
  near(wCloneInh.hero.shadowCloneSplashTakenMultV46, 0.85, '6c_inh_shadow_clone must grant 15% splash reduction');

  // 3) exp_2_2C: Q hitting full-brand & full-charge target shortens T CD by 18F, capped at 3/wave
  const wExp2 = api.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2C', {
      primaryPoints: { P: 12, Q: 12, T: 6, U: 0 },
      secondary: { kind: 'class_expertise', keystoneAdaptationId: 'exp_2_2C', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 0, k: 5 },
    }),
    rng: api.createRngStreamsV4(46033),
    enemies: [mkDummyEnemyV46()],
  });
  wExp2.cooldownEndFrames['2c_malediction_transfer'] = 200;
  wExp2.enemies[0].hexBrandsV46 = [{ kind: 'breach', endFrame: 150, charge: 1.0, stripRes: 15, atkRed: 0, dotVuln: 0, elemEnchantMult: 1 }];
  for (let f = 0; f < 16; f++) {
    api.stepFrameV4(wExp2, { emitStageProjection: false, choose: (r) => (f === 0 && r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  }
  assert.equal(wExp2.cooldownEndFrames['2c_malediction_transfer'], 182, 'exp_2_2C must shorten T CD by 18F on full-brand Q hit');

  // 4) exp_5_5C: bounded armor bonus on Q when auraCount >= 2 + extends T◆10 maxRes window to 150F (not when T < 10)
  const mkExp5 = (hardT) =>
    api.createInitialBattleWorldV4({
      build: mkBuildV46('c5_paladin', '5C', {
        primaryPoints: { P: 10, Q: 12, T: hardT, U: 8 },
        secondary: { kind: 'class_expertise', keystoneAdaptationId: 'exp_5_5C', transmutationChannels: [] },
        secondaryPoints: { r: 5, t: 0, inh: 0, k: 5 },
      }),
      rng: api.createRngStreamsV4(46034),
      enemies: [mkDummyEnemyV46()],
    });
  const wExp5T4 = mkExp5(4);
  api.stepFrameV4(wExp5T4, { emitStageProjection: false, choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(wExp5T4.hero.temp5CMaxResEndFrameV46 ?? 0, 0, 'exp_5_5C must NOT grant T◆10 early when hard.T < 10');
  const wExp5T10 = mkExp5(10);
  api.stepFrameV4(wExp5T10, { emitStageProjection: false, choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(wExp5T10.hero.temp5CMaxResEndFrameV46 - wExp5T10.frame, 150, 'exp_5_5C must extend T◆10 window to 150F');
  verifyExp66CAndAutoTacticsV46(api, GameClass);
}

function verifyExp66CAndAutoTacticsV46(api, GameClass) {
  // 5) exp_6_6C: every 3rd hero P root hit deals 0.75x pre-mit direct once and adds +1 extra Death Mark (3 P hits -> 4 marks)
  const wExp6 = api.createInitialBattleWorldV4({
    build: mkBuildV46('c6_assassin', '6C', {
      primaryPoints: { P: 12, Q: 10, T: 4, U: 8 },
      secondary: { kind: 'class_expertise', keystoneAdaptationId: 'exp_6_6C', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 0, k: 5 },
    }),
    rng: api.createRngStreamsV4(46035),
    enemies: [mkDummyEnemyV46()],
  });
  wExp6.hero.shadowClonesV46 = { count: 2, endFrame: 250 };
  let exp6ProcEvents = 0;
  for (let f = 0; f < 40 && (wExp6.enemies[0].deathMarkStacks ?? 0) < 4; f++) {
    const res = api.stepFrameV4(wExp6, { emitStageProjection: true, choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
    exp6ProcEvents += (res.stage?.events ?? []).filter((ev) => ev.detail === 'keystone_exp_6_6C').length;
  }
  assert.equal(exp6ProcEvents, 1, 'exp_6_6C must trigger once on 3rd P root hit');
  assert.equal(wExp6.enemies[0].deathMarkStacks, 4, '3 P hits with exp_6_6C must accumulate 3 + 1 = 4 Death Marks (not doubled by 2 clones)');

  // 6) Full autonomous auto-tactics loop across all 6 new branches (2C/5C/6C x L/R) + Game singleton check
  assert.ok(GameClass && typeof GameClass === 'object', 'Game host singleton must load cleanly');
  for (const [cId, mId] of [['c2_necromancer', '2C'], ['c5_paladin', '5C'], ['c6_assassin', '6C']]) {
    for (const br of ['L', 'R']) {
      const kit = api.provisionDeterministicNormalKitV4(mId, 5);
      const wAuto = api.createInitialBattleWorldV4({
        build: mkBuildV46(cId, mId, { branchChoice: br, primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } }),
        rng: api.createRngStreamsV4(46039),
        weaponMainPhys: kit.weaponMainPhys,
        weaponOffPhys: kit.weaponOffPhys,
        equippedShieldPhys: kit.equippedShieldPhys,
        equippedBootPhys: kit.equippedBootPhys,
        enemies: [mkDummyEnemyV46(`auto_${mId}_${br}`, 500000, 2.0, true)],
      });
      for (let f = 0; f < 180; f++) api.stepFrameV4(wAuto, { emitStageProjection: false });
      const dealt = 500000 - wAuto.enemies[0].life;
      assert.ok(Number.isFinite(dealt) && dealt > 1500, `Autonomous auto-tactics for ${mId}-${br} must deal steady damage (got ${dealt})`);
      assert.ok(wAuto.hero.life > 0, `Autonomous auto-tactics for ${mId}-${br} must survive`);
    }
  }
}
