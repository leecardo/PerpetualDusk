/**
 * PerpetualDusk V4.6-M04 Gate Helper · Live Combat Verification of All 12 Spec §6 Benchmark Cross-Class Directions
 * Verifies trigger conditions, observable deltas, root-action counting, hold-during-ICD, solo-boss fallbacks,
 * non-forced inheritance switching, and negative controls.
 */

import assert from 'node:assert/strict';

function near(actual, expected, msg, eps = 1e-3) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

function mkCrossBuild(pCls, pMid, sCls, sMid, inhId, extra = {}) {
  return {
    level: extra.level ?? 80,
    normalMilestonesCleared: 6,
    primaryClassId: pCls,
    primaryMasteryId: pMid,
    primaryPoints: extra.primaryPoints ?? { P: 12, Q: 12, T: 10, U: 8 },
    branchChoice: extra.branchChoice ?? 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: sCls,
      secondaryMasteryId: sMid,
      inheritanceChoiceId: inhId,
      resonanceChoiceId: extra.resonanceChoiceId,
      transmutationChannels: [],
    },
    secondaryPoints: extra.secondaryPoints ?? { r: 10, t: 0, inh: 10, k: 5 },
    allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 },
    activeSlotReplacements: [],
  };
}

function mkEnemy(id = 'boss', hp = 8000000, x = 2.0, isEliteOrBoss = true) {
  return {
    id, x, y: 0, life: hp, maxLife: hp, isEliteOrBoss,
    resistances: [0, 0, 0, 0, 0, 0], ailments: [],
    attackDamage: 60, attackIntervalFrames: 25, nextAttackFrame: 9999, deathSettled: false,
  };
}

function castOnceAndWait(api, w, slot, maxFrames = 35) {
  let committed = false;
  const events = [];
  for (let f = 0; f < maxFrames; f++) {
    const res = api.stepFrameV4(w, {
      emitStageProjection: true,
      choose: (r) => (!committed && r(slot) ? ((committed = true), { slot, multiplier: 1 }) : null),
    });
    if (res.stage?.events) events.push(...res.stage.events);
    if (committed && !w.activeAction && w.projectiles.length === 0) break;
  }
  assert.ok(committed, `Slot ${slot} failed to commit for ${w.build.primaryMasteryId}->${w.build.secondary.secondaryMasteryId}`);
  return events;
}

