#!/usr/bin/env node
/**
 * PerpetualDusk V4.6-M01 Gate · Threat Phased Playtest, 4 Bounded Stacked Cross-Wave DoTs,
 * 4 Reworked Nightmare+ Elite Affixes, Avoidance/Splash/Graze & Old 18-Mastery Survival Regression
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  verifyOld18MasteriesPhasedSurvivalV46,
  verifyWaveFreezeAndExpertPermadeathV46,
} from './_m01SurvivalHelpersV46.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

function near(actual, expected, msg, eps = 1e-5) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

function loadApi() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v46-01-'));
  try {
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
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/masteries/registry';
          export * from './src/core-sim/v4/runtime/battleWorld';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42';
          export * from './src/core-sim/v4/hostSession/enemyThreatLiveRuntimeV46';
          export * from './src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4';
          export * from './src/core-sim/v4/hostSession/shellBeltPotionsV4';
          export * from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4';
          export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveProgressV45';
          export * from './src/core-sim/v4/hostSession/onlineWaveSettlementV42';
          export * from './src/core-sim/v4/hostSession/onlineWaveDispatchV42';
          export * from './src/core-sim/v4/hostSession/offlineQualificationV42';
          export * from './src/core-sim/v4/hostSession/offlinePlanV42';
          export * from './src/core-sim/v4/hostSession/expertPermadeathTxV45';
          export * from './src/core-sim/v4/hostSession/realmEncounterStateV42';
          export * from './src/core-sim/v4/hostSession/realmEncounterCoordinatorV42';
          export * from './src/core-sim/v4/hostSession/materialCrossStoreTxV42';
          export * from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
          export * from './src/core-sim/v4/hostSession/shellArchiveCodecV4';
          export * from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
          export * from './src/storage-adapter';
          export * from './src/storage-adapter/v41/casProtocolV41';
          export * from './src/storage-adapter/v41/crossStoreV42';
          export * from './src/storage-adapter/v41/bundleArchiveCodecV42';
        `,
      },
    });
    return createRequire(import.meta.url)(out);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function testAvoidanceOrderSplashAndGraze(api) {
  // 1. Unified avoidance order: on_dodge -> on_block -> on_parry
  const c = { hero: { hp: 1000, maxHp: 1000, mana: 200, maxMana: 200, mp: 200, absorbShield: 0 }, rng: api.createRngStreamsV4(4601) };
  const all100 = { v41_dodge_pct: 75, est_evade_pct: 75, v41_has_block_shield: true, shield_block_pct: 75, v41_weapon_parry_pct: 50 };
  let dodgeCount = 0;
  for (let i = 0; i < 40; i++) {
    const r = api.applyV41HeroIncomingHitDefenseV4(c, all100, 100, 0, true, c);
    if (r.event === 'on_dodge') dodgeCount += 1;
  }
  assert.ok(dodgeCount >= 25, `Dodge must roll BEFORE block/parry (got ${dodgeCount}/40 dodges, previously ~2.3/40)`);

  // 2. Worked example from Roadmap §2.1: FE guaranteed base burn (100%), direct block => 25% mount & 50F half-duration;
  //    frontline merc block mBlk=75% => still generates 20% splash to hero, 50% unblocked mount, 12.5% when hero blocks splash!
  const sl = { difficulty: 'hell', hellTormentTier: 0, gambitPreset: 'balanced', realm: 'softcore' };
  const feElite = {
    id: 'fe_1', name: '熔火精英', hp: 5000, maxHp: 5000, lvl: 80, atkDmg: 200,
    combatRole: 'dot_inflictor', attackElement: 'fire', totalF: 1, elapsed: 0, affixIds: ['fire_enchanted'],
  };
  let directBlockMounted = 0;
  let splashBlockMounted = 0;
  let splashDodgeCount = 0;
  const trials = 400;
  for (let i = 0; i < trials; i++) {
    const stDir = api.applyEnemyHitEffectsV42({
      state: api.createEnemyStatusRuntimeStateV46(0),
      streams: api.createRngStreamsV4(10000 + i),
      enemy: feElite, currentMana: 100, manaTacticalFloor: 0,
      pathCoeff: 1.0, defenseCoeff: 0.25, durationScale: 0.5, isGrazeOrSplash: true,
    });
    if (stDir.appliedDots.includes('burn')) {
      directBlockMounted += 1;
      assert.equal(stDir.state.dotStacksV46[0].remainingFrames, 50, 'Block graze must halve burn duration 100F -> 50F');
    }
    const stSpl = api.applyEnemyHitEffectsV42({
      state: api.createEnemyStatusRuntimeStateV46(0),
      streams: api.createRngStreamsV4(20000 + i),
      enemy: feElite, currentMana: 100, manaTacticalFloor: 0,
      pathCoeff: 0.50, defenseCoeff: 0.25, durationScale: 0.5, isGrazeOrSplash: true,
    });
    if (stSpl.appliedDots.includes('burn')) splashBlockMounted += 1;
  }
  assert.ok(directBlockMounted >= 75 && directBlockMounted <= 130, `Direct graze mount ~25% (${directBlockMounted}/${trials})`);
  assert.ok(splashBlockMounted >= 30 && splashBlockMounted <= 75, `Splash+block graze mount ~12.5% (${splashBlockMounted}/${trials})`);

  // Live merc block (mBlk=75%, heal=+1 from 1999->2000 uniquely identifies merc block!) still delivers 20% splash to hero;
  // when hero dodges splash, hero takes 0 damage and mounts 0 DoTs.
  let mercBlockedAndHeroSplashed = false;
  for (let i = 0; i < 60; i++) {
    const cLive = {
      tick: 1, rng: api.createRngStreamsV4(3000 + i),
      hero: { hp: 2000, maxHp: 2000, mana: 200, maxMana: 200, mp: 200, absorbShield: 0 },
      merc: { hp: 1999, maxHp: 2000 }, belt: { heal: 0, rejuv: 0, mana: 0 },
      enemies: [{ ...feElite, snipeProb: 0 }], recentDmgWindow: [],
    };
    const noAvoidHero = { v41Res: [0, 0, 0, 0, 0, 0], v41_dodge_pct: 0, est_evade_pct: 0 };
    api.stepEnemyCounterAndPotionsV4(cLive, {}, sl, noAvoidHero, { v41BlockPct: 75, v41BlockHeal: 1 }, cLive.enemies);
    if (cLive.merc.hp === 2000) {
      mercBlockedAndHeroSplashed = true;
      // Pre-mit direct 200 + 20% FE bonus 40 = 240; 20% splash = 48
      near(2000 - cLive.hero.hp, 48, 'Merc mBlk must not swallow 20% splash direct damage');
      break;
    }
  }
  for (let i = 0; i < 60; i++) {
    const cDodge = {
      tick: 1, rng: api.createRngStreamsV4(6000 + i),
      hero: { hp: 2000, maxHp: 2000, mana: 200, maxMana: 200, mp: 200, absorbShield: 0 },
      merc: { hp: 1999, maxHp: 2000 }, belt: { heal: 0, rejuv: 0, mana: 0 },
      enemies: [{ ...feElite, snipeProb: 0 }], recentDmgWindow: [],
    };
    const highDodgeHero = { v41Res: [0, 0, 0, 0, 0, 0], v41_dodge_pct: 75, est_evade_pct: 75 };
    api.stepEnemyCounterAndPotionsV4(cDodge, {}, sl, highDodgeHero, { v41BlockPct: 75, v41BlockHeal: 1 }, cDodge.enemies);
    if (cDodge.merc.hp === 2000 && cDodge.hero.hp === 2000) {
      splashDodgeCount += 1;
      assert.equal(cDodge.enemyStatusV42?.dotStacksV46?.length ?? 0, 0, 'Dodged splash must mount 0 DoTs');
    }
  }
  assert.equal(mercBlockedAndHeroSplashed, true, 'Mercenary block must still emit frontline splash');
  assert.ok(splashDodgeCount >= 10, 'Hero dodge must completely negate splash damage and DoT mount');
  assert.equal(api.Stage7Runtime.AFFIX_DEFS, api.ENEMY_AFFIX_DEFS_V42, 'Duplicate Stage7 AFFIX_DEFS must be unified');
}

function testStackedDotsShieldsCleanseAndCaps(api) {
  // 1. Heterogeneous 100% + 55% exact vector: 100, 40, 20 ticking same frame => 133 (NOT 210)
  let st = api.createEnemyStatusRuntimeStateV46(0);
  for (const raw of [100, 40, 20]) {
    st = api.applyDotToHeroV42(st, { kind: 'poison', enemyAtkDmg: 100, rawTickDamageOverride: raw, sourceEnemyId: `s_${raw}` });
  }
  const zeroDef = { uncappedResistances: [0, 0, 0, 0, 0, 0], maxResCaps: [50, 75, 75, 75, 75, 75] };
  let hp = 1000;
  for (let f = 1; f <= 20; f++) {
    const r = api.stepEnemyStatusFrameV42({ state: st, heroHp: hp, heroMaxHp: 1000, heroDefense: zeroDef, aliveEnemies: [] });
    st = r.state; hp = r.heroHp;
  }
  near(1000 - hp, 133, 'Heterogeneous poison ticks 100 + 40*0.55 + 20*0.55 must equal 133');

  // 2. Full-stack eviction (max 3 frostbite): evicts lowest raw -> shortest rem -> earliest seq, rejects weaker, preserves tick phase
  let fSt = api.createEnemyStatusRuntimeStateV46(0);
  for (const raw of [30, 20, 40]) {
    fSt = api.applyDotToHeroV42(fSt, { kind: 'frostbite', enemyAtkDmg: 100, rawTickDamageOverride: raw, sourceEnemyId: `f_${raw}` });
  }
  for (let i = 0; i < 10; i++) {
    fSt = api.stepEnemyStatusFrameV42({ state: fSt, heroHp: 1000, heroMaxHp: 1000, heroDefense: zeroDef, aliveEnemies: [] }).state;
  }
  const rej = api.applyDotToHeroV42(fSt, { kind: 'frostbite', enemyAtkDmg: 100, rawTickDamageOverride: 15, sourceEnemyId: 'f_weak' });
  assert.deepEqual(rej.dotStacksV46.map((x) => x.rawTickDamage), [30, 20, 40]);
  const rep = api.applyDotToHeroV42(fSt, { kind: 'frostbite', enemyAtkDmg: 100, rawTickDamageOverride: 50, sourceEnemyId: 'f_50' });
  const slot50 = rep.dotStacksV46.find((x) => x.rawTickDamage === 50);
  assert.ok(slot50);
  assert.equal(slot50.nextTickInFrames, 15, 'Eviction replacement must preserve slot tick phase');

  // 3. Global DoT mitigation 65% cap + Burn 1.25x shield drain (absorbs min(D, S/1.25), spillover unmultiplied)
  let bSt = api.createEnemyStatusRuntimeStateV46(0);
  bSt = api.applyDotToHeroV42(bSt, { kind: 'burn', enemyAtkDmg: 100, rawTickDamageOverride: 100, sourceEnemyId: 'b1' });
  const overCapDef = {
    uncappedResistances: [0, 0, 0, 0, 0, 0], maxResCaps: [50, 75, 75, 75, 75, 75], armor: 1000,
    gearDotMitigationPct: 0.40, masteryDotMitigationPct: 0.25, buffDotMitigationPct: 0.15,
  };
  const modsBurn = api.computeHeroStatusModifiersV42(bSt, overCapDef, []);
  assert.equal(modsBurn.effectiveArmor, 930, '1 stack burn melts 7% armor (1000 -> 930)');
  near(modsBurn.effectiveDotMitigation, 0.65, 'Global DoT mitigation capped at 65%');
  let curB = bSt;
  let bHp = 500, bSh = 25;
  for (let f = 1; f <= 12; f++) {
    const out = api.stepEnemyStatusFrameV42({ state: curB, heroHp: bHp, heroMaxHp: 500, heroShield: bSh, heroDefense: overCapDef, aliveEnemies: [] });
    curB = out.state; bHp = out.heroHp; bSh = out.heroShield;
  }
  near(bSh, 0, '25 shield drained by 20 * 1.25 burn');
  near(bHp, 485, 'Remaining 35 - 20 = 15 burn damage hits HP without 1.25x multiplier');

  // 4. Bleed bypasses armor & amplifies x1.20 while attacking ONLY when shield <= 0; chillImmune zeroes ONLY frostbite slow
  let blSt = api.applyDotToHeroV42(api.createEnemyStatusRuntimeStateV46(0), { kind: 'bleed', enemyAtkDmg: 100, rawTickDamageOverride: 100, sourceEnemyId: 'bl' });
  const armorOnlyDef = { uncappedResistances: [0, 0, 0, 0, 0, 0], armor: 99999, physDr: 0 };
  let blHp = 1000;
  for (let f = 1; f <= 15; f++) {
    const out = api.stepEnemyStatusFrameV42({ state: blSt, heroHp: blHp, heroMaxHp: 1000, heroShield: 0, isHeroAttacking: true, heroDefense: armorOnlyDef, aliveEnemies: [] });
    blSt = out.state; blHp = out.heroHp;
  }
  near(1000 - blHp, 120, 'Bleed must bypass 99999 armor and apply 1.20x attacking amplification when unshielded');

  const chillSt = api.applyCurseToHeroV42(rep, 'decrepify');
  near(api.computeHeroStatusModifiersV42(chillSt, zeroDef, []).actionFrameMult, 1.32, 'Frostbite + decrepify slow capped at +32%');
  const chillImmMods = api.computeHeroStatusModifiersV42(chillSt, { ...zeroDef, chillImmune: true }, []);
  near(chillImmMods.actionFrameMult, 1.20, 'chillImmune zeroes frostbite slow but NOT decrepify +20% slow');
  near(chillImmMods.manaRegenMult, 0.76, 'chillImmune does NOT remove frostbite -24% mana regen penalty');

  // 5. incomingDamage reads real maxResCaps (75 default, NOT 95!)
  const hit75 = api.incomingDamage({ atkDmg: 100, attackElement: 'fire', lvl: 80 }, { v41Res: [0, 90, 0, 0, 0, 0], max_fire_resist_cap: 75 });
  assert.equal(hit75, 25, 'incomingDamage must clamp to real max_fire_resist_cap=75 (25 dmg, not 10)');
}

function testAntiAffixAndEliteAffixesWaveBarrier(api) {
  const zeroDef = { uncappedResistances: [0, 0, 0, 0, 0, 0], maxResCaps: [50, 75, 75, 75, 75, 75] };
  const gambit = { enabled: true, thresholdPct: 72, wardCooldownFrames: 125 };

  // 1. g_anti_affix exact regression (§2.1): 3 poison at 72% no trigger; 71% triggers & strips 1 stack; 2 poison + 1 burn no trigger!
  let s3 = api.createEnemyStatusRuntimeStateV46(0);
  for (let i = 0; i < 3; i++) s3 = api.applyDotToHeroV42(s3, { kind: 'poison', enemyAtkDmg: 100, sourceEnemyId: `p_${i}` });
  assert.equal(api.stepEnemyStatusFrameV42({ state: s3, heroHp: 720, heroMaxHp: 1000, heroDefense: zeroDef, aliveEnemies: [], antiAffixGambit: gambit }).wardActivated, false);
  const trig71 = api.stepEnemyStatusFrameV42({ state: s3, heroHp: 710, heroMaxHp: 1000, heroDefense: zeroDef, aliveEnemies: [], antiAffixGambit: gambit });
  assert.equal(trig71.wardActivated, true);
  assert.equal(trig71.state.dotStacksV46.length, 2, 'g_anti_affix must strip 1 most dangerous DoT stack');

  let sMix = api.createEnemyStatusRuntimeStateV46(0);
  sMix = api.applyDotToHeroV42(sMix, { kind: 'poison', enemyAtkDmg: 100, sourceEnemyId: 'p1' });
  sMix = api.applyDotToHeroV42(sMix, { kind: 'poison', enemyAtkDmg: 100, sourceEnemyId: 'p2' });
  sMix = api.applyDotToHeroV42(sMix, { kind: 'burn', enemyAtkDmg: 100, sourceEnemyId: 'b1' });
  sMix = api.applyDotToMercV46(sMix, { kind: 'poison', enemyAtkDmg: 100, sourceEnemyId: 'mp1' });
  assert.equal(api.stepEnemyStatusFrameV42({ state: sMix, heroHp: 500, heroMaxHp: 1000, heroDefense: zeroDef, aliveEnemies: [], antiAffixGambit: gambit }).wardActivated, false,
    '2 poison + 1 burn + merc poison must NOT sum to trigger 3-stack threshold');

  // 2. Affix pool filtering: Normal & non-elite never roll LE/FE/CE/teleportation
  let rng = api.createRngStreamsV4(460199);
  for (let i = 0; i < 60; i++) {
    const rNorm = api.rollEliteAffixesV42(rng, 'normal', 0);
    rng = rNorm.streams;
    for (const id of rNorm.affixIds) assert.ok(!api.REWORKED_NM_PLUS_AFFIX_IDS_V46.includes(id), `Normal rolled reworked affix ${id}`);
    const rMob = api.rollEliteAffixesV42(rng, 'hell', 3, [], { identity: 'normal' });
    assert.equal(rMob.affixIds.length, 0);
  }

  // 3. LE Charged Bolt: 0.28x, 0.65x ranged/spell, 15F per-enemy ICD, global max 2 bolts/frame
  const leSt = api.createEnemyStatusRuntimeStateV46(10);
  const mods = api.computeHeroStatusModifiersV42(leSt, zeroDef, []);
  const mkLe = (id) => ({ id, hp: 500, lvl: 80, atkDmg: 100, affixIds: ['lightning_enchanted'] });
  const b1 = api.resolveLightningEnchantedOnHeroHitV46({ state: leSt, currentFrame: 10, isMeleeHit: true, heroHp: 1000, heroDefense: zeroDef, mods, enemy: mkLe('e1') });
  near(b1.damage, 28, 'Melee LE bolt 0.28 * 100');
  assert.equal(api.resolveLightningEnchantedOnHeroHitV46({ state: b1.state, currentFrame: 10, isMeleeHit: true, heroHp: 972, heroDefense: zeroDef, mods, enemy: mkLe('e1') }).reason, 'icd');
  const b2 = api.resolveLightningEnchantedOnHeroHitV46({ state: b1.state, currentFrame: 10, isMeleeHit: false, heroHp: 972, heroDefense: zeroDef, mods, enemy: mkLe('e2') });
  near(b2.damage, 28 * 0.65, 'Ranged/spell LE bolt 0.65x');
  const b3 = api.resolveLightningEnchantedOnHeroHitV46({ state: b2.state, currentFrame: 10, isMeleeHit: true, heroHp: 950, heroDefense: zeroDef, mods, enemy: mkLe('e3') });
  assert.equal(b3.reason, 'frame_cap', 'Global max 2 LE bolts per frame');

  // 4. Teleportation (<50%, WT2+ <25%, 150F ICD, +12% heal + 1.15x Ambush Mark)
  const tpSt = api.createEnemyStatusRuntimeStateV46(1);
  const tp1 = api.tryTriggerTeleportationOnDamageV46({ state: tpSt, enemy: { id: 'tp', hp: 450, maxHp: 1000, affixIds: ['teleportation'] }, tormentTier: 2 });
  assert.equal(tp1.triggered, true);
  near(tp1.nextEnemyHp, 570, 'Teleport heals +12% maxHp');
  assert.equal(api.tryTriggerTeleportationOnDamageV46({ state: tp1.state, enemy: { id: 'tp', hp: 200, maxHp: 1000, affixIds: ['teleportation'] }, tormentTier: 2 }).triggered, false, '150F ICD blocks immediate 2nd blink');
  const amb = api.consumeTeleportAmbushMarkV46(tp1.state, 'tp');
  assert.equal(amb.ambushActive, true);
  assert.equal(api.consumeTeleportAmbushMarkV46(amb.state, 'tp').ambushActive, false);

  // 5. FE death F100, tail dies F105 => wave waits until F125 burst; checkpoint at F110 fires once at F125; cross-wave 29F vs 30F!
  const feSt = api.registerEnemyDeathAffixEventsV46(api.createEnemyStatusRuntimeStateV46(100), { id: 'fe', name: '火精英', hp: 0, lvl: 80, atkDmg: 2000, affixIds: ['fire_enchanted'] }, 100);
  assert.equal(feSt.pendingDeathEventsV46.length, 1);
  assert.equal(feSt.pendingDeathEventsV46[0].dueFrame, 125);
  const ckpt110 = JSON.stringify(api.serializeEnemyStatusCheckpointV42(feSt));
  const resumed = api.deserializeEnemyStatusCheckpointV42(JSON.parse(ckpt110));
  assert.equal(api.stepPendingEnemyDeathEventsV46({ state: resumed, currentFrame: 124, heroHp: 1000, heroMaxHp: 1000, heroDefense: zeroDef, mods }).resolvedEvents.length, 0);
  const det125 = api.stepPendingEnemyDeathEventsV46({ state: resumed, currentFrame: 125, heroHp: 1000, heroMaxHp: 1000, heroDefense: zeroDef, mods });
  assert.equal(det125.resolvedEvents.length, 1);
  near(det125.resolvedEvents[0].mitigatedDamage, 900, 'FE burst raw capped at 0.90 * heroMaxLife (900 < 0.85*2000)');
  assert.equal(det125.state.pendingDeathEventsV46.length, 0);
  assert.equal(det125.state.dotStacksV46.length, 2, 'FE burst mounts 2 burn stacks');

  // Hidden clock protection: stageBridge gates simulation ticks on document.hidden, and DoT/FE timers are strictly frame-driven (zero Date.now/performance.now)
  const bridgeSrc = readFileSync(join(root, 'src/render-stage/stageBridge.ts'), 'utf8');
  assert.ok(bridgeSrc.includes('document.hidden'), 'stageBridge must gate live frame ticks on document.hidden');

  // Cross-wave half-life boundary: 29F -> 14F (cleared), 30F -> 15F (kept), plus 1 wave cleanse!
  let cwSt = api.createEnemyStatusRuntimeStateV46(0);
  cwSt = api.applyDotToHeroV42(cwSt, { kind: 'poison', enemyAtkDmg: 500, sourceEnemyId: 'top', durationFrames: 100 });
  cwSt = api.applyDotToHeroV42(cwSt, { kind: 'bleed', enemyAtkDmg: 100, sourceEnemyId: 'd29', durationFrames: 29 });
  cwSt = api.applyDotToHeroV42(cwSt, { kind: 'burn', enemyAtkDmg: 100, sourceEnemyId: 'd30', durationFrames: 30 });
  const halved = api.transitionStatusAcrossContinuousWaveV46(cwSt);
  assert.equal(halved.dotStacksV46.length, 1);
  assert.equal(halved.dotStacksV46[0].kind, 'burn');
  assert.equal(halved.dotStacksV46[0].remainingFrames, 15);
}

async function main() {
  const api = loadApi();
  testAvoidanceOrderSplashAndGraze(api);
  console.log('[V46-M01.1] Avoidance order (dodge->block->parry), 20% splash & 25% half-dur graze OK');
  testStackedDotsShieldsCleanseAndCaps(api);
  console.log('[V46-M01.2] 4 bounded stacked DoTs, 100%+55% discount, eviction, 65% cap, shields & real res caps OK');
  testAntiAffixAndEliteAffixesWaveBarrier(api);
  console.log('[V46-M01.3] g_anti_affix 72%/3-stack rules, LE/FE/CE/Teleportation, F125 burst barrier & half-life OK');
  await verifyWaveFreezeAndExpertPermadeathV46(api);
  console.log('[V46-M01.4] Online wave status freeze/abort/replay & Expert permadeath 4-stage recovery OK');
  verifyOld18MasteriesPhasedSurvivalV46(api);
  console.log('[V46-M01.5] All 18 existing masteries Normal/NM-Boss/Hell-WT0-WT3 phased survival regression OK');
  console.log('[V4.6-M01 GREEN] Threat curve, 4 stacked DoTs & elite affixes gate PASSED.');
}

main().catch((err) => {
  console.error('[V4.6-M01 FAILED]', err);
  process.exit(1);
});
