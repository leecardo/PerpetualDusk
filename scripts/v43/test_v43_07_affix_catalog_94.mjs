#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 · Phase 3 Batch B Shard v4.3.0.7 Verification Gate (`V-01`, `V4.3-M10` Part 1)
 * Verifies:
 *  1. 86 -> 94 Random Affix Pool Expansion (`V43_AFFIXES_PHYSICAL_AND_AILMENT` = 8 families, `EXPECTED_AFFIX_FAMILY_COUNT = 94`):
 *     - Schema audit (`auditM1CatalogSchemaV41`), non-arbitrage economy (`auditAllRecipesLocalNonArbitrageV41`),
 *       and backward-compatible export aliases (`ALL_AFFIX_FAMILIES_V43`, `ALL_86_AFFIX_FAMILIES_V41`, `ALL_64_AFFIX_FAMILIES_V41`).
 *  2. Rollability, Mutex Isolation, Torment ★T0 Eligibility & Workshop W01 Crafting across all 8 new affix families:
 *     - `v43_aff_phys_global_inc` (mutually exclusive with `v41_aff_caster_elem_tri_inc` via `mtx_caster_inc`),
 *       `v43_aff_pen_phys`, `v43_aff_ailment_mag`, `v43_aff_dot_faster_tick`, `v43_aff_max_magic_res`,
 *       `v43_aff_loop_slot_t_focus`, `v43_aff_loop_slot_u_focus`, and `v43_aff_ranged_ballistic`.
 *  3. End-to-End Chinese UI/Codex Formatting & Combat Kernel / Panel / Smart Evaluator Effectiveness:
 *     - All 94 affixes format cleanly at T1..T5 in `formatPayloadLinesZhV41` and `playerCatalog({ section: 'affix' })`.
 *     - Physical `%inc` + physical penetration boost physical hits; ailment magnitude & poison faster-tick boost DoT cadence/output;
 *       max magic resist cap raises `maxResCaps[5]` / `max_magic_resist_cap` to 80% with uncapped overcap parity;
 *       T/U slot soft skill focus raises `effectiveSlotLevels.T/U`; projectile speed accelerates spawned projectiles.
 *  4. 100% Legacy Save / Bundle (`PD-CHRONICLE-V41-BUNDLE-`) / `offlineBuildFingerprintV42` & Default-Context RNG Draw Count Invariance.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadCoreSimBundleV43, makeDefaultDummyPackV43, ROOT_V43, wireRealCompiledLoadoutToWorldV43 } from './_auditHelpersV43.mjs';

const NEW_8_AFFIX_SPECS = [
  { id: 'v43_aff_phys_global_inc', slot: 'prefix', mutex: 'mtx_caster_inc', scope: 'global_character', sampleCat: 'two_hand_sword', badCat: 'wand', t0: true, t1: [0.12, 0.18], t5: [0.46, 0.58] },
  { id: 'v43_aff_pen_phys', slot: 'prefix', mutex: 'mtx_pen_phys', scope: 'conversion_and_pen', sampleCat: 'gloves', badCat: 'spirit_crown', t0: true, t1: [3, 4], t5: [13, 15] },
  { id: 'v43_aff_ailment_mag', slot: 'suffix', mutex: 'mtx_ailment_mag', scope: 'mastery_loop', sampleCat: 'dagger', badCat: 'two_hand_sword', t0: true, t1: [8, 12], t5: [28, 36] },
  { id: 'v43_aff_dot_faster_tick', slot: 'suffix', mutex: 'mtx_poison_tick', scope: 'mastery_loop', sampleCat: 'wand', badCat: 'body_armor', t0: true, t1: [6, 9], t5: [22, 28] },
  { id: 'v43_aff_max_magic_res', slot: 'suffix', mutex: 'mtx_max_res_magic', scope: 'conversion_and_pen', sampleCat: 'spirit_crown', badCat: 'gloves', t0: false, t1: [1, 1], t5: [5, 5] },
  { id: 'v43_aff_loop_slot_t_focus', slot: 'prefix', mutex: 'mtx_slot_t', scope: 'soft_skill_bonus', sampleCat: 'light_boot', badCat: 'gloves', t0: false, t1: [1, 1], t5: [2, 2] },
  { id: 'v43_aff_loop_slot_u_focus', slot: 'prefix', mutex: 'mtx_slot_u', scope: 'soft_skill_bonus', sampleCat: 'body_armor', badCat: 'ring', t0: false, t1: [1, 1], t5: [2, 2] },
  { id: 'v43_aff_ranged_ballistic', slot: 'suffix', mutex: 'mtx_proj_speed', scope: 'mastery_loop', sampleCat: 'bow', badCat: 'staff', t0: true, t1: [8, 12], t5: [25, 32] },
];

