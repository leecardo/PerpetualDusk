#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M05 Deterministic Gate 11: Four-Switch Separation, T10/T11/T15/T16/T19 & Controlled Summary Audit
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BALANCE_SEEDS, createScenarioFixture, loadBalanceCoreModule, runMultiSeedScenario, runSingleCombatSeed } from '../v41/balance_sim_core.mjs';
import { auditDualAndExpertiseMatrix } from '../v41/balance_extended_audits.mjs';
import { attachDecisionTrace } from './decisionTrace.mjs';
import { progression } from './progression.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function verifyFourSwitchAndMonotonicCurves(m) {
  const def = m.getV48BalanceSwitches();
  assert.equal(def.gearV48, true);
  assert.equal(def.skillV48, true);
  for (const [mode, expGear, expSkill] of [['control', false, false], ['skill_only', false, true], ['gear_only', true, false], ['both', true, true]]) {
    m.withV48BalanceSwitches(mode, () => {
      assert.equal(m.isV48GearEffectsEnabled(), expGear, mode);
      assert.equal(m.isV48SkillTuningEnabled(), expSkill, mode);
      assert.equal(m.getV48BalanceSwitches().withdrawn3ARHeatGen25Pct, false);
      assert.equal(m.getV48BalanceSwitches().withdrawn4AManaCostReduction, false);
    });
  }
  assert.deepEqual(m.getV48BalanceSwitches(), def, 'withV48BalanceSwitches must restore previous state');

  let prev = 0;
  for (let lv = 1; lv <= 40; lv++) {
    const cur = m.computeMonotonicSkillFlatPhysV48(lv, 8.5, 0.8);
    assert.ok(cur > prev, `Skill flat phys must strictly increase at lv=${lv}: ${prev} -> ${cur}`);
    prev = cur;
  }
  for (const lv of [1, 5, 10, 20, 35, 50, 52]) {
    assert.equal(m.computeHighLevelPeakFactorV48(lv, 0.25), 1, `Lv.${lv} must stay untouched at 1.0`);
  }
  assert.ok(m.computeHighLevelPeakFactorV48(75, 0.25) < 1 && m.computeHighLevelPeakFactorV48(75, 0.25) >= 0.75);
}

function verifyT15IdleConservationAnd3AR(m) {
  const pm3A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '3A');
  const ctrl = m.withV48BalanceSwitches('control', () => runMultiSeedScenario(m, {
    pm: pm3A, branch: 'R', tier: 'graduation', mode: 'waves', traceV48: true, attachDecisionTrace,
  }, BALANCE_SEEDS));
  const both = runMultiSeedScenario(m, {
    pm: pm3A, branch: 'R', tier: 'graduation', mode: 'waves', traceV48: true, attachDecisionTrace,
  }, BALANCE_SEEDS);
  assert.ok(ctrl.actionIdleRatePct > 30, `Control 3A-R idle expected >30%, got ${ctrl.actionIdleRatePct}%`);
  assert.ok(both.actionIdleRatePct <= 16.0, `Tuned 3A-R graduation waves idle ${both.actionIdleRatePct}% > 16.0%`);
  assert.equal(both.realClearRatePct, 100);
  const reasonSum = Object.values(both.idleReasonCounts).reduce((a, b) => a + b, 0);
  assert.equal(reasonSum, both.totalIdleFrames, 'Idle reason breakdown must conserve 100% of idle frames');

  const plain = runSingleCombatSeed(m, { pm: pm3A, branch: 'R', tier: 'graduation', mode: 'waves', seed: BALANCE_SEEDS[0], traceV48: true });
  const observed = runSingleCombatSeed(m, { pm: pm3A, branch: 'R', tier: 'graduation', mode: 'waves', seed: BALANCE_SEEDS[0], traceV48: true, attachDecisionTrace });
  const { idle, engagedFrames, ...obsBaseTrace } = observed.trace;
  assert.deepEqual({ ...observed, trace: obsBaseTrace }, plain, 'attachDecisionTrace must never mutate combat state');
  assert.equal(idle.length, plain.trace.idleFrames);
  assert.ok(engagedFrames > 0);
}