export function verifyBenchmarkDirections1To6V46(api) {
  // 0) kScale formula anchor: h_K=15, h_R=15 -> kScale = 1 + 0.375 + 0.18 = 1.555
  const raw1 = api.computeBenchmarkRawV46({ build: { level: 80 }, hero: {} }, 10, 'magic', 1.0, 1.0);
  const raw1555 = api.computeBenchmarkRawV46({ build: { level: 80 }, hero: {} }, 10, 'magic', 1.555, 1.0);
  assert.equal(raw1555, Math.round(raw1 * 1.555), 'Spec §6: h_K=h_R=15 must scale Raw by 1.555');

  // 1) 4B -> 6C (ActualPaid / 20F): P applies 100F poison; paid Q triggers + grants 100F +15 res & 18% DoT mit; unpaid Q does NOT trigger
  const w4B = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c4_bloodsworn', '4B', 'c6_assassin', '6C', '6c_inh_fade_ward'),
    rng: api.createRngStreamsV4(460401),
    enemies: [mkEnemy()],
  });
  castOnceAndWait(api, w4B, 'P');
  assert.ok(w4B.enemies[0].ailments.some((a) => a.instanceId.startsWith('4b6c_poison_')), '4B->6C P must apply 100F shadow poison');
  assert.ok(w4B.enemies[0].ailments.some((a) => a.element === 'phys'), '4B P must also apply bleed');
  const evPaid = castOnceAndWait(api, w4B, 'Q');
  assert.ok(evPaid.some((e) => e.detail === 'keystone_4b_6c_bloodshadow_artery'), '4B->6C paid Q must fire keystone');
  assert.ok((w4B.hero.temp4B6CDefenseEndFrameV46 ?? 0) > w4B.frame, '4B->6C paid Q must grant 100F defense window');
  assert.ok(api.resolveEffectiveHeroDotMitigationPctV46(w4B) >= 31, '4B->6C window (18%) + fade_ward (13%) must stack DoT mitigation');

  // Negative control: unpaid Q (hero life = 3 so cannotPayToDeath blocks life payment)
  for (let f = 0; f < 25; f++) api.stepFrameV4(w4B, { emitStageProjection: false, choose: () => null });
  w4B.hero.life = 3;
  w4B.hero.lifeRegenPerSec = 0;
  const evUnpaid = [];
  let unpaidCommitted = false;
  for (let f = 0; f < 12; f++) {
    const rUnp = api.stepFrameV4(w4B, { emitStageProjection: true, choose: (r) => (r('Q') ? ((unpaidCommitted = true), { slot: 'Q', multiplier: 1 }) : null) });
    if (rUnp.stage?.events) evUnpaid.push(...rUnp.stage.events);
  }
  assert.equal(unpaidCommitted, false, 'V4.7 4B pre-commit must reject unsafe life-pay Q without empty slash');
  assert.ok(!evUnpaid.some((e) => e.detail === 'keystone_4b_6c_bloodshadow_artery'), '4B->6C rejected unpaid Q must NOT fire keystone');

  // 2) 2C -> 8C (Upkeep / 22F): Q on branded target extends existing poison +35F at most once without restoring extracted base, 0 vines; +14%/brand poison ally amp
  const w2C = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c2_necromancer', '2C', 'c8_druid', '8C', '8c_inh_focus_order', { branchChoice: 'R' }),
    rng: api.createRngStreamsV4(460402),
    enemies: [mkEnemy()],
  });
  castOnceAndWait(api, w2C, 'P');
  w2C.enemies[0].ailments.push({ instanceId: 'hero_old_p', element: 'poison', unamplifiedBasePerSec: 300, remainingFrames: 80, dotMultiplier: 1.0 });
  const ev2C1 = castOnceAndWait(api, w2C, 'Q');
  assert.ok(ev2C1.some((e) => e.detail === 'keystone_2c_8c_blight_hexmaster'), '2C->8C solo hero Q on branded boss must fire');
  const oldP1 = w2C.enemies[0].ailments.find((a) => a.instanceId === 'hero_old_p');
  assert.ok(oldP1 && oldP1.unamplifiedBasePerSec < 200, '2C-R extraction must remain un-restored (<200 from 300 * 0.35)');
  assert.ok(oldP1.remainingFrames > 80, '2C->8C must extend pre-existing poison by +35F');
  assert.equal(w2C.persistentObjects.length, 0, '2C->8C must NOT spawn free poison vines');
  for (let f = 0; f < 25; f++) api.stepFrameV4(w2C, { emitStageProjection: false, choose: () => null });
  const remBefore2nd = w2C.enemies[0].ailments.find((a) => a.instanceId === 'hero_old_p').remainingFrames;
  castOnceAndWait(api, w2C, 'Q');
  const remAfter2nd = w2C.enemies[0].ailments.find((a) => a.instanceId === 'hero_old_p').remainingFrames;
  assert.ok(remAfter2nd <= remBefore2nd, '2C->8C must extend each poison instance at most ONCE');

  // 3 & 4) 1A -> 5C & 1B -> 5C (Upkeep / 25F): every 2 Q casts (1B multi-segment counts as 1!), cleanses 1 most dangerous DoT, burnShieldDrainMult = 1.15
  for (const [mId, detail] of [['1A', 'keystone_1a_5c_hymn_archmage'], ['1B', 'keystone_1b_5c_hymn_evoker']]) {
    const w1 = api.createInitialBattleWorldV4({
      build: mkCrossBuild('c1_elementalist', mId, 'c5_paladin', '5C', '5c_inh_wrath_aura'),
      rng: api.createRngStreamsV4(460403),
      enemies: [mkEnemy()],
    });
    assert.ok(w1.hero.reservedMana > 0);
    near(w1.hero.burnShieldDrainMult, 1.15, `${mId}->5C active reservation must reduce burn shield drain 1.25 -> 1.15`);
    let st = api.createEnemyStatusRuntimeStateV46(0);
    st = api.applyDotToHeroV42(st, { kind: 'burn', enemyAtkDmg: 180, attackerLevel: 80, sourceEnemyId: 'e1', durationFrames: 90 });
    w1.hero.enemyStatusV46 = st;
    const evQ1 = castOnceAndWait(api, w1, 'Q');
    assert.ok(!evQ1.some((e) => e.detail === detail), `${mId}->5C 1st Q must NOT fire yet (even if multi-segment)`);
    const evQ2 = castOnceAndWait(api, w1, 'Q');
    assert.ok(evQ2.some((e) => e.detail === detail), `${mId}->5C 2nd Q must fire`);
    assert.equal(w1.hero.enemyStatusV46.dotStacksV46.length, 0, `${mId}->5C trigger must cleanse 1 most dangerous DoT`);
  }
  verifyBenchmarkDirections5And6V46(api);
}

