#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Phase 2 Gate: Stratified 86-Affix Pool (`alvl` Gating Lv.1..18 vs Lv.24+),
 * Caster Weapon Depth, Classic Chase/Sustain Stats (FRW, LoH, Dual Leech, Global IAS, Crit, FHR, MF),
 * Mastery Symmetry (5-Element Claw, Kick Flat, Summon Ferocity, Phys->Magic, 4-Element Max Res),
 * Non-Arbitrage Economy & Chinese Tooltip Formatting.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const EARLY_FEEL_IDS = [
  'v41_aff_boot_move_speed',
  'v41_aff_sustain_life_on_hit',
  'v41_aff_local_boot_flat_phys',
  'v41_aff_core_global_fhr',
];

const NM_ADVANCED_IDS = [
  'v41_aff_caster_elem_tri_inc',
  'v41_aff_caster_arcane_decay_inc',
  'v41_aff_caster_spell_flat_tri',
  'v41_aff_caster_spell_flat_arcane',
  'v41_aff_chase_global_ias',
  'v41_aff_sustain_life_leech',
  'v41_aff_sustain_mana_leech',
  'v41_aff_chase_global_crit',
  'v41_aff_chase_magic_find',
  'v41_aff_body_claw_flat_cold',
  'v41_aff_body_claw_flat_light',
  'v41_aff_body_claw_flat_poison',
  'v41_aff_local_boot_flat_elem',
  'v41_aff_sum_minion_ferocity',
  'v41_aff_conv_s2_phys_magic',
  'v41_aff_max_cold_res',
  'v41_aff_max_light_res',
  'v41_aff_max_poison_res',
];

async function loadPhase2Bundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-p2-affixes-'));
  const entry = path.join(tmpDir, 'entry.ts');
  const outfile = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(
    entry,
    [
      `export * from ${JSON.stringify(path.resolve('src/core-sim/index.ts'))};`,
      `export { applyHeroHitSustainV4 } from ${JSON.stringify(path.resolve('src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts'))};`,
      `export { formatPayloadLinesZhV41 } from ${JSON.stringify(path.resolve('src/ui-shell/controllers/v41ItemFormatterZh.ts'))};`,
    ].join('\n'),
  );
  await build({
    alias: { 'virtual:perpetual-dusk-inline-sprites': './scripts/v41/stub_sprites.mjs' },
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    logLevel: 'silent',
  });
  const mod = await import(pathToFileURL(outfile).href);
  return { mod, tmpDir };
}

function findBaseId(mod, category, tier = 'elite') {
  const found = mod.ALL_90_ITEM_BASES_V41.find((b) => b.category === category && b.tier === tier);
  assert.ok(found, `Missing base for ${category} / ${tier}`);
  return found.baseId;
}

function mkEquip(mod, uid, baseId, affixSpecs = []) {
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
  };
}

function mkBuild(classId, masteryId, level = 76) {
  return {
    version: '4.0.0',
    level,
    normalMilestonesCleared: 5,
    primaryClassId: classId,
    primaryMasteryId: masteryId,
    primaryPoints: { P: 8, Q: 12, T: 4, U: 6 },
    branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 145, dex: 135, vit: 80, ene: 85 },
  };
}

function mkSession(mod, build, equippedBySlot, difficulty = 'hell', inventory = []) {
  const rng = mod.createRngStreamsV4(20261216);
  return {
    rev: 1,
    claimWatermark: 0,
    catalog: mod.FORMAL_CATALOG_V41,
    domain: 'softcore',
    difficulty,
    build,
    equippedBySlot,
    mercEquippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    inventory,
    stash: [],
    discoveredGrailIds: [],
    normalRewardLedger: [],
    wallet: {
      gold: 50000, arcaneDust: 500, forgeShards: 50, worldstoneEmbers: 10,
      gems: {}, runes: {}, rareJewels: [], uniqueJewels: [],
    },
    runtime: { rng },
    rngStreams: rng,
    pityState: { nonUniqueBossDrops: 0, nonSetEliteDrops: 0 },
  };
}

function eligibleAffixIdsAtAlvl(mod, category, alvl) {
  return new Set(
    mod.ALL_86_AFFIX_FAMILIES_V41
      .filter((a) => a.allowedCategories.includes(category) && a.tierReqLevels[0] <= alvl)
      .map((a) => a.affixId),
  );
}

