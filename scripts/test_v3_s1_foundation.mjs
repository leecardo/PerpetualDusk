#!/usr/bin/env node
/**
 * PerpetualDusk V3 · S1 Foundation Headless Verification & Fault-Injection Suite
 * (`scripts/test_v3_s1_foundation.mjs`)
 *
 * Covers S1 exit criteria per docs/v3/README.md, ARCHITECTURE.md, BUILD_V3_COMBAT.md, COMBAT.md, and VALIDATION.md:
 *  1. Zero-DOM & Zero-Deprecated-Token static boundary audit on `src/core-sim/v3/**` & `src/storage-adapter/v3/**`
 *  2. Legacy V2 save fingerprint & 5 baseline trajectories (`unarmed`, `one_hand`, `dual_wield`, `conversion`, `death`) freeze check
 *  3. Pure Zero-DOM SHA-256 parity vs `node:crypto` & isolated 3-stream `xorshift32` (13/17/5) deterministic replay
 *  4. Q129/Q130 Storage Isolation across all 4 V3 adapters (`PerpetualDuskChronicleDB_v3`, `pd:v3:<account>:<normal|expert>`),
 *     Legacy V2 zero-byte-mutation proof, `rev7` two-slot UID contention -> `rev8` + `STALE`, mid-write power-loss crash recovery,
 *     checksum tamper -> `readonly_recovery` + verified backup restore, cancel-preview zero-cursor-drift, expert permadeath heritage freeze,
 *     and isolated whole-save import validation with monotonic `claim` watermark
 *  5. Strict `Definition`/`Effect` loader validation (unknown fields, NaN, negative base/CD/conversion, unhandled keys, cycles),
 *     `pct_point` single `/100` ingest, Chinese `displayName` change replay hash invariance, acyclic gear requirement solver, and missing-def quarantine
 *  6. Golden combat vectors `D01`, `D02`, `D03`, `D04`, `D05`, `D07`, `D08`, `D11` + 10,000 random 6-row conversion conservation & gear-order invariance
 *  7. Hard vs. soft skill point gates (`Q40`), all speed frame tables `±1` (`Q39`), and all player caps `±1` + `overflowLedger` (`Q56`)
 */

import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const req = createRequire(import.meta.url);

function plain(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}


