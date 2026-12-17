import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rangerBuild, makeEquipment, spriteStub } from './equipmentFixFixtures.mjs';

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/core-sim/v4/index.ts';
      export { buildDualMasteryAllocationPlan } from './src/core-sim/formulas/buildSynergyEngine.ts';
      export { describeHeroEquipBlockReasonZhV41, renderEquippedComparisonHtmlV41 } from './src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  define: { __APP_RELEASE_VERSION__: '"test"' },
  plugins: [spriteStub],
});
const mod = { exports: {} };
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, () => ({}));
const m = mod.exports;

// 1. 2H weapon + tower shield smartSwap diagnostics & rules
const mkSess = (overrides = {}, buildOverrides = {}) => {
  const build = {
    ...rangerBuild,
    level: 28,
    primaryPoints: { P: 5, Q: 5, T: 2, U: 0 },
    allocatedAttributes: { str: 10, dex: 10, vit: 10, ene: 0 },
    ...buildOverrides,
  };
  const base = m.createFreshPioneerSessionV41({
    accountId: 'shield-attr', domain: 'normal', slotId: 'slot', heroName: 'test', build,
  });
  return new m.V41LiveSession({ initialSession: { ...base, ...overrides }, catalog: m.FORMAL_CATALOG_V41 });
};

const towerShield = makeEquipment(m, 'tower_shield', 'tower_1');
const twoHandStaff = makeEquipment(m, 'staff', 'staff_1');
const oneHandSword = makeEquipment(m, 'one_hand_sword', 'sword_1');

// 1a. Non-5B holding 2H weapon: reports TWO_HAND_OFFHAND_CONFLICT and clear 2H guidance
const sess2h = mkSess({ inventory: [towerShield], equippedBySlot: { mainHand: twoHandStaff } });
const dry2h = sess2h.dryRunIntent({
  kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: towerShield.itemUid, targetSlot: 'offHand',
});
assert.equal(dry2h.ok, false);
assert.equal(dry2h.errorCode, 'TWO_HAND_OFFHAND_CONFLICT');
const reason2h = m.describeHeroEquipBlockReasonZhV41(sess2h, towerShield, 'offHand', dry2h);
assert.ok(reason2h, 'should explain 2H-vs-shield block');
assert.match(reason2h.message, /双手武器/);
assert.match(reason2h.message, /单手武器/);
assert.match(reason2h.badge, /单手武器/);
const cmpHtml = m.renderEquippedComparisonHtmlV41({ v41: sess2h, item: towerShield, location: 'bag' });
assert.match(cmpHtml, /双手武器/);

// 1b. Non-5B with empty mainHand: still reports UNARMED_SHIELD_UNAUTHORIZED
const sessUnarmed = mkSess({ inventory: [towerShield], equippedBySlot: {} });
const dryUnarmed = sessUnarmed.dryRunIntent({
  kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: towerShield.itemUid, targetSlot: 'offHand',
});
assert.equal(dryUnarmed.ok, false);
assert.equal(dryUnarmed.errorCode, 'UNARMED_SHIELD_UNAUTHORIZED');
const reasonUnarmed = m.describeHeroEquipBlockReasonZhV41(sessUnarmed, towerShield, 'offHand', dryUnarmed);
assert.match(reasonUnarmed.message, /空主手单持盾牌/);

// 1c. Non-5B holding 1H weapon: equips tower shield cleanly (base 10 + alloc 10 = 20 meets reqStr 20)
const sess1h = mkSess({ inventory: [towerShield], equippedBySlot: { mainHand: oneHandSword } });
const res1h = await sess1h.commitIntent({
  kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: towerShield.itemUid, targetSlot: 'offHand',
});
assert.equal(res1h.ok, true, `1H + tower shield should succeed, got ${res1h.errorCode}`);
assert.equal(sess1h.getSession().equippedBySlot.offHand?.itemUid, towerShield.itemUid);

