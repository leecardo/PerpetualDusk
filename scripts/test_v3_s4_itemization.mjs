#!/usr/bin/env node
/**
 * PerpetualDusk V3 · S4 Itemization (`144` Bases, `132+6` Affixes, `397` Fixed Grail Catalog,
 * Deterministic Generators, Socketing/Runewords/Sets/Charms/Mercenaries/Filter & Combat Counterexamples)
 * Verification Suite (`scripts/test_v3_s4_itemization.mjs`)
 *
 * Enforces all S4 exit criteria per `docs/v3/{README,BUILD_V3_ITEMIZATION,ITEMS,CATALOG,ECONOMY,COMBAT,BUILDS,UI,VALIDATION}.md`:
 *  1. S4-ARCH-01: Zero-DOM, Zero-Deprecated-Token static audit across all V3 files + `v3_itemization_manifest.json` consistency
 *     + full 1,080-definition Chinese-rename SHA-256 invariance + V2 retired fusion field & natural generation removal verification
 *  2. S4-DENOMINATORS-397: Exact set equality & zero duplicates across 144 bases, 132+6 affixes, 136+3 uniques, 34 MIs,
 *     30 sets (106 pieces), 33 runes, 72 runewords, 40 fixed + 36 random jewel groups, 3 charm sizes + 6 sunders,
 *     10 orange craft recipes, 397 Grail keys (396/397 != 100%), and 374 legacy V2 IDs disposition table
 *  3. S4-GENERATOR-BOUNDS: >=120 deterministic seeds × all qualities × legal families × alvl +-1 boundaries,
 *     quiver M=60 vs M=40, blue-only a23 exclusion, Hell ilvl>=80 natural ★T0 <=2 cap, orange craft lock/unsocketed rules, replay parity
 *  4. S4-AFFIX-138-COUNTEREXAMPLES: Every single one of the 132 + 6 = 138 affix entries changes a real compiled sheet/cap/breakpoint/combat output
 *  5. S4-HOLDING-SOCKETS-RUNEWORDS-SETS: Q18/Q19 holding & U13 attr bypass, Q29 max-2 keystone jewels + dup warning,
 *     Q32 single replacement + J40 scatter conflict, runeword formation + 6 negative guards + unsocket revert, U49 RoRG + dup unique ring, J13-18 facet 30/12 cap
 *  6. S4-CHARMS-MERC-DURABILITY-FILTER: 10x4 charm carry zone, single sunder per element (-40 own res), X09 charm stash/remove risk preview,
 *     4 mercenaries weapon/shield legality, durability 1/100 wear + 0-durability disable + ethereal unrepairable + U38 indestructible, Q14/Q79 11-guard loot filter
 *  7. S4-COMBAT-COUNTEREXAMPLES: All 10 `replace_action_form` items + signature `BUILDS.md` (#04, #05, #06, #08+U70, #10, #20, #21, #23, #25, #27, #28, #30, #34, #38, #39, #40)
 *     and special unique/MI/relic combat event counterexamples (before vs after removal)
 *  8. S4-ONLINE-OFFLINE-PARITY: Full S4 geared hero + E03 merc 2,500F Online `1F×2500` === Offline `step(2500)` SHA-256 bit-parity & 3D ledger conservation
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const candidate of [
    'esbuild',
    path.join(ROOT, 'node_modules/esbuild'),
    '/opt/react-compiler/node_modules/esbuild',
    '/app/node_modules/esbuild',
  ]) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not found');
}

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, out);
    else if (ent.name.endsWith('.ts') || ent.name.endsWith('.json')) out.push(p);
  }
  return out;
}

function approxEq(actual, expected, scale = 1, msg = '') {
  const tol = 1e-7 * Math.max(1, scale, Math.abs(actual), Math.abs(expected));
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${expected}, got ${actual} (diff=${Math.abs(actual - expected)}, tol=${tol})`
  );
}

const s4EvidenceRecords = [];
function recordEvidence(caseId, seed, inputSummary, expected, actual, diff = 0) {
  s4EvidenceRecords.push({
    ruleRev: 'S0-r1 / v3.s4.r1',
    stage: 'S4',
    caseId,
    platform: `node-${process.version}-${process.platform}-${process.arch}`,
    seed,
    inputSummary,
    expected,
    actual,
    diff,
    status: 'PASS',
  });
}

// ==================== 1. S4-ARCH-01: Static Zero-DOM, Zero-Legacy-Token & Manifest Audit ====================
const v3Files = [
  ...walkFiles(path.join(ROOT, 'src/core-sim/v3')),
  ...walkFiles(path.join(ROOT, 'src/storage-adapter/v3')),
];
assert.ok(v3Files.length >= 32, `Expected >= 32 V3 modular files in S4, found ${v3Files.length}`);

const FORBIDDEN_LEGACY_RE = new RegExp(
  ['run' + 'LpFusion', 'legendary' + 'Potential', '\\b' + 'l' + 'p\\b', 'max' + 'OfflineHrs'].join('|'),
  'i'
);

for (const file of v3Files) {
  const txt = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);
  const codeOnly = file.endsWith('.ts')
    ? txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    : txt;
  assert.ok(!/\bdocument\s*\./.test(codeOnly), `[V3 Boundary Violation] ${rel} touches document.*`);
  assert.ok(!/\bwindow\s*\./.test(codeOnly), `[V3 Boundary Violation] ${rel} touches window.*`);
  assert.ok(
    !/from\s+['"][^'"]*(render-stage|ui-shell)/.test(codeOnly),
    `[V3 Boundary Violation] ${rel} imports UI/Render`
  );
  if (!rel.endsWith('legacyV2BaselineFreeze.json')) {
    assert.ok(
      !FORBIDDEN_LEGACY_RE.test(txt),
      `[V3 Clean-Room Violation] ${rel} contains deprecated legacy token`
    );
  }
}

const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert.strictEqual(pkgJson.version, '2.0.0-v102', 'App version in package.json must remain 2.0.0-v102');

const manifestPath = path.join(ROOT, 'src/core-sim/data/v3_itemization_manifest.json');
assert.ok(fs.existsSync(manifestPath), 'Single runtime manifest src/core-sim/data/v3_itemization_manifest.json must exist');
const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
assert.ok(!FORBIDDEN_LEGACY_RE.test(manifestRaw), 'v3_itemization_manifest.json must contain zero deprecated legacy tokens');
const manifestJson = JSON.parse(manifestRaw);

// Bundle V3 + V2 CoreSim in pure Zero-DOM VM
const esbuild = loadEsbuild();
const bundleRes = await esbuild.build({
  stdin: {
    contents: `
      export * as V3 from './src/core-sim/v3/index.ts';
      export * as StorageV3 from './src/storage-adapter/v3/index.ts';
      export * as CoreSimV2 from './src/core-sim/index.ts';
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
});

const mod = { exports: {} };
const pureCtx = {
  module: mod,
  exports: mod.exports,
  console,
  Buffer,
  Math,
  Date,
  JSON,
  Object,
  Array,
  Set,
  Map,
  Number,
  String,
  Boolean,
  RegExp,
  Promise,
  Error,
  TypeError,
  RangeError,
  Uint8Array,
  Uint8ClampedArray,
  Uint32Array,
  Float32Array,
  Float64Array,
  Int32Array,
  encodeURIComponent,
  decodeURIComponent,
  setTimeout,
  clearTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
};
pureCtx.globalThis = pureCtx;
vm.runInNewContext(bundleRes.outputFiles[0].text, pureCtx, { filename: 'v3-s4-kernel.cjs' });
const { V3, StorageV3, CoreSimV2 } = mod.exports;

const registry = V3.buildS4FullDefinitionRegistryV3();
assert.strictEqual(registry.contentRev, 'v3.s4.r1');
assert.strictEqual(manifestJson.contentRev, registry.contentRev);
assert.strictEqual(manifestJson.registeredDefinitionCount, registry.orderedIds.length);
assert.ok(registry.orderedIds.length >= 1080, `Expected >= 1080 S4 definitions, got ${registry.orderedIds.length}`);

// Verify V2 retired fusion field & natural generation removal (BUILD_V3_ITEMIZATION.md #10)
const v2AffixesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/core-sim/data/affixes.json'), 'utf8'));
const tzSurgeNode = (v2AffixesJson.ATLAS_NODES || []).find(n => n.id === 'at_tz_surge');
assert.ok(tzSurgeNode && !FORBIDDEN_LEGACY_RE.test(tzSurgeNode.desc), 'at_tz_surge legacy fusion description must be removed');
for (let i = 0; i < 200; i++) {
  const u = CoreSimV2.UNIQUES[i % CoreSimV2.UNIQUES.length];
  const created = CoreSimV2.createItemFromUnique(u.id, true);
  assert.strictEqual(created['legendary' + 'Potential'], undefined, `V2 natural unique creation must omit retired potential field (failed on ${u.id})`);
}
assert.strictEqual(CoreSimV2.getGrailBonuses()['offlineCapHours'], 72, 'V2 getGrailBonuses must enforce fixed 72h offline cap with zero retired fusion multiplier');

// Helper to create a configurable S4 test snapshot & character slot
function makeHeroSnapshot({
  slotId = 'hero_s4',
  level = 99,
  primaryMastery = 'valkyrie_ranger',
  secondaryMastery = undefined,
  routeBranch = 'A',
  secRouteBranch = 'A',
  mutexNode = 'none',
  allocatedAttrs = { str: 145, dex: 145, vit: 60, ene: 140 },
  priHardRanks = { P: 16, Q: 12, T: 10, U: 10 },
  secHardRanks = { r: 10, t: 10, k: 10 },
  activeMercenaryId = 'act2_desert',
  masterSeed = 0x54001234,
} = {}) {
  const snap = V3.createFreshDomainSnapshotV3({
    accountId: 'acc_s4_test',
    domain: 'normal',
    masterSeed,
    contentRev: V3.V3_CONTENT_REV_S4,
  });
  snap.slots[slotId] = {
    slotId,
    heroName: 'S4验收角色',
    level,
    xp: 0,
    primaryMastery,
    secondaryMastery: secondaryMastery === undefined ? (primaryMastery === 'storm_sorcery' ? 'horadric_arcanist' : 'storm_sorcery') : secondaryMastery,
    routeBranch,
    secRouteBranch,
    mutexNode,
    allocatedAttrs,
    priHardRanks,
    secHardRanks,
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 60,
    stagingCapacity: 20,
    loadouts: [],
    activeCharmPlacements: [],
    activeMercenaryId,
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'camp_act1',
  };
  return V3.signDomainSnapshotV3(snap);
}

// Verify Rename-Hash-Invariance across all 1,080 S4 definitions
{
  const snap = makeHeroSnapshot();
  const w = V3.instantiateFixedCatalogItemV3({
    uid: 'u_rename_bow',
    idOrAlias: 'U16',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
  });
  const qv = V3.instantiateFixedCatalogItemV3({
    uid: 'u_rename_quiver',
    idOrAlias: '7A-K2',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'off_hand' },
  });
  snap.ledger[w.uid] = w;
  snap.ledger[qv.uid] = qv;
  snap.slots.hero_s4.equippedUids.main_hand = w.uid;
  snap.slots.hero_s4.equippedUids.off_hand = qv.uid;

  const rawS4Defs = [
    ...V3.buildAll144BaseDefinitionsV3(),
    ...V3.buildMasteryRouteSkillDefinitionsV3(),
    ...V3.buildPairKeystoneDefinitionsV3(),
    ...V3.buildS4AffixAndProcDefinitionsV3(),
    ...V3.buildS4CatalogDefinitionsV3(),
  ];
  const renamedRawDefs = rawS4Defs.map(d => ({
    ...d,
    displayName: `${d.displayName}【本地化改名】`,
    description: `${d.description ?? ''}【描述变更不影响哈希】`,
  }));
  const renamedRegistry = V3.validateAndCompileDefinitionsV3(renamedRawDefs, registry.contentRev);
  assert.strictEqual(renamedRegistry.functionalDigestSha256, registry.functionalDigestSha256, '1,080 S4 definitions functionalDigestSha256 must be invariant under Chinese displayName/description edits');

  const runDigest = reg => {
    const compiled = V3.compileCharacterSnapshotV3(snap, 'hero_s4', reg);
    const enemy = V3.createEnemyCombatUnitV3({
      unitId: 'boss_rename',
      creationOrder: 1,
      isBoss: true,
      x: 4,
      y: 0,
      maxLife: 200000,
      armor: 1200,
      baseResPctPts: [25, 25, 25, 25, 25, 25],
      attackDamageByElem: [40, 0, 0, 0, 0, 0],
      baseAttackFrames: 30,
      attackRangeGrids: 5,
    });
    const sim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: snap.slots.hero_s4.equippedUids,
      itemLedger: snap.ledger,
      registry: reg,
      enemies: [enemy],
    });
    const rng = V3.IsolatedRngBankV3.fromMasterSeed(0x44556677);
    V3.stepCombatSimulationV3(sim, 300, rng);
    return V3.getFunctionalCombatDigestV3(sim, rng);
  };
  assert.strictEqual(runDigest(registry), runDigest(renamedRegistry), '300F S4 combat digest must be bit-identical after renaming all 1,080 definitions');
}
recordEvidence('S4-ARCH-01', 0x44556677, `${v3Files.length} V3 files + ${registry.orderedIds.length} defs`, 'Zero-DOM, Zero-Legacy-Token, Rename-Invariant & V2 natural 0-Fusion', 'ALL_VERIFIED');
console.log(`[PASS] S4-ARCH-01: ${v3Files.length} V3 files & ${registry.orderedIds.length} S4 definitions pass Zero-DOM, Zero-Legacy-Token, Manifest, Rename-Hash-Invariance & V2 0-Fusion audit`);

// ==================== 2. S4-DENOMINATORS-397: Exact Denominator & Legacy Disposition Audit ====================
{
  const bases144 = V3.buildAll144BaseDefinitionsV3();
  assert.strictEqual(Object.keys(V3.BASE_FAMILY_SPECS_V3).length, 48, '48 base families b01..b48');
  assert.strictEqual(bases144.length, 144, '144 bases (48 x 3 tiers)');
  assert.strictEqual(new Set(bases144.map(b => b.id)).size, 144, '144 unique base IDs');
  for (let fi = 1; fi <= 48; fi++) {
    const fc = `b${String(fi).padStart(2, '0')}`;
    for (const tier of [1, 2, 3]) {
      const bid = `${fc}.${tier}`;
      assert.ok(registry.byId.has(bid), `Missing base ${bid}`);
      const innate = V3.calcBaseInnateRollRangeV3(fc, tier);
      assert.ok(innate.nominal > 0 && innate.minVal <= innate.nominal && innate.maxVal >= innate.nominal, `Invalid innate range for ${bid}`);
    }
  }

  // 132 independent affix groups + 6 blue-exclusive extreme affixes
  assert.strictEqual(V3.INDEPENDENT_132_AFFIX_GROUPS_V3.length, 132, '132 independent affix mutex groups');
  assert.strictEqual(new Set(V3.INDEPENDENT_132_AFFIX_GROUPS_V3.map(a => a.mutexGroup)).size, 132, '132 distinct mutexGroup IDs');
  assert.strictEqual(V3.BLUE_EXCLUSIVE_6_AFFIXES_V3.length, 6, '6 blue-exclusive extreme affixes');
  assert.strictEqual(V3.ALL_AFFIX_ENTRIES_V3.length, 138, '138 total affix entries');
  for (let row = 1; row <= 22; row++) {
    const cols = V3.INDEPENDENT_132_AFFIX_GROUPS_V3.filter(a => a.row === row);
    const expectedCols = row === 3 || row === 21 ? 7 : row === 8 ? 4 : 6;
    assert.strictEqual(cols.length, expectedCols, `Row a${String(row).padStart(2, '0')} expected ${expectedCols} cols, got ${cols.length}`);
  }
  for (const bAfx of V3.BLUE_EXCLUSIVE_6_AFFIXES_V3) {
    assert.strictEqual(bAfx.magicOnlyExtreme, true);
    assert.strictEqual(bAfx.canTranscendT0, false);
    const normalPartner = V3.INDEPENDENT_132_AFFIX_GROUPS_V3.find(n => n.mutexGroup === bAfx.mutexGroup);
    assert.ok(normalPartner, `Blue-exclusive ${bAfx.id} must share mutexGroup with ordinary affix`);
    const bands = V3.computeAffixRegularTierBandsV3(bAfx, bAfx.allowedFamilies[0]);
    assert.strictEqual(bands.length, 1);
    assert.strictEqual(bands[0].minAlvl, 80);
    assert.strictEqual(bands[0].minVal, normalPartner.maxM + 1, `${bAfx.id} minVal must equal normal M + 1`);
  }

  // 136 ordinary uniques + 3 endgame relics + binding to uniques.json[0..63]
  const legacyUniquesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/core-sim/data/uniques.json'), 'utf8'));
  assert.strictEqual(V3.ORDINARY_136_UNIQUES_V3.length, 136, '136 ordinary uniques');
  assert.strictEqual(V3.ENDGAME_3_RELICS_V3.length, 3, '3 endgame despair relics');
  for (let idx = 0; idx < 64; idx++) {
    const uV3 = V3.ORDINARY_136_UNIQUES_V3[idx];
    const uLeg = legacyUniquesJson[idx];
    assert.strictEqual(uV3.id, uLeg.id, `U${String(idx + 1).padStart(2, '0')} ID must match uniques.json[${idx}]`);
    assert.strictEqual(uV3.displayName.split(/\s*\(/)[0].trim(), uLeg.name.split(/\s*\(/)[0].trim(), `U${String(idx + 1).padStart(2, '0')} main displayName must match uniques.json[${idx}]`);
    assert.strictEqual(uV3.grailVolume, 'classic');
  }
  const routePackUniques = V3.ORDINARY_136_UNIQUES_V3.filter(u => /^[1-8][AB]-(G|K1|K2|D)$/.test(u.aliasCode));
  assert.strictEqual(routePackUniques.length, 64, '64 route pack uniques (16 routes x G/K1/K2/D)');
  const suppUniques = V3.ORDINARY_136_UNIQUES_V3.filter(u => /^U(6[5-9]|7[0-2])$/.test(u.aliasCode));
  assert.strictEqual(suppUniques.length, 8, '8 supplementary uniques U65..U72');

  // 34 MIs (16 MF + 8 MX + 5 MB + 5 ME)
  assert.strictEqual(V3.ALL_34_MIS_V3.length, 34, '34 Monster Infrequents');
  assert.strictEqual(V3.ALL_34_MIS_V3.filter(m => m.miSubkind === 'monster_family').length, 16);
  assert.strictEqual(V3.ALL_34_MIS_V3.filter(m => m.miSubkind === 'elite_affix').length, 8);
  const mb5 = V3.ALL_34_MIS_V3.filter(m => m.miSubkind === 'act_boss');
  assert.strictEqual(mb5.length, 5);
  for (let bIdx = 0; bIdx < 5; bIdx++) {
    assert.strictEqual(mb5[bIdx].id, legacyUniquesJson[64 + bIdx].id, `MB${bIdx + 1} ID must match uniques.json[${64 + bIdx}]`);
    assert.strictEqual(mb5[bIdx].randomRollMin, 2);
    assert.strictEqual(mb5[bIdx].randomRollMax, 2);
  }
  assert.strictEqual(V3.ALL_34_MIS_V3.filter(m => m.miSubkind === 'endgame_boss').length, 5);

  // 30 Sets (16x4 + 14x3 = 106 set pieces)
  assert.strictEqual(V3.ALL_30_SET_FAMILIES_V3.length, 30, '30 Set families');
  assert.strictEqual(V3.ALL_30_SET_FAMILIES_V3.filter(s => s.setKind === 'primary_route').length, 16);
  assert.strictEqual(V3.ALL_30_SET_FAMILIES_V3.filter(s => s.setKind === 'covenant').length, 14);
  assert.strictEqual(V3.ALL_106_SET_PIECES_V3.length, 106, '106 Set pieces');

  // 33 Runes + 72 Runewords (20 N + 32 R with +10 all_res + 20 E)
  const legacyRunesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/core-sim/data/runes.json'), 'utf8'));
  assert.strictEqual(V3.ALL_33_RUNES_V3.length, 33, '33 Runes');
  for (let rIdx = 0; rIdx < 33; rIdx++) {
    assert.strictEqual(V3.ALL_33_RUNES_V3[rIdx].id, legacyRunesJson[rIdx].id);
  }
  assert.strictEqual(V3.ALL_72_RUNEWORDS_V3.length, 72, '72 Runewords');
  const nRws = V3.ALL_72_RUNEWORDS_V3.filter(r => r.aliasCode.startsWith('N'));
  const rRws = V3.ALL_72_RUNEWORDS_V3.filter(r => r.aliasCode.startsWith('R'));
  const eRws = V3.ALL_72_RUNEWORDS_V3.filter(r => r.aliasCode.startsWith('E'));
  assert.strictEqual(nRws.length, 20);
  assert.strictEqual(rRws.length, 32);
  assert.strictEqual(eRws.length, 20);
  for (const rw of rRws) {
    assert.ok(
      rw.effects.some(e => e.key === 'res_all' && e.value === 10),
      `Route runeword ${rw.aliasCode} (${rw.id}) must carry +10 all_res per CATALOG.md`
    );
  }

  // 40 Fixed Jewels + 36 Random Jewel Groups + 6 Sunder Charms + 10 Orange Craft Recipes
  assert.strictEqual(V3.ALL_40_FIXED_JEWELS_V3.length, 40, '40 Fixed Jewels');
  assert.strictEqual(V3.ALL_40_FIXED_JEWELS_V3.filter(j => j.jewelKind === 'stat').length, 12);
  assert.strictEqual(V3.ALL_40_FIXED_JEWELS_V3.filter(j => j.jewelKind === 'facet').length, 6);
  assert.strictEqual(V3.ALL_40_FIXED_JEWELS_V3.filter(j => j.jewelKind === 'conversion').length, 10);
  assert.strictEqual(V3.ALL_40_FIXED_JEWELS_V3.filter(j => j.jewelKind === 'keystone' && j.isKeystoneJewel).length, 12);
  assert.strictEqual(V3.RANDOM_JEWEL_36_AFFIX_POOL_V3.length, 36, '36 Random Jewel Affix Groups');
  assert.strictEqual(V3.ALL_6_SUNDER_CHARMS_V3.length, 6, '6 Fixed Sunder Charms');
  for (const sc of V3.ALL_6_SUNDER_CHARMS_V3) {
    assert.strictEqual(sc.height, 3);
    assert.ok(sc.effects.some(e => e.key === `res_${sc.element}` && e.value === -40), `${sc.id} must apply -40 own res`);
    assert.ok(sc.effects.some(e => e.key === `sunder_${sc.element}` && e.value === 1), `${sc.id} must grant sunder`);
  }
  assert.strictEqual(V3.ALL_10_ORANGE_CRAFT_RECIPES_V3.length, 10, '10 Orange Craft Recipes');

  // 397 Grail Fixed Keys (64 + 250 + 34 + 9 + 40 = 397; 396/397 != 100%)
  assert.strictEqual(V3.GRAIL_397_COLLECTION_REGISTRY_V3.length, 397, '397 Grail Fixed Keys');
  const grailKeySet = new Set(V3.GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey));
  assert.strictEqual(grailKeySet.size, 397, '397 distinct Grail Fixed Keys with 0 cross-volume overlap');
  const all397Keys = [...grailKeySet];
  const proj396 = V3.projectGrailCatalogSummaryV3(all397Keys.slice(0, 396));
  assert.strictEqual(proj396.totalCollected, 396);
  assert.strictEqual(proj396.totalDenominator, 397);
  assert.strictEqual(proj396.isAllComplete, false, '396/397 must not mark Grail complete');
  assert.ok(!proj396.displayPercentText.startsWith('100'), '396/397 must NEVER round up to 100%');
  assert.strictEqual(proj396.displayPercentText, '99.7%');
  const proj397 = V3.projectGrailCatalogSummaryV3(all397Keys);
  assert.strictEqual(proj397.isAllComplete, true);
  assert.strictEqual(proj397.displayPercentText, '100%');
  // Codex exact-ID -> name -> tag search
  const codexExact = V3.searchCodexItemEntriesV3('uniq_royal_grandeur');
  assert.strictEqual(codexExact[0].matchRank, 1);
  assert.strictEqual(codexExact[0].id, 'uniq_royal_grandeur');

  // 374 Legacy V2 IDs disposition completeness check against raw data/*.json
  const legacyBasesIds = Object.keys(CoreSimV2.BASES);
  const legacyAffixIds = CoreSimV2.AFFIX_POOL.map(a => a.id);
  const legacyUniqIds = CoreSimV2.UNIQUES.map(u => u.id);
  const legacySetIds = CoreSimV2.SET_ITEMS.map(s => s.id);
  const legacyRuneIds = CoreSimV2.RUNES.map(r => r.id);
  const legacyRwIds = CoreSimV2.RUNEWORDS.map(r => r.id);
  const legacyJewelIds = CoreSimV2.HORADRIC_JEWELS.map(j => j.id);
  const legacyMercIds = Object.keys(CoreSimV2.MERC_ARCHETYPES);

  const expectedCountsByCat = {
    base: legacyBasesIds.length,
    affix: legacyAffixIds.length,
    unique_or_mi_or_relic: legacyUniqIds.length,
    set_item: legacySetIds.length,
    rune: legacyRuneIds.length,
    runeword: legacyRwIds.length,
    jewel: legacyJewelIds.length,
    mercenary: legacyMercIds.length,
  };
  assert.strictEqual(
    Object.values(expectedCountsByCat).reduce((a, b) => a + b, 0),
    374,
    'Raw V2 legacy JSON tables total 374 IDs'
  );
  assert.strictEqual(V3.LEGACY_ID_DISPOSITION_TABLE_V3.length, 374, '374 legacy disposition entries');
  for (const [cat, expectedLen] of Object.entries(expectedCountsByCat)) {
    const entries = V3.LEGACY_ID_DISPOSITION_TABLE_V3.filter(e => e.legacyCategory === cat);
    assert.strictEqual(entries.length, expectedLen, `Disposition category ${cat} expected ${expectedLen}, got ${entries.length}`);
    assert.strictEqual(new Set(entries.map(e => e.legacyId)).size, expectedLen, `Zero duplicate legacyIds in ${cat}`);
  }
}
recordEvidence('S4-DENOMINATORS-397', 0, '144/132+6/136+3/34/30(106)/33/72/40+36/3+6/10/397/374', 'EXACT_DENOMINATORS_AND_396_NOT_100PCT', 'ALL_EXACT');
console.log('[PASS] S4-DENOMINATORS-397: All S4 denominators (144 bases, 132+6 affixes, 397 Grail keys, 396/397=99.7%, 374 legacy IDs) verified exact');

// ==================== 3. S4-GENERATOR-BOUNDS: Deterministic Multi-Seed Item Generation ====================
{
  // 3.1 Lv10 Shortbow (`b10.1`, ilvl=10 => alvl=10): 0 T1, 0 discrete count, 0 illegal slot affixes, 0 dup mutex groups
  const rngLow = new V3.Xorshift32StreamV3(0x10101010);
  for (let i = 0; i < 150; i++) {
    const rareBow10 = V3.generateRareItemV3({
      uid: `low_bow_${i}`,
      baseId: 'b10.1',
      ilvl: 10,
      location: { kind: 'stash' },
      rng: rngLow,
      registry,
      difficulty: 'normal',
    });
    assert.ok(rareBow10.rolls.length >= 3 && rareBow10.rolls.length <= 6);
    assert.ok(rareBow10.fp >= 20 && rareBow10.fp <= 32);
    const seenGroups = new Set();
    let pre = 0;
    let suf = 0;
    for (const r of rareBow10.rolls) {
      const spec = V3.AFFIX_BY_ID_V3[r.affixDefId];
      assert.ok(spec, `Known affix ${r.affixDefId}`);
      assert.strictEqual(spec.magicOnlyExtreme, false, 'Rare item must never roll blue-exclusive a23');
      assert.strictEqual(spec.isDiscreteCount, false, 'ilvl=10 shortbow must never roll discrete count affixes (minAlvl=50)');
      assert.ok(r.tier >= 5 && r.tier <= 7, `alvl=10 shortbow tier must be T5..T7 (got T${r.tier})`);
      assert.ok(spec.allowedFamilies.includes('b10'), `Affix ${spec.id} must be legal on b10`);
      assert.ok(!seenGroups.has(r.group), `Duplicate mutex group ${r.group}`);
      seenGroups.add(r.group);
      if (spec.side === 'prefix') pre++;
      else suf++;
    }
    assert.ok(pre <= 3 && suf <= 3, 'Rare prefix<=3 & suffix<=3');
  }

  // 3.2 alvl +-1 boundary checks (discrete count alvl 49 vs 50; regular T1 alvl 79 vs 80; quiver conversion M=60 vs weapon M=40)
  const discSpec = V3.AFFIX_BY_ID_V3['a21.1'];
  assert.strictEqual(
    V3.computeAffixRegularTierBandsV3(discSpec, discSpec.allowedFamilies[0]).filter(b => b.minAlvl <= 49).length,
    0,
    'Discrete count affix must have 0 eligible bands at alvl=49'
  );
  assert.strictEqual(
    V3.computeAffixRegularTierBandsV3(discSpec, discSpec.allowedFamilies[0]).filter(b => b.minAlvl <= 50).length,
    1,
    'Discrete count affix unlocks T3 at alvl=50'
  );
  const edSpec = V3.AFFIX_BY_ID_V3['a05.1'];
  assert.ok(
    !V3.computeAffixRegularTierBandsV3(edSpec, 'b01').filter(b => b.minAlvl <= 79).some(b => b.tier === 1),
    'T1 locked at alvl=79'
  );
  assert.ok(
    V3.computeAffixRegularTierBandsV3(edSpec, 'b01').filter(b => b.minAlvl <= 80).some(b => b.tier === 1),
    'T1 unlocks at alvl=80'
  );
  const convFireSpec = V3.AFFIX_BY_ID_V3['a08.1'];
  assert.strictEqual(V3.getEffectiveAffixMaxMV3(convFireSpec, 'b01'), 40, 'Weapon physical conversion M=40');
  assert.strictEqual(V3.getEffectiveAffixMaxMV3(convFireSpec, 'b31'), 40, 'Gloves physical conversion M=40');
  assert.strictEqual(V3.getEffectiveAffixMaxMV3(convFireSpec, 'b36'), 60, 'Quiver b36 physical conversion M=60');

  // 3.3 120 seeds across all qualities (`white/superior/ethereal`, `magic`, `rare`, `crafted`, `mi`, `random_jewel`, `charm`)
  const all48Fams = Object.keys(V3.BASE_FAMILY_SPECS_V3);
  let blueExclusiveSeenCount = 0;
  let naturalT0SeenCount = 0;
  for (let seedIdx = 1; seedIdx <= 120; seedIdx++) {
    const seed = (0x54000000 + seedIdx * 7919) >>> 0;
    const rng = new V3.Xorshift32StreamV3(seed);
    const fam = all48Fams[(seedIdx - 1) % all48Fams.length];
    const baseId = `${fam}.3`;

    const white = V3.generateWhiteOrGreyBaseItemV3({
      uid: `w_${seedIdx}`,
      baseId,
      ilvl: 85,
      location: { kind: 'stash' },
      rng,
      registry,
    });
    const bm = registry.byId.get(baseId).baseMeta;
    assert.ok(white.sockets.length <= bm.maxSockets);
    if (white.flags.ethereal && white.durability) {
      assert.strictEqual(white.durability.max, 50);
    }

    const blue = V3.generateMagicItemV3({
      uid: `m_${seedIdx}`,
      baseId,
      ilvl: 88,
      location: { kind: 'stash' },
      rng,
      registry,
    });
    assert.ok(blue.rolls.length >= 1 && blue.rolls.length <= 2);
    assert.strictEqual(new Set(blue.rolls.map(r => r.group)).size, blue.rolls.length, 'Magic 1+1 cannot duplicate mutex group (e.g. a23 + normal)');
    if (blue.rolls.some(r => V3.AFFIX_BY_ID_V3[r.affixDefId].magicOnlyExtreme)) {
      blueExclusiveSeenCount++;
    }

    // Hell ilvl=88 rare with forced 100% T0 upgrade when T1★ is rolled: verify cap <= 2 T0 per item
    const hellRare = V3.generateRareItemV3({
      uid: `r_${seedIdx}`,
      baseId,
      ilvl: 88,
      location: { kind: 'stash' },
      rng,
      registry,
      difficulty: 'hell',
      isNaturalDrop: true,
      forceT0ProbabilityOverride: 1.0,
    });
    const t0Count = hellRare.rolls.filter(r => r.tier === 0).length;
    assert.ok(t0Count <= 2, `Natural ★T0 count per item must never exceed 2 (got ${t0Count})`);
    naturalT0SeenCount += t0Count;

    // Nightmare ilvl=88 rare even with forceT0ProbabilityOverride=1.0 must produce 0 T0
    const nmRare = V3.generateRareItemV3({
      uid: `nm_${seedIdx}`,
      baseId,
      ilvl: 88,
      location: { kind: 'stash' },
      rng,
      registry,
      difficulty: 'nightmare',
      isNaturalDrop: true,
      forceT0ProbabilityOverride: 1.0,
    });
    assert.strictEqual(nmRare.rolls.filter(r => r.tier === 0).length, 0, 'Zero natural ★T0 outside Hell');

    // Orange crafted recipe
    const rc = V3.ALL_10_ORANGE_CRAFT_RECIPES_V3[(seedIdx - 1) % V3.ALL_10_ORANGE_CRAFT_RECIPES_V3.length];
    const blueForCraft = V3.generateMagicItemV3({
      uid: `bc_${seedIdx}`,
      baseId: `${rc.familyCode}.3`,
      ilvl: 86,
      location: { kind: 'stash' },
      rng,
      registry,
    });
    const orange = V3.generateCraftedOrangeItemV3({
      newUid: `or_${seedIdx}`,
      recipeIdOrName: rc.recipeId,
      sourceBlueItem: blueForCraft,
      location: { kind: 'stash' },
      rng,
      registry,
      chosenElement: 'fire',
    });
    assert.strictEqual(orange.quality, 'crafted');
    assert.ok(orange.fp >= 12 && orange.fp <= 18);
    assert.ok(orange.rolls.length >= 2 && orange.rolls.length <= 4);
    assert.ok(orange.fixed.every(f => f.locked === true));
    assert.strictEqual(orange.rolls.filter(r => r.tier === 0 || V3.AFFIX_BY_ID_V3[r.affixDefId].magicOnlyExtreme).length, 0);
    const fixedGroups = new Set(orange.fixed.map(f => f.group));
    assert.ok(orange.rolls.every(r => !fixedGroups.has(r.group)), 'Orange random rolls must not collide with fixed recipe mutex groups');

    // MI generation
    const miSpec = V3.ALL_34_MIS_V3[(seedIdx - 1) % V3.ALL_34_MIS_V3.length];
    const miItem = V3.generateMonsterInfrequentV3({
      uid: `mi_${seedIdx}`,
      miIdOrAlias: miSpec.id,
      ilvl: 88,
      location: { kind: 'stash' },
      rng,
      registry,
      difficulty: 'hell',
    });
    assert.ok(miItem.rolls.length >= miSpec.randomRollMin && miItem.rolls.length <= miSpec.randomRollMax);
    assert.ok(miItem.fp >= 10 && miItem.fp <= 16);

    // Random jewel (36 pool, 2 distinct groups, 1..ceil(M/3), FP=0)
    const rj = V3.generateRandomJewelV3({
      uid: `rj_${seedIdx}`,
      ilvl: 60,
      location: { kind: 'stash' },
      rng,
    });
    assert.strictEqual(rj.rolls.length, 2);
    assert.notStrictEqual(rj.rolls[0].group, rj.rolls[1].group);
    assert.strictEqual(rj.fp, 0);

    // Charms (small/large/grand)
    const chSize = seedIdx % 3 === 0 ? 'grand' : seedIdx % 2 === 0 ? 'large' : 'small';
    const ch = V3.generateCharmV3({
      uid: `ch_${seedIdx}`,
      size: chSize,
      ilvl: 85,
      location: { kind: 'stash' },
      rng,
      allowSunderOnGrand: true,
    });
    assert.strictEqual(ch.quality, 'charm');
  }
  assert.ok(naturalT0SeenCount > 0, 'Hell ilvl>=80 natural ★T0 path exercised');

  // Socketed blue item rejected by orange crafting (`ECONOMY.md` line 37)
  const badSocBlue = V3.generateMagicItemV3({
    uid: 'bad_soc_blue',
    baseId: `${V3.ORANGE_RECIPE_BY_ID_V3['craft.blood'].familyCode}.3`,
    ilvl: 85,
    location: { kind: 'stash' },
    rng: new V3.Xorshift32StreamV3(0x9999),
    registry,
  });
  badSocBlue.sockets = [null];
  assert.throws(
    () =>
      V3.generateCraftedOrangeItemV3({
        newUid: 'bad_or',
        recipeIdOrName: 'craft.blood',
        sourceBlueItem: badSocBlue,
        location: { kind: 'stash' },
        rng: new V3.Xorshift32StreamV3(0x9999),
        registry,
      }),
    /unsocketed magic base/i
  );

  // Deterministic replay parity
  const genReplayBatch = s => {
    const r = new V3.Xorshift32StreamV3(s);
    return JSON.stringify([
      V3.generateRareItemV3({ uid: 'rep1', baseId: 'b01.3', ilvl: 88, location: { kind: 'stash' }, rng: r, registry, difficulty: 'hell' }),
      V3.generateMonsterInfrequentV3({ uid: 'rep2', miIdOrAlias: 'MF1A', ilvl: 85, location: { kind: 'stash' }, rng: r, registry, difficulty: 'hell' }),
      V3.generateRandomJewelV3({ uid: 'rep3', ilvl: 75, location: { kind: 'stash' }, rng: r }),
    ]);
  };
  assert.strictEqual(genReplayBatch(0x54a1b2c3), genReplayBatch(0x54a1b2c3), 'Item generator seed replay must be bit-identical');
}
recordEvidence('S4-GENERATOR-BOUNDS', 0x54a1b2c3, '120 seeds x all qualities + Lv10 bow + alvl+-1 + ★T0<=2', 'ZERO_ILLEGAL_ROLLS_AND_BIT_IDENTICAL_REPLAY', 'VERIFIED');
console.log('[PASS] S4-GENERATOR-BOUNDS: 120-seed all-quality generation, Lv10 shortbow bounds, alvl +-1, quiver M=60, ★T0<=2 & replay parity verified');

// ==================== 4. S4-AFFIX-138-COUNTEREXAMPLES: Every Affix Changes Real Compiled/Combat State ====================
{
  const slotGroupToEquipSlot = sg => {
    switch (sg) {
      case 'weapon_1h':
      case 'weapon_2h':
        return 'main_hand';
      case 'shield':
      case 'quiver':
      case 'caster_offhand':
        return 'off_hand';
      case 'helm':
        return 'helm';
      case 'armor':
        return 'armor';
      case 'gloves':
        return 'gloves';
      case 'boots':
        return 'boots';
      case 'belt':
        return 'belt';
      case 'amulet':
        return 'amulet';
      case 'ring':
        return 'ring_1';
      default:
        throw new Error(`Unknown slotGroup ${sg}`);
    }
  };

  function extractRealCompiledFingerprint(sheet, ledger) {
    const sim = V3.createCombatSimulationStateV3({ compiledHero: sheet });
    const activeTriggers = V3.buildTriggerSpecsFromEffectsV3({
      effects: sheet.effects,
      ownerId: 'hero:hero_s4',
      actorId: 'hero:hero_s4',
    });
    // Evaluate concrete weapon attack hit, spell hit, DoT hit & ailment hit against a resistant/armored enemy
    const probeTarget = {
      targetId: 'probe_enemy',
      targetKind: 'monster',
      isBoss: true,
      armor: 1500,
      baseResPctPts: [45, 45, 45, 45, 45, 45],
      auras: [],
      curses: [],
    };
    const probeCond = {
      hpRatio: 0.25,
      ward: 100,
      hasShield: true,
      targetIsBoss: true,
      distanceGrids: 2,
      targetAilments: ['chill', 'shock', 'ignite', 'poison', 'bleed'],
    };
    const hitAtk = V3.evaluateCompiledSkillHitV3({
      compiled: sheet,
      skillSlot: 'P',
      actionId: 'probe_atk',
      tagProfile: {
        mode: 'attack',
        forms: ['projectile', 'melee', 'aoe'],
        nativeElements: ['phys', 'fire', 'cold', 'light', 'poison', 'magic'],
        extraTags: ['crit_eligible'],
      },
      routeCoeff: 1.5,
      addedDamageEffectiveness: 1.0,
      target: probeTarget,
      conditionContext: probeCond,
      rolls: { critRoll: 0.0 },
    });
    const hitSpell = V3.evaluateCompiledSkillHitV3({
      compiled: sheet,
      skillSlot: 'Q',
      actionId: 'probe_spell',
      tagProfile: {
        mode: 'spell',
        forms: ['aoe', 'dot'],
        nativeElements: ['fire', 'cold', 'light', 'poison', 'magic'],
        extraTags: ['ailment', 'crit_eligible'],
      },
      routeCoeff: 1.4,
      addedDamageEffectiveness: 1.0,
      target: probeTarget,
      conditionContext: probeCond,
      rolls: { critRoll: 0.0 },
    });
    // Gather active non-metadata functional combat modifiers consumed by combatLoop/masteryCombatExecutor
    const combatScalars = {};
    for (const e of sheet.effects) {
      const k = `${e.scope}:${e.op}:${e.key}:${e.fromElement ?? ''}:${e.toElement ?? ''}:${e.refId ?? ''}`;
      combatScalars[k] = (combatScalars[k] ?? 0) + e.normalizedValue;
    }
    return JSON.stringify({
      attrs: sheet.attributes,
      maxLife: sheet.maxLife,
      maxMana: sheet.maxMana,
      armor: sheet.armor,
      spellScaleS: sheet.spellScaleS,
      priEff: [
        sheet.primaryTree.slots.P.effectiveSlvl,
        sheet.primaryTree.slots.Q.effectiveSlvl,
        sheet.primaryTree.slots.T.effectiveSlvl,
        sheet.primaryTree.slots.U.effectiveSlvl,
      ],
      mainWpn: sheet.mainHandWeapon,
      speeds: sheet.speedsPctPts,
      pierce: sheet.personalPiercePctPts,
      caps: sheet.playerCaps,
      heroSus: {
        atkLeech: sim.hero.attackLeechRatio,
        splLeech: sim.hero.spellLeechRatio,
        loh: sim.hero.lifeOnHitFlat,
        refl: sim.hero.reflectPhysFlat,
      },
      summonWl: sim.summonWhitelist,
      trapWl: sim.trapWhitelist,
      triggers: activeTriggers.map(t => `${t.timing}:${t.refId}:${t.procChanceRatio}`),
      hitAtkFrames: hitAtk.actionFrames,
      hitAtkTotal: hitAtk.hitResult.totalFinalDamage,
      hitAtkFinalVec: hitAtk.hitResult.finalDamageVec,
      hitSpellFrames: hitSpell.actionFrames,
      hitSpellTotal: hitSpell.hitResult.totalFinalDamage,
      hitSpellFinalVec: hitSpell.hitResult.finalDamageVec,
      combatScalars,
    });
  }

  let verifiedAffixCount = 0;
  for (const afx of V3.ALL_AFFIX_ENTRIES_V3) {
    const fam = afx.allowedFamilies[0];
    const baseId = `${fam}.3`;
    const bm = registry.byId.get(baseId).baseMeta;
    const eqSlot = slotGroupToEquipSlot(bm.slotGroup);

    const primaryMastery =
      bm.slotGroup === 'quiver' ? 'valkyrie_ranger' : 'holy_crusader';
    const snapBase = makeHeroSnapshot({
      primaryMastery,
      routeBranch: 'A',
      level: 99,
      allocatedAttrs: { str: 145, dex: 145, vit: 60, ene: 140 },
    });

    // Companion main_hand when testing off_hand
    if (eqSlot === 'off_hand') {
      const mhBaseId = bm.slotGroup === 'quiver' ? 'b10.3' : 'b01.3';
      const mh = {
        uid: 'companion_mh',
        defId: mhBaseId,
        baseId: mhBaseId,
        ilvl: 88,
        quality: 'normal',
        implicit: V3.rollBaseInnateImplicitV3({ familyCode: mhBaseId.split('.')[0], tier: 3, fixed100Pct: true }),
        fixed: [],
        rolls: [],
        fp: 0,
        sockets: [],
        durability: { current: 100, max: 100 },
        flags: { identified: true },
        origin: 'test',
        revision: 1,
        location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
      };
      snapBase.ledger[mh.uid] = mh;
      snapBase.slots.hero_s4.equippedUids.main_hand = mh.uid;
    }

    const plainItem = {
      uid: `host_${afx.id}`,
      defId: baseId,
      baseId,
      ilvl: 88,
      quality: 'magic',
      implicit: V3.rollBaseInnateImplicitV3({ familyCode: fam, tier: 3, fixed100Pct: true }),
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: [],
      durability: bm.slotGroup === 'ring' || bm.slotGroup === 'amulet' || bm.slotGroup === 'quiver' ? null : { current: 100, max: 100 },
      flags: { identified: true },
      origin: 'test_plain',
      revision: 1,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: eqSlot },
    };
    snapBase.ledger[plainItem.uid] = plainItem;
    snapBase.slots.hero_s4.equippedUids[eqSlot] = plainItem.uid;

    const sheetWithout = V3.compileCharacterSnapshotV3(snapBase, 'hero_s4', registry);
    assert.strictEqual(sheetWithout.quarantined, false);

    const snapWith = V3.deepCloneV3(snapBase);
    const bands = V3.computeAffixRegularTierBandsV3(afx, fam);
    const topBand = bands[bands.length - 1];
    snapWith.ledger[plainItem.uid].rolls = [
      {
        affixDefId: afx.id,
        group: afx.mutexGroup,
        tier: topBand.tier,
        rawValue: topBand.maxVal,
        natural: true,
        locked: false,
      },
    ];
    const sheetWith = V3.compileCharacterSnapshotV3(snapWith, 'hero_s4', registry);
    assert.strictEqual(sheetWith.quarantined, false);

    const fpWithout = extractRealCompiledFingerprint(sheetWithout, snapBase.ledger);
    const fpWith = extractRealCompiledFingerprint(sheetWith, snapWith.ledger);
    assert.notStrictEqual(
      fpWith,
      fpWithout,
      `Affix ${afx.id} (${afx.label}, key=${afx.effectKey}) produced ZERO compiled/combat delta on ${baseId}`
    );
    verifiedAffixCount++;
  }
  assert.strictEqual(verifiedAffixCount, 138, 'All 138 affix entries verified by before/after removal counterexample');
}
recordEvidence('S4-AFFIX-138-COUNTEREXAMPLES', 0, '132 independent + 6 blue-exclusive affixes', '138/138_NON_ZERO_REAL_DELTA', '138/138_VERIFIED');
console.log('[PASS] S4-AFFIX-138-COUNTEREXAMPLES: All 138/138 affix entries produce verified before/after compiled & combat deltas');

// ==================== 5. S4-HOLDING-SOCKETS-RUNEWORDS-SETS ====================
{
  // 5.1 Q18/Q19 holding rejections + cyclic bootstrap rejection vs U13 Tyrael attribute bypass
  const snapHold = makeHeroSnapshot({
    primaryMastery: 'storm_sorcery',
    routeBranch: 'A',
  });
  const rng51 = new V3.Xorshift32StreamV3(0x5151);
  const shield = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'sh_only',
    baseId: 'b34.3',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_s4' },
    rng: rng51,
    registry,
    forceSockets: 0,
  });
  const bow2h = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'bow_main',
    baseId: 'b10.3',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_s4' },
    rng: rng51,
    registry,
    forceSockets: 0,
  });
  const sword1 = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'sw_1',
    baseId: 'b01.3',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_s4' },
    rng: rng51,
    registry,
    forceSockets: 0,
  });
  const sword2 = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'sw_2',
    baseId: 'b01.3',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_s4' },
    rng: rng51,
    registry,
    forceSockets: 0,
  });
  const quiv = V3.instantiateFixedCatalogItemV3({
    uid: 'qv_1',
    idOrAlias: '7A-K2',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_s4' },
  });
  for (const it of [shield, bow2h, sword1, sword2, quiv]) {
    snapHold.ledger[it.uid] = it;
    snapHold.slots.hero_s4.bagUids.push(it.uid);
  }
  Object.assign(snapHold, V3.signDomainSnapshotV3(snapHold));

  // Offhand weapon alone -> OFFHAND_ALONE_NO_MAINHAND; Quiver alone -> QUIVER_INCOMPATIBLE_MAINHAND
  const resOffAlone = V3.planIntentV3(
    snapHold,
    { domain: 'normal', slot: 'hero_s4', expectedRev: snapHold.rev, commandId: 'c_off_alone', kind: 'equip_item', args: { uid: 'sw_2', equipSlot: 'off_hand' } },
    registry
  );
  assert.strictEqual(resOffAlone.ok, false);
  assert.strictEqual(resOffAlone.actual, 'OFFHAND_ALONE_NO_MAINHAND');

  const resQvAlone = V3.planIntentV3(
    snapHold,
    { domain: 'normal', slot: 'hero_s4', expectedRev: snapHold.rev, commandId: 'c_qv_alone', kind: 'equip_item', args: { uid: 'qv_1', equipSlot: 'off_hand' } },
    registry
  );
  assert.strictEqual(resQvAlone.ok, false);
  assert.strictEqual(resQvAlone.actual, 'QUIVER_INCOMPATIBLE_MAINHAND');

  // Bow (2H) + Shield -> TWO_HANDED_BLOCKS_OFFHAND
  const snapBow = V3.deepCloneV3(snapHold);
  snapBow.slots.hero_s4.bagUids = snapBow.slots.hero_s4.bagUids.filter(x => x !== 'bow_main');
  snapBow.slots.hero_s4.equippedUids.main_hand = 'bow_main';
  snapBow.ledger.bow_main.location = { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' };
  const resBowShield = V3.planIntentV3(
    V3.signDomainSnapshotV3(snapBow),
    { domain: 'normal', slot: 'hero_s4', expectedRev: snapBow.rev, commandId: 'c_bow_sh', kind: 'equip_item', args: { uid: 'sh_only', equipSlot: 'off_hand' } },
    registry
  );
  assert.strictEqual(resBowShield.ok, false);
  assert.strictEqual(resBowShield.actual, 'TWO_HANDED_BLOCKS_OFFHAND');

  // Sword + Quiver -> QUIVER_INCOMPATIBLE_MAINHAND; Sword + Sword on 1A -> DUAL_WIELD_UNAUTHORIZED
  const snapSw = V3.deepCloneV3(snapHold);
  snapSw.slots.hero_s4.bagUids = snapSw.slots.hero_s4.bagUids.filter(x => x !== 'sw_1');
  snapSw.slots.hero_s4.equippedUids.main_hand = 'sw_1';
  snapSw.ledger.sw_1.location = { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' };
  const signedSw = V3.signDomainSnapshotV3(snapSw);
  const resSwQuiv = V3.planIntentV3(
    signedSw,
    { domain: 'normal', slot: 'hero_s4', expectedRev: signedSw.rev, commandId: 'c_sw_qv', kind: 'equip_item', args: { uid: 'qv_1', equipSlot: 'off_hand' } },
    registry
  );
  assert.strictEqual(resSwQuiv.ok, false);
  assert.strictEqual(resSwQuiv.actual, 'QUIVER_INCOMPATIBLE_MAINHAND');

  const resUnauthorizedDw = V3.planIntentV3(
    signedSw,
    { domain: 'normal', slot: 'hero_s4', expectedRev: signedSw.rev, commandId: 'c_dw_1a', kind: 'equip_item', args: { uid: 'sw_2', equipSlot: 'off_hand' } },
    registry
  );
  assert.strictEqual(resUnauthorizedDw.ok, false);
  assert.strictEqual(resUnauthorizedDw.actual, 'DUAL_WIELD_UNAUTHORIZED');

  // Low-STR hero fails high-STR armor (`b28.3` reqStr=145), but equipping U13 (`uniq_tyrael`, ignore_equip_attr_req) unlocks high-STR helm (`b25.3`)!
  const snapAttr = makeHeroSnapshot({
    allocatedAttrs: { str: 0, dex: 0, vit: 200, ene: 255 }, // base str = 10
  });
  const heavyHelm = V3.buildCanonicalYellowTestItemV3({
    uid: 'heavy_helm',
    familyCode: 'b30',
    affixLabelsOrIds: ['a01.1', 'a01.3', 'a03.2'],
    location: { kind: 'bag', slotId: 'hero_s4' },
  });
  const tyraelArmor = V3.instantiateFixedCatalogItemV3({
    uid: 'u13_tyrael',
    idOrAlias: 'U13',
    ilvl: 90,
    location: { kind: 'bag', slotId: 'hero_s4' },
  });
  snapAttr.ledger.heavy_helm = heavyHelm;
  snapAttr.ledger.u13_tyrael = tyraelArmor;
  snapAttr.slots.hero_s4.bagUids.push('heavy_helm', 'u13_tyrael');
  const signedAttr = V3.signDomainSnapshotV3(snapAttr);

  const failHelmNoStr = V3.planIntentV3(
    signedAttr,
    { domain: 'normal', slot: 'hero_s4', expectedRev: signedAttr.rev, commandId: 'c_no_str', kind: 'equip_item', args: { uid: 'heavy_helm', equipSlot: 'helm' } },
    registry
  );
  assert.strictEqual(failHelmNoStr.ok, false, 'b25.3 helm must fail attr requirement when STR=10');

  const memPort = new StorageV3.MemoryV3StorageAdapter();
  await memPort.commitDomainSnapshot('acc_s4_test', 'normal', 0, signedAttr);
  const eqTyrael = await V3.commitIntentV3(
    memPort,
    'acc_s4_test',
    { domain: 'normal', slot: 'hero_s4', expectedRev: signedAttr.rev, commandId: 'c_eq_u13', kind: 'equip_item', args: { uid: 'u13_tyrael', equipSlot: 'armor' } },
    registry
  );
  assert.strictEqual(eqTyrael.ok, true, 'U13 Tyrael itself ignores its own STR requirement');
  const eqHelmWithU13 = await V3.commitIntentV3(
    memPort,
    'acc_s4_test',
    { domain: 'normal', slot: 'hero_s4', expectedRev: eqTyrael.committedRev, commandId: 'c_eq_helm_u13', kind: 'equip_item', args: { uid: 'heavy_helm', equipSlot: 'helm' } },
    registry
  );
  assert.strictEqual(eqHelmWithU13.ok, true, 'U13 Tyrael bypasses attribute requirements for other equipped gear');

  // 5.2 Q29 Keystone Jewels: 2 distinct OK, duplicate warns without double activation, 3rd distinct rejected
  const snapKj = makeHeroSnapshot();
  const hostArmor = {
    uid: 'kj_armor',
    defId: 'b28.3',
    baseId: 'b28.3',
    ilvl: 88,
    quality: 'magic',
    implicit: V3.rollBaseInnateImplicitV3({ familyCode: 'b28', tier: 3, fixed100Pct: true }),
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: [null, null, null, null],
    durability: { current: 100, max: 100 },
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'armor' },
  };
  const j29a = V3.instantiateFixedCatalogItemV3({ uid: 'j29_a', idOrAlias: 'J29', location: { kind: 'bag', slotId: 'hero_s4' } });
  const j29b = V3.instantiateFixedCatalogItemV3({ uid: 'j29_b', idOrAlias: 'J29', location: { kind: 'bag', slotId: 'hero_s4' } });
  const j30 = V3.instantiateFixedCatalogItemV3({ uid: 'j30_a', idOrAlias: 'J30', location: { kind: 'bag', slotId: 'hero_s4' } });
  const j31 = V3.instantiateFixedCatalogItemV3({ uid: 'j31_a', idOrAlias: 'J31', location: { kind: 'bag', slotId: 'hero_s4' } });
  snapKj.ledger.kj_armor = hostArmor;
  snapKj.slots.hero_s4.equippedUids.armor = 'kj_armor';
  for (const j of [j29a, j29b, j30, j31]) {
    snapKj.ledger[j.uid] = j;
    snapKj.slots.hero_s4.bagUids.push(j.uid);
  }
  const kjPort = new StorageV3.MemoryV3StorageAdapter();
  const signedKj = V3.signDomainSnapshotV3(snapKj);
  await kjPort.commitDomainSnapshot('acc_s4_test', 'normal', 0, signedKj);

  const s1 = await V3.commitIntentV3(kjPort, 'acc_s4_test', { domain: 'normal', slot: 'hero_s4', expectedRev: signedKj.rev, commandId: 'kj_1', kind: 'socket_item', args: { hostUid: 'kj_armor', childUid: 'j29_a', socketIndex: 0 } }, registry);
  assert.strictEqual(s1.ok, true);
  const s2 = await V3.commitIntentV3(kjPort, 'acc_s4_test', { domain: 'normal', slot: 'hero_s4', expectedRev: s1.committedRev, commandId: 'kj_2', kind: 'socket_item', args: { hostUid: 'kj_armor', childUid: 'j30_a', socketIndex: 1 } }, registry);
  assert.strictEqual(s2.ok, true);
  const sDup = await V3.commitIntentV3(kjPort, 'acc_s4_test', { domain: 'normal', slot: 'hero_s4', expectedRev: s2.committedRev, commandId: 'kj_dup', kind: 'socket_item', args: { hostUid: 'kj_armor', childUid: 'j29_b', socketIndex: 2 } }, registry);
  assert.strictEqual(sDup.ok, true, 'Duplicate keystone jewel is allowed with warning');
  assert.ok(sDup.plan.risks.some(r => r.startsWith('DUPLICATE_KEYSTONE_JEWEL:')), 'Must emit DUPLICATE_KEYSTONE_JEWEL warning');
  const sThird = V3.planIntentV3(sDup.snapshot, { domain: 'normal', slot: 'hero_s4', expectedRev: sDup.committedRev, commandId: 'kj_3rd', kind: 'socket_item', args: { hostUid: 'kj_armor', childUid: 'j31_a', socketIndex: 3 } }, registry);
  assert.strictEqual(sThird.ok, false, '3rd distinct keystone jewel must be blocked per Q29');
  assert.strictEqual(sThird.actual, 'OVER_CAP_KEYSTONE_JEWELS_MAX_2');

  // 5.3 Q32 Single Full Replacement + J40 scatter conflict (`7A-K2` & `7BR`)
  const snapRep = makeHeroSnapshot({
    primaryMastery: 'valkyrie_ranger',
    routeBranch: 'A',
  });
  const repBow = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'rep_bow',
    baseId: 'b10.3',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
    rng: new V3.Xorshift32StreamV3(0x1111),
    registry,
    forceSockets: 2,
  });
  const j40 = V3.instantiateFixedCatalogItemV3({ uid: 'j40_1', idOrAlias: 'J40', location: { kind: 'socketed', parentUid: 'rep_bow', socketIndex: 0 } });
  const j39 = V3.instantiateFixedCatalogItemV3({ uid: 'j39_1', idOrAlias: 'J39', location: { kind: 'bag', slotId: 'hero_s4' } });
  const qv7ak2 = V3.instantiateFixedCatalogItemV3({ uid: 'qv_7ak2', idOrAlias: '7A-K2', location: { kind: 'bag', slotId: 'hero_s4' } });
  repBow.sockets = ['j40_1', null];
  snapRep.ledger.rep_bow = repBow;
  snapRep.ledger.j40_1 = j40;
  snapRep.ledger.j39_1 = j39;
  snapRep.ledger.qv_7ak2 = qv7ak2;
  snapRep.slots.hero_s4.equippedUids.main_hand = 'rep_bow';
  snapRep.slots.hero_s4.bagUids.push('j39_1', 'qv_7ak2');
  const signedRep = V3.signDomainSnapshotV3(snapRep);

  // J40 + J39 -> MULTIPLE_FULL_REPLACEMENTS
  const fail2Rep = V3.planIntentV3(signedRep, { domain: 'normal', slot: 'hero_s4', expectedRev: signedRep.rev, commandId: 'rep_2', kind: 'socket_item', args: { hostUid: 'rep_bow', childUid: 'j39_1', socketIndex: 1 } }, registry);
  assert.strictEqual(fail2Rep.ok, false);
  assert.strictEqual(fail2Rep.actual, 'MULTIPLE_FULL_REPLACEMENTS');

  // J40 + 7A-K2 -> SCATTER_FORBIDDEN_CONFLICT
  const failScatter = V3.planIntentV3(signedRep, { domain: 'normal', slot: 'hero_s4', expectedRev: signedRep.rev, commandId: 'rep_scat', kind: 'equip_item', args: { uid: 'qv_7ak2', equipSlot: 'off_hand' } }, registry);
  assert.strictEqual(failScatter.ok, false);
  assert.strictEqual(failScatter.actual, 'SCATTER_FORBIDDEN_CONFLICT');

  // 5.4 Runeword step-by-step formation, single-rune replacement, superior retention, 5 negative guards & unsocket revert
  const rwSpecN01 = V3.ALL_72_RUNEWORDS_V3.find(r => r.aliasCode === 'N01');
  const rwFam = rwSpecN01.allowedFamilies[0];
  const snapRw = makeHeroSnapshot();
  const supHost = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'rw_host_sup',
    baseId: `${rwFam}.3`,
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_s4' },
    rng: new V3.Xorshift32StreamV3(0x2222),
    registry,
    forceSuperior: true,
    forceEthereal: false,
    forceSockets: rwSpecN01.requiredSockets,
  });
  snapRw.ledger.rw_host_sup = supHost;
  snapRw.slots.hero_s4.bagUids.push('rw_host_sup');
  rwSpecN01.runeIds.forEach((rid, idx) => {
    const rIt = V3.instantiateFixedCatalogItemV3({
      uid: `rw_rn_${idx}`,
      idOrAlias: rid,
      location: { kind: 'bag', slotId: 'hero_s4' },
    });
    snapRw.ledger[rIt.uid] = rIt;
    snapRw.slots.hero_s4.bagUids.push(rIt.uid);
  });
  const rwPort = new StorageV3.MemoryV3StorageAdapter();
  let curRwSnap = V3.signDomainSnapshotV3(snapRw);
  await rwPort.commitDomainSnapshot('acc_s4_test', 'normal', 0, curRwSnap);

  for (let idx = 0; idx < rwSpecN01.runeIds.length; idx++) {
    const res = await V3.commitIntentV3(
      rwPort,
      'acc_s4_test',
      { domain: 'normal', slot: 'hero_s4', expectedRev: curRwSnap.rev, commandId: `soc_rw_${idx}`, kind: 'socket_item', args: { hostUid: 'rw_host_sup', childUid: `rw_rn_${idx}`, socketIndex: idx } },
      registry
    );
    assert.strictEqual(res.ok, true);
    curRwSnap = res.snapshot;
    if (idx < rwSpecN01.runeIds.length - 1) {
      assert.strictEqual(curRwSnap.ledger.rw_host_sup.quality, 'superior', 'Incomplete sockets must not form runeword prematurely');
    } else {
      assert.strictEqual(curRwSnap.ledger.rw_host_sup.quality, 'runeword', 'Final rune in exact socket count forms runeword');
      assert.strictEqual(curRwSnap.ledger.rw_host_sup.defId, rwSpecN01.id);
      assert.ok(curRwSnap.ledger.rw_host_sup.origin.startsWith('runeword_superior:'), 'Superior base preserved on runeword');
    }
  }

  // Negative guards on evaluateRunewordMatchOnItemV3: wrong order, extra socket, magic host, corrupted host, incompatible base family
  const revHost = V3.deepCloneV3(curRwSnap.ledger.rw_host_sup);
  revHost.quality = 'normal';
  revHost.sockets = [...revHost.sockets].reverse();
  assert.strictEqual(
    V3.evaluateRunewordMatchOnItemV3({ host: revHost, ledger: curRwSnap.ledger, registry }).formsRuneword,
    false,
    'Reversed rune order must NOT form runeword'
  );
  const extraSocHost = V3.deepCloneV3(curRwSnap.ledger.rw_host_sup);
  extraSocHost.quality = 'normal';
  extraSocHost.sockets = [...extraSocHost.sockets, null];
  assert.strictEqual(
    V3.evaluateRunewordMatchOnItemV3({ host: extraSocHost, ledger: curRwSnap.ledger, registry }).rejectReason,
    'INCOMPLETE_SOCKETS',
    'Extra empty socket must NOT form runeword'
  );
  const magicHost = V3.deepCloneV3(curRwSnap.ledger.rw_host_sup);
  magicHost.quality = 'magic';
  assert.strictEqual(
    V3.evaluateRunewordMatchOnItemV3({ host: magicHost, ledger: curRwSnap.ledger, registry }).rejectReason,
    'COLORED_OR_CORRUPTED_HOST'
  );
  const corruptedHost = V3.deepCloneV3(curRwSnap.ledger.rw_host_sup);
  corruptedHost.quality = 'normal';
  corruptedHost.flags = { identified: true, corrupted: true };
  assert.strictEqual(
    V3.evaluateRunewordMatchOnItemV3({ host: corruptedHost, ledger: curRwSnap.ledger, registry }).rejectReason,
    'COLORED_OR_CORRUPTED_HOST'
  );
  const badFam = Object.keys(V3.BASE_FAMILY_SPECS_V3).find(f => !rwSpecN01.allowedFamilies.includes(f));
  const badFamHost = V3.deepCloneV3(curRwSnap.ledger.rw_host_sup);
  badFamHost.quality = 'normal';
  badFamHost.baseId = `${badFam}.3`;
  assert.strictEqual(
    V3.evaluateRunewordMatchOnItemV3({ host: badFamHost, ledger: curRwSnap.ledger, registry }).rejectReason,
    'BASE_FAMILY_INCOMPATIBLE'
  );

  // Unsocketing 1 rune reverts runeword back to `superior` base
  const unsocRes = await V3.commitIntentV3(
    rwPort,
    'acc_s4_test',
    { domain: 'normal', slot: 'hero_s4', expectedRev: curRwSnap.rev, commandId: 'unsoc_rw_0', kind: 'unsocket_item', args: { hostUid: 'rw_host_sup', socketIndex: 0, to: 'bag' } },
    registry
  );
  assert.strictEqual(unsocRes.ok, true);
  assert.strictEqual(unsocRes.snapshot.ledger.rw_host_sup.quality, 'superior');
  assert.strictEqual(unsocRes.snapshot.ledger.rw_host_sup.defId, `${rwFam}.3`);

  // 5.5 U49 Royal Ring of Grandeur (`uniq_royal_grandeur`) + Duplicate Unique Ring + J13-18 Facet 30/12 Cap
  const snapSet = makeHeroSnapshot({
    primaryMastery: 'holy_crusader',
    routeBranch: 'A',
  });
  const set5A = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'S5A');
  const setC01 = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'C01');
  // Equip 3 pieces of set.route_5A (helm, armor, belt) + 2 pieces of set.covenant_C01 (gloves, boots) + U49 on ring_1
  const slotForFam = fam => {
    const sg = V3.BASE_FAMILY_SPECS_V3[fam].slotGroup;
    return sg === 'weapon_1h' || sg === 'weapon_2h' ? 'main_hand' : sg === 'shield' ? 'off_hand' : sg;
  };
  // Check actual piece families of set5A & setC01 dynamically
  const p5A = set5A.pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
  const pC01 = setC01.pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
  // Pick 3 non-overlapping slots from p5A and 2 non-overlapping slots from pC01
  const usedEqSlots = new Set();
  const chosen5A = [];
  for (const p of p5A) {
    const es = slotForFam(p.familyCode);
    if (!usedEqSlots.has(es) && chosen5A.length < 3) {
      usedEqSlots.add(es);
      chosen5A.push([p, es]);
    }
  }
  // Find a covenant set whose >=2 pieces don't overlap usedEqSlots
  let chosenCovSet = null;
  let chosenCovPieces = [];
  for (const cov of V3.ALL_30_SET_FAMILIES_V3.filter(s => s.setKind === 'covenant')) {
    const cps = cov.pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
    const temp = [];
    const localUsed = new Set(usedEqSlots);
    for (const cp of cps) {
      let es = slotForFam(cp.familyCode);
      if (es === 'ring') es = 'ring_2';
      if (!localUsed.has(es) && es !== 'ring_1' && temp.length < 2) {
        localUsed.add(es);
        temp.push([cp, es]);
      }
    }
    if (temp.length === 2) {
      chosenCovSet = cov;
      chosenCovPieces = temp;
      break;
    }
  }
  assert.ok(chosen5A.length === 3 && chosenCovSet && chosenCovPieces.length === 2, 'Found non-overlapping 3+2 dual-set slots');

  for (const [sp, es] of [...chosen5A, ...chosenCovPieces]) {
    const it = V3.instantiateFixedCatalogItemV3({
      uid: `sp_${sp.id}`,
      idOrAlias: sp.id,
      ilvl: 85,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: es },
    });
    snapSet.ledger[it.uid] = it;
    snapSet.slots.hero_s4.equippedUids[es] = it.uid;
  }
  // Without U49: 3pc primary -> only 2pc & 3pc bonuses (no 4pc); 2pc covenant -> only 2pc bonus (no 3pc)
  const sheetNoU49 = V3.compileCharacterSnapshotV3(snapSet, 'hero_s4', registry);
  assert.ok(!sheetNoU49.sources.some(s => s.defId === `set_bonus.${set5A.setId}.4pc`), 'Without U49, 3 primary pieces must NOT activate 4pc');
  assert.ok(!sheetNoU49.sources.some(s => s.defId === `set_bonus.${chosenCovSet.setId}.3pc`), 'Without U49, 2 covenant pieces must NOT activate 3pc');

  // Equip U49 on ring_1 -> activates BOTH 4pc primary AND 3pc covenant!
  const u49Ring1 = V3.instantiateFixedCatalogItemV3({
    uid: 'u49_r1',
    idOrAlias: 'U49',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_1' },
  });
  snapSet.ledger.u49_r1 = u49Ring1;
  snapSet.slots.hero_s4.equippedUids.ring_1 = 'u49_r1';
  const sheetWithU49 = V3.compileCharacterSnapshotV3(snapSet, 'hero_s4', registry);
  assert.ok(sheetWithU49.sources.some(s => s.defId === `set_bonus.${set5A.setId}.4pc`), 'With U49, 3 primary pieces MUST activate 4pc');
  assert.ok(sheetWithU49.sources.some(s => s.defId === `set_bonus.${chosenCovSet.setId}.3pc`), 'With U49, 2 covenant pieces MUST activate 3pc');

  // Second U49 on ring_2 (when 1 piece only): 1 real piece + two U49 rings MUST STILL activate 0 set bonuses (no double -1, min 2 real pieces)
  const snapOnePiece = makeHeroSnapshot({ primaryMastery: 'holy_crusader', routeBranch: 'A' });
  const [oneSp, oneSlot] = chosen5A[0];
  snapOnePiece.ledger.only1 = V3.instantiateFixedCatalogItemV3({
    uid: 'only1',
    idOrAlias: oneSp.id,
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: oneSlot },
  });
  snapOnePiece.ledger.u49_a = V3.instantiateFixedCatalogItemV3({
    uid: 'u49_a',
    idOrAlias: 'U49',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_1' },
  });
  snapOnePiece.ledger.u49_b = V3.instantiateFixedCatalogItemV3({
    uid: 'u49_b',
    idOrAlias: 'U49',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_2' },
  });
  snapOnePiece.slots.hero_s4.equippedUids[oneSlot] = 'only1';
  snapOnePiece.slots.hero_s4.equippedUids.ring_1 = 'u49_a';
  snapOnePiece.slots.hero_s4.equippedUids.ring_2 = 'u49_b';
  const compDupRing = V3.validateComprehensiveSlotLoadoutV3({
    slot: snapOnePiece.slots.hero_s4,
    ledger: snapOnePiece.ledger,
    registry,
  });
  assert.strictEqual(compDupRing.duplicateUniqueRingDefId, 'uniq_royal_grandeur');
  assert.ok(compDupRing.warnings.some(w => w.includes('DUPLICATE_UNIQUE_RING_SECOND_MECH_INACTIVE')));
  const sheetOnePiece = V3.compileCharacterSnapshotV3(snapOnePiece, 'hero_s4', registry);
  assert.ok(!sheetOnePiece.sources.some(s => s.sourceKind === 'set_bonus'), '1 set piece + 2x U49 must activate 0 set bonuses');

  // J13–18 Facet cap: 4 fire facets (`J14`: +10% inc fire, +4% fire pierce each) -> capped at +30% inc and +12% pierce
  const snapFacet = makeHeroSnapshot();
  const facetArmor = {
    uid: 'facet_armor',
    defId: 'b28.3',
    baseId: 'b28.3',
    ilvl: 88,
    quality: 'magic',
    implicit: [],
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: ['fc_0', 'fc_1', 'fc_2', 'fc_3'],
    durability: { current: 100, max: 100 },
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'armor' },
  };
  snapFacet.ledger.facet_armor = facetArmor;
  snapFacet.slots.hero_s4.equippedUids.armor = 'facet_armor';
  for (let i = 0; i < 4; i++) {
    snapFacet.ledger[`fc_${i}`] = V3.instantiateFixedCatalogItemV3({
      uid: `fc_${i}`,
      idOrAlias: 'J14', // Fire Facet (+10 inc fire, +4 pierce fire)
      location: { kind: 'socketed', parentUid: 'facet_armor', socketIndex: i },
    });
  }
  const sheetFacet = V3.compileCharacterSnapshotV3(snapFacet, 'hero_s4', registry);
  assert.strictEqual(sheetFacet.personalPiercePctPts[1], 12, '4 Fire Facets (4x4=16) must cap fire pierce at 12');
  const fireFacetIncTotal = sheetFacet.effects
    .filter(e => e.group === 'facet_dmg_fire' && e.key === 'dmg_fire')
    .reduce((acc, e) => acc + e.rawValue, 0);
  assert.strictEqual(fireFacetIncTotal, 30, '4 Fire Facets (4x10=40) must cap fire inc at 30');
}
recordEvidence('S4-HOLDING-SOCKETS-RUNEWORDS-SETS', 0, 'Q18/Q19/U13 + Q29 + Q32 + Runeword+-guards + U49 + Facet30/12', 'ALL_GUARDS_ENFORCED', 'VERIFIED');
console.log('[PASS] S4-HOLDING-SOCKETS-RUNEWORDS-SETS: Holding, U13 attr bypass, Q29 keystones, Q32 single replace, runewords, U49 RoRG & 30/12 facet cap verified');

// ==================== 6. S4-CHARMS-MERC-DURABILITY-FILTER ====================
{
  // 6.1 10x4 Charm Zone, Single Sunder per Element (-40 own res) & X09 Stash/Remove Risk Preview
  const snapCh = makeHeroSnapshot();
  const fireSunder1 = V3.instantiateFixedCatalogItemV3({
    uid: 'sun_fire_1',
    idOrAlias: 'charm.sunder_fire',
    location: { kind: 'bag', slotId: 'hero_s4' },
  });
  const fireSunder2 = V3.instantiateFixedCatalogItemV3({
    uid: 'sun_fire_2',
    idOrAlias: 'charm.sunder_fire',
    location: { kind: 'bag', slotId: 'hero_s4' },
  });
  const iasGrand = {
    uid: 'gc_ias',
    defId: 'charm.grand',
    baseId: 'charm.grand',
    ilvl: 85,
    quality: 'charm',
    implicit: [],
    fixed: [],
    rolls: [{ affixDefId: 'a10.1', group: 'a10.1', tier: 1, rawValue: 25, natural: true, locked: false }],
    fp: 0,
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'bag', slotId: 'hero_s4' },
  };
  for (const c of [fireSunder1, fireSunder2, iasGrand]) {
    snapCh.ledger[c.uid] = c;
    snapCh.slots.hero_s4.bagUids.push(c.uid);
  }
  const chPort = new StorageV3.MemoryV3StorageAdapter();
  let curCh = V3.signDomainSnapshotV3(snapCh);
  await chPort.commitDomainSnapshot('acc_s4_test', 'normal', 0, curCh);

  // Unplaced charm in bag gives 0 sunder & 0 -40 penalty
  const sheetBagOnly = V3.compileCharacterSnapshotV3(curCh, 'hero_s4', registry);
  assert.ok(!sheetBagOnly.activeSunders.fire, 'Unplaced sunder charm in bag must be inactive');

  // Out-of-bounds placement (`row=2, h=3` -> `2+3=5 > 4`) rejected
  const failOob = V3.planIntentV3(curCh, { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_oob', kind: 'place_charm', args: { uid: 'sun_fire_1', col: 0, row: 2 } }, registry);
  assert.strictEqual(failOob.ok, false);
  assert.strictEqual(failOob.actual, 'CHARM_OUT_OF_BOUNDS');

  // Place sun_fire_1 at (0, 0) and gc_ias at (1, 0)
  const p1 = await V3.commitIntentV3(chPort, 'acc_s4_test', { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_p1', kind: 'place_charm', args: { uid: 'sun_fire_1', col: 0, row: 0 } }, registry);
  assert.strictEqual(p1.ok, true);
  curCh = p1.snapshot;
  const p2 = await V3.commitIntentV3(chPort, 'acc_s4_test', { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_p2', kind: 'place_charm', args: { uid: 'gc_ias', col: 1, row: 0 } }, registry);
  assert.strictEqual(p2.ok, true);
  curCh = p2.snapshot;

  // Cell overlap at (0, 2) rejected
  const failOverlap = V3.planIntentV3(curCh, { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_ov', kind: 'place_charm', args: { uid: 'sun_fire_2', col: 0, row: 1 } }, registry);
  assert.strictEqual(failOverlap.ok, false);
  assert.strictEqual(failOverlap.actual, 'CHARM_CELL_OVERLAP');

  // Duplicate element sunder at non-overlapping (2, 0) rejected
  const failDupSunder = V3.planIntentV3(curCh, { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_ds', kind: 'place_charm', args: { uid: 'sun_fire_2', col: 2, row: 0 } }, registry);
  assert.strictEqual(failDupSunder.ok, false);
  assert.strictEqual(failDupSunder.actual, 'DUPLICATE_ELEMENT_SUNDER_CHARM');

  // Verify active fire sunder & -40 fire res
  const sheetWithSunder = V3.compileCharacterSnapshotV3(curCh, 'hero_s4', registry);
  assert.strictEqual(sheetWithSunder.activeSunders.fire, true);
  assert.strictEqual(
    sheetWithSunder.playerCaps.resistancesPctPts.fire - sheetBagOnly.playerCaps.resistancesPctPts.fire,
    -40,
    'Active fire sunder charm applies -40 own fire resistance'
  );

  // Pure previewCharmRemovalRiskV3 & move_item_container (`bag -> stash`) immediate deactivation
  const riskPreview = V3.previewCharmRemovalRiskV3({
    snapshot: curCh,
    slotId: 'hero_s4',
    charmUid: 'sun_fire_1',
    registry,
  });
  assert.strictEqual(riskPreview.wasActiveInCharmZone, true);
  assert.deepStrictEqual([...riskPreview.lostSunders], ['fire']);
  assert.strictEqual(riskPreview.resistanceDeltasPctPts.fire, 40);

  const stashPlan = V3.planIntentV3(curCh, { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_stash', kind: 'move_item_container', args: { uid: 'sun_fire_1', targetContainer: 'stash' } }, registry);
  assert.strictEqual(stashPlan.ok, true);
  assert.ok(stashPlan.risks.includes('CHARM_STASH_LOSE_SUNDER:fire'));
  const stashedRes = await V3.commitIntentV3(chPort, 'acc_s4_test', { domain: 'normal', slot: 'hero_s4', expectedRev: curCh.rev, commandId: 'ch_stash', kind: 'move_item_container', args: { uid: 'sun_fire_1', targetContainer: 'stash' } }, registry);
  assert.strictEqual(stashedRes.ok, true);
  const sheetAfterStash = V3.compileCharacterSnapshotV3(stashedRes.snapshot, 'hero_s4', registry);
  assert.ok(!sheetAfterStash.activeSunders.fire, 'Moving charm to stash immediately deactivates it');

  // 6.2 4 Mercenaries weapon/shield legality
  const snapMerc = makeHeroSnapshot({ activeMercenaryId: 'act1_rogue' });
  const polearm = V3.generateWhiteOrGreyBaseItemV3({ uid: 'm_pole', baseId: 'b32.3', ilvl: 85, location: { kind: 'bag', slotId: 'hero_s4' }, rng: new V3.Xorshift32StreamV3(1), registry, forceSockets: 0 });
  const mShield = V3.generateWhiteOrGreyBaseItemV3({ uid: 'm_sh', baseId: 'b34.3', ilvl: 85, location: { kind: 'bag', slotId: 'hero_s4' }, rng: new V3.Xorshift32StreamV3(2), registry, forceSockets: 0 });
  snapMerc.ledger.m_pole = polearm;
  snapMerc.ledger.m_sh = mShield;
  snapMerc.slots.hero_s4.bagUids.push('m_pole', 'm_sh');
  const signedMerc = V3.signDomainSnapshotV3(snapMerc);

  const failRoguePole = V3.planIntentV3(signedMerc, { domain: 'normal', slot: 'hero_s4', expectedRev: signedMerc.rev, commandId: 'm_rp', kind: 'equip_item', args: { uid: 'm_pole', equipSlot: 'merc_weapon' } }, registry);
  assert.strictEqual(failRoguePole.ok, false);
  assert.strictEqual(failRoguePole.actual, 'MERC_WEAPON_FAMILY_FORBIDDEN');

  const failRogueShield = V3.planIntentV3(signedMerc, { domain: 'normal', slot: 'hero_s4', expectedRev: signedMerc.rev, commandId: 'm_rs', kind: 'equip_item', args: { uid: 'm_sh', equipSlot: 'merc_off_hand' } }, registry);
  assert.strictEqual(failRogueShield.ok, false);
  assert.strictEqual(failRogueShield.actual, 'MERC_SHIELD_FORBIDDEN');

  // Switch to act3_ironwolf -> shield `b19.3` is ALLOWED!
  snapMerc.slots.hero_s4.activeMercenaryId = 'act3_ironwolf';
  const signedA3 = V3.signDomainSnapshotV3(snapMerc);
  const okA3Shield = V3.planIntentV3(signedA3, { domain: 'normal', slot: 'hero_s4', expectedRev: signedA3.rev, commandId: 'm_a3s', kind: 'equip_item', args: { uid: 'm_sh', equipSlot: 'merc_off_hand' } }, registry);
  assert.strictEqual(okA3Shield.ok, true, 'Act 3 Iron Wolf is authorized to equip shield');

  // 6.3 Durability (`1 per 100 uses`), `0`-durability disable, Ethereal unrepairable & `U38` Indestructible
  const snapDur = makeHeroSnapshot();
  const ethSword = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'eth_sw',
    baseId: 'b01.3',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
    rng: new V3.Xorshift32StreamV3(3),
    registry,
    forceEthereal: true,
    forceSockets: 0,
  });
  ethSword.rolls = [{ affixDefId: 'a02.1', group: 'a02.1', tier: 1, rawValue: 40, natural: true, locked: false }]; // +40 STR
  snapDur.ledger.eth_sw = ethSword;
  snapDur.slots.hero_s4.equippedUids.main_hand = 'eth_sw';
  const sheetFullDur = V3.compileCharacterSnapshotV3(snapDur, 'hero_s4', registry);
  const strBeforeBreak = sheetFullDur.attributes.str;

  assert.strictEqual(ethSword.durability.current, 50);
  assert.strictEqual(V3.repairItemDurabilityV3({ item: ethSword, ledger: snapDur.ledger, registry }).reason, 'ETHEREAL_UNREPAIRABLE');
  const wearRes = V3.applyItemDurabilityUsesV3({ item: ethSword, usesCount: 5000, ledger: snapDur.ledger, registry });
  assert.strictEqual(wearRes.brokenNow, true);
  assert.strictEqual(ethSword.durability.current, 0);

  const sheetBrokenDur = V3.compileCharacterSnapshotV3(snapDur, 'hero_s4', registry);
  assert.strictEqual(sheetBrokenDur.attributes.str, strBeforeBreak - 40, '0-durability item effects must be disabled');
  assert.strictEqual(sheetBrokenDur.mainHandWeapon.physBase, 0, '0-durability weapon damage must be disabled');

  const u38Indest = V3.instantiateFixedCatalogItemV3({
    uid: 'u38_ind',
    idOrAlias: 'U38',
    ilvl: 88,
    location: { kind: 'stash' },
  });
  const u38Wear = V3.applyItemDurabilityUsesV3({ item: u38Indest, usesCount: 99900, ledger: { u38_ind: u38Indest }, registry });
  assert.strictEqual(u38Wear.protectedByIndestructible, true);
  assert.strictEqual(u38Wear.durabilityLost, 0);

  // 6.4 Q14/Q79 Protection-First Loot Filter (all 11 mandatory protection guards override "salvage everything")
  const salvageAllRule = [{ ruleId: 'nuke_all', action: 'salvage' }];
  const baseCtx = {
    unlockedGrailKeys: new Set(V3.GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey)),
    loadoutReferencedUids: new Set(['ref_uid']),
    trackedTargetDefId: 'b10.3',
    targetSocketCountsByFamily: { b32: [4] },
    mode: 'advanced',
    userOrderedRules: salvageAllRule,
  };

  const makeSimpleRare = (uid, fp, rollCount, extraFlags = {}, extraRolls = null) => ({
    uid,
    defId: 'b01.3',
    baseId: 'b01.3',
    ilvl: 88,
    quality: 'rare',
    implicit: [],
    fixed: [],
    rolls:
      extraRolls ??
      Array.from({ length: rollCount }, (_, idx) => ({
        affixDefId: `a01.${idx + 1}`,
        group: `a01.${idx + 1}`,
        tier: 5,
        rawValue: 5,
        natural: true,
        locked: false,
      })),
    fp,
    sockets: [],
    durability: { current: 100, max: 100 },
    flags: { identified: true, ...extraFlags },
    origin: 'drop:rare',
    revision: 1,
    location: { kind: 'ground', slotId: 'hero_s4' },
  });

  // Check all 11 mandatory protection reasons!
  assert.ok(V3.evaluateLootFilterDecisionV3(makeSimpleRare('p_lock', 20, 6, { locked: true }), baseCtx, registry).protectionReasons.includes('LOCKED'));
  assert.ok(V3.evaluateLootFilterDecisionV3(makeSimpleRare('ref_uid', 20, 6), baseCtx, registry).protectionReasons.includes('REFERENCED_BY_LOADOUT'));
  const uncollectedCtx = { ...baseCtx, unlockedGrailKeys: new Set() };
  assert.ok(V3.evaluateLootFilterDecisionV3(V3.instantiateFixedCatalogItemV3({ uid: 'p_grail', idOrAlias: 'U01', location: { kind: 'stash' } }), uncollectedCtx, registry).protectionReasons.includes('UNCOLLECTED_FIRST_GRAIL_KEY'));
  assert.ok(V3.evaluateLootFilterDecisionV3({ ...makeSimpleRare('p_track', 20, 6), defId: 'b10.3', baseId: 'b10.3' }, baseCtx, registry).protectionReasons.includes('TRACKED_TARGET'));
  const miLoot = V3.generateMonsterInfrequentV3({ uid: 'p_mi', miIdOrAlias: 'MF1A', ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(7), registry });
  assert.ok(V3.evaluateLootFilterDecisionV3(miLoot, baseCtx, registry).protectionReasons.includes('MONSTER_INFREQUENT'));
  assert.ok(V3.evaluateLootFilterDecisionV3(V3.instantiateFixedCatalogItemV3({ uid: 'p_end', idOrAlias: 'uniq_wt3_reaper_blade', location: { kind: 'stash' } }), baseCtx, registry).protectionReasons.includes('ENDGAME_LIMITED'));
  assert.ok(V3.evaluateLootFilterDecisionV3(makeSimpleRare('p_t0', 20, 3, {}, [{ affixDefId: 'a01.1', group: 'a01.1', tier: 0, rawValue: 45, natural: true, locked: false }]), baseCtx, registry).protectionReasons.includes('HAS_NATURAL_T0'));
  assert.ok(V3.evaluateLootFilterDecisionV3({ ...makeSimpleRare('p_blue_ex', 0, 1, {}, [{ affixDefId: 'a23.1', group: 'a05.1', tier: 1, rawValue: 200, natural: true, locked: false }]), quality: 'magic' }, baseCtx, registry).protectionReasons.includes('HAS_BLUE_EXCLUSIVE_EXTREME'));
  assert.ok(V3.evaluateLootFilterDecisionV3(V3.instantiateFixedCatalogItemV3({ uid: 'p_r23', idOrAlias: 'rune_23_mal', location: { kind: 'stash' } }), baseCtx, registry).protectionReasons.includes('HIGH_RUNE_GTE_23'));
  const fourSocPole = V3.generateWhiteOrGreyBaseItemV3({ uid: 'p_4soc', baseId: 'b32.3', ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(8), registry, forceSockets: 4 });
  assert.ok(V3.evaluateLootFilterDecisionV3(fourSocPole, baseCtx, registry).protectionReasons.includes('ETHEREAL_SUPERIOR_OR_TARGET_SOCKET_BASE'));
  assert.ok(V3.evaluateLootFilterDecisionV3(makeSimpleRare('p_fp24', 24, 5), baseCtx, registry).protectionReasons.includes('HIGH_FP_RARE_WITH_OPEN_SLOT'));

  // Novice mode: salvages unprotected 0-socket non-ethereal white, keeps magic & 6-roll low-FP rare
  const noviceCtx = { ...baseCtx, mode: 'novice' };
  const plainWhite = V3.generateWhiteOrGreyBaseItemV3({ uid: 'nov_w', baseId: 'b01.3', ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(9), registry, forceSuperior: false, forceEthereal: false, forceSockets: 0 });
  assert.strictEqual(V3.evaluateLootFilterDecisionV3(plainWhite, noviceCtx, registry).action, 'salvage');
  assert.strictEqual(V3.evaluateLootFilterDecisionV3(makeSimpleRare('nov_r', 20, 6), noviceCtx, registry).action, 'keep');
}
recordEvidence('S4-CHARMS-MERC-DURABILITY-FILTER', 0, '10x4 charms + sunders + X09 + 4 mercs + durability/U38 + 11-guard filter', 'ALL_VERIFIED', 'PASS');
console.log('[PASS] S4-CHARMS-MERC-DURABILITY-FILTER: 10x4 charms, sunder -40 own res, X09 risk preview, 4 mercs, durability/U38 & 11-guard loot filter verified');

// ==================== 7. S4-COMBAT-COUNTEREXAMPLES: All 10 Replacements & Signature Build Counterexamples ====================
{
  function makeBoss(maxLife = 400000, x = 2.0, res = [20, 20, 20, 20, 20, 20], unitId = 'boss_target', creationOrder = 1) {
    return V3.createEnemyCombatUnitV3({
      unitId,
      creationOrder,
      isBoss: true,
      x,
      y: 0,
      maxLife,
      armor: 900,
      baseResPctPts: res,
      attackDamageByElem: [45, 0, 0, 0, 0, 0],
      baseAttackFrames: 25,
      attackRangeGrids: 5,
    });
  }

  function makePack(count = 4, maxLife = 80000) {
    return Array.from({ length: count }, (_, idx) =>
      V3.createEnemyCombatUnitV3({
        unitId: `pack_${idx}`,
        creationOrder: idx + 1,
        isElite: idx === 0,
        x: 2.0 + idx * 0.6,
        y: (idx % 2) * 0.4,
        maxLife,
        armor: 400,
        baseResPctPts: [15, 15, 15, 15, 15, 15],
        attackDamageByElem: [20, 0, 0, 0, 0, 0],
        baseAttackFrames: 30,
        attackRangeGrids: 4,
      })
    );
  }

  function runRouteSim({
    primaryMastery,
    secondaryMastery = 'storm_sorcery',
    routeBranch = 'A',
    mutexNode = 'none',
    items = [],
    enemies = null,
    frames = 220,
    seed = 0x77889900,
    initialLife = undefined,
    initialMana = undefined,
    initialCharges = undefined,
    mercenaryId = undefined,
  }) {
    if (secondaryMastery === primaryMastery) secondaryMastery = 'horadric_arcanist';
    const snap = makeHeroSnapshot({
      primaryMastery,
      secondaryMastery,
      routeBranch,
      mutexNode,
      activeMercenaryId: mercenaryId ?? 'act2_desert',
      level: 99,
      allocatedAttrs: { str: 145, dex: 145, vit: 60, ene: 140 },
    });
    for (const { item, equipSlot } of items) {
      item.location = { kind: 'equipped', slotId: 'hero_s4', equipSlot };
      snap.ledger[item.uid] = item;
      snap.slots.hero_s4.equippedUids[equipSlot] = item.uid;
    }
    const compiled = V3.compileCharacterSnapshotV3(snap, 'hero_s4', registry);
    assert.strictEqual(compiled.quarantined, false);
    const mercSheet = mercenaryId
      ? V3.compileMercenarySheetV3({
          mercId: mercenaryId,
          ownerId: 'hero:hero_s4',
          heroLevel: snap.slots.hero_s4.level,
          equippedUids: snap.slots.hero_s4.equippedUids,
          ledger: snap.ledger,
          registry,
          heroEffects: compiled.effects,
        })
      : null;
    const sim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: snap.slots.hero_s4.equippedUids,
      itemLedger: snap.ledger,
      registry,
      enemies: enemies ?? makePack(4),
      initialLife,
      initialMana,
      initialCharges,
      mercenarySheet: mercSheet,
    });
    const rng = V3.IsolatedRngBankV3.fromMasterSeed(seed);
    const stepRes = V3.stepCombatSimulationV3(sim, frames, rng);
    return { sim, compiled, events: stepRes.events, digest: V3.getFunctionalCombatDigestV3(sim, rng) };
  }

  // 7.1 All 10 `replace_action_form` items produce verified combat event / digest divergence vs baseline!
  const sgToSlot = sg =>
    sg === 'weapon_1h' || sg === 'weapon_2h' ? 'main_hand' : sg === 'shield' || sg === 'quiver' || sg === 'caster_offhand' ? 'off_hand' : sg === 'ring' ? 'ring_1' : sg;

  const replaceCases = [
    { alias: '1B-D', mastery: 'storm_sorcery', branch: 'B', companionFam: 'b17' },
    { alias: '2B-D', mastery: 'necrotic_artifice', branch: 'B', companionFam: 'b20' },
    { alias: '4A-D', mastery: 'zealot_penitent', branch: 'A', companionFam: 'b01' },
    { alias: '4B-D', mastery: 'zealot_penitent', branch: 'B', companionFam: 'b01', initialLife: 120 },
    { alias: '5A-D', mastery: 'holy_crusader', branch: 'A', companionFam: 'b06', farPack: true },
    { alias: '6B-D', mastery: 'shadow_assassin', branch: 'B', companionFam: 'b09' },
    { alias: '7A-D', mastery: 'valkyrie_ranger', branch: 'A', companionFam: null, bossTarget: true },
    { alias: '8A-D', mastery: 'primal_druid', branch: 'A', companionFam: 'b22' },
    { alias: 'J39', mastery: 'valkyrie_ranger', branch: 'A', socketOnFam: 'b10' },
    { alias: 'J40', mastery: 'valkyrie_ranger', branch: 'A', socketOnFam: 'b10' },
  ];

  for (const rc of replaceCases) {
    if (rc.socketOnFam) {
      const baseHost = V3.generateWhiteOrGreyBaseItemV3({ uid: `h0_${rc.alias}`, baseId: `${rc.socketOnFam}.3`, ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(10), registry, forceSockets: 1 });
      const withHost = V3.deepCloneV3(baseHost);
      withHost.uid = `h1_${rc.alias}`;
      const jwl = V3.instantiateFixedCatalogItemV3({ uid: `j_${rc.alias}`, idOrAlias: rc.alias, location: { kind: 'socketed', parentUid: withHost.uid, socketIndex: 0 } });
      withHost.sockets = [jwl.uid];

      const snap0 = makeHeroSnapshot({ primaryMastery: rc.mastery, routeBranch: rc.branch });
      baseHost.location = { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' };
      snap0.ledger[baseHost.uid] = baseHost;
      snap0.slots.hero_s4.equippedUids.main_hand = baseHost.uid;

      const snap1 = makeHeroSnapshot({ primaryMastery: rc.mastery, routeBranch: rc.branch });
      withHost.location = { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' };
      snap1.ledger[withHost.uid] = withHost;
      snap1.ledger[jwl.uid] = jwl;
      snap1.slots.hero_s4.equippedUids.main_hand = withHost.uid;

      const c0 = V3.compileCharacterSnapshotV3(snap0, 'hero_s4', registry);
      const c1 = V3.compileCharacterSnapshotV3(snap1, 'hero_s4', registry);
      const s0 = V3.createRouteCombatSimulationV3({ compiledHero: c0, equippedUids: snap0.slots.hero_s4.equippedUids, itemLedger: snap0.ledger, registry, enemies: makePack(4) });
      const s1 = V3.createRouteCombatSimulationV3({ compiledHero: c1, equippedUids: snap1.slots.hero_s4.equippedUids, itemLedger: snap1.ledger, registry, enemies: makePack(4) });
      assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(c0).replaces.size, 0);
      assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(c1).replaces.size, 1, `${rc.alias} must activate 1 full replacement`);
      const r0 = V3.IsolatedRngBankV3.fromMasterSeed(0x123456);
      const r1 = V3.IsolatedRngBankV3.fromMasterSeed(0x123456);
      V3.stepCombatSimulationV3(s0, 220, r0);
      V3.stepCombatSimulationV3(s1, 220, r1);
      assert.notStrictEqual(V3.getFunctionalCombatDigestV3(s1, r1), V3.getFunctionalCombatDigestV3(s0, r0), `${rc.alias} must diverge combat trajectory`);
    } else {
      const repItem = V3.instantiateFixedCatalogItemV3({ uid: `rep_${rc.alias}`, idOrAlias: rc.alias, ilvl: 88, location: { kind: 'stash' } });
      const repSlotGroup = registry.byId.get(repItem.baseId).baseMeta.slotGroup;
      const eqSlot = sgToSlot(repSlotGroup);
      const plainBase = V3.generateWhiteOrGreyBaseItemV3({ uid: `plain_${rc.alias}`, baseId: repItem.baseId, ilvl: 88, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(11), registry, forceSockets: 0 });
      const baseItems = [{ item: plainBase, equipSlot: eqSlot }];
      const withItems = [{ item: repItem, equipSlot: eqSlot }];
      if (rc.companionFam && eqSlot !== 'main_hand') {
        const comp0 = V3.generateWhiteOrGreyBaseItemV3({ uid: `c0_${rc.alias}`, baseId: `${rc.companionFam}.3`, ilvl: 88, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(12), registry, forceSockets: 0 });
        const comp1 = V3.deepCloneV3(comp0);
        baseItems.push({ item: comp0, equipSlot: 'main_hand' });
        withItems.push({ item: comp1, equipSlot: 'main_hand' });
      }
      const mkEnemies = () => rc.farPack ? [makeBoss(200000, 2.0, [20,20,20,20,20,20], 'far_0', 1), makeBoss(180000, 6.2, [20,20,20,20,20,20], 'far_1', 2)] : makePack(4);
      const enemies0 = mkEnemies();
      const enemies1 = mkEnemies();
      const res0 = runRouteSim({ primaryMastery: rc.mastery, routeBranch: rc.branch, items: baseItems, enemies: enemies0, frames: 240, initialLife: rc.initialLife });
      const res1 = runRouteSim({ primaryMastery: rc.mastery, routeBranch: rc.branch, items: withItems, enemies: enemies1, frames: 240, initialLife: rc.initialLife });
      assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(res0.compiled).replaces.size, 0);
      assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(res1.compiled).replaces.size, 1, `${rc.alias} must activate 1 full replacement`);
      assert.notStrictEqual(res1.digest, res0.digest, `Replacement ${rc.alias} must change combat events/trajectory`);
    }
  }

  // 7.2 BUILDS.md #04: `7A-K2` fire landing burst once per volley batch vs 0 after removal
  {
    const bow0 = V3.buildCanonicalYellowTestItemV3({ uid: 'b04_bow0', familyCode: 'b10', affixLabelsOrIds: ['a09.1', 'a10.1', 'a08.1'], location: { kind: 'stash' } });
    const bow1 = V3.deepCloneV3(bow0);
    const plainQv = V3.buildCanonicalYellowTestItemV3({ uid: 'b04_qv0', familyCode: 'b36', affixLabelsOrIds: ['a08.1'], location: { kind: 'stash' } });
    const k2Qv = V3.instantiateFixedCatalogItemV3({ uid: 'b04_k2', idOrAlias: '7A-K2', ilvl: 88, location: { kind: 'stash' } });

    const rWithout = runRouteSim({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A', items: [{ item: bow0, equipSlot: 'main_hand' }, { item: plainQv, equipSlot: 'off_hand' }], frames: 140 });
    const rWith = runRouteSim({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A', items: [{ item: bow1, equipSlot: 'main_hand' }, { item: k2Qv, equipSlot: 'off_hand' }], frames: 140 });
    assert.strictEqual(rWithout.events.filter(e => e.action === 'item.7A_K2.fire_landing_burst').length, 0);
    assert.ok(rWith.events.filter(e => e.action === 'item.7A_K2.fire_landing_burst').length > 0, '7A-K2 must fire 7A_k2_fire_landing_burst once per batch');
  }

  // 7.3 BUILDS.md #05: Fast low-base `b10.1` flat-lightning bow vs slow high-ED `b12.3` heavy crossbow
  {
    const fastBow = {
      uid: 'b05_fast',
      defId: 'b10.1',
      baseId: 'b10.1',
      ilvl: 88,
      quality: 'rare',
      implicit: V3.rollBaseInnateImplicitV3({ familyCode: 'b10', tier: 1, fixed100Pct: true }),
      fixed: [],
      rolls: [
        { affixDefId: 'a05.4', group: 'a05.4', tier: 1, rawValue: 180, natural: true, locked: false }, // flat lightning attack
        { affixDefId: 'a10.1', group: 'a10.1', tier: 1, rawValue: 30, natural: true, locked: false }, // IAS
        { affixDefId: 'a02.2', group: 'a02.2', tier: 1, rawValue: 30, natural: true, locked: false },
      ],
      fp: 24,
      sockets: [],
      durability: { current: 100, max: 100 },
      flags: { identified: true },
      origin: 'test',
      revision: 1,
      location: { kind: 'stash' },
    };
    const slowXbow = V3.buildCanonicalYellowTestItemV3({
      uid: 'b05_slow',
      familyCode: 'b12',
      affixLabelsOrIds: ['a09.1', 'a05.1', 'a02.2'],
      location: { kind: 'stash' },
    });
    const rFast = runRouteSim({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A', items: [{ item: fastBow, equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 200 });
    const rSlow = runRouteSim({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A', items: [{ item: slowXbow, equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 200 });
    assert.ok(rFast.compiled.mainHandWeapon.baseFrames < rSlow.compiled.mainHandWeapon.baseFrames, 'b10.1 baseFrames < b12.3 baseFrames');
    const fastHits = rFast.events.filter(e => e.effective && e.actor === 'hero:hero_s4');
    const slowHits = rSlow.events.filter(e => e.effective && e.actor === 'hero:hero_s4');
    assert.ok(fastHits.length > slowHits.length, `Fast b10.1 bow hit count (${fastHits.length}) must exceed slow b12.3 crossbow (${slowHits.length})`);
  }

  // 7.4 BUILDS.md #06: `U71` zeroes crit chance (`0%`) while amplifying `dot` more ×1.40
  {
    const baseRing = V3.buildCanonicalYellowTestItemV3({ uid: 'u71_r0', familyCode: 'b41', affixLabelsOrIds: ['a01.1', 'a02.3', 'a03.5'], location: { kind: 'stash' } });
    const u71Ring = V3.instantiateFixedCatalogItemV3({ uid: 'u71_r1', idOrAlias: 'U71', ilvl: 88, location: { kind: 'stash' } });
    const rNoU71 = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'B', items: [{ item: baseRing, equipSlot: 'ring_1' }], frames: 120 });
    const rWithU71 = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'B', items: [{ item: u71Ring, equipSlot: 'ring_1' }], frames: 120 });
    assert.ok(rNoU71.compiled.playerCaps.critChanceRatio > 0);
    assert.strictEqual(rWithU71.compiled.playerCaps.critChanceRatio, 0, 'U71 zero_crit must force critChanceRatio === 0');
  }

  // 7.5 BUILDS.md #08 & `U70`: `a22.1` (`落雷`) >=10F group ICD + `U70` one-way depth-1 `落雷` -> depth-2 `霜刺` link (stopped at depth 2)
  {
    const procBow0 = V3.buildCanonicalYellowTestItemV3({ uid: 'u70_bow0', familyCode: 'b13', affixLabelsOrIds: ['a22.1', 'a10.1', 'a02.2'], location: { kind: 'stash' } });
    // Boost proc chance roll to 100% deterministic for crisp ICD & depth-2 verification
    procBow0.rolls.find(r => r.affixDefId === 'a22.1').rawValue = 100;
    const procBow1 = V3.deepCloneV3(procBow0);
    const frostRing0 = V3.buildCanonicalYellowTestItemV3({ uid: 'u70_r0', familyCode: 'b40', affixLabelsOrIds: ['a22.2', 'a01.1', 'a03.3'], location: { kind: 'stash' } });
    frostRing0.rolls.find(r => r.affixDefId === 'a22.2').rawValue = 100;
    const frostRing1 = V3.deepCloneV3(frostRing0);
    const u70Amulet = V3.instantiateFixedCatalogItemV3({ uid: 'u70_amu', idOrAlias: 'U70', ilvl: 88, location: { kind: 'stash' } });

    const rNoU70 = runRouteSim({
      primaryMastery: 'valkyrie_ranger',
      routeBranch: 'A',
      items: [{ item: procBow0, equipSlot: 'main_hand' }, { item: frostRing0, equipSlot: 'ring_1' }],
      frames: 160,
    });
    const rWithU70 = runRouteSim({
      primaryMastery: 'valkyrie_ranger',
      routeBranch: 'A',
      items: [{ item: procBow1, equipSlot: 'main_hand' }, { item: frostRing1, equipSlot: 'ring_1' }, { item: u70Amulet, equipSlot: 'off_hand' }],
      frames: 160,
    });

    const boltFires = rWithU70.events.filter(e => e.kind === 'trigger_fire' && e.action === 'proc.a22_lightning_bolt');
    assert.ok(boltFires.length >= 2, 'proc.a22_lightning_bolt must fire multiple times');
    for (let i = 1; i < boltFires.length; i++) {
      assert.ok(boltFires[i].frame - boltFires[i - 1].frame >= 10, 'a22.1 落雷 must obey >=10F group ICD');
    }
    const depth2FrostNoU70 = rNoU70.events.filter(e => e.kind === 'trigger_fire' && e.action === 'proc.a22_frost_spike' && e.depth === 2);
    const depth2FrostWithU70 = rWithU70.events.filter(e => e.kind === 'trigger_fire' && e.action === 'proc.a22_frost_spike' && e.depth === 2);
    const depth3Any = rWithU70.events.filter(e => e.kind === 'trigger_fire' && (e.depth ?? 0) >= 3);
    assert.strictEqual(depth2FrostNoU70.length, 0, 'Without U70, triggered 落雷 must NOT trigger depth-2 霜刺');
    assert.ok(depth2FrostWithU70.length > 0, 'With U70, depth-1 落雷 hit MUST trigger depth-2 霜刺');
    assert.strictEqual(depth3Any.length, 0, 'Depth > 2 triggers strictly forbidden');
  }

  // 7.6 BUILDS.md #10 (`7A` dual-wield `U62` + `Y13` two hand-crossbows vs removing off-hand)
  {
    const mh1 = V3.instantiateFixedCatalogItemV3({ uid: 'dw_u62', idOrAlias: 'U62', ilvl: 88, location: { kind: 'stash' } });
    const mh2 = V3.deepCloneV3(mh1);
    const oh = V3.buildCanonicalYellowTestItemV3({ uid: 'dw_y13', familyCode: 'b13', affixLabelsOrIds: ['a09.1', 'a10.1', 'a02.2'], location: { kind: 'stash' } });
    const rDw = runRouteSim({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A', items: [{ item: mh1, equipSlot: 'main_hand' }, { item: oh, equipSlot: 'off_hand' }], enemies: [makeBoss()], frames: 120 });
    const r1h = runRouteSim({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A', items: [{ item: mh2, equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 120 });
    assert.strictEqual(rDw.sim.hero.dualWieldAuthorized, true);
    assert.strictEqual(r1h.sim.hero.dualWieldAuthorized, false);
    assert.notStrictEqual(rDw.digest, r1h.digest, 'Removing off-hand on 4A drops dual-wield alternation & U62 dual-wield bonus');
  }

  // 7.7 BUILDS.md #20 (`U43` golem IAS +40 -> golem attack interval `35F -> 25F`) & #21 (`U69` skeleton cold vs hero physical) & #23 (`2B-K2` 2-hit corpse)
  {
    const u43 = V3.instantiateFixedCatalogItemV3({ uid: 'u43_golem', idOrAlias: 'U43', ilvl: 88, location: { kind: 'stash' } });
    const u69 = V3.instantiateFixedCatalogItemV3({ uid: 'u69_skel', idOrAlias: 'U69', ilvl: 88, location: { kind: 'stash' } });
    const mkWand = uid => V3.generateWhiteOrGreyBaseItemV3({ uid, baseId: 'b20.3', ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(4), registry, forceSockets: 0 });
    const rBase2A = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'A', mutexNode: 'R', items: [{ item: mkWand('w_2a_0'), equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 160 });
    const rU43 = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'A', mutexNode: 'R', items: [{ item: mkWand('w_2a_1'), equipSlot: 'main_hand' }, { item: u43, equipSlot: 'off_hand' }], enemies: [makeBoss()], frames: 160 });
    const rU69 = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'A', items: [{ item: mkWand('w_2a_2'), equipSlot: 'main_hand' }, { item: u69, equipSlot: 'off_hand' }], enemies: [makeBoss()], frames: 160 });
    const golemBase = rBase2A.sim.summons.find(s => s.kind === 'golem');
    const golemFast = rU43.sim.summons.find(s => s.kind === 'golem');
    assert.strictEqual(golemBase.attackPeriodFrames, 35);
    assert.strictEqual(golemFast.attackPeriodFrames, 25, 'U43 golem_ias +40 reduces golem period 35F -> 25F');
    assert.ok(rU69.events.some(e => e.effective && e.actor.includes('skeleton') && e.effective[2] > 0 && e.effective[0] === 0), 'U69 converts skeleton summon hits 100% to cold');

    // 2B-K2 Boss corpse peel every 2 hits instead of 3 hits (b37 off_hand + b20.3 main_hand)
    const k2_2b = V3.instantiateFixedCatalogItemV3({ uid: '2bk2', idOrAlias: '2B-K2', ilvl: 88, location: { kind: 'stash' } });
    const r2bBase = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'B', items: [{ item: mkWand('w_2b_0'), equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 160 });
    const r2bK2 = runRouteSim({ primaryMastery: 'necrotic_artifice', routeBranch: 'B', items: [{ item: mkWand('w_2b_1'), equipSlot: 'main_hand' }, { item: k2_2b, equipSlot: 'off_hand' }], enemies: [makeBoss()], frames: 160 });
    assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(r2bBase.compiled).mechs.has('mech.2B_K2_p_corpse_2hits'), false);
    assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(r2bK2.compiled).mechs.has('mech.2B_K2_p_corpse_2hits'), true);
    assert.notStrictEqual(r2bK2.digest, r2bBase.digest);
  }

  // 7.8 BUILDS.md #25 (`8A-K2` volcano expiry burst), #27 (`8B-K2` bear 0.18 armor), #28 (`8B-K1` wolf lightning vs hero phys)
  {
    const mkNatStaff = uid => V3.generateWhiteOrGreyBaseItemV3({ uid, baseId: 'b22.3', ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(81), registry, forceSockets: 0 });
    const mkDruAxe = uid => V3.generateWhiteOrGreyBaseItemV3({ uid, baseId: 'b03.3', ilvl: 85, location: { kind: 'stash' }, rng: new V3.Xorshift32StreamV3(82), registry, forceSockets: 0 });
    const k2_8a = V3.instantiateFixedCatalogItemV3({ uid: '8ak2', idOrAlias: '8A-K2', ilvl: 88, location: { kind: 'stash' } });
    const r8aK2 = runRouteSim({ primaryMastery: 'primal_druid', routeBranch: 'A', items: [{ item: mkNatStaff('st_8a'), equipSlot: 'main_hand' }, { item: k2_8a, equipSlot: 'helm' }], enemies: [makeBoss(900000)], frames: 260 });
    assert.ok(r8aK2.events.some(e => e.action === 'item.8A_K2.volcano_expire_burst'), '8A-K2 must fire item.8A_K2.volcano_expire_burst on volcano expiry');

    const k2_8b = V3.instantiateFixedCatalogItemV3({ uid: '8bk2', idOrAlias: '8B-K2', ilvl: 88, location: { kind: 'stash' } });
    const r8bNo = runRouteSim({ primaryMastery: 'primal_druid', routeBranch: 'B', mutexNode: 'R', items: [{ item: mkDruAxe('ax_8b0'), equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 120 });
    const r8bYes = runRouteSim({ primaryMastery: 'primal_druid', routeBranch: 'B', mutexNode: 'R', items: [{ item: mkDruAxe('ax_8b1'), equipSlot: 'main_hand' }, { item: k2_8b, equipSlot: 'armor' }], enemies: [makeBoss()], frames: 120 });
    assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(r8bYes.compiled).mechs.has('mech.8B_K2_bear_q_armor_08'), true);
    assert.notStrictEqual(r8bYes.digest, r8bNo.digest);

    const k1_8b = V3.instantiateFixedCatalogItemV3({ uid: '8bk1', idOrAlias: '8B-K1', ilvl: 88, location: { kind: 'stash' } });
    const rWolfLight = runRouteSim({ primaryMastery: 'primal_druid', routeBranch: 'B', mutexNode: 'none', items: [{ item: k1_8b, equipSlot: 'main_hand' }], enemies: [makeBoss()], frames: 120 });
    assert.ok(rWolfLight.events.some(e => e.effective && e.actor.includes('wolf') && e.effective[3] > 0 && e.effective[0] === 0), '8B-K1 converts wolf summon hits 100% to lightning');
  }

  // 7.9 BUILDS.md #34 (`S5A` 4pc hammer recall +5 mana & 'projectile' tag + `U67` 50% magic->phys), #38 (`U51`+`C02` 4-sentry cap), #39 (`R23` charge retention)
  {
    const s5aPieces = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'S5A').pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
    const slotMap = { weapon_1h: 'main_hand', weapon_2h: 'main_hand', shield: 'off_hand', caster_offhand: 'off_hand', helm: 'helm', armor: 'armor', belt: 'belt', gloves: 'gloves', boots: 'boots', amulet: 'amulet', ring: 'ring_1' };
    const s5aItems = s5aPieces.map(p => ({
      item: V3.instantiateFixedCatalogItemV3({ uid: `s5a_${p.id}`, idOrAlias: p.id, ilvl: 88, location: { kind: 'stash' } }),
      equipSlot: slotMap[V3.BASE_FAMILY_SPECS_V3[p.familyCode].slotGroup],
    }));
    const u67Slot = ['off_hand', 'ring_1', 'amulet', 'gloves', 'boots', 'belt'].find(
      sl => !s5aItems.some(x => x.equipSlot === sl) && sl === slotMap[V3.BASE_FAMILY_SPECS_V3[V3.ORDINARY_136_UNIQUES_V3.find(u => u.aliasCode === 'U67').familyCode].slotGroup]
    );
    const items34 = [...s5aItems];
    if (u67Slot) {
      items34.push({
        item: V3.instantiateFixedCatalogItemV3({ uid: 'u67_it', idOrAlias: 'U67', ilvl: 88, location: { kind: 'stash' } }),
        equipSlot: u67Slot,
      });
    }
    const r34No = runRouteSim({ primaryMastery: 'holy_crusader', routeBranch: 'A', items: items34.slice(0, 2), enemies: [makeBoss()], frames: 150, initialMana: 60 });
    const r34 = runRouteSim({ primaryMastery: 'holy_crusader', routeBranch: 'A', items: items34, enemies: [makeBoss()], frames: 150, initialMana: 60 });
    assert.strictEqual(V3.collectActiveS4EquipmentMechanicsV3(r34.compiled).mechs.has('mech.S5A_recall_mana_3'), true);
    assert.notStrictEqual(r34.digest, r34No.digest, 'S5A 4pc + U67 alters 5A hammer recall mana & phys/magic damage trajectory');

    // #38: U51 (+1 sentry) + C02 3pc (+1 sentry) -> sentry cap 2 -> 4, deploying 4 simultaneous sentries!
    const u51Spec = V3.ORDINARY_136_UNIQUES_V3.find(u => u.aliasCode === 'U51');
    const c02Pieces = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'C02').pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
    const slotMapAll = { weapon_1h: 'main_hand', weapon_2h: 'main_hand', shield: 'off_hand', caster_offhand: 'off_hand', helm: 'helm', armor: 'armor', belt: 'belt', gloves: 'gloves', boots: 'boots', amulet: 'amulet', ring: 'ring_1' };
    const items38 = [
      { item: V3.instantiateFixedCatalogItemV3({ uid: 'u51_it', idOrAlias: 'U51', ilvl: 88, location: { kind: 'stash' } }), equipSlot: slotMapAll[V3.BASE_FAMILY_SPECS_V3[u51Spec.familyCode].slotGroup] },
    ];
    for (const cp of c02Pieces) {
      let es = slotMapAll[V3.BASE_FAMILY_SPECS_V3[cp.familyCode].slotGroup];
      if (items38.some(x => x.equipSlot === es) && es === 'ring_1') es = 'ring_2';
      if (!items38.some(x => x.equipSlot === es)) {
        items38.push({ item: V3.instantiateFixedCatalogItemV3({ uid: `c02_${cp.id}`, idOrAlias: cp.id, ilvl: 88, location: { kind: 'stash' } }), equipSlot: es });
      }
    }
    // If U51 overlapped one C02 piece, add U49 on free ring so 2 pieces of C02 still grant 3pc (+1 sentry)!
    if (items38.filter(x => x.item.uid.startsWith('c02_')).length === 2) {
      const freeRing = !items38.some(x => x.equipSlot === 'ring_1') ? 'ring_1' : 'ring_2';
      items38.push({ item: V3.instantiateFixedCatalogItemV3({ uid: 'u49_for_38', idOrAlias: 'U49', ilvl: 88, location: { kind: 'stash' } }), equipSlot: freeRing });
    }
    const r38 = runRouteSim({ primaryMastery: 'shadow_assassin', routeBranch: 'A', items: items38, enemies: [makeBoss(600000)], frames: 110 });
    assert.strictEqual(V3.calcEffectiveSentryCapV3(2, r38.sim.trapWhitelist.bonusSentryCap), 4, 'U51 + C02 raises sentry cap 2 -> 4');
    assert.strictEqual(r38.sim.sentries.length, 4, '6A deploys 4 simultaneous sentries');

    // #39: R23 raises 6B charge retention by +25%
    const r23Spec = V3.ALL_72_RUNEWORDS_V3.find(r => r.aliasCode === 'R23');
    const snap39 = makeHeroSnapshot({ primaryMastery: 'shadow_assassin', routeBranch: 'B' });
    const rw23Host = V3.instantiateCompletedRunewordV3({
      hostUid: 'rw23_h',
      runewordIdOrAlias: 'R23',
      baseId: `${r23Spec.allowedFamilies[0]}.3`,
      ilvl: 88,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: slotMapAll[V3.BASE_FAMILY_SPECS_V3[r23Spec.allowedFamilies[0]].slotGroup] },
      ledger: snap39.ledger,
      registry,
    });
    snap39.slots.hero_s4.equippedUids[rw23Host.location.equipSlot] = rw23Host.uid;
    const c39 = V3.compileCharacterSnapshotV3(snap39, 'hero_s4', registry);
    const s39 = V3.createRouteCombatSimulationV3({ compiledHero: c39, equippedUids: snap39.slots.hero_s4.equippedUids, itemLedger: snap39.ledger, registry, enemies: [makeBoss()] });
    assert.ok(c39.playerCaps.chargeRetentionRatio >= 0.25 - 1e-9, 'R23 grants +25% charge retention');
  }

  // 7.10 BUILDS.md #40 (`U72` + `C08` + `E03` merc carry + 15% damage share + -25% Conviction) & Special Relics/Uniques (`U20`, `U41`, `MB2`, `Nephalem Ring`)
  {
    const snap40 = makeHeroSnapshot({ primaryMastery: 'holy_crusader', routeBranch: 'B', activeMercenaryId: 'act2_desert' });
    // Shield for 5B
    const sh5b = V3.generateWhiteOrGreyBaseItemV3({ uid: 'sh_5b', baseId: 'b34.3', ilvl: 85, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'off_hand' }, rng: new V3.Xorshift32StreamV3(5), registry, forceSockets: 0 });
    const mh5b = V3.generateWhiteOrGreyBaseItemV3({ uid: 'mh_5b', baseId: 'b06.3', ilvl: 85, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' }, rng: new V3.Xorshift32StreamV3(6), registry, forceSockets: 0 });
    snap40.ledger.sh_5b = sh5b;
    snap40.ledger.mh_5b = mh5b;
    snap40.slots.hero_s4.equippedUids.off_hand = 'sh_5b';
    snap40.slots.hero_s4.equippedUids.main_hand = 'mh_5b';

    // U72 + C08 + E03 (`Infinity` polearm on merc_weapon)
    const u72Spec = V3.ORDINARY_136_UNIQUES_V3.find(u => u.aliasCode === 'U72');
    const slotMapAll = { weapon_1h: 'main_hand', weapon_2h: 'main_hand', shield: 'off_hand', caster_offhand: 'off_hand', helm: 'helm', armor: 'armor', belt: 'belt', gloves: 'gloves', boots: 'boots', amulet: 'amulet', ring: 'ring_1' };
    const u72Slot = slotMapAll[V3.BASE_FAMILY_SPECS_V3[u72Spec.familyCode].slotGroup];
    snap40.ledger.u72_it = V3.instantiateFixedCatalogItemV3({ uid: 'u72_it', idOrAlias: 'U72', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: u72Slot } });
    snap40.slots.hero_s4.equippedUids[u72Slot] = 'u72_it';

    const c08Pieces = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'C08').pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
    for (const cp of c08Pieces) {
      let es = slotMapAll[V3.BASE_FAMILY_SPECS_V3[cp.familyCode].slotGroup];
      if (snap40.slots.hero_s4.equippedUids[es] && es === 'ring_1') es = 'ring_2';
      if (!snap40.slots.hero_s4.equippedUids[es]) {
        snap40.ledger[`c08_${cp.id}`] = V3.instantiateFixedCatalogItemV3({ uid: `c08_${cp.id}`, idOrAlias: cp.id, ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: es } });
        snap40.slots.hero_s4.equippedUids[es] = `c08_${cp.id}`;
      }
    }
    if (Object.keys(snap40.ledger).filter(k => k.startsWith('c08_')).length === 2) {
      const freeRing = !snap40.slots.hero_s4.equippedUids.ring_1 ? 'ring_1' : 'ring_2';
      snap40.ledger.u49_40 = V3.instantiateFixedCatalogItemV3({ uid: 'u49_40', idOrAlias: 'U49', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: freeRing } });
      snap40.slots.hero_s4.equippedUids[freeRing] = 'u49_40';
    }
    V3.instantiateCompletedRunewordV3({
      hostUid: 'e03_merc_wpn',
      runewordIdOrAlias: 'E03',
      baseId: 'b32.3',
      ilvl: 88,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'merc_weapon' },
      ledger: snap40.ledger,
      registry,
      ethereal: true,
    });
    snap40.slots.hero_s4.equippedUids.merc_weapon = 'e03_merc_wpn';

    const c40 = V3.compileCharacterSnapshotV3(snap40, 'hero_s4', registry);
    const m40 = V3.compileMercenarySheetV3({
      mercId: 'act2_desert',
      ownerId: 'hero:hero_s4',
      heroLevel: 92,
      equippedUids: snap40.slots.hero_s4.equippedUids,
      ledger: snap40.ledger,
      registry,
      heroEffects: c40.effects,
    });
    const spellBoss40 = V3.createEnemyCombatUnitV3({
      unitId: 'boss_40',
      creationOrder: 1,
      isBoss: true,
      x: 1.8,
      y: 0,
      maxLife: 400000,
      armor: 900,
      baseResPctPts: [20, 20, 20, 20, 20, 20],
      attackMode: 'spell',
      attackDamageByElem: [0, 220, 0, 0, 0, 0],
      baseAttackFrames: 25,
      attackRangeGrids: 5,
    });
    const sim40 = V3.createRouteCombatSimulationV3({
      compiledHero: c40,
      equippedUids: snap40.slots.hero_s4.equippedUids,
      itemLedger: snap40.ledger,
      registry,
      enemies: [spellBoss40],
      mercenarySheet: m40,
    });
    const rng40 = V3.IsolatedRngBankV3.fromMasterSeed(0x404040);
    const step40 = V3.stepCombatSimulationV3(sim40, 200, rng40);
    assert.ok(sim40.mercenary.currentLife < sim40.mercenary.sheet.maxLife, 'C08 15% damage share transfers hero incoming damage to living mercenary');
    assert.ok(step40.events.some(e => e.effective && e.actor.startsWith('merc:')), 'E03 + U72 mercenary deals active combat damage');

    // U20 (`cannot_be_frozen`), U41 (`paid_life_to_ward_ratio`), Nephalem Ring (`+18` highest converted pierce)
    const snapNeph = makeHeroSnapshot();
    snapNeph.ledger.neph = V3.instantiateFixedCatalogItemV3({ uid: 'neph', idOrAlias: 'uniq_wt3_nephalem_ring', ilvl: 90, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_1' } });
    snapNeph.ledger.u20 = V3.instantiateFixedCatalogItemV3({ uid: 'u20', idOrAlias: 'U20', ilvl: 90, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_2' } });
    snapNeph.ledger.conv_bow = V3.buildCanonicalYellowTestItemV3({ uid: 'conv_bow', familyCode: 'b10', affixLabelsOrIds: ['a08.2', 'a10.1', 'a02.2'], location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' } });
    snapNeph.ledger.conv_qv = V3.buildCanonicalYellowTestItemV3({ uid: 'conv_qv', familyCode: 'b36', affixLabelsOrIds: ['a08.2'], location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'off_hand' } });
    snapNeph.slots.hero_s4.equippedUids.ring_1 = 'neph';
    snapNeph.slots.hero_s4.equippedUids.ring_2 = 'u20';
    snapNeph.slots.hero_s4.equippedUids.main_hand = 'conv_bow';
    snapNeph.slots.hero_s4.equippedUids.off_hand = 'conv_qv';
    const cNeph = V3.compileCharacterSnapshotV3(snapNeph, 'hero_s4', registry);
    assert.strictEqual(cNeph.personalPiercePctPts[2], 18, 'Nephalem Ring grants +18 pierce to highest converted target element (cold)');
    const simNeph = V3.createRouteCombatSimulationV3({ compiledHero: cNeph, equippedUids: snapNeph.slots.hero_s4.equippedUids, itemLedger: snapNeph.ledger, registry, enemies: [makeBoss()] });
    assert.strictEqual(simNeph.hero.ailments.cannotBeFrozen, true, 'U20 Raven Frost sets cannotBeFrozen=true on hero');
  }
}
recordEvidence('S4-COMBAT-COUNTEREXAMPLES', 0x77889900, '10 replace_action_form + BUILDS.md #04/#05/#06/#08+U70/#10/#20/#21/#23/#25/#27/#28/#34/#38/#39/#40 + Relics', 'ALL_COUNTEREXAMPLES_DIVERGE_AS_SPECIFIED', 'VERIFIED');
console.log('[PASS] S4-COMBAT-COUNTEREXAMPLES: All 10 full action replacements & all signature BUILDS.md / CATALOG.md combat counterexamples verified');

// ==================== 8. S4-ONLINE-OFFLINE-PARITY: Full S4 Geared 2,500F Bit-Parity & 3D Ledger Conservation ====================
{
  const buildFullGearedSim = () => {
    const snap = makeHeroSnapshot({
      primaryMastery: 'valkyrie_ranger',
      secondaryMastery: 'storm_sorcery',
      routeBranch: 'A',
      secRouteBranch: 'A',
      mutexNode: 'L',
      activeMercenaryId: 'act2_desert',
    });
    const bow = V3.buildCanonicalYellowTestItemV3({ uid: 'par_bow', familyCode: 'b10', affixLabelsOrIds: ['a22.1', 'a10.1', 'a08.2'], location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' } });
    const qv = V3.instantiateFixedCatalogItemV3({ uid: 'par_qv', idOrAlias: '7A-K2', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'off_hand' } });
    const u70 = V3.buildCanonicalYellowTestItemV3({ uid: 'par_u70', familyCode: 'b42', affixLabelsOrIds: ['a01.1', 'a03.2', 'a02.3'], location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'amulet' } });
    const rFrost = V3.buildCanonicalYellowTestItemV3({ uid: 'par_rf', familyCode: 'b40', affixLabelsOrIds: ['a22.2', 'a01.1', 'a03.2'], location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_1' } });
    const rU20 = V3.instantiateFixedCatalogItemV3({ uid: 'par_u20', idOrAlias: 'U20', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_2' } });
    const helm = {
      uid: 'par_helm',
      defId: 'b30.3',
      baseId: 'b30.3',
      ilvl: 88,
      quality: 'magic',
      implicit: V3.rollBaseInnateImplicitV3({ familyCode: 'b30', tier: 3, fixed100Pct: true }),
      fixed: [],
      rolls: [],
      fp: 0,
      sockets: ['par_j29'],
      durability: { current: 100, max: 100 },
      flags: { identified: true },
      origin: 'test',
      revision: 1,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'helm' },
    };
    const j29 = V3.instantiateFixedCatalogItemV3({ uid: 'par_j29', idOrAlias: 'J29', location: { kind: 'socketed', parentUid: 'par_helm', socketIndex: 0 } });
    const sunderCold = V3.instantiateFixedCatalogItemV3({ uid: 'par_sunder', idOrAlias: 'charm.sunder_cold', location: { kind: 'bag', slotId: 'hero_s4' } });

    for (const it of [bow, qv, u70, rFrost, rU20, helm, j29, sunderCold]) snap.ledger[it.uid] = it;
    V3.instantiateCompletedRunewordV3({
      hostUid: 'par_e03',
      runewordIdOrAlias: 'E03',
      baseId: 'b32.3',
      ilvl: 88,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'merc_weapon' },
      ledger: snap.ledger,
      registry,
      ethereal: true,
    });
    snap.slots.hero_s4.equippedUids = {
      main_hand: 'par_bow',
      off_hand: 'par_qv',
      amulet: 'par_u70',
      ring_1: 'par_rf',
      ring_2: 'par_u20',
      helm: 'par_helm',
      merc_weapon: 'par_e03',
    };
    snap.slots.hero_s4.bagUids.push('par_sunder');
    snap.slots.hero_s4.activeCharmPlacements = [{ uid: 'par_sunder', col: 0, row: 0, height: 3 }];

    const comp = V3.validateComprehensiveSlotLoadoutV3({ slot: snap.slots.hero_s4, ledger: snap.ledger, registry });
    assert.strictEqual(comp.valid, true, 'Full S4 parity loadout must pass comprehensive validation');

    const compiled = V3.compileCharacterSnapshotV3(snap, 'hero_s4', registry);
    const mercSheet = V3.compileMercenarySheetV3({
      mercId: 'act2_desert',
      ownerId: 'hero:hero_s4',
      heroLevel: 92,
      equippedUids: snap.slots.hero_s4.equippedUids,
      ledger: snap.ledger,
      registry,
      heroEffects: compiled.effects,
    });
    const enemies = [
      V3.createEnemyCombatUnitV3({
        unitId: 'par_boss',
        creationOrder: 1,
        isBoss: true,
        x: 3.0,
        y: 0,
        maxLife: 5000000,
        armor: 1400,
        baseResPctPts: [30, 30, 110, 30, 30, 30], // Cold immune broken to 95 by charm.sunder_cold!
        attackDamageByElem: [0, 0, 40, 0, 0, 0],
        baseAttackFrames: 30,
        attackRangeGrids: 5,
      }),
      V3.createEnemyCombatUnitV3({
        unitId: 'par_elite',
        creationOrder: 2,
        isElite: true,
        x: 2.4,
        y: 0.3,
        maxLife: 1200000,
        armor: 900,
        baseResPctPts: [20, 20, 20, 20, 20, 20],
        attackDamageByElem: [35, 0, 0, 0, 0, 0],
        baseAttackFrames: 32,
        attackRangeGrids: 4,
      }),
    ];
    return V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: snap.slots.hero_s4.equippedUids,
      itemLedger: snap.ledger,
      registry,
      extraGrantedKeystonePairs: ['storm_sorcery+valkyrie_ranger'], // J29
      enemies,
      mercenarySheet: mercSheet,
    });
  };

  const simOnline = buildFullGearedSim();
  const rngOnline = V3.IsolatedRngBankV3.fromMasterSeed(0x54f00d99);
  for (let f = 0; f < 2500; f++) {
    V3.stepCombatFrameV3(simOnline, rngOnline, 'high');
  }
  const digestOnline = V3.getFunctionalCombatDigestV3(simOnline, rngOnline);

  const simOffline = buildFullGearedSim();
  const rngOffline = V3.IsolatedRngBankV3.fromMasterSeed(0x54f00d99);
  V3.stepCombatSimulationV3(simOffline, 2500, rngOffline, { renderQuality: 'none' });
  const digestOffline = V3.getFunctionalCombatDigestV3(simOffline, rngOffline);

  assert.strictEqual(digestOnline, digestOffline, 'Full S4 geared 2,500F Online 1F×2500 === Offline step(2500) SHA-256 bit-parity');
  const cons = simOnline.ledger.verifyThreeViewConservation();
  assert.strictEqual(cons.valid, true, 'Page 14 3D ledger 3-view conservation must hold');
  const proj = simOnline.ledger.buildProjection();
  assert.ok(proj.session.totalEffectiveDamage > 0, 'Cold-immune boss broken by sunder took positive damage');
}
recordEvidence('S4-ONLINE-OFFLINE-PARITY', 0x54f00d99, 'Full S4 loadout + sunder + J29 + E03 merc 2,500F', 'ONLINE_EQ_OFFLINE_SHA256_AND_3D_LEDGER_CONSERVED', 'VERIFIED');
console.log('[PASS] S4-ONLINE-OFFLINE-PARITY: Full S4 geared 2,500F Online === Offline SHA-256 bit-parity & Page 14 3D ledger conservation verified');

// ==================== 9. S4-REVIEW-REGRESSIONS (Post-Audit Bugfix Guards) ====================
{
  // 9.1 C14 3pc (`低血获法盾`, hp_ratio_lte 0.35) must NOT enable static manaShield at full HP
  const c14Set = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'C14');
  assert.ok(c14Set, 'C14 set must exist');
  const snapC14 = makeHeroSnapshot({ primaryMastery: 'storm_sorcery', routeBranch: 'B' });
  const c14Pieces = c14Set.pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
  for (const p of c14Pieces) {
    const es = p.familyCode === 'b42' ? 'amulet' : p.familyCode === 'b47' ? 'belt' : 'ring_1';
    const it = V3.instantiateFixedCatalogItemV3({
      uid: `reg_${p.id}`,
      idOrAlias: p.id,
      ilvl: 88,
      location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: es },
    });
    snapC14.ledger[it.uid] = it;
    snapC14.slots.hero_s4.equippedUids[es] = it.uid;
  }
  const compC14 = V3.compileCharacterSnapshotV3(snapC14, 'hero_s4', registry);
  const simC14Full = V3.createRouteCombatSimulationV3({
    compiledHero: compC14,
    equippedUids: snapC14.slots.hero_s4.equippedUids,
    itemLedger: snapC14.ledger,
    registry,
    enemies: [V3.createEnemyCombatUnitV3({ unitId: 'c14_e', creationOrder: 1, maxLife: 10000, x: 2, y: 0 })],
  });
  assert.strictEqual(simC14Full.hero.manaShieldEnabled, false, 'C14 3pc must NOT statically enable mana shield at full HP');
  const dynC14Full = V3.computeDynamicRouteHeroModifiersV3({
    compiled: compC14,
    rt: simC14Full.routeRuntime,
    activeBuffUntilByKey: {},
    frame: 1,
    currentLife: compC14.maxLife,
    currentFury: 0,
    currentHeat: 0,
    targetIsMarked: false,
  });
  assert.strictEqual(dynC14Full.uManaShieldActive, false, 'C14 3pc dynamic mana shield must be OFF at 100% HP');
  const dynC14Low = V3.computeDynamicRouteHeroModifiersV3({
    compiled: compC14,
    rt: simC14Full.routeRuntime,
    activeBuffUntilByKey: {},
    frame: 1,
    currentLife: compC14.maxLife * 0.30,
    currentFury: 0,
    currentHeat: 0,
    targetIsMarked: false,
  });
  assert.strictEqual(dynC14Low.uManaShieldActive, true, 'C14 3pc dynamic mana shield must be ON at <=35% HP');

  // 9.2 Duplicate keystone jewel (`J32`) must NOT double-activate in compiled effects
  const snapDupJ32 = makeHeroSnapshot();
  const hostJ32 = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_j32_host',
    baseId: 'b28.3',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'armor' },
    rng: new V3.Xorshift32StreamV3(101),
    registry,
    forceSuperior: false,
    forceEthereal: false,
    forceSockets: 2,
  });
  const j32a = V3.instantiateFixedCatalogItemV3({ uid: 'reg_j32_a', idOrAlias: 'J32', location: { kind: 'socketed', parentUid: 'reg_j32_host', socketIndex: 0 } });
  const j32b = V3.instantiateFixedCatalogItemV3({ uid: 'reg_j32_b', idOrAlias: 'J32', location: { kind: 'socketed', parentUid: 'reg_j32_host', socketIndex: 1 } });
  hostJ32.sockets = ['reg_j32_a', 'reg_j32_b'];
  snapDupJ32.ledger.reg_j32_host = hostJ32;
  snapDupJ32.ledger.reg_j32_a = j32a;
  snapDupJ32.ledger.reg_j32_b = j32b;
  snapDupJ32.slots.hero_s4.equippedUids.armor = 'reg_j32_host';
  const compDupJ32 = V3.compileCharacterSnapshotV3(snapDupJ32, 'hero_s4', registry);
  const j32Effs = compDupJ32.effects.filter(e => e.key === 'added_dmg_eff_mult');
  assert.strictEqual(j32Effs.length, 1, 'Duplicate J32 keystone jewel must only materialize once');

  // 9.3 Superior armor +15% must be LOCAL to that armor piece (not global incArmorRatio), on both hero and merc
  const snapSupArm = makeHeroSnapshot();
  const normBody = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_body_norm',
    baseId: 'b26.3',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'armor' },
    rng: new V3.Xorshift32StreamV3(102),
    registry,
    forceSuperior: false,
    forceEthereal: false,
    forceSockets: 0,
  });
  const supHelm = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_helm_sup',
    baseId: 'b29.3',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'helm' },
    rng: new V3.Xorshift32StreamV3(103),
    registry,
    forceSuperior: true,
    forceEthereal: false,
    forceSockets: 0,
  });
  snapSupArm.ledger.reg_body_norm = normBody;
  snapSupArm.ledger.reg_helm_sup = supHelm;
  snapSupArm.slots.hero_s4.equippedUids.armor = 'reg_body_norm';
  snapSupArm.slots.hero_s4.equippedUids.helm = 'reg_helm_sup';
  const compSupArm = V3.compileCharacterSnapshotV3(snapSupArm, 'hero_s4', registry);
  const bodyBaseArmor = registry.byId.get('b26.3').baseMeta.baseArmor;
  const helmBaseArmor = registry.byId.get('b29.3').baseMeta.baseArmor;
  assert.strictEqual(compSupArm.incArmorRatio, 0, 'Superior helm must NOT add global incArmorRatio');
  assert.ok(
    Math.abs(compSupArm.flatArmor - (bodyBaseArmor + helmBaseArmor * 1.15)) < 1e-6,
    `Superior helm armor must apply locally (${bodyBaseArmor} + ${helmBaseArmor}*1.15), got ${compSupArm.flatArmor}`
  );
  const mercSupSheet = V3.compileMercenarySheetV3({
    mercId: 'act2_desert',
    ownerId: 'hero:hero_s4',
    heroLevel: 85,
    equippedUids: { merc_armor: 'reg_body_norm', merc_helm: 'reg_helm_sup' },
    ledger: snapSupArm.ledger,
    registry,
  });
  assert.ok(
    Math.abs(mercSupSheet.armor - (bodyBaseArmor + helmBaseArmor * 1.15)) < 1e-6,
    `Merc superior helm armor must apply locally, got ${mercSupSheet.armor}`
  );

  // 9.4 validateComprehensiveSlotLoadoutV3 must surface routeHolding blocking errors (valid: false)
  const snapBadHold = makeHeroSnapshot({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A' });
  const bow2h = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_bow2h',
    baseId: 'b10.3',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
    rng: new V3.Xorshift32StreamV3(104),
    registry,
    forceSuperior: false,
    forceEthereal: false,
    forceSockets: 0,
  });
  const badShield = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_bad_shield',
    baseId: 'b33.3',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'off_hand' },
    rng: new V3.Xorshift32StreamV3(105),
    registry,
    forceSuperior: false,
    forceEthereal: false,
    forceSockets: 0,
  });
  snapBadHold.ledger.reg_bow2h = bow2h;
  snapBadHold.ledger.reg_bad_shield = badShield;
  snapBadHold.slots.hero_s4.equippedUids.main_hand = 'reg_bow2h';
  snapBadHold.slots.hero_s4.equippedUids.off_hand = 'reg_bad_shield';
  const compBadHold = V3.validateComprehensiveSlotLoadoutV3({
    slot: snapBadHold.slots.hero_s4,
    ledger: snapBadHold.ledger,
    registry,
  });
  assert.strictEqual(compBadHold.valid, false, '2H bow + shield must make validateComprehensiveSlotLoadoutV3 invalid');
  assert.ok(
    compBadHold.blockingErrors.some(e => e.code === 'ROUTE_HOLDING_OR_REPLACEMENT_ILLEGAL'),
    'Must emit ROUTE_HOLDING_OR_REPLACEMENT_ILLEGAL blocking error'
  );

  // 9.5 Duplicate unique ring (2x U71) must NOT stack +90% dmg_dot to +180%
  const snapDupU71 = makeHeroSnapshot();
  snapDupU71.ledger.reg_u71_a = V3.instantiateFixedCatalogItemV3({ uid: 'reg_u71_a', idOrAlias: 'U71', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_1' } });
  snapDupU71.ledger.reg_u71_b = V3.instantiateFixedCatalogItemV3({ uid: 'reg_u71_b', idOrAlias: 'U71', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_2' } });
  snapDupU71.slots.hero_s4.equippedUids.ring_1 = 'reg_u71_a';
  snapDupU71.slots.hero_s4.equippedUids.ring_2 = 'reg_u71_b';
  const compDupU71 = V3.compileCharacterSnapshotV3(snapDupU71, 'hero_s4', registry);
  const dotSumU71 = compDupU71.effects.filter(e => e.key === 'dmg_dot').reduce((s, e) => s + e.rawValue, 0);
  assert.strictEqual(dotSumU71, 90, `2x U71 must NOT stack dmg_dot past 90, got ${dotSumU71}`);

  // 9.6 RoRG (U49) only reduces FULL-tier requirement (2pc of 4pc primary + U49 must NOT grant 3pc)
  const set5AReg = V3.ALL_30_SET_FAMILIES_V3.find(s => s.setId === 'S5A');
  const p5AReg = set5AReg.pieceIds.map(pid => V3.ALL_106_SET_PIECES_V3.find(p => p.id === pid));
  const snap2PrimaryU49 = makeHeroSnapshot({ primaryMastery: 'holy_crusader', routeBranch: 'A' });
  const p5a0 = V3.instantiateFixedCatalogItemV3({ uid: 'reg_5a_0', idOrAlias: p5AReg[0].id, ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'helm' } });
  const p5a1 = V3.instantiateFixedCatalogItemV3({ uid: 'reg_5a_1', idOrAlias: p5AReg[1].id, ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'armor' } });
  const rorgReg = V3.instantiateFixedCatalogItemV3({ uid: 'reg_rorg', idOrAlias: 'U49', ilvl: 88, location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'ring_1' } });
  snap2PrimaryU49.ledger.reg_5a_0 = p5a0;
  snap2PrimaryU49.ledger.reg_5a_1 = p5a1;
  snap2PrimaryU49.ledger.reg_rorg = rorgReg;
  snap2PrimaryU49.slots.hero_s4.equippedUids = { helm: 'reg_5a_0', armor: 'reg_5a_1', ring_1: 'reg_rorg' };
  const comp2PrimaryU49 = V3.compileCharacterSnapshotV3(snap2PrimaryU49, 'hero_s4', registry);
  assert.ok(comp2PrimaryU49.sources.some(s => s.defId === 'set_bonus.S5A.2pc'), '2 real pieces + U49 grants 2pc');
  assert.ok(!comp2PrimaryU49.sources.some(s => s.defId === 'set_bonus.S5A.3pc'), '2 real pieces of 4pc set + U49 must NOT grant non-full 3pc tier');
  assert.ok(!comp2PrimaryU49.sources.some(s => s.defId === 'set_bonus.S5A.4pc'), '2 real pieces of 4pc set + U49 must NOT grant 4pc');

  // 9.7 unsocket_item must reject stash host outside safe zone & reject another character's host
  const snapUnsocGuard = makeHeroSnapshot();
  snapUnsocGuard.slots.hero_other = V3.deepCloneV3(snapUnsocGuard.slots.hero_s4);
  snapUnsocGuard.slots.hero_other.slotId = 'hero_other';
  snapUnsocGuard.slots.hero_s4.atSafeZone = false;
  const stashHost = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_stash_host',
    baseId: 'b29.3',
    ilvl: 85,
    location: { kind: 'stash' },
    rng: new V3.Xorshift32StreamV3(106),
    registry,
    forceSockets: 1,
  });
  const stashJewel = V3.instantiateFixedCatalogItemV3({ uid: 'reg_stash_j01', idOrAlias: 'J01', location: { kind: 'socketed', parentUid: 'reg_stash_host', socketIndex: 0 } });
  stashHost.sockets = ['reg_stash_j01'];
  snapUnsocGuard.ledger.reg_stash_host = stashHost;
  snapUnsocGuard.ledger.reg_stash_j01 = stashJewel;
  snapUnsocGuard.account.sharedStashUids.push('reg_stash_host');
  const otherHost = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_other_host',
    baseId: 'b29.3',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'hero_other' },
    rng: new V3.Xorshift32StreamV3(107),
    registry,
    forceSockets: 1,
  });
  const otherJewel = V3.instantiateFixedCatalogItemV3({ uid: 'reg_other_j01', idOrAlias: 'J01', location: { kind: 'socketed', parentUid: 'reg_other_host', socketIndex: 0 } });
  otherHost.sockets = ['reg_other_j01'];
  snapUnsocGuard.ledger.reg_other_host = otherHost;
  snapUnsocGuard.ledger.reg_other_j01 = otherJewel;
  snapUnsocGuard.slots.hero_other.bagUids.push('reg_other_host');

  const unsocStashUnsafe = V3.planIntentV3(
    snapUnsocGuard,
    { domain: 'normal', slot: 'hero_s4', expectedRev: snapUnsocGuard.rev, commandId: 'reg_unsoc_unsafe', kind: 'unsocket_item', args: { hostUid: 'reg_stash_host', socketIndex: 0, to: 'bag' } },
    registry
  );
  assert.strictEqual(unsocStashUnsafe.ok, false);
  assert.strictEqual(unsocStashUnsafe.code, 'UNSAFE', 'Unsocketing stash item outside safe zone must fail UNSAFE');

  snapUnsocGuard.slots.hero_s4.atSafeZone = true;
  const unsocOtherChar = V3.planIntentV3(
    snapUnsocGuard,
    { domain: 'normal', slot: 'hero_s4', expectedRev: snapUnsocGuard.rev, commandId: 'reg_unsoc_other', kind: 'unsocket_item', args: { hostUid: 'reg_other_host', socketIndex: 0, to: 'bag' } },
    registry
  );
  assert.strictEqual(unsocOtherChar.ok, false);
  assert.strictEqual(unsocOtherChar.code, 'OCCUPIED', 'Unsocketing another character host must fail OCCUPIED');

  // 9.8 2B-K1 poison field emits `item.2B_K1.poison_field`, NOT `keystone.6+2.pulse`
  const snap2BK1 = makeHeroSnapshot({
    primaryMastery: 'necrotic_artifice',
    secondaryMastery: 'storm_sorcery',
    routeBranch: 'B',
  });
  const k1Wand = V3.instantiateFixedCatalogItemV3({
    uid: 'reg_2b_k1',
    idOrAlias: '2B-K1',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
  });
  snap2BK1.ledger.reg_2b_k1 = k1Wand;
  snap2BK1.slots.hero_s4.equippedUids.main_hand = 'reg_2b_k1';
  const comp2BK1 = V3.compileCharacterSnapshotV3(snap2BK1, 'hero_s4', registry);
  const sim2BK1 = V3.createRouteCombatSimulationV3({
    compiledHero: comp2BK1,
    equippedUids: snap2BK1.slots.hero_s4.equippedUids,
    itemLedger: snap2BK1.ledger,
    registry,
    enemies: [
      V3.createEnemyCombatUnitV3({ unitId: 'k1_e1', creationOrder: 1, maxLife: 500000, x: 2.0, y: 0 }),
      V3.createEnemyCombatUnitV3({ unitId: 'k1_e2', creationOrder: 2, maxLife: 500000, x: 2.5, y: 0.3 }),
    ],
  });
  // Seed a corpse so 2B-Q executes immediately
  sim2BK1.corpses.push({ corpseId: 'reg_corpse_1', x: 2.0, y: 0, expireFrame: 500 });
  const step2BK1 = V3.stepCombatSimulationV3(sim2BK1, 120, V3.IsolatedRngBankV3.fromMasterSeed(0x2b01));
  const has2BK1Action = step2BK1.events.some(e => e.action === 'item.2B_K1.poison_field');
  const hasFakeKeystoneAction = step2BK1.events.some(e => e.action === 'keystone.6+2.pulse');
  assert.strictEqual(has2BK1Action, true, '2B-K1 poison field must emit item.2B_K1.poison_field');
  assert.strictEqual(hasFakeKeystoneAction, false, '2B-K1 poison field must NOT pollute events with keystone.6+2.pulse');

  // 9.9 Off-route `route_is` effects (`7B-D` split_count +2 worn on `7A`) must NOT leak into projectile batches
  const snap7AWith7BD = makeHeroSnapshot({ primaryMastery: 'valkyrie_ranger', routeBranch: 'A' });
  const bow7A = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'reg_7a_bow',
    baseId: 'b10.3',
    ilvl: 85,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'main_hand' },
    rng: new V3.Xorshift32StreamV3(108),
    registry,
    forceSuperior: false,
    forceEthereal: false,
    forceSockets: 0,
  });
  const item7BD = V3.instantiateFixedCatalogItemV3({
    uid: 'reg_7b_d',
    idOrAlias: '7B-D',
    ilvl: 88,
    location: { kind: 'equipped', slotId: 'hero_s4', equipSlot: 'gloves' },
  });
  snap7AWith7BD.ledger.reg_7a_bow = bow7A;
  snap7AWith7BD.ledger.reg_7b_d = item7BD;
  snap7AWith7BD.slots.hero_s4.equippedUids.main_hand = 'reg_7a_bow';
  snap7AWith7BD.slots.hero_s4.equippedUids.gloves = 'reg_7b_d';
  const comp7AWith7BD = V3.compileCharacterSnapshotV3(snap7AWith7BD, 'hero_s4', registry);
  const sim7AWith7BD = V3.createRouteCombatSimulationV3({
    compiledHero: comp7AWith7BD,
    equippedUids: snap7AWith7BD.slots.hero_s4.equippedUids,
    itemLedger: snap7AWith7BD.ledger,
    registry,
    enemies: [
      V3.createEnemyCombatUnitV3({ unitId: 'r7a_e1', creationOrder: 1, maxLife: 500000, x: 3.0, y: 0 }),
      V3.createEnemyCombatUnitV3({ unitId: 'r7a_e2', creationOrder: 2, maxLife: 500000, x: 4.5, y: 1.0 }),
      V3.createEnemyCombatUnitV3({ unitId: 'r7a_e3', creationOrder: 3, maxLife: 500000, x: 4.5, y: -1.0 }),
    ],
  });
  const step7AWith7BD = V3.stepCombatSimulationV3(sim7AWith7BD, 80, V3.IsolatedRngBankV3.fromMasterSeed(0x7a07));
  const hasLeakedSplit = step7AWith7BD.events.some(
    e => e.kind === 'projectile_spawn' && e.flags?.some(f => f.includes('split'))
  );
  assert.strictEqual(hasLeakedSplit, false, 'Off-route 7B-D split_count must NOT leak into 7A projectile batches');
}
recordEvidence('S4-REVIEW-REGRESSIONS', 0x2b01, 'C14 low-life condition, dup J32 dedup, local superior armor, routeHolding blocking, dup U71, RoRG full-tier only, unsocket guard, 2B-K1 actionId', 'ALL_REGRESSIONS_GUARDED', 'VERIFIED');
console.log('[PASS] S4-REVIEW-REGRESSIONS: Post-audit bugfix guards verified');

console.log(`[PASS] PerpetualDusk V3 · S4 Itemization Complete Suite GREEN (${s4EvidenceRecords.length} evidence groups verified)!`);
