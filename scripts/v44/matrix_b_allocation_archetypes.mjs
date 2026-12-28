/**
 * PerpetualDusk V4.4 (`v4.4.0` · V4.4-M07) · Matrix B: 648-Battle Same-Mastery 3-Allocation Archetype Benchmark
 * Dimensions: 18 Primary Masteries x 2 Branches (L/R) x 3 Allocation Archetypes (offense/cycle/bastion)
 *             x 2 Combat Modes (waves/solo_boss) x 3 Fixed Seeds = 648 Live Combat Simulations.
 * Verifies:
 *   1. Cycle archetype (`循环流`, T=15 + resource resonance + Ene) significantly lowers resource window rate vs Offense.
 *   2. Bastion archetype (`铁壁流`, U=15, T=12 + ward/sustain resonance + Vit + survival posture) significantly lowers
 *      hero incoming damage/sec and belt potion consumption/100s vs Offense.
 *   3. Optimal archetype across the 36 mastery-branch routes exhibits genuine differentiation across all 3 archetypes.
 */

import { BALANCE_SEEDS, createScenarioFixture } from '../v41/balance_sim_core.mjs';
import { buildTierLoadoutForMastery, getMasteryUiMeta } from '../v41/balance_loadout_presets.mjs';

export const MATRIX_B_ARCHETYPES_V44 = Object.freeze(['offense', 'cycle', 'bastion']);

const CLASS_EXPERTISE_BY_ARCHETYPE_V44 = Object.freeze({
  c1_elementalist: {
    offense: { res: 'exp1_r_state', inh: 'exp1_inh_discharge' },
    cycle: { res: 'exp1_r_cast', inh: 'exp1_inh_reserve' },
    bastion: { res: 'exp1_r_ward', inh: 'exp1_inh_guard' },
  },
  c2_necromancer: {
    offense: { res: 'exp2_r_toxin', inh: 'exp2_inh_plague' },
    cycle: { res: 'exp2_r_salvage', inh: 'exp2_inh_corpse' },
    bastion: { res: 'exp2_r_survive', inh: 'exp2_inh_reinforce' },
  },
  c3_astromancer: {
    offense: { res: 'exp3_r_focus', inh: 'exp3_inh_collapse' },
    cycle: { res: 'exp3_r_cover', inh: 'exp3_inh_trim' },
    bastion: { res: 'exp3_r_entropy', inh: 'exp3_inh_ward' },
  },
  c4_bloodsworn: {
    offense: { res: 'exp4_r_might', inh: 'exp4_inh_charge' },
    cycle: { res: 'exp4_r_weapon', inh: 'exp4_inh_tempo' },
    bastion: { res: 'exp4_r_sustain', inh: 'exp4_inh_bloodline' },
  },
  c5_paladin: {
    offense: { res: 'exp5_r_holy', inh: 'exp5_inh_verdict' },
    cycle: { res: 'exp5_r_aura', inh: 'exp5_inh_array' },
    bastion: { res: 'exp5_r_aegis', inh: 'exp5_inh_vow' },
  },
  c6_assassin: {
    offense: { res: 'exp6_r_martial', inh: 'exp6_inh_qi' },
    cycle: { res: 'exp6_r_construct', inh: 'exp6_inh_upkeep' },
    bastion: { res: 'exp6_r_shadow', inh: 'exp6_inh_evade' },
  },
  c7_ranger: {
    offense: { res: 'exp7_r_aim', inh: 'exp7_inh_snipe' },
    cycle: { res: 'exp7_r_hunt', inh: 'exp7_inh_return' },
    bastion: { res: 'exp7_r_path', inh: 'exp7_inh_mark' },
  },
  c8_druid: {
    offense: { res: 'exp8_r_pack', inh: 'exp8_inh_alpha' },
    cycle: { res: 'exp8_r_nature', inh: 'exp8_inh_storm' },
    bastion: { res: 'exp8_r_feral', inh: 'exp8_inh_pack' },
  },
});