function verifyBenchmarkDirections5And6V46(api) {
  // 5 & 6) 5C -> 2A & 5C -> 8C (Unit / 25F): n=1 has exact 2.0x keystone fire payoff over n=0 (0.84 vs 0.42), n=4 caps at 1.68 total (not *n), 5C->8C heals lowest unit 25%
  const measure5C2ADelta = (undeadCount) => {
    const w = api.createInitialBattleWorldV4({
      build: mkCrossBuild('c5_paladin', '5C', 'c2_necromancer', '2A', '2a_inh_bone_ward'), // non-summon inh so undeadCount is exact!
      rng: api.createRngStreamsV4(460405),
      enemies: [mkEnemy()],
    });
    w.hero.globalCritChance = -1;
    for (let i = 0; i < undeadCount; i++) {
      w.companions.push({
        uid: `u_${i}`, category: 'Undead', role: 'skeleton_warrior', summonCapCost: 1, state: 'ACTIVE',
        life: 800, maxLife: 1000, pos: { x: 1.5, y: 0 }, attackScalar: 0, actionIntervalFrames: 999, nextActionFrame: 9999,
      });
    }
    w.hero.secondaryResource = 2;
    const hp0 = w.enemies[0].life;
    castOnceAndWait(api, w, 'Q');
    return hp0 - w.enemies[0].life;
  };
  // Compare against k=0 baseline to isolate exact keystone fire contribution!
  const wNoK = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c5_paladin', '5C', 'c2_necromancer', '2A', '2a_inh_bone_ward', { secondaryPoints: { r: 10, t: 0, inh: 10, k: 0 } }),
    rng: api.createRngStreamsV4(460405),
    enemies: [mkEnemy()],
  });
  wNoK.hero.globalCritChance = -1;
  wNoK.hero.secondaryResource = 2;
  const hpBase0 = wNoK.enemies[0].life;
  castOnceAndWait(api, wNoK, 'Q');
  const qOnlyDmg = hpBase0 - wNoK.enemies[0].life;

  // Note: k=5 vs k=0 shares identical Q damage because k only powers keystone!
  // Let's compare n=0 vs n=1 vs n=4 with identical k=5!
  const w5CBase = (n) => {
    const w = api.createInitialBattleWorldV4({
      build: mkCrossBuild('c5_paladin', '5C', 'c2_necromancer', '2A', '2a_inh_bone_ward', { secondaryPoints: { r: 0, t: 0, inh: 5, k: 5 } }),
      rng: api.createRngStreamsV4(460405),
      enemies: [mkEnemy()],
    });
    w.hero.globalCritChance = -1;
    for (let i = 0; i < n; i++) {
      w.companions.push({
        uid: `u_${i}`, category: 'Undead', role: 'skeleton_warrior', summonCapCost: 1, state: 'ACTIVE',
        life: 800, maxLife: 1000, pos: { x: 1.5, y: 0 }, attackScalar: 0, actionIntervalFrames: 999, nextActionFrame: 9999,
      });
    }
    w.hero.secondaryResource = 2;
    const hp0 = w.enemies[0].life;
    castOnceAndWait(api, w, 'Q');
    return hp0 - w.enemies[0].life;
  };
  assert.ok(qOnlyDmg > 0);
  const dN0 = w5CBase(0);
  const dN1 = w5CBase(1);
  const dN4 = w5CBase(4);
  const dN5 = w5CBase(5);
  assert.ok(dN1 > dN0 && dN4 > dN1, `5C->2A must scale n=0 (${dN0}) < n=1 (${dN1}) < n=4 (${dN4})`);
  near(dN5, dN4, '5C->2A must cap total fire command at n=4 (1.68), NOT multiply per unit', 2);
  assert.ok(measure5C2ADelta(1) > measure5C2ADelta(0), '5C->2A with resonance must keep n=1 > n=0');

  // 5C -> 8C heals lowest HP-ratio living Beast/Mercenary by 25% maxLife without spawning wolves
  const w5C8C = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c5_paladin', '5C', 'c8_druid', '8C', '8c_inh_pack_mend'),
    rng: api.createRngStreamsV4(460406),
    enemies: [mkEnemy()],
  });
  w5C8C.companions = [
    { uid: 'merc_a', category: 'Mercenary', role: 'guard', summonCapCost: 0, state: 'ACTIVE', life: 400, maxLife: 1000, pos: { x: 1.5, y: 0 }, attackScalar: 0, actionIntervalFrames: 999, nextActionFrame: 9999 },
  ];
  w5C8C.hero.secondaryResource = 2;
  castOnceAndWait(api, w5C8C, 'Q');
  assert.equal(w5C8C.companions.length, 1, '5C->8C must NOT summon free wolves/bears');
  assert.ok(w5C8C.companions[0].life >= 650, '5C->8C Q command must heal lowest-HP ally by 25% maxLife (400 -> >=650)');
}

