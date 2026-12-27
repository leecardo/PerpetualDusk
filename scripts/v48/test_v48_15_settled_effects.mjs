import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const dir = mkdtempSync(join(tmpdir(), 'v48-settled-'));
let api;
try {
  writeFileSync(join(dir, 'sprites.js'), 'export default {};');
  buildSync({ bundle: true, platform: 'node', outfile: join(dir, 'api.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(dir, 'sprites.js') },
    stdin: { resolveDir: process.cwd(), contents: `
      export * from './src/core-sim/v4/index';
      export * from './src/core-sim/v4/runtime/settledEffectsV48';
      export * from './src/core-sim/v4/runtime/frameCombatResolution';
      export * from './src/core-sim/v4/runtime/dotTacticsAndCatalysisV47';
      export * from './src/core-sim/v4/runtime/gearEffectsV48';
      export * from './src/core-sim/v4/masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43';
      export * from './src/core-sim/v4/hostSession/shellBeltPotionsV4';
      export * from './src/render-stage/v48HitProjection';
      export * from './src/render-stage/v48UnifiedPopAggregator';
    ` } });
  api = createRequire(import.meta.url)(join(dir, 'api.cjs'));
} finally { rmSync(dir, { recursive: true, force: true }); }

const near = (a, b, label) => assert.ok(Math.abs(a - b) <= 1e-6, `${label}: ${a} != ${b}`);
const offensive = hits => hits.filter(h => ['damage', 'dot', 'burst'].includes(h.result));
const sum = hits => hits.reduce((n, h) => n + h.amount, 0);
const effects = () => ({ hits: [], dotTicksV47: [] });
function world(id = '2B', extra = {}, life = 1e7) {
  const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  return api.createInitialBattleWorldV4({ build: mkBuildV46(pm.classId, id, extra),
    rng: api.createRngStreamsV4(480620),
    enemies: [mkDummyEnemyV46('main', life, 2), mkDummyEnemyV46('neighbor', life, 3)] });
}
function checkProjection(w, out, before) {
  api.projectSettledEffectsV48(w, out);
  const rows = out.settledHitsV48 ?? [];
  for (const e of w.enemies) near(sum(offensive(rows).filter(h => h.targetId === e.id)), before.get(e.id) - e.life, `actual loss ${e.id}`);
  const keys = rows.map(h => [h.battle, h.wave, h.frame, h.sequence, h.hitIndex].join('/'));
  assert.equal(new Set(keys).size, rows.length, 'each actual settlement has one key');
  assert.ok(rows.every(h => Number.isFinite(h.amount) && h.amount >= 0));
  const length = rows.length;
  api.projectSettledEffectsV48(w, out);
  assert.equal(rows.length, length, 'incremental projection must not replay');
  return rows;
}
function action(w, skillId, rootId = 'same-root') {
  const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === w.build.primaryMasteryId);
  const sk = Object.values(pm.slots).find(s => s.skillId === skillId) ?? pm.slots.Q;
  return api.createCommittedActionV4({ rootId, actorId: 'hero', ownerId: 'hero', skillId: sk.skillId,
    slot: sk.slot ?? 'Q', baseKind: sk.components[0].baseKind, nativeElement: sk.components[0].nativeElement,
    tags: sk.components[0].tags ?? sk.tags ?? [], targetId: w.enemies[0].id, frame: w.frame,
    windupFrames: 1, totalActionFrames: 6, committedStartupPaid: 0, routeMultiplier: 1,
    effectiveSkillLevel: 12 });
}

// Same frame: natural poison, a real direct hit, catalysis and two-target overkill.
{
  const w = world(); w.frame = 5;
  w.enemies[1].life = 7;
  w.enemies[0].ailments = [{ instanceId: 'plague_seed_actual', element: 'poison',
    unamplifiedBasePerSec: 100, remainingFrames: 80, dotMultiplier: 1, tickProgress: 4 }];
  const before = new Map(w.enemies.map(e => [e.id, e.life]));
  const out = effects(), events = [];
  const act = action(w, '2b_miasma_corpse_blast');
  api.collectFrameEffectsV48(w, out, () => {
    api.stepEnemyAilmentsV4(w, out);
    api.executeSingleHitAgainstEnemyV4(w, act, w.enemies[0], [], events, 1, out);
    api.applyOffenseDamageV48(w, w.enemies[1], 1e9, 'poison', undefined,
      { result: 'burst', subtype: 'catalyst', rootId: act.rootId });
  });
  const seq = w.nextEventSeq;
  const rows = checkProjection(w, out, before);
  assert.equal(w.nextEventSeq, seq, 'projection uses local sequence, not world sequence');
  for (const kind of ['damage', 'dot', 'burst']) assert.ok(rows.some(h => h.result === kind), kind);
  assert.equal(rows.filter(h => h.targetId === 'neighbor').at(-1).amount, 7);
  const dot = rows.find(h => h.result === 'dot');
  assert.equal(dot.sourceId, 'plague_seed_actual');
  assert.ok(rows.some(h => h.rootId === act.rootId));
  assert.equal(dot.x, 2);
  const pops = new api.UnifiedCombatPopAggregatorV48(768, new Set(), () => {});
  pops.tick(0, 1, rows.map(api.projectHitV48).filter(Boolean));
  pops.clear(true);
  near(pops.omitted + pops.displayed, sum(rows), 'omitted visuals retain unrounded ledger');
  assert.equal(w.enemies[1].life, 0);
}

