import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const bundle = await build({ stdin: { resolveDir: process.cwd(), contents: `
  export * from './src/core-sim/index.ts';
  export * from './src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts';
  export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts';
  export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42.ts';
  export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
  export * from './src/core-sim/v4/hostSession/v4LiveSession.ts';
  export * from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts';
  export * from './src/core-sim/v4/math/defenseMitigation.ts';
  export * from './src/core-sim/v4/math/damagePipeline.ts';
  export * from './src/core-sim/v4/masteries/secondaryAndKeystone/directedKeystoneRuntime.ts';
  export * from './src/core-sim/v4/masteries/secondaryAndKeystone/secondaryInheritanceRuntime.ts';
  export * from './src/core-sim/v4/runtime/contentionLock.ts';
  export * from './src/storage-adapter/v41/envelopeValidatorV41.ts';
` }, bundle: true, platform: 'node', format: 'cjs', write: false });
const mod = {};
new Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url));
const m = mod.exports;

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''}: expected ${b}, got ${a}`);
const maskFor = (idx) => m.V4_ELEMENTS.map((_, i) => i === idx);
const vec6 = (idx, val) => m.V4_ELEMENTS.map((_, i) => (i === idx ? val : 0));

const heroBuild = {
  level: 90, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
  primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] },
  secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 }, activeSlotReplacements: [],
};
const fresh = m.createFreshPioneerSessionV41({ accountId: 'drops', slotId: 'loot', domain: 'normal', heroName: '旅人', build: heroBuild });
const makeV41 = (initialSession) => new m.V41LiveSession({ initialSession, catalog: m.FORMAL_CATALOG_V41 });

async function testRelicsAndJewelsLootFlow() {
  const live = makeV41(fresh);
  const fake = m.instantiateSunderRelicV41('fire', 'unowned');
  assert.equal((await live.commitIntent({ kind: 'equip_relic', relic: fake, relicUid: fake.relicUid, expectedRev: 0 })).errorCode, 'RELIC_NOT_OWNED');
  const wave = (claimId, extra = {}) => ({ kind: 'settle_wave_loot_v41', claimId, areaLevel: 90, rollMaterialDrop: true, ...extra });
  let state = { ...fresh, difficulty: 'hell' };
  for (let i = 1; i <= 10000; i++) state = m.applyStashOrCombatIntentV41(state, wave(i), 50).next;
  const { jewels, relics } = state.wallet;
  assert.equal(new Set(jewels.filter((j) => j.rarity === 'unique').map((j) => j.label)).size, 18);
  assert.equal(new Set(relics.map((r) => r.relicDefId)).size, 24);
  assert.ok(jewels.some((j) => j.rarity === 'rare'));
  assert.equal(new Set([...jewels.map((j) => j.jewelUid), ...relics.map((r) => r.relicUid)]).size, jewels.length + relics.length);
  const owned = makeV41(JSON.parse(JSON.stringify(state)));
  const relic = relics.find((r) => r.isSunderRelic);
  const equip = { kind: 'equip_relic', relicUid: relic.relicUid, expectedRev: 0 };
  assert.ok((await owned.commitIntent(equip)).ok);
  assert.equal(owned.getSession().wallet.relics.length, relics.length - 1);
  assert.equal((await owned.commitIntent(equip)).errorCode, 'STALE_REV');
  assert.equal((await owned.commitIntent({ ...equip, expectedRev: 1 })).ok, false);
  assert.ok((await owned.commitIntent({ ...equip, kind: 'unequip_relic', expectedRev: 1 })).ok);
  assert.deepEqual(owned.getSession().wallet.relics.at(-1), relic);
  assert.equal((await owned.commitIntent(wave(10000, { expectedRev: 2 }))).errorCode, 'DUPLICATE_OR_STALE_CLAIM_WATERMARK');
  return state;
}

function assertSpawnParityV42(uiList, simList) {
  assert.equal(uiList.length, simList.length);
  uiList.forEach((uiE, idx) => {
    assert.deepEqual(uiE.resistances, simList[idx].resistances);
    assert.equal(uiE.resistances.length, 6);
    assert.equal(uiE.rawLightRes, uiE.resistances[3]);
    assert.ok(new Set(uiE.resistances).size >= 3, `${uiE.monsterId} must have varied 6-element profile`);
    m.V4_ELEMENTS.forEach((el, eIdx) => assert.equal(uiE.resProfile[el], uiE.resistances[eIdx]));
  });
}

function assertWaypointHellUnitRes(uiE, wp, wt, seenHellImmune) {
  for (const forbidden of wp.noImmuneElements) {
    const fIdx = m.V4_ELEMENTS.indexOf(forbidden);
    assert.ok(uiE.resistances[fIdx] < 100, `${wp.waypointId} WT${wt} ${uiE.monsterId} violated noImmune ${forbidden}`);
  }
  const immIdxs = uiE.resistances.map((r, i) => (r >= 100 ? i : -1)).filter((i) => i >= 0);
  if (uiE.isElite) {
    if (wt <= 1) assert.equal(immIdxs.length, 1, `${wp.waypointId} WT${wt} elite must have exactly 1 immunity`);
    else assert.ok(immIdxs.length >= 1 && immIdxs.length <= 2, `${wp.waypointId} WT${wt} elite must have 1-2 immunities`);
    immIdxs.forEach((idx) => seenHellImmune.add(idx));
  } else if (!uiE.isBoss) {
    assert.ok(uiE.resistances.every((r) => r <= 90), 'hell normal mob stays <= 90 (< 100)');
  }
}

function testFormalWaveSpawnSixElementResistances() {
  const v41 = makeV41(fresh);
  m.registerActiveV41SessionForHostV4(v41);
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);
  const runtime = new m.V4LiveRuntimeSession({ accountId: 'l01_spawn' });
  m.Game.combat = {
    tick: 1, hero: { hp: 500, maxHp: 500, mana: 200, maxMana: 200, mp: 200, maxMp: 200, state: 'idle', skillName: '', elapsed: 0, totalF: 10 },
    merc: { hp: 500, maxHp: 500, reviveTicks: 0 }, belt: { rejuv: 4, heal: 4, mana: 4 }, enemies: [], recentDmgWindow: [],
  };
  let streams = m.createRngStreamsV4(4206);
  // 1. Expedition WT0: normal/nightmare <100; hell WT0 campaign enforces 90/95/85 caps (zero forced immunity).
  for (const diff of ['normal', 'nightmare', 'hell']) {
    for (let act = 1; act <= 5; act++) {
      for (const isBossNode of [false, true]) {
        const spawned = m.spawnExpeditionWaveV42({
          act, depth: isBossNode ? act * 3 : act * 3 - 1, areaLevel: 80,
          isBossNode, difficulty: diff, tormentTier: 0, streams,
        });
        streams = spawned.streams;
        m.applySpawnedWaveToCombatHostV42(m.Game.combat, runtime.getLiveWorld(), spawned);
        assertSpawnParityV42(m.Game.combat.enemies, runtime.getLiveWorld().enemies);
        for (const uiE of m.Game.combat.enemies) {
          const cap = diff === 'normal' ? 70 : diff === 'nightmare' ? 88 : uiE.isBoss ? 85 : uiE.isElite ? 95 : 90;
          assert.ok(uiE.resistances.every((r) => r <= cap && r < 100), `${diff} WT0 exp ${uiE.monsterId} exceeds ${cap}`);
        }
      }
    }
  }
  // 2. Waypoints across all 20 maps: normal/nightmare <100; hell WT0-1 single immune, WT2-3 1-2 immunities, noImmune respected.
  const seenHellImmune = new Set();
  for (const wp of m.WAYPOINT_HUNT_ZONES_V42) {
    for (const diff of ['normal', 'nightmare']) {
      const sp = m.spawnWaypointWaveV42({ waypointId: wp.waypointId, difficulty: diff, heroLevel: 60, waveNumber: 4, streams });
      streams = sp.streams;
      assert.ok(sp.uiEnemies.every((u) => u.resistances.every((r) => r < 100)), `${wp.waypointId} ${diff} must be < 100`);
    }
    for (const wt of [0, 1, 2, 3]) {
      for (const waveNumber of [2, 4, 5]) {
        const sp = m.spawnWaypointWaveV42({
          waypointId: wp.waypointId, difficulty: 'hell', tormentTier: wt, heroLevel: 90, waveNumber, streams,
        });
        streams = sp.streams;
        m.applySpawnedWaveToCombatHostV42(m.Game.combat, runtime.getLiveWorld(), sp);
        assertSpawnParityV42(m.Game.combat.enemies, runtime.getLiveWorld().enemies);
        for (const uiE of m.Game.combat.enemies) assertWaypointHellUnitRes(uiE, wp, wt, seenHellImmune);
      }
    }
  }
  assert.equal(seenHellImmune.size, 6, 'formal hell waypoint spawns must cover all 6 immune elements');
}

function testSixElementSunderMathAndMixedDamage() {
  const noMask = [false, false, false, false, false, false];
  for (let e = 0; e < 6; e++) {
    const okMask = maskFor(e);
    const wrongMask = maskFor((e + 1) % 6);
    const resOf = (raw) => vec6(e, raw);
    const hit = (rawRes, sunder, debuff, pen) => m.resolveResistancesAndArmorV4({
      preMitByElement: vec6(e, 100), attackerLevel: 90,
      sunderAuthorized: sunder, targetResDebuff: vec6(e, debuff), sourcePenetration: vec6(e, pen),
      target: { isMonster: true, resistances: resOf(rawRes), currentShield: 0, currentMana: 0, currentLife: 1000 },
    });
    // 99% non-immune: preserved at 99, full kappa=1.0 reduction, unaffected by sunder flag.
    near(hit(99, noMask, 0, 0).totalMitigatedDamage, 1, `e=${e} 99 base`);
    near(hit(99, noMask, 10, 15).totalMitigatedDamage, 26, `e=${e} 99 kappa=1`);
    near(hit(99, okMask, 10, 15).totalMitigatedDamage, 26, `e=${e} 99 with sunder unchanged`);
    // 100% immune and 135% super-immune: zero without matching sunder; 95 & kappa=0.2 with matching sunder.
    for (const raw of [100, 135]) {
      assert.equal(hit(raw, noMask, 50, 50).totalMitigatedDamage, 0, `e=${e} raw=${raw} unauthorized`);
      assert.equal(hit(raw, wrongMask, 50, 50).totalMitigatedDamage, 0, `e=${e} raw=${raw} wrong sunder`);
      near(hit(raw, okMask, 0, 0).totalMitigatedDamage, 5, `e=${e} raw=${raw} sunder base 95`);
      near(hit(raw, okMask, 15, 25).totalMitigatedDamage, 13, `e=${e} raw=${raw} sunder kappa=0.2`);
    }
  }
  // Mixed damage (phys + fire) & pure immune through 12-step direct hit pipeline (zero floor bypass).
  const run12 = (components, resistances, sunderAuthorized, pen = [0, 0, 0, 0, 0, 0]) => m.resolveDirectHit12StepsV4({
    frame: 1, eventSeq: 1,
    actor: { level: 90, mainHand: { basePhys: 100, localEd: 0, localCritChance: 0, localFlat: [0, 100, 0, 0, 0, 0] } },
    cannotCrit: true, sunderAuthorized, sourcePenetration: pen, components,
    target: { isMonster: true, resistances, currentShield: 0, currentMana: 0, currentLife: 10000 },
  });
  const pureFireComp = [{ componentId: 'f', baseKind: 'S', nativeSpellElement: 'fire', spellBaseOverride: 100, routeMultiplier: 1, effectiveSkillLevel: 1, effectiveness: 1, segmentWeight: 1, tags: ['spell'] }];
  const pureImm = run12(pureFireComp, [0, 120, 0, 0, 0, 0], maskFor(2), [0, 40, 0, 0, 0, 0]);
  assert.equal(pureImm.isEffectiveHit, false);
  assert.equal(pureImm.mitigation.actualLifeLost, 0);
  const pureOk = run12(pureFireComp, [0, 120, 0, 0, 0, 0], maskFor(1), [0, 25, 0, 0, 0, 0]);
  assert.equal(pureOk.isEffectiveHit, true);
  near(pureOk.mitigation.actualLifeLost, 10, 'pure fire sundered 95 - 0.2*25');

  const mixedComp = [{ componentId: 'w', baseKind: 'W', activeHand: 'main', routeMultiplier: 1, effectiveSkillLevel: 1, effectiveness: 1, segmentWeight: 1, tags: ['attack'] }];
  const mixNo = run12(mixedComp, [0, 115, 0, 0, 0, 0], maskFor(2), [0, 25, 0, 0, 0, 0]);
  assert.equal(mixNo.mitigation.postResByElement[1], 0, 'immune fire slice in mixed hit must be zero');
  near(mixNo.mitigation.postResByElement[0], 100, 'non-immune phys slice preserved');
  near(mixNo.mitigation.actualLifeLost, 100, 'mixed hit only loses non-immune slice');
  const mixOk = run12(mixedComp, [0, 115, 0, 0, 0, 0], maskFor(1), [0, 25, 0, 0, 0, 0]);
  near(mixOk.mitigation.postResByElement[1], 10, 'sundered fire slice uses 95 & kappa=0.2');
  near(mixOk.mitigation.actualLifeLost, 110, 'mixed hit totals phys + sundered fire');

  // Bridge estimator pure immune zero floor & mixed damage check.
  const bridgeSess = makeV41({ ...fresh, relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [m.instantiateSunderRelicV41('fire', 'br_f')] } });
  const pureBridge = m.computeV41AwareHeroSkillHitV4({
    sess: bridgeSess.getSession(), snap: bridgeSess.getCompiledLoadout(), heroSt: { v41_sunder_mask: maskFor(1) },
    skKey: 'static_field', targetEnemy: { resistances: [0, 0, 0, 120, 0, 0], rawLightRes: 120, lowerResistTicks: 0, huntersMarkTicks: 0 }, isAoe: false,
  });
  assert.equal(pureBridge, 0, 'bridge pure light immune with wrong fire sunder must be 0');
  const okBridge = m.computeV41AwareHeroSkillHitV4({
    sess: bridgeSess.getSession(), snap: makeV41({ ...fresh, relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [m.instantiateSunderRelicV41('light', 'br_l')] } }).getCompiledLoadout(),
    heroSt: { v41_sunder_mask: maskFor(3) }, skKey: 'static_field',
    targetEnemy: { resistances: [0, 0, 0, 120, 0, 0], rawLightRes: 120, lowerResistTicks: 0, huntersMarkTicks: 0 }, isAoe: false,
  });
  assert.ok(okBridge > 0, 'bridge light immune with matching light sunder must deal > 0');
}

function testKeystoneInheritanceAndHudBypassFixes() {
  const mkWorld = (priClass, priMastery, secClass, secMastery, resistances, sunderMask, extras = {}) => {
    const build = {
      level: 80, normalMilestonesCleared: 5, primaryClassId: priClass, primaryMasteryId: priMastery,
      primaryPoints: { P: 15, Q: 15, T: 5, U: 5 }, branchChoice: 'L',
      secondary: { kind: 'dual_class', secondaryClassId: secClass, secondaryMasteryId: secMastery, inheritanceChoiceId: extras.inhId, transmutationChannels: [] },
      secondaryPoints: { r: 2, t: 2, inh: extras.inh ?? 5, k: 6 },
      allocatedAttributes: { str: 50, dex: 50, vit: 50, ene: 50 }, activeSlotReplacements: [],
    };
    const w = m.createInitialBattleWorldV4({
      build, rng: m.createRngStreamsV4(9101), hasMercenaryRecruited: Boolean(extras.merc),
      enemies: [{ id: 'e0', x: 2, y: 0, life: 10000, maxLife: 10000, resistances, ailments: [], deathSettled: false }],
    });
    w.hero.sunderAuthorized = sunderMask;
    w.hero.sourcePenetration = extras.heroPen ?? [0, 0, 0, 0, 0, 0];
    w.frame = 30;
    return w;
  };
  const draft = (slot = 'Q', nativeElement = 'phys') => ({
    rootId: 'r1', actorId: 'hero', skillId: 'sk', slot, baseKind: 'S', nativeElement, tags: ['spell'],
    targetId: 'e0', frame: 30, windupFrames: 4, totalActionFrames: 10, committedStartupPaid: 30, routeMultiplier: 1, effectiveSkillLevel: 15,
  });
  const fireKeystone = (w, template, d = draft()) => {
    w.keystoneConfig = { adaptationId: 't', template, countThreshold: 1, groupIcdFrames: 1, paidPoolThreshold: 1, upkeepPeriodFrames: 1 };
    const pools = m.evaluateSkillPoolsV4(w.build, {});
    m.applyDirectedKeystoneOnActionV4(w, pools, d, []);
    return 10000 - w.enemies[0].life;
  };

  // 2A + 4C Undead Elite Command (phys) must respect immunity and hero phys sunder.
  for (const [mask, expectZero] of [[maskFor(1), true], [maskFor(0), false]]) {
    const w = mkWorld('c2_necromancer', '2A', 'c4_bloodsworn', '4C', [115, 0, 0, 0, 0, 0], mask);
    w.companions.push({ uid: 'sk1', category: 'Undead', role: 'skeleton_warrior', summonCapCost: 1, constructCapCost: 0, state: 'ACTIVE', life: 200, maxLife: 200, attackScalar: 100, actionIntervalFrames: 10, nextActionFrame: 40, reviveEndFrame: null, pos: { x: 1, y: 0 } });
    const lost = fireKeystone(w, 'Transform');
    if (expectZero) assert.equal(lost, 0, '2A+4C undead command must deal 0 to phys-immune without phys sunder');
    else near(lost, Math.round(100 * (w.hero.unitDamageMult || 1) * 0.85 * (1 + 6 * 0.025)) * 0.05, '2A+4C undead command sunder 95');
  }
  // 8C + 7B pack redirect (phys), 7B + 8A nature wind burst (phys), 8C + 1B beast imbue (fire).
  assert.equal(fireKeystone(mkWorld('c8_druid', '8C', 'c7_ranger', '7B', [120, 0, 0, 0, 0, 0], maskFor(1)), 'Transform'), 0);
  assert.equal(fireKeystone(mkWorld('c7_ranger', '7B', 'c8_druid', '8A', [120, 0, 0, 0, 0, 0], maskFor(1)), 'Transform'), 0);
  const w81 = mkWorld('c8_druid', '8C', 'c1_elementalist', '1B', [0, 120, 0, 0, 0, 0], maskFor(2));
  w81.companions.push({ uid: 'b1', category: 'Beast', role: 'wolf', summonCapCost: 1, constructCapCost: 0, state: 'ACTIVE', life: 200, maxLife: 200, attackScalar: 50, actionIntervalFrames: 10, nextActionFrame: 40, reviveEndFrame: null, pos: { x: 1, y: 0 } });
  assert.equal(fireKeystone(w81, 'Unit'), 0, '8C+1B fire imbue must respect fire immunity');
  // 1B + 8C Mercenary assist must NOT inherit hero phys sunder!
  const wMerc = mkWorld('c1_elementalist', '1B', 'c8_druid', '8C', [120, 0, 0, 0, 0, 0], maskFor(0), { merc: true });
  assert.equal(fireKeystone(wMerc, 'Unit'), 0, 'Mercenary Unit keystone assist must NOT inherit hero sunder');
  // DefenseReaction keystone counter (phys) must respect immunity & sunder.
  const wDefNo = mkWorld('c5_paladin', '5B', 'c4_bloodsworn', '4B', [120, 0, 0, 0, 0, 0], maskFor(1));
  wDefNo.keystoneConfig = { adaptationId: 'def', template: 'DefenseReaction', countThreshold: 1, groupIcdFrames: 1, paidPoolThreshold: 1, upkeepPeriodFrames: 1 };
  m.triggerDirectedKeystoneOnDefenseEventV4(wDefNo, m.evaluateSkillPoolsV4(wDefNo.build, {}), 'on_block', wDefNo.enemies[0], []);
  assert.equal(wDefNo.enemies[0].life, 10000, 'DefenseReaction counter must deal 0 to phys-immune without phys sunder');
  // 6A Death Sentry corpse contention fallback ('基础雷火射击') must respect light immunity & sunder + construct pen.
  const runSentryFallback = (sunderMask, sentryPen) => {
    const w = mkWorld('c6_assassin', '6A', 'c2_necromancer', '2B', [0, 0, 0, 115, 0, 0], sunderMask, { inhId: '2b_inh_corpse_explosion' });
    w.persistentObjects.push({
      uid: 'ds1', kind: 'sentry', ownerId: 'hero', carrierId: null, pos: { x: 2, y: 0 },
      spawnFrame: 1, endFrame: 200, periodFrames: 15, nextTickFrame: 45, maxCountGroup: 's', maxGroupInstances: 3,
      element: 'light', basePulseScalar: 20, radius: 5, remainingCharges: null, terminationReason: null, sourcePenetration: sentryPen,
    });
    w.corpses.push({ corpseUid: 'c1', origin: 'artificial', spawnFrame: 1, expireFrame: 200, pos: { x: 2, y: 0 }, consumedByEventSeq: null });
    const lockTable = m.createFrameResourceLockTableV4(w.frame);
    m.tryAcquireFrameResourceV4(lockTable, 'c1', 'other_consumer', 1);
    m.stepSecondaryInheritanceCadenceV4(w, m.evaluateSkillPoolsV4(w.build, {}), lockTable, [], 'construct_first');
    return 10000 - w.enemies[0].life;
  };
  assert.equal(runSentryFallback(maskFor(1), [0, 0, 0, 25, 0, 0]), 0, 'sentry fallback must deal 0 to light-immune without light sunder');
  near(runSentryFallback(maskFor(3), [0, 0, 0, 25, 0, 0]), 2.4, 'sentry fallback sunder 95 - 0.2*25 = 90 -> 2.4');

  // statsAndPierce V4.1 per-element display: wrong-element sunder must still report immune!
  m.Game.sunderEnabled = true;
  const enemy = { resistances: [60, 105, 52, 115, 60, 60], rawLightRes: 115, lowerResistTicks: 0, huntersMarkTicks: 0 };
  const heroSt = { v41_sunder_mask: maskFor(1), pierce_by_elem: { fire: 25, cold: 10, light: 25 }, pierce_all_elem: 0, sunderBadgeTag: '破火免契石' };
  const lightRi = m.calcEnemyEffectiveLightRes(enemy, heroSt, {}, 'light', 'hero');
  assert.equal(lightRi.immune, true);
  assert.equal(lightRi.sunderApplied, false);
  assert.equal(lightRi.res, 100);
  const fireRi = m.calcEnemyEffectiveLightRes(enemy, heroSt, {}, 'fire', 'hero');
  assert.equal(fireRi.immune, false);
  assert.equal(fireRi.sunderApplied, true);
  assert.equal(fireRi.res, 90);
  const mercFireRi = m.calcEnemyEffectiveLightRes(enemy, heroSt, {}, 'fire', 'merc');
  assert.equal(mercFireRi.immune, true);
  const coldRi = m.calcEnemyEffectiveLightRes(enemy, heroSt, {}, 'cold', 'hero');
  assert.equal(coldRi.immune, false);
  assert.equal(coldRi.res, 42);
}

async function testLiveCombatEndToEndSunder(droppedHellState) {
  const lightRelic = droppedHellState.wallet.relics.find((r) => r.isSunderRelic && r.payload?.sunderElement === 'light');
  const fireRelic = droppedHellState.wallet.relics.find((r) => r.isSunderRelic && r.payload?.sunderElement === 'fire');
  assert.ok(lightRelic && fireRelic, 'hell drops must yield light and fire sunder relics');
  const runLive = async (relicToEquip) => {
    const v41 = makeV41(JSON.parse(JSON.stringify(droppedHellState)));
    assert.ok((await v41.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: 0, clearedDifficulty: 'nightmare' })).ok);
    if (relicToEquip) {
      assert.ok((await v41.commitIntent({ kind: 'equip_relic', relicUid: relicToEquip.relicUid, expectedRev: 1 })).ok);
    }
    m.registerActiveV41SessionForHostV4(v41);
    m.bindV41SessionAccessorForLiveWorldV4(() => v41);
    m.projectV41LoadoutToHostGameV4(v41);
    const runtime = new m.V4LiveRuntimeSession({ accountId: 'l01_live' });
    const slot = { difficulty: 'hell', level: 90, primaryMastery: 'storm_sorcery', battleTrackMode: 'expedition', gambitPreset: 'balanced' };
    const node = { act: 1, depth: 2, lvl: 90, type: 'combat', name: '地狱回廊' };
    const chronicle = { initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot, getCurrentDagNode: () => node, syncDagToLegacyMapNodes() {}, syncLedgerScopesAndSave() {} };
    m.Game.gambits = [];
    m.Game.combat = {
      tick: 0, hero: { hp: 5000, maxHp: 5000, mana: 500, maxMana: 500, mp: 500, maxMp: 500, state: 'idle', skillName: '', elapsed: 0, totalF: 10 },
      merc: { hp: 0, maxHp: 500, reviveTicks: 9999 }, belt: { rejuv: 0, heal: 0, mana: 0 }, enemies: [], recentDmgWindow: [],
    };
    m.spawnZoneWaveV4(chronicle, runtime);
    const uiE = m.Game.combat.enemies[0];
    const simE = runtime.getLiveWorld().enemies[0];
    uiE.hp = uiE.maxHp = simE.life = simE.maxLife = 50000;
    uiE.resistances = simE.resistances = [45, 45, 45, 115, 45, 45];
    uiE.rawLightRes = 115;
    uiE.resProfile = { phys: 45, fire: 45, cold: 45, light: 115, poison: 45, magic: 45 };
    uiE.atkDmg = simE.attackDamage = 0;
    m.Game.combat.enemies = [uiE];
    runtime.getLiveWorld().enemies = [simE];
    for (let f = 0; f < 30; f++) m.stepLiveCombatTickV4(chronicle, runtime);
    return 50000 - uiE.hp;
  };
  assert.equal(await runLive(null), 0, 'live 1A without sunder must deal 0 to light-immune elite');
  assert.equal(await runLive(fireRelic), 0, 'live 1A with wrong fire sunder must deal 0 to light-immune elite');
  assert.ok((await runLive(lightRelic)) > 0, 'live 1A with owned light sunder relic must damage light-immune elite');
}

const hellState = await testRelicsAndJewelsLootFlow();
testFormalWaveSpawnSixElementResistances();
testSixElementSunderMathAndMixedDamage();
testKeystoneInheritanceAndHudBypassFixes();
await testLiveCombatEndToEndSunder(hellState);
console.log('test_v41_live_loot: ALL PASS (L01 6-element sunder, bypasses & L03 drops/relics)');
