#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.14` · Phase 2) Deterministic Regression Gate:
 *  1. Locked architectural boundaries: 8 `class_expertise` keep single transmutation channel, 0 ghost IDs.
 *  2. 24 Differentiated `class_expertise` inheritances & 18 `class_expertise` keystones (incl. `6B` orb `ActualPaid` & `2B/8A/8B` non-summon expertise transmutation).
 *  3. Priority 6 Directed Cross-Class Loops (`4A->1A`, `2B->6A`, `7A->8C` w/ Lv.80 Lone Wolf scaling, `5B->1A` & live/adaptive `1A->5B` DefenseReaction, `3A->6A`, `8C->1A` pack discharge).
 *  4. Secondary transmutation output routing (`unit_ias`, `pack_assist`, `thorns_base`, `post_pay_shield`, `5B/8B` mass), zero 10+ inheritance double-dip, `B/K/C` carrier enchants, replaced-`T` carrier checks & `7b_inh_throw_skill` projectiles, and `Unit` keystone compiler check.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';
import { makeEquipment } from '../v42/equipmentFixFixtures.mjs';

const bundled = await build({
  stdin: {
    contents: `
      export * from './src/core-sim/index.ts';
      export { bindShellLiveActionHostV4 } from './src/core-sim/v4/hostSession/shellLiveActionsV4.ts';
      export { stepLiveCombatTickV4, spawnZoneWaveV4 } from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts';
      export { V4LiveRuntimeSession } from './src/core-sim/v4/hostSession/v4LiveSession.ts';
      export { bindV41SessionAccessorForLiveWorldV4 } from './src/core-sim/v4/hostSession/v4WorldHeroSyncV43.ts';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', target: 'es2022',
});

function createEnv() {
  const module = { exports: {} };
  vm.runInNewContext(bundled.outputFiles[0].text, { module, exports: module.exports, console, performance });
  return module.exports;
}

function makeBuild(overrides = {}) {
  return {
    level: 80, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 15, Q: 15, T: 10, U: 10 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 100, dex: 100, vit: 110, ene: 110 }, activeSlotReplacements: [],
    ...overrides,
  };
}

function makeEnemies(count = 3, dist = 2.4, atk = 0) {
  return Array.from({ length: count }, (_, i) => ({
    id: `e_${i}`, x: dist + i * 0.6, y: 0, life: 1e8, maxLife: 1e8, isEliteOrBoss: i === 0,
    resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false,
    ...(atk > 0 ? { attackDamage: atk, attackIntervalFrames: 8, nextAttackFrame: 2 } : { attackIntervalFrames: 999999 }),
  }));
}

function verifyBoundariesAndExpertiseMechanics(m) {
  for (const ce of m.V4_STATIC_REGISTRY_BUNDLE.classExpertises) {
    assert.equal(ce.transmutationChannels.length, 1, `${ce.classId} must keep single transmutation channel`);
  }
  const inhSrc = fs.readFileSync('src/core-sim/v4/masteries/secondaryAndKeystone/secondaryInheritanceRuntime.ts', 'utf8') +
    fs.readFileSync('src/ui-shell/controllers/masteryNumbers.ts', 'utf8');
  for (const ghost of ['exp4_inh_oath', 'exp5_inh_bastion', 'exp6_inh_shadow']) {
    assert.equal(inhSrc.includes(ghost), false, `Ghost ID ${ghost} must be purged`);
  }

  for (const [cls, mid, chId] of [
    ['c2_necromancer', '2B', 'exp2_t_cmd_toxin'],
    ['c8_druid', '8A', 'exp8_t_cmd_wild'],
    ['c8_druid', '8B', 'exp8_t_cmd_wild'],
  ]) {
    const b = makeBuild({
      primaryClassId: cls, primaryMasteryId: mid, primaryPoints: { P: 15, Q: 15, T: 5, U: 0 },
      secondary: { kind: 'class_expertise', transmutationChannels: [{ channelId: chId, points: 10 }] },
      secondaryPoints: { r: 0, t: 10, inh: 0, k: 0 },
    });
    const pLow = m.evaluateSecondaryResonanceAndTransmuteV4({ ...b, allocatedAttributes: { str: 20, dex: 20, vit: 20, ene: 20 } }, 0, 400);
    const pHigh = m.evaluateSecondaryResonanceAndTransmuteV4({ ...b, allocatedAttributes: { str: 150, dex: 80, vit: 80, ene: 180 } }, 0, 400);
    assert.ok(pHigh.transmutedHeroActionScalar > pLow.transmutedHeroActionScalar + 12, `${mid} + ${chId} must scale with ene/str`);
  }

  const adapt6B = m.V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((x) => x.classId === 'c6_assassin').keystoneAdaptations['6B'].adaptationId;
  const w6B = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c6_assassin', primaryMasteryId: '6B', branchChoice: 'R',
      secondary: { kind: 'class_expertise', keystoneAdaptationId: adapt6B, inheritanceChoiceId: 'exp6_inh_qi', transmutationChannels: [] },
      secondaryPoints: { r: 4, t: 0, inh: 10, k: 10 },
    }),
    rng: m.createRngStreamsV4(441401), enemies: makeEnemies(1),
  });
  w6B.hero.secondaryResource = 6;
  const ev6B = m.stepFrameV4(w6B, { choose: () => ({ slot: 'Q', multiplier: 1 }) }).stage.events;
  assert.ok(w6B.keystoneState.firedCount >= 1 && ev6B.some((e) => e.detail === `keystone_${adapt6B}`));
  assert.ok(w6B.hero.secondaryResource >= 1, 'exp_6_6B must refund 1 protective Qi orb');

  const w2B = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c2_necromancer', primaryMasteryId: '2B',
      secondary: { kind: 'class_expertise', inheritanceChoiceId: 'exp2_inh_corpse', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
    }),
    rng: m.createRngStreamsV4(441402), enemies: makeEnemies(1),
  });
  for (let i = 0; i < 60; i++) m.stepFrameV4(w2B);
  assert.ok(w2B.corpses.length >= 1, 'exp2_inh_corpse must generate artificial corpses against single boss');
}

function verifyTransmuteTargetRouting(m) {
  const mk2ASummon = (tPts) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({
        primaryClassId: 'c2_necromancer', primaryMasteryId: '2A', branchChoice: 'R',
        secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8C', transmutationChannels: tPts ? [{ channelId: '8c_t_cmd_quality', points: tPts }] : [] },
        secondaryPoints: { r: 0, t: tPts, inh: 0, k: 0 },
      }),
      rng: m.createRngStreamsV4(441403), enemies: makeEnemies(1),
    });
    w.hero.secondaryResource = 3;
    w.hero.commandPerm = 220;
    return w;
  };
  const wSum0 = mk2ASummon(0), wSum15 = mk2ASummon(15);
  m.stepFrameV4(wSum0, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  m.stepFrameV4(wSum15, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  for (let i = 0; i < 20; i++) { m.stepFrameV4(wSum0); m.stepFrameV4(wSum15); }
  assert.ok(wSum0.companions.length >= 1 && wSum15.companions.length >= 1);
  assert.ok(wSum15.companions[0].actionIntervalFrames < wSum0.companions[0].actionIntervalFrames, 'unit_ias_quality must accelerate summon interval');

  const pThorns = m.evaluateSecondaryResonanceAndTransmuteV4(makeBuild({
    primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4B',
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', transmutationChannels: [{ channelId: '5b_t_armor_thorns', points: 12 }] },
    secondaryPoints: { r: 0, t: 12, inh: 0, k: 0 },
  }), 0, 1800);
  assert.ok(pThorns.transmutedThornsBaseFlat > 40, '5b_t_armor_thorns must route into transmutedThornsBaseFlat');

  const pMass5B = m.evaluateSecondaryResonanceAndTransmuteV4(makeBuild({
    primaryClassId: 'c5_paladin', primaryMasteryId: '5B',
    secondary: { kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4C', transmutationChannels: [{ channelId: '4c_t_mass_wave', points: 10 }] },
    secondaryPoints: { r: 0, t: 10, inh: 0, k: 0 },
  }), 0, 1200, { weaponMass: 0 });
  assert.ok(pMass5B.transmutedFlatDamageScalar > 40, '4c_t_mass_wave must not starve to 0 when weaponMass=0 on unarmed shield/claw builds');

  const wPostShield = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      secondary: { kind: 'dual_class', secondaryClassId: 'c3_astromancer', secondaryMasteryId: '3B', transmutationChannels: [{ channelId: '3b_t_ene_shield', points: 12 }] },
      secondaryPoints: { r: 0, t: 12, inh: 0, k: 0 },
    }),
    rng: m.createRngStreamsV4(441404), enemies: makeEnemies(1),
  });
  m.stepFrameV4(wPostShield, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.ok(wPostShield.hero.shield > 0, '3b_t_ene_shield must grant post-pay hero shield on mana spend');
}

function verifySixPriorityCrossClassLoops(m) {
  // 1) 4A -> 1A (雷霆剑圣): dual-wield hits build charges & release bounded chain lightning across 3 targets
  const w4A1A = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
      secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 5, k: 15 },
    }),
    rng: m.createRngStreamsV4(441411), enemies: makeEnemies(3),
  });
  const ev4A1A = [];
  for (let i = 0; i < 120; i++) ev4A1A.push(...m.stepFrameV4(w4A1A).stage.events);
  assert.ok(ev4A1A.some((e) => e.detail === 'keystone_4a_1a_thunderblade_arc'), '4A->1A must fire thunderblade chain lightning');
  assert.ok(w4A1A.enemies[1].life < 1e8 && (w4A1A.enemies[0].shockStacks ?? 0) >= 1, '4A->1A chain arc must hit secondary targets & apply shock');

  // 2) 2B -> 6A (尸爆工程师): construct_first reloads sentries + boss artificial corpse fallback
  const w2B6A = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c2_necromancer', primaryMasteryId: '2B',
      secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6A', inheritanceChoiceId: '6a_inh_sentry', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 10, k: 15 },
    }),
    rng: m.createRngStreamsV4(441412), enemies: makeEnemies(1),
  });
  w2B6A.corpseContentionOrder = 'construct_first';
  const ev2B6A = [];
  for (let i = 0; i < 90; i++) ev2B6A.push(...m.stepFrameV4(w2B6A).stage.events);
  assert.ok(ev2B6A.some((e) => e.detail === 'keystone_2b_6a_corpse_engineer') && w2B6A.corpses.length >= 1);

  // 3) 7A -> 8C (荒野猎人): Lv.80 Lone Wolf scaled >= 900 HP / >= 140 Atk + weakpoint rend + Aim grant
  const w7A8C = m.createInitialBattleWorldV4({
    build: makeBuild({
      level: 80, primaryClassId: 'c7_ranger', primaryMasteryId: '7A',
      secondary: { kind: 'dual_class', secondaryClassId: 'c8_druid', secondaryMasteryId: '8C', enableSingleWolfPath: true, transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 5, k: 15 },
    }),
    rng: m.createRngStreamsV4(441413), enemies: makeEnemies(1),
  });
  const wolf = w7A8C.companions.find((u) => u.uid === 'keystone_single_wolf_78');
  assert.ok(wolf && wolf.maxLife >= 900 && wolf.attackScalar >= 140, `Lv.80 Lone Wolf must scale (got HP=${wolf?.maxLife}, Atk=${wolf?.attackScalar})`);
  const ev7A8C = [];
  for (let i = 0; i < 80; i++) ev7A8C.push(...m.stepFrameV4(w7A8C).stage.events);
  assert.ok(ev7A8C.some((e) => e.detail === 'keystone_7a_8c_wild_hunter') && (w7A8C.enemies[0].wildHunterVulnPct ?? 0) > 0);
}

function verifySixPriorityCrossClassLoopsPartB(m) {
  // 4) 5B -> 1A (雷盾圣卫) & 1A -> 5B adaptive caster DefenseReaction
  const w5B1A = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c5_paladin', primaryMasteryId: '5B',
      secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 5, k: 15 },
    }),
    rng: m.createRngStreamsV4(441414), enemies: makeEnemies(1, 2.0, 35),
  });
  w5B1A.hero.shieldBlockChance = 0.70;
  const ev5B1A = [];
  for (let i = 0; i < 120; i++) ev5B1A.push(...m.stepFrameV4(w5B1A).stage.events);
  assert.ok(ev5B1A.some((e) => e.detail === 'keystone_5b_1a_thunder_aegis'), '5B->1A must accumulate block static & discharge thunder aegis');

  const mk1A5B = (lightInc) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({
        primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
        secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', transmutationChannels: [] },
        secondaryPoints: { r: 5, t: 0, inh: 5, k: 15 },
      }),
      rng: m.createRngStreamsV4(441415), enemies: makeEnemies(1, 2.0, 30),
    });
    w.hero.globalIncByElement = [0, 0, 0, lightInc, 0, 0];
    w.hero.shield = 500;
    m.triggerDirectedKeystoneOnDefenseEventV4(w, m.evaluateSkillPoolsV4(w.build), 'on_block', w.enemies[0], []);
    return 1e8 - w.enemies[0].life;
  };
  assert.ok(mk1A5B(2.0) > mk1A5B(0) * 2.5, '1A->5B DefenseReaction must scale with caster lightning %inc instead of armor');

  // 5) 3A -> 6A (星械主宰) & 6) 8C -> 1A (雷狼领主 pack scaling)
  const w3A6A = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c3_astromancer', primaryMasteryId: '3A',
      secondary: { kind: 'dual_class', secondaryClassId: 'c6_assassin', secondaryMasteryId: '6A', inheritanceChoiceId: '6a_inh_sentry', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 10, k: 15 },
    }),
    rng: m.createRngStreamsV4(441416), enemies: makeEnemies(1),
  });
  const ev3A6A = [];
  for (let i = 0; i < 90; i++) ev3A6A.push(...m.stepFrameV4(w3A6A).stage.events);
  assert.ok(ev3A6A.some((e) => e.detail === 'keystone_3a_6a_astral_artificer'));

  const run8C1A = (wolfCount) => {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({
        primaryClassId: 'c8_druid', primaryMasteryId: '8C', branchChoice: 'L',
        secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A', transmutationChannels: [] },
        secondaryPoints: { r: 5, t: 0, inh: 0, k: 15 },
      }),
      rng: m.createRngStreamsV4(441417), enemies: makeEnemies(3),
    });
    m.ensure8CPackRosterV43(w, m.evaluateSkillPoolsV4(w.build));
    w.companions = w.companions.filter((u) => u.category === 'Beast').slice(0, wolfCount);
    w.hero.summonCap = wolfCount * 2;
    m.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    return w.enemies.reduce((s, e) => s + (1e8 - e.life), 0);
  };
  assert.ok(run8C1A(3) > run8C1A(1) * 1.5, '8C->1A pack discharge must scale with active wolf pack count');
}

function verifyNoDoubleDipCrossCarrierEnchantAndReplacedT(m) {
  for (const [secCls, secMid, inhId] of [
    ['c5_paladin', '5A', '5a_inh_sanctum'],
    ['c6_assassin', '6A', '6a_inh_blade_trap'],
    ['c6_assassin', '6A', '6a_inh_ambush_mine'],
    ['c2_necromancer', '2B', '2b_inh_venom'],
    ['c5_paladin', '5B', '5b_inh_thorns_active'],
    ['c7_ranger', '7A', '7a_inh_prey_mark'],
    ['c4_bloodsworn', '4A', '4a_inh_rage_art'],
  ]) {
    const w = m.createInitialBattleWorldV4({
      build: makeBuild({
        secondary: { kind: 'dual_class', secondaryClassId: secCls, secondaryMasteryId: secMid, inheritanceChoiceId: inhId, transmutationChannels: [] },
        secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
      }),
      rng: m.createRngStreamsV4(441421), enemies: makeEnemies(1),
    });
    assert.equal(w.triggers.some((t) => t.triggerId === `inh_${inhId}`), false, `${inhId} must not double-register generic inh_ trigger`);
  }

  const w5BEnch = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c5_paladin', primaryMasteryId: '5B',
      secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A', inheritanceChoiceId: '1a_inh_enchant', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
    }),
    rng: m.createRngStreamsV4(441422), enemies: makeEnemies(1),
  });
  assert.ok((w5BEnch.hero.shieldFlat?.[3] ?? 0) > 50 && (w5BEnch.hero.bootFlat?.[3] ?? 0) > 50 && (w5BEnch.hero.bodyFlat?.[3] ?? 0) > 50);

  const initMage = m.createFreshPioneerSessionV41({ accountId: 't14', domain: 'normal', slotId: 's14', heroName: 'M', build: makeBuild() });
  const wandOnlyLoadout = m.compileLoadoutToBattleWorldV4({
    ...initMage, equippedBySlot: { mainHand: makeEquipment(m, 'wand', 'w14') }, catalog: m.FORMAL_CATALOG_V41,
  }).compilerLoadout;
  const wNoShieldT = m.createInitialBattleWorldV4({
    build: makeBuild({
      secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', inheritanceChoiceId: '5b_inh_shield_art', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 }, activeSlotReplacements: ['5b_inh_shield_art'],
    }),
    equipmentLoadout: wandOnlyLoadout, rng: m.createRngStreamsV4(441423), enemies: makeEnemies(1),
  });
  m.stepFrameV4(wNoShieldT, { choose: (ready) => (ready('T') ? { slot: 'T', multiplier: 1 } : null) });
  assert.equal(wNoShieldT.activeAction, null, '5b_inh_shield_art must block execution when no shield is equipped');

  const swordLoadout = m.compileLoadoutToBattleWorldV4({
    ...initMage, equippedBySlot: { mainHand: makeEquipment(m, 'one_hand_sword', 'sw14') }, catalog: m.FORMAL_CATALOG_V41,
  }).compilerLoadout;
  const wThrowT = m.createInitialBattleWorldV4({
    build: makeBuild({
      primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
      secondary: { kind: 'dual_class', secondaryClassId: 'c7_ranger', secondaryMasteryId: '7B', inheritanceChoiceId: '7b_inh_throw_skill', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 }, activeSlotReplacements: ['7b_inh_throw_skill'],
    }),
    equipmentLoadout: swordLoadout, rng: m.createRngStreamsV4(441424), enemies: makeEnemies(2, 6.0),
  });
  m.stepFrameV4(wThrowT, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  for (let i = 0; i < 8 && wThrowT.projectiles.length === 0; i++) m.stepFrameV4(wThrowT, { choose: () => null });
  assert.ok(wThrowT.projectiles.length >= 2, '7b_inh_throw_skill must spawn real splitting projectiles');

  const compUnit = m.compileBuildV4({
    build: makeBuild({
      primaryClassId: 'c8_druid', primaryMasteryId: '8A',
      secondary: { kind: 'dual_class', secondaryClassId: 'c2_necromancer', secondaryMasteryId: '2A', inheritanceChoiceId: '2a_inh_bone_ward', transmutationChannels: [] },
      secondaryPoints: { r: 5, t: 0, inh: 5, k: 10 },
    }),
    loadout: wandOnlyLoadout,
    hasCompanionOrMercenaryConfigured: false,
  });
  assert.ok(compUnit.diagnostics.some((d) => d.code === 'MISSING_COMPANION_OR_MERCENARY'), '8A+2A Unit keystone without merc must emit MISSING_COMPANION_OR_MERCENARY');
}

function verifyLiveHostDefenseReactionProxy(m) {
  const c = (m.Game.combat = {
    rng: { ...m.createRngStreamsV4(0x441431), combatHitAndCrit: 0x441431 }, tick: 0,
    hero: { hp: 1000, maxHp: 1000, mana: 500, maxMana: 500, elapsed: 0 },
    merc: { hp: 0, maxHp: 100, reviveTicks: 999, elapsed: 0 },
    belt: { heal: 4, rejuv: 4, mana: 4 }, enemies: [], recentDmgWindow: [], mercLeashCd: 0,
  });
  const liveBuild = makeBuild({
    level: 80, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5B', transmutationChannels: [] },
    secondaryPoints: { r: 5, t: 0, inh: 5, k: 15 },
  });
  const pioneer = m.createFreshPioneerSessionV41({ accountId: 't4414_live', domain: 'normal', slotId: 'sl14', heroName: 'E', build: liveBuild });
  const v41 = new m.V41LiveSession({
    initialSession: { ...pioneer, equippedBySlot: { mainHand: makeEquipment(m, 'wand', 'lw14') } },
    gateway: null,
  });
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);
  const slot = {
    level: 80, primaryMastery: 'storm_sorcery', secondaryMastery: 'holy_crusader', realm: 'normal',
    clearedDifficulties: ['normal'], gambitPreset: 'balanced',
    charBuild: {
      allocationVersion: 1, str: 90, doctrine: 'A', branchChoice: 'L', priSkills: [10, 15, 15, 10, 0, 0],
      secDoctrine: 'B', secSkills: [5, 0, 5, 15], secResId: '5b_r_aegis', secInhChoiceId: '5b_inh_bastion',
    },
  };
  const chronicle = { initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot, getCurrentDagNode: () => ({ depth: 2, lvl: 80, type: 'combat' }) };
  const sess = new m.V4LiveRuntimeSession({ accountId: 't4414_live', port: null });
  sess.syncFromShellSlot(slot);
  m.bindShellLiveActionHostV4(chronicle, () => sess);
  m.spawnZoneWaveV4(chronicle, sess);
  const w = sess.getLiveWorld();
  for (const e of c.enemies) { e.hp = e.maxHp = 500000; e.atkDmg = 40; e.totalF = 4; e.elapsed = 3; }
  for (const e of w.enemies) { e.life = e.maxLife = 500000; }
  for (let i = 0; i < 60; i++) {
    c.hero.hp = c.hero.maxHp;
    m.stepLiveCombatTickV4(chronicle, sess);
  }
  assert.ok(w.keystoneState.firedCount >= 1, '1A+5B without shield must still fire DefenseReaction proxy in live shell combat');
  m.bindV41SessionAccessorForLiveWorldV4(() => null);
}

const m = createEnv();
verifyBoundariesAndExpertiseMechanics(m);
verifyTransmuteTargetRouting(m);
verifySixPriorityCrossClassLoops(m);
verifySixPriorityCrossClassLoopsPartB(m);
verifyNoDoubleDipCrossCarrierEnchantAndReplacedT(m);
verifyLiveHostDefenseReactionProxy(m);
console.log('[TEST V4.4.0.14] ALL EXPERTISE, 6 PRIORITY CROSS-CLASS PAIRS & SECONDARY CLEANUP CHECKS PASSED.');
