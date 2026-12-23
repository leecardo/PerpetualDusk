#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 (`v4.4.0.13`) Phase 1 P0 Audit Closure Regression Gate:
 *  - Authoritative World <-> Live Host stat & passive ward sync, cross-class `1a_inh_mana_shield`, proc bonus, & resist-strip hygiene.
 *  - `loadoutConservationV41` zero `localEd` double-counting & town respec stale primary summon/construct eviction.
 *  - `3B` `T` live damage, `7A-L` scatter focus & `aim` scaling, `4C-L`/`8B-L`/`4A-R` IAS scaling, & single-weapon `4A` guard.
 *  - `Upkeep` Phase 6 directional payoff (`2B+5A`, `5A+exp5`), `1A-L+4C` outlier convergence, and `QUIVER_REQUIRES_BOW_OR_XBOW` + `W`/2H checks.
 */

import assert from 'node:assert/strict';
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
      export { bindV41SessionAccessorForLiveWorldV4, syncWorldHeroFromV41Snapshot } from './src/core-sim/v4/hostSession/v4WorldHeroSyncV43.ts';
      export { checkActionBaseLoadoutReadyV4 } from './src/core-sim/v4/compiler/equipmentEligibility.ts';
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
    allocatedAttributes: { str: 90, dex: 90, vit: 110, ene: 90 }, activeSlotReplacements: [],
    ...overrides,
  };
}

function makeDummyWorld(m, buildSpec, loadout, enemyCount = 1, dist = 3.2) {
  const enemies = Array.from({ length: enemyCount }, (_, i) => ({
    id: `dummy_${i}`, x: dist + i * 0.4, y: 0, life: 1e9, maxLife: 1e9,
    resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false, attackIntervalFrames: 999999,
  }));
  return m.createInitialBattleWorldV4({ build: buildSpec, equipmentLoadout: loadout, rng: m.createRngStreamsV4(0x440013), enemies });
}

function verifyQuiverAndCarrierEligibility(m) {
  const mageBuild = makeBuild({ primaryClassId: 'c1_elementalist', primaryMasteryId: '1A' });
  const initMage = m.createFreshPioneerSessionV41({ accountId: 't4413_m', domain: 'normal', slotId: 's1', heroName: 'M', build: mageBuild });
  const wand = makeEquipment(m, 'wand', 'u_wand'), staff = makeEquipment(m, 'staff', 'u_staff');
  const quiver = makeEquipment(m, 'quiver', 'u_quiver'), bow = makeEquipment(m, 'bow', 'u_bow');
  const xbow = makeEquipment(m, 'heavy_crossbow', 'u_xbow'), hxbow = makeEquipment(m, 'hand_crossbow', 'u_hxbow');
  const throwAxe = makeEquipment(m, 'throwing_axe', 'u_taxe');
  const sw1 = makeEquipment(m, 'one_hand_sword', 'u_sw1'), sw2 = makeEquipment(m, 'two_hand_sword', 'u_sw2');
  const checkHard = (cls, eq) => m.validateLoadoutHardConstraintsV41({
    heroLevel: 80, equippedBySlot: eq, mercEquippedBySlot: {}, relicSatchel: initMage.relicSatchel,
    catalog: m.FORMAL_CATALOG_V41, primaryClassId: cls,
  });

  assert.ok(checkHard('c1_elementalist', { mainHand: wand, offHand: quiver }).some((e) => e.code === 'QUIVER_REQUIRES_BOW_OR_XBOW'));
  for (const legalMain of [bow, xbow, hxbow]) {
    assert.equal(checkHard('c7_ranger', { mainHand: legalMain, offHand: quiver }).length, 0);
  }
  assert.ok(checkHard('c7_ranger', { mainHand: throwAxe, offHand: quiver }).some((e) => e.code === 'QUIVER_REQUIRES_BOW_OR_XBOW'));

  const compileLoadout = (eq) => m.compileLoadoutToBattleWorldV4({ ...initMage, equippedBySlot: eq, catalog: m.FORMAL_CATALOG_V41 }).compilerLoadout;
  assert.equal(m.checkActionBaseLoadoutReadyV4('W', ['melee'], compileLoadout({ mainHand: wand })).code, 'MISSING_WEAPON_FOR_W');
  assert.equal(m.checkActionBaseLoadoutReadyV4('W', ['melee'], compileLoadout({ mainHand: staff })).code, 'MISSING_WEAPON_FOR_W');
  assert.equal(m.checkActionBaseLoadoutReadyV4('W', ['melee', 'two_handed'], compileLoadout({ mainHand: sw1 })).code, 'MISSING_TWO_HAND_WEAPON');
  assert.equal(m.checkActionBaseLoadoutReadyV4('W', ['melee', 'two_handed'], compileLoadout({ mainHand: sw2 })), null);
}

