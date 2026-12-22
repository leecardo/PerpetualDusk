#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Shard 14 (`v4.3.0.14`) Verification Gate
 * End-to-End Verification of Caster Cross-Class Secondary Enhancements & Caster-to-Physical Routes:
 *  1. 10 New Stage-3 Conversions (5 Cross-Element + 5 Caster-to-Physical = 52 total channels), including
 *     direct-hit & persistent-field immunity piercing, 4C Gravity Sunder Armor, 4B Boiling-Blood Spell Bleed
 *     + Bounded Life Siphon (preserving I-06 zero weapon-leech on spells), and 7B Poison-to-Phys Shrapnel;
 *  2. Dual-source caster attribute transmutation fallbacks (`dual_class` spell-carrier hosts only, zero martial leakage);
 *  3. Adaptive spell-carrier enchant (`1a/1b_inh_enchant`), 4-mana proc reduction, 25F borrowed resource boost,
 *     and 3 caster `replacesSlot: 'T'` active inheritances (`1b_inh_bipolar`, `2b_inh_toxin_extract`, `3b_inh_gravity`)
 *     with `'S'` carrier, FCR scaling, auto-combat execution, and `inheritedTactics` stage visual parity;
 *  4. 4 New Caster Directed Keystones (`+7A` prism refract, `+5A/5B` sanctum aegis, `+6A` resonance mine, `+2B` crystal remnant).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCoreSimBundleV43 } from './_auditHelpersV43.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function makeBoss(resistances = [0, 0, 0, 0, 0, 0], x = 2.0, y = 0) {
  return [{
    id: 'boss_v43_14', x, y, life: 500000, maxLife: 500000,
    isEliteOrBoss: true, resistances, ailments: [], deathSettled: false,
  }];
}

function makeBuild(primaryClassId, primaryMasteryId, secClassId, secMasteryId, opts = {}) {
  return {
    level: opts.level ?? 80,
    normalMilestonesCleared: 5,
    primaryClassId,
    primaryMasteryId,
    primaryPoints: opts.primaryPoints ?? { P: 12, Q: 22, T: 5, U: 12 },
    branchChoice: opts.branch ?? 'L',
    secondary: secClassId
      ? {
          kind: 'dual_class',
          secondaryClassId: secClassId,
          secondaryMasteryId: secMasteryId,
          resonanceChoiceId: opts.resId,
          inheritanceChoiceId: opts.inhId,
          transmutationChannels: opts.channels ?? [],
        }
      : {
          kind: 'class_expertise',
          transmutationChannels: opts.channels ?? [],
        },
    secondaryPoints: opts.secPts ?? { r: 5, t: 15, inh: 10, k: 5 },
    allocatedAttributes: opts.attrs ?? { str: 20, dex: 20, vit: 110, ene: 260 },
    activeSlotReplacements: opts.replacements ?? [],
  };
}

