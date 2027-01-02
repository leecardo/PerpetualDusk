#!/usr/bin/env node
/**
 * PerpetualDusk V4.9.2 (M03) · Class-Skill Triad Distribution, Zero-Exception Per-Base W Conservation
 * (Natural Drops vs Workshop W03 Separated), 8-Class + Omitted Matrix, Wand Invariance & >=3,000-Hit Seeded Gate
 * Strictly adheres to check_v4_code_hygiene.mjs (<=500 lines, fn <=90 lines, nesting <=4).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { reportPath } from '../v41/release_version_meta.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const EIGHT_CLASSES = Object.freeze([
  'c1_elementalist', 'c2_necromancer', 'c3_astromancer', 'c4_bloodsworn', 'c5_paladin', 'c6_assassin', 'c7_ranger', 'c8_druid',
]);
const MASTERY_BY_CLASS = Object.freeze({
  c1_elementalist: '1A', c2_necromancer: '2A', c3_astromancer: '3A', c4_bloodsworn: '4A',
  c5_paladin: '5A', c6_assassin: '6A', c7_ranger: '7A', c8_druid: '8A',
});
const DIFFS = Object.freeze(['normal', 'nightmare', 'hell', 'torment']);
const RELAXED_ARMOR_CATS = new Set(['gloves', 'light_boot', 'iron_boot', 'heavy_helm', 'light_shield', 'round_shield', 'tower_shield']);
const CASTER_CLASSES = new Set(['c1_elementalist', 'c2_necromancer', 'c3_astromancer']);
const WILD_CLASSES = new Set(['c7_ranger', 'c8_druid']);
const LEGACY_ALLOWED = Object.freeze({
  v41_aff_soft_martial_triad: new Set([
    'one_hand_sword', 'one_hand_axe', 'scepter', 'claw', 'dagger', 'two_hand_sword', 'two_hand_mace', 'polearm', 'hand_crossbow',
    'light_shield', 'round_shield', 'tower_shield', 'light_boot', 'iron_boot', 'heavy_helm', 'gloves', 'amulet',
  ]),
  v41_aff_soft_wild_duad: new Set([
    'bow', 'heavy_crossbow', 'hand_crossbow', 'javelin', 'throwing_knife', 'throwing_axe',
    'two_hand_mace', 'polearm', 'staff', 'wand', 'spirit_crown', 'quiver', 'amulet',
  ]),
  v41_aff_soft_caster_triad: new Set(['wand', 'staff', 'caster_focus', 'dagger', 'spirit_crown', 'amulet']),
});

async function loadCoreBundle() {
  const bundle = await build({
    stdin: { resolveDir: ROOT, contents: `export * from './src/core-sim/v4/index.ts';` },
    bundle: true, write: false, format: 'esm', platform: 'node',
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
}

function diffSkillMult(diff) {
  return diff === 'normal' ? 0.18 : diff === 'nightmare' ? 0.32 : 0.42;
}

function isLegacyDruidBeastHelm(base, heroClassId) {
  if (!base || base.category !== 'spirit_crown' || (base.implicitPayload?.clawBodyScale ?? 0) <= 0) return false;
  if (WILD_CLASSES.has(heroClassId)) return true;
  if (heroClassId && CASTER_CLASSES.has(heroClassId)) return false;
  return !base.baseId || base.baseId === 'v41_base_25_spirit_crown_norm';
}

function computeLegacyTriadVector(base, diff, heroClassId, alvl) {
  if (alvl < 14) return [0, 0, 0];
  const s = 55 * diffSkillMult(diff);
  const m = LEGACY_ALLOWED.v41_aff_soft_martial_triad.has(base.category) ? s : 0;
  let w = LEGACY_ALLOWED.v41_aff_soft_wild_duad.has(base.category) ? s : 0;
  let c = LEGACY_ALLOWED.v41_aff_soft_caster_triad.has(base.category) ? s : 0;
  if (isLegacyDruidBeastHelm(base, heroClassId)) { w *= 2.2; c = 0; }
  else if (base.category === 'spirit_crown' && CASTER_CLASSES.has(heroClassId)) { w = 0; c *= 1.8; }
  if (base.category === 'wand' && heroClassId !== 'c8_druid') w = 0;
  return [m, w, c];
}

function computeExpectedM03Vector(base, diff, heroClassId, alvl) {
  const leg = computeLegacyTriadVector(base, diff, heroClassId, alvl);
  const legW = leg[0] + leg[1] + leg[2];
  if (alvl < 14) return { vec: [0, 0, 0], conservedW: 0 };
  if (RELAXED_ARMOR_CATS.has(base.category)) return { vec: [0.5 * legW, 0.25 * legW, 0.25 * legW], conservedW: legW };
  if (base.category === 'spirit_crown') {
    const hasClaw = (base.implicitPayload?.clawBodyScale ?? 0) > 0;
    if (hasClaw && WILD_CLASSES.has(heroClassId)) return { vec: [0.25 * legW, 0.5 * legW, 0.25 * legW], conservedW: legW };
    if (CASTER_CLASSES.has(heroClassId)) return { vec: [0.25 * legW, 0.25 * legW, 0.5 * legW], conservedW: legW };
    return { vec: [legW / 3, legW / 3, legW / 3], conservedW: legW };
  }
  if (base.category === 'amulet') return { vec: [legW / 3, legW / 3, legW / 3], conservedW: legW };
  return { vec: leg, conservedW: legW };
}

function effectiveTriadWeight(api, fam, base, diff, heroClassId, alvl) {
  if (!fam.allowedCategories.includes(base.category) || alvl < fam.tierReqLevels[0]) return 0;
  return api.resolveDynamicAffixSpawnWeightV44(fam.affixId, fam.spawnWeight, diff, base, heroClassId);
}

function assertSingleNaturalMatrixCell(api, fams, base, diff, cls, alvl) {
  const actual = fams.map((f) => effectiveTriadWeight(api, f, base, diff, cls, alvl));
  const legacy = computeLegacyTriadVector(base, diff, cls, alvl);
  const exp = computeExpectedM03Vector(base, diff, cls, alvl);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(actual[i] - exp.vec[i]) < 1e-9, `${base.baseId}/${diff}/${cls}/${alvl} idx=${i}: ${actual[i]} !== ${exp.vec[i]}`);
  }
  const actualSum = actual[0] + actual[1] + actual[2];
  const legacySum = legacy[0] + legacy[1] + legacy[2];
  assert.ok(Math.abs(actualSum - legacySum) < 1e-9, `Natural W drift on ${base.baseId}/${diff}/${cls}/${alvl}: ${actualSum} !== ${legacySum}`);
}

function computeLegacyW03AffixWeight(fam, base, ilvl) {
  const effLvl = Math.max(18, ilvl);
  if (fam.tierReqLevels[0] > effLvl) return 0;
  const allowed = fam.affixId in LEGACY_ALLOWED
    ? LEGACY_ALLOWED[fam.affixId].has(base.category)
    : fam.allowedCategories.includes(base.category);
  if (!allowed) return 0;
  if (fam.affixId === 'v41_aff_soft_caster_triad' && isLegacyDruidBeastHelm(base, undefined)) return 0;
  return 1;
}

function assertSingleW03MatrixCell(api, triadSet, base, cls, ilvl) {
  const effLvl = Math.max(18, ilvl);
  let oldTriadW = 0, newTriadW = 0, oldPoolW = 0, newPoolW = 0;
  for (const fam of api.ALL_AFFIX_FAMILIES_V43) {
    const oldW = computeLegacyW03AffixWeight(fam, base, ilvl);
    const newW = fam.allowedCategories.includes(base.category) && fam.tierReqLevels[0] <= effLvl ? api.resolveW03AffixPoolWeightV492(fam.affixId, base, cls) : 0;
    oldPoolW += oldW; newPoolW += newW;
    if (triadSet.has(fam.affixId)) { oldTriadW += oldW; newTriadW += newW; }
    else assert.equal(newW, oldW, `W03 non-triad ${fam.affixId} drifted on ${base.baseId}/${cls}`);
  }
  assert.ok(Math.abs(newTriadW - oldTriadW) < 1e-9, `W03 triad W drift on ${base.baseId}/${cls}/${ilvl}: ${newTriadW} !== ${oldTriadW}`);
  assert.ok(Math.abs(newPoolW - oldPoolW) < 1e-9, `W03 pool W drift on ${base.baseId}/${cls}/${ilvl}: ${newPoolW} !== ${oldPoolW}`);
  if (base.category === 'wand') {
    const mwc = ['v41_aff_soft_martial_triad', 'v41_aff_soft_wild_duad', 'v41_aff_soft_caster_triad'].map((id) => api.resolveW03AffixPoolWeightV492(id, base, cls));
    assert.deepEqual(mwc, [0, 1, 1], `W03 wand must keep legacy [0,1,1] for ${cls}`);
  }
}

function verifyNaturalAndW03Matrices(api) {
  const triadIds = ['v41_aff_soft_martial_triad', 'v41_aff_soft_wild_duad', 'v41_aff_soft_caster_triad'];
  const fams = triadIds.map((id) => api.getAffixFamilyByIdV41(id));
  for (const f of fams) { assert.equal(f.mutexGroup, 'mtx_soft_class_pri'); assert.equal(f.spawnWeight, 55); assert.deepEqual(f.tierReqLevels, [14, 28, 44, 58, 72]); }
  assert.equal(api.areAffixFamiliesMutexConflictingV46(fams[0], fams[1]), true);
  assert.equal(api.areAffixFamiliesMutexConflictingV46(fams[1], fams[2]), true);

  const noClawCrown = { baseId: 'mock_crown_no_claw', category: 'spirit_crown', implicitPayload: {} };
  const emptyIdClawCrown = { baseId: '', category: 'spirit_crown', implicitPayload: { clawBodyScale: 0.12 } };
  assert.equal(api.resolveSpiritCrownSkillTendencyV492(noClawCrown, 'c8_druid'), 'neutral');
  assert.equal(api.resolveSpiritCrownSkillTendencyV492(emptyIdClawCrown, undefined), 'neutral');
  assert.equal(api.resolveSpiritCrownSkillTendencyV492(noClawCrown, 'c1_elementalist'), 'caster');

  const allBases = [...api.ALL_90_ITEM_BASES_V41, noClawCrown, emptyIdClawCrown];
  const classContexts = [...EIGHT_CLASSES, undefined];
  let naturalCells = 0, w03Cells = 0;
  for (const base of allBases) {
    for (const cls of classContexts) {
      for (const diff of DIFFS) {
        for (const alvl of [1, 13, 14, 28, 44, 58, 72, 85]) { assertSingleNaturalMatrixCell(api, fams, base, diff, cls, alvl); naturalCells += 1; }
      }
      for (const ilvl of [18, 45, 85]) { assertSingleW03MatrixCell(api, new Set(triadIds), base, cls, ilvl); w03Cells += 1; }
    }
  }
  verifySpotValuesAndNonTriadIsolation(api, fams, classContexts);
  return { naturalCells, w03Cells, bases: allBases.length, classContexts: classContexts.length };
}

function verifySpotValuesAndNonTriadIsolation(api, fams, classContexts) {
  const normCrown = api.FORMAL_CATALOG_V41.getBaseById('v41_base_25_spirit_crown_norm');
  const excCrown = api.FORMAL_CATALOG_V41.getBaseById('v41_base_25_spirit_crown_exc');
  const eliCrown = api.FORMAL_CATALOG_V41.getBaseById('v41_base_25_spirit_crown_eli');
  const wandEli = api.FORMAL_CATALOG_V41.getBaseById('v41_base_16_wand_eli');
  const gloves = api.FORMAL_CATALOG_V41.getBaseById('v41_base_27_gloves_eli');
  const round6 = (xs) => xs.map((x) => Number(x.toFixed(6)));
  // Natural spirit_crown norm vs exc/eli exact Hell W: norm neutral/omitted=50.82 (16.94x3), exc/eli neutral/omitted=46.2 (15.4x3)
  for (const neutralCls of [undefined, 'c4_bloodsworn', 'c5_paladin', 'c6_assassin']) {
    assert.deepEqual(round6(fams.map((f) => api.resolveDynamicAffixSpawnWeightV44(f.affixId, 55, 'hell', normCrown, neutralCls))), [16.94, 16.94, 16.94]);
    assert.deepEqual(round6(fams.map((f) => api.resolveDynamicAffixSpawnWeightV44(f.affixId, 55, 'hell', excCrown, neutralCls))), [15.4, 15.4, 15.4]);
    assert.deepEqual(round6(fams.map((f) => api.resolveW03AffixPoolWeightV492(f.affixId, normCrown, neutralCls))), round6([1 / 3, 1 / 3, 1 / 3]));
    assert.deepEqual(round6(fams.map((f) => api.resolveW03AffixPoolWeightV492(f.affixId, excCrown, neutralCls))), round6([2 / 3, 2 / 3, 2 / 3]));
  }
  assert.deepEqual(round6(fams.map((f) => api.resolveW03AffixPoolWeightV492(f.affixId, normCrown, 'c8_druid'))), [0.25, 0.5, 0.25]);
  assert.deepEqual(round6(fams.map((f) => api.resolveW03AffixPoolWeightV492(f.affixId, eliCrown, 'c8_druid'))), [0.5, 1, 0.5]);
  assert.deepEqual(round6(fams.map((f) => api.resolveW03AffixPoolWeightV492(f.affixId, normCrown, 'c1_elementalist'))), [0.25, 0.25, 0.5]);
  assert.deepEqual(round6(fams.map((f) => api.resolveW03AffixPoolWeightV492(f.affixId, eliCrown, 'c1_elementalist'))), [0.5, 0.5, 1]);
  // Natural wand keeps non-Druid wild=0, while W03 wand keeps legacy [0, 1, 1] across all classes
  assert.deepEqual(round6(fams.map((f) => api.resolveDynamicAffixSpawnWeightV44(f.affixId, 55, 'hell', wandEli, 'c1_elementalist'))), [0, 0, 23.1]);
  assert.deepEqual(round6(fams.map((f) => api.resolveDynamicAffixSpawnWeightV44(f.affixId, 55, 'hell', wandEli, 'c8_druid'))), [0, 23.1, 23.1]);

  const triadIds = new Set(api.CLASS_SKILL_TRIAD_AFFIX_IDS_V492);
  for (const fam of api.ALL_AFFIX_FAMILIES_V43) {
    if (!triadIds.has(fam.affixId)) assert.equal(api.resolveClassSkillTriadWeightShareV492(fam.affixId, gloves, 'c8_druid'), null);
  }
  for (const clawId of ['v41_aff_body_claw_scale', 'v41_aff_body_claw_flat_phys', 'v41_aff_body_claw_flat_fire']) {
    const fam = api.getAffixFamilyByIdV41(clawId);
    for (const cls of classContexts) {
      assert.equal(api.resolveDynamicAffixSpawnWeightV44(clawId, fam.spawnWeight, 'hell', gloves, cls), fam.spawnWeight);
      const expEli = WILD_CLASSES.has(cls) ? fam.spawnWeight * 2.2 : CASTER_CLASSES.has(cls) ? 0 : fam.spawnWeight;
      assert.equal(api.resolveDynamicAffixSpawnWeightV44(clawId, fam.spawnWeight, 'hell', eliCrown, cls), expEli);
      const expNorm = CASTER_CLASSES.has(cls) ? 0 : fam.spawnWeight * 2.2;
      assert.equal(api.resolveDynamicAffixSpawnWeightV44(clawId, fam.spawnWeight, 'hell', normCrown, cls), expNorm);
    }
  }
}

function mkTestSession(api, classId = 'c4_bloodsworn', seed = 4920399) {
  const base = api.createFreshPioneerSessionV41({
    accountId: 'm03_acc', domain: 'normal', slotId: 'm03_slot', heroName: '词缀审计', seed,
    build: {
      level: 85, normalMilestonesCleared: 5, primaryClassId: classId, primaryMasteryId: MASTERY_BY_CLASS[classId],
      primaryPoints: { P: 12, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 120, dex: 120, vit: 120, ene: 120 }, activeSlotReplacements: [],
    },
  });
  return { ...base, difficulty: 'hell', wallet: { gold: 500000, arcaneDust: 50000, forgeShards: 5000, worldstoneEmbers: 500, runes: { R09: 500, R10: 500, R11: 500 }, gems: { gem_ruby_g4: 500, gem_topaz_g4: 500 }, jewels: [] } };
}

function verifyW01CallChainsAndLegacyCompatibility(api) {
  const sess = mkTestSession(api, 'c1_elementalist', 4920310);
  const triadIds = ['v41_aff_soft_martial_triad', 'v41_aff_soft_wild_duad', 'v41_aff_soft_caster_triad'];
  for (const baseId of ['v41_base_27_gloves_eli', 'v41_base_24_helm_heavy_eli', 'v41_base_22_boot_light_eli', 'v41_base_21_shield_tower_eli', 'v41_base_25_spirit_crown_norm', 'v41_base_29_amulet_eli']) {
    const rawItem = { ...api.createVendorBaseItemV41({ itemUid: `w01_${baseId}`, baseId, itemLevel: 85 }), rarity: 'magic', remainingFp: 30 };
    const withItem = { ...sess, inventory: [rawItem] };
    for (const aid of triadIds) assert.equal(api.evaluateStaticAltarQuoteV44({ session: withItem, craftMode: 'W01', itemUid: rawItem.itemUid, affixId: aid }).ok, true);
    const r1 = api.applyCraftW01FpAffixV41(withItem, rawItem.itemUid, triadIds[2], api.FORMAL_CATALOG_V41);
    assert.equal(r1.next.inventory[0].affixes[0].affixId, triadIds[2]);
    assert.equal(api.applyCraftW01FpAffixV41(r1.next, rawItem.itemUid, triadIds[0], api.FORMAL_CATALOG_V41).errorCode, 'AFFIX_MUTEX_CONFLICT');
  }
  const armorItem = { ...api.createVendorBaseItemV41({ itemUid: 'w01_body', baseId: 'v41_base_26_body_armor_eli', itemLevel: 85 }), rarity: 'magic', remainingFp: 30 };
  for (const aid of triadIds) assert.equal(api.applyCraftW01FpAffixV41({ ...sess, inventory: [armorItem] }, 'w01_body', aid, api.FORMAL_CATALOG_V41).errorCode, 'AFFIX_INCOMPATIBLE_WITH_BASE');

  const emptyGrail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const emptyPity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  assert.equal(api.rollTargetedNamedMiDropsV42({ rngStreams: api.createRngStreamsV4(4920311), difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress: emptyPity, grail: emptyGrail, namedMiCatalogIds: ['v41_mi_6A_nightblade_claw'], baseChance: 1, heroClassId: 'c6_assassin' }).items.length, 1);
  assert.equal(api.resolveGuaranteedRealmRewardsV42({ rngStreams: api.createRngStreamsV4(4920312), classId: 'c1_elementalist', areaLevel: 90, nextItemSequence: 10, uidPrefix: 'm03_rlm', lootProgress: emptyPity, grail: emptyGrail, ownedFacetFamilies: new Set(), lootContextV42: { sourceKind: 'realm', guaranteedRealmReward: { guaranteedNaturalT0: true } } }).bonusItems[0].isNaturalT0, true);

  const casterFam = api.getAffixFamilyByIdV41('v41_aff_soft_caster_triad');
  const legacyGloves = {
    ...api.createVendorBaseItemV41({ itemUid: 'leg_gl', baseId: 'v41_base_27_gloves_eli', itemLevel: 80 }),
    rarity: 'rare', remainingFp: 18,
    affixes: [{ affixId: 'v41_aff_soft_martial_triad', scope: 'soft_skill_bonus', tier: 5, reqLevel: 72, payload: { classPrimarySkills: { c4_bloodsworn: 3, c5_paladin: 3, c6_assassin: 3 } } }],
  };
  const legacyCrown = {
    ...api.createVendorBaseItemV41({ itemUid: 'leg_cr', baseId: 'v41_base_25_spirit_crown_norm', itemLevel: 75 }),
    rarity: 'rare', remainingFp: 18,
    affixes: [{ affixId: casterFam.affixId, scope: 'soft_skill_bonus', tier: 4, reqLevel: 58, payload: casterFam.buildPayload(2) }],
  };
  const draft = api.toEnvelopeDraftV41({ ...sess, equippedBySlot: { gloves: legacyGloves, helm: legacyCrown } }, 2);
  const reloaded = api.sessionFromEnvelopeV41({ ...draft, payloadSha256: api.sha256CanonicalV4(draft) });
  assert.deepEqual(reloaded.equippedBySlot.gloves.affixes, legacyGloves.affixes);
  assert.deepEqual(reloaded.equippedBySlot.helm.affixes, legacyCrown.affixes);
  const compiled = api.compileLoadoutToBattleWorldV4({ ...reloaded, catalog: api.FORMAL_CATALOG_V41 });
  assert.equal(compiled.softSkills.classSkills?.c1_elementalist, 2);
  assert.equal(compiled.softSkills.classSkills?.c4_bloodsworn, 3);
}

function createStatsAccumulator(id, ratioLabel, targetPcts) {
  const byClass = Object.fromEntries(EIGHT_CLASSES.map((c) => [c, 0]));
  const byClassAnySkill = Object.fromEntries(EIGHT_CLASSES.map((c) => [c, 0]));
  return {
    id, ratioLabel, targetPcts, totalGenerated: 0, affixBearingGenerated: 0,
    triadHits: 0, martial: 0, wild: 0, caster: 0, mutexViolations: 0,
    anySkillHits: 0, allPrimaryHits: 0, inheritanceHits: 0, slotSkillHits: 0,
    triadLevels: { 1: 0, 2: 0, 3: 0 }, anySkillMaxLevels: { 1: 0, 2: 0, 3: 0 },
    byClass, byClassAnySkill,
  };
}

function recordItemIntoStats(acc, item) {
  acc.totalGenerated += 1;
  if (item.affixes.length > 0) acc.affixBearingGenerated += 1;
  let itemTriadCount = 0, hasUniversalSkill = false, maxAffSkillLv = 0;
  const benefitted = new Set();
  for (const a of item.affixes) {
    const p = a.payload ?? {};
    if (a.affixId === 'v41_aff_soft_martial_triad') { acc.martial += 1; itemTriadCount += 1; }
    else if (a.affixId === 'v41_aff_soft_wild_duad') { acc.wild += 1; itemTriadCount += 1; }
    else if (a.affixId === 'v41_aff_soft_caster_triad') { acc.caster += 1; itemTriadCount += 1; }
    if ((p.allPrimarySkills ?? 0) > 0) { hasUniversalSkill = true; acc.allPrimaryHits += 1; maxAffSkillLv = Math.max(maxAffSkillLv, p.allPrimarySkills); }
    if ((p.inheritanceSkillBonus ?? 0) > 0) { hasUniversalSkill = true; acc.inheritanceHits += 1; maxAffSkillLv = Math.max(maxAffSkillLv, p.inheritanceSkillBonus); }
    if (p.primarySlotSkills && Object.values(p.primarySlotSkills).some((v) => v > 0)) {
      hasUniversalSkill = true; acc.slotSkillHits += 1; maxAffSkillLv = Math.max(maxAffSkillLv, ...Object.values(p.primarySlotSkills));
    }
    if (p.classPrimarySkills) {
      const lvl = Math.max(...Object.values(p.classPrimarySkills));
      maxAffSkillLv = Math.max(maxAffSkillLv, lvl);
      if (lvl === 1 || lvl === 2 || lvl === 3) acc.triadLevels[lvl] += 1;
      for (const [cid, v] of Object.entries(p.classPrimarySkills)) if (v > 0 && cid in acc.byClass) benefitted.add(cid);
    }
  }
  if (itemTriadCount > 0) acc.triadHits += 1;
  if (itemTriadCount > 1) acc.mutexViolations += 1;
  if (maxAffSkillLv > 0) { acc.anySkillHits += 1; acc.anySkillMaxLevels[Math.min(3, maxAffSkillLv)] += 1; }
  for (const cid of benefitted) acc.byClass[cid] += 1;
  for (const cid of EIGHT_CLASSES) if (hasUniversalSkill || benefitted.has(cid)) acc.byClassAnySkill[cid] += 1;
}

function finalizeAndAssertScenario(acc, enforceRatio = true, minTriadHits = 3000, tolPct = 3.0) {
  assert.equal(acc.mutexViolations, 0, `${acc.id}: mutex violation detected`);
  assert.ok(acc.triadHits >= minTriadHits, `${acc.id}: insufficient sample ${acc.triadHits} < ${minTriadHits}`);
  const pct = (n, d) => Number(((n / Math.max(1, d)) * 100).toFixed(2));
  const triadShares = [pct(acc.martial, acc.triadHits), pct(acc.wild, acc.triadHits), pct(acc.caster, acc.triadHits)];
  if (enforceRatio && acc.targetPcts) {
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(triadShares[i] - acc.targetPcts[i]) <= tolPct, `${acc.id} idx=${i}: ${triadShares[i]}% outside ${acc.targetPcts[i]}% +- ${tolPct}pp`);
    }
  }
  return {
    id: acc.id, ratioLabel: acc.ratioLabel, totalGenerated: acc.totalGenerated, affixBearingGenerated: acc.affixBearingGenerated,
    triadHits: acc.triadHits, triadHitRatePct: pct(acc.triadHits, acc.totalGenerated),
    triadCounts: { martial: acc.martial, wild: acc.wild, caster: acc.caster },
    triadSharePct: { martial: triadShares[0], wild: triadShares[1], caster: triadShares[2] },
    anySkillHits: acc.anySkillHits, anySkillRatePct: pct(acc.anySkillHits, acc.totalGenerated),
    otherSkillBreakdown: { allPrimary: acc.allPrimaryHits, inheritance: acc.inheritanceHits, slotPQTU: acc.slotSkillHits },
    triadLevels: acc.triadLevels,
    triadLevelSharePct: { plus1: pct(acc.triadLevels[1], acc.triadHits), plus2: pct(acc.triadLevels[2], acc.triadHits), plus3: pct(acc.triadLevels[3], acc.triadHits) },
    anySkillMaxLevels: acc.anySkillMaxLevels,
    classBenefitCounts: acc.byClass,
    classBenefitPct: Object.fromEntries(EIGHT_CLASSES.map((c) => [c, pct(acc.byClass[c], acc.totalGenerated)])),
    classAnySkillBenefitPct: Object.fromEntries(EIGHT_CLASSES.map((c) => [c, pct(acc.byClassAnySkill[c], acc.totalGenerated)])),
  };
}

function sampleTargetedDropScenario(api, spec) {
  let rng = api.createRngStreamsV4(spec.seed);
  const pull = () => { const d = api.drawFloat01V4(rng, 'lootAndForge'); rng = d.streams; return d.value; };
  const bases = api.selectEligibleBasesV41('hell', 85).filter(spec.baseFilter);
  assert.ok(bases.length > 0, `No bases for ${spec.id}`);
  const acc = createStatsAccumulator(spec.id, spec.ratioLabel, spec.targetPcts);
  let seq = 0;
  while (acc.triadHits < 3000) {
    seq += 1;
    const base = bases[Math.floor(pull() * bases.length)];
    const u = pull();
    const rarity = api.resolveNonCatalogRarityV41(85, u / (1 + ((1 - u) * 120) / 320));
    recordItemIntoStats(acc, api.instantiateEquipmentDropV41({ difficulty: 'hell', alvl: 85, seq, rarity, base, pull, heroClassId: spec.heroClassId }));
  }
  return finalizeAndAssertScenario(acc, true, 3000, 3.0);
}

function sampleW03WorkshopScenario(api, spec) {
  const baseSess = mkTestSession(api, spec.sessionClassId ?? 'c4_bloodsworn', spec.seed);
  const sess = spec.omitClass ? { ...baseSess, build: { ...baseSess.build, primaryClassId: undefined } } : baseSess;
  const srcItem = { ...api.createVendorBaseItemV41({ itemUid: 'w03_src', baseId: spec.baseId, itemLevel: 85 }), rarity: 'magic', remainingFp: 30, sockets: [] };
  let rng = sess.runtime.rng;
  const acc = createStatsAccumulator(spec.id, spec.ratioLabel, spec.targetPcts);
  while (acc.triadHits < 3000) {
    const res = api.applyCraftW03OrangeV41({ ...sess, runtime: { ...sess.runtime, rng }, inventory: [srcItem] }, 'w03_src', 'ruby', api.FORMAL_CATALOG_V41);
    assert.ok(res.next, `W03 failed in ${spec.id}: ${res.errorCode}`);
    rng = res.next.runtime.rng;
    recordItemIntoStats(acc, res.next.inventory[0]);
  }
  assert.equal(acc.triadLevels[1], 0, `${spec.id}: W03 Master Pool at ilvl=85 must roll 0% +1 skill`);
  return finalizeAndAssertScenario(acc, true, 3000, 3.0);
}

function legacyHellWeight85(api, fam, base, heroClassId) {
  if (fam.affixId in LEGACY_ALLOWED) {
    const [m, w, c] = computeLegacyTriadVector(base, 'hell', heroClassId, 85);
    return fam.affixId === 'v41_aff_soft_martial_triad' ? m : fam.affixId === 'v41_aff_soft_wild_duad' ? w : c;
  }
  if (!fam.allowedCategories.includes(base.category) || fam.tierReqLevels[0] > 85) return 0;
  return api.resolveDynamicAffixSpawnWeightV44(fam.affixId, fam.spawnWeight, 'hell', base, heroClassId);
}

function pickLegacyHellCandidate(api, chosen, pref, suff, cap, base, heroClassId, sample01) {
  const cands = api.ALL_64_AFFIX_FAMILIES_V41.filter((a) =>
    (a.slotType === 'prefix' ? pref : suff) < cap &&
    !chosen.some((ex) => api.areAffixFamiliesMutexConflictingV46(ex, a)) &&
    legacyHellWeight85(api, a, base, heroClassId) > 0,
  );
  const totalW = cands.reduce((s, a) => s + legacyHellWeight85(api, a, base, heroClassId), 0);
  if (totalW <= 0) return null;
  let cur = sample01 * totalW;
  for (const a of cands) { cur -= legacyHellWeight85(api, a, base, heroClassId); if (cur <= 0) return a; }
  return cands[cands.length - 1] ?? null;
}

function rollLegacyPreM03NonCatalogItem(api, base, rarity, heroClassId, isBoss, pull) {
  if (rarity === 'normal') return { affixes: [] };
  const cap = rarity === 'rare' ? 2 : 1;
  const target = rarity === 'rare' ? (pull() < 0.24 ? 4 : 3) : 1 + Math.floor(pull() * 2);
  const chosen = [], affixes = [];
  let pref = 0, suff = 0;
  while (affixes.length < target) {
    const fam = pickLegacyHellCandidate(api, chosen, pref, suff, cap, base, heroClassId, pull());
    if (!fam) break;
    const maxT = [5, 4, 3, 2, 1].find((t) => fam.tierReqLevels[t - 1] <= 85) ?? 1;
    const tier = api.rollWeightedAffixTierV43(maxT, pull(), isBoss);
    const [lo, hi] = fam.tierRanges[tier - 1];
    chosen.push(fam);
    if (fam.slotType === 'prefix') pref += 1; else suff += 1;
    affixes.push({ affixId: fam.affixId, tier, payload: fam.buildPayload(api.quantizeAffixScalarV41(lo + pull() * (hi - lo), fam)) });
  }
  return { affixes };
}

function sampleFullNaturalPoolWithLegacyBaseline(api, seed) {
  let rng = api.createRngStreamsV4(seed), legRng = api.createRngStreamsV4(seed ^ 0x55aa);
  const legPull = () => { const d = api.drawFloat01V4(legRng, 'lootAndForge'); legRng = d.streams; return d.value; };
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const postAcc = createStatsAccumulator('full_drop_9ctx_m03', 'all_slots_natural_m03', null);
  const preAcc = createStatsAccumulator('full_drop_9ctx_legacy_pre_m03', 'all_slots_natural_legacy', null);
  const fixedDropAcc = createStatsAccumulator('full_drop_9ctx_fixed_catalog', 'catalog_drops', null);
  const classCycle = [...EIGHT_CLASSES, undefined];
  let seq = 0;
  while (postAcc.triadHits < 3000) {
    seq += 1;
    const cls = classCycle[seq % classCycle.length], isBoss = seq % 5 === 0;
    const out = api.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'hell', areaLevel: 85, nextItemSequence: seq,
      lootProgress: pity, grail, magicFind: 120, isBossEncounter: isBoss,
      heroClassId: cls, heroPrimaryMasteryId: cls ? MASTERY_BY_CLASS[cls] : undefined,
    });
    rng = out.nextRng; pity = out.nextLootProgress; grail = out.nextGrail;
    if (out.item.catalogRefId) recordItemIntoStats(fixedDropAcc, out.item);
    else {
      recordItemIntoStats(postAcc, out.item);
      recordItemIntoStats(preAcc, rollLegacyPreM03NonCatalogItem(api, api.getFormalBaseByIdV41(out.item.baseId), out.item.rarity, cls, isBoss, legPull));
    }
  }
  const post = finalizeAndAssertScenario(postAcc, false, 3000, 3.0);
  const pre = finalizeAndAssertScenario(preAcc, false, 2500, 100);
  const fixedDrops = finalizeAndAssertScenario(fixedDropAcc, false, 1, 100);
  for (const cid of EIGHT_CLASSES) assert.ok(post.classBenefitCounts[cid] >= 400, `M03 class ${cid} starved`);
  assert.ok(Math.abs(post.triadHitRatePct - pre.triadHitRatePct) <= 0.25, `Triad total drift: post=${post.triadHitRatePct}% vs pre=${pre.triadHitRatePct}%`);
  assert.ok(Math.abs(post.anySkillRatePct - pre.anySkillRatePct) <= 0.35, `Any-skill total drift: post=${post.anySkillRatePct}% vs pre=${pre.anySkillRatePct}%`);
  const skew = (s) => Math.max(...Object.values(s.classBenefitCounts)) / Math.max(1, Math.min(...Object.values(s.classBenefitCounts)));
  assert.ok(skew(post) < skew(pre), `Expected M03 class skew ${skew(post).toFixed(2)} < pre-M03 ${skew(pre).toFixed(2)}`);
  return { postM03Random: post, preM03LegacyRandom: pre, naturalFixedCatalogDrops: fixedDrops };
}

function summarizeFixedCatalog187(api) {
  let rng = api.createRngStreamsV4(4920388);
  const pull = () => { const d = api.drawFloat01V4(rng, 'lootAndForge'); rng = d.streams; return d.value; };
  const acc = createStatsAccumulator('fixed_catalog_187', 'fixed_catalog', null);
  for (let i = 0; i < api.ALL_144_ENDGAME_CATALOG_ITEMS_V41.length; i++) {
    const entry = api.ALL_144_ENDGAME_CATALOG_ITEMS_V41[i];
    const item = api.instantiateEquipmentDropV41({ difficulty: 'hell', alvl: 85, seq: i + 1, rarity: entry.rarity, base: api.getFormalBaseByIdV41(entry.baseId), catalogEntry: entry, pull });
    for (const fid of entry.fixedAffixIds) assert.ok(item.affixes.some((a) => a.affixId === fid), `Catalog ${entry.catalogId} missing ${fid}`);
    recordItemIntoStats(acc, item);
  }
  return finalizeAndAssertScenario(acc, false, 1, 100);
}

const api = await loadCoreBundle();
const matrixMeta = verifyNaturalAndW03Matrices(api);
verifyW01CallChainsAndLegacyCompatibility(api);

const THIRD = [100 / 3, 100 / 3, 100 / 3];
const naturalSlotScenarios = [
  { id: 'drop_gloves', seed: 4920301, ratioLabel: '2:1:1', targetPcts: [50, 25, 25], baseFilter: (b) => b.category === 'gloves' },
  { id: 'drop_heavy_helm', seed: 4920302, ratioLabel: '2:1:1', targetPcts: [50, 25, 25], baseFilter: (b) => b.category === 'heavy_helm' },
  { id: 'drop_boots', seed: 4920303, ratioLabel: '2:1:1', targetPcts: [50, 25, 25], baseFilter: (b) => b.category === 'light_boot' || b.category === 'iron_boot' },
  { id: 'drop_shields', seed: 4920304, ratioLabel: '2:1:1', targetPcts: [50, 25, 25], baseFilter: (b) => b.category.endsWith('_shield') },
  { id: 'drop_crown_norm_omitted', seed: 4920305, ratioLabel: '1:1:1', targetPcts: THIRD, baseFilter: (b) => b.baseId === 'v41_base_25_spirit_crown_norm', heroClassId: undefined },
  { id: 'drop_crown_adv_martial', seed: 4920306, ratioLabel: '1:1:1', targetPcts: THIRD, baseFilter: (b) => b.category === 'spirit_crown' && b.tier !== 'normal', heroClassId: 'c4_bloodsworn' },
  { id: 'drop_crown_wild_druid', seed: 4920307, ratioLabel: '1:2:1', targetPcts: [25, 50, 25], baseFilter: (b) => b.category === 'spirit_crown', heroClassId: 'c8_druid' },
  { id: 'drop_crown_caster_elem', seed: 4920308, ratioLabel: '1:1:2', targetPcts: [25, 25, 50], baseFilter: (b) => b.category === 'spirit_crown', heroClassId: 'c1_elementalist' },
  { id: 'drop_amulet', seed: 4920309, ratioLabel: '1:1:1', targetPcts: THIRD, baseFilter: (b) => b.category === 'amulet' },
].map((s) => sampleTargetedDropScenario(api, s));

const workshopW03Scenarios = [
  { id: 'w03_gloves', seed: 4920321, baseId: 'v41_base_27_gloves_eli', ratioLabel: '2:1:1', targetPcts: [50, 25, 25], sessionClassId: 'c4_bloodsworn' },
  { id: 'w03_crown_norm_omitted', seed: 4920322, baseId: 'v41_base_25_spirit_crown_norm', ratioLabel: '1:1:1', targetPcts: THIRD, omitClass: true },
  { id: 'w03_crown_exc_martial', seed: 4920326, baseId: 'v41_base_25_spirit_crown_exc', ratioLabel: '1:1:1', targetPcts: THIRD, sessionClassId: 'c4_bloodsworn' },
  { id: 'w03_crown_eli_wild', seed: 4920323, baseId: 'v41_base_25_spirit_crown_eli', ratioLabel: '1:2:1', targetPcts: [25, 50, 25], sessionClassId: 'c8_druid' },
  { id: 'w03_crown_eli_caster', seed: 4920324, baseId: 'v41_base_25_spirit_crown_eli', ratioLabel: '1:1:2', targetPcts: [25, 25, 50], sessionClassId: 'c1_elementalist' },
  { id: 'w03_amulet', seed: 4920325, baseId: 'v41_base_29_amulet_eli', ratioLabel: '1:1:1', targetPcts: THIRD, sessionClassId: 'c1_elementalist' },
  { id: 'w03_wand_non_druid_elem', seed: 4920327, baseId: 'v41_base_16_wand_eli', ratioLabel: '0:1:1', targetPcts: [0, 50, 50], sessionClassId: 'c1_elementalist' },
].map((s) => sampleW03WorkshopScenario(api, s));
// W03 normal crown conserves legacy W=1 (~5.5%), whereas exc/eli crown conserves legacy W=2 (~10.4%):
assert.ok(workshopW03Scenarios[2].triadHitRatePct > workshopW03Scenarios[1].triadHitRatePct * 1.6, 'W03 norm crown W=1 must not double to exc W=2');
assert.equal(workshopW03Scenarios[6].triadCounts.martial, 0, 'W03 wand must roll 0 martial triad');

const fullNaturalComparison = sampleFullNaturalPoolWithLegacyBaseline(api, 4920331);
const fixedCatalogSummary = summarizeFixedCatalog187(api);
const reportPayload = { matrixMeta, naturalSlotScenarios, fullNaturalComparison, workshopW03Scenarios, fixedCatalogSummary };
if (process.env.PD_NO_TRACKED_REPORT_WRITE !== '1') {
  fs.writeFileSync(reportPath('V492_M03_SKILL_AFFIX_DISTRIBUTION.json', ROOT), `${JSON.stringify(reportPayload, null, 2)}\n`);
}
for (const r of [...naturalSlotScenarios, ...workshopW03Scenarios, fullNaturalComparison.preM03LegacyRandom, fullNaturalComparison.postM03Random]) {
  console.log(`[M03 ${r.id}] gen=${r.totalGenerated} triad=${r.triadHits}(${r.triadHitRatePct}%) M/W/C=${r.triadSharePct.martial}/${r.triadSharePct.wild}/${r.triadSharePct.caster}% anySkill=${r.anySkillRatePct}% lv1/2/3=${r.triadLevelSharePct.plus1}/${r.triadLevelSharePct.plus2}/${r.triadLevelSharePct.plus3}%`);
}
console.log(`[PASS] test_v49_09_v492_m03_skill_affix_distribution (natural=${matrixMeta.naturalCells}, w03=${matrixMeta.w03Cells}, 17 >=3k seeded scenarios)`);
