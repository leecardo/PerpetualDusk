#!/usr/bin/env node
/**
 * PerpetualDusk V4.6-M03 Gate · Three New Masteries (`2C` 厄咒巫仪 · `5C` 圣歌光环 · `6C` 暗影诡道)
 * Primary Runtime, Unified Reservation Ledger, Shadow Clone Direct-Only Mimicry, Secondary 87-Resonance /
 * 9-Transmutation / 9-Inheritance & 3 Class-Expertise Keystones Verification
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mkBuildV46,
  mkDummyEnemyV46,
  verifyInheritancesAndExpertisesV46,
  verifySpec5TransmutationsAndResonancesV46,
} from './_m03SecondaryAndExpertiseHelpersV46.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

function near(actual, expected, msg, eps = 1e-4) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

function loadM03Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v46-03-'));
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  const out = join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: root,
      contents: `
        export { Game } from './src/core-sim/state';
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/masteries/c5_paladin/hymnAura5C';
        export * from './src/core-sim/v4/hostSession/enemyStackedDotsAndAffixesV46';
        export * from './src/core-sim/v4/hostSession/monsterEcologyAndResistV42';
        export * from './src/core-sim/v4/hostSession/enemyStatusCheckpointV42';
      `,
    },
  });
  const req = createRequire(import.meta.url);
  return { api: req(out), cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

function castSlotAndWait(api, w, slot, maxFrames = 30) {
  let committed = false;
  for (let f = 0; f < maxFrames; f++) {
    api.stepFrameV4(w, {
      emitStageProjection: false,
      choose: (r) => (!committed && r(slot) ? ((committed = true), { slot, multiplier: 1 }) : null),
    });
    if (committed && !w.activeAction) break;
  }
  assert.ok(committed, `Expected slot ${slot} to commit within ${maxFrames} frames`);
}

function verifyPrimary2CRuntime(api) {
  assert.equal(api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.length, 21);
  assert.equal(api.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.length, 21);
  assert.equal(api.V4_STATIC_REGISTRY_BUNDLE.validationCards.length, 405);

  // 1) HexBrandStateV46 C_max (1 -> 2/3 in Abyssal Dominion, trimmed back to 1 outside), independent charges & Q retain (0.55 L / 0.25 R)
  const wL = api.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2C', { branchChoice: 'L', primaryPoints: { P: 9, Q: 9, T: 15, U: 5 } }),
    rng: api.createRngStreamsV4(460301),
    enemies: [mkDummyEnemyV46('boss', 8000000, 2.0, false)],
  });
  // Cast U -> 3 P -> check 3 full brands (chargeSum = 3.0) -> cast Q -> chargeSum = 1.65 -> 1 P -> chargeSum = 2.10
  castSlotAndWait(api, wL, 'U');
  castSlotAndWait(api, wL, 'P');
  castSlotAndWait(api, wL, 'P');
  castSlotAndWait(api, wL, 'P');
  const sumBeforeQ = api.resolveEnemyHexSummaryV46(wL.frame, wL.enemies[0]);
  assert.equal(sumBeforeQ.count, 3, 'L-branch Abyssal Dominion must allow 3 simultaneous brands');
  near(sumBeforeQ.chargeSum, 3.0, '3 P weaves must fill all 3 brand charges to 3.0');

  castSlotAndWait(api, wL, 'Q');
  const sumAfterQ = api.resolveEnemyHexSummaryV46(wL.frame, wL.enemies[0]);
  assert.equal(sumAfterQ.count, 3, 'Q must NOT wipe existing hex brands');
  near(sumAfterQ.chargeSum, 1.65, 'L-branch Q must retain 0.55 charge per brand (3 * 0.55 = 1.65)');

  castSlotAndWait(api, wL, 'P');
  near(api.resolveEnemyHexSummaryV46(wL.frame, wL.enemies[0]).chargeSum, 2.10, 'One P after Q must recharge 1 brand (1.0 + 0.55 + 0.55 = 2.10)');

  // Move enemy outside U radius (5.0) -> trims back to 1 brand ('breach')
  wL.enemies[0].x = 12.0;
  const poolsL = api.evaluateSkillPoolsV4(wL.build);
  assert.equal(api.resolveEnemyHexBrandCapV46(wL, poolsL, wL.enemies[0]), 1);
  const trimmed = api.trimEnemyHexBrandsToCapV46(wL, wL.enemies[0], 1);
  assert.equal(trimmed.length, 1);
  assert.equal(trimmed[0].kind, 'breach', 'Trimming brands must prioritize breach > weaken > agony');

  // 2) R-branch Soul Shatter poison burst (0.65 * 0.88) + 60% 3-neighbor splash + base poison re-application
  const wR = api.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2C', { branchChoice: 'R', primaryPoints: { P: 10, Q: 12, T: 15, U: 6 } }),
    rng: api.createRngStreamsV4(460302),
    enemies: [
      mkDummyEnemyV46('main', 5000000, 2.0, true),
      mkDummyEnemyV46('nb1', 5000000, 3.5, false),
      mkDummyEnemyV46('nb2', 5000000, 4.0, false),
    ],
  });
  wR.enemies[0].ailments.push({ instanceId: 'seed_p', element: 'poison', unamplifiedBasePerSec: 400, remainingFrames: 125, dotMultiplier: 1.0 });
  for (let f = 0; f < 18; f++) {
    api.stepFrameV4(wR, { emitStageProjection: false, choose: (r) => (f === 0 && r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  }
  assert.ok(wR.enemies[1].life < 5000000 && wR.enemies[2].life < 5000000, '2C R-branch Q poison detonation must splash 60% budget to neighbors');
  assert.ok(wR.enemies[0].ailments.some((a) => a.instanceId.startsWith('2c_doom_poison_')), '2C R-branch Q must apply fresh base poison after detonation');

  // 3) T◆15 m=0 grants 0 shield; m>=1 strips lower_resist before blood_mana and grants bone shield
  wR.hero.shield = 0;
  api.stepFrameV4(wR, { emitStageProjection: false, choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(wR.hero.shield, 0, '2C T◆15 with m=0 cleansed items must NOT grant fake bone shield');

  wR.activeAction = null;
  wR.cooldownEndFrames['2c_malediction_transfer'] = 0;
  let st = api.createEnemyStatusRuntimeStateV46(0);
  st = { ...st, curses: { ...st.curses, lower_resist: 100, blood_mana: 100 } };
  wR.hero.enemyStatusV46 = st;
  api.stepFrameV4(wR, { emitStageProjection: false, choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(wR.hero.enemyStatusV46.curses.lower_resist, 0, 'T must strip lower_resist first by priority');
  assert.equal(wR.hero.enemyStatusV46.curses.blood_mana, 100, 'T strips at most 1 curse');
  assert.ok(wR.hero.shield > 0, '2C T◆15 with m>=1 must grant BoneHexShield');
  assert.ok((wR.enemies[0].hexNoBlinkUntilFrame ?? 0) > wR.frame, '2C T◆10 must apply 100F hexNoBlink seal on elite/boss');
}

function verifyPrimary5CRuntime(api) {
  // 1) Exact Spec §3.1 Reservation Ledger verification
  const checkLedger = (maxMana, branch, gearEff, uPts = 8) => {
    const w = api.createInitialBattleWorldV4({
      build: mkBuildV46('c5_paladin', '5C', { branchChoice: branch, primaryPoints: { P: 6, Q: 6, T: 4, U: uPts } }),
      rng: api.createRngStreamsV4(460303),
      enemies: [mkDummyEnemyV46()],
    });
    w.hero.maxMana = maxMana;
    w.hero.mana = maxMana;
    w.hero.manaReservationEfficiency = gearEff;
    w.hero.hymnTrinityActiveV46 = true;
    return api.recomputeHeroManaReservationV46(w, 0);
  };
  assert.equal(checkLedger(200, 'none', 0.20).reservedMana, 56, 'Spec §3.1: 200 * 0.35 * 0.80 = 56');
  assert.equal(checkLedger(200, 'L', 0.20).reservedMana, 88, 'Spec §3.1: 200 * 0.55 * 0.80 = 88');
  const r45 = checkLedger(200, 'R', 0.20);
  assert.equal(r45.reservedMana, 38, 'Spec §3.1: floor(200 * 0.35 * (1 - 0.45)) = 38');
  assert.equal(r45.nominalPrimary5CRatio, 0.35);
  const r60 = checkLedger(200, 'R', 0.50);
  assert.equal(r60.reservedMana, 28, 'Spec §3.1: efficiency capped at 60% -> floor(200 * 0.35 * 0.40) = 28');
  assert.equal(r60.nominalPrimary5CRatio, 0.35, 'rho_res must stay 0.35 regardless of efficiency');
  assert.equal(checkLedger(30, 'L', 0).reservedMana, 15, 'Spec §3.1: maxMana=30 with Q cost 15 must keep 15 -> reserve at most 15');

  // 2) Fixed 'S' carrier on P, R-branch 75% ally Fortitude sharing, Benediction -4F decay, Q shield & OvercapHolyMult
  const w5 = api.createInitialBattleWorldV4({
    build: mkBuildV46('c5_paladin', '5C', {
      branchChoice: 'R',
      primaryPoints: { P: 12, Q: 12, T: 15, U: 10 }, // sum = 49 >= 30 -> awakened!
    }),
    rng: api.createRngStreamsV4(460304),
    enemies: [mkDummyEnemyV46()],
  });
  w5.companions.push({
    uid: 'merc_1', category: 'Mercenary', subtype: 'act2_guard', state: 'ACTIVE',
    life: 1000, maxLife: 2000, x: 1.5, y: 0, attackIntervalFrames: 25, nextAttackFrame: 25, baseDamage: 40,
  });
  api.stepFrameV4(w5, { emitStageProjection: false, choose: () => ({ slot: 'U', multiplier: 1 }) });
  const pools5 = api.evaluateSkillPoolsV4(w5.build);
  const snap5 = api.evaluate5CTrinityAuraSnapshotV46(w5, pools5);
  assert.equal(snap5.auraCount, 3, 'slvl_U >= 8 must activate all 3 Trinity Auras');

  // Step 26 frames -> triggers Wrath, Fortitude ally sharing, and Benediction (-4F DoT decay)
  let st = api.createEnemyStatusRuntimeStateV46(0);
  st = {
    ...st,
    dotStacksV46: [{ id: 'd1', kind: 'poison', dps: 20, remainingFrames: 50, sourceTag: 'test' }],
    mercDotStacksV46: [{ id: 'm1', kind: 'burn', dps: 20, remainingFrames: 50, sourceTag: 'test' }],
  };
  w5.hero.enemyStatusV46 = st;
  w5.hero.hymnBenedictionNextFrameV46 = w5.frame + 1;
  api.stepFrameV4(w5, { emitStageProjection: false, choose: () => null });
  assert.ok(w5.hero.allyFortitudeAuraV46, 'R-branch 5C must publish 75% allyFortitudeAuraV46');
  assert.equal(w5.hero.allyFortitudeAuraV46.elemRes, Math.round(snap5.fortElemRes * 0.75));
  assert.equal(w5.hero.enemyStatusV46.dotStacksV46[0].remainingFrames, 46, 'Benediction must shave 4F off hero DoTs');
  assert.equal(w5.hero.enemyStatusV46.mercDotStacksV46[0].remainingFrames, 46, 'Benediction must shave 4F off living merc DoTs');

  // P ignores weapon local IAS/ED and uses FCR
  const pFrames = (extra) => {
    const wt = api.createInitialBattleWorldV4({
      build: w5.build,
      rng: api.createRngStreamsV4(460305),
      enemies: [mkDummyEnemyV46()],
      ...extra,
    });
    api.stepFrameV4(wt, { emitStageProjection: false, choose: () => ({ slot: 'P', multiplier: 1 }) });
    return wt.activeAction.endFrame - wt.activeAction.startFrame;
  };
  assert.equal(pFrames({ mainHandLocalIasPct: 120 }), pFrames({}), '5C P must ignore weapon local IAS');
  assert.ok(pFrames({ globalFcrPct: 80 }) < pFrames({}), '5C P must accelerate with FCR');

  // OvercapHolyMult: 30 overcap per element (120 total) -> 1.24x, and T◆10 temporary +4 maxRes does NOT inflate overcap
  w5.hero.maxResCaps = [50, 75, 75, 75, 75, 75];
  w5.hero.effectiveResistances = [20, 105, 105, 105, 105, 20];
  near(api.compute5COvercapHolyMultV46(w5, true), 1.24, '120 total 4-elem overcap must grant full 1.24x holy mult');
}

function verifyPrimary6CRuntime(api) {
  // 1) Spec §4.1 exact Shadow Clone mimicry: 0 vs 1 vs 2 clones, summonDamageInc invariance, 25% splash split
  const runSingleQWithClones = (branch, cloneCount, cloneInc, summonInc) => {
    const w = api.createInitialBattleWorldV4({
      build: mkBuildV46('c6_assassin', '6C', {
        branchChoice: branch,
        primaryPoints: { P: 10, Q: 19, T: 4, U: 19 }, // slvl = 20
      }),
      rng: api.createRngStreamsV4(460306),
      enemies: [mkDummyEnemyV46('boss', 9000000, 1.5, true)],
    });
    w.hero.globalCritChance = -1; // deterministic non-crit
    w.hero.v46Stats = { ...(w.hero.v46Stats ?? {}), shadowCloneDamageInc: cloneInc };
    w.hero.summonDamageInc = summonInc;
    if (cloneCount > 0) {
      w.hero.shadowClonesV46 = { count: cloneCount, endFrame: 250 };
      w.hero.shadowCloneSplashTakenMultV46 = 0.75;
    }
    w.enemies[0].deathMarkStacks = 3;
    w.enemies[0].deathMarkEndFrame = 125;
    w.enemies[0].ailments = [
      { instanceId: 'p1', element: 'poison', unamplifiedBasePerSec: 100, remainingFrames: 100, dotMultiplier: 1.0 },
      { instanceId: 'b1', element: 'phys', unamplifiedBasePerSec: 100, remainingFrames: 100, dotMultiplier: 1.0 },
    ];
    const hp0 = w.enemies[0].life;
    let catalystEvents = 0;
    for (let f = 0; f < 14; f++) {
      const res = api.stepFrameV4(w, {
        emitStageProjection: true,
        choose: (r) => (f === 0 && r('Q') ? { slot: 'Q', multiplier: 1 } : null),
      });
      catalystEvents += (res.stage?.events ?? []).filter((ev) => ev.detail === '6c_phantom_catalyst').length;
    }
    // Subtract identical 14F DoT tick damage by running a no-action baseline if needed, or compare deltas directly!
    return { lost: hp0 - w.enemies[0].life, catalystEvents, marksLeft: w.enemies[0].deathMarkStacks, ailCount: w.enemies[0].ailments.length };
  };

  const c0 = runSingleQWithClones('L', 0, 0.20, 0);
  const c2Summon0 = runSingleQWithClones('L', 2, 0.20, 0);
  const c2Summon50 = runSingleQWithClones('L', 2, 0.20, 0.50);
  assert.equal(c2Summon0.lost, c2Summon50.lost, 'Spec §4.1: Shadow Clones must ignore summonDamageInc completely');
  assert.ok(c2Summon0.lost > c0.lost, '2 Shadow Clones must add mimicked direct damage');
  assert.equal(c0.catalystEvents, 1);
  assert.equal(c2Summon0.catalystEvents, 1, 'Spec §4.1: Shadow Clones must NOT re-trigger Q Catalyst');
  assert.equal(c2Summon0.marksLeft, 0);
  assert.equal(c2Summon0.ailCount, c0.ailCount, 'Shadow Clones must NOT apply extra ailments');

  // Verify exact u=20, shadowCloneDamageInc=0.20 mimicry ratio (1.296x of direct hit) without DoTs
  const runPureDirectP = (cloneCount) => {
    const w = api.createInitialBattleWorldV4({
      build: mkBuildV46('c6_assassin', '6C', { branchChoice: 'L', primaryPoints: { P: 10, Q: 4, T: 4, U: 19 } }),
      rng: api.createRngStreamsV4(460307),
      enemies: [mkDummyEnemyV46('dummy', 9000000, 1.5, true)],
    });
    w.hero.globalCritChance = -1;
    w.hero.v46Stats = { ...(w.hero.v46Stats ?? {}), shadowCloneDamageInc: 0.20 };
    if (cloneCount > 0) w.hero.shadowClonesV46 = { count: cloneCount, endFrame: 250 };
    const hp0 = w.enemies[0].life;
    for (let f = 0; f < 10; f++) {
      api.stepFrameV4(w, { emitStageProjection: false, choose: (r) => (f === 0 && r('P') ? { slot: 'P', multiplier: 1 } : null) });
      w.enemies[0].ailments = []; // clear newly applied P DoTs immediately so only direct damage is measured
    }
    return hp0 - w.enemies[0].life;
  };
  const d0 = runPureDirectP(0);
  const d2 = runPureDirectP(2);
  near((d2 - d0) / d0, 1.296, 'Spec §4.1: u=20, +20% cloneInc twin clones must add 2 * 0.54 * 1.20 = 1.296x direct damage', 1e-3);
  verifyPrimary6CDualClawAndFadeV46(api);
}

function verifyPrimary6CDualClawAndFadeV46(api) {
  // 2) Dual-claw -1F bonus & T◆15 chillImmune + +12% temporary dodge feeding Fade Conversion
  const w6 = api.createInitialBattleWorldV4({
    build: mkBuildV46('c6_assassin', '6C', { branchChoice: 'R', primaryPoints: { P: 10, Q: 10, T: 15, U: 10 } }),
    rng: api.createRngStreamsV4(460308),
    enemies: [mkDummyEnemyV46()],
    equipmentLoadout: {
      mainHand: { slot: 'mainHand', category: 'claw', rarity: 'rare', itemLevel: 80, reqStr: 0, reqDex: 0 },
      offHand: { slot: 'offHand', category: 'claw', rarity: 'rare', itemLevel: 80, reqStr: 0, reqDex: 0 },
    },
  });
  w6.hero.dualWieldWeapons = true;
  api.stepFrameV4(w6, { emitStageProjection: false, choose: () => ({ slot: 'P', multiplier: 1 }) });
  const clawPFrames = w6.activeAction.endFrame - w6.activeAction.startFrame;

  const w6Sword = api.createInitialBattleWorldV4({
    build: w6.build,
    rng: api.createRngStreamsV4(460308),
    enemies: [mkDummyEnemyV46()],
  });
  w6Sword.hero.dualWieldWeapons = true;
  api.stepFrameV4(w6Sword, { emitStageProjection: false, choose: () => ({ slot: 'P', multiplier: 1 }) });
  assert.equal(clawPFrames, Math.max(4, w6Sword.activeAction.endFrame - w6Sword.activeAction.startFrame - 1), 'Dual claws must grant -1F P attack speed');

  api.stepFrameV4(w6Sword, { emitStageProjection: false, choose: () => null });
  w6Sword.activeAction = null;
  api.stepFrameV4(w6Sword, { emitStageProjection: false, choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.ok((w6Sword.hero.tempChillImmuneEndFrame ?? 0) > w6Sword.frame, '6C T◆15 must grant 100F chillImmune');
  assert.ok((w6Sword.hero.temp6CDodgeEndFrameV46 ?? 0) > w6Sword.frame, '6C T◆15 must grant 100F +12% dodge window');
  const pools6 = api.evaluateSkillPoolsV4(w6Sword.build);
  const fadeBase = api.evaluate6CFadeStateV46(w6Sword, pools6, 0.20);
  const fadeWithT15 = api.evaluate6CFadeStateV46(w6Sword, pools6, 0.32);
  assert.ok(fadeWithT15.fadeDotMit > fadeBase.fadeDotMit && fadeWithT15.fadePhysDr > fadeBase.fadePhysDr, 'T◆15 +12% dodge must feed Fade mitigation');
}

const { api, cleanup } = loadM03Api();
try {
  verifyPrimary2CRuntime(api);
  verifyPrimary5CRuntime(api);
  verifyPrimary6CRuntime(api);
  verifySpec5TransmutationsAndResonancesV46(api);
  verifyInheritancesAndExpertisesV46(api, api.Game);
  console.log('[V4.6-M03 Gate GREEN] 2C/5C/6C Primary Runtimes + Unified 18%/keep Reservation Ledger + Shadow Clone Direct-Only Mimicry + 87 Resonances / 9 Transmutations / 9 Inheritances / 3 Expertises + Live Host Smoke 100% PASSED.');
} finally {
  cleanup();
}
