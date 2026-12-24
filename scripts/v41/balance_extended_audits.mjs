/**
 * PerpetualDusk V4.1.0.19 · Extended Balance Audits (Work Package 19-B)
 * Covers:
 *  1. 56 Directed Dual-Class Combinations + 8 Class Expertises (legality, triggers, overflow screening)
 *  2. 3 Tactical Modes (speed / balanced / survival)
 *  3. All Difficulties (Normal / Nightmare / Hell with 6-elem sunder) + Hardcore mode
 *  4. Normal Live Combat (100 waves) vs Long-Duration Offline (2h / 8h / 24h) Separate Statistics
 */

import {
  buildCanonicalHeroBuild,
  buildTierLoadoutForMastery,
} from './balance_loadout_presets.mjs';
import {
  BALANCE_SEEDS,
  createScenarioFixture,
  runMultiSeedScenario,
  runSingleCombatSeed,
} from './balance_sim_core.mjs';
import { bindCrossStoreFixtureForLiveAudit } from './balance_cross_store_fixture.mjs';
import {
  auditNoCheat300CardsV43,
  wireRealCompiledLoadoutToWorldV43,
} from '../v43/_auditHelpersV43.mjs';

function checkSecondaryEffects(m, buildSpec, createWorld) {
  const refWorld = createWorld(buildSpec);
  const passive = m.evaluateWorldSecondaryPassivesV43(refWorld);
  const hasResonance = passive.activeResonanceId === buildSpec.secondary.resonanceChoiceId && passive.resonanceIncDamage > 0;
  const noTransWorld = createWorld({
    ...buildSpec, secondary: { ...buildSpec.secondary, transmutationChannels: [] },
  });
  const withoutTransmute = m.evaluateWorldSecondaryPassivesV43(noTransWorld);
  const transCount = Number(JSON.stringify(passive) !== JSON.stringify(withoutTransmute));
  const effects = w => JSON.stringify([w.hero, w.triggers, w.companions, w.persistentObjects, w.enemies, w.activeAction?.routeMultiplier]);
  function changesCombat(controlBuild) {
    const reference = createWorld(buildSpec);
    const control = createWorld(controlBuild);
    for (let i = 0; i < 300; i++) {
      m.stepFrameV4(reference, { emitStageProjection: false });
      m.stepFrameV4(control, { emitStageProjection: false });
      if (effects(reference) !== effects(control)) return true;
    }
    return false;
  }
  const hasInheritance = changesCombat({ ...buildSpec, secondary: { ...buildSpec.secondary, inheritanceChoiceId: undefined } });
  const resonanceEffective = changesCombat({ ...buildSpec, secondaryPoints: { ...buildSpec.secondaryPoints, r: 0 } });
  return { hasResonance, resonanceEffective, hasInheritance, transCount };
}

function buildGraduationCardSpecV43(m, pm, card) {
  const rawSpec = m.constructCanonicalBuildForCardV4(card);
  const hasTrans = rawSpec.secondary.transmutationChannels.length > 0;
  const tPts = hasTrans ? 7 : 0;
  const secSpec = hasTrans
    ? {
        ...rawSpec.secondary,
        transmutationChannels: rawSpec.secondary.transmutationChannels.map((c, idx) => ({ ...c, points: idx === 0 ? tPts : 0 })),
      }
    : rawSpec.secondary;
  return buildCanonicalHeroBuild(m, pm, rawSpec.branchChoice, 85, {
    secondary: secSpec,
    secondaryPoints: { r: 4, t: tPts, inh: 5, k: 4 },
  });
}

