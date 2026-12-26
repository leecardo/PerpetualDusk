#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.6` · V4.4-M06) Deterministic Gate Suite:
 *  1. Bloodsworn (`4A / 4B / 4C`) & Paladin (`5A / 5B`) `T [5]` Continuous + `◆5 / ◆10 / ◆15` Milestones (`T11` 4A >Lv.16 overflow)
 *  2. Assassin (`6A / 6B`) & Ranger (`7A / 7B`) `T [5]` Continuous + Milestones (`7A` non-sunder 50%-Boss res mark & 6m death transfer, `6B` >=1 orb)
 *  3. Druid (`8A / 8B / 8C`) `T [5]` Continuous + Milestones (`8C` 4-tier revive/heal/frenzy/lock AI & `5A/6A/8A/8C` `T12` dry-cast guards)
 *  4. Growth Classifier (`T08`), `+1` Marginal Preview (`T10~T11`), `skillPointBreakdownV43`, `skillGuide` & `masteryNumbers` Pioneer Codex Sync
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function loadBundle(entryRel, virtualName) {
  let esbuild;
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild']) {
    try { esbuild = req(candidate); break; } catch {}
  }
  const res = esbuild.buildSync({
    entryPoints: [path.join(ROOT, entryRel)],
    bundle: true,
    platform: 'neutral',
    format: 'cjs',
    write: false,
    target: 'es2022',
    external: ['virtual:perpetual-dusk-inline-sprites'],
  });
  const mod = { exports: {} };
  vm.runInNewContext(
    res.outputFiles[0].text,
    { module: mod, exports: mod.exports, require: (id) => (id === 'virtual:perpetual-dusk-inline-sprites' ? {} : req(id)) },
    { filename: virtualName },
  );
  return mod.exports;
}

function makeBuild(classId, masteryId, primaryPoints, branch = 'L', overrides = {}) {
  return {
    level: 60,
    normalMilestonesCleared: 5,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints,
    branchChoice: branch,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 60, dex: 60, vit: 80, ene: 60 },
    activeSlotReplacements: [],
    ...overrides,
  };
}

function makeEnemy(id = 'e1', life = 200000, overrides = {}) {
  return {
    id, x: 2, y: 0, life, maxLife: life,
    resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false,
    ...overrides,
  };
}

function castSlotOnce(api, w, slot) {
  let casted = false;
  api.stepFrameV4(w, {
    choose: (ready) => {
      if (!casted && ready(slot)) {
        casted = true;
        return { slot, multiplier: 1 };
      }
      return null;
    },
  });
  assert.equal(casted, true, `Expected slot ${slot} to be ready for ${w.build.primaryMasteryId}`);
  let guard = 0;
  while (w.activeAction && guard < 50) {
    api.stepFrameV4(w, { choose: () => null });
    guard += 1;
  }
}

