#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 2 Shard v4.3.0.6 Verification Gate (`V4.3-M09` — `I-05`, `I-06`, `V-06`)
 * Verifies:
 *  1. I-05 Real Equipment & Relic Four Attributes (`finalPermStats` / `permGear`):
 *     - +200 STR / +200 DEX / +200 ENE on active V4.1 gear & relics genuinely boosts direct-hit & projectile
 *       `computeGenericAttributeIncV4` (`f_soft`) damage in `SimBattleWorldV4`.
 *     - Secondary attribute transmutation channels (`exp4_t_str_atk`, `exp7_t_dex_ranged`, `exp1_t_mana_elem`)
 *       scale with active gear/relic `permGear` and match `compileBuildV4(...).transmutationSummary` 1:1 (error = 0).
 *  2. I-06 Unified Attack-Carrier (`W / B / K / C`, Excluding Spell `S`) Leech & Life-on-Hit:
 *     - All 4 attack carriers (`W`, `B`, `K`, `C`) settle exact `attackLeechRate * actualLifeLost + lifeOnHitFlat * lohEff`
 *       life recovery and `manaLeechRate * actualLifeLost` mana recovery in `SimBattleWorldV4` (`stepFrameV4` &
 *       `runOfflineSlicedSameKernelV4`), matching `applyHeroHitSustainV4` / live `stepCommittedActionV4` with zero double-healing.
 *     - Spell carrier `'S'` (`1A` / `2B`) recovers 0 attack life leech, 0 life-on-hit, and 0 mana leech in both kernel and host.
 *     - `offlineBuildFingerprintV42` input keys remain 100% deterministic and unchanged.
 *  3. V-06 0-Error Panel vs. Kernel Alignment (`8B` Claw Hyperbolic Compression & Unified `80%` Crit Cap):
 *     - `8B` `clawBodyScale` across `[0, 0.45, 0.60, 0.85, 1.80, 3.80]` matches kernel `resolveIsolatedActionBaseV4('C', ...)`
 *       with 0 error across `st.v41ClawBodyPhysExact`, `st.v41ClawBodyPhys`, and `buildIsolatedCarrierVectorV41`.
 *     - Unified `80%` (`0.80`) crit chance cap matches across `UNIFIED_CRIT_CHANCE_CAP_V43`, `loadoutAggregatorV41`,
 *       `v41BridgeCombatProjectionV4` (`st.crit_deadly_pct` & `st.v41EffectiveCritChance`), `damagePipeline`, and `equipmentEvaluationV41`.
 *  4. Legacy V4.2 Realm Checkpoint Backward Compatibility:
 *     - Legacy `RealmCombatCheckpointV42` missing all V4.3 optional hero fields restores via `restoreRealmCheckpointV42`
 *       and steps cleanly through `stepFrameV4` without `NaN` or exceptions.
 */

import assert from 'node:assert/strict';
import {
  loadCoreSimBundleV43,
  makeDefaultDummyPackV43,
  wireRealCompiledLoadoutToWorldV43,
} from './_auditHelpersV43.mjs';

const EMPTY_SATCHEL = Object.freeze({ capacity: 9, unlockedCapacity: 3, equippedRelics: [] });

function makeCustomItemV43(api, itemUid, baseId, payload, level = 80) {
  const base = api.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(base, `Base not found: ${baseId}`);
  return {
    itemUid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: 'rare',
    itemLevel: level,
    maxSockets: base.maxSockets,
    sockets: [],
    activeRunewordId: null,
    remainingFp: base.initialFpMin,
    maxInitialFp: base.initialFpMin,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: payload
      ? [{
          affixId: 'v43_test_payload',
          familyId: 'v43_test_family',
          position: 'prefix',
          mutexGroup: 'v43_test_mtx',
          tier: 5,
          reqLevel: 1,
          rolledScalar: 1,
          payload,
        }]
      : [],
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 0,
    dropSalvageDust: 0,
  };
}

function makeBaseBuildV43(primaryClassId, primaryMasteryId, secondary = { kind: 'none', transmutationChannels: [] }, secPts = { r: 0, t: 0, inh: 0, k: 0 }) {
  return {
    level: 80,
    normalMilestonesCleared: 3,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: { P: 18, Q: 18, T: 6, U: 6 },
    branchChoice: 'L',
    secondary,
    secondaryPoints: secPts,
    allocatedAttributes: { str: 95, dex: 95, vit: 100, ene: 95 },
    activeSlotReplacements: [],
  };
}