function runArchetypeProbe(m, card, seed) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === card.primaryMasteryId);
  const buildSpec = buildGraduationCardSpecV43(m, pm, card);
  const preset = buildTierLoadoutForMastery(m, pm, 'graduation', buildSpec);
  const compiled = m.compileLoadoutToBattleWorldV4({
    build: buildSpec,
    equippedBySlot: preset.equippedBySlot,
    mercEquippedBySlot: {},
    relicSatchel: preset.relicSatchel,
    catalog: m.FORMAL_CATALOG_V41,
  });
  const check = m.compileBuildV4({
    build: buildSpec,
    loadout: compiled.compilerLoadout,
    hasCompanionOrMercenaryConfigured: true,
  });
  const illegalIssues = (check.diagnostics ?? []).filter((i) => i.severity === 'illegal');

  const startHp = 900000;
  const createWorld = build => {
    const w = m.createInitialBattleWorldV4({
      build,
      commandPerm: compiled.commandPerm,
      summonDamageInc: compiled.summonDamageInc,
      summonIasPct: compiled.summonIasPct,
      summonLifeInc: compiled.summonLifeInc,
      rng: m.createRngStreamsV4(seed),
      equipmentLoadout: compiled.compilerLoadout,
      weaponMainPhys: compiled.mainHandCarrier?.effectivePhys ?? 60,
      weaponOffPhys: compiled.offHandCarrier?.effectivePhys ?? 0,
      equippedShieldPhys: compiled.offHandCarrier?.actionBaseKind === 'B' ? compiled.offHandCarrier.effectivePhys : 0,
      equippedBootPhys: compiled.bootCarrier?.effectiveKickPhys ?? 70,
      hasMercenaryRecruited: true,
      enemies: [{
        id: 'arch_boss', x: 2.5, y: 0, life: startHp, maxLife: startHp, isEliteOrBoss: true,
        resistances: [25, 25, 25, 25, 25, 25], ailments: [], attackDamage: 32,
        attackIntervalFrames: 20, nextAttackFrame: 20, deathSettled: false,
      }],
    });
    wireRealCompiledLoadoutToWorldV43(m, w, compiled);
    return w;
  };
  const world = createWorld(buildSpec);

  let maxSingleHit = 0;
  let totalHits = 0;
  let overflowDetected = false;
  for (let f = 0; f < 300; f++) {
    const before = world.enemies[0].life;
    m.stepFrameV4(world, { emitStageProjection: false });
    const delta = before - world.enemies[0].life;
    if (!Number.isFinite(world.enemies[0].life) || delta > 1e6) overflowDetected = true;
    if (delta > 0) {
      totalHits += 1;
      if (delta > maxSingleHit) maxSingleHit = delta;
    }
    if (world.enemies[0].life <= 0) break;
  }

  const dealt = Math.round(startHp - world.enemies[0].life);
  const { hasResonance, resonanceEffective, hasInheritance, transCount } = checkSecondaryEffects(m, buildSpec, createWorld);
  const keystoneFired = world.keystoneState.firedCount;

  return {
    cardId: card.cardId,
    pairId: card.pairIdOrExpertiseId,
    kind: card.kind,
    primaryMasteryId: card.primaryMasteryId,
    secondaryMasteryId: card.secondaryMasteryId ?? 'expertise',
    readiness: check.readiness,
    illegalCount: illegalIssues.length,
    dealt300F: dealt,
    totalHits,
    maxSingleHit: Math.round(maxSingleHit),
    hasResonance: hasResonance && resonanceEffective,
    transmutationChannelCount: transCount,
    hasInheritance,
    keystoneFired,
    overflowDetected,
    ok: check.readiness === 'runnable' && illegalIssues.length === 0 && dealt > 0 && !overflowDetected &&
      keystoneFired > 0 && hasResonance && resonanceEffective && transCount > 0 && hasInheritance,
  };
}