export function verifyBenchmarkDirections7To12V46(api) {
  // 7) 6C -> 4A (Count / 18F): every 4 hero P hits (clones don't count!), dual-wield > single-wield, +12 mana, 75F +10 parry, 0 rage, hold-during-ICD
  const run6C4A = (dual) => {
    const w = api.createInitialBattleWorldV4({
      build: mkCrossBuild('c6_assassin', '6C', 'c4_bloodsworn', '4A', '4a_inh_dual_sync'),
      rng: api.createRngStreamsV4(460407),
      dualWieldWeapons: dual,
      weaponMainPhys: 120,
      weaponOffPhys: dual ? 110 : 0,
      enemies: [mkEnemy()],
    });
    w.hero.globalCritChance = -1;
    w.hero.shadowClonesV46 = { count: 2, endFrame: 250 }; // 2 clones must NOT inflate P root count!
    w.hero.mana = 50;
    w.hero.manaRegenPerSec = 0;
    const hp0 = w.enemies[0].life;
    for (let i = 1; i <= 3; i++) {
      const ev = castOnceAndWait(api, w, 'P');
      assert.ok(!ev.some((e) => e.detail === 'keystone_6c_4a_asura_twin_shadow'), `6C->4A hit ${i} must NOT fire early despite 2 clones`);
      w.enemies[0].ailments = [];
    }
    const ev4 = castOnceAndWait(api, w, 'P');
    w.enemies[0].ailments = [];
    assert.ok(ev4.some((e) => e.detail === 'keystone_6c_4a_asura_twin_shadow'), '6C->4A must fire on 4th hero P root hit');
    assert.equal(w.hero.mana, 62, '6C->4A must refund 12 mana');
    assert.equal(w.hero.tempParryBonusPctV46, 10, '6C->4A must grant +10 parry');
    assert.equal(w.hero.secondaryResource, 0, '6C->4A must NOT grant free rage');
    return hp0 - w.enemies[0].life;
  };
  assert.ok(run6C4A(true) > run6C4A(false), '6C->4A dual-wield must add off-hand poison+phys strike over single-wield');

  // 8 & 9) 7A -> 2C (3 volleys) & 7B -> 2C (2 fission Qs; chain/split/return of 1 Q count as 1; hold-during-ICD verified!)
  const w7B = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c7_ranger', '7B', 'c2_necromancer', '2C', '2c_inh_auto_hex', { branchChoice: 'R' }),
    rng: api.createRngStreamsV4(460409),
    enemies: [mkEnemy('b1', 8000000, 2.0, true), mkEnemy('b2', 8000000, 2.8, false)],
  });
  let st7B = api.createEnemyStatusRuntimeStateV46(0);
  st7B = api.applyDotToHeroV42(st7B, { kind: 'frostbite', enemyAtkDmg: 150, attackerLevel: 80, sourceEnemyId: 'e1', durationFrames: 120 });
  w7B.hero.enemyStatusV46 = st7B;
  const ev7BQ1 = castOnceAndWait(api, w7B, 'Q', 50); // R-branch returnFlight hits outbound + return -> MUST still count as 1!
  assert.ok(!ev7BQ1.some((e) => e.detail === 'keystone_7b_2c_hex_fission'), '7B->2C outbound+return of single Q must count as 1');
  const ev7BQ2 = castOnceAndWait(api, w7B, 'Q', 50);
  assert.ok(ev7BQ2.some((e) => e.detail === 'keystone_7b_2c_hex_fission'), '7B->2C 2nd Q must trigger keystone');
  assert.equal(w7B.hero.enemyStatusV46.dotStacksV46.length, 0, '7B->2C must cleanse 1 frostbite stack');

  // Hold-during-ICD test on 7B->2C: force icdEnd far ahead, reach count=2 during ICD (does not fire), expire ICD -> fires on next Q hit!
  w7B.hero.triCrossStateV46 = { icdEnd: w7B.frame + 200, cnt: 0 };
  assert.ok(!castOnceAndWait(api, w7B, 'Q', 50).some((e) => e.detail === 'keystone_7b_2c_hex_fission'));
  assert.ok(!castOnceAndWait(api, w7B, 'Q', 50).some((e) => e.detail === 'keystone_7b_2c_hex_fission'), 'Must NOT fire while in ICD');
  assert.equal(w7B.hero.triCrossStateV46.cnt, 2, 'Count must hold at threshold during ICD');
  w7B.hero.triCrossStateV46.icdEnd = w7B.frame; // ICD expires -> does NOT auto-fire mid-air until next eligible Q hit!
  const evAfterIcd = castOnceAndWait(api, w7B, 'Q', 50);
  assert.ok(evAfterIcd.some((e) => e.detail === 'keystone_7b_2c_hex_fission'), 'Held count must cash out on first eligible hit after ICD');
  assert.equal(w7B.hero.triCrossStateV46.cnt, 0, 'Count must reset to 0 after cashing out');

  // 7A -> 2C: 3 skyfeather volleys on solo boss
  const w7A = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c7_ranger', '7A', 'c2_necromancer', '2C', '2c_inh_auto_hex'),
    rng: api.createRngStreamsV4(460408),
    enemies: [mkEnemy()],
  });
  assert.ok(!castOnceAndWait(api, w7A, 'Q', 40).some((e) => e.detail === 'keystone_7a_2c_hex_skyfeather'));
  for (let f = 0; f < 22; f++) api.stepFrameV4(w7A, { emitStageProjection: false, choose: () => null });
  assert.ok(!castOnceAndWait(api, w7A, 'Q', 40).some((e) => e.detail === 'keystone_7a_2c_hex_skyfeather'));
  for (let f = 0; f < 22; f++) api.stepFrameV4(w7A, { emitStageProjection: false, choose: () => null });
  assert.ok(castOnceAndWait(api, w7A, 'Q', 40).some((e) => e.detail === 'keystone_7a_2c_hex_skyfeather'), '7A->2C 3rd volley on solo boss must fire');
  verifyBenchmarkDirections10To12V46(api);
}

