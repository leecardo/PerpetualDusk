import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { atlasStage } from './atlasStage.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const doc = fs.readFileSync(path.join(root, 'docs/v4.8/M02_CONTRACTS.md'), 'utf8');

function loadCatalogApi() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v48-m02-'));
  const out = path.join(tmp, 'catalog.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/core-sim/v4/itemization/catalogUniquesAndSetsV41';
        export * from './src/core-sim/v4/itemization/sets18ThreePieceV41';
        export * from './src/core-sim/v4/itemization/runewordsV41';
        export * from './src/core-sim/v4/itemization/monsterInfrequents18V41';
        export * from './src/core-sim/v4/itemization/endgameCatalogV46';
      `,
    },
  });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function assertNear(actual, expected, tol = 1e-6, label = '') {
  const denom = Math.max(1, Math.abs(expected));
  assert.ok(Math.abs(actual - expected) / denom <= tol, `${label}: actual=${actual} expected=${expected}`);
}

// 1. Current atlas and original M02 single-file contract (§1 / §7.3 / T12)
assert.equal(atlasStage.totalSprites, 772);
assert.equal(atlasStage.totalBinaryBytes, 3804050);
assert.equal(atlasStage.atlasIntegritySha256, '34cee49727a2f3d81ed333d822ac7c38eefd97304ce210080b278fdcaa50e599');
for (const token of [
  '732', '3,694,548 B', '7b0e64f7f8977f74a32ee21168393c561c81f8e5ac81a55f02d4f50a2426e6e1',
  '+194,572 B', 'dist-singlefile/index.html', '286,720 B',
  'needsV48RuleUpgradeReverify', 'v48RuleReverifyAppliedSchema',
  'scope_A_memory_patch', 'scope_B_catalog_upgrade', 'scope_C_new_drop_only',
  'ProjectedCombatRecordV48', 'VisualActionCadenceGovernorV48', 'UnifiedCombatPopAggregatorV48',
]) {
  assert.ok(doc.includes(token), `Missing M02 contract token: ${token}`);
}

// 2. All 9 TriggerV48 effectIds & §5.1 mandatory non-empty parameters + independent worked examples
for (const effectId of [
  'proc_arc_bolt', 'proc_frost_nova', 'proc_holy_pulse', 'rw_thunder_sky_arc', 'uniq_c1_shield_frost',
  'proc_parry_riposte', 'proc_dodge_shadow_dart', 'proc_kill_soul_feast', 'proc_catalysis_spore_bloom',
]) {
  assert.ok(doc.includes(effectId), `Missing trigger effectId: ${effectId}`);
}
for (const mandatoryParam of [
  '4,000', '10,000', '20,000', '100 F', '125 F', '50°', '90°', '3.6 m', '3.8 m', '4.5 m', '5.0 m', '3.2 m', '3.5 m', '+15 F',
]) {
  assert.ok(doc.includes(mandatoryParam), `Missing §5.1 mandatory param: ${mandatoryParam}`);
}

const preMit = (D, add, I, k, mult = 1) => (D + add) * (1 + k * Math.max(0, I)) * mult;
// EX-01 Arc Bolt
assertNear(preMit(100, 0.35 * 200, 2.0, 0.85, 1.0), 459, 1e-9, 'EX-01 hop 0');
assertNear(preMit(100, 0.35 * 200, 2.0, 0.85, 0.8), 367.2, 1e-9, 'EX-01 hop 1');
assertNear(preMit(100, 0.35 * 200, 2.0, 0.85, 0.64), 293.76, 1e-9, 'EX-01 hop 2');
// EX-02 Frost Nova
assertNear(preMit(120, 0.40 * 150, 1.0, 0.85), 333, 1e-9, 'EX-02');
// EX-03 Holy Pulse
assertNear(preMit(110, 0.25 * Math.pow(4096, 0.65), 0.50, 0.85), 236.144211, 1e-6, 'EX-03');
// EX-04 Thunder Sky 4 hops
assertNear(preMit(115, 0.50 * 240, 1.50, 0.90, 1.25), 690.3125, 1e-9, 'EX-04 hop 0');
assertNear(preMit(115, 0.50 * 240, 1.50, 0.90, 0.80), 441.8, 1e-9, 'EX-04 hop 1');
assertNear(preMit(115, 0.50 * 240, 1.50, 0.90, 0.64), 353.44, 1e-9, 'EX-04 hop 2');
assertNear(preMit(115, 0.50 * 240, 1.50, 0.90, 0.512), 282.752, 1e-9, 'EX-04 hop 3');
// EX-05 Shield Frost
assertNear(preMit(120, 0.30 * 600, 2.0, 0.85), 810, 1e-9, 'EX-05');
// EX-06 Parry Riposte & 50% bleed
assertNear(preMit(130, 0.65 * 200, 1.0, 0.85), 481, 1e-9, 'EX-06 hit');
assertNear(0.50 * 481, 240.5, 1e-9, 'EX-06 bleed');
// EX-07 Dodge Shadow Dart
assertNear(preMit(110, 0.45 * 180, 1.20, 0.85), 385.82, 1e-9, 'EX-07');
// EX-08 Kill Soul Feast 3-tier Ckill caps
assertNear(preMit(120, 0.04 * Math.min(9000, 4000), 1.0, 0.80), 504, 1e-9, 'EX-08 normal');
assertNear(preMit(120, 0.04 * Math.min(15000, 10000), 1.0, 0.80), 936, 1e-9, 'EX-08 elite');
assertNear(preMit(120, 0.04 * Math.min(80000, 20000), 1.0, 0.80), 1656, 1e-9, 'EX-08 boss');
// EX-09 Catalysis Spore Bloom tie-break & phys higher
assertNear(preMit(150, 0, 1.0, 0.85), 277.5, 1e-9, 'EX-09 tie poison');
assertNear(preMit(150, 0, 1.6, 0.85), 354, 1e-9, 'EX-09 phys higher');
// EX-10 Sunder + penetration & EX-11 negative resistance cap
assertNear(459 * (1 - (0.95 - 0.2 * 0.15)), 36.72, 1e-9, 'EX-10 sunder');
assertNear(333 * (1 - Math.max(-1.0, -0.85 - 0.25)), 666, 1e-9, 'EX-11 neg res cap');

// 3. §5.3 moveSpeedPct 3-entry-point breakpoint calibration
const effE = m => Math.min(45, Math.max(0, m) / (1 + Math.max(0, m) / 80));
const campF = (m, base = 8) => Math.ceil(base * Math.max(0.70, 1 / (1 + effE(m) / 100)));
const maneuverF = m => Math.ceil(150 * Math.max(0.75, 1 / (1 + 0.75 * effE(m) / 100)));
const dodgeRecF = (m, rec = 0) => Math.max(1, Math.ceil(10 / (1 + (rec + 0.5 * effE(m)) / 100)));

assertNear(effE(40), 80 / 3, 1e-9, 'e(40)=26.67');
assert.equal(effE(150), 45);
for (const [m, expCamp, expMan, expD0, expD20, expD24] of [
  [0, 8, 150, 10, 9, 9],
  [10, 8, 141, 10, 9, 8],
  [18, 7, 136, 10, 8, 8],
  [20, 7, 134, 10, 8, 8],
  [30, 7, 129, 10, 8, 8],
  [31, 7, 129, 9, 8, 8],
  [40, 7, 125, 9, 8, 8],
  [58, 6, 120, 9, 8, 8],
  [60, 6, 120, 9, 8, 8],
  [80, 6, 116, 9, 8, 7],
  [99, 6, 113, 9, 8, 7],
  [103, 6, 113, 9, 8, 7],
  [150, 6, 113, 9, 8, 7],
]) {
  assert.equal(campF(m), expCamp, `campF(${m})`);
  assert.equal(maneuverF(m), expMan, `maneuverF(${m})`);
  assert.equal(dodgeRecF(m, 0), expD0, `dodgeRecF(${m},0)`);
  assert.equal(dodgeRecF(m, 20), expD20, `dodgeRecF(${m},20)`);
  assert.equal(dodgeRecF(m, 24), expD24, `dodgeRecF(${m},24)`);
}

// 4. §6.4 Device VFX & Low-FX budgets + M01 +10% regression thresholds
for (const budgetToken of ['≤ 36', '≤ 22', '装饰对象 `= 0`', '55ms', '110ms', '95ms', '21.01 ms', '25.41 ms']) {
  assert.ok(doc.includes(budgetToken), `Missing §6.4 budget token: ${budgetToken}`);
}

// 5. §5.4 Representative 24-item per-ID manifest cross-checked against live TypeScript catalogs
const api = loadCatalogApi();
assert.equal(api.ALL_103_UNIQUES_V46.length, 103);
assert.equal(api.ALL_21_THREE_PIECE_SETS_V46.length, 21);
assert.equal(api.ALL_42_RUNEWORDS_V46.length, 42);
assert.equal(api.ALL_187_ENDGAME_CATALOG_ITEMS_V46.length, 187);

const validCatalogIds = new Set([
  ...api.ALL_103_UNIQUES_V46.map(u => u.catalogId),
  ...api.ALL_21_THREE_PIECE_SETS_V46.map(s => s.setId),
  ...api.ALL_42_RUNEWORDS_V46.map(r => r.runewordId),
  ...api.ALL_18_MONSTER_INFREQUENTS_V41.map(m => m.catalogId),
  ...api.V46_MONSTER_INFREQUENTS_3.map(m => m.catalogId),
]);

const EXPECTED_24_IDS = [
  'v41_uniq_c1_frostfire_mantle',
  'v41_uniq_c1_surge_gloves',
  'v41_uniq_c2_plague_fang',
  'v41_uniq_c2_shroud_of_ash',
  'v41_uniq_c3_nebula_band',
  'v41_uniq_c4_ragnarok_blade',
  'v41_uniq_c4_crimson_gauntlets',
  'v41_uniq_c5_zakarum_herald',
  'v41_uniq_c6_bartuc_talon',
  'v41_uniq_c6_shadowveil_garb',
  'v41_uniq_c7_windrunner_boots',
  'v46_uni_6C_claw_crimson_artery',
  'v46_uni_6C_claw_jade_shadow',
  'v41_uniq_c8_alpha_pelt',
  'v41_set_2B_venom_ossuary',
  'v41_set_4A_bloodreaver',
  'v41_set_6B_phoenix_stride',
  'v41_set_cathedral',
  'v41_rw_c4_thunder_sky',
  'v41_rw_a4_blood_echo',
  'v41_rw_f4_void_dancer',
  'v46_rw_exile_vow',
  'v41_mi_crimson_cleaver',
  'v46_mi_2C_oblivion_fetish',
];
assert.equal(new Set(EXPECTED_24_IDS).size, 24);
assert.ok(EXPECTED_24_IDS.length >= 18 && EXPECTED_24_IDS.length <= 24);
for (const id of EXPECTED_24_IDS) {
  assert.ok(validCatalogIds.has(id), `Unknown catalog ID in M02 list: ${id}`);
  assert.ok(doc.includes(`\`${id}\``), `Missing ${id} in M02_CONTRACTS.md`);
}
console.log(`[V4.8-M02 Contracts GREEN] 772 sprites, §5.1 EX-01..11, §5.3 13 breakpoints, §6.4 budgets & ${EXPECTED_24_IDS.length}/24 live catalog IDs verified.`);