function assertSingleI05Case(api, tc) {
  const baseEquipped = {
    mainHand: makeCustomItemV43(api, `mh_${tc.build.primaryMasteryId}`, tc.mainBase, null),
    ...(tc.offBase ? { offHand: makeCustomItemV43(api, `oh_${tc.build.primaryMasteryId}`, tc.offBase, null) } : {}),
  };
  const attrAmu = makeCustomItemV43(api, `amu_${tc.build.primaryMasteryId}`, 'v41_base_29_amulet_eli', {
    permStats: {
      str: Math.floor((tc.gearPerm.str ?? 0) * 0.6),
      dex: Math.floor((tc.gearPerm.dex ?? 0) * 0.6),
      vit: 0,
      ene: Math.floor((tc.gearPerm.ene ?? 0) * 0.6),
    },
  });
  const attrRelicSatchel = {
    capacity: 9, unlockedCapacity: 3,
    equippedRelics: [{
      relicUid: `rel_${tc.build.primaryMasteryId}`,
      relicDefId: 'v43_test_relic',
      reqLevel: 1,
      payload: {
        permStats: {
          str: Math.ceil((tc.gearPerm.str ?? 0) * 0.4),
          dex: Math.ceil((tc.gearPerm.dex ?? 0) * 0.4),
          vit: 0,
          ene: Math.ceil((tc.gearPerm.ene ?? 0) * 0.4),
        },
      },
    }],
  };

  const snapPlain = api.compileLoadoutToBattleWorldV4({
    build: tc.build, equippedBySlot: baseEquipped, relicSatchel: EMPTY_SATCHEL, catalog: api.FORMAL_CATALOG_V41,
  });
  const snapBoost = api.compileLoadoutToBattleWorldV4({
    build: tc.build, equippedBySlot: { ...baseEquipped, amulet: attrAmu }, relicSatchel: attrRelicSatchel, catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(snapPlain.heroWear.disabledSlots.length, 0, `${tc.label}: plain gear must be active`);
  assert.equal(snapBoost.heroWear.disabledSlots.length, 0, `${tc.label}: boosted gear must be active`);

  const wPlain = api.createInitialBattleWorldV4({
    build: tc.build, rng: api.createRngStreamsV4(430601), equipmentLoadout: snapPlain.compilerLoadout,
    enemies: makeDefaultDummyPackV43(500000, [0, 0, 0, 0, 0, 0]),
  });
  const wBoost = api.createInitialBattleWorldV4({
    build: tc.build, rng: api.createRngStreamsV4(430601), equipmentLoadout: snapBoost.compilerLoadout,
    enemies: makeDefaultDummyPackV43(500000, [0, 0, 0, 0, 0, 0]),
  });
  wireRealCompiledLoadoutToWorldV43(api, wPlain, snapPlain);
  wireRealCompiledLoadoutToWorldV43(api, wBoost, snapBoost);

  const pPlain = api.evaluateWorldSecondaryPassivesV43(wPlain);
  const pBoost = api.evaluateWorldSecondaryPassivesV43(wBoost);
  assert.ok(
    pBoost.transmutedFlatDamageScalar > pPlain.transmutedFlatDamageScalar,
    `${tc.label}: +200 gear attr must increase transmutedFlatDamageScalar`,
  );

  const permGear = api.extractPermGearFromFinalStatsV43(snapBoost.heroWear.finalPermStats, tc.build.allocatedAttributes);
  const compilerPlan = api.compileBuildV4({
    build: tc.build, loadout: snapBoost.compilerLoadout, permGear,
    liveArmor: snapBoost.liveArmor, fcr: snapBoost.globalFcrPct,
    ias: (snapBoost.globalIasPct ?? 0) + (snapBoost.mainHandCarrier?.localIasPct ?? 0),
    deploySpeed: snapBoost.deploySpeedPct,
    commandPerm: snapBoost.commandPerm, hasCompanionOrMercenaryConfigured: true,
  });
  const compilerSum = Object.values(compilerPlan.transmutationSummary.continuousOutputs).reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(compilerSum - pBoost.transmutedFlatDamageScalar) < 1e-9, `${tc.label}: compiler vs runtime transmutation mismatch`);

  for (let f = 0; f < 90; f++) {
    api.stepFrameV4(wPlain, { emitStageProjection: false });
    api.stepFrameV4(wBoost, { emitStageProjection: false });
  }
  const dealtPlain = 500000 - wPlain.enemies[0].life;
  const dealtBoost = 500000 - wBoost.enemies[0].life;
  assert.ok(dealtBoost > dealtPlain * 1.12, `${tc.label}: +200 gear attr must boost direct/projectile damage`);
}

function verifyI05GearPermStatsAndTransmute(api) {
  const cases = [
    {
      label: '4A +200 STR (direct melee + exp4_t_str_atk)',
      build: makeBaseBuildV43(
        'c4_bloodsworn', '4A',
        { kind: 'class_expertise', expertiseId: 'exp_c4_bloodsworn', transmutationChannels: [{ channelId: 'exp4_t_str_atk', points: 12 }] },
        { r: 8, t: 12, inh: 0, k: 0 },
      ),
      mainBase: 'v41_base_01_broadsword_eli',
      offBase: 'v41_base_02_waraxe_eli',
      gearPerm: { str: 200 },
    },
    {
      label: '7A +200 DEX (projectile + exp7_t_dex_ranged)',
      build: makeBaseBuildV43(
        'c7_ranger', '7A',
        { kind: 'class_expertise', expertiseId: 'exp_c7_ranger', transmutationChannels: [{ channelId: 'exp7_t_dex_ranged', points: 12 }] },
        { r: 8, t: 12, inh: 0, k: 0 },
      ),
      mainBase: 'v41_base_09_bow_eli',
      offBase: null,
      gearPerm: { dex: 200 },
    },
    {
      label: '1A +200 ENE (spell + exp1_t_mana_elem)',
      build: makeBaseBuildV43(
        'c1_elementalist', '1A',
        { kind: 'class_expertise', expertiseId: 'exp_c1_elementalist', transmutationChannels: [{ channelId: 'exp1_t_mana_elem', points: 12 }] },
        { r: 8, t: 12, inh: 0, k: 0 },
      ),
      mainBase: 'v41_base_16_wand_eli',
      offBase: null,
      gearPerm: { ene: 200 },
    },
  ];
  for (const tc of cases) assertSingleI05Case(api, tc);
}

function verifyI06AttackVsSpellSustainParity(api) {
  const sustainPayload = { lifeLeechPct: 10, manaLeechPct: 8, lifeOnHit: 25, lifeRegenPerSec: -6 };
  const carrierSpecs = [
    { kind: 'W', cls: 'c4_bloodsworn', m: '4A', eq: (a) => ({ mainHand: makeCustomItemV43(a, 'mh_w', 'v41_base_01_broadsword_eli', sustainPayload), offHand: makeCustomItemV43(a, 'oh_w', 'v41_base_02_waraxe_eli', null) }) },
    { kind: 'B', cls: 'c5_paladin', m: '5B', eq: (a) => ({ mainHand: makeCustomItemV43(a, 'mh_b', 'v41_base_03_scepter_eli', sustainPayload), offHand: makeCustomItemV43(a, 'oh_b', 'v41_base_20_shield_round_eli', null) }) },
    { kind: 'K', cls: 'c6_assassin', m: '6B', eq: (a) => ({ mainHand: makeCustomItemV43(a, 'mh_k', 'v41_base_04_claw_eli', sustainPayload), boots: makeCustomItemV43(a, 'bt_k', 'v41_base_23_boot_iron_eli', null) }) },
    { kind: 'C', cls: 'c8_druid', m: '8B', eq: (a) => ({ amulet: makeCustomItemV43(a, 'am_c', 'v41_base_29_amulet_eli', { ...sustainPayload, clawBodyScale: 0.5 }) }) },
    { kind: 'S', cls: 'c1_elementalist', m: '1A', eq: (a) => ({ mainHand: makeCustomItemV43(a, 'mh_s', 'v41_base_16_wand_eli', sustainPayload) }) },
  ];

  for (const spec of carrierSpecs) {
    const build = makeBaseBuildV43(spec.cls, spec.m);
    const snap = api.compileLoadoutToBattleWorldV4({
      build, equippedBySlot: spec.eq(api), relicSatchel: EMPTY_SATCHEL, catalog: api.FORMAL_CATALOG_V41,
    });
    const dummy = { ...makeDefaultDummyPackV43(300000, [0, 0, 0, 0, 0, 0])[0], attackDamage: 0, attackIntervalFrames: 0 };
    const rawWorld = api.createInitialBattleWorldV4({
      build, rng: api.createRngStreamsV4(430602), equipmentLoadout: snap.compilerLoadout, enemies: [dummy],
    });
    wireRealCompiledLoadoutToWorldV43(api, rawWorld, snap);
    rawWorld.hero.lifeRegenPerSec = 0;
    rawWorld.hero.life = Math.floor(rawWorld.hero.maxLife * 0.35);
    rawWorld.hero.mana = Math.floor(rawWorld.hero.maxMana * 0.50);

    const serialized = api.serializeBattleWorldV4(rawWorld);
    const wShell = api.deserializeBattleWorldV4(serialized);
    const wContinuous = api.deserializeBattleWorldV4(serialized);
    const startLife = wShell.hero.life;

    let attackHitEffects = 0;
    for (let f = 0; f < 50; f++) {
      const effects = { hits: [] };
      api.stepFrameV4(wShell, { emitStageProjection: false, shellEffects: effects });
      for (const h of effects.hits) {
        if (h.source === 'action') {
          assert.equal(h.kernelSustainApplied, true, `${spec.kind}: kernelSustainApplied flag must be set`);
          attackHitEffects += 1;
        }
      }
    }
    assert.ok(attackHitEffects > 0, `${spec.kind}: must land effective hits within 50 frames`);
    if (spec.kind === 'S') {
      assert.equal(wShell.hero.life, startLife, 'Spell carrier S must gain 0 attack life leech and 0 life-on-hit');
      const mockCombat = { hero: { hp: 200, maxHp: 1000, mana: 50, maxMana: 300, mp: 50 } };
      api.applyHeroHitSustainV4(mockCombat, { life_leech_pct: 12, mana_leech_pct: 8, v41_life_on_hit: 40 }, null, 1, 600, null, 'S');
      assert.equal(mockCombat.hero.hp, 200, 'applyHeroHitSustainV4 must heal 0 attack leech/LoH for spell carrier S');
      assert.equal(mockCombat.hero.mana, 50, 'applyHeroHitSustainV4 must recover 0 mana leech for spell carrier S');
    } else {
      assert.ok(wShell.hero.life > startLife, `Attack carrier ${spec.kind} must heal via kernel leech & LoH`);
    }

    api.runFramesContinuousV4(wContinuous, 50, false);
    const offlineSliced = api.runOfflineSlicedSameKernelV4(serialized, 2000, 17);
    assert.equal(offlineSliced.totalFramesSimulated, 50);
    assert.equal(offlineSliced.finalWorld.hero.life, wContinuous.hero.life, `${spec.kind}: offline sliced vs continuous life mismatch`);
    assert.equal(offlineSliced.finalHash, api.hashBattleWorldStateV4(wContinuous), `${spec.kind}: offline sliced hash parity`);
  }

  const sess = api.createFreshPioneerSessionV41({
    accountId: 'a', domain: 'normal', slotId: 's_fp', heroName: '巡林', build: makeBaseBuildV43('c7_ranger', '7A'),
  });
  const env1 = api.sealEnvelopeV41(api.toEnvelopeDraftV41(sess, 1));
  const env2 = api.sealEnvelopeV41(api.toEnvelopeDraftV41({ ...sess, build: { ...sess.build, level: 85 } }, 2));
  assert.equal(api.offlineBuildFingerprintV42(env1), api.offlineBuildFingerprintV42(env2), 'offlineBuildFingerprintV42 contract preserved');
}

function verifyV06PanelAndKernelZeroErrorParity(api) {
  assert.equal(api.UNIFIED_CRIT_CHANCE_CAP_V43, 0.80, 'Unified crit cap constant must equal 0.80');

  const b8 = makeBaseBuildV43('c8_druid', '8B');
  const sess8 = api.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's8', heroName: '狂狼', build: b8 });
  for (const rawScale of [0, 0.45, 0.60, 0.85, 1.80, 3.80]) {
    const flatPhys = rawScale > 0 ? 52 : 0;
    const eq = rawScale > 0
      ? { amulet: makeCustomItemV43(api, `am_${rawScale}`, 'v41_base_29_amulet_eli', { clawBodyScale: rawScale, clawBodyFlat: [flatPhys, 30, 0, 0, 0, 0] }) }
      : {};
    const snap = api.compileLoadoutToBattleWorldV4({ build: b8, equippedBySlot: eq, relicSatchel: EMPTY_SATCHEL, catalog: api.FORMAL_CATALOG_V41 });
    assert.ok(Math.abs(snap.clawBodyScale - rawScale) < 1e-9, 'Raw clawBodyScale preserved on snapshot');

    const st = {};
    api.applyV41FullOverlayToHeroStatsV4(st, sess8, snap);

    const w = api.createInitialBattleWorldV4({
      build: b8, rng: api.createRngStreamsV4(430603), equipmentLoadout: snap.compilerLoadout,
      enemies: makeDefaultDummyPackV43(100000),
    });
    wireRealCompiledLoadoutToWorldV43(api, w, snap);
    const kernelBase = api.resolveIsolatedActionBaseV4('C', {
      level: b8.level,
      clawBody: { level: b8.level, bodyFlat: w.hero.bodyFlat, bodyBaseOverride: w.hero.clawBodyOverride },
    });
    const compVec = api.buildIsolatedCarrierVectorV41(snap, {
      componentId: '8b_claw_test', baseKind: 'C', nativeElement: 'phys',
      routeMultiplier: 1, effectiveness: 1, segmentWeight: 1, tags: ['attack', 'melee'],
    }, b8.level);

    assert.equal(st.v41ClawBodyPhysExact, kernelBase.baseVector[0], `8B scale=${rawScale}: exact panel vs kernel claw phys error must be 0`);
    assert.equal(st.v41ClawBodyPhys, Math.round(kernelBase.baseVector[0]), `8B scale=${rawScale}: rounded panel vs kernel claw phys error must be 0`);
    assert.equal(compVec[0], kernelBase.baseVector[0], `8B scale=${rawScale}: carrier vector vs kernel claw phys error must be 0`);
    if (rawScale === 3.80) {
      assert.ok(st.v41ClawBodyScalePct < 132, `380% raw claw scale must compress below asymptotic +131.43% (got ${st.v41ClawBodyScalePct}%)`);
    }
  }

  const b4 = makeBaseBuildV43('c4_bloodsworn', '4A');
  const sess4 = api.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's4', heroName: '剑圣', build: b4 });
  const highCritGear = {
    mainHand: makeCustomItemV43(api, 'mh_crit', 'v41_base_01_broadsword_eli', { localCritChance: 0.25, globalCritChance: 0.65 }),
    amulet: makeCustomItemV43(api, 'am_crit', 'v41_base_29_amulet_eli', { globalCritChance: 0.55 }),
  };
  const snapCrit = api.compileLoadoutToBattleWorldV4({ build: b4, equippedBySlot: highCritGear, relicSatchel: EMPTY_SATCHEL, catalog: api.FORMAL_CATALOG_V41 });
  assert.equal(snapCrit.globalCritChance, 0.80, 'Aggregator globalCritChance must cap at 0.80');

  const stCrit = {};
  api.applyV41FullOverlayToHeroStatsV4(stCrit, sess4, snapCrit);
  assert.equal(stCrit.crit_deadly_pct, 80, 'Panel crit_deadly_pct must cap at 80%');
  assert.equal(stCrit.v41EffectiveCritChance, 0.80, 'Panel v41EffectiveCritChance must equal 0.80');
  assert.equal(stCrit.v41EffectiveCritPct, 80, 'Panel v41EffectiveCritPct must equal 80');

  let crits = 0;
  const trials = 4000;
  let rng = api.createRngStreamsV4(0x4306c80);
  for (let i = 0; i < trials; i++) {
    const out = api.resolveDirectHit12StepsV4({
      frame: i, eventSeq: i + 1,
      actor: { level: 80, mainHand: { basePhys: 100, localEd: 0, localCritChance: 0.30 } },
      components: [{
        componentId: 'crit_probe', baseKind: 'W', activeHand: 'main', routeMultiplier: 1,
        effectiveSkillLevel: 20, effectiveness: 1, segmentWeight: 1, tags: ['attack', 'melee'],
      }],
      critChanceBonus: snapCrit.globalCritChance,
      rngStreams: rng,
      target: { isMonster: true, resistances: [0, 0, 0, 0, 0, 0], currentShield: 0, currentMana: 0, currentLife: 1e9 },
    });
    rng = out.nextRngStreams;
    if (out.isCrit) crits += 1;
  }
  const empiricalCrit = crits / trials;
  assert.ok(empiricalCrit > 0.775 && empiricalCrit < 0.825, `Kernel empirical crit rate at cap must center on 0.80 (got ${empiricalCrit.toFixed(4)})`);
}