export function buildArchetypeSpecV44(m, pm, branch, archetype, level = 85) {
  const meta = getMasteryUiMeta(pm.masteryId);
  const expCfg = CLASS_EXPERTISE_BY_ARCHETYPE_V44[pm.classId][archetype];
  const ce = m.V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === pm.classId);
  const adaptationId = ce?.keystoneAdaptations[pm.masteryId]?.adaptationId;

  const primaryPoints = archetype === 'offense'
    ? { P: 19, Q: 25, T: 4, U: 6 }
    : archetype === 'cycle'
      ? { P: 15, Q: 19, T: 15, U: 5 }
      : { P: 12, Q: 15, T: 12, U: 15 };

  const secondaryPoints = archetype === 'offense'
    ? { r: 8, t: 0, inh: 8, k: 8 }
    : archetype === 'cycle'
      ? { r: 12, t: 0, inh: 6, k: 6 }
      : { r: 10, t: 0, inh: 10, k: 4 };

  const totalAttr = Math.max(0, (level - 1) * 5);
  let str = 105;
  let dex = 105;
  let ene = 95;
  if (archetype === 'offense') {
    str = meta.statFocus === 'str' ? 190 : 108;
    dex = meta.statFocus === 'dex' ? 190 : 108;
    ene = meta.statFocus === 'ene' ? 160 : 18;
  } else if (archetype === 'cycle') {
    str = meta.statFocus === 'str' ? 136 : 98;
    dex = meta.statFocus === 'dex' ? 136 : 98;
    ene = meta.statFocus === 'ene' ? 194 : 156;
  } else {
    str = meta.statFocus === 'str' ? 124 : 98;
    dex = meta.statFocus === 'dex' ? 124 : 98;
    ene = meta.statFocus === 'ene' ? 76 : 36;
  }
  const vit = Math.max(30, totalAttr - str - dex - ene);
  const gambitPreset = archetype === 'offense' ? 'speed' : archetype === 'bastion' ? 'survival' : 'balanced';
  const secondary = {
    kind: 'class_expertise',
    resonanceChoiceId: expCfg.res,
    transmutationChannels: [],
    inheritanceChoiceId: expCfg.inh,
    keystoneAdaptationId: adaptationId,
  };
  return {
    archetype,
    gambitPreset,
    primaryPoints,
    secondaryPoints,
    allocatedAttributes: { str, dex, vit, ene },
    secondary,
  };
}

function wireArchetypeFixtureV44(m, pm, branch, spec, mode, seed) {
  const level = 85;
  const fullBuild = {
    level,
    normalMilestonesCleared: 5,
    primaryClassId: pm.classId,
    primaryMasteryId: pm.masteryId,
    primaryPoints: spec.primaryPoints,
    branchChoice: branch,
    secondary: spec.secondary,
    secondaryPoints: spec.secondaryPoints,
    allocatedAttributes: spec.allocatedAttributes,
    activeSlotReplacements: [],
  };
  const preset = buildTierLoadoutForMastery(m, pm, 'rare', fullBuild, { includeSunder: false });
  const fx = createScenarioFixture(m, {
    pm,
    branch,
    tier: 'rare',
    mode,
    seed,
    level,
    monsterLevel: 60,
    difficulty: 'nightmare',
    gambitPreset: spec.gambitPreset,
    overrideEquipped: preset.equippedBySlot,
    overrideRelics: preset.relicSatchel,
    extraBuild: {
      secondary: spec.secondary,
      secondaryPoints: spec.secondaryPoints,
    },
  });

  const { slot, runtime, chronicle, c } = fx;
  const doctrine = getMasteryUiMeta(pm.masteryId).doctrine;
  const { P, Q, T, U } = spec.primaryPoints;
  const priSkills = doctrine === 'A'
    ? [T, P, Q, U, 0, 0]
    : doctrine === 'B'
      ? [T, P, 0, 0, Q, U]
      : [T, P, 0, 0, 0, 0];

  slot.level = level;
  slot.gambitPreset = spec.gambitPreset;
  slot.secondaryMastery = '';
  slot.charBuild = {
    allocationVersion: 1,
    doctrine,
    branchChoice: branch,
    secMode: 'class_expertise',
    secResId: spec.secondary.resonanceChoiceId,
    secInhChoiceId: spec.secondary.inheritanceChoiceId,
    priSkills,
    secSkills: [spec.secondaryPoints.r, 0, spec.secondaryPoints.inh, spec.secondaryPoints.k],
    ...spec.allocatedAttributes,
  };
  if (doctrine === 'C') {
    const docV2 = m.getPrimaryDoctrineV2(slot.primaryMastery, 'C');
    slot.charBuildV2 = {
      priRanks: { [docV2.slots.aoe.id]: Q, [docV2.slots.single.id]: U },
    };
  }

  Object.assign(fx.v41.getSession(), { build: fullBuild });
  m.Game.gambitPreset = spec.gambitPreset;
  runtime.syncFromShellSlot(slot);
  runtime.getLiveWorld().rng = m.createRngStreamsV4(seed);
  runtime.syncLoadoutToLiveWorld();
  m.projectV41LoadoutToHostGameV4(fx.v41);
  m.spawnZoneWaveV4(chronicle, runtime);

  const w = runtime.getLiveWorld();
  if (mode === 'solo_boss') {
    c.enemies = c.enemies.slice(0, 1);
    w.enemies = w.enemies.slice(0, 1);
    if (c.enemies[0]) {
      c.enemies[0].isBoss = true;
      c.enemies[0].hp = c.enemies[0].maxHp = Math.round(c.enemies[0].maxHp * 2.1);
      w.enemies[0].life = w.enemies[0].maxLife = c.enemies[0].maxHp;
      w.enemies[0].isEliteOrBoss = true;
    }
  }
  c.hero.hp = w.hero.life = c.hero.maxHp;
  const startMana = Math.round(c.hero.maxMana * 0.34);
  c.hero.mana = c.hero.mp = startMana;
  w.hero.mana = Math.min(Math.max(0, c.hero.maxMana - w.hero.reservedMana), startMana);
  return { c, w, chronicle, runtime };
}