export function auditDualAndExpertiseMatrix(m) {
  const dualCards = [];
  for (const pair of m.V4_STATIC_REGISTRY_BUNDLE.dualPairs) {
    const card = m.V4_STATIC_REGISTRY_BUNDLE.validationCards.find(
      (c) => c.kind === 'dual_class' && c.pairIdOrExpertiseId === pair.pairId,
    );
    if (card) dualCards.push(card);
  }
  const expCards = [];
  for (const exp of m.V4_STATIC_REGISTRY_BUNDLE.classExpertises) {
    const card = m.V4_STATIC_REGISTRY_BUNDLE.validationCards.find(
      (c) => c.kind === 'class_expertise' && c.pairIdOrExpertiseId === exp.expertiseId,
    );
    if (card) expCards.push(card);
  }

  const dualResults = dualCards.map((c, idx) => runArchetypeProbe(m, c, BALANCE_SEEDS[0] + idx));
  const expertiseResults = expCards.map((c, idx) => runArchetypeProbe(m, c, BALANCE_SEEDS[1] + idx));
  const all = [...dualResults, ...expertiseResults];
  const deadChains = all.filter((r) => !r.ok);
  const overflows = all.filter((r) => r.overflowDetected);
  const keystoneTriggeredCount = all.filter((r) => r.keystoneFired > 0).length;
  const cardMatrix = auditNoCheat300CardsV43(m, { frames: 300 });
  const full300PassedCount = cardMatrix.rows.filter(
    (r) => r.disabledSlots === 0 && r.firedCount > 0 && r.effectiveGain > 0 && !r.dpsInverted,
  ).length;

  return {
    dualPairCount: dualResults.length,
    expertiseCount: expertiseResults.length,
    passedCount: all.filter((r) => r.ok).length,
    totalCount: all.length,
    deadChainCount: deadChains.length,
    overflowCount: overflows.length,
    keystoneTriggeredCount,
    maxSingleHitAcrossAll: Math.max(...all.map((r) => r.maxSingleHit)),
    dualResults,
    expertiseResults,
    resonanceCount: all.filter(r => r.hasResonance).length,
    transmutationCount: all.filter(r => r.transmutationChannelCount > 0).length,
    inheritanceCount: all.filter(r => r.hasInheritance).length,
    deadChains,
    full300Matrix: {
      totalCards: cardMatrix.totalCards,
      passedCount: full300PassedCount,
      disabledLoadoutCount: cardMatrix.disabledLoadoutCount,
      zeroTriggerCount: cardMatrix.zeroTriggerCount,
      zeroGainCount: cardMatrix.zeroGainCount,
      dpsInvertedCount: cardMatrix.dpsInvertedCount,
    },
  };
}

export function auditTacticalModes(m) {
  const repRoutes = [
    ['1A', 'L'], ['4A', 'L'], ['5B', 'R'], ['6A', 'L'], ['7A', 'L'], ['8C', 'R'],
  ];
  const presets = ['speed', 'balanced', 'survival'];
  const rows = [];
  for (const [mid, branch] of repRoutes) {
    const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === mid);
    const byPreset = {};
    for (const gambitPreset of presets) {
      const res = runMultiSeedScenario(m, {
        pm, branch, tier: 'unique', mode: 'waves', targetWaves: 5,
        level: 75, monsterLevel: 55, difficulty: 'nightmare', gambitPreset,
      }, BALANCE_SEEDS);
      byPreset[gambitPreset] = {
        avgWaveSec: res.avgWaveSec,
        effectiveDps: res.effectiveDps,
        potionsPer100Sec: res.potionsPer100Sec,
        mercSurvivalRatePct: res.mercSurvivalRatePct,
        mercDeathsPer100Waves: res.mercDeathsPer100Waves,
      };
    }
    rows.push({
      route: `${mid}-${branch}`,
      ...byPreset,
      speedFasterOrEqSurvival: byPreset.speed.avgWaveSec <= byPreset.survival.avgWaveSec * 1.05,
    });
  }
  const avgMetric = (preset, key) => Number((rows.reduce((s, r) => s + r[preset][key], 0) / rows.length).toFixed(2));
  return {
    routes: rows,
    summary: {
      speed: {
        avgWaveSec: avgMetric('speed', 'avgWaveSec'),
        effectiveDps: avgMetric('speed', 'effectiveDps'),
        potionsPer100Sec: avgMetric('speed', 'potionsPer100Sec'),
        mercSurvivalRatePct: avgMetric('speed', 'mercSurvivalRatePct'),
      },
      balanced: {
        avgWaveSec: avgMetric('balanced', 'avgWaveSec'),
        effectiveDps: avgMetric('balanced', 'effectiveDps'),
        potionsPer100Sec: avgMetric('balanced', 'potionsPer100Sec'),
        mercSurvivalRatePct: avgMetric('balanced', 'mercSurvivalRatePct'),
      },
      survival: {
        avgWaveSec: avgMetric('survival', 'avgWaveSec'),
        effectiveDps: avgMetric('survival', 'effectiveDps'),
        potionsPer100Sec: avgMetric('survival', 'potionsPer100Sec'),
        mercSurvivalRatePct: avgMetric('survival', 'mercSurvivalRatePct'),
      },
    },
  };
}