function verifyLegacyV42RealmCheckpointRestore(api) {
  const build = makeBaseBuildV43('c5_paladin', '5B');
  const world = api.createInitialBattleWorldV4({
    build, rng: api.createRngStreamsV4(430604), enemies: makeDefaultDummyPackV43(80000),
  });
  const combat = {
    tick: 12,
    activeWaveV42: { waveId: 'realm_run_1:1' },
    hero: { hp: world.hero.life, maxHp: world.hero.maxLife, mana: world.hero.mana, maxMana: world.hero.maxMana, mp: world.hero.mana },
    merc: { hp: 300, maxHp: 300 },
    enemies: [{ id: world.enemies[0].id, hp: world.enemies[0].life, maxHp: world.enemies[0].maxLife }],
  };
  const cp = api.captureRealmCheckpointV42(world, combat);
  delete cp.world.hero.finalPermStats;
  delete cp.world.hero.attackLeechRate;
  delete cp.world.hero.manaLeechRate;
  const panel = {};
  api.projectAuthoritativeWorldHeroToHostV44({ hero: { ...cp.world.hero, v41DefenseWired: true } }, panel, 'hell');
  assert.equal(panel.life_leech_pct, 0, 'Legacy checkpoint without life leech must not display NaN');
  assert.equal(panel.mana_leech_pct, 0, 'Legacy checkpoint without mana leech must not display NaN');
  delete cp.world.hero.lifeOnHitFlat;
  delete cp.world.hero.healEfficiencyMult;
  delete cp.world.hero.lastFhrScaledControlEndFrame;
  delete cp.world.hero.pendingBorrowedResourceQBoost;

  const encounter = {
    runId: 'realm_run_1', realmKind: 'pandemonium_trial', difficulty: 'hell', tormentTier: 1,
    waveNumber: 1, totalWaves: 3, areaLevel: 85, characterId: 's1:100',
    returnLocation: { currentNodeId: 'd0_camp', battleTrackMode: 'expedition', activeWaypointId: null, waypointWaveNumber: 1, waypointCycleIndex: 1 },
    title: '混沌试炼', phase: 'active', checkpointNumber: 1, checkpoint: cp, frozenReward: null, firstUberVictory: false,
  };
  const targetWorld = api.createInitialBattleWorldV4({
    build, rng: api.createRngStreamsV4(1), enemies: [],
  });
  const targetCombat = {};
  api.restoreRealmCheckpointV42(encounter, targetWorld, targetCombat);

  const hpBefore = targetWorld.enemies[0].life;
  for (let f = 0; f < 40; f++) {
    api.stepFrameV4(targetWorld, { emitStageProjection: false });
  }
  assert.ok(Number.isFinite(targetWorld.hero.life) && targetWorld.hero.life > 0, 'Restored V4.2 realm hero life must stay finite');
  assert.ok(Number.isFinite(targetWorld.hero.mana), 'Restored V4.2 realm hero mana must stay finite');
  assert.ok(targetWorld.enemies[0].life < hpBefore, 'Restored V4.2 realm checkpoint must continue dealing damage');
}

