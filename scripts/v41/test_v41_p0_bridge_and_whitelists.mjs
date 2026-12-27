#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Phase 1 Gate: P0 5-Carrier Bridge, Soft-Skill Domains,
 * 6-Element Independent Penetration, Defense/Summon/Construct Mechanisms & Class Skill Whitelists.
 */

import { withActionTestLoadout } from './action_test_loadout.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

async function loadCoreSimBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-p0-bridge-'));
  const outfile = path.join(tmpDir, 'coresim_bundle.mjs');
  await build({
    entryPoints: ['src/core-sim/index.ts'],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    logLevel: 'silent',
  });
  await verifyElementMatrix(pathToFileURL(outfile).href);
  return import(pathToFileURL(outfile).href);
}

function findBaseId(mod, category, tier) {
  const found = mod.ALL_90_ITEM_BASES_V41.find((b) => b.category === category && b.tier === tier);
  assert.ok(found, `Missing base for ${category} / ${tier}`);
  return found.baseId;
}

function mkEquip(mod, uid, baseId, affixSpecs = [], extra = {}) {
  const base = mod.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(base, `Unknown baseId ${baseId}`);
  return {
    itemUid: uid,
    baseId,
    tier: base.tier,
    rarity: 'rare',
    itemLevel: 78,
    maxSockets: base.maxSockets,
    sockets: [],
    activeRunewordId: null,
    remainingFp: 20,
    maxInitialFp: 24,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: affixSpecs.map(([id, val]) => {
      const fam = mod.getAffixFamilyByIdV41(id);
      assert.ok(fam, `Unknown affixId ${id}`);
      return { affixId: id, scope: fam.scope, tier: 4, reqLevel: 1, payload: fam.buildPayload(val) };
    }),
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 20,
    dropSalvageDust: 3,
    ...extra,
  };
}

function mkTestBuild(classId, masteryId, level = 76) {
  return {
    version: '4.0.0',
    level,
    normalMilestonesCleared: 5,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints: { P: 8, Q: 12, T: 4, U: 6 },
    branchChoice: 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: classId === 'c3_astromancer' ? 'c1_elementalist' : 'c3_astromancer',
      secondaryMasteryId: classId === 'c3_astromancer' ? '1A' : '3A',
      resonanceChoiceId: classId === 'c3_astromancer' ? 'sec_1a_res_arc' : 'sec_3a_res_flux',
      inheritanceChoiceId: classId === 'c3_astromancer' ? 'sec_1a_inh_static' : 'sec_3a_inh_nova',
      transmutationChannels: [],
    },
    secondaryPoints: { r: 4, t: 2, inh: 3, k: 1 },
    allocatedAttributes: { str: 145, dex: 135, vit: 80, ene: 75 },
  };
}

function verifyClassSkillAffixWhitelists(mod) {
  const martial = mod.getAffixFamilyByIdV41('v41_aff_soft_martial_triad');
  const wild = mod.getAffixFamilyByIdV41('v41_aff_soft_wild_duad');
  const caster = mod.getAffixFamilyByIdV41('v41_aff_soft_caster_triad');

  for (const cat of [
    'one_hand_sword', 'one_hand_axe', 'two_hand_sword', 'two_hand_mace', 'polearm',
    'scepter', 'claw', 'dagger', 'hand_crossbow', 'light_boot', 'iron_boot',
    'light_shield', 'round_shield', 'tower_shield', 'heavy_helm', 'gloves', 'amulet',
  ]) {
    assert.ok(martial.allowedCategories.includes(cat), `martial_triad missing ${cat}`);
  }
  for (const cat of [
    'bow', 'heavy_crossbow', 'hand_crossbow', 'javelin', 'throwing_knife', 'throwing_axe',
    'two_hand_mace', 'polearm', 'staff', 'wand', 'spirit_crown', 'quiver', 'amulet',
  ]) {
    assert.ok(wild.allowedCategories.includes(cat), `wild_duad missing ${cat}`);
  }
  for (const cat of ['wand', 'staff', 'caster_focus', 'dagger', 'spirit_crown', 'amulet']) {
    assert.ok(caster.allowedCategories.includes(cat), `caster_triad missing ${cat}`);
  }
}