function auditHardcoreRules(m) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '5B');
  // 1. Lethal frame: hardcore defeat settled, zero wave payout
  const buildSpec = buildCanonicalHeroBuild(m, pm, 'L', 40);
  const v41 = new m.V41LiveSession({
    initialSession: m.createFreshPioneerSessionV41({
      accountId: 'hc_audit', slotId: 'hc_1', domain: 'expert', heroName: '专家测试', build: buildSpec,
    }),
    catalog: m.FORMAL_CATALOG_V41,
  });
  m.registerActiveV41SessionForHostV4(v41);
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);

  const slot = {
    slotId: 'hc_1', heroName: '专家测试', level: 40, realm: 'hardcore', difficulty: 'nightmare',
    primaryMastery: 'holy_crusader', gambitPreset: 'balanced', battleTrackMode: 'waypoint',
    currentNodeId: 'd3_node', isFallenHardcore: false,
    charBuild: { allocationVersion: 1, doctrine: 'B', branchChoice: 'L', priSkills: [10, 10, 0, 0, 10, 10], secSkills: [0, 0, 0, 0] },
  };
  let defeatCount = 0;
  const chronicle = {
    initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot,
    getCurrentDagNode: () => ({ act: 2, depth: 6, lvl: 45, type: 'combat', name: '专家试炼' }),
    syncDagToLegacyMapNodes: () => {}, syncLedgerScopesAndSave: () => {},
    settleDefeat: () => { defeatCount += 1; slot.isFallenHardcore = true; },
  };
  m.Game.gambits = [{ kind: 'evacuate', enabled: false, threshold: 25 }];
  m.Game.combat = {
    tick: 1, hero: { hp: 100, maxHp: 500, mana: 100, maxMana: 100, mp: 100, maxMp: 100, state: 'idle', elapsed: 0, totalF: 10 },
    merc: { hp: 0, maxHp: 400, reviveTicks: 999 }, belt: { heal: 0, rejuv: 0, mana: 0 },
    enemies: [], recentDmgWindow: [], defenseEvents: [],
  };
  const runtime = new m.V4LiveRuntimeSession({ accountId: 'hc_audit', port: null });
  runtime.syncFromShellSlot(slot);
  m.bindShellLiveActionHostV4(chronicle, () => runtime);
  m.spawnZoneWaveV4(chronicle, runtime);
  const w = runtime.getLiveWorld();
  const orig = runtime.stepLiveFrame.bind(runtime);
  runtime.stepLiveFrame = (...args) => {
    const res = orig(...args);
    w.hero.life = 0;
    for (const e of w.enemies) e.life = 0;
    return res;
  };
  m.stepLiveCombatTickV4(chronicle, runtime);
  const lethalZeroPayoutOk = defeatCount === 1 && slot.isFallenHardcore === true && v41.getSession().claimWatermark === 0;

  // 2. Tactical evacuation circuit-breaker
  slot.isFallenHardcore = false;
  slot.currentNodeId = 'd3_node';
  slot._manualCampHold = false;
  m.Game.gambits = [{ kind: 'evacuate', enabled: true, threshold: 35 }];
  m.Game.combat.hero.hp = 80;
  m.Game.combat.hero.maxHp = 500;
  m.Game.combat.belt = { heal: 0, rejuv: 0, mana: 0 };
  m.Game.combat.enemies = [{ id: 'e0', hp: 1000, maxHp: 1000, atkDmg: 10, totalF: 50, elapsed: 0 }];
  const escaped = m.stepEnemyCounterAndPotionsV4(m.Game.combat, chronicle, slot, {}, {}, m.Game.combat.enemies);
  const evacuateOk = escaped === true && slot.currentNodeId === 'd0_camp' && slot._manualCampHold === true && m.Game.combat.hero.hp === 500;

  // 3. Expert domain persistence envelope check
  const env = v41.getSession();
  const serialized = JSON.stringify({ ...env, heroMeta: { ...env.heroMeta, isFallenHardcore: true } });
  const reloaded = JSON.parse(serialized);
  const persistenceOk = reloaded.domain === 'expert' && reloaded.heroMeta.isFallenHardcore === true && reloaded.claimWatermark === 0;

  return { lethalZeroPayoutOk, evacuateOk, persistenceOk, allOk: lethalZeroPayoutOk && evacuateOk && persistenceOk };
}

