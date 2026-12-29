import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44';
  export { skillGuide } from './src/ui-shell/controllers/skillGuide';
  export { primaryNumbersHtml } from './src/ui-shell/controllers/masteryNumbers';
`);

const makePM = (id) => api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);

function makeWorld(id, branch, enemies, opts = {}) {
  const build = buildCanonicalHeroBuild(api, makePM(id), branch, opts.level ?? 75);
  for (const k of ['P', 'Q', 'T', 'U']) {
    if (opts[`${k.toLowerCase()}Points`] !== undefined) build.primaryPoints[k] = opts[`${k.toLowerCase()}Points`];
  }
  if (opts.activeSlotReplacements) build.activeSlotReplacements = opts.activeSlotReplacements;
  const w = api.createInitialBattleWorldV4({
    build,
    rng: api.createRngStreamsV4(opts.seed ?? 108),
    enemies: enemies.map(e => ({ resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false, ...e })),
  });
  Object.assign(w.hero, { mana: 300, maxMana: 300, manaRegenPerSec: 0, ...(opts.hero ?? {}) });
  return w;
}

function drain(w, maxFrames = 30) {
  const events = [];
  for (let i = 0; i < maxFrames && (w.activeAction || w.projectiles.length > 0); i++) {
    const r = api.stepFrameV4(w, { choose: () => null });
    if (r.stage?.events) events.push(...r.stage.events);
  }
  return events;
}

function verify1A() {
  // 1. Chain lightning bounces without abnormal duplicate hit on same enemy; lone enemy gets unused-chain refract
  const wChain = makeWorld('1A', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 4, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'C', x: 6, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'D', x: 8, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { globalCritChance: -1 } });
  api.stepFrameV4(wChain, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  const hits = drain(wChain, 40).filter(e => e.kind === 'hit_resolved').map(e => e.targetId);
  assert.ok(hits.length >= 3, '1A-L Q chains across enemies');
  assert.equal(new Set(hits).size, hits.length, '1A-L chain lightning never abnormally double-hits same target');

  const wLone = makeWorld('1A', 'R', [{ id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true }], { hero: { globalCritChance: -1 } });
  const wPair = makeWorld('1A', 'R', [
    { id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true },
    { id: 'Add', x: 4, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { globalCritChance: -1 } });
  api.stepFrameV4(wLone, { choose: () => ({ slot: 'Q', multiplier: 1 }) }); drain(wLone);
  api.stepFrameV4(wPair, { choose: () => ({ slot: 'Q', multiplier: 1 }) }); drain(wPair);
  assert.ok(1e6 - wLone.enemies[0].life > 0 && 1e6 - wPair.enemies[1].life > 0);

  // 2. 1A T honors draft.targetId & T/P arc splash is array-order invariant
  const pack = [
    { id: 'T', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'E1', x: 2.5, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'E2', x: 3.0, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'E3', x: 3.5, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'E4', x: 5.5, y: 0, life: 1e6, maxLife: 1e6 },
  ];
  const run1AT = (list) => {
    const w = makeWorld('1A', 'L', list, { hero: { retargeted6ATargetId: 'T', globalCritChance: -1 } });
    api.stepFrameV4(w, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    return Object.fromEntries(w.enemies.map(e => [e.id, Math.round(1e6 - e.life)]));
  };
  const t1 = run1AT(pack);
  assert.deepEqual(t1, run1AT([pack[4], pack[3], pack[2], pack[1], pack[0]]), '1A T target & splash array-order invariant');
  assert.ok(t1.T > 0 && t1.E1 > 0 && t1.E4 === 0, '1A T hits locked T and nearest 3 neighbors');
  assert.match(api.primaryNumbersHtml(makePM('1A')), /min\(75%/);
}

function verify1B() {
  // 1. Cold/Fire enemy resistance selection + Sunder -> (Debuff + Pen) -> -100% floor + spell flat + conversion
  const runHit = (branch, slot, res, opts = {}) => {
    const w = makeWorld('1B', branch, [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6, resistances: res }], {
      ...opts, hero: { globalCritChance: -1, ...(opts.hero ?? {}) },
    });
    api.stepFrameV4(w, { choose: () => ({ slot, multiplier: 1 }) });
    drain(w);
    return 1e6 - w.enemies[0].life;
  };
  // Fire-immune (100% fire, 0% cold) vs Cold-immune (0% fire, 100% cold)
  assert.equal(runHit('L', 'P', [0, 0, 100, 0, 0, 0]), 0, '1B-L P cold blocked by 100% cold res without sunder');
  assert.ok(runHit('L', 'P', [0, 100, 0, 0, 0, 0]) > 0, '1B-L P cold ignores fire immunity');
  assert.ok(runHit('L', 'P', [0, 0, 100, 0, 0, 0], { hero: { sunderAuthorized: [false, false, true, false, false, false], sourcePenetration: [0, 0, 50, 0, 0, 0] } }) > 0,
    'Sunder breaks cold immunity and applies 1/5 penetration');
  const dZeroPen = runHit('R', 'Q', [0, 50, 0, 0, 0, 0], { hero: { sourcePenetration: [0, 0, 0, 0, 0, 0] } });
  const dPen = runHit('R', 'Q', [0, 50, 0, 0, 0, 0], { hero: { sourcePenetration: [0, 25, 0, 0, 0, 0] } });
  const dFlat = runHit('R', 'Q', [0, 50, 0, 0, 0, 0], { hero: { spellAddedFlat: [0, 400, 0, 0, 0, 0] } });
  assert.ok(dPen > dZeroPen * 1.45 && dFlat > dZeroPen * 1.1, '1B fire penetration and spellAddedFlat scale damage');

  // 1B-L alternation mana refund & Thermal Shock
  const wAlt = makeWorld('1B', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { mana: 200, maxMana: 300, globalCritChance: -1 } });
  api.stepFrameV4(wAlt, { choose: () => ({ slot: 'P', multiplier: 1 }) });
  drain(wAlt);
  const ledgerBefore = wAlt.resourceLedger.length;
  api.stepFrameV4(wAlt, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.ok(wAlt.resourceLedger.slice(ledgerBefore).some(r => r.sourceId === '1b_bipolar_reflux' && r.kind === 'refund'));
  assert.ok(drain(wAlt).some(e => e.detail === '1b_thermal_shock'));
}

function verify2AAnd2B() {
  // 2A: Legion vs Golem HP/ATK formulas & capacity + active sacrifice frees cap + copy sync
  const w2AL = makeWorld('2A', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], {
    tPoints: 15, hero: { secondaryResource: 6, secondaryResourceMax: 10, summonCap: 6 },
    activeSlotReplacements: ['rep_2a_active_sacrifice'],
  });
  for (let i = 0; i < 4; i++) {
    w2AL.activeAction = null;
    api.stepFrameV4(w2AL, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  }
  const usedL = w2AL.companions.filter(u => u.category === 'Undead').reduce((s, u) => s + u.summonCapCost, 0);
  assert.equal(usedL, 6, '2A-L fills exact summonCap 6');
  const countBeforeSac = w2AL.companions.length;
  w2AL.activeAction = null;
  api.stepFrameV4(w2AL, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(w2AL.companions.length, countBeforeSac - 1, '2A T sacrifice destroys 1 undead and frees cap');
  assert.ok(1e6 - w2AL.enemies[0].life > 0, '2A T sacrifice damages locked target');

  const w2AR = makeWorld('2A', 'R', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { secondaryResource: 3, summonCap: 8 } });
  api.stepFrameV4(w2AR, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  const golem = w2AR.companions.find(u => u.role === 'golem');
  assert.ok(golem && golem.summonCapCost === 6 && w2AR.companions.length === 1, '2A-R summons single Golem');
  assert.match(api.primaryNumbersHtml(makePM('2A')), /攻击27S.*38S.*×1\.25/);

  // 2B: 2B-L non-consuming catalysis without corpses; 2B-R blocks expired/locked corpses; 2B T honors draft.targetId
  const w2BL = makeWorld('2B', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { globalCritChance: -1 } });
  api.stepFrameV4(w2BL, { choose: () => ({ slot: 'P', multiplier: 1 }) }); drain(w2BL);
  assert.equal(w2BL.corpses.length, 0);
  const remBeforeQ = w2BL.enemies[0].ailments[0].remainingFrames;
  api.stepFrameV4(w2BL, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.equal(w2BL.activeAction?.slot, 'Q', '2B-L casts Q with 0 corpses');
  drain(w2BL);
  assert.ok(w2BL.enemies[0].ailments.some(a => a.remainingFrames > 0 && a.remainingFrames <= remBeforeQ), '2B-L catalysis preserves poison');

  const w2BR = makeWorld('2B', 'R', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6 },
  ], { tPoints: 10, hero: { retargeted6ATargetId: 'B' } });
  w2BR.corpses.push({ corpseUid: 'exp1', kind: 'artificial', spawnFrame: 0, expireFrame: 1, pos: { x: 2, y: 0 }, consumedByEventSeq: null });
  for (const s of ['P', 'T', 'U']) w2BR.cooldownEndFrames[makePM('2B').slots[s].skillId] = 50;
  api.stepFrameV4(w2BR, {}); // frame 1 -> exp1 expired!
  assert.notEqual(w2BR.activeAction?.slot, 'Q', '2B-R never consumes expired corpse');

  w2BR.cooldownEndFrames[makePM('2B').slots.T.skillId] = 0; w2BR.activeAction = null;
  api.stepFrameV4(w2BR, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(w2BR.enemies[1].plagueVulnPct, 0.10, '2B T ◆10 applies vuln around locked target B');
  assert.equal(w2BR.enemies[0].plagueVulnPct, undefined, '2B T ◆10 does not misfire on distant A');
}

function verify2C() {
  // 1. Concurrent/interleaved worlds do NOT collide on 2C doom target snapshots
  const setup2C = (brandsCount) => {
    const w = makeWorld('2C', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { globalCritChance: -1 } });
    api.stepFrameV4(w, { choose: () => ({ slot: 'U', multiplier: 1 }) });
    w.activeAction = null;
    for (let i = 0; i < brandsCount; i++) {
      api.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) }); drain(w);
    }
    return w;
  };
  const wFull = setup2C(3);
  const wSingle = setup2C(1);
  // Both worlds cast Q at identical rootId -> interleaved resolve
  api.stepFrameV4(wFull, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  api.stepFrameV4(wSingle, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  drain(wFull); drain(wSingle);
  const fullWave = wFull.enemies[0].ailments.find(a => a.instanceId.startsWith('2c_doom_poison_'));
  const singleWave = wSingle.enemies[0].ailments.find(a => a.instanceId.startsWith('2c_doom_poison_'));
  assert.ok(fullWave.unamplifiedBasePerSec > singleWave.unamplifiedBasePerSec * 1.3, '2C interleaved worlds keep isolated snapshots');

  // 2. 2C U honors draft.targetId & 2C-R poison burst splash is array-order invariant
  const wU = makeWorld('2C', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 9, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { retargeted6ATargetId: 'B' } });
  api.stepFrameV4(wU, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  assert.equal(wU.persistentObjects.find(o => o.maxCountGroup === '2c_abyssal_dominion')?.pos.x, 9, '2C U centers on locked target B');

  const pack = [
    { id: 'T', x: 2, y: 0, life: 1e6, maxLife: 1e6, ailments: [{ instanceId: '2c_doom_poison_0', element: 'poison', unamplifiedBasePerSec: 300, remainingFrames: 100, dotMultiplier: 1 }] },
    { id: 'E1', x: 2.5, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'E2', x: 3.0, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'E3', x: 3.5, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'E4', x: 5.0, y: 0, life: 1e6, maxLife: 1e6 },
  ];
  const run2CR = (list) => {
    const w = makeWorld('2C', 'R', list, { hero: { retargeted6ATargetId: 'T', globalCritChance: -1 } });
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) }); drain(w);
    return Object.fromEntries(w.enemies.map(e => [e.id, Math.round(1e6 - e.life)]));
  };
  assert.deepEqual(run2CR(pack), run2CR([pack[0], pack[4], pack[3], pack[2], pack[1]]), '2C-R poison burst splash is array-order invariant');
}

function verify3A3BAndDeterminism() {
  // 1. 3A U honors draft.targetId & 3A-R / 3B telemetry at heat=96 reports preempted (not secondary_resource_unmet)
  const w3AU = makeWorld('3A', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { retargeted6ATargetId: 'B' } });
  api.stepFrameV4(w3AU, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  assert.equal(w3AU.persistentObjects.find(o => o.kind === 'orbit')?.pos.x, 8, '3A U spawns orbit on locked target B');

  for (const [id, br, expected] of [['3A', 'L', 'secondary_resource_unmet'], ['3A', 'R', 'preempted_by_higher_priority'], ['3B', 'R', 'preempted_by_higher_priority']]) {
    const wH = makeWorld(id, br, [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { secondaryResource: 96 } });
    const reason = api.evaluateDecisionPointSlotOutcomesV44({ worldBeforeOrAtDecision: wH, wasIdleAtDecisionStart: true, chosenSlot: 'P' })
      .find(o => o.slot === 'Q')?.nonCastReason;
    assert.equal(reason, expected, `${id}-${br} heat=96 telemetry`);
  }

  // 2. 3B T strictly caps safe heat at 98 even when preHeat = 90
  const w3BT = makeWorld('3B', 'R', [
    { id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true },
    { id: 'Add', x: 5, y: 0, life: 1e6, maxLife: 1e6 },
  ], { tPoints: 15, hero: { secondaryResource: 90 } });
  api.stepFrameV4(w3BT, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(w3BT.hero.secondaryResource, 98, '3B T strictly caps safe heat at 98');
  assert.equal(w3BT.enemies[0].x, 2, '3B T does not pull boss');
  assert.ok(w3BT.enemies[1].x < 5, '3B T pulls non-boss add closer');

  // 3. Determinism across all 14 routes (7 masteries x 2 branches)
  for (const id of ['1A', '1B', '2A', '2B', '2C', '3A', '3B']) {
    for (const branch of ['L', 'R']) {
      const run = (emitStage) => {
        const w = makeWorld(id, branch, [
          { id: 'A', x: 2, y: 0, life: 60000, maxLife: 60000 },
          { id: 'B', x: 3.5, y: 0, life: 60000, maxLife: 60000, isEliteOrBoss: true },
        ], { seed: 808, hero: { mana: 300, maxMana: 300, manaRegenPerSec: 18 } });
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
  verify1A();
  verify1B();
  verify2AAnd2B();
  verify2C();
  verify3A3BAndDeterminism();
  console.log('PASS: R08 caster & summoner 7 masteries x 2 branches (14 routes) kernel matrix');
} finally {
  cleanup();
}