function verifyLoadoutConservationAndRespecEviction(m) {
  const b4a = makeBuild({ primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A' });
  const sess = m.createFreshPioneerSessionV41({ accountId: 't4413_ed', domain: 'normal', slotId: 's2', heroName: 'B', build: b4a });
  const sword = makeEquipment(m, 'one_hand_sword', 'ed_sword');
  sword.affixes = [{ affixId: 'test_local_ed', scope: 'local_weapon', tier: 1, reqLevel: 1, payload: { localEd: 1.0 } }];
  const snap = m.compileLoadoutToBattleWorldV4({ ...sess, equippedBySlot: { mainHand: sword }, catalog: m.FORMAL_CATALOG_V41 });
  assert.ok(snap.mainHandCarrier.localEd >= 0.99);

  const w = makeDummyWorld(m, b4a, snap.compilerLoadout);
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  assert.equal(w.hero.weaponMainPhys, snap.mainHandCarrier.basePhys);
  assert.equal(w.hero.weaponMainLocalEd, snap.mainHandCarrier.localEd);
  assert.equal(w.hero.dualWieldWeapons, false);

  const respecOut = m.applyTownRespecConservationV4({
    prevBuild: makeBuild({ primaryClassId: 'c2_necromancer', primaryMasteryId: '2A', branchChoice: 'L' }),
    nextBuild: makeBuild({ primaryClassId: 'c2_necromancer', primaryMasteryId: '2B', branchChoice: 'L' }),
    prevRuntime: { maxLife: 800, life: 700, maxMana: 300, mana: 200, reservedMana: 0, skillCooldownEndFrames: {}, triggerIcdEndFrames: {}, triggerWindowFrames: [] },
    nextMaxLife: 800, nextMaxMana: 300, nextReservedMana: 0, nextSummonCap: 6, inExpedition: false,
    activeUnits: [
      { entityUid: 'skel_1', category: 'Undead', sourceTag: 'primary_summon', capacityCost: 1 },
      { entityUid: 'sentry_1', category: 'Construct', sourceTag: 'construct', capacityCost: 0 },
      { entityUid: 'merc_1', category: 'Mercenary', sourceTag: 'mercenary', capacityCost: 0 },
    ],
  });
  assert.equal(respecOut.retainedEntities.length, 1);
  assert.equal(respecOut.dismissedEntities.length, 2);
}

function verifyLiveHostStatSyncAnd3BDamage(m) {
  const c = (m.Game.combat = {
    rng: { ...m.createRngStreamsV4(0x441301), combatHitAndCrit: 0x441301 }, tick: 0,
    hero: { hp: 100, maxHp: 100, mana: 100, maxMana: 100, elapsed: 0 },
    merc: { hp: 0, maxHp: 100, reviveTicks: 999, elapsed: 0 },
    belt: { heal: 4, rejuv: 4, mana: 4 }, enemies: [], recentDmgWindow: [], mercLeashCd: 0,
  });
  const liveBuild = makeBuild({ level: 85, primaryClassId: 'c3_astromancer', primaryMasteryId: '3B', branchChoice: 'L' });
  const pioneer = m.createFreshPioneerSessionV41({ accountId: 't4413_l', domain: 'normal', slotId: 'sl', heroName: 'A', build: liveBuild });
  const v41 = new m.V41LiveSession({
    initialSession: { ...pioneer, equippedBySlot: { mainHand: makeEquipment(m, 'wand', 'lw'), offHand: makeEquipment(m, 'tower_shield', 'ls') } },
    gateway: null,
  });
  const origCompiled = v41.getCompiledLoadout.bind(v41);
  v41.getCompiledLoadout = () => ({
    ...origCompiled(),
    equipmentTriggers: [{
      triggerId: 'hero:proc_test', ownerId: 'hero', sourceSlotOrder: 1, hook: 'on_effective_hit',
      allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 10, independentManaCost: 0, baseChance: 0.20, damageScalar: 20, element: 'light',
    }],
  });
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);

  const slot = {
    level: 85, primaryMastery: 'horadric_arcanist', secondaryMastery: 'holy_crusader', realm: 'normal',
    clearedDifficulties: ['normal'], gambitPreset: 'balanced',
    charBuild: {
      allocationVersion: 1, str: 90, doctrine: 'B', branchChoice: 'L', priSkills: [10, 10, 0, 0, 10, 10],
      secDoctrine: 'B', secSkills: [5, 5, 10, 10], secResId: '5b_r_aegis', secInhChoiceId: '5b_inh_bastion',
    },
  };
  const chronicle = { initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot, getCurrentDagNode: () => ({ depth: 2, lvl: 85, type: 'combat' }) };
  const sess = new m.V4LiveRuntimeSession({ accountId: 't4413_l', port: null });
  sess.syncFromShellSlot(slot);
  m.bindShellLiveActionHostV4(chronicle, () => sess);
  m.spawnZoneWaveV4(chronicle, sess);
  const w = sess.getLiveWorld(), snap = v41.getCompiledLoadout();

  assert.ok(w.hero.shield > 0 && c.hero.absorbShield === w.hero.shield);
  assert.ok(w.hero.physDrPct > snap.physDrPct && w.hero.lifeRegenPerSec > snap.lifeRegenPerSec && w.hero.shieldBlockChance > 0);
  assert.equal(c.hero.maxHp, w.hero.maxLife);

  for (const e of c.enemies) { e.hp = e.maxHp = 100000; e.totalF = 999999; e.huntersMarkTicks = 90; }
  for (const e of w.enemies) { e.life = e.maxLife = 100000; e.attackIntervalFrames = 999999; }
  m.stepLiveCombatTickV4(chronicle, sess);
  assert.equal(w.enemies[0].hostResistStrip ?? 0, 0);

  c.hero.mana = c.hero.maxMana; c.queuedManualSkill = 'curse_lr';
  m.stepLiveCombatTickV4(chronicle, sess);
  assert.equal(w.activeAction?.skillId, '3b_gravity_well');
  for (let i = 0; i < 25; i++) m.stepLiveCombatTickV4(chronicle, sess);
  assert.ok(c.enemies.reduce((s, e) => s + (100000 - e.hp), 0) > 0);
  assert.ok(c.enemies.every((e) => (e.lowerResistTicks ?? 0) === 0));
  assert.equal(c.hero.maxHp, w.hero.maxLife);
  return { w, snap };
}

function verifyManaShieldProcAndTimedStrip(m, w, snap) {
  w.build = {
    ...w.build,
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1A',
      resonanceChoiceId: '1a_r_mana_guard', inheritanceChoiceId: '1a_inh_mana_shield',
      transmutationChannels: [{ channelId: '1a_t_fcr_to_proc', points: 5 }],
    },
  };
  m.syncWorldHeroFromV41Snapshot(w, true);
  assert.ok(w.hero.manaShieldRatio > snap.manaShieldRatio && (w.hero.skillManaFloor ?? 0) >= 10);
  if ((w.hero.transmutedProcChanceBonus ?? 0) > 0) {
    assert.ok(w.triggers.find((t) => t.triggerId === 'hero:proc_test').baseChance > 0.20);
  }
  w.build = { ...w.build, secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 } };
  m.syncWorldHeroFromV41Snapshot(w, true);
  assert.equal(w.hero.skillManaFloor ?? 0, 0);

  const wStrip = makeDummyWorld(m, makeBuild({
    primaryClassId: 'c3_astromancer', primaryMasteryId: '3A',
    secondary: { kind: 'dual_class', secondaryClassId: 'c1_elementalist', secondaryMasteryId: '1B', inheritanceChoiceId: '1b_inh_bipolar', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 10, k: 0 },
  }), snap.compilerLoadout);
  wStrip.enemies[0].resistances = [40, 40, 40, 40, 40, 40];
  for (let i = 0; i < 45; i++) { wStrip.hero.mana = wStrip.hero.maxMana; m.stepFrameV4(wStrip); }
  assert.ok((wStrip.enemies[0].inhResistStripPct ?? 0) > 0 && (wStrip.enemies[0].inhResistStripPct ?? 0) <= 25);
  assert.deepEqual(wStrip.enemies[0].resistances, [40, 40, 40, 40, 40, 40]);
  wStrip.hero.isHardControlled = true;
  for (let i = 0; i < 135; i++) m.stepFrameV4(wStrip);
  assert.equal(wStrip.enemies[0].inhResistStripPct ?? 0, 0);
  m.bindV41SessionAccessorForLiveWorldV4(() => null);
}

