#!/usr/bin/env node
/**
 * PerpetualDusk V4.7 · Milestone M04 Deterministic Gate
 * (`scripts/v47/test_v47_04_m04_audit_txt_and_d04_persistent.mjs`)
 * Verifies:
 *  1. D04 Persistent Scheduled-Pulse Lossy Conversion (`T05`: `85` vs `255`, `hasTargetInRadius=false -> 0`,
 *     `fastPeriodPulsesRemaining` schedule) & `1A/3B -> 6A` Resonance Mine mutually exclusive fixed blast (`2B` excluded).
 *  2. `5A` Blessed Hammer `0/1/2`-pulse recall comparison & `exp5_inh_array`/`exp_5_5A`/native-`T` once-only extension
 *     with non-compounding 1-pulse boost fallback (`T04`).
 *  3. `2C-R` Soul Squeeze zero-value cleanup & `0.25` charge cap, `8C` Stampede `min(nextActionFrame, frame+3)` (`101F` bound),
 *     permanent Hunter's Mark, high-CDR `T` suppression (kernel + online parity), and control routes (`T07`, `T08`).
 *  4. §3.4 Six-Domain Consistency Invariants & `TXT-01/02/03` single-source registry names, search aliases & W11 deficit quotes.
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkBuildV46, mkDummyEnemyV46 } from '../v46/_m03SecondaryAndExpertiseHelpersV46.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const pickSlot = (slot) => (slot ? { slot, multiplier: 1 } : null);

function loadM04Bundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v47-m04-'));
  fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export const INLINE_SPRITE_URIS = {}; export default INLINE_SPRITE_URIS;');
  const out = path.join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    loader: { '.woff2': 'empty', '.webp': 'empty', '.css': 'empty' },
    alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * as Core from './src/core-sim/index.ts';
        export * as ExpRt from './src/core-sim/v4/masteries/secondaryAndKeystone/expertiseRuntimeV44.ts';
        export * as Druid8C from './src/core-sim/v4/masteries/c8_druid/beastMastery8C.ts';
        export * as ShellTac from './src/core-sim/v4/hostSession/shellMasteryTacticsV43.ts';
        export * as EnemyAff from './src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42.ts';
        export * as OfflineQual from './src/core-sim/v4/hostSession/offlineQualificationV42.ts';
        export * as Guide from './src/ui-shell/controllers/skillGuide.ts';
        export * as Break from './src/ui-shell/controllers/skillPointBreakdownV43.ts';
        export * as Numbers from './src/ui-shell/controllers/masteryNumbers.ts';
        export * as PlayerCat from './src/ui-shell/controllers/playerCatalog.ts';
        export * as ErrUi from './src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts';
      `,
    },
  });
  const req = createRequire(import.meta.url);
  return { mod: req(out), cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

function verifyT05PersistentLossyAndResonanceMine(Core) {
  const terms = [];
  const mine = {
    uid: 't05_mine', kind: 'mine', ownerId: 'hero', carrierId: null, pos: { x: 0, y: 0 },
    spawnFrame: 0, endFrame: 90, initialLifetimeFrames: 90, periodFrames: 15, nextTickFrame: 45,
    maxCountGroup: 'g_mine', maxGroupInstances: 3, element: 'fire', basePulseScalar: 100,
    radius: 4, remainingCharges: 1, terminationReason: null,
  };
  const dmg = Core.detonatePersistentObjectLossyV4(mine, 35, true, 0.85, terms);
  assert.equal(dmg, 85, `Expected 85 lossy damage for 1 remaining charge, got ${dmg}`);
  assert.equal(mine.terminationReason, 'active_lossy_detonate');
  assert.equal(mine.endFrame, 35);
  assert.equal(terms.at(-1)?.lossyDetonationDamage, 85);

  const missMine = { ...mine, uid: 't05_miss', endFrame: 90, terminationReason: null };
  assert.equal(Core.detonatePersistentObjectLossyV4(missMine, 35, false, 0.85, terms), 0);
  assert.equal(missMine.terminationReason, 'active_lossy_detonate');

  const fastHammer = {
    ...mine, uid: 't05_fast', kind: 'hammer', spawnFrame: 0, endFrame: 44, periodFrames: 12,
    nextTickFrame: 18, fastPeriodPulsesRemaining: 2, fastPeriodFrames: 10, remainingCharges: null, terminationReason: null,
  };
  assert.equal(Core.detonatePersistentObjectLossyV4(fastHammer, 10, true, 1.0, terms), 300);

  for (const [cls, pri] of [['c1_elementalist', '1A'], ['c3_astromancer', '3B']]) {
    const build = mkBuildV46(cls, pri, {
      level: 60, primaryPoints: { P: 12, Q: 15, T: 5, U: 8 },
      secondary: {
        kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6A',
        resonanceChoiceId: '6a_r_det', resonancePoints: 5, transmutationChannels: [],
        inheritanceChoiceId: '6a_inh_sentry', inheritancePoints: 5, keystonePoints: 5,
      },
    });
    const w = Core.createInitialBattleWorldV4({
      build, rng: Core.createRngStreamsV4(470401), enemies: [mkDummyEnemyV46('e_mine', 1e7, 1.5, true)],
    });
    const baseDraft = {
      rootId: 'r_p', slot: 'P', skillId: 'sk_p', effectiveSkillLevel: 16, nativeElement: 'light',
      routeMultiplier: 1, effectiveness: 1, baseKind: 'S', totalFrames: 10, hitFrames: [5],
    };
    w.frame = 10;
    assert.ok(Core.tryExecuteCasterDirectionalKeystoneV43(w, w.keystoneConfig, baseDraft, [], 1.125, w.enemies[0]));
    const spawned = w.persistentObjects.find((o) => o.maxCountGroup === 'keystone_caster_6a_mine' && o.terminationReason === null);
    assert.ok(spawned && spawned.remainingCharges === 3 && spawned.endFrame === 100);

    const hpBeforeQ = w.enemies[0].life;
    w.frame = 20;
    Core.tryExecuteCasterDirectionalKeystoneV43(w, w.keystoneConfig, { ...baseDraft, rootId: 'r_q', slot: 'Q' }, [], 1.125, w.enemies[0]);
    assert.equal(spawned.terminationReason, 'active_lossy_detonate');
    assert.equal(w.terminationsLog.find((t) => t.uid === spawned.uid)?.lossyDetonationDamage, 0);
    assert.ok(hpBeforeQ - w.enemies[0].life > 0);
  }

  const w2B6A = Core.createInitialBattleWorldV4({
    build: mkBuildV46('c2_necromancer', '2B', {
      secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6A', transmutationChannels: [], keystonePoints: 5 },
    }),
    rng: Core.createRngStreamsV4(470402), enemies: [mkDummyEnemyV46('e_2b6a', 1e6, 1.5, true)],
  });
  const res2B = Core.tryExecuteCasterDirectionalKeystoneV43(
    w2B6A, { adaptationId: 'ks', template: 'count_trigger', icdFrames: 25 },
    { rootId: 'r', slot: 'P', skillId: '2b_p', effectiveSkillLevel: 10, nativeElement: 'poison', routeMultiplier: 1, effectiveness: 1, baseKind: 'S', totalFrames: 12, hitFrames: [6] },
    [], 1.1, w2B6A.enemies[0],
  );
  assert.equal(res2B, null, '2B->6A must not enter generic caster 6A resonance mine branch');
}

function verifyT04BlessedHammerRecallProbes(Core) {
  const run5AProbe = (branch, minPulsesBeforeQ, isWave) => {
    const build = mkBuildV46('c5_paladin', '5A', {
      level: 65, branchChoice: branch, primaryPoints: { P: 20, Q: 20, T: 10, U: 10 },
    });
    const enemies = isWave
      ? [mkDummyEnemyV46('w1', 1e7, 1.5, false), mkDummyEnemyV46('w2', 1e7, 2.2, false), mkDummyEnemyV46('w3', 1e7, 2.8, true)]
      : [mkDummyEnemyV46('boss', 2e7, 1.8, true)];
    const w = Core.createInitialBattleWorldV4({ build, rng: Core.createRngStreamsV4(470410), enemies });
    const startHp = enemies.reduce((s, e) => s + e.life, 0);
    for (let f = 0; f < 400; f++) {
      Core.stepFrameV4(w, {
        emitStageProjection: false,
        choose: minPulsesBeforeQ <= 0 ? undefined : (isLegal) => {
          const activeHammers = w.persistentObjects.filter((o) => o.kind === 'hammer' && o.terminationReason === null);
          const pulsedEnough = activeHammers.some((h) => Math.floor((w.frame - h.spawnFrame) / h.periodFrames) >= minPulsesBeforeQ);
          if (!w.hero.activeAuraId && isLegal('U')) return pickSlot('U');
          if (activeHammers.length < 3 && isLegal('P')) return pickSlot('P');
          if (pulsedEnough && isLegal('Q')) return pickSlot('Q');
          return isLegal('P') ? pickSlot('P') : (isLegal('Q') ? pickSlot('Q') : null);
        },
      });
    }
    return {
      totalDamage: Math.round(startHp - enemies.reduce((s, e) => s + e.life, 0)),
      recalls: w.terminationsLog.filter((t) => t.kind === 'hammer' && t.reason === 'active_lossy_detonate').length,
    };
  };

  const bossL0 = run5AProbe('L', 0, false);
  const bossL1 = run5AProbe('L', 1, false);
  const bossL2 = run5AProbe('L', 2, false);
  const waveL0 = run5AProbe('L', 0, true);
  const bossR = run5AProbe('R', 0, false);
  assert.ok(bossL0.recalls > 0 && bossL0.totalDamage > 0, '5A-L must actively recall hammers');
  assert.equal(bossR.recalls, 0, '5A-R long-duration array must not lossy-recall hammers on Q');
  assert.ok(bossL1.totalDamage > 0 && bossL2.totalDamage > 0 && waveL0.totalDamage > bossL0.totalDamage);
}

function verifyT04HammerExpertiseRenewal(Core, ExpRt) {
  const buildExp = mkBuildV46('c5_paladin', '5A', {
    level: 60, branchChoice: 'L', primaryPoints: { P: 15, Q: 15, T: 10, U: 8 },
    secondary: {
      kind: 'class_expertise', resonanceChoiceId: 'exp5_r_aura', resonancePoints: 5,
      transmutationChannels: [], inheritanceChoiceId: 'exp5_inh_array', inheritancePoints: 10, keystonePoints: 5,
    },
  });
  const wExp = Core.createInitialBattleWorldV4({
    build: buildExp, rng: Core.createRngStreamsV4(470415), enemies: [mkDummyEnemyV46('e_5a', 1e7, 1.5, true)],
  });
  wExp.frame = 15;
  const hm = {
    uid: 'hm_1', kind: 'hammer', ownerId: 'hero', carrierId: null, pos: { x: 1.5, y: 0 },
    spawnFrame: 0, endFrame: 95, initialLifetimeFrames: 125, periodFrames: 12, nextTickFrame: 24,
    maxCountGroup: '5a_hammers', maxGroupInstances: 3, element: 'magic', basePulseScalar: 200,
    radius: 4, remainingCharges: null, terminationReason: null,
  };
  wExp.persistentObjects.push(hm);

  ExpRt.stepClassExpertiseInheritanceCadenceV44(wExp, 'exp5_inh_array', 1.15, wExp.enemies[0]);
  assert.equal(hm.endFrame, 113);
  assert.equal(hm.extendedOnce, true);
  assert.equal(hm.boostedPulsesRemaining ?? 0, 0);

  ExpRt.tryExecuteClassExpertiseKeystoneV44(
    wExp, { adaptationId: 'exp_5_5A', template: 'count_trigger', icdFrames: 25 },
    { rootId: 'rk', slot: 'P', skillId: '5a_p', effectiveSkillLevel: 16, nativeElement: 'magic', routeMultiplier: 1, effectiveness: 1, baseKind: 'S', totalFrames: 10, hitFrames: [5] },
    [], 1.125, wExp.enemies[0],
  );
  assert.equal(hm.endFrame, 113, 'Hammer endFrame must NOT extend a second time');
  assert.equal(hm.boostedPulsesRemaining, 1, 'Second renewal trigger must grant 1 boosted pulse');
  assert.equal(hm.boostedPulseMult, 1.18);

  hm.nextTickFrame = 60;
  wExp.frame = 55;
  ExpRt.stepClassExpertiseInheritanceCadenceV44(wExp, 'exp5_inh_array', 1.15, wExp.enemies[0]);
  assert.equal(hm.boostedPulsesRemaining, 1, 'Pending boosted pulse must not stack above 1');
  assert.equal(hm.boostedPulseMult, 1.18, 'Boosted pulse multiplier must not compound');

  wExp.frame = 59;
  Core.stepFrameV4(wExp, { emitStageProjection: false, choose: () => null });
  assert.equal(hm.boostedPulsesRemaining, 0, 'Pulse at frame 60 must consume the 1 boosted pulse');

  Core.detonatePersistentObjectLossyV4(hm, 60, true, 0.75, wExp.terminationsLog);
  const freshHm = { ...hm, uid: 'hm_2', spawnFrame: 60, endFrame: 150, extendedOnce: undefined, terminationReason: null, boostedPulsesRemaining: 0 };
  wExp.persistentObjects.push(freshHm);
  wExp.frame = 95;
  ExpRt.stepClassExpertiseInheritanceCadenceV44(wExp, 'exp5_inh_array', 1.15, wExp.enemies[0]);
  assert.equal(freshHm.endFrame, 168);
  assert.equal(freshHm.extendedOnce, true);
}

function verifyT07SoulSqueezeAndControlRoutes(Core) {
  const build2CR = mkBuildV46('c2_necromancer', '2C', {
    level: 65, branchChoice: 'R', primaryPoints: { P: 15, Q: 20, T: 10, U: 10 },
  });
  const w2C = Core.createInitialBattleWorldV4({
    build: build2CR, rng: Core.createRngStreamsV4(470421), enemies: [mkDummyEnemyV46('e_2cr', 1e7, 1.5, true)],
  });
  const tgt2C = w2C.enemies[0];
  Core.stepFrameV4(w2C, { emitStageProjection: false, choose: () => pickSlot('U') });
  for (let i = 0; i < 60; i++) Core.stepFrameV4(w2C, { emitStageProjection: false, choose: () => pickSlot('P') });
  assert.ok((tgt2C.hexBrandsV46?.length ?? 0) >= 2, 'Expected active hex brands on 2C target');
  tgt2C.ailments.push(
    { instanceId: 'test_pois_active', element: 'poison', unamplifiedBasePerSec: 200, remainingFrames: 100, dotMultiplier: 1.0 },
    { instanceId: 'test_pois_zero_rem', element: 'poison', unamplifiedBasePerSec: 150, remainingFrames: 0, dotMultiplier: 1.0 },
    { instanceId: 'test_pois_zero_base', element: 'poison', unamplifiedBasePerSec: 0, remainingFrames: 80, dotMultiplier: 1.0 },
  );
  const hpBefore2CQ = tgt2C.life;
  let qFired = false;
  for (let i = 0; i < 35; i++) {
    Core.stepFrameV4(w2C, { emitStageProjection: false, choose: (ok) => (!qFired && ok('Q') ? ((qFired = true), pickSlot('Q')) : null) });
  }
  assert.equal(qFired, true, '2C-R Q must commit and resolve');
  assert.ok(tgt2C.life < hpBefore2CQ, '2C-R Q must deal arcane + poison burst damage');
  assert.equal(tgt2C.ailments.every((a) => a.remainingFrames > 0 && a.unamplifiedBasePerSec > 0), true);
  for (const b of tgt2C.hexBrandsV46 ?? []) {
    assert.ok(b.charge <= 0.25 + 1e-6, `2C-R brand charge after Q must retain <= 0.25, got ${b.charge}`);
  }

  const w6C = Core.createInitialBattleWorldV4({
    build: mkBuildV46('c6_assassin', '6C', { level: 60, branchChoice: 'L', primaryPoints: { P: 15, Q: 15, T: 5, U: 10 } }),
    rng: Core.createRngStreamsV4(470441), enemies: [mkDummyEnemyV46('e_6c', 1e7, 1.5, true)],
  });
  for (let f = 0; f < 80; f++) Core.stepFrameV4(w6C, { emitStageProjection: false });
  assert.equal(w6C.hero.shadowClonesV46?.count, 2, '6C-L must summon 2 shadow clones');
  assert.ok(w6C.enemies[0].ailments.filter((a) => a.instanceId.startsWith('6c_poison_')).length <= 1, '6C shadow clones must NEVER duplicate poison DoT');
  assert.ok(w6C.enemies[0].ailments.filter((a) => a.instanceId.startsWith('6c_bleed_')).length <= 1, '6C shadow clones must NEVER duplicate bleed DoT');
}

function verifyT07BeastCommandAndHighCdrSuppression(Core, Druid8C, ShellTac) {
  const handler8C = Druid8C.BEAST_MASTERY_8C_HANDLER;
  const build8C = mkBuildV46('c8_druid', '8C', {
    level: 65, branchChoice: 'L', primaryPoints: { P: 15, Q: 20, T: 15, U: 10 },
  });
  const w8C = Core.createInitialBattleWorldV4({
    build: build8C, rng: Core.createRngStreamsV4(470431), enemies: [mkDummyEnemyV46('e_8c', 1e7, 1.5, true)],
  });
  const pools8C = Core.evaluateSkillPoolsV4(w8C.build, w8C.hero.softSkills);
  handler8C.decideTacticsOverride(w8C, pools8C, () => true);
  const beasts = w8C.companions.filter((u) => u.category === 'Beast' && u.state === 'ACTIVE');
  assert.ok(beasts.length >= 3);

  w8C.frame = 100;
  beasts[0].nextActionFrame = 101;
  beasts[1].nextActionFrame = 115;
  handler8C.customizeActionCreate(w8C, pools8C, 'Q', {
    rootId: 'r8q', slot: 'Q', skillId: '8c_q', effectiveSkillLevel: 21, nativeElement: 'phys',
    routeMultiplier: 1.35 * pools8C.pqCrossSynergyMult.Q, effectiveness: 1, baseKind: 'S', totalFrames: 12, hitFrames: [6],
  });
  assert.equal(beasts[0].nextActionFrame, 101, 'Beast ready at 101F must NOT be delayed to 103F by Stampede Q');
  assert.equal(beasts[1].nextActionFrame, 103, 'Beast at 115F must accelerate to frame+3 = 103F');

  handler8C.customizeActionCreate(w8C, pools8C, 'P', {
    rootId: 'r8p', slot: 'P', skillId: '8c_p', effectiveSkillLevel: 16, nativeElement: 'phys',
    routeMultiplier: 1, effectiveness: 1, baseKind: 'W', totalFrames: 10, hitFrames: [5],
  });
  assert.equal(w8C.enemies[0].markedPrey, true);
  assert.equal(w8C.enemies[0].preyMarkEndFrame, undefined, '8C Hunter Mark must stay permanent');

  const hintBeforeT = handler8C.decideTacticsOverride(w8C, pools8C, () => true);
  assert.equal(hintBeforeT?.forcedSlot, 'T');
  assert.equal(hintBeforeT?.reason, '8c_boss_pack_frenzy_T');
  handler8C.customizeActionCreate(w8C, pools8C, 'T', {
    rootId: 'r8t', slot: 'T', skillId: '8c_t', effectiveSkillLevel: 16, nativeElement: 'magic',
    routeMultiplier: 1, effectiveness: 1, baseKind: 'S', totalFrames: 10, hitFrames: [5],
  });
  w8C.frame = 125;
  const hintDuringFrenzy = handler8C.decideTacticsOverride(w8C, pools8C, () => true);
  assert.notEqual(hintDuringFrenzy?.forcedSlot, 'T', 'Kernel must suppress repeat 8C T while frenzy is active');

  const onlineSnapActive = ShellTac.captureLiveMasteryTacticalSnapV43(w8C, { consecrationTicks: 20, hero: { absorbShield: 50 } }, {});
  assert.equal(onlineSnapActive.beastFrenzyActive8C, true);
  const onlineDecActive = ShellTac.decideMasteryAccurateHeroSkillV43(onlineSnapActive, 'balanced', () => true);
  assert.notEqual(onlineDecActive?.skKey, 'curse_lr', 'Online tactics must suppress repeat 8C T while frenzy is active');

  const onlineDecInhT = ShellTac.decideMasteryAccurateHeroSkillV43({ ...onlineSnapActive, hasInheritedT: true }, 'balanced', () => true);
  assert.equal(onlineDecInhT?.skKey, 'curse_lr', 'Replaced tactical slot (hasInheritedT) must still fire normally');
}

function verifyDomains1To3MasteriesDefenseAndThreat(mod) {
  const { Core, EnemyAff, Guide, Break, Numbers, PlayerCat } = mod;
  assert.equal(Core.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.length, 21);
  const bannedFakeNames = ['厄运爆发', '三重圣歌', '幻影突袭', '巫咒编织', '圣耀打击', '圣歌轰鸣', '圣洁誓言', '淬毒割裂', '心智迷雾步', '暗影大师', '舍身重斩', '嗜血猛击', '血誓壁垒'];
  for (const m of Core.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const g = Guide.skillGuide[m.masteryId];
    const roles = Guide.skillRoles[m.masteryId];
    const alloc = Break.MASTERY_ALLOC_ORDER_ZH_V43[m.masteryId];
    const blob = `${g.style} ${g.P} ${g.Q} ${g.T} ${g.U} ${g.L} ${g.R} ${Object.values(roles).join(' ')} ${alloc}`;
    for (const bad of bannedFakeNames) {
      assert.equal(blob.includes(bad), false, `Mastery ${m.masteryId} leaked legacy/second skill name "${bad}"`);
    }
    for (const slot of ['P', 'Q', 'T', 'U']) {
      assert.notEqual(roles[slot], m.slots[slot].label, `${m.masteryId}.${slot} skillRole must state purpose`);
      assert.ok(alloc.includes(m.slots[slot].label), `${m.masteryId} alloc order must use canonical ${m.slots[slot].label}`);
    }
  }
  const prev2BL = Break.buildSlotPointPreviewV43({ ...Break.createWikiBaselineContextV43('2B'), branch: 'L' }, 'Q', 5, 1);
  assert.ok(prev2BL.atCur.includes('催化瘟毒') && prev2BL.atCur.includes('不消耗毒层') && !prev2BL.atCur.includes('引爆余毒'));
  assert.ok(Numbers.primaryNumbersHtml(Core.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '2B')).includes('非消耗催化'));

  for (const [legacy, expected] of [['厄运爆发', '宿命崩解'], ['三重圣歌', '三重圣环'], ['幻影突袭', '幽影绝杀'], ['单职宗师深化', '本职精研'], ['双职兼修', '跨职双修'], ['W11', '咒印直铸']]) {
    assert.ok(Core.resolveSearchAliasTermsV47(legacy).includes(expected));
  }
  assert.ok(PlayerCat.playerCatalog({ keyword: '符语' }).length >= 42);

  const mkStatus = (dotStacks) => ({
    frame: 100, stackedModeV46: true, curses: { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 },
    dots: {}, arcaneWardTicks: 0, wardCooldownTicks: 0, electricThornsIcdByEnemyId: {}, dotStacksV46: dotStacks, pendingDeathEventsV46: [],
  });
  const mixed2Plus1 = mkStatus([
    { kind: 'poison', sourceEnemyId: 'e1', sourceName: 'a', attackerLevel: 80, mountSeq: 1, rawTickDamage: 50, remainingFrames: 80, nextTickInFrames: 10 },
    { kind: 'poison', sourceEnemyId: 'e2', sourceName: 'b', attackerLevel: 80, mountSeq: 2, rawTickDamage: 50, remainingFrames: 80, nextTickInFrames: 10 },
    { kind: 'bleed', sourceEnemyId: 'e3', sourceName: 'c', attackerLevel: 80, mountSeq: 3, rawTickDamage: 50, remainingFrames: 80, nextTickInFrames: 10 },
  ]);
  const sameKind3 = mkStatus([
    ...mixed2Plus1.dotStacksV46.slice(0, 2),
    { kind: 'poison', sourceEnemyId: 'e4', sourceName: 'd', attackerLevel: 80, mountSeq: 4, rawTickDamage: 50, remainingFrames: 80, nextTickInFrames: 10 },
  ]);
  const defIn = { uncappedResistances: [0, 0, 0, 0, 0, 0], maxResistances: [50, 75, 75, 75, 75, 75], armor: 0, physDrPct: 0, dotMitigationPct: 0, curseResistPct: 0, cannotBeFrozen: false };
  const gambit72 = { enabled: true, thresholdPct: 72 };
  assert.equal(EnemyAff.stepEnemyStatusFrameV42({ state: sameKind3, heroHp: 72, heroMaxHp: 100, heroDefense: defIn, aliveEnemies: [], antiAffixGambit: gambit72 }).wardActivated, false);
  assert.equal(EnemyAff.stepEnemyStatusFrameV42({ state: mixed2Plus1, heroHp: 71, heroMaxHp: 100, heroDefense: defIn, aliveEnemies: [], antiAffixGambit: gambit72 }).wardActivated, false);
  assert.equal(EnemyAff.stepEnemyStatusFrameV42({ state: sameKind3, heroHp: 71, heroMaxHp: 100, heroDefense: defIn, aliveEnemies: [], antiAffixGambit: gambit72 }).wardActivated, true);

  const wpHell = Core.evaluateWaypointThreatWarningV46(Core.getWaypointByIdV42('wp_a4_diablo'), 'hell', 2);
  const fe = wpHell.highRiskAffixWarnings.find((a) => a.affixId === 'fire_enchanted');
  assert.equal(fe?.delayFrames, 25);
  assert.equal(fe?.shortZh, '1秒熔火余烬');
}

function verifyDomains4To6GearAltarAndOffline(mod) {
  const { Core, OfflineQual, ErrUi } = mod;
  assert.equal(Core.ALL_36_RUNEWORDS_V41.length, 42);
  assert.equal(Core.computeGrailProgressSummaryV41({ discoveredCatalogIds: [] }).totalCatalogCount, 187);
  const modalSrc = fs.readFileSync(path.join(ROOT, 'src/ui-shell/components/SystemModalsAndBanners.tsx'), 'utf8');
  assert.equal(modalSrc.includes('36 条'), false, 'SystemModalsAndBanners.tsx must not claim 36 runewords');

  const baseBody = Core.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'body_armor' && b.maxSockets >= 3);
  const mkNorm = (socCnt) => ({
    itemUid: `n_${socCnt}`, baseId: baseBody.baseId, tier: baseBody.tier, itemLevel: 50, rarity: 'normal',
    catalogRefId: null, setId: null, setPieceId: null, activeRunewordId: null, runewordReqLevel: null, runewordPayload: null,
    maxInitialFp: 0, remainingFp: 0, corrupted: false, corruptionPayload: null, isNaturalT0: false, naturalT0AffixId: null,
    sockets: Array.from({ length: socCnt }, () => ({ kind: 'empty' })), maxSockets: baseBody.maxSockets,
    affixes: [], locked: false, totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 10, dropSalvageDust: 1,
  });
  assert.equal(Core.isSalvageProtectedV41(mkNorm(1)), false);
  assert.equal(Core.isSalvageProtectedV41(mkNorm(2)), true);
  assert.equal(Core.isSalvageProtectedV41({ ...mkNorm(4), rarity: 'magic' }), true);

  const fam = Core.getAffixFamilyByIdV41('v46_aff_dot_mitigation');
  const t3OnlyIlvl = fam.tierReqLevels[2];
  assert.ok(t3OnlyIlvl < fam.tierReqLevels[3]);
  const armorT3 = { ...mkNorm(0), itemUid: 'w11_t3_only', itemLevel: t3OnlyIlvl, rarity: 'magic', maxInitialFp: 20, remainingFp: 20, locked: true };
  const sessW11 = {
    accountId: 'acc_m04', domain: 'normal', slotId: 'slot_1', rev: 1, heroMeta: { createdLogicalMs: 1000 },
    equippedBySlot: {}, mercEquippedBySlot: {}, inventory: [armorT3], stash: [],
    wallet: { gold: 100, arcaneDust: 500, forgeShards: 10, worldstoneEmbers: 0, miasmaEssence: 5, stygianSigil: 2, runes: {}, gems: {}, jewels: [] },
  };
  const qShortGold = Core.quoteW11DirectForgeV46(sessW11, { itemUid: 'w11_t3_only', pool: 'defense', affixId: fam.affixId });
  assert.equal(qShortGold.ok, false);
  assert.equal(qShortGold.errorCode, 'INSUFFICIENT_WALLET');
  assert.equal(qShortGold.guaranteedT3, true);
  assert.equal(qShortGold.eligibleTiers[0]?.probability, 1.0);
  assert.ok(qShortGold.deficitSummaryZh?.includes('金币') && !qShortGold.deficitSummaryZh?.includes('还差 1 枚渊瘴凝粹'));

  for (const code of ['SOCKETED_ITEM_REQUIRES_CONFIRM', 'NO_EMPTY_SOCKET', 'RARITY_NOT_ELIGIBLE_FOR_W11', 'AFFIX_ALREADY_PRESENT_USE_W01', 'ITEM_LEVEL_TOO_LOW_FOR_W11_USE_W01']) {
    assert.equal(/\bW0\d\b|\bW1[01]\b/.test(ErrUi.translateV41ErrorCodeZh(code)), false);
  }

  // Preserved Nightmare 15/5 scope + v4.9.1 Hell 45/15 tiered scope
  const slotOff = {};
  const wpBase = { sourceKind: 'waypoint', waypointId: 'wp_a1_andariel', difficulty: 'nightmare', tormentTier: 0 };
  let wm = 0;
  for (let r = 0; r < 2; r++) {
    for (let w = 1; w <= 5; w++) OfflineQual.recordCommittedWaypointWaveV42(slotOff, { ticks: 50 + r, input: { ...wpBase, waveNumber: w } }, 'fp_1', ++wm);
  }
  assert.equal(OfflineQual.getOfflineQualificationV42(slotOff, { ...wpBase, waveNumber: 1 }, 'fp_1')?.status, 'verifying');
  for (let w = 1; w <= 5; w++) OfflineQual.recordCommittedWaypointWaveV42(slotOff, { ticks: 42, input: { ...wpBase, waveNumber: w } }, 'fp_1', ++wm);
  const qUnlocked = OfflineQual.getOfflineQualificationV42(slotOff, { ...wpBase, waveNumber: 1 }, 'fp_1');
  assert.equal(qUnlocked?.status, 'unlocked');
  assert.equal(qUnlocked?.effectiveSamples?.length, 5);
  assert.equal(qUnlocked?.effectiveSamples?.[0]?.ticks, 42, 'Must keep only latest complete 5 waves');
  assert.equal(OfflineQual.getOfflineQualificationV42(slotOff, { ...wpBase, waveNumber: 1 }, 'fp_2')?.status, 'reverify_build_changed');
  for (let w = 1; w <= 5; w++) OfflineQual.recordCommittedWaypointWaveV42(slotOff, { ticks: 40, input: { ...wpBase, waveNumber: w } }, 'fp_2', ++wm);
  assert.equal(OfflineQual.getOfflineQualificationV42(slotOff, { ...wpBase, waveNumber: 1 }, 'fp_2')?.status, 'unlocked');
}

const { mod, cleanup } = loadM04Bundle();
try {
  verifyT05PersistentLossyAndResonanceMine(mod.Core);
  verifyT04BlessedHammerRecallProbes(mod.Core);
  verifyT04HammerExpertiseRenewal(mod.Core, mod.ExpRt);
  verifyT07SoulSqueezeAndControlRoutes(mod.Core);
  verifyT07BeastCommandAndHighCdrSuppression(mod.Core, mod.Druid8C, mod.ShellTac);
  verifyDomains1To3MasteriesDefenseAndThreat(mod);
  verifyDomains4To6GearAltarAndOffline(mod);
  console.log('[V4.7-M04 Gate GREEN] D04 persistent scheduled-pulse lossy conversion (85 vs 255), 1A/3B->6A fixed-blast exclusivity, 5A expertise renewal + 1-pulse boost, 2C-R/8C cross-class & high-CDR T suppression, and §3.4 6-domain + TXT-01/02/03 invariants ALL PASSED.');
} finally {
  cleanup();
}
