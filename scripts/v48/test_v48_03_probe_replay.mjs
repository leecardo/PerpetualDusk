import assert from 'node:assert/strict';
import { BALANCE_SEEDS, createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { attachDecisionTrace } from './decisionTrace.mjs';

// Wave IDs are module-scoped. Start both streams at wave 1 rather than normalizing IDs.
const control = await loadBalanceCoreModule();
const observed = await loadBalanceCoreModule('probe');
function replay(m, id, branch, expected) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  const { runtime, chronicle, c, w } = createScenarioFixture(m, {
    pm, branch, mode: 'waves', tier: 'graduation', seed: BALANCE_SEEDS[0],
  });
  const trace = {};
  const sample = expected && attachDecisionTrace(m, w, pm, trace);
  const frames = [];
  const step = runtime.stepLiveFrame.bind(runtime);
  let results;
  runtime.stepLiveFrame = (...args) => {
    const result = step(...args);
    results.push(structuredClone({ telemetry: result.telemetry, effects: result.effects }));
    return result;
  };
  for (let i = 0; i < 1500; i++) {
    results = [];
    const enemies = c.enemies, busy = Boolean(w.activeAction);
    m.stepLiveCombatTickV4(chronicle, runtime);
    sample?.(enemies !== c.enemies, busy);
    const frame = structuredClone({ tick: c.tick, frame: w.frame, results, rng: w.rng, action: w.activeAction,
      life: w.hero.life, mana: w.hero.mana, secondary: w.hero.secondaryResource, belt: c.belt,
      event: w.nextEventSeq, root: w.nextRootSeq, defense: c.defenseEvents, cooldowns: w.cooldownEndFrames,
      enemies: w.enemies.map(e => [e.id, e.life]) });
    if (expected) assert.deepEqual(frame, expected[i], `${pm.masteryId}-${branch} first divergence at ${i + 1}F`);
    else frames.push(frame);
  }
  if (expected) assert.ok(trace.engagedFrames > 0);
  else assert.ok(frames.every(f => f.results.length > 0));
  return frames;
}
for (const route of ['3A-R', '4A-L', '6C-L', '2B-L']) {
  const [id, branch] = route.split('-');
  replay(observed, id, branch, replay(control, id, branch));
  console.log(route, '1500F identical');
}