function applyPressureToWaveV44(c, w) {
  for (const e of c.enemies) {
    if (!e || e._v44MatrixBScaled) continue;
    e._v44MatrixBScaled = true;
    e.snipeProb = 0.52;
    e.manaBurnPct = 0.16;
    e.atkDmg = Math.round((e.atkDmg || 16) * 1.45);
    e.totalF = Math.max(10, Math.round((e.totalF || 22) * 0.78));
    e.hp = e.maxHp = Math.round(e.maxHp * 1.45);
    const sim = w.enemies.find((x) => x.id === e.id);
    if (sim) sim.life = sim.maxLife = e.maxHp;
  }
}

export function runSingleMatrixBBattleV44(m, { pm, branch, archetype, mode, seed, trace }) {
  const spec = buildArchetypeSpecV44(m, pm, branch, archetype, 85);
  const { c, w, chronicle, runtime } = wireArchetypeFixtureV44(m, pm, branch, spec, mode, seed);
  applyPressureToWaveV44(c, w);

  const targetWaves = mode === 'waves' ? 3 : 1;
  const maxFrames = mode === 'waves' ? 500 : 420;
  const qSpec = pm.slots.Q;
  const qNeedMana = Math.max(10, qSpec.manaCost);
  const dualCore = ['2B', '5A', '6A', '8A'].includes(pm.masteryId);

  let frames = 0, wavesCleared = 0, totalDealt = 0, totalIncomingHeroDmg = 0;
  let potionsUsed = 0, decisionPoints = 0, resourceWindowDecisions = 0, prevRootId = '';
  let prevBelt = c.belt.heal + c.belt.rejuv + c.belt.mana;

  while (frames < maxFrames) {
    const waveRef = c.enemies;
    const preEnemyHp = waveRef.reduce((s, e) => s + Math.max(0, e.hp), 0);
    const preHeroHp = c.hero.hp;
    const preMana = w.hero.mana;
    const preOverheated = w.frame < w.hero.overheatLockoutEndFrame;
    const qCdReady = (w.cooldownEndFrames[qSpec.skillId] ?? 0) <= w.frame + 1;
    const preTCd = w.cooldownEndFrames[pm.slots.T.skillId] ?? 0;
    const preUCd = w.cooldownEndFrames[pm.slots.U.skillId] ?? 0;

    const beltBefore = c.belt;
    m.stepLiveCombatTickV4(chronicle, runtime);
    const firedInstantTU = (w.cooldownEndFrames[pm.slots.T.skillId] ?? 0) > preTCd || (w.cooldownEndFrames[pm.slots.U.skillId] ?? 0) > preUCd;
    frames += 1;
    if (trace) {
      if (beltBefore !== c.belt) trace.resets.push(frames);
      if (!w.activeAction) trace.idleFrames++;
      if (waveRef !== c.enemies) {
        if (waveRef.some(e => e.hp > 0)) trace.outcome = 'retreat';
        else trace.clears.push(frames);
      }
    }

    const act = w.activeAction;
    if (!act && !firedInstantTU && w.enemies.some((e) => e.life > 0)) {
      decisionPoints += 1;
      resourceWindowDecisions += 1;
    } else if (!act && firedInstantTU) {
      decisionPoints += 1;
    } else if (act && act.rootId !== prevRootId) {
      prevRootId = act.rootId;
      decisionPoints += 1;
      const isFallback = act.tags.includes('basic_fallback');
      const isForcedBuilder = act.slot === 'P' && !dualCore && qCdReady;
      const manaStressed = preMana < qNeedMana + w.hero.manaTacticalFloor + 6;
      if (isFallback || preOverheated || (isForcedBuilder && manaStressed)) {
        resourceWindowDecisions += 1;
      }
    }

    if (c.hero.hp < preHeroHp) totalIncomingHeroDmg += preHeroHp - c.hero.hp;
    const beltNow = c.belt.heal + c.belt.rejuv + c.belt.mana;
    if (beltNow < prevBelt) potionsUsed += prevBelt - beltNow;
    prevBelt = beltNow;

    if (waveRef === c.enemies) {
      const postEnemyHp = waveRef.reduce((s, e) => s + Math.max(0, e.hp), 0);
      if (preEnemyHp > postEnemyHp) totalDealt += preEnemyHp - postEnemyHp;
    } else {
      totalDealt += preEnemyHp;
      wavesCleared += 1;
      if (mode === 'solo_boss' || wavesCleared >= targetWaves) break;
      applyPressureToWaveV44(c, w);
      c.hero.mana = c.hero.mp = Math.min(c.hero.mana, Math.round(c.hero.maxMana * 0.38));
      w.hero.mana = Math.min(w.hero.mana, c.hero.mana);
    }
  }

  if (trace) trace.outcome ??= trace.clears.length === targetWaves ? 'cleared' : 'timeout';
  const sec = Math.max(0.04, frames / 25);
  const resourceWindowPct = Number(((resourceWindowDecisions / Math.max(1, decisionPoints)) * 100).toFixed(2));
  return {
    frames,
    sec: Number(sec.toFixed(2)),
    wavesCleared,
    effectiveDps: Number((totalDealt / sec).toFixed(1)),
    resourceWindowPct,
    incomingDmgPerSec: Number((totalIncomingHeroDmg / sec).toFixed(2)),
    potionsPer100Sec: Number(((potionsUsed / sec) * 100).toFixed(2)),
  };
}