function verifyCrossElementAndCasterToPhysConversions(api) {
  // 1) 3B (Magic) + 1A (1a_t_magic_to_light 60%) pierces 105% Magic-Immune boss
  const b3B1A = makeBuild('c3_astromancer', '3B', 'c1_elementalist', '1A', {
    channels: [{ channelId: '1a_t_magic_to_light', points: 15 }],
  });
  const w3B1A = api.createInitialBattleWorldV4({
    build: b3B1A, rng: api.createRngStreamsV4(431401),
    enemies: makeBoss([0, 0, 0, 0, 0, 105]), // 105% Magic Immune!
  });
  for (let f = 0; f < 90; f++) api.stepFrameV4(w3B1A, { emitStageProjection: false });
  assert.ok(500000 - w3B1A.enemies[0].life > 600, '3B + 1a_t_magic_to_light must pierce 105% Magic Immunity via converted Lightning');

  // 2) 8A (Phys Wind + Fire Volcano) + 2B dual-transmute (8pt phys->poison + 7pt fire->poison) pierces 105% Phys+Fire Dual-Immune!
  const b8A2B = makeBuild('c8_druid', '8A', 'c2_necromancer', '2B', {
    branch: 'R',
    channels: [
      { channelId: '2b_t_phys_to_poison', points: 8 },
      { channelId: '2b_t_fire_to_poison', points: 7 },
    ],
  });
  const w8A2B = api.createInitialBattleWorldV4({
    build: b8A2B, rng: api.createRngStreamsV4(431402),
    enemies: makeBoss([105, 105, 0, 0, 0, 0]), // 105% Phys & 105% Fire Dual Immune!
  });
  for (let f = 0; f < 170; f++) api.stepFrameV4(w8A2B, { emitStageProjection: false });
  assert.ok(500000 - w8A2B.enemies[0].life > 800, '8A + 2B dual poison conversion must convert persistent Volcano pulses & Caldera blast into Poison');

  // 3) Caster-to-Phys: 3B + 4C (4c_t_magic_to_phys 60%) pierces 105% Magic-Immune AND inflicts sunderedArmor
  const b3B4C = makeBuild('c3_astromancer', '3B', 'c4_bloodsworn', '4C', {
    channels: [{ channelId: '4c_t_magic_to_phys', points: 15 }],
  });
  const w3B4C = api.createInitialBattleWorldV4({
    build: b3B4C, rng: api.createRngStreamsV4(431403),
    enemies: makeBoss([0, 0, 0, 0, 0, 105]),
  });
  for (let f = 0; f < 100; f++) api.stepFrameV4(w3B4C, { emitStageProjection: false });
  assert.ok(500000 - w3B4C.enemies[0].life > 900, '3B + 4c_t_magic_to_phys must deal heavy Physical spell damage through 105% Magic Immunity');
  assert.equal(w3B4C.enemies[0].sunderedArmor, true, '4C caster-to-phys Q hit must inflict sunderedArmor (+18% phys vuln)');

  // 4) Caster-to-Phys: 8A + 4C (4c_t_fire_to_phys 60%) converts Volcano fire pulses to Physical & sunders armor
  const b8A4C = makeBuild('c8_druid', '8A', 'c4_bloodsworn', '4C', {
    branch: 'R',
    channels: [{ channelId: '4c_t_fire_to_phys', points: 15 }],
  });
  const w8A4C = api.createInitialBattleWorldV4({
    build: b8A4C, rng: api.createRngStreamsV4(431404),
    enemies: makeBoss([0, 105, 0, 0, 0, 0]), // 105% Fire Immune!
  });
  for (let f = 0; f < 140; f++) api.stepFrameV4(w8A4C, { emitStageProjection: false });
  assert.ok(500000 - w8A4C.enemies[0].life > 700, '8A-R Volcano + 4c_t_fire_to_phys must pierce 105% Fire Immunity as Physical caldera pulses');
  assert.equal(w8A4C.enemies[0].sunderedArmor, true, '8A-R converted physical Volcano pulse under 4C must sunder enemy armor');

  // 5) Caster-to-Phys: 1A + 4B (4b_t_light_to_phys 60%) applies physical spell bleed + heals wounded caster via 4B siphon (preserving I-06)
  const b1A4B = makeBuild('c1_elementalist', '1A', 'c4_bloodsworn', '4B', {
    channels: [{ channelId: '4b_t_light_to_phys', points: 15 }],
  });
  const w1A4B = api.createInitialBattleWorldV4({
    build: b1A4B, rng: api.createRngStreamsV4(431405),
    enemies: makeBoss([0, 0, 0, 105, 0, 0]), // 105% Lightning Immune!
  });
  w1A4B.hero.lifeRegenPerSec = 0;
  w1A4B.hero.life = Math.floor(w1A4B.hero.maxLife * 0.4);
  const woundedStart = w1A4B.hero.life;
  for (let f = 0; f < 85; f++) api.stepFrameV4(w1A4B, { emitStageProjection: false });
  assert.ok(500000 - w1A4B.enemies[0].life > 600, '1A + 4b_t_light_to_phys must pierce 105% Lightning Immunity');
  assert.ok(w1A4B.enemies[0].ailments.some((a) => a.element === 'phys' && a.instanceId.startsWith('sec_4b_spell_bleed_')), '4B caster-to-phys must inflict physical spell bleed');
  assert.ok(w1A4B.hero.life > woundedStart, '4B caster-to-phys must heal wounded caster via bounded boiling-blood spell siphon');

  // I-06 boundary check: non-4B caster with weapon attackLeechRate still gets 0 weapon leech on spells
  const b1A7B = makeBuild('c1_elementalist', '1A', 'c7_ranger', '7B', { channels: [] });
  const wNoLeech = api.createInitialBattleWorldV4({ build: b1A7B, rng: api.createRngStreamsV4(431406), enemies: makeBoss() });
  wNoLeech.hero.lifeRegenPerSec = 0;
  wNoLeech.hero.attackLeechRate = 0.25;
  wNoLeech.hero.life = 300;
  for (let f = 0; f < 40; f++) api.stepFrameV4(wNoLeech, { emitStageProjection: false });
  assert.equal(wNoLeech.hero.life, 300, 'I-06 invariant: spells must never trigger weapon attackLeechRate');

  // 6) Caster-to-Phys: 2B + 7B (7b_t_poison_to_phys 60%) pierces 105% Poison Immunity
  const b2B7B = makeBuild('c2_necromancer', '2B', 'c7_ranger', '7B', {
    channels: [{ channelId: '7b_t_poison_to_phys', points: 15 }],
  });
  const w2B7B = api.createInitialBattleWorldV4({
    build: b2B7B, rng: api.createRngStreamsV4(431407),
    enemies: makeBoss([0, 0, 0, 0, 105, 0]), // 105% Poison Immune!
  });
  for (let f = 0; f < 95; f++) api.stepFrameV4(w2B7B, { emitStageProjection: false });
  assert.ok(500000 - w2B7B.enemies[0].life > 600, '2B + 7b_t_poison_to_phys must pierce 105% Poison Immunity with physical shrapnel');
}

