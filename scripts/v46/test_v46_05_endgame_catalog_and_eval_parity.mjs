#!/usr/bin/env node
/**
 * PerpetualDusk V4.6-M05 Gate · Endgame Catalog Expansion & Smart Score Calibration
 * Verifies:
 *  1. 187 Grail Catalog (103 Uniques + 21x3=63 Set Pieces + 21 MIs), 42 Runewords, 21 Facets, 28 Relics & Same-Budget Parity
 *  2. Chase (0.45 / Baal 0.90) vs Regular (1.0) Unique Weights & 21-Set Affinity Weights (3.0x / 1.5x / 1.0x)
 *  3. Cross-Host Runeword `v46_rw_plague_ward` (['S','W'] / ['S_caster','W_weapon']) + 125F On-Hit DoT Cleanse & `v46_rw_exile_vow` 4-Socket Exclusivity + Merc MaxRes
 *  4. Online/Offline Wave-5 Escort Named Elite MI Parity (`wp_a3_mephisto`, `wp_a4_diablo`, `wp_a5_worldstone`)
 *  5. Live Combat & X_perm Consumption of New 2C / 5C / 6C / Anti-DoT Mechanics
 *  6. Smart Equipment Evaluation Calibration (`createEquipmentEvaluatorV41`) for 2C / 5C / 6C & Anti-DoT Items
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

function loadApi() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v46-05-'));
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
          export * from './src/core-sim/v4/index';
          export * from './src/core-sim/v4/validation/index';
          export * from './src/core-sim/v4/itemization/endgameCatalogV46';
          export * from './src/core-sim/v4/itemization/lootBalancePolicyV44';
          export * from './src/core-sim/v4/itemization/runewordReadinessV44';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42';
          export * from './src/core-sim/v4/hostSession/enemyStackedDotsAndAffixesV46';
          export * from './src/core-sim/v4/hostSession/enemyThreatLiveRuntimeV46';
          export * from './src/core-sim/v4/hostSession/monsterEcologyAndResistV42';
          export * from './src/core-sim/v4/masteries/tacticalSlotMilestonesV44';
        `,
      },
    });
    return createRequire(import.meta.url)(out);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function makeCatalogInstance(api, catalogId, uid) {
  const entry = api.getEndgameCatalogEntryByIdV41(catalogId);
  assert.ok(entry, `Missing catalog entry ${catalogId}`);
  const base = api.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
  const affixes = entry.fixedAffixIds.map((affId) => {
    const fam = api.getAffixFamilyByIdV41(affId);
    const hi = fam.tierRanges[3][1];
    return { affixId: affId, tier: 4, reqLevel: fam.tierReqLevels[3], payload: fam.buildPayload(hi) };
  });
  return Object.freeze({
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: entry.rarity,
    itemLevel: Math.max(78, entry.minAreaLevel, base.reqLevel),
    maxSockets: Math.max(entry.initialSockets, Math.min(2, base.maxSockets)),
    sockets: api.makeEmptySocketsV41(entry.initialSockets),
    activeRunewordId: null,
    remainingFp: 24,
    maxInitialFp: 28,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes,
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 35,
    dropSalvageDust: 5,
    catalogRefId: entry.catalogId,
    setId: entry.setId,
    setPieceId: entry.setPieceId,
  });
}

function makeRunewordInstance(api, baseId, rwId, uid) {
  const base = api.FORMAL_CATALOG_V41.getBaseById(baseId);
  const rw = api.getRunewordByIdV41(rwId);
  const sockets = rw.sequence.map((runeId) => ({ kind: 'rune', runeId }));
  const mid = api.quantizeRunewordRollV41(0.5, rw);
  return Object.freeze({
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: 'normal',
    itemLevel: 82,
    maxSockets: rw.socketCount,
    sockets,
    activeRunewordId: rw.runewordId,
    runewordReqLevel: Math.max(base.reqLevel, rw.reqLevel),
    runewordPayload: rw.buildPayload(mid),
    remainingFp: base.initialFpMin,
    maxInitialFp: base.initialFpMin,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 0,
    dropSalvageDust: 0,
  });
}

function verifyCatalogCountsAndDropWeights(api) {
  assert.equal(api.ALL_90_ITEM_BASES_V41.length, 99);
  assert.equal(api.ALL_18_THREE_PIECE_SETS_V41.length, 21);
  assert.equal(api.ALL_54_SET_PIECES_V41.length, 63);
  assert.equal(api.ALL_72_UNIQUES_V41.length, 103);
  assert.equal(api.ALL_18_MONSTER_INFREQUENTS_V41.length, 21);
  assert.equal(api.ALL_144_ENDGAME_CATALOG_ITEMS_V41.length, 187);
  assert.equal(api.ALL_36_RUNEWORDS_V41.length, 42);
  assert.equal(api.ALL_18_UNIQUE_FACET_JEWELS_V41.length, 21);
  assert.equal(api.ALL_RELIC_DEFINITIONS_V41.length, 28);

  const parity = api.auditEndgameCatalogAndSameBudgetParityV41();
  assert.equal(parity.ok, true, parity.errors.join('; '));
  const rwAudit = api.auditRunewordsMatrixV41();
  assert.equal(rwAudit.ok, true, rwAudit.errors.join('; '));
  const gemAudit = api.auditGemsAndJewelsCatalogV41();
  assert.equal(gemAudit.ok, true, gemAudit.errors.join('; '));

  const chaseIds = new Set([
    'v46_uni_2C_helm_crown_of_sighs',
    'v46_uni_5C_armor_guardian_templar',
    'v46_uni_6C_claw_jade_shadow',
    'v46_uni_all_belt_coagulate',
  ]);
  for (const u of api.V46_UNIQUES_15) {
    const entry = api.getEndgameCatalogEntryByIdV41(u.catalogId);
    const baseDef = api.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
    const wDisc = api.computeCatalogSelectionBaseWeightV44({ entry, baseDef, isDiscovered: true, preferChaseUniques: false });
    const wBaal = api.computeCatalogSelectionBaseWeightV44({ entry, baseDef, isDiscovered: true, preferChaseUniques: true });
    if (chaseIds.has(u.catalogId)) {
      assert.equal(wDisc, 0.45, `${u.catalogId} chase weight`);
      assert.equal(wBaal, 0.90, `${u.catalogId} Baal chase weight`);
    } else {
      assert.equal(wDisc, 1.0, `${u.catalogId} regular weight`);
    }
  }

  for (const [pieceId, clsId, priM, sibM] of [
    ['v46_set_2C_helm', 'c2_necromancer', '2C', '2A'],
    ['v46_set_5C_armor', 'c5_paladin', '5C', '5A'],
    ['v46_set_6C_helm', 'c6_assassin', '6C', '6A'],
  ]) {
    const entry = api.getEndgameCatalogEntryByIdV41(pieceId);
    const baseDef = api.FORMAL_CATALOG_V41.getBaseById(entry.baseId);
    assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry, baseDef, isDiscovered: true, heroClassId: clsId, heroPrimaryMasteryId: priM }), 3.0);
    assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry, baseDef, isDiscovered: true, heroClassId: clsId, heroPrimaryMasteryId: sibM }), 1.5);
    assert.equal(api.computeCatalogSelectionBaseWeightV44({ entry, baseDef, isDiscovered: true, heroClassId: 'c1_elementalist', heroPrimaryMasteryId: '1A' }), 1.0);
  }
}

function verifyRunewordsCrossHostCleanseAndMercAura(api) {
  const pw = api.getRunewordByIdV41('v46_rw_plague_ward');
  assert.deepEqual(api.resolveRunewordActionBaseKindsV46(pw, api.ALL_90_ITEM_BASES_V41), ['S', 'W']);
  assert.deepEqual(api.resolveRunewordHostContextsV46(pw, api.ALL_90_ITEM_BASES_V41), ['S_caster', 'W_weapon']);
  assert.equal(api.matchRunewordV41('wand', ['R15', 'R18', 'R20'])?.runewordId, 'v46_rw_plague_ward');
  assert.equal(api.matchRunewordV41('staff', ['R15', 'R18', 'R20'])?.runewordId, 'v46_rw_plague_ward');
  assert.equal(api.matchRunewordV41('claw', ['R15', 'R18', 'R20'])?.runewordId, 'v46_rw_plague_ward');
  assert.equal(api.matchRunewordV41('dagger', ['R15', 'R18', 'R20']), undefined);

  const codexS = api.queryCodexEntriesV41({ section: 'runeword', actionBaseKind: 'S' }).map((r) => r.entryId);
  const codexW = api.queryCodexEntriesV41({ section: 'runeword', actionBaseKind: 'W' }).map((r) => r.entryId);
  assert.ok(codexS.includes('v46_rw_plague_ward') && codexW.includes('v46_rw_plague_ward'));
  const mkBase = (baseId, socks) => api.createVendorBaseItemV41({ itemUid: `vb_${baseId}_${socks}`, baseId, itemLevel: 82, guaranteedOpenSockets: socks });
  assert.ok(api.findCompatibleRunewordsForBaseV44(mkBase('v41_base_33_shadow_claw_eli', 3)).some((r) => r.runewordId === 'v46_rw_plague_ward'));
  assert.ok(api.findCompatibleRunewordsForBaseV44(mkBase('v41_base_16_wand_eli', 3)).some((r) => r.runewordId === 'v46_rw_plague_ward'));

  const exileCompat = api.ALL_90_ITEM_BASES_V41.filter((b) =>
    b.maxSockets >= 4 && api.findCompatibleRunewordsForBaseV44(mkBase(b.baseId, 4)).some((r) => r.runewordId === 'v46_rw_exile_vow'),
  );
  assert.deepEqual(exileCompat.map((b) => b.baseId), ['v41_base_32_herald_shield_eli']);

  // Independent 125F ICD on Plague Ward 20% on-hit DoT cleanse (separate from universal g_anti_affix)
  let st = { ...api.createEnemyStatusRuntimeStateV46(), stackedModeV46: true, dotStacksV46: [
    { kind: 'poison', sourceEnemyId: 's1', sourceName: '毒蛛', attackerLevel: 80, mountSeq: 1, rawTickDamage: 18, remainingFrames: 100, nextTickInFrames: 5 },
    { kind: 'bleed', sourceEnemyId: 's2', sourceName: '裂兽', attackerLevel: 80, mountSeq: 2, rawTickDamage: 16, remainingFrames: 100, nextTickInFrames: 5 },
  ] };
  const holder = { _v46UniversalCleanseIcdUntilFrame: 999 };
  let rng = api.createRngStreamsV4(20264605);
  let trigFrame = -1;
  for (let f = 10; f <= 400; f += 5) {
    const out = api.resolvePlagueWardOnHitCleanseV46({ state: st, streams: rng, currentFrame: f, chance: 0.20, icdHolder: holder });
    rng = out.streams;
    if (out.cleansed) {
      st = out.state;
      trigFrame = f;
      break;
    }
  }
  assert.ok(trigFrame >= 10, 'Plague Ward 20% cleanse must fire independently of g_anti_affix ICD');
  assert.equal(st.dotStacksV46.length, 1);
  assert.equal(st.dotStacksV46[0].kind, 'poison', 'Armor-bypassing bleed is cleansed first as most dangerous DoT');
  const blocked = api.resolvePlagueWardOnHitCleanseV46({ state: st, streams: rng, currentFrame: trigFrame + 50, chance: 1.0, icdHolder: holder });
  assert.equal(blocked.cleansed, false, '125F independent ICD must block re-trigger before +125F');

  // Exile Vow allyDefenseAuraAuthorized projects maxResBonus onto Merc
  const build5C = makeHeroBuild(api, 'c5_paladin', '5C', 80);
  const exileShield = makeRunewordInstance(api, 'v41_base_32_herald_shield_eli', 'v46_rw_exile_vow', 'rw_exile');
  const snapExile = api.compileLoadoutToBattleWorldV4({
    build: build5C,
    equippedBySlot: { offHand: exileShield },
    mercEquippedBySlot: {},
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(snapExile.v46Stats.allyDefenseAuraAuthorized, true);
  const mercProj = api.projectMercenaryStatsV41({
    mercLevel: 80,
    mercEquippedBySlot: { mercOffHand: exileShield },
    catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(mercProj.allyAuraCount, 1);
  assert.ok(mercProj.maxResCaps[1] >= 79 && mercProj.maxResCaps[2] >= 79);
}

function verifyMiBossEscortAndOnlineOfflineParity(api) {
  for (const [wpId, diff, expectedMi] of [
    ['wp_a3_mephisto', 'nightmare', 'v46_mi_5C_council_censer'],
    ['wp_a4_diablo', 'nightmare', 'v46_mi_2C_oblivion_fetish'],
    ['wp_a5_worldstone', 'hell', 'v46_mi_6C_succubus_talon'],
  ]) {
    const wp = api.getWaypointByIdV42(wpId);
    const wave5 = api.spawnWaypointWaveV42({
      waypointId: wpId,
      difficulty: diff,
      heroLevel: diff === 'hell' ? 85 : 55,
      waveNumber: 5,
      tzUnlocked: false,
      activeTerrorAct: null,
      streams: api.createRngStreamsV4(4605),
    });
    const onlineMiIds = wave5.uiEnemies.map((e) => e.namedMiCatalogId).filter(Boolean);
    assert.ok(onlineMiIds.includes(expectedMi), `${wpId} wave 5 must spawn escort/named target ${expectedMi}`);
    if (wp.boss) assert.ok(wave5.uiEnemies.some((e) => e.isBoss), `${wpId} wave 5 must retain Act Boss`);
    const offlineEligible = api.getEligibleNamedMiIdsForWaypointV42(wpId, diff, wp.levels[diff]);
    assert.ok(offlineEligible.includes(expectedMi), `${wpId} offline eligible MIs must match online ${expectedMi}`);
  }
}

function makeHeroBuild(api, classId, masteryId, level = 80, branchChoice = 'L') {
  const card = api.V4_STATIC_REGISTRY_BUNDLE.validationCards.find(
    (c) => c.kind === 'class_expertise' && c.primaryMasteryId === masteryId,
  );
  const base = api.constructCanonicalBuildForCardV4(card);
  return {
    ...base,
    level,
    branchChoice,
    primaryPoints: { P: 17, Q: 17, T: 11, U: 12 },
    allocatedAttributes: { str: 85, dex: 85, vit: 95, ene: 85 },
  };
}

function verifyLiveMechanicsAndXPerm(api) {
  // 1) Shadow Dancer permStats.dex (+24) enters X_perm while Set pieces never enter X_perm
  const b6C = makeHeroBuild(api, 'c6_assassin', '6C', 80);
  const baseSnap6C = api.compileLoadoutToBattleWorldV4({
    build: b6C, equippedBySlot: {}, relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: api.FORMAL_CATALOG_V41,
  });
  const bootsSD = makeCatalogInstance(api, 'v46_uni_6C_boots_shadow_dancer', 'uni_sd');
  const sdSnap6C = api.compileLoadoutToBattleWorldV4({
    build: b6C, equippedBySlot: { boots: bootsSD }, relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(sdSnap6C.heroWear.finalPermStats.dex - baseSnap6C.heroWear.finalPermStats.dex, 24);

  // 2) Crimson Artery auto-applies poison once per root action on bleeding enemy + 6C 3pc bleedActionAmpImmuneOnFade
  const clawCA = makeCatalogInstance(api, 'v46_uni_6C_claw_crimson_artery', 'uni_ca');
  const clawJS = makeCatalogInstance(api, 'v46_uni_6C_claw_jade_shadow', 'uni_js');
  const s6p1 = makeCatalogInstance(api, 'v46_set_6C_helm', 's6_1');
  const s6p2 = makeCatalogInstance(api, 'v46_set_6C_armor', 's6_2');
  const s6p3 = makeCatalogInstance(api, 'v46_set_6C_gloves', 's6_3');
  const snap6CFull = api.compileLoadoutToBattleWorldV4({
    build: b6C,
    equippedBySlot: { mainHand: clawCA, offHand: clawJS, helm: s6p1, bodyArmor: s6p2, gloves: s6p3, boots: bootsSD },
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: api.FORMAL_CATALOG_V41,
  });
  const w6 = api.createInitialBattleWorldV4({
    build: b6C,
    rng: api.createRngStreamsV4(6605),
    enemies: [{
      id: 'e_6c', x: 1.5, y: 0, life: 500000, maxLife: 500000, isEliteOrBoss: true,
      resistances: [20, 20, 20, 20, 20, 20],
      ailments: [{ instanceId: 'pre_bleed', element: 'phys', unamplifiedBasePerSec: 60, remainingFrames: 200, dotMultiplier: 1 }],
      deathSettled: false,
    }],
  });
  api.applyCompiledLoadoutWithConservationV41(w6, snap6CFull, {});
  for (let i = 0; i < 35; i++) api.stepFrameV4(w6, { emitStageProjection: false });
  assert.ok(w6.enemies[0].ailments.some((a) => a.instanceId.startsWith('crimson_artery_poison_')), 'Crimson Artery must apply poison');
  const defIn6 = api.buildHeroDefenseInputV46({ v41Res: [0, 75, 75, 75, 75, 75], totalDefense: 800 }, 0, w6);
  assert.equal(defIn6.bleedActionAmpImmune, true, 'Nightveil 3pc + active Fade must grant bleedActionAmpImmune');
  verifyLiveMechanics2CAnd5CV46(api);
}

function verifyLiveMechanics2CAnd5CV46(api) {
  // 3) 2C Blackhand dual-brand weave + Homunculus 25% T CD reduction & 2x shield + 3pc Q mana cost -20% & weaken enemy DoT -20%
  const b2C = makeHeroBuild(api, 'c2_necromancer', '2C', 80);
  const snap2C = api.compileLoadoutToBattleWorldV4({
    build: b2C,
    equippedBySlot: {
      mainHand: makeCatalogInstance(api, 'v46_uni_2C_wand_blackhand', 'u_bh'),
      offHand: makeCatalogInstance(api, 'v46_uni_2C_focus_homunculus_curse', 'u_hm'),
      helm: makeCatalogInstance(api, 'v46_set_2C_helm', 's2_1'),
      gloves: makeCatalogInstance(api, 'v46_set_2C_gloves', 's2_2'),
      belt: makeCatalogInstance(api, 'v46_set_2C_belt', 's2_3'),
      ringLeft: makeCatalogInstance(api, 'v46_uni_2C_ring_carrion_hex', 'u_ch'),
    },
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: api.FORMAL_CATALOG_V41,
  });
  const w2 = api.createInitialBattleWorldV4({
    build: b2C,
    rng: api.createRngStreamsV4(2205),
    enemies: [{ id: 'e_2c', x: 2.0, y: 0, life: 500000, maxLife: 500000, isEliteOrBoss: true, resistances: [30, 30, 30, 30, 30, 30], ailments: [], deathSettled: false }],
  });
  api.applyCompiledLoadoutWithConservationV41(w2, snap2C, {});
  const pools2 = api.evaluateSkillPoolsV4(w2.build, w2.hero.softSkills);
  assert.equal(api.resolveNativeSlotManaCostV44(w2, 'Q', { manaCost: 17 }, pools2), 14, '2C 3pc -20% Q mana cost (17 -> 14)');
  assert.equal(api.resolveNativeTSlotBaseCooldownFramesV44(w2, { baseCooldownFrames: 125 }, pools2), 75, '2C ◆10 (100F) * 0.75 = 75F');
  for (let i = 0; i < 30; i++) api.stepFrameV4(w2, { emitStageProjection: false });
  assert.ok((w2.enemies[0].hexBrandsV46?.length ?? 0) >= 2, 'Blackhand wand must weave >= 2 distinct brands in opening');

  // 4) 5C Heaven Choir +18 LF flat per active aura & Seraph Psalm +12% maxMana on T + All-Class Coagulate maxBleedStacksDelta -1
  const b5C = makeHeroBuild(api, 'c5_paladin', '5C', 80, 'R');
  const snap5C = api.compileLoadoutToBattleWorldV4({
    build: b5C,
    equippedBySlot: {
      mainHand: makeCatalogInstance(api, 'v46_uni_5C_scepter_heaven_choir', 'u_hc'),
      offHand: makeCatalogInstance(api, 'v46_uni_5C_shield_herald_aegis', 'u_ha'),
      amulet: makeCatalogInstance(api, 'v46_uni_5C_amulet_seraph_psalm', 'u_sp'),
      belt: makeCatalogInstance(api, 'v46_uni_all_belt_coagulate', 'u_cg'),
      ringLeft: makeCatalogInstance(api, 'v46_uni_all_ring_ember_star', 'u_es'),
    },
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    catalog: api.FORMAL_CATALOG_V41,
  });
  assert.equal(snap5C.v46Stats.maxBleedStacksDelta, -1);
  assert.equal(snap5C.v46Stats.burnArmorMeltMult, 0.50);
  const w5 = api.createInitialBattleWorldV4({
    build: b5C,
    rng: api.createRngStreamsV4(5505),
    enemies: [{ id: 'e_5c', x: 2.0, y: 0, life: 500000, maxLife: 500000, isEliteOrBoss: true, resistances: [30, 30, 30, 30, 30, 30], ailments: [], deathSettled: false }],
  });
  api.applyCompiledLoadoutWithConservationV41(w5, snap5C, {});
  for (let i = 0; i < 45; i++) api.stepFrameV4(w5, { emitStageProjection: false });
  assert.equal(w5.hero.hymnTrinityActiveV46, true);
  assert.equal(api.resolveActiveHolyAuraBonusFlatV46(w5), 54, '3 trinity auras * 18 = +54 LF flat');
}

function verifySmartScoreCalibration(api) {
  const mkSession = (cls, mId, equippedBySlot = {}) => ({
    accountId: 'acc', domain: 'normal', slotId: 's1', rev: 1,
    heroMeta: { heroName: 'Eval', classId: cls, createdAtLogicalSeq: 1 },
    build: makeHeroBuild(api, cls, mId, 80),
    equippedBySlot,
    mercEquippedBySlot: {},
    inventory: [],
    stash: [],
    relicSatchel: { capacity: 9, unlockedCapacity: 9, equippedRelics: [] },
    wallet: { gold: 0, arcaneDust: 0, forgeShards: 0, vaalOrbs: 0, worldstoneEmbers: 0, miasmaEssence: 0, stygianSigil: 0, gems: {}, runes: {}, jewels: [], relics: [] },
    grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
    lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
    runtime: { rng: api.createRngStreamsV4(1), nextItemSequence: 1 },
  });

  const eval2C = api.createEquipmentEvaluatorV41(mkSession('c2_necromancer', '2C'));
  const r2Wand = eval2C(makeCatalogInstance(api, 'v46_uni_2C_wand_blackhand', 'ev_2w'));
  const r2Focus = eval2C(makeCatalogInstance(api, 'v46_uni_2C_focus_homunculus_curse', 'ev_2f'));
  assert.ok(r2Wand.upgrade && r2Wand.damageGainPct > 10, `2C Blackhand dmgGain=${r2Wand.damageGainPct}`);
  assert.ok(r2Focus.upgrade && r2Focus.damageGainPct > 8 && r2Focus.survivalGainPct > 5, `2C Homunculus gain=${r2Focus.gain}`);

  const eval5C = api.createEquipmentEvaluatorV41(mkSession('c5_paladin', '5C'));
  const r5Scep = eval5C(makeCatalogInstance(api, 'v46_uni_5C_scepter_heaven_choir', 'ev_5s'));
  const r5Amu = eval5C(makeCatalogInstance(api, 'v46_uni_5C_amulet_seraph_psalm', 'ev_5a'));
  assert.ok(r5Scep.upgrade && r5Scep.damageGainPct > 15, `5C Heaven Choir dmgGain=${r5Scep.damageGainPct}`);
  assert.ok(r5Amu.upgrade && r5Amu.gain > 8, `5C Seraph Psalm gain=${r5Amu.gain}`);

  const eval6C = api.createEquipmentEvaluatorV41(mkSession('c6_assassin', '6C', { mainHand: api.createVendorBaseItemV41({ itemUid: 'st_6c', baseId: 'v41_base_04_claw_norm', itemLevel: 10 }) }));
  const r6Claw = eval6C(makeCatalogInstance(api, 'v46_uni_6C_claw_crimson_artery', 'ev_6c'));
  const r6Boot = eval6C(makeCatalogInstance(api, 'v46_uni_6C_boots_shadow_dancer', 'ev_6b'));
  const rCoag = eval6C(makeCatalogInstance(api, 'v46_uni_all_belt_coagulate', 'ev_cg'));
  assert.ok(r6Claw.upgrade && r6Claw.damageGainPct > 15, `6C Crimson Artery dmgGain=${r6Claw.damageGainPct}`);
  assert.ok(r6Boot.upgrade && r6Boot.damageGainPct > 8 && r6Boot.survivalGainPct > 3, `6C Shadow Dancer gain=${r6Boot.gain}`);
  assert.ok(rCoag.upgrade && rCoag.survivalGainPct > 10, `All-class Coagulate belt survivalGain=${rCoag.survivalGainPct}`);
}

const api = loadApi();
verifyCatalogCountsAndDropWeights(api);
verifyRunewordsCrossHostCleanseAndMercAura(api);
verifyMiBossEscortAndOnlineOfflineParity(api);
verifyLiveMechanicsAndXPerm(api);
verifySmartScoreCalibration(api);

console.log(
  '[V4.6-M05 Gate PASSED] 187 Grail Catalog (103 Uniques + 21x3=63 Sets + 21 MIs, Same-Budget Parity GREEN) + ' +
  '42 Runewords (`v46_rw_plague_ward` [S,W] Cross-Host & 125F ICD Cleanse, `v46_rw_exile_vow` 4os & Merc Aura) + ' +
  '21 Facets + 28 Relics + Boss-Escort Online/Offline MI Parity + Smart Score Calibration ALL PASSED.',
);
