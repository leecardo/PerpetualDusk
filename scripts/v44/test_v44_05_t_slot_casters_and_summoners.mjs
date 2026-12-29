#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.5` · V4.4-M05) Deterministic Gate Suite:
 *  1. `skillPools.ts` T-Slot `5 / 10 / 15` Hard-Point Milestone Contract (`T01~T07`, `T09`)
 *  2. `8C-P` Hunter Mark Continuous Scaling (`18%..30%`) + `P <-> Q` `+3%/+6%/+9%` Cross-Slot Synergy
 *  3. 6 Caster & Summoner `T [5]` Stage-Based Growth & Synced Auto-Tactics AI (`1A / 1B / 2A / 2B / 3A / 3B`, `T12`)
 *  4. UI Growth Classifier (`classifySkillGrowthStateV44`), `+1` Marginal Preview & `skillPointBreakdownV43` Sync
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
    allocatedAttributes: { str: 40, dex: 40, vit: 80, ene: 100 },
    activeSlotReplacements: [],
    ...overrides,
  };
}

function makeEnemy(id = 'e1', life = 200000, overrides = {}) {
  return {
    id,
    x: 2,
    y: 0,
    life,
    maxLife: life,
    resistances: [0, 0, 0, 0, 0, 0],
    ailments: [],
    deathSettled: false,
    ...overrides,
  };
}

function castSlotOnce(api, w, slot) {
  let casted = false;
  api.stepFrameV4(w, {
    emitStageProjection: true,
    choose: (ready) => {
      if (!casted && ready(slot)) {
        casted = true;
        return { slot, multiplier: 1 };
      }
      return null;
    },
  });
  return casted;
}

function drainActionAndProjectiles(api, w, maxFrames = 30) {
  for (let i = 0; i < maxFrames && (w.activeAction || w.projectiles.length > 0); i++) {
    api.stepFrameV4(w, { emitStageProjection: false, choose: () => null });
  }
}

