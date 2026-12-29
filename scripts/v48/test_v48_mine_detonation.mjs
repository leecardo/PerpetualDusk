import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/hostSession/manualSkillPreemptV43';
  export * from './src/core-sim/v4/hostSession/shellMasteryTacticsV43';
  export * from './src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44';
`);
const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '6A');
function world(branch = 'R') {
  const w = api.createInitialBattleWorldV4({
    build: buildCanonicalHeroBuild(api, pm, branch, 75), rng: api.createRngStreamsV4(2),
    enemies: ['trash', 'boss'].map((id, i) => ({ id, x: 2 + i, y: 0, life: 1e5, maxLife: 1e5,
      isEliteOrBoss: !!i, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false })),
  });
  Object.assign(w.hero, { mana: 200, manaRegenPerSec: 0 });
  return w;
}
function cast(w, slot) {
  const shellEffects = { hits: [] };
  api.stepFrameV4(w, { shellEffects, choose: () => slot && { slot, multiplier: 1 } });
  return shellEffects.hits;
}
const manualQ = w => api.prepareManualSkillPreemptionBeforeStepV43(w, { queuedManualSkill: 'chain_light', tick: w.frame });
const snap = w => api.captureLiveMasteryTacticalSnapV43(w, {}, { activeSentries: 3 });
try {
  const empty = world();
  cast(empty, 'Q');
  assert.equal(empty.hero.mana, 200, 'no mine: Q must not spend 16 mana');
  assert.equal(empty.activeAction, null);
  assert.equal(manualQ(empty), null);
  assert.equal(snap(empty).constructCount, 0, 'ignore previous HUD count');
  assert.equal(api.evaluateDecisionPointSlotOutcomesV44({ worldBeforeOrAtDecision: empty,
    wasIdleAtDecisionStart: true, chosenSlot: 'P' }).find(s => s.slot === 'Q').nonCastReason, 'no_valid_target_or_cap_full');
  for (const slot of ['P', 'T', 'U']) empty.cooldownEndFrames[pm.slots[slot].skillId] = 50;
  api.stepFrameV4(empty);
  assert.notEqual(empty.activeAction?.slot, 'Q', 'default fallback must also check mines');

  const left = world('L');
  cast(left, 'Q');
  assert.equal(left.activeAction?.slot, 'Q');
  for (let i = 0; i < 16; i++) cast(left, null);
  assert.ok(left.enemies[0].life < 1e5, 'left branch has direct damage without a sentry');

  for (const state of ['last pulse', 'expired', 'no future pulse', 'armed']) {
    const w = world();
    cast(w, 'P');
    const mine = w.persistentObjects[0];
    assert.equal(mine.nextTickFrame - w.frame, 8);
    assert.equal(mine.periodFrames, 13);
    const previous = w.activeAction;
    w.hero.retargeted6ATargetId = 'boss';
    if (state === 'last pulse') Object.assign(mine, { nextTickFrame: 2, remainingCharges: 1 });
    if (state === 'expired') mine.endFrame = 2;
    if (state === 'no future pulse') mine.nextTickFrame = mine.endFrame;
    const mana = w.hero.mana;
    const armed = state === 'armed';
    assert.equal(manualQ(w), armed ? 'Q' : null, state);
    if (!armed) assert.equal(w.activeAction, previous, 'invalid Q must not interrupt P');
    w.activeAction = null;
    const hits = cast(w, 'Q');
    assert.equal(w.hero.mana, mana - (armed ? 16 : 0), state);
    assert.equal(snap(w).constructCount, 0, state);
    assert.deepEqual(hits.filter(h => h.source === 'instant').map(h => h.targetId), armed ? ['boss'] : [], state);
    if (armed) assert.equal(hits[0].damage, 1e5 - w.enemies[1].life);
    if (state === 'last pulse') assert.equal(hits.filter(h => h.source === 'pulse').length, 2);
  }
  const wave = world();
  cast(wave, 'P');
  wave.persistentObjects.push({ ...wave.persistentObjects[0], uid: 'second' });
  wave.hero.retargeted6ATargetId = 'boss';
  wave.enemies[1].life = 1;
  wave.activeAction = null;
  const targets = cast(wave, 'Q').filter(h => h.source === 'instant');
  assert.equal(targets.find(h => h.targetId === 'boss')?.damage, 1);
  assert.ok(targets.find(h => h.targetId === 'trash')?.damage > 0, 'second mine retargets after boss dies');
  console.log('PASS: mine eligibility, manual preemption, tactical snapshot, last pulse and locked target');
} finally { cleanup(); }