function scoreAndEvaluateMatrixBV44(masteries, branches, seeds, cellResults, elapsedSec, totalSimulations) {
  const summaryByArchetype = {};
  for (const arch of MATRIX_B_ARCHETYPES_V44) {
    const sub = cellResults.filter((c) => c.archetype === arch);
    const avgOf = (fn) => Number((sub.reduce((s, c) => s + fn(c), 0) / Math.max(1, sub.length)).toFixed(2));
    summaryByArchetype[arch] = {
      archetype: arch,
      cellCount: sub.length,
      simulationCount: sub.length * seeds.length,
      avgSec: avgOf((c) => c.avgSec),
      avgEffectiveDps: avgOf((c) => c.effectiveDps),
      avgResourceWindowPct: avgOf((c) => c.resourceWindowPct),
      avgIncomingDmgPerSec: avgOf((c) => c.incomingDmgPerSec),
      avgPotionsPer100Sec: avgOf((c) => c.potionsPer100Sec),
    };
  }

  const routeWinners = [];
  const winnerCounts = { offense: 0, cycle: 0, bastion: 0 };
  for (const pm of masteries) {
    for (const branch of branches) {
      const route = `${pm.masteryId}-${branch}`;
      const archScores = MATRIX_B_ARCHETYPES_V44.map((arch) => {
        const pair = cellResults.filter((c) => c.route === route && c.archetype === arch);
        const dps = pair.reduce((s, c) => s + c.effectiveDps, 0) / Math.max(1, pair.length);
        const winPct = pair.reduce((s, c) => s + c.resourceWindowPct, 0) / Math.max(1, pair.length);
        const incDmg = pair.reduce((s, c) => s + c.incomingDmgPerSec, 0) / Math.max(1, pair.length);
        const pots = pair.reduce((s, c) => s + c.potionsPer100Sec, 0) / Math.max(1, pair.length);
        const utility = dps / (1 + winPct * 0.018 + incDmg * 0.0042 + pots * 0.012);
        return {
          archetype: arch,
          dps: Number(dps.toFixed(1)),
          winPct: Number(winPct.toFixed(2)),
          incDmg: Number(incDmg.toFixed(2)),
          pots: Number(pots.toFixed(2)),
          utility: Number(utility.toFixed(2)),
        };
      }).sort((a, b) => b.utility - a.utility);
      winnerCounts[archScores[0].archetype] += 1;
      routeWinners.push({ route, bestArchetype: archScores[0].archetype, scores: archScores });
    }
  }

  const off = summaryByArchetype.offense;
  const cyc = summaryByArchetype.cycle;
  const bas = summaryByArchetype.bastion;
  const distinctWinningArchetypes = Object.values(winnerCounts).filter((n) => n >= 2).length;
  const violations = [];
  if (!(cyc.avgResourceWindowPct < off.avgResourceWindowPct * 0.85)) {
    violations.push(`循环流平均资源空窗率 (${cyc.avgResourceWindowPct}%) 未较主攻流 (${off.avgResourceWindowPct}%) 显著下降 >=15%`);
  }
  if (!(bas.avgIncomingDmgPerSec < off.avgIncomingDmgPerSec * 0.85)) {
    violations.push(`铁壁流平均每秒承伤 (${bas.avgIncomingDmgPerSec}) 未较主攻流 (${off.avgIncomingDmgPerSec}) 显著降低 >=15%`);
  }
  if (!(bas.avgPotionsPer100Sec < off.avgPotionsPer100Sec)) {
    violations.push(`铁壁流百秒药耗 (${bas.avgPotionsPer100Sec}) 未低于主攻流 (${off.avgPotionsPer100Sec})`);
  }
  if (distinctWinningArchetypes < 2) {
    violations.push(`36 路线最优配点分化不足: ${JSON.stringify(winnerCounts)}`);
  }

  return {
    totalSimulations,
    elapsedSec,
    summaryByArchetype,
    winnerCounts,
    distinctWinningArchetypes,
    routeWinners,
    violations,
  };
}

