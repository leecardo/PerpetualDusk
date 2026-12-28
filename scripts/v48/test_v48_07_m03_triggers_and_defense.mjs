#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M03 Deterministic Gate 07: BUG-01..04, 9 TriggerV48 Effects (EX-01..12), Persistent Dual-Gate & Projection
 * Covers T01 (position/mapping), T02, T03, T14, and T20 core settlement parity (relative error <= 1e-6).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

function assertNear(actual, expected, relTol = 1e-6, msg = '') {
  const diff = Math.abs(actual - expected);
  const scale = Math.max(1, Math.abs(expected));
  assert.ok(diff <= scale * relTol, `${msg} expected=${expected}, actual=${actual}, diff=${diff}`);
}

function mkBuild(primaryClassId, primaryMasteryId, branchChoice = 'L', level = 60) {
  return {
    level, normalMilestonesCleared: 5, primaryClassId, primaryMasteryId,
    primaryPoints: { P: 15, Q: 12, T: 6, U: 6 }, branchChoice,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 },
    activeSlotReplacements: [],
  };
}

function mkEnemy(id, x = 2.2, y = 0, life = 50000, res = [0, 0, 0, 0, 0, 0], extra = {}) {
  return { id, x, y, life, maxLife: life, resistances: res, ailments: [], deathSettled: false, ...extra };
}

function mkWorld(m, primaryClassId, primaryMasteryId, enemies = [mkEnemy('e1')], seed = 7) {
  const w = m.createInitialBattleWorldV4({ build: mkBuild(primaryClassId, primaryMasteryId), rng: m.createRngStreamsV4(seed), enemies });
  w.hero.maxLife = 2000; w.hero.life = 2000; w.hero.maxMana = 500; w.hero.mana = 500;
  w.hero.globalIncByElement = [0, 0, 0, 0, 0, 0];
  w.hero.sourcePenetration = [0, 0, 0, 0, 0, 0];
  w.hero.sunderAuthorized = [false, false, false, false, false, false];
  return w;
}