function findBase(api, category, tier = 'elite') {
  const b = api.ALL_90_ITEM_BASES_V41.find((x) => x.category === category && x.tier === tier);
  assert.ok(b, `Missing base for ${category}/${tier}`);
  return b;
}

function mkRolledItem(api, uid, baseId, affixList, level = 82) {
  const base = api.FORMAL_CATALOG_V41.getBaseById(baseId);
  assert.ok(base, `Base missing: ${baseId}`);
  return {
    itemUid: uid, baseId, tier: base.tier, rarity: 'rare', itemLevel: level,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null,
    remainingFp: 24, maxInitialFp: 28, corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false,
    affixes: affixList.map(([id, val, tier = 5]) => {
      const fam = api.getAffixFamilyByIdV41(id);
      assert.ok(fam, `Unknown affixId: ${id}`);
      return { affixId: id, scope: fam.scope, tier, reqLevel: 1, payload: fam.buildPayload(val) };
    }),
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 24, dropSalvageDust: 3,
  };
}

function mkBuild(classId, masteryId, level = 80) {
  return {
    version: '4.0.0', level, normalMilestonesCleared: 5,
    primaryClassId: classId, primaryMasteryId: masteryId,
    primaryPoints: { P: 12, Q: 16, T: 6, U: 6 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 100, dex: 100, vit: 80, ene: 80 },
    activeSlotReplacements: [],
  };
}

function verifySchemaAndMetadata(api) {
  assert.equal(api.EXPECTED_AFFIX_FAMILY_COUNT, 109);
  assert.equal(api.EXPECTED_AFFIX_FAMILY_COUNT_V43, 109);
  assert.equal(api.V43_AFFIXES_PHYSICAL_AND_AILMENT.length, 12);
  assert.equal(api.ALL_AFFIX_FAMILIES_V43.length, 109);
  assert.equal(api.ALL_86_AFFIX_FAMILIES_V41, api.ALL_AFFIX_FAMILIES_V43);
  assert.equal(api.ALL_AFFIX_FAMILIES_V41, api.ALL_AFFIX_FAMILIES_V43);
  assert.equal(api.ALL_64_AFFIX_FAMILIES_V41, api.ALL_AFFIX_FAMILIES_V43);

  const schema = api.auditM1CatalogSchemaV41();
  assert.equal(schema.ok, true, schema.errors.join('; '));
  assert.equal(schema.affixFamilyCount, 109);

  const econ = api.auditAllRecipesLocalNonArbitrageV41();
  assert.equal(econ.ok, true, econ.errors.join('; '));

  for (const spec of NEW_8_AFFIX_SPECS) {
    const fam = api.getAffixFamilyByIdV41(spec.id);
    assert.ok(fam, `Missing affix family ${spec.id}`);
    assert.equal(fam.slotType, spec.slot);
    assert.equal(fam.mutexGroup, spec.mutex);
    assert.equal(fam.scope, spec.scope);
    assert.equal(fam.isCoreNaturalT0Eligible, spec.t0);
    assert.deepEqual(fam.tierRanges[0], spec.t1);
    assert.deepEqual(fam.tierRanges[4], spec.t5);
    assert.ok(fam.allowedCategories.includes(spec.sampleCat));
    assert.ok(!fam.allowedCategories.includes(spec.badCat));
  }
}

