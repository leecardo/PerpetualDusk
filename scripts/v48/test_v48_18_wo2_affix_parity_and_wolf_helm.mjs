#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · WO-2 Regression Gate: Symmetric 55/55/55 Class-Skill Triads & Druid Beast-Helm Isolation
 */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../..', import.meta.url)),
    contents: `export * from './src/core-sim/index.ts';
      export {
        isDruidBeastHelmBaseV48, DRUID_PELT_AFFINITY_MULT_V48, CASTER_CROWN_AFFINITY_MULT_V48,
        resolveDynamicAffixSpawnWeightV44, resolveSpiritCrownSkillTendencyV492,
      } from './src/core-sim/v4/itemization/lootBalancePolicyV44.ts';
      export { applyStashOrCombatIntentV41 } from './src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts';`,
  },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const api = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const caster = api.getAffixFamilyByIdV41('v41_aff_soft_caster_triad');
const martial = api.getAffixFamilyByIdV41('v41_aff_soft_martial_triad');
const wild = api.getAffixFamilyByIdV41('v41_aff_soft_wild_duad');
assert.equal(caster.spawnWeight, 55);
assert.equal(martial.spawnWeight, 55);
assert.equal(wild.spawnWeight, 55);

let rng = api.createRngStreamsV4(4818001);
const pull = () => {
  const d = api.drawFloat01V4(rng, 'lootAndForge');
  rng = d.streams;
  return d.value;
};

// 1. 10,000 Monte Carlo rolls on shared jewelry (amulet): symmetric 3-triad parity
const amuletBase = api.FORMAL_CATALOG_V41.getBaseById('v41_base_29_amulet_eli');
const amuCounts = { caster: 0, martial: 0, wild: 0 };
for (let i = 0; i < 10000; i++) {
  const affs = api.rollScopedAffixesV41({
    base: amuletBase, alvl: 82, maxPrefixes: 2, maxSuffixes: 2, targetTotal: 4, difficulty: 'hell', pull,
  });
  for (const a of affs) {
    if (a.affixId === caster.affixId) amuCounts.caster++;
    if (a.affixId === martial.affixId) amuCounts.martial++;
    if (a.affixId === wild.affixId) amuCounts.wild++;
  }
}
const amuVals = Object.values(amuCounts);
assert.ok(amuVals.every(n => n >= 150 && n <= 280), `Expected 1.5–2.8% per triad on Hell amulets: ${JSON.stringify(amuCounts)}`);
assert.ok(Math.max(...amuVals) / Math.min(...amuVals) <= 1.18, `Amulet triad skew > 1.18: ${JSON.stringify(amuCounts)}`);

// 2. 10,000 Monte Carlo rolls across spirit_crown bases:
// Old V4.8 WO-2 vs New V4.9.2 M03 contrast:
// - Non-skill claw_body_special stays 100% isolated (Druid 2.2x with d.claw >= 3500; Caster 0 with e.claw === 0).
// - Druid/Wild spirit_crown conserves total skill W = 55 * 0.42 * 2.2 = 50.82:
//   Old V4.8 = (0 / 50.82 / 0, caster=0); New M03 = 1:2:1 (12.705 / 25.41 / 12.705).
// - Caster spirit_crown conserves total skill W = 55 * 0.42 * 1.8 = 41.58:
//   Old V4.8 = (0 / 0 / 41.58, wild=0); New M03 = 1:1:2 (10.395 / 10.395 / 20.79).
const helmBases = ['v41_base_25_spirit_crown_norm', 'v41_base_25_spirit_crown_exc', 'v41_base_25_spirit_crown_eli']
  .map((id) => api.FORMAL_CATALOG_V41.getBaseById(id));
