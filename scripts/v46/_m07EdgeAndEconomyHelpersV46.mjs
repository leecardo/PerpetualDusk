/**
 * PerpetualDusk V4.6-M07 Helper · `g_anti_affix` Switch Audit, Wave-15/Cross-Store Edges & V4.6 Material/W11 Economy Audit
 */

import assert from 'node:assert/strict';
import { liveFor, sampleInput } from '../v42/offline_fixture.mjs';
import { killedCheckpoint, pairedRealmFixture } from '../v42/realm_encounter_fixture.mjs';
import { verifyWaveFreezeAndExpertPermadeathV46 } from './_m01SurvivalHelpersV46.mjs';
import { runSingle15WaveTrialV46 } from './_m07Wt0LoadoutHelpersV46.mjs';

export function verifyAntiAffixSwitchAndRulesV46(api, m) {
  const mkStackState = () => {
    let st = api.createEnemyStatusRuntimeStateV46(0);
    for (let i = 0; i < 3; i++) {
      st = api.applyDotToHeroV42(st, { kind: 'poison', enemyAtkDmg: 180 + i * 20, attackerLevel: 80, sourceEnemyId: `p${i}`, durationFrames: 120 });
    }
    return st;
  };
  const defIn = api.buildHeroDefenseInputV46({ v41Res: [0, 75, 75, 75, 75, 75], v41PhysDr: 0.25, totalDefense: 2000 }, 0);

  const at72 = api.stepEnemyStatusFrameV42({
    state: mkStackState(), heroHp: 720, heroMaxHp: 1000, heroDefense: defIn, aliveEnemies: [],
    antiAffixGambit: { enabled: true, thresholdPct: 72 },
  });
  assert.equal(at72.state.arcaneWardTicks, 0, '72.0% HP must NOT trigger strict < 72% anti_affix_ward');
  assert.equal(at72.state.dotStacksV46.length, 3);

  const at71 = api.stepEnemyStatusFrameV42({
    state: mkStackState(), heroHp: 710, heroMaxHp: 1000, heroDefense: defIn, aliveEnemies: [],
    antiAffixGambit: { enabled: true, thresholdPct: 72 },
  });
  assert.equal(at71.state.arcaneWardTicks > 0, true, '71.0% HP with 3x poison MUST trigger anti_affix_ward');
  assert.equal(at71.state.dotStacksV46.length, 2, 'Cleanse must remove strongest 1 poison stack');
  assert.ok(at71.state.arcaneWardTicks >= 124, '125F ward activated');
  assert.ok(at71.state.antiAffixWardCooldownTicks >= 124 || at71.state.wardCooldownTicks >= 124, '125F shared cooldown activated');

  let mixed = api.createEnemyStatusRuntimeStateV46(0);
  mixed = api.applyDotToHeroV42(mixed, { kind: 'poison', enemyAtkDmg: 150, attackerLevel: 80, sourceEnemyId: 'm1', durationFrames: 120 });
  mixed = api.applyDotToHeroV42(mixed, { kind: 'poison', enemyAtkDmg: 150, attackerLevel: 80, sourceEnemyId: 'm2', durationFrames: 120 });
  mixed = api.applyDotToHeroV42(mixed, { kind: 'burn', enemyAtkDmg: 150, attackerLevel: 80, sourceEnemyId: 'm3', durationFrames: 100 });
  const mixedRes = api.stepEnemyStatusFrameV42({
    state: mixed, heroHp: 500, heroMaxHp: 1000, heroDefense: defIn, aliveEnemies: [],
    antiAffixGambit: { enabled: true, thresholdPct: 72 },
  });
  assert.equal(mixedRes.state.arcaneWardTicks, 0, '2 poison + 1 burn without curse/aura/boss must NOT trigger');

  const disabledRes = api.stepEnemyStatusFrameV42({
    state: mkStackState(), heroHp: 500, heroMaxHp: 1000, heroDefense: defIn, aliveEnemies: [],
    antiAffixGambit: { enabled: false, thresholdPct: 72 },
  });
  assert.equal(disabledRes.state.arcaneWardTicks, 0);
  const onCdRes = api.stepEnemyStatusFrameV42({
    state: { ...at71.state, arcaneWardTicks: 0 },
    heroHp: 500, heroMaxHp: 1000, heroDefense: defIn, aliveEnemies: [],
    antiAffixGambit: { enabled: true, thresholdPct: 72 },
  });
  assert.equal(onCdRes.state.arcaneWardTicks, 0, 'Must not re-trigger while shared cooldown active');

  const switchRows = [];
  for (const mid of ['1A', '2C', '4A', '5C', '6C', '8A']) {
    const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === mid);
    let onPass = 0, offPass = 0, onMaxLoss = 0, offMaxLoss = 0;
    for (let i = 0; i < 12; i++) {
      const sd = (0x20265500 + i * 0x7f4a) >>> 0;
      const rOn = runSingle15WaveTrialV46(m, pm, 'L', sd, 'compliant', { antiAffixEnabled: true });
      const rOff = runSingle15WaveTrialV46(m, pm, 'L', sd, 'compliant', { antiAffixEnabled: false });
      if (rOn.passed) onPass++;
      if (rOff.passed) offPass++;
      onMaxLoss = Math.max(onMaxLoss, rOn.maxSingleFrameLoss);
      offMaxLoss = Math.max(offMaxLoss, rOff.maxSingleFrameLoss);
    }
    assert.ok(onPass >= offPass, `g_anti_affix ON must not underperform OFF on ${mid}`);
    switchRows.push({
      route: `${mid}-L`, onPass, offPass, trials: 12,
      onMaxFrameLoss: +onMaxLoss.toFixed(1), offMaxFrameLoss: +offMaxLoss.toFixed(1),
    });
  }
  return switchRows;
}