// Consume already-settled gear / native defense facts, not another damage application.
{
  const w = world(), out = effects();
  const before = new Map(w.enemies.map(e => [e.id, e.life]));
  api.collectFrameEffectsV48(w, out, () => {
    api.applyOffenseDamageV48(w, w.enemies[0], 3.25, 'cold', undefined,
      { triggerId: 'hero:item-uid:frost', effectId: 'proc_frost_nova', sourceId: 'item-uid' });
    api.applyOffenseDamageV48(w, w.enemies[0], 4.5, 'phys', undefined,
      { effectId: 'blade_parry_counter', rootId: 'def_1' });
    api.applyOffenseDamageV48(w, w.enemies[0], 5.75, 'phys', undefined,
      { kind: 'clone', sourceId: 'clone_instance_1' });
    api.applyOffenseDamageV48(w, w.enemies[0], 1.125, 'light', undefined,
      { kind: 'inheritance', sourceId: 'inh_instance_1' });
  });
  api.recordVitalV48(out, 9.5, 'potion');
  api.recordVitalV48(out, -2.5, '4b_rend');
  api.recordAbsorptionV48(out, 20, 13.5, 'incoming');
  api.recordAbsorptionV48(out, 13.5, 30, 'grant_is_not_absorb');
  const rows = checkProjection(w, out, before);
  assert.deepEqual(rows.slice(0, 4).map(h => h.source.kind), ['gear', 'counter', 'clone', 'inheritance']);
  const gear = rows[0];
  assert.equal(gear.source.triggerId, 'hero:item-uid:frost');
  assert.equal(gear.element, 'cold');
  assert.deepEqual(rows.slice(4).map(h => [h.result, h.amount]), [['heal', 9.5], ['payment', 2.5], ['absorb', 6.5]]);
  assert.equal(api.projectHitV48(rows.at(-1)), undefined);
  const snapshot = structuredClone(w);
  api.projectSettledEffectsV48(w, out);
  assert.deepEqual(w, snapshot);
  assert.throws(() => api.projectSettledEffectsV48(w, { hits: [{ targetId: 'main', source: 'action', damage: NaN }] }), /Invalid settled amount/);
}

// Healing is clamped independently of payment, even when their net change is zero.
{
  const w = world('4B'), out = effects();
  w.hero.life = w.hero.maxLife - 10;
  api.collectFrameEffectsV48(w, out, () => {
    api.setHeroLifeV48(w, w.hero.maxLife, 'effective_heal');
    api.setHeroLifeV48(w, w.hero.life - 10, 'actual_payment');
  });
  api.projectSettledEffectsV48(w, out);
  assert.deepEqual(out.settledHitsV48.map(h => [h.result, h.amount]), [['heal', 10], ['payment', 10]]);
  assert.equal(out.hits.length, 0, 'vitals never inflate old damage totals');
  const c = { tick: 1, hero: { hp: 95, maxHp: 100 }, belt: { heal: 1 }, offenseEffectsV48: out };
  api.useBeltPotionV4(c, 'hero', 'heal', true);
  api.projectSettledEffectsV48(w, out);
  assert.equal(out.settledHitsV48.at(-1).amount, 5);
  assert.equal(out.settledHitsV48.at(-1).sourceId, 'potion_heal');
}

// Every mastery and both branches: per-frame actual losses, no total-life fallback.
let frames = 0;
const kinds = new Set(), results = new Set();
for (const pm of api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
  for (const branchChoice of ['L', 'R']) {
    const w = world(pm.masteryId, { branchChoice });
    w.hero.life = w.hero.maxLife * 0.5;
    for (let i = 0; i < 180; i++) {
      const before = new Map(w.enemies.map(e => [e.id, e.life])), out = effects();
      api.stepFrameV4(w, { shellEffects: out, emitStageProjection: i % 2 === 0 });
      for (const h of checkProjection(w, out, before)) { kinds.add(h.source.kind); results.add(h.result); }
      frames++;
    }
  }
}
for (const kind of ['hero', 'resident', 'summon', 'clone']) assert.ok(kinds.has(kind), `real settlement source ${kind}`);
for (const result of ['damage', 'dot', 'burst', 'heal', 'payment']) assert.ok(results.has(result), `real settlement result ${result}`);

