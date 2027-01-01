#!/usr/bin/env node
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const core = await loadBalanceCoreModule();
const registry = core.V4_STATIC_REGISTRY_BUNDLE;
const bundle = await build({
  stdin: { resolveDir: fileURLToPath(new URL('../../src/core-sim/v4/', import.meta.url)), contents: `
    export { buildHeroDefenseInputV46, stepFramePendingDeathBurstsLiveV46 } from './hostSession/enemyThreatLiveRuntimeV46';
    export { applyHeroMeleeElectricThornsV42, stepEnemyCounterAndPotionsV4 } from './hostSession/shellLiveDefenseAndPotionsV4';
    export { bindShellLiveActionHostV4, triggerTacticalManeuver } from './hostSession/shellLiveActionsV4';
    export { applyV41HeroIncomingHitDefenseV4 } from './hostSession/v41BridgeCombatProjectionV4';
    export { resolveDefenseReactionV4, stepEnemyPressureAttacksV4 } from './runtime/frameAilmentAndDefenseV43';
    export { applyResonancePassivesToWorldHeroV44 } from './masteries/secondaryAndKeystone/secondaryRuntimeBridge';
    export { attachSecondaryInheritanceOnInitV4, refreshInheritanceGearBonusesV4 } from './masteries/secondaryAndKeystone/secondaryInheritanceRuntime';
    export { attachTriMasteryInheritanceOnInitV46 } from './masteries/secondaryAndKeystone/triMasterySecondaryV46';
    export { recomputeHeroManaReservationV46 } from './masteries/triMasteryStatusHelpersV46';
    export { syncEquipmentEffectsV41, applyCompiledLoadoutWithConservationV41 } from './itemization/loadoutConservationV41';
    export { Game } from '../state';
  ` },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
function fixture(id = '1A') {
  const pm = registry.primaryMasteries.find(p => p.masteryId === id);
  return createScenarioFixture(core, { pm, branch: 'L', tier: 'rare', mode: 'waves', seed: 1, level: 82 });
}
function secondary(w, choice) {
  const s = registry.secondaryMasteries.find(s => s.masteryId === choice.slice(0, 2).toUpperCase());
  w.build = { ...w.build, secondaryPoints: { r: 15, t: 0, inh: 0, k: 0 }, secondary: {
    kind: 'dual_class', secondaryMasteryId: s.masteryId, secondaryClassId: s.classId,
    resonanceChoiceId: choice, transmutationChannels: [],
  } };
}

test('#1 live defense combines ratios and mastery percentage points once', () => {
  const hero = { masteryDotMitigationPct: 12, curseResistPct: 10, v46Stats: { gearDotMitigationRatio: .2, curseResistRatio: .15 } };
  const d = m.buildHeroDefenseInputV46({ v46_mastery_dot_mitigation: .08 }, 0, { hero });
  assert.deepEqual([d.gearDotMitigationPct, d.masteryDotMitigationPct, d.curseResistPct], [.2, .2, .25]);
  assert.equal(m.buildHeroDefenseInputV46({ v46_curse_resist: 0 }, 0, { hero }).curseResistPct, .1);
});

for (const choice of ['6c_r_fade', '2c_r_enfeeble']) test(`#2 ${choice} survives reset without stacking`, () => {
  const { w, snap } = fixture();
  secondary(w, choice);
  const values = () => [w.hero.masteryDotMitigationPct, w.hero.curseResistPct, w.hero.debuffedEnemyDmgRedRatioV46];
  m.applyResonancePassivesToWorldHeroV44(w, true);
  const first = values().map(x => x ?? 0);
  assert.ok(first.some(x => x > 0));
  m.applyResonancePassivesToWorldHeroV44(w, true);
  assert.deepEqual(values().map(x => x ?? 0), first);
  Object.assign(w.hero, { masteryDotMitigationPct: 100, curseResistPct: 100, debuffedEnemyDmgRedRatioV46: 1 });
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  assert.deepEqual(values(), first);
});

test('#3 block counter cannot revive a dead hero', () => {
  const { w } = fixture('5B');
  w.hero.life = 0;
  const events = [];
  m.resolveDefenseReactionV4(w, w.enemies[0], 'on_block', events);
  assert.equal(w.hero.life, 0);
  assert.ok(events.some(e => e.detail === 'shield_counter_heal:0'));
});

test('#7 shelter stops the frame even with no enemies left', () => {
  const { c } = fixture();
  c.hero.hp = 0;
  c.enemies = [];
  c.belt = { rejuv: 0, heal: 0, mana: 0 };
  const stop = m.stepEnemyCounterAndPotionsV4(c, {}, { realm: 'softcore' }, {}, {}, []);
  assert.equal(c.hero.hp, c.hero.maxHp);
  assert.equal(stop, true);
});

for (const choice of ['6c_r_dual_dot', '7b_r_return']) test(`#9 gear sync retains ${choice} once`, () => {
  const { w, snap } = fixture();
  secondary(w, choice);
  w.hero.combatEffects = snap.combatEffects;
  m.applyResonancePassivesToWorldHeroV44(w, true);
  const expected = { ...w.hero.combatEffects };
  assert.notDeepEqual(expected, snap.combatEffects);
  for (let i = 0; i < 2; i++) m.syncEquipmentEffectsV41(w, snap);
  assert.deepEqual(w.hero.combatEffects, expected);
});

for (const id of ['5c_inh_wrath_aura', '5c_inh_cleansing_aura', '6c_inh_fade_ward']) test(`#9 refresh ${id}`, () => {
  const { w } = fixture();
  w.build.secondary = { ...w.build.secondary, kind: 'dual_class', inheritanceChoiceId: id };
  const pools = { secondaryIdentityUnlocked: true, inheritanceMilestoneTier: 5, effectiveInheritanceLevel: 5 };
  const reset = () => Object.assign(w.hero, { spellAddedFlat: [0, 0, 0, 3, 0, 0], lifeRegenPerSec: 20,
    effectiveResistances: [0, 5, 5, 5, 5, 0], masteryDotMitigationPct: 12 });
  const values = () => [w.hero.spellAddedFlat[3], w.hero.lifeRegenPerSec, w.hero.effectiveResistances[1], w.hero.masteryDotMitigationPct];
  reset();
  assert.ok(m.attachTriMasteryInheritanceOnInitV46(w, pools));
  const expected = values();
  reset();
  m.attachTriMasteryInheritanceOnInitV46(w, pools, true);
  assert.deepEqual(values(), expected);
  reset();
  m.attachTriMasteryInheritanceOnInitV46(w, { ...pools, secondaryIdentityUnlocked: false }, true);
  m.attachTriMasteryInheritanceOnInitV46(w, pools);
  assert.deepEqual(values(), expected);
});

test('#16 refreshing a 1A loadout keeps an activated mana shield', () => {
  const { w, snap } = fixture();
  Object.assign(w.hero, { skillManaFloor: 8, manaShieldRatio: 0.53 });
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  assert.ok(w.hero.manaShieldRatio >= 0.38);
});

test('#16 mana cannot exceed usable capacity with or without external reservation', () => {
  const { w } = fixture();
  for (const reservedMana of [0, 20]) {
    Object.assign(w.hero, { maxMana: 50, mana: 100, reservedMana });
    m.recomputeHeroManaReservationV46(w);
    assert.equal(w.hero.mana, 50 - reservedMana);
  }
});

for (const live of [true, false]) test(`#16 ${live ? 'live' : 'kernel'} frost absorbs before hymn`, () => {
  const { w, c } = fixture();
  Object.assign(w.hero, { shield: 40, tacticalShieldBonus: 0, frostShieldAmountV48: 10, frostShieldEndFrameV48: w.frame + 5,
    hymnHeroShieldBonusV46: 20, hymnHeroShieldExpireFrameV46: w.frame + 5, dodgeChance: 0, shieldBlockChance: 0,
    weaponParryChance: 0, v41DefenseWired: false, physDrPct: 0 });
  if (live) {
    c.hero.absorbShield = 40;
    m.applyV41HeroIncomingHitDefenseV4(c, {}, 15, 0, false, w);
  } else {
    w.companions = [];
    w.enemies = [{ ...w.enemies[0], attackDamage: 15, attackIntervalFrames: 1, nextAttackFrame: w.frame }];
    m.stepEnemyPressureAttacksV4(w, []);
  }
  assert.equal(w.hero.frostShieldAmountV48, 0);
  assert.equal(w.hero.hymnHeroShieldBonusV46, 15);
});

test('#3 triggerTacticalManeuver rejects 0 HP and fallen hardcore heroes', () => {
  m.Game.combat = { hero: { hp: 0, maxHp: 100 }, tacticalManeuverCd: 0 };
  m.bindShellLiveActionHostV4({ getActiveSlot: () => ({ isFallenHardcore: false }) }, () => null);
  assert.equal(m.triggerTacticalManeuver(), false);
  assert.equal(m.Game.combat.hero.hp, 0);
  m.Game.combat.hero.hp = 50;
  m.bindShellLiveActionHostV4({ getActiveSlot: () => ({ isFallenHardcore: true }) }, () => null);
  assert.equal(m.triggerTacticalManeuver(), false);
  assert.equal(m.Game.combat.hero.hp, 50);
});

test('#9 1a_inh_enchant refresh preserves weapon scalar and 6c_inh_shadow_clone reconciles on refresh/switch-out', () => {
  const { w } = fixture();
  const pools = { secondaryIdentityUnlocked: true, inheritanceMilestoneTier: 5, effectiveInheritanceLevel: 5 };
  w.build.secondary = { ...w.build.secondary, kind: 'dual_class', inheritanceChoiceId: '1a_inh_enchant' };
  w.hero.weaponMainLocalFlatLight = 25;
  m.attachSecondaryInheritanceOnInitV4(w, pools);
  const expectedLight = w.hero.weaponMainLocalFlatLight;
  assert.ok(expectedLight > 25);
  w.hero.weaponMainLocalFlatLight = 25;
  m.refreshInheritanceGearBonusesV4(w, pools);
  assert.equal(w.hero.weaponMainLocalFlatLight, expectedLight);

  w.build.secondary = { ...w.build.secondary, kind: 'dual_class', inheritanceChoiceId: '6c_inh_shadow_clone' };
  w.hero.shadowClonesV46 = null;
  w.hero.shadowCloneSplashTakenMultV46 = 1.0;
  m.attachTriMasteryInheritanceOnInitV46(w, pools, true);
  assert.equal(w.hero.shadowCloneSplashTakenMultV46, 0.85);
  w.build.secondary = { ...w.build.secondary, kind: 'dual_class', inheritanceChoiceId: '5c_inh_wrath_aura' };
  m.attachTriMasteryInheritanceOnInitV46(w, pools, true);
  assert.equal(w.hero.shadowCloneSplashTakenMultV46, 1.0);
});

test('#16 live death-burst and direct-hit drain tactical -> frost -> hymn trackers in order', () => {
  const { w, c, snap } = fixture();
  Object.assign(w.hero, { shield: 50, tacticalShieldBonus: 10, frostShieldAmountV48: 10, frostShieldEndFrameV48: w.frame + 5,
    hymnHeroShieldBonusV46: 20, hymnHeroShieldExpireFrameV46: w.frame + 5, dodgeChance: 0, shieldBlockChance: 0,
    weaponParryChance: 0, v41DefenseWired: false, physDrPct: 0, mana: 200, maxMana: 60, reservedMana: 0 });
  m.applyCompiledLoadoutWithConservationV41(w, snap, {});
  assert.ok(w.hero.mana <= w.hero.maxMana - (w.hero.reservedMana ?? 0));

  Object.assign(w.hero, { shield: 50, tacticalShieldBonus: 10, frostShieldAmountV48: 10, hymnHeroShieldBonusV46: 20 });
  c.hero.absorbShield = 50;
  m.applyV41HeroIncomingHitDefenseV4(c, {}, 25, 0, false, w);
  assert.deepEqual([w.hero.tacticalShieldBonus, w.hero.frostShieldAmountV48, w.hero.hymnHeroShieldBonusV46], [0, 0, 15]);

  c.tick = 10;
  c.hero.hp = 500;
  c.hero.maxHp = 500;
  c.hero.absorbShield = 15;
  c.enemies = [];
  c.enemyStatusV42 = {
    frame: 9, curses: { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }, dots: {}, arcaneWardTicks: 0,
    wardCooldownTicks: 0, electricThornsIcdByEnemyId: {}, stackedModeV46: true, dotStacksV46: [],
    pendingDeathEventsV46: [{ eventSeq: 1, kind: 'fire_enchanted_burst', sourceEnemyId: 'e1', sourceName: 'FE', attackerLevel: 50, atkDmg: 80, dueFrame: 10, affixIds: ['fire_enchanted'] }],
  };
  m.stepFramePendingDeathBurstsLiveV46(c, { difficulty: 'normal' }, {}, 0, w);
  assert.equal(c.hero.absorbShield, 0);
  assert.equal(w.hero.hymnHeroShieldBonusV46, 0);
});
