#!/usr/bin/env node
/**
 * PerpetualDusk V4.2 (v4.2.0.5) · Standalone Verification for M04 & M13
 * Covers: 22 six-element monsters, 12 affixes (poison_enchanted fix), resistance/immunity/noImmune windows,
 * Hell WT0 pure single-element protection, curses, DoTs, cleanse-before-DoT priority, live auras,
 * electric thorns per-enemy ICD, mana burn floor, wave cleanup, and checkpoint replay parity.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-0-5-'));

function near(actual, expected, msg, eps = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

const WAYPOINT_NO_IMMUNE_SAMPLES = [
  ['wp_a1_pit', ['light', 'poison', 'phys']],
  ['wp_a1_crypt', ['fire', 'magic']],
  ['wp_a1_countess', ['phys', 'light', 'magic']],
  ['wp_a1_andariel', ['fire']],
  ['wp_a2_tunnels', ['cold', 'phys']],
  ['wp_a2_sun_arena', ['fire', 'poison']],
  ['wp_a2_arcane', ['fire', 'cold', 'light']],
  ['wp_a2_duriel', ['fire', 'light']],
  ['wp_a3_flayer_mire', ['fire', 'cold']],
  ['wp_a3_kurast_outpost', ['phys', 'poison', 'cold']],
  ['wp_a3_travincal', ['cold', 'phys']],
  ['wp_a3_mephisto', ['fire', 'phys']],
  ['wp_a4_sanctum_cloister', ['magic', 'poison', 'light']],
  ['wp_a4_astral_plains', ['fire', 'cold', 'phys']],
  ['wp_a4_river', ['cold']],
  ['wp_a4_diablo', ['cold', 'magic']],
  ['wp_a5_ancients_cavern', ['fire', 'light']],
  ['wp_a5_nihlathak', ['fire', 'light']],
  ['wp_a5_worldstone', ['magic']],
  ['wp_a5_baal', ['phys', 'light']],
];

const HEAVY_AFFIXES = ['fire_enchanted', 'cold_enchanted', 'lightning_enchanted', 'poison_enchanted', 'stone_skin', 'magic_resistant'];
const DYN_BUFF_ALL = { phys: 60, fire: 60, cold: 60, light: 60, poison: 60, magic: 60 };
const NO_SUNDER = [false, false, false, false, false, false];

function loadBundle() {
  const outfile = join(tmp, 'v42_0_5_bundle.cjs');
  buildSync({
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42';
        export { V4_ELEMENTS, ELEMENT_INDEX_V4 } from './src/core-sim/v4/contracts/elements';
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

function testMonsterCatalogAndAffixDefs(api) {
  const atlas = JSON.parse(readFileSync(join(root, 'src/render-stage/assets/spriteAtlasMeta.json'), 'utf8'));
  assert.equal(api.ALL_22_MONSTERS_V42.length, 22, 'must have exactly 22 ecological monsters');
  assert.equal(api.getActMonsterTemplatesV42(1).length, 6, 'Act 1 must have 6 monsters');
  for (const act of [2, 3, 4, 5]) assert.equal(api.getActMonsterTemplatesV42(act).length, 4);

  const expectedPoison = {
    a1_fallen_imp: 0, a1_goatman_brute: -5, a1_spear_rogue: 10, a1_corrupt_archer: 10,
    a1_plague_ghoul: 48, a1_abbey_hexer: 35, a2_scarab_vanguard: 25, a2_slinger_cat: 35,
    a2_unraveler_mage: 40, a2_claw_viper: 10, a3_blowgun_fetish: 45, a3_council_zealot: 20,
    a3_zakarum_hierophant: 20, a3_stygian_mauler: 5, a4_burning_soul: 30, a4_oblivion_knight: 20,
    a4_venom_pitlord: 42, a4_doom_knight: 15, a5_frenzy_minotaur: 15, a5_succubus_siren: 30,
    a5_bone_javazon: 20, a5_hellfire_imp: 10,
  };
  for (const m of api.ALL_22_MONSTERS_V42) {
    assert.ok(api.MONSTER_ROLE_META_V42[m.role], `role ${m.role} missing`);
    assert.equal(typeof api.MONSTER_ROLE_META_V42[m.role].stageXOffset, 'number');
    assert.ok(atlas.hd2d_units[m.spriteKey] && atlas.fc8_units[m.spriteKey], `spriteKey missing: ${m.spriteKey}`);
    for (const el of api.V4_ELEMENTS) assert.equal(typeof m.resDelta[el], 'number', `${m.id}.${el}`);
    assert.equal(m.resDelta.poison, expectedPoison[m.id], `${m.id} poison resDelta`);
  }

  assert.equal(api.ENEMY_AFFIX_IDS_V42.length, 12);
  assert.deepEqual(api.ENEMY_AFFIX_DEFS_V42.poison_enchanted.res, { poison: 75 });
  assert.equal(api.ENEMY_AFFIX_DEFS_V42.poison_enchanted.dotKind, 'poison');
  assert.equal(api.ENEMY_AFFIX_DEFS_V42.conviction_aura.strip, 50);
  assert.equal(api.ENEMY_AFFIX_DEFS_V42.conviction_aura.uberStrip, 80);
  assert.equal(api.ENEMY_AFFIX_DEFS_V42.mana_burn.manaBurn, 0.22);
  assert.equal(api.getEliteAffixCountV42('normal', 0), 1);
  assert.equal(api.getEliteAffixCountV42('nightmare', 0), 2);
  assert.deepEqual([0, 1, 2, 3].map((wt) => api.getEliteAffixCountV42('hell', wt)), [3, 3, 4, 4]);

  const s0 = api.fixture.offlinePlan.rngStart;
  const rolled = api.rollEliteAffixesV42(s0, 'hell', 3);
  assert.equal(rolled.affixIds.length, 4);
  assert.equal(new Set(rolled.affixIds).size, 4);
  assert.equal(rolled.streams.combatHitAndCrit, s0.combatHitAndCrit);
  assert.equal(rolled.streams.triggerAndProc, s0.triggerAndProc);
  assert.equal(rolled.streams.lootAndForge, s0.lootAndForge);
  assert.notEqual(rolled.streams.encounterSpawn, s0.encounterSpawn);
  console.log('[M04-Catalog] 22 six-element monsters, 5 roles, 12 affixes & RNG isolation OK');
}

function testM04NormalNightmareAndCampaignProtection(api) {
  for (const m of api.ALL_22_MONSTERS_V42) {
    for (const [diff, cap] of [['normal', 70], ['nightmare', 88]]) {
      for (const identity of ['normal', 'elite', 'boss']) {
        const out = api.resolveMonsterResistancesV42({
          resDelta: m.resDelta, difficulty: diff, sourceKind: 'waypoint', identity,
          affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL,
        });
        assert.equal(out.immuneElements.length, 0);
        assert.ok(out.resistances.every((r) => r >= -50 && r <= cap && r < 100));
      }
    }
    const hellNorm = api.resolveMonsterResistancesV42({
      resDelta: m.resDelta, difficulty: 'hell', tormentTier: 3, sourceKind: 'waypoint',
      identity: 'normal', dynamicBuffRes: DYN_BUFF_ALL,
    });
    assert.equal(hellNorm.immuneElements.length, 0);
    assert.ok(hellNorm.resistances.every((r) => r <= 90));

    for (const [identity, cap] of [['normal', 90], ['elite', 95], ['boss', 85]]) {
      const out = api.resolveMonsterResistancesV42({
        resDelta: m.resDelta, difficulty: 'hell', tormentTier: 0, sourceKind: 'expedition',
        identity, affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL,
      });
      assert.equal(out.immuneElements.length, 0);
      assert.ok(out.resistances.every((r) => r <= cap));
      for (let e = 0; e < 6; e++) {
        const pre = [0, 0, 0, 0, 0, 0];
        pre[e] = 1000;
        const dmg = api.resolveResistancesAndArmorV4({
          preMitByElement: pre, attackerLevel: 80, sunderAuthorized: NO_SUNDER,
          target: { isMonster: true, resistances: out.resistances, currentLife: 10000, currentShield: 0, currentMana: 0 },
        }).totalMitigatedDamage;
        assert.ok(dmg > 0, `Pure single-element ${api.V4_ELEMENTS[e]} blocked on Hell WT0 expedition ${m.id} (${identity})`);
      }
    }
  }
  assert.equal(api.resolveMonsterResistancesV42({ resDelta: api.getMonsterTemplateByIdV42('a4_burning_soul').resDelta, difficulty: 'hell', sourceKind: 'waypoint', identity: 'normal' }).resProfile.light, 90);
  assert.equal(api.resolveMonsterResistancesV42({ resDelta: api.getMonsterTemplateByIdV42('a4_venom_pitlord').resDelta, difficulty: 'hell', sourceKind: 'waypoint', identity: 'normal' }).resProfile.fire, 85);
  assert.equal(api.resolveMonsterResistancesV42({ resDelta: api.getMonsterTemplateByIdV42('a5_bone_javazon').resDelta, difficulty: 'hell', sourceKind: 'waypoint', identity: 'normal' }).resProfile.cold, 88);
  console.log('[M04-Campaign] Normal/NM zero-immune, Hell normal <= 90 & WT0 expedition pure single-element OK');
}

function testM04WaypointImmunitiesAndBossRules(api) {
  const wpFix = api.fixture.waypoint;
  for (const mobId of wpFix.monsterIds) {
    const mob = api.getMonsterTemplateByIdV42(mobId);
    for (const wt of [0, 1]) {
      const res = api.resolveMonsterResistancesV42({
        resDelta: mob.resDelta, difficulty: 'hell', tormentTier: wt, sourceKind: 'waypoint',
        identity: 'elite', noImmuneElements: wpFix.noImmuneElements, affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL,
      });
      assert.equal(res.immuneElements.length, 1);
      for (const el of wpFix.noImmuneElements) assert.ok(res.resProfile[el] < 100);
    }
    const wt3 = api.resolveMonsterResistancesV42({
      resDelta: mob.resDelta, difficulty: 'hell', tormentTier: 3, sourceKind: 'waypoint',
      identity: 'elite', noImmuneElements: wpFix.noImmuneElements, affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL,
      allowDualImmune: true,
    });
    assert.equal(wt3.immuneElements.length, 2);
    for (const el of wpFix.noImmuneElements) assert.ok(wt3.resProfile[el] < 100);
  }

  const seenPrimaryImm = new Set();
  for (const [wpId, noImm] of WAYPOINT_NO_IMMUNE_SAMPLES) {
    for (const m of api.ALL_22_MONSTERS_V42) {
      const wt0 = api.resolveMonsterResistancesV42({
        resDelta: m.resDelta, difficulty: 'hell', tormentTier: 0, sourceKind: 'waypoint',
        identity: 'elite', noImmuneElements: noImm, affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL,
      });
      assert.equal(wt0.immuneElements.length, 1);
      seenPrimaryImm.add(wt0.immuneElements[0]);
      const wt3 = api.resolveMonsterResistancesV42({
        resDelta: m.resDelta, difficulty: 'hell', tormentTier: 3, sourceKind: 'waypoint',
        identity: 'elite', noImmuneElements: noImm, affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL, allowDualImmune: true,
      });
      assert.ok(wt3.immuneElements.length >= 1 && wt3.immuneElements.length <= 2);
      for (const el of noImm) assert.ok(wt0.resProfile[el] < 100 && wt3.resProfile[el] < 100, `${wpId}/${m.id} ${el}`);
      for (const el of api.V4_ELEMENTS) {
        const expectedOk = wt3.immuneElements.includes(el) ? wt3.resProfile[el] >= 105 && wt3.resProfile[el] <= 115 : wt3.resProfile[el] <= 95;
        assert.ok(expectedOk, `${wpId}/${m.id} ${el}=${wt3.resProfile[el]}`);
      }
    }
  }
  assert.equal(seenPrimaryImm.size, 6, 'legal hell waypoint samples must cover all 6 immune elements');

  const keyBoss = api.resolveMonsterResistancesV42({
    resDelta: api.getMonsterTemplateByIdV42('a1_abbey_hexer').resDelta, difficulty: 'hell', tormentTier: 3,
    sourceKind: 'waypoint', identity: 'key_boss', noImmuneElements: ['phys', 'light', 'magic'],
    affixIds: HEAVY_AFFIXES, dynamicBuffRes: DYN_BUFF_ALL,
  });
  assert.equal(keyBoss.immuneElements.length, 0);
  assert.ok(keyBoss.resistances.every((r) => r <= 95));

  const andy = api.resolveMonsterResistancesV42({
    resDelta: api.getMonsterTemplateByIdV42('a1_plague_ghoul').resDelta, difficulty: 'hell', tormentTier: 0,
    sourceKind: 'expedition', identity: 'boss', noImmuneElements: ['fire'], bossBaseOverrides: { fire: -50 },
  });
  assert.equal(andy.resProfile.fire, -50);

  const wt3BossBlocked = api.resolveMonsterResistancesV42({
    resDelta: api.getMonsterTemplateByIdV42('a4_doom_knight').resDelta, difficulty: 'hell', tormentTier: 3,
    sourceKind: 'waypoint', identity: 'boss', noImmuneElements: ['cold', 'magic'],
    bossBaseOverrides: { cold: 110, fire: 110 },
  });
  assert.ok(wt3BossBlocked.resProfile.cold <= 95);
  assert.equal(wt3BossBlocked.resProfile.fire, 110);

  const ghoulImm = api.resolveMonsterResistancesV42({
    resDelta: api.getMonsterTemplateByIdV42('a1_plague_ghoul').resDelta, difficulty: 'hell', tormentTier: 0,
    sourceKind: 'waypoint', identity: 'elite', noImmuneElements: ['fire', 'magic'],
  });
  assert.equal(ghoulImm.immuneElements[0], 'poison');
  assert.equal(api.resolveResistancesAndArmorV4({
    preMitByElement: [0, 0, 0, 0, 1000, 0], attackerLevel: 85, sunderAuthorized: NO_SUNDER,
    sourcePenetration: [0, 0, 0, 0, 50, 0],
    target: { isMonster: true, resistances: ghoulImm.resistances, currentLife: 5000, currentShield: 0, currentMana: 0 },
  }).totalMitigatedDamage, 0);
  near(api.resolveResistancesAndArmorV4({
    preMitByElement: [0, 0, 0, 0, 1000, 0], attackerLevel: 85, sunderAuthorized: [false, false, false, false, true, false],
    sourcePenetration: [0, 0, 0, 0, 50, 0],
    target: { isMonster: true, resistances: ghoulImm.resistances, currentLife: 5000, currentShield: 0, currentMana: 0 },
  }).totalMitigatedDamage, 150, 'sundered immune poison => 150');
  console.log('[M04-Immunity] All 20 noImmune windows, WT0-WT3 elites, bosses & sunder math OK');
}

function testM13DotsAndRegen(api) {
  const baseDef = { uncappedResistances: [0, 50, 50, 50, 0, 0], maxResCaps: [75, 75, 75, 75, 75, 75], physDr: 0.1 };
  let st = api.createEnemyStatusRuntimeStateV42(0);
  st = api.applyDotToHeroV42(st, { kind: 'poison', enemyAtkDmg: 100, attackerLevel: 70, sourceEnemyId: 'm1' });
  let hp = 1000;
  for (let f = 1; f <= 9; f++) {
    const step = api.stepEnemyStatusFrameV42({ state: st, heroHp: hp, heroMaxHp: 1000, heroDefense: baseDef, aliveEnemies: [] });
    assert.equal(step.dotTicks.length, 0);
    st = step.state;
    hp = step.heroHp;
  }
  st = api.applyDotToHeroV42(st, { kind: 'poison', enemyAtkDmg: 200, attackerLevel: 70, sourceEnemyId: 'm2' });
  assert.equal(st.dots.poison.nextTickInFrames, 16, 'refresh must not delay next DoT tick');
  assert.equal(st.dots.poison.remainingFrames, 100);
  st = api.applyDotToHeroV42(st, { kind: 'bleed', enemyAtkDmg: 100, attackerLevel: 70, sourceEnemyId: 'm3' });
  assert.equal(api.computeHeroStatusModifiersV42(st, baseDef, []).healEfficiencyMult, 0.65);

  const tickFrames = { poison: [], bleed: [] };
  for (let f = 10; f <= 40; f++) {
    const step = api.stepEnemyStatusFrameV42({ state: st, heroHp: hp, heroMaxHp: 1000, heroDefense: baseDef, aliveEnemies: [] });
    for (const tk of step.dotTicks) tickFrames[tk.kind].push({ frame: tk.frame, dmg: tk.mitigatedDamage });
    st = step.state;
    hp = step.heroHp;
  }
  assert.equal(tickFrames.poison.length, 1);
  assert.equal(tickFrames.poison[0].frame, 25);
  near(tickFrames.poison[0].dmg, 36, 'refreshed poison uses stronger tick damage');
  assert.equal(tickFrames.bleed.length, 1);
  assert.equal(tickFrames.bleed[0].frame, 34);

  near(api.calcEffectiveMonsterRegenPctV42(2.8, false, false), 2.8, 'regen no DoT');
  near(api.calcEffectiveMonsterRegenPctV42(2.8, true, false), 1.4, 'regen poison');
  near(api.calcEffectiveMonsterRegenPctV42(2.8, false, true), 1.4, 'regen bleed');
  near(api.calcEffectiveMonsterRegenPctV42(2.8, true, true), 1.4, 'regen poison+bleed halves once');
  console.log('[M13-DoT] First tick frame 25, refresh without delay/stack & regen halving OK');
}

function testM13CursesAurasAndCleansePriority(api) {
  let cSt = api.createEnemyStatusRuntimeStateV42(0);
  cSt = api.applyCurseToHeroV42(cSt, 'amplify');
  cSt = api.applyCurseToHeroV42(cSt, 'amplify');
  cSt = api.applyCurseToHeroV42(cSt, 'decrepify');
  cSt = api.applyCurseToHeroV42(cSt, 'lower_resist');
  cSt = api.applyCurseToHeroV42(cSt, 'blood_mana');

  const eliteConv = { id: 'e_conv', hp: 500, atkDmg: 100, affixIds: ['conviction_aura'] };
  const uberMeph = { id: 'u_meph', hp: 5000, atkDmg: 200, isUber: true, isUberMephisto: true, affixIds: ['conviction_aura'] };
  assert.equal(api.getActiveEnemyConvictionStripV42([eliteConv]), 50);
  assert.equal(api.getActiveEnemyConvictionStripV42([eliteConv, uberMeph]), 80);
  assert.equal(api.getActiveEnemyConvictionStripV42([eliteConv, { ...uberMeph, hp: 0 }]), 50);

  const lowDef = { uncappedResistances: [0, -30, 10, 100, 0, 0], maxResCaps: [75, 75, 75, 75, 75, 75] };
  const mods = api.computeHeroStatusModifiersV42(cSt, lowDef, [eliteConv, uberMeph]);
  near(mods.physVulnerability, 0.53, 'amplify+decrepify=0.53');
  assert.equal(mods.actionFrameMult, 1.2);
  assert.deepEqual(mods.effectiveResistances, [0, -100, -95, -5, -25, -25]);

  near(api.resolveBloodManaOnSpendV42(cSt, 500, 100).hpLost, 15, 'blood_mana 15%');
  assert.equal(api.resolveBloodManaOnSpendV42(cSt, 10, 100).nextHp, 1, 'blood_mana non-lethal');
  assert.equal(api.resolveBloodManaOnSpendV42(cSt, 500, 0).hpLost, 0, 'zero spend costs 0 HP');

  let pSt = api.createEnemyStatusRuntimeStateV42(0);
  pSt = api.applyCurseToHeroV42(pSt, 'lower_resist');
  pSt = api.applyCurseToHeroV42(pSt, 'amplify');
  pSt = api.applyDotToHeroV42(pSt, { kind: 'burn', enemyAtkDmg: 200, attackerLevel: 80, sourceEnemyId: 'e_conv' });
  const wardDef = { uncappedResistances: [0, 50, 50, 50, 50, 50], maxResCaps: [75, 75, 75, 75, 75, 75] };
  const gambit = { enabled: true, thresholdPct: 72, wardCooldownFrames: 125 };
  for (let f = 1; f <= 24; f++) {
    pSt = api.stepEnemyStatusFrameV42({ state: pSt, heroHp: 900, heroMaxHp: 1000, heroDefense: wardDef, aliveEnemies: [eliteConv], antiAffixGambit: gambit }).state;
  }
  const frame25 = api.stepEnemyStatusFrameV42({
    state: pSt, heroHp: 600, heroMaxHp: 1000, heroDefense: wardDef, aliveEnemies: [eliteConv], antiAffixGambit: gambit,
  });
  assert.equal(frame25.wardActivated, true);
  assert.deepEqual(frame25.cleansedCurses, ['amplify', 'lower_resist']);
  assert.equal(frame25.modifiersUsedForDots.lowerResistStrip, 0);
  assert.equal(frame25.modifiersUsedForDots.arcaneWardActive, true);
  assert.equal(frame25.modifiersUsedForDots.convictionStrip, 50);
  assert.equal(frame25.dotTicks.length, 1);
  near(frame25.dotTicks[0].mitigatedDamage, 36 * 0.65, 'same-frame burn uses post-cleanse post-ward res');
  console.log('[M13-Cleanse] Curses, res floor -100, blood_mana & cleanse-before-DoT priority OK');
}

function testM13ThornsAndManaBurn(api) {
  const def = { uncappedResistances: [0, 0, 0, 50, 0, 0], maxResCaps: [75, 75, 75, 75, 75, 75] };
  const s1 = { id: 'scarab_1', hp: 500, lvl: 50, atkDmg: 100, electricThorns: true };
  const s2 = { id: 'scarab_2', hp: 500, lvl: 50, atkDmg: 100, electricThorns: true };
  let st = api.createEnemyStatusRuntimeStateV42(0);

  assert.equal(api.resolveElectricThornsOnHeroMeleeHitV42({ state: st, isMeleeHit: false, heroHp: 1000, heroDefense: def, enemy: s1, aliveEnemies: [s1, s2] }).reason, 'not_melee');
  const hit1 = api.resolveElectricThornsOnHeroMeleeHitV42({ state: st, isMeleeHit: true, heroHp: 1000, heroDefense: def, enemy: s1, aliveEnemies: [s1, s2] });
  assert.equal(hit1.triggered, true);
  near(hit1.damage, 12.5, 'thorns light dmg mitigated by 50% light res');
  st = hit1.state;

  assert.equal(api.resolveElectricThornsOnHeroMeleeHitV42({ state: st, isMeleeHit: true, heroHp: hit1.nextHeroHp, heroDefense: def, enemy: s1, aliveEnemies: [s1, s2] }).reason, 'icd');
  const hit2 = api.resolveElectricThornsOnHeroMeleeHitV42({ state: st, isMeleeHit: true, heroHp: hit1.nextHeroHp, heroDefense: def, enemy: s2, aliveEnemies: [s1, s2] });
  assert.equal(hit2.triggered, true, 'scarab_2 ICD independent');
  st = hit2.state;

  for (let i = 0; i < 11; i++) {
    st = api.stepEnemyStatusFrameV42({ state: st, heroHp: 900, heroMaxHp: 1000, heroDefense: def, aliveEnemies: [s1, s2] }).state;
  }
  assert.equal(api.resolveElectricThornsOnHeroMeleeHitV42({ state: st, isMeleeHit: true, heroHp: 900, heroDefense: def, enemy: s1, aliveEnemies: [s1, s2] }).reason, 'icd');
  st = api.stepEnemyStatusFrameV42({ state: st, heroHp: 900, heroMaxHp: 1000, heroDefense: def, aliveEnemies: [s1, s2] }).state;
  assert.equal(api.resolveElectricThornsOnHeroMeleeHitV42({ state: st, isMeleeHit: true, heroHp: 900, heroDefense: def, enemy: s1, aliveEnemies: [s1, s2] }).triggered, true);

  const soul = { id: 'soul_1', hp: 500, atkDmg: 100, manaBurnPct: 0.14 };
  const mbElite = { id: 'mb_1', hp: 500, atkDmg: 100, affixIds: ['mana_burn'] };
  near(api.resolveEnemyManaBurnOnHitV42(200, 40, soul).manaBurned, 28, 'burning soul 14%');
  near(api.resolveEnemyManaBurnOnHitV42(200, 40, mbElite).manaBurned, 44, 'mana_burn affix 22%');
  const clampedBurn = api.resolveEnemyManaBurnOnHitV42(100, 90, mbElite);
  near(clampedBurn.manaBurned, 10, 'clamped by tactical floor');
  assert.equal(clampedBurn.nextMana, 90);
  assert.equal(api.resolveEnemyManaBurnOnHitV42(80, 90, mbElite).manaBurned, 0);
  console.log('[M13-Passives] Electric thorns per-enemy 12f ICD & mana burn tactical floor OK');
}

function testM13WaveCleanupAndCheckpointParity(api) {
  const def = { uncappedResistances: [0, 0, 0, 50, 0, 0], maxResCaps: [75, 75, 75, 75, 75, 75] };
  const s1 = { id: 'scarab_1', hp: 500, lvl: 50, atkDmg: 100, electricThorns: true };
  const pitlord = {
    id: 'pit_1', hp: 1000, lvl: 85, atkDmg: 150,
    cursePool: ['decrepify', 'lower_resist', 'amplify'], curseChance: 1.0,
    dotKind: 'burn', altDotKind: 'poison', dotChance: 1.0, affixIds: ['mana_burn'],
  };
  const s0 = api.fixture.offlinePlan.rngStart;
  const hA = api.applyEnemyHitEffectsV42({ state: api.createEnemyStatusRuntimeStateV42(0), streams: s0, enemy: pitlord, currentMana: 200, manaTacticalFloor: 50 });
  const hB = api.applyEnemyHitEffectsV42({ state: api.createEnemyStatusRuntimeStateV42(0), streams: s0, enemy: pitlord, currentMana: 200, manaTacticalFloor: 50 });
  assert.deepEqual(hA, hB);
  assert.deepEqual(hA.appliedDots, ['burn', 'poison']);
  assert.equal(hA.streams.triggerAndProc, s0.triggerAndProc);
  assert.equal(hA.streams.lootAndForge, s0.lootAndForge);
  assert.equal(hA.streams.encounterSpawn, s0.encounterSpawn);

  const dirty = api.resolveElectricThornsOnHeroMeleeHitV42({ state: hA.state, isMeleeHit: true, heroHp: 1000, heroDefense: def, enemy: s1, aliveEnemies: [s1] }).state;
  const cleaned = api.clearStatusStateOnWaveChangeV42(dirty);
  assert.deepEqual(cleaned.curses, { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 });
  assert.deepEqual(cleaned.dots, {});
  assert.deepEqual(cleaned.electricThornsIcdByEnemyId, {});

  const convEnemy = { id: 'e_c', hp: 500, lvl: 80, atkDmg: 120, affixIds: ['conviction_aura'] };
  const gambit = { enabled: true, thresholdPct: 72, wardCooldownFrames: 125 };
  let runA = api.applyDotToHeroV42(dirty, { kind: 'bleed', enemyAtkDmg: 110, attackerLevel: 80, sourceEnemyId: 'e_b' });
  const traceA = [];
  let hpA = 700;
  let savedJson = '';
  let hpAtSplit = 0;
  for (let f = 1; f <= 80; f++) {
    const res = api.stepEnemyStatusFrameV42({ state: runA, heroHp: hpA, heroMaxHp: 1000, heroDefense: def, aliveEnemies: [s1, convEnemy], antiAffixGambit: gambit });
    runA = res.state;
    hpA = res.heroHp;
    if (f === 30) { savedJson = JSON.stringify(api.serializeEnemyStatusCheckpointV42(runA)); hpAtSplit = hpA; }
    if (f > 30) traceA.push({ f, hp: hpA, ticks: res.dotTicks, ward: res.wardActivated, curses: res.state.curses, dots: res.state.dots, icd: res.state.electricThornsIcdByEnemyId });
  }
  let runB = api.deserializeEnemyStatusCheckpointV42(JSON.parse(savedJson));
  let hpB = hpAtSplit;
  const traceB = [];
  for (let f = 31; f <= 80; f++) {
    const res = api.stepEnemyStatusFrameV42({ state: runB, heroHp: hpB, heroMaxHp: 1000, heroDefense: def, aliveEnemies: [s1, convEnemy], antiAffixGambit: gambit });
    runB = res.state;
    hpB = res.heroHp;
    traceB.push({ f, hp: hpB, ticks: res.dotTicks, ward: res.wardActivated, curses: res.state.curses, dots: res.state.dots, icd: res.state.electricThornsIcdByEnemyId });
  }
  assert.deepEqual(traceB, traceA, 'post-checkpoint trajectory must be bit-identical');
  console.log('[M13-Checkpoint] Deterministic hit effects, wave cleanup & checkpoint replay parity OK');
}

try {
  const api = loadBundle();
  testMonsterCatalogAndAffixDefs(api);
  testM04NormalNightmareAndCampaignProtection(api);
  testM04WaypointImmunitiesAndBossRules(api);
  testM13DotsAndRegen(api);
  testM13CursesAurasAndCleansePriority(api);
  testM13ThornsAndManaBurn(api);
  testM13WaveCleanupAndCheckpointParity(api);
  console.log('[v4.2.0.5 GREEN] All M04 & M13 monster ecology and status assertions passed.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