function verifyT16ProgressionAnd4C12To13(m) {
  const pm4C = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '4C');
  const cp20 = progression(m, pm4C, 20, 8);
  assert.deepEqual(Object.keys(cp20.equippedBySlot).length > 0, true);
  for (const branch of ['L', 'R']) {
    const evalQ = (qPts) => runMultiSeedScenario(m, {
      pm: pm4C, branch, level: 20, difficulty: cp20.difficulty, tier: 'progression', mode: 'waves',
      checkpoint: { ...cp20, build: { ...cp20.build, primaryPoints: { P: 12, Q: qPts, T: 1, U: 0 } } },
    }, BALANCE_SEEDS);
    const q12 = evalQ(12), q13 = evalQ(13);
    assert.ok(q13.effectiveDps >= q12.effectiveDps && q13.avgWaveSec <= q12.avgWaveSec, `4C-${branch} 12->13 inverted`);
  }
}

function verifyT11CardsLedgerAnd6ARMineBlast(m) {
  const dualAudit = auditDualAndExpertiseMatrix(m);
  const fm = dualAudit.full300Matrix;
  assert.equal(fm.totalCards, 405);
  assert.equal(fm.passedCount, 405);
  assert.equal(dualAudit.deadChainCount, 0);
  assert.equal(dualAudit.overflowCount, 0);
  assert.equal(fm.zeroTriggerCount, 0);
  assert.equal(fm.zeroGainCount, 0);
  assert.equal(fm.dpsInvertedCount, 0);

  const pm6A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '6A');
  const ctrl6AR = m.withV48BalanceSwitches('control', () => runSingleCombatSeed(m, { pm: pm6A, branch: 'R', tier: 'graduation', mode: 'waves', seed: BALANCE_SEEDS[0] }));
  const both6AR = runSingleCombatSeed(m, { pm: pm6A, branch: 'R', tier: 'graduation', mode: 'waves', seed: BALANCE_SEEDS[0] });
  assert.ok(both6AR.frames < ctrl6AR.frames, `6A-R tuned mine pulse cadence must clear faster than control (${ctrl6AR.frames}F -> ${both6AR.frames}F)`);
  for (const key of ['direct', 'dot', 'summon', 'merc', 'construct', 'gearProc', 'inheritance']) {
    assert.equal(typeof both6AR.damageLedgerSplitPct[key], 'number', `Missing split ledger key: ${key}`);
  }
}

