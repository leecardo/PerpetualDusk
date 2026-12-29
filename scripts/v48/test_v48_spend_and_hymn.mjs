import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/hostSession/manualSkillPreemptV43';
  export * from './src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44';
  export { skillGuide } from './src/ui-shell/controllers/skillGuide';
  export { primaryNumbersHtml } from './src/ui-shell/controllers/masteryNumbers';
`);
function world(id, branch, held, life = 1e6) {
  const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  const w = api.createInitialBattleWorldV4({
    build: buildCanonicalHeroBuild(api, pm, branch, 75), rng: api.createRngStreamsV4(2),
    enemies: [life, 1e6].map((hp, i) => ({ id: 'AB'[i], x: 2 + i, y: 0, life: hp, maxLife: 1e6,
      resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false })),
  });
  Object.assign(w.hero, { mana: 200, manaRegenPerSec: 0, secondaryResource: held });
  for (const s of ['P', 'T', 'U']) w.cooldownEndFrames[pm.slots[s].skillId] = 50;
  return w;
}

function verifySpend() {
  for (const [id, branch, cost, discount] of [['6B', 'L', 2], ['6B', 'R', 6], ['4A', 'R', 4], ['4A', 'L', 3, true], ['5C', 'L', 1]]) {
    for (const route of ['default', 'host', 'manual']) for (const held of new Set([0, cost - 1, cost])) {
      const w = world(id, branch, held);
      if (discount) w.hero.whirlwind4ARageDiscountEndFrame = 2;
      const label = `${id}-${branch} ${route} ${held}/${cost}`;
      if ((id === '6B' || id === '5C') && route === 'host') {
        const outcomes = api.evaluateDecisionPointSlotOutcomesV44({ worldBeforeOrAtDecision: w, wasIdleAtDecisionStart: true, chosenSlot: 'P' });
        assert.equal(outcomes.find(o => o.slot === 'Q').nonCastReason,
          held >= cost ? 'preempted_by_higher_priority' : 'secondary_resource_unmet', label);
      }
      if (route === 'manual') {
        const slot = api.prepareManualSkillPreemptionBeforeStepV43(w, { queuedManualSkill: 'chain_light', tick: 0 });
        assert.equal(slot, held >= cost ? 'Q' : null, label);
      }
      api.stepFrameV4(w, route === 'default' ? {} : { choose: () => ({ slot: 'Q', multiplier: 1 }) });
      assert.equal(w.activeAction?.slot === 'Q', held >= cost, label);
      if (held < cost) {
        assert.equal(w.hero.mana, 200, label);
        assert.equal(w.hero.secondaryResource, held, label);
      } else {
        assert.ok(w.hero.mana < 200 && w.hero.secondaryResource >= 0 && w.hero.secondaryResource < held, label);
      }
    }
  }
}

function hymn(held, life) {
  const w = world('5C', 'L', held, life);
  api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1.45 }) });
  return w;
}
function hitB(w) {
  while (w.frame < 20) api.stepFrameV4(w, { choose: () => null });
  return 1e6 - w.enemies[1].life;
}
function pulse(life) {
  const w = world('5C', 'L', 0, life);
  w.hero.hymnTrinityActiveV46 = true;
  w.hero.hymnWrathNextPulseFrameV46 = 1;
  api.stepFrameV4(w, { choose: () => null });
  return 1e6 - w.enemies[1].life;
}
try {
  verifySpend();
  const full = hitB(hymn(4));
  assert.ok(full > hitB(hymn(1)));
  const pending = hymn(4);
  const other = hymn(1);
  assert.equal(pending.activeAction.rootId, other.activeAction.rootId);
  assert.equal(hitB(pending), full, 'interleaved worlds must not overwrite syllables');
  assert.equal(hitB(hymn(4, 1)), full, 'Q killing A must not amplify the same wave against B');
  assert.ok(hitB(hymn(4, 0)) > full, 'a genuinely isolated enemy still takes the focused hit');
  assert.ok(pulse(1e6) > 0);
  assert.equal(pulse(1), pulse(1e6), 'a pulse killing A must not amplify its hit against B');
  const guide = api.skillGuide['5C'];
  assert.match(guide.P, /4.*音节/);
  assert.match(guide.T, /恢复.*生命/);
  const html = api.primaryNumbersHtml(api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '5C'));
  assert.match(html, /4音节/);
  assert.match(html, /恢复.*生命/);
  assert.doesNotMatch(html, /上限3|90F|冷却-25帧|护盾底值/);
  console.log('PASS: secondary resource gates, concurrent hymns, Q and aura target order');
} finally { cleanup(); }
