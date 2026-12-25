import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pairedRealmFixture } from './realm_encounter_fixture.mjs';
import { loadBalanceCoreModule, createScenarioFixture } from '../v41/balance_sim_core.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-15-m16-'));
try {
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    platform: 'node', bundle: true, outfile: join(tmp, 'api.cjs'),
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        export * from './src/core-sim/v4/contracts/elements';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/itemization/realmRewardsV42';
        export * from './src/core-sim/v4/itemization/realmRewardsV42';
        export * from './src/core-sim/v4/itemization/waveRewardsV41';
        export * from './src/core-sim/v4/hostSession/realmLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
        export * from './src/core-sim/v4/hostSession/offlineLiveRuntimeV42';
        export * from './src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4';
        export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
        export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
        export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
        export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
        export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
        export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
        export * from './src/core-sim/v4/hostSession/paymentQuotesAndEmbersV42';
        export * from './src/core-sim/state';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
      `,
    },
  });
  const api = createRequire(import.meta.url)(join(tmp, 'api.cjs'));

  // 1. Exact verification of verify_v41_browser_tab_lease.mjs frozen-snapshot cross-store wave-4 publish crash & cold recovery
  {
    const f = await pairedRealmFixture(api, { difficulty: 'normal', tier: 0 });
    const bootSession = async () => {
      const loaded = await f.cold();
      const live = new api.V41LiveSession({
        initialSession: api.sessionFromEnvelopeV41(loaded.envelope),
        catalog: api.FORMAL_CATALOG_V41,
        gateway: {
          adapterKind: 'indexeddb',
          loadEnvelope: (accountId, domain, slotId) => f.adapter.loadSlot({ accountId, domain, slotId }),
          commitEnvelopeCas: (draft, expectedRev) => f.adapter.commitSlotCas(f.coord, draft, { expectedRev }),
        },
      });
      api.registerActiveV41SessionForHostV4(live);
      api.registerActiveV41StorageAdapterForHostV4(f.adapter);
      const cr = api.ChronicleRuntime;
      Object.assign(cr, f.cr, { unclaimedOfflineSeconds: loaded.host.unclaimedOfflineSeconds ?? 0,
        initialized: true,
        hasActiveCharacter: () => true,
        getActiveSlot: () => cr.slots.find((s) => s.slotId === cr.activeSlotId),
        getActiveRealmObj: () => cr.realms[f.realmKey],
        getCurrentDagNode: () => ({ depth: 1, nodeId: 'd1_plains', type: 'combat', lvl: 4 }),
      });
      return { live, cr, loaded };
    };

    const { live: live1, cr: cr1 } = await bootSession();
    const slot1 = cr1.getActiveSlot();
    Object.assign(slot1, {
      heroName: '真机单活先驱', level: 4, xp: 0, difficulty: 'normal', hellTormentTier: 0, clearedDifficulties: [],
      currentNodeId: 'd1_plains', battleTrackMode: 'expedition',
      waveSample: { difficulty: 'normal', zone: 4, area: 4, boss: false, players: 1, ticks: 125, waves: 1 },
    });
    cr1.v4Session.syncFromShellSlot(slot1);
    api.Game.paused = false;
    api.Game.combat.enemies = [];
    api.Game.combat.hero.hp = cr1.v4Session.getLiveWorld().hero.life;
    assert.equal((await live1.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: live1.getSession().rev, claimId: live1.getSession().claimWatermark + 1,
      areaLevel: 15, goldGain: 555, rollEquipmentDrop: false, rollMaterialDrop: false,
    })).ok, true);
    assert.ok(await cr1.flushToIdb(true));

    const tplTicks = Math.max(25, Math.ceil(slot1.waveSample.ticks / slot1.waveSample.waves));
    const seconds = Math.ceil((6 * tplTicks) / 25);
    const depMs = 500000;
    await cr1.beginOfflineInterval(depMs);
    api.Game.paused = true;
    assert.equal(live1.getSession().offlinePlan?.snapshotV42?.durationPending, true);

    const origApply = f.adapter.applyIntent.bind(f.adapter);
    let resolveBlocked, crashAbort;
    const blockedPromise = new Promise((r) => { resolveBlocked = r; });
    f.adapter.applyIntent = (intent, publish, valid) => {
      if (String(intent.receipt?.phase ?? '').startsWith('offline_wave:') && intent.receipt?.sequence === 3 && publish) {
        resolveBlocked();
        return new Promise((_, rej) => { crashAbort = rej; });
      }
      return origApply(intent, publish, valid);
    };
    const inFlight = cr1.accrueOfflineSecondsFromClockGap(depMs + seconds * 1000).catch(() => {});
    await blockedPromise;

    const partial = live1.getSession();
    assert.ok(partial.offlinePlan?.snapshotV42);
    assert.equal(partial.offlinePlan.waves, 3);
    assert.equal(partial.offlinePlan.done, 0);

    // Simulate renderer Page.crash + fresh tab5 boot restoring rolling buffers & pending cross-store staging
    crashAbort(new Error('Renderer Page.crash'));
    await inFlight;
    f.adapter.applyIntent = origApply;
    await f.restart();
    const { live: live5, cr: cr5 } = await bootSession();
    const postCrash = {
      heroName: cr5.getActiveSlot()?.heroName,
      rev: live5.getSession().rev,
      gold: live5.getSession().wallet.gold,
      waves: live5.getSession().offlinePlan?.waves,
      done: live5.getSession().offlinePlan?.done,
    };
    assert.deepEqual(postCrash, {
      heroName: '真机单活先驱', rev: partial.rev, gold: partial.wallet.gold, waves: 3, done: 0,
    });
    const retry = await api.claimRealOfflineRewardsUnifiedV4({ chronicle: cr5 });
    assert.equal(retry.ok, true);
    assert.equal(retry.settledBatches, 3);
    assert.equal(retry.remainingSec, 0);
    assert.equal(live5.getSession().claimWatermark, partial.claimWatermark + 3);
    assert.equal(live5.getSession().offlinePlan?.waves, 6);
    assert.equal(live5.getSession().offlinePlan?.done, 1);
    console.log('PASS .15 frozen-snapshot cross-store wave-4 publish crash → cold restore at wave 3 → exact 3-wave completion');
  }

  // 2. M16 Economic Calibration & Independent-Seed Verification (07 §1, 04 §2-§3)
  const bm = await loadBalanceCoreModule();
  async function measureReal5WaveCycleSec(mid, tier, level, wpId, diff, wt, seed) {
    const pm = bm.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === mid);
    const fx = createScenarioFixture(bm, { pm, branch: 'L', tier, level, monsterLevel: level, difficulty: diff, seed, legacyM16ShellSlot: true });
    const { c, chronicle, runtime, slot } = fx;
    Object.assign(slot, { battleTrackMode: 'waypoint', activeWaypointId: wpId, waypointWaveNumber: 1, waypointCycleIndex: 1, hellTormentTier: wt });
    chronicle.getCurrentDagNode = () => ({ isDirectWaypoint: true, waypointId: wpId, type: 'waypoint' });
    bm.spawnZoneWaveV4(chronicle, runtime);
    let cleared = 0, frames = 0, prevRef = c.enemies;
    while (frames < 35000 && cleared < 15) {
      bm.stepLiveCombatTickV4(chronicle, runtime);
      await bm.waitForV41SettlementDrainV4();
      frames++;
      if (c.enemies !== prevRef && c.enemies.length > 0) { cleared++; prevRef = c.enemies; }
    }
    assert.equal(cleared, 15, `${mid} must stably clear 3 rounds (15 waves) on ${wpId}`);
    return +(frames / 3 / 25).toFixed(2);
  }

  const cTower = await measureReal5WaveCycleSec('1A', 'rare', 82, 'wp_a1_countess', 'hell', 0, 0x20261219);
  const cArcane = await measureReal5WaveCycleSec('1B', 'rare', 82, 'wp_a2_arcane', 'hell', 0, 0x20261219);
  const cNihl = await measureReal5WaveCycleSec('1A', 'rare', 82, 'wp_a5_nihlathak', 'hell', 0, 0x20261219);
  const cMiA1 = await measureReal5WaveCycleSec('4A', 'rare', 82, 'wp_a1_crypt', 'hell', 0, 0x20261219);
  const cMiA5 = await measureReal5WaveCycleSec('1B', 'rare', 82, 'wp_a4_diablo', 'hell', 0, 0x20261219);
  const cMiAlvl85 = +((cMiA1 + cMiA5) / 2).toFixed(2);
  const meanHellCycleSec = +((cTower + cArcane + cNihl) / 3).toFixed(2);

  function evaluateMiDistribution(seed, trials = 3000) {
    let rng = api.createRngStreamsV4(seed);
    const pull = () => { const d = api.drawFloat01V4(rng, 'lootAndForge'); rng = d.streams; return d.value; };
    const mins = [];
    for (let t = 0; t < trials; t++) {
      let miss = 0, cyc = 0;
      while (cyc < 2000) {
        cyc++;
        const p = api.computeMiPoolEntryChanceV42(miss, 1);
        if (pull() < p) {
          const br = pull();
          if (br < api.MI_TARGET_LOCK_BRANCH_THRESHOLD_V42 || Math.floor(pull() * (bm.FORMAL_CATALOG_V41.monsterInfrequents?.length ?? 21)) === 0) break;
        }
        miss++;
      }
      mins.push((cyc * cMiAlvl85) / 60);
    }
    mins.sort((a, b) => a - b);
    return {
      p50Min: +mins[Math.floor(trials * 0.5)].toFixed(2),
      p90Min: +mins[Math.floor(trials * 0.9)].toFixed(2),
      unobtainedRate: +(mins.filter((x) => x >= (2000 * cMiAlvl85) / 60).length / trials).toFixed(4),
    };
  }

  const miCalib = evaluateMiDistribution(0x20260415, 3000);
  const miVerify = evaluateMiDistribution(0x20261218, 3000);
  // V4.4.0.12 tightened MI base chance (0.058 -> 0.015) and soft pity cap (4.5 -> 2.8) to curb stash overflow.
  assert.ok(miCalib.p50Min >= 65 && miCalib.p50Min <= 115, `Calibration MI P50=${miCalib.p50Min}m must fall in V4.4.0.12 [65, 115]m band`);
  assert.ok(miVerify.p50Min >= 65 && miVerify.p50Min <= 115, `Independent-seed MI P50=${miVerify.p50Min}m must fall in V4.4.0.12 [65, 115]m band`);
  assert.equal(miVerify.unobtainedRate, 0);

  const baseSess = createScenarioFixture(bm, {
    pm: bm.V4_PRIMARY_MASTERIES[0], branch: 'L', tier: 'hell_entry', level: 82, difficulty: 'hell', seed: 1,
  }).v41.getSession();
  const keyWps = api.WAYPOINT_HUNT_ZONES_V42.filter((w) => w.bossMaterialDrop?.kind === 'key');

  function stepFiveKeywardenWaves(sess0, ledger0, wp, isTz, cyc, collected, stats) {
    let sess = sess0, ledger = ledger0;
    for (let w = 1; w <= 5; w++) {
      const draw = api.drawUint32V4(sess.runtime.rng, 'lootAndForge');
      sess = { ...sess, runtime: { ...sess.runtime, rng: draw.streams } };
      const plan = api.planSingleWaveSettlementV42({
        sourceKind: 'waypoint', waypointId: wp.waypointId, difficulty: 'hell', tormentTier: 0,
        heroLevel: 82, zoneLevel: isTz ? 84 : wp.levels.hell, dropLevel: isTz ? 84 : wp.levels.hell,
        isTz, waveNumber: w, cycleIndex: cyc + 1, isFinalWave: w === 5, isBossWave: w === 5,
        playersCount: 1, killedEliteCount: w < 5 ? 1 : 0, killedBossCount: w === 5 ? 1 : 0,
        killedBossId: w === 5 ? wp.boss.bossId : null, rollByte: draw.value % 100,
      });
      const intent = api.buildSingleWaveLootIntentV42({
        areaLevel: isTz ? 84 : wp.levels.hell, isBoss: w === 5, playersCount: 1, rollByte: draw.value % 100,
        expectedRev: sess.rev, claimId: sess.claimWatermark + 1,
        lootFilter: { salvageWhite: true, salvageOneSocketWhite: true },
        lootContextV42: plan.lootContextV42, guaranteedFixedEmbers: plan.emberSettlement.guaranteedEmber,
      });
      const prevJewels = sess.wallet.jewels?.length ?? 0, prevInv = sess.inventory.length;
      let next = api.applyStashOrCombatIntentV41(sess, intent, 120).next;
      for (const el of (next.lootProgress?.collectedSunderElements ?? [])) if (!collected.has(el)) { collected.add(el); stats.nat++; }
      for (const j of (next.wallet.jewels ?? []).slice(prevJewels)) if (j.rarity === 'unique') stats.facets++;
      for (const it of next.inventory.slice(prevInv)) if (it.isNaturalT0) stats.natT0++;
      if (next.inventory.length > 20) next = { ...next, inventory: [], wallet: { ...next.wallet, relics: [], jewels: [] } };
      const prevKeys = ledger.keys.terror + ledger.keys.hate + ledger.keys.destruction;
      const hm = api.resolvePlannedWaveHostMaterialsV42(plan, ledger, next.runtime.rng);
      ledger = hm.nextLedger;
      stats.directKeys += (ledger.keys.terror + ledger.keys.hate + ledger.keys.destruction) - prevKeys;
      sess = { ...next, runtime: { ...next.runtime, rng: hm.nextStreams } };
    }
    return { sess, ledger };
  }

  function stepWorldEventAndUbers(sess0, ledger0, includeWorldEvent, t, cyc, collected, stats) {
    let sess = sess0, ledger = ledger0, secAdd = 0;
    if (includeWorldEvent && ledger.worldEventPct >= 100 && collected.size < 6) {
      secAdd += 60;
      const dw = api.drawFloat01V4(sess.runtime.rng, 'lootAndForge');
      sess = { ...sess, runtime: { ...sess.runtime, rng: dw.streams } };
      if (dw.value < 0.80) {
        ledger = api.resolveWorldEventOutcomeV42(ledger, 'victory').nextLedger;
        const weRes = api.resolveGuaranteedRealmRewardsV42({
          rngStreams: sess.runtime.rng, classId: 'c1_elementalist', areaLevel: 90, nextItemSequence: 1, uidPrefix: `we_${t}_${cyc}`,
          lootProgress: { ...sess.lootProgress, collectedSunderElements: [...collected] },
          grail: sess.grail, walletRelics: [], equippedRelics: [], ownedFacetFamilies: new Set(),
          lootContextV42: { sourceKind: 'realm', realmKind: 'world_dclone', guaranteedRealmReward: { bonusEmbers: 3 } },
        });
        for (const el of weRes.nextLootProgress.collectedSunderElements ?? []) if (!collected.has(el)) { collected.add(el); stats.we++; }
        sess = { ...sess, lootProgress: { ...sess.lootProgress, collectedSunderElements: [...collected] },
          wallet: { ...sess.wallet, worldstoneEmbers: sess.wallet.worldstoneEmbers + 3 }, runtime: { ...sess.runtime, rng: weRes.nextRng } };
      } else {
        ledger = api.resolveWorldEventOutcomeV42(ledger, 'defeat').nextLedger;
      }
    }
    while (sess.wallet.arcaneDust >= api.DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.singleKeyDustCost) {
      const sk = ['terror', 'hate', 'destruction'].sort((a, b) => ledger.keys[a] - ledger.keys[b])[0];
      sess = { ...sess, wallet: { ...sess.wallet, arcaneDust: sess.wallet.arcaneDust - api.DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.singleKeyDustCost } };
      ledger = { ...ledger, keys: { ...ledger.keys, [sk]: ledger.keys[sk] + 1 } };
      stats.dustKeys++;
    }
    while (ledger.keys.terror >= 1 && ledger.keys.hate >= 1 && ledger.keys.destruction >= 1 && collected.size < 6) {
      ledger = { ...ledger, keys: { terror: ledger.keys.terror - 1, hate: ledger.keys.hate - 1, destruction: ledger.keys.destruction - 1 } };
      secAdd += 180;
      const d = api.drawFloat01V4(sess.runtime.rng, 'lootAndForge');
      sess = { ...sess, runtime: { ...sess.runtime, rng: d.streams } };
      if (d.value < 0.85) {
        const missOrg = ['horn', 'eye', 'brain'].sort((a, b) => ledger.organs[a] - ledger.organs[b])[0];
        ledger = { ...ledger, organs: { ...ledger.organs, [missOrg]: ledger.organs[missOrg] + 1 } };
      }
      if (ledger.organs.horn >= 1 && ledger.organs.eye >= 1 && ledger.organs.brain >= 1 && collected.size < 6) {
        ledger = { ...ledger, organs: { horn: ledger.organs.horn - 1, eye: ledger.organs.eye - 1, brain: ledger.organs.brain - 1 } };
        secAdd += 320;
        const d2 = api.drawFloat01V4(sess.runtime.rng, 'lootAndForge');
        sess = { ...sess, runtime: { ...sess.runtime, rng: d2.streams } };
        const missing = d2.value < 0.80 ? api.V4_ELEMENTS.filter((e) => !collected.has(e)) : [];
        if (missing.length > 0) {
          collected.add(missing[Math.floor(d2.value * missing.length) % missing.length]);
          stats.uber++;
          sess = { ...sess, wallet: { ...sess.wallet, worldstoneEmbers: sess.wallet.worldstoneEmbers + 3 } };
        }
      }
    }
    return { sess, ledger, secAdd };
  }

  function evaluateSixSunderAndHourlyEconomy(seedBase, trials = 120, includeWorldEvent = true) {
    const hours = [];
    const stats = { nat: 0, uber: 0, we: 0, directKeys: 0, dustKeys: 0, natT0: 0, facets: 0 };
    let totalSimHours = 0, totalEssences = 0, totalEmbers = 0, totalSigilsWt3 = 0, totalG4Direct = 0, totalG3ForCraft = 0;

    for (let t = 0; t < trials; t++) {
      let sess = {
        ...baseSess, difficulty: 'hell', inventory: [], stash: [],
        wallet: { ...baseSess.wallet, arcaneDust: 0, worldstoneEmbers: 0, relics: [], jewels: [], gems: {} },
        lootProgress: { ...baseSess.lootProgress, collectedSunderElements: [] },
        runtime: { ...baseSess.runtime, rng: api.createRngStreamsV4((seedBase + t * 131) >>> 0) },
      };
      let ledger = api.normalizePandemoniumLedgerV42(null), sec = 0, cyc = 0;
      const collected = new Set();
      while (collected.size < 6 && cyc < 2500) {
        const sortedK = ['terror', 'hate', 'destruction'].sort((a, b) => ledger.keys[a] - ledger.keys[b]);
        const wp = keyWps.find((w) => w.bossMaterialDrop.materialId === sortedK[0]);
        const wStep = stepFiveKeywardenWaves(sess, ledger, wp, cyc % 5 === 0, cyc, collected, stats);
        cyc++;
        sec += meanHellCycleSec;
        const rStep = stepWorldEventAndUbers(wStep.sess, wStep.ledger, includeWorldEvent, t, cyc, collected, stats);
        sess = rStep.sess; ledger = rStep.ledger; sec += rStep.secAdd;
      }
      for (const [gid, cnt] of Object.entries(sess.wallet.gems ?? {})) {
        if (gid.endsWith('_g4')) totalG4Direct += cnt;
        if (gid.endsWith('_g3')) totalG3ForCraft += cnt;
      }
      totalEmbers += sess.wallet.worldstoneEmbers;
      hours.push(sec / 3600);
      totalSimHours += sec / 3600;
    }
    // Also measure Act-Boss essence & WT3 alvl>=85 sigil hourly rate on 600 cycles
    let rngWt3 = api.createRngStreamsV4(seedBase ^ 0x55aa);
    let ledgerWt3 = api.normalizePandemoniumLedgerV42(null);
    for (let c = 0; c < 600; c++) {
      for (let w = 1; w <= 5; w++) {
        const hm = api.resolveWaveHostMaterialsV42({
          sourceKind: 'waypoint', waypointId: 'wp_a4_diablo', difficulty: 'hell', tormentTier: 3,
          effectiveAreaLevel: 85, isBossWave: w === 5, isFinalWave: w === 5, playersCount: 1,
          killedEliteCount: w < 4 ? 1 : w === 4 ? 2 : 0, killedBossCount: w === 5 ? 1 : 0,
          killedBossId: w === 5 ? 'boss_act4_diablo' : null, wsBonusMult: 2, ledger: ledgerWt3, streams: rngWt3,
        });
        ledgerWt3 = hm.nextLedger;
        rngWt3 = hm.nextStreams;
      }
    }
    const wt3Hours = (600 * meanHellCycleSec) / 3600;
    totalEssences = ledgerWt3.essences.burning;
    totalSigilsWt3 = ledgerWt3.despairSigils;

    hours.sort((a, b) => a - b);
    return {
      p50h: +hours[Math.floor(trials * 0.5)].toFixed(2),
      p90h: +hours[Math.floor(trials * 0.9)].toFixed(2),
      unobtainedRate: +(hours.filter((h) => h >= (2500 * meanHellCycleSec) / 3600).length / trials).toFixed(4),
      contributions: {
        naturalDrops: +(stats.nat / trials).toFixed(2),
        uberGuarantee: +(stats.uber / trials).toFixed(2),
        worldEventDrops: +(stats.we / trials).toFixed(2),
        directKeysPerChar: +(stats.directKeys / trials).toFixed(2),
        dustExchangeKeysPerChar: +(stats.dustKeys / trials).toFixed(2),
      },
      hourlyRates: {
        essencesPerHourOnBossWp: +(totalEssences / wt3Hours).toFixed(2),
        sigilsPerHourOnWt3Alvl85: +(totalSigilsWt3 / wt3Hours).toFixed(2),
        embersPerHour: +(totalEmbers / totalSimHours).toFixed(2),
        naturalT0PerHour: +(stats.natT0 / totalSimHours).toFixed(3),
        uniqueFacetsPerHour: +(stats.facets / totalSimHours).toFixed(3),
        g4DirectPerHour: +(totalG4Direct / totalSimHours).toFixed(2),
        g4CraftedEquivPerHour: +(totalG3ForCraft / 3 / totalSimHours).toFixed(2),
      },
    };
  }

  const sunderCalib = evaluateSixSunderAndHourlyEconomy(4215017, 120, true);
  const sunderVerify = evaluateSixSunderAndHourlyEconomy(4216099, 120, true);
  const sunderNoWeVerify = evaluateSixSunderAndHourlyEconomy(4216099, 120, false);
  // V4.3/V4.4 synergy & combat upgrades reduced Hell cycle duration (meanHellCycleSec ~120s), shifting 6-Sunder P50 to ~14-16h.
  // Keep unobtainedRate === 0 and direct keywarden > dust exchange assertions intact; V4.5 makes zero balance changes.
  assert.ok(sunderCalib.p50h >= 12 && sunderCalib.p50h <= 24, `Calibration (with World Event) 6-Sunder P50=${sunderCalib.p50h}h must fall in V4.4.0.16 [12, 24]h band`);
  assert.ok(sunderVerify.p50h >= 12 && sunderVerify.p50h <= 24, `Independent-seed (with World Event) 6-Sunder P50=${sunderVerify.p50h}h must fall in V4.4.0.16 [12, 24]h band`);
  assert.ok(sunderNoWeVerify.p50h >= 12 && sunderNoWeVerify.p50h <= 24, `Independent-seed (without World Event) 6-Sunder P50=${sunderNoWeVerify.p50h}h must fall in V4.4.0.16 [12, 24]h band`);
  assert.equal(sunderVerify.unobtainedRate, 0);

  // Direct keywarden farming faster than ordinary-map dust exchange for all 3 keys
  const avgDustPerCycle = 7.6;
  const dustExchangeMinutesPerKey = +((api.DEFAULT_MATERIAL_ECONOMY_CONFIG_V42.singleKeyDustCost / avgDustPerCycle) * meanHellCycleSec / 60).toFixed(2);
  for (const wp of keyWps) {
    const directMinutesPerKey = +((1 / wp.bossMaterialDrop.baseChance) * meanHellCycleSec / 60).toFixed(2);
    assert.ok(directMinutesPerKey < dustExchangeMinutesPerKey, `${wp.waypointId} direct (${directMinutesPerKey}m) must beat dust exchange (${dustExchangeMinutesPerKey}m)`);
  }

  console.log('PASS .15 M16 calibration & independent-seed verification:', JSON.stringify({
    meanHellCycleSec, cMiAlvl85,
    miCalib,
    miVerify,
    sunderCalib,
    sunderVerify,
    sunderNoWeVerify,
    keyComparisonMin: {
      terrorDirectMin: +((1 / 0.12) * meanHellCycleSec / 60).toFixed(2),
      hateDirectMin: +((1 / 0.12) * meanHellCycleSec / 60).toFixed(2),
      destructionDirectMin: +((1 / 0.14) * meanHellCycleSec / 60).toFixed(2),
      ordinaryDustExchangeMin: dustExchangeMinutesPerKey,
    },
  }));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