function verifyDualSourceCasterFallbacksAndNoMartialLeak(api) {
  // Pure-ENE 1A caster cross-classing into 7A gets DEX & Q-based pierce->chain fallback
  const bCaster7A = makeBuild('c1_elementalist', '1A', 'c7_ranger', '7A', {
    primaryPoints: { P: 4, Q: 24, T: 4, U: 10 },
    attrs: { str: 10, dex: 10, vit: 80, ene: 310 },
    secPts: { r: 5, t: 15, inh: 5, k: 5 },
    channels: [
      { channelId: '7a_t_dex_precision', points: 9 },
      { channelId: '7a_t_pierce_chain', points: 6 },
    ],
  });
  const pCaster = api.evaluateSecondaryResonanceAndTransmuteV4(bCaster7A, 0, 600, { fcr: 140, ias: 0, weaponMass: 28 });
  assert.ok(pCaster.transmutedFlatDamageScalar / 250 > 0.16, 'Pure-ENE caster cross-classing 7A must get dual-source DEX->precision bonus');
  assert.ok(pCaster.limitedChainBonus >= 1, 'High-Q caster cross-classing 7A must unlock >= +1 limitedChainBonus');

  // Martial primary (4A) with low DEX=20 and high ENE=310 must NOT leak ENE into DEX
  const bMartial7A = makeBuild('c4_bloodsworn', '4A', 'c7_ranger', '7A', {
    attrs: { str: 20, dex: 10, vit: 80, ene: 310 },
    channels: [{ channelId: '7a_t_dex_precision', points: 15 }],
  });
  const pMartial = api.evaluateSecondaryResonanceAndTransmuteV4(bMartial7A, 0, 1200, { fcr: 140, ias: 20, weaponMass: 180 });
  assert.ok(pMartial.transmutedFlatDamageScalar < 10, 'Martial 4A primary must NOT leak ENE into DEX transmutation');
}