function verifySkillPoolsTMilestonesAndT09(api) {
  // T01: totalPrimaryHard === 3 -> T locked, effLv = 0, tier = 0, uncastable
  const b3 = makeBuild('c1_elementalist', '1A', { P: 2, Q: 1, T: 0, U: 0 });
  const p3 = api.evaluateSkillPoolsV4(b3);
  assert.equal(p3.slotUnlocked.T, false, 'T01: 3 primary hard pts must keep T locked');
  assert.equal(p3.effectiveSlotLevels.T, 0);
  assert.equal(p3.tacticalMilestoneTier, 0);
  const wLocked = api.createInitialBattleWorldV4({ build: b3, rng: api.createRngStreamsV4(501), enemies: [makeEnemy()] });
  assert.equal(castSlotOnce(api, wLocked, 'T'), false, 'T01: locked T slot must not commit');

  // T02 & T06: totalPrimaryHard === 4 && hard.T === 0 -> unlocked Lv.1; +10 allSkills -> Lv.11 continuous, tier = 0
  const b4 = makeBuild('c1_elementalist', '1A', { P: 2, Q: 2, T: 0, U: 0 });
  const p4 = api.evaluateSkillPoolsV4(b4);
  assert.equal(p4.slotUnlocked.T, true, 'T02: 4 primary hard pts must unlock T at Lv.1');
  assert.equal(p4.effectiveSlotLevels.T, 1);
  assert.equal(p4.tacticalMilestoneTier, 0);

  const pSoft = api.evaluateSkillPoolsV4(b4, { allSkills: 10 });
  assert.equal(pSoft.effectiveSlotLevels.T, 11, 'T06: soft skills must raise continuous effective level to 11');
  assert.equal(pSoft.tacticalMilestoneTier, 0, 'T06: soft skills must NEVER unlock 5/10/15 tactical milestones');

  // T03~T05: 4->5, 9->10, 14->15 exact hard-point transitions
  const tierAt = (t) => api.evaluateSkillPoolsV4(makeBuild('c1_elementalist', '1A', { P: 4, Q: 4, T: t, U: 0 })).tacticalMilestoneTier;
  assert.deepEqual([tierAt(4), tierAt(5), tierAt(9), tierAt(10), tierAt(14), tierAt(15), tierAt(20)], [0, 5, 5, 10, 10, 15, 15]);

  // T07: 1 + 20 + 25 = 46 -> strictly capped at Lv.40
  const pCap = api.evaluateSkillPoolsV4(makeBuild('c1_elementalist', '1A', { P: 10, Q: 10, T: 20, U: 10 }), { allSkills: 25 });
  assert.equal(pCap.effectiveSlotLevels.T, 40, 'T07: effective T level must cap at 40');

  // T09: Active replacesSlot:'T' inheritance deactivates native T & native milestones, applies +2%/pt & -8/-15/-20% CDR
  const bInh = makeBuild('c1_elementalist', '1A', { P: 10, Q: 15, T: 15, U: 10 }, 'L', {
    secondary: { kind: 'dual_class', secondaryClassId: 'c3_astromancer', secondaryMasteryId: '3B', inheritanceChoiceId: '3b_inh_gravity', transmutationChannels: [] },
    secondaryPoints: { r: 5, t: 0, inh: 10, k: 0 },
  });
  const pInh = api.evaluateSkillPoolsV4(bInh, { allSkills: 8 });
  assert.equal(pInh.tacticalMilestoneTier, 0, 'T09: replaced T slot must suppress native tacticalMilestoneTier to 0');
  const wInh = api.createInitialBattleWorldV4({ build: bInh, rng: api.createRngStreamsV4(509), enemies: [makeEnemy()] });
  wInh.hero.softSkills = { allSkills: 8 };
  assert.equal(castSlotOnce(api, wInh, 'T'), true);
  assert.equal(wInh.enemies[0].shockStacks ?? 0, 0, 'T09: native 1A shock must not fire when replaced by 3b_inh_gravity');
  assert.equal(wInh.cooldownEndFrames['1a_lightning_rod'] - wInh.frame, Math.round(140 * 0.8), 'T09: 15 hard T must apply -20% CDR to 140F');
}

function verify8CHunterMarkAndPQSynergy(api) {
  assert.equal(api.computeHunterMarkFocusMultV44(1), 1.18);
  assert.equal(api.computeHunterMarkFocusMultV44(11), 1.23);
  assert.equal(api.computeHunterMarkFocusMultV44(25), 1.30);
  assert.equal(api.computeHunterMarkFocusMultV44(40), 1.30);

  const measure8CStampede = (hardP, softAll = 0) => {
    const b = makeBuild('c8_druid', '8C', { P: hardP, Q: 20, T: 1, U: 5 }, 'L');
    const w = api.createInitialBattleWorldV4({ build: b, rng: api.createRngStreamsV4(830), enemies: [makeEnemy('boss', 500000)] });
    if (softAll > 0) w.hero.softSkills = { allSkills: softAll };
    castSlotOnce(api, w, 'P');
    drainActionAndProjectiles(api, w);
    const beforeQ = w.enemies[0].life;
    castSlotOnce(api, w, 'Q');
    return beforeQ - w.enemies[0].life;
  };

  // Compare P=4 (effLv=5, mark=1.20, syn=1.00) vs P=5 (effLv=6, mark=1.205, syn=1.03)
  const d4 = measure8CStampede(4);
  const d5 = measure8CStampede(5);
  const expectedRatio4To5 = (1.205 * 1.03) / (1.20 * 1.00);
  assert.ok(Math.abs(d5 / d4 - expectedRatio4To5) < 0.003, `8C P=4->5 must combine mark growth + 3% Q synergy: ${d5}/${d4}`);

  // At Lv.25+ mark caps at 1.30, so soft=25 with P=4->5->10->15 isolates pure +3%/+6%/+9% Q cross-synergy!
  const s0 = measure8CStampede(4, 25);
  const s3 = measure8CStampede(5, 25);
  const s6 = measure8CStampede(10, 25);
  const s9 = measure8CStampede(15, 25);
  assert.ok(Math.abs(s3 / s0 - 1.03) < 0.002 && Math.abs(s6 / s0 - 1.06) < 0.002 && Math.abs(s9 / s0 - 1.09) < 0.002);
}

