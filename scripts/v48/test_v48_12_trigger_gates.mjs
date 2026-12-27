import assert from 'node:assert/strict';
import { loadBalanceCoreModule, createScenarioFixture } from '../v41/balance_sim_core.mjs';
const m = await loadBalanceCoreModule();
const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '1A');
const { w } = createScenarioFixture(m, { pm, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 });
const target = w.enemies[0];
target.life = 1e7;
target.resistances = Array(6).fill(0);
w.enemies = [target];
w.hero.globalIncByElement = Array(6).fill(2);
w.hero.sourcePenetration = Array(6).fill(0);
w.hero.manaTacticalFloor = 0;
w.hero.combatEffects = { ...w.hero.combatEffects, triggerManaCostReductionPct: 0 };
const gear = { effectId: 'proc_arc_bolt', hook: 'on_effective_hit', allowedBases: ['S'], personalIcdFrames: 12,
  independentManaCost: 3, baseChance: 1, damageScalar: 100, element: 'light', triggerId: 'hero:ring:0', ownerId: 'hero', sourceSlotOrder: 1, maxDepth: 1 };
w.triggers = [gear];
function fire(overrides = {}) {
  const effects = { hits: [] };
  m.drainTriggerQueueV4(w, [{ frame: w.frame, eventSeq: 1, rootId: `r${w.frame}`, hook: gear.hook, originKind: 'direct_action',
    baseKind: 'S', carrierBase: 200, tags: [], depth: 0, ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1,
    hasValidTarget: true, targetId: target.id, ...overrides }], effects);
  return effects.hits;
}
const rng = structuredClone(w.rng);
for (const invalid of [{ targetId: 'stale' }, { originKind: 'persistent_pulse' }, { originKind: 'trigger_proc' },
  { baseKind: 'W' }, { depth: 1 }, { tags: ['inherited_tactic'] }, { ancestorEffectIds: [gear.triggerId] }]) assert.deepEqual(fire(invalid), []);
w.hero.mana = 2;
assert.deepEqual(fire(), []);
assert.deepEqual(w.rng, rng);
w.hero.mana = 30;
assert.ok(Math.abs(fire()[0].damage - 459) < 1e-9);
assert.equal(w.hero.mana, 27);
w.frame += 11;
assert.deepEqual(fire(), []);
w.frame++;
w.triggers = [{ ...gear, baseChance: 3 }]; // force the 0.35 pulse through the final clamp
assert.ok(Math.abs(fire({ originKind: 'persistent_pulse', gearPulse: true })[0].damage - 459) < 1e-9);
assert.equal(w.triggerBook.personalIcdEnd[gear.triggerId], w.frame + 15);
w.frame += 14;
assert.deepEqual(fire(), []);
w.frame++;
assert.equal(fire().length, 1);
w.frame += 25; // Start the 12-execution window without the preceding ICD sample.
w.triggers = Array.from({ length: 5 }, (_, i) => ({ ...gear, triggerId: `hero:${i}`, independentManaCost: 0, personalIcdFrames: 0 }));
for (const rootId of ['a', 'b', 'c']) assert.equal(fire({ rootId }).length, 4);
w.frame += 24;
assert.equal(fire().length, 0);
w.frame++;
assert.equal(fire().length, 4);
w.frame += 25;
w.triggers = [{ ...gear, effectId: 'proc_parry_riposte', triggerId: 'hero:unarmed', hook: 'on_parry', allowedBases: ['W'] }];
m.resolveDefenseReactionV4(w, target, 'on_parry', []);
assert.equal(w.triggerBook.counters['hero:unarmed'], undefined);
w.hero.hasWeaponCarrierV48 = true; // The caster fixture deliberately has no equipped weapon.
for (const [hook, effectId] of [['on_parry', 'proc_parry_riposte'], ['on_dodge', 'proc_dodge_shadow_dart']]) {
  w.frame += 25;
  const triggerId = `hero:${hook}`;
  w.triggers = [{ ...gear, triggerId, hook, effectId, allowedBases: ['W'], independentManaCost: 0, element: 'phys' }];
  const before = target.life;
  m.resolveDefenseReactionV4(w, target, hook, []);
  assert.ok(target.life < before, hook);
  assert.equal(w.triggerBook.counters[triggerId].actualExecuted, 1);
}
// Defense reads the same local-ED order and default claw body as direct actions.
for (const [mastery, hook, effectId, baseKind, expected] of [
  ['1A', 'on_parry', 'proc_parry_riposte', 'W', 285],
  ['8B', 'on_dodge', 'proc_dodge_shadow_dart', 'C', 60 + 0.45 * (20 + 4.2 * (w.build.level - 1))],
]) {
  w.frame += 25;
  w.build = { ...w.build, primaryMasteryId: mastery };
  Object.assign(w.hero, { weaponMainPhys: 100, weaponMainLocalEd: 1, weaponMainLocalFlat: [100, 0, 0, 0, 0, 0],
    clawBodyOverride: undefined, bodyFlat: undefined, globalIncByElement: Array(6).fill(0) });
  const triggerId = `hero:carrier:${mastery}`;
  w.triggers = [{ ...gear, triggerId, hook, effectId, allowedBases: [baseKind], independentManaCost: 0,
    damageScalar: hook === 'on_parry' ? 90 : 60, element: hook === 'on_parry' ? 'phys' : 'poison' }];
  target.x = w.hero.pos.x; target.y = w.hero.pos.y;
  const effects = { hits: [] };
  m.resolveDefenseReactionV4(w, target, hook, [], effects);
  assert.ok(Math.abs(effects.hits[0].damage - expected) < 1e-9, `${mastery} defense carrier`);
}
console.log('T02/T03/T14: defense, scaling, invalid targets, ICD and budgets passed');