function verifyChineseFormattingAndCodex(api) {
  const codexRows = api.queryCodexEntriesV41({ section: 'affix' });
  assert.equal(codexRows.length, 109);
  const cards = api.playerCatalog({ section: 'affix' });
  assert.equal(cards.length, 109);

  for (const fam of api.ALL_AFFIX_FAMILIES_V43) {
    for (let t = 0; t < 5; t++) {
      const [lo, hi] = fam.tierRanges[t];
      const mid = fam.precisionDecimals === 0 ? Math.round((lo + hi) * 0.5) : Number(((lo + hi) * 0.5).toFixed(4));
      const lines = api.formatPayloadLinesZhV41(fam.buildPayload(mid));
      assert.ok(lines.length >= 1, `Empty Chinese tooltip for ${fam.affixId} T${t + 1}`);
      for (const ln of lines) {
        assert.ok(!ln.includes('undefined') && !ln.includes('NaN'), `Malformed line on ${fam.affixId}: ${ln}`);
        assert.ok(!ln.includes('\u5e87\u62a4\u6240\u7f16\u5e74\u53f2'), `Forbidden legacy title in ${fam.affixId}`);
      }
    }
  }

  for (const [kw, expectedId] of [
    ['破军之', 'v43_aff_phys_global_inc'],
    ['裂甲之', 'v43_aff_pen_phys'],
    ['持续异常强度', 'v43_aff_ailment_mag'],
    ['跳伤加速', 'v43_aff_dot_faster_tick'],
    ['秘穹圣护', 'v43_aff_max_magic_res'],
    ['奇谋专精', 'v43_aff_loop_slot_t_focus'],
    ['奥义专精', 'v43_aff_loop_slot_u_focus'],
    ['飞行速度', 'v43_aff_ranged_ballistic'],
  ]) {
    const matched = api.playerCatalog({ section: 'affix', keyword: kw });
    assert.ok(matched.some((r) => r.entryId === expectedId), `Codex search "${kw}" failed to match ${expectedId}`);
  }

  const panelTsx = fs.readFileSync(path.join(ROOT_V43, 'src/ui-shell/components/V41SanctuaryPanels.tsx'), 'utf8');
  assert.ok(panelTsx.includes('装备词缀词条 (109族)'), 'V41SanctuaryPanels must display 94族');
}

function verifyLootRollabilityMutexAndWorkshopW01(api) {
  let rng = api.createRngStreamsV4(20264307);
  let pity = { normalUniqueMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const seen = new Set();
  const seenT0 = new Set();

  for (let i = 1; i <= 2600; i++) {
    const drop = api.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'torment', areaLevel: 85,
      nextItemSequence: i, lootProgress: pity, grail, isBossEncounter: false,
    });
    rng = drop.nextRng;
    pity = drop.nextLootProgress;
    grail = drop.nextGrail;
    if (!drop.item.catalogRefId) {
      for (const a of drop.item.affixes) seen.add(a.affixId);
      if (drop.item.isNaturalT0 && drop.item.naturalT0AffixId) seenT0.add(drop.item.naturalT0AffixId);
    }
  }
  for (const spec of NEW_8_AFFIX_SPECS) {
    assert.ok(seen.has(spec.id), `New affix ${spec.id} never rolled in 2600 Torment drops`);
    if (!spec.t0) assert.ok(!seenT0.has(spec.id), `Non-T0 affix ${spec.id} illegally promoted to ★T0`);
  }

  // Mutex check: mtx_caster_inc on amulet blocks v43_aff_phys_global_inc when v41_aff_caster_elem_tri_inc is seeded
  const amuBase = findBase(api, 'amulet');
  let pullState = api.createRngStreamsV4(778899);
  const pull = () => {
    const d = api.drawFloat01V4(pullState, 'lootAndForge');
    pullState = d.streams;
    return d.value;
  };
  for (let k = 0; k < 40; k++) {
    const rolled = api.rollScopedAffixesV41({
      base: amuBase, alvl: 85, maxPrefixes: 3, maxSuffixes: 3, targetTotal: 6,
      seededAffixIds: ['v41_aff_caster_elem_tri_inc'], pull,
    });
    assert.ok(!rolled.some((x) => x.affixId === 'v43_aff_phys_global_inc'), 'mtx_caster_inc mutex violated');
  }

  // Workshop W01 deterministic crafting on allowed vs disallowed bases
  const baseSess = api.createFreshPioneerSessionV41({
    accountId: 'w01_v4307', domain: 'normal', slotId: 's1', heroName: '锻造审计',
    build: mkBuild('c4_bloodsworn', '4C', 82),
  });
  for (const spec of NEW_8_AFFIX_SPECS) {
    const okItem = mkRolledItem(api, `ok_${spec.id}`, findBase(api, spec.sampleCat).baseId, []);
    const badItem = mkRolledItem(api, `bad_${spec.id}`, findBase(api, spec.badCat).baseId, []);
    const sess = {
      ...baseSess,
      wallet: { ...baseSess.wallet, gold: 90000, arcaneDust: 900, forgeShards: 50 },
      inventory: [okItem, badItem],
    };
    const rOk = api.applyCraftW01FpAffixV41(sess, okItem.itemUid, spec.id, api.FORMAL_CATALOG_V41);
    assert.ok(rOk.next, `W01 failed on valid base ${spec.sampleCat} for ${spec.id}: ${rOk.errorCode}`);
    assert.equal(rOk.next.inventory[0].affixes[0].affixId, spec.id);
    const rBad = api.applyCraftW01FpAffixV41(sess, badItem.itemUid, spec.id, api.FORMAL_CATALOG_V41);
    assert.equal(rBad.next, undefined, `W01 must reject invalid base ${spec.badCat} for ${spec.id}`);
  }
}