function sample(base, heroClassId) {
  const hits = { martial: 0, wild: 0, caster: 0, claw: 0, primary: 0 };
  for (let i = 0; i < 10000; i++) {
    const affs = api.rollScopedAffixesV41({
      base, heroClassId, alvl: 82, maxPrefixes: 2, maxSuffixes: 2, targetTotal: 4, difficulty: 'hell', pull,
    });
    for (const a of affs) {
      if (a.affixId === martial.affixId) hits.martial++;
      if (a.affixId === caster.affixId) hits.caster++;
      if (a.affixId === wild.affixId) hits.wild++;
      if (a.scope === 'claw_body_special') hits.claw++;
      if (a.affixId === 'v41_aff_soft_all_primary') hits.primary++;
    }
  }
  return hits;
}
assert.equal(api.DRUID_PELT_AFFINITY_MULT_V48, 2.2);
assert.equal(api.CASTER_CROWN_AFFINITY_MULT_V48, 1.8);
for (const base of helmBases) {
  assert.equal(api.isDruidBeastHelmBaseV48(base, 'c8_druid'), true);
  assert.equal(api.resolveSpiritCrownSkillTendencyV492(base, 'c8_druid'), 'wild');
  const dW = [martial, wild, caster].map((f) => api.resolveDynamicAffixSpawnWeightV44(f.affixId, f.spawnWeight, 'hell', base, 'c8_druid'));
  const legacyDruidW = 55 * 0.42 * api.DRUID_PELT_AFFINITY_MULT_V48;
  assert.ok(Math.abs(dW[0] + dW[1] + dW[2] - legacyDruidW) < 1e-9, `Druid W mismatch: ${JSON.stringify(dW)}`);
  const d = sample(base, 'c8_druid');
  const dTot = d.martial + d.wild + d.caster;
  assert.ok(d.claw >= 3500 && dTot > d.primary * 2, JSON.stringify(d));
  assert.ok(
    Math.abs(d.wild / dTot - 0.5) <= 0.05 && Math.abs(d.martial / dTot - 0.25) <= 0.05 && Math.abs(d.caster / dTot - 0.25) <= 0.05,
    `Druid spirit_crown expected 1:2:1 (25%/50%/25%): ${JSON.stringify(d)}`,
  );

  assert.equal(api.isDruidBeastHelmBaseV48(base, 'c1_elementalist'), false);
  assert.equal(api.resolveSpiritCrownSkillTendencyV492(base, 'c1_elementalist'), 'caster');
  const eW = [martial, wild, caster].map((f) => api.resolveDynamicAffixSpawnWeightV44(f.affixId, f.spawnWeight, 'hell', base, 'c1_elementalist'));
  const legacyCasterW = 55 * 0.42 * api.CASTER_CROWN_AFFINITY_MULT_V48;
  assert.ok(Math.abs(eW[0] + eW[1] + eW[2] - legacyCasterW) < 1e-9, `Caster W mismatch: ${JSON.stringify(eW)}`);
  const e = sample(base, 'c1_elementalist');
  const eTot = e.martial + e.wild + e.caster;
  assert.equal(e.claw, 0, 'Caster spirit_crown must still roll 0 claw_body_special non-skill affixes');
  assert.ok(eTot > e.primary * 1.8, JSON.stringify(e));
  assert.ok(
    Math.abs(e.caster / eTot - 0.5) <= 0.05 && Math.abs(e.martial / eTot - 0.25) <= 0.05 && Math.abs(e.wild / eTot - 0.25) <= 0.05,
    `Caster spirit_crown expected 1:1:2 (25%/25%/50%): ${JSON.stringify(e)}`,
  );
}
const wand = api.FORMAL_CATALOG_V41.getBaseById('v41_base_16_wand_eli');
assert.equal(sample(wand, 'c1_elementalist').wild, 0);

// 3. 100% backward save compatibility for pre-existing saved spirit_crown with caster triad
const initSess = api.createFreshPioneerSessionV41({
  accountId: 'wo2', domain: 'normal', slotId: 'wo2_legacy', heroName: '遗产兼容', seed: 48,
  build: {
    level: 70, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: 12, Q: 12, T: 4, U: 4 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 40, dex: 40, vit: 80, ene: 60 }, activeSlotReplacements: [],
  },
});
const legacyCrown = {
  ...api.createVendorBaseItemV41({ itemUid: 'legacy_cr', baseId: 'v41_base_25_spirit_crown_eli', itemLevel: 75 }),
  rarity: 'rare',
  affixes: [{ affixId: 'v41_aff_soft_caster_triad', scope: 'soft_skill_bonus', tier: 4, reqLevel: 58, payload: caster.buildPayload(2) }],
};
const snap = api.compileLoadoutToBattleWorldV4({
  ...initSess, equippedBySlot: { ...initSess.equippedBySlot, helm: legacyCrown }, catalog: api.FORMAL_CATALOG_V41,
});
assert.equal(snap.softSkills.classSkills?.c1_elementalist, 2, 'Legacy saved spirit_crown caster triad must stay 100% active');