function verify1AAnd1BCasterTSlots(api) {
  // 1A: T06 soft=10 at hard.T=0 -> 2 stacks, 130F expiry, G(11) > G(1) direct lightning; hard.T=5 -> 3 stacks; hard.T=10 -> 125F & +12 mana; hard.T=15 -> +16% lone Q refract
  const run1AT = (hardT, softAll = 0, enemyCount = 1) => {
    const enemies = Array.from({ length: enemyCount }, (_, i) => makeEnemy(`e${i}`, 300000, { x: 2 + i * 2, y: 0 }));
    const w = api.createInitialBattleWorldV4({
      build: makeBuild('c1_elementalist', '1A', { P: 5, Q: 15, T: hardT, U: 5 }, 'L'),
      rng: api.createRngStreamsV4(1101),
      enemies,
    });
    w.hero.globalCritChance = -1;
    w.hero.weaponMainCrit = 0;
    if (softAll > 0) w.hero.softSkills = { allSkills: softAll };
    w.hero.mana = 100;
    w.hero.manaRegenPerSec = 0;
    castSlotOnce(api, w, 'T');
    return w;
  };

  const w1ALv1 = run1AT(0, 0);
  const w1ASoft10 = run1AT(0, 10);
  const w1AHard5 = run1AT(5, 0);
  const w1AHard10 = run1AT(10, 0);
  assert.equal(w1ALv1.enemies[0].shockStacks, 2);
  assert.equal(w1ASoft10.enemies[0].shockStacks, 2, 'T06: +10 soft skills at hard.T=0 must keep shock stacks at 2');
  assert.equal(w1AHard5.enemies[0].shockStacks, 3, '1A ◆5 must apply 3 shock stacks in one cast');
  assert.ok((300000 - w1ASoft10.enemies[0].life) > (300000 - w1ALv1.enemies[0].life) * 1.45, '1A T direct hit must scale with G(effLv)');
  assert.equal(w1ASoft10.enemies[0].shockExpireFrame - w1ASoft10.frame, 130);
  assert.equal(w1AHard10.cooldownEndFrames['1a_lightning_rod'] - w1AHard10.frame, 125);
  assert.equal(w1AHard10.hero.mana, 100 - 14 + 12, '1A ◆10 must pay 14 and refund 12 mana');

  // Verify shock expiry clears stacks
  for (let i = 0; i < 102; i++) api.stepFrameV4(w1ALv1, { emitStageProjection: false, choose: () => null });
  assert.equal(w1ALv1.enemies[0].shockStacks, 0, '1A shock stacks must clear after shockExpireFrame');

  // 1A ◆15 single-target +2 refraction quota (single consumption)
  const w1A15 = run1AT(15, 0, 1);
  assert.equal(w1A15.hero.pending1ASingleRefractQuota, 2);
  w1A15.enemies[0].shockStacks = 0;
  drainActionAndProjectiles(api, w1A15);
  const beforeQ1 = w1A15.enemies[0].life;
  castSlotOnce(api, w1A15, 'Q');
  drainActionAndProjectiles(api, w1A15);
  const q1Dmg = beforeQ1 - w1A15.enemies[0].life;
  w1A15.enemies[0].shockStacks = 0;
  const beforeQ2 = w1A15.enemies[0].life;
  castSlotOnce(api, w1A15, 'Q');
  drainActionAndProjectiles(api, w1A15);
  const q2Dmg = beforeQ2 - w1A15.enemies[0].life;
  assert.ok(Math.abs(q1Dmg / q2Dmg - 1.16) < 0.005, `1A ◆15 next 1 Q must deal +16% (<=18%) and consume quota: ${q1Dmg} vs ${q2Dmg}`);

  // 1B: Penetration (+0.45%*effLv, cap 14%), ◆5 0-mana + 8% refund, ◆10 +45% sub-segment, ◆15 100F CD + 2s +8% Fire/Cold res
  const w1B = api.createInitialBattleWorldV4({
    build: makeBuild('c1_elementalist', '1B', { P: 5, Q: 15, T: 15, U: 5 }, 'L'),
    rng: api.createRngStreamsV4(1201),
    enemies: [makeEnemy('resBoss', 400000, { resistances: [0, 50, 50, 0, 0, 0] })],
  });
  w1B.hero.globalCritChance = -1;
  w1B.hero.mana = 0;
  w1B.hero.manaRegenPerSec = 0;
  w1B.hero.effectiveResistances = [20, 60, 72, 20, 20, 20];
  w1B.hero.maxResCaps = [75, 75, 75, 75, 75, 75];
  assert.equal(castSlotOnce(api, w1B, 'T'), true, '1B ◆5 must be castable at 0 mana');
  assert.ok(Math.abs(w1B.hero.mana - w1B.hero.maxMana * 0.08) < 1e-6, '1B ◆5 must refund 8% usableMaxMana');
  assert.equal(w1B.cooldownEndFrames['1b_phase_shift'] - w1B.frame, 100, '1B ◆15 must reduce base CD 125F -> 100F');
  assert.deepEqual([...api.resolveEffectiveHeroResistancesV44(w1B).slice(1, 3)], [68, 75], '1B ◆15 +8% Fire/Cold res must clamp at maxResCaps');
  assert.equal(w1B.hero.pending1BPhasePenetration, api.compute1BPhasePenetrationPctV44(16));
  assert.equal(w1B.hero.pending1BSubSegmentBoost, 0.45);
  w1B.hero.mana = 120;
  drainActionAndProjectiles(api, w1B);
  const before1BQ1 = w1B.enemies[0].life;
  castSlotOnce(api, w1B, 'Q');
  drainActionAndProjectiles(api, w1B);
  const dmg1BQ1 = before1BQ1 - w1B.enemies[0].life;
  assert.equal(w1B.hero.pending1BPhasePenetration, 0, '1B penetration must be single-cast consumed');
  assert.equal(w1B.hero.pending1BSubSegmentBoost, 0, '1B ◆10 sub-segment boost must be single-cast consumed');
  const before1BQ2 = w1B.enemies[0].life;
  castSlotOnce(api, w1B, 'Q');
  drainActionAndProjectiles(api, w1B);
  const dmg1BQ2 = before1BQ2 - w1B.enemies[0].life;
  assert.ok(dmg1BQ1 > dmg1BQ2 * 1.18, `1B primed Q (${dmg1BQ1}) must exceed unprimed Q (${dmg1BQ2})`);
}

