#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M06 (W09) Deterministic Stage Closure Gate 12
 * Covers T01, T06, T07, T08 (1,500F x 7 variants), T09, T17, and T20 conservation.
 */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { poseAdditionsB } from './atlasStage.mjs';
import { buildCanonicalHeroBuild, buildTierLoadoutForMastery } from '../v41/balance_loadout_presets.mjs';

const root = path.resolve(import.meta.dirname, '../..');

function assertNear(actual, expected, tol = 1e-6, msg = '') {
  const diff = Math.abs(actual - expected);
  assert.ok(diff <= tol, `${msg} expected=${expected} actual=${actual} diff=${diff}`);
}

function loadM06StageBundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m06-t12-'));
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  const out = path.join(tmp, 'm06_bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/core-sim/v4/index';
        export * from './src/render-stage/v48VisualCadenceGovernor';
        export * from './src/render-stage/v48UnifiedPopAggregator';
        export * from './src/render-stage/v48StageRuntimeController';
        export * from './src/render-stage/v48StageVfxAndOverlays';
        export { skillVisual } from './src/render-stage/skillVisuals';
        export { RealStageBridge } from './src/render-stage/stageBridge';
        export * from './src/core-sim/v4/hostSession/shellCommittedActionV4';
        export { RealSoundFx } from './src/render-stage/audio/soundFx';
      `,
    },
  });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function verifyM06HygieneAndCaps() {
  for (const [rel, maxLines, maxBytes] of [
    ['src/render-stage/v48VisualCadenceGovernor.ts', 450, 24576],
    ['src/render-stage/v48UnifiedPopAggregator.ts', 600, 24576],
    ['src/render-stage/v48StageRuntimeController.ts', 600, 24576],
    ['src/render-stage/v48StageVfxAndOverlays.ts', 600, 24576],
  ]) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    const lines = raw.split(/\r?\n/).length;
    const bytes = Buffer.byteLength(raw, 'utf8');
    assert.ok(lines <= maxLines, `${rel} lines ${lines} > ${maxLines}`);
    assert.ok(bytes <= maxBytes, `${rel} bytes ${bytes} > ${maxBytes}`);
  }
}

function verifyT01Assassin6CAndAssetRouting(m) {
  const sb = m.RealStageBridge;
  assertNear(sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'C' }), 5.82, 1e-9, '6C base X');
  assertNear(sb.getBaseFormationHeroX('shadow_assassin', { doctrine: 'A' }), 2.05, 1e-9, '6A base X');
  for (const speed of [1, 5]) {
    const gov = new m.VisualActionCadenceGovernorV48();
    const dtMs = 40 / speed;
    let snap = null;
    for (let f = 0; f < 100; f++) {
      const started = f % 6 === 0
        ? [{ actionInstanceId: `6c_${speed}_${f}`, totalActionFrames: 6, isMelee: true, lane: 1, targetX: 7.56 }]
        : [];
      snap = gov.step({
        dtMs: f === 0 ? 0 : dtMs, speed,
        units: [{ unitId: 'hero', masteryRouteKey: '6C', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, leadEnemyX: 7.56, leadEnemyLane: 1, startedActions: started }],
      }).get('hero');
      if ((f + 1) * dtMs >= 165) {
        assert.ok(Math.abs((7.56 - 0.74) - snap.smoothX) <= 0.25, `T01 ${speed}x f=${f} dist err`);
      }
    }
    assert.equal(snap.retreatToFormationCount, 0, `T01 ${speed}x 6C zero returns to formation`);
  }
  const ctrl = new m.StageRuntimeControllerV48();
  assert.equal(ctrl.resolveShadowClonePlacements([], 6.82, 1).size, 0);
  const one = ctrl.resolveShadowClonePlacements(['cl_1'], 6.82, 1);
  assert.equal(one.size, 1);
  const two = ctrl.resolveShadowClonePlacements(['cl_1', 'cl_2'], 6.82, 1);
  assert.equal(two.size, 2);
  const c2Before = two.get('cl_2');
  assert.notDeepEqual(two.get('cl_1'), c2Before);
  const afterRemoveFirst = ctrl.resolveShadowClonePlacements(['cl_2'], 6.82, 1);
  assert.deepEqual(afterRemoveFirst.get('cl_2'), c2Before, 'T01 W03 remaining clone must keep slot');

  const hasAll = () => true;
  for (const { baseKey, key } of poseAdditionsB.filter(row => row.stage === 'V4.8.3' && row.bank === 'hd2d_units')) {
    assert.equal(m.resolveUnitPoseAssetKeyV48(baseKey, { kind: 'sorc' }, { showAttackPose: true }, hasAll), key);
    assert.equal(m.resolveUnitPoseAssetKeyV48(baseKey, { kind: 'sorc' }, { showAttackPose: true }, () => false), baseKey);
  }
  assert.equal(m.resolveUnitPoseAssetKeyV48('assassin_shadow_6c', { kind: 'sorc' }, { showAttackPose: true }, hasAll), 'assassin_shadow_6c_strike');
  assert.equal(m.resolveUnitPoseAssetKeyV48('necromancer_hex_2c', { kind: 'sorc' }, { showAttackPose: true }, hasAll), 'necromancer_hex_2c_cast');
  assert.equal(m.resolveUnitPoseAssetKeyV48('zealot_berserker_2h', { kind: 'sorc' }, { discreteSubphase: 'windup', showAttackPose: false }, hasAll), 'zealot_berserker_2h_ready');
  assert.equal(m.resolveUnitPoseAssetKeyV48('zealot_berserker_2h', { kind: 'sorc' }, { discreteSubphase: 'release', showAttackPose: true }, hasAll), 'zealot_berserker_2h_strike');
  assert.equal(m.resolveUnitPoseAssetKeyV48('valkyrie_ranger', { kind: 'sorc', isNonBowWeapon: false }, { showAttackPose: true }, hasAll), 'valkyrie_ranger_shot');
  assert.equal(m.resolveUnitPoseAssetKeyV48('sum_shadow_clone', { kind: 'summon' }, null, hasAll), 'sum_shadow_clone');
  for (const k of ['vfx_hex_doom_collapse', 'vfx_holy_bolt_lance', 'vfx_holy_hymn_rings', 'vfx_shadow_deathmark_slash', 'vfx_sentry_overload_beam', 'vfx_ranger_wind_crest', 'vfx_twin_blade_flurry', 'vfx_frost_nova_ring', 'vfx_holy_pulse_wave', 'vfx_parry_counter_flash']) {
    assert.equal(m.isCClassVfxKeyV48(k), true, `C-class VFX ${k}`);
  }
}

function verifyT06AndT07ControllerIntegration(m) {
  // T06 hysteresis 209/210/239/240ms + 2x 9F combo + 5s continuous input beat cap <= 5.5/s
  const govH = new m.VisualActionCadenceGovernorV48();
  const stepAct = (frames, speed, id) => govH.step({
    dtMs: 16, speed,
    units: [{ unitId: 'h', masteryRouteKey: '4A', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, leadEnemyX: 7.4, leadEnemyLane: 1, startedActions: [{ actionInstanceId: id, totalActionFrames: frames, isMelee: true, lane: 1, targetX: 7.4 }] }],
  }).get('h');
  assert.equal(stepAct(5.25, 1, 'a210').cadenceStyle, 'Discrete'); // 210ms -> Discrete
  assert.equal(stepAct(5.225, 1, 'a209').cadenceStyle, 'Flurry');  // 209ms -> Flurry
  assert.equal(stepAct(5.975, 1, 'a239').cadenceStyle, 'Flurry');  // 239ms stays Flurry
  assert.equal(stepAct(6, 1, 'a240').cadenceStyle, 'Discrete');    // 240ms exits Flurry

  const gov5s = new m.VisualActionCadenceGovernorV48();
  let ordinaryBeats = 0, accents = 0;
  for (let ms = 0; ms < 5000; ms += 16) {
    const started = ms % 48 < 16 ? [{ actionInstanceId: `f_${ms}`, totalActionFrames: 6, isMelee: true, lane: 1, targetX: 7.4 }] : [];
    const acc = ms === 1200 || ms === 3600 ? [{ accentId: `ac_${ms}`, kind: 'slot_U', targetId: 'e1' }] : [];
    const s = gov5s.step({ dtMs: ms === 0 ? 0 : 16, speed: 5, units: [{ unitId: 'h', masteryRouteKey: '4A', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, leadEnemyX: 7.4, leadEnemyLane: 1, startedActions: started, accentEvents: acc }] }).get('h');
    if (s.ordinaryBeatFiredThisStep) ordinaryBeats++;
    accents += s.accentsFiredThisStep.length;
  }
  assert.ok(ordinaryBeats / 5 <= 5.5, `T06 ordinary beat rate ${ordinaryBeats / 5} > 5.5`);
  assert.equal(accents, 2, 'T06 accent skills never swallowed');

  // T07 6-category bucketing, dual gear effectId isolation, heal vs life_pay non-cancel & overload caps
  const agg = new m.UnifiedCombatPopAggregatorV48();
  agg.configure({ speed: 1, viewportWidthPx: 390 }); // narrow cap 8, pending cap 32
  agg.ingest({ battleId: 'b', waveSeq: 1, frame: 1, targetId: 'e1', category: 'gear_proc', subtype: 'proc_arc_bolt', rawAmount: 42.4 }, 100);
  agg.ingest({ battleId: 'b', waveSeq: 1, frame: 1, targetId: 'e1', category: 'gear_proc', subtype: 'proc_frost_nova', rawAmount: 58.6 }, 100);
  agg.ingest({ battleId: 'b', waveSeq: 1, frame: 1, targetId: 'hero', category: 'hero_vital', subtype: 'life_pay', rawAmount: 120 }, 100);
  agg.ingest({ battleId: 'b', waveSeq: 1, frame: 1, targetId: 'hero', category: 'hero_vital', subtype: 'heal', rawAmount: 85 }, 100);
  agg.ingest({ battleId: 'b', waveSeq: 1, frame: 1, targetId: 'e1', category: 'burst_cashout', subtype: 'catalysis', rawAmount: 310.3 }, 100);
  assert.equal(agg.getVisiblePops().length, 1, 'burst_cashout appears immediately');
  agg.ingest({ battleId: 'b', waveSeq: 1, frame: 2, targetId: 'e1', category: 'burst_cashout', subtype: 'catalysis', rawAmount: 89.7 }, 180);
  agg.advanceClock(300);
  const vis = agg.getVisiblePops();
  assert.ok(vis.length <= 8, 'narrow visible cap <= 8');
  assert.ok(vis.some(p => p.subtype === 'proc_arc_bolt') && vis.some(p => p.subtype === 'proc_frost_nova'), 'distinct gear effectIds');
  assert.ok(vis.some(p => p.subtype === 'life_pay' && p.text.includes('120')) && vis.some(p => p.subtype === 'heal' && p.text.includes('85')), 'life_pay and heal never cancel');
  assert.ok(vis.every(p => Math.abs(p.roundedAmount - p.rawAmount) < 1), 'single pop rounding error < 1');
}

function findFirstDivergenceFrame(refTrace, varTrace) {
  const fields = ['nextEventSeq', 'eventSig', 'hitsSig', 'ledgerLen', 'heroLife', 'heroMana', 'enemyLife', 'rngSig'];
  for (let i = 0; i < refTrace.length; i++) {
    for (const f of fields) {
      if (refTrace[i][f] !== varTrace[i][f]) {
        return { frame: refTrace[i].frame, field: f, before: refTrace[i][f], after: varTrace[i][f] };
      }
    }
  }
  return null;
}

function mkT08WaveEnemies(waveNo) {
  return [
    { id: `w${waveNo}_e1`, x: 2.4, y: 0, life: 4200 + waveNo * 200, maxLife: 4200 + waveNo * 200, resistances: [10, 10, 10, 10, 15, 10], ailments: [], deathSettled: false },
    { id: `w${waveNo}_e2`, x: 2.9, y: 0.4, life: 3800 + waveNo * 180, maxLife: 3800 + waveNo * 180, resistances: [5, 5, 5, 5, 10, 5], ailments: [], deathSettled: false },
  ];
}

function makeStubCanvasCtx() {
  return {
    save() {}, restore() {}, beginPath() {}, closePath() {}, arc() {}, moveTo() {}, lineTo() {},
    stroke() {}, fill() {}, fillRect() {}, strokeRect() {}, fillText() {}, translate() {}, rotate() {},
    setLineDash() {}, createRadialGradient() { return { addColorStop() {} }; },
  };
}

function graduationWorld(m, pm, branch, enemies, seed = 33) {
  const build = buildCanonicalHeroBuild(m, pm, branch, 75);
  const world = m.createInitialBattleWorldV4({ build, rng: m.createRngStreamsV4(seed), enemies });
  const gear = buildTierLoadoutForMastery(m, pm, 'graduation', build, { includeSunder: true });
  const snap = m.compileLoadoutToBattleWorldV4({ ...gear, build, catalog: m.FORMAL_CATALOG_V41 });
  m.applyCompiledLoadoutWithConservationV41(world, snap, {});
  return world;
}

function verifyMasteryTargets(m) {
  const masteries = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  assert.equal(masteries.length, 21);
  for (const pm of masteries) for (const branch of ['L', 'R']) {
    const enemies = [2.9, 3.2, 2.1].map((x, i) => ({ ...mkT08WaveEnemies(1)[0],
      x, y: i * 0.15, id: `e${i}`, life: 1e7, maxLife: 1e7 }));
    const w = graduationWorld(m, pm, branch, enemies);
    const ctrl = new m.StageRuntimeControllerV48();
    const damage = new Map();
    ctrl.popAgg.ingest = fact => {
      if (fact.category !== 'hero_vital') damage.set(fact.targetId, (damage.get(fact.targetId) || 0) + fact.rawAmount);
    };
    const slots = new Set();
    let total = 0;
    for (let f = 0; f < 600; f++) {
      w.hero.mana = w.hero.maxMana - w.hero.reservedMana;
      const before = w.enemies.map(e => e.life);
      const fx = { hits: [], dotTicksV47: [], vitalEventsV48: [] };
      const step = m.stepFrameV4(w, { shellEffects: fx, choose: () => ({ slot: 'PTQU'[Math.floor(f / 35) % 4], multiplier: 1 }) });
      if (w.activeAction) slots.add(w.activeAction.slot);
      damage.clear();
      ctrl.ingestWorldTick({ world: w, events: step.stage.events, effects: fx, nowMs: f * 40, speed: 1,
        tier: 'hd2d_diorama', viewportWidthPx: 960, activeTab: 'battle', routeKey: pm.masteryId,
        heroCoord: { x: 2, lane: 1 }, resolveTargetCoord: () => ({ x: 8, lane: 1 }) });
      w.enemies.forEach((e, i) => {
        const loss = before[i] - e.life;
        assertNear(damage.get(e.id) || 0, loss, 1e-6, `${pm.masteryId}${branch} frame=${f} target=${e.id}`);
        total += loss;
        damage.delete(e.id);
      });
      assert.equal(damage.size, 0);
    }
    assert.ok(total > 0, pm.masteryId);
    assert.equal(slots.size, 4, `${pm.masteryId}${branch}: ${[...slots]}`);
  }
}

function verifyLongCombat(m) {
  for (const id of ['7B', '7A', '5A']) {
    const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(x => x.masteryId === id);
    const enemies = [{ ...mkT08WaveEnemies(1)[0], x: 3, y: 0, life: 1e10, maxLife: 1e10 }];
    const w = graduationWorld(m, pm, 'R', enemies);
    const tick = slot => {
      w.hero.mana = w.hero.maxMana;
      m.stepFrameV4(w, { shellEffects: { hits: [] }, choose: () => ({ slot, multiplier: 1 }) });
    };
    if (id === '7B') {
      w.projectileBatches.axe = { rootCollisions: 0, caughtReturningAxes: 0 };
      w.projectiles.push({ batchId: 'axe', isThrowingAxe: true, isReturning: true, pos: { ...w.hero.pos }, vel: { vx: 1, vy: 0 } });
      tick('U');
      assert.equal(w.activeAction?.slot, 'U');
      assert.equal(w.hero.pending7BCaughtAxeBonus, 1, 'U must not consume the axe bonus');
      for (let i = 0; i < 50 && w.activeAction?.slot !== 'P'; i++) tick('P');
      assert.equal(w.hero.pending7BCaughtAxeBonus, 0, 'next throw consumes the bonus');
    }
    for (let i = 0; i < 15000; i++) tick('P');
    assert.ok(w.enemies[0].life < 1e10, id);
    assert.deepEqual(Object.keys(w.projectileBatches).sort(), [...new Set(w.projectiles.map(p => p.batchId))].sort(), id);
    assert.ok(w.terminationsLog.length <= 128 && (id !== '5A' || w.terminationsLog.length >= 64), id);
    console.log(id, '15000F: active batches', Object.keys(w.projectileBatches).length, 'termination history', w.terminationsLog.length);
  }
}

function run1500FrameVariant(m, cfg) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '2B');
  const w = graduationWorld(m, pm, 'L', mkT08WaveEnemies(1), 0x480608);
  w.hero.maxLife = 4500; w.hero.life = 4100; w.hero.maxMana = 1500; w.hero.mana = 1500;
  w.triggers = [
    ...(w.triggers ?? []),
    { triggerId: 'hero:eq:t08:arc', effectId: 'proc_arc_bolt', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit', allowedBases: ['W', 'S'], maxDepth: 1, personalIcdFrames: 12, independentManaCost: 2, baseChance: 0.45, damageScalar: 90, element: 'light' },
  ];
  const ctrl = new m.StageRuntimeControllerV48();
  ctrl.setFeedbackEnabled(cfg.feedbackEnabled);
  ctrl.setMergeEnabled(cfg.mergeEnabled);
  const stubCtx = makeStubCanvasCtx();
  let waveNo = 1, fallbackCalls = 0;
  const trace = [];
  for (let f = 1; f <= 1500; f++) {
    if (w.enemies.every(e => e.life <= 0)) { waveNo += 1; w.enemies = mkT08WaveEnemies(waveNo); }
    if (w.hero.mana < 120) w.hero.mana = 900;
    const fx = { hits: [], dotTicksV47: [], vitalEventsV48: [] };
    const slot = f % 25 === 0 ? 'Q' : (f % 9 === 0 ? 'T' : 'P');
    const stepOut = m.stepFrameV4(w, { shellEffects: fx, choose: () => ({ slot, multiplier: 1 }) });
    const nowMs = f * (40 / cfg.speed);
    ctrl.ingestWorldTick({
      world: w, events: stepOut.stage.events, effects: fx, nowMs, speed: cfg.speed, viewportWidthPx: cfg.vw,
      lowFxMode: cfg.lowFx, tier: cfg.tier, activeTab: 'battle', routeKey: '2B', heroIsMeleeAction: false,
      heroCoord: { x: 2.3, lane: 1 }, resolveTargetCoord: () => ({ x: 7.4, lane: 1 }),
    });
    ctrl.stepVisualFrame({
      nowMs, dtMs: 40 / cfg.speed, speed: cfg.speed, paused: false, documentHidden: false,
      viewportWidthPx: cfg.vw, tier: cfg.tier, routeKey: '2B', heroFormationX: 2.3, heroFormationLane: 1,
      mercFormation: null, hasLivingEnemies: w.enemies.some(e => e.life > 0), leadEnemy: { x: 7.4, lane: 1 },
    });
    if (cfg.missingSprite) {
      ctrl.markSpriteFailedOnce('hd2d_vfx:vfx_shadow_deathmark_slash');
      m.drawVfxWithProceduralFallbackV48(stubCtx, { drawVfxSprite: () => false, v48Stage: ctrl }, 'vfx_shadow_deathmark_slash', 120, 90, { size: 48 });
      fallbackCalls += 1;
    }
    trace.push({
      frame: w.frame, nextEventSeq: w.nextEventSeq,
      eventSig: stepOut.stage.events.map(e => `${e.eventSeq}:${e.kind}`).join('|'),
      hitsSig: fx.hits.map(h => `${h.targetId}:${h.source}:${h.damage.toFixed(6)}`).join('|'),
      ledgerLen: w.resourceLedger.length, heroLife: Number(w.hero.life.toFixed(6)),
      heroMana: Number(w.hero.mana.toFixed(6)),
      enemyLife: Number(w.enemies.reduce((s, e) => s + Math.max(0, e.life), 0).toFixed(6)),
      rngSig: `${w.rng.combatHitAndCrit}:${w.rng.triggerAndProc}:${w.rng.lootAndForge}:${w.rng.encounterSpawn}`,
    });
  }
  return { trace, ctrl, fallbackCalls };
}

function verifyT08Paired1500Frames(m) {
  const variants = [
    { id: '1x_hd2d', speed: 1, tier: 'hd2d_diorama', vw: 1280, lowFx: false, mergeEnabled: true, feedbackEnabled: true, missingSprite: false },
    { id: '2x_gothic', speed: 2, tier: 'text_gothic', vw: 1280, lowFx: false, mergeEnabled: true, feedbackEnabled: true, missingSprite: false },
    { id: '5x_fc8', speed: 5, tier: 'fc_8bit', vw: 1280, lowFx: false, mergeEnabled: true, feedbackEnabled: true, missingSprite: false },
    { id: 'merge_off', speed: 5, tier: 'hd2d_diorama', vw: 1280, lowFx: false, mergeEnabled: false, feedbackEnabled: true, missingSprite: false },
    { id: 'low_fx', speed: 5, tier: 'hd2d_diorama', vw: 390, lowFx: true, mergeEnabled: true, feedbackEnabled: true, missingSprite: false },
    { id: 'missing_sprite', speed: 2, tier: 'hd2d_diorama', vw: 1280, lowFx: false, mergeEnabled: true, feedbackEnabled: true, missingSprite: true },
    { id: 'stage_off', speed: 5, tier: 'hd2d_diorama', vw: 1280, lowFx: false, mergeEnabled: true, feedbackEnabled: false, missingSprite: false },
  ];
  const runs = variants.map(v => ({ ...v, ...run1500FrameVariant(m, v) }));
  const ref = runs[0].trace;
  assert.equal(ref.length, 1500);
  for (const r of runs.slice(1)) {
    const div = findFirstDivergenceFrame(ref, r.trace);
    assert.equal(div, null, `T08 ${r.id} diverged: ${JSON.stringify(div)}`);
  }
  assert.ok(runs[0].ctrl.ingestedTicksCount === 1500, '1x_hd2d ingested all 1500 ticks');
  assert.equal(runs[1].ctrl.ingestedTicksCount, 0, '2x_gothic zero canvas pop ingestion');
  assert.equal(runs[1].ctrl.textureDecodeRequests, 0, '2x_gothic zero texture decode');
  assert.equal(runs[6].ctrl.ingestedTicksCount, 0, 'stage_off zero ingestion');
  assert.equal(runs[6].ctrl.popAgg.getVisiblePops().length, 0, 'stage_off zero visible pops');
  assert.equal(runs[5].ctrl.failedSpriteKeys.size, 1, 'missing_sprite marked once without retry storm');
  assert.equal(runs[5].fallbackCalls, 1500);
  const mutated = ref.map((x, idx) => (idx === 732 ? { ...x, rngSig: '0:0:0:0' } : x));
  assert.equal(findFirstDivergenceFrame(ref, mutated)?.frame, 733, 'divergence detector pinpoints exact frame');
}

function verifyT09FlashAudioAndDanger(m) {
  const ctrl = new m.StageRuntimeControllerV48();
  let litSteps = 0;
  for (let ms = 0; ms < 1650; ms += 5) {
    ctrl.triggerUnitHitFlash('e_hot', ms, false, 'hd2d_diorama');
    if (ctrl.isUnitHitFlashing('e_hot', ms, false, 'hd2d_diorama')) litSteps++;
    assert.equal(ctrl.isUnitHitFlashing('e_hot', ms, true, 'hd2d_diorama'), false, 'lowFx 0ms flash');
    assert.equal(ctrl.isUnitHitFlashing('e_hot', ms, false, 'text_gothic'), false, 'gothic 0ms flash');
  }
  assert.ok(litSteps / 330 <= 1 / 3 + 1e-6, `T09 flash duty cycle ${litSteps / 330} > 1/3`);

  const bDesk = m.resolveStageTierBudgetV48(1280, false, 'hd2d_diorama');
  const bNar = m.resolveStageTierBudgetV48(390, false, 'hd2d_diorama');
  const bLow = m.resolveStageTierBudgetV48(1280, true, 'hd2d_diorama');
  const bGot = m.resolveStageTierBudgetV48(1280, false, 'text_gothic');
  assert.deepEqual([bDesk.maxTotalVfx, bNar.maxTotalVfx, bLow.maxTotalVfx, bGot.maxTotalVfx], [36, 22, 10, 0]);
  assert.deepEqual([bDesk.maxAudioNodes, bNar.maxAudioNodes, bLow.maxAudioNodes, bGot.maxAudioNodes], [24, 16, 12, 8]);

  const sfx = Object.create(m.RealSoundFx);
  sfx.enabled = true; sfx.masterVol = 0.8; sfx.suspendedByTabLease = false; sfx.lastCueMs = {};
  sfx.activeTransientSourcesV48 = new Set(); sfx.activeTransientNodeCountV48 = 0; sfx.configureV48AudioBudget(8);
  let oscStarts = 0;
  sfx.ctx = {
    state: 'running', currentTime: 0,
    createOscillator: () => ({ type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() { oscStarts++; }, stop() {}, disconnect() {}, addEventListener() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }),
  };
  sfx.masterBus = { connect() {} };
  const realNow = performance.now;
  let fakeNow = 1000, cueAccepted = 0;
  performance.now = () => fakeNow;
  try {
    for (const t of [1000, 1020, 1080, 1094, 1095, 1140, 1190]) {
      fakeNow = t;
      if (sfx.canTriggerCue('same_src_hit', 20)) cueAccepted++;
      sfx.playTone(440, 0.1, 'sine', 0.1, null, 0);
    }
  } finally { performance.now = realNow; }
  assert.equal(cueAccepted, 3, 'T09 >=95ms same-source cue floor enforced even when caller requests 20ms');
  assert.equal(oscStarts, 4, 'T09 8-node budget allows at most 4 osc+gain pairs concurrently');
  assert.equal(sfx.activeTransientNodeCountV48, 8);
  sfx.drainTransientStageAudioV48();
  assert.equal(sfx.activeTransientNodeCountV48, 0);

  const html = m.formatGothicTextDangerBannerHtmlV48([
    { sourceName: '灰烬督军', kind: 'fire_enchanted_burst', remainingFrames: 25 },
    { sourceName: '冥河执政', kind: 'conviction_burst', remainingFrames: 25 },
  ], 100);
  assert.ok(html.includes('灰烬督军') && html.includes('熔火余烬爆炸预警') && html.includes('25F') && html.includes('冥河执政'), 'T09 25F gothic text danger banner');
}

function verifyT17Lifecycle(m) {
  // T17: speed switches, pause, background resume + 250ms long frame <= 1 beat, wave/morph/death/switch, 30/60/120Hz
  for (const hz of [30, 60, 120]) {
    const ctrl = new m.StageRuntimeControllerV48();
    const dt = 1000 / hz;
    for (let i = 0; i < hz; i++) {
      ctrl.stepVisualFrame({ nowMs: i * dt, dtMs: dt, speed: i % 3 === 0 ? 5 : (i % 2 === 0 ? 2 : 1), paused: i === 5, documentHidden: i === 8, viewportWidthPx: 1280, tier: 'hd2d_diorama', routeKey: '6C', heroFormationX: 5.82, heroFormationLane: 1, mercFormation: { alive: true, isMelee: true, x: 5.35, lane: 0 }, hasLivingEnemies: true, leadEnemy: { x: 7.5, lane: 1 } });
    }
    const longStep = ctrl.cadence.step({ dtMs: 250, speed: 5, units: [{ unitId: 'hero', masteryRouteKey: '6C', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, leadEnemyX: 7.5, leadEnemyLane: 1, startedActions: [{ actionInstanceId: 'lg_1', totalActionFrames: 6, isMelee: true, lane: 1, targetX: 7.5 }, { actionInstanceId: 'lg_2', totalActionFrames: 6, isMelee: true, lane: 1, targetX: 7.5 }] }] }).get('hero');
    assert.equal(longStep.ordinaryBeatFiredThisStep, true, `${hz}Hz long frame at most 1 beat`);
    ctrl.onBoundaryReset('wave_change');
    assert.equal(ctrl.popAgg.getAccountingSnapshot().total.pendingRaw, 0);
    ctrl.onBoundaryReset('hero_death');
    ctrl.onBoundaryReset('hero_switch');
    assert.equal(ctrl.heroSnap, null);
  }
}

function verifyT20Conservation(m) {
  // T20: multi-target overkill + multi-source + vital isolation + full-slot visuallyOmittedRaw conservation <= 1e-6
  const w = m.createInitialBattleWorldV4({
    build: { level: 60, normalMilestonesCleared: 5, primaryClassId: 'c4_warrior', primaryMasteryId: '4A', primaryPoints: { P: 15, Q: 12, T: 6, U: 6 }, branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 120, dex: 90, vit: 90, ene: 60 }, activeSlotReplacements: [] },
    rng: m.createRngStreamsV4(0x4820),
    enemies: [{ id: 'ok_1', x: 2.1, y: 0, life: 45, maxLife: 500, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  const lifeBefore = w.enemies[0].life;
  const fx = { hits: [], dotTicksV47: [], vitalEventsV48: [] };
  m.stepFrameV4(w, { shellEffects: fx, choose: () => ({ slot: 'P', multiplier: 20 }) });
  const actualLoss = lifeBefore - Math.max(0, w.enemies[0].life);
  const projectedDmg = fx.hits.filter(h => h.targetId === 'ok_1').reduce((s, h) => s + h.damage, 0);
  assertNear(projectedDmg, actualLoss, 1e-6, 'T20 overkill hit projection matches exact HP deducted');

  const ctrl = new m.StageRuntimeControllerV48();
  const facts = [];
  ctrl.popAgg.ingest = fact => facts.push(fact);
  const trigger = { source: 'trigger', damage: 8, targetId: 'ok_1' };
  ctrl.ingestWorldTick({ world: w, effects: { hits: [
    { ...trigger, sourceCategoryV48: 'inheritance_proc' },
    { ...trigger, sourceCategoryV48: 'gear_proc' },
  ] }, nowMs: 100, speed: 1, tier: 'hd2d_diorama', viewportWidthPx: 960, activeTab: 'battle',
    routeKey: '4A', heroCoord: { x: 2, lane: 1 }, resolveTargetCoord: () => ({ x: 8, lane: 1 }) });
  assert.deepEqual(facts.map(f => f.category), ['hero_direct', 'gear_proc']);
  assert.equal(facts[0].subtype, 'inheritance');

  const enemies = ['A', 'B', 'C'].map(id => ({ id, isBoss: true }));
  const sb = m.RealStageBridge;
  sb.liveEnemyPositions = [{ uid: 'A', x: 7, lane: 1 }];
  assert.equal(sb.resolveEnemyCoordV48('C', enemies).lane, 2, 'missing target uses own stage slot');
  const shooter = { x: 2, lane: 1, team: 'ally', slot: 'P', targetId: 'C', prog: 0.7, visual: { key: 'test', placement: 'shot' } };
  const project = (sx, sy) => ({ sx, sy });
  for (const fc of [false, true]) {
    const survivors = [{ id: 'A', x: 7, lane: 1 }, { id: 'C', x: 9, lane: 2, isTarget: true }];
    assert.equal(sb.resolveSkillPose(shooter, survivors, project, {}, fc).enemy.id, 'C');
    survivors.pop();
    assert.equal(sb.resolveSkillPose(shooter, survivors, project, {}, fc), undefined, 'a finishing shot must not jump to survivor A');
  }

  const stage = new m.StageRuntimeControllerV48();
  const action = { actorId: 'hero', rootId: 'root_1', slot: 'T', startFrame: w.frame, endFrame: w.frame + 12, targetId: 'A' };
  const tick = { world: { ...w, activeAction: action, enemies: [{ id: 'A', life: 1 }] }, nowMs: 100,
    speed: 1, tier: 'hd2d_diorama', viewportWidthPx: 960, activeTab: 'battle', routeKey: '4A',
    heroCoord: { x: 2, lane: 1 }, resolveTargetCoord: () => ({ x: 8, lane: 1 }) };
  const frame = { ...tick, dtMs: 16, hasLivingEnemies: true, leadEnemy: { x: 8, lane: 1 }, heroFormationX: 2, heroFormationLane: 1 };
  stage.ingestWorldTick(tick);
  stage.ingestWorldTick({ ...tick, world: { ...tick.world, activeAction: null, enemies: [{ id: 'B', life: 1 }] } });
  assert.equal(stage.stepVisualFrame(frame).heroSnap.accentsFiredThisStep.length, 0, 'discard stale T before next wave paints');
  stage.onBoundaryReset('hero_switch');
  stage.ingestWorldTick(tick);
  assert.equal(stage.stepVisualFrame(frame).heroSnap.ordinaryBeatFiredThisStep, true, 'a new hero may reuse root_1');
  const hit = { source: 'action', rootId: 'cast', targetId: 'A', damage: 10, baseKind: 'K' };
  const groups = m.groupHeroHitsV4(enemies, [hit, { ...hit, targetId: 'C', damage: 7 },
    { ...hit, targetId: 'B', damage: 0 }, { ...hit, targetId: 'B', source: 'trigger' },
    { ...hit, targetId: 'B', rootId: 'delayed', baseKind: 'S' }]);
  assert.deepEqual(groups.get('cast').targets, [enemies[0], enemies[2]]);
  assert.equal(groups.get('cast').damage, 17);
  assert.deepEqual(groups.get('delayed').targets, [enemies[1]]);
  assert.equal(groups.get('delayed').baseKind, 'S');

  const agg = new m.UnifiedCombatPopAggregatorV48();
  agg.configure({ speed: 5, viewportWidthPx: 360 }); // narrow cap 8 -> forces overload omission under >8 protected items
  let expectedDamage = 0, expectedHeal = 0, expectedPay = 0;
  for (let i = 0; i < 14; i++) {
    const amt = 113.375 + i * 7.125;
    expectedDamage += amt;
    agg.ingest({ battleId: 'b20', waveSeq: 1, frame: 1, targetId: `t_${i}`, category: i % 2 === 0 ? 'burst_cashout' : 'gear_proc', subtype: i % 2 === 0 ? 'bleed_rend' : 'proc_parry_riposte', rawAmount: amt }, 500);
  }
  expectedDamage += 64.5 + 38.25 + 29.75;
  agg.ingest({ battleId: 'b20', waveSeq: 1, frame: 1, targetId: 't_0', category: 'hero_direct', subtype: 'native_riposte', rawAmount: 64.5, isCrit: true }, 500);
  agg.ingest({ battleId: 'b20', waveSeq: 1, frame: 1, targetId: 't_0', category: 'ally_subentity', subtype: 'ally_merged', rawAmount: 38.25, allySourceTag: 'shadow_clone' }, 500);
  agg.ingest({ battleId: 'b20', waveSeq: 1, frame: 1, targetId: 't_1', category: 'dot_natural', subtype: 'bleed', rawAmount: 29.75 }, 500);
  expectedHeal += 92.4; expectedPay += 55.2;
  agg.ingest({ battleId: 'b20', waveSeq: 1, frame: 1, targetId: 'hero', category: 'hero_vital', subtype: 'heal', rawAmount: 92.4 }, 500);
  agg.ingest({ battleId: 'b20', waveSeq: 1, frame: 1, targetId: 'hero', category: 'hero_vital', subtype: 'life_pay', rawAmount: 55.2 }, 500);
  const mid = agg.getAccountingSnapshot();
  assertNear(mid.total.displayedRaw + mid.total.pendingRaw + mid.total.visuallyOmittedRaw, mid.total.ingestedRaw, 1e-6, 'T20 mid-overload conservation');
  agg.advanceClock(2500);
  const end = agg.getAccountingSnapshot();
  assert.equal(end.total.pendingRaw, 0, 'T20 pending drained to 0');
  assert.ok(end.total.visuallyOmittedRaw > 0, 'T20 overload omission branch exercised');
  assertNear(end.damageOnly.ingestedRaw, expectedDamage, 1e-6, 'T20 heal/life_pay excluded from damage ledger');
  assertNear(end.healOnly.ingestedRaw, expectedHeal, 1e-6, 'T20 heal isolated');
  assertNear(end.lifePayOnly.ingestedRaw, expectedPay, 1e-6, 'T20 life_pay isolated');
  assertNear(end.total.displayedRaw + end.total.pendingRaw + end.total.visuallyOmittedRaw, end.total.ingestedRaw, 1e-6, 'T20 drained conservation');
}

const m = loadM06StageBundle();
verifyM06HygieneAndCaps();
verifyMasteryTargets(m);
verifyLongCombat(m);
verifyT01Assassin6CAndAssetRouting(m);
verifyT06AndT07ControllerIntegration(m);
verifyT08Paired1500Frames(m);
verifyT09FlashAudioAndDanger(m);
verifyT17Lifecycle(m);
verifyT20Conservation(m);
console.log('[V4.8-M06 Gate 12 GREEN] T01 + T06 + T07 + T08 (1500Fx7 zero-divergence) + T09 + T17 + T20 (1e-6 conservation) ALL PASSED.');