const ctx = api.createInventoryL1ContextV44(initSess, snap);
const skill = (payload, tier = 1) => ({ ...legacyCrown.affixes[0], tier, reqLevel: 1, payload });
const blue = { ...legacyCrown, rarity: 'magic', baseId: 'v41_base_29_amulet_norm', sockets: [] };
const plusOne = skill(caster.buildPayload(1));
for (const [affixes, keep] of [
  [[plusOne], false], [[skill(martial.buildPayload(1))], false],
  [[skill({ primarySlotSkills: { P: 1 } })], false], [[skill({ inheritanceSkillBonus: 1 })], false],
  [[plusOne, skill({ flatMaxLife: 25 }, 3)], false],
  [[plusOne, skill({ inheritanceSkillBonus: 1 }, 1)], true],
  [[skill({ globalFcrPct: 0.1 }, 4), plusOne], true], [[skill({ allPrimarySkills: 1 })], true],
  [[skill(martial.buildPayload(2))], true], [[skill({ primarySlotSkills: { U: 2 } })], true],
  [[skill({ inheritanceSkillBonus: 2 })], true],
]) {
  const item = { ...blue, affixes };
  assert.equal(api.isSalvageProtectedV41(item), keep);
  assert.equal(api.evaluatePostRunLootTriageV44([item], ctx).safeSalvageCandidates.length, keep ? 0 : 1);
}
const fcrOnlyBlue = { ...blue, itemUid: 'fcr_only', affixes: [skill({ globalFcrPct: 10 }, 3)] };
const fcrPlusOneBlue = { ...blue, itemUid: 'fcr_plus1', affixes: [plusOne, skill({ globalFcrPct: 10 }, 3)] };
assert.equal(api.isSalvageProtectedV41(fcrPlusOneBlue), false);
assert.equal(api.evaluatePostRunLootTriageV44([fcrOnlyBlue], ctx).worthCompareUids.length, 1);
assert.equal(api.evaluatePostRunLootTriageV44([fcrPlusOneBlue], ctx).worthCompareUids.length, 1);
for (const override of [
  { locked: true }, { sockets: [{ kind: 'gem' }] }, { sockets: Array(4).fill({ kind: 'empty' }) }, { rarity: 'rare' },
  { rarity: 'rare', affixes: [skill({ primarySlotSkills: { Q: 1 } })] },
  { rarity: 'rare', affixes: [skill({ inheritanceSkillBonus: 1 })] },
]) {
  assert.ok(api.isSalvageProtectedV41({ ...blue, affixes: [plusOne], ...override }));
}

const mkFiller = (i) => ({ ...legacyCrown, itemUid: `fill_${i}`, locked: true });
const stash499 = Array.from({ length: api.STASH_CAPACITY_V41 - 1 }, (_, i) => mkFiller(i));
const bag48 = Array.from({ length: api.BAG_CAPACITY_V41 }, (_, i) => mkFiller(600 + i));
const miId = api.ALL_144_ENDGAME_CATALOG_ITEMS_V41.find((c) => c.rarity === 'monster_infrequent').catalogId;
const multiDropIntent = {
  kind: 'settle_wave_loot_v41', expectedRev: initSess.rev, claimId: initSess.claimWatermark + 1,
  areaLevel: 85, rollEquipmentDrop: true, rollMaterialDrop: false, goldGain: 100,
  lootFilter: { autoStashValuableBases: true },
  lootContextV42: { sourceKind: 'waypoint', namedMiCatalogIds: [miId], miDropMult: 50, specialtyBias: { namedMiBaseChance: 1 } },
};
const overflowBossRes = api.applyStashOrCombatIntentV41({ ...initSess, difficulty: 'hell', inventory: bag48, stash: stash499 }, multiDropIntent, 100);
assert.ok(overflowBossRes.next, '499/500 stash + 48/48 bag multi-drop wave must not fail with STASH_CAPACITY_FULL');
assert.equal(overflowBossRes.next.stash.length, api.STASH_CAPACITY_V41);
assert.equal(overflowBossRes.next.stash.some((it) => it.rarity === 'monster_infrequent'), true, 'Named MI extra drop must claim the 500th stash slot');
const bagFallbackRes = api.applyStashOrCombatIntentV41({ ...initSess, difficulty: 'hell', inventory: [mkFiller(900)], stash: stash499 }, multiDropIntent, 100);
assert.ok(bagFallbackRes.next && bagFallbackRes.next.stash.length + bagFallbackRes.next.inventory.length === api.STASH_CAPACITY_V41 + 2);
console.log('[PASS] test_v48_18 10k amulet 55/55/55 parity, 10k wolf-helm, blue/rare protection & 499/500 multi-drop parity');
