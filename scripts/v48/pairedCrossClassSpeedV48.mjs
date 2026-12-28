/**
 * PerpetualDusk V4.8 (M05 · T11 / §9.2) · 384 Directed Cross-Class vs. Paired Class-Expertise Speed Audit
 * Compares all 384 `dual_class` validation cards against same-primary, same-branch, same-level (Lv.75),
 * same-point-budget, same-tier (`graduation`) `class_expertise` across `waves` & `solo_boss` x 3 fixed seeds.
 */

import assert from 'node:assert/strict';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { BALANCE_SEEDS, createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';
import { buildCanonicalHeroBuild, buildTierLoadoutForMastery, getMasteryUiMeta } from '../v41/balance_loadout_presets.mjs';

function runWiredCardBattle(m, pm, branch, fullBuild, mode, seed) {
  const preset = buildTierLoadoutForMastery(m, pm, 'graduation', fullBuild);
  const fx = createScenarioFixture(m, {
    pm, branch, tier: 'graduation', mode, seed, level: 75, monsterLevel: 55, difficulty: 'nightmare',
    overrideEquipped: preset.equippedBySlot, overrideRelics: preset.relicSatchel,
    extraBuild: { secondary: fullBuild.secondary, secondaryPoints: fullBuild.secondaryPoints },
  });
  const { slot, runtime, chronicle, c } = fx;
  const doc = getMasteryUiMeta(pm.masteryId).doctrine;
  const { P, Q, T, U } = fullBuild.primaryPoints;
  const priSkills = doc === 'A' ? [T, P, Q, U, 0, 0] : doc === 'B' ? [T, P, 0, 0, Q, U] : [T, P, 0, 0, 0, 0];
  const sec = fullBuild.secondary;
  const sp = fullBuild.secondaryPoints;
  if (sec.kind === 'class_expertise') {
    slot.secondaryMastery = '';
    slot.charBuild = {
      ...slot.charBuild, allocationVersion: 1, doctrine: doc, branchChoice: branch,
      secMode: 'class_expertise', secResId: sec.resonanceChoiceId, secInhChoiceId: sec.inheritanceChoiceId,
      priSkills, secSkills: [sp.r, sp.t, sp.inh, sp.k],
      ...(sp.t > 0 && sec.transmutationChannels[0] ? { secChannelId: sec.transmutationChannels[0].channelId } : {}),
    };
  } else {
    const secMeta = getMasteryUiMeta(sec.secondaryMasteryId);
    slot.secondaryMastery = secMeta.primaryMastery;
    slot.charBuild = {
      ...slot.charBuild, allocationVersion: 1, doctrine: doc, secDoctrine: secMeta.doctrine, branchChoice: branch,
      secMode: 'dual_class', secResId: sec.resonanceChoiceId, secInhChoiceId: sec.inheritanceChoiceId,
      priSkills, secSkills: [sp.r, sp.t, sp.inh, sp.k],
      ...(sec.enableSingleWolfPath ? { singleWolf: true } : {}),
      ...(sp.t > 0 && sec.transmutationChannels[0] ? { secChannelId: sec.transmutationChannels[0].channelId } : {}),
    };
  }
  if (doc === 'C') {
    const docV2 = m.getPrimaryDoctrineV2(slot.primaryMastery, 'C');
    slot.charBuildV2 = { priRanks: { [docV2.slots.aoe.id]: Q, [docV2.slots.single.id]: U } };
  }
  Object.assign(fx.v41.getSession(), { build: fullBuild });
  runtime.syncFromShellSlot(slot);
  runtime.getLiveWorld().rng = m.createRngStreamsV4(seed);
  runtime.syncLoadoutToLiveWorld();
  m.projectV41LoadoutToHostGameV4(fx.v41);
  m.spawnZoneWaveV4(chronicle, runtime);
  const w = runtime.getLiveWorld();
  if (mode === 'solo_boss') {
    c.enemies = c.enemies.slice(0, 1); w.enemies = w.enemies.slice(0, 1);
    if (c.enemies[0]) { c.enemies[0].isBoss = true; c.enemies[0].isElite = false; }
    if (w.enemies[0]) { w.enemies[0].isEliteOrBoss = true; }
  }
  c.hero.hp = w.hero.life = c.hero.maxHp;
  c.hero.mana = c.hero.mp = c.hero.maxMana;
  w.hero.mana = Math.max(0, c.hero.maxMana - w.hero.reservedMana);
  const maxFrames = mode === 'waves' ? 3000 : 2500;
  const targetWaves = mode === 'waves' ? 5 : 1;
  let frames = 0, wavesCleared = 0, outcome = 'timeout';
  while (frames < maxFrames) {
    const waveRef = c.enemies;
    m.stepLiveCombatTickV4(chronicle, runtime);
    frames++;
    if (waveRef !== c.enemies) {
      if (waveRef.some((e) => e.hp > 0)) { outcome = 'retreat'; break; }
      wavesCleared++;
      if (mode === 'solo_boss' || wavesCleared >= targetWaves) { outcome = 'cleared'; break; }
    }
  }
  return { frames, outcome };
}

function buildPairedCardSpec(m, pm, branch, card, secBudget = null) {
  const raw = m.constructCanonicalBuildForCardV4(card);
  const hasTrans = raw.secondary.transmutationChannels.length > 0;
  const tPts = secBudget ? (hasTrans ? secBudget.t : 0) : (hasTrans ? 7 : 0);
  const secPts = secBudget ?? { r: 5, t: tPts, inh: 5, k: 5 };
  const sec = hasTrans
    ? { ...raw.secondary, transmutationChannels: raw.secondary.transmutationChannels.map((c, i) => ({ ...c, points: i === 0 ? secPts.t : 0 })) }
    : raw.secondary;
  return buildCanonicalHeroBuild(m, pm, branch, 75, { secondary: sec, secondaryPoints: secPts });
}

function evaluateChunk(m, jobs) {
  const rows = [];
  for (const job of jobs) {
    const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === job.mid);
    const card = m.V4_STATIC_REGISTRY_BUNDLE.validationCards.find((c) => c.cardId === job.cardId);
    const expCard = m.V4_STATIC_REGISTRY_BUNDLE.validationCards.find((c) => c.kind === 'class_expertise' && c.primaryMasteryId === job.mid);
    const dualBuild = buildPairedCardSpec(m, pm, job.branch, card);
    const hasExpTrans = m.constructCanonicalBuildForCardV4(expCard).secondary.transmutationChannels.length > 0;
    const dSp = dualBuild.secondaryPoints;
    const expPts = dSp.t > 0 && hasExpTrans ? dSp : dSp.t > 0 ? { r: 8, t: 0, inh: 7, k: 7 } : dSp;
    const expBuild = buildPairedCardSpec(m, pm, job.branch, expCard, expPts);
    for (const mode of ['waves', 'solo_boss']) {
      const dRuns = BALANCE_SEEDS.map((s) => runWiredCardBattle(m, pm, job.branch, dualBuild, mode, s));
      const eRuns = BALANCE_SEEDS.map((s) => runWiredCardBattle(m, pm, job.branch, expBuild, mode, s));
      const ok = dRuns.every((r) => r.outcome === 'cleared') && eRuns.every((r) => r.outcome === 'cleared');
      const dualFrames = Number((dRuns.reduce((s, r) => s + r.frames, 0) / 3).toFixed(2));
      const expFrames = Number((eRuns.reduce((s, r) => s + r.frames, 0) / 3).toFixed(2));
      const speedGainPct = Number((100 * (expFrames / Math.max(1, dualFrames) - 1)).toFixed(2));
      rows.push({ cardId: card.cardId, route: `${job.mid}-${job.branch}`, secondaryMasteryId: card.secondaryMasteryId, mode, ok, dualFrames, expFrames, speedGainPct });
    }
  }
  return rows;
}