function verifySchemaAndFormatting(mod) {
  assert.equal(mod.EXPECTED_AFFIX_FAMILY_COUNT, 109);
  assert.equal(mod.ALL_AFFIX_FAMILIES_V43.length, 109);
  assert.equal(mod.ALL_86_AFFIX_FAMILIES_V41.length, 109);
  assert.equal(mod.ALL_64_AFFIX_FAMILIES_V41.length, 109);
  const schema = mod.auditM1CatalogSchemaV41();
  assert.equal(schema.ok, true, schema.errors.join('; '));

  for (const fam of mod.ALL_86_AFFIX_FAMILIES_V41) {
    const midVal = (fam.tierRanges[2][0] + fam.tierRanges[2][1]) * 0.5;
    const lines = mod.formatPayloadLinesZhV41(fam.buildPayload(midVal));
    assert.ok(lines.length > 0, `Affix ${fam.affixId} produced empty Chinese tooltip lines`);
    for (const line of lines) {
      assert.ok(!/\b[1-8][ABC]\b/.test(line), `Raw route code leaked in tooltip: ${line}`);
    }
  }
}

function verifyStratifiedAlvlGating(mod) {
  const earlyBootIds = eligibleAffixIdsAtAlvl(mod, 'iron_boot', 12);
  assert.ok(earlyBootIds.has('v41_aff_boot_move_speed'));
  assert.ok(earlyBootIds.has('v41_aff_local_boot_flat_phys'));
  assert.ok(earlyBootIds.has('v41_aff_core_global_fhr'));
  assert.ok(!earlyBootIds.has('v41_aff_local_boot_flat_elem'));
  assert.ok(!earlyBootIds.has('v41_aff_chase_magic_find'));

  const earlyWandIds = eligibleAffixIdsAtAlvl(mod, 'wand', 12);
  assert.ok(!earlyWandIds.has('v41_aff_caster_elem_tri_inc'));
  assert.ok(!earlyWandIds.has('v41_aff_caster_spell_flat_tri'));

  const earlyGloveIds = eligibleAffixIdsAtAlvl(mod, 'gloves', 12);
  assert.ok(earlyGloveIds.has('v41_aff_sustain_life_on_hit'));
  assert.ok(!earlyGloveIds.has('v41_aff_chase_global_ias'));
  assert.ok(!earlyGloveIds.has('v41_aff_sustain_life_leech'));

  let rng = mod.createRngStreamsV4(918273);
  let pity = { normalUniqueMissCount: 0 };
  let grail = { discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const seenEarly = new Set();
  for (let i = 0; i < 320; i++) {
    const out = mod.rollExpeditionLootV41({
      rngStreams: rng,
      difficulty: 'normal',
      areaLevel: 12,
      nextItemSequence: i + 1,
      lootProgress: pity,
      grail,
      isBossEncounter: false,
    });
    rng = out.nextRng;
    pity = out.nextLootProgress;
    grail = out.nextGrail;
    if (!out.item.catalogRefId) {
      for (const a of out.item.affixes) seenEarly.add(a.affixId);
    }
  }
  for (const advId of NM_ADVANCED_IDS) {
    assert.ok(!seenEarly.has(advId), `Advanced Lv.24+ affix ${advId} leaked into alvl=12 Normal drops`);
  }
  assert.ok(EARLY_FEEL_IDS.some((id) => seenEarly.has(id)), 'Expected early feel affixes in alvl=12 drops');

  const seenNm = new Set();
  for (let i = 0; i < 2500; i++) {
    const out = mod.rollExpeditionLootV41({
      rngStreams: rng,
      difficulty: 'nightmare',
      areaLevel: 54,
      nextItemSequence: 1000 + i,
      lootProgress: pity,
      grail,
      isBossEncounter: false,
    });
    rng = out.nextRng;
    pity = out.nextLootProgress;
    grail = out.nextGrail;
    if (!out.item.catalogRefId) {
      for (const a of out.item.affixes) seenNm.add(a.affixId);
    }
  }
  for (const mustSee of [
    'v41_aff_caster_elem_tri_inc',
    'v41_aff_caster_spell_flat_tri',
    'v41_aff_chase_global_ias',
    'v41_aff_sustain_life_leech',
    'v41_aff_chase_global_crit',
    'v41_aff_chase_magic_find',
    'v41_aff_sum_minion_ferocity',
  ]) {
    assert.ok(seenNm.has(mustSee), `Expected Nightmare+ affix ${mustSee} to roll at alvl=54`);
  }
}

function verifyCasterAndMasteryCombat(mod) {
  const {
    compileLoadoutToBattleWorldV4,
    measureLoadoutBenefitV41,
    applyV41FullOverlayToHeroStatsV4,
    computeV41AwareHeroSkillHitV4,
  } = mod;
  const enemy = { rawLightRes: 30, lowerResistTicks: 0, huntersMarkTicks: 0 };

  const bMage = mkBuild('c1_elementalist', '1A', 76);
  const plainStaff = mkEquip(mod, 'staff_0', findBaseId(mod, 'staff'), []);
  const casterStaff = mkEquip(mod, 'staff_1', findBaseId(mod, 'staff'), [
    ['v41_aff_caster_elem_tri_inc', 0.58],
    ['v41_aff_caster_spell_flat_tri', 60],
  ]);
  const sMage0 = mkSession(mod, bMage, { mainHand: plainStaff });
  const sMage1 = mkSession(mod, bMage, { mainHand: casterStaff });
  const snapMage0 = compileLoadoutToBattleWorldV4(sMage0);
  const snapMage1 = compileLoadoutToBattleWorldV4(sMage1);
  assert.ok(measureLoadoutBenefitV41(sMage1, snapMage1).damagePerSecond > measureLoadoutBenefitV41(sMage0, snapMage0).damagePerSecond * 1.45);

  const bDruid = mkBuild('c8_druid', '8B', 76);
  const clawCrown = mkEquip(mod, 'crown_claw', findBaseId(mod, 'spirit_crown'), [
    ['v41_aff_body_claw_flat_cold', 70],
    ['v41_aff_body_claw_flat_light', 85],
    ['v41_aff_body_claw_flat_poison', 70],
  ]);
  const sDru0 = mkSession(mod, bDruid, {});
  const sDru1 = mkSession(mod, bDruid, { helm: clawCrown });
  const snapDru0 = compileLoadoutToBattleWorldV4(sDru0);
  const snapDru1 = compileLoadoutToBattleWorldV4(sDru1);
  assert.equal(snapDru1.clawBodyFlat[2], 70);
  assert.equal(snapDru1.clawBodyFlat[3], 85);
  assert.equal(snapDru1.clawBodyFlat[4], 70);
  const stDru0 = {};
  const stDru1 = {};
  applyV41FullOverlayToHeroStatsV4(stDru0, sDru0, snapDru0);
  applyV41FullOverlayToHeroStatsV4(stDru1, sDru1, snapDru1);
  const hitDru0 = computeV41AwareHeroSkillHitV4({ sess: sDru0, snap: snapDru0, sl: null, heroSt: stDru0, kit: { isCaster: false }, skKey: 'chain_light', targetEnemy: enemy, isAoe: false });
  const hitDru1 = computeV41AwareHeroSkillHitV4({ sess: sDru1, snap: snapDru1, sl: null, heroSt: stDru1, kit: { isCaster: false }, skKey: 'chain_light', targetEnemy: enemy, isAoe: false });
  assert.ok(hitDru1 > hitDru0 * 1.25, `Expected elemental claw body flat boost (${hitDru0} -> ${hitDru1})`);

  const bNec = mkBuild('c2_necromancer', '2A', 76);
  const sumAmu = mkEquip(mod, 'amu_sum', findBaseId(mod, 'amulet'), [['v41_aff_sum_minion_ferocity', 0.55]]);
  const sNec0 = mkSession(mod, bNec, {});
  const sNec1 = mkSession(mod, bNec, { amulet: sumAmu });
  const benNec0 = measureLoadoutBenefitV41(sNec0, compileLoadoutToBattleWorldV4(sNec0));
  const benNec1 = measureLoadoutBenefitV41(sNec1, compileLoadoutToBattleWorldV4(sNec1));
  assert.ok(benNec1.damagePerSecond > benNec0.damagePerSecond * 1.4);
  assert.ok(benNec1.effectiveLife > benNec0.effectiveLife * 1.05);
}

function verifyChaseConversionMaxResAndSustain(mod) {
  const { compileLoadoutToBattleWorldV4, applyV41FullOverlayToHeroStatsV4, applyHeroHitSustainV4 } = mod;
  const bBlood = mkBuild('c4_bloodsworn', '4A', 76);
  const chaseGear = {
    mainHand: mkEquip(mod, 'sw_conv', findBaseId(mod, 'one_hand_sword'), [
      ['v41_aff_conv_s2_phys_magic', 0.45],
      ['v41_aff_sustain_life_on_hit', 30],
      ['v41_aff_sustain_life_leech', 8],
      ['v41_aff_sustain_mana_leech', 6],
    ]),
    gloves: mkEquip(mod, 'glv_chase', findBaseId(mod, 'gloves'), [
      ['v41_aff_chase_global_ias', 24],
      ['v41_aff_chase_global_crit', 0.08],
    ]),
    bodyArmor: mkEquip(mod, 'arm_maxres', findBaseId(mod, 'body_armor'), [
      ['v41_aff_core_res_all_elem', 190],
      ['v41_aff_max_cold_res', 5],
      ['v41_aff_max_light_res', 5],
      ['v41_aff_max_poison_res', 5],
      ['v41_aff_core_global_fhr', 25],
    ]),
    boots: mkEquip(mod, 'bt_frw', findBaseId(mod, 'iron_boot'), [
      ['v41_aff_boot_move_speed', 32],
      ['v41_aff_local_boot_flat_phys', 50],
      ['v41_aff_local_boot_flat_elem', 55],
      ['v41_aff_chase_magic_find', 40],
    ]),
  };
  const sChase = mkSession(mod, bBlood, chaseGear, 'hell');
  const snapChase = compileLoadoutToBattleWorldV4(sChase);
  assert.equal(snapChase.heroWear.disabledSlots.length, 0);
  assert.equal(snapChase.stage2Conversions[0]?.to, 'magic');
  const stChase = {};
  applyV41FullOverlayToHeroStatsV4(stChase, sChase, snapChase);
  assert.equal(stChase.cold_resist, 80);
  assert.equal(stChase.lightning_resist, 80);
  assert.equal(stChase.poison_resist, 80);
  assert.equal(stChase.faster_hit_recovery, 25);
  assert.equal(stChase.faster_run_walk, 32);
  assert.equal(stChase.magic_find, 90);
  // Kernel base crit is 5%, not the legacy host panel's unrelated 8% seed.
  assert.equal(snapChase.mainHandCarrier.localCritChance, 0.015);
  assert.equal(snapChase.globalCritChance, 0.08);
  assert.equal(stChase.v41EffectiveCritChance, 0.05 + 0.015 + 0.08);
  assert.equal(stChase.v41EffectiveCritPct, 15);
  assert.equal(stChase.crit_deadly_pct, 15);
  assert.equal(stChase.v41_crit_multi_bonus_pct, 20);

  const combatMock = { hero: { hp: 200, maxHp: 1000, mana: 40, maxMana: 300, mp: 40 } };
  applyHeroHitSustainV4(combatMock, stChase, null, 3, 500);
  assert.equal(combatMock.hero.hp, 200 + Math.round(500 * 0.08 * 0.35 + 30 * 3));
  assert.ok(combatMock.hero.mana > 46, `Expected mana leech recovery, got ${combatMock.hero.mana}`);
}

function verifyEconomyAndWorkshopW01(mod) {
  const econ = mod.auditAllRecipesLocalNonArbitrageV41();
  assert.equal(econ.ok, true, econ.errors.join('; '));

  const wandItem = mkEquip(mod, 'craft_wand', findBaseId(mod, 'wand', 'exceptional'), []);
  const sess = mkSession(mod, mkBuild('c1_elementalist', '1A', 50), {}, 'nightmare', [wandItem]);
  const craftRes = mod.applyCraftW01FpAffixV41(
    sess,
    'craft_wand',
    'v41_aff_caster_spell_flat_tri',
    mod.FORMAL_CATALOG_V41,
  );
  assert.ok(craftRes.next, craftRes.errorCode);
  assert.equal(craftRes.next.inventory[0].affixes[0].affixId, 'v41_aff_caster_spell_flat_tri');
}

async function main() {
  const { mod, tmpDir } = await loadPhase2Bundle();
  try {
    verifySchemaAndFormatting(mod);
    verifyStratifiedAlvlGating(mod);
    verifyCasterAndMasteryCombat(mod);
    verifyChaseConversionMaxResAndSustain(mod);
    verifyEconomyAndWorkshopW01(mod);
    console.log(
      '[V4.1 Phase-2 Affixes Gate GREEN] 94 Stratified Affixes + alvl(12 vs 54) Gating + Caster/Chase/Sustain/5-Elem Claw/Summon/Phys->Magic/MaxRes + W01 Craft Non-Arbitrage + Zh Tooltips ALL PASSED.',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[V4.1 Phase-2 Affixes Gate FAILED]', err);
  process.exit(1);
});