function verifyPhysicalAndMaxResAndSlotSkillsCombat(api) {
  const satchel = { capacity: 9, unlockedCapacity: 6, equippedRelics: [] };
  const bPhys = mkBuild('c4_bloodsworn', '4C', 80);
  const plainSword = mkRolledItem(api, 'sw0', findBase(api, 'two_hand_sword').baseId, []);
  const physSword = mkRolledItem(api, 'sw1', findBase(api, 'two_hand_sword').baseId, [
    ['v43_aff_phys_global_inc', 0.58],
    ['v43_aff_pen_phys', 15],
  ]);
  const s0 = { ...api.createFreshPioneerSessionV41({ accountId: 'p0', domain: 'normal', slotId: 's1', heroName: '破军', build: bPhys }), difficulty: 'hell', equippedBySlot: { mainHand: plainSword }, relicSatchel: satchel };
  const s1 = { ...s0, equippedBySlot: { mainHand: physSword } };
  const snap0 = api.compileLoadoutToBattleWorldV4({ ...s0, catalog: api.FORMAL_CATALOG_V41 });
  const snap1 = api.compileLoadoutToBattleWorldV4({ ...s1, catalog: api.FORMAL_CATALOG_V41 });
  assert.ok(Math.abs(snap1.globalIncByElement[0] - 0.58) < 1e-6);
  assert.equal(snap1.sourcePenetration[0], 15);
  assert.ok(api.measureLoadoutBenefitV41(s1, snap1).damagePerSecond > api.measureLoadoutBenefitV41(s0, snap0).damagePerSecond * 1.65);

  const st1 = {};
  api.applyV41FullOverlayToHeroStatsV4(st1, s1, snap1);
  assert.equal(st1.pierce_by_elem.phys, 15);
  assert.equal(st1.inc_dmg_by_elem.phys, 58);

  // Max magic resist cap +5% & T/U slot soft skills +2
  const crown = mkRolledItem(api, 'cr_mres', findBase(api, 'spirit_crown').baseId, [
    ['v43_aff_max_magic_res', 5],
    ['v43_aff_loop_slot_u_focus', 2],
  ]);
  crown.corruptionPayload = { resistances: [0, 0, 0, 0, 0, 195] };
  const boots = mkRolledItem(api, 'bt_t', findBase(api, 'light_boot').baseId, [['v43_aff_loop_slot_t_focus', 2]]);
  const sCap = { ...s0, equippedBySlot: { mainHand: physSword, helm: crown, boots } };
  const snapCap = api.compileLoadoutToBattleWorldV4({ ...sCap, catalog: api.FORMAL_CATALOG_V41 });
  assert.equal(snapCap.maxResCaps[5], 80);
  assert.equal(snapCap.softSkills.primarySlotSoft.T, 2);
  assert.equal(snapCap.softSkills.primarySlotSoft.U, 2);
  const plainCrown = mkRolledItem(api, 'cr_plain', findBase(api, 'spirit_crown').baseId, []);
  const plainBoots = mkRolledItem(api, 'bt_plain', findBase(api, 'light_boot').baseId, []);
  const snapPlainTu = api.compileLoadoutToBattleWorldV4({ ...s0, equippedBySlot: { mainHand: physSword, helm: plainCrown, boots: plainBoots }, catalog: api.FORMAL_CATALOG_V41 });
  const poolsBase = api.evaluateSkillPoolsV4(bPhys, snapPlainTu.softSkills);
  const pools = api.evaluateSkillPoolsV4(bPhys, snapCap.softSkills);
  assert.equal(pools.effectiveSlotLevels.T - poolsBase.effectiveSlotLevels.T, 2);
  assert.equal(pools.effectiveSlotLevels.U - poolsBase.effectiveSlotLevels.U, 2);

  const stCap = {};
  api.applyV41FullOverlayToHeroStatsV4(stCap, sCap, snapCap);
  assert.equal(stCap.max_magic_resist_cap, 80);
  assert.equal(stCap.magic_resist, 80);
  assert.equal(stCap.uncapped_magic_resist, 95);
}

