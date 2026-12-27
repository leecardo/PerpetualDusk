import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';

const { api: m, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/runtime/frameCombatResolution';
  export * from './src/core-sim/v4/runtime/frameStepperHelpers';
  export * from './src/core-sim/v4/runtime/triMasteryCombatHelpersV46';
  export * from './src/core-sim/v4/masteries/handlerRegistry';
`);
let rootSeq = 0;
function world(mastery = '1A', branchChoice = 'L') {
  const cls = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === mastery).classId;
  const w = m.createInitialBattleWorldV4({ build: mkBuildV46(cls, mastery, { branchChoice }),
    rng: m.createRngStreamsV4(480014), enemies: [mkDummyEnemyV46('e', 1e9)] });
  w.enemies[0].nextAttackFrame = 1e9;
  w.hero.globalCritChance = -1;
  w.hero.manaTacticalFloor = 0;
  return w;
}
function action(w, overrides = {}) {
  return m.createCommittedActionV4({ rootId: `test_${rootSeq++}`, actorId: 'hero', skillId: 'candidate_probe',
    slot: 'Q', baseKind: 'S', nativeElement: 'light', tags: ['spell'], targetId: w.enemies[0].id,
    frame: w.frame, windupFrames: 1, totalActionFrames: 2, committedStartupPaid: 0,
    routeMultiplier: 1, effectiveSkillLevel: 1, ...overrides });
}
function hit(w, act = action(w), scale = 1) {
  const queue = [], events = [];
  m.executeSingleHitAgainstEnemyV4(w, act, w.enemies[0], queue, events, scale);
  return { queue, events };
}
function gear(overrides = {}) {
  return { triggerId: 'hero:arc', ownerId: 'hero', effectId: 'proc_arc_bolt', hook: 'on_effective_hit',
    allowedBases: ['S'], independentManaCost: 0, baseChance: 1, personalIcdFrames: 0,
    sourceSlotOrder: 1, maxDepth: 1, damageScalar: 100, element: 'light', ...overrides };
}
function object(w, overrides = {}) {
  return { uid: `obj_${rootSeq++}`, kind: 'sentry', ownerId: 'hero', carrierId: null,
    pos: { x: 2, y: 0 }, spawnFrame: 0, endFrame: 1000, periodFrames: 12, nextTickFrame: w.frame,
    maxCountGroup: 'test', maxGroupInstances: 10, element: 'light', basePulseScalar: 1,
    gearPulseCarrierBase: 200, radius: 4, remainingCharges: null, terminationReason: null, ...overrides };
}
function pulses(w) {
  const queue = [];
  m.stepPersistentObjectPulsesV43(w, queue);
  return queue;
}
function ailment(mastery, base = 100) {
  return { instanceId: mastery === '2B' ? 'plague_test' : 'bleed_test',
    element: mastery === '2B' ? 'poison' : 'phys', unamplifiedBasePerSec: base,
    remainingFrames: 125, dotMultiplier: 1 };
}
try {
  // Direct candidates preserve the actual component carrier/weight, not final damage or route multipliers.
  const w = world();
  w.hero.spellAddedFlat = [0, 0, 0, 40, 0, 0];
  const base = 24 + 4.5 * (w.build.level - 1) + 40;
  const act = action(w, { routeMultiplier: 9, effectiveness: 0.7, segmentWeight: 0.4 });
  let out = hit(w, act, 0.85);
  assert.deepEqual(out.queue.map(e => e.hook), ['on_effective_hit']);
  assert.equal(out.queue[0].carrierBase, base);
  assert.equal(out.queue[0].effectiveness, 0.7);
  assert.equal(out.queue[0].segmentWeight, 0.4 * 0.85);
  assert.equal(out.queue[0].rootId, act.rootId);
  w.hero.globalCritChance = 1;
  let crit;
  for (let i = 0; i < 20 && !crit; i++) crit = hit(w).queue.find(e => e.hook === 'on_crit');
  assert.ok(crit, 'real crits must offer on_crit');
  w.enemies[0].life = 1;
  out = hit(w);
  assert.equal(out.queue.filter(e => e.hook === 'on_kill').length, 1);
  assert.equal(out.queue.find(e => e.hook === 'on_kill').hasValidTarget, true, 'last kill still anchors kill effects');
  assert.deepEqual(hit(w).queue, [], 'dead target cannot duplicate kill credit');
  for (const owner of ['summon', 'clone', 'mercenary']) {
    const nonHero = world();
    nonHero.enemies[0].life = 1;
    assert.deepEqual(hit(nonHero, action(nonHero, { actorId: owner, ownerId: owner })).queue, []);
  }
  const inherited = world();
  inherited.enemies[0].life = 1;
  const inhQueue = hit(inherited, action(inherited, { tags: ['inherited_tactic'] })).queue;
  assert.ok(inhQueue.some(e => e.hook === 'on_effective_hit'), 'legacy inheritance offers are retained');
  assert.ok(inhQueue.every(e => e.hook !== 'on_kill' && e.hook !== 'on_ailment_catalysis'));

  const dual = world('6C');
  dual.hero.weaponMainPhys = 100;
  dual.hero.weaponOffPhys = 30;
  dual.hero.weaponMainLocalFlat = dual.hero.weaponOffLocalFlat = Array(6).fill(0);
  dual.hero.weaponMainLocalEd = dual.hero.weaponOffLocalEd = 0;
  const off = action(dual, { skillId: '6c_phantom_assault', baseKind: 'W', nativeElement: 'phys' });
  off.currentSegment = 1;
  out = hit(dual, off);
  assert.equal(out.queue[0].carrierBase, 30);
  assert.equal(out.queue[0].segmentWeight, 0.65);
  for (const [baseKind, nativeElement, mastery] of [['S', 'magic', '2C'], ['S', 'phys', '5C']]) {
    const explicit = world(mastery);
    out = hit(explicit, action(explicit, { skillId: mastery === '2C' ? '2c_doom_rupture' : '5c_hymn_crescendo', baseKind, nativeElement }), 0.85);
    assert.equal(out.queue[0].segmentWeight, 0.85);
  }

  // Collision ownership survives projectile transport; hits keep the batch root, component weights and actual kill credit.
  for (const ownerId of ['hero', 'summon']) {
    const pw = world();
    pw.enemies[0].life = 1;
    const batch = m.spawnProjectileBatchV4({ batchId: 'b', rootId: 'projectile_root', ownerId,
      origin: { x: 0, y: 0 }, targetPos: { x: 2, y: 0 }, speedPerFrame: 2.5, count: 1,
      routeMultiplier: 1, pierce: 0, chain: 0, skillId: 'probe', slot: 'Q', baseKind: 'S',
      nativeElement: 'light', effectiveness: 0.8, segmentWeight: 0.5 });
    const collision = m.stepProjectilesOneFrameV4({ projectiles: batch.projectiles, trackers: { b: batch.tracker },
      enemies: pw.enemies, ownerPos: pw.hero.pos });
    assert.equal(collision.hits[0].ownerId, ownerId);
    const queue = [];
    m.resolveProjectileHitsV4(pw, collision.hits, queue, []);
    assert.equal(queue.filter(e => e.hook === 'on_kill').length, ownerId === 'hero' ? 1 : 0);
    if (ownerId === 'hero') {
      assert.ok(queue.every(e => e.rootId === 'projectile_root' && e.segmentWeight === 0.5 && e.effectiveness === 0.8));
      assert.ok(queue.every(e => e.carrierBase === 24 + 4.5 * (pw.build.level - 1)));
    } else assert.deepEqual(queue, []);
    m.resolveProjectileHitsV4(pw, collision.hits, queue, []);
    assert.ok(queue.filter(e => e.hook === 'on_kill').length <= 1);
  }

  // Native secondary damage is not another hit/crit/kill, and empty or unpaid extraction offers no catalysis.
  for (const mastery of ['2B', '4B']) {
    const cw = world(mastery);
    const tags = mastery === '4B' ? ['attack', 'life_paid_ok'] : ['spell'];
    const ca = action(cw, { tags });
    assert.ok(!hit(cw, ca).queue.some(e => e.hook === 'on_ailment_catalysis'), `${mastery} empty`);
    cw.enemies[0].ailments = [ailment(mastery)];
    const successful = action(cw, { tags });
    out = hit(cw, successful);
    assert.deepEqual(out.queue.map(e => e.hook), ['on_effective_hit', 'on_ailment_catalysis']);
    assert.equal(out.queue[1].gearOnly, true);
    assert.equal(out.queue[1].rootId, successful.rootId);
    assert.ok(!hit(cw, successful).queue.some(e => e.hook === 'on_ailment_catalysis'), `${mastery} once per root`);
    const killed = world(mastery);
    killed.enemies[0].life = 1000;
    killed.enemies[0].ailments = [ailment(mastery, 1e9)];
    const death = hit(killed, action(killed, { tags, routeMultiplier: 0.01 }));
    assert.equal(killed.enemies[0].life, 0);
    assert.deepEqual(death.queue.map(e => e.hook), ['on_effective_hit', 'on_ailment_catalysis'], `${mastery} native secondary kill grants no on_kill`);
    const directKill = world(mastery);
    directKill.enemies[0].life = 1;
    directKill.enemies[0].ailments = [ailment(mastery)];
    const directHooks = hit(directKill, action(directKill, { tags })).queue.map(e => e.hook);
    assert.ok(directHooks.includes('on_kill'));
    assert.ok(!directHooks.includes('on_ailment_catalysis'), `${mastery} dead target has no effective extraction`);
    const immune = world(mastery);
    immune.enemies[0].ailments = [ailment(mastery)];
    immune.enemies[0].resistances[mastery === '2B' ? 4 : 0] = 100;
    const immuneHooks = hit(immune, action(immune, { tags, nativeElement: 'light' })).queue.map(e => e.hook);
    assert.deepEqual(immuneHooks, ['on_effective_hit'], `${mastery} zero secondary damage cannot offer catalysis`);
  }
  const unpaid = world('4B');
  unpaid.enemies[0].ailments = [ailment('4B')];
  assert.ok(!hit(unpaid).queue.some(e => e.hook === 'on_ailment_catalysis'));
  const right = world('2B', 'R');
  right.enemies[0].ailments = [ailment('2B')];
  assert.ok(!hit(right).queue.some(e => e.hook === 'on_ailment_catalysis'));

  // One inheritance offer/frame, one equipment offer/object/natural pulse, first effective target only.
  const pulse = world();
  pulse.triggers = [gear(), gear({ triggerId: 'inheritance', effectId: undefined })];
  pulse.enemies.push(mkDummyEnemyV46('e2', 1e9, 3));
  pulse.persistentObjects = [object(pulse), object(pulse)];
  const first = pulses(pulse);
  assert.equal(first.length, 2);
  assert.deepEqual(first.map(e => e.gearOnly), [false, true]);
  assert.deepEqual(first.map(e => e.effectiveness), [1, 0.35]);
  assert.ok(first.every(e => e.gearPulse && e.targetId === 'e' && e.hook === 'on_effective_hit' && e.carrierBase === 200));
  assert.notEqual(first[0].rootId, first[1].rootId);
  function evaluate(candidateEvent, trigger, seed = 480014) {
    const book = m.createTriggerBookkeepingV4();
    const result = m.evaluateTriggerQueueStepV4({ candidateEvent, triggers: [trigger], book,
      currentMana: 100, usableMaxMana: 100, rngStreams: m.createRngStreamsV4(seed), nextEventSeq: () => 1 });
    return { result, book };
  }
  for (let seed = 1; seed <= 50; seed++) {
    const mixedGear = evaluate(first[0], gear(), seed);
    const equipmentOnly = evaluate(first[1], gear(), seed);
    const weightedDirect = evaluate({ ...first[0], originKind: 'direct_action', effectiveness: 0.35 }, gear(), seed);
    assert.equal(mixedGear.result.fired.length, weightedDirect.result.fired.length, 'mixed pulse applies 0.35 exactly once');
    assert.equal(equipmentOnly.result.fired.length, weightedDirect.result.fired.length, 'gear-only pulse applies 0.35 exactly once');
    assert.deepEqual(mixedGear.result.nextRng, weightedDirect.result.nextRng);
  }
  const inheritanceTrigger = gear({ triggerId: 'inheritance', effectId: undefined });
  assert.equal(evaluate(first[0], inheritanceTrigger).result.fired.length, 1, 'inheritance retains full probability');
  assert.equal(evaluate(first[1], inheritanceTrigger).result.fired.length, 0, 'gear-only cannot add inheritance chances');
  const forcedPulse = evaluate(first[0], gear({ baseChance: 3 }));
  assert.equal(forcedPulse.result.fired.length, 1);
  assert.equal(forcedPulse.book.personalIcdEnd['hero:arc'], pulse.frame + 15);
  assert.deepEqual(pulses(pulse), [], 'no extra offer before natural period');
  pulse.frame += 12;
  const second = pulses(pulse);
  assert.equal(second.length, 2);
  assert.notEqual(second[0].rootId, first[0].rootId, 'each pulse owns a bounded root; frame-end cleanup is safe');
  const gearOnly = world();
  gearOnly.triggers = [gear()];
  gearOnly.persistentObjects = [object(gearOnly), object(gearOnly, { gearPulseCarrierBase: undefined, kind: 'orbit' }),
    object(gearOnly, { ownerId: 'summon' }), object(gearOnly, { pos: { x: 100, y: 100 } }),
    object(gearOnly, { basePulseScalar: 0 }), object(gearOnly, { terminationReason: 'active_lossy_detonate' })];
  assert.equal(pulses(gearOnly).length, 1);
  const legacy = world();
  legacy.triggers = [gear({ triggerId: 'inheritance', effectId: undefined })];
  legacy.persistentObjects = [object(legacy), object(legacy, { gearPulseCarrierBase: undefined, kind: 'orbit' })];
  assert.equal(pulses(legacy).length, 1, 'inheritance cadence unchanged without equipment');

  const killEffect = world();
  killEffect.enemies.push(mkDummyEnemyV46('near', 1000, 3));
  killEffect.enemies[0].life = 1;
  killEffect.hero.life = killEffect.hero.maxLife / 2;
  killEffect.triggers = [gear({ effectId: 'proc_kill_soul_feast', hook: 'on_kill', triggerId: 'hero:kill' })];
  const lifeBeforeKill = killEffect.hero.life;
  const generatedKill = hit(killEffect).queue;
  m.drainTriggerQueueV4(killEffect, generatedKill);
  assert.equal(killEffect.triggerBook.counters['hero:kill'].actualExecuted, 1);
  assert.ok(killEffect.enemies[1].life < 1000, 'generated kill preserves the dead target position for soul feast');
  assert.ok(killEffect.hero.life > lifeBeforeKill, 'last direct kill can feed the registered kill effect');
  const spore = world('2B');
  spore.enemies[0].ailments = [ailment('2B')];
  spore.triggers = [gear({ effectId: 'proc_catalysis_spore_bloom', hook: 'on_ailment_catalysis', triggerId: 'hero:spore' })];
  m.drainTriggerQueueV4(spore, hit(spore).queue);
  assert.equal(spore.triggerBook.counters['hero:spore'].actualExecuted, 1, 'generated native catalysis reaches the registered spore effect');

  // Real native creation snapshots the isolated S carrier and never authorizes mines/unrelated deployments.
  for (const [mastery, slot, branch, expected] of [['5A', 'P', 'L', true], ['6A', 'P', 'L', true],
    ['6A', 'P', 'R', false], ['8A', 'P', 'L', true], ['8A', 'Q', 'L', true]]) {
    const nw = world(mastery, branch);
    nw.hero.spellAddedFlat = [0, 0, 0, 17, 0, 0];
    const draft = action(nw, { slot });
    m.getPrimaryMasteryHandlerV4(mastery).customizeActionCreate(nw, m.evaluateSkillPoolsV4(nw.build, nw.hero.softSkills), slot, draft, []);
    assert.ok(nw.persistentObjects.length > 0, mastery);
    const obj = nw.persistentObjects[0];
    assert.equal(obj.gearPulseCarrierBase !== undefined, expected, `${mastery}-${branch} eligibility`);
    if (expected) {
      const snapshot = obj.gearPulseCarrierBase;
      assert.equal(snapshot, 24 + 4.5 * (nw.build.level - 1) + 17);
      nw.hero.spellAddedFlat = Array(6).fill(9999);
      assert.equal(obj.gearPulseCarrierBase, snapshot, 'later equipment changes cannot rewrite deployment carrier');
    }
  }
  for (const [skillId, tags, expected] of [['3b_singularity', [], true], ['unregistered_field', [], false],
    ['3b_singularity', ['inherited_tactic'], false]]) {
    const dw = world('3B');
    dw.activeAction = action(dw, { skillId, tags, spawnsPersistentKind: 'field_hit' });
    m.stepFrameV4(dw, { emitStageProjection: false, choose: () => null });
    assert.equal(dw.persistentObjects[0].gearPulseCarrierBase !== undefined, expected);
  }
  console.log('T14: direct/projectile hit/crit/kill, native catalysis, pulse dual gates and deployment snapshots passed');
} finally { cleanup(); }
