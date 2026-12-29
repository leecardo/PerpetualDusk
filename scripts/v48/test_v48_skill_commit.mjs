import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43();
const mastery = id => api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === id);
const enemy = id => ({ id, x: id === 'A' ? 2 : 10, y: 0, life: 1e6, maxLife: 1e6, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false });
const world = build => api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(2), enemies: [enemy('A')] });
const force = slot => ({ choose: ready => ready(slot) ? { slot, multiplier: 1 } : null });

function testCorpses() {
  const pm = mastery('2B');
  for (const branch of ['L', 'R']) for (const host of [false, true]) {
    for (const mana of [100, 0]) for (const present of [true, false]) {
      const w = world(buildCanonicalHeroBuild(api, pm, branch, 75));
      Object.assign(w.hero, { mana, manaRegenPerSec: 0 });
      for (const slot of ['P', 'T', 'U']) w.cooldownEndFrames[pm.slots[slot].skillId] = 50;
      if (present) api.spawnBattlefieldCorpseV4(w.corpses, 'c', 'natural_enemy', 0, { x: 1, y: 0 });
      api.stepFrameV4(w, host ? force('Q') : {});
      const cast = mana > 0 && (branch === 'L' || present);
      const label = `2B-${branch} host=${host} mana=${mana} corpse=${present}`;
      assert.equal(w.activeAction?.slot === 'Q', cast, label);
      assert.equal(w.hero.mana, mana - (cast ? pm.slots.Q.manaCost : 0), label);
      assert.equal(w.corpses.some(c => c.consumedByEventSeq !== null), cast && branch === 'R', label);
    }
  }
}

function inheritedWorld(meta) {
  const build = buildCanonicalHeroBuild(api, mastery('8A'), 'L', 75);
  build.secondary = { kind: 'dual_class', secondaryClassId: mastery(meta.sourceMasteryId).classId,
    secondaryMasteryId: meta.sourceMasteryId, inheritanceChoiceId: meta.choiceId, transmutationChannels: [] };
  build.secondaryPoints.inh = 5;
  return world(build);
}

function testTiming() {
  for (const meta of Object.values(api.INHERITED_T_REPLACEMENT_METAS_V44)) {
    const sk = api.getInheritedTSlotReplacementSpecV44(meta.choiceId).replacedSkill;
    for (const immune of [false, true]) {
      const w = inheritedWorld(meta);
      Object.assign(w.hero, { globalFcrPct: 45, globalIasPct: 40, statusActionFrameMult: 1.5, chilledUntil: 80,
        tempChillImmuneEndFrame: immune ? 80 : 0, shieldLocalIasPct: 55, bootLocalIasPct: 65, mainHandLocalIasPct: 25 });
      api.stepFrameV4(w, force('T'));
      const act = w.activeAction;
      assert.equal(act?.skillId, meta.choiceId);
      const frames = api.resolveActionFramesByDomainV43(sk, api.resolveHeroEffectiveSpeedsV44(w), meta.baseKind, 'main');
      assert.equal(act.endFrame - act.startFrame, frames, `${meta.choiceId} immune=${immune}`);
      assert.equal(act.interruptibleFrames, sk.interruptibleFrames, meta.choiceId);
      assert.equal(act.allowMidSequenceRetarget, sk.allowMidSequenceRetarget, meta.choiceId);
    }
  }
}

function testReserve() {
  const meta = api.INHERITED_T_REPLACEMENT_METAS_V44['3b_inh_gravity'];
  for (const host of [false, true]) for (const mana of [20, 21]) {
    const w = inheritedWorld(meta);
    Object.assign(w.hero, { mana, manaRegenPerSec: 0, manaTacticalFloor: 4 });
    w.tacticsPolicy = { ...w.tacticsPolicy, manaReserveFloor: 7 };
    for (const slot of ['P', 'Q', 'U']) w.cooldownEndFrames[mastery('8A').slots[slot].skillId] = 50;
    api.stepFrameV4(w, host ? force('T') : {});
    const enough = mana >= meta.manaCost + 7;
    assert.equal(w.hero.mana, enough ? 7 : mana, `inherited T reserve: host=${host}, mana=${mana}`);
    assert.equal(w.activeAction?.skillId === meta.choiceId, enough);
  }
}

function testRetarget() {
  const w = inheritedWorld(api.INHERITED_T_REPLACEMENT_METAS_V44['1b_inh_bipolar']);
  w.enemies.push(enemy('B'));
  api.stepFrameV4(w, force('T'));
  const action = w.activeAction;
  assert.equal(action.targetId, 'A');
  while (w.frame < action.nextHitFrame && !action.currentSegment) api.stepFrameV4(w, { choose: () => null });
  assert.equal(action.currentSegment, 1);
  w.enemies[0].life = 0;
  const secondHit = action.nextHitFrame;
  while (w.frame < secondHit) api.stepFrameV4(w, { choose: () => null });
  assert.equal(action.targetId, 'B');
  assert.equal(action.currentSegment, 2);
}

try {
  testTiming();
  testReserve();
  testRetarget();
  testCorpses();
  console.log('PASS inherited T speed, immunity, mana reserve and retarget; 2B corpse and mana gates');
} finally { cleanup(); }