export function auditDifficultiesAndHardcore(m) {
  const repByElem = [
    ['4A', 'phys'], ['8A', 'fire'], ['1B', 'cold'], ['1A', 'light'], ['2B', 'poison'], ['5A', 'magic'],
  ];
  const normalCheck = runSingleCombatSeed(m, {
    pm: m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '1A'),
    branch: 'L', tier: 'rare', mode: 'waves', targetWaves: 5,
    level: 30, monsterLevel: 25, difficulty: 'normal', seed: BALANCE_SEEDS[0], includeSunder: false,
  });
  const nightmareCheck = runSingleCombatSeed(m, {
    pm: m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '1A'),
    branch: 'L', tier: 'unique', mode: 'waves', targetWaves: 5,
    level: 60, monsterLevel: 55, difficulty: 'nightmare', seed: BALANCE_SEEDS[0], includeSunder: false,
  });

  // Verify normal & nightmare never spawn >= 100 resist
  let nonHellMaxRes = 0;
  for (const diff of ['normal', 'nightmare']) {
    for (let aff = 0; aff < 6; aff++) {
      for (const elite of [false, true]) {
        const vec = m.monsterResistancesV4(diff, aff, elite);
        nonHellMaxRes = Math.max(nonHellMaxRes, ...vec);
      }
    }
  }

  // Hell 6-element immune reachability with matching sunder vs without sunder
  const hellElements = [];
  for (let elemIdx = 0; elemIdx < 6; elemIdx++) {
    const [mid, elem] = repByElem[elemIdx];
    const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === mid);
    const immVec = [45, 45, 45, 45, 45, 45];
    immVec[elemIdx] = 105;
    const withSunder = runSingleCombatSeed(m, {
      pm, branch: 'L', tier: 'graduation', mode: 'solo_boss', maxFrames: 2500,
      level: 90, monsterLevel: 85, difficulty: 'hell', seed: BALANCE_SEEDS[0],
      includeSunder: true, sunderElem: elem, customResistances: immVec,
    });
    const noSunderHit = m.resolveResistancesAndArmorV4({
      preMitByElement: m.V4_ELEMENTS.map((_, i) => (i === elemIdx ? 1000 : 0)),
      attackerLevel: 90,
      sunderAuthorized: [false, false, false, false, false, false],
      sourcePenetration: [25, 25, 25, 25, 25, 25],
      target: { isMonster: true, resistances: immVec, currentShield: 0, currentMana: 0, currentLife: 10000 },
    });
    hellElements.push({
      element: elem,
      masteryId: mid,
      immuneRawRes: 105,
      noSunderPureDamage: noSunderHit.totalMitigatedDamage,
      withSunderBossKilled: withSunder.bossKilled,
      withSunderTtkSec: withSunder.ttkSec,
      withSunderDps: withSunder.effectiveDps,
    });
  }

  return {
    normalNoSunderRequired: nonHellMaxRes < 100 && normalCheck.wavesCleared === 5,
    nonHellMaxRes,
    normalSample: { avgWaveSec: normalCheck.avgWaveSec, effectiveDps: normalCheck.effectiveDps },
    nightmareSample: { avgWaveSec: nightmareCheck.avgWaveSec, effectiveDps: nightmareCheck.effectiveDps },
    hellAllSixReachable: hellElements.every((e) => e.noSunderPureDamage === 0 && e.withSunderBossKilled),
    hellElements,
    hardcore: auditHardcoreRules(m),
  };
}

function measureDelta(before, after, seconds, xpTotal) {
  const hours = seconds / 3600;
  const goldTotal = after.wallet.gold - before.wallet.gold;
  const dustTotal = after.wallet.arcaneDust - before.wallet.arcaneDust;
  const rarityCounts = { normal: 0, magic: 0, rare: 0, unique: 0, set: 0, monster_infrequent: 0 };
  const items = s => [...s.inventory, ...(s.stash ?? [])];
  const prior = new Set(items(before).map(i => i.itemUid));
  const kept = items(after).filter(i => !prior.has(i.itemUid));
  for (const item of kept) rarityCounts[item.rarity]++;
  return {
    elapsedSec: seconds, xpTotal, xpPerHour: Math.round(xpTotal / hours),
    goldTotal, goldPerHour: Math.round(goldTotal / hours), dustTotal, dustPerHour: Math.round(dustTotal / hours),
    keptItems: kept.length, keptPerHour: Number((kept.length / hours).toFixed(2)), rarityCounts,
    expectedHoursToFullStash500: kept.length ? Number((500 * hours / kept.length).toFixed(2)) : null,
  };
}