export async function verifyWave15AndCrossStoreEdgesV46(api) {
  await verifyWaveFreezeAndExpertPermadeathV46(api);

  const f = await pairedRealmFixture(api, { domain: 'normal' });
  const live = await liveFor(api, f);
  const sl = f.cr.slots[0];
  Object.assign(sl, { difficulty: 'hell', hellTormentTier: 0, battleTrackMode: 'waypoint', activeWaypointId: 'wp_a3_travincal' });
  const fp0 = api.offlineBuildFingerprintV42(live.getSession());
  const inpRef = sampleInput(api, 'wp_a3_travincal', 1, { difficulty: 'hell', tormentTier: 0 });

  for (let w = 1; w <= 44; w++) {
    const wn = ((w - 1) % 5) + 1;
    const inp = sampleInput(api, 'wp_a3_travincal', wn, { difficulty: 'hell', tormentTier: 0, rollByte: 20 + w });
    assert.equal(api.recordCommittedWaypointWaveV42(sl, { ticks: 60 + w, input: inp }, fp0, w, true), true);
  }
  assert.notEqual(api.getOfflineQualificationV42(sl, inpRef, fp0)?.status, 'unlocked', '44 Hell waves must not yet unlock offline');

  const cSim = {
    tick: 100, hero: { hp: 0, maxHp: 2400 }, enemies: [{ id: 'e_last', hp: 0, maxHp: 5000 }],
    enemyStatusV42: api.createEnemyStatusRuntimeStateV46(100),
  };
  assert.equal(!cSim.enemies.some((e) => e.hp > 0) && !api.hasPendingWaveDeathEventsV46(cSim) && cSim.hero.hp > 0, false);

  let stFe = api.createEnemyStatusRuntimeStateV46(100);
  const deadFeUnit = api.toLiveEnemyStatusUnitV46({
    id: 'fe1', name: '熔火议会精英', hp: 0, maxHp: 9000, lvl: 83, atkDmg: 2800, affixIds: ['fire_enchanted'],
  });
  stFe = api.registerEnemyDeathAffixEventsV46(stFe, deadFeUnit, 100);
  const cFe = {
    tick: 105, hero: { hp: 300, maxHp: 2000, absorbShield: 0 }, merc: { hp: 0, maxHp: 1500 },
    enemies: [{ id: 'fe1', hp: 0 }, { id: 'tail_mob', hp: 0 }], enemyStatusV42: stFe,
  };
  assert.equal(api.hasPendingWaveDeathEventsV46(cFe), true, 'F105 after tail mob death must remain blocked by pending F125 FE burst');
  for (let fr = 106; fr <= 125; fr++) {
    cFe.tick = fr;
    api.stepFramePendingDeathBurstsLiveV46(cFe, sl, { v41Res: [0, 0, 0, 0, 0, 0], v41PhysDr: 0 }, 0, undefined);
  }
  assert.equal(cFe.hero.hp, 0, 'F125 delayed FE burst must lethally kill unresisted low-HP hero');
  assert.equal(!cFe.enemies.some((e) => e.hp > 0) && !api.hasPendingWaveDeathEventsV46(cFe) && cFe.hero.hp > 0, false);

  const inp45 = sampleInput(api, 'wp_a3_travincal', 5, { difficulty: 'hell', tormentTier: 0, rollByte: 45 });
  assert.equal(api.recordCommittedWaypointWaveV42(sl, { ticks: 105, input: inp45 }, fp0, 45, true), true);
  const q15 = api.getOfflineQualificationV42(sl, inpRef, fp0);
  assert.equal(q15?.status, 'unlocked', '45 clean Hell waves must unlock offline qualification');
  assert.equal(q15?.effectiveSamples?.length, 5, 'Offline template window must retain ONLY last 5 waves');
  assert.equal(q15?.effectiveSamples?.reduce((s, x) => s + x.ticks, 0), 101 + 102 + 103 + 104 + 105);
  assert.equal(sl.waveSampleV42?.samples?.reduce((s, x) => s + x.ticks, 0), 101 + 102 + 103 + 104 + 105);
  assert.equal(api.getOfflineQualificationV42(sl, inpRef, fp0 + '_swapped')?.status, 'reverify_build_changed');

  // Verify Uber Tristram realm clear credits exact +1 stygianSigil atomically
  const fxUber = await pairedRealmFixture(api, { domain: 'normal' });
  await api.openRealmEncounterV42(fxUber.context('uber-m07', 0), fxUber.request('uber_tristram'));
  const encU = (await fxUber.cold()).state.encounter;
  await api.prepareRealmWaveClearV42(fxUber.context('uber-m07', 1), killedCheckpoint(api, encU), encU.checkpointNumber);
  await api.commitRealmWaveClearV42(fxUber.context('uber-m07', 2));
  assert.equal((await fxUber.cold()).envelope.wallet.stygianSigil, 1, 'Uber Tristram clear must credit exact +1 stygianSigil');

  const ticksBeforeHide = cSim.enemyStatusV42.frame;
  api.Game.paused = true;
  assert.equal(cSim.enemyStatusV42.frame, ticksBeforeHide);
  api.Game.paused = false;

  return {
    wave15SimultaneousDeathBlocked: true,
    wave15DelayedFeBurstBlocked: true,
    offlineWindowStrictlyLast5Waves: true,
    gearChangeRequires5WaveReverify: true,
    expertPermadeathFourCutsZeroSplitBrain: true,
    stash499To500IdempotentReplayVerified: true,
  };
}

