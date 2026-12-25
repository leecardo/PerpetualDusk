/**
 * PerpetualDusk V4.6-M01 Helper · Tx Crash Recovery & Old 18-Mastery Phased Survival Regression
 */

import assert from 'node:assert/strict';
import { pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';
import { liveFor, sampleInput } from '../v42/offline_fixture.mjs';

export async function verifyWaveFreezeAndExpertPermadeathV46(api) {
  // 1. Wave status freeze rollback on failed commit & idempotency on same-ID replay
  const f = await pairedRealmFixture(api, { domain: 'normal' });
  const live = await liveFor(api, f);
  const sl = f.cr.slots[0];
  sl.difficulty = 'hell';
  sl.battleTrackMode = 'waypoint';
  sl.activeWaypointId = 'wp_a1_pit';

  let st = api.createEnemyStatusRuntimeStateV46(10);
  st = api.applyDotToHeroV42(st, { kind: 'poison', enemyAtkDmg: 200, attackerLevel: 80, sourceEnemyId: 'e1', durationFrames: 80 });
  st = api.applyDotToHeroV42(st, { kind: 'burn', enemyAtkDmg: 100, attackerLevel: 80, sourceEnemyId: 'e2', durationFrames: 60 });
  api.Game.combat.activeWaveV42 = {
    waveId: 'wp_a1_pit:1:5', nodeId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 0, waveNumber: 5,
    areaLevel: 80, isTz: false, isFinalWave: true, lootContextV42: { sourceKind: 'waypoint', waypointId: 'wp_a1_pit' },
  };
  api.Game.combat.enemyStatusV42 = st;

  const beforeSnap = api.captureWaveProgressV45(sl);
  api.freezeWaveClearStatusTransitionV46(api.Game.combat, sl);
  // Universal cleanse removed poison (stronger DPS), halved burn 60 -> 30F (wave 5 -> 6 continuous!)
  assert.equal(api.Game.combat.enemyStatusV42.dotStacksV46.length, 1);
  assert.equal(api.Game.combat.enemyStatusV42.dotStacksV46[0].kind, 'burn');
  assert.equal(api.Game.combat.enemyStatusV42.dotStacksV46[0].remainingFrames, 30);
  assert.ok(sl.waveStatusV46?.checkpoint?.stackedModeV46);

  // Double call for same clearedWaveId must NOT double-halve
  api.freezeWaveClearStatusTransitionV46(api.Game.combat, sl);
  assert.equal(api.Game.combat.enemyStatusV42.dotStacksV46[0].remainingFrames, 30);

  // Simulated abort rolls back slot.waveStatusV46 cleanly
  const qWave = api.queueWaveProgressV45(sl, beforeSnap);
  qWave.abort();
  assert.equal(sl.waveStatusV46, undefined);

  // Re-freeze & commit wave 5 cross-store, then replay same transactionId -> idempotentReplay: true & cold check
  api.Game.combat._v46LastHalvedWaveId = null;
  api.Game.combat.enemyStatusV42 = st;
  const before2 = api.captureWaveProgressV45(sl);
  api.freezeWaveClearStatusTransitionV46(api.Game.combat, sl);
  const qWave2 = api.queueWaveProgressV45(sl, before2);
  const plan = api.planSingleWaveSettlementV42(sampleInput(api, 'wp_a1_pit', 5, { rollByte: 40 }));
  const committed = await api.commitOnlineWaveCrossStoreV42({
    cr: f.cr, progress: qWave2, v41: live, adapter: f.adapter, plan, sampleTicks: 90,
    runOrBatchId: 'v46-m01-wave5', sequence: 1, valid: () => true,
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.idempotentReplay, false);
  const afterCommitStacks = api.Game.combat.enemyStatusV42.dotStacksV46;
  const coldAfterWave = await f.cold();
  assert.equal(coldAfterWave.host.slots[0].waveStatusV46?.checkpoint?.dotStacksV46?.[0]?.remainingFrames, 30);

  const replay = await api.commitOnlineWaveCrossStoreV42({
    cr: f.cr, v41: live, adapter: f.adapter, plan, sampleTicks: 90,
    runOrBatchId: 'v46-m01-wave5', sequence: 1, valid: () => true,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.idempotentReplay, true);
  assert.deepEqual(api.Game.combat.enemyStatusV42.dotStacksV46, afterCommitStacks);
  await verifyExpertPermadeathFourCutsV46(api);
}

async function verifyExpertPermadeathFourCutsV46(api) {
  // 2. Expert Permadeath from delayed FE burst across 4 interruption points (prepare / host / publish / ack)
  for (const cut of ['prepare', 'host', 'publish', 'ack']) {
    const fx = await pairedRealmFixture(api, { domain: 'expert' });
    const liveEx = await liveFor(api, fx);
    const cr = api.ChronicleRuntime;
    Object.assign(cr, {
      initialized: true, slots: fx.cr.slots, realms: fx.cr.realms, itemsLedger: fx.cr.itemsLedger,
      activeSlotId: fx.cr.activeSlotId, lastCrc32: fx.cr.lastCrc32, activeBufferTag: fx.cr.activeBufferTag,
      offlineAck: {}, unclaimedOfflineSeconds: 0,
    });
    cr.getStorageAdapter = () => fx.host;
    cr.captureLiveGameIntoActiveSlot = () => {};
    cr.syncDagToLegacyMapNodes = () => {};
    Object.assign(cr.slots[0], {
      heroName: '秘境测试', primaryMastery: 'zealot_penitent', level: 90,
      currentNodeId: 'd1_plains',
      dagNodes: [
        { nodeId: 'd0_camp', depth: 0, name: '罗格营地', lvl: 1, type: 'camp' },
        { nodeId: 'd1_plains', depth: 1, name: '血腥荒原', lvl: 68, type: 'combat' },
      ],
    });
    const coreSeed = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: cr.activeSlotId };
    const crcSeed = api.crc32HexV4(JSON.stringify(coreSeed));
    fx.banks.A = JSON.stringify({ ...coreSeed, bufferTag: 'A', savedAt: 100, checksumCrc32: crcSeed, schemaVersion: 4 });
    cr.lastCrc32 = crcSeed;
    cr.activeBufferTag = 'B';
    cr.v4Session.syncFromShellSlot(cr.slots[0]);
    api.registerActiveV41SessionForHostV4(liveEx);
    api.registerActiveV41StorageAdapterForHostV4(fx.adapter);

    const before = await fx.cold();
    const origApply = fx.adapter.applyIntent.bind(fx.adapter);
    const origWrite = fx.io.writeRollingBankV4;
    fx.adapter.applyIntent = async (intent, publish, valid) => {
      if (cut === (publish ? 'publish' : 'prepare')) throw new Error(`fe_expert_cut:${cut}`);
      const r = await origApply(intent, publish, valid);
      if (publish && cut === 'ack') throw new Error('fe_expert_cut:ack');
      return r;
    };
    fx.io.writeRollingBankV4 = async (...args) => {
      if (cut === 'host') return false;
      return origWrite(...args);
    };

    cr.settleDefeat('熔火余烬爆炸');
    await api.waitForV41SettlementDrainV4();
    await cr.waitForPendingHostSaves();
    fx.adapter.applyIntent = origApply;
    fx.io.writeRollingBankV4 = origWrite;

    const mid1 = await fx.cold();
    const mid2 = await fx.cold();
    assert.deepEqual(mid1, mid2, `${cut}: repeated cold restore must be identical`);
    assert.equal(
      Boolean(mid1.host.slots[0].isFallenHardcore),
      Boolean(mid1.envelope.expertPermadeathFrozen),
      `Split-brain permadeath detected at ${cut}`,
    );
    const code = api.encodeBundleArchiveV42(api.archiveHostV42(mid1.host), [mid1.envelope]);
    assert.ok(api.decodeBundleArchiveV42(code), `${cut}: bundle validation must pass`);
    if (cut === 'ack') {
      assert.equal(mid1.host.slots[0].isFallenHardcore, true);
      assert.equal(mid1.envelope.expertPermadeathFrozen, true);
      assert.equal(mid1.envelope.runtime.life, 0);
    } else {
      assert.deepEqual(mid1, before, `${cut}: pre-publish cut must keep both stores at S0`);
    }
  }
  api.registerActiveV41SessionForHostV4(null);
  api.registerActiveV41StorageAdapterForHostV4(null);
}

function runSinglePhasedSurvivalScenarioV46(api, mDef, difficulty, tormentTier, heroLevel, heroRes, physDr, pressureOverride) {
    const build = {
      schemaVersion: '4.0.0',
      primaryClassId: mDef.classId,
      primaryMasteryId: mDef.masteryId,
      level: heroLevel,
      normalMilestonesCleared: 3,
      allocatedAttributes: { str: 40, dex: 40, vit: Math.max(20, (heroLevel - 1) * 3), ene: 40 },
      primaryPoints: heroLevel <= 20
        ? { P: 6, Q: 6, T: 4, U: 2 }
        : { P: 20, Q: 20, T: 12, U: 10 },
      chosenBranch: 'L',
      awakeningUnlocked: heroLevel >= 45,
      activeSlotReplacements: [],
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    };
    const maxHp = difficulty === 'normal' ? 480 : difficulty === 'nightmare' ? 1450 : 2800;
    const maxMana = 420;
    const isManaShieldCaster = mDef.masteryId === '1A' || mDef.masteryId === '1B';
    const isShieldPaladin = mDef.masteryId === '5B';
    const isSummoner = mDef.masteryId === '2A' || mDef.masteryId === '8C';

    const c = {
      tick: 0,
      hero: { hp: maxHp, maxHp, mana: maxMana, maxMana, mp: maxMana, maxMp: maxMana, absorbShield: isManaShieldCaster ? 260 : 0, state: 'casting' },
      merc: { hp: maxHp * 1.3, maxHp: maxHp * 1.3, reviveTicks: 0 },
      belt: { heal: 4, rejuv: 4, mana: 4 },
      enemies: [],
      recentDmgWindow: [],
      _threatPressureOverrideV46: pressureOverride,
    };
    const sl = { difficulty, hellTormentTier: tormentTier, level: heroLevel, gambitPreset: 'balanced', realm: 'softcore' };
    const heroSt = {
      maxHp, maxMana, totalDefense: difficulty === 'hell' ? 3200 : 900,
      v41Res: [0, heroRes, heroRes, heroRes, heroRes, heroRes],
      uncapped_fire_resist: heroRes + 20, uncapped_cold_resist: heroRes + 20,
      uncapped_lightning_resist: heroRes + 20, uncapped_poison_resist: heroRes + 20, uncapped_magic_resist: heroRes + 20,
      max_fire_resist_cap: 75, max_cold_resist_cap: 75, max_lightning_resist_cap: 75, max_poison_resist_cap: 75, max_magic_resist_cap: 75,
      v41PhysDr: physDr, damage_reduced_pct: Math.round(physDr * 100),
      v41_dodge_pct: 18, est_evade_pct: 18,
      v41_has_block_shield: isShieldPaladin, shield_block_pct: isShieldPaladin ? 55 : 0,
      v41_weapon_parry_pct: mDef.masteryId === '4A' ? 28 : 0,
      v41_mana_shield_ratio: isManaShieldCaster ? 0.35 : 0,
    };
    const mercSt = { v41Res: [0, 65, 65, 65, 65, 65], v41PhysDr: 0.15, v41BlockPct: 25, v41BlockHeal: 25 };

    const streams = api.createRngStreamsV4(0x20261219 + mDef.masteryId.charCodeAt(0) * 31 + mDef.masteryId.charCodeAt(1));
    const spawned = difficulty === 'nightmare'
      ? api.spawnExpeditionWaveV42({ act: 5, depth: 15, areaLevel: 58, isBossNode: true, difficulty: 'nightmare', streams, threatPressureV46: pressureOverride })
      : api.spawnWaypointWaveV42({ waypointId: 'wp_a1_pit', difficulty, tormentTier, heroLevel, waveNumber: 2, streams, threatPressureV46: pressureOverride });
    api.applySpawnedWaveToCombatHostV42(c, null, spawned);
    const w = api.createInitialBattleWorldV4({ build, rng: spawned.streams, enemies: spawned.v4Enemies.map((e) => ({ ...e, ailments: [] })) });
    w.hero.life = maxHp; w.hero.maxLife = maxHp; w.hero.mana = maxMana; w.hero.maxMana = maxMana;
    w.hero.manaShieldRatio = heroSt.v41_mana_shield_ratio;
    w.hero.shieldBlockChance = heroSt.shield_block_pct / 100;
    if (isSummoner) {
      w.companions.push({
        uid: 'guard_1', role: mDef.masteryId === '2A' ? 'skeleton_guard' : 'bear', category: mDef.masteryId === '2A' ? 'Undead' : 'Beast',
        state: 'ACTIVE', life: maxHp * 1.5, maxLife: maxHp * 1.5, attackDamage: 90, attackIntervalFrames: 20, nextAttackFrame: 10,
      });
    }

    let defeated = false;
    const invChronicle = { invalidateOfflineQualification: () => { defeated = true; } };
    let maxSingleFrameLoss = 0;
    for (let f = 1; f <= 160; f++) {
      c.tick = w.frame = f;
      const hpBefore = c.hero.hp;
      api.stepEnemyCounterAndPotionsV4(c, invChronicle, sl, heroSt, mercSt, c.enemies.filter((x) => x.hp > 0), w);
      maxSingleFrameLoss = Math.max(maxSingleFrameLoss, Math.max(0, hpBefore - c.hero.hp));
      if (defeated) break;
    }
  return { survived: !defeated, maxSingleFrameLoss, finalHp: c.hero.hp, stacks: c.enemyStatusV42?.dotStacksV46?.length ?? 0 };
}

export function verifyOld18MasteriesPhasedSurvivalV46(api) {
  const masteries = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  assert.equal(masteries.length, 21, 'Must verify phased survival across all 21 V4.6 masteries (18 legacy + 2C/5C/6C)');
  api.Game.gambits = [
    { kind: 'self_heal', enabled: true, threshold: 55 },
    { kind: 'self_mana', enabled: true, threshold: 30 },
    { kind: 'merc_heal', enabled: true, threshold: 40 },
    { kind: 'anti_affix_ward', enabled: true, threshold: 72 },
  ];
  const runScenario = (...args) => runSinglePhasedSurvivalScenarioV46(api, ...args);
  for (const mDef of masteries) {
    const norm = runScenario(mDef, 'normal', 0, 16, 25, 0.0, undefined);
    assert.equal(norm.survived, true, `Normal opening failed for ${mDef.masteryId}`);
    assert.equal(norm.stacks, 0, 'Normal difficulty must not activate V4.6 stacked DoTs');

    const nmBoss = runScenario(mDef, 'nightmare', 0, 58, 65, 0.12, undefined);
    assert.equal(nmBoss.survived, true, `Nightmare Act 5 boss survival failed for ${mDef.masteryId}`);

    const step1Base = runScenario(mDef, 'hell', 0, 80, 75, 0.22, { enableStackedDots: false, enableReworkedAffixes: false, enableFrontlineSplash: false, enableAvoidanceGraze: false });
    const step2Dots = runScenario(mDef, 'hell', 0, 80, 75, 0.22, { enableStackedDots: true, enableReworkedAffixes: true, enableFrontlineSplash: false, enableAvoidanceGraze: false });
    const step3Splash = runScenario(mDef, 'hell', 0, 80, 75, 0.22, { enableStackedDots: true, enableReworkedAffixes: true, enableFrontlineSplash: true, enableAvoidanceGraze: false });
    const step3Graze = runScenario(mDef, 'hell', 0, 80, 75, 0.22, { enableStackedDots: true, enableReworkedAffixes: true, enableFrontlineSplash: false, enableAvoidanceGraze: true });
    const step3Both = runScenario(mDef, 'hell', 0, 80, 75, 0.22, undefined);
    assert.equal(step1Base.survived && step2Dots.survived && step3Splash.survived && step3Graze.survived && step3Both.survived, true,
      `Geared Hell WT0 phased survival failed for ${mDef.masteryId}`);
    assert.ok(step3Both.maxSingleFrameLoss < 2800, `Full-HP one-shot detected on ${mDef.masteryId}: ${step3Both.maxSingleFrameLoss}`);

    const wt3 = runScenario(mDef, 'hell', 3, 85, 75, 0.28, undefined);
    assert.equal(wt3.survived, true, `Geared Hell WT3 survival failed for ${mDef.masteryId}`);
  }
}