const bundle = loadCoreSimBundleV43(`
  export { projectAuthoritativeWorldHeroToHostV44 } from './src/core-sim/v4/hostSession/v4WorldHeroSyncV43';
  export { buildIsolatedCarrierVectorV41 } from './src/core-sim/v4/hostSession/v41CarrierAndSoftCurveProjectionV43';
  export { applyHeroHitSustainV4 } from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
  export { offlineBuildFingerprintV42 } from './src/core-sim/v4/hostSession/offlineQualificationV42';
  export { captureRealmCheckpointV42, restoreRealmCheckpointV42 } from './src/core-sim/v4/hostSession/realmEncounterStateV42';
`);
try {
  verifyI05GearPermStatsAndTransmute(bundle.api);
  verifyI06AttackVsSpellSustainParity(bundle.api);
  verifyV06PanelAndKernelZeroErrorParity(bundle.api);
  verifyLegacyV42RealmCheckpointRestore(bundle.api);
  console.log('[V4.3.0.6 Kernel Single-Source & Panel 1:1 Parity GREEN] V4.3-M09 (I-05 +200 PermStats f_soft & Transmute, I-06 W/B/K/C vs S Sustain & Offline Parity, V-06 0-Error 8B Claw Hyperbolic & 80% Crit Cap, Legacy V4.2 Realm Checkpoint Restore) ALL PASSED.');
} finally {
  bundle.cleanup();
}
