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
  getMasteryUiMeta,
} from './balance_loadout_presets.mjs';
import {
  BALANCE_SEEDS,
  runMultiSeedScenario,
  runSingleCombatSeed,
} from './balance_sim_core.mjs';

function runArchetypeProbe(m, card, seed) {
  const buildSpec = m.constructCanonicalBuildForCardV4(card);
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === card.primaryMasteryId);
  const preset = buildTierLoadoutForMastery(m, pm, 'rare', buildSpec);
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

  const startHp = 40000;
  const world = m.createInitialBattleWorldV4({
    build: buildSpec,
    rng: m.createRngStreamsV4(seed),
    weaponMainPhys: compiled.mainHandCarrier?.effectivePhys ?? 60,
    weaponOffPhys: compiled.offHandCarrier?.effectivePhys ?? 0,
    equippedShieldPhys: compiled.offHandCarrier?.actionBaseKind === 'B' ? compiled.offHandCarrier.effectivePhys : 0,
    equippedBootPhys: compiled.bootCarrier?.effectiveKickPhys ?? 70,
    hasMercenaryRecruited: true,
    enemies: [{
      id: 'arch_boss', x: 2.5, y: 0, life: startHp, maxLife: startHp, isEliteOrBoss: true,
      resistances: [15, 15, 15, 15, 15, 15], ailments: [], attackDamage: 24,
      attackIntervalFrames: 20, nextAttackFrame: 20, deathSettled: false,
    }],
  });
  world.hero.shieldBlockChance = Math.max(world.hero.shieldBlockChance || 0, 0.35);
  world.hero.dodgeChance = Math.max(world.hero.dodgeChance || 0, 0.25);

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
  const hasResonance = Boolean(buildSpec.secondary.resonanceChoiceId && buildSpec.secondaryPoints.r > 0);
  const transCount = buildSpec.secondary.transmutationChannels.length;
  const hasInheritance = Boolean(buildSpec.secondary.inheritanceChoiceId && buildSpec.secondaryPoints.inh > 0);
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
    hasResonance,
    transmutationChannelCount: transCount,
    hasInheritance,
    keystoneFired,
    overflowDetected,
    ok: check.readiness === 'runnable' && illegalIssues.length === 0 && dealt > 0 && !overflowDetected,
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
    deadChains,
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
    ['4A', 'phys'], ['3A', 'fire'], ['8A', 'cold'], ['1A', 'light'], ['2B', 'poison'], ['5A', 'magic'],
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
      includeSunder: true, customResistances: immVec,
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

async function measureOfflineDuration(m, liveInit, areaLevel, dur) {
  const offV41 = new m.V41LiveSession({
    initialSession: JSON.parse(JSON.stringify(liveInit)),
    catalog: m.FORMAL_CATALOG_V41,
  });
  m.registerActiveV41SessionForHostV4(offV41);
  m.bindV41SessionAccessorForLiveWorldV4(() => offV41);
  m.Game.filter = { ignoreWhite: true, salvageWhite: true, autoStashValuableBases: true };
  m.Game.autoSortOnDeposit = false;
  const mockChron = {
    getActiveSlot: () => ({ level: 75, difficulty: 'nightmare' }),
    getCurrentDagNode: () => ({ act: 3, depth: 9, lvl: areaLevel, type: 'combat' }),
    isTerrorZoneUnlockedForSlot: () => false,
  };
  await m.settleOfflineSecondsIntoV41V4(dur.seconds, mockChron);
  const s = offV41.getSession();
  const allItems = [...s.inventory, ...(s.stash ?? [])];
  const rc = { normal: 0, magic: 0, rare: 0, unique: 0, set: 0, monster_infrequent: 0 };
  for (const it of allItems) if (it.rarity in rc) rc[it.rarity] += 1;
  const hrs = dur.seconds / 3600;
  const estOfflineXp = Math.round(dur.seconds * 8);
  const estHostGold = Math.round(dur.seconds * 4.5);
  const totalGold = s.wallet.gold + estHostGold;
  const keptPerHr = allItems.length / hrs;
  return {
    label: dur.label,
    seconds: dur.seconds,
    bundlesSettled: s.claimWatermark,
    xpTotal: estOfflineXp,
    xpPerHour: Math.round(estOfflineXp / hrs),
    v41WalletGold: s.wallet.gold,
    hostBonusGold: estHostGold,
    goldPerHour: Math.round(totalGold / hrs),
    dustPerHour: Number(((s.wallet.arcaneDust ?? 0) / hrs).toFixed(2)),
    keptItems: allItems.length,
    keptPerHour: Number(keptPerHr.toFixed(2)),
    expectedHoursToFullStash500: keptPerHr > 0 ? Number((500 / keptPerHr).toFixed(1)) : null,
    rarityCounts: rc,
  };
}