function verify2AUndeadCommandTSlot(api) {
  // 2A: 0-pt skeleton sacrifice works; 5-pt recast 18% DR & sacrifice +3 bone; 10-pt Golem sacrifice; 15-pt L 0-bone recruit & R 50% mana + 14% Bone Shield (0 skeletons!)
  const w2AL0 = api.createInitialBattleWorldV4({
    build: makeBuild('c2_necromancer', '2A', { P: 4, Q: 10, T: 0, U: 2 }, 'L', { activeSlotReplacements: ['rep_2a_active_sacrifice'] }),
    rng: api.createRngStreamsV4(2101),
    enemies: [makeEnemy()],
  });
  w2AL0.hero.secondaryResource = 1;
  castSlotOnce(api, w2AL0, 'Q');
  drainActionAndProjectiles(api, w2AL0);
  assert.ok(w2AL0.companions.some((u) => u.category === 'Undead'), '2A-L must summon skeletons');
  const skelBefore = w2AL0.companions.filter((u) => u.category === 'Undead').length;
  castSlotOnce(api, w2AL0, 'T');
  assert.equal(w2AL0.companions.filter((u) => u.category === 'Undead').length, skelBefore - 1, 'OldSave C: 2A hard.T=0 must allow sacrificing skeleton');
  assert.equal(w2AL0.hero.secondaryResource, 2);

  // 2A ◆5 Bone Recast 18% companion DR
  const w2AMend = api.createInitialBattleWorldV4({
    build: makeBuild('c2_necromancer', '2A', { P: 2, Q: 10, T: 5, U: 2 }, 'L'),
    rng: api.createRngStreamsV4(2102),
    enemies: [makeEnemy()],
  });
  w2AMend.hero.secondaryResource = 1;
  castSlotOnce(api, w2AMend, 'Q');
  drainActionAndProjectiles(api, w2AMend);
  const guard = w2AMend.companions.find((u) => u.category === 'Undead');
  guard.life = 10;
  castSlotOnce(api, w2AMend, 'T');
  const hpAfterMend = guard.life;
  api.applyDamageToCompanionV4(guard, 100, w2AMend.frame + 1);
  assert.ok(Math.abs((hpAfterMend - guard.life) - 82) < 1e-6, '2A ◆5 Bone Recast must grant 18% DR for 2.5s');

  // 2A-R Golem sacrifice: blocked at T=9 (unawakened, total=19), unlocked at T=10, and at T=15 refunds 8 mana + 14% Bone Shield + 0 skeletons
  const mk2AR = (hardT) => api.createInitialBattleWorldV4({
    build: makeBuild('c2_necromancer', '2A', { P: 1, Q: 9, T: hardT, U: 0 }, 'R', { activeSlotReplacements: ['rep_2a_active_sacrifice'] }),
    rng: api.createRngStreamsV4(2103),
    enemies: [makeEnemy()],
  });
  const w2AR9 = mk2AR(9);
  w2AR9.hero.secondaryResource = 1;
  castSlotOnce(api, w2AR9, 'Q');
  drainActionAndProjectiles(api, w2AR9);
  assert.equal(w2AR9.companions.filter((u) => u.role === 'golem').length, 1);
  w2AR9.hero.manaRegenPerSec = 0;
  const before = w2AR9.hero.mana;
  assert.equal(castSlotOnce(api, w2AR9, 'T'), false, 'ineligible golem cannot pay for a hidden recast');
  assert.equal(w2AR9.hero.mana, before);
  assert.equal(w2AR9.companions[0].damageReductionRatio ?? 0, 0);
  assert.equal(w2AR9.companions.filter((u) => u.role === 'golem').length, 1, '2A T=9 unawakened must NOT sacrifice Golem');

  const w2AR15 = mk2AR(15);
  w2AR15.hero.manaRegenPerSec = 0;
  const mana = w2AR15.hero.mana;
  assert.equal(castSlotOnce(api, w2AR15, 'T'), false, 'no undead to sacrifice');
  assert.equal(w2AR15.hero.mana, mana);
  w2AR15.hero.secondaryResource = 1;
  castSlotOnce(api, w2AR15, 'Q');
  drainActionAndProjectiles(api, w2AR15);
  w2AR15.hero.mana = 50;
  w2AR15.enemies.push(makeEnemy('focus'));
  w2AR15.hero.retargeted6ATargetId = 'focus';
  const [first, focus] = w2AR15.enemies;
  const hp = [first.life, focus.life];
  castSlotOnce(api, w2AR15, 'T');
  assert.ok(focus.life < hp[1] && first.life === hp[0], 'sacrifice must hit the selected target, not the first enemy');
  assert.equal(w2AR15.companions.filter((u) => u.category === 'Undead').length, 0, '2A-R ◆15 must sacrifice Golem and spawn ZERO skeletons');
  assert.equal(w2AR15.hero.secondaryResource, 3, '2A ◆5+ sacrifice must refund 3 bone stock');
  assert.equal(w2AR15.hero.mana, 50 - 10 + 8, '2A-R ◆15 Golem sacrifice must pay 10 and refund 8 mana (50% of Q=16)');
  assert.equal(w2AR15.hero.shield, Math.round(w2AR15.hero.maxLife * 0.14), '2A-R ◆15 must grant 14% maxLife Bone Shield');

  // 2A-L ◆15 0-bone recruit within 2.5s
  const w2AL15 = api.createInitialBattleWorldV4({
    build: makeBuild('c2_necromancer', '2A', { P: 2, Q: 10, T: 15, U: 2 }, 'L', { activeSlotReplacements: ['rep_2a_active_sacrifice'] }),
    rng: api.createRngStreamsV4(2104),
    enemies: [makeEnemy()],
  });
  w2AL15.hero.secondaryResource = 1;
  castSlotOnce(api, w2AL15, 'Q');
  drainActionAndProjectiles(api, w2AL15);
  castSlotOnce(api, w2AL15, 'T');
  drainActionAndProjectiles(api, w2AL15);
  w2AL15.hero.secondaryResource = 0;
  castSlotOnce(api, w2AL15, 'Q');
  assert.ok(w2AL15.companions.filter((u) => u.category === 'Undead').length >= 1, '2A-L ◆15 must allow 0-bone Q recruit within 2.5s');
  assert.equal(w2AL15.hero.free2ARecruitBoneUntilFrame, 0);

}