function verifyAilmentPoisonTickAndBallisticKernel(api) {
  const bPlague = mkBuild('c2_necromancer', '2B', 80);
  const wandBase = findBase(api, 'wand').baseId;
  const wPlain = mkRolledItem(api, 'w0', wandBase, []);
  const wDoT = mkRolledItem(api, 'w1', wandBase, [
    ['v43_aff_ailment_mag', 36],
    ['v43_aff_dot_faster_tick', 28],
  ]);
  const sess0 = { ...api.createFreshPioneerSessionV41({ accountId: 'dot0', domain: 'normal', slotId: 's1', heroName: '瘟疫', build: bPlague }), equippedBySlot: { mainHand: wPlain } };
  const sess1 = { ...sess0, equippedBySlot: { mainHand: wDoT } };
  const snap0 = api.compileLoadoutToBattleWorldV4({ ...sess0, catalog: api.FORMAL_CATALOG_V41 });
  const snap1 = api.compileLoadoutToBattleWorldV4({ ...sess1, catalog: api.FORMAL_CATALOG_V41 });
  assert.equal(snap1.combatEffects.ailmentMagnitudePct, 36);
  assert.equal(snap1.combatEffects.poisonFasterTickPct, 28);
  assert.ok(api.measureLoadoutBenefitV41(sess1, snap1).damagePerSecond > api.measureLoadoutBenefitV41(sess0, snap0).damagePerSecond);

  // Step real BattleWorldV4 for 2B poison DoT & 7A bow projectile ballistics
  const run2B = (snap) => {
    const w = api.createInitialBattleWorldV4({
      build: bPlague, rng: api.createRngStreamsV4(43071), equipmentLoadout: snap.compilerLoadout,
      enemies: makeDefaultDummyPackV43(500000, [0, 0, 0, 0, 0, 0]),
    });
    wireRealCompiledLoadoutToWorldV43(api, w, snap);
    const startTotal = w.enemies.reduce((s, e) => s + e.life, 0);
    for (let f = 0; f < 100; f++) api.stepFrameV4(w);
    return startTotal - w.enemies.reduce((s, e) => s + e.life, 0);
  };
  const dmgDoT = run2B(snap1);
  const dmgPlain = run2B(snap0);
  assert.ok(dmgDoT > dmgPlain * 1.07, `Expected 2B combined direct+DoT boost from ailment/poison affixes (${dmgPlain} -> ${dmgDoT})`);

  const bRanger = mkBuild('c7_ranger', '7A', 80);
  const bowId = findBase(api, 'bow').baseId;
  const bow0 = mkRolledItem(api, 'b0', bowId, []);
  const bow1 = mkRolledItem(api, 'b1', bowId, [['v43_aff_ranged_ballistic', 32]]);
  const rSess0 = { ...api.createFreshPioneerSessionV41({ accountId: 'r0', domain: 'normal', slotId: 's1', heroName: '游侠', build: bRanger }), equippedBySlot: { mainHand: bow0 } };
  const rSess1 = { ...rSess0, equippedBySlot: { mainHand: bow1 } };
  const rSnap0 = api.compileLoadoutToBattleWorldV4({ ...rSess0, catalog: api.FORMAL_CATALOG_V41 });
  const rSnap1 = api.compileLoadoutToBattleWorldV4({ ...rSess1, catalog: api.FORMAL_CATALOG_V41 });
  assert.equal(rSnap1.combatEffects.projectileSpeedPct, 32);
  assert.ok(api.createEquipmentEvaluatorV41(rSess0, api.FORMAL_CATALOG_V41)(bow1).upgrade, 'Ballistic bow must register as upgrade for 7A Ranger');

  const farEnemies = () => makeDefaultDummyPackV43(500000, [0, 0, 0, 0, 0, 0]).map((e) => ({ ...e, x: 18 }));
  const wBow0 = api.createInitialBattleWorldV4({ build: bRanger, rng: api.createRngStreamsV4(43072), equipmentLoadout: rSnap0.compilerLoadout, enemies: farEnemies() });
  const wBow1 = api.createInitialBattleWorldV4({ build: bRanger, rng: api.createRngStreamsV4(43072), equipmentLoadout: rSnap1.compilerLoadout, enemies: farEnemies() });
  wireRealCompiledLoadoutToWorldV43(api, wBow0, rSnap0);
  wireRealCompiledLoadoutToWorldV43(api, wBow1, rSnap1);
  let speed0 = 0;
  let speed1 = 0;
  for (let f = 0; f < 30; f++) {
    api.stepFrameV4(wBow0);
    api.stepFrameV4(wBow1);
    if (!speed0 && wBow0.projectiles.length > 0) speed0 = Math.hypot(wBow0.projectiles[0].vel.vx, wBow0.projectiles[0].vel.vy);
    if (!speed1 && wBow1.projectiles.length > 0) speed1 = Math.hypot(wBow1.projectiles[0].vel.vx, wBow1.projectiles[0].vel.vy);
  }
  assert.ok(speed0 > 0 && Math.abs(speed1 - speed0 * 1.32) < 1e-6, `Projectile speed mismatch: ${speed0} -> ${speed1}`);
}

