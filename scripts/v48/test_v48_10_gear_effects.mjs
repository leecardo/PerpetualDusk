import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: `
  export * from './runtime/gearEffectsV48';
  export { createInitialBattleWorldV4 as initial } from './runtime/battleWorld';
  export { runPhase1And2ContinuousAndExpiry as step } from './runtime/frameStepperHelpers';
  export { resolveSubEntityDamageAgainstEnemyV4 as mitigate } from './runtime/frameAilmentAndDefenseV43';
  export { resolveEnemyTargetResDebuffVecV44 as debuff } from './masteries/tacticalSlotMilestonesV44';
  export { computeAilmentRemainingUnamplifiedValueV4 as remaining } from './math/ailments';
  export { createEnemyStatusRuntimeStateV42 as statusState, computeHeroStatusModifiersV42 as statusMods,
    stepEnemyStatusFrameV42 as stepStatus } from './hostSession/enemyAffixAndCurseRuntimeV42';
  export { createRngStreamsV4 as rng, rollChanceV4 as roll } from './foundation/rng';
  export { constructCanonicalBuildForCardV4 as canonical } from './validation/cardMatrixValidator';
  export { V4_STATIC_REGISTRY_BUNDLE as registry } from './masteries/registry';`, resolveDir: 'src/core-sim/v4' },
  bundle: true, write: false, platform: 'node', format: 'esm' });
const { executeGearEffectV48: execute, hasGearEffectTargetV48: valid, consumeFrostShieldV48: absorb,
  initial, step, mitigate, debuff, remaining, statusState, statusMods, stepStatus, rng, roll, canonical, registry } =
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const ARC = 'proc_arc_bolt', SKY = 'rw_thunder_sky_arc', NOVA = 'proc_frost_nova', HOLY = 'proc_holy_pulse';
const SHIELD = 'uniq_c1_shield_frost', PARRY = 'proc_parry_riposte', DART = 'proc_dodge_shadow_dart';
const KILL = 'proc_kill_soul_feast', SPORE = 'proc_catalysis_spore_bloom';
const character = canonical(registry.validationCards.find(c => c.primaryMasteryId === '4A'));
const zero = () => [0, 0, 0, 0, 0, 0];
function enemy(id, x = 0, y = 0) {
  return { id, x, y, life: 10000, maxLife: 10000, resistances: zero(), ailments: [], deathSettled: false };
}
function world(...enemies) {
  const w = initial({ build: character, rng: rng(10), enemies });
  Object.assign(w.hero, { maxLife: 1000, life: 700, maxMana: 200, mana: 50, reservedMana: 50, liveArmor: 0,
    shield: 0, globalIncByElement: zero(), sourcePenetration: zero(), healEfficiencyMult: 1 });
  w.frame = 10;
  return w;
}
function fire(w, effectId, damageScalar, carrierBase = 200, triggerId = 'slot:1', targetId = 'p') {
  const effects = { hits: [] };
  execute(w, { targetId, rootId: 'root', carrierBase }, { effectId, triggerId, damageScalar }, effects);
  for (const hit of effects.hits) {
    assert.deepEqual([hit.rootId, hit.triggerId, hit.effectId, hit.source], ['root', triggerId, effectId, 'trigger']);
  }
  return effects.hits.map(h => [h.targetId, Number(h.damage.toFixed(8))]);
}