function verify2BPlagueRemainsTSlot(api) {
  // 2B: 12-corpse cap, 4s single-consume Blight Catalyst (+0.6%*effLv up to +18%), ◆5 2 corpses, ◆10 100F + 10%/5% vuln, ◆15 45% Q mana refund vs lone Boss
  assert.equal(api.MAX_BATTLEFIELD_CORPSES_V4, 12);
  const w2B = api.createInitialBattleWorldV4({
    build: makeBuild('c2_necromancer', '2B', { P: 10, Q: 15, T: 15, U: 5 }, 'R'),
    rng: api.createRngStreamsV4(2201),
    enemies: [makeEnemy('loneBoss', 500000, { isEliteOrBoss: true })],
  });
  w2B.hero.globalCritChance = -1;
  w2B.hero.manaRegenPerSec = 0;
  w2B.hero.mana = 100;
  castSlotOnce(api, w2B, 'T');
  assert.equal(w2B.corpses.length, 2, '2B ◆5 must spawn 2 artificial corpses');
  assert.equal(w2B.cooldownEndFrames['2b_medium_supply'] - w2B.frame, 100, '2B ◆10 must reduce CD 125F -> 100F');
  assert.equal(w2B.enemies[0].plagueVulnPct, 0.05, '2B ◆10 must halve 10% Poison/Fire vuln to 5% on Elite/Boss');
  assert.equal(w2B.hero.blightCatalystMult, api.compute2BBlightCatalystBonusV44(16));
  assert.equal(w2B.hero.pending2BQManaRefundRatio, 0.45);
  drainActionAndProjectiles(api, w2B);
  const manaBeforeQ = w2B.hero.mana;
  const hpBeforeQ1 = w2B.enemies[0].life;
  castSlotOnce(api, w2B, 'Q');
  assert.ok(Math.abs(w2B.hero.mana - (manaBeforeQ - 18 + 18 * 0.45)) < 1e-6, '2B ◆15 must refund 45% of next Q mana cost');
  assert.equal(w2B.hero.blightCatalystMult, 0, '2B Blight Catalyst must consume on single Q commit');
  drainActionAndProjectiles(api, w2B);
  const ce1 = hpBeforeQ1 - w2B.enemies[0].life;
  const hpBeforeQ2 = w2B.enemies[0].life;
  castSlotOnce(api, w2B, 'Q');
  drainActionAndProjectiles(api, w2B);
  const ce2 = hpBeforeQ2 - w2B.enemies[0].life;
  assert.ok(Math.abs(ce1 / ce2 - (1 + api.compute2BBlightCatalystBonusV44(16))) < 0.004, `2B Blight Catalyst must amplify Q1 over Q2: ${ce1}/${ce2}`);
}