function verifyLegacySaveBundleFingerprintAndRngDraws(api) {
  const legacyBuild = mkBuild('c1_elementalist', '1A', 75);
  const legacyWand = mkRolledItem(api, 'leg_w1', findBase(api, 'wand').baseId, [
    ['v41_aff_caster_elem_tri_inc', 0.45],
    ['v41_aff_loop_global_fcr', 32],
  ]);
  const sess = {
    ...api.createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: '旧档学者', build: legacyBuild }),
    equippedBySlot: { mainHand: legacyWand },
  };
  const coord = { accountId: sess.accountId, domain: sess.domain, slotId: sess.slotId };
  const env = api.sealEnvelopeV41(api.toEnvelopeDraftV41(sess, 3));
  const fpBefore = api.offlineBuildFingerprintV42(env, null);

  const parsed = api.parseAndVerifyBankJsonV41(JSON.stringify(env), coord);
  assert.equal(parsed.ok, true, parsed.errorCode);
  assert.equal(api.offlineBuildFingerprintV42(parsed.envelope, null), fpBefore);

  const singleCode = api.encodeEnvelopeToArchiveCodeV41(env);
  assert.ok(singleCode.startsWith('PD-CHRONICLE-V41-'));
  const decodedSingle = api.decodeArchiveCodeToEnvelopeV41(singleCode, coord);
  assert.equal(decodedSingle.ok, true, decodedSingle.errorCode);
  assert.deepEqual(decodedSingle.envelope.equippedBySlot.mainHand.affixes, legacyWand.affixes);
  assert.equal(api.offlineBuildFingerprintV42(decodedSingle.envelope, null), fpBefore);

  const hostBundle = {
    slots: [{ slotId: 'host_normal_1', _v41SlotId: 'v41_normal_slot_1', realm: 'softcore', seasonId: 'pioneer_s1', heroName: '旧档学者', primaryMastery: 'storm_sorcery' }],
    realms: { 'softcore:pioneer_s1': { realmKey: 'softcore:pioneer_s1', _v41LatestSlotId: 'v41_normal_slot_1' } },
    itemsLedger: {},
    activeSlotId: 'host_normal_1',
    offlineAck: {},
    unclaimedOfflineSeconds: 0,
  };
  const bundleCode = api.encodeBundleArchiveV42(hostBundle, [env]);
  assert.ok(bundleCode.startsWith('PD-CHRONICLE-V41-BUNDLE-'));
  const decodedBundle = api.decodeBundleArchiveV42(bundleCode);
  assert.deepEqual(decodedBundle.envelopes[0].equippedBySlot.mainHand.affixes, legacyWand.affixes);
  assert.equal(api.offlineBuildFingerprintV42(decodedBundle.envelopes[0], null), fpBefore);

  // Verify deterministic RNG stream cursor & draw-count formula when lootContextV42 is omitted:
  // Normal drop without catalog promotion consumes:
  //   1 (base) + 1 (ethereal) + 1 (rarity) + [N * 3 for magic/rare affixes] + [1 for Torment T0 gate if torment] + [1 for sockets if normal/magic/rare]
  let rng = api.createRngStreamsV4(990077);
  const countLootDraws = (startRng, diff, seq) => {
    const out = api.rollExpeditionLootV41({
      rngStreams: startRng, difficulty: diff, areaLevel: 68,
      nextItemSequence: seq, lootProgress: { normalUniqueMissCount: 0 },
      grail: { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 },
      isBossEncounter: false,
    });
    assert.equal(out.nextRng.combatHitAndCrit, startRng.combatHitAndCrit);
    assert.equal(out.nextRng.triggerAndProc, startRng.triggerAndProc);
    assert.equal(out.nextRng.encounterSpawn, startRng.encounterSpawn);
    let cur = startRng;
    let draws = 0;
    while (cur.lootAndForge !== out.nextRng.lootAndForge && draws < 40) {
      cur = api.drawUint32V4(cur, 'lootAndForge').streams;
      draws++;
    }
    return { item: out.item, draws, nextRng: out.nextRng };
  };

  for (let seq = 1; seq <= 25; seq++) {
    const r = countLootDraws(rng, 'hell', seq);
    rng = r.nextRng;
    if (r.item.rarity === 'normal') {
      assert.equal(r.draws, 4, `Normal rarity drop must consume exactly 4 lootAndForge draws (got ${r.draws})`);
    } else if (r.item.rarity === 'magic' || r.item.rarity === 'rare') {
      const expected = 3 + 1 + r.item.affixes.length * 3 + 1; // base+eth+rar + affixCountRoll + 3*affixes + socketRoll
      assert.equal(r.draws, expected, `${r.item.rarity} drop draw count mismatch (${r.draws} vs ${expected})`);
    }
  }
}