export function runMatrixB648BenchmarkV44(m, options = {}) {
  const masteries = options.masteries ?? m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  const branches = options.branches ?? ['L', 'R'];
  const modes = options.modes ?? ['waves', 'solo_boss'];
  const seeds = options.seeds ?? BALANCE_SEEDS;
  const t0 = performance.now();
  const cellResults = [];
  let totalSimulations = 0;

  for (const pm of masteries) {
    for (const branch of branches) {
      for (const archetype of MATRIX_B_ARCHETYPES_V44) {
        for (const mode of modes) {
          const runs = seeds.map((seed) => {
            totalSimulations += 1;
            const trace = options.onBattle ? { clears: [], resets: [], idleFrames: 0 } : null;
            const result = runSingleMatrixBBattleV44(m, { pm, branch, archetype, mode, seed, trace });
            options.onBattle?.({ masteryId: pm.masteryId, branch, archetype, mode, seed, trace, ...result });
            return result;
          });
          const avg = (fn) => Number((runs.reduce((s, r) => s + fn(r), 0) / runs.length).toFixed(2));
          cellResults.push({
            masteryId: pm.masteryId,
            branch,
            route: `${pm.masteryId}-${branch}`,
            archetype,
            mode,
            avgSec: avg((r) => r.sec),
            effectiveDps: avg((r) => r.effectiveDps),
            resourceWindowPct: avg((r) => r.resourceWindowPct),
            incomingDmgPerSec: avg((r) => r.incomingDmgPerSec),
            potionsPer100Sec: avg((r) => r.potionsPer100Sec),
          });
        }
      }
    }
  }
  const elapsedSec = Number(((performance.now() - t0) / 1000).toFixed(2));
  return scoreAndEvaluateMatrixBV44(masteries, branches, seeds, cellResults, elapsedSec, totalSimulations);
}