function test4A4B4CBloodswornTSlots(api) {
  // 4A: T11 overflow >Lv.16 counter bonus, ◆5 +2 Rage / 50F window, ◆10 1x +20F extend, ◆15 FHR immune & -1 Q Rage
  assert.equal(api.compute4AParryChanceV44(16), 0.48);
  assert.equal(api.compute4AParryOverflowCounterBonusV44(16), 0);
  assert.ok(api.compute4AParryOverflowCounterBonusV44(20) > api.compute4AParryOverflowCounterBonusV44(19));

  const w4A16 = api.createInitialBattleWorldV4({
    build: makeBuild('c4_bloodsworn', '4A', { P: 4, Q: 10, T: 15, U: 0 }, 'L'),
    rng: api.createRngStreamsV4(4016), enemies: [makeEnemy('e_parry16')],
  });
  const w4A25 = api.createInitialBattleWorldV4({
    build: makeBuild('c4_bloodsworn', '4A', { P: 4, Q: 10, T: 15, U: 0 }, 'L'),
    rng: api.createRngStreamsV4(4016), enemies: [makeEnemy('e_parry25')],
  });
  w4A25.hero.softSkills = { allSkills: 9 };
  castSlotOnce(api, w4A16, 'T');
  castSlotOnce(api, w4A25, 'T');
  assert.equal(w4A16.hero.secondaryResource, 2, '4A ◆5 must grant +2 Rage');
  assert.equal(api.applyHeroHardControlV43(w4A16, 20), 0, '4A ◆15 parry window must resist hard control');
  const winBefore = w4A16.hero.parry4AWindowEndFrame;
  const evs16 = [];
  api.resolveDefenseReactionV4(w4A16, w4A16.enemies[0], 'on_parry', evs16);
  assert.equal(w4A16.hero.parry4AWindowEndFrame, winBefore + 20, '4A ◆10 first parry must extend window by +20F');
  api.resolveDefenseReactionV4(w4A16, w4A16.enemies[0], 'on_parry', evs16);
  assert.equal(w4A16.hero.parry4AWindowEndFrame, winBefore + 20, '4A ◆10 extension capped at 1x per cast');
  api.resolveDefenseReactionV4(w4A25, w4A25.enemies[0], 'on_parry', []);
  api.resolveDefenseReactionV4(w4A25, w4A25.enemies[0], 'on_parry', []);
  assert.ok((200000 - w4A25.enemies[0].life) > (200000 - w4A16.enemies[0].life), '4A post-Lv.16 overflow must boost parry counter damage');
  w4A16.hero.secondaryResource = 3;
  castSlotOnce(api, w4A16, 'Q');
  assert.equal(w4A16.hero.secondaryResource, 0, '4A ◆15 must discount Q Rage cost from 4 -> 3');

  // 4B: missing life heal, ◆5 +45F bleed extend, ◆10 15% DR, ◆15 <35% +18% execute & 50% Q life refund
  const w4B = api.createInitialBattleWorldV4({
    build: makeBuild('c4_bloodsworn', '4B', { P: 5, Q: 10, T: 15, U: 0 }, 'L'),
    rng: api.createRngStreamsV4(4215),
    enemies: [makeEnemy('e_exec', 100000, { life: 30000, ailments: [{ instanceId: 'bleed_t06_1', element: 'phys', unamplifiedBasePerSec: 80, remainingFrames: 50, dotMultiplier: 1.25 }] })],
  });
  w4B.hero.life = Math.round(w4B.hero.maxLife * 0.5);
  const lifeBeforeT = w4B.hero.life;
  castSlotOnce(api, w4B, 'T');
  assert.ok(w4B.hero.life > lifeBeforeT, '4B T must heal missing life');
  assert.equal(w4B.enemies[0].ailments[0].remainingFrames, 85, '4B ◆5 must extend bleed by +45F (50F - 10F elapsed + 45F = 85F)');
  assert.equal(api.resolveEffectiveHeroGenericDrV44(w4B), 0.15, '4B ◆10 must grant 15% incoming DR');
  castSlotOnce(api, w4B, 'Q');
  assert.ok(w4B.resourceLedger.some((r) => r.sourceId === '4b_crimson_finisher' && r.resource === 'life' && r.kind === 'refund'), '4B ◆15 must refund 50% of next Q paid life');

  // 4C: shockwave slow, ◆5 +2 Rage, ◆10 R charge shorten & L sweep radius +18%, ◆15 +25% armor & FHR immune
  const w4CR = api.createInitialBattleWorldV4({
    build: makeBuild('c4_bloodsworn', '4C', { P: 5, Q: 10, T: 15, U: 0 }, 'R'),
    rng: api.createRngStreamsV4(4315), enemies: [makeEnemy('e_4c')],
  });
  const baseArmor = w4CR.hero.liveArmor;
  castSlotOnce(api, w4CR, 'T');
  assert.equal(w4CR.hero.secondaryResource, 2, '4C ◆5 must grant +2 Rage on landing');
  assert.ok((w4CR.enemies[0].leapSlowPct ?? 0) >= 0.13, '4C T must apply shockwave slow');
  assert.equal(api.resolveEffectiveHeroLiveArmorV44(w4CR), Math.round(baseArmor * 1.25), '4C ◆15 must boost liveArmor by +25%');
  assert.equal(api.applyHeroHardControlV43(w4CR, 20), 0, '4C ◆15 landing window must resist FHR hard control');
  w4CR.hero.secondaryResource = 3;
  let qWindupShort = 0;
  api.stepFrameV4(w4CR, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  qWindupShort = w4CR.activeAction.nextHitFrame - w4CR.activeAction.startFrame;
  assert.ok(qWindupShort <= 10, `4C-R ◆10 must shorten next Q charge frames (got ${qWindupShort})`);
}

function test5A5BPaladinTSlots(api) {
  // 5A: T12 empty-hammer lock, single combined Holy Ring pulse, ◆5 1x +30F lifetime, ◆10 -25F CD & free P, ◆15 10F fast pulses
  const w5A = api.createInitialBattleWorldV4({
    build: makeBuild('c5_paladin', '5A', { P: 5, Q: 10, T: 15, U: 2 }, 'L'),
    rng: api.createRngStreamsV4(5115), enemies: [makeEnemy('e_5a')],
  });
  let emptyTReady = false;
  api.stepFrameV4(w5A, { choose: (r) => { emptyTReady = r('T'); return null; } });
  assert.equal(emptyTReady, false, 'T12: 5A T must be locked against auto dry-cast when 0 hammers exist');
  castSlotOnce(api, w5A, 'P');
  castSlotOnce(api, w5A, 'P');
  const h0 = w5A.persistentObjects.find((o) => o.kind === 'hammer' && !o.terminationReason);
  h0.endFrame -= 40;
  const endBefore = h0.endFrame;
  const hpBeforeRing = w5A.enemies[0].life;
  castSlotOnce(api, w5A, 'T');
  assert.ok(w5A.enemies[0].life < hpBeforeRing, '5A T must emit combined Holy Ring pulse');
  assert.equal(h0.endFrame, endBefore + 30, '5A ◆5 must recover +30F hammer lifetime');
  assert.equal(h0.extendedOnce, true);
  assert.equal(h0.fastPeriodFrames, 10, '5A ◆15 must accelerate next 3 hammer pulses to 10F');
  assert.ok((w5A.cooldownEndFrames['5a_sanctum_shift'] - w5A.frame) <= 100, '5A ◆10 must reduce base CD from 125F -> 100F');
  const manaBeforeFreeP = w5A.hero.mana;
  api.stepFrameV4(w5A, { choose: (r) => (r('P') ? { slot: 'P', multiplier: 1 } : null) });
  assert.ok(w5A.hero.mana >= manaBeforeFreeP && w5A.activeAction?.committedStartupPaid === 0, '5A ◆10 next P forge must cost 0 mana');

  // 5B: L +18%+1%/lv armor & ◆10 next Q +16% vs R -25F CD; ◆5 +1 Verdict, ◆15 12% Holy Shield & +8% all elem res
  const w5BL = api.createInitialBattleWorldV4({
    build: makeBuild('c5_paladin', '5B', { P: 5, Q: 10, T: 15, U: 2 }, 'L'),
    rng: api.createRngStreamsV4(5215), enemies: [makeEnemy('e_5b')],
  });
  w5BL.hero.effectiveResistances = [0, 40, 40, 40, 40, 40];
  const arm0 = w5BL.hero.liveArmor;
  castSlotOnce(api, w5BL, 'T');
  assert.equal(w5BL.hero.secondaryResource, 1, '5B ◆5 must grant +1 Verdict stack');
  assert.ok(api.resolveEffectiveHeroLiveArmorV44(w5BL) > Math.round(arm0 * 1.3), '5B-L T must boost liveArmor');
  assert.ok(w5BL.hero.shield >= Math.round(w5BL.hero.maxLife * 0.11), '5B ◆15 must grant 12% maxLife Holy Shield');
  assert.deepEqual([...api.resolveEffectiveHeroResistancesV44(w5BL)], [0, 48, 48, 48, 48, 48], '5B ◆15 must add +8% all elemental resistances');
}

function test6A6B7A7BAssassinAndRangerTSlots(api) {
  // 6A-R ◆5 empty-field free mine (T12) + fire pen + ◆10 80F CD & Boss retarget + ◆15 +18% deploy speed
  const w6AR0 = api.createInitialBattleWorldV4({
    build: makeBuild('c6_assassin', '6A', { P: 5, Q: 10, T: 4, U: 0 }, 'R'),
    rng: api.createRngStreamsV4(6104), enemies: [makeEnemy('e_m'), makeEnemy('e_boss', 200000, { x: 3, isEliteOrBoss: true })],
  });
  let r0Ready = false;
  api.stepFrameV4(w6AR0, { choose: (r) => { r0Ready = r('T'); return null; } });
  assert.equal(r0Ready, false, 'T12: 6A-R with hard.T < 5 must lock T on empty field');

  const w6AR15 = api.createInitialBattleWorldV4({
    build: makeBuild('c6_assassin', '6A', { P: 5, Q: 10, T: 15, U: 0 }, 'R'),
    rng: api.createRngStreamsV4(6115), enemies: [makeEnemy('e_m'), makeEnemy('e_boss', 200000, { x: 3, isEliteOrBoss: true })],
  });
  castSlotOnce(api, w6AR15, 'T');
  const freeMines = w6AR15.persistentObjects.filter((o) => o.kind === 'mine' && !o.terminationReason);
  assert.equal(freeMines.length, 1, 'T12: 6A-R ◆5 must freely deploy 1 mine on empty field');
  assert.equal(freeMines[0].pos.x, 3, '6A ◆10 must focus/retarget onto Elite/Boss');
  assert.ok((freeMines[0].bonusDetonatePenetrationPct ?? 0) >= 8, '6A-R T must grant mine Fire penetration');
  assert.equal(api.resolveHeroEffectiveSpeedsV44(w6AR15).deploySpeedPct, (w6AR15.hero.deploySpeedPct ?? 0) + 18, '6A ◆15 must grant +18% deploySpeedPct');

  // 6B: dodge bonus, ◆5 +1 Orb, ◆10 +10% retain (strictly >= 1 orb consumed!), ◆15 chill cleanse & +15% kick
  const w6B = api.createInitialBattleWorldV4({
    build: makeBuild('c6_assassin', '6B', { P: 5, Q: 10, T: 15, U: 15 }, 'R'),
    rng: api.createRngStreamsV4(6215), enemies: [makeEnemy('e_6b')],
  });
  w6B.hero.chilledUntil = 99;
  w6B.hero.secondaryResource = 5;
  castSlotOnce(api, w6B, 'T');
  assert.equal(w6B.hero.secondaryResource, 6, '6B ◆5 must grant +1 Phoenix Orb');
  assert.equal(w6B.hero.chilledUntil, 0, '6B ◆15 must cleanse self chill');
  assert.ok(api.resolveEffectiveHeroDodgeChanceV44(w6B) >= 0.20, '6B T must grant dodge bonus');
  castSlotOnce(api, w6B, 'Q');
  assert.ok(w6B.hero.lastConsumedOrbs >= 1, '6B Q must strictly consume >= 1 orb even with ◆10 +10% retain');

  // 7A: -8%..-20% non-sunder mark, 50% on Boss, ◆5 +1 Aim (hard-point gated T06!), ◆10 6m death transfer
  const w7ASoft = api.createInitialBattleWorldV4({
    build: makeBuild('c7_ranger', '7A', { P: 4, Q: 10, T: 0, U: 0 }, 'R'),
    rng: api.createRngStreamsV4(7100), enemies: [makeEnemy('e_imm', 50000, { resistances: [0, 100, 0, 0, 0, 0] })],
  });
  w7ASoft.hero.softSkills = { allSkills: 10 };
  castSlotOnce(api, w7ASoft, 'T');
  assert.equal(w7ASoft.hero.secondaryResource, 0, 'T06: +10 soft skills with hard.T=0 must NOT unlock 7A ◆5 +1 Aim');
  assert.equal(api.resolveSubEntityDamageAgainstEnemyV4(w7ASoft, w7ASoft.enemies[0], 500, 'fire', undefined, false), 0, '7A mark must NEVER sunder 100% immunity');

  const w7A10 = api.createInitialBattleWorldV4({
    build: makeBuild('c7_ranger', '7A', { P: 5, Q: 10, T: 15, U: 0 }, 'R'),
    rng: api.createRngStreamsV4(7115),
    enemies: [
      makeEnemy('add_1', 1000, { x: 2, y: 0 }),
      makeEnemy('boss_2', 200000, { x: 5, y: 0, isEliteOrBoss: true, resistances: [20, 20, 20, 20, 20, 20] }),
    ],
  });
  castSlotOnce(api, w7A10, 'T');
  assert.equal(w7A10.hero.secondaryResource, 1, '7A ◆5 must grant +1 Aim');
  const addDebuff = w7A10.enemies[0].preyMarkResDebuffPct;
  w7A10.enemies[0].life = 0;
  api.settleEnemyDeathV4(w7A10, w7A10.enemies[0]);
  assert.equal(w7A10.enemies[1].markedPrey, true, '7A ◆10 must transfer mark to Boss within 6m on death');
  assert.ok(Math.abs((w7A10.enemies[1].preyMarkResDebuffPct ?? 0) - addDebuff * 0.5) < 1e-4, 'Transferred mark onto Boss must recalculate 50% Boss factor');

  // 7B: next 3 throws speed + split/return retention, ◆5 +1 Momentum, ◆10 R caught-axe + 8 mana refund, ◆15 80F CD & single-target +16%
  const w7BR = api.createInitialBattleWorldV4({
    build: makeBuild('c7_ranger', '7B', { P: 5, Q: 10, T: 15, U: 0 }, 'R'),
    rng: api.createRngStreamsV4(7215), enemies: [makeEnemy('solo_7b')],
  });
  w7BR.hero.mana = 30;
  castSlotOnce(api, w7BR, 'T');
  assert.equal(w7BR.hero.pending7BTetherActionsQuota, 3, '7B T must empower next 3 throws');
  assert.equal(w7BR.hero.secondaryResource, 2, '7B-R ◆5 (+1) + ◆10 caught-axe (+1) must grant 2 Momentum');
  assert.ok(w7BR.resourceLedger.some((r) => r.sourceId === '7b_tether_guide' && r.kind === 'refund'), '7B-R ◆10 must refund 8 mana');
}

function test8A8B8CDruidTSlotsAndAutoTactics(api) {
  // 8A: T12 empty-field lock, next 2 pulses boost, ◆5 1x +25F extend, ◆10 complementary overlap field, ◆15 14% in-field DR
  const w8A = api.createInitialBattleWorldV4({
    build: makeBuild('c8_druid', '8A', { P: 5, Q: 10, T: 15, U: 0 }, 'L'),
    rng: api.createRngStreamsV4(8115), enemies: [makeEnemy('e_8a', 200000, { x: 2.5, y: 0 })],
  });
  let empty8AReady = false;
  api.stepFrameV4(w8A, { choose: (r) => { empty8AReady = r('T'); return null; } });
  assert.equal(empty8AReady, false, 'T12: 8A T must lock when 0 cataclysm fields exist');
  castSlotOnce(api, w8A, 'P'); // spawns single 'phys' wind field
  const windF = w8A.persistentObjects[0];
  windF.endFrame -= 35;
  const endBefore = windF.endFrame;
  castSlotOnce(api, w8A, 'T');
  assert.equal(windF.endFrame, endBefore + 25, '8A ◆5 must recover +25F field lifetime once');
  const active8A = w8A.persistentObjects.filter((o) => o.maxCountGroup === '8a_cataclysm_fields' && !o.terminationReason);
  assert.equal(active8A.length, 2, '8A ◆10 on single-element field must spawn 1 complementary field');
  assert.ok(active8A.some((f) => f.element === 'phys') && active8A.some((f) => f.element === 'fire'));
  assert.equal(api.resolveEffectiveHeroGenericDrV44(w8A), 0.14, '8A ◆15 must grant 14% DR while standing inside own field');

  // 8B: roar enemy attack debuff, ◆5 +1 Ferocity & 4% heal, ◆10 Wolf +14% Claw IAS / Bear Earthshaker Shield, ◆15 uninterruptible full-Ferocity Q
  const w8BL = api.createInitialBattleWorldV4({
    build: makeBuild('c8_druid', '8B', { P: 5, Q: 10, T: 15, U: 0 }, 'L'),
    rng: api.createRngStreamsV4(8215), enemies: [makeEnemy('e_8b')],
  });
  w8BL.hero.life = Math.round(w8BL.hero.maxLife * 0.6);
  const life0 = w8BL.hero.life;
  castSlotOnce(api, w8BL, 'T');
  assert.equal(w8BL.hero.secondaryResource, 1, '8B ◆5 must grant +1 Ferocity');
  assert.ok(w8BL.hero.life > life0, '8B ◆5 must heal 4% maxLife');
  assert.ok((w8BL.enemies[0].roarAttackDebuffRatio ?? 0) >= 0.09, '8B T must debuff nearby enemy attack damage');
  assert.equal(api.resolveHeroEffectiveSpeedsV44(w8BL).clawLocalIasPct, 14, '8B-L ◆10 must grant +14% Claw IAS');
  w8BL.hero.secondaryResource = w8BL.hero.secondaryResourceMax;
  api.stepFrameV4(w8BL, { choose: (r) => (r('Q') ? { slot: 'Q', multiplier: 1 } : null) });
  assert.equal(w8BL.activeAction.interruptibleFrames, false, '8B ◆15 full-Ferocity Q must be uninterruptible');
  assert.equal(api.applyHeroHardControlV43(w8BL, 20), 0, '8B ◆15 full-Ferocity Q must resist FHR hard control while executing');

  // 8C: T02 Lv.1 exact 85% revive, 4-Tier AI (① downed -> revive, ② injured <60% -> heal, ③ ◆15 Boss Frenzy +12% IAS, ④ 0 beasts -> lock)
  assert.equal(api.compute8CReviveLifeRatioV44(1), 0.85, 'T02: 8C Lv.1 revive ratio must stay exact 85%');
  const w8CEmpty = api.createInitialBattleWorldV4({
    build: makeBuild('c8_druid', '8C', { P: 5, Q: 10, T: 15, U: 0 }, 'L'),
    rng: api.createRngStreamsV4(8300), enemies: [makeEnemy('e_8c0')],
  });
  w8CEmpty.hero.summonCap = 0;
  w8CEmpty.companions.length = 0;
  api.stepFrameV4(w8CEmpty);
  assert.notEqual(w8CEmpty.activeAction?.skillId, '8c_nature_revive', 'T12 ④: 8C with 0 beasts must lock T against dry-cast');

  const w8CHeal = api.createInitialBattleWorldV4({
    build: makeBuild('c8_druid', '8C', { P: 5, Q: 10, T: 10, U: 2 }, 'L'),
    rng: api.createRngStreamsV4(8310), enemies: [makeEnemy('e_8ch')],
  });
  api.ensure8CPackRosterV43(w8CHeal, api.evaluateSkillPoolsV4(w8CHeal.build));
  w8CHeal.companions[0].life = Math.round(w8CHeal.companions[0].maxLife * 0.40);
  w8CHeal.companions[1].life = Math.round(w8CHeal.companions[1].maxLife * 0.45);
  const hp0 = w8CHeal.companions[0].life;
  const hp1 = w8CHeal.companions[1].life;
  api.stepFrameV4(w8CHeal);
  assert.equal(w8CHeal.activeAction?.skillId, '8c_nature_revive', 'T12 ②: 8C AI must auto-cast T to heal injured beasts (<60% HP) with 0 downed');
  assert.ok(w8CHeal.companions[0].life > hp0 && w8CHeal.companions[1].life > hp1, '8C ◆10 must heal up to 2 injured beasts');
  assert.equal(w8CHeal.companions[0].damageReductionRatio, 0.22, '8C ◆5 must grant 22% DR to healed beasts');

  const w8CFrenzy = api.createInitialBattleWorldV4({
    build: makeBuild('c8_druid', '8C', { P: 5, Q: 10, T: 15, U: 2 }, 'L'),
    rng: api.createRngStreamsV4(8315), enemies: [makeEnemy('e_boss8c', 200000, { isEliteOrBoss: true })],
  });
  api.ensure8CPackRosterV43(w8CFrenzy, api.evaluateSkillPoolsV4(w8CFrenzy.build));
  api.stepFrameV4(w8CFrenzy);
  assert.equal(w8CFrenzy.activeAction?.skillId, '8c_nature_revive', 'T12 ③: 8C ◆15 AI must auto-cast Pack Frenzy on Boss when all beasts healthy');
  assert.equal(w8CFrenzy.companions[0].frenzyIasPct, 12, '8C ◆15 must grant +12% beast attack speed');
}

function testUiClassifierMarginalAndCodexSync(api, breakdown, guide, numbers) {
  // T08: 6A-L Lv.2 -> interval_growth (+2 levels)
  const g6a = api.classifySkillGrowthStateV44({
    masteryId: '6A', slot: 'T', branch: 'L', unlocked: true, hardPoints: 1, effectiveLevel: 2,
  });
  assert.equal(g6a.state, 'interval_growth', 'T08: 6A-L Lv.2 must return interval_growth');
  assert.equal(g6a.nextJumpDeltaLevels, 2);

  const m06Ids = [
    ['c4_bloodsworn', '4A'], ['c4_bloodsworn', '4B'], ['c4_bloodsworn', '4C'],
    ['c5_paladin', '5A'], ['c5_paladin', '5B'],
    ['c6_assassin', '6A'], ['c6_assassin', '6B'],
    ['c7_ranger', '7A'], ['c7_ranger', '7B'],
    ['c8_druid', '8A'], ['c8_druid', '8B'], ['c8_druid', '8C'],
  ];
  for (const [cls, mId] of m06Ids) {
    // T10 & T11: +1 marginal gain positive across T=15 -> 16 (incl. 4A post-Lv.16 overflow!)
    const panel = api.evaluateV4BuildPreviewPanel({
      compileInput: { build: makeBuild(cls, mId, { P: 5, Q: 10, T: 15, U: 2 }, 'L') },
      previewSlot: 'T',
    });
    const tRow = panel.plusOneMarginalRows.find((r) => r.targetKey === 'primary:T');
    assert.ok(tRow && tRow.deltaValue > 0, `T10/T11: ${mId} T-slot at hard.T=15 must have positive +1 marginal delta (got ${tRow?.deltaValue})`);

    const ctx = breakdown.createWikiBaselineContextV43(mId);
    const prev = breakdown.buildSlotPointPreviewV43(ctx, 'T', 1, 2);
    assert.equal(prev.allocBadge, '◆5/10/15阶', `${mId} T-slot badge must be ◆5/10/15阶`);
    assert.equal(prev.atCur.includes('固定效果') || prev.atCur.includes('加点不提升'), false, `${mId} T preview must have zero stale fixed-effect text`);
    assert.equal(guide.skillGuide[mId].T.includes('点1点即可'), false, `${mId} skillGuide.T must have zero stale 1-point text`);

    const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === mId);
    const html = numbers.primaryNumbersHtml(pm);
    assert.doesNotMatch(html, /undefined|NaN|没有独立逐级系数|T无独立逐级系数/);
  }
}

const hygiene = runV4HygieneAudit(ROOT);
assert.equal(hygiene.violations.length, 0, `Hygiene violations:\n${hygiene.violations.join('\n')}`);

const api = loadBundle('src/core-sim/v4/index.ts', 'v44-06-coresim.cjs');
const breakdown = loadBundle('src/ui-shell/controllers/skillPointBreakdownV43.ts', 'v44-06-breakdown.cjs');
const guide = loadBundle('src/ui-shell/controllers/skillGuide.ts', 'v44-06-guide.cjs');
const numbers = loadBundle('src/ui-shell/controllers/masteryNumbers.ts', 'v44-06-numbers.cjs');

test4A4B4CBloodswornTSlots(api);
test5A5BPaladinTSlots(api);
test6A6B7A7BAssassinAndRangerTSlots(api);
test8A8B8CDruidTSlotsAndAutoTactics(api);
testUiClassifierMarginalAndCodexSync(api, breakdown, guide, numbers);

console.log('[V4.4-M06 Gate PASSED] 12 Masteries (4A..5B & 6A..8C) T-Slot Continuous + 5/10/15 Milestones, T06/T08/T10~T12 & Pioneer Codex Sync 100% GREEN.');
process.exit(0);