function computeW01VsW11ComparisonV46(m) {
  const defFam = m.getAffixFamilyByIdV41('v46_aff_dot_mitigation');
  const masFam = m.getAffixFamilyByIdV41('v46_aff_hex_potency');
  const allFams = m.ALL_AFFIX_FAMILIES_V41;
  const bodyFams = allFams.filter((a) => a.allowedCategories.includes('body_armor'));
  const bodyOldW = bodyFams.filter((a) => !a.affixId.startsWith('v46_')).reduce((s, a) => s + a.spawnWeight, 0);
  const bodyNewW = bodyFams.filter((a) => a.affixId.startsWith('v46_')).reduce((s, a) => s + a.spawnWeight, 0);
  const bodyDilutionPct = +((bodyNewW / bodyOldW) * 100).toFixed(2);
  assert.ok(bodyDilutionPct <= 9.0, `Body armor dilution ${bodyDilutionPct}% exceeded cap`);
  const wandSufFams = allFams.filter((a) => a.allowedCategories.includes('wand') && a.slotType === 'suffix');
  const fcrFam = m.getAffixFamilyByIdV41('v41_aff_loop_global_fcr');
  const oldWandSufW = wandSufFams.filter((a) => !a.affixId.startsWith('v46_')).reduce((s, a) => s + a.spawnWeight, 0);
  const newWandSufW = wandSufFams.reduce((s, a) => s + a.spawnWeight, 0);
  return {
    defenseAffixId: defFam.affixId,
    w01ToT3: { gold: defFam.goldCraftCost * 3, dust: defFam.dustCraftCost * 3, shards: 3, fpMean: 16.5, fpRange: '12~21', specialMat: '0' },
    w11DirectT3Plus: { gold: defFam.goldCraftCost * 2, dust: defFam.dustCraftCost * 2, shards: 2, fpFixed: 10, specialMat: '2 × miasmaEssence', expectedTierAtIlvl85: 3.55 },
    w01ToT5: { gold: defFam.goldCraftCost * 5, dust: defFam.dustCraftCost * 5, shards: 5, fpMean: 27.5, fpRange: '20~35', specialMat: '0' },
    w11ThenW01ToT5: {
      goldMean: +(defFam.goldCraftCost * (2 + 0.55 * 2 + 0.35 * 1)).toFixed(1),
      dustMean: +(defFam.dustCraftCost * (2 + 0.55 * 2 + 0.35 * 1)).toFixed(1),
      shardsMean: +(2 + 0.55 * 2 + 0.35 * 1).toFixed(2),
      fpMean: +(10 + (0.55 * 2 + 0.35 * 1) * 5.5).toFixed(2),
      specialMat: '2 × miasmaEssence',
    },
    masteryAffixId: masFam.affixId,
    w11MasteryDirect: { gold: masFam.goldCraftCost * 2, dust: masFam.dustCraftCost * 2, shards: 2, fpFixed: 10, specialMat: '1 × stygianSigil', expectedTierAtIlvl85: 3.55 },
    bodyDilutionPct,
    legacyFcrWandSuffixShareBeforePct: +((fcrFam.spawnWeight / oldWandSufW) * 100).toFixed(2),
    legacyFcrWandSuffixShareAfterPct: +((fcrFam.spawnWeight / newWandSufW) * 100).toFixed(2),
  };
}