function avgCombatHits(mod, sess, snap, sl, heroSt, kit, skKey, enemyRes = 20) {
  const target = { rawLightRes: enemyRes, lowerResistTicks: 0, huntersMarkTicks: 0 };
  let sum = 0;
  for (let i = 0; i < 60; i++) {
    sum += mod.computeV41AwareHeroSkillHitV4({
      sess, snap, sl, heroSt, kit, skKey, targetEnemy: target, isAoe: false,
    });
  }
  return sum / 60;
}

function verifyFiveCarriersLiveDamageIsolation(mod) {
  const emptySatchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };

  const b5 = mkTestBuild('c5_paladin', '5B');
  const sess5Base = mod.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's5', heroName: '圣盾', build: b5 });
  const shPlain = mkEquip(mod, 'sh0', findBaseId(mod, 'tower_shield', 'exceptional'));
  const shSmite = mkEquip(mod, 'sh1', findBaseId(mod, 'tower_shield', 'exceptional'), [['v41_aff_local_shield_ed', 1.10], ['v41_aff_local_shield_block', 0.15]]);
  const snap5Plain = mod.compileLoadoutToBattleWorldV4({ build: b5, equippedBySlot: { offHand: shPlain }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const snap5Smite = mod.compileLoadoutToBattleWorldV4({ build: b5, equippedBySlot: { offHand: shSmite }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const st5Plain = {}; mod.applyV41FullOverlayToHeroStatsV4(st5Plain, sess5Base, snap5Plain);
  const st5Smite = {}; mod.applyV41FullOverlayToHeroStatsV4(st5Smite, sess5Base, snap5Smite);
  assert.ok(st5Smite.v41ShieldSmitePhys > st5Plain.v41ShieldSmitePhys);
  assert.ok(st5Smite.shield_block_pct > st5Plain.shield_block_pct);
  assert.ok(
    avgCombatHits(mod, sess5Base, snap5Smite, null, st5Smite, { isCaster: false }, 'chain_light') >
    avgCombatHits(mod, sess5Base, snap5Plain, null, st5Plain, { isCaster: false }, 'chain_light') * 1.35,
  );

  const b6 = mkTestBuild('c6_assassin', '6B');
  const sess6 = mod.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's6', heroName: '凤凰', build: b6 });
  const btPlain = mkEquip(mod, 'bt0', findBaseId(mod, 'light_boot', 'normal'));
  const btGodly = mkEquip(mod, 'bt1', findBaseId(mod, 'iron_boot', 'elite'), [['v41_aff_local_boot_ed', 1.20], ['v41_aff_local_boot_ias', 28]]);
  const snap6Plain = mod.compileLoadoutToBattleWorldV4({ build: b6, equippedBySlot: { boots: btPlain }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const snap6Godly = mod.compileLoadoutToBattleWorldV4({ build: b6, equippedBySlot: { boots: btGodly }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  assert.equal(snap6Godly.heroWear.disabledSlots.length, 0);
  const st6Plain = {}; mod.applyV41FullOverlayToHeroStatsV4(st6Plain, sess6, snap6Plain);
  const st6Godly = {}; mod.applyV41FullOverlayToHeroStatsV4(st6Godly, sess6, snap6Godly);
  assert.ok(st6Godly.v41BootKickPhys > st6Plain.v41BootKickPhys * 2);
  assert.ok(st6Godly.increased_attack_speed >= st6Plain.increased_attack_speed + 28);
  assert.ok(
    avgCombatHits(mod, sess6, snap6Godly, null, st6Godly, { isCaster: false }, 'chain_light') >
    avgCombatHits(mod, sess6, snap6Plain, null, st6Plain, { isCaster: false }, 'chain_light') * 1.6,
  );

  const b8 = mkTestBuild('c8_druid', '8B');
  const sess8 = mod.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's8', heroName: '狂狼', build: b8 });
  const snap8Naked = mod.compileLoadoutToBattleWorldV4({ build: b8, equippedBySlot: {}, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const amuClaw = mkEquip(mod, 'am8', findBaseId(mod, 'amulet', 'exceptional'), [['v41_aff_body_claw_scale', 0.85], ['v41_aff_body_claw_flat_phys', 48], ['v41_aff_body_claw_flat_fire', 55]]);
  const snap8Claw = mod.compileLoadoutToBattleWorldV4({ build: b8, equippedBySlot: { amulet: amuClaw }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const st8Naked = {}; mod.applyV41FullOverlayToHeroStatsV4(st8Naked, sess8, snap8Naked);
  const st8Claw = {}; mod.applyV41FullOverlayToHeroStatsV4(st8Claw, sess8, snap8Claw);
  assert.ok(st8Claw.v41ClawBodyPhys > st8Naked.v41ClawBodyPhys * 1.8);
  assert.ok(
    avgCombatHits(mod, sess8, snap8Claw, null, st8Claw, { isCaster: false }, 'chain_light') >
    avgCombatHits(mod, sess8, snap8Naked, null, st8Naked, { isCaster: false }, 'chain_light') * 1.55,
  );

  const b1 = mkTestBuild('c1_elementalist', '1A');
  const sess1 = mod.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's1', heroName: '雷法', build: b1 });
  const bigSword = mkEquip(mod, 'sw1', findBaseId(mod, 'two_hand_sword', 'elite'), [['v41_aff_local_wep_ed', 1.30]]);
  const spellWand = mkEquip(mod, 'wd1', findBaseId(mod, 'wand', 'normal'), [['v41_aff_soft_caster_triad', 3], ['v41_aff_pen_light', 15]], {
    corruptionPayload: { spellAddedFlat: [0, 0, 0, 120, 0, 0], globalIncByElement: [0, 0, 0, 0.40, 0, 0] },
  });
  const snap1Sword = mod.compileLoadoutToBattleWorldV4({ build: b1, equippedBySlot: { mainHand: bigSword }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const snap1Wand = mod.compileLoadoutToBattleWorldV4({ build: b1, equippedBySlot: { mainHand: spellWand }, relicSatchel: emptySatchel, catalog: mod.FORMAL_CATALOG_V41 });
  const st1Sword = {}; mod.applyV41FullOverlayToHeroStatsV4(st1Sword, sess1, snap1Sword);
  const st1Wand = {}; mod.applyV41FullOverlayToHeroStatsV4(st1Wand, sess1, snap1Wand);
  assert.ok(
    avgCombatHits(mod, sess1, snap1Wand, null, st1Wand, { isCaster: true }, 'chain_light') >
    avgCombatHits(mod, sess1, snap1Sword, null, st1Sword, { isCaster: true }, 'chain_light') * 1.5,
  );
}

function verifySoftSkillsPierceResCapsAndMechanisms(mod) {
  const emptySatchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };
  const b4 = mkTestBuild('c4_bloodsworn', '4C', 76);
  const sess4Base = { ...mod.createFreshPioneerSessionV41({ accountId: 'a', domain: 'normal', slotId: 's4', heroName: '破军', build: b4 }), difficulty: 'hell' };

  const polearm = mkEquip(mod, 'pl4', findBaseId(mod, 'polearm', 'elite'), [['v41_aff_soft_martial_triad', 3], ['v41_aff_loop_parry', 0.20]], {
    corruptionPayload: { sourcePenetration: [14, 8, 6, 10, 12, 18], moveSpeedPct: 25, commandPerm: 42, constructCapBonus: 2, deploySpeedPct: 30 },
  });
  const gloves = mkEquip(mod, 'gl4', findBaseId(mod, 'gloves', 'elite'), [['v41_aff_loop_slot_p_focus', 2], ['v41_aff_loop_slot_q_focus', 2]]);
  const amulet = mkEquip(mod, 'am4', findBaseId(mod, 'amulet', 'elite'), [['v41_aff_soft_inheritance', 3], ['v41_aff_loop_mana_shield', 0.25], ['v41_aff_max_fire_res', 5]], {
    corruptionPayload: { resistances: [0, 190, 175, 175, 175, 0] },
  });

  const snap = mod.compileLoadoutToBattleWorldV4({
    build: b4,
    equippedBySlot: { mainHand: polearm, gloves, amulet },
    relicSatchel: emptySatchel,
    catalog: mod.FORMAL_CATALOG_V41,
  });
  assert.equal(snap.heroWear.disabledSlots.length, 0);
  const st = { primaryDamageElem: 'phys' };
  mod.applyV41FullOverlayToHeroStatsV4(st, sess4Base, snap);

  assert.equal(st.v41_class_skill_bonus, 3);
  assert.equal(mod.getEffectiveHeroSkillBonus(st), 3);
  assert.equal(st.v41_slot_soft.P, 2);
  assert.equal(st.v41_slot_soft.Q, 2);
  assert.equal(st.v41_inheritance_soft, 3);
  const crossBase = mod.calcSecondaryCrossSkillProfile('horadric_arcanist', 'A', 3, 10, {}, 76);
  const crossBoosted = mod.calcSecondaryCrossSkillProfile('horadric_arcanist', 'A', 3, 10, st, 76);
  assert.equal(crossBoosted.effRank, crossBase.effRank + 3);

  assert.deepEqual(st.pierce_by_elem, { phys: 14, fire: 8, cold: 6, light: 10, poison: 12, magic: 18 });
  assert.equal(st.enemy_light_res_pierce, 14);

  assert.equal(st.max_fire_resist_cap, 80);
  assert.equal(st.uncapped_fire_resist, 90);
  assert.equal(st.fire_resist, 80);

  assert.equal(st.faster_run_walk, 25);
  assert.equal(st.v41_command_perm, 42);
  assert.ok(st.v41_summon_cap > 4);
  assert.equal(st.v41_construct_cap, 8);
  assert.equal(st.v41_deploy_speed_pct, 30);
  assert.equal(st.v41_weapon_parry_pct, Math.round(snap.weaponParryChance * 100));
  assert.equal(st.v41_weapon_parry_pct, 30);
  assert.equal(st.v41_mana_shield_ratio, 0.25);

  const mockCombat = { hero: { hp: 500, maxHp: 500, mana: 200, maxMana: 200, mp: 200, absorbShield: 0 } };
  const guaranteedHitSt = { ...st, v41_has_block_shield: false, v41_weapon_parry_pct: 0, v41_dodge_pct: 0, est_evade_pct: 0 };
  let absorbedAny = false;
  for (let k = 0; k < 25; k++) {
    const defRes = mod.applyV41HeroIncomingHitDefenseV4(mockCombat, guaranteedHitSt, 100);
    if (!defRes.avoided && defRes.manaAbsorbed > 0) {
      assert.equal(defRes.manaAbsorbed, 25);
      assert.equal(defRes.hpLost, 75);
      absorbedAny = true;
      break;
    }
  }
  assert.equal(absorbedAny, true, 'Expected Mana Shield to absorb 25% incoming hit from mana');
}

async function verifyElementMatrix(url) {
  // Separate module instances start from the same RNG state and consume two rolls per hit.
  const [base, ...boosts] = await Promise.all(Array.from({ length: 7 }, (_, i) => import(`${url}?inc=${i}`)));
  const elements = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'];
  const wrong = [];
  let slots = 0, spells = 0;
  for (const m of base.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const build = { ...mkTestBuild(m.classId, m.masteryId, 70), primaryPoints: { P:10, Q:10, T:10, U:10 },
      secondary: { kind:'none', transmutationChannels:[] }, secondaryPoints: { r:0, t:0, inh:0, k:0 } };
    const actionLoadout = withActionTestLoadout({}, m.masteryId).compilerLoadout;
    const carrierBase = base.ALL_90_ITEM_BASES_V41.find(b => b.category === actionLoadout.mainHand.category && b.tier === 'normal');
    assert.ok(carrierBase, `${m.masteryId}: explicit carrier base`);
    const snap = base.compileLoadoutToBattleWorldV4({ build,
      equippedBySlot: { mainHand: mkEquip(base, `matrix-${m.masteryId}`, carrierBase.baseId) },
      relicSatchel: { capacity:9, unlockedCapacity:6, equippedRelics:[] }, catalog:base.FORMAL_CATALOG_V41 });
    assert.equal(snap.heroWear.disabledSlots.length, 0);
    for (const [slot, skKey] of Object.entries({ P:'static_field', Q:'chain_light', T:'curse_lr', U:'light_bolt' })) {
      const { components, skillId } = m.slots[slot];
      const isSpell = components[0].baseKind === 'S';
      slots++; if (isSpell) spells++;
      const native = isSpell ? components[0].nativeElement : 'phys';
      const gear = { sourceId:'test', stage:2, from:native, to:native === 'fire' ? 'cold' : 'fire', ratio:0.5 };
      const secondary = m.classId === 'c2_necromancer' ? ['c1_elementalist','1A','1a_t_all_to_light','light']
        : ['c2_necromancer','2B','2b_t_all_to_poison','poison'];
      const [secondaryClassId, secondaryMasteryId, channelId, to] = secondary;
      const dual = { ...build, secondaryPoints:{ ...build.secondaryPoints, t:15 },
        secondary:{ kind:'dual_class', secondaryClassId, secondaryMasteryId, transmutationChannels:[{ channelId, points:15 }] } };
      for (const [spec, edges] of [[build, []], [build, [gear]], [dual, []], [dual, [gear]]]) {
        const hit = (mod, inc) => mod.computeV41AwareHeroSkillHitV4({ sess:{ build:spec }, sl:null, heroSt:{},
          kit:{ isCaster:!isSpell }, skKey, targetEnemy:{ rawLightRes:0 }, isAoe:false,
          snap:{ ...withActionTestLoadout(snap, m.masteryId), stage2Conversions:edges, globalIncByElement:elements.map(e => Number(e === inc)) } });
        const plain = hit(base);
        const deltas = elements.map((e, i) => hit(boosts[i], e) - plain);
        const total = deltas.reduce((a, b) => a + b, 0);
        const expected = elements.map(e => Number(e === native));
        if (edges.length) { expected[elements.indexOf(native)] -= 0.5; expected[elements.indexOf(gear.to)] += 0.5; }
        if (spec === dual && native !== to) {
          const nativeIdx = elements.indexOf(native);
          const moved = Math.min(expected[nativeIdx], 0.6);
          expected[nativeIdx] -= moved; expected[elements.indexOf(to)] += moved;
        }
        if (!total || deltas.some((d, i) => Math.abs(d - total * expected[i]) > 2)) {
          wrong.push(`${skillId} ${spec.secondary.kind} gear=${edges.length}: ${expected} -> ${deltas}`);
        }
      }
    }
  }
  assert.deepEqual([slots, spells], [84, 48]);
  assert.deepEqual(wrong, []);
  // The production slots are single-component. Exercise a split skill in the isolated test modules.
  const build = mkTestBuild('c3_astromancer', '3B', 70);
  const snap = base.compileLoadoutToBattleWorldV4({ build, equippedBySlot:{},
    relicSatchel:{ capacity:9, unlockedCapacity:6, equippedRelics:[] }, catalog:base.FORMAL_CATALOG_V41 });
  const split = (mod, inc) => {
    const { components } = mod.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === '3B').slots.Q;
    const original = components[0];
    components.splice(0, 1, { ...original, segmentWeight:0.25, routeMultiplier:2 },
      { ...original, componentId:'test_second', nativeElement:'cold', segmentWeight:0.75, routeMultiplier:1 });
    try {
      return mod.computeV41AwareHeroSkillHitV4({ sess:{ build }, heroSt:{}, skKey:'chain_light', targetEnemy:{ rawLightRes:0 },
        snap:{ ...snap, globalIncByElement:elements.map(e => Number(e === inc)) } });
    } finally { components.splice(0, 2, original); }
  };
  const plain = split(base);
  const cold = split(boosts[2], 'cold') - plain, magic = split(boosts[5], 'magic') - plain;
  assert.ok(magic > 0 && Math.abs(cold - magic * 1.5) <= 2, `split: ${cold}/${magic}`);
  console.log('C05: 72 slots × 4 conversion cases × 7 rolls + weighted split passed');
}
function verifyCombatRngIsolation(mod) {
  const build = mkTestBuild('c1_elementalist', '1A');
  const sess = mod.createFreshPioneerSessionV41({ accountId: 'rng', domain: 'normal', slotId: 'rng', heroName: '重放', build });
  const snap = mod.compileLoadoutToBattleWorldV4({ build, equippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 6, equippedRelics: [] }, catalog: mod.FORMAL_CATALOG_V41 });
  const hit = rngState => mod.computeV41AwareHeroSkillHitV4({ sess, snap, sl: null, heroSt: {}, kit: {},
    skKey: 'static_field', targetEnemy: { rawLightRes: 0 }, isAoe: false, rngState });
  const a = { rng: sess.runtime.rng }, b = JSON.parse(JSON.stringify(a));
  const unrelated = { rng: mod.createRngStreamsV4(9191) };
  const original = sess.runtime.rng;
  const expected = Array.from({ length: 60 }, () => hit(a));
  const actual = Array.from({ length: 60 }, () => { hit(unrelated); return hit(b); });
  assert.ok(expected.every(n => n > 0));
  assert.deepEqual(actual, expected, 'Skill variance/crit must replay despite unrelated rolls');
  assert.deepEqual(a.rng, b.rng);
  assert.notEqual(a.rng.combatHitAndCrit, original.combatHitAndCrit);
  for (const key of ['triggerAndProc', 'lootAndForge', 'encounterSpawn']) assert.equal(a.rng[key], original[key]);
  assert.deepEqual(sess.runtime.rng, original, 'Bridge must not mutate the immutable session');
  const checkpoint = JSON.parse(JSON.stringify(a));
  assert.deepEqual(Array.from({ length: 20 }, () => hit(a)), Array.from({ length: 20 }, () => hit(checkpoint)));
  console.log('Combat RNG: skill variance/crit isolation, immutable session and checkpoint continuation passed');
}
async function main() {
  const mod = await loadCoreSimBundle();
  verifyClassSkillAffixWhitelists(mod);
  verifyFiveCarriersLiveDamageIsolation(mod);
  verifyCombatRngIsolation(mod);
  verifySoftSkillsPierceResCapsAndMechanisms(mod);
  console.log('[V4.1 Phase-1 P0 Bridge Gate GREEN] 5-Carrier Isolation (W/S/B/K/C) + 3 Soft-Skill Domains + 6-Element Independent Pierce + Hell Overcap/MaxRes + Block/Parry/ManaShield/FRW/Summon/Construct + Class Skill Whitelists ALL PASSED!');
}

main().catch((err) => {
  console.error('[V4.1 Phase-1 P0 Bridge Gate FAILED]', err);
  process.exit(1);
});