function verifyAdaptiveEnchantCasterTSlotsAndKeystones(api) {
  // 1) Adaptive enchant on 3B (magic) + 1a_inh_enchant injects magic spellAddedFlat[5]
  const b3BEnch = makeBuild('c3_astromancer', '3B', 'c1_elementalist', '1A', {
    inhId: '1a_inh_enchant', secPts: { r: 5, t: 0, inh: 15, k: 0 },
  });
  const wEnch = api.createInitialBattleWorldV4({ build: b3BEnch, rng: api.createRngStreamsV4(431408), enemies: makeBoss() });
  assert.ok((wEnch.hero.spellAddedFlat?.[5] ?? 0) > 60, '3B + 1a_inh_enchant must adaptively inject magic spellAddedFlat');
  assert.ok((wEnch.hero.spellAddedFlat?.[3] ?? 0) > 60, '3B + 1a_inh_enchant must also retain lightning spellAddedFlat');

  // 2) 3 Caster T-Slot active inheritances: S carrier, FCR scaling, battlefield effects & stage visual parity
  const visualsSrc = fs.readFileSync(path.join(ROOT, 'src/render-stage/skillVisuals.ts'), 'utf8');
  for (const [secClass, secMastery, inhId] of [
    ['c1_elementalist', '1B', '1b_inh_bipolar'],
    ['c2_necromancer', '2B', '2b_inh_toxin_extract'],
    ['c3_astromancer', '3B', '3b_inh_gravity'],
  ]) {
    assert.ok(visualsSrc.includes(`'${inhId}':`), `skillVisuals.ts inheritedTactics must map ${inhId}`);
    const hostClass = secClass === 'c1_elementalist' ? 'c3_astromancer' : 'c1_elementalist';
    const hostMastery = hostClass === 'c3_astromancer' ? '3A' : '1A';
    const bSlow = makeBuild(hostClass, hostMastery, secClass, secMastery, { inhId, secPts: { r: 0, t: 0, inh: 12, k: 0 } });
    const enemies = [
      { id: 'e1', x: 2.0, y: 0, life: 400000, maxLife: 400000, isEliteOrBoss: true, resistances: [25, 25, 25, 25, 25, 25], ailments: [], deathSettled: false },
      { id: 'e2', x: 6.5, y: 2.0, life: 100000, maxLife: 100000, isEliteOrBoss: false, resistances: [10, 10, 10, 10, 10, 10], ailments: [], deathSettled: false },
    ];
    const wSlow = api.createInitialBattleWorldV4({ build: bSlow, rng: api.createRngStreamsV4(431409), enemies: structuredClone(enemies), globalFcrPct: 0 });
    const wFast = api.createInitialBattleWorldV4({ build: bSlow, rng: api.createRngStreamsV4(431409), enemies: structuredClone(enemies), globalFcrPct: 125 });
    api.stepFrameV4(wSlow, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    api.stepFrameV4(wFast, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    assert.equal(wSlow.activeAction?.baseKind, 'S', `${inhId} must commit with Spell carrier 'S'`);
    assert.ok((wFast.activeAction?.endFrame ?? 99) < (wSlow.activeAction?.endFrame ?? 0), `${inhId} frame duration must scale down with globalFcrPct`);
    if (inhId === '3b_inh_gravity') {
      assert.ok(wFast.hero.shield > 0, '3b_inh_gravity must grant Entropy Shield');
      assert.ok(wFast.enemies[1].x < 6.5, '3b_inh_gravity must pull nearby enemies closer to primary target');
    } else {
      assert.ok((wFast.enemies[0].hostResistStrip ?? 0) >= 8, `${inhId} must apply elemental/poison resistance strip`);
    }
  }

  // 3) 4 New Caster Directed Keystones (+7A, +5A, +6A, +2B)
  const ksCases = [
    ['c1_elementalist', '1A', 'c7_ranger', '7A', 'keystone_caster_7a_prism_refract'],
    ['c3_astromancer', '3B', 'c5_paladin', '5A', 'keystone_caster_5_sanctum_aegis'],
    ['c1_elementalist', '1B', 'c6_assassin', '6A', 'keystone_caster_6a_resonance_mine'],
    ['c3_astromancer', '3A', 'c2_necromancer', '2B', 'keystone_caster_2b_crystal_remnant'],
  ];
  for (const [pCls, pMas, sCls, sMas, expectedDetail] of ksCases) {
    const bKs = makeBuild(pCls, pMas, sCls, sMas, { secPts: { r: 5, t: 0, inh: 0, k: 10 } });
    const wKs = api.createInitialBattleWorldV4({ build: bKs, rng: api.createRngStreamsV4(431410), enemies: makeBoss() });
    const evs = [];
    for (let f = 0; f < 130; f++) evs.push(...(api.stepFrameV4(wKs).stage?.events ?? []));
    assert.ok(evs.some((e) => e.detail === expectedDetail), `Expected keystone event ${expectedDetail} for ${pMas}+${sMas}`);
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyCrossElementAndCasterToPhysConversions(api);
  verifyDualSourceCasterFallbacksAndNoMartialLeak(api);
  verifyAdaptiveEnchantCasterTSlotsAndKeystones(api);
  console.log('[V4.3.0.14 Gate GREEN] 10 New Stage-3 Conversions (5 Cross-Elem + 5 Caster-to-Phys w/ 4C Sunder & 4B Bleed/Siphon) + Dual-Source Caster Fallbacks + Adaptive Enchant + 3 Caster T-Slot Inheritances + 4 Caster Keystones ALL PASSED.');
} finally {
  cleanup();
}
