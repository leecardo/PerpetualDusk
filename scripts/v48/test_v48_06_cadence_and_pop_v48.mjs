import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { stripStringsAndComments } from '../check_v4_code_hygiene.mjs';

const root = path.resolve(import.meta.dirname, '../..');

function loadStageV48Modules() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-t06-t07-'));
  const out = path.join(tmp, 'stage_v48.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/render-stage/v48VisualCadenceGovernor';
        export * from './src/render-stage/v48UnifiedPopAggregator';
      `,
    },
  });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function verifyZeroDomAndSizeHygiene() {
  const forbidden = [
    /\bwindow\b/, /\bdocument\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bnavigator\b/,
    /\bAudioContext\b/, /\bWebGLRenderingContext\b/, /\bDate\s*\.\s*now\b/, /\bperformance\s*\.\s*now\b/, /\bMath\s*\.\s*random\b/,
  ];
  for (const [rel, maxLines] of [
    ['src/render-stage/v48VisualCadenceGovernor.ts', 450],
    ['src/render-stage/v48UnifiedPopAggregator.ts', 600],
  ]) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    const lines = raw.split(/\r?\n/).length;
    assert.ok(lines <= maxLines, `${rel} lines ${lines} > ${maxLines}`);
    assert.ok(Buffer.byteLength(raw, 'utf8') <= 24 * 1024, `${rel} exceeds 24 KiB`);
    const clean = stripStringsAndComments(raw);
    for (const re of forbidden) {
      assert.ok(!re.test(clean), `Forbidden DOM/clock/random token ${re} in ${rel}`);
    }
  }
}

function testCadenceHysteresisAndBasicActions(mod) {
  const { VisualActionCadenceGovernorV48, computeActionWallMsV48 } = mod;
  assert.equal(computeActionWallMsV48(6, 1), 240);
  assert.equal(computeActionWallMsV48(6, 2), 120);
  assert.equal(computeActionWallMsV48(6, 5), 48);
  assert.equal(computeActionWallMsV48(7, 1), 280);
  assert.equal(computeActionWallMsV48(9, 2), 180);

  // 1x 6F melee (240ms) Discrete subphases & 160ms smooth engagement
  const gov1x = new VisualActionCadenceGovernorV48();
  let snap = gov1x.step({
    dtMs: 0, speed: 1, units: [{
      unitId: 'hero', masteryRouteKey: '4A', formationX: 5.82, formationLane: 1,
      hasLivingEnemies: true, leadEnemyX: 7.56, leadEnemyLane: 1,
      startedActions: [{ actionInstanceId: 'a1', totalActionFrames: 6, isMelee: true, lane: 1, targetX: 7.56 }],
    }],
  }).get('hero');
  assert.equal(snap.mode, 'Engaging');
  assert.equal(snap.cadenceStyle, 'Discrete');
  assert.equal(snap.discreteSubphase, 'windup');
  assert.equal(snap.ordinaryBeatFiredThisStep, true);

  snap = gov1x.step({
    dtMs: 120, speed: 1, units: [{
      unitId: 'hero', masteryRouteKey: '4A', formationX: 5.82, formationLane: 1,
      hasLivingEnemies: true, leadEnemyX: 7.56, leadEnemyLane: 1,
    }],
  }).get('hero');
  assert.equal(snap.discreteSubphase, 'release');
  assert.equal(snap.showAttackPose, true);
  assert.ok(Math.abs(snap.torsoMicroOffsetPx) <= 3);

  snap = gov1x.step({
    dtMs: 90, speed: 1, units: [{
      unitId: 'hero', masteryRouteKey: '4A', formationX: 5.82, formationLane: 1,
      hasLivingEnemies: true, leadEnemyX: 7.56, leadEnemyLane: 1,
    }],
  }).get('hero');
  assert.equal(snap.mode, 'Discrete');
  assert.equal(snap.discreteSubphase, 'follow_through');
  assert.ok(Math.abs(snap.smoothX - (7.56 - 0.74)) < 1e-6);

  // 7F ranged spellcast stays at formationX (zero melee engage)
  const govCast = new VisualActionCadenceGovernorV48();
  const castSnap = govCast.step({
    dtMs: 0, speed: 1, units: [{
      unitId: 'caster', masteryRouteKey: '1A', formationX: 2.05, formationLane: 1,
      hasLivingEnemies: true, leadEnemyX: 8.2,
      startedActions: [{ actionInstanceId: 'c1', totalActionFrames: 7, isMelee: false, lane: 1 }],
    }],
  }).get('caster');
  assert.equal(castSnap.isMeleeEngaged, false);
  assert.equal(castSnap.smoothX, 2.05);
  assert.equal(castSnap.cadenceStyle, 'Discrete');

  // Exact hysteresis boundaries: 210ms -> Discrete, 209ms -> Flurry, 210ms/239ms -> stay Flurry, 240ms -> Discrete
  const govHyst = new VisualActionCadenceGovernorV48();
  const feedMs = (id, wallMs) => govHyst.step({
    dtMs: 25, speed: 1, units: [{
      unitId: 'u', masteryRouteKey: '1A', formationX: 2.05, formationLane: 1, hasLivingEnemies: true,
      startedActions: [{ actionInstanceId: id, totalActionFrames: wallMs / 40, isMelee: false, lane: 1 }],
    }],
  }).get('u');
  assert.equal(feedMs('h210_a', 210).cadenceStyle, 'Discrete');
  assert.equal(feedMs('h209', 209).cadenceStyle, 'Flurry');
  assert.equal(feedMs('h210_b', 210).cadenceStyle, 'Flurry');
  assert.equal(feedMs('h239', 239).cadenceStyle, 'Flurry');
  assert.equal(feedMs('h240', 240).cadenceStyle, 'Discrete');
}

function testCadence2x9FComboAnd5sContinuousAndLifecycle(mod) {
  const { VisualActionCadenceGovernorV48 } = mod;
  // T06 critical counterexample: 2x 9F melee combo (180ms cycle > 140ms) over 5,000ms at 60Hz & 30Hz -> 0 retreats!
  for (const stepDt of [1000 / 60, 1000 / 30, 1000 / 120]) {
    const gov = new VisualActionCadenceGovernorV48();
    let clockMs = 0;
    let nextActionAt = 0;
    let actIdx = 0;
    let lastSnap = null;
    while (clockMs < 5000) {
      const started = [];
      if (clockMs + 1e-9 >= nextActionAt) {
        started.push({ actionInstanceId: `m9_${++actIdx}`, totalActionFrames: 9, isMelee: true, lane: 1, targetX: 7.4 });
        nextActionAt += 180;
      }
      lastSnap = gov.step({
        dtMs: clockMs === 0 ? 0 : stepDt, speed: 2,
        units: [{
          unitId: 'hero_4b', masteryRouteKey: '4B', formationX: 5.82, formationLane: 1,
          hasLivingEnemies: true, leadEnemyX: 7.4, leadEnemyLane: 1, startedActions: started,
        }],
      }).get('hero_4b');
      clockMs += stepDt;
    }
    assert.equal(lastSnap.retreatToFormationCount, 0, `Unexpected retreat at dt=${stepDt}`);
    assert.ok(lastSnap.totalOrdinaryBeats / 5 <= 5.5, `Beat rate exceeded 5.5/s: ${lastSnap.totalOrdinaryBeats / 5}`);
  }

  // 5x 6F (48ms cycle) continuous 5,000ms + accents + empty-window check + long frame + T17 lifecycle
  const gov5x = new VisualActionCadenceGovernorV48();
  let nextAct = 0, idx = 0, snap5 = null;
  for (let t = 0; t < 5000; t += 16) {
    const started = [];
    while (nextAct <= t) {
      started.push({ actionInstanceId: `f6_${++idx}`, totalActionFrames: 6, isMelee: true, lane: 1, targetX: 7.8 });
      nextAct += 48;
    }
    const accents = t === 640 ? [
      { accentId: 'acc1', kind: 'catalysis_2B', targetId: 'e1' },
      { accentId: 'acc2', kind: 'catalysis_2B', targetId: 'e1' },
    ] : [];
    snap5 = gov5x.step({
      dtMs: t === 0 ? 0 : 16, speed: 5,
      units: [
        { unitId: 'hero', masteryRouteKey: '6C', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, leadEnemyX: 7.8, startedActions: started, accentEvents: accents },
        { unitId: 'merc', isMercenary: true, formationX: 5.20, formationLane: 2, hasLivingEnemies: true, leadEnemyX: 8.1, startedActions: started.map(s => ({ ...s, actionInstanceId: `merc_${s.actionInstanceId}`, lane: 2, targetX: 8.1 })) },
      ],
    }).get('hero');
    if (t === 640) {
      assert.equal(snap5.accentsFiredThisStep.length, 2);
      assert.equal(gov5x.getActiveEmphasisRings().length, 1, 'Same target+kind ring must deduplicate to 1');
    }
  }
  assert.equal(snap5.retreatToFormationCount, 0);
  assert.ok(snap5.totalOrdinaryBeats / 5 <= 5.5, `5x beat rate ${snap5.totalOrdinaryBeats / 5} > 5.5`);
  assert.ok(snap5.mergedVisualActionCount > 50);

  // Zero new actions for 1,000ms (including a 450ms long frame) -> 0 empty ordinary beats!
  const beatsBeforeIdle = snap5.totalOrdinaryBeats;
  const afterLongIdle = gov5x.step({
    dtMs: 450, speed: 5,
    units: [{ unitId: 'hero', masteryRouteKey: '6C', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, leadEnemyX: 7.8 }],
  }).get('hero');
  assert.equal(afterLongIdle.totalOrdinaryBeats, beatsBeforeIdle, 'Must never emit empty beats without real action');

  // Pause, background resume, style switch & cleanup (T17)
  const pausedSnap = gov5x.step({
    dtMs: 200, speed: 5, paused: true,
    units: [{ unitId: 'hero', masteryRouteKey: '6C', formationX: 5.82, formationLane: 1, hasLivingEnemies: true, startedActions: [{ actionInstanceId: 'while_paused', totalActionFrames: 6, isMelee: true, lane: 1 }] }],
  }).get('hero');
  assert.equal(pausedSnap.ordinaryBeatFiredThisStep, false);
  const resumedSnap = gov5x.step({
    dtMs: 5000, speed: 2, resumedFromBackground: true,
    units: [{ unitId: 'hero', masteryRouteKey: '6C', formationX: 5.82, formationLane: 1, hasLivingEnemies: true }],
  }).get('hero');
  assert.equal(resumedSnap.ordinaryBeatFiredThisStep, false);
  assert.equal(gov5x.getActiveEmphasisRings().length, 0);
  gov5x.switchVisualStyle('fc_8bit');
  assert.equal(gov5x.getVisualStyle(), 'fc_8bit');
  gov5x.onWaveClear();
  gov5x.clearUnit('merc', 'death');
  gov5x.leaveBattle();
}

function assertAccountingConserved(agg, label) {
  const snap = agg.getAccountingSnapshot();
  for (const [sliceName, s] of [['total', snap.total], ['damageOnly', snap.damageOnly], ['healOnly', snap.healOnly], ['lifePayOnly', snap.lifePayOnly]]) {
    const lhs = s.displayedRaw + s.pendingRaw + s.visuallyOmittedRaw;
    assert.ok(Math.abs(lhs - s.ingestedRaw) <= 1e-6, `${label} [${sliceName}] conservation drift: ${lhs} vs ${s.ingestedRaw}`);
  }
  for (const p of agg.getVisiblePops()) {
    assert.ok(Math.abs(p.roundedAmount - p.rawAmount) < 1, `${label} rounding error >= 1: ${p.roundedAmount} vs ${p.rawAmount}`);
  }
}

function testPopWindowBoundariesAndSixCategories(mod) {
  const { UnifiedCombatPopAggregatorV48, resolvePopWindowMsV48 } = mod;
  assert.equal(resolvePopWindowMsV48(1), 200);
  assert.equal(resolvePopWindowMsV48(2), 240);
  assert.equal(resolvePopWindowMsV48(5), 300);

  // Window exact boundaries (deadline-1ms, deadline, deadline+1ms) across 1x/2x/5x
  for (const [speed, win] of [[1, 200], [2, 240], [5, 300]]) {
    const agg = new UnifiedCombatPopAggregatorV48();
    agg.configure({ speed, viewportWidthPx: 1280 });
    agg.ingest({ battleId: 'b1', waveSeq: 1, frame: 1, targetId: 'e1', category: 'hero_direct', subtype: 'direct', rawAmount: 5483.4, isCrit: true }, 100);
    agg.ingest({ battleId: 'b1', waveSeq: 1, frame: 2, targetId: 'e1', category: 'hero_direct', subtype: 'direct', rawAmount: 5483.25 }, 100 + win - 1);
    assert.equal(agg.getVisiblePops().length, 0, `Must stay buffered at deadline-1 (speed=${speed})`);
    assert.equal(agg.getPendingBucketCount(), 1);
    // At exact deadline: old bucket flushes FIRST (x2), then new event opens next bucket!
    agg.ingest({ battleId: 'b1', waveSeq: 1, frame: 6, targetId: 'e1', category: 'hero_direct', subtype: 'direct', rawAmount: 1000.1 }, 100 + win);
    assert.equal(agg.getVisiblePops().length, 1);
    assert.equal(agg.getVisiblePops()[0].hitCount, 2);
    assert.match(agg.getVisiblePops()[0].text, /^✦ -10,967 ×2$/);
    assert.equal(agg.getPendingBucketCount(), 1);
    // Drain solely via wall-clock without new events
    agg.advanceClock(100 + win * 2);
    assert.equal(agg.getPendingBucketCount(), 0);
    assert.equal(agg.getVisiblePops().length, 2);
    assertAccountingConserved(agg, `window_${speed}x`);
  }

  // 6 categories: 7A volley, 2A legion + 6C clone, dual gear_proc, 4 DoTs, catalysis in-place float merge, heal vs life_pay
  const agg6 = new UnifiedCombatPopAggregatorV48();
  agg6.configure({ speed: 1, viewportWidthPx: 1280 });
  for (let i = 0; i < 6; i++) {
    agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'boss', category: 'hero_direct', subtype: 'direct', rawAmount: 32900 / 6, isCrit: i === 2 }, 10);
  }
  for (const [src, amt] of [['summon', 3100.2], ['shadow_clone', 2800.3], ['persistent_field', 1939.2], ['mercenary', 1400.3]]) {
    agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'e_ally', category: 'ally_subentity', subtype: src, allySourceTag: src, rawAmount: amt }, 10);
  }
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'e_gear', category: 'gear_proc', subtype: 'proc_arc_bolt', rawAmount: 459 }, 10);
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'e_gear', category: 'gear_proc', subtype: 'proc_arc_bolt', rawAmount: 459 }, 10);
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'e_gear', category: 'gear_proc', subtype: 'proc_frost_nova', rawAmount: 333 }, 10);
  for (const [idx, dot] of ['poison', 'bleed', 'burn', 'frostbite'].entries()) {
    agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: `e_dot_${idx}`, category: 'dot_natural', subtype: dot, rawAmount: 120.4 }, 10);
  }
  // Heal & life_pay never cancel out (ingested at t=10 before advancing clock to t=129)
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'hero', category: 'hero_vital', subtype: 'heal', rawAmount: 480 }, 10);
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'hero', category: 'hero_vital', subtype: 'life_pay', rawAmount: 180 }, 10);
  // Burst cashout immediate emit + 119ms unrounded float in-place update (100.4 + 100.4 = 200.8 -> 201, NOT 200!)
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 10, targetId: 'e_burst', category: 'burst_cashout', subtype: 'catalysis', rawAmount: 100.4 }, 10);
  assert.equal(agg6.getVisiblePops().find(p => p.targetId === 'e_burst')?.roundedAmount, 100);
  agg6.ingest({ battleId: 'b2', waveSeq: 1, frame: 12, targetId: 'e_burst', category: 'burst_cashout', subtype: 'catalysis', rawAmount: 100.4 }, 129);
  assert.equal(agg6.getVisiblePops().find(p => p.targetId === 'e_burst')?.roundedAmount, 201);

  agg6.advanceClock(220);
  const pops = agg6.getVisiblePops();
  assert.equal(pops.find(p => p.targetId === 'boss')?.text, '✦ -32,900 ×6');
  const allyPop = pops.find(p => p.targetId === 'e_ally');
  assert.equal(allyPop?.text, '友军 -9,240 ×4');
  assert.ok(Math.abs(allyPop.sourceRawBreakdown.shadow_clone - 2800.3) < 1e-9);
  const gearPops = pops.filter(p => p.targetId === 'e_gear');
  assert.equal(gearPops.length, 2, 'Arc bolt and frost nova must stay in separate buckets');
  assert.ok(gearPops.some(p => p.text === '电弧 -918 ×2'));
  assert.ok(gearPops.some(p => p.text === '霜环 -333'));
  assert.ok(pops.some(p => p.text === '+480' && p.isHeroSideTrajectory));
  assert.ok(pops.some(p => p.text === '付血 -180' && p.isHeroSideTrajectory));
  assertAccountingConserved(agg6, 'six_categories');
}

function testPopOverloadCapsDeathWaveAndDrain(mod) {
  const { UnifiedCombatPopAggregatorV48 } = mod;
  // Narrow viewport (<768px -> cap 8) & Desktop (>=768px -> cap 12) + 320ms/560ms protection + death/wave flush
  for (const [vw, cap] of [[1280, 12], [390, 8]]) {
    const agg = new UnifiedCombatPopAggregatorV48();
    agg.configure({ speed: 1, viewportWidthPx: vw });
    agg.ingestNonDamageAlert({ alertId: 'ember_1', kind: 'danger_warning', targetId: 'elite_1', label: '熔火余烬 25F' }, 0);

    // Fill cap with evictable DoT pops spawned at t=200ms
    for (let i = 0; i < cap; i++) {
      agg.ingest({ battleId: 'b3', waveSeq: 1, frame: 1, targetId: `t_${i}`, category: 'dot_natural', subtype: 'poison', rawAmount: 50.3 }, 0);
    }
    agg.advanceClock(200);
    assert.equal(agg.getVisiblePops().length, cap);

    // At t=519ms (age 319ms < 320ms), DoT pops are NOT yet evictable -> high-priority burst gets omitted + key cue!
    agg.ingest({ battleId: 'b3', waveSeq: 1, frame: 8, targetId: 't_boss', category: 'burst_cashout', subtype: 'bleed_rend', rawAmount: 999.6 }, 519);
    assert.equal(agg.getVisiblePops().length, cap);
    assert.equal(agg.getKeyEventFallbackCues().length, 1);

    // At t=520ms (age 320ms >= 320ms), DoT pop IS evictable -> new burst evicts 1 DoT pop while keeping cap & conservation!
    agg.ingest({ battleId: 'b3', waveSeq: 1, frame: 9, targetId: 't_boss_2', category: 'burst_cashout', subtype: 'catalysis', rawAmount: 888.4 }, 520);
    assert.equal(agg.getVisiblePops().length, cap);
    assert.equal(agg.getAccountingSnapshot().evictedByOverloadCount, 1);
    assert.equal(agg.getNonDamageAlerts().length, 1, 'Danger warning layer must never be evicted by pop overload');
    assertAccountingConserved(agg, `overload_${vw}`);

    // Target death flushes at final coordinate; wave transition drains pending to 0
    agg.ingest({ battleId: 'b3', waveSeq: 1, frame: 15, targetId: 'dying_mob', category: 'hero_direct', subtype: 'direct', rawAmount: 320.75 }, 530);
    agg.onTargetDeath('dying_mob', { x: 8.45, lane: 2 }, 540);
    assert.equal(agg.getPendingBucketCount(), 0);
    agg.ingest({ battleId: 'b3', waveSeq: 1, frame: 16, targetId: 'wave_end_mob', category: 'ally_subentity', subtype: 'summon', rawAmount: 210.25 }, 545);
    agg.onWaveTransition(1, 550);
    assert.equal(agg.getPendingBucketCount(), 0);
    assertAccountingConserved(agg, `wave_clear_${vw}`);

    // Close stage / switch hero moves remaining pending into omitted and drains cleanly
    agg.ingest({ battleId: 'b3', waveSeq: 2, frame: 20, targetId: 'w2_mob', category: 'dot_natural', subtype: 'burn', rawAmount: 77.5 }, 560);
    agg.closeStageOrSwitchHero();
    assert.equal(agg.getPendingBucketCount(), 0);
    assert.equal(agg.getVisiblePops().length, 0);
    assertAccountingConserved(agg, `hero_switch_${vw}`);
  }
}

verifyZeroDomAndSizeHygiene();
const mod = loadStageV48Modules();
testCadenceHysteresisAndBasicActions(mod);
testCadence2x9FComboAnd5sContinuousAndLifecycle(mod);
testPopWindowBoundariesAndSixCategories(mod);
testPopOverloadCapsDeathWaveAndDrain(mod);
console.log('[V4.8-M02 T06 & T07 Zero-DOM Stage Modules GREEN] Cadence hysteresis/2x-9F/5s-cap and 6-category pop window/overload/conservation verified.');
