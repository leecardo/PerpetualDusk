#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.17) · Multi-Source & Dual-Confluence Secondary Conversions,
 * Stage2+Stage3 Additive 100% Cap, 98 Cross-Route Affix Families, Physical Spell Leech & T5->T1->★T0 Unification Gate
 */

import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from './_auditHelpersV43.mjs';

function assertClose(a, b, msg, tol = 1e-6) {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${b}, got ${a}`);
}

function verifyMultiSourceAndDualConfluenceChannels(api) {
  const reg = api.V4_STATIC_REGISTRY_BUNDLE;
  const findCh = (mid, cid) => reg.secondaryMasteries.find((s) => s.masteryId === mid)
    ?.transmutationChannels.find((c) => c.channelId === cid);

  // 1) Multi-source single-target channels cover all 5 non-target elements
  for (const [mid, cid, target] of [
    ['1A', '1a_t_all_to_light', 'light'],
    ['2B', '2b_t_all_to_poison', 'poison'],
    ['3B', '3b_t_all_to_magic', 'magic'],
    ['4B', '4b_t_all_to_phys', 'phys'],
    ['4C', '4c_t_all_to_phys', 'phys'],
    ['5A', '5a_t_all_to_magic', 'magic'],
    ['5B', '5b_t_all_to_phys', 'phys'],
    ['6B', '6b_t_all_to_poison', 'poison'],
    ['7A', '7a_t_all_to_cold', 'cold'],
    ['7B', '7b_t_all_to_phys', 'phys'],
    ['8B', '8b_t_all_to_phys', 'phys'],
  ]) {
    const ch = findCh(mid, cid);
    assert.ok(ch, `Missing channel ${cid} on ${mid}`);
    const edges = api.expandStage3ChannelEdgesV43(ch, 15);
    assert.equal(edges.length, 5, `${cid} must emit 5 source edges`);
    for (const e of edges) {
      assert.equal(e.to, target);
      assert.notEqual(e.from, target);
      assertClose(e.ratio, 0.6, `${cid} ratio`);
    }
  }

  // 2) Option B Dual-Confluence: 1B (cold+fire) & 8A (phys+fire)
  const edges1B = api.expandStage3ChannelEdgesV43(findCh('1B', '1b_t_bipolar_confluence'), 15);
  const c1BLight = api.resolveThreeStageConversionV4([0, 0, 0, 100, 0, 0], edges1B).bPrime;
  assertClose(c1BLight[2], 30, '1B lightning->30% cold');
  assertClose(c1BLight[1], 30, '1B lightning->30% fire');
  assertClose(c1BLight[3], 40, '1B lightning->40% remaining');
  const c1BFire = api.resolveThreeStageConversionV4([0, 100, 0, 0, 0, 0], edges1B).bPrime;
  assertClose(c1BFire[2], 60, '1B native fire->60% cold');
  assertClose(c1BFire[1], 40, '1B native fire->40% fire');

  const edges8A = api.expandStage3ChannelEdgesV43(findCh('8A', '8a_t_cataclysm_confluence'), 15);
  const c8ACold = api.resolveThreeStageConversionV4([0, 0, 100, 0, 0, 0], edges8A).bPrime;
  assertClose(c8ACold[0], 30, '8A cold->30% phys wind');
  assertClose(c8ACold[1], 30, '8A cold->30% fire');
  assertClose(c8ACold[2], 40, '8A cold->40% remaining');
  const c8APhys = api.resolveThreeStageConversionV4([100, 0, 0, 0, 0, 0], edges8A).bPrime;
  assertClose(c8APhys[1], 60, '8A native phys->60% fire');
  assertClose(c8APhys[0], 40, '8A native phys->40% phys');
}

function verifyAdditiveStage2AndStage3To100Percent(api) {
  const s2AndS3Exact = api.resolveThreeStageConversionV4([0, 1000, 0, 0, 0, 0], [
    { sourceId: 'gear_s2', stage: 2, from: 'fire', to: 'phys', ratio: 0.40 },
    { sourceId: 'sec_s3', stage: 3, from: 'fire', to: 'phys', ratio: 0.60 },
  ]);
  assertClose(s2AndS3Exact.bPrime[0], 1000, '40% Stage2 + 60% Stage3 must reach 100% pure Physical');
  assertClose(s2AndS3Exact.bPrime[1], 0, '0 remaining Fire at 40%+60%');
  assertClose(s2AndS3Exact.wastedByStage.stage3[1], 0, 'Zero waste at exact 40%+60%=100%');

  const s2AndS3Over = api.resolveThreeStageConversionV4([0, 1000, 0, 0, 0, 0], [
    { sourceId: 'gear_s2', stage: 2, from: 'fire', to: 'phys', ratio: 0.55 },
    { sourceId: 'sec_s3', stage: 3, from: 'fire', to: 'phys', ratio: 0.60 },
  ]);
  assertClose(s2AndS3Over.bPrime[0], 1000, '55% Stage2 + 60% Stage3 must cap conserved at 1000 Physical');
  assertClose(s2AndS3Over.bPrime[1], 0, '0 remaining Fire');
  assertClose(s2AndS3Over.wastedByStage.stage3[1], 0.15, '15% Stage3 overflow recorded cleanly');
}

function verify1BThermalShockAnd8APulseFullConversion(api) {
  const s2ElemToPhys40 = ['fire', 'cold', 'light', 'poison', 'magic'].map((from) => ({
    sourceId: `s2_${from}`, stage: 2, from, to: 'phys', ratio: 0.40,
  }));

  // 1) 1B Branch L against 105% Fire & 105% Cold Immune Boss: both primary casts & 1b_thermal_shock convert 100% to Phys + refund mana
  const b1B = {
    level: 80, normalMilestonesCleared: 15, primaryClassId: 'c1_elementalist', primaryMasteryId: '1B',
    primaryPoints: { P: 18, Q: 20, T: 6, U: 8 }, branchChoice: 'L',
    secondary: {
      kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4C',
      resonanceChoiceId: '4c_r_sunder', transmutationChannels: [{ channelId: '4c_t_all_to_phys', points: 15 }],
    },
    secondaryPoints: { r: 8, t: 15, inh: 0, k: 0 },
    allocatedAttributes: { str: 30, dex: 20, vit: 80, ene: 180 }, activeSlotReplacements: [],
  };
  const w1B = api.createInitialBattleWorldV4({
    build: b1B, rng: api.createRngStreamsV4(43171),
    enemies: [{ id: 'imm_fc', x: 2.2, y: 0, life: 500000, maxLife: 500000, isEliteOrBoss: true, resistances: [0, 105, 105, 0, 0, 0], ailments: [], deathSettled: false }],
  });
  w1B.hero.stage2Conversions = s2ElemToPhys40;
  for (let f = 0; f < 160; f++) api.stepFrameV4(w1B, { emitStageProjection: false });
  assert.ok(500000 - w1B.enemies[0].life > 2000, '1B + 100% Elem->Phys must deal heavy Physical damage + converted thermal shock through 105% Fire+Cold Immunity');
  assert.equal(w1B.enemies[0].sunderedArmor, true, '1B converted to Phys via 4C must inflict sunderedArmor');
  assert.ok(w1B.resourceLedger.some((r) => r.sourceId === '1b_bipolar_reflux'), '1B L bipolar mana refund must remain active even at 100% Phys conversion');

  // 2) 8A Branch R Volcano against 105% Fire-Immune Boss: 60% Stage3 + 40% Stage2 deals ~1.67x the damage of 60% Stage3 alone
  const run8AVolcano = (withStage2) => {
    const b8A = {
      level: 80, normalMilestonesCleared: 15, primaryClassId: 'c8_druid', primaryMasteryId: '8A',
      primaryPoints: { P: 12, Q: 20, T: 6, U: 10 }, branchChoice: 'R',
      secondary: {
        kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4C',
        resonanceChoiceId: '4c_r_sunder', transmutationChannels: [{ channelId: '4c_t_all_to_phys', points: 15 }],
      },
      secondaryPoints: { r: 8, t: 15, inh: 0, k: 0 },
      allocatedAttributes: { str: 30, dex: 20, vit: 80, ene: 180 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({
      build: b8A, rng: api.createRngStreamsV4(43172),
      enemies: [{ id: 'imm_f', x: 2.0, y: 0, life: 500000, maxLife: 500000, isEliteOrBoss: true, resistances: [0, 105, 0, 0, 0, 0], ailments: [], deathSettled: false }],
    });
    if (withStage2) w.hero.stage2Conversions = s2ElemToPhys40;
    for (let f = 0; f < 160; f++) api.stepFrameV4(w, { emitStageProjection: false });
    return 500000 - w.enemies[0].life;
  };
  const dmg60 = run8AVolcano(false);
  const dmg100 = run8AVolcano(true);
  assert.ok(dmg60 > 10000 && dmg100 > dmg60 + 2500, `8A Volcano pulse must inherit Stage2+Stage3 to reach 100% Phys (${dmg60} -> ${dmg100})`);
  const p60 = api.resolveConvertedPersistentPulseDamageV43(w1B, { life: 100000, resistances: [0, 105, 0, 0, 0, 0], sunderedArmor: false }, 1000, 'fire', undefined, false);
  assert.equal(p60, 0, 'Non-hero pulse without sunder/edges deals 0 against 105% Fire Immune');
  const wPulse = { ...w1B, hero: { ...w1B.hero, globalIncByElement: [0, 0, 0, 0, 0, 0], stage2Conversions: [], stage3Conversions: [{ sourceId: 's3', stage: 3, from: 'fire', to: 'phys', ratio: 0.60 }] } };
  const pulseOnly60 = api.resolveConvertedPersistentPulseDamageV43(wPulse, { life: 100000, resistances: [0, 105, 0, 0, 0, 0], sunderedArmor: false }, 1000, 'fire', undefined, true);
  const wPulse100 = { ...wPulse, hero: { ...wPulse.hero, stage2Conversions: s2ElemToPhys40 } };
  const pulseFull100 = api.resolveConvertedPersistentPulseDamageV43(wPulse100, { life: 100000, resistances: [0, 105, 0, 0, 0, 0], sunderedArmor: false }, 1000, 'fire', undefined, true);
  assertClose(pulseFull100 / pulseOnly60, 1 / 0.6, 'Volcano persistent pulse 40% Stage2 + 60% Stage3 must scale 1.6667x to 100% Phys', 1e-4);
}

function verify98AffixesOverflowRunesAndPhysSpellSustain(api) {
  assert.equal(api.ALL_AFFIX_FAMILIES_V43.length, 109);
  for (const id of [
    'v43_aff_conv_s2_elem_phys',
    'v43_aff_caster_spell_flat_phys',
    'v43_aff_caster_phys_mastery',
    'v43_aff_martial_elem_mastery',
  ]) {
    const fam = api.getAffixFamilyByIdV41(id);
    assert.ok(fam, `Missing new affix family ${id}`);
    const payload = fam.buildPayload(fam.tierRanges[4][1]);
    const lines = api.formatPayloadLinesZhV41(payload);
    assert.ok(lines.length >= 1 && lines.every((l) => !l.includes('undefined') && !l.includes('NaN')));
  }

  // Multi-source Stage-2 elem->phys wand must report 0.28 per-source sum (NOT 5*0.28=1.40 false overflow!)
  const s2Payload = api.getAffixFamilyByIdV41('v43_aff_conv_s2_elem_phys').buildPayload(0.28);
  const ov = api.evaluateLoadoutOverflowTelemetryV43({
    stage2Conversions: s2Payload.stage2Conversions,
    physDr: 0, dodge: 0, parry: 0, msRatio: 0, resvEff: 0, globalCritChance: 0.05,
  });
  assertClose(ov.stage2ConversionSumRatio, 0.28, 'Per-source Stage-2 conversion sum');
  assertClose(ov.stage2ConversionOverflowRatio, 0, 'Single 28% all-elem->phys affix must have 0 overflow');

  // Runes R11 & R16 S_caster + Runeword v41_rw_d5_verdant_choir cross-route support
  const r11 = api.getFormalRuneByIdV41('R11');
  const r16 = api.getFormalRuneByIdV41('R16');
  assert.equal(r11.byHost.S_caster.spellAddedFlat[0], 18);
  assert.equal(r16.byHost.S_caster.stage2Conversions.length, 5);
  const rwd5 = api.ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === 'v41_rw_d5_verdant_choir').buildPayload(42);
  assert.equal(rwd5.spellAddedFlat[0], 24);
  assert.equal(rwd5.sourcePenetration[0], 6);

  // Physical Spell Hit Sustain (0.55x scale): 1A + 4C (no built-in heal) recovers life & mana ONLY when converted to Phys
  const runSpellLeech = (convertPhys) => {
    const build = {
      level: 80, normalMilestonesCleared: 15, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      primaryPoints: { P: 18, Q: 20, T: 4, U: 6 }, branchChoice: 'L',
      secondary: convertPhys
        ? { kind: 'dual_class', secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4C', transmutationChannels: [{ channelId: '4c_t_all_to_phys', points: 15 }] }
        : { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: convertPhys ? 15 : 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 30, dex: 20, vit: 80, ene: 180 }, activeSlotReplacements: [],
    };
    const w = api.createInitialBattleWorldV4({
      build, rng: api.createRngStreamsV4(43173),
      enemies: [{ id: 'dummy', x: 2.0, y: 0, life: 500000, maxLife: 500000, resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false }],
    });
    w.hero.maxLife = 2000;
    w.hero.life = 500;
    w.hero.lifeRegenPerSec = 0;
    w.hero.attackLeechRate = 0.10;
    w.hero.manaLeechRate = 0.08;
    w.hero.lifeOnHitFlat = 40;
    for (let f = 0; f < 30; f++) api.stepFrameV4(w, { emitStageProjection: false });
    return w.hero.life - 500;
  };
  assert.equal(runSpellLeech(false), 0, 'Pure Lightning spell must NOT trigger attack leech / LoH');
  assert.ok(runSpellLeech(true) > 25, 'Physical-converted spell MUST recover life via 0.55x leech & LoH');
}

function verifyTierDisplayUnificationT5ToT1ToT0(api) {
  assert.equal(api.formatAffixTierLabelZhV43(1, false), 'T5');
  assert.equal(api.formatAffixTierLabelZhV43(2, false), 'T4');
  assert.equal(api.formatAffixTierLabelZhV43(3, false), 'T3');
  assert.equal(api.formatAffixTierLabelZhV43(4, false), 'T2');
  assert.equal(api.formatAffixTierLabelZhV43(5, false), 'T1');
  assert.equal(api.formatAffixTierLabelZhV43(5, true), '★T0太古');

  const edCard = api.playerCatalog({ section: 'affix', keyword: '锋锐之' })[0];
  assert.ok(edCard?.summaryText.includes('效果区间：T5 [') && edCard.summaryText.includes('] ～ T1 ['), `Expected T5~T1 range in Codex: ${edCard?.summaryText}`);
}

const { api, cleanup } = loadCoreSimBundleV43(`
  export { formatPayloadLinesZhV41, formatAffixTierLabelZhV43 } from './src/ui-shell/controllers/v41ItemFormatterZh';
  export { playerCatalog } from './src/ui-shell/controllers/playerCatalog';
`);
try {
  verifyMultiSourceAndDualConfluenceChannels(api);
  verifyAdditiveStage2AndStage3To100Percent(api);
  verify1BThermalShockAnd8APulseFullConversion(api);
  verify98AffixesOverflowRunesAndPhysSpellSustain(api);
  verifyTierDisplayUnificationT5ToT1ToT0(api);
  console.log('[V4.3.0.17 Gate GREEN] 18-Mastery Multi-Source & 1B/8A Dual-Confluence + Stage2+Stage3 100% Cap + 1B/8A Leak Fixes + 98 Cross-Route Affixes + 0.55x Phys Spell Sustain + T5->T1->★T0 Unification PASSED.');
} finally {
  cleanup();
}