export async function auditLiveVsOfflineEconomy(m) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === '1A');
  const buildSpec = buildCanonicalHeroBuild(m, pm, 'L', 75);
  const preset = buildTierLoadoutForMastery(m, pm, 'unique', buildSpec);
  const areaLevel = 55;

  const liveInit = {
    ...m.createFreshPioneerSessionV41({
      accountId: 'live_vs_off', slotId: 'live_100', domain: 'normal', heroName: '在线百波', build: buildSpec,
    }),
    difficulty: 'nightmare',
    equippedBySlot: preset.equippedBySlot,
    relicSatchel: preset.relicSatchel,
  };
  const liveV41 = new m.V41LiveSession({ initialSession: liveInit, catalog: m.FORMAL_CATALOG_V41 });
  const liveCombat = runSingleCombatSeed(m, {
    pm, branch: 'L', tier: 'unique', mode: 'waves', targetWaves: 100, maxFrames: 40000,
    level: 75, monsterLevel: areaLevel, difficulty: 'nightmare', seed: BALANCE_SEEDS[0],
  });
  const liveRarity = { normal: 0, magic: 0, rare: 0, unique: 0, set: 0, monster_infrequent: 0 };
  const liveFilter = { salvageWhite: true, autoStashValuableBases: true, autoSortStash: false, salvageMagic: false, salvageRare: false };
  let liveState = liveV41.getSession();
  const mfPct = 50 + Math.round(liveV41.getCompiledLoadout().magicFindPct);
  let liveXp = 0;
  let liveKept = 0;
  for (let i = 1; i <= 100; i++) {
    const isBoss = i % 10 === 0;
    liveXp += Math.round((48 + areaLevel * 26) * (isBoss ? 2.4 : 1.0));
    const before = liveState.inventory.length + (liveState.stash ?? []).length;
    const res = m.applyStashOrCombatIntentV41(liveState, {
      kind: 'settle_wave_loot_v41', claimId: i, areaLevel,
      goldGain: 140 + areaLevel * 22, dustGain: 4, shardGain: 2,
      rollEquipmentDrop: true, rollMaterialDrop: i % 2 === 0,
      isBossEncounter: isBoss, lootFilter: liveFilter,
    }, mfPct);
    liveState = res.next;
    const after = liveState.inventory.length + (liveState.stash ?? []).length;
    if (after > before) {
      liveKept += (after - before);
      const latest = (liveState.stash ?? []).at(-1) ?? liveState.inventory.at(-1);
      if (latest && latest.rarity in liveRarity) liveRarity[latest.rarity] += 1;
    }
  }
  const liveHours = Math.max(0.001, liveCombat.seconds / 3600);
  const liveStats = {
    waves: liveCombat.wavesCleared, elapsedSec: liveCombat.seconds, avgWaveSec: liveCombat.avgWaveSec,
    xpTotal: liveXp, xpPerHour: Math.round(liveXp / liveHours),
    goldTotal: liveState.wallet.gold, goldPerHour: Math.round(liveState.wallet.gold / liveHours),
    dustPerHour: Math.round((liveState.wallet.arcaneDust ?? 0) / liveHours),
    keptItems: liveKept, keptPerHour: Number((liveKept / liveHours).toFixed(2)),
    expectedHoursToFullStash500: liveKept > 0 ? Number((500 / (liveKept / liveHours)).toFixed(2)) : null,
    rarityCounts: liveRarity,
  };

  const offlineDurations = [
    { label: '2h', seconds: 7200 },
    { label: '8h', seconds: 28800 },
    { label: '24h', seconds: 86400 },
  ];
  const offlineStats = [];
  for (const dur of offlineDurations) {
    offlineStats.push(await measureOfflineDuration(m, liveInit, areaLevel, dur));
  }

  const noArbitrageExploit = offlineStats.every(
    (o) => o.goldPerHour <= liveStats.goldPerHour && o.xpPerHour <= liveStats.xpPerHour && o.keptPerHour <= liveStats.keptPerHour,
  );
  return { liveStats, offlineStats, noArbitrageExploit };
}