async function verifyT19MobilityAndFullStashStopResume(m) {
  assert.equal(m.computeCampDepartureFramesV48(8, 0), 8);
  assert.equal(m.computeCampDepartureFramesV48(8, 40), 7);
  assert.equal(m.computeCampDepartureFramesV48(8, 99), 6);

  const pm1A = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === '1A');
  const fx = createScenarioFixture(m, { pm: pm1A, branch: 'L', tier: 'unique', mode: 'waves', seed: BALANCE_SEEDS[0], level: 55 });
  const baseSess = fx.v41.getSession();
  const base = m.FORMAL_CATALOG_V41.getBaseById('v41_base_16_wand_norm');
  const bagCap = m.BAG_CAPACITY_V41 ?? 48;
  const dummyItems = Array.from({ length: bagCap + 499 }, (_, idx) => ({
    itemUid: `fill_${idx}`, baseId: base.baseId, tier: base.tier, rarity: 'rare', itemLevel: 55,
    maxSockets: 0, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 10, totalDustInvested: 0, dropSalvageGold: 5, dropSalvageDust: 1,
  }));
  const fullV41 = new m.V41LiveSession({ initialSession: { ...baseSess, inventory: dummyItems.slice(0, bagCap), stash: dummyItems.slice(bagCap) }, catalog: m.FORMAL_CATALOG_V41 });
  m.registerActiveV41SessionForHostV4(fullV41);
  m.bindV41SessionAccessorForLiveWorldV4(() => fullV41);
  fx.slot.waveSample = { count: 5, frames: 500, difficulty: 'nightmare', areaLevel: 55 };
  Object.assign(fx.chronicle, {
    v4Session: fx.runtime, unclaimedOfflineSeconds: 8 * 3600,
    getUnclaimedOfflineSeconds() { return this.unclaimedOfflineSeconds; },
    flushToIdb: async () => true,
  });
  const stopped = await m.claimRealOfflineRewardsUnifiedV4({ chronicle: fx.chronicle });
  assert.equal(stopped.stopReason, 'stash_full', `Expected stash_full stop, got ${JSON.stringify(stopped)}`);
  assert.ok(stopped.remainingSec > 0 && stopped.settledSec + stopped.remainingSec === 8 * 3600);

  const trimmedV41 = new m.V41LiveSession({ initialSession: { ...fullV41.getSession(), inventory: [], stash: [] }, catalog: m.FORMAL_CATALOG_V41 });
  m.registerActiveV41SessionForHostV4(trimmedV41);
  m.bindV41SessionAccessorForLiveWorldV4(() => trimmedV41);
  fx.chronicle.unclaimedOfflineSeconds = stopped.remainingSec;
  const resumed = await m.claimRealOfflineRewardsUnifiedV4({ chronicle: fx.chronicle });
  assert.equal(resumed.ok, true);
  assert.equal(resumed.remainingSec, 0);
}

function verifyControlledDocAndLegacyGateUpgrades(m) {
  const docPath = path.join(ROOT, 'docs/v4.8/M05_W08_BALANCE_AND_ECONOMY.md');
  assert.equal(fs.existsSync(docPath), true, 'M05_W08_BALANCE_AND_ECONOMY.md must exist');
  const doc = fs.readFileSync(docPath, 'utf8');
  for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    for (const br of ['L', 'R']) {
      assert.ok(doc.includes(`\`${pm.masteryId}-${br}\``), `M05 doc missing route ${pm.masteryId}-${br}`);
    }
  }
  for (const tok of [
    'withdrawn3ARHeatGen25Pct', 'withdrawn3ARHighHeatManaRefund22Pct', 'withdrawn4AManaCostReduction',
    'withdrawn2ALSkeletonInterval11F', 'withdrawn2BLSplashShare65Pct', 'false/false', 'true/false', 'false/true', 'true/true',
  ]) {
    assert.ok(doc.includes(tok), `M05 doc missing required token ${tok}`);
  }
  const v46Script = fs.readFileSync(path.join(ROOT, 'scripts/v46/test_v46_07_dual_balance_and_wt0_survival.mjs'), 'utf8');
  assert.equal(v46Script.includes("'15.70'"), false, 'test_v46_07 must not hardcode 15.70');
  assert.equal(v46Script.includes('4.5.0_BALANCE_METRICS.json'), false, 'test_v46_07 must not fallback to 4.5.0 metrics');
  assert.equal(v46Script.includes('4\\.(6|7|8)\\.0') || v46Script.includes('4.(6|7|8).0'), true, 'test_v46_07 must accept 4.8.0');
}

const m = await loadBalanceCoreModule();
verifyFourSwitchAndMonotonicCurves(m);
verifyT15IdleConservationAnd3AR(m);
verifyT16ProgressionAnd4C12To13(m);
verifyT11CardsLedgerAnd6ARMineBlast(m);
await verifyT19MobilityAndFullStashStopResume(m);
verifyControlledDocAndLegacyGateUpgrades(m);
console.log('[V4.8-M05 Gate 11 GREEN] Four-switch separation, T10/T11/T15/T16/T19, 3A-R <=16% idle, 4C 12->13, 405 cards, full-stash stop/resume & M05 doc ALL PASSED.');