function measureMasteryDps500F(m, masteryId, classId, branchChoice, mainCat, offCat, iasPct, secondaryOverrides = {}) {
  const b = makeBuild({ level: 80, primaryClassId: classId, primaryMasteryId: masteryId, branchChoice, primaryPoints: { P: 15, Q: 15, T: 15, U: 10 }, ...secondaryOverrides });
  const sess = m.createFreshPioneerSessionV41({ accountId: `p_${masteryId}`, domain: 'normal', slotId: 'sp', heroName: 'P', build: b });
  const equippedBySlot = { mainHand: makeEquipment(m, mainCat, 'pm'), boots: makeEquipment(m, 'light_boot', 'pb') };
  if (offCat) equippedBySlot.offHand = makeEquipment(m, offCat, 'po');
  const snap = m.compileLoadoutToBattleWorldV4({ ...sess, equippedBySlot, catalog: m.FORMAL_CATALOG_V41 });
  const modSnap = { ...snap, globalIasPct: iasPct, globalFcrPct: iasPct };
  const w = makeDummyWorld(m, b, modSnap.compilerLoadout, 1, 2.2);
  m.applyCompiledLoadoutWithConservationV41(w, modSnap, {});
  w.hero.globalIasPct = iasPct; w.hero.globalFcrPct = iasPct;
  const events = [];
  for (let f = 0; f < 500; f++) {
    w.hero.mana = w.hero.maxMana; w.hero.life = w.hero.maxLife;
    const out = m.stepFrameV4(w);
    if (out.stage?.events?.length) events.push(...out.stage.events);
  }
  return { dps: (1e9 - w.enemies[0].life) / 20, world: w, events };
}