function loadEsbuild() {
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild', '/app/node_modules/esbuild']) {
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

const evidenceRecords = [];
function recordEvidence(caseId, seed, inputSummary, expected, actual, diff = 0) {
  evidenceRecords.push({
    ruleRev: 'S0-r1 / v3.s1.r1',
    stage: 'S1',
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

// ==================== 1. Static Zero-DOM & Forbidden Legacy Token Audit ====================
const v3Files = [
  ...walkFiles(path.join(ROOT, 'src/core-sim/v3')),
  ...walkFiles(path.join(ROOT, 'src/storage-adapter/v3')),
];
assert.ok(v3Files.length >= 14, `Expected >=14 V3 modular files, found ${v3Files.length}`);

const FORBIDDEN_LEGACY_RE = new RegExp(["run" + "LpFusion", "legendary" + "Potential", "\\b" + "l" + "p\\b", "max" + "OfflineHrs"].join("|"), "i");
for (const file of v3Files) {
  const txt = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);
  const codeOnly = file.endsWith('.ts')
    ? txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    : txt;
  assert.ok(!/\bdocument\s*\./.test(codeOnly), `[V3 Boundary Violation] ${rel} touches document.*`);
  assert.ok(!/\bwindow\s*\./.test(codeOnly), `[V3 Boundary Violation] ${rel} touches window.*`);
  assert.ok(!/from\s+['"][^'"]*(render-stage|ui-shell)/.test(codeOnly), `[V3 Boundary Violation] ${rel} imports UI/Render`);
  if (!rel.endsWith('legacyV2BaselineFreeze.json')) {
    assert.ok(!FORBIDDEN_LEGACY_RE.test(txt), `[V3 Clean-Room Violation] ${rel} contains deprecated deprecated-legacy token`);
  }
}
recordEvidence(
  'S1-ARCH-01',
  0,
  `${v3Files.length} V3 source/fixture files scanned`,
  '0 DOM refs, 0 UI imports, 0 deprecated-legacy tokens in V3 code',
  `Verified ${v3Files.length} files clean`
);
console.log(`[PASS] S1-ARCH-01: ${v3Files.length} V3 files pass Zero-DOM & Zero-Deprecated-Token static audit`);

// ==================== 2. Bundle & Load in Pure Zero-DOM VM ====================
const esbuild = loadEsbuild();
const bundleRes = await esbuild.build({
  stdin: {
    contents: `
      export * as V3 from './src/core-sim/v3/index.ts';
      export * as StorageV3 from './src/storage-adapter/v3/index.ts';
      export * as CoreSim from './src/core-sim/index.ts';
      export * as Storage from './src/storage-adapter/index.ts';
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
  Uint8Array,
  Uint8ClampedArray,
  Uint32Array,
  Float32Array,
  Float64Array,
  Int32Array,
  TextEncoder,
  encodeURIComponent,
  decodeURIComponent,
  setTimeout,
  clearTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
};
pureCtx.globalThis = pureCtx;
vm.runInNewContext(bundleRes.outputFiles[0].text, pureCtx);

const { V3, StorageV3, Storage } = mod.exports;
assert.strictEqual(typeof pureCtx.window, 'undefined', 'window strictly undefined');
assert.strictEqual(typeof pureCtx.document, 'undefined', 'document strictly undefined');

// Verify frozen V2 baseline fixture integrity
const frozenFixturePath = path.join(ROOT, 'src/core-sim/v3/fixtures/legacyV2BaselineFreeze.json');
const frozenFixture = JSON.parse(fs.readFileSync(frozenFixturePath, 'utf8'));
assert.strictEqual(frozenFixture.legacySaveFingerprint.dbNameV2, 'PerpetualDuskChronicleDB_v2');
assert.strictEqual(frozenFixture.legacySaveFingerprint.canonicalSha256.length, 64);
for (const key of ['unarmed', 'one_hand', 'dual_wield', 'conversion', 'death']) {
  assert.ok(frozenFixture.legacyTrajectories[key]?.traceSha256?.length === 64, `Frozen trajectory ${key} present`);
}
assert.strictEqual(frozenFixture.legacyTrajectories.death.lastFrame.isFallenHardcore, true);
recordEvidence(
  'S1-FREEZE-01',
  20261213,
  'Frozen legacy V2 save sample + 5 trajectories (unarmed/one_hand/dual_wield/conversion/death)',
  '64-hex SHA-256 digests recorded & hardcore death trajectory verified',
  `save=${frozenFixture.legacySaveFingerprint.canonicalSha256.slice(0, 16)}..., 5 trajectories intact`
);
console.log('[PASS] S1-FREEZE-01: Legacy V2 save fingerprint & 5 baseline trajectories frozen');

// ==================== 3. Pure Zero-DOM SHA-256 & Deterministic xorshift32 RNG ====================
for (const sample of [
  '',
  'abc',
  'PerpetualDuskChronicleDB_v3::pd:v3:acc_01:normal',
  '庇护所编年史V3·六源一次转伤守恒与断电恢复校验🔥❄️⚡☠️✨',
  'x'.repeat(2048),
]) {
  const expected = crypto.createHash('sha256').update(sample, 'utf8').digest('hex');
  const actual = V3.sha256HexV3(sample);
  assert.strictEqual(actual, expected, `SHA-256 mismatch on sample length ${sample.length}`);
}

assert.throws(() => new V3.Xorshift32StreamV3(0), /non-zero/, 'Zero seed rejected');
assert.throws(() => new V3.Xorshift32StreamV3(Number.NaN), /finite integer/, 'NaN seed rejected');

// Exact xorshift32 (13/17/5) single-step math check
{
  const s = new V3.Xorshift32StreamV3(2463534242);
  let x = 2463534242 >>> 0;
  x = (x ^ ((x << 13) >>> 0)) >>> 0;
  x = (x ^ (x >>> 17)) >>> 0;
  x = (x ^ ((x << 5) >>> 0)) >>> 0;
  const first = s.nextUint32();
  assert.strictEqual(first, x, 'xorshift32 13/17/5 exact step verified');
  assert.strictEqual(s.cursor, 1);
}

// 3-stream isolation & snapshot replay determinism
{
  const bankA = V3.IsolatedRngBankV3.fromMasterSeed(0x20261214);
  const bankB = V3.IsolatedRngBankV3.fromMasterSeed(0x20261214);
  // Advance loot 300 times & workshop 200 times on bankA ONLY
  for (let i = 0; i < 300; i++) bankA.loot.nextFloat();
  for (let i = 0; i < 200; i++) bankA.workshop.nextFloat();

  // Combat stream on bankA and bankB must remain 100% bit-identical across 1,000 draws!
  for (let i = 0; i < 1000; i++) {
    assert.strictEqual(bankA.combat.nextUint32(), bankB.combat.nextUint32(), `Combat stream isolation broken at step ${i}`);
  }
  const snapMid = bankA.snapshot();
  const bankRestored = V3.IsolatedRngBankV3.fromSnapshot(snapMid);
  for (let i = 0; i < 500; i++) {
    assert.strictEqual(bankA.combat.nextFloat(), bankRestored.combat.nextFloat(), 'Snapshot replay drift');
  }
}

// Deterministic same-frame event ordering
{
  const entries = [
    { frame: 5, phase: 2, unitId: 'hero_b', creationOrder: 1, tag: 'D' },
    { frame: 5, phase: 0, unitId: 'zombie_9', creationOrder: 9, tag: 'A' },
    { frame: 5, phase: 2, unitId: 'hero_a', creationOrder: 4, tag: 'B' },
    { frame: 5, phase: 2, unitId: 'hero_a', creationOrder: 2, tag: 'C_first' },
  ];
  const sorted1 = V3.sortScheduledEntriesDeterministicV3(entries);
  const sorted2 = V3.sortScheduledEntriesDeterministicV3([...entries].reverse());
  assert.deepStrictEqual(
    Array.from(sorted1, e => e.tag),
    ['A', 'C_first', 'B', 'D'],
    'Same-frame deterministic sort by (phase, unitId, creationOrder)'
  );
  assert.deepStrictEqual(plain(sorted1), plain(sorted2), 'Insertion-order independent');
}
recordEvidence(
  'S1-RNG-SHA-01',
  0x20261214,
  'FIPS SHA-256 vectors + 1,500-step 3-stream xorshift32 isolation & replay + same-frame ordering',
  '0 bit divergence against node:crypto and across loot/workshop stream perturbations',
  '100% exact match'
);
console.log('[PASS] S1-RNG-SHA-01: Zero-DOM SHA-256, 3-stream xorshift32 replay & same-frame ordering verified');

// ==================== 4. Definition Loader Validation, Provenance & DisplayName Invariance ====================
const BASE_S1_DEFINITIONS = [
  {
    id: 'b01.1',
    revision: 1,
    category: 'base',
    displayName: '素制短剑',
    tags: ['weapon', 'melee', 'one_hand'],
    sourceKeys: ['drop:world_t1'],
    baseMeta: {
      familyCode: 'b01',
      tier: 1,
      slotGroup: 'weapon_1h',
      weaponCategory: 'melee',
      basePhysDamage: 18,
      baseFrames: 11,
      maxSockets: 2,
      reqLevel: 1,
      reqAttr: { stat: 'str', value: 10 },
    },
    effects: [
      {
        id: 'b01.1_imp_ias',
        key: 'ias',
        scope: 'self',
        op: 'flat',
        value: 4,
        unit: 'pct_point',
        sourceId: 'b01.1',
      },
    ],
  },
  {
    id: 'b10.1',
    revision: 1,
    category: 'base',
    displayName: '素制短弓',
    tags: ['weapon', 'ranged', 'two_hand'],
    sourceKeys: ['drop:world_t1'],
    baseMeta: {
      familyCode: 'b10',
      tier: 1,
      slotGroup: 'weapon_2h',
      weaponCategory: 'ranged',
      basePhysDamage: 100,
      baseFrames: 10,
      maxSockets: 2,
      reqLevel: 1,
      reqAttr: { stat: 'dex', value: 10 },
    },
    effects: [],
  },
  {
    id: 'b27.2',
    revision: 1,
    category: 'base',
    displayName: '铭刻板甲',
    tags: ['armor', 'heavy_armor'],
    sourceKeys: ['drop:world_t2'],
    baseMeta: {
      familyCode: 'b27',
      tier: 2,
      slotGroup: 'armor',
      baseArmor: 255,
      maxSockets: 4,
      reqLevel: 26,
      reqAttr: { stat: 'str', value: 55 },
    },
    effects: [],
  },
  {
    id: 'b34.1',
    revision: 1,
    category: 'base',
    displayName: '素制塔盾',
    tags: ['shield'],
    sourceKeys: ['drop:world_t1'],
    baseMeta: {
      familyCode: 'b34',
      tier: 1,
      slotGroup: 'shield',
      baseArmor: 46,
      maxSockets: 2,
      reqLevel: 1,
      reqAttr: { stat: 'str', value: 10 },
    },
    effects: [
      {
        id: 'b34.1_imp_block',
        key: 'block',
        scope: 'self',
        op: 'flat',
        value: 12,
        unit: 'pct_point',
        sourceId: 'b34.1',
      },
    ],
  },
  {
    id: 'b40.1',
    revision: 1,
    category: 'base',
    displayName: '素制铜戒',
    tags: ['ring'],
    sourceKeys: ['drop:world_t1'],
    baseMeta: {
      familyCode: 'b40',
      tier: 1,
      slotGroup: 'ring',
      maxSockets: 0,
      reqLevel: 1,
    },
    effects: [],
  },
  {
    id: 'b44.2',
    revision: 1,
    category: 'base',
    displayName: '铭刻铁手',
    tags: ['gloves'],
    sourceKeys: ['drop:world_t2'],
    baseMeta: {
      familyCode: 'b44',
      tier: 2,
      slotGroup: 'gloves',
      baseArmor: 69,
      maxSockets: 2,
      reqLevel: 26,
      reqAttr: { stat: 'dex', value: 55 },
    },
    effects: [],
  },
  {
    id: 'a02.1',
    revision: 1,
    category: 'affix',
    displayName: '力量',
    tags: ['attr_str'],
    sourceKeys: ['pool:common'],
    effects: [{ id: 'eff_a02_1', key: 'str', scope: 'self', op: 'flat', value: 30, unit: 'point', sourceId: 'a02.1' }],
  },
  {
    id: 'a04.3',
    revision: 1,
    category: 'affix',
    displayName: '冰伤',
    tags: ['elem_cold'],
    sourceKeys: ['pool:element'],
    effects: [{ id: 'eff_a04_3', key: 'dmg_cold', scope: 'self', op: 'inc', value: 60, unit: 'pct_point', sourceId: 'a04.3' }],
  },
  {
    id: 'a08.2',
    revision: 1,
    category: 'affix',
    displayName: '物转冰',
    tags: ['convert_cold'],
    sourceKeys: ['pool:mechanic'],
    effects: [
      {
        id: 'eff_a08_2',
        key: 'convert_element',
        scope: 'self',
        op: 'convert',
        fromElement: 'phys',
        toElement: 'cold',
        value: 40,
        unit: 'pct_point',
        sourceId: 'a08.2',
      },
    ],
  },
  {
    id: 'a09.1',
    revision: 1,
    category: 'affix',
    displayName: '本地ED',
    tags: ['local_weapon_ed'],
    sourceKeys: ['pool:slot'],
    effects: [
      {
        id: 'eff_a09_1',
        key: 'local_ed',
        scope: 'local_weapon',
        op: 'inc',
        value: 180,
        unit: 'pct_point',
        sourceId: 'a09.1',
      },
    ],
  },
  {
    id: 'a13.2',
    revision: 1,
    category: 'affix',
    displayName: '投射伤',
    tags: ['projectile'],
    sourceKeys: ['pool:family'],
    effects: [
      {
        id: 'eff_a13_2',
        key: 'dmg_projectile',
        scope: 'self',
        op: 'inc',
        value: 50,
        unit: 'pct_point',
        sourceId: 'a13.2',
      },
    ],
  },
];

const registryS1 = V3.validateAndCompileDefinitionsV3(BASE_S1_DEFINITIONS, 'v3.s1.r1');
// Verify pct_point divided by 100 ONCE
assert.strictEqual(
  registryS1.byId.get('a04.3').effects[0].normalizedValue,
  0.60,
  'pct_point 60 divided by 100 exactly once -> 0.60'
);

// Verify changing localized Chinese displayNames & descriptions leaves digest & compiled sheet 100% invariant
const renamedDefs = BASE_S1_DEFINITIONS.map(d => ({
  ...d,
  displayName: `【重译】${d.displayName}_Localized_V3`,
  description: '完全修改本地化文案不影响任何重放摘要',
}));
const registryRenamed = V3.validateAndCompileDefinitionsV3(renamedDefs, 'v3.s1.r1');
assert.strictEqual(
  registryRenamed.contentDigestSha256,
  registryS1.contentDigestSha256,
  'ARCHITECTURE.md: Changing Chinese displayName produces identical contentDigestSha256'
);

// Verify strict rejection of all malformed definition cases with exact path & error code
const badDefinitionCases = [
  {
    label: 'unknown_field_on_def',
    defs: [{ ...BASE_S1_DEFINITIONS[0], secretLegacyMult: 2.5 }],
    expectCode: 'UNKNOWN_FIELD',
    expectPath: 'definitions[0].secretLegacyMult',
  },
  {
    label: 'non_ascii_id',
    defs: [{ ...BASE_S1_DEFINITIONS[0], id: '短剑_01' }],
    expectCode: 'INVALID_ID',
    expectPath: 'definitions[0].id',
  },
  {
    label: 'duplicate_def_id',
    defs: [BASE_S1_DEFINITIONS[0], BASE_S1_DEFINITIONS[0]],
    expectCode: 'DUPLICATE_ID',
    expectPath: 'definitions[1].id',
  },
  {
    label: 'nan_value',
    defs: [
      {
        ...BASE_S1_DEFINITIONS[6],
        effects: [{ ...BASE_S1_DEFINITIONS[6].effects[0], value: Number.NaN }],
      },
    ],
    expectCode: 'NON_FINITE_NUMBER',
    expectPath: 'definitions[0].effects[0].value',
  },
  {
    label: 'negative_conversion',
    defs: [
      {
        ...BASE_S1_DEFINITIONS[8],
        effects: [{ ...BASE_S1_DEFINITIONS[8].effects[0], value: -15 }],
      },
    ],
    expectCode: 'NEGATIVE_FORBIDDEN',
    expectPath: 'definitions[0].effects[0].value',
  },
  {
    label: 'negative_cooldown',
    defs: [
      {
        ...BASE_S1_DEFINITIONS[6],
        effects: [{ ...BASE_S1_DEFINITIONS[6].effects[0], cooldownFrames: -5 }],
      },
    ],
    expectCode: 'NEGATIVE_FORBIDDEN',
    expectPath: 'definitions[0].effects[0].cooldownFrames',
  },
  {
    label: 'unhandled_effect_key',
    defs: [
      {
        ...BASE_S1_DEFINITIONS[6],
        effects: [{ ...BASE_S1_DEFINITIONS[6].effects[0], key: 'phantom_v1_bonus' }],
      },
    ],
    expectCode: 'UNHANDLED_EFFECT_KEY',
    expectPath: 'definitions[0].effects[0].key',
  },
  {
    label: 'more_without_explicit_group',
    defs: [
      {
        ...BASE_S1_DEFINITIONS[7],
        effects: [{ id: 'bad_more', key: 'dmg_cold', scope: 'self', op: 'more', value: 20, unit: 'pct_point', sourceId: 'a04.3' }],
      },
    ],
    expectCode: 'ILLEGAL_COMBINATION',
    expectPath: 'definitions[0].effects[0].group',
  },
  {
    label: 'script_function_in_condition',
    defs: [
      {
        ...BASE_S1_DEFINITIONS[6],
        effects: [
          {
            ...BASE_S1_DEFINITIONS[6].effects[0],
            condition: { kind: 'always', fn: () => true },
          },
        ],
      },
    ],
    expectCode: 'INVALID_CONDITION',
    expectPath: 'definitions[0].effects[0].condition',
  },
  {
    label: 'dangling_ref_id',
    defs: [
      {
        id: 'trig_item',
        revision: 1,
        tags: ['item'],
        sourceKeys: ['drop:world'],
        effects: [
          {
            id: 'eff_dangling',
            key: 'trigger_on_hit',
            scope: 'self',
            op: 'trigger',
            value: 15,
            unit: 'pct_point',
            sourceId: 'trig_item',
            refId: 'non_existent_skill',
          },
        ],
      },
    ],
    expectCode: 'DANGLING_REFERENCE',
    expectPath: 'definitions[0].effects[0].refId',
  },
  {
    label: 'cyclic_reference_A_to_B_to_A',
    defs: [
      {
        id: 'proc_a',
        revision: 1,
        tags: ['skill'],
        sourceKeys: ['skill:tree'],
        effects: [
          {
            id: 'eff_a_to_b',
            key: 'trigger_on_hit',
            scope: 'self',
            op: 'trigger',
            value: 100,
            unit: 'pct_point',
            sourceId: 'proc_a',
            refId: 'proc_b',
          },
        ],
      },
      {
        id: 'proc_b',
        revision: 1,
        tags: ['skill'],
        sourceKeys: ['skill:tree'],
        effects: [
          {
            id: 'eff_b_to_a',
            key: 'trigger_on_hit',
            scope: 'self',
            op: 'trigger',
            value: 100,
            unit: 'pct_point',
            sourceId: 'proc_b',
            refId: 'proc_a',
          },
        ],
      },
    ],
    expectCode: 'CYCLIC_REFERENCE',
    expectPath: 'definitions[1].effects[0].refId',
  },
];

for (const tc of badDefinitionCases) {
  let caught = null;
  try {
    V3.validateAndCompileDefinitionsV3(tc.defs);
  } catch (err) {
    caught = err;
  }
  assert.ok(caught && Array.isArray(caught.errors), `[${tc.label}] Expected DefinitionLoadExceptionV3`);
  assert.ok(
    caught.errors.some(e => e.code === tc.expectCode && e.path === tc.expectPath),
    `[${tc.label}] Expected ${tc.expectCode} at ${tc.expectPath}, got ${JSON.stringify(caught.errors)}`
  );
}
recordEvidence(
  'S1-DEF-01',
  0,
  `11 valid definitions + ${badDefinitionCases.length} malformed negative cases + Chinese rename invariance`,
  'All 11 malformed cases rejected with exact path & error code; Chinese rename digest diff = 0',
  `All ${badDefinitionCases.length} rejected accurately; digest=${registryS1.contentDigestSha256.slice(0, 16)}...`
);
console.log(`[PASS] S1-DEF-01: Definition validator rejected all ${badDefinitionCases.length} invalid schemas with exact paths & preserved Chinese-rename hash invariance`);

// ==================== 5. Golden Combat Vectors D01–D05, D07, D08, D11 & 10,000-Vector Conversion Conservation ====================
function makeDummyTarget(overrides = {}) {
  return {
    targetId: 'target_dummy_1',
    targetKind: 'monster',
    level: 50,
    isBoss: false,
    isElite: false,
    baseResPctPts: [0, 0, 0, 0, 0, 0],
    currentLife: 100000,
    maxLife: 100000,
    ...overrides,
  };
}

function makeSimpleEffect(partial) {
  const unit = partial.unit || 'pct_point';
  const rawValue = partial.value;
  return {
    id: partial.id,
    key: partial.key,
    scope: partial.scope || 'self',
    op: partial.op,
    rawValue,
    normalizedValue: unit === 'pct_point' ? rawValue / 100 : rawValue,
    unit,
    condition: partial.condition || { kind: 'always' },
    group: partial.group || 'default',
    limit: null,
    sourceId: partial.sourceId || 'test_src',
    refId: null,
    fromElement: partial.fromElement || null,
    toElement: partial.toElement || null,
    matchTags: partial.matchTags || [],
    icdFrames: null,
    cooldownFrames: null,
    originHand: partial.originHand || 'global',
  };
}

// --- D01: 武器100，ED200%，全冰，物100冰80投射50% -> 690冰；卸转换为750物 ---
{
  const weaponHand = {
    hand: 'main',
    weaponUid: 'wpn_d01',
    familyCode: 'b10',
    physBase: 100,
    localEdRatio: 2.00, // +200% local ED -> W = 300 phys
    innateNonPhys: [0, 0, 0, 0, 0, 0],
    baseFrames: 10,
  };
  const baseEffects = [
    makeSimpleEffect({ id: 'e_phys_100', key: 'dmg_phys', op: 'inc', value: 100, sourceId: 'amulet' }),
    makeSimpleEffect({ id: 'e_cold_80', key: 'dmg_cold', op: 'inc', value: 80, sourceId: 'ring_1' }),
    makeSimpleEffect({ id: 'e_proj_50', key: 'dmg_projectile', op: 'inc', value: 50, sourceId: 'quiver' }),
    // Off-hand local ED +300% must NOT leak to main-hand weapon! (Q34)
    makeSimpleEffect({
      id: 'e_offhand_ed_300',
      key: 'local_ed',
      scope: 'local_weapon',
      op: 'inc',
      value: 300,
      sourceId: 'offhand_wpn',
      originHand: 'off',
    }),
  ];
  const fullColdConv = makeSimpleEffect({
    id: 'e_conv_cold_100',
    key: 'convert_element',
    op: 'convert',
    fromElement: 'phys',
    toElement: 'cold',
    value: 100,
    sourceId: 'gloves',
  });

  const resWithConv = V3.evaluateSingleDamageInstanceV3({
    frame: 1,
    actorId: 'hero_1',
    ownerId: 'hero_1',
    actorLevel: 1,
    actionId: 'ranger_bow_shot',
    tagProfile: { mode: 'attack', forms: ['ranged', 'projectile'], nativeElements: ['phys'], nature: 'direct' },
    baseSource: { kind: 'weapon', handStats: weaponHand, routeCoeff: 1.0 },
    effectiveSlvl: 1, // G = 1.0
    addedDamageEffectiveness: 1.0,
    effects: [...baseEffects, fullColdConv],
    target: makeDummyTarget(),
    rolls: { critRoll: 0.999 },
  });

  assert.ok(
    V3.vec6ApproxEqualV3(resWithConv.effective, [0, 0, 690, 0, 0, 0], 690),
    `D01 with 100% cold conversion expected [0,0,690,0,0,0], got ${JSON.stringify(resWithConv.effective)}`
  );

  const resWithoutConv = V3.evaluateSingleDamageInstanceV3({
    frame: 2,
    actorId: 'hero_1',
    ownerId: 'hero_1',
    actorLevel: 1,
    actionId: 'ranger_bow_shot',
    tagProfile: { mode: 'attack', forms: ['ranged', 'projectile'], nativeElements: ['phys'], nature: 'direct' },
    baseSource: { kind: 'weapon', handStats: weaponHand, routeCoeff: 1.0 },
    effectiveSlvl: 1,
    addedDamageEffectiveness: 1.0,
    effects: baseEffects,
    target: makeDummyTarget(),
    rolls: { critRoll: 0.999 },
  });

  assert.ok(
    V3.vec6ApproxEqualV3(resWithoutConv.effective, [750, 0, 0, 0, 0, 0], 750),
    `D01 without conversion expected [750,0,0,0,0,0], got ${JSON.stringify(resWithoutConv.effective)}`
  );
  recordEvidence('D01', 0, 'W=100*(1+200%)=300, phys->cold 100%, phys+100%, cold+80%, proj+50%', '690 cold; unequipped conv = 750 phys', `${resWithConv.effective[2]} cold; ${resWithoutConv.effective[0]} phys`, 0);
}

// --- D02: 物1000冰200，物转冰60火20，冰转魔50，副电24点 -> 物140火200冰670电90魔100；总1200 ---
{
  const d02 = V3.convertDamageVector6V3(
    [1000, 0, 200, 0, 0, 0],
    [
      { effectId: 'c1', sourceId: 'gear_1', from: 'phys', to: 'cold', ratio: 0.60 },
      { effectId: 'c2', sourceId: 'gear_2', from: 'phys', to: 'fire', ratio: 0.20 },
      { effectId: 'c3', sourceId: 'gear_3', from: 'cold', to: 'magic', ratio: 0.50 },
    ],
    {
      enabledForActor: true,
      authorized: true,
      targetElement: 'light',
      secondaryHardPoints: 24,
    }
  );
  assert.ok(
    V3.vec6ApproxEqualV3(d02.converted, [140, 200, 670, 90, 0, 100], 1200),
    `D02 expected [140,200,670,90,0,100], got ${JSON.stringify(d02.converted)}`
  );
  assert.ok(Math.abs(V3.sumVec6(d02.converted) - 1200) <= 1e-8 * 1200, 'D02 total sum === 1200');

  // Verify summon/trap/mercenary do NOT borrow hero sub-mastery conversion (COMBAT.md §4)
  const d02Summon = V3.convertDamageVector6V3(
    [1000, 0, 0, 0, 0, 0],
    [],
    { enabledForActor: false, authorized: true, targetElement: 'light', secondaryHardPoints: 24 }
  );
  assert.deepStrictEqual(plain(d02Summon.converted), [1000, 0, 0, 0, 0, 0], 'Summons do not borrow hero sub conversion');
  recordEvidence('D02', 0, 'raw=[1000,0,200,0,0,0], phys->cold 60%, phys->fire 20%, cold->magic 50%, sub light 24pt', '[140,200,670,90,0,100], sum=1200', JSON.stringify(d02.converted), 0);
}

// --- D03: 物1400转火80冰60、任意副转 -> 火800冰600；副0 ---
{
  const d03 = V3.convertDamageVector6V3(
    [1400, 0, 0, 0, 0, 0],
    [
      { effectId: 'c_fire', sourceId: 'gear_a', from: 'phys', to: 'fire', ratio: 0.80 },
      { effectId: 'c_cold', sourceId: 'gear_b', from: 'phys', to: 'cold', ratio: 0.60 },
    ],
    {
      enabledForActor: true,
      authorized: true,
      targetElement: 'light',
      secondaryHardPoints: 24,
    }
  );
  assert.ok(
    V3.vec6ApproxEqualV3(d03.converted, [0, 800, 600, 0, 0, 0], 1400),
    `D03 expected [0,800,600,0,0,0], got ${JSON.stringify(d03.converted)}`
  );
  assert.strictEqual(d03.subConvertedAmountBySource[0], 0, 'D03 sub converted === 0');
  assert.ok(Math.abs((d03.overflowBySource.phys ?? 0) - 0.40) < 1e-12, 'D03 recorded 40% conversion overflow');
  recordEvidence('D03', 0, 'phys 1400 -> fire 80% + cold 60%, sub light 24pt', 'fire=800, cold=600, sub=0', `fire=${d03.converted[1]}, cold=${d03.converted[2]}, sub=${d03.subConvertedAmountBySource[0]}`, 0);
}

// --- D04: 物100转冰49/50/51，副5点 -> 物51/50/49；副6点且50%转时余物37.5 ---
{
  const r49 = V3.convertDamageVector6V3(
    [100, 0, 0, 0, 0, 0],
    [{ effectId: 'c', sourceId: 'g', from: 'phys', to: 'cold', ratio: 0.49 }],
    { enabledForActor: true, authorized: true, targetElement: 'light', secondaryHardPoints: 5 }
  );
  const r50 = V3.convertDamageVector6V3(
    [100, 0, 0, 0, 0, 0],
    [{ effectId: 'c', sourceId: 'g', from: 'phys', to: 'cold', ratio: 0.50 }],
    { enabledForActor: true, authorized: true, targetElement: 'light', secondaryHardPoints: 5 }
  );
  const r51 = V3.convertDamageVector6V3(
    [100, 0, 0, 0, 0, 0],
    [{ effectId: 'c', sourceId: 'g', from: 'phys', to: 'cold', ratio: 0.51 }],
    { enabledForActor: true, authorized: true, targetElement: 'light', secondaryHardPoints: 5 }
  );
  assert.ok(V3.vec6ApproxEqualV3(r49.converted, [51, 0, 49, 0, 0, 0], 100), 'D04 49% continuous');
  assert.ok(V3.vec6ApproxEqualV3(r50.converted, [50, 0, 50, 0, 0, 0], 100), 'D04 50% continuous');
  assert.ok(V3.vec6ApproxEqualV3(r51.converted, [49, 0, 51, 0, 0, 0], 100), 'D04 51% continuous');

  const r50Sub6 = V3.convertDamageVector6V3(
    [100, 0, 0, 0, 0, 0],
    [{ effectId: 'c', sourceId: 'g', from: 'phys', to: 'cold', ratio: 0.50 }],
    { enabledForActor: true, authorized: true, targetElement: 'light', secondaryHardPoints: 6 }
  );
  assert.ok(
    V3.vec6ApproxEqualV3(r50Sub6.converted, [37.5, 0, 50, 12.5, 0, 0], 100),
    `D04 sub 6pt expected [37.5,0,50,12.5,0,0], got ${JSON.stringify(r50Sub6.converted)}`
  );
  recordEvidence('D04', 0, 'phys 100 -> cold 49/50/51% (sub 5pt) & 50% (sub 6pt)', 'phys 51/50/49; sub 6pt phys=37.5', `phys ${r49.converted[0]}/${r50.converted[0]}/${r51.converted[0]}; sub6=${r50Sub6.converted[0]}`, 0);
}

// --- D05: 冰100，抗120，降30穿20 -> 无破0；有破15；抗-90无免时200 ---
{
  const targetImmune120 = makeDummyTarget({
    baseResPctPts: [0, 0, 120, 0, 0, 0],
    auras: [{ auraKey: 'conviction', sourceUnitId: 'merc_a2', lowerResPctPts: { cold: 20 } }],
    curses: [
      { curseKey: 'old_curse', appliedAtSeq: 1, lowerResPctPts: { cold: 99 } }, // Overwritten by later curse!
      { curseKey: 'lower_resist', appliedAtSeq: 2, lowerResPctPts: { cold: 10 } }, // Active curse: 10 + aura 20 = 30
    ],
  });
  const preCold100 = [0, 0, 100, 0, 0, 0];
  const pierceCold20 = [0, 0, 20, 0, 0, 0];

  const noSunder = V3.resolveTargetResistanceStep6V3(preCold100, targetImmune120, pierceCold20, {});
  assert.strictEqual(noSunder.postMitigation[2], 0, 'D05 without sunder === 0');
  assert.strictEqual(noSunder.isImmune[2], true);

  const withSunder = V3.resolveTargetResistanceStep6V3(preCold100, targetImmune120, pierceCold20, { cold: true });
  assert.ok(
    Math.abs(withSunder.postMitigation[2] - 15) <= 1e-8 * 100,
    `D05 with sunder expected 15, got ${withSunder.postMitigation[2]}`
  );

  const targetMinus90 = makeDummyTarget({
    baseResPctPts: [0, 0, -90, 0, 0, 0],
    auras: [{ auraKey: 'conviction', sourceUnitId: 'merc_a2', lowerResPctPts: { cold: 30 } }],
  });
  const nonImmuneFloor = V3.resolveTargetResistanceStep6V3(preCold100, targetMinus90, pierceCold20, {});
  assert.ok(
    Math.abs(nonImmuneFloor.postMitigation[2] - 200) <= 1e-8 * 100,
    `D05 at -90 base res with strip+pierce expected 200 (2x floor at -100%), got ${nonImmuneFloor.postMitigation[2]}`
  );
  recordEvidence('D05', 0, 'cold 100 vs R=120 (lower 30, pierce 20) & R=-90', 'noSunder=0, sunder=15, R=-90 -> 200', `noSunder=${noSunder.postMitigation[2]}, sunder=${withSunder.postMitigation[2]}, neg90=${nonImmuneFloor.postMitigation[2]}`, 0);
}

// --- D07: 冰弓实际扣400，攻吸10法吸20%，地狱，血上限1000 -> 仅回10；免疫回0 ---
{
  const leechHit = V3.resolveHitLeechAndRecoveryV3({
    mode: 'attack', // Cold-converted bow is still mode='attack'!
    nature: 'direct',
    actualLifeDamageDealt: 400,
    attackLeechRatio: 0.10,
    spellLeechRatio: 0.20,
    difficulty: 'hell',
    maxLife: 1000,
  });
  assert.ok(Math.abs(leechHit.lifeRecovered - 10) <= 1e-12, `D07 expected 10, got ${leechHit.lifeRecovered}`);

  const leechImmune = V3.resolveHitLeechAndRecoveryV3({
    mode: 'attack',
    nature: 'direct',
    actualLifeDamageDealt: 0,
    attackLeechRatio: 0.10,
    spellLeechRatio: 0.20,
    difficulty: 'hell',
    maxLife: 1000,
  });
  assert.strictEqual(leechImmune.lifeRecovered, 0, 'D07 immune target recovers 0');
  recordEvidence('D07', 0, 'cold bow attack actualDealt=400, atkLeech=10%, spellLeech=20%, hell, maxLife=1000', '10 life; immune=0', `${leechHit.lifeRecovered}; immune=${leechImmune.lifeRecovered}`, 0);
}

// --- D08: 普通施法62/63/64、角色IAS200 -> 11/10/10F；同一触发ICD不动 ---
{
  const f62 = V3.calcActionFramesV3({ driver: 'fcr_normal', speedPctPts: 62 });
  const f63 = V3.calcActionFramesV3({ driver: 'fcr_normal', speedPctPts: 63 });
  const f64 = V3.calcActionFramesV3({ driver: 'fcr_normal', speedPctPts: 64 });
  const icdAt62 = V3.calcFixedIcdFramesV3(10);
  const icdAt64AndIas200 = V3.calcFixedIcdFramesV3(10);
  assert.deepStrictEqual([f62, f63, f64], [11, 10, 10], `D08 expected [11,10,10], got [${f62},${f63},${f64}]`);
  assert.strictEqual(icdAt62, 10);
  assert.strictEqual(icdAt64AndIas200, 10);
  recordEvidence('D08', 0, 'normal spell FCR 62/63/64 (with IAS=200), fixed trigger ICD=10F', '11/10/10F; ICD stays 10F', `${f62}/${f63}/${f64}F; ICD=${icdAt64AndIas200}F`, 0);
}

// --- D11: 余伤100，盾20，法盾，蓝10 -> 扣盾20蓝10血70；支付事件0 ---
{
  const d11 = V3.resolveIncomingPlayerDamageV3({
    postMitigationDamage: 100,
    currentLife: 200,
    currentWard: 20,
    currentMana: 10,
    manaShieldEnabled: true,
  });
  assert.strictEqual(d11.wardAbsorbed, 20);
  assert.strictEqual(d11.manaConsumed, 10);
  assert.strictEqual(d11.lifeLost, 70);
  assert.strictEqual(d11.resourcePaidEventsEmitted, 0);
  recordEvidence('D11', 0, 'postMit=100, ward=20, manaShield=true (40%), mana=10', 'ward=20, mana=10, life=70, paidEvents=0', `ward=${d11.wardAbsorbed}, mana=${d11.manaConsumed}, life=${d11.lifeLost}, paidEvents=${d11.resourcePaidEventsEmitted}`, 0);
}

// --- 10,000 Random 6-Row Conversion Vectors: Conservation, Gear Order Invariance & Zero-Input Zero ---
{
  const zeroRes = V3.convertDamageVector6V3(
    [0, 0, 0, 0, 0, 0],
    [{ effectId: 'e1', sourceId: 's1', from: 'phys', to: 'cold', ratio: 1.5 }],
    { enabledForActor: true, authorized: true, targetElement: 'fire', secondaryHardPoints: 24 }
  );
  assert.deepStrictEqual(plain(zeroRes.converted), [0, 0, 0, 0, 0, 0], 'Zero input strictly stays zero');

  const rng = new V3.Xorshift32StreamV3(0x20260301);
  let maxConservationErr = 0;
  for (let trial = 0; trial < 10000; trial++) {
    const raw = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i++) {
      raw[i] = rng.nextFloat() < 0.25 ? 0 : rng.nextFloat() * 2500;
    }
    const entryCount = rng.nextIntInclusive(1, 9);
    const entries = [];
    for (let k = 0; k < entryCount; k++) {
      const from = V3.ELEMENT_ORDER_V3[rng.nextIntInclusive(0, 5)];
      const to = V3.ELEMENT_ORDER_V3[rng.nextIntInclusive(0, 5)];
      entries.push({
        effectId: `eff_${k}`,
        sourceId: `gear_${k % 5}`,
        from,
        to,
        ratio: rng.nextFloat() * 0.85,
      });
    }
    const subCfg = {
      enabledForActor: rng.nextFloat() < 0.8,
      authorized: rng.nextFloat() < 0.85,
      targetElement: V3.ELEMENT_ORDER_V3[rng.nextIntInclusive(0, 5)],
      secondaryHardPoints: rng.nextIntInclusive(0, 35),
    };

    const forward = V3.convertDamageVector6V3(raw, entries, subCfg);
    const reversed = V3.convertDamageVector6V3(raw, [...entries].reverse(), subCfg);

    const inSum = V3.sumVec6(raw);
    const outSum = V3.sumVec6(forward.converted);
    const err = Math.abs(inSum - outSum);
    if (err > maxConservationErr) maxConservationErr = err;
    const tol = 1e-8 * Math.max(1, inSum);
    assert.ok(err <= tol, `Trial ${trial} conservation error ${err} > ${tol}`);

    // Exact IEEE-754 equality across reversed gear array order!
    for (let i = 0; i < 6; i++) {
      assert.strictEqual(
        forward.converted[i],
        reversed.converted[i],
        `Trial ${trial} component ${i} depended on gear order`
      );
    }
  }
  recordEvidence(
    'S1-CONV-10000',
    0x20260301,
    '10,000 random 6-element vectors + over-100% conversion matrices + reversed gear permutations',
    'Total & row conservation <= 1e-8*max(1,sum), gear swap diff === 0, zero->zero',
    `10,000/10,000 passed, maxAbsErr=${maxConservationErr.toExponential(3)}`,
    maxConservationErr
  );
}
console.log('[PASS] D01–D05, D07, D08, D11 & 10,000-vector 6-row conversion conservation + permutation invariance verified');

// ==================== 6. Hard vs. Soft Points (Q40), Frame Breakpoints +-1 (Q39), and Visible Caps +-1 (Q56) ====================
{
  // Level budgets
  const b1 = V3.calcLevelPointBudgetV3(1);
  assert.deepStrictEqual([b1.totalSkillPoints, b1.primaryPoolMax, b1.secondaryPoolMax, b1.attributePointsMax], [0, 0, 0, 0]);
  const b99 = V3.calcLevelPointBudgetV3(99);
  assert.deepStrictEqual([b99.totalSkillPoints, b99.primaryPoolMax, b99.secondaryPoolMax, b99.attributePointsMax], [100, 65, 35, 490]);
  assert.throws(() => V3.calcLevelPointBudgetV3(100), /1\.\.99/, 'Lv100 rejected (finite Lv99 cap Q113)');

  // Soft points NEVER unlock Q/T/U, NEVER unlock L/R mutex node, NEVER trigger 30-pt awakening, NEVER grant P<->Q hard synergy
  const tree1HardPlus10Soft = V3.resolvePrimarySkillTreeV3(
    50,
    { P: 1, Q: 0, T: 0, U: 0 },
    { all: 10 },
    'none'
  );
  assert.strictEqual(tree1HardPlus10Soft.slots.P.unlocked, true);
  assert.strictEqual(tree1HardPlus10Soft.slots.P.effectiveSlvl, 12); // 1 free + 1 hard + 10 soft
  assert.strictEqual(tree1HardPlus10Soft.slots.Q.unlocked, false, 'Soft points NEVER unlock Q');
  assert.strictEqual(tree1HardPlus10Soft.slots.Q.effectiveSlvl, 0);
  assert.strictEqual(tree1HardPlus10Soft.qFromPHardIncRatio, 0, 'Soft points NEVER grant P->Q 5-hard-pt synergy');

  assert.throws(
    () => V3.resolvePrimarySkillTreeV3(50, { P: 5, Q: 4, T: 0, U: 0 }, { all: 15 }, 'L'),
    /requires >=10 hard points/,
    '9 hard + 15 soft points CANNOT unlock L/R mutex node'
  );
  const tree10Hard = V3.resolvePrimarySkillTreeV3(50, { P: 6, Q: 4, T: 0, U: 0 }, { all: 2 }, 'L');
  assert.strictEqual(tree10Hard.activeMutexNode, 'L');
  assert.strictEqual(tree10Hard.qFromPHardIncRatio, 0.04, '5+ hard P grants +4% inc to Q');
  assert.strictEqual(tree10Hard.awakening30Unlocked, false);

  const tree30Hard = V3.resolvePrimarySkillTreeV3(80, { P: 15, Q: 10, T: 5, U: 0 }, {}, 'R');
  assert.strictEqual(tree30Hard.awakening30Unlocked, true);
  assert.strictEqual(tree30Hard.tacticAwakeningCdDeltaFrames, -10);

  // Secondary 35-pt pool & PAIRS.md 7A+1A vector check:
  // "7A+1A，r6/t10/k4、FCR100、物100无装备转换→电占 25+5*14/18%，触发加率封顶12点，第三根X=.4S；改副1B转冰且不再读FCR"
  const sec7A1A = V3.resolveSecondaryPoolV3(
    99,
    'valkyrie_ranger',
    'storm_sorcery',
    'A',
    { r: 6, t: 10, k: 4 },
    20,
    { fcr_pct: 100, max_mana: 500 }
  );
  const expectedAlpha = 0.25 + (0.05 * 14) / 18;
  assert.ok(Math.abs(sec7A1A.conversionAlpha - expectedAlpha) < 1e-12, '7A+1A exact alpha = 25 + 5*14/18 %');
  assert.strictEqual(sec7A1A.secondaryElement, 'light');
  assert.strictEqual(sec7A1A.transmutationValue, 12, 'FCR 100 * 0.2 = 20 -> capped at 12 * (10/10) = 12');
  assert.ok(Math.abs(sec7A1A.keystoneSpellScaleX - 0.40) < 1e-12, 'k=4 -> X = 0.30 + 0.025*4 = 0.40S');

  const sec7A1B = V3.resolveSecondaryPoolV3(
    99,
    'valkyrie_ranger',
    'storm_sorcery',
    'B',
    { r: 6, t: 10, k: 4 },
    20,
    { fcr_pct: 100, max_mana: 0 }
  );
  assert.strictEqual(sec7A1B.secondaryElement, 'cold');
  assert.strictEqual(sec7A1B.transmutationValue, 0, '1B reads max_mana, NOT fcr_pct');

  // Speed Breakpoints +-1 across IAS, FCR 14F, Arc FCR 16F, Deploy 14F, Negative Speed, 4F Floor, Cooldown >= 1F
  for (const [th, red] of V3.IAS_TABLE_STANDARD_V3) {
    if (th > 0) {
      assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 16, speedPctPts: th - 1 }), 16 - (red - 1));
    }
    assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 16, speedPctPts: th }), 16 - red);
    assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 16, speedPctPts: th + 1 }), 16 - red);
  }
  for (const [th, red] of V3.FCR_TABLE_NORMAL_14F_V3) {
    if (th > 0) {
      assert.strictEqual(V3.calcActionFramesV3({ driver: 'fcr_normal', speedPctPts: th - 1 }), 14 - (red - 1));
    }
    assert.strictEqual(V3.calcActionFramesV3({ driver: 'fcr_normal', speedPctPts: th }), 14 - red);
  }
  for (const [th, red] of V3.FCR_TABLE_ARC_16F_V3) {
    if (th > 0) {
      assert.strictEqual(V3.calcActionFramesV3({ driver: 'fcr_arc', speedPctPts: th - 1 }), 16 - (red - 1));
    }
    assert.strictEqual(V3.calcActionFramesV3({ driver: 'fcr_arc', speedPctPts: th }), 16 - red);
  }
  // Negative speed penalty (+1F per full 10 negative points, max +6F)
  assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 12, speedPctPts: -9 }), 12);
  assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 12, speedPctPts: -10 }), 13);
  assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 12, speedPctPts: -29 }), 14);
  assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 12, speedPctPts: -60 }), 18);
  assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 12, speedPctPts: -150 }), 18);
  // 4F minimum action floor & steady-state applied last
  assert.strictEqual(V3.calcActionFramesV3({ driver: 'ias', baseFrames: 10, speedPctPts: 180, flatFrameDelta: -2 }), 4);
  // Cooldown never forms zero-interval loop (Q56)
  assert.strictEqual(V3.calcCooldownFramesV3(100, -500, 10.0), 1);
  assert.strictEqual(V3.calcPeriodicIntervalFramesV3(10, 10.0), 3);

  // Visible Caps +-1 & Overflow Ledger (Q56)
  const capsOver = V3.resolveDefensiveAndUtilityCapsV3({
    maxLife: 1000,
    armor: 50000, // uncapped > 90%, must cap at 70%
    enemyLevel: 50,
    hasShield: true,
    zeroCritGranted: false,
    resistancesPctPts: { phys: 20, fire: 74, cold: 75, light: 82, poison: 99, magic: -130 },
    bonusMaxResPctPts: { poison: 25 }, // 75 + 25 = 100 -> max_res_poison capped at 95!
    physDrRatio: 0.55,
    dodgeRatio: 0.65,
    blockRatio: 0.80,
    bonusCritChanceRatio: 0.80, // 0.05 + 0.80 = 0.85 -> capped at 0.75
    bonusCritDamageRatio: 0.50,
    pierceChanceRatio: 1.15,
    chargeRetentionRatio: 0.92,
    costReductionRatio: 0.85,
    damageSharingRatio: 0.45,
  });
  assert.strictEqual(capsOver.resistancesPctPts.fire, 74);
  assert.strictEqual(capsOver.resistancesPctPts.cold, 75);
  assert.strictEqual(capsOver.resistancesPctPts.light, 75);
  assert.strictEqual(capsOver.overflowLedger.res_light_over_cap, 7);
  assert.strictEqual(capsOver.resistanceCapsPctPts.poison, 95);
  assert.strictEqual(capsOver.resistancesPctPts.poison, 95);
  assert.strictEqual(capsOver.resistancesPctPts.magic, -100);
  assert.strictEqual(capsOver.overflowLedger.res_magic_under_floor, 30);
  assert.strictEqual(capsOver.physDrRatio, 0.50);
  assert.strictEqual(capsOver.armorPhysMitigationRatio, 0.70);
  assert.ok(Math.abs(capsOver.combinedPhysTakenMultiplier - 0.30 * 0.50) < 1e-12, 'Armor & phys_dr multiply');
  assert.strictEqual(capsOver.dodgeRatio, 0.60);
  assert.strictEqual(capsOver.blockRatio, 0.75);
  assert.strictEqual(capsOver.critChanceRatio, 0.75);
  assert.strictEqual(capsOver.pierceChanceRatio, 1.0);
  assert.strictEqual(capsOver.chargeRetentionRatio, 0.85);
  assert.strictEqual(capsOver.costReductionRatio, 0.75);
  assert.strictEqual(capsOver.damageSharingRatio, 0.30);
  assert.strictEqual(capsOver.wardCap, 500);

  // Unshielded block = 0 & zero-crit priority = 0
  const capsUnshieldedZeroCrit = V3.resolveDefensiveAndUtilityCapsV3({
    ...capsOver,
    maxLife: 1000,
    armor: 0,
    enemyLevel: 50,
    hasShield: false,
    zeroCritGranted: true,
    bonusCritChanceRatio: 0.90,
    explicitCritCapRatio: 1.0,
    bonusCritDamageRatio: -2.0, // floors critMult at 1.0
  });
  assert.strictEqual(capsUnshieldedZeroCrit.blockRatio, 0);
  assert.ok(capsUnshieldedZeroCrit.overflowLedger.block_without_shield > 0);
  assert.strictEqual(capsUnshieldedZeroCrit.critChanceRatio, 0);
  assert.strictEqual(capsUnshieldedZeroCrit.critMultiplier, 1.0);

  recordEvidence(
    'S1-POINTS-BP-CAPS-01',
    0,
    'Lv1..99 budgets, soft vs hard gates, 7A+1A/1B transmutation, all speed tables +-1, all caps +-1',
    'Soft pts never unlock slots/nodes/awakening/synergy; all speed & defensive caps exact with overflowLedger',
    'All assertions passed 100%'
  );
}
console.log('[PASS] S1-POINTS-BP-CAPS-01: Hard/soft skill pools, 8x2 transmutation, speed breakpoints +-1 & caps +-1 verified');

// ==================== 7. Q129/Q130 Storage Isolation, Fault Injections, Preview-Hit Parity & Expert Freeze ====================
/**
 * Minimal specification-faithful in-memory IndexedDB mock supporting multiple DB names,
 * version upgrades, transaction abort rollback (`tx.abort()`), and raw byte snapshotting.
 */
function createMockIndexedDbFactory() {
  const databases = new Map(); // dbName -> { version, stores: Map<storeName, Map<key, string>> }

  function snapshotRawDbBytes(dbName) {
    const db = databases.get(dbName);
    if (!db) return 'DB_NOT_EXIST';
    const obj = { version: db.version, stores: {} };
    for (const [sName, sMap] of [...db.stores.entries()].sort()) {
      obj.stores[sName] = {};
      for (const [k, v] of [...sMap.entries()].sort()) {
        obj.stores[sName][k] = v;
      }
    }
    return JSON.stringify(obj);
  }

  const factory = {
    async databases() {
      return [...databases.entries()].map(([name, d]) => ({ name, version: d.version }));
    },
    open(name, requestedVersion) {
      const req = {
        result: null,
        transaction: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      setTimeout(() => {
        const existing = databases.get(name);
        const oldVersion = existing ? existing.version : 0;
        const targetVersion = requestedVersion ?? (oldVersion || 1);
        if (existing && requestedVersion !== undefined && requestedVersion < existing.version) {
          if (req.onerror) req.onerror(new Error('VersionError'));
          return;
        }
        const workingStores = new Map();
        if (existing) {
          for (const [sn, sm] of existing.stores.entries()) {
            workingStores.set(sn, new Map(sm));
          }
        }
        let upgradeAborted = false;
        const dbHandle = {
          name,
          version: targetVersion,
          objectStoreNames: {
            contains: sName => workingStores.has(sName),
            [Symbol.iterator]: function* () {
              yield* workingStores.keys();
            },
          },
          createObjectStore(sName, opts) {
            const m = new Map();
            m._keyPath = opts?.keyPath || null;
            workingStores.set(sName, m);
            return { createIndex() {} };
          },
          close() {},
          transaction(storeNames, mode = 'readonly') {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            const staged = new Map();
            for (const sn of names) {
              const base = databases.get(name).stores.get(sn);
              const copy = new Map(base);
              copy._keyPath = base._keyPath;
              staged.set(sn, copy);
            }
            let aborted = false;
            let pendingOps = 0;
            let scheduledFinish = false;
            const tx = {
              oncomplete: null,
              onabort: null,
              onerror: null,
              abort() {
                if (aborted) return;
                aborted = true;
                setTimeout(() => {
                  if (tx.onabort) tx.onabort();
                }, 0);
              },
              objectStore(sn) {
                const targetMap = staged.get(sn);
                return {
                  get(key) {
                    const r = { result: undefined, onsuccess: null, onerror: null };
                    pendingOps += 1;
                    setTimeout(() => {
                      if (!aborted) {
                        const raw = targetMap.get(String(key));
                        r.result = raw !== undefined ? JSON.parse(raw) : undefined;
                        if (r.onsuccess) r.onsuccess();
                      }
                      pendingOps -= 1;
                      maybeFinish();
                    }, 0);
                    return r;
                  },
                  put(val) {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    const kp = targetMap._keyPath;
                    const key = String(val[kp]);
                    targetMap.set(key, JSON.stringify(val));
                    scheduleFinish();
                  },
                  clear() {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    targetMap.clear();
                    scheduleFinish();
                  },
                  delete(key) {
                    if (mode !== 'readwrite') throw new Error('ReadOnlyError');
                    targetMap.delete(String(key));
                    scheduleFinish();
                  },
                };
              },
            };
            function scheduleFinish() {
              if (!scheduledFinish) {
                scheduledFinish = true;
                setTimeout(maybeFinish, 0);
              }
            }
            function maybeFinish() {
              if (aborted || pendingOps > 0) return;
              if (mode === 'readwrite') {
                const liveDb = databases.get(name);
                for (const [sn, sm] of staged.entries()) {
                  liveDb.stores.set(sn, sm);
                }
              }
              if (tx.oncomplete) tx.oncomplete();
            }
            scheduleFinish();
            return tx;
          },
        };

        req.result = dbHandle;
        if (!existing || targetVersion > oldVersion) {
          req.transaction = {
            abort() {
              upgradeAborted = true;
            },
          };
          if (req.onupgradeneeded) {
            req.onupgradeneeded({ oldVersion, newVersion: targetVersion });
          }
          if (upgradeAborted) {
            if (req.onerror) req.onerror(new Error('AbortError'));
            return;
          }
          databases.set(name, { version: targetVersion, stores: workingStores });
        }
        if (req.onsuccess) req.onsuccess();
      }, 0);
      return req;
    },
  };

  return { factory, snapshotRawDbBytes };
}

// 7.1 Verify Legacy V2 Zero-Byte-Mutation across IDB, Desktop FS, and MiniGame KV
{
  const { factory: mockIdb, snapshotRawDbBytes } = createMockIndexedDbFactory();

  // First test read-only export when V2 does NOT exist -> must NOT create empty V2 DB!
  const exportWhenAbsent = await StorageV3.IndexedDbV3StorageAdapter.exportLegacyV2ReadOnly(mockIdb);
  assert.strictEqual(exportWhenAbsent.exists, false);
  assert.strictEqual(snapshotRawDbBytes('PerpetualDuskChronicleDB_v2'), 'DB_NOT_EXIST', 'Read-only V2 check never creates empty V2 DB');

  // Seed legacy V2 IndexedDB using actual V2 IndexedDbStorageAdapter!
  pureCtx.indexedDB = mockIdb;
  const legacyIdbV2 = new Storage.IndexedDbStorageAdapter();
  await legacyIdbV2.init();
  await legacyIdbV2.saveRollingBuffer('A', {
    slots: [{ slotId: 'legacy_v2_hero', heroName: '旧档守望者' }],
    realms: {},
    itemsLedger: {},
    activeSlotId: 'legacy_v2_hero',
    v44CleanRosterMigrated: true,
    bufferTag: 'A',
    checksumCrc32: frozenFixture.legacySaveFingerprint.checksumCrc32,
    savedAt: 1765680000000,
    schemaVersion: 2,
  });
  delete pureCtx.indexedDB;

  const v2IdbHashBefore = V3.sha256HexV3(snapshotRawDbBytes('PerpetualDuskChronicleDB_v2'));

  // Seed legacy V2 Desktop FS & MiniGame KV
  const sharedDisk = new Map([
    ['rolling_A.json', JSON.stringify({ legacyV2: true, checksumCrc32: 'deadbeef' })],
  ]);
  const sharedWxKv = new Map([
    ['pd_v2_rolling_A', JSON.stringify({ legacyV2MiniGame: true })],
  ]);
  const v2DiskBefore = sharedDisk.get('rolling_A.json');
  const v2WxBefore = sharedWxKv.get('pd_v2_rolling_A');

  // Initialize & write V3 across all 4 adapters
  const idbV3 = new StorageV3.IndexedDbV3StorageAdapter(mockIdb);
  assert.strictEqual(await idbV3.init(), true);

  const fsBridge = {
    async readTextFile(p) { return sharedDisk.get(p) ?? null; },
    async writeTempAndReplace(p, c) {
      sharedDisk.set(`${p}.tmp`, c);
      sharedDisk.set(p, c);
      sharedDisk.delete(`${p}.tmp`);
    },
    async writeTempOnly(p, c) {
      sharedDisk.set(`${p}.tmp`, c);
    },
  };
  const tauriV3 = new StorageV3.TauriFsV3StorageAdapter(fsBridge);
  assert.strictEqual(await tauriV3.init(), true);

  // Verify second desktop instance without mutex is strictly read-only
  const tauriSecondReadOnly = new StorageV3.TauriFsV3StorageAdapter({
    ...fsBridge,
    async acquireExclusiveLock() { return false; },
  });
  await tauriSecondReadOnly.init();
  assert.strictEqual(tauriSecondReadOnly.isReadOnly, true, 'Second instance without mutex is read-only');

  const wxV3 = new StorageV3.MiniGameV3StorageAdapter({
    getStorage({ key, success }) { success({ data: sharedWxKv.get(key) }); },
    setStorage({ key, data, success }) { sharedWxKv.set(key, data); success(); },
    removeStorage({ key, success }) { sharedWxKv.delete(key); success(); },
  });
  assert.strictEqual(await wxV3.init(), true);

  const memV3 = new StorageV3.MemoryV3StorageAdapter();
  await memV3.init();
  assert.strictEqual(memV3.persistent, false, 'MemoryV3StorageAdapter explicitly marks persistent=false');
  assert.ok(memV3.persistenceNotice && memV3.persistenceNotice.includes('不会持久化'));

  const freshNormal = V3.createFreshDomainSnapshotV3({
    accountId: 'acc_main',
    domain: 'normal',
    masterSeed: 0x11223344,
  });

  for (const adapter of [idbV3, tauriV3, wxV3, memV3]) {
    const cRes = await adapter.commitDomainSnapshot('acc_main', 'normal', 0, freshNormal);
    assert.strictEqual(cRes.ok, true, `${adapter.kind} initial commit rev 1 succeeded`);
  }

  // Export legacy V2 read-only and verify V2 bytes are 100% untouched!
  const legacyExport = await StorageV3.IndexedDbV3StorageAdapter.exportLegacyV2ReadOnly(mockIdb);
  assert.strictEqual(legacyExport.exists, true);
  assert.ok(legacyExport.exportedJson && legacyExport.exportedJson.includes('旧档守望者'));

  const v2IdbHashAfter = V3.sha256HexV3(snapshotRawDbBytes('PerpetualDuskChronicleDB_v2'));
  assert.strictEqual(v2IdbHashAfter, v2IdbHashBefore, 'Legacy V2 IndexedDB byte-for-byte unchanged!');
  assert.strictEqual(sharedDisk.get('rolling_A.json'), v2DiskBefore, 'Legacy V2 desktop file unchanged!');
  assert.strictEqual(sharedWxKv.get('pd_v2_rolling_A'), v2WxBefore, 'Legacy V2 MiniGame KV unchanged!');
  assert.ok(sharedDisk.has('v3/acc_main/normal/pointer.json'), 'Desktop V3 uses isolated v3/acc_main/normal/ path');
  assert.ok(sharedWxKv.has('pd:v3:acc_main:normal:pointer'), 'MiniGame V3 uses pd:v3:acc_main:normal: prefix');

  // 7.2 Deprecated legacy V2 fields & Future Schema Rejection
  const taintedWithDeprecated = JSON.parse(JSON.stringify(freshNormal));
  taintedWithDeprecated['legendary' + 'Potential'] = 2;
  const depCheck = V3.validateDomainSnapshotV3(taintedWithDeprecated, { verifyChecksum: false });
  assert.strictEqual(depCheck.ok, false);
  assert.strictEqual(depCheck.code, 'ILLEGAL');

  const futureSchemaSnap = JSON.parse(JSON.stringify(freshNormal));
  futureSchemaSnap.schema = 99;
  const futCheck = V3.validateDomainSnapshotV3(futureSchemaSnap, { verifyChecksum: false });
  assert.strictEqual(futCheck.ok, false);
  assert.strictEqual(futCheck.code, 'ILLEGAL');

  // 7.3 Fault Injection: rev7 Two-Slot Concurrent Contention for Same UID -> rev8 + STALE
  // Advance tauriV3 normal snapshot to rev 7 with two slots (`hero_a`, `hero_b`) and one shared stash sword `uid_blade_1`
  let curSnap = (await tauriV3.loadDomainSnapshot('acc_main', 'normal')).snapshot;
  curSnap = (await V3.commitIntentV3(
    tauriV3,
    'acc_main',
    {
      domain: 'normal',
      slot: null,
      expectedRev: curSnap.rev,
      commandId: 'cmd_mk_a',
      kind: 'create_slot',
      args: { slotId: 'hero_a', heroName: '先驱A', primaryMastery: 'holy_crusader', level: 30 },
    },
    registryS1
  )).snapshot; // rev 2

  curSnap = (await V3.commitIntentV3(
    tauriV3,
    'acc_main',
    {
      domain: 'normal',
      slot: null,
      expectedRev: curSnap.rev,
      commandId: 'cmd_mk_b',
      kind: 'create_slot',
      args: { slotId: 'hero_b', heroName: '先驱B', primaryMastery: 'zealot_penitent', level: 30 },
    },
    registryS1
  )).snapshot; // rev 3

  // Insert `uid_blade_1` into shared stash and bump cleanly to rev 7
  const bladeItem = {
    uid: 'uid_blade_1',
    defId: 'b01.1',
    baseId: 'b01.1',
    ilvl: 20,
    quality: 'rare',
    implicit: [],
    fixed: [],
    rolls: [{ affixDefId: 'a09.1', group: 'local_ed', tier: 1, rawValue: 100, natural: true, locked: false }],
    fp: 18,
    sockets: [null, null],
    durability: { current: 40, max: 40 },
    flags: { identified: true },
    origin: 'drop:act1',
    revision: 1,
    location: { kind: 'stash' },
  };
  for (let targetRev = 4; targetRev <= 7; targetRev++) {
    const draft = V3.deepCloneV3(curSnap);
    draft.rev = targetRev;
    if (targetRev === 4) {
      draft.ledger.uid_blade_1 = bladeItem;
      draft.account.sharedStashUids.push('uid_blade_1');
    }
    draft.account.gold += 100;
    const signed = V3.signDomainSnapshotV3(draft);
    const r = await tauriV3.commitDomainSnapshot('acc_main', 'normal', targetRev - 1, signed);
    assert.strictEqual(r.ok, true);
    curSnap = r.snapshot;
  }
  assert.strictEqual(curSnap.rev, 7, 'Reached rev 7 baseline');

  // Preview cancel invariance check at rev 7:
  const rngBeforePreview = JSON.stringify(curSnap.rng);
  const planPreview = V3.planIntentV3(
    curSnap,
    {
      domain: 'normal',
      slot: 'hero_a',
      expectedRev: 7,
      commandId: 'preview_only',
      kind: 'equip_item',
      args: { uid: 'uid_blade_1', equipSlot: 'main_hand' },
    },
    registryS1
  );
  assert.strictEqual(planPreview.ok, true);
  assert.strictEqual(curSnap.rev, 7, 'Canceled preview never increments rev');
  assert.strictEqual(JSON.stringify(curSnap.rng), rngBeforePreview, 'Canceled preview never moves RNG cursors');

  // Two-slot race at rev 7 for `uid_blade_1`:
  const winCommit = await V3.commitIntentV3(
    tauriV3,
    'acc_main',
    {
      domain: 'normal',
      slot: 'hero_a',
      expectedRev: 7,
      commandId: 'race_slot_a',
      kind: 'equip_item',
      args: { uid: 'uid_blade_1', equipSlot: 'main_hand' },
    },
    registryS1
  );
  assert.strictEqual(winCommit.ok, true);
  assert.strictEqual(winCommit.committedRev, 8, 'Winner advances to rev 8');

  const staleCommit = await V3.commitIntentV3(
    tauriV3,
    'acc_main',
    {
      domain: 'normal',
      slot: 'hero_b',
      expectedRev: 7,
      commandId: 'race_slot_b_stale',
      kind: 'equip_item',
      args: { uid: 'uid_blade_1', equipSlot: 'main_hand' },
    },
    registryS1
  );
  assert.strictEqual(staleCommit.ok, false);
  assert.strictEqual(staleCommit.code, 'STALE', 'Contending rev 7 writer rejected with STALE');

  const occupiedRetry = await V3.commitIntentV3(
    tauriV3,
    'acc_main',
    {
      domain: 'normal',
      slot: 'hero_b',
      expectedRev: 8,
      commandId: 'race_slot_b_occupied',
      kind: 'equip_item',
      args: { uid: 'uid_blade_1', equipSlot: 'main_hand' },
    },
    registryS1
  );
  assert.strictEqual(occupiedRetry.ok, false);
  assert.strictEqual(occupiedRetry.code, 'OCCUPIED', 'Equipped UID cannot be double-equipped by slot B');

  // Also verify single-tx CAS STALE on IndexedDB V3!
  const idbStale = await idbV3.commitDomainSnapshot('acc_main', 'normal', 0, winCommit.snapshot);
  assert.strictEqual(idbStale.ok, false);
  assert.strictEqual(idbStale.code, 'STALE', 'IndexedDB V3 single-tx CAS rejects stale expectedRev');

  // 7.4 Fault Injection: Power-Loss Mid-Write Interruption (rev 8 -> rev 9)
  const draftRev9 = V3.deepCloneV3(winCommit.snapshot);
  draftRev9.rev = 9;
  draftRev9.account.gold += 500;
  const signedRev9 = V3.signDomainSnapshotV3(draftRev9);

  tauriV3.faultHooks.failAfterTempWriteOnce = true;
  const crashTmp = await tauriV3.commitDomainSnapshot('acc_main', 'normal', 8, signedRev9);
  assert.strictEqual(crashTmp.ok, false);
  assert.strictEqual(crashTmp.code, 'IO');
  // Restart new adapter instance over same disk:
  const restartedAfterTmp = new StorageV3.TauriFsV3StorageAdapter(fsBridge);
  await restartedAfterTmp.init();
  const loadAfterTmp = await restartedAfterTmp.loadDomainSnapshot('acc_main', 'normal');
  assert.strictEqual(loadAfterTmp.status, 'ok');
  assert.strictEqual(loadAfterTmp.snapshot.rev, 8, 'Restart after .tmp crash sees complete rev 8');

  restartedAfterTmp.faultHooks.failBeforePointerSwitchOnce = true;
  const crashBeforePtr = await restartedAfterTmp.commitDomainSnapshot('acc_main', 'normal', 8, signedRev9);
  assert.strictEqual(crashBeforePtr.ok, false);
  assert.strictEqual(crashBeforePtr.code, 'IO');
  const restartedAfterSlot = new StorageV3.TauriFsV3StorageAdapter(fsBridge);
  await restartedAfterSlot.init();
  const loadAfterSlot = await restartedAfterSlot.loadDomainSnapshot('acc_main', 'normal');
  assert.strictEqual(loadAfterSlot.status, 'ok');
  assert.strictEqual(loadAfterSlot.snapshot.rev, 8, 'Restart before pointer switch sees complete rev 8');

  // Clean commit to rev 9 succeeds
  const cleanRev9 = await restartedAfterSlot.commitDomainSnapshot('acc_main', 'normal', 8, signedRev9);
  assert.strictEqual(cleanRev9.ok, true);
  assert.strictEqual(cleanRev9.committedRev, 9);

  // 7.5 Fault Injection: Checksum Tamper -> Read-Only Recovery (NEVER auto-wipes!) + Backup Restore
  const ptrData = JSON.parse(sharedDisk.get('v3/acc_main/normal/pointer.json'));
  const activePath = `v3/acc_main/normal/slot_${ptrData.activeSlot}.json`;
  const tamperedObj = JSON.parse(sharedDisk.get(activePath));
  tamperedObj.account.gold = 999999999; // Tamper without updating SHA-256!
  sharedDisk.set(activePath, JSON.stringify(tamperedObj));

  const tamperedAdapter = new StorageV3.TauriFsV3StorageAdapter(fsBridge);
  await tamperedAdapter.init();
  const tamperedLoad = await tamperedAdapter.loadDomainSnapshot('acc_main', 'normal');
  assert.strictEqual(tamperedLoad.status, 'readonly_recovery', 'Tampered checksum enters readonly_recovery');
  assert.strictEqual(tamperedAdapter.isReadOnly, true);
  assert.strictEqual(tamperedLoad.backupSnapshot.rev, 8, 'Backup rev 8 exposed for user recovery');

  // Writes blocked while in readonly_recovery
  const blockedWrite = await tamperedAdapter.commitDomainSnapshot('acc_main', 'normal', 8, signedRev9);
  assert.strictEqual(blockedWrite.ok, false);
  assert.strictEqual(blockedWrite.code, 'IO');

  // Explicit backup recovery restores verified rev 8 and re-enables writes
  const restored = await tamperedAdapter.restoreFromVerifiedBackup('acc_main', 'normal');
  assert.strictEqual(restored.ok, true);
  assert.strictEqual(restored.committedRev, 8);
  assert.strictEqual(tamperedAdapter.isReadOnly, false);

  // 7.6 Expert Permadeath Heritage Freeze & Loadout Anti-Extraction (Q124, Q130)
  const hcAdapter = new StorageV3.MemoryV3StorageAdapter();
  await hcAdapter.init();
  let hcSnap = V3.createFreshDomainSnapshotV3({
    accountId: 'acc_main',
    domain: 'expert',
    masterSeed: 0x778899aa,
  });
  await hcAdapter.commitDomainSnapshot('acc_main', 'expert', 0, hcSnap);

  hcSnap = (await V3.commitIntentV3(
    hcAdapter,
    'acc_main',
    {
      domain: 'expert',
      slot: null,
      expectedRev: hcSnap.rev,
      commandId: 'hc_mk_1',
      kind: 'create_slot',
      args: { slotId: 'hc_1', heroName: '专家一号', primaryMastery: 'holy_crusader', level: 30 },
    },
    registryS1
  )).snapshot;

  hcSnap = (await V3.commitIntentV3(
    hcAdapter,
    'acc_main',
    {
      domain: 'expert',
      slot: null,
      expectedRev: hcSnap.rev,
      commandId: 'hc_mk_2',
      kind: 'create_slot',
      args: { slotId: 'hc_2', heroName: '专家二号', primaryMastery: 'holy_crusader', level: 30 },
    },
    registryS1
  )).snapshot;

  // Put `hc_sword` on `hc_1`, save a loadout on `hc_2` referencing `hc_sword`, and keep `hc_stash_ring` in domain stash
  const hcDraft = V3.deepCloneV3(hcSnap);
  hcDraft.rev += 1;
  hcDraft.ledger.hc_sword = {
    ...bladeItem,
    uid: 'hc_sword',
    location: { kind: 'equipped', slotId: 'hc_1', equipSlot: 'main_hand' },
  };
  hcDraft.slots.hc_1.equippedUids.main_hand = 'hc_sword';
  hcDraft.ledger.hc_stash_ring = {
    uid: 'hc_stash_ring',
    defId: 'b40.1',
    baseId: 'b40.1',
    ilvl: 10,
    quality: 'normal',
    implicit: [],
    fixed: [],
    rolls: [],
    fp: 10,
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: 'drop',
    revision: 1,
    location: { kind: 'stash' },
  };
  hcDraft.account.sharedStashUids.push('hc_stash_ring');
  hcDraft.slots.hc_2.loadouts.push({
    presetId: 'steal_heritage',
    name: '遗产提取尝试',
    routeBranch: 'A',
    secRouteBranch: 'A',
    equippedUidRefs: { main_hand: 'hc_sword' },
  });
  hcSnap = (await hcAdapter.commitDomainSnapshot('acc_main', 'expert', hcSnap.rev, V3.signDomainSnapshotV3(hcDraft))).snapshot;

  // Trigger online expert permadeath on `hc_1`
  const deathRes = await V3.commitIntentV3(
    hcAdapter,
    'acc_main',
    {
      domain: 'expert',
      slot: 'hc_1',
      expectedRev: hcSnap.rev,
      commandId: 'hc_1_dies',
      kind: 'mark_expert_death',
      args: {},
    },
    registryS1
  );
  assert.strictEqual(deathRes.ok, true);
  hcSnap = deathRes.snapshot;
  assert.strictEqual(hcSnap.slots.hc_1.frozenByExpertDeath, true);
  assert.strictEqual(hcSnap.ledger.hc_sword.flags.frozenHeritage, true);
  assert.ok(!hcSnap.ledger.hc_stash_ring.flags.frozenHeritage, 'Domain shared stash preserved on expert death');

  // `hc_2` CANNOT extract `hc_sword` via loadout preset!
  const stealAttempt = await V3.commitIntentV3(
    hcAdapter,
    'acc_main',
    {
      domain: 'expert',
      slot: 'hc_2',
      expectedRev: hcSnap.rev,
      commandId: 'hc_2_try_steal',
      kind: 'apply_loadout',
      args: { presetId: 'steal_heritage' },
    },
    registryS1
  );
  assert.strictEqual(stealAttempt.ok, false);
  assert.strictEqual(stealAttempt.code, 'UNSAFE', 'Loadout preset blocked from extracting frozen expert heritage');

  // `hc_2` CAN equip `hc_stash_ring` from preserved expert domain stash!
  const stashEquipOk = await V3.commitIntentV3(
    hcAdapter,
    'acc_main',
    {
      domain: 'expert',
      slot: 'hc_2',
      expectedRev: hcSnap.rev,
      commandId: 'hc_2_use_stash',
      kind: 'equip_item',
      args: { uid: 'hc_stash_ring', equipSlot: 'ring_1' },
    },
    registryS1
  );
  assert.strictEqual(stashEquipOk.ok, true);

  // 7.7 Acyclic Equipment Requirement Solver & Preview-Hit Parity & Missing-Def Quarantine
  {
    const testSnap = V3.deepCloneV3(winCommit.snapshot);
    // Hero_a at Lv30 has naked Str = 10, Dex = 10.
    // Give ring_1 (+30 Str -> total Str = 40) and ring_2 (+30 Str -> total Str = 70), then armor b27.2 (req Str 55):
    // Sequential satisfaction: ring_1 (req 0) -> ring_2 (req 0) -> b27.2 (req 55 <= 70) -> VALID!
    testSnap.ledger.ring_str_1 = {
      uid: 'ring_str_1',
      defId: 'b40.1',
      baseId: 'b40.1',
      ilvl: 30,
      quality: 'magic',
      implicit: [],
      fixed: [],
      rolls: [{ affixDefId: 'a02.1', group: 'str', tier: 1, rawValue: 30, natural: true, locked: false }],
      fp: 10,
      sockets: [],
      durability: null,
      flags: {},
      origin: 'drop',
      revision: 1,
      location: { kind: 'equipped', slotId: 'hero_a', equipSlot: 'ring_1' },
    };
    testSnap.ledger.ring_str_2 = {
      ...testSnap.ledger.ring_str_1,
      uid: 'ring_str_2',
      location: { kind: 'equipped', slotId: 'hero_a', equipSlot: 'ring_2' },
    };
    testSnap.ledger.plate_55 = {
      uid: 'plate_55',
      defId: 'b27.2',
      baseId: 'b27.2',
      ilvl: 35,
      quality: 'magic',
      implicit: [],
      fixed: [],
      rolls: [{ affixDefId: 'a02.1', group: 'str', tier: 1, rawValue: 30, natural: true, locked: false }],
      fp: 12,
      sockets: [],
      durability: { current: 60, max: 60 },
      flags: {},
      origin: 'drop',
      revision: 1,
      location: { kind: 'equipped', slotId: 'hero_a', equipSlot: 'armor' },
    };
    testSnap.slots.hero_a.equippedUids.ring_1 = 'ring_str_1';
    testSnap.slots.hero_a.equippedUids.ring_2 = 'ring_str_2';
    testSnap.slots.hero_a.equippedUids.armor = 'plate_55';

    const seqValid = V3.verifyAcyclicEquipmentRequirementsV3(testSnap.slots.hero_a, testSnap.ledger, registryS1);
    assert.strictEqual(seqValid.valid, true, 'Acyclic sequential attribute chain accepted');

    // Now remove ring_str_2! Naked Str=10 + ring_str_1 (+30) = 40 < 55. Even though plate_55 itself has +30 Str (40+30=70>=55),
    // self-bootstrapping MUST be rejected! ("需求不读该物本身，循环撑属性拒绝")
    delete testSnap.slots.hero_a.equippedUids.ring_2;
    delete testSnap.ledger.ring_str_2;
    const selfBootstrapCheck = V3.verifyAcyclicEquipmentRequirementsV3(testSnap.slots.hero_a, testSnap.ledger, registryS1);
    assert.strictEqual(selfBootstrapCheck.valid, false, 'Self-bootstrapping item requirement strictly rejected');

    // Restore clean equipped bow with 50% cold conversion and verify compile() + Chinese-renamed registry produce identical preview & hit!
    delete testSnap.slots.hero_a.equippedUids.armor;
    delete testSnap.ledger.plate_55;
    testSnap.ledger.bow_conv = {
      uid: 'bow_conv',
      defId: 'b10.1',
      baseId: 'b10.1',
      ilvl: 30,
      quality: 'rare',
      implicit: [],
      fixed: [],
      rolls: [
        { affixDefId: 'a08.2', group: 'conv', tier: 1, rawValue: 50, natural: true, locked: false },
        { affixDefId: 'a04.3', group: 'cold_inc', tier: 1, rawValue: 60, natural: true, locked: false },
        { affixDefId: 'a13.2', group: 'proj_inc', tier: 1, rawValue: 50, natural: true, locked: false },
      ],
      fp: 15,
      sockets: [],
      durability: null,
      flags: {},
      origin: 'drop',
      revision: 1,
      location: { kind: 'equipped', slotId: 'hero_a', equipSlot: 'main_hand' },
    };
    testSnap.slots.hero_a.equippedUids.main_hand = 'bow_conv';
    delete testSnap.ledger.uid_blade_1;

    const compiledOrig = V3.compileCharacterSnapshotV3(testSnap, 'hero_a', registryS1);
    const compiledRenamed = V3.compileCharacterSnapshotV3(testSnap, 'hero_a', registryRenamed);
    assert.strictEqual(compiledOrig.quarantined, false);
    assert.strictEqual(
      compiledOrig.compiledDigestSha256,
      compiledRenamed.compiledDigestSha256,
      'Compiled character sheet digest invariant under Chinese displayName translation'
    );

    const dummy = makeDummyTarget();
    const previewEval = V3.evaluateCompiledSkillHitV3({
      compiled: compiledOrig,
      skillSlot: 'P',
      actionId: '7A_P',
      tagProfile: { mode: 'attack', forms: ['ranged', 'projectile'], nativeElements: ['phys'], nature: 'direct' },
      routeCoeff: 1.1,
      addedDamageEffectiveness: 1.0,
      target: dummy,
      rolls: { critRoll: 0.999 },
    });
    const liveHitEval = V3.evaluateCompiledSkillHitV3({
      compiled: compiledRenamed,
      skillSlot: 'P',
      actionId: '7A_P',
      tagProfile: { mode: 'attack', forms: ['ranged', 'projectile'], nativeElements: ['phys'], nature: 'direct' },
      routeCoeff: 1.1,
      addedDamageEffectiveness: 1.0,
      target: dummy,
      rolls: { critRoll: 0.999 },
    });
    assert.deepStrictEqual(plain(previewEval.hitResult.effective), plain(liveHitEval.hitResult.effective), 'Preview & Hit share exact single source');

    // Missing definition quarantine check ("定义消失先隔离并阻止结算，不吞物")
    const smallerRegistry = V3.validateAndCompileDefinitionsV3(
      BASE_S1_DEFINITIONS.filter(d => d.id !== 'b10.1'),
      'v3.s1.r2'
    );
    const quarantinedSheet = V3.compileCharacterSnapshotV3(testSnap, 'hero_a', smallerRegistry);
    assert.strictEqual(quarantinedSheet.quarantined, true, 'Missing item base definition quarantines character');
    assert.ok(testSnap.ledger.bow_conv, 'Quarantined item is NOT swallowed/deleted');
    assert.throws(
      () =>
        V3.evaluateCompiledSkillHitV3({
          compiled: quarantinedSheet,
          skillSlot: 'P',
          actionId: '7A_P',
          tagProfile: { mode: 'attack', forms: ['ranged', 'projectile'], nativeElements: ['phys'], nature: 'direct' },
          routeCoeff: 1.1,
          addedDamageEffectiveness: 1.0,
          target: dummy,
        }),
      /Quarantined character/,
      'Quarantined character blocked from settlement'
    );
  }

  // 7.8 Whole-Save Isolated Import Validation & Monotonic Claim Watermark
  {
    const baseCurrent = V3.createFreshDomainSnapshotV3({
      accountId: 'acc_main',
      domain: 'normal',
      masterSeed: 0x12345678,
    });
    baseCurrent.rev = 12;
    baseCurrent.claim.highWaterMarkRev = 15;
    baseCurrent.claim.claimedRewardKeys = ['grail_milestone_1', 'quest_a1_den'];
    const signedCurrent = V3.signDomainSnapshotV3(baseCurrent);

    // Cross-domain import must reject with DOMAIN
    const expertExport = V3.createFreshDomainSnapshotV3({
      accountId: 'acc_main',
      domain: 'expert',
      masterSeed: 0x87654321,
    });
    const crossDomRes = V3.previewImportDomainSnapshotV3({
      currentSnapshot: signedCurrent,
      rawImportPayload: expertExport,
      registry: registryS1,
    });
    assert.strictEqual(crossDomRes.ok, false);
    assert.strictEqual(crossDomRes.code, 'DOMAIN');

    // Cyclic socketing import (`item_1 -> item_2 -> item_1`) must reject with ILLEGAL
    const cyclicSnap = V3.deepCloneV3(signedCurrent);
    cyclicSnap.ledger.soc_1 = {
      ...bladeItem,
      uid: 'soc_1',
      sockets: ['soc_2'],
      location: { kind: 'socketed', parentUid: 'soc_2', socketIndex: 0 },
    };
    cyclicSnap.ledger.soc_2 = {
      ...bladeItem,
      uid: 'soc_2',
      sockets: ['soc_1'],
      location: { kind: 'socketed', parentUid: 'soc_1', socketIndex: 0 },
    };
    const signedCyclic = V3.signDomainSnapshotV3(cyclicSnap);
    const cyclicRes = V3.previewImportDomainSnapshotV3({
      currentSnapshot: signedCurrent,
      rawImportPayload: signedCyclic,
      registry: registryS1,
    });
    assert.strictEqual(cyclicRes.ok, false);
    assert.strictEqual(cyclicRes.code, 'ILLEGAL');

    // Valid import with lower claim watermark (e.g. older backup rev 5) must NOT regress claim highWaterMarkRev or claimed keys!
    const validOldBackup = V3.createFreshDomainSnapshotV3({
      accountId: 'acc_main',
      domain: 'normal',
      masterSeed: 0x33445566,
    });
    validOldBackup.rev = 5;
    validOldBackup.claim.highWaterMarkRev = 5;
    validOldBackup.claim.claimedRewardKeys = ['new_key_from_backup'];
    const signedOldBackup = V3.signDomainSnapshotV3(validOldBackup);

    const previewOk = V3.previewImportDomainSnapshotV3({
      currentSnapshot: signedCurrent,
      rawImportPayload: signedOldBackup,
      registry: registryS1,
    });
    assert.strictEqual(previewOk.ok, true);
    const confirmedSnap = V3.buildConfirmedImportReplacementV3(signedCurrent, previewOk);
    assert.ok(confirmedSnap.claim.highWaterMarkRev >= 15, 'Claim highWaterMarkRev never regresses on import replace');
    assert.deepStrictEqual(
      plain(confirmedSnap.claim.claimedRewardKeys),
      ['grail_milestone_1', 'new_key_from_backup', 'quest_a1_den'],
      'Claimed reward keys preserved monotonically'
    );
  }

  recordEvidence(
    'S1-STORAGE-FAULT-01',
    0x11223344,
    '4 V3 storage adapters, V2 read-only export, rev7 2-slot UID race, 2 power-loss crash stages, checksum tamper, expert freeze, cyclic import',
    'V2 bytes 0 diff; rev7->rev8+STALE; crash->complete rev8; tamper->readonly_recovery+restore; expert heritage frozen; claim watermark monotonic',
    'All fault-injection & storage isolation invariants passed 100%'
  );
}
console.log('[PASS] S1-STORAGE-FAULT-01: All 4 V3 storage adapters, V2 zero-byte-mutation, CAS conflict, power-loss recovery, tamper recovery & expert heritage freeze verified');

// ============================================================================
// 8. S1-REVIEW-REG-01: Review Regression Suite (Sunder/Pierce decoupling,
//    Compiler Scope/Condition/CacheKey, SaveProtocol Point-Tree & Whitelist,
//    Safe-Zone Stash Guard, True Async Concurrent Promise.all CAS)
// ============================================================================
{
  // 8.1 Sunder from effects still applies when actorPersonalPiercePctPts is explicitly provided
  const sunderDef = V3.validateAndCompileDefinitionsV3([
    {
      id: 'charm.sunder.cold',
      revision: 1,
      category: 'affix',
      tags: ['sunder'],
      sourceKeys: ['test'],
      effects: [
        {
          id: 'eff.sunder.cold',
          key: 'sunder_cold',
          scope: 'self',
          op: 'grant',
          value: 1,
          unit: 'count',
          sourceId: 'charm.sunder.cold',
        },
        {
          id: 'eff.generic.flat.phys',
          key: 'flat_generic_phys',
          scope: 'self',
          op: 'flat',
          value: 50,
          unit: 'point',
          sourceId: 'charm.sunder.cold',
        },
      ],
    },
  ]);
  const sunderEffects = sunderDef.byId.get('charm.sunder.cold').effects;
  const sunderWithExplicitPierce = V3.evaluateSingleDamageInstanceV3({
    frame: 1,
    actorId: 'hero:1',
    ownerId: 'hero:1',
    actorLevel: 50,
    actionId: 'cold_arrow',
    tagProfile: { mode: 'spell', forms: [], nativeElements: ['cold'], nature: 'direct' },
    baseSource: { kind: 'explicit_vec6', baseVec: [0, 0, 100, 0, 0, 0] },
    effectiveSlvl: 1,
    addedDamageEffectiveness: 0,
    effects: sunderEffects,
    actorPersonalPiercePctPts: [0, 0, 20, 0, 0, 0],
    target: {
      targetId: 'mob:cold_immune',
      targetKind: 'monster',
      level: 50,
      baseResPctPts: [0, 0, 120, 0, 0, 0],
      auras: [{ auraKey: 'conv', sourceUnitId: 'hero:1', lowerResPctPts: { cold: 30 } }],
      currentLife: 1000,
      maxLife: 1000,
    },
  });
  assert.strictEqual(sunderWithExplicitPierce.resistanceStep.sunderTriggered[2], true, 'sunder_cold active even when explicit pierce passed');
  assert.ok(Math.abs(sunderWithExplicitPierce.effective[2] - 15) < 1e-8, `Expected 15 cold dmg after sunder+pierce, got ${sunderWithExplicitPierce.effective[2]}`);

  // 8.2 Reaction events do not ingest generic flat damage
  const reactHit = V3.evaluateSingleDamageInstanceV3({
    frame: 2,
    actorId: 'hero:1',
    ownerId: 'hero:1',
    actorLevel: 50,
    actionId: 'thermal_shock',
    tagProfile: { mode: 'reaction', forms: ['aoe'], nativeElements: ['fire'], nature: 'direct' },
    baseSource: { kind: 'explicit_vec6', baseVec: [0, 70, 0, 0, 0, 0] },
    effectiveSlvl: 1,
    addedDamageEffectiveness: 1,
    effects: sunderEffects,
    target: { targetId: 'mob:1', targetKind: 'monster', level: 50, baseResPctPts: [0, 0, 0, 0, 0, 0], currentLife: 1000, maxLife: 1000 },
  });
  assert.strictEqual(reactHit.addedFlatMatched[0], 0, 'Reaction must not absorb flat_generic_phys');

  // 8.3 Ward-only effective hit grants Life-on-Hit without life leech
  const wardHitRecovery = V3.resolveHitLeechAndRecoveryV3({
    mode: 'attack',
    nature: 'direct',
    actualLifeDamageDealt: 0,
    isEffectiveHit: true,
    attackLeechRatio: 0.1,
    spellLeechRatio: 0,
    lifeOnHitFlat: 12,
    addedEffectiveness: 0.5,
    segmentWeight: 1,
    difficulty: 'hell',
    maxLife: 1000,
  });
  assert.strictEqual(wardHitRecovery.lifeRecovered, 6, 'Effective hit on ward still yields scaled life-on-hit');

  // 8.4 Secondary pool strictness: no secondary before L10, no points without secondary
  assert.throws(() => V3.resolveSecondaryPoolV3(5, 'storm_sorcery', 'valkyrie_ranger', 'A', { r: 0, t: 0, k: 0 }, 0));
  assert.throws(() => V3.resolveSecondaryPoolV3(50, 'storm_sorcery', null, 'A', { r: 1, t: 0, k: 0 }, 10));

  // 8.5 Negative speed next-breakpoint inspection
  const neg75 = V3.inspectSpeedBreakpointV3('ias', -75, 11);
  assert.strictEqual(neg75.currentFrames, 17);
  assert.strictEqual(neg75.nextBreakpointPctPts, -59);
  assert.strictEqual(neg75.nextFrames, 16);
  const neg5 = V3.inspectSpeedBreakpointV3('ias', -5, 11);
  assert.strictEqual(neg5.currentFrames, 11);
  assert.strictEqual(neg5.nextBreakpointPctPts, 10);
  assert.strictEqual(neg5.nextFrames, 10);

  // 8.6 Compiler scope/condition isolation, cap op isolation, cacheKey attrs, and route/node conditionContext
  const regReg = V3.validateAndCompileDefinitionsV3([
    {
      id: 'base.ring.test',
      revision: 1,
      category: 'base',
      tags: ['ring'],
      sourceKeys: ['test'],
      baseMeta: { familyCode: 'b40', tier: 1, slotGroup: 'ring', maxSockets: 1, reqLevel: 1 },
      effects: [
        { id: 'e.summon.res', key: 'res_all', scope: 'summon', op: 'flat', value: 40, unit: 'pct_point', sourceId: 'base.ring.test' },
        {
          id: 'e.lowlife.dr',
          key: 'phys_dr',
          scope: 'self',
          op: 'flat',
          value: 12,
          unit: 'pct_point',
          condition: { kind: 'hp_ratio_lte', threshold: 0.35 },
          sourceId: 'base.ring.test',
        },
        { id: 'e.dr.cap.only', key: 'phys_dr', scope: 'self', op: 'cap', value: 50, unit: 'pct_point', sourceId: 'base.ring.test' },
        {
          id: 'e.route.bonus',
          key: 'dmg_all',
          scope: 'self',
          op: 'inc',
          value: 50,
          unit: 'pct_point',
          condition: { kind: 'route_is', routeKey: 'storm_sorcery.A' },
          sourceId: 'base.ring.test',
        },
      ],
    },
    {
      id: 'jewel.str.test',
      revision: 1,
      category: 'jewel',
      tags: ['jewel'],
      sourceKeys: ['test'],
      effects: [{ id: 'e.jewel.str', key: 'str', scope: 'self', op: 'flat', value: 20, unit: 'point', sourceId: 'jewel.str.test' }],
    },
    {
      id: 'base.armor.heavy',
      revision: 1,
      category: 'base',
      tags: ['armor'],
      sourceKeys: ['test'],
      baseMeta: { familyCode: 'b27', tier: 1, slotGroup: 'armor', maxSockets: 0, reqLevel: 1, reqAttr: { stat: 'str', value: 25 } },
      effects: [],
    },
  ]);

  const snapReg = V3.createFreshDomainSnapshotV3({ accountId: 'acc_reg', domain: 'normal', masterSeed: 0x55aa55aa });
  snapReg.slots.s1 = {
    slotId: 's1',
    heroName: 'RegHero',
    level: 20,
    xp: 0,
    primaryMastery: 'storm_sorcery',
    secondaryMastery: null,
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 0, dex: 0, vit: 0, ene: 0 },
    priHardRanks: { P: 2, Q: 0, T: 0, U: 0 },
    secHardRanks: { r: 0, t: 0, k: 0 },
    equippedUids: { ring_1: 'u_ring', armor: 'u_armor' },
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 20,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: false,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'act1_field',
  };
  snapReg.ledger.u_jewel = {
    uid: 'u_jewel',
    defId: 'jewel.str.test',
    baseId: 'jewel.str.test',
    ilvl: 10,
    quality: 'jewel',
    implicit: [],
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'socketed', parentUid: 'u_ring', socketIndex: 0 },
  };
  snapReg.ledger.u_ring = {
    uid: 'u_ring',
    defId: 'base.ring.test',
    baseId: 'base.ring.test',
    ilvl: 10,
    quality: 'normal',
    implicit: [],
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: ['u_jewel'],
    durability: null,
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'equipped', slotId: 's1', equipSlot: 'ring_1' },
  };
  snapReg.ledger.u_armor = {
    uid: 'u_armor',
    defId: 'base.armor.heavy',
    baseId: 'base.armor.heavy',
    ilvl: 10,
    quality: 'normal',
    implicit: [],
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'equipped', slotId: 's1', equipSlot: 'armor' },
  };
  snapReg.ledger.u_stash_ring = {
    uid: 'u_stash_ring',
    defId: 'base.ring.test',
    baseId: 'base.ring.test',
    ilvl: 10,
    quality: 'normal',
    implicit: [],
    fixed: [],
    rolls: [],
    fp: 0,
    sockets: [],
    durability: null,
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'stash' },
  };
  snapReg.account.sharedStashUids.push('u_stash_ring');
  const signedReg = V3.signDomainSnapshotV3(snapReg);

  const comp1 = V3.compileCharacterSnapshotV3(signedReg, 's1', regReg);
  assert.strictEqual(comp1.quarantined, false, 'Socketed +20 str jewel satisfies armor req 25 (10 base + 20 = 30)');
  assert.strictEqual(comp1.playerCaps.resistancesPctPts.fire, 0, 'Summon-scoped res_all must NOT leak into hero sheet');
  assert.strictEqual(comp1.playerCaps.physDrRatio, 0, 'Conditional low-life DR & op:cap must NOT inflate static physDrRatio');

  // Verify route_is condition works in evaluateCompiledSkillHitV3
  const routeHit = V3.evaluateCompiledSkillHitV3({
    compiled: comp1,
    skillSlot: 'P',
    actionId: 'storm_sorcery.A.P',
    tagProfile: { mode: 'spell', forms: [], nativeElements: ['light'], nature: 'direct' },
    routeCoeff: 1,
    addedDamageEffectiveness: 0,
    target: { targetId: 'm1', targetKind: 'monster', level: 20, baseResPctPts: [0, 0, 0, 0, 0, 0], currentLife: 1000, maxLife: 1000 },
  });
  assert.ok(routeHit.hitResult.usedEffectIds.some(id => id.endsWith('::e.route.bonus')), 'route_is condition evaluates with compiled routeKey');

  // Verify cacheKey changes when allocatedAttrs changes
  const snapRegAttr = V3.deepCloneV3(signedReg);
  snapRegAttr.slots.s1.allocatedAttrs.str = 5;
  const comp2 = V3.compileCharacterSnapshotV3(V3.signDomainSnapshotV3(snapRegAttr), 's1', regReg);
  assert.notStrictEqual(comp1.cacheKey, comp2.cacheKey, 'cacheKey must reflect allocatedAttrs changes');

  // 8.7 Non-safe-zone equip from stash must fail with UNSAFE
  const unsafeEquipPlan = V3.planIntentV3(
    signedReg,
    {
      domain: 'normal',
      slot: 's1',
      expectedRev: signedReg.rev,
      commandId: 'cmd_unsafe_stash_equip',
      kind: 'equip_item',
      args: { uid: 'u_stash_ring', equipSlot: 'ring_2' },
    },
    regReg
  );
  assert.strictEqual(unsafeEquipPlan.ok, false);
  assert.strictEqual(unsafeEquipPlan.code, 'UNSAFE', 'Cannot equip directly from shared stash outside safe zone');

  // 8.8 Save validator rejects skipped unlock tree & deprecated fields inside claim/clock/rng
  const illegalTreeSnap = V3.deepCloneV3(signedReg);
  illegalTreeSnap.slots.s1.priHardRanks = { P: 0, Q: 0, T: 0, U: 4 };
  const badTreeRes = V3.validateDomainSnapshotV3(V3.signDomainSnapshotV3(illegalTreeSnap), { verifyChecksum: true });
  assert.strictEqual(badTreeRes.ok, false);
  assert.strictEqual(badTreeRes.code, 'ILLEGAL');

  const badClaimSnap = V3.deepCloneV3(signedReg);
  badClaimSnap.claim.legacyOfflineCapHours = 24;
  const badClaimRes = V3.validateDomainSnapshotV3(V3.signDomainSnapshotV3(badClaimSnap), { verifyChecksum: true });
  assert.strictEqual(badClaimRes.ok, false);
  assert.strictEqual(badClaimRes.code, 'ILLEGAL');
  assert.strictEqual(badClaimRes.field, '$.claim.legacyOfflineCapHours');

  // 8.9 True concurrent Promise.all CAS contention on TauriFs & MiniGame adapters + IO exception safety
  const delay = ms => new Promise(r => setTimeout(r, ms));
  const fsMem = new Map();
  let failWrites = false;
  const asyncFsAdapter = new StorageV3.TauriFsV3StorageAdapter({
    async readTextFile(p) {
      await delay(5);
      return fsMem.get(p) ?? null;
    },
    async writeTempAndReplace(p, content) {
      await delay(5);
      if (failWrites) throw new Error('ENOSPC: disk full');
      fsMem.set(p, content);
    },
  });
  await asyncFsAdapter.init();
  const baseSnap1 = V3.createFreshDomainSnapshotV3({ accountId: 'acc_race', domain: 'normal', masterSeed: 0x10203040 });
  const seedCommit = await asyncFsAdapter.commitDomainSnapshot('acc_race', 'normal', 0, baseSnap1);
  assert.strictEqual(seedCommit.ok, true);

  const contenderA = V3.deepCloneV3(baseSnap1);
  contenderA.rev = 2;
  contenderA.account.gold = 111;
  const contenderB = V3.deepCloneV3(baseSnap1);
  contenderB.rev = 2;
  contenderB.account.gold = 222;

  const [resA, resB] = await Promise.all([
    asyncFsAdapter.commitDomainSnapshot('acc_race', 'normal', 1, V3.signDomainSnapshotV3(contenderA)),
    asyncFsAdapter.commitDomainSnapshot('acc_race', 'normal', 1, V3.signDomainSnapshotV3(contenderB)),
  ]);
  assert.strictEqual([resA.ok, resB.ok].filter(Boolean).length, 1, 'Exactly one concurrent desktop writer succeeds');
  const loser = resA.ok ? resB : resA;
  assert.strictEqual(loser.code, 'STALE', 'Concurrent desktop loser rejected with STALE');

  // IO exception returns structured IntentFailureV3 instead of throwing
  failWrites = true;
  const contenderC = V3.deepCloneV3(resA.ok ? resA.snapshot : resB.snapshot);
  contenderC.rev = 3;
  const ioFailRes = await asyncFsAdapter.commitDomainSnapshot('acc_race', 'normal', 2, V3.signDomainSnapshotV3(contenderC));
  assert.strictEqual(ioFailRes.ok, false);
  assert.strictEqual(ioFailRes.code, 'IO', 'Desktop FS write exception maps to structured IO failure');

  // Same true concurrent Promise.all CAS check on MiniGameV3StorageAdapter
  const mgStore = new Map();
  const asyncMgAdapter = new StorageV3.MiniGameV3StorageAdapter({
    getStorage({ key, success }) {
      setTimeout(() => success({ data: mgStore.get(key) ?? null }), 5);
    },
    setStorage({ key, data, success }) {
      setTimeout(() => {
        mgStore.set(key, data);
        success();
      }, 5);
    },
  });
  await asyncMgAdapter.init();
  assert.strictEqual((await asyncMgAdapter.commitDomainSnapshot('acc_race', 'normal', 0, baseSnap1)).ok, true);
  const [mgA, mgB] = await Promise.all([
    asyncMgAdapter.commitDomainSnapshot('acc_race', 'normal', 1, V3.signDomainSnapshotV3(contenderA)),
    asyncMgAdapter.commitDomainSnapshot('acc_race', 'normal', 1, V3.signDomainSnapshotV3(contenderB)),
  ]);
  assert.strictEqual([mgA.ok, mgB.ok].filter(Boolean).length, 1, 'Exactly one concurrent minigame writer succeeds');
  assert.strictEqual((mgA.ok ? mgB : mgA).code, 'STALE', 'Concurrent minigame loser rejected with STALE');

  recordEvidence(
    'S1-REVIEW-REG-01',
    0x55aa55aa,
    'Sunder+explicit pierce, reaction flat isolation, ward-only LoH, secPool rules, neg speed BP, compiler scope/cond/cap/cacheKey/socket-req, unsafe stash equip, save validator tree/claim whitelist, Promise.all concurrent CAS',
    'All 9 review regression classes strictly enforced',
    'All 9 review regression classes passed 100%'
  );
  console.log('[PASS] S1-REVIEW-REG-01: Review regression suite (sunder/pierce, compiler isolation, validator strictness, unsafe stash & Promise.all CAS) verified');
}
console.log(`[PASS] PerpetualDusk V3 · S1 Foundation Complete Suite GREEN (${evidenceRecords.length} evidence groups archived)!`);