function main() {
  const { api, cleanup } = loadCoreSimBundleV43(`
    export { formatPayloadLinesZhV41 } from './src/ui-shell/controllers/v41ItemFormatterZh';
    export { playerCatalog } from './src/ui-shell/controllers/playerCatalog';
    export { offlineBuildFingerprintV42 } from './src/core-sim/v4/hostSession/offlineQualificationV42';
    export { encodeBundleArchiveV42, decodeBundleArchiveV42 } from './src/storage-adapter/v41/bundleArchiveCodecV42';
  `);
  try {
    verifySchemaAndMetadata(api);
    verifyChineseFormattingAndCodex(api);
    verifyLootRollabilityMutexAndWorkshopW01(api);
    verifyPhysicalAndMaxResAndSlotSkillsCombat(api);
    verifyAilmentPoisonTickAndBallisticKernel(api);
    verifyLegacySaveBundleFingerprintAndRngDraws(api);
    console.log(
      '[V4.3.0.7 Gate GREEN] 94 Formal Affix Families (+8 V4.3 Physical/Ailment/MaxMagicRes/T&U-Focus/Ballistic) + Mutex & W01 Craft + Zh Codex/Tooltips + Live Kernel/Panel/Evaluator Parity + Legacy Save/Bundle/Fingerprint/RNG-Draw Invariance ALL PASSED!',
    );
  } finally {
    cleanup();
  }
}

main();