export async function auditLiveVsOfflineEconomy(m) {
  await m.waitForV41SettlementDrainV4();
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(x => x.masteryId === '1A');
  const cfg = { pm, branch: 'L', tier: 'unique', mode: 'waves', seed: BALANCE_SEEDS[0], level: 55 };
  const live = createScenarioFixture(m, cfg);
  const releaseAuditAdapter = await bindCrossStoreFixtureForLiveAudit(m, live);
  const before = live.v41.getSession();
  const initialXp = live.slot.xp ?? 0;
  const initialLevel = live.slot.level;
  let frames = 0;
  try {
    while (live.v41.getSession().claimWatermark - before.claimWatermark < 100 && frames < 40000) {
      m.stepLiveCombatTickV4(live.chronicle, live.runtime);
      frames++;
      // M07 can award zero XP; drain every frame so committed-wave sampling cannot overshoot.
      await m.waitForV41SettlementDrainV4();
    }
    await m.waitForV41SettlementDrainV4();
  } finally {
    releaseAuditAdapter();
  }
  const after = live.v41.getSession();
  const waves = after.claimWatermark - before.claimWatermark;
  if (waves !== 100) throw Error(`Only ${waves}/100 waves committed`);
  let xpTotal = live.slot.xp - initialXp;
  for (let lv = initialLevel; lv < live.slot.level; lv++) xpTotal += m.calcXpRequiredForLevelV4(lv);
  const liveStats = { waves, ...measureDelta(before, after, frames / 25, xpTotal) };
  const offlineStats = [];
  for (const hours of [2, 8, 24]) {
    // Use the same storage-valid gear as the paired live session, not the raw preset.
    const { v41, runtime, chronicle, slot } = createScenarioFixture(m, { ...cfg, overrideEquipped: before.equippedBySlot });
    const start = v41.getSession();
    const xp = slot.xp ?? 0;
    slot.waveSample = structuredClone(live.slot.waveSample);
    Object.assign(chronicle, {
      v4Session: runtime, unclaimedOfflineSeconds: hours * 3600,
      getUnclaimedOfflineSeconds() { return this.unclaimedOfflineSeconds; },
      flushToIdb: async () => true,
    });
    const receipt = await m.claimRealOfflineRewardsUnifiedV4({ chronicle });
    if ((!receipt.ok && receipt.stopReason !== 'stash_full') || receipt.settledSec <= 0 ||
        receipt.remainingSec + receipt.settledSec !== hours * 3600) throw Error(JSON.stringify(receipt));
    const end = v41.getSession();
    if (end.claimWatermark - start.claimWatermark !== receipt.settledBatches) throw Error('offline batch mismatch');
    const expected = Math.floor(receipt.settledSec * 25 * waves / (2 * frames));
    if (!end.offlinePlan.pace.sampled || end.offlinePlan.waves !== expected) throw Error(JSON.stringify({ expected, frames, plan: end.offlinePlan, sample: live.slot.waveSample }));
    let earned = slot.xp - xp;
    for (let lv = initialLevel; lv < slot.level; lv++) earned += m.calcXpRequiredForLevelV4(lv);
    if (earned * waves !== xpTotal * expected) throw Error(`XP mismatch: ${earned} for ${expected} waves`);
    offlineStats.push({ label: `${hours}h`, bundlesSettled: receipt.settledBatches, waves: expected, remainingSec: receipt.remainingSec,
      ...measureDelta(start, end, receipt.settledSec, earned) });
  }
  // The 100-wave live sample is too small to bound random kept drops; cap per unit of live wave throughput.
  const withinSampleRates = offlineStats.every(o =>
    ['goldPerHour', 'xpPerHour', 'dustPerHour'].every(key => o[key] > 0 && o[key] <= liveStats[key]) &&
    o.keptPerHour > 0 && o.keptPerHour <= (waves * 0.12 * 3600 / (frames / 25)) &&
    Math.abs(o.goldPerHour / liveStats.goldPerHour - 0.5) < 0.03);
  return { liveStats, offlineStats, withinSampleRates };
}