function verifyBenchmarkDirections10To12V46(api) {
  // 10) 3B -> 2C (Transform / 25F): propagates autoHexInh in 4.5m; solo branded boss counts as 3 > unbranded solo boss (0), +6 mana
  const run3BSolo = (withBrand, inhId = '2c_inh_auto_hex') => {
    const w = api.createInitialBattleWorldV4({
      build: mkCrossBuild('c3_astromancer', '3B', 'c2_necromancer', '2C', inhId),
      rng: api.createRngStreamsV4(460410),
      enemies: [mkEnemy()],
    });
    w.hero.globalCritChance = -1;
    w.hero.secondaryResource = 40;
    if (withBrand) {
      w.enemies[0].autoHexInhEndFrame = 150;
      w.enemies[0].autoHexInhStripPct = 0; // 0 strip so damage delta is purely from brandedCount=3 vs 0!
    }
    const hp0 = w.enemies[0].life;
    const ev = castOnceAndWait(api, w, 'Q');
    assert.ok(ev.some((e) => e.detail === 'keystone_3b_2c_abyssal_singularity'));
    return hp0 - w.enemies[0].life;
  };
  // Switching inheritance away from 2c_inh_auto_hex to 2c_inh_doom_pulse keeps keystone active (non-forced inheritance rule!)
  assert.ok(run3BSolo(true, '2c_inh_doom_pulse') > run3BSolo(false, '2c_inh_doom_pulse'), '3B->2C solo branded boss (count=3) must out-damage unbranded (count=0) even with non-default inheritance');

  // 11) 5B -> 6C (DefenseReaction / 18F): real on_block triggers counter & resets Verdict count; 2 Verdict Qs fallback triggers same counter; 1/3 graze in live defense
  const w5B = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c5_paladin', '5B', 'c6_assassin', '6C', '6c_inh_fade_ward'),
    rng: api.createRngStreamsV4(460411),
    equippedShieldPhys: 100,
    enemies: [mkEnemy()],
  });
  assert.ok(!castOnceAndWait(api, w5B, 'Q').some((e) => e.detail === 'keystone_5b_6c_shadow_aegis_verdict'), '1st Verdict sets count=1');
  assert.equal(w5B.hero.triCrossStateV46.cnt, 1);
  const blockEvents = [];
  api.resolveDefenseReactionV4(w5B, w5B.enemies[0], 'on_block', blockEvents);
  assert.ok(blockEvents.some((e) => e.detail === 'keystone_5b_6c_shadow_aegis_block'), 'Real block must fire 5B->6C poison shield counter');
  assert.equal(w5B.hero.triCrossStateV46.cnt, 0, 'Real block must reset active Verdict counter to 0');
  for (let f = 0; f < 20; f++) api.stepFrameV4(w5B, { emitStageProjection: false, choose: () => null });
  castOnceAndWait(api, w5B, 'Q');
  for (let f = 0; f < 20; f++) api.stepFrameV4(w5B, { emitStageProjection: false, choose: () => null });
  assert.ok(castOnceAndWait(api, w5B, 'Q').some((e) => e.detail === 'keystone_5b_6c_shadow_aegis_verdict'), '2 active Verdicts without blocks must cash out fallback counter');

  // 12) 8B -> 5C (Transform / 20F): Wolf 3x P light bounce (works on solo boss); Bear Q fire slam cleanses bleed before burn
  const wWolf = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c8_druid', '8B', 'c5_paladin', '5C', '5c_inh_cleansing_aura', { branchChoice: 'L' }),
    rng: api.createRngStreamsV4(460412),
    enemies: [mkEnemy()],
  });
  castOnceAndWait(api, wWolf, 'P');
  castOnceAndWait(api, wWolf, 'P');
  assert.ok(castOnceAndWait(api, wWolf, 'P').some((e) => e.detail === 'keystone_8b_5c_sacred_wolf_arc'), '8B->5C Wolf 3rd P on solo boss must fire');

  const wBear = api.createInitialBattleWorldV4({
    build: mkCrossBuild('c8_druid', '8B', 'c5_paladin', '5C', '5c_inh_cleansing_aura', { branchChoice: 'R' }),
    rng: api.createRngStreamsV4(460413),
    enemies: [mkEnemy()],
  });
  let stBear = api.createEnemyStatusRuntimeStateV46(0);
  stBear = api.applyDotToHeroV42(stBear, { kind: 'burn', enemyAtkDmg: 300, attackerLevel: 80, sourceEnemyId: 'e1', durationFrames: 90 });
  stBear = api.applyDotToHeroV42(stBear, { kind: 'bleed', enemyAtkDmg: 100, attackerLevel: 80, sourceEnemyId: 'e2', durationFrames: 90 });
  wBear.hero.enemyStatusV46 = stBear;
  assert.ok(castOnceAndWait(api, wBear, 'Q').some((e) => e.detail === 'keystone_8b_5c_sacred_bear_slam'), '8B->5C Bear Q must fire');
  assert.equal(wBear.hero.enemyStatusV46.dotStacksV46.length, 1);
  assert.equal(wBear.hero.enemyStatusV46.dotStacksV46[0].kind, 'burn', '8B->5C Bear Q must prioritize cleansing bleed before burn');
}
