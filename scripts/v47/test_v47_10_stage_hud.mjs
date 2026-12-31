#!/usr/bin/env node
/**
 * PerpetualDusk V4.7fix · Suite 10: Stage DoT Bucket Ordering, Hammer Recall Event Gating & Live DoT HUD Accuracy (FIX-09 stage, FIX-12, FIX-13)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function loadStageHudApi() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-10-'));
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
  try {
    buildSync({
      platform: 'node',
      bundle: true,
      outfile: path.join(tmp, 'api.cjs'),
      alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: ROOT,
        contents: `
          export * from './src/core-sim/v4/index';
          export { stepEnemyAilmentsV4 } from './src/core-sim/v4/runtime/frameAilmentAndDefenseV43';
          export * from './src/render-stage/v47StageFeedbackAggregator';
          export * from './src/render-stage/v47StageCanvasOverlays';
          export * from './src/render-stage/v48UnifiedPopAggregator';
          export { renderLiveEnemyDotStatusHtmlV47 } from './src/ui-shell/controllers/v47AllPagesAndStageUi';
        `,
      },
    });
    return createRequire(import.meta.url)(path.join(tmp, 'api.cjs'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function testFix12SameFrameFlushBeforeNewTickConservation(api) {
  // 100 DPS -> 20 damage at frames 5, 10, 15, 20, 25.
  // 200ms window = 5F: bucket opened at 5F is due at 10F!
  // Old bug flushed AFTER recording 10F tick, resetting or dropping intermediate buckets (yielding 20 instead of 100).
  const b2BL = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L' });
  const w = api.createInitialBattleWorldV4({
    build: b2BL, rng: api.createRngStreamsV4(471012),
    enemies: [mkDummyEnemyV46('e_tick', 50000, 2.0, true)],
  });
  const agg = new api.StageFeedbackAggregatorV47();
  const coord = () => ({ sx: 300, sy: 240 });
  const allPops = [];

  for (let f = 1; f <= 32; f++) {
    w.frame = f;
    const dotTicksV47 = [5, 10, 15, 20, 25].includes(f)
      ? [{ targetId: 'e_tick', sourceCategory: 'plague_primary', element: 'poison', damage: 20 }]
      : [];
    const emitted = agg.ingestWorldStep({
      world: w, events: [], effects: { dotTicksV47 }, waveId: 'wave_1', resolveTargetCoord: coord,
    });
    allPops.push(...emitted);
  }
  const sumTextDmg = allPops
    .filter((p) => p.kind === 'dot')
    .reduce((acc, p) => acc + p.roundedAmount, 0);
  assert.equal(sumTextDmg, 100, `5 ticks x 20 dmg must drain to exact 100 pop sum, got ${sumTextDmg}`);

  // Multi-source same-frame + death flush + wave boundary + peak cap 18
  const agg2 = new api.StageFeedbackAggregatorV47();
  w.frame = 40;
  agg2.ingestWorldStep({
    world: w, events: [],
    effects: {
      dotTicksV47: [
        { targetId: 'e_tick', sourceCategory: 'plague_primary', element: 'poison', damage: 33 },
        { targetId: 'e_tick', sourceCategory: 'bloodsworn_bleed', element: 'phys', damage: 47 },
      ],
    },
    waveId: 'wave_1', resolveTargetCoord: coord,
  });
  w.enemies[0].life = 0;
  w.frame = 41;
  const deathPops = agg2.ingestWorldStep({ world: w, events: [], effects: { dotTicksV47: [] }, waveId: 'wave_1', resolveTargetCoord: coord });
  const deathSum = deathPops.reduce((s, p) => s + p.roundedAmount, 0);
  assert.equal(deathSum, 80, 'Target death must flush both pending source buckets (33 + 47 = 80)');
  assert.equal(agg2.lastTelemetry.pendingDotBuckets, 0);

  // V4.8 §9.2: preserve 1x 200ms expiry, add 2x (240ms) / 5x (300ms) wall-clock boundaries & 12/8 caps
  assert.equal(api.resolvePopWindowMsV48(1), 200);
  assert.equal(api.resolvePopWindowMsV48(2), 240);
  assert.equal(api.resolvePopWindowMsV48(5), 300);
  for (const [spd, winMs] of [[1, 200], [2, 240], [5, 300]]) {
    const uAgg = new api.UnifiedCombatPopAggregatorV48();
    uAgg.configure({ speed: spd, viewportWidthPx: 1280 });
    uAgg.ingest({ battleId: 'b', waveSeq: 1, frame: 1, targetId: 'e1', category: 'dot_natural', subtype: 'poison', rawAmount: 50 }, 1000);
    uAgg.advanceClock(1000 + winMs - 1);
    assert.equal(uAgg.getVisiblePops().length, 0, `${spd}x must stay pending before ${winMs}ms`);
    uAgg.advanceClock(1000 + winMs);
    assert.equal(uAgg.getVisiblePops().length, 1, `${spd}x must flush at ${winMs}ms wall-clock deadline`);
  }
  assert.equal(api.resolveGlobalVisibleCapV48(1280), 12);
  assert.equal(api.resolveGlobalVisibleCapV48(390), 8);
}

function testFix09StageHammerRecallOnlyOnLossyDetonate(api) {
  const b5AL = mkBuildV46('c5_paladin', '5A', { branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } });
  const w = api.createInitialBattleWorldV4({
    build: b5AL, rng: api.createRngStreamsV4(471009),
    enemies: [mkDummyEnemyV46('e_h', 100000, 2.0, true)],
  });
  const agg = new api.StageFeedbackAggregatorV47();
  const coord = () => ({ sx: 320, sy: 220 });

  // 1) T skill `5a_sanctum_shift` reposition WITHOUT `active_lossy_detonate` MUST NOT emit hammerRecallCues!
  w.frame = 10;
  w.activeAction = { rootId: 'act_t_shift', skillId: '5a_sanctum_shift', slot: 'T', startFrame: 10, totalFrames: 8, targetId: 'e_h', tags: [] };
  agg.ingestWorldStep({ world: w, events: [], effects: {}, waveId: 'w1', resolveTargetCoord: coord });
  assert.equal(agg.hammerRecallCues.length, 0, 'T reposition must NOT play hammer recall cue');

  // 2) Real Q recall writing `active_lossy_detonate` in terminationsLog MUST emit exactly 1 hammerRecallCue
  w.frame = 20;
  w.activeAction = { rootId: 'act_q_recall', skillId: '5a_blessed_hammer', slot: 'Q', startFrame: 20, totalFrames: 10, targetId: 'e_h', tags: [] };
  w.terminationsLog.push(
    { objectUid: 'h1', kind: 'hammer', frame: 20, reason: 'active_lossy_detonate', remainingPulsesAtTerm: 3 },
    { objectUid: 'h2', kind: 'hammer', frame: 20, reason: 'active_lossy_detonate', remainingPulsesAtTerm: 2 },
  );
  agg.ingestWorldStep({ world: w, events: [], effects: {}, waveId: 'w1', resolveTargetCoord: coord });
  assert.equal(agg.hammerRecallCues.length, 1, 'Actual Q active_lossy_detonate must emit 1 grouped hammer recall cue');
}

function testFix13DotHudMitigationImmunityHasteAndSeparateExpiry(api) {
  const b2BL = mkBuildV46('c2_necromancer', '2B', { branchChoice: 'L', primaryPoints: { P: 12, Q: 12, T: 10, U: 8 } });
  const w = api.createInitialBattleWorldV4({
    build: b2BL, rng: api.createRngStreamsV4(471013),
    enemies: [mkDummyEnemyV46('e_hud', 100000, 2.0, true)],
  });
  const enemy = w.enemies[0];

  // 1) 100 base for 25F (1s), dotMult=1, 50% poison resist, 5 percentage points penetration (sourcePenetration = 5, NOT 0.05*100=500!)
  // Effective resist = 50 - 5 = 45% -> damage = 100 * (1 - 0.45) = 55 (old code subtracted pen*100 = 500 -> -100% res -> 200!)
  w.hero.sourcePenetration = [0, 0, 0, 0, 5, 0];
  enemy.resistances = [0, 0, 0, 0, 50, 0];
  enemy.ailments = [{
    instanceId: 'plague_1', element: 'poison', unamplifiedBasePerSec: 100,
    remainingFrames: 25, dotMultiplier: 1.0, tickProgress: 0,
  }];
  const proj55 = api.projectLiveEnemyDotBreakdownV47(w, 'e_hud');
  assert.equal(proj55.totalRemainingDamageEst, 55, `Expected 55 remaining dmg (50 res - 5 pen = 45%), got ${proj55.totalRemainingDamageEst}`);

  // 2) Poison immune enemy (resist >= 100 without sunder) -> 0 damage (old code clamped res<=95 and Math.max(1) -> 5!)
  w.hero.sourcePenetration = [0, 0, 0, 0, 0, 0];
  enemy.resistances = [0, 0, 0, 0, 110, 0];
  const projImm = api.projectLiveEnemyDotBreakdownV47(w, 'e_hud');
  assert.equal(projImm.totalRemainingDamageEst, 0, `Immune enemy must project 0 remaining DoT damage, got ${projImm.totalRemainingDamageEst}`);

  // 3) 25F budget with +100% poisonFasterTickPct (2 progress/frame -> 5 ticks * 2.5F = 13F = 0.5s, matching kernel stepEnemyAilmentsV4!)
  enemy.resistances = [0, 0, 0, 0, 0, 0];
  w.hero.combatEffects = { ...(w.hero.combatEffects || {}), poisonFasterTickPct: 100 };
  w.frame = 0;
  enemy.ailments = [{
    instanceId: 'plague_fast', element: 'poison', unamplifiedBasePerSec: 100,
    remainingFrames: 25, dotMultiplier: 1.0, tickProgress: 0,
  }];
  const projFast = api.projectLiveEnemyDotBreakdownV47(w, 'e_hud');
  const wClone = structuredClone(w);
  while (wClone.enemies[0].ailments.length > 0 && wClone.frame < 50) {
    wClone.frame += 1;
    api.stepEnemyAilmentsV4(wClone);
  }
  assert.equal(wClone.frame, 13, 'Kernel exhausts 25F at +100% faster tick in 13 frames');
  assert.equal(projFast.estimatedEndSec, Number((wClone.frame / 25).toFixed(1)), 'HUD estimatedEndSec must match kernel 13F');

  // 4) 75F budget with tickProgress = 2 (no haste) -> 73F = 2.9s (not 3.0s)
  w.hero.combatEffects = { ...(w.hero.combatEffects || {}), poisonFasterTickPct: 0 };
  enemy.ailments = [{
    instanceId: 'plague_73', element: 'poison', unamplifiedBasePerSec: 100,
    remainingFrames: 75, dotMultiplier: 1.0, tickProgress: 2,
  }];
  const proj73 = api.projectLiveEnemyDotBreakdownV47(w, 'e_hud');
  assert.equal(proj73.estimatedEndSec, 2.9, `75F with tickProgress=2 exhausts in 73F (2.9s), got ${proj73.estimatedEndSec}`);

  // 5) Separate expiring flags + origin classification (external poison does NOT inflate own plagueStacks!)
  enemy.ailments = [
    { instanceId: 'plague_own', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 80, dotMultiplier: 1.0, tickProgress: 0 },
    { instanceId: 'bleed_exp', element: 'phys', unamplifiedBasePerSec: 80, remainingFrames: 20, dotMultiplier: 1.0, tickProgress: 0 },
    { instanceId: 'inh_2b_extract_ext', element: 'poison', unamplifiedBasePerSec: 80, remainingFrames: 90, dotMultiplier: 1.0, tickProgress: 0 },
    { instanceId: 'burn_short', element: 'fire', unamplifiedBasePerSec: 40, remainingFrames: 15, dotMultiplier: 1 },
    { instanceId: 'cold_long', element: 'cold', unamplifiedBasePerSec: 40, remainingFrames: 60, dotMultiplier: 1 },
  ];
  const projMix = api.projectLiveEnemyDotBreakdownV47(w, 'e_hud');
  assert.equal(projMix.plagueStacks, 1, 'External toxin extract poison must NOT be counted as own plague stack');
  assert.equal(projMix.bleedStacks, 1);
  assert.equal(projMix.otherDotStacks, 1);
  assert.equal(projMix.plagueExpiringSoon, false);
  assert.equal(projMix.bleedExpiringSoon, true);
  const htmlMix = api.renderLiveEnemyDotStatusHtmlV47(w, 'e_hud');
  assert.ok(htmlMix.includes('data-v47-enemy-status="plague" data-v47-expiring="0"'));
  assert.ok(htmlMix.includes('data-v47-enemy-status="bleed" data-v47-expiring="1"'));
  assert.ok(htmlMix.includes('data-v47-enemy-status="burn" data-v47-expiring="1"'));
  assert.ok(htmlMix.includes('data-v47-enemy-status="frostbite" data-v47-expiring="0"'));
}

const api = loadStageHudApi();
testFix12SameFrameFlushBeforeNewTickConservation(api);
testFix09StageHammerRecallOnlyOnLossyDetonate(api);
testFix13DotHudMitigationImmunityHasteAndSeparateExpiry(api);
console.log('[V47-10 Stage Aggregator & DoT HUD Accuracy GREEN] FIX-09(stage), FIX-12 & FIX-13 all passed.');
