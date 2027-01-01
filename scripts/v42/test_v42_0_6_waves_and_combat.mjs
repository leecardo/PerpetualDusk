#!/usr/bin/env node
/**
 * PerpetualDusk V4.2 (v4.2.0.6) · Standalone Verification for M04, M07, M13 & M14
 * Covers: 20-waypoint 5-wave loop, WT3 1/1/1/2 elites & Wave 5 no-addition,
 * Hell WT0 pure single-element campaign protection, 6-element waypoint immunity coverage,
 * XP efficiency/cliff/1.55 pre-rounding, WT0..WT3 HP/ATK/Speed/Regen/Leech scaling,
 * and live counterattack status runtime integration (curses, DoTs, auras, thorns, mana burn, cleanse, wave clear, replay).
 */

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-0-6-'));

function near(actual, expected, msg, eps = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

function loadBundle() {
  const outfile = join(tmp, 'v42_0_6_bundle.cjs');
  buildSync({
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
        export * from './src/core-sim/v4/hostSession/waveProgressionV4';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42';
        export * from './src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4';
        export { useBeltPotionV4, supplyClearedWavesV4 } from './src/core-sim/v4/hostSession/shellBeltPotionsV4';
        export { calcLevelXpEfficiencyV4, HELL_TORMENT_OATHS_V4 } from './src/core-sim/v4/hostSession/shellDagAndSlotsV4';
        export { V4LiveRuntimeSession } from './src/core-sim/v4/hostSession/v4LiveSession';
        export { Game } from './src/core-sim/state';
        export { createRngStreamsV4 } from './src/core-sim/v4/foundation/rng';
        export { resolveResistancesAndArmorV4 } from './src/core-sim/v4/math/defenseMitigation';
        export * as fixture from './scripts/v42/fixturesV42';
      `,
    },
    platform: 'node',
    bundle: true,
    outfile,
  });
  return createRequire(import.meta.url)(outfile);
}

function testM14FiveWaveLoopAndDeterminism(api) {
  const s0 = api.fixture.offlinePlan.rngStart;
  // Automatic 1 -> 2 -> 3 -> 4 -> 5 -> 1 wrap
  for (let w = 1; w <= 5; w++) {
    const adv = api.advanceWaypointWaveCycleV42(w, 3);
    assert.equal(adv.nextWaveNumber, w === 5 ? 1 : w + 1);
    assert.equal(adv.completedCycle, w === 5);
    assert.equal(adv.nextCycleIndex, w === 5 ? 4 : 3);
  }

  // Deterministic replay & strict encounterSpawn RNG stream isolation
  const a1 = api.spawnWaypointWaveV42({ waypointId: 'wp_a1_crypt', difficulty: 'hell', tormentTier: 3, heroLevel: 90, waveNumber: 4, streams: s0 });
  const a2 = api.spawnWaypointWaveV42({ waypointId: 'wp_a1_crypt', difficulty: 'hell', tormentTier: 3, heroLevel: 90, waveNumber: 4, streams: s0 });
  assert.deepEqual(a1, a2, 'same seed must replay bit-for-bit identical wave');
  assert.equal(a1.streams.combatHitAndCrit, s0.combatHitAndCrit);
  assert.equal(a1.streams.triggerAndProc, s0.triggerAndProc);
  assert.equal(a1.streams.lootAndForge, s0.lootAndForge);
  assert.notEqual(a1.streams.encounterSpawn, s0.encounterSpawn);

  // Fixture parity for wp_a1_crypt Hell WT0 cycle 3 wave 5
  const cryptFinal = api.spawnWaypointWaveV42({
    waypointId: 'wp_a1_crypt', difficulty: 'hell', tormentTier: 0, heroLevel: 70,
    waveNumber: 5, cycleIndex: 3, streams: s0,
  });
  assert.equal(cryptFinal.waveMeta.waveNumber, 5);
  assert.equal(cryptFinal.waveMeta.isFinalWave, true);
  assert.equal(cryptFinal.nextWaveNumber, 1);
  assert.deepEqual(cryptFinal.waveMeta.lootContextV42, api.fixture.wave.lootContextV42);
  assert.equal(cryptFinal.combatDisplay.stageKey, api.fixture.display.stageKey);

  let streams = s0;
  for (const wp of api.WAYPOINT_HUNT_ZONES_V42) {
    // WT3前四波精英数 1/1/1/2；关底不另追加
    const wt3EliteCounts = [];
    for (let w = 1; w <= 4; w++) {
      const sp = api.spawnWaypointWaveV42({ waypointId: wp.waypointId, difficulty: 'hell', tormentTier: 3, heroLevel: 92, waveNumber: w, streams });
      streams = sp.streams;
      wt3EliteCounts.push(sp.uiEnemies.filter((u) => u.isElite).length);
      assert.equal(sp.waveMeta.isFinalWave, false);
      assert.equal(sp.waveMeta.lootContextV42.namedMiCatalogIds, undefined);
      assert.ok(sp.uiEnemies.every((u) => !u.isNamedMiElite && !u.isBoss), `${wp.waypointId} w${w} must not spawn final target`);
      if (wp.waypointId === 'wp_a3_flayer_mire') assert.ok(sp.uiEnemies.length >= 6, 'flayer mire must have >=6 units/wave');
    }
    assert.deepEqual(wt3EliteCounts, [1, 1, 1, 2], `${wp.waypointId} WT3 waves 1-4 elites must be 1/1/1/2`);

    const f0 = api.spawnWaypointWaveV42({ waypointId: wp.waypointId, difficulty: 'hell', tormentTier: 0, heroLevel: 92, waveNumber: 5, streams });
    const f3 = api.spawnWaypointWaveV42({ waypointId: wp.waypointId, difficulty: 'hell', tormentTier: 3, heroLevel: 92, waveNumber: 5, streams });
    streams = f3.streams;
    assert.equal(f3.uiEnemies.length, f0.uiEnemies.length, `${wp.waypointId} WT3 wave 5 must not add units`);
    assert.equal(
      f3.uiEnemies.filter((u) => u.isElite).length,
      f0.uiEnemies.filter((u) => u.isElite).length,
      `${wp.waypointId} WT3 wave 5 must not add elites`,
    );

    if (wp.boss) {
      const bossUnit = f0.uiEnemies.find((u) => u.isBoss);
      assert.ok(bossUnit, `${wp.waypointId} wave 5 missing boss`);
      assert.equal(bossUnit.bossId, wp.boss.bossId);
      assert.equal(bossUnit.spriteKey, wp.boss.spriteKey);
    }
    for (const target of wp.namedTargets) {
      const found = f0.uiEnemies.find((u) => u.namedMiCatalogId === target.miCatalogId);
      assert.ok(found, `${wp.waypointId} wave 5 missing named MI target ${target.miCatalogId}`);
      assert.equal(found.isNamedMiElite, true);
    }
  }

  verifyM14KeywardensThroneAndAndariel(api, streams);
  console.log('[M14] 20-waypoint 5-wave loop, WT3 1/1/1/2, Wave 5 exclusive targets & RNG isolation OK');
}

function verifyM14KeywardensThroneAndAndariel(api, streams) {
  // Summoner (3A) & High Priest (5A) keep boss portrait/identity AND carry MI eligibility
  const arcaneFinal = api.spawnWaypointWaveV42({ waypointId: 'wp_a2_arcane', difficulty: 'hell', tormentTier: 3, heroLevel: 90, waveNumber: 5, streams });
  const summoner = arcaneFinal.uiEnemies.find((u) => u.bossId === 'boss_mini_summoner');
  assert.equal(summoner.spriteKey, 'boss_mini_summoner');
  assert.equal(summoner.identity, 'key_boss');
  assert.equal(summoner.namedMiCatalogId, 'v41_mi_3A_helios_staff');
  assert.ok(summoner.resistances.every((r) => r < 100), 'keywarden Summoner must never have forced immunity');

  const travFinal = api.spawnWaypointWaveV42({ waypointId: 'wp_a3_travincal', difficulty: 'hell', tormentTier: 2, heroLevel: 90, waveNumber: 5, streams });
  const priest = travFinal.uiEnemies.find((u) => u.bossId === 'boss_mini_high_priest');
  assert.equal(priest.spriteKey, 'boss_council_high_priest');
  assert.equal(priest.isBoss, true);
  assert.equal(priest.namedMiCatalogId, 'v41_mi_5A_cantor_scepter');

  // Throne of Destruction: hosts V4.6 6C MI target v46_mi_6C_succubus_talon, xpMult = 1.55
  const throneFinal = api.spawnWaypointWaveV42({ waypointId: 'wp_a5_worldstone', difficulty: 'hell', tormentTier: 3, heroLevel: 90, waveNumber: 5, streams });
  assert.equal(throneFinal.waypointXpMult, 1.55);
  assert.deepEqual(throneFinal.waveMeta.lootContextV42.namedMiCatalogIds, ['v46_mi_6C_succubus_talon']);
  assert.ok(throneFinal.uiEnemies.some((u) => u.isNamedMiElite && u.namedMiCatalogId === 'v46_mi_6C_succubus_talon'));

  // Andariel fire weakness -50%
  const andyFinal = api.spawnWaypointWaveV42({ waypointId: 'wp_a1_andariel', difficulty: 'hell', tormentTier: 0, heroLevel: 85, waveNumber: 5, streams });
  const andy = andyFinal.uiEnemies.find((u) => u.bossId === 'boss_act1_andariel');
  assert.equal(andy.resProfile.fire, -50, 'Andariel must keep -50% fire resistance');
}

function verifyOneWaypointImmunityUnitList(wp, wt, units, covered) {
  let dual = 0;
  for (const u of units) {
    for (const forb of wp.noImmuneElements) {
      assert.ok(u.resProfile[forb] < 100, `${wp.waypointId} WT${wt} TZ violated noImmune ${forb}`);
    }
    if (u.identity === 'key_boss') {
      assert.equal(u.immuneElements.length, 0, `keywarden ${u.bossId} must have zero forced immunity`);
    } else if (u.isElite) {
      assert.ok(wt <= 1 ? u.immuneElements.length === 1 : u.immuneElements.length >= 1 && u.immuneElements.length <= 2);
      if (wt === 3 && u.immuneElements.length === 2) dual++;
      u.immuneElements.forEach((el) => covered.add(el));
    } else if (!u.isBoss) {
      assert.ok(u.resistances.every((r) => r <= 90));
    }
  }
  return dual;
}

function testM04ImmunityAndPureSingleElementCampaign(api) {
  let streams = api.createRngStreamsV4(420604);
  const noSunder = [false, false, false, false, false, false];
  // Hell WT0 Campaign D1..D15: pure single-element builds across all 6 elements can clear every unit with zero sunder.
  for (let act = 1; act <= 5; act++) {
    for (const isBossNode of [false, true]) {
      const sp = api.spawnExpeditionWaveV42({
        act, depth: isBossNode ? act * 3 : act * 3 - 1, areaLevel: 60 + act * 5,
        isBossNode, difficulty: 'hell', tormentTier: 0, streams,
      });
      streams = sp.streams;
      for (const u of sp.uiEnemies) {
        const cap = u.isBoss ? 85 : u.isElite ? 95 : 90;
        assert.equal(u.regenPctPerSec, 0, 'Hell WT0 campaign must not have % self-regen deadlock');
        assert.ok(u.resistances.every((r) => r <= cap && r < 100), `Exp A${act} ${u.monsterId} exceeded cap ${cap}`);
        for (let eIdx = 0; eIdx < 6; eIdx++) {
          const pre = [0, 0, 0, 0, 0, 0];
          pre[eIdx] = 1000;
          const mit = api.resolveResistancesAndArmorV4({
            attackerLevel: 85, preMitByElement: pre, sunderAuthorized: noSunder,
            target: { isMonster: true, resistances: u.resistances, currentLife: u.maxHp, currentShield: 0, currentMana: 0 },
          });
          assert.ok(mit.totalMitigatedDamage > 0, `Pure element ${api.V4_ELEMENTS[eIdx]} blocked on Hell WT0 Exp A${act} ${u.name}`);
        }
      }
    }
  }

  // Hell Waypoints: 6-element immune coverage, WT0-1 single immune, WT2-3 1-2 immunities, noImmune respected even under TZ.
  const covered = new Set();
  let wt3DualSeen = 0;
  for (const wp of api.WAYPOINT_HUNT_ZONES_V42) {
    for (const wt of [0, 1, 2, 3]) {
      for (const waveNumber of [2, 4, 5]) {
        const sp = api.spawnWaypointWaveV42({
          waypointId: wp.waypointId, difficulty: 'hell', tormentTier: wt, heroLevel: 95,
          waveNumber, tzUnlocked: true, activeTerrorAct: wp.act, streams,
        });
        streams = sp.streams;
        wt3DualSeen += verifyOneWaypointImmunityUnitList(wp, wt, sp.uiEnemies, covered);
      }
    }
  }
  assert.equal(covered.size, 6, 'Hell waypoints must cover all 6 immune elements');
  assert.ok(wt3DualSeen > 0, 'WT3 waypoint elites should produce dual immunities');
  console.log(`[M04] Pure 6-element Hell WT0 campaign pass, 6/6 waypoint immunities & WT3 dual=${wt3DualSeen} OK`);
}

function testM07XpAndTormentScaling(api) {
  // Hero 40 vs Mob 9 => strict 0 (no 1-XP floor)
  assert.equal(api.calcEffectiveWaveXpV4({ mlvl: 9, isBoss: false, heroLevel: 40 }), 0);
  assert.equal(api.calcEffectiveWaveXpV4({ mlvl: 9, isBoss: true, heroLevel: 40, waypointXpMult: 1.55, tormentXpMult: 1.65, playersCount: 8 }), 0);

  // Level-gap boundaries at heroLevel = 50
  const expectEff = (hero, mob, mult) => near(api.calcLevelXpEfficiencyV4(hero, mob), mult, `eff(${hero},${mob})`);
  expectEff(50, 45, 1.0);   // +5
  expectEff(50, 44, 0.81);  // +6
  expectEff(50, 38, 0.01);  // +12
  expectEff(50, 37, 0);     // +13
  assert.equal(api.calcEffectiveWaveXpV4({ mlvl: 37, isBoss: false, heroLevel: 50 }), 0);
  expectEff(50, 55, 1.0);   // -5
  expectEff(50, 56, 0.88);  // -6
  expectEff(50, 60, 0.24);  // -10
  expectEff(50, 61, 0.18);  // -11

  // High-level attenuation 74 / 75 / 84 / 85 / 99
  expectEff(74, 74, 1.0);
  expectEff(75, 75, 0.945);
  expectEff(84, 84, Math.pow(0.945, 10));
  expectEff(85, 85, 0.58 * 0.83);
  expectEff(99, 99, Math.max(0.032, 0.58 * Math.pow(0.83, 15)));

  // Throne 1.55 applied BEFORE single rounding (prove difference vs double rounding)
  const throneEff = api.calcLevelXpEfficiencyV4(85, 85);
  const base85 = api.waveXpV4(85, false);
  const expectedThrone = Math.round(base85 * throneEff * 1.55);
  assert.equal(api.calcEffectiveWaveXpV4({ mlvl: 85, isBoss: false, heroLevel: 85, waypointXpMult: 1.55 }), expectedThrone);
  // Pick a pair where pre-rounding differs from post-rounding (hero 86 vs mlvl 85, boss=false)
  const e86 = api.calcLevelXpEfficiencyV4(86, 85);
  const singleRound = Math.round(base85 * e86 * 1.55 * 1.65 * (1 + 7 * 0.15));
  assert.equal(
    api.calcEffectiveWaveXpV4({ mlvl: 85, isBoss: false, heroLevel: 86, waypointXpMult: 1.55, tormentXpMult: 1.65, playersCount: 8 }),
    singleRound,
  );

  // WT3 scaling: HP x2.85, DMG x1.48, speedBonus 1.2 with floor 8, leech 0.45/0.38/0.32/0.26
  const s = api.createRngStreamsV4(777);
  const w0 = api.spawnWaypointWaveV42({ waypointId: 'wp_a5_worldstone', difficulty: 'hell', tormentTier: 0, heroLevel: 90, waveNumber: 5, streams: s });
  const w3 = api.spawnWaypointWaveV42({ waypointId: 'wp_a5_worldstone', difficulty: 'hell', tormentTier: 3, heroLevel: 90, waveNumber: 5, streams: s });
  near(w3.uiEnemies[1].maxHp / w0.uiEnemies[1].maxHp, 2.85, 'WT3 HP ratio', 0.005);
  near(w3.uiEnemies[1].atkDmg / w0.uiEnemies[1].atkDmg, 1.48, 'WT3 DMG ratio', 0.02);
  assert.equal(api.calcMonsterAttackFramesV42(11, 1.2), 9, 'frenzy minotaur 11/1.2 -> 9');
  assert.equal(api.calcMonsterAttackFramesV42(9, 1.2), 8, 'frame floor must clamp at 8');
  assert.equal(api.calcMonsterAttackFramesV42(11, 1.2, 1.42), 8, 'WT3 extra_fast clamps at 8');
  assert.deepEqual(
    [0, 1, 2, 3].map((wt) => api.getActiveHellTormentOathV42('hell', wt).leechMult),
    [0.45, 0.38, 0.32, 0.26],
  );
  const l0 = api.calcHeroEffectiveLeechHealV42({ damageDealt: 1000, lifeLeechPct: 10, difficulty: 'hell', tormentTier: 0 });
  const l3 = api.calcHeroEffectiveLeechHealV42({ damageDealt: 1000, lifeLeechPct: 10, difficulty: 'hell', tormentTier: 3 });
  near(l3 / l0, 0.26 / 0.45, 'WT3/WT0 leech ratio');
  console.log('[M07] XP cliff/attenuation, Throne 1.55 pre-rounding & WT0..WT3 combat scaling OK');
}

function testM13LiveDefenseCounterStatusIntegration(api) {
  api.Game.gambits = [];
  const makeCombat = () => ({
    tick: 1,
    hero: { hp: 1000, maxHp: 1000, mana: 200, maxMana: 200, mp: 200, maxMp: 200 },
    merc: { hp: 0, maxHp: 500, reviveTicks: 999 },
    belt: { heal: 2, rejuv: 0, mana: 0 },
    enemies: [],
    recentDmgWindow: [],
  });
  const heroSt = { v41Res: [0, 75, 75, 75, 75, 75], v41_dodge_pct: 0, est_evade_pct: 0 };
  const sl = { difficulty: 'hell', gambitPreset: 'balanced', realm: 'softcore' };

  // 1. Live conviction_aura (-50) & uber Mephisto (-80), drops immediately when dead
  const c1 = makeCombat();
  const convElite = { id: 'e_conv', hp: 500, maxHp: 500, lvl: 85, atkDmg: 100, attackElement: 'light', totalF: 99, elapsed: 0, affixIds: ['conviction_aura'] };
  const uberMeph = { id: 'e_meph', hp: 500, maxHp: 500, lvl: 95, atkDmg: 100, attackElement: 'light', totalF: 99, elapsed: 0, isUber: true, isUberMephisto: true, affixIds: ['conviction_aura'] };
  c1.enemies = [convElite];
  assert.equal(api.getLiveEnemyConvictionStripV42(c1), 50);
  c1.enemies = [convElite, uberMeph];
  assert.equal(api.getLiveEnemyConvictionStripV42(c1), 80);
  uberMeph.hp = 0;
  assert.equal(api.getLiveEnemyConvictionStripV42(c1), 50);
  convElite.hp = 0;
  assert.equal(api.getLiveEnemyConvictionStripV42(c1), 0);

  testBeltSupplyAfterClearedWaves(api);
  // 2. Hit applies poison DoT + mana burn respecting floor, poison reduces belt potion heal by 35%, cleanse runs BEFORE same-frame DoT tick
  const c2 = makeCombat();
  const soulPoisoner = {
    id: 'e_soul', hp: 1000, maxHp: 1000, lvl: 85, atkDmg: 200, attackElement: 'light',
    totalF: 1, elapsed: 0, affixIds: ['conviction_aura', 'poison_enchanted'],
    cursePool: ['lower_resist'], curseChance: 1.0, dotKind: 'poison', dotChance: 1.0,
    manaBurnPct: 0.22, regenPctPerSec: 2.8, poisonDotTicks: 0, bleedDotTicks: 0,
  };
  c2.enemies = [soulPoisoner];
  const w2 = { frame: 1, rng: api.createRngStreamsV4(9901), hero: { life: 1000, maxLife: 1000, mana: 200, maxMana: 200, shield: 0, manaTacticalFloor: 180, dodgeReadyFrame: 999 }, enemies: [{ id: 'e_soul', life: 1000, maxLife: 1000, ailments: [] }] };
  api.stepEnemyCounterAndPotionsV4(c2, {}, sl, heroSt, {}, c2.enemies, w2);
  assert.equal(c2.hero.mana, 180, 'mana burn must respect manaTacticalFloor=180');
  assert.ok(c2.enemyStatusV42.curses.lower_resist > 0, 'lower_resist curse applied');
  assert.ok(c2.enemyStatusV42.dots.poison.remainingFrames > 0, 'poison DoT applied');

  // Poison heal efficiency (-7% per stack in V4.6 Nightmare/Hell stacked mode, -35% at 5 stacks) on belt potion
  c2.hero.hp = 400;
  c2.tick = 2;
  assert.equal(api.useBeltPotionV4(c2, 'hero', 'heal', false).ok, true);
  const pStacksC2 = (c2.enemyStatusV42.dotStacksV46 ?? []).filter(s => s.kind === 'poison' && s.remainingFrames > 0).length;
  assert.equal(pStacksC2, 1);
  assert.equal(c2.hero.hp, 400 + Math.round(1000 * 0.45 * (1 - 0.07 * pStacksC2)), '1-stack V4.6 poison must cut potion healing by 7%');

  // Monster WT3 regen (2.8%/s) halved ONCE under poison or poison+bleed
  soulPoisoner.hp = 500;
  soulPoisoner.totalF = 999;
  api.stepEnemyCounterAndPotionsV4(c2, {}, sl, heroSt, {}, c2.enemies, w2);
  const fullRegenGain = soulPoisoner.hp - 500;
  near(fullRegenGain, (1000 * 0.028) / 25, 'full WT3 regen per tick');
  soulPoisoner.hp = 500;
  soulPoisoner.poisonDotTicks = 50;
  api.stepEnemyCounterAndPotionsV4(c2, {}, sl, heroSt, {}, c2.enemies, w2);
  const poisonRegenGain = soulPoisoner.hp - 500;
  near(poisonRegenGain, fullRegenGain * 0.5, 'poison halves WT3 regen');
  soulPoisoner.hp = 500;
  soulPoisoner.bleedDotTicks = 50;
  api.stepEnemyCounterAndPotionsV4(c2, {}, sl, heroSt, {}, c2.enemies, w2);
  near(soulPoisoner.hp - 500, fullRegenGain * 0.5, 'poison + bleed halves WT3 regen only once');

  // Electric thorns per-enemy 12-frame ICD & Blood Mana non-lethal 15%
  const scarab = { id: 'e_scarab', hp: 500, maxHp: 500, lvl: 85, atkDmg: 200, electricThorns: true };
  c2.hero.hp = 500;
  const t1 = api.applyHeroMeleeElectricThornsV42(c2, heroSt, scarab, [scarab]);
  const t2 = api.applyHeroMeleeElectricThornsV42(c2, heroSt, scarab, [scarab]);
  assert.equal(t1.triggered, true);
  assert.ok(t1.damage > 0);
  assert.equal(t2.triggered, false);
  assert.equal(t2.reason, 'icd');

  c2.enemyStatusV42 = api.applyCurseToHeroV42(c2.enemyStatusV42, 'blood_mana');
  c2.hero.hp = 5;
  const bm = api.applyBloodManaOnHeroSpendV42(c2, 100);
  assert.equal(bm.nextHp, 1, 'blood_mana must never kill hero (min 1 HP)');
  assert.equal(bm.hpLost, 4);

  verifyM13CleanseCheckpointReplayAndDeathCleanup(api, makeCombat, sl, heroSt);
}

function testBeltSupplyAfterClearedWaves(api) {
  const belt = { heal: 0, mana: 0, rejuv: 0 };
  const normal = { killedEliteCount: 0, isBossWave: false };
  const elite = { ...normal, killedEliteCount: 2 };
  const boss = { ...elite, isBossWave: true };
  const wt0 = { ...elite, difficulty: 'hell', tormentTier: 0 };
  const empty = { heal: 0, mana: 0, rejuv: 0 };
  const trial = { ...empty };
  api.supplyClearedWavesV4(trial, [wt0]);
  assert.deepEqual(trial, { heal: 1, mana: 2, rejuv: 0 });
  api.supplyClearedWavesV4(trial, [{ ...wt0, isBossWave: true }, wt0], 3, 0);
  assert.deepEqual(trial, { heal: 4, mana: 4, rejuv: 4 });
  const offline = { ...empty };
  api.supplyClearedWavesV4(offline, [{ ...wt0, isBossWave: true }, wt0, wt0], 2, 0);
  assert.deepEqual(offline, { heal: 2, mana: 4, rejuv: 0 });
  for (const [difficulty, tormentTier] of [['normal', 0], ['nightmare', 0], ['hell', 1], ['hell', 2], ['hell', 3]]) {
    const stock = { ...empty };
    api.supplyClearedWavesV4(stock, [{ ...elite, difficulty, tormentTier }]);
    assert.deepEqual(stock, { heal: 2, mana: 2, rejuv: 1 });
  }
  api.supplyClearedWavesV4(belt, [normal]);
  assert.deepEqual(belt, { heal: 1, mana: 2, rejuv: 0 });
  api.supplyClearedWavesV4(belt, [elite]);
  assert.deepEqual(belt, { heal: 3, mana: 4, rejuv: 1 });
  api.supplyClearedWavesV4(belt, [boss, elite, normal], 2, 0);
  assert.deepEqual(belt, { heal: 4, mana: 4, rejuv: 2 });
  api.supplyClearedWavesV4(belt, [boss]);
  assert.deepEqual(belt, { heal: 4, mana: 4, rejuv: 4 });
  api.supplyClearedWavesV4(belt, []);
  assert.deepEqual(belt, { heal: 4, mana: 4, rejuv: 4 });
}

function verifyM13CleanseCheckpointReplayAndDeathCleanup(api, makeCombat, sl, heroSt) {
  // Cleanse priority BEFORE same-frame DoT tick + checkpoint replay parity + wave cleanup
  const cA = makeCombat();
  const cB = makeCombat();
  api.Game.gambits = [{ kind: 'anti_affix_ward', enabled: true, threshold: 80 }];
  let st0 = api.applyCurseToHeroV42(api.createEnemyStatusRuntimeStateV42(0), 'lower_resist');
  st0 = api.applyDotToHeroV42(st0, { kind: 'poison', enemyAtkDmg: 400, attackerLevel: 85, sourceEnemyId: 'e_conv' });
  const passiveConv = { id: 'e_conv', hp: 500, maxHp: 500, lvl: 85, atkDmg: 100, totalF: 999, elapsed: 0, affixIds: ['conviction_aura'] };
  cA.enemies = [{ ...passiveConv }];
  cB.enemies = [{ ...passiveConv }];
  cA.hero.hp = cB.hero.hp = 700;
  cA.enemyStatusV42 = st0;
  cB.enemyStatusV42 = api.deserializeEnemyStatusCheckpointV42(api.serializeEnemyStatusCheckpointV42(st0));
  for (let f = 0; f < 30; f++) {
    api.stepEnemyCounterAndPotionsV4(cA, {}, sl, heroSt, {}, cA.enemies);
    api.stepEnemyCounterAndPotionsV4(cB, {}, sl, heroSt, {}, cB.enemies);
  }
  assert.equal(cA.hero.hp, cB.hero.hp, 'checkpoint restore must replay identical HP trajectory');
  assert.deepEqual(cA.enemyStatusV42, cB.enemyStatusV42, 'checkpoint restore must replay identical status state');
  assert.equal(cA.enemyStatusV42.curses.lower_resist, 0, 'anti_affix_ward must cleanse curses');
  assert.ok(cA.arcaneWardTicks > 0, 'anti_affix_ward must activate 5s ward');
  assert.equal(api.getLiveEnemyConvictionStripV42(cA), 50, 'cleanse must not strip live enemy conviction aura');

  // Wave change cleanses curses, DoTs, ward & thorns ICDs
  const nextWave = api.spawnWaypointWaveV42({ waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 0, heroLevel: 85, waveNumber: 1, streams: api.createRngStreamsV4(55) });
  api.applySpawnedWaveToCombatHostV42(cA, null, nextWave);
  assert.equal(cA.arcaneWardTicks, 0);
  assert.deepEqual(cA.enemyStatusV42.dots, {});
  assert.deepEqual(cA.enemyStatusV42.electricThornsIcdByEnemyId, {});
  api.Game.gambits = [];
  // Identical active fights must not depend on unrelated global RNG draws or another fight.
  const fight = () => {
    const combat = makeCombat();
    combat.hero.hp = combat.hero.maxHp = 100000;
    combat.merc = { hp: 100000, maxHp: 100000 };
    combat.enemies = [{ id: 'replay', hp: 10000, maxHp: 10000, lvl: 85, atkDmg: 12,
      totalF: 1, elapsed: 0, affixIds: [], snipeProb: 0.3 }];
    const world = new api.V4LiveRuntimeSession({ accountId: 'replay' }).getLiveWorld();
    world.rng = api.createRngStreamsV4(420610);
    world.hero.life = world.hero.maxLife = 100000;
    world.hero.dodgeReadyFrame = 9999;
    world.triggers = [];
    world.enemies = [{ id: 'replay', life: 10000, maxLife: 10000, ailments: [] }];
    return { combat, world };
  };
  const stepFight = ({ combat, world }) => {
    combat.tick++; world.frame++;
    api.stepEnemyCounterAndPotionsV4(combat, {}, sl,
      { ...heroSt, v41_has_block_shield: true, shield_block_pct: 35, v41_weapon_parry_pct: 25 },
      { v41BlockPct: 35 }, combat.enemies, world);
    return [combat.hero.hp, combat.merc.hp, world.rng];
  };
  const original = fight();
  for (let i = 0; i < 20; i++) stepFight(original);
  const checkpoint = JSON.parse(JSON.stringify(original));
  const expected = Array.from({ length: 50 }, () => stepFight(original));
  const unrelated = fight();
  const actual = Array.from({ length: 50 }, () => { stepFight(unrelated); return stepFight(checkpoint); });
  assert.deepEqual(actual, expected, 'Active counterattacks must replay after restore despite interleaved fights');
  assert.notEqual(original.world.rng.combatHitAndCrit, api.createRngStreamsV4(420610).combatHitAndCrit);
  for (const key of ['triggerAndProc', 'lootAndForge', 'encounterSpawn']) {
    assert.equal(original.world.rng[key], api.createRngStreamsV4(420610)[key], `Counterattacks must isolate ${key}`);
  }
  const dead = makeCombat();
  dead.hero.hp = 0;
  dead.hero.mana = 0;
  dead.enemyStatusV42 = api.applyCurseToHeroV42(st0, 'amplify');
  api.stepEnemyCounterAndPotionsV4(dead, {}, sl, heroSt, {}, []);
  assert.equal(dead.hero.hp, dead.hero.maxHp);
  assert.equal(dead.hero.mp, dead.hero.maxMana);
  assert.deepEqual(dead.enemyStatusV42.dots, {});
  assert.ok(Object.values(dead.enemyStatusV42.curses).every(v => v === 0));
  assert.equal(dead.heroAmplifyTicks, 0);
  assert.equal(dead.arcaneWardTicks, 0);
  assert.equal(dead.heroStatusModifiersV42.bloodManaActive, false);
  assert.equal(dead.heroStatusModifiersV42.healEfficiencyMult, 1);
  console.log('[M13] Live counterattack curses, DoTs, auras, thorns, mana burn, regen, cleanse, checkpoint & wave cleanup OK');
}

function testCampaignPacingCompatibility(api) {
  const streams = api.createRngStreamsV4(420610);
  for (const difficulty of ['normal', 'nightmare', 'hell']) {
    const wave = api.spawnExpeditionWaveV42({ act: 3, depth: 9, areaLevel: 55, isBossNode: true, difficulty, streams });
    const baseHp = 38 + 55 * 22 + Math.pow(55, 1.52) * 3.6;
    const baseAtk = 2 + 55 * 1.25 + Math.pow(55, 1.18) * 0.35;
    for (const [i, unit] of wave.uiEnemies.entries()) {
      const tpl = api.getMonsterTemplateByIdV42(unit.monsterId);
      assert.equal(unit.maxHp, Math.round(baseHp * (unit.isBoss ? 3.2 : 1)), 'Campaign HP must retain its pre-ecology rank baseline');
      const frames = unit.isBoss ? Math.min(tpl.baseF, 20) : tpl.baseF;
      const targetChance = tpl.snipeProb ? 1 - 0.72 * (1 - tpl.snipeProb) : 0.28;
      const legacyFrames = unit.isBoss ? 24 : 29 + (i % 3) * 2;
      const expectedAtk = Math.round(baseAtk * tpl.dmgM * (unit.isBoss ? 1.65 : 1) * frames / legacyFrames * 0.28 / targetChance * 0.8);
      assert.equal(unit.atkDmg, expectedAtk, 'Campaign ecology cadence and sniping must share the legacy pressure budget');
      assert.equal(unit.totalF, frames, 'Do not slow down ecology attacks to hide pressure regressions');
      assert.equal(wave.v4Enemies[i].attackDamage, unit.atkDmg);
    }
    const boss = wave.uiEnemies[0];
    assert.equal(boss.resProfile.light, difficulty === 'hell' ? 75 : 38, 'Campaign positive boss resistances scale before Hell');
    const waypoint = api.spawnWaypointWaveV42({ waypointId: 'wp_a3_mephisto', difficulty, heroLevel: 55, waveNumber: 5, streams });
    const waypointBoss = waypoint.uiEnemies.find(u => u.isBoss);
    assert.equal(waypointBoss.resProfile.light, difficulty === 'normal' ? 70 : 75, 'Waypoint resistance profile must not change');
  }
  const andy = api.spawnExpeditionWaveV42({ act: 1, depth: 3, areaLevel: 10, isBossNode: true, difficulty: 'normal', streams });
  assert.equal(andy.uiEnemies[0].resProfile.fire, -50, 'Campaign scaling must preserve boss weaknesses');
  console.log('[Campaign] Legacy HP/pressure budget, ecology cadence and difficulty-scaled boss profiles OK');
}
try {
  const api = loadBundle();
  testM14FiveWaveLoopAndDeterminism(api);
  testM04ImmunityAndPureSingleElementCampaign(api);
  testCampaignPacingCompatibility(api);
  testM07XpAndTormentScaling(api);
  testM13LiveDefenseCounterStatusIntegration(api);
  console.log('=== v4.2.0.6 Five-Wave Loop & Combat Suite PASSED (M04/M07/M13/M14) ===');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