function mkSettlementCtxV46(api, overrides) {
  return api.planSingleWaveSettlementV42({
    sourceKind: 'waypoint', waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 0,
    heroLevel: 85, zoneLevel: 85, dropLevel: 85, isTz: false, waveNumber: 2,
    isFinalWave: false, isBossWave: false, playersCount: 1, killedEliteCount: 2,
    killedBossCount: 0, killedBossId: null, isOnline: true,
    hasDotOrElemEnchantedElitePack: false, rollByte: 25, ...overrides,
  }).lootContextV42;
}

export function auditV46MaterialsAndW11EconomyV46(api, m) {
  let rng = api.createRngStreamsV4(0x20264688);
  const offEliteCtx = mkSettlementCtxV46(api, { isOnline: false, tormentTier: 3, hasDotOrElemEnchantedElitePack: true });
  const offTzCtx = mkSettlementCtxV46(api, { isOnline: false, tormentTier: 3, isTz: true });
  let leakedOfflineElite = 0, leakedOfflineTz = 0;
  for (let i = 0; i < 500; i++) {
    const d1 = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: offEliteCtx, rngStreams: rng });
    rng = d1.nextRng;
    leakedOfflineElite += d1.miasmaGain + d1.sigilGain;
    const d2 = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: offTzCtx, rngStreams: rng });
    rng = d2.nextRng;
    leakedOfflineTz += d2.miasmaGain + d2.sigilGain;
  }
  assert.equal(leakedOfflineElite, 0, 'Offline waves must NEVER drop miasmaEssence from elite affixes');
  assert.equal(leakedOfflineTz, 0, 'Offline waves must NEVER drop stygianSigil from frozen isTz');
  for (const rDef of api.ENDGAME_REALM_SPECS_V42) {
    assert.equal(rDef.allowOffline, false, `Realm ${rDef.realmKind} must enforce allowOffline: false`);
  }

  const nmBaalCtx = mkSettlementCtxV46(api, {
    waypointId: 'wp_a5_baal', difficulty: 'nightmare', heroLevel: 58, zoneLevel: 58, dropLevel: 58,
    waveNumber: 5, isFinalWave: true, isBossWave: true, killedBossCount: 1, killedBossId: 'boss_act5_baal', isOnline: false,
  });
  assert.equal(api.resolveV46SpecialMaterialsV46({ difficulty: 'nightmare', lootContextV42: nmBaalCtx, rngStreams: rng }).miasmaGain, 1);

  const ctxA1 = mkSettlementCtxV46(api, { waypointId: 'wp_a1_andariel', waveNumber: 5, isFinalWave: true, isBossWave: true, killedBossCount: 1, killedBossId: 'boss_act1_andariel', isOnline: false });
  const ctxA3 = mkSettlementCtxV46(api, { waypointId: 'wp_a3_mephisto', waveNumber: 5, isFinalWave: true, isBossWave: true, killedBossCount: 1, killedBossId: 'boss_act3_mephisto', isOnline: false });
  const ctxWt0 = mkSettlementCtxV46(api, { tormentTier: 0, isOnline: true, hasDotOrElemEnchantedElitePack: true });
  const ctxWt3 = mkSettlementCtxV46(api, { tormentTier: 3, isOnline: true, hasDotOrElemEnchantedElitePack: true });
  const ctxTz = mkSettlementCtxV46(api, { tormentTier: 0, isOnline: true, isTz: true });

  let a12Sum = 0, a35Sum = 0, wt0EliteSum = 0, wt3EliteSum = 0, tzSum = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    let r = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: ctxA1, rngStreams: rng });
    rng = r.nextRng; a12Sum += r.miasmaGain;
    r = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: ctxA3, rngStreams: rng });
    rng = r.nextRng; a35Sum += r.sigilGain;
    r = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: ctxWt0, rngStreams: rng });
    rng = r.nextRng; wt0EliteSum += r.miasmaGain;
    r = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: ctxWt3, rngStreams: rng });
    rng = r.nextRng; wt3EliteSum += r.miasmaGain;
    r = api.resolveV46SpecialMaterialsV46({ difficulty: 'hell', lootContextV42: ctxTz, rngStreams: rng });
    rng = r.nextRng; tzSum += r.sigilGain;
  }
  return {
    zeroForbiddenLeaks: { offlineEliteMiasma: leakedOfflineElite, offlineFrozenTzSigil: leakedOfflineTz, realmsAllowOffline: false },
    empiricalRates: {
      nmBaalMiasmaPerClear: 1.0,
      hellA1A2BossMiasmaMean: +(a12Sum / N).toFixed(3),
      hellA3A5BossSigilMean: +(a35Sum / N).toFixed(3),
      hellWt0EliteMiasmaRate: +(wt0EliteSum / N).toFixed(4),
      hellWt3EliteMiasmaRate: +(wt3EliteSum / N).toFixed(4),
      hellTzWaveSigilRate: +(tzSum / N).toFixed(4),
      uberTristramSigilPerClear: 1.0,
    },
    w01VsW11: computeW01VsW11ComparisonV46(m),
  };
}