if (!isMainThread && workerData?.v48PairedSpeedWorker) {
  const m = await loadBalanceCoreModule();
  parentPort.postMessage(evaluateChunk(m, workerData.jobs));
}

export async function auditPaired384CrossClassSpeedV48(m) {
  const dualCards = m.V4_STATIC_REGISTRY_BUNDLE.validationCards.filter((c) => c.kind === 'dual_class');
  assert.equal(dualCards.length, 384);
  const jobs = dualCards.map((c) => ({ cardId: c.cardId, mid: c.primaryMasteryId, branch: m.constructCanonicalBuildForCardV4(c).branchChoice }));
  const W = Math.max(2, Math.min(8, os.cpus().length || 4));
  const chunks = Array.from({ length: W }, (_, w) => jobs.filter((_, i) => i % W === w));
  const rows = (await Promise.all(chunks.map((chunk) => new Promise((res, rej) => {
    const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { v48PairedSpeedWorker: true, jobs: chunk } });
    wk.on('message', res);
    wk.on('error', rej);
  })))).flat();
  rows.sort((a, b) => b.speedGainPct - a.speedGainPct || a.cardId.localeCompare(b.cardId));
  const incompleteCount = rows.filter((r) => !r.ok).length;
  const peak = rows[0];
  return {
    totalDualCards: 384,
    totalPairedComparisons: rows.length,
    seeds: BALANCE_SEEDS,
    incompleteCount,
    maxAllowedSpeedGainPct: 22.0,
    peakSpeedGainPct: peak.speedGainPct,
    peakCardId: peak.cardId,
    peakRoute: peak.route,
    peakSecondaryMasteryId: peak.secondaryMasteryId,
    peakMode: peak.mode,
    top10: rows.slice(0, 10),
    bottom5: rows.slice(-5),
  };
}