function verify7AVolleyAndIasScaling(m) {
  const b7a = makeBuild({ primaryClassId: 'c7_ranger', primaryMasteryId: '7A', branchChoice: 'L', primaryPoints: { P: 15, Q: 15, T: 10, U: 10 } });
  const s7a = m.createFreshPioneerSessionV41({ accountId: 't7a', domain: 'normal', slotId: 's7', heroName: 'R', build: b7a });
  const snap7a = m.compileLoadoutToBattleWorldV4({ ...s7a, equippedBySlot: { mainHand: makeEquipment(m, 'bow', 'b7'), offHand: makeEquipment(m, 'quiver', 'q7') }, catalog: m.FORMAL_CATALOG_V41 });
  const fireVolley = (aim, mult = 1) => {
    const w = makeDummyWorld(m, b7a, snap7a.compilerLoadout, 1, 1.4);
    m.applyCompiledLoadoutWithConservationV41(w, snap7a, {});
    w.hero.secondaryResource = aim; w.hero.mana = w.hero.maxMana;
    m.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: mult }) });
    for (let i = 0; i < 30; i++) m.stepFrameV4(w, { choose: () => null });
    return { dmg: 1e9 - w.enemies[0].life, remAim: w.hero.secondaryResource };
  };
  const v0 = fireVolley(0, 1), v5 = fireVolley(5, 1), v0x2 = fireVolley(0, 2);
  assert.equal(v5.remAim, 0);
  assert.ok(v5.dmg > v0.dmg * 1.65 && Math.abs(v0x2.dmg / v0.dmg - 2.0) < 0.05);

  const r4c = measureMasteryDps500F(m, '4C', 'c4_bloodsworn', 'L', 'two_hand_sword', null, 150).dps / measureMasteryDps500F(m, '4C', 'c4_bloodsworn', 'L', 'two_hand_sword', null, 0).dps;
  const r8b = measureMasteryDps500F(m, '8B', 'c8_druid', 'L', 'claw', null, 150).dps / measureMasteryDps500F(m, '8B', 'c8_druid', 'L', 'claw', null, 0).dps;
  const r4aR = measureMasteryDps500F(m, '4A', 'c4_bloodsworn', 'R', 'one_hand_sword', 'one_hand_axe', 150).dps / measureMasteryDps500F(m, '4A', 'c4_bloodsworn', 'R', 'one_hand_sword', 'one_hand_axe', 0).dps;
  assert.ok(r4c >= 1.54 && r8b >= 1.60 && r4aR >= 1.70, `IAS ratios 4C=${r4c} 8B=${r8b} 4A-R=${r4aR}`);

  const single4a = measureMasteryDps500F(m, '4A', 'c4_bloodsworn', 'L', 'one_hand_sword', null, 0);
  assert.equal(single4a.world.hero.dualWieldWeapons, false);
  assert.equal(single4a.world.hero.activeHandToggle, 'main');
}

