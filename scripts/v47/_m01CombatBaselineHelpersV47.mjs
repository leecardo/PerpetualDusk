/**
 * PerpetualDusk V4.7 · M01 Combat Counterexample & Diagnostic Baseline Helper (`scripts/v47/_m01CombatBaselineHelpersV47.mjs`)
 * Reproduces `docs/v4.7/v47_dot_and_persistent_refactor_spec.md` §2.1 & §2.2 + D03/D04 baseline probes.
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';

export const ROOT_V47 = fileURLToPath(new URL('../../', import.meta.url));
export const M01_DIAGNOSTIC_SEEDS_V47 = Object.freeze([
  460301, 460302, 460303, 460304, 460305,
  460306, 460307, 460308, 460309, 460310,
]);

const HOTBAR_TO_SLOT = Object.freeze({
  curse_lr: 'T',
  static_field: 'P',
  chain_light: 'Q',
  light_bolt: 'U',
});

export function loadV47CombatApi() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v47-m01-'));
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  const out = join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT_V47,
      contents: `
        export { Game } from './src/core-sim/state';
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/hostSession/shellMasteryTacticsV43';
        export { stepCommittedActionV4 } from './src/core-sim/v4/hostSession/shellCommittedActionV4';
        export { applySecondaryDamageV4 } from './src/core-sim/v4/runtime/frameAilmentAndDefenseV43';
        export * from './src/core-sim/v4/masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43';
        export * from './src/core-sim/v4/runtime/persistentObjects';
      `,
    },
  });
  const req = createRequire(import.meta.url);
  return { api: req(out), cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

function createDiagnosticWorld(api, opts) {
  const enemy = mkDummyEnemyV46('boss', 1e9, 2.0, true);
  enemy.nextAttackFrame = opts.enemyAttacks ? 25 : 1e8;
  enemy.attackDamage = opts.enemyAttackDamage ?? 85;
  const build = mkBuildV46(opts.classId, opts.masteryId, {
    branchChoice: 'L',
    primaryPoints: { P: 12, Q: 12, T: 10, U: 8 },
  });
  const world = api.createInitialBattleWorldV4({
    build,
    rng: api.createRngStreamsV4(opts.seed),
    enemies: [enemy],
    globalFcrPct: opts.fcrPct ?? 0,
    globalIasPct: opts.iasPct ?? 0,
  });
  world.hero.globalIncByElement = [1.2, 0, 0, 0, 1.2, 0];
  world.hero.combatEffects = { ...(world.hero.combatEffects || {}), ailmentMagnitudePct: 40 };
  return world;
}

function checkQFilter(world, qFilter) {
  if (!qFilter || qFilter === 'default') return true;
  if (qFilter === 'forbid_q') return false;
  const target = world.enemies.find((e) => e.life > 0);
  if (!target) return false;
  if (qFilter === 'poison_3x35f') {
    const ok = target.ailments.filter((a) => a.element === 'poison' && a.remainingFrames >= 35);
    return ok.length >= 3;
  }
  if (qFilter === 'bleed_2x40f') {
    const ok = target.ailments.filter((a) => a.element === 'phys' && a.remainingFrames >= 40);
    return ok.length >= 2;
  }
  return true;
}

function makeOnlineChooser(api, world, posture, qFilter) {
  const cStub = { gambitPreset: posture, hero: { absorbShield: 0 }, enemies: [{ hp: 1e9 }] };
  const crStub = {};
  return (isReady) => {
    cStub.hero.absorbShield = world.hero.shield;
    const snap = api.captureLiveMasteryTacticalSnapV43(world, cStub, crStub);
    const legal = (hk) => {
      const slot = HOTBAR_TO_SLOT[hk];
      if (!slot || !isReady(slot)) return false;
      return slot === 'Q' ? checkQFilter(world, qFilter) : true;
    };
    const dec = api.decideMasteryAccurateHeroSkillV43(snap, posture, legal);
    if (!dec) return null;
    return { slot: HOTBAR_TO_SLOT[dec.skKey], multiplier: dec.damageMult };
  };
}

export function runSingleProbeSeedV47(api, opts) {
  const world = createDiagnosticWorld(api, opts);
  const startHp = world.enemies[0].life;
  const choose = opts.kernelAuto ? undefined : makeOnlineChooser(api, world, opts.posture ?? 'balanced', opts.qFilter);
  const counts = { P: 0, Q: 0, T: 0, U: 0 };
  let minHpRatio = 1;
  let minBleedRemOnQPay = Infinity;
  let activeFramesWithAilment = 0;
  const wantElem = opts.masteryId === '2B' ? 'poison' : 'phys';

  for (let f = 0; f < opts.frames; f++) {
    if (opts.infiniteMana) {
      world.hero.mana = Math.max(0, world.hero.maxMana - (world.hero.reservedMana ?? 0));
    }
    const target = world.enemies[0];
    const preBleedMin = target.ailments
      .filter((a) => a.element === 'phys')
      .reduce((m, a) => Math.min(m, a.remainingFrames), Infinity);
    const prevActionRoot = world.activeAction?.rootId ?? null;
    const prevLedgerLen = world.resourceLedger.length;

    api.stepFrameV4(world, { emitStageProjection: false, ...(choose ? { choose } : {}) });

    minHpRatio = Math.min(minHpRatio, world.hero.life / Math.max(1, world.hero.maxLife));
    if (target.ailments.some((a) => a.element === wantElem && a.remainingFrames > 0)) {
      activeFramesWithAilment += 1;
    }
    const curAct = world.activeAction;
    if (curAct && curAct.rootId !== prevActionRoot && curAct.slot in counts) {
      counts[curAct.slot] += 1;
    } else if (!curAct && world.resourceLedger.length > prevLedgerLen) {
      const added = world.resourceLedger.slice(prevLedgerLen);
      if (added.some((r) => String(r.sourceId || '').includes('_T') || String(r.sourceId || '').includes('medium_supply'))) {
        counts.T += 1;
      }
    }
    const newLifePay = world.resourceLedger.slice(prevLedgerLen).find((r) => r.resource === 'life' && r.sourceId === '4b_reckless_rend');
    if (newLifePay && Number.isFinite(preBleedMin)) {
      minBleedRemOnQPay = Math.min(minBleedRemOnQPay, preBleedMin);
    }
  }

  return {
    seed: opts.seed,
    totalDamage: Math.round(startHp - world.enemies[0].life),
    actionCounts: counts,
    minHpPct: Number((minHpRatio * 100).toFixed(2)),
    ailmentCoveragePct: Number(((activeFramesWithAilment / opts.frames) * 100).toFixed(2)),
    minBleedRemFramesOnQPay: Number.isFinite(minBleedRemOnQPay) ? minBleedRemOnQPay : null,
    heroAlive: world.hero.life > 0,
    manaLedgerSpends: world.resourceLedger.filter((r) => r.resource === 'mana').length,
    lifeLedgerSpends: world.resourceLedger.filter((r) => r.resource === 'life' && r.kind !== 'refund').length,
  };
}

export function runPairedDiagnosticGroupV47(api, opts, seeds = M01_DIAGNOSTIC_SEEDS_V47) {
  const perSeed = seeds.map((seed) => runSingleProbeSeedV47(api, { ...opts, seed }));
  const avg = (fn) => Number((perSeed.reduce((s, r) => s + fn(r), 0) / perSeed.length).toFixed(2));
  const minBleeds = perSeed.map((r) => r.minBleedRemFramesOnQPay).filter((v) => v !== null);
  return {
    meanDamage: Math.round(avg((r) => r.totalDamage)),
    meanQCount: avg((r) => r.actionCounts.Q),
    meanPCount: avg((r) => r.actionCounts.P),
    meanMinHpPct: avg((r) => r.minHpPct),
    meanCoveragePct: avg((r) => r.ailmentCoveragePct),
    worstMinBleedRemFramesOnQPay: minBleeds.length > 0 ? Math.min(...minBleeds) : null,
    survivalCount: perSeed.filter((r) => r.heroAlive).length,
    perSeed,
  };
}

export function probeD03AndD04CounterexamplesV47(api) {
  // D03: Toxin Extract currently reads target.ailments[0] regardless of element or remaining base
  const build = mkBuildV46('c1_elementalist', '1A', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2B', inheritanceChoiceId: '2b_inh_toxin_extract', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
  });
  const runExtractOrder = (orderFirst) => {
    const w = api.createInitialBattleWorldV4({
      build, rng: api.createRngStreamsV4(470103), enemies: [mkDummyEnemyV46('e_d03', 1e7, 2.0, true)],
    });
    const weakResidual = { instanceId: 'weak_res', element: 'poison', unamplifiedBasePerSec: 80, remainingFrames: 5, dotMultiplier: 1.2 };
    const strongFull = { instanceId: 'strong_full', element: 'poison', unamplifiedBasePerSec: 240, remainingFrames: 115, dotMultiplier: 1.55 };
    w.enemies[0].ailments = orderFirst === 'weak_first' ? [weakResidual, strongFull] : [strongFull, weakResidual];
    const hp0 = w.enemies[0].life;
    api.stepFrameV4(w, { emitStageProjection: false, choose: (r) => (r('T') ? { slot: 'T', multiplier: 1 } : null) });
    return Math.round(hp0 - w.enemies[0].life);
  };
  const weakFirstBurst = runExtractOrder('weak_first');
  const strongFirstBurst = runExtractOrder('strong_first');

  // D04: detonatePersistentObjectLossyV4 ignores remainingCharges=1 and nextTickFrame=45 (Spec §7.1 T05: 255 vs 85)
  const terminations = [];
  const mineObj = {
    uid: 'm01_d04_mine', kind: 'mine', ownerId: 'hero', carrierId: null,
    pos: { x: 2, y: 0 }, spawnFrame: 0, endFrame: 90, periodFrames: 15, nextTickFrame: 45,
    maxCountGroup: 'keystone_caster_6a_mine', maxGroupInstances: 1,
    element: 'light', basePulseScalar: 100, radius: 4.5, remainingCharges: 1, terminationReason: null,
  };
  const actualLossy = api.detonatePersistentObjectLossyV4(mineObj, 35, true, 0.85, terminations);
  assert.ok(strongFirstBurst > 0, 'D03 Toxin Extract probe must produce positive poison extraction');
  return {
    d03ToxinExtract: {
      weak5fFirstImmediateDamage: weakFirstBurst,
      strong115fFirstImmediateDamage: strongFirstBurst,
      orderSensitiveBugConfirmed: weakFirstBurst !== strongFirstBurst,
    },
    d04PersistentLossy: {
      v46ActualLossyDamage: actualLossy,
      v47ExpectedChargeBoundedDamage: 85,
      overcountConfirmed: actualLossy === 255,
    },
  };
}