// Mixed inheritances and feedback-off paired worlds keep state/RNG/event streams identical.
let inheritanceHits = 0;
for (const [secondaryMasteryId, inheritanceChoiceId] of [
  ['5C', '5c_inh_wrath_aura'], ['6C', '6c_inh_shadow_clone'], ['2B', '2b_inh_venom'],
]) {
  const sec = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === secondaryMasteryId);
  const extra = { secondary: { kind: 'dual_class', secondaryClassId: sec.classId, secondaryMasteryId,
    inheritanceChoiceId, transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 15, k: 0 } };
  const w = world('1A', extra), control = world('1A', extra);
  for (let i = 0; i < 100; i++) {
    const before = new Map(w.enemies.map(e => [e.id, e.life]));
    const out = { hits: [] }, hidden = effects();
    api.stepFrameV4(w, { shellEffects: out });
    api.stepFrameV4(control, { shellEffects: hidden, emitStageProjection: false });
    const rows = checkProjection(w, out, before);
    inheritanceHits += rows.filter(h => h.source.kind === 'inheritance' || h.source.kind === 'clone').length;
    if (secondaryMasteryId === '2B') {
      for (const h of rows.filter(h => h.result === 'dot' && h.sourceId.startsWith('sec_ven_'))) {
        assert.equal(h.source.kind, 'inheritance');
      }
    }
    assert.deepEqual(w, control, 'feedback does not change world/RNG/event stream');
  }
}
assert.ok(inheritanceHits > 0);

// Legacy defense recorder owns native counter; the offense wrapper must not duplicate it.
{
  const w = world('4A'), out = effects(), enemy = w.enemies[0];
  const before = enemy.life;
  api.collectFrameEffectsV48(w, out, () => {
    const damage = api.applyConvertedSecondaryDamageV43(w, enemy, 18, 'phys', undefined, { kind: 'counter' });
    out.hits.push({ targetId: enemy.id, source: 'secondary', rootId: 'def_native', effectId: 'blade_parry_counter', damage });
  }, { kind: 'counter' });
  api.projectSettledEffectsV48(w, out);
  assert.equal(out.settledHitsV48.length, 1);
  near(out.settledHitsV48[0].amount, before - enemy.life, 'native counter exactly once');
  assert.equal(out.settledHitsV48[0].source.kind, 'counter');
}

// Host merc results come from the actual strike and never from unaccounted enemy HP differences.
const m = await loadBalanceCoreModule();
let mercHits = 0;
for (const id of ['2B', '4B', '6C', '8C']) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  const { c, w, runtime, chronicle } = createScenarioFixture(m, { pm, branch: 'L', tier: 'rare', mode: 'solo_boss', seed: 480620 });
  for (let i = 0; i < 100; i++) {
    m.stepLiveCombatTickV4(chronicle, runtime);
    for (const h of c.offenseEffectsV48?.settledHitsV48 ?? []) {
      if (h.source.kind === 'merc') { mercHits++; assert.ok(h.amount > 0); }
    }
    assert.ok(w.enemies.every(e => Number.isFinite(e.life)));
  }
}
assert.ok(mercHits > 0, 'host must append actual mercenary settlements');
{
  const w = world('4A');
  const triggerId = 'hero:ring:riposte';
  const effectId = 'proc_parry_riposte';
  api.executeGearEffectV48(w, { targetId: 'main', carrierBase: 200, rootId: 'riposte' },
    { triggerId, effectId, damageScalar: 90 }, effects());
  const before = new Map(w.enemies.map(e => [e.id, e.life]));
  const out = effects();
  for (let i = 0; i < 5; i++) { w.frame++; api.stepEnemyAilmentsV4(w, out); }
  const rows = checkProjection(w, out, before);
  assert.ok(rows.length > 0);
  assert.ok(rows.every(h => h.result === 'dot' && h.source.kind === 'gear'
    && h.source.triggerId === triggerId && h.source.effectId === effectId), 'riposte bleed keeps gear attribution');
}
console.log(`V48 T20 settled effects passed: ${frames} core frames, ${mercHits} actual host merc strikes; overkill/DoT/burst/vitals/omission/unique keys conserved`);