function verifyBug01PositionAndAssetMapping(m) {
  const sb = m.RealStageBridge;
  assert.equal(sb.isHeroMeleeVanguard('shadow_assassin', { doctrine: 'A' }), false);
  assert.equal(sb.isHeroMeleeVanguard('shadow_assassin', { doctrine: 'B' }), true);
  assert.equal(sb.isHeroMeleeVanguard('shadow_assassin', { doctrine: 'C' }), true);
  assertNear(sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'C' }), 5.82, 1e-9, '6C vanguard base X');
  assertNear(sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'A' }), 2.05, 1e-9, '6A ranged base X');

  const fullBank = { necromancer_hex_2c: 1, necrotic_artifice: 1, crusader_hymn_5c: 1, holy_crusader: 1, assassin_shadow_6c: 1, assassin_martial_6b: 1, shadow_assassin: 1, sum_shadow_clone: 1 };
  const mockFull = { nanoBananaRaw: { fc8_units: fullBank, hd2d_units: fullBank } };
  const mockNoV48 = { nanoBananaRaw: { fc8_units: { necrotic_artifice: 1, holy_crusader: 1, assassin_martial_6b: 1, shadow_assassin: 1 }, hd2d_units: { necrotic_artifice: 1, holy_crusader: 1, assassin_martial_6b: 1, shadow_assassin: 1 } } };
  for (const is8Bit of [false, true]) {
    assert.equal(sb.resolveUnitAssetKey.call(mockFull, { kind: 'sorc', mastery: 'necrotic_artifice', doctrine: 'C' }, is8Bit), 'necromancer_hex_2c');
    assert.equal(sb.resolveUnitAssetKey.call(mockFull, { kind: 'sorc', mastery: 'holy_crusader', doctrine: 'C' }, is8Bit), 'crusader_hymn_5c');
    assert.equal(sb.resolveUnitAssetKey.call(mockFull, { kind: 'sorc', mastery: 'shadow_assassin', doctrine: 'C' }, is8Bit), 'assassin_shadow_6c');
    assert.equal(sb.resolveUnitAssetKey.call(mockFull, { summonKey: 'sum_shadow_clone' }, is8Bit), 'sum_shadow_clone');
    assert.equal(sb.resolveUnitAssetKey.call(mockNoV48, { kind: 'sorc', mastery: 'necrotic_artifice', doctrine: 'C' }, is8Bit), 'necrotic_artifice');
    assert.equal(sb.resolveUnitAssetKey.call(mockNoV48, { kind: 'sorc', mastery: 'holy_crusader', doctrine: 'C' }, is8Bit), 'holy_crusader');
    assert.equal(sb.resolveUnitAssetKey.call(mockNoV48, { kind: 'sorc', mastery: 'shadow_assassin', doctrine: 'C' }, is8Bit), 'assassin_martial_6b');
    assert.equal(sb.resolveUnitAssetKey.call(mockNoV48, { summonKey: 'sum_shadow_clone' }, is8Bit), 'assassin_martial_6b');
  }

  // 0 ghost clones when inactive; exact 1..2 active clones with distinct instance IDs
  const w6C = mkWorld(m, 'c6_assassin', '6C');
  assert.equal(m.activeStageUnits(w6C).filter(u => u.summonKey === 'sum_shadow_clone').length, 0);
  m.stepFrameV4(w6C, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  const clonesL = m.activeStageUnits(w6C).filter(u => u.summonKey === 'sum_shadow_clone');
  assert.equal(clonesL.length, 2);
  assert.notEqual(clonesL[0].id, clonesL[1].id);
  const w6CR = mkWorld(m, 'c6_assassin', '6C');
  w6CR.build = { ...w6CR.build, branchChoice: 'R' };
  m.stepFrameV4(w6CR, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  assert.equal(m.activeStageUnits(w6CR).filter(u => u.summonKey === 'sum_shadow_clone').length, 1);
  w6C.frame = w6C.hero.shadowClonesV46.endFrame;
  m.stepFrameV4(w6C, { choose: () => null });
  assert.equal(m.activeStageUnits(w6C).filter(u => u.summonKey === 'sum_shadow_clone').length, 0);
}

function verifyBug02AndEx01ToEx05(m) {
  // BUG-02: Inheritance (0.65 scaling, maxDepth=2) vs Equipment (k=0.85, maxDepth=1) + Read-only projection invariance
  const wGear = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('e1', 3.0, 0, 10000), mkEnemy('e2', 5.0, 0, 10000), mkEnemy('e3', 7.0, 0, 10000)]);
  // B = 200 on 'S': level 1 -> spellBase = 24, spellAddedFlat[3] = 176 => B = 200
  wGear.build = { ...wGear.build, level: 1 };
  wGear.hero.spellAddedFlat = [0, 0, 0, 176, 0, 0];
  wGear.hero.globalIncByElement = [0, 0, 0, 2.0, 0, 0];
  wGear.triggers = [{
    triggerId: 'hero:equip:mh:p0:proc_arc_bolt', effectId: 'proc_arc_bolt', ownerId: 'hero', sourceSlotOrder: 1,
    hook: 'on_effective_hit', allowedBases: ['W', 'S', 'B', 'K', 'C'], maxDepth: 1, personalIcdFrames: 12,
    independentManaCost: 0, baseChance: 1.0, damageScalar: 100, element: 'light',
  }];
  const seqBefore = wGear.nextEventSeq;
  const effects = { hits: [] };
  m.drainTriggerQueueV4(wGear, [{
    frame: 10, eventSeq: 1, rootId: 'r_ex01', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'S',
    tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'e1',
  }], effects);
  assert.equal(wGear.nextEventSeq, seqBefore, 'Read-only projection must NOT increment world.nextEventSeq');
  assertNear(10000 - wGear.enemies[0].life, 459, 1e-6, 'EX-01 hop 1');
  assertNear(10000 - wGear.enemies[1].life, 367.2, 1e-6, 'EX-01 hop 2');
  assertNear(10000 - wGear.enemies[2].life, 293.76, 1e-6, 'EX-01 hop 3');
  assert.equal(effects.hits.length, 3);
  assert.ok(effects.hits.every(h => h.sourceCategoryV48 === 'gear_proc' && h.effectIdV48 === 'proc_arc_bolt' && h.eventKeyV48?.includes(':p')));

  // EX-01 residual 1 HP truncation on target 1 preserves hop 2/3 pre-mit base
  const wRem = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('e1', 3.0, 0, 1), mkEnemy('e2', 5.0, 0, 10000)]);
  wRem.build = { ...wRem.build, level: 1 }; wRem.hero.spellAddedFlat = [0, 0, 0, 176, 0, 0]; wRem.hero.globalIncByElement = [0, 0, 0, 2.0, 0, 0];
  wRem.triggers = wGear.triggers;
  const remFx = { hits: [] };
  m.drainTriggerQueueV4(wRem, [{ frame: 30, eventSeq: 1, rootId: 'r_rem', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'e1' }], remFx);
  assertNear(remFx.hits[0].damage, 1, 1e-9, 'EX-01 1HP cap');
  assertNear(remFx.hits[1].damage, 367.2, 1e-6, 'EX-01 hop2 intact');

  // EX-02 Frost Nova + EX-11 neg res -100% cap & tie-distance entityId order
  const wFrost = mkWorld(m, 'c1_elementalist', '1A', [
    mkEnemy('e0', 4.0, 0, 5000, [0, 0, -85, 0, 0, 0], { chillProgress: 60 }),
    mkEnemy('enemy_12', 6.0, 0, 5000), mkEnemy('enemy_07', 2.0, 0, 5000),
    mkEnemy('e_ near1', 4.5, 0, 5000), mkEnemy('e_near2', 3.5, 0, 5000),
  ]);
  wFrost.build = { ...wFrost.build, level: 1 }; wFrost.hero.spellAddedFlat = [0, 0, 126, 0, 0, 0]; // B = 24+126 = 150
  wFrost.hero.globalIncByElement = [0, 0, 1.0, 0, 0, 0]; wFrost.hero.sourcePenetration = [0, 0, 25, 0, 0, 0];
  wFrost.triggers = [{ triggerId: 'hero:eq:p0:proc_frost_nova', effectId: 'proc_frost_nova', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_crit', allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 18, independentManaCost: 0, baseChance: 1.0, damageScalar: 120, element: 'cold' }];
  const frostFx = { hits: [] };
  m.drainTriggerQueueV4(wFrost, [{ frame: 10, eventSeq: 1, rootId: 'r_ex02', hook: 'on_crit', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'e0' }], frostFx);
  assert.equal(frostFx.hits.length, 4);
  assertNear(frostFx.hits[0].damage, 666, 1e-6, 'EX-02 & EX-11 -100% cap');
  assert.ok((wFrost.enemies[0].chilledUntil ?? 0) > 10, 'EX-02 chill threshold crossed');
  assert.equal(frostFx.hits[3].targetId, 'enemy_07', 'EX-11 tie-distance entityId order');

  // EX-03 Holy Pulse armor^0.65, missing-life heal truncation & weakest-ailment tie-break
  const wHoly = mkWorld(m, 'c5_paladin', '5B', [mkEnemy('e1', 3.5, 0, 5000)]);
  wHoly.hero.pos = { x: 2.0, y: 0 }; wHoly.hero.liveArmor = 4096; wHoly.hero.globalIncByElement = [0, 0, 0, 0, 0, 0.5];
  wHoly.hero.maxLife = 2000; wHoly.hero.life = 1980;
  wHoly.hero.cleansableAilmentsV48 = [{ instanceId: 'a2', remainingEffectiveDamage: 180 }, { instanceId: 'a1', remainingEffectiveDamage: 180 }];
  wHoly.triggers = [{ triggerId: 'hero:eq:p0:proc_holy_pulse', effectId: 'proc_holy_pulse', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_block', allowedBases: ['B', 'S'], maxDepth: 1, personalIcdFrames: 15, independentManaCost: 0, baseChance: 1.0, damageScalar: 110, element: 'magic' }];
  const holyFx = { hits: [] };
  m.resolveGearDefenseEventV41(wHoly, wHoly.enemies[0], 'on_block', holyFx);
  assertNear(5000 - wHoly.enemies[0].life, 236.144211, 1e-6, 'EX-03 armor^0.65');
  assertNear(wHoly.hero.life, 2000, 1e-9, 'EX-03 heal cap');
  assertNear(holyFx.vitalEventsV48[0].rawAmount, 20, 1e-9, 'EX-03 effective_heal');
  assert.deepEqual(wHoly.hero.cleansableAilmentsV48.map(a => a.instanceId), ['a2'], 'EX-03 cleansed a1 first');

  // EX-04 Thunder Sky Arc 4 hops, non-retroactive -12 light res & strict W-only gate
  const wSky = mkWorld(m, 'c4_bloodsworn', '4A', [1, 2, 3, 4].map(i => mkEnemy(`s${i}`, 1.5 + i, 0, 5000, [0, 0, 0, 20, 0, 0])));
  wSky.hero.pos = { x: 1.0, y: 0 }; wSky.hero.weaponMainPhys = 240; wSky.hero.globalIncByElement = [0, 0, 0, 1.5, 0, 0];
  wSky.triggers = [{ triggerId: 'hero:eq:p0:rw_thunder_sky_arc', effectId: 'rw_thunder_sky_arc', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit', allowedBases: ['W'], maxDepth: 1, personalIcdFrames: 12, independentManaCost: 0, baseChance: 1.0, damageScalar: 115, element: 'light' }];
  m.drainTriggerQueueV4(wSky, [{ frame: 10, eventSeq: 1, rootId: 'r_spell_ban', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 's1' }]);
  assert.equal(wSky.triggerBook.counters['hero:eq:p0:rw_thunder_sky_arc'], undefined, 'S carrier must have 0 opportunities on W-only rw_thunder_sky_arc');
  m.drainTriggerQueueV4(wSky, [{ frame: 10, eventSeq: 2, rootId: 'r_ex04', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'W', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 's1' }]);
  const expSky = [552.25, 353.44, 282.752, 226.2016];
  wSky.enemies.forEach((e, i) => {
    assertNear(5000 - e.life, expSky[i], 1e-6, `EX-04 hop ${i + 1}`);
    assert.equal(e.procLightResDebuffPtsV48, 12);
  });

  // EX-05 Frost Shield dual-hook dedup & non-stacking max refresh
  const wShield = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('e1', 3.0, 0, 5000)]);
  wShield.hero.maxMana = 600; wShield.hero.maxLife = 2500; wShield.hero.globalIncByElement = [0, 0, 2.0, 0, 0, 0];
  wShield.triggers = [{ triggerId: 'hero:eq:p0:uniq_c1_shield_frost', effectId: 'uniq_c1_shield_frost', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_shield_broken', hooks: ['on_shield_broken', 'on_block'], groupIcdId: 'grp_shield_frost', groupIcdFrames: 125, allowedBases: ['S', 'W', 'B'], maxDepth: 1, personalIcdFrames: 125, independentManaCost: 0, baseChance: 1.0, damageScalar: 120, element: 'cold' }];
  wShield.frame = 10;
  m.resolveGearDefenseEventV41(wShield, wShield.enemies[0], 'on_shield_broken');
  m.resolveGearDefenseEventV41(wShield, wShield.enemies[0], 'on_block');
  assertNear(5000 - wShield.enemies[0].life, 810, 1e-6, 'EX-05 hit once');
  assert.equal(wShield.hero.shield, 300);
  assert.equal(wShield.triggerBook.counters['hero:eq:p0:uniq_c1_shield_frost'].lossByCooldown, 1);
  wShield.hero.shield = 120; wShield.hero.frostShieldAmountV48 = 120; wShield.frame = 140;
  m.resolveGearDefenseEventV41(wShield, wShield.enemies[0], 'on_block');
  assert.equal(wShield.hero.shield, 300, 'EX-05 max(120,300)=300 non-stacking');
}

function verifyEx06ToEx12AndCatalysisKill(m) {
  // EX-06 Parry Riposte + zero-dealt bleed block + native 4A.T non-reentrant
  const wParry = mkWorld(m, 'c4_bloodsworn', '4A', [mkEnemy('ea', 3.0, 0, 5000, [0, 0, 0, 0, 0, 0]), mkEnemy('eb', 3.2, 0.2, 5000, [105, 0, 0, 0, 0, 0])]);
  wParry.hero.pos = { x: 1.0, y: 0 }; wParry.hero.weaponMainPhys = 200; wParry.hero.globalIncByElement = [1.0, 0, 0, 0, 0, 0];
  wParry.triggers = [{ triggerId: 'hero:eq:p0:proc_parry_riposte', effectId: 'proc_parry_riposte', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_parry', allowedBases: ['W', 'C'], maxDepth: 1, personalIcdFrames: 15, independentManaCost: 0, baseChance: 1.0, damageScalar: 130, element: 'phys' }];
  const evs = [];
  m.resolveDefenseReactionV4(wParry, wParry.enemies[0], 'on_parry', evs);
  assert.equal(wParry.enemies[0].ailments.length, 1, 'EX-06 enemy A got 1 bleed stack');
  assertNear(wParry.enemies[0].ailments[0].unamplifiedBasePerSec * 4, 240.5, 1e-6, 'EX-06 bleed total raw');
  assert.equal(wParry.enemies[1].ailments.length, 0, 'EX-06 immune enemy B got 0 bleed stacks');
  assert.equal(wParry.triggerBook.counters['hero:eq:p0:proc_parry_riposte'].theoreticalOpportunities, 1, 'Native 4A.T counter must NOT spawn extra proc opportunity');

  // EX-07 Dodge Shadow Dart: 8B claw C=180, single boss 1 dart only, maneuverCd 15->0, dodgeReadyFrame written
  const wDodge = mkWorld(m, 'c8_druid', '8B', [mkEnemy('boss', 4.0, 0, 10000)]);
  wDodge.hero.pos = { x: 2.0, y: 0 }; wDodge.hero.clawBodyOverride = 180; wDodge.hero.weaponMainPhys = 999;
  wDodge.hero.globalIncByElement = [0, 0, 0, 0, 1.2, 0]; wDodge.hero.dodgeChance = 0.35; wDodge.hero.moveSpeedPct = 40;
  wDodge.hero.tacticalManeuverCdFramesV48 = 15; wDodge.frame = 20;
  wDodge.triggers = [{ triggerId: 'hero:eq:p0:proc_dodge_shadow_dart', effectId: 'proc_dodge_shadow_dart', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_dodge', allowedBases: ['W', 'K', 'C'], maxDepth: 1, personalIcdFrames: 20, independentManaCost: 2, baseChance: 1.0, damageScalar: 110, element: 'poison' }];
  m.resolveDefenseReactionV4(wDodge, wDodge.enemies[0], 'on_dodge', []);
  assertNear(10000 - wDodge.enemies[0].life, 385.82, 1e-6, 'EX-07 single dart on 1 boss');
  assert.equal(wDodge.hero.tacticalManeuverCdFramesV48, 0, 'EX-07 maneuver cd clamped to 0');
  assert.equal(wDodge.hero.dodgeReadyFrame, 29, 'EX-07 dodgeReadyFrame 20 + 9F (m=40)');

  // EX-08 Kill Soul Feast 3-tier Ckill & last-enemy self-heal/mana without wave carryover
  for (const [tierProps, deadHp, expDmg] of [
    [{}, 9000, 504],
    [{ isElite: true }, 15000, 936],
    [{ isBoss: true }, 80000, 1656],
  ]) {
    const wk = mkWorld(m, 'c2_necromancer', '2C', [mkEnemy('dead', 3.0, 0, 1, [0, 0, 0, 0, 0, 0], { maxLife: deadHp, ...tierProps }), mkEnemy('nb', 4.5, 0, 5000)]);
    wk.hero.globalIncByElement = [0, 0, 0, 0, 0, 1.0]; wk.hero.life = 1800; wk.hero.maxLife = 2000; wk.hero.maxMana = 500; wk.hero.reservedMana = 150; wk.hero.mana = 200;
    wk.triggers = [{ triggerId: 'hero:eq:p0:proc_kill_soul_feast', effectId: 'proc_kill_soul_feast', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_kill', allowedBases: ['S', 'W'], maxDepth: 1, personalIcdFrames: 25, independentManaCost: 0, baseChance: 1.0, damageScalar: 120, element: 'magic' }];
    m.stepFrameV4(wk, { choose: () => ({ slot: 'P', multiplier: 100 }) });
    for (let f = 0; f < 20 && wk.enemies[0].life > 0; f++) m.stepFrameV4(wk, { choose: () => null });
    assertNear(5000 - wk.enemies[1].life, expDmg, 1e-6, `EX-08 Ckill ${deadHp}`);
    assert.ok(wk.hero.life > 1800 && wk.hero.mana > 200);
  }
  const wLast = mkWorld(m, 'c2_necromancer', '2C', [mkEnemy('last_boss', 3.0, 0, 0, [0, 0, 0, 0, 0, 0], { maxLife: 80000, isBoss: true })]);
  wLast.hero.life = 1800; wLast.hero.maxLife = 2000; wLast.hero.maxMana = 500; wLast.hero.reservedMana = 150; wLast.hero.mana = 200;
  wLast.triggers = [{ triggerId: 'hero:eq:p0:proc_kill_soul_feast', effectId: 'proc_kill_soul_feast', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_kill', allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 25, independentManaCost: 0, baseChance: 1.0, damageScalar: 120, element: 'magic' }];
  m.drainTriggerQueueV4(wLast, [{ frame: 10, eventSeq: 1, rootId: 'r_last', hook: 'on_kill', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'last_boss', killSnapshotV48: { deadId: 'last_boss', x: 3, y: 0, maxLife: 80000, tier: 'boss' } }]);
  assertNear(wLast.hero.life, 1880, 1e-9, 'EX-08 wave-end heal +80');
  assertNear(wLast.hero.mana, 221, 1e-9, 'EX-08 wave-end mana +21');

  // EX-09 Catalysis Spore Bloom tie=poison vs phys higher & +15F single-extend non-revival + EX-12 Gate 9 zero RNG advance
  for (const [incVec, expDmg] of [[[1.0, 0, 0, 0, 1.0, 0], 277.5], [[1.6, 0, 0, 0, 0.4, 0], 354]]) {
    const wc = mkWorld(m, 'c2_necromancer', '2B', [mkEnemy('c1', 3.0, 0, 5000)]);
    wc.hero.globalIncByElement = incVec;
    wc.enemies[0].ailments = [
      { instanceId: 'consumed', element: 'poison', unamplifiedBasePerSec: 50, remainingFrames: 0, dotMultiplier: 1 },
      { instanceId: 'active_p', element: 'poison', unamplifiedBasePerSec: 40, remainingFrames: 40, initialDurationFramesV48: 100, dotMultiplier: 1 },
    ];
    wc.triggers = [{ triggerId: 'hero:eq:p0:proc_catalysis_spore_bloom', effectId: 'proc_catalysis_spore_bloom', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_ailment_catalysis', allowedBases: ['S', 'W', 'C'], maxDepth: 1, personalIcdFrames: 30, independentManaCost: 3, baseChance: 1.0, damageScalar: 150, element: 'poison' }];
    m.drainTriggerQueueV4(wc, [{ frame: 10, eventSeq: 1, rootId: 'r_cat1', hook: 'on_ailment_catalysis', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'c1' }]);
    assertNear(5000 - wc.enemies[0].life, expDmg, 1e-6, 'EX-09 damage');
    assert.equal(wc.enemies[0].ailments[0].remainingFrames, 0, 'EX-09 dead stack never revived');
    assert.equal(wc.enemies[0].ailments[1].remainingFrames, 55, 'EX-09 +15F extension');
    assert.equal(wc.enemies[0].ailments[1].sporeExtendedOnceV48, true);
    m.drainTriggerQueueV4(wc, [{ frame: 50, eventSeq: 2, rootId: 'r_cat2', hook: 'on_ailment_catalysis', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'c1' }]);
    assert.equal(wc.enemies[0].ailments[1].remainingFrames, 55, 'EX-09 no second extension');

    // EX-12 Gate 9 floor block: mana=10, floor=8, cost=3 -> 0 RNG advance, mana=10
    wc.hero.mana = 10; wc.hero.manaTacticalFloor = 8;
    const rngSnap = JSON.stringify(wc.rng);
    m.drainTriggerQueueV4(wc, [{ frame: 90, eventSeq: 3, rootId: 'r_ex12', hook: 'on_ailment_catalysis', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'c1' }]);
    assert.equal(wc.hero.mana, 10);
    assert.equal(JSON.stringify(wc.rng), rngSnap, 'EX-12 zero RNG advance on Gate 9 reject');
    assert.equal(wc.triggerBook.counters['hero:eq:p0:proc_catalysis_spore_bloom'].lossByInsufficientCost, 1);
  }

  // EX-10 Immune 105% un-sundered (0) vs sundered + 15% pen (36.72)
  for (const [sunder, exp] of [[false, 0], [true, 36.72]]) {
    const wi = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('imm', 3.0, 0, 5000, [0, 0, 0, 105, 0, 0])]);
    wi.build = { ...wi.build, level: 1 }; wi.hero.spellAddedFlat = [0, 0, 0, 176, 0, 0]; wi.hero.globalIncByElement = [0, 0, 0, 2.0, 0, 0];
    wi.hero.sourcePenetration = [0, 0, 0, 15, 0, 0]; wi.hero.sunderAuthorized = [false, false, false, sunder, false, false];
    wi.triggers = [{ triggerId: 'hero:eq:p0:proc_arc_bolt', effectId: 'proc_arc_bolt', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit', allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 12, independentManaCost: 0, baseChance: 1.0, damageScalar: 100, element: 'light' }];
    m.drainTriggerQueueV4(wi, [{ frame: 10, eventSeq: 1, rootId: 'r_imm', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'imm' }]);
    assertNear(5000 - wi.enemies[0].life, exp, 1e-6, `EX-10 sunder=${sunder}`);
  }
}

function verifyBug03SatchelMercAndPersistentBudgets(m) {
  const cat = m.FORMAL_CATALOG_V41;
  const sess = m.createFreshPioneerSessionV41({ accountId: 't03', domain: 'normal', slotId: 's1', heroName: 'T03', build: mkBuild('c5_paladin', '5B', 'L', 29) });
  const synRelic = {
    relicId: 'fixture_satchel_arc_relic', relicUid: 'rel_arc_1', nameZh: '电弧圣物夹具', slotCost: 1, reqLevel: 30,
    payload: { magicFindPct: 17, grantedTrigger: { effectId: 'proc_arc_bolt', hook: 'on_effective_hit', baseChance: 0.35, personalIcdFrames: 12, independentManaCost: 3, allowedBases: ['S', 'W'], damageScalar: 100, element: 'light' } },
  };
  // Lv.29 < reqLevel 30 -> 0 triggers; Lv.30 equipped -> 1 trigger; bag only -> 0 triggers
  assert.equal(m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, relicSatchel: { unlockedCapacity: 8, equippedRelics: [synRelic], bagRelics: [] } }).equipmentTriggers.length, 0);
  const snapLv30 = m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, build: { ...sess.build, level: 30 }, relicSatchel: { unlockedCapacity: 8, equippedRelics: [synRelic], bagRelics: [] } });
  assert.equal(snapLv30.equipmentTriggers.length, 1);
  assert.match(snapLv30.equipmentTriggers[0].triggerId, /^hero:satchel:rel_arc_1:/);
  assert.equal(m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, build: { ...sess.build, level: 30 }, relicSatchel: { unlockedCapacity: 8, equippedRelics: [], bagRelics: [synRelic] } }).equipmentTriggers.length, 0);

  // Mercenary allyAuraAuthorized vs allyDefenseAuraAuthorized (v46_rw_exile_vow)
  const rwExile = m.ALL_42_RUNEWORDS_V46.find(r => r.runewordId === 'v46_rw_exile_vow');
  const shieldBase = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'round_shield' && b.maxSockets >= 4);
  const holyTrig = { effectId: 'proc_holy_pulse', hook: 'on_block', baseChance: 0.75, personalIcdFrames: 15, independentManaCost: 0, allowedBases: ['W', 'S', 'B', 'K', 'C'], damageScalar: 110, element: 'magic' };
  const exileShield = {
    itemUid: 'exile_sh', baseId: shieldBase.baseId, tier: shieldBase.tier, rarity: 'normal', itemLevel: 85,
    maxSockets: 4, sockets: rwExile.sequence.map(runeId => ({ kind: 'rune', runeId })),
    activeRunewordId: rwExile.runewordId, runewordReqLevel: rwExile.reqLevel,
    runewordPayload: { flatArmor: 260, maxResBonus: [0, 4, 4, 0, 0, 0], allyDefenseAuraAuthorized: true, grantedTrigger: holyTrig },
    remainingFp: 0, maxInitialFp: 10, corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
  const b85 = { ...sess.build, level: 85, allocatedAttributes: { str: 220, dex: 220, vit: 220, ene: 220 } };
  const heroExile = m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, build: b85, equippedBySlot: { offHand: exileShield } });
  const mercExile = m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, build: b85, mercEquippedBySlot: { mercOffHand: exileShield } });
  assert.equal(heroExile.equipmentTriggers.length, 1, 'Hero wearing Exile Vow registers proc_holy_pulse');
  assert.equal(mercExile.equipmentTriggers.length, 0, 'Merc wearing Exile Vow (allyDefenseAuraAuthorized only) must register 0 triggers');
  assert.ok(mercExile.liveArmor > m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, build: b85 }).liveArmor, 'Defense aura armor still forwarded');

  const wepBase = m.ALL_90_ITEM_BASES_V41.find(b => b.category === 'polearm' && b.tier === 'normal');
  const authMercWep = {
    itemUid: 'm_auth', baseId: wepBase.baseId, tier: 'normal', rarity: 'rare', itemLevel: 60, maxSockets: 0, sockets: [],
    activeRunewordId: null, remainingFp: 10, maxInitialFp: 10, corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: [
      { affixId: 'a_auth', scope: 'global', tier: 1, reqLevel: 1, payload: { allyAuraAuthorized: true, grantedTrigger: synRelic.payload.grantedTrigger } },
      { affixId: 'a_unauth', scope: 'global', tier: 1, reqLevel: 1, payload: { grantedTrigger: { ...synRelic.payload.grantedTrigger, effectId: 'proc_frost_nova', hook: 'on_crit' } } },
    ],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 0, dropSalvageDust: 0,
  };
  const snapMercMix = m.compileLoadoutToBattleWorldV4({ ...sess, catalog: cat, build: { ...sess.build, level: 60 }, mercEquippedBySlot: { mercWeapon: authMercWep } });
  assert.equal(snapMercMix.equipmentTriggers.length, 1, 'Only explicit allyAuraAuthorized payload may register trigger');
  assert.match(snapMercMix.equipmentTriggers[0].triggerId, /^hero:mercAura:mercWeapon:/);
}

function verifyPersistentWhitelistAndRollingBudgets(m) {
  // T14: Root budget (<=4) and 25F rolling window (<=12)
  const wb = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('b1', 3.0, 0, 999999)]);
  wb.triggers = Array.from({ length: 6 }, (_, i) => ({
    triggerId: `hero:eq:p${i}:proc_arc_bolt`, effectId: 'proc_arc_bolt', ownerId: 'hero', sourceSlotOrder: i,
    hook: 'on_effective_hit', allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 1, independentManaCost: 0,
    baseChance: 1.0, damageScalar: 20, element: 'light',
  }));
  m.drainTriggerQueueV4(wb, [{ frame: 10, eventSeq: 1, rootId: 'same_root', hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'b1' }]);
  const execRoot = Object.values(wb.triggerBook.counters).reduce((s, c) => s + c.actualExecuted, 0);
  assert.equal(execRoot, 4, 'Per-root budget capped at 4');
  const stale = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('fragile', 2, 0, 1)]);
  stale.triggers = wb.triggers.slice(0, 2).reverse().map(t => ({ ...t, independentManaCost: 3 }));
  const candidate = { frame: 1, eventSeq: 1, rootId: 'fragile_hit', hook: 'on_effective_hit', originKind: 'direct_action',
    baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'fragile' };
  m.drainTriggerQueueV4(stale, [candidate]);
  assert.equal(stale.hero.mana, 497, 'The second arc must not pay after the first kills the anchor');
  assert.equal(stale.triggerBook.counters[wb.triggers[1].triggerId].lossByReentrancyOrInvalidTarget, 1);
  assert.equal(stale.triggerBook.personalIcdEnd[wb.triggers[1].triggerId], undefined);
  assert.equal(stale.triggerBook.rootExecCount['hero::fragile_hit'], 1);
  const distant = mkWorld(m, 'c1_elementalist', '1A', [mkEnemy('fragile', 6.51)]);
  distant.triggers = stale.triggers;
  m.drainTriggerQueueV4(distant, [candidate]);
  assert.equal(distant.hero.mana, 500, 'An out-of-range anchor must not consume resources');
  for (let r = 1; r <= 5; r++) {
    wb.frame = 10 + r * 2;
    m.drainTriggerQueueV4(wb, [{ frame: wb.frame, eventSeq: r + 1, rootId: `root_${r}`, hook: 'on_effective_hit', originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: 'b1' }]);
  }
  const execWin = Object.values(wb.triggerBook.counters).reduce((s, c) => s + c.actualExecuted, 0);
  assert.equal(execWin, 12, '25F rolling window capped at 12');

  // Persistent whitelist 5 kinds + deployment B snapshot across mid-flight swap + excluded kinds 0 opportunities
  for (const [kind, grp, expectedAllowed] of [
    ['hammer', '5a_hammers', true],
    ['sentry', '6a_sentry', true],
    ['field_dot', '8a_cataclysm_fields', true],
    ['field_hit', '8a_cataclysm_fields', true],
    ['field_hit', 'gravity_singularity', true],
    ['orbit', '3a_orbits', false],
    ['mine', '6a_mine', false],
    ['field_dot', '2c_abyssal_dominion', false],
  ]) {
    assert.equal(m.isWhitelistedPersistentPulseObjectV48({ ownerId: 'hero', kind, maxCountGroup: grp, uid: `u_${grp}` }), expectedAllowed, grp);
  }
  const wp = mkWorld(m, 'c5_paladin', '5A', [mkEnemy('p1', 3.0, 0, 50000), mkEnemy('p2', 3.2, 0, 50000)]);
  wp.build = { ...wp.build, level: 1 }; wp.hero.spellAddedFlat = [0, 0, 0, 176, 0, 0]; // deploy B = 200
  wp.triggers = [{ triggerId: 'hero:eq:p0:proc_arc_bolt', effectId: 'proc_arc_bolt', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit', allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 12, independentManaCost: 0, baseChance: 2.9, damageScalar: 100, element: 'light' }];
  wp.persistentObjects.push({
    uid: 'hammer_f1', kind: 'hammer', ownerId: 'hero', carrierId: null, pos: { x: 3.0, y: 0 }, spawnFrame: 0, endFrame: 60,
    periodFrames: 10, nextTickFrame: 1, maxCountGroup: '5a_hammers', maxGroupInstances: 3, element: 'magic', basePulseScalar: 10,
    carrierBaseSumSnapshotV48: m.computeTriggerCarrierBaseSumV48(wp, 'S'), radius: 4, remainingCharges: null, terminationReason: null,
  });
  wp.hero.spellAddedFlat = [0, 0, 0, 0, 0, 0]; // swap gear after deployment; hammer must keep B = 200!
  const pFx = { hits: [] };
  m.stepFrameV4(wp, { shellEffects: pFx, choose: () => null });
  assert.equal(wp.triggerBook.counters['hero:eq:p0:proc_arc_bolt'].theoreticalOpportunities, 1, 'Multi-enemy pulse queues at most 1 candidate');
  assert.equal(wp.triggerBook.personalIcdEnd['hero:eq:p0:proc_arc_bolt'], 16, 'Persistent pulse enforces >=15F personal ICD (1 + 15)');
  const procHit = pFx.hits.find(h => h.source === 'trigger');
  assertNear(procHit.damage, 170, 1e-6, 'Persistent pulse preserved deployment snapshot B=200 (100 + 0.35*200 = 170)');
  assert.deepEqual(wp.triggerBook.rootExecCount, {}, 'Completed pulse must not retain its per-root budget');
  assert.deepEqual(wp.triggerBook.ownerRollingFrames.hero, [1], 'Releasing roots must preserve the rolling budget');

  const flight = mkWorld(m, 'c1_elementalist', '1A');
  flight.triggerBook.rootExecCount['hero::shot:1'] = 4;
  flight.projectileBatches.shot = { rootCollisions: 0 };
  flight.projectiles.push({ batchId: 'shot', rootId: 'shot:1', pos: { x: 0, y: 10 }, vel: { vx: 1, vy: 0 },
    travelDist: 0, maxRange: 2, visitedEnemyIds: [] });
  m.stepFrameV4(flight, { choose: () => null });
  assert.equal(flight.triggerBook.rootExecCount['hero::shot:1'], 4, 'In-flight projectiles retain the shared cap');
  m.stepFrameV4(flight, { choose: () => null });
  assert.deepEqual(flight.triggerBook.rootExecCount, {}, 'Release after the last projectile expires');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-07-'));
try {
  const out = path.join(tmp, 'bundle.mjs');
  await build({
    stdin: {
      contents: `export * from './src/core-sim/v4/index.ts'; export * from './src/core-sim/v4/runtime/frameCombatResolution.ts'; export * from './src/render-stage/v4ActionVisualAndAudioMap.ts'; export * from './src/render-stage/stageBridge.ts';`,
      resolveDir: process.cwd(),
    },
    bundle: true, platform: 'node', format: 'esm', outfile: out,
    plugins: [{
      name: 'virt',
      setup(b) {
        b.onResolve({ filter: /^virtual:/ }, (a) => ({ path: a.path, namespace: 'virt' }));
        b.onLoad({ filter: /.*/, namespace: 'virt' }, () => ({ contents: 'export default {};', loader: 'js' }));
      },
    }],
  });
  const m = await import(pathToFileURL(out));
  verifyBug01PositionAndAssetMapping(m);
  verifyBug02AndEx01ToEx05(m);
  verifyEx06ToEx12AndCatalysisKill(m);
  verifyBug03SatchelMercAndPersistentBudgets(m);
  verifyPersistentWhitelistAndRollingBudgets(m);
  console.log('[V4.8-M03 Gate 07 GREEN] T01 position/mapping + BUG-01..04 + 9 TriggerV48 (EX-01..12) + Satchel/Merc/Persistent/Budgets + Read-Only Projection ALL PASSED.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
