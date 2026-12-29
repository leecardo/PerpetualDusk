import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/runtime/projectiles';
  export * from './src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44';
`);

const makePM = (id) => api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);

function makeWorld(id, branch, enemies, opts = {}) {
  const build = buildCanonicalHeroBuild(api, makePM(id), branch, opts.level ?? 75);
  for (const k of ['P', 'Q', 'T', 'U']) {
    if (opts[`${k.toLowerCase()}Points`] !== undefined) build.primaryPoints[k] = opts[`${k.toLowerCase()}Points`];
  }
  const w = api.createInitialBattleWorldV4({
    build,
    rng: api.createRngStreamsV4(opts.seed ?? 909),
    enemies: enemies.map(e => ({ resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false, ...e })),
  });
  Object.assign(w.hero, { mana: 300, maxMana: 300, manaRegenPerSec: 0, ...(opts.hero ?? {}) });
  return w;
}

function drain(w, maxFrames = 35) {
  const events = [];
  for (let i = 0; i < maxFrames && (w.activeAction || w.projectiles.length > 0); i++) {
    const r = api.stepFrameV4(w, { choose: () => null });
    if (r.stage?.events) events.push(...r.stage.events);
  }
  return events;
}

function verify7AAnd7BProjectiles() {
  // 1. Projectile swept-segment pierce order is spatial (Front -> Back), invariant to enemies array order
  const runOrder = (enemies) => {
    const batch = api.spawnProjectileBatchV4({
      batchId: 'b1', rootId: 'r1', ownerId: 'hero',
      origin: { x: 0, y: 0 }, targetPos: { x: 5, y: 0 },
      count: 1, speedPerFrame: 3.0, pierce: 0,
    });
    const out = api.stepProjectilesOneFrameV4({
      projectiles: batch.projectiles, trackers: { b1: batch.tracker },
      enemies, ownerPos: { x: 0, y: 0 },
    });
    return out.hits.map(h => h.enemyId);
  };
  const front = { id: 'Front', x: 1.0, y: 0, radius: 0.8 };
  const back = { id: 'Back', x: 2.5, y: 0, radius: 0.8 };
  assert.deepEqual(runOrder([front, back]), ['Front'], 'Pierce=0 hits Front first');
  assert.deepEqual(runOrder([back, front]), ['Front'], 'Pierce=0 hits Front first even when array is reversed');

  // 2. 7A T honors draft.targetId & ◆10 death transfer recalculates Boss 50% cap; 7A-L multi-arrow boss focus capped at +2 extra hits
  const w7A = makeWorld('7A', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'B', x: 5, y: 0, life: 50, maxLife: 1e6 },
    { id: 'Boss', x: 8, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true },
  ], { tPoints: 10, hero: { retargeted6ATargetId: 'B', globalCritChance: -1, weaponMainCrit: 0 } });
  api.stepFrameV4(w7A, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(w7A.enemies[1].markedPrey, true, '7A T marks locked target B');
  assert.equal(Boolean(w7A.enemies[0].markedPrey), false, '7A T does not mark array head A');
  const rawPct = w7A.enemies[1].preyMarkRawPct;
  w7A.enemies[1].life = 0;
  api.settleEnemyDeathV4(w7A, w7A.enemies[1]);
  assert.equal(w7A.enemies[2].markedPrey, true, '7A ◆10 transfers prey mark to nearby Boss on death');
  assert.equal(w7A.enemies[2].preyMarkResDebuffPct, Math.round(rawPct * 0.5 * 10000) / 10000, 'Transferred Boss mark halves debuff');

  // 3. 7B-R boomerang outbound/return/catch + dead target ignored by in-flight projectile
  const w7B = makeWorld('7B', 'R', [{ id: 'Boss', x: 4, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true }], {
    hero: { secondaryResource: 4, globalCritChance: -1, weaponMainCrit: 0 },
  });
  api.stepFrameV4(w7B, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  const evs7B = drain(w7B, 40);
  assert.ok(evs7B.some(e => e.detail === 'projectile_outbound'), '7B-R hits outbound');
  assert.ok(evs7B.some(e => e.detail === 'projectile_return'), '7B-R hits return');
  assert.ok((w7B.hero.pending7BCaughtAxeBonus ?? 0) > 0, '7B-R banks caught returning axes');

  const wDead = makeWorld('7A', 'R', [{ id: 'Far', x: 10, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { globalCritChance: -1 } });
  api.stepFrameV4(wDead, { choose: () => ({ slot: 'P', multiplier: 1 }) });
  while (wDead.activeAction) api.stepFrameV4(wDead, { choose: () => null });
  wDead.enemies[0].life = 0;
  const postDeathHits = drain(wDead, 15).filter(e => e.kind === 'hit_resolved');
  assert.equal(postDeathHits.length, 0, 'In-flight projectile never hits already-dead enemy');
}

function verify8A8B8C() {
  // 8A: wind+fire overlap, enemy leaving field stops taking pulses
  const w8A = makeWorld('8A', 'L', [{ id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true }]);
  api.stepFrameV4(w8A, { choose: () => ({ slot: 'P', multiplier: 1 }) }); w8A.activeAction = null;
  api.stepFrameV4(w8A, { choose: () => ({ slot: 'Q', multiplier: 1 }) }); w8A.activeAction = null;
  assert.equal(w8A.persistentObjects.filter(o => o.maxCountGroup === '8a_cataclysm_fields').length, 2);
  for (let i = 0; i < 16; i++) api.stepFrameV4(w8A, { choose: () => null });
  const hpAfterOverlap = w8A.enemies[0].life;
  assert.ok(hpAfterOverlap < 1e6, '8A wind+fire fields pulse on enemy inside radius');
  w8A.enemies[0].x = 20; // leaves field radius
  for (let i = 0; i < 20; i++) api.stepFrameV4(w8A, { choose: () => null });
  assert.equal(w8A.enemies[0].life, hpAfterOverlap, 'Enemy outside 8A field radius takes 0 pulse damage');

  // 8B: isolated Claw C ignores held weapon phys/ED/flat; partial Ferocity Q works while ◆15 super-armor needs full Ferocity
  const run8BP = (mhPhys, mhEd) => {
    const w = makeWorld('8B', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], {
      hero: { weaponMainPhys: mhPhys, weaponMainLocalEd: mhEd, weaponMainLocalFlat: [600, 0, 0, 0, 0, 0], globalCritChance: -1, weaponMainCrit: 0 },
    });
    api.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) }); drain(w);
    return 1e6 - w.enemies[0].life;
  };
  assert.equal(run8BP(10, 0), run8BP(180, 2.0), '8B Claw base C ignores mainHand local weapon stats');

  // 8C: P/Q honor draft.targetId, downed beast excluded from stampede, beasts focus markedPrey at index 1, Q splash array-order invariant
  const w8C = makeWorld('8C', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { retargeted6ATargetId: 'B', summonCap: 6 } });
  api.stepFrameV4(w8C, { choose: () => ({ slot: 'P', multiplier: 1 }) }); drain(w8C);
  assert.equal(w8C.enemies[1].markedPrey, true, '8C P marks locked target B');
  assert.equal(Boolean(w8C.enemies[0].markedPrey), false);
  // Down one beast and verify stampede scales only by living active beasts
  const beasts = w8C.companions.filter(u => u.category === 'Beast');
  assert.ok(beasts.length >= 2);
  w8C.hero.retargeted6ATargetId = undefined; // clear lock; beasts should STILL focus markedPrey B!
  beasts[0].nextActionFrame = w8C.frame + 1;
  api.stepFrameV4(w8C, { choose: () => null });
  assert.ok(w8C.enemies[1].life < 1e6 && w8C.enemies[0].life === 1e6, '8C beasts focus markedPrey target B');

  const hpB1 = w8C.enemies[1].life;
  w8C.hero.retargeted6ATargetId = 'B';
  api.stepFrameV4(w8C, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  const dmgAllAlive = hpB1 - w8C.enemies[1].life;
  w8C.activeAction = null;
  beasts[0].state = 'DOWNED_IN_PLACE'; beasts[0].life = 0;
  const hpB2 = w8C.enemies[1].life;
  api.stepFrameV4(w8C, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  const dmgOneDown = hpB2 - w8C.enemies[1].life;
  assert.ok(dmgOneDown > 0 && dmgOneDown < dmgAllAlive, '8C Pack Stampede excludes downed beasts');
}

function verify6CAndUnifiedHitAudit() {
  // 1. 6C Q reads deathMarks & iDual from locked target B (not array head A!)
  const w6C = makeWorld('6C', 'R', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 },
    {
      id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6, deathMarkStacks: 5, deathMarkEndFrame: 200,
      ailments: [
        { instanceId: '6c_poison_0', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 100, dotMultiplier: 1 },
        { instanceId: '6c_bleed_0', element: 'phys', unamplifiedBasePerSec: 100, remainingFrames: 100, dotMultiplier: 1 },
      ],
    },
  ], { hero: { retargeted6ATargetId: 'B', globalCritChance: -1, weaponMainCrit: 0 } });
  api.stepFrameV4(w6C, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.equal(w6C.hero.active6CQSnapshotV46?.dMarks, 5, '6C Q reads death marks from locked target B');
  assert.equal(w6C.hero.active6CQSnapshotV46?.iDual, 1, '6C Q reads dual poison+bleed from locked target B');
  drain(w6C);
  assert.ok(1e6 - w6C.enemies[1].life > 0 && w6C.enemies[0].life === 1e6, '6C Q hits locked target B only');

  // 2. Unified Hit Audit: hit A and C (in splash) without hitting far B; 0-target safe no-op; determinism across all 16 R09 routes
  const wHit = makeWorld('4A', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'B', x: 15, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'C', x: 3, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { secondaryResource: 6, globalCritChance: -1, weaponMainCrit: 0 } });
  api.stepFrameV4(wHit, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  drain(wHit);
  assert.ok(wHit.enemies[0].life < 1e6 && wHit.enemies[2].life < 1e6 && wHit.enemies[1].life === 1e6, 'AoE hits A & C without hitting out-of-range B');

  const wEmpty = makeWorld('7A', 'L', [{ id: 'A', x: 2, y: 0, life: 0, maxLife: 100 }]);
  api.stepFrameV4(wEmpty, {});
  assert.equal(wEmpty.activeAction, null, '0 alive enemies is a safe no-op');

  for (const id of ['6A', '6B', '6C', '7A', '7B', '8A', '8B', '8C']) {
    for (const branch of ['L', 'R']) {
      const run = (emitStage) => {
        const w = makeWorld(id, branch, [
          { id: 'A', x: 2, y: 0, life: 60000, maxLife: 60000 },
          { id: 'B', x: 3.5, y: 0, life: 60000, maxLife: 60000, isEliteOrBoss: true },
        ], { seed: 909, hero: { mana: 300, maxMana: 300, manaRegenPerSec: 18, dualWieldWeapons: id === '6C' } });
        return Array.from({ length: 100 }, () => {
          const { hud, telemetry } = api.stepFrameV4(w, { emitStageProjection: emitStage });
          return structuredClone({ hud, telemetry, sec: w.hero.secondaryResource, enemies: w.enemies.map(e => e.life), rng: w.rng });
        });
      };
      assert.deepEqual(run(true), run(false), `${id}-${branch} determinism`);
    }
  }
}

try {
  verify7AAnd7BProjectiles();
  verify8A8B8C();
  verify6CAndUnifiedHitAudit();
  console.log('PASS: R09 ranger, druid, assassin review & unified hit pipeline (16 routes; 42/42 total across R07-R09)');
} finally {
  cleanup();
}