// Hero-centered effects do not inherit a primary killed earlier in the same reaction.
{
  const p = { ...enemy('p', 1), life: 1 };
  const w = world(p, enemy('near', -1));
  assert.deepEqual(fire(w, HOLY, 70), [['p', 1]]);
  assert.equal(valid(w, { targetId: 'p' }, { effectId: SHIELD }), true);
  assert.deepEqual(fire(w, SHIELD, 120), [['near', 180]]);
  assert.equal(w.hero.frostShieldV48, 120);
  assert.deepEqual(fire(w, DART, 60, 100), [['near', 105]]);
  w.enemies[1].x = 1;
  for (const [effectId, damage] of [[HOLY, 10], [SHIELD, 70], [DART, 10]]) {
    assert.deepEqual(fire(w, effectId, 10, 0, 'slot:2', 'gone'), [['near', damage]]);
  }
  for (const effectId of [ARC, SKY, NOVA, SPORE, PARRY]) {
    for (const targetId of ['p', 'gone']) {
      assert.equal(valid(w, { targetId }, { effectId }), false);
      assert.deepEqual(fire(w, effectId, 100, 200, 'slot:1', targetId), []);
    }
  }
}
// Cleanse ranks the same damage the status step would deal, including curse/aura/ward modifiers.
for (const stackedModeV46 of [false, true]) {
  for (const [name, rawDots, status, auras, expectedDamage, cleansed] of [
    ['amplify', [['bleed', 9], ['poison', 10], ['burn', 11]], { curses: { amplify: 20 } }, [], [12.15, 10, 11], 'poison'],
    ['ward', [['bleed', 9], ['poison', 10]], { arcaneWardTicks: 20 }, [], [6.75, 6.5], 'poison'],
    ['lower resist', [['burn', 9], ['bleed', 10]], { curses: { lower_resist: 20 } }, [], [11.25, 10], 'bleed'],
    ['conviction', [['burn', 9], ['bleed', 10]], {}, [{ id: 'aura', hp: 100, atkDmg: 0, convictionStrip: 25 }], [11.25, 10], 'bleed'],
  ]) {
    const w = world();
    const stacks = rawDots.map(([kind, rawTickDamage], mountSeq) => ({ kind, rawTickDamage, mountSeq,
      remainingFrames: 1, nextTickInFrames: 1, attackerLevel: 1, sourceEnemyId: 'source', sourceName: 'source' }));
    const state = { ...statusState(w.frame), ...status, stackedModeV46,
      curses: { ...statusState(w.frame).curses, ...status.curses },
      dots: Object.fromEntries(stacks.map(dot => [dot.kind, dot])), dotStacksV46: stacks };
    const defense = { uncappedResistances: zero(), maxResCaps: [50, 75, 75, 75, 75, 75], armor: 0, physDr: 0 };
    const mods = statusMods(state, defense, auras);
    const damageByKind = Object.fromEntries(stepStatus({ state, heroHp: 700, heroMaxHp: 1000,
      heroDefense: defense, aliveEnemies: auras }).dotTicks.map(tick => [tick.kind, tick.mitigatedDamage]));
    rawDots.forEach(([kind], i) => assert.ok(Math.abs(damageByKind[kind] - expectedDamage[i]) < 1e-8, `${name}: ${kind}`));
    w.hero.enemyStatusV46 = state;
    w.hero.enemyStatusDefenseV48 = { defense, mods };
    fire(w, HOLY, 70);
    assert.equal(w.hero.enemyStatusV46.dots[cleansed], undefined, `${name}, stacked=${stackedModeV46}`);
    assert.deepEqual(w.hero.enemyStatusV46.curses, state.curses);
    assert.equal(w.hero.enemyStatusV46.arcaneWardTicks, state.arcaneWardTicks);
    if (name === 'amplify') {
      // A second holy pulse in the same frame retains the curse modifiers after the first cleanse.
      fire(w, HOLY, 70, 200, 'slot:2');
      assert.deepEqual(Object.keys(w.hero.enemyStatusV46.dots), ['bleed']);
    }
  }
}
// Stable ID ties, no re-hit, next hop measured from the last target, no spill into another wave.
{
  const p = enemy('p');
  const w = world(p, enemy('z', -6), enemy('a', 6), enemy('b', 12), enemy('c', 18.01));
  w.hero.globalIncByElement[3] = 2;
  const before = w.rng;
  assert.deepEqual(fire(w, ARC, 100), [['p', 459], ['a', 367.2], ['b', 293.76]]);
  let expected = before;
  for (let i = 0; i < 3; i++) expected = roll(expected, 'triggerAndProc', 0.15).streams;
  assert.deepEqual(w.rng, expected);
  p.life = 1;
  const next = fire(w, ARC, 100);
  assert.equal(next[0][1], 1);
  assert.equal(p.life, 0);
  assert.equal(valid(w, { targetId: 'p' }, { effectId: ARC }), false);
  assert.deepEqual(fire(w, ARC, 100), []);
  assert.deepEqual(fire(w, NOVA, 85, 200, 'slot:1', 'gone'), []);
}
{
  const p = enemy('p');
  const w = world(p);
  w.hero.globalIncByElement[3] = 2;
  const before = w.rng;
  p.resistances[3] = 100;
  assert.deepEqual(fire(w, ARC, 100), []);
  assert.equal(w.rng, before);
  assert.equal(p.gearArcVulnUntilV48, undefined);
  w.hero.sunderAuthorized = [false, false, false, true, false, false];
  w.hero.sourcePenetration[3] = 10;
  assert.deepEqual(fire(w, ARC, 100), [['p', 32.13]]); // 95 - 0.2 × 10 = 93%
  w.frame += 75;
  p.resistances[3] = 50;
  assert.deepEqual(fire(w, ARC, 100), [['p', 275.4]]);
  w.frame += 75;
  p.resistances[3] = -10;
  assert.deepEqual(fire(w, ARC, 100), [['p', 550.8]]);
}
{
  const p = enemy('p');
  const w = world(p);
  p.shockStacks = 2;
  p.wildHunterVulnPct = 0.08;
  p.wildHunterVulnEndFrame = w.frame + 1;
  p.hostResistStrip = 10;
  p.resistances[3] = 25;
  w.hero.sourcePenetration[3] = 15;
  assert.deepEqual(fire(w, ARC, 100), [['p', 204]]); // (100 + 70) × (1 + .12 + .08)
  assert.deepEqual(fire(w, ARC, Number.NaN), []);
  assert.equal(valid(w, { targetId: 'p' }, { effectId: KILL }), false);
  assert.equal(valid(w, { targetId: 'p' }, { effectId: PARRY }), true);
  assert.equal(valid(w, { targetId: null }, { effectId: PARRY }), false);
  assert.equal(valid(w, { targetId: null }, { effectId: HOLY }), true);
  assert.equal(valid(w, { targetId: null }, { effectId: SHIELD }), true);
  assert.equal(valid(w, { targetId: null }, { effectId: DART }), true);
}
{
  const p = enemy('p');
  const w = world(p, enemy('a', 6), enemy('b', 12), enemy('c', 18), enemy('d', 24));
  assert.deepEqual(fire(w, SKY, 115), [['p', 268.75], ['a', 172], ['b', 137.6], ['c', 110.08]]);
  w.frame++;
  assert.equal(fire(w, SKY, 115)[0][1], 301);
  assert.deepEqual(debuff(w.frame, p), [0, 0, 0, 12, 0, 0]);
  fire(w, SKY, 115, 200, 'slot:2');
  assert.equal(debuff(w.frame, p)[3], 24);
  assert.equal(debuff(w.frame + 75, p), undefined);
  w.frame += 75;
  w.rng = { ...w.rng, triggerAndProc: 1 };
  assert.equal(fire(w, ARC, 0)[0][1], 70);
  w.frame++;
  w.rng = { ...w.rng, triggerAndProc: 1 };
  assert.equal(fire(w, ARC, 0)[0][1], 77);
  assert.equal(mitigate(w, p, 100, 'light', undefined, true).toFixed(2), '110.00');
  assert.equal(mitigate(w, p, 100, 'fire', undefined, true), 100);
  w.frame += 74;
  assert.equal(mitigate(w, p, 100, 'light', undefined, true).toFixed(2), '110.00');
  w.frame++;
  assert.equal(mitigate(w, p, 100, 'light', undefined, true), 100);
}
{
  const p = enemy('p', 2);
  const w = world(p, enemy('a', 2), enemy('c', 6.5), enemy('b', 5), enemy('z', 6.5), enemy('x', 6.51));
  p.chillProgress = 65;
  assert.deepEqual(fire(w, NOVA, 85), [['p', 165], ['a', 165], ['b', 165], ['c', 165]]);
  assert.deepEqual([p.chillProgress, p.chilledUntil], [10, 35]);
  assert.equal(w.enemies[1].chillProgress, 45);
  w.hero.shield = 50;
  assert.deepEqual(fire(w, SHIELD, 120), [['a', 180], ['p', 180], ['b', 180], ['c', 180], ['z', 180]]);
  assert.equal(p.chilledUntil, 60);
  assert.equal(w.hero.shield, 170);
  w.frame++;
  fire(w, SHIELD, 120);
  assert.equal(w.hero.shield, 170);
  assert.equal(absorb(w, 30), 0);
  w.hero.shield -= 30;
  w.frame += 99;
  step(w, []);
  assert.equal(w.hero.shield, 140);
  w.frame++;
  step(w, []);
  assert.deepEqual([w.hero.shield, w.hero.frostShieldV48], [50, 0]);
  fire(w, SHIELD, 120);
  assert.equal(absorb(w, 150), 30);
  assert.equal(w.hero.frostShieldV48, 0);
}
{
  const a = 60.01 * Math.PI / 180;
  const w = world(enemy('p'), enemy('boundary', 1, Math.sqrt(3)), enemy('edge', 4), enemy('back', -1),
    enemy('outside', Math.cos(a), Math.sin(a)), enemy('far', 4.01));
  const dot = (mountSeq, kind, rawTickDamage, remainingFrames = 10) => ({ mountSeq, kind, rawTickDamage, remainingFrames, attackerLevel: 1, nextTickInFrames: 10 });
  w.hero.effectiveResistances = [0, 50, 0, 0, 0, 0];
  const stacks = [dot(9, 'poison', 10), dot(3, 'burn', 20), dot(2, 'bleed', 6, 25)];
  w.hero.enemyStatusV46 = Object.freeze({ stackedModeV46: true, dotStacksV46: stacks, dots: {}, mercDotStacksV46: stacks });
  assert.deepEqual(fire(w, HOLY, 70), [['p', 70], ['boundary', 70], ['edge', 70]]);
  assert.equal(w.hero.life, 725);
  assert.deepEqual(w.hero.enemyStatusV46.dotStacksV46.map(s => s.mountSeq), [9, 2]);
  assert.equal(w.hero.enemyStatusV46.dots.burn, undefined);
  assert.equal(w.hero.enemyStatusV46.mercDotStacksV46.length, 3);
  w.hero.enemyStatusV46 = { dots: { bleed: dot(2, 'bleed', 3), poison: dot(9, 'poison', 20) } };
  w.enemies.length = 0;
  assert.deepEqual(fire(w, HOLY, 70), []);
  assert.equal(w.hero.life, 750);
  assert.deepEqual(Object.keys(w.hero.enemyStatusV46.dots), ['poison']);
}
{
  // Parry measures 3m from the attacker at the live melee contact point, not from the hero at x=0.
  const p = enemy('p', 3.3);
  const w = world(p, enemy('far', 6.31), enemy('near', 6.3));
  assert.deepEqual(fire(w, PARRY, 90, 100), [['p', 155], ['near', 155]]);
  w.frame++;
  fire(w, PARRY, 100, 0);
  assert.equal(p.ailments.length, 1);
  assert.equal(remaining(p.ailments[0]), 20);
  for (let i = 0; i < 75; i++) { w.frame++; step(w, []); }
  assert.equal(p.ailments.length, 0);
  assert.ok(Math.abs(p.life - (10000 - 155 - 100 - 20)) < 1e-7);
  p.resistances[0] = 100;
  fire(w, PARRY, 100, 0);
  assert.equal(p.ailments.length, 0);
}
{
  const w = world(enemy('p', 5), enemy('b', 10), enemy('c', 10.01));
  assert.deepEqual(fire(w, DART, 60, 100), [['p', 105], ['b', 105]]);
  assert.equal(w.hero.maneuverReductionFrames, 25);
  w.enemies[0].x = 5.01;
  assert.deepEqual(fire(w, DART, 60, 100), []);
}
for (const [maxLife, flags, expected] of [[0, {}, 55], [3000, {}, 135], [5001, { isEliteOrBoss: true }, 255], [10001, { isEliteOrBoss: true, isBoss: true }, 455]]) {
  const p = { ...enemy('p', 6), ...flags, life: 0, maxLife };
  const w = world(p, enemy('b', 6), enemy('a', 6), enemy('c', 10), enemy('d', 10.01));
  assert.deepEqual(fire(w, KILL, 55), [['a', expected], ['b', expected], ['c', expected]]);
  assert.deepEqual([w.hero.life, w.hero.mana], [740, 59]);
  w.enemies = [p];
  assert.deepEqual(fire(w, KILL, 55), []);
  assert.deepEqual([w.hero.life, w.hero.mana], [780, 68]);
  w.enemies = [];
  assert.equal(valid(w, { targetId: 'p' }, { effectId: KILL }), false);
  fire(w, KILL, 55);
  assert.deepEqual([w.hero.life, w.hero.mana], [780, 68]);
}
{
  const p = enemy('p');
  const w = world(p, enemy('a', 3), enemy('b', -3), enemy('c', 3.01));
  p.ailments = ['plague_main', 'plague_nb_1', 'bleed_1', '6c_poison_2', '6c_bleed_3', 'plague_spent'].map((instanceId, i) =>
    ({ instanceId, element: instanceId.includes('bleed') ? 'phys' : 'poison', remainingFrames: i === 5 ? 0 : 30 }));
  p.resistances[0] = 50;
  assert.deepEqual(fire(w, SPORE, 80), [['p', 80], ['a', 80], ['b', 80]]);
  w.hero.globalIncByElement[0] = 1;
  assert.equal(fire(w, SPORE, 80)[0][1], 74);
  assert.deepEqual(p.ailments.map(a => a.remainingFrames), [45, 30, 45, 45, 45, 0]);
}
console.log('V4.8 M03: nine gear effects, target geometry, mitigation, status and expiry passed');