function verify3AAnd3BAstromancerTSlotsAndT12(api, breakdown) {
  // 3A: Lv.1 = 30 heat trim; ◆5 10% mana refund; ◆10 steady [35..75] 3x +16% orbit pulses without nextTickFrame reset; ◆15 overheat break (T12) +35F CD
  const w3A = api.createInitialBattleWorldV4({
    build: makeBuild('c3_astromancer', '3A', { P: 5, Q: 15, T: 15, U: 10 }, 'R'),
    rng: api.createRngStreamsV4(3101),
    enemies: [makeEnemy('boss3A', 500000)],
  });
  w3A.hero.manaRegenPerSec = 0;
  castSlotOnce(api, w3A, 'U');
  drainActionAndProjectiles(api, w3A, 8);
  const orbit = w3A.persistentObjects.find((o) => o.kind === 'orbit');
  assert.ok(orbit);
  const tickBeforeTrim = orbit.nextTickFrame;
  w3A.hero.secondaryResource = 96; // 96 - (30 + 1.1*15 = 46.5) = 49.5 -> inside [35..75]!
  w3A.hero.mana = 50;
  castSlotOnce(api, w3A, 'T');
  assert.ok(Math.abs(w3A.hero.secondaryResource - 49.5) < 1e-6);
  assert.ok(Math.abs(w3A.hero.mana - (50 - 8 + w3A.hero.maxMana * 0.10)) < 1e-6, '3A ◆5 must refund 10% usableMaxMana');
  assert.equal(orbit.nextTickFrame, tickBeforeTrim, '3A ◆10 must NOT reset orbit nextTickFrame');
  assert.equal(orbit.boostedPulsesRemaining, 3);
  assert.equal(orbit.boostedPulseMult, 1.16);
  assert.equal(w3A.cooldownEndFrames['3a_thermal_trim'] - w3A.frame, 100, 'Normal non-overheat 3A T CD must stay 100F');

  // T12: Trigger real 3A-R overclock lockout (heat >= 85 -> Q sets overheatLockoutEndFrame = frame + 35), then let auto-tactics AI break it immediately!
  drainActionAndProjectiles(api, w3A, 12);
  w3A.cooldownEndFrames['3a_thermal_trim'] = 0;
  w3A.hero.mana = 150;
  w3A.hero.secondaryResource = 90;
  castSlotOnce(api, w3A, 'Q');
  drainActionAndProjectiles(api, w3A, 15);
  assert.ok(w3A.frame < w3A.hero.overheatLockoutEndFrame, '3A-R Q must leave residual overheat lockout frames after cast');
  api.stepFrameV4(w3A, { emitStageProjection: true }); // Unattended auto-tactics AI step during overheat!
  assert.equal(w3A.frame, w3A.hero.overheatLockoutEndFrame, 'T12: 3A ◆15 auto-tactics AI must immediately clear overheat lockout');
  assert.equal(w3A.cooldownEndFrames['3a_thermal_trim'] - w3A.frame, 135, 'T12: overheat break must extend 3A T base cooldown by +35F (135F)');

  // 3B: Pull radius 3.2..4.4m, safe heat cap <= 98, ◆5 slow + 8%/4% Magic vuln, ◆10 115F + Boss +10 heat <= 98, ◆15 14% * heatRatio Entropy Shield
  const w3B = api.createInitialBattleWorldV4({
    build: makeBuild('c3_astromancer', '3B', { P: 5, Q: 15, T: 15, U: 10 }, 'R'),
    rng: api.createRngStreamsV4(3201),
    enemies: [
      makeEnemy('boss3B', 400000, { x: 2, y: 0, isEliteOrBoss: true }),
      makeEnemy('add3B', 100000, { x: 5.7, y: 0, isEliteOrBoss: false }), // 3.7m away: inside Lv.16 radius 3.80m, outside Lv.1 3.20m!
    ],
  });
  w3B.hero.secondaryResource = 75;
  w3B.hero.combatEffects = { ...w3B.hero.combatEffects, heatGenEfficiencyPct: 50 };
  castSlotOnce(api, w3B, 'T');
  assert.equal(w3B.cooldownEndFrames['3b_gravity_well'] - w3B.frame, 115, '3B ◆10 must reduce CD 140F -> 115F');
  assert.equal(w3B.hero.secondaryResource, 98, '3B safe heat + Boss +10 heat must strictly cap at 98 without overload');
  assert.equal(w3B.enemies[0].x, 2, 'Pull-immune Boss must not move');
  assert.ok(w3B.enemies[1].x < 5.0, 'Non-boss enemy at 3.7m must be pulled within scaled Lv.16 3.8m radius');
  assert.equal(w3B.enemies[0].arcaneVulnPct, 0.04, '3B ◆5 Boss Magic vuln must halve to 4%');
  assert.equal(w3B.enemies[1].arcaneVulnPct, 0.08, '3B ◆5 normal enemy Magic vuln must be 8%');
  assert.equal(w3B.hero.shield, Math.round(w3B.hero.maxLife * 0.14 * 0.98), '3B ◆15 must grant 14% * heatRatio front-loaded Entropy Shield');

  // UI Growth Classifier & Preview Sync across 1A..3B T and 8C-P
  for (const mId of ['1A', '1B', '2A', '2B', '3A', '3B']) {
    const g = api.classifySkillGrowthStateV44({ masteryId: mId, slot: 'T', branch: 'L', unlocked: true, hardPoints: 4, effectiveLevel: 5 });
    assert.equal(g.state, 'continuous_growth', `${mId} T must classify as continuous_growth`);
    assert.equal(g.nextMilestoneHardTarget, 5);
    const ctx = breakdown.createWikiBaselineContextV43(mId);
    const prev = breakdown.buildSlotPointPreviewV43(ctx, 'T', 1, 2);
    assert.notEqual(prev.atCur, prev.atPlus1, `${mId} T +1 preview must show concrete growth`);
  }
  const prev8C = breakdown.buildSlotPointPreviewV43(breakdown.createWikiBaselineContextV43('8C'), 'P', 1, 2);
  assert.notEqual(prev8C.atCur, prev8C.atPlus1, '8C-P +1 preview must show Hunter Mark scaling');
}

function main() {
  const hygiene = runV4HygieneAudit();
  assert.equal(hygiene.violations.length, 0, `Hygiene violations: ${JSON.stringify(hygiene.violations)}`);

  const api = loadBundle('src/core-sim/v4/index.ts', 'v44-05-core.cjs');
  const breakdown = loadBundle('src/ui-shell/controllers/skillPointBreakdownV43.ts', 'v44-05-breakdown.cjs');

  verifySkillPoolsTMilestonesAndT09(api);
  verify8CHunterMarkAndPQSynergy(api);
  verify1AAnd1BCasterTSlots(api);
  verify2AUndeadCommandTSlot(api);
  verify2BPlagueRemainsTSlot(api);
  verify3AAnd3BAstromancerTSlotsAndT12(api, breakdown);

  console.log('[V4.4-M05 GATE GREEN] T-slot 5/10/15 milestones (T01~T07, T09, T12), 8C-P scaling & 1A..3B T-slot growth verified.');
}

main();