// 1d. 5B Paladin holding 2H weapon: smartSwap unequips 2H and equips shield unarmed
const sess5b = mkSess(
  { inventory: [towerShield], equippedBySlot: { mainHand: twoHandStaff } },
  { primaryClassId: 'c5_paladin', primaryMasteryId: '5B' },
);
const res5b = await sess5b.commitIntent({
  kind: 'equip_hero_item', smartSwap: true, expectedRev: 0, itemUid: towerShield.itemUid, targetSlot: 'offHand',
});
assert.equal(res5b.ok, true, `5B unarmed shield smartSwap should succeed, got ${res5b.errorCode}`);
assert.equal(sess5b.getSession().equippedBySlot.mainHand, undefined);
assert.equal(sess5b.getSession().equippedBySlot.offHand?.itemUid, towerShield.itemUid);

// 2. All four attributes (STR/DEX/VIT/ENE) projection aligns strictly with V4.1 base=10 + alloc + gear
const amulet = {
  ...makeEquipment(m, 'amulet', 'amu_str'),
  affixes: [{
    affixId: 'test_str_6', tier: 1, reqLevel: 1, slotGroup: 'suffix',
    payload: { permStats: { str: 6 } },
  }],
};
const sessAttr = mkSess(
  { equippedBySlot: { amulet } },
  { level: 30, allocatedAttributes: { str: 10, dex: 5, vit: 20, ene: 0 } },
);
const pollutedLegacySt = {
  total_strength: 47,
  total_dexterity: 42,
  total_vitality: 60,
  total_energy: 36,
};
m.applyV41FullOverlayToHeroStatsV4(pollutedLegacySt, sessAttr.getSession(), sessAttr.getCompiledLoadout());
assert.equal(pollutedLegacySt.v41_attr_base, 10);
assert.equal(pollutedLegacySt.total_strength, 32, 'STR = 10 base + 10 alloc + 12 gear (6 implicit + 6 affix)');
assert.equal(pollutedLegacySt.total_dexterity, 21, 'DEX = 10 base + 5 alloc + 6 implicit');
assert.equal(pollutedLegacySt.total_vitality, 36, 'VIT = 10 base + 20 alloc + 6 implicit');
assert.equal(pollutedLegacySt.total_energy, 16, 'ENE = 10 base + 0 alloc + 6 implicit');
assert.deepEqual(pollutedLegacySt.v41_alloc_attrs, { str: 10, dex: 5, vit: 20, ene: 0 });
assert.deepEqual(pollutedLegacySt.v41_gear_attrs, { str: 12, dex: 6, vit: 6, ene: 6 });

// Naked Lv.30 hero has zero phantom gear stats
const sessNaked = mkSess({ equippedBySlot: {} }, { level: 30, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 } });
const nakedSt = { total_strength: 26, total_dexterity: 27, total_vitality: 30, total_energy: 26 };
m.applyV41FullOverlayToHeroStatsV4(nakedSt, sessNaked.getSession(), sessNaked.getCompiledLoadout());
assert.equal(nakedSt.total_strength, 10);
assert.equal(nakedSt.total_dexterity, 10);
assert.equal(nakedSt.total_vitality, 10);
assert.equal(nakedSt.total_energy, 10);
assert.deepEqual(nakedSt.v41_gear_attrs, { str: 0, dex: 0, vit: 0, ene: 0 });

// 3. Build allocation plan unallocated targets use V4.1 base 10 (never legacy 25)
const casterPlan = m.buildDualMasteryAllocationPlan('storm_sorcery', 'necrotic_artifice', 'A', 'A');
assert.equal(casterPlan.dexTarget, 10, 'unallocated DEX target must be V4.1 base 10');
const meleePlan = m.buildDualMasteryAllocationPlan('zealot_penitent', 'holy_crusader', 'A', 'B');
assert.equal(meleePlan.eneTarget, 10, 'unallocated ENE target must be V4.1 base 10');
assert.match(meleePlan.eneTargetLabel, /底10/);

console.log('PASS: 2H-to-shield swap diagnostics, 5B unarmed shield, V4.1 four-attribute alignment and blueprint targets');