function verifyUpkeepPayoffAnd4CConvergence(m) {
  const u2b5a = measureMasteryDps500F(m, '2B', 'c2_necromancer', 'L', 'wand', 'tower_shield', 0, {
    secondary: { kind: 'dual_class', secondaryClassId: 'c5_paladin', secondaryMasteryId: '5A', resonanceChoiceId: '5a_r_sanctum', inheritanceChoiceId: '5a_inh_sanctum', transmutationChannels: [] },
    secondaryPoints: { r: 5, t: 5, inh: 10, k: 15 },
  });
  assert.ok(u2b5a.world.hero.shield > 0 && u2b5a.events.some((e) => e.detail === 'keystone_caster_5_sanctum_aegis'));

  const adapt5A = m.V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((x) => x.classId === 'c5_paladin').keystoneAdaptations['5A'].adaptationId;
  const uExp5 = measureMasteryDps500F(m, '5A', 'c5_paladin', 'L', 'wand', 'tower_shield', 0, {
    secondary: { kind: 'class_expertise', keystoneAdaptationId: adapt5A, resonanceChoiceId: 'exp5_r_aegis', inheritanceChoiceId: 'exp5_inh_vow', transmutationChannels: [] },
    secondaryPoints: { r: 5, t: 5, inh: 10, k: 15 },
  });
  assert.ok(uExp5.world.hero.shield > 0 && uExp5.events.some((e) => e.detail === `keystone_${adapt5A}`));

  const base1a = measureMasteryDps500F(m, '1A', 'c1_elementalist', 'L', 'wand', 'tower_shield', 40);
  const k4c1a = measureMasteryDps500F(m, '1A', 'c1_elementalist', 'L', 'wand', 'tower_shield', 40, {
    secondary: { kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4C', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 15 },
  });
  const gainPct = ((k4c1a.dps - base1a.dps) / base1a.dps) * 100;
  assert.ok(gainPct >= 6 && gainPct <= 24, `1A-L+4C k=15 gain=${gainPct.toFixed(2)}%`);
}

const m = createEnv();
verifyQuiverAndCarrierEligibility(m);
verifyLoadoutConservationAndRespecEviction(m);
const { w, snap } = verifyLiveHostStatSyncAnd3BDamage(m);
verifyManaShieldProcAndTimedStrip(m, w, snap);
verify7AVolleyAndIasScaling(m);
verifyUpkeepPayoffAnd4CConvergence(m);
console.log('[TEST V4.4.0.13] ALL P0 SYNC, COMBAT TIMING, UPKEEP, 4C CONVERGENCE & QUIVER CHECKS PASSED.');
